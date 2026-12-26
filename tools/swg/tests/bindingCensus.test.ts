// The clouds' consolidation, C1.1 (`A:\swg3js\port\pass3-design\clouds-consolidation\C1.md`): the guards. Every check runs the game's
// own code, or reads its source where only the browser builds the programs:
//   1. the counter: a stage's textures, samplers, storage buffers, storage textures and uniform buffers as three declares them;
//   2. the census over three's pipeline cache (a stand-in of its shape): each stage counted against the device's limits, a refused
//      pipeline read from three's own `error`, the march's count kept and the bake's start (`bakeFits`) taken from it;
//   3. the stand-down: a failed program of the clouds' (by its own name, never a shared vertex stage's) stands them down with one
//      console line, nothing retried, and a lit program at a limit is said and nothing else, one over it said as over; never the
//      warm-up's timer; a pass let go hands its check back;
//   4. the limits: samplers kept, not asked; the address switch that holds the device to WebGPU's defaults read once at start;
//   5. the wiring: where the census runs and the clouds' computes named.
// Run: node tools/swg/tests/bindingCensus.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');

const BC = await import('../../../src/core/gpu/bindingCensus.ts');
const LIM = await import('../../../src/core/gpu/gpuLimits.ts');
const MA = await import('../../../src/sky/clouds/cloudMarch.ts');

// A stage as three writes one (its bindings at module scope, a function's own `var` after).
const stage = (tex: number, smp: number, sbuf: number, extra = ''): string => {
  const out: string[] = ['diagnostic( off, derivative_uniformity );', 'struct NodeBuffer_1Struct { nodeUniforms : array< vec4<f32>, 4 > };'];
  let b = 0;
  for (let i = 0; i < tex; i++) out.push(`@binding( ${b++} ) @group( 1 ) var tex_${i} : texture_${i % 3 === 0 ? '3d' : '2d'}<f32>;`);
  for (let i = 0; i < smp; i++) out.push(`@binding( ${b++} ) @group( 1 ) var tex_${i}_sampler : sampler${i === 1 ? '_comparison' : ''};`);
  for (let i = 0; i < sbuf; i++) out.push(`@binding( ${b++} ) @group( 1 ) var<storage, read> NodeBuffer_${i} : NodeBuffer_1Struct;`);
  out.push(`@binding( ${b++} ) @group( 0 ) var<uniform> render : NodeBuffer_1Struct;`);
  out.push(`@binding( ${b++} ) @group( 1 ) var store_0 : texture_storage_3d<rgba16float, write>;`);
  out.push('var<private> lane : vec4<f32>;', '@fragment fn main() -> @location( 0 ) vec4<f32> { var nodeVar0 : vec4<f32>; var t : f32 = 1.0; return nodeVar0; }', extra);
  return out.join('\n');
};

// ------------------------------------------------------------------------------------------------ 1. the counter
{
  const c = BC.countBindings(stage(17, 15, 3));
  ok(c.tex === 17 && c.smp === 15 && c.sbuf === 3 && c.stex === 1 && c.ubuf === 1, `a stage as three writes it: 17 textures, 15 samplers (a comparison one among them), 3 storage buffers, 1 storage texture, 1 uniform buffer (${JSON.stringify(c)})`);
  const none = BC.countBindings('fn f() -> f32 { var a : f32 = 1.0; var b : vec3<f32>; return a; }\nvar<private> p : f32;\nvar<workgroup> w : array<f32, 64>;');
  ok(none.tex + none.smp + none.sbuf + none.stex + none.ubuf === 0, "a function's own `var`s and the private and workgroup ones are no bindings");
}

