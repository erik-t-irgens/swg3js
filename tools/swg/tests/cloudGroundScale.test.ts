// The ground's say follows the clouds' one scale (the owner's word of 2 December; `A:\swg3js\port\pass3-design\shape-rebuild\
// ground-scale.md`): every length and height in what the terrain does to the clouds is the scale times its own (how far upwind the
// slope and the lee are read, the height that counts as high, the smoothing the cover's terms read the ground at), folded into the
// numbers the CPU already hands the card and the twin (`planRings`' upwind reads, `packMapTune`'s t12, `evalTexel`, the run's
// smoothing); the terrain itself is the world's and is read at the world place. Every check runs the game's own code.
//   1. At scale 1, with a ground laid (a test terrain, each tree's own `setGround`), the commit before's numbers to the bit: the
//      run's whole frame (the plan's ground reads among it, the map's tune with the ground's dials), the ground's grids and picture,
//      the march's and the cut's every uniform, and every channel of the twin's texels about the camera, against 2fcd2c7's own
//      modules written out of git and run beside the tree's on the same inputs.
//   2. The ground follows: with a terrain the same shape at both scales (the test terrain scaled by s about the clouds' ground, laid
//      on a grid whose step and corner are s times their own, smoothed by the run itself), at 0.5 and 2 the twin at a world place
//      is the twin at scale 1 at its cloud-space place, the ground's terms on; the CPU's ground numbers are scale 1's folded by the
//      door alone; and the commit before, given the same terrains, does not hold (the test can tell).
//   3. The smoothing follows the scale: an arrival at a world of another scale smooths behind the screen, a moved scale and the
//      run's own `makeGround` smooth at the scale, a steady frame smooths nothing, the dial's catch-all takes the scale.
//
// Run: node tools/swg/tests/cloudGroundScale.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { extractOldSrc, REPO } from './airTrees.ts';
import { leanAligned, leanStartsHeld } from './leanLanes.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');

/** The commit before the ground followed the scale (the quiet re-timing, on the trunk): its numbers are the ones scale 1 must hand. */
const BASE = '2fcd2c7';
const OLD = extractOldSrc(BASE);
const NEW = join(REPO, 'src');
process.on('exit', () => {
  try {
    rmSync(dirname(OLD), { recursive: true, force: true });
  } catch {
    /* a temporary folder the system clears in its own time */
  }
});
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [OLD, NEW], packageBase: join(REPO, 'package.json') } });
const load = async (base: string, path: string): Promise<Any> => await import(pathToFileURL(join(base, path)).href);
const tree = async (base: string): Promise<Any> => ({
  SC: await load(base, 'sky/clouds/cloudScale.ts'),
  CL: await load(base, 'sky/clouds/cloudClimate.ts'),
  LY: await load(base, 'sky/clouds/cloudLayers.ts'),
  MP: await load(base, 'sky/clouds/cloudMap.ts'),
  GR: await load(base, 'sky/clouds/cloudGround.ts'),
  MA: await load(base, 'sky/clouds/cloudMarch.ts'),
  RG: await load(base, 'sky/clouds/cloudRecipeGpu.ts'),
  TU: await load(base, 'sky/clouds/cloudTune.ts'),
  RUN: await load(base, 'sky/clouds/cloudRun.ts'),
  RH: await load(base, 'world/rainHere.ts'),
  WS: await load(base, 'world/weatherSchedule.ts'),
});
const N = await tree(NEW);
// Step 3 (storms): the tree's switch, off for the section held to the base (Storms off is the build before to the bit).
const NST = await load(NEW, 'sky/clouds/cloudStorm.ts');
const O = await tree(OLD);
// (The look's starts the droplets' light moved, held at the base's for the whole suite, which reads them only to compare: `leanLanes.ts`.)
leanStartsHeld((await load(NEW, 'sky/clouds/cloudShape.ts')).CLOUD_LOOK, (await load(OLD, 'sky/clouds/cloudShape.ts')).CLOUD_LOOK);

