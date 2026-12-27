// The game's one list of pictures (`src/world/sharedImages.ts`): each distinct picture the model files embed is decoded once and
// put on the card once for every way it is drawn, whichever packs wear it, and goes with its last wearer, where three's
// GLTFLoader decodes every file's copy apart and keeps each ImageBitmap for the texture's life. Through the game's own AssetPack
// over GLBs written here: imports folders and converted packs, whose models scroll, play, shift and layer their pictures, stand in
// rooms, carry lower levels and collider-only pieces.
//
// Held: only what scrolls keeps a texture of its own; a texture stays for as long as anything wears it (another pack, a row that
// borrowed it, a window with a renderer of its own) and is off the card and out of the page the moment nothing does; a model that
// lands late, a file that fails and a folder let go in the middle of a load leave nothing; three travels on, the list holds what
// stands; the same world loaded again sends nothing up twice. And a picture's decoded copy goes once every texture of it is on the
// card, its size staying for the leaf cards, and is decoded again for a later file that draws it another way (asked for twice where
// the decoder refuses), never under a file still loading or a window. The card is stood in for under three's own upkeep of
// textures (`Textures`).
//   node tools/swg/tests/importImages.test.ts
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import Textures from 'three/src/renderers/common/Textures.js';
import { buildGlb } from '../sceneglb.mjs';
import { AssetPack, lowerLevels, type LoadedModel } from '../../../src/world/assetPack.ts';
import { texturesOf } from '../../../src/world/mobiles/lookShare.ts';
import { cardPerObject } from '../../../src/core/gpu/gpuCard.ts';
import { SharedImages, pictureKey, sharedImages, smallPictureOf } from '../../../src/world/sharedImages.ts';
import { RowMaterials } from '../../../src/world/rowMaterials.ts';
import { surfaces } from '../../../src/world/surfaces.ts';
import { reflectiveCount } from '../../../src/world/envmap.ts';
import { fileOf, listEmpty as empty } from './listedPictures.ts';

let checks = 0;
function ok(cond: boolean, what: string): void {
  assert.ok(cond, what);
  checks++;
  console.log(`  ok ${what}`);
}

const SIDE = 1024;
/** A stand-in picture's bytes: what the decoder is handed, told apart only by its bytes. */
const picture = (seed: number): Buffer => {
  const b = Buffer.alloc(4096);
  b.set([0x89, 0x50, 0x4e, 0x47], 0);
  for (let i = 8; i < b.length; i++) b[i] = (i * 31 + seed * 97) & 255;
  return b;
};
/** A whole PNG of 4 by 4, its pixels packed as they are: two of them differ in their pixels and checksums alone. */
const png = (seed: number): Buffer => {
  const chunk = (kind: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(kind, 'latin1'), data]);
    const [length, crc] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(data.length);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const rows = Buffer.alloc(4 * 17);
  for (let i = 0; i < rows.length; i++) rows[i] = i % 17 ? (i * 31 + seed * 97) & 255 : 0;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', Buffer.from('00000004000000040806000000', 'hex')), chunk('IDAT', deflateSync(rows, { level: 0 })), chunk('IEND', Buffer.alloc(0))]);
};
const P1 = picture(1);
const P2 = png(2);
const P3 = png(3);
const P4 = picture(4);

/**
 * A file written here: the pictures it embeds, its texture entries (each a picture's number, those of `clamped` under a clamped
 * sampler), its materials as glTF has them, and a triangle a piece (of no positions the file holds, where it is `broken`).
 */
interface Made {
  pictures: Buffer[];
  textures: number[];
  clamped?: number[];
  materials: Record<string, unknown>[];
  pieces: { node: string; material: number; lower?: boolean }[];
  broken?: boolean;
}
/** A material wearing texture entry `i` as its colour, with whatever else the test gives it (`normal` a texture entry too). */
const wears = (name: string, i: number, more: { normal?: number; swg?: unknown; extras?: Record<string, unknown>; at?: Record<string, unknown> } = {}): Record<string, unknown> => ({
  name,
  pbrMetallicRoughness: { baseColorTexture: { index: i, ...(more.at ? { extensions: { KHR_texture_transform: more.at } } : {}) } },
  ...(more.normal !== undefined ? { normalTexture: { index: more.normal } } : {}),
  ...(more.swg || more.extras ? { extras: { ...more.extras, ...(more.swg ? { swg: more.swg } : {}) } } : {}),
});
function made(o: Made): Buffer {
  const parts = [Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer), Buffer.from(new Float32Array([0, 0, 1, 0, 0, 1]).buffer), ...o.pictures];
  const views: { buffer: number; byteOffset: number; byteLength: number }[] = [];
  let off = 0;
  for (const p of parts) {
    views.push({ buffer: 0, byteOffset: off, byteLength: p.length });
    off += p.length;
  }
  const own = o.pieces.flatMap((p, i) => (p.lower ? [] : [i]));
  const lower = o.pieces.flatMap((p, i) => (p.lower ? [i] : []));
  const json = {
    asset: { version: '2.0' },
    extensionsUsed: ['KHR_texture_transform'],
    scene: 0,
    scenes: [{ nodes: own }, ...(lower.length ? [{ name: 'lods', nodes: lower }] : [])],
    nodes: o.pieces.map((p, i) => ({ mesh: i, name: p.node })),
    meshes: o.pieces.map((p) => ({ primitives: [{ attributes: { POSITION: o.broken ? 9 : 0, TEXCOORD_0: 1 }, material: p.material }] })),
    materials: o.materials,
    textures: o.textures.map((source, i) => ({ source, sampler: o.clamped?.includes(i) ? 1 : 0 })),
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }, { magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
    images: o.pictures.map((_, i) => ({ bufferView: 2 + i, mimeType: 'image/png', name: `picture_${i}` })),
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC2' },
    ],
    bufferViews: views,
    buffers: [{ byteLength: off }],
  };
  return buildGlb(json, Buffer.concat(parts));
}
const pieces = (...materials: number[]) => materials.map((material, i) => ({ node: `piece${i}`, material }));
const flows = { scroll: { map: [0.4, 0] } };
const wallOf = (p: Buffer, at?: Record<string, unknown>) => made({ pictures: [p], textures: [0], materials: [wears('wall', 0, { at })], pieces: pieces(0) });

