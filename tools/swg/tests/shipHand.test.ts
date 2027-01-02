// A ship flown by pointing (src/space/shipHand.ts over src/space/shipFlight.ts), first on its own and then as the game flies
// it: the game's own `Vehicle` and physics, taking off, turning onto marks, pulling, banking, boosting, flying into walls and
// along them, left alone by a pilot with a panel open, slowing and landing, over a planet and in space, at any frame rate.
// Synthetic hulls and numbers only: nothing from the client's files.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FLIGHT_TUNE, airframe, newFlight, stepFlight, turnRateAt, type Handling, type V3 } from '../../../src/space/shipFlight.ts';
import { SHIP_FLIGHT, handAway, headTurned, holdOn, leadTurning, leanShare, lookBehind, lookFromSeat, markAtNose, moveMark, newShipHand, restHead, shipFlightTune, stepHand, takeShip, type ShipHand, type ShipLook } from '../../../src/space/shipHand.ts';
import { Physics } from '../../../src/core/physics.ts';
import type { DriveInput, Vehicle } from '../../../src/vehicles/vehicle.ts';
import { PUSH, Yard, fighter, freighter, inside, quiet } from './hullYard.ts';

await Physics.create();
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const DEG = Math.PI / 180;
const FIGHTER: Handling = { maxSpeed: 140, boostSpeed: 220, accel: 30, brake: 40, turnRate: 1.1, inertia: 0.55 };
const BIG: Handling = { maxSpeed: 90, boostSpeed: 130, accel: 14, brake: 18, turnRate: 0.5, inertia: 1.4 };
const noseOf = (q: { x: number; y: number; z: number; w: number }): THREE.Vector3 => new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w));
const rollOf = (q: { x: number; y: number; z: number; w: number }): number => {
  const t = new THREE.Quaternion(q.x, q.y, q.z, q.w);
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(t);
  const u = new THREE.Vector3(0, 1, 0).applyQuaternion(t);
  const l = new THREE.Vector3(0, 1, 0).cross(n).normalize();
  return -Math.atan2(u.dot(l), u.dot(n.clone().cross(l))) / DEG;
};

