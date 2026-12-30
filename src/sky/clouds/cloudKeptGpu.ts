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
import { markCloudComputes } from '../../core/gpu/bindingCensus.ts';
import { storedOf } from '../../core/gpu/gpuChain.ts';
import { PRE_FIXED } from '../exposure/preExpose.ts';
import { borderFarOf, borderTakenOf, keptMeetOf } from './cloudBorder.ts';
import { IN_LOW, IN_MID, KEPT_IN, KEPT_LAID, KEPT_LAY, KEPT_LAY_ALL, KEPT_LAY_GUESS, KEPT_LAY_PATCHES, KEPT_LAY_ROWS, KEPT_NEAR_SHEET, KEPT_PIECE, KEPT_RINGS, KEPT_SEATS, KEPT_SECTORS, KEPT_SHEET, KEPT_SHELVES, NEAR_DOME, keptPieceDrawn, keptSheetFits, keptSheetLay } from './cloudKept.ts';
import { CLOUD_SCALE } from './cloudScale.ts';
import { SHAPE_NUM, type ShapeOps } from './cloudShape.ts';
import { ndcOf, sightAt, sightFarInto, sightIsSky, sightWayOf } from './cloudSight.ts';
// (Where a look meets a distance from a picture's place stands with the border's rule, which the walk and the pictures share.)
export { keptMeetOf } from './cloudBorder.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const { Fn, If, Loop, abs, atan, ceil, clamp, cos, dot, exp, float, floor, globalId, int, log, max, min, mix, packHalf2x16, pow, renderGroup, select, sin, smoothstep, sqrt, storage, texture, uniform, uniformArray, unpackHalf2x16, uv, uvec4, vec2, vec3, vec4 } = TSL as Any;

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
/** What a dot hides under which it is open sky to whoever reads it: a dot thinner than this says nothing of where its cloud stands. (Much over it, 0.03 already, and a rim with a low sun behind it has a thin bright ghost beside it in the sky.) */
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
/**
 * A dot is walked along four lines side by side. A dot is up to a hundred metres wide where the clouds are far, and the shreds of a thin cloud are smaller: along one line alone it
 * is all cloud or none, and a bank of shreds stands in blocks. The walk's steps are the lines' in turn, each as long to its line as the four of them, so four lines cost what one
 * would; and each line keeps for itself what still gets through it, since cloud on one side of a dot hides nothing on the other (let through one after another, a shred over a
 * quarter of a dot would hide most of it, and every thin rim would stand too wide).
 */
export const KEPT_LINES = 4;
/** Where in its dot the line of the `k`-th step stands, from the dot's middle, in dots (-0.5 to 0.5 each way): no two of the four in one column or one row. The same in every dot, so two side by side see one cloud alike. */
export function keptLineOf<N>(O: KeptOps<N>, k: N, out: { u: N; v: N }): { u: N; v: N } {
  const turn = (x: N): N => O.add(O.sub(x, O.ceil(x)), O.k(1));
  out.u = O.sub(turn(O.add(O.div(k, O.k(KEPT_LINES)), O.k(0.125))), O.k(0.5));
  // (By twos down the rows, the second two a row on: the four stand as a square turned a little.)
  out.v = O.sub(turn(O.add(O.mul(k, O.k(0.5)), O.add(O.mul(O.ceil(out.u), O.k(0.75)), O.k(0.375)))), O.k(0.5));
  return out;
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
 * that long; then from and to which distance the picture takes the clouds over from what is walked (`borderTakenOf`), metres: at the start, both
 * under nought, it takes all it holds; and 1 where that is met along the look, 0 along the ground. `cut`: from and to which distance along the
 * ground it takes the clouds over from the part of its set before it, and from and to which it gives them to what is behind it (`keptCutOf`).
 */
export const KEPT_U = {
  eye: new THREE.Vector4(0, 0, 0, 0),
  pic: new THREE.Vector4(0, Math.PI / 180 / 17, 0, 0),
  walk: new THREE.Vector4(12000, 18500, 40, 0.5),
  set: new THREE.Vector4(0, 1, 0, 0),
  grow: new THREE.Vector4(0, -2, -1, 0),
  cut: new THREE.Vector4(-2, -1, 1e9, 2e9),
};
/** What share of a cloud `d` metres off along the ground a part of a set has between the part before it, which gives way from `a` to `b`, and what is behind it, which takes over from `c` to `e`: with theirs it adds to one. */
export function keptCutOf<N>(O: KeptOps<N>, d: N, a: N, b: N, c: N, e: N): N {
  return O.mul(borderTakenOf(O, d, a, b), O.sub(O.k(1), borderTakenOf(O, d, c, e)));
}

/** What stands for the scene in a picture's program: one texel of nought, read as the open sky's depth and as no mark of an inside wherever it is read. */
const nothing = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat);
nothing.name = 'sky.clouds.kept.open';
nothing.needsUpdate = true;
export const KEPT_OPEN = { depth: nothing, see: nothing, reversed: true } as const;

