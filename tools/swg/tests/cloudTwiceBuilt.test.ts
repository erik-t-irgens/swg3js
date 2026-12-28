// A cloud program built a second time is the same program. Three makes a material's program again over the same nodes when anything in its key
// moves (the Shadows switch moves every key), and keeps the text of a function with a layout by the node it was made as, for the whole
// renderer: a function made outside the program kept the first build's names for its uniforms, and with Shadows off the card refused the
// clouds' drawing, so their last picture stood still on the screen. The game's own graphs, built into WGSL by three's own builder
// (`wgslBuild.ts`), with no card:
//
//   1. every march program (plain and baked, with the jump and without, calm) built twice: the second text the first's, to the letter
//   2. the same of the light bake's computes, and of the clouds' shadow's check
//   3. the same of the composites the game's own pass makes, and what each binds: the ones with the light shafts' rays hold no more pictures
//      than they say (`COMPOSITE_MOST`), the ones without hold what every device gives a stage, and on a device that gives no more all do
//   4. the check catches a function made outside its program
//
// Run: node tools/swg/tests/cloudTwiceBuilt.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { computeOf, fragmentOf, picturesOf } from './wgslBuild.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
const load = async (p: string): Promise<Any> => await import(pathToFileURL(join(ROOT, 'src', p)).href);

let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};
// Three says which names it changed as it writes a program; nothing here is about that.
const say = console.warn;
console.warn = (...a: unknown[]): void => {
  if (!String(a[0]).startsWith('THREE.TSL')) say(...a);
};

// A renderer that draws nothing, as the noise, the map and the air's tables want one to be made with.
const stand = {
  isWebGPURenderer: true,
  reversedDepthBuffer: true,
  getRenderTarget: () => null,
  setRenderTarget() {},
  render() {},
  compute() {},
  compileAsync: () => Promise.resolve(),
  compileComputeAsync: () => Promise.resolve(),
  copyTextureToTexture() {},
};
const M = await load('sky/clouds/cloudMarch.ts');
const { BAKE_PICTURES } = await load('sky/clouds/cloudBakeGpu.ts');
const { AIR } = await load('sky/air/airApi.ts');
const { makeAirTables } = await load('sky/air/airTables.ts');
const { worldRecord } = await load('sky/air/airParams.ts');
const { CloudMapGpu } = await load('sky/clouds/cloudMapGpu.ts');
const { cloudNoise } = await load('sky/clouds/cloudNoise.ts');
const { recipeNoise } = await load('sky/clouds/cloudRecipeGpu.ts');
makeAirTables(stand, worldRecord('naboo'));
AIR.frame.on = true;
AIR.tables.ready = true;
const face = new CloudMapGpu().face;
const depth = new THREE.DepthTexture(64, 36, THREE.FloatType);
const target = new THREE.RenderTarget(64, 36, { type: THREE.HalfFloatType, depthBuffer: false, count: 2 });
const sources = { depth, see: new THREE.Texture(), reversed: true, noise: cloudNoise(stand), face, recipe: recipeNoise(stand), bake: BAKE_PICTURES };
/** The uniforms a text names and does not declare. */
const loose = (text: string): number => {
  const told = new Set([...text.matchAll(/(?:var(?:<[^>]*>)?\s+|^\s*)(nodeUniform\d+)(?:_\w+)?\s*:/gm)].map((m) => m[1]));
  return new Set((text.match(/\bnodeUniform\d+\b/g) ?? []).filter((n) => !told.has(n))).size;
};

// ---------------------------------------------------------------- 1. the march
{
  const rows: [string, Any][] = [
    ['plain', M.MARCH_PLAIN],
    ['plain with the jump', { ...M.MARCH_PLAIN, jump: true }],
    ['calm', { ...M.MARCH_PLAIN, calm: true }],
    ['baked with the jump', { ...M.bakeVariantOf(3), jump: true }],
    ['baked and calm with the jump', { ...M.bakeVariantOf(3), calm: true, jump: true }],
  ];
  for (const [name, v] of rows) {
    const g = M.marchGraph(M.CLOUD_U, sources, M.LIGHT_READS_ALL, v);
    const one = fragmentOf(g.mesh, { into: target });
    const two = fragmentOf(g.mesh, { into: target });
    ok(one.length > 100_000 && one.includes('fn swgCloudDensity') && one.includes('fn swgCloudJumpWalk') === (v.jump === true) && two === one && loose(one) === 0, `the march, ${name}: built twice over one graph, the same text (${one.length} letters), every uniform it names its own`);
  }
}

