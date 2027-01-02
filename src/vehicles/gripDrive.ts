// The grip handling (`RACE_TUNE.handling` 'grip'): the other way a pod, or a bike in racing mode, is driven by the race
// drive. The pilot steers the way the hull goes, turning is held by grip at speed, and the height, the falls and the walls
// are the cushion's. `raceDrive.ts` runs it in place of its own turn, lag and height plan; the thrust's curve, the boost,
// the heat and the engines' parts stay the drive's own.
//
// The three parts of it are files of their own: `driveModel.ts` (the steering and the brake), `rideModel.ts` (the height,
// the tilt, the falls, the steep ground beside it) and `grindModel.ts` (rubbing along whatever stands there). Here is what
// joins them: what the hull keeps from step to step, the speed's own rules, what a meeting does, and what the rider's view
// feels of it.
//
// It runs on a clock of its own: every frame that the physics is to take `n` whole sixtieths, `n * GRIP_STEPS` steps of
// `GRIP_DT`, and none on a frame that the physics takes none, so it drives alike at every frame rate.
//
// A step makes nothing: a number handed to a call the compiler did not build into its caller, or back from one, is a number made,
// so what one part of a step hands another goes through the state's own fields (the speed in hand is its `drive.speed`).
//
// Pure: no three, no rapier, no DOM, so node runs it (`tools/swg/tests/gripDrive.test.ts`).
import { DRIVE_TUNE, TRAVEL_KMH, newDrive, raceChassis, resetDrive, type Chassis, type DriveInput as SteerInput, type DriveState } from './driveModel.ts';
import { GRINDS, GRIND_TUNE, grindCost, headOn, newGrind, newGrindAsk, stepGrindOf, type GrindHull, type GrindState } from './grindModel.ts';
import { CUSHIONS, NEAR, NEAR_MOST, RIDE_TUNE, RideInput, boxPoints, landingCost, newRide, type Cushion, type RideState } from './rideModel.ts';
import { FLIGHT_TUNE, PARTS_TUNE, POD_RISE } from './podPieces.ts';
import { CAB, LEFT, RIGHT, STOCK_SHAPE, type PodShape } from './podShape.ts';
import type { RaceBase } from './raceMath.ts';
import { RACE_GEN } from './raceTune.ts';
import { CLOSE_VIEW } from './raceView.ts';

/** Two steps to each of the physics' own. */
export const GRIP_STEPS = 2;
export const GRIP_DT = 1 / 120;

export const GRIP_TUNE = {
  /** What a landing costs is divided by this (the owner asked for falls three to four times kinder). */
  falls: 3.5,
  /** How far off a rock or a house the hull is already pressed (m): the race box itself stands the last of it. */
  skin: 0.3,
  /** Of what a wall or a landing costs: the hull's share (of a hundred), and what the struck engine's part takes. */
  hull: 33,
  part: 1.2,
  /** Of the speed two hulls meet at, the share the one behind loses. */
  bump: 0.6,
};
export type GripTune = typeof GRIP_TUNE;

/**
 * Getting about in traversal mode (`RACE_TUNE.travel` 'grip'): one sat astride, and one sat in (a landspeeder, a skiff). `kmh` is
 * the plain top it may reach, or its stock race top where that is lower; `fast`, `turns` and `banks` are shares of a stock racing
 * bike's handling; `ride` is the height it rides at (m); under `hop` m/s Space hops, and slides over it.
 */
export const TRAVELS = {
  bike: { kmh: TRAVEL_KMH.speederbike, fast: 1, turns: 1, banks: 0.9, ride: 0.65, hop: 4 },
  seated: { kmh: TRAVEL_KMH.landspeeder, fast: 0.85, turns: 0.75, banks: 0.45, ride: 0.5, hop: 4 },
};
/** How hard a hop throws it up (m/s), and the seconds to the next. */
export const HOP = { up: 7.5, wait: 0.9 };

