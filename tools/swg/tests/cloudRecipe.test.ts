// His cut on our map (the one model of 3 December; after the method of the 2016 Stingray clouds plugin and post): the pure module
// `cloudRecipe.ts`, which the bake's computes and the march's density are built from, run here with numbers, the map's twin that
// hands it its numbers, and the one program over a stand-in renderer. Every check runs the game's own code:
//   1. the noise twin tiles: each picture is the same a whole tile away and continuous across its edges;
//   2. its ranges: each channel uses its eight bits;
//   3. the identities in the notes' "Exact addenda": the plain-sum Perlin, squared F1 with one point a cell and the half-cell shift,
//      the subtractive octaves, the green as one minus the very Worley that dilates the red, the detail's red and alpha one channel,
//      the dilation (at 0.3 his (p + 0.6 w) 0.659), the off-two periods;
//   4. the cover's calibration: the shipped table built again by the game's own builder and held to the bit, falling as the cover
//      rises, and a cover of x letting about x of an independent sample of the red through;
//   5. THE ANCHOR: with the heaps ignored, every column the whole layer, no wetness, his base ramp and density rise over his 3,500 m
//      layer, the cut's density at every point is the recipe's of 5b7bfff (its module read out of git) at his coverage c = (W +
//      0.3) / 1.2, within float rounding; and his three height curves are the dials' starts;
//   6. the allowance: the local cover at "Heaps draw the edge" 0, nothing outside the map's band at 1, more cover more cloud at every
//      rank and setting, its mean over the layer's ranks the cover at every setting; the blended rank uniform at any mix;
//   7. over the map's twin (a cumulus deck stood on Naboo): the mean cloud share over a 256 km patch near the layer's Cover at every
//      setting of the dial, nothing outside ours' heaps at 1, the high flag and the third slice's two forms, the wetness;
//   8. the column, the frame and the wetness's dials;
//   9. the wrap of every offset;
//  10. the one program: the pass builds one march with the cut in it, warms it against its two targets, bakes his noise with ours
//      and draws nothing until both are whole; a moved dilation bakes again; the march calls the pure functions, reads every picture
//      at a named level, and keeps ours' body for high layers;
//  11. the dials: every one in the menu's order with its label and note, its range holding its start, the console's clamps.
//
// Run: node tools/swg/tests/cloudRecipe.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import {
  DETAIL_CELLS,
  NOISE_KIT_NUM,
  NOISE_NUM,
  RECIPE_ASK,
  RECIPE_CURTAIN,
  RECIPE_CURVE_KEYS,
  RECIPE_CUT_DILATES,
  RECIPE_CUT_N,
  RECIPE_CUT_SAMPLES,
  RECIPE_CUT_WHOLE,
  RECIPE_EDGE_REACH,
  RECIPE_FRAME_FLOATS,
  RECIPE_LAYER_FLOATS,
  RECIPE_RANGE,
  RECIPE_SALT,
  RECIPE_SIZES,
  RECIPE_SLOT,
  RECIPE_SPEC,
  RECIPE_START,
  RECIPE_TUNE,
  RECIPE_TYPE_VALUE,
  SHAPE_CELLS,
  curlTexelOf,
  detailTexelOf,
  dilateOf,
  fbm2Of,
  gradientOf,
  newRecipeColumn,
  newRecipeFrame,
  newRecipeLow,
  newRecipeWired,
  offTwoPeriods,
  pcg3Number,
  perlinOctaveOf,
  rankBlendOf,
  recipeAllowanceOf,
  recipeAt,
  recipeBandOf,
  recipeColumnOf,
  recipeCoreOf,
  recipeCoverOfCut,
  recipeCutFrameOf,
  recipeCutOf,
  recipeCutRowInto,
  recipeCutTableOf,
  recipeCutWiredOf,
  recipeDensityWiredOf,
  recipeFrameInto,
  recipeNumbers,
  recipeRedSampleOf,
  recipeRiseOf,
  recipeSlopeOf,
  shapeRedPartsOf,
  shapeTexelOf,
  tuneRecipe,
  worley3Of,
  worleyF1Of,
  type RecipeFeed,
  type RecipeIn,
} from '../../../src/sky/clouds/cloudRecipe.ts';
import { SHIPPED_CUTS, SHIPPED_CUT_SAMPLES } from '../../../src/sky/clouds/cloudRecipeTables.ts';
import { SHAPE_NUM } from '../../../src/sky/clouds/cloudShape.ts';
import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_STACK_FLOATS, CLOUD_TYPES, cleanLayer, cloudLayerHigh, newCloudLayer, newStackFrame, packStack } from '../../../src/sky/clouds/cloudLayers.ts';
import { loadOld } from './oldModules.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const src = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../../src/${rel}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const K = NOISE_KIT_NUM;
const O = NOISE_NUM;
// A seeded walk of places (no Math.random: the same places every run).
let seedN = 12345;
const rnd = (): number => {
  seedN = (Math.imul(seedN, 1103515245) + 12345) >>> 0;
  return seedN / 4294967296;
};
const near = (a: number, b: number, eps: number): boolean => Math.abs(a - b) <= eps;
const pct = (a: number[], f: number): number => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(f * (s.length - 1))];
};
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

// ------------------------------------------------------------------------------------------------ 1. tiling
{
  let worst = 0;
  for (let i = 0; i < 200; i++) {
    const x = rnd();
    const y = rnd();
    const z = rnd();
    const a = shapeTexelOf(K, x, y, z, 0.3, []);
    for (const [dx, dy, dz] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -2, 0], [3, 1, -1]]) {
      const b = shapeTexelOf(K, x + dx, y + dy, z + dz, 0.3, []);
      for (let c = 0; c < 4; c++) worst = Math.max(worst, Math.abs(a[c] - b[c]));
    }
  }
  ok(worst < 1e-9, `the shape volume's twin is the same a whole tile away on every axis (most ${worst.toExponential(1)})`);
  worst = 0;
  for (let i = 0; i < 200; i++) {
    const x = rnd();
    const y = rnd();
    const z = rnd();
    const a = detailTexelOf(K, x, y, z, []);
    const b = detailTexelOf(K, x - 1, y + 1, z + 2, []);
    for (let c = 0; c < 4; c++) worst = Math.max(worst, Math.abs(a[c] - b[c]));
  }
  ok(worst < 1e-9, `the detail volume's twin tiles (most ${worst.toExponential(1)})`);
  worst = 0;
  for (let i = 0; i < 100; i++) {
    const u = rnd();
    const v = rnd();
    const a = curlTexelOf(K, u, v, []);
    const b = curlTexelOf(K, u + 1, v - 1, []);
    worst = Math.max(worst, Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
  }
  ok(worst < 1e-9, `the curl picture's twin tiles (most ${worst.toExponential(1)})`);
  let edge = 0;
  for (let i = 0; i < 100; i++) {
    const y = rnd();
    const z = rnd();
    const a = shapeTexelOf(K, 1 - 1e-6, y, z, 0.3, []);
    const b = shapeTexelOf(K, 1e-6, y, z, 0.3, []);
    const c = shapeTexelOf(K, y, 1 - 1e-6, z, 0.3, []);
    const d = shapeTexelOf(K, y, 1e-6, z, 0.3, []);
    for (let k = 0; k < 4; k++) edge = Math.max(edge, Math.abs(a[k] - b[k]), Math.abs(c[k] - d[k]));
    const e = detailTexelOf(K, y, z, 1 - 1e-6, []);
    const f = detailTexelOf(K, y, z, 1e-6, []);
    for (let k = 0; k < 4; k++) edge = Math.max(edge, Math.abs(e[k] - f[k]));
  }
  ok(edge < 0.01, `every picture is continuous across its tile's edge (a hair either side differs by at most ${edge.toExponential(1)})`);
  ok(RECIPE_SIZES.shape === 256 && RECIPE_SIZES.detail === 64 && RECIPE_SIZES.curl === 128 && !('weather' in RECIPE_SIZES) && RECIPE_SIZES.shape % RECIPE_SPEC.slabs === 0, 'his sizes: the shape 256 cubed baked in whole slabs, the detail 64 cubed, the curl 128 square; no weather map since the one model');
  ok([...SHAPE_CELLS, ...DETAIL_CELLS].every((c) => Number.isInteger(c)) && RECIPE_SPEC.shape.perlinBase === 4 && RECIPE_SPEC.shape.perlinOctaves === 7, 'every octave is a whole number of cells or periods a tile (the volumes tile)');
}

// ------------------------------------------------------------------------------------------------ 2. ranges
{
  const g: number[] = [];
  for (let i = 0; i < 6000; i++) g.push(gradientOf(O, rnd() * 8, rnd() * 8, rnd() * 8, 8, 8, 77));
  ok(Math.max(...g) < 1.1 && Math.min(...g) > -1.1 && pct(g, 0.99) > 0.4 && pct(g, 0.01) < -0.4, `the gradient noise stands within about ±1 (his "normalised to about ±1": ${Math.min(...g).toFixed(2)} to ${Math.max(...g).toFixed(2)})`);
  const f: number[] = [];
  for (let i = 0; i < 3000; i++) f.push(worleyF1Of(O, rnd(), rnd(), rnd(), 6, 5));
  ok(Math.min(...f) >= 0 && Math.max(...f) <= 1 && pct(f, 0.5) > 0.1, `F1 stands in [0, 1] (clamped), its median ${pct(f, 0.5).toFixed(2)}`);
  const ch: number[][] = [[], [], [], []];
  const dh: number[][] = [[], [], [], []];
  for (let i = 0; i < 1500; i++) {
    const a = shapeTexelOf(K, rnd(), rnd(), rnd(), 0.3, []);
    const b = detailTexelOf(K, rnd(), rnd(), rnd(), []);
    for (let c = 0; c < 4; c++) {
      ch[c].push(a[c]);
      dh[c].push(b[c]);
    }
  }
  ok(ch.every((c) => Math.min(...c) >= 0 && Math.max(...c) <= 1 && pct(c, 0.99) - pct(c, 0.01) > 0.5), `the shape volume's four channels stand in [0, 1] and spread over the eight bits (1st to 99th: ${ch.map((c) => `${pct(c, 0.01).toFixed(2)}-${pct(c, 0.99).toFixed(2)}`).join(', ')})`);
  ok(dh.every((c) => Math.min(...c) >= 0 && Math.max(...c) <= 1 && pct(c, 0.99) - pct(c, 0.01) > 0.5), `the detail volume's four channels stand in [0, 1] and spread (1st to 99th: ${dh.map((c) => `${pct(c, 0.01).toFixed(2)}-${pct(c, 0.99).toFixed(2)}`).join(', ')})`);
  const cu: number[] = [];
  for (let i = 0; i < 1500; i++) {
    const c = curlTexelOf(K, rnd(), rnd(), []);
    cu.push(c[0], c[1]);
  }
  ok(Math.min(...cu) >= -1 && Math.max(...cu) <= 1 && pct(cu, 0.99) > 0.2, `the curl stands within ±1 (his decode), its 99th ${pct(cu, 0.99).toFixed(2)}`);
}

