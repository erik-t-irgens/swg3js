// The static wave (the GPU port's pass 3, 30 November: the owner's "the flicker/static needs to go"): the clouds' frame-to-frame
// flicker was the jitter re-randomised every frame, which the history averaged only about three quarters away. This holds, as
// the game's own code runs under node:
//   1. the jitter held past a distance (`jitterHoldFrom`): the rule and the march's two fractions a ray;
//   2. fine steps inside cloud and big strides over clear air (`cloudStepK`, `cloudStepMin`, `cloudStepEmpty`, `cloudStepTau`,
//      `clearMost`, `cloudApproachMost`): the rules over numbers (`cloudStepAt`, `cloudStepOf`, `clearStrideOf`) and the fine
//      walk as the file's text;
//   3. mips on both noise volumes (`cloudNoise.ts`' levels): each level a box filter of the one above (its rule over numbers, and the
//      bake driven over a stand-in renderer); the layers experiment: their reads by the pixel's footprint (`noiseMip`, `lightMip`),
//      ours' profile's alone, out on this branch with ours;
//   4. held cloud read through a smooth 4 by 4 filter of cells in the composite (`heldSmooth`, `heldBlur`): the B-spline's
//      weights, its sixteen taps at the game's places against the spline over the cells' means, no texel left out, and the
//      composite's text;
//   5. the dials and the card's vectors (the layers experiment: out, with the trace pixel's angle the frame wrote).
// The 2016 version, `c2016/2a` (this branch only): parts 1, 2, 4 and 6 are replaced by his march, his held Bayer offset and his
// history (the held jitter's distance, the step rules and the fine walk, the held B-spline past 250 m and the resolve's keeps are out),
// and their checks with them (`cloud2016.test.ts` holds what stands in their place); the mips, the density's sign, the noise levels'
// dials and the trace pixel's angle stand.
// Node builds no WGSL: what only the card runs is pinned as the files' text; the bench's pictures and flicker are the proof.
//   node tools/swg/tests/staticWave.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { PROFILE_LOOK } from '../../../src/sky/clouds/cloudProfile.ts';
import { CLOUD_TUNE, CLOUD_TUNE_RANGE, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_NOISE_LEVELS, CLOUD_NOISE_SIZES, CloudNoise, boxTexelOf, mipSizesOf } from '../../../src/sky/clouds/cloudNoise.ts';
import { CLOUD_U, writeDials } from '../../../src/sky/clouds/cloudMarch.ts';
import { marchDialGroups } from '../../../src/sky/clouds/cloudDials.ts';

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

// ---------------------------------------------------------------- 1 and 2. out (the 2016 version)
{
  // (His held Bayer offset in place of the held jitter and its distance; his even steps in place of the step rules, the strides and
  // the fine walk.)
  const code = march.replace(/\/\/[^\n]*\n/g, '\n');
  ok(['jitterHoldFrom', 'cloudStepK', 'cloudStepMin', 'cloudStepEmpty', 'cloudStepTau', 'cloudStepDepth', 'cloudApproachMost', 'clearMost'].every((k) => !(k in CLOUD_TUNE) && !(k in CLOUD_TUNE_RANGE)) && !/u\.tr\.z = |jitterHold\b|clBase|clEnter|halvings|clApp|clEase|clMarg|clMiss|clReach|T15|CLOUD_FINE_ALL/.test(code), 'the held jitter, the step rules, the walk, the approach and the reach are out with their dials; no golden phase is walked');
}

// ---------------------------------------------------------------- 2b. the density's margin (what the approach read)
{
  // (The lean round: the margin, `profileMarginOf` in bands of `nearBand`, read by the approach alone, is out on this branch with the
  // approach, critique 8.1's first add-back; `cloudLean.test.ts` and `shapeProof.test.ts` hold it gone. The layers experiment: ours'
  // profile's density, whose sign this checked over numbers, is out on this branch with ours: the cut's density draws every layer.)
  ok(!('nearBand' in PROFILE_LOOK) && !/profileMarginOf|const marg = /.test(march.replace(/\/\/[^\n]*\n/g, '\n')), "no margin is worked beside the density in the march or the density's dials (the lean round)");
}

