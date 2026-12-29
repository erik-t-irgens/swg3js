// Storm life and the anvil (pass 3's shape rebuild, step 3; the brief `A:\swg3js\port\pass3-design\shape-rebuild\storm-life.md`):
// every check runs the game's own code, and every comparison with the build before loads that build's modules out of git.
//   Part 1, the ceiling per world and the Storms switch:
//   1. each world's storm ceiling is its climate's (the brief's starts), and a world of his own takes its borrowed world's;
//   2. SWG's thunder: a table of the levels SWG's own weather rows thunder at (light, heavy, the big lightning storm), held to each
//      world's converted rows wherever this machine has them (`assets-private/<world>/sky.json`, read where present and skipped where
//      not, never copied); every thundering level bears storms at least the brief's share of the low deck's sky, no world without
//      thunder gained any, and every deck the build before laid is its own to the bit at every level (the storms are a deck of their
//      own, laying no cloud of its own since step 3's check: `cloudStormAnchor.test.ts` holds those worlds' skies with none near);
//   3. Storms off: the run's whole frame, every uniform of the march and of the cut, every channel of the twin's texels and the rain
//      are the build before's to the bit (its own modules out of git), but for the two lanes step 3 took, each named;
//   4. Storms on: every layer that holds no cumulonimbus, and every place whose cumulonimbus weight is nought, is the build before's to
//      the bit (lanes and columns), the ships' ceiling too; a storm layer's top and reach stand at the world's ceiling, its band walked
//      to its storms near (the check of step 3);
//   5. pure cumulonimbus stands from its base to the ceiling on every world, at scales 1 and 0.5, through the card's own wiring (the
//      rain's gate takes the same rule, pinned); a storm deck is a storm layer only while a storm of its own is near, its band raised by
//      how near the nearest of that storm's cloud comes, whole within the reach (the check of step 3); the switch is numbers only.
//
// Run: node tools/swg/tests/cloudStorms.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { extractOldSrc, REPO } from './airTrees.ts';
import { leanAligned, leanStartsHeld } from './leanLanes.ts';
import { rainsOn } from './worldRains.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');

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
  CL: await load(base, 'sky/clouds/cloudClimate.ts'),
  CE: await load(base, 'sky/clouds/cloudCeiling.ts'),
  LY: await load(base, 'sky/clouds/cloudLayers.ts'),
  MP: await load(base, 'sky/clouds/cloudMap.ts'),
  MA: await load(base, 'sky/clouds/cloudMarch.ts'),
  RC: await load(base, 'sky/clouds/cloudRecipe.ts'),
  RG: await load(base, 'sky/clouds/cloudRecipeGpu.ts'),
  TU: await load(base, 'sky/clouds/cloudTune.ts'),
  SH: await load(base, 'sky/clouds/cloudShape.ts'),
  RUN: await load(base, 'sky/clouds/cloudRun.ts'),
  RH: await load(base, 'world/rainHere.ts'),
  WS: await load(base, 'world/weatherSchedule.ts'),
});
const N = await tree(NEW);
const O = await tree(OLD);
// (The look's starts the droplets' light moved, held at the base's for the whole suite, which reads them only to compare: `leanLanes.ts`.)
leanStartsHeld(N.SH.CLOUD_LOOK, O.SH.CLOUD_LOOK);
const ST = await load(NEW, 'sky/clouds/cloudStorm.ts');
const { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_LEVELS, CLOUD_TYPES } = N.LY;
const V = CLOUD_LAYER_VEC4 * 4;
const CB = CLOUD_TYPES.indexOf('cumulonimbus');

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
/** A tree's run's frame as numbers (everything the card, the march's writers and the weather read of it). */
function runNumbers(T: Any): [string, number][] {
  const r = T.RUN.CLOUD_RUN;
  const feed = T.TU.CLOUD_FEED;
  const rain = T.RH.RAIN_HERE;
  const out: [string, number][] = [];
  numbersOf({ stack: r.stackF, types: r.typesF, bands: r.bandsF, frame: r.frameF, plan: r.planF, tune: r.tuneF, drift: r.fullDrift, bandTop: r.sf.bandTop, covers: r.coversF, count: r.count, nBands: r.bands, level: r.level }, 'run', out);
  const mf = r.mf;
  numbersOf({ lifeI: mf.lifeI, lifeF: mf.lifeF, groupI: mf.groupI, groupF: mf.groupF, level: mf.level, aloftX: mf.aloftX, aloftZ: mf.aloftZ, groundY: mf.groundY, baseScale: mf.baseScale, rowsWet: mf.rowsWet, regionCount: mf.regionCount }, 'mf', out);
  numbersOf({ baseScale: feed.baseScale, seconds: feed.seconds, count: feed.count, under: T.LY.BAND_UNDER[0] }, 'feed', out);
  numbersOf({ rate: rain.rate, shower: rain.shower, steady: rain.steady, drizzle: rain.drizzle, coming: rain.coming }, 'rain', out);
  return out;
}
// (Part 3's `stormLeast`, a storm layer's least allowance, and part 4's `stormWet`, its wetness, are new: nought outside a storm layer,
// written by `texelLeastInto` after.)
const texelNumbers = (t: Any): [string, number][] => Object.keys(t).filter((k) => typeof t[k] === 'number' && k !== 'stormLeast' && k !== 'stormWet').map((k) => [k, t[k]] as [string, number]);
const setIn = (I: Any, tau: number, cam: number[]): void => {
  I.tau = tau;
  I.dayTime = 0.55;
  I.camX = cam[0];
  I.camY = cam[1];
  I.camZ = cam[2];
  I.wFollow = 1;
};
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
 * The two lanes step 3 took, both unwritten (0.5) and unread before: each layer's storm rise (`u.off2[i].y`) and each type's storm
 * mark (the last lane of its curve vector, `r.rc[t].w` and its place in the one array). Checked to stand for what they stand for
 * (`want(layer)` the rise), then put back to the base's so the rest is compared to the bit. Answers whether they did.
 */
function takeNewLanes(u: [string, number][], r: [string, number][], want: (layer: number) => number): boolean {
  let good = true;
  for (let k = 0; k < u.length; k++) {
    const m = /^u\.off2\[(\d+)\]\.y$/.exec(u[k][0]);
    if (!m) continue;
    if (!Object.is(u[k][1], want(Number(m[1])))) good = false;
    u[k] = [u[k][0], 0.5];
  }
  for (let k = 0; k < r.length; k++) {
    const m = /^r\.(?:rc\[(\d+)\]|rq\[(\d+)\])\.w$/.exec(r[k][0]);
    if (!m) continue;
    const ti = m[1] !== undefined ? Number(m[1]) : Number(m[2]) - N.RG.RQ_AT.types;
    if (!(ti >= 0 && ti < CLOUD_TYPES.length)) continue;
    // (Part 3: with Storms on cumulonimbus's curve vector is its stand-in's, towering's, its mark nought.)
    if (r[k][1] !== (ti === CB && ST.STORM_TUNE.on < 0.5 ? 1 : 0)) good = false;
    r[k] = [r[k][0], 0.5];
  }
  return good;
}

/** Part 3: the cut's storm block (`RQ_AT.cb` on, and its named view `cb`) taken out of a tree's list, new since the build before. */
const dropStormBlock = (r: [string, number][]): [string, number][] => r.filter(([nm]) => !/^r\.cb\[/.test(nm) && !(Number(/^r\.rq\[(\d+)\]/.exec(nm)?.[1] ?? -1) >= N.RG.RQ_AT.cb));
const deck = (types: string[], cover: number, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ name: types.join('+'), types, cover: [cover, cover, cover, cover, cover], ...extra });
/**
 * The stacks: a low deck of cumulus, towering and cumulonimbus whose storms grow with the level, a middle and a high layer; a three-type
 * rain deck with no cumulonimbus and a storm deck beside it (cumulonimbus alone, cover only at the stormy levels); a high layer alone.
 */
const STACKS: Record<string, unknown>[][] = [
  [deck(['cumulus', 'towering', 'cumulonimbus'], 0.45, { base: 900, thickness: 9100, shares: [[1, 1, 0.7, 0.5, 0.4], 0.6, [0, 0, 0.2, 0.4, 0.6]] }), deck(['altocumulus'], 0.3, { base: 3800, drift: 1.6, turn: 12 }), deck(['cirrus'], 0.25, { base: 8500, drift: 2.3, turn: 25 })],
  [deck(['stratocumulus', 'cumulus', 'nimbostratus'], 0.6, { base: 800, thickness: 3000, shares: [0.5, 0.3, 0.2] }), deck(['cirrostratus'], 0.4, { base: 8000 }), { name: 'Storm deck', types: ['cumulonimbus'], shares: [[0, 0, 0.05, 0.1, 0.2]], cover: [0, 0, 0.03, 0.08, 0.19], base: 800, thickness: 9200 }],
];
const cams: number[][] = [
  [1200.5, 650.25, -3400.5],
  [-9000.25, 3100.5, 7000.75],
  [7777.125, 9400.5, 12.5],
];
const GY = 12.5;

