// A kept picture of the clouds: the numbers it is made by and read by. The clouds from one distance along the ground to another, as they
// stand round one place at one moment, one walk of the march for each dot (`cloudMarch.ts`, `MarchVariant.kept`), so the light, the shapes
// and the layers in it are the march's own.
//
//   A dot (16 bytes, two half-float pictures):
//     light  the light that comes from the cloud (three), times the set's one exposure number, and what gets through
//     dist   how far off the cloud stands along the dot's look (km), half its depth along it (km), the middle layer's share of it, and a
//            lane left free. Each of the three is kept times what the dot hides, and read divided by it: a dot of open sky beside a cloud
//            then has no say in where that cloud stands, however thin the cloud's rim is (`keptMiddleOf`).
//
//   How the dots lie:
//     a ring   by bearing and height: a column a bearing, a row an angle over the ground, both even in angle.
//     a dome   round the point overhead: how far a dot stands from the picture's middle is its angle from straight up, so the dots are as
//              close together overhead as at the sides and none are wasted there, as a ring's would be.
//
// The sums are written over the operations (numbers or nodes), so the tests hold the very ones the card works.
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import * as WEBGPU from 'three/webgpu';
import { storedOf } from '../../core/gpu/gpuChain.ts';
import { SHAPE_NUM, type ShapeOps } from './cloudShape.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const { Fn, atan, ceil, clamp, cos, exp, float, floor, int, log, max, min, mix, pow, renderGroup, select, sin, smoothstep, sqrt, storage, uniform, uv, vec2, vec3 } = TSL as Any;

/** The operations the pictures' sums are written over: the shape's and these. */
export interface KeptOps<N> extends ShapeOps<N> {
  sin(a: N): N;
  cos(a: N): N;
  sqrt(a: N): N;
  /** The angle of (x, y) from x toward y, -pi to pi. */
  atan2(y: N, x: N): N;
  log(a: N): N;
  exp(a: N): N;
  ceil(a: N): N;
}
export const KEPT_NUM: KeptOps<number> = { ...SHAPE_NUM, sin: Math.sin, cos: Math.cos, sqrt: Math.sqrt, atan2: Math.atan2, log: Math.log, exp: Math.exp, ceil: Math.ceil };
export const KEPT_NODE: KeptOps<Any> = {
  k: (v) => float(v),
  add: (a, b) => a.add(b),
  sub: (a, b) => a.sub(b),
  mul: (a, b) => a.mul(b),
  div: (a, b) => a.div(b),
  min: (a, b) => min(a, b),
  max: (a, b) => max(a, b),
  pow: (a, b) => pow(a, b),
  clamp01: (a) => clamp(a, 0, 1),
  smoothstep: (a, b, x) => smoothstep(a, b, x),
  mix: (a, b, t) => mix(a, b, t),
  sin: (a) => sin(a),
  cos: (a) => cos(a),
  sqrt: (a) => sqrt(a),
  atan2: (y, x) => atan(y, x),
  log: (a) => log(a),
  exp: (a) => exp(a),
  ceil: (a) => ceil(a),
};

/** The most steps a dot's walk takes: the last ring's 55 km in steps of 90 m are 617. A walk that would need more takes longer ones. */
export const KEPT_STEPS_MOST = 768;
/** What a dot hides under which it is open sky to whoever reads it: a dot thinner than this says nothing of where its cloud stands. (At 0.03 a thin bright line, a rim's ghost, stood in the sky beside rims with a low sun behind them.) */
export const KEPT_THIN = 0.0005;

