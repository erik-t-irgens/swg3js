// Flying a ship by pointing: the mouse moves a mark that stays where it was put in the world, and the ship brings its nose
// onto it and stops there by itself. Nothing has to be undone: the mouse goes as far as the target is, and no further.
//
// The cursor of space/mouseFlight.ts lives in the ship's own view, where how far out it is means how fast to turn. To stop
// on something its pilot brings it back before the ship gets there, by as much as the ship will swing on (14 to 50 degrees,
// measured on a fighter), which no eye can judge: that is the swinging from side to side across a target.
//
// Here besides: Space and X as the stick hard back and hard forward along the ship's own up, the lean that goes with a turn,
// the view from behind and from the seat, and the lead on a ship that is turning.
//
// INVENTED, every dial of it. Pure: no three, no DOM, nothing allocated. Directions are unit vectors in the world; stick
// x > 0 turns right, y > 0 noses down, as `flyShip` has them.
import { newFlight, turnRateAt, type Airframe, type FlightInput, type FlightState, type Q4, type V3 } from './shipFlight.ts';

/** The switch and the dials, live through `__debug.shipFlight({...})`. */
export const SHIP_FLIGHT = {
  /** 'mark': this file and shipFlight.ts fly the ship you fly. 'cursor': the flight as it was, to the last bit. */
  handling: 'cursor' as 'mark' | 'cursor',
  /** Mouse speed, times the camera's own sensitivity. */
  mouse: 1,
  /** How keenly the nose is put on the mark: more is quicker, and past about 1.3 it rocks. */
  keen: 1,
  /** How much of the mark's own movement the ship goes with at once. */
  follow: 0.75,
  /** How far off the nose the mark may be (degrees). */
  reachDeg: 55,
  /** Near a target's lead the mark goes along with it: how much of its movement, and within how many degrees. */
  hold: 0.8,
  holdDeg: 12,
  /** How much of a target's turn the lead marker follows: 0 has it fly on straight, as it did. */
  leadTurn: 1,
  /** The most a fighter leans into a turn (degrees). It turns as fast at any of them. */
  bankDeg: 45,
  /** In the seat: the most the head tilts toward the horizon (degrees), and how far the eyes go toward the mark (0..1). */
  tiltDeg: 15,
  look: 0.25,
  /** Behind the ship: how far the view goes toward the mark (0..1). */
  lead: 0.5,
  /** The shake at the edge of what the hull can pull and on the boost: 0 for none. */
  shake: 1,
  /** In the seat: the head pushed about by the turn, in metres at the hardest (0 for none). */
  sway: 0.035,
  /** How much closer the right button looks: 0.9 is near twice. */
  closer: 0.9,
  /** Under this (m/s) the ship hovers, lands and takes off as it always did. */
  slow: 16,
};
export type ShipFlightTune = typeof SHIP_FLIGHT;

const RAD = Math.PI / 180;
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const set = (o: V3, x: number, y: number, z: number): V3 => {
  o.x = x;
  o.y = y;
  o.z = z;
  return o;
};
const copy = (o: V3, a: V3): V3 => set(o, a.x, a.y, a.z);
function unit(o: V3): V3 {
  const n = Math.hypot(o.x, o.y, o.z) || 1;
  return set(o, o.x / n, o.y / n, o.z / n);
}
/** One of a turn's own axes (0 left, 1 up, 2 the nose), in the world. */
function axisOf(q: Q4, k: 0 | 1 | 2, out: V3): V3 {
  const { x, y, z, w } = q;
  if (k === 0) return set(out, 1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w));
  if (k === 1) return set(out, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w));
  return set(out, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y));
}
/** `v` turned about the unit `k` by `a` (rad), in place. */
function turn(v: V3, k: V3, a: number): V3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const d = dot(k, v) * (1 - c);
  return unit(set(v, v.x * c + (k.y * v.z - k.z * v.y) * s + k.x * d, v.y * c + (k.z * v.x - k.x * v.z) * s + k.y * d, v.z * c + (k.x * v.y - k.y * v.x) * s + k.z * d));
}

