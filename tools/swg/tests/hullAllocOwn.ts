// What the still rule and the outline add to a vehicle's update, in bytes made: the same hulls made the old way and the new
// (`HULL_RULE.parts`), each update run a few thousand times between two collections. Down on its gear, left on its springs, and
// flying past one that was left. An update makes some of its own either way (the springs' rays and their answers), so the new way
// is held to the old one's. Run by `shipShapes.test.ts` in processes of its own; prints one line of JSON.
import v8 from 'node:v8';
import { PerformanceObserver } from 'node:perf_hooks';
import { Physics } from '../../../src/core/physics.ts';
import type { DriveInput, Vehicle } from '../../../src/vehicles/vehicle.ts';
import { DT, Yard, freighter, way } from './hullYard.ts';

let scavenges = 0;
new PerformanceObserver((l) => {
  scavenges += l.getEntries().length;
}).observe({ entryTypes: ['gc'] });
const turn = (): Promise<void> => new Promise((r) => setImmediate(r));
const young = (): number => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;

await Physics.create();
const st: { v: Vehicle | null; physics: Physics | null; drive: DriveInput | null } = { v: null, physics: null, drive: null };
const flat = (): number => 0;
const dry = (): number => -Infinity;
/** One update alone, the engine not stepped: the hull is where it was at every one. */
function frame(): void {
  st.v!.update(DT, st.physics!, st.drive, flat, dry);
}
function run(n: number): void {
  for (let i = 0; i < n; i++) frame();
}
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(run)');

const FRAMES = 4000;
async function measure(now: 'old' | 'new', how: 'down' | 'left' | 'flying'): Promise<number> {
  way(now);
  const y = new Yard();
  const v = y.put(freighter());
  if (how === 'down') y.land(v);
  else y.run(3);
  st.v = v;
  st.physics = y.physics;
  st.drive = null;
  if (how === 'flying') {
    // Past one that was left on its springs, near enough to be asked about every update and not to wake it.
    const by = y.put(freighter(), 300, 0);
    by.pos.y = 200;
    by.body.setTranslation({ x: 300, y: 200, z: 0 }, true);
    by.launch(30);
    st.v = by;
    st.drive = { throttle: 0, steer: 0, heading: null, boost: false, hop: false, up: false, down: false };
  }
  run(12000);
  let best = Infinity;
  for (let tries = 0; tries < 5; tries++) {
    globalThis.gc!({ type: 'minor' } as never);
    await turn();
    await turn();
    const s0 = scavenges;
    const y0 = young();
    run(FRAMES);
    const y1 = young();
    await turn();
    await turn();
    if (scavenges === s0 && y1 - y0 < best) best = y1 - y0;
  }
  y.free();
  return best / FRAMES;
}
const out: Record<string, { old: number; now: number }> = {};
for (const how of ['down', 'left', 'flying'] as const) out[how] = { old: await measure('old', how), now: await measure('new', how) };
console.log(JSON.stringify(out));
process.exit(0);
