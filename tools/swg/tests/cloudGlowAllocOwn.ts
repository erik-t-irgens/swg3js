// The frame of the ships' and bolts' light and shade on the clouds makes nothing: the run's own step (`CloudRun.shipsNear`'s lines, over the same
// kept records) for a fight of a dozen ships and thirty bolts through a deck, one with wings on their way open, another player's among them,
// lights and shades coming in and going out all the while, and then the card's numbers written from the record and the grid's slices cut (`writeGlow`), a flash in it
// every other second. The bolts are kept and flown again, as making one is the gun's affair. The least of three clean windows of 20,000 frames.
// Not a test itself: `cloudGlowAlloc.test.ts` runs it in twelve processes (`node --expose-gc --allow-natives-syntax`).
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import * as THREE from 'three';
import { CLOUD_GLOW, FLASH_FLOATS } from '../../../src/sky/clouds/cloudGlow.ts';
import { GLOW_IN, GLOW_U, glowStands, writeGlow } from '../../../src/sky/clouds/cloudGlowGpu.ts';
import { GLOW_BANDS } from '../../../src/sky/clouds/cloudGlowRows.ts';
import { CLOUD_IN, CLOUD_RUN } from '../../../src/sky/clouds/cloudRun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));

const nozzle = (carrier: THREE.Object3D, x: number, booster: boolean): Any => {
  const object = new THREE.Object3D();
  object.position.set(x, 0.1, -5.5);
  object.rotation.y = Math.PI;
  carrier.add(object);
  object.updateMatrix();
  return { object, point: null, a: 0.45, b: 0.45, band: false, ends: 1, bow: 0, spike: [0, 0, 0], booster, seed: 0.5, side: x > 0 ? 0 : 1 };
};
const ship = (i: number): Any => {
  const group = new THREE.Group();
  const model = new THREE.Group();
  group.add(model);
  model.add(new THREE.Mesh(new THREE.BoxGeometry(1.6 + i * 0.1, 1.6, 12)));
  const wings: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.userData.wingPivot = true;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5, 0.25, 2.6));
    wing.position.set(side * 3, 0.2, -3);
    pivot.add(wing);
    model.add(pivot);
    wings.push(pivot);
  }
  // (Each wing a file of its own, as the garage hangs them, so its part rides its pivot.)
  for (const w of wings) w.children[0].userData.shapeFile = 'made/wing.glb';
  group.updateMatrixWorld(true);
  const thrust = { level: 0.51, boost: 0.01, surge: 0.01, hot: 1.5, ill: 0.5, lights: new Float32Array(32).fill(1) };
  return { group, wings, spec: { id: `made${i}` }, engineShow: { group, nozzles: [nozzle(group, -1.5, false), nozzle(group, 1.5, false), nozzle(group, 0, true)], family: i % 2 ? 'xwing' : 'imperial', long: 12.4, thrust, sides: new Float32Array([1, 0.9]) } };
};
const ships = Array.from({ length: 12 }, (_, i) => ship(i));
const ours = ships.slice(0, 10);
const theirs = ships.slice(10).map((s) => s.engineShow);
const bolts = {
  stepped: 0.0166,
  bolts: Array.from({ length: 30 }, (_, i): Any => ({ pos: new THREE.Vector3(0.5, 1500.5, 0.5), dir: new THREE.Vector3(0.6, 0.01, 0.8), speed: 600.5, age: i * 0.05 + 0.001, lead: 19.5, fx: i % 2 ? {} : null, life: 1.5, frame: i === 7 ? {} : null, color: i % 3 ? 0xff4a2a : 0x3af06a, size: 1, projectile: i % 2 ? { effect: 'x', reach: 3 } : null, sound: { ship: i % 4 === 0 } })),
};
// The clouds' run as a world has it, its bands two decks, its camera the clouds' own.
const run = CLOUD_RUN as Any;
run.attached = true;
run.bandsF.set([1200.5, 2600.5, 0, 0, 9000, 9400, 0, 0]);
run.bands = 2;
GLOW_IN.set([0.5, 0.5, 0.5, 0.36, 0.8, 0.48, 0.00465, 0.0166]);

