// The pictures the converter packed for the graphics card, read by the game (`src/world/packedPictures.ts`): through the game's
// own AssetPack over GLBs written here by the converter's own packer (`packPicture`, `wearPacked`), onto three's own renderers
// run on paper (`paperCard.ts`): the WebGPU one the world is drawn by, and the WebGL one the windows have.
//
// Held: a pack with none of them asks for no worker and no decoder and is read as it always was; one of nothing else and one with
// both are read alike, each picture's blocks reaching the card to the byte in the kind the file says, with every size of it; the
// game's one list tells them apart by the digest their file carries, counts them by their blocks, lets their bytes go once the
// card has them, reads them again for a later way of drawing them and is empty after two worlds and back; a normal map of two channels and one
// of three never share a program, whichever is drawn first, and each is read its own way; the windows draw a packed picture
// whole, whoever sends it up first; a card without the blocks gets the same pictures as points, normals the right side out, and
// is told of once; the sharpness leaves out the largest sizes; a picture that cannot be read is said and hurts nothing else; a
// worker that dies loses nothing.
//   node tools/swg/tests/packedPictures.test.ts
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { readGlb } from '../madelods.mjs';
import { readKtx2, writeKtx2 } from '../ktx2.mjs';
import { packPicture, pictureName } from '../packedPicture.mjs';
import { imageUses, wearPacked } from '../packpictures.mjs';
import { decodePng, encodePng } from '../png.mjs';
import { buildGlb } from '../sceneglb.mjs';
import { blocksBytes, readBlocks, type BlockKind } from '../../../src/swg/packedBlocks.ts';
import { AssetPack, type LoadedModel } from '../../../src/world/assetPack.ts';
import { cardPerObject } from '../../../src/core/gpu/gpuCard.ts';
import { NORMALS_PATCH } from '../../../src/core/gpu/patchNormals.ts';
import { applyPatches, patchReport } from '../../../src/core/gpu/patches.ts';
import { PackedPictures, packedBytes, packedPictures, packedSmall, sizesOf } from '../../../src/world/packedPictures.ts';
import { sharedImages, smallPictureOf, textureBytes } from '../../../src/world/sharedImages.ts';
import { surfaces } from '../../../src/world/surfaces.ts';
import { modelBytes } from '../../../src/world/wildNest.ts';
import { listEmpty as empty } from './listedPictures.ts';
import { paperCard, paperPane, type PaperCard, type PaperTexture } from './paperCard.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
function ok(cond: boolean, what: string): void {
  assert.ok(cond, what);
  checks++;
  console.log(`  ok ${what}`);
}

// ------------------------------------------------------------------ the pictures, the models and three packs of them
interface Made {
  png: Buffer;
  packed: Buffer;
  kind: BlockKind;
  width: number;
  height: number;
}
/** A made-up picture and what the packer makes of it. `client` gives it blocks of its own for the largest size, as the client's are. */
function pictureOf(seed: number, width: number, height: number, use: 'colour' | 'data' | 'normal', client: BlockKind | null = null): Made {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const a = Math.sin((x + seed) * 0.7) * 0.5;
      const b = Math.cos((y - seed) * 0.6) * 0.5;
      const c = use === 'normal' ? [a, b, Math.sqrt(1 - a * a - b * b)] : [a, b, Math.sin(x * y + seed)];
      for (let k = 0; k < 3; k++) rgba[o + k] = Math.round(c[k] * 127.5 + 127.5);
      rgba[o + 3] = 255;
    }
  }
  const png = encodePng(width, height, rgba) as Buffer;
  if (width % 4 || height % 4) return { png, packed: png, kind: 'bc7', width, height };
  const blocks = client && Buffer.from(Uint8Array.from({ length: blocksBytes(width, height, client) }, (_, i) => (i * 37 + seed * 11) & 255));
  const p = packPicture({ rgba, width, height, use, client: blocks && { kind: client, blocks } } as Any);
  return { png, packed: p.bytes as Buffer, kind: p.kind as BlockKind, width, height };
}
const BRICK = pictureOf(1, 16, 16, 'colour', 'bc1');
const LEAF = pictureOf(2, 16, 8, 'colour', 'bc3');
const PAINT = pictureOf(3, 32, 32, 'colour');
const SHINE = pictureOf(4, 16, 16, 'data');
const BUMPS = pictureOf(5, 16, 16, 'normal');
/** Of a size the blocks do not take, so a packed pack keeps its PNG. */
const ODD = pictureOf(6, 6, 5, 'colour');
/** One large enough to be counted in megabytes: 1.3 of them as blocks, four as points. */
const LARGE: Made = { png: pictureOf(7, 5, 6, 'colour').png, packed: writeKtx2({ width: 1024, height: 1024, kind: 'bc7', colour: true, levels: Array.from({ length: 11 }, (_, i) => Buffer.alloc(blocksBytes(1024 >> i, 1024 >> i, 'bc7'))) }), kind: 'bc7', width: 1024, height: 1024 };
const ALL = { BRICK, LEAF, PAINT, SHINE, BUMPS, ODD, LARGE };

