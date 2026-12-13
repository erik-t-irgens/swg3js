// The movement pass, wave 0's own frames, measured in a fresh process with no collection between, the cleanest of four windows,
// each frame a function reading kept fields, called from a loop kept out of the optimizer (wave 2a's lesson): the view's eases
// made exact in time (0c: the aim's blend to the shoulder and back, the eye's height after a posture, through the camera's own
// `easeAim` and `easeEye`, at frame times swept from 1/30 to 1/240 s), and the air's drag (0b: `dragStep` and `flightStep` with
// the drag on). The camera's frame round the eases is today's and is not measured: it boxes a number now and then in some
// processes by the order its code was compiled in (Smoothness II's finding). Run twelve at once by `wave0Alloc.test.ts`; prints
// one line of JSON.
import v8 from 'node:v8';
import { PerformanceObserver } from 'node:perf_hooks';
import { ThirdPersonCamera } from '../../../src/core/camera.ts';
import { AIR, FLIGHT, dragStep, flightStep } from '../../../src/player/airDrag.ts';
import * as THREE from 'three';
import { SlopeTilt, TILT_VIEW } from '../../../src/world/mobiles/slopeTilt.ts';

let scavenges = 0;
new PerformanceObserver((l) => {
  scavenges += l.getEntries().length;
}).observe({ entryTypes: ['gc'] });
const turn = () => new Promise<void>((r) => setImmediate(r));
const young = () => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;

interface Part {
  bytes: number;
  frames: number;
  clean: boolean;
}

/** The frame's state: fields, so nothing crosses a call. */
class Run {
  cam = new ThirdPersonCamera(16 / 9);
  i = 0;
  v = { x: 1, y: -3, z: 0.5 };
}
const st = new Run();
const C = st.cam as unknown as { easeDt: number; eyeWant: number; aim: boolean; aimRate: number; easeAim(toAim: boolean): void; easeEye(): void };
const DTS = [1 / 30, 1 / 60, 1 / 144, 1 / 240];

function camFrame(): void {
  const s = st;
  s.i++;
  C.easeDt = DTS[s.i & 3];
  // The aim taken up for 50 frames of every 128 and let go; the posture's eye height changed every 64.
  C.aim = (s.i & 127) < 50;
  C.eyeWant = (s.i & 64) === 0 ? 1.6 : 1.05;
  C.easeEye();
  C.easeAim(C.aim);
}
function cams(n: number): void {
  for (let k = 0; k < n; k++) camFrame();
}
function dragFrame(): void {
  const s = st;
  s.i++;
  AIR.dt = DTS[s.i & 3];
  dragStep(s.v);
  if (s.v.y < -60) s.v.y = 0;
  FLIGHT.vx = s.v.x;
  FLIGHT.vy = s.v.y;
  FLIGHT.vz = s.v.z;
  flightStep();
}
function drags(n: number): void {
  for (let k = 0; k < n; k++) dragFrame();
}
/**
 * 0f, the creatures' slope tilt, as a mobile's `tiltDrawn` runs it: the group placed and turned, the distance from the camera
 * weighed, the ground's two heights written in when the tilt says they are due, the pitch stepped and the group pitched. The
 * body walks up and down a slope turning, the camera 20, 35 and 60 m off by turns. The heights are worked out here in line:
 * what the tilt owns is measured, and the reads themselves are the world's (`groundUnder` and the terrain's `heightAt`, read
 * as the body's own ground is read, the number they hand back a number made wherever the compiler does not build them in).
 */
class TiltRun {
  T = new SlopeTilt();
  g = new THREE.Group();
  pos = new THREE.Vector3(0.5, 0.5, 0.5);
  heading = 0.5;
  /** The most pitch drawn in the run, so the measure is known to have pitched. */
  most = 0.5;
  i = 0;
  constructor() {
    this.most = 0;
  }
}
const tr = new TiltRun();
const TILT_TURNS = Array.from({ length: 64 }, (_, k) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (k / 64) * Math.PI * 2));
function tiltFrame(): void {
  const s = tr;
  const T = s.T;
  s.i++;
  s.heading = ((s.i & 63) / 64) * Math.PI * 2;
  s.pos.z = ((s.i & 1023) - 512) * 0.01;
  s.pos.y = s.pos.z * 0.36 + s.pos.x * 0.05;
  const far = (s.i >> 8) % 3;
  TILT_VIEW.x = far === 0 ? 20.5 : far === 1 ? 35.5 : 60.5;
  TILT_VIEW.y = s.pos.y;
  TILT_VIEW.z = s.pos.z;
  TILT_VIEW.known = true;
  // The group placed and turned as the mobile places it (its turns from a ring made once, the harness's own calls handed
  // records only, so what is measured is the tilt's).
  s.g.position.x = s.pos.x;
  s.g.position.y = s.pos.y + 0.6;
  s.g.position.z = s.pos.z;
  s.g.quaternion.copy(TILT_TURNS[s.i & 63]);
  T.measure(s.pos);
  T.dt = DTS[s.i & 3];
  if (T.due()) {
    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    T.ahead = (s.pos.z + fz) * 0.36 + (s.pos.x + fx) * 0.05;
    T.behind = (s.pos.z - fz) * 0.36 + (s.pos.x - fx) * 0.05;
    T.known = true;
    T.along = 1;
  }
  T.feet = 0.6;
  T.step();
  T.apply(s.g);
  if (T.pitch > s.most) s.most = T.pitch;
  else if (-T.pitch > s.most) s.most = -T.pitch;
}
function tilts(n: number): void {
  for (let k = 0; k < n; k++) tiltFrame();
}
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(tilts)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(cams)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(drags)');

async function measure(run: (n: number) => void, window: number): Promise<Part> {
  run(4000);
  let best: Part = { bytes: Number.POSITIVE_INFINITY, frames: window, clean: false };
  for (let tries = 0; tries < 4; tries++) {
    run(240);
    globalThis.gc!({ type: 'minor' } as never);
    await turn();
    await turn();
    const s0 = scavenges;
    const y0 = young();
    run(window);
    const y1 = young();
    await turn();
    await turn();
    if (scavenges === s0 && y1 - y0 < best.bytes) best = { bytes: y1 - y0, frames: window, clean: true };
  }
  return best;
}

AIR.g = 20.32;
AIR.k = 0.0067;
const cam = await measure(cams, 100000);
const drag = await measure(drags, 100000);
const tilt = await measure(tilts, 100000);
console.log(JSON.stringify({ cam, drag, tilt, pitched: tr.most }));
