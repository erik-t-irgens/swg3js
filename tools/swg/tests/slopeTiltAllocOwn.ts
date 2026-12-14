// Movement wave 0, part 0f: what the creatures' slope tilt makes a frame, measured with no collection between. One body's
// frame as `Mobile.animate` runs the tilt at a mixer run (`stepTilt`'s inputs written into the tilt's kept doubles, its
// `step` asked with the mid or far tier's reads, its pitch written on the drawn node through `writeInto`), on the frames
// its tier's mixer runs: walking out and back at the mid tier (every second frame) and the far (every fourth), standing
// still at the mid tier (no read once read), and with the tilt as shipped (nothing read, nothing written).
//
// The ground is asked with an argument: `wave`, a ground of the test's own that the compiler can build into the step (the
// tilt's own frame, its reads' arithmetic included, with nothing of the terrain's), or `terrain`, the game's own procedural
// terrain (`Terrain` on a hilly world of our own), where each read also makes what the terrain's own `heightAt` makes; and
// beside it the very read alone (`groundUnder`, two a run at the same cadence and the same points), so the tilt's bytes a
// read can be held to the read's own. Each mode runs in a process of its own, so the terrain's call site never sees two
// kinds of ground. Run twelve times over a mode by `slopeTiltAlloc.test.ts`, each in a fresh process; prints one line of
// JSON. As `airDragAllocOwn.ts`: frames of their own reading kept fields, from loops kept out of the optimizer, every
// number the step is handed a field it reads itself.
import v8 from 'node:v8';
import { PerformanceObserver } from 'node:perf_hooks';
import * as THREE from 'three';
import { SlopeTilt, T_DIST, T_DT, T_HEADING, T_NEAR, T_X, T_Y, T_Z, resetSlopeTilt, tuneSlopeTilt } from '../../../src/world/mobiles/slopeTilt.ts';
import { groundUnder, type ProbeTerrain, type ProbeWorld } from '../../../src/world/mobiles/groundProbe.ts';
import { Terrain } from '../../../src/world/terrain.ts';

let scavenges = 0;
new PerformanceObserver((l) => {
  scavenges += l.getEntries().length;
}).observe({ entryTypes: ['gc'] });
const turn = () => new Promise<void>((r) => setImmediate(r));
const young = () => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;

const mode = process.argv[2] === 'terrain' ? 'terrain' : 'wave';
/** A ground of our own, a gentle wave. */
class Wave implements ProbeTerrain {
  heightAt(x: number, z: number): number {
    return 3 * Math.sin(x * 0.07) + 2 * Math.cos(z * 0.05);
  }
}
/** A hilly world of our own, its ground the game's own procedural terrain (no converted terrain: the planet's noise). */
const planet = { id: 'tilt-test', seed: 7, palette: { low: 0x808080, mid: 0x808080, high: 0x808080, slope: 0x808080, shore: 0x808080 }, terrain: { base: 0, amplitude: 40, frequency: 0.012, octaves: 4, ridged: 0, flatten: 1, detail: 0 }, water: null };
const ground: ProbeTerrain = mode === 'terrain' ? (new Terrain(planet as never) as unknown as ProbeTerrain) : new Wave();
/** The world's far ground as a body inside the physics' reach sees it: the terrain answers. */
const NEAR_WORLD: ProbeWorld = { groundSolid: () => true, groundIfCached: () => null };

