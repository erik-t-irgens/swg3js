// The engines' frame makes nothing: thirty made-up machines flying about, their throttles, boosts and hurts changing as fractions, each
// stepped by the game's own `EngineThrust`, a few as other players' are, all written into the buffer by the game's own `EngineLook` and
// their hot air gathered and drawn by the game's own `HeatProduct`, over a window of frames with no collection, the cleanest of three kept. Not a test itself: `engineLookAlloc.test.ts` runs it in twelve processes
// (`node --expose-gc --allow-natives-syntax`).
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import * as THREE from 'three';
import { HeatFrame, HeatProduct } from '../../../src/core/fx/heat.ts';
import { RIDE_KIND } from '../../../src/net/nearRides.ts';
import { EngineLook } from '../../../src/vehicles/engineLook.ts';
import { runPeerEngines, showOf, type EngineShow } from '../../../src/vehicles/engineThrust.ts';
import { HeatSources } from '../../../src/world/heatSources.ts';
import type { MachineNozzles, Nozzle } from '../../../src/vehicles/nozzles.ts';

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

const scene = new THREE.Scene();
const look = new EngineLook(scene);
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 5000);
const ours: { engineShow: EngineShow | null }[] = [];
const others: EngineShow[] = [];
for (let i = 0; i < 30; i++) {
  const group = new THREE.Group();
  const nozzles: Nozzle[] = [];
  for (let k = 0; k < 6; k++) {
    const object = new THREE.Object3D();
    object.position.set(k - 2.5, 0.3 * k, -4.1);
    object.updateMatrix();
    group.add(object);
    nozzles.push({ object, a: 0.31, b: 0.29, band: k === 3, ends: 0.4, bow: 0.1, spike: k ? [0, 0, 0] : [0.12, 0.7, 0.9], booster: k > 3, seed: (k * 0.618) % 1, side: k < 3 ? 0 : 1 } as Nozzle);
  }
  scene.add(group);
  const show = showOf(group, { nozzles, family: 'corvette', long: i === 0 ? 150.5 : 11.5 } as unknown as MachineNozzles)!;
  if (i < 24) ours.push({ engineShow: show });
  else others.push(show);
}
ours.push({ engineShow: null });
const rides = others.map((_, i) => ({ landed: false, dock: null, reckoned: true, sentVel: new THREE.Vector3(), vel: new THREE.Vector3(), airKind: i % 2 ? RIDE_KIND.ship : RIDE_KIND.speeder, role: 'ride' }));
// The heat haze over it: the game's own product, asked for the frame's plumes and drawing them, with a renderer that does nothing.
const heat = new HeatSources();
heat.addProvider((sink) => look.shimmer(sink));
// (And lava under all of it: three pools of forty corners within reach.)
heat.setLava(
  [0, 1, 2].map((k) => {
    const points = Float32Array.from({ length: 80 }, (_, i) => (i & 1 ? Math.sin((i >> 1) * 0.157) * 20 - 30.5 : Math.cos((i >> 1) * 0.157) * 20 + (k - 1) * 45.25));
    const xs = points.filter((_, i) => !(i & 1));
    const zs = points.filter((_, i) => i & 1);
    return { name: `pool ${k}`, geometry: new THREE.PlaneGeometry(1, 1), height: -8.25, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs), points };
  }),
);
const product = new HeatProduct(heat, new HeatFrame(), new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial(), true);
const still = () => {};
const ctx = {
  frame: 0,
  time: 0.5,
  renderer: { setRenderTarget: still, getClearColor: still, getClearAlpha: () => 0, setClearColor: still, clear: still, render: still },
  camera,
  cameraPos: camera.position,
  viewProj: new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  tanHalfFov: { x: 1.02, y: 0.577 },
  width: 1920,
  height: 1080,
  products: { linearDepthHalf: new THREE.Texture() },
};
const st = new Float64Array(3);
function fly(show: EngineShow, i: number): void {
  const t = st[0];
  const a = t * 0.2 + i * 0.7;
  show.group.position.set(Math.cos(a) * (60 + i * 9), 5 * Math.sin(a * 1.3), Math.sin(a) * (60 + i * 9));
  show.group.rotation.y = -a;
  show.group.updateMatrixWorld(true);
  const th = show.thrust;
  const u = 0.5 + 0.5 * Math.sin(t * 0.31 + i);
  th.running = u > 0.12;
  th.share = u;
  th.throttle = 1 - u * 0.5;
  th.boosting = u > 0.8;
  th.unwell = u * 0.7;
  show.sides[0] = u;
  th.step(1 / 60);
}
function frame(): void {
  st[0] += 1 / 60;
  for (let i = 0; i < ours.length; i++) {
    const s = ours[i].engineShow;
    if (s) fly(s, i);
  }
  for (let i = 0; i < others.length; i++) {
    fly(others[i], i + 24);
    const v = rides[i].sentVel;
    v.x = others[i].thrust.share * 20;
    v.z = -others[i].thrust.throttle * 11.3;
    runPeerEngines(others[i], rides[i], 1 / 60);
  }
  look.update(1 / 60, camera, ours, others);
  if (look.count > st[1]) st[1] = look.count;
  ctx.frame++;
  ctx.time += 1 / 60;
  product.render(ctx as never);
  if (product.stats.lavaDrawn === 3 && product.stats.plumesDrawn > st[2]) st[2] = product.stats.plumesDrawn;
}
function frames(n: number): void {
  for (let i = 0; i < n; i++) frame();
}
try {
  new Function('f', '%NeverOptimizeFunction(f)')(frames);
} catch {
  // Without the flag the loop is left to the compiler.
}
const N = 20_000;
frames(3000);
let best = { made: Infinity, scavenges: Infinity };
for (let attempt = 0; attempt < 3; attempt++) {
  frames(300);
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
console.log(JSON.stringify({ frames: N, made: best.made, scavenges: best.scavenges, most: st[1], hot: st[2] }));
process.exit(0);
