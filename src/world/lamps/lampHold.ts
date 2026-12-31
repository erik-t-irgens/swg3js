// What holds a room's lamp must not shade it.
//
// SOE hung many of its lights inside the lamp's own body, in the ceiling's thickness, or metres above the ceiling and outside the house altogether. A room's light alone never
// minded; a shadow drawn from there would put the room in the dark. So the place a lamp's shadow is seen from is found over the shapes of the house: of all places worth a try the
// one from which most of the lamp's light still reaches its own room, and the nearer to the lamp the better. The light itself never moves.
//
// What is tried: the lamp's own place, its shadow beginning farther and farther out (past the body it hangs in); just inside every face one comes to from behind along the six axes
// and toward the room's middle; and the nearest one gets to the lamp from spots of the room itself. From each, rays to some spots the lamp lights say how much of its light a
// shadow would let through, a face seen from behind stopping one, as three draws a shadow. A lamp none of whose places lets a quarter through, or none within three metres, stands
// in no room: it gets no shadow and lights as before.
//
// Worked out in the running game, in a worker (`lampHold.worker.ts`), and kept there: nothing of the game's own shapes is written down.
//
// Pure: no three, no page. Rule for this file (node runs it with type stripping): no enum, no namespace, no constructor parameter properties.

export const HOLD_TUNE = {
  /** Spots of a room its lamps are judged by. */
  spots: 160,
  /** Metres past the face it is moved through that a shadow's eye stands, and before the face it is stopped by. */
  past: 0.15,
  /** The farthest a shadow's eye may stand from its lamp, metres: farther off, a shadow no longer falls the way the light does. */
  most: 3,
  /** The least share of a lamp's light its shadow must let through to its room. */
  least: 0.25,
  /** How much more of its light another place must let through before a shadow leaves its lamp: from where the light is it falls truest, and the spots say it no finer than this. */
  wins: 0.1,
};

/** Where a shadow may begin, metres from its eye: a window's near plane, so half the side of a box about it. */
export const HOLD_NEARS: readonly number[] = [0.1, 0.2, 0.35, 0.5, 0.8];
/** What a metre of a moved eye and a metre of a later start cost against the share let through: a moved eye turns every shadow a little, a later start lets what stands close by the lamp go unshaded. */
const MOVE_COSTS = 0.05;
const NEAR_COSTS = 0.15;

/** One lamp's answer: whether it has a place at all, where its shadow begins, how far its eye stands off the lamp (the house's own axes), and the share of its light let through from its own place and from there. */
export interface Hold {
  none: boolean;
  near: number;
  x: number;
  y: number;
  z: number;
  before: number;
  after: number;
}

/** One lamp asked about: its place in the house, how far it shines, and the room it is of. */
export interface HoldLamp {
  x: number;
  y: number;
  z: number;
  range: number;
  cell: number;
}

/** A piece of a room as it is drawn: its corners, three numbers each, their order (null: as they lie), the room, and whether both its sides cast. */
export interface HoldShape {
  corners: ArrayLike<number>;
  order: ArrayLike<number> | null;
  cell: number;
  both: boolean;
}

/** What stops a ray: any face, one it meets from behind, or one it meets from its drawn side. A face that casts from both sides always does. */
const ANY = 0;
const BEHIND = 1;
const DRAWN = 2;
/** Triangles in a box that is split no further. */
const LEAF = 6;

/** A house's faces in a tree of boxes, for rays. */
export class HouseRays {
  readonly count: number;
  /** Nine numbers a triangle, its room, and whether both sides cast. */
  readonly corners: Float32Array;
  readonly cell: Int16Array;
  private readonly both: Uint8Array;
  private readonly ids: Int32Array;
  /** Six numbers a box; and two words a box: its two halves, or for a leaf its first triangle and (below nought) the one after its last. */
  private readonly boxes: Float64Array;
  private readonly kids: Int32Array;
  private made = 0;
  private readonly stack = new Int32Array(128);

