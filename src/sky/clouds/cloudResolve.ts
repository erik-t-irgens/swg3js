// The clouds' fill-in over frames and their flight mode on WebGPU (the GPU port's pass 3, wave 2, maker T; the design's 2.2
// "the trace and filling in", "reset by motion", "flying through and above"; the cloud-look plan's rank 3, after Red Dead
// Redemption 2's way, Bauer's SIGGRAPH 2019 talk as report B read it: the method only, no code of anyone's).
//
//   1. **The quarter update.** The march (`cloudMarch.ts`) takes one pixel of each two by two of the trace a frame, into a
//      target a quarter of the trace's size, and says which (`subPixelOf`): in the frame's order (a Bayer order, a checkerboard
//      offset between neighbouring tiles), except where the tile spans a depth edge (a roof against the sky, a tree's crown),
//      where the frames alternate between its near and its far pixels so neither side waits four frames.
//   2. **The resolve** (`resolveGraph`, into the trace-sized history, two taken in turn): a pixel marched this frame takes its
//      new ray; every other one its history, found where its cloud stood last frame (its point at its cloud distance, moved
//      back by its own layer's drift and by the camera's own move, seen by last frame's camera), held to the box of the new rays
//      round it that share its depth (neighbours across a depth edge left out, so a roof's history is not let through by the
//      sky's rays), or, with no history, the new rays round it that share its depth. A marched pixel keeps `history` of its own
//      history, so a jitter that keeps moving everywhere, far clouds included, is averaged away rather than frozen.
//   3. **Resets.** The whole history at a cut (`postfx.reset()`, a resize, the switch on, flight mode left, a layer changed);
//      per pixel, its weight falls as its point moves over a trace pixel a frame, and goes where its cloud distance changed by
//      over a tenth or its ray now ends elsewhere (a roof gone from in front of the sky).
//   4. **Flight mode** (`flightStep`): flying or aboard a ship inside a deck, or within 300 m of one climbing or falling faster
//      than 30 m/s, the whole trace is marched each frame at a smaller size and nothing is reused; pods never enter it.
//   5. **The motion** (`motionGraph`): the clouds' own motion (each pixel's cloud point moved by its drift and the camera)
//      laid over the scene's motion by what the cloud covers, into a target the scene's size the edge smoothing reads in place
//      of the scene's own motion on a frame the clouds drew (`TAA_MOTION_IN`), its reactive mark raised under cloud.
//
// The rules the node tests hold are written here once as numbers (`subPixelOf`, `flightStep`, `historyUvInto`) beside the
// graphs that are their card form. Nothing here is loaded on the WebGL path.

import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { chainMaterial, graph, type ChainGraph } from '../../core/gpu/gpuChain.ts';
import { liveTexture } from '../../core/gpu/gpuGround.ts';
import { preRatioNode } from '../exposure/preExpose.ts';
import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4 } from './cloudLayers.ts';
import { SHAPE_NUM, type ShapeOps } from './cloudShape.ts';
import { CLOUD_TUNE } from './cloudTune.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, abs, clamp, float, floor, ivec2, length, max, min, mix, normalize, outputStruct, select, smoothstep, sqrt, struct, texture, transpose, uniform, uv, vec2, vec3, vec4, renderGroup } = TSL as Any;

/** What the fill-in has done, for `__debug.clouds()` and the tests. */
export const CLOUD_REUSE_STATS = { resolved: 0, resets: 0, flightFrames: 0, fullFrames: 0, motionDrawn: 0, flightEntered: 0, cuts: 0 };

/** The trace's distances are kept in kilometres (a storm's 80 km reach is past a half float's 65,504). */
export const DIST_UNIT = 0.001;

// ---------------------------------------------------------------- the rules as numbers (the node tests' twins of the graphs)

/** The order a two by two tile's pixels are marched in, frame by frame (0 top left, 1 top right, 2 bottom left, 3 bottom right). */
export const TILE_ORDER: readonly number[] = [0, 3, 1, 2];

/**
 * Which pixel of a two by two tile the march takes this frame: `phase` the frame's 0 to 11, (`qx`, `qy`) the tile, `d` the four
 * pixels' scene distances (the sky any number past the reach), `match` the depth match's share. With no depth edge in the tile,
 * the frame's order (`TILE_ORDER`) offset by two on every other tile (a checkerboard); across an edge, even frames take the
 * far side and odd the near (a tile's checkerboard turning which), each side's pixels in turn. The march's graph is this rule.
 */
export function subPixelOf(phase: number, qx: number, qy: number, d: ArrayLike<number>, match: number): number {
  const checker = (qx + qy) & 1;
  let lo = d[0];
  let hi = d[0];
  for (let i = 1; i < 4; i++) {
    if (d[i] < lo) lo = d[i];
    if (d[i] > hi) hi = d[i];
  }
  const edge = hi - lo > lo * match + 2;
  if (!edge) return TILE_ORDER[(phase + 2 * checker) & 3];
  const mid = (lo + hi) * 0.5;
  const wantFar = ((phase + checker) & 1) === 0 ? 1 : 0;
  let n = 0;
  for (let i = 0; i < 4; i++) if ((d[i] > mid ? 1 : 0) === wantFar) n++;
  const k = (phase >> 1) + checker;
  const m = k - n * Math.floor(k / n);
  let seen = 0;
  let pick = 0;
  for (let i = 0; i < 4; i++) {
    const c = (d[i] > mid ? 1 : 0) === wantFar ? 1 : 0;
    if (c === 1 && seen === m) pick = i;
    seen += c;
  }
  return pick;
}