// ---------------------------------------------------------------- 2. the computes
{
  const srcs = { noise: sources.noise, face, recipe: sources.recipe };
  const bake = M.bakeComputes(M.CLOUD_U, srcs);
  const rows: [string, Any][] = [...Object.keys(bake).map((k): [string, Any] => [`the light bake's ${k}`, bake[k]]), ["the clouds' shadow's check", M.sunCheckCompute(M.CLOUD_U, srcs)]];
  for (const [name, node] of rows) {
    const one = computeOf(node);
    const two = computeOf(node);
    ok(one.length > 5_000 && two === one && loose(one) === 0, `${name}: built twice, the same text (${one.length} letters)`);
  }
}

// ---------------------------------------------------------------- 3. the composites
{
  const { GPU_LIMITS } = await load('core/gpu/gpuLimits.ts');
  const { markMotionTarget } = await load('core/gpu/motion.ts');
  const { markSeeTarget } = await load('sky/air/airSee.ts');
  const { setCloudsOn } = await load('sky/clouds/cloudTune.ts');
  const scene = new THREE.RenderTarget(64, 36, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true, samples: 0, depthTexture: new THREE.DepthTexture(64, 36, THREE.FloatType), count: 4 });
  scene.texture.name = 'fx.scene';
  markMotionTarget(scene);
  markSeeTarget(scene);
  M.CLOUD_FACE.face = face;
  M.CLOUD_FACE.ready = () => true;
  setCloudsOn(true);
  const KINDS = ['compG', 'compSheetG', 'compGlowG', 'compSheetGlowG'] as const;
  const granted = GPU_LIMITS.maxSampledTexturesPerShaderStage;
  for (const limit of [32, 16]) {
    GPU_LIMITS.maxSampledTexturesPerShaderStage = limit;
    const pass = new M.GpuCloudPass(stand, scene);
    pass.materials();
    for (let i = 0; i < 2000 && !pass.compSheetGlowG; i++) await new Promise((r) => setTimeout(r, 1));
    const bound: Record<'shafts' | 'still', number[]> = { shafts: [], still: [] };
    for (const kind of KINDS) {
      for (const way of ['shafts', 'still'] as const) {
        const mesh = pass[kind][way].mesh;
        const one = fragmentOf(mesh);
        ok(one.length > 10_000 && fragmentOf(mesh) === one && loose(one) === 0, `the composite, ${mesh.material.name.replace('fx.gpu.clouds.', '')} ${way === 'shafts' ? 'with the light shafts' : 'without them'}, ${limit} pictures a stage: built twice, the same text (${one.length} letters)`);
        bound[way].push(picturesOf(one).length);
      }
    }
    ok(bound.shafts[3] === (limit === 32 ? M.COMPOSITE_MOST : 16) && bound.shafts.slice(0, 3).every((n, i) => n === bound.still[i] + 2 && n <= 16) && bound.still.every((n) => n <= 16), `on a device of ${limit} pictures a stage they bind ${bound.shafts.join(', ')} with the shafts and ${bound.still.join(', ')} without`);
    pass.dispose();
  }
  GPU_LIMITS.maxSampledTexturesPerShaderStage = granted;
  setCloudsOn(false);
}

// ---------------------------------------------------------------- 4. what the check would catch
{
  const { Fn, float, instanceIndex, storageTexture3D, uniform, ivec3, vec4 } = TSL as Any;
  const g = (v: number): Any => uniform(v).setGroup(TSL.renderGroup);
  const out = BAKE_PICTURES.densities;
  const program = (inside: boolean): Any => {
    const [a, b] = [g(1), g(2)];
    const make = (): Any => Fn(([x]: Any[]) => x.mul(b)).setLayout({ name: 'swgTwice', type: 'float', inputs: [{ name: 'x', type: 'float' }] });
    const outer = inside ? null : make();
    // (Its two reads of the uniforms stand in one order in the first build and in the other in the second, where the function's text is kept.)
    return Fn(() => {
      const f = outer ?? make();
      const v = f(float(instanceIndex)).add(a);
      storageTexture3D(out, ivec3(0, 0, 0), vec4(v, 0, 0, 0)).toWriteOnly().toStack();
    })().computeKernel([64]);
  };
  const bad = program(false);
  const [b1, b2] = [computeOf(bad), computeOf(bad)];
  ok(b1.includes('fn swgTwice') && b1 !== b2, 'a function made outside its program gives another text the second time: the check would catch it');
  const good = program(true);
  ok(computeOf(good) === computeOf(good), 'the same function made inside it gives the same');
}

console.warn = say;
console.log(`\n${checks} checks passed`);
process.exit(0);