const tmp = mkdtempSync(join(tmpdir(), 'swg3js-import-images-'));
const FILES: Record<string, Buffer> = {
  'wall_a.glb': wallOf(P1),
  'wall_b.glb': wallOf(P1),
  'door.glb': made({ pictures: [P2, P1], textures: [0, 1], clamped: [1], materials: [wears('wall', 0, { normal: 1 })], pieces: pieces(0) }),
};
const MADE: Record<string, Buffer> = {
  'wall.glb': wallOf(P1),
  // A still wall and a flowing one of the same picture, each through a texture entry of its own, in either order, and
  // through one entry both wear.
  'still_first.glb': made({ pictures: [P1], textures: [0, 0], materials: [wears('still', 0), wears('flows', 1, { swg: flows })], pieces: pieces(0, 1) }),
  'flows_first.glb': made({ pictures: [P1], textures: [0, 0], materials: [wears('flows', 0, { swg: flows }), wears('still', 1)], pieces: pieces(0, 1) }),
  'one_entry.glb': made({ pictures: [P1], textures: [0], materials: [wears('flows', 0, { swg: flows }), wears('still', 0)], pieces: pieces(0, 1) }),
  // A flip-book of three pictures: a still wall of the second through an entry of its own, and one wearing the very entry
  // the flip-book names.
  'flip.glb': made({
    pictures: [P1, P2, P3],
    textures: [0, 1, 2, 1],
    materials: [wears('plays', 0, { swg: { anim: { mode: 'loop', seconds: [0.1, 0.1], map: [0, 1, 2] } } }), wears('still', 3), wears('frame', 1)],
    pieces: pieces(0, 1, 2),
  }),
  // A flip-book of two and a flowing surface of the second.
  'both.glb': made({
    pictures: [P1, P2],
    textures: [0, 1, 1],
    materials: [wears('turns', 0, { swg: { anim: { mode: 'loop', seconds: [0.1, 0.1], map: [0, 1] } } }), wears('flows', 2, { swg: flows })],
    pieces: pieces(0, 1),
  }),
  'wall_2.glb': wallOf(P2),
  // A detail layer's picture beside its material's slots, worn as a still wall's colour too.
  'detail.glb': made({ pictures: [P1, P3], textures: [0, 1], materials: [wears('layered', 0, { swg: { detail: 1 } }), wears('still', 1)], pieces: pieces(0, 1) }),
  'wall_3.glb': wallOf(P3),
  // One picture shifted, turned, scaled and as it is.
  'shifted.glb': made({
    pictures: [P1],
    textures: [0],
    materials: [wears('a', 0, { at: { offset: [0.25, 0] } }), wears('b', 0, { at: { offset: [0.5, 0] } }), wears('c', 0, { at: { offset: [0.25, 0] } }), wears('d', 0, { at: { rotation: 0.5 } }), wears('e', 0, { at: { scale: [2, 2] } }), wears('f', 0)],
    pieces: pieces(0, 1, 2, 3, 4, 5),
  }),
  // A house whose outside and room wear one material, the room another besides; a model with a lower level and a collider-only
  // piece.
  'house.glb': made({ pictures: [P1], textures: [0], materials: [wears('wall', 0), wears('plaster', 0)], pieces: [{ node: 'cell:0:exterior', material: 0 }, { node: 'cell:1:room', material: 0 }, { node: 'cell:1:other', material: 1 }] }),
  'lower.glb': made({
    pictures: [P1],
    textures: [0, 0, 0],
    materials: [wears('wall', 0), wears('wall_low', 1), wears('solid', 2, { extras: { swgColliderOnly: true } })],
    pieces: [{ node: 'model', material: 0 }, { node: 'solid', material: 2 }, { node: 'lod:2', material: 1, lower: true }],
  }),
};
/** The second folder's, and files whose loads are held up, fail, or want a picture another way once its decoded copy has gone. */
const LATER: Record<string, Buffer> = {
  ...MADE,
  'held.glb': made({ pictures: [P1, P4], textures: [0, 1], materials: [wears('wall', 0), wears('sign', 1)], pieces: pieces(0, 1) }),
  'sign_moved.glb': wallOf(P4, { offset: [0.25, 0] }),
  'moved.glb': wallOf(P1, { offset: [0.75, 0] }),
  'moved_too.glb': wallOf(P1, { offset: [0.75, 0] }),
  'broken.glb': made({ pictures: [P1, P2], textures: [0, 1], materials: [wears('wall', 0), wears('sign', 1)], pieces: pieces(0, 1), broken: true }),
};
const def = (id: string) => ({ id, file: `${id}.glb`, bounds: { min: [0, 0, 0], max: [1, 1, 0] }, ...(id === 'lower' ? { lods: [{ level: 0, near: 0, far: 20, tris: 1, prims: 1 }, { level: 2, near: 20, far: 500, tris: 1, prims: 1 }] } : {}) });
const MADE_IDS = Object.keys(MADE).map((f) => f.slice(0, -4));
const folder = (dir: string, planet: string, files: Record<string, Buffer>): void => {
  mkdirSync(join(tmp, 'site', dir), { recursive: true });
  for (const [f, b] of Object.entries(files)) writeFileSync(join(tmp, 'site', dir, f), b);
  writeFileSync(join(tmp, 'site', dir, 'manifest.json'), JSON.stringify({ planet, categories: { props: Object.keys(files).map((f) => def(f.slice(0, -4))) } }));
};
folder('imports-private', 'imported', FILES);
folder('imports-made', 'imported', MADE);
folder('imports-later', 'imported', LATER);
folder(join('assets-private', 'conv'), 'conv', FILES);
folder(join('assets-private', 'conv_made'), 'conv_made', MADE);
folder(join('assets-private', 'lend'), 'lend', { 'sign.glb': wallOf(P4) });

