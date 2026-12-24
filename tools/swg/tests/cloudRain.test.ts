// Pass 3, W2b part C (the cloud wave's items 3 and 4b): each cloud at its own height, and rain under its clouds. Every check
// runs the game's own code: the map's call-free texel held to the map's own helpers bit for bit, the rate and kind the twin
// lays at a place, the camera's read and its ease, the base the march reads, and the wiring's text.
//
// Run: node tools/swg/tests/cloudRain.test.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  CLOUD_MAP_TUNE,
  CLOUD_MAP_TUNE_RANGE,
  CloudMapFrame,
  EMPTY_FROM,
  HEAP_FROM,
  LAT,
  LAYOUT_N,
  LAYOUT_SALT0,
  LUT_HEAP,
  LUT_LIFE,
  LUT_ONE,
  LUT_TWO,
  MAP_LUTS,
  MIX_OCTAVES,
  RING_FLOATS,
  RING_LAT0,
  RING_STEP0,
  SALT_TURRETS,
  SHEET_OCTAVES,
  TURRET_SHIFT,
  TexelOut,
  baseEncOf,
  baseScaleOf,
  evalRing,
  evalTexel,
  fbm,
  livingNoise,
  lutRead,
  peakFloor,
  peaks,
  peaksPairInto,
  cutTexelInto,
  RANK_END,
  LUT_SHEET,
  RING_UPWIND,
  ranked,
  regionSplit,
  sampleRing,
  saltOf,
  showeryOf,
  spread,
  valueNoise,
} from '../../../src/sky/clouds/cloudMap.ts';
import { BAND_UNDER, CLOUD_LAYER_VEC4, CLOUD_MAP_RINGS, CLOUD_TYPES, CLOUD_TYPE_TUNE, CLOUD_TYPE_VEC4, cleanLayer, mixCodeOf, mixWeights, packBands } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_GROUND, clearGround, groundAtGrid, groundEdgeOf, groundSmoothAtGrid, setGround } from '../../../src/sky/clouds/cloudGround.ts';
import { CLOUD_IN, CLOUD_RUN } from '../../../src/sky/clouds/cloudRun.ts';
import { RAIN_RING_N, RAIN_SPREAD, RainPlace, RainState, rainAtCamera, stepRain } from '../../../src/sky/clouds/cloudRain.ts';
import { RAIN_DRIZZLE, RAIN_HERE, RAIN_NONE, RAIN_ROWS, RAIN_SHOWERS, RAIN_STEADY, forgetRainHere } from '../../../src/world/rainHere.ts';
import { heapBaseOf } from '../../../src/sky/clouds/cloudMarch.ts';
import { STORM_TUNE } from '../../../src/sky/clouds/cloudStorm.ts';
import { READ_IN, READ_LIFE, stormReadKept } from '../../../src/sky/clouds/cloudStormSlice.ts';
import { SHAPE_NUM } from '../../../src/sky/clouds/cloudShape.ts';
import { withFault } from './atBase.ts';
import { climateFor } from '../../../src/world/weatherSchedule.ts';
import { NOISE_KIT_NUM, RECIPE_CURVE_KEYS, RECIPE_CUT_N, RECIPE_TUNE, RECIPE_TYPE_VALUE, newRecipeFrame, newRecipeLow, recipeAt, recipeBandOf, recipeCutRowInto, recipeNumbers, shapeTexelInto, shapeTexelOf } from '../../../src/sky/clouds/cloudRecipe.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');

const I = CLOUD_IN;
const run = CLOUD_RUN;
I.tau = 1_795_988_000.5;
I.dayTime = 0.55;
I.camX = 1200.5;
I.camZ = -3400.5;
I.wFollow = 1;
run.attach({ planetId: 'naboo', packId: 'naboo', weights: climateFor('naboo', 5), groundY: 12.5, renderer: null });
const T = CLOUD_MAP_TUNE;
const TV = CLOUD_TYPE_VEC4 * 4;
/** A stack set and held at a level, the frame worked a while after so the hold is reached. */
function stand(layers: Record<string, unknown>[], level: number, regions = false): void {
  run.setLayers(layers.map((l) => cleanLayer(l as never, null)));
  run.setRegions(regions ? [{ x: 900, z: -4000, r: 1500, kind: 'rain' }, { x: -3000, z: 2000, r: 2500, kind: 'dust' }] : []);
  run.holdLevel(level);
  I.tau += 1000;
  run.frame();
}
const deck = (types: string[], cover: number, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ name: types.join('+'), types, cover: [cover, cover, cover, cover, cover], ...extra });

