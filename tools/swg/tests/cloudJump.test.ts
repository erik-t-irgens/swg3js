// The empty-air jump (pass 3, the brief "Rays skip empty air", 3 December; `src/sky/clouds/cloudJump.ts`). Every check runs the game's
// own code; the comparison with the build before holds to the numbers recorded from that build (`cloudJumpBase.ts`: the three layers'
// commit, whose picture the trunk keeps; it lives only on the experiment's branch, so its numbers were recorded once rather than have
// every machine fetch that branch).
//   1. the landing: the march takes its own steps dry over the proven air, each by the very expressions its step takes (the even
//      step, or `farStepOf` by the steps left, the sample's share into it), each counted as the step it is, so it lands on the step the
//      march without the jump reaches, at the same index; over random rays the dry steps (the game's `farStepOf`) never land a sample
//      past the proven end, stop at the last that fits, and leave every later step the very step that march takes;
//   2. the borders: every texel a read can touch (the near ring's bilinear, the far ring's B-spline, the cut's and the storm slice's far
//      bilinear) from a place in a cell, nudged as `jumpCellOf` nudges it and warped up to `JUMP_WARP_MOST`, is gathered into that cell;
//   3. conservative: over random maps (low layers, high layers, storm layers and storm decks with a storm slice; written whole and then in
//      parts as the card writes them, each slot reset before its rows), gathered by the card's rules and bounded by `jumpBoundOf`, and over
//      random rays walked as the march walks them (`jumpFreeOf`, `jumpZoneOf`, `jumpCellOf`, `jumpLayerOf`), every point every jump
//      crosses, sampled every 25 m with the reads' own weights and a random warp, holds no cloud and no cover met: the cut's threshold one
//      through the game's own place wiring (`recipePlaceWiredOf` with a storm's core, `recipeCutWiredOf`), every layer the cut's, a layer
//      at the high deck's heights too;
//   4. off is the build before's: the skip, always on, with the slots not yet valid or the warp past the borders, every uniform
//      `writeDials`, the reach and `writeWayInto` write is the recorded build's at its most steps to the bit (the jump's lane its 0.5;
//      t0.x, the steps' lane in the recorded build and the tile's shift now, and t11.z, nought there and the steady samples' reach now,
//      aside and held to their dials; the starts moved since held at the recorded ones; the four lanes the droplets' light took held to
//      its fit instead); with its slots valid the jump's lane alone moves;
//   5. the card's wiring as text where only the card holds it: the march tests the air at a step's head, on every fourth step, before the
//      step's own end and its rule, under its lane, in the program with the jump alone (the program without it has none of it); the walk
//      and the landing call the shared functions; the map's computes gather, reset and bound with them, and are warmed with the map's;
//      they store the texel function's own answers and gather after; and the light's phases are worked once a ray from one record,
//      before any line the two programs differ by, so the march with the skip and without it read the same phases.
//
// Run: node tools/swg/tests/cloudJump.test.ts
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { REPO } from './airTrees.ts';
import { JUMP_BASE } from './cloudJumpBase.ts';
import { BORDER_LANES, DEEP_LANES, DROPLET_LANES, FAR_LANES, MOON_LANES, glowOfTwo, leanStartsHeld } from './leanLanes.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');

// (The build before the jump is no longer loaded out of git: its numbers are recorded, `cloudJumpBase.ts`.)
const NEW = join(REPO, 'src');
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [NEW], packageBase: join(REPO, 'package.json') } });
const load = async (base: string, path: string): Promise<Any> => await import(pathToFileURL(join(base, path)).href);

const J = await load(NEW, 'sky/clouds/cloudJump.ts');
const TU = await load(NEW, 'sky/clouds/cloudTune.ts');
const SH = await load(NEW, 'sky/clouds/cloudShape.ts');
const LY = await load(NEW, 'sky/clouds/cloudLayers.ts');
const RC = await load(NEW, 'sky/clouds/cloudRecipe.ts');
const MA = await load(NEW, 'sky/clouds/cloudMarch.ts');
const O = J.JUMP_NUM;

