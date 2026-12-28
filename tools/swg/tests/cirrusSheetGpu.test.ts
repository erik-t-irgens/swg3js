// The high clouds' sheet on the card, as far as node can hold it: the pictures' file unpacked for both kinds of card, the frame's numbers
// (whether a sheet stands, the passage through it), the graph's own pieces run over the stand-in of TSL's nodes in single precision against
// the same rules over numbers at ten thousand places, the composite's twin laid against a painter who lays the four things of a pixel one
// over the other by distance, and what binds the sheet to its world, its layer and its programs. The game's own functions and lines
// throughout.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import * as THREE from 'three';
import * as S from '../../../src/sky/clouds/cirrusSheet.ts';
import * as G from '../../../src/sky/clouds/cirrusSheetGpu.ts';
import { unpackHigh, unpackedLevelBytes } from '../../../src/sky/clouds/cirrusUnpack.ts';
import { cloudStartFor } from '../../../src/sky/clouds/cloudClimate.ts';
import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_MAP_RINGS, CLOUD_STACK_FLOATS, SHEET_MARK, STACK_MARK, newStackFrame, packStack, sheetLayerOf, sheetSlotOf, type CloudLayer } from '../../../src/sky/clouds/cloudLayers.ts';
import { CIRRUS_AT, CIRRUS_KEYS, CIRRUS_NOW } from '../../../src/sky/clouds/cloudSheets.ts';
import { CLOUD_SCALE } from '../../../src/sky/clouds/cloudScale.ts';
import { ambientShareOf } from '../../../src/sky/clouds/cloudLight.ts';
import { seeFrontOf } from '../../../src/sky/clouds/cloudTune.ts';
import { AIR } from '../../../src/sky/air/airApi.ts';
import { Nd, marchLiteralOf, standInMakers } from './marchWalk.ts';
import { tslLines } from './tslRun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let passed = 0;
function ok(cond: unknown, what: string): void {
  assert.ok(cond, what);
  passed++;
}
const text = (p: string): string => fs.readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// ---------------------------------------------------------------- the file, unpacked for the card
{
  const file = new Uint8Array(fs.readFileSync(new URL('../../../public/clouds/high/high.bin', import.meta.url)));
  const blocks = await unpackHigh(file, true);
  const bytes = await unpackHigh(file, false);
  let wrong = 0, sizes = 0;
  const out = new Uint8Array(16);
  for (let l = 0; l < S.HIGH_MIPS; l++) {
    const w = S.HIGH_SIZE >> l, one = unpackedLevelBytes(l, true), plain = unpackedLevelBytes(l, false);
    if (blocks[l].length !== one * S.SHEET_COUNT || bytes[l].length !== plain * S.SHEET_COUNT || plain !== w * w) sizes++;
    // (Sixty-four blocks a picture a size: the bytes are the blocks' own, texel by texel, at their own places.)
    for (let k = 0; k < S.SHEET_COUNT; k++) for (let n = 0; n < 64; n++) {
      const side = w / 4, bx = (n * 37 + 11 * k) % side, by = (n * 53 + 7) % side;
      S.bc4BlockInto(blocks[l], k * one + (by * side + bx) * 8, out);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (out[y * 4 + x] !== bytes[l][k * plain + (by * 4 + y) * w + bx * 4 + x]) wrong++;
    }
  }
  ok(sizes === 0, `the seven pictures come out at eleven sizes, seven one after another in each (${S.HIGH_MIPS} sizes)`);
  ok(wrong === 0, `a card with no blocks is handed the blocks' own texels (${wrong} differ)`);
}

