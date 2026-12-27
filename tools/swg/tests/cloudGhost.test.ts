// The ghost wave (21 December; his "fill from the visible cloud around it where history has nothing", and of the two small fixes "sound
// good to me to try"; the brief `pass3-design\clouds-rebuild\GHOSTFIX.md`, the cause study `ghost-study.md` and its check
// `ghost-check.md`). The clouds' resolve read each pixel's history by a sixteen-tap cubic and tested only the nearest texel's ray end,
// so at a silhouette the taps took the other surface's history (a moving thing's edge took the cloud behind it, a still body with the
// cloud sliding past left a darkened wake), and a pixel uncovered against far cloud took some 80 frames to come back under the far
// rule. Built, each behind a switch that starts on: "History keeps to its surface" (`ownSurface`: each tap counts only on this pixel's
// surface, a pixel whose taps were cut reads the bilinear two by two of its own surface's) and "Uncovered sky takes its next ray"
// (`nextRay`: a young pixel's next own ray counts as a near pixel's, the mark the sign of the history's mean distance, read by its
// size by the resolve, the composite and the motion). Everything here runs the game's own lines: the resolve's tail and
// `traceTapsOf` out of `cloudResolve.ts` (`resolveRun.ts`), the rules as they stand; the lines before the wave out of git at the
// moon wave's commit, or a trace hash recorded from them where git cannot answer.
//   1. the history keeping to its surface on synthetic depth edges (a trunk, a canopy's holes, a moving hull) against a brute-force
//      reference: where no tap is cut the cubic to the bit; where one is, nothing of the other surface's history reaches the pixel (its
//      light changed wildly, the answer the same to the bit), the fallback is the bilinear of its own surface's four, no light rings past
//      them at a sun-lit rim, and the error against the cloud really there falls; a refused pixel is the same rule as before;
//   2. uncovered sky taking its next ray: who is young (a copy only where the scene under the pixel moved), the mark carried in the
//      sign and cleared at the pixel's own ray, its share;
//   3. the mean distance read by its size by all three programs (the composite's and the motion's taps run, a text gate naming them),
//      the history's distances held to a nearest read, the scene's motion read only under a copy;
//   4. both switches off: the moon wave's resolve to the bit, in doubles and in single floats rounded as the card rounds;
//   5. frame by frame, by the resolve's own lines: the wake behind a still trunk with the cloud sliding past, the band behind a bar
//      moving across far cloud, and a still trunk at rest under the edge smoothing's jitter;
//   6. the switches, their lane, their place in the menu and the README;
//   7. the ghost dots' "Sky through gaps looks further for its rays" (`gapRays`, the study `ghostdots-study.md`): the ring of twelve
//      rays, its weight, who reads it (none of the four near and the pixel seeing past what they met), and its lines in the graph.
//
// Run: node tools/swg/tests/cloudGhost.test.ts
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DataUtils } from 'three';
import { CLOUD_TUNE, CLOUD_TUNE_RANGE, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { CUT_YOUNG_LEAST, GAP_RING, MOVED_LEAST, NEAR_LEAST, YOUNG_LEAST_K, fetchSwitchesOf, lagrangeWeightsWith, movedOf, newReuseUniforms, ringWeightOf, seesPastOf, writeReuseDials, youngKeptOf, youngOf } from '../../../src/sky/clouds/cloudResolve.ts';
import { JITTER_OFFSETS } from '../../../src/core/gpu/taa/taaJitter.ts';
import { JUMP_NUM } from '../../../src/sky/clouds/cloudJump.ts';
import { SHAPE_NUM } from '../../../src/sky/clouds/cloudShape.ts';
import { marchDialGroups } from '../../../src/sky/clouds/cloudDials.ts';
import { KITS, RESOLVE_TEXT, gameText, newPic, picGet, picSet, tailRunner, tapsRunner, type Pic, type TailIn, type TailOut } from './resolveRun.ts';

let checks = 0;
function ok(cond: unknown, msg: string): void {
  if (!cond) {
    console.error(`FAIL ${msg}`);
    process.exit(1);
  }
  checks++;
  console.log(`ok   ${msg}`);
}
const f3 = (x: number): string => x.toFixed(3);
const same = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** The moon wave's commit, the wave's base: the resolve as it stood before the ghost wave. */
const BASE = 'bb1a2bac6ec3c82d29da879e3b3f44c483f53b67';
/**
 * The hash of the base's lines' answers over section 4's pixels (doubles and single floats), recorded from them out of git at `BASE`:
 * where git cannot hand the base over (a release, a shallow clone), today's lines with both switches off are held to it instead.
 * (Recorded again from the same lines when the stand-in's nearest sample came to round its product as the card does: it had worked it in
 * doubles, and one single-float pixel of the 3000, its place on the very edge between two texels, read the other one.)
 */
const BASE_TRACE = '2e15124e5002';
let baseText: string | null = null;
try {
  baseText = execFileSync('git', ['show', `${BASE}:src/sky/clouds/cloudResolve.ts`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n');
} catch {
  baseText = null;
}
const nowRun = KITS.map((k) => tailRunner(RESOLVE_TEXT, k));
const baseRun = baseText ? KITS.map((k) => tailRunner(baseText!, k)) : null;
ok(RESOLVE_TEXT.includes('fetchSwitchesOf(o, R.rf.w)') && (baseText === null || !baseText.includes('fetchSwitchesOf')), `the resolve's tail is the ghost wave's today${baseText ? ", the moon wave's before it (out of git)" : ' (git cannot hand the base over: its recorded trace stands in)'}`);
if (baseText) {
  // The rules the base's tail calls are run from today's file: they must be the base's, word for word.
  const fnText = (t: string, name: string): string => {
    const a = t.indexOf(`export function ${name}`);
    return t.slice(a, t.indexOf('\n}\n', a));
  };
  const rules = ['lagrangeWeightsWith', 'windShareOf', 'freshShareOf', 'farFreshOf', 'staleShareOf', 'nearFogShareOf'];
  ok(rules.every((r) => fnText(RESOLVE_TEXT, r) === fnText(baseText!, r) && fnText(RESOLVE_TEXT, r).length > 40), `the rules the base's lines call are today's to the word (${rules.join(', ')})`);
}

// ---------------------------------------------------------------- the frame's lanes
const U = newReuseUniforms();
writeReuseDials(U);
const FAR_K = U.rd2.w;
const REACH_K = CLOUD_TUNE.reach * 0.001;
const JOIN_K = CLOUD_TUNE.evenReach * 0.001;
/** A far cloud's mean distance, kilometres: past the far rule's join (`evenReach`, his dial; its quarter read whole there), short of
 * the reach. */
const SKY_MEAN = Math.max(20, Math.ceil(JOIN_K * 1.25));
/** A near cloud's: within half the join, where the far rule's ease begins (`farFreshOf`), so it takes its ray as any near pixel. */
const NEAR_K = Math.min(3, JOIN_K * 0.25);
const v4 = (v: { x: number; y: number; z: number; w: number }): number[] => [v.x, v.y, v.z, v.w];
/** The lanes as the frame writes them (no turn, the scale 1, the join the even reach), the switches' lane `lane`; `calm0` takes an
 * unmarched pixel's lean to nought, calm and in wind, so a held pixel's light is its history's fetch itself. */
const lanes = (lane: number, calm0: boolean): Pick<TailIn, 'ru' | 'dc' | 'rd0' | 'rd1' | 'rd2' | 'rf'> => ({
  ru: [1, 0, 0, 0],
  dc: [0, 0, 0, 0],
  rd0: calm0 ? [U.rd0.x, 0, 0, U.rd0.w] : v4(U.rd0),
  rd1: v4(U.rd1),
  rd2: [0, U.rd2.y, 1, FAR_K],
  rf: [U.rf.x, JOIN_K, U.rf.z, lane],
});
ok(U.rf.w === 7 && FAR_K < REACH_K && SKY_MEAN >= JOIN_K && SKY_MEAN < FAR_K && NEAR_K <= JOIN_K / 2, `the lane holds the three switches on at the start (rf.w ${U.rf.w}: the ghost wave's two and the ghost dots' gapRays); the sky's ray ends at the reach (${REACH_K} km), the far rule from ${JOIN_K} km: a far cloud at ${SKY_MEAN} km, a near one at ${NEAR_K} km`);

// ---------------------------------------------------------------- the scenes: a trunk, a canopy's holes, a hull
const W = 20;
const H = 20;
type Surf = (x: number, y: number) => number;
/** Nought is the sky (its ray at the reach); else the solid's distance, kilometres. */
const trunk: Surf = (x) => (x >= 8 && x <= 10 ? 0.03 : 0);
const canopy: Surf = (x, y) => {
  if (x < 3 || x > 16 || y < 3 || y > 16) return 0;
  const hole = (x === 7 && y === 7) || (x >= 11 && x <= 12 && y >= 6 && y <= 7) || (x === 6 && y >= 11 && y <= 13) || (x === 12 && y === 12);
  return hole ? 0 : 0.02;
};
const hullAt = (cx: number, cy: number): Surf => (x, y) => (((x - cx) / 4.3) ** 2 + ((y - cy) / 3.1) ** 2 <= 1 ? 0.08 : 0);
/** The cloud really there (texel coordinates, a texel's middle at whole numbers): smooth, so its own bilinear is near it. */
const fieldA = (u: number, v: number): number[] => [1 + 0.4 * Math.sin(0.37 * u + 0.5) * Math.cos(0.29 * v), 1.2 + 0.3 * Math.cos(0.31 * u - 0.2 * v), 0.9 + 0.35 * Math.sin(0.23 * u + 0.41 * v), 0.55 + 0.25 * Math.sin(0.19 * u - 0.33 * v)];
/** A sun-lit rim: the sky's texels beside a solid eight times as bright as the rest. */
const rimOf = (S: Surf): ((u: number, v: number) => number[]) => (u, v) => {
  let d = 99;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (S(x, y) > 0) d = Math.min(d, Math.hypot(x - u, y - v));
  const b = 1 + 7 * Math.exp(-((d - 1) ** 2) / 0.5);
  return [b, b * 0.9, b * 0.8, 0.2];
};
/** The history pictures of a scene: the sky's texels the field's light and the far cloud's distances, a solid's an empty ray at it. */
const picsOf = (S: Surf, F: (u: number, v: number) => number[]): { hl: Pic; hd: Pic } => {
  const hl = newPic(W, H);
  const hd = newPic(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = S(x, y);
      picSet(hl, x, y, s > 0 ? [0, 0, 0, 1] : F(x, y));
      picSet(hd, x, y, s > 0 ? [s, s, 0, 0] : [SKY_MEAN, REACH_K, 0, 0]);
    }
  return { hl, hd };
};
/** The same light with every texel of the other surface than `pixelSolid`'s made wild. */
const wildOf = (hl: Pic, S: Surf, pixelSolid: boolean): Pic => {
  const p = newPic(W, H);
  p.d.set(hl.d);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (S(x, y) > 0 !== pixelSolid) picSet(p, x, y, [1000, -50, 7, 0.123]);
  return p;
};

// ---------------------------------------------------------------- the brute force: the taps, the surfaces, the fallback
const endTolOf = (re: number): number => re * U.rd1.x + U.rd1.y;
const sameSurface = (re: number, y: number): boolean => (re >= FAR_K && y >= FAR_K) || Math.abs(y - re) < endTolOf(re);
const clampI = (i: number, n: number): number => Math.min(Math.max(i, 0), n - 1);
interface Brute {
  ok: boolean;
  cutW: number;
  /** The bilinear of the four round the place, its own surface's alone, made whole again; and the four's lights kept. */
  bil: number[];
  kept: number[][];
  /** The share of the four's weight on another surface's. */
  copy: number;
}
function bruteOf(hl: Pic, hd: Pic, hp: [number, number], re: number): Brute {
  const nx = clampI(Math.floor(hp[0] + 0.5), W);
  const ny = clampI(Math.floor(hp[1] + 0.5), H);
  const okN = sameSurface(re, picGet(hd, nx, ny)[1]);
  const i0 = Math.floor(hp[0]);
  const j0 = Math.floor(hp[1]);
  const fx = hp[0] - i0;
  const fy = hp[1] - j0;
  const wx = lagrangeWeightsWith(SHAPE_NUM, fx);
  const wy = lagrangeWeightsWith(SHAPE_NUM, fy);
  let cutW = 0;
  const bil = [0, 0, 0, 0];
  let bw = 0;
  let copy = 0;
  const kept: number[][] = [];
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const x = clampI(i0 + i - 1, W);
      const y = clampI(j0 + j - 1, H);
      const s = sameSurface(re, picGet(hd, x, y)[1]);
      if (!s) cutW += Math.abs(wx[i] * wy[j]);
      if (i >= 1 && i <= 2 && j >= 1 && j <= 2) {
        const b = (i === 1 ? 1 - fx : fx) * (j === 1 ? 1 - fy : fy);
        if (s) {
          const l = picGet(hl, x, y);
          for (let c = 0; c < 4; c++) bil[c] += l[c] * b;
          bw += b;
          kept.push(l);
        } else copy += b;
      }
    }
  return { ok: okN, cutW, bil: bil.map((v) => v / Math.max(bw, 1e-6)), kept, copy };
}

// ---------------------------------------------------------------- the cases
interface Case {
  scene: string;
  S: Surf;
  hl: Pic;
  hd: Pic;
  hlRim: Pic;
  wild: Pic;
  /** The pixel's own texel, and the history's place (texel coordinates). */
  p: [number, number];
  hp: [number, number];
  re: number;
  solid: boolean;
}
const tailIn = (c: Case, lane: number, calm0: boolean, over: Partial<TailIn> = {}): TailIn => ({
  place: [(c.hp[0] + 0.5) / W, (c.hp[1] + 0.5) / H],
  re: c.re,
  C: [0.7, 0.8, 0.9, 0.5],
  CB: c.solid ? [c.re, c.re, 0, 0] : [SKY_MEAN, SKY_MEAN, 0, 0],
  nearFog: 0,
  fresh: false,
  front: true,
  ...lanes(lane, calm0),
  ...over,
});
const SLIDES: [number, number][] = [
  [0.25, 0],
  [0.5, 0.1],
  [-0.37, 0.21],
  [0.8, -0.6],
  [0.06, 0.03],
];
const nearEdge = (S: Surf, x: number, y: number): boolean => {
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if ((S(clampI(x + i, W), clampI(y + j, H)) > 0) !== (S(x, y) > 0)) return true;
  return false;
};
const cases: Case[] = [];
for (const [scene, S] of [
  ['trunk', trunk],
  ['canopy', canopy],
] as [string, Surf][]) {
  const { hl, hd } = picsOf(S, fieldA);
  const hlRim = picsOf(S, rimOf(S)).hl;
  const wildSky = wildOf(hl, S, false);
  const wildSolid = wildOf(hl, S, true);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!nearEdge(S, x, y)) continue;
      const solid = S(x, y) > 0;
      // A still solid reads its history where it stands; the sky's cloud slides past it (a turn, a slow orbit, the wind).
      const moves: [number, number][] = solid ? [[0, 0], [1e-4, -2e-4]] : SLIDES;
      for (const [vx, vy] of moves) cases.push({ scene, S, hl, hd, hlRim, wild: solid ? wildSolid : wildSky, p: [x, y], hp: [x - vx, y - vy], re: solid ? S(x, y) : REACH_K, solid });
    }
}
for (const [dx, dy] of [
  [0.6, 0.2],
  [1.3, -0.4],
  [0.25, 0.25],
  [2.4, 0.7],
] as [number, number][]) {
  // A hull moved by (dx, dy) since last frame: the history holds it where it stood; a pixel on it now follows its motion, the sky's
  // cloud slides a little.
  const was = hullAt(9.6, 10.3);
  const now = hullAt(9.6 + dx, 10.3 + dy);
  const { hl, hd } = picsOf(was, fieldA);
  const hlRim = picsOf(was, rimOf(was)).hl;
  const wildSky = wildOf(hl, was, false);
  const wildSolid = wildOf(hl, was, true);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!nearEdge(now, x, y) && !nearEdge(was, x, y)) continue;
      const solid = now(x, y) > 0;
      cases.push({ scene: 'hull', S: was, hl, hd, hlRim, wild: solid ? wildSolid : wildSky, p: [x, y], hp: solid ? [x - dx, y - dy] : [x - 0.1, y - 0.05], re: solid ? now(x, y) : REACH_K, solid });
    }
}
// (Only places on the picture, inside its edge texels' middles: off it the history is not used, which section 4 holds.)
for (let n = cases.length - 1; n >= 0; n--) if (!(cases[n].hp[0] >= 0 && cases[n].hp[0] <= W - 1 && cases[n].hp[1] >= 0 && cases[n].hp[1] <= H - 1)) cases.splice(n, 1);
const brutes = cases.map((c) => bruteOf(c.hl, c.hd, c.hp, c.re));
const kinds = { clean: 0, cut: 0, refused: 0 };
brutes.forEach((b) => (b.ok ? (b.cutW > 0 ? kinds.cut++ : kinds.clean++) : kinds.refused++));
ok(cases.length > 2000 && kinds.cut > 500 && kinds.clean > 300 && kinds.refused > 50, `the cases: ${cases.length} pixels near a trunk's, a canopy's holes' and a moving hull's edges (${kinds.clean} whose taps all keep to their surface, ${kinds.cut} with a tap cut, ${kinds.refused} refused)`);

