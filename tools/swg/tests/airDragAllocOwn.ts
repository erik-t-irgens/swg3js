// Movement wave 0, part 0b2: what the air's drag makes a frame, measured with no collection between. Jedi Academy's step
// with the dial on at 55 m/s, in the air under a diagonal stick's analog command (the common air branch, the split after the
// accelerate), on the ground (the split not taken), and a landing every other frame; with the dial off and the air dragging
// (the lines of before, the flag read and nothing done); and the split alone in a kept record (`AirSplit.run`, as the
// player's 'swg' profile runs it). Run twelve times over by `airDragAlloc.test.ts`, each in a fresh process; prints one line
// of JSON. As `jumpAllocOwn.ts`: frames of their own reading kept fields, from loops kept out of the optimizer, every number
// the step is handed a constant or a field it reads itself.
import v8 from 'node:v8';
import { PerformanceObserver } from 'node:perf_hooks';
import * as THREE from 'three';
import { JKA, JkaMovement, UNIT, type MoveCommand } from '../../../src/player/jkaMove.ts';
import { AirSplit, resetAirDrag, tuneAirDrag } from '../../../src/player/airDrag.ts';

let scavenges = 0;
new PerformanceObserver((l) => {
  scavenges += l.getEntries().length;
}).observe({ entryTypes: ['gc'] });
const turn = () => new Promise<void>((r) => setImmediate(r));
const young = () => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;

const DT = 1 / 60;
const cmdOf = (): MoveCommand => ({ forward: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0), fmove: 0.7, smove: 0.45, walk: false, crouch: false, roll: false, jump: false, jumpPressed: false, attack: false, speedScale: 1 });

/** The measure's state, fields so nothing crosses a call. */
class St {
  jka: JkaMovement | null = null;
  readonly vel = new THREE.Vector3();
  readonly pos = new THREE.Vector3(0, 1.5, 0);
  readonly cmd = cmdOf();
  grounded = false;
  vx = 0.5;
  vy = 0.5;
  vz = 0.5;
  readonly pool = { value: 100.5 };
  readonly kept = { value: 0.5, spend: (n: number): void => void (this.pool.value = Math.max(0, this.pool.value - n)) };
  readonly split = new AirSplit();
  /** The move as the player adds it (its place moved by the velocity and the step's offsets), kept so it is read. */
  mx = 0.5;
  my = 0.5;
  mz = 0.5;
}
const st = new St();
function frameStep(): void {
  const s = st;
  const fs = s.kept;
  fs.value = s.pool.value;
  const j = s.jka!;
  j.airDrags = true;
  j.step(DT, s.vel, s.pos, s.grounded, s.cmd, fs);
  s.mx = s.vel.x * DT + j.moveAddX;
  s.my = s.vel.y * DT + j.moveLift;
  s.mz = s.vel.z * DT + j.moveAddZ;
  const v = s.vel;
  v.x = s.vx;
  v.y = s.vy;
  v.z = s.vz;
}
function frameLand(): void {
  const s = st;
  const fs = s.kept;
  fs.value = s.pool.value;
  s.grounded = !s.grounded;
  const v = s.vel;
  v.x = 1.2;
  v.y = -3.1;
  v.z = -0.7;
  s.pos.y = s.grounded ? 1.4 : 1.5;
  const j = s.jka!;
  j.airDrags = true;
  j.step(DT, s.vel, s.pos, s.grounded, s.cmd, fs);
  s.my = j.moveLift;
}
function frameSplit(): void {
  const s = st;
  const a = s.split;
  a.vx = s.vx;
  a.vy = s.vy;
  a.vz = s.vz;
  a.g = 20.32;
  a.k = 0.0067;
  a.dt = DT;
  a.run();
  s.mx = a.offX;
  s.my = a.offY;
  s.mz = a.offZ;
}
function runStep(n: number): void {
  for (let k = 0; k < n; k++) frameStep();
}
function runLand(n: number): void {
  for (let k = 0; k < n; k++) frameLand();
}
function runSplit(n: number): void {
  for (let k = 0; k < n; k++) frameSplit();
}
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(runStep)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(runLand)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(runSplit)');

const WINDOW = 60000;
async function measure(kind: 'step' | 'land' | 'split', grounded: boolean, on: boolean): Promise<{ perFrame: number; clean: boolean }> {
  if (on) tuneAirDrag({ terminal: 55 });
  else resetAirDrag();
  const j = new JkaMovement();
  j.forceLevel = 3;
  j.reset();
  st.jka = j;
  st.grounded = grounded;
  st.vx = grounded ? 3.1 : 1.2;
  st.vy = grounded ? 0 : 2.5;
  st.vz = grounded ? 1.7 : -0.7;
  st.vel.set(st.vx, st.vy, st.vz);
  const run = kind === 'land' ? runLand : kind === 'split' ? runSplit : runStep;
  run(30000);
  let best = Number.POSITIVE_INFINITY;
  let clean = false;
  for (let tries = 0; tries < 4; tries++) {
    run(1000);
    globalThis.gc!({ type: 'minor' } as never);
    await turn();
    await turn();
    const s0 = scavenges;
    const y0 = young();
    run(WINDOW);
    const y1 = young();
    await turn();
    await turn();
    if (scavenges === s0 && y1 - y0 < best) {
      best = y1 - y0;
      clean = true;
    }
  }
  return { perFrame: best / WINDOW, clean };
}

const out: Record<string, number | boolean> = {};
const cases: [string, 'step' | 'land' | 'split', boolean, boolean][] = [
  ['dragAir', 'step', false, true],
  ['dragGround', 'step', true, true],
  ['dragLand', 'land', false, true],
  ['offAir', 'step', false, false],
  ['split', 'split', false, true],
];
for (const [name, kind, grounded, on] of cases) {
  const m = await measure(kind, grounded, on);
  out[name] = m.perFrame;
  out[`${name}Clean`] = m.clean;
}
// That the air frames took the split (a lift other than the drag-free one, level parts of the move) and the ground's none.
tuneAirDrag({ terminal: 55 });
const j = new JkaMovement();
j.forceLevel = 3;
j.reset();
j.airDrags = true;
const v = new THREE.Vector3(1.2, 2.5, -0.7);
j.step(DT, v, new THREE.Vector3(0, 1.5, 0), false, cmdOf(), { value: 100, spend: () => {} });
out.airSplit = j.moveAddX !== 0 && j.moveAddZ !== 0 && Math.abs(j.moveLift - 0.5 * JKA.gravity * UNIT * DT * DT) > 1e-9;
resetAirDrag();
console.log(JSON.stringify(out));