/** A small seeded random (the checks' inputs, the same every run). */
let seed = 0x6e0d;
const rnd = (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const deck = (types: string[], cover: number, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ name: types.join('+'), types, cover: [cover, cover, cover, cover, cover], ...extra });
/** The stacks: a mixed low deck with towers and a rain type over a middle and a high layer, and a broken stratocumulus deck. */
const STACKS: Record<string, unknown>[][] = [
  [deck(['cumulus', 'towering', 'cumulonimbus'], 0.45, { base: 900, thickness: 9100, shares: [1, 0.6, 0.4] }), deck(['altocumulus'], 0.3, { base: 3800, drift: 1.6, turn: 12 }), deck(['cirrus'], 0.25, { base: 8500, drift: 2.3, turn: 25 })],
  [deck(['stratocumulus', 'cumulus', 'nimbostratus'], 0.55, { base: 800, thickness: 3000, shares: [0.5, 0.3, 0.2] }), deck(['cirrostratus'], 0.4, { base: 8000 })],
];

/** The clouds' ground (the world's median height the layers stand on, and what the scale is taken about). */
const GY = 12.5;
/**
 * The test terrain, metres, world y: a 900 m ridge across the wind, rolling hills and small ones, on a world ground of 12.5 m; each
 * height a whole 64th of a metre, so the terrain scaled by 0.5 or 2 about the ground is exact in the grid's float32 heights.
 */
function terrain(x: number, z: number): number {
  const along = x * 0.6 + z * 0.8 - 2000;
  const h = GY + 900 * Math.exp(-((along / 3500) ** 2)) + 420 * Math.sin(x / 2300) * Math.cos(z / 3100) + 160 * Math.sin((x + 0.7 * z) / 900) + 90 * Math.cos((x - z) / 610) - 150;
  return Math.round(h * 64) / 64;
}
/** The grid: 200 poles a side every 256 m about the world's origin (±25.5 km), as `groundPlanOf` lays one. */
const GN = 200;
const GSTEP = 256;
const GX0 = -((GN - 1) / 2) * GSTEP;
const H1 = new Float64Array(GN * GN);
for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) H1[j * GN + i] = terrain(GX0 + i * GSTEP, GX0 + j * GSTEP);
/** The same terrain at scale s about the clouds' ground: every height over it s times its own, at s times each place. */
const heightsAt = (s: number): Float64Array => H1.map((v) => GY + s * (v - GY));
/** A tree's ground laid at scale s (the step and the corner s times their own), smoothed at `spread` (nought: left to the run). */
const layGround = (T: Any, s: number, spread: number): void => T.GR.setGround(T.GR.CLOUD_GROUND, heightsAt(s), GN, s * GX0, s * GX0, s * GSTEP, GY, 'a test terrain at the scale', spread);

