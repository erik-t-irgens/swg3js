// The clouds' fill-in over frames on WebGPU (the GPU port's pass 3, wave 2, maker T; the design's 2.2 "the trace and filling in",
// "reset by motion"), by method-2016's "B-code" preset: Schneider's way as his released code has it, read for its method only, no
// code of anyone's:
//
//   1. **The picture.** The trace is the display's own size; the march (`cloudMarch.ts`) takes one pixel of each four by four a
//      frame, the same place in every tile, the places walked in the Bayer order (`BAYER_ORDER`, `cloudTune.ts`), into a target a
//      sixteenth of the trace's size (`quarterOf` each way). No checkerboard between tiles, no rule at a depth edge.
//   2. **The resolve** (`resolveGraph`, into the trace-sized history, two taken in turn): every pixel's new value is this frame's rays
//      read bilinearly on their own lattice (the quarter's coordinate the pixel's place less the frame's, over four), which for the
//      pixel marched this frame is its own ray exactly. Its history is found where its cloud stood last frame (its point at his
//      reprojection point's distance, the march's second distance, moved back by its drift and the camera's own move, seen by last
//      frame's camera: ours, part 12; the haze's own mean distance carried beside it for the composite and the motion), or, where
//      no cloud stands in front of the surface its ray ends at, where that surface stood last frame by the scene's own motion (the
//      cockpit, which rides with the camera, where it stands now: `followsSurfaceOf`, `historyPlaceOf`), fetched by the four by
//      four Lagrange cubic, never under nought (his). A marched pixel takes `freshShareOf` of its ray (at most `freshFar` of it
//      where its cloud stands farther off than the even reach, `farFreshOf`, since the far steps' fraction moves on each march),
//      every other pixel leans `staleShareOf` toward the new value, by the wind under it and the camera's turn (his). The point is
//      the march's past its near cut (`historyPointOf`, wave 6: the ray's first step, at least `nearFogReach` since wave 6b), and a
//      pixel whose new value's rays met fog within that cut and reach past it takes at least `nearFogFresh` of it, a share of them
//      that share (`nearFogShareOf`, the mark taken by the new value's own weights). No clamp and no distance test (his). Ours
//      carried in: the surface test alone (with its same-surface rule): a history marched against another surface than this pixel's
//      ray meets now is not used, and the new value weighs this frame's rays by how near their ray ends are to this pixel's. Its
//      fixes: two ray ends each at their frame's reach are one surface (the reach flips with the storms), the same-surface rule looks
//      at the three by three round the history's place, and where no ray of a pixel's own surface is near and the nearest one's cloud
//      stands behind it, the pixel takes an empty ray, not the sky's cloud.
//   3. **Resets** (ours, part 15): the whole history at a cut (`postfx.reset()`, a resize, the switch on, a layer changed, a jump
//      past `cutMove`, `cutTurn` or `cutZoom`); then, as off the picture, every pixel takes its new value whole.
//   4. **The motion** (`motionGraph`): the clouds' own motion (each pixel's cloud point moved by its drift and the camera) laid over
//      the scene's motion by what the cloud covers, into a target the scene's size the edge smoothing reads in place of the scene's
//      own motion on a frame the clouds drew (`TAA_MOTION_IN`), its reactive mark raised under cloud.
//
// The rules the node tests hold are written here once as numbers, over `ShapeOps`, or over `JumpOps` for those that choose
// (`historyUvInto`, `followsSurfaceOf`, `historyPlaceOf`, `nearFogMarkOf`, `nearFogShareOf`, `freshShareOf`, `farFreshOf`,
// `staleShareOf`, `windShareOf`, `turnTermOf`, `lagrangeWeightsWith`) beside the graphs that are their card form; the point the march
// hands the history, and what it hands on as getting through, are `cloudTune.ts`' (`historyPointOf`, `handedOnOf`). Nothing here is
// loaded on the WebGL path.

import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { chainMaterial, graph, type ChainGraph } from '../../core/gpu/gpuChain.ts';
import { liveTexture } from '../../core/gpu/gpuGround.ts';
import { preRatioNode } from '../exposure/preExpose.ts';
import type { JumpOps } from './cloudJump.ts';
import type { ShapeOps } from './cloudShape.ts';
import { CLOUD_TUNE } from './cloudTune.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, abs, clamp, float, floor, ivec2, length, max, min, mix, normalize, outputStruct, select, sqrt, struct, texture, transpose, uniform, uv, vec2, vec3, vec4, renderGroup } = TSL as Any;

/** What the fill-in has done, for `__debug.clouds()` and the tests. */
export const CLOUD_REUSE_STATS = { resolved: 0, resets: 0, fullFrames: 0, motionDrawn: 0, cuts: 0 };

/** The trace's distances are kept in kilometres (a storm's 80 km reach is past a half float's 65,504). */
export const DIST_UNIT = 0.001;

/**
 * The history texels the same-surface rule looks at round the texel a pixel's history place stands in, as (x, y) offsets: its own,
 * the four beside it, the four corners, so of texels on the same surface the nearest is taken.
 */
export const SAME_SURFACE_ORDER: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];

// ---------------------------------------------------------------- the rules as numbers (the node tests' twins of the graphs)

/**
 * Where a trace pixel's cloud stood on last frame's screen (the resolve's and the motion's rule, in numbers): the pixel at `ndc`
 * (x right, y up) looking along the camera's turn `turn` (a Matrix3's column-major elements, camera to world) with half-angle
 * tangents `tan`, its cloud `dist` metres away drifting at (`vx`, `vz`) m/s, the camera moved by `dc` (now less last frame's,
 * metres) in `dt` seconds, seen by last frame's turn `prevTurn` and tangents `prevTan`. Into `out` as [u, v] (rows from the top),
 * and answers whether it stood in front of last frame's camera.
 */
