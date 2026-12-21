// The moon wave (M1, M2): the night body's light on the clouds spread over its lit part (`src/sky/clouds/cloudLitPhase.ts`), and the
// flare's read of the cloud over that lit part. Every number here is the game's own code run over plain numbers (`LIT_NUM`) or over
// single floats rounded as the card rounds them; what only the card's graph holds is pinned as text, and the lines the wave leaves as
// they stood are held to the base's out of git (or a hash recorded from them where git cannot answer).
//
//   1. The game's averaged phase against a brute-force average of the droplets' phase over a true sphere's visible lit part (rings
//      about the disc's middle, each ring's lit stretch solved from the sphere's normal at the ray's hit, so the terminator is no
//      staircase), at several phases, sizes and directions, all four phases: near the body (thin crescents and their horns among them)
//      and far from it; and how far the point at the disc's middle was from it.
//   2. The averaged phase still integrates to one over every ray's direction.
//   3. Where no body over 2 degrees is up (or by day, or none lit), nothing of it runs: the point's phases to the bit, in doubles and in
//      single floats; the frame's gate exactly nought there; the sun's phases' lines and functions the base's.
//   4. Single floats: the average as the card rounds it stays within a few thousandths of the doubles', thin crescents and far rays
//      among them; and a sliver at the limb, down to and past the least lit share that shows any lit part, is finite in both and taken
//      at the lit part's middle.
//   5. The flare (M2): the lit weight against the sphere's own lit test, the source's lit frame from the air's, the occlusion's lines.
//   6. The frame's numbers make nothing a frame (`cloudLitPhaseAllocOwn.ts`, a dozen fresh processes).
//
// Run: node tools/swg/tests/cloudLitPhase.test.ts
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { LIGHT_NUM, lightLookNumbers, rayPhasesOf, type LightLook } from '../../../src/sky/clouds/cloudLight.ts';
import { CLOUD_LOOK } from '../../../src/sky/clouds/cloudShape.ts';
import { LIT_IN, LIT_LANES, LIT_NUM, LIT_TUNE, litPhasesInto, litWeightOf, writeLitFrame, type Lanes, type LitOps } from '../../../src/sky/clouds/cloudLitPhase.ts';
import { makeAirFrame } from '../../../src/sky/air/airApi.ts';
import { airFlareLights } from '../../../src/sky/night/flareSources.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const text = (p: string): string => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

