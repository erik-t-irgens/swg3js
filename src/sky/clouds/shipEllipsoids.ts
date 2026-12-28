// A ship as a few ellipsoids, for the shade it lays on the clouds: three that read as that ship from above (a body and its wings, a wedge from
// its narrow end to its wide one), and one that holds it all, for a ship too far off for its shape to matter.
//
// They are fitted once to the hull's own simple collision parts (`solidParts`): the parts' skins are cut into small pieces, the pieces are
// shared out among three ellipsoids in some forty ways (cut across at two places, a middle and two sides, a nose and two rear corners), and the
// way whose outline from above lies closest over the hull's own is kept. What is kept of each is its
// pieces' weight, middle and spread, by what those pieces ride: so an ellipsoid of a wing goes with the wing as it opens, and working the
// ellipsoids of a moment (`shapesInto`) is a few dozen sums and makes nothing.
import * as THREE from 'three';
import type { SolidPart } from '../../vehicles/hullShapes.ts';
import { wrapOf } from '../../vehicles/hullWrap.ts';
import { SHAPE_FLOATS } from './cloudGlow.ts';

/** The most ellipsoids one ship is. */
export const SHIP_ELLIPSOIDS = 3;

/**
 * An ellipsoid's half axis for a spread of one: a flat plate's, seen square on, whose outline it should cover as much as (a disc's is exactly
 * two, a square's a little over). A hull is mostly plates.
 */
const HALF_AXIS = 2.05;

/** What a hull is kept as. */
export interface ShipShape {
  /** Its longest side, metres. */
  long: number;
  /** What its pieces ride: the ship itself first, then each part that moves. */
  riders: THREE.Object3D[];
  /** The three's sums and the one's: `ROW` numbers a pair of an ellipsoid and what rides, and how many pairs. */
  three: Float64Array;
  threeRows: number;
  one: Float64Array;
  oneRows: number;
  /** How closely the three lie over the hull's outline from above, nought to one, and which way of beginning gave it (the report's). */
  fit: number;
  way: string;
}

/** [0] which ellipsoid, [1] which rider, [2] the pieces' area, [3..5] their middle in the rider's frame, [6..11] their spread there: xx, xy, xz, yy, yz, zz. */
const ROW = 12;

/** The pieces: six numbers each, their middle in the ship's frame, their area, their rider and their middle's row in `own` (the rider's frame, and the piece's own spread there). */
interface Pieces {
  n: number;
  x: Float64Array;
  y: Float64Array;
  z: Float64Array;
  area: Float64Array;
  rider: Uint16Array;
  own: Float64Array;
}

/** A hull's shape worked from its parts, all at once; null for one with none. */
export function shipShapeOf(ship: THREE.Object3D, parts: readonly SolidPart[]): ShipShape | null {
  const work = shipShapeWork(ship, parts);
  for (;;) {
    const w = work.next();
    if (w.done) return w.value;
  }
}

/**
 * The same a little at a time: some fifty milliseconds of work the first time in a session, so whoever asks for it in play does a few of its
 * steps between two frames. Where the parts stand is read in the first step, whatever the ship does meanwhile.
 */