  constructor(shapes: readonly HoldShape[]) {
    let n = 0;
    for (const s of shapes) n += Math.floor((s.order ? s.order.length : s.corners.length / 3) / 3);
    this.count = n;
    this.corners = new Float32Array(n * 9);
    this.cell = new Int16Array(n);
    this.both = new Uint8Array(n);
    let k = 0;
    for (const s of shapes) {
      const p = s.corners;
      const o = s.order;
      const end = Math.floor((o ? o.length : p.length / 3) / 3);
      for (let t = 0; t < end; t++, k++) {
        for (let q = 0; q < 3; q++) {
          const c = (o ? o[t * 3 + q] : t * 3 + q) * 3;
          this.corners[k * 9 + q * 3] = p[c];
          this.corners[k * 9 + q * 3 + 1] = p[c + 1];
          this.corners[k * 9 + q * 3 + 2] = p[c + 2];
        }
        this.cell[k] = s.cell;
        this.both[k] = s.both ? 1 : 0;
      }
    }
    this.ids = new Int32Array(n);
    for (let i = 0; i < n; i++) this.ids[i] = i;
    const most = Math.max(1, 4 * Math.ceil(n / LEAF) + 2);
    this.boxes = new Float64Array(most * 6);
    this.kids = new Int32Array(most * 2);
    if (n) this.split(0, n);
  }

  private split(lo: number, hi: number): number {
    const me = this.made++;
    const { boxes, corners, ids, kids } = this;
    const b = me * 6;
    for (let a = 0; a < 3; a++) {
      let least = Infinity;
      let most = -Infinity;
      for (let k = lo; k < hi; k++) {
        const c = ids[k] * 9 + a;
        least = Math.min(least, corners[c], corners[c + 3], corners[c + 6]);
        most = Math.max(most, corners[c], corners[c + 3], corners[c + 6]);
      }
      boxes[b + a] = least;
      boxes[b + 3 + a] = most;
    }
    if (hi - lo <= LEAF) {
      kids[me * 2] = lo;
      kids[me * 2 + 1] = -hi;
      return me;
    }
    const ex = boxes[b + 3] - boxes[b];
    const ey = boxes[b + 4] - boxes[b + 1];
    const ez = boxes[b + 5] - boxes[b + 2];
    const mid = (lo + hi) >> 1;
    this.halve(lo, hi, mid, ex > ey ? (ex > ez ? 0 : 2) : ey > ez ? 1 : 2);
    kids[me * 2] = this.split(lo, mid);
    kids[me * 2 + 1] = this.split(mid, hi);
    return me;
  }

  /** The triangles from `lo` to `hi` put in order just so far that the nearer half of them along one axis stands before `mid`. */
  private halve(lo: number, hi: number, mid: number, axis: number): void {
    const { corners, ids } = this;
    const at = (i: number): number => corners[i * 9 + axis] + corners[i * 9 + 3 + axis] + corners[i * 9 + 6 + axis];
    let a = lo;
    let b = hi - 1;
    while (a < b) {
      const pivot = at(ids[(a + b) >> 1]);
      let i = a;
      let j = b;
      while (i <= j) {
        while (at(ids[i]) < pivot) i++;
        while (at(ids[j]) > pivot) j--;
        if (i <= j) {
          const t = ids[i];
          ids[i++] = ids[j];
          ids[j--] = t;
        }
      }
      if (mid <= j) b = j;
      else if (mid >= i) a = i;
      else return;
    }
  }

