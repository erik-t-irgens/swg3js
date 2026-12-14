// Movement wave 0, part 0b1: the jump mend, held on the game's own movement. Jedi Academy's step takes the frame's gravity
// and hands back the frame's END speed; the body used to move by that alone, so every flight came out short by half the
// frame's change of speed times the frame: a plain jump peaked 14 cm low at 20 frames a second, 4.8 cm at 60 and 1.2 at
// 240. The step now says what its move adds (`JkaMovement.moveLift`: half the gravity it took, over the frame), the player's
// and the harness's moves add it, and every flight is the exact parabola sampled at the frames. Held here:
//
//  1. The step's own arithmetic is the code's before (59f8acc, out of git) to the bit, by `Object.is` over random commands,
//     speeds and frames, cold and hot: its velocity, its report and its state. (Its two lengths are V8's own `Math.hypot`
//     written out, and its report a kept record; neither changes a bit of what it answers.) The lift is nought on every
//     step that took no gravity, and half of it over the frame on every one that did. (A landing after a frame whose move
//     took the lift reads the speed at the touch, 2b; these steps move nothing between them, so theirs read as before.)
//  2. The plain jump (Force level 0) peaks at its height, 0.80 m, within g·dt²/8 at 20, 30, 60, 144 and 240 frames a
//     second, moved as the game moves it; the code before peaked short by about half its speed change. The change at 60.
//     2b. Its landing reads the speed it left at, 5.7 m/s, at every rate: the client's speed at the touch (`PM_CrashLand`);
//     and a fall the controller stands higher than its last frame began (a step up) reads the speed that frame began with.
//  3. A one-frame tap by a Force user is lifted on its jump frame (the Force jump's own rule), so it is no plain jump: from
//     there its flight is exact too. The Force jump held, at levels 1 to 3, is reported, not mended: its lift is a rule of
//     its own whose height hangs on the frame rate (the brief's item 4).
//  4. The saber's leaps (a hop of 250 or 350 units a second the move's script sets) take the mend: a fault by rate, not taste.
//  5. Through the harness on the real Rapier (the player's own frame): the plain jump at the five rates, and against the
//     harness as it stood before, frame for frame, the first row that differs the jump's own first frame in the air. Here a
//     fault of another kind shows, and is said, not mended: the controller calls a body grounded while the end of its move
//     stands within about 9 cm of the floor, rising or not, so at 144 and 240 the jump's first frames are steps on the
//     ground with no gravity and the jump rises centimetres over its height (and before the mend, so did the jump frame at
//     60, whose end stood 8.96 cm up, where the mended one stands 9.24 cm up and is not).
//
// Run: node tools/swg/tests/jumpMend.test.ts
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { JKA, JkaMovement, UNIT, type MoveCommand, type MoveEvents } from '../../../src/player/jkaMove.ts';
import * as today from './grappleBody.ts';
import { loadOld, loadOldMany } from './oldModules.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (s: string) => console.log(`note ${s}`);
const cm = (m: number) => (m * 100).toFixed(2);

/** The code before the mend: the commit the redo builds on. */
const BEFORE = '59f8acc';
const G = JKA.gravity * UNIT;
const RATES = [20, 30, 60, 144, 240];
type Jka = typeof JkaMovement;
type Harness = typeof today;
const oldMove = await loadOld<{ JkaMovement: Jka }>(['src/player/jkaMove.ts'], 'src/player/jkaMove.ts', BEFORE);
const oldHarnessMods = await loadOldMany(['tools/swg/tests/grappleBody.ts', 'src/player/jkaMove.ts', 'src/player/grapple.ts', 'src/player/grappleRope.ts'], ['tools/swg/tests/grappleBody.ts'], BEFORE);
const oldHarness = oldHarnessMods ? (oldHarnessMods[0] as unknown as Harness) : null;
if (!oldMove || !oldHarness) note(`git cannot hand over the code at ${BEFORE}: the comparisons with it are skipped`);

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

const plainCmd = (jump: boolean, pressed: boolean): MoveCommand => ({ forward: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0), fmove: 0, smove: 0, walk: false, crouch: false, roll: false, jump, jumpPressed: pressed, attack: false, speedScale: 1 });