// ---------------------------------------------------------------- the frame's numbers
const stackOf = (layers: CloudLayer[], level: number): { stack: Float32Array; count: number } => {
  const f = newStackFrame();
  f.level = level;
  f.groundY = 0;
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  return { stack, count: packStack(layers, f, stack) };
};
const drift = new Float64Array(CLOUD_LAYER_MAX * 4);
AIR.frame.heightKm = 0.0215;
{
  const layers = cloudStartFor('yavin4', 'yavin4', null).layers;
  const slot = sheetLayerOf(layers);
  const { stack, count } = stackOf(layers, 2);
  ok(slot === 1 && sheetSlotOf(stack, count) === slot && stack[slot * CLOUD_LAYER_VEC4 * 4 + STACK_MARK] === SHEET_MARK, "a world's high deck is its sheet, by its records and by the packed stack alike");
  G.sheetFrame(stack, count, drift, layers);
  ok(!G.SHEET_NOW.on, 'without its pictures there is no sheet to draw');
  G.SHEET_PICTURES.value = {} as THREE.Texture;
  const at = G.SHEET_U.at, part = G.SHEET_U.part;
  const H0 = layers[slot].base;
  // The eye from the ground up through the sheet and out over it: the two shares are one sheet, the ice over the eye thins and the ice under
  // it grows, each stands clear of the eye by half of what is left of it, and nothing jumps.
  let sum = 0, step = 0, near = Infinity, last = -1, rise = 0;
  const F = CIRRUS_NOW[CIRRUS_AT.passFade];
  for (let y = 21.5; y < H0 + 4 * F; y += 1) {
    G.SHEET_CAM[1] = y;
    AIR.frame.heightKm = y / 1000;
    G.sheetFrame(stack, count, drift, layers);
    sum = Math.max(sum, Math.abs(part.y + part.w - 1));
    if (last >= 0) {
      step = Math.max(step, Math.abs(part.w - last));
      if (part.w < last - 1e-6) rise++;
    }
    last = part.w;
    for (const [h, share] of [[part.x, part.y], [part.z, part.w]]) if (share > 0) near = Math.min(near, Math.abs(h - at.x) / (share * 2 * F));
  }
  ok(G.SHEET_NOW.on && sum < 1e-5 && rise === 0 && step < 1.1 / (2 * F) && last > 0.9999, `flying up through it the ice over the eye thins as the ice under it grows, a metre at a time and never back (${step.toExponential(2)} a metre)`);
  ok(near > 0.498, `and neither is ever at the eye itself while any of it is there: half its own depth off at the least (${near.toFixed(3)})`);
  G.SHEET_CAM[1] = 21.5;
  AIR.frame.heightKm = 0.0215;
  G.sheetFrame(stack, count, drift, layers);
  ok(Math.abs(at.y - H0) < 0.01 && part.y === 1 && part.w === 0 && Math.abs(part.x - at.y) < 1e-3, `from the ground it is one shell at the layer's own height (${at.y} m)`);
  ok(CIRRUS_KEYS.every((k, i) => [G.SHEET_U.look[i >> 2].x, G.SHEET_U.look[i >> 2].y, G.SHEET_U.look[i >> 2].z, G.SHEET_U.look[i >> 2].w][i & 3] === CIRRUS_NOW[CIRRUS_AT[k]]), 'the look is the page of sliders, each in its own lane');
  const cover = stack[slot * CLOUD_LAYER_VEC4 * 4 + 11];
  ok(at.w === cover && cover > 0.05, `the cover past the map's edge is the layer's own now (${cover.toFixed(3)})`);
  ok(G.sheetReport(true).on === true && G.sheetReport(false).on === false, 'the console says a sheet stands only where the last frame drew clouds: not in space, where the numbers are the last world\'s');
  // How far round a place its cover is read goes with the clouds' one scale, as the cover's own cells do.
  CLOUD_SCALE[0] = 0.5;
  G.sheetFrame(stack, count, drift, layers);
  const half = G.SHEET_U.mx.w;
  CLOUD_SCALE[0] = 1;
  G.sheetFrame(stack, count, drift, layers);
  ok(G.SHEET_U.mx.w === S.SHEET_ROUND && half === S.SHEET_ROUND / 2, `a place's cover is read ${S.SHEET_ROUND} m round it, by the clouds' scale`);
  // The layer thinned by its own density, taken off, and gone.
  G.sheetFrame(stackOf(layers.map((l, i) => (i === slot ? { ...l, density: 0.5 } : l)), 2).stack, count, drift, layers);
  ok(Math.abs(G.SHEET_U.look[0].x - 0.5 * CIRRUS_NOW[CIRRUS_AT.thickness]) < 1e-6, "a layer's own density thins its ice");
  for (const [what, ls] of [['taken off', layers.map((l, i) => (i === slot ? { ...l, on: false } : l))], ['of no density', layers.map((l, i) => (i === slot ? { ...l, density: 0 } : l))], ['a low cloud with it', layers.map((l, i) => (i === slot ? { ...l, types: ['cirrus', 'cumulus'] as Any } : l))]] as const) {
    const s = stackOf(ls as CloudLayer[], 2);
    G.sheetFrame(s.stack, s.count, drift, ls as CloudLayer[]);
    ok(!G.SHEET_NOW.on, `the layer ${what}: no sheet`);
  }
  G.sheetFrame(null, 0, null, []);
  ok(!G.SHEET_NOW.on, 'no stack, no sheet');
}