// ------------------------------------------------------------------------------------------------ 3. the identities
{
  ok(perlinOctaveOf(O, 1) === 1.25 && perlinOctaveOf(O, -1) === -0.25 && perlinOctaveOf(O, 0) === 0.5, 'his Perlin octave is 0.5 + 0.75 times the gradient noise (about -0.25 to 1.25)');
  ok(worley3Of(O, 0.2, 0.5, 0.7) === 1 - 0.2 - 0.3 * 0.5 - 0.3 * 0.7, 'his three-octave Worley is subtractive: (1 - F1 at s) - 0.3 F1 at 2s - 0.3 F1 at 4s');
  let worstR = 0;
  let worstG = 0;
  let worstParts = 0;
  let pmean = 0;
  let pastEnds = 0;
  const n = 300;
  for (let i = 0; i < n; i++) {
    const x = rnd();
    const y = rnd();
    const z = rnd();
    let P = 0;
    for (let oc = 0; oc < 7; oc++) {
      const per = 4 * 2 ** oc;
      P += 0.5 ** oc * (0.5 + 0.75 * gradientOf(O, x * per, y * per, z * per, per, per, (RECIPE_SALT.perlin + oc) >>> 0));
    }
    pmean += P / n;
    const F = (c: number): number => worleyF1Of(O, x, y, z, c, (RECIPE_SALT.worley + c * 101) >>> 0);
    const w6 = 1 - F(6) - 0.3 * F(12) - 0.3 * F(24);
    const t = shapeTexelOf(K, x, y, z, 0.3, []);
    const pr = Math.min(1, Math.max(0, (P - 0.3) / 1.1));
    const wrRaw = (w6 + 0.3) / 1.6;
    const wr = Math.min(1, Math.max(0, wrRaw));
    if (P < 0.3 || P > 1.4) pastEnds++;
    worstR = Math.max(worstR, Math.abs(t[0] - Math.min(1, Math.max(0, (pr + 0.6 * wr) * (1 - 0.5 * 0.6 ** 0.75)))));
    const g1 = (1 - t[1]) * 1.4 - 0.4;
    if (t[1] > 0.001 && t[1] < 0.999) worstG = Math.max(worstG, Math.abs(g1 - w6), Math.abs(wrRaw * 1.6 - 0.3 - g1));
    // The table's sampler takes the very parts the bake dilates.
    const parts = shapeRedPartsOf(K, x, y, z, []);
    worstParts = Math.max(worstParts, Math.abs(t[0] - Math.min(1, Math.max(0, dilateOf(SHAPE_NUM, parts[0], parts[1], 0.3)))));
  }
  ok(worstR < 1e-9, `the red is the seven-octave plain-sum Perlin from [0.3, 1.4] dilated by the Worley at 6 from [-0.3, 1.3] at 0.3 ((p + 0.6 w) 0.659), clamped (most ${worstR.toExponential(1)})`);
  ok(worstG < 1e-9, `the green is one minus the very Worley at 6 that dilates the red (the two remaps one field, most ${worstG.toExponential(1)})`);
  ok(worstParts === 0, "the cut's table samples the very red the bake makes (`shapeRedPartsOf`'s parts dilated are the texel's red, to the bit)");
  ok(pastEnds > 0, `the sample reaches past [0.3, 1.4] in ${pastEnds} of ${n} places, so the hold before the dilation is tested`);
  ok(pmean > 0.8 && pmean < 1.2, `the Perlin sum is not divided by its amplitudes' total: it centres near 1 (mean ${pmean.toFixed(3)}), which is why its remap is from [0.3, 1.4]`);
  let same = true;
  for (let i = 0; i < 200; i++) {
    const d = detailTexelOf(K, rnd(), rnd(), rnd(), []);
    if (d[0] !== d[3]) same = false;
  }
  ok(same, "the detail's red and alpha are one channel (both his Worley at 10)");
  const out = [0, 0, 0];
  let worstF = 0;
  for (let i = 0; i < 300; i++) {
    const x = rnd();
    const y = rnd();
    const z = rnd();
    const cells = [6, 12, 10, 15][i % 4];
    const salt = 99;
    const g = [x * cells + 0.5, y * cells + 0.5, z * cells + 0.5];
    const c = g.map(Math.floor);
    let best = 8;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        for (let oz = -1; oz <= 1; oz++) {
          const w = [c[0] + ox, c[1] + oy, c[2] + oz].map((v) => ((v % cells) + cells) % cells);
          pcg3Number(w[0] + salt, w[1], w[2], out);
          const d = [c[0] + ox + out[0] - g[0], c[1] + oy + out[1] - g[1], c[2] + oz + out[2] - g[2]];
          best = Math.min(best, d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
        }
      }
    }
    worstF = Math.max(worstF, Math.abs(Math.min(1, best) - worleyF1Of(O, x, y, z, cells, salt)));
  }
  ok(worstF < 1e-12, `F1 is the squared distance to the nearest of one point a cell (a hash repeating every cells), the 27 cells searched, the lattice shifted by half a cell (most ${worstF.toExponential(1)})`);
  const d03 = dilateOf(SHAPE_NUM, 0.4, 0.7, 0.3);
  ok(near(d03, (0.4 + 0.6 * 0.7) * (1 - 0.5 * 0.6 ** 0.75), 1e-12) && near(1 - 0.5 * 0.6 ** 0.75, 0.659, 1e-3), `the dilation at 0.3 is his (p + 0.6 w) 0.659 (${d03.toFixed(4)} for p 0.4, w 0.7)`);
  ok(dilateOf(SHAPE_NUM, 0.4, 0.7, 0) === 0.4 && near(dilateOf(SHAPE_NUM, 0.4, 0.7, 1), 0.7, 1e-12) && near(dilateOf(SHAPE_NUM, 0.4, 0.7, 0.5), dilateOf(SHAPE_NUM, 0.4, 0.7, 0.5 + 1e-12), 1e-9), 'the dilation runs from all Perlin at 0 to all Worley at 1, continuous at a half');
  ok(JSON.stringify(offTwoPeriods(3, 5)) === '[3,6,12,25,50]', "his off-two steps (2.02, 2.03, 2.01, 2.01) to the nearest whole periods, so his curl tiles: 3, 6, 12, 25, 50");
  let worstC = 0;
  for (let i = 0; i < 50; i++) {
    const u = rnd();
    const v = rnd();
    const N = (a: number, b: number): number => fbm2Of(K, a, b, 0, 3, RECIPE_SALT.curl);
    const du = (N(u + 0.05, v) - N(u - 0.05, v)) / 0.1;
    const dv = (N(u, v + 0.05) - N(u, v - 0.05)) / 0.1;
    const k = 1 / (2 * Math.PI * 3 * 0.75);
    const c = curlTexelOf(K, u, v, []);
    worstC = Math.max(worstC, Math.abs(c[0] - Math.max(-1, Math.min(1, dv * k))), Math.abs(c[1] - Math.max(-1, Math.min(1, -du * k))));
  }
  ok(worstC < 1e-12, `the curl picture is (dN/dv, -dN/du) of his five-octave Perlin at 3 periods by differences of 0.05 of its tile (most ${worstC.toExponential(1)})`);
}

// ------------------------------------------------------------------------------------------------ 4. the cover's calibration
const ROW = new Float64Array(RECIPE_CUT_N);
recipeCutRowInto(0.3, ROW);
const cutAt = (x: number, row: Float64Array = ROW): number => recipeCutOf(SHAPE_NUM, x, Math.floor, (i) => [row[i], row[i + 1]]);
{
  const t0 = performance.now();
  const built = recipeCutTableOf(RECIPE_CUT_SAMPLES);
  const ms = performance.now() - t0;
  let differ = 0;
  for (let i = 0; i < built.length; i++) if (!Object.is(built[i], SHIPPED_CUTS[i])) differ++;
  ok(SHIPPED_CUT_SAMPLES === RECIPE_CUT_SAMPLES && SHIPPED_CUTS.length === RECIPE_CUT_DILATES * RECIPE_CUT_N && differ === 0, `the shipped cut table is the game's own builder's, built again here and held to the bit (${RECIPE_CUT_DILATES} dilations of ${RECIPE_CUT_N} covers, ${differ} apart, built in ${ms.toFixed(0)} ms)`);
  let falls = true;
  let ends = true;
  for (let d = 0; d < RECIPE_CUT_DILATES; d++) {
    const o = d * RECIPE_CUT_N;
    for (let j = 1; j < RECIPE_CUT_N; j++) if (SHIPPED_CUTS[o + j] > SHIPPED_CUTS[o + j - 1]) falls = false;
    if (SHIPPED_CUTS[o] !== 1 || SHIPPED_CUTS[o + RECIPE_CUT_N - 1] > RECIPE_CUT_WHOLE) ends = false;
  }
  ok(falls && ends, 'every row falls as the cover rises (more cover, a lower cut: more cloud), a cover of nought whole (nothing passes) and a whole cover at most his own cut at his coverage 0.35 (0.12)');
  // An independent sample of the red (another Halton walk's places: from its 70,001st) passes about the cover's share.
  const { p, w } = recipeRedSampleOf(70_000 + 8_000);
  let worst = 0;
  const said: string[] = [];
  for (const dil of [0.3, 0.35, 0.7]) {
    const row = new Float64Array(RECIPE_CUT_N);
    recipeCutRowInto(dil, row);
    for (const x of [0.05, 0.15, 0.3, 0.5, 0.7, 0.9]) {
      const W = cutAt(x, row);
      let over = 0;
      for (let i = 70_000; i < p.length; i++) if (SHAPE_NUM.clamp01(dilateOf(SHAPE_NUM, p[i], w[i], dil)) > W) over++;
      const share = over / (p.length - 70_000);
      worst = Math.max(worst, Math.abs(share - x));
      if (dil === 0.3) said.push(`${x}: ${share.toFixed(3)}`);
    }
  }
  ok(worst < 0.02, `a cover of x lets about x of an independent sample of the red through its cut at a column's middle, at his dilation, between two rows and at another (8,000 places, most ${worst.toFixed(3)} apart; at 0.3: ${said.join(', ')}). 0.02: the sample's own spread (about 0.005) and the rows' ease between dilations`);
  const his = recipeCoverOfCut(0.12, 0.3);
  ok(his > 0.99 && his < 1 && near(cutAt(his), 0.12, 1e-9), `his own cut (0.12, his coverage 0.35) stands at a cover of ${his.toFixed(4)}: at his dilation every red but the very least passes at a column's middle, so his sky is a near-whole cover (the lab's His sky)`);
}

