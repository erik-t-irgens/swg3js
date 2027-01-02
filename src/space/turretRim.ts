// What of its own ship a gun would shoot through: for each way round, how high it has to point to clear the hull. Worked out once,
// from the hull's own triangles as the gun sees them, and kept as the small table `TurretMount.rim` has.
//
// A table and not a ray at every shot: it costs a few comparisons, the gun and the aim can both be held to it, and a gunner knows
// what they can reach before they turn to it. What it can't say is that there is sky under something (a dish on a mast): all
// that lies lower than the highest thing that way counts as shut.
//
// A triangle's shape against the sky is its edges': along a straight edge, as it goes by, the highest it stands is at one of the
// bearings asked about, at its ends, or where it comes nearest. So no rays are sent, and a hull of twenty thousand triangles takes
// some milliseconds. `aroundGun` may be given the triangles in portions, with a breath between.
//
// Pure: no three, no DOM.
import { RIM } from './turretAim.ts';

/** The bearings asked about while it is worked out: two for each of the table's. */
const FINE = RIM * 2;
const STEP = (2 * Math.PI) / FINE;

/** A table being worked out: the highest thing met at each bearing so far (rad). */
export interface RimWork {
  readonly high: Float64Array;
  /** How far past the hull a shot has to go (m): as far as the muzzles lie off the gun's middle, and the bolt's own width. */
  readonly clear: number;
  /** What is nearer than this is the turret's own place in the hull, and no shot meets it (m). */
  readonly near: number;
}
export const newRim = (clear: number, near: number): RimWork => ({ high: new Float64Array(FINE).fill(-Math.PI / 2), clear, near });

/** A point of the hull at `x`, `y`, `z` from the gun's middle, in the turret's own frame (+Y out of the hull, +Z ahead). */
function point(w: RimWork, x: number, y: number, z: number): void {
  const flat = Math.sqrt(x * x + z * z);
  const far = Math.sqrt(flat * flat + y * y);
  if (far < w.near) return;
  const el = Math.atan2(y, flat) + Math.asin(Math.min(1, w.clear / far));
  const at = Math.atan2(x, z) / STEP;
  const i = Math.floor(at);
  // (It counts at the bearing on each side of it.)
  const a = ((i % FINE) + FINE) % FINE;
  const b = (a + 1) % FINE;
  if (el > w.high[a]) w.high[a] = el;
  if (el > w.high[b]) w.high[b] = el;
}

/** An edge of the hull, from `a` to `b`: each bearing asked about that it crosses, and where it comes nearest the gun's axis. */
function edge(w: RimWork, ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
  const dx = bx - ax;
  const dz = bz - az;
  const long = dx * dx + dz * dz;
  if (long < 1e-12) return;
  const near = -(ax * dx + az * dz) / long;
  if (near > 0 && near < 1) point(w, ax + dx * near, ay + (by - ay) * near, az + dz * near);
  const from = Math.atan2(ax, az);
  let round = Math.atan2(bx, bz) - from;
  round -= Math.round(round / (2 * Math.PI)) * 2 * Math.PI;
  const first = Math.ceil(Math.min(from, from + round) / STEP);
  const last = Math.floor(Math.max(from, from + round) / STEP);
  for (let i = first; i <= last; i++) {
    const s = Math.sin(i * STEP);
    const c = Math.cos(i * STEP);
    const side = ax * c - az * s;
    const over = side - (bx * c - bz * s);
    if (Math.abs(over) < 1e-12) continue;
    const k = side / over;
    if (k > 0 && k < 1) point(w, ax + dx * k, ay + (by - ay) * k, az + dz * k);
  }
}

/**
 * Some of the hull's triangles, `from` to `to` (counted in corners, three a triangle): `at` their points, `index` which three make
 * each or null where they stand in order, and `m` what takes a point into the turret's own frame with the gun's middle at nought
 * (sixteen numbers, a column at a time, as three has them).
 */
export function aroundGun(w: RimWork, at: ArrayLike<number>, index: ArrayLike<number> | null, m: ArrayLike<number>, from: number, to: number): void {
  const c = new Float64Array(9);
  for (let i = from; i + 2 < to; i += 3) {
    for (let k = 0; k < 3; k++) {
      const p = (index ? index[i + k] : i + k) * 3;
      const x = at[p];
      const y = at[p + 1];
      const z = at[p + 2];
      c[k * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
      c[k * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      c[k * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    for (let k = 0; k < 3; k++) {
      const a = k * 3;
      const b = ((k + 1) % 3) * 3;
      point(w, c[a], c[a + 1], c[a + 2]);
      edge(w, c[a], c[a + 1], c[a + 2], c[b], c[b + 1], c[b + 2]);
    }
  }
}

/** The table: at each bearing the highest thing within one step of it to either side, since the gun reads it along a line from one to the next. */
export function rimOf(w: RimWork): Float64Array {
  const rim = new Float64Array(RIM);
  for (let i = 0; i < RIM; i++) {
    let most = -Math.PI / 2;
    for (let k = -2; k <= 2; k++) most = Math.max(most, w.high[(i * 2 + k + FINE) % FINE]);
    rim[i] = most;
  }
  return rim;
}
