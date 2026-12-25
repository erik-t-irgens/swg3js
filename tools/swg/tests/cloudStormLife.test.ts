// Storm life and the anvil, part 4 (pass 3's shape rebuild, step 3; the brief `A:\swg3js\port\pass3-design\shape-rebuild\storm-life.md`):
// the storm's life on the card and in the twins. Every check runs the game's own code, and every comparison with the build before loads
// that build's modules out of git (the part 3 commit, 8e3c4a1).
//   1. the life's composition: the slice's compute's rule (`stormLifeOf`, over nodes on the card) and the twin's own in line are one rule;
//      the place's sheet in a storm's core (`stormSheetOf`, the card's) and the rain gate's own in line are one rule, and with no life
//      change it is part 3's blend to the bit;
//   2. a place's three strengths through a storm's life at its core (the twin's read of the life page): Growing one at birth and falling
//      as the top climbs (held to the table's own top), nought from the ceiling moment; Dying nought through maturity, rising through
//      raining out; the rain phase nought while growing, coming in over "Rain comes in" from the ceiling moment, falling as it rains out;
//      a failed storm's (it never meets the ceiling) Growing ending and its rain starting at the end of its growing-and-mature part;
//   3. the rain at the camera through a storm's life (`rainAtCamera`, the player's): none of the storm's while it grows, showers as it
//      rains, falling away as it rains out, the deck's own once it lingers;
//   4. the twin and the card agree on a place's Carving, Wispy edges and Thickness: the lanes the card reads (the storm block, its two new
//      life vectors) carry what the twin reads off the sheets, for each of the three, with every change of cumulonimbus's sheet set;
//   5. the anchor with every sheet empty, against 8e3c4a1: Storms off, Storms on with no storm in reach, and Storms on under a storm still
//      growing (its rain phase nought): the run's stack, every channel of the twin's texels, the third slice's wetness, every lane of the
//      cut the card reads and the rain at the camera are the build before's to the bit;
//   6. while the level follows the schedule, no place's storm wetness moves between two frames a sixtieth of a second apart by more than
//      the eases allow;
//   7. the card's wiring as text where only the card holds it.
//
// Run: node tools/swg/tests/cloudStormLife.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { extractOldSrc, REPO } from './airTrees.ts';
import { leanDropped, typeLaneUnread } from './leanLanes.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');

/** The build part 4 was cut from (step 3's part 3, the storm slice). */
const BASE = '8e3c4a1';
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
  RC: await load(base, 'sky/clouds/cloudRecipe.ts'),
  RG: await load(base, 'sky/clouds/cloudRecipeGpu.ts'),
  RN: await load(base, 'sky/clouds/cloudRain.ts'),
  SH: await load(base, 'sky/clouds/cloudShape.ts'),
  SS: await load(base, 'sky/clouds/cloudSheets.ts'),
  ST: await load(base, 'sky/clouds/cloudStorm.ts'),
  SL: await load(base, 'sky/clouds/cloudStormSlice.ts'),
  TB: await load(base, 'sky/clouds/cloudStormTable.ts'),
  RUN: await load(base, 'sky/clouds/cloudRun.ts'),
  WS: await load(base, 'world/weatherSchedule.ts'),
});
const N = await tree(NEW);
const O = await tree(OLD);
const { CLOUD_LAYER_VEC4 } = N.LY;
const V = CLOUD_LAYER_VEC4 * 4;
const GY = 12.5;
const SN = N.SH.SHAPE_NUM;
let seed = 0x4f1e;
const rnd = (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const setIn = (I: Any, tau: number, cam: number[]): void => {
  I.tau = tau;
  I.dayTime = 0.55;
  I.camX = cam[0];
  I.camY = cam[1];
  I.camZ = cam[2];
  I.wFollow = 1;
};
// (`stormLeast` and `stormWet`, a storm layer's least allowance and wetness, are the storm's own: nought outside a storm layer.)
const texelNumbers = (t: Any): [string, number][] => Object.keys(t).filter((k) => typeof t[k] === 'number' && k !== 'stormLeast' && k !== 'stormWet').map((k) => [k, t[k]] as [string, number]);
/** (A texel's numbers less the fields only the profile's third slice read, `leanLanes.ts`' `leanDropped`.) */
const layersTexel = (t: Any): [string, number][] => texelNumbers(t).filter(([k]) => !leanDropped(k));
const differing = (a: [string, number][], b: [string, number][]): string[] => {
  const bad: string[] = [];
  if (a.length !== b.length) bad.push(`lengths ${a.length} and ${b.length}`);
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i][0] !== b[i][0] || !Object.is(a[i][1], b[i][1])) bad.push(`${a[i][0]} ${a[i][1]} / ${b[i][1]}`);
  return bad;
};
/** The life's parts as shares of the life (the table's own normalising). */
const parts = (T: Any): { g: number; r: number } => {
  const sum = T.grow + T.rainOut + T.linger;
  return { g: T.grow / sum, r: T.rainOut / sum };
};
/** The stood storm's life at the camera, read off the twin (k, and each strength over k), and its table record. */
const lifeAtCamera = (T: Any, r: Any, at: number[], layer = 0): Any => {
  const l = N.ST.STORM_LAYERS[layer * 4] > 0.5 ? layer : -1;
  N.SL.READ_IN[0] = Math.max(0, l);
  N.SL.READ_IN[1] = 0;
  N.SL.READ_IN[2] = 0;
  N.SL.stormReadKept(r.planF);
  // (Step 3's parts 5 and 6: the life page's w is the allowance, "Storm core fill" times the largest of the core's, the broad base's and
  // the ring's weights, so the core's k is page one's z; the age is the slice's own read, `READ_AGE`.)
  const k = N.SL.READ_OUT[2];
  const side = N.TB.STORM_STATE.side[layer];
  const rec = N.TB.stormSlotRecord(layer, Math.floor((at[0] - r.fullDrift[layer * 4]) / side), Math.floor((at[1] - r.fullDrift[layer * 4 + 1]) / side), 0);
  return { l, k, w: N.SL.READ_LIFE[3], age: N.SL.READ_AGE[0], grow: k > 0 ? N.SL.READ_LIFE[0] / k : 0, dying: k > 0 ? N.SL.READ_LIFE[1] / k : 0, rain: k > 0 ? N.SL.READ_LIFE[2] / k : 0, kRain: N.SL.READ_LIFE[2], rec, T };
};

