// Each low type's sheet by situation (pass 3's shape rebuild, step 2, part B: `src/sky/clouds/cloudSheets.ts`), run on the game's own
// functions: the base sheets are today's values to the bit (and so is every lane the card reads of them), the blend is the base plus
// each situation's change by its strength, each strength function at its ends, the per-layer ease, the refusals, the console's form
// and its paste-back line, the shape's read split between the main thread and the card (lean and stretch), and the brief's example
// (Evening with Carving +0.2 and Wispy edges +0.2 on cumulus) at an evening hour against midday. The frame's allocation is the
// allocation suites' (`cloudAllocOwn.ts`, `cloudRecipeAllocOwn.ts`, `cloudMarchAllocOwn.ts`, each with a sheet moved).
import assert from 'node:assert/strict';
import { CLOUD_LAYER_MAX, CLOUD_TYPES, CLOUD_TYPE_COUNT, CLOUD_LAYER_VEC4, cleanLayer, packStack, newStackFrame, CLOUD_STACK_FLOATS } from '../../../src/sky/clouds/cloudLayers.ts';
import { RECIPE_START, RECIPE_TUNE, RECIPE_RANGE, RECIPE_CURVE_KEYS, recipeFrameInto, recipeShapeAtInto, RECIPE_FRAME_FLOATS, RECIPE_LAYER_FLOATS } from '../../../src/sky/clouds/cloudRecipe.ts';
import { RECIPE_U, writeRecipeFrame } from '../../../src/sky/clouds/cloudRecipeGpu.ts';
import { CLOUD_FEED } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_SCALE } from '../../../src/sky/clouds/cloudScale.ts';
import * as S from '../../../src/sky/clouds/cloudSheets.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
};
const T0 = { ...RECIPE_TUNE };
const reset = (): void => {
  S.clearSheets();
  S.setSituationPreview({}, true);
  Object.assign(S.SHEET_TUNE, S.SHEET_TUNE_START);
  Object.assign(RECIPE_TUNE, T0);
  S.snapSheets();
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
  ok(S.SHEET_TYPES.length === 6 && S.SHEET_TYPES.every((t) => (CLOUD_TYPES as readonly string[]).includes(t)), 'six low types have a sheet (stratus, stratocumulus, cumulus, towering, cumulonimbus, nimbostratus)');
  ok(CLOUD_TYPES.every((t, i) => (S.SHEET_TYPES as readonly string[]).includes(t) ? S.SHEET_TYPES[S.SHEET_OF_TYPE[i]] === t : S.SHEET_OF_TYPE[i] === 1), "an alto or cirro type in a low layer reads stratocumulus's sheet, as it reads its curve");
  let bad = 0;
  for (let t = 0; t < S.SHEET_TYPE_COUNT; t++) {
    for (let k = 0; k < S.SHEET_KEY_COUNT; k++) {
      const key = S.SHEET_KEYS[k];
      const want = key === 'from' ? RECIPE_START[RECIPE_CURVE_KEYS[S.SHEET_TYPES[t]][0]] : key === 'to' ? RECIPE_START[RECIPE_CURVE_KEYS[S.SHEET_TYPES[t]][1]] : key === 'lean' || key === 'stretch' ? 0 : RECIPE_START[key as keyof typeof RECIPE_START];
      if (!Object.is(S.baseOf(t, k), want)) bad++;
    }
  }
  ok(bad === 0, `every sheet's base is today's value to the bit (the cut's start, each type's own curve, no lean or stretch; ${bad} differ)`);
  // With strengths at every situation and every sheet empty, the values are the base to the bit.
  S.setSituationPreview(Object.fromEntries(S.SITUATIONS.map((s) => [s, 0.77])), false);
  stepAt(19.3, 1000.5);
  let vbad = 0;
  for (let i = 0; i < S.SHEET_VALUE.length; i++) if (!Object.is(S.SHEET_VALUE[i], S.SHEET_BASE[i])) vbad++;
  ok(vbad === 0, `with every situation at 0.77 and every sheet empty, every value is its base to the bit (${vbad} differ)`);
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
    const [a, b] = RECIPE_CURVE_KEYS[CLOUD_TYPES[c]];
    if (!(Object.is(U.rc[c].x, RECIPE_START[a]) && Object.is(U.rc[c].y, RECIPE_START[b]))) lbad++;
  }
  ok(lbad === 0 && U.rk.x === RECIPE_START.anvil && U.rk.y === RECIPE_START.anvilDepth, `at the base sheets every lane the card reads of them is today's: each layer's tiles rt's, its flat base, dense from and wet dials rh's and rk's, no lean or stretch, no type's own Carving, Wispy edges or Thickness apart, no Raining change, every curve the cut's, the anvil cumulonimbus's = the shared (${lbad} differ)`);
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
  ok(S.rainingStrengthOf(T.rainFrom) === 0 && S.rainingStrengthOf(T.rainFull) === 1 && S.rainingStrengthOf(0) === 0 && S.rainingStrengthOf(1) === 1, "Raining rises from its floor to whole at its full wetness (the place's own, on the card)");
  S.lifeStrengthsInto(out);
  ok(out[S.SIT_GROWING] === 0 && out[S.SIT_DYING] === 0, 'Growing and Dying are nought in play until step 3 gives each storm an age');
  reset();
}

