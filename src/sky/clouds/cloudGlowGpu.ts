// What the card makes of `CLOUD_GLOW`: the light of engines and bolts on a cloud and in it, a ship's shade on it, and the glow of a flash
// inside a storm. All of it is worked in the clouds' composite, once a pixel and from this frame's places, never in the march: the march
// draws a sixteenth of its pixels a frame and takes the rest from the frames before, and a bolt crosses the screen in a few of them.
//
// What the composite knows of the cloud on a pixel's ray is two numbers: how much gets through it, and how far off it is on the average. A light on
// it is worked from those as if the cloud were **an even fog that begins and ends** (`slabOf`): it begins as far before that average as even fog
// of that depth would, and from inside a cloud it begins at the eye. That is the whole of it for a cloud seen from outside, once the light bake says
// there is cloud where that average lies. The two numbers are all of a ray's clouds together, though, and say nothing true of a veil before a
// tower, nor of the cloud round an eye that is in one. So what stands before that fog, and all of it where the average lies in clear air or the eye in a
// cloud, is summed a second time with the cloud the bake has at each place. Until the bake is whole (`HOW.z`) the first sum is all there is. In clear air
// there is nothing to light.
//
//   - **a light** (`lightOnOf`): the light that reaches each place of the fog (one over the distance squared, no nearer than the light's own
//     size, more of it the way it shines, nought at its reach), as much of it as comes back out toward the eye, summed along the ray;
//   - **a ship's shade** (`shadeOnOf`): the ship as a few ellipsoids, each an ellipse seen along the light, its edge as wide as the sun's own
//     width makes it that far behind the ship; it takes away sunlight and nothing else;
//   - **a flash** (`flashOnOf`): a ball of light in the storm, less behind the thick of the cloud it stands in.
//
// The composite with these in it is a twin of the one without (`compositeGraph`'s `glow`), drawn only while `CLOUD_GLOW.wanted` holds, so a
// sky with nothing near a cloud is drawn by the program it always was. The functions are written over operations, so the card's program and
// the node tests are the same lines.

import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { storedOf } from '../../core/gpu/gpuChain.ts';
import { eyeGlowNode } from '../exposure/eyeBuffer.ts';
import { SHEET_NUM, type SheetOps } from './cirrusSheet.ts';
import { CLOUD_GLOW, FLASH_FLOATS, GLOW_FLASHES, GLOW_LIGHTS, GLOW_SHAPES, GLOW_TUNE, LIGHT_FLOATS, SHAPE_FLOATS, glowWanted } from './cloudGlow.ts';
import { cloudSunNode } from './cloudSunGpu.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { If, Loop, atan, clamp, float, int, max, min, mix, normalize, renderGroup, select, smoothstep, tan, uniform, uniformArray, vec3, vec4 } = TSL as Any;

// ---------------------------------------------------------------- the rules, over operations

/** The operations the rules are written over: the sheet's, and the angle whose tangent a number is, and back. */
export type GlowOps<N> = SheetOps<N> & { atan(a: N): N; tan(a: N): N };
/** Over plain numbers (the node tests'). */
export const GLOW_NUM: GlowOps<number> = { ...SHEET_NUM, atan: Math.atan, tan: Math.tan };

/** What the rules hold for good: none of it is a slider, each says why it is what it is. */
export const GLOW_FIXED = {
  /** How thick the fog that stands for a cloud is, a metre: a fair heap's own, whose light comes back out of its first thirty metres. */
  thick: 0.03,
  /** The deepest that fog goes, in depths of it: past four no light comes back out. */
  deepest: 4,
  /** The thinnest that fog is, where the light bake says how thick the cloud there is and little stands on the ray: a veil's, which lies all along the ray and is no wall in it. */
  thin: 0.002,
  /** How little the bake has to hold where a ray's cloud is said to be for cloud to be there: under this the mean lies between two clouds, in clear air. */
  there: 0.0003,
  /** And how far past the mean it is asked a second time, in cells of its near grid: the mean may lie in the last of the clear air before the cloud. */
  past: 0.6,
  /** How much of the cloud round an eye in it says how much of a thing near it is hidden, metres: what stands farther changes nothing there. */
  round: 400,
  /** A shade's edge even at the ship's own skin, metres: a cloud has no surface to draw a line on. */
  shadeEdge: 1,
  /** And how much more for a great ship, as a share of its half width: light wanders some way in a cloud, and round a ship of hundreds of metres that shows. */
  shadeSkin: 0.15,
  /** The most of the sun a shade takes, however great the ship: the lit cloud round it always lights it a little, and without that it is a hole in the deck. */
  shadeMost: 0.85,
  /** How much of a cloud's depth stands in the way of a light in it: its light spreads there from drop to drop, and some of what is turned aside comes on. */
  spread: 0.8,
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
  /** How much of a flash each depth of cloud before it holds back: droplets throw nearly all light onward, so a depth takes a ninth of what a wall would. */
  flashHeld: 0.11,
  /**
   * The depths of cloud taken to stand before a flash while the light bake cannot say how many do: the first seconds of a world and of a quality, and its own slider
   * off. As many as before one deep in a great storm, so a flash then is never brighter than it will be: taken for none, it whited out the sky.
   */
  flashBlind: 150,
} as const;