/** What a pilot's hands are doing, and the flight under them. Kept by the ship they fly, one for as long as they fly it. */
export interface ShipHand {
  flight: FlightState;
  frame: Airframe;
  /** Where the pilot is pointing, and where that was a step ago. */
  mark: V3;
  was: V3;
  goX: number;
  goY: number;
  /** How far the mouse has lately moved the mark (rad), dying away: whether the pilot is steering. */
  push: number;
  input: FlightInput;
  /** The speed the last step left, so what takes speed off a ship from outside (a wall, a hit) is known. */
  told: number;
  /** Whether the hands were on the stick in the last step: not while a dock's autopilot or a jump has the ship. */
  stepped: boolean;
  /** Whether this flight has the ship now; slow, hovering and landed it is the old one's. */
  on: boolean;
  /** The view: the seat's tilt and look, the head's push, the shake's clock, and the chase's frame. */
  neck: number;
  peekX: number;
  peekY: number;
  sway: V3;
  shakeT: number;
  /** The lead last frame, and whose, for the mark going along with it. */
  leadWas: V3;
  leadOf: unknown;
}

const noFrame = (): Airframe => ({ top: 1, boostTop: 1, push: 0, boostPush: 0, brake: 0, corner: 1, turn: 1, pull: 1, wing: 0, hull: 0, airThrust: 0, spaceThrust: 0, lag: 0.3, rollLag: 0.2, roll: 1, limit: 0.4 });
export const newShipHand = (): ShipHand => ({
  flight: newFlight(), frame: noFrame(), mark: { x: 0, y: 0, z: 1 }, was: { x: 0, y: 0, z: 1 }, goX: 0, goY: 0, push: 0,
  input: { throttle: 0, stickX: 0, stickY: 0, pull: 0, roll: 0, boost: false, drift: false, bank: 0, steer: false },
  told: 0, stepped: false, on: false, neck: 0, peekX: 0, peekY: 0, sway: { x: 0, y: 0, z: 0 }, shakeT: 0, leadWas: { x: 0, y: 0, z: 1 }, leadOf: null,
});

const nose: V3 = { x: 0, y: 0, z: 1 };
const left: V3 = { x: 1, y: 0, z: 0 };
const up: V3 = { x: 0, y: 1, z: 0 };
const spun: V3 = { x: 0, y: 0, z: 0 };
const a1: V3 = { x: 0, y: 0, z: 0 };
const a2: V3 = { x: 0, y: 0, z: 0 };
const a3: V3 = { x: 0, y: 0, z: 0 };

/** The mark put on the nose, and everything about it still: a ship taken over, a pointer caught, a jump come out of. */
export function markAtNose(h: ShipHand, q: Q4): void {
  copy(h.was, axisOf(q, 2, h.mark));
  h.goX = h.goY = h.push = 0;
  h.leadOf = null;
}

/** The flight takes the ship up at the attitude `q`, the velocity and the turning it has. `lever` is the throttle that speed is worth; `push`: W is down. */
export function takeShip(h: ShipHand, q: Q4, vel: V3, spin: V3, lever: number, push: boolean): void {
  const s = h.flight;
  s.q.x = q.x;
  s.q.y = q.y;
  s.q.z = q.z;
  s.q.w = q.w;
  copy(s.vel, vel);
  copy(s.spin, spin);
  axisOf(q, 1, s.up);
  s.lever = clamp(Math.max(lever, push ? 0.4 : 0), 0, 1);
  s.power = s.lever * s.lever;
  s.burn = s.braking = s.loose = 0;
  s.hand = false;
  s.climb = 0;
  set(s.acc, 0, 0, 0);
  s.speed = Math.hypot(vel.x, vel.y, vel.z);
}

/** Something outside took speed off the ship: so much of what it had is left (0..1). */
export function slowHand(h: ShipHand, left: number): void {
  const v = h.flight.vel;
  set(v, v.x * left, v.y * left, v.z * left);
}

/** Something outside turned the ship by `q` (the light hand near the ground): the mark goes with it, and the way it flies. */
export function turnHand(h: ShipHand, q: Q4, flying: boolean): void {
  rotate(h.mark, q);
  rotate(h.was, q);
  if (flying) rotate(h.flight.vel, q);
}
function rotate(v: V3, q: Q4): void {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  set(v, v.x + q.w * tx + q.y * tz - q.z * ty, v.y + q.w * ty + q.z * tx - q.x * tz, v.z + q.w * tz + q.x * ty - q.y * tx);
}

