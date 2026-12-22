// The see-through wave (20 December, his "theed's waterfalls are visible through all cloud layers"; the brief
// `pass3-design\clouds-rebuild\SEE.md`, cure B of the cause study with the check's amendments). The clouds' composite laid the whole
// see-through layer back over the cloud, so a fall behind a cloud showed whole and smoke or glass in front of a cloud did not cover
// it. The world share's alpha now carries the nearest see-through thing's 1/d in kilometres (`airSee.ts`' `SeeWorldNode`, kept by a
// `max`), and the composite splits the cloud at it against the cloud's own mean distance, softened by "See-through band"
// (`cloudTune.ts`' `seeFrontOf`, `airHazeMath.ts`' `cloudLayIn`). Everything here runs the game's own code: the composite's lines
// out of `cloudMarch.ts` (`compositeRun.ts`), the share node's lines out of `airSee.ts`, the pure rules as they stand; the sum
// before the wave is the cabin wave's lines out of git, or a trace hash recorded from them where git cannot answer.
//   1. today's sum to the bit where nothing see-through is drawn and where the water alone is, in doubles and in single floats
//      rounded as the card rounds, the share's alpha, the cloud's mean distance and the band anywhere (the dial's ends among them);
//   2. a thing wholly in front of a cloud or wholly behind it against an order-correct reference worked by hand: the cause study's
//      cases by name, then random stacks of every kind that goes into the layer;
//   3. the check's A16: rain or a canopy over a cloud over water is today's sum there (way (ii)), never a dark cut under the truth;
//   4. the band: the split monotonic, nought and one past the band's ends, nothing's and the water's distance past every cloud, and a
//      bolt flown into a cloud moving smoothly through it;
//   5. what a draw writes for its distance, the share node's own lines: a sprite's black corners and a glow's faint rim write none,
//      and a nearer one's corners never take a farther fall's distance;
//   6. the dial and the wiring.
//
// Run: node tools/swg/tests/cloudSee.test.ts
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { SEE_DIST_NEAREST_M, cloudLayIn, covers, hazePixelIn, intoLayer, isSeeWorld, layerKindOf, layerStackIn, markSeeWorld, seeInvOf, seeInvStackOf, timesAlpha, worldShareIn, type SeeKind } from '../../../src/sky/air/airHazeMath.ts';
import { SEE_WORLD_BLENDS, SEE_WORLD_OWN_BLENDS } from '../../../src/sky/air/airSee.ts';
import { SHAPE_NUM, type ShapeOps } from '../../../src/sky/clouds/cloudShape.ts';
import { CLOUD_TUNE, CLOUD_TUNE_RANGE, seeFrontOf, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { marchDialGroups } from '../../../src/sky/clouds/cloudDials.ts';
import { compositeOf, compositeText, isSeeComposite, type CompositePixel } from './compositeRun.ts';
import { gpuBlend, seeInvRunner } from './seeRun.ts';
import { TslV, tslMakers, tslMethodBody, tslRun } from './tslRun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let checks = 0;
function ok(cond: unknown, msg: string): void {
  if (!cond) {
    console.error(`FAIL ${msg}`);
    process.exit(1);
  }
  checks++;
  console.log(`ok   ${msg}`);
}

let seed = 2012;
const rnd = (): number => {
  seed = (seed * 1103515245 + 12345) >>> 0;
  return seed / 4294967296;
};
/** A light as the scene holds it: mostly small, now and then a highlight thousands of times brighter. */
const light = (): number => (rnd() < 0.1 ? rnd() * 4000 : rnd() * rnd() * 3);
const f3 = (x: number): string => x.toFixed(3);

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const text = (p: string): string => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n');
/** The cabin wave's commit, the wave's base: the composite's sum as it stood before the see-through wave (row 16e's). */
const BASE = '9bf01112f0d646e9bc26d9fa38259f789412e067';
/**
 * The hash of the base's lines' trace over section 1's pixels (doubles and single floats), recorded from them out of git at `BASE`:
 * where git cannot hand the base over (a release, a shallow clone), today's lines are held to it instead.
 */
const BASE_TRACE = 'acfe01363776';
const todaySrc = text('src/sky/clouds/cloudMarch.ts');
let baseSrc: string | null = null;
try {
  baseSrc = execFileSync('git', ['show', `${BASE}:src/sky/clouds/cloudMarch.ts`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n');
} catch {
  baseSrc = null;
}
ok(isSeeComposite(todaySrc) && (baseSrc === null || !isSeeComposite(baseSrc)), `the composite's sum is the see-through wave's five lines today${baseSrc ? ", the base's two (out of git)" : ' (git cannot hand the base over: its recorded trace stands in)'}`);
const nowD = compositeOf(todaySrc, false);
const nowF = compositeOf(todaySrc, true);
const baseD = baseSrc ? compositeOf(baseSrc, false) : null;
const baseF = baseSrc ? compositeOf(baseSrc, true) : null;

/** The shape's operations over single floats, each rounded as the card rounds it (the split's own function run as the card runs it). */
const F32: ShapeOps<number> = {
  k: (v) => Math.fround(v),
  add: (a, b) => Math.fround(a + b),
  sub: (a, b) => Math.fround(a - b),
  mul: (a, b) => Math.fround(a * b),
  div: (a, b) => Math.fround(a / b),
  min: (a, b) => Math.fround(Math.min(a, b)),
  max: (a, b) => Math.fround(Math.max(a, b)),
  pow: (a, b) => Math.fround(Math.pow(a, b)),
  clamp01: (a) => Math.fround(a < 0 ? 0 : a > 1 ? 1 : a),
  smoothstep: SHAPE_NUM.smoothstep,
  mix: SHAPE_NUM.mix,
};

// ---------------------------------------------------------------- 1. today's sum where nothing see-through is drawn or only the water
{
  const N = 200_000;
  const trace = new Float64Array(N * 12);
  const keep = (n: number, k: number, v: number[]): void => {
    for (let i = 0; i < 3; i++) trace[n * 12 + k * 3 + i] = v[i];
  };
  const a = [0, 0, 0];
  const b = [0, 0, 0];
  const r = [0, 0, 0];
  let differDry = 0;
  let differWet = 0;
  let differRef = 0;
  let ends = 0;
  for (let n = 0; n < N; n++) {
    const c = [light(), light(), light()];
    const tc = rnd();
    const cloud = [rnd() < 0.3 ? 0 : light(), light(), light()];
    const sign = rnd() < 0.5 ? 1 : -1;
    // The share's alpha, the cloud's mean distance and the band anywhere, the dial's ends among them (with nothing see-through drawn
    // the alpha is nought by its clear, with the water alone nought as the water leaves it; any other value changes nothing either).
    const inv = rnd() < 0.5 ? 0 : 1000 / (SEE_DIST_NEAREST_M + rnd() * 200_000);
    const meanD = rnd() * 150_000;
    const band = rnd() < 0.2 ? 0 : rnd() < 0.25 ? CLOUD_TUNE_RANGE.seeBand[1] : rnd() * CLOUD_TUNE_RANGE.seeBand[1];
    if (band === 0 || band === CLOUD_TUNE_RANGE.seeBand[1]) ends++;
    // Nothing see-through: the layer (0, 0, 0, ±1), no world share.
    const dry: CompositePixel = { c, s: [0, 0, 0, sign], w: [0, 0, 0], tc, cloud, inv, meanD, band };
    // The water alone: its light in the layer and its share alike, the layer's alpha one less its own.
    const wl = [light() + 1e-3, light() + 1e-3, light() + 1e-3];
    const wa = rnd();
    const wet: CompositePixel = { c: [c[0] * (1 - wa) + wl[0], c[1] * (1 - wa) + wl[1], c[2] * (1 - wa) + wl[2]], s: [wl[0], wl[1], wl[2], sign * (1 - wa)], w: wl, tc, cloud, inv, meanD, band };
    let k = 0;
    for (const [p, isWet] of [
      [dry, false],
      [wet, true],
    ] as [CompositePixel, boolean][]) {
      nowD(p, a);
      cloudLayIn(p.c, p.s, p.w, p.tc, p.cloud, seeFrontOf(SHAPE_NUM, p.inv, p.meanD, p.band), r);
      for (let i = 0; i < 3; i++) if (!Object.is(a[i], r[i])) differRef++;
      keep(n, k++, a);
      if (baseD) {
        baseD(p, b);
        for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) isWet ? differWet++ : differDry++;
      }
      nowF(p, a);
      keep(n, k++, a);
      if (baseF) {
        baseF(p, b);
        for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) isWet ? differWet++ : differDry++;
      }
    }
  }
  const traceHash = createHash('sha1').update(new Uint8Array(trace.buffer)).digest('hex').slice(0, 12);
  ok(differRef === 0, `1. the composite's own lines, run in doubles, are \`cloudLayIn\`'s to the bit (${differRef} channels differ), so the sections below, run on it, hold for them`);
  if (baseSrc) {
    ok(differDry === 0, `1. with nothing see-through drawn, ${N.toLocaleString('en')} pixels under any cloud are the cabin wave's sum (its lines out of git) to the bit in doubles and in single floats, the share's alpha, the cloud's mean distance and the band anywhere (${ends.toLocaleString('en')} at the dial's ends; ${differDry} channels differ)`);
    ok(differWet === 0, `1. and with the water alone (row 16e's look), likewise (${differWet} channels differ)`);
    ok(traceHash === BASE_TRACE, `1. and the trace those claims rest on is the one recorded from the base's lines (${traceHash}), for where git cannot answer`);
  } else {
    ok(traceHash === BASE_TRACE, `1. (git cannot hand over the base) the trace of today's lines with nothing see-through drawn and with the water alone, doubles and single floats, is the one recorded from the base's lines (${traceHash})`);
  }
}

// ---------------------------------------------------------------- 2. wholly in front, wholly behind: an order-correct reference by hand
/**
 * The order-correct pixel worked by hand, the air left out: a solid of light `S` behind everything; the see-through things' light `L`
 * (as the layer holds it) and the share `cov` of what is behind them they let through; the cloud's light `C` and what gets through it
 * `T`. Wholly in front of the cloud: the things, over the cloud, over the solid. Wholly behind it: the cloud over the things over the
 * solid.
 */
const inFront = (S: number, L: number, cov: number, C: number, T: number): number => L + cov * (C + T * S);
const behind = (S: number, L: number, cov: number, C: number, T: number): number => C + T * (L + cov * S);
/** A distance a band and more short of `meanD`, or past it (metres), as the share's alpha holds it. */
const invAt = (d: number): number => 1000 / d;
{
  const MEAN = 1500;
  const BAND = 250;
  const near = 3;
  const far = 9000;
  /** One pixel of one thing over one solid, through the composite's own lines (doubles) and the base's, and the hand reference. */
  const one = (kind: SeeKind, colour: number, alpha: number, S: number, T: number, front: boolean): { now: number; today: number; want: number } => {
    const own = [colour, colour, colour];
    const c = [S, S, S];
    const s = [0, 0, 0, 1];
    layerStackIn([{ kind, rgb: own, a: alpha, t: 1, l: [0, 0, 0] }], c, s);
    const hz = [0, 0, 0];
    hazePixelIn(c, s, 1, [0, 0, 0], true, hz);
    const C = 0.7 * (1 - T);
    const p: CompositePixel = { c: hz, s, w: [0, 0, 0], tc: T, cloud: [C, C, C], inv: invAt(front ? near : far), meanD: MEAN, band: BAND };
    const o = [0, 0, 0];
    nowD(p, o);
    const t = [0, 0, 0];
    if (baseD) baseD(p, t);
    else cloudLayIn(p.c, p.s, p.w, p.tc, p.cloud, 0, t);
    const L = s[0];
    const cov = Math.abs(s[3]);
    return { now: o[0], today: t[0], want: front ? inFront(S, L, cov, C, T) : behind(S, L, cov, C, T) };
  };
  // The cause study's cases (its table, section 4; the check's A10 reproduced them by an independent hand reference): a fall of
  // alpha 0.6 and lit colour 0.9 on rock of 0.25 or against a sky of 0.6, smoke of 85% cover, canopy glass of 25%, a bolt added at
  // 3.0, the cloud's light 0.7 times its opacity.
  const cases: [string, SeeKind, number, number, number, number, boolean, number, number][] = [
    ['a fall on its rock under a cloud letting half through', 'over', 0.9, 0.6, 0.25, 0.5, false, 0.94, 0.67],
    ['a fall on its rock under a cloud letting a tenth through', 'over', 0.9, 0.6, 0.25, 0.1, false, 1.18, 0.694],
    ['a fall on its rock under a cloud letting 2% through', 'over', 0.9, 0.6, 0.25, 0.02, false, 1.228, 0.699],
    ["a fall's lip against the sky, a cloud letting half through behind it", 'over', 0.9, 0.6, 0.6, 0.5, true, 1.01, 0.8],
    ["a fall's lip against the sky, a cloud letting 2% through behind it", 'over', 0.9, 0.6, 0.6, 0.02, true, 1.231, 0.819],
    ['smoke of 85% cover against a cloud behind it', 'over', 0.35, 0.85, 0.6, 0.02, true, 0.985, 0.402],
    ['canopy glass of 25% cover against a cloud behind it', 'over', 0.1, 0.25, 0.6, 0.02, true, 0.72, 0.548],
    ['a bolt (added, 3.0) beyond a cloud', 'add', 3, 1, 0.6, 0.02, false, 3.698, 0.758],
    ['a bolt before a cloud', 'add', 3, 1, 0.6, 0.02, true, 3.698, 3.698],
  ];
  for (const [what, kind, colour, alpha, S, T, front, today, want] of cases) {
    const r = one(kind, colour, alpha, S, T, front);
    ok(Math.abs(r.want - want) < 6e-4 && Math.abs(r.today - today) < 6e-4 && Math.abs(r.now - r.want) < 1e-12, `2. ${what}: ${f3(r.now)} as the order-correct ${f3(r.want)} (the study's ${f3(want)}; before the wave ${f3(r.today)}, the study's ${f3(today)})`);
  }
  // Random stacks of every kind that goes into the layer, all in front of the cloud or all behind it, against the hand reference, in
  // doubles and in single floats (to their rounding).
  const kinds: SeeKind[] = ['over', 'overPremultiplied', 'add', 'addPremultiplied'];
  let worstD = 0;
  let worstF = 0;
  const o = [0, 0, 0];
  for (let n = 0; n < 40_000; n++) {
    const S = [light(), light(), light()];
    const layers = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => ({ kind: kinds[Math.floor(rnd() * 4)], rgb: [light(), light(), light()], a: rnd(), t: 1, l: [0, 0, 0] }));
    const c = [...S];
    const s = [0, 0, 0, rnd() < 0.5 ? 1 : -1];
    layerStackIn(layers, c, s);
    const hz = [0, 0, 0];
    hazePixelIn(c, s, 1, [0, 0, 0], true, hz);
    const T = rnd();
    const C = [light() * (1 - T), light() * (1 - T), light() * (1 - T)];
    const band = rnd() * 2000;
    const meanD = band + 20 + rnd() * 60_000;
    const front = rnd() < 0.5;
    const d = front ? Math.max(SEE_DIST_NEAREST_M, (meanD - band) * rnd()) : meanD + band + rnd() * 100_000;
    const p: CompositePixel = { c: hz, s, w: [0, 0, 0], tc: T, cloud: C, inv: invAt(d), meanD, band };
    const cov = Math.abs(s[3]);
    for (const [run, single] of [
      [nowD, false],
      [nowF, true],
    ] as [typeof nowD, boolean][]) {
      run(p, o);
      for (let i = 0; i < 3; i++) {
        const want = front ? inFront(S[i], s[i], cov, C[i], T) : behind(S[i], s[i], cov, C[i], T);
        const e = Math.abs(o[i] - want) / Math.max(1, Math.abs(want), C[i], S[i], s[i]);
        if (single) worstF = Math.max(worstF, e);
        else worstD = Math.max(worstD, e);
      }
    }
  }
  ok(worstD < 1e-12, `2. 40,000 stacks of one to three things of every kind, all in front of the cloud or all behind it: the composite's lines are the order-correct pixel worked by hand (worst ${worstD.toExponential(1)} in doubles)`);
  ok(worstF < 2e-6, `2. and in single floats, to their rounding (worst ${worstF.toExponential(1)})`);
}