export function historyUvInto(out: Float64Array | number[], ndcX: number, ndcY: number, turn: ArrayLike<number>, tan: ArrayLike<number>, dist: number, vx: number, vz: number, dt: number, dc: ArrayLike<number>, prevTurn: ArrayLike<number>, prevTan: ArrayLike<number>): boolean {
  const lx = ndcX * tan[0];
  const ly = ndcY * tan[1];
  const lz = -1;
  const t = turn;
  let wx = t[0] * lx + t[3] * ly + t[6] * lz;
  let wy = t[1] * lx + t[4] * ly + t[7] * lz;
  let wz = t[2] * lx + t[5] * ly + t[8] * lz;
  const n = Math.sqrt(wx * wx + wy * wy + wz * wz);
  wx /= n;
  wy /= n;
  wz /= n;
  // The point last frame, from last frame's camera: where it is now, less its drift, plus the camera's own move.
  const px = wx * dist - vx * dt + dc[0];
  const py = wy * dist + dc[1];
  const pz = wz * dist - vz * dt + dc[2];
  const p = prevTurn;
  const cx = p[0] * px + p[1] * py + p[2] * pz;
  const cy = p[3] * px + p[4] * py + p[5] * pz;
  const cz = p[6] * px + p[7] * py + p[8] * pz;
  const front = cz < -1e-3;
  const iz = front ? -1 / cz : 0;
  const nx = (cx * iz) / prevTan[0];
  const ny = (cy * iz) / prevTan[1];
  out[0] = nx * 0.5 + 0.5;
  out[1] = 0.5 - ny * 0.5;
  return front;
}

/**
 * The most air in front of a surface, kilometres, through which that surface's history still follows it (`followsSurfaceOf`): 2 m,
 * the depth match's own fixed part, which holds the air a body or a near surface stands in (a cockpit's and a cabin's air carries no
 * cloud while the camera is inside it, the march's `inside`, and its rays end with their point at their own end). Not the match's
 * share of the distance, which grows with it: cloud filling the last few per cent before a far hill would follow the hill and lose its
 * own drift.
 */
export const RIDING_SLAB_K = 2 * DIST_UNIT;

/**
 * Whether a pixel's history follows the surface its ray ends at (1) or its cloud's point (0), all distances in kilometres: `re` its
 * ray end now, `point` its new value's reprojection point (the distance the world rule reprojects, the march's y), `slab` the most
 * air in front of the surface that rides with it (`RIDING_SLAB_K`), `farK` the nearer reach less a thousandth (`rd2.w`). 1 where the
 * ray ends at a surface nearer than the reach and its point stands within the slab of that surface: a ray that met no cloud has its
 * point at its own end (the march writes it so; a ray ending on a ship's or a building's inside with the camera in it is one), and
 * the air within the slab before a surface (a body in mist beside the camera) rides with that surface. 0 where
 * cloud stands in front of the surface by more, which keeps its own drift, and wherever the ray ends at the reach (the
 * sky, ground past the reach), where a point at the reach moves by the camera's turn alone and the world rule is that surface's own
 * place. One rule for the card and the tests.
 */
export function followsSurfaceOf<N>(o: JumpOps<N>, re: N, point: N, slab: N, farK: N): N {
  return o.mul(o.gt(slab, o.abs(o.sub(point, re))), o.gt(farK, re));
}

/**
 * The history's place (u, v; rows from the top): where `follows` (`followsSurfaceOf`), the pixel's own place (`stU`, `stV`) less its
 * surface's motion (`mx`, `my`: the scene's motion output, this frame's place in normalised device coordinates less last frame's, y
 * up, `motion.ts`), three's convention, uv less the motion times (0.5, -0.5), as the edge smoothing reads it; else the world rule's
 * place (`worldU`, `worldV`, `historyUvOf`'s). Nought motion, the cockpit's, is the pixel's own place. One rule for the card and the
 * tests.
 */
export function historyPlaceOf<N>(o: JumpOps<N>, follows: N, worldU: N, worldV: N, stU: N, stV: N, mx: N, my: N): [N, N] {
  return [o.pick(follows, worldU, o.sub(stU, o.mul(mx, o.k(0.5)))), o.pick(follows, worldV, o.add(stV, o.mul(my, o.k(0.5))))];
}

/**
 * His part 9: the share of its new ray a pixel marched this frame takes, `s` the wind's share (`windShareOf`): mix(1, `freshWind`, s).
 * One rule for the card and the tests.
 */
export function freshShareOf<N>(o: ShapeOps<N>, s: N, freshWind: N): N {
  return o.mix(o.k(1), freshWind, s);
}

/**
 * That share where the pixel's cloud stands far off, `fresh` the share above, `freshFar` its most there, `d` the new value's
 * reprojection point and `join` `evenReach` times the scale (both kilometres): the lesser of the two from the join on, eased in from
 * half the join, his share nearer. The far steps' fraction moves on each time a pixel is marched (`writeFarPhase`), so the far clouds
 * are right only as a blend of marches, which this keeps. It goes by distance, not by which steps drew the pixel: no far step stands
 * nearer than the join (its in-band length is no more than its distance), so every far step takes it, and so does a cloud past half
 * the join drawn wholly in even steps (a high deck seen from the ground, nearly all of it), whose sample does not move and whose
 * history it only slows. Written as `fresh` less a part of the gap, so where `freshFar` is no less than `fresh` the gap is nought and
 * the share is `fresh` to the bit in any arithmetic (a `mix` of two equal shares is exact only where the card works it as
 * a + (b - a) t). One rule for the card and the tests.
 */
export function farFreshOf<N>(o: ShapeOps<N>, fresh: N, freshFar: N, d: N, join: N): N {
  return o.sub(fresh, o.mul(o.sub(fresh, o.min(fresh, freshFar)), o.smoothstep(o.mul(join, o.k(0.5)), join, d)));
}

/**
 * Whether one of this frame's rays met fog round the camera (1) or not (0): the march hands such a ray's point signed under nought
 * (`historyPointOf`: fog within its near cut, and its end past that cut), its size the point. One rule for the card and the tests.
 */
export function nearFogMarkOf<N>(o: JumpOps<N>, point: N): N {
  return o.gt(o.k(0), point);
}

