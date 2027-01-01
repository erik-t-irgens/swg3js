// How a pod, a racing bike or a speeder is held off the ground: its height, its tilt, the walls beside it, its falls and
// its landings, on any ground and not only a track's. It stands where the race drive's height plan, its pose from the
// ground and its strike sweep do, and where the hover springs do for a speeder off the track.
//
// Three rules, each from something real:
// - the hull is held off the ground by a push of a limited strength (`lift`), never moved to a height. A rise ahead is
//   met by climbing early and gently enough to clear it, as terrain-following radar flies a jet over hills;
// - what is under it is read over a length of ground and not at a point, and the hull's own weight smooths the rest, so
//   it rides over ruts and stones as a long-travel truck does, a little higher the rougher they are;
// - ground too steep to climb is a wall and not a floor. It never lifts the hull. Where it stands and how near is handed on
//   (`near`), for `grindModel.ts` to slide the hull along.
//
// Off an edge it falls as anything thrown would. The cushion takes hold late and hard, so a fall ends in a thump
// (`thump`), and what it hasn't the strength for is a landing on the ground itself (`landed`), both measured against the
// slope it comes down on, so the far side of a dune is kinder than the flat.
//
// Senses are the race drive's: heading 0 is +Z and grows toward +X (the hull's left). Pitch is nose up, roll is left side
// up, both in radians. `low` is the hull's flat underside at its middle.
//
// Pure: no three, no rapier, no DOM. `stepRide` allocates nothing.

/** The feel, over every vehicle at once. */
export const RIDE_TUNE = {
  gravity: 20,
  /** 0 rises late and hard for what is ahead, 1 early and gently. */
  soft: 0.5,
  /** The length of ground read as one, over the hull's own. More rides straighter over bumps. */
  smooth: 1,
  /** How quickly the hull tips with the ground: under 1 is lazier. */
  tip: 1,
  /** The steepest ground it climbs, as rise over run. Steeper, and taller than a ledge, is a wall. */
  climb: 1.75,
  /** The tallest ledge it hops, over each vehicle's own. */
  ledge: 1,
  /** The cushion's strength against a fall. */
  catch: 1,
  /** How far ahead it reads (seconds). */
  look: 0.9,
};
export type RideTune = typeof RIDE_TUNE;

/** What a vehicle's cushion can do. Metres, seconds, m/s and m/s2. */
export interface Cushion {
  length: number;
  half: number;
  /** Half its width at the tail, where that's less (a pod's cockpit behind its engines). */
  tail?: number;
  ride: number;
  /** The most it pushes up to climb, the most it pushes to stop a fall, and how far over its ride it still has hold of the ground. */
  lift: number;
  brace: number;
  catch: number;
  /** The tallest ledge it hops. */
  ledge: number;
  /** How quickly it settles to its height, and tips and rolls (rad/s). */
  settle: number;
  tip: number;
  /** From how far off it feels a wall. */
  feel: number;
  /** Where it feels for walls, each a place on the hull and the way out from there: left, forward, then the way's left and forward. */
  points: readonly (readonly [number, number, number, number])[];
  /** Landing faster than `hurt` costs hull, faster than `wreck` is the end of it. */
  hurt: number;
  wreck: number;
}
export const CUSHIONS: Record<'pod' | 'bike' | 'car', Omit<Cushion, 'length' | 'half' | 'ride' | 'points'>> = {
  pod: { lift: 62, brace: 112, catch: 3, ledge: 3.4, settle: 4.2, tip: 5, feel: 3, hurt: 12, wreck: 34 },
  bike: { lift: 58, brace: 104, catch: 2.1, ledge: 2.2, settle: 6, tip: 8, feel: 1.6, hurt: 11, wreck: 31 },
  car: { lift: 50, brace: 92, catch: 1.9, ledge: 1.8, settle: 5, tip: 6.5, feel: 1.6, hurt: 10, wreck: 29 },
};
/** The feelers of a plain hull: its corners and its sides' middles, then its nose and its tail. */
export function boxPoints(length: number, half: number): [number, number, number, number][] {
  const L = length / 2;
  const out: [number, number, number, number][] = [];
  for (const a of [-L, 0, L]) for (const b of [half, -half]) out.push([b, a, Math.sign(b), 0]);
  out.push([0, L, 0, 1], [0, -L, 0, -1]);
  return out;
}
/** The most walls one step hands on. */
export const NEAR_MOST = 24;