/**
 * How hard the hands are on a ship that something else is flying (a dock's autopilot), 0..1: by how far the mouse has just been
 * moved, so a pilot takes it back as they would a stick. The mark waits on the nose meanwhile.
 */
export function handAway(h: ShipHand, q: Q4, dt: number): number {
  const push = h.push * Math.exp(-dt / 0.4);
  markAtNose(h, q);
  h.push = push;
  return Math.min(1, push / (12 * RAD));
}

/** What was asked of the engine in the end: the attitude and the velocity the next step goes on from. */
export function tellHand(h: ShipHand, q: Q4, vel: V3, cruise: number): void {
  const s = h.flight;
  s.q.x = q.x;
  s.q.y = q.y;
  s.q.z = q.z;
  s.q.w = q.w;
  copy(s.vel, vel);
  h.told = cruise;
}

/** The mouse, in radians across the view: `viewLeft` and `viewUp` are the view's own axes in the world. */
export function moveMark(h: ShipHand, right: number, down: number, viewLeft: V3, viewUp: V3): void {
  turn(h.mark, viewUp, -right);
  turn(h.mark, viewLeft, down);
  h.push += Math.hypot(right, down);
}

/** Near a target's lead, `dir` from the ship, the mark goes along with it. `of`: whose lead it is; null for none. */
export function holdOn(h: ShipHand, of: unknown, dir: V3, t: ShipFlightTune = SHIP_FLIGHT): void {
  if (of === null) {
    h.leadOf = null;
    return;
  }
  if (h.leadOf === of && t.hold > 0) {
    const off = Math.acos(clamp(dot(dir, h.mark), -1, 1)) / RAD;
    const k = t.hold * clamp((t.holdDeg - off) / Math.max(0.1, t.holdDeg * 0.5), 0, 1);
    if (k > 0) unit(set(h.mark, h.mark.x + (dir.x - h.leadWas.x) * k, h.mark.y + (dir.y - h.leadWas.y) * k, h.mark.z + (dir.z - h.leadWas.z) * k));
  }
  copy(h.leadWas, dir);
  h.leadOf = of;
}

/** The mark kept within the pilot's reach of the nose. */
function keepNear(h: ShipHand, most: number): number {
  const m = h.mark;
  const c = clamp(dot(m, nose), -1, 1);
  const off = Math.acos(c);
  if (off <= most) return off;
  unit(set(a1, m.x - nose.x * c, m.y - nose.y * c, m.z - nose.z * c));
  const s = Math.sin(most);
  const k = Math.cos(most);
  set(m, a1.x * s + nose.x * k, a1.y * s + nose.y * k, a1.z * s + nose.z * k);
  return most;
}

/**
 * The stick that brings the nose onto the mark, into `h.input`. `rate` is how fast full stick turns the ship (rad/s), `lag`
 * how late it answers (s), `damp` how firmly it is held back as the nose arrives; `nose`, `left` and `up` are this step's.
 */
function stickTo(h: ShipHand, goRight: number, goDown: number, rate: number, lag: number, damp: number, dt: number, t: ShipFlightTune): void {
  const m = h.mark;
  const r = -dot(m, left);
  const d = -dot(m, up);
  const side = Math.hypot(r, d);
  const off = Math.atan2(side, dot(m, nose));
  const ux = side > 1e-6 ? r / side : 1;
  const uy = side > 1e-6 ? d / side : 0;
  // How fast the mark itself is going round, eased.
  const k = Math.min(1, dt / 0.07);
  set(a1, (m.x - h.was.x) / dt, (m.y - h.was.y) / dt, (m.z - h.was.z) / dt);
  h.goX += (-dot(a1, left) - h.goX) * k;
  h.goY += (-dot(a1, up) - h.goY) * k;
  copy(h.was, m);
  // As fast as it can go and still stop on the mark; close in, a share of what is left.
  const far = Math.sqrt(2 * 0.62 * (rate / lag) * off);
  const near = (off * t.keen * 1.15 * 0.62) / lag;
  const go = Math.min(far, near, rate * 1.5);
  const wx = ux * go + h.goX * t.follow;
  const wy = uy * go + h.goY * t.follow;
  // The ship answers late, so what it is short of is asked for and more.
  const g = damp * t.keen;
  let x = (wx + (wx - goRight) * g) / rate;
  let y = (wy + (wy - goDown) * g) / rate;
  const n = Math.hypot(x, y);
  if (n > 1) {
    x /= n;
    y /= n;
  }
  h.input.stickX = x;
  h.input.stickY = y;
}