// ------------------------------------------------------------------------------------------------ 2. the census
const program = (name: string, frag: string, failed = false, compute = false) => {
  const p: Any = compute ? { isComputePipeline: true, computeProgram: { code: frag, stage: 'compute', name } } : { vertexProgram: { code: stage(0, 0, 0), stage: 'vertex', name }, fragmentProgram: { code: frag, stage: 'fragment', name } };
  p.failed = failed;
  return p;
};
const rendererOf = (ps: Any[], limits: Record<string, number> = { maxSampledTexturesPerShaderStage: 16, maxSamplersPerShaderStage: 16, maxStorageBuffersPerShaderStage: 8 }) => {
  const caches = new Map<string, Any>();
  ps.forEach((p, i) => caches.set(`k${i}`, p));
  return { _pipelines: { caches }, backend: { get: (p: Any) => ({ error: p.failed === true }), device: { limits } } };
};
{
  const r = rendererOf([program('fx.gpu.clouds.march', stage(16, 14, 3)), program('fx.gpu.clouds.march', stage(17, 15, 3), true), program('fx.gpu.clouds.map', stage(10, 10, 2), false, true), program('lit.ground', stage(16, 13, 1)), program('lit.leaf', stage(12, 9, 1))]);
  const lim = BC.deviceLimitsOf(r);
  const rows = BC.programCensus(r, lim);
  ok(lim.tex === 16 && lim.smp === 16 && lim.sbuf === 8 && rows.length === 9, `every stage of every program three holds is a row (9: four render programs' two stages and a compute's one), against the device's own limits (${JSON.stringify(lim)})`);
  const bake = rows.find((x) => x.failed && x.stage === 'fragment')!;
  ok(bake.name === 'fx.gpu.clouds.march' && bake.stage === 'fragment' && bake.tex === 17 && bake.at.includes('tex') && !bake.at.includes('smp'), "a pipeline three marked refused (its `error`) is read as failed, its stage over the textures' limit");
  const ground = rows.find((x) => x.name === 'lit.ground' && x.stage === 'fragment')!;
  ok(ground.at.join() === 'tex' && rows.find((x) => x.name === 'lit.leaf' && x.stage === 'fragment')!.at.length === 0, 'a lit program at the limit (16 of 16 textures) is named at it; one under it is not');
  // A compute of the clouds' marked, not named: its stage found through three's own map of nodes to pipelines (`_pipelines.data`, a
  // WeakMap read without adding to it), the node's name left empty, and a node three has not made is passed over.
  {
    const node = { name: '' };
    const unmade = { name: '' };
    const p = program('', stage(2, 1, 0), true, true);
    const rm: Any = rendererOf([p]);
    const data = new WeakMap<object, Any>([[node, { pipeline: p }]]);
    let added = 0;
    rm._pipelines.data = { get: (k: object) => data.get(k), set: () => { added++; }, has: (k: object) => data.has(k) };
    BC.markCloudComputes([node, unmade], 'map');
    BC.markCloudComputes([node], 'map');
    const rs = BC.programCensus(rm, lim);
    ok(node.name === '' && unmade.name === '' && rs.length === 1 && rs[0].name === 'fx.gpu.clouds.map' && rs[0].failed && added === 0 && BC.cloudFailures(rs).length === 1, `a marked compute's stage is the clouds' in the rows (${rs[0]?.name}) while its node keeps no name (three would write one into the program as a \`// flow ->\` comment), so a refused one stands them down like their render programs`);
  }
  // Three keeps one stage object a text and names it after the first material that made it: a vertex stage shared by a cloud's
  // program and another carries the cloud's name in both. Another's failure is never the clouds', and theirs is theirs whatever their
  // shared vertex stage is called.
  {
    const shared = { code: stage(0, 0, 0), stage: 'vertex', name: 'fx.gpu.clouds.march' };
    const lit: Any = { vertexProgram: shared, fragmentProgram: { code: stage(18, 2, 0), stage: 'fragment', name: 'lit.ground' }, failed: true };
    const cloudOwn: Any = { vertexProgram: { code: stage(0, 0, 0), stage: 'vertex', name: 'lit.leaf' }, fragmentProgram: { code: stage(17, 15, 3), stage: 'fragment', name: 'fx.gpu.clouds.march' }, failed: true };
    const rs = BC.programCensus(rendererOf([program('fx.gpu.clouds.march', stage(16, 14, 3)), lit]), lim);
    const vRow = rs.find((x) => x.failed && x.stage === 'vertex')!;
    const theirs = BC.cloudFailures(BC.programCensus(rendererOf([cloudOwn]), lim));
    ok(vRow.name === 'fx.gpu.clouds.march' && vRow.program === 'lit.ground' && BC.cloudFailures(rs).length === 0 && theirs.length === 2 && theirs.every((x) => x.program === 'fx.gpu.clouds.march'), `a failed program is the clouds' by its own name (its fragment's), never by a vertex stage it shares: another's failure under their vertex name is not theirs (${BC.cloudFailures(rs).length}), theirs under another's vertex name is (${theirs.length} rows)`);
  }
  // A hero storm's own programs are named apart (`-hero`): one refused is the hero's failure and never the clouds', and neither is a cloud's the hero's.
  {
    const node = { name: '' };
    const dens = program('', stage(16, 13, 1), true, true);
    const rh: Any = rendererOf([program('fx.gpu.clouds.march', stage(12, 9, 3)), program('fx.gpu.clouds.march-hero', stage(15, 12, 3), true), program('fx.gpu.clouds.march-hero', stage(13, 10, 3)), dens]);
    rh._pipelines.data = { get: (k: object) => (k === node ? { pipeline: dens } : undefined), has: (k: object) => k === node };
    BC.markCloudComputes([node], 'bake-hero');
    const rs = BC.programCensus(rh, lim);
    const hero = BC.heroFailures(rs);
    const plain = BC.programCensus(rendererOf([program('fx.gpu.clouds.march', stage(17, 15, 3), true)]), lim);
    ok(BC.cloudFailures(rs).length === 0 && hero.length === 3 && hero.every((x) => x.program.endsWith('-hero')) && hero.some((x) => x.program === 'fx.gpu.clouds.bake-hero') && BC.heroFailures(plain).length === 0 && BC.cloudFailures(plain).length === 2, `a hero storm's refused programs, its march's and its light bake's, are the hero's alone (${hero.map((x) => `${x.program} ${x.stage}`).join(', ')})`);
    ok(BC.rowSaying(plain).at.includes('tex') && BC.rowSaying(hero).stage !== 'vertex', 'and the stage that says why is the one at a limit, else the one that is no vertex stage');
  }
  // The start, before any census, is the march's count by its code: 12 textures and 9 samplers (the cabin wave's see-through layer the
  // twelfth, a nearest picture with no sampler; the map's two slices on pages of the same two pictures), the bake's
  // program two more of each (its depths and its light, the clouds' shadows' soft edges): 14 textures of the 16 a device at WebGPU's
  // defaults grants, so two more pictures fit there and a third does not.
  const start = { ...BC.MARCH_BINDINGS };
  ok(start.tex === 12 && start.smp === 9 && start.bakeTex === 2 && start.bakeSmp === 2 && !start.counted, `the march's start is its count by its code, 12 textures and 9 samplers and the bake's two more of each, until a page's census counts it (${JSON.stringify(start)})`);
  BC.countMarch(rows);
  ok(BC.MARCH_BINDINGS.tex === 16 && BC.MARCH_BINDINGS.smp === 14 && BC.MARCH_BINDINGS.counted, "the march's count is its least fragment stage that the card took (a census of 16 textures and 14 samplers here)");
  const r2 = rendererOf([program('fx.gpu.clouds.march', stage(16, 14, 3)), program('fx.gpu.clouds.march', stage(17, 15, 3))]);
  BC.countMarch(BC.programCensus(r2, lim));
  ok(BC.MARCH_BINDINGS.bakeTex === 1 && BC.MARCH_BINDINGS.bakeSmp === 1, "and the bake's program's own, its most past it: one texture and one sampler");
  // bakeFits from the count: the march's and the bake's against the device's textures and samplers a stage, the start (12 and 9).
  const keep = { ...LIM.GPU_LIMITS };
  const fits = (tex: number, smp: number): boolean => {
    LIM.GPU_LIMITS.maxSampledTexturesPerShaderStage = tex;
    LIM.GPU_LIMITS.maxSamplersPerShaderStage = smp;
    return MA.bakeFits();
  };
  Object.assign(BC.MARCH_BINDINGS, start);
  const table = [fits(32, 16), fits(16, 16), fits(14, 16), fits(13, 16), fits(12, 16), fits(32, 11), fits(32, 10)];
  ok(table.join() === 'true,true,true,false,false,true,false', `bakeFits is the march's count plus the bake's two pictures and their samplers: 32, WebGPU's default 16 and 14 textures fit, 13 or 12 textures or 10 samplers would not (${table.join()})`);
  // The wave C2 check held a device at the default 16 textures off the bake, though its 16 bound there, so that wave changed no look.
  // After C3 the owner gave weaker GPUs the bake (8 December), so the decision is the count alone: over every grant a WebGPU device can
  // have (16 to 32 textures, 16 to 32 samplers: no device has fewer than 16 of either) the bake is drawn, and the census's count, the
  // march's start, decides the same before and after it counts, so nothing is built in play on any of them.
  let differ = 0;
  for (let t = 16; t <= 32; t++) for (let s = 16; s <= 32; s++) if (!fits(t, s)) differ++;
  ok(differ === 0, `at today's count every grant WebGPU allows draws the bake, the default 16 textures a stage included (${differ} do not)`);
  BC.MARCH_BINDINGS.tex = 15;
  const grown = [fits(16, 16), fits(17, 16)];
  Object.assign(BC.MARCH_BINDINGS, start);
  ok(grown.join() === 'false,true', `a march counted one texture larger leaves no room for the bake on a device of 16 and room on one of 17: the count decides, with no number held beside it (${grown.join()})`);
  Object.assign(LIM.GPU_LIMITS, keep);
}