// ---------------------------------------------------------------- 3. A16: over a cloud over water, today's sum (way ii)
{
  const MEAN = 1500;
  /** A thing (over, alpha `ac`, colour `cc`) in front of a deck in front of water (alpha 0.7, colour 0.2) over its bed (0.25). */
  const scene = (ac: number, cc: number, T: number): { now: number; today: number; exact: number; noWayTwo: number } => {
    const B = 0.25;
    const aw = 0.7;
    const layers = [
      { kind: 'over' as SeeKind, rgb: [0.2, 0.2, 0.2], a: aw, t: 1, l: [0, 0, 0], world: true, d: 40 },
      { kind: 'over' as SeeKind, rgb: [cc, cc, cc], a: ac, t: 1, l: [0, 0, 0], world: false, d: 3 },
    ];
    const c = [B, B, B];
    const s = [0, 0, 0, 1];
    layerStackIn(layers, c, s);
    const w = [0, 0, 0];
    worldShareIn(layers, w);
    const hz = [0, 0, 0];
    hazePixelIn(c, s, 1, [0, 0, 0], true, hz);
    const C = 0.7 * (1 - T);
    const p: CompositePixel = { c: hz, s, w, tc: T, cloud: [C, C, C], inv: seeInvStackOf(layers), meanD: MEAN, band: 250 };
    const o = [0, 0, 0];
    nowD(p, o);
    const t = [0, 0, 0];
    if (baseD) baseD(p, t);
    else cloudLayIn(p.c, p.s, p.w, p.tc, p.cloud, 0, t);
    // By hand: the thing over the cloud over the water over its bed.
    const Lw = 0.2 * aw;
    const exact = cc * ac + (1 - ac) * (C + T * (Lw + (1 - aw) * B));
    // Cure B as first written (the cover term with the water's own cover in it): the dark cut the check found.
    const noWayTwo = t[0] - (1 - Math.abs(s[3])) * C;
    return { now: o[0], today: t[0], exact, noWayTwo };
  };
  for (const [what, ac, cc, T] of [
    ['a canopy over a deck letting half through over the sea', 0.25, 0.1, 0.5],
    ['a canopy over a deck letting 2% through over the sea', 0.25, 0.1, 0.02],
    ['a rain streak over a deck letting 2% through over a lake', 0.15, 0.5, 0.02],
  ] as [string, number, number, number][]) {
    const r = scene(ac, cc, T);
    ok(Object.is(r.now, r.today) && r.now >= r.exact && r.noWayTwo < r.exact - 0.1, `3. ${what}: today's sum to the bit, ${f3(r.now)} (the truth ${f3(r.exact)}: the thing's own cover of the cloud is left out, today's smaller error), where cure B as first written cut it to ${f3(r.noWayTwo)}`);
  }
  // Over random water and random things in front, in doubles and single floats: today's sum to the bit wherever the water is in the
  // layer and the things stand in front of the cloud (no cut), and the things' light behind a cloud dimmed (a canopy seen through a
  // deck over the sea from above it: behind the deck, its light times what gets through, as the water's).
  let differ = 0;
  let worstBehind = 0;
  let counted = 0;
  const o = [0, 0, 0];
  const t = [0, 0, 0];
  for (let n = 0; n < 20_000; n++) {
    const B = [light(), light(), light()];
    const aw = 0.2 + 0.8 * rnd();
    const layers = [{ kind: 'over' as SeeKind, rgb: [light(), light(), light()], a: aw, t: 1, l: [0, 0, 0], world: true, d: 10 + rnd() * 5000 }];
    for (let k = 0; k < 1 + Math.floor(rnd() * 2); k++) layers.push({ kind: (rnd() < 0.5 ? 'over' : 'add') as SeeKind, rgb: [light(), light(), light()], a: rnd(), t: 1, l: [0, 0, 0], world: false, d: 1 + rnd() * 200 });
    const c = [...B];
    const s = [0, 0, 0, 1];
    layerStackIn(layers, c, s);
    const w = [0, 0, 0];
    worldShareIn(layers, w);
    const hz = [0, 0, 0];
    hazePixelIn(c, s, 1, [0, 0, 0], true, hz);
    const T = rnd();
    const C = [light() * (1 - T), light() * (1 - T), light() * (1 - T)];
    // The nearest thing that stands for its pixel (one distance a pixel: every thing is split at it).
    const inv = seeInvStackOf(layers);
    if (!(inv > 0)) continue;
    const d = 1000 / inv;
    const front: CompositePixel = { c: hz, s, w, tc: T, cloud: C, inv, meanD: d + 260 + rnd() * 20_000, band: 250 };
    counted++;
    if (baseD && baseF) {
      nowD(front, o);
      baseD(front, t);
      for (let i = 0; i < 3; i++) if (!Object.is(o[i], t[i])) differ++;
      nowF(front, o);
      baseF(front, t);
      for (let i = 0; i < 3; i++) if (!Object.is(o[i], t[i])) differ++;
    }
    const back: CompositePixel = { ...front, meanD: d * 0.5 * rnd(), band: 0.1 };
    nowD(back, o);
    cloudLayIn(back.c, back.s, back.w, back.tc, back.cloud, 0, t);
    // The things' own light (the layer less the water's share) behind the cloud: today's less that light times one less what gets through.
    for (let i = 0; i < 3; i++) worstBehind = Math.max(worstBehind, Math.abs(o[i] - (t[i] - (s[i] - w[i]) * (1 - T))) / Math.max(1, t[i], s[i]));
  }
  ok(counted > 15_000, `3. (${counted} of the 20,000 pixels hold a thing that stands for its distance)`);
  if (baseSrc) ok(differ === 0, `3. water with things in front of a cloud over it: the cabin wave's sum to the bit (its lines out of git), doubles and single floats (${differ} channels differ): no cut`);
  ok(worstBehind < 1e-12, `3. and the same things behind the cloud: their own light taken down to what gets through it, the water's as row 16e took it (worst ${worstBehind.toExponential(1)})`);
}

