// What the land's own shadow makes a frame: a world's `LandShadow` with the card's own half (`LandShadowCard`) over a renderer that
// draws nothing, two suns turning at the game's own pace and at the clock's fastest, standing still, dragged, the eye walking, the
// storm's fade and the near maps' reach moving, the second sun rising and setting: every frame as the world makes it. Over a window
// with no collection, the least of three clean windows kept. Not a test itself: `landShadowAlloc.test.ts` runs it in twelve processes
// (`node --expose-gc --allow-natives-syntax`).
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import * as THREE from 'three';
import { CARD, LandFrame, LandShadow, madeLand } from './landShadowStand.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));

const land = madeLand();
const card = new CARD.LandShadowCard({ compute() {}, compileComputeAsync: () => Promise.resolve() } as Any, () => {});
const ls = new LandShadow(card);
await ls.stand(land, 2, 1024);
// Three's own vectors, as the world's are: a bare { x, y, z } shares its shape with every other in the process, some of which hold no
// numbers, and then each number written into one is a number made.
const light = new THREE.Vector3(0.5, 0.5, 0.5);
const second = new THREE.Vector3(0.5, 0.5, 0.5);
const eye = new THREE.Vector3(0.5, 0.5, 0.5);
const f = new LandFrame(light, second);
f.eye = eye;
const st = new Float64Array(3);
const doing = { working: 0, easing: 0, nothing: 0 };

/** One frame: the suns where this stretch has them, the eye on its walk, the record written field by field as the world writes it. */
function frame(): void {
  st[0] += 1;
  const n = st[0];
  // Four stretches of 1,024 frames: the game's own pace, the clock's fastest, the clock standing, the time dragged a little every 40.
  const way = (n >> 10) & 3;
  if (way === 0) st[1] += 0.0000057;
  else if (way === 1) st[1] += 0.0055;
  else if (way === 3 && n % 40 === 0) st[1] += 0.17;
  const a = st[1];
  light.x = Math.cos(a) * 0.8;
  light.z = Math.cos(a) * 0.6;
  light.y = Math.abs(Math.sin(a));
  second.x = Math.cos(a - 0.03) * 0.7;
  second.z = Math.cos(a - 0.03) * 0.714;
  second.y = Math.sin(a - 0.03);
  st[2] += 6.944;
  f.now = st[2];
  f.strength = 0.6 + 0.4 * Math.sin(n * 0.001);
  f.nearReach = 320.5 + 40 * Math.cos(n * 0.0007);
  f.secondUp = second.y > 0;
  eye.x = 900.25 * Math.sin(n * 0.0003);
  eye.y = 20.5 + 3 * Math.sin(n * 0.01);
  eye.z = 900.25 * Math.cos(n * 0.0003);
  ls.frame(f);
  if ((n & 63) === 0) doing[ls.rounds.doing]++;
}
function frames(n: number): void {
  for (let i = 0; i < n; i++) frame();
}
try {
  new Function('f', '%NeverOptimizeFunction(f)')(frames);
} catch {
  // Without the flag the loop is left to the compiler.
}
ls.whole(f);
const N = 60_000;
// These frames are short: a hundred thousand of them are over before the compiler, on its own thread, has handed the first of its work
// back. So the warm-up waits for it by the clock, between runs that go through every stretch above.
for (let k = 0; k < 40; k++) {
  frames(5000);
  await new Promise((r) => setTimeout(r, 15));
}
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
console.log(JSON.stringify({ frames: N, made: best.made, scavenges: best.scavenges, rounds: ls.rounds.finished, sent: card.stats.sent, ...doing }));
process.exit(0);
