// The clouds' march and its composite on WebGPU (the GPU port's pass 3, wave 1, maker V; the design's 2.2): the owner's
// layers marched as volumes through pass 2's air, every trace pixel each frame for now (wave 2 adds the quarter update, the
// reprojection and the flight mode), behind the switch that starts off (`cloudTune.ts`'s `CLOUD_DRAW`).
//
//   1. **The march** (one full-screen draw into the trace, half the display's width and height, capped by a ray budget,
//      `traceSizeOf`): each trace pixel's ray from the lens, through the scene's depth (the farthest of the scene's pixels
//      under it: mountains, ships and rooftops cut it; indoors the walls stop it), walking only the height bands of the layers
//      that are on (the contract's `band`s, sorted and merged), jumping the gaps between them, stepped finely over the first
//      kilometre and by its distance's share past it, grown over clear map, ended at 1% transmittance or the reach. At each
//      sample every layer whose band holds it is read from the map (`CloudMapFace.sample`) and shaped (`cloudShape.ts`'s
//      `shapeOf`, the one function), and where there is cloud it is lit (`cloudLight.ts`: six light steps in a cone and one far
//      along the air's light, the bodies through the air's transmittance at the sample's own height, the sky's ambient).
//      Out: the cloud's light (stored pre-exposed, the scene's units times `pre`) and what gets through it, and the cloud's
//      mean distance (weighted by what each step took) beside the ray's end.
//   2. **The composite** (one full-screen draw, after the haze pass and before the edge smoothing): each pixel takes the trace
//      by its four nearest texels weighed by how near each texel's ray end is to its own depth (so a roof's edge keeps its
//      own), the cloud hazed at its mean distance by the haze pass's own rule (`airTerms`), and lays it over the picture:
//      the solid as hazed times what gets through the cloud, plus the cloud; the see-through layer (bolts, smoke, glass) laid
//      back over the cloud, since that layer keeps no distance (the design's 2.2).
//
// Not drawn in a space zone, under water, on SWG's Sky row (not registered there), or with the switch off: then the pass is
// not on and the frame is the base's. Nothing here is loaded on the WebGL path.

import * as THREE from 'three';
import * as TSL from 'three/tsl';
import type { FxFrameContext } from '../../core/fx/context.ts';
import { FX_CAMERA, type FxPass, type FxWarmItem } from '../../core/fx/pass.ts';
import type { FxPassId, FxProductId, FxSettings } from '../../core/fxRegistry.ts';
import { CHAIN_NUMBERS, chainMaterial, graph, storedOf, type ChainGraph } from '../../core/gpu/gpuChain.ts';
import { liveTexture } from '../../core/gpu/gpuGround.ts';
import { withTargetDepth } from '../../core/gpu/warmDepth.ts';
import { AIR } from '../air/airApi.ts';
import { airTerms } from '../air/airHaze.ts';
import { seeTextureOf } from '../air/airSee.ts';
import { PRE_FIXED } from '../exposure/preExpose.ts';
import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_TYPES, CLOUD_TYPE_TUNE, type CloudMapFace, type CloudTypeId } from './cloudLayers.ts';
import { CLOUD_LOOK, LOBE_MEAN, shapeOf, type ShapeExtra, type ShapeOps } from './cloudShape.ts';
import { LIGHT_STEPS, ambientShareOf, depthLightOf, octaveFallsOf, octavesWith, rayPhasesOf, skyLightOf, stepLightOf, sunLightsClouds, type LightOps } from './cloudLight.ts';
import { CLOUD_DRAW, CLOUD_FEED, CLOUD_FLIGHT, CLOUD_STEPS_MOST, CLOUD_TIER, CLOUD_TUNE, clearStrideOf, cloudStepOf, cloudsWhyNot, cloudsWouldDraw, traceSizeAt, traceSizeOf } from './cloudTune.ts';
// Pass 3, W2b part D: the map's tower factor, whether a heap layer's towers reach as far as a storm's.
import { CLOUD_MAP_TUNE } from './cloudMap.ts';
import { CLOUD_NOISE_LEVELS, CLOUD_NOISE_SIZES, cloudNoise, cloudNoiseNow, pcg3Node, type CloudNoise } from './cloudNoise.ts';
// The shape proof: the profile density model, its light terms and its dials (a second program, keyed on `PROFILE_LOOK.model`).
import { PROFILE_DIM_STEPS, PROFILE_LOOK, PROFILE_TYPE_FLOATS, PROFILE_TYPE_TUNE, PROFILE_TYPE_VEC4, ambientDepthOf, depthGlowOf, liftGradeOf, packDimHwOf, packProfileTypes, profileAt, profileMarginOf, type ProfileAt, type ProfileIn, type ProfileLook, type ProfileType } from './cloudProfile.ts';
// Pass 3, wave 2 (maker T): the fill-in over frames, the flight mode and the clouds' motion.
import { CLOUD_REUSE_STATS, CLOUD_RU, CUT_DIALS, DIST_UNIT, FAR_RANK, TAA_MOTION_IN, bsplineCellsOf, historyUvOf, reuseNodes, writeCutDials, flightForget, flightStepKept, motionGraph, newFlightState, resolveGraph, traceTapsOf, writeReuseDials, type MarchNodes } from './cloudResolve.ts';
import { motionTextureOf } from '../../core/gpu/motion.ts';
import { taaPassNow } from '../../core/gpu/taa/taaPass.ts';
// Pass 3, W2a: the rays' blue-noise jitter.
import { BLUE_SIZE, blueNoiseRanks } from './blueNoise.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Pass 3, W2a: the blue-noise mask as a picture (half floats, read texel by texel, repeating), made once a session the first
 * time a march graph is built, behind the clouds' own build (never in a frame).
 */
let blueTex: THREE.DataTexture | null = null;
function blueNoiseTexture(): THREE.DataTexture {
  if (blueTex) return blueTex;
  const r = blueNoiseRanks(BLUE_SIZE);
  const h = new Uint16Array(r.length);
  for (let i = 0; i < r.length; i++) h[i] = THREE.DataUtils.toHalfFloat(r[i]);
  const t = new THREE.DataTexture(h, BLUE_SIZE, BLUE_SIZE, THREE.RedFormat, THREE.HalfFloatType);
  t.name = 'fx.gpu.clouds.blue';
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  blueTex = t;
  return t;
}

const { Break, Fn, If, Loop, abs, ceil, clamp, cos, dot, exp, exp2, float, floatBitsToUint, floor, fract, int, interleavedGradientNoise, ivec2, length, log2, max, min, mix, normalize, outputStruct, pow, renderGroup, round, select, smoothstep, sqrt, struct, texture, texture3D, uint, uniform, uniformArray, uv, vec2, vec3, vec4 } = TSL as Any;

/** What the march has done, for `__debug.clouds()` and the tests. */
export const CLOUD_MARCH_STATS = { built: 0, drawn: 0, skipped: 0, compiles: 0, landed: 0 };

// ---------------------------------------------------------------- the operations over three's shading language

/** The shape's operations over nodes: the march's graph is `shapeOf` itself, handed these. */
export const SHAPE_NODE: ShapeOps<Any> = {
  k: (v) => float(v),
  add: (a, b) => a.add(b),
  sub: (a, b) => a.sub(b),
  mul: (a, b) => a.mul(b),
  div: (a, b) => a.div(b),
  min: (a, b) => min(a, b),
  max: (a, b) => max(a, b),
  pow: (a, b) => pow(a, b),
  clamp01: (a) => clamp(a, 0, 1),
  smoothstep: (e0, e1, x) => smoothstep(e0, e1, x),
  mix: (a, b, t) => mix(a, b, t),
};

/** The light's operations over nodes. */
export const LIGHT_NODE: LightOps<Any> = {
  k: (v) => float(v),
  add: (a, b) => a.add(b),
  sub: (a, b) => a.sub(b),
  mul: (a, b) => a.mul(b),
  div: (a, b) => a.div(b),
  max: (a, b) => max(a, b),
  exp: (a) => exp(a),
  sqrt: (a) => sqrt(a),
  mix: (a, b, t) => mix(a, b, t),
};

// ---------------------------------------------------------------- the kept numbers the graphs read

/**
 * Every number the march and the composite read, each a vector or a matrix written in place once a frame (a double written
 * into a uniform's `value` is a number made each write: `webgpu.md`), in the shared render group, every field begun as a
 * fraction (a field begun as a whole number boxes every fraction written after it).
 */
export interface CloudMarchUniforms {
  /** (near, far, the camera's world y, the camera's height over the air's datum in km). */
  p0: THREE.Vector4;
  /** (tan of the half field of view times the aspect, tan of the half field of view, the scene's width, its height). */
  p1: THREE.Vector4;
  /** The frame camera's turn (its world matrix's upper three rows and columns). */
  turn: THREE.Matrix3;
  /** (the trace's width, its height, the frame's jitter phase 0 to 1, the jitter on). */
  tr: THREE.Vector4;
  /** (steps, near step, near reach, grow), (far step, reach, light reach, least transmittance), (clear grow, depth match, 0, 0). */
  t0: THREE.Vector4;
  t1: THREE.Vector4;
  t2: THREE.Vector4;
  /** The look: (sigma, erosion, edge hard, edge soft), (wispy band, shape tile, detail tile, curl), (forward, back, forward share, albedo), (octave extinction, light, phase, powder), (powder depth, ambient, belly, cone). */
  l0: THREE.Vector4;
  l1: THREE.Vector4;
  l2: THREE.Vector4;
  l3: THREE.Vector4;
  l4: THREE.Vector4;
  /** (carve, tallness, taper from, anvil power), (anvil from, anvil to, bite, soft bite): the shape's windows, each a dial (the fixer's). */
  l5: THREE.Vector4;
  l6: THREE.Vector4;
  /** The light march's way (the air's `lightDir`: the sun by day, the moon by night), w 0. */
  light: THREE.Vector4;
  /**
   * Pass 3, wave 2 (maker B, the night): (the night's floor as a sky radiance, rgb: `AIR.frame.floor` over pi, the light from the
   * whole sky the land's hemisphere takes beside the sky's own, times the drama's share of it, `CLOUD_LOOK.nightDrama` eased in
   * as the sun goes 0 to 6 degrees down; 0).
   */
  night: THREE.Vector4;
  /**
   * Each layer's noise frame: (the shape tile's offset along its streak axis, across it, the detail tile's along, across), each
   * a share of its tile, worked on the main thread in double precision from the camera and the layer's full drift, so nothing
   * measured from the world's middle reaches the card; (the vertical offsets of the shape and the detail, the streak axis's
   * cosine and sine); (the streak, the shape tile in metres, the map read's warp offset along and across, wrapped at four shape tiles:
 * its curl picture spans four, so a wrap at one moved its read a quarter of the picture and every cloud jumped).
   */
  off: THREE.Vector4[];
  off2: THREE.Vector4[];
  streak: THREE.Vector4[];
  /** Pass 3, wave 2 (maker T): (the steps looking straight up, along the horizon, the extra light step on 1, 0). */
  st: THREE.Vector4;
  /**
   * Pass 3, wave 2 (maker T): each layer's reach (metres: the storm reach where it holds towers now, the reach otherwise), where
   * its fade begins, and its band's world y, low and high (the low past the high where the layer is not drawn).
   */
  rch: THREE.Vector4[];
  /**
   * The look wave, round 1: (the rim's share now, eased up at a low sun; the rim's eccentricity; the inner glow; rims by
   * depth), (sky above, sky fill, sky least, sky borrow), (the cheap pass on, its step, the empty samples before it returns, the
   * decks' curvature: one over twice the radius in metres, 0 flat), (the detail's fade from, to, 0, 0).
   */
  l7: THREE.Vector4;
  l8: THREE.Vector4;
  t3: THREE.Vector4;
  t4: THREE.Vector4;
  /**
   * The look wave, round 2: (lean, anvil reach, warp, fine), (tower billow, top hard, base soft, streets), (rain belly, the sun's
   * neutral share now, the ambient's share now, the moon's light), (the detail's own clock as an offset of its tile, xyz; the
   * curl's, w). `t4.z` is the tier's `fineNear`.
   */
  l9: THREE.Vector4;
  l10: THREE.Vector4;
  l11: THREE.Vector4;
  t5: THREE.Vector4;
  /** The look wave, round 3: (lobes, lobe size, lobe from, octave gain). */
  l12: THREE.Vector4;
  /**
   * The colour wave (pass 3, W1): (the third octave's share, the octaves' base share, the rim added, the ground's bounce); the
   * ground's albedo now (the air record's, rgb); the fine surface step (its count, its longest step, its reach in metres, the
   * optical depth it walks into a cloud).
   */
  l13: THREE.Vector4;
  g0: THREE.Vector4;
  t6: THREE.Vector4;
  /**
   * Pass 3, W2a ("no fur"): (the heart's extinction against the rim's, the cut's share by which it is whole, 0, 0); the lens's
   * steps and the edge search (the step at the lens, its growth a metre out, the edge search's halvings, the shortest distance
   * step it is for); the sun's glow and the jitter (the glow's step cut, the cosine of its reach, the blue noise's share, the
   * jitter's share laid at the ray's start); the far rim (its widening at a whole step, the step it starts at, the steps over
   * which it grows, the erosion's ease at a whole widening).
   */
  l14: THREE.Vector4;
  t7: THREE.Vector4;
  t8: THREE.Vector4;
  t9: THREE.Vector4;
  /**
   * Pass 3, W2a's fixer: (the far rim's most, a share of the cover cut's own cover; then W2b's: the column above at the sample's
   * own height, a share; the edge search's reach now, metres, flight mode's in flight; the step's optical depth by which the
   * straddling step is lit in its cloud stretch alone, nought with the straddle off). `t2.w` is W2b's most a step grows over
   * clear map.
   */
  t10: THREE.Vector4;
  /**
   * Pass 3, W2b part C: (the metres the map's base channel spans either way, `CLOUD_FEED.baseScale`; then the W2b fix 2's
   * `growOverTops`, a share, and `growSearch`, 0 or 1; 0): each heap's own base read from the map's first slice's b.
   */
  t11: THREE.Vector4;
  /**
   * The static wave (30 November): (the distance past which the jitter holds still, the longest stride over clear map this
   * frame: `clearMost` on foot, `clearMostFlight` in flight mode, written by the frame's `prepareReuse`; the fine step in cloud's
   * factor on the root of the distance, its least) and (the empty samples past an edge before the long steps take over again,
   * the optical depth under which a fine step lengthens, the noise's mip bias for the lit samples, the light march's), each a
   * dial (`CLOUD_TUNE.jitterHoldFrom`, `clearMost`, `cloudStepK`, `cloudStepMin`, `cloudStepEmpty`, `cloudStepTau`,
   * `noiseMip`, `lightMip`).
   */
  t12: THREE.Vector4;
  t13: THREE.Vector4;
  /**
   * The static wave, part 3: (the trace pixel's angle, radians: twice the tangent of the half field of view over the height of
   * the trace marched this frame, so a sample's footprint is its distance times this; the held far cloud's soft read in the
   * composite, `heldSmooth`; the optical depth walked into a cloud in fine steps, `cloudStepDepth`; the soft read's cell in
   * texels, `heldBlur`, 1 or 2).
   */
  t14: THREE.Vector4;
  /**
   * The static wave, part 2: (the margin, in widths of the cut's band, within which an empty sample counts as near a cloud;
   * the approach step in fine steps; the fine walk's reach this frame, metres: the frame's, flight mode's own in flight; the
   * distance from the lens from which the approach runs, `cloudNearFrom`).
   */
  t15: THREE.Vector4;
  /**
   * The static wave's fix (1 December): (the most steps the fine walk and the approach together add to one ray, every entry,
   * sample and approach counted, `cloudApproachMost`; how far the approach step eases toward the distance step across the near
   * band's outer part, `cloudApproachEase`; 0, 0).
   */
  t16: THREE.Vector4;
  /**
   * The shape proof (the profile model's program alone reads these; today's never does): `PROFILE_LOOK`'s dials, (sigma, base
   * step, erosion, wispy band), (billows' finer power, sharpen, anvil from, anvil to), (anvil power, ambient by depth, its power,
   * its least), (glow, its power, its base, relaxed away), (relaxed toward, the cover lift, the near band, today's glow's share).
   */
  pl0: THREE.Vector4;
  pl1: THREE.Vector4;
  pl2: THREE.Vector4;
  pl3: THREE.Vector4;
  pl4: THREE.Vector4;
  /**
   * (the distance past which the profile's program holds each pixel's jitter still, `holdFrom`; two to the minus `stepMip`, the
   * share of the step its composite is read no finer than at a lit sample; the body, `body`: 0 the footprint's, 1 Guerrilla's
   * order, the shape volume read only over nought; 0).
   */
  pl5: THREE.Vector4;
  /** The composite's own clock (x, y, z, shares of its tile, as the detail's `t5`) and its tile in metres (w). */
  pn: THREE.Vector4;
  /** The composite's four channels' means (`CloudNoise.means`): the light march's forms take the noise there. */
  pm: THREE.Vector4;
  /** Each layer's composite frame: (along, up, across: the offsets as shares of its tile, turned as the detail's; 0). */
  poff: THREE.Vector4[];
  /** Each type's curves (`PROFILE_TYPE_TUNE`, `packProfileTypes`' layout: two vec4 a type, in `CLOUD_TYPES` order). */
  ptypes: THREE.Vector4[];
}

function newUniforms(): CloudMarchUniforms {
  const v = (): THREE.Vector4 => new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  const each = (): THREE.Vector4[] => Array.from({ length: CLOUD_LAYER_MAX }, v);
  return {
    p0: v(),
    p1: v(),
    turn: new THREE.Matrix3().set(0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5),
    tr: v(),
    t0: v(),
    t1: v(),
    t2: v(),
    l0: v(),
    l1: v(),
    l2: v(),
    l3: v(),
    l4: v(),
    l5: v(),
    l6: v(),
    light: v(),
    // Pass 3, wave 2 (maker B): nought until the first frame writes it (no floor, no drama).
    night: new THREE.Vector4(0, 0, 0, 0),
    off: each(),
    off2: each(),
    streak: each(),
    st: v(),
    rch: each(),
    l7: v(),
    l8: v(),
    t3: v(),
    t4: v(),
    l9: v(),
    l10: v(),
    l11: v(),
    t5: new THREE.Vector4(0, 0, 0, 0),
    l12: v(),
    l13: v(),
    g0: new THREE.Vector4(0, 0, 0, 0),
    t6: new THREE.Vector4(0, 0, 0, 0),
    l14: v(),
    t7: v(),
    t8: v(),
    t9: v(),
    t10: v(),
    t11: new THREE.Vector4(1, 0, 0, 0),
    t12: v(),
    t13: v(),
    t14: v(),
    t15: v(),
    t16: v(),
    pl0: v(),
    pl1: v(),
    pl2: v(),
    pl3: v(),
    pl4: v(),
    pl5: v(),
    pn: v(),
    pm: v(),
    poff: each(),
    ptypes: Array.from({ length: PROFILE_TYPE_FLOATS / 4 }, v),
  };
}

/** The shape proof: the types' curves packed (`packProfileTypes`) before they are copied into the uniform's vectors. */
const PTYPES_F = new Float32Array(PROFILE_TYPE_FLOATS);

/**
 * The shape proof: the profile model's dials into its vectors (a frame's, in place, field by field): `PROFILE_LOOK`, the
 * composite's tile and channel means, and each type's curves (`PROFILE_TYPE_TUNE`, packed). Allocates nothing.
 */
export function writeProfileDials(u: CloudMarchUniforms): void {
  const P = PROFILE_LOOK;
  const a = u.pl0;
  a.x = P.sigma;
  a.y = P.baseStep;
  a.z = P.erosion;
  a.w = P.wispyBand;
  const b = u.pl1;
  b.x = P.billowFine;
  b.y = P.sharpen;
  b.z = P.anvilFrom;
  b.w = P.anvilTo;
  const c = u.pl2;
  c.x = P.anvilPower;
  c.y = P.ambientDepth;
  c.z = P.ambientPower;
  c.w = P.ambientLeast;
  const d = u.pl3;
  d.x = P.glow;
  d.y = P.glowPower;
  d.z = P.glowBase;
  d.w = P.relaxAway;
  const e = u.pl4;
  e.x = P.relaxToward;
  e.y = P.coverLift;
  e.z = P.nearBand;
  e.w = P.todayGlow;
  u.pl5.x = P.holdFrom;
  u.pl5.y = Math.pow(2, -P.stepMip);
  u.pl5.z = P.body;
  u.pn.w = P.noiseTile > 1 ? P.noiseTile : 1;
  const nz = cloudNoiseNow();
  const pm = u.pm;
  if (nz) {
    const m = nz.means;
    pm.x = m[0];
    pm.y = m[1];
    pm.z = m[2];
    pm.w = m[3];
  }
  packProfileTypes(PTYPES_F);
  const pt = u.ptypes;
  for (let i = 0; i < pt.length; i++) {
    const t = pt[i];
    const o = i * 4;
    t.x = PTYPES_F[o];
    t.y = PTYPES_F[o + 1];
    t.z = PTYPES_F[o + 2];
    t.w = PTYPES_F[o + 3];
  }
}

/**
 * The look wave, round 2: the detail's and the curl's own clocks from the shared clock's seconds (`evolve` m/s), each a share
 * of its tile worked in double precision and wrapped, the detail's along the up axis of its turned frame (minus: the billows
 * rise); and the colour's shares now from the sun's height (`sunNeutral` by day, eased out from `neutralFrom` to `neutralTo`
 * degrees, the colour wave's dials; the ambient's `duskAmbient` eased in from 12 degrees to the horizon). Field by field,
 * allocating nothing.
 */
export function writeEvolve(u: CloudMarchUniforms, seconds: number, sunY: number): void {
  const L = CLOUD_LOOK;
  const R = DETAIL_TURN;
  const k = -(seconds * L.evolve) / (L.detailTile > 1 ? L.detailTile : 1);
  const a = R[1] * k;
  const b = R[4] * k;
  const c = R[7] * k;
  const t5 = u.t5;
  t5.x = a - Math.floor(a);
  t5.y = b - Math.floor(b);
  t5.z = c - Math.floor(c);
  const w = (seconds * L.evolve * 0.5) / ((L.shapeTile > 1 ? L.shapeTile : 1) * 0.25);
  t5.w = w - Math.floor(w);
  // The shape proof: the composite churns on the same clock as the detail (`evolve`), a share of its own tile, along the up axis
  // of its turned frame (the profile model's program alone reads it).
  const pk = -(seconds * L.evolve) / (PROFILE_LOOK.noiseTile > 1 ? PROFILE_LOOK.noiseTile : 1);
  const pa = R[1] * pk;
  const pb = R[4] * pk;
  const pc = R[7] * pk;
  const pn = u.pn;
  pn.x = pa - Math.floor(pa);
  pn.y = pb - Math.floor(pb);
  pn.z = pc - Math.floor(pc);
  // The colour wave (pass 3, W1): the white balance's window is two dials (`neutralFrom` and `neutralTo`, degrees; his 10 and
  // 3), worked as their sines here (round 2's finisher's window was 35 and 15 degrees, sines 0.574 and 0.259, written in).
  // 12 degrees' sine (0.208) is the ambient's.
  const sLo = Math.sin(L.neutralTo * DEG);
  const sHi = Math.sin(L.neutralFrom * DEG);
  const span = sHi - sLo > 1e-4 ? sHi - sLo : 1e-4;
  const d0 = (sunY - sLo) / span;
  const d = d0 < 0 ? 0 : d0 > 1 ? 1 : d0;
  u.l11.y = L.sunNeutral * d * d * (3 - 2 * d);
  const e0 = 1 - sunY / 0.208;
  const e = e0 < 0 ? 0 : e0 > 1 ? 1 : e0;
  u.l11.z = 1 + (L.duskAmbient - 1) * e * e * (3 - 2 * e);
}

