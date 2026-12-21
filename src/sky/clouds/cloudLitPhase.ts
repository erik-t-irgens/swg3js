// The night body's light on the clouds, spread over its lit part (the moon wave, M1; the cloud-light handoff's doc 08, step 2).
//
// The clouds lit the night body's share of the night light as if all of it came from one point, the middle of the body's disc
// (`rayPhasesOf` at `dot(dir, n.moonDir)`). The droplets' forward spike is about 1.3 degrees wide at the look's 5 micrometres, so any
// cloud in front of a wide body drew a round spot over the middle of its disc, over its dark side too, some 40 to 50 times the light
// a crescent lit 0.2 puts there, and more as it thins (`moon-study.md`, `see-moon-check.md`). Here the phase is averaged over the
// body's lit part instead: its
// disc (the cone of its angular radius about its middle), its phase and its lit side (a sphere lit from its star), once a ray, with
// the octaves blended from that average as before (so they spread with it).
//
// How the average is taken, exactly for every Henyey-Greenstein lobe. Lay the sky about the ray's own direction out on Lambert's
// equal-area plane (a direction at angle g from the ray lands at radius r = 2 sin(g/2)): a solid angle there is an area, and the
// lobe's light, (1 - g^2) / (4 pi (1 + g^2 - 2 g cos g)^1.5), is (1 - g^2) / (4 pi g^1.5) (a^2 + r^2)^-1.5 with a = (1 - g) / sqrt(g).
// So its light over any region is (1 + g) / (4 pi g) times the solid angle the region's image subtends from a point a over the plane's
// middle, and the solid angle of a polygon is a sum of triangles (Van Oosterom and Strackee's), one an edge, from any point of the
// plane: here the lit part's middle, so the triangles are the outline's own size and a small, thin crescent far from the ray keeps its
// figures in single floats. The lit part's outline is laid out as a polygon of a few dozen vertices: the lit arc of the limb (the cone's
// edge) and the terminator (the body's great circle facing its star, seen from here), each vertex worked from the frame's numbers by
// turning a pair of cosine and sine, finer as the crescent thins and the body grows, its edges pushed out so the polygon keeps the
// outline's own area. The polygon's own area (the same fan's) divides, so an even lobe averages to itself exactly. The droplets' spike
// and the rim lobe are taken so; the Draine lobe, smooth across a body, by its value at the midpoints of the fan's triangles' sides
// (exact for a quadratic on each); even scattering is itself. Against a brute-force average over a true lit sphere
// (`cloudLitPhase.test.ts`) the four phases stand, within six radii of the body, within 0.6% for bodies 3 to 40 degrees across at every
// lit share from 0.017 to full (thin crescents' horns the worst), and in single floats within 0.1% of the doubles. A ray more than 135
// degrees from the body's middle eases over to 155 degrees into the point phase at the lit part's middle (where the plane's map
// stretches the outline too far): within 0.8% of the truth there for a 15 degree moon, 2.7% for a 30 degree giant and 4.9% for a 40
// degree one (back-scattered light, a few hundredths of a steradian's). A sliver at the limb is taken at its middle (`LIT_TUNE`).
//
// Gated, eased: the size from 2 to 3 degrees across (under 2 degrees the point, to the bit, and the sun's phases are never touched),
// and the night (the casting sun's sine from 0 to -0.1, the night drama's window, `NIGHT_EASE`): by day the moon's light is a few
// thousandths of the cloud's at most and every day view stays its own to the bit. With the gate at nought nothing of this runs (a
// branch on a uniform) and the phases are the point's to the bit.
//
// Written over operations (`LitOps`: plain numbers for the node tests, three's shading language for the card), as `cloudLight.ts`'
// light, so the march's graph is these functions themselves; the frame's numbers are worked on the main thread in doubles once a
// frame (`writeLitFrame`), allocating nothing.

import { bodyDiscRadius } from '../../core/fx/flareMath.ts';
import { LIGHT_NUM, draineOf, hgOf, phaseOf, type LightLook, type LightOps } from './cloudLight.ts';
import { NIGHT_EASE } from './cloudShape.ts';