/**
 * The clouds' rebuild, wave 6: the share of its new value a pixel takes where fog stands round the camera, `w` its share by the rules
 * above (a share, nought to one), `marked` how much of its new value came from rays that met fog within their near cut
 * (`nearFogMarkOf`, taken by the very weights the new value is: 1 where all of it, 0 where none), `least` `nearFogFresh` (`rf.z`): at
 * least `least` times `marked`, so `w` itself (the same number) where no such ray counts. Its history is placed past the near fog,
 * which has no outline to keep, so the fog's own change as the camera moves through it is followed by this share alone. Taken by the
 * new value's weights, not from any of the four rays: across a silhouette the other surface's rays (the sky's in fog beside a
 * dashboard) are weighed out of the new value, and a mark from them leaned the pixel on its own surface's rays, whose fog came and
 * went with the frame's start share while the march's last step was not cut at the surface (now a near surface's own rays are fogged
 * by its own metres on every frame, at any share). One rule for the card and the tests.
 */
export function nearFogShareOf<N>(o: JumpOps<N>, w: N, marked: N, least: N): N {
  return o.max(w, o.mul(least, marked));
}

/**
 * His part 10: how far a pixel not marched this frame leans toward the new value, `turn` the camera's turn's term this frame
 * (`turnTermOf`), `s` the wind's share: clamp(turn + mix(`calm`, `wind`, s), `calm`, `most`).
 */
export function staleShareOf<N>(o: ShapeOps<N>, turn: N, s: N, calm: N, wind: N, most: N): N {
  return o.min(o.max(o.add(turn, o.mix(calm, wind, s)), calm), most);
}

/**
 * His: the wind's share under a pixel, `v` its cloud's drift in metres a second (the trace's drift times the clouds' scale), `full`
 * `windFull`: the root of v over full, held to one (his wind number, which moves his noise 500 s^2 m a second).
 */
export function windShareOf<N>(o: ShapeOps<N>, v: N, full: N): N {
  return o.clamp01(o.pow(o.max(o.div(v, full), o.k(1e-12)), o.k(0.5)));
}

/**
 * His: the camera's turn's term this frame, `theta` the angle between last frame's turn and this one's (radians): `turnShare` times
 * 100 theta held to one (`turnFull` 0.01). Worked on the main thread once a frame.
 */
export function turnTermOf(theta: number): number {
  const T = CLOUD_TUNE;
  const x = theta / (T.turnFull > 1e-6 ? T.turnFull : 1e-6);
  return T.turnShare * (x < 1 ? x : 1);
}

/**
 * His part 13: the interpolating Lagrange cubic's four weights at a fraction `x` between the second and third of the texels at -1, 0,
 * 1 and 2 (his history fetch, sixteen point loads, applied along x and then y). One rule for the card and the tests.
 */
export function lagrangeWeightsWith<N>(o: ShapeOps<N>, x: N): [N, N, N, N] {
  const xm = o.sub(x, o.k(1));
  const xm2 = o.sub(x, o.k(2));
  const xp = o.add(x, o.k(1));
  const w0 = o.mul(o.mul(o.mul(x, xm), xm2), o.k(-1 / 6));
  const w1 = o.mul(o.mul(o.mul(xp, xm), xm2), o.k(0.5));
  const w2 = o.mul(o.mul(o.mul(xp, x), xm2), o.k(-0.5));
  const w3 = o.mul(o.mul(o.mul(xp, x), xm), o.k(1 / 6));
  return [w0, w1, w2, w3];
}

// ---------------------------------------------------------------- the kept numbers the graphs read

/**
 * Every number the resolve and the motion read beside the march's (`CLOUD_U`), each a vector or matrix written in place once a
 * frame, every field begun as a fraction.
 */
export interface CloudReuseUniforms {
  /** (the quarter update on 1, the frame's start offset's share (its place's Bayer value over 16), reset 1, the drift's seconds times the scale). */
  ru: THREE.Vector4;
  /** The quarter target's (width, height), and the frame's place in its four by four (x, y). */
  qs: THREE.Vector4;
  /** (the camera's move since last frame, x, y, z, metres; 0). */
  dc: THREE.Vector4;
  /** (last frame's half-angle tangents x and y, 0, 0). */
  pt: THREE.Vector4;
  /** Last frame's camera turn (its world matrix's upper three rows and columns). */
  prevTurn: THREE.Matrix3;
  /**
   * His (`freshWind`, `staleCalm`, `staleWind`, `staleMost`), (the surface match: `surfaceMatch`, `surfaceMatchM` in kilometres;
   * reactive, depth match), (the turn's term this frame, `windFull`, the clouds' scale, the nearer of `reach` and `stormReach` less a
   * thousandth in kilometres: a ray end at or past it stood at its frame's reach).
   */
  rd0: THREE.Vector4;
  rd1: THREE.Vector4;
  rd2: THREE.Vector4;
  /**
   * (`freshFar`, `evenReach` times the clouds' scale in kilometres, `nearFogFresh`, free): `farFreshOf`'s, the far history's, and
   * `nearFogShareOf`'s least where fog stands round the camera.
   */
  rf: THREE.Vector4;
  /**
   * The picture the composite and the motion read: (its width, its height); and the composite's see-through band (the see-through
   * wave: `seeBand` times the clouds' scale, metres, `prepareReuse`'s; `seeFrontOf`); w free.
   */
  ct: THREE.Vector4;
}

export function newReuseUniforms(): CloudReuseUniforms {
  const v = (): THREE.Vector4 => new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  return { ru: v(), qs: v(), dc: v(), pt: v(), prevTurn: new THREE.Matrix3().set(0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5), rd0: v(), rd1: v(), rd2: v(), rf: v(), ct: v() };
}

/** The session's one set (every chain's pass reads the same objects). */
export const CLOUD_RU: CloudReuseUniforms = newReuseUniforms();

