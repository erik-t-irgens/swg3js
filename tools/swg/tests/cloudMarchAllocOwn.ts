// The clouds' march makes nothing a frame (the GPU port's pass 3, wave 1, maker V): the pass's frame as the chain runs it
// (`enabled`, `prepare`, `render` over a stand-in renderer that draws nothing), its camera turning and moving a thousand km
// from the world's middle, the stack's feed moving its drift, and the world's storm fade and the sheets' word beside it
// (`stormFadeOf`, `cloudsMarching`); and with the switch off, the pass's `enabled` alone (the base frame's whole cost of it);
// and the give-way's ladder walked down and up by its own load, the picture's size moving with it. Each the least of three clean
// windows of 60,000 frames. Not a test itself: `cloudMarchAlloc.test.ts` runs it in twelve processes
// (`node --expose-gc --allow-natives-syntax`), and in two more with a leak planted below the ladder's top (`leak` its one word).
import { tuneSheets } from '../../../src/sky/clouds/cloudSheets.ts';
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import * as THREE from 'three';
import { AIR } from '../../../src/sky/air/airApi.ts';
import { markSeeTarget } from '../../../src/sky/air/airSee.ts';
import { markMotionTarget } from '../../../src/core/gpu/motion.ts';
import { DYN_CLOCK, DYN_IN, DYN_STATE, DYN_TUNE, tuneDyn } from '../../../src/sky/clouds/cloudDyn.ts';
import { withFault } from './atBase.ts';
import { CLOUD_FEED, cloudsMarching, setCloudsOn, stormFadeOf } from '../../../src/sky/clouds/cloudTune.ts';
import { standAtQuality } from '../../../src/ui/qualityStarts.ts';
import { GpuTaaPass } from '../../../src/core/gpu/taa/taaPass.ts';
import { CLOUD_REUSE_STATS, CLOUD_RU } from '../../../src/sky/clouds/cloudResolve.ts';
import { CLOUD_LAYER_MAX, CLOUD_STACK_FLOATS, newCloudLayer, newStackFrame, packStack } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_SCALE } from '../../../src/sky/clouds/cloudScale.ts';
// (The density model was once switched both ways inside the windows; one model is drawn since the shape rebuild's step 2, its
// dials, frames and curves written every frame.)

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

// ('leak': the pass with a fault planted, the share of a rung below the top handed over in a list, which the ladder's window alone must show.)
const MARCH = 'src/sky/clouds/cloudMarch.ts';
const RUNG = 'traceSizeAt(w, h, this.share, size);';
const { CLOUD_FACE, CLOUD_MARCH_STATS, GpuCloudPass } = process.argv[2] === 'leak' ? await withFault<typeof import('../../../src/sky/clouds/cloudMarch.ts')>(MARCH, RUNG, `${RUNG}\n      (globalThis as unknown as { rung: number[] }).rung = [DYN_STATE.trace];`) : await import('../../../src/sky/clouds/cloudMarch.ts');

let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));

