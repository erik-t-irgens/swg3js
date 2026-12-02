// His recipe (the overnight experiment of 2 December; after the method of the 2016 Stingray clouds plugin and post): the pure
// module `cloudRecipe.ts`, which the bake's computes, the weather's compute and the march's density are built from, run here with
// numbers, and the pass's switch over a stand-in renderer. Every check runs the game's own code:
//   1. the noise twin tiles: each picture is the same a whole tile away and continuous across its edges;
//   2. its ranges: each channel uses its eight bits, the weather's channels stand where his formulas put them;
//   3. the identities in the notes' "Exact addenda": the plain-sum Perlin and its octave form, squared F1 with one point a cell
//      and the half-cell shift, the subtractive octaves, the green as one minus the very Worley that dilates the red, the
//      detail's red and alpha one channel, the dilation (at 0.3 his (p + 0.6 w) 0.659), the off-two periods, the storm's mix;
//   4. the density twin against hand-worked values (a cumulus at mid-layer, a far cloud's base with its extra coverage);
//   5. the type's gradient blend;
//   6. the wrap of every offset: a world point's read holds still as the camera steps across tiles and as the drift and the
//      rise run on, and every picture the recipe's march reads is read at its own tile with its own offset;
//   7. the switch's off side: off, the pass builds and bakes nothing of the recipe and draws ours; on, it is prepared off the
//      frame and drawn; off again, ours at once with nothing built; and ours' graph is built as before.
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
  RECIPE_FRAME_FLOATS,
  RECIPE_LAYER_FLOATS,
  RECIPE_SALT,
  RECIPE_SIZES,
  RECIPE_SPEC,
  RECIPE_TUNE,
  RECIPE_TYPE_VALUE,
  SHAPE_CELLS,
  curlTexelOf,
  detailTexelOf,
  dilateOf,
  fbm2Of,
  gradientOf,
  newRecipeFrame,
  newRecipeLow,
  offTwoPeriods,
  pcg3Number,
  perlinOctaveOf,
  rangeOf,
  recipeAt,
  recipeFrameInto,
  recipeFrameOf,
  recipeLookNumbers,
  shapeTexelOf,
  tuneRecipe,
  typeGradientOf,
  weatherTexelOf,
  worley3Of,
  worleyF1Of,
  type RecipeFeed,
} from '../../../src/sky/clouds/cloudRecipe.ts';
import { SHAPE_NUM } from '../../../src/sky/clouds/cloudShape.ts';
import { CLOUD_LAYER_MAX, CLOUD_STACK_FLOATS, CLOUD_TYPES, CLOUD_TYPE_TUNE, newCloudLayer, newStackFrame, packStack } from '../../../src/sky/clouds/cloudLayers.ts';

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
const allNear = (a: readonly number[], b: readonly number[], eps: number): boolean => a.every((v, i) => near(v, b[i], eps));
const pct = (a: number[], f: number): number => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(f * (s.length - 1))];
};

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
  let worstW = 0;
  for (let i = 0; i < 100; i++) {
    const u = rnd();
    const v = rnd();
    const a = curlTexelOf(K, u, v, []);
    const b = curlTexelOf(K, u + 1, v - 1, []);
    worst = Math.max(worst, Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
    const wa = weatherTexelOf(K, u, v, 0.31, 0.72, 0.15, 0.94, []);
    const wb = weatherTexelOf(K, u + 1, v + 2, 0.31, 0.72, 0.15, 0.94, []);
    // ...and a slide moved by a whole square is the same map (a slide is wrapped at the square on the main thread).
    const wc = weatherTexelOf(K, u, v, 1.31, -0.28, 2.15, 0.94, []);
    for (let c = 0; c < 4; c++) worstW = Math.max(worstW, Math.abs(wa[c] - wb[c]), Math.abs(wa[c] - wc[c]));
  }
  ok(worst < 1e-9, `the curl picture's twin tiles (most ${worst.toExponential(1)})`);
  ok(worstW < 1e-9, `his weather map's twin tiles over the square, and a slide a whole square on is the same map (most ${worstW.toExponential(1)})`);
  // Across each picture's edge: the last texel's place and the first's a hair either side of the wrap stand on one field.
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
    const g = weatherTexelOf(K, 1 - 1e-6, y, 0.2, 0.3, 0.4, 0.5, []);
    const h = weatherTexelOf(K, 1e-6, y, 0.2, 0.3, 0.4, 0.5, []);
    for (let k = 0; k < 4; k++) edge = Math.max(edge, Math.abs(g[k] - h[k]));
  }
  ok(edge < 0.01, `every picture is continuous across its tile's edge (a hair either side differs by at most ${edge.toExponential(1)})`);
  ok(RECIPE_SIZES.shape === 256 && RECIPE_SIZES.detail === 64 && RECIPE_SIZES.curl === 128 && RECIPE_SIZES.weather === 256 && RECIPE_SIZES.shape % RECIPE_SPEC.slabs === 0, 'his sizes: the shape 256 cubed baked in whole slabs, the detail 64 cubed, the curl 128 square, the weather 256 square');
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
  const w: number[][] = [[], [], [], []];
  for (let i = 0; i < 1500; i++) {
    const c = curlTexelOf(K, rnd(), rnd(), []);
    cu.push(c[0], c[1]);
    const m = weatherTexelOf(K, rnd(), rnd(), 0.1, 0.2, 0.3, 0.4, []);
    for (let k = 0; k < 4; k++) w[k].push(m[k]);
  }
  ok(Math.min(...cu) >= -1 && Math.max(...cu) <= 1 && pct(cu, 0.99) > 0.2, `the curl stands within ±1 (his decode), its 99th ${pct(cu, 0.99).toFixed(2)}`);
  ok(Math.max(...w[0]) <= 0.5 + 1e-12 && Math.min(...w[0]) >= -0.4 - 1e-12 && Math.max(...w[1]) <= 1.5 + 1e-12 && Math.min(...w[1]) >= 0 && Math.max(...w[2]) <= 1.5 + 1e-12 && Math.min(...w[2]) >= 0 && Math.min(...w[3]) >= 0 && Math.max(...w[3]) <= 1, `his weather map's channels stand where his formulas put them (coverage ${Math.min(...w[0]).toFixed(2)} to ${Math.max(...w[0]).toFixed(2)}, type to ${Math.max(...w[1]).toFixed(2)}, wetness to ${Math.max(...w[2]).toFixed(2)}, storm to ${Math.max(...w[3]).toFixed(2)})`);
  // The storm's mix: each channel less the storm's share stands in its own formula's span.
  let mixOk = true;
  for (let i = 0; i < w[0].length; i++) {
    const s = w[3][i];
    const c = w[0][i] + s / 2;
    const t = w[1][i] - s * s;
    const e = w[2][i] - s;
    if (c < 0.1 - 1e-12 || c > 0.5 + 1e-12 || t < -1e-12 || t > 0.5 + 1e-12 || e < -1e-12 || e > 0.5 + 1e-12) mixOk = false;
  }
  ok(mixOk && w[3].some((s) => s > 0.2) && w[3].some((s) => s === 0), "the storm's mix: coverage less half the storm, type plus its square, wetness plus it (the storm high only where its noise is low)");
}