// ---------------------------------------------------------------------------------------------- 1. the compositions
{
  let worst = 0;
  for (let k = 0; k < 4000; k++) {
    const a = [rnd() * 1.05 - 0.02, rnd() < 0.2 ? 2 : rnd() * 0.5, 0.05 + rnd() * 0.9, 1 / (0.005 + rnd() * 0.6), 1 / (1e-6 + rnd() * 0.25)];
    const c = N.SL.stormLifeOf(SN, ...a, {}) as Any;
    const t = N.SL.stormLifeNumOf(...a) as Any;
    worst = Math.max(worst, Math.abs(c.grow - t.grow), Math.abs(c.dying - t.dying), Math.abs(c.rain - t.rain));
  }
  ok(worst < 1e-12, `the slice's compute's life rule (\`stormLifeOf\`, over nodes on the card) and the twin's own in line are one rule over 4,000 storms (worst ${worst.toExponential(1)})`);
  let sheetWorst = 0;
  let part3Bad = 0;
  for (let k = 0; k < 4000; k++) {
    const own = rnd() * 2;
    const cb = rnd() * 2.4 - 0.4;
    const kk = k % 7 === 0 ? 1 : k % 11 === 0 ? 0 : rnd();
    const g = rnd() - 0.5;
    const d = rnd() - 0.5;
    const kg = kk * rnd();
    const kd = kk * rnd();
    const card = N.RC.stormSheetOf(SN, own, cb, kk, g, kg, d, kd);
    const twin = N.RN.stormSheetNumOf(own, cb, kk, g, kg, d, kd);
    sheetWorst = Math.max(sheetWorst, Math.abs(card - twin));
    // With no life change, part 3's blend (own (1 - k) + max(cb, 0) k), to the bit.
    if (!Object.is(N.RC.stormSheetOf(SN, own, cb, kk, 0, kg, 0, kd), own * (1 - kk) + Math.max(cb, 0) * kk)) part3Bad++;
  }
  ok(sheetWorst === 0, `the place's sheet in a storm's core (\`stormSheetOf\`, the card's) and the rain gate's own in line are one rule, to the bit (4,000 places)`);
  ok(part3Bad === 0, "with no Growing or Dying change it is part 3's blend, own (1 - k) + max(cb, 0) k, to the bit (4,000 places, k nought and one among them)");
}

