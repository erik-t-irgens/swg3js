// Movement wave 0, part 0c: what the exact eases make a frame, measured with no collection between. The camera's orbit with
// the aim raised and lowered and the posture's eye moving, its first person, a ship's chase and a cockpit seat (the four
// eases of the camera, each frame's seconds alternating between a sixtieth and a hundred and forty-fourth, so no one frame
// time can be folded into the eases: each frame hands one of two constants, below); the same frames on the camera as
// 6546562 had it, loaded out of git, beside them; the swim's tow damped
// (`swimStep`); and the form alone in a kept record, bare and with its snap guard, and the spacewalk's halving written by its
// parts. Run twelve times over by `frameEaseAlloc.test.ts`, each in a fresh process; prints one line of JSON. As
// `airDragAllocOwn.ts`: frames of their own reading kept fields, from loops kept out of the optimizer.
import v8 from 'node:v8';
import { PerformanceObserver } from 'node:perf_hooks';
import * as THREE from 'three';
import { ThirdPersonCamera } from '../../../src/core/camera.ts';
import { SNAP_LOG } from '../../../src/core/exactEase.ts';
import { newSwimIn, newSwimOut, swimStep, type SwimProbe } from '../../../src/player/swimStep.ts';
import { BEFORE_0C, loadOld } from './oldModules.ts';

let scavenges = 0;
new PerformanceObserver((l) => {
  scavenges += l.getEntries().length;
}).observe({ entryTypes: ['gc'] });
const turn = () => new Promise<void>((r) => setImmediate(r));
const young = () => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;

const Old = (await loadOld<{ ThirdPersonCamera: typeof ThirdPersonCamera }>(['src/core/camera.ts'], 'src/core/camera.ts', BEFORE_0C))?.ThirdPersonCamera ?? null;

/** The measure's state, fields so nothing crosses a call but what the game itself hands. */
class St {
  cam: ThirdPersonCamera = new ThirdPersonCamera(16 / 9);
  readonly input = { locked: false, mouseDX: 0, mouseDY: 0, wheel: 0 };
  readonly target = new THREE.Vector3(1.5, 0.5, -2.5);
  readonly eyes = new THREE.Vector3(1.5, 2.1, -2.5);
  readonly hull = new THREE.Quaternion(0.1, 0.2, 0.05, 0.97).normalize();
  readonly seat = new THREE.Vector3(0.5, 1.2, 0.5);
  /** The frame's seconds, moved each frame between two rates. */
  dt = 1 / 60;
  n = 0;
  readonly swim = newSwimIn();
  readonly swimOut = newSwimOut();
  readonly probe = { dt: 0.5, surface: 0.5, want: 0.5, from: 0.5, gap: 0.5, ride: 0.5, riding: false, asked: 0.5, capped: 0.5, moved: 0.5, rope: false } as SwimProbe;
  /** The form alone: a value easing toward a target by a share, and a velocity halved. */
  v = 0.5;
  t = 1.5;
  s = 0.15;
  vx = 0.5;
  vy = 0.5;
  vz = 0.5;
  mx = 0.5;
  my = 0.5;
  mz = 0.5;
  /** Every other frame a hundred and forty-fourth of a second (else every frame a sixtieth). */
  mixed = true;
}
const st = new St();
const nextDt = (s: St): void => {
  s.n++;
  s.dt = s.mixed && (s.n & 1) !== 0 ? 1 / 144 : 1 / 60;
};
// The camera's frames are handed constants the optimizer holds (the seconds and the eye each picked between two, so the
// frame time still alternates), so what the measure sees is the camera's own: a number read from a field the frame writes
// and handed to a call is one made by the harness, not by the camera (the first survey of this test saw 16 to 32 bytes a
// frame of exactly that).
const DT60 = 1 / 60;
const DT144 = 1 / 144;
function frameOrbit(): void {
  const s = st;
  s.n++;
  s.cam.aim = (s.n & 63) < 32;
  s.cam.update(s.input as never, s.target, null, s.mixed && (s.n & 1) !== 0 ? DT144 : DT60, null, 1, (s.n & 127) < 64 ? 1.5 : 0.9);
}
function frameFirst(): void {
  const s = st;
  s.n++;
  s.cam.update(s.input as never, s.target, null, s.mixed && (s.n & 1) !== 0 ? DT144 : DT60, s.eyes, 1, (s.n & 127) < 64 ? 1.5 : 0.9);
}
function frameChase(): void {
  const s = st;
  s.n++;
  s.cam.chase(s.input as never, s.mixed && (s.n & 1) !== 0 ? DT144 : DT60, s.target, s.hull, 0.5, 8, s.seat, null);
}
function frameCockpit(): void {
  const s = st;
  s.n++;
  s.cam.cockpit(s.input as never, s.mixed && (s.n & 1) !== 0 ? DT144 : DT60, s.eyes, s.hull, 0.5);
}
function frameSwim(): void {
  const s = st;
  nextDt(s);
  const w = s.swim;
  w.dt = s.dt;
  w.vel.x = 12.5;
  w.vel.z = -3.5;
  w.vel.y = 0.5;
  swimStep(w, s.probe, s.swimOut);
}
function frameForm(): void {
  const s = st;
  nextDt(s);
  // The constant share, the guarded share (a dial's), and the spacewalk's halving by its parts.
  s.v += (s.t - s.v) * -Math.expm1(Math.log1p(-10 / 60) * (s.dt * 60));
  s.v += (s.t - s.v) * -Math.expm1(Math.max(SNAP_LOG, Math.log1p(-s.s)) * (s.dt * 60));
  const inv = 1 / s.dt;
  const keep = Math.pow(0.5, s.dt * 60);
  s.vx = s.mx * inv * keep;
  s.vy = s.my * inv * keep;
  s.vz = s.mz * inv * keep;
  s.t = s.t > 1 ? 0.5 : 1.5;
}
/** The control: a number handed back from a call the optimizer is kept out of, which must show as made. */
function handedBack(x: number): number {
  return x * 1.5 + 0.25;
}
function frameControl(): void {
  const s = st;
  nextDt(s);
  s.v = handedBack(s.dt);
}
function runControl(n: number): void {
  for (let k = 0; k < n; k++) frameControl();
}
function runOrbit(n: number): void {
  for (let k = 0; k < n; k++) frameOrbit();
}
function runFirst(n: number): void {
  for (let k = 0; k < n; k++) frameFirst();
}
function runChase(n: number): void {
  for (let k = 0; k < n; k++) frameChase();
}
function runCockpit(n: number): void {
  for (let k = 0; k < n; k++) frameCockpit();
}
function runSwim(n: number): void {
  for (let k = 0; k < n; k++) frameSwim();
}
function runForm(n: number): void {
  for (let k = 0; k < n; k++) frameForm();
}
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(runOrbit)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(runFirst)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(runChase)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(runCockpit)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(runSwim)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(runForm)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(runControl)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(handedBack)');