// ------------------------------------------------------------------------------------------------ 4. the per-layer ease
{
  reset();
  const cu = S.SHEET_TYPES.indexOf('cumulus');
  const ev = S.SITUATIONS.indexOf('evening');
  S.setSheetChange(cu, ev, S.SK.shapeTile, -6000);
  S.setSituationPreview({}, true);
  const feed = { stack: null, count: 0, drift: null };
  const LF = S.LAYER_FLOATS;
  // Snapped at noon (the edit moved the version), then the clock walked into the evening: the size eases toward its target.
  SI.hour = 12;
  SI.tau = 50_000.5;
  S.stepSheets(feed);
  const noon = S.SHEET_LAYER[0];
  const tauE = S.SHEET_TUNE.sizeEase * (SI.daySeconds / 1440);
  SI.hour = S.SHEET_TUNE.eveningAt;
  let tt = SI.tau;
  for (let i = 0; i < 200; i++) {
    tt += tauE / 200;
    SI.tau = tt;
    S.stepSheets(feed);
  }
  const want = RECIPE_START.shapeTile - 6000;
  const got = S.SHEET_LAYER[0];
  const share = (noon - got) / (noon - want);
  ok(noon === RECIPE_START.shapeTile && Math.abs(share - (1 - Math.exp(-1))) < 1e-9, `a size a situation changes eases toward its target over sizeEase game minutes: after one ease ${(100 * share).toFixed(2)}% of the way (1 - 1/e), never at once`);
  ok(S.SHEET_LAYER[4] === RECIPE_START.shapeTile, "the layer's base tile (the drift's reference) stands at its base sheets whatever the situations");
  S.setSheetChange(cu, ev, S.SK.shapeTile, -6000);
  SI.tau = tt + 0.5;
  S.stepSheets(feed);
  ok(S.SHEET_LAYER[0] === want, 'an edit of any sheet snaps the eased dials to their targets (his slider shows at once)');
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
  // of the world point, whatever the camera (no jump as the camera moves), and the world point read at two cameras is one read.
  const cu = S.SHEET_TYPES.indexOf('cumulus');
  const wi = S.SITUATIONS.indexOf('windy');
  S.setSheetChange(cu, wi, S.SK.lean, 0.4);
  S.setSheetChange(cu, wi, S.SK.stretch, 0.7);
  S.setSheetChange(cu, wi, S.SK.shapeTile, -3000);
  S.setSituationPreview({ windy: 1 }, false);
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
      // The card's: p the place from the camera, leaned, then stretched, over the tile, plus the frame's offsets.
      const p = [pw[0] - cam[0], pw[1] - cam[1], pw[2] - cam[2]];
      const h = pw[1] - stack[0];
      const pl = [p[0] - lx.x * h, p[1], p[2] - lx.y * h];
      const d = pl[0] * lx.z + pl[2] * lx.w;
      const ps = [pl[0] - lx.z * d, pl[1], pl[2] - lx.w * d];
      const card = [fr(ps[0] / st + frame[0]), fr(ps[1] / st + frame[1]), fr(ps[2] / st + frame[2])];
      recipeShapeAtInto(stack, drift, feed.seconds, 0, pw[0], pw[1], pw[2], uvw);
      for (let k = 0; k < 3; k++) {
        const e = Math.abs(card[k] - uvw[k]);
        worst = Math.max(worst, Math.min(e, 1 - e));
      }
    }
  }
  ok(worst < 1e-6, `with a lean, a stretch and a size off its base, the card's read (the frame's offsets plus the sample's own leaned and stretched part) is the world point's own at either camera (worst ${worst.toExponential(2)} of a tile)`);
  ok(RECIPE_U.lx[0].x !== 0 && RECIPE_U.lx[0].z !== 0 && L[13] > 0 && L[18] === 0, "the windy layer leans and stretches now; its base stretch (the drift's reference) stays nought");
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

void RECIPE_LAYER_FLOATS;
void CLOUD_LAYER_VEC4;
console.log(`\ncloudTypeSheets: ${checks} checks passed`);
