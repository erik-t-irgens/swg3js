// What of a ship's rooms lies inside its hull. SOE made the rooms of its big ships larger than the ships (a lounge a metre out of the
// top, a bridge's walls past its windows) and showed them only through the doors and windows; this game draws them to who looks at the
// ship from outside as well, so that its windows are lit, and whatever stands out through the skin stood there in the open air. So
// each room has a second shape for that view, without what of it is outside: a face that crosses the skin is cut small there and the
// pieces past it are left out.
//
// Whether a place is inside is asked by looks along the three axes, both ways: a look out of a closed hull goes out through its skin
// once more than it comes in. The hulls are not quite closed (a hatch left open, a plate of one side), so the six looks vote.
//
// It is worked out as a ship is called up, before it exists, a few milliseconds at a time, and kept with the model.
import * as THREE from 'three';
import { browserBreath } from '../core/breath.ts';
import { cellIndexOf } from './cells.ts';
import { trianglesUnder } from './cockpitShell.ts';

/** How far behind a wall the hull must still be, metres: one that lies on the skin itself fights it for every pixel. And how far before it, as a share of that: one that looks out of the ship is out of it by less. */
const BEHIND = 0.01;
const BEFORE = 0.2;
/** A face longer than this is asked about in pieces, metres, and one the skin crosses is cut down to pieces of this size. */
const ASK = 1.2;
const FINE = 0.16;
/** And a face longer than this is many frames' work where the skin runs along it, so the frame is let by between its pieces. */
const LARGE = 4;
/** A cell of the grids the hull's faces are kept in, metres; and the most of them along one side (the Star Destroyer's rooms'). */
const CELL = 0.5;
const MOST = 160;
/** How long the work goes on before the frame is let by, milliseconds. */
const SLICE = 4;

/** The hull's triangles, nine numbers each, kept so that a look along an axis asks only those it can meet, for places in `box` alone. */
export class HullSkin {
  /** One grid an axis, over the plane across it: where each cell's faces begin in `faces`. */
  private readonly grids: { a: number; b: number; lowA: number; lowB: number; size: number; na: number; nb: number; starts: Uint32Array; faces: Uint32Array }[] = [];
  private readonly t: ArrayLike<number>;

  constructor(t: ArrayLike<number>, box: THREE.Box3) {
    this.t = t;
    const low = box.min.toArray();
    const high = box.max.toArray();
    for (let axis = 0; axis < 3; axis++) {
      const a = (axis + 1) % 3;
      const b = (axis + 2) % 3;
      const size = Math.max(CELL, (high[a] - low[a]) / MOST, (high[b] - low[b]) / MOST);
      const na = Math.max(1, Math.ceil((high[a] - low[a]) / size));
      const nb = Math.max(1, Math.ceil((high[b] - low[b]) / size));
      const at = (v: number, from: number, n: number): number => Math.min(n - 1, Math.max(0, Math.floor((v - from) / size)));
      const starts = new Uint32Array(na * nb + 1);
      const over = (put: (cell: number, face: number) => void): void => {
        for (let i = 0; i < t.length; i += 9) {
          const la = Math.min(t[i + a], t[i + 3 + a], t[i + 6 + a]);
          const ha = Math.max(t[i + a], t[i + 3 + a], t[i + 6 + a]);
          const lb = Math.min(t[i + b], t[i + 3 + b], t[i + 6 + b]);
          const hb = Math.max(t[i + b], t[i + 3 + b], t[i + 6 + b]);
          if (ha < low[a] || la > high[a] || hb < low[b] || lb > high[b]) continue;
          const a0 = at(la, low[a], na);
          const a1 = at(ha, low[a], na);
          const b0 = at(lb, low[b], nb);
          const b1 = at(hb, low[b], nb);
          for (let p = a0; p <= a1; p++) for (let q = b0; q <= b1; q++) put(p * nb + q, i);
        }
      };
      over((c) => starts[c + 1]++);
      for (let c = 0; c < na * nb; c++) starts[c + 1] += starts[c];
      const faces = new Uint32Array(starts[na * nb]);
      const next = starts.slice();
      over((c, i) => (faces[next[c]++] = i));
      this.grids.push({ a, b, lowA: low[a], lowB: low[b], size, na, nb, starts, faces });
    }
  }

