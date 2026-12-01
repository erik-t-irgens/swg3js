// The static wave (the GPU port's pass 3, 30 November: the owner's "the flicker/static needs to go"): the clouds' frame-to-frame
// flicker was the jitter re-randomised every frame, which the history averaged only about three quarters away. This holds, as
// the game's own code runs under node:
//   1. the jitter held past a distance (`jitterHoldFrom`): the rule and the march's two fractions a ray;
//   2. fine steps inside cloud and big strides over clear air (`cloudStepK`, `cloudStepMin`, `cloudStepEmpty`, `cloudStepTau`,
//      `clearMost`, `cloudApproachMost`): the rules over numbers (`cloudStepAt`, `cloudStepOf`, `clearStrideOf`) and the fine
//      walk as the file's text;
//   3. mips on both noise volumes read by the pixel's footprint (`noiseMip`, `lightMip`; `cloudNoise.ts`' levels): each level a
//      box filter of the one above (its rule over numbers, and the bake driven over a stand-in renderer), every read at a level;
//   4. held cloud read through a smooth 4 by 4 filter of cells in the composite (`heldSmooth`, `heldBlur`): the B-spline's
//      weights, its sixteen taps at the game's places against the spline over the cells' means, no texel left out, and the
//      composite's text;
//   5. the dials, their ranges, notes and the card's vectors, and the trace pixel's angle the frame writes.
// Node builds no WGSL: what only the card runs is pinned as the files' text; the bench's pictures and flicker are the proof.
//   node tools/swg/tests/staticWave.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { SHAPE_NUM, shapeOf } from '../../../src/sky/clouds/cloudShape.ts';
import { CLOUD_FEED, CLOUD_TUNE, CLOUD_TUNE_RANGE, clearStrideAt, clearStrideOf, cloudStepAt, cloudStepOf, setCloudsOn, stepAt, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_NOISE_LEVELS, CLOUD_NOISE_SIZES, CloudNoise, boxTexelOf, mipSizesOf } from '../../../src/sky/clouds/cloudNoise.ts';
import { CLOUD_RU, bsplineWeightsOf, bsplineWeightsWith, cellTapAt, farPixelOf, writeReuseDials } from '../../../src/sky/clouds/cloudResolve.ts';
import { CLOUD_FACE, CLOUD_U, EDGE_SEARCH_MOST, FAR_WARM, GpuCloudPass, writeDials } from '../../../src/sky/clouds/cloudMarch.ts';
import { marchDialGroups } from '../../../src/sky/clouds/cloudDials.ts';
import { CLOUD_LAYER_MAX, CLOUD_STACK_FLOATS, newCloudLayer, newStackFrame, packStack } from '../../../src/sky/clouds/cloudLayers.ts';
import { AIR } from '../../../src/sky/air/airApi.ts';
import { markSeeTarget } from '../../../src/sky/air/airSee.ts';
import { markMotionTarget } from '../../../src/core/gpu/motion.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const here = dirname(fileURLToPath(import.meta.url));
const src = (p: string): string => readFileSync(join(here, '../../../src', p), 'utf8').replace(/\r\n/g, '\n');

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, tol: number): boolean => Math.abs(a - b) <= tol;
const march = src('sky/clouds/cloudMarch.ts');

// ---------------------------------------------------------------- 1. the jitter held past a distance
{
  ok(CLOUD_TUNE.jitterHoldFrom === 250 && !('jitterHold' in CLOUD_TUNE) && CLOUD_TUNE_RANGE.jitterHoldFrom[0] === 0 && CLOUD_TUNE_RANGE.jitterHoldFrom[1] === 120_000, 'the jitter holds past 250 m (Nubis Cubed\'s), 0 holding it everywhere and 120,000 (past every reach) nowhere, and the all-or-nothing experiment\'s dial is gone');
  // The card: three fractions a ray read once (`ign`, `hsh`, `bln`), each walked by the frame's golden phase (TR.z) and held
  // without it; `jitAt` takes the walked ones nearer than T12.x and the held ones past it.
  ok(/const jitB = select\(jitOn, fract\(bln\.add\(TR\.z\)\), float\(0\.5\)\)/.test(march) && /const jitHeld = mix\(select\(jitOn, ign, float\(0\.5\)\), select\(jitOn, bln, float\(0\.5\)\), T8\.z\)/.test(march) && /const jitHeldH = mix\(select\(jitOn, hsh, float\(0\.5\)\), select\(jitOn, bln, float\(0\.5\)\), T8\.z\)/.test(march), 'each ray keeps two fractions of each jitter: walked by the golden phase and held without it, blended by `blueNoise` alike');
  // (The shape proof: today's program holds past T12.x, the profile's past its own `holdFrom`, PL5.x.)
  ok(/const holdAt = PL5 \? PL5\.x : T12\.x;\s*const jitAt = \(tt: Any\): Any => select\(tt\.lessThan\(holdAt\), mix\(select\(tt\.greaterThan\(T4\.w\), jitH, jit\), jitB, T8\.z\), select\(tt\.greaterThan\(T4\.w\), jitHeldH, jitHeld\)\);/.test(march), 'a step takes the walked fraction nearer than `jitterHoldFrom` (T12.x) and the held one past it, chosen by its own distance');
  ok(/u\.tr\.z = \(this\.frameNo \* 0\.6180339887\) % 1;/.test(march) && !/jitterHold\b/.test(march), 'the phase walks every frame (the near samples take it), with no switch holding it');
}