// ---------------------------------------------------------------- 1. the history keeping to its surface
{
  const L = 1;
  let cleanApart = 0;
  let refusedApart = 0;
  let leaks = 0;
  let baseLeaks = 0;
  let notBil = 0;
  let worstBil = 0;
  let worstAt = '';
  let rings = 0;
  let baseRings = 0;
  let worstBaseRing = 0;
  let cutN = 0;
  const errL = { sum: 0, most: 0 };
  const errB = { sum: 0, most: 0 };
  for (let ki = 0; ki < KITS.length; ki++) {
    const single = KITS[ki].single;
    for (let n = 0; n < cases.length; n++) {
      const c = cases[n];
      const b = brutes[n];
      const now = nowRun[ki](c.hl, c.hd, tailIn(c, L, true));
      const was = baseRun ? baseRun[ki](c.hl, c.hd, tailIn(c, L, true)) : null;
      if (!b.ok) {
        if (was && !(same(now.light, was.light) && same(now.dist, was.dist))) refusedApart++;
        continue;
      }
      if (b.cutW === 0) {
        if (was && !(same(now.light, was.light) && same(now.dist, was.dist))) cleanApart++;
        continue;
      }
      cutN++;
      // No leak: the other surface's history made wild changes nothing.
      const wild = nowRun[ki](c.wild, c.hd, tailIn(c, L, true));
      if (!same(wild.light, now.light)) leaks++;
      if (was && !same(baseRun![ki](c.wild, c.hd, tailIn(c, L, true)).light, was.light)) baseLeaks++;
      // The fallback is the bilinear of its own surface's four (a held pixel with no lean reads its fetch itself).
      for (let k = 0; k < 4; k++) {
        const d = Math.abs(now.light[k] - b.bil[k]);
        const tol = single ? 2e-6 * Math.max(1, Math.abs(b.bil[k])) : 1e-12 * Math.max(1, Math.abs(b.bil[k]));
        if (d > worstBil) {
          worstBil = d;
          worstAt = `${c.scene} at (${c.hp.map((v) => v.toFixed(3)).join(', ')}), ray end ${c.re} km, ${single ? 'single' : 'double'}: ${now.light.map(f3).join(' ')} against ${b.bil.map(f3).join(' ')}`;
        }
        if (d > tol) notBil++;
      }
      // No ring at a sun-lit rim: its light within the kept four's, channel by channel.
      const rim = nowRun[ki](c.hlRim, c.hd, tailIn(c, L, true));
      const rb = bruteOf(c.hlRim, c.hd, c.hp, c.re);
      for (let k = 0; k < 4; k++) {
        const lo = Math.min(...rb.kept.map((l) => l[k]));
        const hi = Math.max(...rb.kept.map((l) => l[k]));
        const slack = single ? 4e-6 * Math.max(1, hi) : 1e-12 * Math.max(1, hi);
        if (rim.light[k] > hi + slack || rim.light[k] < lo - slack) rings++;
      }
      if (baseRun) {
        const rw = baseRun[ki](c.hlRim, c.hd, tailIn(c, L, true));
        let hi = 0;
        for (let j = -1; j <= 2; j++)
          for (let i = -1; i <= 2; i++) {
            const x = clampI(Math.floor(c.hp[0]) + i, W);
            const y = clampI(Math.floor(c.hp[1]) + j, H);
            if (sameSurface(c.re, picGet(c.hd, x, y)[1])) hi = Math.max(hi, picGet(c.hlRim, x, y)[0]);
          }
        if (!c.solid && hi > 0 && rw.light[0] > hi * (1 + 1e-6)) {
          baseRings++;
          worstBaseRing = Math.max(worstBaseRing, rw.light[0] / hi - 1);
        }
      }
      // Against the cloud really there (the empty ray on a solid): the error of each, the mean of its four parts, in doubles.
      if (!single) {
        const truth = c.solid ? [0, 0, 0, 1] : fieldA(c.hp[0], c.hp[1]);
        const e = (l: number[]): number => (Math.abs(l[0] - truth[0]) + Math.abs(l[1] - truth[1]) + Math.abs(l[2] - truth[2]) + Math.abs(l[3] - truth[3])) / 4;
        const el = e(now.light);
        errL.sum += el;
        errL.most = Math.max(errL.most, el);
        if (was) {
          const eb = e(was.light);
          errB.sum += eb;
          errB.most = Math.max(errB.most, eb);
        }
      }
    }
  }
  const perKit = cutN / KITS.length;
  ok(!baseRun || (cleanApart === 0 && refusedApart === 0), `where every tap keeps to the pixel's surface, and where the nearest texel is refused, the answer is the moon wave's to the bit (${kinds.clean} and ${kinds.refused} pixels, doubles and single floats${baseRun ? '' : '; held by section 4 where git cannot answer'})`);
  ok(leaks === 0 && (!baseRun || baseLeaks > perKit), `where a tap is cut, nothing of the other surface's history reaches the pixel: its light made wild, the answer the same to the bit (${perKit} pixels; before the wave ${baseLeaks} of their ${cutN} runs in the two arithmetics moved with it)`);
  ok(notBil === 0, `the fallback is the bilinear of the four round the place, its own surface's alone, made whole again (worst ${worstBil.toExponential(1)} off the brute force's${notBil ? `: ${worstAt}` : ''})`);
  ok(rings === 0 && (!baseRun || baseRings > 0), `no light rings past the kept four at a sun-lit rim eight times the sky beside it (before the wave the cubic overshot the brightest of its own surface's taps at ${baseRings / KITS.length} pixels, by up to ${(worstBaseRing * 100).toFixed(1)}%)`);
  const mL = errL.sum / perKit;
  const mB = errB.sum / perKit;
  ok(errL.most < 0.06 && (!baseRun || mB >= 4 * mL), `against the cloud really there at the place (the empty ray on a solid), the error falls from ${baseRun ? f3(mB) : '-'} to ${f3(mL)} on the mean (worst ${baseRun ? f3(errB.most) : '-'} to ${f3(errL.most)}), at least fourfold`);
}