/** How many sets there are room for: the far shelf's seats and then the near one's, as the sheets and the exposure's numbers are counted. */
const SETS = KEPT_SHELVES * KEPT_SEATS;
/** Each seat's exposure number (a vector a seat, its first lane), kept on the card, where the eye works it. */
const KEPT_LIGHT = new WEBGPU.StorageBufferAttribute(new Float32Array(SETS * 4), 4);
/** The one thread that keeps the exposure of this moment for the set in seat `KEPT_U.set.x`, run once as a set is begun: all its pieces are then stored by one number, however the eye moves while they are made. */
export function keptLightCompute(u = KEPT_U): Any {
  const S = uniform(u.set as never).setGroup(renderGroup);
  const out = storage(KEPT_LIGHT, 'vec4', SETS);
  return Fn(() => {
    out.element(int(S.x)).x.assign(storedOf());
  })().compute(1, [1]);
}
/** A seat's exposure number as a graph reads it. */
const keptLightNode = (seat: Any): Any => storage(KEPT_LIGHT, 'vec4', SETS).toReadOnly().setGroup(renderGroup).element(int(seat)).x;

/** What a picture's program reads of its numbers (`marchGraph`). */
export interface KeptNodes {
  /** The place it is looked from, metres from the camera. */
  eye: Any;
  /** This dot's way, and the stretch of it that lies between the picture's two distances along the ground. */
  look(): { dir: Any; from: Any; to: Any };
  /** The steps over so much cloud band, entered at `enter` along the look, of a picture that begins at `from`: how many, and each one's length in its turn. */
  steps(inBand: Any, enter: Any, from: Any): { n: Any; next(): Any };
  share: Any;
  /** How far aside of the dot's middle the line of its `k`-th step stands, `t` metres along `dir` (`keptLineOf`), metres. */
  aside(dir: Any, k: Any, t: Any): Any;
  middle: Any;
  /** What share of a cloud at `p` (metres from the camera) the picture takes, by how far it stands from the picture's own place. */
  taken(p: Any): Any;
  stored(): Any;
}
export function keptNodes(g: (v: unknown) => Any, u = KEPT_U): KeptNodes {
  const EYE = g(u.eye);
  const PIC = g(u.pic);
  const WALK = g(u.walk);
  const SET = g(u.set);
  const GROW = g(u.grow);
  const CUT = g(u.cut);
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
      // (Nothing nearer than its border, where that is met along the look.)
      return { dir, from: max(WALK.x.div(flat), GROW.y.mul(GROW.w)).toVar('swgKeptFrom'), to: WALK.y.div(flat).toVar('swgKeptTo') };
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
    aside(dir, k, t) {
      const flat = max(sqrt(dir.x.mul(dir.x).add(dir.z.mul(dir.z))), 1e-6).toVar('swgKeptFlat');
      const s = { u: null, v: null } as Any;
      keptLineOf(KEPT_NODE, float(k), s);
      const a = s.u.mul(PIC.y).mul(t);
      const b = s.v.mul(PIC.y).mul(t);
      return vec3(dir.z.mul(a).sub(dir.x.mul(dir.y).mul(b)).div(flat), flat.mul(b), dir.x.mul(a).negate().sub(dir.z.mul(dir.y).mul(b)).div(flat));
    },
    middle: SET.y,
    taken: (p) =>
      borderTakenOf(KEPT_NODE, borderFarOf(KEPT_NODE, p.x, p.y, p.z, EYE.x, EYE.y, EYE.z, GROW.w), GROW.y, GROW.z).mul(
        keptCutOf(KEPT_NODE, borderFarOf(KEPT_NODE, p.x, p.y, p.z, EYE.x, EYE.y, EYE.z, float(0)), CUT.x, CUT.y, CUT.z, CUT.w),
      ),
    stored: () => keptLightNode(SET.x),
  };
}

