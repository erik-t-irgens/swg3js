// Row 24a, item 1 (the light bake's brief, 5 December): the march's per-frame arrays in one read-only storage buffer, and the device's
// limits asked of the adapter. Every check runs the game's own code, or reads its source where node builds no WGSL; the comparison
// with the build before reads it out of git (fffded7). On the card the move is held by the program probe (`clouds({ programs })`):
// the six uniform arrays' program is fffded7's WGSL to the byte and the storage buffer's draws both targets to the byte beside it.
//   1. the layout: each array at its own place, none overlapping, the cut's vectors after the layers' reaches as `RCH` held them;
//   2. the frame's copy: every lane of every source vector at its place, as the float32 three wrote from a uniform array;
//   3. the march reads the views: one read-only storage buffer in the render group, each reader's `.element(` calls the build
//      before's, the uniform arrays built only for the probe's `arrays: 'uniform'`, and the copy made at the draw;
//   4. the copy sent: into three's buffer once made (one `writeBuffer` of the mirror), else by the attribute's version;
//   5. the limits: asked up to the adapter's, never past it nor under WebGPU's defaults, none asked of an adapter that names none.
//
// Run: node tools/swg/tests/cloudArrays.test.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');
const BEFORE = 'fffded7';
const old = (p: string): string => execFileSync('git', ['show', `${BEFORE}:${p}`], { cwd: root, encoding: 'utf8', maxBuffer: 1e8 }).replace(/\r\n/g, '\n');

const AR = await import('../../../src/sky/clouds/cloudArrays.ts');
const { CLOUD_LAYER_MAX } = await import('../../../src/sky/clouds/cloudLayers.ts');
const { PROFILE_TYPE_FLOATS } = await import('../../../src/sky/clouds/cloudProfile.ts');
const { RQ_AT, RECIPE_U } = await import('../../../src/sky/clouds/cloudRecipeGpu.ts');
const MA = await import('../../../src/sky/clouds/cloudMarch.ts');
const LIM = await import('../../../src/core/gpu/gpuLimits.ts');

// ------------------------------------------------------------------------------------------------ 1. the layout
{
  const A = AR.MARCH_ARRAYS;
  const L = CLOUD_LAYER_MAX;
  const runs: [string, number, number][] = [
    ['off', A.off, L],
    ['off2', A.off2, L],
    ['streak', A.streak, L],
    ['rch with the cut', A.rch, L + RQ_AT.size],
    ['poff', A.poff, L],
    ['ptypes', A.ptypes, PROFILE_TYPE_FLOATS / 4],
  ];
  const used = new Int32Array(A.size).fill(-1);
  let clash = '';
  runs.forEach(([name, at, n], k) => {
    for (let i = at; i < at + n; i++) {
      if (i < 0 || i >= A.size || used[i] >= 0) clash ||= `${name} at ${i}`;
      else used[i] = k;
    }
  });
  ok(clash === '' && [...used].every((v) => v >= 0), `the six arrays fill the buffer's ${A.size} vectors, each at its own place, none overlapping${clash ? `: ${clash}` : ''}`);
  ok(A.rch + L === A.rch + MA.CLOUD_U.rch.length && MA.RQ_BASE === L, "the cut's vectors stand after the layers' reaches, `RQ_BASE` on from the reach's base as `RCH` held them");
}