/** The numbers it goes by, by the name each part is moved under: a pod's view and its pieces' among them. */
const PARTS: Record<string, Record<string, number>> = { drive: DRIVE_TUNE, ride: RIDE_TUNE, grind: GRIND_TUNE, wreck: GRIP_TUNE, view: CLOSE_VIEW.pod, rideView: CLOSE_VIEW.bike, bike: TRAVELS.bike, seated: TRAVELS.seated, parts: PARTS_TUNE, flight: FLIGHT_TUNE, rise: POD_RISE };
/** Any of them moved live, each finite and not below nought; words for what none of them is called. */
export function tuneGrip(patch: Record<string, unknown>): string[] {
  const words: string[] = [];
  for (const [name, part] of Object.entries(patch)) {
    const t = Object.hasOwn(PARTS, name) ? PARTS[name] : null;
    if (!t || !part || typeof part !== 'object') {
      words.push(`${name}: nothing here goes by it`);
      continue;
    }
    for (const [key, v] of Object.entries(part)) {
      if (!Object.hasOwn(t, key)) words.push(`${name} has no number called ${key}`);
      else if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) words.push(`${name}.${key} takes a number not below nought`);
      else t[key] = v;
    }
  }
  RACE_GEN.n++;
  return words;
}

/** The cushion's own size: every pod rides the same one, and turns on a wall as the same hull does. What it feels for steep ground with is its own (`podFeelers`). */
const SIZES = { pod: { length: 15, half: 3.4, tail: 0.85 }, bike: { length: 4, half: 0.8, tail: 0.8 } } as const;
/**
 * Where a pod feels for steep ground, by its own sizes: along the outside of each engine, its nose, the cockpit's sides and its
 * tail. By another pod's sizes the wide ones stood metres inside a cliff they only rubbed along.
 */
export function podFeelers(shape: PodShape = STOCK_SHAPE): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const k of [LEFT, RIGHT] as const) {
    const e = shape.parts[k], s = k === LEFT ? 1 : -1;
    for (const a of [e.reach, 0, -e.reach]) out.push([e.x + e.wide * s, e.z + a, s, 0]);
    out.push([e.x, shape.nose, 0, 1]);
  }
  const c = shape.parts[CAB];
  if (c) for (const s of [1, -1]) for (const a of [c.reach, -c.reach]) out.push([c.x + c.wide * s, c.z + a, s, 0]);
  if (c) out.push([c.x, shape.tail, 0, -1]);
  else for (const k of [LEFT, RIGHT] as const) out.push([shape.parts[k].x, shape.tail, 0, -1]);
  return out;
}
/** Where the race box feels for what stands on the ground (a rock, a house, a race wall): its sides, its nose's width, its tail, in that order. */
export function boxFeelers(width: number, length: number): Float64Array {
  const W = width / 2, L = length / 2;
  const out: number[] = [];
  for (const a of [-0.9, 0, 0.9]) for (const s of [1, -1]) out.push(W * s, L * a, s, 0);
  for (const a of width > 2 ? [-0.9, -0.45, 0, 0.45, 0.9] : [0, -0.8, 0.8]) out.push(W * a, L, 0, 1);
  for (const a of [-0.9, 0, 0.9]) out.push(W * a, -L, 0, -1);
  return Float64Array.from(out);
}

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const near01 = (dt: number, t: number): number => 1 - Math.exp(-dt / t);

