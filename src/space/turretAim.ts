// A manned turret: where its gun points, where its gunner is looking, and a gunner who isn't a player.
//
// The rule: where it is aimed is held in the world, so the ship turning under it does not move the aim. "Up" is the turret's own
// up, so a belly gun's up is the ship's down and its gunner rolls with the ship. Past its least or its greatest angle it stops
// against the hull and goes round with the ship, and carries on from there when the ship turns back; nothing jumps.
//
// Tied to no model. A turret is a place in the hull's frame, which way is up for it, and how far it goes (`TurretMount`); what a
// ship of the game's has for those is the caller's to find. Nothing here fires, draws or sounds: `muzzles` are the caller's, and
// `gun` is the way a bolt leaves.
//
// INVENTED, every number of it. Pure: no three, no DOM; the steps allocate nothing. Places in metres, angles in radians but for
// the dials that say degrees. Directions are unit vectors in the world unless they say otherwise; +X is a frame's left.
import { leadTurning } from './shipHand.ts';
import type { Q4, V3 } from './shipFlight.ts';

export interface TurretMount {
  /** The gun's own middle, in the hull's frame. */
  at: V3;
  /** The turret's frame in the hull's: +Y straight out of the hull, +Z the bearing it calls ahead. `ON_TOP` and `UNDER` are the two plain ones. */
  turn: Q4;
  /** The least and the greatest angle over the hull (degrees), and how fast it goes round (degrees a second). */
  lowDeg: number;
  highDeg: number;
  slewDeg: number;
  /** Where it must lift over something on the hull (a bridge, a fin): each a bearing and a width, and how much higher (degrees). */
  lifts?: readonly { at: number; wide: number; by: number }[];
}
export const ON_TOP: Q4 = { x: 0, y: 0, z: 0, w: 1 };
export const UNDER: Q4 = { x: 0, y: 0, z: 1, w: 0 };
export const TURRET_MOUNT = { lowDeg: -6, highDeg: 84, slewDeg: 200 };

export interface Turret {
  /** Where its gunner points, held in the world; the view's up; and where the gun has got to. */
  aim: V3;
  up: V3;
  gun: V3;
  /** The gun's bearing and angle in the turret's own frame. */
  az: number;
  el: number;
  /** 1 while it is stopped at the edge of its reach, dying away after. */
  edge: number;
  /** The turret's frame and its middle in the world, as of the last step. */
  base: Q4;
  pivot: V3;
  /** The hull's turn at the last step. */
  hull: Q4;
  placed: boolean;
}

const RAD = Math.PI / 180;
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const set = (o: V3, x: number, y: number, z: number): V3 => {
  o.x = x;
  o.y = y;
  o.z = z;
  return o;
};
const unit = (o: V3): V3 => {
  const n = Math.hypot(o.x, o.y, o.z) || 1;
  return set(o, o.x / n, o.y / n, o.z / n);
};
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
  const tx = 2 * (qy * v.z - qz * v.y);
  const ty = 2 * (qz * v.x - qx * v.z);
  const tz = 2 * (qx * v.y - qy * v.x);
  return set(o, v.x + q.w * tx + qy * tz - qz * ty, v.y + q.w * ty + qz * tx - qx * tz, v.z + q.w * tz + qx * ty - qy * tx);
}
/** `v` turned about the unit `k` by `a`, in place. */
function about(v: V3, k: V3, a: number): V3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const d = dot(k, v) * (1 - c);
  return unit(set(v, v.x * c + (k.y * v.z - k.z * v.y) * s + k.x * d, v.y * c + (k.z * v.x - k.x * v.z) * s + k.y * d, v.z * c + (k.x * v.y - k.y * v.x) * s + k.z * d));
}
const t1: V3 = { x: 0, y: 0, z: 0 };
const t2: V3 = { x: 0, y: 0, z: 0 };
const t3: V3 = { x: 0, y: 0, z: 0 };
const turned: Q4 = { x: 0, y: 0, z: 0, w: 1 };
const inv: Q4 = { x: 0, y: 0, z: 0, w: 1 };
const Y: V3 = { x: 0, y: 1, z: 0 };

export const newTurret = (): Turret => ({
  aim: { x: 0, y: 0, z: 1 }, up: { x: 0, y: 1, z: 0 }, gun: { x: 0, y: 0, z: 1 }, az: 0, el: 0, edge: 0,
  base: { x: 0, y: 0, z: 0, w: 1 }, pivot: { x: 0, y: 0, z: 0 }, hull: { x: 0, y: 0, z: 0, w: 1 }, placed: false,
});

