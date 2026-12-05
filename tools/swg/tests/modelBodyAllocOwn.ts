// The Death Star model's frame makes nothing (the Death Star wave): a real `ModelBodies` (`src/sky/bodies/modelBody.ts`) made by
// a stand-in renderer that draws nothing, over a stand-in model (spheres and one-texel maps, the shipped GLB being the browser's to
// load), its held card as the sky hangs it and the bodies' frame moves it: the star wheeling (so the picture falls due and is
// drawn again), the station rising and setting with its card, the storms' fade and the dials moving now and then (each a
// redraw), and (the Death Star in Endor's eclipses) Endor's system applied with its state moving on a fractional clock, the station
// 17,500 km out, its share of the star's light worked each frame through the giant's eclipses, over a window with no collection,
// the least of three clean windows kept. Not a test itself: `modelBodyAlloc.test.ts` runs it in twelve processes
// (`node --expose-gc --allow-natives-syntax`).
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import * as THREE from 'three';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { ModelBodies } = await import('../../../src/sky/bodies/modelBody.ts');
const { BodyCardState } = await import('../../../src/sky/bodies/skyBody.ts');
const { AIR } = await import('../../../src/sky/air/airApi.ts');
const { MODEL_BODY_TUNE, tuneModelBodies } = await import('../../../src/sky/bodies/modelBodyMath.ts');
// (the Death Star in Endor's eclipses) Endor's draft system applied, so the station's frame works its share of the star's light
// from where it stands (17,500 km) through the giant's eclipses and the world's shadow, as the motion's clock moves on
const { draftSystem } = await import('../../../src/sky/system/drafts.js');
const { SKY_MOTION, skyMotionFor } = await import('../../../src/sky/system/skyMotion.ts');
const endor = skyMotionFor({ endor: draftSystem('endor') }, 'endor', 'endor', { sun: { size: 0.6 }, moon: { size: 0.8 }, supplementalMoon: { size: 0.3 }, celestials: [{ size: 1.2, image: { file: 'sky/cels_endor.png' } }] })!;
SKY_MOTION.now = endor;
/**
 * The motion's clock as the snapshots below are taken, a fraction of a day: a class's field, as the day's own count is
 * (`DayCycle.count`), since an object literal's fractional field boxed a number at each write.
 */
class Clock {
  count = 200.55;
}
const clock = new Clock();
/**
 * The motion's state at 2,400 moments a ten-thousandth of a day apart (some 1.1 s of Endor's), from before the giant's eclipse to
 * after it, taken from its own frames at that moving clock as the harness is made: its bodies' places, its sky's turn and the
 * world's daylight. Each frame lays the next into the motion's own record (the record the shade reads), so the station's frame
 * works its share from a moving state through the fades and the totality, while the motion's own frame stays out of the count:
 * it is its own suites' to measure (`skyMotionAlloc`, `skyShade`), and with three's WebGPU build loaded in the same process (the
 * station's module loads it) node's compiler leaves some 22 bytes of it a call, the commit before's motion too.
 */
const SNAPS = 2400;
const motionState = (endor as Any).state as { pos: Float64Array; R: Float64Array };
const posLen = motionState.pos.length;
const snapPos = new Float64Array(SNAPS * posLen);
const snapR = new Float64Array(SNAPS * 9);
const snapDay = new Float64Array(SNAPS);
for (let i = 0; i < SNAPS; i++) {
  clock.count = 200.5 + i * 0.0001;
  endor.at(clock);
  for (let k = 0; k < posLen; k++) snapPos[i * posLen + k] = motionState.pos[k];
  for (let k = 0; k < 9; k++) snapR[i * 9 + k] = motionState.R[k];
  snapDay[i] = endor.daylight;
}
/** The motion's next moment laid into its own record (a frame's: kept arrays read and written, nothing made). */
function nextMoment(n: number): void {
  const i = n % SNAPS;
  const pos = motionState.pos;
  const R = motionState.R;
  for (let k = 0; k < posLen; k++) pos[k] = snapPos[i * posLen + k];
  for (let k = 0; k < 9; k++) R[k] = snapR[i * 9 + k];
  endor.daylight = snapDay[i];
}
let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));