// ---------------------------------------------------------------- the graph's pieces, run
/** TSL's makers in single precision, and the few more the sheet's lines call. */
const mk = standInMakers(true) as Any;
const nd = (v: number[]): Nd => new Nd(v, true);
const one = (f: (a: number) => number) => (a: Nd | number): Nd => nd((typeof a === 'number' ? [a] : a.n).map(f));
Object.assign(mk, {
  exp: one(Math.exp),
  sqrt: one(Math.sqrt),
  dot: (a: Nd, b: Nd): Nd => { let s = nd([0]); for (let i = 0; i < a.n.length; i++) s = s.add(a.part(i).mul(b.part(i))); return s; },
  normalize: (a: Nd): Nd => a.div(mk.length(a)),
});
/** The operations over nodes as `cloudMarch.ts` writes them. */
const NODE_NAMES = ['float', 'min', 'max', 'pow', 'clamp', 'smoothstep', 'mix', 'floor', 'ceil', 'abs', 'log2', 'exp2', 'select', 'exp', 'sqrt'];
const NODE: Any = new Function(...NODE_NAMES, `const SHAPE_NODE = ${marchLiteralOf('SHAPE_NODE')};\nconst JUMP_NODE = ${marchLiteralOf('JUMP_NODE')};\nconst LIGHT_NODE = ${marchLiteralOf('LIGHT_NODE')};\nreturn { ...JUMP_NODE, ...LIGHT_NODE };`)(...NODE_NAMES.map((k) => mk[k]));
ok(text('src/sky/clouds/cloudMarch.ts').includes('export const SHEET_NODE: SheetOps<Any> = { ...JUMP_NODE, ...LIGHT_NODE };'), "the sheet's operations over nodes are the jump's and the light's");

/** A picture for the stand-in: smooth, tiled over one, thinner detail at the finer sizes, so a wrong place or a wrong size reads another number. */
const picOf = (k: number, u: number, v: number, lod: number): number => {
  const a = 2 * Math.PI * u, b = 2 * Math.PI * v;
  const x = 0.42 + 0.2 * Math.sin(a * (k + 1) + 0.7 * k) * Math.cos(b * 2) + 0.12 * Math.sin(3 * b - k) + (0.18 / (1 + lod)) * Math.sin(17 * a + 11 * b);
  return Math.min(1, Math.max(0, x));
};
let reads = 0;
const picture = {
  sample: (uv: Nd): Any => ({
    depth: (k: Nd): Any => ({
      level: (l: Nd | number): Nd => { reads++; const lod = typeof l === 'number' ? l : l.n[0]; return nd([picOf(k.n[0], uv.n[0], uv.n[1], Math.min(S.HIGH_MIPS - 1, Math.max(0, lod))), 0, 0, 1]); },
      grad: (a: Nd, b: Nd): Nd => { reads++; const w = Math.min(Math.hypot(a.n[0], a.n[1]), Math.hypot(b.n[0], b.n[1])); return nd([picOf(k.n[0], uv.n[0], uv.n[1], Math.max(0, Math.log2(Math.max(w * S.HIGH_SIZE, 1)))), 0, 0, 1]); },
    }),
  }),
};
/** The map's stand-in: a cover and a mix that change from place to place. */
const coverAt = (x: number, z: number): number => 0.3 + 0.28 * Math.sin(x / 9000) * Math.cos(z / 7000);
const mixAt = (x: number, z: number): number => 0.5 + 0.5 * Math.sin((x + 2 * z) / 15000);
const face = {
  farTap: (_slot: Nd, rel: Nd, slice: number): Nd => nd(slice === 2 ? [coverAt(rel.n[0], rel.n[2]), 0, 0, 0] : [0, mixAt(rel.n[0], rel.n[2]), 0, 0]),
  weights: (_slot: Nd, m: Nd): Nd => nd([1 - m.n[0], m.n[0], 0]),
};
/** The air's stand-in: a light through the air by the light's height, and what the eye's own ray meets. */
const sunThrough = (km: number, up: number): number => Math.exp(-0.35 / Math.max(up + 0.12, 0.02)) * (0.8 + 0.01 * km);
const tables: Any = {
  nodes: { sunDir: nd([0, 0, 0]), sunTop: nd([20, 19, 17]), sun2Dir: nd([0, 0, 0]), sun2Top: nd([3, 2, 1]), moonDir: nd([0, 0, 0]), moonTop: nd([0.02, 0.02, 0.03]) },
  transmittanceAt: (km: Nd, up: Nd): Nd => nd([sunThrough(km.n[0], up.n[0]), 0.9 * sunThrough(km.n[0], up.n[0]), 0.7 * sunThrough(km.n[0], up.n[0])]),
  multiScatterAt: (km: Nd, up: Nd): Nd => nd([0.1 + 0.01 * km.n[0] + 0.02 * up.n[0], 0.1, 0.1]),
};
const SRC = text('src/sky/clouds/cirrusSheetGpu.ts');
const from = SRC.indexOf('// ---------------------------------------------------------------- the ice at a place, over operations');
const to = SRC.indexOf('/** What `__debug.clouds()` says of the sheet;');
ok(from > 0 && to > from, "the sheet's graphs' own lines are found");
const js = stripTypeScriptTypes(SRC.slice(from, to)).replace(/^export /gm, '');
const M: Any = (() => {
  const env: Record<string, unknown> = {
    ...S, ...mk,
    uniform: (v: THREE.Vector4) => ({ setGroup: () => nd([v.x, v.y, v.z, v.w]) }),
    renderGroup: null,
    liveTexture: () => picture,
    noIce: () => null,
    storedOf: () => nd([0.25]),
    airTerms: (_t: Any, _ndc: Nd, t: Nd): Any => ({ t: nd([Math.exp(-t.n[0] / 90000), Math.exp(-t.n[0] / 60000), Math.exp(-t.n[0] / 30000)]), l: nd([1, 1.2, 1.6]).mul(1 - Math.exp(-t.n[0] / 60000)) }),
    ambientShareOf,
    AIR: { tables },
    CLOUD_MAP_RINGS, CIRRUS_KEYS,
    SHEET_U: G.SHEET_U,
    SHEET_PICTURES: G.SHEET_PICTURES,
  };
  const names = Object.keys(env);
  return new Function(...names, `${js}\nreturn { sheetOver, sheetHides, sheetShadeAt, sheetBefore };`)(...names.map((k) => env[k]));
})();

