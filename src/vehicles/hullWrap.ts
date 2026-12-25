// The convex wrap a hull's simple outline is made of, and the few facts of the shapes file its maker and its reader share
// (tools/swg/hullshapes.mjs writes it on each player's own machine, hullShapes.ts reads it in the game). Plain numbers and
// nothing imported: a release's converter carries this file and no three.

/** The converter's file, at the root of the converted content (it spans the ships', the gallery's and the travel packs). */
export const HULL_SHAPES_FILE = 'hull-shapes.json';
/** Bumped when the parts are made another way, so `status` asks for the file again. */
export const HULL_SHAPES_FORMAT = 4;
/**
 * A thing a space zone stands that reaches further than this from its own middle point (m) is solid as a whole for as long as
 * its place is loaded, wherever the player is (`LayoutStreamer`), and the converter makes a shell for it.
 */
export const HUGE_RADIUS = 600;
/** The most corners one part has: what a contact costs grows with them. */
export const PART_CORNERS = 40;

/** A convex wrap: its corners, its triangles (corner numbers, three each) and each triangle's plane (its way out, and how far along it). */
export interface Wrap {
  corners: Float64Array;
  tris: number[];
  planes: Float64Array;
}

/** One face while a wrap is being made: its corners, its plane, the points standing over it and the farthest of them. */
interface Face {
  v: [number, number, number];
  x: number;
  y: number;
  z: number;
  d: number;
  over: number[];
  top: number;
  far: number;
}

/**
 * The convex wrap of some points (x, y, z each), a corner at a time: the point standing farthest out first, until none stands
 * out by `eps` metres or it has `most` corners. So few corners make a close wrap, and the ones left out are the least missed.
 * A flat plate is given a little thickness, since the engine makes nothing of one. Null for points along one line.
 */
export function wrapOf(p: ArrayLike<number>, eps: number, most = PART_CORNERS): Wrap | null {
  const n = Math.floor(p.length / 3);
  if (n < 3) return null;
  // The first four: the widest pair along an axis, the point farthest off their line, the point farthest off that plane.
  const lo = [0, 0, 0];
  const hi = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      if (p[i * 3 + k] < p[lo[k] * 3 + k]) lo[k] = i;
      if (p[i * 3 + k] > p[hi[k] * 3 + k]) hi[k] = i;
    }
  }
  let axis = 0;
  for (let k = 1; k < 3; k++) if (p[hi[k] * 3 + k] - p[lo[k] * 3 + k] > p[hi[axis] * 3 + axis] - p[lo[axis] * 3 + axis]) axis = k;
  const a = lo[axis] * 3;
  const b = hi[axis] * 3;
  const ux = p[b] - p[a];
  const uy = p[b + 1] - p[a + 1];
  const uz = p[b + 2] - p[a + 2];
  const long = Math.sqrt(ux * ux + uy * uy + uz * uz);
  if (!(long > 1e-6)) return null;
  let c = -1;
  let best = long * long * 1e-12;
  for (let i = 0; i < n * 3; i += 3) {
    const x = p[i] - p[a];
    const y = p[i + 1] - p[a + 1];
    const z = p[i + 2] - p[a + 2];
    const cx = uy * z - uz * y;
    const cy = uz * x - ux * z;
    const cz = ux * y - uy * x;
    const d = cx * cx + cy * cy + cz * cz;
    if (d > best) {
      best = d;
      c = i;
    }
  }
  if (c < 0) return null;
  const vx = p[c] - p[a];
  const vy = p[c + 1] - p[a + 1];
  const vz = p[c + 2] - p[a + 2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
  nx /= nl;
  ny /= nl;
  nz /= nl;
  let o = -1;
  let far = 0;
  for (let i = 0; i < n * 3; i += 3) {
    const h = Math.abs((p[i] - p[a]) * nx + (p[i + 1] - p[a + 1]) * ny + (p[i + 2] - p[a + 2]) * nz);
    if (h > far) {
      far = h;
      o = i;
    }
  }
  const thin = Math.max(0.01, long * 2e-3);
  if (far < thin) {
    const thick = new Float64Array(n * 6);
    for (let i = 0; i < n * 3; i += 3) {
      for (let s = 0; s < 2; s++) {
        const at = i + s * n * 3;
        const off = s ? -thin : thin;
        thick[at] = p[i] + nx * off;
        thick[at + 1] = p[i + 1] + ny * off;
        thick[at + 2] = p[i + 2] + nz * off;
      }
    }
    return wrapOf(thick, eps, most);
  }
  const face = (i: number, j: number, k: number): Face => {
    const x1 = p[j * 3] - p[i * 3];
    const y1 = p[j * 3 + 1] - p[i * 3 + 1];
    const z1 = p[j * 3 + 2] - p[i * 3 + 2];
    const x2 = p[k * 3] - p[i * 3];
    const y2 = p[k * 3 + 1] - p[i * 3 + 1];
    const z2 = p[k * 3 + 2] - p[i * 3 + 2];
    let x = y1 * z2 - z1 * y2;
    let y = z1 * x2 - x1 * z2;
    let z = x1 * y2 - y1 * x2;
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    x /= l;
    y /= l;
    z /= l;
    return { v: [i, j, k], x, y, z, d: x * p[i * 3] + y * p[i * 3 + 1] + z * p[i * 3 + 2], over: [], top: -1, far: 0 };
  };
  const above = (f: Face, i: number): number => f.x * p[i * 3] + f.y * p[i * 3 + 1] + f.z * p[i * 3 + 2] - f.d;
  const hair = long * 1e-9;
  // The points the wrap's length, width and height end at count for eight times what they stand out by: a flat ship's height is
  // little beside its length, and what is let go of the one is a good share of the other.
  const ends = new Set([...lo, ...hi]);
  /** Each point filed under the face it stands farthest out of; one inside every face is done with. */
  const file = (list: readonly number[], into: readonly Face[]): void => {
    for (const i of list) {
      let to: Face | null = null;
      let h = hair;
      const weight = ends.has(i) ? 8 : 1;
      for (const f of into) {
        const out = above(f, i);
        const e = out > hair ? out * weight : 0;
        if (e > h) {
          h = e;
          to = f;
        }
      }
      if (!to) continue;
      to.over.push(i);
      if (h > to.far) {
        to.far = h;
        to.top = i;
      }
    }
  };
  const four = [a / 3, b / 3, c / 3, o / 3];
  const first = ([[0, 1, 2, 3], [0, 3, 1, 2], [0, 2, 3, 1], [1, 3, 2, 0]] as const).map(([i, j, k, l]) => {
    const f = face(four[i], four[j], four[k]);
    return above(f, four[l]) > 0 ? face(four[i], four[k], four[j]) : f;
  });
  const faces = new Set<Face>(first);
  file(Array.from({ length: n }, (_, i) => i), first);
  for (let corners = 4; corners < most; corners++) {
    let pick: Face | null = null;
    for (const f of faces) if (f.far > (pick ? pick.far : eps)) pick = f;
    if (!pick) break;
    const top = pick.top;
    // Every face the point stands over goes, and the ring they leave is joined to it.
    const loose: number[] = [];
    const ring = new Map<number, [number, number]>();
    for (const f of [...faces]) {
      if (above(f, top) <= hair) continue;
      faces.delete(f);
      for (const i of f.over) if (i !== top) loose.push(i);
      for (let e = 0; e < 3; e++) {
        const i = f.v[e];
        const j = f.v[(e + 1) % 3];
        if (!ring.delete(j * n + i)) ring.set(i * n + j, [i, j]);
      }
    }
    const fresh = [...ring.values()].map(([i, j]) => face(i, j, top));
    for (const f of fresh) faces.add(f);
    file(loose, fresh);
  }
  const number = new Map<number, number>();
  const corners: number[] = [];
  const tris: number[] = [];
  const planes: number[] = [];
  for (const f of faces) {
    for (const i of f.v) {
      let at = number.get(i);
      if (at === undefined) {
        at = corners.length / 3;
        number.set(i, at);
        corners.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      }
      tris.push(at);
    }
    planes.push(f.x, f.y, f.z, f.d);
  }
  return { corners: Float64Array.from(corners), tris, planes: Float64Array.from(planes) };
}

