// Each type's sheet by situation (pass 3's shape rebuild, step 2, part B: `src/sky/clouds/cloudSheets.ts`), run on the game's own
// functions: the base sheets are today's values to the bit (and so is every lane the card reads of them), the high clouds' page moves the
// drawn sheet's numbers and no other cloud's, each low page its own types' and none of the sheet's, the blend is the base plus each
// situation's change by its strength, each strength function at its ends, the slow dials (sizes, swirl, lean, stretch) by the
// layer's mean mix and the slow strengths with no history, the refusals, the console's form and its paste-back line, the shape's read
// split between the main thread and the card (lean and stretch, the card's own lines run from its text), the brief's example (Evening
// with Carving +0.2 and Wispy edges +0.2 on cumulus) at an evening hour against midday, and through the game's own run: After rain
// across a rain's start and end, and the slow level against the schedule's own level averaged by brute force, a fresh run alike.
// The frame's allocation is the allocation suites' (`cloudAllocOwn.ts`, `cloudRecipeAllocOwn.ts`, `cloudMarchAllocOwn.ts`, each with a
// sheet moved).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLOUD_LAYER_MAX, CLOUD_TYPES, CLOUD_TYPE_COUNT, CLOUD_LAYER_VEC4, cleanLayer, packStack, newStackFrame, CLOUD_STACK_FLOATS } from '../../../src/sky/clouds/cloudLayers.ts';
import { RECIPE_START, RECIPE_TUNE, RECIPE_RANGE, recipeFrameInto, recipeShapeAtInto, RECIPE_FRAME_FLOATS, RECIPE_LAYER_FLOATS } from '../../../src/sky/clouds/cloudRecipe.ts';
import { RECIPE_U, writeRecipeFrame } from '../../../src/sky/clouds/cloudRecipeGpu.ts';
import { SHEET_LOOK, SHEET_LOOK_RANGE } from '../../../src/sky/clouds/cirrusSheet.ts';
import { CLOUD_FEED } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_SCALE } from '../../../src/sky/clouds/cloudScale.ts';
import { CloudSchedule } from '../../../src/sky/clouds/cloudMap.ts';
import { CLOUD_IN, CLOUD_RUN, CloudRun } from '../../../src/sky/clouds/cloudRun.ts';
import { climateFor, STEP_SECONDS } from '../../../src/world/weatherSchedule.ts';
import * as S from '../../../src/sky/clouds/cloudSheets.ts';
import { STORM_TUNE } from '../../../src/sky/clouds/cloudStorm.ts';
import { curveOf } from './typeCurve.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
};
const T0 = { ...RECIPE_TUNE };
/** Each low type's curve at its start: the share of its height it is full to, and the share its top is at. */
const CURVES: Record<string, readonly [number, number]> = { stratus: [0.8, 1], stratocumulus: [0.1, 0.3], cumulus: [0.2, 1], towering: [0.475, 1], cumulonimbus: [0.75, 1], nimbostratus: [0.6, 1] };
/** The older anvil's three at their starts. */
const OLDER: Record<string, number> = { anvil: 0.9, anvilDepth: 1050, anvilLean: 2000 };
const reset = (): void => {
  S.clearSheets();
  S.setSituationPreview({}, true);
  Object.assign(S.SHEET_TUNE, S.SHEET_TUNE_START);
  Object.assign(RECIPE_TUNE, T0);
};
const SI = S.SHEET_IN;
const stepAt = (hour: number, tau: number): void => {
  SI.hour = hour;
  SI.tau = tau;
  S.stepSheets({ stack: null, count: 0, drift: null });
};