/** The least angle (rad) the gun can go to at a bearing. */
export function leastAt(m: TurretMount, az: number): number {
  let d = m.lowDeg;
  if (m.lifts) for (const l of m.lifts) d += l.by * Math.exp(-((wrap(az - l.at * RAD) / (l.wide * RAD)) ** 2));
  return d * RAD;
}

/** Whether the gun can be pointed a way out in the world, give or take `slack` (rad). */
export function reaches(t: Turret, m: TurretMount, way: V3, slack = 0): boolean {
  const l = spin(t.base, way, t1, true);
  const el = Math.asin(clamp(l.y / (Math.hypot(l.x, l.y, l.z) || 1), -1, 1));
  return el > leastAt(m, Math.atan2(l.x, l.z)) - slack && el < m.highDeg * RAD + slack;
}

/** The gunner's mouse, in radians across their view: to the right, and down. */
export function turnAim(t: Turret, right: number, down: number): void {
  const a = t.aim;
  const u = t.up;
  unit(set(t2, u.y * a.z - u.z * a.y, u.z * a.x - u.x * a.z, u.x * a.y - u.y * a.x));
  about(a, u, -right);
  about(a, t2, down);
}

/**
 * One step, after the hull has moved to `pos` and `q`. `withShip` turns the aim with the ship instead of holding it on the world
 * (the other way of having it, for whoever wants to feel the difference).
 */
export function stepTurret(t: Turret, m: TurretMount, pos: V3, q: Q4, dt: number, withShip = false): void {
  if (!t.placed) {
    Object.assign(t.hull, q);
    mul(q, m.turn, t.base);
    spin(t.base, unit(set(t.aim, 0, 0.15, 1)), t.aim);
    spin(t.base, Y, t.up);
    t.placed = true;
  }
  inv.x = -t.hull.x;
  inv.y = -t.hull.y;
  inv.z = -t.hull.z;
  inv.w = t.hull.w;
  mul(q, inv, turned);
  t.hull.x = q.x;
  t.hull.y = q.y;
  t.hull.z = q.z;
  t.hull.w = q.w;
  mul(q, m.turn, t.base);
  spin(q, m.at, t.pivot);
  set(t.pivot, t.pivot.x + pos.x, t.pivot.y + pos.y, t.pivot.z + pos.z);
  if (withShip) spin(turned, t.aim, t.aim);
  spin(turned, t.up, t.up);
  // Its limits.
  const l = spin(t.base, t.aim, t1, true);
  const az = Math.atan2(l.x, l.z);
  const el = Math.asin(clamp(l.y, -1, 1));
  const at = clamp(el, leastAt(m, az), m.highDeg * RAD);
  t.edge = Math.max(0, t.edge - dt * 3);
  if (at !== el) {
    t.edge = 1;
    spin(t.base, set(t1, Math.sin(az) * Math.cos(at), Math.sin(at), Math.cos(az) * Math.cos(at)), t.aim);
  }
  // The gun goes after the aim as fast as it can.
  const most = m.slewDeg * RAD * dt;
  const wide = most / Math.max(0.12, Math.cos(at));
  const k = 1 - Math.exp(-dt / 0.03);
  t.az = wrap(t.az + clamp(wrap(az - t.az) * k, -wide, wide));
  t.el += clamp((at - t.el) * k, -most, most);
  spin(t.base, set(t1, Math.sin(t.az) * Math.cos(t.el), Math.sin(t.el), Math.cos(t.az) * Math.cos(t.el)), t.gun);
  // Up is the turret's own, but for aiming nearly straight out of it, where that would spin the view.
  const out = spin(t.base, Y, t3);
  const d = dot(out, t.aim);
  set(t2, out.x - t.aim.x * d, out.y - t.aim.y * d, out.z - t.aim.z * d);
  const s = Math.hypot(t2.x, t2.y, t2.z);
  const e = dot(t.up, t.aim);
  set(t.up, t.up.x - t.aim.x * e, t.up.y - t.aim.y * e, t.up.z - t.aim.z * e);
  if (s > 1e-3) {
    const w = s >= 0.5 ? 1 : 1 - Math.exp((-dt * 30 * (s / 0.5) ** 2) / Math.max(0.02, 1 - s / 0.5));
    set(t.up, t.up.x + (t2.x / s - t.up.x) * w, t.up.y + (t2.y / s - t.up.y) * w, t.up.z + (t2.z / s - t.up.z) * w);
  }
  unit(t.up);
}

// ------------------------------------------------------------------------------------------------ a gunner who isn't a player

/**
 * `late` is how old what they act on is (s), `hand` how quickly they close on it (1/s), `shakyDeg` the wander of the hand,
 * `guess` how far out their lead can be (a share), `notice` how long to take up a new target (s), `closeDeg` how near they think
 * is good enough to shoot, `topDeg` the fastest their hand goes (a second), `match` how well it keeps pace with a mover.
 */
