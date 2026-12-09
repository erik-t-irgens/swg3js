// Step 2's part A (`A:\swg3js\port\pass3-design\shape-rebuild\type-sheets.md`): the clouds' one scale, every cloud and its weather
// taken about the ground and multiplied by it, folded into the numbers the CPU already hands the card (`cloudScale.ts`). Every check
// runs the game's own code; what only the card's graph does with the numbers is restated beside a pin of the graph's own line.
//   1. The door: a world place into cloud space and back, the place itself at 1; the per-world starts (every world 1).
//   2. At scale 1, the base's numbers to the bit: the run's whole frame (the stack, the bands, the plan, the map's tune and frame,
//      the drifts, the rain), the march's every uniform and the cut's every uniform, each against 87642ea's own modules written out
//      of git and run beside the tree's on the same inputs. The one lane the base left unwritten (`l9.w`, one over the scale) is 1.
//   3. The invariance (A4 a): at scales 0.5 and 2, the twin at a world place p is the twin at scale 1 at the cloud-space place of p,
//      the same moment: the map's every channel (the base in proportion), the cut's place, column, frame and density through the
//      card's own wiring, the reads of his noise, ours' noise frames, the march's every sampling length, the bands and reaches, the
//      ships' ceiling; the rain at the camera within the map's own world-sized texels.
//   4. The scale moves numbers only: no bake asked, the map laid again once, the history let go, nothing of the graphs reads it.
//
// Run: node tools/swg/tests/cloudScale.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { extractOldSrc, REPO } from './airTrees.ts';
import { leanAligned, leanDropped } from './leanLanes.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');

/** The commit the scale was cut from (the role swap's fix, pushed): its numbers are the ones scale 1 must hand the card. */
const BASE = '87642ea';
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
// The tree's modules, all through the loader (one copy of each).
const SC = await load(NEW, 'sky/clouds/cloudScale.ts');
const CL = await load(NEW, 'sky/clouds/cloudClimate.ts');
const LY = await load(NEW, 'sky/clouds/cloudLayers.ts');
const MP = await load(NEW, 'sky/clouds/cloudMap.ts');
const RC = await load(NEW, 'sky/clouds/cloudRecipe.ts');
const RG = await load(NEW, 'sky/clouds/cloudRecipeGpu.ts');
const MA = await load(NEW, 'sky/clouds/cloudMarch.ts');
const TU = await load(NEW, 'sky/clouds/cloudTune.ts');
const SH = await load(NEW, 'sky/clouds/cloudShape.ts');
const RUN = await load(NEW, 'sky/clouds/cloudRun.ts');
const RH = await load(NEW, 'world/rainHere.ts');
const WS = await load(NEW, 'world/weatherSchedule.ts');
const CE = await load(NEW, 'sky/clouds/cloudCeiling.ts');
// Step 3 (storms): the switch, off for the sections held to the base (Storms off is the build before to the bit).
const ST = await load(NEW, 'sky/clouds/cloudStorm.ts');
// The base's.
const O_LY = await load(OLD, 'sky/clouds/cloudLayers.ts');
const O_MA = await load(OLD, 'sky/clouds/cloudMarch.ts');
const O_RG = await load(OLD, 'sky/clouds/cloudRecipeGpu.ts');
const O_TU = await load(OLD, 'sky/clouds/cloudTune.ts');
const O_RUN = await load(OLD, 'sky/clouds/cloudRun.ts');
const O_RH = await load(OLD, 'world/rainHere.ts');
const O_MP = await load(OLD, 'sky/clouds/cloudMap.ts');

const { CLOUD_SCALE, CLOUD_SCALE_RANGE, cloudScaleHeld, cloudSpaceInto, worldOfCloudInto } = SC;
const { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_TYPES, cleanLayer, BAND_UNDER } = LY;
const { CLOUD_MAP_TUNE, CLOUD_MAP_RINGS, RING_FLOATS, TexelOut, evalTexel, profileTexelInto } = MP;
const { RECIPE_TUNE, RECIPE_ASK, RECIPE_CUT_N, newRecipePlace, newRecipeWired, recipePlaceWiredOf, recipeCutWiredOf, recipeDensityWiredOf } = RC;
const { SHAPE_NUM } = SH;

/** A small seeded random (the checks' inputs, the same every run). */
let seed = 0x5ca1e;
const rnd = (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
/** Two shares of a tile compared on the circle (a read wraps at its tile). */
const wrapGap = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 1;
  return Math.min(d, 1 - d);
};
const deck = (types: string[], cover: number, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ name: types.join('+'), types, cover: [cover, cover, cover, cover, cover], ...extra });
/** The stacks every section stands: a mixed low deck with towers and a rain type, a stratocumulus deck, and a high cirrus layer. */
const STACKS: Record<string, unknown>[][] = [
  [deck(['cumulus', 'towering', 'cumulonimbus'], 0.45, { base: 900, thickness: 9100, shares: [1, 0.6, 0.4] }), deck(['altocumulus'], 0.3, { base: 3800, drift: 1.6, turn: 12 }), deck(['cirrus'], 0.25, { base: 8500, drift: 2.3, turn: 25 })],
  [deck(['stratocumulus', 'cumulus', 'nimbostratus'], 0.7, { base: 800, thickness: 3000, shares: [0.5, 0.3, 0.2] }), deck(['cirrostratus'], 0.4, { base: 8000 })],
];

// ---------------------------------------------------------------------------------------------- 1. the door
{
  const q = new Float64Array(3);
  const w = new Float64Array(3);
  let worst = 0;
  let exact1 = true;
  for (let k = 0; k < 4000; k++) {
    const x = (rnd() - 0.5) * 4e6;
    const y = (rnd() - 0.2) * 2e4;
    const z = (rnd() - 0.5) * 4e6;
    const g = (rnd() - 0.5) * 3000;
    const s = [0.25, 0.5, 0.75, 1.3, 2][k % 5];
    cloudSpaceInto(x, y, z, s, g, q);
    worldOfCloudInto(q[0], q[1], q[2], s, g, w);
    worst = Math.max(worst, Math.abs(w[0] - x) / Math.max(1, Math.abs(x)), Math.abs(w[1] - y) / Math.max(1, Math.abs(y), Math.abs(g)), Math.abs(w[2] - z) / Math.max(1, Math.abs(z)));
    // About the ground: a height over it is divided by the scale.
    worst = Math.max(worst, Math.abs(q[1] - g - (y - g) / s) / Math.max(1, Math.abs(y), Math.abs(g)));
    cloudSpaceInto(x, y, z, 1, g, q);
    if (!(Object.is(q[0], x) && Object.is(q[1], y) && Object.is(q[2], z))) exact1 = false;
  }
  ok(worst < 1e-12 && exact1, `the door takes a world place into cloud space (x / s, g + (y - g) / s, z / s) and back out (4,000 places at five scales, worst ${worst.toExponential(1)} of the place), and at 1 hands the place itself to the bit`);
  ok(cloudScaleHeld(5) === CLOUD_SCALE_RANGE[1] && cloudScaleHeld(0.01) === CLOUD_SCALE_RANGE[0] && cloudScaleHeld(Number.NaN) === 1 && cloudScaleHeld(0.6) === 0.6 && CLOUD_SCALE_RANGE[0] === 0.25 && CLOUD_SCALE_RANGE[1] === 2, 'the scale is held to a quarter to twice (anything not a number is 1)');
  const worlds = CL.climateWorlds() as string[];
  const scales = worlds.map((wd) => CL.CLOUD_CLIMATES[wd].scale as number);
  ok(worlds.length >= 14 && scales.every((v) => v === 1) && CL.cloudStartFor('nowhere').scale === 1 && CL.cloudStartFor('naboo').scale === 1, `every world's climate holds its clouds' scale beside its decks, 1 everywhere to start (${worlds.length} worlds and the default)`);
}