// ------------------------------------------------------------------------------------------------ the record

/**
 * What a look of this frame's march reads of the pictures, worked before it (`keptLayCompute`): sixteen bytes a look, half floats, two and two:
 *   x  the light (red and green), by the exposure this frame's looks are stored by       y  its blue, and what gets through
 *   z  how far off it stands, km: as the haze is laid by, and as the history is moved by  w  the drift, metres a second of the clouds' own space
 * A buffer and no picture, since the march has two pictures left of the sixteen a program may read and buffers to spare. One vector stands in it
 * while no picture is kept.
 */
const NO_LOOKS = 4;
const record = { value: new WEBGPU.StorageBufferAttribute(new Uint32Array(NO_LOOKS * 4), 4), looks: NO_LOOKS };
/** The nodes that read and write it, whatever buffer it is now: every program made holds one of these. */
const RECORD_READ: Any = storage(record.value, 'uvec4', NO_LOOKS).toReadOnly().setGroup(renderGroup);
const RECORD_WRITE: Any = storage(record.value, 'uvec4', NO_LOOKS);
/** How many looks it holds; asked for another number, another buffer in its place, which every program is handed as it is next drawn. */
export function keptRecordFor(looks: number): void {
  const n = Math.max(NO_LOOKS, Math.ceil(looks));
  if (n === record.looks) return;
  record.value.dispose?.();
  record.value = new WEBGPU.StorageBufferAttribute(new Uint32Array(n * 4), 4);
  record.value.name = 'sky.clouds.kept.record';
  record.looks = n;
  RECORD_READ.value = record.value;
  RECORD_WRITE.value = record.value;
}

/** What the march's last step takes of the pictures at its look `at` of a frame `wide` looks wide. */
export interface KeptLook {
  light: Any;
  through: Any;
  /** Metres. */
  haze: Any;
  past: Any;
  vel: Any;
}
export function keptLookNodes(at: Any, wide: Any): KeptLook {
  const r = uvec4(RECORD_READ.element(int(at.y.mul(wide).add(at.x)))).toVar('swgKeptRec');
  const b = vec2(unpackHalf2x16(r.y)).toVar('swgKeptRecB');
  const km = vec2(unpackHalf2x16(r.z)).mul(1000).toVar('swgKeptRecKm');
  return { light: vec3(vec2(unpackHalf2x16(r.x)), b.x), through: b.y, haze: km.x, past: km.y, vel: vec2(unpackHalf2x16(r.w)) };
}

// ------------------------------------------------------------------------------------------------ the laying

/**
 * How many dots of a ring a look asks how far off their cloud stands before one is read: a dot says it, the look is met there, and the dot there is asked in its turn. As many as
 * a ring has places to begin from (its middle, its nearer part, its farther), since a place no dot has answered for is never read: seen from a height the set was not made at, a
 * look over a cloud's top meets that cloud's own dots at any other distance than the cloud's, and a second thin outline would stand over it.
 */
export const KEPT_READS = 3;
/**
 * And how many places along a look are asked of a dome, from its nearest cloud's height out to its farthest's, each the same share farther than the last. Its clouds stand near, so an
 * eye off the set's place looks past them by many dots, and no one place to begin from finds them: the look goes out until it has passed behind the cloud a dot there tells of, and
 * that is the first cloud it meets.
 */
export const KEPT_OUT = 6;
/** The numbers the laying reads, `KEPT_LAY`'s rows and two more: the low layer's drift and the middle one's, metres a second; and the far sheets' width and height and the near ones', dots. */
const LAY = Array.from({ length: KEPT_LAY_ALL + 2 }, () => new THREE.Vector4());
const VEL = KEPT_LAY_ALL;
const SIZE = KEPT_LAY_ALL + 1;
/** A colour for each part, and one over it for the second seat, each as bright as white. */
const RING_TINT = [
  [1.9, 0.75, 0.6],
  [0.6, 1.2, 0.6],
  [0.6, 0.85, 2.2],
] as const;

