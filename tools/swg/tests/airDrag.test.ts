// Movement wave 0, part 0b2: the air's drag (src/player/airDrag.ts), shipped at nought (off) until the owner turns it on.
// Quadratic drag, its exact step s/(1+k·s·dt) between two halves of the frame's gravity, the body moved at the average of the
// frame's first and last velocity; its one dial the fastest fall in m/s (k = g/Vt²). Held here, on the game's own step and
// through the grapple's harness on the real Rapier:
//
//  1. The dial: off as shipped (k = 0), its words, the debug menu's slider and the line it copies, the main's wiring, and the
//     hook's table untouched (127 keys: a 128th boxes the hook's frame, `remoteRopes.test.ts` counts them).
//  2. With the dial off, Jedi Academy's step is commit 1's (723eb4c, out of git) to the bit by Object.is over random
//     commands, speeds, frame times, walls and rolls (each of the four places that take gravity reached), told the air drags
//     the body or not; and so it is with the dial on where the caller says the body is out of the air (in water, on the
//     boots): its velocity, its report, its lift and its state, the move's level parts nought (+0) throughout.
//  3. With the dial on at 55 m/s (the comment's proposal; the test's own setting, never the shipped one): a 300 m fall from
//     rest at 20, 30, 60, 144 and 240 frames a second, exact and jittered, against v = Vt·tanh(g·t/Vt) and
//     d = (Vt²/g)·ln cosh(g·t/Vt) at every frame and against the very step at 1e-4 s; the terminal speed the split settles at;
//     the plain jump (its rise and fall's closed forms, its top and its landing) and a running jump (no closed form) against
//     the 1e-4 s steps.
//  4. The aimed hop and the drop's clock: `riseSpeed` and `fallTime` against the fine steps, and the ledges' small jump off
//     through the harness rising its `offUp` with the drag on as with it off, where the drag-free launch falls short.
//  5. The grapple's let-go flight through the harness, drag on and off, against the step alone from the same release.
//  6. The drop test of PHYSICS-NAV's 2.2, drag on and off: every drop stands on its floor in the end, and with the drag on
//     comes down no faster than the dial's speed; the dips under the floor on the way are noted, not held (the drag caps the
//     speed and is not the fix for a body passing a floor: two frames at 55 m/s at 144 fps are 0.76 m, twice the capsule's
//     0.35 m radius and more).
//  7. Aboard a flying hull, adrift and on the boots, held as the player's own lines (no node test builds a `Player`): aboard,
//     the body is moved into the room's own physics world with the room's place and no speed, so the step is handed the
//     room's velocity and the drag is the room's still air by construction; adrift the suit takes no step; on the boots the
//     caller says no air. Run: what handing the step the world's speed aboard would do instead.
//
// Run: node tools/swg/tests/airDrag.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { AIR_DRAG, AIR_DRAG_INV, AIR_DRAG_RANGE, AirSplit, airDragK, fallTime, resetAirDrag, riseSpeed, tuneAirDrag } from '../../../src/player/airDrag.ts';
import { AIR_DRAG_DIALS, airDragDialsFor } from '../../../src/player/airDragDials.ts';
import { allDials, movedLine, resetDials, type NumberDial } from '../../../src/ui/dials.ts';
import { JKA, JkaMovement, UNIT, type MoveCommand, type MoveEvents } from '../../../src/player/jkaMove.ts';
import { GRAPPLE_TUNE } from '../../../src/player/grapple.ts';
import { CLIMB_TUNE, climbSmoothBefore, resetClimbTune } from '../../../src/anim/climbTune.ts';
import { lipPiece } from '../../../src/anim/climbCourse.ts';
import * as H from './grappleBody.ts';
import { bodyAt, jump, runUntil, standPiece, tap } from './climbCourseBody.ts';
import { loadOld } from './oldModules.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (s: string) => console.log(`note ${s}`);
const mm = (m: number) => (m * 1000).toFixed(3);
const e3 = (x: number) => x.toExponential(2);

/** Commit 1 of part 0b (the jump mend), the code this part builds on. */
const BEFORE = '723eb4c';
const G = JKA.gravity * UNIT;
const RATES = [20, 30, 60, 144, 240];
/** The comment's proposal, as this test's own setting (the dial ships off). */
const VT = 55;
const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

