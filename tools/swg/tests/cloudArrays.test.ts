// Row 24a, item 1 (the light bake's brief, 5 December): the march's per-frame arrays in one uniform array, and the device's limits
// asked of the adapter. Every check runs the game's own code, or reads its source where node builds no WGSL; the comparison with the
// build before reads it out of git (fffded7). On the card the move was held by the program probe (`clouds({ programs })`): the six
// uniform arrays' program was fffded7's WGSL to the byte and the one array's drew both targets to the byte beside it.
//   1. the layout: each array at its own place, none overlapping, the cut's vectors after the layers' reaches as `RCH` held them;
//   2. the one array's vectors: every source's own objects at their places (not copies), so three sends what the writers wrote;
//   3. the march reads the views: one uniform array in the render group, each reader's `.element(` calls the build before's, nothing
//      written for the six in the frame, and the probe refusing what no program is built with (the six by name);
//   4. the limits: asked up to the adapter's, never past it nor under WebGPU's defaults, none asked of an adapter that names none;
//      and a compatibility-only machine stopped at the gate it stopped at before.
// (The arrays only the profile's density read, the shape's frames `off`, the composite's `poff` and each type's curves `ptypes`, went
// with it; the one array holds the other three.)
//
// Run: node tools/swg/tests/cloudArrays.test.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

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
const { RQ_AT, RECIPE_U } = await import('../../../src/sky/clouds/cloudRecipeGpu.ts');
const MA = await import('../../../src/sky/clouds/cloudMarch.ts');
const LIM = await import('../../../src/core/gpu/gpuLimits.ts');

// ------------------------------------------------------------------------------------------------ 1. the layout
{
  const A = AR.MARCH_ARRAYS;
  const L = CLOUD_LAYER_MAX;
  const runs: [string, number, number][] = [
    ['off2', A.off2, L],
    ['streak', A.streak, L],
    ['rch with the cut', A.rch, L + RQ_AT.size],
  ];
  const used = new Int32Array(A.size).fill(-1);
  let clash = '';
  runs.forEach(([name, at, n], k) => {
    for (let i = at; i < at + n; i++) {
      if (i < 0 || i >= A.size || used[i] >= 0) clash ||= `${name} at ${i}`;
      else used[i] = k;
    }
  });
  ok(clash === '' && [...used].every((v) => v >= 0) && !('off' in A) && !('poff' in A) && !('ptypes' in A), `the three arrays left (the profile's three out) fill the one array's ${A.size} vectors, each at its own place, none overlapping${clash ? `: ${clash}` : ''}`);
  ok(MA.CLOUD_U.rch.length === L && MA.RQ_BASE === L, "the cut's vectors stand after the layers' reaches, `RQ_BASE` on from the reach's base as `RCH` held them");
}

// ------------------------------------------------------------------------------------------------ 2. the one array's vectors
{
  const A = AR.MARCH_ARRAYS;
  const L = CLOUD_LAYER_MAX;
  const U = MA.CLOUD_U;
  const list = MA.marchArrayList0();
  const at = (name: string, base: number, v: readonly unknown[]): string => (v.every((x, i) => list[base + i] === x) ? '' : name);
  const bad = [at('off2', A.off2, U.off2), at('streak', A.streak, U.streak), at('rch', A.rch, U.rch), at('rq', A.rch + U.rch.length, RECIPE_U.rq)].filter(Boolean);
  ok(list.length === A.size && bad.length === 0, `the one array holds every source's own vectors at their places, the very objects the writers fill (${A.size} of them)${bad.length ? `: ${bad.join(', ')}` : ''}`);
  ok(MA.marchArrayList0() === list, 'listed once a session: every march graph reads the same list');
  ok(U.off2.length === L && U.streak.length === L && RECIPE_U.rq.length === RQ_AT.size && !('off' in U) && !('poff' in U) && !('ptypes' in U), "the game's sources are the lengths the layout holds (ours' three gone from the uniforms)");
}

