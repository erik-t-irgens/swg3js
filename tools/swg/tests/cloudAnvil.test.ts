// Storm life and the anvil, parts 5 and 6 and his notes of 4 December (pass 3's shape rebuild, step 3; the brief
// `A:\swg3js\port\pass3-design\shape-rebuild\storm-life.md`): the anvil, its skin, the broad base and the ring of cumulus. Every check
// runs the game's own code. (The anchor against the build before, Storms off and Storms on with no storm near, is held by
// `cloudStormAnchor.test.ts` and `cloudStormLife.test.ts`, which load the base's modules out of git.)
//   1. the slice's anvil: the card's rule (`stormAnvilOf`, which the map's compute calls over nodes) and the twin's own in line are one
//      rule; a stood storm's egg through its life against the dials (none before its top meets the ceiling, its across, downwind and
//      upwind reach, grown in over "Anvil grows in" and faded as it lingers, its axis fixed after the ceiling moment);
//   2. the cut: the flare's radius at a height against h to the power "Flare toward the top"; the lid to the metre under the ceiling
//      outside the dome; the overshoot's dome under the layer's storm top in every gate; the lower of the two thresholds keeps more Cover
//      more cloud;
//   3. the skin: with its dials at the tower's own numbers ("Anvil carving" and "Anvil wispy edges" the tower's, "Anvil streaks" 1) every
//      number the density reads is part 5's to the bit; one world point's stretched read held still as the camera crosses texels;
//   4. the broad base and the ring: the base wider than the core by "Base width", its top a share "Base height" of the storm's; the ring's
//      feeders at the ring's distance, born and gone on the storm's clock; their rain a share of the core's; the heaps between storms;
//   5. the card's wiring as text where only the card holds it.
//
// Run: node tools/swg/tests/cloudAnvil.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { CLOUD_SCALE } from '../../../src/sky/clouds/cloudScale.ts';
import { CLOUD_LAYER_VEC4, cleanLayer } from '../../../src/sky/clouds/cloudLayers.ts';
import { SHAPE_NUM } from '../../../src/sky/clouds/cloudShape.ts';
import { STORM_ANVIL, STORM_LAYERS, STORM_SPEED_LIFE, STORM_START, STORM_STRETCH_KM, STORM_TUNE } from '../../../src/sky/clouds/cloudStorm.ts';
import { READ_IN, READ_LIFE, READ_OUT, READ_TWO, TEXEL_IN, TEXEL_LIFE, TEXEL_OUT, TEXEL_TWO, stormAnvilFrame, stormAnvilNumOf, stormAnvilOf, stormReadKept, stormTexelKept, STORM_SLICE_TEXEL } from '../../../src/sky/clouds/cloudStormSlice.ts';
import { STORM_STAND, STORM_STATE, STORM_TABLE, stormSlotRecord } from '../../../src/sky/clouds/cloudStormTable.ts';
import { CLOUD_IN, CLOUD_RUN, cloudsDebug } from '../../../src/sky/clouds/cloudRun.ts';
import { RECIPE_TUNE, newRecipePlace, recipeAnvilOf, recipeCutFrameOf, recipeCutOf, recipeCutWiredOf, recipeDetailOf, type RecipeLook } from '../../../src/sky/clouds/cloudRecipe.ts';
import { RECIPE_U, RQ_AT, writeRecipeFrame } from '../../../src/sky/clouds/cloudRecipeGpu.ts';
import { SHEET_KEY_COUNT, SHEET_STORM, SHEET_VALUE, SK, setSheetBase, STORM_ANVIL_KEYS } from '../../../src/sky/clouds/cloudSheets.ts';
import { cloudStartFor, heapsLaid, STORM_DECK_NAME } from '../../../src/sky/clouds/cloudClimate.ts';
import { climateFor } from '../../../src/world/weatherSchedule.ts';
import { RainPlace, rainAtCamera } from '../../../src/sky/clouds/cloudRain.ts';
import { CLOUD_MAP_TUNE } from '../../../src/sky/clouds/cloudMap.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');
const V = CLOUD_LAYER_VEC4 * 4;
const GY = 12.5;
let seed = 0x0a5e;
const rnd = (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const T = STORM_TUNE;
const r = CLOUD_RUN as Any;
const I = CLOUD_IN as Any;
const setIn = (tau: number, cam: number[]): void => {
  I.tau = tau;
  I.dayTime = 0.55;
  I.camX = cam[0];
  I.camY = cam[1];
  I.camZ = cam[2];
  I.wFollow = 1;
};
CLOUD_SCALE[0] = 1;
setIn(1_796_000_000.5, [100.5, 2000, -300.25]);
r.attach({ planetId: 'dantooine', packId: 'dantooine', weights: climateFor('dantooine', 5), groundY: GY, renderer: null });
r.holdLevel(0);
r.holdNow();
r.frame();
/** A storm stood at `at` (world x, z) at `age` on the low deck, a frame run, its record (its place from the camera, ceiling share, axis). */
const stand = (at: number[], age: number): Any => {
  cloudsDebug({ storm: { at, age } } as never);
  r.frame();
  const side = STORM_STATE.side[0];
  return stormSlotRecord(0, Math.floor(STORM_STAND[2] / side), Math.floor(STORM_STAND[3] / side), 0);
};
/** The twin's texel at a place `x`, `z` metres from the camera in the low deck. */
const texelAt = (x: number, z: number): void => {
  TEXEL_IN[0] = 0;
  TEXEL_IN[1] = x;
  TEXEL_IN[2] = z;
  stormTexelKept();
};
const parts = (): { g: number; r: number; s: number } => {
  const s = T.grow + T.rainOut + T.linger;
  return { g: T.grow / s, r: T.rainOut / s, s };
};

// ---------------------------------------------------------------------------------------------- 1. the slice's anvil
{
  stand([I.camX, I.camZ], 0.3);
  let worst = 0;
  const C = stormAnvilFrame();
  for (let k = 0; k < 4000; k++) {
    const ang = rnd() * 2 * Math.PI;
    const a = [(rnd() - 0.5) * 160000, (rnd() - 0.5) * 160000, rnd() * 1.05 - 0.02, rnd() < 0.15 ? 2 : rnd() * 0.4, 0.7 + rnd() * 0.6, Math.cos(ang), Math.sin(ang), 0.1 + rnd() * 0.6, 1 / (0.01 + rnd() * 0.4)] as const;
    const c = stormAnvilOf(SHAPE_NUM, ...a, C, {} as Any) as Any;
    const t = stormAnvilNumOf(...a) as Any;
    worst = Math.max(worst, Math.abs(c.egg - t.egg), Math.abs(c.lift - t.lift) / 1000, Math.abs(c.under - t.under), Math.abs(c.sx - t.sx) / 1e5, Math.abs(c.sz - t.sz) / 1e5);
  }
  ok(worst < 1e-12, `the card's anvil rule (\`stormAnvilOf\`, the map's compute's over nodes) and the twin's own in line are one rule over 4,000 storms and texels (worst ${worst.toExponential(1)})`);

  // A storm stood at the camera: its egg against the dials through its life.
  const { g, r: rr } = parts();
  const life = T.life * 60;
  const kS = STORM_SPEED_LIFE / T.life;
  const rec0 = stand([I.camX, I.camZ], 0.01);
  const cs = rec0.ceilShare as number;
  const lines: string[] = [];
  let eggBad = 0;
  let axes = new Set<string>();
  for (const age of [cs * 0.5, cs + 0.02, cs + 0.1, g, g + 0.5 * rr, g + rr + 0.1, 0.97]) {
    const rec = stand([I.camX, I.camZ], age);
    axes.add(`${rec.ax.toFixed(6)},${rec.az.toFixed(6)}`);
    const x0 = rec.relX as number;
    const z0 = rec.relZ as number;
    const tp = Math.max(age - cs, 0);
    const R = CLOUD_SCALE[0] * (500 * T.width + T.spread * kS * tp * life);
    const down = R + CLOUD_SCALE[0] * T.stream * kS * tp * life;
    const up = Math.max(T.upwind * rec.strength * down, 1);
    const at = (along: number, across: number): number => {
      texelAt(x0 + rec.ax * along - rec.az * across, z0 + rec.az * along + rec.ax * across);
      return TEXEL_OUT[0];
    };
    const core = at(0, 0);
    if (age < cs) {
      if (core !== 0 || at(5000, 0) !== 0) eggBad++;
      lines.push(`${age.toFixed(3)}: none (its top under the ceiling)`);
      continue;
    }
    // Inside each reach by 2% an egg, outside by 2% none (the largest over the storms: this one alone stands in its window).
    const inside = [at(0.98 * down, 0), at(0, 0.98 * R), at(0, -0.98 * R), at(-0.98 * up, 0)];
    const outside = [at(1.02 * down, 0), at(0, 1.02 * R), at(0, -1.02 * R), at(-1.02 * up, 0)];
    if (!(inside.every((e) => e > 0 || core === 0) && outside.every((e) => e === 0))) eggBad++;
    lines.push(`${age.toFixed(3)}: core ${core.toFixed(3)}, across ${(R / 1000).toFixed(1)} km, downwind ${(down / 1000).toFixed(1)} km, upwind ${(up / 1000).toFixed(1)} km`);
  }
  console.log(`info a stood storm's egg on Dantooine's low deck (its top meeting the ceiling at ${cs.toFixed(3)} of its life): ${lines.join('; ')}`);
  ok(eggBad === 0, `a storm's egg is nought until its top meets its ceiling, then reaches across half "Storm width" plus "Anvil spread speed" times the time since, downwind that plus "Anvil streams downwind" times it, upwind "Anvil upwind" times its strength times the downwind length (each within 2%)`);
  ok(axes.size === 1, `its axis is fixed for its life (one axis at seven ages)`);
  // Its presence: grown in over "Anvil grows in", faded over lingering by "Anvil fades as it lingers".
  const half = stand([I.camX, I.camZ], cs + 0.5 * T.anvilIn);
  texelAt(half.relX, half.relZ);
  const eHalf = TEXEL_OUT[0];
  const keepFade = T.anvilFade;
  const late = g + rr + 0.999 * (1 - g - rr);
  const lateRec = stand([I.camX, I.camZ], late);
  texelAt(lateRec.relX, lateRec.relZ);
  const eLate = TEXEL_OUT[0];
  T.anvilFade = 0;
  stand([I.camX, I.camZ], late);
  texelAt(lateRec.relX, lateRec.relZ);
  const eKept = TEXEL_OUT[0];
  T.anvilFade = keepFade;
  ok(Math.abs(eHalf - 0.5) < 1e-6 && eLate < 0.01 && eKept > 0.99, `its presence at its core: half at half of "Anvil grows in" (${eHalf.toFixed(4)}), all but gone at the end of lingering at "Anvil fades as it lingers" 1 (${eLate.toFixed(4)}), whole there at 0 (${eKept.toFixed(4)})`);
}

// ---------------------------------------------------------------------------------------------- 2. the cut
{
  const ceil = 12000;
  const depth = 4000;
  const neck = ceil - depth;
  let flareBad = 0;
  const rows: string[] = [];
  for (const p of [1, 2.5, 5]) {
    const ra = { x: ceil, y: depth, z: p, w: 0.001 };
    const rb = { x: 300, y: 0.3, z: 0.1, w: 0.5 };
    const out: Any = {};
    const row: string[] = [];
    for (const egg of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      // The lowest height in the band where the flare passes, against h = (1 - egg)^(1 / p), on a metre's grid.
      let first = -1;
      for (let m = 0; m <= depth; m++) {
        recipeAnvilOf(SHAPE_NUM, neck + m, 0, 1, egg, ra as never, rb as never, out);
        if (out.A > 0) {
          first = m / depth;
          break;
        }
      }
      const want = Math.pow(1 - egg, 1 / p);
      if (!(Math.abs(first - want) <= 1.5 / depth)) flareBad++;
      row.push(`${egg}: ${(first * depth).toFixed(0)} m (${(want * depth).toFixed(0)})`);
    }
    rows.push(`p ${p}: ${row.join(', ')}`);
  }
  ok(flareBad === 0, `the flare passes at a height h of the band where the egg is over 1 - h to the power "Flare toward the top" (to a metre and a half, softness nought): ${rows.join('; ')}`);
  // The lid: outside the dome (the column's top under the ceiling) the anvil closes over "Soft lid" metres under the ceiling, to the metre.
  const ra = { x: ceil, y: depth, z: 2.5, w: 0.05 };
  const rb = { x: 300, y: 0.3, z: 0.1, w: 0.5 };
  const out: Any = {};
  let lidBad = 0;
  for (let m = -50; m <= 400; m += 1) {
    const y = ceil - m;
    recipeAnvilOf(SHAPE_NUM, y, 900, 9000, 1, ra as never, rb as never, out);
    const want = Math.min(Math.max(m / 300, 0), 1);
    if (!(Math.abs(out.A - want) < 1e-9)) lidBad++;
  }
  recipeAnvilOf(SHAPE_NUM, ceil + 600, 900, ceil + 800 - 900, 1, ra as never, rb as never, out);
  const domeLid = out.lidTop;
  ok(lidBad === 0 && domeLid === ceil + 800, `the lid: the anvil's share falls from whole to nought over the last "Soft lid" (300 m) under the ceiling and is nought over it, to the metre, outside the dome; over a mature core's dome the lid is its column's top (${domeLid - ceil} m over the ceiling)`);
  // The dome under the layer's storm top in every gate: the strongest storm's dome at the ceiling stands at or under the top.
  stand([I.camX, I.camZ], 0.3);
  let worst = -Infinity;
  for (let s = 0; s < STORM_TABLE.length / 8; s++) if (STORM_TABLE[s * 8 + 2] >= 0) worst = Math.max(worst, STORM_TABLE[s * 8 + 3]);
  const topL = STORM_LAYERS[3];
  const over = CLOUD_SCALE[0] * STORM_ANVIL[0];
  const strongest = 1 + T.differ;
  ok(worst <= strongest + 1e-6 && Math.abs(topL - (STORM_LAYERS[1] + over * strongest)) < 0.01, `the overshoot's dome stands under the layer's storm top in every gate: the top is the ceiling plus "Overshoot" times one plus "Storms differ" (${Math.round(topL - STORM_LAYERS[1])} m), the strongest storm in the table ${worst.toFixed(3)} of that`);
  // The lower of the two thresholds: more Cover is more cloud with an anvil in (the threshold never rises as the cover rises).
  writeRecipeFrame(new THREE.Vector3(I.camX, I.camY, I.camZ));
  const U = RECIPE_U as Any;
  const lanes = { ...Object.fromEntries(['rt', 're', 'rh', 'rk', 'rv', 'rm'].map((k) => [k, U[k]])), ra: U.rq[RQ_AT.cb + 6], rb: U.rq[RQ_AT.cb + 7] };
  let coverBad = 0;
  let points = 0;
  for (let k = 0; k < 400; k++) {
    const place = newRecipePlace() as Any;
    place.base = 900;
    place.height = 2000 + rnd() * 9000;
    place.gs = 0.75;
    place.ge = 1;
    place.typeV = 0.75;
    place.wet = rnd();
    place.density = 1;
    place.egg = rnd();
    const y = U.rq[RQ_AT.cb + 6].x - rnd() * 6000;
    let last = Infinity;
    for (let c = 0; c <= 20; c++) {
      // (The place's cut for a cover, the calibrated row the card reads: more cover, a lower cut.)
      place.W = recipeCutOf(SHAPE_NUM, c / 20, Math.floor, (i: number) => [U.rcut[i].x, U.rcut[i].y] as const);
      const w = recipeCutWiredOf(SHAPE_NUM, (_n: string, v: number) => v, y, place, lanes as never, { col: {}, frame: {}, anvil: {} } as Any);
      if (w.frame.threshold > last + 1e-12) coverBad++;
      last = w.frame.threshold;
      points++;
    }
  }
  ok(coverBad === 0, `more Cover is more cloud with an anvil in: the point's threshold, the lower of the tower's and the anvil's, never rises as the cover rises (${points} points)`);

  // The second run's fixes: with Storms off the storm block is nought (cb[6] to cb[8]), and the cut handed those lanes, as the march hands
  // them in every low layer, is the cut handed none, to the bit and never NaN (the flare's power and softness held off nought); with
  // Storms on a place with no egg is so too (the anvil's share there nought, every number it moves the cut's own).
  const keepOn = STORM_TUNE.on;
  const sameCut = (lanesA: Any, eggs: number[]): { bad: number; nan: number; n: number } => {
    let bad = 0;
    let nan = 0;
    let n = 0;
    const lanes0 = { ...lanesA, ra: undefined, rb: undefined };
    for (let k = 0; k < 300; k++) {
      const place = newRecipePlace() as Any;
      place.base = 400 + rnd() * 1500;
      place.height = 300 + rnd() * 11000;
      place.W = rnd();
      place.gs = rnd() * 0.5;
      place.ge = 0.5 + rnd() * 0.5;
      place.typeV = rnd();
      place.wet = rnd();
      place.density = 1;
      place.egg = eggs[k % eggs.length];
      const y = place.base - 500 + rnd() * 16000;
      const a = recipeCutWiredOf(SHAPE_NUM, (_n: string, v: number) => v, y, place, lanesA as never, { col: {}, frame: {}, anvil: {} } as Any);
      const b = recipeCutWiredOf(SHAPE_NUM, (_n: string, v: number) => v, y, place, lanes0 as never, { col: {}, frame: {}, anvil: {} } as Any);
      const fa = { ...a.frame, ...a.col };
      const fb = { ...b.frame, ...b.col };
      if (Object.keys(fb).some((q) => !Object.is(fa[q], fb[q]))) bad++;
      if (Object.values({ ...fa, ...a.anvil }).some((v) => typeof v === 'number' && Number.isNaN(v))) nan++;
      n++;
    }
    return { bad, nan, n };
  };
  STORM_TUNE.on = 0;
  writeRecipeFrame(new THREE.Vector3(I.camX, I.camY, I.camZ));
  const laneOf = (): Any => ({ ...Object.fromEntries(['rt', 're', 'rh', 'rk', 'rv', 'rm'].map((k) => [k, U[k]])), ra: { ...U.rq[RQ_AT.cb + 6] }, rb: { ...U.rq[RQ_AT.cb + 7] } });
  const offLanes = laneOf();
  const offRa = [offLanes.ra.x, offLanes.ra.y, offLanes.ra.z, offLanes.ra.w, offLanes.rb.x, offLanes.rb.y];
  const anOff: Any = {};
  let offNan = 0;
  for (const y of [500, 3000, 9000, 20000]) {
    recipeAnvilOf(SHAPE_NUM, y, 900, 4000, 0, offLanes.ra, offLanes.rb, anOff);
    if (![anOff.A, anOff.h, anOff.lidTop, anOff.under].every(Number.isFinite) || anOff.A !== 0) offNan++;
  }
  const off = sameCut(offLanes, [0]);
  STORM_TUNE.on = keepOn;
  writeRecipeFrame(new THREE.Vector3(I.camX, I.camY, I.camZ));
  const on = sameCut(laneOf(), [0, -0, -1e-9]);
  ok(offRa.every((v) => v === 0) && offNan === 0 && off.bad === 0 && off.nan === 0 && on.bad === 0 && on.nan === 0, `with Storms off the storm block is nought and the anvil over it finite and nought at every height (no NaN from 1 / 0), the cut handed those lanes the cut handed none to the bit over ${off.n} points; with Storms on a place with no egg so too over ${on.n}`);
}

// ---------------------------------------------------------------------------------------------- 3. the skin
{
  // The skin's dials at the tower's own numbers.
  const sv = SHEET_STORM * SHEET_KEY_COUNT;
  writeRecipeFrame(new THREE.Vector3(I.camX, I.camY, I.camZ));
  const U = RECIPE_U as Any;
  const keep = [SHEET_VALUE[sv + SK.anvilErodeLow], SHEET_VALUE[sv + SK.anvilErodeHigh], SHEET_VALUE[sv + SK.anvilStreaks]];
  setSheetBase(SHEET_STORM, SK.anvilErodeLow, U.re.x);
  setSheetBase(SHEET_STORM, SK.anvilErodeHigh, U.re.y);
  setSheetBase(SHEET_STORM, SK.anvilStreaks, 1);
  r.frame();
  writeRecipeFrame(new THREE.Vector3(I.camX, I.camY, I.camZ));
  const cb7 = U.rq[RQ_AT.cb + 7];
  const cb8 = U.rq[RQ_AT.cb + 8];
  const lanes = { ...Object.fromEntries(['rt', 're', 'rh', 'rk', 'rv', 'rm'].map((k) => [k, U[k]])), ra: U.rq[RQ_AT.cb + 6], rb: cb7 };
  let bad = 0;
  let n = 0;
  for (let k = 0; k < 600; k++) {
    const place = newRecipePlace() as Any;
    place.base = 900;
    place.height = 2000 + rnd() * 9000;
    place.W = rnd();
    place.gs = 0.75;
    place.ge = 1;
    place.typeV = 0.75;
    place.wet = rnd();
    place.density = 1;
    place.egg = rnd() < 0.2 ? 0 : rnd();
    const y = lanes.ra.x - rnd() * 6000;
    const w = recipeCutWiredOf(SHAPE_NUM, (_n: string, v: number) => v, y, place, lanes as never, { col: {}, frame: {}, anvil: {} } as Any);
    // Part 5's frame: the same column, the tower's own Carving and Wispy edges (the cut's frame over the game's own function).
    const look: RecipeLook<number> = { erodeLow: U.re.x, erodeHigh: U.re.y, flatBase: U.rh.z, anvil: U.rk.x, anvilDepth: U.rk.y, wetFirms: U.rk.w } as Any;
    const f5: Any = {};
    recipeCutFrameOf(SHAPE_NUM, w.col, place.W, place.gs, place.ge, place.typeV, place.wet, look, f5);
    const A = w.anvil.A;
    const thrA = 1 - A + lanes.rb.y * A;
    const f5thr = Math.min(f5.threshold, thrA);
    // (Every field of the frame: the threshold the lower of the tower's and the anvil's, the lean and the anvil's weight part 5's.)
    const want: Record<string, number> = { ...f5, threshold: f5thr, lean: f5.lean + A * (w.anvil.h * w.anvil.h), anvilW: Math.max(f5.anvilW, A) };
    const diff = Object.keys(f5).filter((k) => !Object.is(w.frame[k], want[k]));
    if (diff.length > 0) {
      if (bad < 3) console.log(`info differ: ${diff.map((k) => `${k} ${w.frame[k]} / ${want[k]}`).join(', ')} (A ${A})`);
      bad++;
    }
    // The detail's turn held off by the share times the streaks' hold (nought at streaks 1): his turn to the bit.
    const low = rnd();
    const d = [rnd(), rnd(), rnd()];
    const alt = rnd();
    const eH = rnd() * 0.5;
    if (!Object.is(recipeDetailOf(SHAPE_NUM, low, d[0], d[1], d[2], alt, eH, A * cb8.z), recipeDetailOf(SHAPE_NUM, low, d[0], d[1], d[2], alt, eH))) bad++;
    n++;
  }
  ok(bad === 0 && cb8.x === 0 && cb8.z === 0, `with the skin's dials at the tower's own numbers ("Anvil carving" ${U.re.x}, "Anvil wispy edges" ${U.re.y}, "Anvil streaks" 1) every number the density reads is part 5's to the bit: the frame's erosions and threshold, the detail's turn, and the stretch's share nought (${n} points)`);
  setSheetBase(SHEET_STORM, SK.anvilErodeLow, keep[0]);
  setSheetBase(SHEET_STORM, SK.anvilErodeHigh, keep[1]);
  setSheetBase(SHEET_STORM, SK.anvilStreaks, keep[2]);
  r.frame();

  // One world point's stretched read held still as the camera crosses the far ring's texels: its place less the stretch, against the storm.
  const cam0 = [I.camX, I.camZ];
  const rec = stand([cam0[0], cam0[1]], 0.45);
  const off = [rec.ax * 15000 - rec.az * 3000, rec.az * 15000 + rec.ax * 3000];
  const coreW = [cam0[0] + rec.relX, cam0[1] + rec.relZ];
  let worstM = 0;
  let read = 0;
  const tex = STORM_SLICE_TEXEL;
  for (let s = 0; s < 14; s++) {
    setIn(I.tau, [cam0[0] + s * 0.37 * tex, 2000, cam0[1] - s * 0.29 * tex]);
    const rs = stand([coreW[0], coreW[1]], 0.45);
    // The world point at the same place from the storm's core (it drifts with its layer: held against the core).
    const px = rs.relX + off[0];
    const pz = rs.relZ + off[1];
    READ_IN[0] = 0;
    READ_IN[1] = px;
    READ_IN[2] = pz;
    stormReadKept(r.planF);
    const sx = READ_TWO[2] / STORM_STRETCH_KM;
    const sz = READ_TWO[3] / STORM_STRETCH_KM;
    // The stretch is the axis times the point's distance along it from the core: the point less it is fixed against the core.
    const along = off[0] * rec.ax + off[1] * rec.az;
    worstM = Math.max(worstM, Math.abs(sx - rec.ax * along), Math.abs(sz - rec.az * along));
    if (READ_OUT[0] > 0) read++;
  }
  setIn(I.tau, [cam0[0], 2000, cam0[1]]);
  ok(read === 14 && worstM < 0.05, `one world point's stretched read is held still as the camera crosses the slice's texels (14 cameras, 0.37 and 0.29 of a texel a step): the stretch read is the storm's axis times the point's distance along it from the core, within ${worstM.toExponential(1)} m in the twin`);
  // The card keeps it in km at 16 bits (page two): a length's error there, at this check's 15 km and out to a lingering anvil's far end
  // some 90 km downwind (the longest at the starts), against the detail's tile. Three's conversion drops the bits past the half float's
  // (a whole step at worst); WGSL lets a store take either neighbour, so a whole step is the bound, half one where the card rounds.
  const f16 = (km: number): number => {
    let worst = 0;
    for (let k = 0; k <= 4000; k++) {
      const v = (km * k) / 4000;
      worst = Math.max(worst, Math.abs(THREE.DataUtils.fromHalfFloat(THREE.DataUtils.toHalfFloat(v)) - v) * 1000);
    }
    return worst;
  };
  const along = Math.abs(off[0] * rec.ax + off[1] * rec.az);
  const tileM = RECIPE_TUNE.detailTile * CLOUD_SCALE[0];
  const at15 = f16(along / 1000);
  const at90 = f16(90);
  ok(at15 <= 7.8125 && at90 <= 62.5 && 62.5 / tileM < 0.023, `stored in km at 16 bits, the stretch is off by under one half float's step: ${at15.toFixed(1)} m out to ${(along / 1000).toFixed(0)} km (the step 7.8 m from 8 to 16 km, ${((7.8125 / tileM) * 100).toFixed(2)}% of the detail's ${Math.round(tileM)} m tile) and ${at90.toFixed(1)} m out to 90 km, a lingering anvil's far end (the step 62.5 m from 64 to 128 km, ${((62.5 / tileM) * 100).toFixed(2)}%), half that where the card rounds to the nearest; the read moves by it as the storm drifts across a stored step`);
}

// ---------------------------------------------------------------------------------------------- 4. the broad base and the ring
{
  const { g, r: rr } = parts();
  const rec = stand([I.camX, I.camZ], 0.3);
  const rs = 500 * T.width * CLOUD_SCALE[0];
  const lb = r.stackF[0];
  const topL = r.stackF[1];
  const at = (along: number, across: number): void => texelAt(rec.relX + rec.ax * along - rec.az * across, rec.relZ + rec.az * along + rec.ax * across);
  // The base: a soft spot of "Base width" times the storm's radius (whole within half of it, nought past it), wider than the core.
  at(0, 0.45 * T.baseWidth * rs);
  const kbIn = TEXEL_OUT[1];
  const kCore = TEXEL_OUT[2];
  const kbdIn = TEXEL_TWO[0];
  at(0, 1.02 * T.baseWidth * rs);
  const kbOut = TEXEL_OUT[1];
  at(0, 0);
  const kbMid = TEXEL_OUT[1];
  const kbdMid = TEXEL_TWO[0];
  const top = rec.top as number;
  const baseTop = lb + T.baseHeight * (top - lb);
  ok(kbIn > 0.99 && kCore === 0 && kbOut === 0 && kbMid > 0.99 && Math.abs(kbdMid / kbMid - (topL - baseTop)) < 0.01 && Math.abs(kbdIn / kbIn - (topL - baseTop)) < 0.01, `the broad base: whole ${((0.45 * T.baseWidth * rs) / 1000).toFixed(1)} km from the core where its core weight is nought ("Base width" ${T.baseWidth} times the storm's radius), nought past it, its top a share "Base height" ${T.baseHeight} of the storm's height over the layer's base (${Math.round(baseTop - GY)} m)`);
  // The ring: "Cumulus round a storm" feeders at the ring's distance, each a soft spot; none at the core or far past the ring.
  const ringD = 2 * rs * T.ringOut;
  let peaks = 0;
  const n = 180;
  const ws: number[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 2 * Math.PI;
    let best = 0;
    for (const f of [0.85, 0.95, 1, 1.05, 1.15]) {
      at(Math.cos(a) * ringD * f, Math.sin(a) * ringD * f);
      // (The life page's w less the base's: the ring's allowance where the base's is nought.)
      best = Math.max(best, TEXEL_OUT[1] > 0 ? 0 : TEXEL_LIFE[3]);
    }
    ws.push(best);
  }
  for (let k = 0; k < n; k++) if (ws[k] > 0.5 && ws[k] >= ws[(k + n - 1) % n] && ws[k] > ws[(k + 1) % n]) peaks++;
  at(0, 3 * ringD);
  const farW = TEXEL_LIFE[3];
  ok(peaks >= Math.round(T.ring) - 1 && peaks <= Math.round(T.ring) && farW === 0, `the ring: ${peaks} feeder towers stand round the storm about ${(ringD / 1000).toFixed(1)} km out ("Cumulus round a storm" ${T.ring}, "Ring distance" ${T.ringOut}; two may merge where they stand close), none three times as far`);
  // Born and gone on the storm's clock: before the storm grows none, as it rains out they go with it.
  const ringAt = (age: number): number => {
    const rc = stand([I.camX, I.camZ], age);
    let best = 0;
    for (let k = 0; k < 90; k++) {
      const a = (k / 90) * 2 * Math.PI;
      texelAt(rc.relX + Math.cos(a) * ringD, rc.relZ + Math.sin(a) * ringD);
      if (TEXEL_OUT[1] === 0) best = Math.max(best, TEXEL_LIFE[3]);
    }
    return best;
  };
  const r0 = ringAt(0);
  const r1 = ringAt(0.3);
  const r2 = ringAt(g + rr + 0.01);
  ok(r0 === 0 && r1 > 0.5 && r2 === 0, `the ring is born and gone with its storm: none at birth, standing at maturity (${r1.toFixed(2)}), none once the storm has rained out`);
  // Their rain: "Rain under the base and ring" times the core's rain phase times their weight; under the core the core's own.
  stand([I.camX, I.camZ], g - 0.02);
  at(0, 0.45 * T.baseWidth * rs);
  const baseRain = TEXEL_LIFE[2];
  at(0, 0);
  const coreRain = TEXEL_LIFE[2];
  ok(coreRain > 0.99 && Math.abs(baseRain - T.ringRain * coreRain) < 0.02, `it pours under the core (its rain ${coreRain.toFixed(2)}) and falls lighter under the base and the ring, "Rain under the base and ring" ${T.ringRain} of it (${baseRain.toFixed(2)}), by the storm's age as part 4's`);
  // The player's rain reads the same wetness (the map's least wetness is the life page's z).
  ok(src('src/sky/clouds/cloudStormSlice.ts').includes('LEAST_OUT[1] = READ_LIFE[2];'), "the player's rain and the map's wetness read that rain (the life page's z)");
  // The second run's fixes: the player's own rain (`rainAtCamera`, the game's) under a storm stood on a wet field, against the slice's rain
  // at the camera. It falls where the cut draws cloud over the player (the role swap's rule: no rain from clear sky), so it pours under the
  // core, where the core's fill makes the cover whole, and falls lighter under the broad base and the ring only where their cloud stands.
  {
    const keepLayers = r.layers.slice();
    const cam = [I.camX, I.camZ];
    r.setLayers([cleanLayer({ name: 'storm field', types: ['cumulus', 'cumulonimbus'], shares: [1, [0, 0, 0, 0.3, 0.5]], cover: [0.35, 0.35, 0.35, 0.35, 0.35], base: 1200, thickness: 9000 } as never, null)]);
    r.holdLevel(0);
    r.holdNow();
    const core = [cam[0] - 2200.5, cam[1] + 4100.25];
    const place = new RainPlace();
    const rateAt = (off: number[], age: number): { rate: number; slice: number; k: number } => {
      setIn(I.tau, [core[0] + off[0], 1500, core[1] + off[1]]);
      cloudsDebug({ storm: { at: core, age } } as never);
      r.frame();
      rainAtCamera(r.stackF, r.typesF, r.planF, r.mf, CLOUD_MAP_TUNE, r.count, r.rain, place);
      READ_IN[0] = 0;
      READ_IN[1] = 0;
      READ_IN[2] = 0;
      stormReadKept(r.planF);
      return { rate: place.rate, slice: READ_LIFE[2], k: READ_OUT[2] };
    };
    const scan = (r0: number, r1: number, n: number, age: number): { wet: number; fell: number; most: number; over: number; meanFell: number; meanSlice: number } => {
      let s = 0x2468;
      const rn = (): number => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
      };
      const o = { wet: 0, fell: 0, most: 0, over: 0, meanFell: 0, meanSlice: 0 };
      for (let k = 0; k < n; k++) {
        const a = rn() * 2 * Math.PI;
        const d = r0 + (r1 - r0) * rn();
        const v = rateAt([Math.cos(a) * d, Math.sin(a) * d], age);
        if (v.rate > v.slice + 0.02) o.over++;
        if (!(v.slice > 0.05)) continue;
        o.wet++;
        o.meanSlice += v.slice;
        if (v.rate > 0) {
          o.fell++;
          o.meanFell += v.rate;
        }
        o.most = Math.max(o.most, v.rate);
      }
      o.meanSlice /= Math.max(o.wet, 1);
      o.meanFell /= Math.max(o.fell, 1);
      return o;
    };
    const cs = scan(0, 3000, 50, 0.3);
    const bs = scan(5000, 12000, 120, 0.3);
    const rs2 = scan(13000, 17000, 120, 0.3);
    const open = rateAt([0, 40000], 0.3).rate;
    const done = rateAt([0, 6000], g + rr + 0.02).rate;
    console.log(`info the player's rain on a wet field at age 0.3: under the core ${JSON.stringify(cs)}; under the base ${JSON.stringify(bs)}; under the ring ${JSON.stringify(rs2)}; 40 km off ${open}; under the base once rained out ${done}`);
    ok(cs.fell === cs.wet && cs.wet > 40 && cs.meanFell > 0.85 && bs.most <= T.ringRain + 0.02 && rs2.most <= T.ringRain + 0.02 && bs.fell > 0.25 * bs.wet && rs2.fell > 0 && bs.over + rs2.over + cs.over === 0 && open === 0 && done === 0, `the player's own rain (\`rainAtCamera\`): it pours under the core (every one of ${cs.wet} places within 3 km, ${cs.meanFell.toFixed(2)} on the mean), falls lighter under the broad base and the ring, never over "Rain under the base and ring" (${T.ringRain}) of it nor over the slice's rain where it stands, on the places where the cut draws cloud over the player (${bs.fell} of ${bs.wet} wet places under the base, ${rs2.fell} of ${rs2.wet} under the ring: their gaps stay dry), none 40 km off and none once the storm has rained out`);
    r.setLayers(keepLayers);
    setIn(I.tau, [cam[0], 2000, cam[1]]);
  }
  cloudsDebug({ storm: null } as never);
  r.frame();
  // The heaps between storms: at nought the stack itself; more raises the storm deck's cover by the low deck's times its share over its most.
  const layers = [cleanLayer({ name: 'Low', types: ['cumulus', 'towering'], cover: [0.4, 0.5, 0.6, 0.7, 0.8], base: 900 } as never, null), cleanLayer({ name: STORM_DECK_NAME, types: ['cumulonimbus'], shares: [[0, 0, 0.1, 0.2, 0.3]], cover: [0, 0, 0.1, 0.2, 0.3], base: 900, thickness: 9000 } as never, null)];
  const same = heapsLaid(layers, 0);
  const half = heapsLaid(layers, 0.5);
  ok(same === layers && half[0] === layers[0] && half[1].cover.every((c, k) => Math.abs(c - Math.min(1, layers[1].cover[k] + 0.5 * layers[0].cover[k] * ([0, 0, 0.1, 0.2, 0.3][k] / 0.3))) < 1e-12), `"Heaps between storms": at nought the stack itself (today's open sky), more the storm deck's cover raised by the low deck's times its share over its most, so at one the most thundering level lays the low deck's own (half: ${half[1].cover.map((c) => c.toFixed(3)).join(', ')})`);
  // In a world's start stack the middle and high decks stand between the low deck and the storm deck: the heaps are the low deck's.
  const talus = cloudStartFor('talus', 'talus', null).layers;
  const lowT = talus.find((L) => L.base === talus[talus.length - 1].base && L.name !== STORM_DECK_NAME)!;
  const laidT = heapsLaid(talus, 1);
  const stormT = laidT[laidT.length - 1];
  const sharesT = stormT.levelShares![0];
  const mostT = Math.max(...sharesT);
  ok(lowT === talus[0] && stormT.cover.every((c, k) => Math.abs(c - Math.min(1, lowT.cover[k] * (sharesT[k] / mostT))) < 1e-12), `and in a start stack (Talus's: low, middle, high, storm) the heaps are the low deck's own cover weighed so, never the deck before it (${stormT.cover.map((c) => c.toFixed(3)).join(', ')})`);
  ok(STORM_START.heaps === 0, 'its start is nought: today\'s open sky');
}