// ---------------------------------------------------------------- 3. mips on both noise volumes
{
  ok(CLOUD_NOISE_LEVELS.shape === 8 && CLOUD_NOISE_LEVELS.composite === 8 && 2 ** (CLOUD_NOISE_LEVELS.shape - 1) === CLOUD_NOISE_SIZES.shape && 2 ** (CLOUD_NOISE_LEVELS.composite - 1) === CLOUD_NOISE_SIZES.composite && !('detail' in CLOUD_NOISE_LEVELS), 'the shape volume and the composite each carry 8 levels (128 down to 1; the detail volume and its 6 went with the older model)');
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
  // The bake over a stand-in renderer: every compute dispatched (the shape's and composite's slabs, the curl, then each level), each
  // level copied whole into its level of the mipped volume, in order, and nothing more once baked. (The layers experiment: no program
  // reads the shape volume or the composite now, ours' profile being out; they are still baked, for the clean rebuild to take out.)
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
  ok(noise.shape.generateMipmaps === true && noise.shape.mipmapsAutoUpdate === false && noise.shape.minFilter === THREE.LinearMipmapLinearFilter && noise.composite.generateMipmaps === true && noise.composite.minFilter === THREE.LinearMipmapLinearFilter && noise.curl.generateMipmaps === false && !('detail' in noise), 'both volumes are made with their mip chains (sized by three, filled by the bake, never by three) and read trilinearly; the curl has none');
  await noise.compile();
  let guard = 0;
  while (!noise.bakeStep() && guard++ < 100) { /* a slab a frame, then the rest, then the mips */ }
  const copies = calls.filter((c) => c.startsWith('copy'));
  const shapeCopies = copies.filter((c) => c.includes('-> clouds-shape-noise '));
  const compCopies = copies.filter((c) => c.includes('-> clouds-composite-noise '));
  ok(noise.baked && noise.mipsDone && shapeCopies.length === 7 && compCopies.length === 7 && !copies.some((c) => /detail/.test(c)), `baked in play, the mips last: ${shapeCopies.length} shape levels and ${compCopies.length} composite levels copied into their volumes`);
  ok(shapeCopies.every((c, i) => c.includes(`level${i + 1} -> clouds-shape-noise level ${i + 1} (${128 >> (i + 1)} cubed from 0, at 0,0,0)`)) && compCopies.every((c, i) => c.includes(`level${i + 1} -> clouds-composite-noise level ${i + 1} (${128 >> (i + 1)} cubed from 0, at 0,0,0)`)), 'each level from its own volume whole, into its own level, coarser after finer');
  const idx = calls.findIndex((c) => c.startsWith('copy'));
  ok(idx > 0 && calls[idx - 1].startsWith('compute') && calls.slice(idx).every((c, i) => (i % 2 === 0 ? c.startsWith('copy') : c.startsWith('compute'))), 'each level\'s compute is dispatched just before its copy (the queue keeps the order)');
  const n0 = calls.length;
  noise.bakeStep();
  ok(calls.length === n0, 'once baked, a frame dispatches nothing');
  // (The layers experiment: the density's reads of the shape volume and the composite at the footprint's level, by `noiseMip` and
  // `lightMip`, the lit sample's width and every light step's at its own length, were ours' profile's alone, out on this branch with
  // ours. One curl read stands, the cut's map read's warp in `cutReadAt`, for every place and light step.)
  const code = march.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/\blfp\b|mipB|R\.shape\.sample|P\.composite\.sample|R\.t13|PL5|fpLit/.test(code), "the march reads no noise volume of ours at a footprint's level (the layers experiment)");
  ok((march.match(/R\.curl\.sample\([^;]*?\)\.level\(0\)/g) ?? []).length === 1, 'the curl stays at level 0');
}

// (4. The held cloud's B-spline past 250 m and 6. the resolve's keeps: out, the 2016 version, his history in their place.)
// ---------------------------------------------------------------- 5. the dials, the card's vectors
{
  // (The layers experiment: the wave's two dials, `noiseMip` and `lightMip`, the card's t13.zw they reached and the trace pixel's angle,
  // t14.x, the frame wrote for the footprint, were ours' profile's alone, out on this branch with ours.)
  const keys = ['noiseMip', 'lightMip'] as const;
  const dials = marchDialGroups()[0].dials;
  ok(keys.every((k) => !(k in CLOUD_TUNE) && !(k in CLOUD_TUNE_RANGE) && !dials.some((d) => d.key === `tune.march.${k}`)), `the wave's ${keys.length} dials are out of the march's dials and the debug menu's march group`);
  const said = tuneMarch({ noiseMip: -20, lightMip: 9 });
  ok(said.length === 2 && said.every((w) => /not/.test(w)), `a line that sets them is told so (${said.join('; ')})`);
  writeDials(CLOUD_U);
  const u = CLOUD_U;
  ok(!('t13' in u) && !('t12' in u) && !('t16' in u) && !/CLOUD_U\.t14\.x = /.test(march), "t13 is out of the card's vectors and t14.x is written by no frame (t12 and t16 out with the step rules, the 2016 version)");
}

console.log(`\nstaticWave: ${checks} checks passed`);
