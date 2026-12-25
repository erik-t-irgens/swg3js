// Where a machine's engines are, how wide, and which way they blow: one row a nozzle, worked out by one rule from what the
// converted files hold, once a machine and its parts, and kept beside its model. Everything that shows or feels an engine reads
// these rows: the light in the nozzle and the plume behind it (`engineLook.ts`), the heat haze, the moving air, the smoke at a
// damaged engine; and any lamp hung on an engine should stand on them too. `NozzleTable.hang` puts them on a model.
//
// Three things in the files say where an engine is, and they are asked in this order:
//
// 1. **The "on" pieces.** The game drew an engine that runs by showing a flat piece lying in its nozzle, and a booster's by
//    another. Such a piece is the very outline of the light: round, a long band, a band on the slant, or one that follows a
//    round hull. A piece taken apart where its triangles do not touch gives one row a part. The pieces themselves are not drawn.
// 2. **The game's points**, by name: an engine's own glow point, the points its client data names, any exhaust. Most stand in
//    a bell, and rays sent sideways from the point meet the bell's wall all round: that is the width. A point no wall closes
//    round stands on a flat face or on nothing; on a face, the face is the nozzle; on nothing, the point is a stray (three float
//    in the air over one hull) and gives no row while another point of the machine does.
// 3. **The rear of the box**, for a speeder, a bike or a pod with no such piece and no point that stands on anything: two small
//    nozzles on the metal there.
//
// A booster's rows are the booster's own (the slot its part fills, or its own "on" piece), lit only on boost, and never stand in
// for the engine's. A machine with nothing to go by has no engine, which is right for a station, a turret and a walker; the few
// hulls whose bells can be seen and that no file names are written out in `BY_HAND`, each with its reason.
//
// Pure but for three's own maths, so node loads it.
import * as THREE from 'three';
import { cellIndexOf } from './cells.ts';
import { hardpointName } from './shipAssembly.ts';
import { racerThrusters } from './raceSpots.ts';
import { poseWing, type Wing } from './wings.ts';

/** The colours an engine burns in (`ENGINE_LOOK.families` in `engineTune.ts` holds them): which machine is in which is `FAMILIES`. */
export type EngineFamily = 'xwing' | 'ywing' | 'awing' | 'corvette' | 'republic' | 'destroyer' | 'falcon' | 'imperial' | 'amber' | 'pod' | 'speeder';

/** One nozzle as the rule reads it, in the machine's own frame (the nose +z, +x the pilot's left): metres throughout. */
export interface NozzleRow {
  /** The middle of the light, on the metal. */
  at: [number, number, number];
  /** Which way the exhaust leaves, one metre long. */
  dir: [number, number, number];
  /** A band's short way; for a round one, up. One metre long, square to `dir`. */
  up: [number, number, number];
  /** Half the width across and half the height along `up`; alike for a round one. */
  a: number;
  b: number;
  /** A band instead of a disc, and how round its ends are: 0 square, 1 a capsule. */
  band: boolean;
  ends: number;
  /** How far a band's two ends lie ahead of its middle, where it follows a round hull; 0 for a straight one. */
  bow: number;
  /** A cone or a spike that stands out of the middle of a round one, so the light is the ring round it: its radius at the light, how far behind the light a cone inside it comes to a point, and how far out its own end stands. All 0 for none. */
  spike: Spike;
  /** Lit only on boost. */
  booster: boolean;
  /** Which of the machine's nodes carries it (an index into what `gather` found, -1 the machine itself), so one on a wing turns with the wing. */
  by: number;
}

export type Spike = readonly [number, number, number];

/** What is known of a machine before the rule is asked: everything in its own frame, its wings shut. */
export interface NozzleSource {
  /** What of it is drawn and solid, nine numbers a triangle, without the "on" pieces. */
  skin: ArrayLike<number>;
  points: readonly NozzlePoint[];
  pieces: readonly NozzlePiece[];
  /** Its box, and what sort it is: a ship has nothing at the rear of its box, a pod's points stand anywhere on its engines. */
  box: { min: readonly number[]; max: readonly number[] };
  sort: 'ship' | 'pod' | 'speeder' | 'none';
}
export interface NozzlePoint {
  /** Its worth: 0 an engine's glow point, 1 one the client data names, 2 an exhaust. */
  tier: number;
  at: readonly number[];
  /** Its own forward. */
  z: readonly number[];
  booster: boolean;
  /** Whether it is on a fitted part rather than the hull: a part's own points come before the hull's. */
  part: boolean;
  /** Written out by hand: it gives a row in a bell or on a face, whatever the others stand in; a number is its radius, and nothing is read. */
  sure?: boolean | number;
  by: number;
}
export interface NozzlePiece {
  tris: ArrayLike<number>;
  booster: boolean;
  by: number;
}

/** The rule's numbers, each settled by looking at every converted ship from behind with its rows drawn on it. */
const RULE = {
  /** Rays sent sideways from a point, and the share that must meet metal for the wall to count as closed (a flap or a strut may be missing). */
  rays: 32,
  closed: 0.88,
  /** How far a wall may be, as a share of the machine's length and in metres: the widest bell in the game is nearly 8 m, the longest band 14. */
  reachShare: 0.1,
  reachLeast: 0.5,
  reachMost: 14,
  /** An engine under this share of the machine's widest is one of its helpers and burns on boost alone (the great wedge's four small ones beside its three great, and the two under a YT-1300's band). */
  helper: 0.2,
  /** The depths a wall is first looked for at, metres either way along the axis, the nearest first: points stand from half a metre behind a bell to three inside it. */
  depths: [0, 0.03, 0.07, 0.14, 0.25, 0.4, 0.6, 0.8, 1.1, 1.6, 2.4],
  /** How many times farther than its neighbours a ray may go and still be meeting the same wall. */
  beyond: 3,
  /** How many of its half heights away from the point an opening may be found. */
  deep: 3,
  /** One step rearward toward the lip, as a share of the width, and how much wider the opening may get in it: more, and the rays have left the bell. */
  step: 0.12,
  flare: 1.3,
  /** How far the outline may part from the usual ray's length in the walk: more, and it leaks. */
  leak: 0.06,
  /** How much wider the opening may get in the whole walk to the lip. */
  widest: 2.2,
  /** A pipe's mouth in the floor of a bell: how much wider than the mouth that bell may be, how even its wall must stand all round, and how near its floor must lie, as a share of its width. */
  round: { wider: 7, even: 1.35, floor: 0.3 },
  /** How far inside the lip the light lies, as a share of the width: the game's own pieces lie so, and leave the lip dark against it. */
  sunk: 0.22,
  /** The least share of the lip's opening still open that far in; less, and the floor is on the slant. */
  slant: 0.72,
  /** Longer than this times its height, an opening is a band. */
  band: 1.45,
  /** The cosine between two faces that are still one flat face, and how far out of its plane a corner may lie, as a share of its size. */
  flat: Math.cos((14 * Math.PI) / 180),
  /** Two rows nearer than this share of the smaller one's width are one nozzle. */
  one: 0.75,
  /** Metres the light stands off the metal it lies on, and as a share of its width, so neither fights the other for a pixel. */
  off: 0.006,
  offShare: 0.012,
  /** At the rear of a speeder's box: how far out the two stand (one alone on a machine narrower than `alone`) and how high, as shares of it, the first that fits; and their radius. */
  rearOut: [0.28, 0.2, 0.36, 0.12],
  rearUp: [0.45, 0.35, 0.55, 0.25, 0.65],
  alone: 1.2,
  rearSize: [0.05, 0.16],
  /** The share of a machine's length that is its rear. */
  rear: 0.32,
  /** Shorter than this it is a stand-in or something worn, and has no engine. */
  toy: 0.5,
  /** Metal close behind a light that hides it: looked for this far out from its middle, within its half height behind it or this share of a band's half width (a wing's edge on the slant), and in the way where so many of the places tried meet it. */
  risen: { share: 0.92, deep: 0.5, of: 16, least: 5 },
  /** The least a round light may be drawn in to miss the flats of its wall, as a share of the disc as large as the opening. */
  narrow: 0.9,
  /** A cone in the middle of a nozzle: the least share of the nozzle's width that counts, the share below which its point is left out, and how far out it is followed, in half widths. */
  spike: { least: 0.3, thin: 0.15, far: 12 },
  /** No nozzle is smaller than this. */
  least: 0.06,
};

// ---- small sums ---------------------------------------------------------------------------------------------------------------