// ------------------------------------------------------------------------------------------------ 1. the base sheets are today's
{
  reset();
  ok(S.SHEET_TYPES.join() === 'stratus,stratocumulus,cumulus,towering,cumulonimbus,nimbostratus,cirrus' && S.SHEET_TYPES.every((t) => (CLOUD_TYPES as readonly string[]).includes(t)) && S.SHEET_TYPES[S.SHEET_STORM] === 'cumulonimbus', "the six low types have a sheet and cirrus after them, so the storm's keeps its index");
  // (The high clouds are drawn as a flat sheet of ice now, so their page is that sheet's look and the cut meets an ice type only where one is
  // mixed by hand into a lower layer: there it takes the rolls' sheet and curve, whose starts were the high clouds' own.)
  const reads = Object.fromEntries(CLOUD_TYPES.map((t, i) => [t, S.SHEET_TYPES[S.SHEET_OF_TYPE[i]]]));
  const pages = Object.fromEntries(CLOUD_TYPES.map((t, i) => [t, S.SHEET_TYPES[S.PAGE_OF_TYPE[i]]]));
  const ice = ['cirrus', 'cirrocumulus', 'cirrostratus'];
  const alto = ['altocumulus', 'altostratus'];
  ok(CLOUD_TYPES.every((t) => reads[t] === (ice.includes(t) || alto.includes(t) ? 'stratocumulus' : t)), `the cut reads each low type's own sheet, and stratocumulus's for the alto types and for an ice type mixed into a lower layer (${JSON.stringify(reads)})`);
  ok(CLOUD_TYPES.every((t) => pages[t] === (ice.includes(t) ? 'cirrus' : reads[t])), `and each type's sliders are on its own page, every ice type's on cirrus's (${JSON.stringify(pages)})`);
  ok(CLOUD_TYPES.every((t) => curveOf(t).join() === CURVES[reads[t]].join()), "each type's height curve is its sheet's own pair, at its start");
  ok(!Object.keys(RECIPE_START).some((k) => k in OLDER || S.SHEET_TYPES.some((t) => k === `${t}From` || k === `${t}To`)), "the shared recipe holds no type's curve and no anvil: each is on its type's own page");
  const cutKeys = S.SHEET_KEYS.filter((k) => !(k in SHEET_LOOK));
  ok(S.SHEET_TYPES.every((t) => t === 'cirrus' || (t === 'cumulonimbus' ? S.SHEET_PAGE_KEYS[t].join() === cutKeys.join() && cutKeys.length === 29 : S.SHEET_PAGE_KEYS[t].join() === S.SHEET_PAGE_KEYS.stratocumulus.join() && !S.SHEET_PAGE_KEYS[t].includes('anvil') && S.SHEET_PAGE_KEYS[t].length === 16)), "each low page has its own list of the cut's sliders: cumulonimbus's all twenty nine, every other page's the sixteen with no anvil");
  ok(S.SHEET_PAGE_KEYS.cirrus.join() === S.CIRRUS_KEYS.join() && [...S.CIRRUS_KEYS].sort().join() === Object.keys(SHEET_LOOK).sort().join() && S.CIRRUS_KEYS.every((k, i) => S.CIRRUS_AT[k] === i && S.SK[k] === cutKeys.length + i), `cirrus's page is the drawn sheet's look, every number of it once and nothing of the cut's (${S.CIRRUS_KEYS.length})`);
  let bad = 0;
  for (let t = 0; t < S.SHEET_TYPE_COUNT; t++) {
    for (const key of S.SHEET_PAGE_KEYS[S.SHEET_TYPES[t]]) {
      const k = S.SK[key];
      // (Step 3's parts 5 and 6: the storm anvil's keys, which have no shared number, start at their own, `STORM_ANVIL_KEYS`.)
      const anvil = (S.STORM_ANVIL_KEYS as Record<string, { start: number }>)[key];
      const want = key in SHEET_LOOK ? SHEET_LOOK[key as keyof typeof SHEET_LOOK] : anvil ? anvil.start : key === 'from' ? CURVES[S.SHEET_TYPES[t]][0] : key === 'to' ? CURVES[S.SHEET_TYPES[t]][1] : key in OLDER ? OLDER[key] : key === 'lean' || key === 'stretch' ? 0 : RECIPE_START[key as keyof typeof RECIPE_START];
      if (!Object.is(S.baseOf(t, k), want)) bad++;
    }
  }
  ok(bad === 0, `every page's base is its start to the bit (the cut's start, each type's own curve, no lean or stretch, the storm anvil's keys and the high clouds' their own starts; ${bad} differ)`);
  // With strengths at every situation and every sheet empty, the values are the base to the bit.
  S.setSituationPreview(Object.fromEntries(S.SITUATIONS.map((s) => [s, 0.77])), false);
  stepAt(19.3, 1000.5);
  let vbad = 0;
  for (let i = 0; i < S.SHEET_VALUE.length; i++) if (!Object.is(S.SHEET_VALUE[i], S.SHEET_BASE[i]) || !Object.is(S.SHEET_SLOW[i], S.SHEET_BASE[i])) vbad++;
  ok(vbad === 0, `with every situation at 0.77 and every sheet empty, every value (now and slow) is its base to the bit (${vbad} differ)`);
  // The card's lanes at the base sheets: today's.
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const layers = [cleanLayer({ name: 'a', types: ['cumulus', 'cumulonimbus'], shares: [0.7, 0.3], cover: [0.4, 0.4, 0.4, 0.4, 0.4], base: 1000, thickness: 9000 } as never, null), cleanLayer({ name: 'b', types: ['stratus'], cover: [0.6, 0.6, 0.6, 0.6, 0.6], base: 400 } as never, null)];
  const n = packStack(layers, newStackFrame(), stack);
  CLOUD_FEED.stack = stack;
  CLOUD_FEED.count = n;
  CLOUD_FEED.layers = layers as never;
  CLOUD_FEED.drift = null;
  CLOUD_FEED.seconds = 1_795_990_000.37;
  writeRecipeFrame({ x: 120.5, y: 900.25, z: -77.75 });
  const U = RECIPE_U;
  let lbad = 0;
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    const z = U.lz[i];
    if (!(Object.is(z.x, U.rt.x) && Object.is(z.y, U.rt.y) && Object.is(z.z, U.rt.z) && Object.is(z.w, U.rt.w))) lbad++;
    const w = U.lw[i];
    if (!(Object.is(w.x, U.rh.z) && Object.is(w.y, U.rh.w) && Object.is(w.z, U.rk.z) && Object.is(w.w, U.rk.w))) lbad++;
    const x = U.lx[i];
    if (!(x.x === 0 && x.y === 0 && x.z === 0 && x.w === 0)) lbad++;
  }
  for (let c = 0; c < CLOUD_TYPE_COUNT; c++) {
    if (!(U.tp[c].x === 0 && U.tp[c].y === 0 && U.tp[c].z === 0 && U.tr[c].x === 0 && U.tr[c].y === 0 && U.tr[c].z === 0)) lbad++;
    const [a, b] = CURVES[S.SHEET_TYPES[S.SHEET_OF_TYPE[c]]];
    // (Step 3's part 3: with Storms on cumulonimbus's place lanes are the stand-in's, towering's, and its own curve rides in the storm block.)
    const own = CLOUD_TYPES[c] === 'cumulonimbus' && STORM_TUNE.on > 0.5 ? U.cb[0] : U.rc[c];
    if (!(Object.is(own.x, a) && Object.is(own.y, b))) lbad++;
  }
  ok(lbad === 0 && U.rk.x === OLDER.anvil && U.rk.y === OLDER.anvilDepth, `at the base sheets every lane the card reads of them is today's: each layer's tiles rt's, its soft base, thin below and wet dials rh's and rk's, no lean or stretch, no type's own Carving, Wispy edges or Solidity apart, no Raining change, every curve and the anvil at their starts (${lbad} differ)`);
  // The quiet re-timing: so the layers' lanes flag stands at 0.5 for every layer (the card reads none of the three vectors and works
  // no lean or stretch: what it reads in their place is the shared lanes just held equal to them).
  ok(U.rl.every((c) => c.w === 0.5), `at the base sheets every layer's lanes flag (rl.w) is 0.5, so the card reads none of its three vectors (${U.rl.map((c) => c.w).join(', ')})`);
  reset();
}