export interface GunnerSkill { late: number; hand: number; shakyDeg: number; guess: number; notice: number; closeDeg: number; topDeg: number; match: number }
export const GUNNERS: Record<'rookie' | 'good' | 'ace', GunnerSkill> = {
  rookie: { late: 0.26, hand: 3, shakyDeg: 1.1, guess: 0.16, notice: 0.9, closeDeg: 3, topDeg: 130, match: 0.72 },
  good: { late: 0.19, hand: 4.5, shakyDeg: 0.55, guess: 0.06, notice: 0.45, closeDeg: 1.9, topDeg: 190, match: 0.94 },
  ace: { late: 0.16, hand: 5.6, shakyDeg: 0.32, guess: 0.03, notice: 0.28, closeDeg: 1.5, topDeg: 230, match: 1 },
};
/** What a gunner sees of a ship: its middle (`Vehicle.middle`; `pos` is a hull's underside), its velocity (`Vehicle.going`) and how that is changing, and which way it is pointed. */
export interface Seen { pos: V3; vel: V3; acc: V3; nose: V3 }
const KEPT = 64;
export interface Gunner {
  /** Who they are on: an index into what they were given, kept by the thing itself. */
  on: unknown;
  take: number;
  think: number;
  burst: number;
  rest: number;
  guess: number;
  shakeX: number;
  shakeY: number;
  goX: number;
  goY: number;
  paceX: number;
  paceY: number;
  paceZ: number;
  clock: number;
  /** The last moments of what they saw, oldest over-written: time, x, y, z. */
  past: Float64Array;
  head: number;
  count: number;
}
export const newGunner = (): Gunner => ({ on: null, take: 0, think: 0, burst: 0, rest: 0, guess: 1, shakeX: 0, shakeY: 0, goX: 0, goY: 0, paceX: 0, paceY: 0, paceZ: 0, clock: 0, past: new Float64Array(KEPT * 4), head: 0, count: 0 });
const bell = (r: () => number): number => (r() + r() + r() - 1.5) * 1.63;
const g1: V3 = { x: 0, y: 0, z: 0 };
const g2: V3 = { x: 0, y: 0, z: 0 };
const left: V3 = { x: 1, y: 0, z: 0 };

/**
 * One step of a gunner's hands on `t`, before `stepTurret`: picks who to fight from `who` (one another gunner has, `theirs`, is
 * left to them where there is another), follows a little late and a little shakily, and answers whether the trigger is held, in
 * bursts. `own` is the ship's velocity, `bolt` the gun's speed (m/s) and `range` how far it reaches (m). `r` is 0 to 1, by chance.
 */
