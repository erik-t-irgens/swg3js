// The high ice sheet: where a ray meets it at a planet's size in single precision, its drift across every wrap and its place as its size
// moves, the fullness line against the weather's own cover on the pictures the game ships, the borders between its shapes, the full sky's one
// slider, the ice's light against light followed bounce by bounce, and the packed file. The game's own functions throughout; the pictures are
// `public/clouds/high/high.bin` itself.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {
  HIGH_MIPS, HIGH_SIZE, ICE, SHEET_COUNT, SHEET_FRAME_FLOATS, SHEET_LOOK, SHEET_LOOK_RANGE, SHEET_NUM, SHEET_PATCH, SHEET_PEAK, SHEET_PLACE, SHEET_PLANET, SHEET_ROUND, SHEET_SEEN, SHEET_SHAPES, SHEET_TILE,
  bc4BlockInto, highLevelBytes, highPictureBytes, icePhaseOf, newSheetPlan, readHighHead, sheetBeamOf, sheetCoverOf, sheetCoverRoundOf, sheetDepthOfStored, sheetFootprintOf, sheetGainOf, sheetHitOf, sheetIceOf, sheetLightOf,
  sheetPatchOf, sheetPlanOf, sheetSideOf, sheetSlantOf, sheetSunOf, sheetUvOf, sheetVeilsBehind, spreadHighBlocks, writeSheetFrame, type SheetLook, type SheetOps,
} from '../../../src/sky/clouds/cirrusSheet.ts';
import type * as SHEET_MODULE from '../../../src/sky/clouds/cirrusSheet.ts';
import { withFault } from './atBase.ts';
import { cloudStartFor } from '../../../src/sky/clouds/cloudClimate.ts';
import { CLOUD_LAYER_MAX, CLOUD_MAP_RINGS, CLOUD_STACK_FLOATS, CLOUD_TYPE_FLOATS, cloudTypeIndex, mixDecodeInto, newStackFrame, packStack, packTypes } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_MAP_TUNE, CloudMapFrame, PLAN_FLOATS, TexelOut, baseScaleOf, cutTexelInto, evalTexel, lifeClockInto, planRings } from '../../../src/sky/clouds/cloudMap.ts';
import { CLOUD_SCALE } from '../../../src/sky/clouds/cloudScale.ts';
import { packBlocks, unpackBlocks } from '../../clouds/packHigh.mjs';

let passed = 0;
function ok(cond: unknown, what: string): void {
  assert.ok(cond, what);
  passed++;
}
const near = (a: number, b: number, by: number, what: string): void => ok(Math.abs(a - b) <= by, `${what}: ${a} against ${b} (within ${by})`);

/** The same operations each rounded to single precision, as the card works them. */
const f = Math.fround;
const F32: SheetOps<number> = Object.fromEntries(
  Object.entries(SHEET_NUM).map(([k, fn]) => [k, (...a: number[]) => f((fn as (...b: number[]) => number)(...a.map(f)))]),
) as unknown as SheetOps<number>;

// ---------------------------------------------------------------- where a ray meets the sheet
{
  const R = SHEET_PLANET;
  const hit = { met: 0, t: 0, sinE: 0 };
  /** The crossing by halving the ray until its height is the sheet's: no root taken from a root. */
  const walk = (h: number, up: number, H: number): number => {
    const above = (t: number): number => { const x = t * Math.sqrt(1 - up * up), y = R + h + t * up; return Math.sqrt(x * x + y * y) - R - H; };
    let lo = 0, hi = h < H ? 2e6 : Math.max(1, -(R + h) * up);
    const s = Math.sign(above(0));
    for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (Math.sign(above(m)) === s) lo = m; else hi = m; }
    return (lo + hi) / 2;
  };
  let worst = 0, plain = 0;
  for (const [h, H] of [[2, 9000], [1200, 8000], [7990, 8000], [5000, 9500], [30000, 9000], [9400, 9000]]) {
    for (let i = 1; i <= 60; i++) {
      const up = h < H ? (i / 60) ** 2 : -0.12 - 0.88 * (i / 60) ** 2;
      sheetHitOf(F32, f(h), f(up), f(H), hit);
      const t = walk(h, f(up), H);
      ok(hit.met === 1, `a ray from ${h} m with slope ${up.toFixed(3)} meets the sheet at ${H} m`);
      worst = Math.max(worst, Math.abs(hit.t - t) / Math.max(1, t));
      // The plain root in single precision, to show what the form is for.
      const b = f(f(R + h) * f(up)), c = f(f(f(h - H)) * f(2 * R + h + H)), s = f(Math.sqrt(f(f(b * b) - c)));
      plain = Math.max(plain, Math.abs((h < H ? f(-b + s) : f(-b - s)) - t));
      const sinE = Math.abs((R + h) * f(up) + t) / (R + H);
      near(hit.sinE, sinE, 2e-3 * Math.max(sinE, 0.05), `the ray's slope at the sheet from ${h} m, ${up.toFixed(3)}`);
    }
  }
  ok(worst < 2e-6, `single precision finds the sheet within two parts in a million (${worst})`);
  ok(plain > 0.4, `the plain root would be out by ${plain.toFixed(1)} m`);
  const met = (h: number, up: number, H: number): number => sheetHitOf(SHEET_NUM, h, up, H, hit).met;
  ok(met(12000, 0.2, 9000) === 0, 'from over the sheet, looking up: nothing');
  ok(met(12000, -0.001, 9000) === 0, 'from over the sheet, past the planet\'s edge: nothing');
  ok(met(12000, -0.2, 9000) === 1, 'from over the sheet, looking down: it');
  ok(met(5000, -0.02, 9000) === 1 && hit.t > 300000, 'from under it, looking just under the level: it, far past the lowest point of the ray');
  ok(met(5000, 0, 9000) === 1 && Number.isFinite(hit.t), 'dead level');
  // The sun's height at the far end of a long ray: turned with the planet.
  sheetHitOf(SHEET_NUM, 2, 0.02, 9000, hit);
  const at = sheetSunOf(SHEET_NUM, 2, 9000, hit.t, 0, 1);
  near(at, hit.t / (SHEET_PLANET + 9000), 1e-9, 'a sun on the horizon stands higher over a sheet that much nearer to it');
  ok(sheetSlantOf(SHEET_NUM, 1e-9) === 20 && sheetSlantOf(SHEET_NUM, 1) === 1, 'the slant is held to 20');
}