// ---------------------------------------------------------------------------------------------- 2. a place's three strengths through a life
{
  const r = N.RUN.CLOUD_RUN;
  const T = N.ST.STORM_TUNE;
  N.SC.CLOUD_SCALE[0] = 1;
  const at = [100.5, -300.25];
  setIn(N.RUN.CLOUD_IN, 1_796_000_000.5, [at[0], 2000, at[1]]);
  r.attach({ planetId: 'dantooine', packId: 'dantooine', weights: N.WS.climateFor('dantooine', 5), groundY: GY, renderer: null });
  r.holdLevel(0);
  r.holdNow();
  const { g, r: rr } = parts(T);
  const runLife = (ages: number[]): Any[] => {
    const out: Any[] = [];
    for (const age of ages) {
      N.RUN.cloudsDebug({ storm: { at, age } });
      r.frame();
      out.push({ age, ...lifeAtCamera(T, r, at) });
    }
    return out;
  };
  // The ceiling moment of a storm of strength one (the table's own): the stood storm's record. (A frame first: a storm stood before the
  // run's first frame after an arrival is placed in a layer frame the drift has not yet been summed into.)
  r.frame();
  N.RUN.cloudsDebug({ storm: { at, age: 0.01 } });
  r.frame();
  const cs = lifeAtCamera(T, r, at).rec.ceilShare as number;
  const top0 = N.TB.STORM_IN[6];
  const ceilY = N.ST.STORM_LAYERS[1];
  const rin = T.rainIn;
  const ages = [0, 0.005, 0.02, 0.5 * cs, cs - 0.01, cs + 0.002, cs + 0.5 * rin, cs + rin, g - 0.02, g + 0.25 * rr, g + 0.5 * rr, g + 0.75 * rr, g + rr + 0.01, 0.9];
  const life = runLife(ages);
  const lines: string[] = [];
  let growBad = 0;
  let dyingBad = 0;
  let rainBad = 0;
  let pageBad = 0;
  let prevD = -1;
  for (const s of life) {
    lines.push(`${s.age.toFixed(3)}: k ${s.k.toFixed(3)}, Growing ${s.grow.toFixed(3)}, Dying ${s.dying.toFixed(3)}, rain ${s.rain.toFixed(3)}`);
    // The life page's w, the allowance: never under "Storm core fill" times page one's k, never over the fill (parts 5 and 6: the base's and
    // the ring's weights in it besides).
    if (!(s.w >= T.fill * s.k - 1e-12 && s.w <= T.fill + 1e-12)) pageBad++;
    if (!(s.k > 0)) continue;
    // Growing: as the top climbs, (the ceiling less the top) over the climb, the table's own top (32-bit), nought from the ceiling moment.
    const want = s.age < cs ? (ceilY - s.rec.top) / (ceilY - top0) : 0;
    if (!(Math.abs(s.grow - want) < 2e-5)) growBad++;
    // Dying: nought through maturity, rising through raining out (never falling), one past it.
    if (s.age < g && s.dying !== 0) dyingBad++;
    if (s.age > g && !(s.dying > prevD)) dyingBad++;
    prevD = s.dying;
    // The rain: nought while growing; at the ceiling moment plus "Rain comes in", whole (before raining out); falling as it rains out.
    if (s.age < cs && s.rain !== 0) rainBad++;
    if (Math.abs(s.age - (cs + rin)) < 1e-9 && !(Math.abs(s.rain - 1) < 1e-9)) rainBad++;
    if (Math.abs(s.age - (cs + 0.5 * rin)) < 1e-9 && !(Math.abs(s.rain - 0.5) < 1e-6)) rainBad++;
    if (s.age > g && !(Math.abs(s.rain - (1 - s.dying)) < 1e-9)) rainBad++;
  }
  console.log(`info a storm of strength one on Dantooine's low deck (its top from ${Math.round(top0 - GY)} m to the ceiling at ${Math.round(ceilY - GY)} m, meeting it at ${cs.toFixed(4)} of its life, ${(cs * T.life).toFixed(1)} min): ${lines.join('; ')}`);
  ok(growBad === 0, `Growing at a storm's core is one at birth and falls as its top climbs, (the ceiling less the table's own top) over the climb (within 2e-5), nought from the moment the top meets the ceiling (${(cs * T.life).toFixed(1)} min at 130)`);
  ok(dyingBad === 0, `Dying is nought through maturity and rises through raining out (${(rr * T.life).toFixed(0)} min from ${(g * T.life).toFixed(0)} min), by the core's own fade's ease`);
  ok(rainBad === 0, `the rain phase is nought while the storm grows, comes in over "Rain comes in" (${(rin * T.life).toFixed(1)} min: half at half of it, whole at its end) from the ceiling moment, and falls as it rains out (one less Dying)`);
  ok(pageBad === 0, "the life page's w is the allowance, never under \"Storm core fill\" times page one's k nor over the fill (the map's rings read the allowance from it: the core's, the broad base's and the ring's)");
  // Past raining out the core is gone (k nought), so the body's Dying and its rain go with it; the anvil lingers (part 5).
  ok(life[life.length - 2].k === 0 && life[life.length - 1].k === 0, 'past raining out the core weight is nought, so the body takes no strength and rains nothing (lingering is the anvil\'s, part 5)');
  // A failed storm: Tower rise 1 m/s, its top never meets the ceiling.
  const keepRise = T.rise;
  T.rise = 1;
  const failed = runLife([0.005, 0.25 * g, 0.5 * g, g - 0.01, g + 0.5 * rin, g + rin, g + 0.5 * rr]);
  T.rise = keepRise;
  const fl: string[] = [];
  let failBad = 0;
  for (const s of failed) {
    fl.push(`${s.age.toFixed(3)}: Growing ${s.grow.toFixed(3)}, Dying ${s.dying.toFixed(3)}, rain ${s.rain.toFixed(3)}`);
    if (!(s.rec.ceilShare === 2)) failBad++;
    if (!(s.k > 0)) continue;
    if (!(Math.abs(s.grow - Math.max(0, 1 - s.age / g)) < 1e-9)) failBad++;
    if (s.age < g && s.rain !== 0) failBad++;
  }
  console.log(`info a failed storm (Tower rise 1 m/s): ${fl.join('; ')}`);
  ok(failBad === 0 && failed[4].rain > 0 && failed[4].rain < failed[5].rain + 1e-9, `a failed storm (Tower rise 1 m/s, never meeting the ceiling) grows until the end of its growing-and-mature part, its Growing falling to nought there, and its rain comes in from then as it rains out (${fl.slice(4).join('; ')})`);
  N.RUN.cloudsDebug({ storm: null });
  r.detach();
}

