// A ship's outline as the light sees it, for the shade it lays on the clouds: a small picture of how much of the light each place behind the ship is without, soft at its edge by as
// much as the reader asks for.
//
// It is drawn from the ship's own plating, not from its simple collision parts: those are shut wraps, which fill the gap between a freighter's prongs and make a fighter's ball and
// struts one lozenge, and they leave the guns out. The first time a ship is over a cloud its plating is thinned to some thousands of points, one for each small cube of room there is
// plating in (`shipOutlineWork`, a little at a time). A picture is those points marked on a plane square to the light (`drawOutline`, about a tenth of a millisecond), and then the
// same picture again and again, each time half as fine and twice as soft, side by side: the reader mixes the two whose softness lies either side of the one it wants.
//
// A picture is not drawn every frame. Where the ship's outermost points stand in it is remembered, and each frame it is laid down by where they stand now (`layOutline`): turned,
// squeezed and leaned as they are. For a ship that turns level under the sun that is the whole truth; for one that rolls it soon is not, and how far those points then lie from
// where the picture has them says when to draw it again. So the shade turns as the ship does in every frame, and a picture drawn anew takes over from one that lay within a part of a texel of it.
import * as THREE from 'three';
import { platesByPart, rideOf } from '../../vehicles/hullShapes.ts';
import { OUTLINE } from './cloudGlow.ts';

/** The side of the cube of room that has one point, and the longest way between two places its plating is asked at, texels. */
const CUBE = 0.6;
const ASKED = 0.4;
/** The cubes are numbered over this many each way, the ship's own middle in the middle of them: a ship is some two hundred texels long at the most. */
const CUBES = 1024;
/** After how many corners, places asked or points a piece of the work ends: each some tenth of a millisecond. */
const A_PIECE = 1000;

/** What a ship is kept as. */
export interface ShipOutline {
  /** Its longest side and the size of a texel, metres. */
  long: number;
  texel: number;
  /** The middle of the ball round it, in its own frame. */
  mid: Float64Array;
  /** What its points ride: the ship itself first, then each wing that opens. Each one's points, in its own frame, end at `ends`. */
  riders: THREE.Object3D[];
  points: Float32Array;
  ends: Int32Array;
  /** Each rider's outermost points the ways of `WAYS`, `OUTER` numbers each: their place in its frame, and where the picture has them. */
  outer: Float64Array;
}
const OUTER = 5;
/** The six sides of a box and its eight corners. (By the sides alone all the points found can lie in one plane, and a plane that rolls is laid down without a fault: nothing would say that what stands off it moves.) */
const WAYS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], ...[-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z])))];
const OUTER_EACH = WAYS.length;

/** A ship's outline worked at once; null for one with no plating. */
export function shipOutlineOf(ship: THREE.Object3D, model: THREE.Object3D): ShipOutline | null {
  const work = shipOutlineWork(ship, model);
  for (;;) {
    const w = work.next();
    if (w.done) return w.value;
  }
}