/** A small seeded random (mulberry32), so every run draws the same states. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- 1. the dial -------------------------------------------------------------------------------------------------------------
resetAirDrag();
{
  ok(AIR_DRAG.terminal === 0 && AIR_DRAG_INV[0] === 0 && airDragK(G) === 0, 'the drag ships off: the fastest fall 0 (off), its register nought, k = 0');
  ok(tuneAirDrag({ terminal: VT }).length === 0 && AIR_DRAG.terminal === VT && AIR_DRAG_INV[0] === 1 / (VT * VT), 'tune({ terminal: 55 }) turns it on, its register 1/Vt²');
  const k = airDragK(G);
  ok(Math.abs(k - 0.0067) < 5e-5 && Math.abs(Math.sqrt(G / k) - VT) < 1e-9, `at 55 m/s the drag is ${k.toFixed(5)} per metre (the research's 0.0067), and the speed it holds a fall to is the dial's (√(g/k) = ${Math.sqrt(G / k).toFixed(6)})`);
  const refused: [unknown, string][] = [
    [{ terminal: -1 }, 'below nought'],
    [{ terminal: Number.NaN }, 'not a number'],
    [{ terminal: Number.POSITIVE_INFINITY }, 'not finite'],
    [{ terminal: '55' }, 'a string'],
    [{ drag: 3 }, 'a key it has not'],
  ];
  for (const [patch, why] of refused) {
    const w = tuneAirDrag(patch);
    ok(w.length === 1 && /^airDrag: /.test(w[0]) && AIR_DRAG.terminal === VT && AIR_DRAG_INV[0] === 1 / (VT * VT), `refused in words, nothing moved: ${why} (${w[0]})`);
  }
  ok(tuneAirDrag(null).length === 1 && tuneAirDrag(7).length === 1 && AIR_DRAG.terminal === VT, 'and so is a tune that is no record');
  ok(tuneAirDrag({ terminal: 0 }).length === 0 && AIR_DRAG_INV[0] === 0 && airDragK(G) === 0, 'tune({ terminal: 0 }) turns it off, k = 0');
  tuneAirDrag({ terminal: 40 });
  resetAirDrag();
  ok(AIR_DRAG.terminal === 0 && AIR_DRAG_INV[0] === 0, 'reset puts it back off');
  const dials = allDials(AIR_DRAG_DIALS);
  const d = dials[0] as NumberDial;
  ok(airDragDialsFor('airDrag') === AIR_DRAG_DIALS && airDragDialsFor('move') === null && dials.length === 1 && d.kind === 'number' && d.key === 'tune.terminal' && d.min === 0 && d.min === AIR_DRAG_RANGE.min && d.max === AIR_DRAG_RANGE.max && d.unit === 'm/s' && AIR_DRAG_DIALS.shipped.get('tune.terminal') === 0, "the debug menu's one dial for `airDrag`: the fastest fall in m/s, 0 (off) at its foot, shipped at 0");
  ok(d.set(VT).length === 0 && AIR_DRAG.terminal === VT && movedLine(AIR_DRAG_DIALS) === `__debug.airDrag({ tune: { terminal: ${VT} } })` && d.text?.(VT) === '198 km/h' && d.text?.(0) === 'off', `moved, it sets the drag through the helper's own setter and copies out the helper's own line (${movedLine(AIR_DRAG_DIALS)})`);
  resetDials(AIR_DRAG_DIALS);
  ok(AIR_DRAG.terminal === 0 && movedLine(AIR_DRAG_DIALS) === '', 'reset from the menu, it is off again and nothing is moved');
  const src = read('../../../src/player/airDrag.ts');
  ok(src.includes('terminal: 0,') && src.includes('Proposed for when he turns it on: 55') && src.includes('would let the same body fall at 79'), "the table's comment says why it ships off and proposes 55 (the research's), with the 79 real air at the doubled gravity would give");
  const main = read('../../../src/main.ts');
  ok(main.includes('?? moveDialsFor(helper) ?? airDragDialsFor(helper) ??') && main.includes('airDrag: (o: { tune?: unknown; reset?: boolean } = {}) => this.airDragDebug(o),'), 'the debug menu is handed its dial and `__debug.airDrag` is its helper');
  ok(Object.keys(GRAPPLE_TUNE).length === 127 && !('terminal' in GRAPPLE_TUNE) && !('airDrag' in GRAPPLE_TUNE), "the hook's table is untouched: 127 keys, the drag's number in a table of its own");
}

// ---- 2. with the dial off, the step is commit 1's to the bit ------------------------------------------------------------------
type Jka = typeof JkaMovement;
const oldMove = await loadOld<{ JkaMovement: Jka }>(['src/player/jkaMove.ts'], 'src/player/jkaMove.ts', BEFORE);
if (!oldMove) note(`git cannot hand over the step at ${BEFORE}: its comparison is skipped`);
function sameEv(a: MoveEvents, b: MoveEvents): boolean {
  const h = (v: THREE.Vector3 | null) => (v ? [v.x, v.y, v.z] : null);
  const ha = h(a.heading);
  const hb = h(b.heading);
  const headSame = ha === null || hb === null ? ha === hb : ha.every((x, i) => Object.is(x, hb[i]));
  return a.jumped === b.jumped && a.forceJumpStarted === b.forceJumpStarted && a.flip === b.flip && a.rolled === b.rolled && Object.is(a.landed, b.landed) && a.forceLanded === b.forceLanded && Object.is(a.damage, b.damage) && a.special === b.special && headSame && Object.is(a.rollSaved, b.rollSaved) && Object.is(a.fell, b.fell);
}
if (oldMove) {
  /** One run: `mode` 0 the dial off and the air dragging, 1 the dial off and no air, 2 the dial on and no air. */
  const fuzz = (seed: number, mode: number, runs: number, steps: number) => {
    const R = rng(seed);
    const pick = <T>(xs: readonly T[]) => xs[Math.floor(R() * xs.length)];
    const SHARES = [0, -0, 1, -1, 0.5, -0.5, 0.3, -0.7, Math.SQRT1_2, 1e-8];
    const share = () => (R() < 0.5 ? pick(SHARES) : R() * 2 - 1);
    const speed = () => (R() < 0.3 ? pick([0, -0, 0.3, -2.5, 5.5, -9.81, 25, -40]) : (R() * 2 - 1) * 12);
    let differ = '';
    let n = 0;
    const seen = { air: 0, rollAir: 0, release: 0, wallRun: 0, landings: 0 };
    for (let r = 0; r < runs && !differ; r++) {
      const level = r & 3;
      const a = new oldMove.JkaMovement();
      const b = new JkaMovement();
      a.forceLevel = level;
      b.forceLevel = level;
      a.reset();
      b.reset();
      b.airDrags = mode === 0;
      if (mode === 2) tuneAirDrag({ terminal: VT });
      else resetAirDrag();
      const fa = { value: 100, spend: (x: number) => (fa.value = Math.max(0, fa.value - x)) };
      const fb = { value: 100, spend: (x: number) => (fb.value = Math.max(0, fb.value - x)) };
      const va = new THREE.Vector3(speed(), speed(), speed());
      const vb = va.clone();
      const pa = new THREE.Vector3(0, R() * 3, 0);
      const pb = pa.clone();
      let grounded = R() < 0.5;
      const dt0 = 1 / pick(RATES);
      for (let i = 0; i < steps && !differ; i++) {
        // The walls, the floor ahead and the ground below, as one list of answers drawn for this step, each body reading it
        // in the order its step asks (the same order, while the two are the same code).
        const answers = Array.from({ length: 12 }, () => R());
        const asker = () => {
          let at = 0;
          const next = () => answers[at++ % answers.length];
          const probe = (dir: THREE.Vector3): THREE.Vector3 | null => {
            const u = next();
            if (u < 0.35) return null;
            return new THREE.Vector3(-dir.x, u < 0.6 ? 0 : u < 0.8 ? 0.1 : 0.3, -dir.z);
          };
          return { probe, floorAhead: () => next() < 0.5, groundDistance: () => (next() < 0.5 ? 40 : null) };
        };
        const fwd = new THREE.Vector3(R() * 2 - 1, 0, R() * 2 - 1);
        if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
        fwd.normalize();
        const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
        const base = { fmove: share(), smove: share(), walk: R() < 0.2, crouch: R() < 0.1, roll: R() < 0.05, jump: R() < 0.3, jumpPressed: R() < 0.15, attack: R() < 0.05, speedScale: pick([1, 1, 0.5, 1.37]) };
        const walls = R() < 0.6;
        const ca: MoveCommand = { ...base, forward: fwd.clone(), right: right.clone(), ...(walls ? asker() : {}) };
        const cb: MoveCommand = { ...base, forward: fwd.clone(), right: right.clone(), ...(walls ? asker() : {}) };
        const dt = R() < 0.7 ? dt0 : 1 / (20 + R() * 220);
        if (R() < 0.15) {
          va.set(speed(), speed(), speed());
          vb.copy(va);
        }
        if (R() < 0.05) grounded = !grounded;
        fb.value = fa.value;
        const rolledAir = b.rolling && !grounded;
        const wallRunning = !grounded && /WALL_RUN_(LEFT|RIGHT)$/.test(b.specialJump ?? '');
        const ea = a.step(dt, va, pa, grounded, ca, fa);
        const eb = b.step(dt, vb, pb, grounded, cb, fb);
        n++;
        const same =
          Object.is(va.x, vb.x) && Object.is(va.y, vb.y) && Object.is(va.z, vb.z) && sameEv(ea, eb) && Object.is(fa.value, fb.value) && Object.is(a.moveLift, b.moveLift) && Object.is(b.moveAddX, 0) && Object.is(b.moveAddZ, 0) &&
          a.rolling === b.rolling && a.inSpecialJump === b.inSpecialJump && a.isForceJumping === b.isForceJumping && a.specialJump === b.specialJump && Object.is(a.rollElapsed, b.rollElapsed);
        if (!same) differ = `run ${r} step ${i}: before ${JSON.stringify([va.x, va.y, va.z, a.moveLift, ea])} today ${JSON.stringify([vb.x, vb.y, vb.z, b.moveLift, b.moveAddX, b.moveAddZ, eb])}`;
        if (b.moveLift !== 0) seen.air++;
        if (rolledAir && b.moveLift !== 0) seen.rollAir++;
        if (eb.special && /RELEASE/.test(eb.special)) seen.release++;
        if (wallRunning && /WALL_RUN_(LEFT|RIGHT)$/.test(b.specialJump ?? '') && b.moveLift !== 0) seen.wallRun++;
        if (eb.landed >= 0) seen.landings++;
        // The move as the player's: the velocity and the lift (and the level parts, nought here), and a floor at nought.
        pa.x += va.x * dt;
        pa.y += va.y * dt + a.moveLift;
        pa.z += va.z * dt;
        pb.x += vb.x * dt + b.moveAddX;
        pb.y += vb.y * dt + b.moveLift;
        pb.z += vb.z * dt + b.moveAddZ;
        if (pa.y <= 0 || ea.jumped || eb.jumped) grounded = pa.y <= 0 && va.y <= 0;
        if (pa.y < 0) {
          pa.y = 0;
          pb.y = 0;
        }
      }
    }
    resetAirDrag();
    return { differ, n, seen };
  };
  const names = ['the dial off, the air dragging the body', 'the dial off, no air', 'the dial on at 55 m/s, the caller saying no air (in water, on the boots)'];
  for (const mode of [0, 1, 2]) {
    const f = fuzz(0x0b2 + mode, mode, 160, 600);
    ok(!f.differ, `${names[mode]}: the step's velocity, report, Force spent, lift and state are ${BEFORE}'s by Object.is, and the move's level parts nought (+0), over ${f.n} random steps (commands analog and of both signs, walls, floors ahead and ground below answered at random, frame times at the five rates and between)${f.differ ? `: ${f.differ}` : ''}`);
    ok(f.seen.air > 1000 && f.seen.rollAir > 0 && f.seen.release > 0 && f.seen.wallRun > 0 && f.seen.landings > 100, `  and every place that takes gravity was reached: ${f.seen.air} steps in the air, ${f.seen.rollAir} of a roll in the air, ${f.seen.release} wall rebounds let go, ${f.seen.wallRun} along a wall run; ${f.seen.landings} landings read`);
  }
}