/** What the laying reads of the frame: the march's own numbers of its looks (`CLOUD_U`, `CLOUD_RU`) and of the border (`low`'s third: `BORDER_IN[14]`), and the scene's depth. */
export interface KeptLaySources {
  p0: unknown;
  p1: unknown;
  t1: unknown;
  turn: unknown;
  tr: unknown;
  qs: unknown;
  low: unknown;
  depth: THREE.Texture;
  reversed: boolean;
}
/**
 * The sets laid into the record, a look a thread, before the march: for each look at open sky, the near shelf's and behind them the far one's, and of each shelf, for each set that has a
 * share, its parts from the nearest on. How the dots are found: a ring is met where its middle stands, the dot there says how far off its cloud is, the look is met at that distance as
 * seen from the set's own place (a cloud of the middle layer where that layer has blown to since), and the dot there is the cloud's; a look no dot of the ring answers for passes it by.
 * In a dome the look goes out from place to place till it has passed behind the cloud the dot there tells of (`KEPT_OUT`), and on from there the same way. A shelf's two sets are laid by
 * their shares, not one behind the other: the shares are parts of one cloud (`borderRealOf`).
 */
export function keptLayCompute(sheets: readonly THREE.RenderTarget[], s: KeptLaySources): Any {
  const O = KEPT_NODE;
  const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
  const P0 = g(s.p0);
  const P1 = g(s.p1);
  const T1 = g(s.t1);
  const TURN = g(s.turn);
  const TR = g(s.tr);
  const QS = g(s.qs);
  const LOW = g(s.low);
  const lay = uniformArray(LAY, 'vec4').setGroup(renderGroup);
  const depth = texture(s.depth);
  const row = (i: Any): Any => vec4(lay.element(int(i)));
  const TAU = 2 * Math.PI;
  const SECTOR = TAU / KEPT_SECTORS;
  return Fn(() => {
    const tq = vec2(float(globalId.x), float(globalId.y)).toVar('swgLayTq');
    If(tq.x.lessThan(QS.x).and(tq.y.lessThan(QS.y)), () => {
      // The look, and whether it sees the sky, by the march's own rules (`cloudSight.ts`): the march reads this look's place in the record wherever it takes it for one at the sky.
      const st = sightAt(tq.mul(4).add(QS.zw), TR.xy).toVar('swgLaySt');
      const ndc = ndcOf(st).toVar('swgLayNdc');
      const dir = vec3(sightWayOf(ndc, P1, TURN)).toVar('swgLayDir');
      const far = float(0).toVar('swgLayFar');
      sightFarInto(far, null, st, ndc, { depth, p0: P0, p1: P1, reversed: s.reversed });
      const open = sightIsSky(min(far, T1.y), T1.y).and(dir.y.greaterThanEqual(LOW.z)).toVar('swgLayOpen');
      const light = vec3(0).toVar('swgLayLight');
      const hide = float(0).toVar('swgLayHide');
      const haze = float(0).toVar('swgLayHaze');
      const middle = float(0).toVar('swgLayMiddle');
      const cover = float(0).toVar('swgLayCover');
      const past = float(0).toVar('swgLayPast');
      // What the shelves laid so far let through: the next one stands behind them.
      const behind = float(1).toVar('swgLayBehind');
      /** The sheet of set `n` (the far shelf's two, then the near one's) as it is seen along the look; `hid` takes how much of what is behind its shelf it hides. */
      const layOf = (sheet: THREE.RenderTarget, n: number, hid: Any): void => {
        const near = n >= KEPT_SEATS;
        const base = n * KEPT_LAY_ROWS;
        const tag = 'ABCD'[n];
        const wide = near ? row(SIZE).z : row(SIZE).x;
        const high = near ? row(SIZE).w : row(SIZE).y;
        const picL = texture(sheet.textures[0]);
        const picD = texture(sheet.textures[1]);
        const eye = row(base).toVar(`swgLayEye${tag}`);
        const now = row(base + 1).toVar(`swgLayNow${tag}`);
        // (Nothing is looked for where all but nothing gets through the clouds before it.)
        If(eye.w.greaterThan(0).and(open).and(behind.greaterThan(KEPT_THIN)), () => {
          const L = vec3(0).toVar(`swgLayL${tag}`);
          const T = float(1).toVar(`swgLayT${tag}`);
          const D = float(0).toVar(`swgLayD${tag}`);
          const M = float(0).toVar(`swgLayM${tag}`);
          /** A part's cloud `c` (its light and what gets through), `t` metres along the look, behind the parts before it. */
          const add = (r: Any, c: Any, h: Any, t: Any, share: Any): void => {
            const tint = select(r.equal(int(0)), vec3(...RING_TINT[0]), select(r.equal(int(1)), vec3(...RING_TINT[1]), vec3(...RING_TINT[2]))).mul(n % KEPT_SEATS === 0 ? vec3(1) : vec3(1.35, 0.95, 0.55));
            L.addAssign(c.xyz.mul(mix(vec3(1), tint, now.w)).mul(T));
            D.addAssign(t.mul(h).mul(T));
            M.addAssign(share.mul(h).mul(T));
            cover.addAssign(h.mul(eye.w));
            past.addAssign(t.mul(h).mul(eye.w));
            T.mulAssign(c.w);
          };
          if (near) {
            const lag = row(base + 2).toVar(`swgDomeLag${tag}`);
            const guess = row(base + KEPT_LAY_GUESS).toVar(`swgDomeGuess${tag}`);
            const patch = row(base + KEPT_LAY_PATCHES).toVar(`swgDomePatch${tag}`);
            // Where in the sheet a place seen from the set's own stands; the third nought where that is off the dome's square.
            const at = vec3(0).toVar(`swgDomeAt${tag}`);
            const find = (E: Any, t: Any): void => {
              const p = vec3(E.add(dir.mul(t))).toVar();
              const o = keptDomeDotOf(O, p.x, p.y, p.z, float(0), { u: null, v: null } as Any);
              const y0 = floor(patch.x.div(8192)).toVar();
              const x = patch.z.add(o.u).div(patch.y).toVar();
              const y = patch.z.sub(o.v).div(patch.y).toVar();
              at.assign(vec3(x.add(patch.x.sub(y0.mul(8192))), y.add(y0), select(min(x, y).greaterThanEqual(0).and(max(x, y).lessThanEqual(patch.w)), float(1), float(0))));
            };
            const read = (pic: Any): Any => vec4(pic.sample(at.xy.div(vec2(wide, high))).level(0));
            // The eye as the dome's clouds have it, which go up with all of the climb; and between which two distances the look has any of them: their lowest foot and their highest top,
            // and no farther than the dome goes along the ground.
            const from = vec3(eye.x, eye.y.sub(guess.w), eye.z).toVar(`swgDomeFrom${tag}`);
            const up = select(abs(dir.y).lessThan(1e-4), select(dir.y.lessThan(0), float(-1e-4), float(1e-4)), dir.y);
            const foot = guess.y.sub(from.y).div(up).toVar(`swgDomeFoot${tag}`);
            const top = guess.z.sub(from.y).div(up).toVar(`swgDomeTop${tag}`);
            const lo = max(max(min(foot, top), guess.x.sub(sqrt(dot(from, from)))), 30).toVar(`swgDomeLo${tag}`);
            const hi = min(max(foot, top), keptMeetOf(O, from.x, from.y, from.z, dir.x, dir.y, dir.z, float(NEAR_DOME), float(0))).toVar(`swgDomeHi${tag}`);
            If(hi.greaterThan(lo), () => {
              const E = vec3(from).toVar(`swgDomeE${tag}`);
              const t = float(lo).toVar(`swgDomeT${tag}`);
              const share = float(0).toVar(`swgDomeShare${tag}`);
              // (How far off the last cloud a dot told of stands, under nought while none has; and whether the look has passed behind it.)
              const met = float(-1).toVar(`swgDomeMet${tag}`);
              const behindIt = float(0).toVar(`swgDomeBy${tag}`);
              const on = pow(hi.div(lo), 1 / (KEPT_OUT - 1)).toVar(`swgDomeOn${tag}`);
              const tell = (): void => {
                const hides = float(1).sub(read(picL).w).toVar();
                If(at.z.greaterThan(0.5).and(hides.greaterThan(KEPT_THIN)), () => {
                  const d = read(picD).div(hides).toVar();
                  share.assign(clamp(d.z, 0, 1));
                  met.assign(d.x.mul(1000));
                });
              };
              for (let k = 0; k < KEPT_OUT; k++) {
                If(behindIt.lessThan(0.5), () => {
                  find(from, t);
                  tell();
                  const p = vec3(from.add(dir.mul(t))).toVar();
                  If(met.greaterThan(0).and(dot(p, p).greaterThanEqual(met.mul(met))), () => {
                    behindIt.assign(1);
                  }).Else(() => {
                    t.mulAssign(on);
                  });
                });
              }
              If(met.greaterThan(0), () => {
                for (let k = 0; k < KEPT_READS; k++) {
                  const blown = now.xy.sub(mix(lag.xy, lag.zw, 0.5));
                  E.assign(vec3(from.x.sub(blown.x.mul(share)), from.y.add(now.z.add(guess.w).mul(share)), from.z.sub(blown.y.mul(share))));
                  t.assign(keptMeetOf(O, E.x, E.y, E.z, dir.x, dir.y, dir.z, met, float(1)));
                  find(E, t);
                  if (k + 1 < KEPT_READS) tell();
                }
                const c = vec4(select(at.z.greaterThan(0.5), read(picL), vec4(0, 0, 0, 1))).toVar(`swgDomeC${tag}`);
                const h = float(1).sub(c.w).toVar(`swgDomeH${tag}`);
                add(int(0), c, h, t, share);
              });
            });
          }
          Loop({ start: int(near ? 1 : 0), end: int(KEPT_RINGS), type: 'int', condition: '<', name: `kr${tag}` }, (ix: Any) => {
            const r = ix[`kr${tag}`];
            const lag = row(r.add(base + 2)).toVar(`swgLayLag${tag}`);
            const guess = row(r.add(base + KEPT_LAY_GUESS)).toVar(`swgLayGuess${tag}`);
            // Where in the sheet a place seen from the set's own stands, in the patch of its ring and its fifteen degrees; the third nought where that reaches neither so high nor so low.
            const at = vec3(0).toVar(`swgLayAt${tag}`);
            const round = float(0).toVar(`swgLayRound${tag}`);
            const find = (E: Any, t: Any): void => {
              const p = vec3(E.add(dir.mul(t))).toVar();
              const o = keptRingDotOf(O, p.x, p.y, p.z, float(0), { u: null, v: null } as Any);
              round.assign(o.u.add(Math.PI));
              const k = clamp(floor(round.div(SECTOR)), 0, KEPT_SECTORS - 1).toVar();
              const patch = row(r.mul(KEPT_SECTORS).add(int(k)).add(base + KEPT_LAY_PATCHES)).toVar();
              const y0 = floor(patch.x.div(8192)).toVar();
              const y = patch.z.sub(o.v).div(patch.y).toVar();
              at.assign(vec3(round.sub(k.mul(SECTOR)).div(patch.y).add(patch.x.sub(y0.mul(8192))), y.add(y0), select(y.greaterThanEqual(0).and(y.lessThanEqual(patch.w)), float(1), float(0))));
            };
            const read = (pic: Any): Any => vec4(pic.sample(at.xy.div(vec2(wide, high))).level(0));
            const t = float(keptMeetOf(O, eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, guess.x, float(0))).toVar(`swgLayT0${tag}`);
            const E = vec3(eye.xyz).toVar(`swgLayE${tag}`);
            const share = float(0).toVar(`swgLayShare${tag}`);
            const again = float(1).toVar(`swgLayAgain${tag}`);
            for (let k = 0; k < KEPT_READS; k++) {
              find(E, t);
              const hides = float(1).sub(read(picL).w).toVar();
              If(at.z.greaterThan(0.5).and(hides.greaterThan(KEPT_THIN)), () => {
                const d = read(picD).div(hides).toVar();
                share.assign(clamp(d.z, 0, 1));
                const blown = now.xy.sub(mix(lag.xy, lag.zw, clamp(round.div(TAU), 0, 1)));
                E.assign(vec3(eye.x.sub(blown.x.mul(share)), eye.y.add(now.z.mul(share)), eye.z.sub(blown.y.mul(share))));
                t.assign(keptMeetOf(O, E.x, E.y, E.z, dir.x, dir.y, dir.z, d.x.mul(1000), float(1)));
                again.assign(0);
              }).Else(() => {
                // (Open sky there, and no cloud met before: the ring's nearer part, then its farther, and open sky where none of the three has one.)
                if (k + 1 < KEPT_READS) {
                  If(again.greaterThan(0.5), () => {
                    t.assign(keptMeetOf(O, eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, k === 0 ? guess.y : guess.z, float(0)));
                  });
                }
              });
            }
            find(E, t);
            const c = vec4(select(at.z.greaterThan(0.5), read(picL), vec4(0, 0, 0, 1))).toVar(`swgLayC${tag}`);
            const h = float(1).sub(c.w).toVar(`swgLayH${tag}`);
            add(r, c, h, t, share);
          });
          const w = eye.w.mul(behind).toVar(`swgLayW${tag}`);
          light.addAssign(L.mul(w.div(max(keptLightNode(float(n)), 1e-12))));
          hid.addAssign(float(1).sub(T).mul(eye.w));
          haze.addAssign(D.mul(w));
          middle.addAssign(M.mul(w));
        });
      };
      for (let k = KEPT_SHELVES - 1; k >= 0; k--) {
        const hid = float(0).toVar(`swgLayHid${k}`);
        for (let n = k * KEPT_SEATS; n < (k + 1) * KEPT_SEATS; n++) layOf(sheets[n], n, hid);
        hide.addAssign(hid.mul(behind));
        behind.mulAssign(max(float(1).sub(hid), 0));
      }
      const by = float(1).div(max(hide, 1e-9)).toVar('swgLayBy');
      const c = min(light.mul(storedOf()), vec3(PRE_FIXED.cap)).toVar('swgLayC');
      const vel = mix(row(VEL).xy, row(VEL).zw, clamp(middle.mul(by), 0, 1));
      const km = vec2(haze.mul(by), past.div(max(cover, 1e-9))).mul(0.001);
      RECORD_WRITE.element(int(tq.y.mul(QS.x).add(tq.x))).assign(uvec4(packHalf2x16(c.xy), packHalf2x16(vec2(c.z, float(1).sub(hide))), packHalf2x16(km), packHalf2x16(vel)));
    });
  })().computeKernel([8, 8, 1]);
}

