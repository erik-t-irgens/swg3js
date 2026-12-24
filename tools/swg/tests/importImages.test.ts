// An imports folder decodes each distinct picture its models embed once and puts it on the card once (`src/world/sharedImages.ts`),
// where three's GLTFLoader decoded every file's copy apart and kept each ImageBitmap for the texture's life: the owner's Utapau
// stood 286 imported models wearing 1,881 embedded pictures, 478 of them distinct, 13.3 GB decoded against 5.0 GB, and ran the
// tab out of memory as the view turned. Three GLBs written here: two walls embedding the same picture, a third embedding
// another picture as its colour and the shared one as its normal map under a sampler of its own. Through the game's own
// AssetPack: the imports folder decodes two pictures for four uses, every use drawn alike one texture and every other its own
// on the one shared Source, the source's version untouched by a later file's clone, and the same files loaded as a converted
// pack decode every use apart exactly as before (no sharing registered).
//
// Then a second folder of files that move, play, shift and layer their pictures, stand in rooms, carry lower levels and
// collider-only pieces: what may share a texture shares it and what may not does not, the folder's textures leave the card with
// it (told by three's own upkeep of textures, `Textures`, over a card stood in for), another pack's do not, and a folder read
// again puts up its own set alone. And a third: a picture's decoded copy goes once every texture of it is on the card, its size
// staying for the leaf cards, and is decoded again for a later file that draws it another way (asked for twice where the decoder
// refuses); never while a file that wears it is still loading, and never where something plays, moves or layers it. What is
// still decoded goes with the folder.
//   node tools/swg/tests/importImages.test.ts
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import Textures from 'three/src/renderers/common/Textures.js';
import { buildGlb } from '../sceneglb.mjs';
import { AssetPack, lowerLevels, type LoadedModel } from '../../../src/world/assetPack.ts';
import { texturesOf } from '../../../src/world/mobiles/lookShare.ts';
import { cardPerObject } from '../../../src/core/gpu/gpuCard.ts';
import { smallPictureOf } from '../../../src/world/sharedImages.ts';
import { RowMaterials } from '../../../src/world/rowMaterials.ts';
import { surfaces } from '../../../src/world/surfaces.ts';
import { reflectiveCount } from '../../../src/world/envmap.ts';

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
const P1 = picture(1);
const P2 = picture(2);
const P3 = picture(3);
const P4 = picture(4);

/**
 * A file written here: the pictures it embeds, its texture entries (each a picture's number, those of `clamped` under a clamped
 * sampler), its materials as glTF has them, and a triangle a piece.
 */