type V3 = [number, number, number];
const v3 = (a: ArrayLike<number>, i = 0): V3 => [a[i], a[i + 1], a[i + 2]];
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const along = (o: ArrayLike<number>, d: ArrayLike<number>, t: number): V3 => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
const unit = (a: ArrayLike<number>): V3 => {
  const l = Math.sqrt(dot(a, a)) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const BACK: V3 = [0, 0, -1];

/** Two ways square to `d` and to each other: `up` as near the machine's own up as it can be, `side` so that side × up = d. */
function frameOf(d: V3): { side: V3; up: V3 } {
  const side = unit(cross(Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1], d));
  return { side, up: cross(d, side) };
}
/** The machine seen from straight behind, from its own middle; and a lane as itself, for what is already in one. */
const REAR: Frame = { o: [0, 0, 0], d: BACK, ...frameOf(BACK) };
const LANE: Frame = { o: [0, 0, 0], d: [0, 0, 1], side: [1, 0, 0], up: [0, 1, 0] };

/** A line through a place, and the two ways square to it: what a nozzle is read in. */
interface Frame {
  o: V3;
  d: V3;
  side: V3;
  up: V3;
}

/**
 * The metal round a line, as the line sees it: every corner as so far across, so far up and so far along the way it blows. A machine has tens of
 * thousands of triangles and a nozzle is asked about hundreds of times, so its lane is cut out once and all of that is asked of the lane.
 */
interface Lane extends Frame {
  /** How far off a wall may be. */
  reach: number;
  /** What lies along the whole of the line, and what of it lies near the place itself. */
  tris: Float32Array;
  near: Float32Array;
}
function laneOf(skin: ArrayLike<number>, o: V3, d: V3, reach: number, wide = Math.min(reach * 2, reach + 2.5)): Lane {
  const { side, up } = frameOf(d);
  let n = 0;
  const ox = dot(o, side);
  const oy = dot(o, up);
  const oz = dot(o, d);
  for (let i = 0; i < skin.length; i += 9) {
    const x0 = skin[i] * side[0] + skin[i + 1] * side[1] + skin[i + 2] * side[2] - ox;
    const x1 = skin[i + 3] * side[0] + skin[i + 4] * side[1] + skin[i + 5] * side[2] - ox;
    const x2 = skin[i + 6] * side[0] + skin[i + 7] * side[1] + skin[i + 8] * side[2] - ox;
    if ((x0 > wide && x1 > wide && x2 > wide) || (x0 < -wide && x1 < -wide && x2 < -wide)) continue;
    const y0 = skin[i] * up[0] + skin[i + 1] * up[1] + skin[i + 2] * up[2] - oy;
    const y1 = skin[i + 3] * up[0] + skin[i + 4] * up[1] + skin[i + 5] * up[2] - oy;
    const y2 = skin[i + 6] * up[0] + skin[i + 7] * up[1] + skin[i + 8] * up[2] - oy;
    if ((y0 > wide && y1 > wide && y2 > wide) || (y0 < -wide && y1 < -wide && y2 < -wide)) continue;
    const z0 = skin[i] * d[0] + skin[i + 1] * d[1] + skin[i + 2] * d[2] - oz;
    const z1 = skin[i + 3] * d[0] + skin[i + 4] * d[1] + skin[i + 5] * d[2] - oz;
    const z2 = skin[i + 6] * d[0] + skin[i + 7] * d[1] + skin[i + 8] * d[2] - oz;
    if (n + 9 > room.length) {
      const more = new Float32Array(room.length * 2);
      more.set(room);
      room = more;
    }
    room[n] = x0;
    room[n + 1] = y0;
    room[n + 2] = z0;
    room[n + 3] = x1;
    room[n + 4] = y1;
    room[n + 5] = z1;
    room[n + 6] = x2;
    room[n + 7] = y2;
    room[n + 8] = z2;
    n += 9;
  }
  const tris = room.slice(0, n);
  return { o, d, side, up, reach, tris, near: within(tris, wide, reach + 2.5) };
}
/** Where a lane is put together, grown as it must be and used again for the next. */
let room = new Float32Array(9 * 4096);
/** Those of a lane's triangles that come so near its line, and so near the place along it. */
function within(t: Float32Array, wide: number, deep: number): Float32Array {
  let n = 0;
  for (let i = 0; i < t.length; i += 9) {
    if ((t[i + 2] > deep && t[i + 5] > deep && t[i + 8] > deep) || (t[i + 2] < -deep && t[i + 5] < -deep && t[i + 8] < -deep)) continue;
    if ((t[i] > wide && t[i + 3] > wide && t[i + 6] > wide) || (t[i] < -wide && t[i + 3] < -wide && t[i + 6] < -wide)) continue;
    if ((t[i + 1] > wide && t[i + 4] > wide && t[i + 7] > wide) || (t[i + 1] < -wide && t[i + 4] < -wide && t[i + 7] < -wide)) continue;
    // (Never more of them than the lane that is cut, which went through the same room.)
    for (let k = 0; k < 9; k++) room[n + k] = t[i + k];
    n += 9;
  }
  return room.slice(0, n);
}

/** The next metal along a lane from (x, y, z), `way` 1 the way it blows and -1 the other: how far within `far`, and which triangle (its first number's place, -1 for none). */
function met(t: Float32Array, x: number, y: number, z: number, way: 1 | -1, far: number): { far: number; tri: number } {
  let best = far;
  let tri = -1;
  for (let i = 0; i < t.length; i += 9) {
    const x0 = t[i] - x;
    const y0 = t[i + 1] - y;
    const x1 = t[i + 3] - x;
    const y1 = t[i + 4] - y;
    const x2 = t[i + 6] - x;
    const y2 = t[i + 7] - y;
    // Which side of the line each edge passes: it goes through the triangle where all three agree.
    const a = x1 * y2 - x2 * y1;
    const b = x2 * y0 - x0 * y2;
    const c = x0 * y1 - x1 * y0;
    if ((a < 0 || b < 0 || c < 0) && (a > 0 || b > 0 || c > 0)) continue;
    const whole = a + b + c;
    if (Math.abs(whole) < 1e-12) continue;
    const at = ((a * t[i + 2] + b * t[i + 5] + c * t[i + 8]) / whole - z) * way;
    if (at > 1e-5 && at < best) {
      best = at;
      tri = i;
    }
  }
  return { far: best, tri };
}

// ---- an outline ---------------------------------------------------------------------------------------------------------------

/** An outline seen along `d`: its middle (across, up), its long way as an angle from across, and its half widths along that way and square to it. */
interface Outline {
  x: number;
  y: number;
  turn: number;
  a: number;
  b: number;
  band: boolean;
  /** How round a band's corners are, as a share of its half height: 0 square, 1 a capsule. */
  ends: number;
}

/** How round an outline's corners are, by how much of its square the area leaves out. */
function endsOf(area: number, a: number, b: number): number {
  return Math.sqrt(Math.min(1, Math.max(0, (4 * a * b - area) / ((4 - Math.PI) * b * b))));
}

/** An outline from its area, middle and spread. The spread of a square-ended band is a third of its half width squared, a disc's a quarter. */
function outlineOf(area: number, x: number, y: number, xx: number, yy: number, xy: number): Outline | null {
  if (!(area > 1e-8)) return null;
  const mid = (xx + yy) / 2;
  const half = Math.sqrt(Math.max(0, ((xx - yy) / 2) ** 2 + xy * xy));
  const a = Math.sqrt(3 * (mid + half));
  const b = Math.sqrt(3 * Math.max(0, mid - half));
  if (a > b * RULE.band) return { x, y, turn: 0.5 * Math.atan2(2 * xy, xx - yy), a, b, band: true, ends: endsOf(area, a, b) };
  const r = Math.sqrt(area / Math.PI);
  return { x, y, turn: 0, a: r, b: r, band: false, ends: 1 };
}

/** The outline of a ring of corners, one after another round it. */
function outlineOfRing(ring: readonly (readonly [number, number])[]): Outline | null {
  let area = 0;
  let mx = 0;
  let my = 0;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[(i + 1) % ring.length];
    const c = x0 * y1 - x1 * y0;
    area += c / 2;
    mx += ((x0 + x1) * c) / 6;
    my += ((y0 + y1) * c) / 6;
    xx += ((x0 * x0 + x0 * x1 + x1 * x1) * c) / 12;
    yy += ((y0 * y0 + y0 * y1 + y1 * y1) * c) / 12;
    xy += ((x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0) * c) / 24;
  }
  if (!(Math.abs(area) > 1e-8)) return null;
  const x = mx / area;
  const y = my / area;
  return outlineOf(Math.abs(area), x, y, xx / area - x * x, yy / area - y * y, xy / area - x * y);
}

/**
 * The outline of some triangles as a line sees them: their middle and long way by where their area lies, their widths by how far they reach, so
 * a ring round a spike is as wide as its rim.
 */