export function* shipShapeWork(ship: THREE.Object3D, parts: readonly SolidPart[]): Generator<void, ShipShape | null> {
  ship.updateMatrixWorld(true);
  const inverse = ship.matrixWorld.clone().invert();
  const places = parts.map((part) => new THREE.Matrix4().multiplyMatrices(inverse, part.frame.matrixWorld));
  const riders: THREE.Object3D[] = [ship];
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  const skins: { corners: Float64Array; at: Float64Array; tris: number[]; rider: number }[] = [];
  const p = new THREE.Vector3();
  for (const [i, part] of parts.entries()) {
    yield;
    const w = wrapOf(part.points, 0.01);
    if (!w) continue;
    const toShip = places[i];
    let rider = 0;
    if (part.moving) {
      rider = riders.indexOf(part.frame);
      if (rider < 0) rider = riders.push(part.frame) - 1;
    }
    const at = new Float64Array(w.corners.length);
    for (let j = 0; j < at.length; j += 3) {
      p.set(w.corners[j], w.corners[j + 1], w.corners[j + 2]).applyMatrix4(toShip).toArray(at, j);
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], at[j + k]);
        hi[k] = Math.max(hi[k], at[j + k]);
      }
    }
    skins.push({ corners: rider ? w.corners : at, at, tris: w.tris, rider });
  }
  if (!skins.length) return null;
  const long = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  if (!(long > 0)) return null;
  const pieces = yield* cut(skins, long / 12);
  yield;
  const plan = outlineOf(skins, lo, hi);
  const w = hi[0] - lo[0];
  const l = hi[2] - lo[2];
  const midX = (lo[0] + hi[0]) / 2;
  // The ways of beginning: cut across at two places along the ship, a middle and two sides, a nose and two rear corners, a body and what lies
  // across it, each at several places. All but the last few are taken as they are cut, so a ship that is the same on both sides has a shade that is.
  const side = (i: number, share: number): number => (pieces.x[i] < midX - w * share ? 1 : pieces.x[i] > midX + w * share ? 2 : 0);
  const along = (i: number): number => (pieces.z[i] - lo[2]) / l;
  const ways: { way: string; begin: (i: number) => number; settle: boolean }[] = [];
  for (let a = 1; a < 7; a++) for (let b = a + 1; b < 8; b++) ways.push({ way: `cut across at ${a} and ${b} eighths`, begin: (i) => (along(i) * 8 < a ? 0 : along(i) * 8 < b ? 1 : 2), settle: false });
  for (const s of [1 / 12, 1 / 8, 1 / 6, 1 / 4, 2 / 5]) {
    ways.push({ way: 'a middle and two sides', begin: (i) => side(i, s), settle: false });
    ways.push({ way: 'a body and what lies across it', begin: (i) => (side(i, s) ? 1 : 0), settle: false });
  }
  for (const s of [3 / 8, 1 / 2, 5 / 8]) ways.push({ way: 'a nose and two rear corners', begin: (i) => (along(i) > s ? 0 : pieces.x[i] < midX ? 1 : 2), settle: false });
  ways.push({ way: 'a slim middle and two sides, settled', begin: (i) => side(i, 1 / 12), settle: true });
  ways.push({ way: 'a nose and two rear corners, settled', begin: (i) => (along(i) > 0.5 ? 0 : pieces.x[i] < midX ? 1 : 2), settle: true });
  ways.push({ way: 'a body and what lies across it, settled', begin: (i) => (side(i, 1 / 8) ? 1 : 0), settle: true });
  let share: Uint8Array | null = null;
  let fit = -1;
  let way = '';
  for (const o of ways) {
    const s = o.settle ? yield* settle(pieces, o.begin, long) : Uint8Array.from({ length: pieces.n }, (_, i) => o.begin(i));
    yield;
    // (Settled ones lean to one side as often as not: they must be plainly closer.)
    const f = plan.over(pieces, s) - (o.settle ? 0.05 : 0);
    if (f > fit) {
      share = s;
      fit = f;
      way = o.way;
    }
    yield;
  }
  const three = yield* sums(pieces, share!, riders.length);
  yield;
  const all = yield* sums(pieces, new Uint8Array(pieces.n), riders.length);
  return { long, riders, three: three.rows, threeRows: three.n, one: all.rows, oneRows: all.n, fit, way };
}