// ---- 3. with the dial on: the fall and the jump against the closed forms and the fine steps -------------------------------------
tuneAirDrag({ terminal: VT });
const K = airDragK(G);
const plain = (jumpKey: boolean, fmove = 0): MoveCommand => ({ forward: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0), fmove, smove: 0, walk: false, crouch: false, roll: false, jump: jumpKey, jumpPressed: jumpKey, attack: false, speedScale: 1 });
interface Flown {
  /** Every frame's time, height and upward speed, and its level distance and speed along x. */
  t: number[];
  y: number[];
  vy: number[];
  x: number[];
  vx: number[];
  /** The landing's speed the step read at the touch (m/s), NaN for none. */
  landed: number;
  /** Where the flight first came down through the floor, its frame straight between: when, how far along, how fast down. */
  cross: { t: number; x: number; v: number } | null;
}
/**
 * A flight through the step, moved as the player's update moves the body (the velocity over the frame, the lift and the level
 * parts on top), each frame's seconds `dtOf(i)`: from rest, or a plain jump pressed on the ground (`press`), or launched in
 * the air at (`vx0`, `vy0`), until `stop` says so. A level floor at `floor` stands it (the frames recorded are the moves'
 * own, before it does), and its next step reads the landing.
 */
function flight(dtOf: (i: number) => number, press: boolean, vx0: number, stop: (f: Flown, i: number) => boolean, floor = Number.NEGATIVE_INFINITY, vy0 = 0): Flown {
  const j = new JkaMovement();
  j.forceLevel = 0;
  j.reset();
  j.airDrags = true;
  const pos = new THREE.Vector3();
  const vel = new THREE.Vector3(vx0, vy0, 0);
  const force = { value: 100, spend: () => {} };
  const out: Flown = { t: [0], y: [0], vy: [vy0], x: [0], vx: [vx0], landed: Number.NaN, cross: null };
  let grounded = press;
  let t = 0;
  const air = plain(false);
  const pressed = plain(true);
  for (let i = 0; i < 1e7; i++) {
    const dt = dtOf(i);
    const ev = j.step(dt, vel, pos, grounded, i === 0 && press ? pressed : air, force);
    if (ev.landed >= 0 && i > 0) {
      out.landed = Math.sqrt(ev.landed / 1e-4) * UNIT;
      break;
    }
    if (ev.jumped) grounded = false;
    const x0 = pos.x;
    const y0 = pos.y;
    const t0 = t;
    pos.x += vel.x * dt + j.moveAddX;
    pos.y += vel.y * dt + j.moveLift;
    pos.z += vel.z * dt + j.moveAddZ;
    t += dt;
    out.t.push(t);
    out.y.push(pos.y);
    out.vy.push(vel.y);
    out.x.push(pos.x);
    out.vx.push(vel.x);
    if (!grounded && pos.y <= floor && vel.y < 0) {
      if (!out.cross) {
        const s = (floor - y0) / (pos.y - y0);
        const n = out.vy.length;
        out.cross = { t: t0 + s * dt, x: x0 + s * (pos.x - x0), v: -(out.vy[n - 2] + s * (out.vy[n - 1] - out.vy[n - 2])) };
      }
      pos.y = floor;
      grounded = true;
    }
    if (stop(out, i)) break;
  }
  return out;
}
/** A flight's value at time `t`, by its frames, straight between the two about it (the fine steps', 1e-4 s apart). */
function at(f: Flown, xs: number[], t: number): number {
  let lo = 0;
  let hi = f.t.length - 1;
  if (t >= f.t[hi]) return xs[hi];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (f.t[mid] <= t) lo = mid;
    else hi = mid;
  }
  const s = (t - f.t[lo]) / (f.t[hi] - f.t[lo]);
  return xs[lo] + (xs[hi] - xs[lo]) * s;
}
/** When a flight first passes below `depth` (its frames straight between), and its speed then. */
function passes(f: Flown, depth: number): { t: number; v: number } {
  for (let i = 1; i < f.y.length; i++) {
    if (f.y[i] <= -depth) {
      const s = (-depth - f.y[i - 1]) / (f.y[i] - f.y[i - 1]);
      return { t: f.t[i - 1] + s * (f.t[i] - f.t[i - 1]), v: -(f.vy[i - 1] + s * (f.vy[i] - f.vy[i - 1])) };
    }
  }
  return { t: Number.NaN, v: Number.NaN };
}
const FINE = 1e-4;
const jitterOf = (fps: number, seed: number) => {
  const R = rng(seed);
  const dts: number[] = [];
  return (i: number) => {
    while (dts.length <= i) dts.push((0.6 + 0.8 * R()) / fps);
    return dts[i];
  };
};
// 3a. The fall of 300 m from rest.
{
  const DEPTH = 300;
  const fallStop = (f: Flown) => f.y[f.y.length - 1] < -DEPTH - 5;
  const fine = flight(() => FINE, false, 0, fallStop);
  const vExact = (t: number) => VT * Math.tanh((G * t) / VT);
  const dExact = (t: number) => ((VT * VT) / G) * Math.log(Math.cosh((G * t) / VT));
  const tExact = fallTime(DEPTH, G, K);
  const fp = passes(fine, DEPTH);
  ok(Math.abs(fp.t - tExact) < 1e-6 && Math.abs(fp.v - vExact(tExact)) < 1e-6, `at 1e-4 s the step falls 300 m in ${fp.t.toFixed(6)} s at ${fp.v.toFixed(6)} m/s, the closed form's ${tExact.toFixed(6)} s and ${vExact(tExact).toFixed(6)} (Vt·tanh(g·t/Vt))`);
  const rows: string[] = [];
  for (const fps of RATES) {
    for (const jittered of [false, true]) {
      const dtOf = jittered ? jitterOf(fps, fps * 7 + 1) : () => 1 / fps;
      const f = flight(dtOf, false, 0, fallStop);
      let worstV = 0;
      let worstD = 0;
      let worstFineV = 0;
      let worstFineD = 0;
      let dtMost = 0;
      for (let i = 1; i < f.t.length && f.y[i - 1] > -DEPTH; i++) {
        const t = f.t[i];
        worstV = Math.max(worstV, Math.abs(-f.vy[i] - vExact(t)));
        worstD = Math.max(worstD, Math.abs(-f.y[i] - dExact(t)));
        worstFineV = Math.max(worstFineV, Math.abs(f.vy[i] - at(fine, fine.vy, t)));
        worstFineD = Math.max(worstFineD, Math.abs(f.y[i] - at(fine, fine.y, t)));
        dtMost = Math.max(dtMost, t - f.t[i - 1]);
      }
      const p = passes(f, DEPTH);
      const tag = `${fps} fps${jittered ? ', jittered' : ''}`;
      // A second-order step: its errors go as the frame's seconds squared (at 20 fps 2.3 mm/s and 7.3 mm over the 300 m).
      const dt2 = dtMost * dtMost;
      ok(worstV < 1.0 * dt2 && worstD < 3.0 * dt2 && worstFineV < 1.0 * dt2 + 1e-6 && worstFineD < 3.0 * dt2 + 1e-6, `${tag}: the 300 m fall's speed is the closed form's within ${e3(worstV)} m/s and its distance within ${e3(worstD)} m at every frame (bounds 1·dt² and 3·dt², the step second-order), and the 1e-4 s steps' within ${e3(worstFineV)} and ${e3(worstFineD)}`);
      ok(Math.abs(p.t - tExact) < 3.0 * dt2 / VT + dtMost * 1e-3 && Math.abs(p.v - vExact(tExact)) < 1.0 * dt2 + 1e-3 * dtMost, `${tag}: it passes 300 m at ${p.t.toFixed(5)} s and ${p.v.toFixed(5)} m/s (the closed form's ${tExact.toFixed(5)} s, ${vExact(tExact).toFixed(5)} m/s)`);
      rows.push(`${tag}: speed ${e3(worstV)} m/s, distance ${e3(worstD)} m, 300 m passed ${((p.t - tExact) * 1000).toFixed(3)} ms off at ${(p.v - vExact(tExact)).toFixed(5)} m/s off`);
    }
  }
  note(`the 300 m fall at 55 m/s against the closed form, the worst at any frame: ${rows.join('; ')}`);
  // The terminal speed: the split settles at √(Vt² + (g·dt/2)²), the dial's at every rate within a hair (55.0023 at 20 fps).
  const ends: string[] = [];
  for (const fps of RATES) {
    const f = flight(() => 1 / fps, false, 0, (_f, i) => i >= 40 * fps);
    const v = -f.vy[f.vy.length - 1];
    const h = 0.5 * G / fps;
    const settle = Math.sqrt(VT * VT + h * h);
    ok(Math.abs(v - settle) < 1e-9 * settle && v - VT < 0.0025, `${fps} fps: after 40 s the fall is at ${v.toFixed(6)} m/s, the split's own √(Vt² + (g·dt/2)²) = ${settle.toFixed(6)}, within ${mm(v - VT)} mm/s of the dial`);
    ends.push(`${fps}: ${v.toFixed(5)}`);
  }
  note(`the fall's top speed by rate, m/s: ${ends.join('; ')}`);
}
// 3b. The plain jump, standing and running.
{
  const v0 = JKA.jumpVelocity * UNIT;
  const phi = Math.atan(v0 / VT);
  const ta = (phi * VT) / G;
  const top = ((VT * VT) / (2 * G)) * Math.log(1 + (v0 * v0) / (VT * VT));
  const yExact = (t: number) => (t <= ta ? ((VT * VT) / G) * Math.log(Math.cos(phi - (G * t) / VT) / Math.cos(phi)) : top - ((VT * VT) / G) * Math.log(Math.cosh((G * (t - ta)) / VT)));
  const vExact = (t: number) => (t <= ta ? VT * Math.tan(phi - (G * t) / VT) : -VT * Math.tanh((G * (t - ta)) / VT));
  const landExact = VT * Math.sqrt(-Math.expm1((-2 * G * top) / (VT * VT)));
  const landStop = () => false;
  const fine = flight(() => FINE, true, 0, landStop, 0);
  const fineTop = Math.max(...fine.y);
  ok(Math.abs(fineTop - top) < 1e-6 && Math.abs(fine.landed - landExact) < 1e-4, `at 1e-4 s the plain jump peaks at ${fineTop.toFixed(6)} m and lands at ${fine.landed.toFixed(5)} m/s: the closed forms' ${top.toFixed(6)} m ((Vt²/2g)·ln(1 + v0²/Vt²); ${((v0 * v0) / (2 * G)).toFixed(6)} with no drag) and ${landExact.toFixed(5)} m/s`);
  // The running jump: launched in the air at the jump's speed and 7 m/s along (a press on the ground would take the frame's
  // friction off the level speed first, by the frame rate, which is the ground's and not the drag's).
  const runFine = flight(() => FINE, false, 7, landStop, 0, v0);
  const runTop = Math.max(...runFine.y);
  const runFar = runFine.cross!.x;
  const rows: string[] = [];
  for (const fps of RATES) {
    for (const jittered of [false, true]) {
      const dtOf = jittered ? jitterOf(fps, fps * 11 + 3) : () => 1 / fps;
      const f = flight(dtOf, true, 0, landStop, 0);
      let worstY = 0;
      let worstFine = 0;
      let worstV = 0;
      let dtMost = 0;
      for (let i = 1; i < f.t.length; i++) {
        dtMost = Math.max(dtMost, f.t[i] - f.t[i - 1]);
        if (f.y[i] < 0) break;
        worstY = Math.max(worstY, Math.abs(f.y[i] - yExact(f.t[i])));
        worstFine = Math.max(worstFine, Math.abs(f.y[i] - at(fine, fine.y, f.t[i])));
        worstV = Math.max(worstV, Math.abs(f.vy[i] - vExact(f.t[i])));
      }
      const peak = Math.max(...f.y);
      const tag = `${fps} fps${jittered ? ', jittered' : ''}`;
      const dt2 = dtMost * dtMost;
      // Every frame on the closed form to a hair (the drag's second-order error: at 20 fps 0.13 mm and 0.16 mm/s, 0.054 and
      // 0.063 of dt²); the top sampled at the frames no higher than the closed form's, and short of it by no more than the
      // arc's own g·dt²/8 between two frames.
      ok(worstY < 0.1 * dt2 + 1e-9 && worstFine < 0.1 * dt2 + 1e-8 && worstV < 0.1 * dt2 + 1e-9 && peak <= top + worstY + 1e-12 && peak >= top - ((G + K * v0 * v0) * dt2) / 8 - worstY, `${tag}: the plain jump with the drag on is on the closed form at every frame within ${e3(worstY)} m and ${e3(worstV)} m/s (the 1e-4 s steps' within ${e3(worstFine)} m), its top ${peak.toFixed(6)} m sampled from the closed form's ${top.toFixed(6)}`);
      ok(Math.abs(f.landed - landExact) < 0.1 * dt2 + 1e-6, `${tag}: and its landing reads ${f.landed.toFixed(6)} m/s at the touch, the closed form's ${landExact.toFixed(6)}`);
      const r = flight(dtOf, false, 7, landStop, 0, v0);
      const rTop = Math.max(...r.y);
      const rFar = r.cross!.x;
      ok(rTop <= runTop + 0.1 * dt2 + 1e-7 && rTop >= runTop - ((G + K * 49) * dt2) / 8 - 1e-7 && Math.abs(rFar - runFar) < 4 * dt2 + 1e-6, `${tag}: a running jump at 7 m/s (no closed form: the drag takes the level speed and the rise together) peaks at ${rTop.toFixed(6)} m against the 1e-4 s steps' ${runTop.toFixed(6)}, and comes down through the floor ${rFar.toFixed(5)} m on against ${runFar.toFixed(5)}`);
      rows.push(`${tag}: worst ${e3(worstY)} m, top ${peak.toFixed(5)}, landing ${f.landed.toFixed(5)} m/s, running ${rTop.toFixed(5)} m over ${rFar.toFixed(4)} m`);
    }
  }
  note(`the plain jump at 55 m/s, by rate: ${rows.join('; ')}; the closed forms' ${top.toFixed(5)} m and ${landExact.toFixed(5)} m/s, the running jump's at 1e-4 s ${runTop.toFixed(5)} m over ${runFar.toFixed(4)} m`);
  ok(top < (v0 * v0) / (2 * G) && (v0 * v0) / (2 * G) - top < 0.006, `the drag takes ${mm((v0 * v0) / (2 * G) - top)} mm off the plain jump at 55 m/s (0.804 m to 0.799, the research's)`);
}
// 3c. The split alone, in a kept record, any units: with no drag it is gravity's, the lift half of it over the frame.
{
  const a = new AirSplit();
  a.vx = 1.5;
  a.vy = 4.2;
  a.vz = -0.5;
  a.g = G;
  a.k = 0;
  a.dt = 1 / 60;
  a.run();
  ok(a.vx === 1.5 && a.vz === -0.5 && Math.abs(a.vy - (4.2 - G / 60)) < 1e-12 && Math.abs(a.offY - 0.5 * G / 3600) < 1e-15 && a.offX === 0 && a.offZ === 0, 'with no drag the split is gravity alone: the level speed kept, the lift half the frame\'s gravity over the frame (the k = 0 path the step takes is its lines of before, not this)');
}