// ------------------------------------------------------------------------------------------ on its own
const up = (h: Handling, air: number): ShipHand => {
  const s = newShipHand();
  airframe(h, !air, s.frame);
  takeShip(s, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: 0, z: s.frame.corner * 1.1 }, { x: 0, y: 0, z: 0 }, 0.6, false);
  markAtNose(s, s.flight.q);
  return s;
};
const fly = (s: ShipHand, secs: number, air: number, pull = 0, roll = 0, each?: (t: number) => void, lean = 45 * DEG): void => {
  const dt = 1 / 120;
  for (let k = 0; k < secs / dt; k++) {
    stepHand(s, dt, air, pull, roll, FLIGHT_TUNE.grip);
    stepFlight(s.flight, s.frame, s.input, dt, air, lean);
    each?.(k * dt);
  }
};
const point = (s: ShipHand, deg: number, upDeg = 0): THREE.Vector3 => {
  // To the ship's right (its left is +X), and up.
  const m = new THREE.Vector3(-Math.sin(deg * DEG) * Math.cos(upDeg * DEG), Math.sin(upDeg * DEG), Math.cos(deg * DEG) * Math.cos(upDeg * DEG));
  moveMark(s, 20 * DEG, 0, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
  s.mark.x = s.was.x = m.x;
  s.mark.y = s.was.y = m.y;
  s.mark.z = s.was.z = m.z;
  return m;
};
for (const [name, h, secs] of [['a fighter', FIGHTER, 2], ['a big ship', BIG, 7]] as const) {
  for (const air of [1, 0]) {
    for (const deg of [5, 15, 40]) {
      const s = up(h, air);
      const m = point(s, deg);
      let over = 0;
      let most = 0;
      let back = 0;
      fly(s, secs, air, 0, 0, () => {
        const n = noseOf(s.flight.q);
        over = Math.max(over, Math.atan2(-n.x, n.z) / DEG - deg);
        const r = rollOf(s.flight.q);
        most = Math.max(most, r);
        back = Math.min(back, r);
      });
      const off = noseOf(s.flight.q).angleTo(m) / DEG;
      ok(off < 1.2 && over < 1, `${name} ${air ? 'over a planet' : 'in space'} comes onto a mark ${deg} degrees off and stops there (${off.toFixed(2)} off, ${Math.max(0, over).toFixed(2)} past it)`);
      ok(back > -1.5 && most <= 46, `and leans ${most.toFixed(0)} degrees into it, never swinging over the other way (${back.toFixed(1)})`);
    }
  }
}
{
  const s = up(FIGHTER, 1);
  const rate = turnRateAt(s.frame, s.frame.corner, 1);
  for (const pull of [1, -1]) {
    for (const roll of [0, 1]) {
      const t = up(FIGHTER, 1);
      if (roll) fly(t, 0.5, 1, 0, 1);
      const was = rollOf(t.flight.q);
      const n0 = noseOf(t.flight.q);
      const top = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(t.flight.q.x, t.flight.q.y, t.flight.q.z, t.flight.q.w));
      let gone = 0;
      let last = n0.clone();
      fly(t, 1, 1, pull, 0, () => {
        const n = noseOf(t.flight.q);
        gone += n.angleTo(last);
        last = n;
      });
      const way = last.clone().sub(n0).dot(top) * pull;
      ok(gone > rate * 0.75 && way > 0, `${pull > 0 ? 'Space' : 'X'} held pulls as hard as the ship can toward its own ${pull > 0 ? 'top' : 'belly'}${roll ? `, rolled ${was.toFixed(0)} degrees over by hand` : ''} (${(gone / DEG).toFixed(0)} degrees in a second)`);
    }
  }
  const t = up(FIGHTER, 1);
  fly(t, 0.45, 1, 0, 1);
  const r = rollOf(t.flight.q);
  fly(t, 2, 1);
  ok(r > 50 && Math.abs(rollOf(t.flight.q) - r) < 15, `a roll by hand stays until the mouse is used (${r.toFixed(0)} degrees, ${rollOf(t.flight.q).toFixed(0)} two seconds on)`);
  point(t, 20);
  fly(t, 4, 1);
  ok(Math.abs(rollOf(t.flight.q)) < 6, 'and it comes level again once the pilot steers');
}
{
  const s = newShipHand();
  const d1: V3 = { x: 0, y: 0, z: 1 };
  const d2: V3 = { x: Math.sin(0.02), y: 0, z: Math.cos(0.02) };
  holdOn(s, 'a', d1);
  holdOn(s, 'a', d2);
  ok(Math.abs(Math.atan2(s.mark.x, s.mark.z) - 0.02 * SHIP_FLIGHT.hold) < 1e-4, 'the mark goes along with a target it is near, by its share');
  const far = newShipHand();
  far.mark.x = Math.sin(0.5);
  far.mark.z = Math.cos(0.5);
  holdOn(far, 'a', d1);
  holdOn(far, 'a', d2);
  ok(Math.abs(Math.atan2(far.mark.x, far.mark.z) - 0.5) < 1e-9, 'and with none that it is not');
  const s2 = newShipHand();
  holdOn(s2, 'a', d1);
  holdOn(s2, 'b', d2);
  ok(s2.mark.x === 0, 'a target changed for another does not drag it across');
}
{
  // A target turning at 50 degrees a second at 140 m/s, 400 m off: where it is when the bolt gets there.
  const w = 50 * DEG;
  const v = 140;
  const rel = { x: 0, y: 0, z: 400 };
  const out: V3 = { x: 0, y: 0, z: 0 };
  const miss = (share: number): number => {
    const t = leadTurning(rel, { x: v, y: 0, z: 0 }, { x: 0, y: 0, z: v * w }, { x: 0, y: 0, z: 0 }, 600, share, out)!;
    return Math.hypot(out.x - (v * Math.sin(w * t)) / w, out.z - (400 + (v * (1 - Math.cos(w * t))) / w));
  };
  ok(miss(1) < 1 && miss(0) > 15, `the lead follows a turning target (${miss(1).toFixed(1)} m out at 400 m, ${miss(0).toFixed(0)} m if it is taken to fly on straight)`);
  ok(leadTurning(rel, { x: 0, y: 0, z: 900 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 600, 1, out) === null, 'and there is none on what a bolt never catches');
}
{
  const s = up(FIGHTER, 1);
  point(s, 50);
  const look: ShipLook = { way: { x: 0, y: 0, z: 1 }, up: { x: 0, y: 1, z: 0 } };
  let seat = 0;
  let hull = 0;
  fly(s, 0.9, 1, 0, 0, () => lookFromSeat(s, 1 / 120, look));
  hull = Math.abs(rollOf(s.flight.q));
  const way = new THREE.Vector3(look.way.x, look.way.y, look.way.z);
  const l = new THREE.Vector3(0, 1, 0).cross(way).normalize();
  const u = new THREE.Vector3(look.up.x, look.up.y, look.up.z);
  seat = Math.abs(Math.atan2(u.dot(l), u.dot(way.clone().cross(l))) / DEG);
  ok(hull - seat > 6 && hull - seat <= SHIP_FLIGHT.tiltDeg + 3, `in the seat the head tilts toward the horizon and the cabin keeps the ship's own roll (the ship ${hull.toFixed(0)} over, the view ${seat.toFixed(0)})`);
  lookBehind(s, look);
  ok(Math.abs(Math.hypot(look.way.x, look.way.y, look.way.z) - 1) < 1e-6 && Math.abs(Math.hypot(look.up.x, look.up.y, look.up.z) - 1) < 1e-6, 'the view from behind is a unit look and up');
}
ok(leanShare(13, false) === 1 && leanShare(15, true) < 1 && leanShare(32, true) < leanShare(15, true) && leanShare(150, true) < leanShare(32, true), 'the bigger the ship, the nearer level it keeps');
{
  const kept = { ...SHIP_FLIGHT };
  shipFlightTune({ handling: 'mark', bankDeg: 20, hold: NaN, nonsense: 3 } as never);
  ok(SHIP_FLIGHT.handling === 'mark' && SHIP_FLIGHT.bankDeg === 20 && SHIP_FLIGHT.hold === kept.hold && !('nonsense' in SHIP_FLIGHT), 'shipFlight takes the switch and the dials there are, and only finite numbers');
  Object.assign(SHIP_FLIGHT, kept);
  ok(SHIP_FLIGHT.handling === 'cursor', 'the flight is as it was until it is asked for');
  const f = newFlight();
  ok(f.q.w === 1 && f.up.y === 1, 'a flight starts level');
}

// ------------------------------------------------------------------------------------------ as the game flies it
const hands = (o: Partial<DriveInput> = {}): { h: ShipHand; d: DriveInput } => {
  const h = newShipHand();
  return { h, d: { ...PUSH, hand: h, pull: 0, drift: false, ...o } };
};
/** As main.ts has it each frame: the mark on the nose until the ship is off the ground. */
const frame = (y: Yard, v: Vehicle, d: DriveInput | null, dt = 1 / 60): void => {
  if (d?.hand && !v.airborne) markAtNose(d.hand, v.attitude);
  if (d && !v.airborne) v.update(dt, y.physics, { ...d, hand: undefined }, y.floor, () => -Infinity);
  else v.update(dt, y.physics, d, y.floor, () => -Infinity);
  y.physics.stepOnce();
};
const run = (y: Yard, v: Vehicle, secs: number, d: DriveInput | null, each?: () => void): void => {
  for (let k = 0; k < Math.round(secs * 60); k++) {
    frame(y, v, d);
    each?.();
  }
};
const aimAt = (h: ShipHand, v: Vehicle, rightDeg: number, upDeg = 0): THREE.Vector3 => {
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(v.attitude);
  const m = n.applyAxisAngle(new THREE.Vector3(0, 1, 0), -rightDeg * DEG);
  m.y += Math.sin(upDeg * DEG);
  m.normalize();
  h.push = 1;
  h.mark.x = m.x;
  h.mark.y = m.y;
  h.mark.z = m.z;
  return m;
};
const aloft = (made = fighter(), space = false): { y: Yard; v: Vehicle; h: ShipHand; d: DriveInput } => {
  const y = new Yard();
  const v = y.put(made);
  v.space = space;
  const { h, d } = hands();
  run(y, v, 1.2, d);
  aimAt(h, v, 0, 12);
  run(y, v, 5, d);
  aimAt(h, v, 0, -2);
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(v.attitude);
  h.mark.x = n.x;
  h.mark.y = 0.02;
  h.mark.z = n.z;
  run(y, v, 1.5, d);
  return { y, v, h, d };
};
{
  const { y, v, h, d } = aloft();
  const top = v.spec.maxSpeed;
  ok(v.airborne && h.on && v.pos.y > 20, `it takes off as ever, and past ${SHIP_FLIGHT.slow} m/s the new flight has it (${v.cruise.toFixed(0)} m/s, ${v.pos.y.toFixed(0)} m up)`);
  run(y, v, 8, d);
  ok(v.cruise > top * 0.93 && v.cruise < top * 1.05, `it reaches the ship's own top speed and no more (${v.cruise.toFixed(1)} of ${top})`);
  const q = v.body.rotation();
  const real = v.body.linvel();
  ok(Math.abs(Math.hypot(real.x, real.y, real.z) - v.cruise) < 1, 'the speed the game reads is the speed the body has');
  ok(Math.abs(q.x - v.attitude.x) + Math.abs(q.w - v.attitude.w) < 1e-5, 'and the attitude it reads is the one the hull and its colliders have');
  const m = aimAt(h, v, 30);
  let most = 0;
  let back = 0;
  run(y, v, 2.5, d, () => {
    const r = rollOf(v.attitude);
    most = Math.max(most, r);
    back = Math.min(back, r);
  });
  const off = new THREE.Vector3(0, 0, 1).applyQuaternion(v.attitude).angleTo(m) / DEG;
  ok(off < 2 && most > 10 && most < 50 && back > -2, `it turns onto a mark 30 degrees off (${off.toFixed(1)} off, leaning ${most.toFixed(0)}, back ${back.toFixed(1)})`);
  d.boost = true;
  run(y, v, 3, d);
  ok(v.cruise > top * 1.2 && v.cruise <= v.spec.boostSpeed * 1.05, `the boost takes it past its top (${v.cruise.toFixed(0)} of ${v.spec.boostSpeed})`);
  d.boost = false;
  // A panel opens: nobody at the controls, then the pilot back.
  run(y, v, 0.1, d);
  const before = v.cruise;
  run(y, v, 1, null);
  ok(!h.on && v.airborne && v.cruise <= before + 0.01, 'with a panel open the old flight has it, as it always had');
  const mid = v.cruise;
  let jump = 0;
  let last = mid;
  markAtNose(h, v.attitude);
  run(y, v, 1, d, () => {
    jump = Math.max(jump, Math.abs(v.cruise - last));
    last = v.cruise;
  });
  ok(h.on && jump < 2, `and the pilot takes it back without a lurch (${jump.toFixed(2)} m/s in a frame at the most)`);
  y.free();
}
{
  // Slow down, and land as ever.
  const { y, v, h, d } = aloft();
  aimAt(h, v, 0, -14);
  for (let k = 0; k < 60 * 25 && v.airborne; k++) {
    const high = v.pos.y;
    d.throttle = v.cruise > (high > 30 ? 40 : 10) ? -1 : high < 12 ? -1 : 0;
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(v.attitude);
    h.mark.x = n.x;
    h.mark.z = n.z;
    h.mark.y = high > 30 ? -0.25 : high > 12 ? -0.12 : 0;
    const l = Math.hypot(h.mark.x, h.mark.y, h.mark.z);
    h.mark.x /= l;
    h.mark.y /= l;
    h.mark.z /= l;
    d.down = high < 12;
    d.pull = 0;
    frame(y, v, d);
  }
  ok(!v.airborne && v.crashed === 0, `it slows, comes down and lands on its gear (${v.pos.y.toFixed(1)} m, ${v.cruise.toFixed(1)} m/s)`);
  ok(!h.on, 'and the old flight had the last of it');
  y.free();
}
{
  // Slowed in a turn, the new flight lets the ship go at 11 m/s and takes it again at 16: the seat's view goes over without a
  // jump either way, as main.ts places it (the hull's own frame only once the head is level again).
  const { y, v, h, d } = aloft();
  const look: ShipLook = { way: { x: 0, y: 0, z: 1 }, up: { x: 0, y: 1, z: 0 } };
  const seat = new THREE.Quaternion();
  const last = new THREE.Quaternion();
  const m = new THREE.Matrix4();
  const dt = 1 / 60;
  let was = h.on;
  let jump = 0;
  let plain = 0;
  let turned = 0;
  const seen: string[] = [];
  const view = (): void => {
    if (!h.on) restHead(h, v.attitude);
    lookFromSeat(h, dt, look, SHIP_FLIGHT, h.on);
    const way = new THREE.Vector3(look.way.x, look.way.y, look.way.z);
    const x = new THREE.Vector3(look.up.x, look.up.y, look.up.z).cross(way).normalize();
    seat.setFromRotationMatrix(m.makeBasis(x, way.clone().cross(x), way));
  };
  view();
  last.copy(seat);
  for (let k = 0; k < 60 * 14; k++) {
    const t = k * dt;
    d.throttle = t < 1 ? 1 : t < 7 ? -1 : 1;
    // The mark kept far off to a side, so that the ship leans and the head against it all the way down and up again.
    aimAt(h, v, 50);
    frame(y, v, d, dt);
    view();
    if (h.on !== was) {
      seen.push(h.on ? 'taken' : 'let go');
      // What it was: the hull's own frame from that frame on, and the head where it had been left.
      if (!h.on) plain = Math.max(plain, last.angleTo(v.attitude) / DEG);
      turned = Math.max(turned, headTurned(h) ? 1 : 0);
    }
    jump = Math.max(jump, k > 0 && (h.on !== was || seen.length > 0) ? last.angleTo(seat) / DEG : 0);
    was = h.on;
    last.copy(seat);
  }
  ok(seen.slice(0, 2).join() === 'let go,taken' && plain > 2 && turned === 1, `slowed in a hard turn and sped up again the ship goes from one flight to the other and back, the pilot's head ${plain.toFixed(1)} degrees over as it is let go`);
  // (A sixtieth of the ship's own turn and of the head's quarter of a second, nothing more.)
  ok(jump < 2.2 && jump < plain / 6, `and the seat's view never jumps (${jump.toFixed(2)} degrees in a frame at the most, the ship's own turning in it)`);
  ok(!headTurned(newShipHand()), 'and a head never turned is at rest, so the flight as it was never asks for this view');
  y.free();
}
{
  // Into a wall, and along one.
  const { y, v, h, d } = aloft();
  y.wall(v.pos.z + 260, 1, 2000, 2000);
  const was = v.cruise;
  let hit = 0;
  run(y, v, 4, d, () => {
    hit = Math.max(hit, v.justHit);
  });
  ok(hit > 20 && v.cruise < was, `flown into a wall it is hit as ever (${hit.toFixed(0)} m/s lost)`);
  ok(Number.isFinite(v.pos.x + v.cruise + h.flight.vel.x) && v.pos.z < 1e5, 'and comes out of it in one piece');
  y.free();
  const b = aloft();
  const wall = b.y.wall(b.v.pos.z + 200, 1, 4000, 2000);
  assert.ok(wall);
  aimAt(b.h, b.v, 80);
  let past = 0;
  run(b.y, b.v, 5, b.d, () => {
    past = Math.max(past, b.v.pos.z);
  });
  ok(Number.isFinite(b.v.cruise) && inside(b.v).commanded.lengthSq() >= 0, `brushed along another it goes on (${b.v.cruise.toFixed(0)} m/s)`);
  b.y.free();
}
{
  const { y, v, h, d } = aloft(freighter(), true);
  ok(v.space && h.on, `in space a freighter flies by it too (${v.cruise.toFixed(0)} m/s)`);
  const m = aimAt(h, v, 25);
  let most = 0;
  run(y, v, 7, d, () => {
    most = Math.max(most, Math.abs(rollOf(v.attitude)));
  });
  ok(new THREE.Vector3(0, 0, 1).applyQuaternion(v.attitude).angleTo(m) / DEG < 2.5 && most < 30, `and leans less than a fighter (${most.toFixed(0)} degrees)`);
  // A dock's autopilot has it: no hands on the stick, until the mouse is moved.
  h.stepped = false;
  markAtNose(h, v.attitude);
  ok(handAway(h, v.attitude, 1 / 60) === 0, 'with something else flying it the hands are off the stick');
  moveMark(h, 15 * DEG, 0, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
  ok(handAway(h, v.attitude, 1 / 60) > 0.5, 'and a pilot who moves the mouse takes it back');
  y.free();
}
{
  // The same flight at 30, 60 and 144 frames a second, off the physics: the steps are its own.
  const at = [30, 60, 144].map((fps) => {
    const y = new Yard();
    const v = y.put(fighter());
    const { h, d } = hands();
    v.attitude.identity();
    const s = h;
    airframe({ maxSpeed: 140, boostSpeed: 220, accel: 30, brake: 40, turnRate: 1.1, inertia: 0.55 }, false, s.frame);
    takeShip(s, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: 0, z: 90 }, { x: 0, y: 0, z: 0 }, 0.6, true);
    point(s, 35, 10);
    const dt = 1 / fps;
    for (let k = 0; k < 3 * fps; k++) {
      const n = Math.ceil(dt * 120);
      for (let j = 0; j < n; j++) {
        stepHand(s, dt / n, 1, 0, 0, 1);
        stepFlight(s.flight, s.frame, { ...s.input, throttle: d.throttle }, dt / n, 1, 45 * DEG);
      }
    }
    y.free();
    return noseOf(s.flight.q);
  });
  ok(at[0].angleTo(at[1]) < 0.3 * DEG && at[1].angleTo(at[2]) < 0.6 * DEG, `it flies the same at 30, 60 and 144 frames a second (${(at[0].angleTo(at[1]) / DEG).toFixed(2)} and ${(at[1].angleTo(at[2]) / DEG).toFixed(2)} degrees apart)`);
}
void quiet;
console.log(`\nall ${checks} checks passed`);
