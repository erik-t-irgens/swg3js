// The movement pass, wave 0b: the air's drag (his Q29 and Q30, the research's 2.21), at nought today. Held here:
//  1. the dials: strength `move.airDrag` starts at 0 (today exactly), the terminal speed `move.airTerminal` at 55 m/s (his
//     answer's proposal), both sliders in the debug menu under `move`, each set through `tuneMove`;
//  2. at nought nothing changes: Jedi Academy's movement steps the very velocities and leads the code before the drag stepped,
//     to the bit, through a jump, a fall, a roll carried off an edge and a running jump (`JkaMovement.step` alone, today's
//     against the jump's mend's, loaded out of git); the climbing let-go flights and the plain profile take gravity whole there
//     (their traces are the climbing suites' own, unchanged);
//  3. with drag, a fall from rest tops out at the same speed at 20, 30, 60, 144 and 240 frames a second: the split's own
//     sqrt(g/k + (g dt / 2)^2), within 3 mm/s of the dial, through the movement's step and through a let-go flight's step alike;
//  4. with drag at its full strength the plain jump stands a few millimetres lower (the research's 0.4 cm at 55 m/s), about the
//     same at every rate, and a let-go's flight carries a little short;
//  5. the drag's steps make nothing (`dragStep`, `flightStep`, a hundred thousand of each).
//
// Run: node tools/swg/tests/airDrag.test.ts
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import * as THREE from 'three';
import { JKA, JkaMovement, UNIT, type MoveCommand } from '../../../src/player/jkaMove.ts';
import { AIR, FLIGHT, airDragSet, dragStep, flightStep, terminalSpeed } from '../../../src/player/airDrag.ts';
import { MOVE_TUNE, MOVE_TUNE_SHIPPED, resetMoveTune, tuneMove } from '../../../src/anim/moveTune.ts';
import { MOVE_DIALS } from '../../../src/anim/moveDials.ts';
import { loadOld } from './oldModules.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

/** The commit before the drag (the jump's mend). */
const BEFORE = '3f3edfa';
const RATES = [20, 30, 60, 144, 240] as const;
/** Jedi Academy's gravity, m/s^2; and the climbing flights' own (`climb.swingGravity`'s start). */
const G = JKA.gravity * UNIT;
const CLIMB_G = 9.81;
const cmd = (): MoveCommand => ({ forward: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0), fmove: 0, smove: 0, walk: false, crouch: false, roll: false, jump: false, jumpPressed: false, attack: false, speedScale: 1 });
const force = { value: 100, spend: () => undefined };
/** The drag's strength per metre for gravity `g` as the dials stand. */
const kOf = (g: number): number => {
  AIR.g = g;
  airDragSet();
  return AIR.k;
};

// ---- 1. the dials ---------------------------------------------------------------------------------------------------------------
resetMoveTune();
ok(MOVE_TUNE_SHIPPED.airDrag === 0 && MOVE_TUNE_SHIPPED.airTerminal === 55, "1: the drag ships at nought (today exactly) and the terminal speed at 55 m/s (his answer's proposal)");
ok(kOf(G) === 0 && kOf(CLIMB_G) === 0, '1: at nought the drag has no strength, so every caller takes gravity whole');
const keys = MOVE_DIALS.groups.flatMap((g) => g.dials.map((d) => d.key));
ok(keys.includes('tune.airDrag') && keys.includes('tune.airTerminal'), '1: both are sliders in the debug menu under `move`');
const words = tuneMove({ airDrag: -1, airTerminal: 1 });
ok(MOVE_TUNE.airDrag === 0 && MOVE_TUNE.airTerminal === 10 && words.length === 2, `1: a typed value is held to its range, in words (${words.join('; ')})`);
resetMoveTune();