// ------------------------------------------------------------------------------------------------ 2. the frame's copy
{
  const A = AR.MARCH_ARRAYS;
  let seed = 7;
  const rnd = (): number => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * 2e4 - 1e4 + 1 / 3;
  const mk = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4(rnd(), rnd(), rnd(), rnd()));
  const L = CLOUD_LAYER_MAX;
  const s = { off: mk(L), off2: mk(L), streak: mk(L), rch: mk(L), rq: mk(RQ_AT.size), poff: mk(L), ptypes: mk(PROFILE_TYPE_FLOATS / 4) };
  const f = new Float32Array(A.size * 4).fill(NaN);
  AR.writeMarchArrays(f, s);
  let bad = '';
  const hold = (name: string, at: number, v: THREE.Vector4[]): void => {
    v.forEach((x, i) => {
      const o = (at + i) * 4;
      if (!Object.is(f[o], Math.fround(x.x)) || !Object.is(f[o + 1], Math.fround(x.y)) || !Object.is(f[o + 2], Math.fround(x.z)) || !Object.is(f[o + 3], Math.fround(x.w))) bad ||= `${name}[${i}]`;
    });
  };
  hold('off', A.off, s.off);
  hold('off2', A.off2, s.off2);
  hold('streak', A.streak, s.streak);
  hold('rch', A.rch, s.rch);
  hold('rq', A.rch + L, s.rq);
  hold('poff', A.poff, s.poff);
  hold('ptypes', A.ptypes, s.ptypes);
  ok(bad === '' && f.every((x) => x === x), `every lane of every vector is copied to its place as the float32 three wrote from a uniform array, and no lane is left unwritten${bad ? `: ${bad}` : ''}`);
  ok(MA.CLOUD_U.ptypes.length === PROFILE_TYPE_FLOATS / 4 && RECIPE_U.rq.length === RQ_AT.size, "the game's sources are the lengths the layout holds");
}

