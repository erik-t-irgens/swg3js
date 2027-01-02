// A ship's flight as forces: lift, drag, thrust, weight and thrusters move the hull, and a flight computer turns the
// pilot's stick into the turning rates that get the most out of them. It takes the ship's own numbers (top speed,
// acceleration, turn rate, inertia) and works out the rest, so nothing has to be set per ship.
//
// The lift and drag are the F-16's, from NASA's wind-tunnel study of it (Nguyen and others, NASA TP-1538, 1979, public
// use permitted): the body-axis coefficients with no sideslip, the tail neutral and the leading-edge flaps on their
// schedule. The same wing is given sideways and downward as well, which no aircraft has: so a ship turns as hard without
// lying on its side, and leans only as far as it looks right to. Everyone aboard and everything it touches has that one
// true roll; nothing here is a picture laid over another attitude.
//
// Senses are flyShip's: +X the ship's left, +Y up, +Z the nose; stick x > 0 turns right, stick y > 0 noses down;
// spin.x > 0 noses down, spin.y > 0 swings left, spin.z > 0 rolls right.
//
// INVENTED, every dial of it. Pure: no three, no rapier, no DOM. `stepFlightOf` makes nothing: a number handed to a call the
// compiler did not build into its caller, or back from one, is a number made, so what its parts hand one another goes through the
// kept records below, and the plain forms beside them (`liftAt`, `stepFlight`) are for whoever isn't stepped every frame.

import { Kept3, KeptTurn } from '../core/keptRecords.ts';

export interface V3 { x: number; y: number; z: number }
export interface Q4 { x: number; y: number; z: number; w: number }

/** What a ship already has (`ShipStats.handling`), in planet units. */
export interface Handling { maxSpeed: number; boostSpeed: number; accel: number; brake: number; turnRate: number; inertia: number }

export interface FlightInput {
  /** W and S, -1..1. */
  throttle: number;
  /** The stick, -1..1, x > 0 turning right and y > 0 nosing down, in the view's own directions. */
  stickX: number;
  stickY: number;
  /** The stick hard back (1) or hard forward (-1), along the ship's own up whatever its roll; 0 for neither. */
  pull: number;
  /** A and D: roll right (1), left (-1). */
  roll: number;
  boost: boolean;
  /** Held, the flight computer lets the tail go. */
  drift: boolean;
  /** How far over the ship leans, of the most it may (-1..1, right over 0). */
  bank: number;
  /** Whether the pilot is steering: until they do, a roll by hand stays. */
  steer: boolean;
}

/** The feel, for every ship at once. Each is a share of what the ship's own numbers give. */
export const FLIGHT_TUNE = {
  /** Turning: 1 is today's full-stick rate, reached at the best turning speed. */
  turn: 1.15,
  /** The best turning speed, as a share of the top speed. */
  corner: 0.55,
  /** Drag that does not come from turning, and the push that goes with it: more is a quicker ship that slows sooner. */
  drag: 1.5,
  /** Drag that comes from turning. 1 is the F-16's. */
  turnDrag: 1,
  /** Pull of the ground. 0: none, as today. */
  gravity: 1,
  /** How hard the hull follows its nose, in space and when slow. Less slides more. */
  grip: 1,
  /** How far the nose may lead the way the ship goes (degrees) before the computer holds it back. */
  limitDeg: 25,
  /** How heavy the turning feels: a share of the ship's own inertia. */
  weight: 1,
  /** Roll rate over the full turn rate. */
  roll: 2.2,
  /** How much of what its wing gives upward the hull gives sideways, 0..1: at 1 it turns as hard flat as on its side. */
  side: 1,
  /** Comes back level after a turn, 0..1. */
  level: 1,
};
export type FlightTune = typeof FLIGHT_TUNE;

export const G = 9.81;
/** Every 5 degrees of angle of attack from -20 to 90: the push along the nose, and the lift across it. */
const CX = [-0.018, -0.019, -0.022, -0.02, -0.022, -0.004, 0.034, 0.098, 0.128, 0.13, 0.154, 0.161, 0.155, 0.138, 0.128, 0.12, 0.115, 0.109, 0.102, 0.092, 0.082, 0.084, 0.086];
const CN = [-1.256, -1.035, -0.725, -0.248, 0.096, 0.408, 0.759, 1.115, 1.418, 1.658, 2.008, 2.2, 2.328, 2.311, 2.326, 2.252, 2.208, 2.171, 2.134, 2.069, 2.004, 2.072, 2.14];
/** Every 5 degrees of sideslip from 0 to 30: the push sideways. */
const CY = [0, 0.097, 0.209, 0.313, 0.429, 0.525, 0.631];
const DEG = Math.PI / 180;