/** A look's way (a unit vector, x and z along the ground, a bearing of nought along +z and a quarter turn along +x) by bearing and height over the ground, both in radians. */
export function keptRingWayOf<N>(O: KeptOps<N>, bearing: N, up: N, out: { x: N; y: N; z: N }): { x: N; y: N; z: N } {
  const c = O.cos(up);
  out.x = O.mul(O.sin(bearing), c);
  out.y = O.sin(up);
  out.z = O.mul(O.cos(bearing), c);
  return out;
}
/** The same by a dome's own two angles: (`u`, `v`) stand from straight up, `u` toward the bearing `mid` and `v` a quarter turn on from it. */
export function keptDomeWayOf<N>(O: KeptOps<N>, u: N, v: N, mid: N, out: { x: N; y: N; z: N }): { x: N; y: N; z: N } {
  const down = O.sqrt(O.add(O.mul(u, u), O.mul(v, v)));
  const b = O.add(mid, O.atan2(v, u));
  const s = O.sin(down);
  out.x = O.mul(O.sin(b), s);
  out.y = O.cos(down);
  out.z = O.mul(O.cos(b), s);
  return out;
}
/** Which way a look lies in a ring: its bearing from `mid` (so no picture less than a full turn wide has the turn's seam in it) and its height, in radians. The way need not be a unit vector. */
export function keptRingDotOf<N>(O: KeptOps<N>, x: N, y: N, z: N, mid: N, out: { u: N; v: N }): { u: N; v: N } {
  const s = O.sin(mid);
  const c = O.cos(mid);
  out.u = O.atan2(O.sub(O.mul(x, c), O.mul(z, s)), O.add(O.mul(z, c), O.mul(x, s)));
  out.v = O.atan2(y, O.sqrt(O.add(O.mul(x, x), O.mul(z, z))));
  return out;
}
/** And in a dome: its two angles from straight up. */
export function keptDomeDotOf<N>(O: KeptOps<N>, x: N, y: N, z: N, mid: N, out: { u: N; v: N }): { u: N; v: N } {
  const s = O.sin(mid);
  const c = O.cos(mid);
  const a = O.add(O.mul(z, c), O.mul(x, s));
  const b = O.sub(O.mul(x, c), O.mul(z, s));
  const flat = O.max(O.sqrt(O.add(O.mul(a, a), O.mul(b, b))), O.k(1e-9));
  const down = O.atan2(flat, y);
  out.u = O.div(O.mul(down, a), flat);
  out.v = O.div(O.mul(down, b), flat);
  return out;
}
/**
 * How far along a look a distance `r` from the picture's own place is met: from (`ex`, `ey`, `ez`), the eye seen from that place, along
 * (`dx`, `dy`, `dz`); `tall` 1 for the straight distance, 0 for the distance along the ground. The far meeting, the one ahead of an eye that
 * stands within it; an eye outside it that looks past gets the nearest point it passes.
 */
export function keptMeetOf<N>(O: KeptOps<N>, ex: N, ey: N, ez: N, dx: N, dy: N, dz: N, r: N, tall: N): N {
  const a = O.max(O.add(O.add(O.mul(dx, dx), O.mul(dz, dz)), O.mul(tall, O.mul(dy, dy))), O.k(1e-9));
  const b = O.add(O.add(O.mul(ex, dx), O.mul(ez, dz)), O.mul(tall, O.mul(ey, dy)));
  const c = O.sub(O.add(O.add(O.mul(ex, ex), O.mul(ez, ez)), O.mul(tall, O.mul(ey, ey))), O.mul(r, r));
  return O.max(O.div(O.sub(O.sqrt(O.max(O.sub(O.mul(b, b), O.mul(a, c)), O.k(0))), b), a), O.k(0));
}
/**
 * The steps over `inBand` metres of cloud band, entered at `enter` along the look, of a picture that begins at `from` along it: how many, and by
 * which share of the distance a growing one is long. A growing step (`grow` 1) is `step` at `from` and longer as the distance is, so it is the
 * same share of what a dot covers all the way out: from 24 to 80 km a step of 90 m that did not grow would take three times the steps where a dot
 * is widest and the haze thickest. The steps fill the stretch to its end, whichever they are, and no dot has a length of its own.
 */
export function keptStepsOf<N>(O: KeptOps<N>, inBand: N, enter: N, from: N, step: N, grow: N, out: { n: N; by: N; enter: N }): { n: N; by: N; enter: N } {
  out.enter = O.max(enter, O.k(1));
  const far = O.log(O.div(O.add(out.enter, inBand), out.enter));
  const n = O.div(O.mix(inBand, O.mul(far, from), grow), step);
  out.n = O.max(O.min(O.ceil(n), O.k(KEPT_STEPS_MOST)), O.k(1));
  out.by = O.sub(O.exp(O.div(far, out.n)), O.k(1));
  return out;
}
/**
 * One step's length, `walked` metres of band behind it: the even one, or the growing one's share of the way it has come. Every dot of a set samples at
 * the same share of its steps, so a thin veil is cut into level bands wherever a step is longer than the veil is deep, and nothing averages them away:
 * overhead a step has to be 25 m, and one made longer behind thick cloud draws the bands again on the cloud's own body.
 */
export function keptStepOf<N>(O: KeptOps<N>, even: N, by: N, enter: N, walked: N, grow: N): N {
  return O.mix(even, O.mul(O.add(enter, walked), by), grow);
}
/** A kept number (a distance, a depth, a share) out of what a dot holds of it, by what the dot hides; `none` where it hides less than `KEPT_THIN`. */
export function keptMiddleOf(held: Any, hides: Any, none: Any): Any {
  return select(hides.greaterThan(KEPT_THIN), held.div(max(hides, KEPT_THIN)), none);
}
/** Half the depth of an even slab of cloud from how far its light's places spread about their middle (`second` the mean of the squares, `mean` the middle): root three times the spread. */
export function keptHalfDepthOf<N>(O: KeptOps<N>, second: N, mean: N): N {
  return O.sqrt(O.mul(O.k(3), O.max(O.sub(second, O.mul(mean, mean)), O.k(0))));
}