// ---------------------------------------------------------------------------------------------- 1. the call-free texel
// Part B's texel composed of the map's own helpers (`latAt`/`vnLat` worked from the plan as they do, then `valueNoise`, `peaks`,
// `livingNoise`, `fbm`, `ranked`, `mixWeights`, `lutRead`, `regionSplit`, `spread`, `peakFloor`): the call-free `evalTexel` must
// be it to the bit at every layout channel.
{
  const lat = (plan: Float64Array, o: number, k: number, tx: number, tz: number): number[] => {
    const c = o + (RING_LAT0 + k) * 4;
    const st = o + RING_STEP0 * 4 + k * 2;
    const a = plan[st];
    const b = plan[st + 1];
    return [plan[c], plan[c + 1] + tx * a - tz * b, plan[c + 2], plan[c + 3] + tx * b + tz * a];
  };
  const vn = (p: number[], salt: number): number => {
    const fu = Math.floor(p[1]);
    const fv = Math.floor(p[3]);
    return valueNoise((p[0] + fu) & 0xffff, (p[2] + fv) & 0xffff, p[1] - fu, p[3] - fv, salt);
  };
  const smv = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const w = new Float32Array(3);
  const refTexel = (layer: number, ring: number, tx: number, tz: number): number[] | null => {
    const stack = run.stackF;
    const types = run.typesF;
    const plan = run.planF;
    const frame = run.mf;
    const s = layer * CLOUD_LAYER_VEC4 * 4;
    const o = (layer * 2 + ring) * RING_FLOATS;
    const count = stack[s + 7];
    if (!(count > 0)) return null;
    const seed = stack[s + 19];
    const wetNow = stack[s + 18];
    let level = frame.level;
    let dLevel = 0;
    if (T.weatherAmp > 0) {
      const n0 = vn(lat(plan, o, LAT.weather0, tx, tz), saltOf(frame.worldSeed, LAYOUT_SALT0 + 11));
      const n1 = vn(lat(plan, o, LAT.weather1, tx, tz), saltOf(frame.worldSeed, LAYOUT_SALT0 + 12));
      const u = lutRead(MAP_LUTS, LUT_TWO, (n0 + 0.5 * n1) / 1.5);
      dLevel = T.weatherAmp * (1 - T.wetNarrow * wetNow) * (2 * u - 1);
      if (dLevel < 0) dLevel *= 1 - wetNow;
      level += dLevel;
    }
    const lo = Math.min(3, Math.max(0, Math.floor(level)));
    // Part D: less the deck's mean shift (s6.z).
    const c0 = Math.min(1, Math.max(0, stack[s + 20 + lo] + (level - lo) * (stack[s + 21 + lo] - stack[s + 20 + lo]) + stack[s + 25] - stack[s + 26]));
    if (!(c0 > 0) && frame.regionCount === 0) return null;
    let m = 0;
    if (count > 1) m = ranked(fbm(plan[o + 12], plan[o + 13] + tx * plan[o + 16], plan[o + 14], plan[o + 15] + tz * plan[o + 16], MIX_OCTAVES, seed, 5), T.mixContrast);
    // Part D: the cuts at the level here (the layer's cuts by whole level, s7 to s9).
    const lc = Math.min(4, Math.max(0, level));
    const kl = Math.min(3, Math.floor(lc));
    const cut0 = stack[s + 28 + kl] + (lc - kl) * (stack[s + 29 + kl] - stack[s + 28 + kl]);
    const cut1 = stack[s + 33 + kl] + (lc - kl) * (stack[s + 34 + kl] - stack[s + 33 + kl]);
    mixWeights(count, cut0, cut1, stack[s + 10], m, w);
    const tau = mixCodeOf(w[1], w[2]);
    const cells = w[0] * types[stack[s + 4] * TV + 4] + w[1] * types[stack[s + 5] * TV + 4] + w[2] * types[stack[s + 6] * TV + 4];
    // The W2b fix 2: the fade by the deck's sheet share at the place's level (`gapShowers` of it for a deck of heaps).
    const tt = [stack[s + 4], stack[s + 5], stack[s + 6]];
    const pp = [cut0, cut1 - cut0, 1 - cut1];
    let sheetDeck = 0;
    for (let k = 0; k < 3; k++) sheetDeck += pp[k] * (1 - Math.min(1, Math.max(0, 2 * types[tt[k] * TV + 4] - 1)));
    const fade = 1 - T.gapFade * wetNow * (T.gapShowers + (1 - T.gapShowers) * sheetDeck);
    const U1 = lutRead(MAP_LUTS, LUT_TWO, (vn(lat(plan, o, LAT.region0, tx, tz), saltOf(seed, LAYOUT_SALT0 + LAYOUT_N.region0)) + 0.5 * vn(lat(plan, o, LAT.region1, tx, tz), saltOf(seed, LAYOUT_SALT0 + LAYOUT_N.region1))) / 1.5);
    let c1 = regionSplit(U1, c0, T.regionClear, T.regionK * fade);
    // Part D: the ground's say (`groundAtGrid` at the three places the plan's r1 and r21 give).
    let dTer = 0;
    let hRel = 0;
    if (plan[o + 6] > 0) {
      const up = o + RING_UPWIND * 4;
      // The W2b fixer: the bare grid for the base, the smoothed for the cover's terms, each faded by its place's edge weight.
      const at = [0, 1, 2].map((g) => [plan[o + 4] + tx * plan[o + 6] + (g === 0 ? 0 : plan[up + (g - 1) * 2]), plan[o + 5] + tz * plan[o + 6] + (g === 0 ? 0 : plan[up + (g - 1) * 2 + 1])]);
      const gh = at.map(([u, v]) => groundAtGrid(CLOUD_GROUND, u, v));
      const gs = at.map(([u, v]) => groundSmoothAtGrid(CLOUD_GROUND, u, v));
      const gw = at.map(([u, v]) => groundEdgeOf(CLOUD_GROUND.n, u, v));
      hRel = (gh[0] - frame.groundY) * gw[0];
      const slope = (gs[0] - gs[1]) / (T.slopeReach * T.slopeRef);
      const high = (gs[0] - frame.groundY) / T.hScale;
      const lee = (gs[2] - gs[0]) / T.hScale;
      dTer = gw[0] * (T.orogHigh * Math.min(1, Math.max(-1, high)) + T.orogWind * gw[1] * Math.min(1, Math.max(-1, slope)) - T.orogLee * gw[2] * Math.min(1, Math.max(0, lee)));
      const room = Math.min(c1, 1 - c1) + (1 - T.orogRoom) * (Math.min(c0, 1 - c1) - Math.min(c1, 1 - c1));
      c1 = Math.min(1, Math.max(0, c1 + 2 * Math.max(dTer, 0) * room + 2 * Math.min(dTer, 0) * Math.min(c1, 1 - c1)));
    }
    const c2 = spread(lutRead(MAP_LUTS, LUT_ONE, vn(lat(plan, o, LAT.field, tx, tz), saltOf(seed, LAYOUT_SALT0 + LAYOUT_N.field))), c1, T.fieldK * fade);
    const g = lat(plan, o, LAT.group, tx, tz);
    const gu = Math.floor(g[1]);
    const gv = Math.floor(g[3]);
    const U3 = lutRead(MAP_LUTS, LUT_LIFE, livingNoise((g[0] + gu) & 0xffff, (g[2] + gv) & 0xffff, g[1] - gu, g[3] - gv, saltOf(seed, LAYOUT_SALT0 + LAYOUT_N.group), frame.groupI, frame.groupF));
    const c3 = spread(U3, c2, T.groupK);
    let cc = 0;
    let heapTop = 1;
    let core = 0;
    let tower = 0;
    if (cells > 0) {
      const p = lat(plan, o, LAT.peaks, tx, tz);
      const pu = Math.floor(p[1]);
      const pv = Math.floor(p[3]);
      // Part D: the two highest cones (the crease), the heaps' rank held `RANK_END` inside its ends.
      peaksPairInto((p[0] + pu) & 0xffff, (p[2] + pv) & 0xffff, p[1] - pu, p[3] - pv, saltOf(seed, LAYOUT_SALT0 + LAYOUT_N.peaks), frame.lifeI, frame.lifeF, T.peakJitter, T.peakFall, peakFloor(T.peakJitter, T.peakFall), pair);
      const pk = pair[0];
      const US = RANK_END + (1 - 2 * RANK_END) * lutRead(MAP_LUTS, LUT_HEAP, pk + T.heapRough * (vn(lat(plan, o, LAT.rough, tx, tz), saltOf(seed, LAYOUT_SALT0 + LAYOUT_N.rough)) - 0.5));
      const crease = 1 - T.heapCrease * (1 - smv((pair[0] - pair[1]) / Math.max(T.creaseWidth, 1e-4)));
      const th = 1 - c3;
      const ed = Math.min(T.heapEdge, c3, 1 - c3);
      cc = c3 >= 1 ? 1 : ed > 1e-6 ? smv((US - (th - ed)) / (2 * ed)) : US > th ? 1 : 0;
      core = Math.min(1, Math.max(0, (US - th) / Math.max(1 - th, 1e-4)));
      const Ut = lutRead(MAP_LUTS, LUT_ONE, vn(lat(plan, o, LAT.tower, tx, tz), saltOf(seed, LAYOUT_SALT0 + LAYOUT_N.tower)));
      // The W2b fixer: the storm types' weight here widens the towers' spots (`towerStorm`).
      const isStorm = (k: number): boolean => CLOUD_TYPES[stack[s + 4 + k]] === 'towering' || CLOUD_TYPES[stack[s + 4 + k]] === 'cumulonimbus';
      const storm = (isStorm(0) ? w[0] : 0) + (isStorm(1) ? w[1] : 0) + (isStorm(2) ? w[2] : 0);
      const ts = Math.min(1, Math.max(1e-4, T.towerShare * (1 + T.towerCluster * (2 * U3 - 1)) + T.towerStorm * storm + T.weatherTower * Math.max(dLevel, 0) + T.orogTower * Math.max(dTer, 0)));
      tower = Math.sqrt(Math.min(1, Math.max(0, (Ut - (1 - ts)) / ts)));
      heapTop = Math.min(1, T.restShare * (T.topLow + (1 - T.topLow) * Math.sqrt(core)) * (1 + T.towerGain * tower) * crease);
      if (T.cellTurrets > 0) {
        const ux = p[1] * (1 << TURRET_SHIFT);
        const uz = p[3] * (1 << TURRET_SHIFT);
        const tfx = Math.floor(ux);
        const tfz = Math.floor(uz);
        heapTop *= 1 - T.cellTurrets * valueNoise(((p[0] << TURRET_SHIFT) + tfx) & 0xffff, ((p[2] << TURRET_SHIFT) + tfz) & 0xffff, ux - tfx, uz - tfz, saltOf(seed, SALT_TURRETS));
      }
    }
    const base = T.baseSpread * (T.baseGroup * (2 * lutRead(MAP_LUTS, LUT_ONE, vn(lat(plan, o, LAT.base, tx, tz), saltOf(seed, LAYOUT_SALT0 + LAYOUT_N.base))) - 1) - (1 - T.baseGroup) * (2 * U1 - 1)) + (T.baseTerrain + Math.max(0, stack[s + 27]) * (1 - T.baseTerrain)) * hRel;
    let cs = 0;
    if (cells < 1) {
      // Part D: the sheet's four octaves ranked through their table, held `RANK_END` inside its ends.
      const n = RANK_END + (1 - 2 * RANK_END) * lutRead(MAP_LUTS, LUT_SHEET, fbm(plan[o + 8], plan[o + 9] + tx * plan[o + 3], plan[o + 10], plan[o + 11] + tz * plan[o + 3], SHEET_OCTAVES, seed, 1));
      const wd = Math.min(T.edgeMin + T.edgeSpan * stack[s + 3], c3, 1 - c3);
      const th = 1 - c3;
      cs = c3 >= 1 ? 1 : wd > 1e-6 ? smv((n - (th - wd)) / (2 * wd)) : n > th ? 1 : 0;
    }
    const top = 1 + (heapTop - 1) * cells;
    // The ease to the empty texel's numbers near none (`EMPTY_FROM`, `HEAP_FROM`), so the card's singles and the twin agree there.
    const keep = frame.regionCount > 0 ? 1 : Math.min(1, c0 / EMPTY_FROM);
    const hk = keep * Math.min(1, cells / HEAP_FROM);
    return [Math.min(1, Math.max(0, cs + (cc - cs) * cells)), tau * keep, Math.min(1, Math.max(0, keep < 1 ? 1 + (top - 1) * keep : top)), base * keep, core * hk, tower * hk, level];
  };
  const pair = new Float64Array(2);
  const t = new TexelOut();
  let n = 0;
  let bad = 0;
  let worst = '';
  const decks = [
    deck(['stratocumulus', 'cumulus', 'cumulonimbus'], 0.6, { shares: [1, 1, 1], base: 900, thickness: 9000 }),
    deck(['nimbostratus'], 0.7, { base: 500 }),
    deck(['cumulus', 'towering', 'nimbostratus'], 0.45, { base: 900 }),
    deck(['stratus', 'stratocumulus'], 1, { base: 400 }),
  ];
  // Part D: the last pass over a ground (a ridge 900 m high and rolling hills, laid round the camera), so the ground's say is held too.
  const ridge = new Float64Array(129 * 129);
  for (let j = 0; j < 129; j++) for (let i = 0; i < 129; i++) ridge[j * 129 + i] = 12.5 + 900 * Math.exp(-(((-16384 + 256 * i - 2000) / 3000) ** 2) / 2) + 200 * Math.sin((-16384 + 256 * j) / 5000);
  for (const [lv, gnd] of [[0.4, 0], [2.2, 0], [3.6, 0], [2.2, 1]]) {
    // The W2b fixer: smoothed at the dial's start, the grid narrower than the texels walked (its edge weight on the path too).
    if (gnd) setGround(CLOUD_GROUND, ridge, 129, -16384, -16384, 256, 12.5, 'a test ridge', T.groundSmooth);
    stand(decks, lv);
    if (gnd && !(run.planF[6] > 0)) throw new Error('the plan holds no ground');
    for (let l = 0; l < run.count; l++) {
      for (const ring of [0, 1]) {
        for (let k = 0; k < 400; k++) {
          const tx = ((k * 37) % 400) - 200 + (ring === 1 && k & 1 ? 0.25 : 0);
          const tz = ((k * 101) % 400) - 200 - (ring === 1 && k & 1 ? 0.25 : 0);
          const r = refTexel(l, ring, tx, tz);
          if (!r) continue;
          evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, l, ring, tx, tz, t);
          const got = [t.cover, t.mix, t.top, t.base, t.core, t.tower, t.level];
          n++;
          if (got.some((v, i) => !Object.is(v, r[i]))) {
            bad++;
            if (!worst) worst = JSON.stringify({ l, ring, tx, tz, got, want: r });
          }
        }
      }
    }
    if (gnd) clearGround(CLOUD_GROUND);
  }
  ok(n > 2000 && bad === 0, `the call-free texel is the map's own helpers composed, to the bit, at every layout channel (${n} texels of four decks at three levels and once over a ground, both rings${worst ? `; first apart ${worst}` : ''})`);
  // Nothing crosses a call: no function is called in it but Math's.
  const map = src('src/sky/clouds/cloudMap.ts');
  const body = map.slice(map.indexOf('export function evalTexel('), map.indexOf("/**\n * The far ring's samples a texel")).replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const calls = (body.match(/(?<![.\w])[A-Za-z_]\w*\s*\(/g) ?? []).filter((c) => !/^(if|for|while|function|evalTexel|emptyTexel|return)\s*\(/.test(c));
  ok(calls.length === 0, `the texel calls nothing but Math's and the empty texel's record (${calls.length ? calls.join(' ') : 'none'})`);
}

// ---------------------------------------------------------------------------------------------- 2. the rate and the kind at a place
{
  const t = new TexelOut();
  const N = 400;
  /** The rate over N texels of the near ring of layer 0: its least and most over the cover, the share raining, the kinds. */
  const survey = (): { cloud: number; minUnder: number; most: number; raining: number; kinds: number[]; under0: number } => {
    let cloud = 0;
    let minUnder = 1;
    let most = 0;
    let raining = 0;
    let under0 = 0;
    const kinds = [0, 0, 0, 0];
    for (let k = 0; k < N; k++) {
      evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, 0, 0, ((k * 37) % 400) - 200, ((k * 101) % 400) - 200, t);
      if (t.cover > 0.5) {
        cloud++;
        if (t.wet < minUnder) minUnder = t.wet;
      }
      if (t.wet > most) most = t.wet;
      if (t.wet > 0.01) {
        raining++;
        kinds[t.shower >= t.steady && t.shower >= t.drizzle ? RAIN_SHOWERS : t.steady >= t.drizzle ? RAIN_STEADY : RAIN_DRIZZLE]++;
      }
      if (t.wet > 1e-9 && t.cover < 1e-6) under0++;
    }
    return { cloud, minUnder, most, raining: raining / N, kinds, under0 };
  };
  const keep = { amp: T.weatherAmp };
  T.weatherAmp = 0;
  stand([deck(['cumulus'], 0.6)], 4);
  const cu = survey();
  ok(cu.most === 0 && cu.cloud > 0, `fair cumulus rains nothing at any level (its type's wet 0): ${cu.cloud} of ${N} texels cloud, the most rate ${cu.most}`);
  stand([deck(['nimbostratus'], 0.9)], 4);
  const ns = survey();
  ok(ns.minUnder > 0.4 && ns.kinds[RAIN_STEADY] > 0 && ns.kinds[RAIN_SHOWERS] === 0 && ns.kinds[RAIN_DRIZZLE] === 0 && ns.under0 === 0, `a nimbostratus deck at level 4 rains steadily under all its cover (least ${ns.minUnder.toFixed(2)} under cloud, ${(ns.raining * 100).toFixed(0)}% of the land), never where it lays none`);
  stand([deck(['stratus'], 1, { base: 300, thickness: 500 })], 3);
  const st = survey();
  ok(st.raining === 1 && st.most < 0.2 && st.minUnder > 0.02 && st.kinds[RAIN_DRIZZLE] === N, `a whole stratus deck at level 3 drizzles everywhere under it, lightly (${st.minUnder.toFixed(3)} to ${st.most.toFixed(3)}: its wet 0.15, a 500 m sheet a third of \`rainDepth\`)`);
  stand([deck(['stratus'], 1, { base: 300, thickness: 500 })], 1);
  ok(survey().most === 0, 'the same deck at level 1, under `wetFrom`, rains nothing: a grey day, not a wet one');
  // Step 3: the map's own rain rule by a deck's own thickness, held with Storms off (with them on a cumulonimbus deck stands to the
  // world's ceiling whatever its own thickness, a storm, and the rain at the player is the cut's own column's).
  STORM_TUNE.on = 0;
  stand([deck(['cumulonimbus'], 0.5)], 3);
  const cb = survey();
  // A shower falls from the core: under a heap's rim (cover there, core under `rainCore`), nothing.
  let rimDry = 0;
  let rims = 0;
  for (let k = 0; k < N; k++) {
    evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, 0, 0, ((k * 37) % 400) - 200, ((k * 101) % 400) - 200, t);
    if (t.cover > 0.5 && t.core < T.rainCore) {
      rims++;
      if (t.wet === 0) rimDry++;
    }
  }
  ok(cb.kinds[RAIN_SHOWERS] > 0 && cb.kinds[RAIN_STEADY] === 0 && cb.raining < cb.cloud / N && rims > 0 && rimDry === rims, `cumulonimbus at level 3 rains as showers from its cores alone: ${(cb.raining * 100).toFixed(0)}% of the land raining under ${((cb.cloud / N) * 100).toFixed(0)}% cloud, every one of ${rims} rim texels dry`);
  stand([deck(['cumulonimbus'], 0.5, { thickness: 500 })], 3);
  const thin = survey();
  ok(thin.most < cb.most * 0.5, `a shallow column rains less (\`rainDepth\`): the same deck 500 m thick rains at most ${thin.most.toFixed(2)} against ${cb.most.toFixed(2)}`);
  STORM_TUNE.on = 1;
  // The level the weather field gives the place: at the schedule's 1.2 the field's rises rain where the level alone would not.
  T.weatherAmp = keep.amp;
  stand([deck(['nimbostratus'], 0.9)], 1.2);
  const field = survey();
  T.weatherAmp = 0;
  stand([deck(['nimbostratus'], 0.9)], 1.2);
  const flat = survey();
  T.weatherAmp = keep.amp;
  ok(flat.most === 0 && field.most > 0, `rain follows the level the weather field gives each place: at level 1.2 the field rains on ${(field.raining * 100).toFixed(0)}% of this 50 km window (its rises reach past \`wetFrom\`), the level alone on none`);
  // The kinds sum to the rate.
  stand([deck(['stratocumulus', 'cumulus', 'cumulonimbus'], 0.7, { shares: [1, 1, 1] }), deck(['nimbostratus'], 0.5, { base: 500 })], 3.2, true);
  let sumWorst = 0;
  for (let l = 0; l < run.count; l++) {
    for (let k = 0; k < N; k++) {
      evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, l, 0, ((k * 37) % 400) - 200, ((k * 101) % 400) - 200, t);
      sumWorst = Math.max(sumWorst, Math.abs(t.shower + t.steady + t.drizzle - t.wet));
    }
  }
  ok(sumWorst < 1e-12, `a place's kinds sum to its rate, places forced to rain and dust storms included (worst ${sumWorst.toExponential(1)})`);
  // The kinds by type: showers from the heap types, steady from a wet sheet, drizzle from a sheet that rains little.
  const kindOf = (id: string): number => (showeryOf(CLOUD_TYPE_TUNE[id as never].cells) >= 1 ? RAIN_SHOWERS : CLOUD_TYPE_TUNE[id as never].wet >= 0.5 ? RAIN_STEADY : RAIN_DRIZZLE);
  ok(kindOf('cumulonimbus') === RAIN_SHOWERS && kindOf('towering') === RAIN_SHOWERS && kindOf('nimbostratus') === RAIN_STEADY && kindOf('stratus') === RAIN_DRIZZLE && kindOf('stratocumulus') === RAIN_DRIZZLE, 'the kinds by type: towering cumulus and cumulonimbus showers, nimbostratus steady rain, stratus and stratocumulus drizzle');
  ok(CLOUD_TYPES.length === 11, 'eleven types');
}