  /** How far along a way of length one the first face stands that stops it (`ANY`, `BEHIND`, `DRAWN`), past `near` and before `far`; -1 for none. */
  hit(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, near: number, far: number, rule: number): number {
    if (!this.count) return -1;
    const { boxes, corners: v, ids, kids, stack } = this;
    const ix = 1 / dx;
    const iy = 1 / dy;
    const iz = 1 / dz;
    let best = far;
    let got = -1;
    let sp = 0;
    stack[sp++] = 0;
    while (sp > 0) {
      const n = stack[--sp];
      const b = n * 6;
      let t0 = (boxes[b] - ox) * ix;
      let t1 = (boxes[b + 3] - ox) * ix;
      let lo = t0 < t1 ? t0 : t1;
      let hi = t0 < t1 ? t1 : t0;
      t0 = (boxes[b + 1] - oy) * iy;
      t1 = (boxes[b + 4] - oy) * iy;
      lo = Math.max(lo, t0 < t1 ? t0 : t1);
      hi = Math.min(hi, t0 < t1 ? t1 : t0);
      t0 = (boxes[b + 2] - oz) * iz;
      t1 = (boxes[b + 5] - oz) * iz;
      lo = Math.max(lo, t0 < t1 ? t0 : t1);
      hi = Math.min(hi, t0 < t1 ? t1 : t0);
      if (!(hi >= lo) || hi < near || lo > best) continue;
      const k = kids[n * 2 + 1];
      if (k > 0) {
        stack[sp++] = kids[n * 2];
        stack[sp++] = k;
        continue;
      }
      for (let q = kids[n * 2]; q < -k; q++) {
        const i = ids[q];
        const a = i * 9;
        const ax = v[a];
        const ay = v[a + 1];
        const az = v[a + 2];
        const ux = v[a + 3] - ax;
        const uy = v[a + 4] - ay;
        const uz = v[a + 5] - az;
        const wx = v[a + 6] - ax;
        const wy = v[a + 7] - ay;
        const wz = v[a + 8] - az;
        const px = dy * wz - dz * wy;
        const py = dz * wx - dx * wz;
        const pz = dx * wy - dy * wx;
        const det = ux * px + uy * py + uz * pz;
        if (det > -1e-14 && det < 1e-14) continue;
        // The corners of a drawn face go round against the clock as it is looked at: `det` above nought is its drawn side.
        if (this.both[i] === 0 && ((rule === BEHIND && det > 0) || (rule === DRAWN && det < 0))) continue;
        const inv = 1 / det;
        const sx = ox - ax;
        const sy = oy - ay;
        const sz = oz - az;
        const s = (sx * px + sy * py + sz * pz) * inv;
        if (s < 0 || s > 1) continue;
        const qx = sy * uz - sz * uy;
        const qy = sz * ux - sx * uz;
        const qz = sx * uy - sy * ux;
        const r = (dx * qx + dy * qy + dz * qz) * inv;
        if (r < 0 || s + r > 1) continue;
        const t = (wx * qx + wy * qy + wz * qz) * inv;
        if (t > near && t < best) {
          best = t;
          got = t;
        }
      }
    }
    return got;
  }
}

/** Spots of a room its lamps are judged by, six numbers each: the place and the way its face looks; and the room's middle. */
export interface RoomSpots {
  at: number[];
  middle: [number, number, number];
}

/** Ways a spot is looked out from, off its own face: one nobody can see (the floor inside a counter) meets the back of something along most of them. */
const OUT: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [0.5, 0.1, 0.2],
  [-0.4, -0.1, 0.35],
];

/** Spots spread evenly over the faces of a room that one can see, always the same ones. */
export function spotsOf(house: HouseRays, cell: number, most: number = HOLD_TUNE.spots): RoomSpots {
  const v = house.corners;
  const faces: number[] = [];
  const upTo: number[] = [];
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  let area = 0;
  const way = [0, 0, 0];
  const facing = (i: number): number => {
    const a = i * 9;
    const ux = v[a + 3] - v[a];
    const uy = v[a + 4] - v[a + 1];
    const uz = v[a + 5] - v[a + 2];
    const wx = v[a + 6] - v[a];
    const wy = v[a + 7] - v[a + 1];
    const wz = v[a + 8] - v[a + 2];
    way[0] = uy * wz - uz * wy;
    way[1] = uz * wx - ux * wz;
    way[2] = ux * wy - uy * wx;
    return Math.sqrt(way[0] * way[0] + way[1] * way[1] + way[2] * way[2]);
  };
  for (let i = 0; i < house.count; i++) {
    if (house.cell[i] !== cell) continue;
    const l = facing(i);
    if (l < 1e-9) continue;
    faces.push(i);
    upTo.push((area += l));
    for (let q = 0; q < 9; q++) {
      const c = v[i * 9 + q];
      if (c < low[q % 3]) low[q % 3] = c;
      if (c > high[q % 3]) high[q % 3] = c;
    }
  }
  const at: number[] = [];
  const middle: [number, number, number] = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2];
  if (!faces.length) return { at, middle: [0, 0, 0] };
  let seed = 7;
  const roll = (): number => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let k = 0; k < most; k++) {
    const want = ((k + roll()) / most) * area;
    let lo = 0;
    let hi = upTo.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (upTo[m] < want) lo = m + 1;
      else hi = m;
    }
    const i = faces[lo];
    const a = i * 9;
    const l = facing(i);
    const nx = way[0] / l;
    const ny = way[1] / l;
    const nz = way[2] / l;
    let s = roll();
    let t = roll();
    if (s + t > 1) {
      s = 1 - s;
      t = 1 - t;
    }
    const x = v[a] + s * (v[a + 3] - v[a]) + t * (v[a + 6] - v[a]);
    const y = v[a + 1] + s * (v[a + 4] - v[a + 1]) + t * (v[a + 7] - v[a + 1]);
    const z = v[a + 2] + s * (v[a + 5] - v[a + 2]) + t * (v[a + 8] - v[a + 2]);
    let shut = 0;
    for (const [tx, ty, tz] of OUT) {
      let qx = nx + tx;
      let qy = ny + ty;
      let qz = nz + tz;
      const ql = Math.sqrt(qx * qx + qy * qy + qz * qz);
      qx /= ql;
      qy /= ql;
      qz /= ql;
      const back = house.hit(x + nx * 0.01, y + ny * 0.01, z + nz * 0.01, qx, qy, qz, 0, 60, BEHIND);
      if (back < 0) continue;
      const face = house.hit(x + nx * 0.01, y + ny * 0.01, z + nz * 0.01, qx, qy, qz, 0, 60, DRAWN);
      if (face < 0 || back < face - 1e-6) shut++;
    }
    if (shut < 2) at.push(x, y, z, nx, ny, nz);
  }
  return { at, middle };
}