  /** Whether any of the skin comes into a box: where none does, all of the box is inside or all of it out. */
  meets(low: ArrayLike<number>, high: ArrayLike<number>): boolean {
    const t = this.t;
    // By the grid that has the fewest cells under the box.
    let best = this.grids[0];
    let fewest = Infinity;
    for (const g of this.grids) {
      const n = (Math.floor((high[g.a] - low[g.a]) / g.size) + 2) * (Math.floor((high[g.b] - low[g.b]) / g.size) + 2);
      if (n < fewest) {
        fewest = n;
        best = g;
      }
    }
    const g = best;
    const a0 = Math.max(0, Math.floor((low[g.a] - g.lowA) / g.size));
    const a1 = Math.min(g.na - 1, Math.floor((high[g.a] - g.lowA) / g.size));
    const b0 = Math.max(0, Math.floor((low[g.b] - g.lowB) / g.size));
    const b1 = Math.min(g.nb - 1, Math.floor((high[g.b] - g.lowB) / g.size));
    for (let p = a0; p <= a1; p++)
      for (let q = b0; q <= b1; q++) {
        const cell = p * g.nb + q;
        for (let k = g.starts[cell]; k < g.starts[cell + 1]; k++) {
          const i = g.faces[k];
          let apart = false;
          for (let c = 0; c < 3 && !apart; c++) apart = (t[i + c] < low[c] && t[i + 3 + c] < low[c] && t[i + 6 + c] < low[c]) || (t[i + c] > high[c] && t[i + 3 + c] > high[c] && t[i + 6 + c] > high[c]);
          if (!apart) return true;
        }
      }
    return false;
  }

  /** Whether a place is inside: of the six looks along the axes, the more go out through the skin once more than in. */
  holds(x: number, y: number, z: number): boolean {
    const t = this.t;
    let votes = 0;
    for (let axis = 0; axis < 3; axis++) {
      const g = this.grids[axis];
      const { a, b } = g;
      const pa = axis === 0 ? y : axis === 1 ? z : x;
      const pb = axis === 0 ? z : axis === 1 ? x : y;
      const pc = axis === 0 ? x : axis === 1 ? y : z;
      const ca = Math.floor((pa - g.lowA) / g.size);
      const cb = Math.floor((pb - g.lowB) / g.size);
      if (ca < 0 || cb < 0 || ca >= g.na || cb >= g.nb) continue;
      const cell = ca * g.nb + cb;
      let up = 0;
      let down = 0;
      for (let k = g.starts[cell]; k < g.starts[cell + 1]; k++) {
        const i = g.faces[k];
        // The face's three sides seen along the axis: the place is in it where it lies on one side of all three.
        const u0 = t[i + a] - pa;
        const v0 = t[i + b] - pb;
        const u1 = t[i + 3 + a] - pa;
        const v1 = t[i + 3 + b] - pb;
        const u2 = t[i + 6 + a] - pa;
        const v2 = t[i + 6 + b] - pb;
        const w2 = u0 * v1 - u1 * v0;
        const w0 = u1 * v2 - u2 * v1;
        const w1 = u2 * v0 - u0 * v2;
        if (!((w0 > 0 && w1 > 0 && w2 > 0) || (w0 < 0 && w1 < 0 && w2 < 0))) continue;
        const s = w0 + w1 + w2;
        const c = (t[i + axis] * w0 + t[i + 3 + axis] * w1 + t[i + 6 + axis] * w2) / s;
        // A face seen from behind is the skin gone out through; `s` is the way it faces along the axis.
        if (c > pc) up += Math.sign(s);
        else down -= Math.sign(s);
      }
      if (up > 0) votes++;
      if (down > 0) votes++;
    }
    return votes >= 4;
  }
}

/**
 * A room's shape without what of it is outside the hull: the geometry itself where nothing is, null where nothing is left. `at` takes
 * its points into the hull's frame; `breathe` is asked between one face and the next, and in a large one between its pieces, and a promise of
 * it waited for.
 */
