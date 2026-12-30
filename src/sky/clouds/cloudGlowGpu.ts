// What the card makes of `CLOUD_GLOW`: the light of engines and bolts on a cloud and in it, a ship's shade on it, and the glow of a flash
// inside a storm. All of it is laid on in the clouds' composite, once a pixel and from this frame's places, never in the march: the march
// draws a sixteenth of its pixels a frame and takes the rest from the frames before, and a bolt crosses the screen in a few of them.
//
// What the composite knows of the cloud on a pixel's ray is two numbers: how much gets through it, and how far off it is on the average. That average is all of a
// ray's clouds together: at the edge of one cloud it slides over to the next, and in between it lies in clear air where neither is. So nothing that lies in the
// clouds is worked at that one place, or it steps and shines in thin lines wherever the place leaps. It is summed along the ray through the cloud the light bake
// holds, once for each column of a small grid laid over the view (`GLOW_GRID`, `cloudGlowGrid.ts`), and a pixel reads that grid at its own place and its own ray's end.
//
//   - **a flash** (`flashOnOf`): a ball of light in the storm;
//   - **a light** (engines, a bolt): one over the distance squared, no nearer than the light's own size, more of it the way it shines, nought at its reach;
//     both are less behind the thick of the cloud between them and the place they light;
//   - **a ship's shade** (`shadeOnOf`), which is a pixel's own: read from the ship's outline as the light sees it (`shipOutline.ts`), its edge as soft as the sun's own width makes it that
//     far behind the ship; it takes away sunlight and nothing else.
//
// While the bake cannot say where there is cloud (`glowStands`: a second or two after a jump, or for good with its own slider off) there is no grid, and no light and no flash in the
// clouds: they come in softly once it can. How much cloud stands before a flash is what it is held back by, and guessed at it would white out a whole night's sky.
//
// The composite with these in it is a twin of the one without (`compositeGraph`'s `glow`), drawn only while `CLOUD_GLOW.wanted` holds, so a
// sky with nothing near a cloud is drawn by the program it always was. The functions are written over operations, so the card's program and
// the node tests are the same lines.

import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { storedOf } from '../../core/gpu/gpuChain.ts';
import { eyeGlowNode } from '../exposure/eyeBuffer.ts';
import type { SheetOps } from './cirrusSheet.ts';
import { CLOUD_GLOW, GLOW_LIGHTS, GLOW_SHIPS, GLOW_TUNE, LIGHT_FLOATS, OUTLINE, SHAPE_FLOATS, glowWanted } from './cloudGlow.ts';
import { ASK_FLOATS, CUT, CUT_ASKS, CUT_NOW, cutView, sliceAtOf } from './cloudGlowCut.ts';
import { cloudSunNode } from './cloudSunGpu.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { If, Loop, clamp, exp, float, int, max, min, normalize, renderGroup, select, texture, uniform, uniformArray, vec2, vec3, vec4 } = TSL as Any;

// ---------------------------------------------------------------- the rules, over operations

/** What the rules hold for good: none of it is a slider, each says why it is what it is. */
export const GLOW_FIXED = {
  /** The least cloud the grid is taken to hold on a ray, as a share of what the trace has there hidden: so little, and its light is no longer raised to the trace's cover. */
  least: 0.15,
  /** How much of the view the cloud behind all the light has to cover before what the trace hides beyond the bake is put to that cloud: a little, or a stray wisp would take it. */
  behind: 0.1,
  /** A shade's edge even at the ship's own skin, metres: a cloud has no surface to draw a line on. (A great ship's is softer by its picture's own grain, two parts in a hundred of its length: light wanders some way in a cloud.) */
  shadeEdge: 1,
  /** How far behind the middle of a ship its shade is whole, texels of its picture: nought at its middle, so a cloud it lies in the midst of has no shade before it. */
  shadeWhole: 8,
  /** How far past the ball round a ship its picture is still read, texels: what the rounded reading of it (`roundTapsOf`) and its own grain spread it by. */
  shadePast: 4,
  /** How much of the sun has to reach a place through the clouds over it for a ship's shade there to be whole. */
  shadeSun: 0.3,
  /** How the ball of a flash falls from its middle to its edge: the power of (1 - d/r). */
  flashFall: 2.2,
  /** What a flash is at the foot of its storm, against its top, and how far up the storm, as a share of it, it is as strong as at the top. */
  flashFoot: 0.35,
  flashWhole: 0.7,
  /** A flash's ball is drawn half as long again one way, and that way leans out of the level by a third at the most: a round ball is seen for what it is. */
  flashLong: 1.5,
  flashLean: 0.35,
  /** How much of a flash, or of a light in a cloud, each depth of cloud before it holds back: droplets throw nearly all light onward, so a depth takes a ninth of what a wall would. */
  cloudHeld: 0.11,
  /** How long the light in the clouds takes to come in once the bake can say where there is cloud, seconds. */
  comesIn: 0.4,
} as const;