const rnd = ((s: number) => (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; })(20261223);
{
  // Ten thousand looks from the ground, from under the sheet, from inside its depth and from over it, at every slope and hour, the graph's
  // own lines against the same rules over numbers.
  const layers = cloudStartFor('yavin4', 'yavin4', null).layers;
  const slot = sheetLayerOf(layers);
  const { stack, count } = stackOf(layers, 2);
  const N = S.SHEET_NUM;
  const look = Object.fromEntries(CIRRUS_KEYS.map((k) => [k, CIRRUS_NOW[CIRRUS_AT[k]]])) as unknown as S.SheetLook<number>;
  const H = layers[slot].base;
  const F = CIRRUS_NOW[CIRRUS_AT.passFade];
  const values = [[2, 3, 4, 0.7], [0.5, 0.4, 0.3, 0], [0, 0, 0, 0]];
  const worst = { hides: 0, light: 0, dist: 0, plain: 0, shade: 0 };
  let met = 0, ice = 0, none = 0, wrongNone = 0, ships = 0;
  const hit = { met: 0, t: 0, sinE: 0 }, up = { met: 0, t: 0, sinE: 0 }, uvN = [0, 0], fp = [0, 0, 0, 0], light = { sun: 0, sky: 0 };
  /** The rules over numbers: the ice at a place read by `shape`, as `sheetIceAt` works it. */
  const iceNum = (x: number, z: number, foot: number, shape: (k: number, u: number, v: number, c: number, s: number) => number): number => {
    const U = G.SHEET_U, d = Math.max(Math.abs(x), Math.abs(z)), half = CLOUD_MAP_RINGS.far.span / 2;
    const c = S.sheetCoverOf(N, S.sheetCoverRoundOf(N, U.mx.w, (ex, ez) => coverAt(x + ex, z + ez)), U.at.w, d, half);
    if (!(c > 1e-4)) return 0;
    const m = mixAt(x, z), r = U.ripple, q = U.stratus;
    const ripple = S.sheetCoverOf(N, (1 - m) * r.x + m * r.y, r.w, d, half), stratus = S.sheetCoverOf(N, (1 - m) * q.x + m * q.y, q.w, d, half);
    const lies = U.frames.map((f) => ({ c: f.x, s: f.y, u: f.z, v: f.w }));
    const lod = (l: { c: number; s: number }): number => Math.log2(Math.max(foot * Math.sqrt(l.c * l.c + l.s * l.s) * S.HIGH_SIZE, 1));
    return G.sheetIceAt(N, look, lies, x, z, c, ripple, stratus, {
      shape: (k, when, u, v, l) => (when > 0 ? shape(k, u, v, l.c, l.s) : 0),
      patch: (u, v, l) => [picOf(S.SHEET_PATCH.picture, u, v, Math.max(lod(l), S.SHEET_PATCH.big)), picOf(S.SHEET_PATCH.picture, u, v, Math.max(lod(l), S.SHEET_PATCH.fine))],
    });
  };
  const plainRead = (foot: number) => (k: number, u: number, v: number, c: number, s: number): number => picOf(k, u, v, Math.min(S.HIGH_MIPS - 1, Math.log2(Math.max(foot * Math.sqrt(c * c + s * s) * S.HIGH_SIZE, 1))));
  const off = (a: number, b: number, least: number): number => Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), least);
  const source = { o: NODE, face };
  const p1 = [1.1, 0.62, 2560, 1440];
  const TURN = { mul: (v: Nd): Nd => v };
  for (let i = 0; i < 10000; i++) {
    const kind = i % 4;
    const h = kind === 0 ? 2 + 60 * rnd() : kind === 1 ? 5000 * rnd() + 100 : kind === 2 ? H - F + 2 * F * rnd() : H + F + 9000 * rnd();
    G.SHEET_CAM[0] = (rnd() - 0.5) * 16000;
    G.SHEET_CAM[1] = h;
    G.SHEET_CAM[2] = (rnd() - 0.5) * 16000;
    AIR.frame.heightKm = h / 1000;
    drift[slot * 4] = 1e6 * rnd();
    drift[slot * 4 + 1] = -3e5 * rnd();
    // A look, by its place on a picture with the camera level (the turn is the identity here), and the suns.
    const ndc = [2 * rnd() - 1, 2 * rnd() - 1];
    const el = Math.sin((rnd() * 80 - 4) * (Math.PI / 180)), az = rnd() * 6.283;
    const ce = Math.sqrt(1 - el * el);
    AIR.frame.sunDir.set(Math.sin(az) * ce, el, Math.cos(az) * ce);
    AIR.frame.sun2Top.setRGB(i % 3 === 0 ? 1 : 0, 0, 0);
    AIR.frame.moonTop.setRGB(i % 5 === 0 ? 1 : 0, 0, 0);
    tables.nodes.sunDir = nd([Math.sin(az) * ce, el, Math.cos(az) * ce]);
    tables.nodes.sun2Dir = nd([Math.cos(az) * ce, el, -Math.sin(az) * ce]);
    tables.nodes.moonDir = nd([-Math.sin(az) * ce, Math.abs(el), -Math.cos(az) * ce]);
    G.sheetFrame(stack, count, drift, layers);
    const U = G.SHEET_U;
    let d = [ndc[0] * p1[0], ndc[1] * p1[1], -1];
    const dl = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
    d = d.map((v) => v / dl);
    const solid = i % 7 === 0 ? 20000 * rnd() : 1e9;
    const view = { ndc: nd(ndc), p1: nd(p1), turn: TURN, solid: nd([solid]), light: nd([0.3, 0.8, 0.5, 0]), neutral: nd([0.6]), moonLight: nd([1.8]), airFront: nd([0.9]), skyLeast: nd([0.15]), skyAbove: nd([0.5]), values: { element: (k: Nd): Nd => nd(values[k.n[0]]) } };
    const g = M.sheetOver(source, view);
    // The same over numbers: the shell under the eye where the ray comes down on it, else the one over it, unless the planet stands before it.
    S.sheetHitOf(N, U.at.x, d[1], U.part.z, hit);
    S.sheetHitOf(N, U.at.x, d[1], U.part.x, up);
    const under = hit.met > 0.5 && U.part.w > 0 && U.at.x > U.part.z;
    const R = S.SHEET_PLANET;
    const b = (R + U.at.x) * d[1];
    const ground = d[1] < 0 && b * b > U.at.x * (U.at.x + 2 * R);
    const it = under ? hit : up, Hm = under ? U.part.z : U.part.x;
    const share = under ? U.part.w : ground || !(up.met > 0.5) ? 0 : U.part.y;
    if (!(share > 0) || !(it.t < solid)) {
      none++;
      if (g.hides.n[0] !== 0 || g.light.n.some((v: number) => v !== 0)) wrongNone++;
      continue;
    }
    met++;
    worst.dist = Math.max(worst.dist, off(g.dist.n[0], it.t, 1000));
    const x = d[0] * it.t, z = d[2] * it.t, pixel = (2 * p1[1]) / p1[3];
    S.sheetFootprintOf(N, it.t, it.sinE, pixel, d[0], d[2], fp);
    const depth = share * iceNum(x, z, it.t * pixel, (k, u, v, c, s) => {
      const a = Math.hypot(fp[0] * c - fp[1] * s, fp[0] * s + fp[1] * c), e = Math.hypot(fp[2] * c - fp[3] * s, fp[2] * s + fp[3] * c);
      return picOf(k, u, v, Math.max(0, Math.log2(Math.max(Math.min(a, e) * S.HIGH_SIZE, 1))));
    });
    const slant = S.sheetSlantOf(N, it.sinE);
    if (!(depth > 2e-5)) {
      if (g.hides.n[0] > 0.002) wrongNone++;
      continue;
    }
    ice++;
    const body = (to3: number[], top: number[]): { rgb: number[]; sky: number } => {
      const along = d[0] * to3[0] + d[1] * to3[1] + d[2] * to3[2];
      const mu = S.sheetSunOf(N, U.at.x, Hm, it.t, to3[1], along);
      S.sheetLightOf(N, look, depth, slant, mu, S.sheetSideOf(N, U.at.x, Hm, mu), along, 0.15, 0.5, light);
      const T = sunThrough(Hm / 1000, mu);
      return { rgb: [top[0] * T * light.sun, top[1] * 0.9 * T * light.sun, top[2] * 0.7 * T * light.sun], sky: light.sky };
    };
    const n = tables.nodes;
    const first = body(n.sunDir.n, n.sunTop.n);
    const suns = first.rgb.slice();
    const hides = S.sheetVeilsBehind(N, look, depth, slant, under ? 1 : 0), skyShare = first.sky;
    if (under) ships++;
    if (U.mx.y > 0.5) body(n.sun2Dir.n, n.sun2Top.n).rgb.forEach((v, c) => (suns[c] += v));
    const moon = U.mx.z > 0.5 ? body(n.moonDir.n, n.moonTop.n).rgb : [0, 0, 0];
    const lum = 0.2126 * suns[0] + 0.7152 * suns[1] + 0.0722 * suns[2];
    const ly = 0.8 / Math.sqrt(0.3 * 0.3 + 0.8 * 0.8 + 0.5 * 0.5);
    const ms = (0.1 + (0.01 * Hm) / 1000 + 0.02 * ly + 0.2) / 3;
    const amb = ambientShareOf(N, ms, values[0][3], 1, 1);
    const through = [Math.exp(-it.t / 90000), Math.exp(-it.t / 60000), Math.exp(-it.t / 30000)], glow = [1, 1.2, 1.6].map((v) => v * (1 - Math.exp(-it.t / 60000)));
    worst.hides = Math.max(worst.hides, Math.abs(g.hides.n[0] - hides));
    for (let c = 0; c < 3; c++) {
      const own = suns[c] * 0.4 + lum * 0.6 + moon[c] * 1.8 + (values[0][c] + values[1][c]) * amb * skyShare;
      const want = (own * (1 - 0.9 + 0.9 * through[c]) + glow[c] * hides * 0.9) * 0.25;
      worst.light = Math.max(worst.light, off(g.light.n[c], want, 0.01));
    }
    // What it hides alone (the motion's and the flare's), from one size a place.
    const q = M.sheetHides(source, nd(d), nd([pixel]), nd([solid]));
    const wantH = S.sheetVeilsBehind(N, look, share * iceNum(x, z, it.t * pixel, plainRead(it.t * pixel * Math.sqrt(slant))), slant, under ? 1 : 0);
    worst.plain = Math.max(worst.plain, Math.abs(q.hides.n[0] - wantH));
    ok(q.wind.n.length === 2, 'with its wind');
    passed--;
    // The light bake's: a place under the sheet, its light's own crossing.
    if (h < H - F) {
      const rel = [4000 * rnd(), 1500 * rnd() - h, 4000 * rnd()];
      const lc = Math.max(el, 0.05), lh = Math.sqrt(1 - lc * lc), dir = [Math.sin(az) * lh, lc, Math.cos(az) * lh];
      const beam = M.sheetShadeAt(source, nd(rel), nd(dir), nd([60])).n[0];
      S.sheetHitOf(N, h + rel[1], lc, U.at.y, hit);
      const v = iceNum(rel[0] + dir[0] * hit.t, rel[2] + dir[2] * hit.t, 60, plainRead(60));
      worst.shade = Math.max(worst.shade, Math.abs(Math.exp(-beam) - Math.exp(-S.sheetBeamOf(N, look, v, hit.sinE))));
    }
  }
  ok(met > 4000 && ice > 3000 && none > 500 && ships > 500, `the looks take every way (${met} meet the sheet, ${ice} of them its ice, ${ships} of those down on it, ${none} do not)`);
  ok(wrongNone === 0, `where a ray meets no sheet, or a solid thing stands before it, nothing is drawn (${wrongNone} wrong)`);
  ok(worst.dist < 2e-4, `its distance as the numbers have it (${worst.dist.toExponential(2)} of itself at the worst, of a kilometre nearer than one)`);
  ok(worst.hides < 0.01, `what it hides as the numbers have it, in single precision (${worst.hides.toFixed(5)} at the worst)`);
  ok(worst.light < 0.02, `its light and the air before it so too (${worst.light.toFixed(5)} of itself at the worst)`);
  ok(worst.plain < 0.01, `what it hides for the motion and the flare (${worst.plain.toFixed(5)})`);
  ok(worst.shade < 0.01, `what it lets through to a place under it (${worst.shade.toFixed(5)})`);
  ok(reads > 10000, 'the pictures were read');
}