// At rest: a place on a texel's middle, as the card's own arithmetic finds it (a rounding off), or some ten-thousandths of a texel
// off it, cuts a tap of the other surface by no more than that share: its light within a thousandth of the switches-off answer, its
// mean distance the same to the bit, and nothing marked young (no rim of far grain round a still silhouette).
{
  let moved = 0;
  let distApart = 0;
  let marked = 0;
  let checked = 0;
  let most = 0;
  for (let ki = 0; ki < KITS.length; ki++) {
    for (let n = 0; n < cases.length; n++) {
      const c = cases[n];
      if (c.scene !== 'trunk' || c.solid) continue;
      const [x, y] = c.p;
      for (const [ox, oy] of [
        [0, 0],
        [3e-4, -2e-4],
        [-1e-3, 5e-4],
      ]) {
        const at = { ...c, hp: [x + ox, y + oy] as [number, number] };
        const a = nowRun[ki](c.hl, c.hd, tailIn(at, 3, false));
        const a0 = nowRun[ki](c.hl, c.hd, tailIn(at, 0, false));
        for (let k = 0; k < 4; k++) {
          const d = Math.abs(a.light[k] - a0.light[k]) / Math.max(1, Math.abs(a0.light[k]));
          most = Math.max(most, d);
          if (d > 1e-3) moved++;
        }
        if (!same(a.dist, a0.dist)) distApart++;
        if (a.dist[0] < 0) marked++;
        checked++;
      }
    }
  }
  ok(checked > 300 && moved === 0 && distApart === 0 && marked === 0, `at rest, both switches on: a sky pixel beside a trunk whose place sits on a texel's middle or a thousandth of a texel off it keeps its light within ${most.toExponential(1)} of the switches-off answer, its mean distance to the bit, and none is marked young (${checked / KITS.length} places${moved || distApart || marked ? `; ${moved} moved, ${distApart} distances apart, ${marked} young` : ''})`);
}

