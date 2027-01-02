// The cockpit view: hovering and flying put the camera at the same point, Alt looks from the eye itself, and the
// hovering cockpit spends the mouse so nothing reaches the orbit. And the view from a hovering ship, flown by the game's own
// `Vehicle`: it rises and turns by even shares a frame on a screen faster than the physics' sixtieths.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ThirdPersonCamera } from '../../../src/core/camera.ts';
import type { Input } from '../../../src/core/input';
import { Physics } from '../../../src/core/physics.ts';
import { PUSH, Yard, fighter } from './hullYard.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

type FakeInput = { wheel: number; mouseDX: number; mouseDY: number; locked: boolean };
const makeInput = (): FakeInput => ({ wheel: 0, mouseDX: 0, mouseDY: 0, locked: true });
const asInput = (i: FakeInput) => i as unknown as Input;
const inFirstPerson = (): ThirdPersonCamera => {
  const cam = new ThirdPersonCamera(1);
  cam.distance = 0;
  cam.zoomTarget = 0;
  return cam;
};

let seed = 777;
const rand = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const randQuat = () => {
  const u1 = rand(), u2 = rand() * 2 * Math.PI, u3 = rand() * 2 * Math.PI;
  const a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
  return new THREE.Quaternion(a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3));
};
const quatNear = (a: THREE.Quaternion, b: THREE.Quaternion, eps: number) => Math.abs(Math.abs(a.dot(b)) - 1) < eps;

// Lift-off never moves the view: the hovering cockpit and the flight chase in first person put the camera at the same
// point (pos + q * eye) turned the same way.
{
  let samePos = true;
  let sameTurn = true;
  let bothFirst = true;
  for (let i = 0; i < 20; i++) {
    const group = new THREE.Group();
    group.position.set((rand() - 0.5) * 2000, rand() * 300, (rand() - 0.5) * 2000);
    group.quaternion.copy(randQuat());
    group.updateMatrixWorld(true);
    const eye = new THREE.Vector3((rand() - 0.5) * 4, rand() * 5, (rand() - 0.5) * 10);
    const a = inFirstPerson();
    a.cockpit(asInput(makeInput()), 1 / 60, group.localToWorld(eye.clone()), group.quaternion, 0);
    const b = inFirstPerson();
    b.chase(asInput(makeInput()), 1 / 60, group.position, group.quaternion, 0, 10, eye);
    if (a.camera.position.distanceTo(b.camera.position) > 1e-9 * Math.max(1, group.position.length())) samePos = false;
    if (!quatNear(a.camera.quaternion, b.camera.quaternion, 1e-9)) sameTurn = false;
    if (!a.firstPerson || !b.firstPerson) bothFirst = false;
  }
  ok(samePos, 'lift-off: the cockpit and the flight chase put the camera at the same point for twenty hull poses');
  ok(sameTurn, 'and turn it the same way');
  ok(bothFirst, 'and both stay in first person');
}

// The chase in the cockpit is level, so the orbit it hands back to starts from the nose.
{
  const cam = inFirstPerson();
  cam.chase(asInput(makeInput()), 1 / 60, new THREE.Vector3(), new THREE.Quaternion(), 0.4, 10, new THREE.Vector3(0, 1, 2));
  ok(cam.pitch === 0 && Math.abs(cam.yaw - (0.4 + Math.PI)) < 1e-12, 'the chase in the cockpit leaves the orbit level behind the nose');
  const out = new ThirdPersonCamera(1);
  out.chase(asInput(makeInput()), 1 / 60, new THREE.Vector3(), new THREE.Quaternion(), 0.4, 10, null);
  ok(out.pitch === 0.32, 'wheeled out it keeps the chase\'s tilt');
}