// ---------------------------------------------------------------- the drift and the pictures' places
const F = new Float32Array(SHEET_FRAME_FLOATS);
const uv = [0, 0];
const frame = (camX: number, camZ: number, dx: number, dz: number, seed = 9173, turn = 25, size = 1): Float32Array => {
  SHEET_PLACE[0] = camX; SHEET_PLACE[1] = camZ; SHEET_PLACE[2] = dx; SHEET_PLACE[3] = dz; SHEET_PLACE[4] = seed; SHEET_PLACE[5] = turn; SHEET_PLACE[6] = size;
  writeSheetFrame(F, 0);
  return F;
};
const uvAt = (g: Float32Array, k: number, x: number, z: number): [number, number] => { sheetUvOf(SHEET_NUM, x, z, g[k * 4], g[k * 4 + 1], g[k * 4 + 2], g[k * 4 + 3], uv); return [uv[0], uv[1]]; };
/** How far apart two places in a picture are, the short way round. */
const apart = (a: number, b: number): number => { const d = a - b; return Math.abs(d - Math.round(d)); };
{
  // A metre of drift moves every picture a metre, wherever the drift stands: at the clouds' own wraps of 65,536 m, at the picture's own, and
  // after a year of wind.
  let worst = 0;
  for (const at of [0, 65535.5, 65536 * 7 - 0.5, SHEET_TILE - 0.5, SHEET_TILE * 1.21 - 0.5, -SHEET_TILE * 3 + 0.25, 3.1e8]) {
    for (const way of [0, 1]) {
      const a = Float32Array.from(frame(1234, -777, way ? at : 5, way ? 5 : at));
      const b = frame(1234, -777, way ? at + 1 : 5, way ? 5 : at + 1);
      for (let k = 0; k <= SHEET_COUNT; k++) {
        const p = uvAt(a, k, 20000, -31000), q = uvAt(b, k, 20000, -31000);
        const size = Math.sqrt(a[k * 4] ** 2 + a[k * 4 + 1] ** 2);
        const step = Math.sqrt(apart(p[0], q[0]) ** 2 + apart(p[1], q[1]) ** 2) / size;
        worst = Math.max(worst, Math.abs(step - 1));
      }
    }
  }
  ok(worst < 0.05, `a metre of drift is a metre at every wrap (out by ${worst.toFixed(3)} m at worst, a thousandth of a texel)`);
  // A place of the world keeps its piece of sky as the camera moves.
  const a = Float32Array.from(frame(0, 0, 40000, -9000)), b = frame(10000, 4000, 40000, -9000);
  for (let k = 0; k <= SHEET_COUNT; k++) {
    const p = uvAt(a, k, 55000, 21000), q = uvAt(b, k, 45000, 17000);
    ok(apart(p[0], q[0]) < 3e-6 && apart(p[1], q[1]) < 3e-6, `picture ${k}: a place in the world is the same sky from a camera 11 km off`);
  }
  // The one scale: half the clouds, half every length.
  const c = Float32Array.from(frame(8000, 6000, 1e5, 2e5));
  CLOUD_SCALE[0] = 0.5;
  const d = Float32Array.from(frame(4000, 3000, 5e4, 1e5));
  CLOUD_SCALE[0] = 1;
  for (let k = 0; k <= SHEET_COUNT; k++) {
    const p = uvAt(c, k, 30000, 12000), q = uvAt(d, k, 15000, 6000);
    ok(apart(p[0], q[0]) < 3e-6 && apart(p[1], q[1]) < 3e-6, `picture ${k}: the clouds at half scale are the same sky half as far`);
  }
  // The size slider and the one scale grow the sky where it stands, however far the wind has run: what is over the camera moves by the
  // camera's own way from the world's middle times the change, never by the drift's.
  const RUN = [18_526_000, -7_310_000], CAM = [6000, -7000], FAR = Math.sqrt(CAM[0] ** 2 + CAM[1] ** 2);
  const over = (size: number, scale: number): Float32Array => { CLOUD_SCALE[0] = scale; const g = Float32Array.from(frame(CAM[0], CAM[1], RUN[0] * scale, RUN[1] * scale, 9173, 25, size)); CLOUD_SCALE[0] = 1; return g; };
  for (const [size, scale] of [[1.001, 1], [1.01, 1], [2, 1], [0.25, 1], [1, 1.001], [1, 0.5]]) {
    const was = over(1, 1), is = over(size, scale);
    for (let k = 0; k <= SHEET_COUNT; k++) {
      const p = uvAt(was, k, 0, 0), q = uvAt(is, k, 0, 0), tile = 1 / Math.sqrt(is[k * 4] ** 2 + is[k * 4 + 1] ** 2);
      const moved = tile * Math.sqrt(apart(p[0], q[0]) ** 2 + apart(p[1], q[1]) ** 2);
      ok(moved <= FAR * Math.abs(size * scale - 1) + 1, `picture ${k}: at a size of ${size} and a scale of ${scale} the sky overhead has moved ${moved.toFixed(0)} m`);
    }
  }
  // What that costs: the sheet runs by its size, as the clouds do by their scale.
  {
    const p = uvAt(Float32Array.from(frame(0, 0, 5000, 0, 9173, 25, 2)), 0, 0, 0), g = frame(0, 0, 6000, 0, 9173, 25, 2), q = uvAt(g, 0, 0, 0);
    near(Math.sqrt(apart(p[0], q[0]) ** 2 + apart(p[1], q[1]) ** 2) / Math.sqrt(g[0] ** 2 + g[1] ** 2), 2000, 0.5, 'at twice the size, a kilometre of wind is two of sky');
  }
  // No two pictures repeat together.
  const sizes = new Set<string>();
  for (let k = 0; k <= SHEET_COUNT; k++) sizes.add(Math.sqrt(c[k * 4] ** 2 + c[k * 4 + 1] ** 2).toExponential(3));
  ok(sizes.size === SHEET_COUNT + 1, 'every picture and the patches repeat over a length of their own');
  // Nothing is made in a frame (the least of six rounds: the first is still being compiled, and a collection can fall in any).
  const round = (): number => {
    const before = process.memoryUsage().heapUsed;
    for (let i = 0; i < 50000; i++) { SHEET_PLACE[0] = i * 0.37; SHEET_PLACE[2] = i * 3.3; writeSheetFrame(F, 0); }
    return Math.abs(process.memoryUsage().heapUsed - before) / 50000;
  };
  let made = 1e9;
  for (let i = 0; i < 6; i++) made = Math.min(made, round());
  ok(made < 1, `a frame's writing makes nothing (${made.toFixed(2)} bytes)`);
}

// ---------------------------------------------------------------- a pixel's footprint
{
  const out = [0, 0, 0, 0];
  sheetFootprintOf(SHEET_NUM, 30000, 0.3, 0.001, 0.6, 0.72, out);
  near(Math.sqrt(out[0] ** 2 + out[1] ** 2), 100, 0.01, 'along: a 30 m pixel stretched by the slope');
  near(Math.sqrt(out[2] ** 2 + out[3] ** 2), 30, 0.01, 'across: 30 m');
  near(out[0] * out[2] + out[1] * out[3], 0, 1e-6, 'square to one another');
}