/** The fill-in's dials into their vectors (a frame's, in place), field by field (the turn's term and the scale are the frame's). */
export function writeReuseDials(u: CloudReuseUniforms): void {
  const T = CLOUD_TUNE;
  const a = u.rd0;
  a.x = T.freshWind;
  a.y = T.staleCalm;
  a.z = T.staleWind;
  a.w = T.staleMost;
  const b = u.rd1;
  b.x = T.surfaceMatch;
  b.y = T.surfaceMatchM * DIST_UNIT;
  b.z = T.reactive;
  b.w = T.depthMatch;
  u.rd2.y = T.windFull;
  // The far history's most (its join, `rf.y`, is the frame's: `prepareReuse` writes it with the scale).
  u.rf.x = T.freshFar;
  // The least share of the new value where fog stands round the camera (wave 6).
  u.rf.z = T.nearFogFresh;
  // Where a ray end counts as the frame's reach for the history test (the reach flips between the two as storms come and go; a ray end
  // at either is the sky's).
  u.rd2.w = (T.reach < T.stormReach ? T.reach : T.stormReach) * DIST_UNIT * (1 - 1e-3);
}

/**
 * Pass 3, W2a: the cut's dials as the pass's frame reads them (`GpuCloudPass.prepareReuse`, after the open game's cut in its
 * `temporal.js`: the camera moved more than `cutMove` metres, turned more than `cutTurn` degrees or zoomed by more than
 * `cutZoom` in a frame): the move squared, the turn's cosine, the zoom.
 */
export const CUT_DIALS = new Float64Array(3);

/** The cut's dials last worked into `CUT_DIALS` (NaN before the first: worked at once). */
const CUT_SEEN = new Float64Array([NaN, NaN, NaN]);

/**
 * The cut's dials into `CUT_DIALS`, worked again only when one moved (a cosine a frame is work for nothing), so the frame writes
 * the rule out itself against these kept numbers. (The 24 bytes a frame the wave laid at the rule's door were the flight step's
 * numbers handed across a call: `flightStepKept`.)
 */
export function writeCutDials(): void {
  const T = CLOUD_TUNE;
  const s = CUT_SEEN;
  if (s[0] === T.cutMove && s[1] === T.cutTurn && s[2] === T.cutZoom) return;
  s[0] = T.cutMove;
  s[1] = T.cutTurn;
  s[2] = T.cutZoom;
  CUT_DIALS[0] = T.cutMove * T.cutMove;
  CUT_DIALS[1] = Math.cos(Math.min(T.cutTurn, 180) * (Math.PI / 180));
  CUT_DIALS[2] = T.cutZoom;
}

/**
 * The edge smoothing's motion for this frame where another pass laid its own over the scene's (the clouds), and the frame it is
 * for: the smoothing's pass reads it in its `prepare` (after the clouds' pass has drawn), else the scene's own motion.
 */
export { TAA_MOTION_IN } from '../../core/gpu/taa/taaGraphs.ts';

// ---------------------------------------------------------------- the graphs' shared parts

/** A view ray's way in the world for a place `ndc` on the screen, by the camera turn `turn` (a mat3 node) and tangents `tan`. */
export function rayDirOf(ndc: Any, turn: Any, tan: Any): Any {
  return normalize(turn.mul(vec3(ndc.x.mul(tan.x), ndc.y.mul(tan.y), -1)));
}

/** A texel's place on the screen in normalised device coordinates (x right, y up) from its texture coordinate (rows from the top). */
export function ndcAt(st: Any): Any {
  return vec2(st.x.mul(2).sub(1), float(1).sub(st.y.mul(2)));
}

/**
 * Last frame's screen place (uv, rows from the top) of the cloud along `dir` at `distM` metres drifting at `vel` (m/s, x and z),
 * and its distance from last frame's camera, and whether it stood in front of it: `historyUvInto`'s graph.
 */
export function historyUvOf(dir: Any, distM: Any, vel: Any, R: { ru: Any; dc: Any; pt: Any; prevTurn: Any }): { uv: Any; dist: Any; front: Any } {
  const dt = R.ru.w;
  const p = dir.mul(distM).sub(vec3(vel.x, 0, vel.y).mul(dt)).add(R.dc.xyz).toVar();
  const c = transpose(R.prevTurn).mul(p).toVar();
  const front = c.z.lessThan(-1e-3);
  const iz = float(-1).div(min(c.z, -1e-3));
  const n = vec2(c.x.mul(iz).div(R.pt.x), c.y.mul(iz).div(R.pt.y));
  return { uv: vec2(n.x.mul(0.5).add(0.5), float(0.5).sub(n.y.mul(0.5))), dist: length(p), front };
}

/** The scene's depth at a texel made a view distance, reversed or not (the march's own rule). */
function viewZ(d: Any, near: Any, far: Any, reversed: boolean): Any {
  return reversed ? near.mul(far).div(near.add(d.mul(far.sub(near)))) : near.mul(far).div(far.sub(d.mul(far.sub(near))));
}
function skyDepth(d: Any, reversed: boolean): Any {
  return reversed ? d.lessThanEqual(0) : d.greaterThanEqual(1);
}
function rayLengthOf(z: Any, ndc: Any, p1: Any): Any {
  const vx = ndc.x.mul(p1.x);
  const vy = ndc.y.mul(p1.y);
  return z.mul(sqrt(float(1).add(vx.mul(vx)).add(vy.mul(vy))));
}

/**
 * Where a trace texel's ray ends, metres: the farthest of the four scene pixels round its middle (the sky's, the reach), held to
 * the reach (`t1.y`); the march's own rule, so the composite's depth match is the march's. Handed `farAt` (an ivec2 variable), it
 * also writes there the scene pixel that farthest was taken from (the first of equals), so a read of the scene there (the resolve's
 * read of the scene's motion) is of the surface the ray ends at.
 */
export function traceRayEndOf(depth: Any, st: Any, ndc: Any, p0: Any, p1: Any, t1: Any, reversed: boolean, tag: string, farAt: Any = null): Any {
  const q = floor(st.mul(p1.zw).sub(0.5));
  const far = float(0).toVar(`swgCloud${tag}Far`);
  for (let j = 0; j <= 1; j++) {
    for (let i = 0; i <= 1; i++) {
      const at = ivec2(clamp(q.add(vec2(i, j)), vec2(0), p1.zw.sub(1)));
      const dz = float(depth.load(at).x);
      const d = select(skyDepth(dz, reversed), float(1e9), rayLengthOf(viewZ(dz, p0.x, p0.y, reversed), ndc, p1));
      if (farAt !== null) farAt.assign(select(d.greaterThan(far), at, farAt));
      far.assign(max(far, d));
    }
  }
  return min(far, t1.y);
}