// ---------------------------------------------------------------------------------------------- 2. at scale 1, the base's numbers to the bit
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
  // (The lean round: the march's lanes the patches out on this branch wrote are left out of both by name, `leanLanes.ts`.)
  const [a, b] = leanAligned(a0, b0);
  const bad: string[] = [];
  if (a.length !== b.length) bad.push(`lengths ${a.length} and ${b.length}`);
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i][0] !== b[i][0] || !Object.is(a[i][1], b[i][1])) bad.push(`${a[i][0]} ${a[i][1]} / ${b[i][1]}`);
  return bad;
}
/** The run's frame as numbers (everything the card, the march's writers and the weather read of it). */
function runNumbers(r: Any, feed: Any, rain: Any, bandUnder: Float64Array): [string, number][] {
  const out: [string, number][] = [];
  numbersOf({ stack: r.stackF, types: r.typesF, bands: r.bandsF, frame: r.frameF, plan: r.planF, tune: r.tuneF, drift: r.fullDrift, bandTop: r.sf.bandTop, covers: r.coversF, count: r.count, nBands: r.bands, level: r.level }, 'run', out);
  const mf = r.mf;
  numbersOf({ lifeI: mf.lifeI, lifeF: mf.lifeF, groupI: mf.groupI, groupF: mf.groupF, level: mf.level, aloftX: mf.aloftX, aloftZ: mf.aloftZ, groundY: mf.groundY, baseScale: mf.baseScale, rowsWet: mf.rowsWet, regionCount: mf.regionCount }, 'mf', out);
  numbersOf({ baseScale: feed.baseScale, seconds: feed.seconds, count: feed.count, under: bandUnder[0] }, 'feed', out);
  numbersOf({ rate: rain.rate, shower: rain.shower, steady: rain.steady, drizzle: rain.drizzle, coming: rain.coming }, 'rain', out);
  return out;
}
{
  const I = RUN.CLOUD_IN;
  const OI = O_RUN.CLOUD_IN;
  const r = RUN.CLOUD_RUN;
  const or = O_RUN.CLOUD_RUN;
  CLOUD_SCALE[0] = 1;
  const set = (tau: number, cam: [number, number, number]): void => {
    for (const c of [I, OI]) {
      c.tau = tau;
      c.dayTime = 0.55;
      c.camX = cam[0];
      c.camY = cam[1];
      c.camZ = cam[2];
      c.wFollow = 1;
    }
  };
  set(1_795_988_000.5, [1200.5, 650.25, -3400.5]);
  r.attach({ planetId: 'naboo', packId: 'naboo', weights: WS.climateFor('naboo', 5), groundY: 12.5, renderer: null });
  or.attach({ planetId: 'naboo', packId: 'naboo', weights: WS.climateFor('naboo', 5), groundY: 12.5, renderer: null });
  ok(CLOUD_SCALE[0] === 1 && CLOUD_SCALE[1] === 12.5 && r.worldScale === 1, "a world's arrival sets the scale to its climate's (Naboo's 1) about its ground (12.5 m)");
  // Step 3: held to the base with Storms off (with them on a storm layer's band walks to the world's ceiling by design: cloudStorms.test.ts).
  ST.STORM_TUNE.on = 0;
  let stormLanes = true;
  let frames = 0;
  const runBad: string[] = [];
  const marchBad: string[] = [];
  const cutBad: string[] = [];
  let l9w = true;
  const cams: [number, number, number][] = [
    [1200.5, 650.25, -3400.5],
    [-52_000.25, 3_100.5, 81_000.75],
    [7_777.125, 9_400.5, 12.5],
  ];
  const streaks = new Float64Array(CLOUD_LAYER_MAX * 2);
  const oStreaks = new Float64Array(CLOUD_LAYER_MAX * 2);
  for (const [si, stack] of STACKS.entries()) {
    r.setLayers(stack.map((l) => cleanLayer(l as never, null)));
    or.setLayers(stack.map((l) => O_LY.cleanLayer(l as never, null)));
    for (const level of [0.5, 2.5, 3.8]) {
      r.holdLevel(level);
      or.holdLevel(level);
      for (const [ci, cam] of cams.entries()) {
        set(1_795_988_000.5 + 1000 * (frames + 1) + ci * 0.37, cam);
        r.rain.readAt = -1e12;
        or.rain.readAt = -1e12;
        r.frame();
        or.frame();
        frames++;
        runBad.push(...differing(runNumbers(r, TU.CLOUD_FEED, RH.RAIN_HERE, BAND_UNDER), runNumbers(or, O_TU.CLOUD_FEED, O_RH.RAIN_HERE, O_LY.BAND_UNDER)).map((d) => `stack ${si} level ${level} camera ${ci}: ${d}`));
        // The march's writers, each module's own into its own uniforms, from its own run's feed.
        const camV = new THREE.Vector3(cam[0], cam[1], cam[2]);
        for (const [M, F, st] of [[MA, TU.CLOUD_FEED, streaks], [O_MA, O_TU.CLOUD_FEED, oStreaks]] as const) {
          M.writeDials(M.CLOUD_U);
          M.writeProfileDials(M.CLOUD_U);
          M.EVOLVE_IN[0] = F.seconds;
          M.EVOLVE_IN[1] = 0.37;
          M.writeEvolveKept(M.CLOUD_U);
          M.writeReachInto(M.CLOUD_U, F.stack, F.count);
          for (let i = 0; i < F.layers.length && i < CLOUD_LAYER_MAX; i++) M.streakInto(F.layers[i].types, F.layers[i].shares, F.layers[i].seed, F.layers[i].turn, st, i * 2);
          M.writeOffsets(M.CLOUD_U, F.stack, F.count, F.drift, st, camV);
        }
        const nu: [string, number][] = [];
        const ou: [string, number][] = [];
        numbersOf(MA.CLOUD_U, 'u', nu);
        numbersOf(O_MA.CLOUD_U, 'u', ou);
        // (The lean round: the dropped lanes out of both first, so the lanes found by place below are the same lanes.)
        {
          const [nl, ol] = leanAligned(nu, ou);
          nu.splice(0, nu.length, ...nl);
          ou.splice(0, ou.length, ...ol);
        }
        // The one lane the base left unwritten: one over the scale, read by the march's three cloud heights (1 at scale 1).
        const at = nu.findIndex(([k]) => k === 'u.l9.w');
        if (!(at >= 0 && nu[at][1] === 1)) l9w = false;
        if (at >= 0) nu[at] = ou[at];
        // Step 3: the lane each layer's warp offset left unwritten (0.5) is the layer's storm rise, nought with Storms off.
        for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
          const k = nu.findIndex(([n]) => n === `u.off2[${i}].y`);
          if (k < 0 || nu[k][1] !== 0) stormLanes = false;
          if (k >= 0) nu[k] = ou[k];
        }
        marchBad.push(...differing(nu, ou).map((d) => `stack ${si} level ${level} camera ${ci}: ${d}`));
        RG.writeRecipeFrame(camV);
        O_RG.writeRecipeFrame(camV);
        const nr: [string, number][] = [];
        const orr: [string, number][] = [];
        numbersOf(RG.RECIPE_U, 'r', nr);
        numbersOf(O_RG.RECIPE_U, 'r', orr);
        // Step 2's part B appended its lanes after the cut's row (`RQ_AT`'s lz, lw, lx, tp, tr): every lane 87642ea had is held by its
        // name, and each new one to what it stands for at the base sheets (each layer's tiles `rt`'s, its flat base, dense from and wet
        // dials `rh.zw` and `rk.zw`, no lean or stretch, no type's own Carving, Wispy edges or Thickness apart from the shared ones, no
        // Raining change).
        // Step 3: each type's curve vector's last lane, unwritten (0.5) before, marks the storm type (1 cumulonimbus, nought every other).
        for (let ti = 0; ti < RG.RECIPE_U.rc.length; ti++) {
          if (RG.RECIPE_U.rc[ti].w !== (CLOUD_TYPES[ti] === 'cumulonimbus' ? 1 : 0)) stormLanes = false;
          const rcAt = RG.RQ_AT.types + ti;
          for (let k = 0; k < nr.length; k++) if (nr[k][0] === `r.rc[${ti}].w` || nr[k][0] === `r.rq[${rcAt}].w`) nr[k] = [nr[k][0], 0.5];
        }
        const om = new Map(orr);
        const byName = nr.filter(([k]) => om.has(k));
        cutBad.push(...differing(byName, orr).map((d) => `stack ${si} level ${level} camera ${ci}: ${d}`));
        const U = RG.RECIPE_U;
        const newBad: string[] = [];
        for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
          const z = U.lz[i];
          const w = U.lw[i];
          const x = U.lx[i];
          if (!(Object.is(z.x, U.rt.x) && Object.is(z.y, U.rt.y) && Object.is(z.z, U.rt.z) && Object.is(z.w, U.rt.w))) newBad.push(`lz[${i}]`);
          if (!(Object.is(w.x, U.rh.z) && Object.is(w.y, U.rh.w) && Object.is(w.z, U.rk.z) && Object.is(w.w, U.rk.w))) newBad.push(`lw[${i}]`);
          if (!(x.x === 0 && x.y === 0 && x.z === 0 && x.w === 0)) newBad.push(`lx[${i}]`);
        }
        for (let t = 0; t < U.tp.length; t++) {
          if (!(U.tp[t].x === 0 && U.tp[t].y === 0 && U.tp[t].z === 0 && U.tr[t].x === 0 && U.tr[t].y === 0 && U.tr[t].z === 0)) newBad.push(`tp/tr[${t}]`);
        }
        cutBad.push(...newBad.map((d) => `stack ${si} level ${level} camera ${ci}: part B's ${d} not its base`));
      }
    }
  }
  const nRun = runNumbers(r, TU.CLOUD_FEED, RH.RAIN_HERE, BAND_UNDER).length;
  ok(runBad.length === 0, `at scale 1 the run's whole frame is 87642ea's to the bit: the stack, the types, the bands and their tops, the plan, the map's tune and frame, every drift, the base channel's scale and the bands' reach under, the rain at the camera and coming (${frames} frames over two stacks, three levels and three cameras, ${nRun} numbers each; differing: ${runBad.slice(0, 4).join('; ') || 'none'})`);
  ok(marchBad.length === 0 && l9w, `at scale 1 every uniform of the march (the dials, the profile's, the clocks, the reaches and bands, every layer's noise frames) is 87642ea's to the bit, and the one lane the base left unwritten, l9.w, is one over the scale, 1 (differing: ${marchBad.slice(0, 4).join('; ') || 'none'})`);
  ok(cutBad.length === 0, `at scale 1 every uniform of the cut (each layer's offsets and lean, the tiles, the dials, the map's bands, the types' curves, the cut's row) is 87642ea's to the bit (differing: ${cutBad.slice(0, 4).join('; ') || 'none'})`);
  ok(stormLanes, "the two lanes step 3 took (each layer's storm rise, nought with Storms off; each type's storm mark) hold what they stand for");
  ST.STORM_TUNE.on = 1;
  r.detach();
  or.detach();
}