// ---------------------------------------------------------------------------------------------- 3. the rain at the camera through a life
{
  const r = N.RUN.CLOUD_RUN;
  const T = N.ST.STORM_TUNE;
  const MT = N.MP.CLOUD_MAP_TUNE;
  N.SC.CLOUD_SCALE[0] = 1;
  const at = [-2200.5, 4100.25];
  setIn(N.RUN.CLOUD_IN, 1_796_050_000.5, [at[0], 1500, at[1]]);
  r.attach({ planetId: 'tatooine', packId: 'tatooine', weights: N.WS.climateFor('tatooine', 5), groundY: GY, renderer: null });
  // The lab's storm field: a fair cumulus deck whose cumulonimbus share is nought at the fair levels (no storm of its own), held at 0.
  r.setLayers([N.LY.cleanLayer({ name: 'storm field', types: ['cumulus', 'cumulonimbus'], shares: [1, [0, 0, 0, 0.3, 0.5]], cover: [0.35, 0.35, 0.35, 0.35, 0.35], base: 1200, thickness: 9000 } as never, null)]);
  r.holdLevel(0);
  r.holdNow();
  // A solid core (fill one), so the cut draws cloud at the foot wherever the core stands and the rain read is the storm's own.
  const keepFill = T.fill;
  T.fill = 1;
  const place = new N.RN.RainPlace();
  r.frame();
  N.RN.rainAtCamera(r.stackF, r.typesF, r.planF, r.mf, MT, r.count, r.rain, place);
  const deck = { rate: place.rate, kind: place.kind };
  const { g, r: rr } = parts(T);
  N.RUN.cloudsDebug({ storm: { at, age: 0.01 } });
  r.frame();
  const cs = lifeAtCamera(T, r, at).rec.ceilShare as number;
  ok(lifeAtCamera(T, r, at).rec.forced === 1, 'the stood storm is the one read');
  const rin = T.rainIn;
  const strip: string[] = [];
  const rows: Any[] = [];
  const RH = await load(NEW, 'world/rainHere.ts');
  const kindWord = (k: number): string => (k === RH.RAIN_SHOWERS ? 'showers' : k === RH.RAIN_STEADY ? 'steady' : k === RH.RAIN_DRIZZLE ? 'drizzle' : 'none');
  for (const age of [0.01, 0.5 * cs, cs - 0.005, cs + 0.25 * rin, cs + rin, 0.5 * (cs + rin + g), g + 0.25 * rr, g + 0.5 * rr, g + 0.75 * rr, g + rr + 0.02, 0.9]) {
    N.RUN.cloudsDebug({ storm: { at, age } });
    r.frame();
    N.RN.rainAtCamera(r.stackF, r.typesF, r.planF, r.mf, MT, r.count, r.rain, place);
    const s = lifeAtCamera(T, r, at);
    rows.push({ age, rate: place.rate, shower: place.shower, kind: place.kind, kRain: s.kRain });
    strip.push(`${age.toFixed(3)}: rate ${place.rate.toFixed(3)} (k times the rain phase ${s.kRain.toFixed(3)}), ${kindWord(place.kind)}`);
  }
  console.log(`info the rain at the camera under a storm stood there (Tatooine's quiet storm field at level 0, its deck's own rain ${deck.rate.toFixed(3)}; Storm core fill 1): ${strip.join('; ')}`);
  const SHOW = RH.RAIN_SHOWERS;
  const growing = rows.filter((x) => x.age < cs);
  const raining = rows.filter((x) => x.kRain > 0.3);
  const gone = rows.filter((x) => x.age > g + rr);
  ok(growing.every((x) => x.rate === deck.rate), `while the storm grows (its top under the ceiling) the camera's rain is the deck's own (${deck.rate.toFixed(3)}): the storm adds none`);
  ok(raining.length >= 3 && raining.every((x) => x.kind === SHOW && x.rate >= Math.min(1, x.kRain) - 0.02 && x.shower >= x.kRain - 0.02), `once it is mature the storm rains at the camera as showers, as much as k times its rain phase (${raining.map((x) => x.rate.toFixed(2)).join(', ')})`);
  const falling = rows.filter((x) => x.age > g && x.age < g + rr);
  ok(falling.every((x, i) => i === 0 || x.rate <= falling[i - 1].rate + 1e-12), `as it rains out its rain falls away (${falling.map((x) => x.rate.toFixed(3)).join(' then ')})`);
  ok(gone.every((x) => x.rate === deck.rate), 'past raining out (the anvil lingering) the camera\'s rain is the deck\'s own again');
  T.fill = keepFill;
  N.RUN.cloudsDebug({ storm: null });
  r.detach();
}

// ---------------------------------------------------------------------------------------------- 4. the twin and the card: Carving, Wispy edges, Thickness
{
  const SS = N.SS;
  const U = N.RG.RECIPE_U;
  const CB = N.LY.CLOUD_TYPES.indexOf('cumulonimbus');
  const live = SS.SHEET_STRENGTH.live[0];
  // Every change of cumulonimbus's sheet the place reads: its base, Raining's, Growing's, Dying's (test values; every sheet ships empty).
  SS.tuneSheets({ cumulonimbus: { base: { erodeLow: 0.41, erodeHigh: 0.2, density: 1.3 }, raining: { erodeLow: -0.05, erodeHigh: 0.1, density: 0.2 }, growing: { erodeLow: -0.1, erodeHigh: -0.08, density: 0.25 }, dying: { erodeLow: 0.07, erodeHigh: 0.3, density: -0.3 } } });
  SS.strengthsStep();
  SS.valuesStep();
  N.RG.writeRecipeFrame(new THREE.Vector3(0, 0, 0));
  const lanes = ['x', 'y', 'z'] as const;
  const keys = [SS.SK.erodeLow, SS.SK.erodeHigh, SS.SK.density];
  const shared = [N.RC.RECIPE_TUNE.erodeLow, N.RC.RECIPE_TUNE.erodeHigh, N.RC.RECIPE_TUNE.density];
  const tcb = SS.SHEET_OF_TYPE[CB];
  const ch = (s: number, k: number): number => {
    const i = (tcb * SS.SITUATION_COUNT + s) * SS.SHEET_KEY_COUNT + k;
    return SS.SHEETS.changeSet[i] === 1 ? SS.SHEETS.change[i] : 0;
  };
  let laneBad = 0;
  let worst = 0;
  const said: string[] = [];
  for (let j = 0; j < 3; j++) {
    // What the card reads (the storm block's vectors as the writer wrote them) and what the twin reads off the sheets (the gate's way).
    const cardOwn = U.cb[2][lanes[j]];
    const cardRain = U.cb[3][lanes[j]];
    const cardG = U.cb[4][lanes[j]];
    const cardD = U.cb[5][lanes[j]];
    const twinOwn = SS.SHEET_VALUE[tcb * SS.SHEET_KEY_COUNT + keys[j]] - shared[j];
    const twinRain = ch(SS.SIT_RAINING, keys[j]);
    const twinG = ch(SS.SIT_GROWING, keys[j]) * live;
    const twinD = ch(SS.SIT_DYING, keys[j]) * live;
    if (!(Object.is(cardOwn, twinOwn) && Object.is(cardRain, twinRain) && Object.is(cardG, twinG) && Object.is(cardD, twinD))) laneBad++;
    said.push(`${['Carving', 'Wispy edges', 'Thickness'][j]}: own ${cardOwn.toFixed(3)}, Raining ${cardRain}, Growing ${cardG}, Dying ${cardD}`);
    // Through the one rule at many places: the card's composition with its lanes, the twin's in line with its own.
    for (let k = 0; k < 500; k++) {
      const kk = rnd();
      const sR = rnd();
      const own = rnd() * 0.8;
      const kg = kk * rnd();
      const kd = kk * rnd();
      const card = N.RC.stormSheetOf(SN, own, shared[j] + cardOwn + cardRain * sR, kk, cardG, kg, cardD, kd);
      const twin = N.RN.stormSheetNumOf(own, shared[j] + twinOwn + twinRain * sR, kk, twinG, kg, twinD, kd);
      worst = Math.max(worst, Math.abs(card - twin));
    }
  }
  ok(laneBad === 0 && worst === 0, `the twin and the card agree on a place's Carving, Wispy edges and Thickness in a storm's core: the lanes the card reads (cumulonimbus's own, Raining's, and part 4's Growing's and Dying's, by the strengths' live flag ${live}) carry what the twin reads off the sheets, and one rule makes the place's value of them (1,500 places, to the bit; ${said.join('; ')})`);
  SS.clearSheets();
  SS.strengthsStep();
  SS.valuesStep();
  N.RG.writeRecipeFrame(new THREE.Vector3(0, 0, 0));
  ok([4, 5].every((b) => lanes.every((c) => U.cb[b][c] === 0)), 'with every sheet empty (as shipped) the two life vectors are nought: the card blends nothing more');
}