/**
 * The grid of the view (`cloudGlowGrid.ts`): how many columns it has across the picture and up it; how each is cut into slices from the eye outward is `cloudGlowCut.ts`'. The columns are
 * some fifteen pixels wide on the widest screens, and a cell of the bake or less at any distance the bake's near grid reaches, so nothing in the bake falls between two of them.
 */
export const GLOW_GRID = {
  across: 256,
  up: 112,
  /** How much of a column's own width a small light is as wide as at the least, so that it does not come and go between two columns. */
  soft: 0.35,
  /** What clear air counts as, a metre of it: so little that it lights nothing, and enough that a ray past the edge of the bake's cloud has the light it would have there, for the trace's cloud to be lit by. */
  air: 1e-7,
  /** The most a place of it holds: a half float's largest, nearly. */
  most: 60000,
  /** How little may still get through before the rest of a column is left. */
  least: 1e-5,
} as const;

/** The picture of a flash's ball: its cells along the way it is long, up it, and across it, how many places are asked on the way from each to the flash, and how far over and under the storm it goes, metres. */
export const GLOW_BALL = { across: 64, up: 24, deep: 48, looks: 16, over: 300 } as const;

/** Where a cubic B-spline has its two filtered taps, and the second one's share. */
export interface RoundTaps<N> {
  first: N;
  second: N;
  share: N;
}
/**
 * A place `a` among cells at whole numbers, read by a cubic B-spline: two filtered taps a way instead of one. What is read so has no corner and no step where the cells have one,
 * for as much softness as two thirds of a cell. (The light in the clouds is read by it twice over: from the bake's wide cells, and from the columns of the grid.)
 */
export function roundTapsOf<N>(o: SheetOps<N>, a: N): RoundTaps<N> {
  const i = o.keep(o.floor(a));
  const f = o.keep(o.sub(a, i));
  const l = o.keep(o.sub(o.k(1), f));
  const w0 = o.keep(o.mul(o.mul(l, o.mul(l, l)), o.k(1 / 6)));
  const w1 = o.sub(o.k(2 / 3), o.mul(o.mul(f, f), o.sub(o.k(1), o.mul(f, o.k(0.5)))));
  const w3 = o.mul(o.mul(f, o.mul(f, f)), o.k(1 / 6));
  const before = o.keep(o.add(w0, w1));
  const share = o.keep(o.sub(o.k(1), before));
  return { first: o.keep(o.sub(o.add(i, o.div(w1, before)), o.k(1))), second: o.keep(o.add(o.add(i, o.div(w3, share)), o.k(1))), share };
}

/** A light's two ends as the rules read them (`CLOUD_GLOW`'s row from this frame's eye): a point's are one place twice. */
export interface GlowLine<N> {
  ax: N; ay: N; az: N;
  bx: N; by: N; bz: N;
}
/** Where a light stands against a ray from the eye: its place `q` nearest the ray, how far along the ray that is, how far off it (squared), how far (squared) from what of the ray lies before the eye, and how long the light is. */
export interface GlowNear<N> {
  qx: N; qy: N; qz: N;
  at: N;
  off2: N;
  near2: N;
  long: N;
}
export function nearOf<N>(o: SheetOps<N>, dx: N, dy: N, dz: N, L: GlowLine<N>): GlowNear<N> {
  const dot = (ax: N, ay: N, az: N, bx: N, by: N, bz: N): N => o.add(o.add(o.mul(ax, bx), o.mul(ay, by)), o.mul(az, bz));
  const ex = o.sub(L.bx, L.ax);
  const ey = o.sub(L.by, L.ay);
  const ez = o.sub(L.bz, L.az);
  const ed = dot(ex, ey, ez, dx, dy, dz);
  const ee = dot(ex, ey, ez, ex, ey, ez);
  // The line's own place nearest the ray (a point's, its one place).
  const across = o.sub(o.mul(dot(L.ax, L.ay, L.az, dx, dy, dz), ed), dot(L.ax, L.ay, L.az, ex, ey, ez));
  const k = o.keep(o.clamp01(o.div(across, o.max(o.sub(ee, o.mul(ed, ed)), o.k(1e-3)))));
  const qx = o.keep(o.add(L.ax, o.mul(ex, k)));
  const qy = o.keep(o.add(L.ay, o.mul(ey, k)));
  const qz = o.keep(o.add(L.az, o.mul(ez, k)));
  const at = o.keep(dot(qx, qy, qz, dx, dy, dz));
  const off2 = o.keep(o.max(o.sub(dot(qx, qy, qz, qx, qy, qz), o.mul(at, at)), o.k(0)));
  const by = o.keep(o.min(at, o.k(0)));
  return { qx, qy, qz, at, off2, near2: o.keep(o.add(off2, o.mul(by, by))), long: o.sqrt(ee) };
}