// ------------------------------------------------------------------------------------------------ 5. THE ANCHOR
{
  const OLD = await loadOld<Any>(['src/sky/clouds/cloudRecipe.ts'], 'src/sky/clouds/cloudRecipe.ts', '5b7bfff');
  ok(OLD !== null && typeof OLD.recipeAt === 'function' && 'storm' in OLD.RECIPE_TUNE, "the recipe before the one model loads out of git (5b7bfff, his storm and his weather map in it)");
  const lookOld = OLD.recipeLookNumbers();
  const d = { ...recipeNumbers(), heapsDraw: 0, heapHeight: 0, flatBase: 350, denseFrom: 1750 };
  const fo = OLD.newRecipeFrame();
  const lo = OLD.newRecipeLow();
  const fn = newRecipeFrame();
  const ln = newRecipeLow();
  let n = 0;
  let skipped = 0;
  let worst = 0;
  let some = 0;
  for (let i = 0; i < 20_000; i++) {
    const x = 0.02 + 0.98 * rnd();
    const W = cutAt(x);
    // His coverage stands in [0, 1] (his clamp), so the anchor reaches every cut up to 0.9 (all but the thinnest hundredth of covers).
    if (W > 0.9) {
      skipped++;
      continue;
    }
    const c = (W + 0.3) / 1.2;
    const y = 1500 + 3500 * rnd() * 1.02 - 20;
    const alt = Math.min(1, Math.max(0, (y - 1500) / 3500));
    const real = i % 2 === 0;
    const shape = real ? shapeTexelOf(K, rnd(), rnd(), rnd(), 0.3, []) : [rnd(), rnd(), rnd(), rnd()];
    const detail = i % 3 === 0 ? null : [rnd(), rnd(), rnd()];
    const vOld = OLD.recipeAt({ alt, cover: c, type: 0.5, hd: 0, shape, detail }, lookOld, fo, lo);
    const s: RecipeIn = { y, layerBase: 1500, layerTop: 5000, heapBase: 1500 + 600 * (rnd() - 0.5), topShare: rnd(), reach: rnd(), cover: x, rank: rnd(), band: 0.03, wet: 0, gs: 0.2, ge: 1, typeV: 0.5, shape, detail };
    const vNew = recipeAt(s, d, ROW, fn, ln);
    worst = Math.max(worst, Math.abs(vNew - vOld));
    if (vOld > 0.05) some++;
    n++;
  }
  ok(n > 15_000 && some > 1_000 && worst < 1e-12, `THE ANCHOR: with "Heaps draw the edge" 0, every column the whole layer ("Height from heaps" 0), no wetness, his base ramp (350 m) and density rise (1,750 m) over his 3,500 m cumulus layer, the cut's density at every point is 5b7bfff's \`recipeAt\` with the fade and the far extra at nought (the camera over the point) at his coverage c = (W + 0.3) / 1.2 (${n} points, ${some} in cloud, ${skipped} covers whose cut is over his 0.9 left out; most ${worst.toExponential(1)} apart: float rounding)`);
  // His three gradients are the curves' starts (towering his blend at his 0.75).
  const g = (t: number): number[] => {
    const f = OLD.newRecipeFrame();
    OLD.typeGradientOf(SHAPE_NUM, t, f);
    return [f.gs, f.ge];
  };
  const T = RECIPE_START;
  const cur = (k: string): number[] => {
    const [a, b] = RECIPE_CURVE_KEYS[k as keyof typeof RECIPE_CURVE_KEYS];
    return [T[a], T[b]];
  };
  ok(near(g(0)[0], cur('stratocumulus')[0], 1e-12) && near(g(0)[1], cur('stratocumulus')[1], 1e-12) && near(g(0.5)[0], cur('cumulus')[0], 1e-12) && near(g(0.5)[1], cur('cumulus')[1], 1e-12) && near(g(0.75)[0], cur('towering')[0], 1e-12) && near(g(0.75)[1], cur('towering')[1], 1e-12) && near(g(1)[0], cur('cumulonimbus')[0], 1e-12) && near(g(1)[1], cur('cumulonimbus')[1], 1e-12), "the curves start at his: stratocumulus his type 0's (0.1, 0.3), cumulus his 0.5's (0.2, 1), towering his blend at 0.75 (0.475, 1), cumulonimbus his 1's (0.75, 1)");
  ok(CLOUD_TYPES.every((t) => t in RECIPE_TYPE_VALUE) && RECIPE_TYPE_VALUE.cumulus === 0.5 && RECIPE_TYPE_VALUE.towering === 0.75 && RECIPE_TYPE_VALUE.cumulonimbus === 1, "his type values stand for the anvil's weight (cumulus 0.5, towering 0.75, cumulonimbus 1)");
  // The march builds the cut from these very functions (the card's graph is them over nodes).
  const march = src('sky/clouds/cloudMarch.ts');
  const body = march.slice(march.indexOf('function cutLayerOf('), march.indexOf("// ---------------------------------------------------------------- the march's graph"));
  // The lanes inside the two wired calls are run with the game's own writers' vectors (section 7); what stays text is which vector
  // goes where and the noise's channels, each argument pinned whole.
  const pins = [
    'heapBaseOf(SHAPE_NODE, s0.x, s0.y, m.z, R.t11.x)',
    'recipeCutWiredOf(SHAPE_NODE, keep, y, s0, g3, cur, b0, reach, q1.x, Q, (v: Any) => floor(v), pairAt,',
    'const pr = rq(int(i).add(RQ_AT.cut));\n    return [pr.x, pr.y] as const;',
    'const thr = float(fr.threshold)',
    'recipeCoverOf(SHAPE_NODE, thr, x,',
    'const eL = float(fr.eLow)',
    'const eH = float(fr.eHigh)',
    'recipeLowOf(SHAPE_NODE, sh.x, sh.y, sh.z, sh.w, thr, eL,',
    'const l3 = float(lo.l3)',
    'recipeDetailOf(SHAPE_NODE, l3, dt.x, dt.y, dt.z, col.alt, eH)',
    'float(recipeDensityWiredOf(SHAPE_NODE, val, l3, col, q2.x, g3, Q)).mul(ext).mul(fadeK)',
    'const ext = s0.z.mul(P.pl0.x)',
  ];
  const missing = pins.filter((s) => !body.includes(s));
  ok(missing.length === 0 && !/recipe(ColumnOf|BandOf|AllowanceOf|CutOf|CutFrameOf|RiseOf)\(SHAPE_NODE/.test(body), `the march's cut is these very functions handed the card's node operations, in the anchor's order: the column, band, allowance, cut and frame through the one wiring the tests run (\`recipeCutWiredOf\`, none of them called round it), the low cloud on the shape's four channels, the detail on the detail's three, the density through \`recipeDensityWiredOf\`${missing.length ? `; missing: ${missing.join(' | ')}` : ''}`);
}

// ------------------------------------------------------------------------------------------------ 6. the allowance
{
  const o = SHAPE_NUM;
  let meanWorst = 0;
  let monoWorst = 0;
  let outOfRange = 0;
  let zeroBad = 0;
  let oneBad = 0;
  const R = 2000;
  for (const H of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
    for (let ci = 0; ci <= 40; ci++) {
      const C = ci / 40;
      for (const cells of [1, 0, 0.5]) {
        const band = recipeBandOf(o, C, cells, 0.03, 0.08);
        let s = 0;
        for (let i = 0; i < R; i++) {
          const r = (i + 0.5) / R;
          const x = recipeAllowanceOf(o, C, r, band, H);
          if (!(x >= 0 && x <= 1)) outOfRange++;
          s += x;
          const C2 = Math.min(1, C + 0.013);
          const x2 = recipeAllowanceOf(o, C2, r, recipeBandOf(o, C2, cells, 0.03, 0.08), H);
          monoWorst = Math.max(monoWorst, x - x2);
          if (H === 0 && x !== C) zeroBad++;
          if (H === 1 && r < 1 - C - band && x > 0) oneBad++;
        }
        meanWorst = Math.max(meanWorst, Math.abs(s / R - C));
      }
    }
  }
  ok(outOfRange === 0 && zeroBad === 0, 'the allowance stands in [0, 1], and at "Heaps draw the edge" 0 it is the local cover itself at every rank, to the bit (the heaps ignored)');
  ok(oneBad === 0, "at 1 nothing is allowed where the rank stands under the map's cut less its own soft band: cloud only inside the map's heaps as ours laid them");
  ok(monoWorst <= 1e-12, `more cover is more allowance at every rank, setting and mix (most fall ${monoWorst.toExponential(1)})`);
  ok(meanWorst < 1e-6, `its mean over the layer's ranks is the cover at every setting and cover (most ${meanWorst.toExponential(1)} apart over 2,000 evenly spaced ranks): the dial moves where cloud stands, never how much`);
  // The slope: the band at 1, the band and a quarter at a half, none at nought.
  ok(near(1 / (2 * recipeSlopeOf(o, 1, 0.03)), 0.03, 1e-12) && near(1 / (2 * recipeSlopeOf(o, 0.5, 0.03)), 0.03 + RECIPE_EDGE_REACH, 1e-12) && recipeSlopeOf(o, 0, 0.03) === 0 && near(1 / (2 * recipeSlopeOf(o, 0.75, 0.03)), 0.03 + RECIPE_EDGE_REACH / 3, 1e-12), "the allowance's ramp is the map's band wide at 1, a quarter of the rank more at a half, a twelfth more at 0.75 (the start), and flat at nought");
  // The blended rank is uniform at any mix, and a pure heap's or sheet's rank to the bit.
  let worstU = 0;
  let pure = true;
  for (const a of [0, 0.2, 0.5, 0.65, 1]) {
    const hist = new Float64Array(20);
    const N = 160;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const u = (i + 0.5) / N;
        const v = (j + 0.5) / N;
        const r = rankBlendOf(o, u, v, a);
        hist[Math.min(19, Math.floor(r * 20))]++;
        // (A pure place's other rank is nought, as the map leaves it: a heap deck works no sheet, a sheet no heaps.)
        if (a === 1 && rankBlendOf(o, 0, v, 1) !== v) pure = false;
        if (a === 0 && rankBlendOf(o, u, 0, 0) !== u) pure = false;
      }
    }
    for (const h of hist) worstU = Math.max(worstU, Math.abs(h / (N * N) - 0.05));
  }
  ok(worstU < 0.006 && pure, `the rank among the heaps, the sheet's and the heap's mixed by how cellular the types are, ranked again through its closed form, is uniform at any mix (most ${worstU.toFixed(4)} off a twentieth's share) and a pure heap's or sheet's rank to the bit`);
}

