// One small model holding every way a surface wears pictures laid over it, for the tests of both sides: the converter's
// (surface.test.ts) and the game's. Squares a metre wide in a row, each under a shader of its own, whose effects, programs and
// pictures are made here in the client's formats and go through the converter's own reader, surface code and writer. The programs
// are ours, in the shapes the client's have. Not a test itself.
import { encode, form } from './iffWriter.ts';
import { archive, dds, efct, impl, pass, squaresMesh, ssht, tcssOf, txm } from './shaderFixtures.ts';
import { decodeDds } from '../dds.mjs';
import { buildGlb } from '../glb.mjs';
import { readGlb } from '../glbclips.mjs';
import { parseIff } from '../iff.mjs';
import { parseMesh } from '../msh.mjs';
import { readPicture } from '../pictureRead.mjs';
import { encodePng } from '../png.mjs';
import { surfaceTexture } from '../surface.mjs';

const SIZE = 64;
type Texel = [number, number, number, number];
const paint = (at: (x: number, y: number) => Texel) => {
  const out: number[] = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) out.push(...at(x, y));
  return dds(SIZE, SIZE, out);
};
const disc = (x: number, y: number, r: number) => (x - SIZE / 2) ** 2 + (y - SIZE / 2) ** 2 < r * r;

const head = (samplers: string[]) => ['//hlsl ps_2_0', '#include "constants.inc"', ...samplers.map((s, i) => `sampler ${s} : register(s${i});`), 'float4 main(in float3 vertexDiffuse : COLOR0) : COLOR', '{', 'float4 result;'];
const tail = ['result.a = fade;', 'return result;', '}'];
/** Two pictures by a mask, then the dirt: the first picture where the mask is one. */
const TWO = (colour: string) => [...head(['mapA', 'mapB', 'maskMap', 'dirtMap']), 'float3 a = tex2D(mapA, tcs_A); // the first', 'float3 b = tex2D(mapB, tcs_B);', 'float m = tex2D(maskMap, tcs_M).a;', 'float3 dirt = tex2D(dirtMap, tcs_D);', 'float3 c = lerp(b, a, m);', 'float3 light = hemisphere(direction, normal_o, vertexDiffuse);', ...colour.split('\n'), ...tail].join('\n');
const PROGRAMS: Record<string, string> = {
  two_dirt: TWO('result.rgb = c * dirt * light;'),
  two_dodge: TWO('c = 2 * c * dirt;\nresult.rgb = c * light;'),
  two_shine: [...head(['mapA', 'mapB', 'maskMap', 'dirtMap', 'specMap']), 'float3 a = tex2D(mapA, tcs_A);', 'float3 b = tex2D(mapB, tcs_B);', 'float m = tex2D(maskMap, tcs_M).a;', 'float3 dirt = tex2D(dirtMap, tcs_D);', 'float specularMask = tex2D(specMap, tcs_S).a;', 'float3 c = lerp(b, a, m);', 'float3 allSpecularLight = power * materialSpecularColor * specularMask;', 'result.rgb = c * dirt * light + allSpecularLight;', ...tail].join('\n'),
  leaf: [...head(['diffuseMap', 'decalMap']), 'float3 base = tex2D(diffuseMap, tcs_MAIN);', 'float4 leaf = tex2D(decalMap, tcs_DCAL);', 'float3 all = lerp(base, leaf, leaf.a);', 'result.rgb = all * light;', ...tail].join('\n'),
  by_mask: [...head(['decalMap', 'diffuseMap', 'blendMap']), 'float3 leaf = tex2D(decalMap, tcs_DCAL);', 'float3 base = tex2D(diffuseMap, tcs_MAIN);', 'float m = tex2D(blendMap, tcs_MASK).a;', 'result.rgb = lerp(base, leaf, m) * light;', ...tail].join('\n'),
  detail_dirt: 'ps.1.1\ntex t0\ntex t1\ntex t2\nmul r0, t0, t1\nmul r0, r0, t2\nmul r0.rgb, v0, r0\n+\nmov r0.a, c[fade]\n',
  palace: 'ps.1.1\ntex t0\ntex t1\ntex t2\ntex t3\nmov r1, t1\nlrp r0, t2.w, t0, r1\nlrp r0.rgb, t3.w, t3, r0\nmul r0.rgb, r0, t2\nmul r0.rgb, r0, v0\n+\nmov r0.a, c[fade]\n',
  by_mask_asm: 'ps.1.1\ntex t0\ntex t1\ntex t2\nlrp r0, t2.a, t0, t1\nmul r0.rgb, r0, v0\n+\nmov r0.a, c[fade]\n',
  plain: 'ps.1.1\ntex t0\nmul r0.rgb, t0, v0\n',
};
/** One that hands MAIN's set on where the program above reads DCAL's picture, and DCAL's where it reads MAIN's. */
const CROSSING = 'mov oT0, vTextureCoordinateSetMAIN\nmov oT1, vTextureCoordinateSetDCAL\nmov oT2, vTextureCoordinateSetMASK\n';