/** A ship as the rules read it (`CLOUD_GLOW`'s row from this frame's eye). */
export interface GlowShape<N> {
  cx: N; cy: N; cz: N; dark: N;
  ux: N; uy: N; uz: N; texel: N;
  vx: N; vy: N; vz: N; fast: N;
}

/**
 * How much of the sunlight on a place a ship takes, nought to one. `lx, ly, lz` is the way toward the light, `wide` how much wider its edge grows for each metre behind the ship (the sun's
 * half width); `read` is one filtered read of the ship's pictures, at a place across and up them. The two of them whose softness lies either side of the one asked for are read, each by a
 * rounded rule (`roundTapsOf`, four reads), and mixed so that the spread of the two together is that one: so the edge has no step, no texel shows in it, and it widens evenly. Past the
 * softest picture the shade only thins.
 *
 * What is lost of the light goes with how much of the sun is hidden, a little fast at first (`fast`): that is how a small ship's shade is seen at all. For a great ship, whose shade is whole
 * long before the sun is, it would put the edge a good way outside the ship's own outline and make it hard, so it is held to a small ship's.
 *
 * `from` is how far behind the ship its shade is whole, metres, and from a quarter of that inward there is none (`GLOW_TUNE.shadeFrom`).
 */
export function shadeOnOf<N>(o: SheetOps<N>, px: N, py: N, pz: N, lx: N, ly: N, lz: N, wide: N, from: N, S: GlowShape<N>, read: (x: N, y: N) => N): N {
  const K = OUTLINE;
  const qx = o.keep(o.sub(px, S.cx));
  const qy = o.keep(o.sub(py, S.cy));
  const qz = o.keep(o.sub(pz, S.cz));
  const behind = o.keep(o.max(o.sub(o.k(0), o.add(o.add(o.mul(qx, lx), o.mul(qy, ly)), o.mul(qz, lz))), o.k(0)));
  const edge = o.add(o.k(GLOW_FIXED.shadeEdge), o.mul(behind, wide));
  // (An even disc's spread is half its half width.)
  const spread = o.keep(o.div(o.mul(edge, o.k(0.5)), S.texel));
  const over = o.keep(o.max(o.mul(o.add(o.mul(spread, spread), o.k(K.less)), o.k(1 / K.soft)), o.k(1)));
  const level = o.keep(o.min(o.floor(o.mul(o.log2(over), o.k(0.5))), o.k(K.levels - 2)));
  const size = o.keep(o.exp2(o.sub(o.k(0), level)));
  const x = o.keep(o.add(o.add(o.mul(qx, S.ux), o.mul(qy, S.uy)), o.mul(qz, S.uz)));
  const y = o.keep(o.add(o.add(o.mul(qx, S.vx), o.mul(qy, S.vy)), o.mul(qz, S.vz)));
  const picture = (l: N, by: N): N => {
    const half = o.keep(o.add(o.mul(by, o.k(K.core / 2)), o.k(K.rim / 2)));
    // (Held inside the rim, where there is nothing.)
    const held = (a: N): N => o.keep(o.max(o.min(o.sub(o.add(o.mul(a, by), half), o.k(0.5)), o.sub(o.mul(half, o.k(2)), o.k(2))), o.k(1)));
    const [a, b] = [roundTapsOf(o, held(x)), roundTapsOf(o, held(y))];
    const from = o.keep(o.add(o.add(o.mul(o.sub(o.k(1), by), o.k(2 * K.core)), o.mul(l, o.k(K.rim))), o.k(0.5)));
    const [x0, x1, y0, y1] = [o.keep(o.add(a.first, from)), o.keep(o.add(a.second, from)), o.keep(o.add(b.first, o.k(0.5))), o.keep(o.add(b.second, o.k(0.5)))];
    return o.mix(o.mix(read(x0, y0), read(x1, y0), a.share), o.mix(read(x0, y1), read(x1, y1), a.share), b.share);
  };
  const share = o.clamp01(o.mul(o.sub(o.mul(over, o.mul(size, size)), o.k(1)), o.k(1 / 3)));
  const hidden = o.mul(o.mix(picture(level, size), picture(o.add(level, o.k(1)), o.mul(size, o.k(0.5))), share), o.min(o.div(o.k(4 ** (K.levels - 1)), over), o.k(1)));
  // (Nothing before the ship, toward the light, nor in the cloud the ship itself is in.)
  const past = o.smoothstep(o.mul(from, o.k(0.25)), o.max(from, o.k(1e-3)), behind);
  return o.mul(o.mul(o.mul(S.dark, o.sub(o.k(1), o.exp(o.mul(o.sub(o.k(0), S.fast), hidden)))), o.clamp01(o.div(behind, o.mul(S.texel, o.k(GLOW_FIXED.shadeWhole))))), past);
}