export function stepGunner(g: Gunner, skill: GunnerSkill, t: Turret, m: TurretMount, who: readonly Seen[], theirs: unknown, own: V3, bolt: number, range: number, dt: number, r: () => number): boolean {
  g.clock += dt;
  g.think -= dt;
  if (g.on !== null && !who.includes(g.on as Seen)) {
    g.on = null;
    g.think = Math.min(g.think, 0.25 + r() * 0.4);
  }
  if (g.think <= 0) {
    g.think = 0.35 + r() * 0.3;
    let best: Seen | null = null;
    let low = Infinity;
    for (const s of who) {
      set(g1, s.pos.x - t.pivot.x, s.pos.y - t.pivot.y, s.pos.z - t.pivot.z);
      const far = Math.hypot(g1.x, g1.y, g1.z);
      if (far > range * 1.75 || far < 1e-3 || !reaches(t, m, g1, s === g.on ? 0.12 : 0)) continue;
      unit(g1);
      const off = Math.acos(clamp(dot(g1, t.aim), -1, 1)) / RAD;
      // Near, near where they are looking, and coming at them, all count; so does staying on the one they have.
      const cost = far / (range * 0.75) + off / 65 - (dot(s.nose, g1) < -0.85 ? 0.7 : 0) + (s === theirs ? 0.5 : 0) - (s === g.on ? 0.6 : 0);
      if (cost < low) {
        low = cost;
        best = s;
      }
    }
    if (best !== g.on) {
      g.on = best;
      g.take = skill.notice * (0.8 + r() * 0.7);
      g.count = 0;
      g.guess = 1 + bell(r) * skill.guess;
      g.burst = 0;
    } else if (r() < 0.3) g.guess = 1 + bell(r) * skill.guess;
  }
  const wander = skill.shakyDeg * RAD * Math.sqrt(dt) * 2.1;
  g.shakeX += (-g.shakeX / 0.35) * dt + bell(r) * wander;
  g.shakeY += (-g.shakeY / 0.35) * dt + bell(r) * wander;
  unit(set(left, t.up.y * t.aim.z - t.up.z * t.aim.y, t.up.z * t.aim.x - t.up.x * t.aim.z, t.up.x * t.aim.y - t.up.y * t.aim.x));
  let ex = 0;
  let ey = 0;
  let px = 0;
  let py = 0;
  let far = Infinity;
  let sure = false;
  const s = g.on as Seen | null;
  if (s) {
    g.take -= dt;
    set(g1, s.pos.x - t.pivot.x, s.pos.y - t.pivot.y, s.pos.z - t.pivot.z);
    far = Math.hypot(g1.x, g1.y, g1.z);
    leadTurning(g1, s.vel, s.acc, own, bolt, 0.75, g2);
    // Their own idea of the lead: a share too much of it, or too little.
    unit(set(g2, g1.x + (g2.x - g1.x) * g.guess, g1.y + (g2.y - g1.y) * g.guess, g1.z + (g2.z - g1.z) * g.guess));
    g.head = (g.head + 1) % KEPT;
    g.past[g.head * 4] = g.clock;
    g.past[g.head * 4 + 1] = g2.x;
    g.past[g.head * 4 + 2] = g2.y;
    g.past[g.head * 4 + 3] = g2.z;
    g.count = Math.min(KEPT, g.count + 1);
    if (g.take <= 0) {
      // What they saw `late` ago, and a little before that, for the pace of it.
      const a = ago(g, skill.late);
      const b = ago(g, skill.late + 0.1);
      const gap = g.past[a] - g.past[b];
      const k = 1 - Math.exp(-dt / 0.1);
      if (gap > 0.03) {
        g.paceX += ((g.past[a + 1] - g.past[b + 1]) / gap - g.paceX) * k;
        g.paceY += ((g.past[a + 2] - g.past[b + 2]) / gap - g.paceY) * k;
        g.paceZ += ((g.past[a + 3] - g.past[b + 3]) / gap - g.paceZ) * k;
      } else g.paceX = g.paceY = g.paceZ = 0;
      set(g2, g.paceX, g.paceY, g.paceZ);
      px = -dot(g2, left) * skill.match;
      py = dot(g2, t.up) * skill.match;
      const on = skill.late * skill.match;
      unit(set(g1, g.past[a + 1] + g.paceX * on, g.past[a + 2] + g.paceY * on, g.past[a + 3] + g.paceZ * on));
      ex = Math.atan2(-dot(g1, left), dot(g1, t.aim)) + g.shakeX;
      ey = Math.asin(clamp(dot(g1, t.up), -1, 1)) + g.shakeY;
      sure = true;
    }
  }
  let wx = ex * skill.hand + px;
  let wy = ey * skill.hand + py;
  const n = Math.hypot(wx, wy);
  const top = skill.topDeg * RAD;
  if (n > top) {
    wx *= top / n;
    wy *= top / n;
  }
  const k = 1 - Math.exp(-dt / 0.07);
  g.goX += (wx - g.goX) * k;
  g.goY += (wy - g.goY) * k;
  turnAim(t, g.goX * dt, -g.goY * dt);
  // Bursts, when it looks good to them.
  g.rest -= dt;
  const good = sure && Math.hypot(ex, ey) < skill.closeDeg * RAD * (g.burst > 0 ? 1.7 : 1) && far < range * 0.96 && t.edge < 0.9;
  if (good && g.burst <= 0 && g.rest <= 0) g.burst = 0.45 + r();
  if (g.burst <= 0) return false;
  g.burst -= dt;
  if (!good && r() < dt * 4) g.burst = 0;
  if (g.burst <= 0) g.rest = 0.18 + r() * 0.5;
  return true;
}
/** Where in `past` the sight of `late` seconds ago stands, or the oldest there is. */
function ago(g: Gunner, late: number): number {
  let at = g.head;
  for (let k = 1; k < g.count; k++) {
    if (g.clock - g.past[at * 4] >= late) break;
    at = (at + KEPT - 1) % KEPT;
  }
  return at * 4;
}

/**
 * How a pilot who flies for the guns tips the ship, -1..1 (right over nought), to open a shot for a gunner: when what is at
 * `way` from the ship is low over the turret's own rim. Add it to the lean (`FlightInput.bank`).
 */
export function tipFor(t: Turret, way: V3, hullLeft: V3): number {
  const l = spin(t.base, way, t1, true);
  const n = Math.hypot(l.x, l.y, l.z) || 1;
  const el = Math.asin(clamp(l.y / n, -1, 1)) / RAD;
  const out = spin(t.base, Y, t3);
  const over = spin(t.hull, Y, t2);
  return clamp((15 - el) / 15, 0, 1) * clamp((-dot(way, hullLeft) / n) * 2, -1, 1) * (dot(out, over) < 0 ? -1 : 1);
}
