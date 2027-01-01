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
// INVENTED, every dial of it. Pure: no three, no rapier, no DOM; the step allocates nothing.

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

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const ramp = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
function read(t: readonly number[], at: number): number {
  const i = clamp(Math.floor(at), 0, t.length - 2);
  return t[i] + (t[i + 1] - t[i]) * clamp(at - i, 0, 1);
}
/** Lift across the nose at an angle of attack (rad), any angle. */
export function liftAt(a: number): number {
  const d = a / DEG;
  if (d > 90) return read(CN, (180 - d) / 5 + 4);
  if (d < -20) return -read(CN, (d < -90 ? 180 + d : -d) / 5 + 4);
  return read(CN, d / 5 + 4);
}
/** Push along the nose at an angle of attack (rad), less than nought being drag. */
export function pushAt(a: number): number {
  const d = Math.abs(a / DEG);
  if (d > 90) return -read(CX, (180 - d) / 5 + 4);
  return a / DEG < -20 ? read(CX, d / 5 + 4) : read(CX, a / DEG / 5 + 4);
}
/** Push sideways at a sideslip (rad): the tunnel's to 30 degrees, a flat side's past it. */
export function sideAt(s: number): number {
  const d = Math.abs(s / DEG);
  const c = d <= 30 ? read(CY, d / 5) : 0.631 + 0.7 * (Math.sin(Math.min(d, 180 - d) * DEG) - 0.5);
  return s < 0 ? -c : c;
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
  const wing = Math.max(0, pull - airThrust) / (corner * corner * liftAt(limit));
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
  out.hull = Math.max(0.01, push / (wing * top * top) + pushAt(0));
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

export function newFlight(): FlightState {
  return {
    q: { x: 0, y: 0, z: 0, w: 1 }, vel: { x: 0, y: 0, z: 0 }, spin: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 },
    lever: 0, power: 0, burn: 0, braking: 0, hand: false, climb: 0, loose: 0,
    speed: 0, alpha: 0, slip: 0, acc: { x: 0, y: 0, z: 0 }, load: 0, strain: 0, shake: 0, drag: 0,
  };
}

/** The best path turn rate at a speed (rad/s): the curve with a peak at the best turning speed. */
export function turnRateAt(f: Airframe, v: number, air: number, grip = 1): number {
  const thrust = f.spaceThrust * (1 - air) + f.airThrust * air;
  const most = Math.min(f.pull * Math.max(air, grip), f.wing * v * v * liftAt(f.limit) * air + thrust);
  return Math.min(f.turn * reach(f, v), most / Math.max(1, v));
}
/** The share of its best turning rate the nose has at a speed: a little over half when it hangs still. */
const reach = (f: Airframe, v: number): number => 0.55 + 0.45 * Math.min(1, v / (0.8 * f.corner));

const nose: V3 = { x: 0, y: 0, z: 1 };
const top: V3 = { x: 0, y: 1, z: 0 };
const left: V3 = { x: 1, y: 0, z: 0 };
const across: V3 = { x: 0, y: 0, z: 0 };
const want: V3 = { x: 0, y: 0, z: 0 };
const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
function axes(q: Q4): void {
  const { x, y, z, w } = q;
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
  const d = dot(u, nose);
  u.x -= nose.x * d;
  u.y -= nose.y * d;
  u.z -= nose.z * d;
  const n = Math.hypot(u.x, u.y, u.z);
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
/** `u` turned about the nose, toward the view's left. */
function rollUp(u: V3, a: number): void {
  acrossOf(u);
  const c = Math.cos(a), s = Math.sin(a);
  u.x = u.x * c + across.x * s;
  u.y = u.y * c + across.y * s;
  u.z = u.z * c + across.z * s;
}
const wrap = (a: number): number => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a);
/** Lift at an angle of attack, the same downward as upward. */
const liftB = (a: number): number => (a < 0 ? 2 * liftAt(0) - liftAt(-a) : liftAt(a));
/** Sideways, a share of what the wing gives upward: a ship that needn't lie on its side to turn. */
const sideB = (s: number, share: number): number => sideAt(s) * (1 - share) + share * (s < 0 ? -1 : 1) * (liftAt(Math.abs(s)) - liftAt(0));
/** The angle at which the hull and the thrusters give `pull` (m/s2) at speed `v`, inside the limit. */
function angleFor(pull: number, wind: number, thrust: number, v: number, limit: number, side: number): number {
  let lo = -limit;
  let hi = limit;
  for (let i = 0; i < 9; i++) {
    const m = (lo + hi) * 0.5;
    const got = wind * (side >= 0 ? sideB(m, side) : liftB(m)) + clamp((v * Math.sin(m)) / GRIP_TIME, -thrust, thrust);
    if (got < pull)
      lo = m;
    else
      hi = m;
  }
  return (lo + hi) * 0.5;
}
/** Seconds in which the thrusters would take a small slide off. */
const GRIP_TIME = 0.25;
/**
 * One step of `dt` seconds. `air` is 1 near the ground and 0 in space; `leanMost` is how far over the ship goes by itself (rad); the caller
 * moves the hull by `s.vel`. The bank is a look and not the way it turns, eased on and off, so it never swings past level.
 * The ship is under power: a hull with its engines cut is a falling body, and not this function's.
 */