/** The even fog that stands for the cloud on a ray: how thick a metre, where it begins and ends (metres along the ray). */
export interface Slab<N> {
  thick: N;
  from: N;
  to: N;
}

/**
 * The fog that stands for a cloud seen from outside it, whose mean distance is `mean` and through which `tc` gets, on a ray that ends at `end`. An even
 * fog's mean distance lies a share of its depth in from its near side, by how deep it is; the cloud's near side is put that much before its mean. Where
 * that would be behind the eye the fog begins at the eye, and is as thick as its mean distance says. It is `least` thick at the least.
 */
export function slabOf<N>(o: GlowOps<N>, mean: N, tc: N, end: N, least: N): Slab<N> {
  const K = GLOW_FIXED;
  const t = o.max(tc, o.k(1e-3));
  const gone = o.sub(o.k(1), t);
  const depth = o.keep(o.mul(o.log2(t), o.k(-Math.LN2)));
  // (Nearly clear: half its depth in, which the sum below comes to, and loses in single numbers.)
  const inAt = o.keep(o.pick(o.gt(gone, o.k(0.02)), o.mul(depth, o.k(0.5)), o.sub(o.k(1), o.div(o.mul(depth, t), o.max(gone, o.k(1e-3))))));
  const m = o.max(mean, o.k(1));
  const thick = o.keep(o.max(least, o.div(inAt, m)));
  const from = o.keep(o.max(o.sub(m, o.div(inAt, thick)), o.k(0)));
  const to = o.min(o.add(from, o.div(o.min(depth, o.k(K.deepest)), thick)), o.max(end, from));
  return { thick, from, to: o.keep(to) };
}

/** A light as the rules read it (`CLOUD_GLOW`'s row from this frame's eye). */
export interface GlowLight<N> {
  ax: N; ay: N; az: N; half: N;
  bx: N; by: N; bz: N; reach: N;
  wx: N; wy: N; wz: N; aims: N;
}

/** Where a light stands against a ray: its place `q` nearest the ray, how far along the ray that is, how far off it (squared), and how far (squared) the ray is from it at its nearest between two ends. */
export interface GlowNear<N> {
  qx: N; qy: N; qz: N;
  at: N;
  off2: N;
  near2: N;
  long: N;
}
export function nearOf<N>(o: GlowOps<N>, dx: N, dy: N, dz: N, from: N, to: N, L: GlowLight<N>): GlowNear<N> {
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
  const by = o.sub(o.max(o.min(at, to), from), at);
  return { qx, qy, qz, at, off2, near2: o.keep(o.add(off2, o.mul(by, by))), long: o.sqrt(ee) };
}

/** The three places Gauss's rule looks at between two ends, and their weights. */
const GAUSS: readonly (readonly [number, number])[] = [[-Math.sqrt(3 / 5), 5 / 9], [0, 8 / 9], [Math.sqrt(3 / 5), 5 / 9]];

/**
 * The share of a light's strength that comes back to the eye from the cloud between two places of a ray: the light at each place of it, one
 * over the distance squared, times what a metre of the cloud there throws back and what of that gets out (`fog`, handed how far along the ray
 * the place is and how many metres of it the place stands for), summed. The places are
 * spread by the angle they are seen under from the light, which takes the one over the square out of the sum: three places are enough at any
 * distance. A line of light `long` metres is as bright from afar as its length says and from close by as one over the distance, so a bolt's
 * streak is one streak at any frame rate.
 */
