// Storm life and the anvil, the step's anchor over parts 1 to 4 (pass 3's shape rebuild, step 3; the brief
// `A:\swg3js\port\pass3-design\shape-rebuild\storm-life.md`, "Proofs"): with every new dial at its start and every sheet empty, held
// against the build step 3 was cut from (f1e0c5a), its own modules out of git:
//   1. Storms off: every layer is the build before's to the bit;
//   2. Storms on, with no cumulonimbus at any level the weather field spans now and no storm alive in the window (His sky, Single clouds,
//      a world whose decks hold none, a world's storm deck at a level long after its last stormy one): every layer is the build before's
//      to the bit;
//   3. the check of step 3: the six worlds whose storms are a storm deck of their own, each build's own start, following the shared
//      schedule over two days: with Storms off at every moment, and with Storms on at every moment none of the deck's storms is near, the
//      sky is the build before's to the bit, the storm deck an idle slot past its layers (its own numbers named and left out).
// "Every layer" is the run's frame (the stack, the bands and their tops, the plan, the map's tune, the drifts), every uniform of the
// march and of the cut, every channel of the twin's texels in both rings (the third slice's cover and wetness as the map writes them), and
// the rain at the camera. What step 3 added and reads nowhere in such a sky is named and left out: the two lanes part 1 took (each
// layer's storm rise, nought; each type's storm mark), part 3's storm block and part 4's two life vectors after the cut's array, and, with
// Storms on, cumulonimbus's own rows of the types and of the cut, which hold its stand-in's (towering's) numbers by design: no layer of
// these skies weighs it.
// (A layer of alto and cirro types is the cut's here, so where the base draws one by the profile's density the rain at the camera, which
// the cut's cloud over the camera gates, is set aside, counted and its real differences shown; every own-world sky and moment is held
// again with its Middle and High decks off on both builds, where the rain is held at every frame.)
//
// Run: node tools/swg/tests/cloudStormAnchor.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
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

/** The build step 3 was cut from (the lab-and-menu build's check fixes, on the trunk). */
const BASE = 'f1e0c5a';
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
  LY: await load(base, 'sky/clouds/cloudLayers.ts'),
  MP: await load(base, 'sky/clouds/cloudMap.ts'),
  MA: await load(base, 'sky/clouds/cloudMarch.ts'),
  RC: await load(base, 'sky/clouds/cloudRecipe.ts'),
  RG: await load(base, 'sky/clouds/cloudRecipeGpu.ts'),
  TU: await load(base, 'sky/clouds/cloudTune.ts'),
  RUN: await load(base, 'sky/clouds/cloudRun.ts'),
  RH: await load(base, 'world/rainHere.ts'),
  WS: await load(base, 'world/weatherSchedule.ts'),
  LM: await load(base, 'lab/labMath.ts'),
  CL: await load(base, 'sky/clouds/cloudClimate.ts'),
});
const N = await tree(NEW);
const O = await tree(OLD);
// What is held here is the code, never the worlds' rows (`cloudStacks.test.ts` pins those), so the base's own low rows are laid on both
// builds for the two worlds read below, and every number is held to the bit.
for (const w of ['naboo', 'dantooine']) N.CL.CLOUD_CLIMATES[w].low = O.CL.CLOUD_CLIMATES[w].low;
// (The look's starts the droplets' light moved, held at the base's for the whole suite, which reads them only to compare: `leanLanes.ts`.)
leanStartsHeld((await load(NEW, 'sky/clouds/cloudShape.ts')).CLOUD_LOOK, (await load(OLD, 'sky/clouds/cloudShape.ts')).CLOUD_LOOK);
const ST = await load(NEW, 'sky/clouds/cloudStorm.ts');
const TB = await load(NEW, 'sky/clouds/cloudStormTable.ts');
const { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_TYPES, CLOUD_TYPE_VEC4 } = N.LY;
const TV = CLOUD_TYPE_VEC4 * 4;
const CB = CLOUD_TYPES.indexOf('cumulonimbus');
const GY = 12.5;