// ---- 4. the aimed hop and the drop's clock ------------------------------------------------------------------------------------
{
  // The closed forms the ledges solve with, against the very step at 1e-4 s.
  for (const h of [0.4, 0.8, 2]) {
    const v = riseSpeed(h, G, K);
    const j = new JkaMovement();
    j.forceLevel = 0;
    j.reset();
    j.airDrags = true;
    const pos = new THREE.Vector3();
    const vel = new THREE.Vector3(0, v, 0);
    let topY = 0;
    for (let i = 0; i < 1e6 && vel.y > 0; i++) {
      j.step(FINE, vel, pos, false, plain(false), { value: 100, spend: () => {} });
      pos.y += vel.y * FINE + j.moveLift;
      topY = Math.max(topY, pos.y);
    }
    const free = Math.sqrt(2 * G * h);
    const shortOf = h - Math.log1p((K * free * free) / G) / (2 * K);
    ok(Math.abs(topY - h) < 1e-6, `a launch straight up at riseSpeed(${h}) = ${v.toFixed(6)} m/s rises ${topY.toFixed(7)} m under the drag at 1e-4 s (the drag-free √(2gh) = ${free.toFixed(6)} would rise ${mm(shortOf)} mm short)`);
  }
  for (const h of [2, 16, 60]) {
    const f = flight(() => FINE, false, 0, (fl) => fl.y[fl.y.length - 1] < -h - 1);
    const p = passes(f, h);
    const t = fallTime(h, G, K);
    ok(Math.abs(p.t - t) < 1e-6, `a fall from rest of ${h} m takes ${p.t.toFixed(6)} s under the drag at 1e-4 s, fallTime's ${t.toFixed(6)} (${Math.sqrt((2 * h) / G).toFixed(6)} with no drag): the drop's clip is timed to it`);
  }
  ok(riseSpeed(0, G, K) === 0 && riseSpeed(-1, G, K) === 0 && fallTime(0, G, K) === 0 && fallTime(-1, G, K) === 0, "no height is no launch and no fall's time (the solves are for the drag only: their callers keep their drag-free lines, below)");
  const ledge = read('../../../src/player/ledge.ts');
  const kLines = ledge.split('const kAir = GRAVITY * AIR_DRAG_INV[0];').length - 1;
  ok(kLines === 2 && ledge.includes('const up = kAir > 0 ? riseSpeed(T.offUp, GRAVITY, kAir) : T.offUp > 0 ? Math.sqrt(2 * GRAVITY * T.offUp) : 0;') && ledge.includes('const fall = kAir > 0 ? fallTime(h, GRAVITY, kAir) : h > 0 ? Math.sqrt((2 * h) / GRAVITY) : 0;'), "the ledges' small jump off and their drop's clock solve through the drag where it is on, their lines of before where it is off (the drag read from its register, no call, so the off path makes no number)");

  // The small jump off a lone lip through the harness (climbControls' scene, its own settings: the smoothness round's 'before'),
  // drag on and off, at the five rates: on, it is launched at the solve's speed and rises what it rises off, to a hair.
  const hopOf = async (fps: number, on: boolean): Promise<{ vy: number; rise: number; why: string }> => {
    if (on) tuneAirDrag({ terminal: VT });
    else resetAirDrag();
    const s = await standPiece(lipPiece('lip-2.4', 2.4, true));
    const { b } = bodyAt(s, 'stand', fps);
    const j = jump(b, 'stand', fps);
    assert.ok(j.ok, `a grab at ${fps}`);
    const y0 = b.pos.y;
    tap(b, 'Space', fps);
    const vy = b.vel.y;
    let top = b.pos.y;
    runUntil(b, fps, 2, () => {
      top = Math.max(top, b.pos.y);
      return b.grounded;
    });
    return { vy, rise: top - y0, why: b.ledge.lastLetGo };
  };
  resetClimbTune();
  climbSmoothBefore();
  const rows: string[] = [];
  for (const fps of RATES) {
    const off = await hopOf(fps, false);
    const on = await hopOf(fps, true);
    const want = riseSpeed(CLIMB_TUNE.offUp, G, airDragK(G));
    ok(on.why === 'jumped off a little' && off.why === on.why && Math.abs(on.vy - want) < 1e-9 && on.vy > off.vy && Math.abs(off.vy - Math.sqrt(2 * G * CLIMB_TUNE.offUp)) < 1e-9, `${fps} fps: Space at a lone lip jumps off a little at ${on.vy.toFixed(6)} m/s with the drag on, the solve's for ${CLIMB_TUNE.offUp} m (with it off ${off.vy.toFixed(6)}, √(2g·offUp))`);
    ok(Math.abs(on.rise - off.rise) < 3e-4, `${fps} fps: and rises ${mm(on.rise)} mm with the drag on against ${mm(off.rise)} mm with it off (within 0.3 mm: the level push's share of the drag, left out of the solve)`);
    rows.push(`${fps}: ${mm(off.rise)} -> ${mm(on.rise)} mm`);
  }
  note(`the small jump off a lone lip, its rise with the drag off -> on: ${rows.join('; ')}`);
  resetClimbTune();
  tuneAirDrag({ terminal: VT });
}