/**
 * One step of the pilot's hands over the new flight: `h.input`'s stick, lean and steer from the mark, or, with Space or X
 * held (`pull` 1 or -1), the mark going round with the nose. The ship's attitude is `h.flight.q`. `roll` is A and D.
 */
export function stepHand(h: ShipHand, dt: number, air: number, pull: number, roll: number, grip: number, t: ShipFlightTune = SHIP_FLIGHT): void {
  const s = h.flight;
  const f = h.frame;
  const i = h.input;
  h.stepped = true;
  axisOf(s.q, 2, nose);
  i.pull = pull;
  i.roll = roll;
  if (pull) {
    // The stick hard over along the ship's own up. The mark is carried to where the nose would come to rest, and what of it
    // was off to a side dies away, so letting go leaves the ship pointing where it is.
    axisOf(s.q, 1, up);
    axisOf(s.q, 0, left);
    const m = h.mark;
    const side = clamp(Math.atan2(-dot(m, left), dot(m, nose)), -0.6, 0.6) * Math.exp(-dt / 0.5);
    const on = Math.tan(clamp(s.spin.x * (f.lag * 0.6 + 0.05), -0.6, 0.6));
    const ts = Math.tan(side);
    unit(set(m, nose.x - left.x * ts - up.x * on, nose.y - left.y * ts - up.y * on, nose.z - left.z * ts - up.z * on));
    copy(h.was, m);
    h.goX = h.goY = h.push = 0;
    i.stickX = clamp(side * 3, -1, 1);
    i.stickY = 0;
    i.bank = 0;
    i.steer = false;
    return;
  }
  // The stick is read in the view's own directions, which the ship leans in.
  const d = dot(s.up, nose);
  unit(set(up, s.up.x - nose.x * d, s.up.y - nose.y * d, s.up.z - nose.z * d));
  set(left, up.y * nose.z - up.z * nose.y, up.z * nose.x - up.x * nose.z, up.x * nose.y - up.y * nose.x);
  const off = keepNear(h, t.reachDeg * RAD);
  const rate = Math.max(0.15, turnRateAt(f, Math.max(20, Math.hypot(s.vel.x, s.vel.y, s.vel.z)), air, grip));
  axisOf(s.q, 0, a2);
  axisOf(s.q, 1, a3);
  set(spun, a2.x * s.spin.x + a3.x * s.spin.y, a2.y * s.spin.x + a3.y * s.spin.y, a2.z * s.spin.x + a3.z * s.spin.y);
  stickTo(h, -dot(spun, up), dot(spun, left), rate, f.lag + 0.14 + Math.max(0, f.lag - 0.25) * 1.6, air > 0.5 ? 2.4 : 1.6, dt, t);
  // It leans by how far there is still to turn, and a roll by hand stays until the mouse is used.
  const m = h.mark;
  const r = Math.atan2(-dot(m, left), dot(m, nose));
  if (roll) h.push = 0;
  h.push *= Math.exp(-dt / 1.5);
  i.steer = h.push > 3 * RAD && off > 2.5 * RAD;
  i.bank = clamp(Math.sign(r) * Math.tanh(Math.max(0, Math.abs(r) - 2.5 * RAD) / (14 * RAD)) + Math.tanh((0.9 * h.goX) / rate), -1, 1);
}

/** The same hand over the old flight, which has a slow ship: the nose to the mark by its own yaw and pitch. Full stick is `rate`. */
export function stepHandSlow(h: ShipHand, q: Q4, spin: V3, rate: number, inertia: number, dt: number, t: ShipFlightTune = SHIP_FLIGHT): void {
  h.stepped = true;
  axisOf(q, 2, nose);
  axisOf(q, 0, left);
  axisOf(q, 1, up);
  keepNear(h, t.reachDeg * RAD);
  h.push = 0;
  stickTo(h, -spin.y, spin.x, rate, Math.max(0.05, inertia), 1.05, dt, t);
}