/** The share of a lamp's light on its room's spots that passes a shadow seen from `ex`, `ey`, `ez` and begun at `near`; -1 where the lamp lights none of them. */
function passes(house: HouseRays, spots: RoomSpots, lamp: HoldLamp, ex: number, ey: number, ez: number, near: number): number {
  const s = spots.at;
  let whole = 0;
  let left = 0;
  for (let k = 0; k < s.length; k += 6) {
    const dx = lamp.x - s[k];
    const dy = lamp.y - s[k + 1];
    const dz = lamp.z - s[k + 2];
    const d2 = dx * dx + dy * dy + dz * dz;
    const d = Math.sqrt(d2);
    if (d > lamp.range || d < 0.05) continue;
    const flat = (s[k + 3] * dx + s[k + 4] * dy + s[k + 5] * dz) / d;
    if (flat <= 0) continue;
    const q = d / lamp.range;
    const fades = 1 - q * q * q * q;
    const light = ((fades * fades) / Math.max(0.01, d2)) * flat;
    whole += light;
    // The spot stood a little off its own face.
    let rx = s[k] + s[k + 3] * 0.03 - ex;
    let ry = s[k + 1] + s[k + 4] * 0.03 - ey;
    let rz = s[k + 2] + s[k + 5] * 0.03 - ez;
    const r = Math.sqrt(rx * rx + ry * ry + rz * rz);
    if (r < 0.02) {
      left += light;
      continue;
    }
    rx /= r;
    ry /= r;
    rz /= r;
    // A near plane is flat, so along a way toward a window's corner it lies farther out.
    const from = near / Math.max(Math.abs(rx), Math.abs(ry), Math.abs(rz));
    if (from >= r || house.hit(ex, ey, ez, rx, ry, rz, from, r - 0.02, BEHIND) < 0) left += light;
  }
  return whole > 0 ? left / whole : -1;
}