/** A flash as the rules read it: its middle and one over its radius, the way it is stretched and one over how far, less one, and the foot and head of its storm. */
export interface GlowFlash<N> {
  cx: N; cy: N; cz: N; in: N;
  ax: N; ay: N; az: N; along: N;
  foot: N; head: N;
}

/** How bright a flash is at a place, against its middle, with no cloud between them: the ball, stretched, stronger higher up. */
export function flashOnOf<N>(o: SheetOps<N>, px: N, py: N, pz: N, F: GlowFlash<N>): N {
  const qx = o.sub(px, F.cx);
  const qy = o.sub(py, F.cy);
  const qz = o.sub(pz, F.cz);
  const l = o.add(o.add(o.mul(qx, F.ax), o.mul(qy, F.ay)), o.mul(qz, F.az));
  const d2 = o.add(o.add(o.add(o.mul(qx, qx), o.mul(qy, qy)), o.mul(qz, qz)), o.mul(o.mul(l, l), F.along));
  const left = o.clamp01(o.sub(o.k(1), o.mul(o.sqrt(o.max(d2, o.k(0))), F.in)));
  const up = o.clamp01(o.div(o.sub(py, F.foot), o.max(o.sub(F.head, F.foot), o.k(1))));
  return o.mul(o.pow(left, o.k(GLOW_FIXED.flashFall)), o.mix(o.k(GLOW_FIXED.flashFoot), o.k(1), o.smoothstep(o.k(0), o.k(GLOW_FIXED.flashWhole), up)));
}

/** A place. */
interface Place<N> {
  x: N;
  y: N;
  z: N;
}
/** The level way a flash's ball is long, a unit way. */
function ballWay<N>(o: SheetOps<N>, F: GlowFlash<N>): { x: N; z: N } {
  const by = o.keep(o.div(o.k(1), o.sqrt(o.max(o.add(o.mul(F.ax, F.ax), o.mul(F.az, F.az)), o.k(1e-4)))));
  return { x: o.mul(F.ax, by), z: o.mul(F.az, by) };
}
/** The place of a cell of the ball's picture, from the camera, by its shares along the picture's three sides: round the flash, as wide as the ball is, and as high as the storm and a little. */
export function ballPlaceOf<N>(o: SheetOps<N>, u: N, v: N, w: N, F: GlowFlash<N>): Place<N> {
  const W = ballWay(o, F);
  const side = (x: N, by: number): N => o.keep(o.div(o.mul(o.sub(o.mul(x, o.k(2)), o.k(1)), o.k(by)), F.in));
  const l = side(u, GLOW_FIXED.flashLong);
  const c = side(w, 1);
  const y = o.mix(o.sub(F.foot, o.k(GLOW_BALL.over)), o.add(F.head, o.k(GLOW_BALL.over)), v);
  return { x: o.add(F.cx, o.sub(o.mul(W.x, l), o.mul(W.z, c))), y, z: o.add(F.cz, o.add(o.mul(W.z, l), o.mul(W.x, c))) };
}
/** And back: a place's shares along the picture's three sides. */
export function ballAtOf<N>(o: SheetOps<N>, px: N, py: N, pz: N, F: GlowFlash<N>): Place<N> {
  const W = ballWay(o, F);
  const qx = o.keep(o.sub(px, F.cx));
  const qz = o.keep(o.sub(pz, F.cz));
  const share = (d: N, by: number): N => o.add(o.k(0.5), o.mul(o.mul(d, F.in), o.k(0.5 / by)));
  const under = o.sub(F.foot, o.k(GLOW_BALL.over));
  return {
    x: share(o.add(o.mul(qx, W.x), o.mul(qz, W.z)), GLOW_FIXED.flashLong),
    y: o.div(o.sub(py, under), o.sub(o.add(F.head, o.k(GLOW_BALL.over)), under)),
    z: share(o.sub(o.mul(qz, W.x), o.mul(qx, W.z)), 1),
  };
}

// ---------------------------------------------------------------- the frame's numbers

const fours = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4(0.5, 0.5, 0.5, 0.5));
/** Fours a light, the flash and a shape take. */
const LIGHT_VECS = 4;
const FLASH_VECS = 4;
const SHAPE_VECS = 3;