// Alt does not move the eye: with eyeAhead 0 the camera is exactly at the eye; by default 0.12 ahead along the view.
{
  const eye = new THREE.Vector3(3, 7, -2);
  const under = eye.clone().add(new THREE.Vector3(0, -1.5, 0));
  const cam = inFirstPerson();
  cam.yaw = 2.1;
  cam.pitch = 0.3;
  cam.update(asInput(makeInput()), under, null, 1 / 60, eye.clone(), 1, 1.5, 0);
  ok(cam.firstPerson && cam.camera.position.distanceTo(eye) < 1e-12, 'Alt from the cockpit: the camera sits exactly at the eye');
  const old = inFirstPerson();
  old.yaw = 2.1;
  old.pitch = 0.3;
  old.update(asInput(makeInput()), under, null, 1 / 60, eye.clone(), 1, 1.5);
  old.camera.updateMatrixWorld(true);
  const look = old.camera.getWorldDirection(new THREE.Vector3());
  const ahead = old.camera.position.clone().sub(eye);
  ok(Math.abs(ahead.length() - 0.12) < 1e-9 && ahead.normalize().dot(look) > 1 - 1e-9, 'everyone else keeps today\'s 0.12 ahead of the eyes along the view');
}

// The cockpit spends the mouse, keeps the orbit level behind the nose, and with zoom off leaves the wheel alone.
{
  const cam = inFirstPerson();
  const input = makeInput();
  input.mouseDX = 40;
  input.mouseDY = -25;
  cam.cockpit(asInput(input), 1 / 60, new THREE.Vector3(1, 2, 3), new THREE.Quaternion(), 1.3);
  ok(input.mouseDX === 0 && input.mouseDY === 0, 'the cockpit spends the mouse');
  ok(Math.abs(cam.yaw - (1.3 + Math.PI)) < 1e-12 && cam.pitch === 0, 'the orbit\'s yaw is the heading + PI and its pitch level');
  const wheeled = makeInput();
  wheeled.wheel = 1;
  const before = cam.distance;
  cam.cockpit(asInput(wheeled), 1 / 60, new THREE.Vector3(1, 2, 3), new THREE.Quaternion(), 1.3, false);
  ok(wheeled.wheel === 1 && cam.distance === before, 'with zoom off a wheel notch is left in the input and the distance is unchanged');
  cam.cockpit(asInput(wheeled), 1 / 60, new THREE.Vector3(1, 2, 3), new THREE.Quaternion(), 1.3);
  ok(wheeled.wheel === 0 && cam.zoomTarget > 0, 'with zoom on the notch takes the view out');
}

// Wheeling out of the hovering cockpit: the caller's rule (placeCamera) keeps the eye only while cockpit() leaves the
// view in first person; on the frame it crosses out, the same frame is drawn from the orbit, never from the eye with
// the head shown again.
{
  const eye = new THREE.Vector3(4, 9, -3);
  const under = eye.clone().add(new THREE.Vector3(0, -1.5, 0));
  const hull = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.7);
  const cam = inFirstPerson();
  /** placeCamera's cockpit branch and its fall-through, on one frame: 'eye' or 'orbit'. */
  const frame = (input: FakeInput): 'eye' | 'orbit' => {
    cam.cockpit(asInput(input), 1 / 60, eye, hull, 0.7);
    if (cam.firstPerson) return 'eye';
    cam.update(asInput(input), under, null, 1 / 60, eye, 1, 1.5);
    return 'orbit';
  };
  const notch = makeInput();
  notch.wheel = 1;
  const views: string[] = [frame(notch)];
  let atEyeWhileFirst = cam.camera.position.distanceTo(eye) < 1e-12 || views[0] === 'orbit';
  while (views[views.length - 1] === 'eye' && views.length < 120) {
    views.push(frame(makeInput()));
    if (views[views.length - 1] === 'eye' && cam.camera.position.distanceTo(eye) >= 1e-12) atEyeWhileFirst = false;
  }
  ok(atEyeWhileFirst && views.length > 1 && views[views.length - 1] === 'orbit', 'a wheel notch keeps the eye for the frames still in first person, then goes out');
  ok(!cam.firstPerson && cam.camera.position.distanceTo(eye) > 0.3, 'the frame the view leaves first person is drawn from the orbit, not from the eye');
}