// ---------------------------------------------------------------- 2. uncovered sky takes its next ray
{
  const o = JUMP_NUM;
  // The rules as numbers.
  const sw = [0, 1, 2, 3, 4, 5, 6, 7].map((l) => fetchSwitchesOf(o, l));
  ok(
    same(sw.flat(), [0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1]),
    "the lane holds the three switches, each its own bit: 1 the history keeping to its surface, 2 uncovered sky taking its next ray, 4 the ghost dots' sky through gaps looking further for its rays (under 4 the first two as the ghost wave read them)",
  );
  let table = true;
  for (const on of [0, 1])
    for (const held of [0, 1])
      for (const histX of [-20, -YOUNG_LEAST_K, 0, 20])
        for (const copied of [0, 1])
          for (const cutCopy of [0, CUT_YOUNG_LEAST * 0.99, CUT_YOUNG_LEAST * 1.01, 0.5]) {
            const want = on === 0 ? 0 : held === 0 ? 1 : histX < 0 || copied === 1 || cutCopy > CUT_YOUNG_LEAST ? 1 : 0;
            if (youngOf(o, on, held, histX, copied, cutCopy) !== want) table = false;
          }
  ok(table, `a pixel is young where its history is refused, copied whole by the same-surface rule as the scene moved, filled past ${CUT_YOUNG_LEAST} by the cut, or young still; never with the switch off`);
  // The scene's move under a pixel as the rule reads it (normalised device coordinates, two over the size a texel): past MOVED_LEAST
  // of a trace texel a frame, by its size, either way and on either axis.
  {
    const tw = 640;
    const th = 360;
    const nx = (n: number): number => (n * 2) / tw;
    const ny = (n: number): number => (n * 2) / th;
    const L = MOVED_LEAST;
    ok(
      MOVED_LEAST === 1 / 16 && movedOf(o, 0, 0, tw, th) === 0 && movedOf(o, nx(L * 0.99), 0, tw, th) === 0 && movedOf(o, -nx(L * 1.01), 0, tw, th) === 1 && movedOf(o, 0, ny(L * 1.01), tw, th) === 1 && movedOf(o, 0, -ny(L * 0.99), tw, th) === 0 && movedOf(o, nx(L * 0.7), ny(L * 0.75), tw, th) === 1 && movedOf(o, nx(L * 0.7), ny(L * 0.7), tw, th) === 0,
      `a copy counts as uncovered where the scene under the pixel moved past ${MOVED_LEAST} of a texel a frame (a texel in the march's sixteen frames), by the move's size`,
    );
  }
  // (The history's distances are half floats: the least kept size must come back from one, sign and all.)
  const halfBack = (v: number): number => DataUtils.fromHalfFloat(DataUtils.toHalfFloat(v));
  ok(YOUNG_LEAST_K === 2 ** -14 && halfBack(-YOUNG_LEAST_K) === -YOUNG_LEAST_K && youngKeptOf(o, 1, 0, 20) === -20 && youngKeptOf(o, 1, 0, 0) === -YOUNG_LEAST_K && youngKeptOf(o, 1, 0, 0) < 0 && youngKeptOf(o, 1, 1, 20) === 20 && Object.is(youngKeptOf(o, 0, 0, 7.5), 7.5) && Object.is(youngKeptOf(o, 0, 1, 0), 0), "the mark is the mean distance's sign, kept until the pixel's own ray comes, never at nought (the least normal half float, 6.1 cm, which a half float keeps sign and all)");
  // The tail, run: a far cloud, the frame's own shares (calm air: an unmarched pixel leans 1/64, a marched one takes all of its ray
  // nearer than the even reach and at most `freshFar` past it).
  const hullWas = hullAt(9.6, 10.3);
  const { hl, hd } = picsOf(hullWas, fieldA);
  const base: Case = { scene: 'y', S: hullWas, hl, hd, hlRim: hl, wild: hl, p: [0, 0], hp: [0, 0], re: REACH_K, solid: false };
  const at = (hp: [number, number]): Case => ({ ...base, hp });
  const run = (ki: number, c: Case, lane: number, fresh: boolean, hdIn: Pic = hd, over: Partial<TailIn> = {}): TailOut => nowRun[ki](hl, hdIn, tailIn(c, lane, false, { fresh, ...over }));
  // The scene's motion, every pixel moving right by `tx` texels a frame (normalised device coordinates: two over the width a texel).
  const motionOf = (tx: number): Pic => {
    const p = newPic(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) picSet(p, x, y, [(tx * 2) / W, 0, 0, 0]);
    return p;
  };
  const moving = motionOf(0.6);
  const still = motionOf(0);
  const slowMove = motionOf(MOVED_LEAST * 0.9);
  const fastMove = motionOf(MOVED_LEAST * 1.1);
  let good = true;
  const why: string[] = [];
  const need = (cond: boolean, w: string): void => {
    if (!cond && !why.includes(w)) why.push(w);
    good = good && cond;
  };
  for (let ki = 0; ki < KITS.length; ki++) {
    // Uncovered, nothing of its surface round it (the hull's middle, where it stood last frame): young until its own ray.
    const deep = at([9.6, 10.3]);
    const a = run(ki, deep, 3, false);
    const a1 = run(ki, deep, 3, true);
    need(a.dist[0] === -SKY_MEAN && a1.dist[0] === SKY_MEAN && same(a1.light, KITS[ki].nv([0.7, 0.8, 0.9, 0.5]).n), 'refused: young, then its own ray whole and the mark gone');
    need(run(ki, deep, 1, false).dist[0] === SKY_MEAN, 'refused, the switch off: no mark');
    // Copied whole from a neighbour (a pixel just past the hull's edge where it stood): young where the scene moved under it past the
    // least (the hull moved), and where the scene carries no motion; not where it stood still (the edge smoothing's jitter at rest), its
    // light then the same.
    let copiedSeen = 0;
    for (let x = 4; x < 16; x++) {
      const c = at([x, 10.3]);
      const b = bruteOf(hl, hd, c.hp, c.re);
      if (b.ok) continue;
      const out = run(ki, c, 2, false);
      if (out.light[3] !== 0.5) {
        copiedSeen++;
        const st: [number, number] = [(x + 0.5) / W, 10.5 / H];
        need(out.dist[0] < 0, 'copied whole where the scene carries no motion: young');
        need(run(ki, c, 2, false, hd, { mot: moving, st }).dist[0] < 0 && run(ki, c, 2, false, hd, { mot: fastMove, st }).dist[0] < 0, 'copied whole as the scene moved under it past the least: young');
        const rest = run(ki, c, 2, false, hd, { mot: still, st });
        const slow = run(ki, c, 2, false, hd, { mot: slowMove, st });
        need(rest.dist[0] > 0 && slow.dist[0] > 0 && same(rest.light, out.light) && same(slow.light, out.light), 'copied whole with the scene still, or moving under the least: not young, the light the same');
      }
    }
    need(copiedSeen > 0, 'a copy was seen');
    // Held, its texel young: the mark carried, its own ray then counted as a near pixel's.
    const q = at([1, 2]);
    const hdY = newPic(W, H);
    hdY.d.set(hd.d);
    picSet(hdY, 1, 2, [-SKY_MEAN, REACH_K, 0, 0]);
    const held = run(ki, q, 2, false, hdY);
    const heldOff = run(ki, q, 0, false, hd);
    need(held.dist[0] < 0 && held.dist[0] === -heldOff.dist[0] && same(held.light, heldOff.light), 'held and young: the mark carried, the lean as before, its mean distance read by its size');
    const own = run(ki, q, 2, true, hdY);
    const ownOff = run(ki, q, 0, true, hdY);
    // (Calm air's share is his mix toward `freshWind` by a wind share of a millionth at no wind: 0.99999975, a near pixel's.)
    const C = KITS[ki].nv([0.7, 0.8, 0.9, 0.5]).n;
    const offC = (l: number[]): number => Math.max(...l.map((v, i) => Math.abs(v - C[i])));
    need(own.dist[0] > 0 && offC(own.light) < 1e-5 && offC(ownOff.light) > 0.05 && ownOff.dist[0] > 0, "held and young at its own ray: the ray as a near pixel takes it, the mark gone; with the switch off the far rule's quarter");
    const notYoung = run(ki, q, 2, true, hd);
    need(same(notYoung.light, run(ki, q, 0, true, hd).light) && notYoung.dist[0] > 0, 'held and not young at its own ray: the far rule as before');
  }
  ok(good, `uncovered sky takes its next ray, run through the resolve's lines: refused or copied pixels young, the mark carried by the history and read by its size, cleared at the pixel's own ray, which counts whole against far cloud${why.length ? ` (failed: ${why.join('; ')})` : ''}`);
  // The cut's fill past the least marks a pixel young (the cloud that stood behind a still body), both switches on.
  let fillYoung = 0;
  let fillOld = 0;
  for (let n = 0; n < cases.length; n++) {
    const c = cases[n];
    const b = brutes[n];
    if (!b.ok || b.cutW === 0 || c.solid) continue;
    const out = nowRun[1](c.hl, c.hd, tailIn(c, 3, false));
    if (b.copy > CUT_YOUNG_LEAST * 1.001) fillYoung += out.dist[0] < 0 ? 1 : 0;
    else if (b.copy < CUT_YOUNG_LEAST * 0.999) fillOld += out.dist[0] > 0 ? 1 : 0;
  }
  const over = brutes.filter((b, n) => b.ok && b.cutW > 0 && !cases[n].solid && b.copy > CUT_YOUNG_LEAST * 1.001).length;
  const under = brutes.filter((b, n) => b.ok && b.cutW > 0 && !cases[n].solid && b.copy < CUT_YOUNG_LEAST * 0.999).length;
  ok(over > 50 && fillYoung === over && fillOld === under, `a sky pixel whose four the cut filled past ${f3(CUT_YOUNG_LEAST)} of their weight is young (${over}), one filled less is not (${under})`);
  // With the switch off no history this wave writes is signed, whatever happens.
  let signed = 0;
  for (let ki = 0; ki < KITS.length; ki++)
    for (let n = 0; n < cases.length; n += 3) for (const lane of [0, 1]) for (const fresh of [false, true]) if (nowRun[ki](cases[n].hl, cases[n].hd, tailIn(cases[n], lane, false, { fresh })).dist[0] < 0) signed++;
  ok(signed === 0, 'with "Uncovered sky takes its next ray" off, no mean distance is ever signed');
}