export const GLOW_U = {
  /** (the lights, whether a flash stands, the shapes, 0). */
  count: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
  /** (how many slices the grid has this frame, how much a shade's edge widens a metre, how far the light in the clouds has come in: nought with no grid, how many slices out the farthest lit place lies). */
  how: new THREE.Vector4(0.5, 0.5, 0, 0.5),
  /** The clouds' light's way, as the ships are seen along it, and (the fourth number) how far behind a ship its shade is whole, metres. */
  way: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
  lights: fours(GLOW_LIGHTS * LIGHT_VECS),
  flash: fours(FLASH_VECS),
  shapes: fours(GLOW_SHIPS * SHAPE_VECS),
  /** Where each slice of the grid begins and ends, metres from the eye (`cloudGlowCut.ts`), and two places free. */
  cut: fours(CUT.most),
};

/** The camera's place the frame is written for, the clouds' light's way (a unit way), the light's half width as an angle and the frame's own seconds: written before `writeGlow`. */
export const GLOW_IN = new Float64Array([0.5, 0.5, 0.5, 0, 1, 0, 0.5, 0.5]);

/**
 * The frame's rows onto the card, moved from the eye they were measured from to this one, and the grid's slices cut by them. Nothing is made; where nothing stands nothing is written.
 */
export function writeGlow(): void {
  const G = CLOUD_GLOW;
  if (!glowWanted()) return;
  const I = GLOW_IN;
  const U = GLOW_U;
  const K = GLOW_FIXED;
  const ex = G.eye[0] - I[0];
  const ey = G.eye[1] - I[1];
  const ez = G.eye[2] - I[2];
  const A = CUT_ASKS.rows;
  CUT_ASKS.count = 0;
  let n = 0;
  for (let i = 0; i < G.lights; i++) {
    const k = i * LIGHT_FLOATS;
    const d = G.light;
    if (!(d[k + 11] > 0)) continue;
    const a = U.lights[n * LIGHT_VECS];
    a.x = d[k] + ex;
    a.y = d[k + 1] + ey;
    a.z = d[k + 2] + ez;
    a.w = d[k + 3];
    const b = U.lights[n * LIGHT_VECS + 1];
    b.x = d[k + 4] + ex;
    b.y = d[k + 5] + ey;
    b.z = d[k + 6] + ez;
    b.w = d[k + 7];
    const c = U.lights[n * LIGHT_VECS + 2];
    c.x = d[k + 8] * d[k + 11];
    c.y = d[k + 9] * d[k + 11];
    c.z = d[k + 10] * d[k + 11];
    // The cone from the eye that holds all the light reaches, for the card to leave a pixel by: its sum of the two ends along the ray is under
    // this for every ray outside it. An eye within the light's reach has it on every side.
    const mx = a.x + b.x;
    const my = a.y + b.y;
    const mz = a.z + b.z;
    const lx = b.x - a.x;
    const ly = b.y - a.y;
    const lz = b.z - a.z;
    const all = 2 * b.w + Math.sqrt(lx * lx + ly * ly + lz * lz);
    const from2 = mx * mx + my * my + mz * mz;
    const past = from2 - all * all;
    c.w = past > 0 ? 0.999 * Math.sqrt(past) : -1e9;
    const q = CUT_ASKS.count++ * ASK_FLOATS;
    A[q] = 0.5 * Math.sqrt(from2);
    A[q + 1] = 0.5 * all;
    A[q + 2] = CUT.light + CUT.lightReach * b.w + CUT.lightOff * A[q];
    A[q + 3] = CUT.lightGrows;
    const w = U.lights[n * LIGHT_VECS + 3];
    w.x = d[k + 12];
    w.y = d[k + 13];
    w.z = d[k + 14];
    w.w = d[k + 15];
    n++;
  }
  U.count.x = n;
  const fx = G.flashEye[0] - I[0];
  const fy = G.flashEye[1] - I[1];
  const fz = G.flashEye[2] - I[2];
  U.count.y = 0;
  const d = G.flash;
  if (G.flashes > 0 && d[7] > 0 && d[3] > 0) {
    const m = U.flash[0];
    m.x = d[0] + fx;
    m.y = d[1] + fy;
    m.z = d[2] + fz;
    m.w = 1 / d[3];
    const q = CUT_ASKS.count++ * ASK_FLOATS;
    A[q] = Math.sqrt(m.x * m.x + m.y * m.y + m.z * m.z);
    A[q + 1] = K.flashLong * d[3];
    A[q + 2] = Math.min(CUT.flashMost, Math.max(CUT.flashLeast, CUT.flash * d[3]));
    A[q + 3] = 0;
    // (Its strength is its middle's: what `flashOnOf` takes there for the height is given back.)
    let up = (d[1] - d[9]) / Math.max(d[10] - d[9], 1) / K.flashWhole;
    up = Math.min(1, Math.max(0, up));
    const whole = d[7] / (K.flashFoot + (1 - K.flashFoot) * up * up * (3 - 2 * up));
    const c = U.flash[1];
    c.x = d[4] * whole;
    c.y = d[5] * whole;
    c.z = d[6] * whole;
    c.w = 0;
    // Its own number says which way it is long: once round the level as that goes from nought to one, and up and down six times (37 is about 6 turns), so no
    // two of a storm's flashes lie alike.
    const own = d[8];
    const turn = own * 2 * Math.PI;
    const lean = K.flashLean * Math.sin(own * 37);
    const level = Math.sqrt(1 - lean * lean);
    const s = U.flash[2];
    s.x = Math.sin(turn) * level;
    s.y = lean;
    s.z = Math.cos(turn) * level;
    s.w = 1 / (K.flashLong * K.flashLong) - 1;
    const h = U.flash[3];
    h.x = d[9] + fy;
    h.y = d[10] + fy;
    h.z = 0;
    h.w = 0;
    U.count.y = 1;
  }
  // The grid's slices, by all of those: none where only a ship's shade stands, which needs no grid.
  if (CUT_ASKS.count > 0) {
    cutView();
    const B = CUT_NOW.begins;
    for (let i = 0; i < CUT_NOW.slices; i++) {
      const v = U.cut[i];
      v.x = B[i];
      v.y = B[i + 1];
    }
    U.how.x = CUT_NOW.slices;
    U.how.w = CUT_NOW.litAt;
  }
  U.way.x = I[3];
  U.way.y = I[4];
  U.way.z = I[5];
  U.way.w = GLOW_TUNE.shadeFrom;
  // (A ship keeps its own number, which is its pictures' too.)
  for (let i = 0; i < G.shapes; i++) {
    const k = i * SHAPE_FLOATS;
    const d = G.shape;
    const m = U.shapes[i * SHAPE_VECS];
    m.x = d[k] + ex;
    m.y = d[k + 1] + ey;
    m.z = d[k + 2] + ez;
    m.w = d[k + 10];
    const a = U.shapes[i * SHAPE_VECS + 1];
    a.x = d[k + 3];
    a.y = d[k + 4];
    a.z = d[k + 5];
    a.w = d[k + 9];
    const b = U.shapes[i * SHAPE_VECS + 2];
    b.x = d[k + 6];
    b.y = d[k + 7];
    b.z = d[k + 8];
    b.w = d[k + 11];
  }
  U.count.z = G.shapes;
  U.count.w = 0;
  U.how.y = I[6] * GLOW_TUNE.shadeSoft;
}

