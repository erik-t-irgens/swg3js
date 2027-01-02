// Whether a place in a room's box is in the room.
//
// Who is put down somewhere without walking there (a teleport, a ship first seen, a person stood by the data) is asked for by the rooms'
// boxes, and a room's box holds far more than the room: the hillside over a bunker, the ice beside Echo Base's hangar. Whoever was put down there
// was in a room, where the ground does not hold, and fell. The room's walkable floor does not tell it either: a cave's ledges, a
// dungeon's pits and the tops of things are stood on and carry none (a fifth of the caves' ground), and the hill over a room has that floor below it.
//
// The room's own faces do. They are turned into the room, so straight under somebody in it the nearest is turned up to them, whatever it is
// and however far down, and straight over them the nearest is turned down; on a room's roof the one below shows its back and there is
// none above, and beside a room there is neither. Either of the two is enough: a courtyard has no ceiling, a pit no bottom, and a lamp hung between
// somebody and the floor often has no top.
//
// A room's faces are laid out in columns the first time it is asked, so that an ask reads a handful of them and makes nothing.
// Pure of the streamer; three is its types alone.
import type * as THREE from 'three';

/** The parts of a loaded model this reads. */
export interface RoomModel {
  primitives: readonly { geometry: THREE.BufferGeometry; material: THREE.Material; cell: number }[];
}

/** A face turned up this near somebody's feet, over them or under, is what they stand on, metres: a place in the data is rounded, and a step is stood on by its edge. */
const STEP = 0.6;
/** Faces this near one another are one: a floor and the ceiling under it with nothing between, metres. */
const SAME = 1e-3;
/** How many faces a column is meant to hold, and how many columns a room has at the most to a side. */
const FACES_A_COLUMN = 4;
const MOST_COLUMNS = 128;

/** One room's faces, those that stand upright left out: a line straight down meets none of them. */
interface Faces {
  count: number;
  /** Nine numbers a face, and which way it is turned: 1 up, -1 down, 0 drawn from both sides. */
  at: Float32Array;
  turned: Int8Array;
  /** The columns: their corner, how many to a side and how wide, and which faces each holds, one column's after another's. */
  x0: number;
  z0: number;
  nx: number;
  nz: number;
  wide: number;
  first: Int32Array;
  held: Int32Array;
}

/** Each model's rooms as they are first asked, by the model. */
const MODELS = new WeakMap<RoomModel, (Faces | undefined)[]>();

/** A room's faces laid out: a millisecond or so for the largest there are, once, so numbers are written straight into their places. */
function facesOf(model: RoomModel, cell: number): Faces {
  const pieces = model.primitives.filter((p) => p.cell === cell && !p.material.transparent && !p.material.userData.invisible && !!p.geometry.getAttribute('position'));
  let most = 0;
  for (const p of pieces) most += Math.floor((p.geometry.index ?? p.geometry.getAttribute('position')).count / 3);
  const all = new Float32Array(most * 9);
  const ways = new Int8Array(most);
  let count = 0;
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (const p of pieces) {
    const v = p.geometry.getAttribute('position');
    const ix = p.geometry.index;
    const n = ix ? ix.count : v.count;
    // (Three's own number for both sides; its module is not loaded here.)
    const both = p.material.side === 2;
    for (let i = 0; i + 2 < n; i += 3) {
      const k = count * 9;
      for (let q = 0; q < 3; q++) {
        const c = ix ? ix.getX(i + q) : i + q;
        all[k + q * 3] = v.getX(c);
        all[k + q * 3 + 1] = v.getY(c);
        all[k + q * 3 + 2] = v.getZ(c);
      }
      // Twice its area seen from above, more than nought where it is turned up.
      const up = (all[k + 5] - all[k + 2]) * (all[k + 6] - all[k]) - (all[k + 3] - all[k]) * (all[k + 8] - all[k + 2]);
      if (Math.abs(up) < 1e-6) continue;
      ways[count++] = both ? 0 : up > 0 ? 1 : -1;
      for (let q = k; q < k + 9; q += 3) {
        if (all[q] < x0) x0 = all[q];
        if (all[q] > x1) x1 = all[q];
        if (all[q + 2] < z0) z0 = all[q + 2];
        if (all[q + 2] > z1) z1 = all[q + 2];
      }
    }
  }
  const at = all.slice(0, count * 9);
  const wide = count ? Math.max(0.25, Math.sqrt(((x1 - x0) * (z1 - z0) * FACES_A_COLUMN) / count), (x1 - x0) / MOST_COLUMNS, (z1 - z0) / MOST_COLUMNS) : 1;
  const nx = count ? Math.floor((x1 - x0) / wide) + 1 : 0;
  const nz = count ? Math.floor((z1 - z0) / wide) + 1 : 0;
  const first = new Int32Array(nx * nz + 1);
  let held = new Int32Array(0);
  // Counted, then laid down: the first round says how many each column holds, the second which.
  for (const lay of [false, true]) {
    for (let i = 0; i < count; i++) {
      const k = i * 9;
      const i0 = Math.floor((Math.min(at[k], at[k + 3], at[k + 6]) - x0) / wide);
      const i1 = Math.floor((Math.max(at[k], at[k + 3], at[k + 6]) - x0) / wide);
      const j0 = Math.floor((Math.min(at[k + 2], at[k + 5], at[k + 8]) - z0) / wide);
      const j1 = Math.floor((Math.max(at[k + 2], at[k + 5], at[k + 8]) - z0) / wide);
      for (let j = j0; j <= j1; j++)
        for (let q = i0; q <= i1; q++) {
          if (lay) held[--first[j * nx + q]] = i;
          else first[j * nx + q]++;
        }
    }
    if (lay) break;
    for (let c = 1; c < first.length; c++) first[c] += first[c - 1];
    held = new Int32Array(first[first.length - 1]);
  }
  return { count, at, turned: ways.slice(0, count), x0, z0, nx, nz, wide, first, held };
}