// ---------------------------------------------------------------- 3. the mean distance read by its size: the three programs
{
  const nowTaps = KITS.map((k) => tapsRunner(RESOLVE_TEXT, k));
  const baseTaps = baseText ? KITS.map((k) => tapsRunner(baseText!, k)) : null;
  let seed = 7;
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return seed / 4294967296;
  };
  let bySize = 0;
  let asBase = 0;
  let n = 0;
  for (let t = 0; t < 400; t++) {
    const tl = newPic(6, 5);
    const td = newPic(6, 5);
    const tdS = newPic(6, 5);
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 6; x++) {
        picSet(tl, x, y, [rnd() * 3, rnd() * 3, rnd() * 3, rnd()]);
        const end = rnd() < 0.5 ? REACH_K : 0.01 + rnd() * 2;
        const mean = rnd() < 0.2 ? end : rnd() * 30;
        const d = [mean, end, rnd() * 4 - 2, rnd() * 4 - 2];
        picSet(td, x, y, d);
        picSet(tdS, x, y, rnd() < 0.5 ? [-Math.max(mean, YOUNG_LEAST_K), end, d[2], d[3]] : d);
      }
    const st: [number, number] = [0.05 + rnd() * 0.9, 0.05 + rnd() * 0.9];
    const distM = rnd() < 0.5 ? REACH_K * 1000 : 10 + rnd() * 1500;
    for (let ki = 0; ki < KITS.length; ki++) {
      const a = nowTaps[ki](tl, td, st, distM, CLOUD_TUNE.depthMatch);
      // The signed picture holds the least size where a mean was nought; compare against the same sizes unsigned.
      const tdU = newPic(6, 5);
      for (let i = 0; i < tdS.d.length; i += 4) {
        tdU.d[i] = Math.abs(tdS.d[i]);
        tdU.d[i + 1] = tdS.d[i + 1];
        tdU.d[i + 2] = tdS.d[i + 2];
        tdU.d[i + 3] = tdS.d[i + 3];
      }
      const s = nowTaps[ki](tl, tdS, st, distM, CLOUD_TUNE.depthMatch);
      const u = nowTaps[ki](tl, tdU, st, distM, CLOUD_TUNE.depthMatch);
      if (!(same(s.tr, u.tr) && Object.is(s.meanD, u.meanD) && same(s.vel, u.vel))) bySize++;
      if (baseTaps) {
        const b = baseTaps[ki](tl, td, st, distM, CLOUD_TUNE.depthMatch);
        if (!(same(a.tr, b.tr) && Object.is(a.meanD, b.meanD) && same(a.vel, b.vel))) asBase++;
      }
      n++;
    }
  }
  ok(bySize === 0 && asBase === 0, `the composite's and the motion's taps (\`traceTapsOf\`, run) read the mean distance by its size: a signed trace and its sizes answer the same to the bit, and an unsigned one the moon wave's (${n} pixels, doubles and single floats${baseTaps ? '' : '; the base out of git unavailable'})`);
  // The text gate: the three programs that read the history's distances, and nothing else.
  const res = RESOLVE_TEXT;
  const body = (t: string, head: string): string => {
    const a = t.indexOf(head);
    return t.slice(a, t.indexOf('\n}\n', a)).replace(/\/\/.*$/gm, '');
  };
  const resolveBody = body(res, 'export function resolveGraph(');
  const tapsBody = body(res, 'export function traceTapsOf(');
  const motionBody = body(res, 'export function motionGraph(');
  const march = gameText('src/sky/clouds/cloudMarch.ts');
  const compositeBody = body(march, 'export function compositeGraph(');
  const beforeBody = body(march, 'export function cloudsBefore(');
  const marchBody = body(march, 'export function marchGraph(');
  const srcCalls = ['src/sky/clouds/cloudResolve.ts', 'src/sky/clouds/cloudMarch.ts'].map((p) => (gameText(p).replace(/\/\/.*$/gm, '').match(/traceTapsOf\(/g) ?? []).length);
  ok(
    (tapsBody.match(/\bb\.x\b/g) ?? []).length === 1 && tapsBody.includes('const bm = vec3(abs(b.x), b.z, b.w).toVar(') && !/vec3\(b\.x/.test(tapsBody) && (resolveBody.match(/\bHD\.x\b/g) ?? []).length === 2 && resolveBody.includes('mix(abs(HD.x), CB.x, w)') && resolveBody.includes('youngOf(o, nextRay, select(held, float(1), float(0)), HD.x, copied, cutCopy)') && !/\b(dq|dt)\.x\b/.test(resolveBody),
    "the text: the taps read the mean distance once, by its size; the resolve reads its history's once by its size and once for the mark's sign, and its other reads of the history's distances only their ray ends",
  );
  ok(
    motionBody.includes("traceTapsOf(tl, td, R.ct.xy, st, dist, R.rd1.w, 'M')") && compositeBody.includes("traceTapsOf(tl, td, CT.xy, st, dist, T2.y, 'C')") && beforeBody.includes("traceTapsOf(tl, td, ct.xy, st, min(dist, t1.y), t2.y, 'L')") && srcCalls[0] === 2 && srcCalls[1] === 2 &&!marchBody.includes('traceTapsOf') && /chainMaterial\('fx\.gpu\.clouds\.resolve'\)/.test(resolveBody) && /chainMaterial\('fx\.gpu\.clouds\.motion'\)/.test(motionBody) && /chainMaterial\('fx\.gpu\.clouds\.composite'\)/.test(compositeBody),
    "three programs of the clouds read the history's distances, each by its size: the resolve (`fx.gpu.clouds.resolve`), the composite (`fx.gpu.clouds.composite`) and the clouds' motion (`fx.gpu.clouds.motion`), the last two by `traceTapsOf` alone, as does what tells a later pass of the clouds before a pixel (`cloudsBefore`); the march reads none",
  );
  const passText = march.slice(march.indexOf('export class GpuCloudPass'));
  // (Four since the high clouds' sheet: the motion's twin for a sky that has one reads the trace's distances as the motion does.)
  ok((passText.match(/traceIn\.dist|histIn\.dist/g) ?? []).length === 4 && (passText.match(/motionGraph\(/g) ?? []).length === 2 && passText.includes('history: this.histIn') && passText.includes('dist: this.traceIn.dist') && passText.includes('trace: this.traceIn'), "the pass hands the history's and the trace's distances to those three graphs alone (the motion's and the composite's with their twins for the high clouds' sheet)");
  ok((resolveBody.match(/R\.rf\.w/g) ?? []).length === 2 && resolveBody.includes('const gapRays = fetchSwitchesOf(o, R.rf.w)[2];') && resolveBody.includes('const [ownSurface, nextRay] = fetchSwitchesOf(o, R.rf.w);') && (res.match(/\.rf\.w = /g) ?? []).length === 1 && res.includes('u.rf.w = (T.ownSurface > 0.5 ? 1 : 0) + (T.nextRay > 0.5 ? 2 : 0) + (T.gapRays > 0.5 ? 4 : 0);') && !/\.rf\.w\b/.test(march), 'the switches ride the lane rf.w of a vector the resolve already binds: one writer (the dials\' frame), two reads (the ghost dots\' switch before the new value\'s ring, the ghost wave\'s two before the fetch); nothing new bound');
  // The nearest texel's distances (`HD`) are one texel whole, which the fetch keeping to its surface and the young mark both stand on:
  // its fallback keeps at least that texel's quarter of the two by two, and the mark's sign is read whole, not blended with a
  // neighbour's. It is a load by its own number, so no filter can blend it (it was a sample that came out nearest only because the graph
  // is built on a stand-in filtered nearest, and a sample counts in the whole texture, where the clouds' picture may be a part of it:
  // `cloudSize.test.ts`); and the resolve samples no picture at all.
  ok(
    resolveBody.includes("const HD = vec4(hd.load(ivec2(clamp(floor(huv.mul(hs)), vec2(0), hMax)))).toVar('swgCloudRHD');") && resolveBody.includes('const hs = R.pt.zw;') && resolveBody.includes('const hMax = hs.sub(1);') && !/\.sample\(/.test(resolveBody),
    "the nearest texel's distances are one texel loaded by its number in the part of the history last frame drew, and the resolve samples nothing",
  );
  // The copy's young mark reads the scene's motion only where a copy is taken, the four scene pixels under the texel, by `movedOf`.
  // (Those four are the pixel's own, from `st`, as the ray end's are: the cases above stand their history's place on the pixel's own
  // texel, so only the text tells them from the place's.)
  ok(
    (resolveBody.match(/mot\.load\(/g) ?? []).length === 2 && resolveBody.includes('if (mot === null) copied.assign(1);') && resolveBody.includes('const sq = floor(st.mul(m0.p1.zw).sub(0.5));') && res.includes('const q = floor(st.mul(p1.zw).sub(0.5));') && resolveBody.includes('copied.assign(max(copied, float(movedOf(o, mq.x, mq.y, hs.x, hs.y))));') && (resolveBody.match(/copied\.assign\(/g) ?? []).length === 2,
    "a copy counts as uncovered by the scene's own motion under the pixel's four scene pixels (`movedOf`), read only where the same-surface rule copies, or whole where the scene carries no motion",
  );
}

// ---------------------------------------------------------------- 4. both switches off: the moon wave's resolve to the bit
{
  let seed = 2112;
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return seed / 4294967296;
  };
  const trace: number[] = [];
  let apart = 0;
  let n = 0;
  for (let t = 0; t < 1500; t++) {
    const c = cases[Math.floor(rnd() * cases.length)];
    // Every share the frame can hand: marched or not, wind under it, a turn, fog round the camera, a reset, off the picture, near and far.
    const far = rnd() < 0.6;
    const over: Partial<TailIn> = {
      fresh: rnd() < 0.3,
      front: rnd() < 0.95,
      nearFog: rnd() < 0.2 ? rnd() : 0,
      CB: c.solid ? [c.re, c.re, 0, 0] : [far ? 6 + rnd() * 30 : rnd() * 6, far ? 6 + rnd() * 30 : rnd() * 6, rnd() < 0.3 ? rnd() * 40 : 0, rnd() < 0.3 ? rnd() * 40 : 0],
      C: [rnd() * 3, rnd() * 3, rnd() * 3, rnd()],
      pre: rnd() < 0.5 ? 1 : 0.5 + rnd(),
    };
    const lane0 = lanes(0, false);
    lane0.ru = [1, 0, rnd() < 0.05 ? 1 : 0, 0];
    lane0.rd2 = [rnd() < 0.2 ? rnd() * 0.5 : 0, lane0.rd2[1], 1, FAR_K];
    lane0.dc = rnd() < 0.2 ? [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, 0] : [0, 0, 0, 0];
    const inp = { ...tailIn(c, 0, false), ...over, ...lane0 };
    if (rnd() < 0.1) inp.place = [inp.place[0] + (rnd() < 0.5 ? -1.2 : 1.2), inp.place[1]];
    for (let ki = 0; ki < KITS.length; ki++) {
      const now = nowRun[ki](c.hl, c.hd, inp);
      trace.push(...now.light, ...now.dist);
      if (baseRun) {
        const was = baseRun[ki](c.hl, c.hd, inp);
        if (!same(now.light, was.light) || !same(now.dist, was.dist)) apart++;
      }
      n++;
    }
  }
  const hash = createHash('sha256').update(new Uint8Array(new Float64Array(trace).buffer)).digest('hex').slice(0, 12);
  ok(baseRun ? apart === 0 : hash === BASE_TRACE, `both switches off, the resolve is the moon wave's to the bit over ${n} pixels of every share, doubles and single floats rounded as the card rounds (${baseRun ? `out of git, ${apart} apart; their trace ${hash}` : `held to the trace recorded from it, ${hash}`})`);
  if (baseRun) ok(hash === BASE_TRACE, `and the trace recorded from the moon wave's lines stands (${hash}): the check where git cannot answer`);
}

// ---------------------------------------------------------------- 5. frame by frame: the wake behind a still trunk, the band behind a bar
// A row of texels, the resolve's own lines run on each every frame, the history handed on; this frame's rays the cloud really there
// (a quarter's lattice, one ray in four a frame, read bilinearly between them, each pixel marched one frame in sixteen); a twin with
// nothing in front gives the fill-in's own error against that cloud, so what is over it is the edge's. The scene's motion is the solid's
// own where it stands and nought on the sky (a still camera), unless `noMotion`, where the scene carries none (every copy counts).
interface RowRun {
  light: number[][];
  dist: number[][];
}
const N = 48;
const cloudAt = (u: number): number[] => [1 + 0.5 * Math.sin(0.45 * u) + 0.25 * Math.sin(1.3 * u + 1), 1, 1, 0.4 + 0.2 * Math.cos(0.6 * u)];
function rowRun(lane: number, frames: number, solidAt: (x: number, t: number) => number, slide: number, moving: number, cloudK: number, tail: (hl: Pic, hd: Pic, i: TailIn) => TailOut, noMotion = false): RowRun[] {
  // A settled start: last frame's history the cloud really there on the sky's texels, an empty ray on a solid's (no reset, so what is
  // measured is the edge, not the fill-in's settling after a cut).
  let hl = newPic(N, 1);
  let hd = newPic(N, 1);
  for (let x = 0; x < N; x++) {
    const s = solidAt(x, 0);
    picSet(hl, x, 0, s > 0 ? [0, 0, 0, 1] : cloudAt(x + slide));
    picSet(hd, x, 0, s > 0 ? [s, s, 0, 0] : [cloudK, REACH_K, 0, 0]);
  }
  const runs: RowRun[] = [];
  for (let t = 0; t < frames; t++) {
    const nl = newPic(N, 1);
    const nd = newPic(N, 1);
    const ph = t % 16;
    // This frame's scene motion (normalised device coordinates: two over the row's length a texel), the scene the row's size.
    const mot = noMotion ? null : newPic(N, 1);
    if (mot) for (let x = 0; x < N; x++) picSet(mot, x, 0, [solidAt(x, t) > 0 ? (moving * 2) / N : 0, 0, 0, 0]);
    for (let x = 0; x < N; x++) {
      const s = solidAt(x, t);
      const re = s > 0 ? s : REACH_K;
      // This frame's rays: one in four along the row, at the frame's place, read bilinearly between them; a sky pixel's of the sky
      // (the resolve weighs rays by their surface), a solid's its empty ray. A pixel marched this frame reads its own ray.
      const p0 = Math.floor((x - (ph % 4)) / 4) * 4 + (ph % 4);
      const fr = (x - p0) / 4;
      const a = cloudAt(p0 - slide * t);
      const b = cloudAt(p0 + 4 - slide * t);
      const fresh = x % 4 === ph % 4 && Math.floor(ph / 4) === 0;
      const C = s > 0 ? [0, 0, 0, 1] : fresh ? cloudAt(x - slide * t) : a.map((v, i) => v * (1 - fr) + b[i] * fr);
      // The sky's history stood a slide upstream; a solid's follows its own motion.
      const hp: [number, number] = [s > 0 ? x - moving : x - slide, 0];
      const inp: TailIn = {
        place: [(hp[0] + 0.5) / N, 0.5],
        re,
        C,
        CB: s > 0 ? [s, s, 0, 0] : [cloudK, cloudK, 0, 0],
        nearFog: 0,
        fresh,
        front: true,
        ...lanes(lane, false),
        ru: [1, 0, 0, 0],
        mot,
        st: [(x + 0.5) / N, 0.5],
      };
      const o = tail(hl, hd, inp);
      picSet(nl, x, 0, o.light);
      picSet(nd, x, 0, o.dist);
    }
    hl = nl;
    hd = nd;
    runs.push({ light: Array.from({ length: N }, (_, x) => picGet(hl, x, 0)), dist: Array.from({ length: N }, (_, x) => picGet(hd, x, 0)) });
  }
  return runs;
}
{
  // The wake: a still trunk (texels 20 to 22) with the cloud sliding past it a quarter and a half texel a frame; downstream its first
  // three texels, against the cloud really there, beside the twin's own error there (the fill-in's floor with nothing in front).
  const ki = 1;
  const tail = baseRun ? baseRun[ki] : null;
  const rows: string[] = [];
  let good = true;
  for (const slide of [0.25, 0.5]) {
    for (const cloudK of [NEAR_K, SKY_MEAN]) {
      const trunkAt = (x: number): number => (x >= 20 && x <= 22 ? 0.03 : 0);
      const meas = (r: RowRun[]): { signed: number; err: number } => {
        let s = 0;
        let e = 0;
        let m = 0;
        for (let t = 64; t < 96; t++)
          for (const x of [23, 24, 25]) {
            const truth = cloudAt(x - slide * t)[0];
            s += r[t].light[x][0] - truth;
            e += Math.abs(r[t].light[x][0] - truth);
            m += truth;
          }
        return { signed: s / m, err: e / m };
      };
      const floor = meas(rowRun(0, 96, () => 0, slide, 0, cloudK, nowRun[ki]));
      const L = meas(rowRun(1, 96, trunkAt, slide, 0, cloudK, nowRun[ki]));
      const LY = meas(rowRun(3, 96, trunkAt, slide, 0, cloudK, nowRun[ki]));
      const B = tail ? meas(rowRun(0, 96, trunkAt, slide, 0, cloudK, tail)) : null;
      const over = (x: { err: number }): number => x.err - floor.err;
      rows.push(`${slide} px, ${cloudK} km: before ${B ? `${f3(B.signed)} (${f3(B.err)})` : '-'}, kept to its surface ${f3(L.signed)} (${f3(L.err)}), and young ${f3(LY.signed)} (${f3(LY.err)}), the twin ${f3(floor.signed)} (${f3(floor.err)})`);
      const dark = (x: { signed: number }): number => Math.abs(x.signed - floor.signed);
      good = good && dark(L) < 0.2 && dark(LY) < 0.2 && (!B || (B.signed - floor.signed < -0.3 && 4 * dark(L) <= dark(B) && 4 * dark(LY) <= dark(B) && over(B) >= 2 * over(L) && over(B) >= 2 * over(LY)));
    }
  }
  ok(good, `the wake downstream of a still trunk as the cloud slides past (its first three texels against the cloud really there: the signed mean over the mean light, then the error): ${rows.join('; ')}: the darkening against the twin's down at least fourfold, the error over the twin's at least halved; what is left is the cloud coming out from behind the trunk, which no history holds (M's case)`);
}
{
  // The band: a bar four texels wide moving right across far cloud one texel a frame and a half texel a frame (a still camera, the
  // bar's own motion under it); the texels it uncovered, by their age since, against the cloud really there, beside the twin's own
  // error.
  const ki = 1;
  const rows: string[] = [];
  let good = true;
  for (const speed of [0.5, 1]) {
    const barAt = (x: number, t: number): number => (x >= 6 + speed * t && x < 10 + speed * t ? 0.03 : 0);
    const meas = (r: RowRun[]): { band: number; old: number; youngOld: number } => {
      let e = 0;
      let m = 0;
      let n = 0;
      let youngOld = 0;
      for (let t = 40; t < 64; t++)
        for (let x = 6; x < N; x++) {
          // Sky now, behind the bar's trailing edge; its age the frames since the edge passed it.
          if (barAt(x, t) > 0 || x >= 6 + speed * t) continue;
          const age = t - (Math.floor((x - 6) / speed) + 1);
          if (age < 16 || age > 31) continue;
          const truth = cloudAt(x)[0];
          e += Math.abs(r[t].light[x][0] - truth);
          m += truth;
          n++;
          if (r[t].dist[x][0] < 0) youngOld++;
        }
      return { band: e / Math.max(m, 1e-9), old: n, youngOld };
    };
    const floor = meas(rowRun(0, 64, () => 0, 0, 0, SKY_MEAN, nowRun[ki]));
    const base = baseRun ? meas(rowRun(0, 64, barAt, 0, speed, SKY_MEAN, baseRun[ki])) : null;
    const L = meas(rowRun(1, 64, barAt, 0, speed, SKY_MEAN, nowRun[ki]));
    const LY = meas(rowRun(3, 64, barAt, 0, speed, SKY_MEAN, nowRun[ki]));
    rows.push(`${speed} px a frame: before ${base ? f3(base.band) : '-'}, kept to its surface ${f3(L.band)}, and young ${f3(LY.band)}, the twin ${f3(floor.band)} (${LY.old} texels 16 to 31 frames old, ${LY.youngOld} still young)`);
    good = good && LY.old > 20 && LY.youngOld === 0 && LY.band - floor.band <= 0.5 * (L.band - floor.band) && (!base || LY.band - floor.band <= 0.5 * (base.band - floor.band));
  }
  ok(good, `the band behind a bar moving across far cloud, 16 to 31 frames after it was uncovered (its error against the cloud really there, over the mean light): ${rows.join('; ')}: the error over the twin's at least halved, and no texel young past its own ray`);
}
{
  // At rest under the edge smoothing's jitter (Full, as in play): a still trunk against far cloud, its scene span's edges between
  // pixels, the scene moved each frame by the smoothing's own offsets (`JITTER_OFFSETS`' x), a texel's ray end the farther of its two
  // scene pixels (the march's rule), so the texel at each edge flips between the trunk and the sky; nothing else moves. "Uncovered sky
  // takes its next ray" changes nothing there (both switches on answer as the history keeping to its surface alone, to the bit, and
  // nothing is marked young), and that answer is the switches-off one within a thousandth (the place's rounding); where the scene
  // carried no motion to tell the jitter from a move (every copy counting, as the wave was first built), the flipping texels would be
  // young most frames.
  const ki = 0;
  const span: [number, number] = [20.3, 23.7];
  const pix = (p: number, t: number): boolean => span[0] <= p + 0.5 + JITTER_OFFSETS[(t % 16) * 2] && p + 0.5 + JITTER_OFFSETS[(t % 16) * 2] < span[1];
  const trunkAt = (x: number, t: number): number => (pix(x, t) && pix(Math.min(x + 1, N - 1), t) ? 0.03 : 0);
  const frames = 256;
  const off = rowRun(0, frames, trunkAt, 0, 0, SKY_MEAN, nowRun[ki]);
  const kept = rowRun(1, frames, trunkAt, 0, 0, SKY_MEAN, nowRun[ki]);
  const on = rowRun(3, frames, trunkAt, 0, 0, SKY_MEAN, nowRun[ki]);
  const blind = rowRun(3, frames, trunkAt, 0, 0, SKY_MEAN, nowRun[ki], true);
  let flips = 0;
  let apart = 0;
  let young = 0;
  let blindYoung = 0;
  let most = 0;
  for (let t = 1; t < frames; t++)
    for (let x = 0; x < N; x++) {
      if ((trunkAt(x, t) > 0) !== (trunkAt(x, t - 1) > 0)) flips++;
      if (!same(on[t].light[x], kept[t].light[x]) || !same(on[t].dist[x], kept[t].dist[x])) apart++;
      for (let k = 0; k < 4; k++) most = Math.max(most, Math.abs(kept[t].light[x][k] - off[t].light[x][k]) / Math.max(1, Math.abs(off[t].light[x][k])));
      if (on[t].dist[x][0] < 0) young++;
      if (blind[t].dist[x][0] < 0) blindYoung++;
    }
  ok(flips > 100 && apart === 0 && young === 0 && most < 1e-3 && blindYoung > 100, `at rest under the edge smoothing's jitter the texels at a still trunk's edges flip between its two surfaces (${flips} flips over ${frames} frames); with the scene still, uncovered sky taking its next ray changes nothing to the bit and marks nothing young (${apart} apart, ${young} young), and both switches on are the switches-off answer within ${most.toExponential(1)}; with no scene motion to tell the jitter from a move ${blindYoung} texel frames would be young`);
}

// ---------------------------------------------------------------- 6. the switches
{
  ok(CLOUD_TUNE.ownSurface === 1 && CLOUD_TUNE.nextRay === 1 && CLOUD_TUNE_RANGE.ownSurface.join() === '0,1' && CLOUD_TUNE_RANGE.nextRay.join() === '0,1', 'both switches start on, nought or one');
  const u = newReuseUniforms();
  const lane = (): number => {
    writeReuseDials(u);
    return u.rf.w;
  };
  const both = lane();
  tuneMarch({ ownSurface: 'off' });
  const y = lane();
  tuneMarch({ nextRay: 0 });
  const none = lane();
  tuneMarch({ ownSurface: 'on' });
  const l = lane();
  tuneMarch({ nextRay: 1 });
  const back = lane();
  tuneMarch({ gapRays: 'off' });
  const gapOff = lane();
  tuneMarch({ gapRays: 1 });
  ok(
    both === 7 && y === 6 && none === 4 && l === 5 && back === 7 && gapOff === 3 && lane() === 7,
    "each switch moves its part of the lane, its word or its number taken (7, 6, 4, 5, 7; the ghost dots' gapRays off 3, on 7)",
  );
  const march = marchDialGroups().find((g) => g.title === 'The march');
  const keys = march?.dials.map((d) => d.key) ?? [];
  const at = keys.indexOf('tune.march.ownSurface');
  const dOwn = march?.dials[at] as { kind: string; label: string; choices?: readonly string[] } | undefined;
  const dNext = march?.dials[at + 1] as { kind: string; label: string; choices?: readonly string[] } | undefined;
  ok(at > 0 && keys[at - 1] === 'tune.march.surfaceMatchM' && keys[at + 1] === 'tune.march.nextRay' && dOwn?.kind === 'choice' && dOwn.label === 'History keeps to its surface' && dNext?.kind === 'choice' && dNext.label === 'Uncovered sky takes its next ray' && dOwn.choices?.join() === 'off,on', "in the clouds' group The march, with the history's dials, right after \"History kept on the same surface, plus\": \"History keeps to its surface\" and \"Uncovered sky takes its next ray\", each off or on");
  const readme = gameText('README.md');
  ok(readme.includes('clouds({ tune: { march: { ownSurface: 0 } } })') && readme.includes('clouds({ tune: { march: { nextRay: 0 } } })') && readme.includes('"History keeps to its surface"') && readme.includes('"Uncovered sky takes its next ray"'), "the README's debug lines name both switches, their sliders and their keys");
}

// ---------------------------------------------------------------- 7. the ghost dots: sky through gaps looks further for its rays
{
  const o = JUMP_NUM;
  // The resolve's graph as written, its comments taken off (section 3's way).
  const resolveBody = ((t: string, head: string): string => {
    const a = t.indexOf(head);
    return t.slice(a, t.indexOf('\n}\n', a)).replace(/\/\/.*$/gm, '');
  })(RESOLVE_TEXT, 'export function resolveGraph(');
  // The ring: the four by four of the quarter's rays round the pixel less the two by two the new value reads, rows first.
  const want: Array<[number, number]> = [];
  for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) if (!(i >= 0 && i <= 1 && j >= 0 && j <= 1)) want.push([i, j]);
  ok(GAP_RING.length === 12 && same(GAP_RING.flat(), want.flat()), 'the ring is the twelve rays round the two by two, the four by four less its middle, rows first');
  // Its weight: a tent on the distance from the pixel's place, times the four's match on the ray end; one where both are nought.
  const w00 = ringWeightOf(o, 0, 0, 0);
  const wNear = ringWeightOf(o, 0.5, 0.5, 0);
  const wFar = ringWeightOf(o, 2.5, 1.5, 0);
  const wMiss = ringWeightOf(o, 0.5, 0.5, 1);
  ok(w00 === 1 && Math.abs(wNear - 1 / 1.5) < 1e-12 && wFar < wNear && Math.abs(wMiss - wNear / 17) < 1e-12, `a ring ray's weight falls with its distance (${wNear.toFixed(4)} at half a ray each way, ${wFar.toFixed(4)} at two and a half and one and a half) and by the four's match on its ray end (a seventeenth a depth match off)`);
  // A ring ray within a fifth of a depth match of a far sky pixel's end outweighs the new value's "none is near" tenfold; one a whole
  // match off at the ring's farthest corner still counts; the four leaf rays a pixel sees past (a gap of 50 km against the match) fall
  // under it wherever the four stand, their bilinear weights summing to one.
  const reachK = 50;
  const tol = reachK * CLOUD_TUNE.depthMatch + 0.002;
  const leafK = 0.3;
  ok(ringWeightOf(o, 2.5, 2.5, 0.2) > 10 * NEAR_LEAST && ringWeightOf(o, 2.5, 2.5, 1) > NEAR_LEAST && ringWeightOf(o, 0, 0, (reachK - leafK) / tol) < NEAR_LEAST, `a matching ring ray counts wherever it stands in the ring, and the four leaf rays a sky pixel sees past do not, their bilinear weights summing to one (the match ${tol.toFixed(3)} km)`);
  // Who reads it: the switch on, none of the four near, the pixel seeing past the nearest of them by more than the match.
  const sp = (on: number, ws: number, re: number, best: number): number => seesPastOf(o, on, ws, re, best, tol);
  ok(sp(1, 0, reachK, leafK) === 1 && sp(0, 0, reachK, leafK) === 0 && sp(1, 0.5, reachK, leafK) === 0 && sp(1, NEAR_LEAST, reachK, leafK) === 0 && sp(1, 0, leafK, reachK) === 0 && sp(1, 0, reachK, reachK - tol * 0.5) === 0, 'the ring is read only with the switch on, where none of the four is near and the pixel sees past them: not where one is near, not for a twig against the sky (nearer than the rays), not within the match');
  // Its lines in the graph: the nearest ray's end kept with the nearest ray, the gate, the ring by its own rule, the new value taken only
  // where some ring ray is near, all before the new value's own test, which reads the same least; nothing else written.
  const loop = resolveBody.indexOf('for (let j = 0; j <= 1; j++) {');
  const gate = resolveBody.indexOf('If(float(seesPastOf(o, gapRays, ws, re, bestRe, tolN)).greaterThan(0.5), () => {');
  const nearAt = resolveBody.indexOf('const near = ws.greaterThan(NEAR_LEAST);');
  const ring = resolveBody.slice(gate, nearAt);
  ok(
    loop > 0 && gate > loop && nearAt > gate && resolveBody.includes("const bestRe = float(0).toVar('swgCloudRBestRe');") && (resolveBody.match(/bestRe\.assign\(reQ\);/g) ?? []).length === 1 && resolveBody.indexOf('bestRe.assign(reQ);') > resolveBody.indexOf('bestFog.assign(mk);') && resolveBody.indexOf('bestRe.assign(reQ);') < gate && resolveBody.includes('const gapRays = fetchSwitchesOf(o, R.rf.w)[2];'),
    "the nearest of the four rays' own end is kept beside it, and the ring's gate reads it with the third switch, after the four and before the new value's test",
  );
  ok(
    ring.includes('for (const [i, j] of GAP_RING) {') && ring.includes('const w = float(ringWeightOf(o, d.x, d.y, abs(reQ.sub(re)).div(tolN))).toVar(`swgCloudRGapW${tag}`);') && ring.includes('const d = c.sub(qn);') && ring.includes('If(ws2.greaterThan(NEAR_LEAST), () => {') && (ring.match(/\b(C|CB|nearFog|ws)\.assign\(/g) ?? []).length === 4 && ring.includes('C.assign(C2);') && ring.includes('CB.assign(CB2);') && ring.includes('nearFog.assign(fog2);') && ring.includes('ws.assign(ws2);') && !/\b(H|HD|best|bestC|bestCB|bestFog|bestRe)\.assign\(/.test(ring),
    "the ring's rays weighed by its own rule from the pixel's place among them, and the new value, its fog mark and its weight taken from them only where one is near; nothing else written, so with the switch off the new value stands as before",
  );
  // In the menu right after "Uncovered sky takes its next ray", off or on, on to start; the README names it.
  const march = marchDialGroups().find((g) => g.title === 'The march');
  const keys = march?.dials.map((d) => d.key) ?? [];
  const at = keys.indexOf('tune.march.gapRays');
  const dGap = march?.dials[at] as { kind: string; label: string; choices?: readonly string[] } | undefined;
  ok(at > 0 && keys[at - 1] === 'tune.march.nextRay' && dGap?.kind === 'choice' && dGap.label === 'Sky through gaps looks further for its rays' && dGap.choices?.join() === 'off,on' && CLOUD_TUNE.gapRays === 1 && CLOUD_TUNE_RANGE.gapRays.join() === '0,1', 'in the march group right after "Uncovered sky takes its next ray": "Sky through gaps looks further for its rays", off or on, on to start');
  const readme = gameText('README.md');
  ok(readme.includes('clouds({ tune: { march: { gapRays: 0 } } })') && readme.includes('"Sky through gaps looks further for its rays"'), "the README's debug lines name the switch, its slider and its key");
}
console.log(`\ncloudGhost: ${checks} checks passed`);
process.exit(0);