/** (Where a branch seldom runs it is written out by `Math`'s own two: `rideModel.ts`'s says why.) */
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/** A length, reckoned to the last bit as `Math.hypot` reckons it, which hands back a number made: of `x`, `y`, `z`, into `out`. */
class Length extends Kept3 {
  out = 0.5;
}
export const LEN = new Length();
export function long(): void {
  const x = Math.abs(LEN.x), y = Math.abs(LEN.y), z = Math.abs(LEN.z);
  const most = Math.max(x, y, z);
  if (most === 0) {
    LEN.out = 0;
    return;
  }
  const p = (x / most) * (x / most), q = (y / most) * (y / most), r = z / most;
  const sum = p + q;
  LEN.out = Math.sqrt(sum + (r * r - (sum - p - q))) * most;
}

/** The same of `x` and `y` alone. */
export function flat(): void {
  const x = Math.abs(LEN.x), y = Math.abs(LEN.y);
  const most = Math.max(x, y);
  LEN.out = most === 0 ? 0 : Math.sqrt((x / most) * (x / most) + (y / most) * (y / most)) * most;
}

/** An angle (rad), how much of what a wing gives upward the side gives, and the force there. */
const AT = { a: 0.5, share: 0.5, out: 0.5 };
/** A table read at `AT.a`, its steps counted from the table's start. */
function read(t: readonly number[]): void {
  const at = AT.a;
  const i = clamp(Math.floor(at), 0, t.length - 2);
  AT.out = t[i] + (t[i + 1] - t[i]) * clamp(at - i, 0, 1);
}
function lift(): void {
  const d = AT.a / DEG;
  if (d >= -20 && d <= 90) {
    AT.a = d / 5 + 4;
    read(CN);
    return;
  }
  AT.a = (d > 90 ? 180 - d : d < -90 ? 180 + d : -d) / 5 + 4;
  read(CN);
  if (d < -20) AT.out = -AT.out;
}
/** Lift across the nose at an angle of attack (rad), any angle. */
export function liftAt(a: number): number {
  AT.a = a;
  lift();
  return AT.out;
}
function pushed(): void {
  const e = AT.a / DEG;
  const d = Math.abs(e);
  AT.a = (d > 90 ? 180 - d : e < -20 ? d : e) / 5 + 4;
  read(CX);
  if (d > 90) AT.out = -AT.out;
}
/** Push along the nose at an angle of attack (rad), less than nought being drag. */
export function pushAt(a: number): number {
  AT.a = a;
  pushed();
  return AT.out;
}
function side(): void {
  const s = AT.a;
  const d = Math.abs(s / DEG);
  if (d <= 30) {
    AT.a = d / 5;
    read(CY);
  } else AT.out = 0.631 + 0.7 * (Math.sin(Math.min(d, 180 - d) * DEG) - 0.5);
  if (s < 0) AT.out = -AT.out;
}
/** Push sideways at a sideslip (rad): the tunnel's to 30 degrees, a flat side's past it. */
export function sideAt(s: number): number {
  AT.a = s;
  side();
  return AT.out;
}

/** What a ship's own numbers come to. */
export interface Airframe {
  top: number;
  boostTop: number;
  /** The engines' push at full throttle and on the boost (m/s2). */
  push: number;
  boostPush: number;
  brake: number;
  /** The best turning speed (m/s), the turn rate there (rad/s) and the pull that makes it (m/s2). */
  corner: number;
  turn: number;
  pull: number;
  /** Air over the hull: force in m/s2 is this x speed squared x a coefficient. */
  wing: number;
  /** The hull's own drag coefficient, over the F-16's. */
  hull: number;
  /** The thrusters' sideways push in air and in space (m/s2). */
  airThrust: number;
  spaceThrust: number;
  /** Seconds for the pitch and yaw, and for the roll, to answer. */
  lag: number;
  rollLag: number;
  roll: number;
  limit: number;
}