/**
 * The look wave, round 1: the rim's share now, its own and `rimLow`'s eased in as the sun's sine falls from 15 degrees' (0.26)
 * to the horizon, held under 0.95. Worked into the field in place (a number handed back would be a number made).
 */
function writeRimNow(u: CloudMarchUniforms, sunY: number): void {
  const L = CLOUD_LOOK;
  const t0 = 1 - sunY / 0.26;
  const t = t0 < 0 ? 0 : t0 > 1 ? 1 : t0;
  const r = L.rim + L.rimLow * t * t * (3 - 2 * t);
  u.l7.x = r < 0.95 ? r : 0.95;
}

/** Degrees to radians (the white balance's window). */
const DEG = Math.PI / 180;

/**
 * The colour wave (pass 3, W1): the most short steps the fine surface step takes into a cloud past the stretch it walked again,
 * whatever optical depth it has crossed (a thin wisp never holds a ray at the short step). Not a look: the walk's bound.
 */
export const SURFACE_INNER_MOST = 8;

/** The session's one set (every chain's pass reads the same objects). */
export const CLOUD_U: CloudMarchUniforms = newUniforms();

/**
 * The look's and the march's dials into their vectors (a frame's, in place), field by field: a vector's `set` hands its
 * numbers across a call the compiler may leave out, each a number made.
 */
export function writeDials(u: CloudMarchUniforms): void {
  const T = CLOUD_TUNE;
  const L = CLOUD_LOOK;
  const t0 = u.t0;
  t0.x = T.steps;
  t0.y = T.nearStep;
  t0.z = T.nearReach;
  t0.w = T.grow;
  const t1 = u.t1;
  t1.x = T.farStep;
  t1.y = T.reach;
  t1.z = T.lightReach;
  t1.w = T.minTransmittance;
  u.t2.x = T.clearGrow;
  u.t2.y = T.depthMatch;
  // The look wave, round 3: the air between the eye and a cloud, a share (the composite's).
  u.t2.z = L.airFront;
  // Pass 3, W2b: the most a step grows over clear map (the march's constant 8 until now), never under one.
  u.t2.w = T.growMost > 1 ? T.growMost : 1;
  // Pass 3, W2b fix 2: how much the air over or under a heap's own column counts as clear for that growth, and whether a grown
  // step that meets cloud has its edge searched wherever the search's reach is past.
  u.t11.y = T.growOverTops;
  u.t11.z = T.growSearch;
  const l0 = u.l0;
  l0.x = L.sigma;
  l0.y = L.erosion;
  l0.z = L.edgeHard;
  l0.w = L.edgeSoft;
  const l1 = u.l1;
  l1.x = L.wispyBand;
  l1.y = L.shapeTile;
  l1.z = L.detailTile;
  l1.w = L.curl;
  const l2 = u.l2;
  l2.x = L.forward;
  l2.y = L.back;
  l2.z = L.forwardShare;
  l2.w = L.albedo;
  const l3 = u.l3;
  l3.x = L.octaveExtinction;
  l3.y = L.octaveLight;
  l3.z = L.octavePhase;
  l3.w = L.powder;
  const l4 = u.l4;
  l4.x = L.powderDepth;
  l4.y = L.ambient;
  l4.z = L.belly;
  l4.w = L.cone;
  const l5 = u.l5;
  l5.x = L.carve;
  l5.y = L.tallness;
  l5.z = L.taperFrom;
  l5.w = L.anvilPower;
  const l6 = u.l6;
  l6.x = L.anvilFrom;
  l6.y = L.anvilTo;
  l6.z = L.bite;
  l6.w = L.softBite;
  // The look wave, round 1 (the rim's share now is `writeRimNow`'s, from the sun).
  const l7 = u.l7;
  l7.y = L.rimSharp;
  l7.z = L.glow;
  l7.w = L.rimsByDepth;
  const l8 = u.l8;
  l8.x = L.skyAbove;
  l8.y = L.skyFill;
  l8.z = L.skyLeast;
  l8.w = L.skyBorrow;
  const t3 = u.t3;
  t3.x = T.probe;
  t3.y = T.probeStep;
  t3.z = T.probeAfter;
  const cr = T.curveRadius;
  t3.w = cr > 0 ? 1 / (2000 * cr) : 0;
  const t4 = u.t4;
  t4.x = T.detailNear;
  const df = T.detailNear + 1;
  t4.y = T.detailFar > df ? T.detailFar : df;
  // The look wave, round 2 (the colour's shares now are `writeEvolve`'s, from the sun).
  t4.z = T.fineNear > 1 ? T.fineNear : 1;
  // The finisher: where the hashed jitter takes over from the interleaved noise, metres.
  t4.w = T.jitterHashFrom;
  const l9 = u.l9;
  l9.x = L.lean;
  l9.y = L.anvilReach;
  l9.z = L.warp;
  l9.w = T.fineNear > 0 ? L.fine : 0;
  const l10 = u.l10;
  l10.x = L.towerBillow;
  l10.y = L.topHard;
  l10.z = L.baseSoft;
  l10.w = L.streets;
  u.l11.x = L.rainBelly;
  u.l11.w = L.moonLight;
  const l12 = u.l12;
  l12.x = L.lobes;
  l12.y = L.lobeSize;
  l12.z = L.lobeFrom;
  l12.w = L.octaveGain;
  // The colour wave (pass 3, W1): the shade's numbers and the fine surface step's (a count under one is none).
  const l13 = u.l13;
  l13.x = L.octaveThird;
  l13.y = L.octaveBase;
  l13.z = L.rimAdd;
  l13.w = L.groundBounce;
  const t6 = u.t6;
  t6.x = T.surfaceSteps >= 1 ? Math.floor(T.surfaceSteps) : 0;
  t6.y = T.surfaceStep > 1 ? T.surfaceStep : 1;
  t6.z = T.surfaceReach;
  t6.w = T.surfaceDepth;
  // Pass 3, W2a: the deeper skin's heart, the lens's steps and the edge search, the sun's glow and the jitter, the far rim.
  const l14 = u.l14;
  l14.x = L.coreLift;
  l14.y = L.coreFrom;
  // (z: the march's `surfaceSeen`, the least the ray lets through for the edge search and the skin walk to run.)
  l14.z = T.surfaceSeen;
  const t7 = u.t7;
  t7.x = T.lensStep;
  t7.y = T.lensGrow;
  t7.z = Math.floor(Math.max(T.edgeSearch, 0));
  t7.w = T.surfaceFrom;
  const t8 = u.t8;
  t8.x = T.glowStep;
  // (the glow's cosine worked again only when its dial moves: no number worked in a frame that need not be)
  if (GLOW_SEEN[0] !== T.glowDeg) {
    GLOW_SEEN[0] = T.glowDeg;
    GLOW_SEEN[1] = Math.cos(T.glowDeg * DEG);
  }
  t8.y = GLOW_SEEN[1];
  t8.z = T.blueNoise;
  t8.w = T.jitterStart;
  const t9 = u.t9;
  t9.x = T.rimStep;
  t9.y = T.rimFrom;
  t9.z = Math.max(T.rimSpan, 1);
  t9.w = T.rimErode;
  // Pass 3, W2a's fixer: the far rim's most, and (l14.w) a thin type's whole heart.
  const t10 = u.t10;
  t10.x = T.rimReach;
  l14.w = L.coreThin;
  // Pass 3, W2b: the column above at the sample's own height, the edge search's reach (flight mode's own is written by the
  // frame's `prepareReuse`, as the walk's is) and the straddle: its whole depth, nought where it is off.
  t10.y = T.skyAtSample;
  t10.z = T.searchReach;
  t10.w = T.straddle >= 0.5 ? (T.straddleDepth > 0.01 ? T.straddleDepth : 0.01) : 0;
  // The static wave: the held jitter's distance, the clear map's longest stride (on foot's here; the frame's `prepareReuse`
  // writes flight mode's own in flight), the fine steps in cloud.
  const t12 = u.t12;
  t12.x = T.jitterHoldFrom;
  t12.y = T.clearMost;
  t12.z = T.cloudStepK;
  t12.w = T.cloudStepMin;
  const t13 = u.t13;
  t13.x = T.cloudStepEmpty;
  t13.y = T.cloudStepTau;
  // The static wave, part 3: the noise's mip biases, the lit samples' and the light march's (levels; -8 reads level 0 always).
  t13.z = T.noiseMip;
  t13.w = T.lightMip;
  // (t14.x, the trace pixel's angle, is the frame's `sizeTrace`'s.)
  u.t14.y = T.heldSmooth;
  u.t14.z = T.cloudStepDepth;
  u.t14.w = T.heldBlur >= 1 ? (T.heldBlur <= 2 ? T.heldBlur : 2) : 1;
  u.t15.x = T.cloudNear;
  u.t15.y = T.cloudApproach >= 1 ? T.cloudApproach : 1;
  u.t15.w = T.cloudNearFrom;
  // (t15.z, the fine walk's reach, is the frame's `prepareReuse`'s: flight mode's own in flight.)
  u.t16.x = T.cloudApproachMost;
  u.t16.y = T.cloudApproachEase;
}

/** Pass 3, W2a: the glow's reach in degrees last worked and its cosine (NaN before the first). */
const GLOW_SEEN = new Float64Array([NaN, 1]);

/** Pass 3, W2a: the most halvings the edge search takes (its loop's bound; `edgeSearch` moves under it with nothing built). */
export const EDGE_SEARCH_MOST = 6;

/** The static wave: the fine walk's reach on foot, metres (past every layer's reach: the whole march). Not a dial: "everywhere". */
export const CLOUD_FINE_ALL = 1e9;

/**
 * The static wave, part 4: frames of the ordinary fill-in after the history is reset (a cut, a view stood, the clouds turned on)
 * before the far fill-in starts: 48, twelve of each pixel's own rays, so every far pixel holds its own held value before it is
 * kept on it for sixteen frames at a time. Without it, a far pixel kept the guess its neighbours gave it after the reset until
 * its own ray came, then settled over a second (V4's heaps changed by 45 levels within the bench's captures). Not a look: the
 * fill-in's order of work.
 */
export const FAR_WARM = 48;

/**
 * Pass 3, W2b: the length a lit sample stands for (`straddle`): the step's own `ds`, or, where the step straddles a cloud's
 * surface past the walk, the stretch from the edge the search bracketed (the middle of `ea`, the last empty point, and `eb`,
 * the first in cloud) to the step's end `t + ds`, never under nought, taken by the share `on` (nought off or over a thin step,
 * one over an opaque one: `straddleDepth`). One rule for the card (`SHAPE_NODE`) and the node tests (numbers): with it whole,
 * a sample landing short of the edge (its step empty, the next step's stretch reaching back to the edge) and one landing past
 * it hold the same cloud.
 */
export function straddleLengthOf<N>(o: ShapeOps<N>, on: N, t: N, ds: N, ea: N, eb: N): N {
  return o.mix(ds, o.max(o.sub(o.add(t, ds), o.mul(o.add(ea, eb), o.k(0.5))), o.k(0)), on);
}

/**
 * Pass 3, W2b: the share of `straddleDepth` (a step's optical depth) under which no straddle is searched for: 0.06, where the
 * straddle's smoothstep share passes a hundredth (0.0104). Not a look: where its share stops counting, so a thin far step (a
 * cirrus's) costs no search.
 */
export const STRADDLE_FROM = 0.06;

/** The types whose layers reach the storm reach (pass 3, wave 2, maker T): towering cumulus and cumulonimbus, by index. */
export const STORM_TYPES: readonly number[] = [CLOUD_TYPES.indexOf('towering'), CLOUD_TYPES.indexOf('cumulonimbus')];
/** Pass 3, W2b part D: whether each type (by index) is a heap type, wholly cellular (the map's tower factor raises towers from it). */
export const HEAP_TYPE: readonly number[] = CLOUD_TYPES.map((t) => (CLOUD_TYPE_TUNE[t].cells >= 1 ? 1 : 0));

/**
 * Pass 3, wave 2 (maker T): the tier's steps (`u.st`) and each layer's reach and band (`u.rch`) from the packed stack (`count`
 * slots): a drawn layer holding towers now (a storm type's share over a thousandth at the level, from its cuts) reaches
 * `stormReach`, every other `reach`, its fade beginning `fade` of its reach before it. Answers the farthest a drawn layer reaches
 * (the plain reach when none is drawn): the ray's end. Allocates nothing.
 */
export function writeReach(u: CloudMarchUniforms, stack: Float32Array | null, count: number): number {
  writeReachInto(u, stack, count);
  return u.t1.y;
}

/**
 * `writeReach` with the ray's end written into `u.t1.y` rather than answered (Pass 3, W2a's fixer: the pass's frame takes no
 * number back from a call, `flightStepKept`'s lesson; a reach dial moved off a whole number would come back boxed).
 */
export function writeReachInto(u: CloudMarchUniforms, stack: Float32Array | null, count: number): void {
  const T = CLOUD_TUNE;
  const st = u.st;
  st.x = T.steps;
  st.y = T.stepsHorizon;
  st.z = T.lightExtra;
  const V = CLOUD_LAYER_VEC4 * 4;
  let most = 0;
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    const r = u.rch[i];
    const o = i * V;
    const drawn = stack !== null && i < count && stack[o + 7] > 0 && stack[o + 2] > 0;
    let storm = false;
    if (drawn) {
      // Pass 3, W2b part D (part B's checker, item 4): a storm type present at any whole level the weather field spans now
      // (s9.zw, the cuts by level s7 to s9), not the level now alone; and a heap type wherever the map's tower factor grows
      // towers (`towerGain` and `towerShare`), so a tower the factor raises in a plain cumulus deck is seen as far as a storm's.
      const kLo = Math.min(4, Math.max(0, Math.floor(stack[o + 38])));
      const kHi = Math.min(4, Math.max(0, Math.ceil(stack[o + 39])));
      const towersOn = CLOUD_MAP_TUNE.towerGain > 0 && CLOUD_MAP_TUNE.towerShare > 0 && T.towerReach > 0;
      for (let lv = kLo; lv <= kHi; lv++) {
        const c0 = stack[o + 28 + lv];
        const c1 = stack[o + 33 + lv];
        for (let k = 0; k < 3; k++) {
          const share = k === 0 ? c0 : k === 1 ? c1 - c0 : 1 - c1;
          const ty = stack[o + 4 + k];
          if (share > 1e-3 && (ty === STORM_TYPES[0] || ty === STORM_TYPES[1] || (towersOn && HEAP_TYPE[ty] > 0))) storm = true;
        }
      }
    }
    const reach = storm ? T.stormReach : T.reach;
    r.x = reach;
    r.y = reach * (1 - T.fade) - 1;
    r.z = drawn ? stack[o] : 1e9;
    r.w = drawn ? stack[o + 1] : -1e9;
    if (drawn && reach > most) most = reach;
  }
  u.t1.y = most > 0 ? most : T.reach;
}

/**
 * A layer's streak (its types' `stretch` weighed by their shares) and its axis (radians: a fixed angle of its own from its
 * seed and its `turn`, never the wind's heading, which wanders: an axis that turned would sweep the whole field about the
 * drift's origin). Into `out` at `at` as [stretch, angle]. Allocates nothing.
 */
export function streakInto(types: readonly string[], shares: readonly number[], seed: number, turnDeg: number, out: Float64Array, at: number): void {
  let s = 0;
  let w = 0;
  for (let i = 0; i < types.length; i++) {
    const p = CLOUD_TYPE_TUNE[types[i] as CloudTypeId];
    if (!p) continue;
    const k = shares[i] > 0 ? shares[i] : 0;
    s += p.stretch * k;
    w += k;
  }
  out[at] = w > 0 ? s / w : 1;
  out[at + 1] = ((seed % 3600) / 3600) * Math.PI + (turnDeg * Math.PI) / 180;
}

/** `x` modulo `m` into [0, m), in double precision. */
export function wrapInto(x: number, m: number): number {
  const r = x - Math.floor(x / m) * m;
  return r >= m || r < 0 ? 0 : r;
}

/**
 * Each layer's noise frame, in double precision, into `u.off`, `u.off2`, `u.streak`: the camera less the layer's FULL drift,
 * turned onto the layer's streak axis and its along-axis divided by its streak, taken modulo each noise's tile, plus a share
 * of the tile from the layer's seed (so two layers of one type are not one cloud). The card then adds only the sample's place
 * from the camera, turned and divided alike, so a sample's noise coordinate is the same function of its world place in every
 * browser, whatever the camera. `streaks` holds each layer's [stretch, angle]. Allocates nothing.
 */
export function writeOffsets(u: CloudMarchUniforms, stack: Float32Array, count: number, drift: Float64Array | null, streaks: Float64Array, cam: { readonly x: number; readonly z: number }): void {
  // The camera's place read off its own vector here (two numbers handed across the call would be two numbers made).
  const camX = cam.x;
  const camZ = cam.z;
  const V = CLOUD_LAYER_VEC4 * 4;
  const dt = CLOUD_LOOK.detailTile;
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    const on = i < count;
    // The shape noise's tile follows the layer's cell size (the look's tile is a cumulus's of 1,600 m), held to a power of two
    // so the drift's wrap never jumps it: small-celled types (altocumulus, cirrocumulus) take billows to their own scale.
    const cell = on ? stack[i * V + 16] : 1600;
    const raw = CLOUD_LOOK.shapeTile * (cell > 1 ? cell : 1) / 1600;
    const p2 = Math.round(Math.log2(raw > 256 ? raw : 256));
    const st = 2 ** (p2 < 14 ? p2 : 14);
    const s0 = on ? streaks[i * 2] : 1;
    const s = s0 > 0.05 ? s0 : 0.05;
    const a = on ? streaks[i * 2 + 1] : 0;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    // The full drift where the map's maker hands it; the contract's wrapped one otherwise (a streaked layer would then jump
    // once each time the wrap turns over).
    const dx = on ? (drift ? drift[i * 4] : stack[i * V + 12]) : 0;
    const dz = on ? (drift ? drift[i * 4 + 1] : stack[i * V + 13]) : 0;
    const x = camX - dx;
    const z = camZ - dz;
    const along = (x * c + z * sn) / s;
    const across = z * c - x * sn;
    const seed = on ? stack[i * V + 19] : 0;
    // Each fraction worked in line (`v − floor(v)`): a number handed back from a helper the compiler leaves out is one made.
    const ax = seed * 0.6180339887;
    const az = seed * 0.4142135624;
    const ay = seed * 0.7320508076;
    const sx = ax - Math.floor(ax);
    const sz = az - Math.floor(az);
    const sy = ay - Math.floor(ay);
    const off = u.off[i];
    const v0 = along / st + sx;
    const v1 = across / st + sz;
    off.x = v0 - Math.floor(v0);
    off.y = v1 - Math.floor(v1);
    // The detail's frame is turned off the vertical (DETAIL_TURN), so its tile's repeat never stacks as rings up a tower: its
    // offset is the turn of the camera's place less the drift (the vertical measured from each layer's own base needs none).
    const R = DETAIL_TURN;
    const ad = along / dt;
    const cd = across / dt;
    const v2 = R[0] * ad + R[2] * cd + sz;
    const v4 = R[3] * ad + R[5] * cd + sy * 1.7;
    const v3 = R[6] * ad + R[8] * cd + sx;
    off.z = v2 - Math.floor(v2);
    off.w = v3 - Math.floor(v3);
    const o2 = u.off2[i];
    o2.x = sy;
    o2.y = v4 - Math.floor(v4);
    o2.z = c;
    o2.w = sn;
    const sk = u.streak[i];
    sk.x = s;
    sk.y = st;
    // The map read's warp (the look's `warp`): its curl picture is read at a quarter of the shape's frequency (a curl tile over
    // four shape tiles), so its frame is its own, wrapped at four tiles. Read through the shape's frame (wrapped at one tile) and
    // scaled by a quarter, each tile's boundary the camera crossed moved the read by a quarter of the picture, and every cloud's
    // map read jumped at once by up to the warp's 400 m, in both models (2 December, the owner's "cells": a 5 km slide in 100 m
    // steps jumped at 1.9 km apart with the warp on and never with it off).
    const w0 = along / (4 * st) + sx * 0.25;
    const w1 = across / (4 * st) + sz * 0.25;
    sk.z = w0 - Math.floor(w0);
    sk.w = w1 - Math.floor(w1);
    // The shape proof: the composite's frame, as the detail's at the composite's own tile (the profile's program alone reads it).
    const pt = PROFILE_LOOK.noiseTile > 1 ? PROFILE_LOOK.noiseTile : 1;
    const pa = along / pt;
    const pc = across / pt;
    const q0 = R[0] * pa + R[2] * pc + sz;
    const q1 = R[3] * pa + R[5] * pc + sy * 1.7;
    const q2 = R[6] * pa + R[8] * pc + sx;
    const po = u.poff[i];
    po.x = q0 - Math.floor(q0);
    po.y = q1 - Math.floor(q1);
    po.z = q2 - Math.floor(q2);
    po.w = 0;
  }
}

/**
 * The detail noise's frame turned off the world's axes (rows of a rotation, by 0.7 radians about a slanted axis): a tower's wall
 * meets the detail's tile along a slanted line, whose repeat is long, where an upright tile stacked the same frays every
 * 256 m up a nine-kilometre cumulonimbus as rings. Not a dial: the noise's frame.
 */
export const DETAIL_TURN: readonly number[] = (() => {
  const ax = [0.6, 0.48, 0.64];
  const n = Math.hypot(ax[0], ax[1], ax[2]);
  const [x, y, z] = [ax[0] / n, ax[1] / n, ax[2] / n];
  const a = 0.7;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const k = 1 - c;
  return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
})();

// ---------------------------------------------------------------- the density at a point