/** Every number of a record of vectors, arrays of vectors, a matrix or a typed array, in order (the comparisons' list). */
function numbersOf(v: unknown, path: string, out: [string, number][]): void {
  if (v instanceof THREE.Vector4) out.push([`${path}.x`, v.x], [`${path}.y`, v.y], [`${path}.z`, v.z], [`${path}.w`, v.w]);
  else if (v instanceof THREE.Matrix3) v.elements.forEach((e, i) => out.push([`${path}[${i}]`, e]));
  else if (Array.isArray(v)) v.forEach((e, i) => numbersOf(e, `${path}[${i}]`, out));
  else if (ArrayBuffer.isView(v)) Array.from(v as unknown as ArrayLike<number>).forEach((e, i) => out.push([`${path}[${i}]`, e]));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) numbersOf((v as Record<string, unknown>)[k], `${path}.${k}`, out);
  else if (typeof v === 'number') out.push([path, v]);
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
/** A tree's run's frame as numbers (everything the card, the march's writers and the weather read of it); with Storms on, cumulonimbus's types row named out. */
function runNumbers(T: Any, standIn: boolean): [string, number][] {
  const r = T.RUN.CLOUD_RUN;
  const out: [string, number][] = [];
  numbersOf({ stack: r.stackF, types: r.typesF, bands: r.bandsF, frame: r.frameF, plan: r.planF, tune: r.tuneF, drift: r.fullDrift, bandTop: r.sf.bandTop, covers: r.coversF, count: r.count, nBands: r.bands, level: r.level }, 'run', out);
  const mf = r.mf;
  numbersOf({ lifeI: mf.lifeI, lifeF: mf.lifeF, groupI: mf.groupI, groupF: mf.groupF, level: mf.level, aloftX: mf.aloftX, aloftZ: mf.aloftZ, groundY: mf.groundY, baseScale: mf.baseScale, rowsWet: mf.rowsWet, regionCount: mf.regionCount }, 'mf', out);
  const feed = T.TU.CLOUD_FEED;
  numbersOf({ baseScale: feed.baseScale, seconds: feed.seconds, count: feed.count, under: T.LY.BAND_UNDER[0] }, 'feed', out);
  const rain = T.RH.RAIN_HERE;
  numbersOf({ rate: rain.rate, shower: rain.shower, steady: rain.steady, drizzle: rain.drizzle, coming: rain.coming, target: rain.target }, 'rain', out);
  if (!standIn) return out;
  return out.filter(([nm]) => {
    const m = /^run\.types\[(\d+)\]$/.exec(nm);
    return !m || Math.floor(Number(m[1]) / TV) !== CB;
  });
}
/** The march's and the cut's uniforms a tree's writers write from its run's feed, at a camera. */
function writersOf(T: Any, cam: number[], streaks: Float64Array): { u: [string, number][]; r: [string, number][] } {
  const M = T.MA;
  const F = T.TU.CLOUD_FEED;
  M.writeDials(M.CLOUD_U);
  M.writeProfileDials(M.CLOUD_U);
  M.EVOLVE_IN[0] = F.seconds;
  M.EVOLVE_IN[1] = 0.37;
  M.writeEvolveKept(M.CLOUD_U);
  M.writeReachInto(M.CLOUD_U, F.stack, F.count);
  M.CLOUD_U.t11.x = F.baseScale;
  for (let i = 0; i < F.layers.length && i < CLOUD_LAYER_MAX; i++) M.streakInto(F.layers[i].types, F.layers[i].shares, F.layers[i].seed, F.layers[i].turn, streaks, i * 2);
  const camV = new THREE.Vector3(cam[0], cam[1], cam[2]);
  M.writeOffsets(M.CLOUD_U, F.stack, F.count, F.drift, streaks, camV);
  T.RG.writeRecipeFrame(camV);
  const u: [string, number][] = [];
  numbersOf(M.CLOUD_U, 'u', u);
  const r: [string, number][] = [];
  numbersOf(T.RG.RECIPE_U, 'r', r);
  return { u, r };
}
/**
 * What step 3 added that such a sky reads nowhere, named and taken out of the tree's lists (each checked for what it stands for first):
 * each layer's storm rise (`u.off2[i].y`, nought: no storm layer), each type's storm mark (the curve vector's last lane: 1 for
 * cumulonimbus with Storms off, nought every other and with Storms on, its stand-in's), the storm block and the life vectors after the
 * cut's array, and with Storms on cumulonimbus's own rows of the cut (its curve, value and sheet lanes the stand-in's, towering's).
 */