/** How much of `bankDeg` a hull takes: one with people walking about in it keeps nearer level. `length` in metres. */
export const leanShare = (length: number, heavy: boolean): number => (length > 60 ? 0.22 : length > 18 ? 0.55 : heavy ? 0.78 : 1);

// ---------------------------------------------------------------------------------------------------- the view

/** A view: its place from the ship's in the world (m), and the way it looks and its up in the world. */
export interface ShipLook { way: V3; up: V3 }

/** Looks from `n` part of the way (0..1) toward the mark. */
function toward(h: ShipHand, n: V3, share: number, out: V3): V3 {
  const c = clamp(dot(n, h.mark), -1, 1);
  const off = Math.acos(c);
  copy(out, n);
  if (off < 1e-4 || off > 3.1) return out;
  unit(set(a1, n.y * h.mark.z - n.z * h.mark.y, n.z * h.mark.x - n.x * h.mark.z, n.x * h.mark.y - n.y * h.mark.x));
  return turn(out, a1, off * share);
}

/** Where the view from behind wants to look: partly the way the ship goes, partly at the mark, near level while the ship leans in it. */
export function lookBehind(h: ShipHand, out: ShipLook, t: ShipFlightTune = SHIP_FLIGHT): void {
  const s = h.flight;
  axisOf(s.q, 2, nose);
  const v = Math.hypot(s.vel.x, s.vel.y, s.vel.z);
  copy(out.way, nose);
  if (v > 15) unit(set(out.way, nose.x + (s.vel.x / v) * 0.35, nose.y + (s.vel.y / v) * 0.35, nose.z + (s.vel.z / v) * 0.35));
  copy(a2, out.way);
  toward(h, a2, t.lead, out.way);
  axisOf(s.q, 1, a3);
  unit(set(out.up, s.up.x + (a3.x - s.up.x) * 0.28, s.up.y + (a3.y - s.up.y) * 0.28, s.up.z + (a3.z - s.up.z) * 0.28));
}

/**
 * The seat's view: the hull's own frame, with the head on a neck. It tilts a little toward the horizon as a pilot's does,
 * looks a little into the turn, and is pushed to the outside of it (`h.sway`, metres in the hull's frame, x left). Where the
 * hands have let the ship go (`flying` false, `restHead`) all three ease back to nothing at the same rates, so the view never
 * jumps where one flight hands it to the other.
 */
export function lookFromSeat(h: ShipHand, dt: number, out: ShipLook, t: ShipFlightTune = SHIP_FLIGHT, flying = true): void {
  const s = h.flight;
  const look = flying ? t.look : 0;
  axisOf(s.q, 2, nose);
  axisOf(s.q, 1, up);
  axisOf(s.q, 0, left);
  // How far the hull is rolled from the view's own up.
  const d = dot(s.up, nose);
  unit(set(a2, s.up.x - nose.x * d, s.up.y - nose.y * d, s.up.z - nose.z * d));
  const rolled = Math.atan2(-dot(a2, left), dot(a2, up));
  const most = t.tiltDeg * RAD;
  const want = flying && most > 0 && Math.abs(rolled) < 1.9 ? most * Math.tanh((rolled * 0.55) / most) : 0;
  h.neck += (want - h.neck) * (1 - Math.exp(-dt / 0.14));
  // The look is eased in the hull's own frame, so the ship's turning doesn't drag it.
  const m = h.mark;
  const e = 1 - Math.exp(-dt / 0.1);
  const mz = dot(m, nose);
  const mx = Math.atan2(dot(m, left), mz);
  const my = Math.atan2(dot(m, up), Math.hypot(dot(m, left), mz));
  h.peekX += (mx * look - h.peekX) * e;
  h.peekY += (my * look - h.peekY) * e;
  const tx = Math.tan(clamp(h.peekX, -1, 1));
  const ty = Math.tan(clamp(h.peekY, -1, 1));
  unit(set(out.way, nose.x + left.x * tx + up.x * ty, nose.y + left.y * tx + up.y * ty, nose.z + left.z * tx + up.z * ty));
  copy(out.up, up);
  turn(out.up, nose, h.neck);
  const pull = Math.max(1, h.frame.pull);
  const g = 1 - Math.exp(-dt / 0.16);
  if (!flying) {
    h.sway.x -= h.sway.x * g;
    h.sway.y -= h.sway.y * g;
    h.sway.z -= h.sway.z * g;
    return;
  }
  h.sway.x += (clamp((-dot(s.acc, left) / pull) * t.sway * 1.7, -2 * t.sway, 2 * t.sway) - h.sway.x) * g;
  h.sway.y += (clamp((-dot(s.acc, up) / pull) * t.sway * 0.9, -t.sway, t.sway * 0.7) - h.sway.y) * g;
  h.sway.z += (clamp(-s.burn * t.sway * 0.9, -t.sway, t.sway) - h.sway.z) * g;
}

