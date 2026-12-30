// A look of the clouds' trace: which way it goes, how far off the scene stands behind it, and whether it sees the sky. Written once for the two
// programs that take the same looks and have to agree on them: the march (`marchGraph`, `cloudMarch.ts`), whose last step lays the kept pictures
// of the far clouds on a look at the sky, and the program that lays them ready for it (`keptLayCompute`, `cloudKeptGpu.ts`).
import * as TSL from 'three/tsl';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const { clamp, float, floor, ivec2, max, normalize, select, sqrt, vec2, vec3 } = TSL as Any;

/** The scene's depth at a texel made a view distance (`airHazeMath.ts`'s `viewZOfDepth`), reversed or not. */
export function viewZ(d: Any, near: Any, far: Any, reversed: boolean): Any {
  return reversed ? near.mul(far).div(near.add(d.mul(far.sub(near)))) : near.mul(far).div(far.sub(d.mul(far.sub(near))));
}

/**
 * Whether a depth texel is the clear: a pixel where nothing solid was drawn is the sky, never a surface at the far plane (a deck 1.5 km up is
 * already 8.6 km away at ten degrees, as far off as that plane may stand).
 */
export function skyDepth(d: Any, reversed: boolean): Any {
  return reversed ? d.lessThanEqual(0) : d.greaterThanEqual(1);
}

/** A texel's place on the screen in normalised device coordinates (x right, y up) from its texture coordinate (rows from the top). */
export function ndcOf(st: Any): Any {
  return vec2(st.x.mul(2).sub(1), float(1).sub(st.y.mul(2)));
}

/** A view ray's length to a view depth `z` at a place `ndc`, for the view's extents `p1.xy`. */
export function rayLengthOf(z: Any, ndc: Any, p1: Any): Any {
  const vx = ndc.x.mul(p1.x);
  const vy = ndc.y.mul(p1.y);
  return z.mul(sqrt(float(1).add(vx.mul(vx)).add(vy.mul(vy))));
}

/** The middle of trace pixel `tp` as a texture coordinate, of a trace of `size` pixels. */
export function sightAt(tp: Any, size: Any): Any {
  return tp.add(0.5).div(size);
}

/** A look's way in the world (a unit vector) from its place `ndc`: the camera's turn (`turn`) of its view direction, for the view's extents `p1.xy`. */
export function sightWayOf(ndc: Any, p1: Any, turn: Any): Any {
  return normalize(turn.mul(vec3(ndc.x.mul(p1.x), ndc.y.mul(p1.y), -1)));
}

/** What the scene behind a look is read from: its depth, the frame's planes (`p0.xy`), and the view's extents and the scene's own size (`p1`). */
export interface SightScene {
  depth: Any;
  p0: Any;
  p1: Any;
  reversed: boolean;
}
/**
 * How far off the scene stands behind the look at (`st`, `ndc`), metres, into `far` (handed in at nought): the farthest of the four scene pixels round the look's middle, and past
 * every distance where any of them is the sky's. So a look over a roof's edge goes on to the sky, and the composite's depth match gives the roof its own. `at`, where it is asked
 * for, is that farthest pixel's place (the last of equals).
 */
export function sightFarInto(far: Any, at: Any | null, st: Any, ndc: Any, s: SightScene): void {
  const q = floor(st.mul(s.p1.zw).sub(0.5));
  for (let j = 0; j <= 1; j++) {
    for (let i = 0; i <= 1; i++) {
      const p = ivec2(clamp(q.add(vec2(i, j)), vec2(0), s.p1.zw.sub(1)));
      const dz = float(s.depth.load(p).x);
      const dist = select(skyDepth(dz, s.reversed), float(1e9), rayLengthOf(viewZ(dz, s.p0.x, s.p0.y, s.reversed), ndc, s.p1));
      if (at !== null) at.assign(select(dist.greaterThanEqual(far), p, at));
      far.assign(max(far, dist));
    }
  }
}

/** Whether a look that ends `end` metres off sees the sky: it goes as far as the march does (`most`), and land is never drawn that far off. */
export function sightIsSky(end: Any, most: Any): Any {
  return end.greaterThanEqual(most);
}