/** Into `out`, which is kept: a hull's numbers change under it (a wing opened, a part lost), so they are asked for every step. */
export function airframe(h: Handling, space: boolean, out: Airframe, t: FlightTune = FLIGHT_TUNE): Airframe {
  const over = space ? 2 : 1;
  const top = h.maxSpeed * over;
  const boostTop = h.boostSpeed * over;
  const push = h.accel * t.drag;
  const turn = h.turnRate * 1.5 * t.turn;
  const corner = top * t.corner;
  const pull = turn * corner;
  const limit = t.limitDeg * DEG;
  const airThrust = 0.2 * pull * t.grip;
  // (`liftAt` by its own record: called with a number it is built in here in all but one run in two hundred, and the push is one number for good.)
  AT.a = limit;
  lift();
  const wing = Math.max(0, pull - airThrust) / (corner * corner * AT.out);
  out.top = top;
  out.boostTop = boostTop;
  out.push = push;
  out.boostPush = push * (boostTop / top) ** 2;
  out.brake = h.brake;
  out.corner = corner;
  out.turn = turn;
  out.pull = pull;
  out.wing = wing;
  // Level at full throttle the drag is the push, so the top speed is the ship's own.
  out.hull = Math.max(0.01, push / (wing * top * top) + PUSH0);
  out.airThrust = airThrust;
  out.spaceThrust = pull * t.grip;
  out.lag = Math.max(0.05, h.inertia * 0.42 * t.weight);
  out.rollLag = Math.max(0.04, h.inertia * 0.26 * t.weight);
  out.roll = turn * t.roll;
  out.limit = limit;
  return out;
}

export interface FlightState {
  /** The nose's way, the ship's velocity and its turning rates about its own axes. */
  q: Q4;
  vel: V3;
  spin: V3;
  /** The view's up: level with the horizon unless the pilot rolls or loops. The stick is read in it. */
  up: V3;
  /** The throttle's lever, the engines' power and the boost's (0..1). */
  lever: number;
  power: number;
  burn: number;
  braking: number;
  /** The pilot rolled by hand, so nothing levels until the next turn. */
  hand: boolean;
  /** The climb a turn holds (the sine of its angle): what it was when the stick last went up or down. */
  climb: number;
  /** 1 while the tail is loose, easing back to 0. */
  loose: number;
  /** What the last step made of it, for the instruments, the camera and the sound. */
  speed: number;
  alpha: number;
  slip: number;
  acc: V3;
  /** Load in g, share of the best pull in use, and shaking 0..1. */
  load: number;
  strain: number;
  shake: number;
  drag: number;
}

const still = (): V3 => new Kept3();
export function newFlight(): FlightState {
  return {
    q: new KeptTurn(), vel: still(), spin: still(), up: new Kept3(0, 1, 0),
    lever: 0, power: 0, burn: 0, braking: 0, hand: false, climb: 0, loose: 0,
    speed: 0, alpha: 0, slip: 0, acc: still(), load: 0, strain: 0, shake: 0, drag: 0,
  };
}

/** The best path turn rate at a speed (rad/s): the curve with a peak at the best turning speed. */
export function turnRateAt(f: Airframe, v: number, air: number, grip = 1): number {
  RATE.v = v;
  RATE.air = air;
  RATE.grip = grip;
  turnRate(f);
  return RATE.out;
}
/** The same through a record: the speed, the air and the grip, and the rate. */
export const RATE = { v: 0.5, air: 0.5, grip: 0.5, out: 0.5 };
export function turnRate(f: Airframe): void {
  const v = RATE.v, air = RATE.air;
  const thrust = f.spaceThrust * (1 - air) + f.airThrust * air;
  AT.a = f.limit;
  lift();
  const most = Math.min(f.pull * Math.max(air, RATE.grip), f.wing * v * v * AT.out * air + thrust);
  // (The share of its best turning rate the nose has at a speed is a little over half when it hangs still.)
  const reach = 0.55 + 0.45 * Math.min(1, v / (0.8 * f.corner));
  RATE.out = Math.min(f.turn * reach, most / Math.max(1, v));
}