// ---- 2. at nought: the movement's velocity is the old one's to the bit ------------------------------------------------------
const oldMove = await loadOld<{ JkaMovement: typeof JkaMovement }>(['src/player/jkaMove.ts'], 'src/player/jkaMove.ts', BEFORE);
if (oldMove) {
  const runs: [string, (i: number, c: MoveCommand) => boolean][] = [
    ['a jump held to its top and down again', (i, c) => ((c.jump = i < 40), (c.jumpPressed = i === 0), i === 0)],
    ['a fall from rest, strafing', (_i, c) => ((c.smove = 1), false)],
    ['a roll begun on the ground and carried off an edge', (i, c) => ((c.fmove = 1), (c.roll = i === 0), i === 0)],
    ['a running jump with air control', (i, c) => ((c.fmove = 1), (c.smove = i > 10 ? -1 : 0), (c.jump = i < 3), (c.jumpPressed = i === 0), i < 2)],
  ];
  for (const [what, script] of runs) {
    for (const fps of [30, 144]) {
      const dt = 1 / fps;
      const make = (M: typeof JkaMovement) => {
        const m = new M();
        m.forceLevel = 3;
        return { m, vel: new THREE.Vector3(), pos: new THREE.Vector3(0, 5, 0) };
      };
      const a = make(JkaMovement);
      const b = make(oldMove.JkaMovement);
      let same = true;
      for (let i = 0; i < 120 && same; i++) {
        const ca = cmd();
        const cb = cmd();
        const ground = script(i, ca);
        script(i, cb);
        a.m.step(dt, a.vel, a.pos, ground, ca, force);
        b.m.step(dt, b.vel, b.pos, ground, cb, force);
        same = Object.is(a.vel.x, b.vel.x) && Object.is(a.vel.y, b.vel.y) && Object.is(a.vel.z, b.vel.z) && Object.is(a.m.lead.x, b.m.lead.x) && Object.is(a.m.lead.y, b.m.lead.y) && Object.is(a.m.lead.z, b.m.lead.z);
        a.pos.addScaledVector(a.vel, dt);
        b.pos.addScaledVector(b.vel, dt);
      }
      ok(same, `2: drag at nought, ${what}, ${fps} fps: the velocity and the lead are the jump's mend's to the bit, every frame`);
    }
  }
} else console.log('note 2: no git history here, so the movement before the drag was not run beside it');

// ---- 3. with drag: the same top speed at every rate -------------------------------------------------------------------------
/** A fall from rest through the movement's own step for `seconds`: the speed at its end. */
function fallJka(fps: number, seconds: number): number {
  const m = new JkaMovement();
  m.forceLevel = 0;
  const vel = new THREE.Vector3();
  const pos = new THREE.Vector3(0, 1e6, 0);
  const dt = 1 / fps;
  const c = cmd();
  for (let i = 0; i < seconds * fps; i++) m.step(dt, vel, pos, false, c, force);
  return -vel.y;
}
/** A let-go's flight on fixed steps `h` from a level speed `vx`, as the climbing's flights step it: the speed at its end and the way. */
function flight(h: number, seconds: number, vx: number): { v: number; x: number; y: number } {
  let x = vx;
  let y = 0;
  let z = 0;
  let px = 0;
  let py = 0;
  const k = kOf(CLIMB_G);
  for (let i = 0; i < Math.round(seconds / h); i++) {
    if (k > 0) {
      AIR.g = CLIMB_G;
      AIR.k = k;
      AIR.dt = h;
      FLIGHT.vx = x;
      FLIGHT.vy = y;
      FLIGHT.vz = z;
      flightStep();
      px += FLIGHT.dx;
      py += FLIGHT.dy;
      x = FLIGHT.vx;
      y = FLIGHT.vy;
      z = FLIGHT.vz;
    } else {
      px += x * h;
      py += y * h - 0.5 * CLIMB_G * h * h;
      y -= CLIMB_G * h;
    }
  }
  return { v: Math.sqrt(x * x + y * y + z * z), x: px, y: py };
}
tuneMove({ airDrag: 1, airTerminal: 55 });
const k = kOf(G);
const tops = RATES.map((fps) => fallJka(fps, 40));
RATES.forEach((fps, i) => {
  const want = terminalSpeed(G, k, 1 / fps);
  ok(Math.abs(tops[i] - want) < 1e-3 && Math.abs(tops[i] - 55) < 0.003, `3: drag 1, top speed 55 m/s, ${fps} fps: a fall from rest tops out at ${tops[i].toFixed(4)} m/s after 40 s (the split's own ${want.toFixed(4)}, within 3 mm/s of the dial)`);
});
ok(Math.max(...tops) - Math.min(...tops) < 0.003, `3: and the rates agree within 3 mm/s (${((Math.max(...tops) - Math.min(...tops)) * 1000).toFixed(2)} mm/s apart from 20 to 240 fps)`);
const flown = flight(1 / 60, 40, 0);
ok(Math.abs(flown.v - terminalSpeed(CLIMB_G, kOf(CLIMB_G), 1 / 60)) < 1e-3 && Math.abs(flown.v - 55) < 0.003, `3: a climbing let-go's flight under its own gravity tops out at the dial's speed too (${flown.v.toFixed(4)} m/s)`);
{
  const v = { x: 3, y: 2, z: -1 };
  AIR.g = G;
  AIR.k = kOf(G);
  AIR.dt = 1 / 60;
  dragStep(v);
  FLIGHT.vx = 3;
  FLIGHT.vy = 2;
  FLIGHT.vz = -1;
  flightStep();
  ok(Object.is(v.x, FLIGHT.vx) && Object.is(v.y, FLIGHT.vy) && Object.is(v.z, FLIGHT.vz), "3: a let-go flight's step and the movement's air step are the same split to the bit");
}