// ---------------------------------------------------------------------------------------------- 3. the read at the camera
{
  stand([deck(['cumulus', 'towering', 'cumulonimbus'], 0.5, { shares: [1, 1, 1], base: 900 })], 2.8);
  const place = new RainPlace();
  // The read is the stored ring's by the card's sampler: each raining layer's near-ring second slice r at the camera. (At "Heaps
  // draw the edge" one, where the cut stands only in ours' heaps, so the gate of the cut's cloud over the camera is one: section 3b.)
  const heapsWas = RECIPE_TUNE.heapsDraw;
  RECIPE_TUNE.heapsDraw = 1;
  let worst = 0;
  const N = CLOUD_MAP_RINGS.near.size;
  const a = new Uint8Array(N * N * 4);
  const b = new Uint8Array(N * N * 4);
  const s4 = new Float64Array(4);
  for (let k = 0; k < 24; k++) {
    I.camX = 1200.5 + k * 713.25;
    I.camZ = -3400.5 - k * 391.75;
    run.frame();
    rainAtCamera(run.stackF, run.typesF, run.planF, run.mf, T, run.count, new RainState(), place);
    evalRing(run.stackF, run.typesF, run.planF, run.mf, T, 0, 0, a, b);
    sampleRing(b, run.planF, 0, 0, 0, 0, s4);
    worst = Math.max(worst, Math.abs(place.rate - Math.min(1, s4[0])));
  }
  ok(worst <= 0.5 / 255 + 1e-9, `the camera's read is the stored ring's rate by the card's sampler there, to its rounding (worst ${(worst * 255).toFixed(3)}/255 over 24 places)`);
  RECIPE_TUNE.heapsDraw = heapsWas;
  // The ease: snapped at an arrival, then a step of the target eased over `rainFade`; `rainFollowsCloud` 0 is today's.
  const S = new RainState();
  S.tau = I.tau;
  stepRain(run.stackF, run.typesF, run.planF, run.mf, T, run.count, S);
  ok(RAIN_HERE.share === RAIN_HERE.target && RAIN_HERE.stamp === I.tau, 'an arrival snaps the share to what the cloud over the camera rains (no shower eased in over a world just come to)');
  RAIN_HERE.share = 0;
  S.lastTau = S.tau;
  S.readAt = S.tau;
  const want = RAIN_HERE.target;
  S.tau += 0.1;
  // Part D: the step as the clock holds it (0.1 s added to 1.8e9 s is 0.1 to seven figures), and the factor to a rounding: a
  // share as small as this camera's now rounds the two forms apart in their last bits.
  const dt = S.tau - S.lastTau;
  stepRain(run.stackF, run.typesF, run.planF, run.mf, T, run.count, S);
  const eased = RAIN_HERE.share;
  ok(Math.abs(eased - want * (1 - Math.exp(-dt / T.rainFade))) < 1e-12 && Math.abs(RAIN_HERE.factor - (1 + T.rainFollowsCloud * (eased - 1))) < 1e-12, `the share eases toward the read over \`rainFade\` (${T.rainFade} s) and the factor is 1 + rainFollowsCloud · (share − 1)`);
  const keep = T.rainFollowsCloud;
  T.rainFollowsCloud = 0;
  S.tau += 0.1;
  stepRain(run.stackF, run.typesF, run.planF, run.mf, T, run.count, S);
  ok(RAIN_HERE.factor === 1, 'at `rainFollowsCloud` 0 the factor is exactly 1: today\'s rain by the level alone');
  T.rainFollowsCloud = keep;
  // Reads come `rainEvery` apart on the shared clock, and a clock gone back reads at once.
  S.readAt = S.tau;
  const r0 = RAIN_HERE.reads;
  S.tau += T.rainEvery * 0.5;
  stepRain(run.stackF, run.typesF, run.planF, run.mf, T, run.count, S);
  const r1 = RAIN_HERE.reads;
  S.tau += T.rainEvery;
  stepRain(run.stackF, run.typesF, run.planF, run.mf, T, run.count, S);
  const r2 = RAIN_HERE.reads;
  S.tau -= 100;
  stepRain(run.stackF, run.typesF, run.planF, run.mf, T, run.count, S);
  ok(r1 === r0 && r2 === r0 + 1 && RAIN_HERE.reads === r0 + 2, `the twin is read every \`rainEvery\` (${T.rainEvery} s) of the shared clock, at once after the clock goes back`);
  // The ring: eight bearings at `rainRing`, the most rain on it and its kind.
  ok(RAIN_RING_N === 8 && RAIN_HERE.coming >= 0 && RAIN_HERE.coming <= 1, `the ring round the camera is read at eight bearings ${T.rainRing} m off (rain coming: ${RAIN_HERE.coming.toFixed(3)})`);
  // Two cameras at one place and moment read one rain (the map's lattices are the world's, not the camera's).
  I.camX = 5000.5;
  I.camZ = 7000.5;
  run.frame();
  rainAtCamera(run.stackF, run.typesF, run.planF, run.mf, T, run.count, new RainState(), place);
  const here = place.rate;
  I.camX = 5000.5 + 0;
  run.frame();
  run.frame();
  rainAtCamera(run.stackF, run.typesF, run.planF, run.mf, T, run.count, new RainState(), place);
  ok(place.rate === here, 'the read is a function of the world, the shared clock and the place alone');
  ok(RAIN_NONE === 0, 'none is nought');
}