// ---- 1. the step's own arithmetic, to the bit --------------------------------------------------------------------------
if (oldMove) {
  const R = rng(0x0b1);
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(R() * xs.length)];
  // Commands as a stick gives them (analog shares, either sign, nought of both signs, the tiny and the diagonal), and speeds
  // over every scale a body meets and past it (the lengths are where the builtin was).
  const SHARES = [0, -0, 1, -1, 0.5, -0.5, 0.3, -0.7, Math.SQRT1_2, 1e-300, -5e-324, 1e-8];
  const SPEEDS = [0, -0, 1e-9, -0.01, 0.0254, -0.0253, 0.3, -2.5, 5.5, 9.81, -40, 1e3, 1e200];
  const share = () => (R() < 0.5 ? pick(SHARES) : R() * 2 - 1);
  const speed = () => (R() < 0.4 ? pick(SPEEDS) : (R() * 2 - 1) * 12);
  const fresh = (J: Jka, level: number) => {
    const j = new J();
    j.forceLevel = level;
    j.reset();
    return j;
  };
  let steps = 0;
  let differ = '';
  let liftWrong = '';
  const runOf = (seedSteps: number, level: number) => {
    const a = fresh(oldMove.JkaMovement, level);
    const b = fresh(JkaMovement, level);
    const fa = { value: 100, spend: (n: number) => (fa.value = Math.max(0, fa.value - n)) };
    const fb = { value: 100, spend: (n: number) => (fb.value = Math.max(0, fb.value - n)) };
    const va = new THREE.Vector3();
    const vb = new THREE.Vector3();
    const pa = new THREE.Vector3();
    const pb = new THREE.Vector3();
    for (let i = 0; i < seedSteps && !differ; i++) {
      const fwd = new THREE.Vector3(R() * 2 - 1, 0, R() * 2 - 1);
      if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
      fwd.normalize();
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const c: MoveCommand = { forward: fwd, right, fmove: share(), smove: share(), walk: R() < 0.2, crouch: R() < 0.1, roll: R() < 0.03, jump: R() < 0.15, jumpPressed: R() < 0.05, attack: R() < 0.05, speedScale: pick([1, 1, 0.5, 1.37, R() * 2]) };
      const ca: MoveCommand = { ...c, forward: fwd.clone(), right: right.clone() };
      const grounded = R() < 0.5;
      const dt = R() < 0.6 ? 1 / pick(RATES) : 1 / (20 + R() * 220);
      va.set(speed(), speed(), speed());
      vb.copy(va);
      pa.set(0, R() * 5, 0);
      pb.copy(pa);
      fb.value = fa.value;
      // These steps move nothing between them, so the frame before's move took no lift: a landing is read by the end speed
      // as before (the speed at the touch, which a lifted frame's landing reads, is held in 2 below).
      b.moveLift = 0;
      const ea = a.step(dt, va, pa, grounded, ca, fa);
      const eb = b.step(dt, vb, pb, grounded, c, fb);
      steps++;
      const same =
        Object.is(va.x, vb.x) && Object.is(va.y, vb.y) && Object.is(va.z, vb.z) && sameEv(ea, eb) && Object.is(fa.value, fb.value) &&
        a.rolling === b.rolling && a.inSpecialJump === b.inSpecialJump && a.isForceJumping === b.isForceJumping && Object.is(a.rollElapsed, b.rollElapsed);
      if (!same) differ = `step ${steps}: before ${JSON.stringify([va.x, va.y, va.z, ea])} today ${JSON.stringify([vb.x, vb.y, vb.z, eb])}`;
      // The lift: half the gravity taken over the frame on every step in the air, and nought (+0) on every step on the ground
      // that took none. (The step that leaves the ground, taken grounded, is not asked here: 2's flight holds its lift.)
      const half = 0.5 * JKA.gravity * UNIT * dt * dt;
      const tookNone = grounded && !eb.jumped && !eb.special;
      if (!liftWrong && (tookNone ? !Object.is(b.moveLift, 0) : !grounded && b.moveLift !== half)) liftWrong = `step ${steps}: grounded ${grounded}, jumped ${eb.jumped}, special ${eb.special}, lift ${b.moveLift} (half ${half})`;
    }
  };
  const t0 = steps;
  for (let k = 0; k < 40; k++) runOf(50, k & 3);
  const cold = steps - t0;
  for (let k = 0; k < 120 && !differ; k++) runOf(2500, k & 3);
  ok(!differ, `the step's velocity, report, Force spent and state are the code's before (${BEFORE}) by Object.is over ${steps} random steps (${cold} of them on fresh bodies, the rest as the step runs hot), commands analog and of both signs, speeds from nought of either sign to 1e200, at the five rates and between them${differ ? `: ${differ}` : ''}`);
  ok(!liftWrong, `and the lift is nought (+0) on every step that took no gravity and exactly half of it over the frame on every step in the air${liftWrong ? `: ${liftWrong}` : ''}`);
}
function sameEv(a: MoveEvents, b: MoveEvents): boolean {
  const h = (v: THREE.Vector3 | null) => (v ? [v.x, v.y, v.z] : null);
  const ha = h(a.heading);
  const hb = h(b.heading);
  const headSame = ha === null || hb === null ? ha === hb : ha.every((x, i) => Object.is(x, hb[i]));
  // (No landing was null before; it is -1 since the record's `landed` holds numbers alone, part 0b1.)
  const landedOf = (e: MoveEvents) => ((e.landed as number | null) === null ? -1 : e.landed);
  return a.jumped === b.jumped && a.forceJumpStarted === b.forceJumpStarted && a.flip === b.flip && a.rolled === b.rolled && Object.is(landedOf(a), landedOf(b)) && a.forceLanded === b.forceLanded && Object.is(a.damage, b.damage) && a.special === b.special && headSame && Object.is(a.rollSaved, b.rollSaved) && Object.is(a.fell, b.fell);
}
{
  const j = new JkaMovement();
  const v = new THREE.Vector3();
  const p = new THREE.Vector3();
  const f = { value: 100, spend: () => {} };
  const e1 = j.step(1 / 60, v, p, true, plainCmd(false, false), f);
  const e2 = j.step(1 / 60, v, p, false, plainCmd(false, false), f);
  ok(e1 === e2 && e2.landed === -1 && !e2.jumped, 'the step hands back one record a body, written afresh by every step (it was a record made a step), no landing a number below nought');
}

