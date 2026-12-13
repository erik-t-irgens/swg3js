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
import { SHAPE_NUM } from '../../../src/sky/clouds/cloudShape.ts';
import { PROFILE_LOOK, PROFILE_TYPE_FLOATS, blendProfileType, newProfileAt, newProfileType, packProfileTypes, profileAt, profileLookNumbers } from '../../../src/sky/clouds/cloudProfile.ts';
import { CLOUD_FEED, CLOUD_TUNE, CLOUD_TUNE_RANGE, setCloudsOn, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_NOISE_LEVELS, CLOUD_NOISE_SIZES, CloudNoise, boxTexelOf, mipSizesOf } from '../../../src/sky/clouds/cloudNoise.ts';
import { CLOUD_FACE, CLOUD_U, GpuCloudPass, writeDials } from '../../../src/sky/clouds/cloudMarch.ts';
import { marchDialGroups } from '../../../src/sky/clouds/cloudDials.ts';
import { CLOUD_LAYER_MAX, CLOUD_STACK_FLOATS, CLOUD_TYPES, CLOUD_TYPE_FLOATS, newCloudLayer, newStackFrame, packStack, packTypes } from '../../../src/sky/clouds/cloudLayers.ts';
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

// ---------------------------------------------------------------- 1 and 2. out (the 2016 version)
{
  // (His held Bayer offset in place of the held jitter and its distance; his even steps in place of the step rules, the strides and
  // the fine walk.)
  const code = march.replace(/\/\/[^\n]*\n/g, '\n');
  // (Version 3a re-pins the phase: `tr.z` is written again, the far steps' phase alone, moved on once each time a pixel is marched by
  // `writeFarPhase` (held by `cloud2016.test.ts`), not the lean round's phase walked frame by frame nearer than the held distance.)
  ok(['jitterHoldFrom', 'cloudStepK', 'cloudStepMin', 'cloudStepEmpty', 'cloudStepTau', 'cloudStepDepth', 'cloudApproachMost', 'clearMost'].every((k) => !(k in CLOUD_TUNE) && !(k in CLOUD_TUNE_RANGE)) && !/jitterHold\b|clBase|clEnter|halvings|clApp|clEase|clMarg|clMiss|clReach|T15|CLOUD_FINE_ALL/.test(code) && (code.match(/u\.tr\.z = /g) ?? []).length === 1 && /export function writeFarPhase\(u: CloudMarchUniforms, frameNo: number, whole: boolean\): void \{\n  const n = whole \? frameNo : frameNo >> 4;\n  const x = n \* FAR_PHASE_STEP;\n  u\.tr\.z = x - Math\.floor\(x\);/.test(code), "the held jitter, the step rules, the walk, the approach and the reach are out with their dials; the one phase written is the far steps' (`writeFarPhase`), once a march");
}

// ---------------------------------------------------------------- 2b. the density's margin (what the approach read)
{
  // (The lean round: the margin, `profileMarginOf` in bands of `nearBand`, read by the approach alone, is out on this branch with the
  // approach, critique 8.1's first add-back; `cloudLean.test.ts` and `shapeProof.test.ts` hold it gone. The density's own sign is
  // what is left: over nought wherever there is cloud.)
  const curves = new Float32Array(PROFILE_TYPE_FLOATS);
  packProfileTypes(curves);
  const typesF = new Float32Array(CLOUD_TYPE_FLOATS);
  packTypes(typesF);
  const look = profileLookNumbers();
  let drawn = 0;
  for (let ty = 0; ty < CLOUD_TYPES.length; ty++) {
    const t = blendProfileType(curves, typesF, ty, ty, ty, 1, 0, 0, newProfileType());
    for (const grade of [0.2, 0.5, 0.8]) {
      for (let n = 0.05; n < 1; n += 0.05) {
        const pa = profileAt(SHAPE_NUM, { h: 0.1, top: 0.8, grade, cloudScale: 1, layerDensity: 1, wispy: n, wispyFine: n, billowy: n, billowyFine: n, base: 1 - n }, t, look, newProfileAt());
        if (pa.density > 0) drawn++;
      }
    }
  }
  ok(drawn > 0 && !('nearBand' in PROFILE_LOOK) && !/profileMarginOf|const marg = /.test(march.replace(/\/\/[^\n]*\n/g, '\n')), "the density draws, and no margin is worked beside it in the march or the density's dials (the lean round)");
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
  // The density's reads at a level: the shape's by the layer's tile over 128, the composite's by its tile over 128, each from the
  // footprint `fp` with its bias, held to the volume's levels; the curl at 0.
  ok(/const lfp = log2\(max\(fp, 1e-3\)\)\.add\(mipB\)/.test(march) && /const mipB = detail \? R\.t13\.z : R\.t13\.w;/.test(march), "each form reads at its footprint's level, the lit samples by `noiseMip`, the light march by `lightMip`");
  ok(/const lodS = lfp\.sub\(log2\(sTile\.mul\(1 \/ CLOUD_NOISE_SIZES\.shape\)\)\)/.test(march) && /R\.shape\.sample\(suv\)\.level\(clamp\(lodS, 0, CLOUD_NOISE_LEVELS\.shape - 1\)\)/.test(march), 'the shape at the level whose texel is the footprint');
  ok(/const lodC = lfp\.sub\(log2\(tile\.mul\(1 \/ CLOUD_NOISE_SIZES\.composite\)\)\)/.test(march) && /P\.composite\.sample\(cuv\)\.level\(clamp\(lodC, 0, CLOUD_NOISE_LEVELS\.composite - 1\)\)/.test(march), 'the composite likewise (the detail volume and its finer read went with the older model)');
  // (Two in ours' body: the map read's warp and the curl that bends the composite; the role swap took the cut's warp away, its
  // fixer put it back, one read in `cutReadAt` for every place and light step: three.)
  ok((march.match(/R\.curl\.sample\([^;]*?\)\.level\(0\)/g) ?? []).length === 3, 'the curl stays at level 0');
  // (The shape proof: the lit sample's width is never under the step's over 2^`stepMip`, PL5.y. The lean round: the light's way read
  // at the lit sample, `Ld`, and the kernel's steps written out a step at a time, `before`'s `steps`, out on this branch.)
  // (Version 2b: the step a sample reads is its own, `dsNow`, the even step's or the far step's.)
  ok(/dens\(p, y, max\(tm\.mul\(T14\.x\), dsNow\.mul\(PL5\.y\)\)\)/.test(march) && /max\(fpLit, len\)/.test(march) && /each\(p\.add\(Ldir\.mul\(dist\)\)\.add\(s\.xyz\.mul\(dist\.mul\(L4\.w\)\)\), T1\.z\.mul\(LN\.element\(ls\)\), -1, run\);/.test(march), 'the lit sample at the trace pixel\'s width there (never under its step\'s floor), every light step at its own length (never under that width)');
}

// (4. The held cloud's B-spline past 250 m and 6. the resolve's keeps: out, the 2016 version, his history in their place.)
// ---------------------------------------------------------------- 5. the dials, the card's vectors, the frame's pixel angle
{
  const keys = ['noiseMip', 'lightMip'] as const;
  const dials = marchDialGroups()[0].dials;
  ok(keys.every((k) => dials.some((d) => d.key === `tune.march.${k}` && d.note.length > 30 && d.min === CLOUD_TUNE_RANGE[k][0] && d.max === CLOUD_TUNE_RANGE[k][1])), `each of the wave's ${keys.length} dials is a slider in the debug menu's march group with its note and its range`);
  ok(CLOUD_TUNE.noiseMip === 0 && CLOUD_TUNE.lightMip === -8, 'the lit samples read the noise at their footprint\'s level, the light march at level 0 (measured nearer the truth render)');
  const keep = { ...CLOUD_TUNE };
  const said = tuneMarch({ noiseMip: -20, lightMip: 9 });
  ok(said.length === 2 && CLOUD_TUNE.noiseMip === -8 && CLOUD_TUNE.lightMip === 4, 'each is held to its range and says so');
  Object.assign(CLOUD_TUNE, keep);
  writeDials(CLOUD_U);
  const u = CLOUD_U;
  ok(u.t13.z === CLOUD_TUNE.noiseMip && u.t13.w === CLOUD_TUNE.lightMip && !('t12' in u) && !('t16' in u), "they reach the card's t13.zw each frame (t12 and t16 out with the step rules, the 2016 version)");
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
  // (The one model: his noise, the cut's, bakes a slab a frame after ours' with no screen up, some 34 frames more.)
  for (let i = 0; i < 120 && !pass.drewLast; i++) {
    ctx.frame++;
    if (pass.enabled(ctx)) {
      pass.prepare(ctx);
      pass.render(ctx, input, output);
    }
    await new Promise((res) => setTimeout(res, 1));
  }
  ok(pass.drewLast && near(CLOUD_U.t14.x, (2 * 0.6) / CLOUD_U.tr.y, 1e-12), `drawing, the frame writes the trace pixel's angle for the trace it marches (${CLOUD_U.t14.x.toFixed(5)} rad at ${CLOUD_U.tr.y} rows)`);
  setCloudsOn(false);
}

console.log(`\nstaticWave: ${checks} checks passed`);
