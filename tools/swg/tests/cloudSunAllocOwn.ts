// Row 24a's item 8: the clouds' shadow's frame makes nothing. The light bake's harness (`cloudBakeAllocOwn.ts`: the pass's frame as the
// chain runs it over a stand-in renderer, the bake on and its computes landed, the camera turning and moving a thousand km from the
// world's middle, the drift, the shared seconds a moving fraction, flight mode in and out, a cut now and then, the cut's dials) with the
// clouds' shadow from the map (every frame its source chosen, its rows dispatched, its uniforms written, a cut now and then), the
// first ten thousand of every fifty thousand frames from the bake (the map standing in after each cut), the sun's own frame before
// each (`cloudSunHold`, the uniforms moved onto the frame's camera), the clouds left undrawn a frame now and then (the hold standing every reader down), and the call-free twin
// asked at four points a frame over pictures of known depths (`cloudSunNum`). Each the least of three clean windows of 60,000 frames.
// Not a test itself:
// `cloudSunAlloc.test.ts` runs it in twelve processes (`node --expose-gc --allow-natives-syntax`).
import { GPU_LIMITS } from '../../../src/core/gpu/gpuLimits.ts';
import { BAKE_STATS } from '../../../src/sky/clouds/cloudBakeGpu.ts';
import { tuneSheets } from '../../../src/sky/clouds/cloudSheets.ts';
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import * as THREE from 'three';
import { AIR } from '../../../src/sky/air/airApi.ts';
import { markSeeTarget } from '../../../src/sky/air/airSee.ts';
import { markMotionTarget } from '../../../src/core/gpu/motion.ts';
import { CLOUD_FACE, CLOUD_MARCH_STATS, GpuCloudPass } from '../../../src/sky/clouds/cloudMarch.ts';
import { CLOUD_FEED, CLOUD_FLIGHT, CLOUD_TUNE, setCloudsOn } from '../../../src/sky/clouds/cloudTune.ts';
import { RECIPE_TUNE } from '../../../src/sky/clouds/cloudRecipe.ts';
import { RECIPE_NOISE_STATS } from '../../../src/sky/clouds/cloudRecipeGpu.ts';
import { GpuTaaPass } from '../../../src/core/gpu/taa/taaPass.ts';
import { CLOUD_LAYER_MAX, CLOUD_STACK_FLOATS, newCloudLayer, newStackFrame, packStack } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_SCALE } from '../../../src/sky/clouds/cloudScale.ts';
import { BAKE_N, BAKE_R } from '../../../src/sky/clouds/cloudBake.ts';
import { CLOUD_SHADOW_TUNE, SUN_CAM, SUN_MAP, SUN_OUT, SUN_TWIN, SUN_TWIN_IN, SUN_TWIN_OUT, cloudSunHold, cloudSunNum } from '../../../src/sky/clouds/cloudSun.ts';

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
CLOUD_FACE.face = { sample() {}, sampleProfile() {}, sampleCut() {}, cutPair() {}, cutCover() {}, weights() {}, slot() {}, typeSlot() {}, frame: null, band() {}, ringOff() {}, jumpBound() {} } as Any;
CLOUD_FACE.ready = () => true;
GPU_LIMITS.maxSampledTexturesPerShaderStage = 32;
// On to start (his choice); this harness is the bake's, so it holds it on whatever the start.
CLOUD_TUNE.lightBake = 1;
// The clouds' shadow from the map (its every branch), the bake now and then; the twin's pictures of known depths.
CLOUD_SHADOW_TUNE.from = 2;
SUN_TWIN.bake = new Float32Array(BAKE_N * BAKE_N * BAKE_R.depth * 4).fill(0.25);
SUN_TWIN.map = new Float32Array(SUN_MAP.n * SUN_MAP.n * 4).fill(0.5);
const r: Any = { reversedDepthBuffer: true, getRenderTarget: () => null, setRenderTarget() {}, render() {}, compileAsync: () => Promise.resolve(), compileComputeAsync: () => Promise.resolve(), compute() {}, copyTextureToTexture() {} };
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