function outlineOfTriangles(t: ArrayLike<number>, list: readonly number[], { o, side, up }: Frame): Outline | null {
  let area = 0;
  let mx = 0;
  let my = 0;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  const flat: number[] = [];
  for (const i of list) {
    const p: [number, number][] = [0, 3, 6].map((k) => {
      const q = [t[i + k] - o[0], t[i + k + 1] - o[1], t[i + k + 2] - o[2]];
      return [dot(q, side), dot(q, up)];
    });
    for (const q of p) flat.push(q[0], q[1]);
    const w = Math.abs((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1])) / 2;
    const x = (p[0][0] + p[1][0] + p[2][0]) / 3;
    const y = (p[0][1] + p[1][1] + p[2][1]) / 3;
    area += w;
    mx += w * x;
    my += w * y;
    // A triangle's own spread is a twelfth of its corners' about its middle, and its middle's about ours is added.
    let sxx = 9 * x * x;
    let syy = 9 * y * y;
    let sxy = 9 * x * y;
    for (const q of p) {
      sxx += q[0] * q[0];
      syy += q[1] * q[1];
      sxy += q[0] * q[1];
    }
    xx += (w * sxx) / 12;
    yy += (w * syy) / 12;
    xy += (w * sxy) / 12;
  }
  if (!(area > 1e-8)) return null;
  mx /= area;
  my /= area;
  const out = outlineOf(area, mx, my, xx / area - mx * mx, yy / area - my * my, xy / area - mx * my);
  if (!out) return null;
  const reach = [Infinity, -Infinity, Infinity, -Infinity];
  const c = Math.cos(out.turn);
  const s = Math.sin(out.turn);
  for (let i = 0; i < flat.length; i += 2) {
    const x = flat[i] * c + flat[i + 1] * s;
    const y = flat[i + 1] * c - flat[i] * s;
    reach[0] = Math.min(reach[0], x);
    reach[1] = Math.max(reach[1], x);
    reach[2] = Math.min(reach[2], y);
    reach[3] = Math.max(reach[3], y);
  }
  const x = (reach[0] + reach[1]) / 2;
  const y = (reach[2] + reach[3]) / 2;
  out.x = x * c - y * s;
  out.y = x * s + y * c;
  out.a = (reach[1] - reach[0]) / 2;
  out.b = (reach[3] - reach[2]) / 2;
  if (out.band) out.ends = endsOf(area, out.a, out.b);
  else out.a = out.b = (out.a + out.b) / 2;
  return out;
}

// ---- a point in a bell --------------------------------------------------------------------------------------------------------

/** A wall as a place inside it sees it: where each ray meets it, and how far off it usually is. Whole where every ray does. */
interface Wall {
  ring: [number, number][];
  mid: number;
}
const whole = (w: Wall): boolean => w.ring.length === RULE.rays;

/**
 * The walls round (x, y) at one depth, by the lines the metal makes in that cut; null where one is not closed. The first is the nearest, the
 * second what stands past it: a bell with a spike in its middle, read from a point in the spike.
 */
function wallsAt(r: Lane, x: number, y: number, depth: number): [Wall | null, Wall | null] {
  // A hair off the depth asked for, so no edge lies in the cut.
  const z = depth + 0.000137;
  const t = r.near;
  const lines: number[] = [];
  for (let i = 0; i < t.length; i += 9) {
    let n = 0;
    for (let k = 0; k < 9 && n < 2; k += 3) {
      const a = i + k;
      const b = i + ((k + 3) % 9);
      const za = t[a + 2] - z;
      const zb = t[b + 2] - z;
      if (za > 0 === zb > 0) continue;
      const w = za / (za - zb);
      lines.push(t[a] + (t[b] - t[a]) * w - x, t[a + 1] + (t[b + 1] - t[a + 1]) * w - y);
      n++;
    }
  }
  const first: number[] = [];
  const second: number[] = [];
  for (let k = 0; k < RULE.rays; k++) {
    const [c, s] = RAYS[k];
    let best = r.reach;
    let next = r.reach;
    for (let i = 0; i < lines.length; i += 4) {
      // Each end's height over the ray: the line is met where they lie on either side of it.
      const ha = lines[i + 1] * c - lines[i] * s;
      const hb = lines[i + 3] * c - lines[i + 2] * s;
      if (ha > 0 === hb > 0) continue;
      const w = ha / (ha - hb);
      const at = (lines[i] + (lines[i + 2] - lines[i]) * w) * c + (lines[i + 1] + (lines[i + 3] - lines[i + 1]) * w) * s;
      if (at < 1e-5) continue;
      if (at < best - 1e-4) {
        next = best;
        best = at;
      } else if (at > best + 1e-4 && at < next) next = at;
    }
    first.push(best);
    second.push(next);
  }
  return [wallOf(first, x, y, r.reach), wallOf(second, x, y, r.reach)];
}

const RAYS: readonly (readonly [number, number])[] = Array.from({ length: RULE.rays }, (_, k) => {
  const e = ((k + 0.31) / RULE.rays) * Math.PI * 2;
  return [Math.cos(e), Math.sin(e)] as const;
});

/** The wall that rays from (x, y) meet so far off, null where too many meet none within `reach`. */
function wallOf(rays: readonly number[], x: number, y: number, reach: number): Wall | null {
  const ring: [number, number][] = [];
  const far: number[] = [];
  let missed = 0;
  for (let k = 0; k < RULE.rays; k++) {
    if (rays[k] >= reach) {
      if (++missed > RULE.rays * (1 - RULE.closed)) return null;
      continue;
    }
    ring.push([x + RAYS[k][0] * rays[k], y + RAYS[k][1] * rays[k]]);
    far.push(rays[k]);
  }
  // A ray or two that see past the wall to something far beyond it are a gap in it.
  const n = far.length;
  for (let k = 0; k < n; k++) {
    if (far[k] < RULE.beyond * Math.max(far[(k + n - 1) % n], far[(k + 2) % n]) && far[k] < RULE.beyond * Math.max(far[(k + n - 2) % n], far[(k + 1) % n])) continue;
    ring[k][0] = NaN;
    missed++;
  }
  if (missed > RULE.rays * (1 - RULE.closed)) return null;
  far.sort((p, q) => p - q);
  return { ring: ring.filter((p) => p[0] === p[0]), mid: far[far.length >> 1] };
}

/** A row's place, way and widths, before it is known whose it is. */
type Shape = Pick<NozzleRow, 'at' | 'dir' | 'up' | 'a' | 'b' | 'band' | 'ends' | 'bow' | 'spike'>;
const NO_SPIKE: Spike = [0, 0, 0];

/** A row out of an outline as a line sees it, its light so far along the line. */
function shapeOf(q: Outline, { o, d, side, up }: Frame, lift: number, bow = 0): Shape {
  const c = Math.cos(q.turn);
  const s = Math.sin(q.turn);
  const at = along(along(along(o, side, q.x), up, q.y), d, lift);
  const short: V3 = [up[0] * c - side[0] * s, up[1] * c - side[1] * s, up[2] * c - side[2] * s];
  return { at, dir: d, up: short[1] < -1e-6 ? [-short[0], -short[1], -short[2]] : short, a: Math.max(RULE.least, q.a), b: Math.max(RULE.least, q.b), band: q.band, ends: q.ends, bow, spike: NO_SPIKE };
}

/** Eight places inside an outline, or so many, a share of its widths out from its middle. */
function spots(q: Outline, share: number, of = 8): [number, number][] {
  const c = Math.cos(q.turn);
  const s = Math.sin(q.turn);
  return Array.from({ length: of }, (_, k) => {
    const e = (k / of) * Math.PI * 2 + 0.2;
    const x = Math.cos(e) * q.a * share;
    const y = Math.sin(e) * q.b * share;
    return [q.x + x * c - y * s, q.y + x * s + y * c];
  });
}

/** Whether a ring is much the same distance off all round, as a bell's wall is from its middle. */
function even(ring: readonly (readonly [number, number])[]): boolean {
  let near = Infinity;
  let far = 0;
  for (const [x, y] of ring) {
    const l = Math.sqrt(x * x + y * y);
    near = Math.min(near, l);
    far = Math.max(far, l);
  }
  return far < near * RULE.round.even;
}

/** Whether most of an outline looks out at the sky from so far along its lane, the way it blows: a wall met from inside a hull closes too, and is no bell. */
function open(r: Lane, q: Outline, share: number, t: number, far: number): boolean {
  let clear = 0;
  for (const [x, y] of spots(q, share)) if (met(r.tris, x, y, t, 1, far).tri < 0) clear++;
  return clear >= 5;
}

/** How far in the metal lies behind an outline: the third nearest of eight places in it, so a rib or a spike does not speak for the floor. */
function floorOf(r: Lane, q: Outline, t: number): number {
  return spots(q, 0.6)
    .map(([x, y]) => met(r.tris, x, y, t, -1, r.reach).far)
    .sort((a, b) => a - b)[2];
}