/** A kept variable of the operations: a graph's `var`, or a box for numbers. */
export interface LitCell<N> {
  get(): N;
  set(v: N): void;
}

/**
 * The operations the lit part's phase is written over: the light's, and an arc tangent, a reciprocal root, kept variables, a loop and a
 * branch.
 */
export interface LitOps<N> extends LightOps<N> {
  min(a: N, b: N): N;
  /** The angle of (x, y), -pi to pi. */
  atan2(y: N, x: N): N;
  /** One over the root. */
  rsqrt(a: N): N;
  /** 1 where `a` is nought or more, else -1. */
  signOf(a: N): N;
  /** A variable begun at `v`. */
  keep(v: N): LitCell<N>;
  /** `body` run `n` times (`n` a whole count, as a number). */
  repeat(n: N, body: () => void): void;
  /** `body` where `x` is over nought. */
  when(x: N, body: () => void): void;
}

/** The operations over plain numbers (the tests'). */
export const LIT_NUM: LitOps<number> = {
  ...LIGHT_NUM,
  min: Math.min,
  atan2: Math.atan2,
  rsqrt: (a) => 1 / Math.sqrt(a),
  signOf: (a) => (a >= 0 ? 1 : -1),
  keep: (v) => {
    let x = v;
    return {
      get: () => x,
      set: (w) => {
        x = w;
      },
    };
  },
  repeat: (n, body) => {
    for (let i = 0; i < n; i++) body();
  },
  when: (x, body) => {
    if (x > 0) body();
  },
};

/** A four-lane record the frame's numbers stand in (a `THREE.Vector4` in the game, its uniform's node in the graph). */
export interface Lanes<N> {
  x: N;
  y: N;
  z: N;
  w: N;
}

/** How many four-lane records the frame's numbers take (`CLOUD_U.lp`). */
export const LIT_LANES = 7;

/**
 * Not dials: the outline's layout and the gate's windows, each chosen against the brute force (`cloudLitPhase.test.ts`). The lit
 * limb and the terminator are cut into edges of one turn each, at most `stepMostDeg` (the outline's chords, each pushed out so the
 * polygon keeps the area: a 15 degree chord of a 15 degree moon's limb stands within a fiftieth of a degree of it), and finer as the
 * crescent thins and the body grows: `stepFit` times the cube root of the crescent's width at its middle over the disc's radius, over
 * that radius (radians). A chord must stand off its curve by a small share of the crescent's own width, or the polygon's horns grow
 * fat (a 15 degree moon lit 0.017, its crescent 0.06 degrees wide, was a third too bright at its horns at 15 degree steps), and a
 * giant's chords stand farther off for one turn. At most `limbMost` and `termMost` edges (a full limb at 15 degrees is 24; a 40
 * degree giant's thinnest crescents bind them). The average eases in as the body's disc grows from `fromDeg` to `fromDeg + rampDeg`
 * across, as the night comes (the casting sun's sine from 0 to `-1 / NIGHT_EASE`, the night drama's window), and as its lit share
 * grows from nought to `litLeast` (a hair: a new body keeps the point to the bit, and a thin crescent of a small body, whose lit share
 * is still many times its sliver's, is averaged rather than eased back to its middle). A ray whose cosine from the body's middle falls
 * from `farFromCos` (135 degrees) to `farToCos`
 * (155 degrees) eases into the point phase at the lit part's middle, and so does every ray while the lit share falls from `sliverTo`
 * to `sliverFrom` times (1 - cos rho) / 2, the least that shows any lit part at all: under it the outline's sums are nought over
 * nought, and just over it they lose their figures in single floats (a 3.2 degree moon at 1.1 times it was 15% out), so a sliver at
 * the limb is taken at its middle, where it sends a hundredth or two of its half moon's light. A lobe's eccentricity under `gLeast` is
 * eased toward even scattering (its average over a region is even scattering's at nought, where the plane's formula divides by it).
 * The flare's read of the lit part (M2) eases its terminator over `flareEdge` of the disc's radius.
 */