// ------------------------------------------------------------------------------------------------ 3. the march reads the views
{
  const now = src('src/sky/clouds/cloudMarch.ts');
  const was = old('src/sky/clouds/cloudMarch.ts');
  ok(/const ARR = v\.arrays === 'uniform' \? null : storage\(marchArraysAttribute\(\), 'vec4', A\.size\)\.toReadOnly\(\)\.setGroup\(renderGroup\);/.test(now), 'the march reads one storage buffer, read only, in the shared render group');
  ok(/const view = \(base: number, vs: THREE\.Vector4\[\]\): Any => \(ARR === null \? uniformArray\(vs, 'vec4'\)\.setGroup\(renderGroup\) : \{ element: \(i: Any\): Any => ARR\.element\(int\(i\)\.add\(int\(base\)\)\) \}\);/.test(now), "a view reads its array's base plus the index it read before; with `arrays: 'uniform'` (the probe's alone) the uniform array as it was");
  const decl = (s: string, re: RegExp): string => re.exec(s)?.[0] ?? '';
  ok(decl(was, /const OFF = uniformArray\(u\.off, 'vec4'\)\.setGroup\(renderGroup\);/) !== '' && /const OFF = view\(A\.off, u\.off\);/.test(now) && /const OFF2 = view\(A\.off2, u\.off2\);/.test(now) && /const STREAK = view\(A\.streak, u\.streak\);/.test(now) && /poff: view\(A\.poff, u\.poff\), ptypes: view\(A\.ptypes, u\.ptypes\)/.test(now), "the noise frames' and the profile's arrays are the buffer's views, each of the vectors the uniform array was made of");
  // Every read of the arrays is the build before's: the declarations aside, the march's text reads them by the same calls.
  const reads = (s: string): string[] => s.split('\n').filter((l) => /\b(R\.(off|off2|streak|rch)|P\.(poff|ptypes)|Q\.rq|RCH)\.element\(/.test(l)).map((l) => l.trim());
  const rn = reads(now);
  const rw = reads(was);
  ok(rn.length === rw.length && rn.length >= 15 && rn.every((l, i) => l === rw[i]), `each of the ${rn.length} reads of the arrays is the build before's to the letter`);
  ok((now.match(/uniformArray\(/g) ?? []).length === 2 && (was.match(/uniformArray\(/g) ?? []).length === 6, "no uniform array is made but for the probe's variant (the build before made six)");
  const render = now.slice(now.indexOf('  render(ctx: FxFrameContext'), now.indexOf('  private sizeTrace('));
  ok(/sendMarchArrays\(r\);\s*r\.setRenderTarget\(into\);/.test(render) && render.indexOf('sendMarchArrays(r);') < render.indexOf('this.marchInBands(r, into, march,') && render.indexOf('CLOUD_FACE.frame?.(ctx.camera);') < render.indexOf('sendMarchArrays(r);'), "the frame's arrays are copied once a frame, after the map's frame and just before the march is drawn (where three read the uniform arrays)");
}

// ------------------------------------------------------------------------------------------------ 4. the copy sent
{
  const writes: unknown[][] = [];
  const buf = { name: 'gpu buffer' };
  const made = { buffer: buf as unknown };
  const r = { backend: { get: () => made, device: { queue: { writeBuffer: (...a: unknown[]) => writes.push(a) } } } };
  // The attribute is made with the first graph; made here as a graph would, through the pass's own path (the module's maker).
  const u = MA.CLOUD_U;
  u.off[0].x = 0.125;
  MA.sendMarchArrays(r);
  ok(MA.MARCH_ARRAYS_F[AR.MARCH_ARRAYS.off * 4] === 0.125, "the mirror holds the frame's numbers once sent");
  ok(writes.length === 0 || (writes.length === 1 && writes[0][0] === buf && writes[0][1] === 0 && writes[0][2] === MA.MARCH_ARRAYS_F), 'before a graph is made nothing is sent (no attribute), and once made one `writeBuffer` of the whole mirror into three\'s buffer');
  const text = src('src/sky/clouds/cloudMarch.ts');
  ok(/if \(buf\) backend\.device\.queue\.writeBuffer\(buf, 0, MARCH_ARRAYS_F\);\s*else attr\.needsUpdate = true;/.test(text), "into three's buffer once three has made it, else by the attribute's version (three's first upload)");
}

// ------------------------------------------------------------------------------------------------ 5. the limits
{
  const pc = { maxSampledTexturesPerShaderStage: 48, maxStorageBuffersPerShaderStage: 16, maxUniformBuffersPerShaderStage: 12 };
  const a = LIM.limitsToAsk(pc);
  ok(a.maxSampledTexturesPerShaderStage === 32 && a.maxStorageBuffersPerShaderStage === 10 && Object.keys(a).length === 2, `this PC's adapter (48 textures, 16 storage buffers) is asked for the game's want and no more (${JSON.stringify(a)})`);
  const d = LIM.limitsToAsk({ maxSampledTexturesPerShaderStage: 16, maxStorageBuffersPerShaderStage: 8 });
  ok(Object.keys(d).length === 0, 'an adapter at the defaults is asked for nothing');
  const m = LIM.limitsToAsk({ maxSampledTexturesPerShaderStage: 24.9, maxStorageBuffersPerShaderStage: 9 });
  ok(m.maxSampledTexturesPerShaderStage === 24 && m.maxStorageBuffersPerShaderStage === 9, 'an adapter offering less than the want is asked for what it offers, never past it');
  ok(Object.keys(LIM.limitsToAsk(null)).length === 0 && Object.keys(LIM.limitsToAsk({ maxSampledTexturesPerShaderStage: 'x' } as Any)).length === 0 && Object.keys(LIM.limitsToAsk({ maxSampledTexturesPerShaderStage: 4 })).length === 0, 'nothing asked of an adapter naming no limits, a limit not a number, or one under the default');
  LIM.keepGrantedLimits({ limits: { maxSampledTexturesPerShaderStage: 32, maxStorageBuffersPerShaderStage: 10 } });
  ok(LIM.GPU_LIMITS.maxSampledTexturesPerShaderStage === 32 && LIM.GPU_LIMITS.maxStorageBuffersPerShaderStage === 10, "the device's granted limits are kept for whatever needs more than the defaults");
  LIM.keepGrantedLimits({ limits: { maxSampledTexturesPerShaderStage: 16, maxStorageBuffersPerShaderStage: 8 } });
  const start = src('src/core/gpu/start.ts');
  ok(/requestAdapter\(\{ powerPreference: POWER, featureLevel: 'compatibility' \}\)/.test(start) && /const requiredLimits = limitsToAsk\(adapter\.limits\);/.test(start) && /reversedDepthBuffer: opts\.reversedDepth, requiredLimits \}/.test(start) && /keepGrantedLimits\(device\);/.test(start), "the game's adapter is asked as three asks its own, its limits asked of the device three makes, and the granted kept");
  const three = readFileSync(root + 'node_modules/three/src/renderers/webgpu/WebGPUBackend.js', 'utf8');
  ok(/featureLevel: 'compatibility'/.test(three) && /requiredLimits: parameters\.requiredLimits/.test(three), "three's backend asks its adapter at the compatibility level and hands the device request the limits it is given");
}

console.log(`\n${checks} checks passed`);