// ------------------------------------------------------------------------------------------------ 3. the identities
{
  ok(perlinOctaveOf(O, 1) === 1.25 && perlinOctaveOf(O, -1) === -0.25 && perlinOctaveOf(O, 0) === 0.5, 'his Perlin octave is 0.5 + 0.75 times the gradient noise (about -0.25 to 1.25)');
  ok(worley3Of(O, 0.2, 0.5, 0.7) === 1 - 0.2 - 0.3 * 0.5 - 0.3 * 0.7, 'his three-octave Worley is subtractive: (1 - F1 at s) - 0.3 F1 at 2s - 0.3 F1 at 4s');
  // The plain-sum Perlin, its remap, the Worley at 6 that dilates the red and the very same Worley's inverse in green.
  let worstR = 0;
  let worstG = 0;
  let pmean = 0;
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
    const pr = (P - 0.3) / 1.1;
    const wr = (w6 + 0.3) / 1.6;
    worstR = Math.max(worstR, Math.abs(t[0] - Math.min(1, Math.max(0, (pr + 0.6 * wr) * (1 - 0.5 * 0.6 ** 0.75)))));
    // Green is one minus the remap of W6 from [-0.4, 1]: where neither clamps, (1 - green) 1.4 - 0.4 and red's Worley 1.6 - 0.3 are W6.
    const g1 = (1 - t[1]) * 1.4 - 0.4;
    if (t[1] > 0.001 && t[1] < 0.999) worstG = Math.max(worstG, Math.abs(g1 - w6), Math.abs(wr * 1.6 - 0.3 - g1));
  }
  ok(worstR < 1e-9, `the red is the seven-octave plain-sum Perlin from [0.3, 1.4] dilated by the Worley at 6 from [-0.3, 1.3] at 0.3 ((p + 0.6 w) 0.659), clamped (most ${worstR.toExponential(1)})`);
  ok(worstG < 1e-9, `the green is one minus the very Worley at 6 that dilates the red (the two remaps one field, most ${worstG.toExponential(1)})`);
  ok(pmean > 0.8 && pmean < 1.2, `the Perlin sum is not divided by its amplitudes' total: it centres near 1 (mean ${pmean.toFixed(3)}), which is why its remap is from [0.3, 1.4]`);
  let same = true;
  for (let i = 0; i < 200; i++) {
    const d = detailTexelOf(K, rnd(), rnd(), rnd(), []);
    if (d[0] !== d[3]) same = false;
  }
  ok(same, "the detail's red and alpha are one channel (both his Worley at 10)");
  // F1: the SQUARED distance to the nearest of one point a cell, the lattice shifted by half a cell, against a brute force over
  // the 27 cells with the hash itself.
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
  // A feature point: cell (2, 3, 4) of 6, its point at (cell + hash - 0.5) / cells in tiles (the half-cell shift): F1 is nought
  // there, and a tenth of a cell off it about a hundredth (squared, no root).
  pcg3Number(2 + 99, 3, 4, out);
  const fp = [(2 + out[0] - 0.5) / 6, (3 + out[1] - 0.5) / 6, (4 + out[2] - 0.5) / 6];
  const f0 = worleyF1Of(O, fp[0], fp[1], fp[2], 6, 99);
  const f1 = worleyF1Of(O, fp[0] + 0.1 / 6, fp[1], fp[2], 6, 99);
  ok(f0 < 1e-12 && near(f1, 0.01, 1e-9), `a feature point stands at its cell plus its hash less half a cell: F1 ${f0.toExponential(1)} on it, ${f1.toFixed(4)} a tenth of a cell off (the square, not the distance)`);
  // The dilation.
  const d03 = dilateOf(SHAPE_NUM, 0.4, 0.7, 0.3);
  ok(near(d03, (0.4 + 0.6 * 0.7) * (1 - 0.5 * 0.6 ** 0.75), 1e-12) && near(1 - 0.5 * 0.6 ** 0.75, 0.659, 1e-3), `the dilation at 0.3 is his (p + 0.6 w) 0.659 (${d03.toFixed(4)} for p 0.4, w 0.7)`);
  ok(dilateOf(SHAPE_NUM, 0.4, 0.7, 0) === 0.4 && near(dilateOf(SHAPE_NUM, 0.4, 0.7, 1), 0.7, 1e-12) && near(dilateOf(SHAPE_NUM, 0.4, 0.7, 0.5), dilateOf(SHAPE_NUM, 0.4, 0.7, 0.5 + 1e-12), 1e-9) && near(dilateOf(SHAPE_NUM, 0.4, 0.7, 0.75), (0.7 + 0.5 * 0.4) * (0.5 + 0.5 * 0.5 ** (1 / 0.75)), 1e-12), 'the dilation runs from all Perlin at 0 to all Worley at 1, continuous at a half, his upper branch above it');
  ok(JSON.stringify(offTwoPeriods(3, 5)) === '[3,6,12,25,50]' && JSON.stringify(offTwoPeriods(2, 5)) === '[2,4,8,16,33]' && JSON.stringify(offTwoPeriods(4, 5)) === '[4,8,16,33,66]' && JSON.stringify(offTwoPeriods(5.5, 5)) === '[6,11,23,45,91]', "his off-two steps (2.02, 2.03, 2.01, 2.01) to the nearest whole periods, so his curl and weather noises tile: 3, 6, 12, 25, 50 for the curl");
  // The curl is the curl of his five-octave Perlin at 3 periods by central differences of 0.05, (dN/dv, -dN/du), scaled and clamped.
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