/**
 * Whether the bake can say this frame where there is cloud (`whole`): the light in the clouds comes in over `comesIn` once it can, and is gone at once where it cannot, for what would be read
 * then is another place's cloud. Asked in every frame the clouds are drawn, after the bake's own share of it.
 */
export function glowStands(whole: boolean): void {
  const how = GLOW_U.how;
  if (!whole) how.z = 0;
  else if (how.z < 1) how.z = Math.min(1, how.z + GLOW_IN[7] / GLOW_FIXED.comesIn);
}

// ---------------------------------------------------------------- the graph

/** The frame's rows as a program reads them: how many stand, and a four of one's row by its number. */
export interface GlowRowNodes {
  count: Any;
  light: (i: Any, k: number) => Any;
  flash: (k: number) => Any;
  shape: (i: Any, k: number) => Any;
  /** Where slice `i` of the grid begins and ends. */
  slice: (i: Any) => { from: Any; to: Any };
}
/** Those, for one program, by its way of making a uniform. */
export function glowRowNodes(g: (v: unknown) => Any): GlowRowNodes {
  // (One list for all four: each list is a buffer of its own, and a program has room for twelve.)
  const ROWS = uniformArray([...GLOW_U.lights, ...GLOW_U.flash, ...GLOW_U.shapes, ...GLOW_U.cut] as never, 'vec4').setGroup(renderGroup);
  const [FLASH_AT, SHAPE_AT, CUT_AT] = [GLOW_LIGHTS * LIGHT_VECS, GLOW_LIGHTS * LIGHT_VECS + FLASH_VECS, GLOW_LIGHTS * LIGHT_VECS + FLASH_VECS + GLOW_SHIPS * SHAPE_VECS];
  return {
    count: g(GLOW_U.count),
    light: (i, k) => vec4(ROWS.element(i.mul(LIGHT_VECS).add(k))),
    flash: (k) => vec4(ROWS.element(int(FLASH_AT + k))),
    shape: (i, k) => vec4(ROWS.element(i.mul(SHAPE_VECS).add(SHAPE_AT + k))),
    slice: (i) => {
      const v = vec4(ROWS.element(int(i).add(CUT_AT))).toVar();
      return { from: v.x, to: v.y };
    },
  };
}
/** Whether a ray `dir` from the eye comes within light `i`'s reach at all, by the cone that holds it (`writeGlow`): most rays come within none's, and read nothing more. */
export function coneMeets(rows: GlowRowNodes, i: Any, dir: Any): Any {
  const ends = rows.light(i, 0).xyz.add(rows.light(i, 1).xyz);
  return ends.x.mul(dir.x).add(ends.y.mul(dir.y)).add(ends.z.mul(dir.z)).greaterThan(rows.light(i, 2).w);
}