// ------------------------------------------------------------------------------------------------ 3. the stand-down
{
  const said: string[] = [];
  const warnWas = console.warn;
  const errWas = console.error;
  console.warn = (s: string) => said.push(`warn ${s}`);
  console.error = (s: string) => said.push(`error ${s}`);
  const guard = (MA.GpuCloudPass.prototype as Any).guardRows as (rows: Any[]) => void;
  const fakePass: Any = { renderer: rendererOf([]) };
  BC.CLOUD_GUARD.check = (rows) => guard.call(fakePass, rows);
  BC.CLOUD_GUARD.why = null;
  const healthy = rendererOf([program('fx.gpu.clouds.march', stage(16, 14, 3)), program('lit.ground', stage(16, 13, 1))]);
  BC.censusNow(healthy);
  const afterHealthy = BC.CLOUD_GUARD.why;
  const litLines = said.filter((s) => s.startsWith("warn [gpu] a program stands at a stage's limit (tex; one more binding") && s.includes('lit.ground')).length;
  BC.censusNow(healthy);
  const litOnce = said.filter((s) => s.startsWith("warn [gpu] a program stands at a stage's limit") && s.includes('lit.ground')).length;
  // Three's error scope answers after the pipeline's promise: a stage over a limit the census sees before its failure is marked.
  const notYet = rendererOf([program('fx.gpu.clouds.march', stage(17, 15, 3))]);
  BC.censusNow(notYet);
  const overLines = said.filter((s) => s.startsWith("warn [gpu] a program stands over a stage's limit (tex; the card refuses it") && s.includes('17 of 16 textures'));
  const overOnly = !said.some((s) => s.includes('one more binding') && s.includes('17 of 16 textures'));
  const notYetWhy = BC.CLOUD_GUARD.why;
  const failing = rendererOf([program('fx.gpu.clouds.march', stage(16, 14, 3)), program('fx.gpu.clouds.march', stage(17, 15, 3), true), program('lit.ground', stage(16, 13, 1))]);
  BC.censusNow(failing);
  BC.censusNow(failing);
  console.warn = warnWas;
  console.error = errWas;
  const errors = said.filter((s) => s.startsWith('error'));
  ok(afterHealthy === null && litLines === 1 && litOnce === 1, 'with every program taken, the clouds stand; a lit program at a limit is said once in the console (one more binding and it fails) and nothing else is done');
  ok(overLines.length === 1 && overOnly && notYetWhy === null, `a stage over a limit not yet marked failed is said as over it, never as one binding short, and stands nothing down until three marks it (${overLines[0]})`);
  ok(BC.CLOUD_GUARD.why !== null && /fx\.gpu\.clouds\.march fragment: 17 of 16 textures/.test(BC.CLOUD_GUARD.why) && errors.length === 1 && /^error \[clouds\] stood down, .*nothing is retried/.test(errors[0]) && !said.some((s) => /warn \[gpu\] a program failed.*clouds/.test(s)), `a program of the clouds' the card refused stands them down with one console line saying which and why, however often counted (${errors[0]})`);
  const ctx: Any = { frame: 41, space: false, cameraSubmerged: false };
  const pass: Any = { progress: () => 1, drewLast: true, stoodAt: -10 };
  const drew = (MA.GpuCloudPass.prototype as Any).enabled.call(pass, ctx);
  ok(drew === false && pass.drewLast === false && pass.stoodAt === 41, 'stood down, the clouds draw nothing from then on (and the bake never keeps a gap across it)');
  const guardSrc = src('src/core/gpu/bindingCensus.ts') + src('src/sky/clouds/cloudMarch.ts').slice(src('src/sky/clouds/cloudMarch.ts').indexOf('private guardRows('), src('src/sky/clouds/cloudMarch.ts').indexOf('enabled(ctx: FxFrameContext)'));
  ok(!/landMs|setTimeout|WARM_TUNE|retry\(|\.build\(/.test(guardSrc), "the verdict is three's pipeline state alone: never the warm-up's 30 s timer, and nothing rebuilds");
  // A pass let go hands its check back, and never a later pass's.
  const mine = BC.CLOUD_GUARD.check!;
  const later = (): void => {};
  BC.CLOUD_GUARD.check = later;
  BC.dropCloudCheck(mine);
  const keptLater = BC.CLOUD_GUARD.check === later;
  BC.dropCloudCheck(later);
  const m3 = src('src/sky/clouds/cloudMarch.ts');
  const disposeSrc = m3.slice(m3.indexOf('  dispose(): void {'), m3.indexOf('const NO_NEEDS'));
  ok(keptLater && BC.CLOUD_GUARD.check === null && /\n\s*dropCloudCheck\(this\.guardCheck\);\n\s*\}\n\}/.test(disposeSrc), "a pass let go takes its own check off the census (in its `dispose`), so later censuses neither reach nor keep it; a later pass's stays");
  BC.CLOUD_GUARD.why = null;
  BC.CLOUD_GUARD.check = null;
}