// ---------------------------------------------------------------- the packed file
const DIR = new URL('../../../public/clouds/high/', import.meta.url);
const FILE = fs.readFileSync(new URL('high.bin', DIR));
const HEAD = readHighHead(FILE);
const BLOCKS = HEAD.pictures.map((p) => spreadHighBlocks(zlib.inflateRawSync(FILE.subarray(p.at, p.at + p.bytes)), true));
const px = new Float64Array(16);
/** One texel of a picture at one of its sizes, 0 to 1, as the card holds it. */
const texel = (k: number, level: number, x: number, y: number): number => {
  const n = HIGH_SIZE >> level, w = n >> 2;
  let at = 0;
  for (let l = 0; l < level; l++) at += highLevelBytes(l);
  bc4BlockInto(BLOCKS[k], at + ((y >> 2) * w + (x >> 2)) * 8, px);
  return px[(y & 3) * 4 + (x & 3)] / 255;
};
const depthAt = (k: number, u: number, v: number): number => sheetDepthOfStored(SHEET_NUM, texel(k, 0, Math.floor((u - Math.floor(u)) * HIGH_SIZE) & 4095, Math.floor((v - Math.floor(v)) * HIGH_SIZE) & 4095), SHEET_PEAK[k]);
{
  ok(BLOCKS.length === SHEET_COUNT && BLOCKS.every((b) => b.length === highPictureBytes()), 'seven pictures, each whole');
  ok(highPictureBytes() * SHEET_COUNT < 80 * 1048576, `${((highPictureBytes() * SHEET_COUNT) / 1048576).toFixed(1)} MB on the card`);
  ok(/Sky.*by Wolf/s.test(fs.readFileSync(new URL('CREDITS.txt', DIR), 'utf8')), 'the credit stands beside the pictures');
  assert.throws(() => readHighHead(new Uint8Array(200)), /another make/);
  passed++;
  // Each smaller size holds the ice the whole one does.
  for (let k = 0; k < SHEET_COUNT; k++) {
    const mean = (level: number): number => { const n = HIGH_SIZE >> level, step = Math.max(1, n >> 8); let s = 0, c = 0; for (let y = 0; y < n; y += step) for (let x = 0; x < n; x += step) { s += SHEET_PEAK[k] * texel(k, level, x, y) ** 2; c++; } return s / c; };
    const m4 = mean(4);
    // (Half a step of 255 on the plain wisps' mean, a step or so of twenty, is all the smallest sizes may lose or gain.)
    for (let l = 5; l < HIGH_MIPS; l++) near(mean(l) / m4, 1, 0.05, `${SHEET_SHAPES[k]}: its ${HIGH_SIZE >> l}-texel size keeps the ice`);
    near(mean(0) / m4, 1, 0.05, `${SHEET_SHAPES[k]}: and the whole one, by a sample of it`);
  }
  // It joins itself on every side: the step across the edge is no larger than the steps either side of it.
  for (let k = 0; k < SHEET_COUNT; k++) {
    let edge = 0, beside = 0;
    const step = (a: number, b: number, i: number): number => Math.abs(texel(k, 1, a, i) - texel(k, 1, b, i)) + Math.abs(texel(k, 1, i, a) - texel(k, 1, i, b));
    for (let i = 0; i < 2048; i++) {
      edge += step(2047, 0, i);
      // (Between two blocks as the edge is: steps inside a block are a little smaller.)
      beside += (step(2039, 2040, i) + step(2043, 2044, i) + step(3, 4, i) + step(7, 8, i)) / 4;
    }
    ok(edge < beside * 1.3 + 1, `${SHEET_SHAPES[k]}: no seam at its edge (${edge.toFixed(1)} against ${beside.toFixed(1)} beside it)`);
  }
}
{
  // The packing itself: a smooth slope, a wisp's edge against clear sky, and nothing at all.
  const n = 16, smooth = new Float32Array(n * n), wisp = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) { smooth[i] = 200 + 0.31 * (i % n) + 0.17 * Math.floor(i / n); wisp[i] = Math.max(0, (i % n) * 9 - 40); }
  const worst = (v: Float32Array, spare?: number): number => unpackBlocks(packBlocks(v, n, spare), n).reduce((w: number, q: number, i: number) => Math.max(w, Math.abs(q - v[i])), 0);
  ok(worst(smooth, 0) < 0.35, `a slope of half a step is kept to a third of one where nothing is spared (${worst(smooth, 0).toFixed(2)})`);
  ok(worst(smooth) < 1.5, `and to a step and a half as it is shipped (${worst(smooth).toFixed(2)})`);
  ok(worst(wisp) < 4, `a wisp's edge (${worst(wisp).toFixed(2)})`);
  for (const one of [1, 128, 255]) ok(worst(new Float32Array(n * n).fill(one)) === 0, `a flat ${one} is itself`);
  ok(packBlocks(new Float32Array(n * n), n).every((b: number) => b === 0) && worst(new Float32Array(n * n)) === 0, 'clear sky is nought');
}