export const LIT_TUNE = {
  stepMostDeg: 15,
  stepFit: 0.045,
  limbMost: 48,
  termMost: 48,
  fromDeg: 2,
  rampDeg: 1,
  litLeast: 1e-4,
  farFromCos: -0.7071,
  farToCos: -0.9063,
  sliverFrom: 1.4,
  sliverTo: 2,
  gLeast: 0.05,
  flareEdge: 0.1,
} as const;

const FOUR_PI = 4 * Math.PI;
const D2R = Math.PI / 180;

/**
 * What the frame hands in (kept fields, a number handed across a call being a number made): the night body's middle (`c*`, unit, the
 * air's `moonDir`), the way from it to its star (`l*`, unit, the air's `nightLit`), its drawn size (degrees, its square's angle) and its
 * disc's share of that square (the air's `nightSizeDeg`, `nightDiscFill`), and the casting sun's sine (the air's `sunDir.y`).
 */
export const LIT_IN = { cx: 0.5, cy: 0.5, cz: 0.5, lx: 0.5, ly: 0.5, lz: 0.5, sizeDeg: 0.5, discFill: 0.5, sunY: 0.5 };

/**
 * The frame's numbers for the lit part, worked from `LIT_IN` in doubles into the seven records `F` (in place, field by field, nothing
 * made): `F[0]` the middle and the gate (0 to 1); `F[1]` the lit side's way across the disc (`e1`, unit, the light's way laid flat on
 * the sky) and the limb's radius on the tangent plane, pushed out; `F[2]` the way along the terminator (`e2`) and the limb's edges;
 * `F[3]` the limb's first vertex (the cosine and sine of its angle from `e1`, at the far horn) and its turn an edge; `F[4]` the
 * terminator's first inner vertex (the cosine and sine of its angle round the body's great circle facing the star) and its turn;
 * `F[5]` the terminator's direction's three coefficients (the middle's, `e1`'s and `e2`'s, the last 1 and left out) and its edges;
 * `F[6]` the lit part's middle (unit). With the gate at nought the rest is left as it stood (nothing reads it).
 */