/**
 * The grid of the view as a program reads it (`cloudGlowGrid.ts`), at a place `at` of the picture (nought to one each way, as the grid was laid), and there `s` slices from the eye: rgb
 * the light the cloud as far as there sends back, w the share of the view that cloud covers. `round` is what is drawn; `one` is a single read, for whether there is anything there.
 */
export interface GlowGridNode {
  one: (at: Any, s: Any) => Any;
  round: (at: Any) => (s: Any) => Any;
}

/**
 * What the composite's twin and the grid's computes are handed by the march, whose they are: the operations over nodes; the light bake for one program,
 * asked for with that program's way of making a uniform: how much a metre of cloud at a place `q` from the camera, of world height `y`, takes from the light that crosses it (`round`:
 * read with no corner of a cell in it, for what the eye sees the outline of); the grid for one program; and the ships' pictures for one, read at a place of one ship's.
 */
export interface GlowSource {
  o: SheetOps<Any>;
  bake: (g: (v: unknown) => Any) => { at: (q: Any, y: Any) => Any; round: (q: Any, y: Any) => Any };
  grid: () => GlowGridNode;
  outline: () => (ship: Any) => (x: Any, y: Any) => Any;
}

/**
 * The cloud's own light at a pixel, `v.tr` (rgb its light, stored with the eye's opening in it; w what gets through it), with this frame's
 * lights and flash added and the ships' shade taken away, before the haze between it and the eye. `v.sky` is the sky's light on a cloud
 * (stored as `v.tr` is), which no shade takes. (A `Fn`'s own lines: called once, inside the composite's.)
 */
