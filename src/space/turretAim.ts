// A manned turret: where its gun points, where its gunner is looking, and a gunner who isn't a player.
//
// The rule: where it is aimed is held in the world, so the ship turning under it does not move the aim. "Up" is the turret's own
// up, so a belly gun's up is the ship's down and its gunner rolls with the ship. Past its least or its greatest angle, or the end
// of its turn, it stops against the hull and goes round with the ship, and carries on from there when the ship turns back; nothing
// jumps. The least angle is the gun's own or what its own ship leaves it there (`rim`, `turretRim.ts`), whichever is more, and the
// gun is held to it as well as the aim: so nothing leaves along it that would go through the ship it stands on.
//
// Tied to no model. A turret is a place in the hull's frame, which way is up for it, and how far it goes (`TurretMount`); what a
// ship of the game's has for those is the caller's to find (`turretParts.ts`). Nothing here fires, draws or sounds, and `gun` is
// the way a bolt leaves.
//
// INVENTED, every number of it. Pure: no three, no DOM. A step makes nothing: a number handed to a call the compiler did not build
// into its caller, or back from one, is a number made, so what the parts hand one another goes through kept records (`Turret.now`,
// `Gunner.now`, `ASK`), and the plain forms beside them (`stepTurret`, `turnAim`, `reaches`, `leastAt`) are for whoever isn't
// stepped every frame. Places in metres, angles in radians but for the dials that say degrees. Directions are unit vectors in the
// world unless they say otherwise; +X is a frame's left.
import { Kept3, KeptTurn } from '../core/keptRecords.ts';
import { LEAD, leadTurningOf } from './shipHand.ts';
import { LEN, flat, long, type Q4, type V3 } from './shipFlight.ts';

/** How many bearings the table of a gun's own ship has, from straight ahead round by its left: five degrees apart, which is a thin fin's worth of sky given up beside a thin fin. */
export const RIM = 72;

/** How far a gun goes, and how fast. */
export interface TurretReach {
  /** The least and the greatest angle over the hull (degrees), and how fast it goes round (degrees a second). */
  lowDeg: number;
  highDeg: number;
  slewDeg: number;
  /** The bearings it turns between (degrees from ahead, its left over nought; 70 and 290 go round by the back). With neither it goes all the way round. */
  fromDeg?: number;
  toDeg?: number;
}
export class TurretMount {
  /** The gun's own middle, in the hull's frame. */
  readonly at: V3;
  /** The turret's frame in the hull's: +Y straight out of the hull, +Z the bearing it calls ahead. `ON_TOP` and `UNDER` are the two plain ones. */
  readonly turn: Q4;
  lowDeg = 0.5;
  highDeg = 0.5;
  slewDeg = 0.5;
  /** The middle of its turn and how far it goes to each side of that (degrees); 180 and more is all the way round. */
  midDeg = 0.5;
  halfDeg = 0.5;
  /** The least angle (rad) its own ship leaves it at each of `RIM` bearings (`turretRim.ts`), or null where nobody has looked. */
  rim: Float64Array | null = null;
  constructor(at: V3, turn: Q4, reach: TurretReach) {
    this.at = new Kept3(at.x, at.y, at.z);
    this.turn = new KeptTurn(turn.x, turn.y, turn.z, turn.w);
    this.lowDeg = reach.lowDeg;
    this.highDeg = reach.highDeg;
    this.slewDeg = reach.slewDeg;
    const from = reach.fromDeg ?? -180;
    const to = reach.toDeg ?? 180;
    this.midDeg = (from + to) / 2;
    this.halfDeg = (to - from) / 2;
  }
}
export const ON_TOP: Q4 = { x: 0, y: 0, z: 0, w: 1 };
export const UNDER: Q4 = { x: 0, y: 0, z: 1, w: 0 };
export const TURRET_MOUNT: TurretReach = { lowDeg: -6, highDeg: 84, slewDeg: 200 };