// ---------------------------------------------------------------- 4. the band
{
  let monotone = true;
  let ends = true;
  let mid = true;
  let towardHalf = true;
  for (const ops of [SHAPE_NUM, F32]) {
    for (const band of [0, 1, 250, 2000]) {
      for (const meanD of [5, 300, 1500, 12_000, 150_000]) {
        let last = -1;
        for (let d = SEE_DIST_NEAREST_M; d < 200_000; d *= 1.01) {
          const f = seeFrontOf(ops, ops.k(1000 / d), ops.k(meanD), ops.k(band));
          if (f < last) monotone = false;
          last = f;
          if (d <= meanD - band - 1e-6 * meanD && f !== 0) ends = false;
          if (d >= meanD + band + 1e-6 * meanD && f !== 1) ends = false;
        }
        if (band > 0 && Math.abs(seeFrontOf(ops, ops.k(1000 / meanD), ops.k(meanD), ops.k(band)) - 0.5) > 1e-6) mid = false;
      }
    }
    // Wider, the split at a fixed distance off the mean moves toward a half, never past it.
    for (const off of [-900, -30, 30, 900]) {
      let lastGap = 0.5;
      for (const band of [0, 10, 100, 250, 1000, 2000]) {
        const gap = Math.abs(seeFrontOf(ops, 1000 / (1500 + off), 1500, band) - 0.5);
        if (gap > lastGap + 1e-7) towardHalf = false;
        lastGap = gap;
      }
    }
  }
  ok(monotone, '4. the split never falls as the thing stands farther off, for bands of 0, 1, 250 and 2,000 m and clouds from 5 m to 150 km off, in doubles and single floats');
  ok(ends && mid, '4. it is nought a band or more short of the cloud\'s mean distance, one a band or more past it, a half at it');
  ok(towardHalf, '4. and a wider band moves it toward a half, never past');
  // Nothing see-through, or the water alone (the share's alpha nought), reads as past every cloud: one, at every cloud the reach can
  // hold and every band of the dial.
  let past = true;
  for (const ops of [SHAPE_NUM, F32]) for (const meanD of [0, 1, 50_000, CLOUD_TUNE_RANGE.stormReach[1]]) for (const band of [0, 250, CLOUD_TUNE_RANGE.seeBand[1]]) if (seeFrontOf(ops, ops.k(0), ops.k(meanD), ops.k(band)) !== 1) past = false;
  ok(past, '4. a share\'s alpha of nought (nothing see-through, or the water alone) splits as past every cloud, to 150 km and at every band');
  // A bolt flown through a cloud a metre a frame: no pop at the band (each metre's change within the band's own slope), a pop without it.
  const sweep = (band: number): { worst: number; slope: number; monotone: boolean; out: number[] } => {
    const meanD = 1500;
    const out: number[] = [];
    const o = [0, 0, 0];
    const S = 0.6;
    const T = 0.05;
    const C = 0.7 * (1 - T);
    const L = 3;
    for (let d = meanD - 600.5; d <= meanD + 600; d += 1) {
      nowD({ c: [S + L, S + L, S + L], s: [L, L, L, 1], w: [0, 0, 0], tc: T, cloud: [C, C, C], inv: 1000 / d, meanD, band }, o);
      out.push(o[0]);
    }
    let worst = 0;
    let mono = true;
    for (let i = 1; i < out.length; i++) {
      worst = Math.max(worst, Math.abs(out[i] - out[i - 1]));
      if (out[i] > out[i - 1] + 1e-12) mono = false;
    }
    const slope = (out[0] - out[out.length - 1]) / Math.max(2 * band, 1);
    return { worst, slope, monotone: mono, out };
  };
  const smooth = sweep(250);
  const step = sweep(0);
  // A bolt of 3.0 added over a sky of 0.6, a cloud letting 5% through: 3 + 0.665 + 0.05 × 0.6 in front, 0.665 + 0.05 × 3.6 behind.
  const atFront = 3 + 0.665 + 0.05 * 0.6;
  const atBack = 0.665 + 0.05 * 3.6;
  const last = smooth.out[smooth.out.length - 1];
  ok(smooth.monotone && smooth.worst <= smooth.slope * (1 + 1e-9) && Math.abs(smooth.out[0] - atFront) < 1e-9 && Math.abs(last - atBack) < 1e-9, `4. a bolt flown into a cloud through the band dims a little each metre, never more than the band's slope (${smooth.worst.toExponential(2)} a metre at most, from ${f3(smooth.out[0])} in front to ${f3(last)} behind)`);
  ok(step.worst > 0.99 * (atFront - atBack), `4. with the band at nought it pops at the cloud's mean distance (${f3(step.worst)} in one metre): the band is what keeps it smooth`);
  // The band is held to the cloud's mean distance (the review's first finding): with the camera in a cloud or near one the soft
  // region's near end never stands behind the eye, so a thing at the camera is not split. At the nearest the share holds (5 cm) the
  // split is at most 5 cm over twice the band it took, for every band of the dial and clouds from 10 cm to 12 km off.
  let nearEye = true;
  for (const ops of [SHAPE_NUM, F32]) {
    for (const band of [0, 1, 50, 250, CLOUD_TUNE_RANGE.seeBand[1]]) {
      for (const meanD of [0.1, 1, 17, 100, 249, 250, 1999, 12_000]) {
        const held = Math.max(Math.min(band, meanD), 1e-3);
        if (seeFrontOf(ops, ops.k(1000 / SEE_DIST_NEAREST_M), ops.k(meanD), ops.k(band)) > SEE_DIST_NEAREST_M / (2 * held) + 1e-6) nearEye = false;
      }
    }
  }
  ok(nearEye, `4. the band never reaches behind the eye: a thing ${SEE_DIST_NEAREST_M * 100} cm off splits at most ${SEE_DIST_NEAREST_M * 100} cm over twice the band, whatever the band and the cloud`);
  // Inside a dense deck from the eye out (its extinction σ, a uniform cloud to a solid 400 m off, its mean distance by the march's own
  // weighing, each metre's opacity times what reaches the eye, in closed form): your own bolt (3.0 added) or a saber (1.0) a few metres
  // off. The order-correct pixel: the cloud's light, the thing's light times what its own metres let through, the solid times what all
  // let through. The split may take less of the cloud in front than the truth (the band is straight, the cloud's share in front is
  // not), never more, so the thing is never dimmed past what its own metres dim it, and it is nearer the truth than before the wave.
  let inCloud = true;
  let worstIn = 0;
  let worstBase = 0;
  const o = [0, 0, 0];
  const t = [0, 0, 0];
  for (const sigma of [0.02, 0.06, 0.1]) {
    const far = 400;
    const tc = Math.exp(-sigma * far);
    const meanD = (1 / sigma) * ((1 - (1 + sigma * far) * tc) / (1 - tc));
    const C = 0.7 * (1 - tc);
    const S = 0.6;
    for (const L of [3, 1]) {
      for (const d of [0.5, 1, 2, 5]) {
        const p: CompositePixel = { c: [S + L, S + L, S + L], s: [L, L, L, 1], w: [0, 0, 0], tc, cloud: [C, C, C], inv: 1000 / d, meanD, band: CLOUD_TUNE.seeBand };
        nowD(p, o);
        if (baseD) baseD(p, t);
        else cloudLayIn(p.c, p.s, p.w, p.tc, p.cloud, 0, t);
        const want = C + L * Math.exp(-sigma * d) + S * tc;
        worstIn = Math.max(worstIn, Math.abs(o[0] - want));
        worstBase = Math.max(worstBase, Math.abs(t[0] - want));
        if (!(o[0] >= want - 1e-12 && Math.abs(o[0] - want) < Math.abs(t[0] - want))) inCloud = false;
      }
    }
  }
  ok(inCloud, `4. in a dense cloud from the eye out (σ 0.02 to 0.1 a metre), a bolt or a saber 0.5 to 5 m off is never dimmed past what its own metres dim it, and is nearer the truth than before the wave (worst ${f3(worstIn)} off, before the wave ${f3(worstBase)})`);
}