/** The same a little at a time, for whoever asks in play: some tens of milliseconds, in steps of a small part of one. Where each part stands on the ship is read in the first step. */
export function* shipOutlineWork(ship: THREE.Object3D, model: THREE.Object3D): Generator<void, ShipOutline | null> {
  ship.updateMatrixWorld(true);
  const riders: THREE.Object3D[] = [ship];
  const plates: { mesh: THREE.Mesh; rider: number; to: THREE.Matrix4; at: Float32Array }[] = [];
  const back = ship.matrixWorld.clone().invert();
  for (const meshes of platesByPart(model).values()) {
    for (const mesh of meshes) {
      const ride = rideOf(mesh, model);
      let rider = ride === model ? 0 : riders.indexOf(ride);
      if (rider < 0) rider = riders.push(ride) - 1;
      plates.push({ mesh, rider, to: new THREE.Matrix4().copy(riders[rider].matrixWorld).invert().multiply(mesh.matrixWorld), at: new Float32Array(0) });
    }
  }
  const onShip = riders.map((r) => new THREE.Matrix4().multiplyMatrices(back, r.matrixWorld));
  // Every corner in the frame of what it rides, and the box round them all on the ship.
  const p = new THREE.Vector3();
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const s of plates) {
    yield;
    const n = s.mesh.geometry.getAttribute('position').count;
    s.at = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      if ((i + 1) % A_PIECE === 0) yield;
      s.mesh.getVertexPosition(i, p).applyMatrix4(s.to).toArray(s.at, i * 3);
      p.applyMatrix4(onShip[s.rider]);
      for (let k = 0; k < 3; k++) {
        const x = p.getComponent(k);
        if (x < lo[k]) lo[k] = x;
        if (x > hi[k]) hi[k] = x;
      }
    }
  }
  const long = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  if (!(long > 0)) return null;
  const mid = Float64Array.from(lo, (x, k) => (x + hi[k]) / 2);
  let far = 0;
  for (const s of plates) {
    yield;
    for (let i = 0; i < s.at.length; i += 3) {
      if ((i / 3 + 1) % A_PIECE === 0) yield;
      far = Math.max(far, (p.fromArray(s.at, i).applyMatrix4(onShip[s.rider]).x - mid[0]) ** 2 + (p.y - mid[1]) ** 2 + (p.z - mid[2]) ** 2);
    }
  }
  const texel = Math.max((2 * Math.sqrt(far)) / OUTLINE.ball, OUTLINE.least);
  // One point for each cube there is plating in: the middle of the places asked there.
  const side = CUBE * texel;
  const points: number[] = [];
  const ends: number[] = [];
  let asked = 0;
  for (let r = 0; r < riders.length; r++) {
    const cubes = new Map<number, number>();
    const sums: number[] = [];
    for (const s of plates) {
      if (s.rider !== r) continue;
      const at = s.at;
      const index = s.mesh.geometry.index;
      const n = index ? index.count : at.length / 3;
      for (let t = 0; t + 2 < n; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => (index ? index.getX(t + k) : t + k) * 3);
        const edge = (i: number, j: number): number => (at[i] - at[j]) ** 2 + (at[i + 1] - at[j + 1]) ** 2 + (at[i + 2] - at[j + 2]) ** 2;
        const cuts = Math.max(1, Math.ceil(Math.sqrt(Math.max(edge(a, b), edge(b, c), edge(c, a))) / (ASKED * texel)));
        for (let i = 0; i <= cuts; i++) {
          for (let j = 0; j <= cuts - i; j++) {
            const u = i / cuts;
            const v = j / cuts;
            const w = 1 - u - v;
            const x = at[a] * u + at[b] * v + at[c] * w;
            const y = at[a + 1] * u + at[b + 1] * v + at[c + 1] * w;
            const z = at[a + 2] * u + at[b + 2] * v + at[c + 2] * w;
            const key = ((Math.floor(x / side) + CUBES / 2) * CUBES + Math.floor(y / side) + CUBES / 2) * CUBES + Math.floor(z / side) + CUBES / 2;
            let o = cubes.get(key);
            if (o === undefined) {
              o = sums.push(0, 0, 0, 0) - 4;
              cubes.set(key, o);
            }
            sums[o] += x;
            sums[o + 1] += y;
            sums[o + 2] += z;
            sums[o + 3]++;
            if (++asked % A_PIECE === 0) yield;
          }
        }
      }
    }
    for (let o = 0; o < sums.length; o += 4) {
      if ((o / 4 + 1) % (2 * A_PIECE) === 0) yield;
      points.push(sums[o] / sums[o + 3], sums[o + 1] / sums[o + 3], sums[o + 2] / sums[o + 3]);
    }
    ends.push(points.length);
    yield;
  }
  const outer = new Float64Array(riders.length * OUTER_EACH * OUTER);
  for (let r = 0, from = 0; r < riders.length; from = ends[r++]) {
    for (let e = 0; e < OUTER_EACH; e++) {
      // (One way at a time: the first ship's is run before the browser has made anything fast of it.)
      yield;
      const [x, y, z] = WAYS[e];
      let best = from;
      let most = -Infinity;
      for (let i = from; i < ends[r]; i += 3) {
        const far = x * points[i] + y * points[i + 1] + z * points[i + 2];
        if (far > most) [best, most] = [i, far];
      }
      for (let j = 0; j < 3; j++) outer[(r * OUTER_EACH + e) * OUTER + j] = points[best + j];
    }
  }
  yield;
  return { long, texel, mid, riders, points: new Float32Array(points), ends: Int32Array.from(ends), outer };
}