function takeStep3(n: { u: [string, number][]; r: [string, number][] }, o: { u: [string, number][]; r: [string, number][] }, on: boolean): { u: [string, number][]; r: [string, number][]; ou: [string, number][]; or: [string, number][]; good: boolean } {
  let good = true;
  const A = N.RG.RQ_AT;
  const u = n.u.map(([nm, v]): [string, number] => {
    if (/^u\.off2\[\d+\]\.y$/.test(nm)) {
      if (!Object.is(v, 0)) {
        good = false;
        WHY.push(`${nm} ${v}`);
      }
      return [nm, 0.5];
    }
    return [nm, v];
  });
  const cbRow = (nm: string): boolean => new RegExp(`^r\\.(rc|tp|tr)\\[${CB}\\]\\.`).test(nm) || [A.types + CB, A.tp + CB, A.tr + CB].includes(Number(/^r\.rq\[(\d+)\]\./.exec(nm)?.[1] ?? -1));
  const mark = (nm: string): number => {
    const m = /^r\.(?:rc\[(\d+)\]|rq\[(\d+)\])\.w$/.exec(nm);
    if (!m) return -1;
    const ti = m[1] !== undefined ? Number(m[1]) : Number(m[2]) - A.types;
    return ti >= 0 && ti < CLOUD_TYPES.length ? ti : -1;
  };
  const r: [string, number][] = [];
  for (const [nm, v] of n.r) {
    if (/^r\.cb\[/.test(nm) || Number(/^r\.rq\[(\d+)\]/.exec(nm)?.[1] ?? -1) >= A.cb) continue;
    const ti = mark(nm);
    if (ti >= 0) {
      if (v !== (ti === CB && !on ? 1 : 0)) {
        good = false;
        WHY.push(`${nm} ${v}`);
      }
      r.push([nm, 0.5]);
      continue;
    }
    if (on && cbRow(nm)) continue;
    r.push([nm, v]);
  }
  // The build before's own lists with the same names taken out (its curve vectors' last lane unwritten, 0.5 as it stood).
  const or = o.r.filter(([nm]) => !(on && cbRow(nm) && mark(nm) < 0)).map(([nm, v]): [string, number] => (mark(nm) >= 0 ? [nm, 0.5] : [nm, v]));
  return { u, r, ou: o.u, or, good };
}
/** What `takeStep3` found standing for something else, in words (the check's message). */
const WHY: string[] = [];
// (Part 3's `stormLeast` and part 4's `stormWet`, a storm layer's least allowance and wetness: nought outside a storm layer, held below.)
const texelNumbers = (t: Any): [string, number][] => Object.keys(t).filter((k) => typeof t[k] === 'number' && k !== 'stormLeast' && k !== 'stormWet').map((k) => [k, t[k]] as [string, number]);
const setIn = (I: Any, tau: number, cam: number[]): void => {
  I.tau = tau;
  I.dayTime = 0.55;
  I.camX = cam[0];
  I.camY = cam[1];
  I.camZ = cam[2];
  I.wFollow = 1;
};
const cams: number[][] = [
  [1200.5, 650.25, -3400.5],
  [-9000.25, 3100.5, 7000.75],
  [7777.125, 9400.5, 12.5],
];
let seed = 0x41c4;
const rnd = (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

/**
 * A sky: a world, its stack (null: the tree's own start handed to both builds; `own`: each build its own start, the climates as they
 * stand), the cut's dials a preset sets, the levels.
 */
interface Sky {
  name: string;
  world: string;
  stack: Record<string, unknown>[] | null;
  recipe: Record<string, number>;
  levels: number[];
  own?: boolean;
  /** (Decks switched off on both builds once the stack is laid, so the rain at the camera is held whole.) */
  off?: string[];
}

/**
 * The check of step 3: a storm deck (cumulonimbus alone, no cloud of its own) is a slot past the build before's layers on six worlds.
 * Idle (none of its storms near) it is drawn nowhere and walked by no loop of the march; whether a number's name addresses a layer slot
 * at or past `bc` (the base's layer count): those numbers are the idle storm deck's own, named and left out, each held idle besides.
 */
const LM = CLOUD_LAYER_MAX;
const V = CLOUD_LAYER_VEC4 * 4;
function pastLayers(nm: string, bc: number): boolean {
  if (nm === 'run.count' || nm === 'feed.count') return true;
  let m = /^run\.(stack|covers|plan|drift|bandTop)\[(\d+)\]$/.exec(nm);
  if (m) {
    const per = ({ stack: V, covers: N.LY.COVER_FLOATS, plan: 2 * N.MP.RING_FLOATS, drift: 4, bandTop: 1 } as Record<string, number>)[m[1]];
    return Math.floor(Number(m[2]) / per) >= bc;
  }
  m = /^r\.rq\[(\d+)\]/.exec(nm);
  if (m) {
    const A = N.RG.RQ_AT;
    const i = Number(m[1]);
    return (i < A.types && Math.floor(i / A.layer) >= bc) || [A.lz, A.lw, A.lx].some((b: number) => i >= b + bc && i < b + LM);
  }
  m = /^(u|r)\.(\w+)\[(\d+)\]/.exec(nm);
  if (m) {
    const rec = m[1] === 'u' ? N.MA.CLOUD_U : N.RG.RECIPE_U;
    const arr = rec[m[2]];
    return Array.isArray(arr) && arr.length === LM && Number(m[3]) >= bc;
  }
  return false;
}
/**
 * Whether the base's run draws a layer by the profile's density this frame (its stack slot's count, s1.w, over nought and its s6.w at
 * one, the base's high flag).
 */
const highIn = (ro: Any, bc: number): boolean => { for (let l = 0; l < bc; l++) if (ro.stackF[l * V + 7] > 0 && ro.stackF[l * V + 27] === 1) return true; return false; };
/**
 * The frames whose rain at the camera was set aside (the base drawing a high layer), and those of them where it was really apart, with
 * the first few; each run with every alto and cirro deck off on both sides holds the rain at every frame.
 */
const RAIN = { aside: 0, apart: 0, first: [] as string[] };
const rainAsideOf = (where: string, d: string[], high: boolean): string[] => {
  if (!high) return d;
  RAIN.aside++;
  const rain = d.filter((x) => x.startsWith('rain.'));
  if (rain.length) {
    RAIN.apart++;
    if (RAIN.first.length < 3) RAIN.first.push(`${where}: ${rain.join('; ')}`);
  }
  return d.filter((x) => !x.startsWith('rain.'));
};
const rainWords = (): string => (RAIN.aside ? `the rain at the camera where the base draws no alto or cirro layer (set aside at ${RAIN.aside} frames where it draws one, really apart at ${RAIN.apart} of them${RAIN.first.length ? `: ${RAIN.first.join(' | ')}` : ''}; held at every frame with those decks off on both sides, below)` : 'the rain at the camera at every frame');
/** The decks a sky switches off on both builds once its stack is laid (the low-only runs), each through its own console edit. */
const OFF_LOW = ['Middle deck', 'High deck'];
/** The names of a `differing` list's entries (each "name a / b"). */
const nameOf = (d: string): string => d.slice(0, d.indexOf(' '));
/** Whether the tree's layers past the base's are idle storm decks this frame (the check of step 3). */
function idlePast(bc: number): boolean {
  const rn = N.RUN.CLOUD_RUN;
  for (let l = bc; l < rn.count; l++) if (!(ST.STORM_ONLY[l] === 1 && rn.stackF[l * V + 7] === 0 && ST.STORM_LAYERS[l * ST.STORM_LAYER_FLOATS] === 0)) return false;
  return rn.frameF[0] === bc && N.TU.CLOUD_FEED.count === rn.count;
}
const presetSky = (id: string, world: string): Sky => {
  const p = N.LM.LAB_RECIPE_PRESETS.find((x: Any) => x.id === id);
  const c = p.cover;
  return { name: p.label, world, stack: [{ name: p.label, types: [...p.layer.types], ...(p.layer.shares ? { shares: [...p.layer.shares] } : {}), cover: [c, c, c, c, c], base: p.layer.base, thickness: p.layer.thickness }], recipe: { ...p.recipe }, levels: [0.5, 2.5, 3.8] };
};
const SKIES: Sky[] = [
  presetSky('his-sky', 'tatooine'),
  presetSky('single', 'tatooine'),
  { name: "Tatooine's own decks", world: 'tatooine', stack: null, recipe: {}, levels: [0.5, 2.5, 3.8] },
  // A storm deck at a level long after its last stormy one: cumulonimbus alone, its cover and share only at levels 3 and 4, beside a fair
  // cumulus deck, held at level 0 (the weather field spans to about 1.2 there, where it lays nothing and bears none). (Naboo's own storm
  // deck lays cover from level 2, eased a fifth of the way at 1.2, so the field keeps it a storm layer even at level 0: part 1's record.)
  { name: 'a storm deck at level 0, its last stormy level 3', world: 'naboo', stack: [{ name: 'fair', types: ['cumulus'], cover: [0.3, 0.35, 0.45, 0.55, 0.6], base: 900, thickness: 1600 }, { name: 'Storm deck', types: ['cumulonimbus'], shares: [[0, 0, 0, 0.1, 0.2]], cover: [0, 0, 0, 0.08, 0.19], base: 900, thickness: 9200 }], recipe: {}, levels: [0] },
];
/**
 * Storms off only: Towers (a storm deck's cumulonimbus share at every level), and Naboo's and Dantooine's own decks at a stormy level,
 * each build's own (the check of step 3: Naboo's storm deck, past the base's three, idle with Storms off, so Naboo's sky is the base's).
 */
const OFF_SKIES: Sky[] = [presetSky('towers', 'tatooine'), { name: "Naboo's own decks", world: 'naboo', stack: null, recipe: {}, levels: [0, 1, 2.5, 3.8], own: true }, { name: "Corellia's own decks", world: 'corellia', stack: null, recipe: {}, levels: [1.5, 3], own: true }, { name: "Dantooine's own decks", world: 'dantooine', stack: null, recipe: {}, levels: [3], own: true }];

function anchor(label: string, on: boolean, skies: Sky[]): void {
  RAIN.aside = 0;
  RAIN.apart = 0;
  RAIN.first.length = 0;
  const both = [N, O];
  ST.STORM_TUNE.on = on ? 1 : 0;
  const bad: string[] = [];
  let frames = 0;
  let texels = 0;
  let layers = 0;
  let good = true;
  let stormy = 0;
  let idle = 0;
  const streaks = [new Float64Array(CLOUD_LAYER_MAX * 2), new Float64Array(CLOUD_LAYER_MAX * 2)];
  for (const sky of skies) {
    const keep = both.map((T) => ({ ...T.RC.RECIPE_TUNE }));
    for (const T of both) {
      T.SC.CLOUD_SCALE[0] = 1;
      setIn(T.RUN.CLOUD_IN, 1_796_500_000.5, cams[0]);
      T.RUN.CLOUD_RUN.attach({ planetId: sky.world, packId: sky.world, weights: N.WS.climateFor(sky.world, 5), groundY: GY, renderer: null });
      Object.assign(T.RC.RECIPE_TUNE, sky.recipe);
    }
    // (No world starts with its Middle deck: added to the tree's by the console's own edit where the base's start holds it, between the
    // low and the high decks: off for a sky laid from the tree's start; on, as the base lays it, for each build's own.)
    if (sky.stack === null) N.RUN.cloudsDebug({ layer: { add: sky.own ? 'middle' : { deck: 'middle', on: false }, at: 1 } });
    // A world's own start handed to both builds as the tree's, so what is held is the code; or (`own`, the check of step 3) each build's
    // own start, the climates as they stand: a world SWG thunders on has its storm deck past the base's three, idle (held below).
    const stack = sky.stack ?? (sky.own ? null : N.RUN.CLOUD_RUN.layers.map((l: Any) => JSON.parse(JSON.stringify(l))));
    if (stack) for (const T of both) T.RUN.CLOUD_RUN.setLayers(stack.map((l: Any) => T.LY.cleanLayer(l as never, null)));
    // (Each build's own start is compared as the base lays it, the Middle deck added on, above.)
    // (The low-only skies: the named decks switched off on both builds, each by its own console's edit.)
    for (const name of sky.off ?? []) for (const T of both) T.RUN.cloudsDebug({ layer: { name, on: false } });
    for (const level of sky.levels) {
      for (const T of both) {
        T.RUN.CLOUD_RUN.holdLevel(level);
        T.RUN.CLOUD_RUN.holdNow();
      }
      for (const [ci, cam] of cams.entries()) {
        for (const T of both) {
          setIn(T.RUN.CLOUD_IN, 1_796_500_000.5 + 1000 * (frames + 1) + ci * 0.37, cam);
          T.RUN.CLOUD_RUN.rain.readAt = -1e12;
          T.RUN.CLOUD_RUN.frame();
        }
        frames++;
        const where = `${sky.name} level ${level} camera ${ci}`;
        // No storm layer and no storm alive in any window (with Storms on: the sky this section holds).
        if (ST.STORM_COUNT[0] > 0 || Array.from(TB.STORM_ALIVE as Float64Array).some((a) => a > 0)) stormy++;
        const rn = N.RUN.CLOUD_RUN;
        const ro = O.RUN.CLOUD_RUN;
        // The base's layers; the tree's past them idle storm decks (named and left out).
        const bc = ro.count;
        if (rn.count > bc) {
          idle++;
          if (!idlePast(bc)) bad.push(`${where}: the tree's layers past the base's are no idle storm decks`);
        } else if (rn.count !== bc) bad.push(`${where}: ${rn.count} layers where the base has ${bc}`);
        // (A slot past both counts is read by nothing, and holds what an earlier sky of that build left there.)
        const keepD = (d: string): boolean => !pastLayers(nameOf(d), bc);
        // (The rain at the camera from a layer the base drew by the profile's density, its high flag at one, is gated by the cut's cloud
        // over the camera here, as every low layer's is: set aside, and counted, where the base draws one.)
        bad.push(...rainAsideOf(where, differing(runNumbers(N, on), runNumbers(O, on)).filter(keepD), highIn(ro, bc)).map((d) => `${where}: ${d}`));
        const t = takeStep3(writersOf(N, cam, streaks[0]), writersOf(O, cam, streaks[1]), on);
        if (!t.good) good = false;
        bad.push(...differing(t.u, t.ou).filter(keepD).map((d) => `${where}: ${d}`));
        bad.push(...differing(t.r, t.or).filter(keepD).map((d) => `${where}: ${d}`));
        for (let l = 0; l < bc; l++) {
          layers++;
          for (const ring of [0, 1]) {
            for (let k = 0; k < 12; k++) {
              const tx = (rnd() - 0.5) * 60;
              const tz = (rnd() - 0.5) * 60;
              const tN = new N.MP.TexelOut();
              const tO = new O.MP.TexelOut();
              N.MP.evalTexel(rn.stackF, rn.typesF, rn.planF, rn.mf, N.MP.CLOUD_MAP_TUNE, l, ring, tx, tz, tN);
              N.MP.texelLeastInto(rn.stackF, rn.planF, l, ring, tx, tz, tN);
              N.MP.cutTexelInto(tN, N.MP.CLOUD_MAP_TUNE);
              O.MP.evalTexel(ro.stackF, ro.typesF, ro.planF, ro.mf, O.MP.CLOUD_MAP_TUNE, l, ring, tx, tz, tO);
              O.MP.profileTexelInto(tO, O.MP.CLOUD_MAP_TUNE);
              bad.push(...differing(texelNumbers(tN), texelNumbers(tO)).map((d) => `${where} layer ${l} ring ${ring}: ${d}`));
              // The third slice as the map writes it (the cover the larger of its own and a storm's least, the wetness of its own and a storm's).
              if (!(Object.is(tN.stormLeast, 0) && Object.is(tN.stormWet, 0) && Object.is(Math.max(tN.wetPlace, tN.stormWet), tO.wetPlace))) bad.push(`${where} layer ${l} ring ${ring}: the third slice`);
              texels++;
            }
          }
        }
      }
    }
    for (const [i, T] of both.entries()) {
      Object.assign(T.RC.RECIPE_TUNE, keep[i]);
      T.RUN.CLOUD_RUN.detach();
    }
  }
  console.log(`info ${label}: the rain at the camera set aside at ${RAIN.aside} frames where the base draws an alto or cirro layer, really apart at ${RAIN.apart} of them (the cut's rain${RAIN.first.length ? `: ${RAIN.first.join(' | ')}` : ''}); ${frames} frames, ${layers} layer frames, ${texels} texels over ${skies.map((s) => s.name).join('; ')}; ${idle} frames with an idle storm deck past the base's layers`);
  ok(good, `${label}: what step 3 added and such a sky reads nowhere stands for what it stands for (each layer's storm rise nought, each type's storm mark)${WHY.length ? `: ${WHY.slice(0, 4).join('; ')}` : ''}`);
  if (on) ok(stormy === 0, `${label}: no storm layer and no storm alive in any window in these skies (${frames} frames)`);
  // (A sky whose every alto and cirro deck is off on both sides sets no rain aside; with Storms on such a run holds Tatooine's own decks
  // alone, its three levels at three cameras.)
  const rainWhole = skies.every((s) => (s.off ?? []).length > 0);
  ok(frames > (rainWhole ? 8 : 10) && texels > 500 && bad.length === 0 && (!rainWhole || RAIN.aside === 0), `${label}: every layer is ${BASE}'s to the bit: the run's frame, every uniform of the march and of the cut, every channel of the twin's texels in both rings and the third slice's cover and wetness, and ${rainWords()} (${frames} frames, ${texels} texels; differing: ${bad.slice(0, 4).join('; ') || 'none'})`);
}

/** The skies above that hold a world's own alto and cirro decks, those decks off on both builds. */
const lowOnly = (skies: Sky[]): Sky[] => skies.filter((s) => s.stack === null).map((s) => ({ ...s, name: `${s.name}, its alto and cirro decks off`, off: OFF_LOW }));

anchor('Storms off', false, [...SKIES, ...OFF_SKIES]);
anchor('Storms on, no cumulonimbus at any level the field spans and no storm alive', true, SKIES);
anchor('Storms off, every alto and cirro deck off on both sides', false, lowOnly([...SKIES, ...OFF_SKIES]));
anchor('Storms on, no storm alive, every alto and cirro deck off on both sides', true, lowOnly(SKIES));
ST.STORM_TUNE.on = 1;

/**
 * The check of step 3: the six worlds whose storms are a storm deck of their own (Naboo, Corellia, Talus, Rori, Endor, Kashyyyk), each
 * build's own start, following the shared schedule over two days, a moment every 30 minutes: with Storms off every moment, and with
 * Storms on every moment where none of the storm deck's storms stands near (no storm layer), the sky is the base's to the bit (the run's
 * frame, every uniform of the march and of the cut, every channel of the twin's texels of the base's layers in both rings with the third
 * slice's, and the rain at the camera), the storm deck idle past the base's three and its own numbers named and left out. The moments
 * with a storm near differ by design: they are counted by the level the schedule stands at.
 */
const STORM_DECK_WORLDS = ['naboo', 'corellia', 'talus', 'rori', 'endor', 'kashyyyk'];
function ownWorlds(on: boolean, low = false): void {
  RAIN.aside = 0;
  RAIN.apart = 0;
  RAIN.first.length = 0;
  const both = [N, O];
  ST.STORM_TUNE.on = on ? 1 : 0;
  const bad: string[] = [];
  let frames = 0;
  let compared = 0;
  let texels = 0;
  let good = true;
  const rows: string[] = [];
  const cam = [1200.5, 2, -3400.5];
  const streaks = [new Float64Array(CLOUD_LAYER_MAX * 2), new Float64Array(CLOUD_LAYER_MAX * 2)];
  for (const w of STORM_DECK_WORLDS) {
    for (const T of both) {
      T.SC.CLOUD_SCALE[0] = 1;
      setIn(T.RUN.CLOUD_IN, 1_796_500_000.5, cam);
      T.RUN.CLOUD_RUN.attach({ planetId: w, packId: w, weights: N.WS.climateFor(w, 5), groundY: GY, renderer: null });
    }
    // (Each world's Middle deck added first where the base's start holds it, by the console's own edit, so its own start is the base's
    // as laid; or, `low`, its Middle and High decks off on both builds, each by its own console's edit, so the rain at the camera is held
    // whole.)
    N.RUN.cloudsDebug({ layer: { add: 'middle', at: 1 } });
    if (low) for (const name of OFF_LOW) for (const T of both) T.RUN.cloudsDebug({ layer: { name, on: false } });
    const byLevel = new Map<string, { m: number; near: number }>();
    for (let j = 0; j < 96; j++) {
      for (const T of both) {
        setIn(T.RUN.CLOUD_IN, 1_796_500_000.5 + j * 1800, cam);
        T.RUN.CLOUD_RUN.rain.readAt = -1e12;
        T.RUN.CLOUD_RUN.frame();
      }
      frames++;
      const rn = N.RUN.CLOUD_RUN;
      const ro = O.RUN.CLOUD_RUN;
      const lv = rn.level;
      const band = lv < 1 ? 'under 1' : lv < 2 ? '1 to 2' : '2 and over';
      const e = byLevel.get(band) ?? { m: 0, near: 0 };
      e.m++;
      byLevel.set(band, e);
      if (ST.STORM_COUNT[0] > 0) {
        e.near++;
        continue;
      }
      compared++;
      const where = `${w} moment ${j} level ${lv.toFixed(2)}`;
      const bc = ro.count;
      if (!(rn.count === bc + 1 && idlePast(bc))) bad.push(`${where}: its storm deck is no idle slot past the base's ${bc} layers`);
      const keepD = (d: string): boolean => !pastLayers(nameOf(d), bc);
      // (The rain at the camera where the base draws a high layer, as above.)
      bad.push(...rainAsideOf(where, differing(runNumbers(N, on), runNumbers(O, on)).filter(keepD), highIn(ro, bc)).map((d) => `${where}: ${d}`));
      const t = takeStep3(writersOf(N, cam, streaks[0]), writersOf(O, cam, streaks[1]), on);
      if (!t.good) good = false;
      bad.push(...differing(t.u, t.ou).filter(keepD).map((d) => `${where}: ${d}`));
      bad.push(...differing(t.r, t.or).filter(keepD).map((d) => `${where}: ${d}`));
      for (let l = 0; l < bc; l++) {
        for (const ring of [0, 1]) {
          for (let k = 0; k < 4; k++) {
            const tx = (rnd() - 0.5) * 60;
            const tz = (rnd() - 0.5) * 60;
            const tN = new N.MP.TexelOut();
            const tO = new O.MP.TexelOut();
            N.MP.evalTexel(rn.stackF, rn.typesF, rn.planF, rn.mf, N.MP.CLOUD_MAP_TUNE, l, ring, tx, tz, tN);
            N.MP.texelLeastInto(rn.stackF, rn.planF, l, ring, tx, tz, tN);
            N.MP.cutTexelInto(tN, N.MP.CLOUD_MAP_TUNE);
            O.MP.evalTexel(ro.stackF, ro.typesF, ro.planF, ro.mf, O.MP.CLOUD_MAP_TUNE, l, ring, tx, tz, tO);
            O.MP.profileTexelInto(tO, O.MP.CLOUD_MAP_TUNE);
            bad.push(...differing(texelNumbers(tN), texelNumbers(tO)).map((d) => `${where} layer ${l} ring ${ring}: ${d}`));
            if (!(Object.is(tN.stormLeast, 0) && Object.is(tN.stormWet, 0) && Object.is(Math.max(tN.wetPlace, tN.stormWet), tO.wetPlace))) bad.push(`${where} layer ${l} ring ${ring}: the third slice`);
            texels++;
          }
        }
      }
    }
    rows.push(`${w} ${[...byLevel.entries()].sort().map(([k, e]) => `${k} ${e.m}${on ? ` (a storm near at ${e.near})` : ''}`).join(', ')}`);
    for (const T of both) T.RUN.CLOUD_RUN.detach();
  }
  const label = `${on ? 'Storms on, a storm deck\'s world with none of its storms near' : "Storms off, a storm deck's world"}${low ? ', its alto and cirro decks off on both sides' : ''}`;
  console.log(`info ${label}: ${frames} moments, ${compared} compared, ${texels} texels; the rain at the camera set aside at ${RAIN.aside} moments where the base draws an alto or cirro layer, really apart at ${RAIN.apart} of them (the cut's rain${RAIN.first.length ? `: ${RAIN.first.join(' | ')}` : ''}); ${rows.join('; ')}`);
  ok(good, `${label}: what step 3 added and such a sky reads nowhere stands for what it stands for${WHY.length ? `: ${WHY.slice(0, 4).join('; ')}` : ''}`);
  // (Step 3's part 5: a mature storm's anvil reaching toward the camera, and lingering after the storm rains out, keeps the storm deck a
  // storm layer at more moments than part 4's cores did, so fewer are compared: 159 of 576 at part 5's starts, from over 200.)
  ok(compared > (on ? 120 : 500) && bad.length === 0 && (!low || RAIN.aside === 0), `${label} (each build's own start, following the schedule over two days every 30 minutes): the sky is ${BASE}'s to the bit at every moment compared, the run's frame (the march's layer count among it), every uniform of the march and of the cut, every channel of the twin's texels of the base's layers in both rings with the third slice's, and ${rainWords()}, the storm deck idle past the base's layers (${compared} of ${frames} moments, ${texels} texels; differing: ${bad.slice(0, 4).join('; ') || 'none'})`);
}
ownWorlds(false);
ownWorlds(true);
// (The same moments with each world's Middle and High decks off on both builds, the rain at the camera held whole.)
ownWorlds(false, true);
ownWorlds(true, true);
ST.STORM_TUNE.on = 1;

console.log(`\n${checks} checks passed`);
