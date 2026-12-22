// What the camera shows, and the world's points and lines put on the screen by it: the one copy of the arithmetic the world
// editor's gizmo (src/editor/gizmo.ts) and the movement tools' lines (src/ui/moveLines.ts) both draw by.
//
// A frame makes nothing. The view is a kept record, a point rides in a kept array (`P`), and a line's points are read out of
// the array that holds them, since a number handed to a call the compiler does not build in is a number made.
//
// Pure: no three, no page. Every import with its `.ts` extension (there is none), no enum, no namespace.

/** What the camera shows: a kept record its owner writes once a frame. */
export interface ScreenView {
  /** The camera's projection times its view, three's column-major sixteen. */
  vp: Float64Array;
  /** Its inverse. */
  inv: Float64Array;
  /** The screen, CSS pixels. */
  w: number;
  h: number;
  /** Where the eye is, and the way it looks (unit). */
  ex: number;
  ey: number;
  ez: number;
  fx: number;
  fy: number;
  fz: number;
  /** Pixels a metre covers one metre in front of the eye: half the screen's height over the tangent of half the field. */
  focal: number;
}

/** A view with nothing in it, its fields doubles from the start. */
export function screenView(): ScreenView {
  return { vp: new Float64Array(16), inv: new Float64Array(16), w: 0.5, h: 0.5, ex: 0.5, ey: 0.5, ez: 0.5, fx: 0.5, fy: 0.5, fz: 0.5, focal: 0.5 };
}

/** A point of the world to project, kept: what every projection of a frame is handed. */
export const P = new Float64Array(3);

/** `P` projected to the screen, into `out[k]`, `out[k + 1]`; false behind the eye. Nothing is made. */
export function projectP(v: ScreenView, out: Float64Array, k: number): boolean {
  const m = v.vp;
  const x = P[0];
  const y = P[1];
  const z = P[2];
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
  const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (!(cw > 1e-6)) return false;
  out[k] = (cx / cw * 0.5 + 0.5) * v.w;
  out[k + 1] = (0.5 - cy / cw * 0.5) * v.h;
  return true;
}

/** A point projected to the screen, into `out[k]`, `out[k + 1]`; false behind the eye (the plain form, for the tests and the console). */
export function projectInto(v: ScreenView, x: number, y: number, z: number, out: Float64Array, k: number): boolean {
  P[0] = x;
  P[1] = y;
  P[2] = z;
  return projectP(v, out, k);
}

/**
 * How near the eye a line is cut, metres in front of it: the camera's own near plane (`ThirdPersonCamera`). A line with one end
 * behind the eye has no place on the screen for that end, and drawn to where the arithmetic puts it, it is a wild stroke right
 * across the picture: it is drawn to where it passes this plane instead.
 */
export const NEAR_CUT = 0.05;

/**
 * The point `src` holds at `at` put on the screen: its place into `out[0]` and `out[1]`, and into `out[2]` how far in front of the
 * eye it is, metres. False nearer than `NEAR_CUT` or behind, where it has no place. Nothing is made.
 */
export function projectOf(v: ScreenView, src: Float64Array, at: number, out: Float64Array): boolean {
  const m = v.vp;
  const x = src[at];
  const y = src[at + 1];
  const z = src[at + 2];
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (!(cw >= NEAR_CUT)) return false;
  out[0] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / cw * 0.5 + 0.5) * v.w;
  out[1] = (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / cw * 0.5) * v.h;
  out[2] = cw;
  return true;
}

/**
 * A path of the world -- the points `from` to `to` (that one left out) of `pts`, three numbers each -- put on the screen and cut
 * at `NEAR_CUT`: the screen's points into `xy`, two numbers each, one run of them after another, and where each run ends (counted
 * in points) into `ends`. Answers how many runs there are: one for a path wholly in front of the eye, none for one wholly behind
 * it, more for one that goes behind and comes back. A path of n points leaves at most two n in `xy`. Nothing is made.
 */
export function projectPath(v: ScreenView, pts: Float64Array, from: number, to: number, xy: Float64Array, ends: Int32Array): number {
  const m = v.vp;
  const w = v.w;
  const h = v.h;
  let n = 0;
  let runs = 0;
  let begun = 0;
  // The point before, in the camera's own terms, and whether it stood in front of the plane.
  let ax = 0.5;
  let ay = 0.5;
  let aw = 0.5;
  let was = false;
  for (let p = from; p < to; p++) {
    const k = p * 3;
    const x = pts[k];
    const y = pts[k + 1];
    const z = pts[k + 2];
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    const now = cw >= NEAR_CUT;
    if (p > from && now !== was) {
      // Through the plane between the two: a point there, which ends the run or begins one.
      const t = (NEAR_CUT - aw) / (cw - aw);
      const qx = ax + (cx - ax) * t;
      const qy = ay + (cy - ay) * t;
      xy[n * 2] = (qx / NEAR_CUT * 0.5 + 0.5) * w;
      xy[n * 2 + 1] = (0.5 - qy / NEAR_CUT * 0.5) * h;
      n++;
      if (!now) {
        ends[runs++] = n;
        begun = n;
      }
    }
    if (now) {
      xy[n * 2] = (cx / cw * 0.5 + 0.5) * w;
      xy[n * 2 + 1] = (0.5 - cy / cw * 0.5) * h;
      n++;
    }
    ax = cx;
    ay = cy;
    aw = cw;
    was = now;
  }
  if (n > begun) ends[runs++] = n;
  return runs;
}