/**
 * How far along its lane a light is to stand so the metal it lies in does not hide it: at `t`, or, where metal close behind covers more than a
 * quarter of it (a face it was put inside of, a floor on the slant or that rises to the rim), just off the farthest of that metal.
 */
function risen(r: Lane, q: Outline, t: number): number {
  let out = t;
  let hid = 0;
  for (const [x, y] of spots(q, RULE.risen.share, RULE.risen.of)) {
    const h = met(r.tris, x, y, t, 1, Math.max(q.b, q.a * RULE.risen.deep));
    if (h.tri < 0) continue;
    hid++;
    out = Math.max(out, t + h.far);
  }
  return hid >= RULE.risen.least ? out + RULE.off + q.b * RULE.offShare : t;
}

/** A wall's outline as the light fills it: a round one no wider than the wall's nearer parts, so its rim does not come out through the flats of a wall of eight sides. */
function filled(ring: readonly (readonly [number, number])[]): Outline | null {
  const q = outlineOfRing(ring);
  if (!q || q.band) return q;
  const off = ring.map(([x, y]) => Math.sqrt((x - q.x) ** 2 + (y - q.y) ** 2)).sort((a, b) => a - b);
  q.a = q.b = Math.max(RULE.least, q.a * RULE.narrow, Math.min(q.a, off[off.length >> 3]));
  return q;
}

/** The bell round a point: the nearest depth its wall is closed at, then out to its lip, then the light a little way in. Null where nothing closes. */
function bellAt(r: Lane, far: number): Shape | null {
  if (!r.near.length) return null;
  // A wall that closes all the way round first, wherever it is; one with gaps in it (a flap or a strut away) only where there is none.
  const cuts = new Map<number, ReturnType<typeof wallsAt>>();
  for (const gaps of [false, true])
    for (const deep of RULE.depths) {
      if (deep > r.reach) break;
      for (const depth of deep ? [-deep, deep] : [0]) {
        const [wall, past] = cuts.get(depth) ?? wallsAt(r, 0, 0, depth);
        cuts.set(depth, [wall, past]);
        if (!wall || whole(wall) === gaps) continue;
        const q = bellFrom(r, wall, depth, far, 0.35);
        if (q) {
          // A point right at a mouth sees what stands round it; a little way in, the mouth itself.
          const t = depth - Math.max(0.07, wall.mid * 0.1);
          const [inside] = wallsAt(r, 0, 0, t);
          return (inside && inside.mid < wall.mid * 0.75 && bellFrom(r, inside, t, far, 0.35)) || q;
        }
        const round = past && whole(past) && even(past.ring) ? bellFrom(r, past, depth, far, (1 + wall.mid / past.mid) / 2) : null;
        if (round) return round;
      }
    }
  return null;
}

function bellFrom(r: Lane, wall: Wall, depth: number, far: number, share: number): Shape | null {
  // The wall nearest in width to the last one, from a place that a spike may stand at.
  const at = (x: number, y: number, t: number, mid: number): Wall | null => {
    const [near, past] = wallsAt(r, x, y, t);
    return !near || (past && Math.abs(past.mid - mid) < Math.abs(near.mid - mid)) ? past : near;
  };
  // From the middle of what was found: a point that stands to one side of its bell sees one wall near and the other far.
  const first = outlineOfRing(wall.ring);
  if (!first) return null;
  let x = 0;
  let y = 0;
  const again = at(first.x, first.y, depth, wall.mid);
  if (again) {
    x = first.x;
    y = first.y;
    wall = again;
  }
  let q = outlineOfRing(wall.ring);
  // Far down a narrow gap is no bell the point stands in, and a wall with gaps is one only where the point stands in it.
  // (From just inside: a pipe with a plate across its end is closed, however near the plate the point stands, and the plate is a face.)
  if (!q || Math.abs(depth) > (whole(wall) ? RULE.deep * q.b + 0.1 : q.b) || !open(r, q, share, depth - RULE.off, far)) return null;
  // How the outline's width goes with the usual ray's: once some rays slip out past the lip and meet other things, it runs away from it.
  const fair = Math.sqrt(q.a * q.b) / wall.mid;
  let lip = depth;
  const widest = wall.mid * RULE.widest;
  for (let guard = 0; guard < 60; guard++) {
    const t = lip + Math.max(0.01, wall.mid * RULE.step);
    const next = at(x, y, t, wall.mid);
    // (All at once much narrower, it is a cone that stands out of the bell, past the lip.)
    if (!next || next.mid * RULE.flare < wall.mid) break;
    if (next.mid > wall.mid * RULE.flare) {
      // The mouth of a small pipe in the floor of a wide round bell: the bell is the nozzle, its floor the light.
      const wide = next.mid < RULE.round.wider * wall.mid && whole(next) && even(next.ring) ? filled(next.ring) : null;
      if (!wide || floorOf(r, wide, t) > wide.b * RULE.round.floor) break;
      return shapeOf(wide, r, risen(r, wide, t + RULE.off + wide.b * RULE.offShare));
    }
    const shape = outlineOfRing(next.ring);
    if (next.mid > widest || !shape || Math.abs(Math.sqrt(shape.a * shape.b) / next.mid / fair - 1) > RULE.leak) break;
    lip = t;
    wall = next;
  }
  q = filled(wall.ring) ?? q;
  // The metal at the bottom of the bell as the lip sees it: the light lies in the bell or on that metal, whichever is nearer.
  const floor = floorOf(r, q, lip);
  const off = RULE.off + q.b * RULE.offShare;
  const t = Math.max(lip - wall.mid * RULE.sunk, lip - floor + off);
  const deeper = t < lip ? at(x, y, t, wall.mid) : null;
  const inner = deeper && filled(deeper.ring);
  // Where the floor rises across the opening a little way in, or up to the rim, the light stands at the lip and fills it.
  if (inner && inner.a * inner.b >= q.a * q.b * RULE.slant && deeper.mid <= wall.mid * RULE.flare && risen(r, inner, t) === t) return shapeOf(inner, r, t);
  return shapeOf(q, r, Math.max(lip, risen(r, q, lip - off)));
}

/** Which of the triangles that look one way meet at each corner, corners two millimetres apart being one. */
const cornerOf = (t: ArrayLike<number>, i: number): string => `${Math.round(t[i] * 500)},${Math.round(t[i + 1] * 500)},${Math.round(t[i + 2] * 500)}`;
function joinery(t: ArrayLike<number>, way: V3, flat = RULE.flat): Map<string, number[]> {
  const at = new Map<string, number[]>();
  for (let i = 0; i < t.length; i += 9) {
    // Only those that look the way asked for, or nearly, or the other: a corner's name is dear and most triangles never matter.
    const n = normalOf(t, i);
    if (!n || Math.abs(dot(n, way)) < flat) continue;
    for (let k = 0; k < 9; k += 3) {
      const c = cornerOf(t, i + k);
      const list = at.get(c);
      if (list) list.push(i);
      else at.set(c, [i]);
    }
  }
  return at;
}

/** The flat face a triangle is part of: all that join it and one another at a corner and look the same way. */
function flood(t: ArrayLike<number>, joined: Map<string, number[]>, from: number, way: V3): number[] {
  const list = [from];
  const seen = new Set(list);
  for (let n = 0; n < list.length; n++)
    for (let k = 0; k < 9; k += 3)
      for (const i of joined.get(cornerOf(t, list[n] + k)) ?? []) {
        if (seen.has(i)) continue;
        const m = normalOf(t, i);
        if (!m || Math.abs(dot(m, way)) < RULE.flat) continue;
        seen.add(i);
        list.push(i);
      }
  return list;
}

/** The flat face a point stands on or just off, looking the way the point blows: the face is the nozzle. Null where there is none. */
function faceAt(r: Lane): Shape | null {
  const t = within(r.near, r.reach, r.reach);
  // The nearest metal before or behind the point: from far off a strut may hide the face it stands on.
  const start = Math.min(r.reach, 1);
  const behind = met(t, 0, 0, -0.001, 1, start);
  const ahead = met(t, 0, 0, 0.001, -1, start);
  const hit = behind.far < ahead.far ? behind : ahead;
  if (hit.tri < 0) return null;
  const n = normalOf(t, hit.tri);
  if (!n || Math.abs(n[2]) < 0.5) return null;
  const q = outlineOfTriangles(t, flood(t, joinery(t, n), hit.tri, n), LANE);
  if (!q || q.a > r.reach * 0.8) return null;
  return shapeOf(q, r, risen(r, q, (hit === behind ? behind.far - 0.001 : 0.001 - ahead.far) + RULE.off + q.b * RULE.offShare));
}