export function lightOnOf<N>(o: GlowOps<N>, dx: N, dy: N, dz: N, from: N, to: N, fog: (t: N, long: N) => N, L: GlowLight<N>, n: GlowNear<N>): N {
  const reach2 = o.keep(o.mul(L.reach, L.reach));
  const soft = o.add(o.mul(L.half, L.half), o.mul(o.mul(n.long, o.sqrt(o.add(n.near2, o.mul(L.half, L.half)))), o.k(1 / Math.PI)));
  const wide = o.keep(o.sqrt(o.add(n.off2, soft)));
  // (No farther along the ray than the light reaches.)
  const chord = o.keep(o.sqrt(o.max(o.sub(reach2, n.off2), o.k(0))));
  const a0 = o.keep(o.atan(o.div(o.max(o.sub(from, n.at), o.sub(o.k(0), chord)), wide)));
  const a1 = o.atan(o.div(o.min(o.sub(to, n.at), chord), wide));
  const span = o.keep(o.mul(o.max(o.sub(a1, a0), o.k(0)), o.k(0.5)));
  const mid = o.keep(o.add(a0, span));
  let sum = o.k(0);
  for (const [x, w] of GAUSS) {
    const by = o.keep(o.mul(wide, o.tan(o.add(mid, o.mul(span, o.k(x))))));
    const t = o.keep(o.add(n.at, by));
    const d2 = o.keep(o.add(n.off2, o.mul(by, by)));
    // The way it shines, from the light toward the place: whole that way, a quarter to each side, none the other way, and nowhere an edge.
    const along = o.add(o.add(o.mul(o.sub(o.mul(dx, t), n.qx), L.wx), o.mul(o.sub(o.mul(dy, t), n.qy), L.wy)), o.mul(o.sub(o.mul(dz, t), n.qz), L.wz));
    const way = o.keep(o.add(o.k(0.5), o.mul(o.k(0.5), o.div(along, o.sqrt(o.max(d2, o.k(1e-4)))))));
    const shone = o.sub(o.k(1), o.mul(L.aims, o.sub(o.k(1), o.mul(way, way))));
    // And nought at its reach, with no step on the way there. (A gentler fall than three's own lamps have, which hold nearly whole to three quarters of their
    // reach: here the whole ball of a light in a cloud is seen, and its edge would be.)
    const left = o.keep(o.clamp01(o.sub(o.k(1), o.div(d2, reach2))));
    const stands = o.mul(o.mul(o.k(w), span), o.add(wide, o.div(o.mul(by, by), wide)));
    sum = o.add(sum, o.mul(o.mul(o.k(w), fog(t, stands)), o.mul(shone, o.mul(left, left))));
  }
  return o.mul(o.div(span, wide), sum);
}

/** What a metre of the fog that stands for a cloud throws back out of it, at `t` metres along the ray. */
export const slabFog = <N>(o: GlowOps<N>, s: Slab<N>): ((t: N) => N) => (t) => o.mul(s.thick, o.exp(o.mul(o.sub(s.from, t), s.thick)));

/** An ellipsoid seen along the light: its middle, the two ways its ellipse lies and its half widths along them, and how much of its shade is laid. */
export interface GlowShape<N> {
  cx: N; cy: N; cz: N; share: N;
  ax: N; ay: N; az: N; a: N;
  bx: N; by: N; bz: N; b: N;
}

/**
 * How much of the light an ellipsoid keeps from a place, nought to one. `lx, ly, lz` is the way toward the light, `wide` how much wider its
 * edge grows for each metre behind it (the sun's half width). Past where that edge is as wide as the ship there is no whole shade left, and
 * what there is thins as it spreads.
 */
export function shadeOnOf<N>(o: GlowOps<N>, px: N, py: N, pz: N, lx: N, ly: N, lz: N, wide: N, S: GlowShape<N>): N {
  const qx = o.sub(px, S.cx);
  const qy = o.sub(py, S.cy);
  const qz = o.sub(pz, S.cz);
  const behind = o.keep(o.sub(o.k(0), o.add(o.add(o.mul(qx, lx), o.mul(qy, ly)), o.mul(qz, lz))));
  const edge = o.keep(o.add(o.add(o.k(GLOW_FIXED.shadeEdge), o.mul(S.b, o.k(GLOW_FIXED.shadeSkin))), o.mul(o.max(behind, o.k(0)), wide)));
  const a = o.keep(o.sqrt(o.add(o.mul(S.a, S.a), o.mul(edge, edge))));
  const b = o.keep(o.sqrt(o.add(o.mul(S.b, S.b), o.mul(edge, edge))));
  const u = o.div(o.add(o.add(o.mul(qx, S.ax), o.mul(qy, S.ay)), o.mul(qz, S.az)), a);
  const v = o.div(o.add(o.add(o.mul(qx, S.bx), o.mul(qy, S.by)), o.mul(qz, S.bz)), b);
  const out = o.sqrt(o.add(o.mul(u, u), o.mul(v, v)));
  const soft = o.clamp01(o.div(edge, o.min(a, b)));
  const inside = o.sub(o.k(1), o.smoothstep(o.sub(o.k(1), soft), o.add(o.k(1), soft), out));
  const whole = o.mul(o.div(S.a, a), o.div(S.b, b));
  // (Nothing before the ship, toward the light.)
  return o.mul(o.mul(o.mul(inside, whole), S.share), o.clamp01(o.div(behind, o.max(S.b, o.k(0.5)))));
}