// The scene target with its layer; the air's tables and the map's face as the graphs' makers read them at their build.
const depth = new THREE.DepthTexture(64, 36, THREE.FloatType);
const target = new THREE.RenderTarget(64, 36, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true, samples: 0, depthTexture: depth, count: 3 });
target.texture.name = 'fx.scene';
markMotionTarget(target);
markSeeTarget(target);
AIR.tables = { nodes: {}, ready: true } as Any;
AIR.frame.on = true;
CLOUD_FACE.face = { sample() {}, sampleProfile() {}, cutPair() {}, cutCover() {}, weights() {}, slot() {}, typeSlot() {}, frame: null, band() {} } as Any;
CLOUD_FACE.ready = () => true;
const r: Any = { reversedDepthBuffer: true, getRenderTarget: () => null, setRenderTarget() {}, render() {}, compileAsync: () => Promise.resolve(), compileComputeAsync: () => Promise.resolve(), compute() {}, copyTextureToTexture() {} };
const pass = new GpuCloudPass(r, target);
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
camera.matrixWorld.elements[0] = 0.5;
camera.matrixWorld.elements[2] = 0.5;
camera.matrixWorld.elements[8] = 0.5;
camera.matrixWorld.elements[10] = 0.5;
camera.position.set(1_234_567.5, 40.5, -2_345_678.5);
// Pass 3, wave 2 (maker T): the frame's seconds and its cut, and an edge smoothing drawing (so the clouds lay their motion and
// the smoothing reads it), as the chain hands them.
const ctx: Any = { renderer: r, near: 0.05, far: 9000.5, space: false, cameraUnderwater: false, cameraSubmerged: false, frame: 0, tanHalfFov: new THREE.Vector2(1.1, 0.6), camera, dt: 0.0166, cameraCut: false };
const taa = new GpuTaaPass(r, target, { smoothing: 1 } as Any);
const input: Any = { width: 64, height: 36, texture: new THREE.Texture() };
const output: Any = { width: 64, height: 36, texture: new THREE.Texture() };

// Step 2's part A: the clouds' one scale at a fraction about a ground (every writer of the pass folds it in): a whole scale could
// hide a number made where a fraction is written, as whole seconds once hid one.
CLOUD_SCALE[0] = 0.73;
// Step 2's part B: sheets moved (situations' changes on cumulus and stratocumulus: a size, a lean, a stretch in the base, Raining's,
// the air's), so the frame's blend, the slow strengths and the rain's per-place Carving run their moved branches with the strengths
// live (its fix: the stretch a base's alone, a windy size and lean through the slow strengths).
// Step 3's part 4: and cumulonimbus's Growing and Dying (the storm block's two life vectors written with their moved branches).
tuneSheets({ cumulus: { base: { erodeLow: 0.33, stretch: 0.4 }, evening: { erodeLow: 0.2, erodeHigh: 0.15, shapeTile: -2000 }, afternoon: { to: -0.1 }, windy: { lean: 0.3, shapeTile: -1500 }, raining: { density: 0.3 } }, stratocumulus: { humid: { density: 0.2, detailTile: 300 }, afterRain: { erodeHigh: -0.1 }, morning: { curlReach: 20 } }, cumulonimbus: { growing: { erodeLow: 0.1 }, dying: { erodeLow: 0.05, erodeHigh: 0.3, density: -0.3 } } });
CLOUD_SCALE[1] = 12.5;
// The feed as the map's maker writes it: a packed stack of three layers, their full drift moving every frame.
const layers = [newCloudLayer('cumulus'), newCloudLayer('cirrus'), newCloudLayer('stratocumulus')];
layers[2].types = ['stratocumulus', 'cumulus'];
layers[2].shares = [0.5, 0.5];
const stack = new Float32Array(CLOUD_STACK_FLOATS);
const f = newStackFrame();
const n = packStack(layers, f, stack);
const drift = new Float64Array(CLOUD_LAYER_MAX * 4);
CLOUD_FEED.stack = stack;
CLOUD_FEED.count = n;
CLOUD_FEED.drift = drift;
CLOUD_FEED.layers = layers;
CLOUD_FEED.version = 1;
/** Pass 3, wave 2 (maker T): the middle of the first layer's band, where a ship flies. */
const inBand = (stack[0] + stack[1]) / 2 + 0.5;
const fade ={ overcast: 0.5, dust: 0.25, kept: 0.5, sheets: 0.5 };
const st = new Float64Array(4);
// The shared seconds a fraction a year in and moving by the frame's own fraction, as the game's always are (the one model's fix:
// held at nought here before, the 16 bytes a frame `writeEvolve`'s seconds made across its call went unseen).
CLOUD_FEED.seconds = 31_536_000.375;