/** What the grip handling keeps of a hull. Made once with its drive, written in place. */
export class GripState {
  /** Whether it has the hull (from the first step it drives to the next that it doesn't). */
  on = false;
  readonly kind: 'pod' | 'bike';
  /** A pod's own sizes. */
  readonly pod: PodShape;
  readonly drive: DriveState = newDrive();
  readonly ride: RideState = newRide();
  readonly rub: GrindState = newGrind();
  chassis: Chassis = { turn: 1.5, pull: 1.5, corner: 1.5, top: 1.5, lag: 0.5, nose: 0.5, brakeLow: 0.5, brakeHigh: 0.5, bank: 0.5 };
  readonly cushion: Cushion;
  readonly hull: GrindHull;
  readonly steerIn: SteerInput = { keys: 0.5, wheel: 0.5, toward: Number.NaN, brake: false, slide: false, air: false };
  readonly rideIn = new RideInput();
  /** The same for what it rubs along, and a wall just found (`addNear`): its gap along the way out of a feeler, the wall's own way out, and where on the hull. */
  readonly rubIn = newGrindAsk();
  readonly found = { gap: 0.5, ox: 0.5, oz: 0.5, left: 0.5, forward: 0.5 };
  // --- what the parts of a step hand one another ----------------------------------------------------------------------
  /** What the thrust's curve says (m/s), what a steep climb takes of it this step, and how much of the way it goes is along its nose. */
  curve = 0.5;
  drag = 0.5;
  along = 0.5;
  /** How hard it is pushed up or let down, and how hard it gains speed (m/s2), for the springs. */
  jolt = 0.5;
  long = 0.5;
  /**
   * A meeting: what was lost to it and the speed it came at (m/s), which way it lay (into it; what it only rubs along and the ground
   * leave that as it was), and what it costs, 0 to 1 of the hull. A landing's cost is `fell`.
   */
  readonly hit = { lost: 0.5, went: 0.5, nx: 0.5, nz: 0.5, cost: 0.5 };
  fell = 0.5;
  /** Where it is, kept in full: the body's own place is rounded, and this is that place wherever nothing has pushed it. */
  x = 0.5;
  z = 0.5;
  /** Where the last plan asked the physics to put the body, and whether it asked. */
  toX = 0.5;
  toY = 0.5;
  toZ = 0.5;
  asked = false;
  // --- what the rider's view and the hull's look feel of it -----------------------------------------------------------
  /** The nose off the way it goes (rad), and how hard it gains or loses speed (m/s2), eased. */
  slip = 0.5;
  gain = 0.5;
  /** The hull on its cushion (m), the view's own drop, and the hull tipped by a rub (rad), each a spring. */
  bob = 0.5;
  bobV = 0.5;
  dip = 0.5;
  dipV = 0.5;
  tilt = 0.5;
  tiltV = 0.5;
  nod = 0.5;
  /** A landing just now and a rub just now, 1 at the most, dying away. */
  landed = 0.5;
  scraped = 0.5;

  constructor(kind: 'pod' | 'bike', pod: PodShape = STOCK_SHAPE) {
    this.kind = kind;
    this.pod = pod;
    const s = SIZES[kind];
    this.cushion = { ...CUSHIONS[kind], length: s.length, half: s.half, tail: s.tail, ride: 0.5, points: kind === 'pod' ? podFeelers(pod) : boxPoints(s.length, s.half) };
    this.hull = { ...GRINDS[kind], length: s.length, half: s.half };
    this.still();
  }
  /** The sizes and the cushion it goes by: its kind's own, or a landspeeder's (`long`, `half` its box) while one is getting about. */
  shape(seated: boolean, long: number, half: number): void {
    const s = SIZES[this.kind], as = seated ? 'car' : this.kind;
    const length = seated ? Math.max(3, long) : s.length, wide = seated ? Math.max(0.8, half) : s.half;
    Object.assign(this.cushion, CUSHIONS[as], { length, half: wide, tail: s.tail, points: this.kind === 'pod' ? podFeelers(this.pod) : boxPoints(length, wide) });
    Object.assign(this.hull, GRINDS[as], { length, half: wide });
  }
  /** The handling worked out again: the parts, a dial or the engines' share of the top moved. `stock` is the plain top on stock parts. */
  fit(h: RaceBase, stock: number): void {
    this.chassis = raceChassis(h, stock);
    this.cushion.ride = h.ride;
  }
  /** Everything that moves, at rest. */
  still(): void {
    this.slip = this.gain = this.bob = this.bobV = this.dip = this.dipV = this.tilt = this.tiltV = this.nod = this.landed = this.scraped = 0;
    this.asked = false;
  }
  /** Begun afresh where the hull is, as it goes. */
  begin(x: number, z: number, low: number, under: number, vy: number, heading: number, ux: number, uz: number, pitch: number, roll: number): void {
    this.still();
    this.on = true;
    this.x = x;
    this.z = z;
    resetDrive(this.drive, heading);
    this.drive.ux = ux;
    this.drive.uz = uz;
    const r = this.ride;
    r.low = low;
    r.under = under;
    r.vy = vy;
    r.pitch = pitch;
    r.roll = roll;
    r.pitchRate = r.rollRate = r.rough = r.slope = r.landed = r.thump = 0;
    r.fall = r.nears = 0;
    r.air = false;
    const g = this.rub;
    g.press = g.paid = 0;
    g.since = 9;
  }
}

/**
 * From a crawl, and nudged about by a wall. A hull pushed backward is going backward, not forward the other way about: else the
 * brake would hold it there and it would never back up. And with the brake held it backs straight up. The speed is `s.speed`'s.
 */