/** Each square: its shader, the pictures by slot, the coordinate set the shader tells for each, and the sets its mesh carries; `vertex`: a vertex program of its own. */
interface Row { name: string; what: string; effect: string; program: string; vertex?: string; samplers: string[]; slots: Record<string, string>; sets: Record<string, number>; dims?: number[] }
const LEAF = { MAIN: 'wall', DCAL: 'ivy' };
const WALL = { MAIN: 'standin', DTLA: 'brick', DTLB: 'slate', MASK: 'ramp', DIRT: 'grime' };
export const ROWS: Row[] = [
  { name: 'plain', what: 'a wall with nothing over it', effect: 'a_simple', program: 'plain', samplers: ['MAIN'], slots: { MAIN: 'wall' }, sets: { MAIN: 0 } },
  { name: 'leaf', what: 'a leaf over a wall by its own alpha', effect: 'a_simple_bump_decal', program: 'leaf', samplers: ['MAIN', 'DCAL'], slots: LEAF, sets: { MAIN: 0, DCAL: 1 } },
  { name: 'by_mask', what: "a picture over a wall by a mask's alpha", effect: 'a_3uv_blend', program: 'by_mask', samplers: ['DCAL', 'MAIN', 'MASK'], slots: { MAIN: 'wall', DCAL: 'brick', MASK: 'ramp' }, sets: { MAIN: 0, DCAL: 1, MASK: 2 } },
  { name: 'crossed', what: "the same from assembly, its vertex program handing each of the two the other's set", effect: 'c_3uv_blend', program: 'by_mask_asm', vertex: CROSSING, samplers: ['DCAL', 'MAIN', 'MASK'], slots: { MAIN: 'wall', DCAL: 'brick', MASK: 'ramp' }, sets: { MAIN: 0, DCAL: 1, MASK: 2 } },
  { name: 'two_dirt', what: "two pictures by one less a mask's alpha, then dirt, on four sets", effect: 'a_2blend_dirt', program: 'two_dirt', samplers: ['DTLA', 'DTLB', 'MASK', 'DIRT'], slots: WALL, sets: { MAIN: 0, DIRT: 0, DTLA: 1, DTLB: 2, MASK: 3 } },
  { name: 'two_dodge', what: 'the same with the dirt taken twice', effect: 'a_2blend_dirtdodge', program: 'two_dodge', samplers: ['DTLA', 'DTLB', 'MASK', 'DIRT'], slots: WALL, sets: { MAIN: 0, DIRT: 0, DTLA: 1, DTLB: 2, MASK: 0 } },
  { name: 'two_shine', what: 'the same with a shine of its own on another set', effect: 'a_2blend_specmap_dirt', program: 'two_shine', samplers: ['DTLA', 'DTLB', 'MASK', 'DIRT', 'SPEC'], slots: { ...WALL, SPEC: 'ramp' }, sets: { MAIN: 0, DIRT: 0, DTLA: 1, DTLB: 2, MASK: 0, SPEC: 1 } },
  { name: 'detail_dirt', what: 'a detail map and dirt', effect: 'c_detail_dirt', program: 'detail_dirt', samplers: ['MAIN', 'DETA', 'DIRT'], slots: { MAIN: 'wall', DETA: 'grain', DIRT: 'grime' }, sets: { MAIN: 0, DETA: 1, DIRT: 2 } },
  { name: 'detail_third', what: 'the same with the detail map on the third set', effect: 'a_detail_dirt', program: 'detail_dirt', samplers: ['MAIN', 'DETA', 'DIRT'], slots: { MAIN: 'wall', DETA: 'grain', DIRT: 'grime' }, sets: { MAIN: 0, DETA: 2, DIRT: 1 } },
  { name: 'palace', what: "two pictures by the dirt's own alpha, a leaf over them, and the dirt, on the fifth set", effect: 'c_2blend_decal_dirt', program: 'palace', samplers: ['DTLA', 'DTLB', 'DIRT', 'DCAL'], slots: { MAIN: 'standin', DTLA: 'brick', DTLB: 'slate', DIRT: 'patchy', DCAL: 'ivy' }, sets: { MAIN: 0, DCAL: 0, DTLA: 1, DTLB: 2, DIRT: 4 } },
  { name: 'no_mask', what: 'a mix whose mask the shader never names: the first picture alone', effect: 'a_2blend_dirt', program: 'two_dirt', samplers: ['DTLA', 'DTLB', 'MASK', 'DIRT'], slots: { MAIN: 'standin', DTLA: 'brick', DTLB: 'slate', DIRT: 'grime' }, sets: { MAIN: 0, DIRT: 1, DTLA: 0, DTLB: 1 } },
  { name: 'short', what: 'a leaf whose square has no set for it: the wall alone', effect: 'a_simple_bump_decal', program: 'leaf', samplers: ['MAIN', 'DCAL'], slots: LEAF, sets: { MAIN: 0, DCAL: 1 }, dims: [2] },
];