/** What holds a gun that won't go where it is pointed: nothing, the hull under it, its greatest angle, or the end of its turn. */
export type TurretStop = '' | 'low' | 'high' | 'side';
export class Turret {
  /** Where its gunner points, held in the world; the view's up; and where the gun has got to. */
  readonly aim: V3 = new Kept3(0, 0, 1);
  readonly up: V3 = new Kept3(0, 1, 0);
  readonly gun: V3 = new Kept3(0, 0, 1);
  /** The gun's bearing and angle in the turret's own frame. */
  az = 0.5;
  el = 0.5;
  /** 1 while it is stopped at the edge of its reach, dying away after, and what stopped it last. */
  edge = 0.5;
  stop: TurretStop = '';
  /** The turret's frame and its middle in the world, as of the last step. */
  readonly base: Q4 = new KeptTurn();
  readonly pivot: V3 = new Kept3();
  /** The hull's turn at the last step. */
  readonly hull: Q4 = new KeptTurn();
  placed = false;
  /**
   * What a step is handed: its seconds, and whether the aim turns with the ship rather than being held on the world (a gun nobody
   * has, or the other way of having it). For `turnAimOf` how far the mouse went across the view (rad); for `reachesOf` what is given (rad).
   */
  readonly now = { dt: 0.5, withShip: false, right: 0.5, down: 0.5, slack: 0.5 };
  constructor() {
    this.az = this.el = this.edge = 0;
  }
}
export const newTurret = (): Turret => new Turret();

const RAD = Math.PI / 180;
const ROUND = 2 * Math.PI;
/** As near to straight out of the hull as anything lifts a gun. */
const STRAIGHT_OUT = 89 * RAD;
/** What the parts below ask one another: a bearing and an angle (rad), a time, a place in a list; and what comes back. */
const ASK = { az: 0.5, el: 0.5, a: 0.5, late: 0.5, held: false, out: 0.5, at: 0, r: 0.5 };
const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
function unit(o: V3): V3 {
  LEN.x = o.x;
  LEN.y = o.y;
  LEN.z = o.z;
  long();
  const l = LEN.out;
  const n = l > 0 ? l : 1;
  o.x /= n;
  o.y /= n;
  o.z /= n;
  return o;
}
/** `a` times `b` into `o`. */
function mul(a: Q4, b: Q4, o: Q4): Q4 {
  const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y;
  const y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x;
  const z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w;
  const w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z;
  o.x = x;
  o.y = y;
  o.z = z;
  o.w = w;
  return o;
}
/** `v` turned by `q`, or by its inverse, into `o`. */
function spin(q: Q4, v: V3, o: V3, back = false): V3 {
  const s = back ? -1 : 1;
  const qx = q.x * s;
  const qy = q.y * s;
  const qz = q.z * s;
  const w = q.w;
  const x = v.x;
  const y = v.y;
  const z = v.z;
  const tx = 2 * (qy * z - qz * y);
  const ty = 2 * (qz * x - qx * z);
  const tz = 2 * (qx * y - qy * x);
  o.x = x + w * tx + qy * tz - qz * ty;
  o.y = y + w * ty + qz * tx - qx * tz;
  o.z = z + w * tz + qx * ty - qy * tx;
  return o;
}
/** `v` turned about the unit `k` by `ASK.a`, in place. */
function about(v: V3, k: V3): V3 {
  const c = Math.cos(ASK.a);
  const s = Math.sin(ASK.a);
  const d = (k.x * v.x + k.y * v.y + k.z * v.z) * (1 - c);
  const x = v.x * c + (k.y * v.z - k.z * v.y) * s + k.x * d;
  const y = v.y * c + (k.z * v.x - k.x * v.z) * s + k.y * d;
  const z = v.z * c + (k.x * v.y - k.y * v.x) * s + k.z * d;
  v.x = x;
  v.y = y;
  v.z = z;
  return unit(v);
}
/** The way at the bearing and the angle `ASK` has, in the turret's frame, into `o`. */
function wayOf(o: V3): V3 {
  const c = Math.cos(ASK.el);
  o.x = Math.sin(ASK.az) * c;
  o.y = Math.sin(ASK.el);
  o.z = Math.cos(ASK.az) * c;
  return o;
}
/** The bearing and the angle of a way in the turret's frame, into `ASK`. */
function readWay(l: V3): void {
  LEN.x = l.x;
  LEN.y = l.z;
  flat();
  ASK.az = Math.atan2(l.x, l.z);
  ASK.el = Math.atan2(l.y, LEN.out);
}
const t1: V3 = new Kept3();
const t2: V3 = new Kept3();
const t3: V3 = new Kept3();
const turned: Q4 = new KeptTurn();
const inv: Q4 = new KeptTurn();
const Y: V3 = new Kept3(0, 1, 0);