/**
 * The trace under a picture pixel at `st` whose own distance is `distM` (the composite's and the motion's read): the four nearest texels of
 * the trace (`size` its texels) by the bilinear weights times how near each texel's ray end is to the pixel's distance, or where none is
 * near, the nearest in distance whole (an empty ray at the pixel where that one's cloud stands behind it).
 * Answers the cloud's light and what gets through (rgba), its mean distance in metres, and its drift (m/s, x and z).
 */
export function traceTapsOf(tl: Any, td: Any, size: Any, st: Any, distM: Any, match: Any, tag: string): { tr: Any; meanD: Any; vel: Any } {
  const tc = st.mul(size).sub(0.5);
  const q = floor(tc);
  const f = tc.sub(q);
  const acc = vec4(0).toVar(`swgCloud${tag}Acc`);
  const accD = vec3(0).toVar(`swgCloud${tag}AccD`);
  const wsum = float(0).toVar(`swgCloud${tag}W`);
  const best = float(1e30).toVar(`swgCloud${tag}Best`);
  const bestL = vec4(0, 0, 0, 1).toVar(`swgCloud${tag}BL`);
  const bestD = vec3(0).toVar(`swgCloud${tag}BD`);
  const distK = distM.mul(DIST_UNIT);
  const tol = distK.mul(match).add(2 * DIST_UNIT).toVar(`swgCloud${tag}Tol`);
  for (let j = 0; j <= 1; j++) {
    for (let i = 0; i <= 1; i++) {
      const at = ivec2(clamp(q.add(vec2(i, j)), vec2(0), size.sub(1)));
      const a = vec4(tl.load(at)).toVar(`swgCloud${tag}A${i}${j}`);
      const b = vec4(td.load(at)).toVar(`swgCloud${tag}B${i}${j}`);
      const bw = (i === 0 ? float(1).sub(f.x) : f.x).mul(j === 0 ? float(1).sub(f.y) : f.y);
      const gap = abs(b.y.sub(distK));
      const k = gap.div(tol);
      const w = bw.div(float(1).add(k.mul(k).mul(16))).add(1e-6).toVar(`swgCloud${tag}Wt${i}${j}`);
      acc.addAssign(a.mul(w));
      accD.addAssign(vec3(b.x, b.z, b.w).mul(w));
      wsum.addAssign(w);
      If(gap.lessThan(best), () => {
        best.assign(gap);
        bestL.assign(a);
        bestD.assign(vec3(b.x, b.z, b.w));
      });
    }
  }
  const matched = best.lessThan(tol);
  // Where none matched and the nearest texel's cloud stands behind this pixel (its mean distance past the pixel's own by more than the
  // match), none of it is in front: an empty ray ending at the pixel (what the march writes for a ray that met no cloud), so the sky's
  // cloud is not laid whole on a solid's edge the farthest-of-four rule left without a texel of its own depth (a hull's or the
  // character's right and bottom fringe, a part thinner than the trace's pixels). A cloud in front (far ground behind a nearer deck)
  // keeps the nearest whole as before.
  const behind = bestD.x.greaterThan(distK.add(tol));
  const tr = select(matched, acc.div(max(wsum, 1e-6)), select(behind, vec4(0, 0, 0, 1), bestL)).toVar(`swgCloud${tag}Tr`);
  const dd = select(matched, accD.div(max(wsum, 1e-6)), select(behind, vec3(distK, 0, 0), bestD)).toVar(`swgCloud${tag}DD`);
  return { tr, meanD: dd.x.div(DIST_UNIT), vel: dd.yz };
}

// ---------------------------------------------------------------- the resolve

/**
 * What the resolve reads: the march's two pictures this frame (by `{ value }`: the quarter under the fill-in), last frame's history
 * (two, swapped each frame), the scene's depth, and the scene's motion (`motion.ts`), null where the scene carries none (its switch
 * off, or its patch not applied), where every pixel's history keeps the world rule.
 */
export interface ResolveSources {
  quarter: { light: { value: THREE.Texture | null }; dist: { value: THREE.Texture | null } };
  history: { light: { value: THREE.Texture | null }; dist: { value: THREE.Texture | null } };
  depth: THREE.Texture;
  motion: THREE.Texture | null;
  reversed: boolean;
}

/** The march's kept vectors the resolve reads too (`CLOUD_U`'s p0, p1, turn, tr, t1), handed as nodes by the march's maker. */
export interface MarchNodes {
  p0: Any;
  p1: Any;
  turn: Any;
  tr: Any;
  t1: Any;
}

/** The history's two pictures: the cloud's light and what gets through; its mean distance and ray end in kilometres and its drift. */
const RESOLVE_OUT = struct({ light: 'vec4', dist: 'vec4' });

function halfFallback(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  t.needsUpdate = true;
  return t;
}

/** The reuse's vectors as nodes, made once a graph. */
export function reuseNodes(u: CloudReuseUniforms): { ru: Any; qs: Any; dc: Any; pt: Any; prevTurn: Any; rd0: Any; rd1: Any; rd2: Any; rf: Any; ct: Any } {
  const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
  return { ru: g(u.ru), qs: g(u.qs), dc: g(u.dc), pt: g(u.pt), prevTurn: g(u.prevTurn), rd0: g(u.rd0), rd1: g(u.rd1), rd2: g(u.rd2), rf: g(u.rf), ct: g(u.ct) };
}

/**
 * The resolve (his full-resolution pass): the trace-sized history from this frame's quarter and last frame's history (two outputs:
 * the cloud's light and what gets through; its mean distance and ray end in kilometres and its drift).
 * Drawn into the history target not read. `o` is the card's operations (`cloudMarch.ts`' `JUMP_NODE`), which the rules above run on.
 */