/** A model of one piece: its colour, and beside it a normal map and a gloss where it has them; `at` shifts the colour. */
function model(colour: Made, more: { normal?: Made; shine?: Made; at?: [number, number] } = {}): Buffer {
  const pictures = [colour, ...(more.normal ? [more.normal] : []), ...(more.shine ? [more.shine] : [])];
  const at = (m: Made): number => pictures.indexOf(m);
  const parts = [
    Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer),
    Buffer.from(new Float32Array([0, 0, 1, 0, 0, 1]).buffer),
    Buffer.from(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]).buffer),
    ...pictures.map((p) => Buffer.concat([p.png, Buffer.alloc((4 - (p.png.length % 4)) % 4)])),
  ];
  const views: { buffer: number; byteOffset: number; byteLength: number }[] = [];
  let off = 0;
  parts.forEach((p, i) => {
    views.push({ buffer: 0, byteOffset: off, byteLength: i < 3 ? p.length : pictures[i - 3].png.length });
    off += p.length;
  });
  const json = {
    asset: { version: '2.0' },
    extensionsUsed: ['KHR_texture_transform'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'piece' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1, NORMAL: 2 }, material: 0 }] }],
    materials: [
      {
        name: 'worn',
        pbrMetallicRoughness: { baseColorTexture: { index: 0, ...(more.at ? { extensions: { KHR_texture_transform: { offset: more.at } } } : {}) }, ...(more.shine ? { metallicRoughnessTexture: { index: at(more.shine) } } : {}) },
        ...(more.normal ? { normalTexture: { index: at(more.normal) } } : {}),
      },
    ],
    textures: pictures.map((_, i) => ({ source: i, sampler: 0 })),
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
    images: pictures.map((_, i) => ({ bufferView: 3 + i, mimeType: 'image/png', name: `picture_${i}` })),
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC2' },
      { bufferView: 2, componentType: 5126, count: 3, type: 'VEC3' },
    ],
    bufferViews: views,
    buffers: [{ byteLength: off }],
  };
  return buildGlb(json, Buffer.concat(parts));
}
/** The same model with every picture the blocks take packed, as `pack-pictures` leaves it; `spoil` cuts the packed bytes short. */
function packed(glb: Buffer, spoil = false): Buffer {
  const { json, bin } = readGlb(glb) as { json: Any; bin: Buffer };
  const uses = imageUses(json);
  const made = new Map<number, unknown>();
  json.images.forEach((im: Any, i: number) => {
    const v = json.bufferViews[im.bufferView];
    const png = bin.subarray(v.byteOffset, v.byteOffset + v.byteLength);
    const p = Object.values(ALL).find((x) => x.png.equals(png))!;
    if (p.packed !== p.png) made.set(i, { bytes: spoil ? p.packed.subarray(0, 300) : p.packed, name: pictureName(p.packed), use: uses[i], from: 'x' });
  });
  return wearPacked(json, bin, made, glb.length) as Buffer;
}
const PLAIN: Record<string, Buffer> = {
  wall: model(BRICK, { normal: BUMPS, shine: SHINE }),
  arch: model(BRICK, { normal: BUMPS }),
  leaf: model(LEAF),
  panel: model(PAINT, { normal: BUMPS, shine: SHINE }),
  moved: model(PAINT, { at: [0.25, 0] }),
  odd: model(ODD),
};
const PACKED = Object.fromEntries(Object.entries(PLAIN).map(([k, v]) => [k, packed(v)]));
/** A packed model whose pictures name no digest: what a tool of somebody else's would write. */
function nameless(glb: Buffer): Buffer {
  const { json, bin } = readGlb(glb) as { json: Any; bin: Buffer };
  return buildGlb({ ...json, images: json.images.map(({ extras: _, ...im }: Any) => im) }, bin);
}

const tmp = mkdtempSync(join(tmpdir(), 'swg3js-packed-pictures-'));
const folder = (dir: string, planet: string, files: Record<string, Buffer>): void => {
  mkdirSync(join(tmp, 'site', dir), { recursive: true });
  for (const [id, b] of Object.entries(files)) writeFileSync(join(tmp, 'site', dir, `${id}.glb`), b);
  writeFileSync(join(tmp, 'site', dir, 'manifest.json'), JSON.stringify({ planet, categories: { props: Object.keys(files).map((id) => ({ id, file: `${id}.glb`, bounds: { min: [0, 0, 0], max: [1, 1, 0] } })) } }));
};
folder(join('assets-private', 'plain'), 'plain', PLAIN);
folder(join('assets-private', 'packed'), 'packed', PACKED);
folder(join('assets-private', 'mixed'), 'mixed', { ...PACKED, arch: PLAIN.arch, leaf: PLAIN.leaf });
folder(join('assets-private', 'spoilt'), 'spoilt', { ...PACKED, panel: packed(PLAIN.panel, true) });
folder(join('assets-private', 'nameless'), 'nameless', { panel: nameless(PACKED.panel), moved: nameless(PACKED.moved) });
folder(join('assets-private', 'large'), 'large', { large: packed(model(LARGE)) });
folder('imports-private', 'imported', { wall: PLAIN.wall, panel: PLAIN.panel });