// ------------------------------------------------------------------------------------------------ 7. over the map's twin
{
  const { CLOUD_IN, CLOUD_RUN } = await import('../../../src/sky/clouds/cloudRun.ts');
  const { CLOUD_MAP_TUNE, TexelOut, evalTexel, profileTexelInto, evalRing } = await import('../../../src/sky/clouds/cloudMap.ts');
  const { climateFor } = await import('../../../src/world/weatherSchedule.ts');
  const { CLOUD_MAP_RINGS } = await import('../../../src/sky/clouds/cloudLayers.ts');
  const I = CLOUD_IN;
  const run = CLOUD_RUN;
  I.tau = 1_795_988_000.5;
  I.dayTime = 0.55;
  I.camX = 1200.5;
  I.camZ = -3400.5;
  I.wFollow = 1;
  run.attach({ planetId: 'naboo', packId: 'naboo', weights: climateFor('naboo', 5), groundY: 12.5, renderer: null });
  const T = CLOUD_MAP_TUNE;
  const stand = (layers: Record<string, unknown>[], level: number): void => {
    run.setLayers(layers.map((l) => cleanLayer(l as never, null)));
    run.setRegions([]);
    run.holdLevel(level);
    I.tau += 1000;
    run.frame();
  };
  const deck = (types: string[], cover: number): Record<string, unknown> => ({ name: types.join('+'), types, cover: [cover, cover, cover, cover, cover] });
  const t = new TexelOut();
  // The flag: high only where every type is alto or cirro.
  ok(!cloudLayerHigh(['cumulus']) && cloudLayerHigh(['cirrus']) && cloudLayerHigh(['altocumulus', 'cirrostratus']) && !cloudLayerHigh(['cirrus', 'cumulus']) && !cloudLayerHigh([]), "a layer is high (ours draws it) only where every type is alto or cirro; a layer they share with a low type is the cut's");
  {
    const st = new Float32Array(CLOUD_STACK_FLOATS);
    packStack([newCloudLayer('cumulus'), newCloudLayer('cirrus'), newCloudLayer('stratus')], newStackFrame(), st);
    const V = CLOUD_LAYER_VEC4 * 4;
    ok(st[27] === 0 && st[V + 27] === 1 && st[2 * V + 27] === 0, "the stack carries it in s6.w (the lane `overGround` left free): cumulus 0, cirrus 1, stratus 0");
  }
  // The mean cloud share over a 256 km patch (the far ring's window), a fair cumulus deck at 0.3 and a stratocumulus deck at 0.5.
  const N = CLOUD_MAP_RINGS.far.size;
  const half = N / 2;
  const { p: P, w: Wn } = recipeRedSampleOf(200_000 + 12_000);
  for (const [types, cover] of [[['cumulus'], 0.3], [['stratocumulus'], 0.5]] as const) {
    stand([deck([...types], cover)], 0);
    const layerCover = run.stackF[11];
    const Cs: number[] = [];
    const rs: number[] = [];
    const cellsAt: number[] = [];
    let laid = 0;
    const sheetBand = T.edgeMin + T.edgeSpan * run.stackF[3];
    for (let j = 0; j < N; j += 2) {
      for (let i = 0; i < N; i += 2) {
        evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, 0, 1, i - half, j - half, t);
        profileTexelInto(t, T);
        Cs.push(t.localCover);
        rs.push(t.rankMix);
        cellsAt.push(t.cells);
        laid += t.cover;
      }
    }
    const meanC = Cs.reduce((s, v) => s + v, 0) / Cs.length;
    // The cover the map itself lays over the window (its first slice's, what ours drew for this layer).
    const meanLaid = laid / Cs.length;
    const said: string[] = [];
    let worstDial = 0;
    let worstShare = 0;
    let lo = 1;
    let hi = 0;
    for (const H of [0, 0.25, 0.5, 0.75, 1]) {
      let sx = 0;
      let over = 0;
      for (let k = 0; k < Cs.length; k++) {
        const band = recipeBandOf(SHAPE_NUM, Cs[k], cellsAt[k], T.heapEdge, sheetBand);
        const x = recipeAllowanceOf(SHAPE_NUM, Cs[k], rs[k], band, H);
        sx += x;
        // The cloud share itself: the red at an independent place of the volume over the calibrated cut for this place's allowance.
        const red = SHAPE_NUM.clamp01(dilateOf(SHAPE_NUM, P[200_000 + (k % 12_000)], Wn[200_000 + (k % 12_000)], 0.3));
        if (red > cutAt(x)) over++;
      }
      const meanX = sx / Cs.length;
      const share = over / Cs.length;
      worstDial = Math.max(worstDial, Math.abs(meanX - meanC));
      worstShare = Math.max(worstShare, Math.abs(share - meanLaid));
      lo = Math.min(lo, share);
      hi = Math.max(hi, share);
      said.push(`${H}: ${share.toFixed(3)}`);
    }
    ok(worstDial < 0.003, `${types.join('+')} at ${cover}: over the 256 km window (${Cs.length} places) the allowance's mean is the local cover's (${meanC.toFixed(3)}) at every setting of the dial (most ${worstDial.toFixed(4)} apart: the heaps' ranks are uniform over the window's thousands of heaps)`);
    ok(worstShare < 0.015 && hi - lo < 0.01, `${types.join('+')} at ${cover}: the mean cloud share at a column's middle (an independent red over each place's own cut) is the cover the map lays over the window (${meanLaid.toFixed(3)}, what ours drew there) at every setting of the dial (${said.join(', ')}; most ${worstShare.toFixed(3)} apart, ${(hi - lo).toFixed(3)} across the dial). 0.015: the calibration's own 0.007 and the sample's 0.004`);
    ok(Math.abs(meanLaid - layerCover) < 0.08, `${types.join('+')} at ${cover}: and that cover stands within 0.08 of the layer's Cover (${layerCover.toFixed(2)}): the map's own cascade, not the cut, since a 256 km window holds only a few of its 72 km regions (a window's cover wanders some 0.05 to 0.06 with where it stands, W2b fix 2's measure)`);
  }
  // At 1, nothing outside ours' heaps: wherever the map's own cover is nought, so is the allowance (a pure heap deck, the near ring).
  stand([deck(['cumulus'], 0.35)], 0);
  let outside = 0;
  let inHeaps = 0;
  for (let k = 0; k < 6000; k++) {
    const tx = ((k * 37) % 500) - 250;
    const tz = ((k * 101) % 500) - 250;
    evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, 0, 0, tx, tz, t);
    profileTexelInto(t, T);
    const x = recipeAllowanceOf(SHAPE_NUM, t.localCover, t.rankMix, recipeBandOf(SHAPE_NUM, t.localCover, t.cells, T.heapEdge, 0.1), 1);
    if (x > 0 && t.cover === 0) outside++;
    if (t.cover > 0) inHeaps++;
  }
  ok(outside === 0 && inHeaps > 600, `at "Heaps draw the edge" 1, the twin allows cloud nowhere the map lays none (${outside} places of 6,000 outside its heaps, ${inHeaps} in them)`);
  // The third slice's two forms: a high layer's the profile's (grade, scale), a low one's the cut's (cover, rank, wetness, top).
  stand([deck(['cumulus'], 0.35), deck(['cirrus'], 0.35)], 0);
  const n = CLOUD_MAP_RINGS.near.size;
  const o1 = new Uint8Array(n * n * 4);
  const o3 = new Uint8Array(n * n * 4);
  const h1 = new Uint8Array(n * n * 4);
  const h3 = new Uint8Array(n * n * 4);
  evalRing(run.stackF, run.typesF, run.planF, run.mf, T, 0, 0, o1, undefined, o3);
  evalRing(run.stackF, run.typesF, run.planF, run.mf, T, 1, 0, h1, undefined, h3);
  let lowTops = 0;
  let highSpare = 0;
  for (let i = 0; i < n * n; i++) {
    if (o3[i * 4 + 3] > 0) lowTops++;
    if (h3[i * 4 + 2] !== 0 || h3[i * 4 + 3] !== 0) highSpare++;
  }
  ok(lowTops === n * n && highSpare === 0, "the twin writes a low layer's third slice as the cut reads it (its whole top in a, never nought) and a high layer's as ours does (its two spare channels nought)");
  // The whole top: the heap's apex's, not the place's own dome (a heap's column stands its whole height out to its rim).
  let rimTaller = 0;
  let rims = 0;
  for (let k = 0; k < 6000; k++) {
    evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, 0, 0, ((k * 37) % 500) - 250, ((k * 101) % 500) - 250, t);
    profileTexelInto(t, T);
    if (t.cover > 0 && t.cover < 0.5 && t.seam > 0.99) {
      rims++;
      if (t.topWhole > t.top + 1e-9) rimTaller++;
    }
  }
  ok(rims > 30 && rimTaller / rims > 0.9, `at a heap's rim its whole top stands over the domed top ours reads (${rimTaller} of ${rims} rim places well inside one heap)`);
  // The wetness: the types' readiness to rain at the place's level; a fair cumulus dry, a storm deck on a wet day wet.
  stand([deck(['cumulus'], 0.35)], 0);
  let wetFair = 0;
  for (let k = 0; k < 2000; k++) {
    evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, 0, 0, ((k * 37) % 500) - 250, ((k * 101) % 500) - 250, t);
    wetFair = Math.max(wetFair, t.wetPlace);
  }
  stand([deck(['cumulonimbus'], 0.5)], 3.5);
  let wetStorm = 0;
  let wetCount = 0;
  for (let k = 0; k < 2000; k++) {
    evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, 0, 0, ((k * 37) % 500) - 250, ((k * 101) % 500) - 250, t);
    wetStorm += t.wetPlace;
    if (t.wetPlace > 0.3 && t.cover === 0) wetCount++;
  }
  ok(wetFair === 0 && wetStorm / 2000 > 0.5 && wetCount > 0, `the place's wetness (the rain rate's own wetness term): a fair cumulus deck dry (${wetFair}), a cumulonimbus deck at level 3.5 wet (${(wetStorm / 2000).toFixed(2)} on average), wherever the cut may draw it, outside ours' heaps too`);
  const gpu = src('sky/clouds/cloudMapGpu.ts');
  ok(gpu.includes('cutPlaceOf(MAP_NODE, c3, cov.clamp(0, 1), covPre, pSheet, pRank, cells, core.mul(hk), tower.mul(hk), pin.rankA, pSeam, keep, t7v.z, t7v.w, t8v.x, {} as CutPlace<Any>)') && gpu.includes('If(s6.w.greaterThan(0.5), () => {') && /wetP\.assign\(wetP\.mul\(float\(1\)\.sub\(k\)\)\);/.test(gpu), "the card's map writes the cut's numbers by the twin's very function (`cutPlaceOf` over nodes), choosing by the layer's flag, its wetness line for line with the twin's (the regions' say among it)");
  ok(gpu.includes('out3.assign(vec4(cp.cover, cp.rank, wetP.clamp(0, 1).mul(keep), cp.top));'), "the card stores a low layer's third slice as the twin does (the local cover, the rank, the wetness, the whole top)");

  // THE CARD'S WIRING (the checker's finding: only the functions' names were held, so a swapped curve's start and end, the wetness's
  // lane or a dial's lane passed every suite): the march's own composition (`recipeCutWiredOf`, `recipeDensityWiredOf`) run with
  // the very vectors the game's writers write -- every dial of the cut moved to a number of its own and written by
  // `writeRecipeFrame`, the twin's slices as it stores them (bytes), the stack's vector as `packStack` wrote it -- and held to the
  // composition by name (each number handed by its name: `RECIPE_TUNE`'s, `TexelOut`'s), to the bit, at every texel and height.
  {
    const G = await import('../../../src/sky/clouds/cloudRecipeGpu.ts');
    const { heapBaseOf } = await import('../../../src/sky/clouds/cloudMarch.ts');
    const { CLOUD_TYPE_TUNE } = await import('../../../src/sky/clouds/cloudLayers.ts');
    const saved = { ...RECIPE_TUNE };
    tuneRecipe({ erodeLow: 0.37, erodeHigh: 0.21, density: 1.3, heapsDraw: 0.6, heapHeight: 0.8, flatBase: 280, denseFrom: 1400, anvil: 0.7, anvilDepth: 900, wetThickens: 0.9, wetFirms: 0.45, cumulusFrom: 0.15, cumulusTo: 0.9, cumulonimbusFrom: 0.55, cumulonimbusTo: 0.95, shadeDetail: 0.6 });
    G.writeRecipeFrame({ x: 0.5, y: 0.5, z: 0.5 });
    const U = G.RECIPE_U;
    const R = RECIPE_TUNE;
    const d = recipeNumbers();
    const row = new Float64Array(RECIPE_CUT_N);
    recipeCutRowInto(R.dilate, row);
    const pairAt = (i: number): readonly [number, number] => [U.rcut[i].x, U.rcut[i].y];
    const n = CLOUD_MAP_RINGS.near.size;
    const o1 = new Uint8Array(n * n * 4);
    const o3 = new Uint8Array(n * n * 4);
    const wired = newRecipeWired();
    const col = newRecipeColumn();
    const fr = newRecipeFrame();
    const q = (v: number): number => Math.round(v * 255) / 255;
    let points = 0;
    let differ = 0;
    let inCloud = 0;
    let anvils = 0;
    let wets = 0;
    const said: string[] = [];
    for (const [type, cover, level] of [['cumulus', 0.35, 0], ['cumulonimbus', 0.5, 3.5]] as const) {
      stand([deck([type], cover)], level);
      evalRing(run.stackF, run.typesF, run.planF, run.mf, T, 0, 0, o1, undefined, o3);
      const s0 = new THREE.Vector4(run.stackF[0], run.stackF[1], run.stackF[2], run.stackF[3]);
      const cur = U.rc[CLOUD_TYPES.indexOf(type)];
      const [fromKey, toKey] = RECIPE_CURVE_KEYS[type];
      const dens = CLOUD_TYPE_TUNE[type].density;
      const sheetBand = T.edgeMin + T.edgeSpan * run.stackF[3];
      let diffHere = 0;
      for (let k = 0; k < 1500; k++) {
        const i = (k * 151) % n;
        const j = (k * 89 + (k >> 3)) % n;
        const o = (j * n + i) * 4;
        evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, 0, 0, i - n / 2, j - n / 2, t);
        profileTexelInto(t, T);
        // The lanes as the twin stores them, the names as it works them (each held to its byte, as the card holds it).
        const g3 = new THREE.Vector4(o3[o] / 255, o3[o + 1] / 255, o3[o + 2] / 255, o3[o + 3] / 255);
        const hb = heapBaseOf(SHAPE_NUM, s0.x, s0.y, o1[o + 2] / 255, run.mf.baseScale);
        const cover1 = q(t.localCover);
        const wet = q(t.wetPlace);
        if (wet > 0) wets++;
        for (let h = 0; h < 24; h++) {
          const y = run.stackF[0] - 300 + ((run.stackF[1] - run.stackF[0] + 600) * (h + 0.5)) / 24;
          recipeCutWiredOf(SHAPE_NUM, (_name, v) => v, y, s0, g3, cur, hb, 1, t.cells, U, Math.floor, pairAt, wired);
          const band = recipeBandOf(SHAPE_NUM, cover1, t.cells, T.heapEdge, sheetBand);
          const x = recipeAllowanceOf(SHAPE_NUM, cover1, q(t.rankMix), band, d.heapsDraw);
          const W = cutAt(x, row);
          recipeColumnOf(SHAPE_NUM, y, run.stackF[0], run.stackF[1], hb, q(t.topWhole), 1, d.heapHeight, col);
          recipeCutFrameOf(SHAPE_NUM, col, W, R[fromKey], R[toKey], RECIPE_TYPE_VALUE[type], wet, d, fr);
          const v = rnd();
          const l3 = rnd();
          const dw = recipeDensityWiredOf(SHAPE_NUM, v, l3, wired.col, dens, g3, U);
          const dn = v * recipeRiseOf(SHAPE_NUM, col, d.denseFrom) * R.density * recipeCoreOf(SHAPE_NUM, l3, dens, R.wetThickens, wet);
          const same =
            Object.is(wired.x, x) && Object.is(wired.W, W) && Object.is(dw, dn) &&
            (['base', 'height', 'alt', 'below', 'whole'] as const).every((f) => Object.is(wired.col[f], col[f])) &&
            (['altCov', 'cover', 'eLow', 'eHigh', 'threshold', 'anvilW', 'lean'] as const).every((f) => Object.is(wired.frame[f], fr[f]));
          if (!same) diffHere++;
          if (fr.threshold < 0.9999) inCloud++;
          if (fr.anvilW > 0) anvils++;
          points++;
        }
      }
      differ += diffHere;
      said.push(`${type} ${diffHere}`);
    }
    Object.assign(RECIPE_TUNE, saved);
    G.writeRecipeFrame({ x: 0.5, y: 0.5, z: 0.5 });
    ok(differ === 0 && inCloud > 5000 && anvils > 200 && wets > 300, `the card's wiring of the cut (\`recipeCutWiredOf\`, \`recipeDensityWiredOf\`), run with the vectors \`writeRecipeFrame\`, the twin's slices and \`packStack\` write, is the composition by name to the bit, every dial at a number of its own (${points} points over a cumulus deck and a cumulonimbus deck at level 3.5, ${inCloud} where the cut lets cloud through, ${anvils} in an anvil, ${wets} wet places; differing: ${said.join(', ')})`);
  }

  // MORE COVER IS MORE CLOUD (the brief's 2(c)), measured over the twin as the checker did: the game's \`recipeAt\` and the core's
  // weight at every place and height of a fair cumulus deck, the place's numbers from the twin at two covers and the same noise at
  // both. The checker found a point near a heap's base getting less cloud where more cover raised the heap's whole top (the flat
  // base and the density's rise were capped by the heap's own column); measured against the types' whole column now, none does.
  // The detail's wispy-to-billowy flip is a share of the heap's own column (the brief keeps it so), so it rises with that top: a
  // point between 40 and 60% of its column may trade one erosion for the other as the cover raises the heap, and nowhere else.
  {
    const d = recipeNumbers();
    const P = 4000;
    const H = 40;
    const lowAt = newRecipeLow();
    const frA = newRecipeFrame();
    const colA = newRecipeColumn();
    const noise = new Float64Array(P * H * 7);
    for (let i = 0; i < noise.length; i++) noise[i] = rnd();
    // Both covers at one moment of the shared clock (`stand` moves it on, and the map drifts under every place between two stands).
    const hold = I.tau + 1000;
    const at = (c: number): Float64Array => {
      run.setLayers([cleanLayer(deck(['cumulus'], c) as never, null)]);
      run.setRegions([]);
      run.holdLevel(0);
      I.tau = hold;
      run.frame();
      const out = new Float64Array(P * 7);
      for (let k = 0; k < P; k++) {
        evalTexel(run.stackF, run.typesF, run.planF, run.mf, T, 0, 0, ((k * 37) % 500) - 250, ((k * 101 + (k >> 4)) % 500) - 250, t);
        profileTexelInto(t, T);
        out.set([t.localCover, t.rankMix, recipeBandOf(SHAPE_NUM, t.localCover, t.cells, T.heapEdge, T.edgeMin + T.edgeSpan * run.stackF[3]), t.wetPlace, t.topWhole, Math.min(run.stackF[0] + t.base, run.stackF[1] - 1), 0], k * 7);
      }
      return out;
    };
    const said: string[] = [];
    let fallsLow = 0;
    let fallsDetail = 0;
    let fallsElsewhere = 0;
    let rose = 0;
    let checked = 0;
    for (const [c0, c1] of [[0.15, 0.17], [0.3, 0.33], [0.5, 0.53]] as const) {
      const A = at(c0);
      const B = at(c1);
      const lb = run.stackF[0];
      const lt = run.stackF[1];
      let lowHere = 0;
      let detHere = 0;
      for (let k = 0; k < P; k++) {
        for (let h = 0; h < H; h++) {
          const y = lb - 200 + ((lt - lb + 200) * (h + 0.5)) / H;
          const nz = (k * H + h) * 7;
          const shape = [noise[nz], noise[nz + 1], noise[nz + 2], noise[nz + 3]];
          const detail = [noise[nz + 4], noise[nz + 5], noise[nz + 6]];
          const val = (S: Float64Array, det: readonly number[] | null, alt: { v: number }): number => {
            const o = k * 7;
            const s: RecipeIn = { y, layerBase: lb, layerTop: lt, heapBase: S[o + 5], topShare: S[o + 4], reach: 1, cover: S[o], rank: S[o + 1], band: S[o + 2], wet: S[o + 3], gs: RECIPE_TUNE.cumulusFrom, ge: RECIPE_TUNE.cumulusTo, typeV: 0.5, shape, detail: det };
            const v = recipeAt(s, d, ROW, frA, lowAt);
            recipeColumnOf(SHAPE_NUM, y, lb, lt, S[o + 5], S[o + 4], 1, d.heapHeight, colA);
            alt.v = colA.alt;
            return v * recipeCoreOf(SHAPE_NUM, lowAt.l3, 1, RECIPE_TUNE.wetThickens, S[o + 3]);
          };
          const a0 = { v: 0 };
          const a1 = { v: 0 };
          const v0 = val(A, null, a0);
          const v1 = val(B, null, a1);
          if (v1 < v0 - 1e-12) lowHere++;
          if (v1 > v0 + 1e-12) rose++;
          const w0 = val(A, detail, a0);
          const w1 = val(B, detail, a1);
          if (w1 < w0 - 1e-12) {
            const flip = (a: number): number => Math.min(1, Math.max(0, (a - 0.4) * 5));
            if (flip(a0.v) !== flip(a1.v)) detHere++;
            else fallsElsewhere++;
          }
          checked++;
        }
      }
      fallsLow += lowHere;
      fallsDetail += detHere;
      said.push(`${c0} to ${c1}: ${lowHere} and ${detHere}`);
    }
    ok(fallsLow === 0 && rose > 10_000, `more cover is more cloud at every place and height of a fair cumulus deck on the twin: his low cloud, its rise and the core's weight never fall (${checked} points over three steps of cover, ${rose} rising; falling, the low cloud then the detail's flip: ${said.join('; ')})`);
    ok(fallsElsewhere === 0, `with the detail read, a point gets less cloud for more cover only where the detail's wispy-to-billowy flip (a share of the heap's own column, the brief's) moved as the heap's top rose (${fallsDetail} such points of ${checked}, none elsewhere)`);
  }
}