// ------------------------------------------------------------------------------------------------ 3. the march reads the views
{
  const now = src('src/sky/clouds/cloudMarch.ts');
  const was = old('src/sky/clouds/cloudMarch.ts');
  // (A hero storm's program reads the same list with what its field's reader is handed after it, `marchArrayListHero`; a kept picture's, of the clouds as they will stand a
  // little later, either list with its own of the vectors that say how far the noise has risen, `marchArrayListKept`: one array still.)
  ok(/const ARR = uniformArray\(v\.kept === true \? marchArrayListKept\(withHero\) : withHero \? marchArrayListHero\(\) : marchArrayList0\(\), 'vec4'\)\.setGroup\(renderGroup\);/.test(now) && /const withHero = v\.hero === true;/.test(now), 'the march reads one uniform array, in the shared render group');
  const withHero = MA.marchArrayListHero();
  ok(withHero.length > MA.marchArrayList0().length && MA.marchArrayList0().every((x, i) => x === withHero[i]) && MA.marchArrayListHero() === withHero, "a hero storm's vectors stand after all the others, so every place the march reads by is where it was");
  ok(/const view = \(base: number, _vs: THREE\.Vector4\[\]\): Any => \(\{ element: \(i: Any\): Any => ARR\.element\(int\(i\)\.add\(int\(base\)\)\) \}\);/.test(now), "a view reads its array's base plus the index it read before (the six arrays' build, the probe's alone, out)");
  ok(/const OFF = uniformArray\(u\.off, 'vec4'\)\.setGroup\(renderGroup\);/.test(was) && !/view\(A\.(off|poff|ptypes)\b/.test(now) && /const OFF2 = view\(A\.off2, u\.off2\);/.test(now) && /const STREAK = view\(A\.streak, u\.streak\);/.test(now), "the noise frames' arrays left are the one array's views, each of the vectors its own uniform array was made of (the shape's frame and the profile's two out)");
  // Every read of the arrays is the build before's: the declarations aside, the march's text reads them by the same calls.
  const reads = (s: string): string[] => s.split('\n').filter((l) => /\b(R\.(off|off2|streak|rch)|P\.(poff|ptypes)|Q\.rq|RCH)\.element\(/.test(l)).map((l) => l.trim());
  const oursRead = (l: string): boolean => /\bR\.off\.element\(|\bP\.(poff|ptypes)\.element\(/.test(l) || l.includes('`swgCloud${tag}O2`') || l.includes('`swgCloud${tag}Sk`');
  // (Row 24a's item 3: the light bake's own section, new code read by its computes alone, set aside; `cloudBake.test.ts` holds it.)
  const bakeAt = now.indexOf("// ---------------------------------------------------------------- row 24a's item 3: the light bake");
  const bakeEnd = now.indexOf("// ---------------------------------------------------------------- the march's graph");
  ok(bakeAt > 0 && bakeEnd > bakeAt, "the light bake's section stands before the march's graph");
  // (A hero storm's own read of its vectors, past all of these, is written into its own programs alone: one line, set aside.)
  const heroRead = 'const heroVec = (Q: RecipeReads, k: number): Any => vec4(Q.rq.element(int(RQ_BASE + RQ_AT.size + k)));';
  ok(now.split(heroRead).length === 2, "a hero storm's vectors are read after the cut's own, by one line");
  const rn = reads((now.slice(0, bakeAt) + now.slice(bakeEnd)).replace(heroRead, ''));
  // (The reads of the patches since taken out, the empty-air jump's first walk's reach and `before`'s band reach worked a pixel, are
  // gone; every other is held, the jump's walk's read among them.)
  const GONE = ['const rl = vec4(RCH.element(l));'];
  const rw = reads(was).filter((l) => !GONE.includes(l) && !oursRead(l));
  ok(rn.length === rw.length && rn.length >= 14 && rn.every((l, i) => l === rw[i]), `each of the ${rn.length} reads of the arrays is the build before's to the letter`);
  // (Row 24a's item 3: the bake's computes read the one array and their lines' array, in their own section.)
  const outsideBake = now.slice(0, bakeAt) + now.slice(bakeEnd);
  ok((outsideBake.match(/uniformArray\(/g) ?? []).length === 1 && (was.match(/uniformArray\(/g) ?? []).length === 6, "the one array alone (the build before made six; the probe's six out)");
  // (The clouds' consolidation, C2.4: the ray's light values' buffer, which the frame's compute writes on the card, set aside; nothing of
  // the arrays is in it.)
  const lightValues = 'export const LIGHT_VALUES = new WEBGPU.StorageBufferAttribute(new Float32Array(12), 4);';
  ok(now.split(lightValues).length === 2 && !/StorageBufferAttribute|writeBuffer|sendMarchArrays/.test(now.replace(lightValues, '')), 'nothing is copied or sent for them in the frame: three sends the vectors as it sent the six');
  // The probe refuses what no program is built with, before anything is built: the graph reads any `arrays` but 'six' as 'one', so
  // an unchecked value (the storage buffer's 'uniform', gone) held the game's program to itself and answered the same.
  const refused = (o: Record<string, unknown>): boolean => {
    const r = MA.cloudProgramsProbe(o) as Record<string, unknown>;
    return r.programs === 'refused' && Array.isArray(r.why) && r.why.length > 0;
  };
  ok(refused({ a: { arrays: 'uniform' }, b: {} }) && refused({ a: {}, b: { arrays: 'storage' } }) && refused({ a: { array: 'six' }, b: {} }) && refused({ a: { ceiling: 'on' }, b: {} }) && refused({ a: { jump: 0 }, b: {} }) && refused({ a: { reads: 'High' }, b: {} }) && refused({ a: 'six', b: {} }), "the program probe refuses an `arrays` but 'one' or 'six', a field it does not know, and a switch or a count of the wrong kind");
  const fine = (o: Record<string, unknown>): boolean => (MA.cloudProgramsProbe(o) as Record<string, unknown>).programs !== 'refused';
  ok(fine({ a: { reads: 3 }, b: { calm: true } }) && fine({}) && refused({ a: { arrays: 'six' }, b: {} }) && refused({ a: { arrays: 'one' }, b: {} }), "and takes every field and value a program is built with (with no march drawing in node, it answers so); `arrays` is no field of it");
}

// ------------------------------------------------------------------------------------------------ 4. the limits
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
  ok(/requestAdapter\(\{ powerPreference: POWER, featureLevel: 'compatibility' \}\)/.test(start) && /const requiredLimits = held \? \{\} : limitsToAsk\(adapter\.limits\);/.test(start) && /reversedDepthBuffer: opts\.reversedDepth, requiredLimits \}/.test(start) && /\} else keepGrantedLimits\(device\);/.test(start), "the game's adapter is asked as three asks its own, its limits asked of the device three makes, and the granted kept (C1.1: unless the address's gpuLimits=default holds the device to the defaults)");
  ok(/if \(!a\.features\.has\('core-features-and-limits'\) && !\(await gpu\.requestAdapter\(\{ powerPreference: POWER \}\)\)\) return null;/.test(start) && /if \(!adapter\) throw new Error\('no WebGPU adapter was given'\);/.test(start), "a compatibility-only machine still stops at the gate it stopped at before (no core adapter given), never going on with a compatibility device");
  const three = readFileSync(root + 'node_modules/three/src/renderers/webgpu/WebGPUBackend.js', 'utf8');
  ok(/featureLevel: 'compatibility'/.test(three) && /requiredLimits: parameters\.requiredLimits/.test(three), "three's backend asks its adapter at the compatibility level and hands the device request the limits it is given");
}

console.log(`\n${checks} checks passed`);