/** A flash as the rules read it: its middle and one over its radius, the way it is stretched and one over how far, less one, and the foot and head of its storm. */
export interface GlowFlash<N> {
  cx: N; cy: N; cz: N; in: N;
  ax: N; ay: N; az: N; along: N;
  foot: N; head: N;
}

/** How bright a flash is at a place, against its middle, with no cloud between them: the ball, stretched, stronger higher up. */
export function flashOnOf<N>(o: GlowOps<N>, px: N, py: N, pz: N, F: GlowFlash<N>): N {
  const qx = o.sub(px, F.cx);
  const qy = o.sub(py, F.cy);
  const qz = o.sub(pz, F.cz);
  const l = o.add(o.add(o.mul(qx, F.ax), o.mul(qy, F.ay)), o.mul(qz, F.az));
  const d2 = o.add(o.add(o.add(o.mul(qx, qx), o.mul(qy, qy)), o.mul(qz, qz)), o.mul(o.mul(l, l), F.along));
  const left = o.clamp01(o.sub(o.k(1), o.mul(o.sqrt(o.max(d2, o.k(0))), F.in)));
  const up = o.clamp01(o.div(o.sub(py, F.foot), o.max(o.sub(F.head, F.foot), o.k(1))));
  return o.mul(o.pow(left, o.k(GLOW_FIXED.flashFall)), o.mix(o.k(GLOW_FIXED.flashFoot), o.k(1), o.smoothstep(o.k(0), o.k(GLOW_FIXED.flashWhole), up)));
}

/** How much of the sun a shade takes at `strength`: one as it is; more darkens what is half shaded first and never takes more than `shadeMost`. */
export const shadeLaid = <N>(o: GlowOps<N>, dark: N, strength: N): N => o.mul(o.k(GLOW_FIXED.shadeMost), o.sub(o.k(1), o.pow(o.max(o.sub(o.k(1), dark), o.k(1e-4)), strength)));

// ---------------------------------------------------------------- the frame's numbers

const fours = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4(0.5, 0.5, 0.5, 0.5));
/** Fours a light, a flash and a shape take. */
const LIGHT_VECS = 4;
const FLASH_VECS = 4;
const SHAPE_VECS = 3;

export const GLOW_U = {
  /** (the lights, the flashes, the shapes, 0). */
  count: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
  /** (how dark a shade is, how much its edge widens a metre, whether the bake can be read, 0). */
  how: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
  /** The clouds' light's way, as the shapes are seen along it. */
  way: new THREE.Vector4(0.5, 0.5, 0.5, 0.5),
  lights: fours(GLOW_LIGHTS * LIGHT_VECS),
  flashes: fours(GLOW_FLASHES * FLASH_VECS),
  shapes: fours(GLOW_SHAPES * SHAPE_VECS),
};

/** The camera's place the frame is written for, the clouds' light's way (made a unit here) and the light's half width as an angle: written before `writeGlow`. */
export const GLOW_IN = new Float64Array([0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]);

/**
 * The frame's rows onto the card, moved from the eye they were measured from to this one. A light's strength is the slider's; an ellipsoid is
 * laid down as the ellipse the light sees. Nothing is made; where nothing stands nothing is written.
 */