const SITE = 'http://import-images.test/';
const realFetch = globalThis.fetch;
const g = globalThis as unknown as { self?: unknown; createImageBitmap?: unknown; ProgressEvent?: unknown };
const hadSelf = 'self' in g;
const hadProgress = 'ProgressEvent' in g;
const realBitmap = g.createImageBitmap;
let decoded = 0;
g.self ??= globalThis;
g.ProgressEvent ??= class extends Event {
  constructor(type: string, init: Record<string, unknown> = {}) {
    super(type);
    Object.assign(this, init);
  }
};
/** A decoded picture: which one it is, and nothing once closed, its size included (as the browser's own). */
class Bitmap {
  readonly of: number;
  width = SIDE;
  height = SIDE;
  open = true;
  constructor(of: number) {
    this.of = of;
  }
  close(): void {
    this.open = false;
    this.width = 0;
    this.height = 0;
  }
}
/** The decoder is held at the fourth picture until this answers. */
let gate: Promise<void> | null = null;
/** How many of the next pictures the decoder refuses, and every picture it made. */
let refuse = 0;
const bitmaps: Bitmap[] = [];
g.createImageBitmap = async (blob: Blob) => {
  decoded++;
  const bytes = Buffer.from(await blob.arrayBuffer());
  const of = [P1, P2, P3, P4].findIndex((p) => p.equals(bytes)) + 1;
  if (of === 4) await gate;
  if (refuse > 0) {
    refuse--;
    throw new Error('out of memory');
  }
  const b = new Bitmap(of);
  bitmaps.push(b);
  return b;
};
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
  if (url.startsWith('blob:')) return realFetch(input as RequestInfo, init);
  const file = url.startsWith(SITE) ? join(tmp, 'site', ...url.slice(SITE.length).split('/')) : '';
  if (!file || !existsSync(file)) return new Response('missing', { status: 404, headers: { 'content-type': 'text/plain' } });
  const type = file.endsWith('.json') ? 'application/json' : 'model/gltf-binary';
  return new Response(readFileSync(file), { status: 200, headers: { 'content-type': type } });
}) as typeof fetch;

const mat = (m: LoadedModel, i = 0) => m.primitives[i].material as THREE.MeshStandardMaterial;
/** The colour texture of a model's `i`th piece. */
const map = (m: LoadedModel, i = 0): THREE.Texture => mat(m, i).map!;

/**
 * The graphics card, stood in for: three's own upkeep of textures (`Textures`, the WebGPU renderer's) over a backend that
 * writes down which textures stand on it, which picture each shows (nought for none) and what was sent. `draw` is a first
 * draw: every texture of every material brought up to date, as the renderer's bindings do.
 */