export interface RideInput {
  x: number;
  z: number;
  heading: number;
  /** The way it goes (a unit vector) and how fast (m/s, below 0 in reverse). */
  ux: number;
  uz: number;
  speed: number;
  /** The nose held up to break a fall, 0..1. */
  flare: number;
}
/** The highest of the ground and the water at a point. */
export type Ground = (x: number, z: number) => number;

/** Points read along the way it goes. */
export const RIDE_READS = 20;
export interface RideState {
  low: number;
  vy: number;
  pitch: number;
  pitchRate: number;
  roll: number;
  rollRate: number;
  /** Nothing under it that the cushion can push on. */
  air: boolean;
  /** The ground under its middle, and how far it rides over its usual height for rough ground. */
  under: number;
  rough: number;
  /** The slope it rides along the way it goes, smoothed (rise over run): what pulls on its speed. */
  slope: number;
  /** The speed it met the ground at, this step alone (m/s). 0 for no touch. */
  landed: number;
  /** How fast it was falling onto the ground there as the cushion took hold of it, this step alone (m/s): the thump. 0 for none. */
  thump: number;
  /** The walls about it: `nears` of them, five numbers each (`NEAR`), for `grindModel.ts`. */
  nears: number;
  near: Float64Array;
  /** Seconds to a wall straight ahead, Infinity for none in reach, and its height. */
  ahead: number;
  aheadTall: number;
  /** Working room: whether it's falling (1) or being caught (2), and the reads. */
  fall: number;
  g: Float64Array;
  d: Float64Array;
  side: Float64Array;
}
/** A near wall's numbers: the gap to it (below 0 inside it), its way out in the world's x and z, and where on the hull it is, left and forward. */
export const NEAR = 5;
export function newRide(low = 0): RideState {
  return { low, vy: 0, pitch: 0, pitchRate: 0, roll: 0, rollRate: 0, air: false, under: low, rough: 0, slope: 0, landed: 0, thump: 0, nears: 0, near: new Float64Array(NEAR_MOST * NEAR), ahead: Infinity, aheadTall: 0, fall: 0, g: new Float64Array(RIDE_READS + 4), d: new Float64Array(RIDE_READS + 4), side: new Float64Array(9) };
}
/** Put on its cushion over the ground here, with no speed up or down. */
export function placeRide(s: RideState, c: Cushion, ground: Ground, x: number, z: number): void {
  const g = ground(x, z);
  s.low = g + c.ride; s.under = g; s.vy = s.pitch = s.pitchRate = s.roll = s.rollRate = s.rough = s.slope = s.landed = s.thump = s.nears = s.fall = 0; s.air = false;
}

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const ramp = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** How much of a rise counts as floor. All of one it can climb or hop, less of one a little too tall, none of a wall. */
function floorOf(from: number, g: number, run: number, ledge: number, t: RideTune): number {
  const rise = g - from;
  const can = Math.max(ledge, run * t.climb);
  if (rise <= can) return rise < -can ? from - can : g;
  return from + can * (1 - ramp(can, can * 1.5, rise));
}

/**
 * The ground at a place on the hull's edge as floor (`floorOf`), but for the face of a wall, which is none however little of it
 * the hull has reached: read again a step in, along `ox, oz`, the way out to the edge.
 */