/** The view's own frame where the hands do not fly the ship (slow, in a hit's moment): the hull's, at the attitude `q`. */
export function restHead(h: ShipHand, q: Q4): void {
  const s = h.flight;
  s.q.x = q.x;
  s.q.y = q.y;
  s.q.z = q.z;
  s.q.w = q.w;
  axisOf(q, 1, s.up);
}
/** Whether the seat's view still stands off the hull's own frame by anything an eye would see (a tenth of a degree, a millimetre). */
export const headTurned = (h: ShipHand): boolean => Math.abs(h.neck) + Math.abs(h.peekX) + Math.abs(h.peekY) > 0.0017 || Math.abs(h.sway.x) + Math.abs(h.sway.y) + Math.abs(h.sway.z) > 0.001;

/** The shake, as two small turns of the view (rad, about its own right and up): at the edge of the hull's pull, and on the boost. */
export function shakeOf(h: ShipHand, dt: number, out: { x: number; y: number }, t: ShipFlightTune = SHIP_FLIGHT): void {
  h.shakeT += dt;
  const a = t.shake * (0.007 * h.flight.shake + 0.003 * h.flight.burn);
  out.x = a * Math.sin(h.shakeT * 71);
  out.y = a * Math.sin(h.shakeT * 57 + 1);
}

// ---------------------------------------------------------------------------------------------------- the lead

/**
 * Where to aim at a ship that is turning: as if it kept its turn up until the bolt got there. The plain lead
 * (combat/intercept.ts) has it fly on straight, which a fighter in a hard turn is tens of metres away from by then. `rel` is
 * the target's place from the shooter, `vel` and `acc` the target's own, `own` the shooter's velocity, which a bolt carries.
 * The point from the shooter goes into `out`; answers the seconds a bolt takes, or null when it never gets there.
 */
export function leadTurning(rel: V3, vel: V3, acc: V3, own: V3, speed: number, share: number, out: V3): number | null {
  const v2 = dot(vel, vel);
  const v = Math.sqrt(v2);
  // What of its acceleration turns it, and how fast that takes it round.
  const k = v2 > 1 ? dot(acc, vel) / v2 : 0;
  const ax = acc.x - vel.x * k;
  const ay = acc.y - vel.y * k;
  const az = acc.z - vel.z * k;
  const a = Math.hypot(ax, ay, az) * share;
  const w = v > 1 ? a / v : 0;
  const n = a > 1e-3 ? (v * share) / a : 0;
  let t = Math.hypot(rel.x, rel.y, rel.z) / speed;
  for (let i = 0; i < 9; i++) {
    const r = Math.min(w * t, 2.2);
    const on = w > 1e-3 ? Math.sin(r) / w : t;
    const aside = w > 1e-3 ? (1 - Math.cos(r)) / w : 0;
    set(out, rel.x + vel.x * on + ax * n * aside - own.x * t, rel.y + vel.y * on + ay * n * aside - own.y * t, rel.z + vel.z * on + az * n * aside - own.z * t);
    const s = Math.hypot(out.x, out.y, out.z) / speed;
    if (s > 8) return null;
    t += (s - t) * 0.85;
  }
  return t;
}

/** What `__debug.shipFlight` sets: any of the dials, by name; numbers must be finite. Answers them all. */
export function shipFlightTune(opts: Partial<ShipFlightTune> = {}): ShipFlightTune {
  const to = SHIP_FLIGHT as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(opts)) {
    if (k === 'handling') {
      if (v === 'mark' || v === 'cursor') to[k] = v;
    } else if (typeof v === 'number' && Number.isFinite(v) && typeof to[k] === 'number') to[k] = v;
  }
  return { ...SHIP_FLIGHT };
}