/** What flight mode keeps between frames (made once by the pass; `flightStep` writes it in place). */
export interface FlightState {
  on: boolean;
  /** Seconds its reason has been gone while still on. */
  gone: number;
  /** The camera's height last frame, metres, and whether there was one. */
  lastY: number;
  has: boolean;
  /** Metres a second up (+) or down, last worked. */
  vy: number;
  /** This frame's camera height, metres, and its seconds, as `flightStepKept` reads them (the caller's, written in place). */
  inY: number;
  inDt: number;
}

export function newFlightState(): FlightState {
  return { on: false, gone: 0.5, lastY: 0.5, has: false, vy: 0.5, inY: 0.5, inDt: 0.5 };
}

/**
 * Flight mode this frame (the design's 2.2): a ship flown or boarded (`ship`; a pod or a speeder never) whose camera stands inside
 * a drawn layer's band, or within `flightNear` of one while climbing or falling faster than `flightClimb`; held `flightHold`
 * seconds after its reason has gone. `stack` the packed stack (`count` slots). Writes `s` in place; answers whether it is on.
 */
export function flightStep(s: FlightState, ship: boolean, camY: number, dt: number, stack: Float32Array | null, count: number): boolean {
  s.inY = camY;
  s.inDt = dt;
  return flightStepKept(s, ship, stack, count);
}

/**
 * `flightStep` with this frame's camera height and seconds read from the record (`s.inY`, `s.inDt`, the caller's), so the pass's
 * frame hands the call no number. Pass 3, W2a's fixer: a number handed to a call the compiler does not build in is a number
 * made, and whether this call was built into the pass's frame changed from process to process with the frame's size (the
 * march's allocation suite's 24 bytes a frame, in about one process in thirty, so half the suite's runs failed; the cut's rule
 * the wave first blamed was innocent: without it the suite failed as often).
 */
export function flightStepKept(s: FlightState, ship: boolean, stack: Float32Array | null, count: number): boolean {
  const T = CLOUD_TUNE;
  const camY = s.inY;
  const dt = s.inDt;
  if (s.has && dt > 1e-4) s.vy = (camY - s.lastY) / dt;
  else s.vy = 0;
  s.lastY = camY;
  s.has = true;
  let reason = false;
  if (ship && stack) {
    const V = CLOUD_LAYER_VEC4 * 4;
    const fast = s.vy > T.flightClimb || s.vy < -T.flightClimb;
    for (let i = 0; i < count && i < CLOUD_LAYER_MAX; i++) {
      const o = i * V;
      // A drawn layer: on with a type and a density, laying cloud somewhere (the contract's s1.w and s0.z). Pass 3, W2b part D
      // (part B's checker, item 7): the count, not the cover now, since the weather field lays a layer clear now elsewhere.
      if (!(stack[o + 7] > 0) || !(stack[o + 2] > 0)) continue;
      const lo = stack[o];
      const hi = stack[o + 1];
      if (camY >= lo && camY <= hi) reason = true;
      else if (fast && camY >= lo - T.flightNear && camY <= hi + T.flightNear) reason = true;
    }
  }
  if (!ship) {
    s.on = false;
    s.gone = 0;
  } else if (reason) {
    s.on = true;
    s.gone = 0;
  } else if (s.on) {
    s.gone += dt > 0 ? dt : 0;
    if (s.gone > T.flightHold) s.on = false;
  }
  return s.on;
}

/** Forget the last height (a cut, a travel): the next frame's climb is not worked across it. */
export function flightForget(s: FlightState): void {
  s.has = false;
  s.vy = 0;
}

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
  const nx = cx * iz / prevTan[0];
  const ny = cy * iz / prevTan[1];
  out[0] = nx * 0.5 + 0.5;
  out[1] = 0.5 - ny * 0.5;
  return front;
}

/** The history's weight left for a point moving `px` trace pixels a frame (the design's "falls as its point moves over a trace pixel"). */
export function motionShareOf(px: number): number {
  const T = CLOUD_TUNE;
  const a = T.motionFrom;
  const b = T.motionTo > a + 1e-3 ? T.motionTo : a + 1e-3;
  const x = px <= a ? 0 : px >= b ? 1 : (px - a) / (b - a);
  const s = x * x * (3 - 2 * x);
  return 1 + (T.motionKeep - 1) * s;
}

// ---------------------------------------------------------------- the kept numbers the graphs read

/**
 * Every number the resolve and the motion read beside the march's (`CLOUD_U`), each a vector or matrix written in place once a
 * frame, every field begun as a fraction.
 */
export interface CloudReuseUniforms {
  /** (the quarter update on 1, the frame's phase 0 to 11, reset 1, the frame's seconds). */
  ru: THREE.Vector4;
  /** The quarter target's (width, height), the trace's (width, height). */
  qs: THREE.Vector4;
  /** (the camera's move since last frame, x, y, z, metres; 0). */
  dc: THREE.Vector4;
  /** (last frame's half-angle tangents x and y, 0, 0). */
  pt: THREE.Vector4;
  /** Last frame's camera turn (its world matrix's upper three rows and columns). */
  prevTurn: THREE.Matrix3;
  /**
   * (history, clamp widen, motion from, motion to), (motion keep, distance change, reactive, depth match), (flight's history, the
   * Catmull-Rom share, the same-surface rule on, the young history's most), and pass 3 W2a's (the near history, its reach and the
   * far one's in kilometres, the stale history).
   */
  rd0: THREE.Vector4;
  rd1: THREE.Vector4;
  rd2: THREE.Vector4;
  rd3: THREE.Vector4;
  /**
   * Pass 3, W2a: (the same surface's share of the ray's end, its metres in kilometres; the static wave's: the distance past which
   * the jitter holds, in kilometres, and how wholly a held pixel not marched keeps its history).
   */
  rd4: THREE.Vector4;
  /** Pass 3, W2a's fixer: (the sharp fetch held to its texels on 1, the motion it fades out by, the clamp's widening in motion, 0). */
  rd5: THREE.Vector4;
  /** The picture the composite and the motion read: (its width, its height, 0, 0). */
  ct: THREE.Vector4;
  /**
   * The static wave, part 4: the far fill-in (the distance past which a cloud is far, kilometres, nought off; the frame's place
   * in its sixteen, 0 to 15; 0, 0).
   */
  ff: THREE.Vector4;
}