// ------------------------------------------------------------------------------------------------ 1b. the high clouds' page and the low ones, apart
{
  // What the card is handed for each type (its own Carving, Wispy edges, Thickness and curve) and for a layer of each (its sizes and
  // wet dials), as text, with one page's sliders moved: only what reads that page may change. (A layer of an ice type alone is written these
  // lanes still, and the march leaves it out: `cloudLayers.ts`' `packBands`.)
  const alone = (t: string): never => cleanLayer({ name: t, types: [t], cover: [0.4, 0.4, 0.4, 0.4, 0.4], base: 1000 } as never, null) as never;
  // (Cumulonimbus left out: with Storms on its own numbers ride in the storm block, and its lanes are towering's.)
  const shown = CLOUD_TYPES.filter((t) => t !== 'cumulonimbus');
  const handed = (move: (() => void) | null, types: readonly string[] = shown): Map<string, string> => {
    reset();
    S.setSituationPreview({ evening: 1 }, false);
    move?.();
    const out = new Map<string, string>();
    for (const t of types) {
      const stack = new Float32Array(CLOUD_STACK_FLOATS);
      const layers = [alone(t)];
      CLOUD_FEED.stack = stack;
      CLOUD_FEED.count = packStack(layers, newStackFrame(), stack);
      CLOUD_FEED.layers = layers;
      CLOUD_FEED.drift = null;
      writeRecipeFrame({ x: 0.5, y: 0.5, z: 0.5 });
      const c = CLOUD_TYPES.indexOf(t as never);
      const U = RECIPE_U;
      out.set(t, JSON.stringify([U.rc[c], U.tp[c], U.tr[c], U.lz[0], U.lw[0], U.lx[0], U.ro[0]]));
    }
    return out;
  };
  const still = handed(null);
  const nowStill = Array.from(S.CIRRUS_NOW);
  const movedBy = (page: string): string[] => {
    const p = S.SHEET_TYPES.indexOf(page as never);
    const now = handed(() => {
      S.setSheetBase(p, S.SK.density, 1.7);
      S.setSheetBase(p, S.SK.shapeTile, 9000);
      S.setSheetBase(p, S.SK.to, 0.55);
      S.setSheetChange(p, S.SITUATIONS.indexOf('evening'), S.SK.erodeHigh, 0.17);
    });
    return shown.filter((t) => now.get(t) !== still.get(t));
  };
  ok(nowStill.every((v, i) => Object.is(v, SHEET_LOOK[S.CIRRUS_KEYS[i]])), "with its page unmoved the high clouds' numbers are the look's starts to the bit");
  const bySheet: Record<string, string[]> = {};
  const iceMoved: string[] = [];
  for (const t of S.SHEET_TYPES) {
    if (t === 'cumulonimbus' || t === 'cirrus') continue;
    bySheet[t] = movedBy(t);
    if (S.CIRRUS_NOW.some((v, i) => !Object.is(v, nowStill[i]))) iceMoved.push(t);
  }
  ok([...bySheet.stratocumulus].sort().join() === 'altocumulus,altostratus,cirrocumulus,cirrostratus,cirrus,stratocumulus', `the rolls' sliders move the rolls, the two alto types and an ice type where the cut meets one (${bySheet.stratocumulus.join(', ')})`);
  ok(['stratus', 'cumulus', 'nimbostratus', 'towering'].every((t) => bySheet[t].join() === t), 'and every other low page moves its own type alone');
  ok(iceMoved.length === 0, `no low page moves a number of the high clouds' sheet (${iceMoved.join(', ')})`);
  // The curve by the key it had in the shared recipe, the same split.
  const curved = handed(() => void S.oldRecipeInto('stratocumulusTo', 0.44));
  ok(shown.filter((t) => curved.get(t) !== still.get(t)).sort().join() === 'altocumulus,altostratus,cirrocumulus,cirrostratus,cirrus,stratocumulus', "the rolls' curve moves the same types");
  // The high clouds' page the other way: every slider of it moved, and one by the evening: not one number the cut reads changes, for any
  // type, and the sheet's own are exactly what was asked.
  const ci = S.SHEET_TYPES.indexOf('cirrus');
  const asked = S.CIRRUS_KEYS.map((k) => (SHEET_LOOK_RANGE[k][0] + 2 * SHEET_LOOK_RANGE[k][1]) / 3);
  const ice = handed(() => {
    S.CIRRUS_KEYS.forEach((k, i) => S.setSheetBase(ci, S.SK[k], asked[i]));
    S.setSheetChange(ci, S.SITUATIONS.indexOf('evening'), S.SK.veilDepth, -0.25);
  });
  const wanted = S.CIRRUS_KEYS.map((k, i) => (k === 'veilDepth' ? asked[i] + 1 * -0.25 : asked[i]));
  ok(shown.every((t) => ice.get(t) === still.get(t)), "the high clouds' sliders change nothing the cut reads, for any type");
  ok(S.CIRRUS_NOW.every((v, i) => Object.is(v, wanted[i])), `and the sheet's numbers are the ones asked, to the bit, the evening's change with them (${S.CIRRUS_NOW.length})`);
  // By the weather and the time of day: a change by its strength, held to its range; the size by the slow strengths alone (the wind now at full
  // moves it nothing while the slow wind stands at the floor, and the thickness at once).
  reset();
  const windy = S.SITUATIONS.indexOf('windy');
  S.setSheetChange(ci, windy, S.SK.size, 0.5);
  S.setSheetChange(ci, windy, S.SK.thickness, 0.6);
  SI.wind = S.SHEET_TUNE.windFull;
  SI.windSlow = S.SHEET_TUNE.windFloor;
  stepAt(12.5, 3000.5);
  ok(S.CIRRUS_NOW[S.CIRRUS_AT.thickness] === SHEET_LOOK.thickness + 0.6 && S.CIRRUS_NOW[S.CIRRUS_AT.size] === SHEET_LOOK.size, `the wind up at once thickens the high clouds and leaves their size (${S.CIRRUS_NOW[S.CIRRUS_AT.thickness]}, ${S.CIRRUS_NOW[S.CIRRUS_AT.size]})`);
  SI.windSlow = (S.SHEET_TUNE.windFloor + S.SHEET_TUNE.windFull) / 2;
  stepAt(12.5, 3001.5);
  ok(Math.abs(S.CIRRUS_NOW[S.CIRRUS_AT.size] - (SHEET_LOOK.size + 0.25)) < 1e-12, `the size comes in with the slow wind, half of it at half (${S.CIRRUS_NOW[S.CIRRUS_AT.size]})`);
  S.setSheetChange(ci, windy, S.SK.thickness, 40);
  stepAt(12.5, 3002.5);
  ok(S.CIRRUS_NOW[S.CIRRUS_AT.thickness] === SHEET_LOOK_RANGE.thickness[1], "a change past a slider's range is held to it");
  Object.assign(SI, new S.SheetIn());
  // What each situation may hold of it: the time of day and the air every one, After rain all but the size, and none by the place.
  const takes = S.SITUATIONS.map((_, s) => S.CIRRUS_KEYS.filter((k) => S.situationTakes(s, k) === null).length);
  const n = S.CIRRUS_KEYS.length;
  ok(takes.join() === [n, n, n, n, n, n, n - 1, 0, 0, 0].join() && S.situationTakes(S.SIT_AFTER_RAIN, 'size') === S.AFTER_RAIN_SLOW, `the ten situations hold ${takes.join(', ')} of its ${n} sliders`);
  ok(S.setSheetChange(ci, S.SIT_RAINING, S.SK.thickness, 0.3).join() === S.PLACE_NO_LOOK && !S.changeHeld(ci, S.SIT_RAINING, S.SK.thickness), 'a change by the place is refused in words, and nothing is kept');
  reset();
}

// ------------------------------------------------------------------------------------------------ 2. the blend
{
  reset();
  const cu = S.SHEET_TYPES.indexOf('cumulus');
  const ev = S.SITUATIONS.indexOf('evening');
  const mo = S.SITUATIONS.indexOf('morning');
  S.setSheetChange(cu, ev, S.SK.erodeLow, 0.2);
  S.setSheetChange(cu, mo, S.SK.erodeLow, 0.1);
  S.setSituationPreview({ evening: 0.5, morning: 1 }, false);
  stepAt(12.5, 2000.5);
  const v = S.SHEET_VALUE[cu * S.SHEET_KEY_COUNT + S.SK.erodeLow];
  ok(Math.abs(v - (RECIPE_START.erodeLow + 0.5 * 0.2 + 1 * 0.1)) < 1e-15, `a value is its base plus each situation's change by its strength (0.3 + 0.5 x 0.2 + 1 x 0.1 = ${v})`);
  S.setSheetChange(cu, ev, S.SK.density, -5);
  S.setSituationPreview({ evening: 1 }, false);
  stepAt(12.5, 2001.5);
  ok(S.SHEET_VALUE[cu * S.SHEET_KEY_COUNT + S.SK.density] === RECIPE_RANGE.density[0], "a value past its dial's range is held to it (Thickness 1 - 5 held to nought)");
  const st = S.SHEET_TYPES.indexOf('stratus');
  ok(S.SHEET_VALUE[st * S.SHEET_KEY_COUNT + S.SK.erodeLow] === RECIPE_START.erodeLow, "another type's sheet is untouched by cumulus's situations");
  S.setSheetBase(cu, S.SK.erodeLow, 0.45);
  S.setSituationPreview({}, false);
  stepAt(12.5, 2002.5);
  ok(S.SHEET_VALUE[cu * S.SHEET_KEY_COUNT + S.SK.erodeLow] === 0.45 && S.SHEET_VALUE[st * S.SHEET_KEY_COUNT + S.SK.erodeLow] === RECIPE_START.erodeLow, "a type's own base moves its sheet alone");
  reset();
}

