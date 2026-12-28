// What a frame does about the pictures laid over surfaces, run over and over for its allocations: every wall of the frame hands
// its own pictures, their coordinate sets and its numbers to the one program they share, and the console's switch is read. The
// nodes are the game's own, off surfaces registered as its loader registers them. Not a test itself:
// `surfaceLayersAlloc.test.ts` runs it in twelve fresh processes (`node --expose-gc --allow-natives-syntax`).
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import * as THREE from 'three';
import { DetailTextureNode, LayerTextureNode, detailSwitch, layerNumbers, layersSwitch } from '../../../src/core/gpu/gpuDetail.ts';
import { LAYER_SLOTS, surfaces, type LayerSlot } from '../../../src/world/surfaces.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));

const WALLS = 40;
const picture = (): THREE.DataTexture => new THREE.DataTexture(new Uint8Array([1, 2, 3, 4]), 1, 1);
const walls: THREE.Material[] = [];
for (let i = 0; i < WALLS; i++) {
  const m = new THREE.MeshStandardMaterial({ map: picture() });
  const pictures = Object.fromEntries(LAYER_SLOTS.filter((_s, k) => k > 1 || i % 3).map((s) => [s, picture()])) as Record<LayerSlot, THREE.Texture>;
  m.userData.swgLayers = surfaces.registerLayers(`wall${i}`, pictures, { over: { map: 0, set: 1 + (i % 3), by: i % 2 ? 'mask' : 'antimask', mask: 0, maskSet: i % 4 }, decal: { map: 0, set: 2 }, dirt: { map: 0, set: i % 4, gain: i % 5 ? 1 : 2 } });
  if (i % 4 === 0) m.userData.swgDetail = surfaces.registerDetail(`wall${i}`, picture());
  surfaces.adopt(m);
  walls.push(m);
}
const first = new LayerTextureNode('detail', null, null) as Any;
const nodes: Any[] = [first, ...LAYER_SLOTS.map((s) => new LayerTextureNode(s, null, first)), new DetailTextureNode()];
const { sets, ways } = layerNumbers();
const each: Any[] = [...nodes, sets, ways];
const once: Any[] = [detailSwitch(), layersSwitch()];
const state = { material: walls[0], object: null };
let seen = 0;

/** One frame: the switches, then every wall. */
function frame(): void {
  for (let i = 0; i < once.length; i++) once[i].update(state);
  for (let w = 0; w < walls.length; w++) {
    state.material = walls[w];
    for (let i = 0; i < each.length; i++) each[i].update(state);
    if (nodes[3].value === surfaces.layersOf(state.material)!.pictures.decal) seen++;
  }
}
function frames(n: number): void {
  for (let i = 0; i < n; i++) frame();
}
try {
  new Function('f', '%NeverOptimizeFunction(f)')(frames);
} catch {
  // Without the flag the loop is left to the compiler.
}
// Windows of 60,000: `getHeapSpaceStatistics` itself makes about 2.3 KB a read, 0.04 of a byte a frame over this window (testing.md).
const N = 60_000;
frames(20_000);
let best = { made: Infinity, scavenges: Infinity };
for (let attempt = 0; attempt < 3; attempt++) {
  frames(2000);
  for (let i = 0; i < 10; i++) await tick();
  (globalThis as unknown as { gc: (o?: { type: string }) => void }).gc({ type: 'minor' });
  // The collector's word reaches the observer a turn or two later: waited out before the count starts.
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
seen = 0;
frame();
console.log(JSON.stringify({ frames: N, made: best.made, scavenges: best.scavenges, walls: seen }));
process.exit(0);