/**
 * The sets' sheets, two half-float pictures each, one lot for the session (a chain made anew goes on with the sets that stand in them): the far shelf's two and then the near one's. A
 * texel each until pictures are asked for of them, and a texel again when they no longer are. What is drawn into them and when is `cloudKept.ts`' and the march's pass's.
 */
const SHEETS: readonly THREE.RenderTarget[] = Array.from({ length: SETS }, (_, n) => {
  const t = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false, samples: 0, count: 2 });
  t.textures.forEach((x, i) => void (x.name = `fx.gpu.clouds.kept${n}.${i}`));
  return t;
});
/** Whether the sheets are there, as large as the dials ask. */
export function keptSheetsStand(): boolean {
  const far = SHEETS[0];
  const near = SHEETS[KEPT_SEATS];
  return far.width === KEPT_SHEET[0] && far.height === KEPT_SHEET[1] && near.width === Math.max(1, KEPT_NEAR_SHEET[0]) && near.height === Math.max(1, KEPT_NEAR_SHEET[1]) && keptSheetFits();
}
/** The sheets made for the dials as they stand, on the card at once and black, and a record for `looks` looks. Never in a frame. */
export function keptSheetsOpen(renderer: Any, looks: number): void {
  keptSheetLay();
  keptRecordFor(looks);
  const auto = renderer.autoClear;
  const was = renderer.getRenderTarget();
  try {
    renderer.autoClear = true;
    SHEETS.forEach((t, n) => {
      const of = n < KEPT_SEATS ? KEPT_SHEET : KEPT_NEAR_SHEET;
      t.setSize(Math.max(1, of[0]), Math.max(1, of[1]));
      renderer.setRenderTarget(t);
      renderer.clear(true, false, false);
    });
  } finally {
    renderer.autoClear = auto;
    renderer.setRenderTarget(was);
  }
}
/** The record made for another number of looks, where there are sheets to lay. */
export function keptSheetsRecord(looks: number): void {
  if (SHEETS[0].width > 1) keptRecordFor(looks);
}
/** The sheets and the record let go of. */
export function keptSheetsShut(): void {
  for (const t of SHEETS) t.setSize(1, 1);
  keptRecordFor(0);
}