/** The graph's readers, built once a graph. */
interface Reads {
  face: CloudMapFace;
  shape: Any;
  detail: Any;
  curl: Any;
  off: Any;
  off2: Any;
  streak: Any;
  l0: Any;
  l1: Any;
  l5: Any;
  l6: Any;
  /** Pass 3, wave 2 (maker T): each layer's reach and where its fade begins (`CLOUD_U.rch`). */
  rch: Any;
  /** The look wave, round 1: the sky's light numbers (`CLOUD_U.l8`) and the detail's fade (`t4`). */
  l8: Any;
  t4: Any;
  /** The look wave, round 2: the shape's and the motion's numbers (`CLOUD_U.l9`, `l10`, `l11`, `t5`). */
  l9: Any;
  l10: Any;
  l11: Any;
  t5: Any;
  /** The look wave, round 3: the lobes' numbers and the octaves' gain (`CLOUD_U.l12`). */
  l12: Any;
  /** Pass 3, W2a: the heart's extinction against the rim's and the cut's share by which it is whole (`CLOUD_U.l14`). */
  l14: Any;
  /** Pass 3, W2a: the far rim's numbers (`CLOUD_U.t9`; w the erosion's ease a whole widening). */
  t9: Any;
  /** Pass 3, W2a's fixer: the far rim's most (`CLOUD_U.t10`). */
  t10: Any;
  /** Pass 3, W2b part C: the map's base channel's scale (`CLOUD_U.t11`). */
  t11: Any;
  /** The static wave, part 3: the noise's mip biases (`CLOUD_U.t13.zw`). */
  t13: Any;
  /**
   * The shape proof: the profile model's reads, present in its program alone: the noise composite, its frames and clock, the
   * types' curves, the look's dials (`CLOUD_U.pl0` to `pl4`, `pn`, `pm`, `poff`, `ptypes`).
   */
  prof?: { composite: Any; pl0: Any; pl1: Any; pl2: Any; pl3: Any; pl4: Any; pl5: Any; pn: Any; pm: Any; poff: Any; ptypes: Any };
}

/** The shape proof: the profile look's dials as the card reads them (`CLOUD_U.pl0` to `pl4`), for `profileAt` and the light terms. */
function profileLookNodes(P: NonNullable<Reads['prof']>, erosion?: Any): ProfileLook<Any> {
  return { sigma: P.pl0.x, baseStep: P.pl0.y, erosion: erosion ?? P.pl0.z, wispyBand: P.pl0.w, billowFine: P.pl1.x, sharpen: P.pl1.y, anvilFrom: P.pl1.z, anvilTo: P.pl1.w, anvilPower: P.pl2.x, ambientDepth: P.pl2.y, ambientPower: P.pl2.z, ambientLeast: P.pl2.w, glow: P.pl3.x, glowPower: P.pl3.y, glowBase: P.pl3.z, relaxAway: P.pl3.w, relaxToward: P.pl4.x, body: P.pl5.z };
}

/**
 * Pass 3, W2b part C: a heap's own base, world y, from its layer's base `s0x` and the map's base channel `enc` (0.5 the
 * layer's; `baseEncOf`'s 0.5 + 0.5 · metres / scale), at the channel's scale in metres (`CLOUD_FEED.baseScale`), held a metre
 * under the layer's top `s0y`; and a point's height share of its own column, from that base to the layer's top (the base moves,
 * the top the layer's: a heap whose air condenses lower stands taller, one whose air condenses higher shorter, as a real deck's
 * tops are held by the air above while its bases follow the dew point). One rule for the card (`SHAPE_NODE`) and the node tests.
 */
export function heapBaseOf<N>(o: ShapeOps<N>, s0x: N, s0y: N, enc: N, scale: N): N {
  return o.min(o.add(s0x, o.mul(o.sub(o.mul(enc, o.k(2)), o.k(1)), scale)), o.sub(s0y, o.k(1)));
}
export function heapShareOf<N>(o: ShapeOps<N>, y: N, b0: N, s0y: N): N {
  return o.div(o.sub(y, b0), o.max(o.sub(s0y, b0), o.k(1)));
}

/**
 * The look wave, round 1: the density's three forms. `full` the march's lit samples (the detail, faded out with distance, and
 * the optical depth of its own cell's column above the point for the sky's light); `light` the light march's (no detail, the
 * erosion its mean); `probe` the cheap first pass's (no detail and no erosion at all, so it is never less than the full
 * shape: it cannot miss a cloud the full shape draws). The look wave, round 3: `lightNear` the light march's first steps,
 * `light` with the lobes read, so a lobe shades its own crevice (the light from the density drawn); `light` takes the lobes'
 * mean (none) on the far steps, which span several lobes; `probe` takes their most.
 */
type DensityForm = 'full' | 'light' | 'lightNear' | 'probe';

/**
 * The look wave, round 3: how many of the light march's first steps read the lobes (`lightNear`): 2, the steps at some 18 and
 * 63 m whose stretch is within a lobe's size; the farther ones span several lobes and take their mean. Not a look number: the
 * light march's layout, as `LIGHT_STEPS` is.
 */
export const LOBE_LIGHT_STEPS = 2;

/**
 * The cloud at a point `p` (metres from the camera, vec3) whose world height is `y`, as a function of the program: every layer
 * whose band holds it read from the map and shaped, their extinctions summed. Answers vec4(extinction per metre, the height
 * share it was weighed at, the most map cover met, the layer that gave the most). `detail` false leaves the detail volume unread (the light march's cheap
 * samples, the erosion at its middle). Every picture is read at a named level, so it may run inside the march's loops.
 * Pass 3, wave 2 (maker T): a layer is read only within its own reach and fades out over the last `fade` of it (the storm
 * reach for a layer holding towers), so the march's end is no line; and the layer that gave the most is said, so the ray's
 * drift is its own layer's.
 */
function densityFn(R: Reads, form: DensityForm, model = 0): Any {
  const face = R.face;
  const detail = form === 'full';
  const lobed = form === 'full' || form === 'lightNear';
  const tag = form === 'full' ? 'V' : form === 'light' ? 'L' : form === 'lightNear' ? 'N' : 'Q';
  // The shape proof: the profile model's program (`model` 1) builds this function with the profile's density in the layer loop
  // in place of today's (`shapeOf`); every other line is today's. Two programs, keyed on the model, never a branch on the card.
  const P = model === 1 ? R.prof : undefined;
  return Fn((args: Any[]) => {
    // The static wave, part 3: the footprint `fp` (metres) the read stands for, last of the inputs: the trace pixel's width at
    // the sample for the lit samples, the edge searches and the cheap pass (the probe reads at the full read's level, so it
    // never misses a cloud the full read draws); the light step's own length, never under the pixel's, for the light march.
    // (Three hands a laid-out function's inputs as an iterable, not an array: read in order, never by index.)
    const list = [...args];
    const [p, y] = list;
    const ym = detail ? list[2] : undefined;
    const rw = detail ? list[3] : undefined;
    const fp = detail ? list[4] : list[2];
    const mipB = form === 'full' || form === 'probe' ? R.t13.z : R.t13.w;
    const lfp = log2(max(fp, 1e-3)).add(mipB).toVar(`swgCloud${tag}Lfp`);
    const sigma = float(0).toVar(`swgCloud${tag}Sig`);
    const hw = float(0).toVar(`swgCloud${tag}Hw`);
    const cov = float(0).toVar(`swgCloud${tag}Cov`);
    // The look wave, round 1: the optical depth of the cloud over the point in its own cells' columns (the full form's alone).
    const upTau = float(0).toVar(`swgCloud${tag}Up`);
    // Pass 3, wave 2 (maker T): how far the point is, the most a layer gave and which.
    const far = length(p).toVar(`swgCloud${tag}Far`);
    const most = float(0).toVar(`swgCloud${tag}Most`);
    const mostL = float(0).toVar(`swgCloud${tag}MostL`);
    // The static wave: the most any layer's point stands inside its cover cut (`ShapeExtra.margin`, widths of the cut's band;
    // under nought outside), the full form's alone, answered in y where there is no cloud (the march walks finely near cloud).
    const marg = float(-8).toVar(`swgCloud${tag}Marg`);
    // The shape proof: the profile's depth `dim` weighed by each layer's extinction, the full form's alone (the light reads it).
    const dimW = P && detail ? float(0).toVar(`swgCloud${tag}DimW`) : null;
    const layers = int(face.frame.x);
    Loop({ start: int(0), end: layers, type: 'int', condition: '<', name: 'li' }, ({ li }: Any) => {
      const s0 = vec4(face.slot(li, 0)).toVar(`swgCloud${tag}S0`);
      const s1 = vec4(face.slot(li, 1)).toVar(`swgCloud${tag}S1`);
      const rc = vec4(R.rch.element(li)).toVar(`swgCloud${tag}Rc`);
      // Pass 3, W2b part C: from as far under the layer's base as a heap's own base may stand (`t11.x`, the map's base scale).
      If(s1.w.greaterThan(0.5).and(y.greaterThan(s0.x.sub(R.t11.x))).and(y.lessThan(s0.y)).and(far.lessThan(rc.x)), () => {
        // The look wave, round 2: the cloud leans downwind (`lean`, by the layer's own drift, more in a stronger wind): the map is
        // read upwind of the point by its height over the base, so a tower's top stands downwind of its foot.
        const wv = vec4(face.slot(li, 3)).zw;
        const wl = length(wv);
        const wd = wv.div(max(wl, 1e-3)).toVar(`swgCloud${tag}Wd`);
        const upM = y.sub(s0.x);
        const lean = R.l9.x.mul(min(wl.mul(0.1), 2)).mul(upM);
        // The look wave, round 2: the map's read warped sideways by the curl picture walked up the column (`warp`), so a tower's
        // wall bulges in lobes up its height instead of standing as its cell's cylinder, and a sheet's lattice-aligned gaps lose
        // their straight edges. The curl is read in the layer's own noise frame (its place a function of the world, as the shape's).
        const o2W = vec4(R.off2.element(li));
        const skW = vec4(R.streak.element(li));
        // A curl tile over four shape tiles (some 8 km for a cumulus) and walked about a third of a tile up a 9 km tower: at two
        // tiles a shape tile its fine cells shredded the walls into streaks (a warp's change over a cell must stay under the cell).
        // Read in the warp's own frame, wrapped at those four tiles (`streak.zw`, `writeOffsets`), so a wrap of its offset moves
        // the read by a whole picture and the camera crossing a shape tile's boundary moves nothing.
        const wa = p.x.mul(o2W.z).add(p.z.mul(o2W.w)).div(skW.x).div(skW.y.mul(4)).add(skW.z);
        const wc = p.z.mul(o2W.z).sub(p.x.mul(o2W.w)).div(skW.y.mul(4)).add(skW.w);
        const wy = upM.div(skW.y.mul(R.l5.y)).add(o2W.x);
        const wq = vec4(R.curl.sample(vec2(wa, wc).add(vec2(wy.mul(0.35), wy.mul(-0.27)))).level(0)).xy.mul(2).sub(1);
        const mp = p.sub(vec3(wd.x, 0, wd.y).mul(lean)).add(vec3(wq.x, 0, wq.y).mul(R.l9.z)).toVar(`swgCloud${tag}Mp`);
        const m = vec4(face.sample(li, mp)).toVar(`swgCloud${tag}M`);
        const h0 = upM.div(max(s0.y.sub(s0.x), 1));
        // The look wave, round 2: an anvil spreads past its tower's cell downwind (`anvilReach`): in its window the map is read
        // again upwind by the reach eased up the window, and the more cover of the two taken (a layer whose types hold no anvil
        // reads nothing more).
        const ta0 = int(s1.x);
        const anv = max(max(vec4(face.typeSlot(ta0, 0)).w, vec4(face.typeSlot(int(s1.y), 0)).w), vec4(face.typeSlot(int(s1.z), 0)).w);
        const aw = smoothstep(R.l6.x.sub(0.15), R.l6.y, h0).mul(anv).toVar(`swgCloud${tag}Aw`);
        // The shape proof: where the map was read (the anvil's upwind place where that read wins), so the third slice is read
        // at the same place (else an anvil has cover and no grade, and draws nothing past its tower). The profile's alone.
        const mq = P ? vec3(mp).toVar(`swgCloud${tag}Mq`) : null;
        If(aw.mul(R.l9.y).greaterThan(50), () => {
          const at2 = mp.sub(vec3(wd.x, 0, wd.y).mul(R.l9.y.mul(aw)));
          const m2 = vec4(face.sample(li, at2)).toVar(`swgCloud${tag}M2`);
          If(m2.x.greaterThan(m.x), () => {
            m.assign(m2);
            if (mq) mq.assign(at2);
          });
        });
        // Pass 3, W2b part C: the height share of the heap's own column, from its own base (the map's b: `baseSpread` either
        // way about the layer's, close within a group and apart between air masses) to the layer's top, so the sky no longer
        // stands on one plane. The shape noise's frame stays the layer's (a heap's billows do not slide as its base moves).
        const b0 = float(heapBaseOf(SHAPE_NODE, s0.x, s0.y, m.z, R.t11.x)).toVar(`swgCloud${tag}B0`);
        const h = float(heapShareOf(SHAPE_NODE, y, b0, s0.y)).toVar(`swgCloud${tag}H`);
        // Pass 3, W2b fix 2 (the realism checker's defect 1): the map's cover met counts toward "cloud here" (the step's growth
        // stops) only where the point stands within the place's own column, its base to the most its top can reach (the map's top,
        // the types' reach never over one); over a heap's top or under its base the shape is nought whatever the cover, so that air
        // is clear and the step grows through it as over clear map (`growOverTops`, t11.y; 0 counts the cover at every height, as
        // before). Since part B's heaps stand 18 to 40% of a band as tall as the deck's tallest type, a ray from above a closed
        // low deck (Naboo at level 2, flown at 3 km) walked the empty air over its tops at the distance's own step and spent its
        // steps before it reached them: the deck vanished but for the towers that rose to the camera, cut square at the spot's rim.
        const inCol = select(h.greaterThanEqual(0).and(h.lessThanEqual(max(m.w, 0.02))), float(1), float(1).sub(R.t11.y));
        cov.assign(max(cov, m.x.mul(inCol)));
        If(m.x.greaterThan(1e-3), () => {
          const w = vec3(face.weights(li, m.y)).toVar(`swgCloud${tag}W`);
          const ta = int(s1.x);
          const tb = int(s1.y);
          const tc = int(s1.z);
          const blend = (k: number): Any => vec4(face.typeSlot(ta, k)).mul(w.x).add(vec4(face.typeSlot(tb, k)).mul(w.y)).add(vec4(face.typeSlot(tc, k)).mul(w.z));
          const q0 = blend(0).toVar(`swgCloud${tag}P0`);
          const q1 = blend(1).toVar(`swgCloud${tag}P1`);
          const q2 = blend(2).toVar(`swgCloud${tag}P2`);
          // The types' column in the layer (`ShapeProfile.reach`): the blended thickness over the tallest of the three slots'.
          const reach = q2.w.div(max(max(vec4(face.typeSlot(ta, 2)).w, vec4(face.typeSlot(tb, 2)).w), max(vec4(face.typeSlot(tc, 2)).w, 1))).toVar(`swgCloud${tag}Reach`);
          if (P && mq) {
            // ---- The shape proof: the profile model's density (`cloudProfile.ts`' `profileAt`, its node operations): the body
            // from the map's two dimensions (the vertical profile by the types' curves times the graded cover, the third slice
            // read where the cover was), value-eroded by the noise composite, sharpened, times the type's, the layer's and the
            // cloud's own density (the third slice's per-cloud scale). WIRING section 2.
            const g3 = vec4(face.sampleProfile(li, mq)).toVar(`swgCloud${tag}G3`);
            const pcv = (k: number): Any => vec4(P.ptypes.element(ta.mul(PROFILE_TYPE_VEC4).add(k))).mul(w.x).add(vec4(P.ptypes.element(tb.mul(PROFILE_TYPE_VEC4).add(k))).mul(w.y)).add(vec4(P.ptypes.element(tc.mul(PROFILE_TYPE_VEC4).add(k))).mul(w.z));
            const c0 = pcv(0).toVar(`swgCloud${tag}PC0`);
            const c1 = pcv(1).toVar(`swgCloud${tag}PC1`);
            const pt: ProfileType<Any> = { baseFloor: c0.x, baseRamp: c0.y, topFrom: c0.z, topMid: c0.w, topCut: c1.x, wispyAt: c1.y, billow: q1.y, erosion: q1.z, anvil: q0.w, density: q2.x, reach };
            // The noise: the full form reads the composite at the trace pixel's footprint (the static wave's rule, its bias
            // `noiseMip`), in the detail's turned frame at the composite's own tile, curled at the base as the detail is and
            // churning on its clock; the light march's forms take each channel at its mean, and the probe erodes nothing (so it
            // is never under the full form: the edge search cannot miss).
            let nz: Any = P.pm;
            if (detail) {
              const po2 = vec4(R.off2.element(li)).toVar(`swgCloud${tag}PO2`);
              const pskv = vec4(R.streak.element(li)).toVar(`swgCloud${tag}PSk`);
              const pAlong = p.x.mul(po2.z).add(p.z.mul(po2.w)).div(pskv.x).toVar(`swgCloud${tag}PAl`);
              const pAcross = p.z.mul(po2.z).sub(p.x.mul(po2.w)).toVar(`swgCloud${tag}PAc`);
              const pUp = y.sub(s0.x);
              const pO = vec4(R.off.element(li));
              const sxz = vec2(pAlong.div(pskv.y).add(pO.x), pAcross.div(pskv.y).add(pO.y));
              const cu = vec4(R.curl.sample(sxz.mul(4).add(vec2(R.t5.w, R.t5.w.negate()))).level(0)).xy.mul(2).sub(1);
              const bend = R.l1.w.mul(float(1).sub(h));
              const tile = P.pn.w;
              const da = pAlong.add(cu.x.mul(bend)).div(tile);
              const du = pUp.div(tile);
              const dc = pAcross.add(cu.y.mul(bend)).div(tile);
              const T3 = DETAIL_TURN;
              const pOf = vec4(P.poff.element(li));
              const cuv = vec3(da.mul(T3[0]).add(du.mul(T3[1])).add(dc.mul(T3[2])).add(pOf.x), da.mul(T3[3]).add(du.mul(T3[4])).add(dc.mul(T3[5])).add(pOf.y), da.mul(T3[6]).add(du.mul(T3[7])).add(dc.mul(T3[8])).add(pOf.z)).add(P.pn.xyz).toVar(`swgCloud${tag}Cuv`);
              const lodC = lfp.sub(log2(tile.mul(1 / CLOUD_NOISE_SIZES.composite))).toVar(`swgCloud${tag}LodC`);
              nz = vec4(P.composite.sample(cuv).level(clamp(lodC, 0, CLOUD_NOISE_LEVELS.composite - 1))).toVar(`swgCloud${tag}Nz`);
            }
            const plook = profileLookNodes(P, form === 'probe' ? float(0) : undefined);
            // The graded cover lifted or lowered for the fair comparison (`coverLift`, this model's alone: the look's and the
            // type's own, blended by the map's weights as the curves are).
            const grade = float(liftGradeOf(SHAPE_NODE, g3.x, P.pl4.y.add(c1.z))).toVar(`swgCloud${tag}Grade`);
            // Guerrilla's order (`body`, pl5.z, 2 December): today's 3D base shape, read in the layer's own frame as today's model
            // reads it, where the dial asks for it alone, so the profile costs what it did with the dial at nought.
            const pBase = float(1).toVar(`swgCloud${tag}PBase`);
            If(P.pl5.z.greaterThan(1e-3), () => {
              const bo = vec4(R.off.element(li));
              const bo2 = vec4(R.off2.element(li));
              const bsk = vec4(R.streak.element(li));
              const bAlong = p.x.mul(bo2.z).add(p.z.mul(bo2.w)).div(bsk.x);
              const bAcross = p.z.mul(bo2.z).sub(p.x.mul(bo2.w));
              const bTile = bsk.y;
              const buv = vec3(bAlong.div(bTile).add(bo.x), upM.div(bTile.mul(R.l5.y)).add(bo2.x), bAcross.div(bTile).add(bo.y));
              const bLod = lfp.sub(log2(bTile.mul(1 / CLOUD_NOISE_SIZES.shape)));
              const bLow = vec4(R.shape.sample(buv).level(clamp(bLod, 0, CLOUD_NOISE_LEVELS.shape - 1)));
              // `shapeOf`'s low: the Worley octaves' sum, and the Perlin-Worley dilated by it (Schneider's remap from [wf − 1, 1]),
              // mixed by the type's billow.
              const bWf = bLow.y.mul(0.625).add(bLow.z.mul(0.25)).add(bLow.w.mul(0.125));
              const bBillows = clamp(bLow.x.sub(bWf.sub(1)).div(max(float(2).sub(bWf), 1e-5)), 0, 1);
              pBase.assign(mix(bWf, bBillows, q1.y));
            });
            const pin: ProfileIn<Any> = { h, top: m.w, grade, cloudScale: g3.y, layerDensity: s0.z, wispy: nz.x, wispyFine: nz.y, billowy: nz.z, billowyFine: nz.w, base: pBase };
            const pa = profileAt(SHAPE_NODE, pin, pt, plook, {} as ProfileAt<Any>);
            // Faded out over the last of its reach, as today's.
            const fadeK = float(1).sub(smoothstep(rc.y, rc.x, far));
            const pd = float(pa.sigma).mul(fadeK).toVar(`swgCloud${tag}D`);
            sigma.addAssign(pd);
            hw.addAssign(pd.mul(h));
            if (detail && dimW) {
              // The march's approach reads the profile's own margin (the static wave's `ShapeExtra.margin` in today's model):
              // the profile less the bite over `nearBand`, far outside the cloud's column or the map's grade.
              const inside = select(h.greaterThanEqual(0).and(h.lessThan(max(m.w.mul(reach), 0.02))).and(grade.greaterThan(0)), float(1), float(0));
              marg.assign(max(marg, profileMarginOf(SHAPE_NODE, pa.dim, pa.bite, inside, P.pl4.z)));
              dimW.addAssign(pd.mul(pa.dim));
              // The cloud over the point in its own column for the sky's light, as today's: the grade for the cover, the
              // profile's extinction and the cloud's own scale.
              const span = max(s0.y.sub(b0), 1);
              const colM = max(m.w.mul(reach), 0.02).mul(span);
              const above = max(b0.add(colM).sub(ym), 0);
              const belly = R.l11.x.mul(smoothstep(2500, 8000, colM)).mul(float(1).sub(smoothstep(0, 0.35, ym.sub(b0).div(colM))));
              upTau.addAssign(grade.mul(q2.x).mul(s0.z).mul(g3.y).mul(P.pl0.x).mul(R.l8.y).mul(above).add(belly.mul(grade)).mul(fadeK));
            }
            If(pd.greaterThan(most), () => {
              most.assign(pd);
              mostL.assign(float(li));
            });
            return;
          }
          // The layer's noise frame: its streak axis turned, its along-axis divided by its streak, its offsets the main thread's.
          const o = vec4(R.off.element(li)).toVar(`swgCloud${tag}O`);
          const o2 = vec4(R.off2.element(li)).toVar(`swgCloud${tag}O2`);
          const sk = vec4(R.streak.element(li)).x;
          const along = p.x.mul(o2.z).add(p.z.mul(o2.w)).div(sk).toVar(`swgCloud${tag}Al`);
          const across = p.z.mul(o2.z).sub(p.x.mul(o2.w)).toVar(`swgCloud${tag}Ac`);
          const up = y.sub(s0.x);
          const sTile = vec4(R.streak.element(li)).y;
          const suv = vec3(along.div(sTile).add(o.x), up.div(sTile.mul(R.l5.y)).add(o2.x), across.div(sTile).add(o.y)).toVar(`swgCloud${tag}Suv`);
          // The static wave, part 3: the shape read at the level whose texel (the layer's tile over 128) is the footprint, by its bias.
          const lodS = lfp.sub(log2(sTile.mul(1 / CLOUD_NOISE_SIZES.shape))).toVar(`swgCloud${tag}LodS`);
          const low = vec4(R.shape.sample(suv).level(clamp(lodS, 0, CLOUD_NOISE_LEVELS.shape - 1))).toVar(`swgCloud${tag}Low`);
          // The look wave, round 3: the round lobes (`lobes`, L12.x). The shape volume's two coarser Worley octaves (4 and 8 cells a
          // tile) read again in a frame as tall as wide, at a whole power of two `kf` of the tile's frequency picked from the layer's
          // thickness (the larger lobes some `lobeSize` at 1.5 km, by the root of the thickness), so each wrap of the offsets moves
          // the read by whole tiles and the drift never jumps it. Unread with the dial at 0. After the owner's Nubis Cubed demo.
          const lobe = float(0).toVar(`swgCloud${tag}Lobe`);
          if (lobed) {
            If(R.l12.x.greaterThan(0), () => {
              const want = R.l12.y.mul(sqrt(max(s0.y.sub(s0.x), 1).div(1500)));
              const kf = exp2(max(round(log2(sTile.div(want.mul(4)))), 0));
              const lv = vec3(along.div(sTile).add(o.x), up.div(sTile).add(o2.x), across.div(sTile).add(o.y)).mul(kf);
              // (read `kf` times finer: its level that many octaves above the shape's)
              const lb = vec4(R.shape.sample(lv).level(clamp(lodS.add(log2(kf)), 0, CLOUD_NOISE_LEVELS.shape - 1)));
              lobe.assign(lb.y.mul(0.65).add(lb.z.mul(0.35)).sub(LOBE_MEAN));
            });
          }
          let det: Any;
          if (detail) {
            // The look wave, round 1: the detail by distance. Past `detailNear` it fades to its mean (0.5 a channel, the light
            // march's), and past `detailFar` its two reads are skipped: there a trace pixel spans more than its finest cells.
            // Pass 3, W2a: and faded toward its mean with the march's step (`rimErode` of the far rim's widening `rw`), so the
            // eroded fringe past a far heap's skin, which a long step hits or misses, is prefiltered as the far field already is.
            const dw = float(1).sub(smoothstep(R.t4.x, R.t4.y, far)).mul(float(1).sub(clamp(rw.mul(R.t9.w), 0, 1))).toVar(`swgCloud${tag}Dw`);
            det = vec4(0.5, 0.5, 0.5, 1).toVar(`swgCloud${tag}Det`);
            If(dw.greaterThan(0), () => {
              // The curl turns the detail's samples about, most at the base, none at the top.
              const dTile = R.l1.z;
              // The look wave, round 2: the curl turns on its own clock (`t5.w`, a share of its tile), so the frays change. Its
              // finisher: walked along the diagonal (w, -w), so each wrap of `t5.w` moves the read by whole tiles on both axes; a
              // y of 0.618 w jumped every turned fray at once each wrap (every 1280 s at the starts).
              const cu = vec4(R.curl.sample(suv.xz.mul(4).add(vec2(R.t5.w, R.t5.w.negate()))).level(0)).xy.mul(2).sub(1);
              const bend = R.l1.w.mul(float(1).sub(h));
              const da = along.add(cu.x.mul(bend)).div(dTile);
              const du = up.div(dTile);
              const dc = across.add(cu.y.mul(bend)).div(dTile);
              const T3 = DETAIL_TURN;
              // The look wave, round 2: the detail rises through the shape on its own clock (`t5.xyz`, `evolve`).
              const duv = vec3(da.mul(T3[0]).add(du.mul(T3[1])).add(dc.mul(T3[2])).add(o.z), da.mul(T3[3]).add(du.mul(T3[4])).add(dc.mul(T3[5])).add(o2.y), da.mul(T3[6]).add(du.mul(T3[7])).add(dc.mul(T3[8])).add(o.w)).add(R.t5.xyz).toVar(`swgCloud${tag}Duv`);
              // The static wave, part 3: the detail at the level whose texel (its tile over 32) is the footprint, by its bias.
              const lodD = lfp.sub(log2(dTile.mul(1 / CLOUD_NOISE_SIZES.detail))).toVar(`swgCloud${tag}LodD`);
              const dv = vec4(R.detail.sample(duv).level(clamp(lodD, 0, CLOUD_NOISE_LEVELS.detail - 1))).toVar(`swgCloud${tag}Dv`);
              // The look wave, round 2: within the tier's `fineNear` the detail at four times its frequency laid over (`fine`).
              const fw = R.l9.w.mul(float(1).sub(smoothstep(R.t4.z.mul(0.5), R.t4.z, far)));
              If(fw.greaterThan(0), () => {
                dv.assign(mix(dv, vec4(R.detail.sample(duv.mul(4)).level(clamp(lodD.add(2), 0, CLOUD_NOISE_LEVELS.detail - 1))), fw));
              });
              det.assign(mix(vec4(0.5, 0.5, 0.5, 1), dv, dw));
            });
          } else det = vec4(0.5, 0.5, 0.5, 1);
          const ex: ShapeExtra<Any> = { margin: null };
          const d = shapeOf(
            SHAPE_NODE,
            // The look wave, round 2: the street rows across the layer's axis (one a shape tile, warped by the coarse Worley).
            // The look wave, round 3: the lobes read (the lit samples and the light march's first steps), their most (the cheap
            // pass: never less than the full shape's), or their mean (the light march's far steps).
            // Pass 3, W2a: the full form's rim widened by the march's step (`rw`, the caller's `rimStep` share).
            { h, cover: m.x, top: m.w, edge: s0.w, layerDensity: s0.z, low0: low.x, low1: low.y, low2: low.z, low3: low.w, det0: det.x, det1: det.y, det2: det.z, street: cos(suv.z.add(low.y.sub(0.5).mul(0.6)).mul(Math.PI * 2)).mul(0.5).add(0.5), lobe: lobed ? lobe : form === 'probe' ? float(1 - LOBE_MEAN) : undefined, rimWiden: detail ? rw : undefined, rimReach: detail ? R.t10.x : undefined },
            { rise: q0.x, fallFrom: q0.y, fallTo: q0.z, anvil: q0.w, billow: q1.y, erosion: q1.z, taper: q2.z, density: q2.x, reach },
            // The look wave, round 1: the cheap pass's shape has no erosion (never less than the full shape's). Pass 3, W2a: the
            // heart's extinction raised over the rim's (`coreLift`), every form alike, so the light march's self-shadow holds.
            { sigma: R.l0.x, erosion: form === 'probe' ? float(0) : R.l0.y, edgeHard: R.l0.z, edgeSoft: R.l0.w, wispyBand: R.l1.x, carve: R.l5.x, taperFrom: R.l5.z, anvilFrom: R.l6.x, anvilTo: R.l6.y, anvilPower: R.l5.w, bite: R.l6.z, softBite: R.l6.w, towerBillow: R.l10.x, topHard: R.l10.y, baseSoft: R.l10.z, streets: R.l10.w, lobes: R.l12.x, lobeFrom: R.l12.z, coreLift: R.l14.x, coreFrom: R.l14.y, coreThin: R.l14.w },
            detail ? ex : undefined,
          );
          if (detail && ex.margin !== null) marg.assign(max(marg, ex.margin));
          // Pass 3, wave 2 (maker T): faded out over the last of its reach.
          const dd = float(d).mul(float(1).sub(smoothstep(rc.y, rc.x, far))).toVar(`swgCloud${tag}D`);
          sigma.addAssign(dd);
          hw.addAssign(dd.mul(h));
          if (detail) {
            // The look wave, round 1: the cloud over the point in its cell's own column (the map's cover and cell top the sample
            // already read: no read more), its share `skyFill` counted as cloud at the types' and the layer's density, to the
            // column's top. The sky's light through it is `skyLightOf`'s.
            // Pass 3, W2b part C: the heap's own column, from its own base.
            const span = max(s0.y.sub(b0), 1);
            const colTop = b0.add(max(m.w.mul(reach), 0.02).mul(span));
            // The look wave, round 2 (the lattice): the column above from the step's unjittered middle (`ym`), never the
            // sample's jittered height: on far steps of hundreds of metres the jitter moved the depth above by as much, and
            // exp() of it printed the jitter's diagonal pattern on thin far cloud.
            const above = max(colTop.sub(ym), 0);
            // The look wave, round 2: darker rain bellies (`rainBelly`): optical depth added in the lowest third of a tall column.
            const colM = max(m.w.mul(reach), 0.02).mul(span);
            const belly = R.l11.x.mul(smoothstep(2500, 8000, colM)).mul(float(1).sub(smoothstep(0, 0.35, ym.sub(b0).div(colM))));
            // Pass 3, W2a: the column above is a heart's, at the heart's extinction (`sigma` times `coreLift`).
            upTau.addAssign(m.x.mul(q2.x).mul(s0.z).mul(R.l0.x.mul(R.l14.x)).mul(R.l8.y).mul(above).add(belly.mul(m.x)).mul(float(1).sub(smoothstep(rc.y, rc.x, far))));
          }
          If(dd.greaterThan(most), () => {
            most.assign(dd);
            mostL.assign(float(li));
          });
        });
      });
    });
    // The shape proof: the profile's full form packs its light's depth `dim` beside the height share in y where there is cloud
    // (`packDimHwOf`: the depth in the whole part, the share in the fraction), its margin where there is none.
    if (P && dimW) {
      const sg = max(sigma, 1e-9);
      return vec4(sigma, select(sigma.greaterThan(1e-9), packDimHwOf(SHAPE_NODE, (x: Any) => floor(x), dimW.div(sg), hw.div(sg)), marg), upTau, mostL.add(min(cov, 0.999)));
    }
    // The look wave, round 1: the cloud above in z, the layer that gave the most and the most cover met packed in w (the layer
    // its whole part, the cover under one its fraction: `int(w)` the layer, `fract(w)` the cover).
    return vec4(sigma, detail ? select(sigma.greaterThan(1e-9), hw.div(max(sigma, 1e-9)), marg) : hw.div(max(sigma, 1e-9)), upTau, mostL.add(min(cov, 0.999)));
  }).setLayout({ name: form === 'full' ? 'swgCloudDensity' : form === 'light' ? 'swgCloudDensityLight' : form === 'lightNear' ? 'swgCloudDensityLightNear' : 'swgCloudDensityProbe', type: 'vec4', inputs: detail ? [{ name: 'p', type: 'vec3' }, { name: 'y', type: 'float' }, { name: 'ym', type: 'float' }, { name: 'rw', type: 'float' }, { name: 'fp', type: 'float' }] : [{ name: 'p', type: 'vec3' }, { name: 'y', type: 'float' }, { name: 'fp', type: 'float' }] });
}