/** A seeded generator (mulberry32), so a failure is found again. */
function rngOf(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------------------------------------ 1. the landing
{
  // The march's dry landing is its own step, written with the same calls on the same numbers (the even step `ds` in the even part,
  // `farStepOf` past it by the steps left, the sample `select(far, jit, steadyShareOf(...))` of the step into it: the far fraction, or
  // the start share (the tile's, `tileShareOf`) faded by where the step starts), each dry step counted as the step it is (`skipped`),
  // so the step's index along the ray, `cs`, is the loop's plus the dry steps. Over the step's own text and the dry step's, with the
  // dry names read as the step's (`lenD` as `len`, `leadD` as `lead`, `farD` as `far`, its index `k` as `cs`).
  const m = src('src/sky/clouds/cloudMarch.ts');
  const loop = m.slice(m.indexOf("Loop({ start: int(0), end: int(kept !== null ? KEPT_STEPS_MOST : CLOUD_STEPS_MOST + FAR_STEPS_MOST), type: 'int', condition: '<', name: 'cs' }"));
  const dry = loop.slice(loop.indexOf("name: 'jd'"), loop.indexOf("const cs = jump ? int(csL.add(skipped)).toVar('swgCloudCs') : csL;"));
  const stepText = loop.slice(loop.indexOf('const far = cs.greaterThanEqual(steps);'), loop.indexOf('dsNow.assign(len);') + 'dsNow.assign(len);'.length);
  const asStep = dry.replace(/lenD/g, 'len').replace(/leadD/g, 'lead').replace(/farD/g, 'far').replace(/\bk\b/g, 'cs');
  const parts = [
    'const far = cs.greaterThanEqual(steps);',
    "const len = float(ds).toVar('swgCloud",
    'len.assign(farStepOf(JUMP_NODE, t.add(rest), T0.w, T14.y, T14.z, dsNow, T14.w, endT, float(steps.add(farN).sub(cs))));',
    'const lead = len.mul(select(far, jit, steadyShareOf(JUMP_NODE, startAt, t.add(rest), T11.z))).toVar(',
  ];
  ok(parts.every((p) => stepText.includes(p) && asStep.includes(p)), "the dry step's length and its sample's share are the step's own (the same calls on the same numbers: the landing is the march's step to the bit)");
  ok(/t\.addAssign\(rest\.add\(lead\)\);\s*rest\.assign\(len\.sub\(lead\)\);\s*dsNow\.assign\(len\);/.test(stepText) && /const tn = t\.add\(rest\.add\(lead\)\)\.toVar\('swgCloudDryT'\);[\s\S]*?t\.assign\(tn\);\s*rest\.assign\(len\.sub\(lead\)\);\s*dsNow\.assign\(len\);\s*skipped!\.addAssign\(1\);/.test(asStep), 'a dry step moves the ray, the rest of its step and the step before as the step does, and is counted');
  ok(/const k = int\(csL\.add\(skipped\)\)\.toVar\('swgCloudDryK'\);\s*If\(k\.greaterThanEqual\(steps\.add\(farN\)\), \(\) => \{\s*Break\(\);/.test(dry) && /If\(tn\.greaterThanEqual\(jr\.x\), \(\) => \{\s*Break\(\);/.test(dry), "a dry step is taken only while the ray has steps left and its sample stands strictly inside the proven air (the proven end itself is marched: a walk that proves nothing answers the ray's own place)");
  // Over numbers: the march's own steps (the game's `farStepOf`) along random rays, marched whole and with the jump's landing over random
  // proven stretches (tested on every fourth step of the loop, as the card does), the landing's steps land on the march's, one for one.
  const R = rngOf(11);
  const O2 = J.JUMP_NUM;
  let rays = 0;
  let jumps = 0;
  let dried = 0;
  let bare = 0;
  let heldRays = 0;
  let wrong = '';
  for (let k = 0; k < 4000 && !wrong; k++) {
    const steps = 32 + Math.floor(R() * 225);
    const farN = Math.floor(R() * 129);
    const ds = 5 + R() * 60;
    // One ray in eight at share nought (the fill-in's first tile place, or his start-share dial at nought): its first sample stands on
    // the ray's own place.
    const startAt = k % 8 === 0 ? 0 : R();
    const jit = R();
    const grow = 0.005 + R() * 0.04;
    const near = 200 + R() * 800;
    const farStep = 900 + R() * 4000;
    const growth = 0.05 + R() * 0.3;
    // The steady samples' reach (the game's `steadyShareOf`, by where each even step starts), nought on one ray in four (the march
    // before them), else up to its 300 m; and one ray in three entered within 400 m of the lens, where the reach and its fade fall on
    // the ray's first steps. (The start share above stands for any the tiles' turn hands the leads: section 2c of `cloud2016.test.ts`.)
    const steady = k % 4 === 0 ? 0 : R() * 300;
    const tEnter = k % 3 === 0 ? R() * 400 : R() * 20000;
    const endT = tEnter + steps * ds + R() * 120000;
    // The march without the jump: every step, its sample place, until the steps run out.
    const base: number[] = [];
    {
      let t = tEnter;
      let rest = 0;
      let dsNow = ds;
      for (let cs = 0; cs < steps + farN; cs++) {
        const far = cs >= steps;
        const len = far ? TU.farStepOf(O2, t + rest, grow, near, farStep, dsNow, growth, endT, steps + farN - cs) : ds;
        const lead = len * (far ? jit : TU.steadyShareOf(O2, startAt, t + rest, steady));
        t += rest + lead;
        rest = len - lead;
        dsNow = len;
        base.push(t);
      }
    }
    // The same ray with the jump: at the loop's every fourth step, a proven stretch from here (a random one, or none), the dry steps over
    // it, then the step itself; every sample place (the marched ones and the dry ones) by its index along the ray.
    const got = new Float64Array(steps + farN).fill(NaN);
    const dryAt = new Uint8Array(steps + farN);
    {
      let t = tEnter;
      let rest = 0;
      let dsNow = ds;
      let skipped = 0;
      let jumpAt = 0;
      for (let csL = 0; csL < steps + farN; csL++) {
        if (csL % J.JUMP_EVERY === 0 && t >= jumpAt && csL + skipped < steps + farN && R() < 0.5) {
          // A walk from inside cloud proves nothing and answers its own start (one landing in four).
          const proven = R() < 0.25 ? t : t + R() * R() * 30000;
          if (proven === t && csL === 0 && TU.steadyShareOf(O2, startAt, t + rest, steady) === 0) bare++;
          jumpAt = proven + R() * 2000;
          jumps++;
          for (let n = 0; n < steps + farN; n++) {
            const kk = csL + skipped;
            if (kk >= steps + farN) break;
            const far = kk >= steps;
            const len = far ? TU.farStepOf(O2, t + rest, grow, near, farStep, dsNow, growth, endT, steps + farN - kk) : ds;
            const lead = len * (far ? jit : TU.steadyShareOf(O2, startAt, t + rest, steady));
            const tn = t + (rest + lead);
            if (tn >= proven) break;
            t = tn;
            rest = len - lead;
            dsNow = len;
            got[kk] = t;
            dryAt[kk] = 1;
            skipped++;
            dried++;
            if (t >= proven) wrong ||= `ray ${k}: a dry sample at ${t}, at or past the proven end ${proven}`;
          }
        }
        const cs = csL + skipped;
        if (cs >= steps + farN) break;
        const far = cs >= steps;
        const len = far ? TU.farStepOf(O2, t + rest, grow, near, farStep, dsNow, growth, endT, steps + farN - cs) : ds;
        const lead = len * (far ? jit : TU.steadyShareOf(O2, startAt, t + rest, steady));
        t += rest + lead;
        rest = len - lead;
        dsNow = len;
        got[cs] = t;
      }
    }
    if (steady > 0 && tEnter < steady) heldRays++;
    rays++;
    for (let i = 0; i < base.length && !wrong; i++) if (!Object.is(got[i], base[i])) wrong = `ray ${k}: step ${i} (${dryAt[i] ? 'dry' : 'marched'}) at ${got[i]} where the march's stands at ${base[i]}`;
  }
  ok(wrong === '' && jumps > 1000 && dried > 10000 && bare > 20 && heldRays > 200, `over ${rays} random rays (${jumps} landings, ${dried} dry steps, ${bare} that proved nothing on a first step at share nought, ${heldRays} entered within the steady samples' reach) every step of the ray, dry or marched, stands where the march without the jump puts the step of the same index, to the bit, and no dry sample stands at or past its proven end${wrong ? `: ${wrong}` : ''}`);
}

// ------------------------------------------------------------------------------------------------ 2. the borders
const RINGS = LY.CLOUD_MAP_RINGS;
const FADE0 = (RINGS.near.span / 2) * 0.9;
const HALFN = RINGS.near.span / 2;
const HALFF = RINGS.far.span / 2;
const ax = new Int32Array(2);
/** Whether texel index `i` along one axis is gathered into cell `c` (both wrapped). */
const inCell = (i: number, c: number, g: Any): boolean => {
  J.jumpAxisCellsOf(((i % g.size) + g.size) % g.size, g, ax);
  for (let k = 0; k < ax[1]; k++) if (J.jumpWrapOf(ax[0] + k, g.cells) === J.jumpWrapOf(c, g.cells)) return true;
  return false;
};
{
  const R = rngOf(23);
  let misses = 0;
  let reads = 0;
  for (const nearRing of [true, false]) {
    const g = nearRing ? J.JUMP_GRID.near : J.JUMP_GRID.far;
    const texel = (nearRing ? RINGS.near.span : RINGS.far.span) / g.size;
    for (let k = 0; k < 20000; k++) {
      // A read place's coordinate in the ring's texels (its cell's), nudged out of the cell as `jumpCellOf` may leave it, and warped.
      const cell = Math.floor(R() * g.cells * 3) - g.cells;
      const nudge = (R() - 0.5) * 2 * 2e-5 * g.cell;
      const c0 = (cell + R()) * g.cell + nudge;
      const c = c0 + ((R() * 2 - 1) * J.JUMP_WARP_MOST) / texel;
      // The texels each read rule touches: bilinear (near, and the far ring's single taps), the far ring's B-spline (four each way).
      const i0 = Math.floor(c);
      const touched = nearRing ? [i0, i0 + 1] : [i0 - 1, i0, i0 + 1, i0 + 2];
      for (const i of touched) {
        reads++;
        if (!inCell(i, cell, g)) misses++;
      }
    }
  }
  ok(misses === 0, `every texel a read from a cell touches (${reads} over both rings: bilinear and B-spline, nudged and warped to ${J.JUMP_WARP_MOST} m) is gathered into that cell`);
}

// ------------------------------------------------------------------------------------------------ 3. conservative
const CB = LY.CLOUD_TYPES.indexOf('cumulonimbus');
const TYPES = LY.CLOUD_TYPES.length;
/** The face's far ring B-spline read (`readF`: four bilinear taps, the cubic B-spline over four texels each way), of one channel set. */
function bspline(arr: Float32Array, N: number, c: number, cz: number, ch: number, out: Float64Array): void {
  const i0 = Math.floor(c);
  const j0 = Math.floor(cz);
  const fx = c - i0;
  const fz = cz - j0;
  const wOf = (f: number): number[] => [(-f * f * f + 3 * f * f - 3 * f + 1) / 6, (3 * f * f * f - 6 * f * f + 4) / 6, (-3 * f * f * f + 3 * f * f + 3 * f + 1) / 6, (f * f * f) / 6];
  const wx = wOf(fx);
  const wz = wOf(fz);
  for (let q = 0; q < ch; q++) out[q] = 0;
  for (let b = 0; b < 4; b++) {
    for (let a = 0; a < 4; a++) {
      const i = (((i0 - 1 + a) % N) + N) % N;
      const j = (((j0 - 1 + b) % N) + N) % N;
      const w = wx[a] * wz[b];
      for (let q = 0; q < ch; q++) out[q] += w * arr[(j * N + i) * ch + q];
    }
  }
}
/** A bilinear read (the sampler's, repeating), of one channel set. */
function bilinear(arr: Float32Array, N: number, c: number, cz: number, ch: number, out: Float64Array): void {
  const i0 = Math.floor(c);
  const j0 = Math.floor(cz);
  const fx = c - i0;
  const fz = cz - j0;
  for (let q = 0; q < ch; q++) out[q] = 0;
  for (let b = 0; b < 2; b++) {
    for (let a = 0; a < 2; a++) {
      const i = (((i0 + a) % N) + N) % N;
      const j = (((j0 + b) % N) + N) % N;
      const w = (a ? fx : 1 - fx) * (b ? fz : 1 - fz);
      for (let q = 0; q < ch; q++) out[q] += w * arr[(j * N + i) * ch + q];
    }
  }
}
const half = (v: number): number => THREE.DataUtils.fromHalfFloat(THREE.DataUtils.toHalfFloat(v));

interface Layer {
  kind: 'low' | 'high' | 'storm' | 'deck';
  s0: number[];
  count: number;
  high: number;
  rise: number;
  types: number[];
  off: number[];
  wind: number[];
  near1: Float32Array;
  near3: Float32Array;
  far1: Float32Array;
  far3: Float32Array;
  storm: Float32Array;
  /** The card's computed values (before the stores round them), the gathering's input. */
  cNear1: Float32Array;
  cNear3: Float32Array;
  cFar1: Float32Array;
  cFar3: Float32Array;
  cStorm: Float32Array;
  slots: Float64Array;
  bound: Float64Array;
  reach: number;
  /** The storms laid on its slice (far texels: their middle, radius and depth under the layer's storm top), for rays aimed at them. */
  storms: { cx: number; cz: number; rad: number; d: number }[];
}

/** A smooth random field over a ring's stored texels (value noise at a scale of `s` texels), 0 to 1. */
function fieldOf(R: () => number, N: number, s: number): Float32Array {
  const G = Math.ceil(N / s) + 2;
  const lat = new Float32Array(G * G).map(() => R());
  const out = new Float32Array(N * N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const u = i / s;
      const v = j / s;
      const a = Math.floor(u);
      const b = Math.floor(v);
      const fu = u - a;
      const fv = v - b;
      const su = fu * fu * (3 - 2 * fu);
      const sv = fv * fv * (3 - 2 * fv);
      const l = (x: number, y: number): number => lat[(y % G) * G + (x % G)];
      out[j * N + i] = (l(a, b) * (1 - su) + l(a + 1, b) * su) * (1 - sv) + (l(a, b + 1) * (1 - su) + l(a + 1, b + 1) * su) * sv;
    }
  }
  return out;
}

/** A layer's computed texels for one ring: (cover, mix, base, top) and its third slice, with sparse spikes so every texel counts. */
function ringOf(R: () => number, N: number, kind: Layer['kind'], c1: Float32Array, c3: Float32Array, scale: number): void {
  const cover = fieldOf(R, N, 24 * scale);
  const mix = fieldOf(R, N, 40 * scale);
  const base = fieldOf(R, N, 60 * scale);
  const top = fieldOf(R, N, 16 * scale);
  for (let p = 0; p < N * N; p++) {
    let cv = Math.max(0, cover[p] * 1.8 - 0.9);
    if (kind === 'deck') cv = 0;
    if (R() < 0.004) cv = R();
    const spike = R() < 0.003;
    c1[p * 4] = kind === 'high' ? cv : R() * 0.5;
    c1[p * 4 + 1] = spike ? R() : mix[p];
    c1[p * 4 + 2] = spike ? R() : 0.25 + 0.5 * base[p];
    c1[p * 4 + 3] = spike ? R() : top[p];
    c3[p * 4] = kind === 'high' ? cv * 0.9 : cv;
    c3[p * 4 + 1] = R();
    c3[p * 4 + 2] = R() * 0.5;
    c3[p * 4 + 3] = kind === 'high' ? 0 : spike ? R() : top[(p * 7) % (N * N)];
  }
}

/** The card's store: each channel to the nearest 255th, a tenth of the texels the other way (a rounding mode the card may differ in). */
function stored(R: () => number, c: Float32Array, out: Float32Array): void {
  for (let p = 0; p < c.length; p++) {
    const v = Math.min(1, Math.max(0, c[p])) * 255;
    out[p] = (R() < 0.1 ? (R() < 0.5 ? Math.floor(v) : Math.ceil(v)) : Math.round(v)) / 255;
  }
}

/** The card's gathering of one ring's rows (every row, or the rows of a part), each slot of those rows reset first. */
function gatherRing(L: Layer, ring: 0 | 1, rows: (j: number) => boolean): void {
  const g = ring === 0 ? J.JUMP_GRID.near : J.JUMP_GRID.far;
  const N = g.size;
  const c1 = ring === 0 ? L.cNear1 : L.cFar1;
  const c3 = ring === 0 ? L.cNear3 : L.cFar3;
  const tx = { cover: 0, mixLo: 0, mixHi: 0, baseLo: 0, baseHi: 0, top: 0 };
  const ay = new Int32Array(2);
  const axx = new Int32Array(2);
  const put = (i: number, j: number, vals: (number | null)[]): void => {
    J.jumpAxisCellsOf(i, g, axx);
    J.jumpAxisCellsOf(j, g, ay);
    for (let b = 0; b < ay[1]; b++) {
      for (let a = 0; a < axx[1]; a++) {
        const cell = J.jumpWrapOf(axx[0] + a, g.cells) + J.jumpWrapOf(ay[0] + b, g.cells) * g.cells;
        const s = J.jumpSlotOf(ring, cell, j % g.parts) * J.JUMP_CH;
        for (let c = 0; c < J.JUMP_CH; c++) {
          const v = vals[c];
          if (v === null) continue;
          L.slots[s + c] = J.JUMP_MIN_CH[c] ? Math.min(L.slots[s + c], v) : Math.max(L.slots[s + c], v);
        }
      }
    }
  };
  // The reset: every slot of the rows' parts.
  for (let part = 0; part < g.parts; part++) {
    let any = false;
    for (let j = part; j < N && !any; j += g.parts) any = rows(j);
    if (!any) continue;
    for (let cell = 0; cell < g.cells * g.cells; cell++) {
      const s = J.jumpSlotOf(ring, cell, part) * J.JUMP_CH;
      for (let c = 0; c < J.JUMP_CH; c++) L.slots[s + c] = J.JUMP_MIN_CH[c] ? 3.4028234663852886e38 : 0;
    }
  }
  for (let j = 0; j < N; j++) {
    if (!rows(j)) continue;
    for (let i = 0; i < N; i++) {
      const p = j * N + i;
      // (Every layer's texel gathered as the cut reads it, its third slice's cover and towers' spot.)
      J.jumpTexelOf(O, c1[p * 4 + 1], c1[p * 4 + 2], c3[p * 4], c3[p * 4 + 3], tx);
      put(i, j, [tx.cover, tx.mixLo, tx.mixHi, tx.baseLo, tx.baseHi, tx.top, null, null]);
      if (ring === 1 && L.kind !== 'low' && L.kind !== 'high') {
        const k = L.cStorm[p * 2];
        if (k > 0) put(i, j, [null, null, null, null, null, null, J.jumpStormOf(O, k, L.cStorm[p * 2 + 1]), k]);
      }
    }
  }
}

interface World {
  layers: Layer[];
  types: { thick: number; p2z: number; cells: number; density: number; anvil: number; gs: number; ge: number; typeV: number; cb: number }[];
  G: { bfm: number; towersRaise: number; towerGain: number; scale: number };
  U: Any;
  row: Float64Array;
  cb0: number[];
  cbCells: number;
  cbDensity: number;
  fill: number;
  lean: number;
  warp: number;
  l6: number[];
}

function worldOf(seed: number, kinds: Layer['kind'][]): World {
  const R = rngOf(seed);
  const stormsOn = R() < 0.6;
  const types = Array.from({ length: TYPES }, (_, t) => ({
    thick: 600 + R() * 9400,
    p2z: R() < 0.3 ? R() * 3000 : 0,
    cells: R(),
    density: 0.8 + R() * 0.8,
    anvil: R() < 0.2 ? R() : 0,
    gs: R() * 0.7,
    ge: 0.7 + R() * 0.3,
    typeV: R(),
    cb: t === CB && !stormsOn ? 1 : 0,
  }));
  // Now and then a curve that falls from the very top (a column with no top: the bound's `open`).
  if (R() < 0.3) types[Math.floor(R() * TYPES)].gs = 1;
  // (The density counts no cover over a high layer's tops, so the map's bound is its column; the draws of the growth over the tops and
  // the anvil's reach are kept, so every number drawn after them stays as it was.)
  const bfm = R();
  const towersRaise = R();
  const towerGain = R() * 3;
  const scale = 100 + R() * 500;
  R();
  if (!(R() < 0.5)) R();
  const G = { bfm, towersRaise, towerGain, scale };
  const row = new Float64Array(RC.RECIPE_CUT_N);
  RC.recipeCutRowInto(R(), row);
  const U = {
    re: { x: R(), y: R(), z: 0.5 + R(), w: R() },
    rh: { x: R() < 0.3 ? 0 : R(), y: G.towersRaise, z: 50 + R() * 450, w: 100 + R() * 2900 },
    rk: { x: R(), y: 300 + R() * 2700, z: R(), w: R() },
    rm: { x: R() * 0.3, y: R() * 0.2, z: R() * 0.2, w: G.bfm },
    rv: { x: 0, y: 0, z: 0, w: G.towerGain },
  };
  const layers: Layer[] = kinds.map((kind) => {
    const base = kind === 'high' ? 4000 + R() * 5000 : 600 + R() * 1900;
    const ceiling = 11000 + R() * 3000;
    const deckTop = base + 2000 + R() * 5000;
    const top = kind === 'high' ? base + 400 + R() * 2100 : kind === 'low' ? base + 1500 + R() * 7500 : ceiling;
    const L: Layer = {
      kind,
      s0: [base, top, 1, R()],
      count: R() < 0.08 ? 0 : 1 + Math.floor(R() * 3),
      // (The stack's s6.w as packed, nought for every layer, a high deck's too (the cut draws it), the storms' mark minus one.)
      high: kind === 'storm' || kind === 'deck' ? -1 : 0,
      rise: kind === 'storm' || kind === 'deck' ? (stormsOn ? ceiling - deckTop : 0) : 0,
      types: [Math.floor(R() * TYPES), Math.floor(R() * TYPES), kind === 'storm' || kind === 'deck' ? CB : Math.floor(R() * TYPES)],
      off: [(R() - 0.5) * RINGS.near.span, (R() - 0.5) * RINGS.near.span, (R() - 0.5) * RINGS.far.span, (R() - 0.5) * RINGS.far.span],
      wind: [(R() - 0.5) * 40, (R() - 0.5) * 40],
      near1: new Float32Array(512 * 512 * 4),
      near3: new Float32Array(512 * 512 * 4),
      far1: new Float32Array(256 * 256 * 4),
      far3: new Float32Array(256 * 256 * 4),
      storm: new Float32Array(256 * 256 * 2),
      cNear1: new Float32Array(512 * 512 * 4),
      cNear3: new Float32Array(512 * 512 * 4),
      cFar1: new Float32Array(256 * 256 * 4),
      cFar3: new Float32Array(256 * 256 * 4),
      cStorm: new Float32Array(256 * 256 * 2),
      slots: new Float64Array(J.JUMP_LAYER_SLOTS * J.JUMP_CH),
      bound: new Float64Array(J.JUMP_LAYER_CELLS * 2),
      reach: R() < 0.5 ? 50000 : 80000,
      storms: [],
    };
    for (let s = 0; s < J.JUMP_LAYER_SLOTS; s++) for (let c = 0; c < J.JUMP_CH; c++) L.slots[s * J.JUMP_CH + c] = J.JUMP_MIN_CH[c] ? 3.4028234663852886e38 : 0;
    return L;
  });
  return { layers, types, G, U, row, cb0: [R() * 0.5, 0.8 + R() * 0.2, R()], cbCells: R(), cbDensity: 1 + R(), fill: R(), lean: R() * 1.5, warp: R() * J.JUMP_WARP_MOST, l6: [0.4 + R() * 0.3, 0.8 + R() * 0.2] };
}

/** Writes a layer's map whole (A), then a new map (B) over some parts of each ring's rows, the slots gathered as the card gathers them. */
function writeLayer(W: World, L: Layer, R: () => number): void {
  for (const pass of [0, 1]) {
    const c1n = new Float32Array(L.cNear1.length);
    const c3n = new Float32Array(L.cNear3.length);
    const c1f = new Float32Array(L.cFar1.length);
    const c3f = new Float32Array(L.cFar3.length);
    ringOf(R, 512, L.kind, c1n, c3n, 1);
    ringOf(R, 256, L.kind, c1f, c3f, 0.5);
    const cs = new Float32Array(L.cStorm.length);
    if (L.kind === 'storm' || L.kind === 'deck') {
      // Storms: discs of a core weight over the far ring's texels, each its own depth under the layer's storm top; the cut's cover takes
      // "Storm core fill" times k at least (the rings' rule), a storm deck's nothing more.
      for (let s = 0; s < 3; s++) {
        const cx = R() * 256;
        const cz = R() * 256;
        const rad = 2 + R() * 10;
        const d = R() < 0.5 ? R() * 2000 : R() * 9000;
        L.storms.push({ cx, cz, rad, d });
        for (let j = 0; j < 256; j++) {
          for (let i = 0; i < 256; i++) {
            const dx = Math.min(Math.abs(i - cx), 256 - Math.abs(i - cx));
            const dz = Math.min(Math.abs(j - cz), 256 - Math.abs(j - cz));
            const r = Math.hypot(dx, dz) / rad;
            if (r >= 1) continue;
            const k = r < 0.5 ? 1 : 1 - (r - 0.5) * 2;
            const p = j * 256 + i;
            if (k > cs[p * 2]) {
              cs[p * 2] = Math.fround(k);
              cs[p * 2 + 1] = Math.fround(k * d);
            }
            c3f[p * 4] = Math.max(c3f[p * 4], W.fill * k);
          }
        }
      }
      // The near ring's cover takes the storm's least too (sampled at its places: here at random, wherever a core is near).
      for (let p = 0; p < 512 * 512; p++) if (R() < 0.01) c3n[p * 4] = Math.max(c3n[p * 4], W.fill * R());
    }
    // Rows written this pass: all of them first, then a few parts of each ring (as frames of parts would), the turn's rows.
    const turns = pass === 0 ? null : [Math.floor(R() * 8), Math.floor(R() * 8), Math.floor(R() * 8)];
    const farRow = (j: number): boolean => turns === null || turns.includes(j % 8);
    const nearRow = (j: number): boolean => turns === null || turns.some((t) => t % 4 === j % 4);
    for (let j = 0; j < 512; j++) {
      if (!nearRow(j)) continue;
      L.cNear1.set(c1n.subarray(j * 512 * 4, (j + 1) * 512 * 4), j * 512 * 4);
      L.cNear3.set(c3n.subarray(j * 512 * 4, (j + 1) * 512 * 4), j * 512 * 4);
    }
    for (let j = 0; j < 256; j++) {
      if (!farRow(j)) continue;
      L.cFar1.set(c1f.subarray(j * 256 * 4, (j + 1) * 256 * 4), j * 256 * 4);
      L.cFar3.set(c3f.subarray(j * 256 * 4, (j + 1) * 256 * 4), j * 256 * 4);
      L.cStorm.set(cs.subarray(j * 256 * 2, (j + 1) * 256 * 2), j * 256 * 2);
    }
    if (L.count > 0) {
      gatherRing(L, 0, nearRow);
      gatherRing(L, 1, farRow);
    }
  }
  stored(R, L.cNear1, L.near1);
  stored(R, L.cNear3, L.near3);
  stored(R, L.cFar1, L.far1);
  stored(R, L.cFar3, L.far3);
  for (let p = 0; p < L.cStorm.length; p++) L.storm[p] = half(L.cStorm[p]);
  // The bound: each cell's parts taken together, through the game's own `jumpBoundOf`.
  const T = W.types;
  const tall = Math.max(T[L.types[0]].thick, T[L.types[1]].thick, T[L.types[2]].thick, 1);
  let cbMark = 0;
  let open = J.jumpCurveOpen(W.cb0[0], W.cb0[1]) ? 1 : 0;
  for (const t of L.types) {
    cbMark = Math.max(cbMark, T[t].cb);
    if (J.jumpCurveOpen(T[t].gs, T[t].ge)) open = 1;
  }
  const LI = { s0x: L.s0[0], s0y: L.s0[1], count: L.count, rise: L.rise, cbMark, rA: (T[L.types[0]].thick - T[L.types[0]].p2z) / tall, rB: (T[L.types[1]].thick - T[L.types[1]].p2z) / tall, rC: (T[L.types[2]].thick - T[L.types[2]].p2z) / tall, open };
  const out = { lo: 0, hi: 0 };
  for (let c = 0; c < J.JUMP_LAYER_CELLS; c++) {
    const far = c < J.JUMP_FAR_CELLS;
    const parts = far ? J.JUMP_GRID.far.parts : J.JUMP_GRID.near.parts;
    const cell = far ? c : c - J.JUMP_FAR_CELLS;
    const C = { cover: 0, mixLo: 3.4e38, mixHi: 0, baseLo: 3.4e38, baseHi: 0, top: 0, stormD: 3.4e38, stormK: 0 };
    const names = ['cover', 'mixLo', 'mixHi', 'baseLo', 'baseHi', 'top', 'stormD', 'stormK'] as const;
    for (let part = 0; part < parts; part++) {
      const s = J.jumpSlotOf(far ? 1 : 0, cell, part) * J.JUMP_CH;
      for (let k = 0; k < J.JUMP_CH; k++) C[names[k]] = J.JUMP_MIN_CH[k] ? Math.min(C[names[k]], L.slots[s + k]) : Math.max(C[names[k]], L.slots[s + k]);
    }
    J.jumpBoundOf(O, C, LI, W.G, out);
    L.bound[c * 2] = out.lo;
    L.bound[c * 2 + 1] = out.hi;
  }
}

/** The face's reads at a place relative to the camera (the read place warped): a low layer's pair (cutPair), a high layer's (sample, sampleProfile), the storm slice. */
const RD = new Float64Array(4);
const RF = new Float64Array(4);
function readAt(L: Layer, x: number, z: number, low: boolean, out1: Float64Array, out3: Float64Array, outS: Float64Array): void {
  const d = Math.max(Math.abs(x), Math.abs(z));
  const near = (arr: Float32Array, o: Float64Array): void => bilinear(arr, 512, ((x + L.off[0]) / RINGS.near.span + 0.5) * 512 - 0.5, ((z + L.off[1]) / RINGS.near.span + 0.5) * 512 - 0.5, 4, o);
  const far = (arr: Float32Array, o: Float64Array): void => (low ? bilinear : bspline)(arr, 256, ((x + L.off[2]) / RINGS.far.span + 0.5) * 256 - 0.5, ((z + L.off[3]) / RINGS.far.span + 0.5) * 256 - 0.5, 4, o);
  const pair = (a: Float32Array, b: Float32Array, o: Float64Array, empty: number[]): void => {
    if (d < FADE0) near(a, o);
    else if (d < HALFN) {
      near(a, RD);
      far(b, RF);
      const k = SH.SHAPE_NUM.smoothstep(FADE0, HALFN, d);
      for (let q = 0; q < 4; q++) o[q] = RD[q] + (RF[q] - RD[q]) * k;
    } else if (d < HALFF) far(b, o);
    else for (let q = 0; q < 4; q++) o[q] = empty[q];
  };
  pair(L.near1, L.far1, out1, [0, 0, 0, 1]);
  pair(L.near3, L.far3, out3, low ? [0, 0, 0, 0] : [0, 1, 0, 0]);
  bilinear(L.storm, 256, ((x + L.off[2]) / RINGS.far.span + 0.5) * 256 - 0.5, ((z + L.off[3]) / RINGS.far.span + 0.5) * 256 - 0.5, 2, outS);
}

/** The march's walk across empty air (its `jumpWalkFn`, over numbers: the same calls in the same order, pinned as text in part 5). */
function walkOf(W: World, camY: number, dir: number[], t0: number, tLim: number): { tE: number; block: number } {
  let tA = t0;
  let block = t0;
  const r = { e: 0, block: 0 };
  const zone = { near: 0, far: 0 };
  const cell = { idx: 0, exit: 0 };
  const dy = dir[1];
  for (let k = 0; k < J.JUMP_CELLS_MOST; k++) {
    let e = J.JUMP_BIG;
    let blk = tA;
    for (const L of W.layers) {
      const on = L.count > 0.5 ? 1 : 0;
      const bandLo = L.s0[0] - W.G.scale;
      if (J.jumpFreeOf(O, tA, camY, dy, bandLo, L.s0[1], L.reach, on) > 0.5) continue;
      const wl = Math.hypot(L.wind[0], L.wind[1]);
      const wd = [L.wind[0] / Math.max(wl, 1e-3), L.wind[1] / Math.max(wl, 1e-3)];
      const lk = W.lean * Math.min(wl * 0.1, 2);
      const yA = camY + dy * tA;
      const lean = lk * (yA - L.s0[0]);
      const mx = dir[0] * tA - wd[0] * lean;
      const mz = dir[2] * tA - wd[1] * lean;
      const vx = dir[0] - wd[0] * lk * dy;
      const vz = dir[2] - wd[1] * lk * dy;
      J.jumpZoneOf(O, Math.max(Math.abs(mx), Math.abs(mz)), L.high < -0.5 ? 1 : 0, zone);
      let lo = J.JUMP_BIG;
      let hi = -J.JUMP_BIG;
      let tX = J.JUMP_BIG;
      for (const nearRing of [true, false]) {
        if ((nearRing ? zone.near : zone.far) < 0.5) continue;
        const g = nearRing ? J.JUMP_GRID.near : J.JUMP_GRID.far;
        const kk = g.size / (nearRing ? RINGS.near.span : RINGS.far.span);
        const cx = (mx + (nearRing ? L.off[0] : L.off[2])) * kk + g.size / 2 - 0.5;
        const cz = (mz + (nearRing ? L.off[1] : L.off[3])) * kk + g.size / 2 - 0.5;
        J.jumpCellOf(O, cx, cz, vx * kk, vz * kk, g.cell, g.cells, cell);
        const c = cell.idx + (nearRing ? J.JUMP_FAR_CELLS : 0);
        lo = Math.min(lo, L.bound[c * 2]);
        hi = Math.max(hi, L.bound[c * 2 + 1]);
        tX = Math.min(tX, tA + cell.exit);
      }
      J.jumpLayerOf(O, tA, tX, camY, dy, lo, hi, bandLo, L.s0[1], L.reach, on, r);
      e = Math.min(e, r.e);
      if (r.e <= tA) blk = Math.max(blk, r.block);
    }
    e = Math.min(e, tLim);
    if (e <= tA + 0.5) {
      block = blk;
      break;
    }
    tA = e;
    block = e;
    if (tA >= tLim) break;
  }
  return { tE: tA, block };
}

const M1 = new Float64Array(4);
const M3 = new Float64Array(4);
const MS = new Float64Array(2);
const W3 = new Float64Array(3);
const keepN = (_n: string, v: number): number => v;
/** Points of a crossed stretch inside some layer's band (where the bound, not the band, had to prove it empty). */
const IN_BAND = new Float64Array(1);
/** Rays aimed through a storm's core. */
const AIMED = new Float64Array(1);
const rims = (h: number, heaps: () => number, plain: number): number => (h > 0 ? heaps() : plain);
/** Whether any layer can draw or meet cover at a point of the ray (its read warped by `wq`): the game's own place wiring. */
function cloudAt(W: World, camY: number, dir: number[], t: number, wq: number[]): string | null {
  const y = camY + dir[1] * t;
  const px = dir[0] * t;
  const pz = dir[2] * t;
  const place = RC.newRecipePlace();
  const wired = RC.newRecipeWired();
  const pairAt = (i: number): readonly [number, number] => [W.row[i], W.row[Math.min(i + 1, W.row.length - 1)]];
  for (let li = 0; li < W.layers.length; li++) {
    const L = W.layers[li];
    if (!(L.count > 0.5) || !(y > L.s0[0] - W.G.scale) || !(y < L.s0[1]) || !(t < L.reach)) continue;
    IN_BAND[0]++;
    const wl = Math.hypot(L.wind[0], L.wind[1]);
    const wd = [L.wind[0] / Math.max(wl, 1e-3), L.wind[1] / Math.max(wl, 1e-3)];
    const upM = y - L.s0[0];
    const lean = W.lean * Math.min(wl * 0.1, 2) * upM;
    const mx = px - wd[0] * lean + wq[0] * W.warp;
    const mz = pz - wd[1] * lean + wq[1] * W.warp;
    // (Every layer is the cut's, its map read as the cut reads it, the far ring by one bilinear tap.)
    readAt(L, mx, mz, true, M1, M3, MS);
    const T = W.types;
    // The cut: the place through the game's own wiring (the map's weights, the types' column, the curve, a storm's core), then the frame.
    LY.mixDecodeInto(M1[1], W3);
    const ta = T[L.types[0]];
    const tb = T[L.types[1]];
    const tc = T[L.types[2]];
    const tall = Math.max(ta.thick, tb.thick, tc.thick, 1);
    const reach = (W3[0] * (ta.thick - ta.p2z) + W3[1] * (tb.thick - tb.p2z) + W3[2] * (tc.thick - tc.p2z)) / tall;
    const cells = W3[0] * ta.cells + W3[1] * tb.cells + W3[2] * tc.cells;
    const dens = W3[0] * ta.density + W3[1] * tb.density + W3[2] * tc.density;
    const cur = { x: W3[0] * ta.gs + W3[1] * tb.gs + W3[2] * tc.gs, y: W3[0] * ta.ge + W3[1] * tb.ge + W3[2] * tc.ge, z: W3[0] * ta.typeV + W3[1] * tb.typeV + W3[2] * tc.typeV, w: W3[0] * ta.cb + W3[1] * tb.cb + W3[2] * tc.cb };
    const heapBase = MA.heapBaseOf(SH.SHAPE_NUM, L.s0[0], L.s0[1], M1[2], W.G.scale);
    const s0 = { x: L.s0[0], y: L.s0[1], z: L.s0[2], w: L.s0[3] };
    const g3 = { x: M3[0], y: M3[1], z: M3[2], w: M3[3] };
    const storm = L.high < -0.5 && MS[0] > 0 ? { k: MS[0], kd: MS[1], fill: W.fill, cells: W.cbCells, density: W.cbDensity, gs: W.cb0[0], ge: W.cb0[1], typeV: W.cb0[2] } : undefined;
    RC.recipePlaceWiredOf(SH.SHAPE_NUM, keepN, s0, g3, cur, heapBase, reach, cells, dens, L.rise, W.U, rims, Math.floor, pairAt, place, storm);
    RC.recipeCutWiredOf(SH.SHAPE_NUM, keepN, y, place, W.U, wired);
    if (!(wired.frame.threshold >= 0.99999)) return `low layer ${li} (${L.kind}): threshold ${wired.frame.threshold.toFixed(6)} y ${y.toFixed(1)} column ${place.base.toFixed(1)} + ${place.height.toFixed(1)} cover ${M3[0].toFixed(4)} k ${MS[0].toFixed(4)}`;
  }
  return null;
}

{
  // The cut at no cover lets nothing through (its calibrated cut one at a cover of nought, at every dilation): what "no cover" means.
  const row = new Float64Array(RC.RECIPE_CUT_N);
  let least = 1;
  for (let k = 0; k <= 20; k++) {
    RC.recipeCutRowInto(k / 20, row);
    least = Math.min(least, row[0]);
  }
  ok(least >= 1, `the calibrated cut at a cover of nought is one at every dilation (its least ${least})`);
}
{
  const t0 = performance.now();
  const configs: Layer['kind'][][] = [['low', 'high'], ['low', 'storm', 'high'], ['deck', 'low'], ['storm'], ['low', 'low', 'high', 'deck'], ['high', 'storm']];
  let rays = 0;
  let jumps = 0;
  let crossed = 0;
  let points = 0;
  let found: string | null = null;
  for (let w = 0; w < configs.length && !found; w++) {
    const W = worldOf(1000 + w * 17, configs[w]);
    const R = rngOf(77 + w);
    for (const L of W.layers) writeLayer(W, L, R);
    for (let k = 0; k < 160 && !found; k++) {
      // A camera on the ground, inside a deck or high above, looking along the horizon or up or down a little.
      const camY = [300, 2500, 4000, 7000, 13000][k % 5] + R() * 500;
      const el = ((R() < 0.7 ? R() * 16 - 4 : R() * 50 - 20) * Math.PI) / 180;
      const az = R() * Math.PI * 2;
      const dir = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
      if (Math.abs(dir[1]) < 1e-3) dir[1] = dir[1] < 0 ? -1e-3 : 1e-3;
      // Half the rays aimed through a storm's core in a storm layer, at a height between its deck's top and the storm's own top (where
      // only the storm's term in the bound can stop a jump), the read's lean taken into the aim.
      const SL = W.layers.filter((l) => (l.kind === 'storm' || l.kind === 'deck') && l.count > 0.5 && l.storms.length);
      if (SL.length && k % 2 === 1) {
        const L = SL[k % SL.length];
        const s = L.storms[Math.floor(R() * L.storms.length)];
        const wrap = (v: number): number => ((((v + 128000) % 256000) + 256000) % 256000) - 128000;
        const tx = wrap((s.cx + (R() - 0.5) * s.rad + 0.5 - 128) * 1000 - L.off[2]);
        const tz = wrap((s.cz + (R() - 0.5) * s.rad + 0.5 - 128) * 1000 - L.off[3]);
        const yT = L.s0[1] - L.rise + R() * Math.max(L.rise - s.d, 100);
        const wl = Math.hypot(L.wind[0], L.wind[1]);
        const lean = W.lean * Math.min(wl * 0.1, 2) * (yT - L.s0[0]);
        const ax = tx + (L.wind[0] / Math.max(wl, 1e-3)) * lean;
        const az = tz + (L.wind[1] / Math.max(wl, 1e-3)) * lean;
        const n = Math.hypot(ax, yT - camY, az);
        if (n > 2000 && n < 110000) {
          dir[0] = ax / n;
          dir[1] = (yT - camY) / n;
          dir[2] = az / n;
          if (Math.abs(dir[1]) < 1e-3) dir[1] = dir[1] < 0 ? -1e-3 : 1e-3;
          AIMED[0]++;
        }
      }
      rays++;
      let t = 1000 + R() * 20000;
      for (let step = 0; step < 6 && !found; step++) {
        const res = walkOf(W, camY, dir, t, 120000);
        if (res.tE > t + 0.5) {
          jumps++;
          crossed += res.tE - t;
          for (let s = t; s <= res.tE && !found; s += 25) {
            points++;
            found = cloudAt(W, camY, dir, s, [R() * 2 - 1, R() * 2 - 1]);
            if (found) found = `world ${w}, ray ${k} (camera ${camY.toFixed(0)} m, way ${dir.map((v) => v.toFixed(4)).join(', ')}), ${s.toFixed(1)} m into a jump from ${t.toFixed(1)} to ${res.tE.toFixed(1)}: ${found}`;
          }
          t = res.tE + 1;
        } else t = Math.max(res.block, t) + 2000;
        if (t > 115000) break;
      }
    }
  }
  if (found) console.log(found);
  ok(!found && jumps > 300, `every point every jump crosses holds no cloud and no cover met (${rays} rays over six worlds of low, high, storm and storm-deck layers, ${AIMED[0]} of them aimed through a storm's core between its deck's top and the storm's, ${jumps} jumps crossing ${(crossed / 1000).toFixed(0)} km, ${points} points every 25 m, each read warped at random; ${IN_BAND[0]} layer-points inside a layer's band and reach, where the cells' bound proved them; ${((performance.now() - t0) / 1000).toFixed(1)} s)`);
}

{
  // The cross-fade (the check of 4 December; `jumpBoundOf`'s note): from 28.8 to 32 km the face blends the two rings' channels before the
  // column is worked out, and the march takes the union of the two cells' BOUNDS. Over two cells of independent fields (what a term on one
  // ring alone would make), the bound of the union of their CHANNELS holds every blend of a texel of one with a texel of the other, while
  // the union of their bounds misses some (a cell with no cover handing its mix to the blend; one cell's high bases with the other's tall
  // types): so the march's rule holds the blend only while both rings are one field, which part 5 pins.
  const R = rngOf(4204);
  const names = ['cover', 'mixLo', 'mixHi', 'baseLo', 'baseHi', 'top', 'stormD', 'stormK'] as const;
  const tx = { cover: 0, mixLo: 0, mixHi: 0, baseLo: 0, baseHi: 0, top: 0 };
  const fresh = (): Any => ({ cover: 0, mixLo: 3.4e38, mixHi: 0, baseLo: 3.4e38, baseHi: 0, top: 0, stormD: 3.4e38, stormK: 0 });
  const take = (C: Any, t: Any): void => {
    for (const n of names.slice(0, 6)) C[n] = J.JUMP_MIN_CH[names.indexOf(n)] ? Math.min(C[n], t[n]) : Math.max(C[n], t[n]);
  };
  const texel = (empty: boolean): number[] => (empty ? [0, R() < 0.5 ? 0 : R(), R(), R()] : [R(), R(), R(), R()]);
  let pairs = 0;
  let missBounds = 0;
  let missChannels = 0;
  const b1 = { lo: 0, hi: 0 };
  const b2 = { lo: 0, hi: 0 };
  const bb = { lo: 0, hi: 0 };
  const bu = { lo: 0, hi: 0 };
  for (let k = 0; k < 4000; k++) {
    const LI = { s0x: 600 + R() * 1500, s0y: 6000 + R() * 6000, count: 1, rise: 0, cbMark: 0, rA: 0.1 + R() * 0.9, rB: 0.1 + R() * 0.9, rC: 0.1 + R() * 0.9, open: 0 };
    const G = { bfm: R(), towersRaise: R(), towerGain: R() * 3, scale: 100 + R() * 500 };
    const cells = [0, 1].map(() => {
      const empty = R() < 0.3;
      const ts = Array.from({ length: 4 }, () => texel(empty));
      const C = fresh();
      for (const t of ts) take(C, J.jumpTexelOf(O, t[1], t[2], t[0], t[3], tx));
      return { ts, C };
    });
    J.jumpBoundOf(O, cells[0].C, LI, G, b1);
    J.jumpBoundOf(O, cells[1].C, LI, G, b2);
    const U = fresh();
    take(U, cells[0].C);
    take(U, cells[1].C);
    J.jumpBoundOf(O, U, LI, G, bu);
    const lo = Math.min(b1.lo, b2.lo);
    const hi = Math.max(b1.hi, b2.hi);
    for (let q = 0; q < 8; q++) {
      const a = cells[0].ts[q % 4];
      const b = cells[1].ts[(q * 3) % 4];
      const w = R();
      const m = a.map((v, i) => v + (b[i] - v) * w);
      if (!(m[0] > 0)) continue;
      const C = fresh();
      take(C, J.jumpTexelOf(O, m[1], m[2], m[0], m[3], tx));
      J.jumpBoundOf(O, C, LI, G, bb);
      pairs++;
      if (bb.lo < lo - 1e-6 || bb.hi > hi + 1e-6) missBounds++;
      if (bb.lo < bu.lo - 1e-6 || bb.hi > bu.hi + 1e-6) missChannels++;
    }
  }
  ok(missChannels === 0 && missBounds > 0, `over ${pairs} blends of a texel of one cell with one of another (independent fields, a third of the cells with no cover), the bound of the union of the cells' channels holds every blend's column, and the union of their bounds misses ${missBounds} (the cure, should the rings ever be two fields)`);
}

// ------------------------------------------------------------------------------------------------ 4. off is the build before's
{
  // The build before's numbers as recorded (`cloudJumpBase.ts`), held first to the hash recorded with them, so an edit to the text shows.
  const recorded = createHash('sha256').update(JSON.stringify({ start: JUMP_BASE.start, warpedApart: JUMP_BASE.warpedApart })).digest('hex');
  ok(recorded === JUMP_BASE.hash && JUMP_BASE.commit.startsWith('da95220') && JUMP_BASE.raised.join() === '256,256', `the build before's numbers are the text recorded from ${JUMP_BASE.commit.slice(0, 7)} at its raised budget, 256 and 256, to its hash (${JUMP_BASE.start.length} numbers)`);
  const fromWord = (v: number | string): number => (v === '-0' ? -0 : v === 'NaN' ? NaN : v === 'Infinity' ? Infinity : v === '-Infinity' ? -Infinity : Number(v));
  /** The recorded frame, with the map read's warp at its border or past it (its own lanes the warped ones). */
  const theirs = (warped: boolean): [string, number][] => {
    const moved = new Map(warped ? JUMP_BASE.warpedApart : []);
    return glowOfTwo(JUMP_BASE.start.map(([k, v]): [string, number] => [k, moved.has(k) ? moved.get(k)! : fromWord(v)]));
  };
  // (t0.x carries the tile's turn of its start shares, `tileShift`, held below to the dial; the recorded build wrote its steps there,
  // which no program read. t11.z carries the steady samples' reach, `steadyNear` times the scale, held below to it; the recorded build
  // left it nought, `growSearch`'s lane, written by nothing and read by no program.) The light scattered once is
  // the droplets' fit since 15 December, a writer the recorded build did not have (its two lobes' three dials stood in l2.xyz, and
  // l13.x was free): those four lanes (`leanLanes.ts`' `DROPLET_LANES`) are held to the fit itself below, and left out of the
  // comparison with the build before. So is t14.x, free in the recorded build and the near fog's reach since the clouds' rebuild's wave 6b
  // (`writeDials`), held below to the reach times the scale. And the moon wave's seven records of the night body's lit part (`u.lp`,
  // `leanLanes.ts`' `MOON_LANES`), a writer the recorded build did not have, held by `cloudLitPhase.test.ts`; wave 7's far part's
  // seven lanes (`leanLanes.ts`' `FAR_LANES`, free in the recorded build), and wave 7c's deep light's gain in l13.z (`DEEP_LANES`, free
  // there too), held by `cloudFar.test.ts`. The inner glow's share stood in pl4.w, written by nothing now that the glow is one dial: the
  // recorded two are read as their product (`glowOfTwo`). And the border of the clouds that are walked (`u.bd`), which that build had none of, held by `cloudBorder.test.ts`.
  const live = (a: [string, number][]): [string, number][] => a.filter(([k]) => !BORDER_LANES.test(k) && k !== 'u.t0.x' && k !== 'u.t11.z' && k !== 'u.t14.x' && k !== 'u.pl4.w' && !DROPLET_LANES.has(k) && !FAR_LANES.has(k) && !DEEP_LANES.has(k) && !MOON_LANES.test(k));
  const numbersOf = (u: Any): [string, number][] => {
    const out: [string, number][] = [];
    for (const k of Object.keys(u).sort()) {
      const v = u[k];
      const add = (x: Any, p: string): void => {
        if (x && typeof x.x === 'number') out.push([`${p}.x`, x.x], [`${p}.y`, x.y], [`${p}.z`, x.z], [`${p}.w`, x.w]);
        else if (x && x.elements) x.elements.forEach((e: number, i: number) => out.push([`${p}[${i}]`, e]));
      };
      if (Array.isArray(v)) v.forEach((x, i) => add(x, `u.${k}[${i}]`));
      else add(v, `u.${k}`);
    }
    return out;
  };
  const apart = (a: [string, number][], b: [string, number][]): string[] => {
    const out: string[] = [];
    if (a.length !== b.length) out.push(`lengths ${a.length} and ${b.length}`);
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i][0] !== b[i][0] || !Object.is(a[i][1], b[i][1])) out.push(a[i][0]);
    return out;
  };
  const T = TU.CLOUD_TUNE;
  const L = SH.CLOUD_LOOK;
  // (The lane is `l12.x`, a lane of a uniform the march already binds, 0.5 where the jump is off, written by `writeWayInto`. The skip
  // is always on, on foot and in flight alike, held to the recorded build at its most steps, its start.)
  // The far steps' share starts at his eye's 1.6% since the recorded build's 2.5% (a start moved, not a rule): held at the recorded
  // build's own number while the writers are compared, so every lane they write is still held to it, and put back after.
  const growNow = T.grow;
  const growThen = fromWord(JUMP_BASE.start.find(([k]) => k === 'u.t0.w')![1]);
  ok(growNow === 0.016 && growThen === 0.025, `the far steps' share: ${growThen} in the recorded build, ${growNow} at the start now, held at ${growThen} for the comparison`);
  T.grow = growThen;
  // The even steps start by the quality, High's fewer than the recorded build's most: held at its own the same way.
  const stepsNow = { raisedSteps: T.raisedSteps, raisedStepsHorizon: T.raisedStepsHorizon };
  Object.assign(T, { raisedSteps: 256, raisedStepsHorizon: 256 });
  ok(stepsNow.raisedSteps < 256, `the even steps: 256 in the recorded build, ${stepsNow.raisedSteps} at the start now, held at the recorded build's for the comparison`);
  // Multiple scattering's light and phase start at his values with the droplets since the recorded build's 0.55 and 0.6 (starts
  // moved, not rules): held at the recorded numbers the same way while the writers are compared (`leanStartsHeld`), and put back after.
  const octThen = { octaveLight: fromWord(JUMP_BASE.start.find(([k]) => k === 'u.l3.y')![1]), octavePhase: fromWord(JUMP_BASE.start.find(([k]) => k === 'u.l3.z')![1]) };
  ok(octThen.octaveLight === 0.55 && octThen.octavePhase === 0.6, `multiple scattering's light and phase: ${octThen.octaveLight} and ${octThen.octavePhase} in the recorded build, ${L.octaveLight} and ${L.octavePhase} at the start now, held at the recorded ones for the comparison`);
  const octBack = leanStartsHeld(L, octThen);
  const ours = (): [string, number][] => {
    MA.writeDials(MA.CLOUD_U);
    MA.writeReachInto(MA.CLOUD_U, null, 0);
    MA.writeWayInto(MA.CLOUD_U);
    return live(numbersOf(MA.CLOUD_U));
  };
  const base = live(theirs(false));
  J.JUMP_STATE.valid = false;
  const before = apart(ours(), base);
  ok(T.raisedSteps === 256 && before.length === 0, `the skip, before the map's slots hold its rings: every uniform writeDials, the reach and the way write is the build before's at its most steps to the bit (${base.length} numbers, the jump's lane 0.5: the march does not jump)${before.length ? `: ${before.join(', ')}` : ''}`);
  J.JUMP_STATE.valid = true;
  const on = apart(ours(), base);
  ok(MA.CLOUD_U.l12.x === 2 && on.length === 1 && on[0] === 'u.l12.x', `the skip with its slots valid, the jump's lane is 2 and nothing else moves (${on.join(', ')})`);
  const w0 = L.warp;
  L.warp = J.JUMP_WARP_MOST + 1;
  const past = apart(ours(), live(theirs(true)));
  ok(JUMP_BASE.warpPast === J.JUMP_WARP_MOST + 1 && MA.CLOUD_U.l12.x === 0.5 && past.length === 0, `with the map read's warp past ${J.JUMP_WARP_MOST} m the march does not jump (its lane 0.5), every number the recorded build's there too${past.length ? `: ${past.join(', ')}` : ''}`);
  L.warp = w0;
  J.JUMP_STATE.valid = false;
  T.grow = growNow;
  Object.assign(T, stepsNow);
  octBack();
  MA.writeDials(MA.CLOUD_U);
  // The four lanes left out above: the droplets' fit at his size, to the bit of the game's own fit, whatever the skip's lane.
  const LI = await load(NEW, 'sky/clouds/cloudLight.ts');
  const fit = LI.dropletFitInto(L, { spikeG: 0.5, draineG: 0.5, draineAlpha: 0.5, draineShare: 0.5 });
  const u = MA.CLOUD_U;
  ok(u.l2.x === fit.spikeG && u.l2.y === fit.draineG && u.l2.z === fit.draineShare && u.l13.x === fit.draineAlpha, `the four lanes the droplets' light took (l2.xyz, l13.x) hold its fit at ${L.droplet} micrometres to the bit`);
  const SC = await load(NEW, 'sky/clouds/cloudScale.ts');
  ok(u.t14.x === T.nearFogReach * SC.CLOUD_SCALE[0] && JUMP_BASE.start.some(([k, v]) => k === 'u.t14.x' && v === 0.5), `the lane the near fog's reach took (t14.x, free in the recorded build) holds the reach times the scale (${u.t14.x})`);
  ok(u.t0.x === T.tileShift, `the lane the tile's turn took (t0.x, the recorded build's steps, which no program read) holds "Offset differs per tile" itself, unscaled (${u.t0.x})`);
  ok(u.t11.z === T.steadyNear * SC.CLOUD_SCALE[0], `the lane the steady samples' reach took (t11.z, which no program read before it) holds the reach times the scale (${u.t11.z})`);
}
// ------------------------------------------------------------------------------------------------ 5. the card's wiring as text
{
  const m = src('src/sky/clouds/cloudMarch.ts');
  const loop = m.slice(m.indexOf("Loop({ start: int(0), end: int(kept !== null ? KEPT_STEPS_MOST : CLOUD_STEPS_MOST + FAR_STEPS_MOST), type: 'int', condition: '<', name: 'cs' }"));
  const at = loop.indexOf('If(L12.x.greaterThan(1.5).and(t.greaterThanEqual(jumpAt)).and(csL.mod(int(JUMP_EVERY)).equal(int(0))).and(csL.add(skipped).lessThan(steps.add(farN))).and(T.greaterThanEqual(T1.w)), () => {');
  // (`through`: a kept picture's dot, which ends once nothing gets through any of its lines; the sky's own look has the one, `T`.)
  const head = loop.indexOf('If(cs.greaterThanEqual(steps.add(farN)).or((through === null ? T : max(max(through.x, through.y), max(through.z, through.w))).lessThan(T1.w)), () => {');
  ok(at > 0 && at < head && head < loop.indexOf('const far = cs.greaterThanEqual(steps);') && /if \(jump\)\s*If\(L12\.x\.greaterThan\(1\.5\)/.test(loop.slice(at - 40, at + 40)) && (m.match(/jumpWalkFn!\(t,/g) ?? []).length === 1, "the march tests the air at a step's head, only on a step the ray still takes and lets through, before the step's own end and its rule, under its lane, in the program with the jump alone");
  ok(J.JUMP_EVERY === 4, 'the test runs on every fourth step of every ray together (the loop\'s own index, the same for every ray)');
  const block = loop.slice(at, loop.indexOf("const cs = jump ? int(csL.add(skipped)).toVar('swgCloudCs') : csL;"));
  ok(/jumpWalkFn!\(t, min\(bandEnd, walkEnd\)\.sub\(1\), dir, dy\)/.test(block) && /const walkEnd = walk === null \? maxT : walk\.end;/.test(m) && /jumpAt!\.assign\(jr\.y\)/.test(block) && !/dens\(|\bsig\b|\bL\.addAssign|\bT\.assign/.test(block), "the jump moves the ray by its dry steps alone (no density read, no light, nothing let through), the walk's limit a metre short of the band's end and the ray's");
  // The program without the jump: nothing of the jump is built where the variant does not ask for it, and its loop reads the loop's own
  // index.
  ok(/const jump = v\.jump === true;/.test(m) && /const jumpWalkOf = !jump\s*\? null/.test(m) && /const jumpWalkFn = jumpWalkOf === null \? null : jumpWalkOf\(\);/.test(m) && /const jumpAt = jump \? float\(0\)\.toVar\('swgCloudJumpAt'\) : null;/.test(m) && /const skipped = jump \? int\(0\)\.toVar\('swgCloudSkipped'\) : null;/.test(m) && /const cs = jump \? int\(csL\.add\(skipped\)\)\.toVar\('swgCloudCs'\) : csL;/.test(m), "the program without the jump builds none of its nodes and reads the loop's own index (the PC half's program-text gate holds it to the byte)");
  const walk = m.slice(m.indexOf('const jumpWalkOf = !jump'), m.indexOf('const out = Fn(() => {'));
  const order = ['jumpFreeOf(JUMP_NODE', 'jumpZoneOf(JUMP_NODE', 'jumpCellOf(JUMP_NODE', 'jumpLayerOf(JUMP_NODE'].map((s) => walk.indexOf(s));
  ok(order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1])) && /end: int\(JUMP_CELLS_MOST\)/.test(walk) && /end: layersOf\(R\)/.test(walk) && /const layersOf = \(R: Reads\): Any => \(R\.layers === undefined \? int\(R\.face\.frame\.x\) : R\.layers\(\)\);/.test(m) && /e\.assign\(min\(e, tLim\)\)/.test(walk) && /const lk = L9\.x\.mul\(min\(wl\.mul\(0\.1\), 2\)\)/.test(walk), "the march's walk is this test's: each layer free, its zone, its cells and its stretch, cell after cell to the limit, its lean the density's");
  // (The clouds' consolidation, C1.5 with C1.7(a): the skip's bounds named by `WAY_SKIP`, the same 0.5 and 1.5; the rule is the slots
  // and the warp alone, on foot and in flight alike.)
  ok(/u\.l12\.x = JUMP_STATE\.valid && CLOUD_SCALE\[0\] \* CLOUD_LOOK\.warp <= JUMP_WARP_MOST \? 2 : 0\.5;/.test(m) && !('WAY_SKIP' in TU), "the jump's lane is on, on foot and in flight, where the map's slots are valid and the warp within the borders");
  ok(/const jumping = CLOUD_U\.l12\.x > 1\.5 && this\.marchJump !== null;/.test(m) && /const marchJ = !jumping \? null : hero !== null \? \(baking \? hero\.bjon : hero\.jon\) : calm \? \(baking \? this\.bakeCalmJump : this\.calmJump\) : baking \? this\.bakeJump : this\.marchJump;/.test(m), "the frame draws each program's twin with the jump only while the lane is on");
  const g = src('src/sky/clouds/cloudMapGpu.ts');
  // The cross-fade's premise (part 3's last check; `jumpBoundOf`'s note): the march takes the union of the near and far cells' bounds where
  // the face blends the rings' channels, which holds the blend only while both rings are written from one field by one texel function. A
  // term on one ring alone (here, or in the twin's `evalTexel`) must move the bound to the union of both cells' channels first.
  // (The clouds' consolidation, C2.1: each ring read once, the cross-fade blending the near read with the far one; the game's face alone,
  // not the before kept for the programs probe.)
  // (The face ends where it is handed over, `this.face = now;`.)
  const gFace = g.slice(g.indexOf('const now: CloudMapFace = {'), g.indexOf('    this.face = now;'));
  const cutP = gFace.slice(gFace.indexOf('cutPair: ('), gFace.indexOf('cutCover: ('));
  {
    const fnOf = (name: string, next: string): string => gFace.slice(gFace.indexOf(`${name}: (`), gFace.indexOf(`${next}: (`));
    const count = (s: string, re: RegExp): number => (s.match(re) ?? []).length;
    // (The cut's two reads are the face's.)
    const rows = [
      ['cutPair', 'cutCover', 2, 0, 2],
      ['cutCover', 'stormAt', 1, 0, 1],
    ] as const;
    const got = rows.map(([f, nx]) => { const s = fnOf(f, nx); return [count(s, /readN\(/g), count(s, /readF\(/g), count(s, /tap1Of\(/g)]; });
    ok(rows.every(([, , n, f, t], i) => got[i][0] === n && got[i][1] === f && got[i][2] === t), `the clouds' consolidation, C2.1: each ring's read written once in the game's face (near, B-spline far, far tap: ${got.map((x, i) => `${rows[i][0]} ${x.join('/')}`).join(', ')})`);
  }
  ok(/if \(ring === 0\) \[v, , v3\] = texelN\(l, 0, tx, tz\);/.test(g) && /const \[a, , a3\] = texelN\(l, 1, tx\.add\(sd\), tz\.sub\(sd\)\);/.test(g) && (g.match(/texelN\(/g) ?? []).length === 2 && cutP.length > 0 && /m\.assign\(readN\(l, rel, 0\)\);/.test(cutP) && /g\.assign\(readN\(l, rel, 2\)\);/.test(cutP) && /const fm = vec4\(tap1Of\(l, rel, 0\)\)\.toVar\(\);/.test(cutP) && /const fg = vec4\(tap1Of\(l, rel, 2\)\)\.toVar\(\);/.test(cutP) && /m\.assign\(mix\(m, fm, k\)\);/.test(cutP) && /g\.assign\(mix\(g, fg, k\)\);/.test(cutP), "both rings are written by the one texel function and the cross-fade blends their channels: the premise the union of the two cells' bounds rests on");
  ok(/lo\.assign\(min\(lo, b\.x\)\);/.test(m) && /hi\.assign\(max\(hi, b\.y\)\);/.test(m), "the march takes the union of the cells' bounds where both rings are read (this test's walk, part 3)");
  // (The texel gathered as the cut reads it, its third slice's cover and towers' spot.)
  ok(/const jt = jumpTexelOf\(JUMP_MAP, v\.y, v\.z, v3\.x, v3\.w/.test(g) && /gather\(l, ring, i, j, \[jt\.cover, jt\.mixLo, jt\.mixHi, jt\.baseLo, jt\.baseHi, jt\.top, null, null\]\)/.test(g), "the rings' computes gather each texel they write by this test's rule");
  // Each ring's compute stores its two slices once, the texel function's own answers, and gathers only after both stores; the storm slice's
  // stores its three pages so; nothing else of the jump stands in either graph (its comments aside).
  const code = (s: string): string => s.replace(/\/\/[^\n]*/g, '');
  const ringSrc = code(g.slice(g.indexOf('const ringNode = (ring: 0 | 1, parts: number): Any => {'), g.indexOf('const nearCompute = ringNode(0, 1);')));
  const stormSrc = code(g.slice(g.indexOf('const stormNodeOf = (parts: number): Any =>'), g.indexOf("// ------------------------------------------------------------------ the empty-air jump: the slots' reset and the bound")));
  const stores = (s: string): string => JSON.stringify(s.match(/storageTexture\([^;]*;/g) ?? []);
  const words = (s: string): number => (s.match(/\bjump\b/g) ?? []).length;
  ok(ringSrc.length > 0 && stores(ringSrc) === JSON.stringify(['storageTexture(target, ivec2(i, j), v).depth(l);', 'storageTexture(target, ivec2(i, j), v3).depth(l.add(CUT_PAGE0));']) && ringSrc.indexOf('gather(l, ring, i, j,') > ringSrc.indexOf('st3.toStack();') && words(ringSrc) === 0, `the rings' computes store the texel function's own two answers, gathering after both stores, no switch of the jump in the graph (stores ${stores(ringSrc)}, the jump named ${words(ringSrc)} times)`);
  ok(stormSrc.length > 0 && stores(stormSrc) === JSON.stringify(['storageTexture(stormT, ivec2(i, j), out).depth(sl.mul(2));', 'storageTexture(stormT, ivec2(i, j), two).depth(sl.mul(2).add(1));', 'storageTexture(stormT, ivec2(i, j), life).depth(sl.add(STORM_LIFE_PAGE0));']) && stormSrc.indexOf('gather(sl, 1, i, j,') > stormSrc.indexOf('sl2.toStack();') && words(stormSrc) === 0, `the storm slice's compute stores its three pages, gathering after the stores (stores ${stores(stormSrc)}, the jump named ${words(stormSrc)} times)`);
  // (Step 3's part 5 and his notes of 4 December: the broad base by its own pair as a core's, and an anvil's egg as cover with the whole
  // storm top; the ring's towers are in the cut cover the rings' own texels gather, the life page's allowance.)
  ok(/const dCore = select\(cored, jumpStormOf\(JUMP_MAP, out\.z, out\.w\), float\(3\.4e38\)\);\s*const dBase = select\(based, jumpStormOf\(JUMP_MAP, out\.y, two\.x\), float\(3\.4e38\)\);\s*const dAll = select\(anv, float\(0\), min\(dCore, dBase\)\);\s*gather\(sl, 1, i, j, \[select\(anv, out\.x, float\(0\)\), null, null, null, null, null, dAll, max\(out\.z, max\(out\.y, out\.x\)\)\]\)/.test(g), "the storm slice's compute gathers each core, broad base and anvil it writes by this test's rule (a texel with none gathering nothing)");
  // The workgroup's gathering: each thread's texel in the workgroup's memory, then a thread for each cell the row reaches and each channel
  // taking that cell's texels, the border either side, as `jumpAxisCellsOf` assigns them (held by part 2's border test over the same rule).
  ok(/const from = max\(q\.mul\(int\(G\.cell\)\)\.sub\(int\(G\.border\)\), int\(0\)\);/.test(g) && /const to = min\(q\.add\(int\(1\)\)\.mul\(int\(G\.cell\)\)\.add\(int\(G\.border\)\), int\(64\)\);/.test(g) && /const groups = 64 \/ G\.cell \+ 2;/.test(g) && (g.match(/workgroupBarrier\(\);/g) ?? []).length === 2, "the workgroup gathers a cell's texels and its border either side, between two barriers");
  ok(/const b = jumpBoundOf\(JUMP_MAP, C, L, Gl,/.test(g) && /open: lv\.z/.test(g) && /jumpCurveOpen\(rc\[ta\]\.x, rc\[ta\]\.y\)/.test(g), "the bound is this test's `jumpBoundOf` over the frame's numbers");
  ok(/this\.bothParts = \[this\.jumpResetPartNode, nearPartCompute, farPartCompute, this\.jumpConvertNode\]/.test(g) && /this\.withStormParts = \[this\.jumpResetPartNode, stormPartCompute, nearPartCompute, farPartCompute, this\.jumpConvertNode\]/.test(g), 'a dispatch with the jump on resets its slots first, gathers with the slice and the rings, then bounds');
  ok(/\.\.\.this\.withStorm, \.\.\.this\.withStormParts\]\);/.test(g), "the jump's computes are warmed with the map's (none built in play)");
  ok(/const full = jumpGatherBefore\(this\.gather, fullAsked\);/.test(g) && /JUMP_STATE\.valid = true;/.test(g) && (g.match(/JUMP_STATE\.valid =/g) ?? []).length === 1, "the map's dispatch keeps its gathering by `jumpGatherBefore`, run below, and the march jumps from its first dispatch on (the one writer of `JUMP_STATE.valid`)");
  // The gathering from the map's first dispatch, the game's own function over a run of dispatches none of which asks for the whole: the
  // first writes the rings whole all the same, so every slot holds its rows from it on, and the rest write as asked (step 6b's build before
  // the spread).
  const gs = { was: false };
  let parts = '';
  for (let k = 0; k < 12; k++) parts += J.jumpGatherBefore(gs, false) ? 'W' : 'p';
  ok(parts === 'Wppppppppppp', `the first dispatch writes the rings whole, asked or not, and the rest as asked (${parts})`);
  // The light's phases (the droplets' light scattered once and the octaves' blend toward even): both march programs, with the skip and
  // without, are `marchGraph`'s; it reads the droplets' four lanes into one look record, and works the phases once a ray from it by
  // the one `rayPhasesOf`, inside the ray's function before any line that reads which program it builds, so both read the same phases.
  const mg = m.slice(m.indexOf('export function marchGraph('), m.indexOf('\n}\n', m.indexOf('export function marchGraph('))).replace(/\/\/.*$/gm, '');
  const outAt = mg.indexOf('const out = Fn(() => {');
  const phasesEnd = mg.indexOf("const phM = phaseRay(n.moonDir, 'M');");
  const lookLine = "const look = { spikeG: L2.x, draineG: L2.y, draineAlpha: L13.x, draineShare: L2.z, octaveExtinction: L3.x, octaveLight: L3.y, octavePhase: L3.z, powder: L3.w, octaveGain: L12.w };";
  const lanes = ['L2.x', 'L2.y', 'L2.z', 'L13.x'].map((k) => (mg.match(new RegExp('\\b' + k.replace('.', '\\.') + '\\b', 'g')) ?? []).length);
  ok(outAt > 0 && phasesEnd > outAt && mg.includes(lookLine) && (mg.match(/const look = /g) ?? []).length === 1 && lanes.every((n) => n === 1) && (m.match(/rayPhasesOf\(/g) ?? []).length === 1 && /const phaseRay = \(dirB: Any, tag: string\): Any\[\] => rayPhasesOf\(LIGHT_NODE, look, dot\(dir, dirB\), L7\.x, L7\.y, \[0, 0, 0, 0\]\)/.test(mg) && !/\bjump\b/.test(mg.slice(outAt, phasesEnd)), `both march programs read one set of phases: one look record reading the droplets' lanes once each (${lanes.join(', ')}), one call of the phases, worked before any line that reads the skip`);
  ok(J.jumpGatherBefore(gs, true) && !J.jumpGatherBefore(gs, false), 'a whole write the map asks for itself (a snap) is written whole, and the next part as a part');
}

console.log(`\ncloudJump: ${checks} checks passed`);