// ------------------------------------------------------------------ the browser's parts
const SITE = 'http://packed-pictures.test/';
const g = globalThis as Any;
const real = { fetch: g.fetch, createImageBitmap: g.createImageBitmap, document: g.document, ImageData: g.ImageData, Worker: g.Worker, warn: console.warn };
g.self ??= globalThis;
g.ProgressEvent ??= class extends Event {
  constructor(type: string, init: Record<string, unknown> = {}) {
    super(type);
    Object.assign(this, init);
  }
};
let decoded = 0;
g.createImageBitmap = async (blob: Blob) => {
  decoded++;
  const { width, height } = decodePng(Buffer.from(await blob.arrayBuffer())) as { width: number; height: number };
  return { width, height, close() {} };
};
/** Every address asked for that is the page's own and not a file's: the decoder's program is one. */
let decoderAsked = 0;
g.fetch = async (input: Any, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : (input.href ?? input.url);
  if (url.startsWith('data:')) decoderAsked++;
  if (!url.startsWith('http')) return real.fetch(input, init);
  const file = join(tmp, 'site', ...url.slice(SITE.length).split('/'));
  if (!url.startsWith(SITE) || !existsSync(file)) return new Response('missing', { status: 404, headers: { 'content-type': 'text/plain' } });
  return new Response(readFileSync(file), { status: 200, headers: { 'content-type': file.endsWith('.json') ? 'application/json' : 'model/gltf-binary' } });
};
let workersAsked = 0;
g.Worker = class {
  constructor() {
    workersAsked++;
    throw new Error('no worker in this test');
  }
};
const said: string[] = [];
console.warn = (...x: unknown[]) => void said.push(x.map(String).join(' '));

const mat = (m: LoadedModel) => m.primitives[0].material as THREE.MeshStandardMaterial;
/** Let every promise already kept answer, and what they put off to a task of its own. */
const settled = async () => {
  for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 0));
};
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
camera.position.set(0.3, 0.3, 3);
/** One light for every drawing: three keys a program by the lights it is lit by. */
const sun = new THREE.DirectionalLight(0xffffff, 1);
const BLOCKS = ['texture-compression-bc'];
/** Models drawn once by the renderer of a card or a window. */
function draw(on: { renderer: Any }, ...models: LoadedModel[]): void {
  const scene = new THREE.Scene();
  scene.add(sun);
  for (const m of models) for (const p of m.primitives) scene.add(new THREE.Mesh(p.geometry, p.material));
  on.renderer.render(scene, camera);
}
/** What the paper card holds of a texture, or null. */
const onCard = (card: PaperCard, t: THREE.Texture): PaperTexture | null => {
  const has = (card.renderer as Any).backend.get(t).texture?.paper as PaperTexture | undefined;
  return has && !has.gone ? has : null;
};
const load = async (id: string, dir?: string): Promise<AssetPack> => (await AssetPack.load(id, SITE, { layout: false, ...(dir ? { dir } : {}) }))!;
const GPU_FORMAT: Record<BlockKind, string> = { bc1: 'bc1-rgba-unorm', bc3: 'bc3-rgba-unorm', bc5: 'bc5-rg-unorm', bc7: 'bc7-rgba-unorm' };
/** Every size of a picture, as "level: bytes of width x height". */
const wholeOf = (m: Made): string => readKtx2(m.packed).levels.map((b: Buffer, i: number) => `${i}: ${b.length} of ${Math.max(1, m.width >> i)} x ${Math.max(1, m.height >> i)}`).join();
/** The same of what a card was sent, each size once; three asks for whole blocks of the smallest. */
const sentOf = (t: PaperTexture): string => t.sent.map((s) => `${s.level}: ${s.bytes} of ${Math.min(s.width, Math.max(1, t.width >> s.level))} x ${Math.min(s.height, Math.max(1, t.height >> s.level))}`).join();
const sameBytes = (t: THREE.Texture, m: Made): boolean => {
  const want = readKtx2(m.packed).levels as Buffer[];
  const has = sizesOf(t);
  return has.length === want.length && want.every((b, i) => !!has[i].data && b.equals(Buffer.from(has[i].data!)));
};