/** The skins' triangles halved along their longest side until none is longer than `most`. */
function* cut(skins: readonly { corners: Float64Array; at: Float64Array; tris: number[]; rider: number }[], most: number): Generator<void, Pieces> {
  const out: number[][] = [];
  for (const s of skins) {
    for (let t = 0; t < s.tris.length; t += 3) {
      yield;
      const stack = [[0, 1, 2].map((k) => [...s.at.subarray(s.tris[t + k] * 3, s.tris[t + k] * 3 + 3), ...s.corners.subarray(s.tris[t + k] * 3, s.tris[t + k] * 3 + 3)])];
      while (stack.length) {
        const [a, b, c] = stack.pop()!;
        const far = (u: number[], v: number[]): number => (u[0] - v[0]) ** 2 + (u[1] - v[1]) ** 2 + (u[2] - v[2]) ** 2;
        const ab = far(a, b);
        const bc = far(b, c);
        const ca = far(c, a);
        const top = Math.max(ab, bc, ca);
        if (top > most * most) {
          const [u, v, o] = top === ab ? [a, b, c] : top === bc ? [b, c, a] : [c, a, b];
          const mid = u.map((x, i) => (x + v[i]) / 2);
          stack.push([u, mid, o], [mid, v, o]);
          continue;
        }
        const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
        const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
        const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        const m = [3, 4, 5].map((k) => (a[k] + b[k] + c[k]) / 3);
        // The piece's own spread about its middle, in its rider's frame.
        const spread = [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]].map(([i, j]) => [a, b, c].reduce((q, v) => q + (v[3 + i] - m[i]) * (v[3 + j] - m[j]), 0) / 12);
        out.push([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3, Math.sqrt(nx * nx + ny * ny + nz * nz) / 2, s.rider, ...m, ...spread]);
      }
    }
  }
  const n = out.length;
  const P: Pieces = { n, x: new Float64Array(n), y: new Float64Array(n), z: new Float64Array(n), area: new Float64Array(n), rider: new Uint16Array(n), own: new Float64Array(n * 9) };
  out.forEach((o, i) => {
    P.x[i] = o[0];
    P.y[i] = o[1];
    P.z[i] = o[2];
    P.area[i] = o[3];
    P.rider[i] = o[4];
    P.own.set(o.slice(5), i * 9);
  });
  return P;
}

/** Each piece given to the ellipsoid it lies deepest in, the ellipsoids worked again from what they were given, until nothing changes hands. */
function* settle(P: Pieces, begin: (i: number) => number, long: number): Generator<void, Uint8Array> {
  const share = new Uint8Array(P.n);
  for (let i = 0; i < P.n; i++) share[i] = begin(i);
  const least = (long / 60) ** 2;
  for (let turn = 0; turn < 24; turn++) {
    yield;
    const at = [0, 1, 2].map((k) => {
      const m = spreadOf(P, share, k, least);
      return m && { ...m, inv: invert(m.c) };
    });
    let moved = 0;
    for (let i = 0; i < P.n; i++) {
      let to = share[i];
      let best = Infinity;
      for (let k = 0; k < 3; k++) {
        const e = at[k];
        if (!e) continue;
        const x = P.x[i] - e.x;
        const y = P.y[i] - e.y;
        const z = P.z[i] - e.z;
        const v = e.inv.m;
        const d = v[0] * x * x + v[3] * y * y + v[5] * z * z + 2 * (v[1] * x * y + v[2] * x * z + v[4] * y * z) + Math.log(e.inv.det);
        if (d < best) {
          best = d;
          to = k;
        }
      }
      if (to !== share[i]) {
        share[i] = to;
        moved++;
      }
    }
    if (!moved) break;
  }
  return share;
}

/** The middle and the spread, in the ship's frame, of the pieces one ellipsoid holds; null for one with nothing. */
function spreadOf(P: Pieces, share: Uint8Array, k: number, least: number): { x: number; y: number; z: number; c: number[] } | null {
  let w = 0;
  let x = 0;
  let y = 0;
  let z = 0;
  for (let i = 0; i < P.n; i++) {
    if (share[i] !== k) continue;
    w += P.area[i];
    x += P.area[i] * P.x[i];
    y += P.area[i] * P.y[i];
    z += P.area[i] * P.z[i];
  }
  if (!(w > 0)) return null;
  x /= w;
  y /= w;
  z /= w;
  const c = [least, 0, 0, least, 0, least];
  for (let i = 0; i < P.n; i++) {
    if (share[i] !== k) continue;
    const a = P.area[i] / w;
    const u = P.x[i] - x;
    const v = P.y[i] - y;
    const t = P.z[i] - z;
    c[0] += a * u * u;
    c[1] += a * u * v;
    c[2] += a * u * t;
    c[3] += a * v * v;
    c[4] += a * v * t;
    c[5] += a * t * t;
  }
  return { x, y, z, c };
}

function invert(c: readonly number[]): { m: number[]; det: number } {
  const [a, b, d, e, f, g] = c;
  const A = e * g - f * f;
  const B = d * f - b * g;
  const D = b * f - d * e;
  const det = a * A + b * B + d * D;
  return { det, m: [A / det, B / det, D / det, (a * g - d * d) / det, (b * d - a * f) / det, (a * e - b * b) / det] };
}