export const shaderOf = (name: string) => `shader/${name}.sht`;
/** The spot of a square's corner on a set: each set runs at its own size from its own place, so a picture read on the wrong one shows. */
export const spotOn = (set: number, u: number, v: number): [number, number] => [u * [1, 2, 1.5, 0.75, 3][set] + 0.125 * set, v * [1, 2, 1.5, 0.75, 3][set] + 0.0625 * set];

/** The archives the model is made from. The stand-in is a colour nothing else has: seen anywhere, a wall of two pictures was drawn with its MAIN. */
export function layersArchive() {
  const { files, put, vfs } = archive();
  put('texture/wall.dds', paint((x, y) => (((x >> 3) + (y >> 3)) % 2 ? [150, 140, 120, 255] : [120, 112, 96, 255])));
  put('texture/standin.dds', paint(() => [255, 0, 255, 255]));
  // Under its clear texels the leaf is a colour of its own, as a real one is not: drawn there, the alpha was not read.
  put('texture/ivy.dds', paint((x, y) => (disc(x, y, 14) ? [40, 130, 50, 255] : disc(x, y, 22) ? [60, 150, 60, 128] : [255, 40, 40, 0])));
  put('texture/brick.dds', paint((x, y) => (y % 16 < 2 || (x + (y >> 4) * 16) % 32 < 2 ? [190, 180, 170, 90] : [170, 90, 60, 200])));
  put('texture/slate.dds', paint((x, y) => ((x + y) % 16 < 8 ? [70, 90, 130, 255] : [90, 110, 150, 255])));
  // A mask is its alpha; its colour is there to be wrong.
  put('texture/ramp.dds', paint((x) => [0, 255, 255, Math.round((x / (SIZE - 1)) * 255)]));
  put('texture/grime.dds', paint((x, y) => { const v = 250 - Math.round((y / SIZE) * 170); return [v, v - 10, v - 20, 255]; }));
  put('texture/patchy.dds', paint((x, y) => { const v = 240 - Math.round((x / SIZE) * 120); return [v, v, v - 10, disc(x, y, 20) ? 255 : 40]; }));
  put('texture/grain.dds', paint((x, y) => { const v = 190 + ((x * 7 + y * 13) % 60); return [v, v, v, 255]; }));
  for (const [name, text] of Object.entries(PROGRAMS)) put(`pixel_program/${name}.psh`, text);
  for (const r of ROWS) {
    const vertex = r.vertex ? `vertex_program/${r.name}.vsh` : null;
    if (vertex) put(vertex, r.vertex!);
    put(`effect/${r.name}_${r.effect}.eft`, encode(efct(impl(pass(9, {}, vertex, `pixel_program/${r.program}.psh`, r.samplers)))));
    put(shaderOf(r.name), ssht(`effect/${r.name}_${r.effect}.eft`, [form('TXMS', ...Object.entries(r.slots).map(([slot, file]) => txm(slot, `texture/${file}.dds`))), tcssOf(r.sets)]));
  }
  return { files, vfs };
}

const DEPS = {
  decodeDds,
  encodePng,
  alphaFromEffect: () => 'OPAQUE',
  byName: () => 'OPAQUE',
  surfaceFor: () => ({}),
  normalFor: () => null,
};