// ---------------------------------------------------------------------------------------------- 5. the anchor, against 8e3c4a1
{
  const both = [N, O];
  const report: string[] = [];
  const STORM_ON = [0];
  const rainOf = (T: Any): number[] => {
    const p = new T.RN.RainPlace();
    const r = T.RUN.CLOUD_RUN;
    T.RN.rainAtCamera(r.stackF, r.typesF, r.planF, r.mf, T.MP.CLOUD_MAP_TUNE, r.count, r.rain, p);
    return [p.rate, p.shower, p.steady, p.drizzle, p.kind];
  };
  const compare = (label: string, stack: Any[]): void => {
    STORM_ON[0] = N.ST.STORM_TUNE.on > 0.5 ? 1 : 0;
    const bad: string[] = [];
    let texels = 0;
    let rains = 0;
    let wetOk = 0;
    let roomed = 0;
    for (const [si, layers] of stack.entries()) {
      for (const T of both) T.RUN.CLOUD_RUN.setLayers(layers.map((l: Any) => T.LY.cleanLayer(l as never, null)));
      for (const level of [0.5, 2.5, 3.8]) {
        for (const cam of [[1200.5, 800, -3400.5], [-15000.25, 2500, 9000.75]]) {
          for (const T of both) {
            setIn(T.RUN.CLOUD_IN, 1_796_400_000.5 + level * 1000, cam);
            T.RUN.CLOUD_RUN.holdLevel(level);
            T.RUN.CLOUD_RUN.holdNow();
            T.RUN.CLOUD_RUN.frame();
          }
          const rn = N.RUN.CLOUD_RUN;
          const ro = O.RUN.CLOUD_RUN;
          // (Step 3's part 5, Storms on: a storm layer's top stands the overshoot's room over its ceiling, "Overshoot" times one plus "Storms
          // differ", so the dome of a mature core has room under it; its span, and the profile's scale the twin works from the span, follow
          // it. Every other number the base's to the bit; with Storms off, or "Overshoot" nought, the top too.)
          const room = STORM_ON[0] > 0 ? N.SC.CLOUD_SCALE[0] * N.ST.STORM_ANVIL[0] * (1 + N.ST.STORM_TUNE.differ) : 0;
          const stormL = (l: number): boolean => room > 0 && rn.stackF[l * V + 27] < -0.5;
          for (let k = 0; k < rn.stackF.length; k++) {
            if (k % V === 1 && stormL(Math.floor(k / V))) {
              if (!(Math.abs(rn.stackF[k] - ro.stackF[k] - room) < 0.01)) bad.push(`${si} ${level}: stack ${k} ${rn.stackF[k]} / ${ro.stackF[k]} and the room ${room}`);
              roomed++;
              // (A layer's high flag, s6.w at one in the base, is packed nought here.)
            } else if (!Object.is(rn.stackF[k], ro.stackF[k]) && !(k % V === 27 && ro.stackF[k] === 1 && rn.stackF[k] === 0)) bad.push(`${si} ${level}: stack ${k}`);
          }
          for (let k = 0; k < rn.typesF.length; k++) if (typeLaneUnread(k) ? rn.typesF[k] !== 0 : !Object.is(rn.typesF[k], ro.typesF[k])) bad.push(`${si} ${level}: types ${k}`);
          for (let l = 0; l < rn.count; l++) {
            for (const ring of [0, 1]) {
              for (let k = 0; k < 16; k++) {
                const tx = (rnd() - 0.5) * 60;
                const tz = (rnd() - 0.5) * 60;
                const tN = new N.MP.TexelOut();
                const tO = new O.MP.TexelOut();
                N.MP.evalTexel(rn.stackF, rn.typesF, rn.planF, rn.mf, N.MP.CLOUD_MAP_TUNE, l, ring, tx, tz, tN);
                N.MP.texelLeastInto(rn.stackF, rn.planF, l, ring, tx, tz, tN);
                // (The third slice is the cut's alone here, `cutTexelInto`; the base's `profileTexelInto` works the profile's two and then
                // the cut's four, and the fields only the profile read are left out of both, `leanLanes.ts`.)
                N.MP.cutTexelInto(tN, N.MP.CLOUD_MAP_TUNE);
                O.MP.evalTexel(ro.stackF, ro.typesF, ro.planF, ro.mf, O.MP.CLOUD_MAP_TUNE, l, ring, tx, tz, tO);
                O.MP.texelLeastInto(ro.stackF, ro.planF, l, ring, tx, tz, tO);
                O.MP.profileTexelInto(tO, O.MP.CLOUD_MAP_TUNE);
                // (A storm layer's span, and the profile's scale the twin worked from it, followed the overshoot's room: both the profile's
                // alone, so a storm layer's texel is compared as any other's.)
                bad.push(...differing(layersTexel(tN), layersTexel(tO)).map((d) => `${si} ${level} layer ${l} ring ${ring}: ${d}`));
                if (!Object.is(tN.stormLeast, tO.stormLeast)) bad.push(`${si} ${level} layer ${l}: stormLeast ${tN.stormLeast} / ${tO.stormLeast}`);
                // The third slice's wetness as `slicesInto` writes it (the larger of its own and the storm's), the base's own.
                if (Object.is(Math.max(tN.wetPlace, tN.stormWet), tO.wetPlace)) wetOk++;
                else bad.push(`${si} ${level} layer ${l}: wetness ${Math.max(tN.wetPlace, tN.stormWet)} / ${tO.wetPlace}`);
                texels++;
              }
            }
          }
          const a = rainOf(N);
          const b = rainOf(O);
          if (!a.every((v, i) => Object.is(v, b[i]))) bad.push(`${si} ${level}: rain ${a.join(',')} / ${b.join(',')}`);
          rains++;
          // Every lane of the cut the card reads: the base's, the two new life vectors (after its end) nought.
          const camV = new THREE.Vector3(cam[0], cam[1], cam[2]);
          N.RG.writeRecipeFrame(camV);
          O.RG.writeRecipeFrame(camV);
          const un = N.RG.RECIPE_U.rq;
          const uo = O.RG.RECIPE_U.rq;
          // (A layer's own vectors only for the layers drawn: a slot past the stack's count holds whatever an earlier section's stack left.)
          const A = N.RG.RQ_AT;
          const LM = N.LY.CLOUD_LAYER_MAX;
          const unused = (i: number): boolean => (i < A.types && Math.floor(i / A.layer) >= rn.count) || ([A.lz, A.lw, A.lx].some((b: number) => i >= b + rn.count && i < b + LM));
          // (Step 3's part 5, Storms on: the storm block's type value held to towering's, today's anvil off in a storm's core, and the anvil's
          // three vectors after the array's end, are read only under a storm's weight or its anvil's egg, section 7's text and the anvil's
          // suite holding that: aside here. With Storms off every one of them the base's, the new ones nought.)
          const anvilLane = (i: number, c: string): boolean => STORM_ON[0] > 0 && ((i === A.cb && c === 'z') || (i >= A.cb + 6 && i < A.cb + 9));
          for (let i = 0; i < uo.length; i++) for (const c of ['x', 'y', 'z', 'w'] as const) if (!unused(i) && !anvilLane(i, c) && !Object.is(un[i][c], uo[i][c])) bad.push(`${si} ${level}: rq[${i}].${c} ${un[i][c]} / ${uo[i][c]}`);
          for (let i = uo.length; i < un.length; i++) for (const c of ['x', 'y', 'z', 'w'] as const) if (!anvilLane(i, c) && un[i][c] !== 0) bad.push(`${si} ${level}: rq[${i}].${c} ${un[i][c]} (new, not nought)`);
        }
      }
    }
    report.push(`${label}: ${texels} texels, ${rains} rain reads, ${wetOk} wetness lanes, ${roomed} storm tops with the overshoot's room`);
    ok(texels > 100 && bad.length === 0, `${label}: the run's stack and types, every channel of the twin's texels in both rings (a storm core's allowance among them), the third slice's wetness, every lane of the cut's one array the card reads (part 4's two life vectors, after its end, nought) and the rain at the camera are ${BASE}'s to the bit, but for a storm layer's top by the overshoot's room with Storms on (${texels} texels, ${rains} reads, ${roomed} tops roomed; the profile's fields and its high flag aside; differing: ${bad.slice(0, 3).join('; ') || 'none'})`);
  };
  const decks = [
    [
      { name: 'Low deck', types: ['cumulus', 'towering', 'cumulonimbus'], shares: [[1, 1, 0.7, 0.5, 0.4], 0.6, [0, 0, 0.2, 0.4, 0.6]], cover: [0.3, 0.4, 0.55, 0.7, 0.8], base: 900, thickness: 9100 },
      { name: 'Middle', types: ['altocumulus'], cover: [0.3, 0.3, 0.3, 0.3, 0.3], base: 3800 },
    ],
    [
      { name: 'Sheet', types: ['stratocumulus', 'nimbostratus'], shares: [[1, 0.8, 0.5, 0.3, 0.2], [0, 0.2, 0.5, 0.7, 0.8]], cover: [0.4, 0.5, 0.7, 0.85, 0.95], base: 700, thickness: 3000 },
      { name: 'Storm deck', types: ['cumulonimbus'], shares: [[0, 0, 0.05, 0.1, 0.2]], cover: [0, 0, 0.3, 0.4, 0.5], base: 700, thickness: 9200 },
    ],
  ];
  for (const T of both) {
    T.SC.CLOUD_SCALE[0] = 1;
    setIn(T.RUN.CLOUD_IN, 1_796_400_000.5, [1200.5, 800, -3400.5]);
    T.RUN.CLOUD_RUN.attach({ planetId: 'naboo', packId: 'naboo', weights: N.WS.climateFor('naboo', 5), groundY: GY, renderer: null });
    T.ST.STORM_TUNE.on = 0;
    // The comparison is of the code, at one dial: "Storm core fill" started at 0.5 in the base and at 1 since his word of 4 December,
    // so both builds are handed the tree's start (the card's cut reads it in a lane of its own, Storms on or off).
    T.ST.STORM_TUNE.fill = N.ST.STORM_START.fill;
  }
  compare('Storms off', decks);
  for (const T of both) {
    T.ST.STORM_TUNE.on = 1;
    T.ST.STORM_TUNE.most = 0;
  }
  compare('Storms on with no storm in reach', decks);
  for (const T of both) T.ST.STORM_TUNE.most = T.ST.STORM_START.most;
  // Storms on, storms born of the decks at their own ages (their rain phase not nought somewhere): the stack, types and lanes are still
  // the base's, the wetness only ever the larger (held as text in section 7), so this section holds the growing storm alone.
  for (const T of both) {
    T.RUN.CLOUD_RUN.setLayers(decks[1].map((l: Any) => T.LY.cleanLayer(l as never, null)));
    setIn(T.RUN.CLOUD_IN, 1_796_450_000.5, [500.5, 600, 700.5]);
    T.RUN.CLOUD_RUN.holdLevel(0.5);
    T.RUN.CLOUD_RUN.holdNow();
    T.RUN.CLOUD_RUN.frame();
    T.RUN.cloudsDebug({ storm: { at: [500.5, 700.5], age: 0.05, layer: 1 } });
    T.RUN.CLOUD_RUN.frame();
  }
  const a = rainOf(N);
  const b = rainOf(O);
  const kAt = lifeAtCamera(N.ST.STORM_TUNE, N.RUN.CLOUD_RUN, [500.5, 700.5], 1);
  const sameRain = a.every((v, i) => Object.is(v, b[i]));
  ok(kAt.k > 0.5 && kAt.age < kAt.rec.ceilShare && kAt.kRain === 0 && sameRain, `Storms on under a storm still growing at the camera (k ${kAt.k.toFixed(3)}, at ${kAt.age} of its life, its top meeting the ceiling at ${Number(kAt.rec.ceilShare).toFixed(3)}): its rain phase is nought and the rain at the camera is ${BASE}'s to the bit (rate ${a[0].toFixed(4)})`);
  console.log(`info ${report.join('; ')}`);
  for (const T of both) {
    T.RUN.cloudsDebug({ storm: null });
    T.ST.STORM_TUNE.most = T.ST.STORM_START.most;
    T.RUN.CLOUD_RUN.detach();
  }
}