// ---------------------------------------------------------------------------------------------- 3c. the reads spread (step 6b)
// The build before (d8b3fe4's `cloudRain.ts`, out of git, its imports pointed at today's modules, which it shares every other line with)
// against today's over the same frames: with `RAIN_SPREAD` 0 everything it writes to the bit at every frame; with it on, everything of the
// camera's read (the rate, its kinds, the target, the eased share and the factor) to the bit at every frame, and the ring's most, read a
// bearing a frame over the eight frames after the camera's read, the build before's own most from the same map and moment.
{
  const RAIN_SRC = 'src/sky/clouds/cloudRain.ts';
  const oldRaw = execFileSync('git', ['-C', root, 'show', `d8b3fe4:${RAIN_SRC}`], { encoding: 'utf8' }).replace(/from '(\.{1,2}\/[^']+)'/g, (_m, p: string) => `from '${pathToFileURL(resolve(root, 'src/sky/clouds', p)).href}'`);
  // (Step 3's notes of 4 December: the broad base's column, a line the gate gained after it and nothing to do with the spread, laid into the
  // build before's text where it stands in today's, so the two differ by the spread alone. Each line found once, or the test says so.)
  const BASE_AT = '  if (storm) STORM_K[2] = Math.max(own * (1 - kS) + (stack[s + 1] - base) * kS - STORM_K[1], 1);';
  const SLICE_AT = "import { READ_IN, READ_LIFE, READ_OUT, stormReadKept } from '";
  const baseLaid = oldRaw.split(BASE_AT).length === 2 && oldRaw.split(SLICE_AT).length === 2;
  const oldText = oldRaw
    .replace(SLICE_AT, "import { READ_IN, READ_LIFE, READ_OUT, READ_TWO, stormReadKept } from '")
    .replace(BASE_AT, `${BASE_AT}\n  if (storm && READ_OUT[1] > 0) STORM_K[2] = Math.max(STORM_K[2], own * (1 - READ_OUT[1]) + (stack[s + 1] - base) * READ_OUT[1] - READ_TWO[0]);`);
  const nowText = readFileSync(resolve(root, RAIN_SRC), 'utf8');
  ok(baseLaid && /if \(storm && READ_OUT\[1\] > 0\) STORM_K\[2\] = Math\.max\(STORM_K\[2\], own \* \(1 - READ_OUT\[1\]\) \+ \(stack\[s \+ 1\] - base\) \* READ_OUT\[1\] - READ_TWO\[0\]\);/.test(nowText), "the build before's text takes the broad base's line where today's holds it (its storm column and its import found once each)");
  const tmp = mkdtempSync(join(tmpdir(), 'swg3js-rain-'));
  process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
  writeFileSync(join(tmp, 'cloudRain.ts'), oldText);
  const OLDR = await import(pathToFileURL(join(tmp, 'cloudRain.ts')).href);
  const tau0 = I.tau;
  const cam0 = [I.camX, I.camZ];
  stand([deck(['cumulus', 'towering', 'cumulonimbus'], 0.55, { shares: [1, 1, 1], base: 900 }), deck(['nimbostratus'], 0.5, { base: 600 })], 3.1);
  const FIELDS = ['rate', 'shower', 'steady', 'drizzle', 'kind', 'coming', 'comingKind', 'target', 'share', 'factor', 'reads', 'stamp'] as const;
  const CAMERA = FIELDS.filter((f) => f !== 'coming' && f !== 'comingKind');
  type Frame = { dtau: number; move: boolean };
  type Way = { step: (s: Any) => void; S: Any; spread: number; here: Record<string, number>; out: number[][]; after?: (s: Any) => void };
  // The ways run side by side over one run of frames (each frame's clock step, and whether the map moves under it: the camera on and
  // `run.frame`), each its own state and its own copy of RAIN_HERE put back before its step, the rows of RAIN_HERE after each.
  const runAll = (ways: Way[], frames: Frame[]): void => {
    forgetRainHere();
    for (const w of ways) w.here = Object.fromEntries(FIELDS.map((k) => [k, (RAIN_HERE as Any)[k]]));
    for (const f of frames) {
      I.tau += f.dtau;
      if (f.move) {
        I.camX += 137.25;
        I.camZ -= 91.5;
        run.frame();
      }
      for (const w of ways) {
        for (const k of FIELDS) (RAIN_HERE as Any)[k] = w.here[k];
        RAIN_SPREAD[0] = w.spread;
        w.S.tau = I.tau;
        w.step(w.S);
        w.after?.(w.S);
        for (const k of FIELDS) w.here[k] = (RAIN_HERE as Any)[k];
        w.out.push(FIELDS.map((k) => w.here[k]));
      }
    }
    RAIN_SPREAD[0] = 1;
  };
  const oldStep = (S: Any): void => OLDR.stepRain(run.stackF, run.typesF, run.planF, run.mf, T, run.count, S);
  const newStep = (S: Any): void => stepRain(run.stackF, run.typesF, run.planF, run.mf, T, run.count, S);
  const way = (step: (s: Any) => void, S: Any, spread: number, after?: (s: Any) => void): Way => ({ step, S, spread, here: {}, out: [], after });
  // Part A: the map moving every frame at sixty a second, a clock that leaps on (over five seconds) and one gone back on the way.
  const moving: Frame[] = [];
  for (let k = 0; k < 90; k++) moving.push({ dtau: k === 40 ? 9 : k === 62 ? -2 : 1 / 60, move: true });
  const A = [way(oldStep, new OLDR.RainState(), 1), way(newStep, new RainState(), 0), way(newStep, new RainState(), 1)];
  runAll(A, moving);
  const [before, off, on] = A.map((w) => w.out);
  const same = (a: number[][], b: number[][], keys: readonly string[]): string => {
    for (let f = 0; f < a.length; f++) for (const k of keys) {
      const i = FIELDS.indexOf(k as never);
      if (!Object.is(a[f][i], b[f][i])) return `frame ${f} ${k}: ${a[f][i]} against ${b[f][i]}`;
    }
    return '';
  };
  const reads = before[before.length - 1][FIELDS.indexOf('reads')];
  const offWhy = same(before, off, FIELDS);
  ok(offWhy === '' && reads >= 6, `spread off, every field of the rain's read is the build before's to the bit at each of 90 moving frames (${reads} reads, a leap and a clock gone back among them)${offWhy ? `: ${offWhy}` : ''}`);
  const camWhy = same(before, on, CAMERA);
  ok(camWhy === '', `spread on, the camera's read, the target, the eased share and the factor are the build before's to the bit at every frame${camWhy ? `: ${camWhy}` : ''}`);
  // Part B: the map and the clock held still for the frames of a round (a read every 0.3 s of the clock, the map moved only then), so
  // each round's eight bearings stand at the read's own map and moment: the most they publish at its end is the build before's most.
  const still: Frame[] = [];
  for (let r = 0; r < 6; r++) {
    still.push({ dtau: 0.3, move: true });
    for (let k = 0; k < 10; k++) still.push({ dtau: 0, move: false });
  }
  const ks: number[] = [];
  const B = [way(oldStep, new OLDR.RainState(), 1), way(newStep, new RainState(), 1, (S: Any) => ks.push(S.ringK))];
  runAll(B, still);
  const [bS, nS] = B.map((w) => w.out);
  const iC = FIELDS.indexOf('coming');
  const iK = FIELDS.indexOf('comingKind');
  let why = '';
  let rained = 0;
  for (let r = 0; r < 6 && !why; r++) {
    const f = r * 11;
    if (bS[f][iC] > 0) rained++;
    // The first round is an arrival's (the ring whole at once in both); after it, the round's end is the eighth frame after the read.
    const end = r === 0 ? f : f + 8;
    if (!(Object.is(nS[end][iC], bS[f][iC]) && Object.is(nS[end][iK], bS[f][iK]))) why = `round ${r}: ${nS[end][iC]} against ${bS[f][iC]}`;
    if (r > 0 && !why) {
      for (let k = 1; k <= 7; k++) if (ks[f + k] !== k) why = `round ${r}: bearing ${ks[f + k]} after frame ${k}`;
      if (!Object.is(nS[f + 7][iC], bS[f - 11][iC])) why = `round ${r}: the round before's most not held until the end`;
    }
  }
  ok(why === '' && rained >= 3, `spread on, a round of the ring is read one bearing a frame after the camera's read, the round before's most held until its eighth, and its most is the build before's from the same map and moment (${rained} of 6 rounds with rain coming)${why ? `: ${why}` : ''}`);
  // The sections after this one start from the clock and the camera it found.
  I.tau = tau0;
  I.camX = cam0[0];
  I.camZ = cam0[1];
}