// ------------------------------------------------------------------------------------------------ 4. the density twin
{
  const look = { fadeFrom: 5000, fadeSpan: 20000, farReach: 12000, erodeLow: 0.3, erodeHigh: 0.25 };
  const fr = newRecipeFrame();
  const lo = newRecipeLow();
  // A cumulus at mid-layer beside the camera, worked by hand: its gradient (0.2, 1.0), the altitude coverage 1 times (1 - 0.3 /
  // 0.8) = 0.625, no fade and no extra, eroded 0.3 and 0.25, the threshold mix(1, 0.42 - 0.3, 0.625) = 0.45; the shape's
  // (0.8, 0.5, 0.4, 0.3) cut and eroded to 0.636364, 0.572193, 0.513855, 0.465775; the detail (0.6, 0.5, 0.4) halfway flipped
  // to (0.5, 0.5, 0.5) and eroded by 0.125, 0.1 and 0.075 to 0.389457, 0.321619, 0.266615; the rise whole.
  const v = recipeAt({ alt: 0.5, cover: 0.35, type: 0.5, hd: 0, shape: [0.8, 0.5, 0.4, 0.3], detail: [0.6, 0.5, 0.4] }, look, fr, lo);
  ok(near(fr.gs, 0.2, 1e-12) && near(fr.ge, 1, 1e-12) && near(fr.altCov, 0.625, 1e-12) && near(fr.cover, 0.35, 1e-12) && near(fr.eLow, 0.3, 1e-12) && near(fr.eHigh, 0.25, 1e-12) && fr.extra === 0 && near(fr.threshold, 0.45, 1e-12), `a cumulus at mid-layer: the gradient (0.2, 1), the altitude coverage 0.625, the erosions 0.3 and 0.25, the threshold 0.45 (${fr.threshold.toFixed(6)})`);
  ok(near(lo.pre, 0.636364, 1e-6) && near(lo.l1, 0.572193, 1e-6) && near(lo.l2, 0.513855, 1e-6) && near(lo.l3, 0.465775, 1e-6), `...its low cloud cut at the threshold and eroded three times in turn by green, blue and alpha times 0.3 (${lo.l3.toFixed(6)})`);
  ok(near(v, 0.266615, 1e-6), `...its detail flipped halfway at mid-layer and eroded by 0.25, 0.8 of it and 0.6 of it, the rise whole: ${v.toFixed(6)} against 0.266615 by hand`);
  // A far cloud's base: 6 km out the fade is 0.05 (the coverage 0.35 stands), the far reach half, the extra 0.5 (1 - 0.25) 0.25 =
  // 0.09375, the altitude coverage 0.5, the threshold mix(1, 0.02625, 0.5) = 0.513125; the rise 0.2.
  recipeFrameOf(SHAPE_NUM, 0.05, 0.35, 0.5, 6000, look, fr);
  ok(near(fr.extra, 0.09375, 1e-12) && near(fr.altCov, 0.5, 1e-12) && near(fr.cover, 0.35, 1e-12) && near(fr.threshold, 0.513125, 1e-12), `a far cloud's base: the extra coverage 0.09375 and the threshold 0.513125 (${fr.threshold.toFixed(6)}), the far clouds' pancake look`);
  recipeFrameOf(SHAPE_NUM, 0.5, 0.35, 0.5, 20000, look, fr);
  ok(near(fr.cover, 0.25, 1e-12), `20 km out the coverage used is min(c, 1 - fade) = 0.25 (${fr.cover.toFixed(4)})`);
  // Past 25 km the coverage number is nought, and in his formula that LOWERS the threshold and the erosions (his coverage thins
  // the clouds as it rises: his storm lowers it too): mix(1, -0.3 - extra, 0.625) = 0.1875 at mid-layer, no erosion.
  recipeFrameOf(SHAPE_NUM, 0.5, 0.35, 0.5, 30000, look, fr);
  ok(fr.cover === 0 && fr.eLow === 0 && fr.extra === 0 && near(fr.threshold, 0.1875, 1e-12), `past 25 km the coverage number is nought and his threshold falls to mix(1, -0.3, 0.625) = 0.1875 (${fr.threshold.toFixed(4)}), the erosions to none: his far clouds thicken`);
  // Over the type's top nothing passes; with nothing eroding the low cloud is the red's cut alone.
  const v2 = recipeAt({ alt: 0.95, cover: 0.35, type: 0, hd: 0, shape: [1, 1, 1, 1], detail: [1, 1, 1] }, look, fr, lo);
  ok(v2 === 0 && fr.altCov === 0 && fr.threshold === 1, "over a stratocumulus's top (0.3 of the layer) the threshold is whole and nothing passes");
  recipeAt({ alt: 0.5, cover: 0.35, type: 0.5, hd: 0, shape: [0.8, 0, 0, 0], detail: null }, { ...look, erodeLow: 0 }, fr, lo);
  ok(near(lo.l3, lo.l0, 1e-12) && near(lo.l0, (0.8 - 0.45) / 0.55, 1e-12), 'with no erosion the low cloud is the red carried from [threshold, 1] alone');
  ok(recipeLookNumbers().erodeLow === RECIPE_TUNE.erodeLow && RECIPE_TUNE.erodeLow === 0.3 && RECIPE_TUNE.erodeHigh === 0.25 && RECIPE_TUNE.fadeFrom === 5000 && RECIPE_TUNE.fadeSpan === 20000 && RECIPE_TUNE.farReach === 12000, 'the dials read by the cloud are the tune\'s');
}