// ---------------------------------------------------------------- the fullness line
const LOOK: SheetLook<number> = SHEET_LOOK;
const plan = newSheetPlan();
const D = new Array<number>(SHEET_COUNT).fill(0);
/** The ice at a place `x`, `z` of the frame in `F`. */
const iceAt = (look: SheetLook<number>, x: number, z: number, cover: number, ripple: number, stratus: number): number => {
  const p = uvAt(F, SHEET_COUNT, x, z);
  const sized = (level: number): number => { const n = HIGH_SIZE >> level; return texel(SHEET_PATCH.picture, level, Math.floor((p[0] - Math.floor(p[0])) * n) % n, Math.floor((p[1] - Math.floor(p[1])) * n) % n); };
  sheetPlanOf(SHEET_NUM, look, cover, sheetPatchOf(SHEET_NUM, sized(SHEET_PATCH.big), sized(SHEET_PATCH.fine)), ripple, stratus, plan);
  for (let k = 0; k < SHEET_COUNT; k++) { D[k] = 0; if (plan.weight[k] > 0 || (k === 6 && plan.veil > 0)) { const q = uvAt(F, k, x, z); D[k] = depthAt(k, q[0], q[1]); } }
  return sheetIceOf(SHEET_NUM, look, plan, D);
};
let rnd = 12345;
const random = (): number => { rnd = (Math.imul(rnd, 1103515245) + 12345) >>> 0; return rnd / 4294967296; };
{
  // One cover everywhere, over 2,000 km: the sheet covers it, whichever shapes are asked for and whichever end the full sky's slider stands at.
  frame(0, 0, 0, 0);
  const alone = (k: number): SheetLook<number> => ({ ...LOOK, oftenPlain: k === 0 ? 1 : 0, oftenFibres: k === 1 ? 1 : 0, oftenHooks: k === 2 ? 1 : 0, oftenKnots: k === 3 ? 1 : 0, oftenRipples: k === 4 ? 1 : 0 });
  const looks: [string, SheetLook<number>, number, number][] = [
    ['the mixture', LOOK, 0, 0], ['toward packed wisps', { ...LOOK, fullSky: 0 }, 0, 0], ['a layer of cirrostratus', LOOK, 0, 1], ['a layer of cirrocumulus', LOOK, 1, 0],
    ...[0, 1, 2, 3, 4].map((k): [string, SheetLook<number>, number, number] => [`${SHEET_SHAPES[k]} alone`, alone(k), 0, 0]), ['every slider at nought', alone(-1), 0, 0],
  ];
  const N = 130;
  for (const [name, look, ripple, stratus] of looks) for (const c of [0.03, 0.1, 0.25, 0.45, 0.7, 0.9]) {
    let n = 0;
    for (let i = 0; i < N * N; i++) if (iceAt(look, ((i % N) + random() - N / 2) * 15400, (Math.floor(i / N) + random() - N / 2) * 15400, c, ripple, stratus) > SHEET_SEEN) n++;
    // A tenth of the cover, and what counting so few places leaves uncertain.
    const s = n / N / N, by = 0.1 * c + 3 * Math.sqrt((c * (1 - c)) / N / N);
    near(s, c, by, `${name} at a cover of ${c}`);
  }
  for (const c of [0, 1]) for (const [name, look] of looks) { let n = 0; for (let i = 0; i < 4000; i++) if (iceAt(look, random() * 1e6, random() * 1e6, c, 0, 0) > SHEET_SEEN) n++; ok(c === 0 ? n === 0 : n > 3960, `${name}: ${c === 0 ? 'none where the map has none' : 'an unbroken sky where it is full'} (${n})`); }
}
{
  // Where two shapes meet, the packed wisps between them run from one side's strength to the other's: under both, a thin dark line would
  // run round every patch.
  // (Two shapes at a time: with all five the borders are so wide that one gives way into the next, and few stand alone anywhere. And one of the
  // two asked for more and more of, since at a cover each likes differently one would have the whole sky.)
  let borders = 0;
  const met = new Set<string>();
  for (const c of [0.5, 0.6, 0.7, 0.8, 0.85]) for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (let more = -5; more <= 5; more++) {
    const often = (k: number): number => (k === a ? 4 ** more : k === b ? 1 : 0);
    const two = { ...LOOK, oftenPlain: often(0), oftenFibres: often(1), oftenHooks: often(2), oftenKnots: often(3), oftenRipples: often(4) };
    let side = -1, sideW = 0, low = 9;
    for (let q = 0; q <= 1000; q++) {
      sheetPlanOf(SHEET_NUM, two, c, q / 1000, 0, 0, plan);
      const on = [0, 1, 2, 3, 4].filter((k) => plan.weight[k] > 1e-4), w = plan.weight[5];
      if (on.length !== 1) { low = Math.min(low, w); continue; }
      if (side >= 0 && on[0] !== side) { borders++; met.add(`${c} ${a} ${b}`); ok(low >= 0.999 * Math.min(sideW, w), `at a cover of ${c}, ${SHEET_SHAPES[side]} into ${SHEET_SHAPES[on[0]]}: packed wisps ${sideW.toFixed(3)}, ${low.toFixed(3)} at the least, ${w.toFixed(3)}`); }
      side = on[0]; sideW = w; low = 9;
    }
  }
  ok(met.size === 50, `every shape was met against every other at every cover (${met.size} of 50, ${borders} borders)`);
  // And each picture comes in from nothing there: no hard edge along a border, nor along the lines of the map's cover, nor where a layer turns
  // to ripples. Walked in steps so short that only a jump could show, with ice a third as deep as each picture has it.
  const ONE = SHEET_PEAK.map((p) => p / 3);
  for (const [name, to] of [
    ...[0.1, 0.35, 0.6, 0.85].map((c) => [`over the borders at a cover of ${c}`, (q: number) => [c, q, 0]] as const),
    ...[0.02, 0.4, 0.7].map((r) => [`as the cover grows at rank ${r}`, (q: number) => [0.01 + 0.9 * q, r, 0]] as const),
    ['as the layer turns to ripples', (q: number) => [0.3, 0.5, q]] as const,
  ]) {
    let was = -1, jump = 0;
    for (let q = 0; q <= 100000; q++) {
      const [c, r, ripple] = to(q / 100000);
      sheetPlanOf(SHEET_NUM, LOOK, c, r, ripple, 0, plan);
      const d = sheetIceOf(SHEET_NUM, { ...LOOK, fullSky: 0 }, plan, ONE);
      if (was >= 0) jump = Math.max(jump, Math.abs(d - was));
      was = d;
    }
    ok(jump < 0.001, `no hard edge ${name}: ${jump.toFixed(5)} deep at once`);
  }
  // Nor a line: the haze a picture has where next to nothing is asked of it comes in over a good way. Laid down within a few hundred metres it
  // drew one clean curve over the sky near a low sun, where the cover passed the most a shape gives and the packed wisps began.
  {
    const first = sheetGainOf(SHEET_NUM, 5, 0);
    let step = 0, edge = 0;
    for (let r = 0; r <= 100; r++) for (let c = 0.02, was = -1; c < 0.5; c += 0.002) {
      sheetPlanOf(SHEET_NUM, LOOK, c, r / 100, 0, 0, plan);
      const w = Math.min(plan.weight[5] / first, 1);
      if (was >= 0) step = Math.max(step, w - was);
      was = w;
    }
    ok(step < 0.1, `the packed wisps' first haze comes in a little at a time as the sky fills (${step.toFixed(3)} of it over a five hundredth of the sky)`);
    for (const c of [0.05, 0.1, 0.2, 0.35, 0.6]) {
      const rows = Array.from({ length: 2001 }, (_, q) => (sheetPlanOf(SHEET_NUM, LOOK, c, q / 2000, 0, 0, plan), plan.weight.slice(0, 5)));
      for (let q = 0; q + 16 <= 2000; q++) for (let k = 0; k < 5; k++) for (const [from, to] of [[q, q + 16], [q + 16, q]]) if (rows[from][k] === 0) edge = Math.max(edge, rows[to][k] / sheetGainOf(SHEET_NUM, k, 0));
    }
    ok(edge < 0.05, `and a shape's on a patch's border (${edge.toFixed(3)} of it a twentieth of the way in)`);
  }
  // And however wide the borders, each shape has the share of the patches its slider and the cover ask for: laid evenly between the ranks'
  // two ends, a wide border ate the rare ones whole.
  {
    // Read off the rule's own working: its first five smooth steps are of the shapes' shares, its five roots of their parts of the place.
    let steps: number[] = [], roots: number[] = [];
    const told: SheetOps<number> = { ...SHEET_NUM, smoothstep: (a, b, x) => { steps.push(x); return SHEET_NUM.smoothstep(a, b, x); }, sqrt: (x) => { roots.push(x); return Math.sqrt(x); } };
    let worst = 0, rare = 9;
    for (const look of [LOOK, { ...LOOK, oftenPlain: 1, oftenKnots: 1, oftenRipples: 1 }]) for (const c of [0.03, 0.1, 0.2, 0.45, 0.7]) {
      const part = [0, 0, 0, 0, 0], N = 2000;
      for (let q = 0; q < N; q++) { steps = []; roots = []; sheetPlanOf(told, look, c, (q + 0.5) / N, 0, 0, plan); ok(roots.length === 5, 'a root a shape'); for (let k = 0; k < 5; k++) part[k] += roots[k] / N; }
      near(steps.slice(0, 5).reduce((a, b) => a + b, 0), 1, 1e-6, 'the shares are the whole sky');
      for (let k = 0; k < 5; k++) { worst = Math.max(worst, Math.abs(part[k] - steps[k])); if (steps[k] > 0.01) rare = Math.min(rare, part[k] / steps[k]); }
    }
    ok(worst < 0.01 && rare > 0.9, `each shape has its share of the patches (${worst.toFixed(4)} out at the most, the rarest ${rare.toFixed(2)} of its own)`);
  }
  // Nor a bundle of threads cut off together where the map's own cover ends: a gap in it, nothing within a kilometre and a half and a half of the
  // sky three kilometres further out, as the map lays them, was an oval hole with a cut rim. The most of any shape's strength that comes in
  // 250 m, over every patch: by the cover round each place and the borders as wide as they are. Either alone leaves the rim.
  {
    const gap = (x: number, z: number): number => 0.5 * Math.min(1, Math.max(0, (Math.sqrt(x * x + z * z) - 1500) / 3000));
    const rim = (plans: typeof sheetPlanOf, round: boolean): number => {
      let most = 0;
      for (let q = 0; q <= 40; q++) {
        const rows: number[][] = [];
        for (let x = 0; x <= 16000; x += 125) { plans(SHEET_NUM, LOOK, round ? sheetCoverRoundOf(SHEET_NUM, SHEET_ROUND, (ex, ez) => gap(x + ex, ez)) : gap(x, 0), q / 40, 0, 0, plan); rows.push(plan.weight.slice(0, 5)); }
        for (let k = 0; k < 5; k++) {
          const top = Math.max(...rows.map((w) => w[k]));
          if (top > sheetGainOf(SHEET_NUM, k, 0.02)) for (let i = 0; i + 2 < rows.length; i++) most = Math.max(most, Math.abs(rows[i + 2][k] - rows[i][k]) / top);
        }
      }
      return most;
    };
    const now = rim(sheetPlanOf, true), spot = rim(sheetPlanOf, false);
    const narrow = rim((await withFault<typeof SHEET_MODULE>('src/sky/clouds/cirrusSheet.ts', 'const PATCH_SOFT = 0.25;', 'const PATCH_SOFT = 0.08;')).sheetPlanOf, true);
    ok(now < 0.3, `round a gap in the cover no shape gains a third of itself in 250 m (${now.toFixed(3)} at the most)`);
    ok(spot > 0.9 && narrow > 0.4, `by the cover at the very spot (${spot.toFixed(3)}), or with narrow borders (${narrow.toFixed(3)}), one does`);
    near(sheetCoverRoundOf(SHEET_NUM, SHEET_ROUND, (x, z) => 0.4 + x * 3e-5 - z * 2e-5), 0.4, 1e-12, 'a cover that rises evenly is read as it is');
  }
  // Every "how often" at nought: packed wisps and nothing else.
  for (const c of [0.03, 0.3, 0.9]) for (const r of [0, 0.5, 1]) {
    sheetPlanOf(SHEET_NUM, { ...LOOK, oftenPlain: 0, oftenFibres: 0, oftenHooks: 0, oftenKnots: 0, oftenRipples: 0 }, c, r, 0, 0, plan);
    ok(plan.weight[5] > 0 && [0, 1, 2, 3, 4].every((k) => plan.weight[k] === 0), `with every slider at nought, packed wisps at a cover of ${c}, rank ${r}`);
  }
  // The deepest ice: every picture at its deepest at once, at every cover, and the thickness slider all the way up.
  let most = 0;
  for (const thickness of [1, 2, 4]) for (const c of [0.2, 0.45, 0.7, 0.9]) for (let q = 0; q <= 40; q++) {
    sheetPlanOf(SHEET_NUM, LOOK, c, q / 40, 0, 0, plan);
    most = Math.max(most, sheetIceOf(SHEET_NUM, { ...LOOK, thickness, fullSky: 0 }, { ...plan, veil: 0 }, SHEET_PEAK));
  }
  ok(most <= LOOK.deepest && most > 0.9 * LOOK.deepest, `the shapes' ice is never deeper than the look's most (${most.toFixed(2)})`);
  sheetPlanOf(SHEET_NUM, LOOK, 0.3, 0.5, 0, 0, plan);
  const ice = (o: Partial<SheetLook<number>>, d: number): number => sheetIceOf(SHEET_NUM, { ...LOOK, ...o }, { weight: [1, 0, 0, 0, 0, 0, 0], veil: 0, close: 0, fill: 0 }, [d, 0, 0, 0, 0, 0, 0]);
  // (What the pressing takes of a thin depth d is at most d² over twice the most it is pressed toward.)
  near(ice({}, 0.05), 0.05, 0.05 ** 2 / 2 / LOOK.deepest, 'thin ice is as it was made');
  near(ice({ thickness: 2 }, 0.05), 0.1, 0.1 ** 2 / 2 / LOOK.deepest, 'and twice as deep by the thickness slider');
  ok(ice({ thickness: 0 }, 1) === 0, 'and none at nought');
}
{
  // The weather's own cover, on worlds at each end of its range: within a tenth on six of the 75 skies the game has.
  const types = new Float32Array(CLOUD_TYPE_FLOATS);
  packTypes(types);
  const T = CLOUD_MAP_TUNE, TEXEL = CLOUD_MAP_RINGS.near.span / CLOUD_MAP_RINGS.near.size;
  for (const [world, level] of [['tatooine', 2], ['naboo', 1], ['corellia', 4], ['mustafar', 2], ['yavin4', 4], ['rori', 3]] as const) {
    const layer = cloudStartFor(world, world, null).layers.find((l) => l.name === 'High deck')!;
    const stack = new Float32Array(CLOUD_STACK_FLOATS), sf = newStackFrame(), mf = new CloudMapFrame(), plan2 = new Float64Array(PLAN_FLOATS), t = new TexelOut(), clk = new Float64Array(2), w3 = [0, 0, 0];
    sf.groundY = 0; sf.level = level; sf.hour = 0;
    const s = Math.min(1, Math.max(0, (level - T.wetFrom) / (T.wetFull - T.wetFrom)));
    sf.wet = s * s * (3 - 2 * s);
    sf.reachUp = T.weatherAmp * (1 - T.wetNarrow * sf.wet); sf.reachDown = sf.reachUp * (1 - sf.wet); sf.hold = T.holdMean; sf.holdEnds = T.holdEnds;
    const n = packStack([layer], sf, stack);
    lifeClockInto(1_795_988_000.5, T.cellLife, clk, 0); mf.lifeI = clk[0]; mf.lifeF = clk[1];
    lifeClockInto(1_795_988_000.5, T.groupLife, clk, 0); mf.groupI = clk[0]; mf.groupF = clk[1];
    mf.level = level; mf.worldSeed = 0x51a7; mf.aloftX = 0; mf.aloftZ = 0; mf.regionCount = 0; mf.groundY = 0; mf.baseScale = baseScaleOf(T, null);
    frame(0, 0, 0, 0, layer.seed, layer.turn);
    const drift = new Float64Array(CLOUD_LAYER_MAX * 4), N = 150, S = 1e6 / N;
    let asked = 0, got = 0, camX = Number.NaN, camZ = Number.NaN;
    const read = (x: number, z: number): number => {
      if (!(Math.abs(x - camX) < 16000 && Math.abs(z - camZ) < 16000)) { camX = Math.round(x / 32000) * 32000; camZ = Math.round(z / 32000) * 32000; planRings(stack, n, { camX, camZ }, drift, T, plan2, undefined, mf); }
      evalTexel(stack, types, plan2, mf, T, 0, 0, (x - camX + plan2[0]) / TEXEL, (z - camZ + plan2[1]) / TEXEL, t);
      cutTexelInto(t, T);
      return t.localCover;
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + random() - N / 2) * S, z = (j + random() - N / 2) * S;
      asked += read(x, z);
      mixDecodeInto(t.mix, w3);
      let ripple = 0, stratus = 0;
      layer.types.forEach((id, q) => { if (cloudTypeIndex(id) === cloudTypeIndex('cirrocumulus')) ripple += w3[q]; if (cloudTypeIndex(id) === cloudTypeIndex('cirrostratus')) stratus += w3[q]; });
      if (iceAt(LOOK, x, z, sheetCoverRoundOf(SHEET_NUM, SHEET_ROUND, (ex, ez) => read(x + ex, z + ez)), ripple, stratus) > SHEET_SEEN) got++;
    }
    asked /= N * N; got /= N * N;
    near(got, asked, 0.1 * asked + 3 * Math.sqrt((asked * (1 - asked)) / N / N), `${world} at level ${level}: the sheet covers what the weather asks`);
  }
}
{
  // The order a sky thickens in: the shape met most moves from wisps through hooks to knots as the cover grows, then the packed wisps, then the veil.
  const share = (c: number): number[] => { const s = new Array<number>(SHEET_COUNT).fill(0); for (let i = 0; i < 400; i++) { sheetPlanOf(SHEET_NUM, { ...LOOK, oftenRipples: 0 }, c, (i + 0.5) / 400, 0, 0, plan); for (let k = 0; k < SHEET_COUNT; k++) if (plan.weight[k] > 0.004) s[k]++; } return s.map((v) => v / 400); };
  ok(share(0.02)[3] < share(0.3)[3], 'few knots in an all but clear sky');
  ok(share(0.02)[0] > share(0.6)[0], 'few lone wisps in a thick one');
  sheetPlanOf(SHEET_NUM, LOOK, 0.2, 0.5, 0, 0, plan);
  ok(plan.veil === 0 && plan.close === 0 && plan.weight[6] === 0, 'no veil in a fair sky');
  const thin = plan.weight[5];
  sheetPlanOf(SHEET_NUM, LOOK, 0.85, 0.5, 0, 0, plan);
  ok(plan.weight[5] > thin * 5 && plan.veil > 0.8, 'a filling sky: packed wisps, turning to veil');
  // The full sky's slider is the only thing that moves between its two ends, and only where the sky fills.
  frame(0, 0, 0, 0);
  let same = 0, thick = 0, flat = 0;
  for (let i = 0; i < 600; i++) {
    const x = random() * 1e6, z = random() * 1e6;
    if (iceAt({ ...LOOK, fullSky: 0 }, x, z, 0.45, 0, 0) === iceAt(LOOK, x, z, 0.45, 0, 0)) same++;
    thick = Math.max(thick, iceAt({ ...LOOK, fullSky: 0 }, x, z, 1, 0, 0));
    flat = Math.max(flat, iceAt(LOOK, x, z, 1, 0, 0));
  }
  ok(same === 600, 'under half cover the two ends are one sky');
  ok(flat < LOOK.veilDepth + LOOK.deepest / 8 && thick > LOOK.veilDepth * 3, `at a full sky the veil is thin throughout (${flat.toFixed(2)} at the most, with the wisps' streaks), the packed wisps deep (${thick.toFixed(2)})`);
  near(sheetCoverOf(SHEET_NUM, 0.9, 0.2, 90000, 128000), 0.9, 1e-12, 'within the map\'s reach its own cover stands');
  near(sheetCoverOf(SHEET_NUM, 0.9, 0.2, 125000, 128000), 0.2, 1e-12, 'past it the level\'s mean');
}