// ------------------------------------------------------------------------------------------------ 8. the column, the frame and the wetness's dials
{
  const o = SHAPE_NUM;
  const col = newRecipeColumn();
  recipeColumnOf(o, 2000, 1500, 5000, 1300, 0.4, 0.5, 1, col);
  ok(near(col.base, 1300, 1e-9) && near(col.height, 0.4 * 0.5 * (5000 - 1300), 1e-9) && near(col.alt, 700 / (0.2 * 3700), 1e-12), "at Height from heaps 1 a column stands on the heap's own base and rises to its own top (its share of the layer from that base, times the types' reach)");
  recipeColumnOf(o, 2000, 1500, 5000, 1300, 0.4, 0.5, 0, col);
  ok(col.base === 1500 && col.height === 3500, 'at 0 every column is the whole layer (his)');
  recipeColumnOf(o, 1300 + 0.2 * 3700 + 10, 1500, 5000, 1300, 0.4, 0.5, 1, col);
  const fr = newRecipeFrame();
  const look = { erodeLow: 0.3, erodeHigh: 0.25, flatBase: 350, anvil: 0.9, anvilDepth: 1050, wetFirms: 0.3 };
  recipeCutFrameOf(o, col, 0.4, 0.75, 1, 1, 0, look, fr);
  ok(col.below === 0 && fr.anvilW === 0 && fr.threshold === 1, "over a column's top nothing passes, our anvil's spread included (it stays in the column)");
  recipeColumnOf(o, 1300 + 0.95 * 9000, 1300, 1300 + 9000, 1300, 1, 1, 1, col);
  recipeCutFrameOf(o, col, 0.4, 0.75, 1, 1, 0, look, fr);
  const thrCb = fr.threshold;
  recipeCutFrameOf(o, col, 0.4, 0.75, 1, 0.5, 0, look, fr);
  ok(fr.anvilW === 0 && thrCb < fr.threshold - 0.3, `our anvil spreads a cumulonimbus's top within its depth under the column's top (the cut ${thrCb.toFixed(3)} against ${fr.threshold.toFixed(3)} at a cumulus's type, nothing there)`);
  // The flat base and the density's rise in metres, never over his shares of a shallow type's whole column (here every heap stands
  // at its whole top, so its column is its type's).
  recipeColumnOf(o, 1300 + 100, 1300, 1300 + 9000, 1300, 1, 1, 1, col);
  recipeCutFrameOf(o, col, 0.4, 0.75, 1, 1, 0, look, fr);
  const rampTall = fr.altCov;
  recipeColumnOf(o, 1300 + 100 * (600 / 9000), 1300, 1300 + 600, 1300, 1, 1, 1, col);
  recipeCutFrameOf(o, col, 0.4, 0.75, 1, 1, 0, look, fr);
  ok(near(rampTall, 100 / 350, 1e-12) && near(fr.altCov, Math.min(1, (100 * (600 / 9000)) / 60), 1e-12), `the flat base opens over 350 m in a 9 km tower (100 m up: ${rampTall.toFixed(3)}) and over his tenth in a 600 m heap`);
  recipeColumnOf(o, 1300 + 900, 1300, 1300 + 9000, 1300, 1, 1, 1, col);
  ok(near(recipeRiseOf(o, col, 1750), 900 / 1750 + 0.1, 1e-12), 'the density rises over 1,750 m in a tall column (his half of his layer), so a tower keeps a dense body');
  // The wetness: nought-neutral, thickening and firming.
  recipeColumnOf(o, 1300 + 900, 1300, 1300 + 3000, 1300, 1, 1, 1, col);
  recipeCutFrameOf(o, col, 0.5, 0.2, 1, 0.5, 0, look, fr);
  const dry = { l: fr.eLow, h: fr.eHigh };
  recipeCutFrameOf(o, col, 0.5, 0.2, 1, 0.5, 1, look, fr);
  ok(near(fr.eLow, dry.l * 0.7, 1e-12) && near(fr.eHigh, dry.h * 0.7, 1e-12), 'Wet firms: both erosions times (1 - 0.3 × the wetness) at its start, so a raining cloud has firmer edges');
  recipeCutFrameOf(o, col, 0.5, 0.2, 1, 0.5, 1, { ...look, wetFirms: 0 }, fr);
  ok(fr.eLow === dry.l && fr.eHigh === dry.h, 'Wet firms at nought: the erosions as they come, to the bit');
  // The flat base and the density's rise are measured against the types' whole column, never the heap's own top: a heap the cover
  // raises opens its base and thickens as before at every height under its old top (the checker's finding: capped by the heap's
  // own column, a taller heap rose more slowly and a point near its base got less cloud for more cover).
  {
    const a = newRecipeColumn();
    const b = newRecipeColumn();
    const fa = newRecipeFrame();
    const fb = newRecipeFrame();
    let worstRamp = 0;
    let worstRise = 0;
    let capped = 0;
    for (let k = 0; k < 4000; k++) {
      // A cumulus layer of 2.2 km over a heap's base 200 m under it; the heap's top share and a taller one, a point under the lower.
      const share = 0.1 + 0.7 * rnd();
      const share2 = Math.min(1, share + 0.05 + 0.3 * rnd());
      const y = 1300 + share * 2400 * rnd();
      recipeColumnOf(o, y, 1500, 3700, 1300, share, 1, 1, a);
      recipeColumnOf(o, y, 1500, 3700, 1300, share2, 1, 1, b);
      // A curve whole to the top (gs = ge = 1), so the altitude coverage is the flat base's opening alone.
      recipeCutFrameOf(o, a, 0.4, 1, 1, 0.5, 0, look, fa);
      recipeCutFrameOf(o, b, 0.4, 1, 1, 0.5, 0, look, fb);
      worstRamp = Math.max(worstRamp, Math.abs(fa.altCov - fb.altCov));
      worstRise = Math.max(worstRise, Math.abs(recipeRiseOf(o, a, 1750) - recipeRiseOf(o, b, 1750)));
      if (a.whole * 0.5 < 1750) capped++;
    }
    ok(worstRamp < 1e-12 && worstRise < 1e-12 && capped === 4000 && a.whole === 2400, `in a 2.2 km cumulus layer (its whole column 2,400 m from a heap's base, so both caps bind: 240 m and 1,200 m), a heap the cover raises has the same flat base and the same density at every height under its old top (4,000 heaps, most ${Math.max(worstRamp, worstRise).toExponential(1)} apart)`);
  }
  // Where the extra density goes (the owner's caution of 3 December: towers and nimbostratus read "almost like rocks"): to the core.
  ok(recipeCoreOf(o, 0.7, 1, 0.5, 0) === 1 && recipeCoreOf(o, 0.7, 1, 0, 1) === 1 && recipeCoreOf(o, 0, 1, 0.5, 1) === 1 && recipeCoreOf(o, 1, 1, 0, 0) === 1, "the core's weight is one for a cumulus with no wetness or Wet thickens at nought (the anchor's), at every depth");
  ok(recipeCoreOf(o, 0, 1.6, 0.5, 1) === 1 && near(recipeCoreOf(o, 1, 1.6, 0.5, 1), 1.6 * 1.5, 1e-12) && near(recipeCoreOf(o, 0.5, 1.6, 0.5, 1), 1.3 * 1.25, 1e-12) && near(recipeCoreOf(o, 1, 1.3, 0.5, 0.4), 1.3 * 1.2, 1e-12), 'a cumulonimbus on a wet place keeps a cumulus\'s skin (one at a value of nought) and is its density times (1 + Wet thickens × wet) in its core, (1 + (d − 1) v)(1 + k wet v) between: density to the core, never the whole cloud evenly');
  ok(recipeCoreOf(o, 0, 0.7, 0, 0) === 0.7 && recipeCoreOf(o, 1, 0.7, 0, 0) === 0.7 && near(recipeCoreOf(o, 1, 0.85, 0.5, 1), 0.85 * 1.5, 1e-12), 'a type under a cumulus (stratus 0.7, stratocumulus 0.85) thins evenly as before; its wetness still goes to its core');
  {
    let rises = true;
    for (const d of [0.7, 1, 1.15, 1.3, 1.6]) for (const wet of [0, 0.4, 1]) for (let v = 0; v < 1; v += 0.01) if (recipeCoreOf(o, v + 0.01, d, 0.5, wet) < recipeCoreOf(o, v, d, 0.5, wet)) rises = false;
    ok(rises, 'the core\'s weight never falls deeper into a cloud, for every type and wetness');
  }
  const march = src('sky/clouds/cloudMarch.ts');
  const cut = march.slice(march.indexOf('function cutLayerOf('), march.indexOf("// ---------------------------------------------------------------- the march's graph"));
  ok(cut.includes('const extCol = ext.mul(Q.re.z).mul(recipeCoreOf(SHAPE_NODE, float(1), q2.x, Q.rk.z, g3.z));') && !/q2\.x\.mul\(|\.mul\(q2\.x\)/.test(cut) && !/Q\.rk\.z\.mul\(/.test(cut), "the march lays the types' density and the wetness on a point only through the core's weight (its density, `recipeDensityWiredOf`); the cloud over a point for the sky's light, a column's estimate, takes them at a value of one (the build before's even factor), and nothing multiplies the whole cloud by them evenly");
}

// ------------------------------------------------------------------------------------------------ 9. the wrap of every offset
{
  const L = [newCloudLayer('cumulus'), newCloudLayer('cirrus')];
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const count = packStack(L, newStackFrame(), stack);
  const drift = new Float64Array(CLOUD_LAYER_MAX * 4);
  const feed: RecipeFeed = { stack, count, drift, seconds: 0 };
  const out = new Float64Array(RECIPE_FRAME_FLOATS);
  const T = RECIPE_TUNE;
  const saved = { ...T };
  T.shapeTile = 16667;
  T.detailTile = 2778;
  T.curlTile = 1667;
  T.slide = 1.3;
  T.curlSlide = 0.4;
  T.rise = 3.5;
  T.shapeSlide = 0.27;
  T.shapeRise = 1.1;
  T.detailSlide = -0.19;
  T.detailRise = -0.7;
  T.warpTile = 7777;
  T.warpSlide = 0.45;
  const wrapGap = (a: number, b: number): number => {
    const d = Math.abs(a - b) % 1;
    return Math.min(d, 1 - d);
  };
  const W = { x: 123_456.7, y: 1_850.3, z: -98_765.4 };
  let worst = 0;
  let cases = 0;
  const check = (cam: { x: number; y: number; z: number }): void => {
    recipeFrameInto(feed, cam, out);
    const px = W.x - cam.x;
    const py = W.y - cam.y;
    const pz = W.z - cam.z;
    const dx = drift[0];
    const dz = drift[1];
    const upS = W.y - (T.rise + T.shapeRise) * feed.seconds;
    const upD = W.y - (T.rise + T.detailRise) * feed.seconds;
    const pairs: [number, number][] = [
      [px / T.shapeTile + out[0], (W.x - (T.slide + T.shapeSlide) * dx) / T.shapeTile],
      [py / T.shapeTile + out[1], upS / T.shapeTile],
      [pz / T.shapeTile + out[2], (W.z - (T.slide + T.shapeSlide) * dz) / T.shapeTile],
      [px / T.curlTile + out[3], (W.x - (T.slide + T.curlSlide) * dx) / T.curlTile],
      [px / T.detailTile + out[4], (W.x - (T.slide + T.detailSlide) * dx) / T.detailTile],
      [py / T.detailTile + out[5], upD / T.detailTile],
      [pz / T.detailTile + out[6], (W.z - (T.slide + T.detailSlide) * dz) / T.detailTile],
      [pz / T.curlTile + out[7], (W.z - (T.slide + T.curlSlide) * dz) / T.curlTile],
      [px / T.warpTile + out[RECIPE_SLOT.warp], (W.x - T.warpSlide * dx) / T.warpTile],
      [pz / T.warpTile + out[RECIPE_SLOT.warp + 1], (W.z - T.warpSlide * dz) / T.warpTile],
    ];
    for (const [a, b] of pairs) worst = Math.max(worst, wrapGap(a, b));
    for (let k = 0; k < RECIPE_FRAME_FLOATS; k++) {
      // The anvil's lean (a bounded move, never a wrapped offset) is no share of a tile.
      if (k % RECIPE_LAYER_FLOATS < RECIPE_SLOT.lean && !(out[k] >= 0 && out[k] < 1)) worst = Infinity;
    }
    cases++;
  };
  for (let x = -3 * 16667; x <= 3 * 16667; x += 97) check({ x, y: 40.5 + (x % 911), z: 1000 - x * 0.37 });
  for (let x = 0; x < 6000; x += 2) check({ x: 1_234_567.5 + x, y: 2_000.25, z: -7_654_321.25 - x });
  for (let s = 0; s < 400; s++) {
    feed.seconds = s * 79_123.5;
    drift[0] = s * 750_000.3;
    drift[1] = -s * 410_000.7;
    check({ x: 5_000.5 + s, y: 900.5, z: -3_000.25 });
  }
  ok(worst < 1e-6, `one world point's read in the shape, the detail, the curl and our warp holds still in every picture as the camera steps across tiles and the drift and the rise run on, each read at its own slide and rise (${cases} cameras, most ${worst.toExponential(1)} of a tile)`);
  Object.assign(T, saved);
  const march = src('sky/clouds/cloudMarch.ts');
  const body = march.slice(march.indexOf('function cutLayerOf('), march.indexOf("// ---------------------------------------------------------------- the march's graph"));
  const reads = body.split('\n').filter((l) => /Q\.(shape|detail|curl)\.sample\(/.test(l)).map((l) => l.trim());
  ok(reads.length === 4, `the cut reads four of his pictures, our warp's second read of the curl among them (${reads.length})`);
  ok(reads.some((l) => l.includes('Q.shape.sample(p.mul(Q.rt.x).add(ro.xyz).add(sOff).sub(vec3(rd.x, 0, rd.y).mul(leanK)))')) && reads.some((l) => l.includes('Q.curl.sample(p.xz.mul(Q.rt.z).add(vec2(ro.w, ro2.w)))')) && reads.some((l) => l.includes('Q.curl.sample(p.xz.mul(Q.rv.y).add(rl.xy))')) && /const duv = p\.mul\(Q\.rt\.y\)\.add\(ro2\.xyz\)\.add\(vec3\(cq\.x, 0, cq\.y\)\.mul\(bend\)\)\.sub\(vec3\(rd\.z, 0, rd\.w\)\.mul\(leanK\)\);/.test(body) && reads.some((l) => l.includes('Q.detail.sample(duv)')), "each read is the place over its own tile plus its own offset: the shape (rt.x, ro.xyz, then our warp's and our lean's bounded moves), the detail (rt.y, ro2.xyz), the curl (rt.z, its own x and z), our warp's curl (rv.y, rl.xy)");
  ok(reads.every((l) => !/\.mul\((0\.\d+|\d+\.\d+)\)/.test(l)), 'no picture of his is read at a fraction of another frame');
  const named = body.match(/\.sample\([^;]*?\)\.level\(0\)/g) ?? [];
  const all = (body.match(/(?<!face)\.sample\(/g) ?? []).length;
  ok(all === 5 && named.length === 5, `every picture the cut reads inside the march's loops is read at a named level, the map's warp read among them (${named.length} of ${all})`);
  ok(/If\(Q\.rv\.x\.greaterThan\(0\), \(\) => \{\s*const rl = rq\(lq\.add\(RQ_AT\.rl\)\);\s*const wq2 = vec4\(Q\.curl\.sample\(p\.xz\.mul\(Q\.rv\.y\)\.add\(rl\.xy\)\)\.level\(0\)\)/.test(body), "our warp's read of the curl stands inside its own switch (the warp over nought)");
  // The cut's six arrays are one binding on the card (the one march carries ours' body beside it, under WebGPU's twelve a stage).
  ok((body.match(/uniformArray\(/g) ?? []).length === 0 && march.includes("const RCH = uniformArray([...u.rch, ...RECIPE_U.rq], 'vec4').setGroup(renderGroup);") && /const rq = \(k: Any\): Any => vec4\(Q\.rq\.element\(int\(k\)\.add\(RQ_BASE\)\)\);/.test(body) && !/uniformArray\(U\.(rq|ro|ro2|rl|rd|rc|rcut)\b/.test(march), "the cut's per-layer numbers, its types' curves and its cut's row ride after the layers' reaches in the march's own array (no binding of their own: ours' body beside the cut bound thirteen of the card's twelve uniform buffers)");
}

// ------------------------------------------------------------------------------------------------ 10. the one program
{
  RECIPE_ASK.ask = false;
  const { AIR } = await import('../../../src/sky/air/airApi.ts');
  const { markSeeTarget } = await import('../../../src/sky/air/airSee.ts');
  const { markMotionTarget } = await import('../../../src/core/gpu/motion.ts');
  const M = await import('../../../src/sky/clouds/cloudMarch.ts');
  const G = await import('../../../src/sky/clouds/cloudRecipeGpu.ts');
  const { CLOUD_FEED, setCloudsOn } = await import('../../../src/sky/clouds/cloudTune.ts');
  const depth = new THREE.DepthTexture(64, 36, THREE.FloatType);
  const target = new THREE.RenderTarget(64, 36, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true, samples: 0, depthTexture: depth, count: 3 });
  target.texture.name = 'fx.scene';
  markMotionTarget(target);
  markSeeTarget(target);
  AIR.tables = { nodes: {}, ready: true } as Any;
  AIR.frame.on = true;
  M.CLOUD_FACE.face = { sample() {}, sampleProfile() {}, sampleCut() {}, weights() {}, slot() {}, typeSlot() {}, frame: null, band() {} } as Any;
  M.CLOUD_FACE.ready = () => true;
  const drawn: Any[] = [];
  let compiles = 0;
  let computes = 0;
  const r: Any = { reversedDepthBuffer: true, getRenderTarget: () => null, setRenderTarget() {}, render(mesh: Any) { drawn.push(mesh); }, compileAsync: () => { compiles++; return Promise.resolve(); }, compileComputeAsync: () => Promise.resolve(), compute() { computes++; }, copyTextureToTexture() {} };
  const pass = new M.GpuCloudPass(r, target);
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
  camera.position.set(1_234_567.5, 40.5, -2_345_678.5);
  camera.updateMatrixWorld();
  const ctx: Any = { renderer: r, near: 0.05, far: 9000.5, space: false, cameraUnderwater: false, cameraSubmerged: false, frame: 0, tanHalfFov: new THREE.Vector2(1.1, 0.6), camera, dt: 0.0166, cameraCut: false };
  const io: Any = { width: 64, height: 36, texture: new THREE.Texture() };
  const L = [newCloudLayer('cumulus'), newCloudLayer('cirrus')];
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  CLOUD_FEED.stack = stack;
  CLOUD_FEED.count = packStack(L, newStackFrame(), stack);
  CLOUD_FEED.drift = new Float64Array(CLOUD_LAYER_MAX * 4);
  CLOUD_FEED.layers = L;
  CLOUD_FEED.version = 1;
  const tick = () => new Promise((res) => setImmediate(res));
  const frames = async (n: number): Promise<void> => {
    for (let i = 0; i < n; i++) {
      ctx.frame++;
      if (pass.enabled(ctx)) {
        pass.prepare(ctx);
        pass.render(ctx, io, io);
      }
      await tick();
    }
  };
  setCloudsOn(true);
  const built0 = M.CLOUD_MARCH_STATS.built;
  const items = pass.materials();
  ok(items.length === 5 && G.recipeNoiseNow() !== null && G.RECIPE_NOISE_STATS.made === 1, "the warm-up behind the loading screen is handed one march against both its targets, the resolve, the motion and the composite (no second program), his noise made with the graphs and its bake begun there");
  await frames(2);
  await frames(40);
  const marches = drawn.filter((m) => m.material?.name === 'fx.gpu.clouds.march');
  ok(pass.drewLast && marches.length > 0 && marches.every((m) => m === marches[0]) && G.recipeNoiseNow()!.baked && pass.recipeReady(), 'the pass draws once his noise is whole beside ours, and every march drawn is the one program');
  ok(M.CLOUD_MARCH_STATS.built === built0 + 2, `the pass builds its two graphs once (the one march and the composite, ${M.CLOUD_MARCH_STATS.built - built0}; the stat counts both, as before)`);
  // A moved dilation with no curtain (none in node): nothing drawn until the shape volume is whole again, a slab a frame.
  tuneRecipe({ dilate: 0.45 });
  ok(RECIPE_ASK.ask, 'moving the dilation asks for the bake again');
  const said = M.recipeAsk();
  ok(/slab a frame/.test(said) && !G.recipeNoiseNow()!.baked, `with no curtain the noise is baked again a slab a frame (${said})`);
  const c0 = computes;
  const d0 = drawn.length;
  await frames(5);
  ok(drawn.length === d0 && computes > c0, 'meanwhile the clouds are not drawn (no half-baked noise) and the bake goes on');
  await frames(40);
  ok(pass.drewLast && G.recipeNoiseNow()!.baked && G.recipeNoiseNow()!.bakedDilate === 0.45, 'and they draw again once it is whole at the new dilation');
  tuneRecipe({ dilate: 0.3 });
  M.recipeAsk();
  await frames(45);
  RECIPE_ASK.ask = false;
  // A moved dilation under the app's curtain: its screen paints before its work runs (`CURTAIN_TUNE.paintMs`, 250 ms of frames),
  // and the frames meanwhile bake nothing (the checker's finding: they baked it a slab a frame through the in-play path, and the
  // curtain's bake then ran it all again); the curtain's work bakes the shape volume whole once, behind the screen.
  {
    let paint = (): void => {};
    const painted = new Promise<void>((res) => {
      paint = res;
    });
    let worked = false;
    RECIPE_CURTAIN.run = async (_what, work) => {
      await painted;
      await work();
      worked = true;
    };
    tuneRecipe({ dilate: 0.45 });
    const said2 = M.recipeAsk();
    const s0 = G.RECIPE_NOISE_STATS.slabsBaked;
    const d1 = drawn.length;
    await frames(12);
    const during = G.RECIPE_NOISE_STATS.slabsBaked - s0;
    ok(/behind the loading screen/.test(said2) && pass.recipeCurtain && during === 0 && drawn.length === d1 && !G.recipeNoiseNow()!.baked, `while a moved dilation's curtain paints, the frames bake none of his noise and draw nothing (${during} slabs over 12 frames)`);
    paint();
    await frames(8);
    const after = G.RECIPE_NOISE_STATS.slabsBaked - s0;
    ok(worked && after === RECIPE_SPEC.slabs && G.RECIPE_NOISE_STATS.bakeWhere === 'screen' && !pass.recipeCurtain && pass.drewLast && G.recipeNoiseNow()!.bakedDilate === 0.45, `the curtain's work bakes the shape volume whole once behind the screen (${after} slabs, ${RECIPE_SPEC.slabs} a bake), and the clouds draw again after it`);
    RECIPE_CURTAIN.run = null;
    tuneRecipe({ dilate: 0.3 });
    M.recipeAsk();
    await frames(45);
    RECIPE_ASK.ask = false;
  }
  const rep = (pass.report() as Any).recipe;
  ok(rep.ready === true && typeof rep.noise === 'object' && !('on' in rep), "the report says his noise is whole (no switch: the cut is the low clouds' one model)");
  // The march's text: one density, ours' body for high layers unchanged behind the flag, the cut's for the rest; one draw.
  const march = src('sky/clouds/cloudMarch.ts');
  ok(march.includes("const dens = densityFn(R, Q, 'full');") && march.includes("const densL = densityFn(R, Q, 'light');") && march.includes('const Q = recipeReadsOf(s.recipe, g, RCH);'), 'one density in both its forms, the cut\'s reads always made');
  ok(march.includes('If(inBand.and(hiL.greaterThan(0.5)), () => {') && march.includes('If(inBand.and(hiL.lessThan(0.5)), () => {') && march.includes('const hiL = float(vec4(face.slot(li, 6)).w).toVar(`swgCloud${tag}Hi`);'), "the layer loop draws a high layer by ours' body (behind the stack's flag) and every other by the cut, one uniform branch a layer");
  const lightCalls = march.match(/tau\.addAssign\(vec4\(densL\(lp, heightOf\(lp\), max\(fpLit, T1\.z\.mul\([^\n]*?\)\), detL\)\)\.x\.mul\(/g) ?? [];
  ok(lightCalls.length === 3 && march.includes("const detL = float(select(T.greaterThan(Q.re.w), float(1), float(0))).toVar('swgCloudRDet');"), "the light march's three calls hand the cut the view ray's rule (1 - Detail in shading)");
  ok(/r\.setRenderTarget\(into\);\s*r\.render\(this\.marchG\.mesh, FX_CAMERA\);/.test(march) && !march.includes('marchR') && !march.includes('weatherStep'), 'the frame draws the one march; no second program, no weather map');
  // No camera term: no fade with distance and no far bottoms' extra anywhere in the cut.
  const rec = src('sky/clouds/cloudRecipe.ts');
  ok(!/fadeFrom|fadeSpan|farReach|weatherSquare|stormCover/.test(rec + march) && !('on' in RECIPE_TUNE) && !('coverage' in RECIPE_TUNE) && !('storm' in RECIPE_TUNE), "the camera terms (his distance fade and far bottoms' extra), his weather map, the switch, the global storm and the coverage, type and wetness dials are gone from the maths and the dials");
}

// ------------------------------------------------------------------------------------------------ 11. the dials
{
  const D = await import('../../../src/sky/clouds/cloudDials.ts');
  const T = RECIPE_TUNE;
  const flat = D.RECIPE_DIAL_ORDER.flatMap((p: { keys: readonly string[] }) => p.keys);
  ok(flat.length === Object.keys(T).length && new Set(flat).size === flat.length && Object.keys(T).every((k) => flat.includes(k as never)), `every dial of the cut stands once in the menu's order (${flat.length})`);
  const grp = D.recipeDialGroups()[0];
  ok(JSON.stringify(grp.dials.map((d: { key: string }) => d.key)) === JSON.stringify(flat.map((k: string) => `tune.recipe.${k}`)) && grp.dials.every((d: Any) => typeof d.note === 'string' && d.note.length > 40 && typeof d.label === 'string' && d.label.length > 3), 'the group lists them in that order, each with its label he reads and its note (what he sees at each end, its start and its reason)');
  const lab = Object.fromEntries(grp.dials.map((d: Any) => [d.key.slice('tune.recipe.'.length), d]));
  ok(lab.erodeLow.label === 'Carving (low erode)' && lab.erodeHigh.label === 'Wispy edges (high erode)' && lab.dilate.label === 'Fluffy to billowy' && lab.heapsDraw.label === 'Heaps draw the edge' && lab.heapHeight.label === 'Height from heaps' && lab.flatBase.unit === 'm' && lab.rise.unit === 'm/s' && lab.shadeDetail.label === 'Detail in shading', 'the labels he asked for: Carving (low erode), Wispy edges (high erode), Fluffy to billowy, Heaps draw the edge, Height from heaps; sizes and heights in metres');
  ok(Object.keys(T).every((k) => RECIPE_RANGE[k as keyof typeof T][0] <= RECIPE_START[k as keyof typeof T] && RECIPE_START[k as keyof typeof T] <= RECIPE_RANGE[k as keyof typeof T][1]), "every start stands inside its own range");
  ok(T.dilate === 0.3 && T.shapeTile === 16667 && T.detailTile === 2778 && T.curlTile === 1667 && T.curlReach === 69.4 && T.erodeLow === 0.3 && T.erodeHigh === 0.25 && T.density === 1 && T.heapHeight === 1 && T.flatBase === 350 && T.denseFrom === 1750 && T.wetThickens === 0.5 && T.wetFirms === 0.3 && T.anvil === 0.9 && T.anvilDepth === 1050 && T.anvilLean === 2000 && T.slide === 1 && T.rise === 3.5 && T.curlSlide === 0 && T.shadeDetail === 0.7 && T.heapsDraw === 0.75, "the starts: his where his exist (0.3, 16,667, 2,778, 1,667, 69.4, 0.3, 0.25, 3.5, Detail in shading 0.7, flat base 350 m and dense from 1,750 m), ours with reasons (Heaps draw the edge 0.75, Height from heaps 1, wet 0.5 and 0.3, anvil 0.9 over 1,050 m and 2,000 m downwind)");
  RECIPE_ASK.ask = false;
  const w = tuneRecipe({ heapsDraw: 1.7, nope: 1, flatBase: 'x' });
  ok(T.heapsDraw === 1 && !RECIPE_ASK.ask && w.some((s) => s.includes('nope')) && w.some((s) => s.includes('wants a number')) && w.some((s) => s.includes('held to 1')), 'the console holds a dial to its range, refuses one that is none or no number, in words, and asks for no bake but for a moved dilation');
  tuneRecipe({ heapsDraw: RECIPE_START.heapsDraw });
  const run = src('sky/clouds/cloudRun.ts');
  ok(run.includes('label: MAP_CELL_LABELS[k] ?? k') && D.MAP_CELL_LABELS.regionCells.includes('72 km') && D.MAP_CELL_LABELS.heapCells.includes('1.9 km'), "the map's dials counted in cells are labelled in km at a cumulus (their values and keys still cells)");
}

console.log(`\ncloudRecipe: ${checks} checks passed`);