function normalOf(t: ArrayLike<number>, i: number): V3 | null {
  const n = cross([t[i + 3] - t[i], t[i + 4] - t[i + 1], t[i + 5] - t[i + 2]], [t[i + 6] - t[i], t[i + 7] - t[i + 1], t[i + 8] - t[i + 2]]);
  const l = Math.sqrt(dot(n, n));
  return l > 1e-12 ? [n[0] / l, n[1] / l, n[2] / l] : null;
}

// ---- an "on" piece ------------------------------------------------------------------------------------------------------------

/** A piece taken apart where its triangles share no corner: the triangles of each part, by the place of their first number. */
function apart(t: ArrayLike<number>, weld: number): number[][] {
  const ids = new Map<string, number>();
  const up: number[] = [];
  const root = (a: number): number => {
    while (up[a] !== a) a = up[a] = up[up[a]];
    return a;
  };
  const id = (i: number): number => {
    const k = `${Math.round(t[i] / weld)},${Math.round(t[i + 1] / weld)},${Math.round(t[i + 2] / weld)}`;
    let n = ids.get(k);
    if (n === undefined) {
      n = up.length;
      up.push(n);
      ids.set(k, n);
    }
    return n;
  };
  const first: number[] = [];
  for (let i = 0; i + 8 < t.length; i += 9) {
    const a = id(i);
    up[root(a)] = root(id(i + 3));
    up[root(id(i + 3))] = root(id(i + 6));
    first.push(a);
  }
  const parts = new Map<number, number[]>();
  first.forEach((a, k) => {
    const r = root(a);
    (parts.get(r) ?? parts.set(r, []).get(r)!).push(k * 9);
  });
  return [...parts.values()];
}

/** One part of a piece as a row: its outline from behind, standing at its rearmost, and how far a band's ends lie ahead of its middle. */
function pieceShape(t: ArrayLike<number>, list: readonly number[]): Shape | null {
  const { side, up } = REAR;
  const q = outlineOfTriangles(t, list, REAR);
  if (!q) return null;
  const c = Math.cos(q.turn);
  const s = Math.sin(q.turn);
  // How far back it reaches in its middle and at its ends, along its long way.
  let middle = -Infinity;
  let ends = -Infinity;
  for (const i of list)
    for (let k = 0; k < 9; k += 3) {
      const x = dot(v3(t, i + k), side) - q.x;
      const y = dot(v3(t, i + k), up) - q.y;
      const out = Math.abs(x * c + y * s) / q.a;
      const back = -t[i + k + 2];
      if (out < 0.35) middle = Math.max(middle, back);
      if (out > 0.93) ends = Math.max(ends, back);
    }
  if (middle === -Infinity) middle = ends;
  const bow = q.band && Math.abs(middle - ends) > q.a * 0.03 ? middle - ends : 0;
  return shapeOf(q, REAR, (bow ? middle : Math.max(middle, ends)) + RULE.off + q.b * RULE.offShare, bow);
}

// ---- the rule -----------------------------------------------------------------------------------------------------------------

/** The cone that stands out of a round nozzle's middle, if one does: metal behind the light all round its axis, followed until it is thin or ends. */
function spikeOf(skin: ArrayLike<number>, r: NozzleRow, len: number): Spike {
  if (r.band) return NO_SPIKE;
  const lane = laneOf(skin, r.at, r.dir, r.a * 1.05);
  let tip = Infinity;
  for (const [x, y] of [[0.05, 0.02], [-0.05, 0.02], [-0.02, 0.05], [0.02, -0.05]]) tip = Math.min(tip, len - met(lane.tris, x * r.a, y * r.a, len, -1, len * 1.5).far);
  if (tip < r.a * 0.25) return NO_SPIKE;
  const S = RULE.spike;
  const girth: number[] = [];
  const step = 0.2 * r.a;
  for (let t = 0.04 * r.a; t < Math.min(tip, S.far * r.a); t += step) {
    const [wall] = wallsAt(lane, 0, 0, t);
    if (!wall || wall.mid > r.a * 0.98 || wall.mid < r.a * S.thin) break;
    girth.push(wall.mid);
  }
  // As wide as it gets within a half width of the light (one stands on a neck), and from there the longest cone that is nowhere wider than the
  // metal: one that runs on as a rod is let go where it is a rod.
  const foot = Math.max(0, ...girth.slice(0, 6));
  if (foot < r.a * S.least) return NO_SPIKE;
  const from = girth.indexOf(foot);
  let point = tip;
  girth.forEach((g, i) => {
    if (i > from && g < foot) point = Math.min(point, (foot * i * step) / (foot - g));
  });
  return [foot, point, tip];
}

/** Rows that are one nozzle made one, the wider kept: a disc in a ring, two points in one bell, a booster's point in the engine's own bell. */
function together(rows: readonly NozzleRow[]): NozzleRow[] {
  const out: NozzleRow[] = [];
  for (const r of [...rows].sort((p, q) => Number(p.booster) - Number(q.booster) || q.a * q.b - p.a * p.b)) {
    const same = out.some((o) => {
      const { side, up } = { side: cross(o.up, o.dir), up: o.up };
      const e = [r.at[0] - o.at[0], r.at[1] - o.at[1], r.at[2] - o.at[2]];
      return Math.abs(dot(e, side)) < Math.max(o.a, r.a) * RULE.one && Math.abs(dot(e, up)) < Math.max(o.b, r.b) * RULE.one && Math.abs(dot(e, o.dir)) < 4 * o.b;
    });
    if (!same) out.push(r);
  }
  return out;
}

/** Whether a place lies well inside a row's outline as seen along the way it blows. */
function holds(r: NozzleRow, p: ArrayLike<number>): boolean {
  const e = [p[0] - r.at[0], p[1] - r.at[1], p[2] - r.at[2]];
  return Math.abs(dot(e, cross(r.up, r.dir))) < r.a * 0.6 && Math.abs(dot(e, r.up)) < r.b * 0.6;
}

/** Which way a point blows: along its own forward where that looks to the rear, the other way where it looks ahead, else straight back. */
function wayOf(z: readonly number[]): V3 {
  if (z[2] < -0.5) return unit(z);
  if (z[2] > 0.5) return unit([-z[0], -z[1], -z[2]]);
  return BACK;
}

/** A small nozzle on the metal just ahead of a speeder's point at its rear, where no bell and no face is read there; none where the metal is less than the light, as a fin's edge is. */
function spotAt(s: NozzleSource, lane: Lane): Shape | null {
  if (lane.o[2] > s.box.min[2] + (s.box.max[2] - s.box.min[2]) * RULE.rear) return null;
  const r = rearSize(s) / 2;
  const disc: Outline = { x: 0, y: 0, turn: 0, a: r, b: r, band: false, ends: 1 };
  const under = [[0, 0], ...spots(disc, 0.9)].map(([x, y]) => met(lane.near, x, y, 0.05, -1, 1).far);
  if (under.some((far) => far >= 1 || Math.abs(far - under[0]) > r * 2)) return null;
  return shapeOf(disc, lane, risen(lane, disc, 0.05 - under[0] + RULE.off));
}
const rearSize = (s: NozzleSource): number => Math.min(RULE.rearSize[1], Math.max(RULE.rearSize[0], (s.box.max[0] - s.box.min[0]) * 0.05));

/** The same row on the machine's other side. */
function mirrored(r: NozzleRow): NozzleRow {
  const flip = (v: V3): V3 => [-v[0], v[1], v[2]];
  return { ...r, at: flip(r.at), dir: flip(r.dir), up: flip(r.up) };
}

/**
 * The two sides of a machine made alike. Two rows that stand opposite each other are one engine built twice, so the closer reading of the two
 * serves both (a strut or a flap spoils one side's); and a bell whose other side has just such a bell and no point is given its twin.
 */
function pairs(s: NozzleSource, rows: NozzleRow[], reach: number): NozzleRow[] {
  const len = s.box.max[2] - s.box.min[2];
  const out: NozzleRow[] = [];
  const done = new Set<NozzleRow>();
  for (const r of rows) {
    if (done.has(r)) continue;
    done.add(r);
    if (Math.abs(r.at[0]) < Math.min(r.a, r.b)) {
      out.push(r);
      continue;
    }
    let other: NozzleRow | null = null;
    let best = Infinity;
    for (const o of rows) {
      // (Along the machine the two readings may be farther apart: one walked on past the end of its drum.)
      const e = Math.max(Math.abs(o.at[0] + r.at[0]), Math.abs(o.at[1] - r.at[1]), Math.abs(o.at[2] - r.at[2]) / 2);
      if (done.has(o) || e >= Math.max(o.a, r.a) || e >= best) continue;
      best = e;
      other = o;
    }
    if (other) {
      done.add(other);
      const alike = Math.abs(other.a - r.a) < r.a * 0.05 && Math.abs(other.b - r.b) < r.b * 0.05 && best < r.b * RULE.one;
      if (alike) out.push(r, other);
      else if (other.a * other.b < r.a * r.b) out.push({ ...mirrored(other), by: r.by }, other);
      else out.push(r, { ...mirrored(r), by: other.by });
      continue;
    }
    out.push(r);
    const twin = mirrored(r);
    const q = bellAt(laneOf(s.skin, twin.at, twin.dir, reach), len);
    if (q && Math.abs(q.a - r.a) < r.a * 0.1 && Math.abs(q.b - r.b) < r.b * 0.1 && Math.abs(q.at[2] - r.at[2]) < r.a) out.push({ ...q, booster: r.booster, by: -1 });
  }
  return out;
}