// ---- 5. the grapple's let-go flight ------------------------------------------------------------------------------------------
/** A 20 m swing from 60 degrees let go at its bottom, flown to the ground: the release's state and where it came down. */
async function letGoFlight(fps: number): Promise<{ at: number[]; down: number[]; frames: number; released: boolean }> {
  const physics = await H.makePhysics();
  const T = H.GRAPPLE_TUNE as unknown as Record<string, number>;
  H.ground(physics, 0);
  const L = 20;
  const AY = 60;
  const top = H.box(physics, [-0.5, AY, -0.5], [0.5, AY + 1, 0.5], false);
  physics.stepOnce();
  const b = new H.TestBody(physics);
  b.jka.forceLevel = 0;
  const th = (60 * Math.PI) / 180;
  b.place(L * Math.sin(th), AY - 0.05 - L * Math.cos(th) - T.ropeY, 0);
  physics.stepOnce();
  b.hook(0, AY, 0, 0, -1, 0, top as never, L);
  const dt = 1 / fps;
  for (let i = 0; i < 4 * fps && !(b.pos.x < 0); i++) b.frame(dt);
  b.grapple.letGo('fire');
  const released = b.grapple.released;
  const at0 = [b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z];
  let frames = 0;
  for (let i = 0; i < 6 * fps && !b.grounded; i++) {
    b.frame(dt);
    frames++;
  }
  const out = { at: at0, down: [b.pos.x, b.pos.y, b.pos.z], frames, released };
  physics.world.free();
  return out;
}
/** The same flight by the step alone, from the release's state, to the ground at nought. */
function stepAlone(fps: number, s: number[]): { x: number; frames: number } {
  const j = new JkaMovement();
  j.forceLevel = 0;
  j.reset();
  j.airDrags = true;
  const pos = new THREE.Vector3(s[0], s[1], s[2]);
  const vel = new THREE.Vector3(s[3], s[4], s[5]);
  const dt = 1 / fps;
  let frames = 0;
  for (let i = 0; i < 6 * fps && pos.y > 0; i++) {
    j.step(dt, vel, pos, false, plain(false), { value: 100, spend: () => {} });
    pos.x += vel.x * dt + j.moveAddX;
    pos.y += vel.y * dt + j.moveLift;
    pos.z += vel.z * dt + j.moveAddZ;
    frames++;
  }
  return { x: pos.x, frames };
}
{
  const rows: string[] = [];
  for (const fps of [30, 60, 144]) {
    resetAirDrag();
    const off = await letGoFlight(fps);
    tuneAirDrag({ terminal: VT });
    const on = await letGoFlight(fps);
    const aloneOn = stepAlone(fps, on.at);
    resetAirDrag();
    const aloneOff = stepAlone(fps, off.at);
    tuneAirDrag({ terminal: VT });
    const speed = Math.sqrt(on.at[3] ** 2 + on.at[4] ** 2 + on.at[5] ** 2);
    // (Where the harness's controller stands it on the ground and where the step alone crosses nought part by a frame's travel.)
    const tol = (speed * 1.2) / fps;
    ok(on.released && off.released && Math.abs(on.down[0] - aloneOn.x) < tol && Math.abs(off.down[0] - aloneOff.x) < tol, `${fps} fps: a swing let go at its bottom (${speed.toFixed(2)} m/s, the hook's fast flight after it) comes down ${(-on.down[0]).toFixed(3)} m out with the drag on and ${(-off.down[0]).toFixed(3)} with it off, the step's own flight from the same release (${(-aloneOn.x).toFixed(3)}, ${(-aloneOff.x).toFixed(3)}) within a frame's travel (frames flown ${on.frames} and ${off.frames}, the step's ${aloneOn.frames} and ${aloneOff.frames})`);
    ok(on.down[0] - off.down[0] > 1, `${fps} fps: the drag takes ${(on.down[0] - off.down[0]).toFixed(3)} m off the let-go flight's reach (it takes the free flights after a rope, Q30)`);
    rows.push(`${fps}: ${(-off.down[0]).toFixed(3)} -> ${(-on.down[0]).toFixed(3)} m`);
  }
  note(`the swing let go at its bottom, how far out it came down, drag off -> on: ${rows.join('; ')}`);
}