// ---------------------------------------------------------------------------------------------- shared: numbers of records
/** Every number of a record of vectors, arrays of vectors, a matrix or a typed array, in order (the comparisons' list). */
function numbersOf(v: unknown, path: string, out: [string, number][]): void {
  if (v instanceof THREE.Vector4) {
    out.push([`${path}.x`, v.x], [`${path}.y`, v.y], [`${path}.z`, v.z], [`${path}.w`, v.w]);
  } else if (v instanceof THREE.Matrix3) {
    v.elements.forEach((e, i) => out.push([`${path}[${i}]`, e]));
  } else if (Array.isArray(v)) {
    v.forEach((e, i) => numbersOf(e, `${path}[${i}]`, out));
  } else if (ArrayBuffer.isView(v)) {
    Array.from(v as unknown as ArrayLike<number>).forEach((e, i) => out.push([`${path}[${i}]`, e]));
  } else if (v && typeof v === 'object') {
    for (const k of Object.keys(v)) numbersOf((v as Record<string, unknown>)[k], `${path}.${k}`, out);
  } else if (typeof v === 'number') out.push([path, v]);
}
/** The names where two lists of numbers differ (Object.is: a nought's sign counts). */
function differing(a0: [string, number][], b0: [string, number][]): string[] {
  // (The march's lanes dropped since that commit are left out of both by name, `leanLanes.ts`.)
  const [a, b] = leanAligned(a0, b0);
  const bad: string[] = [];
  if (a.length !== b.length) bad.push(`lengths ${a.length} and ${b.length}`);
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i][0] !== b[i][0] || !Object.is(a[i][1], b[i][1])) bad.push(`${a[i][0]} ${a[i][1]} / ${b[i][1]}`);
  return bad;
}
/** A tree's run's frame as numbers (everything the card, the march's writers and the weather read of it), its ground's with it. */
function runNumbers(T: Any): [string, number][] {
  const r = T.RUN.CLOUD_RUN;
  const feed = T.TU.CLOUD_FEED;
  const rain = T.RH.RAIN_HERE;
  const G = T.GR.CLOUD_GROUND;
  const out: [string, number][] = [];
  numbersOf({ stack: r.stackF, types: r.typesF, bands: r.bandsF, frame: r.frameF, plan: r.planF, tune: r.tuneF, drift: r.fullDrift, bandTop: r.sf.bandTop, covers: r.coversF, count: r.count, nBands: r.bands, level: r.level }, 'run', out);
  const mf = r.mf;
  numbersOf({ lifeI: mf.lifeI, lifeF: mf.lifeF, groupI: mf.groupI, groupF: mf.groupF, level: mf.level, aloftX: mf.aloftX, aloftZ: mf.aloftZ, groundY: mf.groundY, baseScale: mf.baseScale, rowsWet: mf.rowsWet, regionCount: mf.regionCount }, 'mf', out);
  numbersOf({ baseScale: feed.baseScale, seconds: feed.seconds, count: feed.count, under: T.LY.BAND_UNDER[0] }, 'feed', out);
  numbersOf({ rate: rain.rate, shower: rain.shower, steady: rain.steady, drizzle: rain.drizzle, coming: rain.coming }, 'rain', out);
  numbersOf({ on: G.on, n: G.n, x0: G.x0, z0: G.z0, step: G.step, hRef: G.hRef, hMin: G.hMin, hMax: G.hMax, smoothedAt: G.smoothedAt, data: G.data, smooth: G.smooth, pic: G.pic }, 'ground', out);
  return out;
}
/** Every number a texel of the twin answers (its fields, in their order). */
// (Step 3's part 3's `stormLeast`, a storm layer's least allowance, and part 4's `stormWet`, its wetness, are new: nought outside a storm
// layer, written by `texelLeastInto` after.)
const texelNumbers = (t: Any): [string, number][] => Object.keys(t).filter((k) => typeof t[k] === 'number' && k !== 'stormLeast' && k !== 'stormWet').map((k) => [k, t[k]] as [string, number]);
const set = (I: Any, tau: number, cam: number[]): void => {
  I.tau = tau;
  I.dayTime = 0.55;
  I.camX = cam[0];
  I.camY = cam[1];
  I.camZ = cam[2];
  I.wFollow = 1;
};