/** The see-through wave's commit, the moon wave's base. */
const BASE = '9a1a50c02ae2c16c27796a41aea2aeabbeb15662';
const fromBase = (p: string): string | null => {
  try {
    return execFileSync('git', ['show', `${BASE}:${p}`], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n');
  } catch {
    return null;
  }
};
const sha = (s: string): string => createHash('sha1').update(s).digest('hex').slice(0, 12);
/** The phase functions the sun's phases run (`cloudLight.ts`), each sliced from its head to its closing brace, joined. */
const PHASE_FUNCTIONS = ['hgOf', 'draineOf', 'phaseOf', 'rayPhasesOf'];
const phaseFunctionsOf = (t: string): string =>
  PHASE_FUNCTIONS.map((name) => {
    const at = t.indexOf(`export function ${name}<N>(`);
    return at < 0 ? `missing ${name}` : t.slice(at, t.indexOf('\n}\n', at) + 2);
  }).join('\n');
/**
 * The hash of those functions in the base (LF), recorded from it out of git at `BASE`: where git cannot hand it over, today's are held
 * to it.
 */
const PHASE_FUNCTIONS_HASH = 'cd798cbc3fd0';

type V3 = [number, number, number];
const norm = (v: V3): V3 => {
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const newFrame = (): Lanes<number>[] => Array.from({ length: LIT_LANES }, () => ({ x: 0.5, y: 0.5, z: 0.5, w: 0.5 }));

/** The look the game starts with (his 5 micrometres, the spike's most), the rim lobe's share and eccentricity (`CLOUD_LOOK`'s). */
const LOOK = lightLookNumbers();
const RIM_NOW = CLOUD_LOOK.rim;
const RIM_SHARP = CLOUD_LOOK.rimSharp;

/** A body: its middle, the way to its star for a lit share, its size across in degrees; the night (the casting sun 30 degrees down). */
interface Body {
  c: V3;
  L: V3;
  rho: number;
  acrossDeg: number;
  lit: number;
}
function bodyOf(c0: V3, litShare: number, acrossDeg: number, turn = 0): Body {
  const c = norm(c0);
  const ca = 2 * litShare - 1;
  const sa = Math.sqrt(Math.max(0, 1 - ca * ca));
  const side0 = norm(cross(c, [0, 1, 0]));
  const up = cross(side0, c);
  const side: V3 = [0, 1, 2].map((k) => Math.cos(turn) * side0[k] + Math.sin(turn) * up[k]) as V3;
  const L = norm([0, 1, 2].map((k) => -ca * c[k] + sa * side[k]) as V3);
  return { c, L, rho: (acrossDeg * Math.PI) / 360, acrossDeg, lit: litShare };
}
function frameOf(b: Body, F: Lanes<number>[], sunY = -0.5): void {
  const I = LIT_IN;
  I.cx = b.c[0];
  I.cy = b.c[1];
  I.cz = b.c[2];
  I.lx = b.L[0];
  I.ly = b.L[1];
  I.lz = b.L[2];
  I.sizeDeg = b.acrossDeg;
  I.discFill = 1;
  I.sunY = sunY;
  writeLitFrame(F);
}
/** The game's four phases for a ray: the point's (`rayPhasesOf` at the middle), then the game's average over the lit part into them. */
function gamePhases(o: LitOps<number>, look: LightLook<number>, F: Lanes<number>[], b: Body, dir: V3, rimNow = RIM_NOW, rimSharp = RIM_SHARP): { avg: number[]; point: number[] } {
  const point = rayPhasesOf(o, look, o.k(dot(dir, b.c)), o.k(rimNow), o.k(rimSharp), [0, 0, 0, 0]);
  const cells = point.map((v) => o.keep(v));
  litPhasesInto(o, look, F, [o.k(dir[0]), o.k(dir[1]), o.k(dir[2])], o.k(rimNow), o.k(rimSharp), cells);
  return { avg: cells.map((c) => c.get()), point: point.slice() };
}
/**
 * The brute force's points: the visible disc's lit part as rings about its middle, even in angle (the midpoint rule, each ring's weight
 * its solid angle's), each ring's lit stretch of turn solved exactly from the sphere's normal at the ray's hit (the normal t s - D c
 * faces the star where cos(turn) > L.c (D - t cos(theta)) / (t sin(theta) sin(alpha))), so the terminator is no staircase, and each
 * stretch even in turn. The rings are fine enough to lay some 30 across a thin crescent.
 */
function litPointsOf(b: Body): { dirs: Float64Array; wts: Float64Array; n: number; sum: number } {
  const { c, L, rho } = b;
  const lc = dot(L, c);
  let e1 = [0, 1, 2].map((k) => L[k] - lc * c[k]) as V3;
  const sa = Math.sqrt(dot(e1, e1));
  e1 = sa > 1e-12 ? (e1.map((v) => v / sa) as V3) : norm(cross(c, Math.abs(c[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const e2 = cross(c, e1);
  const D = 1 / Math.sin(rho);
  // The crescent's width at its middle (the terminator's place there, seen), for the rings' spacing.
  const ca = -lc;
  const width = ca < 0 && sa > Math.sin(rho) ? rho - Math.atan2(-ca, D - sa) : rho;
  // A whole number of rings to the limb (a ring cut short at the limb would miss the crescent's outer edge, its widest part), some 240
  // across a thin crescent (at a horn 120 hold the truth within a fifth of a per cent of 480's, 30 within a per cent).
  const rings = Math.ceil(Math.max(400, (240 * rho) / width));
  const dth = rho / rings;
  const along = Math.min(rho / 250, (0.02 * Math.PI) / 180);
  const dirs: number[] = [];
  const wts: number[] = [];
  let sum = 0;
  for (let i = 0; i < rings; i++) {
    const th = (i + 0.5) * dth;
    const ct = Math.cos(th);
    const st = Math.sin(th);
    const t = D * ct - Math.sqrt(Math.max(0, 1 - D * D * st * st));
    let half: number;
    if (sa < 1e-12) half = lc < 0 ? Math.PI : 0;
    else {
      const K = (lc * (D - t * ct)) / (t * st * sa);
      half = K <= -1 ? Math.PI : K >= 1 ? 0 : Math.acos(K);
    }
    if (half <= 0) continue;
    const m = Math.max(8, Math.ceil((2 * half * st) / along));
    const w = (st * dth * 2 * half) / m;
    for (let j = 0; j < m; j++) {
      const ph = -half + ((j + 0.5) * 2 * half) / m;
      const cp = Math.cos(ph);
      const sp = Math.sin(ph);
      dirs.push(ct * c[0] + st * (cp * e1[0] + sp * e2[0]), ct * c[1] + st * (cp * e1[1] + sp * e2[1]), ct * c[2] + st * (cp * e1[2] + sp * e2[2]));
      wts.push(w);
      sum += w;
    }
  }
  return { dirs: Float64Array.from(dirs), wts: Float64Array.from(wts), n: wts.length, sum };
}
/** The brute force: the four phases averaged over the lit points. */
function brute(P: ReturnType<typeof litPointsOf>, dir: V3): number[] {
  const acc = [0, 0, 0, 0];
  const out = [0, 0, 0, 0];
  for (let i = 0; i < P.n; i++) {
    rayPhasesOf(LIGHT_NUM, LOOK, dir[0] * P.dirs[3 * i] + dir[1] * P.dirs[3 * i + 1] + dir[2] * P.dirs[3 * i + 2], RIM_NOW, RIM_SHARP, out);
    for (let k = 0; k < 4; k++) acc[k] += out[k] * P.wts[i];
  }
  return acc.map((v) => v / P.sum);
}
/** The least lit share that shows any lit part of a body `rho` (radians) in angular radius: (1 - cos rho) / 2. */
const showsFrom = (rho: number): number => (1 - Math.cos(rho)) / 2;
/** A ray `off` disc radii from the middle, turned `angDeg` from the lit side's way (0 the lit limb, 180 the dark). */
function rayAt(b: Body, off: number, angDeg: number): V3 {
  const lc = dot(b.L, b.c);
  const e1 = norm([0, 1, 2].map((k) => b.L[k] - lc * b.c[k]) as V3);
  const e2 = cross(b.c, e1);
  const a = (angDeg * Math.PI) / 180;
  const th = off * b.rho;
  return norm([0, 1, 2].map((k) => Math.cos(th) * b.c[k] + Math.sin(th) * (Math.cos(a) * e1[k] + Math.sin(a) * e2[k])) as V3);
}

// ---------------------------------------------------------------- 1. against the brute force
{
  const F = newFrame();
  // The worst near the body (within six radii) and far from it (past 135 degrees, where the point at the lit part's middle takes
  // over), by size: each held to the bound the code's note states.
  const near = new Map<number, { worst: number; what: string; rays: number }>();
  const far = new Map<number, { worst: number; what: string }>();
  let darkPointOver = 0;
  let bodies = 0;
  const middles: V3[] = [
    [0.405, 0.855, -0.323],
    [-0.62, 0.3, 0.72],
  ];
  for (const acrossDeg of [3.2, 5.7, 15.2, 30, 40]) {
    const rho = (acrossDeg * Math.PI) / 360;
    for (const lit of [0.017, 0.067, 0.2, 0.42, 0.75, 0.97].filter((l) => l > 1.7 * showsFrom(rho))) {
      const b = bodyOf(middles[bodies % 2], lit, acrossDeg, 0.7 + bodies);
      bodies++;
      frameOf(b, F);
      ok(F[0].w === 1 && F[6].w === 0, `1. a body ${acrossDeg} degrees across, lit ${lit}, at night: the gate stands whole (${F[0].w}), no sliver`);
      const P = litPointsOf(b);
      // The horns: on the limb where the terminator meets it (the limb's turn from the lit way to a horn, cos = -tan(rho) cot(alpha)).
      const ca = 2 * lit - 1;
      const ch = (-Math.tan(rho) * ca) / Math.sqrt(1 - ca * ca);
      const horn = ch > -1 && ch < 1 ? (Math.acos(ch) * 180) / Math.PI : 180;
      const rays: [number, number][] = [
        [0, 0],
        [0.5, 0],
        [0.85, 20],
        [1, 0],
        [1, 90],
        [1.08, 180],
        [0.4, 160],
        [0.7, 250],
        [1.6, 40],
        [3, 120],
        [6, 300],
        [1, horn],
        [0.97, horn],
        [0.97, -horn],
        [1 + (2 * Math.PI) / 180 / rho, horn],
        [0.7, horn / 2],
      ];
      for (const [off, ang] of rays) {
        const dir = rayAt(b, off, ang);
        const g = gamePhases(LIT_NUM, LOOK, F, b, dir);
        const t = brute(P, dir);
        let e = 0;
        for (let k = 0; k < 4; k++) e = Math.max(e, Math.abs(g.avg[k] / t[k] - 1));
        const was = near.get(acrossDeg) ?? { worst: 0, what: '', rays: 0 };
        was.rays++;
        if (e > was.worst) {
          was.worst = e;
          was.what = `lit ${lit}, ${off.toFixed(2)} radii at ${ang.toFixed(0)} deg: ${g.avg[0].toPrecision(5)} against ${t[0].toPrecision(5)}`;
        }
        near.set(acrossDeg, was);
        if (off === 0 && lit <= 0.42) darkPointOver = Math.max(darkPointOver, g.point[0] / t[0]);
      }
      for (const [offDeg, ang] of [
        [140, 30],
        [160, 0],
        [180, 0],
      ]) {
        const dir = rayAt(b, (offDeg * Math.PI) / 180 / rho, ang);
        const g = gamePhases(LIT_NUM, LOOK, F, b, dir);
        const t = brute(P, dir);
        let e = 0;
        for (let k = 0; k < 4; k++) e = Math.max(e, Math.abs(g.avg[k] / t[k] - 1));
        const was = far.get(acrossDeg) ?? { worst: 0, what: '' };
        if (e > was.worst) far.set(acrossDeg, { worst: e, what: `lit ${lit}, ${offDeg} deg off: ${g.avg[0].toPrecision(4)} against ${t[0].toPrecision(4)}` });
        else far.set(acrossDeg, was);
      }
    }
  }
  // Near the body: 16 rays a body (inside, on the crescent, at its horns, on the dark side, at the limb, beside it and off it), each
  // size's worst within the note's bound.
  for (const [acrossDeg, bound] of [
    [3.2, 0.002],
    [5.7, 0.003],
    [15.2, 0.008],
    [30, 0.008],
    [40, 0.008],
  ] as [number, number][]) {
    const w = near.get(acrossDeg) ?? { worst: Infinity, what: 'none', rays: 0 };
    ok(w.worst < bound, `1. a body ${acrossDeg} degrees across: the game's four phases averaged over its lit part are the brute force's (rings some 240 across a thin crescent, each ring's lit stretch solved over a true lit sphere) within ${(w.worst * 100).toFixed(2)}% at ${w.rays} rays within six radii over its phases from lit 0.017 (or the least over 1.7 times its sliver's) to 0.97 (the note's bound ${(bound * 100).toFixed(1)}%; the worst ${w.what})`);
  }
  for (const [acrossDeg, bound] of [
    [3.2, 0.002],
    [5.7, 0.003],
    [15.2, 0.01],
    [30, 0.035],
    [40, 0.06],
  ] as [number, number][]) {
    const w = far.get(acrossDeg) ?? { worst: Infinity, what: 'none' };
    ok(w.worst < bound, `1. past 135 degrees from a body ${acrossDeg} degrees across (the point at its lit part's middle, a few hundredths of a steradian's light, back-scattered) within ${(w.worst * 100).toFixed(2)}% (the note's bound ${(bound * 100).toFixed(1)}%; the worst ${w.what})`);
  }
  ok(darkPointOver > 20, `1. and the point at the disc's middle, today's, put ${darkPointOver.toFixed(0)} times the averaged light at the middle of a crescent (lit 0.42 or less): the round spot over the dark side`);
  // A 15 degree moon's last crescents before its sliver at the limb (lit 0.0095 to 0.011, its lit share 2.2 to 2.5 times the least
  // that shows): its horns within 2% of the truth, where its light is a fortieth of its half moon's.
  let sliverWorst = 0;
  for (const lit of [0.0109, 0.0095]) {
    const b = bodyOf(middles[0], lit, 15.2, 2.1);
    frameOf(b, F);
    const P = litPointsOf(b);
    const ca = 2 * lit - 1;
    const horn = (Math.acos((-Math.tan(b.rho) * ca) / Math.sqrt(1 - ca * ca)) * 180) / Math.PI;
    for (const [off, ang] of [
      [0, 0],
      [1, 0],
      [1, horn],
      [0.97, -horn],
      [3, 120],
    ] as [number, number][]) {
      const dir = rayAt(b, off, ang);
      const g = gamePhases(LIT_NUM, LOOK, F, b, dir);
      const t = brute(P, dir);
      for (let k = 0; k < 4; k++) sliverWorst = Math.max(sliverWorst, Math.abs(g.avg[k] / t[k] - 1));
    }
  }
  ok(sliverWorst < 0.02, `1. a 15 degree moon lit 0.0095 to 0.011 (its last crescents before its sliver at the limb): within ${(sliverWorst * 100).toFixed(2)}% of the truth`);
}

// ---------------------------------------------------------------- 2. it still integrates to one
{
  const F = newFrame();
  for (const [acrossDeg, lit] of [
    [15.2, 0.42],
    [5.7, 0.2],
  ] as [number, number][]) {
    const b = bodyOf([0.405, 0.855, -0.323], lit, acrossDeg, 0.3);
    frameOf(b, F);
    // The rays' directions laid about the body's middle: theta from it, fine within four radii (the spike's edges), coarser beyond.
    const lc = dot(b.L, b.c);
    const e1 = norm([0, 1, 2].map((k) => b.L[k] - lc * b.c[k]) as V3);
    const e2 = cross(b.c, e1);
    let sumAvg = 0;
    let sumPoint = 0;
    let sumOct = 0;
    const near = 4 * b.rho;
    const step = (th: number): number => (th < near ? b.rho / 160 : th < 0.6 ? 0.004 : 0.02);
    let th = 0;
    while (th < Math.PI) {
      const dt = Math.min(step(th), Math.PI - th);
      const mid = th + dt / 2;
      const ring = 2 * Math.PI * Math.sin(mid) * dt;
      const n = mid < near ? 720 : 240;
      for (let j = 0; j < n; j++) {
        const a = (2 * Math.PI * (j + 0.5)) / n;
        const dir = norm([0, 1, 2].map((k) => Math.cos(mid) * b.c[k] + Math.sin(mid) * (Math.cos(a) * e1[k] + Math.sin(a) * e2[k])) as V3);
        const g = gamePhases(LIT_NUM, LOOK, F, b, dir, 0, RIM_SHARP);
        sumAvg += (g.avg[0] * ring) / n;
        sumOct += (g.avg[1] * ring) / n;
        sumPoint += (g.point[0] * ring) / n;
      }
      th += dt;
    }
    ok(Math.abs(sumAvg - 1) < 0.004 && Math.abs(sumOct - 1) < 0.004, `2. a body ${acrossDeg} degrees across, lit ${lit}: the averaged single-scattering phase integrates to ${sumAvg.toFixed(5)} over every ray's direction, the first octave's to ${sumOct.toFixed(5)} (the point's, on the same grid, ${sumPoint.toFixed(5)})`);
  }
}

// ---------------------------------------------------------------- 3. nothing runs where no body over 2 degrees is up, by day, or unlit
/** The operations rounded to single floats, as the card rounds each one. */
const f = Math.fround;
const LIT_F32: LitOps<number> = {
  ...LIT_NUM,
  k: (v) => f(v),
  add: (a, b) => f(a + b),
  sub: (a, b) => f(a - b),
  mul: (a, b) => f(a * b),
  div: (a, b) => f(a / b),
  max: (a, b) => f(Math.max(a, b)),
  min: (a, b) => f(Math.min(a, b)),
  exp: (a) => f(Math.exp(a)),
  sqrt: (a) => f(Math.sqrt(a)),
  mix: (a, b, t) => f(a + f(f(b - a) * t)),
  atan2: (y, x) => f(Math.atan2(y, x)),
  rsqrt: (a) => f(1 / Math.sqrt(a)),
};
/** The look's numbers rounded to single floats, as the card's uniforms hold them. */
const LOOK32 = Object.fromEntries(Object.entries(LOOK).map(([k, v]) => [k, f(v as number)])) as unknown as LightLook<number>;
{
  const F = newFrame();
  const shut: [string, Body, number][] = [
    ['under 2 degrees across (1.99)', bodyOf([0.3, 0.8, 0.5], 0.4, 1.99), -0.5],
    ['by day (the casting sun on the horizon)', bodyOf([0.3, 0.8, 0.5], 0.4, 15.2), 0],
    ['by day (the sun 40 degrees up)', bodyOf([0.3, 0.8, 0.5], 0.4, 15.2), 0.64],
    ['new (no lit share)', bodyOf([0.3, 0.8, 0.5], 0, 15.2), -0.5],
    ['no body (no size handed in)', bodyOf([0.3, 0.8, 0.5], 0.4, 0), -0.5],
  ];
  for (const [what, b, sunY] of shut) {
    frameOf(b, F, sunY);
    ok(F[0].w === 0, `3. the frame's gate is nought ${what}`);
  }
  // With the gate at nought, 20,000 rays in every direction keep the point's four phases to the bit, in doubles and in single floats.
  let differ = 0;
  let seed = 12345;
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let i = 0; i < 20000; i++) {
    const [, b, sunY] = shut[i % shut.length];
    frameOf(b, F, sunY);
    const dir = norm([rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]);
    for (const o of [LIT_NUM, LIT_F32]) {
      const g = gamePhases(o, o === LIT_NUM ? LOOK : LOOK32, F, b, dir);
      for (let k = 0; k < 4; k++) if (!Object.is(g.avg[k], g.point[k])) differ++;
    }
  }
  ok(differ === 0, `3. with the gate at nought (no body over 2 degrees up, by day, none lit), 20,000 rays keep the point's four phases to the bit in doubles and in single floats (${differ} differ): nothing of the average runs`);
  // The sun's phases: their lines in the march and the phase functions they run are the base's, word for word (out of git, or their
  // hash); the rest of `cloudLight.ts` is free to move.
  const march = text('src/sky/clouds/cloudMarch.ts');
  const light = phaseFunctionsOf(text('src/sky/clouds/cloudLight.ts'));
  const lines = ["const phaseRay = (dirB: Any, tag: string): Any[] => rayPhasesOf(LIGHT_NODE, look, dot(dir, dirB), L7.x, L7.y, [0, 0, 0, 0]).map((v: Any, k: number) => float(v).toVar(`swgCloudPh${tag}${k}`));", "const phS = phaseRay(n.sunDir, 'S');", "const phS2 = phaseRay(n.sun2Dir, 'S2');", "const phM = phaseRay(n.moonDir, 'M');", "const Ls = mix(lS, vec3(lsY), L11.y).add(lit(n.moonDir, n.moonTop, phM, 'M').mul(L11.w)).toVar('swgCloudLs');"];
  const baseMarch = fromBase('src/sky/clouds/cloudMarch.ts');
  const baseLightText = fromBase('src/sky/clouds/cloudLight.ts');
  const baseLight = baseLightText === null ? null : phaseFunctionsOf(baseLightText);
  ok(lines.every((l) => march.split(l).length === 2) && (baseMarch === null || lines.every((l) => baseMarch.split(l).length === 2)), `3. the march's phase lines (the sun's, the second sun's, the moon's point and where the moon's light reads it) stand once each, word for word${baseMarch ? ', as in the base out of git' : ''}`);
  const lightHash = sha(light);
  ok(!light.includes('missing') && (baseLight === null ? lightHash === PHASE_FUNCTIONS_HASH : light === baseLight), `3. the phase functions the sun's phases run (\`cloudLight.ts\`' ${PHASE_FUNCTIONS.join(', ')}: the droplets' phase and the octaves' blend) are the base's to the character (${baseLight === null ? `git cannot answer: their hash ${lightHash}, recorded from the base` : 'out of git'}): the sun's phases are their own`);
  // The one new line in the march: the average over the moon's point phases, right after them, and nothing else of the wave reads them.
  const call = "litPhasesInto(LIT_NODE, look, LP, [dir.x, dir.y, dir.z], L7.x, L7.y, phM.map((v: Any) => ({ get: () => v, set: (w: Any) => v.assign(w) })));";
  const at = march.indexOf("const phM = phaseRay(n.moonDir, 'M');");
  ok(march.split(call).length === 2 && march.indexOf(call) > at && march.indexOf(call) < march.indexOf("const cL = dot(dir, Ldir).toVar('swgCloudCL');") && (march.match(/litPhasesInto\(/g) ?? []).length === 1, "3. the march hands the moon's point phases to `litPhasesInto` once, right after it works them, and before anything reads them");
  ok(/when: \(x, body\) => If\(float\(x\)\.greaterThan\(0\), body\),/.test(march) && /repeat: \(n, body\) => Loop\(\{ start: int\(0\), end: int\(n\), type: 'int', condition: '<', name: 'lv' \}, \(\) => body\(\)\),/.test(march), "3. on the card the gate is a branch on the uniform (`If`) and the outline a counted loop: at a gate of nought the average's lines are not run");
  const lit = text('src/sky/clouds/cloudLitPhase.ts');
  const body = lit.slice(lit.indexOf('export function litPhasesInto<N>('), lit.indexOf('\n}\n', lit.indexOf('export function litPhasesInto<N>(')));
  ok(/\{\n {2}const gate = F\[0\]\.w;\n {2}o\.when\(gate, \(\) => \{/.test(body) && body.trimEnd().endsWith('});'), '3. every line of `litPhasesInto` stands inside its gate (`o.when(gate, ...)`, its first statement, closing it)');
  ok(/u\.lp\.map\(\(x\) => g\(x\)\)/.test(march) && /writeLitFrame\(u\.lp\);/.test(march) && !/uniformArray\([^)]*lp/.test(march), "3. the frame's seven records are the render group's uniforms (no array, no binding of their own), written once a frame by `writeLitFrame`");
}

// ---------------------------------------------------------------- 4. single floats, and the sliver at the limb
{
  const F = newFrame();
  const F32 = newFrame();
  /** The doubles' and the single floats' four phases for a ray, the frame rounded to single floats as the card's uniforms hold it. */
  const both = (b: Body, dir: V3): { d: number[]; s: number[] } => {
    for (let i = 0; i < LIT_LANES; i++) Object.assign(F32[i], { x: f(F[i].x), y: f(F[i].y), z: f(F[i].z), w: f(F[i].w) });
    return { d: gamePhases(LIT_NUM, LOOK, F, b, dir).avg, s: gamePhases(LIT_F32, LOOK32, F32, b, [f(dir[0]), f(dir[1]), f(dir[2])]).avg };
  };
  // Thin crescents and far rays among them: a small, thin crescent far from the ray is where a fan from the plane's middle lost its
  // figures (its long slivers' sum cancelling to the few thousandths left: a 3.2 degree moon lit 0.01 was 14% out at 90 degrees).
  // (Two bounds: over 2.5 times the least lit share that shows, and from the sliver's window to there, where its light is a
  // thousandth or so of its half moon's.)
  const worst = [0, 0];
  const worstAt = ['', ''];
  let rays = 0;
  for (const acrossDeg of [2.1, 3.2, 5.7, 15.2, 30, 40]) {
    const rho = (acrossDeg * Math.PI) / 360;
    for (const lit of [0.9, 0.5, 0.15, 0.067, 0.02, 0.01, 2.5 * showsFrom(rho), 1.7 * showsFrom(rho)].filter((l) => l >= 1.7 * showsFrom(rho))) {
      const j = lit >= 2.5 * showsFrom(rho) ? 0 : 1;
      const b = bodyOf([0.405, 0.855, -0.323], lit, acrossDeg, 1.1 + lit);
      frameOf(b, F);
      for (const [off, ang] of [
        [0, 0],
        [0.02, 0],
        [0.99, 0],
        [1.0, 95],
        [0.5, 180],
        [2.5, 60],
        [8, 200],
        [30, 10],
        [(60 * Math.PI) / 180 / rho, 45],
        [(90 * Math.PI) / 180 / rho, 100],
        [(130 * Math.PI) / 180 / rho, 0],
      ] as [number, number][]) {
        const { d, s } = both(b, rayAt(b, off, ang));
        rays++;
        for (let k = 0; k < 4; k++) {
          const e = Math.abs(s[k] / d[k] - 1);
          if (!(e <= worst[j])) {
            worst[j] = e;
            worstAt[j] = `${acrossDeg} deg, lit ${lit.toPrecision(3)}, ${off.toFixed(1)} radii at ${ang} deg, phase ${k}`;
          }
        }
      }
    }
  }
  ok(worst[0] < 3e-3 && worst[1] < 6e-3, `4. every operation rounded to a single float as the card rounds it, the average stays within ${(worst[0] * 100).toFixed(3)}% of the doubles' at a lit share over 2.5 times the least that shows any lit part (worst ${worstAt[0]}) and ${(worst[1] * 100).toFixed(3)}% from 1.7 times it (worst ${worstAt[1]}), at ${rays} rays (bodies 2.1 to 40 degrees, lit 0.9 down, rays from the middle to 130 degrees off)`);
  // The sliver at the limb: from under the least lit share that shows any lit part (the outline's sums nought over nought there) up
  // past the sliver's window, every phase finite in doubles and single floats; at or under `sliverFrom` times it every ray takes the
  // point at the lit part's middle, exactly (no outline is summed), and past `sliverTo` none does.
  let bad = 0;
  let badAt = '';
  let sliverWrong = 0;
  let sliverWorst = 0;
  for (const acrossDeg of [2.1, 3.2, 5.7, 15.2, 30, 40]) {
    const rho = (acrossDeg * Math.PI) / 360;
    for (const share of [0.5, 0.999, 1.002, 1.02, 1.1, 1.25, 1.35, 1.6, 1.8, 2.1, 2.5]) {
      const lit = share * showsFrom(rho);
      const b = bodyOf([0.3, 0.8, 0.5], lit, acrossDeg, 0.4);
      frameOf(b, F);
      const want = share <= LIT_TUNE.sliverFrom ? 1 : share >= LIT_TUNE.sliverTo ? 0 : -1;
      if (want >= 0 && F[6].w !== want) sliverWrong++;
      for (const [off, ang] of [
        [0, 0],
        [1, 0],
        [0.97, 60],
        [3, 200],
        [(90 * Math.PI) / 180 / rho, 100],
        [(130 * Math.PI) / 180 / rho, 0],
      ] as [number, number][]) {
        const dir = rayAt(b, off, ang);
        const { d, s } = both(b, dir);
        if (![...d, ...s].every(Number.isFinite)) {
          bad++;
          badAt = `${acrossDeg} deg at ${share} times the least that shows, ${off.toFixed(1)} radii`;
          continue;
        }
        for (let k = 0; k < 4; k++) sliverWorst = Math.max(sliverWorst, Math.abs(s[k] / d[k] - 1));
        if (want === 1) {
          // The point at the lit part's middle, as the far rays take it, eased in by the gate as the average is.
          const m: V3 = [F[6].x, F[6].y, F[6].z];
          const mid = gamePhases(LIT_NUM, LOOK, F, { ...b, c: m }, dir).point;
          const g = F[0].w;
          const pt = gamePhases(LIT_NUM, LOOK, F, b, dir).point;
          for (let k = 0; k < 4; k++) if (Math.abs(d[k] - (pt[k] + (mid[k] - pt[k]) * g)) > 1e-12 * Math.abs(d[k]) + 1e-15) sliverWrong++;
        }
      }
    }
  }
  ok(bad === 0, `4. a sliver at the limb, from under the least lit share that shows any lit part to twice it, bodies 2.1 to 40 degrees: every phase finite in doubles and single floats (${bad} not${bad ? `: ${badAt}` : ''})`);
  ok(sliverWrong === 0 && sliverWorst < 1e-2, `4. under ${LIT_TUNE.sliverFrom} times the least that shows every ray takes the point at the lit part's middle and past ${LIT_TUNE.sliverTo} times none does (${sliverWrong} wrong); the single floats within ${(sliverWorst * 100).toFixed(3)}% of the doubles there (the most in the window's eased part, where the body sends a thousandth or so of its half moon's light)`);
}

// ---------------------------------------------------------------- 5. the flare (M2)
{
  // The lit weight against the sphere's own lit test (the normal at the place, seen flat, facing the star): one past the eased edge
  // inside the lit part, nought past it outside, a half on the edge, for 20,000 places over every phase.
  let wrong = 0;
  let seed = 777;
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let i = 0; i < 20000; i++) {
    const r = Math.sqrt(rnd()) * 0.999;
    const a = rnd() * 2 * Math.PI;
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    const t = rnd() * 2 * Math.PI;
    const lx = Math.cos(t);
    const ly = Math.sin(t);
    const k = rnd() * 2 - 1;
    const w = litWeightOf(LIT_NUM, x, y, lx, ly, k);
    // The sphere: cos(alpha) = -k; the place's normal (u along the lit way, v across, toward us) faces the star where
    // u sin a + w cos a > 0.
    const u = x * lx + y * ly;
    const v = y * lx - x * ly;
    const wz = Math.sqrt(Math.max(0, 1 - u * u - v * v));
    const ca = -k;
    const sa = Math.sqrt(1 - ca * ca);
    const lit = u * sa + wz * ca;
    const edge = k * Math.sqrt(Math.max(0, 1 - v * v));
    const far = Math.abs(u - edge) > LIT_TUNE.flareEdge / 2 + 1e-9;
    if (far && (lit > 0 ? w !== 1 : w !== 0)) wrong++;
    if (!(w >= 0 && w <= 1)) wrong++;
  }
  ok(wrong === 0, `5. the flare's lit weight is the sphere's own lit test past its eased edge (${LIT_TUNE.flareEdge} of the radius), over 20,000 places of every phase (${wrong} wrong)`);
  // The night slot hands its body's own disc and its way to its star in, under an applied system alone.
  const fr = makeAirFrame();
  const out = [0, 1].map(() => ({ dir: new THREE.Vector3(0, 1, 0), color: new THREE.Color(1, 1, 1), alpha: 0, discRadius: 0, glowRadius: 0, weight: 0, star: false, skyDistance: Infinity, veil: 0, litRadius: -0.5, litWay: new THREE.Vector3(0.5, 0.5, 0.5) }));
  const discs: Parameters<typeof airFlareLights>[2] = { sunRadius: 0.0047, sunGlow: 0.03, sun2: false, sun2Radius: 0.004, sun2Glow: 0.02, sun2Weight: 0.5, moon: true, moonRadius: 0.02, moonGlow: 0.07 };
  fr.moonDir.set(0.405, 0.855, -0.323).normalize();
  fr.lightDir.copy(fr.moonDir);
  fr.sunDir.set(0, -0.5, 0.866);
  fr.moonHere.setRGB(3e-6, 3e-6, 1.5e-6);
  fr.nightShare = 0.6;
  fr.nightSizeDeg = 15.19;
  fr.nightDiscFill = 1;
  fr.nightLit.set(0.6, -0.2, 0.77).normalize();
  airFlareLights(out, fr, discs);
  const want = Math.atan(Math.tan((15.19 * Math.PI) / 360));
  ok(Math.abs((out[0].litRadius ?? 0) - want) < 1e-12 && out[0].litWay.equals(fr.nightLit), `5. at night under an applied system the flare's night slot hands in its body's own disc (${(((out[0].litRadius ?? 0) * 360) / Math.PI).toFixed(2)} degrees across) and its way to its star`);
  fr.nightSizeDeg = 0;
  airFlareLights(out, fr, discs);
  ok(out[0].litRadius === 0, "5. with no applied system (SWG's own moon) it hands in none, and the flare reads as before");
  fr.lightDir.set(0, 1, 0);
  fr.sunDir.set(0, 0.9, 0.43).normalize();
  fr.nightSizeDeg = 15.19;
  airFlareLights(out, fr, discs);
  ok(out[0].litRadius === 0, '5. by day the sun\'s slot hands in none: the sun\'s flare reads as before');
  // The occlusion's lines: the lit part's read only where the source hands its disc in and the march drew, the seen gate after the cloud
  // there alone (times one elsewhere), and the read of the cloud at the source's centre and its sheets left as they stood.
  const g = text('src/sky/night/gpuFlare.ts');
  ok(g.includes("const litOn = sl.x.greaterThan(0.5).and(marching.greaterThan(0.5));") && g.includes('If(litOn.and(litW.greaterThan(1e-3)), () => {\n        clear.assign(litT.div(litW));\n      });') && g.includes('const seen = smoothstep(band.x, max(band.y, band.x.add(1e-3)), shown.mul(select(litOn, clear, float(1))));') && g.includes('const shown = pick(slot, [radiance.x, radiance.y]).mul(eyeExposureNode()).mul(band.z);') && g.includes('clear.assign(select(marching.greaterThan(0.5), clamp(cloudT, 0, 1), sheets));'), "5. the occlusion reads the trace over the body's lit part and gates its seen light after the cloud only where the body's disc is handed in and the march drew; elsewhere its lines and their numbers are the base's (a factor of one)");
  ok(/const lw = float\(litWeightOf\(LIT_NODE, w\.x, w\.y, sl\.y, sl\.z, sl\.w\)\)\.toVar\('swgFlareLitWeight'\);/.test(g), "5. the occlusion's taps over the lit part are weighed by `litWeightOf` itself, over the card's operations");
  const lf = text('src/core/fx/lensFlare.ts');
  ok(lf.includes('srcLit[i].set(s.on ? s.litPx : 0, s.litX, s.litY, s.litK);') && lf.includes("uSourceLit: { value: vec4s(MAX_FLARE_SOURCES) },"), "5. the pass hands each source's own disc (pixels), its lit side's way on the screen and `k` to the occlusion, nought pixels where the source hands none in");
  // The pass's own lines for a source's lit frame on the screen (`lensFlare.ts` cannot be loaded here: its class takes a parameter
  // property), run as written over a camera, against the lit side's way found by projecting the body's middle and a point a hair toward
  // its lit side through the same camera, in the pass's pixels (y up).
  const from = lf.indexOf('const lw = L.litWay;');
  const to = lf.indexOf('} else s.litPx = 0;', from);
  const block = lf.slice(from, to + '} else s.litPx = 0;'.length);
  const { discPixels } = await import('../../../src/core/fx/flareMath.ts');
  const runBlock = new Function('s', 'L', 'ctx', 'LIT_C', 'LIT_E', 'discPixels', block) as (s: Record<string, number>, L: unknown, ctx: unknown, c: THREE.Vector3, e: THREE.Vector3, d: typeof discPixels) => void;
  let worstWay = 0;
  let worstPx = 0;
  for (let i = 0; i < 400; i++) {
    const cam = new THREE.PerspectiveCamera(40 + (i % 5) * 10, 16 / 9, 0.1, 1000);
    cam.position.set(0, 0, 0);
    const body = norm([Math.sin(i * 0.37) * 0.5, 0.4 + 0.5 * Math.abs(Math.cos(i * 0.21)), -1]);
    cam.lookAt(new THREE.Vector3(body[0] + 0.1 * Math.sin(i), body[1] + 0.1 * Math.cos(i * 1.3), body[2]));
    cam.updateMatrixWorld(true);
    const H = 864;
    const W = 1536;
    const tanHalf = new THREE.Vector2(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect, Math.tan((cam.fov * Math.PI) / 360));
    const lit = 0.05 + 0.9 * ((i * 0.618) % 1);
    const b = bodyOf(body, lit, 10 + (i % 7) * 3, i * 0.9);
    const Lrec = { dir: new THREE.Vector3(...b.c), litWay: new THREE.Vector3(...b.L), litRadius: b.rho };
    const s = { litPx: 0.5, litX: 0.5, litY: 0.5, litK: 0.5 };
    runBlock(s, Lrec, { view: cam.matrixWorldInverse, tanHalfFov: tanHalf, height: H }, new THREE.Vector3(), new THREE.Vector3(), discPixels);
    const px = (d: V3): [number, number] => {
      const v = new THREE.Vector3(...d).add(cam.position).project(cam);
      return [((v.x + 1) / 2) * W, ((v.y + 1) / 2) * H];
    };
    const lc = dot(b.L, b.c);
    const e1 = norm([0, 1, 2].map((k) => b.L[k] - lc * b.c[k]) as V3);
    const p0 = px(b.c);
    const p1 = px(norm([0, 1, 2].map((k) => b.c[k] + 1e-5 * e1[k]) as V3));
    const dl = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const way = Math.hypot(s.litX - (p1[0] - p0[0]) / dl, s.litY - (p1[1] - p0[1]) / dl);
    worstWay = Math.max(worstWay, way);
    worstPx = Math.max(worstPx, Math.abs(s.litPx - discPixels(b.rho, tanHalf.y, H)) + Math.abs(s.litK - lc));
  }
  ok(worstWay < 1e-4 && worstPx < 1e-9, `5. the pass's lines put each source's lit side on the screen where the camera projects it (400 cameras and bodies: its way within ${worstWay.toExponential(1)}), its own disc in pixels and \`k\` as the body's own`);
}

// ---------------------------------------------------------------- 6. nothing made a frame
{
  const file = fileURLToPath(new URL('./cloudLitPhaseAllocOwn.ts', import.meta.url));
  const run = (): Promise<{ frames: number; made: number; scavenges: number; on: number }> =>
    new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', file], { stdio: ['ignore', 'pipe', 'pipe'] });
      let outText = '';
      let err = '';
      child.stdout.on('data', (d) => (outText += d));
      child.stderr.on('data', (d) => (err += d));
      child.on('close', (code) => {
        if (code !== 0) return reject(new Error(`the allocation child exited ${code}: ${err.trim().split('\n').pop()}`));
        try {
          resolve(JSON.parse(outText.trim().split('\n').pop() ?? ''));
        } catch {
          reject(new Error(`the allocation child printed nothing that reads: ${outText}`));
        }
      });
    });
  const all: { frames: number; made: number; scavenges: number; on: number }[] = [];
  for (let wave = 0; wave < 2; wave++) all.push(...(await Promise.all(Array.from({ length: 6 }, () => run()))));
  for (let i = 0; i < all.length; i++) {
    const a = all[i];
    ok(a.on > 0 && a.scavenges === 0 && Math.max(0, a.made) / a.frames < 0.05, `6. process ${i + 1} of 12: the frame's numbers (\`writeLitFrame\`, the body turning through its phases, sizes and the night's edge; its gate open on ${a.on} frames) make ${Math.max(0, a.made)} bytes over ${a.frames} frames with no collection`);
  }
}

console.log(`\ncloudLitPhase: ${checks} checks passed`);