/** The model's texture entries, by shader, from the converter's own surface code; `deps` for what a test wants otherwise. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function layersEntries(vfs: any, deps: any = {}) {
  const cache = new Map();
  const detailFor = (slots: { slot: string; path: string }[]) => {
    const s = slots.find((x) => x.slot === 'DETA');
    if (!s) return null;
    const img = decodeDds(vfs.read(s.path));
    return { path: s.path, png: encodePng(img.width, img.height, img.rgba) };
  };
  return new Map(ROWS.map((r) => [shaderOf(r.name), surfaceTexture(vfs, shaderOf(r.name), { ...DEPS, cache, detailFor, ...deps })]));
}

/** The squares as the converter's mesh reader gives them, `x` a metre and a tenth apart. */
export function layersMesh(rows = ROWS) {
  const most = (r: Row) => r.dims ?? Array.from({ length: Math.max(...Object.values(r.sets)) + 1 }, () => 2);
  return parseMesh(parseIff(Buffer.from(squaresMesh(rows.map((r, i) => ({ shader: shaderOf(r.name), x: i * 1.1, dims: most(r), at: spotOn }))))));
}

/** The whole model, written by the converter's own writer. `lods`: with its squares again as a lower level. */
export function layersModel({ lods = false, onPlain }: { lods?: boolean; onPlain?: (shader: string, sets: number[]) => void } = {}): Buffer {
  const { vfs } = layersArchive();
  const groups = layersMesh().groups;
  return buildGlb([{ name: 'squares', groups }], { textures: layersEntries(vfs), ...(lods ? { lods: [{ name: 'lod:1', groups }] } : {}), ...(onPlain ? { onPlain } : {}) });
}

/**
 * A model with no layer anywhere, for the bytes it is written as: a plain wall, a wall with a detail map on the second set, a
 * square of the same wall whose vertex array has no second set, a wall whose second set is four numbers and no pair, and the
 * lot again as a lower level. The reader, the surface code and the writer are handed in, so the same model is made by any of them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function olderModel(code: { parseMesh: any; surfaceTexture: any; buildGlb: any } = { parseMesh, surfaceTexture, buildGlb }): Buffer {
  const { put, vfs } = archive();
  const from = layersArchive().vfs;
  for (const p of from.list()) put(p, from.read(p));
  put('effect/a_detail.eft', encode(efct(impl(pass(9, {}, null, 'pixel_program/detail.psh', ['MAIN', 'DETA'])))));
  put('pixel_program/detail.psh', 'ps.1.1\ntex t0\ntex t1\nmul r0, t0, t1\nmul r0.rgb, r0, v0\n');
  put('shader/detailed.sht', ssht('effect/a_detail.eft', [form('TXMS', txm('MAIN', 'texture/wall.dds'), txm('DETA', 'texture/grain.dds')), tcssOf({ MAIN: 0, DETA: 1 })]));
  const at = (dims: number[], x: number, shader: string) => ({ shader, x, dims, at: spotOn });
  const squares = [at([2, 2], 0, 'shader/plain.sht'), at([2, 2], 1.1, 'shader/detailed.sht'), at([2], 2.2, 'shader/detailed.sht'), at([2, 4], 3.3, 'shader/detailed.sht'), at([2, 2, 2, 2], 4.4, 'shader/detailed.sht')];
  const groups = code.parseMesh(parseIff(Buffer.from(squaresMesh(squares)))).groups;
  const cache = new Map();
  const grain = decodeDds(vfs.read('texture/grain.dds'));
  // Its pictures are embedded as their bare bytes: a packed PNG's bytes are the zlib's of the day, and the model's are held to a hash.
  const bare = (_w: number, _h: number, rgba: Uint8Array) => Buffer.from(rgba);
  const detailFor = (slots: { slot: string; path: string }[]) => (slots.some((s) => s.slot === 'DETA') ? { path: 'texture/grain.dds', png: bare(0, 0, grain.rgba) } : null);
  const textures = new Map(['shader/plain.sht', 'shader/detailed.sht'].map((s) => [s, code.surfaceTexture(vfs, s, { ...DEPS, encodePng: bare, cache, detailFor })]));
  return code.buildGlb([{ name: 'wall', groups }], { textures, lods: [{ name: 'lod:1', groups: groups.slice(1, 4) }] });
}

/** The colour the file itself says a point of a primitive has, by the four steps in their order, from its own pictures and sets: `share` of its corners. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function colourInFile(glb: Buffer, prim: any, share: [number, number, number, number]): number[] {
  const { json, bin } = readGlb(glb);
  const accessor = (i: number) => {
    const a = json.accessors[i];
    const v = json.bufferViews[a.bufferView];
    return new Float32Array(bin.buffer.slice(bin.byteOffset + (v.byteOffset ?? 0), bin.byteOffset + (v.byteOffset ?? 0) + v.byteLength));
  };
  const read = (texture: number, set: number): number[] => {
    const uv = accessor(prim.attributes[`TEXCOORD_${set}`]);
    const [u, v] = [0, 1].map((k) => share.reduce((s, w, c) => s + w * uv[c * 2 + k], 0));
    const bv = json.bufferViews[json.images[json.textures[texture].source].bufferView];
    return texel(readPicture(bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength)) as Pic, u, v);
  };
  const m = json.materials[prim.material];
  const b = m.pbrMetallicRoughness.baseColorTexture;
  let c = read(b.index, b.texCoord ?? 0).slice(0, 3);
  const swg = m.extras?.swg ?? {};
  if (swg.detail !== undefined) c = c.map((v, k) => v * read(swg.detail, 1)[k]);
  const { over, decal, dirt } = swg.layers ?? {};
  if (over) {
    const o = read(over.map, over.set);
    const a = read(over.mask, over.maskSet)[3];
    const w = over.by === 'antimask' ? 1 - a : a;
    c = c.map((v, k) => v + (o[k] - v) * w);
  }
  if (decal) {
    const d = read(decal.map, decal.set);
    c = c.map((v, k) => v + (d[k] - v) * d[3]);
  }
  if (dirt) c = c.map((v, k) => v * read(dirt.map, dirt.set)[k] * (dirt.gain ?? 1));
  return c;
}

export type Pic = { width: number; height: number; rgba: Uint8Array };
/** The texel a spot falls on, the picture repeating, as four numbers of 0 to 1. */
export function texel(p: Pic, u: number, v: number): number[] {
  const at = (x: number, n: number) => Math.min(n - 1, Math.floor((x - Math.floor(x)) * n));
  const i = (at(v, p.height) * p.width + at(u, p.width)) * 4;
  return [0, 1, 2, 3].map((k) => p.rgba[i + k] / 255);
}