// ---------------------------------------------------------------------------------------------- 1. at scale 1, the base's numbers to the bit
{
  const both = [N, O];
  for (const T of both) {
    T.SC.CLOUD_SCALE[0] = 1;
    set(T.RUN.CLOUD_IN, 1_795_988_000.5, [1200.5, 650.25, -3400.5]);
    T.RUN.CLOUD_RUN.attach({ planetId: 'naboo', packId: 'naboo', weights: N.WS.climateFor('naboo', 5), groundY: GY, renderer: null });
    // Each tree's ground laid by its own `setGround`, smoothed at the dial's start (the run's own smoothing at 1).
    layGround(T, 1, T.MP.CLOUD_MAP_TUNE.groundSmooth);
  }
  NST.STORM_TUNE.on = 0;
  let stormLanes = true;
  ok(N.GR.CLOUD_GROUND.on === 1 && O.GR.CLOUD_GROUND.on === 1 && N.SC.CLOUD_SCALE[0] === 1 && N.SC.CLOUD_SCALE[1] === GY, 'both trees stand a world at scale 1 about its ground, a test terrain laid under each');
  const cams: number[][] = [
    [1200.5, 650.25, -3400.5],
    [-9000.25, 3100.5, 7000.75],
    [7777.125, 9400.5, 12.5],
  ];
  let frames = 0;
  const runBad: string[] = [];
  const marchBad: string[] = [];
  const cutBad: string[] = [];
  const texBad: string[] = [];
  let texels = 0;
  let upwindOn = 0;
  const LMAX = N.LY.CLOUD_LAYER_MAX as number;
  const streaks = [new Float64Array(LMAX * 2), new Float64Array(LMAX * 2)];
  for (const [si, stack] of STACKS.entries()) {
    for (const T of both) T.RUN.CLOUD_RUN.setLayers(stack.map((l) => T.LY.cleanLayer(l as never, null)));
    for (const level of [0.5, 2.5, 3.8]) {
      for (const T of both) T.RUN.CLOUD_RUN.holdLevel(level);
      for (const [ci, cam] of cams.entries()) {
        for (const T of both) {
          set(T.RUN.CLOUD_IN, 1_795_988_000.5 + 1000 * (frames + 1) + ci * 0.37, cam);
          T.RUN.CLOUD_RUN.rain.readAt = -1e12;
          T.RUN.CLOUD_RUN.frame();
        }
        frames++;
        const where = `stack ${si} level ${level} camera ${ci}`;
        runBad.push(...differing(runNumbers(N), runNumbers(O)).map((d) => `${where}: ${d}`));
        // The march's writers, each tree's own into its own uniforms, from its own run's feed; then the cut's.
        const camV = new THREE.Vector3(cam[0], cam[1], cam[2]);
        const u: [string, number][][] = [];
        const rq: [string, number][][] = [];
        for (const [k, T] of both.entries()) {
          const M = T.MA;
          const F = T.TU.CLOUD_FEED;
          M.writeDials(M.CLOUD_U);
          M.writeProfileDials(M.CLOUD_U);
          M.EVOLVE_IN[0] = F.seconds;
          M.EVOLVE_IN[1] = 0.37;
          M.writeEvolveKept(M.CLOUD_U);
          M.writeReachInto(M.CLOUD_U, F.stack, F.count);
          M.CLOUD_U.t11.x = F.baseScale;
          for (let i = 0; i < F.layers.length && i < LMAX; i++) M.streakInto(F.layers[i].types, F.layers[i].shares, F.layers[i].seed, F.layers[i].turn, streaks[k], i * 2);
          M.writeOffsets(M.CLOUD_U, F.stack, F.count, F.drift, streaks[k], camV);
          T.RG.writeRecipeFrame(camV);
          const a: [string, number][] = [];
          numbersOf(M.CLOUD_U, 'u', a);
          u.push(a);
          const b: [string, number][] = [];
          numbersOf(T.RG.RECIPE_U, 'r', b);
          rq.push(b);
        }
        // Step 3: two lanes left unwritten (0.5) before: each layer's storm rise (nought with Storms off) and each type's storm mark.
        for (const lane of [u[0], rq[0]]) {
          for (let k = 0; k < lane.length; k++) {
            const nm = lane[k][0];
            if (/^u\.off2\[\d+\]\.y$/.test(nm)) {
              if (lane[k][1] !== 0) stormLanes = false;
              lane[k] = [nm, 0.5];
            }
            const mk = /^r\.(?:rc\[(\d+)\]|rq\[(\d+)\])\.w$/.exec(nm);
            if (!mk) continue;
            const ti = mk[1] !== undefined ? Number(mk[1]) : Number(mk[2]) - N.RG.RQ_AT.types;
            if (!(ti >= 0 && ti < N.LY.CLOUD_TYPES.length)) continue;
            if (lane[k][1] !== (N.LY.CLOUD_TYPES[ti] === 'cumulonimbus' ? 1 : 0)) stormLanes = false;
            lane[k] = [nm, 0.5];
          }
        }
        // Step 3's part 3: the storm block appended to the cut's one array (cumulonimbus's own numbers, read only in a storm's core) is new.
        rq[0] = rq[0].filter(([nm]) => !/^r\.cb\[/.test(nm) && !(Number(/^r\.rq\[(\d+)\]/.exec(nm)?.[1] ?? -1) >= N.RG.RQ_AT.cb));
        marchBad.push(...differing(u[0], u[1]).map((d) => `${where}: ${d}`));
        cutBad.push(...differing(rq[0], rq[1]).map((d) => `${where}: ${d}`));
        // The twin's every channel at texels about the camera, both rings, each tree's own `evalTexel` over its own frame.
        const r = N.RUN.CLOUD_RUN;
        const RF = N.MP.RING_FLOATS;
        for (let layer = 0; layer < r.count; layer++) {
          for (const ring of [0, 1]) {
            const up = (layer * 2 + ring) * RF + N.MP.RING_UPWIND * 4;
            if (Math.abs(r.planF[up]) + Math.abs(r.planF[up + 1]) > 0.1) upwindOn++;
            for (let k = 0; k < 24; k++) {
              const tx = (rnd() - 0.5) * 60;
              const tz = (rnd() - 0.5) * 60;
              const outs = both.map((T) => {
                const R = T.RUN.CLOUD_RUN;
                const t = new T.MP.TexelOut();
                T.MP.evalTexel(R.stackF, R.typesF, R.planF, R.mf, T.MP.CLOUD_MAP_TUNE, layer, ring, tx, tz, t);
                // (The third slice is the cut's alone; the fields only the profile's third slice read are left out of both, `leanLanes.ts`.)
                if ('profileTexelInto' in T.MP) T.MP.profileTexelInto(t, T.MP.CLOUD_MAP_TUNE);
                else T.MP.cutTexelInto(t, T.MP.CLOUD_MAP_TUNE);
                return texelNumbers(t);
              });
              texBad.push(...differing(outs[0], outs[1]).map((d) => `${where} layer ${layer} ring ${ring}: ${d}`));
              texels++;
            }
          }
        }
      }
    }
  }
  const nRun = runNumbers(N).length;
  ok(upwindOn > frames, `the layers' upwind reads of the ground are on (${upwindOn} rings of ${frames} frames read a slope and a lee upwind): the ground's whole say is in play`);
  ok(runBad.length === 0, `at scale 1 with a ground laid the run's whole frame is ${BASE}'s to the bit: the stack, the bands, the plan (the ground's place and its upwind reads among it), the map's tune (the ground's dials among it), the frame, the drifts, the base channel's scale and the bands' reach under, the rain, and the ground's grid, its smoothed grid, its picture and the spread it was smoothed at (${frames} frames over two stacks, three levels and three cameras, ${nRun} numbers each; differing: ${runBad.slice(0, 4).join('; ') || 'none'})`);
  ok(marchBad.length === 0, `at scale 1 with a ground laid every uniform of the march is ${BASE}'s to the bit (differing: ${marchBad.slice(0, 4).join('; ') || 'none'})`);
  ok(cutBad.length === 0, `at scale 1 with a ground laid every uniform of the cut is ${BASE}'s to the bit (differing: ${cutBad.slice(0, 4).join('; ') || 'none'})`);
  ok(texels > 1000 && texBad.length === 0, `at scale 1 with a ground laid every channel of the twin's texels (the ground's say on the cover, the towers and the bases among them) is ${BASE}'s to the bit, both rings (${texels} texels; differing: ${texBad.slice(0, 4).join('; ') || 'none'})`);
  ok(stormLanes, "the two lanes step 3 took (each layer's storm rise, nought with Storms off; each type's storm mark) hold what they stand for");
  NST.STORM_TUNE.on = 1;
  for (const T of both) T.RUN.CLOUD_RUN.detach();
}

// ---------------------------------------------------------------------------------------------- 2. the ground follows the scale
/** The channels compared as they stand (shares), and the base in proportion (`cloudScale.test.ts` section 3's). */
const SHARES = ['cover', 'mix', 'top', 'wet', 'core', 'tower', 'level', 'shower', 'steady', 'drizzle', 'localCover', 'rankMix', 'wetPlace', 'towerCut', 'towerSoft', 'coverNoGroup', 'cutShower', 'cutDrizzle', 'cells', 'reach'] as const;
type Snap = { s: number; cam: number[]; count: number; stack: Float32Array; types: Float32Array; plan: Float64Array; tune: Float32Array; mf: Any; smooth: Float32Array; smoothedAt: number };
/**
 * One tree's whole invariance run: for each scale, stack and camera, a frame at scale 1 with the camera at its cloud-space place
 * over the test terrain, then at scale s with the camera at the world place over the terrain scaled by s (each laid with no
 * smoothing, so the run's frame smooths it at its own rule), the twin's texels read at matched places. Answers the worst gaps.
 */
function invariance(T: Any, places: number): Any {
  const r = T.RUN.CLOUD_RUN;
  const I = T.RUN.CLOUD_IN;
  const G = T.GR.CLOUD_GROUND;
  const MT = T.MP.CLOUD_MAP_TUNE;
  const V = T.LY.CLOUD_LAYER_VEC4 * 4;
  const RF = T.MP.RING_FLOATS;
  const SCALE = T.SC.CLOUD_SCALE;
  const q3 = new Float64Array(3);
  SCALE[0] = 1;
  I.dayTime = 0.55;
  I.wFollow = 1;
  I.tau = 1_795_990_000.5;
  r.attach({ planetId: 'naboo', packId: 'naboo', weights: N.WS.climateFor('naboo', 5), groundY: GY, renderer: null });
  const frameAt = (s: number, cam: number[], tau: number): Snap => {
    r.setScale(s);
    // The terrain at this scale, laid unsmoothed: the run's frame smooths it (its catch-all for a spread that is not its own).
    layGround(T, s, 0);
    I.tau = tau;
    I.camX = cam[0];
    I.camY = cam[1];
    I.camZ = cam[2];
    r.rain.readAt = -1e12;
    r.frame();
    const mf = new T.MP.CloudMapFrame();
    for (const k of ['lifeI', 'lifeF', 'groupI', 'groupF', 'level', 'worldSeed', 'aloftX', 'aloftZ', 'groundY', 'baseScale', 'regionCount'] as const) mf[k] = r.mf[k];
    mf.rowsWet.set(r.mf.rowsWet);
    return { s, cam, count: r.count, stack: r.stackF.slice(), types: r.typesF.slice(), plan: r.planF.slice(), tune: r.tuneF.slice(), mf, smooth: G.smooth.slice(), smoothedAt: G.smoothedAt };
  };
  /** The twin's texel at a world place (ring 0, the field at the texel's corner shown at its middle), the frame's ground standing. */
  const texelAt = (f: Snap, layer: number, x: number, z: number, tune: Any): Any => {
    const was = SCALE[0];
    SCALE[0] = f.s;
    const t = new T.MP.TexelOut();
    const o = layer * 2 * RF;
    const texel = f.plan[o + 18];
    T.MP.evalTexel(f.stack, f.types, f.plan, f.mf, tune, layer, 0, (x - f.cam[0] + f.plan[o]) / texel - 0.5, (z - f.cam[2] + f.plan[o + 1]) / texel - 0.5, t);
    // (The third slice is the cut's alone.)
    if ('profileTexelInto' in T.MP) T.MP.profileTexelInto(t, tune);
    else T.MP.cutTexelInto(t, tune);
    SCALE[0] = was;
    return t;
  };
  // The map's tune with the ground's say off (every share nought), for the count of places the ground moves.
  const noSay = { ...MT, orogHigh: 0, orogWind: 0, orogLee: 0, orogTower: 0, baseTerrain: 0 };
  const res = { texels: 0, worst: 0, worstAt: '', worstBase: 0, moved: 0, worstSmooth: 0, smoothAtOk: true, worstUpwind: 0, worstT12: 0, upwindOn: 0 };
  for (const s of [0.5, 2]) {
    for (const [si, stack] of STACKS.entries()) {
      r.setScale(1);
      r.setLayers(stack.map((l) => T.LY.cleanLayer(l as never, null)));
      I.tau = 1_795_990_000.5 + si * 7000;
      r.holdLevel(si === 0 ? 2.5 : 3.2);
      const tau = I.tau + 1000.25;
      // The cameras in cloud space (scale 1's), inside the grid, and the same at scale s through the door.
      for (const cam1 of [[3_000.5, 450.25, -6_000.75], [-9_000.25, 2_800.5, 7_000.5]]) {
        const camS = [cam1[0] * s, GY + (cam1[1] - GY) * s, cam1[2] * s];
        // The places, in cloud space about the scale-1 camera (inside the grid's fade at both scales).
        const qs: number[][] = [];
        for (let k = 0; k < places; k++) qs.push([cam1[0] + (rnd() - 0.5) * 24_000, cam1[2] + (rnd() - 0.5) * 24_000]);
        const f1 = frameAt(1, cam1, tau);
        if (!(f1.smoothedAt === MT.groundSmooth)) res.smoothAtOk = false;
        const t1: Any[][] = [];
        const t0: Any[][] = [];
        for (let layer = 0; layer < f1.count; layer++) {
          t1.push(qs.map(([x, z]) => texelAt(f1, layer, x, z, MT)));
          t0.push(qs.map(([x, z]) => texelAt(f1, layer, x, z, noSay)));
        }
        const fs = frameAt(s, camS, tau);
        if (!(fs.smoothedAt === s * MT.groundSmooth)) res.smoothAtOk = false;
        // The smoothed grid: the scaled terrain's smoothed at s times the spread is g + s (scale 1's − g), within float32 rounding
        // (each grid stores its heights in float32, so a gap is measured against the grid's largest height at that scale).
        let most = 1;
        let gap = 0;
        for (let j = 0; j < GN; j++) {
          for (let i = 0; i < GN; i++) {
            const a = fs.smooth[j * T.GR.GROUND_N + i];
            const b = GY + s * (f1.smooth[j * T.GR.GROUND_N + i] - GY);
            most = Math.max(most, Math.abs(b));
            gap = Math.max(gap, Math.abs(a - b));
          }
        }
        res.worstSmooth = Math.max(res.worstSmooth, gap / most);
        // The CPU's ground numbers: the upwind reads in the grid's texels (scale 1's: the reach and the grid's step both s times), and
        // the slope's and the height's one-overs (t12.x, t12.y) one over s times scale 1's.
        for (let l = 0; l < fs.count; l++) {
          if (!(fs.stack[l * V + 7] > 0)) continue;
          for (const ring of [0, 1]) {
            const up = (l * 2 + ring) * RF + T.MP.RING_UPWIND * 4;
            for (let c = 0; c < 4; c++) res.worstUpwind = Math.max(res.worstUpwind, Math.abs(fs.plan[up + c] - f1.plan[up + c]) / Math.max(1, Math.abs(f1.plan[up + c])));
            if (Math.abs(f1.plan[up + 2]) + Math.abs(f1.plan[up + 3]) > 1) res.upwindOn++;
          }
        }
        for (const k of [48, 49]) res.worstT12 = Math.max(res.worstT12, Math.abs(fs.tune[k] * s - f1.tune[k]) / f1.tune[k]);
        for (let layer = 0; layer < t1.length; layer++) {
          if (!(fs.stack[layer * V + 7] > 0)) continue;
          for (let k = 0; k < qs.length; k++) {
            const [x, z] = qs[k];
            const ts = texelAt(fs, layer, x * s, z * s, MT);
            const a = t1[layer][k];
            for (const k2 of SHARES) {
              const d = Math.abs(ts[k2] - a[k2]);
              if (d > res.worst) {
                res.worst = d;
                res.worstAt = `${k2} at scale ${s}, stack ${si}, layer ${layer}: ${ts[k2]} / ${a[k2]}`;
              }
            }
            res.worstBase = Math.max(res.worstBase, Math.abs(ts.base - s * a.base) / Math.max(1, Math.abs(s * a.base)));
            if (Math.abs(a.cover - t0[layer][k].cover) > 0.02 || Math.abs(a.base - t0[layer][k].base) > 20) res.moved++;
            res.texels++;
          }
        }
      }
    }
  }
  r.setScale(1);
  r.detach();
  SCALE[0] = 1;
  return res;
}
{
  const a = invariance(N, 120);
  ok(a.smoothAtOk, "the run smooths each scale's ground at the scale times `groundSmooth` itself (its frame's catch-all, from a ground laid unsmoothed)");
  ok(a.worstSmooth < 1e-6, `the terrain scaled about the clouds' ground, smoothed at the scale times the spread on a grid of the scale times its step, is scale 1's smoothed grid scaled the same way (worst ${a.worstSmooth.toExponential(1)} of the grid's largest height: float32's rounding)`);
  ok(a.upwindOn > 8 && a.worstUpwind < 1e-9, `the upwind reads (the slope's and the lee's, the plan's r21) in the grid's texels are scale 1's at every scale (the reach the scale times its own over a grid of the scale times its step; worst ${a.worstUpwind.toExponential(1)}, ${a.upwindOn} rings reading a lee)`);
  ok(a.worstT12 < 1e-6, `the card's one over the slope's reach and one over the height that counts as high (t12.x, t12.y) are one over the scale times scale 1's (worst ${a.worstT12.toExponential(1)}, float32)`);
  ok(a.texels > 2000 && a.moved > a.texels / 10, `the ground's say is in play at the places compared: it moves the cover by over 0.02 or the base by over 20 m at ${a.moved} of ${a.texels} places at scale 1`);
  ok(a.worst < 1e-5 && a.worstBase < 1e-6, `with a terrain the same shape at both scales, the twin at scale 0.5 and 2 at a world place is the twin at scale 1 at its cloud-space place, the ground's terms on: every channel of its three slices (${SHARES.length} of them: the cover the ground moves, the towers its lift widens, the cut's local cover and tower spot among them) within ${a.worst.toExponential(1)}, and each heap's base, the ground's rise under it included, in proportion to the scale (worst ${a.worstBase.toExponential(1)} of it), over ${a.texels} places of two stacks (${a.worstAt || 'none off'})`);
  // The commit before, given the same terrains: its ground's say read in world metres, so the test can tell.
  const b = invariance(O, 60);
  ok(b.worst > 0.05, `${BASE}'s own twin, given the same terrains, does not hold (its reaches, smoothing and height that counts as high the world's: worst ${b.worst.toFixed(3)}, ${b.worstAt}), so the check above can tell`);
}

// ---------------------------------------------------------------------------------------------- 3. the smoothing follows the scale
{
  const r = N.RUN.CLOUD_RUN;
  const I = N.RUN.CLOUD_IN;
  const G = N.GR.CLOUD_GROUND;
  const MT = N.MP.CLOUD_MAP_TUNE;
  const SCALE = N.SC.CLOUD_SCALE;
  set(I, 1_795_992_000.5, [1200.5, 650.25, -3400.5]);
  // An arrival at a world whose own scale is 0.5 (Naboo's start moved for the check), its ground made at scale 1 just before.
  const naboo = N.CL.CLOUD_CLIMATES.naboo as Any;
  const was = naboo.scale;
  SCALE[0] = 1;
  layGround(N, 1, MT.groundSmooth);
  const v0 = G.version;
  naboo.scale = 0.5;
  r.fullWant = false;
  r.attach({ planetId: 'naboo', packId: 'naboo', weights: N.WS.climateFor('naboo', 5), groundY: GY, renderer: null });
  naboo.scale = was;
  ok(SCALE[0] === 0.5 && G.smoothedAt === 0.5 * MT.groundSmooth && G.version > v0 && r.fullWant === true, `an arrival at a world of scale 0.5 smooths its ground again behind the screen, at the scale times the spread (${G.smoothedAt} m), and lays the map whole`);
  const v1 = G.version;
  r.setScale(2);
  ok(G.smoothedAt === 2 * MT.groundSmooth && G.version > v1, `a moved scale smooths the ground at its own spread at once (${G.smoothedAt} m at 2), off the frame`);
  const v2 = G.version;
  for (let k = 0; k < 30; k++) {
    I.tau += 1 / 60;
    r.frame();
  }
  ok(G.version === v2 && G.smoothedAt === 2 * MT.groundSmooth, 'thirty steady frames smooth nothing again');
  const said = N.RUN.cloudsDebug({ tune: { map: { groundSmooth: 2000 } } }) as Any;
  r.frame();
  ok(G.smoothedAt === 4000 && !!said, `the spread's dial moved at scale 2 is smoothed at the scale times it by the frame's catch-all (${G.smoothedAt} m)`);
  N.RUN.cloudsDebug({ tune: { map: { groundSmooth: 1500 } } });
  r.frame();
  // The run's own making of a ground (a world of his own's heights asked place by place) smooths at the scale standing.
  r.detach();
  SCALE[0] = 0.75;
  await r.makeGround({ swg: null, heightAt: (x: number, z: number) => terrain(x, z), hRef: GY });
  ok(G.on === 1 && G.smoothedAt === 0.75 * MT.groundSmooth, `the run's \`makeGround\` smooths at the scale standing (${G.smoothedAt} m at 0.75)`);
  r.detach();
  SCALE[0] = 1;
  // The words: the note of "Cloud scale" says what one sees of it, and the README's row that the ground's say follows.
  const note = (await load(NEW, 'sky/clouds/cloudDials.ts')).SCALE_NOTE as string;
  ok(/smaller hills already gather cloud/.test(note) && /ground's say on the clouds/.test(src('README.md')), "the note of Cloud scale and the README's row say the ground's say on the clouds follows the scale");
}

console.log(`\n${checks} checks passed`);
