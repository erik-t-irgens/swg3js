// How a pod, a racing bike and a speeder steer and stop: the pilot steers the way the hull goes, and the hull's nose is
// the machine's to place. It stands where three parts of the race drive do (the turn, the travel's lag, the air brake)
// and where the hover springs' steering does; the speed curve, the boost, the heat, the height and the walls stay theirs.
//
// Three things a real car's stability control does, restated for a hull on a cushion:
// - the turn asked for is never more than the grip can make at that speed (turn rate = side pull / speed);
// - the nose is turned to the angle whose side pull makes that turn, and held there;
// - past that angle the grip falls away, so a slide is something the pilot asks for (Space) and not what a turn leaves.
//
// Senses are the race drive's: heading 0 is +Z and grows toward +X (the hull's left), a stick over 0 turns right.
//
// Pure: no three, no rapier, no DOM. `stepDriveOf` makes nothing: a number handed to a call the compiler did not build into its
// caller, or back from one, is a number made, so what it is given and what it hands on goes through the records.

export interface DriveInput {
  /** The keys, -1 left to 1 right. */
  keys: number;
  /** The mouse as a wheel: held off the middle it keeps turning, -1..1. Read when the keys are up. */
  wheel: number;
  /** Or a heading to go (rad), as the view gives in the open; null for none, or NaN where the record is kept (a field that holds only numbers is written in place). */
  toward: number | null;
  /** The brake held, and the slide. */
  brake: boolean;
  slide: boolean;
  /** Off the ground: the cushion has nothing to push against. */
  air: boolean;
}

/** The feel, over every vehicle at once. Each is a share of what the vehicle's own numbers give. */
export const DRIVE_TUNE = {
  /** The fastest turn, over today's. */
  turn: 1,
  /** The speed up to which it can be made, as a share of the top. Faster turns wider. */
  corner: 0.55,
  /** The same for a speeder off the track, whose speeds are a tenth of a pod's. */
  cornerSlow: 0.85,
  /** How quickly a turn comes and goes: under 1 is snappier. */
  weight: 1,
  /** How hard it leans on a turn that is still coming, or still going: 0 leaves both to the weight. */
  catch: 0.6,
  /**
   * How much tighter it turns when it has slowed. At 0, as it was first driven, a pod's tightest circle is 40 m however slowly it goes (a bike's 24),
   * since the course takes the same time to come round to the nose at any speed; at 1 the circle closes with the speed.
   * Nothing past the corner speed is changed by it.
   */
  tighten: 1,
  /** How fast it turns standing still, as a share of its fastest turn. (It was 0.35, which took over five seconds to turn about.) */
  stand: 0.65,
  /** Backing up: 0 turns the nose to the side that's held, as it does standing still. 1 turns it the other way, as a car's does. */
  backAsCar: 0,
  /** How far off the way it goes the nose stands at full pull (degrees). */
  noseDeg: 11,
  /** Speed a hard turn costs. 1: the pull's own lean backward. */
  scrub: 0.8,
  /** The air brake, and how much harder it lets the hull turn. */
  brake: 1,
  brakeTurn: 1.2,
  /** In a slide: the grip left, how far round the nose may go (degrees), and the speed it costs. */
  slideGrip: 0.4,
  slideDeg: 48,
  slideScrub: 0.35,
  /** Seconds a key takes to reach full steer at speed, and to let go. */
  keyIn: 0.42,
  keyOut: 0.12,
};
export type DriveTune = typeof DRIVE_TUNE;

/** What a vehicle's own numbers come to. Worked out when they move, never in a step. */
export interface Chassis {
  /** Fastest turn (rad/s), the side pull (m/s2), and the speed where the two meet. */
  turn: number;
  pull: number;
  corner: number;
  top: number;
  /** Seconds the nose takes to answer. */
  lag: number;
  nose: number;
  brakeLow: number;
  brakeHigh: number;
  bank: number;
}