// ---------------------------------------------------------------- 5. what a draw writes for its distance: the share node's own lines
{
  const seeSrc = text('src/sky/air/airSee.ts');
  const T = tslMakers(false);
  const seeInvAt = seeInvRunner(seeSrc, T);
  const worldBody = tslMethodBody(seeSrc, 'SeeWorldNode', 'setup');
  const stats = { built: { solid: 0, over: 0, overPremultiplied: 0, add: 0, addPremultiplied: 0, keep: 0 }, world: 0 };
  /** The share node's output for a material `m` whose draw hands it `out` [r, g, b, a], standing `d` metres straight ahead. */
  const shareOut = (m: THREE.Material, out: number[], d: number): number[] => {
    const r = tslRun(worldBody, { builder: { material: m }, layerKindOf, intoLayer, isSeeWorld, timesAlpha, covers, vec3: T.vec3, vec4: T.vec4, output: T.vec4(out[0], out[1], out[2], out[3]), seeInvNode: seeInvAt(d), SEE_STATS: stats });
    if (!(r instanceof TslV) || r.n.length !== 4) throw new Error("SeeWorldNode's setup answers no vec4");
    return r.n;
  };
  const mat = (k: SeeKind, world = false): THREE.Material => {
    const m = new THREE.MeshBasicMaterial({ transparent: true, blending: k === 'add' || k === 'addPremultiplied' ? THREE.AdditiveBlending : THREE.NormalBlending, premultipliedAlpha: k === 'overPremultiplied' || k === 'addPremultiplied' });
    return world ? markSeeWorld(m) : m;
  };
  const kinds: SeeKind[] = ['over', 'overPremultiplied', 'add', 'addPremultiplied'];
  ok(kinds.every((k) => layerKindOf(mat(k)) === k), "5. a material of each kind three keys a draw on reads as that kind");
  // The node's lines against the pure rule, random draws at random distances: to the bit.
  let differ = 0;
  for (let n = 0; n < 20_000; n++) {
    const k = kinds[Math.floor(rnd() * 4)];
    const out = [rnd() < 0.2 ? 0 : light(), rnd() < 0.2 ? 0 : light(), rnd() < 0.2 ? 0 : light(), rnd() < 0.1 ? rnd() * 0.02 : rnd()];
    const d = rnd() < 0.05 ? rnd() * 0.1 : rnd() * 60_000;
    const got = shareOut(mat(k), out, d);
    const want = seeInvOf(k, out[0], out[1], out[2], out[3], d);
    if (!Object.is(got[3], want) || got[0] !== (covers(k) ? out[3] : 0) || got[0] !== got[1] || got[1] !== got[2]) differ++;
  }
  ok(differ === 0, '5. 20,000 draws of every kind: the share node writes its 1/d in kilometres by the rule (`seeInvOf`), and what it lets through (its alpha where it covers, else nought) for its colour\'s blend, to the bit');
  // A sprite's black corners and a glow's faint rim stand for nothing; its core for its distance.
  const d = 20;
  const corner = shareOut(mat('add'), [0, 0, 0, 1], d)[3];
  const cornerPre = shareOut(mat('addPremultiplied'), [0, 0, 0, 0.8], d)[3];
  const rim = shareOut(mat('add'), [0.5, 0.2, 0.1, 0.009], d)[3];
  const core = shareOut(mat('add'), [3, 2, 1, 0.9], d)[3];
  const faintSmoke = shareOut(mat('over'), [0.4, 0.4, 0.4, 0.008], d)[3];
  const smoke = shareOut(mat('over'), [0.4, 0.4, 0.4, 0.5], d)[3];
  ok(corner === 0 && cornerPre === 0 && rim === 0 && faintSmoke === 0, `5. an added sprite's black corners (straight and premultiplied), a glow's rim adding under a hundredth and smoke covering under a hundredth write no distance (${corner}, ${cornerPre}, ${rim}, ${faintSmoke})`);
  ok(core === 1000 / d && smoke === 1000 / d, `5. a glow's core and smoke that covers write their 1/d in kilometres (${core} at ${d} m)`);
  ok(shareOut(mat('add'), [3, 3, 3, 1], 0.001)[3] === 1000 / SEE_DIST_NEAREST_M && 1000 / SEE_DIST_NEAREST_M < 65504, `5. a thing nearer than ${SEE_DIST_NEAREST_M * 100} cm writes it as at ${SEE_DIST_NEAREST_M * 100} cm, inside a half float`);
  // In the share, through its blends (`seeRun.ts`' `gpuBlend`): a far fall, then a nearer glow sprite whose black corner covers the
  // fall's pixel: the fall's distance stays (the max keeps it; the corner writes nought); the sprite's core takes the pixel. The water
  // leaves the alpha.
  const blend = gpuBlend;
  const fallD = 3000;
  let px = blend(SEE_WORLD_BLENDS.solid, shareOut(new THREE.MeshBasicMaterial(), [0.25, 0.25, 0.25, 1], 3100), [0, 0, 0, 0]);
  px = blend(SEE_WORLD_OWN_BLENDS.over, shareOut(mat('over', true), [0.2, 0.2, 0.2, 0.7], 2900), px);
  const afterWater = px[3];
  px = blend(SEE_WORLD_BLENDS.over, shareOut(mat('over'), [0.9, 0.9, 0.9, 0.6], fallD), px);
  const afterFall = px[3];
  const cornerPx = blend(SEE_WORLD_BLENDS.add, shareOut(mat('add'), [0, 0, 0, 1], 20), px);
  const corePx = blend(SEE_WORLD_BLENDS.add, shareOut(mat('add'), [3, 2, 1, 1], 20), px);
  ok(afterWater === 0 && afterFall === 1000 / fallD && cornerPx[3] === 1000 / fallD && corePx[3] === 1000 / 20, `5. in the share: the water leaves its alpha nought (past every cloud), a fall 3 km off writes its own, a nearer sprite's black corner over it keeps the fall's (${cornerPx[3].toFixed(4)}), its core takes the pixel (${corePx[3]})`);
  ok(Math.abs(px[0] - 0.2 * 0.7 * 0.4) < 1e-12 && cornerPx[0] === px[0] && corePx[0] === px[0], "5. and its light stays the water's, times what the fall lets through, as row 16e kept it");
}