// ---------------------------------------------------------------------------------------------- 3. the invariance
{
  const I = RUN.CLOUD_IN;
  const r = RUN.CLOUD_RUN;
  const G = 12.5;
  CLOUD_SCALE[0] = 1;
  I.dayTime = 0.55;
  I.wFollow = 1;
  I.tau = 1_795_990_000.5;
  r.attach({ planetId: 'naboo', packId: 'naboo', weights: WS.climateFor('naboo', 5), groundY: G, renderer: null });
  const T = CLOUD_MAP_TUNE;
  const V = CLOUD_LAYER_VEC4 * 4;
  const q3 = new Float64Array(3);
  const w3 = new Float64Array(3);
  // Recipe dials off their starts, so every lane carries a number of its own (the anvil's lean, the warp, the rises and slides).
  const savedR = { ...RECIPE_TUNE };
  RC.tuneRecipe({ warp: 300, rise: 2.7, shapeRise: 0.6, detailRise: -0.4, slide: 1.2, shapeSlide: 0.15, detailSlide: -0.1, curlSlide: 0.3, anvilLean: 2300 });
  /** One frame at a scale and a camera, at the moment `tau`: its numbers kept (the run's arrays are rewritten by the next). */
  const frameAt = (s: number, cam: number[], tau: number): Any => {
    r.setScale(s);
    I.tau = tau;
    I.camX = cam[0];
    I.camY = cam[1];
    I.camZ = cam[2];
    r.rain.readAt = -1e12;
    r.frame();
    const camV = new THREE.Vector3(cam[0], cam[1], cam[2]);
    const U = MA.CLOUD_U;
    MA.writeDials(U);
    MA.writeProfileDials(U);
    MA.EVOLVE_IN[0] = TU.CLOUD_FEED.seconds;
    MA.EVOLVE_IN[1] = 0.37;
    MA.writeEvolveKept(U);
    MA.writeReachInto(U, r.stackF, r.count);
    // (As the pass's `prepare` writes it: the map's base channel's scale, as the run packed the map this frame.)
    U.t11.x = TU.CLOUD_FEED.baseScale;
    const st = new Float64Array(CLOUD_LAYER_MAX * 2);
    for (let i = 0; i < r.layers.length; i++) MA.streakInto(r.layers[i].types, r.layers[i].shares, r.layers[i].seed, r.layers[i].turn, st, i * 2);
    MA.writeOffsets(U, r.stackF, r.count, r.fullDrift, st, camV);
    RG.writeRecipeFrame(camV);
    const u: [string, number][] = [];
    numbersOf(U, 'u', u);
    const rq: [string, number][] = [];
    numbersOf(RG.RECIPE_U, 'r', rq);
    const mf = new MP.CloudMapFrame();
    for (const k of ['lifeI', 'lifeF', 'groupI', 'groupF', 'level', 'worldSeed', 'aloftX', 'aloftZ', 'groundY', 'baseScale', 'regionCount'] as const) (mf as Any)[k] = (r.mf as Any)[k];
    mf.rowsWet.set(r.mf.rowsWet);
    return {
      s,
      cam,
      stack: r.stackF.slice(),
      types: r.typesF.slice(),
      plan: r.planF.slice(),
      bands: r.bandsF.slice(),
      nBands: r.bands,
      bandTop: r.sf.bandTop.slice(),
      drift: r.fullDrift.slice(),
      mf,
      count: r.count,
      u: new Map(u),
      rq: new Map(rq),
      U: { re: RG.RECIPE_U.re.clone(), rh: RG.RECIPE_U.rh.clone(), rk: RG.RECIPE_U.rk.clone(), rm: RG.RECIPE_U.rm.clone(), rv: RG.RECIPE_U.rv.clone() },
      rc: RG.RECIPE_U.rc.map((v: THREE.Vector4) => v.clone()),
      rcut: RG.RECIPE_U.rcut.map((v: THREE.Vector4) => v.clone()),
      rain: { rate: RH.RAIN_HERE.rate, shower: RH.RAIN_HERE.shower, steady: RH.RAIN_HERE.steady, drizzle: RH.RAIN_HERE.drizzle, coming: RH.RAIN_HERE.coming },
      ceiling: CE.fairDeckTopOf(r.layers),
      // The check of step 3: each layer's storm layer flag, its rise, its own band top and its band walked to its storms near (the storm
      // reach is the world's, so which storms are near is the world's distance, not the cloud space's: held to their own rule below).
      storm: Array.from({ length: CLOUD_LAYER_MAX }, (_, i) => ST.STORM_LAYERS[i * ST.STORM_LAYER_FLOATS]),
      rise: Array.from({ length: CLOUD_LAYER_MAX }, (_, i) => ST.STORM_LAYERS[i * ST.STORM_LAYER_FLOATS + 2]),
      bandIn: ST.STORM_BAND_IN.slice(),
      band: ST.STORM_BAND.slice(),
    };
  };
  /**
   * The twin's texel at a world place (ring 0, as the map shows it: `cutNear`'s rule, the field at the texel's corner shown at its
   * middle), its third slice worked; at the frame's own scale (the twin reads it as it is evaluated, in the frame that wrote the
   * numbers it reads).
   */
  const texelAt = (f: Any, layer: number, x: number, z: number): Any => {
    // (Put back after: the run packs its stack again only when its own setter sees the scale move.)
    const was = CLOUD_SCALE[0];
    CLOUD_SCALE[0] = f.s;
    const t = new TexelOut();
    const o = layer * 2 * RING_FLOATS;
    const texel = f.plan[o + 18];
    evalTexel(f.stack, f.types, f.plan, f.mf, T, layer, 0, (x - f.cam[0] + f.plan[o]) / texel - 0.5, (z - f.cam[2] + f.plan[o + 1]) / texel - 0.5, t);
    profileTexelInto(t, T);
    CLOUD_SCALE[0] = was;
    return t;
  };
  const SHARES = ['cover', 'mix', 'top', 'wet', 'core', 'tower', 'level', 'shower', 'steady', 'drizzle', 'grade', 'scale', 'localCover', 'rankMix', 'wetPlace', 'towerCut', 'towerSoft', 'coverNoGroup', 'cutShower', 'cutDrizzle', 'cells', 'reach'] as const;
  const summary: string[] = [];
  let texels = 0;
  let worstTexel = 0;
  let worstTexelAt = '';
  let worstBase = 0;
  let cutPoints = 0;
  let worstCut = 0;
  let worstCutAt = '';
  let inCloud = 0;
  let worstRead = 0;
  let worstOurs = 0;
  let laneBad: string[] = [];
  let rainWorst = 0;
  let rainMean = 0;
  let rainN = 0;
  let ceilingBad = 0;
  let bandsBad = 0;
  let stormyFrames = 0;
  let stepWorst = 0;
  for (const s of [0.5, 2]) {
    for (const [si, stack] of STACKS.entries()) {
      r.setScale(1);
      r.setLayers(stack.map((l) => cleanLayer(l as never, null)));
      I.tau = 1_795_990_000.5 + si * 7000;
      r.holdLevel(si === 0 ? 2.5 : 3.2);
      const tau = I.tau + 1000.25;
      for (const camS of [[3_000.5, 450.25, -6_000.75], [-41_000.25, 2_800.5, 23_000.5]]) {
        // The camera at scale s, and its cloud-space place: where the camera stands at scale 1.
        cloudSpaceInto(camS[0], camS[1], camS[2], s, G, q3);
        const cam1 = [q3[0], q3[1], q3[2]];
        const f1 = frameAt(1, cam1, tau);
        const fs = frameAt(s, camS, tau);
        // The map: every channel at world places about the camera, against the same channel at their cloud-space places.
        for (let layer = 0; layer < fs.count; layer++) {
          if (!(fs.stack[layer * V + 7] > 0)) continue;
          for (let k = 0; k < 300; k++) {
            const px = camS[0] + (rnd() - 0.5) * 24_000 * Math.min(1, s);
            const pz = camS[2] + (rnd() - 0.5) * 24_000 * Math.min(1, s);
            cloudSpaceInto(px, 0, pz, s, G, q3);
            const ts = texelAt(fs, layer, px, pz);
            const t1 = texelAt(f1, layer, q3[0], q3[2]);
            for (const k2 of SHARES) {
              const d = Math.abs(ts[k2] - t1[k2]);
              if (d > worstTexel) {
                worstTexel = d;
                worstTexelAt = `${k2} at scale ${s}, layer ${layer}: ${ts[k2]} / ${t1[k2]}`;
              }
            }
            worstBase = Math.max(worstBase, Math.abs(ts.base - s * t1.base) / Math.max(1, Math.abs(s * t1.base)));
            texels++;
            // The cut, a low layer's: its place, its column, its frame and its density through the card's own wiring, the lanes the
            // game's writers wrote at each scale, at heights through the layer and over and under it (`cloudRecipe.test.ts` 7's way).
            if (fs.stack[layer * V + 27] > 0.5) continue;
            const wired = (f: Any, t: Any, y: number): Any => {
              const sl = layer * V;
              const s0 = new THREE.Vector4(f.stack[sl], f.stack[sl + 1], f.stack[sl + 2], f.stack[sl + 3]);
              const g3 = new THREE.Vector4(t.localCover, t.rankMix, t.wetPlace, t.towerCut);
              const cur = f.rc[CLOUD_TYPES.indexOf('cumulonimbus')];
              const hb = Math.min(s0.x + t.base, s0.y - 1);
              const place = newRecipePlace();
              const pairAt = (i: number): readonly [number, number] => [f.rcut[i].x, f.rcut[i].y];
              const rims = (h: number, heaps: () => number, plain: number): number => (h > 0 ? heaps() : plain);
              recipePlaceWiredOf(SHAPE_NUM, (_n: string, v: number) => v, s0, g3, cur, hb, t.reach, t.cells, 1.6, 0, f.U, rims, Math.floor, pairAt, place);
              const w = newRecipeWired();
              recipeCutWiredOf(SHAPE_NUM, (_n: string, v: number) => v, y, place, f.U, w);
              const dens = recipeDensityWiredOf(SHAPE_NUM, 0.63, 0.41, w.col, place, f.U);
              return { place, w, dens, s0 };
            };
            const sl = layer * V;
            for (let h = 0; h < 12; h++) {
              const y1 = f1.stack[sl] - 400 + ((f1.stack[sl + 1] - f1.stack[sl] + 800) * (h + 0.5)) / 12;
              worldOfCloudInto(0, y1, 0, s, G, w3);
              const a = wired(fs, ts, w3[1]);
              const b = wired(f1, t1, y1);
              const pairs: [string, number, number][] = [
                ['x', a.place.x, b.place.x],
                ['W', a.place.W, b.place.W],
                ['wet', a.place.wet, b.place.wet],
                ['typeV', a.place.typeV, b.place.typeV],
                ['alt', a.w.col.alt, b.w.col.alt],
                ['below', a.w.col.below, b.w.col.below],
                ['height', a.w.col.height / s, b.w.col.height],
                ['base', G + (a.w.col.base - G) / s, b.w.col.base],
                ...(['altCov', 'cover', 'eLow', 'eHigh', 'threshold', 'anvilW', 'lean'] as const).map((k2) => [k2, a.w.frame[k2], b.w.frame[k2]] as [string, number, number]),
                ['density', a.dens, b.dens],
              ];
              for (const [k2, va, vb] of pairs) {
                const scaleOf = k2 === 'height' || k2 === 'base' ? Math.max(1, Math.abs(vb)) : 1;
                const d = Math.abs(va - vb) / scaleOf;
                if (d > worstCut) {
                  worstCut = d;
                  worstCutAt = `${k2} at scale ${s}: ${va} / ${vb}`;
                }
              }
              if (b.w.frame.threshold < 0.9999) inCloud++;
              cutPoints++;
            }
            // The reads of his noise at a point of this place (the graph's lines, pinned below): the shape, the detail, the curl and
            // our warp's curl, each the place over its own tile plus its own offset, compared on the circle.
            const yS = fs.stack[sl] + 0.3 * (fs.stack[sl + 1] - fs.stack[sl]);
            cloudSpaceInto(px, yS, pz, s, G, q3);
            const readsOf = (f: Any, P: number[]): number[] => {
              const p = [P[0] - f.cam[0], P[1] - f.cam[1], P[2] - f.cam[2]];
              const g = (k2: string): number => f.rq.get(k2);
              const L = `r.rq[${layer * 4}]`;
              const L2 = `r.rq[${layer * 4 + 1}]`;
              const Lw = `r.rq[${layer * 4 + 2}]`;
              return [
                p[0] * g('r.rt.x') + g(`${L}.x`),
                p[1] * g('r.rt.x') + g(`${L}.y`),
                p[2] * g('r.rt.x') + g(`${L}.z`),
                p[0] * g('r.rt.y') + g(`${L2}.x`),
                p[1] * g('r.rt.y') + g(`${L2}.y`),
                p[2] * g('r.rt.y') + g(`${L2}.z`),
                p[0] * g('r.rt.z') + g(`${L}.w`),
                p[2] * g('r.rt.z') + g(`${L2}.w`),
                p[0] * g('r.rv.y') + g(`${Lw}.x`),
                p[2] * g('r.rv.y') + g(`${Lw}.y`),
              ];
            };
            const ra = readsOf(fs, [px, yS, pz]);
            const rb = readsOf(f1, [q3[0], q3[1], q3[2]]);
            for (let i = 0; i < ra.length; i++) worstRead = Math.max(worstRead, wrapGap(ra[i], rb[i]));
          }
          // Ours' noise frames at a point of this layer (the graph's lines, pinned below): the shape volume's (along and across its
          // streak over its tile, the height over its base over the tile and its tallness) and the composite's (its turned frame).
          for (let k = 0; k < 40; k++) {
            const px = camS[0] + (rnd() - 0.5) * 20_000 * Math.min(1, s);
            const pz = camS[2] + (rnd() - 0.5) * 20_000 * Math.min(1, s);
            const sl = layer * V;
            const yS = fs.stack[sl] + rnd() * (fs.stack[sl + 1] - fs.stack[sl]);
            cloudSpaceInto(px, yS, pz, s, G, q3);
            const oursOf = (f: Any, P: number[]): number[] => {
              const g = (k2: string): number => f.u.get(k2);
              const p = [P[0] - f.cam[0], P[2] - f.cam[2]];
              const c = g(`u.off2[${layer}].z`);
              const sn = g(`u.off2[${layer}].w`);
              const along = (p[0] * c + p[1] * sn) / g(`u.streak[${layer}].x`);
              const across = p[1] * c - p[0] * sn;
              const sTile = g(`u.streak[${layer}].y`);
              const upM = P[1] - f.stack[layer * V];
              const tile = g('u.pn.w');
              const R = MA.DETAIL_TURN as number[];
              const da = along / tile;
              const du = upM / tile;
              const dc = across / tile;
              return [
                along / sTile + g(`u.off[${layer}].x`),
                upM / (sTile * g('u.l5.y')) + g(`u.off2[${layer}].x`),
                across / sTile + g(`u.off[${layer}].y`),
                along / (sTile * 4) + g(`u.streak[${layer}].z`),
                across / (sTile * 4) + g(`u.streak[${layer}].w`),
                da * R[0] + du * R[1] + dc * R[2] + g(`u.poff[${layer}].x`) + g('u.pn.x'),
                da * R[3] + du * R[4] + dc * R[5] + g(`u.poff[${layer}].y`) + g('u.pn.y'),
                da * R[6] + du * R[7] + dc * R[8] + g(`u.poff[${layer}].z`) + g('u.pn.z'),
              ];
            };
            const oa = oursOf(fs, [px, yS, pz]);
            const ob = oursOf(f1, [q3[0], q3[1], q3[2]]);
            for (let i = 0; i < oa.length; i++) worstOurs = Math.max(worstOurs, wrapGap(oa[i], ob[i]));
          }
        }
        // The march's lanes: each length the scale times its own, the root-of-distance factor the scale's root, the extinction and
        // the cloud-height lane one over it, every other lane (the reach, the shares, the screen's) as it is.
        const LEN = ['u.t0.y', 'u.t0.z', 'u.t1.x', 'u.t1.z', 'u.t7.x', 'u.t12.y', 'u.t12.w', 'u.l1.w', 'u.l9.y', 'u.l9.z', 'u.pn.w', 'u.t11.x'];
        const SAME_FRAME = /^u\.(off|off2|streak|poff|rch|pn\.[xyz]|t5\.w)/;
        for (const [k2, va] of fs.u as Map<string, number>) {
          // (The lean round: a lane the patches out on this branch wrote holds its first value at every scale, `leanLanes.ts`.)
          if (leanDropped(k2)) continue;
          const vb = f1.u.get(k2) as number;
          let want = vb;
          if (LEN.includes(k2)) want = s * vb;
          else if (k2 === 'u.t12.z') want = Math.sqrt(s) * vb;
          else if (k2 === 'u.pl0.x') want = vb / s;
          else if (k2 === 'u.l9.w') want = 1 / s;
          else if (SAME_FRAME.test(k2)) continue;
          if (!(Math.abs(va - want) <= 1e-9 * Math.max(1, Math.abs(want)))) laneBad.push(`${k2} ${va} / ${want}`);
        }
        for (const [k2, va] of fs.rq as Map<string, number>) {
          if (/^r\.(rq|ro|ro2|rl)\b/.test(k2)) continue;
          const vb = f1.rq.get(k2) as number;
          let want = vb;
          // (Step 2's part B: each layer's tiles `lz` fold as `rt`, its flat base and dense from `lw.xy` as `rh.zw`; its wet dials,
          // lean and stretch, and each type's own Carving, Wispy edges, Thickness and Raining's change are shares, as they are.)
          if (['r.rt.x', 'r.rt.y', 'r.rt.z', 'r.rv.y'].includes(k2) || /^r\.lz\[\d+\]\.[xyz]$/.test(k2)) want = vb / s;
          else if (['r.rh.z', 'r.rh.w', 'r.rk.y'].includes(k2) || /^r\.lw\[\d+\]\.[xy]$/.test(k2)) want = s * vb;
          // (Step 3's parts 5 and 6, the storm block's anvil lanes: the ceiling `cb[6].x` a world height through the door, the anvil's
          // depth and its soft lid `cb[6].y`, `cb[7].x` lengths, the flare, the cut, the skin and the streaks shares, as they are.)
          else if (k2 === 'r.cb[6].x') {
            worldOfCloudInto(0, vb, 0, s, G, w3);
            want = w3[1];
          } else if (['r.cb[6].y', 'r.cb[7].x'].includes(k2)) want = s * vb;
          if (!(Math.abs(va - want) <= 1e-9 * Math.max(1, Math.abs(want)))) laneBad.push(`${k2} ${va} / ${want}`);
        }
        // Every layer's band, top and reach band through the door; the reach itself the world's. The check of step 3: a storm layer is one
        // while a storm of its own stands within the storm reach (the world's) and its ease, and its band is walked toward its storms near
        // by how far inside that reach each stands: the world's distance, so at scale s other storms are near than at scale 1 in cloud
        // space. A storm layer's band top and reach vector's top are held to that rule at each scale (between its own band top and its
        // storm's top, the band its storms near raised), its own band top, deck top and base through the door; the bands merged from them
        // too where no layer is a storm layer at either scale.
        let stormy = false;
        for (let i = 0; i < fs.count; i++) {
          const anyStorm = fs.storm[i] > 0.5 || f1.storm[i] > 0.5;
          if (anyStorm) stormy = true;
          // The deck's own top (a storm layer's slot holds its storm's: less its rise) and its own band top before its storms raise it.
          const own = (f: Any): [number, number] => [f.stack[i * V + 1] - f.rise[i], f.storm[i] > 0.5 ? f.bandIn[i] : f.bandTop[i]];
          const [ts, bs] = own(fs);
          const [t1, b1] = own(f1);
          const pairs: [number, number][] = [[fs.stack[i * V], f1.stack[i * V]], [ts, t1], [bs, b1], [fs.u.get(`u.rch[${i}].z`), f1.u.get(`u.rch[${i}].z`)]];
          if (!anyStorm) pairs.push([fs.bandTop[i], f1.bandTop[i]], [fs.u.get(`u.rch[${i}].w`), f1.u.get(`u.rch[${i}].w`)]);
          for (const [a, b] of pairs) {
            worldOfCloudInto(0, b, 0, s, G, w3);
            if (!(Math.abs(a - w3[1]) <= 1e-3)) bandsBad++;
          }
          for (const f of [fs, f1]) {
            if (!(f.storm[i] > 0.5)) continue;
            const band = f.band[i];
            if (!(Object.is(f.bandTop[i], band) && band >= f.bandIn[i] && band <= f.stack[i * V + 1] + 0.01 && Object.is(f.u.get(`u.rch[${i}].w`), Math.max(ST.STORM_ONLY[i] > 0.5 ? f.stack[i * V] : f.stack[i * V + 1] - f.rise[i], band)))) bandsBad++;
          }
          if (fs.u.get(`u.rch[${i}].x`) !== f1.u.get(`u.rch[${i}].x`)) bandsBad++;
          if (!(Math.abs(fs.stack[i * V + 16] - s * f1.stack[i * V + 16]) <= 1e-3 && Math.abs(fs.stack[i * V + 17] - s * f1.stack[i * V + 17]) <= 1e-2)) bandsBad++;
        }
        if (!stormy) {
          for (let b = 0; b < fs.nBands; b++) {
            for (const k2 of [0, 1]) {
              worldOfCloudInto(0, f1.bands[b * 4 + k2], 0, s, G, w3);
              if (!(Math.abs(fs.bands[b * 4 + k2] - w3[1]) <= 1e-2)) bandsBad++;
            }
          }
          if (fs.nBands !== f1.nBands) bandsBad++;
        } else stormyFrames++;
        // The step rules the march runs on its lanes (`cloudStepOf`, `clearStrideOf`): at a world distance at scale s, the scale times
        // scale 1's at the cloud-space distance.
        for (let k = 0; k < 200; k++) {
          const t1 = 10 + rnd() * 60_000;
          const base1 = 5 + rnd() * 900;
          const a = TU.cloudStepOf(SHAPE_NUM, s * t1, s * base1, fs.u.get('u.t12.z'), fs.u.get('u.t12.w'));
          const b = TU.cloudStepOf(SHAPE_NUM, t1, base1, f1.u.get('u.t12.z'), f1.u.get('u.t12.w'));
          const c = TU.clearStrideOf(SHAPE_NUM, s * base1, 3.7, fs.u.get('u.t12.y'));
          const d = TU.clearStrideOf(SHAPE_NUM, base1, 3.7, f1.u.get('u.t12.y'));
          stepWorst = Math.max(stepWorst, Math.abs(a - s * b) / (s * b), Math.abs(c - s * d) / (s * d));
        }
        // The rain at the camera (and coming on its ring): read off the map's four texels about the camera, world-sized, so at another
        // scale the same slow field is read at other places: a tolerance, its reason the texels'.
        for (const k2 of ['rate', 'shower', 'steady', 'drizzle', 'coming'] as const) {
          const d = Math.abs(fs.rain[k2] - f1.rain[k2]);
          rainWorst = Math.max(rainWorst, d);
          rainMean += d;
          rainN++;
        }
        if (!(Math.abs(fs.ceiling - s * f1.ceiling) <= 1e-6 * Math.max(1, Math.abs(f1.ceiling)))) ceilingBad++;
        summary.push(`scale ${s} stack ${si}`);
      }
    }
  }
  Object.assign(RECIPE_TUNE, savedR);
  r.setScale(1);
  ok(texels > 1500 && worstTexel < 1e-6 && worstBase < 1e-9, `the map's twin at scale 0.5 and 2 at a world place is the twin at scale 1 at its cloud-space place, the same moment: every channel of its three slices (${SHARES.length} of them: cover, mix, top, wetness, core, tower, the weather field's level, the rain's kinds, the profile's grade and scale, the cut's local cover, rank, wetness and tower spot) within ${worstTexel.toExponential(1)}, and each heap's base in proportion to the scale (worst ${worstBase.toExponential(1)} of it), over ${texels} places of two stacks (${worstTexelAt || 'none off'})`);
  ok(cutPoints > 10000 && inCloud > 2000 && worstCut < 1e-6, `the cut through the card's own wiring (\`recipePlaceWiredOf\`, \`recipeCutWiredOf\`, \`recipeDensityWiredOf\`, the lanes the game's writers wrote at each scale): its allowance, cut, wetness, anvil type, the point's share of its column, the column's height and base through the door, his altitude coverage, erosions, threshold, our anvil and its lean, and the density, at scale s the same as scale 1's in cloud space (${cutPoints} points, ${inCloud} where cloud may stand; worst ${worstCut.toExponential(1)}: ${worstCutAt || 'none'})`);
  ok(worstRead < 1e-9, `a world point's reads of his noise (the shape, the detail, the curl, our warp's curl) at scale s land where its cloud-space point's do at scale 1, on the circle of each tile (worst ${worstRead.toExponential(1)} of a tile)`);
  ok(worstOurs < 1e-9, `ours' noise frames (the shape volume along and across each layer's streak and up its tallness, our warp's read of the map, the composite's turned frame and clock) at scale s land where scale 1's do in cloud space (worst ${worstOurs.toExponential(1)} of a tile)`);
  ok(laneBad.length === 0, `every lane of the march and the cut at scale s is scale 1's folded by the door alone: the step and light lengths, the walk's and the search's reaches, the strides, the jitter's distances, the curl, the anvil's reach, the warp, the composite's tile, his tiles, flat base, dense from and anvil depth the scale times their own, the root-of-distance factor the scale's root, the extinction and l9.w one over it, the reach, the shares and the screen's lanes as they are (${laneBad.slice(0, 4).join('; ') || 'none off'})`);
  ok(bandsBad === 0, `every layer's base, top, band top, the march's reach bands and merged bands through the door, cells and patches the scale times their own, the reach itself the world's; a storm layer's band walked to its storms near by their world distance at each scale (the check of step 3: ${stormyFrames} frames with a storm layer at either scale, their merged bands held to that rule alone)`);
  ok(stepWorst < 1e-12, `the march's step rules on those lanes (\`cloudStepOf\`'s root of the distance, \`clearStrideOf\`'s stride) at a world distance are the scale times scale 1's at the cloud-space distance (worst ${stepWorst.toExponential(1)})`);
  ok(ceilingBad === 0, "the ships' ceiling (the low deck's fair-weather top) is the scale times its own");
  ok(rainWorst < 0.05, `the rain at the camera and coming, read off the map's four world-sized texels about the camera, stays within ${rainWorst.toFixed(4)} of scale 1's at the cloud-space camera (mean ${(rainMean / rainN).toFixed(4)} over ${rainN} reads: the field is the same, the texels' places are not)`);
  r.detach();
  CLOUD_SCALE[0] = 1;
}