/** One set of points read: a row for each that stands in a bell or on a face; where some stand in bells, those alone. */
function readPoints(s: NozzleSource, points: readonly NozzlePoint[], reach: number): NozzleRow[] {
  const len = s.box.max[2] - s.box.min[2];
  const bells: NozzleRow[] = [];
  const faces: NozzleRow[] = [];
  for (const p of points) {
    const row = (q: Shape): NozzleRow => ({ ...q, booster: p.booster, by: p.by });
    const at = v3(p.at);
    const own = unit(p.z);
    const ways = [wayOf(p.z), ...(own[1] < -0.8 ? [own] : [])];
    if (typeof p.sure === 'number') {
      bells.push(row({ at, dir: ways[0], up: frameOf(ways[0]).up, a: p.sure, b: p.sure, band: false, ends: 1, bow: 0, spike: NO_SPIKE }));
      continue;
    }
    const lanes = ways.map((d) => laneOf(s.skin, at, d, reach));
    let bell: Shape | null = null;
    for (const lane of lanes) bell ??= bellAt(lane, len);
    if (bell) {
      bells.push(row(bell));
      continue;
    }
    let face: Shape | null = null;
    for (const lane of lanes) face ??= faceAt(lane) ?? (s.sort === 'ship' ? null : spotAt(s, lane));
    if (face) (p.sure ? bells : faces).push(row(face));
  }
  return pairs(s, bells.length ? bells : faces, reach);
}

/** Every nozzle of a machine, by the rule at the head of this file. */
export function nozzleRows(s: NozzleSource): NozzleRow[] {
  if (s.sort === 'none') return [];
  const len = s.box.max[2] - s.box.min[2];
  const reach = Math.min(RULE.reachMost, Math.max(RULE.reachLeast, len * RULE.reachShare + 0.3));
  const rows: NozzleRow[] = [];
  for (const booster of [false, true]) {
    const mine: NozzleRow[] = [];
    for (const piece of s.pieces) {
      if (piece.booster !== booster) continue;
      for (const list of apart(piece.tris, Math.max(0.002, len * 1e-4))) {
        const q = pieceShape(piece.tris, list);
        if (q) mine.push({ ...q, booster, by: piece.by });
      }
    }
    const points = s.points.filter((p) => p.booster === booster);
    // A piece none of whose parts holds one of the engine's own glow points hangs beside its bells (one small ship's does, by most of a metre): the points are right there.
    const own = points.filter((p) => p.tier === 0);
    if (mine.length && own.length && !own.some((p) => mine.some((r) => holds(r, p.at)))) mine.length = 0;
    if (!mine.length) {
      sets: for (const part of [true, false])
        for (const tier of [0, 1, 2]) {
          const set = points.filter((p) => p.part === part && p.tier === tier);
          if (!set.length) continue;
          mine.push(...readPoints(s, set, reach));
          if (mine.length) break sets;
        }
    }
    rows.push(...mine);
  }
  if (!rows.length && s.sort !== 'ship') rows.push(...rearRows(s));
  const all = together(rows);
  const widest = Math.max(...all.map((r) => (r.booster ? 0 : r.a)));
  return all
    .map((r) => ({ ...r, booster: r.booster || r.a < widest * RULE.helper, spike: spikeOf(s.skin, r, len) }))
    .sort((p, q) => Number(p.booster) - Number(q.booster) || q.at[1] - p.at[1] || q.at[0] - p.at[0]);
}

/**
 * For a machine with no piece, and no point that stands on anything: the round flat faces that look straight back in its rear third with the sky behind them, the widest
 * one on the middle line or pair across it. Failing that, two small places on flat metal at the rear of its box, or none where there is none.
 */
function rearRows(s: NozzleSource): NozzleRow[] {
  const t = s.skin;
  const w = s.box.max[0] - s.box.min[0];
  const h = s.box.max[1] - s.box.min[1];
  const l = s.box.max[2] - s.box.min[2];
  const mid = (s.box.min[0] + s.box.max[0]) / 2;
  if (l < RULE.toy) return [];
  // The whole machine seen from behind, as far along as its middle from the box's rear.
  const lane = laneOf(t, [mid, (s.box.min[1] + s.box.max[1]) / 2, s.box.min[2]], BACK, l, w + h);
  const round: Shape[] = [];
  const seen = new Set<number>();
  const joined = joinery(t, BACK, 2 * RULE.flat * RULE.flat - 1);
  for (let i = 0; i < t.length; i += 9) {
    if (seen.has(i) || t[i + 2] > s.box.min[2] + l * RULE.rear) continue;
    const n = normalOf(t, i);
    if (!n || Math.abs(n[2]) < RULE.flat) continue;
    const list = flood(t, joined, i, n);
    for (const j of list) seen.add(j);
    const q = outlineOfTriangles(t, list, lane);
    if (!q || q.band || list.length < 4 || q.a < RULE.rearSize[0] || q.a > h * 0.5) continue;
    let area = 0;
    for (const j of list) area += Math.abs((t[j + 3] - t[j]) * (t[j + 7] - t[j + 1]) - (t[j + 6] - t[j]) * (t[j + 4] - t[j + 1])) / 2;
    // A whole disc, or the ring round a bell's mouth.
    if (area < 0.8 * Math.PI * q.a * q.a && list.length < 8) continue;
    const deep = s.box.min[2] - t[i + 2];
    if (open(lane, q, 0.6, deep + RULE.off, l)) round.push(shapeOf(q, lane, risen(lane, q, deep + RULE.off)));
  }
  const row = (q: Shape): NozzleRow => ({ ...q, booster: false, by: -1 });
  round.sort((p, q) => q.a - p.a);
  for (const p of round) {
    if (Math.abs(p.at[0] - mid) < p.a * 0.5) return [row(p)];
    const q = round.find((o) => o !== p && Math.abs(o.at[0] + p.at[0] - 2 * mid) < p.a * 0.5 && Math.abs(o.at[1] - p.at[1]) < p.a * 0.5 && Math.abs(o.a - p.a) < p.a * 0.1);
    if (q) return [row(p), row(q)];
  }
  // Two alike across the middle, or one on it, where the metal behind is flat over the whole light.
  const r = rearSize(s);
  const place = (x: number, high: number): NozzleRow | null => {
    // (Across the lane is the machine's other side: a line that looks back has its left where the machine has its right.)
    const disc: Outline = { x: -x, y: (high - 0.5) * h, turn: 0, a: r, b: r, band: false, ends: 1 };
    const hits = spots(disc, 1).map(([a, b]) => met(lane.tris, a, b, 1, -1, 1 + l * RULE.rear));
    const depths = hits.map((e) => e.far).sort((p, q) => p - q);
    return depths[7] - depths[0] > r * 0.8 || hits.some((e) => e.tri < 0) ? null : row(shapeOf(disc, lane, 1 - depths[0] + RULE.off));
  };
  for (const high of RULE.rearUp)
    for (const wide of w > RULE.alone ? RULE.rearOut : [0]) {
      const p = place(wide * w, high);
      const q = wide && p ? place(-wide * w, high) : null;
      if (p && (q || !wide)) return q ? [p, q] : [p];
    }
  return [];
}

// ---- the few no file names -----------------------------------------------------------------------------------------------------

/**
 * What no rule can tell from the files, by the machine's id: the engine's places written out in the frame of the hull's own model, a skinned one
 * at rest (in place of its points, if it has any; the width is read there as anywhere, save where a fourth number is it), or a point of its
 * that is no engine.
 */