/** The sums kept: a row for each ellipsoid and each rider that shares in it. */
function* sums(P: Pieces, share: Uint8Array, riders: number): Generator<void, { rows: Float64Array; n: number }> {
  const all: number[][] = [];
  for (let k = 0; k < SHIP_ELLIPSOIDS; k++) {
    for (let r = 0; r < riders; r++) {
      const m = new Float64Array(10);
      yield;
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < P.n; i++) {
          if (share[i] !== k || P.rider[i] !== r) continue;
          const a = P.area[i];
          const o = i * 9;
          if (!pass) {
            m[0] += a;
            for (let j = 0; j < 3; j++) m[1 + j] += a * P.own[o + j];
            continue;
          }
          const w = a / m[0];
          const x = P.own[o] - m[1];
          const y = P.own[o + 1] - m[2];
          const z = P.own[o + 2] - m[3];
          m[4] += w * (x * x + P.own[o + 3]);
          m[5] += w * (x * y + P.own[o + 4]);
          m[6] += w * (x * z + P.own[o + 5]);
          m[7] += w * (y * y + P.own[o + 6]);
          m[8] += w * (y * z + P.own[o + 7]);
          m[9] += w * (z * z + P.own[o + 8]);
        }
        if (!(m[0] > 0)) break;
        if (!pass) for (let j = 1; j < 4; j++) m[j] /= m[0];
      }
      if (m[0] > 0) all.push([k, r, ...m]);
    }
  }
  return { rows: Float64Array.from(all.flat()), n: all.length };
}

/** The hull's outline from above, on a grid, and how closely three ellipsoids lie over it: what both cover over what either does. */
function outlineOf(skins: readonly { at: Float64Array; tris: number[] }[], lo: readonly number[], hi: readonly number[]): { over(P: Pieces, share: Uint8Array): number } {
  const N = 48;
  const x0 = lo[0] - (hi[0] - lo[0]) * 0.15;
  const z0 = lo[2] - (hi[2] - lo[2]) * 0.15;
  const dx = ((hi[0] - lo[0]) * 1.3) / N;
  const dz = ((hi[2] - lo[2]) * 1.3) / N;
  const solid = new Uint8Array(N * N);
  for (const s of skins) {
    for (let t = 0; t < s.tris.length; t += 3) {
      const [a, b, c] = [s.tris[t] * 3, s.tris[t + 1] * 3, s.tris[t + 2] * 3];
      const [ax, az, bx, bz, cx, cz] = [s.at[a], s.at[a + 2], s.at[b], s.at[b + 2], s.at[c], s.at[c + 2]];
      const turn = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
      if (!turn) continue;
      for (let j = Math.max(0, Math.floor((Math.min(az, bz, cz) - z0) / dz)); j < N && z0 + j * dz < Math.max(az, bz, cz); j++) {
        for (let i = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / dx)); i < N && x0 + i * dx < Math.max(ax, bx, cx); i++) {
          const x = x0 + (i + 0.5) * dx;
          const z = z0 + (j + 0.5) * dz;
          const u = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / turn;
          const v = ((cx - bx) * (z - bz) - (cz - bz) * (x - bx)) / turn;
          const w = ((ax - cx) * (z - cz) - (az - cz) * (x - cx)) / turn;
          if (u >= 0 && v >= 0 && w >= 0) solid[j * N + i] = 1;
        }
      }
    }
  }
  return {
    over(P, share) {
      const e = [0, 1, 2].map((k) => spreadOf(P, share, k, 1e-6)).filter((m) => m !== null);
      let both = 0;
      let either = 0;
      for (let j = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const x = x0 + (i + 0.5) * dx;
          const z = z0 + (j + 0.5) * dz;
          let on = 0;
          for (const m of e) {
            const det = m.c[0] * m.c[5] - m.c[2] * m.c[2];
            const u = x - m.x;
            const v = z - m.z;
            if ((m.c[5] * u * u - 2 * m.c[2] * u * v + m.c[0] * v * v) / det < HALF_AXIS * HALF_AXIS) on = 1;
          }
          both += on & solid[j * N + i];
          either += on | solid[j * N + i];
        }
      }
      return either ? both / either : 0;
    },
  };
}

// ---------------------------------------------------------------- a moment's

const W = new Float64Array(SHIP_ELLIPSOIDS);
const M = new Float64Array(SHIP_ELLIPSOIDS * 9);