// ---------------------------------------------------------------------------------------------- 3b. rain under the cut's cloud
// The role swap's fixer: since the role swap the noise draws every low cloud ("Heaps draw the edge" 0), while the map's rain falls
// from ours' heaps' cores, so a player in a gap of his clouds was rained on from clear sky. A low layer now rains from the cut's own
// clouds (`cloudRain.ts`' `cutGate`: the place's whole rate where the cut draws cloud over it). Held here by the check's own measure: the game's twin and the
// game's cut (`recipeAt` on his exact noise at the march's offsets, every channel, sixteen heights a column) over a grid of camera
// places under a wet cumulonimbus deck, the read at each the game's own `rainAtCamera`.
{
  const io = new Float64Array(8);
  const px: number[] = [];
  let redWorst = 0;
  let seed = 977;
  const rnd = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let k = 0; k < 300; k++) {
    const x = rnd();
    const y = rnd();
    const z = rnd();
    const d = [0.3, 0, 0.45, 0.5, 0.8, 1][k % 6];
    io[0] = x;
    io[1] = y;
    io[2] = z;
    io[3] = d;
    shapeTexelInto(io);
    shapeTexelOf(NOISE_KIT_NUM, x, y, z, d, px);
    for (let c = 0; c < 4; c++) redWorst = Math.max(redWorst, Math.abs(io[4 + c] - px[c]));
  }
  ok(redWorst === 0, `the rain's read of his red (\`shapeRedInto\`, call-free) is the shape volume's own sums (\`shapeTexelOf\`) to the bit (300 places, six dilations; worst ${redWorst})`);
  stand([deck(['cumulonimbus'], 0.5)], 3.5);
  const R = RECIPE_TUNE;
  const saved = { ...R };
  const t = new TexelOut();
  const place = new RainPlace();
  const st = new RainState();
  const row = new Float64Array(RECIPE_CUT_N);
  recipeCutRowInto(R.dilate, row);
  const fr = newRecipeFrame();
  const lo = newRecipeLow();
  const [fromKey, toKey] = RECIPE_CURVE_KEYS.cumulonimbus;
  const typeV = RECIPE_TYPE_VALUE.cumulonimbus;
  const x0 = I.camX;
  const z0 = I.camZ;
  const counts = { places: 0, rainGated: 0, clearGated: 0, rainMap: 0, clearMap: 0, kinds: 0, stormy: 0 };
  for (let j = 0; j < 24; j++) {
    for (let i = 0; i < 24; i++) {
      I.camX = x0 - 12_000 + i * 1000 + 0.25;
      I.camZ = z0 - 12_000 + j * 1000 + 0.25;
      run.frame();
      st.tau = I.tau;
      st.camX = I.camX;
      st.camZ = I.camZ;
      st.drift = run.fullDrift;
      R.heapsDraw = 0;
      rainAtCamera(run.stackF, run.typesF, run.planF, run.mf, T, run.count, st, place);
      const gated = place.rate;
      counts.kinds = Math.max(counts.kinds, Math.abs(place.shower + place.steady + place.drizzle - place.rate));
      R.heapsDraw = 1;
      rainAtCamera(run.stackF, run.typesF, run.planF, run.mf, T, run.count, st, place);
      const map = place.rate;
      R.heapsDraw = 0;
      // The cut's cloud anywhere in the column over the camera, by the game's own functions (the check's measure).
      const lb = run.stackF[0];
      const lt = run.stackF[1];
      const texel = run.planF[18];
      evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, 0, 0, run.planF[0] / texel - 0.5, run.planF[1] / texel - 0.5, t);
      cutTexelInto(t, T);
      const d = recipeNumbers(T.towerGain);
      const band = recipeBandOf(SHAPE_NUM, t.localCover, t.cells, T.heapEdge, T.edgeMin + T.edgeSpan * run.stackF[3]);
      const st0 = Math.max(R.shapeTile, 1);
      const dx = run.fullDrift[0] * (R.slide + R.shapeSlide);
      const dz = run.fullDrift[1] * (R.slide + R.shapeSlide);
      const up = (R.rise + R.shapeRise) * I.tau;
      let most = 0;
      for (let k = 0; k < 16; k++) {
        const y = lb + ((lt - lb) * (k + 0.5)) / 16;
        const u = (I.camX - dx) / st0;
        const v = (y - up) / st0;
        const w = (I.camZ - dz) / st0;
        shapeTexelOf(NOISE_KIT_NUM, u - Math.floor(u), v - Math.floor(v), w - Math.floor(w), R.dilate, px);
        const s = { y, layerBase: lb, layerTop: lt, heapBase: Math.min(lb + t.base, lt - 1), reach: t.reach, tower: t.towerCut, cover: t.localCover, rank: t.rankMix, band, wet: t.wetPlace, gs: R[fromKey], ge: R[toKey], typeV, shape: [px[0], px[1], px[2], px[3]], detail: null };
        most = Math.max(most, recipeAt(s, d, row, fr, lo));
      }
      const clear = !(most > 0.02);
      // (Step 3's parts 5 and 6 and his notes of 4 December: a place under a storm's core, broad base or ring stands the storm's column,
      // which this check's line does not draw: left out here, counted, the storms' own suites holding their columns.)
      READ_IN[0] = 0;
      READ_IN[1] = 0;
      READ_IN[2] = 0;
      stormReadKept(run.planF);
      if (run.stackF[27] < -0.5 && READ_LIFE[3] > 0) {
        counts.stormy++;
        continue;
      }
      counts.places++;
      if (gated > 0.02) counts.rainGated++;
      if (gated > 0.02 && clear) counts.clearGated++;
      if (map > 0.02) counts.rainMap++;
      if (map > 0.02 && clear) counts.clearMap++;
    }
  }
  Object.assign(R, saved);
  I.camX = x0;
  I.camZ = z0;
  const shareG = counts.clearGated / Math.max(counts.rainGated, 1);
  const shareM = counts.clearMap / Math.max(counts.rainMap, 1);
  ok(counts.rainMap > 50 && shareM > 0.05 && shareG <= 0.04 && shareG < shareM / 3 && counts.rainGated > 0.5 * counts.rainMap && counts.kinds < 1e-12, `under a wet cumulonimbus deck at "Heaps draw the edge" nought the player's rain falls from the cut's own clouds: of ${counts.rainGated} raining places of ${counts.places} (${counts.stormy} under a storm's weight left out), ${counts.clearGated} (${(shareG * 100).toFixed(1)}%) have no cloud anywhere in the column over them by the check's line (his density a fiftieth of a whole cloud's: what is left are thin rims, his eroded value over nought at the column's foot), where the map's rain from ours' heaps' cores rained on ${counts.rainMap}, ${counts.clearMap} of them clear columns (${(shareM * 100).toFixed(1)}%); the kinds sum to the rate (worst ${counts.kinds.toExponential(1)})`);
}