// The chase with something in the way (a shuttle's passenger watching it on a walled pad): it stands
// in front of the wall on its own line to the hull, never behind it, the moment the wall is there; it
// goes back out eased, never in one frame, once the wall has gone; and a chase with nothing to test
// against (a ship's own) stands exactly where it always did.
{
  const target = new THREE.Vector3(10, 5, -20);
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.8);
  const reach = 50;
  const dt = 1 / 60;
  const settled = (cam: ThirdPersonCamera, blocked: ((a: THREE.Vector3, b: THREE.Vector3) => number | null) | null, rise?: number) => {
    for (let i = 0; i < 120; i++) cam.chase(asInput(makeInput()), dt, target, turn, 0.8, reach, null, blocked, rise);
    return cam.camera.position.clone();
  };
  const free = new ThirdPersonCamera(1);
  const plain = settled(free, null);
  const back = plain.clone().sub(target);
  const full = back.length();
  // Exactly the old chase: `reach * (0.35 + distance / 12)` back and 0.32 of that up, in the hull's frame.
  const d = reach * (0.35 + 7 / 12);
  const want = new THREE.Vector3(0, d * 0.32, -d).applyQuaternion(turn).add(target);
  ok(plain.distanceTo(want) < 1e-6, `a chase with nothing to test against stands where it always has (${plain.distanceTo(want).toExponential(1)} m off)`);
  const low = settled(new ThirdPersonCamera(1), null, 0.12);
  const lowBack = low.clone().sub(target).applyQuaternion(turn.clone().invert());
  ok(Math.abs(lowBack.y / -lowBack.z - 0.12) < 1e-6, `and a lower rise stands it lower for the same distance back (${(lowBack.y / -lowBack.z).toFixed(3)} a metre)`);

  // A wall across the line 20 m out from the target.
  const wallAt = 20;
  const wall = (a: THREE.Vector3, b: THREE.Vector3) => (a.distanceTo(b) > wallAt ? wallAt : null);
  const cam = new ThirdPersonCamera(1);
  settled(cam, null);
  cam.chase(asInput(makeInput()), dt, target, turn, 0.8, reach, null, wall);
  const inFront = cam.camera.position.clone().sub(target);
  ok(Math.abs(inFront.length() - (wallAt - 0.35)) < 1e-6 && inFront.clone().normalize().dot(back.clone().normalize()) > 1 - 1e-9, `on the first frame a wall is there, the view stands just in front of it on its own line (${inFront.length().toFixed(2)} m out of ${full.toFixed(2)})`);
  // The wall gone: out again, eased.
  let biggest = 0;
  let prev = inFront.length();
  let frames = 0;
  for (; frames < 600; frames++) {
    cam.chase(asInput(makeInput()), dt, target, turn, 0.8, reach, null, () => null);
    const now = cam.camera.position.distanceTo(target);
    biggest = Math.max(biggest, now - prev);
    prev = now;
    if (full - now < 0.01) break;
  }
  ok(biggest < 1 && frames > 30 && frames < 600, `the wall gone, it goes back out over ${(frames * dt).toFixed(2)} s, never more than ${biggest.toFixed(2)} m in a frame`);
  // And back in at once if the wall comes back while it is on its way out.
  cam.chase(asInput(makeInput()), dt, target, turn, 0.8, reach, null, wall);
  ok(Math.abs(cam.camera.position.distanceTo(target) - (wallAt - 0.35)) < 1e-6, 'and in again at once if the wall comes back');
  // A wall right at the target leaves the view at the nearest rather than on the target itself.
  cam.chase(asInput(makeInput()), dt, target, turn, 0.8, reach, null, () => 0.1);
  ok(Math.abs(cam.camera.position.distanceTo(target) - 0.3) < 1e-6, 'and a wall right at the target leaves it at the nearest it ever comes, never on the target');
  // Letting go of the chase forgets the wall.
  cam.release();
  cam.chase(asInput(makeInput()), dt, target, turn, 0.8, reach, null, () => null);
  ok(Math.abs(cam.camera.position.distanceTo(target) - full) < 1e-6, 'and a chase begun afresh has nothing in its way from its first frame');
}