// ------------------------------------------------------------------------------------------------ 5. the type's gradient blend
{
  const fr = newRecipeFrame();
  const at = (t: number): [number, number] => {
    typeGradientOf(SHAPE_NUM, t, fr);
    return [fr.gs, fr.ge];
  };
  ok(allNear(at(0), [0.1, 0.3], 1e-12) && allNear(at(0.5), [0.2, 1], 1e-12) && allNear(at(1), [0.75, 1], 1e-12), 'the type blend: stratocumulus (0.1, 0.3) at 0, cumulus (0.2, 1) at a half, cumulonimbus (0.75, 1) at 1');
  ok(allNear(at(0.25), [0.15, 0.65], 1e-12) && allNear(at(0.75), [0.475, 1], 1e-12), 'between, the weights (1 - clamp(t / 0.5)), (1 - |t - 0.5| 2), clamp(t - 0.5) / 0.5 blend the gradients (0.25: (0.15, 0.65); 0.75: (0.475, 1))');
  ok(allNear(at(1.5), at(1), 1e-12) && allNear(at(-0.3), at(0), 1e-12), "a type past one (the storm's mix lifts it) is held at one, where his weights would turn negative");
  let sums = true;
  for (let t = 0; t <= 1; t += 0.01) {
    const ws = 1 - Math.min(1, Math.max(0, t / 0.5));
    const wc = 1 - Math.abs(t - 0.5) * 2;
    const wb = Math.min(1, Math.max(0, t - 0.5)) / 0.5;
    if (!near(ws + wc + wb, 1, 1e-12) || ws < 0 || wc < -1e-12 || wb < 0) sums = false;
  }
  ok(sums, 'the three weights sum to one and stand over nought across 0 to 1');
  ok(RECIPE_TYPE_VALUE.stratocumulus === 0 && RECIPE_TYPE_VALUE.stratus === 0 && RECIPE_TYPE_VALUE.nimbostratus === 0 && RECIPE_TYPE_VALUE.cumulus === 0.5 && RECIPE_TYPE_VALUE.towering === 0.75 && RECIPE_TYPE_VALUE.cumulonimbus === 1 && RECIPE_TYPE_VALUE.altocumulus === 0 && RECIPE_TYPE_VALUE.cirrus === 0 && CLOUD_TYPES.every((t) => t in RECIPE_TYPE_VALUE), "a layer's own types' values: the sheets 0, cumulus 0.5, towering 0.75, cumulonimbus 1, alto and cirro 0");
  // A layer's type and density by its types' shares at the level now.
  const L = [newCloudLayer('cumulus'), newCloudLayer('stratocumulus')];
  L[1].types = ['stratocumulus', 'cumulonimbus'];
  L[1].shares = [0.5, 0.5];
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const count = packStack(L, newStackFrame(), stack);
  const feed: RecipeFeed = { stack, count, drift: new Float64Array(CLOUD_LAYER_MAX * 4), seconds: 0, aloft: new Float64Array(2) };
  const out = new Float64Array(RECIPE_FRAME_FLOATS);
  recipeFrameInto(feed, { x: 0, y: 0, z: 0 }, out);
  const c0 = stack[CLOUD_LAYER_MAX * 0 + 8 + 40 * 1];
  const c1 = stack[9 + 40 * 1];
  const w0 = Math.min(1, Math.max(0, c0));
  const w1 = Math.min(1, Math.max(0, c1 - c0));
  const w2 = Math.min(1, Math.max(0, 1 - c1));
  const ty = [stack[4 + 40], stack[5 + 40], stack[6 + 40]].map((v) => CLOUD_TYPES[v | 0]);
  const want = (w0 * RECIPE_TYPE_VALUE[ty[0]] + w1 * RECIPE_TYPE_VALUE[ty[1]] + w2 * RECIPE_TYPE_VALUE[ty[2]]) / (w0 + w1 + w2);
  ok(near(out[0 * RECIPE_LAYER_FLOATS + 8], 0.5, 1e-12) && near(out[0 * RECIPE_LAYER_FLOATS + 9], CLOUD_TYPE_TUNE.cumulus.density, 1e-6), "a cumulus layer's type is 0.5 and its density the type's own");
  ok(near(out[RECIPE_LAYER_FLOATS + 8], want, 1e-9) && out[RECIPE_LAYER_FLOATS + 8] > 0 && out[RECIPE_LAYER_FLOATS + 8] < 1, `a mixed layer's type is its types' values by their shares at the level now (${out[RECIPE_LAYER_FLOATS + 8].toFixed(3)})`);
}