// ---- 6. the drop test (PHYSICS-NAV 2.2), drag on and off -------------------------------------------------------------------
/** A body dropped from rest `h` metres over a floor at nought, at `fps` (exact or jittered): where it ended and how fast it came down. */
async function drop(h: number, fps: number, jittered: boolean, slab: boolean): Promise<{ stood: boolean; endY: number; lowest: number; touch: number; frames: number }> {
  const physics = await H.makePhysics();
  if (slab) H.box(physics, [-10, -0.2, -10], [10, 0, 10], true);
  else H.ground(physics, 0);
  physics.stepOnce();
  const b = new H.TestBody(physics);
  b.jka.forceLevel = 0;
  b.place(0, h, 0);
  b.grounded = false;
  physics.stepOnce();
  const dtOf = jittered ? jitterOf(fps, Math.round(h) * 13 + fps) : () => 1 / fps;
  let lowest = b.pos.y;
  let touch = 0;
  let frames = 0;
  let stoodFor = 0;
  for (let i = 0; i < 20 * fps && stoodFor < 10; i++) {
    const vy = b.vel.y;
    b.frame(dtOf(i));
    frames++;
    lowest = Math.min(lowest, b.pos.y);
    if (b.grounded && touch === 0) touch = -vy;
    stoodFor = b.grounded ? stoodFor + 1 : 0;
  }
  const out = { stood: b.grounded && b.pos.y > -0.05, endY: b.pos.y, lowest, touch, frames };
  physics.world.free();
  return out;
}
{
  const rows: string[] = [];
  let capped = true;
  let fastestOn = 0;
  let fastestOff = 0;
  const stoodNot: string[] = [];
  let dipOn = 0;
  let dipOff = 0;
  for (const slab of [false, true]) {
    for (const h of slab ? [16, 60] : [16, 60, 300]) {
      for (const fps of [60, 144]) {
        for (const jittered of [false, true]) {
          resetAirDrag();
          const off = await drop(h, fps, jittered, slab);
          tuneAirDrag({ terminal: VT });
          const on = await drop(h, fps, jittered, slab);
          const tag = `${slab ? 'slab' : 'ground'} ${h} m ${fps}${jittered ? 'j' : ''}`;
          if (on.touch > VT + 0.01) capped = false;
          fastestOn = Math.max(fastestOn, on.touch);
          fastestOff = Math.max(fastestOff, off.touch);
          if (!off.stood) stoodNot.push(`${tag} off`);
          if (!on.stood) stoodNot.push(`${tag} on`);
          dipOn = Math.min(dipOn, on.lowest);
          dipOff = Math.min(dipOff, off.lowest);
          rows.push(`${tag}: off ${off.stood ? 'stood' : `PASSED (${off.endY.toFixed(2)})`} at ${off.touch.toFixed(1)} m/s, lowest ${mm(off.lowest)} mm; on ${on.stood ? 'stood' : `PASSED (${on.endY.toFixed(2)})`} at ${on.touch.toFixed(1)} m/s, lowest ${mm(on.lowest)} mm`);
        }
      }
    }
  }
  tuneAirDrag({ terminal: VT });
  ok(stoodNot.length === 0, `every drop, of 16, 60 and 300 m at 60 and 144 fps, exact and jittered, onto the ground's plane and a slab's triangles, stands on its floor in the end with the drag off and on${stoodNot.length ? `: not ${stoodNot.join(', ')}` : ''}`);
  ok(capped && fastestOff > 100, `with the drag on every drop comes down no faster than its 55 m/s (the fastest ${fastestOn.toFixed(2)} m/s), where with it off the 300 m drop comes down at ${fastestOff.toFixed(1)} (${Math.sqrt(2 * G * 300).toFixed(1)} from rest)`);
  // Not held, only said: whether a drop dips under its floor on the way rides where the last frame's end falls (PHYSICS-NAV
  // 2.2's part, the controller's lag in the air), and a mend there would rightly change it.
  const twoFrames = (2 * VT) / 144;
  note(`the drag is not the fix for a body passing a floor: the deepest dip under the floor before the body stood is ${mm(-dipOn)} mm with the drag on and ${mm(-dipOff)} mm with it off (nought where the body never went under), and at the terminal speed two frames at 144 fps are ${twoFrames.toFixed(2)} m, twice the capsule's ${H.CAPSULE_RADIUS} m radius and more`);
  note(`the drop test, drag off and on (ground: the plane; slab: a box's 0.2 m top as triangles; j: jittered frame times): ${rows.join('; ')}`);
}