/** One pass's half of them: the laying, which reads that pass's scene, and the exposure's one thread; and the strips drawn. */
export class KeptShelf {
  landed = false;
  private readonly lay: Any;
  private readonly light: Any;
  private readonly size: [number, number, number] = [1, 1, 1];
  private moved = -1;
  private compiling: Promise<void> | null = null;

  constructor(s: KeptLaySources) {
    this.lay = keptLayCompute(SHEETS, s);
    this.light = keptLightCompute();
    markCloudComputes([this.lay], 'kept-lay');
    markCloudComputes([this.light], 'kept-light');
  }
  /** Its programs made off the frame, once; answers their landing. (A refused one is the census's to tell.) */
  compile(renderer: Any): Promise<void> {
    this.compiling ??= Promise.resolve(renderer.compileComputeAsync([this.lay, this.light]))
      .catch(() => {})
      .then(() => {
        this.landed = true;
      });
    return this.compiling;
  }
  /** The frame's numbers into the laying's vectors, then the record worked for `w` by `h` looks. Allocates nothing. */
  layOn(renderer: Any, w: number, h: number): void {
    const from = KEPT_LAY;
    const all = this.moved !== KEPT_LAID[1];
    this.moved = KEPT_LAID[1];
    for (let i = 0; i < KEPT_LAY_ALL; i++) {
      const k = i % KEPT_LAY_ROWS;
      if (!all && k > 1 && k !== KEPT_LAY_GUESS) continue;
      const v = LAY[i];
      const o = i * 4;
      v.x = from[o];
      v.y = from[o + 1];
      v.z = from[o + 2];
      v.w = from[o + 3];
    }
    LAY[SIZE].x = SHEETS[0].width;
    LAY[SIZE].y = SHEETS[0].height;
    LAY[SIZE].z = SHEETS[KEPT_SEATS].width;
    LAY[SIZE].w = SHEETS[KEPT_SEATS].height;
    const v = LAY[VEL];
    const sc = CLOUD_SCALE[0];
    v.x = KEPT_IN[IN_LOW + 2] / sc;
    v.y = KEPT_IN[IN_LOW + 3] / sc;
    v.z = KEPT_IN[IN_MID + 2] / sc;
    v.w = KEPT_IN[IN_MID + 3] / sc;
    this.size[0] = (w + 7) >> 3;
    this.size[1] = (h + 7) >> 3;
    renderer.compute(this.lay, this.size);
  }
  /** The strip asked for (`KEPT_PIECE`) drawn by a kept picture's program (`mesh`) into its place in its sheet; a set's first keeps the exposure of this moment for all of it. Allocates nothing. */
  draw(renderer: Any, mesh: THREE.Mesh, camera: THREE.Camera): void {
    const P = KEPT_PIECE;
    const U = KEPT_U;
    U.eye.x = P[11];
    U.eye.y = P[12];
    U.eye.z = P[13];
    U.eye.w = 0;
    U.pic.x = P[28];
    U.pic.y = P[9];
    U.pic.z = P[7];
    U.pic.w = P[8];
    U.walk.x = P[14];
    U.walk.y = P[15];
    U.walk.z = P[16];
    U.walk.w = 0.5;
    U.set.x = P[22] * KEPT_SEATS + P[1];
    U.set.y = P[20];
    U.set.z = P[5];
    U.set.w = P[6];
    U.grow.x = P[17];
    U.grow.y = P[18];
    U.grow.z = P[19];
    U.grow.w = P[23];
    U.cut.x = P[24];
    U.cut.y = P[25];
    U.cut.z = P[26];
    U.cut.w = P[27];
    if (P[2] > 0.5) renderer.compute(this.light);
    const into = SHEETS[U.set.x | 0];
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    into.scissorTest = true;
    try {
      const v = into.viewport;
      const c = into.scissor;
      v.x = c.x = P[3];
      v.y = c.y = P[4];
      v.z = c.z = P[5];
      v.w = c.w = P[6];
      renderer.setRenderTarget(into);
      renderer.render(mesh, camera);
    } finally {
      renderer.autoClear = auto;
      into.scissorTest = false;
    }
    keptPieceDrawn();
  }
  dispose(): void {
    this.landed = false;
    this.lay.dispose?.();
    this.light.dispose?.();
  }
}
