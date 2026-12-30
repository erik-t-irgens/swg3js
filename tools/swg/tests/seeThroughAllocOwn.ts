// The see-through light's frame makes nothing (`src/world/seeThrough.ts`): its inputs written field by field as the world writes
// them, the main light wheeling round the day's circle, the overcast and the floor moving, no lighting fields in one stretch of
// every four, over a window with no collection, the least of three clean windows kept. Not a test itself:
// `seeThroughAlloc.test.ts` runs it in twelve processes (`node --expose-gc --allow-natives-syntax`).
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import { SEE_THROUGH, SEE_THROUGH_IN, seeThroughFrame } from '../../../src/world/seeThrough.ts';

let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));

const st = new Float64Array(2);
const LEFT = new Float64Array(3);
let onFrames = 0;
/** One frame: the lighting fields of the hour into the record, field by field, and the frame's answer. */
function frame(): void {
  st[0] += 1;
  const a = st[0] * 0.002;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const i = SEE_THROUGH_IN;
  const day = c > 0;
  i.none = (st[0] & 3072) === 3072;
  // (half of those in a zone in true orbit: what the world's shadow leaves, moving)
  LEFT[0] = 0.5 + 0.4 * s;
  LEFT[1] = 0.45 + 0.4 * s;
  LEFT[2] = 0.41 + 0.4 * s;
  i.left = (st[0] & 1024) === 0 ? null : (st[0] & 4096) === 0 ? null : LEFT;
  i.floor = (st[0] & 512) === 0 ? 0 : 0.01 + 0.01 * s * s;
  i.ambient[0] = 0.9 + 0.05 * s;
  i.ambient[1] = 1;
  i.ambient[2] = 1.1 - 0.05 * s;
  i.ambientScale = day ? 0.3 * c + 1e-7 : 2e-7 * (1.5 + s);
  i.main[0] = 1.05;
  i.main[1] = 1;
  i.main[2] = 0.9;
  i.mainScale = day ? 0.79 * c : 1.8e-6 * (1.2 + s);
  i.lightY = day ? c * 0.92 : 0.3 + 0.2 * s;
  i.overcast = 0.5 + 0.5 * Math.sin(a * 0.37);
  i.upTo = 0.1;
  seeThroughFrame();
  if (SEE_THROUGH.on) onFrames++;
}
function frames(n: number): void {
  for (let k = 0; k < n; k++) frame();
}
try {
  new Function('f', '%NeverOptimizeFunction(f)')(frames);
} catch {
  // Without the flag the loop is left to the compiler.
}
const N = 60_000;
frames(20_000);
let best = { made: Infinity, scavenges: Infinity };
for (let attempt = 0; attempt < 3; attempt++) {
  frames(2000);
  for (let k = 0; k < 10; k++) await tick();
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
console.log(JSON.stringify({ frames: N, made: best.made, scavenges: best.scavenges, onFrames, alpha: SEE_THROUGH.alpha[1] }));
process.exit(0);