export function newReuseUniforms(): CloudReuseUniforms {
  const v = (): THREE.Vector4 => new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  return { ru: v(), qs: v(), dc: v(), pt: v(), prevTurn: new THREE.Matrix3().set(0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5), rd0: v(), rd1: v(), rd2: v(), rd3: v(), rd4: v(), rd5: v(), ct: v(), ff: v() };
}

/**
 * The static wave, part 4: the far fill-in's rule, in numbers (the march's graph is its card form). A tile (a two by two of the
 * trace, `qx`, `qy`) whose cloud was far last frame is marched on one frame in four (its place in its own two by two of tiles,
 * `FAR_RANK`), and on those frames its pixels in the tile's order a quarter as fast, so each of its trace pixels is marched once
 * in sixteen frames: answers the pixel of the tile it marches this frame (`frame16` 0 to 15), or -1 for none.
 */
export const FAR_RANK: readonly number[] = [0, 2, 3, 1];
export function farPixelOf(frame16: number, qx: number, qy: number): number {
  const rank = FAR_RANK[(qx & 1) + 2 * (qy & 1)];
  if ((frame16 & 3) !== rank) return -1;
  const checker = (qx + qy) & 1;
  return TILE_ORDER[((frame16 >> 2) + 2 * checker) & 3];
}

/** The session's one set (every chain's pass reads the same objects). */
export const CLOUD_RU: CloudReuseUniforms = newReuseUniforms();