/** The least angle the gun can go to at the bearing `ASK.az`, into `ASK.out`: its own, or over what stands on its own ship there. */
function least(m: TurretMount): void {
  let low = m.lowDeg * RAD;
  const rim = m.rim;
  if (rim !== null) {
    let k = (ASK.az / ROUND) * RIM;
    k -= Math.floor(k / RIM) * RIM;
    const i = Math.min(RIM - 1, Math.floor(k));
    const r = rim[i] + (rim[i + 1 === RIM ? 0 : i + 1] - rim[i]) * (k - i);
    if (r > low) low = Math.min(r, STRAIGHT_OUT);
  }
  ASK.out = low;
}
/** The bearing `ASK.az` brought within the gun's turn, at the nearer end of it; `ASK.held` says whether it was outside. */
function within(m: TurretMount): void {
  const half = m.halfDeg * RAD;
  ASK.held = false;
  if (half >= Math.PI) return;
  const mid = m.midDeg * RAD;
  let u = ASK.az - mid;
  u -= Math.round(u / ROUND) * ROUND;
  if (u > half) u = half;
  else if (u < -half) u = -half;
  else return;
  ASK.held = true;
  u += mid;
  ASK.az = u - Math.round(u / ROUND) * ROUND;
}

/** The least angle (rad) the gun can go to at a bearing. */
export function leastAt(m: TurretMount, az: number): number {
  ASK.az = az;
  least(m);
  return ASK.out;
}

/** Whether the gun can be pointed a way out in the world, give or take `slack` (rad). */
export function reaches(t: Turret, m: TurretMount, way: V3, slack = 0): boolean {
  t.now.slack = slack;
  return reachesOf(t, m, way);
}
/** The same by what `t.now` holds. */
export function reachesOf(t: Turret, m: TurretMount, way: V3): boolean {
  const slack = t.now.slack;
  readWay(spin(t.base, way, t1, true));
  const el = ASK.el;
  const az = ASK.az;
  within(m);
  if (ASK.held) {
    const off = az - ASK.az;
    if (Math.abs(off - Math.round(off / ROUND) * ROUND) > slack) return false;
  }
  least(m);
  return el > ASK.out - slack && el < Math.max(m.highDeg * RAD, ASK.out) + slack;
}

/** The gunner's mouse, in radians across their view: to the right, and down. */
export function turnAim(t: Turret, right: number, down: number): void {
  t.now.right = right;
  t.now.down = down;
  turnAimOf(t);
}
/** The same by what `t.now` holds. */
export function turnAimOf(t: Turret): void {
  const a = t.aim;
  const u = t.up;
  t2.x = u.y * a.z - u.z * a.y;
  t2.y = u.z * a.x - u.x * a.z;
  t2.z = u.x * a.y - u.y * a.x;
  unit(t2);
  ASK.a = -t.now.right;
  about(a, u);
  ASK.a = t.now.down;
  about(a, t2);
}

/**
 * A way a bolt is to leave by, in the world, kept off the gun's own ship: one that lies under the least angle there is lifted to it.
 * A shot is sent to where the aim is and not along the barrel, which comes after the aim, so it has to be asked for itself.
 */
export function keepClear(t: Turret, m: TurretMount, way: V3): V3 {
  readWay(spin(t.base, way, t1, true));
  least(m);
  if (ASK.el >= ASK.out) return way;
  ASK.el = ASK.out;
  return spin(t.base, wayOf(t1), way);
}