// ---------------------------------------------------------------------------------------------- 6. no jump between frames: the storm's wetness
{
  // The bound: a place's storm wetness is k times the rain phase P as the card's tap reads it. Between two moments dt apart, k moves by
  // part 3's bound over "Storm core fill" (its two time eases, each a smoothstep's 1.5 over its share of the life, and the spot's slope
  // times the drift), and P by its two eases (coming in over "Rain comes in" from the ceiling moment, falling as Dying rises over raining
  // out: each a smoothstep's 1.5 over its share); a birth starts at k nought, so nothing else moves it.
  const r = N.RUN.CLOUD_RUN;
  N.SC.CLOUD_SCALE[0] = 1;
  const T = N.ST.STORM_TUNE;
  T.on = 1;
  setIn(N.RUN.CLOUD_IN, 1_796_300_000.5, [0.5, 2000, 0.5]);
  r.attach({ planetId: 'dantooine', packId: 'dantooine', weights: N.WS.climateFor('dantooine', 5), groundY: GY, renderer: null });
  r.setLayers([N.LY.cleanLayer({ name: 'storms', types: ['cumulonimbus'], cover: [0.5, 0.5, 0.5, 0.5, 0.5], base: 1200, thickness: 9000 } as never, null)]);
  r.holdLevel(null);
  const keep = { life: T.life, most: T.most, rise: T.rise };
  T.life = 10;
  T.most = 50;
  // (Fast storms: they meet the ceiling within the life, so their rain comes and goes in the window.)
  T.rise = 15;
  let worst = 0;
  let bound = 0;
  let raining = 0;
  const dt = 1 / 60;
  const places: number[][] = [];
  for (let k = 0; k < 120; k++) places.push([(rnd() - 0.5) * 60000, (rnd() - 0.5) * 60000]);
  let tau = 1_796_300_000.5;
  for (let f = 0; f < 240; f++) {
    const reads: number[][] = [];
    for (const t of [tau, tau + dt]) {
      setIn(N.RUN.CLOUD_IN, t, [0.5, 2000, 0.5]);
      r.frame();
      const row: number[] = [];
      for (let l = 0; l < r.count; l++) {
        for (const [x, z] of places) {
          N.SL.READ_IN[0] = l;
          N.SL.READ_IN[1] = x - 0.5;
          N.SL.READ_IN[2] = z - 0.5;
          N.SL.stormReadKept(r.planF);
          row.push(N.SL.READ_LIFE[2]);
        }
      }
      reads.push(row);
    }
    let v = 0;
    for (let l = 0; l < r.count; l++) v = Math.max(v, Math.hypot(r.fullDrift[l * 4 + 2], r.fullDrift[l * 4 + 3]) * N.SC.CLOUD_SCALE[0]);
    const { r: rr } = parts(T);
    const L = T.life * 60;
    const Rs = 0.5 * T.width * 1000 * N.SC.CLOUD_SCALE[0];
    const b = (1.5 / (T.hold * L) + 1.5 / (rr * L) + Math.SQRT2 * (3 / Rs) * v + 1.5 / (T.rainIn * L) + 1.5 / (rr * L)) * dt;
    bound = Math.max(bound, b);
    for (let i = 0; i < reads[0].length; i++) {
      const d = Math.abs(reads[1][i] - reads[0][i]);
      if (reads[0][i] > 0) raining++;
      if (d > b) worst = Math.max(worst, d / b);
    }
    tau += 60;
  }
  T.life = keep.life;
  T.most = keep.most;
  T.rise = keep.rise;
  r.detach();
  ok(raining > 100 && worst === 0, `following the schedule no place's storm wetness (k times the rain phase) moves between two frames a sixtieth of a second apart by more than the eases and the drift allow (${raining} place reads under a raining storm over 240 pairs at a 10-minute life; the bound ${bound.toExponential(2)} a frame${worst > 0 ? `; worst ${worst.toFixed(2)} times it` : ''})`);
}