const nose: V3 = new Kept3(0, 0, 1);
const top: V3 = new Kept3(0, 1, 0);
const left: V3 = new Kept3(1, 0, 0);
const across: V3 = new Kept3();
const want: V3 = new Kept3();
function axes(q: Q4): void {
  const x = q.x, y = q.y, z = q.z, w = q.w;
  left.x = 1 - 2 * (y * y + z * z);
  left.y = 2 * (x * y + z * w);
  left.z = 2 * (x * z - y * w);
  top.x = 2 * (x * y - z * w);
  top.y = 1 - 2 * (x * x + z * z);
  top.z = 2 * (y * z + x * w);
  nose.x = 2 * (x * z + y * w);
  nose.y = 2 * (y * z - x * w);
  nose.z = 1 - 2 * (x * x + y * y);
}
/** `u` laid square to the nose and made a unit; the ship's own up where it has nothing left. */
function square(u: V3): void {
  const d = u.x * nose.x + u.y * nose.y + u.z * nose.z;
  u.x -= nose.x * d;
  u.y -= nose.y * d;
  u.z -= nose.z * d;
  LEN.x = u.x;
  LEN.y = u.y;
  LEN.z = u.z;
  long();
  const n = LEN.out;
  if (n < 1e-3) {
    u.x = top.x;
    u.y = top.y;
    u.z = top.z;
    return;
  }
  u.x /= n;
  u.y /= n;
  u.z /= n;
}
/** `across` is the view's left: up x nose. */
function acrossOf(u: V3): void {
  across.x = u.y * nose.z - u.z * nose.y;
  across.y = u.z * nose.x - u.x * nose.z;
  across.z = u.x * nose.y - u.y * nose.x;
}
/** `u` turned about the nose by `AT.a`, toward the view's left. */
function rollUp(u: V3): void {
  acrossOf(u);
  const c = Math.cos(AT.a), s = Math.sin(AT.a);
  u.x = u.x * c + across.x * s;
  u.y = u.y * c + across.y * s;
  u.z = u.z * c + across.z * s;
}
const LIFT0 = liftAt(0);
const PUSH0 = pushAt(0);
/** Lift at an angle of attack, the same downward as upward. */
function liftB(): void {
  const a = AT.a;
  AT.a = Math.abs(a);
  lift();
  if (a < 0) AT.out = 2 * LIFT0 - AT.out;
}
/** Sideways, `AT.share` of what the wing gives upward: a ship that needn't lie on its side to turn. */
function sideB(): void {
  const s = AT.a, share = AT.share;
  side();
  const flat = AT.out;
  AT.a = Math.abs(s);
  lift();
  AT.out = flat * (1 - share) + share * (s < 0 ? -1 : 1) * (AT.out - LIFT0);
}
/** What `angleFor` is asked: the pull (m/s2), the wind over the hull, the thrusters' push, the speed, the limit, the side's share (below nought: the wing's own way), and its answer. */
const FOR = { pull: 0.5, wind: 0.5, thrust: 0.5, v: 0.5, limit: 0.5, side: 0.5, out: 0.5 };
/** The angle at which the hull and the thrusters give that pull at that speed, inside the limit. */
function angleFor(): void {
  const pull = FOR.pull, wind = FOR.wind, thrust = FOR.thrust, v = FOR.v, across = FOR.side >= 0;
  let lo = -FOR.limit;
  let hi = FOR.limit;
  for (let i = 0; i < 9; i++) {
    const m = (lo + hi) * 0.5;
    AT.a = m;
    if (across) {
      AT.share = FOR.side;
      sideB();
    } else liftB();
    const got = wind * AT.out + Math.max(-thrust, Math.min(thrust, (v * Math.sin(m)) / GRIP_TIME));
    if (got < pull)
      lo = m;
    else
      hi = m;
  }
  FOR.out = (lo + hi) * 0.5;
}
/** Seconds in which the thrusters would take a small slide off. */
const GRIP_TIME = 0.25;
/**
 * One step of `dt` seconds. `air` is 1 near the ground and 0 in space; `leanMost` is how far over the ship goes by itself (rad); the caller
 * moves the hull by `s.vel`. The bank is a look and not the way it turns, eased on and off, so it never swings past level.
 * The ship is under power: a hull with its engines cut is a falling body, and not this function's.
 */