// ---------------------------------------------------------------- the march's graph

/** The scene's depth at a texel made a view distance (`airHazeMath.ts`'s `viewZOfDepth`), reversed or not. */
function viewZ(d: Any, near: Any, far: Any, reversed: boolean): Any {
  return reversed ? near.mul(far).div(near.add(d.mul(far.sub(near)))) : near.mul(far).div(far.sub(d.mul(far.sub(near))));
}

/**
 * Whether a depth texel is the clear: a pixel where nothing solid was drawn is the sky, never a surface at the far plane (the
 * September march's second bug: its deck 1.5 km up was already 8.6 km away at ten degrees, past a 9 km far plane).
 */
function skyDepth(d: Any, reversed: boolean): Any {
  return reversed ? d.lessThanEqual(0) : d.greaterThanEqual(1);
}

/** A texel's place on the screen in normalised device coordinates (x right, y up) from its texture coordinate (rows from the top). */
function ndcOf(st: Any): Any {
  return vec2(st.x.mul(2).sub(1), float(1).sub(st.y.mul(2)));
}

/** A view ray's length to a view depth `z` at a place `ndc`, for the view's extents `p1.xy`. */
function rayLengthOf(z: Any, ndc: Any, p1: Any): Any {
  const vx = ndc.x.mul(p1.x);
  const vy = ndc.y.mul(p1.y);
  return z.mul(sqrt(float(1).add(vx.mul(vx)).add(vy.mul(vy))));
}

/**
 * The march's three outputs: the light and what gets through (rgba); the distances in kilometres (mean cloud, ray end) and the
 * ray's drift (m/s, x and z, its clouds' own layer's, weighed by what each step took); and which pixel of its two by two it
 * marched (pass 3, wave 2, maker T: the resolve reads it).
 */
const TRACE_OUT = struct({ light: 'vec4', dist: 'vec4', pick: 'vec4' });

/** A value that is not a number or is infinite (the f32's exponent field filled: WGSL has no `isnan` that holds). */
const notFinite = (x: Any): Any => floatBitsToUint(x).bitAnd(uint(0x7f800000)).equal(uint(0x7f800000));

/** What a march graph reads beside the kept numbers: the scene's depth, the noise, the map's face. */
export interface MarchSources {
  depth: THREE.Texture;
  reversed: boolean;
  noise: CloudNoise;
  face: CloudMapFace;
  /** The static wave, part 4: last frame's history's distances (the far fill-in reads where each tile's cloud stood). */
  history?: { value: THREE.Texture | null };
}

/**
 * Ultra's eighth light step (pass 3, wave 2, maker T; the design's 2.6): its end as a share of the light's reach, past the sixth
 * cone step's 0.38, and its cone kernel (a unit vector, out of the six's way). Not a look number: where the extra sample stands.
 */
export const LIGHT_EXTRA = { end: 0.52, kernel: [-0.55, 0.7, -0.45] as const };
/**
 * The look wave, round 1: the light march's steps whose depth is the sample's depth into the cloud toward the light (the rims'
 * and the glow's): the first three, to a tenth of its reach (180 m at 1,800). Not a look number: which steps are read.
 */
export const DEPTH_STEPS = 3;
/** Pass 3, wave 2 (maker B): one over pi, the floor's light into a sky radiance. */
const INV_PI = 1 / Math.PI;

/**
 * The march (the full-screen draw into the trace). Every picture read inside its loops is at a named level; its loop is built
 * to `CLOUD_STEPS_MOST` and walks `CLOUD_TUNE.steps` of it, so a change of steps builds nothing.
 */