export function writeLitFrame(F: readonly Lanes<number>[]): void {
  const I = LIT_IN;
  const T = LIT_TUNE;
  const g0 = F[0];
  const cx = I.cx;
  const cy = I.cy;
  const cz = I.cz;
  g0.x = cx;
  g0.y = cy;
  g0.z = cz;
  // The disc's angular radius: its share of its square, as the flare's body path takes it (`flareSources.ts`).
  const rho = bodyDiscRadius(I.sizeDeg, I.discFill);
  const across = (2 * rho) / D2R;
  let gate = (across - T.fromDeg) / T.rampDeg;
  gate = gate < 0 ? 0 : gate > 1 ? 1 : gate;
  let night = -I.sunY * NIGHT_EASE;
  night = night < 0 ? 0 : night > 1 ? 1 : night;
  gate *= night;
  // The phase angle: cos alpha the cosine between the way back to us (-c) and the way to the star (l); the lit share (1 + cos alpha) / 2.
  const lc = I.lx * cx + I.ly * cy + I.lz * cz;
  const ca = lc < -1 ? 1 : lc > 1 ? -1 : -lc;
  const litShare = (1 + ca) * 0.5;
  let lit = litShare / T.litLeast;
  lit = lit < 0 ? 0 : lit > 1 ? 1 : lit;
  gate *= lit;
  g0.w = gate;
  if (!(gate > 0)) return;
  const sa = Math.sqrt(1 - ca * ca > 0 ? 1 - ca * ca : 0);
  // e1: the light's way laid flat across the disc (toward its lit side); where the star stands straight behind or before the body, any
  // way across it (the lit part is then the whole disc or none of it).
  let ex = I.lx - lc * cx;
  let ey = I.ly - lc * cy;
  let ez = I.lz - lc * cz;
  let el = Math.sqrt(ex * ex + ey * ey + ez * ez);
  if (!(el > 1e-9)) {
    // Any unit way across the middle: the world's up laid flat, else its x.
    ex = -cy * cx;
    ey = 1 - cy * cy;
    ez = -cy * cz;
    el = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (!(el > 1e-9)) {
      ex = 1 - cx * cx;
      ey = -cx * cy;
      ez = -cx * cz;
      el = Math.sqrt(ex * ex + ey * ey + ez * ez);
    }
  }
  ex /= el;
  ey /= el;
  ez /= el;
  // e2 = c x e1: along the terminator.
  const fx = cy * ez - cz * ey;
  const fy = cz * ex - cx * ez;
  const fz = cx * ey - cy * ex;
  const sr = Math.sin(rho);
  const tr = Math.tan(rho);
  // How thin the lit part is: a crescent's width at its middle (the limb's radius less the terminator's place along e1 there, the
  // body's normal -(sin(alpha) c + cos(alpha) e1) seen from a sin(rho)'s reciprocal away) over the disc's radius; 1 for a half or
  // more lit (its lit part holds the disc's middle). Nought where no lit part is seen.
  let thin = 1;
  if (ca < 0) {
    // (Past alpha = 180 - rho, sin(alpha) under sin(rho), that place is behind the limb and nothing lit is seen.)
    const w = sa > sr ? rho - Math.atan2(-ca, 1 / sr - sa) : 0;
    thin = w > 0 ? w / rho : 0;
  }
  // The outline's turn an edge, the limb's and the terminator's alike (`LIT_TUNE`'s note).
  let step = (T.stepFit * Math.cbrt(thin)) / rho;
  step = step < T.stepMostDeg * D2R ? step : T.stepMostDeg * D2R;
  // The limb's lit arc: its angle from e1 either way to a horn, cos = -tan(rho) cot(alpha) (the tangent point's normal facing the star
  // just there); the whole limb where the terminator stands wholly on the far side, none where it hides the lit side.
  let ch = sa > 1e-12 ? (-tr * ca) / sa : ca > 0 ? -2 : 2;
  ch = ch < -1 ? -1 : ch > 1 ? 1 : ch;
  const phiH = Math.acos(ch);
  let nl = step > 0 ? Math.ceil((2 * phiH) / step) : T.limbMost;
  nl = nl < 2 ? 2 : nl > T.limbMost ? T.limbMost : nl;
  const dl = (2 * phiH) / nl;
  const pl = dl > 1e-9 ? Math.sqrt(dl / Math.sin(dl)) : 1;
  const g1 = F[1];
  g1.x = ex;
  g1.y = ey;
  g1.z = ez;
  g1.w = tr * pl;
  const g2 = F[2];
  g2.x = fx;
  g2.y = fy;
  g2.z = fz;
  g2.w = nl;
  const g3 = F[3];
  g3.x = Math.cos(phiH);
  g3.y = -Math.sin(phiH);
  g3.z = Math.cos(dl);
  g3.w = Math.sin(dl);
  // The terminator: the body's normals n = cos t (sin(alpha) c + cos(alpha) e1) + sin t e2, facing the star at right angles; seen where
  // n . c is under -sin(rho), from the horn at +phiH (sin t = cos(rho) sin(phiH), cos t = -sin(rho) / sin(alpha)) round through t = pi to
  // the horn at -phiH. Its direction from here is c / sin(rho) + n (the body's middle a sin(rho)'s reciprocal away, its radius one).
  let nt = 0;
  let tStart = Math.PI;
  let dt = 0;
  if (phiH > 1e-9 && phiH < Math.PI - 1e-9 && sa > 1e-12) {
    const st0 = Math.cos(rho) * Math.sin(phiH);
    const ct0 = -sr / sa;
    tStart = Math.atan2(st0, ct0);
    const span = 2 * (Math.PI - tStart);
    nt = step > 0 ? Math.ceil(span / step) : T.termMost;
    nt = nt < 1 ? 1 : nt > T.termMost ? T.termMost : nt;
    dt = span / nt;
  }
  const pt = dt > 1e-9 ? Math.sqrt(dt / Math.sin(dt)) : 1;
  const g4 = F[4];
  g4.x = Math.cos(tStart + dt);
  g4.y = Math.sin(tStart + dt);
  g4.z = Math.cos(dt);
  g4.w = Math.sin(dt);
  // Pushed out about the middle on the tangent plane: the middle's coefficient over `pt` (the direction's length is no matter).
  const g5 = F[5];
  g5.x = 1 / (sr * pt);
  g5.y = sa / pt;
  g5.z = ca;
  g5.w = nt;
  // The lit part's middle (its centroid on the disc seen flat: 4 (1 + k) / (3 pi) of the radius toward e1, k = -cos alpha the lit
  // edge's place across the middle), for the Draine lobe's `1 + alpha cos^2` and the far rays' point.
  const uc = (4 * (1 - ca)) / (3 * Math.PI) * tr;
  let mx = cx + uc * ex;
  let my = cy + uc * ey;
  let mz = cz + uc * ez;
  const ml = Math.sqrt(mx * mx + my * my + mz * mz);
  mx /= ml;
  my /= ml;
  mz /= ml;
  const g6 = F[6];
  g6.x = mx;
  g6.y = my;
  g6.z = mz;
  // A sliver at the limb is taken at its middle, every ray (the share of the point there, 0 to 1; `LIT_TUNE`'s note): by its lit share
  // over the least that still shows any lit part, (1 - cos rho) / 2.
  const shows = litShare / ((1 - Math.cos(rho)) * 0.5);
  let sliver = (T.sliverTo - shows) / (T.sliverTo - T.sliverFrom);
  sliver = sliver < 0 ? 0 : sliver > 1 ? 1 : sliver;
  g6.w = sliver;
}