// ------------------------------------------------------------------------------------------------ 3. the strengths at their ends
{
  reset();
  const T = S.SHEET_TUNE;
  const out = new Float64Array(S.SITUATION_COUNT);
  let bellBad = 0;
  for (let h = 0; h < 24; h += 0.37) {
    SI.hour = h;
    S.timeStrengthsInto(SI, out);
    if (!(Object.is(out[0], S.bellOf(h, T.morningAt, T.morningWidth)) && Object.is(out[1], S.bellOf(h, T.afternoonAt, T.afternoonWidth)) && Object.is(out[2], S.bellOf(h, T.eveningAt, T.eveningWidth)))) bellBad++;
  }
  ok(bellBad === 0, `the frame's bells are bellOf's to the bit over the day (${bellBad} differ)`);
  ok(S.bellOf(T.eveningAt, T.eveningAt, T.eveningWidth) === 1 && S.bellOf(T.eveningAt + T.eveningWidth, T.eveningAt, T.eveningWidth) === 0 && S.bellOf(T.eveningAt - T.eveningWidth, T.eveningAt, T.eveningWidth) === 0, 'a bell is whole at its middle and nought a half width either side');
  ok(S.bellOf(23.5, 0.5, 2) === S.bellOf(1.5, 0.5, 2) && S.bellOf(23.5, 0.5, 2) > 0.4, "a bell is taken round the day's 24 (a middle at 0:30 reaches 23:30)");
  SI.hour = 12;
  S.timeStrengthsInto(SI, out);
  ok(out[0] === 0 && out[1] === 0 && out[2] === 0, 'at noon every time of day is nought at the starts: the base is midday');
  SI.moist = -1;
  SI.level = T.moistAt;
  S.airStrengthsInto(SI, out);
  ok(out[3] === 0 && out[4] === 1, 'a desert (character -1) at its fair level is wholly Dry');
  SI.moist = 0;
  SI.level = 4;
  S.airStrengthsInto(SI, out);
  ok(Math.abs(out[3] - 0.9) < 1e-12 && out[4] === 0, 'a fair world (0) at the stormiest level is Humid 0.9 at the starts (0.3 a level over its fair level 1)');
  SI.wind = T.windFloor;
  S.airStrengthsInto(SI, out);
  const w0 = out[5];
  SI.wind = T.windFull;
  S.airStrengthsInto(SI, out);
  ok(w0 === 0 && out[5] === 1, 'Windy rises from nought at its floor to whole at its full (m/s of the wind aloft)');
  SI.wetNow = 0;
  SI.sinceRain = -1;
  S.airStrengthsInto(SI, out);
  const none = out[6];
  SI.sinceRain = 0;
  S.airStrengthsInto(SI, out);
  const fresh = out[6];
  SI.sinceRain = T.afterSpan;
  S.airStrengthsInto(SI, out);
  const gone = out[6];
  SI.sinceRain = 0;
  SI.wetNow = 1;
  S.airStrengthsInto(SI, out);
  ok(none === 0 && fresh === 1 && gone === 0 && out[6] === 0, 'After rain is whole as the rain ends, gone after its span, nought where no rain ended within reach and nought while the level is still wet');
  // The slow strengths: the bells as they stand, the air's three at the slow level and wind, After rain and the per-place three nought.
  const fast = new Float64Array(S.SITUATION_COUNT).fill(0.61);
  const slow = new Float64Array(S.SITUATION_COUNT);
  SI.moist = 0;
  SI.level = 4;
  SI.levelSlow = T.moistAt;
  SI.wind = T.windFull;
  SI.windSlow = T.windFloor;
  S.slowStrengthsInto(SI, fast, slow);
  ok(slow[0] === 0.61 && slow[1] === 0.61 && slow[2] === 0.61 && slow[3] === 0 && slow[4] === 0 && slow[5] === 0 && slow[6] === 0 && slow[7] === 0 && slow[8] === 0 && slow[9] === 0, "the slow strengths take the time of day's bells as they stand and read Humid, Dry and Windy at the slow level and wind (here the fair level and the floor: nought, though the level now is 4 and the wind full); After rain and the per-place three are nought");
  SI.levelSlow = 4;
  SI.windSlow = T.windFull;
  S.slowStrengthsInto(SI, fast, slow);
  S.airStrengthsInto(SI, out);
  ok(Object.is(slow[3], out[3]) && Object.is(slow[4], out[4]) && Object.is(slow[5], out[5]), "at the same level and wind the slow Humid, Dry and Windy are the frame's to the bit (one rule)");
  ok(S.rainingStrengthOf(T.rainFrom) === 0 && S.rainingStrengthOf(T.rainFull) === 1 && S.rainingStrengthOf(0) === 0 && S.rainingStrengthOf(1) === 1, "Raining rises from its floor to whole at its full wetness (the place's own, on the card)");
  S.lifeStrengthsInto(out);
  ok(out[S.SIT_GROWING] === 0 && out[S.SIT_DYING] === 0, 'Growing and Dying are nought in play until step 3 gives each storm an age');
  reset();
}