// ---- 2-4. flights through the movement, moved as the game moves them ------------------------------------------------------
interface Flight {
  /** How far over its start the body rose, metres. */
  rise: number;
  /** The frames stepped, to the first past the top. */
  frames: number;
}
/**
 * A flight from level ground, stepped at `fps` and moved as the player's update moves the body: the velocity over the frame,
 * and (`mend`) the step's lift on top (`moveY`, then the place). `hold` is how long the jump key is down (from the first
 * frame), `hop` a saber move's hop (units a second, the player's three lines: the speed set, 2 cm up, the jump's start
 * marked, then the step in the air). Until the body is past its top.
 */
function fly(J: Jka, mend: boolean, fps: number, level: number, hold: number, hop: number | null): Flight {
  const jka = new J();
  jka.forceLevel = level;
  jka.reset();
  const dt = 1 / fps;
  const pos = new THREE.Vector3();
  const vel = new THREE.Vector3();
  const force = { value: 100, spend: (n: number) => (force.value = Math.max(0, force.value - n)) };
  let grounded = true;
  if (hop !== null) {
    vel.y = hop * UNIT;
    grounded = false;
    pos.y += 0.02;
    jka.markJumpStart(pos.y);
  }
  const start = pos.y;
  let top = pos.y;
  let t = 0;
  let frames = 0;
  for (let i = 0; i < 100000; i++) {
    const ev = jka.step(dt, vel, pos, grounded, plainCmd(hop === null && t < hold - 1e-12, hop === null && i === 0), force);
    if (ev.jumped) grounded = false;
    let moveY = vel.y * dt;
    if (mend) {
      const lift = (jka as unknown as { moveLift: number }).moveLift;
      if (lift !== 0) moveY += lift;
    }
    pos.y += moveY;
    frames++;
    if (pos.y > top) top = pos.y;
    t += dt;
    if (!grounded && vel.y < 0 && pos.y < top) break;
  }
  return { rise: top - start, frames };
}
const heightOf = (v0: number) => (v0 * v0) / (2 * G);