/**
 * A Henyey-Greenstein lobe's plane height `a = (1 - g) / sqrt(g)` and its light's factor `(1 + g) / (pi g)` (the solid angle's
 * `(1 + g) / (4 pi g)` times 2 for the half angles summed, over the area's half: the crosses are the area twice over), for the
 * eccentricity `g` held to `gLeast` or more.
 */
function lobeOf<N>(o: LitOps<N>, g: N): [N, N] {
  const gg = o.max(g, o.k(LIT_TUNE.gLeast));
  return [o.div(o.sub(o.k(1), gg), o.sqrt(gg)), o.div(o.add(o.k(1), gg), o.mul(o.k(Math.PI), gg))];
}

/**
 * The ray's four phases for the night body averaged over its lit part, into `out` (four kept variables holding the point's phases,
 * `rayPhasesOf` at the body's middle): where the frame's gate (`F[0].w`) is over nought each becomes the point's eased toward the
 * average by the gate; elsewhere nothing runs and they stay the point's to the bit. `dir` is the ray's unit direction, `rimNow` and
 * `rimSharp` the rim lobe's share and eccentricity (`L7.x`, `L7.y`), as `rayPhasesOf` takes them. The march's graph and the tests run
 * this very function.
 *
 * The polygon is summed as a fan of triangles from the lit part's middle. The droplets' spike and the rim lobe (Henyey-Greenstein's)
 * are taken exactly over it (the half angles of Van Oosterom and Strackee's triangles, seen from each lobe's eye); the Draine lobe,
 * smooth over a body, by its value at the midpoints of each triangle's sides (a rule exact for a quadratic on each), its cosine from a
 * place's radius on the plane (`1 - r^2 / 2`, the map's own); the area dividing each is the polygon's own (the crosses' sum).
 */