/**
 * The numbers one picture is made by, written before it is drawn. `eye`: the place it is looked from, metres from the camera, and the bearing
 * of its middle. `pic`: 0 a ring or 1 a dome, the radians between two dots, and the angles at its left and its top edge. `walk`: from and to
 * which distance along the ground (metres), the length of a step, and where in its step a sample stands (0 to 1, one share for a whole set,
 * so no dot has a grit of its own, and the same one for the set that follows it, or two cuts through thin cloud would fade into each other).
 * `set`: which set's exposure number it is kept by, the layer that counts as the middle one, and how many dots wide and high the piece drawn
 * is. `grow`: 1 where the step is as long as said at the picture's nearest cloud and grows with the distance from there, 0 where every step is
 * that long.
 */
export const KEPT_U = {
  eye: new THREE.Vector4(0, 0, 0, 0),
  pic: new THREE.Vector4(0, Math.PI / 180 / 17, 0, 0),
  walk: new THREE.Vector4(12000, 18500, 40, 0.5),
  set: new THREE.Vector4(0, 1, 0, 0),
  grow: new THREE.Vector4(0, 0, 0, 0),
};

/** What stands for the scene in a picture's program: one texel of nought, read as the open sky's depth and as no mark of an inside wherever it is read. */
const nothing = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat);
nothing.name = 'sky.clouds.kept.open';
nothing.needsUpdate = true;
export const KEPT_OPEN = { depth: nothing, see: nothing, reversed: true } as const;

/** Each set's exposure number (a vector a set, the first lane; the last is the number now), kept on the card, where the eye works it. */
export const KEPT_SETS = 4;
export const KEPT_LIGHT = new WEBGPU.StorageBufferAttribute(new Float32Array(KEPT_SETS * 4), 4);
/** The one thread that keeps the exposure of this moment for the set `KEPT_U.set.x`, run once as a set is begun: all its pieces are then stored by one number, however the eye moves while they are made. */
export function keptLightCompute(u = KEPT_U): Any {
  const S = uniform(u.set as never).setGroup(renderGroup);
  const out = storage(KEPT_LIGHT, 'vec4', KEPT_SETS);
  return Fn(() => {
    out.element(int(S.x)).x.assign(storedOf());
  })().compute(1, [1]);
}
/** A set's exposure number as a graph reads it. */
export const keptLightNode = (set: Any): Any => storage(KEPT_LIGHT, 'vec4', KEPT_SETS).toReadOnly().setGroup(renderGroup).element(int(set)).x;

/** What a picture's program reads of its numbers (`marchGraph`). */
export interface KeptNodes {
  /** The place it is looked from, metres from the camera. */
  eye: Any;
  /** This dot's way, and the stretch of it that lies between the picture's two distances along the ground. */
  look(): { dir: Any; from: Any; to: Any };
  /** The steps over so much cloud band, entered at `enter` along the look, of a picture that begins at `from`: how many, and each one's length in its turn. */
  steps(inBand: Any, enter: Any, from: Any): { n: Any; next(): Any };
  share: Any;
  middle: Any;
  stored(): Any;
}
export function keptNodes(g: (v: unknown) => Any, u = KEPT_U): KeptNodes {
  const EYE = g(u.eye);
  const PIC = g(u.pic);
  const WALK = g(u.walk);
  const SET = g(u.set);
  const GROW = g(u.grow);
  return {
    eye: EYE.xyz,
    look() {
      const at = vec2(floor(uv().mul(SET.zw))).add(0.5).mul(PIC.y).toVar('swgKeptAt');
      const a = PIC.z.add(at.x);
      const b = PIC.w.sub(at.y);
      const none = { x: null, y: null, z: null } as Any;
      const r = keptRingWayOf(KEPT_NODE, EYE.w.add(a), b, { ...none });
      const d = keptDomeWayOf(KEPT_NODE, a, b, EYE.w, { ...none });
      const dir = select(PIC.x.greaterThan(0.5), vec3(d.x, d.y, d.z), vec3(r.x, r.y, r.z)).toVar('swgCloudDir');
      const flat = max(sqrt(dir.x.mul(dir.x).add(dir.z.mul(dir.z))), 1e-6);
      return { dir, from: WALK.x.div(flat).toVar('swgKeptFrom'), to: WALK.y.div(flat).toVar('swgKeptTo') };
    },
    steps(inBand, enter, from) {
      const s = keptStepsOf(KEPT_NODE, inBand, enter, from, WALK.z, GROW.x, { n: null, by: null, enter: null } as Any);
      const n = s.n.toVar('swgKeptSteps');
      const even = inBand.div(n).toVar('swgKeptEven');
      const by = s.by.toVar('swgKeptBy');
      const walked = float(0).toVar('swgKeptWalked');
      return {
        n: int(n),
        next() {
          const len = keptStepOf(KEPT_NODE, even, by, s.enter, walked, GROW.x).toVar('swgKeptStep');
          walked.addAssign(len);
          return len;
        },
      };
    },
    share: WALK.w,
    middle: SET.y,
    stored: () => keptLightNode(SET.x),
  };
}