export function marchGraph(u: CloudMarchUniforms, s: MarchSources, model = 0): ChainGraph {
  const tables = AIR.tables;
  if (!tables) throw new Error('the clouds march through the air: its tables must exist first');
  CLOUD_MARCH_STATS.built++;
  // The shape proof: `model` 1 builds the profile model's program (its density in the layer loop, its light terms); 0 today's.
  const profile = model === 1;
  // (One name for both programs: the frame's timers sum the march by it, whichever model is drawn; the pass keeps each by object.)
  const m = chainMaterial('fx.gpu.clouds.march');
  (m as Any).swgCloudModel = model;
  // Two outputs, carried through no output of three's (the haze's terms' way).
  (m as Any).swgRawOut = true;
  const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
  const P0 = g(u.p0);
  const P1 = g(u.p1);
  const TURN = g(u.turn);
  const TR = g(u.tr);
  const T0 = g(u.t0);
  const T1 = g(u.t1);
  const T2 = g(u.t2);
  const L0 = g(u.l0);
  const L1 = g(u.l1);
  const L2 = g(u.l2);
  const L3 = g(u.l3);
  const L4 = g(u.l4);
  const L5 = g(u.l5);
  const L6 = g(u.l6);
  const LIGHT = g(u.light);
  // Pass 3, wave 2 (maker B, the night): the floor's sky radiance and the drama now.
  const NIGHT = g(u.night);
  const OFF = uniformArray(u.off, 'vec4').setGroup(renderGroup);
  const OFF2 = uniformArray(u.off2, 'vec4').setGroup(renderGroup);
  const STREAK = uniformArray(u.streak, 'vec4').setGroup(renderGroup);
  // Pass 3, wave 2 (maker T): the tier's steps, each layer's reach and band, the fill-in's frame (`CLOUD_RU.ru`, `qs`).
  const ST = g(u.st);
  const RCH = uniformArray(u.rch, 'vec4').setGroup(renderGroup);
  const RU = g(CLOUD_RU.ru);
  const QS = g(CLOUD_RU.qs);
  // The static wave, part 4: the far fill-in's numbers, last frame's camera (the reprojection's), and last frame's distances.
  const RN = reuseNodes(CLOUD_RU);
  const histD = liveTexture(s.history ?? { value: null }, halfFallback());
  const depth = texture(s.depth);
  const shape = texture3D(s.noise.shape);
  const detail = texture3D(s.noise.detail);
  const curl = texture(s.noise.curl);
  // The look wave, round 1: the light's new numbers, the sampling's and the detail's fade.
  const L7 = g(u.l7);
  const L8 = g(u.l8);
  const T3 = g(u.t3);
  const T4 = g(u.t4);
  // The look wave, round 2: the shape's, the motion's and the colour's numbers.
  const L9 = g(u.l9);
  const L10 = g(u.l10);
  const L11 = g(u.l11);
  const T5 = g(u.t5);
  // The look wave, round 3: the lobes' numbers and the octaves' gain.
  const L12 = g(u.l12);
  // Pass 3, W2a: the deeper skin's heart, the lens's steps and the edge search, the sun's glow and the jitter, the far rim, and
  // the blue-noise mask the rays' jitter is taken from.
  const L14 = g(u.l14);
  const T7 = g(u.t7);
  const T8 = g(u.t8);
  const T9 = g(u.t9);
  const T10 = g(u.t10);
  // Pass 3, W2b part C: the map's base channel's scale.
  const T11 = g(u.t11);
  // The static wave: the held jitter's distance, the clear map's stride, the fine steps in cloud (and part 3's mip biases).
  const T12 = g(u.t12);
  const T13 = g(u.t13);
  const T14 = g(u.t14);
  const T15 = g(u.t15);
  const T16 = g(u.t16);
  const blue = texture(blueNoiseTexture());
  const R: Reads = { face: s.face, shape, detail, curl, off: OFF, off2: OFF2, streak: STREAK, l0: L0, l1: L1, l5: L5, l6: L6, rch: RCH, l8: L8, t4: T4, l9: L9, l10: L10, l11: L11, t5: T5, l12: L12, l14: L14, t9: T9, t10: T10, t11: T11, t13: T13 };
  // The shape proof: the profile's reads, in its program alone (the composite in place of the shape and detail volumes).
  const PL4 = profile ? g(u.pl4) : null;
  const PL5 = profile ? g(u.pl5) : null;
  if (profile) R.prof = { composite: texture3D(s.noise.composite), pl0: g(u.pl0), pl1: g(u.pl1), pl2: g(u.pl2), pl3: g(u.pl3), pl4: PL4, pl5: PL5, pn: g(u.pn), pm: g(u.pm), poff: uniformArray(u.poff, 'vec4').setGroup(renderGroup), ptypes: uniformArray(u.ptypes, 'vec4').setGroup(renderGroup) };
  const dens = densityFn(R, 'full', model);
  const densL = densityFn(R, 'light', model);
  const densLN = densityFn(R, 'lightNear', model);
  const densP = densityFn(R, 'probe', model);
  // The profile's light terms read the look's dials as `profileAt` does (`ambientDepthOf`, `depthGlowOf`).
  const plookL = R.prof ? profileLookNodes(R.prof) : null;
  const n = tables.nodes;
  // The colour wave (pass 3, W1): the shade's numbers (third octave, its ramp, the rim added, the ground's bounce), the ground's
  // albedo, and the fine surface step's (its count, its longest step, its reach).
  const L13 = g(u.l13);
  const G0 = g(u.g0);
  const T6 = g(u.t6);
  const look = { forward: L2.x, back: L2.y, forwardShare: L2.z, octaveExtinction: L3.x, octaveLight: L3.y, octavePhase: L3.z, powder: L3.w, powderDepth: L4.x, octaveGain: L12.w, octaveThird: L13.x, rimAdd: L13.z };
  const face = s.face;
  const out = Fn(() => {
    // Pass 3, wave 2 (maker T): which trace pixel this one marches. Under the fill-in (`RU.x` 1) each texel of the quarter
    // target is a two by two of the trace and marches one of its four (`subPixelOf`'s rule: the frame's order, a checkerboard
    // between tiles, and across a depth edge the near and the far side in turn); else each texel is its own trace pixel.
    const quarter = RU.x.greaterThan(0.5);
    const tq = floor(uv().mul(select(quarter, QS.xy, TR.xy))).toVar('swgCloudTq');
    const sd: Any[] = [];
    for (let k = 0; k < 4; k++) {
      const sub = tq.mul(2).add(vec2(k & 1, k >> 1)).add(0.5).div(TR.xy);
      const at = ivec2(clamp(floor(sub.mul(P1.zw)), vec2(0), P1.zw.sub(1)));
      const dz = float(depth.load(at).x);
      sd.push(select(skyDepth(dz, s.reversed), float(1e9), viewZ(dz, P0.x, P0.y, s.reversed)).toVar(`swgCloudSd${k}`));
    }
    const phase = RU.y;
    const checker = tq.x.add(tq.y).mod(2).toVar('swgCloudChk');
    const lo = min(min(sd[0], sd[1]), min(sd[2], sd[3]));
    const hi = max(max(sd[0], sd[1]), max(sd[2], sd[3]));
    const edge = hi.sub(lo).greaterThan(lo.mul(T2.y).add(2));
    const midD = lo.add(hi).mul(0.5).toVar('swgCloudMidD');
    const wantFar = select(phase.add(checker).mod(2).lessThan(0.5), float(1), float(0)).toVar('swgCloudWantFar');
    const cand = sd.map((dk, k) => select(abs(select(dk.greaterThan(midD), float(1), float(0)).sub(wantFar)).lessThan(0.5), float(1), float(0)).toVar(`swgCloudCand${k}`));
    const nC = max(cand[0].add(cand[1]).add(cand[2]).add(cand[3]), 1).toVar('swgCloudNC');
    const kk = floor(phase.mul(0.5)).add(checker);
    const mm = kk.sub(nC.mul(floor(kk.div(nC)))).toVar('swgCloudMm');
    const seen = float(0).toVar('swgCloudSeen');
    const pick = float(0).toVar('swgCloudPick');
    for (let k = 0; k < 4; k++) {
      If(cand[k].greaterThan(0.5).and(abs(seen.sub(mm)).lessThan(0.5)), () => {
        pick.assign(k);
      });
      seen.addAssign(cand[k]);
    }
    const o4 = phase.add(checker.mul(2)).mod(4);
    const order = (o: Any): Any => select(o.lessThan(0.5), float(0), select(o.lessThan(1.5), float(3), select(o.lessThan(2.5), float(1), float(2))));
    const inOrder = order(o4);
    // The static wave, part 4: the far fill-in (`farPixelOf` is its rule in numbers). A tile with no depth edge whose cloud
    // stood past `farFill` (FF.x, km) last frame, at its corner, and stood on last frame's picture there (its point
    // reprojected), is marched on one frame in four, its place in its own two by two of tiles, and its pixels in the tile's
    // order a quarter as fast: each trace pixel once in sixteen frames. A held far pixel marched again gives the same answer,
    // so it gains nothing from being marched every fourth frame (Nubis' sixteen-frame upscaling of far cloud). The other
    // frames it is not marched at all: its pick says so (under nought) and the resolve keeps its history. Last frame's history
    // is read only where the far fill-in can take the tile (with `farFill` at nought, never).
    const farT = float(0).toVar('swgCloudFarT');
    If(quarter.and(RN.ff.x.greaterThan(0)).and(RU.z.lessThan(0.5)).and(edge.not()), () => {
      const hq = clamp(tq.mul(2), vec2(0), TR.xy.sub(1)).toVar('swgCloudHq');
      const hd0 = vec4(histD.load(ivec2(hq))).toVar('swgCloudHd0');
      const dir0 = normalize(TURN.mul(vec3(ndcOf(hq.add(0.5).div(TR.xy)).mul(P1.xy), -1)));
      const hv = historyUvOf(dir0, max(hd0.x, 1e-3).div(DIST_UNIT), hd0.zw, RN);
      const onPic0 = hv.uv.greaterThanEqual(vec2(0)).all().and(hv.uv.lessThanEqual(vec2(1)).all()).and(hv.front);
      farT.assign(select(hd0.x.greaterThanEqual(RN.ff.x).and(onPic0), float(1), float(0)));
    });
    const farOn = farT.greaterThan(0.5);
    const gq = tq.x.mod(2).add(tq.y.mod(2).mul(2));
    const rank = select(gq.lessThan(0.5), float(FAR_RANK[0]), select(gq.lessThan(1.5), float(FAR_RANK[1]), select(gq.lessThan(2.5), float(FAR_RANK[2]), float(FAR_RANK[3]))));
    const skip = farOn.and(abs(RN.ff.y.mod(4).sub(rank)).greaterThan(0.5)).toVar('swgCloudSkip');
    const inOrderF = order(floor(RN.ff.y.mul(0.25)).add(checker.mul(2)).mod(4));
    const subPx = select(quarter, select(edge, pick, select(farOn, inOrderF, inOrder)), float(0)).toVar('swgCloudSub');
    const subY = floor(subPx.mul(0.5));
    const tp = select(quarter, tq.mul(2).add(vec2(subPx.sub(subY.mul(2)), subY)), tq);
    const st = tp.add(0.5).div(TR.xy).toVar('swgCloudSt');
    // The ray: its way in the world (the camera's turn of its view direction), from the lens.
    const ndc = ndcOf(st).toVar('swgCloudNdc');
    const dir = normalize(TURN.mul(vec3(ndc.x.mul(P1.x), ndc.y.mul(P1.y), -1))).toVar('swgCloudDir');
    // The scene under this trace pixel: the farthest of the four scene pixels round its middle (the sky's, if any), so a ray
    // over a roof's edge is marched to the sky and the composite's depth match gives the roof its own.
    const q = floor(st.mul(P1.zw).sub(0.5));
    const far = float(0).toVar('swgCloudFar');
    for (let j = 0; j <= 1; j++) {
      for (let i = 0; i <= 1; i++) {
        const at = ivec2(clamp(q.add(vec2(i, j)), vec2(0), P1.zw.sub(1)));
        const dz = float(depth.load(at).x);
        const dist = select(skyDepth(dz, s.reversed), float(1e9), rayLengthOf(viewZ(dz, P0.x, P0.y, s.reversed), ndc, P1));
        far.assign(max(far, dist));
      }
    }
    const maxT = min(far, T1.y).toVar('swgCloudMaxT');
    const camY = P0.z;
    // The look wave, round 1: a point's height over the decks, curved down with its distance as on a planet of `curveRadius`
    // (T3.w one over twice the radius; nought flat, where this is the plain height to the bit).
    const heightOf = (q: Any): Any => camY.add(q.y).add(q.x.mul(q.x).add(q.z.mul(q.z)).mul(T3.w));
    // The bands along the ray: each one's stretch of it (t0, t1), empty where the band is not or the ray misses it.
    const bands = int(face.frame.y);
    const iv: Any[] = [];
    const tEnter = float(1e9).toVar('swgCloudTIn');
    const tExit = float(-1).toVar('swgCloudTOut');
    const dy = select(abs(dir.y).lessThan(1e-5), select(dir.y.lessThan(0), float(-1e-5), float(1e-5)), dir.y).toVar('swgCloudDy');
    for (let b = 0; b < CLOUD_LAYER_MAX; b++) {
      const band = vec4(face.band(int(b))).toVar(`swgCloudB${b}`);
      // Pass 3, wave 2 (maker T): a band reaches as far as the farthest-reaching layer standing in it (a storm deck's 80 km,
      // the rest 50), so a sky with towers in its low deck walks no farther through its high one.
      let rb: Any = float(0);
      for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
        const rl = vec4(RCH.element(l));
        rb = max(rb, select(rl.z.lessThanEqual(band.y).and(rl.w.greaterThanEqual(band.x)), rl.x, float(0)));
      }
      // The look wave, round 1: with the decks curved, the band's foot lowered by the most it drops within its reach, so the
      // straight ray meets every curved sample (the density's own height test keeps each layer to its curved band).
      const ta = band.x.sub(T3.w.mul(rb).mul(rb)).sub(camY).div(dy);
      const tb = band.y.sub(camY).div(dy);
      const a0 = max(min(ta, tb), 0);
      const a1 = min(max(ta, tb), min(maxT, rb));
      const ok = int(b).lessThan(bands).and(a1.greaterThan(a0));
      const v = vec2(select(ok, a0, float(1e9)), select(ok, a1, float(-1))).toVar(`swgCloudIv${b}`);
      iv.push(v);
      tEnter.assign(min(tEnter, v.x));
      tExit.assign(max(tExit, v.y));
    }
    // Each step's jitter (interleaved gradient noise over the trace's pixels, its phase moving each frame; a step's middle with it off).
    const jitOn = TR.w.greaterThan(0.5);
    const ign = float(interleavedGradientNoise(st.mul(TR.xy))).toVar('swgCloudIgn');
    const jit = select(jitOn, fract(ign.add(TR.z)), float(0.5)).toVar('swgCloudJit');
    // The look wave, round 2's finisher: past `jitterHashFrom` (`T4.w`) a pixel's own hashed fraction with the same moving phase,
    // so the far steps' residue the history cannot average is grain, not the interleaved noise's diagonal honeycomb.
    const hsh = float(vec3(pcg3Node(uint(tp.x), uint(tp.y), uint(40503))).x).toVar('swgCloudHsh');
    const jitH = select(jitOn, fract(hsh.add(TR.z)), float(0.5)).toVar('swgCloudJitH');
    // Pass 3, W2a: the ray's own jitter from a 64 by 64 blue-noise mask over the trace's pixels, its phase walked by the golden
    // ratio each frame as the others' (the open game's way: void-and-cluster noise on the ray's start; its history averages
    // blue noise's high frequencies sooner than white grain), taken over the other two by `blueNoise` (T8.z).
    const bln = float(blue.load(ivec2(tp.x.mod(BLUE_SIZE), tp.y.mod(BLUE_SIZE))).x).toVar('swgCloudBln');
    const jitB = select(jitOn, fract(bln.add(TR.z)), float(0.5)).toVar('swgCloudJitB');
    // The static wave, part 1: the same three held still (each pixel's own fraction, no phase), taken past `jitterHoldFrom` (T12.x).
    // A far sample re-marched with the same fraction gives the same answer, so a still sky cannot flicker; what a long step gets
    // wrong is then a fixed grain, which part 2's fine steps in cloud make small. Nearer, the walked phase keeps near cloud in
    // flight averaging over frames (Nubis Cubed's rule: animated within 250 m, static beyond).
    const jitHeld = mix(select(jitOn, ign, float(0.5)), select(jitOn, bln, float(0.5)), T8.z).toVar('swgCloudJitHeld');
    const jitHeldH = mix(select(jitOn, hsh, float(0.5)), select(jitOn, bln, float(0.5)), T8.z).toVar('swgCloudJitHeldH');
    // ...and the share of it laid once at the ray's start rather than within each step (`jitterStart`, T8.w): at 1 the open
    // game's ray-start offset, at 0 each step's sample jittered within its own stretch as before.
    const jitIn = float(1).sub(T8.w).toVar('swgCloudJitIn');
    // Pass 3, W2a: the sun's glow, rays within `glowDeg` of the sun with the sun up, where a thin bright rim is the brightest thing
    // in the frame and shows its sampling first: their steps cut by `glowStep` (T8.x; the open game's 35 percent within 25 degrees).
    const glowK = float(1).sub(T8.x.mul(smoothstep(T8.y, float(0.995), dot(dir, n.sunDir)).mul(smoothstep(-0.05, 0.05, n.sunDir.y)))).toVar('swgCloudGlowK');
    // The light: the air's numbers this frame, the ambient about the sky at the camera, the multiple scattering at the camera.
    const Ldir = normalize(LIGHT.xyz).toVar('swgCloudLDir');
    const sunAz = normalize(vec3(n.sunDir.x, 0, n.sunDir.z).add(vec3(1e-4, 0, 0))).toVar('swgCloudSunAz');
    // The look wave, round 1: the ambient in two parts, the zenith's and the far side's (with the night's floor) and the sun's
    // side's, so the light march's depth can take the sunward sky from a cloud's shaded side (`skyBorrow`).
    const ambUp = vec3(tables.skyRadiance(vec3(0, 1, 0)))
      .add(vec3(tables.skyRadiance(normalize(sunAz.negate().add(vec3(0, 0.15, 0))))))
      .mul(1 / 3)
      // Pass 3, wave 2 (maker B, the night): the drama's share of the night's floor beside the sky's own light (at 1, as the land's
      // hemisphere takes it; at the 0 start, none).
      .add(NIGHT.xyz)
      .toVar('swgCloudAmb');
    const ambSun = vec3(tables.skyRadiance(normalize(sunAz.add(vec3(0, 0.15, 0))))).mul(1 / 3).toVar('swgCloudAmbSun');
    // The colour wave (pass 3, W1): the ground's light thrown up into a base (`groundBounce`, L13.w), once a ray: the ground's
    // albedo (the air record's, G0) times each sun's light on level ground through the air over pi (a Lambert ground's
    // radiance), nought with the suns down.
    const sunGround = n.sunTop
      .mul(vec3(tables.transmittanceAt(float(0.001), n.sunDir.y)))
      .mul(max(n.sunDir.y, 0))
      .add(n.sun2Top.mul(vec3(tables.transmittanceAt(float(0.001), n.sun2Dir.y))).mul(max(n.sun2Dir.y, 0)));
    const bounce = G0.xyz.mul(sunGround).mul(INV_PI).mul(L13.w).toVar('swgCloudBounce');
    // The look wave, round 1: the angle terms once a ray (the cosines and each body's octaves' phases are the same at
    // every sample of it), the rim lobe in single scattering.
    const phaseRay = (dirB: Any, tag: string): Any[] => rayPhasesOf(LIGHT_NODE, look, dot(dir, dirB), L7.x, L7.y, [0, 0, 0, 0]).map((v: Any, k: number) => float(v).toVar(`swgCloudPh${tag}${k}`));
    const phS = phaseRay(n.sunDir, 'S');
    const phS2 = phaseRay(n.sun2Dir, 'S2');
    const phM = phaseRay(n.moonDir, 'M');
    const cL = dot(dir, Ldir).toVar('swgCloudCL');
    // Pass 3, wave 2 (maker B, the night): the height ratio read along the night light's way (the sun by day, to the bit; the
    // moon by night), never the sun's under the horizon, whose multiple scattering is nought at night (the read-back's).
    const msCamL = dot(vec3(tables.multiScatterAt(P0.w, Ldir.y)), vec3(1 / 3)).toVar('swgCloudMsCam');
    const stored = storedOf().toVar('swgCloudStored');
    const T = float(1).toVar('swgCloudT');
    const L = vec3(0).toVar('swgCloudL');
    const dSum = float(0).toVar('swgCloudDSum');
    const wSum = float(0).toVar('swgCloudWSum');
    const grow = float(1).toVar('swgCloudGrow');
    // The distance step at `tt` before the clear map's growth: the near step over the first kilometre, its distance's share past
    // it, never past the longest. Pass 3, W2a: metres at the lens (`lensStep` and `lensGrow` a metre out, the open game's 3 m and
    // 0.3, so a hull 15 m off in flight mode or a chase camera is fogged by degrees by the cloud between), and shorter in the
    // sun's glow. The lens's steps, the glow's, the far rim and the blue-noise jitter are adapted from the open-source browser
    // flight game the voxel study read (its src/world/clouds/Clouds.js), MIT licensed: "Copyright (c) 2026 Pranshul Chandhok".
    const stepOfT = (tt: Any): Any => select(tt.lessThan(T0.z), min(T0.y, T7.x.add(T7.y.mul(tt))), clamp(tt.mul(T0.w), T0.y, T1.x)).mul(glowK);
    // The jitter's fraction for a step starting at `tt`: the interleaved noise near, the hash past `jitterHashFrom`, the blue
    // noise over both by `blueNoise`; walked each frame nearer than `jitterHoldFrom` (T12.x), held past it (the static wave).
    // (The shape proof: the profile's program holds its jitter past its own distance, `PROFILE_LOOK.holdFrom`.)
    const holdAt = PL5 ? PL5.x : T12.x;
    const jitAt = (tt: Any): Any => select(tt.lessThan(holdAt), mix(select(tt.greaterThan(T4.w), jitH, jit), jitB, T8.z), select(tt.greaterThan(T4.w), jitHeldH, jitHeld));
    // Pass 3, W2a: `jitterStart` of the jitter laid at the ray's start (and at each band it enters), a share of its first step.
    const t = float(tEnter.add(T8.w.mul(jitAt(tEnter)).mul(stepOfT(tEnter)))).toVar('swgCloudTT');
    // Pass 3, wave 2 (maker T): the tier's steps, the most looking up and the most along the horizon, by how high the ray looks.
    const vSum = vec2(0).toVar('swgCloudVSum');
    const steps = int(mix(ST.y, ST.x, clamp(abs(dir.y).mul(2), 0, 1)));
    // The look wave, round 1: the cheap first pass (`probe`): 0 while the march walks with the cheap shape, 1 once it has met
    // cloud and stepped back to take the full shape; and the empty full samples in a row since it last met cloud.
    const fine = select(T3.x.greaterThan(0.5), float(0), float(1)).toVar('swgCloudFine');
    const empty = float(0).toVar('swgCloudEmpty');
    // The colour wave (pass 3, W1): the fine surface step's state: its short steps left and their length, whether the last
    // full sample at the distance step was empty (the step back is armed: at each band's entry too, so a deck's flat base is met
    // finely, and at the ray's start where it starts at a band's edge, but not where the camera stands inside a band, where a
    // cloud round the camera has no surface before it: armed there, flight mode walked every ray's first metres again, +0.43 ms
    // inside six layers), the last empty sample's distance (the step back never walks behind it), and the steps it has added
    // to the ray's own (so a re-walked surface never shortens the ray's reach).
    // Once the walk meets cloud it goes on in short steps into it until the optical depth it has crossed reaches `surfaceDepth`
    // (T6.w; the skin the eye's light comes from), at most `SURFACE_INNER_MOST` steps past the walked stretch: whether it walks
    // (`sfOn`), that depth (`sfIn`) and those steps (`sfMore`).
    const sfLeft = float(0).toVar('swgCloudSfLeft');
    const sfDs = float(1).toVar('swgCloudSfDs');
    const sfWas = select(tEnter.greaterThan(0.5), float(1), float(0)).toVar('swgCloudSfWas');
    const sfLast = float(tEnter).toVar('swgCloudSfLast');
    const sfSpent = int(0).toVar('swgCloudSfSpent');
    const sfOn = float(0).toVar('swgCloudSfOn');
    const sfIn = float(0).toVar('swgCloudSfIn');
    const sfMore = float(0).toVar('swgCloudSfMore');
    // The static wave, part 2: the fine walk inside cloud: whether it is on (`clOn`), the first point in cloud the entry search
    // found (`clFrom`, past which empty samples count), the empty samples in a row past it (`clEmpty`), and the last fine
    // sample's extinction (`clSig`, nought after an empty one: a thin cloud's fine step lengthens by it, `cloudStepTau`).
    const clOn = float(0).toVar('swgCloudClOn');
    const clFrom = float(0).toVar('swgCloudClFrom');
    const clEmpty = float(0).toVar('swgCloudClEmpty');
    const clSig = float(0).toVar('swgCloudClSig');
    // ...and the optical depth it has crossed since the edge (`cloudStepDepth` of it ends the walk), and the empty samples in a
    // row of any kind (`clMiss`: past the first, the walk steps at the approach step, `cloudApproach` fine steps).
    const clIn = float(0).toVar('swgCloudClIn');
    const clMiss = float(0).toVar('swgCloudClMiss');
    // ...and the steps the walk and the approach have added to this ray's own in all (each entry and each approach started, each
    // sample within the walk), held to `cloudApproachMost` (T16.x): unbounded, a ray skimming a deck near its cut walked it
    // whole in approach and fine steps, every one added to its budget.
    const clSpentN = float(0).toVar('swgCloudClSpentN');
    // ...and the last empty sample's margin within the walk (widths of the cut's band, under nought), which eases the approach step.
    const clMarg = float(0).toVar('swgCloudClMarg');
    If(tEnter.lessThan(tExit).and(skip.not()), () => {
      Loop({ start: int(0), end: int(CLOUD_STEPS_MOST), type: 'int', condition: '<', name: 'cs' }, ({ cs }: Any) => {
        If(cs.greaterThanEqual(steps.add(sfSpent)).or(t.greaterThanEqual(tExit)).or(T.lessThan(T1.w)), () => {
          Break();
        });
        // Inside a band, or jumped to the next one's start along the ray (the gaps between layers cost no step).
        const inBand = float(0).toVar('swgCloudIn');
        const next = float(1e9).toVar('swgCloudNext');
        const bandEnd = float(1e9).toVar('swgCloudEnd');
        for (const v of iv) {
          If(t.greaterThanEqual(v.x).and(t.lessThan(v.y)), () => {
            inBand.assign(1);
            bandEnd.assign(min(bandEnd, v.y));
          });
          If(v.x.greaterThan(t), () => {
            next.assign(min(next, v.x));
          });
        }
        If(inBand.lessThan(0.5), () => {
          If(next.greaterThan(1e8), () => {
            Break();
          });
          // Pass 3, W2a: at the band's start, `jitterStart` of the jitter laid there as at the ray's.
          t.assign(next.add(T8.w.mul(jitAt(next)).mul(stepOfT(next))));
          for (const v of iv) {
            If(next.greaterThanEqual(v.x).and(next.lessThan(v.y)), () => {
              bandEnd.assign(min(bandEnd, v.y));
            });
          }
          // The colour wave: a band entered from the gap below or above it arms the fine surface step at its edge.
          sfLast.assign(next);
          sfWas.assign(1);
          sfLeft.assign(0);
          sfOn.assign(0);
          // The static wave, part 2: a gap between bands ends the fine walk (the next band's cloud is met by its own entry).
          clOn.assign(0);
        });
        // The step: fine over the first kilometre, its distance's share past it, grown over clear map. The look wave, round 1:
        // the cheap pass takes `probeStep` times it. The colour wave: the fine surface step's own length while its steps last.
        // Pass 3, W2a: the lens's metre steps and the sun's glow's shorter ones (`stepOfT`).
        const base = stepOfT(t);
        // The static wave, part 2: the stride grown over clear map and over a heap's top stops at `clearMost` (T12.y), never under
        // the distance step itself (`clearStrideOf`, the rule the node tests run).
        const ds0 = float(clearStrideOf(SHAPE_NODE, base, grow, T12.y)).mul(select(fine.lessThan(0.5), T3.y, float(1))).toVar('swgCloudDs0');
        // ...and inside cloud the fine step (`cloudStepOf`: `cloudStepK` times the root of the distance, at least `cloudStepMin`,
        // never past the distance step, shortened in the sun's glow as that is), lengthened toward the distance step by
        // `cloudStepTau` (T13.y) where the last fine sample was thin, so a cirrus is not walked in metres.
        const clBase = float(cloudStepOf(SHAPE_NODE, t, base, T12.z.mul(glowK), T12.w.mul(glowK))).toVar('swgCloudClBase');
        const clThin = T13.y.greaterThan(0).and(clSig.greaterThan(0));
        const clDs0 = select(clThin, min(clBase.mul(max(T13.y.div(max(clSig.mul(clBase), 1e-6)), 1)), base), clBase);
        // Within the walk past an empty sample (near a cloud's edge, or out of one), the approach step: `cloudApproach` (T15.y)
        // fine steps, never past the distance step.
        const clApp = min(clBase.mul(T15.y), base).toVar('swgCloudClApp');
        // ...eased toward the distance step by how far the last empty sample stood from the cut (`cloudApproachEase`, T16.y: the
        // square of its share of the near band), so the band's outer part is crossed in longer steps and the cut met in short ones.
        const clEase = clamp(clMarg.negate().div(max(T15.x, 1e-3)), 0, 1).toVar('swgCloudClEase');
        const clAppE = mix(clApp, max(base, clApp), clEase.mul(clEase).mul(T16.y));
        const clDs = select(clMiss.greaterThan(0.5), clAppE, clDs0).toVar('swgCloudClDs');
        // Where the walk may run this frame (T15.z: the march's reach on foot, `cloudStepFlight` in flight mode).
        const clReach = t.lessThan(T15.z).toVar('swgCloudClReach');
        const ds = max(min(select(clOn.greaterThan(0.5), clDs, select(sfOn.greaterThan(0.5), sfDs, ds0)), bandEnd.sub(t)), 0.5).toVar('swgCloudDs');
        // Each step's sample jittered within its own stretch (a pixel's own fraction, moving each frame): a sample at each step's
        // middle sliced an opaque tower into stacked discs a step apart, which no jitter of the first step alone broke up. Pass 3,
        // W2a: less the share laid at the ray's start (`jitterStart`), never in the skin's short steps, which stay stratified.
        const tm = t.add(ds.mul(jitAt(t)).mul(select(sfOn.greaterThan(0.5).or(clOn.greaterThan(0.5)), float(1), jitIn))).toVar('swgCloudTm');
        // Pass 3, W2a: the far rim widened with the step (`rimStep` at a whole widening, from `rimFrom` over `rimSpan`; the open
        // game's prefiltered edge), so a far edge fades in over about a step instead of being hit or missed.
        const rw = T9.x.mul(clamp(ds.sub(T9.y).div(T9.z), 0, 1)).toVar('swgCloudRw');
        const p = dir.mul(tm).toVar('swgCloudP');
        const y = heightOf(p).toVar('swgCloudY');
        If(fine.lessThan(0.5), () => {
          // The look wave, round 1: the cheap pass, the shape alone (never less than the full shape's). Where it meets cloud
          // the march steps back (this step is not taken: `t` stays) and walks on with the full shape from a fine step.
          const q = vec4(densP(p, y, tm.mul(T14.x))).toVar('swgCloudProbe');
          If(q.x.greaterThan(1e-7), () => {
            fine.assign(1);
            empty.assign(0);
            grow.assign(1);
          }).Else(() => {
            grow.assign(min(grow.mul(select(fract(q.w).lessThan(1e-3), T2.x, float(1))), T2.w));
            t.addAssign(ds);
          });
        }).Else(() => {
          // The look wave, round 2: the step's unjittered middle height, for the column above (the skeptic's trace of the
          // lattice). Taking the light march and the air's light from the middle too was tried and left the lattice as it was;
          // with the jitter off the lattice goes (and the steps band): it is the jitter's own pattern on far steps.
          // Pass 3, W2b: the column above read at the sample's own height (`skyAtSample`, T10.y, 1 to start): the middle is one
          // height a slab, jumping at each of the march's shared planes, the staircase on far heaps the shape study measured.
          const yMid = heightOf(dir.mul(t.add(ds.mul(0.5)))).toVar('swgCloudYMid');
          // (The shape proof: the profile's program reads its composite no finer than the step's length over 2^`stepMip`, the
          // pixel's footprint else: `cubed.md` S2's rule, the step only as a floor. The shape proof's fixer: within the fine walk
          // the floor is the walk's own step before a thin cloud lengthens it (`cloudStepTau`): the lengthened step through a
          // cirrus, some 400 m at 18 km, floored its composite to the mean and drew a deck of fibres as one smooth body, 2.7 L*
          // off its fine-stepped render where the pixel's footprint alone reads 0.5, while a thin cloud's step is too clear for
          // its hit or miss to show as grain. Today's program takes the step as it always has.)
          const fStep = PL5 ? select(clOn.greaterThan(0.5).and(clMiss.lessThan(0.5)), min(ds, clBase), ds) : ds;
          const d = vec4(dens(p, y, mix(yMid, y, T10.y), rw, PL5 ? max(tm.mul(T14.x), fStep.mul(PL5.y)) : tm.mul(T14.x))).toVar('swgCloudDen');
          const sig = d.x;
          // The colour wave (pass 3, W1; round 3's chunk B item 1): the fine surface step. A sample that meets cloud just after
          // an empty sample at the distance step is not taken: the march steps back over the stretch since that empty sample
          // (at most `surfaceSteps` times `surfaceStep`, never behind it) and walks it again in `surfaceSteps` short steps, each
          // jittered in its own stretch, and once it meets cloud goes on in short steps into it until it has crossed an optical
          // depth of `surfaceDepth` (the skin the eye's light comes from: at 2, 86 percent of it), then at the distance step, so
          // the lit skin (some 17 m deep) and the light under it are met in short steps rather than by one sample anywhere in a
          // long one (hit-or-miss fur). Within `surfaceReach` of the lens. Adapted from the step back on entering cloud in the
          // open-source browser flight game the voxel study read (its src/world/clouds/Clouds.js, which backs up its last stride
          // and walks it in quarter steps), MIT licensed: "Copyright (c) 2026 Pranshul Chandhok".
          // Pass 3, W2a: the walk is now an edge search then the skin. The edge is found first with the full shape alone (no
          // light march), by `edgeSearch` halvings of the whole stretch since the last empty sample (W1's walk reached at most
          // 75 m back: past some 3 km, or where the step had grown over clear map, the surface lay further back and the stretch
          // before the walk was never sampled); the walk then starts at the last empty point found and takes its `surfaceSteps`
          // lit samples in the skin, each a share of the distance step and never past `surfaceStep` (10 to 25 m). Only where
          // the distance step is past `surfaceFrom`: nearer, the lens's metre steps are already skin steps. With `edgeSearch` 0,
          // W1's walk (the stretch's last short steps).
          // Only while the ray still lets `surfaceSeen` (L14.z; 0 to start, every surface) through: a surface behind a mostly
          // opaque cloud shows little.
          // Pass 3, W2b: the step's chain is the colour wave's own (`If(surf).ElseIf(lit).Else(empty)`, the walk's search where it
          // was), and the straddle's search runs at the head of the lit branch alone, behind a test of its own. Part A's first
          // shape (one search for both, the chain split in two with three conditions kept a step) cost flight inside six layers
          // 0.06 to 0.10 ms with nothing new running there (`searchFlight` 0, the walk off: its checker's runs against fec3aca
          // with the starts at nought, net of a base-against-base control); this one leaves the colour wave's chain as it was.
          const surf = T6.x.greaterThan(0.5).and(sfOn.lessThan(0.5)).and(sfWas.greaterThan(0.5)).and(sig.greaterThan(1e-7)).and(tm.lessThan(T6.z)).and(ds0.greaterThan(T7.w)).and(T.greaterThan(L14.z));
          // The static wave, part 2: the fine walk inside cloud. A sample at the distance step (or grown over clear air) that meets
          // cloud just after an empty one is not taken: the stretch since that empty sample (never more than this step behind its
          // start) is halved with the full shape alone, at least `edgeSearch` times and as often as it takes to bracket the edge
          // within a fine step (never past `EDGE_SEARCH_MOST`), and the march walks on from the last empty point found in fine
          // steps (`clDs`) while the samples hold cloud, each jittered in its own stretch, until `cloudStepEmpty` empty samples in
          // a row past the edge give the ray back to the distance step. Only where the fine step is shorter than the step it
          // replaces (near the lens the lens's steps already are). It supersedes the colour wave's walk and W2b's straddle
          // wherever it runs: neither is entered while it is on. Its steps are added to the ray's own, as the walk's are.
          // (Within the walk a sample that meets cloud after an empty one is lit where it lands, at the approach step: searched
          // and walked again, every hole in a holed deck cost a step back, and the open view at dusk doubled.)
          // (Never once the ray has spent `cloudApproachMost` (T16.x) steps on the walk and the approach: past that its clouds are
          // met at the distance step, as before the wave.)
          const clEnter = T12.z.greaterThan(0).and(clOn.lessThan(0.5)).and(sfOn.lessThan(0.5)).and(sfWas.greaterThan(0.5)).and(sig.greaterThan(1e-7)).and(clReach).and(clBase.lessThan(ds0)).and(clSpentN.lessThan(T16.x));
          If(clEnter, () => {
            const ca = float(max(sfLast, t.sub(ds))).toVar('swgCloudClA');
            const cb = float(tm).toVar('swgCloudClB');
            const halvings = int(min(max(T7.z, ceil(log2(max(cb.sub(ca).div(clBase), 1)))), EDGE_SEARCH_MOST).add(0.5));
            Loop({ start: int(0), end: halvings, type: 'int', condition: '<', name: 'ck' }, () => {
              const cm = ca.add(cb).mul(0.5).toVar('swgCloudClM');
              const cp = dir.mul(cm).toVar('swgCloudClP');
              const cy = heightOf(cp).toVar('swgCloudClY');
              If(vec4(dens(cp, cy, cy, rw, cm.mul(T14.x))).x.greaterThan(1e-7), () => {
                cb.assign(cm);
              }).Else(() => {
                ca.assign(cm);
              });
            });
            clFrom.assign(cb);
            clOn.assign(1);
            clEmpty.assign(0);
            clMiss.assign(0);
            clSig.assign(0);
            clIn.assign(0);
            sfWas.assign(0);
            grow.assign(1);
            empty.assign(0);
            sfSpent.addAssign(1);
            clSpentN.addAssign(1);
            clMarg.assign(0);
            // The step below adds `ds`: the fine walk starts at the last empty point.
            t.assign(ca.sub(ds));
          }).ElseIf(surf, () => {
            // The search only where the stretch is longer than the walk reaches (`surfaceSteps` short steps of `surfaceStep`):
            // a shorter one W1's walk covers whole, and inside a field of heaps most are short (the search at every one cost
            // 0.4 ms more in the fill-in inside six layers).
            const searching = T7.z.greaterThan(0.5).and(tm.sub(sfLast).greaterThan(T6.x.mul(T6.y))).toVar('swgCloudSfFind');
            const len = select(searching, clamp(ds0.div(T6.x), 1, T6.y), clamp(max(tm.sub(sfLast), 0).div(T6.x), 1, T6.y)).toVar('swgCloudSfLen');
            const ea = float(sfLast).toVar('swgCloudSfA');
            const eb = float(tm).toVar('swgCloudSfB');
            for (let k = 0; k < EDGE_SEARCH_MOST; k++) {
              If(searching.and(T7.z.greaterThan(k + 0.5)), () => {
                const em = ea.add(eb).mul(0.5).toVar(`swgCloudSfM${k}`);
                const ep = dir.mul(em).toVar(`swgCloudSfP${k}`);
                const ey = heightOf(ep).toVar(`swgCloudSfY${k}`);
                If(vec4(dens(ep, ey, ey, rw, em.mul(T14.x))).x.greaterThan(1e-7), () => {
                  eb.assign(em);
                }).Else(() => {
                  ea.assign(em);
                });
              });
            }
            const from = select(searching, ea, max(tm.sub(len.mul(T6.x)), sfLast));
            sfDs.assign(len);
            sfLeft.assign(T6.x);
            sfOn.assign(1);
            sfIn.assign(0);
            sfMore.assign(0);
            sfWas.assign(0);
            sfSpent.addAssign(int(T6.x));
            grow.assign(1);
            // The step below adds `ds`: the walk starts again at `from`.
            t.assign(from.sub(ds));
          }).ElseIf(sig.greaterThan(1e-7), () => {
            // Pass 3, W2b: a straddling step (a surface met past the walk's reach or with the walk off, within `searchReach`,
            // T10.z, `searchFlight` in flight mode, and only where its share counts: `STRADDLE_FROM` of `straddleDepth`, T10.w,
            // nought off) is lit in its cloud stretch alone, from the edge its own search brackets (the bracket's middle) to the
            // step's end. A sample that landed short of the edge last step left that step empty, and this one's stretch reaches
            // back to the edge, so the cloud a ray holds no longer hangs on the jitter: no ramp of the in-cloud share across the
            // shared slabs, no seam at their planes. Taken by the step's optical depth (`strW`): a thin step is right on average
            // and keeps its own length (a wisp thinner than a step is not halved). The step's start moves up to the edge so its
            // end stays where it was (`t + ds`), and the lit sample below reads `ds` as it always has. Here (the surf branch is
            // the walk's), the walk's own reach is already out of the test.
            // The bracket starts at the last empty sample, never more than this step's own length behind the step's start
            // (part A's checker): with the cheap pass on (`probe`), whose steps leave `sfLast` where it was, the bracket could span
            // many steps and its stretch run back far past the step or onto another heap's edge; at the starts the last empty
            // sample is always within that (the previous step is never longer than this one there), so nothing moves.
            // Pass 3, W2b fix 2: and past that reach (flight mode's included) wherever the step was grown over clear air
            // (`growSearch`, T11.z): a grown step's one sample in cloud stood for a whole grown step's depth.
            const straddling = sfOn.lessThan(0.5).and(sfWas.greaterThan(0.5)).and(ds0.greaterThan(T7.w)).and(T.greaterThan(L14.z)).and(T10.w.greaterThan(0)).and(T7.z.greaterThan(0.5)).and(tm.lessThan(T10.z).or(grow.greaterThan(1.5).and(T11.z.greaterThan(0.5)))).and(sig.mul(ds).greaterThan(T10.w.mul(STRADDLE_FROM)));
            If(straddling, () => {
              const ea = float(max(sfLast, t.sub(ds))).toVar('swgCloudStA');
              const eb = float(tm).toVar('swgCloudStB');
              // One call site of the density for the straddle's halvings (a loop the card keeps, `edgeSearch` of them, never
              // past `EDGE_SEARCH_MOST`), not a copy of the walk's six.
              Loop({ start: int(0), end: int(min(T7.z.add(0.5), EDGE_SEARCH_MOST)), type: 'int', condition: '<', name: 'sk' }, () => {
                const em = ea.add(eb).mul(0.5).toVar('swgCloudStM');
                const ep = dir.mul(em).toVar('swgCloudStP');
                const ey = heightOf(ep).toVar('swgCloudStY');
                If(vec4(dens(ep, ey, ey, rw, em.mul(T14.x))).x.greaterThan(1e-7), () => {
                  eb.assign(em);
                }).Else(() => {
                  ea.assign(em);
                });
              });
              const strW = smoothstep(0, max(T10.w, 1e-3), sig.mul(ds));
              const strL = float(straddleLengthOf(SHAPE_NODE, strW, t, ds, ea, eb)).toVar('swgCloudStrL');
              t.assign(t.add(ds).sub(strL));
              ds.assign(strL);
            });
            sfWas.assign(0);
            // The static wave, part 2: within the fine walk, a sample in cloud keeps it going (its step added to the ray's own).
            If(clOn.greaterThan(0.5), () => {
              clEmpty.assign(0);
              clMiss.assign(0);
              clSig.assign(sig);
              sfSpent.addAssign(1);
              clSpentN.addAssign(1);
              clMarg.assign(0);
              // ...until it has crossed `cloudStepDepth` (T14.z) of optical depth from the edge: past it the light the eye gets
              // is the skin's already (at 3, 95 percent of it), and a deep or thin cloud is walked on at the distance step (or
              // until the ray has spent `cloudApproachMost`, T16.x, on the walk and the approach).
              clIn.addAssign(sig.mul(ds));
              If(clIn.greaterThanEqual(T14.z).or(clSpentN.greaterThanEqual(T16.x)), () => {
                clOn.assign(0);
              });
            });
            // Within the walk: the depth crossed, a step past the walked stretch counted (and added to the ray's own), the walk
            // going on while the stretch lasts or the depth is short of `surfaceDepth`.
            If(sfOn.greaterThan(0.5), () => {
              sfIn.addAssign(sig.mul(ds));
              If(sfLeft.lessThan(0.5), () => {
                sfMore.addAssign(1);
                sfSpent.addAssign(1);
              });
              sfLeft.assign(max(sfLeft.sub(1), 0));
              sfOn.assign(select(sfLeft.greaterThan(0.5).or(sfIn.lessThan(T6.w).and(sfMore.lessThan(SURFACE_INNER_MOST))), float(1), float(0)));
            });
            grow.assign(1);
            empty.assign(0);
            // The light march: six steps in a cone toward the light and one far, the cheap density (no detail) at each. The look
            // wave, round 1: the depth over its first three steps (about a tenth of its reach) kept for the rims and the glow.
            const tau = float(0).toVar('swgCloudTau');
            const tauN = float(0).toVar('swgCloudTauN');
            // The static wave, part 3: the lit sample's footprint (its distance times the trace pixel's angle); each light step
            // reads at its own length's, never under it (`lightMip`'s bias on top).
            const fpLit = tm.mul(T14.x).toVar('swgCloudFpLit');
            let prevEnd = 0;
            const cone = LIGHT_STEPS.ends.length - 1;
            for (let k = 0; k < cone; k++) {
              const e = LIGHT_STEPS.ends[k];
              const mid = (prevEnd + e) * 0.5;
              const len = e - prevEnd;
              prevEnd = e;
              const kv = LIGHT_STEPS.kernel[k];
              const dist = T1.z.mul(mid);
              const lp = p.add(Ldir.mul(dist)).add(vec3(kv[0], kv[1], kv[2]).mul(dist.mul(L4.w))).toVar(`swgCloudLp${k}`);
              // The look wave, round 3: the first steps read the lobes (`lightNear`), so a lobe shades its own crevice.
              tau.addAssign(vec4((k < LOBE_LIGHT_STEPS ? densLN : densL)(lp, heightOf(lp), max(fpLit, T1.z.mul(len)))).x.mul(T1.z.mul(len)));
              if (k === DEPTH_STEPS - 1) tauN.assign(tau);
            }
            // Pass 3, wave 2 (maker T): Ultra's eighth light step (`ST.z`), in the cone past the sixth, the far one then shorter.
            const xOn = ST.z.greaterThan(0.5);
            If(xOn, () => {
              const xm = (prevEnd + LIGHT_EXTRA.end) * 0.5;
              const kv = LIGHT_EXTRA.kernel;
              const dist = T1.z.mul(xm);
              const lp = p.add(Ldir.mul(dist)).add(vec3(kv[0], kv[1], kv[2]).mul(dist.mul(L4.w))).toVar('swgCloudLpX');
              tau.addAssign(vec4(densL(lp, heightOf(lp), max(fpLit, T1.z.mul(LIGHT_EXTRA.end - prevEnd)))).x.mul(T1.z.mul(LIGHT_EXTRA.end - prevEnd)));
            });
            {
              // The far step, on the light's own axis, from the cone's end to the reach.
              const from = select(xOn, float(LIGHT_EXTRA.end), float(prevEnd));
              const fm = from.add(1).mul(0.5);
              const lp = p.add(Ldir.mul(T1.z.mul(fm))).toVar(`swgCloudLp${cone}`);
              tau.addAssign(vec4(densL(lp, heightOf(lp), max(fpLit, T1.z.mul(float(1).sub(from))))).x.mul(T1.z.mul(float(1).sub(from))));
            }
            // Each body's light at the sample's own height through the air, through the cloud by the light march's depth: the
            // octaves' falls worked once a sample for every body, each body's phases its ray's (the look wave, round 1).
            const hKm = max(y.mul(0.001), 0.001).toVar('swgCloudHKm');
            // The colour wave: the multiple-scattering octaves eased up the layer from `octaveBase` (L13.y) at its base.
            // The shape proof: the profile's full form packs its light's depth into the profile beside the height share
            // (`packDimHwOf`), read apart here (today's y is the height share itself).
            const dY = profile ? fract(d.y).toVar('swgCloudHwP') : d.y;
            const dimP = profile ? floor(d.y).mul(1 / PROFILE_DIM_STEPS).toVar('swgCloudDimP') : null;
            const falls = octaveFallsOf(LIGHT_NODE, look, tau, [0, 0, 0, 0], mix(L13.y, float(1), dY)).map((v: Any, k: number) => float(v).toVar(`swgCloudFall${k}`));
            // The shape proof (WIRING section 4): the glow of multiple scattering weighted by the profile (`depthGlowOf`, its
            // extinction relaxed toward the light and deeper in), a share of the light like an octave's fall, added to each body's
            // octaves at its first multiple-scattering octave's phase. Arithmetic on numbers the sample has: no read.
            const glowP = plookL && dimP ? float(depthGlowOf(SHAPE_NODE, plookL, dimP, dY, tau, cL)).toVar('swgCloudGlowP') : null;
            const lit = (dirB: Any, top: Any, ph: Any[], tag: string): Any => {
              const ta = vec3(tables.transmittanceAt(hKm, dirB.y)).toVar(`swgCloudTa${tag}`);
              return top.mul(ta).mul(glowP ? octavesWith(LIGHT_NODE, falls, ph).add(glowP.mul(ph[1])) : octavesWith(LIGHT_NODE, falls, ph));
            };
            // The look wave, round 2: the sun's light taken toward a neutral white of its luminance by day (`sunNeutral` now,
            // `L11.y`) and the moon's raised by `moonLight` (`L11.w`).
            const lS = lit(n.sunDir, n.sunTop, phS, 'S').add(lit(n.sun2Dir, n.sun2Top, phS2, 'S2')).toVar('swgCloudLsun');
            const lsY = dot(lS, vec3(0.2126, 0.7152, 0.0722));
            const Ls = mix(lS, vec3(lsY), L11.y).add(lit(n.moonDir, n.moonTop, phM, 'M').mul(L11.w)).toVar('swgCloudLs');
            // The look wave, round 1: dark rims with the light behind and the inner glow with it ahead, by the depth toward the
            // light (`rimsByDepth` 1) or the sample's own density (0, wave 1's powder).
            const depthIn = mix(sig.mul(L4.x), tauN, L7.w);
            // (In the profile's program today's inner glow is taken at `todayGlow` of itself, beside the glow by depth.)
            const dl = depthLightOf(LIGHT_NODE, look, PL4 ? L7.z.mul(PL4.w) : L7.z, depthIn, cL);
            // Pass 3, wave 2 (maker B, the night): along the night light's way, as at the camera.
            const ms = dot(vec3(tables.multiScatterAt(hKm, Ldir.y)), vec3(1 / 3));
            // The look wave, round 1: the sky's light taken by the cloud above (`skyAbove`, never under `skyLeast`), and its sunward
            // third by the light march's depth (`skyBorrow`), so a shaded side takes the zenith's and the far side's colour.
            const sky = skyLightOf(LIGHT_NODE, d.z, L8.x, L8.z);
            const amb0 = ambUp.add(ambSun.mul(exp(tau.mul(L8.w).negate()))).mul(sky).mul(ambientShareOf(LIGHT_NODE, ms, msCamL, dY, L4.z)).mul(L4.y).mul(L11.z);
            // The shape proof (WIRING section 4): in the profile's program the ambient falls with the sample's depth into the
            // profile (`ambientDepthOf`: creases and a heart dark in shade, billow tops sky-lit), on top of today's terms.
            const amb = plookL && dimP ? amb0.mul(ambientDepthOf(SHAPE_NODE, plookL, dimP)) : amb0;
            // The colour wave: the ground's light up into the base, fading to none at the layer's top.
            const S = Ls.mul(dl).add(amb).add(bounce.mul(float(1).sub(dY))).mul(L2.w).toVar('swgCloudS');
            const add = stepLightOf(LIGHT_NODE, S, sig, ds);
            const Tn = T.mul(exp(sig.mul(ds).negate())).toVar('swgCloudTn');
            L.addAssign(add.mul(T));
            dSum.addAssign(tm.mul(T.sub(Tn)));
            wSum.addAssign(T.sub(Tn));
            // Pass 3, wave 2 (maker T): the drift of the layer that gave this sample the most (the contract's s3.zw, m/s).
            vSum.addAssign(vec4(face.slot(int(d.w), 3)).zw.mul(T.sub(Tn)));
            T.assign(Tn);
          }).Else(() => {
            // The colour wave: an empty sample at the distance step arms the fine surface step (an empty short step does not:
            // a surface past its re-walk is taken at the next sample, never walked again), and none is walked behind it.
            // The static wave, part 2: whether this empty sample stands near a cloud's cut (its margin, the density's y where it
            // holds no cloud, within `cloudNear` (T15.x) widths of the cut's band), and the last empty sample before it.
            const near = T15.x.greaterThan(0).and(d.y.greaterThan(T15.x.negate())).toVar('swgCloudClNear');
            const lastEmpty = float(sfLast).toVar('swgCloudClLast');
            sfWas.assign(select(sfOn.lessThan(0.5).and(clOn.lessThan(0.5)), float(1), sfWas));
            sfLast.assign(tm);
            // Within the walk an empty sample past the walked stretch (a hole in the skin, or out the far side) ends it.
            If(sfOn.greaterThan(0.5), () => {
              sfLeft.assign(max(sfLeft.sub(1), 0));
              sfOn.assign(select(sfLeft.greaterThan(0.5), float(1), float(0)));
            });
            // The static wave, part 2: within the fine walk, an empty sample past the edge counts, and `cloudStepEmpty` (T13.x) of
            // them in a row give the ray back to the distance step, armed for the next cloud's entry (its step added to the ray's).
            // A sample near a cloud's cut never counts (the walk is between a cloud's lobes, or about to meet one).
            const inFine = clOn.greaterThan(0.5).toVar('swgCloudClWalking');
            If(inFine, () => {
              clSig.assign(0);
              sfSpent.addAssign(1);
              clMiss.addAssign(1);
              clSpentN.addAssign(1);
              clMarg.assign(min(d.y, 0));
              If(near, () => {
                clEmpty.assign(0);
              }).ElseIf(tm.greaterThanEqual(clFrom), () => {
                clEmpty.addAssign(1);
              });
              // (and once the ray has spent `cloudApproachMost` (T16.x) on the walk and the approach, this one ends it)
              If(clEmpty.greaterThanEqual(T13.x).or(clSpentN.greaterThanEqual(T16.x)), () => {
                clOn.assign(0);
                sfWas.assign(1);
              });
            }).ElseIf(near.and(T12.z.greaterThan(0)).and(sfOn.lessThan(0.5)).and(clReach).and(clApp.lessThan(ds0)).and(t.greaterThanEqual(T15.w)).and(clSpentN.lessThan(T16.x)), () => {
              // The approach: an empty sample at the distance step that stands near a cloud's cut is not the end of it. The
              // march steps back to the last empty sample (never more than this step) and walks the stretch again in approach
              // steps, so an edge a long step would graze is met within an approach step (the hit-or-miss of one long step at a
              // far edge, held still, was the wave's dotted dither); empty samples count toward the walk's end only past here.
              const back = max(lastEmpty, t.sub(ds));
              clSpentN.addAssign(1);
              clMarg.assign(min(d.y, 0));
              clOn.assign(1);
              clMiss.assign(1);
              clEmpty.assign(0);
              clSig.assign(0);
              clIn.assign(0);
              clFrom.assign(tm);
              sfWas.assign(0);
              sfSpent.addAssign(1);
              t.assign(back.sub(ds));
            });
            // Over clear map the step grows (where a band holds the point and its map has no cover at all), up to the longest.
            // Pass 3, W2b: never past `growMost` (T2.w) times the distance's own step (the march's constant 8 until now). Not
            // within the fine walk (the static wave).
            grow.assign(select(inFine.or(clOn.greaterThan(0.5)), float(1), min(grow.mul(select(fract(d.w).lessThan(1e-3), T2.x, float(1))), T2.w)));
            // The look wave, round 1: past a heap's edge, back to the cheap pass.
            empty.addAssign(1);
            If(T3.x.greaterThan(0.5).and(empty.greaterThanEqual(T3.z)), () => {
              fine.assign(0);
            });
          });
          t.addAssign(ds);
        });
      });
    });
    const endD = min(maxT, T1.y);
    const meanD = select(wSum.greaterThan(1e-4), dSum.div(max(wSum, 1e-9)), endD);
    const light = min(L.mul(stored), vec3(PRE_FIXED.cap));
    const bad = notFinite(light.x).or(notFinite(light.y)).or(notFinite(light.z)).or(notFinite(T));
    // Pass 3, wave 2 (maker T): the distances in kilometres (a storm's reach is past a half float's metres), the drift beside them.
    const vel = select(wSum.greaterThan(1e-4), vSum.div(max(wSum, 1e-9)), vec2(0));
    // (The pick says a far tile's marched pixel as its pixel plus four, and a far tile left unmarched as minus one: the resolve
    // keeps such a tile's other pixels on their own history.)
    return TRACE_OUT(select(bad, vec4(0, 0, 0, 1), vec4(light, clamp(T, 0, 1))), vec4(meanD.mul(DIST_UNIT), endD.mul(DIST_UNIT), vel.x, vel.y), vec4(select(skip, float(-1), select(farOn, subPx.add(4), subPx)), 0, 0, 1));
  })().toConst();
  m.fragmentNode = outputStruct(out.get('light'), out.get('dist'), out.get('pick'));
  // (The profile's program: the composite in place of the shape and the detail volumes, the map's third slice's two pictures more.)
  return graph(m, profile ? 10 : 9, { uniforms: { p0: P0, p1: P1, turn: TURN, tr: TR, t0: T0, t1: T1, t2: T2, l0: L0, l1: L1, l2: L2, l3: L3, l4: L4, light: LIGHT, st: ST, ru: RU, qs: QS, t12: T12, t13: T13, t14: T14, t15: T15, t16: T16 }, textures: R.prof ? { depth, curl, blue, composite: R.prof.composite } : { depth, shape, detail, curl, blue } });
}