// 2. The plain jump.
{
  const H = heightOf(JKA.jumpVelocity * UNIT);
  const rows: string[] = [];
  let at60 = NaN;
  for (const fps of RATES) {
    const dt = 1 / fps;
    const n = fly(JkaMovement, true, fps, 0, 0.3, null);
    const bound = (G * dt * dt) / 8;
    ok(n.rise <= H + 1e-9 && n.rise >= H - bound - 1e-9, `${fps} fps: the plain jump (Force level 0) peaks at ${n.rise.toFixed(6)} m, ${(1000 * (H - n.rise)).toFixed(3)} mm under its height ${H.toFixed(6)} m, within g·dt²/8 = ${(1000 * bound).toFixed(3)} mm`);
    if (oldMove) {
      const o = fly(oldMove.JkaMovement, false, fps, 0, 0.3, null);
      rows.push(`${fps}: ${cm(o.rise)} -> ${cm(n.rise)} cm (+${cm(n.rise - o.rise)})`);
      if (fps === 60) at60 = n.rise - o.rise;
      ok(o.rise < H - 0.4 * JKA.jumpVelocity * UNIT * dt, `${fps} fps: the code before peaked ${cm(H - o.rise)} cm short, about half the jump's speed times the frame (${cm(0.5 * JKA.jumpVelocity * UNIT * dt)} cm): the fault the mend takes away`);
    }
  }
  if (oldMove) {
    ok(at60 > 0.045 && at60 < 0.051, `the change at 60 fps: the plain jump peaks ${cm(at60)} cm higher than before (the brief's "about +4.8 cm")`);
    note(`the plain jump's peak, before -> today, by frame rate: ${rows.join('; ')}`);
  }
}

// 2b. The landing's speed: the client's own speed at the touch (`PM_CrashLand`, solved from where the frame that came down
// began and how fast), where the step read the frame's end speed: moved at the average speed, the frame that crosses the
// ground ends up to a frame's gravity faster than the body touched (a plain hop read 5.8 to 6.5 m/s, 20 to 240 fps, where it
// comes down at the 5.7 it left at), and the landing clip goes by that speed.
function hopLanding(J: Jka, mend: boolean, fps: number, level: number, hold: number): number {
  const jka = new J();
  jka.forceLevel = level;
  jka.reset();
  const dt = 1 / fps;
  const pos = new THREE.Vector3();
  const vel = new THREE.Vector3();
  const force = { value: 100, spend: (n: number) => (force.value = Math.max(0, force.value - n)) };
  let grounded = true;
  let t = 0;
  for (let i = 0; i < 100000; i++) {
    const ev = jka.step(dt, vel, pos, grounded, plainCmd(t < hold - 1e-12, i === 0), force);
    if (ev.landed !== null && ev.landed >= 0 && i > 0) return Math.sqrt(ev.landed / 1e-4) * UNIT;
    if (ev.jumped) grounded = false;
    let moveY = vel.y * dt;
    if (mend) {
      const lift = (jka as unknown as { moveLift: number }).moveLift;
      if (lift !== 0) moveY += lift;
    }
    pos.y += moveY;
    // Level ground: the body stood on it where its move crossed it, as the controller stands it.
    if (!grounded && pos.y <= 0 && vel.y < 0) {
      pos.y = 0;
      grounded = true;
    }
    t += dt;
  }
  throw new Error('the hop never landed');
}
{
  const v0 = JKA.jumpVelocity * UNIT;
  const rows: string[] = [];
  for (const fps of RATES) {
    const n = hopLanding(JkaMovement, true, fps, 0, 0.3);
    ok(Math.abs(n - v0) < 1e-6, `${fps} fps: a plain hop's landing reads ${n.toFixed(6)} m/s, the ${v0.toFixed(6)} it left at (the speed at the touch)`);
    if (oldMove) rows.push(`${fps}: ${hopLanding(oldMove.JkaMovement, false, fps, 0, 0.3).toFixed(3)} -> ${n.toFixed(3)}`);
  }
  if (rows.length) note(`a plain hop's landing speed, m/s, before (the end speed of a move by the end speed) -> today: ${rows.join('; ')}`);
  // A body already coming down as its last frame began, which the controller then stood 5 cm above where that frame began
  // (a step up): it cannot have touched higher than it began, so the touch's speed is the one it began the frame with,
  // slower than the end speed and no slower than that.
  for (const fps of RATES) {
    const jka = new JkaMovement();
    jka.forceLevel = 0;
    jka.reset();
    const dt = 1 / fps;
    const pos = new THREE.Vector3(0, 3, 0);
    const vel = new THREE.Vector3();
    const force = { value: 100, spend: () => {} };
    let began = pos.y;
    let vBegan = 0;
    for (let i = 0; i < Math.round(0.4 * fps); i++) {
      began = pos.y;
      vBegan = vel.y;
      jka.step(dt, vel, pos, false, plainCmd(false, false), force);
      pos.y += vel.y * dt + jka.moveLift;
    }
    const end = -vel.y;
    pos.y = began + 0.05;
    const ev = jka.step(dt, vel, pos, true, plainCmd(false, false), force);
    const got = ev.landed < 0 ? Number.NaN : Math.sqrt(ev.landed / 1e-4) * UNIT;
    ok(Math.abs(got + vBegan) < 1e-6 && got < end, `${fps} fps: a fall stood 5 cm above where its last frame began reads ${got.toFixed(4)} m/s, the speed that frame began with (${(-vBegan).toFixed(4)}), not its end speed (${end.toFixed(4)})`);
  }
}