const AXES: readonly (readonly [number, number, number])[] = [
  [0, -1, 0],
  [0, 1, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/** Where a lamp's shadow is seen from and where it begins, over the house it hangs in and spots of its room. */
export function holdOf(house: HouseRays, spots: RoomSpots, lamp: HoldLamp): Hold {
  const T = HOLD_TUNE;
  const { x, y, z } = lamp;
  const out: Hold = { none: false, near: HOLD_NEARS[0], x: 0, y: 0, z: 0, before: 0, after: 0 };
  const own = passes(house, spots, lamp, x, y, z, HOLD_NEARS[0]);
  if (own < 0) {
    // It lights nothing of its own room: whatever it is there for, no shadow of the room's can be right for it.
    out.none = true;
    return out;
  }
  out.before = out.after = own;
  if (own + T.wins >= 1) return out;
  let best = own + T.wins - HOLD_NEARS[0] * NEAR_COSTS;
  const attempt = (mx: number, my: number, mz: number, near: number): void => {
    const far = Math.sqrt(mx * mx + my * my + mz * mz);
    if (far > T.most) return;
    const cost = far * MOVE_COSTS + near * NEAR_COSTS;
    if (1 - cost <= best) return;
    const share = passes(house, spots, lamp, x + mx, y + my, z + mz, near);
    if (share - cost <= best) return;
    best = share - cost;
    out.near = near;
    out.x = mx;
    out.y = my;
    out.z = mz;
    out.after = share;
  };
  for (let k = 1; k < HOLD_NEARS.length; k++) attempt(0, 0, 0, HOLD_NEARS[k]);
  // Along a way, every face come to from behind is the way into a room: just past it, or halfway to the next face where that stands close.
  const along = (dx: number, dy: number, dz: number): void => {
    let t = 0;
    for (let k = 0; k < 6; k++) {
      const back = house.hit(x, y, z, dx, dy, dz, t, T.most, BEHIND);
      if (back < 0) return;
      const next = house.hit(x, y, z, dx, dy, dz, back + 1e-3, 60, ANY);
      const room = next < 0 ? 60 : next - back;
      if (room > 0.2) {
        const to = back + Math.min(T.past, room / 2);
        attempt(dx * to, dy * to, dz * to, HOLD_NEARS[0]);
      }
      t = back + 1e-3;
    }
  };
  for (const [dx, dy, dz] of AXES) along(dx, dy, dz);
  const mx = spots.middle[0] - x;
  const my = spots.middle[1] - y;
  const mz = spots.middle[2] - z;
  const ml = Math.sqrt(mx * mx + my * my + mz * mz);
  if (ml > 0.1) along(mx / ml, my / ml, mz / ml);
  // From two dozen spots of the room toward the lamp, as far as nothing is in the way.
  const s = spots.at;
  const step = 6 * Math.max(1, Math.floor(s.length / 6 / 24));
  for (let k = 0; k < s.length; k += step) {
    const px = s[k] + s[k + 3] * 0.05;
    const py = s[k + 1] + s[k + 4] * 0.05;
    const pz = s[k + 2] + s[k + 5] * 0.05;
    const dx = x - px;
    const dy = y - py;
    const dz = z - pz;
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (l < 0.3 || l > lamp.range || dx * s[k + 3] + dy * s[k + 4] + dz * s[k + 5] <= 0) continue;
    const h = house.hit(px, py, pz, dx / l, dy / l, dz / l, 0, l, ANY);
    if (h < 0.4) continue;
    const g = (h - T.past) / l - 1;
    attempt(dx * g, dy * g, dz * g, HOLD_NEARS[0]);
  }
  if (out.after < T.least) {
    out.none = true;
    out.near = HOLD_NEARS[0];
    out.x = out.y = out.z = 0;
  }
  return out;
}

/** What is asked of the worker: a house's pieces and some of its lamps; and what comes back, one answer a lamp in their order. */
export interface HoldAsk {
  id: number;
  shapes: HoldShape[];
  lamps: HoldLamp[];
}
export interface HoldAnswer {
  id: number;
  /** The first lamp these are the answers of. */
  from: number;
  holds: Hold[];
  /** Milliseconds these took, the reading of the house with the first of them. */
  ms: number;
  last: boolean;
}

/** Lamps answered at a time, so that the ones that light the room one stands in are not kept waiting for a whole dungeon. */
const TOGETHER = 12;

/** Every lamp of an ask answered, some at a time. */
export function* answersOf(ask: HoldAsk): Generator<HoldAnswer> {
  let t0 = performance.now();
  const house = new HouseRays(ask.shapes);
  const rooms = new Map<number, RoomSpots>();
  let holds: Hold[] = [];
  let from = 0;
  for (let i = 0; i < ask.lamps.length; i++) {
    const lamp = ask.lamps[i];
    let spots = rooms.get(lamp.cell);
    if (!spots) rooms.set(lamp.cell, (spots = spotsOf(house, lamp.cell)));
    holds.push(holdOf(house, spots, lamp));
    const last = i === ask.lamps.length - 1;
    if (holds.length < TOGETHER && !last) continue;
    const t1 = performance.now();
    yield { id: ask.id, from, holds, ms: t1 - t0, last };
    t0 = t1;
    from = i + 1;
    holds = [];
  }
}