/** The fill-in's dials into their vectors (a frame's, in place), field by field. */
export function writeReuseDials(u: CloudReuseUniforms): void {
  const T = CLOUD_TUNE;
  const a = u.rd0;
  a.x = T.history;
  a.y = T.clampWiden;
  a.z = T.motionFrom;
  a.w = T.motionTo > T.motionFrom + 1e-3 ? T.motionTo : T.motionFrom + 1e-3;
  const b = u.rd1;
  b.x = T.motionKeep;
  b.y = T.distChange;
  b.z = T.reactive;
  b.w = T.depthMatch;
  const c = u.rd2;
  c.x = T.flightHistory;
  // Pass 3, W2a: the history's fetch, the same-surface rule, the young history, the near and stale keeps.
  c.y = T.historySharp;
  c.z = T.sameSurface;
  // (Math.max and Math.floor written straight into the fields: a dial's number written conditionally into a local boxed it
  // on every call, the eye's lesson.)
  c.w = Math.floor(Math.max(T.youngMost, 0));
  const d = u.rd3;
  d.x = T.historyNear;
  d.y = T.historyNearTo * DIST_UNIT;
  d.z = Math.max(T.historyFar, T.historyNearTo + 1) * DIST_UNIT;
  d.w = T.historyStale;
  const e = u.rd4;
  e.x = T.surfaceMatch;
  e.y = T.surfaceMatchM * DIST_UNIT;
  // The static wave: where the jitter holds (kilometres) and how wholly a held pixel not marched keeps its history.
  e.z = T.jitterHoldFrom * DIST_UNIT;
  e.w = T.heldStale;
  // Pass 3, W2a's fixer: the sharp fetch's ring and its fade in motion, and the clamp in motion.
  const g = u.rd5;
  g.x = T.sharpRing;
  g.y = T.sharpMove;
  g.z = T.clampMove;
  // The static wave's fixer: the motion, trace pixels a frame, past which a held pixel's history is no longer kept whole.
  g.w = T.heldStill;
  // The static wave, part 4: the far fill-in's distance (nought off), kilometres; its frame is the pass's.
  u.ff.x = T.farFill > 0 ? T.farFill * DIST_UNIT : 0;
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
 * the reach (`t1.y`); the march's own rule, so the resolve's depth match is the march's.
 */
export function traceRayEndOf(depth: Any, st: Any, ndc: Any, p0: Any, p1: Any, t1: Any, reversed: boolean, tag: string): Any {
  const q = floor(st.mul(p1.zw).sub(0.5));
  const far = float(0).toVar(`swgCloud${tag}Far`);
  for (let j = 0; j <= 1; j++) {
    for (let i = 0; i <= 1; i++) {
      const at = ivec2(clamp(q.add(vec2(i, j)), vec2(0), p1.zw.sub(1)));
      const dz = float(depth.load(at).x);
      far.assign(max(far, select(skyDepth(dz, reversed), float(1e9), rayLengthOf(viewZ(dz, p0.x, p0.y, reversed), ndc, p1))));
    }
  }
  return min(far, t1.y);
}

/**
 * The trace under a picture pixel at `st` whose own distance is `distM` (the composite's and the motion's read): the four nearest
 * texels of the trace (`size` its texels) by the bilinear weights times how near each texel's ray end is to the pixel's distance,
 * or where none is near, the nearest in distance whole. Answers the cloud's light and what gets through (rgba), its mean distance
 * in metres, and its drift (m/s, x and z).
 */
export function traceTapsOf(tl: Any, td: Any, size: Any, st: Any, distM: Any, match: Any, tag: string): { tr: Any; meanD: Any; vel: Any; all: Any } {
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
  // The static wave: whether all four texels' rays ended at this pixel's surface (the composite's smoothing of held cloud reads
  // a wider footprint only there).
  const all = float(1).toVar(`swgCloud${tag}All`);
  for (let j = 0; j <= 1; j++) {
    for (let i = 0; i <= 1; i++) {
      const at = ivec2(clamp(q.add(vec2(i, j)), vec2(0), size.sub(1)));
      const a = vec4(tl.load(at)).toVar(`swgCloud${tag}A${i}${j}`);
      const b = vec4(td.load(at)).toVar(`swgCloud${tag}B${i}${j}`);
      const bw = (i === 0 ? float(1).sub(f.x) : f.x).mul(j === 0 ? float(1).sub(f.y) : f.y);
      const gap = abs(b.y.sub(distK));
      all.assign(select(gap.lessThan(tol), all, float(0)));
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
  const tr = select(matched, acc.div(max(wsum, 1e-6)), bestL).toVar(`swgCloud${tag}Tr`);
  const dd = select(matched, accD.div(max(wsum, 1e-6)), bestD).toVar(`swgCloud${tag}DD`);
  return { tr, meanD: dd.x.div(DIST_UNIT), vel: dd.yz, all };
}

/**
 * The static wave: the cubic B-spline over the 4 by 4 cells round a point `st` of a filtered picture (`size` its texels), each
 * cell `cell` texels a side (1 to 2) and read as one filtered tap at its middle: at 2 that middle is the corner its four texels
 * share, so the tap is their mean exactly; at 1 it is the texel itself. Sixteen taps, a smooth low-pass about a cell wide, never
 * an overshoot (every weight is positive). The composite reads held cloud through it, so the held jitter's fixed blue-noise
 * dither (hit or miss, one sample a step) is read as the gradient it stands for, as blue noise is made to be. `o` is the
 * card's operations (`SHAPE_NODE`); `bsplineWeightsWith` and `cellTapAt` are its rules, which the node tests run over numbers.
 * (The checker's lattice, 1 December: the wave's first form folded the spline into four taps placed on the cell grid but read
 * each with the hardware's filter between texels, not cells, so each tap took two texels of a cell's four and the kernel had
 * gaps between its pieces: a held dither read through it came out as a regular lattice on V8's heaps.)
 */
export function bsplineCellsOf(o: ShapeOps<Any>, tex: Any, dist: Any, size: Any, cell: Any, st: Any, distM: Any, match: Any): Any {
  const tc = st.mul(size).div(cell).sub(0.5).toVar();
  const i0 = floor(tc).toVar();
  const wx = bsplineWeightsWith(o, tc.x.sub(i0.x)).map((v) => float(v).toVar());
  const wy = bsplineWeightsWith(o, tc.y.sub(i0.y)).map((v) => float(v).toVar());
  const ux = [0, 1, 2, 3].map((k) => float(cellTapAt(o, i0.x, k, cell, size.x)).toVar());
  const uy = [0, 1, 2, 3].map((k) => float(cellTapAt(o, i0.y, k, cell, size.y)).toVar());
  // Each tap weighed as `traceTapsOf` weighs a texel, by how near its rays' end is to this pixel's distance: the spline reaches
  // four cells either way, and across a ridge or a roof the cells on the other surface carry another ray's cloud (the fixer's
  // first run drew the sky's deck as a grey band inside V3's ridges).
  const distK = distM.mul(DIST_UNIT);
  const tol = distK.mul(match).add(2 * DIST_UNIT);
  let acc: Any = vec4(0);
  let wsum: Any = float(0);
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 4; i++) {
      const at = vec2(ux[i], uy[j]);
      const k = abs(vec4(dist.sample(at).level(0)).y.sub(distK)).div(tol);
      const w = wx[i].mul(wy[j]).div(float(1).add(k.mul(k).mul(16))).toVar();
      acc = acc.add(vec4(tex.sample(at).level(0)).mul(w));
      wsum = wsum.add(w);
    }
  }
  return acc.div(max(wsum, 1e-6));
}

/** The cubic B-spline's four weights at a fraction `f` of a cell (cells -1, 0, 1, 2 from the one under it): one rule for the card and the tests. */
export function bsplineWeightsWith<N>(o: ShapeOps<N>, f: N): [N, N, N, N] {
  const m = o.sub(o.k(1), f);
  const f2 = o.mul(f, f);
  const f3 = o.mul(f2, f);
  const w0 = o.mul(o.mul(o.mul(m, m), m), o.k(1 / 6));
  const w1 = o.add(o.sub(o.mul(f3, o.k(0.5)), f2), o.k(2 / 3));
  const w3 = o.mul(f3, o.k(1 / 6));
  return [w0, w1, o.sub(o.sub(o.sub(o.k(1), w0), w1), w3), w3];
}

/**
 * Where the filter's `k`th tap (0 to 3: cells -1 to 2 from `i0`, the cell under the point) reads along one axis of a picture
 * `size` texels long, as a share of it: that cell's middle, `cell` texels a cell. One rule for the card and the tests.
 */
export function cellTapAt<N>(o: ShapeOps<N>, i0: N, k: number, cell: N, size: N): N {
  return o.div(o.mul(o.add(i0, o.k(k - 0.5)), cell), size);
}

/** The cubic B-spline's four weights at a fraction `f` over numbers, into `out`. */
export function bsplineWeightsOf(f: number, out: Float64Array | number[]): void {
  const w = bsplineWeightsWith(SHAPE_NUM, f);
  out[0] = w[0];
  out[1] = w[1];
  out[2] = w[2];
  out[3] = w[3];
}

// ---------------------------------------------------------------- the resolve

/**
 * What the resolve reads: the march's three pictures this frame (by `{ value }`: the quarter under the fill-in, the whole trace
 * at its smaller size in flight mode), last frame's history (two, swapped each frame), the scene's depth.
 */
export interface ResolveSources {
  quarter: { light: { value: THREE.Texture | null }; dist: { value: THREE.Texture | null }; pick: { value: THREE.Texture | null } };
  history: { light: { value: THREE.Texture | null }; dist: { value: THREE.Texture | null }; aux: { value: THREE.Texture | null } };
  depth: THREE.Texture;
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

/**
 * Pass 3, W2a: the history's third picture (x: the samples it stands for over `HISTORY_UNIT`, the young history's count). The
 * wave's history (the young mean, the cuts, the Catmull-Rom fetch, the same-surface rule, the keeps) is adapted from the
 * open-source browser flight game the voxel study read (its src/world/clouds/temporal.js and Clouds.js's resolve), MIT licensed:
 * "Copyright (c) 2026 Pranshul Chandhok".
 */
const RESOLVE_OUT = struct({ light: 'vec4', dist: 'vec4', aux: 'vec4' });

/** The young history's count is stored over this (a half float holds 64 well). Not a look: the store's scale. */
export const HISTORY_UNIT = 64;

/** What one frame's guess from the neighbours' new rays counts for beside a ray marched at the pixel (the open game's 0.25). Not a look: the young mean's rule. */
export const STALE_GAIN = 0.25;

/**
 * Pass 3, W2a: the share of the new value a history texel takes (the young history's mean, after the open game's
 * `temporal.js`): `max(floor, gain / (n + gain))` while it holds `n` samples, a new ray's gain one and a guess's `STALE_GAIN`,
 * so a young pixel averages its few frames evenly until the keep's floor takes over; `most` 0 is the floor alone. The graph's
 * rule in numbers, for the tests.
 */
export function historyBlendOf(n: number, fresh: boolean, floor: number, most: number): number {
  if (!(most >= 1)) return floor;
  const gain = fresh ? 1 : STALE_GAIN;
  const a = gain / (n + gain);
  return a > floor ? a : floor;
}

function halfFallback(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  t.needsUpdate = true;
  return t;
}

/** The reuse's vectors as nodes, made once a graph. */
export function reuseNodes(u: CloudReuseUniforms): { ru: Any; qs: Any; dc: Any; pt: Any; prevTurn: Any; rd0: Any; rd1: Any; rd2: Any; rd3: Any; rd4: Any; rd5: Any; ct: Any; ff: Any } {
  const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
  return { ru: g(u.ru), qs: g(u.qs), dc: g(u.dc), pt: g(u.pt), prevTurn: g(u.prevTurn), rd0: g(u.rd0), rd1: g(u.rd1), rd2: g(u.rd2), rd3: g(u.rd3), rd4: g(u.rd4), rd5: g(u.rd5), ct: g(u.ct), ff: g(u.ff) };
}

/**
 * The resolve: the trace-sized history from this frame's quarter and last frame's history (two outputs: the cloud's light and
 * what gets through; its mean distance and ray end in kilometres and its drift). Drawn into the history target not read.
 */
export function resolveGraph(m0: MarchNodes, u: CloudReuseUniforms, s: ResolveSources): ChainGraph {
  const R = reuseNodes(u);
  const m = chainMaterial('fx.gpu.clouds.resolve');
  (m as Any).swgRawOut = true;
  const ql = liveTexture(s.quarter.light, halfFallback());
  const qd = liveTexture(s.quarter.dist, halfFallback());
  const qi = liveTexture(s.quarter.pick, halfFallback());
  const hl = liveTexture(s.history.light, halfFallback());
  const hd = liveTexture(s.history.dist, halfFallback());
  // Pass 3, W2a: the history's count of samples (the young history's mean).
  const ha = liveTexture(s.history.aux, halfFallback());
  const depth = texture(s.depth);
  const out = Fn(() => {
    const size = m0.tr.xy;
    const p = floor(uv().mul(size)).toVar('swgCloudRP');
    const st = p.add(0.5).div(size).toVar('swgCloudRSt');
    const ndc = ndcAt(st).toVar('swgCloudRNdc');
    const dir = rayDirOf(ndc, m0.turn, m0.p1).toVar('swgCloudRDir');
    // This texel's own ray end now (kilometres), as the march finds it.
    const re = traceRayEndOf(depth, st, ndc, m0.p0, m0.p1, m0.t1, s.reversed, 'R').mul(DIST_UNIT).toVar('swgCloudRRe');
    // Under the fill-in (`ru.x` 1) the march's texel under this one is its two by two's; in flight mode (0) the whole trace at
    // its smaller size (`qs.xy`), whose texel under this one's middle every texel takes, none of them its own.
    const quarter = R.ru.x.greaterThan(0.5);
    const q = select(quarter, floor(p.mul(0.5)), floor(st.mul(R.qs.xy))).toVar('swgCloudRQ');
    const own = p.x.sub(floor(p.x.mul(0.5)).mul(2)).add(p.y.sub(floor(p.y.mul(0.5)).mul(2)).mul(2)).toVar('swgCloudROwn');
    const scale = size.div(R.qs.xy).toVar('swgCloudRScale');
    const tol = re.mul(R.rd1.w).add(2 * DIST_UNIT).toVar('swgCloudRTol');
    const lo = vec4(1e30).toVar('swgCloudRLo');
    const hi = vec4(-1e30).toVar('swgCloudRHi');
    // The new rays' cloud distances round it (kilometres), the box a history's own distance must lie in.
    const dLo = float(1e30).toVar('swgCloudRDLo');
    const dHi = float(-1e30).toVar('swgCloudRDHi');
    const acc = vec4(0).toVar('swgCloudRAcc');
    const accD = vec4(0).toVar('swgCloudRAccD');
    const ws = float(0).toVar('swgCloudRWs');
    const best = float(1e30).toVar('swgCloudRBest');
    const bestA = vec4(0, 0, 0, 1).toVar('swgCloudRBA');
    const bestB = vec4(0).toVar('swgCloudRBB');
    const selfA = vec4(0, 0, 0, 1).toVar('swgCloudRSA');
    const selfB = vec4(0).toVar('swgCloudRSB');
    const isNew = float(0).toVar('swgCloudRNew');
    // The static wave, part 4: the quarter's texels round it that hold a new ray this frame, and whether its own tile is a far one.
    const nLive = float(0).toVar('swgCloudRNLive');
    const farOwn = float(0).toVar('swgCloudRFarOwn');
    const qMax = R.qs.xy.sub(1);
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const qn = clamp(q.add(vec2(i, j)), vec2(0), qMax);
        const at = ivec2(qn);
        const a = vec4(ql.load(at)).toVar(`swgCloudRA${i + 1}${j + 1}`);
        const b = vec4(qd.load(at)).toVar(`swgCloudRB${i + 1}${j + 1}`);
        // (The static wave, part 4: a far tile's pick is its pixel plus four, an unmarched far tile's minus one.)
        const kRaw = float(qi.load(at).x).toVar(`swgCloudRKr${i + 1}${j + 1}`);
        const k = select(kRaw.greaterThan(3.5), kRaw.sub(4), kRaw).toVar(`swgCloudRK${i + 1}${j + 1}`);
        const ky = floor(k.mul(0.5).add(0.25));
        // Where its ray stood, in this texel's own units: its two by two's marched pixel, or the whole trace texel's middle.
        const pn = select(quarter, qn.mul(2).add(vec2(k.sub(ky.mul(2)), ky)), qn.add(0.5).mul(scale).sub(0.5));
        const gap = abs(b.y.sub(re));
        const dd = pn.sub(p);
        const wd = float(1).div(float(1).add(dd.dot(dd)));
        // The static wave, part 4: a tile the far fill-in left unmarched this frame says so (its pick under nought) and holds no
        // new ray: it counts for nothing here.
        const live = k.greaterThan(-0.5).toVar(`swgCloudRL${i + 1}${j + 1}`);
        nLive.addAssign(select(live, float(1), float(0)));
        If(gap.lessThan(tol).and(live), () => {
          lo.assign(min(lo, a));
          hi.assign(max(hi, a));
          dLo.assign(min(dLo, b.x));
          dHi.assign(max(dHi, b.x));
          acc.addAssign(a.mul(wd));
          accD.addAssign(b.mul(wd));
          ws.addAssign(wd);
        });
        If(gap.lessThan(best).and(live), () => {
          best.assign(gap);
          bestA.assign(a);
          bestB.assign(b);
        });
        if (i === 0 && j === 0) {
          selfA.assign(a);
          selfB.assign(b);
          isNew.assign(select(quarter.and(abs(k.sub(own)).lessThan(0.5)), float(1), float(0)));
          farOwn.assign(select(quarter.and(kRaw.greaterThan(3.5).or(kRaw.lessThan(-0.5))), float(1), float(0)));
        }
      }
    }
    const any = ws.greaterThan(0);
    const fresh = isNew.greaterThan(0.5);
    const C = select(fresh, selfA, select(any, acc.div(max(ws, 1e-9)), bestA)).toVar('swgCloudRC');
    const CB = select(fresh, selfB, select(any, accD.div(max(ws, 1e-9)), bestB)).toVar('swgCloudRCB');
    // Where its cloud stood last frame: its point at its mean distance, moved back by its drift and the camera's move.
    const h = historyUvOf(dir, CB.x.div(DIST_UNIT), CB.zw, R);
    const huv = vec2(h.uv).toVar('swgCloudRHuv');
    const H = vec4(hl.sample(huv).level(0)).toVar('swgCloudRH');
    // The history's move under this texel, trace pixels a frame (the keep's falloff, and pass 3 W2a's fixer: the sharp fetch's
    // and the clamp's in motion).
    const motionPx = length(huv.sub(st).mul(size)).toVar('swgCloudRMpx');
    // Pass 3, W2a: the light fetched by Catmull-Rom in five bilinear taps (the cubic's two middle weights folded into one tap a
    // side), blended over the bilinear by `historySharp` (rd2.y); the distances and the count stay bilinear. A bilinear fetch
    // blurs the reprojected history a little more each frame (the open game's post-mortem of its close clouds' focus). Its
    // fixer: faded back to the bilinear as the history moves (`sharpMove`, rd5.y, trace pixels a frame by which it is gone; 0
    // never), since a cubic resampled again every frame in motion sharpens the jitter's grain back up (the gap pass at 250 m/s:
    // 0.36 to 0.49 against 0.23 still), and its taps skipped where it is gone.
    const sharp = R.rd2.y.mul(select(R.rd5.y.greaterThan(0), float(1).sub(smoothstep(0, max(R.rd5.y, 1e-3), motionPx)), float(1))).toVar('swgCloudRSh');
    If(sharp.greaterThan(0), () => {
      const hp = huv.mul(size);
      const hc = floor(hp.sub(0.5)).add(0.5);
      const f = hp.sub(hc).toVar('swgCloudRCf');
      const f2 = f.mul(f);
      const f3 = f2.mul(f);
      // Catmull-Rom's weights over the texels at -1, 0, 1 and 2 from `hc`.
      const w0 = f2.sub(f3.add(f).mul(0.5));
      const w1 = f3.mul(1.5).sub(f2.mul(2.5)).add(1);
      const w3 = f3.sub(f2).mul(0.5);
      const w2 = vec2(1).sub(w0).sub(w1).sub(w3);
      const w12 = w1.add(w2).toVar('swgCloudRCw');
      const inv = vec2(1).div(size);
      const tA = hc.sub(1).mul(inv);
      const tB = hc.add(w2.div(max(w12, vec2(1e-6)))).mul(inv);
      const tC = hc.add(2).mul(inv);
      const wm = w12.x.mul(w12.y);
      const wl = w0.x.mul(w12.y);
      const wr = w3.x.mul(w12.y);
      const wu = w12.x.mul(w0.y);
      const wdn = w12.x.mul(w3.y);
      const cr = vec4(hl.sample(tB).level(0)).mul(wm)
        .add(vec4(hl.sample(vec2(tA.x, tB.y)).level(0)).mul(wl))
        .add(vec4(hl.sample(vec2(tC.x, tB.y)).level(0)).mul(wr))
        .add(vec4(hl.sample(vec2(tB.x, tA.y)).level(0)).mul(wu))
        .add(vec4(hl.sample(vec2(tB.x, tC.y)).level(0)).mul(wdn))
        .div(max(wm.add(wl).add(wr).add(wu).add(wdn), 1e-6)).toVar('swgCloudRCr');
      // Pass 3, W2a's fixer: held to the range of the four texels the bilinear reads (`sharpRing`, rd5.x), so the cubic's
      // lobes never overshoot them: no ringing for the next frame to sharpen again.
      If(R.rd5.x.greaterThan(0), () => {
        const i0 = hc.sub(0.5);
        const k00 = vec4(hl.load(ivec2(clamp(i0, vec2(0), size.sub(1)))));
        const k10 = vec4(hl.load(ivec2(clamp(i0.add(vec2(1, 0)), vec2(0), size.sub(1)))));
        const k01 = vec4(hl.load(ivec2(clamp(i0.add(vec2(0, 1)), vec2(0), size.sub(1)))));
        const k11 = vec4(hl.load(ivec2(clamp(i0.add(vec2(1, 1)), vec2(0), size.sub(1)))));
        const kLo = min(min(k00, k10), min(k01, k11));
        const kHi = max(max(k00, k10), max(k01, k11));
        cr.assign(mix(cr, clamp(cr, kLo, kHi), R.rd5.x));
      });
      H.assign(mix(H, max(cr, vec4(0)), sharp));
    });
    const HD = vec4(hd.sample(huv).level(0)).toVar('swgCloudRHD');
    const HA = vec4(ha.sample(huv).level(0)).toVar('swgCloudRHA');
    const onPic = huv.greaterThanEqual(vec2(0)).all().and(huv.lessThanEqual(vec2(1)).all());
    const dm = h.dist.toVar('swgCloudRDm');
    // The history's cloud distance held to the new rays' round it, widened by the share (the design's tenth): one ray's own
    // distance is no measure, since in a sky of several layers one ray through a gap ends tens of kilometres past its
    // neighbour's, and a test against it alone threw the history away on noise and wrote the outlier whole. With no new ray of
    // its depth round it, its own reprojected distance (`dm`) is the measure.
    const distOkOf = (hk: Any): Any => {
      const boxOk = hk.greaterThanEqual(dLo.mul(float(1).sub(R.rd1.y)).sub(DIST_UNIT)).and(hk.lessThanEqual(dHi.mul(float(1).add(R.rd1.y)).add(DIST_UNIT)));
      return select(ws.greaterThan(0), boxOk, abs(hk.div(DIST_UNIT).sub(dm)).lessThan(dm.mul(R.rd1.y).add(1)));
    };
    // Pass 3, W2a: the ray's end (the scene's surface) matched by its own share (`surfaceMatch`, rd4.x; the open game's 12 percent
    // plus 4 m), no longer the cloud distance's `distChange`, which now starts loose.
    const endTol = re.mul(R.rd4.x).add(length(R.dc.xyz).mul(DIST_UNIT)).add(R.rd4.y).toVar('swgCloudREt');
    const ok = select(distOkOf(HD.x).and(abs(HD.y.sub(re)).lessThan(endTol)), float(1), float(0)).toVar('swgCloudROk');
    // Pass 3, W2a: the same-surface rule (`sameSurface`, rd2.z; the open game's): where the history under the reprojected point
    // stopped at another surface (a roof's edge, a hull, the sky beside them, flipped by the edge smoothing's sub-pixel jitter),
    // the nearest of the four history texels round it whose ray stopped at this pixel's surface is taken instead of none.
    If(R.rd2.z.greaterThan(0.5).and(ok.lessThan(0.5)).and(onPic).and(h.front), () => {
      const hb = floor(huv.mul(size).sub(0.5));
      const bestDev = float(1e30).toVar('swgCloudRSdev');
      const bestQ = vec2(0).toVar('swgCloudRSq');
      for (let j = 0; j <= 1; j++) {
        for (let i = 0; i <= 1; i++) {
          const qh = clamp(hb.add(vec2(i, j)), vec2(0), size.sub(1));
          const dq = vec4(hd.load(ivec2(qh))).toVar(`swgCloudRSd${i}${j}`);
          const dev = abs(dq.y.sub(re));
          If(dev.lessThan(bestDev).and(distOkOf(dq.x)), () => {
            bestDev.assign(dev);
            bestQ.assign(qh);
          });
        }
      }
      If(bestDev.lessThan(endTol), () => {
        const at = ivec2(bestQ);
        H.assign(vec4(hl.load(at)));
        HD.assign(vec4(hd.load(at)));
        HA.assign(vec4(ha.load(at)));
        ok.assign(1);
      });
    });
    // Last frame's light was stored at last frame's pre-exposure: brought to this frame's (the edge smoothing's own way).
    const Hn = vec4(H.rgb.mul(preRatioNode()), H.a).toVar('swgCloudRHn');
    const held = onPic.and(h.front).and(ok.greaterThan(0.5)).and(R.ru.z.lessThan(0.5));
    const moving = smoothstep(R.rd0.z, R.rd0.w, motionPx);
    const keep = mix(float(1), R.rd1.x, moving);
    // Held to the box of the new rays round it that share its depth, widened by a share of the box. Pass 3, W2a's fixer: that
    // share eased from `clampWiden` at rest to `clampMove` (rd5.z) over the keep's own motion window.
    const ext = hi.sub(lo).mul(mix(R.rd0.y, R.rd5.z, moving)).add(1e-6);
    const Hc = select(any, clamp(Hn, lo.sub(ext), hi.add(ext)), Hn);
    const w = select(held, keep, float(0));
    // A marched pixel keeps `history` of its history (pass 3 W2a: `historyNear` for near cloud, eased out from `historyNearTo`
    // to `historyFar` by its distance); a pixel not marched this frame under the fill-in `historyStale`; in flight mode every
    // pixel is new from the whole trace and keeps only flight's own short history (`rd2.x`), so a climb at speed lets go within
    // a few frames.
    const nearW = float(1).sub(smoothstep(R.rd3.y, R.rd3.z, CB.x));
    const keepF = mix(R.rd0.x, R.rd3.x, nearW);
    const wFloor = select(fresh, w.mul(keepF), select(quarter, w.mul(R.rd3.w), w.mul(R.rd2.x))).toVar('swgCloudRWf');
    // Pass 3, W2a: the young history's mean (`youngMost`, rd2.w; the open game's `historyBlend`): a pixel holding `n` samples
    // takes `gain / (n + gain)` of the new value until that falls under its keep's floor (a new ray's gain one, a neighbours'
    // guess `STALE_GAIN`), so sky uncovered by a hull, a cut or a turn averages its first frames evenly instead of keeping one.
    const young = R.rd2.w.greaterThan(0.5);
    const n = select(held, HA.x.mul(HISTORY_UNIT), float(0)).toVar('swgCloudRN');
    const gain = select(fresh.or(quarter.not()), float(1), float(STALE_GAIN));
    const aNew0 = select(young, max(float(1).sub(wFloor), gain.div(n.add(gain))), float(1).sub(wFloor));
    // The static wave: a pixel not marched this frame whose cloud is held (its distance past `jitterHoldFrom`, rd4.z in km) keeps
    // its history whole by `heldStale` (rd4.w) wherever that history holds, the young mean's guess and the stale keep's share
    // of the neighbours' new rays left out: its own held ray comes back every fourth frame with the same answer, while the
    // neighbours' new rays, another set each frame of the four, laid a four-frame ripple of the held dither over the picture
    // (V7's sun behind thin cloud flickered 33 levels at its 99th with them, 9 in the march before this wave).
    const staleHeld = quarter.and(fresh.not()).and(held).and(CB.x.greaterThanEqual(R.rd4.z));
    // (The fixer, 1 December: at rest only, eased out as the pixel's history moves from none to `heldStill` (rd5.w) trace pixels
    // a frame. In motion a held pixel's reprojected history is no longer its own ray's answer, and kept whole and unclamped it
    // smeared: the gap pass at 250 m/s, its far cloud moving a fraction of a pixel a frame, left 3.9 per cent of its pixels over
    // 6 L* off the settled frame against today's 3.5, and 2.5 with the keep off; eased over the keep's own window (1 to 8
    // pixels) it still left 3.9. Moving, it is kept as `historyStale` keeps every pixel; standing, the ripple it cures is back
    // nowhere.)
    const heldK = R.rd4.w.mul(float(1).sub(clamp(motionPx.div(max(R.rd5.w, 1e-3)), 0, 1))).toVar('swgCloudRHk');
    // The static wave, part 4: with no new ray round it at all, or a pixel of a far tile not marched this frame (the far
    // fill-in's) whose history lands on last frame's picture, in front, on its own surface, the history whole. Its
    // neighbourhood is too sparse to judge it by (two or three new rays of nine, another set each frame): held to their box,
    // or dropped by their distances at a heap's edge, it flickered with them (V2's lit faces, 1.4 to 1.8 levels at the 99th).
    const noNew = quarter.and(nLive.lessThan(0.5));
    // (And a pixel whose neighbourhood the far fill-in thinned, its own tile not a far one: its few new rays judge nothing.)
    const sparse = quarter.and(nLive.lessThan(8.5));
    const farKeep = farOwn.greaterThan(0.5).or(sparse).and(fresh.not()).and(onPic).and(h.front).and(R.ru.z.lessThan(0.5)).and(abs(HD.y.sub(re)).lessThan(endTol));
    const whole = noNew.or(farKeep);
    const aNew = select(whole, float(0), select(staleHeld, aNew0.mul(float(1).sub(heldK)), aNew0));
    const wNew = float(1).sub(aNew).toVar('swgCloudRW');
    const nNew = select(young, select(whole, n, min(n.add(gain), R.rd2.w)), float(0));
    // (A held pixel kept whole keeps its history unclamped: the box of the few new rays round it is another set each frame
    // under the far fill-in, and a history held to it flickered with it, 9 levels at V2's 99th; a stale held pixel by as much as
    // it is kept whole, so in motion it is held to the box as any other.)
    const light = mix(C, select(whole, Hn, select(staleHeld, mix(Hc, Hn, heldK), Hc)), wNew);
    const meanK = mix(CB.x, HD.x, wNew);
    return RESOLVE_OUT(light, vec4(meanK, re, CB.z, CB.w), vec4(nNew.div(HISTORY_UNIT), 0, 0, 1));
  })().toConst();
  m.fragmentNode = outputStruct(out.get('light'), out.get('dist'), out.get('aux'));
  return graph(m, 7, { uniforms: { ...R }, textures: { quarterLight: ql, quarterDist: qd, quarterPick: qi, historyLight: hl, historyDist: hd, historyAux: ha, depth } });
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
    // The reactive mark only where the trace was marched whole (flight mode, or the fill-in off): there the clouds keep no
    // history of their own and the smoothing's is the only one to smear; under the fill-in their own history has gathered the
    // grain, and a mark there would only stop the smoothing gathering the rest.
    const react = cover.mul(R.rd1.z).mul(float(1).sub(R.ru.x));
    return vec4(mix(mv.xy, cmv, cover), mv.z, max(mv.w, react));
  })();
  return graph(m, 4, { uniforms: { ...R }, textures: { motion: mot, depth, traceLight: tl, traceDist: td } });
}