const DT = 1 / 60;
const LEN = 2.4;
const MID = 0.1;
/** The measure's state, fields so nothing crosses a call. */
class St {
  tilt = new SlopeTilt(LEN, MID);
  readonly node = new THREE.Group();
  frame = 0;
  every = 2;
  speed = 2.5;
  x = 0.5;
  z = 0.5;
  heading = 0.7;
  acc = 0.5;
  dist = 60.5;
  near = 35;
  /** The read alone: its points and its answers, kept. */
  readonly got = new Float64Array(2);
  calls = 0;
}
const st = new St();
/** The body walks out along its heading and back, turning round every 2,000 frames (a still one never turns). */
function move(): boolean {
  const b = st;
  b.frame++;
  if (b.speed > 0 && b.frame % 2000 === 0) b.heading += Math.PI;
  b.x += Math.sin(b.heading) * b.speed * DT;
  b.z += Math.cos(b.heading) * b.speed * DT;
  b.acc += DT;
  return b.frame % b.every === 0;
}
function frame(): void {
  if (!move()) return;
  const b = st;
  const tilt = b.tilt;
  const s = tilt.st;
  s[T_DT] = b.acc;
  s[T_X] = b.x;
  s[T_Y] = 0;
  s[T_Z] = b.z;
  s[T_HEADING] = b.heading;
  s[T_DIST] = b.dist;
  s[T_NEAR] = b.near;
  if (tilt.step(true, false, ground, NEAR_WORLD)) tilt.writeInto(b.node);
  b.acc = 0;
}
/** The read alone: `groundUnder` at the fore and hind ends, as `SlopeTilt.read` asks it, every run. */
function frameRead(): void {
  if (!move()) return;
  const b = st;
  const sh = Math.sin(b.heading);
  const ch = Math.cos(b.heading);
  const fore = MID + 0.5 * LEN;
  const hind = MID - 0.5 * LEN;
  const a = groundUnder(b.x + sh * fore, b.z + ch * fore, ground, NEAR_WORLD);
  const c = groundUnder(b.x + sh * hind, b.z + ch * hind, ground, NEAR_WORLD);
  b.got[0] = a === null ? 0 : a;
  b.got[1] = c === null ? 0 : c;
  b.calls += 2;
  b.acc = 0;
}
function run(n: number): void {
  for (let k = 0; k < n; k++) frame();
}
function runRead(n: number): void {
  for (let k = 0; k < n; k++) frameRead();
}
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(run)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(runRead)');

const WINDOW = 60000;
async function measure(kind: 'tilt' | 'read', every: number, speed: number, on: boolean): Promise<{ perFrame: number; clean: boolean; reads: number }> {
  if (on) tuneSlopeTilt({ share: 0.7, most: 35 });
  else resetSlopeTilt();
  st.tilt = new SlopeTilt(LEN, MID);
  st.every = every;
  st.speed = speed;
  st.calls = 0;
  const go = kind === 'read' ? runRead : run;
  go(30000);
  let best = Number.POSITIVE_INFINITY;
  let reads = 0;
  let clean = false;
  for (let tries = 0; tries < 4; tries++) {
    go(1000);
    globalThis.gc!({ type: 'minor' } as never);
    await turn();
    await turn();
    await turn();
    const s0 = scavenges;
    const r0 = kind === 'read' ? st.calls : 2 * st.tilt.reads;
    const y0 = young();
    go(WINDOW);
    const y1 = young();
    const r1 = kind === 'read' ? st.calls : 2 * st.tilt.reads;
    await turn();
    await turn();
    if (scavenges === s0 && y1 - y0 < best) {
      best = y1 - y0;
      reads = r1 - r0;
      clean = true;
    }
  }
  return { perFrame: best / WINDOW, clean, reads };
}

const out: Record<string, number | boolean | string> = { mode };
const cases: [string, 'tilt' | 'read', number, number, boolean][] = [
  ['off', 'tilt', 2, 2.5, false],
  ['still', 'tilt', 2, 0, true],
  ['mid', 'tilt', 2, 2.5, true],
  ['far', 'tilt', 4, 6, true],
  ['read', 'read', 2, 2.5, true],
];
for (const [name, kind, every, speed, on] of cases) {
  const m = await measure(kind, every, speed, on);
  out[name] = m.perFrame;
  out[`${name}Clean`] = m.clean;
  // Ground reads made in the clean window (each pair two), and the bytes a read.
  out[`${name}Reads`] = m.reads;
  out[`${name}PerRead`] = m.reads > 0 ? (m.perFrame * WINDOW) / m.reads : 0;
}
resetSlopeTilt();
console.log(JSON.stringify(out));
