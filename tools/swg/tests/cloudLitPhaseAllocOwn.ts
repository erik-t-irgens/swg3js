// The moon wave (M1): the night body's lit part's frame numbers make nothing (`writeLitFrame`, `src/sky/clouds/cloudLitPhase.ts`): its
// inputs written field by field as the cloud pass writes them from the air's frame, the body wheeling over the sky and turning through
// its phases, its size swelling over the 2 to 3 degree ramp and the casting sun rising and setting over the night's window, into the
// march's own kept vectors, over a window with no collection, the least of three clean windows kept. Not a test itself:
// `cloudLitPhase.test.ts` runs it in twelve processes (`node --expose-gc --allow-natives-syntax`).
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import * as THREE from 'three';
import { LIT_IN, LIT_LANES, writeLitFrame } from '../../../src/sky/clouds/cloudLitPhase.ts';

let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));

const F = Array.from({ length: LIT_LANES }, () => new THREE.Vector4(0.5, 0.5, 0.5, 0.5));
const st = new Float64Array(2);
let onFrames = 0;
/** One frame: the body's middle, its way to its star, its size and the sun into the record, field by field, then the frame's numbers. */
function frame(): void {
  st[0] += 1;
  const a = st[0] * 0.0013;
  const b = st[0] * 0.00071;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const I = LIT_IN;
  // The body: over the sky, its middle a unit vector.
  const cy = 0.3 + 0.6 * Math.abs(Math.sin(b));
  const r = Math.sqrt(1 - cy * cy);
  I.cx = r * ca;
  I.cy = cy;
  I.cz = r * sa;
  // Its star: turning about it through every phase (full to new and back).
  const p = st[0] * 0.0021;
  const cp = Math.cos(p);
  const sp = Math.sin(p);
  const lx = -cp * I.cx + sp * -sa;
  const ly = -cp * I.cy;
  const lz = -cp * I.cz + sp * ca;
  const ll = Math.sqrt(lx * lx + ly * ly + lz * lz);
  I.lx = lx / ll;
  I.ly = ly / ll;
  I.lz = lz / ll;
  I.sizeDeg = 1.5 + 14 * (0.5 + 0.5 * Math.sin(st[0] * 0.0003));
  I.discFill = (st[0] & 2048) === 0 ? 1 : 0.92;
  I.sunY = 0.2 * Math.sin(st[0] * 0.0005) - 0.05;
  writeLitFrame(F);
  if (F[0].w > 0) onFrames++;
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
console.log(JSON.stringify({ frames: N, made: best.made, scavenges: best.scavenges, on: onFrames }));
process.exit(0);