// ---------------------------------------------------------------- the plane a picture lies in, this frame

/** The way toward the light the outlines are seen by, a unit way: written before either is asked. (Kept, and not handed over: a fraction handed to a call is a number made.) */
export const TOWARD = new Float64Array([0, 1, 0]);
/** The ship's middle, world metres; two ways square to the light and to one another; and one rider's points onto them: `[0..3]` across and `[4..7]` up, texels from that middle. */
const MID = new Float64Array(3);
const PLANE = new Float64Array(6);
const ONTO = new Float64Array(8);

/** `MID` and `PLANE` for a ship as it stands in this frame, its wings too. */
function standIn(o: ShipOutline): void {
  const lx = TOWARD[0];
  const ly = TOWARD[1];
  const lz = TOWARD[2];
  for (let i = 0; i < o.riders.length; i++) o.riders[i].updateWorldMatrix(true, false);
  const e = o.riders[0].matrixWorld.elements;
  const m = o.mid;
  for (let k = 0; k < 3; k++) MID[k] = e[k] * m[0] + e[4 + k] * m[1] + e[8 + k] * m[2] + e[12 + k];
  // (The first level; under a light straight overhead any.)
  const level = Math.sqrt(lx * lx + lz * lz);
  PLANE[0] = level > 1e-4 ? lz / level : 1;
  PLANE[1] = 0;
  PLANE[2] = level > 1e-4 ? -lx / level : 0;
  PLANE[3] = ly * PLANE[2];
  PLANE[4] = lz * PLANE[0] - lx * PLANE[2];
  PLANE[5] = -ly * PLANE[0];
}
/** `ONTO` for one of its riders. */
function riderOnto(o: ShipOutline, r: number): void {
  const e = o.riders[r].matrixWorld.elements;
  const by = 1 / o.texel;
  for (let q = 0; q < 2; q++) {
    const x = PLANE[q * 3] * by;
    const y = PLANE[q * 3 + 1] * by;
    const z = PLANE[q * 3 + 2] * by;
    for (let k = 0; k < 4; k++) ONTO[q * 4 + k] = x * e[k * 4] + y * e[k * 4 + 1] + z * e[k * 4 + 2];
    ONTO[q * 4 + 3] -= x * MID[0] + y * MID[1] + z * MID[2];
  }
}

// ---------------------------------------------------------------- drawing it

/**
 * Every texel of the finest picture is sixteen cells, a bit each, and a point is a mark of four by four of them: wide enough that a plate's points leave no hole between them. The whole is
 * then drawn in again by as much (`drawIn`), so that what is one plate stays whole and its edge lies where its last points do, not half a mark outside. A gap narrower than a texel is shut
 * by it. By where in a texel a mark begins, across and up, its bits there, in the next one, in the one above and in the one beside that.
 */
const MARKS = (() => {
  const t = new Uint16Array(64);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) for (let j = y; j < y + 4; j++) for (let i = x; i < x + 4; i++) t[(y * 4 + x) * 4 + (i >> 2) + (j >> 2) * 2] |= 1 << ((j & 3) * 4 + (i & 3));
  return t;
})();
const SIDE = OUTLINE.core + OUTLINE.rim;
const BITS = new Uint16Array(SIDE * SIDE);
/** Two levels at a time and what lies between them, as plain numbers; and the finer one's bits as the card's half numbers are made of them. */
const FINE = new Float32Array(SIDE * SIDE);
const COARSE = new Float32Array(SIDE * SIDE);
const ACROSS = new Float32Array(SIDE * SIDE);
const COARSE_BITS = new Uint32Array(COARSE.buffer);
/** Half numbers for nought to sixteen sixteenths. */
const SIXTEENTHS = Uint16Array.from({ length: 17 }, (_, i) => THREE.DataUtils.toHalfFloat(i / 16));