export function crawl(s: DriveState, brake: boolean): void {
  if (GRIND_TUNE.free <= 0) return;
  let h = s.speed;
  const nx = Math.sin(s.heading), nz = Math.cos(s.heading);
  if (h !== 0 && Math.abs(h) < 4 && s.ux * nx + s.uz * nz < 0) {
    s.ux = -s.ux;
    s.uz = -s.uz;
    h = -h;
  }
  const along = s.ux * nx + s.uz * nz;
  if (brake && Math.abs(h) < 1 && along < 0.999) {
    s.ux = nx;
    s.uz = nz;
    h *= along;
  }
  s.speed = h;
}

/**
 * The speed with the throttle open, from the speed before it: what the thrust's curve says, less what a steep climb takes.
 * Pressed to a wall and going across its own nose, its engines push on the wall and not the way it's sliding.
 */
export function pushed(g: GripState, atWall: boolean): void {
  const was = g.drive.speed, curve = g.curve, along = g.along;
  const v = Math.max(Math.min(2, curve), curve - g.drag);
  g.drive.speed = atWall && GRIND_TUNE.free > 0 && along < 0.8 && was > 0 && v > was ? was + (v - was) * Math.max(0, Math.min(1, along / 0.8)) ** 2 : v;
}
/** The speed with the throttle shut, or the brake held: coasting down, rolling with the slope, and from a stand backing up. */
export function unpushed(g: GripState, base: RaceBase, brake: boolean, held: boolean, dt: number): void {
  const s = g.drive, h = s.speed, top = base.V, slope = g.ride.slope, air = g.ride.air;
  // (The speed is left as it is or written over, never chosen between: a choice one side of which seldom runs hands the other on as a number made.)
  if (held) {
    // Nobody on it: it brakes to a stand and is held there, on any slope.
    if (h < 0) s.speed = Math.min(0, h + 9 * dt);
    else if (h < 0.6) s.speed = 0;
  } else if (brake) {
    if (h < 0.6) s.speed = Math.max(-base.reverseTop, h - 7 * dt);
  } else if (h < 0) s.speed = Math.min(0, h + 9 * dt);
  else s.speed = Math.max(0, h - (1.5 + 0.2 * h + 9 * (h / top) ** 2) * dt * (air ? 0.2 : 1) - Math.max(-1, Math.min(1, slope)) * 12 * dt);
}

/** The wall just found (`g.found`), added to what the hull is near. */
export function addNear(g: GripState): void {
  const r = g.ride, m = g.found;
  if (r.nears >= NEAR_MOST) return;
  const free = m.gap - GRIP_TUNE.skin;
  const k = r.nears++ * NEAR;
  // Pressed in as far as it may be by the time the race box itself touches.
  r.near[k] = free < 0 ? (free * g.hull.give) / GRIP_TUNE.skin : free;
  r.near[k + 1] = m.ox;
  r.near[k + 2] = m.oz;
  r.near[k + 3] = m.left;
  r.near[k + 4] = m.forward;
}

/**
 * What the feelers across the nose have found since `from` (`r.nears` then), kept to what one wall there is worth: each slows the
 * hull as it nears, so a flat wall met by all of them would stop it short of any meeting. The two outermost stand for them (a
 * bike's one nearest), or the nearest alone where something narrower than the nose stands well before them.
 */
export function thinNose(r: RideState, from: number, most: number): void {
  const n = r.nears - from;
  if (n <= 1) return;
  const near = r.near;
  let at = from;
  for (let k = from + 1; k < r.nears; k++) if (near[k * NEAR] < near[at * NEAR] - 1e-6) at = k;
  const last = r.nears - 1;
  const two = most > 1 && near[at * NEAR] > Math.min(near[from * NEAR], near[last * NEAR]) - 0.5;
  for (let q = 0; q < NEAR; q++) {
    const a = two ? near[from * NEAR + q] : near[at * NEAR + q];
    const b = near[last * NEAR + q];
    near[from * NEAR + q] = a;
    if (two) near[(from + 1) * NEAR + q] = b;
  }
  r.nears = from + (two ? 2 : 1);
}