// ---- 7. a jump aboard a flying hull, adrift, and on the boots ---------------------------------------------------------------
{
  // Aboard a ship's rooms the player's place and velocity are the room's own, by construction: boarding moves the body into
  // the room's own physics world, at its place in the room's frame and with no speed (`Player.board`), the step is handed
  // that velocity, and the figure is drawn where the room's frame carries `pos`. So the step is handed the body's speed
  // through the room's air, which goes with the hull, and the drag aboard is the still air's whatever the hull does. No node
  // test builds a `Player`, so that is held as the player's own lines, never run; the run below is only what the other way
  // would do (the step handed the body's speed through the world's air, the hull's 100 m/s and its own), which is not the
  // game's: the drag of 100 m/s would be 3.3 times gravity on the jump.
  const fps = 60;
  const dt = 1 / fps;
  const hullVx = 100;
  const j = new JkaMovement();
  j.forceLevel = 0;
  j.reset();
  j.airDrags = true;
  const pos = new THREE.Vector3();
  const vel = new THREE.Vector3(hullVx, 0, 0);
  let grounded = true;
  let hullX = 0;
  let back = 0;
  for (let i = 0; i < 2 * fps; i++) {
    const ev = j.step(dt, vel, pos, grounded, plain(i === 0), { value: 100, spend: () => {} });
    if (ev.jumped) grounded = false;
    pos.x += vel.x * dt + j.moveAddX;
    pos.y += vel.y * dt + j.moveLift;
    pos.z += vel.z * dt + j.moveAddZ;
    hullX += hullVx * dt;
    if (pos.y <= 0 && i > 0) break;
    // In the room's frame: the world's place less the hull's.
    back = Math.min(back, pos.x - hullX);
  }
  note(`handed its speed through the world's air instead (not the game's), the drag of 100 m/s (${(airDragK(G) * 100 * 100 / G).toFixed(1)} times gravity) would carry a jump aboard ${(-back).toFixed(2)} m back across the room`);
  const player = read('../../../src/player/player.ts');
  const board = player.slice(player.indexOf('  board(interior: WalkableRoom, local: THREE.Vector3): void {'), player.indexOf('  leave(): void {'));
  let at = 0;
  const boardsInOrder = ['this.physics = interior.physics;', 'const made = Player.makeBody(interior.physics.world);', 'this.pos.copy(local);', 'this.vel.set(0, 0, 0);', 'this.aboard = interior;'].every((line) => {
    const i = board.indexOf(line, at);
    at = i + line.length;
    return i >= 0;
  });
  ok(
    board.length > 0 && boardsInOrder,
    "boarding moves the body into the room's own physics world, at its place in the room's frame and with no speed: from there its place and velocity are the room's own",
  );
  ok(player.includes('const ev = this.jka.step(dt, this.vel, this.pos, stepGrounded, c, fs);') && player.includes('this.group.position.copy(this.pos).applyMatrix4(roomFrame(room));') && player.includes('this.jka.airDrags = (this.inside || !(depth > 0)) && !(this.aboard !== null && isSurfaceRoom(this.aboard));'), "the step is handed that velocity, the figure aboard is drawn where the room's frame carries its place, and the air drags it everywhere but in water and on a surface room's boots");
  const update = player.slice(player.indexOf('  update(dt: number, input: Input, cam: ThirdPersonCamera, world: World): void {'));
  const eva = update.indexOf('if (world.planet.space && !this.aboard) {');
  const evaRet = update.indexOf('this.evaUpdate(dt, input, cam);\n      return;', eva);
  ok(eva > 0 && evaRet > eva && evaRet < update.indexOf('const ev = this.jka.step('), 'adrift in a suit the body takes no step of the movement at all, so no drag (the suit\'s update returns before it)');
}

resetAirDrag();
console.log(`airDrag: ${checks} checks passed`);