/**
 * One step, after the hull has moved to `pos` and `q`. `withShip` turns the aim with the ship instead of holding it on the world
 * (the other way of having it, for whoever wants to feel the difference).
 */
export function stepTurret(t: Turret, m: TurretMount, pos: V3, q: Q4, dt: number, withShip = false): void {
  t.now.dt = dt;
  t.now.withShip = withShip;
  stepTurretOf(t, m, pos, q);
}
/**
 * The same by what `t.now` holds, in its two halves: carried along with the hull, and then the aim held to its limits and the gun
 * after it. Whoever turns the aim does it between the two, so that the gun answers in the same step whatever the frame rate.
 */
export function stepTurretOf(t: Turret, m: TurretMount, pos: V3, q: Q4): void {
  carryTurret(t, m, pos, q);
  swingTurret(t, m);
}
export function carryTurret(t: Turret, m: TurretMount, pos: V3, q: Q4): void {
  const hull = t.hull;
  const base = t.base;
  const pivot = t.pivot;
  if (!t.placed) {
    hull.x = q.x;
    hull.y = q.y;
    hull.z = q.z;
    hull.w = q.w;
    mul(q, m.turn, base);
    // It lies along its own ahead, and looks out there a little over the hull; or as near to that as its turn lets it.
    ASK.az = 0;
    within(m);
    t.az = ASK.az;
    ASK.el = 0.15;
    spin(base, wayOf(t1), t.aim);
    spin(base, Y, t.up);
    t.placed = true;
  }
  inv.x = -hull.x;
  inv.y = -hull.y;
  inv.z = -hull.z;
  inv.w = hull.w;
  mul(q, inv, turned);
  hull.x = q.x;
  hull.y = q.y;
  hull.z = q.z;
  hull.w = q.w;
  mul(q, m.turn, base);
  // (Turned into a record of its own first: added to in the one it is kept in, each step made a number of it.)
  spin(q, m.at, t3);
  pivot.x = t3.x + pos.x;
  pivot.y = t3.y + pos.y;
  pivot.z = t3.z + pos.z;
  if (t.now.withShip) spin(turned, t.aim, t.aim);
  spin(turned, t.up, t.up);
}
export function swingTurret(t: Turret, m: TurretMount): void {
  const dt = t.now.dt;
  const base = t.base;
  // Its limits.
  readWay(spin(base, t.aim, t1, true));
  const el = ASK.el;
  const high = m.highDeg * RAD;
  within(m);
  const aside = ASK.held;
  const az = ASK.az;
  least(m);
  const low = ASK.out;
  const at = el < low ? low : el > high ? Math.max(low, high) : el;
  t.edge = Math.max(0, t.edge - dt * 3);
  if (at !== el || aside) {
    t.edge = 1;
    t.stop = aside ? 'side' : el < low ? 'low' : 'high';
    ASK.el = at;
    spin(base, wayOf(t1), t.aim);
  } else if (t.edge === 0) t.stop = '';
  // The gun goes after the aim as fast as it can, and the long way round where its turn has an end.
  const most = m.slewDeg * RAD * dt;
  const wide = most / Math.max(0.12, Math.cos(at));
  const k = 1 - Math.exp(-dt / 0.03);
  let go = az - t.az;
  if (m.halfDeg >= 180) go -= Math.round(go / ROUND) * ROUND;
  else {
    const mid = m.midDeg * RAD;
    const to = az - mid;
    const is = t.az - mid;
    go = to - Math.round(to / ROUND) * ROUND - (is - Math.round(is / ROUND) * ROUND);
  }
  go *= k;
  const next = t.az + Math.max(-wide, Math.min(wide, go));
  t.az = next - Math.round(next / ROUND) * ROUND;
  t.el += Math.max(-most, Math.min(most, (at - t.el) * k));
  ASK.az = t.az;
  least(m);
  if (t.el < ASK.out) t.el = ASK.out;
  ASK.el = t.el;
  spin(base, wayOf(t1), t.gun);
  // Up is the turret's own, but for aiming nearly straight out of it, where that would spin the view.
  const aim = t.aim;
  const up = t.up;
  const out = spin(base, Y, t3);
  const d = out.x * aim.x + out.y * aim.y + out.z * aim.z;
  t2.x = out.x - aim.x * d;
  t2.y = out.y - aim.y * d;
  t2.z = out.z - aim.z * d;
  const s = Math.sqrt(t2.x * t2.x + t2.y * t2.y + t2.z * t2.z);
  const e = up.x * aim.x + up.y * aim.y + up.z * aim.z;
  up.x -= aim.x * e;
  up.y -= aim.y * e;
  up.z -= aim.z * e;
  if (s > 1e-3) {
    const half = s / 0.5;
    const w = s >= 0.5 ? 1 : 1 - Math.exp((-dt * 30 * half * half) / Math.max(0.02, 1 - half));
    up.x += (t2.x / s - up.x) * w;
    up.y += (t2.y / s - up.y) * w;
    up.z += (t2.z / s - up.z) * w;
  }
  unit(up);
}