function standing(from: number, x: number, z: number, ox: number, oz: number, run: number, ledge: number, ground: Ground, t: RideTune): number {
  const g = ground(x, z);
  if (g - from > 0.3) {
    const back = ground(x - ox * 0.8, z - oz * 0.8);
    if (g - back > 0.8 * t.climb * 1.2) return Math.min(floorOf(from, back, run, ledge, t), from + 0.8 * t.climb);
  }
  return floorOf(from, g, run, ledge, t);
}

/** What a landing at `speed` costs: 0 nothing, 1 the whole of the hull. */
export function landingCost(c: Cushion, speed: number): number {
  return speed <= c.hurt ? 0 : Math.min(1, ((speed - c.hurt) / (c.wreck - c.hurt)) ** 1.3);
}

/** What a slope does to the speed: how much of it is over the ground (the rest is up or down), and what a steep climb takes off it (m/s2). */
export function onSlope(s: RideState): number {
  return 1 / Math.sqrt(1 + s.slope * s.slope);
}
export function climbDrag(s: RideState): number {
  return s.slope > 0.3 ? 32 * (s.slope - 0.3) : 0;
}

export function stepRide(s: RideState, c: Cushion, i: RideInput, ground: Ground, dt: number, t: RideTune = RIDE_TUNE): void {
  const v = Math.abs(i.speed);
  const back = i.speed < -0.5 ? -1 : 1;
  const ux = i.ux * back, uz = i.uz * back;
  const nx = Math.sin(i.heading), nz = Math.cos(i.heading);
  // To the hull's left.
  const lx = nz, lz = -nx;
  const L = c.length / 2, W = c.half;
  const ledge = c.ledge * t.ledge;
  const G = t.gravity * (1 - 0.15 * i.flare);
  const grab = c.catch * (1 + 0.5 * i.flare);

  // 1. The ground along the way it goes, from the tail to `look` seconds past the nose.
  const g0 = ground(i.x, i.z);
  const end = L + Math.max(ledge * 2.5, v * t.look);
  const n = RIDE_READS;
  const ds = (end + L) / (n - 1);
  const gs = s.g, at = s.d;
  let mid = 0;
  for (let k = 0; k < n; k++) {
    at[k] = -L + k * ds;
    gs[k] = ground(i.x + ux * at[k], i.z + uz * at[k]);
    if (Math.abs(at[k]) < Math.abs(at[mid])) mid = k;
  }
  // Back from the middle, then ahead of it: a step too steep and too tall is a wall, and nothing past it is read.
  // (Behind it only a slope counts: the lip it has just gone over is no part of what it's coming down to.)
  let last = g0;
  for (let k = mid; k >= 0; k--) last = gs[k] = floorOf(last, gs[k], Math.max(0.5, Math.abs(at[k] - (k < mid ? at[k + 1] : 0))), k < mid ? 0.3 : ledge, t);
  s.ahead = Infinity; s.aheadTall = 0;
  let face = 0, foot = mid + 1, stop = n, wallD = Infinity;
  const wide0 = Math.max(0.8, W * 0.6);
  for (let k = mid + 1; k < n; k++) {
    const rise = gs[k] - gs[k - 1];
    // A cliff met at a shallow angle is a gentle ramp along the way it goes, so it's judged across as well.
    const px = i.x + ux * at[k], pz = i.z + uz * at[k];
    const cross = (ground(px + uz * wide0, pz - ux * wide0) - ground(px - uz * wide0, pz + ux * wide0)) / (2 * wide0);
    const steep = Math.sqrt(cross * cross + (rise / ds) * (rise / ds));
    if (Math.abs(cross) > 0.3 && steep > t.climb) {
      const q = (ledge * 1.2) / steep, up = rise / ds;
      const tall = ground(px + (uz * cross + ux * up) * q, pz + (-ux * cross + uz * up) * q) - gs[k];
      if (tall > ledge * 0.8) { stop = k; wallD = at[k - 1]; s.ahead = Math.max(0, at[k] - L) / Math.max(1, v); s.aheadTall = tall; break; }
    }
    if (rise > Math.min(ledge, ds * t.climb) * 0.8) {
      // Something steep between two reads: looked at closer, for how tall its steepest part stands.
      const e = ds / 4;
      let was = gs[k - 1];
      for (let q = 1; q <= 4; q++) {
        const d = at[k - 1] + e * q;
        const g = q === 4 ? gs[k] : ground(i.x + ux * d, i.z + uz * d);
        if (g - was > e * t.climb) {
          if (face === 0) foot = k;
          face += g - was;
        } else face = 0;
        was = g;
        if (face > ledge) { stop = foot; wallD = at[foot - 1]; s.ahead = Math.max(0, d - L) / Math.max(1, v); s.aheadTall = face; break; }
      }
      if (stop < n) break;
    } else face = 0;
  }
  for (let k = stop; k < n; k++) gs[k] = gs[stop - 1];

  // 2. The two sides, at the tail, the middle and the nose.
  let sum = 0;
  for (let k = 0; k < 6; k++) {
    const a = ((k >> 1) - 1) * L * 0.9, w = k < 2 ? (c.tail ?? W) : W, b = k & 1 ? w : -w;
    // (A nose already against a wall reads the ground at its foot.)
    const row = k >> 1 === 1 ? g0 : a > 0 && wallD < a + 1 ? gs[stop - 1] : standing(g0, i.x + nx * a, i.z + nz * a, a > 0 ? nx : -nx, a > 0 ? nz : -nz, L, a > 0 ? ledge : 0.3, ground, t);
    const g = standing(row, i.x + nx * a + lx * b, i.z + nz * a + lz * b, b > 0 ? lx : -lx, b > 0 ? lz : -lz, w, ledge * 0.4, ground, t);
    s.side[k] = g;
    s.side[6 + (k >> 1)] = row;
    sum += ((k & 1 ? g : -g) * W) / w;
  }

  // 3. The line it rides: the ground averaged over a length that grows with speed, a little ahead of it, and never lower
  // than a fall could take it, so it flies off an edge level and not nose down before it.
  const lag = 0.8 / c.settle;
  const lead = v * lag * 0.55;
  const wide = Math.max(0.8 * c.length, c.length * 0.5 + v * 0.17) * t.smooth + ds;
  let w0 = 0, w1 = 0, w2 = 0, m0 = 0, m1 = 0;
  // (Where the ground drops away faster than anything falls, the fall itself, level from the last of the ground.)
  let hold0 = gs[mid], drop = 0;
  for (let k = 0; k < n; k++) {
    let g = gs[k];
    if (k > mid) {
      const time = ds / Math.max(1, v), fall = hold0 + drop * time - 0.5 * G * time * time;
      if (g < fall) { g = fall; drop -= G * time; } else drop = Math.min(0, (g - hold0) / time);
      hold0 = g;
    }
    const u = (at[k] - lead) / wide;
    if (Math.abs(u) >= 1) continue;
    const w = (1 - u * u) ** 2;
    w0 += w; w1 += w * at[k]; w2 += w * at[k] * at[k]; m0 += w * g; m1 += w * g * at[k];
  }
  const mean = m0 / w0, centre = w1 / w0;
  const slope = (m1 - m0 * centre) / Math.max(1e-6, w2 - w1 * centre);
  const line = mean + slope * -centre;
  const rate = slope * v;
  s.slope = s.air ? 0 : slope * back;

  // The highest of the ground under it, reckoned at its middle: the hull is tipped much as the ground is, so a slope's
  // upper end stands no nearer to it than its lower.
  const lean = clamp(Math.tan(s.pitch), slope * back - 0.15, slope * back + 0.15), tilt = clamp(Math.tan(s.roll), -0.5, 0.5);
  let peak = g0, high = g0;
  for (let k = 0; k < 6; k++) {
    const a = ((k >> 1) - 1) * L * 0.9 * lean;
    const top = Math.max(s.side[k] - a - (k & 1 ? 1 : -1) * (k < 2 ? (c.tail ?? W) : W) * tilt, s.side[6 + (k >> 1)] - a);
    if (top > peak) peak = top;
    // (The lip its tail has yet to clear is nothing to rise for.)
    if (k > 1 && top > high) high = top;
  }

  // 4. The height it wants. Rough ground lifts it a little and lets it down slowly, so it isn't bounced by each bump.
  for (let k = mid; k < stop && at[k] < L + v * 0.12; k++) high = Math.max(high, gs[k] - slope * at[k]);
  const need = clamp(high - line - c.ride * 0.6, 0, ledge);
  s.rough += (need - s.rough) * Math.min(1, dt / (need > s.rough ? 0.12 : 0.9));
  // (Where it will be a moment on: the push takes that long to come.)
  const gap = line + c.ride + s.rough - s.low - (s.vy - rate) * 0.07;
  // As fast toward it as gravity, or half the push it climbs with, can stop it again.
  let want = rate + (gap > 0 ? Math.min(c.settle * gap, Math.sqrt(2 * G * gap) * 0.6) : -Math.min(c.settle * -gap, Math.sqrt(Math.max(1, c.lift - G) * -gap)));
  // And over anything ahead: the climb that just clears it, started early for a soft ride and late for a hard one.
  // (Reckoned from the slope it's already on, which carries it up by itself.)
  const ease = 26 * (1 - t.soft);
  for (let k = mid + 1; k < stop; k++) {
    const time = (at[k] - L) / Math.max(4, v);
    if (time <= 0.03) continue;
    const climb = rate + (gs[k] - slope * at[k] + c.ride * 0.45 - s.low) / time - 0.5 * ease * time;
    if (climb > want) want = climb;
  }

  // 5. The push. All of it near the ground, none past the cushion's reach.
  const off = s.low - peak;
  const hold = 1 - ramp(c.ride + grab * 0.7, c.ride + grab, off);
  // How fast it's coming down onto the ground it will meet next.
  const next = Math.min(stop - 1, mid + 2);
  const fell = clamp((gs[next] - gs[mid]) / Math.max(1e-6, at[next] - at[mid]), -t.climb, t.climb) * v - s.vy;
  s.air = off > c.ride + s.rough + grab * 0.85;
  s.thump = 0;
  if (s.air && s.fall === 0) s.fall = 1;
  let a = clamp((want - s.vy) / 0.08, -G - 6 * hold, (c.lift - G) * hold - G * (1 - hold));
  // A fall is let run on until only a hard push will stop it, and the hull sinks into its cushion at the end of it.
  if (s.fall > 0) {
    const brace = c.brace * t.catch * (1 + 0.25 * i.flare);
    const need = fell > 0 ? (fell * fell) / (2 * Math.max(0.1, off - c.ride * 0.45)) : 0;
    if (s.fall === 1 && off < c.ride + grab && need > brace * 0.78 - G) { s.fall = 2; s.thump = fell; }
    if (off < c.ride * 1.2 && fell < 1.5) s.fall = 0;
    else a = s.fall === 2 ? (fell > 1 ? Math.min(brace - G, need) * hold - G * (1 - hold) : a) : -G;
    if (s.fall === 2 && fell < 1) s.fall = 0;
  }
  s.vy = Math.max(-140, s.vy + a * dt);
  s.low += s.vy * dt;

  // 6. The ground met.
  s.landed = 0;
  const under = peak + 0.06;
  if (s.low < under) {
    // (The slope right under it. Ahead may be the foot of a wall.)
    const here = clamp((gs[Math.min(stop - 1, mid + 1)] - gs[Math.max(0, mid - 1)]) / ((Math.min(stop - 1, mid + 1) - Math.max(0, mid - 1)) * ds), -t.climb, t.climb);
    // (A lip clipped is a knock, not a ramp: no steeper than the ground about it.)
    const rise = Math.min(here, Math.max(0, slope) * 1.2 + 0.03) * v;
    const closing = (rise - s.vy) / Math.sqrt(1 + here * here);
    if (closing > 0) {
      s.landed = closing;
      s.vy = rise + Math.min(2.5, closing * 0.1);
    }
    s.low = Math.min(under, s.low + Math.max(14, v * 0.5) * dt);
  }
  s.under = g0;

  // 7. Its tilt: the smoothed ground's when slow, its own path's when fast, taken up with the hull's weight.
  const path = Math.atan2(s.vy, Math.max(6, v));
  const fast = ramp(6, 30, v);
  let pitch = s.air ? clamp(path * 0.75 + 0.3 * i.flare, -0.6, 0.45) : clamp(Math.atan(slope) * (1 - 0.6 * fast) + path * 0.6 * fast, -0.6, 0.6) + 0.1 * i.flare;
  if (back < 0) pitch = -pitch;
  const roll = s.air ? 0 : clamp(Math.atan(sum / 3 / (2 * W)), -0.55, 0.55);
  const wp = c.tip * t.tip * (s.air ? 0.45 : 1), wr = c.tip * t.tip * (s.air ? 0.4 : 0.85);
  s.pitchRate += (wp * wp * (pitch - s.pitch) - 2 * wp * s.pitchRate) * dt;
  s.pitch += s.pitchRate * dt;
  s.rollRate += (wr * wr * (roll - s.roll) - 2 * wr * s.rollRate) * dt;
  s.roll += s.rollRate * dt;

  walls(s, c, i, ground, nx, nz, lx, lz, ledge, lean, t);
}