// ---- 4. the jump with drag, and a let-go's carry -----------------------------------------------------------------------------
/** The plain jump's top through the movement's own step and the mend's average-speed move, from the ground at `fps`. */
function jumpTop(fps: number): number {
  const m = new JkaMovement();
  m.forceLevel = 0;
  const vel = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const dt = 1 / fps;
  let top = 0;
  let grounded = true;
  for (let i = 0; i < 2 * fps; i++) {
    const c = cmd();
    c.jump = i === 0;
    c.jumpPressed = i === 0;
    m.step(dt, vel, pos, grounded, c, force);
    pos.x += (vel.x + m.lead.x) * dt;
    pos.y += (vel.y + m.lead.y) * dt;
    pos.z += (vel.z + m.lead.z) * dt;
    grounded = false;
    if (pos.y > top) top = pos.y;
    if (pos.y < 0) break;
  }
  return top;
}
resetMoveTune();
const plain = RATES.map(jumpTop);
tuneMove({ airDrag: 1, airTerminal: 55 });
const dragged = RATES.map(jumpTop);
const lost = RATES.map((_, i) => plain[i] - dragged[i]);
RATES.forEach((fps, i) => {
  ok(lost[i] > 0.001 && lost[i] < 0.01, `4: ${fps} fps: with drag at full strength the plain jump tops out ${(lost[i] * 1000).toFixed(1)} mm lower (${dragged[i].toFixed(4)} against ${plain[i].toFixed(4)} m)`);
});
ok(Math.max(...lost) - Math.min(...lost) < 0.002, `4: and it loses about the same at every rate (${(Math.min(...lost) * 1000).toFixed(1)} to ${(Math.max(...lost) * 1000).toFixed(1)} mm)`);
const carry = flight(1 / 60, 1, 6);
tuneMove({ airDrag: 0 });
const carry0 = flight(1 / 60, 1, 6);
ok(carry.x < carry0.x && carry.x > 5.6 && Math.abs(carry0.x - 6) < 1e-9, `4: a let-go's flight at 6 m/s carries ${carry.x.toFixed(3)} m in a second with drag at full strength, ${carry0.x.toFixed(3)} m without`);
resetMoveTune();

// ---- 5. the drag's steps make nothing ----------------------------------------------------------------------------------------
{
  const young = () => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;
  const v = { x: 1, y: -3, z: 0.5 };
  AIR.g = G;
  AIR.k = 0.003;
  AIR.dt = 1 / 60;
  const run = (n: number) => {
    for (let i = 0; i < n; i++) {
      dragStep(v);
      FLIGHT.vx = v.x;
      FLIGHT.vy = v.y;
      FLIGHT.vz = v.z;
      flightStep();
    }
  };
  run(20000);
  let best = Infinity;
  for (let tries = 0; tries < 8; tries++) {
    const y0 = young();
    run(100000);
    const y1 = young();
    if (y1 >= y0) best = Math.min(best, y1 - y0);
  }
  // (One number made a step would be 16 bytes each, 3.2 MB over the run; what is left is the loop's own warm-up.)
  ok(best < 32768, `5: a hundred thousand of each of the drag's steps make ${best} bytes (under 32 KB, where one number a step would make 3.2 MB: nothing a step)`);
}

console.log(`\n${checks} checks passed`);