export function writeGlow(bakeWhole: boolean): void {
  const G = CLOUD_GLOW;
  if (!glowWanted()) return;
  const I = GLOW_IN;
  const U = GLOW_U;
  const K = GLOW_FIXED;
  const ex = G.eye[0] - I[0];
  const ey = G.eye[1] - I[1];
  const ez = G.eye[2] - I[2];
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
    const past = mx * mx + my * my + mz * mz - all * all;
    c.w = past > 0 ? 0.999 * Math.sqrt(past) : -1e9;
    const w = U.lights[n * LIGHT_VECS + 3];
    w.x = d[k + 12];
    w.y = d[k + 13];
    w.z = d[k + 14];
    w.w = d[k + 15];
    n++;
  }
  U.count.x = n;
  n = 0;
  const fx = G.flashEye[0] - I[0];
  const fy = G.flashEye[1] - I[1];
  const fz = G.flashEye[2] - I[2];
  for (let i = 0; i < G.flashes; i++) {
    const k = i * FLASH_FLOATS;
    const d = G.flash;
    if (!(d[k + 7] > 0) || !(d[k + 3] > 0)) continue;
    const m = U.flashes[n * FLASH_VECS];
    m.x = d[k] + fx;
    m.y = d[k + 1] + fy;
    m.z = d[k + 2] + fz;
    m.w = 1 / d[k + 3];
    // (Its strength is its middle's: what `flashOnOf` takes there for the height is given back.)
    let up = (d[k + 1] - d[k + 9]) / Math.max(d[k + 10] - d[k + 9], 1) / K.flashWhole;
    up = Math.min(1, Math.max(0, up));
    const whole = d[k + 7] / (K.flashFoot + (1 - K.flashFoot) * up * up * (3 - 2 * up));
    const c = U.flashes[n * FLASH_VECS + 1];
    c.x = d[k + 4] * whole;
    c.y = d[k + 5] * whole;
    c.z = d[k + 6] * whole;
    c.w = 0;
    // Its own number says which way it is long: once round the level as that goes from nought to one, and up and down six times (37 is about 6 turns), so no
    // two of a storm's flashes lie alike.
    const own = d[k + 8];
    const turn = own * 2 * Math.PI;
    const lean = K.flashLean * Math.sin(own * 37);
    const flat = Math.sqrt(1 - lean * lean);
    const s = U.flashes[n * FLASH_VECS + 2];
    s.x = Math.sin(turn) * flat;
    s.y = lean;
    s.z = Math.cos(turn) * flat;
    s.w = 1 / (K.flashLong * K.flashLong) - 1;
    const h = U.flashes[n * FLASH_VECS + 3];
    h.x = d[k + 9] + fy;
    h.y = d[k + 10] + fy;
    h.z = 0;
    h.w = 0;
    n++;
  }
  U.count.y = n;
  n = 0;
  const ll = Math.sqrt(I[3] * I[3] + I[4] * I[4] + I[5] * I[5]);
  const lx = ll > 0 ? I[3] / ll : 0;
  const ly = ll > 0 ? I[4] / ll : 1;
  const lz = ll > 0 ? I[5] / ll : 0;
  U.way.x = lx;
  U.way.y = ly;
  U.way.z = lz;
  // Two ways square to the light and to one another, the first level.
  const side = Math.sqrt(lx * lx + lz * lz);
  const ux = side > 1e-4 ? lz / side : 1;
  const uz = side > 1e-4 ? -lx / side : 0;
  const vx = ly * uz;
  const vy = lz * ux - lx * uz;
  const vz = -ly * ux;
  for (let i = 0; i < G.shapes; i++) {
    const k = i * SHAPE_FLOATS;
    const d = G.shape;
    if (!(d[k + 12] > 0)) continue;
    // The ellipse is the sum of its three ways' own marks on the plane: its two half widths are the roots of that sum's.
    let uu = 0;
    let uv = 0;
    let vv = 0;
    for (let j = 3; j < 12; j += 3) {
      const u = d[k + j] * ux + d[k + j + 2] * uz;
      const v = d[k + j] * vx + d[k + j + 1] * vy + d[k + j + 2] * vz;
      uu += u * u;
      uv += u * v;
      vv += v * v;
    }
    const mean = (uu + vv) / 2;
    const half = (uu - vv) / 2;
    const gap = Math.sqrt(half * half + uv * uv);
    // (The longer half width's way, by half the angle; a circle's is any way.)
    const ang = gap > 1e-9 ? 0.5 * Math.atan2(uv, half) : 0;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const m = U.shapes[n * SHAPE_VECS];
    m.x = d[k] + ex;
    m.y = d[k + 1] + ey;
    m.z = d[k + 2] + ez;
    m.w = d[k + 12];
    const a = U.shapes[n * SHAPE_VECS + 1];
    a.x = ux * c + vx * s;
    a.y = vy * s;
    a.z = uz * c + vz * s;
    a.w = Math.sqrt(mean + gap);
    const b = U.shapes[n * SHAPE_VECS + 2];
    b.x = vx * c - ux * s;
    b.y = vy * c;
    b.z = vz * c - uz * s;
    b.w = Math.sqrt(Math.max(mean - gap, 0));
    n++;
  }
  U.count.z = n;
  U.count.w = 0;
  U.how.x = GLOW_TUNE.shade;
  U.how.y = I[6] * GLOW_TUNE.shadeSoft;
  U.how.z = bakeWhole ? 1 : 0;
  U.how.w = 0;
}