export async function insideOf(g: THREE.BufferGeometry, at: THREE.Matrix4, hull: HullSkin, breathe: () => Promise<void> | null = () => null): Promise<THREE.BufferGeometry | null> {
  const index = g.getIndex();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const count = Math.floor((index ? index.count : pos.count) / 3);
  const e = at.elements;
  // Every point of the shape in the hull's frame, those the cutting makes after the others.
  const p: number[] = new Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    for (let c = 0; c < 3; c++) p[3 * i + c] = e[c] * x + e[4 + c] * y + e[8 + c] * z + e[12 + c];
  }
  /** What each point made by a cut lies between: two points, half way. */
  const made: number[] = [];
  const halves = new Map<number, number>();
  const half = (i: number, j: number): number => {
    const key = i < j ? i * 4194304 + j : j * 4194304 + i;
    let m = halves.get(key);
    if (m === undefined) {
      m = p.length / 3;
      for (let c = 0; c < 3; c++) p.push((p[3 * i + c] + p[3 * j + c]) / 2);
      made.push(i, j);
      halves.set(key, m);
    }
    return m;
  };
  const long = (i: number, j: number): number => (p[3 * i] - p[3 * j]) ** 2 + (p[3 * i + 1] - p[3 * j + 1]) ** 2 + (p[3 * i + 2] - p[3 * j + 2]) ** 2;
  const n = [0, 0, 0];
  const inside = (a: number, b: number, c: number, u: number, v: number): boolean => {
    const w = 1 - u - v;
    const x = p[3 * a] * w + p[3 * b] * u + p[3 * c] * v;
    const y = p[3 * a + 1] * w + p[3 * b + 1] * u + p[3 * c + 1] * v;
    const z = p[3 * a + 2] * w + p[3 * b + 2] * u + p[3 * c + 2] * v;
    return hull.holds(x - n[0], y - n[1], z - n[2]) && hull.holds(x + n[0] * BEFORE, y + n[1] * BEFORE, z + n[2] * BEFORE);
  };
  const kept: number[] = [];
  const low = [0, 0, 0];
  const high = [0, 0, 0];
  /** Whether any skin is by a face. */
  const near = (a: number, b: number, c: number): boolean => {
    for (let k = 0; k < 3; k++) {
      low[k] = Math.min(p[3 * a + k], p[3 * b + k], p[3 * c + k]) - BEHIND;
      high[k] = Math.max(p[3 * a + k], p[3 * b + k], p[3 * c + k]) + BEHIND;
    }
    return hull.meets(low, high);
  };
  /** Keep what of a face is inside; whether all of it is, in which case the caller keeps it whole. */
  const walk = (a: number, b: number, c: number): boolean => {
    // No skin anywhere by it: one place answers for all of it.
    if (!near(a, b, c)) return inside(a, b, c, 1 / 3, 1 / 3);
    const ab = long(a, b);
    const bc = long(b, c);
    const ca = long(c, a);
    const most = Math.max(ab, bc, ca);
    if (most <= ASK * ASK) {
      // Just within its corners and at its middle.
      const k = (inside(a, b, c, 0.02, 0.02) ? 1 : 0) + (inside(a, b, c, 0.96, 0.02) ? 1 : 0) + (inside(a, b, c, 0.02, 0.96) ? 1 : 0) + (inside(a, b, c, 1 / 3, 1 / 3) ? 1 : 0);
      if (k === 4) return true;
      if (k === 0 || most <= FINE * FINE) return false;
    }
    const before = kept.length;
    const [i, j, k] = most === ab ? [a, b, c] : most === bc ? [b, c, a] : [c, a, b];
    const m = half(i, j);
    const first = walk(i, m, k);
    if (first) kept.push(i, m, k);
    const second = walk(m, j, k);
    if (second) kept.push(m, j, k);
    if (!(first && second)) return false;
    kept.length = before;
    return true;
  };
  /** The same for a large face, a breath between its pieces. */
  const walkLarge = async (a: number, b: number, c: number): Promise<boolean> => {
    const wait = breathe();
    if (wait) await wait;
    const ab = long(a, b);
    const bc = long(b, c);
    const ca = long(c, a);
    const most = Math.max(ab, bc, ca);
    if (most <= LARGE * LARGE || !near(a, b, c)) return walk(a, b, c);
    const before = kept.length;
    const [i, j, k] = most === ab ? [a, b, c] : most === bc ? [b, c, a] : [c, a, b];
    const m = half(i, j);
    const first = await walkLarge(i, m, k);
    if (first) kept.push(i, m, k);
    const second = await walkLarge(m, j, k);
    if (second) kept.push(m, j, k);
    if (!(first && second)) return false;
    kept.length = before;
    return true;
  };
  let whole = true;
  for (let i = 0; i < count; i++) {
    const wait = breathe();
    if (wait) await wait;
    const a = index ? index.getX(3 * i) : 3 * i;
    const b = index ? index.getX(3 * i + 1) : 3 * i + 1;
    const c = index ? index.getX(3 * i + 2) : 3 * i + 2;
    // The way it faces, as long as the hull must reach behind it.
    const ux = p[3 * b] - p[3 * a], uy = p[3 * b + 1] - p[3 * a + 1], uz = p[3 * b + 2] - p[3 * a + 2];
    const vx = p[3 * c] - p[3 * a], vy = p[3 * c + 1] - p[3 * a + 1], vz = p[3 * c + 2] - p[3 * a + 2];
    n[0] = uy * vz - uz * vy;
    n[1] = uz * vx - ux * vz;
    n[2] = ux * vy - uy * vx;
    const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
    for (let k = 0; k < 3; k++) n[k] = l > 0 ? (n[k] * BEHIND) / l : 0;
    if (Math.max(long(a, b), long(b, c), long(c, a)) > LARGE * LARGE ? await walkLarge(a, b, c) : walk(a, b, c)) kept.push(a, b, c);
    else whole = false;
  }
  if (whole) return g;
  if (!kept.length) return null;
  const out = new THREE.BufferGeometry();
  out.name = g.name;
  // The points the kept pieces stand on, one after another: those it had, and those the cutting made, each half way between two before it.
  const order: number[] = [];
  const place = new Map<number, number>();
  const index2 = new Uint32Array(kept.length);
  for (let i = 0; i < kept.length; i++) {
    let to = place.get(kept[i]);
    if (to === undefined) {
      to = order.length;
      place.set(kept[i], to);
      order.push(kept[i]);
    }
    index2[i] = to;
  }
  for (const name of Object.keys(g.attributes)) {
    const was = g.attributes[name] as THREE.BufferAttribute;
    const size = was.itemSize;
    const from = was.array as unknown as number[];
    // (Of a point the cutting made, out of those it lies between, whichever of them the cutting made too.)
    const value = (i: number, c: number): number => (i < pos.count ? from[i * size + c] : (value(made[2 * (i - pos.count)], c) + value(made[2 * (i - pos.count) + 1], c)) / 2);
    const Kind = was.array.constructor as new (n: number) => THREE.TypedArray;
    const array = new Kind(order.length * size);
    for (let i = 0; i < order.length; i++) for (let c = 0; c < size; c++) array[i * size + c] = value(order[i], c);
    out.setAttribute(name, new THREE.BufferAttribute(array, size, was.normalized));
  }
  out.setIndex(new THREE.BufferAttribute(order.length > 65535 ? index2 : Uint16Array.from(index2), 1));
  return out;
}