// ---------------------------------------------------------------------------------------------- 1. the ceiling per world
{
  const want: Record<string, number> = { yavin4: 14000, kashyyyk: 13000, rori: 13000, dantooine: 12000, tatooine: 12000, mustafar: 12000, naboo: 11000, corellia: 11000, talus: 11000, lok: 11000, endor: 11000, dathomir: 11000, taanab: 11000, hoth: 8000 };
  const worlds = N.CL.climateWorlds() as string[];
  const bad = worlds.filter((w) => N.CL.CLOUD_CLIMATES[w].ceiling !== want[w] || N.CL.cloudStartFor(w).ceiling !== want[w]);
  ok(bad.length === 0 && worlds.length === Object.keys(want).length, `every world's storm ceiling is its climate's start (Yavin 4 14 km; Kashyyyk and Rori 13; Dantooine, Tatooine and Mustafar 12; the temperate worlds 11; Hoth 8): ${bad.join(', ') || 'all'}`);
  ok(N.CL.cloudStartFor('nowhere').ceiling === 11000 && N.CL.cloudStartFor('granyon', 'granyon', 'lok').ceiling === 11000 && N.CL.cloudStartFor('rainier', 'rainier', 'yavin4').ceiling === 14000, "a world with no climate of its own takes the default's 11 km, and a world of his own its borrowed world's (Rainier on Yavin 4's sky, 14 km)");
  // The run keeps it at an arrival, and the dial moves this world's (held to 6 to 20 km).
  N.RUN.CLOUD_IN.tau = 1_796_000_000.5;
  N.RUN.CLOUD_RUN.attach({ planetId: 'yavin4', packId: 'yavin4', weights: N.WS.climateFor('yavin4', 5), groundY: GY, renderer: null });
  const at = ST.STORM_WORLD[0];
  const w1 = N.RUN.cloudsDebug({ tune: { storms: { ceiling: 30 } } }) as Any;
  const held = ST.STORM_WORLD[0];
  N.RUN.cloudsDebug({ tune: { storms: { ceiling: 14 } } });
  ok(at === 14000 && N.RUN.CLOUD_RUN.worldCeiling === 14000 && held === 20000 && (w1.said ?? []).some((s: string) => /held to 20 km/.test(s)) && ST.STORM_WORLD[0] === 14000 && ST.STORM_WORLD[1] === 14000, "an arrival sets the world's ceiling (Yavin 4's 14 km), and `clouds({ tune: { storms: { ceiling } } })` moves it in km, held to 6 to 20 in words");
  N.RUN.CLOUD_RUN.detach();
}

// ---------------------------------------------------------------------------------------------- 2. SWG's thunder
/**
 * Where SWG's own weather rows thunder, by world and level (a test-side table, the brief's: light thunder `wtr_thunderstorm_lgt_os`,
 * heavy `wtr_thunderstorm_hvy_os`, the big lightning storm's loop `wtr_lightning_storm_lrg_lp`), and the share of the low deck's sky
 * each asks: 0.05, 0.1, 0.2.
 */