// ---------------------------------------------------------------------------------------------- 4. each cloud at its own height
{
  const sc = baseScaleOf(T);
  const b = (enc: number): number => heapBaseOf(SHAPE_NUM, 1000, 2500, enc, sc);
  ok(b(0.5) === 1000 && b(1) === 1000 + sc && b(0) === 1000 - sc && Math.abs(b(baseEncOf(-120, sc)) - 880) < 1e-9, `the march reads a heap's own base: the layer's at 0.5, \`baseSpread\` (${T.baseSpread} m) either way at the channel's ends (\`heapBaseOf\`)`);
  // The bands reach `baseSpread` under each layer's base.
  stand([deck(['cumulus'], 0.5, { base: 1000 })], 2);
  const bands = new Float32Array(run.bandsF.length);
  const keep = BAND_UNDER[0];
  BAND_UNDER[0] = 0;
  packBands(run.stackF, run.count, bands, run.sf.bandTop);
  const lo0 = bands[0];
  BAND_UNDER[0] = T.baseSpread;
  packBands(run.stackF, run.count, bands, run.sf.bandTop);
  BAND_UNDER[0] = keep;
  ok(Math.abs(lo0 - bands[0] - T.baseSpread) < 1e-3 && run.bandsF[0] === bands[0], `the march's band reaches \`baseSpread\` under the layer's base (${lo0.toFixed(0)} to ${bands[0].toFixed(0)} m), as the run packs it`);
  // The map's bases differ across the sky: close within a few km, apart between air masses.
  const t = new TexelOut();
  let lo = Infinity;
  let hi = -Infinity;
  for (let k = 0; k < 400; k++) {
    evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, 0, 1, ((k * 37) % 256) - 128, ((k * 101) % 256) - 128, t);
    lo = Math.min(lo, t.base);
    hi = Math.max(hi, t.base);
  }
  ok(hi - lo > T.baseSpread * 0.8 && hi <= T.baseSpread && lo >= -T.baseSpread, `bases over ±128 km span ${(hi - lo).toFixed(0)} m within ±${T.baseSpread} m: the sky no longer stands on one plane`);
}