// A renderer that draws nothing: the compile and the frame's draws ask it.
const stand: Any = {
  getRenderTarget: () => null,
  setRenderTarget() {},
  render() {},
  clear() {},
  compileAsync: async () => {},
  readRenderTargetPixelsAsync: async () => new Uint16Array(4),
  getClearColor: (c: THREE.Color) => c,
  getClearAlpha: () => 1,
  setClearColor() {},
};
const texel = (): THREE.DataTexture => {
  const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
};
const maps = () => ({ color: texel(), normal: texel(), surface: texel(), glow: texel() });
const parts: Any = {
  outside: new THREE.SphereGeometry(1, 16, 8),
  inside: new THREE.SphereGeometry(0.5, 8, 4),
  maps: { outside: maps(), inside: maps() },
  metal: { outside: 0, inside: 1 },
  cover: texel(),
  dish: [0.9296, 0.3686, 0],
  unbuilt: [-0.2957, 0.1007, -0.9499],
  dispose() {},
};
// the held card as the sky hangs it (SWG's placement: yaw 140, pitch 30, size 0.6 at the sky's 3,500) and the bodies' record
const sky = new THREE.Group();
const disc = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
const R = 3500;
const dir = new THREE.Vector3(0.5567, 0.5, 0.6634).normalize();
disc.position.copy(dir).multiplyScalar(R);
disc.scale.set((2 * 0.6 * R) / 3, (2 * 0.6 * R) / 3, 1);
disc.renderOrder = -5;
sky.add(disc);
const st = new BodyCardState(new THREE.Texture(), { pic: new THREE.Texture(), t: new THREE.Texture(), ms: new THREE.Texture(), e: new THREE.Texture() } as Any);
disc.userData.swgBodyCard = st;
const quaternion = new THREE.Quaternion();
const card: Any = { disc, glow: null, file: 'moon_deathstar1', map: new THREE.Texture(), air: { kind: 'airless' }, slot: 'celestial', held: { name: 'deathstar', picture: 'moon_deathstar1', light: 1, rollRad: 0, distanceKm: 17500, dir: dir.clone(), quaternion } };
const set = await ModelBodies.make(stand, [card], { screenH: 1440, fovDeg: 60, base: '/', load: async () => parts });
const step = new Float64Array(2);
// the least of the eclipses' share the frames gave (step[1]), so the run says it went through one
step[1] = 1;
const shade = (set as Any).bodies[0].U.shade as THREE.Vector4;

/** One frame: the star round its circle, the card up most of the time, the dials moved now and then, the frame and the draws. */
function frame(): void {
  step[0] += 1;
  const a = step[0] * 0.002;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const sun = AIR.frame.sunDir;
  sun.x = s;
  sun.y = c * 0.6;
  sun.z = -c * 0.8;
  const top = AIR.frame.bodyTop;
  top.r = 2.4 + 0.1 * c;
  top.g = 2.4;
  top.b = 2.3;
  st.shown = ((step[0] >> 8) & 7) !== 0;
  st.dir.x = dir.x;
  st.dir.y = dir.y;
  st.dir.z = dir.z;
  st.right.x = 0.766;
  st.right.y = 0;
  st.right.z = -0.643;
  st.up.x = -0.321;
  st.up.y = 0.866;
  st.up.z = -0.383;
  st.card.w = 0.9 + 0.1 * c;
  // a dial moved every 512 frames (each a redraw)
  if ((step[0] & 511) === 0) MODEL_BODY_TUNE.turnDeg = MODEL_BODY_TUNE.turnDeg > 0 ? -1.5 : 1.5;
  // the motion's next moment (a moving clock, a fraction of a day each)
  nextMoment(step[0]);
  if (!noFrame) set.frame();
  if (!noDraw) set.draw();
  if (shade.x < step[1]) step[1] = shade.x;
}
// (a bisect's knobs: MB_NOFRAME=1 and MB_NODRAW=1 leave the frame's or the draws' half out)
const noFrame = process.env.MB_NOFRAME === '1';
const noDraw = process.env.MB_NODRAW === '1';
function frames(n: number): void {
  for (let i = 0; i < n; i++) frame();
}
try {
  new Function('f', '%NeverOptimizeFunction(f)')(frames);
} catch {
  // Without the flag the loop is left to the compiler.
}
tuneModelBodies({ glow: 6 });
const N = 60_000;
frames(20_000);
// the harness's own floor: an empty window's count (the heap's statistics are themselves an array made at each read)
let floor = Infinity;
for (let i = 0; i < 3; i++) {
  await tick();
  const a = young();
  const b = young();
  if (b - a < floor) floor = b - a;
}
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
const r = set.report() as Any;
console.log(JSON.stringify({ frames: N, made: best.made - floor, raw: best.made, floor, scavenges: best.scavenges, bodies: r.bodies.length, drawn: r.bodies.map((b: Any) => b.drawn), shadeLeast: step[1] }));process.exit(0);