export function resolveGraph(m0: MarchNodes, u: CloudReuseUniforms, s: ResolveSources, o: JumpOps<Any>): ChainGraph {
  const R = reuseNodes(u);
  const m = chainMaterial('fx.gpu.clouds.resolve');
  (m as Any).swgRawOut = true;
  const ql = liveTexture(s.quarter.light, halfFallback());
  const qd = liveTexture(s.quarter.dist, halfFallback());
  const hl = liveTexture(s.history.light, halfFallback());
  const hd = liveTexture(s.history.dist, halfFallback());
  const depth = texture(s.depth);
  // The scene's motion, read as the edge smoothing and the clouds' motion read it (a texel load); fixed for the pass's life, as the
  // scene target is.
  const mot = s.motion === null ? null : texture(s.motion);
  const out = Fn(() => {
    const size = m0.tr.xy;
    const p = floor(uv().mul(size)).toVar('swgCloudRP');
    const st = p.add(0.5).div(size).toVar('swgCloudRSt');
    const ndc = ndcAt(st).toVar('swgCloudRNdc');
    const dir = rayDirOf(ndc, m0.turn, m0.p1).toVar('swgCloudRDir');
    // The scene pixel this texel's ray end is taken from (the farthest of its four), where the scene's motion is read below.
    const reAt = mot === null ? null : ivec2(0).toVar('swgCloudRReAt');
    // This texel's own ray end now (kilometres), as the march finds it: the composite's depth match reads it.
    const re = traceRayEndOf(depth, st, ndc, m0.p0, m0.p1, m0.t1, s.reversed, 'R', reAt).mul(DIST_UNIT).toVar('swgCloudRRe');
    // The new value (his part 10, on the rays' own lattice, part 2's fix of his misregistration): this frame's rays read bilinearly
    // where they stood, the quarter's coordinate this pixel's place less the frame's (`qs.zw`) over four. A pixel marched this frame
    // stands on its own texel (the fraction nought), so it reads its own ray exactly (his part 9).
    const c = p.sub(R.qs.zw).mul(0.25).toVar('swgCloudRC');
    const c0 = floor(c).toVar('swgCloudRC0');
    const f = c.sub(c0).toVar('swgCloudRF');
    const fresh = f.x.lessThan(0.125).and(f.y.lessThan(0.125));
    const qMax = R.qs.xy.sub(1);
    // Ours (with this frame's rays, carried with its history test below): each of the four rays weighed by its bilinear weight times
    // how near its own ray end (worked from the scene's depth at the pixel it was marched for, the march's own rule) is to this pixel's,
    // the composite's rule (`traceTapsOf`), and where none is near, the nearest in distance whole. In open sky every ray ends at the
    // reach and this is his bilinear to the bit; at a solid's edge a pixel takes the rays of its own surface, so a pixel whose history
    // is refused on his character does not take the sky's cloud from across the edge.
    const tolN = re.mul(R.rd1.w).add(2 * DIST_UNIT).toVar('swgCloudRTolN');
    const C = vec4(0).toVar('swgCloudRNew');
    const CB = vec4(0).toVar('swgCloudRNewD');
    const ws = float(0).toVar('swgCloudRWs');
    const best = float(1e30).toVar('swgCloudRBest');
    const bestC = vec4(0, 0, 0, 1).toVar('swgCloudRBestC');
    const bestCB = vec4(0).toVar('swgCloudRBestCB');
    // The clouds' rebuild, wave 6: how much of the new value came from rays that met fog round the camera (a ray's point signed under
    // nought, `nearFogMarkOf`), taken by the weights the new value is taken by (below, and the nearest ray's or none where no ray is
    // near), so another surface's rays across a silhouette set no share for this one (`nearFogShareOf`); each ray's point is read at
    // its size.
    const nearFog = float(0).toVar('swgCloudRNearFog');
    const bestFog = float(0).toVar('swgCloudRBestFog');
    for (let j = 0; j <= 1; j++) {
      for (let i = 0; i <= 1; i++) {
        const qn = clamp(c0.add(vec2(i, j)), vec2(0), qMax).toVar(`swgCloudRQ${i}${j}`);
        const at = ivec2(qn);
        const a = vec4(ql.load(at)).toVar(`swgCloudRA${i}${j}`);
        const bq = vec4(qd.load(at)).toVar(`swgCloudRBq${i}${j}`);
        const mk = float(nearFogMarkOf(o, bq.y)).toVar(`swgCloudRMk${i}${j}`);
        const b = vec4(bq.x, abs(bq.y), bq.z, bq.w).toVar(`swgCloudRB${i}${j}`);
        // The trace pixel that ray was marched for (its lattice point times four plus the frame's place) and its ray end there.
        const stQ = qn.mul(4).add(R.qs.zw).add(0.5).div(size).toVar(`swgCloudRSq${i}${j}`);
        const reQ = traceRayEndOf(depth, stQ, ndcAt(stQ), m0.p0, m0.p1, m0.t1, s.reversed, `R${i}${j}`).mul(DIST_UNIT);
        const gap = abs(reQ.sub(re)).toVar(`swgCloudRG${i}${j}`);
        const k = gap.div(tolN);
        const bw = (i === 0 ? float(1).sub(f.x) : f.x).mul(j === 0 ? float(1).sub(f.y) : f.y);
        const w = bw.div(float(1).add(k.mul(k).mul(16))).toVar(`swgCloudRW${i}${j}`);
        C.addAssign(a.mul(w));
        CB.addAssign(b.mul(w));
        nearFog.addAssign(mk.mul(w));
        ws.addAssign(w);
        If(gap.lessThan(best), () => {
          best.assign(gap);
          bestC.assign(a);
          bestCB.assign(b);
          bestFog.assign(mk);
        });
      }
    }
    const near = ws.greaterThan(1e-3);
    // Where none is near (a part of a solid narrower than the rays' four-pixel lattice, a gun barrel, a limb, a wing tip, has no ray
    // of its own surface) and the nearest ray's cloud stands behind this pixel's surface (its mean distance past the pixel's ray end by
    // more than the depth match), none of that cloud is in front of the solid: the pixel takes an empty ray ending at its own surface
    // (what the march writes for a ray that met no cloud), not the sky's cloud whole. A ray whose cloud stands in front keeps the
    // nearest whole as before. (A ray holding cloud both before and behind the surface can have its mean past it and lose its front
    // cloud here; on a part a few pixels wide that is the lesser fault.)
    const behind = bestCB.x.greaterThan(re.add(tolN));
    C.assign(select(near, C.div(max(ws, 1e-9)), select(behind, vec4(0, 0, 0, 1), bestC)));
    CB.assign(select(near, CB.div(max(ws, 1e-9)), select(behind, vec4(re, re, 0, 0), bestCB)));
    nearFog.assign(select(near, nearFog.div(max(ws, 1e-9)), select(behind, float(0), bestFog)));
    // Where its cloud stood last frame (ours, part 12): its point at the new value's distance, moved back by its drift and the
    // camera's move, seen by last frame's camera. The distance is his reprojection point (part 11, the march's y under the fill-in, after
    // the round's check); the haze's own mean (x) is carried through the history for the composite and the motion, as before.
    const world = historyUvOf(dir, CB.y.div(DIST_UNIT), CB.zw, R);
    // Where no cloud stands in front of the surface its ray ends at (`followsSurfaceOf`: that point within `RIDING_SLAB_K` of the
    // surface, nearer than the reach), that surface's own place last frame by the scene's motion (`historyPlaceOf`) in place of a still
    // point's at its distance: the cockpit and the hull ride with the camera, so a still point's place moved them toward the screen's
    // middle and their top edges read a part of a texel of the cloud above, which each frame carried a step further down. A moving
    // thing follows its own motion, a still one the camera's change (the world rule's place at its distance); a pixel with cloud in
    // front, and the sky, keep the cloud's point. Whether the place stood in front of last frame's camera stays the world rule's answer
    // (`world.front`, read below): the motion reads nought where the surface stood behind it, which no place can be had from, and a
    // surface that rides with the camera stood in front of it wherever the still point at its distance did.
    let place = world.uv;
    if (mot !== null) {
      const wuv = vec2(world.uv).toVar('swgCloudRWuv');
      const mv = vec4(mot.load(reAt)).toVar('swgCloudRMv');
      const follows = float(followsSurfaceOf(o, re, CB.y, o.k(RIDING_SLAB_K), R.rd2.w)).toVar('swgCloudRFollows');
      const [hu, hv] = historyPlaceOf(o, follows, wuv.x, wuv.y, st.x, st.y, mv.x, mv.y);
      place = vec2(hu, hv);
    }
    const huv = vec2(place).toVar('swgCloudRHuv');
    // His history fetch (part 13): the Lagrange cubic over the four by four texels round that place, sixteen point loads, never
    // under nought (his only bound).
    const hp = huv.mul(size).sub(0.5);
    const i0 = floor(hp).toVar('swgCloudRI0');
    const fx = hp.sub(i0).toVar('swgCloudRFx');
    const wx = lagrangeWeightsWith(o, fx.x).map((v, k) => float(v).toVar(`swgCloudRLx${k}`));
    const wy = lagrangeWeightsWith(o, fx.y).map((v, k) => float(v).toVar(`swgCloudRLy${k}`));
    const H = vec4(0).toVar('swgCloudRH');
    const hMax = size.sub(1);
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 4; i++) {
        const at = ivec2(clamp(i0.add(vec2(i - 1, j - 1)), vec2(0), hMax));
        H.addAssign(vec4(hl.load(at)).mul(wx[i].mul(wy[j])));
      }
    }
    const HD = vec4(hd.sample(huv).level(0)).toVar('swgCloudRHD');
    const onPic = huv.greaterThanEqual(vec2(0)).all().and(huv.lessThanEqual(vec2(1)).all());
    // Our history test, the one thing his history lacked (method-2016 part 14). The history is used only where its ray ended at the
    // surface this pixel's ray ends at now (the history's y, its own ray end then, against `re`), within `surfaceMatch` of it (rd1.x)
    // plus `surfaceMatchM` (rd1.y) and the camera's move: where his character, a hull or a roof now stands nearer than the ray the
    // history holds went, or the solid its ray stopped at has gone, the pixel takes this frame's rays (the new value above, its own
    // surface's), not the ghost or the hole. Our same-surface rule with it, since without it the test cannot stand at rest: the edge
    // smoothing's sub-pixel jitter moves every silhouette (a roof line, the horizon) by a part of a pixel each frame, so a pixel on it
    // meets the other surface's ray end every other frame and would refuse its history then, a flicker; the nearest of the history
    // texels round its place whose ray ended at this pixel's surface is taken whole instead. Not taken: our clamp to the new rays round
    // it, our cloud-distance box, young mean, held keep and held filter, and Catmull-Rom.
    const endTol = re.mul(R.rd1.x).add(length(R.dc.xyz).mul(DIST_UNIT)).add(R.rd1.y).toVar('swgCloudREt');
    // Two ray ends that each stood at their own frame's reach are the one surface, the sky's (or ground past the reach): the reach
    // itself flips between `reach` and `stormReach` as a storm layer or towers come and go (`writeReachInto`, no reset), and its
    // 50 km against 80 km would refuse the whole sky's history on that frame. `rd2.w` is the nearer of the two reaches less a
    // thousandth, in kilometres (`writeReuseDials`).
    const farK = R.rd2.w;
    const atReach = re.greaterThanEqual(farK);
    const endDev = (hy: Any): Any => select(atReach.and(hy.greaterThanEqual(farK)), float(0), abs(hy.sub(re)));
    const ok = select(endDev(HD.y).lessThan(endTol), float(1), float(0)).toVar('swgCloudROk');
    If(ok.lessThan(0.5).and(onPic).and(world.front), () => {
      // The three by three round the history texel the place stands in (not the bilinear two by two below and right of it: at rest
      // the place sits on a texel's middle, or a cloud's drift from it, so the two by two missed a matching texel above or to the
      // left, and a silhouette's top and left edges refused their history every other frame). Its own texel first, then the four
      // beside it, then the corners, so of equal ones the nearest is taken. Nine loads, only where the history is refused.
      const hb = floor(huv.mul(size)).toVar('swgCloudRSb');
      const bestDev = float(1e30).toVar('swgCloudRSdev');
      const bestQ = vec2(0).toVar('swgCloudRSq');
      for (const [i, j] of SAME_SURFACE_ORDER) {
        const qh = clamp(hb.add(vec2(i, j)), vec2(0), size.sub(1));
        const dq = vec4(hd.load(ivec2(qh))).toVar(`swgCloudRSd${i + 1}${j + 1}`);
        const dev = endDev(dq.y);
        If(dev.lessThan(bestDev), () => {
          bestDev.assign(dev);
          bestQ.assign(qh);
        });
      }
      If(bestDev.lessThan(endTol), () => {
        const at = ivec2(bestQ);
        H.assign(vec4(hl.load(at)));
        HD.assign(vec4(hd.load(at)));
        ok.assign(1);
      });
    });
    // Last frame's light was stored at last frame's pre-exposure: brought to this frame's (the edge smoothing's own way).
    const Hn = vec4(max(H, vec4(0)).rgb.mul(preRatioNode()), max(H.a, 0)).toVar('swgCloudRHn');
    // Off the picture, behind last frame's camera, on another surface or after a reset, the new value stands in for the history (his
    // part 2.2's rule, with the base's test).
    const held = onPic.and(world.front).and(ok.greaterThan(0.5)).and(R.ru.z.lessThan(0.5));
    // His weights (parts 9 and 10): the wind's share by this pixel's own drift (the trace's, cloud space, times the scale: m/s), the
    // turn's term the frame's (`rd2.x`, worked on the main thread).
    const sw = float(windShareOf(o, length(CB.zw).mul(R.rd2.z), R.rd2.y)).toVar('swgCloudRS');
    const wFresh = freshShareOf(o, sw, R.rd0.x);
    // Farther off than the even reach a marched pixel takes at most `freshFar` of its new ray (`rf.x`), by its new value's reprojection
    // point against the even reach in kilometres (`rf.y`): its far steps' fraction moves on each march, so its history is what blends
    // the marches (a far cloud drawn in even steps takes it too, `farFreshOf`).
    const wFar = farFreshOf(o, wFresh, R.rf.x, CB.y, R.rf.y);
    const wStale = staleShareOf(o, R.rd2.x, sw, R.rd0.y, R.rd0.z, R.rd0.w);
    // Where fog stands round the camera, at least `nearFogFresh` (`rf.z`) of the new value, times the share of it its fog's rays gave
    // (wave 6, `nearFogShareOf`).
    const w = float(nearFogShareOf(o, select(held, select(fresh, wFar, wStale), float(1)), nearFog, R.rf.z)).toVar('swgCloudRWn');
    // No clamp and no distance test (his part 14); the surface test is the base's, above.
    const light = max(mix(Hn, C, w), vec4(0));
    const meanK = select(held, mix(HD.x, CB.x, w), CB.x);
    return RESOLVE_OUT(light, vec4(meanK, re, CB.z, CB.w));
  })().toConst();
  m.fragmentNode = outputStruct(out.get('light'), out.get('dist'));
  const pictures = { quarterLight: ql, quarterDist: qd, historyLight: hl, historyDist: hd, depth };
  if (mot === null) return graph(m, 5, { uniforms: { ...R }, textures: pictures });
  return graph(m, 6, { uniforms: { ...R }, textures: { ...pictures, motion: mot } });
}

