// An engine trail's frame makes nothing: the game's own `EngineTrail`, its nozzle flown round a 50 m circle at speeds
// from a hover to 400 m/s (so the ring of samples fills, ages out and gives its oldest up to the newest), its strength
// sometimes 0 (the ribbon emptying) and `clear` called now and then, each frame its `update` and the ribbon laid toward a
// camera as the renderer's own hook does, over a window of frames with no collection, the cleanest of three kept. Not a
// test itself: `trailAlloc.test.ts` runs it in twelve processes at once (`node --expose-gc --allow-natives-syntax`).
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import * as THREE from 'three';
import { EngineTrail } from '../../../src/vehicles/trail.ts';

const hull = new THREE.Object3D();
const nozzle = new THREE.Object3D();
nozzle.position.set(0, 0.4, -2.5);
hull.add(nozzle);
const trail = new EngineTrail(0x66aaff, nozzle);
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 5000);
const lay = trail.mesh.onBeforeRender as unknown as (r: unknown, s: unknown, c: THREE.Camera) => void;

let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));
const settle = async () => {
  await tick();
  await tick();
};

// The flight, made before the window: speed swings between a hover and 400 m/s; the engines cut out for a while every so often.
const STEPS = 2048;
const speed = new Float64Array(STEPS);
const power = new Float64Array(STEPS);
for (let i = 0; i < STEPS; i++) {
  const u = i / STEPS;
  const s = Math.sin(u * Math.PI * 6) * 0.5 + 0.5;
  speed[i] = s * s * 400;
  power[i] = (i & 511) < 440 ? 0.25 + 0.75 * s : 0;
}
const st = new Float64Array(4);
st[1] = 0.5;
/** One frame of a ship's trail, as the vehicle and the renderer make it. */
function frame(): void {
  st[0] += 1;
  const f = st[0] | 0;
  const i = f & (STEPS - 1);
  const dt = 1 / 60;
  st[1] += (speed[i] * dt) / 50;
  const a = st[1];
  hull.position.set(Math.cos(a) * 50, 30 + Math.sin(a * 3) * 4, Math.sin(a) * 50);
  hull.rotation.set(0, -a, 0.2 * Math.sin(a));
  camera.position.set(hull.position.x * 1.2, hull.position.y + 6, hull.position.z * 1.2);
  trail.update(dt, power[i], 0.6);
  lay(null, null, camera);
  if ((f & 4095) === 0) trail.clear();
  if (trail.samples > st[2]) st[2] = trail.samples;
}
function frames(n: number): void {
  for (let i = 0; i < n; i++) frame();
}
try {
  new Function('f', '%NeverOptimizeFunction(f)')(frames);
} catch {
  // Without the flag the loop is left to the compiler.
}
const N = 60_000;
frames(6000);
let best = { made: Infinity, scavenges: Infinity };
for (let attempt = 0; attempt < 3; attempt++) {
  frames(1000);
  (globalThis as unknown as { gc: (o?: { type: string }) => void }).gc({ type: 'minor' });
  await settle();
  scavenges = 0;
  const before = young();
  frames(N);
  const made = young() - before;
  await settle();
  if (scavenges < best.scavenges || (scavenges === best.scavenges && made < best.made)) best = { made, scavenges };
  if (best.scavenges === 0 && best.made <= 0) break;
}
// What the ribbon does, beside what it makes: full at speed, empty once the engines have been off longer than its span.
let emptied = -1;
for (let k = 0; k < 120; k++) {
  trail.update(1 / 60, 0, 0.6);
  if (trail.samples === 0) {
    emptied = k;
    break;
  }
}
console.log(JSON.stringify({ frames: N, made: best.made, scavenges: best.scavenges, peak: st[2], emptied }));
process.exit(0);