export const BY_HAND: readonly { of: RegExp; why: string; at?: readonly (readonly [number, number, number, number?])[]; not?: RegExp }[] = [
  {
    of: /^(npc_)?y8_mining_ship$/,
    why: 'three round engines look straight back, one under two; its files name none, and the two are domes with no wall round them',
    at: [
      [0, -19.91, -30.2],
      [5.53, -6.39, -39, 3.5],
      [-5.53, -6.39, -39, 3.5],
    ],
  },
  {
    of: /^npc_blacksun_transport$/,
    why: 'the neutral gunship\'s hull, whose own file names its four bells; this one\'s names none',
    at: [
      [4.67, -9.37, -42.9],
      [-4.67, -9.37, -42.9],
      [6.25, -1.78, -50],
      [-6.25, -1.78, -50],
    ],
  },
  {
    of: /^tiebomber$/,
    why: 'each pod ends in two studs like those its sisters burn at, and its one point stands between them',
    at: [
      [1.779, 0.001, -3.2, 0.05],
      [2.12, 0.001, -3.2, 0.05],
      [-1.779, 0.001, -3.2, 0.05],
      [-2.12, 0.001, -3.2, 0.05],
    ],
  },
  {
    of: /^podracer_anakin$/,
    why: 'a cone stands out of each drum and the point is on the cone: the light fills the drum round it',
    at: [
      [1.93, 3.66, -4.64, 0.55],
      [-1.93, 3.66, -4.64, 0.55],
    ],
  },
  {
    of: /^pod_racer_(one|light_bending)$/,
    why: 'each engine runs out in a long cone and the point hangs behind its tip: the light is the ring round the tip',
    at: [
      [2.86, 2.85, -4.46, 0.36],
      [-2.86, 2.85, -4.46, 0.36],
    ],
  },
  {
    of: /^pod_racer_balta_podracer$/,
    why: 'the points stand on the drums\' sides, far ahead of the blunt round ends the engines blow from',
    at: [
      [2.9, 3.36, -7.76, 0.26],
      [-2.9, 3.36, -7.76, 0.26],
      [1.84, 1.55, -7.76, 0.26],
      [-1.84, 1.55, -7.76, 0.26],
    ],
  },
  {
    of: /^(lambda|gunship_imperial)$/,
    why: 'the point stands on a flat panel beside the fin; the same hull flown by others has pieces that light its two bands alone',
    not: /exhaust[34]/,
  },
];

// ---- whose colours -------------------------------------------------------------------------------------------------------------

/** Which family a machine's engines burn in, by its id: the first line that fits. The X, Y and A-wing, the corvette, the N-1, the great wedge and the Falcon by their pictures; the rest beside the one they are nearest. */
export const FAMILIES: readonly [RegExp, EngineFamily][] = [
  [/star_destroyer|lambda|imperial_gunboat|gunship_imperial|eow_imperial/, 'destroyer'],
  [/tie|decimator|imperial/, 'imperial'],
  [/yt1300|yt2400|ykl37r|firespray/, 'falcon'],
  [/naboo|n1$|arc170|vwing|jedi_starfighter|havoc|sorosuub|republic|droid_fighter|grievous/, 'republic'],
  [/xwing|bwing|z95|twing/, 'xwing'],
  [/ywing/, 'ywing'],
  [/awing/, 'awing'],
  [/snow_?speeder|rebel|corellian_corvette|nebulon/, 'corvette'],
];

export function familyOf(id: string, sort: NozzleSource['sort']): EngineFamily {
  if (sort === 'pod') return 'pod';
  if (sort === 'speeder') return 'speeder';
  for (const [name, family] of FAMILIES) if (name.test(id)) return family;
  return 'amber';
}

// ---- read off a model ----------------------------------------------------------------------------------------------------------

const POINT_GLOW = /engine_?glow/i;
const POINT_EXHAUST = /exhaust|thrust/i;
/** What an engine's or a booster's own part may call its glow point besides. */
const PART_GLOW = /glow/i;

/** What `gather` reads of a machine's definition. */
export interface NozzleOwner {
  id: string;
  kind: string;
  source: string;
  thrusters?: string[];
  /** A pod put together from two: whose engines it wears. */
  hybrid?: { engines: string } | null;
}

/** What sort of machine it is to the rule. An animal, a walker, a chair, a senator's stand, a droid on a wheel and what is worn on the back have no engine; what flies or hovers has. */
export function sortOf(def: NozzleOwner): NozzleSource['sort'] {
  if (def.kind === 'ship') return 'ship';
  if (def.source === 'creature' || def.kind === 'ground' || /chair|jetpack|ric_920|senate_pod/.test(def.id)) return 'none';
  return def.kind === 'podracer' ? 'pod' : 'speeder';
}

const inverse = new THREE.Matrix4();
const rel = new THREE.Matrix4();
const corner = new THREE.Vector3();

/** What of a model the rule reads, before anything is measured: found again on every copy of it, in the same order. */
interface Found {
  /** The nodes a row may be carried by: every hardpoint, then every "on" piece. */
  nodes: THREE.Object3D[];
  named: { node: THREE.Object3D; name: string; part: THREE.Object3D | null }[];
  pieces: { node: THREE.Object3D; meshes: THREE.Mesh[] }[];
  meshes: THREE.Mesh[];
  /** The machine and every part file on it: two copies with the same key have the same rows. */
  key: string;
}
function find(model: THREE.Object3D, id: string): Found {
  const f: Found = { nodes: [], named: [], pieces: [], meshes: [], key: id };
  const walk = (o: THREE.Object3D, part: THREE.Object3D | null, piece: { meshes: THREE.Mesh[] } | null): void => {
    const u = o.userData;
    if (u.cockpit === true || cellIndexOf(o) > 0) return;
    if (u.attachment !== undefined) part = o;
    if (typeof u.shapeFile === 'string') f.key += `|${u.shapeFile}`;
    if (u.on !== undefined) {
      const mine = { node: o, meshes: [] };
      f.pieces.push(mine);
      piece = mine;
    }
    const name = hardpointName(o);
    if (name !== null) f.named.push({ node: o, name, part });
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry?.getAttribute('position') && !invisible(m)) (piece?.meshes ?? f.meshes).push(m);
    for (const c of o.children) walk(c, part, piece);
  };
  walk(model, null, null);
  f.nodes.push(...f.named.map((n) => n.node), ...f.pieces.map((p) => p.node));
  return f;
}

/** A model's meshes, points and pieces in `frame`'s own space. The wings are to be shut. */
export function gather(model: THREE.Object3D, frame: THREE.Object3D, def: NozzleOwner, f: Found = find(model, def.id)): { source: NozzleSource; nodes: THREE.Object3D[]; key: string } {
  frame.updateMatrixWorld(true);
  model.updateMatrixWorld(true);
  inverse.copy(frame.matrixWorld).invert();
  const sort = sortOf(def);
  const slotOf = (o: THREE.Object3D | null): string => {
    for (let n = o; n && n !== model.parent; n = n.parent) if (typeof n.userData.slot === 'string') return n.userData.slot as string;
    return '';
  };
  // A pod's and a bike's engine points are numbered; which of them blow is the racer's own rule.
  const place = (o: THREE.Object3D): THREE.Vector3 => corner.setFromMatrixPosition(o.matrixWorld).applyMatrix4(inverse);
  const numbered = sort === 'pod' || sort === 'speeder' ? f.named.map((n) => ({ name: n.name, x: place(n.node).x, z: place(n.node).z })) : [];
  const blows = new Set([...(def.thrusters ?? []), ...(numbered.length ? racerThrusters(numbered, sort === 'pod' ? 'pod' : 'bike') : [])]);
  let points: NozzlePoint[] = [];
  const hand = BY_HAND.find((h) => h.of.test(def.hybrid?.engines ?? def.id));
  f.named.forEach((n, by) => {
    if (hand?.not?.test(n.name) && n.part === null) return;
    const slot = slotOf(n.node);
    const tier = POINT_GLOW.test(n.name) || (PART_GLOW.test(n.name) && /^(engine|booster)/.test(slot)) ? 0 : blows.has(n.name) ? 1 : POINT_EXHAUST.test(n.name) ? 2 : -1;
    if (tier < 0) return;
    rel.multiplyMatrices(inverse, n.node.matrixWorld);
    const e = rel.elements;
    points.push({ tier, at: [e[12], e[13], e[14]], z: unit([e[8], e[9], e[10]]), booster: slot.startsWith('booster'), part: n.part !== null, by });
  });
  if (hand?.at) {
    // A place written out rides whatever carries the game's point it stands for.
    const own = points.filter((p) => !p.booster);
    points = points.filter((p) => p.booster);
    rel.multiplyMatrices(inverse, model.matrixWorld);
    for (const p of hand.at) {
      const at = corner.set(p[0], p[1], p[2]).applyMatrix4(rel).toArray();
      const off = (o: NozzlePoint): number => (o.at[0] - at[0]) ** 2 + (o.at[1] - at[1]) ** 2 + (o.at[2] - at[2]) ** 2;
      const by = own.reduce<NozzlePoint | null>((best, o) => (!best || off(o) < off(best) ? o : best), null)?.by ?? -1;
      points.push({ tier: 0, at, z: [0, 0, 1], booster: false, part: false, sure: p[3] ?? true, by });
    }
  }
  const skin: number[] = [];
  for (const m of f.meshes) triangles(m, skin);
  const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (let i = 0; i < skin.length; i++) {
    box.min[i % 3] = Math.min(box.min[i % 3], skin[i]);
    box.max[i % 3] = Math.max(box.max[i % 3], skin[i]);
  }
  return {
    source: {
      skin,
      points,
      pieces: f.pieces.map((p, i) => {
        const tris: number[] = [];
        for (const m of p.meshes) triangles(m, tris);
        return { tris, booster: p.node.userData.on === 'booster', by: f.named.length + i };
      }),
      box,
      sort,
    },
    nodes: f.nodes,
    key: f.key,
  };
}

