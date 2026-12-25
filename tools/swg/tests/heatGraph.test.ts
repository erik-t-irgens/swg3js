// The heat haze's three drawings (`src/core/gpu/gpuHeat.ts`) as the card is handed them, built into WGSL by three's own builder
// (`wgslBuild.ts`), and the pass that draws the last of them. Held here: that each builds and binds what `CHAIN_BINDS` says and no
// more, that a source is held against the scene and adds to what is there while hiding nothing, that the bend asks the depth both of
// the pixel and of the place it takes its colour from, that it runs only where something is hot and its strength is above nought,
// and where in the chain it stands.
//
// Run: node tools/swg/tests/heatGraph.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { tslLines, tslMakers, tslRun } from './tslRun.ts';
import { fragmentOf, picturesOf } from './wgslBuild.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
const at = (p: string): string => pathToFileURL(join(ROOT, 'src', p)).href;
const { GpuHeatHazePass, HEAT_NUMBERS, heatBendGraph, lavaHeatMaterial, plumeHeatMaterial } = await import(at('core/gpu/gpuHeat.ts'));
const { HeatFrame, HeatProduct, heatTuning } = await import(at('core/fx/heat.ts'));
const { HeatSources } = await import(at('world/heatSources.ts'));
const { FX_PASSES, FX_PRODUCTS } = await import(at('core/fxRegistry.ts'));

let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};

// --- 1: the two sources, over the product's own meshes ---------------------------------------------------------------------------
const frame = new HeatFrame();
const lava = lavaHeatMaterial(frame) as Any;
const plume = plumeHeatMaterial(frame) as Any;
const sources = new HeatSources();
const product = new HeatProduct(sources, frame, lava, plume, true);
for (const item of product.materials()) {
  const what = item.material === lava ? "the lava's" : "a plume's";
  const wgsl = fragmentOf(item.object, item.into);
  const bound = picturesOf(wgsl);
  ok(/@fragment/.test(wgsl) && !/undefined|NaN/.test(wgsl), `${what} heat builds (${wgsl.length} characters)`);
  ok(bound.length === 2 && bound.some((p) => p.type === 'texture_3d<f32>' && p.samples === 3) && bound.some((p) => p.type === 'texture_2d<f32>' && p.loads === 1), `${what}: the noise read three times and the half distance once`);
  ok(!/discard/.test(wgsl), `${what}: a pixel with no heat writes none; nothing is thrown away`);
  ok(item.material.blending === THREE.CustomBlending && item.material.blendSrc === THREE.OneFactor && item.material.blendDst === THREE.OneFactor && !item.material.depthTest && !item.material.depthWrite, `${what} heat is added to what is there`);
}
ok(plume.side === THREE.BackSide && lava.side === THREE.FrontSide, "a plume is drawn by its box's far walls, so once a pixel from outside and from within; lava from above alone");
{
  // The fade against what stands behind a plume, the graph's own line run as numbers: how much heat is left of a plume `long` metres long and so hot, with the thing behind it so many metres off.
  const line = tslLines(readFileSync(join(ROOT, 'src/core/gpu/gpuHeat.ts'), 'utf8'), ['much.assign(min(much, N.most)']).replace('much.assign(', 'return (');
  const k = tslMakers(false);
  const n = (v: Any): number => (typeof v === 'number' ? v : v.n[0]);
  const step = (a: Any, b: Any, x: Any): Any => { const t = Math.min(1, Math.max(0, (n(x) - n(a)) / (n(b) - n(a)))); return k.float(t * t * (3 - 2 * t)); };
  const left = (hot: number, long: number, behind: number): number => n(tslRun(line, { much: k.float(hot), long: { x: k.float(long) }, N: HEAT_NUMBERS, depth: null, z: k.float(100), sceneAt: () => k.float(100 + behind), min: (a: Any, b: Any) => k.float(Math.min(n(a), n(b))), max: (a: Any, b: Any) => k.float(Math.max(n(a), n(b))), smoothstep: step }));
  ok(left(8, 13, 500) === HEAT_NUMBERS.most && left(1.2, 13, 500) === 1.2, 'the land far behind a plume is bent by all of its heat, and never by more than a pixel is ever bent');
  // The bend takes its colour only from where the heat is at least half: under that a thing is left whole.
  ok(left(8, 13, 4) < 0.5 && left(8, 13, 0) === 0 && left(8, 0.5, 0.5) === HEAT_NUMBERS.most, `the ship's own metal close behind it is left whole, however hot it burns (${left(8, 13, 4).toFixed(2)} of ${HEAT_NUMBERS.most}, 4 m behind a plume of 13)`);
}