const DEG = Math.PI / 180;
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** From the race drive's handling (`RaceBase`, resolved for its upgrades): a pod or a racing bike. */
export function raceChassis(h: { V: number; tau: number; maxTurn: number; turnResponse: number; brake: number; bankMax: number }, stockV: number, t: DriveTune = DRIVE_TUNE): Chassis {
  const turn = h.maxTurn * DEG * t.turn;
  // Traction, which was the travel's lag, is grip: a stock pod's 0.3 s is the whole of it, a full pod's 0.12 a third more.
  const corner = stockV * t.corner * (0.3 / Math.max(0.05, h.tau)) ** 0.35;
  return {
    turn, corner, pull: turn * corner, top: h.V,
    lag: clamp((h.maxTurn / h.turnResponse) * 0.3, 0.05, 0.3) * t.weight,
    nose: t.noseDeg * DEG,
    brakeLow: (0.28 * stockV * t.brake) / h.brake ** 0.7, brakeHigh: (0.5 * stockV * t.brake) / h.brake ** 0.7,
    bank: h.bankMax * DEG,
  };
}
/** From a hover vehicle's spec (`VehicleSpec`): a speeder bike or a landspeeder off the track. */
export function hoverChassis(s: { maxSpeed: number; turnRate: number; grip: number; brake: number; bank: number }, t: DriveTune = DRIVE_TUNE): Chassis {
  const turn = s.turnRate * t.turn;
  const corner = s.maxSpeed * t.cornerSlow;
  return { turn, corner, pull: turn * corner, top: s.maxSpeed, lag: clamp(0.2 / s.grip, 0.05, 0.3) * t.weight, nose: t.noseDeg * DEG, brakeLow: s.brake * 0.6 * t.brake, brakeHigh: s.brake * 0.4 * t.brake, bank: s.bank };
}

/** What each does flat out when it's only getting about, before the boost (km/h). */
// (The owner's, 31 December: past each one's stock race speed, so `paceFor` gives 1 and getting about is the race drive
// as it stands. They were 150, 130 and 250.)
export const TRAVEL_KMH = { speederbike: 240, landspeeder: 208, podracer: 400 };
/** The share of a race handling's speeds that makes a top of `kmh`, on stock parts. (The throttle reaches 0.98 of `V`.) */
export function paceFor(stockV: number, kmh: number): number {
  return Math.min(1, kmh / 3.6 / (0.98 * stockV));
}
/**
 * A race handling at a pace: 1 racing, `paceFor` otherwise. One drive and one feel, with every speed scaled. It gathers
 * speed over a little less time, so it isn't sluggish. The chassis is still made from the unscaled stock top, so a vehicle
 * getting about turns as tightly as it ever does.
 */
export function atPace<H extends { V: number; BT: number; cap: number; t75: number }>(h: H, pace: number, out: H): H {
  if (out !== h) Object.assign(out, h);
  out.V = h.V * pace; out.BT = h.BT * pace; out.cap = h.cap * pace;
  out.t75 = h.t75 * (0.55 + 0.45 * pace);
  return out;
}

export interface DriveState {
  /** The nose's heading, its turning rate (rad/s), and the way the hull goes (a unit vector). */
  heading: number;
  w: number;
  ux: number;
  uz: number;
  /** The steer in hand after the keys' ease (-1..1), and what was asked of the turn (rad/s). */
  stick: number;
  asked: number;
  /** 1 while sliding, easing. */
  loose: number;
  /** The nose off the way it goes (rad, positive left), the side pull as a share of the most, and the bank (rad, right down positive). */
  slip: number;
  strain: number;
  bank: number;
  /** The course's turning rate (rad/s), for the instruments and the line ahead. */
  turning: number;
  /** The speed `stepDriveOf` is given (m/s, below 0 in reverse), and after it the speed it leaves. */
  speed: number;
}
export function newDrive(heading = 0): DriveState {
  // (Every number a fraction first, so that each field holds a number of its own and a step writes it in place.)
  return resetDrive({ heading: 0.5, w: 0.5, ux: 0.5, uz: 0.5, stick: 0.5, asked: 0.5, loose: 0.5, slip: 0.5, strain: 0.5, bank: 0.5, turning: 0.5, speed: 0.5 }, heading);
}
/** Begun afresh, pointing and going one way. */
export function resetDrive(s: DriveState, heading: number): DriveState {
  s.heading = heading;
  s.ux = Math.sin(heading);
  s.uz = Math.cos(heading);
  s.w = s.stick = s.asked = s.loose = s.slip = s.strain = s.bank = s.turning = s.speed = 0;
  return s;
}