// ---------------------------------------------------------------- the composite's graph

/**
 * What the composite reads: the picture coming in, the trace's two pictures (pass 3, wave 2, maker T: by `{ value }`, the
 * resolved history this frame or the whole trace marched in flight mode), the scene's depth and its see-through layer.
 */
export interface CompositeSources {
  input: { value: THREE.Texture | null };
  trace: { light: { value: THREE.Texture | null }; dist: { value: THREE.Texture | null } };
  depth: THREE.Texture;
  see: THREE.Texture;
  reversed: boolean;
}

function halfFallback(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/**
 * The composite: each pixel's trace from its four nearest texels by the bilinear weights times how near each texel's ray end
 * is to the pixel's own distance (where none is near, the nearest in distance whole), the cloud hazed at its mean distance by
 * the haze pass's rule, laid over the picture with the see-through layer back over it. Opaque, writing its alpha as one (a
 * full-screen pass writes its target outright: the September march's first bug was an alpha read as coverage), and keeping
 * the picture wherever anything is not a number.
 */
export function compositeGraph(u: CloudMarchUniforms, s: CompositeSources): ChainGraph {
  const tables = AIR.tables;
  if (!tables) throw new Error('the clouds composite through the air: its tables must exist first');
  CLOUD_MARCH_STATS.built++;
  const m = chainMaterial('fx.gpu.clouds.composite');
  m.blending = THREE.NoBlending;
  m.transparent = false;
  const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
  const P0 = g(u.p0);
  const P1 = g(u.p1);
  const TURN = g(u.turn);
  // Pass 3, wave 2 (maker T): the size of the trace read this frame (`CLOUD_RU.ct`: the history's, or flight mode's smaller one).
  const CT = g(CLOUD_RU.ct);
  const T1 = g(u.t1);
  const T2 = g(u.t2);
  // The static wave: the held jitter's distance and the held cloud's smoothing.
  const T12 = g(u.t12);
  const T14 = g(u.t14);
  const input = liveTexture(s.input, halfFallback());
  const tl = liveTexture(s.trace.light, halfFallback());
  const td = liveTexture(s.trace.dist, halfFallback());
  const depth = texture(s.depth);
  const see = texture(s.see);
  // The march's view, read once a render (a small whole number written, never boxed).
  const VIEW = int(uniform(0).setGroup(renderGroup).onRenderUpdate(() => CLOUD_DRAW.view));
  m.fragmentNode = Fn(() => {
    const st = uv();
    const px = ivec2(st.mul(P1.zw));
    // Every read at the top, before anything branches.
    const c = vec4(input.sample(st)).toVar('swgCloudCC');
    const sv = vec4(see.load(px)).toVar('swgCloudCS');
    If(notFinite(sv.x).or(notFinite(sv.y)).or(notFinite(sv.z)).or(notFinite(sv.w)), () => {
      sv.assign(vec4(0, 0, 0, 1));
    });
    const dz = float(depth.load(px).x).toVar('swgCloudCD');
    const ndc = ndcOf(st).toVar('swgCloudCNdc');
    const dist = min(select(skyDepth(dz, s.reversed), T1.y, rayLengthOf(viewZ(dz, P0.x, P0.y, s.reversed), ndc, P1)), T1.y).toVar('swgCloudCDist');
    // The trace is sampled at its own size (`CT`, the picture read this frame): its coordinates are the pixel's share of the
    // screen times the trace's texels (the September march's third bug read a half-size product's taps at every size); its
    // four nearest texels weighed by how near each ray's end is to this pixel's distance (`traceTapsOf`, the motion's read too).
    const taps = traceTapsOf(tl, td, CT.xy, st, dist, T2.y, 'C');
    const tr = taps.tr;
    const meanD = taps.meanD.toVar('swgCloudCMean');
    // The static wave: held cloud (its mean distance past `jitterHoldFrom`, T12.x) whose four texels share this pixel's surface is
    // read through the cubic B-spline over 4 by 4 cells of the trace by `heldSmooth` (T14.y), a low-pass about a cell wide: a
    // held jitter leaves a fixed blue-noise dither where a step hits or misses cloud, and blue noise is made to be read through
    // such a filter as the gradient it stands for. Never across a surface (a roof, a ridge, a hull keeps its own).
    const sw = T14.y.mul(select(taps.all.greaterThan(0.5).and(meanD.greaterThan(T12.x)), float(1), float(0))).toVar('swgCloudCSw');
    If(sw.greaterThan(0), () => {
      // (cells `heldBlur` (T14.w) trace texels a side, each read as one filtered tap at its middle: its texels' mean)
      tr.assign(mix(tr, bsplineCellsOf(SHAPE_NODE, tl, td, CT.xy, T14.w, st, dist, T2.y), sw));
    });
    // The cloud hazed at its mean distance by the haze pass's own rule (the volume to 24 km, the sky view and the far rule
    // past it), the air's light stood in the stored picture's units; what the air adds laid in the share the cloud covers.
    const a = airTerms(tables, ndc, max(meanD, 1), P1, TURN, 'Cloud');
    const Tc = clamp(tr.w, 0, 1).toVar('swgCloudCTc');
    // The look wave, round 3: that air eased from none to the whole by `airFront` (T2.z; 1 as the air makes it).
    const cloud = tr.rgb.mul(mix(vec3(1), a.t, T2.z)).add(a.l.mul(storedOf()).mul(float(1).sub(Tc)).mul(T2.z));
    // The solid as the haze pass left it, less the see-through layer it laid back, times what gets through the cloud; then the
    // cloud; then the layer over it.
    const solid = max(c.rgb.sub(sv.rgb), vec3(0));
    const outC = solid.mul(Tc).add(cloud).add(sv.rgb).toVar('swgCloudCOut');
    // The console's views (`setMarchView`), in the stored picture's units so the eye shows them grey: the mean distance, what gets through.
    If(VIEW.equal(1), () => {
      outC.assign(vec3(clamp(meanD.div(T1.y), 0, 1)).mul(storedOf()));
    }).ElseIf(VIEW.equal(2), () => {
      outC.assign(vec3(Tc).mul(storedOf()));
    });
    const bad = notFinite(outC.x).or(notFinite(outC.y)).or(notFinite(outC.z));
    return vec4(clamp(select(bad, c.rgb, outC), vec3(0), vec3(CHAIN_NUMBERS.sanitize.stored)), 1);
  })();
  return graph(m, 5, { uniforms: { p0: P0, p1: P1, turn: TURN, ct: CT, t1: T1, t2: T2, t12: T12, t14: T14 }, textures: { input, traceLight: tl, traceDist: td, depth, see } });
}

// ---------------------------------------------------------------- the pass

/** Every pass made and not yet let go of, newest last: the console's word on what draws. */
const LIVE: GpuCloudPass[] = [];
export function cloudPassNow(): GpuCloudPass | null {
  return LIVE.length > 0 ? LIVE[LIVE.length - 1] : null;
}

/**
 * The map's face and its readiness, handed by the map's maker (`cloudMapGpu.ts`): the face, whether its pipelines have landed
 * and its map is drawn, and its frame (the map rewritten for this camera, called by the march just before it draws). Null
 * until it is handed.
 */
export const CLOUD_FACE: { face: CloudMapFace | null; ready: () => boolean; frame: ((camera: THREE.PerspectiveCamera) => void) | null } = {
  face: null,
  ready: () => false,
  frame: null,
};

/**
 * The trace the march drew last (its colour picture, whose alpha is what gets through the cloud), for the lens flare's read at
 * the sun's pixel (`gpuFlare.ts`); null until a march has drawn. The flare reads it only on a frame the march drew.
 */
export const CLOUD_TRACE: { value: THREE.Texture | null } = { value: null };

/** A target of a chain buffer's own kind (half floats, no depth, no stencil): the composite is compiled against it in play. */
const WARM_BUFFER = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, samples: 0 });