interface Made {
  pictures: Buffer[];
  textures: number[];
  clamped?: number[];
  materials: Record<string, unknown>[];
  pieces: { node: string; material: number; lower?: boolean }[];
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
    meshes: o.pieces.map((p) => ({ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, material: p.material }] })),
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
const wallOf = (p: Buffer) => made({ pictures: [p], textures: [0], materials: [wears('wall', 0)], pieces: pieces(0) });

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
const def = (id: string) => ({ id, file: `${id}.glb`, bounds: { min: [0, 0, 0], max: [1, 1, 0] }, ...(id === 'lower' ? { lods: [{ level: 0, near: 0, far: 20, tris: 1, prims: 1 }, { level: 2, near: 20, far: 500, tris: 1, prims: 1 }] } : {}) });
const MADE_IDS = Object.keys(MADE).map((f) => f.slice(0, -4));
const folder = (dir: string, planet: string, files: Record<string, Buffer>): void => {
  mkdirSync(join(tmp, dir), { recursive: true });
  for (const [f, b] of Object.entries(files)) writeFileSync(join(tmp, dir, f), b);
  writeFileSync(join(tmp, dir, 'manifest.json'), JSON.stringify({ planet, categories: { props: Object.keys(files).map((f) => def(f.slice(0, -4))) } }));
};
folder(join('site', 'imports-private'), 'imported', FILES);
folder(join('site', 'assets-private', 'conv'), 'conv', FILES);
folder(join('site', 'imports-made'), 'imported', MADE);
folder(join('site', 'assets-private', 'conv_made'), 'conv_made', MADE);
// The third folder: the second's, and a file whose second picture the decoder can be held at.
folder(join('site', 'imports-later'), 'imported', { ...MADE, 'held.glb': made({ pictures: [P1, P4], textures: [0, 1], materials: [wears('wall', 0), wears('sign', 1)], pieces: pieces(0, 1) }) });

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
  // ---------------------------------------------------------------- 1. an imports folder: one picture per distinct image
  const pack = await AssetPack.load('imported', SITE, { dir: 'imports-private/' });
  ok(!!pack && pack.imported && !!pack.images, 'an imports folder carries its shared pictures');
  const a = await pack!.model('wall_a');
  const versionAfterA = mat(a).map!.source.version;
  const b = await pack!.model('wall_b');
  const door = await pack!.model('door');
  const pics = pack!.images!.pictures;
  ok(decoded === 2, `two distinct pictures decoded for four uses (${decoded})`);
  ok(pics.asked === 4 && pics.decoded === 2, `the folder counts what it shared (${JSON.stringify(pics)})`);
  const each = SIDE * SIDE * 4;
  ok(pack!.images!.askedBytes === 4 * each && pack!.images!.decodedBytes === 2 * each, `the decoded bytes are halved: ${pics.askedMB} MB of pictures asked, ${pics.decodedMB} MB decoded`);
  const ma = mat(a).map!, mb = mat(b).map!;
  ok(ma === mb, 'the two walls wear one texture (one ImageBitmap, one copy on the card)');
  ok(mb.source.version === versionAfterA, `a later file's clone leaves the source's version alone, which the WebGL renderer would read as a picture to send up again (${versionAfterA} -> ${mb.source.version})`);
  ok(mb.version > 0, 'the clone itself is marked for its first upload');
  const dn = mat(door).normalMap!, dc = mat(door).map!;
  ok(dn.source === ma.source && dc.source !== ma.source, "the door's normal map shares the walls' picture and its colour is a picture of its own");
  ok(dn.wrapS === THREE.ClampToEdgeWrapping && ma.wrapS === THREE.RepeatWrapping, "each use keeps its own file's sampler (the door's clamped, the walls' repeated)");
  ok(ma.colorSpace === THREE.SRGBColorSpace && dn.colorSpace !== THREE.SRGBColorSpace, 'each use keeps its own colour space (colour sRGB, normal linear)');
  ok(ma.flipY === false && dn.flipY === false && ma.generateMipmaps === true, "glTF's own texture defaults: no flip, mipmaps where the filter wants them");

  // ---------------------------------------------------------------- 2. day one: a converted pack shares nothing
  decoded = 0;
  const conv = await AssetPack.load('conv', SITE);
  ok(!!conv && !conv.imported && conv.images === null, 'a converted pack registers no sharing');
  const ca = await conv!.model('wall_a');
  const cb = await conv!.model('wall_b');
  await conv!.model('door');
  ok(decoded === 4, `and decodes every file's copy apart, as three always did (${decoded})`);
  ok(mat(ca).map!.source !== mat(cb).map!.source, 'its two walls each hold a source of their own');

  // ---------------------------------------------------------------- 3. one texture for each picture drawn alike, and no more
  const all = await AssetPack.load('imported', SITE, { dir: 'imports-made/' });
  const m: Record<string, LoadedModel> = {};
  for (const id of MADE_IDS) m[id] = await all!.model(id);
  const wall = map(m.wall);
  // What flows keeps its own, whichever of the two the file names first, and no still wall is given it.
  ok(map(m.still_first, 0) === wall && map(m.flows_first, 1) === wall, 'a still wall beside a flowing one of the same picture wears the texture every still wall wears');
  const flowing = [map(m.still_first, 1), map(m.flows_first, 0), map(m.one_entry, 0)];
  ok(new Set([wall, ...flowing]).size === 4, 'and the flowing ones keep textures of their own');
  ok(map(m.one_entry, 1) === flowing[2], 'a texture a flowing surface wears is left alone wherever else its file wears it');
  for (const x of [mat(m.still_first, 1), mat(m.flows_first, 0)]) surfaces.adopt(x);
  surfaces.update(100, null);
  for (let i = 1; i <= 8; i++) surfaces.update(100 + i * 0.05, null);
  ok(flowing[0].offset.x > 0 && flowing[1].offset.x > 0 && wall.offset.x === 0 && flowing[2].offset.x === 0, `as they flow the still walls stand still (${flowing[0].offset.x.toFixed(2)} against ${wall.offset.x})`);
  // A flip-book's pictures are its own, the frames no slot names among them.
  ok(map(m.flip, 1) === map(m.wall_2), "a still wall of a flip-book's second picture wears the texture every wall of that picture wears");
  ok(map(m.flip, 2) !== map(m.wall_2) && map(m.flip, 2).source === map(m.wall_2).source, 'one wearing the very entry the flip-book names is left alone');
  surfaces.adopt(mat(m.flip, 0));
  const frames = new Set<THREE.Texture>();
  for (let i = 9; i < 30; i++) {
    surfaces.update(100 + i * 0.05, null);
    frames.add(map(m.flip, 0));
  }
  ok(frames.size === 3 && frames.has(map(m.flip, 2)) && !frames.has(wall) && !frames.has(map(m.wall_2)) && !frames.has(map(m.wall_3)), `the flip-book plays its own three textures (${frames.size})`);
  // A detail layer's picture, which no slot of its material names.
  const layer = surfaces.detailTexture(mat(m.detail, 0).userData.swgDetail as string);
  ok(!!layer && map(m.detail, 1) === layer && layer !== map(m.wall_3) && layer.source === map(m.wall_3).source, "a detail layer's picture is left alone, and a wall of its file wearing the same entry with it");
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
  // Seven pictures drawn alike are kept (three as they are, the four moved copies of the first); eight are left alone: the three
  // flowing, the flip-book's three, and the layered wall's own with its layer.
  const told = all!.images!.pictures;
  ok(told.worn === 7 + 8 && told.wornMB === Math.round((15 * each * 1.34) / 1048576), `the folder says what it holds (${JSON.stringify(told)})`);

  // ---------------------------------------------------------------- 4. on the card: once a texture, and gone with the folder
  const card = new Card();
  const drawn = MADE_IDS.flatMap((id) => materialsOf(m[id]));
  // What nothing wears on a slot is sent up by the flip-book's own update and by the detail layer's read.
  const beside = [...frames, layer!];
  card.draw(drawn);
  for (const t of beside) card.textures.updateTexture(t);
  ok(card.on.size === told.worn && card.sent === told.worn, `every model drawn, the card holds a copy for each texture the folder holds (${card.on.size} for ${told.worn})`);
  // A row of the folder's wearing a look that borrows another pack's picture: the row's copy goes, never the picture.
  const looks = new RowMaterials({ forget() {} });
  const lender = mat(ca);
  const row = {};
  const borrowed = looks.wear(row, mat(m.wall), [{ of: 'wall', map: 'conv:wall_a/wall' }], m.wall.primitives[0].geometry, () => ({ material: lender, geometry: ca.primitives[0].geometry, skinned: false })) as THREE.MeshStandardMaterial;
  const tinted = looks.wear(row, mat(m.wall), [{ of: 'wall', tint: '#808080' }], m.wall.primitives[0].geometry, () => null) as THREE.MeshStandardMaterial;
  ok(borrowed.map === lender.map && tinted.map === wall, "a row's looks: one wears another pack's picture, one the folder's own");
  card.draw([borrowed, tinted]);
  looks.release(row);
  let landed = 0;
  const late = await AssetPack.load('imported', SITE, { dir: 'imports-made/' });
  const coming = late!.model('wall').then((x) => (landed++, x));
  late!.dispose();
  const lateModel = await coming;
  ok(landed === 1 && late!.images!.pictures.worn === 0, 'a model landing after its folder was let go leaves nothing on the list');
  ok(map(lateModel) !== wall, "and is given none of another load's textures");
  all!.dispose();
  await settled();
  ok(card.on.size === 1 && card.on.has(lender.map!), `the folder let go, its textures are off the card and the lent one stays (${card.on.size} left)`);
  ok(all!.images!.pictures.worn === 0, 'and its list is empty');

  // ---------------------------------------------------------------- 5. the folder read again: its own set goes up, nothing of the old
  const again = await AssetPack.load('imported', SITE, { dir: 'imports-made/' });
  const n: LoadedModel[] = [];
  for (const id of MADE_IDS) n.push(await again!.model(id));
  card.sent = 0;
  const before = new Set(card.on.keys());
  card.draw(n.flatMap(materialsOf));
  const up = [...card.on.keys()].filter((t) => !before.has(t));
  // With nothing playing, the one flip-book picture that no slot names is not among them.
  ok(looks.spares === 2 && card.sent === up.length && up.length === again!.images!.pictures.worn - 1, `read again, only the new load's textures are sent up (${card.sent} of its ${again!.images!.pictures.worn})`);
  ok(!card.on.has(wall) && !card.on.has(tinted.map!), "the kept spare of a row's look still names the old texture, and it is not on the card");
  again!.dispose();
  looks.clear();
  await settled();
  ok(card.on.size === 1, 'and that load goes as the first did');

  // ---------------------------------------------------------------- 6. a converted pack left: gone with its world, not when the collector comes by
  conv!.dispose();
  await settled();
  ok(card.on.size === 0, "a converted pack let go, its pictures are off the card before the next world's come");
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
    ok(on === 0 && open === 0 && still === 0, `let go, nothing of it is on the card, decoded in the page or registered, a model that was still loading among it (${on}, ${open}, ${still})`);
  }

  // ---------------------------------------------------------------- 7. the decoded copy let go once the card has it
  const doc = globalThis as unknown as { document?: unknown };
  const hadDocument = doc.document;
  const small: { drawn: Bitmap | null; whole: boolean }[] = [];
  doc.document = {
    createElement: () => {
      const c = { drawn: null as Bitmap | null, whole: false, width: 0, height: 0, getContext: () => ({ drawImage: (i: Bitmap) => Object.assign(c, { drawn: i, whole: i.open }) }) };
      small.push(c);
      return c;
    },
  };
  try {
    const later = await AssetPack.load('imported', SITE, { dir: 'imports-later/' });
    const images = later!.images!;
    images.small = true;
    const before = bitmaps.length;
    /** The decoded copies of this part's folders still open. */
    const open = () => bitmaps.slice(before).filter((b) => b.open).length;
    const screen = new Card();
    const draw = (...models: LoadedModel[]) => screen.draw(models.flatMap(materialsOf));
    const shows = (t: THREE.Texture) => screen.on.get(t);
    const bitmap = (t: THREE.Texture) => t.image as Partial<Bitmap>;
    const sizeOf = (m: LoadedModel): string => {
      const u = cardPerObject().mapSize as unknown as { value: THREE.Vector2; update(f: { material: THREE.Material }): void };
      u.update({ material: mat(m) });
      return `${u.value.x} x ${u.value.y}`;
    };
    const one = await later!.model('wall');
    const two = await later!.model('wall_2');
    const three = await later!.model('wall_3');
    const t1 = map(one);
    const first = bitmap(t1) as Bitmap;
    const sizeBefore = sizeOf(one);
    await settled();
    ok(first.open && images.pictures.openMB === 12, 'a picture not on the card yet stays decoded');
    draw(one, two);
    ok(first.open, 'nor does the frame that sends it up let it go');
    await settled();
    ok(!first.open && !(bitmap(map(two)) instanceof Bitmap) && bitmap(map(three)).open === true && images.pictures.openMB === 4, `once on the card its decoded copy goes, and one not drawn yet stays (${images.pictures.openMB} MB of 12)`);
    ok(shows(t1) === 1 && shows(map(two)) === 2, 'the card holding each its own picture');
    ok(sizeBefore === `${SIDE} x ${SIDE}` && sizeOf(one) === sizeBefore, `the leaf cards read the size they read before (${sizeOf(one)})`);
    ok(small.length === 2 && small.every((c) => c.whole && c.width === 32) && smallPictureOf(t1) === (small[0] as unknown) && small[0].drawn === first && smallPictureOf(map(three)) === null, 'a small copy was drawn of each before it went, and none of the one that stays');
    draw(three);
    await settled();
    ok(images.pictures.openMB === 0, 'every picture up, no decoded copy is left');

    // The same picture drawn the same way: nothing decoded, nothing sent. Drawn another way: decoded again, and right.
    decoded = 0;
    screen.sent = 0;
    const house = await later!.model('house');
    draw(house);
    ok(map(house) === t1 && decoded === 0 && screen.sent === 0, 'a model wearing a picture already up decodes nothing and sends nothing');
    const [shifted, flows] = await Promise.all([later!.model('shifted'), later!.model('flows_first')]);
    ok(decoded === 1 && images.again === 1, `two files at once needing it another way decode it again, once (${decoded})`);
    ok([0, 1, 3, 4].every((i) => bitmap(map(shifted, i)).open === true) && bitmap(map(flows, 0)).open === true, 'and neither stands before it is there');
    draw(shifted, flows);
    ok([0, 1, 3, 4, 5].every((i) => shows(map(shifted, i)) === 1) && shows(map(flows, 0)) === 1 && screen.sent === 5, `each new way of drawing it is sent up with the right picture, the old one not again (${screen.sent})`);
    await settled();
    ok(bitmap(map(flows, 0)).open === true && images.pictures.openMB === 4, 'a picture a flowing surface wears stays decoded from then on');
    const flip = await later!.model('flip');
    ok(images.again === 3 && bitmap(map(flip, 0)).open === true && bitmap(map(flip, 1)).open === true, "a flip-book's pictures, let go before it came, are decoded again and stay");
    draw(flip);
    surfaces.adopt(mat(flip, 0));
    const played: number[] = [];
    const wanted: number[] = [];
    for (let i = 0; i < 12; i++) {
      surfaces.update(200 + i * 0.05, { initTexture: (t: THREE.Texture) => screen.textures.updateTexture(t) } as unknown as THREE.WebGLRenderer);
      screen.draw([mat(flip, 0)]);
      played.push(shows(map(flip, 0))!);
      wanted.push(surfaces.describe('plays').list.at(-1)!.frame + 1);
    }
    await settled();
    ok(played.join() === wanted.join() && new Set(played).size === 3 && images.pictures.openMB === 12, `and it plays the right ones, all three decoded throughout (${played.join(' ')})`);
    const wereOpen = open();
    later!.dispose();
    ok(wereOpen === 3 && open() === 0, `the folder let go, what was still decoded goes with it (${wereOpen} -> ${open()})`);

    // A file still loading was handed a picture that is on the card meanwhile: it is not let go under it.
    const other = await AssetPack.load('imported', SITE, { dir: 'imports-later/' });
    let decode = (): void => {};
    gate = new Promise((r) => (decode = r));
    const wall1 = await other!.model('wall');
    const loading = other!.model('held');
    while (other!.images!.asked < 2) await settled();
    screen.draw(materialsOf(wall1));
    await settled();
    ok(bitmap(map(wall1)).open === true, 'a picture handed to a file still loading waits for it');
    decode();
    gate = null;
    const held = await loading;
    ok(map(held) === map(wall1) && other!.images!.again === 0, 'which then wears the texture already there');
    await settled();
    ok(!(bitmap(map(wall1)) instanceof Bitmap) && bitmap(map(held, 1)).open === true, 'and only then does the decoded copy go');
    // Drawn by something left over after the folder was let go: nothing is sent from a copy that has gone, one never drawn before
    // the folder went and one whose going was asked for in the same breath among them.
    draw(held);
    const flip2 = await other!.model('flip');
    other!.images!.small = true;
    const wereSmall = small.length;
    other!.dispose();
    ok(open() === 0 && small.length === wereSmall, 'a folder let go as a picture of it goes, and with pictures never drawn, leaves none decoded and draws no small copy');
    draw(wall1, held, flip2);
    await settled();
    ok(screen.refused === 0, 'and nothing was ever sent up from a decoded copy already closed');

    // A picture that will not decode the second time is asked for once more; refused again it is said, and the model stands.
    const short = await AssetPack.load('imported', SITE, { dir: 'imports-later/' });
    draw(await short!.model('wall'));
    await settled();
    const said: string[] = [];
    const [warn, error] = [console.warn, console.error];
    console.warn = (...a: unknown[]) => void said.push(String(a[0]));
    console.error = () => {};
    try {
      decoded = 0;
      refuse = 1;
      const turned = await short!.model('shifted');
      draw(turned);
      ok(decoded === 2 && short!.images!.again === 1 && said.length === 0 && [0, 1, 3, 4].every((i) => shows(map(turned, i)) === 1), 'a picture refused once as it is decoded again is asked for once more, and the model shows it');
      await settled();
      refuse = 2;
      const blank = await short!.model('flows_first');
      ok(refuse === 0 && said.length === 1 && said[0].includes('"picture_0"') && !(bitmap(map(blank, 0)) instanceof Bitmap), `refused twice, the model still stands and the console names the picture (${said[0]})`);
      const next = await short!.model('still_first');
      draw(next);
      ok(said.length === 1 && shows(map(next, 1)) === 1, 'and a later file that needs it asks again');
    } finally {
      console.warn = warn;
      console.error = error;
    }
    short!.dispose();
    ok(open() === 0 && screen.refused === 0, 'that folder too leaves none decoded');
  } finally {
    doc.document = hadDocument;
  }
  // The world editor's swatch reads the small copy first.
  const editor = readFileSync(new URL('../../../src/editor/editorEntry.ts', import.meta.url), 'utf8');
  ok(editor.includes('const img = (s.map ? (smallPictureOf(s.map) ?? s.map.image) : undefined) as CanvasImageSource | undefined;'), "the world editor's swatch draws a picture's small copy where its decoded one has gone");
} finally {
  globalThis.fetch = realFetch;
  g.createImageBitmap = realBitmap;
  if (!hadSelf) delete g.self;
  if (!hadProgress) delete g.ProgressEvent;
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`\nimport images: ${checks} checks passed`);