// ------------------------------------------------------------------------------------------------ 4. the slow dials, per layer
{
  reset();
  const cu = S.SHEET_TYPES.indexOf('cumulus');
  const ns = S.SHEET_TYPES.indexOf('nimbostratus');
  const wi = S.SITUATIONS.indexOf('windy');
  S.setSituationPreview({}, true);
  const feed = { stack: null, count: 0, drift: null };
  const LF = S.LAYER_FLOATS;
  // A Windy size on cumulus: the layer's tile follows the SLOW Windy (the wind averaged), never the wind now.
  S.setSheetChange(cu, wi, S.SK.shapeTile, -6000);
  S.setSheetChange(cu, wi, S.SK.lean, 0.8);
  SI.hour = 12;
  SI.moist = 0;
  SI.level = 1;
  SI.levelSlow = 1;
  SI.wind = S.SHEET_TUNE.windFull;
  SI.windSlow = S.SHEET_TUNE.windFloor;
  SI.tau = 50_000.5;
  S.stepSheets(feed);
  ok(S.SHEET_VALUE[cu * S.SHEET_KEY_COUNT + S.SK.shapeTile] === RECIPE_START.shapeTile - 6000 && S.SHEET_LAYER[0] === RECIPE_START.shapeTile && S.SHEET_LAYER[12] === 0, "a size and the lean follow the slow strengths: the wind now at full (Windy 1) leaves the layer's tile and lean at the base while the slow wind stands at the floor");
  SI.windSlow = 0.5 * (S.SHEET_TUNE.windFloor + S.SHEET_TUNE.windFull);
  S.stepSheets(feed);
  const half = S.SHEET_LAYER[0];
  ok(half === RECIPE_START.shapeTile - 3000 && Math.abs(S.SHEET_LAYER[12] - 0.4) < 1e-15, `half way up the slow Windy, half the change (${half}, lean ${S.SHEET_LAYER[12]})`);
  // No history: the same inputs give the same numbers to the bit, whatever came between.
  const before = Array.from(S.SHEET_LAYER);
  SI.windSlow = S.SHEET_TUNE.windFull;
  SI.hour = 19;
  SI.tau = 50_400.5;
  S.stepSheets(feed);
  SI.windSlow = 0.5 * (S.SHEET_TUNE.windFloor + S.SHEET_TUNE.windFull);
  SI.hour = 12;
  SI.tau = 50_000.5;
  S.stepSheets(feed);
  ok(before.every((v, i) => Object.is(v, S.SHEET_LAYER[i])), "the layers' numbers keep no history: the same moment and inputs after another give the same numbers to the bit");
  ok(S.SHEET_LAYER[4] === RECIPE_START.shapeTile, "the layer's base tile (the drift's reference) stands at its base sheets whatever the situations");
  S.setSheetChange(cu, wi, S.SK.shapeTile, -1000);
  S.stepSheets(feed);
  ok(S.SHEET_LAYER[0] === RECIPE_START.shapeTile - 500, 'an edit of a sheet shows at once (his slider)');
  reset();
  // By the layer's MEAN mix: a mixed deck whose shares move with the level keeps its sizes as the level moves (only a situation moves
  // them), while its flat base follows the mix now.
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const layers = [cleanLayer({ name: 'deck', types: ['cumulus', 'nimbostratus'], shares: [0.5, 0.5], levelShares: [[1, 0.9, 0.7, 0.3, 0.1], [0, 0.1, 0.3, 0.7, 0.9]], cover: [0.4, 0.5, 0.6, 0.8, 0.9], base: 1000, thickness: 3000 } as never, null)];
  const n = packStack(layers, newStackFrame(), stack);
  const mixed = { stack, count: n, drift: null, layers: layers as never };
  S.setSheetBase(ns, S.SK.shapeTile, 20_000);
  S.setSheetBase(ns, S.SK.flatBase, 600);
  SI.level = 2;
  S.stepSheets(mixed);
  const tile2 = S.SHEET_LAYER[0];
  const flat2 = S.SHEET_LAYER[8];
  SI.level = 3;
  S.stepSheets(mixed);
  ok(Object.is(S.SHEET_LAYER[0], tile2) && Object.is(S.SHEET_LAYER[4], tile2) && S.SHEET_LAYER[8] > flat2, `a mixed deck's sizes are blended by its mean mix, so a level step (its shares 0.7/0.3 to 0.3/0.7) moves no size (tile ${tile2} at both, the reference's to the bit), while its flat base follows the mix now (${flat2} to ${S.SHEET_LAYER[8]})`);
  ok(LF === 19, "a layer's numbers: 19");
  reset();
}

// ------------------------------------------------------------------------------------------------ 5. what a situation may hold
{
  reset();
  const cu = S.SHEET_TYPES.indexOf('cumulus');
  const rainWords = S.setSheetChange(cu, S.SIT_RAINING, S.SK.shapeTile, 100);
  const placeOk = S.setSheetChange(cu, S.SIT_RAINING, S.SK.erodeHigh, 0.1);
  const riseWords = S.setSheetChange(cu, S.SITUATIONS.indexOf('afternoon'), S.SK.rise, 1);
  ok(rainWords.length === 1 && placeOk.length === 0 && riseWords.length === 1 && !S.changeHeld(cu, S.SITUATIONS.indexOf('afternoon'), S.SK.rise), 'a per-place situation holds only Carving, Wispy edges and Thickness, and no situation holds Updraft (its rise is the shared seconds times it)');
  // The stretch is a base's alone (in a situation the clouds would race along the axis); the base takes it.
  let stretchTaken = 0;
  for (let s = 0; s < S.SITUATION_COUNT; s++) if (S.setSheetChange(cu, s, S.SK.stretch, 0.5).length === 0 || S.changeHeld(cu, s, S.SK.stretch)) stretchTaken++;
  const baseWords = S.setSheetBase(cu, S.SK.stretch, 0.5);
  ok(stretchTaken === 0 && baseWords.length === 0 && S.baseOf(cu, S.SK.stretch) === 0.5 && S.tuneSheets({ cumulus: { windy: { stretch: 1 } } }).length === 1, "no situation holds the stretch (the console's form says why), a type's base does");
  // After rain moves no slow dial (a size, the swirl, the lean) and every other dial freely; the time of day and the air's others do.
  const ar = S.SIT_AFTER_RAIN;
  ok(S.SITUATIONS[ar] === 'afterRain', "After rain's index");
  let arSlow = 0;
  for (const k of S.SHEET_SLOW_KEYS) if (S.setSheetChange(cu, ar, S.SK[k], 0.1).length === 0) arSlow++;
  const arOther = S.setSheetChange(cu, ar, S.SK.erodeHigh, -0.1).length + S.setSheetChange(cu, ar, S.SK.flatBase, -50).length;
  const others = S.setSheetChange(cu, S.SITUATIONS.indexOf('morning'), S.SK.shapeTile, -1000).length + S.setSheetChange(cu, S.SITUATIONS.indexOf('windy'), S.SK.lean, 0.3).length + S.setSheetChange(cu, S.SITUATIONS.indexOf('humid'), S.SK.detailTile, 200).length;
  ok(arSlow === 0 && arOther === 0 && others === 0, 'After rain refuses every slow dial and takes Wispy edges and Soft base; Morning, Windy and Humid take a size or the lean');
  reset();
}

// ------------------------------------------------------------------------------------------------ 6. the console's form and the line
{
  reset();
  const words = S.tuneSheets({ cumulus: { base: { erodeLow: 0.35 }, evening: { erodeLow: 0.2, erodeHigh: 0.2 } }, nimbostratus: { raining: { density: 0.4 } }, nope: {} });
  const moved = S.sheetsMoved();
  ok(words.length === 1 && JSON.stringify(moved) === JSON.stringify({ cumulus: { base: { erodeLow: 0.35 }, evening: { erodeLow: 0.2, erodeHigh: 0.2 } }, nimbostratus: { raining: { density: 0.4 } } }), `the console's sheets set what they name and the line holds every sheet's moved values, compact (${JSON.stringify(moved)})`);
  S.tuneSheets(moved, true);
  ok(JSON.stringify(S.sheetsMoved()) === JSON.stringify(moved), 'a pasted line stands alone and gives the same sheets back');
  S.tuneSheets({ cumulus: { evening: { erodeHigh: null } } });
  ok(!S.changeHeld(2, S.SITUATIONS.indexOf('evening'), S.SK.erodeHigh) && S.changeHeld(2, S.SITUATIONS.indexOf('evening'), S.SK.erodeLow), "null clears one situation's dial (its clear)");
  S.clearSheet(2);
  ok(!('cumulus' in S.sheetsMoved()) && 'nimbostratus' in S.sheetsMoved(), "a sheet's Defaults clears it alone; Defaults clears every one");
  S.clearSheets();
  ok(S.sheetsAtStart(), 'every sheet at its start');
  reset();
}