// ------------------------------------------------------------------------------------------------ 4. the limits
{
  const ask = LIM.limitsToAsk({ maxSampledTexturesPerShaderStage: 48, maxStorageBuffersPerShaderStage: 10, maxSamplersPerShaderStage: 16 });
  ok(LIM.GPU_LIMIT_DEFAULTS.maxSamplersPerShaderStage === 16 && !('maxSamplersPerShaderStage' in LIM.GPU_LIMIT_WANT) && ask.maxSamplersPerShaderStage === undefined && ask.maxSampledTexturesPerShaderStage === 32, "samplers a stage are not asked (the game needs no more than WebGPU's 16, so asking changed nothing); they are kept from the device and counted against");
  const keep = { ...LIM.GPU_LIMITS };
  LIM.keepGrantedLimits({ limits: { maxSampledTexturesPerShaderStage: 32, maxStorageBuffersPerShaderStage: 10, maxSamplersPerShaderStage: 16 } });
  const kept = LIM.GPU_LIMITS.maxSamplersPerShaderStage === 16 && LIM.GPU_LIMITS.maxSampledTexturesPerShaderStage === 32;
  ok(kept, "the device's granted samplers are kept beside its textures and storage buffers");
  const words = ['?gpuLimits=default', '?a=1&gpuLimits=default', '?gpuLimits=default&b=2', '?gpuLimits=defaults', '?gpuLimits=', '', null];
  const read = words.map((w) => LIM.limitsHeldByAddress(w as string | null)).join();
  ok(read === 'true,true,true,false,false,false,false', `the switch is the address's gpuLimits=default alone (${read})`);
  LIM.keepWouldBeLimits({ maxSampledTexturesPerShaderStage: 32, maxStorageBuffersPerShaderStage: 10, maxSamplersPerShaderStage: 16 });
  ok(LIM.GPU_LIMITS.held && LIM.GPU_LIMITS.maxSampledTexturesPerShaderStage === 32 && MA.bakeFits(), 'held, the game is told what asking would have granted: the bake is built as if it fit (by its code it binds 14 textures, two under the defaults)');
  Object.assign(LIM.GPU_LIMITS, keep);
  const s = src('src/core/gpu/start.ts');
  ok((s.match(/limitsHeldByAddress\(/g) ?? []).length === 1 && s.indexOf('limitsHeldByAddress(') < s.indexOf('new WebGPURenderer(') && /const requiredLimits = held \? \{\} : limitsToAsk\(adapter\.limits\);/.test(s) && /if \(held\) \{\n\s*keepWouldBeLimits\(adapter\.limits\);/.test(s), 'the switch is read once at start, before the device is asked for, and costs one look at the address when absent');
}

// ------------------------------------------------------------------------------------------------ 5. the wiring
{
  const w = src('src/world/world.ts');
  ok(/if \(GPU\.webgpu\) await GPU\.rt!\.compiled\(\);\n(\s*\/\/[^\n]*\n)*\s*if \(GPU\.webgpu\) GPU\.rt!\.census\(\);/.test(w) && /census: \(\) => void censusNow\(renderer\),/.test(src('src/core/gpu/start.ts')) && !/bindingCensus/.test(w), 'the census runs behind the loading screen once every program is built');
  const parts: [string, string][] = [['src/sky/clouds/cloudNoise.ts', 'noise'], ['src/sky/clouds/cloudRecipeGpu.ts', 'recipe'], ['src/sky/clouds/cloudMapGpu.ts', 'map'], ['src/sky/clouds/cloudBakeGpu.ts', 'bake'], ['src/sky/clouds/cloudMarch.ts', 'sun']];
  const named = parts.filter(([f, p]) => new RegExp(`markCloudComputes\\([^;]*'${p}'\\);\\n(\\s*//[^\\n]*\\n)*[^\\n]*compileComputeAsync|markCloudComputes\\([^;]*'${p}'\\);\\n\\s*(this\\.compiling = Promise\\.resolve\\(renderer\\.compileComputeAsync|await r(enderer)?\\.compileComputeAsync|for \\(const n of)`).test(src(f)));
  ok(named.length === parts.length && parts.every(([f]) => !/\.setName\(/.test(src(f))) && !/\.setName\(|n\.name = /.test(src('src/core/gpu/bindingCensus.ts')), `each of the clouds' computes is marked before its pipeline is made (${named.map((x) => x[1]).join(', ')}), the swallowed compiles of the noise and the recipe among them, and none is named (no setName, no name written): a name is written into a compute's text`);
  // (Small fixes 2: the haze's and the eye's computes are marked for the frame report the same way, never named.)
  const air = src('src/sky/air/airTables.ts');
  const eye = src('src/sky/exposure/eyeGpu.ts');
  ok(/markComputes\(this\.hazeNodes, COMPUTE_MARKS\.haze\);/.test(air) && ['eyeCount', 'eyeAdapt', 'eyeRoll'].every((k) => eye.includes(`, COMPUTE_MARKS.${k});`)) && ![air, eye].some((t) => /\.setName\(/.test(t)), "the haze volume's two computes and the eye's three are marked for the frame report, and none is named: their programs' text stays as it was");
  const m = src('src/sky/clouds/cloudMarch.ts');
  ok((m.match(/censusNow\(this\.renderer\)/g) ?? []).length >= 4 && /private readonly guardCheck = \(rows: CensusRow\[\]\): void => this\.guardRows\(rows\);/.test(m) && /CLOUD_GUARD\.check = this\.guardCheck;/.test(m), "the clouds' programs are counted as each lands (the build, a pair, the noises, a probe), the pass's check handed to the census");
}

console.log(`\nbindingCensus: ${checks} checks passed`);