// ---------------------------------------------------------------------------------------------- 5. the card's wiring as text
{
  const m = src('src/sky/clouds/cloudMarch.ts');
  const g = src('src/sky/clouds/cloudMapGpu.ts');
  ok(/const an = stormAnvilOf\(MAP_NODE, dx, dz, e0\.z, e1\.x, e1\.y, e1\.z, e1\.w, g0\.w, g1\.x, anvC, \{\} as StormAnvil<Any>\);/.test(g) || /stormAnvilOf\(MAP_NODE,/.test(g), "the slice's compute calls `stormAnvilOf` over nodes, the twin's rule");
  ok(/storageTexture\(stormT, ivec2\(i, j\), two\)\.depth\(sl\.mul\(2\)\.add\(1\)\)/.test(g), "it writes page two (the base's depth, the body under the anvil, the stretch) beside page one");
  ok(m.includes('const QA = place.egg === undefined ? Q : { ...Q, ra: rqA(RQ_AT.cb + 6), rb: rqA(RQ_AT.cb + 7) };') && m.includes('recipeCutWiredOf(SHAPE_NODE, keep, y, place, QA,'), "the march hands the cut the storm block's anvil lanes, so the card's anvil is `recipeCutWiredOf`'s, the twins' and this test's");
  ok(m.includes("place.egg = pk.x;") && m.includes("{ name: 'pk', type: 'vec4' }"), "the light steps take the lit sample's egg and stretch with its place (no read in a light step)");
  ok(m.includes('const aAbove = max(ra.x.sub(max(y, f.an.under)), 0).mul(clamp(place.egg.mul(1e20), 0, 1));'), "the cloud above counts the anvil's band over a point its egg covers");
  ok(/b8\.z = Math\.min\(1, 1\.5 \* b8\.x\);/.test(src('src/sky/clouds/cloudRecipeGpu.ts')), "the detail's turn is held off with the streaks (none at 1, whole from 3)");
  const keys = Object.keys(STORM_ANVIL_KEYS);
  ok(keys.length === 10 && keys.every((k) => (SK as Any)[k] !== undefined), `cumulonimbus's sheet holds the anvil's ten keys (${keys.join(', ')})`);
}

// ---------------------------------------------------------------------------------------------- 6. row 24a's item 7: the calm twin
// His decision of 6 December: the program drawn while no storm layer stands leaves the anvil's code out, where it is the same to the pixel.
// The numbers' half is section 3's (a place with no egg through the anvil's lanes is the cut handed none, to the bit; the detail held by
// a share of nought is his read to the bit); here, that no egg stands while the count is nought, and that the calm program is the same
// march with exactly the anvil's code left out. (The card's half, every byte of both targets at fair views and a difference at storms, is
// the programs probe's: `clouds({ programs: { a: {}, b: { calm: true } } })`.)
{
  const m = src('src/sky/clouds/cloudMarch.ts');
  const st = src('src/sky/clouds/cloudStorm.ts');
  const layers = st.slice(st.indexOf('  STORM_COUNT[0] = 0;'), st.indexOf('export const MARCH_COUNT'));
  ok(/if \(stack\[o \+ 27\] < -0\.5\) stack\[o \+ 27\] = 0;/.test(layers) && (layers.match(/stack\[o \+ 27\] = STORM_MARK;/g) ?? []).length === 1 && /stack\[o \+ 27\] = STORM_MARK;[\s\S]*?STORM_COUNT\[0\] \+= 1;\n {2}\}/.test(layers) && !/continue;[^\n]*\n[^\n]*STORM_MARK/.test(layers), "a layer carries the storm mark only where the count is raised (every layer's taken back first): a count of nought marks none");
  const place = m.slice(m.indexOf('function cutPlaceNodes('), m.indexOf('interface CutReadKit'));
  ok(/const eggV = float\(0\)\.toVar/.test(place) && /If\(hi\.lessThan\(-0\.5\), \(\) => \{\n {4}const sv = vec4\(face\.stormAt\(li, mp\)\)\.toVar\(`swgCloud\$\{t\}Sv`\);\n {4}eggV\.assign\(sv\.x\);/.test(place) && (place.match(/eggV\.assign\(/g) ?? []).length === 1, "the egg is nought but in a marked layer, where the slice's tap gives it: so nought wherever the count is");
  ok(/anvil: v\.calm !== true, hero: withHero \? /.test(m) && /if \(R\.anvil !== false\) place\.egg = eggV;/.test(m) && /if \(R\.anvil !== false\) place\.egg = pk\.x;/.test(m), 'the calm program hands no egg to the cut, the view samples and the light steps alike');
  ok(/const pD = anv \? p\.sub\(vec3\(skin\.x, 0, skin\.y\)\.mul\(f\.an\.A\.mul\(cb8\.x\)\)\) : p;/.test(m) && /anv \? f\.an\.A\.mul\(cb8\.z\) : undefined\)\);/.test(m) && /if \(place\.egg !== undefined\) \{\n {8}const ra = /.test(m), "no egg handed, no stretch of the detail's read, no hold of its turn and no anvil's band in the sky's column: each the nought it was");
  ok((m.match(/R\.anvil !== false/g) ?? []).length === 3 && (m.match(/place\.egg !== undefined|pl\.egg !== undefined|place\.egg === undefined/g) ?? []).length === 5, "and nothing else of the march moves with it (three of the march's own guards, five of the egg's)");
  // (Never while a hero storm is drawn, whose own program holds the anvil's code.)
  // (The count of storm layers the clouds that are walked may meet a storm of is every one of them with no border; with one, `cloudBorder.test.ts` holds which are left.)
  ok(/const calm = hero === null && MARCH_ASK\.calm && WALKED\[3\] < 0\.5 && /.test(m) && /calm \? \(baking \? this\.bakeCalmG! : this\.calmG!\)/.test(m) && /O\[3\] = STORM_COUNT\[0\];\n {2}O\[4\] = hero\[0\];\n {2}if \(!\(BORDER_NOW\[6\] < BORDER_SEE\[0\]\)\) return;/.test(st), 'drawn only while no storm layer stands this frame where the walk goes (the console holds it off for the bench)');
  const build = m.slice(m.indexOf('  private build(): void {'), m.indexOf('  private followReads(): void {'));
  const start = m.slice(m.indexOf('  private startReads(): Promise<void> | null {'), m.indexOf('  readsReady(): Promise<void> {'));
  const twins = m.slice(m.indexOf('  private calmTwinsOf('), m.indexOf('  readsReady(): Promise<void> {'));
  ok(/setTimeout\(\(\) => \{\n\s*const twins = this\.calmTwinsOf\(this\.reads, key, this\.laid\);/.test(build) && /void Promise\.all\(\[\.\.\.twins\.jobs, \.\.\.this\.sheetTwins\(\), \.\.\.this\.glowTwins\(\), \.\.\.kept\]\)\.then\(\(\) => done\(\)\);/.test(build) && !/calmOf\(/.test(build) && /const t = this\.calmTwinsOf\(want, wantBake, laid\);/.test(start) && /jobs\.push\(\.\.\.t\.jobs\);/.test(start) && /for \(const g of \[on, bon, jon, bjon\]\) if \(g\) jobs\.push\(this\.compiled\(WARM_TRACE, g\)\);/.test(twins), "each program's calm twin is made outside the frame (a timer; the graphs made inside its own calls left it making numbers) and compiled, the march landing once they have: a storm coming or going builds nothing");
  const said = cloudsDebug({ calm: 'sometimes' } as Any) as Any;
  const off = cloudsDebug({ calm: false } as Any) as Any;
  const on = cloudsDebug({ calm: true } as Any) as Any;
  ok(Array.isArray(said.said) && off.calm === false && on.calm === true, "the console's switch takes true or false and says so otherwise");
}

console.log(`\ncloudAnvil: ${checks} checks passed`);
