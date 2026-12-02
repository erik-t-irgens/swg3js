// His recipe's frame makes nothing (the overnight experiment of 2 December): the pass's frame as the chain runs it (`enabled`,
// `prepare`, `render` over a stand-in renderer that draws nothing) with his recipe switched on and drawn, its numbers written
// each frame (`writeRecipeFrame`: the offsets from the camera and each layer's drift in doubles, the layers' types, the dials and
// the weather's slides), his weather map rewritten each frame while it is on, the camera turning and moving a thousand km from the
// world's middle, the drift and the wind aloft running on (the shared seconds held: below), flight mode in and out and a cut now and then, his
// weather switched on and off every thousand frames. Each the least of three clean windows of 60,000 frames. Not a test itself:
// `cloudRecipeAlloc.test.ts` runs it in twelve processes (`node --expose-gc --allow-natives-syntax`).
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import * as THREE from 'three';
import { AIR } from '../../../src/sky/air/airApi.ts';
import { markSeeTarget } from '../../../src/sky/air/airSee.ts';
import { markMotionTarget } from '../../../src/core/gpu/motion.ts';
import { CLOUD_FACE, GpuCloudPass, recipeAsk } from '../../../src/sky/clouds/cloudMarch.ts';
import { CLOUD_FEED, CLOUD_FLIGHT, setCloudsOn } from '../../../src/sky/clouds/cloudTune.ts';
import { RECIPE_TUNE, tuneRecipe } from '../../../src/sky/clouds/cloudRecipe.ts';
import { RECIPE_NOISE_STATS } from '../../../src/sky/clouds/cloudRecipeGpu.ts';
import { GpuTaaPass } from '../../../src/core/gpu/taa/taaPass.ts';
import { CLOUD_LAYER_MAX, CLOUD_STACK_FLOATS, newCloudLayer, newStackFrame, packStack } from '../../../src/sky/clouds/cloudLayers.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));

const depth = new THREE.DepthTexture(64, 36, THREE.FloatType);
const target = new THREE.RenderTarget(64, 36, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true, samples: 0, depthTexture: depth, count: 3 });
target.texture.name = 'fx.scene';
markMotionTarget(target);
markSeeTarget(target);
AIR.tables = { nodes: {}, ready: true } as Any;
AIR.frame.on = true;
CLOUD_FACE.face = { sample() {}, weights() {}, slot() {}, typeSlot() {}, frame: null, band() {} } as Any;
CLOUD_FACE.ready = () => true;
// The stand-in renderer counts the recipe's march drawn (its mesh is not ours).
const drawn = new Float64Array(2);
let oursMesh: Any = null;
const r: Any = {
  reversedDepthBuffer: true,
  getRenderTarget: () => null,
  setRenderTarget() {},
  render(mesh: Any) {
    if (mesh.material && mesh.material.name === 'fx.gpu.clouds.march') {
      if (oursMesh === null) oursMesh = mesh;
      if (mesh !== oursMesh) drawn[0] += 1;
    }
  },
  compileAsync: () => Promise.resolve(),
  compileComputeAsync: () => Promise.resolve(),
  compute() {},
  copyTextureToTexture() {},
};
const pass = new GpuCloudPass(r, target);
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
camera.matrixWorld.elements[0] = 0.5;
camera.matrixWorld.elements[2] = 0.5;
camera.matrixWorld.elements[8] = 0.5;
camera.matrixWorld.elements[10] = 0.5;
camera.position.set(1_234_567.5, 40.5, -2_345_678.5);
const ctx: Any = { renderer: r, near: 0.05, far: 9000.5, space: false, cameraUnderwater: false, cameraSubmerged: false, frame: 0, tanHalfFov: new THREE.Vector2(1.1, 0.6), camera, dt: 0.0166, cameraCut: false };
const taa = new GpuTaaPass(r, target, { smoothing: 1 } as Any);
const input: Any = { width: 64, height: 36, texture: new THREE.Texture() };
const output: Any = { width: 64, height: 36, texture: new THREE.Texture() };