/** The most the hull can turn its course at a speed (rad/s): its fastest up to the corner speed, and its side pull over the speed after. */
export function turnAt(c: Chassis, v: number, braking = false, t: DriveTune = DRIVE_TUNE): number {
  const k = braking ? t.brakeTurn : 1;
  const a = Math.abs(v) / (c.corner * k);
  // The two met with a rounded corner.
  return c.turn / (1 + a ** 6) ** (1 / 6);
}
/** What `hold` and `angleOf` are asked and answer. */
const AN = { in: 0.5, out: 0.5 };
/** No heading. (The module's own: `INF` in `raceMath.ts` says why.) */
const NONE = Number.NaN;
/** The side pull at an angle, as a share of the most: straight at first, whole at 1, falling to four fifths past it. */
function hold(): void {
  const x = AN.in;
  const a = Math.abs(x);
  const u = clamp((a - 1) / 2, 0, 1);
  const y = a < 1 ? a * (1.5 - 0.5 * a * a) : 1 - 0.2 * (u * u * (3 - 2 * u));
  AN.out = x < 0 ? -y : y;
}
/** The angle for a share of the pull (the inverse, under 1). */
function angleOf(): void {
  const y = AN.in;
  const r = 2 * Math.sin(Math.asin(Math.min(1, Math.abs(y))) / 3);
  AN.out = y < 0 ? -r : r;
}

/**
 * One step of `dt` seconds at `speed` (m/s, below 0 in reverse). Turns the nose and the course; hands back the speed
 * after what the turn and the brake took of it.
 */