{
  // The lava's noise lies still on the world, far from its middle too: the graph's own lines in single floats, from the camera's own space and what
  // the product hands over, against the place itself in doubles.
  const lines = `${tslLines(readFileSync(join(ROOT, 'src/core/gpu/gpuHeat.ts'), 'utf8'), ['const off = vec4(positionView, 0)', 'const at = vec3(off.x'])}\nreturn at;`;
  const k = tslMakers(true);
  const rows = (v: Any): Any => ({ mul: (m: THREE.Matrix4) => ({ xyz: k.vec3(...[0, 1, 2].map((c) => v.n[0] * m.elements[c * 4] + v.n[1] * m.elements[c * 4 + 1] + v.n[2] * m.elements[c * 4 + 2])) }) });
  const eyes = new THREE.PerspectiveCamera();
  const asked = new HeatProduct(new HeatSources(), frame, lava, plume, true) as Any;
  asked.gather = () => true;
  const quiet = { setRenderTarget() {}, getClearColor() {}, getClearAlpha: () => 1, setClearColor() {}, clear() {}, render() {} };
  let worst = 0;
  for (const [x, z, yaw, pitch] of [[0, 0, 0, 0], [6100.37, -7950.81, 2.1, -0.6], [-7411.9, 5003.2, -0.7, 0.3], [-3, 8, 3, -1.2]]) {
    eyes.position.set(x, 31, z);
    eyes.rotation.set(pitch, yaw, 0, 'YXZ');
    eyes.updateMatrixWorld(true);
    asked.render({ frame: 1, time: 0, renderer: quiet, camera: eyes, cameraPos: eyes.position, tanHalfFov: { x: 1, y: 1 }, height: 1080, products: { linearDepthHalf: null } });
    for (const [dx, dz] of [[4, -7], [-40.3, 22.7], [60, 1]]) {
      const p = new THREE.Vector3(x + dx, 2, z + dz);
      const v = p.clone().applyMatrix4(eyes.matrixWorldInverse);
      const got = tslRun(lines, { ...k, vec4: rows, positionView: k.vec3(v.x, v.y, v.z), cameraViewMatrix: eyes.matrixWorldInverse, N: HEAT_NUMBERS, eye: k.vec3(frame.eye.x, frame.eye.y, 0), turns: k.vec3(0, 0, 0) }) as Any;
      for (const [is, was] of [[got.n[0], p.x * HEAT_NUMBERS.lavaNoise], [got.n[1], p.z * HEAT_NUMBERS.lavaNoise]]) worst = Math.max(worst, Math.abs(is - was - Math.round(is - was)));
    }
  }
  ok(worst < 1e-5, `the lava's noise lies still on the world however far out and whichever way the eye looks (at the worst ${worst.toExponential(1)} of a turn out)`);
  asked.dispose();
}

// --- 2: the bend -----------------------------------------------------------------------------------------------------------------
const depth = new THREE.DepthTexture(64, 64, THREE.FloatType);
for (const reversed of [true, false]) {
  const g = heatBendGraph({ input: { value: null }, heat: { value: null }, depth, reversed, scene: new THREE.Vector4(0.05, 9000, 64, 64), how: new THREE.Vector4(0.01, 1, 0, 0) });
  const wgsl = fragmentOf(g.mesh);
  const bound = picturesOf(wgsl);
  const loads = bound.find((p) => /depth/.test(p.type));
  ok(bound.length === g.textures && g.textures === 3 && !/undefined|NaN/.test(wgsl), `the bend builds with its three pictures (${wgsl.length} characters)`);
  ok(loads?.loads === 10 && bound.filter((p) => p !== loads).every((p) => p.samples === 2), 'the picture and the heat are read at the pixel and at the place it takes from, the depth in five places of each');
  ok(/\bmax\(/.test(wgsl) === reversed, `the nearest of the five is the ${reversed ? 'greatest' : 'least'} depth`);
}

// --- 3: the pass -----------------------------------------------------------------------------------------------------------------
{
  const pass = new GpuHeatHazePass(product, depth, true);
  const hot = { any: false, asked: 0 };
  product.gather = () => (hot.asked++, hot.any);
  const ctx = { frame: 7, settings: { heatHazeStrength: 1 }, near: 0.05, far: 9000, width: 1920, height: 1080, products: { heat: new THREE.Texture() } } as Any;
  ok(!pass.enabled(ctx), 'with nothing hot in sight the pass does not run');
  hot.any = true;
  ok(pass.enabled(ctx) && pass.needs(ctx).join() === 'heat', 'with something hot it runs, and asks for the heat alone');
  ctx.settings.heatHazeStrength = 0;
  hot.asked = 0;
  ok(!pass.enabled(ctx) && hot.asked === 0 && pass.reason({ ...ctx, frame: 8 }) === 'strength 0', 'with its strength at nought nothing is even looked for, and it says so');
  ctx.settings.heatHazeStrength = 2;
  pass.prepare(ctx);
  const how = (pass as Any).u.how as THREE.Vector4;
  ok(how.x === HEAT_NUMBERS.bend * 2 && how.y === 1 && how.z === 0 && how.w === 0, "it bends by the Graphics page's strength, and leaves alone what is nearer than the heat");
  heatTuning.gate = false;
  pass.prepare(ctx);
  ok(how.y === 0, "the console's gate switch reaches it");
  heatTuning.gate = true;
  const items = pass.materials();
  ok(items.length === 1 && items[0].where === 'target' && items[0].object.material === items[0].material, 'its program is made with the others of the chain');
}

// --- 4: where it stands ----------------------------------------------------------------------------------------------------------
{
  const row = (id: string) => FX_PASSES.findIndex((p: { id: string }) => p.id === id);
  const me = row('heatHaze');
  ok(['ssao', 'haze', 'godRays', 'taa'].every((id) => row(id) < me) && me < row('depthOfField') && me < row('motionBlur'), 'hot air bends the finished air and clouds, and after the smoothing over frames; the lens comes after it');
  ok(FX_PASSES[me].needs.join() === 'heat' && FX_PRODUCTS.find((p: { id: string }) => p.id === 'heat').needs.join() === 'linearDepthHalf', 'it needs the heat, and the heat the half distances');
  const chain = readFileSync(join(ROOT, 'src', 'core', 'gpu', 'gpuChainPasses.ts'), 'utf8');
  ok(/if \(deps\.heat\) installHeatHaze\(fx, deps\.heat, renderer\);/.test(chain) && /\['heatHaze', null\]/.test(chain), 'and it is put on the chain with the others');
}

product.dispose();
console.log(`\nheatGraph: ${checks} checks passed`);