// ---------------------------------------------------------------- the composite's twin, against a painter
{
  const src = text('src/sky/clouds/cloudMarch.ts');
  const at = src.indexOf('export function compositeGraph(');
  const g = src.slice(at, src.indexOf('\n}\n', at));
  const LINES = ['const sunk = ', 'wv.assign(select(sunk', 'const solid = ', 'const laid = ', 'const front = ', 'front.assign(select(sunk', 'const cover = ', 'const outC = '];
  const TWIN = ['const first = ', 'const kept = ', 'const lc = ', 'const ls = ', 'const frontS = ', 'const dims = ', 'const behind = ', 'outC.assign(solid.mul(Tc).mul(kept)'];
  ok(/if \(s\.sheet\) \{\n/.test(g) && g.indexOf('const first = ') > g.indexOf('const outC = '), "the sheet's lines stand in their own branch of the maker, after the plain sum");
  // (The stand-in's `If` takes a flag; the lines ask `select` of comparisons, which are.)
  const env: Record<string, unknown> = { ...mk, seeFrontOf, SHAPE_NODE: NODE, sheetBefore: M.sheetBefore };
  const names = Object.keys(env);
  const args = ['c', 'sv', 'Tc', 'cloud', 'wv', 'seeInv', 'meanD', 'CT', 'over'];
  const run = new Function(...names, ...args, `${tslLines(g, LINES)}\n${tslLines(g, TWIN)}\nreturn outC;`) as (...a: unknown[]) => Nd;
  const plain = new Function(...names, ...args, `${tslLines(g, LINES)}\nreturn outC;`) as (...a: unknown[]) => Nd;
  let worst = 0, same = 0;
  for (let i = 0; i < 20000; i++) {
    const v3 = (): number[] => [rnd(), rnd(), rnd()];
    // A pixel's four things: the solid (as the scene's picture holds it, already dimmed by the see-through thing before it), the see-through
    // thing (its light, and what it lets through in its alpha), the trace's cloud and the sheet, each cloud's distance and what it hides.
    const back = v3(), through = rnd(), s = v3().map((v) => v * 0.5), tc = rnd(), cloud = v3(), hides = rnd(), sheet = v3();
    const [dS, dC, dH] = [0, 1, 2].map(() => 100 + 30000 * rnd());
    const c = back.map((v, k) => v * through + s[k]);
    const over = { hides: nd([hides]), light: nd(sheet), dist: nd([dH]), soft: nd([1e-3]) };
    const hand = (o: Any): unknown[] => [nd([...c, 1]), nd([...s, through]), nd([tc]), nd(cloud), nd([0, 0, 0]), nd([1000 / dS]), nd([dC]), nd([0, 0, 1e-9, 0]), o];
    const got = run(...names.map((k) => env[k]), ...hand(over)).n;
    // The painter: from the farthest to the nearest, each laid over what stands behind it.
    const paint = [...back];
    const things = [
      { d: dS, light: s, lets: through },
      { d: dC, light: cloud, lets: tc },
      { d: dH, light: sheet, lets: 1 - hides },
    ].sort((a, b) => b.d - a.d);
    for (const t of things) for (let k = 0; k < 3; k++) paint[k] = paint[k] * t.lets + t.light[k];
    for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(got[k] - paint[k]));
    // And a pixel with no ice is the plain program's.
    const bare = run(...names.map((k) => env[k]), ...hand({ hides: nd([0]), light: nd([0, 0, 0]), dist: nd([dH]), soft: nd([1e-3]) })).n;
    const want = plain(...names.map((k) => env[k]), ...hand(null)).n;
    for (let k = 0; k < 3; k++) same = Math.max(same, Math.abs(bare[k] - want[k]));
  }
  ok(worst < 2e-5, `twenty thousand pixels of a solid, a see-through thing, a cloud and the sheet in every order are what a painter lays (${worst.toExponential(2)} at the worst)`);
  ok(same < 1e-6, `and where the sheet has no ice the picture is the plain program's (${same.toExponential(2)})`);
  // Two at one distance: neither jumps before the other, each by half.
  ok(Math.abs(M.sheetBefore(nd([5000]), nd([5000]), nd([300])).n[0] - 0.5) < 1e-6 && M.sheetBefore(nd([4000]), nd([5000]), nd([300])).n[0] === 1 && M.sheetBefore(nd([6000]), nd([5000]), nd([300])).n[0] === 0, "a storm's top and the sheet at one height lie over each other softly");
}