// 3. A Force user's one-frame tap, and the Force jump held.
{
  for (const level of [1, 2, 3]) {
    const v0 = (JKA.jumpVelocity + JKA.forceJumpStrength[level] / 10) * UNIT;
    const H = heightOf(v0);
    let worst = 0;
    for (const fps of RATES) {
      const dt = 1 / fps;
      const n = fly(JkaMovement, true, fps, level, dt, null);
      const off = H - n.rise;
      ok(n.rise <= H + 1e-9 && off <= (G * dt * dt) / 8 + 1e-9, `${fps} fps, level ${level}: a one-frame tap is lifted on its jump frame (${(v0 / UNIT).toFixed(0)} units a second, the Force jump's own rule) and peaks at ${n.rise.toFixed(4)} m, within g·dt²/8 of that flight's own ${H.toFixed(4)} m`);
      worst = Math.max(worst, off);
    }
    note(`level ${level}: a one-frame tap is no plain jump (its jump frame takes the Force jump's lift); from there it flies exact, at most ${(1000 * worst).toFixed(3)} mm under its own top`);
  }
  const lines: string[] = [];
  for (const level of [1, 2, 3]) {
    const now: number[] = [];
    const was: number[] = [];
    for (const fps of RATES) {
      now.push(fly(JkaMovement, true, fps, level, 3, null).rise);
      if (oldMove) was.push(fly(oldMove.JkaMovement, false, fps, level, 3, null).rise);
    }
    const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
    lines.push(`level ${level} at ${RATES.join('/')} fps: today ${now.map((x) => x.toFixed(3)).join(' / ')} m (spread ${cm(spread(now))} cm)` + (was.length ? `; before ${was.map((x) => x.toFixed(3)).join(' / ')} m (spread ${cm(spread(was))} cm)` : ''));
    ok(now.every((x) => x > 0.8), `level ${level}: the Force jump held still rises past the plain jump at every rate (reported, not mended)`);
  }
  for (const l of lines) note(`the Force jump held 3 s, its peak by frame rate: ${l}`);
}

// 4. The saber's leaps.
{
  for (const hop of [250, 350]) {
    const H = heightOf(hop * UNIT);
    const rows: string[] = [];
    for (const fps of RATES) {
      const dt = 1 / fps;
      const n = fly(JkaMovement, true, fps, 3, 0, hop);
      ok(n.rise <= H + 1e-9 && n.rise >= H - (G * dt * dt) / 8 - 1e-9, `${fps} fps: a saber leap's hop of ${hop} units a second peaks ${n.rise.toFixed(5)} m over where it left, within g·dt²/8 of its ${H.toFixed(5)} m`);
      if (oldMove) {
        const o = fly(oldMove.JkaMovement, false, fps, 3, 0, hop);
        rows.push(`${fps}: ${cm(o.rise)} -> ${cm(n.rise)} cm`);
      }
    }
    if (rows.length) note(`the hop of ${hop} (height ${cm(H)} cm), before -> today: ${rows.join('; ')}`);
  }
}