// ---------------------------------------------------------------------------------------------- 4. numbers only
{
  const r = RUN.CLOUD_RUN;
  const I = RUN.CLOUD_IN;
  I.tau = 1_795_992_000.5;
  r.attach({ planetId: 'naboo', packId: 'naboo', weights: WS.climateFor('naboo', 5), groundY: 12.5, renderer: null });
  r.frame();
  const v0 = r.version;
  const fv0 = TU.CLOUD_FEED.version;
  r.fullWant = false;
  RECIPE_ASK.ask = false;
  const said = RUN.cloudsDebug({ tune: { scale: 0.5 } }) as Any;
  ok(CLOUD_SCALE[0] === 0.5 && r.version > v0 && TU.CLOUD_FEED.version > fv0 && r.fullWant === true && RECIPE_ASK.ask === false && said?.scale?.now === 0.5, "the console's `clouds({ tune: { scale } })` sets it: the stack packed again, the map laid whole once, the march's history let go (the feed's version moved), and no bake asked (his noise is cloud space)");
  const held = RUN.cloudsDebug({ tune: { scale: 7 } }) as Any;
  ok(CLOUD_SCALE[0] === 2 && (held.said ?? []).some((w: string) => /held to 2/.test(w)), 'a scale past its range is held there, in words');
  const set = RUN.cloudDialSet();
  const g = set.groups.find((x: Any) => x.title === 'The scale');
  const d = g?.dials?.[0];
  d?.set(0.75);
  ok(!!d && d.key === 'tune.scale' && d.label === 'Cloud scale' && d.min === 0.25 && d.max === 2 && d.get() === 0.75 && CLOUD_SCALE[0] === 0.75 && /More is bigger clouds/.test(d.note), 'the dial "Cloud scale" (0.25 to 2, more is bigger clouds) sets it through the console\'s own setter');
  d?.set(1);
  r.detach();
  CLOUD_SCALE[0] = 1;
  // Nothing of the card's graphs reads the scale: it is in the writers alone (the march's, the cut's, the map's packing and twin).
  const march = src('src/sky/clouds/cloudMarch.ts');
  const graphs = [march.slice(march.indexOf('function densityFn('), march.indexOf('// ---------------------------------------------------------------- the composite')), src('src/sky/clouds/cloudMapGpu.ts'), src('src/sky/clouds/cloudResolve.ts'), src('src/sky/clouds/cloudNoise.ts')];
  ok(graphs.every((t) => !/CLOUD_SCALE/.test(t)), "no graph of the card (the march's density, light and walk, the map's computes, the resolve, the noise's bakes) reads the scale: it reaches the card as numbers the CPU already sends");
  // (The flight flip of 4 December: `writeWayInto`, the jump's lane where the map read's warp at the scale stays within the borders.)
  // (Row 24a's item 3: `bakeStep`, the light bake's frame record, whose grids are made invalid when the scale moves.)
  // (Row 24a's item 7: `stormGateReachKept`, the storm light gate's reach, the light's reach and the warp at the scale.)
  // (Row 24a's item 8: the clouds' shadow's check, `sunCheck`, which hands the scale to its reach: the clouds' consolidation, C2.5, read it
  // there on asking, where the shadow's frame, `sunStep`, kept it a frame for the check before.)
  // (The lean round: `writeWayInto` no longer reads it, the empty-air jump's lane it scaled out on this branch with the jump.)
  const writers = ['writeDials', 'writeProfileDials', 'writeOffsets', 'prepareReuse', 'bakeStep', 'stormGateReachKept', 'sunCheck'];
  const reads = [...march.matchAll(/CLOUD_SCALE\[0\]/g)].map((m) => {
    const before = march.slice(0, m.index);
    const fn = [...before.matchAll(/\n {0,2}(?:export )?(?:private )?(?:async )?(?:function )?([a-zA-Z]+)\([^)]*\)(?:: [^{]+)? \{/g)].pop();
    return fn ? fn[1] : '?';
  });
  ok(reads.length === writers.length && reads.every((n) => writers.includes(n)), `the march reads the scale in its seven writers alone (${reads.join(', ')})`);
  // The program's three cloud heights held as numbers (the rain bellies' window, ours' anvil read's least reach) read in cloud space
  // through l9.w, the march's own vector (no binding added).
  const bellies = march.match(/smoothstep\(2500, 8000, colM\.mul\(R\.l9\.w\)\)/g) ?? [];
  ok(bellies.length === 2 && /If\(aw\.mul\(R\.l9\.y\)\.mul\(R\.l9\.w\)\.greaterThan\(50\), \(\) => \{/.test(march) && !/smoothstep\(2500, 8000, colM\)/.test(march) && /l9\.w = 1 \/ sc;/.test(march), "the program's three cloud heights (both rain bellies' 2.5 to 8 km window, ours' anvil read's 50 m) take the column and the reach over the scale, through l9.w, which the dials write as one over it");
  // The graph's lines the invariance restates above, held as they stand.
  // (Step 2's part B: the shape's read is the place leaned and stretched, `pS`, which at the base sheets' nought lean and stretch is the place itself;
  // the layer's `rt` is its own tiles, `lz`, each `rt`'s at the base sheets: what the restatement above reads.)
  // (Step 3's part 6: the detail's read is the place less the anvil's streaks, page two's stretch times the anvil's share, nought outside
  // every anvil, where the restatement above reads; the stretch is the storm's own lengths, born scaled.)
  ok(march.includes('Q.shape.sample(pS.mul(Q.rt.x).add(ro.xyz).add(sOff).sub(vec3(rd.x, 0, rd.y).mul(f.leanK)))') && march.includes('Q.curl.sample(p.xz.mul(Q.rt.z).add(vec2(ro.w, ro2.w)))') && march.includes('Q.curl.sample(p.xz.mul(Q.rv.y).add(rl.xy))') && march.includes('const pD = anv ? p.sub(vec3(skin.x, 0, skin.y).mul(f.an.A.mul(cb8.x))) : p;') && march.includes('const duv = pD.mul(Q.rt.y).add(ro2.xyz)') && march.includes('const suv = vec3(along.div(sTile).add(sO.x), upM.div(sTile.mul(R.l5.y)).add(o2W.x), across.div(sTile).add(sO.y))') && march.includes('const wa = p.x.mul(o2W.z).add(p.z.mul(o2W.w)).div(skW.x).div(skW.y.mul(4)).add(skW.z);') && march.includes('const da = along.add(cu.x.mul(bend)).div(tile);'), "the reads restated above are the graph's own lines (his four, ours' shape, warp and composite frames)");
  // Later builds are born scaled.
  ok(/born scaled/.test(src('docs/lessons/volumetrics.md')), "the lessons say later builds (ceilings, anvils, fronts, cirrus, the ships-below rule) are born scaled");
}

console.log(`\n${checks} checks passed`);