/** Pass 3, wave 2 (maker T): the motion's stand-in where the scene carries no motion buffer (the motion is then never drawn). */
const MOTION_STAND_IN = (() => {
  const t = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  t.needsUpdate = true;
  return t;
})();

/**
 * The clouds' pass (the registry's `clouds`, after the haze and before the edge smoothing), registered by the WebGPU chain's
 * spine under our sky alone. With the switch off it makes nothing and is never on, so the frame and its pipelines are the
 * base's; on, it builds its graphs off the frame (the noise's computes, the march against its trace and the composite against
 * a chain buffer's kind, each compiled before its first draw), bakes the noise a slab a frame, and draws once all has landed.
 */
export class GpuCloudPass implements FxPass {
  readonly id: FxPassId = 'clouds';
  readonly timerLabel = 'pass:clouds';
  private readonly renderer: Any;
  private readonly sceneTarget: THREE.RenderTarget;
  private readonly see: THREE.Texture | null;
  private readonly input = { value: null as THREE.Texture | null };
  /**
   * Pass 3, wave 2 (maker T): the march draws into `quarter` under the fill-in (a quarter of the trace's pixels, three outputs:
   * the light and what gets through, the distances and drift, which pixel of its two by two), or into `whole` (the whole trace
   * marched, in flight mode at its smaller size, or with the fill-in off at the trace's); the resolve into one of `hist` (the
   * trace's size, two taken in turn), which the composite then reads; the clouds' motion into `motionRT` (the scene's size).
   */
  readonly quarter: THREE.RenderTarget;
  readonly whole: THREE.RenderTarget;
  private readonly hist: [THREE.RenderTarget, THREE.RenderTarget];
  private hLast = 0;
  readonly motionRT: THREE.RenderTarget;
  /** The trace the composite and the motion read this frame, and last frame's history the resolve reads. */
  private readonly traceIn = { light: { value: null as THREE.Texture | null }, dist: { value: null as THREE.Texture | null } };
  private readonly histIn = { light: { value: null as THREE.Texture | null }, dist: { value: null as THREE.Texture | null }, aux: { value: null as THREE.Texture | null } };
  /** What the resolve reads of this frame's march: the quarter's three pictures, or flight mode's whole trace's. */
  private readonly marchIn = { light: { value: null as THREE.Texture | null }, dist: { value: null as THREE.Texture | null }, pick: { value: null as THREE.Texture | null } };
  private readonly sceneMotion: THREE.Texture | null;
  private resolveG: ChainGraph | null = null;
  private motionG: ChainGraph | null = null;
  /** The next resolve takes nothing from the history (made, resized, flight mode left, a frame not drawn). */
  private fresh = true;
  private lastFrame = -10;
  private layersVersion = -1;
  private wholeNow = false;
  private readonly flight = newFlightState();
  /** Last drawn frame's camera: its place (metres, doubles), its tangents and its turn's nine elements. */
  private readonly pc = new Float64Array(14);
  private hasPrev = false;
  private readonly wsize = new Int32Array(2);
  private marchG: ChainGraph | null = null;
  /**
   * The shape proof: the profile model's march (`marchGraph`'s `model` 1), built and compiled beside today's against both of the
   * march's targets, so the switch (`PROFILE_LOOK.model`) swaps the material and builds nothing in play.
   */
  private marchP: ChainGraph | null = null;
  /** The model drawn last frame (a switch resets the history, so the other model is drawn at once, never blended in). */
  private modelLast = 0;
  private compG: ChainGraph | null = null;
  private building: Promise<void> | null = null;
  private landed = false;
  private noise: CloudNoise | null = null;
  private readonly size = new Int32Array(2);
  private readonly streaks = new Float64Array(CLOUD_LAYER_MAX * 2);
  /** The static wave: the shared clock's seconds last frame (the history's drift is moved by the clock's own advance). */
  private readonly secs = new Float64Array(1);
  /** The static wave, part 4: frames since the history was last reset (a whole number, held at `FAR_WARM`). */
  private sinceReset = 0;
  private streakVersion = -1;
  private frameNo = 0;
  /** Whether it drew last frame, and why not where it did not (for the console). */
  drewLast = false;
  whyNot: string | null = 'off';