/**
 * The give-way's own load, for its window: the frame's interval and the main thread's time over sixteen stretches of 256 frames, a calm (the
 * clouds come back up), a stretch over the target (down a rung at a time), a panic, the main thread's own; none while `load` is off, the
 * frame's numbers then their starts, under the target. Written against an aim of 60 frames a second, set as a slider sets it.
 */
tuneDyn({ fps: 60 });
const IV = new Float64Array([10.5, 25.5, 25.5, 10.5, 10.5, 10.5, 10.5, 40.5, 10.5, 10.5, 25.5, 10.5, 10.5, 25.5, 10.5, 10.5]);
const MN = new Float64Array([3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 22.5, 3.5, 3.5, 3.5, 3.5, 3.5]);
let load = false;
/**
 * The ladder's window's frames whose picture was not the size of the one before (`CLOUD_RU.pt.z` against `ct.x`), and of those how many
 * began the history again (the frames the ship jumps into the band or out of it left out: a jump begins it whatever the size).
 */
let sized = 0;
let begun = 0;

/** One frame: the camera turned and moved, the drift moved, the fade and the sheets' word, the pass as the chain runs it. */
function frame(): void {
  st[0] += 1;
  if (load) {
    const at = (st[0] >> 8) & 15;
    DYN_IN.interval = IV[at];
    DYN_IN.main = MN[at];
  }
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
  st[1] += 0.0166;
  CLOUD_FEED.seconds = 31_536_000.375 + st[1];
  ctx.frame = st[0];
  fade.kept = stormFadeOf(fade.overcast, fade.dust, 0, cloudsMarching());
  fade.sheets = cloudsMarching() ? 0 : 1;
  // Pass 3, wave 2 (maker T): a ship flown into the low layer's band and out again every 300 frames, and a cut every 500 (the
  // history's reset). The ship's camera in the band is drawn as on foot.
  const k = st[0] % 600;
  camera.position.y = k < 300 ? inBand : 40.5;
  // (Flights and ground both take the most steps.)
  ctx.cameraCut = st[0] % 500 === 0;
  // Small fixes 2, item 4: the camera under water half of every 900 frames (the clouds draw on, the composite's lane written).
  ctx.cameraSubmerged = st[0] % 900 < 450;
  if (pass.enabled(ctx)) {
    pass.prepare(ctx);
    pass.render(ctx, input, output);
    if (load && CLOUD_RU.pt.z !== CLOUD_RU.ct.x) {
      sized++;
      if (CLOUD_RU.ru.z > 0.5 && k % 300 !== 0) begun++;
    }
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
/** The least of three clean windows of `N` frames, after a warm of `warm`. */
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
    // (The observer is told of a collection some turns after it.)
    for (let i = 0; i < 10; i++) await tick();
    if (scavenges < best.scavenges || (scavenges === best.scavenges && made < best.made)) best = { made, scavenges };
    if (best.scavenges === 0 && best.made <= 0) break;
  }
  return best;
}
// ('cards', `cloudCardsAlloc.test.ts`'s: the pass with the far storms' cards on, one laid and one for ever being made, a piece of it and the laying in every frame.)
if (process.argv[2] === 'cards') {
  const K = await import('../../../src/sky/clouds/cloudCards.ts');
  K.CARD_TUNE.on = 1;
  K.CARD_NOW[1] = 64_000.5;
  K.CARD_NOW[2] = 80_000.5;
  setCloudsOn(true);
  for (let i = 0; i < 400 && !(pass.drewLast && K.CARD_ASK.can); i++) {
    frame();
    await new Promise((done) => setTimeout(done, 1));
  }
  // (A card's numbers as the run begins one, its rows more than any window draws.)
  for (const o of [0, K.CARD_MAKING]) for (let i = 0; i < K.CARD_FLOATS; i++) K.CARDS[o + i] = 0.25 + i;
  K.CARDS[0] = 2;
  K.CARDS[K.K_LAYER] = 0;
  K.CARDS[K.CARD_MAKING] = 1;
  K.CARDS[K.CARD_MAKING + K.K_LAYER] = 0;
  K.CARDS[K.CARD_MAKING + K.K_W] = 500;
  K.CARDS[K.CARD_MAKING + K.K_H] = 1e8;
  K.CARDS[K.CARD_MAKING + K.K_ROWS] = 0;
  K.CARDS[K.CARD_MAKING + K.K_COLS] = 0;
  let drawnPieces = 0;
  let laid = 0;
  const [render, compute] = [r.render, r.compute];
  const G = (pass as unknown as { cardsG: { program: { mesh: unknown }; lay: unknown } }).cardsG;
  r.render = (m: unknown): void => {
    if (m === G.program.mesh) drawnPieces++;
  };
  r.compute = (c: unknown): void => {
    if (c === G.lay) laid++;
  };
  frame();
  const seen = drawnPieces === 1 && laid === 1 && K.CARD_NOW[0] === 1;
  r.render = render;
  r.compute = compute;
  const got = await measure(20_000);
  console.log(JSON.stringify({ frames: N, made: got.made, scavenges: got.scavenges, seen, rows: K.CARDS[K.CARD_MAKING + K.K_ROWS] }));
  process.exit(0);
}
// Off first: the base frame's share of the pass (its `enabled` answering no).
setCloudsOn(false);
const off = await measure(20_000);
// On: the build asked, its stand-in compiles answered, both noises (ours' and his, the cut's) baked a slab a frame, then the
// drawing frame.
setCloudsOn(true);
for (let i = 0; i < 80; i++) {
  frame();
  await tick();
}
// (Row 24a's item 7: the calm twins are made from a timer, outside the frame, and the march lands once they have compiled too: frames
// on with a timer's turn between them until it draws, as Low's pair is waited for below.)
for (let i = 0; i < 400 && !pass.drewLast; i++) {
  frame();
  await new Promise((done) => setTimeout(done, 1));
}
const drew = pass.drewLast;
const on = await measure(20_000);
// Step 6 (the clouds cost less): Low's row (a smaller trace, fewer steps, a shorter reach, three light reads: the pass's pair for them
// built once its first is in), then High's back: the frame's writers make nothing at either.
standAtQuality('low');
// The pair for Low's three light reads built (started from its timer, outside the frame) and its stand-in compiles answered, then
// swapped in, as the first build is above. (Built inside the frame's own calls it left the frame making 48 bytes ever after.)
for (let i = 0; i < 400 && (pass as unknown as { reads: number }).reads !== 3; i++) {
  frame();
  await new Promise((done) => setTimeout(done, 1));
}
const lowReads = (pass as unknown as { reads: number }).reads;
const low = await measure(20_000);
// The give-way walked by its own load at Low, its picture's size moving with it: down a rung at a time, the jump to the end, back up. (A
// shorter calm, so the window holds many changes; the cuts among its frames stand.)
DYN_CLOCK.trusted = false;
DYN_TUNE.calm = 0.25;
DYN_TUNE.calmMost = 1;
load = true;
const from = st[0];
let made = 0;
for (const t of [pass.quarter, pass.whole, ...pass.hist]) t.addEventListener('dispose', () => made++);
const rung = await measure(20_000);
load = false;
const rungs = { sized, lowered: DYN_STATE.lowered, raised: DYN_STATE.raised, panics: DYN_STATE.panics, made, begun, moves: Math.round(((DYN_STATE.lowered + DYN_STATE.raised + DYN_STATE.panics) * N) / (st[0] - from)) };
standAtQuality('high');
console.log(JSON.stringify({ frames: N, offMade: off.made, offScavenges: off.scavenges, onMade: on.made, onScavenges: on.scavenges, lowMade: low.made, lowScavenges: low.scavenges, rungMade: rung.made, rungScavenges: rung.scavenges, rungs, lowReads, drew, kept: fade.kept, reuse: { ...CLOUD_REUSE_STATS }, drawn: CLOUD_MARCH_STATS.drawn }));
process.exit(0);