// ---------------------------------------------------------------------------------------------- 7. the card's wiring
{
  const march = src('src/sky/clouds/cloudMarch.ts');
  const body = march.slice(march.indexOf('function cutPlaceNodes('), march.indexOf('function cutReadKit('));
  ok(/If\(rlF\.z\.greaterThan\(0\.75\), \(\) => \{\s*const lv = vec4\(face\.stormLifeAt\(li, mp\)\)\.toVar\(`swgCloud\$\{t\}Lv`\);/.test(body) && (body.match(/face\.stormLifeAt\(/g) ?? []).length === 1, "the march reads the life page once, only where a storm's core stands (inside the storm branch) and the layer holds a sheet of its own");
  ok(body.includes('sheet.assign(stormSheetOf(SHAPE_NODE, sheet, cbS, sv.z, rq(int(RQ_AT.cb + 4)).xyz, lv.x, rq(int(RQ_AT.cb + 5)).xyz, lv.y));'), "the place's sheet in a storm's core is `stormSheetOf` with the storm block's Growing and Dying vectors and the life page's k times Growing and Dying");
  const light = march.slice(march.indexOf('function cutLightFn('), march.indexOf("// ---------------------------------------------------------------- row 24a's item 3: the light bake"));
  ok(!/stormAt|stormLifeAt|STORM/.test(light), 'the light function itself reads no slice: the storm\'s wetness comes to every light step in the wetness the map lays');
  const gpu = src('src/sky/clouds/cloudMapGpu.ts');
  // (Step 3's parts 5 and 6 and his notes of 4 December: where the core, the broad base or the ring reaches the texel; the rain the core's
  // or "Rain under the base and ring" times the base's or the ring's weight, the larger; w the allowance, "Storm core fill" times the largest weight.)
  // (A hero storm: `kT` and `kbT` the storm's own whatever draws it, which its wetness is by; `k` and `kb` nought where a made shape draws it.)
  ok(/const kc = max\(k, max\(kb, kr\)\)\.toVar\('swgStormKc'\);\s*If\(max\(kT, max\(kbT, kr\)\)\.greaterThan\(0\), \(\) => \{\s*const lf = stormLifeOf\(MAP_NODE, e0\.z, e1\.x, g0\.w, g1\.x, g2\.x, \{\} as StormLife<Any>\);\s*life\.assign\(max\(life, vec4\(k\.mul\(lf\.grow\), k\.mul\(lf\.dying\), max\(kT\.mul\(lf\.rain\), g6\.x\.mul\(lf\.rain\)\.mul\(max\(kbT, kr\)\)\), g1\.w\.mul\(kc\)\)\)\);/.test(gpu) && gpu.includes('const k = kT.mul(ours.x)') && gpu.includes('const kb = kbT.mul(ours.z)') && gpu.includes('const sl2 = storageTexture(stormT, ivec2(i, j), life).depth(sl.add(STORM_LIFE_PAGE0));'), "the slice's compute works each storm's life by the twin's rule from its own ceiling share, where its core, its broad base or its ring reaches the texel, and writes the largest of each, times k (the rain the larger of the core's and the base's and ring's share), and the allowance, into the layer's life page");
  ok(gpu.includes('out3.assign(vec4(max(out3.x, sk.w), out3.y, max(out3.z, sk.z), out3.w));') && gpu.includes('.depth(l.add(STORM_LIFE_PAGE0)).level(0);'), "the map's rings take the storm's allowance and its wetness from one tap of the life page (the larger of the cover's and the wetness's own)");
  const mapText = src('src/sky/clouds/cloudMap.ts');
  ok(mapText.includes('out[at + 10] = Math.max(t.wetPlace, t.stormWet);') && mapText.includes('out.stormWet = LEAST_OUT[1];'), "the twin's third slice lays the larger of the place's wetness and the storm's, as the rings do");
  const rain = src('src/sky/clouds/cloudRain.ts');
  ok(rain.includes('const wp = Math.max(OUT.wetPlace, OUT.stormWet);') && rain.includes('CUT_IN[5] += (OUT.wetPlace * OUT.cutShower + (wp - OUT.wetPlace)) * w;') && rain.includes('SHEET_IO[4] = STORM_K[3];') && rain.includes('SHEET_IO[6] = STORM_K[4];') && rain.includes('stormSheetKept();'), "the player's rain reads the same wetness (what the storm adds falling as showers) and its Carving by the storm sheet's rule with the life page's Growing and Dying");
  const rg = src('src/sky/clouds/cloudRecipeGpu.ts');
  ok(rg.includes('if ((sk[b + j] | 0) === CB_TYPE && (b4.x !== 0 || b4.y !== 0 || b4.z !== 0 || b5.x !== 0 || b5.y !== 0 || b5.z !== 0)) c.z = 1;'), "a layer holding cumulonimbus runs the card's sheet block where its Growing or Dying holds a change");
  const sheets = src('src/sky/clouds/cloudSheets.ts');
  ok(/export function lifeStrengthsInto\(out: Float64Array\): void \{\s*out\[SIT_GROWING\] = 0;\s*out\[SIT_DYING\] = 0;\s*\}/.test(sheets), "the sky's own Growing and Dying stay nought (each place's is its storm's), so the lab's preview works as it did");
  // (Step 3's part 5 and his notes of 4 December: four vectors more and each layer's base in the slice compute's own, three more appended
  // to the cut's one array: still no new uniform array.)
  ok(N.SL.STORM_SLICE_VEC4 === 3 * N.LY.CLOUD_LAYER_MAX + 7 && N.RG.RQ_AT.size === O.RG.RQ_AT.size + 5, "the life's and the anvil's numbers ride in arrays already bound: the slice compute's own (part 4's one vector more, part 5's four and each layer's base), five appended to the cut's one array (part 4's two, part 5's three; no new uniform array)");
}

console.log(`\n${checks} checks passed`);