  constructor(renderer: Any, sceneTarget: THREE.RenderTarget) {
    this.renderer = renderer;
    this.sceneTarget = sceneTarget;
    this.see = seeTextureOf(sceneTarget.texture);
    this.sceneMotion = motionTextureOf(sceneTarget.texture);
    const target = (name: string, count: number, filter: THREE.MagnificationTextureFilter): THREE.RenderTarget => {
      const t = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, samples: 0, count });
      t.textures.forEach((x, i) => {
        x.name = `fx.gpu.clouds.${name}.${i}`;
        x.minFilter = filter;
        x.magFilter = filter;
        x.generateMipmaps = false;
      });
      return t;
    };
    this.quarter = target('quarter', 3, THREE.NearestFilter);
    this.whole = target('trace', 3, THREE.NearestFilter);
    // Pass 3, W2a: a third picture, the young history's count of samples.
    this.hist = [target('history0', 3, THREE.LinearFilter), target('history1', 3, THREE.LinearFilter)];
    this.motionRT = target('motion', 1, THREE.NearestFilter);
    LIVE.push(this);
  }

  /** The trace's picture the composite read last (its alpha what gets through the cloud: the flare reads it at the sun's pixel). */
  get traceTexture(): THREE.Texture {
    return this.traceIn.light.value ?? this.hist[0].textures[0];
  }

  /** Whether the graphs are made (a warm-up item there to hand). */
  get built(): boolean {
    return this.marchG !== null && this.marchP !== null && this.compG !== null && this.resolveG !== null && this.motionG !== null;
  }

  /**
   * The graphs made and compiled, once the switch is on and the air's tables and the map's face exist: off the frame, each
   * `compileAsync` asked with its own target set and the renderer's depth and stencil flags that target's (`withTargetDepth`),
   * the old target put back at once; the noise's computes beside them.
   */
  private build(): void {
    if (this.building || !this.see || !AIR.tables || !CLOUD_FACE.face) return;
    const r = this.renderer;
    this.noise = cloudNoise(r);
    const reversed = r.reversedDepthBuffer === true;
    const depth = this.sceneTarget.depthTexture as THREE.Texture;
    this.marchG = marchGraph(CLOUD_U, { depth, reversed, noise: this.noise, face: CLOUD_FACE.face, history: this.histIn.dist });
    // The shape proof: the profile model's program beside it (no frame waits on a program: both compiled here, off the frame).
    this.marchP = marchGraph(CLOUD_U, { depth, reversed, noise: this.noise, face: CLOUD_FACE.face, history: this.histIn.dist }, 1);
    this.compG = compositeGraph(CLOUD_U, { input: this.input, trace: this.traceIn, depth, see: this.see, reversed });
    // Pass 3, wave 2 (maker T): the resolve against a history target, the motion against a chain buffer's kind (one half-float
    // output, no depth), the march against both of its targets (one kind: entering flight mode builds nothing).
    const mn: MarchNodes = this.marchNodes();
    this.resolveG = resolveGraph(mn, CLOUD_RU, { quarter: this.marchIn, history: this.histIn, depth, reversed });
    this.motionG = motionGraph(mn, CLOUD_RU, { motion: this.sceneMotion ?? MOTION_STAND_IN, depth, light: this.traceIn.light, dist: this.traceIn.dist, reversed });
    const jobs: Promise<unknown>[] = [this.noise.compile()];
    const prev = r.getRenderTarget();
    try {
      for (const [into, g] of [
        [this.quarter, this.marchG],
        [this.whole, this.marchG],
        [this.quarter, this.marchP],
        [this.whole, this.marchP],
        [this.hist[0], this.resolveG],
        [WARM_BUFFER, this.motionG],
        [WARM_BUFFER, this.compG],
      ] as const) {
        r.setRenderTarget(into);
        jobs.push(Promise.resolve(withTargetDepth(r, () => r.compileAsync(g.mesh, FX_CAMERA))).catch(() => {}));
      }
    } finally {
      r.setRenderTarget(prev);
    }
    CLOUD_MARCH_STATS.compiles++;
    this.building = Promise.all(jobs).then(() => {
      this.landed = true;
      CLOUD_MARCH_STATS.landed++;
    });
  }

  /** Whether everything is built and baked; asks for what is not (a slab of the noise a frame). Allocates nothing once built. */
  private progress(): boolean {
    if (!CLOUD_DRAW.want) return false;
    if (!this.see) {
      CLOUD_DRAW.waiting = 'the scene target carries no see-through layer (the motion output off at load)';
      return false;
    }
    if (!AIR.tables || !AIR.tables.ready) {
      CLOUD_DRAW.waiting = "the air's tables (our sky over a planet)";
      return false;
    }
    if (!CLOUD_FACE.face) {
      CLOUD_DRAW.waiting = "the map's face (cloudMapGpu.ts)";
      return false;
    }
    this.build();
    if (!this.landed) {
      CLOUD_DRAW.waiting = "the march's pipelines (compiling off the frame)";
      return false;
    }
    if (!this.noise!.bakeStep()) {
      CLOUD_DRAW.waiting = 'the noise (a slab a frame)';
      return false;
    }
    if (!CLOUD_FACE.ready()) {
      CLOUD_DRAW.waiting = "the map's pipelines";
      return false;
    }
    CLOUD_DRAW.waiting = '';
    return true;
  }

  /** The bake whole behind a loading screen (the world's arrival, with the switch on): answers once it is. */
  async bakeBehindScreen(): Promise<void> {
    if (!CLOUD_DRAW.want) return;
    this.build();
    if (this.building) await this.building;
    if (this.noise) await this.noise.bakeAll();
  }

  enabled(ctx: FxFrameContext): boolean {
    CLOUD_DRAW.ready = this.progress();
    // Under water is the camera really below the surface (cameraSubmerged, what anything that draws reads), never the safe
    // answer with its margin (cameraUnderwater, true in plain air near water: the march stood down over Mos Eisley's street).
    const draws = cloudsWouldDraw(ctx.space, ctx.cameraSubmerged, AIR.frame.on && AIR.tables !== null && AIR.tables.ready);
    if (!draws) {
      // Why, in words, only when the console asks (`reason`): a word made each frame is a string made each frame.
      this.drewLast = false;
      CLOUD_DRAW.drew = false;
      if (CLOUD_DRAW.want) CLOUD_MARCH_STATS.skipped++;
    }
    return draws;
  }

  needs(_ctx: FxFrameContext): readonly FxProductId[] {
    return NO_NEEDS;
  }

  reason(ctx: FxFrameContext): string | null {
    return cloudsWhyNot(ctx.space, ctx.cameraSubmerged, AIR.frame.on && AIR.tables !== null && AIR.tables.ready);
  }

  /**
   * The look wave, round 1: the clouds' light way (`sunLightsClouds`): the sun while it is over the true horizon of the highest
   * drawn layer's top and its top-of-air light outshines the moon's, else the air's `lightDir`. Allocates nothing.
   */
  lightWay(): THREE.Vector3 {
    const f = AIR.frame;
    const F = CLOUD_FEED;
    const st = F.stack;
    let top = -1e9;
    if (st) {
      const V = CLOUD_LAYER_VEC4 * 4;
      const bt = F.bandTop;
      for (let i = 0; i < F.count && i < CLOUD_LAYER_MAX; i++) {
        const o = i * V;
        // The look wave, round 2: the band's top (the tallest type standing at the level), not the whole layer's thickness.
        const ti = bt ? bt[i] : st[o + 1];
        if (st[o + 7] > 0 && st[o + 2] > 0 && ti > top) top = ti;
      }
    }
    if (top < -1e8) return f.lightDir;
    // The top over the air's datum: the camera's own height over it plus the layer's top over the camera.
    const topKm = f.heightKm + (top - CLOUD_U.p0.z) * 0.001;
    const s = f.sunTop;
    const m = f.moonTop;
    const sunLum = s.r + s.g + s.b;
    const moonLum = m.r + m.g + m.b;
    return sunLum > moonLum && sunLightsClouds(f.sunDir.y, topKm) ? f.sunDir : f.lightDir;
  }

  prepare(ctx: FxFrameContext): void {
    const u = CLOUD_U;
    const cam = ctx.camera.position;
    u.p0.x = ctx.near;
    u.p0.y = ctx.far;
    u.p0.z = cam.y;
    u.p0.w = AIR.frame.heightKm;
    u.p1.x = ctx.tanHalfFov.x;
    u.p1.y = ctx.tanHalfFov.y;
    // The camera's turn, element by element (three's `setFromMatrix4` hands nine numbers across a call).
    const t = u.turn.elements;
    const mw = ctx.camera.matrixWorld.elements;
    t[0] = mw[0];
    t[1] = mw[1];
    t[2] = mw[2];
    t[3] = mw[4];
    t[4] = mw[5];
    t[5] = mw[6];
    t[6] = mw[8];
    t[7] = mw[9];
    t[8] = mw[10];
    // The look wave, round 1 (dusk from below, §1 item 13): the light march looks toward the sun while it still lights the highest
    // drawn layer's top and outshines the moon there, though the land's light has turned to the moon; else the air's way.
    const ld = this.lightWay();
    u.light.x = ld.x;
    u.light.y = ld.y;
    u.light.z = ld.z;
    writeRimNow(u, AIR.frame.sunDir.y);
    // Pass 3, wave 2 (maker B, the night): the share of the night's floor the clouds take (the drama, eased in as the sun goes 0
    // to 6 degrees down: its sine 0 to -0.1) times the floor as a sky radiance (an even hemisphere giving its light on a level
    // surface is that light over pi), field by field. At the drama's 0 start the clouds are lit by the moons and the sky they
    // hide alone (a real night: dark gaps in the stars); at 1 by the floor as the land is.
    const fl = AIR.frame.floor;
    const nv = u.night;
    const sunDown = -AIR.frame.sunDir.y * 10;
    const share = CLOUD_LOOK.nightDrama * Math.min(1, Math.max(0, sunDown)) * INV_PI;
    nv.x = fl.r * share;
    nv.y = fl.g * share;
    nv.z = fl.b * share;
    nv.w = 0;
    // The colour wave (pass 3, W1): the ground's albedo in force (the air record's), for the bounce into a cloud's base.
    const gr = AIR.frame.ground;
    const g0 = u.g0;
    g0.x = gr.r;
    g0.y = gr.g;
    g0.z = gr.b;
    writeDials(u);
    // The shape proof: the profile model's dials (its program alone reads them; written whichever is drawn, allocating nothing).
    writeProfileDials(u);
    writeEvolve(u, CLOUD_FEED.seconds, AIR.frame.sunDir.y);
    // Pass 3, W2b part C: the map's base channel's scale, as the run packed the map this frame.
    u.t11.x = CLOUD_FEED.baseScale;
    this.frameNo++;
    // A golden-ratio walk of the jitter's phase, frame by frame (the edge smoothing gathers it), for the samples nearer than
    // `jitterHoldFrom`; past it the march takes each pixel's own fraction with no phase (the static wave, part 1).
    u.tr.z = (this.frameNo * 0.6180339887) % 1;
    u.tr.w = CLOUD_TUNE.jitter;
    const F = CLOUD_FEED;
    if (F.stack) {
      if (F.version !== this.streakVersion) {
        this.streakVersion = F.version;
        const n = F.layers.length < CLOUD_LAYER_MAX ? F.layers.length : CLOUD_LAYER_MAX;
        for (let i = 0; i < n; i++) {
          const l = F.layers[i];
          streakInto(l.types, l.shares, l.seed, l.turn, this.streaks, i * 2);
        }
      }
      writeOffsets(u, F.stack, F.count, F.drift, this.streaks, cam);
    }
    this.prepareReuse(ctx);
  }

  /**
   * Pass 3, wave 2 (maker T): the tier's steps and each layer's reach (the ray's end the farthest a drawn layer reaches); flight
   * mode (`flightStep`); whether this frame resets the history (a cut, a frame not drawn, flight mode left, the layers changed);
   * last frame's camera against this one's (the move in doubles, its turn and tangents); the fill-in's dials. Allocates nothing.
   */
  private prepareReuse(ctx: FxFrameContext): void {
    const u = CLOUD_U;
    const R = CLOUD_RU;
    const F = CLOUD_FEED;
    const cam = ctx.camera.position;
    writeReachInto(u, F.stack, F.count);
    // Pass 3, W2a's fixer: the camera's height and the frame's seconds carried to the flight step in its record, never handed
    // across the call (`flightStepKept`: the march's allocation suite's 24 bytes a frame).
    const fs = this.flight;
    fs.inY = cam.y;
    fs.inDt = ctx.dt > 0 ? ctx.dt : 0;
    const dt = fs.inDt;
    const cut = ctx.cameraCut === true;
    if (cut) flightForget(fs);
    const flying = flightStepKept(fs, CLOUD_FLIGHT.ship, F.stack, F.count);
    if (flying && !CLOUD_FLIGHT.on) CLOUD_REUSE_STATS.flightEntered++;
    CLOUD_FLIGHT.on = flying;
    // The fine surface step's reach: its own in flight mode, where every ray is marched each frame (`surfaceFlight`).
    u.t6.z = flying ? CLOUD_TUNE.surfaceFlight : CLOUD_TUNE.surfaceReach;
    // Pass 3, W2b: and the edge search's (`searchFlight`), for the same reason.
    u.t10.z = flying ? CLOUD_TUNE.searchFlight : CLOUD_TUNE.searchReach;
    // The static wave: and the fine walk's (`cloudStepFlight` in flight; on foot the march's whole reach).
    u.t15.z = flying ? CLOUD_TUNE.cloudStepFlight : CLOUD_FINE_ALL;
    // And the longest stride over clear map: short on foot, where the jitter is held and a long stride would step over a small
    // heap at the same pixels every frame; flight mode's own, where every ray is marched each frame and the budget is tight.
    u.t12.y = flying ? CLOUD_TUNE.clearMostFlight : CLOUD_TUNE.clearMost;
    const whole = flying || CLOUD_TUNE.reuse < 0.5;
    this.wholeNow = whole;
    const missed = ctx.frame !== this.lastFrame + 1;
    this.lastFrame = ctx.frame;
    // The shape proof: a switch of the density model resets the history as a change of layers does (the other model drawn at
    // once, never blended in over the history's frames).
    const model = PROFILE_LOOK.model >= 0.5 ? 1 : 0;
    const moved = F.version !== this.layersVersion || model !== this.modelLast;
    this.layersVersion = F.version;
    this.modelLast = model;
    // Pass 3, W2a: a jump the app did not call a cut (moved, turned or zoomed past `cutMove`, `cutTurn`, `cutZoom` in a frame)
    // resets the history too: reprojected, last frame's clouds would be a picture of somewhere else.
    const pcv = this.pc;
    const mwv = ctx.camera.matrixWorld.elements;
    // The rule written here in the frame against the dials `writeCutDials` keeps worked (`CUT_DIALS`: the move squared, the
    // turn's cosine, the zoom).
    writeCutDials();
    const ci = CUT_DIALS;
    const mx = cam.x - pcv[0];
    const my = cam.y - pcv[1];
    const mz = cam.z - pcv[2];
    const tz = ctx.tanHalfFov.y;
    const jumped = this.hasPrev && (mx * mx + my * my + mz * mz > ci[0] || mwv[8] * pcv[11] + mwv[9] * pcv[12] + mwv[10] * pcv[13] < ci[1] || (pcv[4] > 1e-9 && (tz > pcv[4] * ci[2] || tz * ci[2] < pcv[4])));
    if (jumped) CLOUD_REUSE_STATS.cuts++;
    const reset = cut || jumped || missed || moved || this.fresh || !this.hasPrev;
    const ru = R.ru;
    ru.x = whole ? 0 : 1;
    // The phase walks twelve frames: four for the tile's order, and three turns of each side of a depth edge (one to three pixels).
    ru.y = this.frameNo % 12;
    // The static wave, part 4: the far fill-in's frame, sixteen (four tiles in turn, each a quarter as fast through its pixels).
    R.ff.y = this.frameNo % 16;
    ru.z = reset ? 1 : 0;
    // The static wave: the history is moved back by the clouds' drift over the shared clock's own advance this frame, not the
    // frame's seconds, so a held clock (the bench's pin, a paused weather) moves no history: with the drift's wind and the frame's
    // seconds, a cloud standing still was reprojected as if it drifted, and a far tile kept on its history for sixteen frames slid
    // half a pixel before each refresh (V4's heaps flickered 6 levels at the 99th). Within a second (a larger jump is no frame's).
    const adv = F.seconds - this.secs[0];
    this.secs[0] = F.seconds;
    ru.w = adv > 0 && adv < 1 ? adv : 0;
    // Last frame's camera against this one's: the move worked in doubles (nothing measured from the world's middle reaches the
    // card), last frame's turn and tangents; at a reset, this frame's own (the history is not read).
    const pc = this.pc;
    const mw = ctx.camera.matrixWorld.elements;
    const pt = R.prevTurn.elements;
    const dc = R.dc;
    if (reset) {
      dc.x = 0;
      dc.y = 0;
      dc.z = 0;
      R.pt.x = ctx.tanHalfFov.x;
      R.pt.y = ctx.tanHalfFov.y;
      pt[0] = mw[0];
      pt[1] = mw[1];
      pt[2] = mw[2];
      pt[3] = mw[4];
      pt[4] = mw[5];
      pt[5] = mw[6];
      pt[6] = mw[8];
      pt[7] = mw[9];
      pt[8] = mw[10];
    } else {
      dc.x = cam.x - pc[0];
      dc.y = cam.y - pc[1];
      dc.z = cam.z - pc[2];
      R.pt.x = pc[3];
      R.pt.y = pc[4];
      for (let i = 0; i < 9; i++) pt[i] = pc[5 + i];
    }
    // The static wave, part 4: frames since the history was last reset (the far fill-in waits `FAR_WARM` of them).
    this.sinceReset = reset ? 0 : this.sinceReset < FAR_WARM ? this.sinceReset + 1 : FAR_WARM;
    pc[0] = cam.x;
    pc[1] = cam.y;
    pc[2] = cam.z;
    pc[3] = ctx.tanHalfFov.x;
    pc[4] = ctx.tanHalfFov.y;
    pc[5] = mw[0];
    pc[6] = mw[1];
    pc[7] = mw[2];
    pc[8] = mw[4];
    pc[9] = mw[5];
    pc[10] = mw[6];
    pc[11] = mw[8];
    pc[12] = mw[9];
    pc[13] = mw[10];
    this.hasPrev = true;
    writeReuseDials(R);
    if (this.sinceReset < FAR_WARM) R.ff.x = 0;
  }

  render(ctx: FxFrameContext, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget | null): boolean {
    if (output === null || !this.marchG || !this.compG || !this.resolveG || !this.motionG) return false;
    const r = ctx.renderer as Any;
    const u = CLOUD_U;
    const R = CLOUD_RU;
    if (u.p1.z !== input.width || u.p1.w !== input.height) {
      u.p1.z = input.width;
      u.p1.w = input.height;
    }
    const whole = this.wholeNow;
    this.sizeTrace(whole);
    // The map rewritten for this camera first (the map's maker's frame), then the march, then the resolve, the composite and
    // the clouds' motion.
    CLOUD_FACE.frame?.(ctx.camera);
    let readL: THREE.Texture;
    let readD: THREE.Texture;
    // Pass 3, wave 2 (maker T): the march into the quarter (the fill-in) or into the whole trace (flight mode, the fill-in off).
    // The static wave, part 4: last frame's history handed in first (the far fill-in reads where each tile's cloud stood).
    const lastH = this.hist[this.hLast];
    this.histIn.light.value = lastH.textures[0];
    this.histIn.dist.value = lastH.textures[1];
    this.histIn.aux.value = lastH.textures[2];
    const into = whole ? this.whole : this.quarter;
    r.setRenderTarget(into);
    // The shape proof: the program of the model drawn (`PROFILE_LOOK.model`), each compiled against both targets at the build.
    r.render((this.modelLast === 1 && this.marchP ? this.marchP : this.marchG).mesh, FX_CAMERA);
    if (whole) CLOUD_REUSE_STATS.fullFrames++;
    if (whole && !CLOUD_FLIGHT.on) {
      // The fill-in off: the whole trace read as it is (wave 1's way, every pixel each frame); the history waits.
      readL = this.whole.textures[0];
      readD = this.whole.textures[1];
      R.ct.x = this.whole.width;
      R.ct.y = this.whole.height;
      this.fresh = true;
    } else {
      // Resolved into the history not read, from the one read: the quarter's new rays, or in flight mode the whole trace at its
      // smaller size, every texel new and keeping flight's short history. The resolve reads the march's target's own size and
      // writes the history's (the trace's).
      const last = this.hist[this.hLast];
      const next = this.hist[1 - this.hLast];
      this.histIn.light.value = last.textures[0];
      this.histIn.dist.value = last.textures[1];
      this.histIn.aux.value = last.textures[2];
      this.marchIn.light.value = into.textures[0];
      this.marchIn.dist.value = into.textures[1];
      this.marchIn.pick.value = into.textures[2];
      R.qs.x = into.width;
      R.qs.y = into.height;
      if (CLOUD_U.tr.x !== next.width || CLOUD_U.tr.y !== next.height) {
        CLOUD_U.tr.x = next.width;
        CLOUD_U.tr.y = next.height;
      }
      r.setRenderTarget(next);
      r.render(this.resolveG.mesh, FX_CAMERA);
      this.hLast = 1 - this.hLast;
      readL = next.textures[0];
      readD = next.textures[1];
      R.ct.x = next.width;
      R.ct.y = next.height;
      if (R.ru.z > 0.5) CLOUD_REUSE_STATS.resets++;
      CLOUD_REUSE_STATS.resolved++;
      if (CLOUD_FLIGHT.on) CLOUD_REUSE_STATS.flightFrames++;
      this.fresh = false;
    }
    this.traceIn.light.value = readL;
    this.traceIn.dist.value = readD;
    CLOUD_TRACE.value = readL;
    this.input.value = input.texture;
    r.setRenderTarget(output);
    r.render(this.compG.mesh, FX_CAMERA);
    // The clouds' motion for the edge smoothing, where it draws this frame (it stands after this pass in the chain).
    const taa = taaPassNow();
    if (this.sceneMotion && taa && taa.canDraw()) {
      if (this.motionRT.width !== input.width || this.motionRT.height !== input.height) this.motionRT.setSize(input.width, input.height);
      r.setRenderTarget(this.motionRT);
      r.render(this.motionG.mesh, FX_CAMERA);
      TAA_MOTION_IN.value = this.motionRT.texture;
      TAA_MOTION_IN.frame = ctx.frame;
      CLOUD_REUSE_STATS.motionDrawn++;
    }
    this.drewLast = true;
    this.whyNot = null;
    CLOUD_DRAW.drew = true;
    CLOUD_DRAW.drewFrame = ctx.frame;
    CLOUD_MARCH_STATS.drawn++;
    return true;
  }

  /**
   * The trace sized to the display (its CSS pixels: neither the pixel ratio nor the render scale multiplies it), capped by the
   * budget: the history at the trace's size and the quarter at half of it each way; the whole trace at flight mode's share
   * under the fill-in, at the trace's with it off (a dial moved, never a mode entered, resizes it). `whole` says which the march
   * draws into this frame, whose size its `tr` takes.
   */
  private sizeTrace(whole: boolean): void {
    const el = this.renderer.domElement as HTMLCanvasElement | undefined;
    // Whole numbers (a canvas's client size is; the scene's held as one), so nothing is boxed across the call.
    const w = el && el.clientWidth > 0 ? el.clientWidth | 0 : CLOUD_U.p1.z | 0;
    const h = el && el.clientHeight > 0 ? el.clientHeight | 0 : CLOUD_U.p1.w | 0;
    traceSizeOf(w, h, this.size);
    traceSizeAt(w, h, CLOUD_TUNE.reuse < 0.5 ? CLOUD_TUNE.trace : CLOUD_TUNE.flightTrace, this.wsize);
    const hw = this.size[0];
    const hh = this.size[1];
    for (const t of this.hist) {
      if (t.width !== hw || t.height !== hh) {
        t.setSize(hw, hh);
        this.fresh = true;
      }
    }
    const qw = (hw + 1) >> 1;
    const qh = (hh + 1) >> 1;
    if (this.quarter.width !== qw || this.quarter.height !== qh) this.quarter.setSize(qw, qh);
    if (this.whole.width !== this.wsize[0] || this.whole.height !== this.wsize[1]) this.whole.setSize(this.wsize[0], this.wsize[1]);
    const qs = CLOUD_RU.qs;
    qs.x = qw;
    qs.y = qh;
    qs.z = hw;
    qs.w = hh;
    const tw = whole ? this.wsize[0] : hw;
    const th = whole ? this.wsize[1] : hh;
    if (CLOUD_U.tr.x !== tw || CLOUD_U.tr.y !== th) {
      CLOUD_U.tr.x = tw;
      CLOUD_U.tr.y = th;
    }
    // The static wave, part 3: the angle a trace pixel spans this frame (the march's trace, flight mode's smaller one included),
    // so each sample's footprint is its distance times it. Worked straight into the field (a number handed back is one made).
    CLOUD_U.t14.x = (2 * CLOUD_U.p1.y) / (th > 0 ? th : 1);
  }

  /** The march's kept vectors the resolve and the motion read too, as nodes of their own (made once a build). */
  private marchNodes(): MarchNodes {
    const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
    return { p0: g(CLOUD_U.p0), p1: g(CLOUD_U.p1), turn: g(CLOUD_U.turn), tr: g(CLOUD_U.tr), t1: g(CLOUD_U.t1) };
  }

  setSize(_width: number, _height: number, _settings: FxSettings): void {}

  /**
   * Off: nothing (the base's pipelines exactly); on: the march against both its targets (one kind), the resolve against a
   * history target, the composite and the motion against a chain buffer's kind.
   */
  materials(): FxWarmItem[] {
    if (!CLOUD_DRAW.want) return [];
    this.build();
    // The noise baked whole while the warm-up's screen is up (its computes compiled first, off the frame).
    if (this.noise && !this.noise.baked) void this.bakeBehindScreen();
    const out: FxWarmItem[] = [];
    if (this.marchG) out.push({ material: this.marchG.material, object: this.marchG.mesh, where: 'target', into: this.quarter });
    if (this.marchG) out.push({ material: this.marchG.material, object: this.marchG.mesh, where: 'target', into: this.whole });
    // The shape proof: the profile model's program warmed beside today's, against both targets.
    if (this.marchP) out.push({ material: this.marchP.material, object: this.marchP.mesh, where: 'target', into: this.quarter });
    if (this.marchP) out.push({ material: this.marchP.material, object: this.marchP.mesh, where: 'target', into: this.whole });
    if (this.resolveG) out.push({ material: this.resolveG.material, object: this.resolveG.mesh, where: 'target', into: this.hist[0] });
    if (this.motionG) out.push({ material: this.motionG.material, object: this.motionG.mesh, where: 'target' });
    if (this.compG) out.push({ material: this.compG.material, object: this.compG.mesh, where: 'target' });
    return out;
  }

  /** What `__debug.clouds()` says of the march. */
  report(): Record<string, unknown> {
    return {
      drewLast: this.drewLast,
      whyNot: this.drewLast ? null : cloudsWhyNot(false, false, AIR.frame.on && AIR.tables !== null && AIR.tables.ready),
      trace: [this.hist[0].width, this.hist[0].height],
      // Pass 3, wave 2 (maker T): the fill-in, flight mode and the tier's steps.
      reuse: {
        // The fixer: with the fill-in off the whole trace is marched at the trace's own size even in flight (`sizeTrace`).
        mode: this.wholeNow ? (CLOUD_FLIGHT.on && CLOUD_TUNE.reuse >= 0.5 ? 'flight: the whole trace each frame at its smaller size' : 'every pixel each frame (the fill-in off)') : 'the fill-in: a quarter a frame',
        quarter: [this.quarter.width, this.quarter.height],
        whole: [this.whole.width, this.whole.height],
        flight: { on: CLOUD_FLIGHT.on, ship: CLOUD_FLIGHT.ship, climb: +this.flight.vy.toFixed(1) },
        tier: CLOUD_TIER.name,
        reach: +CLOUD_U.t1.y.toFixed(0),
        ...CLOUD_REUSE_STATS,
      },
      graphs: { march: this.marchG !== null, marchProfile: this.marchP !== null, composite: this.compG !== null, resolve: this.resolveG !== null, motion: this.motionG !== null, landed: this.landed },
      // The shape proof: the density model drawn last frame.
      model: PROFILE_LOOK.model >= 0.5 ? 'profile' : 'today',
      noise: this.noise ? this.noise.report() : 'not made (the switch has not been on)',
      ...CLOUD_MARCH_STATS,
    };
  }

  dispose(): void {
    this.marchG?.material.dispose();
    this.marchP?.material.dispose();
    this.compG?.material.dispose();
    this.resolveG?.material.dispose();
    this.motionG?.material.dispose();
    this.quarter.dispose();
    this.whole.dispose();
    this.hist[0].dispose();
    this.hist[1].dispose();
    this.motionRT.dispose();
    const at = LIVE.indexOf(this);
    if (at >= 0) LIVE.splice(at, 1);
  }
}

const NO_NEEDS: readonly FxProductId[] = [];

/** The march's numbers for `__debug.clouds()` (the switch, the trace, the dials, what drew), whichever chain is live. */
export function cloudMarchReport(): Record<string, unknown> {
  const p = cloudPassNow();
  return {
    switch: { ...CLOUD_DRAW },
    pass: p ? p.report() : "no chain: the Effects setting is off, or the sky is SWG's",
    tune: { ...CLOUD_TUNE },
    look: { ...CLOUD_LOOK },
    // The shape proof: the profile model's dials and each type's curves, beside today's look.
    profile: { ...PROFILE_LOOK, model: PROFILE_LOOK.model >= 0.5 ? 'profile' : 'today' },
    profileTypes: Object.fromEntries(Object.entries(PROFILE_TYPE_TUNE).map(([k, v]) => [k, { ...v }])),
  };
}