// ---- a hovering ship is drawn between the physics' steps -------------------------------------------
await Physics.create();
{
  const D = 180 / Math.PI;
  const unevenness = (fps: number, jitter: number): { turn: number; rise: number; lag: number; lagTurn: number; locked: number; rest: number; jump: number; seat: number } => {
    const y = new Yard();
    const v = y.put(fighter());
    const cam = inFirstPerson();
    const input = makeInput();
    const eyeAt = new THREE.Vector3(0, 1.1, 1);
    const eye = new THREE.Vector3();
    const d = { ...PUSH, throttle: 0 };
    let n = 0;
    // A frame as the game takes it: every hull stepped, then the physics, then the camera at the eye the drawn hull carries.
    const frame = (): void => {
      const dt = (1 + (n++ % 2 ? jitter : -jitter)) / fps;
      v.update(dt, y.physics, d, y.floor, () => -Infinity);
      y.physics.step(dt);
      v.group.updateMatrixWorld(true);
      eye.copy(eyeAt).applyMatrix4(v.group.matrixWorld);
      cam.cockpit(asInput(input), dt, eye, v.group.quaternion, v.heading);
      cam.camera.updateMatrixWorld();
    };
    const q = new THREE.Quaternion();
    const body = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const go = (secs: number, skip: number): { turn: number; rise: number; lag: number; lagTurn: number; locked: number } => {
      const o = { turn: 0, rise: 0, lag: 0, lagTurn: 0, locked: 0 };
      let t0 = Number.NaN;
      let r0 = Number.NaN;
      for (let k = 0; k < secs * fps; k++) {
        q.copy(cam.camera.quaternion);
        p.copy(cam.camera.position);
        frame();
        const t = q.angleTo(cam.camera.quaternion) * D;
        const r = cam.camera.position.y - p.y;
        if (k > skip * fps) {
          o.turn = Math.max(o.turn, Math.abs(t - t0));
          o.rise = Math.max(o.rise, Math.abs(r - r0));
          const b = v.body.translation();
          o.lag = Math.max(o.lag, Math.hypot(b.x - v.group.position.x, b.y - v.group.position.y, b.z - v.group.position.z));
          o.lagTurn = Math.max(o.lagTurn, v.quaternion(body).angleTo(v.group.quaternion) * D);
          // The cockpit against the glass: where a place on the panel stands from the eye, which nothing may move.
          o.locked = Math.max(o.locked, eye.set(0.2, 0.9, 1.7).applyMatrix4(v.group.matrixWorld).applyMatrix4(cam.camera.matrixWorldInverse).distanceTo(new THREE.Vector3(-0.2, -0.2, -0.7)));
        }
        t0 = t;
        r0 = r;
      }
      return o;
    };
    go(1, 1);
    const rest = v.group.position.distanceTo(new THREE.Vector3(v.pos.x, v.pos.y, v.pos.z));
    d.up = true;
    const up = go(2, 1);
    d.up = false;
    go(1, 1);
    (d as { heading: number | null }).heading = v.heading + 2.4;
    const round = go(1.2, 0.5);
    // Its pilot is seated by the turn it is drawn at, not the engine's.
    const seat = v.drawnTurn(body).angleTo(v.group.quaternion) * D;
    // Put somewhere else between two frames: drawn there at once, never carried across.
    v.teleport(new THREE.Vector3(300, 40, -200), new THREE.Quaternion(), 0);
    frame();
    const jump = v.group.position.distanceTo(new THREE.Vector3(300, 40, -200));
    y.free();
    return { turn: round.turn, rise: up.rise, lag: Math.max(up.lag, round.lag), lagTurn: round.lagTurn, locked: Math.max(up.locked, round.locked), rest, jump, seat };
  };
  for (const [fps, jitter] of [[60, 0], [120, 0], [144, 0], [60, 0.2], [240, 0]] as const) {
    const e = unevenness(fps, jitter);
    const shares = jitter ? 2 * jitter : 0;
    const turnA = (1.1 * D) / fps;
    const riseA = 10.5 / fps;
    ok(e.turn < turnA * (0.08 + shares) && e.rise < riseA * (0.08 + shares), `${fps} frames a second${jitter ? ', uneven ones' : ''}: lifting off and turning at a hover the view goes evenly (${e.turn.toFixed(3)} degrees and ${(e.rise * 1000).toFixed(1)} mm at the most between one frame's share and the next, of ${turnA.toFixed(2)} and ${(riseA * 1000).toFixed(0)})`);
    ok(e.locked < 1e-6 && e.seat < 1e-4, 'the cockpit stands still against the eye all the while, and its pilot is seated by the same turn');
    ok(e.rest < 0.01 && e.lag < 0.45 && e.lagTurn < 2.6 && e.jump < 0.4, `and it is drawn where its body is at rest, no more than two steps behind it on the move (${e.lag.toFixed(2)} m, ${e.lagTurn.toFixed(1)} degrees), and at once where it is put`);
  }
}

console.log(`${checks} checks passed`);