try {
  // ---------------------------------------------------------------- 1. a pack with no packed pictures
  {
    const card = await paperCard(BLOCKS);
    applyPatches(card.renderer);
    ok((patchReport().normals as Any).applied === true, "the normals' key goes onto three's own renderer with the other patches");
    const plain = await load('plain');
    const [wall, panel, odd] = [await plain.model('wall'), await plain.model('panel'), await plain.model('odd')];
    const keyOf = (): string => (card.renderer as Any)._nodes.getCustomProgramCacheKey(mat(wall), new THREE.Scene()) as string;
    const keyed = keyOf();
    NORMALS_PATCH.on = false;
    const threes = keyOf();
    NORMALS_PATCH.on = true;
    draw(card, wall, panel, odd);
    const p = sharedImages.pictures;
    ok(decoded === 5 && p.worn === 5 && p.packed === 0 && p.packedMB === 0, `every picture is decoded by the browser, once (${decoded})`);
    ok(workersAsked === 0 && decoderAsked === 0 && packedPictures.read === 0 && packedPictures.where === 'nowhere yet', 'no worker is made for it, and no decoder loaded');
    ok([mat(wall).map!, mat(wall).normalMap!, mat(panel).map!].every((t) => packedBytes(t) === null && t.generateMipmaps && !t.mipmaps.length && onCard(card, t)!.format.startsWith('rgba8unorm') && textureBytes(t) === (t.image as Any).width * (t.image as Any).height * 4 * 1.34), 'its textures are as they were: four bytes a point, their smaller sizes the card\'s to make');
    ok(keyed === threes, "and a material's program has the key three gives it");
    plain.dispose();
    await settled();
    ok(empty(), 'and they go as they went');
  }

  // ---------------------------------------------------------------- 2. a pack with nothing else
  decoded = 0;
  const card = await paperCard(BLOCKS);
  applyPatches(card.renderer);
  {
    const pack = await load('packed');
    const [wall, arch, leaf, panel] = [await pack.model('wall'), await pack.model('arch'), await pack.model('leaf'), await pack.model('panel')];
    ok(decoded === 0 && packedPictures.read === 5 && packedPictures.where === 'here' && decoderAsked === 1, `every picture is read by the packed way, once, and the browser decodes none (${packedPictures.read})`);
    const worn: [string, THREE.Texture, Made, boolean][] = [
      ['a colour in the client\'s one-bit blocks', mat(wall).map!, BRICK, true],
      ['one in its alpha blocks', mat(leaf).map!, LEAF, true],
      ['one packed by the converter', mat(panel).map!, PAINT, true],
      ['a gloss', mat(wall).roughnessMap!, SHINE, false],
      ['a normal map', mat(wall).normalMap!, BUMPS, false],
    ];
    ok(worn.every(([, t, m]) => sameBytes(t, m)), "each texture holds its file's own blocks, every size of them, to the byte");
    ok(mat(arch).map === mat(wall).map && mat(arch).normalMap === mat(panel).normalMap && mat(panel).roughnessMap === mat(wall).roughnessMap, 'models wearing one picture wear one texture, told apart by the digest their files carry');
    draw(card, wall, arch, leaf, panel);
    for (const [what, t, m, colour] of worn) {
      const has = onCard(card, t)!;
      const want = `${GPU_FORMAT[m.kind]}${colour ? '-srgb' : ''}`;
      ok(has.format === want && has.width === m.width && has.height === m.height && has.levels === readKtx2(m.packed).levels.length && sentOf(has) === wholeOf(m), `${what} is on the card as ${has.format}, all its ${has.levels} sizes whole (${sentOf(has)})`);
    }
    const n = worn.reduce((s, [, t]) => s + packedBytes(t)!, 0);
    const blocks = [BRICK, LEAF, PAINT, SHINE, BUMPS].reduce((s, m) => s + (readKtx2(m.packed).levels as Buffer[]).reduce((k, b) => k + b.length, 0), 0);
    ok(n === blocks && worn.every(([, t]) => textureBytes(t) === packedBytes(t)), `and each is counted by its blocks, every size of it (${n} bytes)`);
    const [one, two] = [worn[2][1], worn[3][1]];
    const sides = new THREE.DataTexture(new Uint8Array(8), 2, 2, THREE.RGFormat);
    sides.mipmaps = [{ data: new Uint8Array(8), width: 2, height: 2 }, { data: new Uint8Array(2), width: 1, height: 1 }];
    ok(packedSmall(one, 8)!.rgba.length === 8 * 8 * 4 && packedSmall(sides, 8) === null, 'its small picture is read out of its blocks, and a normal map made in play as its two sides has none');
    ok(modelBytes(new THREE.Mesh(new THREE.BufferGeometry(), mat(panel))) === packedBytes(one)! + packedBytes(two)! + packedBytes(mat(panel).normalMap!)!, "a nest's model is weighed by its blocks too");
    ok(worn.every(([, t]) => !t.generateMipmaps), 'the card is asked to make no smaller sizes of them');
    ok(sharedImages.pictures.packed === 5 && sharedImages.pictures.worn === 5 && sharedImages.pictures.biggest.every((k) => k.kind.endsWith(', packed')) && sharedImages.pictures.biggest[0].kind === 'map, 32 x 32, packed', `the list says how many came packed, and marks their kinds (${sharedImages.pictures.biggest[0].kind})`);

    // Let go once the card has it, and read again for a later way of drawing it.
    ok(sizesOf(one).every((s) => !!s.data) && one.source.dataReady !== false, 'the blocks stand in the page until the frame that sends them up is over');
    await settled();
    ok(worn.every(([, t]) => sizesOf(t).every((s) => s.data === null) && t.source.dataReady === false) && sharedImages.pictures.openMB === 0, 'and are let go behind it');
    const leaves = cardPerObject().mapSize as Any;
    leaves.update({ material: mat(panel) });
    ok(leaves.value.x === 32 && leaves.value.y === 32, 'the leaf cards still read its size');
    ok((one.image as Any).width === 32 && packedBytes(one) === blocksBytes(32, 32, 'bc7') + blocksBytes(16, 16, 'bc7') + blocksBytes(8, 8, 'bc7') + 3 * blocksBytes(4, 4, 'bc7'), 'the picture\'s measure stays, and its size on the card');
    const read = packedPictures.read;
    const again = sharedImages.again;
    const moved = await pack.model('moved');
    const t = mat(moved).map!;
    ok(t !== one && t.source === one.source && sameBytes(t, PAINT) && packedPictures.read === read + 1 && sharedImages.again === again + 1, 'a later model that draws it another way has its blocks read again, once');
    const before = card.textures.filter((x) => x.sent.length).length;
    draw(card, moved, panel);
    ok(sentOf(onCard(card, t)!) === wholeOf(PAINT) && card.textures.filter((x) => x.sent.length).length === before + 1, 'and is sent them whole, the other not again');
    await settled();
    ok(sizesOf(t).every((s) => s.data === null), 'which go again');
    pack.dispose();
    await settled();
    ok(empty() && worn.every(([, x]) => onCard(card, x) === null) && onCard(card, t) === null, 'the pack let go, nothing of it is on the card or on the list');
    const heavy = await load('large');
    const large = await heavy.model('large');
    const { openMB, wornMB, packedMB, cardMB } = sharedImages.pictures;
    ok(openMB === 1 && wornMB === 1 && packedMB === 1 && cardMB === 0, `one of 1024 by 1024 is 1.3 MB in the page as on the card, not four (${openMB}, ${wornMB})`);
    draw(card, large);
    await settled();
    ok(sharedImages.pictures.openMB === 0 && sharedImages.pictures.cardMB === 1, 'and on the card alone once it is there');
    heavy.dispose();
    await settled();

    // A loader with the surfaces' plugin alone, which the list never sees.
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const alone = await surfaces.withPlugin(new GLTFLoader()).loadAsync(`${SITE}assets-private/packed/wall.glb`);
    const m = (alone.scene.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    ok(decoded === 0 && sameBytes(m.map!, BRICK) && sameBytes(m.normalMap!, BUMPS) && m.map!.colorSpace === THREE.SRGBColorSpace && empty(), "a loader that has not the list's plugin reads them the same way");
  }

  // ---------------------------------------------------------------- 3. a pack with both, and two worlds and back
  {
    decoded = 0;
    const from = packedPictures.read;
    const mixed = await load('mixed');
    const [wall, arch, leaf, odd] = [await mixed.model('wall'), await mixed.model('arch'), await mixed.model('leaf'), await mixed.model('odd')];
    ok(packedPictures.read - from === 3 && decoded === 4, `a pack with both reads each its own way (${packedPictures.read - from} packed, ${decoded} decoded)`);
    ok(packedBytes(mat(wall).map!) !== null && packedBytes(mat(arch).map!) === null && packedBytes(mat(leaf).map!) === null && packedBytes(mat(odd).map!) === null, 'a picture and the same one packed are two');
    draw(card, wall, arch, leaf, odd);
    ok(onCard(card, mat(odd).map!)!.format === 'rgba8unorm-srgb' && onCard(card, mat(wall).normalMap!)!.format === 'bc5-rg-unorm' && onCard(card, mat(arch).normalMap!)!.format === 'rgba8unorm', 'and each is on the card in its own kind');
    mixed.dispose();
    await settled();
    const left = (): number => card.textures.filter((t) => !t.gone && t.sent.length && t.levels > 1).length;
    const sizes: string[] = [];
    for (const id of ['packed', 'plain', 'packed']) {
      const there = await load(id);
      const stood = [];
      for (const x of Object.keys(PLAIN)) stood.push(await there.model(x));
      draw(card, ...stood);
      await settled();
      const p = sharedImages.pictures;
      sizes.push(`${p.worn} of which ${p.packed} packed, ${left()} on the card`);
      there.dispose();
      surfaces.sweep();
      await settled();
      sizes.push(`${left()} left`);
    }
    ok(sizes.join('; ') === '7 of which 6 packed, 7 on the card; 0 left; 7 of which 0 packed, 7 on the card; 0 left; 7 of which 6 packed, 7 on the card; 0 left' && empty(), `two worlds and back, nothing stays of where one has been (${sizes.join('; ')})`);
  }

  // ---------------------------------------------------------------- 4. a packed normal map and an unpacked one on like materials
  {
    /** The programs made for an imports folder's wall and a packed world's, drawn in this order: whether each works out its normals' height. */
    const programs = async (order: ('packed' | 'plain')[]): Promise<boolean[]> => {
      const c = await paperCard(BLOCKS);
      applyPatches(c.renderer);
      const [world, own] = [await load('packed'), await load('imported', 'imports-private/')];
      const models = { packed: await world.model('panel'), plain: await own.model('panel') };
      assert.ok(packedBytes(mat(models.packed).normalMap!) !== null && packedBytes(mat(models.plain).normalMap!) === null);
      const out: boolean[] = [];
      for (const which of order) {
        const from = c.pipelines.length;
        draw(c, models[which]);
        const mine = c.pipelines.slice(from).filter((p) => p.fragment.includes('NORMAL_TBNViewMatrix'));
        out.push(...mine.map((p) => /sqrt\( clamp\( \( 1\.0 - dot\(/.test(p.fragment)));
      }
      world.dispose();
      own.dispose();
      await settled();
      return out;
    };
    const [one, two] = [await programs(['packed', 'plain']), await programs(['plain', 'packed'])];
    ok(one.join() === 'true,false' && two.join() === 'false,true', `an imported wall beside a packed one: two programs whichever is drawn first, the packed one's working out the height (${one.join()}; ${two.join()})`);
    NORMALS_PATCH.on = false;
    g.localStorage = { getItem: (k: string) => (k === 'swg.gpu.patch.normals' ? '0' : null) };
    const shared = await programs(['packed', 'plain']);
    delete g.localStorage;
    ok(shared.join() === 'true', `without the key the second is given the first's program, which throws its own height away (${shared.length} program)`);
    ok(empty(), 'and nothing of either stays');
  }

  // ---------------------------------------------------------------- 5. a window with a renderer of its own
  for (const first of ['the world', 'the window']) {
    const pane = paperPane(['WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_s3tc_srgb', 'EXT_texture_compression_bptc', 'EXT_texture_compression_rgtc', 'OES_texture_float_linear']);
    const world = await load('packed');
    // What the figure's and the ship's windows do: the file landed as one a window may show.
    const file = await surfaces.withPlugin(new (await import('three/examples/jsm/loaders/GLTFLoader.js')).GLTFLoader()).register((parser) => sharedImages.plugin(parser)).loadAsync(`${SITE}assets-private/packed/panel.glb`);
    const hold = await sharedImages.land(file, true);
    const shown = { primitives: [] as Any[] };
    file.scene.traverse((o) => void ((o as THREE.Mesh).isMesh && shown.primitives.push(o)));
    const t = mat(shown as unknown as LoadedModel).map!;
    const show = (): void => {
      draw(pane, shown as unknown as LoadedModel);
      // The paper context lists no uniform of a program, so what a drawing would bind is asked for by name.
      for (const x of [t, mat(shown as unknown as LoadedModel).normalMap!, mat(shown as unknown as LoadedModel).roughnessMap!]) pane.renderer.initTexture(x);
    };
    if (first === 'the window') show();
    await settled();
    draw(card, await world.model('panel'));
    await settled();
    if (first === 'the world') show();
    ok(t === mat(await world.model('panel')).map && sentOf(onCard(card, t)!) === wholeOf(PAINT), `${first} drawing it first: the world has the picture`);
    const formats = pane.storage.map((s) => `${s.format} ${s.levels}`);
    ok(formats.join() === 'COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT 6,COMPRESSED_RED_GREEN_RGTC2_EXT 5,COMPRESSED_RGBA_BPTC_UNORM_EXT 5', `and so has the window, as blocks (${formats.join()})`);
    const bytes = (m: Made): number => (readKtx2(m.packed).levels as Buffer[]).reduce((n, b) => n + b.length, 0);
    ok(pane.sent.length === 16 && pane.sent.reduce((n, s) => n + s.bytes, 0) === bytes(PAINT) + bytes(BUMPS) + bytes(SHINE), 'every size of its colour, its normals and its gloss sent whole');
    ok(pane.shaders.some((s) => s.includes('#define USE_PACKED_NORMALMAP')), "and its program reads a normal map's two channels");
    ok(sameBytes(t, PAINT), 'the blocks stay in the page for a window opened later');
    hold.give();
    world.dispose();
    await settled();
    ok(empty(), 'and go with their last wearer');
  }

  // ---------------------------------------------------------------- 6. a card without the blocks
  {
    const told: string[] = [];
    packedPictures.tell = (words) => void told.push(words);
    said.length = 0;
    packedPictures.blocks = false;
    const poor = await paperCard([]);
    applyPatches(poor.renderer);
    const world = await load('packed');
    const [wall, leaf] = [await world.model('wall'), await world.model('leaf')];
    ok(told.length === 1 && said.length === 1 && said[0].includes(told[0]) && /cannot read packed pictures/.test(told[0]), `it is said once, on the message line and in the console: "${told[0]}"`);
    draw(poor, wall, leaf);
    for (const [what, t, m] of [['a colour', mat(wall).map!, BRICK], ['a see-through one', mat(leaf).map!, LEAF], ['a gloss', mat(wall).roughnessMap!, SHINE]] as const) {
      const has = onCard(poor, t)!;
      const points = sizesOf(t).every((s, i) => !!s.data && Buffer.from(s.data).equals(Buffer.from(readBlocks(readKtx2(m.packed).levels[i], s.width, s.height, m.kind))));
      ok(points && /^rgba8unorm/.test(has.format) && has.levels === readKtx2(m.packed).levels.length && has.sent.length === has.levels && has.sent[0].bytes === m.width * m.height * 4, `${what} is sent as points, all ${has.levels} sizes of it, the very ones its blocks hold (${has.format})`);
    }
    const n = mat(wall).normalMap!;
    const was = decodePng(BUMPS.png) as { rgba: Uint8Array };
    const now = sizesOf(n)[0].data!;
    let worst = 0;
    for (let i = 0; i < now.length; i++) worst = Math.max(worst, Math.abs(now[i] - was.rgba[i]));
    ok(worst <= 6 && onCard(poor, n)!.format === 'rgba8unorm', `a normal map has its height worked out again: no value is further than ${worst} of 255 from the picture it was packed from`);
    ok(packedBytes(n) === [16, 8, 4, 2, 1].reduce((s, k) => s + k * k * 4, 0) && sharedImages.pictures.packed === 4, 'and each is counted by its points');
    await settled();
    ok(sizesOf(n).every((s) => s.data === null), 'and let go like the others');
    world.dispose();
    await settled();
    ok(empty() && told.length === 1, 'and said no more');
    packedPictures.blocks = true;
    packedPictures.tell = null;
  }

  // ---------------------------------------------------------------- 7. the sharpness
  {
    packedPictures.leaveOut = 1;
    const world = await load('packed');
    const [panel, wall] = [await world.model('panel'), await world.model('wall')];
    const t = mat(panel).map!;
    ok((t.image as Any).width === 16 && sizesOf(t).length === 5 && Buffer.from(sizesOf(t)[0].data!).equals(readKtx2(PAINT.packed).levels[1]), 'at Half a picture is read from its second size down');
    draw(card, panel, wall);
    ok(onCard(card, t)!.width === 16 && onCard(card, t)!.levels === 5, 'and that is all the card has of it');
    await settled();
    // Moved while a world stands: what is read again stays as sharp as the rest of it, and what comes new is as asked.
    packedPictures.leaveOut = 0;
    const moved = await world.model('moved');
    draw(card, moved);
    ok((mat(moved).map!.image as Any).width === 32 && mat(moved).map!.source !== t.source, 'moved back to Full, a model loaded after it has the picture whole, on a texture of its own');
    // One still loading as it is moved, which needs its picture read again.
    packedPictures.leaveOut = 1;
    const other = await load('mixed');
    const { land } = sharedImages;
    sharedImages.land = function (this: typeof sharedImages, ...a) {
      packedPictures.leaveOut = 0;
      return land.apply(this, a);
    };
    const later = await other.model('moved');
    delete (sharedImages as Any).land;
    ok(mat(later).map!.source === t.source && sizesOf(mat(later).map!).length === 5 && Buffer.from(sizesOf(mat(later).map!)[0].data!).equals(readKtx2(PAINT.packed).levels[1]), 'and one read again is read as sharp as it was');
    packedPictures.leaveOut = 9;
    const least = await load('spoilt');
    ok(sizesOf(mat(await least.model('leaf')).map!)[0].height === 4 && sizesOf(mat(await least.model('wall')).map!)[0].height === 4, 'however much is left out, never down to a size the blocks do not take');
    // One that names no digest is known by its bytes, and by how sharp it is read as well.
    packedPictures.leaveOut = 1;
    const bare = await load('nameless');
    const [soft, softToo] = [mat(await bare.model('panel')).map!, mat(await bare.model('moved')).map!];
    packedPictures.leaveOut = 0;
    const bareToo = await load('nameless');
    const sharp = mat(await bareToo.model('moved')).map!;
    ok((soft.image as Any).width === 16 && softToo.source === soft.source && (sharp.image as Any).width === 32 && sameBytes(sharp, PAINT), 'a picture its file gives no name is shared by its bytes, and by how sharp it was read');
    for (const p of [world, other, least, bare, bareToo]) p.dispose();
    await settled();
    ok(empty(), 'and all of them go');
  }

  // ---------------------------------------------------------------- 8. the small copy the editor's swatches draw
  {
    const drawn: { width: number; rgba: Uint8ClampedArray | null; image: unknown }[] = [];
    g.ImageData = class {
      data: Uint8ClampedArray;
      constructor(data: Uint8ClampedArray) {
        this.data = data;
      }
    };
    g.document = {
      createElement: () => {
        const c = { width: 0, height: 0, rgba: null as Uint8ClampedArray | null, image: null as unknown, getContext: () => ({ putImageData: (d: Any) => (c.rgba = d.data), drawImage: (i: unknown) => (c.image = i) }) };
        drawn.push(c);
        return c;
      },
    };
    sharedImages.small = true;
    const world = await load('packed');
    const [panel, wall] = [await world.model('panel'), await world.model('wall')];
    const small = smallPictureOf(mat(panel).map!) as Any;
    ok(small?.width === 32 && Buffer.from(small.image.rgba).equals(Buffer.from(readBlocks(readKtx2(PAINT.packed).levels[0], 32, 32, 'bc7'))), 'an open packed picture has its small copy drawn from its own smaller size');
    draw(card, panel, wall);
    await settled();
    const kept = smallPictureOf(mat(wall).map!) as Any;
    ok(sizesOf(mat(wall).map!)[0].data === null && kept?.width === 32 && Buffer.from(kept.image.rgba).equals(Buffer.from(readBlocks(readKtx2(BRICK.packed).levels[0], 16, 16, 'bc1'))) && smallPictureOf(mat(panel).map!) === small, 'and one whose blocks were let go had it drawn before they went');
    sharedImages.small = false;
    world.dispose();
    await settled();
    g.document = real.document;
    g.ImageData = real.ImageData;
  }

  // ---------------------------------------------------------------- 9. one that cannot be read
  {
    said.length = 0;
    const world = await load('spoilt');
    const errors: string[] = [];
    const error = console.error;
    console.error = (...x: unknown[]) => void errors.push(String(x[0]));
    const panel = await world.model('panel');
    const wall = await world.model('wall');
    console.error = error;
    ok(!mat(panel).map && sameBytes(mat(wall).map!, BRICK), 'a picture cut short: its model stands without it, and the next model is whole');
    ok(said.some((s) => s.startsWith('packed pictures: one could not be read:')), `and the console says why (${said[0]})`);
    draw(card, panel, wall);
    world.dispose();
    await settled();
    ok(empty(), 'and nothing of it stays');
  }

  // ---------------------------------------------------------------- 10. the worker
  {
    // The worker's own module, run here: what goes in and out is copied as the browser copies it.
    const script = new URL('../../../src/world/pictureUnpack.worker.ts', import.meta.url);
    const asked: string[] = [];
    let dies = false;
    let stopped = 0;
    g.Worker = class {
      onmessage: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      private ready: Promise<unknown>;
      constructor(url: URL) {
        asked.push(url.href);
        g.postMessage = (m: unknown, transfer: ArrayBuffer[]) => {
          const data = structuredClone(m, { transfer });
          setTimeout(() => this.onmessage?.({ data }), 0);
        };
        this.ready = dies ? Promise.resolve() : import(script.href);
      }
      postMessage(m: unknown) {
        const data = structuredClone(m);
        void this.ready.then(() => (dies ? setTimeout(() => this.onerror?.({ message: 'it died' }), 0) : g.onmessage({ data })));
      }
      terminate() {
        stopped++;
      }
    };
    const parser = (...images: Made[]) => ({ json: { images: images.map((_, i) => ({ bufferView: i, mimeType: 'image/ktx2' })) } }) as Any;
    const bytesOf = (m: Made): ArrayBuffer => new Uint8Array(m.packed).buffer;
    const read = (of: PackedPictures, m: Made, bytes = bytesOf(m)): Promise<THREE.Texture> => new Promise((resolve, reject) => (of.loaderFor(parser(m), 0) as Any).parse(bytes, resolve, reject));
    const fresh = new PackedPictures();
    ok(fresh.loaderFor({ json: { images: [{ bufferView: 0, mimeType: 'image/png' }] } } as Any, 0) === null && fresh.loaderFor(parser(BRICK), 3) === null && asked.length === 0, 'a picture that is not packed is not its business, and no worker is made until one is');
    const all = await Promise.all([BRICK, BUMPS, PAINT].map((m) => read(fresh, m)));
    ok(asked.length === 1 && asked[0].endsWith('/src/world/pictureUnpack.worker.ts') && fresh.where === 'worker' && [BRICK, BUMPS, PAINT].every((m, i) => sameBytes(all[i], m)), 'pictures are read in one worker, each answer to the picture that asked');
    fresh.leaveOut = 1;
    const half = await read(fresh, PAINT);
    fresh.leaveOut = 0;
    fresh.blocks = false;
    const points = await read(fresh, SHINE);
    fresh.blocks = true;
    ok(half.image.width === 16 && Buffer.from(sizesOf(half)[0].data!).equals(readKtx2(PAINT.packed).levels[1]) && points.format === THREE.RGBAFormat && Buffer.from(sizesOf(points)[0].data!).equals(Buffer.from(readBlocks(readKtx2(SHINE.packed).levels[0], 16, 16, 'bc7'))), 'as sharp as it was asked for, and as points where the card needs them');
    said.length = 0;
    const why = await read(fresh, BRICK, new ArrayBuffer(200)).then(() => null, String);
    ok(!!why && said.length === 1 && sameBytes(await read(fresh, LEAF), LEAF), `one it cannot read is said and the worker goes on (${why})`);
    dies = true;
    said.length = 0;
    const unlucky = new PackedPictures();
    const held = await Promise.all([BRICK, LEAF].map((m) => read(unlucky, m)));
    ok(sameBytes(held[0], BRICK) && sameBytes(held[1], LEAF) && unlucky.where === 'here' && stopped === 1 && said.length === 1, `one that dies is stopped, and what it held is read on the page's own thread (${said[0]})`);
    const after = asked.length;
    ok(sameBytes(await read(unlucky, PAINT), PAINT) && asked.length === after, 'as is all that comes after, with no second worker');
    delete g.Worker;
    said.length = 0;
    const without = new PackedPictures();
    ok(sameBytes(await read(without, PAINT), PAINT) && sameBytes(await read(without, LEAF), LEAF) && without.where === 'here' && said.length === 1 && /no workers/.test(said[0]), `and a browser that has none is told so, once (${said[0]})`);
    delete g.postMessage;
    delete g.onmessage;
  }

  // ---------------------------------------------------------------- 11. what only the running game does, as its text
  const text = (f: string): string => readFileSync(new URL(`../../../src/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  ok(text('core/gpu/start.ts').includes("packedPictures.blocks = granted.includes('texture-compression-bc');"), 'whether the card takes the blocks is what its device was granted');
  const main = text('main.ts');
  ok(main.includes("packedPictures.tell = (words) => this.messages.say('system', words);") && main.includes('    packedPictures.leaveOut = S.pictureSharpness;\n') && main.includes("      case 'pictureSharpness':\n"), 'the word on a card without them goes on the message line, and the sharpness is the setting\'s, at the start and as it is moved');
  ok(text('core/settings.ts').includes('  pictureSharpness: 0,\n'), 'and stands at Full for everyone');
} finally {
  Object.assign(g, { fetch: real.fetch, createImageBitmap: real.createImageBitmap, document: real.document, ImageData: real.ImageData, Worker: real.Worker });
  console.warn = real.warn;
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`\npacked pictures: ${checks} checks passed`);
// The warm-up's own channel (`patchWarm.ts`) would keep the process waiting.
process.exit(0);