/** How much air a body put down in a room has over its feet at the least, metres: where the ground runs just under a buried room's ceiling, whoever is put down on it is on the hill. */
export const HEAD_ROOM = 1.2;

/**
 * Whether the point `p` of a building's own frame, taken for somebody's feet, is in its room `cell`, whose box holds it. `head` is how far over it the
 * room's ceiling must stand where the room has no floor at the feet themselves. A room with no face of its own is taken by its box. Makes nothing
 * past the first ask of a room.
 */
export function insideRoom(model: RoomModel, cell: number, p: THREE.Vector3, head = 0): boolean {
  let rooms = MODELS.get(model);
  if (rooms === undefined) MODELS.set(model, (rooms = []));
  const f = (rooms[cell] ??= facesOf(model, cell));
  if (f.count === 0) return true;
  const i = Math.floor((p.x - f.x0) / f.wide);
  const j = Math.floor((p.z - f.z0) / f.wide);
  if (i < 0 || j < 0 || i >= f.nx || j >= f.nz) return false;
  const c = j * f.nx + i;
  const at = f.at;
  let under = -Infinity;
  let over = Infinity;
  let underIn = false;
  let overIn = false;
  for (let q = f.first[c]; q < f.first[c + 1]; q++) {
    const t = f.held[q];
    const k = t * 9;
    const ax = at[k] - p.x;
    const az = at[k + 2] - p.z;
    const bx = at[k + 3] - p.x;
    const bz = at[k + 5] - p.z;
    const cx = at[k + 6] - p.x;
    const cz = at[k + 8] - p.z;
    // Each corner's share of the point, all of one sign where the face stands over or under it.
    const a = bx * cz - bz * cx;
    const b = cx * az - cz * ax;
    const g = ax * bz - az * bx;
    if (!((a >= 0 && b >= 0 && g >= 0) || (a <= 0 && b <= 0 && g <= 0))) continue;
    const all = a + b + g;
    if (all === 0) continue;
    const y = (at[k + 1] * a + at[k + 4] * b + at[k + 7] * g) / all;
    const turned = f.turned[t];
    if (turned >= 0 && y > p.y - STEP && y < p.y + STEP) return true;
    if (y <= p.y) {
      if (y > under + SAME) {
        under = y;
        underIn = turned >= 0;
      } else if (y > under - SAME && turned >= 0) underIn = true;
    } else if (y < over - SAME) {
      over = y;
      overIn = turned <= 0;
    } else if (y < over + SAME && turned <= 0) overIn = true;
  }
  return overIn ? over - p.y >= head : underIn;
}