const THUNDER: Record<string, Record<number, 'light' | 'heavy' | 'storm'>> = {
  naboo: { 2: 'light', 3: 'heavy', 4: 'storm' },
  corellia: { 2: 'light', 3: 'heavy', 4: 'heavy' },
  talus: { 2: 'light', 3: 'heavy', 4: 'storm' },
  rori: { 2: 'light', 3: 'heavy', 4: 'heavy' },
  dantooine: { 2: 'light', 3: 'heavy', 4: 'storm' },
  yavin4: { 2: 'light', 3: 'heavy', 4: 'heavy' },
  endor: { 2: 'light', 3: 'heavy', 4: 'heavy' },
  kashyyyk: { 2: 'light', 3: 'heavy', 4: 'heavy' },
  dathomir: { 1: 'light', 2: 'heavy', 3: 'heavy', 4: 'storm' },
  mustafar: { 0: 'heavy', 1: 'heavy', 2: 'heavy' },
  tatooine: {},
  lok: {},
  taanab: {},
  hoth: {},
};
const ASK = { light: 0.05, heavy: 0.1, storm: 0.2 } as const;
{
  // Held to the converted rows where this machine has them (never copied: read, compared, let go).
  let read = 0;
  const off: string[] = [];
  for (const [w, lv] of Object.entries(THUNDER)) {
    const f = join(REPO, 'assets-private', w, 'sky.json');
    if (!existsSync(f)) continue;
    const sky = JSON.parse(readFileSync(f, 'utf8')) as { blocks?: { weatherIndex?: number; sounds?: unknown }[] };
    const got: Record<number, string> = {};
    for (const b of sky.blocks ?? []) {
      const s = JSON.stringify(b.sounds ?? '');
      const k = Number(b.weatherIndex);
      const kind = /lightning_storm_lrg/.test(s) ? 'storm' : /thunderstorm_hvy/.test(s) ? 'heavy' : /thunderstorm_lgt/.test(s) ? 'light' : null;
      if (kind && (!got[k] || (kind === 'storm' || (kind === 'heavy' && got[k] === 'light')))) got[k] = kind;
    }
    read++;
    if (JSON.stringify(got) !== JSON.stringify(Object.fromEntries(Object.entries(lv).map(([k, v]) => [k, v])))) off.push(`${w}: rows ${JSON.stringify(got)}, table ${JSON.stringify(lv)}`);
  }
  if (read > 0) ok(off.length === 0, `the thunder table is each world's converted weather rows (${read} of ${Object.keys(THUNDER).length} worlds read here; ${off.join('; ') || 'every level agrees'})`);
  else console.log('skip the converted rows are not on this machine (assets-private/<world>/sky.json): the table stands as the brief gives it');
  // Every thundering level lays cumulonimbus at least the thunder's share of the low deck's sky; no world without thunder gained any.
  const shareOf = (L: Any, k: number): number => {
    const sh = N.LY.sharesAtLevel(L, k, []);
    const total = sh.reduce((a: number, b: number) => a + Math.max(0, b), 0);
    const i = L.types.indexOf('cumulonimbus');
    // A layer of cumulonimbus alone is cumulonimbus wherever it lays cloud (its share by level is its storms' potential, no mix).
    if (i >= 0 && L.types.length === 1) return 1;
    if (i < 0 || !(total > 0)) return 0;
    return Math.max(0, sh[i]) / total;
  };
  const short: string[] = [];
  const gained: string[] = [];
  for (const [w, lv] of Object.entries(THUNDER)) {
    const layers = N.CL.cloudStartFor(w, w).layers as Any[];
    const low = layers[0];
    for (let k = 0; k < CLOUD_LEVELS; k++) {
      // The share of the low deck's sky its storms are born at, the level's potential: the low deck's own cumulonimbus share of its mix
      // (its storms', laid as its stand-in between them), and a storm deck's own share by level (the check of step 3: a storm deck lays
      // no cloud of its own, its storms alone draw it, so its share is its storms' and no cover).
      let cbShare = 0;
      for (const L of layers) {
        if (!L.types.includes('cumulonimbus')) continue;
        if (L.types.length === 1 && L.cover.every((c: number) => !(c > 0))) cbShare += L.levelShares ? L.levelShares[0][k] : 1;
        else if (L === low) cbShare += shareOf(L, k);
      }
      const want = lv[k] ? ASK[lv[k]] : 0;
      if (lv[k] && cbShare < want - 1e-12) short.push(`${w} level ${k}: ${cbShare.toFixed(4)} < ${want.toFixed(4)}`);
    }
    const before = O.CL.cloudStartFor(w, w).layers as Any[];
    const heldCb = before.some((L) => L.types.includes('cumulonimbus'));
    if (!Object.keys(lv).length && layers.some((L) => L.types.includes('cumulonimbus') && L.cover.some((c: number) => c > 0))) gained.push(w);
    if (!Object.keys(lv).length && heldCb) gained.push(`${w} (held it before)`);
  }
  ok(short.length === 0, `every level SWG thunders at bears storms at least 0.05 (light), 0.1 (heavy) or 0.2 (the lightning storm) of the low deck's sky, its cumulonimbus share and its storm deck's (${short.join('; ') || 'all'})`);
  ok(gained.length === 0, `no world SWG never thunders on (Tatooine, Lok, Taanab, Hoth) lays any (${gained.join(', ') || 'none'})`);
  // Every deck the build before laid is its own to the bit at every level (its rows, covers and plain shares: the storms are a deck of
  // their own), the storm deck lays nothing at a level that does not thunder, and only the worlds whose low deck held no cumulonimbus
  // have one.
  // (Three worlds' low decks hold flat rolls the build before's do not, their rows pinned in `cloudStacks.test.ts`: of those three decks
  // the types and their shares differ, and Taanab's base, and every other field is the build before's.)
  const ROLLS: Record<string, string> = { naboo: 'levelShares,shares,types', dantooine: 'levelShares,shares,types', taanab: 'base,levelShares,shares,types' };
  const fieldsApart = (a: Any, b: Any): string => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).sort().join();
  const rolled: string[] = [];
  const moved: string[] = [];
  const stormDecks: string[] = [];
  for (const w of [...(N.CL.climateWorlds() as string[]), 'nowhere']) {
    // (As the run asks for it, told whether the world's own weather rains.)
    const now = N.CL.cloudStartFor(w, w, undefined, rainsOn(w).includes(true)).layers as Any[];
    const was = O.CL.cloudStartFor(w, w).layers as Any[];
    // (No world starts with its Middle deck; every other deck is the build before's in its order.)
    const kept = was.filter((L) => L.name !== N.CL.DECK_NAMES.middle);
    if (now.some((L) => L.name === N.CL.DECK_NAMES.middle)) moved.push(`${w} Middle deck (still in the start)`);
    for (let i = 0; i < kept.length; i++) {
      if (i === 0 && ROLLS[w] && fieldsApart(now[i], kept[i]) === ROLLS[w]) rolled.push(w);
      else if (JSON.stringify(now[i]) !== JSON.stringify(kept[i])) moved.push(`${w} ${kept[i].name}`);
    }
    const extra = now.slice(kept.length);
    for (const L of extra) {
      const lv = THUNDER[w] ?? {};
      const laid = L.cover.some((c: number) => c > 0);
      const fair = (L.levelShares?.[0] ?? []).some((s: number, k: number) => s > 0 && !lv[k]);
      stormDecks.push(`${w}${laid ? ' (lays cloud of its own!)' : ''}${fair ? ' (bears storms at a fair level!)' : ''}`);
      if (!(L.name === N.CL.STORM_DECK_NAME && L.types.join() === 'cumulonimbus' && L.base === now[0].base && L.diurnal === 0)) moved.push(`${w}: an extra layer that is no storm deck`);
    }
  }
  ok(moved.length === 0, `every deck the build before laid but the Middle deck, out of every start, and the three low decks given rolls, is its own to the bit at every level, every world (${moved.join(', ') || 'none moved'})`);
  ok(rolled.sort().join() === 'dantooine,naboo,taanab', `and of those three low decks only the types and their shares have moved, and Taanab's base, every other field the build before's (${rolled.join(', ')})`);
  // (Taanab, where SWG never thunders, has one that bears no storm by itself: its rains' big storms stand in it.)
  ok(stormDecks.join() === 'naboo,corellia,talus,endor,rori,kashyyyk,taanab', `a storm deck of cumulonimbus alone at the low deck's base, laying no cloud of its own and bearing storms only at the levels SWG thunders at, on the worlds whose low deck held none: ${stormDecks.join(', ')}`);
  // (The start's third.)
  const nab = N.CL.cloudStartFor('naboo', 'naboo').layers[2];
  ok(JSON.stringify(nab.levelShares) === JSON.stringify([[0, 0, 0.05, 0.1, 0.2]]) && nab.cover.every((c: number) => c === 0), "Naboo's storm deck: its share by level the thunder's (its storms' potential), its cover nought at every level (the check of step 3: its storms alone draw it)");
  // The ships' ceiling follows the low deck's fair top, never the storm deck's tower (raised over it or not).
  const tops = (T: Any, w: string): number => T.CE.fairDeckTopOf(T.CL.cloudStartFor(w, w).layers);
  // (Taanab's stands 200 m over the build before's, as its base does.)
  const shipBad = (N.CL.climateWorlds() as string[]).filter((w) => !Object.is(tops(N, w), tops(O, w) + (w === 'taanab' ? 200 : 0)));
  const raised = N.CL.cloudStartFor('naboo', 'naboo').layers.map((L: Any, i: number) => (i === 0 ? { ...L, base: L.base + 500 } : L));
  ok(shipBad.length === 0 && N.CE.fairDeckTopOf(raised) === tops(N, 'naboo') + 500, `the ships' ceiling (the low deck's fair top) is the build before's on every world, Taanab's 200 m up with its base, and follows the low deck raised over its storm deck (${shipBad.join(', ') || 'all'})`);
  // The thunder's levels and shares are written in the climate with their reason.
  const climate = src('src/sky/clouds/cloudClimate.ts');
  ok((climate.match(/SWG's rows thunder here/g) ?? []).length >= 10, "each thundering world's row in the climate carries its reason, \"SWG's rows thunder here\"");
}

// ---------------------------------------------------------------------------------------------- 3. Storms off: the build before to the bit
{
  const both = [N, O];
  for (const T of both) {
    T.SC.CLOUD_SCALE[0] = 1;
    setIn(T.RUN.CLOUD_IN, 1_795_988_000.5, cams[0]);
    T.RUN.CLOUD_RUN.attach({ planetId: 'naboo', packId: 'naboo', weights: N.WS.climateFor('naboo', 5), groundY: GY, renderer: null });
  }
  ST.STORM_TUNE.on = 0;
  let frames = 0;
  const runBad: string[] = [];
  const marchBad: string[] = [];
  const cutBad: string[] = [];
  const texBad: string[] = [];
  let lanes = true;
  let texels = 0;
  let rains = 0;
  const streaks = [new Float64Array(CLOUD_LAYER_MAX * 2), new Float64Array(CLOUD_LAYER_MAX * 2)];
  let seed = 0x5707;
  const rnd = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (const [si, stack] of STACKS.entries()) {
    for (const T of both) T.RUN.CLOUD_RUN.setLayers(stack.map((l) => T.LY.cleanLayer(l as never, null)));
    for (const level of [0.5, 2.5, 3.8]) {
      for (const T of both) T.RUN.CLOUD_RUN.holdLevel(level);
      for (const [ci, cam] of cams.entries()) {
        for (const T of both) {
          setIn(T.RUN.CLOUD_IN, 1_795_988_000.5 + 1000 * (frames + 1) + ci * 0.37, cam);
          T.RUN.CLOUD_RUN.rain.readAt = -1e12;
          T.RUN.CLOUD_RUN.frame();
        }
        frames++;
        const where = `stack ${si} level ${level} camera ${ci}`;
        runBad.push(...differing(runNumbers(N), runNumbers(O)).map((d) => `${where}: ${d}`));
        if (N.RH.RAIN_HERE.reads > 0) rains++;
        const n = writersOf(N, cam, streaks[0]);
        const o = writersOf(O, cam, streaks[1]);
        if (!takeNewLanes(n.u, n.r, () => 0)) lanes = false;
        // Part 3: the storm block appended to the cut's one array (cumulonimbus's own numbers, read only in a storm's core) is new.
        n.r = dropStormBlock(n.r);
        marchBad.push(...differing(n.u, o.u).map((d) => `${where}: ${d}`));
        cutBad.push(...differing(n.r, o.r).map((d) => `${where}: ${d}`));
        const r = N.RUN.CLOUD_RUN;
        for (let layer = 0; layer < r.count; layer++) {
          for (const ring of [0, 1]) {
            for (let k = 0; k < 16; k++) {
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
  ok(runBad.length === 0, `Storms off: the run's whole frame is ${BASE}'s to the bit (the stack, the bands and their tops, the plan, the map's tune, the drifts, the rain at the camera: ${frames} frames over two stacks holding cumulonimbus, a storm deck among them, three levels and three cameras; differing: ${runBad.slice(0, 4).join('; ') || 'none'})`);
  ok(lanes, "Storms off: the two lanes step 3 took (each layer's storm rise, nought; each type's storm mark, 1 for cumulonimbus) stand for what they stand for");
  ok(marchBad.length === 0, `Storms off: every other uniform of the march is ${BASE}'s to the bit (the reaches and the bands' tops among them; differing: ${marchBad.slice(0, 4).join('; ') || 'none'})`);
  ok(cutBad.length === 0, `Storms off: every other uniform of the cut is ${BASE}'s to the bit (differing: ${cutBad.slice(0, 4).join('; ') || 'none'})`);
  ok(texels > 500 && texBad.length === 0, `Storms off: every channel of the twin's texels is ${BASE}'s to the bit, both rings (${texels} texels; differing: ${texBad.slice(0, 4).join('; ') || 'none'})`);
  ST.STORM_TUNE.on = 1;
  for (const T of both) T.RUN.CLOUD_RUN.detach();
}

// ---------------------------------------------------------------------------------------------- 4. Storms on: what holds no storm is the build before's
{
  const both = [N, O];
  for (const T of both) {
    T.SC.CLOUD_SCALE[0] = 1;
    setIn(T.RUN.CLOUD_IN, 1_795_990_000.5, cams[0]);
    T.RUN.CLOUD_RUN.attach({ planetId: 'naboo', packId: 'naboo', weights: N.WS.climateFor('naboo', 5), groundY: GY, renderer: null });
  }
  ST.STORM_TUNE.on = 1;
  const ceilY = GY + 11000;
  const bad: string[] = [];
  let stormLayers = 0;
  let plainLayers = 0;
  let topsOk = true;
  let bandsRaised = 0;
  let lanes = true;
  const streaks = [new Float64Array(CLOUD_LAYER_MAX * 2), new Float64Array(CLOUD_LAYER_MAX * 2)];
  for (const [si, stack] of STACKS.entries()) {
    for (const T of both) T.RUN.CLOUD_RUN.setLayers(stack.map((l) => T.LY.cleanLayer(l as never, null)));
    for (const level of [0.5, 2.5, 3.8]) {
      for (const T of both) {
        T.RUN.CLOUD_RUN.holdLevel(level);
        T.RUN.CLOUD_RUN.holdNow();
      }
      for (const [ci, cam] of cams.entries()) {
        for (const T of both) {
          setIn(T.RUN.CLOUD_IN, 1_795_990_000.5 + 997 * ci, cam);
          T.RUN.CLOUD_RUN.frame();
        }
        const rn = N.RUN.CLOUD_RUN;
        const ro = O.RUN.CLOUD_RUN;
        const n = writersOf(N, cam, streaks[0]);
        const o = writersOf(O, cam, streaks[1]);
        if (!takeNewLanes(n.u, n.r, (i) => ST.STORM_LAYERS[i * ST.STORM_LAYER_FLOATS + 2])) lanes = false;
        const nu = new Map(n.u);
        const ou = new Map(o.u);
        for (let i = 0; i < rn.count; i++) {
          const storm = ST.STORM_LAYERS[i * ST.STORM_LAYER_FLOATS] > 0.5;
          const where = `stack ${si} level ${level} camera ${ci} layer ${i}`;
          // The layer's own slot of the stack, its band's top and its reach, and its noise frames, by name.
          const mine = (k: string): boolean => new RegExp(`^u\\.(off|off2|streak|poff|rch)\\[${i}\\]`).test(k);
          // Its stack slot: the build before's but a storm layer's top, which is its storm's (the deck's own its less its rise, exactly).
          const slot = Array.from({ length: V }, (_, k) => [rn.stackF[i * V + k], ro.stackF[i * V + k]]);
          // (Part 3: and a storm layer's s6.w, its storm mark, minus one; and an alto layer's s6.w, the profile's flag, one in the build
          // before, nought as packed here. A layer of high ice alone, flagged there too, is one here as well: the mark of the sheet that
          // draws it, whose reach in the march is nought with no height of its own.)
          const ice = rn.stackF[i * V + 27] > 0.5;
          if (ice !== rn.layers[i].types.every((t: string) => /^cirr/.test(t))) bad.push(`${where}: the sheet's mark`);
          if (slot.some(([a, b], k) => !Object.is(a, b) && !(storm && k === 1) && !(storm && k === 27 && a === -1 && b === 0) && !(k === 27 && a === 0 && b === 1 && !ice))) bad.push(`${where}: its stack slot`);
          if (ice) for (const [k, v] of [['x', 0], ['z', 1e9], ['w', -1e9]] as const) ou.set(`u.rch[${i}].${k}`, v);
          if (storm) {
            stormLayers++;
            const top = ST.STORM_LAYERS[i * ST.STORM_LAYER_FLOATS + 3];
            const rise = ST.STORM_LAYERS[i * ST.STORM_LAYER_FLOATS + 2];
            const deckTop = ro.stackF[i * V + 1];
            // (The check of step 3: its band walked to its storms near, `STORM_BAND`: from its own band top toward each one's top, never
            // past its storm's top; its reach vector's top its band's, or its own top where that stands higher.)
            const band = ST.STORM_BAND[i];
            // (Step 3's part 5: the ceiling plus the strongest overshoot's dome, the overshoot times one plus "Storms differ".)
            const over = N.SC.CLOUD_SCALE[0] * ST.STORM_ANVIL[0] * (1 + ST.STORM_TUNE.differ);
            if (!(Object.is(top, Math.fround(Math.max(ceilY + over, deckTop))) && Object.is(rn.stackF[i * V + 1], top) && Object.is(Math.fround(top - rise), deckTop) && Object.is(top - rise, deckTop) && Object.is(rn.sf.bandTop[i], band) && band >= ro.sf.bandTop[i] && band <= top + 0.01 && Object.is(N.MA.CLOUD_U.rch[i].w, Math.max(deckTop, band)) && N.MA.CLOUD_U.rch[i].x === N.TU.CLOUD_TUNE.stormReach)) topsOk = false;
            if (band > ro.sf.bandTop[i] + 1) bandsRaised++;
            continue;
          }
          plainLayers++;
          if (!Object.is(rn.sf.bandTop[i], ro.sf.bandTop[i])) bad.push(`${where}: its band top ${rn.sf.bandTop[i]} / ${ro.sf.bandTop[i]}`);
          for (const [k, v] of nu) if (mine(k) && !Object.is(v, ou.get(k))) bad.push(`${where}: ${k} ${v} / ${ou.get(k)}`);
        }
      }
    }
  }
  ok(stormLayers > 0 && plainLayers > 0 && bad.length === 0, `Storms on: every layer that is no storm layer (no cumulonimbus at a level the field spans and no storm alive in its window, or not drawn) hands the march, the cut and the bands the build before's numbers to the bit, and every layer's stack slot is its own (${plainLayers} plain layer frames, ${stormLayers} storm layer frames; differing: ${bad.slice(0, 4).join('; ') || 'none'})`);
  ok(topsOk && bandsRaised > 0, `Storms on: a storm layer's top is the world's ceiling and the strongest overshoot's dome over it (the higher of it and the layer's own), held in its stack slot's top (the deck's own top its less its rise, to the bit in 32-bit floats and in doubles), its band walked from its own band top toward its storms near and never past that top (the check of step 3: ${bandsRaised} storm layer frames raised), its reach the storm reach, its reach vector's top its band's or its own`);
  ok(lanes, "Storms on: each layer's storm rise lane is its rise (the ceiling less the layer's top in a storm layer, nought in every other)");
  // The columns: through the card's own wiring, every place whose cumulonimbus weight is nought is the build before's to the bit, in a
  // storm layer too; a cumulonimbus weight's rises by its share of the way to the ceiling.
  let same = 0;
  let diff = 0;
  let wrong = 0;
  const lanesU = N.RG.RECIPE_U;
  const rims = (h: number, heaps: () => number, plain: number): number => (h > 0 ? heaps() : plain);
  const pairAt = (i: number): readonly [number, number] => [lanesU.rcut[i].x, lanesU.rcut[i].y];
  const pairAtO = (i: number): readonly [number, number] => [O.RG.RECIPE_U.rcut[i].x, O.RG.RECIPE_U.rcut[i].y];
  // The build before's slot holds the deck's own top; the storm layer's its storm's, the deck's its less the rise (stormTopKept).
  const s0O = new THREE.Vector4(GY + 900, Math.fround(GY + 10000), 1, 0.5);
  ST.stormTopKept(s0O.y, ceilY);
  const s0 = new THREE.Vector4(s0O.x, ST.TOP_IO[0], 1, 0.5);
  const rise = ST.TOP_IO[1];
  for (let k = 0; k < 400; k++) {
    const g3 = new THREE.Vector4((k % 20) / 19, ((k * 7) % 13) / 12, ((k * 3) % 11) / 10, ((k * 5) % 17) / 16);
    const cbW = k % 4 === 0 ? 0 : ((k * 13) % 29) / 28;
    const cur = new THREE.Vector4(0.2, 1, 0.5, cbW);
    const curO = new THREE.Vector4(0.2, 1, 0.5, 0.5);
    const reach = 0.2 + ((k * 11) % 9) / 10;
    const hb = s0.x + ((k * 17) % 23) * 10;
    const p = N.RC.newRecipePlace();
    const q = O.RC.newRecipePlace();
    N.RC.recipePlaceWiredOf(N.SH.SHAPE_NUM, (_n: string, v: number) => v, s0, g3, cur, hb, reach, 1, 1.6, rise, lanesU, rims, Math.floor, pairAt, p);
    O.RC.recipePlaceWiredOf(O.SH.SHAPE_NUM, (_n: string, v: number) => v, s0O, g3, curO, hb, reach, 1, 1.6, O.RG.RECIPE_U, rims, Math.floor, pairAtO, q);
    // (The place's fields the build before had: part 3's `cells` and `least` are written only where a storm is handed.)
    const eq = Object.keys(q).every((kk) => Object.is(p[kk], q[kk]));
    if (cbW === 0) {
      if (eq) same++;
      else wrong++;
    } else {
      diff++;
      const want = Math.max(q.height + cbW * rise, 1);
      if (!(Object.is(p.height, want) && Object.is(p.base, q.base) && Object.is(p.W, q.W))) wrong++;
    }
  }
  ok(same > 0 && diff > 0 && wrong === 0, `through the card's own wiring (\`recipePlaceWiredOf\`), a place whose cumulonimbus weight is nought is the build before's to the bit, its anvil gate included, and a weight's column is its own plus its weight times the rise to the ceiling (${same} places of nought, ${diff} with a weight)`);
  // The ships' ceiling: the build before's.
  ok(Object.is(N.CE.fairDeckTopOf(N.RUN.CLOUD_RUN.layers), O.CE.fairDeckTopOf(O.RUN.CLOUD_RUN.layers)), "Storms on: the ships' ceiling is the build before's to the bit");
  for (const T of both) T.RUN.CLOUD_RUN.detach();
}

// ---------------------------------------------------------------------------------------------- 5. pure cumulonimbus to the ceiling, every world
{
  const r = N.RUN.CLOUD_RUN;
  const rows: string[] = [];
  let worst = 0;
  let worstRain = 0;
  let worlds = 0;
  for (const w of N.CL.climateWorlds() as string[]) {
    for (const s of [1, 0.5]) {
      N.RUN.CLOUD_IN.tau = 1_796_000_000.5;
      r.attach({ planetId: w, packId: w, weights: N.WS.climateFor(w, 5), groundY: GY, renderer: null });
      r.setScale(s);
      // A stack whose low deck is cumulonimbus alone (pure), at the world's own low deck's base, laid at every level.
      const low = r.layers[0];
      r.setLayers([N.LY.cleanLayer({ name: 'pure', types: ['cumulonimbus'], cover: [0.5, 0.5, 0.5, 0.5, 0.5], base: low.base, thickness: 9000 } as never, null)]);
      r.holdLevel(2);
      r.holdNow();
      setIn(N.RUN.CLOUD_IN, 1_796_000_100.5, [100.5, 2000, -300.25]);
      r.frame();
      const ceil = GY + s * N.CL.CLOUD_CLIMATES[w].ceiling;
      const flag = ST.STORM_LAYERS[0];
      const rise = ST.STORM_LAYERS[2];
      const s0 = new THREE.Vector4(r.stackF[0], r.stackF[1], r.stackF[2], r.stackF[3]);
      const g3 = new THREE.Vector4(0.5, 0.5, 0.2, 0);
      const cur = new THREE.Vector4(0.75, 1, 1, 1);
      const p = N.RC.newRecipePlace();
      // Part 3: a cumulonimbus weight reaches the ceiling through a storm's core alone (its stand-in, towering, where none stands): the
      // card's wiring handed a mature core (k one, its top at the ceiling) stands pure cumulonimbus from its base to the ceiling.
      // (Step 3's part 5: the layer's storm top is the ceiling and the strongest overshoot's dome over it, so a mature core out of its
      // dome stands that far under it: the slice's kd there.)
      const core = { k: 1, kd: s0.y - Math.fround(ceil), fill: 0.5, cells: 1, density: 1.6, gs: 0.75, ge: 1, typeV: 1 };
      N.RC.recipePlaceWiredOf(N.SH.SHAPE_NUM, (_n: string, v: number) => v, s0, g3, cur, s0.x, 1, 1, 1.6, rise, N.RG.RECIPE_U, (_h: number, _x: () => number, plain: number) => plain, Math.floor, (i: number) => [N.RG.RECIPE_U.rcut[i].x, N.RG.RECIPE_U.rcut[i].y] as const, p, core);
      const top = p.base + p.height;
      worst = Math.max(worst, Math.abs(top - ceil));
      if (flag !== 1) worst = Infinity;
      if (s === 1) {
        rows.push(`${w} ${Math.round(ceil - GY)} m`);
        worlds++;
      }
    }
    r.setScale(1);
    r.detach();
  }
  ok(worlds === 14 && worst < 1e-6, `pure cumulonimbus stands from its base to the world's ceiling through the card's own wiring on every world at scales 1 and 0.5 (the scale times the ceiling over the clouds' ground; worst ${worst.toExponential(1)} m): ${rows.join(', ')}`);
  void worstRain;
}

// ---------------------------------------------------------------------------------------------- 6. the storm layer flag and the switch
{
  const r = N.RUN.CLOUD_RUN;
  N.RUN.CLOUD_IN.tau = 1_796_000_000.5;
  r.attach({ planetId: 'naboo', packId: 'naboo', weights: N.WS.climateFor('naboo', 5), groundY: GY, renderer: null });
  const flagAt = (level: number): number[] => {
    r.holdLevel(level);
    r.holdNow();
    r.frame();
    return Array.from({ length: r.count }, (_, i) => ST.STORM_LAYERS[i * ST.STORM_LAYER_FLOATS]);
  };
  ST.STORM_TUNE.on = 1;
  // The check of step 3: a layer is a storm layer while cloud of a storm of its own stands near (within the storm reach and the ease past
  // it), and no longer because the level the field spans holds cumulonimbus. Naboo's storm deck: with
  // the weather field still (its amplitude nought) and every storm let go, level 1 bears none, so it is no storm layer, drawn nowhere
  // (count nought) and left out of the march's count; held at level 4 (its lightning storm's, a share of 0.2) its storms stand near.
  const amp = N.MP.CLOUD_MAP_TUNE.weatherAmp;
  N.MP.CLOUD_MAP_TUNE.weatherAmp = 0;
  // (Naboo's storm deck is its start's third layer, 2, and the march's counts one fewer than its three decks would give.)
  const SD = 2;
  const still1 = flagAt(1);
  const idle1 = r.stackF[SD * V + 7] === 0 && r.frameF[0] === SD && ST.STORM_ONLY[SD] === 1 && ST.STORM_NEAR[SD] === 0;
  N.MP.CLOUD_MAP_TUNE.weatherAmp = amp;
  const at4 = flagAt(4);
  const near4 = ST.STORM_NEAR[SD];
  const drawn4 = r.stackF[SD * V + 7] === 1 && r.frameF[0] === SD + 1;
  ST.STORM_TUNE.on = 0;
  const off4 = flagAt(4);
  const idleOff = r.stackF[SD * V + 7] === 0 && r.frameF[0] === SD;
  ST.STORM_TUNE.on = 1;
  ok(r.count === SD + 1 && still1.every((f) => f === 0) && idle1 && at4.join() === '0,0,1' && near4 > 0 && drawn4 && off4.every((f) => f === 0) && idleOff, `on Naboo the storm deck is a storm layer only while a storm of its own stands near: none at level 1 with the field still (drawn nowhere, the march's count ${SD}), at level 4 ${near4} near (flags ${at4.join(', ')}, drawn, the march's count ${SD + 1}), and with Storms off never (drawn nowhere, the march's count ${SD})`);
  // A storm stood by hand where the level bears none, its ring of heaps let go: a storm layer while its cloud is near, its band raised whole
  // while its broad base (or its anvil) comes within the storm reach, by less over the ease past it, and none past the ease.
  N.MP.CLOUD_MAP_TUNE.weatherAmp = 0;
  const T = ST.STORM_TUNE;
  const ring = T.ring;
  T.ring = 0;
  const EASE = 1000 * T.nearing;
  const reachB = N.TU.CLOUD_TUNE.stormReach + 500 * T.width * T.baseWidth;
  const reachM = N.TU.CLOUD_TUNE.stormReach;
  const TB6 = await load(NEW, 'sky/clouds/cloudStormTable.ts');
  const standAt = (dist: number, age: number, dir: number[] = [1, 0]): { flag: number; band: number; top: number; base: number; cs: number; strength: number; ceil: number; ax: number; az: number } => {
    // (The storm deck is the start's third, `SD`.)
    N.RUN.cloudsDebug({ storm: { at: [N.RUN.CLOUD_IN.camX + dist * dir[0], N.RUN.CLOUD_IN.camZ + dist * dir[1]], age, layer: SD } });
    r.holdLevel(1);
    r.holdNow();
    r.frame();
    const base = ST.STORM_BAND_IN[SD];
    // The stood storm's top from its slot's record (slot 0 of the cell holding it, in the layer's frame).
    const side = TB6.STORM_STATE.side[SD];
    const rec = TB6.stormSlotRecord(SD, Math.floor(TB6.STORM_STAND[2] / side), Math.floor(TB6.STORM_STAND[3] / side), 0);
    return { flag: ST.STORM_LAYERS[SD * ST.STORM_LAYER_FLOATS], band: ST.STORM_BAND[SD], top: rec.forced === 1 ? rec.top : Number.NaN, base, cs: rec.ceilShare, strength: rec.strength, ceil: ST.STORM_LAYERS[SD * ST.STORM_LAYER_FLOATS + 1], ax: rec.ax, az: rec.az };
  };
  // Growing (before its top meets the ceiling, no anvil yet): its band to its top while its broad base comes within the reach.
  const young = 0.05;
  const atHere = standAt(0, young);
  const atEdge = standAt(reachB - 1000, young);
  const atEase = standAt(reachB + EASE / 2, young);
  const atPast = standAt(reachB + EASE + 1000, young);
  // Step 3's part 5: mature, its anvil standing, the band to the ceiling and the strongest dome over it (the overshoot times its
  // strength), near by the egg's downwind length further on its downwind side (the storm stood upwind of the camera along its own axis),
  // by its upwind length only on the other; lingering (age 0.6, rained out) its anvil keeps the layer a storm layer.
  const mature = 0.3;
  const atHereA = standAt(0, mature);
  const down = N.SC.CLOUD_SCALE[0] * (500 * T.width + (T.spread + T.stream) * (ST.STORM_SPEED_LIFE / T.life) * (mature - atHereA.cs) * T.life * 60);
  const lid = atHereA.ceil + N.SC.CLOUD_SCALE[0] * ST.STORM_ANVIL[0] * atHereA.strength;
  const up = [-atHereA.ax, -atHereA.az];
  const atEdgeA = standAt(reachM + down - 1000, mature, up);
  const atPastA = standAt(reachM + down + EASE + 1000, mature, up);
  // (Upwind its egg reaches "Anvil reaches upwind" times its strength times its downwind length, less than its base there: past the base and
  // the ease, none; as far off downwind, still a storm layer.)
  const upM = T.upwind * atHereA.strength * down;
  const atAgainst = standAt(reachB + EASE + 1000, mature, [atHereA.ax, atHereA.az]);
  const atAlong = standAt(reachB + EASE + 1000, mature, up);
  const atLinger = standAt(0, 0.6);
  T.ring = ring;
  // What the rule is for, over the storm's own cloud as the card lays it (the storm slice's twin, every kilometre of it, its ring's heaps with it): no storm with cloud within
  // the reach is ever left out, and none stays once its nearest cloud is past the ease. Stood round about, at every part of its life, the nearest of its cloud from well inside
  // the reach to past the ease.
  {
    const SLT = await load(NEW, 'sky/clouds/cloudStormSlice.ts');
    const REACH = N.TU.CLOUD_TUNE.stormReach;
    /** How near the stood storm's nearest cloud is, metres: the layer counted whatever the rule says, by a reach that takes in the slice's whole width. */
    const cloudAt = (dist: number, age: number, dir: number[]): number => {
      N.TU.CLOUD_TUNE.stormReach = 150_000;
      standAt(dist, age, dir);
      N.TU.CLOUD_TUNE.stormReach = REACH;
      const tex = SLT.STORM_SLICE_TEXEL;
      let near = 1e9;
      SLT.TEXEL_IN[0] = SD;
      for (let z = -90.5; z < 91; z++)
        for (let x = -90.5; x < 91; x++) {
          const d = Math.sqrt(x * x + z * z) * tex;
          if (d >= near) continue;
          SLT.TEXEL_IN[1] = x * tex;
          SLT.TEXEL_IN[2] = z * tex;
          SLT.stormTexelKept();
          if (SLT.TEXEL_LIFE[3] > 0 || SLT.TEXEL_OUT[0] > 0) near = d;
        }
      return near;
    };
    const lost: string[] = [];
    const idle: string[] = [];
    let inside = 0;
    let outside = 0;
    let ringed = 0;
    for (const age of [0.02, 0.09, 0.2, 0.36, 0.45, 0.62, 0.85])
      for (let a = 0; a < 5; a++) {
        const dir = [Math.cos(a * 1.257 + age * 7), Math.sin(a * 1.257 + age * 7)];
        for (const dist of [84_000, 91_000, 94_500, 97_000, 101_000, 104_000]) {
          const near = cloudAt(dist, age, dir);
          const s = standAt(dist, age, dir);
          const at = `${(dist / 1000).toFixed(1)} km off at age ${age}, its nearest cloud ${(near / 1000).toFixed(1)} km`;
          // (A kilometre either way for the slice's own squares.)
          if (near < REACH - 1000) {
            inside++;
            if (dist > REACH + 500 * T.width * T.baseWidth) ringed++;
            if (!(s.flag === 1 && s.band > s.base)) lost.push(at);
          }
          // (Five kilometres, where the ease starts at 3: a storm farther off than that costs nothing.)
          if (near > REACH + 5000) {
            outside++;
            if (s.flag !== 0) idle.push(at);
          }
        }
      }
    ok(inside > 30 && outside > 20 && ringed > 3 && lost.length === 0 && idle.length === 0, `a storm is counted by its own cloud: of ${inside} stands with some of it within the reach (${ringed} of them the ring's heaps alone) none is left out (${lost.slice(0, 3).join('; ') || 'none'}), and of ${outside} with none of it within 5 km past the reach none is counted (${idle.slice(0, 3).join('; ') || 'none'})`);
    // And with the anvil's sliders at their ends, broad and round or long and narrow, where the nearest of an anvil is far from the line to its storm: just past where the storm
    // is counted whole, whichever way the camera stands from it, none of its anvil is within the reach.
    const { spread, stream, upwind } = T;
    const cut: string[] = [];
    let ways = 0;
    let least = 1e9;
    for (const [sp, st, uw] of [[20, 0, 0], [2, 30, upwind], [spread, stream, upwind]]) {
      T.spread = sp;
      T.stream = st;
      T.upwind = uw;
      for (const age of [0.65, 0.8]) {
        const here = standAt(0, age);
        const lidA = here.ceil + N.SC.CLOUD_SCALE[0] * ST.STORM_ANVIL[0] * here.strength;
        for (const deg of [0, 20, 45, 70, 90, 115, 135, 180]) {
          const co = Math.cos((deg * Math.PI) / 180);
          const si = Math.sin((deg * Math.PI) / 180);
          const dir = [-(co * here.ax - si * here.az), -(co * here.az + si * here.ax)];
          let lo = 0;
          let hi = REACH + 400_000;
          for (let i = 0; i < 12; i++) {
            const m = (lo + hi) / 2;
            if (standAt(m, age, dir).band > lidA - 1) lo = m;
            else hi = m;
          }
          const near = cloudAt(hi + 1000, age, dir);
          ways++;
          if (near < least) least = near;
          if (near < REACH - 1000) cut.push(`spread ${sp}, streaming ${st}, age ${age}, ${deg} degrees from downwind: ${(near / 1000).toFixed(1)} km`);
        }
      }
    }
    Object.assign(T, { spread, stream, upwind });
    ok(ways === 48 && least < REACH + 5000 && cut.length === 0, `and so is its anvil, its sliders at their ends too: just past where a storm is counted whole, of ${ways} ways round none has any of it within the reach (${cut.length} have: ${cut.slice(0, 3).join('; ') || 'none'}; the nearest ${(least / 1000).toFixed(1)} km)`);
  }
  N.RUN.cloudsDebug({ storm: null });
  N.MP.CLOUD_MAP_TUNE.weatherAmp = amp;
  const half = atEase.base + 0.5 * (atEase.top - atEase.base);
  console.log(`info the anvil storm stood: axis ${atHereA.ax.toFixed(3)}, ${atHereA.az.toFixed(3)}; at the camera flag ${atHereA.flag} band ${Math.round(atHereA.band)} (lid ${Math.round(lid)}); downwind edge flag ${atEdgeA.flag} band ${Math.round(atEdgeA.band)}; past ${atPastA.flag}; upwind ${atAgainst.flag} (downwind as far ${atAlong.flag}); lingering ${atLinger.flag}`);
  ok(young < atHere.cs && atHere.flag === 1 && Math.abs(atHere.band - atHere.top) < 1e-6 && atEdge.flag === 1 && Math.abs(atEdge.band - atEdge.top) < 1e-6 && atEase.flag === 1 && Math.abs(atEase.band - half) < 1 && atPast.flag === 0, `a growing storm stood by hand on the storm deck: a storm layer with its band to the storm's top at the camera and ${((reachB - 1000) / 1000).toFixed(1)} km off (the reach and its broad base's radius), half-way at ${((reachB + EASE / 2) / 1000).toFixed(1)} km (${Math.round(atEase.band - atEase.base)} m over its base of ${Math.round(atEase.top - atEase.base)}), and no storm layer ${((reachB + EASE + 1000) / 1000).toFixed(1)} km off`);
  ok(Math.abs(Math.hypot(atHereA.ax, atHereA.az) - 1) < 1e-6 && atHereA.flag === 1 && Math.abs(atHereA.band - lid) < 1e-3 && atEdgeA.flag === 1 && Math.abs(atEdgeA.band - lid) < 1e-3 && atPastA.flag === 0 && atAgainst.flag === 0 && atAlong.flag === 1 && atLinger.flag === 1, `and mature (age ${mature}), its anvil standing: its band to the ceiling and the overshoot's dome (${Math.round(lid - atHereA.ceil)} m over the ceiling) at the camera and ${((reachM + down - 1000) / 1000).toFixed(0)} km off with the camera downwind (the egg's downwind ${(down / 1000).toFixed(1)} km past the reach), none ${((reachM + down + EASE + 1000) / 1000).toFixed(0)} km off, none ${((reachB + EASE + 1000) / 1000).toFixed(0)} km off with the camera upwind (its upwind reach ${(upM / 1000).toFixed(1)} km) though a storm layer as far off downwind, and still a storm layer as its anvil lingers (age 0.6)`);
  r.detach();
  // The switch is numbers only: read by the CPU's writers, never by a graph (moving it builds nothing).
  const march = src('src/sky/clouds/cloudMarch.ts');
  const graphs = march.slice(march.indexOf('function densityFn('), march.indexOf("// ---------------------------------------------------------------- the composite's graph")).replace(/\/\/.*$/gm, '');
  ok(!/STORM_TUNE|STORM_LAYERS/.test(graphs) && /o2\.y = STORM_LAYERS\[i \* STORM_LAYER_FLOATS \+ 2\];/.test(march) && /stack\[o \+ 1\] = TOP_IO\[0\];/.test(src('src/sky/clouds/cloudStorm.ts')), "Storms reaches the card as numbers its writers already send (each layer's rise in its warp offset's free lane, a storm layer's top in its stack slot's): no graph reads the switch, so moving it builds nothing");
  // (Row 24a: the light steps' span is the reach itself in the game's program, `spanL`, the bake's shorter.)
  // (A hero storm: the heights by one rule, `layerSpanOf`, the stack's own in every program that draws none.)
  ok((march.match(/\.and\(y\.lessThan\(span\.top\)\)\.and\(far\.lessThan\(rc\.x\)\)/g) ?? []).length === 2 && /const lo = s0\.x\.sub\(under\);\s*if \(on === null\) return \{ lo, top: s0\.y \};/.test(march) && /const spanL = v\.bake > 0 \? T1\.z\.mul\(LIGHT_STEPS\.ends\[DEPTH_STEPS - 1\]\) : T1\.z;/.test(march) && /y\.sub\(spanL\)\.lessThan\(spanH\.top\)/.test(march) && /r\.w = drawn \? stack\[o \+ STACK_TOP\] : -1e9;/.test(march), "the view samples' layer test, the light steps' band test, the lit sample's reach to each layer and the bands' reach take the storm's top as the stack's own top, their code the build before's (a light step's test by anything else cost the card 0.3 ms at dusk; row 24a: the light bake's live steps end where the ceiling's do)");
  const recipe = src('src/sky/clouds/cloudRecipe.ts');
  ok(recipe.includes('const col = recipeColumnOf(o, s0.x, o.sub(s0.y, rise), heapBase,') && recipe.includes('recipeCeilingOf(o, col, s0.y, U.rk.y)'), "the cut's column measures against the deck's own top (the stack's top less the rise) and the anvil gates at the stack's top, the storm's");
  const rain = src('src/sky/clouds/cloudRain.ts');
  ok(/const lt = stack\[s \+ 1\] - STORM_LAYERS\[l \* STORM_LAYER_FLOATS \+ 2\];/.test(rain) && /STORM_K\[2\] = Math\.max\(own \+ CBW\[0\] \* STORM_LAYERS\[l \* STORM_LAYER_FLOATS \+ 2\], 1\);/.test(rain) && /if \(storm\) STORM_K\[2\] = Math\.max\(own \* \(1 - kS\) \+ \(stack\[s \+ 1\] - base\) \* kS - STORM_K\[1\], 1\);/.test(rain), "the rain's gate takes the storm's column on the deck's own top (part 1's rule, a cumulonimbus weight times the layer's rise, in a layer that is no storm layer; part 3's, the place's own toward the storm's by its core weight, in a storm layer)");
}

// ==================================================================================================== Part 2: the storm table
const TB = await load(NEW, 'sky/clouds/cloudStormTable.ts');
const MPN = N.MP;
/** A world attached at a moment, its own start, the level following the schedule (or held), a frame. */
const standWorld = (w: string, tau: number, cam: number[], level: number | null = null): Any => {
  const r = N.RUN.CLOUD_RUN;
  N.SC.CLOUD_SCALE[0] = 1;
  setIn(N.RUN.CLOUD_IN, tau, cam);
  r.attach({ planetId: w, packId: w, weights: N.WS.climateFor(w, 5), groundY: GY, renderer: null });
  if (level !== null) {
    r.holdLevel(level);
    r.holdNow();
  }
  r.frame();
  return r;
};
/** The live window's slots of every layer's page as bytes (what the map's compute reads), and how many storms live there. */
const windowBytes = (): { bytes: Uint8Array; storms: number } => {
  const S = TB.STORM_STATE;
  const N0 = TB.STORM_CELLS_MOST;
  const out: number[] = [];
  let storms = 0;
  for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
    if (!(S.midX[l] === S.midX[l])) continue;
    const h = S.half[l];
    for (let dz = -h; dz <= h; dz++) {
      for (let dx = -h; dx <= h; dx++) {
        const sx = (((S.midX[l] + dx) % N0) + N0) % N0;
        const sz = (((S.midZ[l] + dz) % N0) + N0) % N0;
        for (let s = 0; s < TB.STORM_SLOTS; s++) {
          const g = ((l * N0 * N0 + sz * N0 + sx) * TB.STORM_SLOTS + s) * TB.STORM_SLOT_FLOATS;
          for (let k = 0; k < TB.STORM_SLOT_FLOATS; k++) out.push(TB.STORM_TABLE[g + k]);
          if (TB.STORM_TABLE[g + 2] >= 0) storms++;
        }
      }
    }
  }
  return { bytes: new Uint8Array(new Float32Array(out).buffer), storms };
};
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

// ---------------------------------------------------------------------------------------------- 7. the table's layout and window
{
  const bytes = TB.STORM_TABLE_BYTES;
  ok(TB.STORM_CELLS_MOST === 2 * TB.STORM_HALF_MOST + 1 && TB.STORM_HALF_MOST === Math.ceil(128000 / (0.25 * Math.sqrt(2e10 / 50))) + 6 && bytes === CLOUD_LAYER_MAX * TB.STORM_CELLS_MOST ** 2 * 2 * 8 * 4, `the table is made once at its most, for the far ring's window plus the read's reach at the dials' ends (Cloud scale 0.25, Storms at most 50: ${TB.STORM_CELLS_MOST} by ${TB.STORM_CELLS_MOST} cells, two slots each, eight 32-bit floats a slot, a page a layer: ${bytes.toLocaleString('en')} bytes)`);
  standWorld('dantooine', 1_796_000_000.5, [500.5, 2, -700.25], 3);
  const S = TB.STORM_STATE;
  const w = 2 * S.half[0] + 1;
  ok(S.side[0] === Math.sqrt(2e10 / 12.5) && w === 2 * (Math.ceil(128000 / S.side[0]) + S.reachCells) + 1, `at the starts a storm layer's window is ${w} by ${w} cells of ${(S.side[0] / 1000).toFixed(0)} km (the far ring's 128 km and the longest egg's ${(S.reachM / 1000).toFixed(1)} km, ${S.reachCells} cells, either side), ${w * w * 2} slots`);
  N.RUN.CLOUD_RUN.detach();
}

// ---------------------------------------------------------------------------------------------- 8. the same table everywhere, whenever one joined
{
  // Two fresh processes at one seed and moment, byte for byte.
  const script = `
    const { register } = await import('node:module');
    const { pathToFileURL } = await import('node:url');
    register(${JSON.stringify(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href)}, ${JSON.stringify(import.meta.url)}, { data: { roots: [${JSON.stringify(NEW)}], packageBase: ${JSON.stringify(join(REPO, 'package.json'))} } });
    const RUN = await import(${JSON.stringify(pathToFileURL(join(NEW, 'sky/clouds/cloudRun.ts')).href)});
    const WS = await import(${JSON.stringify(pathToFileURL(join(NEW, 'world/weatherSchedule.ts')).href)});
    const TB = await import(${JSON.stringify(pathToFileURL(join(NEW, 'sky/clouds/cloudStormTable.ts')).href)});
    const { createHash } = await import('node:crypto');
    const I = RUN.CLOUD_IN; I.tau = 1796003210.25; I.dayTime = 0.55; I.camX = 1500.5; I.camZ = -2500.25; I.wFollow = 1;
    RUN.CLOUD_RUN.attach({ planetId: 'naboo', packId: 'naboo', weights: WS.climateFor('naboo', 5), groundY: 12.5, renderer: null });
    RUN.CLOUD_RUN.frame();
    process.stdout.write(createHash('sha256').update(new Uint8Array(TB.STORM_TABLE.buffer)).digest('hex') + ' ' + TB.STORM_LIST_N[0]);`;
  const { execFileSync } = await import('node:child_process');
  const once = (): string => execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' }).trim();
  const a = once();
  const b = once();
  ok(a === b && a.length > 64, `the table at one seed and moment is the same in two fresh processes, byte for byte (sha-256 ${a.slice(0, 16)}…, ${a.split(' ')[1]} storms listed)`);
  // A browser that joined ten minutes before, walked here frame by frame, has the same window as one asked the moment fresh.
  const tau = 1_796_003_210.25;
  const cam = [1500.5, 2, -2500.25];
  standWorld('naboo', tau - 600, cam);
  const r = N.RUN.CLOUD_RUN;
  for (let k = 1; k <= 600 * 10; k++) {
    N.RUN.CLOUD_IN.tau = tau - 600 + k / 10;
    r.frame();
  }
  const walked = windowBytes();
  r.detach();
  // A fresh table: every page and record let go, the world attached at the moment.
  for (let l = 0; l < CLOUD_LAYER_MAX; l++) TB.stormPageClear(l);
  TB.STORM_STATE.midX.fill(Number.NaN);
  TB.STORM_STATE.key.fill(Number.NaN);
  standWorld('naboo', tau, cam);
  const fresh = windowBytes();
  ok(fresh.storms > 0 && sameBytes(walked.bytes, fresh.bytes), `a browser that joined ten minutes earlier and walked here at ten frames a second holds the very window one asked the moment fresh does, byte for byte (${fresh.storms} storms in Naboo's storm deck's window at level ${r.level.toFixed(2)})`);
  N.RUN.CLOUD_RUN.detach();
}

// ---------------------------------------------------------------------------------------------- 9. ages and stages by the dials, a failed storm
{
  const T = ST.STORM_TUNE;
  const keep = { ...T };
  const top0 = 5450;
  const ceil = 13000;
  const stages = (): string => [0.01, 0.2, 0.3, 0.5, 0.6, 0.9].map((a) => TB.stormLifeAt(a, 1, top0, ceil).stage).join('');
  const at130 = stages();
  const life130 = TB.stormLifeAt(0.5, 1, top0, ceil);
  T.life = 20;
  const at20 = stages();
  const life20 = TB.stormLifeAt(0.5, 1, top0, ceil);
  T.life = 200;
  const life200 = TB.stormLifeAt(0.5, 1, top0, ceil);
  T.life = 130;
  ok(at130 === at20 && Math.abs(life20.climbMin * 6.5 - life130.climbMin) < 1e-9 && Math.abs(life20.halfWidth - life130.halfWidth) < 1e-6 && Math.abs(life200.downwind - life130.downwind) < 1e-6 && Math.abs(life20.ceilShare - life130.ceilShare) < 1e-12, `at any lifetime a storm passes through the same stages at the same shares of its life (${at130}: 1 growing, 2 mature, 3 raining out, 4 lingering), climbs in the life's share (${life130.climbMin.toFixed(1)} minutes at 130, ${life20.climbMin.toFixed(2)} at 20) and spreads the same anvil (${(life130.halfWidth / 1000).toFixed(1)} km across, ${(life130.downwind / 1000).toFixed(1)} km downwind at half its life)`);
  // The parts at their ends.
  T.grow = 1;
  T.rainOut = 0;
  T.linger = 0;
  const allGrow = [0.1, 0.5, 0.99].map((a) => TB.stormLifeAt(a, 1, top0, ceil).stage).join('');
  T.grow = 0.05;
  T.rainOut = 1;
  T.linger = 1;
  const short = TB.stormLifeAt(0.02, 1, top0, ceil);
  ok(allGrow === '122' && short.failed && short.stage === 1, `the parts are weights normalised to one: growing and mature alone, a storm never rains out (${allGrow}); at its least (0.05 of 2.05) a storm cannot climb 7.5 km before its part ends and fails (it rains out from where its top stands, never mature, no anvil)`);
  Object.assign(T, keep);
  // A failed storm: too slow a rise at the life's end of its growing part.
  T.rise = 1;
  const slow = [0.1, 0.4, 0.5, 0.9].map((a) => TB.stormLifeAt(a, 1, top0, ceil));
  Object.assign(T, keep);
  ok(slow[0].failed && slow.map((x) => x.stage).join('') === '1334' && slow.every((x) => x.halfWidth === 0) && slow[1].top < ceil, `a storm whose climb is not done by the end of its growing-and-mature part never meets its ceiling, spreads no anvil and rains out from where its top stands (Tower rise 1 m/s: its top at ${Math.round(slow[1].top)} m of ${ceil})`);
  T.rise = 20;
  const fast = TB.stormLifeAt(0.05, 1.3, top0, ceil);
  Object.assign(T, keep);
  ok(!fast.failed && fast.stage === 2 && fast.climbMin < 6, `at its most (20 m/s) a strong storm meets its ceiling in ${fast.climbMin.toFixed(1)} minutes`);
}

// ---------------------------------------------------------------------------------------------- 10. nothing pops a frame apart
{
  const tau = 1_796_010_000.5;
  const r = standWorld('dantooine', tau, [100.5, 2, 200.5]);
  const seen = new Map<string, number>();
  const key = (o: number): string => `${Math.round(TB.STORM_LIST[o + 1] + r.camX)},${Math.round(TB.STORM_LIST[o + 2] + r.camZ)}`;
  let popped = 0;
  let born = 0;
  let gone = 0;
  let frames = 0;
  const reach = TB.LIST_REACH[0] * 0.9;
  for (let k = 0; k < 3000; k++) {
    N.RUN.CLOUD_IN.tau = tau + k / 60;
    r.frame();
    frames++;
    const now = new Map<string, number>();
    for (let i = 0; i < TB.STORM_LIST_N[0]; i++) {
      const o = i * TB.STORM_LIST_FLOATS;
      if (Math.hypot(TB.STORM_LIST[o + 1], TB.STORM_LIST[o + 2]) > reach) continue;
      now.set(`${TB.STORM_LIST[o]}:${Math.round(TB.STORM_LIST[o + 1] * 10)},${Math.round(TB.STORM_LIST[o + 2] * 10)}`, TB.STORM_LIST[o + 3]);
    }
    void key;
    if (k > 0) {
      // A storm here and not a frame ago must be one just born; one a frame ago and not here, one past its lingering. (Matched by age:
      // a storm's place moves with the drift, so it is matched to last frame's by its age a sixtieth of a second on.)
      const ages = [...seen.values()];
      for (const a of now.values()) if (!ages.some((b) => Math.abs(a - b) < 1e-3)) (a < 0.001 ? born++ : popped++);
      const nows = [...now.values()];
      for (const b of ages) if (!nows.some((a) => Math.abs(a - b) < 1e-3)) (b > 0.999 ? gone++ : popped++);
    }
    seen.clear();
    for (const [k2, v] of now) seen.set(k2, v);
  }
  ok(popped === 0, `while the level follows the schedule no storm comes or goes between two moments a frame apart but at its birth or past its lingering (${frames} frames at 60 a second: ${born} born, ${gone} gone, ${popped} else)`);
  r.detach();
}

// ---------------------------------------------------------------------------------------------- 11. the level it reads
{
  const tau = 1_796_020_000.5;
  const r = standWorld('naboo', tau, [100.5, 2, 200.5]);
  const sched = TB.stormTableReport().reads as string;
  const nFollow = TB.STORM_LIST_N[0];
  r.holdLevel(4);
  r.holdNow();
  r.frame();
  const held = TB.stormTableReport().reads as string;
  const nHeld = TB.STORM_LIST_N[0];
  // (Naboo's storm deck is its start's third layer, 2.)
  const rec = TB.stormSlotRecord(2, TB.STORM_STATE.midX[2], TB.STORM_STATE.midZ[2], 0);
  r.holdLevel(null);
  for (let k = 0; k < 400; k++) {
    N.RUN.CLOUD_IN.tau = tau + 1 + k;
    r.frame();
  }
  const back = TB.stormTableReport().reads as string;
  ok(/schedule/.test(sched) && /held or forced/.test(held) && /schedule/.test(back) && Math.abs(rec.level - 4) < 1.3 + 1e-9 && nHeld > nFollow, `while the level follows the schedule each storm reads the schedule's level at its birth step; held on this machine every slot reads the frame's level as it stands (Naboo held at 4: ${nHeld} storms listed against ${nFollow}, a slot's level ${rec.level.toFixed(2)}: 4 and the field), and let go, the schedule's again; clouds() says which`);
  r.detach();
}

// ---------------------------------------------------------------------------------------------- 12. the potential does not move as the level now wets
{
  const tau = 1_796_030_000.5;
  const r = standWorld('dantooine', tau, [100.5, 2, 200.5]);
  const S = TB.STORM_STATE;
  const recs = (): number[] => {
    const out: number[] = [];
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) for (const s of [0, 1]) out.push(TB.stormSlotRecord(0, S.midX[0] + dx, S.midZ[0] + dz, s).potential);
    return out;
  };
  const before = recs();
  // The weather's own level forced on this machine away and back (a wet level now), then the schedule's again: every slot is worked
  // afresh at each turn and reads the schedule's level at its own birth step, never the level now.
  N.RUN.CLOUD_IN.wFollow = 0;
  N.RUN.CLOUD_IN.wLevel = 4;
  r.frame();
  N.RUN.CLOUD_IN.wFollow = 1;
  const keepAmp = MPN.CLOUD_MAP_TUNE.wetNarrow;
  r.frame();
  const after = recs();
  ok(before.length === 50 && before.every((v, i) => Object.is(v, after[i])), `the potential at the birth step does not move as the level now wets: 50 slots worked again after the level was forced to 4 on this machine and let go hold their potentials to the bit (the field read with the wetness of each birth step's level)`);
  void keepAmp;
  r.detach();
}

// ---------------------------------------------------------------------------------------------- 13. scale s at p is scale 1 at p/s
{
  const tau = 1_796_040_000.5;
  const r = N.RUN.CLOUD_RUN;
  const snap = (s: number): { x: number; z: number; age: number }[] => {
    setIn(N.RUN.CLOUD_IN, tau, [1000.5 * s, 2, -800.5 * s]);
    r.attach({ planetId: 'yavin4', packId: 'yavin4', weights: N.WS.climateFor('yavin4', 5), groundY: GY, renderer: null });
    r.setScale(s);
    r.frame();
    const out: { x: number; z: number; age: number }[] = [];
    for (let i = 0; i < TB.STORM_LIST_N[0]; i++) {
      const o = i * TB.STORM_LIST_FLOATS;
      out.push({ x: TB.STORM_LIST[o + 1] / s, z: TB.STORM_LIST[o + 2] / s, age: TB.STORM_LIST[o + 3] });
    }
    r.setScale(1);
    r.detach();
    return out.sort((a, b) => a.age - b.age);
  };
  const one = snap(1);
  const half = snap(0.5);
  // At 0.5 the list's reach (80 km, the world's) holds the storms within 160 km of scale 1's: compare those within 80 km of both.
  const near = (l: { x: number; z: number; age: number }[]): { x: number; z: number; age: number }[] => l.filter((v) => Math.hypot(v.x, v.z) < 75000);
  const a1 = near(one);
  const a5 = near(half);
  let worst = 0;
  let matched = 0;
  for (const v of a1) {
    const m = a5.find((u) => Math.abs(u.age - v.age) < 1e-6);
    if (!m) continue;
    matched++;
    worst = Math.max(worst, Math.hypot(m.x - v.x, m.z - v.z));
  }
  ok(a1.length > 0 && matched === a1.length && worst < 0.5, `the table at scale 0.5 at a place is scale 1's at the place over the scale, the same storms at the same ages (${matched} storms within 75 km, their places within ${worst.toFixed(3)} m in cloud space)`);
}

// ---------------------------------------------------------------------------------------------- 14. the field and the heading the table reads are the game's
{
  const r = standWorld('naboo', 1_796_050_000.5, [100.5, 2, 200.5], 2);
  const t = new MPN.TexelOut();
  let worst = 0;
  const RF = MPN.RING_FLOATS;
  for (let k = 0; k < 200; k++) {
    const tx = ((k * 37) % 120) - 60;
    const tz = ((k * 53) % 120) - 60;
    MPN.evalTexel(r.stackF, r.typesF, r.planF, r.mf, MPN.CLOUD_MAP_TUNE, 0, 1, tx, tz, t);
    if (!(r.stackF[7] > 0)) continue;
    // The texel's world place (its corner as the plan keeps it, at the texel's middle as the sampler shows it) in the field's frame.
    const o = RF;
    const texel = r.planF[o + 18];
    const px = r.camX - r.planF[o] + (tx + 0.5) * texel - r.fullDrift[0] + r.fullDrift[0] - r.mf.aloftX;
    const pz = r.camZ - r.planF[o + 1] + (tz + 0.5) * texel - r.fullDrift[1] + r.fullDrift[1] - r.mf.aloftZ;
    MPN.FIELD_IN[0] = px - 0.5 * texel;
    MPN.FIELD_IN[1] = pz - 0.5 * texel;
    MPN.FIELD_IN[2] = r.stackF[18];
    MPN.FIELD_IN[3] = r.mf.worldSeed;
    MPN.weatherFieldKept(MPN.CLOUD_MAP_TUNE);
    worst = Math.max(worst, Math.abs(MPN.FIELD_AT[0] - (t.level - r.mf.level)));
  }
  ok(worst < 1e-6, `the weather field the potential reads is the map's own at the same place (200 far-ring texels, worst ${worst.toExponential(1)} of a level)`);
  const D = r.drift;
  let wh = 0;
  for (let k = 0; k < 50; k++) {
    D.askT = 1_796_050_000.5 + k * 977.3;
    D.headingAsked();
    D.tau = D.askT;
    D.at();
    const n = Math.hypot(D.vx, D.vz);
    wh = Math.max(wh, Math.hypot(D.askSx - D.vx / n, D.askCz - D.vz / n));
  }
  ok(wh < 1e-12, `the anvil's axis is the heading's own walk at the ceiling moment (50 moments, the drift's wind's direction within ${wh.toExponential(1)})`);
  r.detach();
}

// ---------------------------------------------------------------------------------------------- 15. standing one storm
{
  const r = standWorld('naboo', 1_796_060_000.5, [3000.5, 2, -4000.5], 3);
  const said = N.RUN.cloudsDebug({ storm: { at: 'here', age: 0.35 } }) as Any;
  r.frame();
  const near = (): Any => {
    let best: Any = null;
    for (let i = 0; i < TB.STORM_LIST_N[0]; i++) {
      const o = i * TB.STORM_LIST_FLOATS;
      const d = Math.hypot(TB.STORM_LIST[o + 1], TB.STORM_LIST[o + 2]);
      if (!best || d < best.d) best = { d, age: TB.STORM_LIST[o + 3], stage: TB.STORM_LIST[o + 4], layer: TB.STORM_LIST[o] };
    }
    return best;
  };
  const a = near();
  N.RUN.CLOUD_IN.tau += 600;
  r.frame();
  const b = near();
  N.RUN.cloudsDebug({ storm: null });
  r.frame();
  const c = near();
  ok(a && a.d < 50 && Math.abs(a.age - 0.35) < 1e-6 && a.stage === 2 && b && Math.abs(b.age - 0.35) < 1e-6 && b.d > 1000 && (!c || c.d > 10 || Math.abs(c.age - 0.35) > 1e-3) && said.storms?.table?.stood, `clouds({ storm: { at: 'here', age: 0.35 } }) stands one storm where the camera stands, held mature at 0.35 (it drifts with its layer: ${(b?.d / 1000).toFixed(1)} km off ten minutes on), and clouds({ storm: null }) lets it go`);
  N.RUN.cloudsDebug({ storm: { at: [3000.5, -4000.5], age: 0.6 } });
  N.RUN.cloudsDebug({ reset: true });
  ok(TB.STORM_STAND[0] === 0, 'a reset lets a stood storm go');
  r.detach();
}

console.log(`\ncloudStorms: ${checks} checks passed`);