// ------------------------------------------------------------------------------------------------ a gunner who isn't a player

/**
 * `late` is how old what they act on is (s), `hand` how quickly they close on it (1/s), `shakyDeg` the wander of the hand,
 * `guess` how far out their lead can be (a share), `notice` how long to take up a new target (s), `closeDeg` how near they think
 * is good enough to shoot, `topDeg` the fastest their hand goes (a second), `match` how well it keeps pace with a mover.
 */
export interface GunnerSkill { late: number; hand: number; shakyDeg: number; guess: number; notice: number; closeDeg: number; topDeg: number; match: number }
/**
 * Three people, and a machine. Against whoever goes round them evenly the three are far apart (6, 53 and 96 shots of a hundred go
 * home); against fighters that throw themselves about as the game's do all people are late, and a good one hits with 12 to 17, an
 * ace with 13 to 19. A machine, which sees at once and doesn't tremble, hits with 20 to 25, where one that did everything right
 * would with about 40.
 */
export const GUNNERS: Record<'rookie' | 'good' | 'ace' | 'machine', GunnerSkill> = {
  rookie: { late: 0.26, hand: 3, shakyDeg: 1.1, guess: 0.16, notice: 0.9, closeDeg: 3, topDeg: 130, match: 0.72 },
  good: { late: 0.19, hand: 4.5, shakyDeg: 0.55, guess: 0.06, notice: 0.45, closeDeg: 1.9, topDeg: 190, match: 0.94 },
  ace: { late: 0.16, hand: 5.6, shakyDeg: 0.32, guess: 0.03, notice: 0.28, closeDeg: 1.5, topDeg: 230, match: 1 },
  machine: { late: 0.03, hand: 12, shakyDeg: 0.15, guess: 0.01, notice: 0.2, closeDeg: 0.9, topDeg: 300, match: 1 },
};
/**
 * What a gunner sees of a ship: its middle (`Vehicle.middle`; `pos` is a hull's underside), its velocity (`Vehicle.going`) and how
 * that is changing, which way it is pointed, whether it is one to shoot at, and whether the player has picked it: that one is
 * theirs, and a gunner takes it only where there is no other they can reach.
 */