// ---- 5. through the harness on the real Rapier ----------------------------------------------------------------------------
interface HarnessJump {
  rise: number;
  stand: number;
  trace: number[][];
  jumpFrame: number;
}
async function harnessJump(H: Harness, fps: number): Promise<HarnessJump> {
  const physics = await H.makePhysics();
  H.ground(physics, 0);
  physics.stepOnce();
  const b = new H.TestBody(physics);
  b.jka.forceLevel = 0;
  // Stood on the ground from the first frame (no fall to settle, whose every frame the mend moves): the stand is the same
  // step for step in both, and the jump is the first frame in the air.
  b.place(0, 0, 0);
  b.grounded = true;
  const dt = 1 / fps;
  const trace: number[][] = [];
  // Each frame's place, velocity, verdict, and whether its step took gravity (today's lift; nought before, which had none).
  const row = () => trace.push([b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z, b.grounded ? 1 : 0, (b.jka as unknown as { moveLift?: number }).moveLift ?? 0]);
  for (let i = 0; i < fps; i++) {
    b.frame(dt);
    row();
  }
  const stand = b.pos.y;
  const jumpFrame = trace.length;
  b.key('Space', true);
  b.frame(dt);
  b.key('Space', false);
  row();
  let top = b.pos.y;
  for (let i = 0; i < 4 * fps; i++) {
    b.frame(dt);
    row();
    if (b.pos.y > top) top = b.pos.y;
    if (b.grounded && i > 2) break;
  }
  physics.world.free();
  return { rise: top - stand, stand, trace, jumpFrame };
}
/**
 * The frames from the jump's own on that the controller still called grounded, up to the first it did not: each such frame's
 * step was taken on the ground, so took no gravity and lifted nothing. (The controller calls a body grounded while the end
 * of its move stands within about 9 cm of the floor, rising or not; the player and the harness take its word. Outside this
 * part: booked in the ledger.)
 */
const groundedAfterJump = (j: HarnessJump) => {
  let k = 0;
  while (j.jumpFrame + k < j.trace.length && j.trace[j.jumpFrame + k][6] === 1) k++;
  return k;
};
{
  const H = heightOf(JKA.jumpVelocity * UNIT);
  const rows: string[] = [];
  for (const fps of RATES) {
    const dt = 1 / fps;
    const n = await harnessJump(today, fps);
    // The harness's own tolerance: the engine moves the capsule in single precision (a few micrometres over a flight).
    const tol = 1e-4;
    const held = groundedAfterJump(n);
    if (held === 0) ok(n.rise <= H + tol && n.rise >= H - (G * dt * dt) / 8 - tol, `${fps} fps, the harness on the real Rapier: the plain jump rises ${n.rise.toFixed(5)} m over where it stood (${n.stand.toFixed(4)} m), within g·dt²/8 + 0.1 mm of ${H.toFixed(5)} m`);
    else {
      ok(n.rise >= H - (G * dt * dt) / 8 - tol, `${fps} fps, the harness on the real Rapier: the plain jump is never short of its height (${n.rise.toFixed(5)} m against ${H.toFixed(5)} m)`);
      note(`${fps} fps, outside this part: the controller called the jump's first ${held} frame${held > 1 ? 's' : ''} grounded (their ends within its reach of the floor), whose steps took no gravity, so the jump rose ${cm(n.rise - H)} cm over its height`);
    }
    if (!oldHarness) continue;
    const o = await harnessJump(oldHarness, fps);
    const oHeld = groundedAfterJump(o);
    if (oHeld > 0) note(`${fps} fps, before (${BEFORE}): the controller called the jump's first ${oHeld} frame${oHeld > 1 ? 's' : ''} grounded, and it rose ${o.rise.toFixed(5)} m`);
    let first = -1;
    const len = Math.min(o.trace.length, n.trace.length);
    for (let i = 0; i < len && first < 0; i++) if (o.trace[i].slice(0, 7).some((x, k) => !Object.is(x, n.trace[i][k]))) first = i;
    // (Airborne: the frame's step was taken in the air and took gravity, whatever the controller called its end.)
    const firstAir = first >= 0 && n.trace[first][7] !== 0;
    ok(first === n.jumpFrame && firstAir, `${fps} fps: against the harness as it stood (${BEFORE}), every frame of the stand is the same by Object.is (${n.jumpFrame} frames) and the first that differs (frame ${first}) is the jump's own first frame, its step taken in the air with gravity`);
    rows.push(`${fps}: ${cm(o.rise)} -> ${cm(n.rise)} cm (${n.rise >= o.rise ? '+' : ''}${cm(n.rise - o.rise)}; grounded after the jump ${oHeld} -> ${held})`);
  }
  if (rows.length) note(`the harness's plain jump, before -> today: ${rows.join('; ')}`);
}

console.log(`jumpMend: ${checks} checks passed`);