const layers = [newCloudLayer('cumulus'), newCloudLayer('cirrus'), newCloudLayer('stratocumulus')];
layers[2].types = ['stratocumulus', 'cumulus'];
layers[2].shares = [0.5, 0.5];
const stack = new Float32Array(CLOUD_STACK_FLOATS);
const n = packStack(layers, newStackFrame(), stack);
const drift = new Float64Array(CLOUD_LAYER_MAX * 4);
CLOUD_FEED.stack = stack;
CLOUD_FEED.count = n;
CLOUD_FEED.drift = drift;
CLOUD_FEED.layers = layers;
CLOUD_FEED.version = 1;
const inBand = (stack[0] + stack[1]) / 2 + 0.5;
// The shared seconds held at a whole number a year in (the recipe's rise reads them every frame, through the feed's record, never
// across a call). Held whole, as the march's own suite holds them at nought: with them a fraction, moving or not, OUR frame
// (dadaa94's, the recipe off) makes 16 bytes a frame (962,304 over a window with the recipe off and the same with it on), a
// finding of ours reported beside this wave, so the recipe's own lines are what this measures.
CLOUD_FEED.seconds = 31_536_000;
const st = new Float64Array(4);

function frame(): void {
  st[0] += 1;
  const a = st[0] * 0.003;
  const e = camera.matrixWorld.elements;
  const c = Math.cos(a);
  const s = Math.sin(a);
  e[0] = c;
  e[2] = -s;
  e[8] = s;
  e[10] = c;
  camera.position.x += 0.75;
  camera.position.z -= 0.25;
  drift[0] += 3.5;
  drift[1] -= 1.25;
  drift[4] += 7.5;
  CLOUD_FEED.aloft[0] += 4.25;
  CLOUD_FEED.aloft[1] -= 2.5;
  ctx.frame = st[0];
  const k = st[0] % 600;
  CLOUD_FLIGHT.ship = k < 300;
  camera.position.y = k < 300 ? inBand : 40.5;
  ctx.cameraCut = st[0] % 500 === 0;
  // His weather on and off every thousand frames (its map's compute dispatched while it is on).
  RECIPE_TUNE.weather = st[0] % 2000 < 1000 ? 1 : 0;
  if (pass.enabled(ctx)) {
    pass.prepare(ctx);
    pass.render(ctx, input, output);
  }
  taa.prepare(ctx);
}
function frames(k: number): void {
  for (let i = 0; i < k; i++) frame();
}
try {
  new Function('f', '%NeverOptimizeFunction(f)')(frames);
} catch {
  // Without the flag the loop is left to the compiler.
}
const N = 60_000;
async function measure(warm: number): Promise<{ made: number; scavenges: number }> {
  frames(warm);
  let best = { made: Infinity, scavenges: Infinity };
  for (let attempt = 0; attempt < 3; attempt++) {
    frames(2000);
    for (let i = 0; i < 10; i++) await tick();
    (globalThis as unknown as { gc: (o?: { type: string }) => void }).gc({ type: 'minor' });
    await tick();
    await tick();
    await tick();
    scavenges = 0;
    const before = young();
    frames(N);
    const made = young() - before;
    await tick();
    if (scavenges < best.scavenges || (scavenges === best.scavenges && made < best.made)) best = { made, scavenges };
    if (best.scavenges === 0 && best.made <= 0) break;
  }
  return best;
}
// The clouds on, then his recipe switched on (no curtain in node: prepared off the frame, its stand-in compiles answered, his
// noise baked), then the drawing frames.
setCloudsOn(true);
for (let i = 0; i < 40; i++) {
  frame();
  await tick();
}
tuneRecipe({ on: 1 });
recipeAsk();
for (let i = 0; i < 40; i++) {
  frame();
  await tick();
}
const ready = pass.recipeReady();
const on = await measure(20_000);
console.log(JSON.stringify({ frames: N, onMade: on.made, onScavenges: on.scavenges, ready, recipeDrawn: drawn[0], weather: RECIPE_NOISE_STATS.weatherDispatches }));
process.exit(0);