// ------------------------------------------------------------------------------------------------ 7. the shape's read: main thread plus card
{
  reset();
  // A lean and a stretch and a size off its base: the card's read (the frame's offset plus the sample's own part) is the shape's place
  // of the world point, whatever the camera (no jump as the camera moves), and the world point read at two cameras is one read. The
  // card's lean and stretch are its own two lines (`cutValueNodes`' `pL` and `pS`), taken from its text and run over stand-in nodes,
  // and its shape read is pinned to read `pS` at the layer's tile (the lanes' `rt` the layer's `lz`).
  const cu = S.SHEET_TYPES.indexOf('cumulus');
  const wi = S.SITUATIONS.indexOf('windy');
  S.setSheetChange(cu, wi, S.SK.lean, 0.4);
  S.setSheetBase(cu, S.SK.stretch, 0.7);
  S.setSheetChange(cu, wi, S.SK.shapeTile, -3000);
  S.setSituationPreview({ windy: 1 }, false);
  const marchText = readFileSync(new URL('../../../src/sky/clouds/cloudMarch.ts', import.meta.url), 'utf8');
  const mL = /const pL = ([^;]+);/.exec(marchText);
  // The quiet re-timing: the stretch is assigned to `pS` (the place as it stands) only where the layer leans or stretches.
  const mS = /pS\.assign\(([^;]+)\);/.exec(marchText);
  ok(!!mL && !!mS && marchText.includes('Q.shape.sample(pS.mul(Q.rt.x).add(ro.xyz)') && /rt: lz, lx, own \}/.test(marchText), "the card's lean (`pL`) and stretch (`pS`) lines are found in its text, its shape read takes `pS` at `rt.x`, and the layer's lanes put its own `lz` in `rt`");
  // The quiet re-timing: the lean and the stretch are worked only where the writer's flag says the layer leans or stretches (over
  // 1.5), the place handed on as it stands elsewhere; and the layer's three vectors are read out of the cut's array only where the
  // flag says it holds lanes of its own (over 0.75), each else the shared number the writer wrote in its place.
  ok(/const pS = vec3\(p\)\.toVar\(`swgCloud\$\{t\}PS`\);\s*If\(Q\.own\.greaterThan\(1\.5\), \(\) => \{\s*const pL = /.test(marchText) && /const lw = vec4\(Q\.rh\.z, Q\.rh\.w, Q\.rk\.z, Q\.rk\.w\)\.toVar\(`swgCloud\$\{t\}Lw`\);\s*const lz = vec4\(Q\.rt\)\.toVar\(`swgCloud\$\{t\}Lz`\);\s*const lx = vec4\(0, 0, 0, 0\)\.toVar\(`swgCloud\$\{t\}Lx`\);\s*If\(own\.greaterThan\(0\.75\), \(\) => \{\s*lw\.assign\(rq\(int\(li\)\.add\(RQ_AT\.lw\)\)\);\s*lz\.assign\(rq\(int\(li\)\.add\(RQ_AT\.lz\)\)\);\s*lx\.assign\(rq\(int\(li\)\.add\(RQ_AT\.lx\)\)\);/.test(marchText) && marchText.includes('return { place, cur, cells: cellsV, sheet, own: rlF.w, skin: skinV };'), "the card leans and stretches only under its layer's flag over 1.5 (the place as it stands elsewhere), and reads the layer's three vectors only under the flag over 0.75 (`rl.w`, the vector the place's sheet flag is read from), each else the shared lanes (`rt`, `rh.zw`, `rk.zw`, no lean)");
  // Stand-in nodes: a scalar and a vector with the shading language's add, sub and mul (a vector times a scalar broadcasts).
  type Num = { v: number; add(b: unknown): Num; sub(b: unknown): Num; mul(b: unknown): Num };
  type Vec = { x: Num; y: Num; z: Num; add(b: unknown): Vec; sub(b: unknown): Vec; mul(b: unknown): Vec };
  const isVec = (b: unknown): b is Vec => typeof b === 'object' && b !== null && 'z' in (b as object);
  const valOf = (b: unknown): number => (typeof b === 'number' ? b : (b as Num).v);
  const num = (v: number): Num => ({
    v,
    add: (b) => num(v + valOf(b)),
    sub: (b) => num(v - valOf(b)),
    mul: (b) => num(v * valOf(b)),
  });
  const vec = (x: Num, y: Num, z: Num): Vec => {
    const op = (b: unknown, f: (a: number, c: number) => number): Vec => (isVec(b) ? vec(num(f(x.v, b.x.v)), num(f(y.v, b.y.v)), num(f(z.v, b.z.v))) : vec(num(f(x.v, valOf(b))), num(f(y.v, valOf(b))), num(f(z.v, valOf(b)))));
    return { x, y, z, add: (b) => op(b, (a, c) => a + c), sub: (b) => op(b, (a, c) => a - c), mul: (b) => op(b, (a, c) => a * c) };
  };
  const vec3 = (a: unknown, b: unknown, c: unknown): Vec => vec(num(valOf(a)), num(valOf(b)), num(valOf(c)));
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const leanOf = new Function('p', 'y', 's0', 'lx', 'vec3', `return ${mL![1]};`) as (p: Vec, y: Num, s0: { x: Num }, lx: Record<string, Num>, v3: typeof vec3) => Vec;
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const stretchOf = new Function('pL', 'lx', 'vec3', `return ${mS![1]};`) as (pL: Vec, lx: Record<string, Num>, v3: typeof vec3) => Vec;
  CLOUD_SCALE[0] = 0.73;
  CLOUD_SCALE[1] = 12.5;
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const layers = [cleanLayer({ name: 'a', types: ['cumulus'], cover: [0.4, 0.4, 0.4, 0.4, 0.4], base: 1000, turn: 17 } as never, null)];
  const n = packStack(layers, newStackFrame(), stack);
  stack[14] = 6.5;
  stack[15] = -3.25;
  const drift = new Float64Array(CLOUD_LAYER_MAX * 4);
  drift[0] = 123_456_789.25;
  drift[1] = -98_765_432.5;
  const feed = { stack, count: n, drift, layers: layers as never, seconds: 1_795_990_000.37 };
  // (The card's writer reads the march's feed: pointed at this layer too.)
  CLOUD_FEED.stack = stack;
  CLOUD_FEED.count = n;
  CLOUD_FEED.drift = drift;
  CLOUD_FEED.layers = layers as never;
  CLOUD_FEED.seconds = feed.seconds;
  const frame = new Float64Array(RECIPE_FRAME_FLOATS);
  const uvw = new Float64Array(3);
  const L = S.SHEET_LAYER;
  let worst = 0;
  const fr = (x: number): number => x - Math.floor(x);
  for (const cam of [[100.5, 2000.25, -50.75], [9_000.5, 1_500.5, 4_400.25]]) {
    recipeFrameInto(feed, { x: cam[0], y: cam[1], z: cam[2] }, frame);
    writeRecipeFrame({ x: cam[0], y: cam[1], z: cam[2] });
    const st = Math.max(L[0], 1) * CLOUD_SCALE[0];
    const lx = RECIPE_U.lx[0];
    for (const pw of [[300.5, 1800.25, 700.5], [-2_000.25, 2_600.5, -4_100.75], [12_000.5, 1_200.5, 300.25]]) {
      // The card's: p the place from the camera, leaned, then stretched (its own two lines, run), over the tile, plus the frame's offsets.
      const p = vec3(pw[0] - cam[0], pw[1] - cam[1], pw[2] - cam[2]);
      const lxN = { x: num(lx.x), y: num(lx.y), z: num(lx.z), w: num(lx.w) };
      const pL = leanOf(p, num(pw[1]), { x: num(stack[0]) }, lxN, vec3);
      const pS = stretchOf(pL, lxN, vec3);
      const ps = [pS.x.v, pS.y.v, pS.z.v];
      const card = [fr(ps[0] / st + frame[0]), fr(ps[1] / st + frame[1]), fr(ps[2] / st + frame[2])];
      recipeShapeAtInto(stack, drift, feed.seconds, 0, pw[0], pw[1], pw[2], uvw);
      for (let k = 0; k < 3; k++) {
        const e = Math.abs(card[k] - uvw[k]);
        worst = Math.max(worst, Math.min(e, 1 - e));
      }
    }
  }
  ok(worst < 1e-6, `with a lean, a stretch and a size off its base, the card's read (the frame's offsets plus the sample's own leaned and stretched part) is the world point's own at either camera (worst ${worst.toExponential(2)} of a tile)`);
  ok(RECIPE_U.lx[0].x !== 0 && RECIPE_U.lx[0].z !== 0 && L[13] > 0 && Object.is(L[13], L[18]), "the windy layer leans, and its stretch (a base's alone) is the drift's reference to the bit, so its clouds ride the wind");
  // The quiet re-timing: the writer's lanes flag says so (2: lanes of its own, leaning and stretching); a size moved with no lean or
  // stretch is 1 (its lanes read, no lean or stretch worked).
  const flagLean = RECIPE_U.rl[0].w;
  S.setSheetChange(cu, wi, S.SK.lean, 0);
  S.setSheetBase(cu, S.SK.stretch, 0);
  // (The writer steps the sheets through the march's feed, pointed at this layer above.)
  writeRecipeFrame({ x: 100.5, y: 2000.25, z: -50.75 });
  const flagSize = RECIPE_U.rl[0].w;
  const lxNone = RECIPE_U.lx[0].x === 0 && RECIPE_U.lx[0].y === 0 && RECIPE_U.lx[0].z === 0 && RECIPE_U.lx[0].w === 0;
  ok(flagLean === 2 && flagSize === 1 && lxNone && RECIPE_U.lz[0].x !== RECIPE_U.rt.x, `the layers' lanes flag (rl.w): 2 for the leaning, stretching windy layer, 1 for it with only its size moved (its own tile, no lean or stretch) (${flagLean}, ${flagSize})`);
  // The card's own lines answer for what they read: a lean of nought and a stretch of nought leave the place to the bit.
  const p0 = vec3(123.25, -45.5, 678.75);
  const zero = { x: num(0), y: num(0), z: num(0), w: num(0) };
  const s0 = stretchOf(leanOf(p0, num(2000.5), { x: num(1000) }, zero, vec3), zero, vec3);
  ok(s0.x.v === 123.25 && s0.y.v === -45.5 && s0.z.v === 678.75, "with no lean and no stretch the card's two lines hand the place on to the bit");
  CLOUD_SCALE[0] = 1;
  CLOUD_SCALE[1] = 0;
  reset();
}

// ------------------------------------------------------------------------------------------------ 8. the brief's example: Evening on cumulus
{
  reset();
  const cu = S.SHEET_TYPES.indexOf('cumulus');
  const ev = S.SITUATIONS.indexOf('evening');
  S.setSheetChange(cu, ev, S.SK.erodeLow, 0.2);
  S.setSheetChange(cu, ev, S.SK.erodeHigh, 0.2);
  S.setSituationPreview({}, true);
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const layers = [cleanLayer({ name: 'a', types: ['cumulus'], cover: [0.4, 0.4, 0.4, 0.4, 0.4], base: 1000 } as never, null)];
  CLOUD_FEED.stack = stack;
  CLOUD_FEED.count = packStack(layers, newStackFrame(), stack);
  CLOUD_FEED.layers = layers as never;
  const at = (hour: number): number[] => {
    SI.hour = hour;
    writeRecipeFrame({ x: 0.5, y: 0.5, z: 0.5 });
    const c = CLOUD_TYPES.indexOf('cumulus');
    return [RECIPE_U.re.x + RECIPE_U.tp[c].x, RECIPE_U.re.y + RECIPE_U.tp[c].y, RECIPE_U.tp[CLOUD_TYPES.indexOf('stratus')].x];
  };
  const noon = at(12);
  const eve = at(S.SHEET_TUNE.eveningAt);
  const half = at(S.SHEET_TUNE.eveningAt - S.SHEET_TUNE.eveningWidth / 2);
  ok(noon[0] === RECIPE_START.erodeLow && noon[1] === RECIPE_START.erodeHigh, `at midday cumulus reads today's Carving and Wispy edges (${noon[0]}, ${noon[1]})`);
  ok(Math.abs(eve[0] - (RECIPE_START.erodeLow + 0.2)) < 1e-12 && Math.abs(eve[1] - (RECIPE_START.erodeHigh + 0.2)) < 1e-12 && eve[2] === 0, `at the evening's middle (${S.SHEET_TUNE.eveningAt} h) cumulus reads Carving ${eve[0].toFixed(3)} and Wispy edges ${eve[1].toFixed(3)} (+0.2 each), stratus its own`);
  ok(Math.abs(half[0] - (RECIPE_START.erodeLow + 0.1)) < 1e-12, `half a half width before it, half the change (${half[0].toFixed(3)})`);
  reset();
}

// ------------------------------------------------------------------------------------------------ 9. After rain through the game's run
{
  reset();
  // The run's own frame on a world (no weather rows in node: its rain is the clouds' wet ramp past its middle), stepped through
  // the shared clock as the game steps it.
  const I = CLOUD_IN;
  const run = CLOUD_RUN;
  I.tau = 1_795_988_000.5;
  I.dayTime = 0.55;
  I.daySeconds = 7716;
  I.camX = 1200.5;
  I.camZ = -3400.5;
  I.wFollow = 1;
  run.attach({ planetId: 'naboo', packId: 'naboo', weights: climateFor('naboo', 5), groundY: 12.5, renderer: null });
  const step0 = Math.floor(I.tau / STEP_SECONDS);
  const wetAt = (k: number): number => {
    I.tau = k * STEP_SECONDS + 120.5;
    run.frame();
    return SI.wetNow;
  };
  // A rain's start (dry, then wet) and its end (wet, then dry), each settled two minutes into its step.
  let on = -1;
  let off = -1;
  let prev = wetAt(step0);
  for (let k = step0 + 1; k < step0 + 4000 && (on < 0 || off < 0); k++) {
    const w = wetAt(k);
    if (on < 0 && prev === 0 && w === 1) on = k;
    if (on >= 0 && off < 0 && prev === 1 && w === 0) off = k;
    prev = w;
  }
  ok(on > 0 && off > on, `the schedule rains and clears within the walk (start ${on}, end ${off})`);
  // Across each, one-second frames: After rain never jumps (the level's 40 s ease is its fastest), is nought while it rains, and comes
  // in from nought at the end.
  const across = (k: number, from: number, to: number): { most: number; wetMost: number; first: number; at40: number } => {
    let last = Number.NaN;
    let most = 0;
    let wetMost = 0;
    let first = Number.NaN;
    let at40 = Number.NaN;
    for (let t = from; t <= to; t++) {
      I.tau = k * STEP_SECONDS + t + 0.5;
      run.frame();
      const a = S.SHEET_STRENGTH.liveNow[6];
      if (last === last) most = Math.max(most, Math.abs(a - last));
      if (SI.wetNow === 1) wetMost = Math.max(wetMost, a);
      if (t === 0) first = a;
      if (t === 41) at40 = a;
      last = a;
    }
    return { most, wetMost, first, at40 };
  };
  const a = across(on, -20, 120);
  ok(a.most <= 1 / 40 + 1e-9 && a.wetMost === 0, `as rain starts After rain never jumps (at most ${a.most.toFixed(4)} a second, the level's ease 1/40) and is nought while the level rains (before the fix it jumped to 0.84 at once and held 0.16 through a level-3 rain)`);
  const b = across(off, -20, 120);
  const fade = S.SHEET_TUNE.afterSpan;
  ok(b.most <= 1 / 40 + 1e-9 && b.first <= 1 / 40 + 1e-9 && b.at40 > 0.99, `as rain ends it comes in from nought over the level's ease (${b.first.toFixed(4)} at the end, ${b.at40.toFixed(4)} 41 s on, at most ${b.most.toFixed(4)} a second)`);
  I.tau = off * STEP_SECONDS + fade + 1.5;
  run.frame();
  ok(S.SHEET_STRENGTH.liveNow[6] === 0 || SI.wetNow > 0, "and is gone once its span has passed (or rain came back)");
  ok(S.SHEET_STRENGTH.liveSlow[6] === 0, 'After rain is never a slow strength');
  reset();
}

// ------------------------------------------------------------------------------------------------ 10. the slow level through the run
{
  reset();
  const I = CLOUD_IN;
  const run = CLOUD_RUN;
  I.wFollow = 1;
  I.daySeconds = 7716;
  // The schedule's own level in closed form at any moment (a second schedule of the same world), averaged by brute force.
  const S2 = new CloudSchedule();
  S2.setWorld(run.drift.sched.seed, run.drift.sched.weights);
  const levelAt = (t: number): number => {
    S2.tau = t;
    S2.at();
    return S2.level;
  };
  const step0 = Math.floor(1_795_988_000.5 / STEP_SECONDS);
  let worst = 0;
  let rateWorst = 0;
  const span = (S.SHEET_TUNE.sizeEase * I.daySeconds) / 1440;
  for (let j = 0; j < 24; j++) {
    const tau = (step0 + 300 + j * 5) * STEP_SECONDS + 41.25 * j + 0.5;
    I.tau = tau;
    run.frame();
    const got = SI.levelSlow;
    let sum = 0;
    const n = Math.round(span * 4);
    for (let i = 0; i < n; i++) sum += levelAt(tau - span + ((i + 0.5) * span) / n);
    worst = Math.max(worst, Math.abs(sum / n - got));
    // A second on: the slow level moves by the level's change across the span over the span (the box's own rule), never faster.
    I.tau = tau + 1;
    run.frame();
    // (The second's two ends by the trapezoid: within a second the level is a line but for one kink of its 40 s ease, whose error over
    // the span is under 5e-6.)
    const bound = (Math.abs(levelAt(tau) - levelAt(tau - span)) + Math.abs(levelAt(tau + 1) - levelAt(tau + 1 - span))) / 2 / span + 1e-5;
    rateWorst = Math.max(rateWorst, Math.abs(SI.levelSlow - got) - bound);
  }
  ok(worst < 1e-5 && rateWorst <= 0, `the slow level is the schedule's own level averaged over sizeEase game minutes (${span.toFixed(1)} s): against a brute-force average of the closed form, worst ${worst.toExponential(2)}; and it moves by the level's change across the span over the span, no faster`);
  // No history: a fresh run attached at the same moment has the same slow level, wind and layers' numbers to the bit as one walked
  // there through thousands of frames, with a Windy size and a Humid lean moved.
  const cu = S.SHEET_TYPES.indexOf('cumulus');
  S.setSheetChange(cu, S.SITUATIONS.indexOf('windy'), S.SK.shapeTile, -3000);
  S.setSheetChange(cu, S.SITUATIONS.indexOf('humid'), S.SK.lean, 0.5);
  run.worldMoist = 0.2;
  const tau1 = (step0 + 500) * STEP_SECONDS + 133.75;
  for (let t = tau1 - 2400; t < tau1; t += 7.3) {
    I.tau = t;
    run.frame();
  }
  I.tau = tau1;
  run.frame();
  const walked = [SI.levelSlow, SI.windSlow, ...Array.from(S.SHEET_LAYER)];
  const fresh = new CloudRun();
  fresh.attach({ planetId: 'naboo', packId: 'naboo', weights: climateFor('naboo', 5), groundY: 12.5, renderer: null });
  fresh.worldMoist = 0.2;
  I.tau = tau1;
  fresh.frame();
  const anew = [SI.levelSlow, SI.windSlow, ...Array.from(S.SHEET_LAYER)];
  ok(walked.every((v, i) => Object.is(v, anew[i])), `a run walked to a moment and a fresh one asked it at once have the same slow level (${walked[0].toFixed(4)}), wind and layers' numbers to the bit: every player the same`);
  // A level held on this machine is taken as it stands.
  run.holdLevel(3.5);
  run.holdNow();
  I.tau = tau1 + 0.25;
  run.frame();
  ok(SI.levelSlow === 3.5, "a level held on this machine is the slow level as it stands (this browser's own, as the hold is)");
  run.holdLevel(null);
  reset();
}

void RECIPE_LAYER_FLOATS;
void CLOUD_LAYER_VEC4;
console.log(`\ncloudTypeSheets: ${checks} checks passed`);