// ---------------------------------------------------------------------------------------------- 5. the wiring, as text
{
  const march = src('src/sky/clouds/cloudMarch.ts');
  // (The cut's column above, from its place's base, the heap's base eased by "Bases from the map", stands.)
  ok(/const b0 = float\(heapBaseOf\(SHAPE_NODE, s0\.x, s0\.y, m\.z, R\.t11\.x\)\)/.test(march) && /const above = max\(col\.base\.add\(colM\)\.sub\(y\), 0\);/.test(march) && /u\.t11\.x = CLOUD_FEED\.baseScale;/.test(march), "the march reads each heap's base from the map's first slice (one picture, no second read) for its share, its column above (from the sample's own height) and its belly");
  const gpu = src('src/sky/clouds/cloudMapGpu.ts');
  // Part D: the mix channel the weights' type coordinate (`tau`). The second slice (rate, core, tower, level from −2 to 6) is
  // the twin's alone since the shape rebuild's step 2: the rain at the camera reads the twin's, and the ring compute stores the
  // first and third slices of what the texel's graph answers, never the second.
  ok(/out\.assign\(vec4\(cov\.clamp\(0, 1\), tau\.mul\(keep\), float\(0\.5\)\.add\(base\.mul\(keep\)\.mul\(0\.5\)\.div\(t6v\.w\)\)\.clamp\(0, 1\), float\(1\)\.add\(top\.sub\(1\)\.mul\(keep\)\)\.clamp\(0, 1\)\)\);/.test(gpu) && /const keep = select\(extra\.y\.greaterThan\(0\.5\), float\(1\), min\(c0\.div\(EMPTY_FROM\), 1\)\)\.toVar\(\);/.test(gpu) && /const st = storageTexture\(target, ivec2\(i, j\), v\)\.depth\(l\);/.test(gpu), "the card writes (cover, type coordinate, base, top), eased to the empty texel's near none, into the first slice's picture as the twin stores it");
  ok(/if \(ring === 0\) \[v, , v3\] = texelN\(l, 0, tx, tz\);/.test(gpu) && /const \[a, , a3\] = texelN\(l, 1, /.test(gpu) && !/\bout2\b/.test(gpu.slice(gpu.indexOf('const ringNode = '), gpu.indexOf('// ------------------------------------------------------------------ the face'))), 'and the rain\'s slice (rate, core, tower, level) is the twin\'s alone: neither ring\'s compute stores it, so the rain at the camera reads the twin');
  const runText = src('src/sky/clouds/cloudRun.ts');
  // Part D: the bands reach the spread and the ground's share under the world's ground.
  // The W2b fixer (part D's checker, item 6): the base channel's one rule (`baseScaleKept`) for the run and the tests' frames.
  ok(/baseScaleKept\(T, G\);\s*BAND_UNDER\[0\] = BASE_IO\[2\];/.test(runText) && /stepRain\(this\.stackF, this\.typesF, this\.planF, mf, T, this\.count, rs\);/.test(runText), "the run packs the bands under each base by the base channel's one rule and reads the rain each frame after the plan (the allocation suite's frame, `cloudAlloc.test.ts`)");
  const weather = src('src/world/weather.ts');
  ok(/stepWet\(this\.wet, dt, this\.rain \* this\.fallHere, this\.snow \* this\.fallHere,/.test(weather) && /if \(\(ch\.kind === 'rain' \|\| ch\.kind === 'snow'\) && this\.fallHere !== 1\) ch\.handle\.rateScale \*= this\.fallHere;/.test(weather) && /this\.rainQuiet <= RAIN_HERE_STALE && fresh >= -RAIN_HERE_STALE && fresh <= RAIN_HERE_STALE \? clamp01\(RH\.factor\) : 1/.test(weather), "the weather takes the factor while the clouds go on writing it (their count moved within 2 s of frames) and wrote it this second: the game's rain and snow sheets and the wet ground's step");
  const world = src('src/world/world.ts');
  ok(/fallShare\(snowFalls \? fx\.snow : fx\.rain, this\.weather\.fallDensity, ws\.outside\) \* this\.weather\.fallHere/.test(world), "and our rain's share of its slots");
  // The dials: each with a start and a range, and a README row.
  const dials = ['rainCore', 'rainTower', 'rainDepth', 'rainFollowsCloud', 'rainFull', 'rainFade', 'rainEvery', 'rainRing'] as const;
  ok(dials.every((k) => typeof T[k] === 'number' && T[k] >= CLOUD_MAP_TUNE_RANGE[k][0] && T[k] <= CLOUD_MAP_TUNE_RANGE[k][1]) && T.rainFollowsCloud === 1 && T.rainFade === 20 && T.rainCore === 0.35 && T.rainDepth === 1500, 'the rain\'s dials start in their ranges: follows 1, fade 20 s, a core of 0.35, 1,500 m of depth');
  const readme = src('README.md');
  ok(dials.every((k) => readme.includes(k)), 'each rain dial is in the README');
}

// ---------------------------------------------------------------------------------------------- 6. the bench's held clock
{
  // A hold eases over the shared clock; under a clock that stands still (the bench's) `now` reaches it at once.
  run.holdLevel(null);
  I.tau += 1000;
  run.frame();
  const was = run.level;
  run.holdLevel(was < 2 ? 3.5 : 0.5);
  run.frame();
  const eased = run.level;
  run.holdNow();
  run.frame();
  ok(eased === was && run.level === (was < 2 ? 3.5 : 0.5), `a hold under a clock standing still stays where it began (${eased.toFixed(2)}) until \`now\` reaches it at once (${run.level})`);
  run.holdLevel(null);
}

// ---------------------------------------------------------------------------------------------- 7. part C's checker, fixed
// The W2b fixer: the world's rows say which levels are wet (item 1); a raining deck's rain falls through its embedded heaps
// (item 2); the weather stops taking a factor the clouds no longer write (item 6).
{
  const t = new TexelOut();
  const N = 400;
  const survey = (): { raining: number; cloud: number; cloudDry: number; steadyHeaps: number; heaps: number } => {
    let raining = 0;
    let cloud = 0;
    let cloudDry = 0;
    let heaps = 0;
    let steadyHeaps = 0;
    for (let k = 0; k < N; k++) {
      evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, 0, 0, ((k * 37) % 400) - 200, ((k * 101) % 400) - 200, t);
      if (t.wet > 0.01) raining++;
      if (t.cover > 0.8) {
        cloud++;
        if (!(t.wet > 0.01)) cloudDry++;
        // A place the mix lays as fair cumulus whole (the type coordinate nought): what rain it has is the deck's.
        if (t.mix < 1e-3) {
          heaps++;
          if (t.steady > t.drizzle && t.steady > t.shower) steadyHeaps++;
        }
      }
    }
    return { raining: raining / N, cloud, cloudDry, steadyHeaps, heaps };
  };
  const keepAmp = T.weatherAmp;
  T.weatherAmp = 0;
  // Item 1: a deck like Talus's (stratocumulus with cumulus, nimbostratus from the first level) at level 1, under `wetFrom`.
  const talusLike = deck(['stratocumulus', 'cumulus', 'nimbostratus'], 0.8, { shares: [[0.7, 0.6, 0.5, 0.3, 0.2], [0.3, 0.2, 0.2, 0.2, 0.1], [0, 0.2, 0.3, 0.5, 0.7]], base: 900, thickness: 3000 });
  const withRows = (fall: number[] | null): ReturnType<typeof survey> => {
    RAIN_ROWS.on = fall ? 1 : 0;
    for (let k = 0; k < 5; k++) RAIN_ROWS.fall[k] = fall ? fall[k] : 0;
    RAIN_ROWS.version++;
    stand([talusLike], 1);
    return survey();
  };
  const none = withRows(null);
  const talusRows = withRows([0, 0.35, 0.6, 1, 1]);
  const wetAt = run.mf.rowsWet.join(',');
  T.wetFromRows = 0;
  const dial0 = withRows([0, 0.35, 0.6, 1, 1]);
  T.wetFromRows = 1;
  const nabooRows = withRows([0, 0, 0, 1, 1]);
  ok(none.raining === 0 && dial0.raining === 0 && nabooRows.raining === 0 && talusRows.raining > 0.5 && wetAt === '0,1,1,1,1', `rows that rain from the first level make level 1 wet for the clouds' rain (${(talusRows.raining * 100).toFixed(0)}% of the window raining at level 1; the frame's rows ${wetAt}); with no rows, the dial at nought or rows that rain only from level 3, the ramp alone calls level 1 dry (none)`);
  // Item 2: a closed rain deck at level 4 with fair cumulus patches in it (shares as Kashyyyk's: cumulus, towering, nimbostratus).
  RAIN_ROWS.on = 0;
  RAIN_ROWS.version++;
  const kashLike = deck(['cumulus', 'towering', 'nimbostratus'], 1, { shares: [[0.6, 0.5, 0.3, 0.2, 0.2], [0.4, 0.4, 0.3, 0.2, 0.1], [0, 0.1, 0.4, 0.6, 0.7]], base: 900, thickness: 4500 });
  stand([kashLike], 4);
  const emb = survey();
  T.rainEmbed = 0;
  stand([kashLike], 4);
  const bare = survey();
  T.rainEmbed = 1;
  ok(emb.cloud > 0.9 * N && emb.cloudDry === 0 && bare.cloudDry > 0 && emb.heaps > 0 && emb.steadyHeaps === emb.heaps, `a closed rain deck at level 4 rains under all its cloud, its fair cumulus patches with it as steady rain (${emb.cloudDry} of ${emb.cloud} cloudy places dry, ${emb.steadyHeaps} of ${emb.heaps} cumulus places steady); at \`rainEmbed\` 0, ${bare.cloudDry} dry`);
  // A showery deck of heap types alone keeps its dry rims: no sheet type, nothing embedded.
  stand([deck(['cumulus', 'cumulonimbus'], 0.5, { shares: [1, 1] })], 3);
  let rims = 0;
  let rimDry = 0;
  for (let k = 0; k < N; k++) {
    evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, 0, 0, ((k * 37) % 400) - 200, ((k * 101) % 400) - 200, t);
    if (t.cover > 0.5 && t.core < T.rainCore) {
      rims++;
      if (t.wet === 0) rimDry++;
    }
  }
  ok(rims > 0 && rimDry === rims, `a showery deck of heap types keeps its gaps: every one of ${rims} rim texels dry`);
  T.weatherAmp = keepAmp;
  // Item 6: each frame of the read is a write the weather counts; an arrival and a departure forget the last world's.
  const w0 = RAIN_HERE.writes;
  I.tau += 1;
  run.frame();
  I.tau += 1;
  run.frame();
  const wrote = RAIN_HERE.writes - w0;
  forgetRainHere();
  const runText = src('src/sky/clouds/cloudRun.ts');
  const attachAt = runText.indexOf('  attach(o:');
  const detachAt = runText.indexOf('  detach(): void {');
  ok(wrote === 2 && RAIN_HERE.stamp < -1e11 && RAIN_HERE.factor === 1 && runText.indexOf('forgetRainHere();', attachAt) < runText.indexOf('deckOf(deck', attachAt) && runText.indexOf('forgetRainHere();', detachAt) > detachAt, `the read counts its writes (${wrote} in two frames), and an arrival and a departure forget the last world's (the stamp put back, the factor 1)`);
  // The check's snapshot copies every field of the map's frame (a field left out held the card to a twin that never read it: the
  // rows' wet levels made 194/255 in the rain on Yavin 4 before the fixer copied them).
  const mapText = src('src/sky/clouds/cloudMap.ts');
  const frameBody = mapText.slice(mapText.indexOf('export class CloudMapFrame {'), mapText.indexOf('\n}\n', mapText.indexOf('export class CloudMapFrame {')));
  const fields = [...frameBody.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/^\s+(?:readonly\s+)?(\w+)\s*=/gm)].map((m) => m[1]);
  const snapBody = runText.slice(runText.indexOf('function snapshot('), runText.indexOf('\n}\n', runText.indexOf('function snapshot(')));
  const left = fields.filter((f) => !new RegExp(`mf\\.${f}\\b`).test(snapBody));
  ok(fields.length >= 12 && left.length === 0, `the check's snapshot of the map's frame copies all ${fields.length} of its fields (${left.length ? `left out: ${left.join(', ')}` : 'none left out'})`);
  // The dials of this round, in their ranges and the README.
  const fix = ['wetFromRows', 'rainEmbed', 'towerStorm', 'groundSmooth', 'orogRoom'] as const;
  const readme = src('README.md');
  ok(fix.every((k) => typeof T[k] === 'number' && T[k] >= CLOUD_MAP_TUNE_RANGE[k][0] && T[k] <= CLOUD_MAP_TUNE_RANGE[k][1] && readme.includes(`\`${k}\``)), "the fixer's dials start in their ranges and each has its README row");
}