// ---------------------------------------------------------------- the motion

/** What the motion reads: the scene's own motion buffer and depth, and the trace the composite reads (swapped each frame). */
export interface MotionSources {
  motion: THREE.Texture;
  depth: THREE.Texture;
  light: { value: THREE.Texture | null };
  dist: { value: THREE.Texture | null };
  reversed: boolean;
}

/**
 * The clouds' motion over the scene's (a picture the scene's size): each pixel's cloud point (its mean distance, its drift, the
 * camera's move) seen by last frame's camera gives its own motion, laid over the scene's by what the cloud covers (one less what
 * gets through); the scene's change of distance kept; the reactive mark the larger of the scene's and the cloud's.
 */
export function motionGraph(m0: MarchNodes, u: CloudReuseUniforms, s: MotionSources): ChainGraph {
  const R = reuseNodes(u);
  const m = chainMaterial('fx.gpu.clouds.motion');
  m.blending = THREE.NoBlending;
  m.transparent = false;
  (m as Any).swgRawOut = true;
  const mot = texture(s.motion);
  const depth = texture(s.depth);
  const tl = liveTexture(s.light, halfFallback());
  const td = liveTexture(s.dist, halfFallback());
  m.fragmentNode = Fn(() => {
    const st = uv();
    const px = ivec2(st.mul(m0.p1.zw));
    const mv = vec4(mot.load(px)).toVar('swgCloudMMv');
    const dz = float(depth.load(px).x);
    const ndc = ndcAt(st).toVar('swgCloudMNdc');
    const dist = min(select(skyDepth(dz, s.reversed), m0.t1.y, rayLengthOf(viewZ(dz, m0.p0.x, m0.p0.y, s.reversed), ndc, m0.p1)), m0.t1.y);
    const t = traceTapsOf(tl, td, R.ct.xy, st, dist, R.rd1.w, 'M');
    const dir = rayDirOf(ndc, m0.turn, m0.p1);
    const h = historyUvOf(dir, max(t.meanD, 1), t.vel, R);
    const prevNdc = vec2(h.uv.x.mul(2).sub(1), float(1).sub(h.uv.y.mul(2)));
    const cmv = select(h.front, ndc.sub(prevNdc), mv.xy);
    const cover = clamp(float(1).sub(t.tr.w), 0, 1);
    // The reactive mark only where the trace was marched whole (the fill-in off): there the clouds keep no history of their own and the
    // smoothing's is the only one to smear; under the fill-in their own history has gathered the grain, and a mark there would only
    // stop the smoothing gathering the rest.
    const react = cover.mul(R.rd1.z).mul(float(1).sub(R.ru.x));
    return vec4(mix(mv.xy, cmv, cover), mv.z, max(mv.w, react));
  })();
  return graph(m, 4, { uniforms: { ...R }, textures: { motion: mot, depth, traceLight: tl, traceDist: td } });
}