// ---------------------------------------------------------------- the light
{
  let sum = 0;
  const N = 200000;
  for (let i = 0; i < N; i++) { const c = 1 - 2 * ((i + 0.5) / N) ** 3; sum += icePhaseOf(SHEET_NUM, LOOK, c, 1) * 2 * Math.PI * 6 * ((i + 0.5) / N) ** 2 / N; }
  near(sum, 1, 0.002, 'the ice scatters what it takes, no more');
  ok(icePhaseOf(SHEET_NUM, LOOK, 1, 1) > 50 * icePhaseOf(SHEET_NUM, LOOK, 0.9, 1) && ICE.sharp > ICE.broad, 'a sharp glow round the sun');
  ok(icePhaseOf(SHEET_NUM, LOOK, 1, 2) < 0.2 * icePhaseOf(SHEET_NUM, LOOK, 1, 1), 'wider where the light was turned twice');
  const out = { sun: 0, sky: 0 };
  const hides = (ice: number, slant: number, over = 0): number => sheetVeilsBehind(SHEET_NUM, LOOK, ice, slant, over);
  const lit =(ice: number, slant: number, sun: number, same = 0, along = -0.2) => ({ ...sheetLightOf(SHEET_NUM, LOOK, ice, slant, sun, same, along, 0.08, 1, out) });
  near(lit(1e-4, 2, 0.6).sun / (2e-4 * icePhaseOf(SHEET_NUM, LOOK, -0.2, 1)), 1, 0.01, 'a thin wisp sends light bounced once and no more');
  near(lit(0.7, 2, 0.5 + 1e-9).sun / lit(0.7, 2, 0.5 - 1e-9).sun, 1, 1e-6, 'looking along the light\'s own slope is no edge');
  ok(hides(0, 2) === 0 && lit(0, 2, 0.6).sun === 0 && lit(0, 2, 0.6).sky === 0, 'no ice, nothing');
  ok(hides(0.5, 2) > hides(0.5, 1), 'a slanted look sees more of it');
  ok(lit(1, 1, 0.05).sun < lit(1, 1, 0.8).sun, 'a low sun reaches less of a thick one');
  ok(Number.isFinite(lit(3, 20, -0.4).sun) && Number.isFinite(lit(3, 20, 0).sun), 'a sun on or under the horizon is a number');
  near(sheetBeamOf(SHEET_NUM, LOOK, 0.3, 0.5), 0.6 * LOOK.iceEven, 1e-12, 'its shade is the ice along the light\'s way, by the share of the light sent every way (what is sent on forward still lands)');
  near(hides(0.3, 2), 1 - Math.exp(-0.6), 1e-12, 'from under it, it hides what stands behind it by all its ice, so the sun\'s disc loses more than the land does');
  near(hides(0.3, 2, 1), 1 - Math.exp(-sheetBeamOf(SHEET_NUM, LOOK, 0.3, 0.5)), 1e-12, 'from over it, the light of the land and the clouds comes up through it as the sun\'s goes down');
  {
    // From a ship at noon: over cloud as white as cloud gets (seven tenths of the light sent back, evenly), deep ice is near as white as the
    // cloud, and never the dark streak it was; over dark sea it is the brighter.
    const white = (0.7 * Math.sin(1)) / Math.PI;
    const seen = (ice: number, slant: number, back: number): number => back * (1 - hides(ice, slant, 1)) + lit(ice, slant, Math.sin(1), 1, -0.5).sun;
    const over = [0.1, 0.3, 1].map((ice) => seen(ice, 2, white) / white);
    ok(over.every((v) => v > 0.8 && v < 1.35), `over white cloud a wisp is as white, within a few tenths (${over.map((v) => v.toFixed(2)).join(', ')} of the cloud's light)`);
    ok([0.1, 0.3, 1].every((ice) => seen(ice, 2, white * 0.06) > white * 0.06), 'and over the sea it is the brighter of the two');
  }
  // The two sides of the sheet: from the ground a sun up is behind it and a sun under its level on the eye's own side, from a ship the other
  // way round; and as the sun goes down through its level no step in the light, or dusk would draw a line over the sky.
  const side = (h: number, sun: number): number => sheetSideOf(SHEET_NUM, h, 9000, sun);
  ok(side(2, 0.07) === 0 && side(2, -0.07) === 1 && side(20000, 0.07) === 1 && side(20000, -0.07) === 0, 'which side the light is on');
  let step = 1;
  for (const h of [2, 20000]) for (const ice of [0.3, 1, 2]) for (const slant of [1, 2, 6]) for (let i = -80; i < 80; i++) {
    const a = lit(ice, slant, i / 1000, side(h, i / 1000)).sun, b = lit(ice, slant, (i + 1) / 1000, side(h, (i + 1) / 1000)).sun;
    step = Math.max(step, a / b, b / a);
  }
  ok(step < 1.12, `no step in the light as the sun goes down through the sheet's own level (${step.toFixed(3)} at most for a twentieth of a degree)`);

  // Against the truth: light followed bounce by bounce through a flat sheet of the same ice, nothing lost in it. Each ray is walked from the
  // eye, turned at each meeting by the ice's own lobes, and at each sees the sun through the ice left over it.
  const lobes = [[LOOK.iceSharp, ICE.sharp], [LOOK.iceBroad, ICE.broad], [LOOK.iceEven, 0]];
  const turn = (): number => { let u = random(), g = 0; for (const [w, q] of lobes) { if (u < w) { g = q; break; } u -= w; } const x = random(); if (g === 0) return 2 * x - 1; const q = (1 - g * g) / (1 - g + 2 * g * x); return (1 + g * g - q * q) / (2 * g); };
  const follow = (tau: number, sun: readonly number[], d: readonly number[], rays: number): number => {
    const slant = 1 / Math.abs(d[1]), first = 1 - Math.exp(-tau * slant);
    let got = 0;
    for (let q = 0; q < rays; q++) {
      let [dx, dy, dz] = d;
      // (The first meeting is made to happen, and counted for the share of rays that have one.)
      let y = -Math.log(1 - random() * first) / slant;
      if (dy < 0) y = tau - y;
      for (let k = 0; k < 3000 && y >= 0 && y <= tau; k++) {
        got += icePhaseOf(SHEET_NUM, LOOK, dx * sun[0] + dy * sun[1] + dz * sun[2], 1) * Math.exp(-(tau - y) / sun[1]);
        const c = turn(), s = Math.sqrt(Math.max(0, 1 - c * c)), a = 2 * Math.PI * random(), ca = Math.cos(a) * s, sa = Math.sin(a) * s;
        // (Two ways square to the ray's.)
        const nx = Math.abs(dx) > 0.7 ? 0 : 1, ny = 1 - nx, l = Math.sqrt((dz * ny) ** 2 + (dz * nx) ** 2 + (dx * ny - dy * nx) ** 2), ax = (-dz * ny) / l, ay = (dz * nx) / l, az = (dx * ny - dy * nx) / l;
        const X = dx * c + ax * ca + (dy * az - dz * ay) * sa, Y = dy * c + ay * ca + (dz * ax - dx * az) * sa, Z = dz * c + az * ca + (dx * ay - dy * ax) * sa;
        dx = X; dy = Y; dz = Z;
        y -= Math.log(1 - random()) * dy;
      }
    }
    return (first * got) / rays;
  };
  const rad = Math.PI / 180;
  let worst = 1;
  // (Its chance numbers begin here, so nothing above moves them. A low sun lights so few of the rays that it wants many more: with 20,000, one
  // row came out from 0.79 to 1.48 by the seed alone, where a million give 1.14.)
  rnd = 7919;
  // A sun two degrees up, its beam 29 times the sheet's depth long: held at a look's 20 it would light the ice half as bright again. (Only the
  // looks toward it: elsewhere so few rays meet light that the follower's own grain is as large.)
  for (const under of [true, false]) for (const tau of [0.2, 0.5, 1]) {
    const sun = [0, Math.sin(2 * rad), Math.cos(2 * rad)], d = [0, under ? 0.5 : -0.5, Math.cos(30 * rad)];
    const ratio = lit(tau, 2, sun[1], side(under ? 2 : 20000, sun[1]), d[1] * sun[1] + d[2] * sun[2]).sun / follow(tau, sun, d, 60000);
    ok(ratio > 0.8 && ratio < 1.25, `${tau} deep, a setting sun, from ${under ? 'under' : 'over'}: ${ratio.toFixed(2)} of the light there is`);
  }
  for (const up of [4, 15, 70]) for (const under of [true, false]) for (const [name, look, away] of [['toward the sun', 30, 0], ['up or down', 90, 0], ['away from it', 30, 180], ['three degrees from it', up + 3, 0]] as const) for (const tau of [0.05, 0.2, 0.5, 1, 2]) {
    if (look === up + 3 && (!under || up < 15)) continue;
    const sun = [0, Math.sin(up * rad), Math.cos(up * rad)], d = [Math.cos(look * rad) * Math.sin(away * rad), (under ? 1 : -1) * Math.sin(look * rad), Math.cos(look * rad) * Math.cos(away * rad)];
    const ratio = lit(tau, sheetSlantOf(SHEET_NUM, Math.abs(d[1])), sun[1], side(under ? 2 : 20000, sun[1]), d[1] * sun[1] + d[2] * sun[2]).sun / follow(tau, sun, d, up === 4 ? 300000 : 20000);
    if (Math.abs(Math.log(ratio)) > Math.abs(Math.log(worst))) worst = ratio;
    ok(ratio > 0.68 && ratio < 1.47, `${tau} deep, the sun ${up} degrees up, from ${under ? 'under' : 'over'}, ${name}: ${ratio.toFixed(2)} of the light there is`);
  }
  console.log(`the sheet's light against light followed bounce by bounce: ${worst.toFixed(2)} of it at the worst`);
}