class Card {
  readonly on = new Map<THREE.Texture, number>();
  sent = 0;
  /** Pictures sent up from a decoded copy already closed: the browser refuses those, and three goes on without a word. */
  refused = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly textures: any;
  constructor() {
    const nothing = (): void => {};
    const backend = {
      createTexture: (t: THREE.Texture) => this.on.set(t, 0),
      updateTexture: (t: THREE.Texture, { image }: { image: Partial<Bitmap> }) => {
        this.sent++;
        if (image.open) this.on.set(t, image.of!);
        else this.refused++;
      },
      generateMipmaps: nothing,
      destroyTexture: (t: THREE.Texture) => this.on.delete(t),
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.textures = new Textures({ getRenderTarget: () => null } as any, backend as any, { createTexture: nothing, updateTexture: nothing, destroyTexture: nothing } as any);
  }
  draw(materials: Iterable<THREE.Material>): void {
    const all = new Set<THREE.Texture>();
    for (const m of materials) texturesOf(m, all);
    for (const t of all) this.textures.updateTexture(t);
  }
}
/** Every material a model draws with, its lower levels' too. */
const materialsOf = (m: LoadedModel): THREE.Material[] => [...m.primitives, ...lowerLevels(m).flatMap((l) => l.primitives)].map((p) => p.material);
/** Let every promise already kept answer (a pack's dispose lets its materials go behind one). */
const settled = () => new Promise((r) => setTimeout(r, 0));

try {
  // ---------------------------------------------------------------- 0. what a picture is told apart by
  {
    const key = (b: Buffer) => pictureKey(new Uint8Array(b).buffer);
    const [two, three, one] = [await key(P2), await key(P3), await key(P1)];
    ok(P2.length === P3.length && two !== three && two === (await key(png(2))) && two.startsWith('png'), `two PNGs of one length are told apart by the checksums they carry (${two} and ${three})`);
    // One byte of the pixels' own checksum turned, and one of their chunk's: either alone tells two apart.
    const turned = (at: number) => Buffer.from(P2.map((v, i) => (i === at ? v ^ 1 : v)));
    const idat = P2.length - 12;
    ok(new Set([two, await key(turned(idat - 5)), await key(turned(idat - 1))]).size === 3, 'by the one of their pixels as by the one of their packed bytes');
    const cut = P2.subarray(0, P2.length - 5);
    const more = Buffer.concat([P2, Buffer.from([0])]);
    const pieces = Buffer.concat([P2.subarray(0, 33), ...Array.from({ length: 16 }, () => Buffer.from('0000000049444154' + crc32(Buffer.from('IDAT')).toString(16).padStart(8, '0'), 'hex')), P2.subarray(33)]);
    const by = await Promise.all([P1, cut, more, pieces].map(key));
    ok(one === by[0] && by.every((k) => /^[0-9a-f]{40}$/.test(k)) && new Set(by).size === 4, 'and any other file, a PNG cut short, with more behind it or in many pieces among them, by its SHA-1');
  }

  // ---------------------------------------------------------------- 1. one picture per distinct image, one texture per way it is drawn
  const pack = await AssetPack.load('imported', SITE, { dir: 'imports-private/' });
  ok(!!pack && pack.imported, 'an imports folder loads');
  sharedImages.slant = 8;
  const a = await pack!.model('wall_a');
  const versionAfterA = map(a).source.version;
  const b = await pack!.model('wall_b');
  const door = await pack!.model('door');
  const pics = sharedImages.pictures;
  ok(decoded === 2, `two distinct pictures decoded for four uses (${decoded})`);
  ok(pics.asked === 4 && pics.decoded === 2 && pics.worn === 3 && pics.wearers === 4, `the list counts what it shared and who wears it (${JSON.stringify(pics)})`);
  const each = SIDE * SIDE * 4;
  ok(sharedImages.askedBytes === 4 * each && sharedImages.decodedBytes === 2 * each, `the decoded bytes are halved: ${pics.askedMB} MB of pictures asked, ${pics.decodedMB} MB decoded`);
  const ma = map(a), mb = map(b);
  ok(ma === mb, 'the two walls wear one texture (one ImageBitmap, one copy on the card)');
  ok(mb.source.version === versionAfterA, `a later file's clone leaves the source's version alone, which a window's WebGL renderer would read as a picture to send up again (${versionAfterA} -> ${mb.source.version})`);
  ok(mb.version > 0, 'the clone itself is marked for its first upload');
  const dn = mat(door).normalMap!, dc = map(door);
  ok(dn.source === ma.source && dc.source !== ma.source, "the door's normal map shares the walls' picture and its colour is a picture of its own");
  ok(dn.wrapS === THREE.ClampToEdgeWrapping && ma.wrapS === THREE.RepeatWrapping, "each use keeps its own file's sampler (the door's clamped, the walls' repeated)");
  ok(ma.colorSpace === THREE.SRGBColorSpace && dn.colorSpace !== THREE.SRGBColorSpace, 'each use keeps its own colour space (colour sRGB, normal linear)');
  ok(ma.flipY === false && dn.flipY === false && ma.generateMipmaps === true, "glTF's own texture defaults: no flip, mipmaps where the filter wants them");
  ok(ma.anisotropy === 8 && dn.anisotropy === 8 && dc.anisotropy === 8, `each stays as sharp along a slant as the list is told (${ma.anisotropy})`);
  {
    // The game tells it the ground's own number, and before it asks for any model: a later change would keep two textures of a picture.
    const main = readFileSync(new URL('../../../src/main.ts', import.meta.url), 'utf8');
    const told = main.indexOf('sharedImages.slant = World.anisotropy;');
    ok(told > main.indexOf('World.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());') && main.indexOf('sharedImages.slant', told + 1) < 0 && new SharedImages().slant === 1, "the game gives it the ground's own, once, and a list nobody told reads plainly");
  }
  // What `__debug.imports()` says of the list: its size, how much of it the card has, what a copy a wearer would cost besides, and
  // the kinds that weigh the most.
  const weighs = (n: number): number => Math.round((n * each * 1.34) / 1048576);
  ok(pics.wornMB === weighs(3) && pics.cardMB === 0 && pics.savedMB === weighs(1), `the list says its size, that the card has none of it yet, and what the walls' one texture saves (${pics.wornMB}, ${pics.cardMB}, ${pics.savedMB} MB)`);
  ok(JSON.stringify(pics.biggest) === JSON.stringify([{ kind: 'map, 1024 x 1024', worn: 2, wearers: 3, MB: weighs(2) }, { kind: 'normalMap, 1024 x 1024', worn: 1, wearers: 1, MB: weighs(1) }]), `and its kinds by the slot a texture is worn on and its size, the heaviest first (${JSON.stringify(pics.biggest)})`);
  {
    const many = Array.from({ length: 12 }, (_, i) => ({ seed: 100 + i, w: 64 * (i + 1), h: 64 }));
    let twice: THREE.Texture[] = [];
    const file = await fileOf(many, (t) => {
      // The first picture again, once read by the model's second coordinate set and once as it was.
      twice = [Object.assign(t[0].clone(), { channel: 1 }), t[0].clone()];
      return new THREE.Group().add(...[...t, ...twice].map((map) => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map }))));
    });
    const hold = await sharedImages.land(file);
    ok(hold.textures.length === 13 && sharedImages.owns(twice[0]) && !sharedImages.owns(twice[1]), 'a picture read by another coordinate set is a texture of its own, and one drawn alike is not');
    const kinds = sharedImages.pictures.biggest.map((k) => k.kind);
    ok(kinds.join('; ') === ['map, 1024 x 1024', 'normalMap, 1024 x 1024', ...[768, 704, 640, 576, 512, 448, 384, 320].map((w) => `map, ${w} x 64`)].join('; '), `of fourteen kinds the ten heaviest are named (${kinds.length})`);
    hold.give();
    ok(sharedImages.pictures.worn === 3, 'and gone they are named no more');
  }

  // ---------------------------------------------------------------- 2. a converted pack is on the same list
  decoded = 0;
  const conv = await AssetPack.load('conv', SITE);
  const ca = await conv!.model('wall_a');
  const cb = await conv!.model('wall_b');
  const cd = await conv!.model('door');
  ok(!!conv && !conv.imported && decoded === 0, `a converted pack embedding the same pictures decodes none of them again (${decoded})`);
  ok(map(ca) === ma && map(cb) === ma && map(cd) === dc && mat(cd).normalMap === dn, 'and its models wear the very textures the imports folder wears');
  const card = new Card();
  card.draw([a, b, door, ca, cb, cd].flatMap(materialsOf));
  ok(card.on.size === 3 && card.sent === 3, `both packs drawn, each texture is sent up once (${card.sent})`);
  ok(sharedImages.pictures.cardMB === weighs(3) && sharedImages.pictures.savedMB === weighs(5), `and the list says the card has them all, and what eight wearers of three textures save (${sharedImages.pictures.cardMB}, ${sharedImages.pictures.savedMB} MB)`);
  await settled();
  pack!.dispose();
  await settled();
  card.draw([ca, cb, cd].flatMap(materialsOf));
  ok(card.on.size === 3 && card.on.get(ma) === 1 && card.on.get(dc) === 2 && card.on.get(dn) === 1 && card.sent === 3, 'one of them let go, the other still shows every picture, and none is sent up again');

  // ---------------------------------------------------------------- 3. one texture for each picture drawn alike, and no more
  const all = await AssetPack.load('imported', SITE, { dir: 'imports-made/' });
  const m: Record<string, LoadedModel> = {};
  for (const id of MADE_IDS) m[id] = await all!.model(id);
  const wall = map(m.wall);
  ok(wall === ma, 'a wall of another folder wears the texture that already stands');
  // What flows keeps its own, whichever of the two the file names first, and no still wall is given it.
  ok(map(m.still_first, 0) === wall && map(m.flows_first, 1) === wall, 'a still wall beside a flowing one of the same picture wears the texture every still wall wears');
  const flowing = [map(m.still_first, 1), map(m.flows_first, 0), map(m.one_entry, 0)];
  ok(new Set([wall, ...flowing]).size === 4, 'and the flowing ones keep textures of their own');
  ok(map(m.one_entry, 1) === flowing[2], 'a texture a flowing surface wears is left alone wherever else its file wears it');
  for (const x of [mat(m.still_first, 1), mat(m.flows_first, 0)]) surfaces.adopt(x);
  surfaces.update(100, null);
  for (let i = 1; i <= 8; i++) surfaces.update(100 + i * 0.05, null);
  ok(flowing[0].offset.x > 0 && flowing[1].offset.x > 0 && wall.offset.x === 0 && flowing[2].offset.x === 0, `as they flow the still walls stand still (${flowing[0].offset.x.toFixed(2)} against ${wall.offset.x})`);
  // A flip-book's pictures, the frames no slot names among them.
  ok(map(m.flip, 1) === map(m.wall_2) && map(m.flip, 2) === map(m.wall_2), "walls of a flip-book's second picture wear the texture every wall of it wears, through the very entry the flip-book names too");
  surfaces.adopt(mat(m.flip, 0));
  const frames = new Set<THREE.Texture>();
  for (let i = 9; i < 30; i++) {
    surfaces.update(100 + i * 0.05, null);
    frames.add(map(m.flip, 0));
  }
  ok(frames.size === 3 && frames.has(wall) && frames.has(map(m.wall_2)) && frames.has(map(m.wall_3)), `and the flip-book plays the textures the still walls of its three pictures wear (${frames.size})`);
  ok(map(m.both, 0) === wall && map(m.both, 1) !== map(m.wall_2) && map(m.both, 1).source === map(m.wall_2).source, 'in one file, a flip-book shares its pictures and what flows keeps its own');
  // A detail layer's picture, which no slot of its material names.
  const detailOf = (x: LoadedModel): THREE.Texture | null => surfaces.detailTexture(mat(x, 0).userData.swgDetail as string);
  const layer = detailOf(m.detail);
  ok(!!layer && layer === map(m.wall_3) && map(m.detail, 1) === layer, "a detail layer's picture is the texture every wall of it wears");
  // Shifted, turned and scaled.
  const s = [0, 1, 2, 3, 4, 5].map((i) => map(m.shifted, i));
  ok(s[0] !== s[1] && s[0] === s[2] && s[0].offset.x === 0.25 && s[1].offset.x === 0.5, 'two offsets are two textures, two equal offsets one');
  ok(new Set(s).size === 5 && s[3].rotation === 0.5 && s[4].repeat.x === 2 && s[5] === wall, 'a turned one and a scaled one are their own, and the one as it is wears the shared one');
  // A room's copy of a material, a lower level and a collider-only piece.
  ok(m.house.primitives.length === 3 && mat(m.house, 0) !== mat(m.house, 1) && mat(m.house, 1).userData.interior === true, "a room's piece wears a copy of its own of the material");
  ok(map(m.house, 0) === wall && map(m.house, 1) === wall, "and the room's copy and its original hold the same shared texture");
  const low = lowerLevels(m.lower)[0]?.primitives[0].material as THREE.MeshStandardMaterial | undefined;
  const solid = m.lower.colliderOnly?.[0].material as THREE.MeshStandardMaterial | undefined;
  ok(map(m.lower) === wall && low?.map === wall && solid?.map === wall, "a lower level's and a collider-only piece's textures are shared as the model's own");
  // Three pictures as they are, the first's four moved copies, and the four flowing.
  const told = all!.pictures;
  ok(told.worn === 3 + 4 + 4 && told.wornMB === Math.round((11 * each * 1.34) / 1048576), `the folder says what it wears (${JSON.stringify(told)})`);

  // ---------------------------------------------------------------- 4. on the card: once a texture, for as long as something wears it
  const drawn = MADE_IDS.flatMap((id) => materialsOf(m[id]));
  card.sent = 0;
  card.draw(drawn);
  ok(card.sent === 9 && card.on.size === 12 && sharedImages.pictures.worn === 12, `every model drawn, the card is sent what does not stand already and holds a copy for each texture on the list (${card.sent} sent, ${card.on.size} for ${sharedImages.pictures.worn})`);
  // A row's looks: one borrows a picture of a pack that is then let go, one is tinted.
  const lend = await AssetPack.load('lend', SITE);
  const sign = await lend!.model('sign');
  const lent = map(sign);
  const looks = new RowMaterials({ forget() {} });
  const row = {};
  const borrowed = looks.wear(row, mat(m.wall), [{ of: 'wall', map: 'lend:sign/wall' }], m.wall.primitives[0].geometry, () => ({ material: mat(sign), geometry: sign.primitives[0].geometry, skinned: false })) as THREE.MeshStandardMaterial;
  const tinted = looks.wear(row, mat(m.wall), [{ of: 'wall', tint: '#808080' }], m.wall.primitives[0].geometry, () => null) as THREE.MeshStandardMaterial;
  ok(borrowed.map === lent && tinted.map === wall, "a row's looks: one wears another pack's picture, one its own model's");
  card.draw([borrowed, tinted]);
  const lentBy = lend!.loadedMaterials();
  lend!.dispose();
  await settled();
  card.draw([borrowed]);
  ok(card.on.get(lent) === 4 && card.sent === 10, 'the pack that lent a picture let go, the row still shows it');
  looks.release(row);
  ok(looks.spares === 2 && card.on.has(lent), 'the row gone, its copy is kept for the next one with its picture');
  looks.dropSpares(lentBy);
  ok(looks.spares === 1 && !card.on.has(lent) && card.on.has(wall), "and goes, the picture with it, where the lender's materials are named as going");
  // A model that lands after its folder was let go.
  let landed = 0;
  const wearers = sharedImages.pictures.wearers;
  const late = await AssetPack.load('imported', SITE, { dir: 'imports-made/' });
  const lateWall = late!.model('wall').then((x) => (landed++, x));
  late!.dispose();
  const lateModel = await lateWall;
  ok(landed === 1 && late!.pictures.worn === 0 && sharedImages.pictures.wearers === wearers && map(lateModel) !== wall, 'a model landing after its folder was let go wears nothing of the list');
  looks.clear();
  all!.dispose();
  await settled();
  ok(card.on.size === 3 && sharedImages.pictures.worn === 3 && [...card.on.values()].every((p) => p > 0), `the folder let go, the card is left with what the other pack wears (${card.on.size})`);

  // ---------------------------------------------------------------- 5. there and back: only what is new goes up
  const again = await AssetPack.load('imported', SITE, { dir: 'imports-made/' });
  const n: LoadedModel[] = [];
  for (const id of MADE_IDS) n.push(await again!.model(id));
  card.sent = 0;
  card.draw(n.flatMap(materialsOf));
  ok(card.sent === 9 && card.refused === 0 && card.on.size === 12 && [...card.on.values()].every((p) => p > 0), `read again, what stood all along is not sent up again and the rest is, whole (${card.sent} of ${again!.pictures.worn})`);
  ok(map(n[0]) === wall, 'its walls on the texture that stood');
  again!.dispose();
  await settled();
  ok(card.on.size === 3, 'and that load goes as the first did');

  // ---------------------------------------------------------------- 6. a world left: gone with it, not when the collector comes by
  conv!.dispose();
  await settled();
  ok(card.on.size === 0 && empty(), "the last pack let go, nothing is on the card or on the list before the next world's comes");
  {
    const registered = reflectiveCount();
    const from = bitmaps.length;
    const left = await AssetPack.load('conv_made', SITE, { layout: false });
    const stood: LoadedModel[] = [];
    for (const id of ['wall', 'wall_2', 'house', 'lower', 'detail']) stood.push(await left!.model(id));
    const screen = new Card();
    screen.draw(stood.flatMap(materialsOf));
    const worn = new Set(stood.flatMap(materialsOf)).size;
    ok(reflectiveCount() - registered === worn, `the reflections' registry holds the materials its models wear and no other, a room's copy without the one it was copied from (${reflectiveCount() - registered} for ${worn})`);
    const coming = left!.model('shifted');
    left!.dispose();
    await coming;
    await settled();
    const [on, open, still] = [screen.on.size, bitmaps.slice(from).filter((b) => b.open).length, reflectiveCount() - registered];
    ok(on === 0 && open === 0 && still === 0 && empty(), `let go, nothing of it is on the card, decoded in the page, registered or listed, a model that was still loading among it (${on}, ${open}, ${still})`);
    // Three travels: the list holds what stands, and nothing of where one has been.
    const sizes: string[] = [];
    for (const id of ['conv_made', 'conv', 'conv_made']) {
      const there = await AssetPack.load(id, SITE, { layout: false });
      for (const x of id === 'conv' ? ['wall_a', 'wall_b', 'door'] : MADE_IDS) screen.draw(materialsOf(await there!.model(x)));
      sizes.push(`${sharedImages.pictures.worn} for ${there!.pictures.worn}`);
      there!.dispose();
      surfaces.sweep();
      await settled();
      sizes.push(`${screen.on.size} left`);
    }
    ok(sizes.join() === '11 for 11,0 left,3 for 3,0 left,11 for 11,0 left' && empty(), `three travels on, the list never holds more than what stands (${sizes.join(', ')})`);
    // A world loaded again where one stands keeps its pictures across: held once more, let go, read again, given back.
    const here = await AssetPack.load('conv_made', SITE, { layout: false });
    for (const x of MADE_IDS) screen.draw(materialsOf(await here!.model(x)));
    await settled();
    const held = here!.holdPictures();
    here!.dispose();
    await settled();
    decoded = 0;
    screen.sent = 0;
    const same = await AssetPack.load('conv_made', SITE, { layout: false });
    const back = [await same!.model('wall'), await same!.model('wall_2'), await same!.model('shifted')];
    screen.draw(back.flatMap(materialsOf));
    ok(decoded === 0 && screen.sent === 0 && screen.on.size === 11, `the same world loaded again decodes and sends up nothing it already had (${decoded}, ${screen.sent})`);
    for (const h of held) h.give();
    ok(screen.on.size === 6 && same!.pictures.worn === 6, `and what it no longer wears goes as the old hold is given back (${screen.on.size})`);
    same!.dispose();
    await settled();
    surfaces.sweep();
    ok(screen.on.size === 0 && empty(), 'the rest with it');
  }

  // ---------------------------------------------------------------- 7. the decoded copy let go once the card has it
  const doc = globalThis as unknown as { document?: unknown };
  const hadDocument = doc.document;
  const small: { drawn: Bitmap | null; whole: boolean; width: number }[] = [];
  doc.document = {
    createElement: () => {
      const c = { drawn: null as Bitmap | null, whole: false, width: 0, height: 0, getContext: () => ({ drawImage: (i: Bitmap) => Object.assign(c, { drawn: i, whole: i.open }) }) };
      small.push(c);
      return c;
    },
  };
  sharedImages.small = true;
  try {
    const later = await AssetPack.load('imported', SITE, { dir: 'imports-later/' });
    const before = bitmaps.length;
    /** The decoded copies this part's folders made that are still open, and how many pictures the list decoded a second time. */
    const open = () => bitmaps.slice(before).filter((b) => b.open).length;
    let again0 = sharedImages.again;
    const again = () => sharedImages.again - again0;
    const openMB = () => sharedImages.pictures.openMB;
    const screen = new Card();
    const draw = (...models: LoadedModel[]) => screen.draw(models.flatMap(materialsOf));
    const shows = (t: THREE.Texture) => screen.on.get(t);
    const bitmap = (t: THREE.Texture) => t.image as Partial<Bitmap>;
    const sizeOf = (x: LoadedModel): string => {
      const u = cardPerObject().mapSize as unknown as { value: THREE.Vector2; update(f: { material: THREE.Material }): void };
      u.update({ material: mat(x) });
      return `${u.value.x} x ${u.value.y}`;
    };
    /** The surfaces' own update, which sends what a flip-book will play up to this card. */
    const step = (t: number) => surfaces.update(t, { initTexture: (x: THREE.Texture) => screen.textures.updateTexture(x) } as unknown as THREE.WebGLRenderer);
    const one = await later!.model('wall');
    const two = await later!.model('wall_2');
    const three = await later!.model('wall_3');
    const t1 = map(one);
    const first = bitmap(t1) as Bitmap;
    const sizeBefore = sizeOf(one);
    await settled();
    ok(first.open && openMB() === 12, 'a picture not on the card yet stays decoded');
    draw(one, two);
    ok(first.open, 'nor does the frame that sends it up let it go');
    await settled();
    ok(!first.open && !(bitmap(map(two)) instanceof Bitmap) && bitmap(map(three)).open === true && openMB() === 4, `once on the card its decoded copy goes, and one not drawn yet stays (${openMB()} MB of 12)`);
    ok(shows(t1) === 1 && shows(map(two)) === 2, 'the card holding each its own picture');
    ok(sizeBefore === `${SIDE} x ${SIDE}` && sizeOf(one) === sizeBefore, `the leaf cards read the size they read before (${sizeOf(one)})`);
    ok(small.length === 2 && small.every((c) => c.whole && c.width === 32) && smallPictureOf(t1) === (small[0] as unknown) && small[0].drawn === first && smallPictureOf(map(three)) === null, 'a small copy was drawn of each before it went, and none of the one that stays');
    draw(three);
    await settled();
    ok(openMB() === 0, 'every picture up, no decoded copy is left');

    // The same picture drawn the same way: nothing decoded, nothing sent. Drawn another way: decoded again, and right.
    decoded = 0;
    screen.sent = 0;
    const house = await later!.model('house');
    const flip = await later!.model('flip');
    draw(house, flip);
    ok(map(house) === t1 && decoded === 0 && screen.sent === 0, 'a model wearing pictures already up decodes nothing and sends nothing, a flip-book among them');
    const [shifted, flowsIn] = await Promise.all([later!.model('shifted'), later!.model('flows_first')]);
    ok(decoded === 1 && again() === 1, `two files at once needing it another way decode it again, once (${decoded})`);
    ok([0, 1, 3, 4].every((i) => bitmap(map(shifted, i)).open === true) && bitmap(map(flowsIn, 0)).open === true, 'and neither stands before it is there');
    draw(shifted, flowsIn);
    ok([0, 1, 3, 4, 5].every((i) => shows(map(shifted, i)) === 1) && shows(map(flowsIn, 0)) === 1 && screen.sent === 5, `each new way of drawing it is sent up with the right picture, the old one not again (${screen.sent})`);
    await settled();
    ok(openMB() === 0, 'and the decoded copy goes again');
    surfaces.adopt(mat(flip, 0));
    surfaces.adopt(mat(flowsIn, 0));
    const played: number[] = [];
    const wanted: number[] = [];
    for (let i = 0; i < 12; i++) {
      step(200 + i * 0.05);
      draw(flip, flowsIn);
      played.push(shows(map(flip, 0))!);
      wanted.push(surfaces.describe('plays').list.at(-1)!.frame + 1);
    }
    ok(played.join() === wanted.join() && new Set(played).size === 3 && map(flowsIn, 0).offset.x > 0 && screen.sent === 5, `the flip-book plays the right pictures and the flowing one flows, nothing sent up as they do (${played.join(' ')})`);
    const waits = await later!.model('held');
    ok(open() === 1 && bitmap(map(waits, 1)).open === true, 'a picture not drawn yet is decoded');
    later!.dispose();
    ok(open() === 0 && empty(), 'and goes with its folder');
    await settled();
    surfaces.sweep();

    // A flip-book's frame that nothing else draws is sent up before it plays, and only then is its decoded copy let go.
    const book = await AssetPack.load('imported', SITE, { dir: 'imports-later/' });
    const alone = await book!.model('flip');
    draw(alone);
    await settled();
    ok(openMB() === 4, `a flip-book drawn, the frame it has not shown stays decoded (${openMB()} MB)`);
    surfaces.adopt(mat(alone, 0));
    for (let i = 0; i < 3; i++) step(300);
    await settled();
    ok(openMB() === 0 && screen.refused === 0, 'until the surfaces send it up ahead of its turn');
    book!.dispose();
    await settled();
    surfaces.sweep();
    ok(empty() && !screen.on.size, 'the frames gone with their folder');

    // A file still loading was handed a picture that is on the card meanwhile: it is not let go under it.
    const other = await AssetPack.load('imported', SITE, { dir: 'imports-later/' });
    let decode = (): void => {};
    gate = new Promise((r) => (decode = r));
    const asked = sharedImages.asked;
    again0 = sharedImages.again;
    const wall1 = await other!.model('wall');
    const loading = other!.model('held');
    while (sharedImages.asked < asked + 2) await settled();
    draw(wall1);
    await settled();
    ok(bitmap(map(wall1)).open === true, 'a picture handed to a file still loading waits for it');
    decode();
    gate = null;
    const held = await loading;
    ok(map(held) === map(wall1) && again() === 0, 'which then wears the texture already there');
    await settled();
    ok(!(bitmap(map(wall1)) instanceof Bitmap) && bitmap(map(held, 1)).open === true, 'and only then does the decoded copy go');
    // A file that lands wanting a picture decoded again, its folder let go while that is awaited: nothing of it stays.
    draw(held);
    await settled();
    gate = new Promise((r) => (decode = r));
    decoded = 0;
    const going = await AssetPack.load('imported', SITE, { dir: 'imports-later/' });
    const signIn = going!.model('sign_moved');
    while (!decoded) await settled();
    going!.dispose();
    decode();
    gate = null;
    await signIn;
    await settled();
    ok(sharedImages.pictures.worn === 2 && other!.pictures.worn === 2 && openMB() === 0, `a folder let go while a picture is decoded again for it keeps nothing (${sharedImages.pictures.worn} for ${other!.pictures.worn})`);
    // Drawn by something left over after the folder was let go: nothing is sent from a copy that has gone, one never drawn before
    // the folder went among them.
    const flip2 = await other!.model('flip');
    const wereSmall = small.length;
    other!.dispose();
    ok(open() === 0 && small.length === wereSmall, 'a folder let go with pictures never drawn leaves none decoded and draws no small copy');
    draw(wall1, held, flip2);
    await settled();
    ok(screen.refused === 0, 'and nothing was ever sent up from a decoded copy already closed');
    surfaces.sweep();

    // A file that fails to load gives back what it was handed.
    const bad = await AssetPack.load('imported', SITE, { dir: 'imports-later/' });
    const why = await bad!.model('broken').then(() => null, (err: unknown) => err);
    await settled();
    ok(!!why && open() === 0 && empty(), 'a file that will not load leaves no picture behind');

    // A file still loading was handed a picture whose last wearer goes meanwhile: it is kept for the file.
    gate = new Promise((r) => (decode = r));
    const asked7 = sharedImages.asked;
    const passing = await AssetPack.load('conv_made', SITE, { layout: false });
    draw(await passing!.model('wall'));
    const staying = await AssetPack.load('imported', SITE, { dir: 'imports-later/' });
    const slow = staying!.model('held');
    while (sharedImages.asked < asked7 + 2) await settled();
    passing!.dispose();
    await settled();
    decode();
    gate = null;
    const kept = await slow;
    draw(kept);
    ok(shows(map(kept)) === 1 && shows(map(kept, 1)) === 4 && screen.refused === 0, 'a picture whose last wearer goes while a file wearing it loads is there when that lands');
    staying!.dispose();
    await settled();
    ok(open() === 0 && empty(), 'and goes with it');

    // A picture that will not decode the second time is asked for once more; refused again it is said, and the model stands.
    const short = await AssetPack.load('imported', SITE, { dir: 'imports-later/' });
    draw(await short!.model('wall'));
    await settled();
    const said: string[] = [];
    const [warn, error] = [console.warn, console.error];
    console.warn = (...x: unknown[]) => void said.push(String(x[0]));
    console.error = () => {};
    try {
      decoded = 0;
      again0 = sharedImages.again;
      refuse = 1;
      const turned = await short!.model('shifted');
      draw(turned);
      ok(decoded === 2 && again() === 1 && said.length === 0 && [0, 1, 3, 4].every((i) => shows(map(turned, i)) === 1), 'a picture refused once as it is decoded again is asked for once more, and the model shows it');
      await settled();
      refuse = 2;
      const blank = await short!.model('moved');
      ok(refuse === 0 && said.length === 1 && said[0].includes('"picture_0"') && !(bitmap(map(blank)) instanceof Bitmap), `refused twice, the model still stands and the console names the picture (${said[0]})`);
      draw(blank);
      const next = await short!.model('moved_too');
      draw(next);
      ok(said.length === 1 && map(next) !== map(blank) && shows(map(next)) === 1, 'and a later file that draws it so asks again, on a texture of its own');
    } finally {
      console.warn = warn;
      console.error = error;
    }
    short!.dispose();
    ok(open() === 0 && screen.refused === 0 && empty(), 'that folder too leaves none decoded');

    // ---------------------------------------------------------------- 8. who wears a texture is counted, never which pack
    const layers = await AssetPack.load('conv_made', SITE, { layout: false });
    const walls = await AssetPack.load('imported', SITE, { dir: 'imports-made/' });
    const frames8 = await AssetPack.load('conv_made', SITE, { layout: false });
    const turning = await frames8!.model('flip');
    const layered = await layers!.model('detail');
    const plain = await walls!.model('wall_3');
    const third = map(plain);
    ok(detailOf(layered) === third, 'a layer of one pack and a wall of another wear one texture');
    surfaces.adopt(mat(turning, 0));
    surfaces.adopt(mat(layered, 0));
    draw(layered, plain);
    frames8!.dispose();
    await settled();
    ok(shows(third) === 3, "a flip-book's last material gone, a wall of a frame only it had named still has its picture");
    layers!.dispose();
    await settled();
    surfaces.sweep();
    ok(shows(third) === 3, "the layer's last material gone, the wall still has its picture");
    const fresh = await walls!.model('detail');
    draw(fresh);
    ok(detailOf(fresh) === third && shows(third) === 3 && screen.refused === 0, 'and a new model asking for the layer gets that picture, not a blank one');
    // A second wearer giving back more than once, and a picture of a wearer's own.
    const worn8 = sharedImages.pictures.wearers;
    const twice = sharedImages.hold(mat(plain));
    const held8 = sharedImages.pictures.wearers;
    for (let i = 0; i < 3; i++) twice.give();
    ok(held8 === worn8 + 1 && sharedImages.pictures.wearers === worn8 && shows(third) === 3, 'a hold given back three times counts once, and the picture stays for who still wears it');
    const recoloured = mat(plain).clone();
    recoloured.map = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    ok(sharedImages.hold(recoloured).textures.length === 0 && !sharedImages.owns(recoloured.map) && sharedImages.owns(third), 'a picture painted for one wearer is its own and never joins the list');
    walls!.dispose();
    await settled();
    surfaces.sweep();
    ok(empty() && !shows(third), 'the last wearer gone, the picture goes');

    // ---------------------------------------------------------------- 9. a window with a renderer of its own
    const wardrobe = surfaces.withPlugin(new GLTFLoader());
    wardrobe.register((parser) => sharedImages.plugin(parser));
    /** A file a window may show, landed as one. */
    const show = async (file: string) => {
      const gltf = await wardrobe.loadAsync(`${SITE}imports-made/${file}`);
      const hold = await sharedImages.land(gltf, true);
      const worn: THREE.Material[] = [];
      gltf.scene.traverse((o) => void ((o as THREE.Mesh).isMesh && worn.push((o as THREE.Mesh).material as THREE.Material)));
      return { worn, hold, map: (worn[0] as THREE.MeshStandardMaterial).map! };
    };
    for (const order of ['before', 'after'] as const) {
      const pane = new Card();
      const world = await AssetPack.load('conv_made', SITE, { layout: false });
      screen.sent = 0;
      if (order === 'after') draw(await world!.model('wall'));
      await settled();
      const shown = await show('wall.glb');
      pane.draw(shown.worn);
      await settled();
      if (order === 'before') draw(await world!.model('wall'));
      await settled();
      ok(pane.on.get(shown.map) === 1 && shows(shown.map) === 1 && screen.sent === 1 && pane.sent === 1 && pane.refused + screen.refused === 0, `a window drawing ${order} the world: both have the picture, each sent it once`);
      ok(bitmap(shown.map).open === true, 'and it stays decoded for a window opened later');
      world!.dispose();
      await settled();
      ok(bitmap(shown.map).open === true && sharedImages.owns(shown.map), 'the world left, the window keeps it');
      shown.hold.give();
      ok(open() === 0 && empty() && !shows(shown.map) && !pane.on.size, 'and its last wearer lets it go');
    }
  } finally {
    doc.document = hadDocument;
  }

  // ---------------------------------------------------------------- 10. what only the game does, as its text
  const text = (f: string): string => readFileSync(new URL(`../../../src/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  ok(text('editor/editorEntry.ts').includes('const img = (s.map ? (smallPictureOf(s.map) ?? s.map.image) : undefined) as CanvasImageSource | undefined;'), "the world editor's swatch draws a picture's small copy where its decoded one has gone");
  const world = text('world/world.ts');
  ok(world.includes('    this.unload(packId === this.packId);\n') && world.includes('    const before = this.heldAcross;\n    this.heldAcross = same ? this.picturesInUse() : [];\n    for (const h of before) h.give();\n'), 'the world holds its pictures across its own unload where the same one is loaded again, and there alone');
} finally {
  globalThis.fetch = realFetch;
  g.createImageBitmap = realBitmap;
  if (!hadSelf) delete g.self;
  if (!hadProgress) delete g.ProgressEvent;
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`\nimport images: ${checks} checks passed`);