// ---------------------------------------------------------------- what binds it
{
  const march = text('src/sky/clouds/cloudMarch.ts');
  const run = text('src/sky/clouds/cloudRun.ts');
  const bake = text('src/sky/clouds/cloudBakeGpu.ts');
  const flare = text('src/sky/night/gpuFlare.ts');
  ok(/const sheet = stack !== null && i < count && stack\[o \+ STACK_MARK\] > 0\.5;/.test(march) && /r\.x = sheet \? 0 : reach;/.test(march), "the march, its light and its bake walk no layer marked the sheet's (its reach is nought)");
  // (`cloudAnvil.test.ts` holds where that one is: the build's own timer.)
  ok((march.match(/this\.sheetTwins\(\)/g) ?? []).length === 1, "the twins are built with the clouds' programs alone, never by a frame");
  ok(/sheet && this\.compSheetG !== null \? this\.compSheetG : this\.compG;/.test(march) && /sheet && this\.motionSheetG !== null && !this\.slowEye\(ctx\) \? this\.motionSheetG\.mesh : this\.motionG\.mesh/.test(march) && /c\.sheet\(SHEET_NOW\.on\);\n[^}]*\bwriteBakeFrame\(\);/.test(march) && /sheet && this\.occSheetLanded && this\.occSheetG !== null \? this\.occSheetG : this\.occG/.test(flare), 'each is drawn only while a sheet stands');
  ok(/for \(const g of \[this\.motionSheetG, \.\.\.both\(this\.compSheetG\)\]\) if \(g\) out\.push\(\{ material: g\.material, object: g\.mesh, where: 'target' \}\);/.test(march) && /\.\.\.twin,\n/.test(flare) && /const all = \[this\.dens, this\.depth, \.\.\.this\.lights\.filter\(\(l\) => l !== null\)\];/.test(bake), 'and each is warmed with the rest behind the loading screen');
  ok(/if \(!this\.attached \|\| !this\.renderer \|\| !CLOUD_DRAW\.want \|\| sheetLayerOf\(this\.layers\) < 0\) return;/.test(run) && /if \(this\.warming\) await this\.warming;\n\s*await sheetPicturesSettled\(\);/.test(run) && /forgetRainHere\(\);\n\s*this\.highLetGo\(\);/.test(run), 'the pictures are asked for by a world whose sky has the sheet alone, waited for behind its loading screen and let go after it');
  ok(!/mrt|history|traceIn|histIn|Math\.random|hash\(/i.test(js), "the sheet's graphs keep nothing between frames and draw nothing by chance");
}

console.log(`cirrusSheetGpu: ${passed} checks passed`);