// ---------------------------------------------------------------- 2. fine steps in cloud, big strides over clear air
{
  const T = CLOUD_TUNE;
  ok(T.cloudStepK === 0.25 && T.cloudStepMin === 20 && T.cloudStepEmpty === 3 && T.cloudStepTau === 0.5 && T.cloudStepDepth === 2 && T.cloudNear === 1 && T.cloudApproach === 2 && T.cloudApproachMost === 24 && T.cloudApproachEase === 1 && T.cloudStepFlight === 0 && T.clearMost === 150 && T.clearMostFlight === 150, 'the starts: 0.25 times the root of the distance, at least 20 m, three empty samples back to the long steps, a thin step lengthened to half an optical depth, two optical depths walked, near within one band\'s width, approach steps of two fine steps eased to the distance step across the near band, 24 steps a ray added by the walk and the approach, off in flight, strides over clear air to 150 m on foot and in flight (chosen by the owner for flight once it was measured)');
  ok(near(cloudStepAt(10_000), 25, 1e-9) && near(cloudStepAt(40_000), 50, 1e-9) && cloudStepAt(2000) === 20 && cloudStepAt(50) === stepAt(50), 'in cloud the step is 25 m at 10 km and 50 m at 40 km, 20 m within 6.4 km, never past the lens\'s steps near it');
  let never = true;
  for (let t = 0; t <= 60_000; t += 137) {
    const f = cloudStepAt(t);
    const d = stepAt(t);
    if (f > d + 1e-9 || f < Math.min(d, T.cloudStepMin) - 1e-9) never = false;
  }
  ok(never, 'never longer than the distance step, never shorter than its least (or the distance step where that is shorter, at the lens)');
  ok(cloudStepOf(SHAPE_NUM, 2500, 62.5, 0.3, 8) === 0.3 * 50 && cloudStepOf(SHAPE_NUM, 100, 30, 0.3, 8) === 8 && cloudStepOf(SHAPE_NUM, 90_000, 120, 1, 8) === 120, 'the one rule over numbers: the root share, its least, the distance step its most');
  const keep = T.cloudStepK;
  tuneMarch({ cloudStepK: 0 });
  const off = cloudStepAt(12_000) === stepAt(12_000);
  tuneMarch({ cloudStepK: keep });
  ok(off, 'at 0 the step in cloud is the distance step (the march before this wave)');
  ok(clearStrideAt(2000, 8) === 150 && clearStrideAt(2000, 1) === stepAt(2000) && clearStrideAt(10_000, 8) === stepAt(10_000) && clearStrideAt(50_000, 8) === stepAt(50_000), 'on foot the stride over clear air grows to `clearMost` (150 m), never shrinking a step: past some 6 km the distance step itself');
  ok(clearStrideOf(SHAPE_NUM, 250, 8, 2000) === 2000 && clearStrideOf(SHAPE_NUM, 900, 8, 2000) === 2000 && clearStrideOf(SHAPE_NUM, 900, 1, 60) === 900 && clearStrideOf(SHAPE_NUM, 30, 3, 60) === 60, 'the one rule over numbers: the grown step, held to the most, never under the distance step itself');
  ok(/const ds0 = float\(clearStrideOf\(SHAPE_NODE, base, grow, T12\.y\)\)/.test(march) && !/min\(base\.mul\(grow\), T1\.x\)/.test(march), 'the card runs that rule, held at `clearMost` (T12.y), not `farStep`');
  // The fine walk, as the card runs it.
  ok(/const clBase = float\(cloudStepOf\(SHAPE_NODE, t, base, T12\.z\.mul\(glowK\), T12\.w\.mul\(glowK\)\)\)/.test(march), "the card's fine step is the same rule over nodes, shortened in the sun's glow as every step is");
  ok(/const clEnter = T12\.z\.greaterThan\(0\)\.and\(clOn\.lessThan\(0\.5\)\)\.and\(sfOn\.lessThan\(0\.5\)\)\.and\(sfWas\.greaterThan\(0\.5\)\)\.and\(sig\.greaterThan\(1e-7\)\)\.and\(clReach\)\.and\(clBase\.lessThan\(ds0\)\)\.and\(clSpentN\.lessThan\(T16\.x\)\);\n\s*If\(clEnter, \(\) => \{/.test(march) && /\}\)\.ElseIf\(surf, \(\) => \{/.test(march), 'a long step that meets cloud just after an empty one enters the fine walk (within its reach this frame and under the ray\'s bound), before the colour wave\'s walk and W2b\'s straddle are asked');
  ok(/const halvings = int\(min\(max\(T7\.z, ceil\(log2\(max\(cb\.sub\(ca\)\.div\(clBase\), 1\)\)\)\), EDGE_SEARCH_MOST\)\.add\(0\.5\)\);/.test(march) && EDGE_SEARCH_MOST === 6, 'its edge is searched at least `edgeSearch` times and as often as brackets it within a fine step, never past six');
  ok(/clFrom\.assign\(cb\);\n\s*clOn\.assign\(1\);[\s\S]{0,200}?sfWas\.assign\(0\);[\s\S]{0,120}?sfSpent\.addAssign\(1\);[\s\S]{0,200}?t\.assign\(ca\.sub\(ds\)\);/.test(march), 'the walk starts at the last empty point found, the step not taken given back to the ray');
  ok(/If\(tm\.greaterThanEqual\(clFrom\), \(\) => \{\n\s*clEmpty\.addAssign\(1\);\n\s*\}\);\n\s*\/\/[^\n]*\n\s*If\(clEmpty\.greaterThanEqual\(T13\.x\)\.or\(clSpentN\.greaterThanEqual\(T16\.x\)\), \(\) => \{\n\s*clOn\.assign\(0\);\n\s*sfWas\.assign\(1\);/.test(march), '`cloudStepEmpty` empty samples in a row past the edge end it, armed for the next cloud\'s entry, and so does any empty sample once the ray has taken `cloudApproachMost`');
  // The bound (the checker's cost, 1 December): every step the walk and the approach add to the ray's own counts on the ray,
  // and once `cloudApproachMost` (T16.x) are spent neither starts again and a walk under way ends at its next sample.
  const added = march.match(/sfSpent\.addAssign\(1\);\n\s*clSpentN\.addAssign\(1\);|clSpentN\.addAssign\(1\);/g) ?? [];
  ok(/const clSpentN = float\(0\)\.toVar\('swgCloudClSpentN'\);/.test(march) && added.length === 4 && /empty\.assign\(0\);\n\s*sfSpent\.addAssign\(1\);\n\s*clSpentN\.addAssign\(1\);/.test(march) && /clSig\.assign\(sig\);\n\s*sfSpent\.addAssign\(1\);\n\s*clSpentN\.addAssign\(1\);/.test(march) && /clMiss\.addAssign\(1\);\n\s*clSpentN\.addAssign\(1\);/.test(march) && /const back = max\(lastEmpty, t\.sub\(ds\)\);\n\s*clSpentN\.addAssign\(1\);/.test(march), 'the entry, each sample in the walk (in cloud or not) and each approach started count toward the ray\'s bound: every step the wave adds to the ray');
  ok(/\.and\(clBase\.lessThan\(ds0\)\)\.and\(clSpentN\.lessThan\(T16\.x\)\);/.test(march) && /\.and\(t\.greaterThanEqual\(T15\.w\)\)\.and\(clSpentN\.lessThan\(T16\.x\)\), \(\) => \{/.test(march), 'past the bound no walk is entered and no approach starts on that ray (its clouds are met at the distance step, as before the wave)');
  ok(/If\(clOn\.greaterThan\(0\.5\), \(\) => \{\n\s*clEmpty\.assign\(0\);\n\s*clMiss\.assign\(0\);\n\s*clSig\.assign\(sig\);\n\s*sfSpent\.addAssign\(1\);/.test(march), 'a sample in cloud keeps it going, its step added to the ray\'s own (the fine steps never shorten its reach)');
  ok(/clIn\.addAssign\(sig\.mul\(ds\)\);\n\s*If\(clIn\.greaterThanEqual\(T14\.z\)\.or\(clSpentN\.greaterThanEqual\(T16\.x\)\), \(\) => \{\n\s*clOn\.assign\(0\);/.test(march), 'until it has crossed `cloudStepDepth` (T14.z) of optical depth from the edge (or the ray has spent its bound), then the distance step');
  ok(/const ds = max\(min\(select\(clOn\.greaterThan\(0\.5\), clDs, select\(sfOn\.greaterThan\(0\.5\), sfDs, ds0\)\), bandEnd\.sub\(t\)\), 0\.5\)/.test(march) && /clOn\.assign\(0\);\n\s*\}\);/.test(march), 'within it each step is the fine step; a gap between bands ends it');
  ok(/grow\.assign\(select\(inFine\.or\(clOn\.greaterThan\(0\.5\)\), float\(1\), min\(grow\.mul/.test(march), 'the stride does not grow within the fine walk');
  // `cloudStepTau`: a thin cloud's fine step lengthens toward the distance step by the optical depth it holds.
  ok(/const clDs0 = select\(clThin, min\(clBase\.mul\(max\(T13\.y\.div\(max\(clSig\.mul\(clBase\), 1e-6\)\), 1\)\), base\), clBase\);/.test(march) && /const clDs = select\(clMiss\.greaterThan\(0\.5\), clAppE, clDs0\)/.test(march) && /const clApp = min\(clBase\.mul\(T15\.y\), base\)/.test(march), 'with `cloudStepTau` on, a thin sample\'s next fine step is lengthened to hold that optical depth; past an empty sample the walk takes approach steps (`cloudApproach` fine steps); neither past the distance step');
  // `cloudApproachEase`: the approach step lengthens by the square of how far across the near band the last empty sample stood.
  ok(/const clEase = clamp\(clMarg\.negate\(\)\.div\(max\(T15\.x, 1e-3\)\), 0, 1\)/.test(march) && /const clAppE = mix\(clApp, max\(base, clApp\), clEase\.mul\(clEase\)\.mul\(T16\.y\)\);/.test(march) && (march.match(/clMarg\.assign\(min\(d\.y, 0\)\);/g) ?? []).length === 2 && (march.match(/clMarg\.assign\(0\);/g) ?? []).length === 2, 'the approach step eases to the distance step across the near band by the square of the last empty sample\'s share of it (its margin, set at every empty sample of the walk and the approach, nought in cloud)');
  // The approach: an empty sample near a cloud's cut (the shape's margin, answered in y) steps back and walks that stretch again.
  ok(CLOUD_TUNE.cloudNearFrom === 0 && /const near = T15\.x\.greaterThan\(0\)\.and\(d\.y\.greaterThan\(T15\.x\.negate\(\)\)\)/.test(march) && /\}\)\.ElseIf\(near\.and\(T12\.z\.greaterThan\(0\)\)\.and\(sfOn\.lessThan\(0\.5\)\)\.and\(clReach\)\.and\(clApp\.lessThan\(ds0\)\)\.and\(t\.greaterThanEqual\(T15\.w\)\)\.and\(clSpentN\.lessThan\(T16\.x\)\), \(\) => \{/.test(march) && /const back = max\(lastEmpty, t\.sub\(ds\)\);[\s\S]{0,300}?clFrom\.assign\(tm\);[\s\S]{0,200}?t\.assign\(back\.sub\(ds\)\);/.test(march), 'an empty long step near a cloud\'s cut (within `cloudNear` band widths) steps back to the last empty sample and walks the stretch again in approach steps, empties counting only past it, while the ray is under its bound');
  ok(/If\(near, \(\) => \{\n\s*clEmpty\.assign\(0\);\n\s*\}\)\.ElseIf\(tm\.greaterThanEqual\(clFrom\), \(\) => \{/.test(march), 'within the walk an empty sample near a cut never counts toward its end');
  ok(/const clReach = t\.lessThan\(T15\.z\)/.test(march) && /u\.t15\.z = flying \? CLOUD_TUNE\.cloudStepFlight : CLOUD_FINE_ALL;/.test(march), 'the walk runs at every distance on foot and within `cloudStepFlight` in flight mode (0 to start: off)');
  ok(/u\.t12\.y = flying \? CLOUD_TUNE\.clearMostFlight : CLOUD_TUNE\.clearMost;/.test(march), 'the frame writes the stride over clear air for where the lens is: `clearMostFlight` in flight mode, `clearMost` on foot');
}

// ---------------------------------------------------------------- 2b. the shape's margin (what the approach reads)
{
  const P = { rise: 0.1, fallFrom: 0.8, fallTo: 1, anvil: 0, billow: 1, erosion: 0.3, taper: 0.2, density: 1, reach: 0.6 };
  const look = { sigma: 0.04, erosion: 0.4, edgeHard: 0.3, edgeSoft: 0.8, wispyBand: 0.2, carve: 0.5, taperFrom: 0.6, anvilFrom: 0.7, anvilTo: 1, anvilPower: 0.5, bite: 0.35, softBite: 0.5, towerBillow: 0.3, topHard: 0.5, baseSoft: 1.5, streets: 0, lobes: 0, lobeFrom: 0.2 };
  const at = (cover: number, low: number, ex?: { margin: number | null }): number => shapeOf(SHAPE_NUM, { h: 0.3, cover, top: 1, edge: 0.5, layerDensity: 1, low0: low, low1: low, low2: low, low3: low, det0: 0.5, det1: 0.5, det2: 0.5 }, P, look, ex);
  let same = true;
  let signs = true;
  for (const cover of [0.2, 0.5, 0.8]) {
    for (let low = 0.05; low < 1; low += 0.05) {
      const ex = { margin: null as number | null };
      const d = at(cover, low, ex);
      if (d !== at(cover, low)) same = false;
      if (ex.margin === null || (d > 0 && !(ex.margin > 0)) || (ex.margin < 0 && d !== 0)) signs = false;
    }
  }
  ok(same, 'asking the shape for its margin changes no density it answers (the sampling\'s, never the shaping\'s)');
  ok(signs, 'the margin is over nought wherever there is cloud and under it only where there is none (in widths of the cut\'s band)');
  ok(/if \(extra\) extra\.margin = o\.div\(o\.sub\(base, o\.sub\(one, covC\)\), width\);/.test(src('sky/clouds/cloudShape.ts')) && /if \(detail && ex\.margin !== null\) marg\.assign\(max\(marg, ex\.margin\)\);/.test(march), "the card takes the same margin, the most over the layers, the full form's alone");
}

// ---------------------------------------------------------------- 3. mips on both noise volumes
{
  ok(CLOUD_NOISE_LEVELS.shape === 8 && CLOUD_NOISE_LEVELS.detail === 6 && 2 ** (CLOUD_NOISE_LEVELS.shape - 1) === CLOUD_NOISE_SIZES.shape && 2 ** (CLOUD_NOISE_LEVELS.detail - 1) === CLOUD_NOISE_SIZES.detail, 'the shape volume carries 8 levels (128 down to 1), the detail 6 (32 down to 1)');
  ok(JSON.stringify(mipSizesOf(128, 8)) === '[64,32,16,8,4,2,1]' && JSON.stringify(mipSizesOf(32, 6)) === '[16,8,4,2,1]', 'each level after the first halves the side');
  // A tiling volume (8 a side) and its level below by the game's own box rule: each texel the mean of its aligned block; the
  // level tiles too (its wrap is a whole block of the level above), and the mean of the whole is kept.
  const N = 8;
  const vol = (x: number, y: number, z: number, c: number): number => {
    const w = (v: number): number => ((v % N) + N) % N;
    return Math.sin(w(x) * 0.7 + c) * 0.5 + 0.5 + 0.1 * Math.cos(w(y) * 1.3) * Math.sin(w(z) * 2.1);
  };
  let meanA = 0;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) meanA += vol(x, y, z, 1);
  meanA /= N ** 3;
  let meanB = 0;
  const M = N / 2;
  for (let z = 0; z < M; z++) for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) meanB += boxTexelOf(vol, x, y, z, 1);
  meanB /= M ** 3;
  ok(near(meanA, meanB, 1e-12), `a level keeps the mean of the one above (${meanA.toFixed(6)} against ${meanB.toFixed(6)})`);
  ok(near(boxTexelOf(vol, 1, 2, 3, 0), (vol(2, 4, 6, 0) + vol(3, 4, 6, 0) + vol(2, 5, 6, 0) + vol(3, 5, 6, 0) + vol(2, 4, 7, 0) + vol(3, 4, 7, 0) + vol(2, 5, 7, 0) + vol(3, 5, 7, 0)) / 8, 1e-12), 'each texel is the mean of its 2 by 2 by 2 block, aligned');
  const noiseSrc = src('sky/clouds/cloudNoise.ts');
  ok(/for \(let k = 0; k < 8; k\+\+\) sum = sum\.add\(vec4\(read\.load\(at\.add\(ivec3\(k & 1, \(k >> 1\) & 1, k >> 2\)\)\)\.level\(0\)\)\);/.test(noiseSrc) && /storageTexture3D\(out, ivec3\(ix, iy, iz\), sum\.mul\(0\.125\)\)/.test(noiseSrc), "the card's compute is the same box (its eight texels at the block's corner offsets, their mean)");
  // The bake over a stand-in renderer: every compute dispatched (the shape's slabs, the detail and curl, then each level), each
  // level copied whole into its level of the mipped volume, in order, and nothing more once baked.
  const calls: string[] = [];
  const r: Any = {
    compileComputeAsync: () => Promise.resolve(),
    compute(n: Any) {
      calls.push(`compute ${n?.count ?? '?'}`);
    },
    copyTextureToTexture(a: Any, b: Any, box: THREE.Box3, at: THREE.Vector3, sl: number, dl: number) {
      calls.push(`copy ${a.name} -> ${b.name} level ${dl} (${box.max.x - box.min.x} cubed from ${sl}, at ${at.x},${at.y},${at.z})`);
    },
  };
  const noise = new CloudNoise(r);
  ok(noise.shape.generateMipmaps === true && noise.shape.mipmapsAutoUpdate === false && noise.shape.minFilter === THREE.LinearMipmapLinearFilter && noise.detail.generateMipmaps === true && noise.detail.minFilter === THREE.LinearMipmapLinearFilter && noise.curl.generateMipmaps === false, 'both volumes are made with their mip chains (sized by three, filled by the bake, never by three) and read trilinearly; the curl has none');
  await noise.compile();
  let guard = 0;
  while (!noise.bakeStep() && guard++ < 100) { /* a slab a frame, then the rest, then the mips */ }
  const copies = calls.filter((c) => c.startsWith('copy'));
  const shapeCopies = copies.filter((c) => c.includes('-> clouds-shape-noise '));
  const detailCopies = copies.filter((c) => c.includes('-> clouds-detail-noise '));
  ok(noise.baked && noise.mipsDone && shapeCopies.length === 7 && detailCopies.length === 5, `baked in play, the mips last: ${shapeCopies.length} shape levels and ${detailCopies.length} detail levels copied into their volumes`);
  ok(shapeCopies.every((c, i) => c.includes(`level${i + 1} -> clouds-shape-noise level ${i + 1} (${128 >> (i + 1)} cubed from 0, at 0,0,0)`)) && detailCopies.every((c, i) => c.includes(`level${i + 1} -> clouds-detail-noise level ${i + 1} (${32 >> (i + 1)} cubed from 0, at 0,0,0)`)), 'each level from its own volume whole, into its own level, coarser after finer');
  const idx = calls.findIndex((c) => c.startsWith('copy'));
  ok(idx > 0 && calls[idx - 1].startsWith('compute') && calls.slice(idx).every((c, i) => (i % 2 === 0 ? c.startsWith('copy') : c.startsWith('compute'))), 'each level\'s compute is dispatched just before its copy (the queue keeps the order)');
  const n0 = calls.length;
  noise.bakeStep();
  ok(calls.length === n0, 'once baked, a frame dispatches nothing');
  // The density's reads at a level: the shape's and the lobes' by the layer's tile over 128, the detail's (and the finer one's,
  // two levels up) by its tile over 32, each from the footprint `fp` with its bias, held to the volume's levels; the curl at 0.
  ok(/const lfp = log2\(max\(fp, 1e-3\)\)\.add\(mipB\)/.test(march) && /const mipB = form === 'full' \|\| form === 'probe' \? R\.t13\.z : R\.t13\.w;/.test(march), "each form reads at its footprint's level, the lit samples and the cheap pass by `noiseMip`, the light march by `lightMip`");
  ok(/const lodS = lfp\.sub\(log2\(sTile\.mul\(1 \/ CLOUD_NOISE_SIZES\.shape\)\)\)/.test(march) && /R\.shape\.sample\(suv\)\.level\(clamp\(lodS, 0, CLOUD_NOISE_LEVELS\.shape - 1\)\)/.test(march) && /R\.shape\.sample\(lv\)\.level\(clamp\(lodS\.add\(log2\(kf\)\), 0, CLOUD_NOISE_LEVELS\.shape - 1\)\)/.test(march), 'the shape at the level whose texel is the footprint, the lobes (read `kf` times finer) that many levels above');
  ok(/const lodD = lfp\.sub\(log2\(dTile\.mul\(1 \/ CLOUD_NOISE_SIZES\.detail\)\)\)/.test(march) && /R\.detail\.sample\(duv\)\.level\(clamp\(lodD, 0, CLOUD_NOISE_LEVELS\.detail - 1\)\)/.test(march) && /R\.detail\.sample\(duv\.mul\(4\)\)\.level\(clamp\(lodD\.add\(2\), 0, CLOUD_NOISE_LEVELS\.detail - 1\)\)/.test(march), 'the detail likewise, its finer read two levels above');
  // (The shape proof: three, the profile model's program bending its composite by the curl as today's detail is bent.)
  ok((march.match(/R\.curl\.sample\([^;]*?\)\.level\(0\)/g) ?? []).length === 3, 'the curl stays at level 0');
  // (The shape proof: in the profile's program the lit sample's width is never under the step's over 2^`stepMip`, PL5.y.)
  ok(/dens\(p, y, mix\(yMid, y, T10\.y\), rw, PL5 \? max\(tm\.mul\(T14\.x\), fStep\.mul\(PL5\.y\)\) : tm\.mul\(T14\.x\)\)/.test(march) && /densP\(p, y, tm\.mul\(T14\.x\)\)/.test(march) && (march.match(/max\(fpLit, T1\.z\.mul\(/g) ?? []).length === 3, 'the lit sample and the cheap pass at the trace pixel\'s width there, every light step at its own length (never under that width)');
}

// ---------------------------------------------------------------- 4. held cloud read through a smooth filter
{
  const w = new Float64Array(4);
  let fine = true;
  for (let f = 0; f <= 1.0001; f += 0.05) {
    bsplineWeightsOf(f, w);
    const s = w[0] + w[1] + w[2] + w[3];
    const B = (x: number): number => {
      const a = Math.abs(x);
      return a < 1 ? 2 / 3 - a * a + (a * a * a) / 2 : a < 2 ? ((2 - a) ** 3) / 6 : 0;
    };
    if (!near(s, 1, 1e-12) || w.some((v) => v < -1e-12) || !near(w[0], B(f + 1), 1e-12) || !near(w[1], B(f), 1e-12) || !near(w[2], B(1 - f), 1e-12) || !near(w[3], B(2 - f), 1e-12)) fine = false;
  }
  ok(fine, 'the weights are the cubic B-spline\'s over the four cells round the point: each positive (no ringing), summing to one');
  // The sixteen taps against the spline over the cells' means: a picture read with hardware bilinear between texel middles (a
  // stand-in for the card's filter, clamped at its edges) at the game's own tap places (`cellTapAt`) with its own weights
  // (`bsplineWeightsWith`) is the spline's sum over the 4 by 4 cells round the point, each cell the mean of its texels: at a
  // cell of 2 each tap stands on the corner its four texels share, and at 1 on the texel's middle.
  const S = 12;
  const pic = (x: number, y: number): number => Math.sin(x * 1.7) * Math.cos(y * 0.9) + ((x * 7 + y * 3) % 5) * 0.1;
  const clampI = (v: number): number => (v < 0 ? 0 : v >= S ? S - 1 : v);
  const bilinearOf = (p: (x: number, y: number) => number) => (u: number, v: number): number => {
    const x = u * S - 0.5;
    const y = v * S - 0.5;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const at = (i: number, j: number): number => p(clampI(i), clampI(j));
    return at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
  };
  const tapsAt = (p: (x: number, y: number) => number, u: number, v: number, cell: number): number => {
    const read = bilinearOf(p);
    const tx = (u * S) / cell - 0.5;
    const ty = (v * S) / cell - 0.5;
    const ix = Math.floor(tx);
    const iy = Math.floor(ty);
    const wx = bsplineWeightsWith(SHAPE_NUM, tx - ix);
    const wy = bsplineWeightsWith(SHAPE_NUM, ty - iy);
    let sum = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) sum += wx[i] * wy[j] * read(cellTapAt(SHAPE_NUM, ix, i, cell, S), cellTapAt(SHAPE_NUM, iy, j, cell, S));
    return sum;
  };
  let worst = 0;
  const wx = new Float64Array(4);
  const wy = new Float64Array(4);
  for (const cell of [1, 2]) {
    for (const [u, v] of [[0.43, 0.51], [0.5, 0.5], [0.371, 0.629], [0.555, 0.444]]) {
      const tx = (u * S) / cell - 0.5;
      const ty = (v * S) / cell - 0.5;
      const ix = Math.floor(tx);
      const iy = Math.floor(ty);
      bsplineWeightsOf(tx - ix, wx);
      bsplineWeightsOf(ty - iy, wy);
      const mean = (cx: number, cy: number): number => {
        let m = 0;
        for (let b = 0; b < cell; b++) for (let a = 0; a < cell; a++) m += pic(clampI(cx * cell + a), clampI(cy * cell + b));
        return m / (cell * cell);
      };
      let full = 0;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) full += wx[i] * wy[j] * mean(ix - 1 + i, iy - 1 + j);
      worst = Math.max(worst, Math.abs(tapsAt(pic, u, v, cell) - full));
    }
  }
  ok(worst < 1e-9, `sixteen filtered taps at the cells' middles are the spline over the cells' means, at cells of 1 and 2 texels (worst ${worst.toExponential(2)})`);
  // No gaps (the checker's lattice): every texel of the 8 by 8 under the four cells round a point counts, by a unit picture at
  // each texel in turn, and the shares sum to one. The wave's first form (four taps folded on the cell grid, read between
  // texels) left texels at nought between its pieces.
  let gaps = 0;
  let shares = 0;
  const [pu, pv] = [0.4512, 0.5371];
  const cx0 = Math.floor((pu * S) / 2 - 0.5) - 1;
  const cy0 = Math.floor((pv * S) / 2 - 0.5) - 1;
  for (let y = cy0 * 2; y < cy0 * 2 + 8; y++) {
    for (let x = cx0 * 2; x < cx0 * 2 + 8; x++) {
      const w = tapsAt((a, b) => (a === x && b === y ? 1 : 0), pu, pv, 2);
      if (!(w > 0)) gaps++;
      shares += w;
    }
  }
  ok(gaps === 0 && near(shares, 1, 1e-9), `at cells of 2, all 64 texels under the filter take a share (${gaps} at nought) and the shares sum to one (${shares.toFixed(12)})`);
  const res = src('sky/clouds/cloudResolve.ts');
  ok(/const wx = bsplineWeightsWith\(o, tc\.x\.sub\(i0\.x\)\)/.test(res) && /const ux = \[0, 1, 2, 3\]\.map\(\(k\) => float\(cellTapAt\(o, i0\.x, k, cell, size\.x\)\)\.toVar\(\)\);/.test(res) && /const uy = \[0, 1, 2, 3\]\.map\(\(k\) => float\(cellTapAt\(o, i0\.y, k, cell, size\.y\)\)\.toVar\(\)\);/.test(res) && /const at = vec2\(ux\[i\], uy\[j\]\);\n\s*const k = abs\(vec4\(dist\.sample\(at\)\.level\(0\)\)\.y\.sub\(distK\)\)\.div\(tol\);\n\s*const w = wx\[i\]\.mul\(wy\[j\]\)\.div\(float\(1\)\.add\(k\.mul\(k\)\.mul\(16\)\)\)\.toVar\(\);\n\s*acc = acc\.add\(vec4\(tex\.sample\(at\)\.level\(0\)\)\.mul\(w\)\);/.test(res) && /return acc\.div\(max\(wsum, 1e-6\)\);/.test(res) && !/bsplineTapsOf/.test(res), "the card's sixteen taps stand at those places with those weights, each also weighed by how near its rays' end is to the pixel's distance as the four nearest are (so the filter never takes another surface's cloud across a ridge), the folded four gone");
  ok(CLOUD_TUNE.heldSmooth === 1 && /const sw = T14\.y\.mul\(select\(taps\.all\.greaterThan\(0\.5\)\.and\(meanD\.greaterThan\(T12\.x\)\), float\(1\), float\(0\)\)\)/.test(march) && /tr\.assign\(mix\(tr, bsplineCellsOf\(SHAPE_NODE, tl, td, CT\.xy, T14\.w, st, dist, T2\.y\), sw\)\);/.test(march), 'the composite reads held cloud (past `jitterHoldFrom`) through it by `heldSmooth` (1 to start), only where all four nearest texels end at this pixel\'s surface');
  ok(/all\.assign\(select\(gap\.lessThan\(tol\), all, float\(0\)\)\);/.test(res), 'a texel whose ray ended at another surface (a roof, a ridge, a hull) turns it off for that pixel');
  ok(CLOUD_TUNE.heldBlur === 2 && CLOUD_TUNE_RANGE.heldBlur[0] === 1 && CLOUD_TUNE_RANGE.heldBlur[1] === 2 && /u\.t14\.w = T\.heldBlur >= 1 \? \(T\.heldBlur <= 2 \? T\.heldBlur : 2\) : 1;/.test(march), 'over cells of `heldBlur` (2) trace texels, 1 to 2 (past 2 a tap at a cell\'s middle no longer stands for the cell)');
}

// ---------------------------------------------------------------- 6. the resolve's keeps and the far fill-in
{
  const res = src('sky/clouds/cloudResolve.ts');
  ok(CLOUD_TUNE.heldStale === 1 && /const staleHeld = quarter\.and\(fresh\.not\(\)\)\.and\(held\)\.and\(CB\.x\.greaterThanEqual\(R\.rd4\.z\)\);/.test(res) && /const heldK = R\.rd4\.w\.mul\(float\(1\)\.sub\(clamp\(motionPx\.div\(max\(R\.rd5\.w, 1e-3\)\), 0, 1\)\)\)/.test(res) && /select\(staleHeld, aNew0\.mul\(float\(1\)\.sub\(heldK\)\), aNew0\)/.test(res) && CLOUD_TUNE.heldStill === 0.05, 'a held pixel not marched this frame keeps its history whole by `heldStale` (no neighbours\' rays mixed in: no four-frame ripple), at rest only: eased out as its history moves to `heldStill` (0.05) trace pixels a frame');
  ok(/const light = mix\(C, select\(whole, Hn, select\(staleHeld, mix\(Hc, Hn, heldK\), Hc\)\), wNew\);/.test(res), 'and unclamped by as much as it is kept whole (the box of a few new rays is another set each frame); in motion held to the box as any other');
  // The far fill-in's rule over numbers: in a two by two of tiles one tile a frame, and within it each of its four pixels in
  // turn, so every trace pixel of a far block is marched exactly once in sixteen frames.
  let once = true;
  for (let qy = 0; qy < 4; qy++) {
    for (let qx = 0; qx < 4; qx++) {
      const seen = new Map<number, number>();
      for (let f = 0; f < 16; f++) {
        const p = farPixelOf(f, qx, qy);
        if (p >= 0) seen.set(p, (seen.get(p) ?? 0) + 1);
      }
      if (seen.size !== 4 || [...seen.values()].some((v) => v !== 1)) once = false;
    }
  }
  let oneTile = true;
  for (let f = 0; f < 16; f++) {
    let n = 0;
    for (let qy = 0; qy < 2; qy++) for (let qx = 0; qx < 2; qx++) if (farPixelOf(f, qx, qy) >= 0) n++;
    if (n !== 1) oneTile = false;
  }
  ok(once && oneTile, 'far, each tile is marched one frame in four (one tile of its two by two a frame) and each of its pixels once in sixteen frames');
  ok(CLOUD_TUNE.farFill === 0, 'the far fill-in starts off (built and measured: it pays for the approach, but its far heaps settle in steps the bench reads as flicker)');
  writeReuseDials(CLOUD_RU);
  const offNow = CLOUD_RU.ff.x;
  tuneMarch({ farFill: 2000 });
  writeReuseDials(CLOUD_RU);
  const onNow = CLOUD_RU.ff.x;
  tuneMarch({ farFill: 0 });
  writeReuseDials(CLOUD_RU);
  ok(offNow === 0 && near(onNow, 2, 1e-12) && near(CLOUD_RU.rd4.z, CLOUD_TUNE.jitterHoldFrom / 1000, 1e-12) && CLOUD_RU.rd4.w === CLOUD_TUNE.heldStale && CLOUD_RU.rd5.w === CLOUD_TUNE.heldStill, "the resolve's vectors carry the far fill-in's distance (nought off), the hold's and the held keep, in kilometres, and the keep's motion");
  ok(FAR_WARM === 48 && /if \(this\.sinceReset < FAR_WARM\) R\.ff\.x = 0;/.test(march), 'after a reset the far fill-in waits 48 frames of the ordinary fill-in (every pixel its own rays first)');
  ok(/const adv = F\.seconds - this\.secs\[0\];[\s\S]{0,80}?ru\.w = adv > 0 && adv < 1 \? adv : 0;/.test(march), "the history is moved back by the drift over the shared clock's own advance this frame (a held clock moves none)");
  ok(/If\(quarter\.and\(RN\.ff\.x\.greaterThan\(0\)\)\.and\(RU\.z\.lessThan\(0\.5\)\)\.and\(edge\.not\(\)\), \(\) => \{\n(\s*[^\n]*\n){1,4}?\s*const hd0 = vec4\(histD\.load\(ivec2\(hq\)\)\)/.test(march) && /farT\.assign\(select\(hd0\.x\.greaterThanEqual\(RN\.ff\.x\)\.and\(onPic0\), float\(1\), float\(0\)\)\);/.test(march) && (march.match(/histD\.load\(/g) ?? []).length === 1 && /const skip = farOn\.and\(abs\(RN\.ff\.y\.mod\(4\)\.sub\(rank\)\)\.greaterThan\(0\.5\)\)/.test(march) && /If\(tEnter\.lessThan\(tExit\)\.and\(skip\.not\(\)\), \(\) => \{/.test(march), "the card's march: a far tile (no depth edge, its cloud past the distance last frame and on last frame's picture, no reset) marches only on its frame and walks nothing the others; last frame's history is read only where the far fill-in is on");
  ok(/vec4\(select\(skip, float\(-1\), select\(farOn, subPx\.add\(4\), subPx\)\), 0, 0, 1\)/.test(march) && /const k = select\(kRaw\.greaterThan\(3\.5\), kRaw\.sub\(4\), kRaw\)/.test(res) && /const live = k\.greaterThan\(-0\.5\)/.test(res), 'its pick says a far tile\'s marched pixel (plus four) or none (minus one), which the resolve reads');
  ok(/const sparse = quarter\.and\(nLive\.lessThan\(8\.5\)\);/.test(res) && /const farKeep = farOwn\.greaterThan\(0\.5\)\.or\(sparse\)\.and\(fresh\.not\(\)\)\.and\(onPic\)\.and\(h\.front\)\.and\(R\.ru\.z\.lessThan\(0\.5\)\)\.and\(abs\(HD\.y\.sub\(re\)\)\.lessThan\(endTol\)\);/.test(res) && /const aNew = select\(whole, float\(0\), /.test(res), 'a far tile\'s other pixels keep their own history whole where it lands on the picture on their own surface');
  // (The shape proof: the march drawn is the model's own program, today's `marchG` or the profile's `marchP`.)
  ok(/R\.ff\.y = this\.frameNo % 16;/.test(march) && /this\.histIn\.dist\.value = lastH\.textures\[1\];[\s\S]{0,400}?r\.render\(\(this\.modelLast === 1 && this\.marchP \? this\.marchP : this\.marchG\)\.mesh, FX_CAMERA\);/.test(march), "the frame walks its sixteen and hands last frame's history to the march before it draws");
}

// ---------------------------------------------------------------- 5. the dials, the card's vectors, the frame's pixel angle
{
  const keys = ['jitterHoldFrom', 'heldSmooth', 'heldBlur', 'heldStale', 'heldStill', 'cloudStepK', 'cloudStepMin', 'cloudStepEmpty', 'cloudStepTau', 'cloudStepDepth', 'cloudNear', 'cloudApproach', 'cloudApproachMost', 'cloudApproachEase', 'cloudNearFrom', 'cloudStepFlight', 'clearMost', 'clearMostFlight', 'noiseMip', 'lightMip', 'farFill'] as const;
  const dials = marchDialGroups()[0].dials;
  ok(keys.every((k) => dials.some((d) => d.key === `tune.march.${k}` && d.note.length > 30 && d.min === CLOUD_TUNE_RANGE[k][0] && d.max === CLOUD_TUNE_RANGE[k][1])), `each of the wave's ${keys.length} dials is a slider in the debug menu's march group with its note and its range`);
  ok(CLOUD_TUNE.noiseMip === 0 && CLOUD_TUNE.lightMip === -8, 'the lit samples read the noise at their footprint\'s level, the light march at level 0 (measured nearer the truth render)');
  const keep = { ...CLOUD_TUNE };
  const said = tuneMarch({ jitterHoldFrom: -1, heldSmooth: 2, cloudStepK: 9, cloudStepMin: 0, cloudStepEmpty: 40, cloudStepTau: -1, clearMost: 1, noiseMip: -20, lightMip: 9, farFill: -3, cloudNear: 99, cloudApproach: 0, cloudApproachMost: 999, heldBlur: 4 });
  ok(said.length === 14 && CLOUD_TUNE.jitterHoldFrom === 0 && CLOUD_TUNE.heldSmooth === 1 && CLOUD_TUNE.cloudStepK === 4 && CLOUD_TUNE.cloudStepMin === 0.5 && CLOUD_TUNE.cloudStepEmpty === 16 && CLOUD_TUNE.clearMost === 50 && CLOUD_TUNE.noiseMip === -8 && CLOUD_TUNE.lightMip === 4 && CLOUD_TUNE.farFill === 0 && CLOUD_TUNE.cloudNear === 8 && CLOUD_TUNE.cloudApproach === 1 && CLOUD_TUNE.cloudApproachMost === 256 && CLOUD_TUNE.heldBlur === 2, 'each is held to its range and says so');
  Object.assign(CLOUD_TUNE, keep);
  writeDials(CLOUD_U);
  const u = CLOUD_U;
  ok(u.t12.x === CLOUD_TUNE.jitterHoldFrom && u.t12.y === CLOUD_TUNE.clearMost && u.t12.z === CLOUD_TUNE.cloudStepK && u.t12.w === CLOUD_TUNE.cloudStepMin && u.t13.x === CLOUD_TUNE.cloudStepEmpty && u.t13.y === CLOUD_TUNE.cloudStepTau && u.t13.z === CLOUD_TUNE.noiseMip && u.t13.w === CLOUD_TUNE.lightMip && u.t14.y === CLOUD_TUNE.heldSmooth && u.t14.z === CLOUD_TUNE.cloudStepDepth && u.t14.w === CLOUD_TUNE.heldBlur && u.t15.x === CLOUD_TUNE.cloudNear && u.t15.y === CLOUD_TUNE.cloudApproach && u.t15.w === CLOUD_TUNE.cloudNearFrom && u.t16.x === CLOUD_TUNE.cloudApproachMost && u.t16.y === CLOUD_TUNE.cloudApproachEase, "they reach the card's vectors each frame (t12, t13, t14.yzw, t15.xyw, t16.xy)");
  // The trace pixel's angle, written by the pass's own frame for the trace it marches (the fill-in's and flight mode's).
  const depth = new THREE.DepthTexture(64, 36, THREE.FloatType);
  const target = new THREE.RenderTarget(64, 36, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true, samples: 0, depthTexture: depth, count: 3 });
  target.texture.name = 'fx.scene';
  markMotionTarget(target);
  markSeeTarget(target);
  AIR.tables = { nodes: {}, ready: true } as Any;
  AIR.frame.on = true;
  CLOUD_FACE.face = { sample() {}, weights() {}, slot() {}, typeSlot() {}, frame: null, band() {} } as Any;
  CLOUD_FACE.ready = () => true;
  let into: Any = null;
  const r: Any = { reversedDepthBuffer: true, getRenderTarget: () => into, setRenderTarget(t: Any) { into = t; }, render() {}, compileAsync: () => Promise.resolve(), compileComputeAsync: () => Promise.resolve(), compute() {}, copyTextureToTexture() {} };
  const pass = new GpuCloudPass(r, target);
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
  camera.updateMatrixWorld(true);
  const ctx: Any = { renderer: r, near: 0.05, far: 9000, space: false, cameraUnderwater: false, cameraSubmerged: false, frame: 0, dt: 1 / 60, cameraCut: false, tanHalfFov: new THREE.Vector2(1.1, 0.6), camera };
  const input: Any = { width: 64, height: 36, texture: new THREE.Texture() };
  const output: Any = { width: 64, height: 36, texture: new THREE.Texture() };
  const layers = [newCloudLayer('cumulus')];
  const f = newStackFrame();
  f.level = 2;
  f.groundY = 0;
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  CLOUD_FEED.stack = stack;
  CLOUD_FEED.count = packStack(layers, f, stack);
  CLOUD_FEED.drift = new Float64Array(CLOUD_LAYER_MAX * 4);
  CLOUD_FEED.layers = layers;
  CLOUD_FEED.version = 1;
  setCloudsOn(true);
  for (let i = 0; i < 40 && !pass.drewLast; i++) {
    ctx.frame++;
    if (pass.enabled(ctx)) {
      pass.prepare(ctx);
      pass.render(ctx, input, output);
    }
    await new Promise((res) => setImmediate(res));
  }
  ok(pass.drewLast && near(CLOUD_U.t14.x, (2 * 0.6) / CLOUD_U.tr.y, 1e-12), `drawing, the frame writes the trace pixel's angle for the trace it marches (${CLOUD_U.t14.x.toFixed(5)} rad at ${CLOUD_U.tr.y} rows)`);
  setCloudsOn(false);
}

console.log(`\nstaticWave: ${checks} checks passed`);