export function glowOver(s: GlowSource, v: { tr: Any; mean: Any; end: Any; ndc: Any; p1: Any; turn: Any; eyeY: Any; sky: Any }): Any {
  const o = s.o;
  const K = GLOW_FIXED;
  const g = (x: unknown): Any => uniform(x as never).setGroup(renderGroup);
  const HOW = g(GLOW_U.how);
  const WAY = g(GLOW_U.way);
  const rows = glowRowNodes(g);
  const COUNT = rows.count;
  const shape = rows.shape;
  const grid = s.grid();
  const out = vec3(v.tr.rgb).toVar('swgGlowOut');
  // Where there is no cloud on the ray there is nothing to light and nothing to shade.
  If(v.tr.w.lessThan(0.998), () => {
    const dir = normalize(v.turn.mul(vec3(v.ndc.x.mul(v.p1.x), v.ndc.y.mul(v.p1.y), -1))).toVar('swgGlowDir');
    const p = dir.mul(v.mean).toVar('swgGlowP');
    const hides = float(1).sub(v.tr.w).toVar('swgGlowHides');
    // ---- the ships' shade, first: it is the sun's light that is taken away, not the engines'
    // Nearly all of the screen is outside a shade, or before the ship, and is done with it by this: no edge lies farther out than the ball round the ship with twice the edge's own
    // width on it. (Asked row by row and in no loop: a row the program names outright costs the card a fraction of one a loop counts its way to.)
    const under = (i: Any): Any => {
      const m = shape(i, 0).toVar();
      const q = p.sub(m.xyz).toVar();
      const behind = q.x.mul(WAY.x).add(q.y.mul(WAY.y)).add(q.z.mul(WAY.z)).negate().toVar();
      const most = shape(i, 1).w.mul(OUTLINE.ball / 2 + GLOW_FIXED.shadePast).add(behind.mul(HOW.y).add(GLOW_FIXED.shadeEdge).mul(2)).toVar();
      return m.w.greaterThan(0).and(behind.greaterThan(0)).and(q.x.mul(q.x).add(q.y.mul(q.y)).add(q.z.mul(q.z)).sub(behind.mul(behind)).lessThan(most.mul(most)));
    };
    const shaded = float(0).toVar('swgGlowShaded');
    If(COUNT.z.greaterThan(0.5), () => {
      for (let i = 0; i < GLOW_SHIPS; i++) shaded.addAssign(select(COUNT.z.greaterThan(i).and(under(int(i))), float(1), float(0)));
    });
    If(shaded.greaterThan(0.5), () => {
      const dark = float(0).toVar('swgGlowDark');
      const outline = s.outline();
      Loop({ start: int(0), end: int(COUNT.z), type: 'int', condition: '<', name: 'gs' }, ({ gs }: Any) => {
        If(under(gs), () => {
          const m = shape(gs, 0).toVar('swgGlowSm');
          const a = shape(gs, 1).toVar('swgGlowSa');
          const b = shape(gs, 2).toVar('swgGlowSb');
          dark.assign(max(dark, shadeOnOf(o, p.x, p.y, p.z, WAY.x, WAY.y, WAY.z, HOW.y, WAY.w, { cx: m.x, cy: m.y, cz: m.z, dark: m.w, ux: a.x, uy: a.y, uz: a.z, texel: a.w, vx: b.x, vy: b.y, vz: b.z, fast: b.w }, outline(gs))));
        });
      });
      If(dark.greaterThan(0.002), () => {
        // As much as the sun reaches this place through the clouds over it, and never the sky's own light.
        const sun = clamp(float(cloudSunNode(p, p.y.add(v.eyeY))).div(GLOW_FIXED.shadeSun), 0, 1);
        const lit = max(v.tr.rgb.sub(v.sky.mul(hides)), vec3(0));
        out.subAssign(lit.mul(dark).mul(sun));
      });
    });
    // ---- the lights and the flash
    const add = vec3(0).toVar('swgGlowAdd');
    If(HOW.z.greaterThan(0).and(COUNT.x.add(COUNT.y).greaterThan(0.5)), () => {
      const at = v.ndc.xy.mul(0.5).add(0.5).toVar('swgGlowAt');
      // (A column that neither a light nor the flash comes near holds nought, and one read of its end says so: that is most of the screen, and it is done with here.)
      If(vec4(grid.one(at, HOW.x)).w.greaterThan(0), () => {
        const last = float(HOW.x).toVar('swgGlowLast');
        If(v.end.lessThan(CUT.end), () => {
          last.assign(sliceAtOf<Any>(o, v.end, HOW.x, rows.slice));
        });
        const along = grid.round(at);
        const all = vec4(along(last)).toVar('swgGlowAll');
        const near = min(all.w, vec4(along(min(last, HOW.w))).w).toVar('swgGlowNear');
        // The grid's light is that of the cloud the bake holds, and lies on the picture by as much as the trace's cloud hides: a wisp too thin for the bake is lit as what stands
        // round it, up to the point where the bake holds next to nothing for all the trace hides (cloud past the bake's own edge), whose light it cannot know. What the trace
        // hides beyond the bake's own is put to the cloud behind all the light reaches, if there is any: seen through a lit haze, a far cloud has a sharp outline in the trace
        // and a soft one in the bake, and the haze is as bright on the one side of it as on the other.
        const past = max(hides.sub(all.w), 0).mul(exp(near.sub(all.w).div(K.behind)));
        add.assign(all.rgb.mul(min(hides, near).add(past).div(max(near, hides.mul(K.least)))).mul(HOW.z));
      });
    });
    // Both are what the eye sees of them, whatever its opening: stored with that opening in, and with it taken back off.
    If(add.x.add(add.y).add(add.z).greaterThan(0), () => {
      out.addAssign(add.mul(storedOf()).mul(eyeGlowNode()));
    });
  });
  return out;
}

/** The ships' pictures on the card, one over another by the ship's number, made once a session; those drawn anew this frame are sent as the clouds are drawn (`sendOutlines`). */
let outlines: THREE.DataArrayTexture | null = null;
export function outlinePicture(): THREE.DataArrayTexture {
  if (outlines === null) {
    outlines = new THREE.DataArrayTexture(CLOUD_GLOW.outlines, OUTLINE.across, OUTLINE.up, GLOW_SHIPS);
    outlines.name = 'fx.gpu.clouds.glow.outlines';
    outlines.format = THREE.RedFormat;
    outlines.type = THREE.HalfFloatType;
    outlines.minFilter = THREE.LinearFilter;
    outlines.magFilter = THREE.LinearFilter;
    outlines.generateMipmaps = false;
    outlines.needsUpdate = true;
  }
  return outlines;
}
/** Those as one program reads them. */
export function outlineNodes(): (ship: Any) => (x: Any, y: Any) => Any {
  const T = texture(outlinePicture());
  return (ship) => (x, y) => T.sample(vec2(x.div(OUTLINE.across), y.div(OUTLINE.up))).depth(ship).level(0).x;
}
/** The pictures drawn anew since the last call, onto the card, and no others. */
export function sendOutlines(renderer: { initTexture(t: THREE.Texture): void }): void {
  const fresh = CLOUD_GLOW.redrawn;
  let any = false;
  for (let i = 0; i < GLOW_SHIPS; i++) {
    if (fresh[i] === 0) continue;
    fresh[i] = 0;
    any = true;
    outlinePicture().addLayerUpdate(i);
  }
  if (!any) return;
  outlinePicture().needsUpdate = true;
  renderer.initTexture(outlinePicture());
}