/** Each cell of `BITS` kept only where the three after it across, and those of the three rows above, are marked too: two at a time and then two such pairs, each way. */
function drawIn(): void {
  const B = BITS;
  for (let i = 0; i < SIDE * (SIDE - 1) - 1; i++) {
    const w = B[i];
    if (w !== 0) B[i] = w & (((w >> 1) & 0x7777) | ((B[i + 1] & 0x1111) << 3));
  }
  for (let i = 0; i < SIDE * (SIDE - 1) - 1; i++) {
    const w = B[i];
    if (w !== 0) B[i] = w & (((w >> 2) & 0x3333) | ((B[i + 1] & 0x3333) << 2));
  }
  for (let i = 0; i < SIDE * (SIDE - 1); i++) {
    const w = B[i];
    if (w !== 0) B[i] = w & ((w >> 4) | ((B[i + SIDE] & 0x000f) << 12));
  }
  for (let i = 0; i < SIDE * (SIDE - 1); i++) {
    const w = B[i];
    if (w !== 0) B[i] = w & ((w >> 8) | ((B[i + SIDE] & 0x00ff) << 8));
  }
}

/**
 * The ship's pictures as it stands now, into `out` (half numbers) from `at` on: how much of the light each texel is without. Where its outermost points stand in them is kept for
 * `layOutline`. Makes nothing.
 */
export function drawOutline(o: ShipOutline, out: Uint16Array, at: number): void {
  const W = OUTLINE.across;
  standIn(o);
  BITS.fill(0);
  const P = o.points;
  for (let r = 0, i = 0; r < o.riders.length; r++) {
    riderOnto(o, r);
    const ax = ONTO[0] * 4;
    const ay = ONTO[1] * 4;
    const az = ONTO[2] * 4;
    const a1 = (ONTO[3] + SIDE / 2) * 4;
    const bx = ONTO[4] * 4;
    const by = ONTO[5] * 4;
    const bz = ONTO[6] * 4;
    const b1 = (ONTO[7] + SIDE / 2) * 4;
    const end = o.ends[r];
    const last = (SIDE - 5) * 4;
    for (; i < end; i += 3) {
      const x = (ax * P[i] + ay * P[i + 1] + az * P[i + 2] + a1) | 0;
      const y = (bx * P[i] + by * P[i + 1] + bz * P[i + 2] + b1) | 0;
      // (Nothing in the rim: what a wing should carry out there is cut.)
      if (x < 16 || y < 16 || x >= last || y >= last) continue;
      const t = (y >> 2) * SIDE + (x >> 2);
      const m = ((y & 3) * 4 + (x & 3)) * 4;
      BITS[t] |= MARKS[m];
      BITS[t + 1] |= MARKS[m + 1];
      BITS[t + SIDE] |= MARKS[m + 2];
      BITS[t + SIDE + 1] |= MARKS[m + 3];
    }
    for (let e = r * OUTER_EACH * OUTER; e < (r + 1) * OUTER_EACH * OUTER; e += OUTER) {
      const h = o.outer;
      h[e + 3] = ONTO[0] * h[e] + ONTO[1] * h[e + 1] + ONTO[2] * h[e + 2] + ONTO[3];
      h[e + 4] = ONTO[4] * h[e] + ONTO[5] * h[e + 1] + ONTO[6] * h[e + 2] + ONTO[7];
    }
  }
  drawIn();
  for (let y = 0, i = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++, i++) {
      // (The bits that are set, counted.)
      let v = BITS[i];
      v -= (v >> 1) & 0x5555;
      v = (v & 0x3333) + ((v >> 2) & 0x3333);
      v = (v + (v >> 4)) & 0x0f0f;
      v = (v + (v >> 8)) & 0x1f;
      FINE[i] = v / 16;
      out[at + y * W + x] = SIXTEENTHS[v];
    }
  }
  // Each next one: a texel of it lies over two by two of the finer one's, and is those and the ones round them by one, three, three and one eighth each way.
  let n = SIDE;
  let from = SIDE;
  for (let k = 1; k < OUTLINE.levels; k++) {
    const m = (n - OUTLINE.rim) / 2 + OUTLINE.rim;
    for (let y = 0; y < n; y++) {
      for (let x = 4; x < m - 4; x++) {
        const f = y * n + 2 * x - OUTLINE.rim / 2;
        ACROSS[y * m + x] = 0.125 * (FINE[f - 1] + FINE[f + 2]) + 0.375 * (FINE[f] + FINE[f + 1]);
      }
    }
    COARSE.fill(0, 0, m * m);
    for (let y = 4; y < m - 4; y++) {
      const f = (2 * y - OUTLINE.rim / 2) * m;
      for (let x = 4; x < m - 4; x++) {
        const c = y * m + x;
        COARSE[c] = 0.125 * (ACROSS[f - m + x] + ACROSS[f + 2 * m + x]) + 0.375 * (ACROSS[f + x] + ACROSS[f + m + x]);
        // (A half number is a single one's upper bits with its power counted from another nought; under the least of them it is nought.)
        const h = ((COARSE_BITS[c] + 0x1000) >> 13) - 0x1c000;
        out[at + y * W + from + x] = h > 0 ? h : 0;
      }
    }
    FINE.set(COARSE);
    from += m;
    n = m;
  }
}