/** A very big hull's shell as the file keeps it: each corner in steps of `step` metres, and three corner numbers a triangle, whole numbers of two bytes each written as text. */
export interface PackedShell {
  step: number;
  points: string;
  tris: string;
}
/** A shell: the closed surface smaller ships meet on a very big hull, corners x, y, z in the hull file's own frame, each triangle's outside the way its corners turn leftward. */
export interface Shell {
  points: Float32Array;
  tris: Uint32Array;
}

/** A shell written down. The steps are as fine as two bytes reach: four centimetres on a hull of half a mile. */
export function packShell({ points, tris }: { points: ArrayLike<number>; tris: ArrayLike<number> }): PackedShell {
  if (points.length / 3 > 65536) throw new Error(`a shell of ${points.length / 3} corners is more than two bytes can number`);
  let most = 0;
  for (let i = 0; i < points.length; i++) most = Math.max(most, Math.abs(points[i]));
  const step = most / 32767;
  const text = (words: Int16Array | Uint16Array): string => {
    const bytes = new Uint8Array(words.buffer);
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  };
  return { step, points: text(Int16Array.from(points, (x) => Math.round(x / step))), tris: text(Uint16Array.from(tris)) };
}
/** A shell read back. */
export function unpackShell({ step, points, tris }: PackedShell): Shell {
  const bytes = (text: string): ArrayBuffer => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;
  return { points: Float32Array.from(new Int16Array(bytes(points)), (x) => x * step), tris: Uint32Array.from(new Uint16Array(bytes(tris))) };
}

/** How much room a wrap shuts in, cubic metres. */
export function roomIn(w: Wrap): number {
  const p = w.corners;
  let v = 0;
  for (let t = 0; t < w.tris.length; t += 3) {
    const a = w.tris[t] * 3;
    const b = w.tris[t + 1] * 3;
    const c = w.tris[t + 2] * 3;
    const ax = p[a] - p[0], ay = p[a + 1] - p[1], az = p[a + 2] - p[2];
    const bx = p[b] - p[0], by = p[b + 1] - p[1], bz = p[b + 2] - p[2];
    const cx = p[c] - p[0], cy = p[c + 1] - p[1], cz = p[c + 2] - p[2];
    v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return Math.abs(v) / 6;
}

/** How deep a point lies in a wrap, metres in from its nearest face; under nought, how far it stands out of it (or a little less). */
export function depthIn(w: Wrap, x: number, y: number, z: number): number {
  const f = w.planes;
  let least = Infinity;
  for (let i = 0; i < f.length; i += 4) {
    const e = f[i + 3] - (f[i] * x + f[i + 1] * y + f[i + 2] * z);
    if (e < least) least = e;
  }
  return least;
}