// ---------------------------------------------------------------------------------------------- the high clouds' sheet rains nothing
// An ice type is dry, so in ordinary weather its layer never rained; in a place that forces rain it did while the cut drew that layer, and now
// the layer is a flat sheet of ice, with no cloud of the cut's in it for rain to fall from. The same ice mixed into a lower layer, which the
// cut still draws, rains there as it did.
{
  const Wet = await withFault<typeof import('../../../src/sky/clouds/cloudRain.ts')>('src/sky/clouds/cloudRain.ts', ' || stack[s + STACK_MARK] > 0.5) return false;', ') return false;');
  const place = new RainPlace();
  /** The mean rate over sixteen places in the rain's own place, as today's read has it and as the faulted one does, at the same moment. */
  const rainOver = (layers: Record<string, unknown>[]): [number, number] => {
    I.camX = 900.5;
    I.camZ = -4000.5;
    stand(layers, 2, true);
    const sum: [number, number] = [0, 0];
    for (let k = 0; k < 16; k++) {
      I.camX = 900.5 + 400 * ((k % 4) - 1.5);
      I.camZ = -4000.5 + 400 * (Math.floor(k / 4) - 1.5);
      run.frame();
      [rainAtCamera, Wet.rainAtCamera].forEach((read, q) => {
        const S1 = new RainState();
        S1.camX = I.camX;
        S1.camZ = I.camZ;
        read(run.stackF, run.typesF, run.planF, run.mf, T, run.count, S1, place);
        sum[q] += place.rate / 16;
      });
    }
    return sum;
  };
  const alone = rainOver([deck(['cirrus', 'cirrostratus'], 0.9, { base: 8000 })]);
  const mixedIn = rainOver([deck(['stratocumulus', 'cirrus'], 0.9, { base: 1500, shares: [0.5, 0.5] })]);
  ok(alone[0] === 0 && alone[1] > 0.01, `in a place that forces rain the high clouds' sheet rains nothing (${alone[0]}; ${alone[1].toFixed(3)} with the planted fault, the sheet's mark not looked at)`);
  ok(mixedIn[0] > 0.01 && mixedIn[0] === mixedIn[1], `and a layer the cut draws, with ice mixed into it, rains to the bit what it did (${mixedIn[0].toFixed(3)})`);
}

void CloudMapFrame;
console.log(`\ncloudRain: ${checks} checks passed`);