export function stepFlight(s: FlightState, f: Airframe, i: FlightInput, dt: number, air: number, leanMost: number, t: FlightTune = FLIGHT_TUNE): void {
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
  const v = Math.hypot(s.vel.x, s.vel.y, s.vel.z);
  const vN = dot(s.vel, nose), vU = dot(s.vel, top), vL = dot(s.vel, left);
  const alpha = v > 0.5 ? Math.atan2(-vU, vN) : 0;
  const slip = v > 0.5 ? Math.atan2(-vL, Math.hypot(vN, vU)) : 0;
  const flying = ramp(6, 22, v);
  // Slow, the repulsors have the weight.
  const g = G * t.gravity * air * ramp(10, 40, v);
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
  const most = Math.max(1, Math.min(f.pull * Math.max(air, t.grip), wind * liftB(f.limit) + thrustFull));
  // The stick asks for a pull, in the view's own directions, and holding the course against the weight comes on top.
  let sx = i.stickX;
  let sy = pull ? -pull : clamp(i.stickY, -1, 1);
  if (pull)
    sx *= 0.5;
  const n = Math.hypot(sx, sy);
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
    want.y += clamp(1.4 * v * (s.climb - climb), -0.3 * most, 0.3 * most) * air * flying * t.level;
  // Roll: by hand, else the lift is turned to where the pull is wanted.
  const rolled = Math.atan2(dot(top, across), dot(top, s.up));
  let p: number;
  if (Math.abs(i.roll) > 0.05) {
    s.hand = true;
    p = i.roll * f.roll * (1 - 0.5 * ramp(15 * DEG, 35 * DEG, Math.abs(alpha)));
  }
  else {
    if (i.steer)
      s.hand = s.hand && !!pull;
    const lean = pull ? 0 : -clamp(i.bank, -1, 1) * leanMost * (1 - s.loose * 0.5) * (air * flying + 1 - air);
    p = clamp(wrap(rolled - lean) * Math.min(4, 0.3 / f.rollLag), -f.roll, f.roll);
  }
  // Pitch and yaw: the angle that gives the pull, met while the nose goes round with the course.
  const pullU = dot(want, top), pullL = dot(want, left);
  const keep = 1 - ramp(f.limit + 5 * DEG, f.limit + 25 * DEG, Math.hypot(alpha, slip));
  const sideLimit = air * (9 * DEG * (1 - t.side) + f.limit * t.side) + (1 - air) * f.limit;
  const gain = Math.min(5, 1.1 / f.lag);
  const round = keep / Math.max(8, v);
  let up = dot(s.acc, top) * round + gain * keep * (angleFor(pullU, wind, thrust, v, f.limit, -1) - alpha);
  let side = dot(s.acc, left) * round + gain * keep * (angleFor(pullL, wind, thrust, v, sideLimit, t.side) - slip);
  // Slow, or let go, the stick turns the nose itself.
  const free = Math.max(1 - flying, s.loose);
  const spun = f.turn * (reach(f, v) + (1.6 - reach(f, v)) * s.loose);
  const dU = (dot(want, top) - g * top.y) / most, dL = (dot(want, left) - g * left.y) / most;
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
  let aN = push + wind * pushAt(alpha) * t.turnDrag;
  let aU = wind * liftB(alpha);
  let aL = wind * sideB(slip, t.side);
  // A flat hull's turn drag is the lift leaning back; `turnDrag` under or over 1 gives some back or takes more.
  const back = aU * Math.sin(alpha);
  let along = -(back * (t.turnDrag - 1));
  // The thrusters take off whatever the hull slides, up to their push. Out in space they mostly turn the way it goes
  // rather than stop it, unless the nose is right round behind.
  const slideU = -vU / GRIP_TIME, slideL = -vL / GRIP_TIME, slideN = vN < 0 ? -vN / GRIP_TIME : 0;
  const slide = Math.hypot(slideU, slideL, slideN);
  const held = slide > thrust ? thrust / slide : 1;
  aU += slideU * held;
  aL += slideL * held;
  aN += slideN * held;
  if (v > 1) {
    const slows = (slideU * vU + slideL * vL + slideN * vN) * held / v;
    along -= slows * 0.8 * (1 - air) * (1 - ramp(2.5, 3.1, Math.acos(clamp(vN / v, -1, 1))));
  }
  // The hull's drag; in space the engines' governor stands in for it, and lets go with the tail.
  const own = air * wind * f.hull + (1 - air) * f.push * (v / f.top) ** 2 * (1 - 0.9 * s.loose);
  along -= own;
  aN -= s.braking * f.brake * (air * 0.7 * Math.min(1, (v / f.top) ** 2) + 0.35) * clamp(vN / 4, -1, 1);
  const iv = v > 0.5 ? 1 / v : 0;
  const a = s.acc;
  a.x = nose.x * aN + top.x * aU + left.x * aL + s.vel.x * iv * along;
  a.y = nose.y * aN + top.y * aU + left.y * aL + s.vel.y * iv * along - g;
  a.z = nose.z * aN + top.z * aU + left.z * aL + s.vel.z * iv * along;
  s.vel.x += a.x * dt;
  s.vel.y += a.y * dt;
  s.vel.z += a.z * dt;
  // The view's up goes round with a roll by hand, and otherwise comes level while the pilot isn't looping.
  if (Math.abs(i.roll) > 0.05)
    rollUp(s.up, -s.spin.z * dt);
  else if (!s.hand && air > 0.5 && t.level > 0) {
    const flat = 1 - nose.y * nose.y;
    const off = Math.atan2(across.y, s.up.y);
    const ease = t.level * flat * (1 - Math.min(1, 1.3 * Math.abs(sy)));
    rollUp(s.up, clamp(off * 1.6 * ease, -1.5, 1.5) * dt);
  }
  // Turn the hull about its own axes.
  const q = s.q;
  const hx = s.spin.x * dt * 0.5, hy = s.spin.y * dt * 0.5, hz = s.spin.z * dt * 0.5;
  const { x, y, z, w } = q;
  q.x = x + w * hx + y * hz - z * hy;
  q.y = y + w * hy + z * hx - x * hz;
  q.z = z + w * hz + x * hy - y * hx;
  q.w = w - x * hx - y * hy - z * hz;
  const m = 1 / Math.hypot(q.x, q.y, q.z, q.w);
  q.x *= m;
  q.y *= m;
  q.z *= m;
  q.w *= m;
  s.speed = v;
  s.alpha = alpha;
  s.slip = slip;
  s.load = Math.hypot(aU, aL) / G;
  s.strain = Math.min(1.5, Math.hypot(aU, aL) / f.pull);
  s.shake = air * flying * ramp(0.62, 1.15, Math.abs(alpha) / f.limit) * clamp(v / f.corner, 0, 1);
  s.drag = -(along + aN - push);
}