// ------------------------------------------------------------------------------------------------ 6. the wrap of every offset
{
  const L = [newCloudLayer('cumulus'), newCloudLayer('cirrus')];
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  const count = packStack(L, newStackFrame(), stack);
  const drift = new Float64Array(CLOUD_LAYER_MAX * 4);
  const feed: RecipeFeed = { stack, count, drift, seconds: 0, aloft: new Float64Array(2) };
  const out = new Float64Array(RECIPE_FRAME_FLOATS);
  const T = RECIPE_TUNE;
  const saved = { ...T };
  // Tiles that divide nothing (so a read sharing another's offset would jump), the slides moved off one.
  T.shapeTile = 16667;
  T.detailTile = 2778;
  T.curlTile = 1667;
  T.weatherSquare = 50000;
  T.slide = 1.3;
  T.curlSlide = 0.4;
  T.rise = 3.5;
  const wrapGap = (a: number, b: number): number => {
    const d = Math.abs(a - b) % 1;
    return Math.min(d, 1 - d);
  };
  // A world point's read in each picture: its place from the camera over the tile plus the main thread's offset (the march's
  // `p.mul(1 / tile).add(offset)`), against the same point read directly: (world - slide drift) / tile.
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
    const up = W.y - T.rise * feed.seconds;
    const pairs: [number, number][] = [
      [px / T.shapeTile + out[0], (W.x - T.slide * dx) / T.shapeTile],
      [py / T.shapeTile + out[1], up / T.shapeTile],
      [pz / T.shapeTile + out[2], (W.z - T.slide * dz) / T.shapeTile],
      [px / T.curlTile + out[3], (W.x - (T.slide + T.curlSlide) * dx) / T.curlTile],
      [px / T.detailTile + out[4], (W.x - T.slide * dx) / T.detailTile],
      [py / T.detailTile + out[5], up / T.detailTile],
      [pz / T.detailTile + out[6], (W.z - T.slide * dz) / T.detailTile],
      [pz / T.curlTile + out[7], (W.z - (T.slide + T.curlSlide) * dz) / T.curlTile],
      [px / T.weatherSquare + out[CLOUD_LAYER_MAX * RECIPE_LAYER_FLOATS], W.x / T.weatherSquare],
      [pz / T.weatherSquare + out[CLOUD_LAYER_MAX * RECIPE_LAYER_FLOATS + 1], W.z / T.weatherSquare],
    ];
    for (const [a, b] of pairs) worst = Math.max(worst, wrapGap(a, b));
    for (let k = 0; k < RECIPE_FRAME_FLOATS; k++) {
      const isType = k < CLOUD_LAYER_MAX * RECIPE_LAYER_FLOATS && k % RECIPE_LAYER_FLOATS >= 8;
      if (!isType && !(out[k] >= 0 && out[k] < 1)) worst = Infinity;
    }
    cases++;
  };
  // The camera stepping 2 m at a time across six shape tiles (some 100 km), and far from the world's middle.
  for (let x = -3 * 16667; x <= 3 * 16667; x += 97) check({ x, y: 40.5 + (x % 911), z: 1000 - x * 0.37 });
  for (let x = 0; x < 6000; x += 2) check({ x: 1_234_567.5 + x, y: 2_000.25, z: -7_654_321.25 - x });
  // The drift and the rise running on (the shared seconds up to a year, the drift to 3e8 m).
  for (let s = 0; s < 400; s++) {
    feed.seconds = s * 79_123.5;
    drift[0] = s * 750_000.3;
    drift[1] = -s * 410_000.7;
    check({ x: 5_000.5 + s, y: 900.5, z: -3_000.25 });
  }
  ok(worst < 1e-6, `one world point's read in the shape, the detail, the curl and the weather map holds still in every picture as the camera steps across tiles and the drift and the rise run on (${cases} cameras, most ${worst.toExponential(1)} of a tile)`);
  // The weather channels' slides: the wind aloft's drift times each channel's slide and weatherSpeed over 10 m/s, wrapped at the square.
  feed.aloft[0] = 3.21e8;
  feed.aloft[1] = -1.07e8;
  T.weatherSpeed = 4;
  T.coverSlide = 2;
  T.typeSlide = 3;
  recipeFrameInto(feed, { x: 0, y: 0, z: 0 }, out);
  const g = CLOUD_LAYER_MAX * RECIPE_LAYER_FLOATS;
  const sl = [3.21e8 * 0.4 * 2, -1.07e8 * 0.4 * 2, 3.21e8 * 0.4 * 3, -1.07e8 * 0.4 * 3].map((v) => v / 50000);
  ok([0, 1, 2, 3].every((k) => wrapGap(out[g + 2 + k], sl[k]) < 1e-6 && out[g + 2 + k] >= 0 && out[g + 2 + k] < 1), 'his weather channels slide with the wind aloft at their own speeds (coverage and type apart), each wrapped at the square in doubles');
  Object.assign(T, saved);
  // Every picture the recipe's march reads is its own tile's reciprocal times the point's place plus its own offset, never another
  // read's frame times a fraction (the wrap rule).
  const march = src('sky/clouds/cloudMarch.ts');
  const reads = march.split('\n').filter((l) => /Q\.(shape|detail|curl|weather)\.sample\(/.test(l)).map((l) => l.trim());
  ok(reads.length === 4, `the recipe's march reads four pictures (${reads.length})`);
  ok(reads.some((l) => l.includes('Q.shape.sample(p.mul(Q.rt.x).add(ro.xyz))')) && reads.some((l) => l.includes('Q.curl.sample(p.xz.mul(Q.rt.z).add(vec2(ro.w, ro2.w)))')) && reads.some((l) => l.includes('Q.weather.sample(p.xz.mul(Q.re.z).add(Q.rwo.xy))')) && /const duv = p\.mul\(Q\.rt\.y\)\.add\(ro2\.xyz\)\.add\(vec3\(cq\.x, 0, cq\.y\)\.mul\(bend\)\);/.test(march) && reads.some((l) => l.includes('Q.detail.sample(duv)')), "each read is the place over its own tile plus its own offset: the shape (rt.x, ro.xyz), the detail (rt.y, ro2.xyz, the curl's move added after), the curl (rt.z, its own x and z), the weather (one over the square, its own offset)");
  ok(reads.every((l) => !/\.mul\((0\.\d+|\d+\.\d+)\)/.test(l)), 'no picture of the recipe is read at a fraction of another frame');
  // Inside the march's loops a read must be at a named level (WGSL refuses a plain read in a loop that differs per pixel).
  const body = march.slice(march.indexOf('function recipeDensityFn('), march.indexOf("// ---------------------------------------------------------------- the march's graph"));
  const named = body.match(/\.sample\([^;]*?\)\.level\(0\)/g) ?? [];
  const all = (body.match(/(?<!face)\.sample\(/g) ?? []).length;
  ok(body.length > 0 && all === 4 && named.length === 4, `every picture his density reads inside the march's loops is read at a named level (${named.length} of ${all})`);
}

// ------------------------------------------------------------------------------------------------ 7. the switch's off side
{
  ok(RECIPE_TUNE.on === 0 && RECIPE_TUNE.weather === 0 && RECIPE_TUNE.dilate === 0.3 && RECIPE_TUNE.coverage === 0.35 && RECIPE_TUNE.type === -1 && RECIPE_TUNE.wetness === 0 && RECIPE_TUNE.weatherSquare === 50000 && RECIPE_TUNE.coverSlide === 2 && RECIPE_TUNE.typeSlide === 2 && RECIPE_TUNE.wetSlide === 1 && RECIPE_TUNE.shapeTile === 16667 && RECIPE_TUNE.detailTile === 2778 && RECIPE_TUNE.curlTile === 1667 && RECIPE_TUNE.density === 1 && RECIPE_TUNE.slide === 1 && RECIPE_TUNE.rise === 3.5 && RECIPE_TUNE.curlSlide === 0, 'the recipe starts off in the game, its dials at his numbers');
  RECIPE_ASK.ask = false;
  const w = tuneRecipe({ on: 0.7, weather: 0.2, nope: 1 });
  ok(RECIPE_TUNE.on === 1 && RECIPE_TUNE.weather === 0 && RECIPE_ASK.ask && w.some((s) => s.includes('nope')), 'the switches are held to 0 or 1, switching on asks for the preparation, a dial that is none is refused in words');
  RECIPE_ASK.ask = false;
  tuneRecipe({ on: 0 });
  ok(!RECIPE_ASK.ask, 'switching off asks for nothing (ours draws at once)');
  tuneRecipe({ dilate: 0.5 });
  ok(RECIPE_ASK.ask, 'moving the dilation asks for the bake again');
  tuneRecipe({ dilate: 0.3 });
  RECIPE_ASK.ask = false;

  // The pass over a stand-in renderer, as the march's allocation suite stands it.
  const { AIR } = await import('../../../src/sky/air/airApi.ts');
  const { markSeeTarget } = await import('../../../src/sky/air/airSee.ts');
  const { markMotionTarget } = await import('../../../src/core/gpu/motion.ts');
  const M = await import('../../../src/sky/clouds/cloudMarch.ts');
  const G = await import('../../../src/sky/clouds/cloudRecipeGpu.ts');
  const { CLOUD_FEED, setCloudsOn } = await import('../../../src/sky/clouds/cloudTune.ts');
  type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
  const depth = new THREE.DepthTexture(64, 36, THREE.FloatType);
  const target = new THREE.RenderTarget(64, 36, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true, samples: 0, depthTexture: depth, count: 3 });
  target.texture.name = 'fx.scene';
  markMotionTarget(target);
  markSeeTarget(target);
  AIR.tables = { nodes: {}, ready: true } as Any;
  AIR.frame.on = true;
  M.CLOUD_FACE.face = { sample() {}, weights() {}, slot() {}, typeSlot() {}, frame: null, band() {} } as Any;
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
  const L = [newCloudLayer('cumulus')];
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
  await frames(40);
  const marchMesh = drawn.find((m) => m.material?.name === 'fx.gpu.clouds.march');
  const offMarch = drawn.filter((m) => m.material?.name === 'fx.gpu.clouds.march');
  ok(pass.drewLast && offMarch.length > 0 && offMarch.every((m) => m === marchMesh), 'off: the pass draws, every march drawn is ours (one program)');
  ok(G.recipeNoiseNow() === null && G.RECIPE_NOISE_STATS.made === 0 && M.RECIPE_STATS.compiles === 0 && G.RECIPE_NOISE_STATS.weatherDispatches === 0, 'off: nothing of the recipe is made, compiled, baked or dispatched (no texture, no compute, no program)');
  ok(pass.materials().length === 5, "off: the warm-up is handed ours alone (the march against both targets, the resolve, the motion, the composite)");
  const rep = (pass.report() as Any).recipe;
  ok(rep.on === false && rep.ready === false && rep.march === false && typeof rep.noise === 'string', "off: the report says the recipe is off and unmade");
  // On: asked with no curtain (none in node), prepared off the frame, ours drawn until it lands.
  tuneRecipe({ on: 1 });
  const said = M.recipeAsk();
  ok(/off the frame/.test(said), `on with no curtain: prepared off the frame (${said})`);
  const before = drawn.length;
  await frames(1);
  ok(drawn.slice(before).some((m) => m === marchMesh) || pass.recipeReady(), 'on, before it lands: ours is drawn (no frame waits on his program or his bake)');
  await frames(30);
  ok(pass.recipeReady() && G.recipeNoiseNow() !== null && G.recipeNoiseNow()!.baked && G.RECIPE_NOISE_STATS.bakes >= 1 && M.RECIPE_STATS.landed === 1, 'on: his march landed and his noise baked whole at the dilation now');
  const at = drawn.length;
  await frames(5);
  const onMarch = drawn.slice(at).filter((m) => m.material?.name === 'fx.gpu.clouds.march');
  ok(onMarch.length === 5 && onMarch.every((m) => m !== marchMesh), 'on: his march is drawn in ours\' place (another program under the same timer name)');
  ok(pass.materials().length === 7, "on: the warm-up is handed his march against both targets beside ours");
  // His weather on: its map rewritten before each march.
  const wd = G.RECIPE_NOISE_STATS.weatherDispatches;
  tuneRecipe({ weather: 1 });
  await frames(4);
  ok(G.RECIPE_NOISE_STATS.weatherDispatches === wd + 4, 'his weather on: its map is rewritten on the card once a frame before the march');
  tuneRecipe({ weather: 0 });
  // Off again: ours at once, nothing built.
  const c0 = compiles;
  const m0 = G.RECIPE_NOISE_STATS.made;
  tuneRecipe({ on: 0 });
  M.recipeAsk();
  const at2 = drawn.length;
  await frames(3);
  const offAgain = drawn.slice(at2).filter((m) => m.material?.name === 'fx.gpu.clouds.march');
  ok(offAgain.length === 3 && offAgain.every((m) => m === marchMesh) && compiles === c0 && G.RECIPE_NOISE_STATS.made === m0, 'off again: ours is drawn at the next frame with nothing built (its program warm)');
  // A moved dilation while off: baked again only at the next switch on.
  tuneRecipe({ dilate: 0.45 });
  ok(/next switch on/.test(M.recipeAsk()) && !G.recipeNoiseNow()!.baked, 'a dilation moved while off is baked again at the next switch on, not now');
  tuneRecipe({ dilate: 0.3, on: 0 });
  RECIPE_ASK.ask = false;
  // Ours' graph is built as before the recipe: the same calls in the same order wherever no recipe is handed.
  const march = src('sky/clouds/cloudMarch.ts');
  ok(march.includes("const dens = Q ? recipeDensityFn(R, Q, 'full') : densityFn(R, 'full');") && march.includes("const densL = Q ? recipeDensityFn(R, Q, 'light') : densityFn(R, 'light');") && march.includes('const Q = recipe ? recipeReadsOf(recipe, g) : null;'), "ours' two density forms are made as before where no recipe is handed, his reads made only for his program");
  const lightCalls = march.match(/tau\.addAssign\(vec4\(densL\(lp, heightOf\(lp\), max\(fpLit, T1\.z\.mul\([^\n]*?\)\), \.\.\.\(detL \? \[detL\] : NO_ARGS\)\)\)\.x\.mul\(/g) ?? [];
  ok(lightCalls.length === 3 && march.includes("const detL = Q ? float(select(T.greaterThan(Q.re.w), float(1), float(0))).toVar('swgCloudRDet') : null;"), 'the light march keeps its three calls of ours whole where no recipe is handed (his alone takes the transmittance rule)');
}

console.log(`\ncloudRecipe: ${checks} checks passed`);
process.exit(0);