// Step 2's part A: the clouds' one scale at a fraction about a ground (the cut's writer folds it into every tile, metre and
// offset): a whole scale could hide a number made where a fraction is written, as whole seconds once hid one.
CLOUD_SCALE[0] = 0.73;
// Step 2's part B: sheets moved (situations' changes on cumulus and stratocumulus: a size, a lean, a stretch in the base, Raining's,
// the air's), so the frame's blend, the slow strengths and the rain's per-place Carving run their moved branches with the strengths
// live (its fix: the stretch a base's alone, a windy size and lean through the slow strengths).
// Step 3's part 4: and cumulonimbus's Growing and Dying (the storm block's two life vectors written with their moved branches).
tuneSheets({ cumulus: { base: { erodeLow: 0.33, stretch: 0.4 }, evening: { erodeLow: 0.2, erodeHigh: 0.15, shapeTile: -2000 }, afternoon: { to: -0.1 }, windy: { lean: 0.3, shapeTile: -1500 }, raining: { density: 0.3 } }, stratocumulus: { humid: { density: 0.2, detailTile: 300 }, afterRain: { erodeHigh: -0.1 }, morning: { curlReach: 20 } }, cumulonimbus: { growing: { erodeLow: 0.1 }, dying: { erodeLow: 0.05, erodeHigh: 0.3, density: -0.3 } } });
CLOUD_SCALE[1] = 12.5;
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
// The shared seconds a fraction a year in, moving by the frame's own fraction, as the game's are.
CLOUD_FEED.seconds = 31_536_000.375;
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
  // (Faster than the recipe's walk, so both grids' cells are crossed and their edges handed over within a window.)
  camera.position.x += 7.75;
  camera.position.z -= 2.25;
  drift[0] += 3.5;
  drift[1] -= 1.25;
  drift[4] += 7.5;
  st[1] += 0.0166;
  CLOUD_FEED.seconds = 31_536_000.375 + st[1];
  ctx.frame = st[0];
  const k = st[0] % 600;
  CLOUD_FLIGHT.ship = k < 300;
  camera.position.y = k < 300 ? inBand : 40.5;
  ctx.cameraCut = st[0] % 500 === 0;
  // The cut's dials moved every thousand frames, between two sets of constants.
  if (st[0] % 1000 === 0) {
    if (st[0] % 2000 === 0) {
      RECIPE_TUNE.heapsDraw = 0.25;
      RECIPE_TUNE.groupsGather = 0.5;
      RECIPE_TUNE.towersRaise = 0.5;
      RECIPE_TUNE.baseFromMap = 0.25;
      RECIPE_TUNE.wetThickens = 1.25;
      RECIPE_TUNE.cumulusFrom = 0.35;
    } else {
      RECIPE_TUNE.heapsDraw = 0;
      RECIPE_TUNE.groupsGather = 0;
      RECIPE_TUNE.towersRaise = 1;
      RECIPE_TUNE.baseFromMap = 1;
      RECIPE_TUNE.wetThickens = 0.5;
      RECIPE_TUNE.cumulusFrom = 0.2;
    }
  }
  CLOUD_SHADOW_TUNE.from = st[0] % 50_000 < 10_000 ? 1 : 2;
  // (The sun's frame moves the uniforms onto this frame's camera, which moved since the clouds wrote them.)
  SUN_CAM[0] = camera.position.x;
  SUN_CAM[1] = camera.position.y;
  SUN_CAM[2] = camera.position.z;
  cloudSunHold();
  // (A frame in 700 the clouds draw nothing: the sun's next frame stands the shadow down.)
  if (st[0] % 700 !== 0 && pass.enabled(ctx)) {
    pass.prepare(ctx);
    pass.render(ctx, input, output);
  }
  for (let q = 0; q < 4; q++) {
    // (The last point past the map's 16 km, where the bake's grids take over from it.)
    SUN_TWIN_IN[0] = camera.position.x * 0.001 + q * 6000.5;
    SUN_TWIN_IN[1] = 0.5 - q;
    SUN_TWIN_IN[2] = q * 1500.25;
    SUN_TWIN_IN[3] = 40.5 + q * 600;
    cloudSunNum();
    st[2] += SUN_TWIN_OUT[0];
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
/** Re-bakes walked between the windows (the dilation moved, the frames run until the noise is whole again). */
const rebakes = new Float64Array(1);
async function measure(warm: number): Promise<{ made: number; scavenges: number }> {
  frames(warm);
  let best = { made: Infinity, scavenges: Infinity };
  for (let attempt = 0; attempt < 3; attempt++) {
    // Between the windows: the dilation moved (behind the loading screen in the game) and baked again a slab a frame.
    RECIPE_TUNE.dilate = attempt % 2 === 0 ? 0.35 : 0.3;
    const b0 = RECIPE_NOISE_STATS.bakes;
    frames(2000);
    if (RECIPE_NOISE_STATS.bakes > b0) rebakes[0] += 1;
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
// The clouds on: the build asked, its stand-in compiles answered, both noises baked a slab a frame, then the drawing frames.
setCloudsOn(true);
for (let i = 0; i < 80; i++) {
  frame();
  await tick();
}
// (Row 24a's item 7: the calm twins are made from a timer, outside the frame, and the march lands once they have compiled too: frames
// on with a timer's turn between them until it draws.)
for (let i = 0; i < 400 && !pass.drewLast; i++) {
  frame();
  await new Promise((done) => setTimeout(done, 1));
}
const ready = pass.recipeReady();
const drawn0 = CLOUD_MARCH_STATS.drawn;
const on = await measure(20_000);
console.log(JSON.stringify({ frames: N, onMade: on.made, onScavenges: on.scavenges, ready, drawn: CLOUD_MARCH_STATS.drawn - drawn0, rebakes: rebakes[0], bake: { ...BAKE_STATS }, shadow: { bake: SUN_OUT[5], map: SUN_OUT[6], none: SUN_OUT[7], cuts: SUN_OUT[9], sweeps: SUN_OUT[10], held: SUN_OUT[11] } }));
process.exit(0);