/** Whether nothing of a mesh is drawn (a room's collision pane). */
function invisible(m: THREE.Mesh): boolean {
  const mats = Array.isArray(m.material) ? m.material : [m.material];
  return mats.length > 0 && mats.every((x) => x?.userData?.invisible === true);
}

/** A mesh's triangles in the space `inverse` takes the world's into, a skinned one's as its skeleton holds it. */
function triangles(m: THREE.Mesh, out: number[]): void {
  const pos = m.geometry.getAttribute('position');
  const index = m.geometry.getIndex();
  const n = index ? index.count : pos.count;
  rel.multiplyMatrices(inverse, m.matrixWorld);
  const at = new Float64Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    m.getVertexPosition(i, corner).applyMatrix4(rel);
    at[i * 3] = corner.x;
    at[i * 3 + 1] = corner.y;
    at[i * 3 + 2] = corner.z;
  }
  for (let i = 0; i + 2 < n; i += 3)
    for (let k = 0; k < 3; k++) {
      const j = (index ? index.getX(i + k) : i + k) * 3;
      out.push(at[j], at[j + 1], at[j + 2]);
    }
}

// ---- on the model --------------------------------------------------------------------------------------------------------------

/** One nozzle on a machine that stands in the world: its row, and a node of its own under whatever carries it. */
export interface Nozzle {
  /** Stands in the middle of the light, its z the way the exhaust leaves, its y a band's short way (the row's `up`). */
  readonly object: THREE.Object3D;
  /** The game's own point this nozzle stands for, turned as the game turned it: its own effects blow by that turn (`engineFx.ts`). Null on a machine without one. */
  readonly point: THREE.Object3D | null;
  readonly a: number;
  readonly b: number;
  readonly band: boolean;
  readonly ends: number;
  readonly bow: number;
  readonly spike: Spike;
  readonly booster: boolean;
  /** 0 to 1 and its own, so no two fires turn or flicker alike. */
  readonly seed: number;
  /** Which side of the machine it is on: 0 the pilot's left (+x), 1 the right. A pod's two engines each have a thrust of their own. */
  readonly side: 0 | 1;
}
export interface MachineNozzles {
  /** The engines, then the boosters. */
  nozzles: Nozzle[];
  family: EngineFamily;
  /** The machine's length in metres. */
  long: number;
}

const still = new THREE.Object3D();
const across = new THREE.Vector3();
const short = new THREE.Vector3();
const out = new THREE.Vector3();

/** A joint of a skinned machine: which of its meshes, and which joint of that mesh's skeleton. The same two numbers on every copy. */
type Joint = readonly [mesh: number, bone: number];

/**
 * For each row, the joint that moves the metal nearest it, or null where that metal is not skinned. The game's point may hang on another joint than
 * the engine it stands in, and the two part as soon as the machine is posed.
 */
function jointsAt(meshes: readonly THREE.Mesh[], frame: THREE.Object3D, rows: readonly NozzleRow[]): (Joint | null)[] {
  const near = rows.map(() => Infinity);
  const joints = rows.map((): Joint | null => null);
  inverse.copy(frame.matrixWorld).invert();
  meshes.forEach((m, k) => {
    const skinned = (m as THREE.SkinnedMesh).isSkinnedMesh;
    const { position, skinIndex, skinWeight } = m.geometry.attributes;
    rel.multiplyMatrices(inverse, m.matrixWorld);
    for (let i = 0; i < position.count; i++) {
      m.getVertexPosition(i, corner).applyMatrix4(rel);
      for (let r = 0; r < rows.length; r++) {
        const at = rows[r].at;
        const off = (corner.x - at[0]) ** 2 + (corner.y - at[1]) ** 2 + (corner.z - at[2]) ** 2;
        if (off >= near[r]) continue;
        near[r] = off;
        let most = 0;
        if (skinned) for (let c = 1; c < 4; c++) if (skinWeight.getComponent(i, c) > skinWeight.getComponent(i, most)) most = c;
        joints[r] = skinned ? [k, skinIndex.getComponent(i, most)] : null;
      }
    }
  });
  return joints;
}

/** Which of the game's own points a row stands for: the one it was read from, else the nearest of its sort's best; -1 where the machine has none. */
function pointOf(s: NozzleSource, row: NozzleRow): number {
  const own = s.points.filter((p) => p.booster === row.booster);
  if (own.some((p) => p.by === row.by)) return row.by;
  const best = Math.min(...own.map((p) => p.tier));
  const off = (p: NozzlePoint): number => (p.at[0] - row.at[0]) ** 2 + (p.at[1] - row.at[1]) ** 2 + (p.at[2] - row.at[2]) ** 2;
  return own.filter((p) => p.tier === best).sort((p, q) => off(p) - off(q))[0]?.by ?? -1;
}

interface KeptRow {
  row: NozzleRow;
  /** The game's own point it stands for (`pointOf`). */
  point: number;
  joint: Joint | null;
  /** Where the nozzle stands under what carries it. */
  local: THREE.Matrix4;
}

/** Every machine's rows, each worked out the first time a copy of it is made and hung on every copy after. */
export class NozzleTable {
  private readonly kept = new Map<string, { rows: KeptRow[]; long: number }>();
  /** How many nozzles have been hung on all machines together: each one's seed comes of it, so two machines alike side by side do not flicker in step. */
  private hung = 0;

  /**
   * The nozzles of a model, each hung on what carries it, so one on a wing or a swaying engine goes with it. The game's own "on" pieces are out of
   * sight since they were hung (`markOn`): their outline is in the rows. `wings` are shut while it is read and put back as they stood. A skinned
   * one is to be at rest.
   */
  hang(model: THREE.Object3D, def: NozzleOwner, wings: readonly Wing[] = []): MachineNozzles {
    const f = find(model, def.id);
    let kept = this.kept.get(f.key);
    if (!kept) {
      const open = wings.map((w) => w.open);
      for (const w of wings) poseWing(w, 0);
      const frame = model.parent ?? still;
      const { source } = gather(model, frame, def, f);
      kept = { rows: [], long: source.box.max[2] - source.box.min[2] };
      const rows = nozzleRows(source);
      const joints = f.meshes.some((m) => (m as THREE.SkinnedMesh).isSkinnedMesh) ? jointsAt(f.meshes, frame, rows) : [];
      for (const [i, row] of rows.entries()) {
        const joint = joints[i] ?? null;
        const local = new THREE.Matrix4().makeBasis(across.crossVectors(short.fromArray(row.up), out.fromArray(row.dir)), short, out).setPosition(...row.at);
        local.premultiply(frame.matrixWorld).premultiply(inverse.copy(this.carrier(f, model, row, joint).matrixWorld).invert());
        kept.rows.push({ row, point: pointOf(source, row), joint, local });
      }
      wings.forEach((w, i) => poseWing(w, open[i]));
      this.kept.set(f.key, kept);
    }
    const nozzles = kept.rows.map(({ row, point, joint, local }): Nozzle => {
      const object = new THREE.Object3D();
      object.name = 'nozzle';
      local.decompose(object.position, object.quaternion, object.scale);
      object.updateMatrix();
      this.carrier(f, model, row, joint).add(object);
      return { object, point: f.nodes[point] ?? null, a: row.a, b: row.b, band: row.band, ends: row.ends, bow: row.bow, spike: row.spike, booster: row.booster, seed: (this.hung++ * 0.618034) % 1, side: row.at[0] >= 0 ? 0 : 1 };
    });
    return { nozzles, family: familyOf(def.id, sortOf(def)), long: kept.long };
  }

  private carrier(f: Found, model: THREE.Object3D, row: NozzleRow, joint: Joint | null): THREE.Object3D {
    return (joint ? (f.meshes[joint[0]] as THREE.SkinnedMesh).skeleton.bones[joint[1]] : f.nodes[row.by]) ?? model;
  }
}