// ---------------------------------------------------------------- the graph

/**
 * What the composite's twin is handed by the march, whose they are: the operations over nodes, with an angle's two; and the light bake for one program, asked for with that
 * program's way of making a uniform: how much a metre of cloud at a place `q` from the camera, of world height `y`, takes from the light that crosses it, and the near grid's cell.
 */
export interface GlowSource {
  o: GlowOps<Any>;
  bake: (g: (v: unknown) => Any) => { at: (q: Any, y: Any) => Any; cell: Any };
}

/** The reads of the bake on the way from one place in the clouds to another. */
const WAY_READS = 5;

/**
 * The cloud's own light at a pixel, `v.tr` (rgb its light, stored with the eye's opening in it; w what gets through it), with this frame's
 * lights and flashes added and the ships' shade taken away, before the haze between it and the eye. `v.sky` is the sky's light on a cloud
 * (stored as `v.tr` is), which no shade takes. (A `Fn`'s own lines: called once, inside the composite's.)
 */
export function glowOver(s: GlowSource, v: { tr: Any; mean: Any; end: Any; ndc: Any; p1: Any; turn: Any; eyeY: Any; sky: Any }): Any {
  const o = s.o;
  const g = (x: unknown): Any => uniform(x as never).setGroup(renderGroup);
  const COUNT = g(GLOW_U.count);
  const HOW = g(GLOW_U.how);
  const WAY = g(GLOW_U.way);
  // (One list for all three: each list is a buffer of its own, and a program has room for twelve.)
  const ROWS = uniformArray([...GLOW_U.lights, ...GLOW_U.flashes, ...GLOW_U.shapes] as never, 'vec4').setGroup(renderGroup);
  const light = (i: Any, k: number): Any => vec4(ROWS.element(i.mul(LIGHT_VECS).add(k)));
  const flash = (i: Any, k: number): Any => vec4(ROWS.element(i.mul(FLASH_VECS).add(GLOW_LIGHTS * LIGHT_VECS + k)));
  const shape = (i: Any, k: number): Any => vec4(ROWS.element(i.mul(SHAPE_VECS).add(GLOW_LIGHTS * LIGHT_VECS + GLOW_FLASHES * FLASH_VECS + k)));
  const bake = s.bake(g);
  const out = vec3(v.tr.rgb).toVar('swgGlowOut');
  // Where there is no cloud on the ray there is nothing to light and nothing to shade.
  If(v.tr.w.lessThan(0.998), () => {
    const dir = normalize(v.turn.mul(vec3(v.ndc.x.mul(v.p1.x), v.ndc.y.mul(v.p1.y), -1))).toVar('swgGlowDir');
    const p = dir.mul(v.mean).toVar('swgGlowP');
    const hides = float(1).sub(v.tr.w).toVar('swgGlowHides');
    // ---- the ships' shade, first: it is the sun's light that is taken away, not the engines'
    // Nearly all of the screen is outside a shade, or before the ship, and is done with it by this: no edge lies farther out than twice the half
    // width with the edge's own width on it. (Asked row by row and in no loop, here and for the lights below: a row the program names outright
    // costs the card a fraction of one a loop counts its way to.)
    const under = (i: Any): Any => {
      const a = shape(i, 1).w;
      const q = p.sub(shape(i, 0).xyz).toVar();
      const behind = q.x.mul(WAY.x).add(q.y.mul(WAY.y)).add(q.z.mul(WAY.z)).negate().toVar();
      const most = a.mul(1 + GLOW_FIXED.shadeSkin).add(GLOW_FIXED.shadeEdge).add(behind.mul(HOW.y)).mul(2).toVar();
      return behind.greaterThan(0).and(q.x.mul(q.x).add(q.y.mul(q.y)).add(q.z.mul(q.z)).sub(behind.mul(behind)).lessThan(most.mul(most)));
    };
    const shaded = float(0).toVar('swgGlowShaded');
    If(COUNT.z.greaterThan(0.5), () => {
      for (let i = 0; i < GLOW_SHAPES; i++) shaded.addAssign(select(COUNT.z.greaterThan(i).and(under(int(i))), float(1), float(0)));
    });
    If(shaded.greaterThan(0.5), () => {
      const dark = float(0).toVar('swgGlowDark');
      Loop({ start: int(0), end: int(COUNT.z), type: 'int', condition: '<', name: 'gs' }, ({ gs }: Any) => {
        If(under(gs), () => {
          const m = shape(gs, 0).toVar('swgGlowSm');
          const a = shape(gs, 1).toVar('swgGlowSa');
          const b = shape(gs, 2).toVar('swgGlowSb');
          dark.assign(max(dark, shadeOnOf(o, p.x, p.y, p.z, WAY.x, WAY.y, WAY.z, HOW.y, { cx: m.x, cy: m.y, cz: m.z, share: m.w, ax: a.x, ay: a.y, az: a.z, a: a.w, bx: b.x, by: b.y, bz: b.z, b: b.w })));
        });
      });
      If(dark.greaterThan(0.002), () => {
        // As much as the sun reaches this place through the clouds over it, and never the sky's own light.
        const sun = clamp(float(cloudSunNode(p, p.y.add(v.eyeY))).div(GLOW_FIXED.shadeSun), 0, 1);
        const lit = max(v.tr.rgb.sub(v.sky.mul(hides)), vec3(0));
        out.subAssign(lit.mul(shadeLaid(o, dark, HOW.x)).mul(sun));
      });
    });
    /** How deep the cloud between two places is, out of the light bake. */
    const between = (from: Any, to: Any): Any => {
      const deep = float(0).toVar();
      const step = to.sub(from).mul(1 / WAY_READS).toVar();
      const q = from.add(step.mul(0.5)).toVar();
      Loop({ start: int(0), end: int(WAY_READS), type: 'int', condition: '<', name: 'gr' }, () => {
        deep.addAssign(bake.at(q, q.y.add(v.eyeY)));
        q.addAssign(step);
      });
      return deep.mul(step.length());
    };
    // ---- the lights
    const add = vec3(0).toVar('swgGlowAdd');
    // (Whether a ray comes within a light's reach at all, by the cone that holds it: most rays come within none's, and read nothing more.)
    const inCone = (i: Any): Any => {
      const ends = light(i, 0).xyz.add(light(i, 1).xyz);
      return ends.x.mul(dir.x).add(ends.y.mul(dir.y)).add(ends.z.mul(dir.z)).greaterThan(light(i, 2).w);
    };
    const met = float(0).toVar('swgGlowMet');
    If(COUNT.x.greaterThan(0.5), () => {
      for (let i = 0; i < GLOW_LIGHTS; i++) met.addAssign(select(COUNT.x.greaterThan(i).and(inCone(int(i))), float(1), float(0)));
    });
    If(met.greaterThan(0.5), () => {
      // The trace's one mean distance is all of a ray's clouds together: a veil before a tower has it in the clear air between them. So the bake is
      // asked whether there is cloud where the mean lies. Where there is, it stands there as a fog, and what lies before it (a veil) is lit as the
      // bake has it; where there is none, all that is on the ray is lit so. And so is every ray of an eye that is in a cloud itself: its mean leaps
      // from ray to ray with whatever stands far behind that cloud. A cloud seen from outside is a wall as thick as a heap's skin; on a ray with
      // little on it, it is as thick as the bake says.
      const rho = float(1).toVar('swgGlowAt');
      const within = float(0).toVar('swgGlowIn');
      If(HOW.z.greaterThan(0.5), () => {
        within.assign(smoothstep(0, GLOW_FIXED.thin, bake.at(vec3(0), v.eyeY)));
        const q = p.add(dir.mul(bake.cell.mul(GLOW_FIXED.past))).toVar();
        rho.assign(max(bake.at(p, p.y.add(v.eyeY)), bake.at(q, q.y.add(v.eyeY))));
      });
      const there = smoothstep(GLOW_FIXED.there * 0.1, GLOW_FIXED.there, rho).mul(float(1).sub(within)).toVar('swgGlowThere');
      const s0 = slabOf(o, v.mean, v.tr.w, v.end, mix(clamp(rho, GLOW_FIXED.thin, GLOW_FIXED.thick), GLOW_FIXED.thick, smoothstep(0.3, 0.9, hides)));
      const stands = select(rho.greaterThan(GLOW_FIXED.there * 0.5), float(1), float(0)).toVar('swgGlowStands');
      const before = select(stands.greaterThan(0.5).and(within.lessThanEqual(0)), s0.from, v.end).toVar('swgGlowBefore');
      // (A ray with next to no cloud on it takes nothing from the bake, whose cells are wider than a cloud's edge.)
      const some = smoothstep(0, 0.1, hides).mul(HOW.z).toVar('swgGlowSome');
      // (Round an eye in a cloud a hull a few metres off keeps its shape before the glow: what lies over it is lit only by as much as it hides it,
      // by the trace, or by the bake over the first few hundred metres, so that what stands far behind the cloud changes nothing.)
      If(within.greaterThan(0), () => {
        const near = float(1).sub(o.exp(between(vec3(0), dir.mul(min(v.end, GLOW_FIXED.round))).negate()));
        some.mulAssign(mix(1, min(near, hides), within));
      });
      Loop({ start: int(0), end: int(COUNT.x), type: 'int', condition: '<', name: 'gl' }, ({ gl }: Any) => {
        If(inCone(gl), () => {
          const a = light(gl, 0).toVar('swgGlowLa');
          const b = light(gl, 1).toVar('swgGlowLb');
          const w = light(gl, 3).toVar('swgGlowLw');
          const L = { ax: a.x, ay: a.y, az: a.z, half: a.w, bx: b.x, by: b.y, bz: b.z, reach: b.w, wx: w.x, wy: w.y, wz: w.z, aims: w.w };
          const n = nearOf(o, dir.x, dir.y, dir.z, float(0), max(s0.to, before), L);
          // (And past its reach where the cloud ends before it, or begins behind it.)
          If(n.near2.lessThan(b.w.mul(b.w)), () => {
            const lit = float(lightOnOf(o, dir.x, dir.y, dir.z, s0.from, s0.to, slabFog(o, s0), L, n)).mul(there).toVar();
            If(some.greaterThan(0).and(before.greaterThan(0.5)), () => {
              // (In clear air between two clouds the mean says nothing of what stands before a light farther off than it: the bake does.)
              const through = float(1).toVar();
              If(within.lessThanEqual(0).and(stands.lessThan(0.5)).and(n.at.greaterThan(v.mean)), () => {
                through.assign(o.exp(between(p, dir.mul(min(n.at, v.end))).negate()));
              });
              const fog = (t: Any, long: Any): Any => {
                const q = dir.mul(t).toVar();
                const r = bake.at(q, q.y.add(v.eyeY)).toVar();
                // No more comes back out of a stretch of cloud than falls on it, however deep it is. And round an eye in a cloud the light has come
                // through that cloud, from the lamp and on to the eye (it spreads there and is not lost, so it counts as `spread` of the way): a
                // ball of light round the engines, before which a hull stands dark.
                const off = q.sub(vec3(n.qx, n.qy, n.qz)).length();
                const round = r.mul(o.exp(t.add(off).mul(r).mul(-GLOW_FIXED.spread)));
                return mix(r.div(r.mul(long).add(1)), round, within).mul(select(stands.greaterThan(0.5).and(t.greaterThan(s0.from)), within, float(1)));
              };
              lit.addAssign(float(lightOnOf(o, dir.x, dir.y, dir.z, float(0), before, fog, L, n)).mul(some).mul(through));
            });
            add.addAssign(light(gl, 2).rgb.mul(lit));
          });
        });
      });
    });
    // ---- the flashes
    If(COUNT.y.greaterThan(0.5), () => {
      Loop({ start: int(0), end: int(COUNT.y), type: 'int', condition: '<', name: 'gf' }, ({ gf }: Any) => {
        const m = flash(gf, 0).toVar('swgGlowFm');
        const w = flash(gf, 2).toVar('swgGlowFw');
        const h = flash(gf, 3).toVar('swgGlowFh');
        const ball = float(flashOnOf(o, p.x, p.y, p.z, { cx: m.x, cy: m.y, cz: m.z, in: m.w, ax: w.x, ay: w.y, az: w.z, along: w.w, foot: h.x, head: h.y })).toVar('swgGlowBall');
        If(ball.greaterThan(0.002), () => {
          // The cloud between the front of the storm and the flash, out of the light bake: a tower that stands before it stays dark. While the bake cannot
          // say, as much as would hold back the most of it.
          const deep = float(GLOW_FIXED.flashBlind).toVar('swgGlowDeep');
          If(HOW.z.greaterThan(0.5), () => {
            deep.assign(between(p, m.xyz));
          });
          add.addAssign(flash(gf, 1).rgb.mul(ball.mul(hides)).div(deep.mul(GLOW_FIXED.flashHeld).add(1)));
        });
      });
    });
    // Both are what the eye sees of them, whatever its opening: stored with that opening in, and with it taken back off.
    If(add.x.add(add.y).add(add.z).greaterThan(0), () => {
      out.addAssign(add.mul(storedOf()).mul(eyeGlowNode()));
    });
  });
  return out;
}

/** The operations over nodes: the march's own (`base`) and an angle's two. */
export const glowNodeOps = (base: SheetOps<Any>): GlowOps<Any> => ({ ...base, atan: (a) => atan(a), tan: (a) => tan(a) });