/** The steep ground about the hull, from each of its feelers: how far off it stands, and its way out. */
function walls(s: RideState, c: Cushion, i: RideInput, ground: Ground, nx: number, nz: number, lx: number, lz: number, ledge: number, lean: number, t: RideTune): void {
  s.nears = 0;
  for (const p of c.points) {
    if (s.nears >= NEAR_MOST) return;
    const ox = lx * p[2] + nx * p[3], oz = lz * p[2] + nz * p[3];
    const px = i.x + lx * p[0] + nx * p[1], pz = i.z + lz * p[0] + nz * p[1];
    // What its underside passes over is no wall to it.
    const top = s.low + p[1] * lean + ledge * 0.35;
    const far = ground(px + ox * c.feel, pz + oz * c.feel);
    if (far < top) continue;
    // Where it stands: halved in on, from well inside the hull outward.
    let near = -Math.max(1, Math.abs(p[2]) * c.half + Math.abs(p[3]) * c.length * 0.5), out = c.feel;
    const base = ground(px + ox * near, pz + oz * near);
    if (far - base < ledge && ground(px + ox * (c.feel + ledge), pz + oz * (c.feel + ledge)) - base < ledge) continue;
    for (let q = 0; q < 7; q++) {
      const d = (near + out) / 2;
      if (ground(px + ox * d, pz + oz * d) > top) out = d; else near = d;
    }
    const e = 0.8, wx = px + ox * out, wz = pz + oz * out;
    let gx = (ground(wx - e, wz) - ground(wx + e, wz)) / (2 * e), gz = (ground(wx, wz - e) - ground(wx, wz + e)) / (2 * e);
    const steep = Math.sqrt(gx * gx + gz * gz);
    // Ground it can climb is no wall either.
    if (steep < t.climb) continue;
    gx /= steep; gz /= steep;
    const square = -(gx * ox + gz * oz);
    if (square < 0.15) continue;
    const k = s.nears++ * NEAR;
    s.near[k] = out * square; s.near[k + 1] = gx; s.near[k + 2] = gz; s.near[k + 3] = p[0]; s.near[k + 4] = p[1];
  }
}
