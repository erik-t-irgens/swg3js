// Storm life and the anvil (pass 3's shape rebuild, step 3; the brief `A:\swg3js\port\pass3-design\shape-rebuild\storm-life.md`):
// every check runs the game's own code, and every comparison with the build before loads that build's modules out of git.
//   Part 1, the ceiling per world and the Storms switch:
//   1. each world's storm ceiling is its climate's (the brief's starts), and a world of his own takes its borrowed world's;
//   2. SWG's thunder: a table of the levels SWG's own weather rows thunder at (light, heavy, the big lightning storm), held to each
//      world's converted rows wherever this machine has them (`assets-private/<world>/sky.json`, read where present and skipped where
//      not, never copied); every thundering level lays cumulonimbus at least the brief's share of the low deck's sky, no world without
//      thunder gained any, and every deck the build before laid is its own to the bit at every level (the storms are a deck of their
//      own: nothing a fair level reads moves);
//   3. Storms off: the run's whole frame, every uniform of the march and of the cut, every channel of the twin's texels and the rain
//      are the build before's to the bit (its own modules out of git), but for the two lanes step 3 took, each named;
//   4. Storms on: every layer that holds no cumulonimbus, and every place whose cumulonimbus weight is nought, is the build before's to
//      the bit (lanes and columns), the ships' ceiling too; a storm layer's band, reach and top stand at the world's ceiling;
//   5. pure cumulonimbus stands from its base to the ceiling on every world, at scales 1 and 0.5, through the card's own wiring (the
//      rain's gate takes the same rule, pinned); the storm layer flag follows the weather field's span; the switch is numbers only.
//
// Run: node tools/swg/tests/cloudStorms.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { extractOldSrc, REPO } from './airTrees.ts';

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
function differing(a: [string, number][], b: [string, number][]): string[] {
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
const texelNumbers = (t: Any): [string, number][] => Object.keys(t).filter((k) => typeof t[k] === 'number').map((k) => [k, t[k]] as [string, number]);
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
    if (r[k][1] !== (ti === CB ? 1 : 0)) good = false;
    r[k] = [r[k][0], 0.5];
  }
  return good;
}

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
      // Cumulonimbus laid at the level: its share of each layer's mix (a layer of it alone, its own share by level) times its cover.
      let cbArea = 0;
      for (const L of layers) cbArea += shareOf(L, k) * L.cover[k] * (L.types.includes('cumulonimbus') ? 1 : 0);
      const want = lv[k] ? ASK[lv[k]] * low.cover[k] : 0;
      if (lv[k] && cbArea < want - 1e-12) short.push(`${w} level ${k}: ${cbArea.toFixed(4)} < ${want.toFixed(4)}`);
    }
    const before = O.CL.cloudStartFor(w, w).layers as Any[];
    const heldCb = before.some((L) => L.types.includes('cumulonimbus'));
    if (!Object.keys(lv).length && layers.some((L) => L.types.includes('cumulonimbus') && L.cover.some((c: number) => c > 0))) gained.push(w);
    if (!Object.keys(lv).length && heldCb) gained.push(`${w} (held it before)`);
  }
  ok(short.length === 0, `every level SWG thunders at lays cumulonimbus at least 0.05 (light), 0.1 (heavy) or 0.2 (the lightning storm) of the low deck's sky (${short.join('; ') || 'all'})`);
  ok(gained.length === 0, `no world SWG never thunders on (Tatooine, Lok, Taanab, Hoth) lays any (${gained.join(', ') || 'none'})`);
  // Every deck the build before laid is its own to the bit at every level (its rows, covers and plain shares: the storms are a deck of
  // their own), the storm deck lays nothing at a level that does not thunder, and only the worlds whose low deck held no cumulonimbus
  // have one.
  const moved: string[] = [];
  const stormDecks: string[] = [];
  for (const w of [...(N.CL.climateWorlds() as string[]), 'nowhere']) {
    const now = N.CL.cloudStartFor(w, w).layers as Any[];
    const was = O.CL.cloudStartFor(w, w).layers as Any[];
    for (let i = 0; i < was.length; i++) if (JSON.stringify(now[i]) !== JSON.stringify(was[i])) moved.push(`${w} ${was[i].name}`);
    const extra = now.slice(was.length);
    for (const L of extra) {
      const lv = THUNDER[w] ?? {};
      const fair = L.cover.some((c: number, k: number) => c > 0 && !lv[k]);
      stormDecks.push(`${w}${fair ? ' (lays cloud at a fair level!)' : ''}`);
      if (!(L.name === N.CL.STORM_DECK_NAME && L.types.join() === 'cumulonimbus' && L.base === now[0].base && L.diurnal === 0)) moved.push(`${w}: an extra layer that is no storm deck`);
    }
  }
  ok(moved.length === 0, `every deck the build before laid is its own to the bit at every level, every world (${moved.join(', ') || 'none moved'})`);
  ok(stormDecks.join() === 'naboo,corellia,talus,endor,rori,kashyyyk', `a storm deck of cumulonimbus alone at the low deck's base, with cover only where SWG thunders, on the worlds whose low deck held none: ${stormDecks.join(', ')}`);
  const nab = N.CL.cloudStartFor('naboo', 'naboo').layers[3];
  ok(JSON.stringify(nab.levelShares) === JSON.stringify([[0, 0, 0.05, 0.1, 0.2]]) && Math.abs(nab.cover[3] - 0.75 * 0.1) < 1e-12 && nab.cover[0] === 0 && nab.cover[1] === 0, "Naboo's storm deck: its share by level the thunder's (its storms' potential), its cover the low deck's times it (0.075 at level 3), nought at the fair levels");
  // The ships' ceiling follows the low deck's fair top, never the storm deck's tower (raised over it or not).
  const tops = (T: Any, w: string): number => T.CE.fairDeckTopOf(T.CL.cloudStartFor(w, w).layers);
  const shipBad = (N.CL.climateWorlds() as string[]).filter((w) => !Object.is(tops(N, w), tops(O, w)));
  const raised = N.CL.cloudStartFor('naboo', 'naboo').layers.map((L: Any, i: number) => (i === 0 ? { ...L, base: L.base + 500 } : L));
  ok(shipBad.length === 0 && N.CE.fairDeckTopOf(raised) === tops(N, 'naboo') + 500, `the ships' ceiling (the low deck's fair top) is the build before's on every world, and follows the low deck raised over its storm deck (${shipBad.join(', ') || 'all'})`);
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
                T.MP.profileTexelInto(t, T.MP.CLOUD_MAP_TUNE);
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
          if (slot.some(([a, b], k) => !Object.is(a, b) && !(storm && k === 1))) bad.push(`${where}: its stack slot`);
          if (storm) {
            stormLayers++;
            const top = ST.STORM_LAYERS[i * ST.STORM_LAYER_FLOATS + 3];
            const rise = ST.STORM_LAYERS[i * ST.STORM_LAYER_FLOATS + 2];
            const deckTop = ro.stackF[i * V + 1];
            if (!(Object.is(top, Math.fround(Math.max(ceilY, deckTop))) && Object.is(rn.stackF[i * V + 1], top) && Object.is(Math.fround(top - rise), deckTop) && Object.is(top - rise, deckTop) && Object.is(rn.sf.bandTop[i], Math.max(ro.sf.bandTop[i], top)) && Object.is(N.MA.CLOUD_U.rch[i].w, top) && N.MA.CLOUD_U.rch[i].x === N.TU.CLOUD_TUNE.stormReach)) topsOk = false;
            continue;
          }
          plainLayers++;
          if (!Object.is(rn.sf.bandTop[i], ro.sf.bandTop[i])) bad.push(`${where}: its band top ${rn.sf.bandTop[i]} / ${ro.sf.bandTop[i]}`);
          for (const [k, v] of nu) if (mine(k) && !Object.is(v, ou.get(k))) bad.push(`${where}: ${k} ${v} / ${ou.get(k)}`);
        }
      }
    }
  }
  ok(stormLayers > 0 && plainLayers > 0 && bad.length === 0, `Storms on: every layer that is no storm layer (no cumulonimbus at a level the field spans, or not drawn) hands the march, the cut and the bands the build before's numbers to the bit, and every layer's stack slot is its own (${plainLayers} plain layer frames, ${stormLayers} storm layer frames; differing: ${bad.slice(0, 4).join('; ') || 'none'})`);
  ok(topsOk, "Storms on: a storm layer's top is the world's ceiling (the higher of it and the layer's own), held in its stack slot's top (the deck's own top its less its rise, to the bit in 32-bit floats and in doubles), its band walked to it, its reach the storm reach, its reach vector's top the storm's");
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
    const eq = JSON.stringify(p) === JSON.stringify(q);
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
      N.RC.recipePlaceWiredOf(N.SH.SHAPE_NUM, (_n: string, v: number) => v, s0, g3, cur, s0.x, 1, 1, 1.6, rise, N.RG.RECIPE_U, (_h: number, _x: () => number, plain: number) => plain, Math.floor, (i: number) => [N.RG.RECIPE_U.rcut[i].x, N.RG.RECIPE_U.rcut[i].y] as const, p);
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
  // With the weather field still (its amplitude nought) a fair level reaches no thundering level.
  const amp = N.MP.CLOUD_MAP_TUNE.weatherAmp;
  N.MP.CLOUD_MAP_TUNE.weatherAmp = 0;
  const still1 = flagAt(1);
  N.MP.CLOUD_MAP_TUNE.weatherAmp = amp;
  const at3 = flagAt(3);
  ST.STORM_TUNE.on = 0;
  const off3 = flagAt(3);
  ST.STORM_TUNE.on = 1;
  ok(r.count === 4 && still1.every((f) => f === 0) && at3.join() === '0,0,0,1' && off3.every((f) => f === 0), `on Naboo the storm deck is a storm layer at level 3 (flags ${at3.join(', ')}), at level 1 with the weather field still none is (it reaches no thundering level), and with Storms off none ever is`);
  // At level 0 the field already reaches level 1.2, where the storm deck's cover is eased a fifth of the way to level 2's (as every
  // cover is between whole levels): so it is laid, a storm layer, where the field lifts a fair day's place over level 1.
  const at0 = flagAt(0);
  ok(at0[3] === (amp > 1 ? 1 : 0), `at level 0 the weather field reaches level ${amp.toFixed(1)}: the storm deck is laid where it lifts a place over level 1 (${at0[3]})`);
  // At level 1 the weather field reaches level 2.2, so the storm deck is laid and a storm layer where the field raises the level.
  const at1 = flagAt(1);
  const reach = N.MP.CLOUD_MAP_TUNE.weatherAmp;
  ok(at1[3] === (1 + reach >= 1.5 ? 1 : 0), `at level 1 the weather field reaches level ${(1 + reach).toFixed(1)}, so the storm deck is laid where it raises the level, and is a storm layer (${at1[3]})`);
  r.detach();
  // The switch is numbers only: read by the CPU's writers, never by a graph (moving it builds nothing).
  const march = src('src/sky/clouds/cloudMarch.ts');
  const graphs = march.slice(march.indexOf('function densityFn('), march.indexOf("// ---------------------------------------------------------------- the composite's graph")).replace(/\/\/.*$/gm, '');
  ok(!/STORM_TUNE|STORM_LAYERS/.test(graphs) && /o2\.y = STORM_LAYERS\[i \* STORM_LAYER_FLOATS \+ 2\];/.test(march) && /stack\[o \+ 1\] = TOP_IO\[0\];/.test(src('src/sky/clouds/cloudStorm.ts')), "Storms reaches the card as numbers its writers already send (each layer's rise in its warp offset's free lane, a storm layer's top in its stack slot's): no graph reads the switch, so moving it builds nothing");
  ok((march.match(/\.and\(y\.lessThan\(s0\.y\)\)\.and\(far\.lessThan\(rc\.x\)\)/g) ?? []).length === 2 && /y\.sub\(T1\.z\)\.lessThan\(s0\.y\)/.test(march) && /r\.w = drawn \? stack\[o \+ 1\] : -1e9;/.test(march), "the view samples' layer test, the light steps' band test, the lit sample's reach to each layer and the bands' reach take the storm's top as the stack's own top, their code the build before's (a light step's test by anything else cost the card 0.3 ms at dusk)");
  const recipe = src('src/sky/clouds/cloudRecipe.ts');
  ok(recipe.includes('const col = recipeColumnOf(o, s0.x, o.sub(s0.y, rise), heapBase,') && recipe.includes('recipeCeilingOf(o, col, s0.y, U.rk.y)'), "the cut's column measures against the deck's own top (the stack's top less the rise) and the anvil gates at the stack's top, the storm's");
  const rain = src('src/sky/clouds/cloudRain.ts');
  ok(/const lt = stack\[s \+ 1\] - STORM_LAYERS\[l \* STORM_LAYER_FLOATS \+ 2\];/.test(rain) && /const height = Math\.max\(Math\.max\(share \* \(lt - base\), 1\) \+ CBW\[0\] \* STORM_LAYERS\[l \* STORM_LAYER_FLOATS \+ 2\], 1\);/.test(rain), "the rain's gate takes the storm's column on the deck's own top (its place's cumulonimbus weight times the layer's rise, `recipeStormColumnOf`'s rule)");
}

console.log(`\ncloudStorms: ${checks} checks passed`);