/** What rubbing along everything near does to the hull this step: its velocity (the speed is `drive.speed`'s), its turning, where it is. */
export function rubStep(g: GripState, dt: number): void {
  const s = g.drive, k = g.rub, q = g.rubIn;
  const h = s.speed;
  const vx = s.ux * h, vz = s.uz * h;
  q.n = g.ride.nears;
  q.vx = vx;
  q.vz = vz;
  q.w = s.w;
  q.heading = s.heading;
  q.steer = s.asked;
  stepGrindOf(k, g.hull, g.ride.near, q, dt);
  if (Math.abs(k.vx - vx) + Math.abs(k.vz - vz) > 1e-7) {
    const v = Math.sqrt(k.vx * k.vx + k.vz * k.vz), back = h < 0 ? -1 : 1;
    if (v > 0.05) {
      s.ux = (k.vx / v) * back;
      s.uz = (k.vz / v) * back;
    }
    s.speed = v * back;
  }
  g.x += k.moveX;
  g.z += k.moveZ;
  s.w += k.turn;
  g.scraped = Math.max(g.scraped, k.press);
  // It leans off the wall it rubs, and a hard meeting is felt in the view.
  g.tiltV -= (k.outX * Math.cos(s.heading) - k.outZ * Math.sin(s.heading)) * k.press * 9 * dt;
  if (k.met > 4) g.dipV -= Math.min(1, k.met * 0.04);
}

/** What a landing costs (`g.fell`), and what the view feels of it and of the cushion taking hold. */
export function landStep(g: GripState): void {
  const r = g.ride;
  g.fell = 0;
  if (r.thump) {
    g.landed = Math.max(g.landed, Math.min(1, r.thump / 22));
    g.dipV -= Math.min(7, r.thump * 0.26);
  }
  if (r.landed <= 2) return;
  g.landed = Math.max(g.landed, Math.min(1, r.landed / 16));
  g.dipV -= Math.min(4, r.landed * 0.16);
  g.fell = landingCost(g.cushion, r.landed) / GRIP_TUNE.falls;
}

/** The springs the hull and the view hang on, by how hard it is pushed up or let down (`g.jolt`) and gains speed (`g.long`). */
export function feelStep(g: GripState, dt: number): void {
  g.gain += (g.long - g.gain) * near01(dt, 0.1);
  const w = g.kind === 'pod' ? 9 : 13, j = clamp(g.jolt, -60, 110), e = dt / 2;
  for (let k = 0; k < 2; k++) {
    g.bobV += (-w * w * g.bob - 1.1 * w * g.bobV - j * 0.36) * e;
    g.bob = clamp(g.bob + g.bobV * e, -0.45 * g.cushion.ride, 0.3);
    g.dipV += (-130 * g.dip - 11 * g.dipV) * e;
    g.dip = clamp(g.dip + g.dipV * e, -1.1, 0.5);
    g.tiltV += (-110 * g.tilt - 9 * g.tiltV) * e;
    g.tilt = clamp(g.tilt + g.tiltV * e, -0.5, 0.5);
  }
  g.nod += ((clamp(g.gain / 60, -1, 0.6) * 6 * Math.PI) / 180 - g.nod) * near01(dt, 0.12);
  g.scraped = Math.max(0, g.scraped - dt * 3);
  g.landed = Math.max(0, g.landed - dt * 2.5);
}

/**
 * The body stopped short by something the feelers never saw (a thin post, another hull): `hit.lost` of its `hit.went` m/s. Charged as
 * any meeting with a wall is, once, for its hardest. `hit.cost` 0 to 1 of the hull; 1 the end of it, which another hull never is.
 */
export function struckCost(g: GripState, still: boolean): void {
  const k = g.rub, m = g.hit;
  const lost = m.lost;
  m.cost = 0;
  k.since = 0;
  if (lost <= k.paid + 1) return;
  const was = k.paid;
  k.paid = lost;
  k.met = lost;
  g.scraped = Math.max(g.scraped, Math.min(1, lost / 14));
  g.dipV -= Math.min(1, lost * 0.04);
  if (still && headOn(g.hull, lost, lost / Math.max(1, m.went))) m.cost = 1;
  else m.cost = (grindCost(g.hull, lost, GRIND_TUNE.grace) - grindCost(g.hull, was, GRIND_TUNE.grace)) * (still ? 1 : 0.5);
}