// ---------------------------------------------------------------- 6. the dial and the wiring
{
  ok(CLOUD_TUNE.seeBand === 250 && CLOUD_TUNE_RANGE.seeBand[0] === 0 && CLOUD_TUNE_RANGE.seeBand[1] === 2000, '6. "See-through band" starts at 250 m (his answer), from nought to 2,000');
  const said = tuneMarch({ seeBand: 5000 });
  const held = CLOUD_TUNE.seeBand;
  tuneMarch({ seeBand: 250 });
  ok(held === 2000 && said.length === 1, `6. the console's setter holds it to its range (${said.join('; ')})`);
  const march = marchDialGroups()[0];
  const keys = march.dials.map((x) => x.key);
  const at = keys.indexOf('tune.march.seeBand');
  const dial = march.dials[at] as Any;
  ok(march.title === 'The march' && at > 0 && keys[at - 1] === 'tune.march.fadeBase' && keys[at - 2] === 'tune.march.fadeElev' && dial.label === 'See-through band' && dial.unit === 'm' && dial.min === 0 && dial.max === 2000, '6. its slider stands in the clouds\' march group right after the composite\'s far fade dials, in metres');
  dial.set(120);
  const moved = CLOUD_TUNE.seeBand;
  dial.set(250);
  ok(moved === 120 && CLOUD_TUNE.seeBand === 250 && dial.get() === 250, "6. and moves the dial through the helper's own setter, so a slider moved copies out as the line that keeps it");
  const comp = compositeText(todaySrc);
  ok((comp.match(/world\.load\(/g) ?? []).length === 1 && comp.includes("const seeInv = float(wl.w).toVar('swgCloudCSeeInv');") && comp.includes('seeFrontOf(SHAPE_NODE, seeInv, meanD, CT.z)'), "6. the composite reads the share once, its alpha beside its light, and splits at it with the band in ct.z");
  ok(todaySrc.includes('R.ct.z = TT2.seeBand * sc;'), "6. the pass writes the band into ct.z each frame, times the clouds' scale (run by `cloudReuse.test.ts`)");
  const motion = text('src/core/gpu/motion.ts');
  ok(motion.includes('node.setClearColor(SEE_WORLD_NAME, 0x000000, 0);') && motion.includes('seeWorldBlendOf(PIPELINE_NOW.see, PIPELINE_NOW.world)'), "6. the share is cleared to nought and blended by its kind and the world's mark");
  const readme = text('README.md');
  ok(readme.includes('`clouds({ tune: { march: { seeBand: 250 } } })`') && readme.includes('See-through band'), '6. the README names the dial and its line');
}

// ---------------------------------------------------------------- 7. under water (small fixes 2, item 4)
// The march drew nothing with the camera below the surface, so the sky seen up through the water carried no cloud and the bed lost the
// clouds' shadow. It draws there now; the water writes no depth, so a ray up through the surface marches the sky, and the composite
// (CT.w, the camera submerged) takes the water's sheet as a see-through thing in front of every cloud: the cloud seen through the
// sheet as the sky is. Above water the composite is small fixes 2's base's (wave 7's commit) to the bit, its lines out of git, or a
// trace hash recorded from them where git cannot answer.
{
  /** Small fixes 2's base, wave 7's commit. */
  const W7 = '00066bc88abf93b9839071f1d929e5454be176fa';
  /** The hash of the base's lines' trace over this section's dry pixels (doubles and single floats), recorded from them out of git. */
  const W7_TRACE = '7de19c00decb';
  let w7Src: string | null = null;
  try {
    w7Src = execFileSync('git', ['show', `${W7}:src/sky/clouds/cloudMarch.ts`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n');
  } catch {
    w7Src = null;
  }
  const comp = compositeText(todaySrc);
  ok(comp.includes("const sunk = CT.w.mul(select(wv.x.add(wv.y).add(wv.z).greaterThan(0), float(1), float(0))).toVar('swgCloudCSunk');") && comp.includes('wv.assign(select(sunk.greaterThan(0.5), vec3(0), wv));') && comp.includes('front.assign(select(sunk.greaterThan(0.5), float(0), front));') && (w7Src === null || !compositeText(w7Src).includes('const sunk = ')), `7. the composite holds the under-water lines (the base's${w7Src ? ', out of git,' : ''} none)`);
  const kinds: SeeKind[] = ['over', 'overPremultiplied', 'add', 'addPremultiplied'];
  /** A random pixel: a solid, then the water (or not) and up to two things after it, through the layer's own blends, no air. */
  const pixel = (water: boolean, things: number, under: number): { p: CompositePixel; S: number[]; s: number[]; C: number[]; T: number } => {
    const S = [light(), light(), light()];
    const layers: { kind: SeeKind; rgb: number[]; a: number; t: number; l: number[]; world?: boolean; d: number }[] = [];
    if (water) layers.push({ kind: 'over', rgb: [light() + 1e-3, light() + 1e-3, light() + 1e-3], a: rnd(), t: 1, l: [0, 0, 0], world: true, d: 2 + rnd() * 400 });
    for (let k = 0; k < things; k++) layers.push({ kind: kinds[Math.floor(rnd() * 4)], rgb: [light(), light(), light()], a: rnd(), t: 1, l: [0, 0, 0], d: SEE_DIST_NEAREST_M + rnd() * 300 });
    const c = [...S];
    const s = [0, 0, 0, rnd() < 0.5 ? 1 : -1];
    layerStackIn(layers, c, s);
    const w = [0, 0, 0];
    worldShareIn(layers, w);
    const hz = [0, 0, 0];
    hazePixelIn(c, s, 1, [0, 0, 0], rnd() < 0.5, hz);
    const T = rnd();
    const C = [rnd() < 0.2 ? 0 : light() * (1 - T), light() * (1 - T), light() * (1 - T)];
    const band = rnd() < 0.2 ? 0 : rnd() * CLOUD_TUNE_RANGE.seeBand[1];
    const meanD = rnd() * 150_000;
    return { p: { c: hz, s, w, tc: T, cloud: C, inv: seeInvStackOf(layers), meanD, band, under }, S, s, C, T };
  };
  // Above water: every kind of pixel (nothing see-through, the water alone, things alone, things over the water) with the lane nought
  // and with it left out, through today's lines and the base's, in doubles and in single floats.
  {
    const w7D = w7Src ? compositeOf(w7Src, false) : null;
    const w7F = w7Src ? compositeOf(w7Src, true) : null;
    const N = 120_000;
    const trace = new Float64Array(N * 6);
    const a = [0, 0, 0];
    const b = [0, 0, 0];
    let differ = 0;
    let differLeft = 0;
    for (let n = 0; n < N; n++) {
      const kind = n % 4;
      const { p } = pixel(kind === 1 || kind === 3, kind >= 2 ? 1 + Math.floor(rnd() * 2) : 0, 0);
      const left: CompositePixel = { ...p };
      delete left.under;
      nowD(p, a);
      nowD(left, b);
      for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differLeft++;
      for (let i = 0; i < 3; i++) trace[n * 6 + i] = a[i];
      if (w7D) {
        w7D(p, b);
        for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differ++;
      }
      nowF(p, a);
      for (let i = 0; i < 3; i++) trace[n * 6 + 3 + i] = a[i];
      if (w7F) {
        w7F(p, b);
        for (let i = 0; i < 3; i++) if (!Object.is(a[i], b[i])) differ++;
      }
    }
    const traceHash = createHash('sha1').update(new Uint8Array(trace.buffer)).digest('hex').slice(0, 12);
    console.log(`     (section 7's above-water trace: ${traceHash})`);
    ok(differLeft === 0, `7. above water the lane at nought is the lane left out, to the bit (${differLeft} channels differ)`);
    if (w7Src) {
      ok(differ === 0, `7. above water, ${N.toLocaleString('en')} pixels of every kind (nothing see-through, the water alone, things alone, things over the water) are the base's sum (wave 7's lines out of git) to the bit in doubles and in single floats (${differ} channels differ)`);
      ok(traceHash === W7_TRACE, `7. and the trace those claims rest on is the one recorded from the base's lines (${traceHash}), for where git cannot answer`);
    } else {
      ok(traceHash === W7_TRACE, `7. (git cannot hand over the base) the trace of today's lines above water, doubles and single floats, is the one recorded from the base's lines (${traceHash})`);
    }
  }
  // Under water: the composite's lines are `cloudLayIn`'s with `under` to the bit; with the water in the layer that is the order-correct
  // pixel worked by hand with every see-through thing in front of the cloud (`inFront`): the cloud seen through the water's sheet as the
  // sky is, the sheet's own light whole; with no water in the layer (the bed, a thing alone) it is the sum above water.
  {
    const a = [0, 0, 0];
    const r = [0, 0, 0];
    const dry = [0, 0, 0];
    let differRef = 0;
    let differDry = 0;
    let worstD = 0;
    let worstF = 0;
    let wet = 0;
    for (let n = 0; n < 60_000; n++) {
      const water = n % 3 !== 2;
      const { p, S, s, C, T } = pixel(water, Math.floor(rnd() * 3), 1);
      nowD(p, a);
      cloudLayIn(p.c, p.s, p.w, p.tc, p.cloud, seeFrontOf(SHAPE_NUM, p.inv, p.meanD, p.band), r, true);
      for (let i = 0; i < 3; i++) if (!Object.is(a[i], r[i])) differRef++;
      if (p.w[0] + p.w[1] + p.w[2] > 0) {
        wet++;
        const cov = Math.abs(s[3]);
        for (const [run, single] of [
          [nowD, false],
          [nowF, true],
        ] as [typeof nowD, boolean][]) {
          run(p, a);
          for (let i = 0; i < 3; i++) {
            const want = inFront(S[i], s[i], cov, C[i], T);
            const e = Math.abs(a[i] - want) / Math.max(1, Math.abs(want), C[i], S[i], s[i]);
            if (single) worstF = Math.max(worstF, e);
            else worstD = Math.max(worstD, e);
          }
        }
      } else {
        nowD({ ...p, under: 0 }, dry);
        for (let i = 0; i < 3; i++) if (!Object.is(a[i], dry[i])) differDry++;
      }
    }
    ok(differRef === 0, `7. under water the composite's own lines, run in doubles, are \`cloudLayIn\`'s with \`under\` to the bit (${differRef} channels differ)`);
    ok(worstD < 1e-12 && wet > 30_000, `7. with the water in the layer (${wet.toLocaleString('en')} pixels, up to two things over it) the cloud is seen through the water's sheet and everything in front of it, the order-correct pixel worked by hand (worst ${worstD.toExponential(1)} in doubles)`);
    ok(worstF < 2e-6, `7. and in single floats, to their rounding (worst ${worstF.toExponential(1)})`);
    ok(differDry === 0, `7. with no water in the layer (the bed, a thing alone) the sum under water is the sum above it, to the bit (${differDry} channels differ)`);
    // A case by hand: a sky of 0.6 behind a deck letting 2% through, its light 0.686, seen up through a sheet of 0.75 cover whose own
    // light is 0.05. Through the sheet: 0.05 + 0.25 (0.686 + 0.02 · 0.6) = 0.2245. Laid as above water (the water under every cloud) the
    // cloud would stand over the sheet whole: 0.05 · 0.02 + 0.686 + 0.15 · 0.02 = 0.69.
    const sky = 0.6;
    const cov = 0.25;
    const Lw = 0.05;
    const T = 0.02;
    const C = 0.686;
    const one: CompositePixel = { c: [sky * cov + Lw, sky * cov + Lw, sky * cov + Lw], s: [Lw, Lw, Lw, cov], w: [Lw, Lw, Lw], tc: T, cloud: [C, C, C], inv: 0, meanD: 3000, band: 250, under: 1 };
    nowD(one, a);
    nowD({ ...one, under: 0 }, r);
    ok(Math.abs(a[0] - 0.2245) < 1e-12 && Math.abs(r[0] - 0.69) < 1e-12, `7. a deck seen up through a sheet of 75% cover: ${f3(a[0])} through the sheet (laid as above water it would read ${f3(r[0])}, over the sheet)`);
  }
  // The lane and the rule.
  ok(todaySrc.includes('R.ct.w = ctx.cameraSubmerged ? 1 : 0;'), "7. the pass writes the camera's being under the surface into ct.w each frame (the strict answer, never the safe one with its margin)");
  const tune = text('src/sky/clouds/cloudTune.ts');
  ok(tune.includes('export function cloudsWouldDraw(space: boolean, airOn: boolean): boolean {\n  return cloudsMarching() && airOn && !space;\n}') && !tune.includes('the clouds are not marched under water'), '7. the draw rule asks only space and the air: under water the march draws');
}

console.log(`cloudSee: ${checks} checks passed`);