export function stepDrive(s: DriveState, c: Chassis, i: DriveInput, speed: number, dt: number, t: DriveTune = DRIVE_TUNE): number {
  s.speed = speed;
  stepDriveOf(s, c, i, dt, t);
  return s.speed;
}
/** `stepDrive` through the records, for a hull stepped every frame: the speed read off the state and left there. */
export function stepDriveOf(s: DriveState, c: Chassis, i: DriveInput, dt: number, t: DriveTune = DRIVE_TUNE): void {
  const speed = s.speed;
  const v = Math.abs(speed);
  const toward = i.toward === null ? NONE : i.toward;
  const back = speed < -0.5 && t.backAsCar > 0.5 ? -1 : 1;
  // The steer: the keys build and let go, a wheel or a view is read as it stands.
  if (Math.abs(i.keys) > 0.01) {
    const on = i.keys * s.stick >= 0 ? t.keyIn * (0.5 + 0.5 * Math.min(1, v / c.corner)) : t.keyOut;
    // (`clamp` written out: a branch that seldom runs, `rideModel.ts`.)
    s.stick = Math.max(-1, Math.min(1, s.stick + Math.max(-dt / on, Math.min(dt / on, i.keys - s.stick))));
  } else if (Number.isNaN(toward)) s.stick += (clamp(i.wheel, -1, 1) - s.stick) * Math.min(1, dt / 0.04);
  // (`turnAt`, written in.)
  const near1 = v / (c.corner * (i.brake ? t.brakeTurn : 1));
  const most = (c.turn / (1 + near1 ** 6) ** (1 / 6)) * clamp(v / 3, t.stand, 1);
  const course = Math.atan2(s.ux, s.uz);
  const gain = Math.min(9, 0.9 / c.lag);
  let asked = -s.stick * most * back;
  if (Math.abs(i.keys) <= 0.01 && !Number.isNaN(toward)) {
    // Toward a heading: as fast as it can, easing in so that it stops on it.
    const lead = c.lag + 1 / gain;
    // What the nose already holds will carry the course on a little after the turn is let go.
    const off = wrap(toward - (s.loose > 0.5 ? s.heading : course + s.turning * lead * 0.5));
    asked = clamp((off * 1.6) / lead, -most, most);
    s.stick = -asked / most;
  }
  s.asked = asked;
  s.loose += ((i.slide && v > 4 ? 1 : 0) - s.loose) * Math.min(1, dt / (i.slide ? 0.1 : 0.22));

  const grip = c.pull * (i.brake ? t.brakeTurn : 1) * (1 + (t.slideGrip - 1) * s.loose) * (i.air ? 0.15 : 1);
  const slip = wrap(s.heading - course);
  AN.in = slip / c.nose;
  hold();
  const pull = grip * AN.out;
  // Crawling, the course closes on the nose and never swings past it.
  const settle = t.tighten > 0 ? 0.07 + (clamp((0.6 * c.nose * v) / c.pull, dt * 2, 0.07) - 0.07) * t.tighten : 0.07;
  const turning = v > 1 ? Math.sign(slip) * Math.min(Math.abs(pull) / v, Math.abs(slip) / settle) : 0;
  // The nose: round with the course, and to the angle the turn wants. Sliding, the steer turns the nose itself.
  // (Asked a little past the turn it wants while the turn is still coming or going, so that letting go is felt at once.)
  const off0 = Math.abs(slip);
  const u0 = clamp((off0 - c.nose * 1.2) / (c.nose * 2.5 - c.nose * 1.2), 0, 1);
  const near0 = 1 - u0 * u0 * (3 - 2 * u0);
  const push = clamp(asked + t.catch * (asked - turning) * near0, -most, most);
  AN.in = (push * v) / Math.max(1, c.pull * (i.brake ? t.brakeTurn : 1));
  angleOf();
  const wantSlip = AN.out * c.nose;
  const u1 = clamp((off0 - c.nose * 1.6) / (c.nose * 3.5 - c.nose * 1.6), 0, 1);
  const near = 1 - u1 * u1 * (3 - 2 * u1);
  let turn = turning * near + gain * near * (wantSlip - slip);
  const room = t.slideDeg * DEG;
  const u2 = clamp((off0 - room * 0.6) / (room - room * 0.6), 0, 1);
  const free = asked * 1.35 * (asked * slip > 0 ? 1 - u2 * u2 * (3 - 2 * u2) : 1) + turning * 0.6;
  turn += (free - turn) * s.loose;
  // Hardly moving, it turns where it stands and goes where it looks.
  const u3 = clamp((v - 2) / 5, 0, 1);
  const slow = 1 - u3 * u3 * (3 - 2 * u3);
  turn += (asked - turn) * slow;
  const cap = c.turn * 1.8;
  s.w += (clamp(turn, -cap, cap) - s.w) * Math.min(1, dt / c.lag);
  s.heading = wrap(s.heading + s.w * dt);

  const to = course + turning * dt;
  const near2 = slow * Math.min(1, dt / 0.06);
  const way = to + wrap(s.heading - to) * near2;
  s.ux = Math.sin(way); s.uz = Math.cos(way);

  // What it costs.
  let left = v;
  const lean = Math.abs(pull * Math.sin(slip)) * (t.scrub + (t.slideScrub - t.scrub) * s.loose);
  left -= lean * dt * (1 - slow);
  if (i.brake && speed > 0.5) left -= (c.brakeLow + c.brakeHigh * Math.min(1.5, v / c.top)) * dt * (i.air ? 0.4 : 1);
  left = Math.max(0, left);

  s.slip = slip; s.turning = turning; s.strain = Math.abs(pull) / c.pull;
  // It leans as the turn is asked for, a moment before the turn is there.
  const leanTo = clamp(-((0.6 * asked + 0.4 * turning) * Math.max(v, 0.35 * c.corner)) / c.pull, -1.1, 1.1) * c.bank;
  s.bank += (leanTo - s.bank) * Math.min(1, dt / (0.09 + c.lag * 0.5));
  s.speed = speed < 0 ? -left : left;
}

/** Where the hull will be, for a line on the ground: `out` filled with x, z pairs, `seconds` of travel at this steer. */
export function lineAhead(s: DriveState, c: Chassis, x: number, z: number, speed: number, seconds: number, out: Float32Array | number[], points: number, t: DriveTune = DRIVE_TUNE): void {
  const dt = seconds / points;
  let way = Math.atan2(s.ux, s.uz), w = s.turning;
  const want = clamp(s.asked, -turnAt(c, speed, false, t), turnAt(c, speed, false, t));
  for (let k = 0; k < points; k++) {
    w += (want - w) * Math.min(1, dt / (c.lag * 2));
    way += w * dt;
    x += Math.sin(way) * speed * dt; z += Math.cos(way) * speed * dt;
    out[k * 2] = x; out[k * 2 + 1] = z;
  }
}