/** What each part of a room is drawn as for who looks from outside the ship, where that is another shape than its own: null, not at all. */
const outsideOf = new WeakMap<THREE.Mesh, THREE.BufferGeometry | null>();
/** The same by the shape, for the rooms of a model called up again; a piece of furniture is asked each time, for it stands in many places. */
const known = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>();

/** What a part of a room is drawn as from outside (`cutRooms`): its own shape, another, or null for nothing. */
export function shapeFromOutside(m: THREE.Mesh): THREE.BufferGeometry | null {
  const cut = outsideOf.get(m);
  return cut === undefined ? m.geometry : cut;
}

/**
 * Work out for every part of the rooms under `rooms` what of it is inside the skin of `hull`: the one model they are both of, or, for
 * rooms copied out of another player's picture of a ship, that picture's model, whose own space is the copy's.
 */
export async function cutRooms(rooms: THREE.Object3D, hull: THREE.Object3D): Promise<void> {
  const parts: { mesh: THREE.Mesh; moves: boolean }[] = [];
  const look = (o: THREE.Object3D, moves: boolean): void => {
    const m = o as THREE.Mesh;
    const plain = m.isMesh && Object.values(m.geometry.attributes).every((a) => !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute);
    if (plain && m.geometry.getAttribute('position') && cellIndexOf(o) > 0) parts.push({ mesh: m, moves });
    for (const c of o.children) look(c, moves || !!c.userData.furniture);
  };
  look(rooms, false);
  const asked: typeof parts = [];
  for (const p of parts) {
    const had = p.moves ? undefined : known.get(p.mesh.geometry);
    if (had === undefined) asked.push(p);
    else if (had !== p.mesh.geometry) outsideOf.set(p.mesh, had);
  }
  if (!asked.length) return;
  rooms.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(rooms.matrixWorld).invert();
  const box = new THREE.Box3();
  for (const { mesh } of asked) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    box.union(new THREE.Box3().copy(mesh.geometry.boundingBox!).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld)));
  }
  const t = trianglesUnder(hull, (m) => cellIndexOf(m) <= 0 && !m.userData.cockpit);
  const own = new THREE.Matrix4().copy(hull.matrixWorld).invert();
  const p = new THREE.Vector3();
  for (let i = 0; i < t.length; i += 3) p.fromArray(t, i).applyMatrix4(own).toArray(t, i);
  await browserBreath();
  const skin = new HullSkin(t, box.expandByScalar(0.1));
  await browserBreath();
  let since = performance.now();
  const breathe = (): Promise<void> | null => (performance.now() - since > SLICE ? browserBreath().then(() => void (since = performance.now())) : null);
  for (const { mesh, moves } of asked) {
    const cut = await insideOf(mesh.geometry, new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld), skin, breathe);
    if (cut !== mesh.geometry) outsideOf.set(mesh, cut);
    if (!moves) known.set(mesh.geometry, cut);
  }
}