type Kind = 'orbit' | 'first' | 'chase' | 'cockpit' | 'swim' | 'form' | 'control';
const RUNS: Record<Kind, (n: number) => void> = { orbit: runOrbit, first: runFirst, chase: runChase, cockpit: runCockpit, swim: runSwim, form: runForm, control: runControl };
const WINDOW = 60000;
async function measure(kind: Kind, Cls: typeof ThirdPersonCamera, mixed: boolean): Promise<{ perFrame: number; clean: boolean; moved: boolean }> {
  st.mixed = mixed;
  st.cam = new Cls(16 / 9);
  // Zoomed into the eyes for the first person (the wheel's own way there), out at the orbit otherwise.
  if (kind === 'first') {
    st.cam.zoomTarget = 0;
    st.cam.distance = 0;
  }
  st.cam.aimRate = 0.2775;
  st.n = 0;
  const w = st.swim;
  w.towed = true;
  w.towFriction = 6;
  w.towDamp = 2;
  w.towRx = 0.6;
  w.towRz = 0.8;
  w.towVx = 3.5;
  w.towVz = -2.5;
  w.depth = 1.3;
  w.posY = -0.2;
  const run = RUNS[kind];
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
  // That the frames did the work measured: the aim and the eye moving in the orbit, the view at the eyes in first person,
  // the aim settled in the chase and the cockpit, the tow and the form writing numbers.
  const c = st.cam as unknown as { eyeHeight: number; firstPerson: boolean; aimAmount: number };
  const moved =
    kind === 'orbit' ? c.aimAmount > 0.01 && c.aimAmount < 0.99 && !c.firstPerson : kind === 'first' ? c.firstPerson && c.eyeHeight !== 1.5 : kind === 'swim' ? Number.isFinite(st.swim.vel.x) : kind === 'form' ? Number.isFinite(st.v) && st.vx > 0 : kind === 'control' ? st.v > 0.25 : Number.isFinite(c.aimAmount);
  return { perFrame: best / WINDOW, clean, moved };
}

// The frame's seconds moving between two rates, today's camera and the rest; then the camera's four at a sixtieth every
// frame, today's and 6546562's (the same path to the bit, so the same numbers made unless a line of the part makes one),
// in the order the parent hands (`old` first in every other process, so neither copy always meets the optimizer first).
const out: Record<string, number | boolean> = { old: !!Old };
const kinds: Kind[] = ['orbit', 'first', 'chase', 'cockpit', 'swim', 'form', 'control'];
for (const kind of kinds) {
  const m = await measure(kind, ThirdPersonCamera, true);
  out[kind] = m.perFrame;
  out[`${kind}Clean`] = m.clean;
  out[`${kind}Moved`] = m.moved;
}
const oldFirst = process.argv[2] === 'old';
for (const kind of ['orbit', 'first', 'chase', 'cockpit'] as const) {
  for (const which of oldFirst ? ['old', 'now'] : ['now', 'old']) {
    if (which === 'old' && !Old) continue;
    const m = await measure(kind, which === 'old' ? Old! : ThirdPersonCamera, false);
    out[`${which}60_${kind}`] = m.perFrame;
    out[`${which}60_${kind}Clean`] = m.clean;
  }
  // 6546562's at the two rates as well, for the record (its eases take a share a frame, so its view settles in fewer frames).
  if (Old) {
    const m = await measure(kind, Old, true);
    out[`old_${kind}`] = m.perFrame;
    out[`old_${kind}Clean`] = m.clean;
  }
}
console.log(JSON.stringify(out));