export function stepFlight(s: FlightState, f: Airframe, i: FlightInput, dt: number, air: number, leanMost: number, t: FlightTune = FLIGHT_TUNE): void {
  NOW.dt = dt;
  NOW.air = air;
  NOW.lean = leanMost;
  stepFlightOf(s, f, i, NOW, t);
}
/** A step's seconds, the air about it and how far over the ship goes by itself: what `stepFlight` is handed, in a record. */
export interface FlightNow { dt: number; air: number; lean: number }
const NOW: FlightNow = { dt: 0.5, air: 0.5, lean: 0.5 };
/** `stepFlight` through a record, for a ship stepped every frame. */
export function stepFlightOf(s: FlightState, f: Airframe, i: FlightInput, now: FlightNow, t: FlightTune = FLIGHT_TUNE): void {
  const dt = now.dt, air = now.air, leanMost = now.lean;
  const vel = s.vel;
  axes(s.q);
  const pull = i.pull;
  if (pull) {
    s.up.x = top.x;
    s.up.y = top.y;
    s.up.z = top.z;
    s.hand = true;
  }
  square(s.up);
  acrossOf(s.up);
  LEN.x = vel.x;
  LEN.y = vel.y;
  LEN.z = vel.z;
  long();
  const v = LEN.out;
  const vN = vel.x * nose.x + vel.y * nose.y + vel.z * nose.z;
  const vU = vel.x * top.x + vel.y * top.y + vel.z * top.z;
  const vL = vel.x * left.x + vel.y * left.y + vel.z * left.z;
  LEN.x = vN;
  LEN.y = vU;
  flat();
  let alpha = 0;
  let slip = 0;
  if (v > 0.5) {
    alpha = Math.atan2(-vU, vN);
    slip = Math.atan2(-vL, LEN.out);
  }
  const u0 = clamp((v - 6) / 16, 0, 1);
  const flying = u0 * u0 * (3 - 2 * u0);
  const u1 = clamp((v - 10) / 30, 0, 1);
  // Slow, the repulsors have the weight.
  const g = G * t.gravity * air * (u1 * u1 * (3 - 2 * u1));
  // The engines.
  s.lever = clamp(s.lever + (i.throttle > 0 ? 0.7 : i.throttle < 0 ? -0.9 : 0) * dt, 0, 1);
  const boosting = i.boost && i.throttle >= 0;
  if (boosting)
    s.lever = Math.max(s.lever, Math.min(1, s.lever + 1.5 * dt));
  s.power += (s.lever * s.lever - s.power) * Math.min(1, dt / 0.3);
  s.burn += ((boosting ? 1 : 0) - s.burn) * Math.min(1, dt / (boosting ? 0.18 : 0.45));
  s.braking += ((i.throttle < 0 ? 1 : 0) - s.braking) * Math.min(1, dt / 0.15);
  const push = f.push * s.power * (1 - s.burn) + f.boostPush * s.burn;
  // What the hull can pull now.
  const wind = f.wing * v * v * air;
  const letGo = i.drift ? 1 : 0;
  s.loose += (letGo - s.loose) * Math.min(1, dt / (i.drift ? 0.08 : 0.35));
  const thrustFull = f.spaceThrust * (1 - air) + f.airThrust * air;
  const thrust = thrustFull * (1 - 0.94 * s.loose);
  AT.a = f.limit;
  liftB();
  const most = Math.max(1, Math.min(f.pull * Math.max(air, t.grip), wind * AT.out + thrustFull));
  // The stick asks for a pull, in the view's own directions, and holding the course against the weight comes on top.
  let sx = i.stickX;
  let sy = pull ? -pull : clamp(i.stickY, -1, 1);
  if (pull)
    sx *= 0.5;
  LEN.x = sx;
  LEN.y = sy;
  flat();
  const n = LEN.out;
  if (n > 1) {
    sx /= n;
    sy /= n;
  }
  want.x = (-across.x * sx - s.up.x * sy) * most;
  want.y = (-across.y * sx - s.up.y * sy) * most + g;
  want.z = (-across.z * sx - s.up.z * sy) * most;
  // A turn keeps the climb it was begun in: a roll into it would otherwise drop the nose.
  const climb = v > 1 ? s.vel.y / v : 0;
  if (Math.abs(sx) < 0.05 || Math.abs(sy) > 0.03 || s.hand || s.loose > 0.1 || nose.y * nose.y > 0.75)
    s.climb = climb;
  else
    want.y += Math.max(-0.3 * most, Math.min(0.3 * most, 1.4 * v * (s.climb - climb))) * air * flying * t.level;
  // Roll: by hand, else the lift is turned to where the pull is wanted.
  const rolled = Math.atan2(top.x * across.x + top.y * across.y + top.z * across.z, top.x * s.up.x + top.y * s.up.y + top.z * s.up.z);
  let p = 0;
  if (Math.abs(i.roll) > 0.05) {
    s.hand = true;
    const u = Math.max(0, Math.min(1, (Math.abs(alpha) - 15 * DEG) / (35 * DEG - 15 * DEG)));
    p = i.roll * f.roll * (1 - 0.5 * (u * u * (3 - 2 * u)));
  }
  else {
    if (i.steer)
      s.hand = s.hand && !!pull;
    const lean = pull ? 0 : -clamp(i.bank, -1, 1) * leanMost * (1 - s.loose * 0.5) * (air * flying + 1 - air);
    const over = rolled - lean;
    const turned = over > Math.PI ? over - 2 * Math.PI : over < -Math.PI ? over + 2 * Math.PI : over;
    p = Math.max(-f.roll, Math.min(f.roll, turned * Math.min(4, 0.3 / f.rollLag)));
  }
  // Pitch and yaw: the angle that gives the pull, met while the nose goes round with the course.
  const pullU = want.x * top.x + want.y * top.y + want.z * top.z, pullL = want.x * left.x + want.y * left.y + want.z * left.z;
  LEN.x = alpha;
  LEN.y = slip;
  flat();
  const far = f.limit + 5 * DEG;
  const u2 = clamp((LEN.out - far) / (f.limit + 25 * DEG - far), 0, 1);
  const keep = 1 - u2 * u2 * (3 - 2 * u2);
  const sideLimit = air * (9 * DEG * (1 - t.side) + f.limit * t.side) + (1 - air) * f.limit;
  const gain = Math.min(5, 1.1 / f.lag);
  const round = keep / Math.max(8, v);
  const a = s.acc;
  FOR.pull = pullU;
  FOR.wind = wind;
  FOR.thrust = thrust;
  FOR.v = v;
  FOR.limit = f.limit;
  FOR.side = -1;
  angleFor();
  let up = (a.x * top.x + a.y * top.y + a.z * top.z) * round + gain * keep * (FOR.out - alpha);
  FOR.pull = pullL;
  FOR.limit = sideLimit;
  FOR.side = t.side;
  angleFor();
  let side = (a.x * left.x + a.y * left.y + a.z * left.z) * round + gain * keep * (FOR.out - slip);
  // Slow, or let go, the stick turns the nose itself.
  const free = Math.max(1 - flying, s.loose);
  const reach = 0.55 + 0.45 * Math.min(1, v / (0.8 * f.corner));
  const spun = f.turn * (reach + (1.6 - reach) * s.loose);
  const dU = (pullU - g * top.y) / most, dL = (pullL - g * left.y) / most;
  up += (dU * spun - up) * free;
  side += (dL * spun - side) * free;
  const cap = f.turn * (1.35 + 0.4 * s.loose);
  const capSide = cap * (1 - 0.45 * (1 - t.side) * air * (1 - free));
  const answer = Math.min(1, dt / f.lag);
  // A hull that rolls keeps turning the way it was going round, whichever of its axes that is now.
  const tip = s.spin.z * dt;
  const wasX = s.spin.x;
  s.spin.x += s.spin.y * tip;
  s.spin.y -= wasX * tip;
  s.spin.x += (clamp(-up, -cap, cap) - s.spin.x) * answer;
  s.spin.y += (clamp(side, -capSide, capSide) - s.spin.y) * answer;
  s.spin.z += (p - s.spin.z) * Math.min(1, dt / f.rollLag);
  // The forces, along the nose, the ship's up and its left (m/s2).
  AT.a = alpha;
  pushed();
  let aN = push + wind * AT.out * t.turnDrag;
  AT.a = alpha;
  liftB();
  let aU = wind * AT.out;
  AT.a = slip;
  AT.share = t.side;
  sideB();
  let aL = wind * AT.out;
  // A flat hull's turn drag is the lift leaning back; `turnDrag` under or over 1 gives some back or takes more.
  const back = aU * Math.sin(alpha);
  let along = -(back * (t.turnDrag - 1));
  // The thrusters take off whatever the hull slides, up to their push. Out in space they mostly turn the way it goes
  // rather than stop it, unless the nose is right round behind.
  const slideU = -vU / GRIP_TIME, slideL = -vL / GRIP_TIME, slideN = vN < 0 ? -vN / GRIP_TIME : 0;
  LEN.x = slideU;
  LEN.y = slideL;
  LEN.z = slideN;
  long();
  const slide = LEN.out;
  const held = slide > thrust ? thrust / slide : 1;
  aU += slideU * held;
  aL += slideL * held;
  aN += slideN * held;
  if (v > 1) {
    const slows = (slideU * vU + slideL * vL + slideN * vN) * held / v;
    const u = clamp((Math.acos(clamp(vN / v, -1, 1)) - 2.5) / (3.1 - 2.5), 0, 1);
    along -= slows * 0.8 * (1 - air) * (1 - u * u * (3 - 2 * u));
  }
  // The hull's drag; in space the engines' governor stands in for it, and lets go with the tail.
  const own = air * wind * f.hull + (1 - air) * f.push * (v / f.top) ** 2 * (1 - 0.9 * s.loose);
  along -= own;
  aN -= s.braking * f.brake * (air * 0.7 * Math.min(1, (v / f.top) ** 2) + 0.35) * clamp(vN / 4, -1, 1);
  const iv = v > 0.5 ? 1 / v : 0;
  a.x = nose.x * aN + top.x * aU + left.x * aL + s.vel.x * iv * along;
  a.y = nose.y * aN + top.y * aU + left.y * aL + s.vel.y * iv * along - g;
  a.z = nose.z * aN + top.z * aU + left.z * aL + s.vel.z * iv * along;
  s.vel.x += a.x * dt;
  s.vel.y += a.y * dt;
  s.vel.z += a.z * dt;
  // The view's up goes round with a roll by hand, and otherwise comes level while the pilot isn't looping.
  if (Math.abs(i.roll) > 0.05) {
    AT.a = -s.spin.z * dt;
    rollUp(s.up);
  }
  else if (!s.hand && air > 0.5 && t.level > 0) {
    const flat = 1 - nose.y * nose.y;
    const off = Math.atan2(across.y, s.up.y);
    const ease = t.level * flat * (1 - Math.min(1, 1.3 * Math.abs(sy)));
    AT.a = Math.max(-1.5, Math.min(1.5, off * 1.6 * ease)) * dt;
    rollUp(s.up);
  }
  // Turn the hull about its own axes.
  const q = s.q;
  const hx = s.spin.x * dt * 0.5, hy = s.spin.y * dt * 0.5, hz = s.spin.z * dt * 0.5;
  const x = q.x, y = q.y, z = q.z, w = q.w;
  q.x = x + w * hx + y * hz - z * hy;
  q.y = y + w * hy + z * hx - x * hz;
  q.z = z + w * hz + x * hy - y * hx;
  q.w = w - x * hx - y * hy - z * hz;
  // (Its length as `Math.hypot` reckons four.)
  const top4 = Math.max(Math.abs(q.x), Math.abs(q.y), Math.abs(q.z), Math.abs(q.w));
  const q1 = (q.x / top4) * (q.x / top4), q2 = (q.y / top4) * (q.y / top4), q3 = q.z / top4, q4 = q.w / top4;
  const s1 = q1 + q2, r3 = q3 * q3 - (s1 - q1 - q2), s3 = s1 + r3;
  const m = 1 / (Math.sqrt(s3 + (q4 * q4 - (s3 - s1 - r3))) * top4);
  q.x *= m;
  q.y *= m;
  q.z *= m;
  q.w *= m;
  s.speed = v;
  s.alpha = alpha;
  s.slip = slip;
  LEN.x = aU;
  LEN.y = aL;
  flat();
  s.load = LEN.out / G;
  s.strain = Math.min(1.5, LEN.out / f.pull);
  const u3 = clamp((Math.abs(alpha) / f.limit - 0.62) / (1.15 - 0.62), 0, 1);
  s.shake = air * flying * (u3 * u3 * (3 - 2 * u3)) * clamp(v / f.corner, 0, 1);
  s.drag = -(along + aN - push);
}