// ---------------------------------------------------------------- laying it down

/**
 * How a ship's picture lies this frame: [0..2] the place its middle stands for, world metres; [3..5] and [6..8] the ways across and up it, in texels for each metre; [9] how far the farthest
 * of the ship's outermost points lies from where the picture has it, texels.
 */
export const LAID = new Float64Array(10);

/** `LAID` for a ship as it stands now, by the turning, squeezing and leaning of the plane that brings its outermost points closest to where they stood when it was drawn. Makes nothing. */
export function layOutline(o: ShipOutline): void {
  standIn(o);
  const h = o.outer;
  const n = o.riders.length * OUTER_EACH;
  let mu = 0;
  let mv = 0;
  let ms = 0;
  let mt = 0;
  let uu = 0;
  let uv = 0;
  let vv = 0;
  let su = 0;
  let sv = 0;
  let tu = 0;
  let tv = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let r = 0; r < o.riders.length; r++) {
      riderOnto(o, r);
      for (let e = r * OUTER_EACH * OUTER; e < (r + 1) * OUTER_EACH * OUTER; e += OUTER) {
        const u = ONTO[0] * h[e] + ONTO[1] * h[e + 1] + ONTO[2] * h[e + 2] + ONTO[3];
        const v = ONTO[4] * h[e] + ONTO[5] * h[e + 1] + ONTO[6] * h[e + 2] + ONTO[7];
        if (pass === 0) {
          mu += u / n;
          mv += v / n;
          ms += h[e + 3] / n;
          mt += h[e + 4] / n;
          continue;
        }
        const a = u - mu;
        const b = v - mv;
        uu += a * a;
        uv += a * b;
        vv += b * b;
        su += (h[e + 3] - ms) * a;
        sv += (h[e + 3] - ms) * b;
        tu += (h[e + 4] - mt) * a;
        tv += (h[e + 4] - mt) * b;
      }
    }
  }
  // (A ship as flat as a sheet, seen along itself, says nothing of one of the two ways: a grain of "as it was drawn" is held to.)
  uu += 0.01;
  vv += 0.01;
  su += 0.01;
  tv += 0.01;
  const det = uu * vv - uv * uv;
  const a = (su * vv - sv * uv) / det;
  const b = (sv * uu - su * uv) / det;
  const c = (tu * vv - tv * uv) / det;
  const d = (tv * uu - tu * uv) / det;
  let far = 0;
  for (let r = 0; r < o.riders.length; r++) {
    riderOnto(o, r);
    for (let e = r * OUTER_EACH * OUTER; e < (r + 1) * OUTER_EACH * OUTER; e += OUTER) {
      const u = ONTO[0] * h[e] + ONTO[1] * h[e + 1] + ONTO[2] * h[e + 2] + ONTO[3] - mu;
      const v = ONTO[4] * h[e] + ONTO[5] * h[e + 1] + ONTO[6] * h[e + 2] + ONTO[7] - mv;
      const s = a * u + b * v + ms - h[e + 3];
      const t = c * u + d * v + mt - h[e + 4];
      const off = s * s + t * t;
      if (off > far) far = off;
    }
  }
  // Where in the plane the picture's own middle lies.
  const turn = a * d - b * c;
  const ju = mu - (d * ms - b * mt) / turn;
  const jv = mv - (a * mt - c * ms) / turn;
  for (let k = 0; k < 3; k++) {
    LAID[k] = MID[k] + (ju * PLANE[k] + jv * PLANE[3 + k]) * o.texel;
    LAID[3 + k] = (a * PLANE[k] + b * PLANE[3 + k]) / o.texel;
    LAID[6 + k] = (c * PLANE[k] + d * PLANE[3 + k]) / o.texel;
  }
  LAID[9] = Math.sqrt(far);
}