export interface Seen { readonly pos: V3; readonly vel: V3; readonly acc: V3; readonly nose: V3; foe: boolean; yours: boolean }
/** The ships in sight: the first `n` of a list that is kept. */
export interface Sights { readonly list: readonly Seen[]; n: number }
const KEPT = 64;
export class Gunner {
  /** Who they are on, one of those they were given. */
  on: Seen | null = null;
  take = 0.5;
  think = 0.5;
  burst = 0.5;
  rest = 0.5;
  guess = 0.5;
  shakeX = 0.5;
  shakeY = 0.5;
  goX = 0.5;
  goY = 0.5;
  readonly pace: V3 = new Kept3();
  clock = 0.5;
  /** With nobody to shoot at: which way they look, in the turret's own frame, and how long yet. */
  readonly idle: V3 = new Kept3(0, 0.25, -1);
  away = 0.5;
  /** The last moments of what they saw, oldest over-written: time, x, y, z. */
  readonly past = new Float64Array(KEPT * 4);
  head = 0;
  count = 0;
  /** Their luck: their own, since `Math.random` hands back a number made, and so that a test has the same each time. */
  readonly luck = new Int32Array(1);
  /** What a step is handed: its seconds, the gun's speed (m/s) and how far it reaches (m). */
  readonly now = { dt: 0.5, bolt: 0.5, range: 0.5 };
  constructor(luck: number) {
    this.luck[0] = luck;
    this.take = this.think = this.burst = this.rest = this.shakeX = this.shakeY = this.goX = this.goY = this.clock = this.away = 0;
    this.guess = 1;
  }
}
export const newGunner = (luck = Math.floor(Math.random() * 2 ** 31)): Gunner => new Gunner(luck);
/** The gunner takes their hands off: whoever they were on and whatever they remember is let go of. */
export function handsDown(g: Gunner): void {
  g.on = null;
  g.take = g.think = g.burst = g.rest = g.goX = g.goY = 0;
  g.count = 0;
}
/** One throw of a gunner's luck, 0 to 1, into `ASK.r` (mulberry32, as `loadout.ts` has it). */
function chance(g: Gunner): void {
  const a = (g.luck[0] + 0x6d2b79f5) | 0;
  g.luck[0] = a;
  let t = Math.imul(a ^ (a >>> 15), a | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  ASK.r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** Three throws, as far over nought as under it and mostly near it, into `ASK.r`. */
function bell(g: Gunner): void {
  chance(g);
  const a = ASK.r;
  chance(g);
  const b = ASK.r;
  chance(g);
  ASK.r = (a + b + ASK.r - 1.5) * 1.63;
}
const g1: V3 = new Kept3();
const g2: V3 = new Kept3();
const left: V3 = new Kept3(1, 0, 0);
/** What one they have, one another gunner has and one the player has picked are worth to somebody choosing. */
const KEEPS = 0.6;
const THEIRS = 0.5;
const YOURS = 9;

/** Who to fight, of those in sight, into `g.on`. */
function choose(g: Gunner, skill: GunnerSkill, t: Turret, m: TurretMount, who: Sights, theirs: Seen | null): void {
  const range = g.now.range;
  let best: Seen | null = null;
  let low = Infinity;
  for (let i = 0; i < who.n; i++) {
    const s = who.list[i];
    if (!s.foe) continue;
    g1.x = s.pos.x - t.pivot.x;
    g1.y = s.pos.y - t.pivot.y;
    g1.z = s.pos.z - t.pivot.z;
    const far = Math.sqrt(g1.x * g1.x + g1.y * g1.y + g1.z * g1.z);
    if (far > range * 1.75 || far < 1e-3) continue;
    t.now.slack = s === g.on ? 0.12 : 0;
    if (!reachesOf(t, m, g1)) continue;
    unit(g1);
    const off = Math.acos(Math.max(-1, Math.min(1, g1.x * t.aim.x + g1.y * t.aim.y + g1.z * t.aim.z))) / RAD;
    // Near, near where they are looking, and coming at them, all count; so does staying on the one they have.
    const at = s.nose.x * g1.x + s.nose.y * g1.y + s.nose.z * g1.z;
    const cost = far / (range * 0.75) + off / 65 - (at < -0.85 ? 0.7 : 0) + (s === theirs ? THEIRS : 0) + (s.yours ? YOURS : 0) - (s === g.on ? KEEPS : 0);
    if (cost < low) {
      low = cost;
      best = s;
    }
  }
  chance(g);
  const r = ASK.r;
  if (best !== g.on) {
    g.on = best;
    g.take = skill.notice * (0.8 + r * 0.7);
    g.count = 0;
    g.burst = 0;
  } else if (r >= 0.3) return;
  bell(g);
  g.guess = 1 + ASK.r * skill.guess;
}

/**
 * One step of a gunner's hands on `t`, before `stepTurret` or between its halves: picks who to fight from `who` (one another gunner has, `theirs`, is
 * left to them where there is another), follows a little late and a little shakily, and answers whether the trigger is held, in
 * bursts. With nobody to fight they look about. `own` is the ship's velocity; the rest of what it is handed is `g.now`.
 */
export function stepGunnerOf(g: Gunner, skill: GunnerSkill, t: Turret, m: TurretMount, who: Sights, theirs: Seen | null, own: V3): boolean {
  const dt = g.now.dt;
  const range = g.now.range;
  g.clock += dt;
  g.think -= dt;
  if (g.on !== null) {
    let there = false;
    for (let i = 0; i < who.n; i++) if (who.list[i] === g.on && g.on.foe) there = true;
    if (!there) {
      g.on = null;
      chance(g);
      g.think = Math.min(g.think, 0.25 + ASK.r * 0.4);
    }
  }
  if (g.think <= 0) {
    chance(g);
    g.think = 0.35 + ASK.r * 0.3;
    choose(g, skill, t, m, who, theirs);
  }
  const wander = skill.shakyDeg * RAD * Math.sqrt(dt) * 2.1;
  bell(g);
  g.shakeX += (-g.shakeX / 0.35) * dt + ASK.r * wander;
  bell(g);
  g.shakeY += (-g.shakeY / 0.35) * dt + ASK.r * wander;
  const up = t.up;
  const aim = t.aim;
  left.x = up.y * aim.z - up.z * aim.y;
  left.y = up.z * aim.x - up.x * aim.z;
  left.z = up.x * aim.y - up.y * aim.x;
  unit(left);
  let ex = 0;
  let ey = 0;
  let px = 0;
  let py = 0;
  let far = Infinity;
  let sure = false;
  const s = g.on;
  if (s !== null) {
    g.take -= dt;
    g1.x = s.pos.x - t.pivot.x;
    g1.y = s.pos.y - t.pivot.y;
    g1.z = s.pos.z - t.pivot.z;
    far = Math.sqrt(g1.x * g1.x + g1.y * g1.y + g1.z * g1.z);
    LEAD.speed = g.now.bolt;
    LEAD.share = 0.75;
    leadTurningOf(g1, s.vel, s.acc, own, g2);
    // Their own idea of the lead: a share too much of it, or too little.
    g2.x = g1.x + (g2.x - g1.x) * g.guess;
    g2.y = g1.y + (g2.y - g1.y) * g.guess;
    g2.z = g1.z + (g2.z - g1.z) * g.guess;
    unit(g2);
    const past = g.past;
    g.head = (g.head + 1) % KEPT;
    const h = g.head * 4;
    past[h] = g.clock;
    past[h + 1] = g2.x;
    past[h + 2] = g2.y;
    past[h + 3] = g2.z;
    if (g.count < KEPT) g.count++;
    if (g.take <= 0) {
      // What they saw `late` ago, and a little before that, for the pace of it.
      ASK.late = skill.late;
      ago(g);
      const a = ASK.at;
      ASK.late = skill.late + 0.1;
      ago(g);
      const b = ASK.at;
      const gap = past[a] - past[b];
      const pace = g.pace;
      if (gap > 0.03) {
        const k = 1 - Math.exp(-dt / 0.1);
        pace.x += ((past[a + 1] - past[b + 1]) / gap - pace.x) * k;
        pace.y += ((past[a + 2] - past[b + 2]) / gap - pace.y) * k;
        pace.z += ((past[a + 3] - past[b + 3]) / gap - pace.z) * k;
      } else pace.x = pace.y = pace.z = 0;
      px = -(pace.x * left.x + pace.y * left.y + pace.z * left.z) * skill.match;
      py = (pace.x * up.x + pace.y * up.y + pace.z * up.z) * skill.match;
      const on = skill.late * skill.match;
      g1.x = past[a + 1] + pace.x * on;
      g1.y = past[a + 2] + pace.y * on;
      g1.z = past[a + 3] + pace.z * on;
      unit(g1);
      ex = Math.atan2(-(g1.x * left.x + g1.y * left.y + g1.z * left.z), g1.x * aim.x + g1.y * aim.y + g1.z * aim.z) + g.shakeX;
      ey = Math.asin(Math.max(-1, Math.min(1, g1.x * up.x + g1.y * up.y + g1.z * up.z))) + g.shakeY;
      sure = true;
    }
  } else {
    // Looking about, slowly, mostly over their own shoulder: that is where somebody would come from. And the trigger let go of.
    g.burst = 0;
    g.away -= dt;
    if (g.away < 0) {
      chance(g);
      g.away = 2 + ASK.r * 3;
      const idle = g.idle;
      bell(g);
      idle.x = ASK.r;
      chance(g);
      idle.y = 0.15 + ASK.r * 0.5;
      bell(g);
      idle.z = ASK.r - 0.4;
      unit(idle);
    }
    spin(t.base, g.idle, g1);
    const wide = Math.atan2(-(g1.x * left.x + g1.y * left.y + g1.z * left.z), g1.x * aim.x + g1.y * aim.y + g1.z * aim.z);
    ex = Math.max(-0.35, Math.min(0.35, wide)) * 0.35;
    ey = Math.asin(Math.max(-1, Math.min(1, g1.x * up.x + g1.y * up.y + g1.z * up.z))) * 0.35;
  }
  let wx = ex * skill.hand + px;
  let wy = ey * skill.hand + py;
  const n = Math.sqrt(wx * wx + wy * wy);
  const top = skill.topDeg * RAD;
  if (n > top) {
    wx *= top / n;
    wy *= top / n;
  }
  const k = 1 - Math.exp(-dt / 0.07);
  g.goX += (wx - g.goX) * k;
  g.goY += (wy - g.goY) * k;
  t.now.right = g.goX * dt;
  t.now.down = -g.goY * dt;
  turnAimOf(t);
  // Bursts, when it looks good to them.
  g.rest -= dt;
  const good = sure && Math.sqrt(ex * ex + ey * ey) < skill.closeDeg * RAD * (g.burst > 0 ? 1.7 : 1) && far < range * 0.96 && t.edge < 0.9;
  if (good && g.burst <= 0 && g.rest <= 0) {
    chance(g);
    g.burst = 0.45 + ASK.r;
  }
  if (g.burst <= 0) return false;
  g.burst -= dt;
  if (!good) {
    chance(g);
    if (ASK.r < dt * 4) g.burst = 0;
  }
  if (g.burst <= 0) {
    chance(g);
    g.rest = 0.18 + ASK.r * 0.5;
  }
  return true;
}
/** Where in `past` the sight of `ASK.late` seconds ago stands, or the oldest there is, into `ASK.at`. */
function ago(g: Gunner): void {
  let at = g.head;
  for (let k = 1; k < g.count; k++) {
    if (g.clock - g.past[at * 4] >= ASK.late) break;
    at = (at + KEPT - 1) % KEPT;
  }
  ASK.at = at * 4;
}

/**
 * How a pilot who flies for the guns tips the ship, -1..1 (right over nought), to open a shot for a gunner: when what is at
 * `way` from the ship is low over the turret's own rim. Add it to the lean (`FlightInput.bank`).
 */
export function tipFor(t: Turret, way: V3, hullLeft: V3): number {
  const l = spin(t.base, way, t1, true);
  const n = Math.sqrt(l.x * l.x + l.y * l.y + l.z * l.z) || 1;
  const el = Math.asin(Math.max(-1, Math.min(1, l.y / n))) / RAD;
  const out = spin(t.base, Y, t3);
  const over = spin(t.hull, Y, t2);
  return Math.max(0, Math.min(1, (15 - el) / 15)) * Math.max(-1, Math.min(1, (-dot(way, hullLeft) / n) * 2)) * (dot(out, over) < 0 ? -1 : 1);
}