/**
 * A ship's ellipsoids as it stands now, written into rows of `SHAPE_FLOATS` from row `at` on, their middles in world metres, each with a share of
 * one; `SHAPES_MADE[0]` says how many. `three` for all it has, else the one that holds it. The riders' own places must be this frame's
 * (`updateWorldMatrix` is asked for those that move). Makes nothing.
 */
export const SHAPES_MADE = new Int32Array(1);
export function shapesInto(s: ShipShape, three: boolean, out: Float64Array, at: number): void {
  const rows = three ? s.three : s.one;
  const n = three ? s.threeRows : s.oneRows;
  W.fill(0);
  M.fill(0);
  const ge = s.riders[0].matrixWorld.elements;
  const gx = ge[12];
  const gy = ge[13];
  const gz = ge[14];
  for (let i = 1; i < s.riders.length; i++) s.riders[i].updateWorldMatrix(true, false);
  for (let i = 0; i < n; i++) {
    const r = i * ROW;
    const k = rows[r] | 0;
    const e = s.riders[rows[r + 1] | 0].matrixWorld.elements;
    const w = rows[r + 2];
    const mx = rows[r + 3];
    const my = rows[r + 4];
    const mz = rows[r + 5];
    // The middle, from the ship's own place; and the spread turned with what it rides.
    const x = e[0] * mx + e[4] * my + e[8] * mz + e[12] - gx;
    const y = e[1] * mx + e[5] * my + e[9] * mz + e[13] - gy;
    const z = e[2] * mx + e[6] * my + e[10] * mz + e[14] - gz;
    W[k] += w;
    const q = k * 9;
    M[q] += w * x;
    M[q + 1] += w * y;
    M[q + 2] += w * z;
    const a = rows[r + 6];
    const b = rows[r + 7];
    const c = rows[r + 8];
    const d = rows[r + 9];
    const f = rows[r + 10];
    const g = rows[r + 11];
    let j = q + 3;
    for (let u = 0; u < 3; u++) {
      const tx = e[u] * a + e[4 + u] * b + e[8 + u] * c;
      const ty = e[u] * b + e[4 + u] * d + e[8 + u] * f;
      const tz = e[u] * c + e[4 + u] * f + e[8 + u] * g;
      const pu = u === 0 ? x : u === 1 ? y : z;
      for (let v = u; v < 3; v++) {
        const pv = v === 0 ? x : v === 1 ? y : z;
        M[j++] += w * (tx * e[v] + ty * e[4 + v] + tz * e[8 + v] + pu * pv);
      }
    }
  }
  let made = 0;
  for (let k = 0; k < SHIP_ELLIPSOIDS; k++) {
    if (!(W[k] > 0)) continue;
    const q = k * 9;
    const x = M[q] / W[k];
    const y = M[q + 1] / W[k];
    const z = M[q + 2] / W[k];
    const h = HALF_AXIS * HALF_AXIS;
    const least = 1e-4;
    const xx = h * (M[q + 3] / W[k] - x * x) + least;
    const xy = h * (M[q + 4] / W[k] - x * y);
    const xz = h * (M[q + 5] / W[k] - x * z);
    const yy = h * (M[q + 6] / W[k] - y * y) + least;
    const yz = h * (M[q + 7] / W[k] - y * z);
    const zz = h * (M[q + 8] / W[k] - z * z) + least;
    // The spread's root, one corner of it nought: three ways that carry a ball into this ellipsoid.
    const o = (at + made) * SHAPE_FLOATS;
    const l = Math.sqrt(xx);
    const ly = xy / l;
    const lz = xz / l;
    const m = Math.sqrt(Math.max(yy - ly * ly, least));
    const mz = (yz - lz * ly) / m;
    out[o] = x + gx;
    out[o + 1] = y + gy;
    out[o + 2] = z + gz;
    out[o + 3] = l;
    out[o + 4] = ly;
    out[o + 5] = lz;
    out[o + 6] = 0;
    out[o + 7] = m;
    out[o + 8] = mz;
    out[o + 9] = 0;
    out[o + 10] = 0;
    out[o + 11] = Math.sqrt(Math.max(zz - lz * lz - mz * mz, least));
    out[o + 12] = 1;
    made++;
  }
  SHAPES_MADE[0] = made;
}