const st = new Float64Array(4);
function frame(): void {
  st[0] += 0.0166;
  const t = st[0];
  CLOUD_IN.camX = 1_000_000.5 + 300 * Math.sin(t * 0.21);
  CLOUD_IN.camY = 2000.5 + 900 * Math.sin(t * 0.05);
  CLOUD_IN.camZ = -2_000_000.5 + 300 * Math.cos(t * 0.19);
  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    s.group.position.x = 1_000_000.5 + 700 * Math.sin(t * (0.1 + 0.013 * i) + i);
    s.group.position.y = 2100.5 + 1500 * Math.sin(t * 0.07 + i * 1.7);
    s.group.position.z = -2_000_000.5 + 700 * Math.cos(t * (0.12 + 0.011 * i) + 2 * i);
    s.group.rotation.y = t * 0.3 + i;
    s.wings[0].rotation.z = 0.2 + 0.2 * Math.sin(t + i);
    s.wings[1].rotation.z = -0.2 - 0.2 * Math.sin(t + i);
    s.group.updateMatrixWorld(true);
    s.engineShow.thrust.level = 0.5 + 0.49 * Math.sin(t * 0.4 + i);
    s.engineShow.thrust.boost = 0.5 + 0.49 * Math.sin(t * 0.3 + 2 * i);
  }
  for (let i = 0; i < bolts.bolts.length; i++) {
    const b = bolts.bolts[i];
    b.age += 0.0166;
    b.pos.x += b.dir.x * b.speed * 0.0166;
    b.pos.y += b.dir.y * b.speed * 0.0166;
    b.pos.z += b.dir.z * b.speed * 0.0166;
    if (b.age > b.life) {
      const from = ships[i % ships.length].group.position;
      b.age = 0.001;
      b.pos.x = from.x;
      b.pos.y = from.y;
      b.pos.z = from.z;
    }
  }
  run.shipsNear(ours, theirs, bolts);
  const G = CLOUD_GLOW;
  G.flashEye[0] = CLOUD_IN.camX;
  G.flashEye[1] = CLOUD_IN.camY;
  G.flashEye[2] = CLOUD_IN.camZ;
  const own = t - 4 * Math.floor(t / 4);
  G.flashes = own < 2 ? 1 : 0;
  for (let j = 0; j < FLASH_FLOATS; j++) G.flash[j] = 700.5 + j;
  G.flash[7] = 2.5 * own;
  G.flash[8] = 0.37;
  GLOW_IN[0] = CLOUD_IN.camX + 0.25;
  GLOW_IN[1] = CLOUD_IN.camY;
  GLOW_IN[2] = CLOUD_IN.camZ;
  writeGlow();
  // (The bake is another place's for a frame every four seconds.)
  glowStands(own > 0.0166);
  st[1] += GLOW_U.count.x;
  st[2] += GLOW_U.count.z;
  st[3] += GLOW_U.count.y;
}
function frames(k: number): void {
  for (let i = 0; i < k; i++) frame();
}
try {
  new Function('f', '%NeverOptimizeFunction(f)')(frames);
} catch {
  // Without the flag the loop is left to the compiler.
}
const N = 20_000;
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
// The hulls' outlines are worked in a timer the first time each is over a cloud: frames on with a timer's turn between them until all are.
for (let i = 0; i < 1500; i++) {
  frame();
  if (i % 10 === 0) await new Promise((done) => setTimeout(done, 2));
}
st[1] = st[2] = st[3] = 0;
const t0 = performance.now();
frames(20_000);
const us = ((performance.now() - t0) * 1000) / 20_000;
const all = 1 / 20_000;
const seen = Array.from(st);
const on = await measure(20_000);
console.log(JSON.stringify({ frames: N, onMade: on.made, onScavenges: on.scavenges, lights: seen[1] * all, shapes: seen[2] * all, flashes: seen[3] * all, bands: GLOW_BANDS.n, us }));
process.exit(0);