export function litPhasesInto<N>(o: LitOps<N>, look: LightLook<N>, F: readonly Lanes<N>[], dir: readonly [N, N, N], rimNow: N, rimSharp: N, out: readonly LitCell<N>[]): void {
  const gate = F[0].w;
  o.when(gate, () => {
    const [dx, dy, dz] = dir;
    const cx = F[0].x;
    const cy = F[0].y;
    const cz = F[0].z;
    // The droplets' single scattering and the rim lobe, averaged over the outline (`p0`, `rim`); far from the body, at the lit part's
    // middle (`p0Far`, `rimFar`), eased from the one to the other as the ray's angle from the body's middle crosses `farFromCos` to
    // `farToCos` (each worked only where its share is over nought).
    const p0 = o.keep(o.k(0));
    const rim = o.keep(o.k(0));
    const p0Far = o.keep(o.k(0));
    const rimFar = o.keep(o.k(0));
    const z = o.add(o.add(o.mul(dx, cx), o.mul(dy, cy)), o.mul(dz, cz));
    const m = o.add(o.add(o.mul(dx, F[6].x), o.mul(dy, F[6].y)), o.mul(dz, F[6].z));
    // (A sliver at the limb takes the point at every ray: the frame's `F[6].w`.)
    const farAt = o.min(o.max(o.div(o.sub(o.k(LIT_TUNE.farFromCos), z), o.k(LIT_TUNE.farFromCos - LIT_TUNE.farToCos)), o.k(0)), o.k(1));
    const far = o.keep(o.max(farAt, F[6].w)).get();
    o.when(far, () => {
      p0Far.set(phaseOf(o, look, m));
      rimFar.set(hgOf(o, rimSharp, m));
    });
    o.when(
      o.sub(o.k(1), far),
      () => {
        // The ray's own frame (Duff and others' branchless basis about `dir`): f1, f2 and dir right-handed.
        const s = o.signOf(dz);
        const a = o.div(o.k(-1), o.add(s, dz));
        const b = o.mul(o.mul(dx, dy), a);
        const f1x = o.add(o.k(1), o.mul(o.mul(s, o.mul(dx, dx)), a));
        const f1y = o.mul(s, b);
        const f1z = o.mul(o.k(-1), o.mul(s, dx));
        const f2x = b;
        const f2y = o.add(s, o.mul(o.mul(dy, dy), a));
        const f2z = o.mul(o.k(-1), dy);
        // The two Henyey-Greenstein lobes' heights and factors: the droplets' spike and the rim.
        const [aS, kS] = lobeOf(o, look.spikeG);
        const [aR, kR] = lobeOf(o, rimSharp);
        // A direction's place on the plane (any length): (x, y) in the ray's frame.
        const flat = (vx: N, vy: N, vz: N): [N, N, N] => {
          const inv = o.rsqrt(o.add(o.add(o.mul(vx, vx), o.mul(vy, vy)), o.mul(vz, vz)));
          const ux = o.sub(o.mul(vx, inv), dx);
          const uy = o.sub(o.mul(vy, inv), dy);
          const uz = o.sub(o.mul(vz, inv), dz);
          const r2 = o.add(o.add(o.mul(ux, ux), o.mul(uy, uy)), o.mul(uz, uz));
          const st = o.rsqrt(o.max(o.sub(o.k(1), o.mul(r2, o.k(0.25))), o.k(1e-4)));
          return [o.mul(o.add(o.add(o.mul(ux, f1x), o.mul(uy, f1y)), o.mul(uz, f1z)), st), o.mul(o.add(o.add(o.mul(ux, f2x), o.mul(uy, f2y)), o.mul(uz, f2z)), st), r2];
        };
        // The Draine lobe at a place (x, y) of the plane: its cosine from the ray is 1 - r^2 / 2.
        const draineAt = (x: N, y: N): N => draineOf(o, look.draineG, look.draineAlpha, o.sub(o.k(1), o.mul(o.add(o.mul(x, x), o.mul(y, y)), o.k(0.5))));
        // The lit part's middle on the plane, the fan's centre, and its distance from each lobe's eye.
        const [m0, m1, m2] = flat(F[6].x, F[6].y, F[6].z);
        const mx = o.keep(m0).get();
        const my = o.keep(m1).get();
        const mS = o.keep(o.sqrt(o.add(m2, o.mul(aS, aS)))).get();
        const mR = o.keep(o.sqrt(o.add(m2, o.mul(aR, aR)))).get();
        // A vertex's numbers, kept: its place, its distance from each lobe's eye (the plane's middle, its height up), the Draine lobe
        // at the midpoint of its spoke from the fan's centre, and its place's dot with the centre's.
        const vertexAt = (vx: N, vy: N, vz: N): N[] => {
          const [px, py, r2] = flat(vx, vy, vz);
          const x = o.keep(px).get();
          const y = o.keep(py).get();
          const rest = [o.sqrt(o.add(r2, o.mul(aS, aS))), o.sqrt(o.add(r2, o.mul(aR, aR))), draineAt(o.mul(o.add(mx, x), o.k(0.5)), o.mul(o.add(my, y), o.k(0.5))), o.add(o.mul(mx, x), o.mul(my, y))];
          return [x, y, ...rest.map((v) => o.keep(v).get())];
        };
        const sums = [o.keep(o.k(0)), o.keep(o.k(0)), o.keep(o.k(0)), o.keep(o.k(0))];
        // One edge from the last vertex `p` to `q`, as the fan's triangle from the lit part's middle: its signed area (the cross of its
        // two spokes), each Henyey-Greenstein lobe's half angle over it (Van Oosterom and Strackee's triangle seen from the lobe's eye,
        // a height `h` over the plane's middle: the triple product is h times the cross), and the Draine lobe over it (the cross times
        // the mean of its three midpoints); then `q` is the last. The fan from the lit part's middle sums the same polygon as a fan from
        // the plane's middle would, but its spokes are the outline's own size, so a small, thin crescent far from the ray keeps its
        // figures in single floats (from the plane's middle each triangle is a long sliver and their sum cancels to the few thousandths
        // that are left).
        const edge = (p: readonly LitCell<N>[], q: readonly N[]): void => {
          const px = p[0].get();
          const py = p[1].get();
          const fan = o.sub(o.mul(o.sub(px, mx), o.sub(q[1], my)), o.mul(o.sub(py, my), o.sub(q[0], mx)));
          const pq = o.add(o.mul(px, q[0]), o.mul(py, q[1]));
          const mp = p[5].get();
          const half = (Rm: N, Rp: N, Rq: N, h: N): N => {
            const hh = o.mul(h, h);
            const d = o.add(o.add(o.add(o.mul(o.mul(Rm, Rp), Rq), o.mul(o.add(mp, hh), Rq)), o.mul(o.add(q[5], hh), Rp)), o.mul(o.add(pq, hh), Rm));
            return o.atan2(o.mul(h, fan), d);
          };
          const mids = o.add(o.add(p[4].get(), q[4]), draineAt(o.mul(o.add(px, q[0]), o.k(0.5)), o.mul(o.add(py, q[1]), o.k(0.5))));
          sums[0].set(o.add(sums[0].get(), half(mS, p[2].get(), q[2], aS)));
          sums[1].set(o.add(sums[1].get(), o.mul(fan, o.mul(mids, o.k(1 / 3)))));
          sums[2].set(o.add(sums[2].get(), half(mR, p[3].get(), q[3], aR)));
          sums[3].set(o.add(sums[3].get(), fan));
          for (let k = 0; k < 6; k++) p[k].set(q[k]);
        };
        const ex = F[1].x;
        const ey = F[1].y;
        const ez = F[1].z;
        const rl = F[1].w;
        const fx = F[2].x;
        const fy = F[2].y;
        const fz = F[2].z;
        // The lit limb's vertices from the far horn round the lit side; the first kept for the closing edge.
        const limbAt = (c: N, s2: N): N[] => vertexAt(o.add(cx, o.mul(rl, o.add(o.mul(c, ex), o.mul(s2, fx)))), o.add(cy, o.mul(rl, o.add(o.mul(c, ey), o.mul(s2, fy)))), o.add(cz, o.mul(rl, o.add(o.mul(c, ez), o.mul(s2, fz)))));
        const v0 = limbAt(F[3].x, F[3].y);
        const first = v0.map((v) => o.keep(v));
        const last = v0.map((v) => o.keep(v));
        const cl = o.keep(F[3].x);
        const sl = o.keep(F[3].y);
        o.repeat(F[2].w, () => {
          const c2 = o.keep(o.sub(o.mul(cl.get(), F[3].z), o.mul(sl.get(), F[3].w))).get();
          const s2 = o.keep(o.add(o.mul(sl.get(), F[3].z), o.mul(cl.get(), F[3].w))).get();
          cl.set(c2);
          sl.set(s2);
          edge(last, limbAt(c2, s2));
        });
        // The terminator's inner vertices from the near horn round to the far one, then the edge back to the first.
        const A0 = F[5].x;
        const B0 = F[5].y;
        const C0 = F[5].z;
        const ct = o.keep(F[4].x);
        const st = o.keep(F[4].y);
        o.repeat(o.max(o.sub(F[5].w, o.k(1)), o.k(0)), () => {
          const c = ct.get();
          const s2 = st.get();
          const mid = o.add(A0, o.mul(B0, c));
          const across = o.mul(C0, c);
          edge(last, vertexAt(o.add(o.add(o.mul(mid, cx), o.mul(across, ex)), o.mul(s2, fx)), o.add(o.add(o.mul(mid, cy), o.mul(across, ey)), o.mul(s2, fy)), o.add(o.add(o.mul(mid, cz), o.mul(across, ez)), o.mul(s2, fz))));
          const c2 = o.keep(o.sub(o.mul(c, F[4].z), o.mul(s2, F[4].w))).get();
          const s3 = o.keep(o.add(o.mul(s2, F[4].z), o.mul(c, F[4].w))).get();
          ct.set(c2);
          st.set(s3);
        });
        edge(
          last,
          first.map((c) => c.get()),
        );
        // Each lobe's average over the polygon's own area (the fan's crosses' sum, the area twice over).
        const area = sums[3].get();
        p0.set(o.mix(o.div(o.mul(kS, sums[0].get()), area), o.div(sums[1].get(), area), look.draineShare));
        // The rim eased toward even scattering under `gLeast` (where its formula held the eccentricity up).
        rim.set(o.mix(o.k(1 / FOUR_PI), o.div(o.mul(kR, sums[2].get()), area), o.min(o.div(rimSharp, o.k(LIT_TUNE.gLeast)), o.k(1))));
      },
    );
    // As `rayPhasesOf` makes the four from the single-scattering phase, each eased from the point's by the gate.
    const iso = o.k(1 / FOUR_PI);
    const c1 = look.octavePhase;
    const c2 = o.mul(c1, c1);
    const q = o.keep(o.mix(p0.get(), p0Far.get(), far)).get();
    const want = [o.add(q, o.mul(rimNow, o.mix(rim.get(), rimFar.get(), far))), o.mix(iso, q, c1), o.mix(iso, q, c2), o.mix(iso, q, o.mul(c2, c1))];
    for (let k = 0; k < 4; k++) out[k].set(o.mix(out[k].get(), want[k], gate));
  });
}

/**
 * The moon wave (M2): how much a place of a body's disc is lit, for the flare's occlusion (its taps over the body's own disc): the place
 * (x, y) in the disc's radii on the screen, the lit side's way across the screen (lx, ly, unit) and `k`, the lit edge's place across the
 * middle (`L . c`, the way to the star against the body's): lit where u, along the lit way, is over k sqrt(1 - v^2), v across it (the
 * sphere's terminator seen flat, `writeLitFrame`'s outline as the flare's coarse taps need it), eased over `flareEdge` of the radius so
 * the flare's read moves smoothly as the phase turns. 0 to 1.
 */
export function litWeightOf<N>(o: LightOps<N> & Pick<LitOps<N>, 'min'>, x: N, y: N, lx: N, ly: N, k: N): N {
  const u = o.add(o.mul(x, lx), o.mul(y, ly));
  const v = o.sub(o.mul(y, lx), o.mul(x, ly));
  const edge = o.mul(k, o.sqrt(o.max(o.sub(o.k(1), o.mul(v, v)), o.k(0))));
  return o.min(o.max(o.add(o.div(o.sub(u, edge), o.k(LIT_TUNE.flareEdge)), o.k(0.5)), o.k(0)), o.k(1));
}