/** The colour the client's program gives the same point, worked by hand from the pictures of the archives and the client's own sets. */
export function colourByProgram(row: Row, vfs: { read(p: string): Buffer }, share: [number, number, number, number]): number[] {
  const corners: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const s = (slot: string, setOf = slot): number[] => {
    if (!row.slots[slot]) return [0, 0, 0, 1];
    const spot = [0, 1].map((k) => share.reduce((t, w, c) => t + w * spotOn(row.sets[setOf], ...corners[c])[k], 0));
    return texel(decodeDds(vfs.read(`texture/${row.slots[slot]}.dds`)) as Pic, spot[0], spot[1]);
  };
  const lerp = (a: number[], b: number[], w: number) => [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * w);
  const times = (a: number[], b: number[], n = 1) => [0, 1, 2].map((k) => a[k] * b[k] * n);
  switch (row.program) {
    case 'leaf': return row.dims ? s('MAIN').slice(0, 3) : lerp(s('MAIN'), s('DCAL'), s('DCAL')[3]);
    case 'by_mask': return lerp(s('MAIN'), s('DCAL'), s('MASK')[3]);
    case 'by_mask_asm': return lerp(s('MAIN', 'DCAL'), s('DCAL', 'MAIN'), s('MASK')[3]);
    case 'two_dirt': case 'two_shine': return times(lerp(s('DTLB'), s('DTLA'), s('MASK')[3]), s('DIRT'));
    case 'two_dodge': return times(lerp(s('DTLB'), s('DTLA'), s('MASK')[3]), s('DIRT'), 2);
    case 'detail_dirt': return times(times(s('MAIN'), s('DETA')), s('DIRT'));
    case 'palace': return times(lerp(lerp(s('DTLB'), s('DTLA'), s('DIRT')[3]), s('DCAL'), s('DCAL')[3]), s('DIRT'));
    default: return s('MAIN').slice(0, 3);
  }
}