// ---------------------------------------------------------------- one text for the card
{
  // Every step through the operations handed in, never a plain sum or a comparison of its own: numbers wrapped so that a plain `+` or `<`
  // throws, and the same answers in single precision.
  type W = { n: number };
  const lift = (n: number): W => Object.defineProperty({ n }, Symbol.toPrimitive, { value: () => { throw new Error('a plain operation on a node'); } }) as W;
  const WRAP = Object.fromEntries(Object.entries(SHEET_NUM).map(([k, fn]) => [k, (...a: (W | number)[]) => lift((fn as (...b: number[]) => number)(...a.map((v) => (typeof v === 'number' ? v : v.n))))])) as unknown as SheetOps<W>;
  const look = Object.fromEntries(Object.entries(SHEET_LOOK).map(([k, v]) => [k, lift(v)])) as unknown as SheetLook<W>;
  const p = { weight: [], veil: lift(0), close: lift(0), fill: lift(0) } as { weight: W[]; veil: W; close: W; fill: W };
  const single = newSheetPlan();
  for (const c of [0, 0.07, 0.33, 0.71, 0.97]) for (const r of [0.05, 0.5, 0.93]) {
    sheetPlanOf(WRAP, look, lift(c), lift(r), lift(0.2), lift(0.3), p);
    sheetPlanOf(SHEET_NUM, LOOK, c, r, 0.2, 0.3, plan);
    sheetPlanOf(F32, LOOK, f(c), f(r), f(0.2), f(0.3), single);
    for (let k = 0; k < SHEET_COUNT; k++) { ok(p.weight[k].n === plan.weight[k], 'the plan over nodes is the plan over numbers'); near(single.weight[k], plan.weight[k], 2e-4 * Math.max(plan.weight[k], 0.02), `and in single precision (${SHEET_SHAPES[k]} at ${c})`); }
    const deep = [0.1, 0.2, 0.05, 0.7, 0, 0.3, 0.12];
    ok(sheetIceOf(WRAP, look, p, deep.map(lift)).n === sheetIceOf(SHEET_NUM, LOOK, plan, deep), 'the ice too');
  }
  const h = { met: lift(0), t: lift(0), sinE: lift(0) };
  sheetHitOf(WRAP, lift(2), lift(0.3), lift(9000), h);
  sheetPatchOf(WRAP, lift(0.3), lift(0.8));
  sheetFootprintOf(WRAP, h.t, h.sinE, lift(0.001), lift(0.4), lift(0.6), []);
  ok(sheetCoverRoundOf(WRAP, lift(SHEET_ROUND), (x, z) => lift(0.3 + x.n * z.n * 1e-8 + x.n * 1e-5)).n === sheetCoverRoundOf(SHEET_NUM, SHEET_ROUND, (x, z) => 0.3 + x * z * 1e-8 + x * 1e-5), 'the cover round a place too');
  const lw = { sun: lift(0), sky: lift(0) }, ld = { sun: 0, sky: 0 }, ls = { sun: 0, sky: 0 };
  for (const ice of [0.01, 0.1, 0.6, 2]) for (const slant of [1, 3.3, 20]) for (const sun of [0.05, 0.303, 1, -0.2]) for (const h of [2, 20000]) for (const along of [-0.6, 0.4, 0.9995]) {
    const same = sheetSideOf(SHEET_NUM, h, 9000, sun);
    sheetLightOf(WRAP, look, lift(ice), lift(slant), lift(sun), sheetSideOf(WRAP, lift(h), lift(9000), lift(sun)), lift(along), lift(0.08), lift(1), lw);
    sheetLightOf(SHEET_NUM, LOOK, ice, slant, sun, same, along, 0.08, 1, ld);
    sheetLightOf(F32, LOOK, f(ice), slant, f(sun), same, f(along), f(0.08), 1, ls);
    ok(lw.sun.n === ld.sun && lw.sky.n === ld.sky && sheetVeilsBehind(WRAP, look, lift(ice), lift(slant), lift(same)).n === sheetVeilsBehind(SHEET_NUM, LOOK, ice, slant, same), 'the light over nodes is the light over numbers');
    near(ls.sun, ld.sun, 4e-3 * ld.sun + 1e-6, `and in single precision (${ice} deep, slant ${slant}, sun ${sun}, ${along})`);
  }
  const text = fs.readFileSync(new URL('../../../src/sky/clouds/cirrusSheet.ts', import.meta.url), 'utf8');
  ok(!/Math\.random|Date\.now|performance\.|from 'three/.test(text), 'no chance, no clock, no three in it');
  for (const [k, v] of Object.entries(SHEET_LOOK)) { const r = SHEET_LOOK_RANGE[k as keyof typeof SHEET_LOOK_RANGE]; ok(v >= r[0] && v <= r[1], `${k} starts inside its range`); }
}

console.log(`cirrusSheet: ${passed} checks passed`);
