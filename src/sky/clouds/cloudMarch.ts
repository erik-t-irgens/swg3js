// The clouds' march and its composite on WebGPU (the GPU port's pass 3, wave 1, maker V; the design's 2.2): the owner's
// layers marched as volumes through pass 2's air, every trace pixel each frame for now (wave 2 adds the quarter update, the
// reprojection and the flight mode), behind the switch that starts off (`cloudTune.ts`'s `CLOUD_DRAW`).
//
//   1. **The march** (one full-screen draw into the trace, half the display's width and height, capped by a ray budget,
//      `traceSizeOf`): each trace pixel's ray from the lens, through the scene's depth (the farthest of the scene's pixels
//      under it: mountains, ships and rooftops cut it; indoors the walls stop it), walking only the height bands of the layers
//      that are on (the contract's `band`s, sorted and merged), jumping the gaps between them, stepped finely over the first
//      kilometre and by its distance's share past it, grown over clear map, ended at 1% transmittance or the reach. At each
//      sample every layer whose band holds it is read from the map (`CloudMapFace.sample`) and shaped: a layer of high types
//      alone by `cloudProfile.ts`'s `profileAt`, every other by his cut on our map (`cutLayerOf`, `cloudRecipe.ts`; the one
//      model of 3 December, one program), and where there is cloud it is lit (`cloudLight.ts`: six light steps in a cone and one far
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
import { seeTextureOf, seeWorldTextureOf } from '../air/airSee.ts';
import { PRE_FIXED } from '../exposure/preExpose.ts';
import { BAND_REACH, CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_MAP_RINGS, CLOUD_TYPES, CLOUD_TYPE_TUNE, STACK_BASE, STACK_COUNT, STACK_CUT0_AT, STACK_CUT1_AT, STACK_DENSITY, STACK_LEVEL_HI, STACK_LEVEL_LO, STACK_TOP, STACK_TYPE0, type CloudMapFace, type CloudTypeId } from './cloudLayers.ts';
import { CLOUD_LOOK, type ShapeOps } from './cloudShape.ts';
import { LIGHT_STEPS, ambientShareOf, depthLightOf, octaveFallsOf, octavesWith, rayPhasesOf, skyLightOf, stepLightOf, sunLightsClouds, type LightOps } from './cloudLight.ts';
import { CLOUD_DRAW, CLOUD_FEED, CLOUD_FLIGHT, CLOUD_STEPS_MOST, CLOUD_READS, CLOUD_TIER, CLOUD_TUNE, LIGHT_READS_ALL, MARCH_WAYS, clearStrideOf, cloudStepOf, cloudsWhyNot, cloudsWouldDraw, jumpGathers, lightPicksOf, lightReadsOf, traceSizeAt, traceSizeOf, WAY_RAISED, WAY_SKIP } from './cloudTune.ts';
import { CLOUD_GUARD, MARCH_BINDINGS, censusNow, cloudFailures, countMarch, deviceLimitsOf, dropCloudCheck, markCloudComputes, rowWords, type CensusRow } from '../../core/gpu/bindingCensus.ts';
import { DYN_STATE, DYN_TUNE, dynBands, dynCard, dynFloorOf, dynReport, dynStep, dynStepsOf } from './cloudDyn.ts';
import * as WEBGPU from 'three/webgpu';
import { timerMs } from '../../core/gpu/gpuTimer.ts';
import { MARCH_ARRAYS, marchArrayVectors, type MarchArraySources } from './cloudArrays.ts';
// Row 24a's item 3: the light bake (its grids' layout and cadence, its pictures and dispatches).
import { BAKE_D, BAKE_FROM, BAKE_GRIDS, BAKE_IN, BAKE_KIND, BAKE_LINES_MOST, BAKE_N, BAKE_OUT, BAKE_PICKS, BAKE_QUICK, BAKE_R, BAKE_READS, BAKE_REAL_CAP, bakeFloorFrame, bakePartOf, liveStepsOf } from './cloudBake.ts';
import { BAKE_PICTURES, BAKE_STATS, BAKE_U, CloudBake, writeBakeFrame } from './cloudBakeGpu.ts';
import { GPU_LIMITS } from '../../core/gpu/gpuLimits.ts';
// Row 24a's item 8: the clouds' shadow (the bake's, its frame, its check).
import { SUN_CHECK_REACH, SUN_IN, SUN_LIGHT_LEAST, SUN_TWIN, SUN_TWIN_IN, SUN_TWIN_OUT, SUN_U, cloudSunFrame, cloudSunNum, sunSpanFrame, sunSpanOf } from './cloudSun.ts';
import { cloudSunUniformNodes, sunBakeDepthNodes } from './cloudSunGpu.ts';

/** Three's `GPUTimer` (r188's; not yet in the 0.187 type declarations), as `gpuTimer.ts` reaches it: step 6b's clouds' card time. */
const GPU_TIMER = (WEBGPU as Any).GPUTimer as new (renderer: Any) => { begin(): void; end(): Promise<number | { delta: number } | null> };
// Pass 3, W2b part D: the map's tower factor, whether a heap layer's towers reach as far as a storm's.
import { CLOUD_MAP_TUNE } from './cloudMap.ts';
import { CLOUD_NOISE_LEVELS, CLOUD_NOISE_SIZES, cloudNoise, cloudNoiseNow, pcg3Node, type CloudNoise } from './cloudNoise.ts';
// The shape proof: the density (the one model since the shape rebuild's step 2), its light terms and its dials.
import { PROFILE_DIM_STEPS, PROFILE_LOOK, PROFILE_TYPE_FLOATS, PROFILE_TYPE_TUNE, PROFILE_TYPE_VEC4, ambientDepthOf, baseShapeOf, depthGlowOf, liftGradeOf, packDimHwOf, packProfileTypes, profileAt, profileMarginOf, type ProfileAt, type ProfileIn, type ProfileLook, type ProfileType } from './cloudProfile.ts';
// Pass 3, wave 2 (maker T): the fill-in over frames, the flight mode and the clouds' motion.
import { CLOUD_REUSE_STATS, CLOUD_RU, CUT_DIALS, DIST_UNIT, TAA_MOTION_IN, bsplineCellsOf, writeCutDials, flightForget, flightStepKept, motionGraph, newFlightState, resolveGraph, traceTapsOf, writeReuseDials, type MarchNodes } from './cloudResolve.ts';
import { motionTextureOf } from '../../core/gpu/motion.ts';
import { taaPassNow } from '../../core/gpu/taa/taaPass.ts';
// Pass 3, W2a: the rays' blue-noise jitter.
import { BLUE_SIZE, blueNoiseRanks } from './blueNoise.ts';
// The one model (the shape rebuild, 3 December; after the method of the 2016 Stingray clouds plugin and post): his cut on our map
// draws every low layer, ours' profile every layer of high types alone, in one program.
import { RECIPE_ASK, RECIPE_CURTAIN, RECIPE_TUNE, recipeCoreOf, recipeCoverOf, recipeCoverWiredOf, recipeCutWiredOf, recipeDensityWiredOf, recipeDetailOf, recipeLowOf, recipePlaceWiredOf, recipeStormAdjustOf, stormSheetOf, type RecipeAnvil, type RecipeColumn, type RecipeCover, type RecipeFrame, type RecipeLow, type RecipePlace, type RecipeWired, type StormAdjust, type StormCore } from './cloudRecipe.ts';
import { RECIPE_U, RQ_AT, recipeNoise, recipeNoiseNow, writeRecipeFrame, type RecipeNoise } from './cloudRecipeGpu.ts';
// Step 2's part A: the clouds' one scale, folded into the march's numbers (`writeDials`, `writeProfileDials`, `writeOffsets`,
// `prepareReuse`): nothing on the card reads it.
import { CLOUD_SCALE } from './cloudScale.ts';
import { DECK_TOP, STORM_BAND, STORM_COUNT, STORM_LAYERS, STORM_LAYER_FLOATS, STORM_ONLY, STORM_STRETCH_KM } from './cloudStorm.ts';
import { STORM_GATE, STORM_SLICE_TEXEL } from './cloudStormSlice.ts';
// The empty-air jump (3 December): the walk across empty air, its cells and its landing.
import { JUMP_BIG, JUMP_CELLS_MOST, JUMP_EVERY, JUMP_FAR_CELLS, JUMP_GRID, JUMP_STATE, JUMP_WARP_MOST, jumpCellOf, jumpFreeOf, jumpLayerOf, jumpZoneOf, type JumpOps } from './cloudJump.ts';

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

const { Break, Fn, If, Loop, abs, array, ceil, clamp, cos, dot, exp, exp2, float, floatBitsToUint, floor, fract, instanceIndex, int, interleavedGradientNoise, ivec2, ivec3, length, log2, max, min, mix, normalize, outputStruct, pow, renderGroup, round, select, smoothstep, sqrt, storage, storageTexture3D, struct, texture, texture3D, uint, uniform, uniformArray, uv, vec2, vec3, vec4 } = TSL as Any;

/** What the march has done, for `__debug.clouds()` and the tests. */
export const CLOUD_MARCH_STATS = { built: 0, drawn: 0, skipped: 0, compiles: 0, landed: 0, jumpFrames: 0, bandFrames: 0 };

/** Step 6b: the march's bands for a `marchBands` of `v`: whole, 1 to 8 (1 for anything not a number). */
export function bandsOf(v: number): number {
  if (!(v === v)) return 1;
  const n = Math.round(v);
  return n < 1 ? 1 : n > 8 ? 8 : n;
}

/** What his noise's bakes behind a curtain have done (a moved dilation): how many curtains, and the last one's time (ms, -1 before one). */
export const RECIPE_STATS = { curtains: 0, prepareMs: -1 };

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

/** The empty-air jump's operations over nodes (`cloudJump.ts`' `JumpOps`: the shape's and a floor, a ceiling, logs and a choice). */
export const JUMP_NODE: JumpOps<Any> = {
  ...SHAPE_NODE,
  floor: (a) => floor(a),
  ceil: (a) => ceil(a),
  abs: (a) => abs(a),
  log2: (a) => log2(a),
  exp2: (a) => exp2(a),
  pick: (c, a, b) => select(float(c).greaterThan(0.5), b, a),
  gt: (a, b) => select(float(a).greaterThan(b), float(1), float(0)),
  keep: (a) => float(a).toVar(),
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
  /** (steps, near step, near reach, grow), (far step, reach, light reach, least transmittance), (clear grow, depth match, air front, grow most). */
  t0: THREE.Vector4;
  t1: THREE.Vector4;
  t2: THREE.Vector4;
  /**
   * The look: (free, free, free, curl), (forward, back, forward share, albedo), (octave extinction, light, phase, powder), (free,
   * ambient, belly, cone). The free lanes held the older density model's numbers (its sigma, erosion, edge bands, wispy band,
   * the detail's tile and `powderDepth`), removed in the shape rebuild's step 2: nothing writes or reads them.
   */
  l1: THREE.Vector4;
  l2: THREE.Vector4;
  l3: THREE.Vector4;
  l4: THREE.Vector4;
  /**
   * (free, tallness, free, free), (anvil from, anvil to, free, free): the shape volume's tallness and the map read's anvil window
   * (each a dial). The free lanes held the older model's carve, taper, anvil power, bite and soft bite (removed in step 2).
   */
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
   * Each layer's noise frame: (the shape tile's offset along its streak axis, across it, free, free), each a share of its tile,
   * worked on the main thread in double precision from the camera and the layer's full drift, so nothing measured from the
   * world's middle reaches the card; (the shape's vertical offset, free, the streak axis's cosine and sine); (the streak, the
   * shape tile in metres, the map read's warp offset along and across, wrapped at four shape tiles: its curl picture spans four,
   * so a wrap at one moved its read a quarter of the picture and every cloud jumped). The free lanes held the detail volume's
   * frame (removed with it in step 2).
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
   * The look wave, round 1: (the rim's share now, eased up at a low sun; the rim's eccentricity; the inner glow; free), (sky
   * above, sky fill, sky least, sky borrow), (free, free, free, the distance past which the jitter is a pixel's hashed fraction).
   * The free lanes held rims by the sample's own density (`rimsByDepth`) and the detail's fade by distance and near the lens,
   * removed in step 2.
   */
  l7: THREE.Vector4;
  l8: THREE.Vector4;
  t4: THREE.Vector4;
  /**
   * The look wave, round 2: (lean, anvil reach, warp, one over the clouds' scale: step 2's part A), (rain belly, the sun's neutral share now, the ambient's share now,
   * the moon's light), (free, free, free, the curl's own clock as an offset of its tile). The free lanes held the finer detail
   * near the lens and the detail's clock (removed with the detail volume in step 2).
   */
  l9: THREE.Vector4;
  l11: THREE.Vector4;
  t5: THREE.Vector4;
  /** The look wave, round 3: (free, free, free, octave gain); the free lanes held the older model's lobes (removed in step 2). */
  l12: THREE.Vector4;
  /**
   * The colour wave (pass 3, W1): (free, the octaves' base share, free, the ground's bounce); the ground's albedo now (the air
   * record's, rgb); the fine surface step (its count, its longest step, its reach in metres, the optical depth it walks into a
   * cloud). The free lanes held the third octave's share and the rim added, switches whose other sides went in step 2.
   */
  l13: THREE.Vector4;
  g0: THREE.Vector4;
  t6: THREE.Vector4;
  /**
   * Pass 3, W2a ("no fur"): (free, free, the least the ray lets through for the edge search and the skin walk to run, free); the
   * lens's steps and the edge search (the step at the lens, its growth a metre out, the edge search's halvings, the shortest
   * distance step it is for); the sun's glow and the jitter (the glow's step cut, the cosine of its reach, the blue noise's
   * share, the jitter's share laid at the ray's start). The free lanes held the older model's heart lift (removed in step 2).
   */
  l14: THREE.Vector4;
  t7: THREE.Vector4;
  t8: THREE.Vector4;
  /**
   * Pass 3, W2b: (free, free, the edge search's reach now, metres, flight mode's in flight; the step's optical depth by which the
   * straddling step is lit in its cloud stretch alone, nought with the straddle off). The free lanes held the far rim's most and
   * the column above's switch (removed in step 2). `t2.w` is W2b's most a step grows over clear map.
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
   * The shape proof: `PROFILE_LOOK`'s dials, the density's, (sigma, base step, erosion, wispy band), (billows' finer power,
   * sharpen, anvil from, anvil to), (anvil power, ambient by depth, its power, its least), (glow, its power, its base, relaxed
   * away), (relaxed toward, the cover lift, the near band, the light's inner glow's share).
   */
  pl0: THREE.Vector4;
  pl1: THREE.Vector4;
  pl2: THREE.Vector4;
  pl3: THREE.Vector4;
  pl4: THREE.Vector4;
  /**
   * (the distance past which the march holds each pixel's jitter still, `holdFrom`; two to the minus `stepMip`, the share of the
   * step its composite is read no finer than at a lit sample; free; free). The third lane held the body's dial (`body`, 0 the
   * footprint's, 1 Guerrilla's order) until step 2 made Guerrilla's order the body.
   */
  pl5: THREE.Vector4;
  /** The composite's own clock (x, y, z, shares of its tile along the up axis of its turned frame) and its tile in metres (w). */
  pn: THREE.Vector4;
  /** The composite's four channels' means (`CloudNoise.means`): the light march's forms take the noise there. */
  pm: THREE.Vector4;
  /** Each layer's composite frame: (along, up, across: the offsets as shares of its tile, turned by `DETAIL_TURN`; 0). */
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
    t4: v(),
    l9: v(),
    l11: v(),
    t5: new THREE.Vector4(0, 0, 0, 0),
    l12: v(),
    l13: v(),
    g0: new THREE.Vector4(0, 0, 0, 0),
    t6: new THREE.Vector4(0, 0, 0, 0),
    l14: v(),
    t7: v(),
    t8: v(),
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
 * The shape proof: the density's dials into its vectors (a frame's, in place, field by field): `PROFILE_LOOK`, the composite's
 * tile and channel means, and each type's curves (`PROFILE_TYPE_TUNE`, packed). Allocates nothing.
 */
export function writeProfileDials(u: CloudMarchUniforms): void {
  const P = PROFILE_LOOK;
  // Step 2's part A: the door (`cloudScale.ts`): the extinction per metre is one over the clouds' one scale (every density's, ours'
  // and the cut's: the cut's extinction is its layer's density times this), so a cloud s times as big is as opaque; the composite's
  // tile and the jitter's hold distance are metres, the scale times their own.
  const sc = CLOUD_SCALE[0];
  const a = u.pl0;
  a.x = P.sigma / sc;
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
  u.pl5.x = sc * P.holdFrom;
  u.pl5.y = Math.pow(2, -P.stepMip);
  u.pn.w = sc * (P.noiseTile > 1 ? P.noiseTile : 1);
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
 * The look wave, round 2: the curl's and the noise composite's own clocks from the shared clock's seconds (`evolve` m/s), each a
 * share of its tile worked in double precision and wrapped, the composite's along the up axis of its turned frame (minus: the
 * billows rise); and the colour's shares now from the sun's height (`sunNeutral` by day, eased out from `neutralFrom` to
 * `neutralTo` degrees, the colour wave's dials; the ambient's `duskAmbient` eased in from 12 degrees to the horizon). Field by
 * field, allocating nothing. (`t5.xyz` held the detail volume's clock until step 2 removed the volume.)
 */
export function writeEvolve(u: CloudMarchUniforms, seconds: number, sunY: number): void {
  EVOLVE_IN[0] = seconds;
  EVOLVE_IN[1] = sunY;
  writeEvolveKept(u);
}

/**
 * `writeEvolve`'s inputs in a kept record (the shared seconds, the sun's height), the frame's form: a fraction handed across a call
 * the compiler leaves out is a number made, and the shared seconds always hold one in the game (the 16 bytes a frame the overnight
 * build found and no suite saw, since each held the seconds whole).
 */
export const EVOLVE_IN = new Float64Array(2);

/** `writeEvolve` reading its inputs from `EVOLVE_IN` (the pass's frame writes them there). Allocates nothing. */
export function writeEvolveKept(u: CloudMarchUniforms): void {
  const seconds = EVOLVE_IN[0];
  const sunY = EVOLVE_IN[1];
  const L = CLOUD_LOOK;
  const R = DETAIL_TURN;
  const t5 = u.t5;
  const w = (seconds * L.evolve * 0.5) / ((L.shapeTile > 1 ? L.shapeTile : 1) * 0.25);
  t5.w = w - Math.floor(w);
  // The shape proof: the composite churns on its own clock (`evolve`), a share of its own tile, along the up axis of its turned
  // frame.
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
// The clouds' consolidation, C2.3: the map's upload works each band's reach from the layers' reaches this writer keeps (`bandReachInto`).
BAND_REACH.rch = CLOUD_U.rch;

/**
 * Row 24a, item 1: the march's per-frame arrays as one uniform array (`cloudArrays.ts`), its vectors the very objects `CLOUD_U`'s and
 * `RECIPE_U`'s writers fill, so three sends each frame what it sent from the six. Listed once a session, when the first march graph
 * is built.
 */
const MARCH_ARRAY_SOURCES: MarchArraySources = { off: CLOUD_U.off, off2: CLOUD_U.off2, streak: CLOUD_U.streak, rch: CLOUD_U.rch, rq: RECIPE_U.rq, poff: CLOUD_U.poff, ptypes: CLOUD_U.ptypes };
let marchArrayList: THREE.Vector4[] | null = null;
export function marchArrayList0(): THREE.Vector4[] {
  return (marchArrayList ??= marchArrayVectors(MARCH_ARRAY_SOURCES));
}

/**
 * Row 24a's item 7, the storm light gate: the gate's reach into `STORM_GATE[0]` (metres), from the dials as the frame's march reads them:
 * how far from a lit sample's own map place any light step's map read can stand, and every texel its cover can take a storm's allowance
 * from. A step's place stands at most the light's reach times the farthest a step goes along the light and across it (the cone's end
 * with its kernel's spread, Ultra's eighth, the far step's whole: never under the reach); its read is leaned by the lean times at most
 * twice the height between them (the lean's held wind share) and warped by at most the warp's diagonal each way; the cover it takes is a
 * bilinear tap of the third slice's far ring (a texel each way) over texels each holding a bilinear tap of the slice (a texel more); and
 * the lane is read bilinear at the lit sample (its nearest corner within a texel's half diagonal), so a third texel. The cut reads no other
 * part of the map at a step. Plain arithmetic into the kept array, called by the run before the slice's numbers (`stormSliceFrameInto`);
 * allocates nothing.
 */
export function stormGateReachKept(): void {
  const sc = CLOUD_SCALE[0];
  const cone = CLOUD_LOOK.cone;
  let kMost = 0;
  for (let k = 0; k < LIGHT_STEPS.kernel.length; k++) {
    const kv = LIGHT_STEPS.kernel[k];
    const m = Math.sqrt(kv[0] * kv[0] + kv[1] * kv[1] + kv[2] * kv[2]);
    if (m > kMost) kMost = m;
  }
  const kx = LIGHT_EXTRA.kernel;
  const kxM = Math.sqrt(kx[0] * kx[0] + kx[1] * kx[1] + kx[2] * kx[2]);
  let far = 1;
  const coneEnd = LIGHT_STEPS.ends[LIGHT_STEPS.ends.length - 2] * (1 + kMost * cone);
  if (coneEnd > far) far = coneEnd;
  const extraEnd = LIGHT_EXTRA.end * (1 + kxM * cone);
  if (extraEnd > far) far = extraEnd;
  const span = sc * CLOUD_TUNE.lightReach * far;
  STORM_GATE[0] = span * (1 + 2 * CLOUD_LOOK.lean) + 2 * Math.SQRT2 * sc * CLOUD_LOOK.warp + 3 * STORM_SLICE_TEXEL;
}
/**
 * The look's and the march's dials into their vectors (a frame's, in place), field by field: a vector's `set` hands its
 * numbers across a call the compiler may leave out, each a number made.
 */
export function writeDials(u: CloudMarchUniforms): void {
  const T = CLOUD_TUNE;
  const L = CLOUD_LOOK;
  // Step 2's part A: the door (`cloudScale.ts`). Every length that says where the march samples a cloud (the steps, the distances at
  // which the stepping rules change, the light's reach) and every metre of the look's (the curl's turn, the anvil's reach, the map
  // read's warp) is the clouds' one scale times its own, so a cloud at any scale gets the samples it gets at 1 in its own space; the
  // root-of-distance step's factor takes the scale's root. Not scaled: the reach (what can be seen), the scene's depth match, the
  // held jitter's distance the resolve and the composite read (`t12.x`, the screen's), and every share and optical depth.
  const sc = CLOUD_SCALE[0];
  const t0 = u.t0;
  t0.x = T.steps;
  t0.y = sc * T.nearStep;
  t0.z = sc * T.nearReach;
  t0.w = T.grow;
  const t1 = u.t1;
  t1.x = sc * T.farStep;
  t1.y = T.reach;
  t1.z = sc * T.lightReach;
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
  // (The free lanes of l1, l4, l5, l6, l7, l12, l13, l14, t4, t5, t10, off, off2 and pl5 are written by nothing: the older
  // density model's, the detail volume's and the removed switches' numbers stood there until the shape rebuild's step 2. l9's
  // was free until step 2's part A, the scale's.)
  u.l1.w = sc * L.curl;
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
  l4.y = L.ambient;
  l4.z = L.belly;
  l4.w = L.cone;
  u.l5.y = L.tallness;
  const l6 = u.l6;
  l6.x = L.anvilFrom;
  l6.y = L.anvilTo;
  // The look wave, round 1 (the rim's share now is `writeRimNow`'s, from the sun).
  const l7 = u.l7;
  l7.y = L.rimSharp;
  l7.z = L.glow;
  const l8 = u.l8;
  l8.x = L.skyAbove;
  l8.y = L.skyFill;
  l8.z = L.skyLeast;
  l8.w = L.skyBorrow;
  // The finisher: where the hashed jitter takes over from the interleaved noise, metres.
  u.t4.w = sc * T.jitterHashFrom;
  // The look wave, round 2 (the colour's shares now are `writeEvolve`'s, from the sun).
  const l9 = u.l9;
  l9.x = L.lean;
  l9.y = sc * L.anvilReach;
  l9.z = sc * L.warp;
  // Step 2's part A: one over the scale, for the two cloud heights the program holds as numbers (the rain belly's window, the
  // anvil read's least reach): a column or a reach read in cloud space.
  l9.w = 1 / sc;
  u.l11.x = L.rainBelly;
  u.l11.w = L.moonLight;
  u.l12.w = L.octaveGain;
  // The colour wave (pass 3, W1): the shade's numbers and the fine surface step's (a count under one is none).
  const l13 = u.l13;
  l13.y = L.octaveBase;
  l13.w = L.groundBounce;
  const t6 = u.t6;
  t6.x = T.surfaceSteps >= 1 ? Math.floor(T.surfaceSteps) : 0;
  t6.y = sc * (T.surfaceStep > 1 ? T.surfaceStep : 1);
  t6.z = sc * T.surfaceReach;
  t6.w = T.surfaceDepth;
  // Pass 3, W2a: the least the ray lets through for the edge search and the skin walk to run, the lens's steps and the edge
  // search, the sun's glow and the jitter.
  u.l14.z = T.surfaceSeen;
  const t7 = u.t7;
  t7.x = sc * T.lensStep;
  t7.y = T.lensGrow;
  t7.z = Math.floor(Math.max(T.edgeSearch, 0));
  t7.w = sc * T.surfaceFrom;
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
  // Pass 3, W2b: the edge search's reach (flight mode's own is written by the frame's `prepareReuse`, as the walk's is) and the
  // straddle: its whole depth, nought where it is off.
  const t10 = u.t10;
  // (t10.x, the empty-air jump's lane, and the steps the budget writes are the frame's `writeWayInto`'s: they flip with flight mode.)
  t10.z = sc * T.searchReach;
  t10.w = T.straddle >= 0.5 ? (T.straddleDepth > 0.01 ? T.straddleDepth : 0.01) : 0;
  // The static wave: the held jitter's distance, the clear map's longest stride (on foot's here; the frame's `prepareReuse`
  // writes flight mode's own in flight), the fine steps in cloud.
  const t12 = u.t12;
  t12.x = T.jitterHoldFrom;
  t12.y = sc * T.clearMost;
  // (`cloudStepOf`: k times the root of the distance, so at scale s the cloud-space rule s k root(t / s) is k root(s) root(t).)
  t12.z = T.cloudStepK * Math.sqrt(sc);
  t12.w = sc * T.cloudStepMin;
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
  u.t15.w = sc * T.cloudNearFrom;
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
    const drawn = stack !== null && i < count && stack[o + STACK_COUNT] > 0 && stack[o + STACK_DENSITY] > 0;
    let storm = false;
    if (drawn) {
      // Pass 3, W2b part D (part B's checker, item 4): a storm type present at any whole level the weather field spans now
      // (s9.zw, the cuts by level s7 to s9), not the level now alone; and a heap type wherever the map's tower factor grows
      // towers (`towerGain` and `towerShare`), so a tower the factor raises in a plain cumulus deck is seen as far as a storm's.
      const kLo = Math.min(4, Math.max(0, Math.floor(stack[o + STACK_LEVEL_LO])));
      const kHi = Math.min(4, Math.max(0, Math.ceil(stack[o + STACK_LEVEL_HI])));
      const towersOn = CLOUD_MAP_TUNE.towerGain > 0 && CLOUD_MAP_TUNE.towerShare > 0 && T.towerReach > 0;
      for (let lv = kLo; lv <= kHi; lv++) {
        const c0 = stack[o + STACK_CUT0_AT + lv];
        const c1 = stack[o + STACK_CUT1_AT + lv];
        for (let k = 0; k < 3; k++) {
          const share = k === 0 ? c0 : k === 1 ? c1 - c0 : 1 - c1;
          const ty = stack[o + STACK_TYPE0 + k];
          if (share > 1e-3 && (ty === STORM_TYPES[0] || ty === STORM_TYPES[1] || (towersOn && HEAP_TYPE[ty] > 0))) storm = true;
        }
      }
    }
    // Step 3's part 1: a storm layer (`cloudStorm.ts`' `STORM_LAYERS`, the run's this frame) reaches the storm reach; its top in the stack
    // is the storm's already (the ceiling here), so every gate of it by its top takes that.
    if (drawn && STORM_LAYERS[i * STORM_LAYER_FLOATS] > 0.5) storm = true;
    const reach = storm ? T.stormReach : T.reach;
    r.x = reach;
    r.y = reach * (1 - T.fade) - 1;
    r.z = drawn ? stack[o + STACK_BASE] : 1e9;
    r.w = drawn ? stack[o + STACK_TOP] : -1e9;
    // The check of step 3: a storm layer stands in the bands as far up as its band is walked (its own top, a storm deck's base, raised to
    // its storms near: `STORM_BAND`), never to its storm's top at once, so a storm far off lends no deck over it the storm reach.
    if (drawn && STORM_LAYERS[i * STORM_LAYER_FLOATS] > 0.5) {
      r.w = DECK_TOP[i];
      if (STORM_ONLY[i] > 0.5) r.w = stack[o + STACK_BASE];
      if (STORM_BAND[i] > r.w) r.w = STORM_BAND[i];
    }
    if (drawn && reach > most) most = reach;
  }
  u.t1.y = most > 0 ? most : T.reach;
}

/**
 * The flight flip (4 December, his answer: "skip on when in flight, more steps on ground. Flip it when you fly or get out?"): the march's
 * budget and whether it skips empty air, by the clouds' own flight mode (`flying`, `CLOUD_FLIGHT.on` as the frame's `prepareReuse` has
 * just decided it), so the two flip on the very frame flight mode changes, together with everything else flight mode moves that frame
 * (the trace marched whole at flight's size, flight's short history, the fine walk's, the surface step's, the edge search's and the
 * longest stride's own reaches). The way is `footWay` or `flightWay` (`MARCH_WAYS`): today's budget (the tier's `steps` and
 * `stepsHorizon`, no skip: the build before the jump to the bit), the skip (today's budget, the jump's lane on where the map's slots hold
 * its rings and the read's warp stays within the borders, as the jump's switch had it) or the raised budget (`raisedSteps` and
 * `raisedStepsHorizon`, no skip: the build before the jump with its budget raised, to the bit). The steps go in both lanes that carry
 * them (`t0.x` as `writeDials` writes it, `st` as `writeReachInto` does), written by plain branches; the jump's lane where it is off is
 * the 0.5 nothing else writes, so the frame draws the program without the jump (`GpuCloudPass.render`). Allocates nothing.
 */
export function writeWayInto(u: CloudMarchUniforms, flying: boolean): void {
  const T = CLOUD_TUNE;
  const way = flying ? T.flightWay : T.footWay;
  const t0 = u.t0;
  const st = u.st;
  // Step 6b: the budget as far as the clouds have given way under load (`cloudDyn.ts`; at nought, as it was), on foot, and in flight only
  // with C1.5(b)'s switch on; down to the tier's row, or under it by C1.5(a)'s floor (at 1 the row, so a way at the row moves nothing).
  const lv = flying && !(DYN_TUNE.inFlight > 0.5) ? 0 : DYN_STATE.level;
  const lo = dynFloorOf(T.steps);
  const loH = dynFloorOf(T.stepsHorizon);
  if (way > WAY_RAISED - 0.5) {
    const s = dynStepsOf(T.raisedSteps, lo, lv);
    t0.x = s;
    st.x = s;
    st.y = dynStepsOf(T.raisedStepsHorizon, loH, lv);
  } else {
    const s = dynStepsOf(T.steps, lo, lv);
    t0.x = s;
    st.x = s;
    st.y = dynStepsOf(T.stepsHorizon, loH, lv);
  }
  u.t10.x = way > WAY_SKIP - 0.5 && way < WAY_SKIP + 0.5 && JUMP_STATE.valid && CLOUD_SCALE[0] * CLOUD_LOOK.warp <= JUMP_WARP_MOST ? 2 : 0.5;
}

/**
 * Step 6b, with the clouds' consolidation's C1.5: whether the give-way's lever reaches the march this frame (`dynStep`'s `acting`): never
 * on a cut; in flight only with `DYN_TUNE.inFlight` on; and only on a way with steps to give, the raised budget (`WAY_RAISED`) or, with
 * `DYN_TUNE.floor` under 1, any way. At the starts (the floor 1, in flight off) it is the build before's `!flying && !cut && footWay > 1.5`.
 * Allocates nothing.
 */
export function giveWayActs(flying: boolean, cut: boolean): boolean {
  if (cut || (flying && !(DYN_TUNE.inFlight > 0.5))) return false;
  const way = flying ? CLOUD_TUNE.flightWay : CLOUD_TUNE.footWay;
  return way > WAY_RAISED - 0.5 || DYN_TUNE.floor < 1;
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
  // Step 2's part A: the stack's cells are at the clouds' one scale (`packStack`); the tile is chosen from the cloud-space cell, as
  // it always was, and stood in the world at the scale, so a layer reads its noise where its cloud-space place does (the drift
  // handed in is the world's already).
  const sc = CLOUD_SCALE[0];
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    const on = i < count;
    // The shape noise's tile follows the layer's cell size (the look's tile is a cumulus's of 1,600 m), held to a power of two
    // so the drift's wrap never jumps it: small-celled types (altocumulus, cirrocumulus) take billows to their own scale.
    const cell = on ? stack[i * V + 16] / sc : 1600;
    const raw = CLOUD_LOOK.shapeTile * (cell > 1 ? cell : 1) / 1600;
    const p2 = Math.round(Math.log2(raw > 256 ? raw : 256));
    const st = sc * 2 ** (p2 < 14 ? p2 : 14);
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
    const o2 = u.off2[i];
    o2.x = sy;
    // Step 3's part 1: the layer's storm rise (`STORM_LAYERS`' [2]: the ceiling less the deck's top in a storm layer with Storms on,
    // nought otherwise) in the lane this vector left unwritten, so the cut's place reads it with the warp's offset it reads already.
    o2.y = STORM_LAYERS[i * STORM_LAYER_FLOATS + 2];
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
    // The shape proof: the noise composite's frame, turned off the vertical (`DETAIL_TURN`, so its tile's repeat never stacks as
    // rings up a tower: its offset is the turn of the camera's place less the drift; the vertical measured from each layer's own
    // base needs none), at the composite's own tile.
    const R = DETAIL_TURN;
    const pt = sc * (PROFILE_LOOK.noiseTile > 1 ? PROFILE_LOOK.noiseTile : 1);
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
 * The erosion noise's frame turned off the world's axes (rows of a rotation, by 0.7 radians about a slanted axis): a tower's wall
 * meets the noise's tile along a slanted line, whose repeat is long, where an upright tile stacked the same frays every tile up a
 * nine-kilometre cumulonimbus as rings (first the detail volume's 256 m, now the noise composite's). Not a dial: the noise's frame.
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
  curl: Any;
  off: Any;
  off2: Any;
  streak: Any;
  /** The curl's turn (`CLOUD_U.l1.w`), the shape's tallness (`l5.y`) and the anvil's window for its reach downwind (`l6.xy`). */
  l1: Any;
  l5: Any;
  l6: Any;
  /** Pass 3, wave 2 (maker T): each layer's reach and where its fade begins (`CLOUD_U.rch`). */
  rch: Any;
  /** The look wave, round 1: the sky's light numbers (`CLOUD_U.l8`: the column above's share, `skyFill`). */
  l8: Any;
  /** The look wave, round 2: the map read's lean, anvil reach and warp (`CLOUD_U.l9`), the rain belly (`l11.x`), the curl's clock (`t5.w`). */
  l9: Any;
  l11: Any;
  t5: Any;
  /** Pass 3, W2b part C: the map's base channel's scale and the growth over the tops (`CLOUD_U.t11`). */
  t11: Any;
  /** The static wave, part 3: the noise's mip biases (`CLOUD_U.t13.zw`). */
  t13: Any;
  /**
   * The shape proof's reads: the noise composite, its frames and clock, the types' curves, the look's dials (`CLOUD_U.pl0` to
   * `pl5`, `pn`, `pm`, `poff`, `ptypes`).
   */
  prof: { composite: Any; pl0: Any; pl1: Any; pl2: Any; pl3: Any; pl4: Any; pl5: Any; pn: Any; pm: Any; poff: Any; ptypes: Any };
  /**
   * Row 24a's item 7 (his decision of 6 December): false in the calm program (`MarchVariant.calm`), built without the storm anvil's code
   * (step 3's parts 5 and 6: its share, column, lid, threshold and lean in the cut's frame, its stretch and hold of the detail, its band
   * in the sky's column, the softening under it), drawn only while no storm layer stands, where every egg is nought and the anvil gives
   * nought to the bit. Absent, the anvil's code is built.
   */
  anvil?: boolean;
  /**
   * Row 24a's item 7: the storm light gate written into the light steps (stormGateReachKept, the slice's gate page): true in the programs
   * drawn while a storm layer stands (every program but the calm twin), unless the variant asks it away (MarchVariant.ungated).
   */
  gate?: boolean;
}

/** The shape proof: the profile look's dials as the card reads them (`CLOUD_U.pl0` to `pl4`), for `profileAt` and the light terms. */
function profileLookNodes(P: Reads['prof']): ProfileLook<Any> {
  return { sigma: P.pl0.x, baseStep: P.pl0.y, erosion: P.pl0.z, wispyBand: P.pl0.w, billowFine: P.pl1.x, sharpen: P.pl1.y, anvilFrom: P.pl1.z, anvilTo: P.pl1.w, anvilPower: P.pl2.x, ambientDepth: P.pl2.y, ambientPower: P.pl2.z, ambientLeast: P.pl2.w, glow: P.pl3.x, glowPower: P.pl3.y, glowBase: P.pl3.z, relaxAway: P.pl3.w, relaxToward: P.pl4.x };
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
 * The density's two forms: `full` the march's lit samples and its edge searches (the noise composite read at the pixel's
 * footprint, the optical depth of its own cell's column above the point for the sky's light, the margin near a cloud for the
 * approach, the light's depth into the profile); `light` the light march's (the composite's channels at their means, the shape
 * volume at the light step's own level). Until the shape rebuild's step 2 there were two more: the look wave's cheap first pass
 * (`probe`, off since it was measured dearer than the full density) and round 3's `lightNear` (the older model's lobes read by
 * the light march's first steps); both went with that model.
 */
type DensityForm = 'full' | 'light';

/**
 * The cloud at a point `p` (metres from the camera, vec3) whose world height is `y`, as a function of the program: every layer
 * whose band holds it read from the map and shaped (`cloudProfile.ts`' `profileAt`, its node operations), their extinctions
 * summed. The last input `fp` is the footprint (metres) the noise is read at. Answers vec4(extinction per metre, the height
 * share it was weighed at (the full form packs the light's depth into the profile beside it, `packDimHwOf`, and says its
 * margin where there is no cloud), the optical depth of the cloud above (the full form's), the layer that gave the most and the
 * most map cover met). Every picture is read at a named level, so it may run inside the march's loops.
 * Pass 3, wave 2 (maker T): a layer is read only within its own reach and fades out over the last `fade` of it (the storm
 * reach for a layer holding towers), so the march's end is no line; and the layer that gave the most is said, so the ray's
 * drift is its own layer's.
 */
function densityFn(R: Reads, Q: RecipeReads, form: DensityForm): Any {
  const face = R.face;
  const detail = form === 'full';
  const tag = detail ? 'V' : 'L';
  const P = R.prof;
  // (The one model's light form took a fourth input for the cut's detail; since the role swap the light steps take the cut apart,
  // `cutLightFn`, and this form draws ours' high layers alone.)
  const inputs = [
    { name: 'p', type: 'vec3' },
    { name: 'y', type: 'float' },
    { name: 'fp', type: 'float' },
  ];
  return Fn((args: Any[]) => {
    // The static wave, part 3: the footprint `fp` (metres) the read stands for, third of the inputs: the trace pixel's width at
    // the sample for the lit samples and the edge searches (or the step's floor, the profile's `stepMip`); the light step's own
    // length, never under the pixel's, for the light march.
    // (Three hands a laid-out function's inputs as an iterable, not an array: read in order, never by index.)
    const [p, y, fp] = [...args];
    const mipB = detail ? R.t13.z : R.t13.w;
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
    // The static wave: the most any layer's point stands inside its eroded edge (`profileMarginOf`, bands of `nearBand`; under
    // nought outside), the full form's alone, answered in y where there is no cloud (the march walks finely near cloud).
    const marg = float(-8).toVar(`swgCloud${tag}Marg`);
    // The shape proof: the profile's depth `dim` weighed by each layer's extinction, the full form's alone (the light reads it).
    const dimW = detail ? float(0).toVar(`swgCloud${tag}DimW`) : null;
    const layers = int(face.frame.x);
    Loop({ start: int(0), end: layers, type: 'int', condition: '<', name: 'li' }, ({ li }: Any) => {
      const s0 = vec4(face.slot(li, 0)).toVar(`swgCloud${tag}S0`);
      const s1 = vec4(face.slot(li, 1)).toVar(`swgCloud${tag}S1`);
      const rc = vec4(R.rch.element(li)).toVar(`swgCloud${tag}Rc`);
      // The one model: whether the layer is high (every type alto or cirro, the stack's s6.w): ours' profile draws it, exactly as
      // before; every other layer the cut on our map below (`cutLayerOf`). One branch a layer, the same for every pixel.
      const hiL = float(vec4(face.slot(li, 6)).w).toVar(`swgCloud${tag}Hi`);
      const inBand = s1.w.greaterThan(0.5).and(y.greaterThan(s0.x.sub(R.t11.x))).and(y.lessThan(s0.y)).and(far.lessThan(rc.x));
      // Pass 3, W2b part C: from as far under the layer's base as a heap's own base may stand (`t11.x`, the map's base scale).
      If(inBand.and(hiL.greaterThan(0.5)), () => {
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
        const o2W = vec4(R.off2.element(li)).toVar(`swgCloud${tag}O2`);
        const skW = vec4(R.streak.element(li)).toVar(`swgCloud${tag}Sk`);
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
        // at the same place (else an anvil has cover and no grade, and draws nothing past its tower).
        const mq = vec3(mp).toVar(`swgCloud${tag}Mq`);
        // (Step 2's part A: the reach over the clouds' scale, `l9.w`, so the read is skipped below the same 50 cloud-space metres.)
        If(aw.mul(R.l9.y).mul(R.l9.w).greaterThan(50), () => {
          const at2 = mp.sub(vec3(wd.x, 0, wd.y).mul(R.l9.y.mul(aw)));
          const m2 = vec4(face.sample(li, at2)).toVar(`swgCloud${tag}M2`);
          If(m2.x.greaterThan(m.x), () => {
            m.assign(m2);
            mq.assign(at2);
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
          // The types' column in the layer (`ProfileType.reach`): the blended thickness over the tallest of the three slots'.
          const reach = q2.w.div(max(max(vec4(face.typeSlot(ta, 2)).w, vec4(face.typeSlot(tb, 2)).w), max(vec4(face.typeSlot(tc, 2)).w, 1))).toVar(`swgCloud${tag}Reach`);
          // ---- The density (`cloudProfile.ts`' `profileAt`, its node operations): the body in Guerrilla's order (the 3D base
          // shape times the vertical profile by the types' curves, the graded cover cut after it, the third slice read where the
          // cover was), value-eroded by the noise composite, sharpened, times the type's, the layer's and the cloud's own density
          // (the third slice's per-cloud scale). WIRING section 2.
          const g3 = vec4(face.sampleProfile(li, mq)).toVar(`swgCloud${tag}G3`);
          const pcv = (k: number): Any => vec4(P.ptypes.element(ta.mul(PROFILE_TYPE_VEC4).add(k))).mul(w.x).add(vec4(P.ptypes.element(tb.mul(PROFILE_TYPE_VEC4).add(k))).mul(w.y)).add(vec4(P.ptypes.element(tc.mul(PROFILE_TYPE_VEC4).add(k))).mul(w.z));
          const c0 = pcv(0).toVar(`swgCloud${tag}PC0`);
          const c1 = pcv(1).toVar(`swgCloud${tag}PC1`);
          const pt: ProfileType<Any> = { baseFloor: c0.x, baseRamp: c0.y, topFrom: c0.z, topMid: c0.w, topCut: c1.x, wispyAt: c1.y, billow: q1.y, erosion: q1.z, anvil: q0.w, density: q2.x, reach };
          // The layer's noise frame: its streak axis turned, its along-axis divided by its streak, its offsets the main thread's
          // (`writeOffsets`), the shape's tile its own (`streak.y`) and `tallness` times as tall.
          const along = p.x.mul(o2W.z).add(p.z.mul(o2W.w)).div(skW.x).toVar(`swgCloud${tag}Al`);
          const across = p.z.mul(o2W.z).sub(p.x.mul(o2W.w)).toVar(`swgCloud${tag}Ac`);
          const sTile = skW.y;
          const sO = vec4(R.off.element(li));
          const suv = vec3(along.div(sTile).add(sO.x), upM.div(sTile.mul(R.l5.y)).add(o2W.x), across.div(sTile).add(sO.y)).toVar(`swgCloud${tag}Suv`);
          // The noise: the full form reads the composite at the trace pixel's footprint (the static wave's rule, its bias
          // `noiseMip`), in its own turned frame at its own tile, curled at the base and churning on its clock; the light march's
          // form takes each channel at its mean.
          let nz: Any = P.pm;
          if (detail) {
            // The curl turns the composite's samples about, most at the base, none at the top, on its own clock (`t5.w`, a
            // share of its tile walked along the diagonal (w, -w), so each wrap moves the read by whole tiles on both axes).
            const cu = vec4(R.curl.sample(suv.xz.mul(4).add(vec2(R.t5.w, R.t5.w.negate()))).level(0)).xy.mul(2).sub(1);
            const bend = R.l1.w.mul(float(1).sub(h));
            const tile = P.pn.w;
            const da = along.add(cu.x.mul(bend)).div(tile);
            const du = upM.div(tile);
            const dc = across.add(cu.y.mul(bend)).div(tile);
            const T3 = DETAIL_TURN;
            const pOf = vec4(P.poff.element(li));
            const cuv = vec3(da.mul(T3[0]).add(du.mul(T3[1])).add(dc.mul(T3[2])).add(pOf.x), da.mul(T3[3]).add(du.mul(T3[4])).add(dc.mul(T3[5])).add(pOf.y), da.mul(T3[6]).add(du.mul(T3[7])).add(dc.mul(T3[8])).add(pOf.z)).add(P.pn.xyz).toVar(`swgCloud${tag}Cuv`);
            const lodC = lfp.sub(log2(tile.mul(1 / CLOUD_NOISE_SIZES.composite))).toVar(`swgCloud${tag}LodC`);
            nz = vec4(P.composite.sample(cuv).level(clamp(lodC, 0, CLOUD_NOISE_LEVELS.composite - 1))).toVar(`swgCloud${tag}Nz`);
          }
          const plook = profileLookNodes(P);
          // The graded cover lifted or lowered (`coverLift`: the look's and the type's own, blended by the map's weights as the
          // curves are).
          const grade = float(liftGradeOf(SHAPE_NODE, g3.x, P.pl4.y.add(c1.z))).toVar(`swgCloud${tag}Grade`);
          // The 3D base shape (`baseShapeOf`): the shape volume at the level whose texel (the layer's tile over 128) is the
          // footprint, by its bias; the light march's form at its own step's level.
          const lodS = lfp.sub(log2(sTile.mul(1 / CLOUD_NOISE_SIZES.shape)));
          const low = vec4(R.shape.sample(suv).level(clamp(lodS, 0, CLOUD_NOISE_LEVELS.shape - 1))).toVar(`swgCloud${tag}Low`);
          const pBase = float(baseShapeOf(SHAPE_NODE, low.x, low.y, low.z, low.w, q1.y)).toVar(`swgCloud${tag}PBase`);
          const pin: ProfileIn<Any> = { h, top: m.w, grade, cloudScale: g3.y, layerDensity: s0.z, wispy: nz.x, wispyFine: nz.y, billowy: nz.z, billowyFine: nz.w, base: pBase };
          const pa = profileAt(SHAPE_NODE, pin, pt, plook, {} as ProfileAt<Any>);
          // Pass 3, wave 2 (maker T): faded out over the last of its reach.
          const fadeK = float(1).sub(smoothstep(rc.y, rc.x, far));
          const pd = float(pa.sigma).mul(fadeK).toVar(`swgCloud${tag}D`);
          sigma.addAssign(pd);
          hw.addAssign(pd.mul(h));
          if (dimW) {
            // The march's approach reads the profile's own margin: the profile less the bite over `nearBand`, far outside the
            // cloud's column or the map's grade.
            const inside = select(h.greaterThanEqual(0).and(h.lessThan(max(m.w.mul(reach), 0.02))).and(grade.greaterThan(0)), float(1), float(0));
            marg.assign(max(marg, profileMarginOf(SHAPE_NODE, pa.dim, pa.bite, inside, P.pl4.z)));
            dimW.addAssign(pd.mul(pa.dim));
            // The look wave, round 1: the cloud over the point in its own column for the sky's light (the map's grade and cell top
            // the sample already read: no read more), its share `skyFill` counted as cloud at the profile's extinction, the
            // type's, the layer's and the cloud's own density, to the column's top, from the point's own height (the column above
            // read at the sample's jittered height: at the step's unjittered middle it stood still within a slab and jumped at
            // each of the march's shared planes, a staircase on far heaps). The sky's light through it is `skyLightOf`'s.
            // Pass 3, W2b part C: the heap's own column, from its own base.
            const span = max(s0.y.sub(b0), 1);
            const colM = max(m.w.mul(reach), 0.02).mul(span);
            const above = max(b0.add(colM).sub(y), 0);
            // The look wave, round 2: darker rain bellies (`rainBelly`): optical depth added in the lowest third of a tall column.
            // Step 2's part A: its window is a cloud's height, so the column is read in cloud space (over the scale, `l9.w`).
            const belly = R.l11.x.mul(smoothstep(2500, 8000, colM.mul(R.l9.w))).mul(float(1).sub(smoothstep(0, 0.35, y.sub(b0).div(colM))));
            upTau.addAssign(grade.mul(q2.x).mul(s0.z).mul(g3.y).mul(P.pl0.x).mul(R.l8.y).mul(above).add(belly.mul(grade)).mul(fadeK));
          }
          If(pd.greaterThan(most), () => {
            most.assign(pd);
            mostL.assign(float(li));
          });
        });
      });
      // The one model: every other layer, the cut on our map, its sums into the same records: the full form's alone since the role
      // swap (the light steps take the cut apart, the place's column and types read at the lit sample: `cutLightFn`).
      if (detail) {
        If(inBand.and(hiL.lessThan(0.5)), () => {
          cutLayerOf(R, Q, tag, { li, p, y, far, s0, s1, rc, hi: hiL }, { sigma, hw, cov, upTau, most, mostL, marg, dimW });
        });
      }
    });
    // The full form packs its light's depth `dim` beside the height share in y where there is cloud (`packDimHwOf`: the depth
    // in the whole part, the share in the fraction), its margin where there is none; the cloud above in z; the layer that gave
    // the most and the most cover met packed in w (the layer its whole part, the cover under one its fraction: `int(w)` the
    // layer, `fract(w)` the cover).
    if (dimW) {
      const sg = max(sigma, 1e-9);
      return vec4(sigma, select(sigma.greaterThan(1e-9), packDimHwOf(SHAPE_NODE, (x: Any) => floor(x), dimW.div(sg), hw.div(sg)), marg), upTau, mostL.add(min(cov, 0.999)));
    }
    return vec4(sigma, hw.div(max(sigma, 1e-9)), upTau, mostL.add(min(cov, 0.999)));
  }).setLayout({ name: detail ? 'swgCloudDensity' : 'swgCloudDensityLight', type: 'vec4', inputs });
}

// ---------------------------------------------------------------- the cut on our map at a point

/** What the cut reads beside ours: his noise set and its numbers (`RECIPE_U`). */
interface RecipeReads {
  shape: Any;
  detail: Any;
  curl: Any;
  /**
   * The cut's six arrays as one (`RQ_AT`'s layout), riding after the layers' reaches in the march's `rch` array from `RQ_BASE`: no
   * uniform buffer of its own (WebGPU allows twelve a stage, and ours' body beside the cut bound thirteen).
   */
  rq: Any;
  rt: Any;
  re: Any;
  rh: Any;
  rk: Any;
  rv: Any;
  rm: Any;
  /** Step 2's part B: the layer's lean and stretch (`RECIPE_U.lx`), set where a layer's lanes are made (`sheetLanesOf`). */
  lx?: Any;
  /**
   * The quiet re-timing: the layer's lanes flag (`RECIPE_U.rl`'s w, the writer's): over 0.75 where the layer holds lanes of its own,
   * over 1.5 where it also leans or stretches; 0.5 at the base sheets, where its lanes are the shared numbers and nothing is read.
   */
  own?: Any;
}

/**
 * Step 2's part B (each low type's sheet by situation, `cloudSheets.ts`): the cut's lanes for one layer and one place, as the wirings
 * read them, from the shared ones: Carving, Wispy edges and Thickness the place's own (`sheet`, worked in `cutPlaceNodes` by the
 * place's type weights), the flat base, dense from and the wetness dials the layer's (`lw`), the tiles the layer's (`lz` in `rt`'s
 * place) and its lean and stretch (`lx`). At the base sheets every lane is the shared one's number, so the wirings read today's.
 */
function sheetLanesOf(Q: RecipeReads, t: string, li: Any, sheet: Any, own: Any): RecipeReads {
  const v = layerSheetVecs(Q, t, li, own);
  return sheetLanesWith(Q, sheet, v.lz, v.lw, v.lx, own);
}

/**
 * A layer's three sheet vectors (`lz`, `lw`, `lx`). The quiet re-timing: read out of the cut's array only where the layer holds
 * lanes of its own (`own` over 0.75, the writer's flag in `rl.w`); elsewhere (every layer at the base sheets) they are the shared
 * numbers the writer wrote in their place, to the bit (`rt`; `rh.zw` and `rk.zw`; no lean and no stretch), so nothing is read. The
 * three were read at every view sample and at every lit sample (and carried through its light steps), which cost the card some
 * hundredths of a millisecond with every sheet at its base.
 */
function layerSheetVecs(Q: RecipeReads, t: string, li: Any, own: Any): { lz: Any; lw: Any; lx: Any } {
  const rq = (k: Any): Any => vec4(Q.rq.element(int(k).add(RQ_BASE)));
  const lw = vec4(Q.rh.z, Q.rh.w, Q.rk.z, Q.rk.w).toVar(`swgCloud${t}Lw`);
  const lz = vec4(Q.rt).toVar(`swgCloud${t}Lz`);
  const lx = vec4(0, 0, 0, 0).toVar(`swgCloud${t}Lx`);
  If(own.greaterThan(0.75), () => {
    lw.assign(rq(int(li).add(RQ_AT.lw)));
    lz.assign(rq(int(li).add(RQ_AT.lz)));
    lx.assign(rq(int(li).add(RQ_AT.lx)));
  });
  return { lz, lw, lx };
}

/** The lanes from a place's sheet and its layer's three vectors already read (`sheetLanesOf`'s, the light steps'), and its flag. */
function sheetLanesWith(Q: RecipeReads, sheet: Any, lz: Any, lw: Any, lx: Any, own: Any): RecipeReads {
  return { ...Q, re: vec4(sheet.x, sheet.y, sheet.z, Q.re.w), rh: vec4(Q.rh.x, Q.rh.y, lw.x, lw.y), rk: vec4(Q.rk.x, Q.rk.y, lw.z, lw.w), rt: lz, lx, own };
}

/** Where the cut's vectors start in the march's `rch` array: after the layers' reaches. */
export const RQ_BASE = CLOUD_LAYER_MAX;

/** The cut's reads as nodes (made once a march graph); `rch` the march's array the cut's vectors ride in. */
function recipeReadsOf(rn: RecipeNoise, g: (v: unknown) => Any, rch: Any): RecipeReads {
  const U = RECIPE_U;
  return {
    shape: texture3D(rn.shape),
    detail: texture3D(rn.detail),
    curl: texture(rn.curl),
    rq: rch,
    rt: g(U.rt),
    re: g(U.re),
    rh: g(U.rh),
    rk: g(U.rk),
    rv: g(U.rv),
    rm: g(U.rm),
  };
}

/** What the density's layer loop hands the cut: the layer and the point, and the records the layers' sums go into. */
interface CutAt {
  li: Any;
  p: Any;
  y: Any;
  far: Any;
  s0: Any;
  s1: Any;
  rc: Any;
  /** The stack's s6.w for the layer: minus one marks a storm layer (step 3's part 3). */
  hi: Any;
}
interface CutSums {
  sigma: Any;
  hw: Any;
  cov: Any;
  upTau: Any;
  most: Any;
  mostL: Any;
  marg: Any;
  /** The full form's alone (null in the light's). */
  dimW: Any;
}

/**
 * A low layer's place as the cut reads it, at a point `p` (relative to the camera) of world height `y` (the role swap of 3 December:
 * the map does only the slow work, and this is all of it):
 *   1. The map read where ours reads it (`cutReadAt`): leaned downwind by the height over the layer's base and warped by the curl
 *      walked up the column (ours' rule and its dials `lean` and `warp`, one-model.md's), its first slice and its third in one branch
 *      (`face.cutPair`: the mix, the base, the local cover, the rank, the wetness, the towers' soft spot; the far ring one bilinear
 *      tap of each).
 *   2. The types at the place by the map's weights: how cellular and how dense, their column in the layer (`reach`), their height
 *      curves and his type value.
 *   3. By `recipePlaceWiredOf` (the vectors lane by lane, one composition the node tests run): the column (the types' own, raised
 *      by a tower's spot), the allowance (the local cover itself at "Heaps draw the edge" nought: a branch on the dial, so nothing of
 *      the heaps' rims is worked there; the rank rides in the cover's own tap, so nothing is read for it either) and the calibrated
 *      cut. `t` names the place's variables (the density's own, or the march's at a lit sample). `cells` (how cellular the types
 *      are) goes back with the place for the light steps' own covers (`recipeCoverWiredOf`).
 */
function cutPlaceNodes(R: Reads, Q: RecipeReads, t: string, li: Any, p: Any, y: Any, s0: Any, s1: Any, hi: Any, read?: { kit: CutReadKit; mp: Any }): { place: RecipePlace<Any>; cur: Any; cells: Any; sheet: Any; own: Any; skin: Any } {
  const face = R.face;
  // (Row 24a's item 7: the storm light gate hands the read it took its lane at, `cutReadAt`'s own for the same point.)
  const kit = read !== undefined ? read.kit : cutReadKit(R, t, li);
  const mp = read !== undefined ? read.mp : cutReadAt(R, kit, t, p, y, s0);
  const m = vec4(0, 0, 0, 1).toVar(`swgCloud${t}M`);
  const g3 = vec4(0, 0, 0, 0).toVar(`swgCloud${t}G3`);
  face.cutPair(li, mp, [m, g3]);
  const w = vec3(face.weights(li, m.y)).toVar(`swgCloud${t}W`);
  const ta = int(s1.x);
  const tb = int(s1.y);
  const tc = int(s1.z);
  const blend = (k: number): Any => vec4(face.typeSlot(ta, k)).mul(w.x).add(vec4(face.typeSlot(tb, k)).mul(w.y)).add(vec4(face.typeSlot(tc, k)).mul(w.z));
  const q1 = blend(1).toVar(`swgCloud${t}P1`);
  const q2 = blend(2).toVar(`swgCloud${t}P2`);
  // Step 3's part 3: a type's own column is its thickness less the lane `p2.z` (nought for every type but cumulonimbus's stand-in, whose
  // own column is towering's while its thickness, every column's measure, stays the deck's tallest), over the tallest of the three.
  const reach = q2.w.sub(q2.z).div(max(max(vec4(face.typeSlot(ta, 2)).w, vec4(face.typeSlot(tb, 2)).w), max(vec4(face.typeSlot(tc, 2)).w, 1))).toVar(`swgCloud${t}Reach`);
  // The cut's one array (`RQ_AT`): a layer's four, the types' curves, the cut's row.
  const rq = (k: Any): Any => vec4(Q.rq.element(int(k).add(RQ_BASE)));
  const rcOf = (type: Any): Any => rq(type.add(RQ_AT.types));
  const cur = rcOf(ta).mul(w.x).add(rcOf(tb).mul(w.y)).add(rcOf(tc).mul(w.z)).toVar(`swgCloud${t}Cur`);
  const b0 = float(heapBaseOf(SHAPE_NODE, s0.x, s0.y, m.z, R.t11.x)).toVar(`swgCloud${t}B0`);
  const keep = (name: string, v: Any): Any => float(v).toVar(`swgCloud${t}${name}`);
  const pairAt = (i: Any): readonly [Any, Any] => {
    const pr = rq(int(i).add(RQ_AT.cut));
    return [pr.x, pr.y] as const;
  };
  const rims = (h: Any, heaps: () => Any, plain: Any): Any => {
    const x = float(plain).toVar(`swgCloud${t}Rim`);
    If(h.greaterThan(0), () => {
      x.assign(heaps());
    });
    return x;
  };
  // Step 3's part 1: the layer's storm rise (`cloudStorm.ts`' `STORM_LAYERS`, written into the warp's offset vector's free lane by
  // `writeOffsets`, read here with it: no read more), by the place's cumulonimbus weight (`cur.w`) in the column.
  const place = recipePlaceWiredOf(SHAPE_NODE, keep, s0, g3, cur, b0, reach, q1.x, q2.x, kit.o2W.y, Q, rims, (v: Any) => floor(v), pairAt, {} as RecipePlace<Any>);
  // Step 2's part B: the place's own Carving, Wispy edges and Thickness: each type's own less the shared (`tp`) blended by the place's
  // weights (the first type's plus each other's difference by its weight, so types that agree give their number to the bit), and
  // Raining's change (`tr`) by the place's own wetness (`g3.z`, the rain's: from `tp.w` over one over `tr.w`, nought where the lab
  // previews), added to the shared, never under nought. Base sheets: the shared to the bit.
  // Worked only where one of the layer's types holds a sheet of its own (`rl.z` over 0.75, the writer's flag; 0.5 otherwise, as it
  // always stood), so a layer whose types all read the shared start reads nothing more. The same vector's w is the layer's lanes flag
  // (`own`, the quiet re-timing: `layerSheetVecs`), handed back with the place.
  const rlF = rq(int(li).mul(RQ_AT.layer).add(RQ_AT.rl)).toVar(`swgCloud${t}RlF`);
  const sheet = vec3(Q.re.x, Q.re.y, Q.re.z).toVar(`swgCloud${t}Sheet`);
  If(rlF.z.greaterThan(0.75), () => {
    const tpA = rq(ta.add(RQ_AT.tp)).toVar(`swgCloud${t}TpA`);
    const trA = rq(ta.add(RQ_AT.tr)).toVar(`swgCloud${t}TrA`);
    const dP = tpA.add(rq(tb.add(RQ_AT.tp)).sub(tpA).mul(w.y)).add(rq(tc.add(RQ_AT.tp)).sub(tpA).mul(w.z));
    const dR = trA.add(rq(tb.add(RQ_AT.tr)).sub(trA).mul(w.y)).add(rq(tc.add(RQ_AT.tr)).sub(trA).mul(w.z));
    const sR = clamp(g3.z.sub(tpA.w).mul(trA.w), 0, 1);
    sheet.assign(max(vec3(Q.re.x, Q.re.y, Q.re.z).add(dP.xyz).add(dR.xyz.mul(sR)), vec3(0, 0, 0)));
  });
  // Step 3's part 3: in a storm layer (its stack slot's s6.w the storm mark, minus one: `cloudStorm.ts`' `STORM_MARK`, a lane the loop
  // read already) the storm slice's one bilinear tap beside the pair, at the same place (`face.stormAt`: the anvil's shape, the age, the
  // core weight k, and k times how far the storm's top stands under the layer's storm top), and where k is over nought the place moved
  // by the storm's core (`recipeStormAdjustOf`, the composition the twins and the tests run: its column toward the storm's, its type
  // numbers toward cumulonimbus's own from the cut's array's storm block, `RQ_AT.cb`) and its own Carving, Wispy edges and Thickness
  // toward cumulonimbus's own sheet (where the writer's flag says a sheet stands), each a (1 - k) + b k. The allowance ("Storm core fill"
  // times k at least) is in the map's cover `g3.x` already (its rings write it), so the light steps take it with their own covers and
  // their code is the build before's: a least handed to every light step cost the open view at dusk 0.46 ms on the bench. Every other
  // layer and place reads nothing more and runs the build before's numbers.
  const cellsV = float(q1.x).toVar(`swgCloud${t}Cells`);
  // Step 3's part 5 and part 6: the anvil's egg at the place (page one's x) and its skin (page two's stretch, and the body's softening under
  // a lingering anvil), nought in every other layer and place; the broad base's pair (page one's y, page two's x).
  const eggV = float(0).toVar(`swgCloud${t}Egg`);
  const skinV = vec4(0, 0, 0, 0).toVar(`swgCloud${t}Skin`);
  If(hi.lessThan(-0.5), () => {
    const sv = vec4(face.stormAt(li, mp)).toVar(`swgCloud${t}Sv`);
    eggV.assign(sv.x);
    // Page two only where an egg or a broad base reaches the place (a third tap of the same picture).
    const tw = vec4(0, 0, 0, 0).toVar(`swgCloud${t}Tw`);
    If(sv.x.greaterThan(0).or(sv.y.greaterThan(0)), () => {
      tw.assign(face.stormTwoAt(li, mp));
      skinV.assign(vec4(tw.z.mul(1 / STORM_STRETCH_KM), tw.w.mul(1 / STORM_STRETCH_KM), tw.y, 0));
    });
    If(max(sv.z, sv.y).greaterThan(0), () => {
      const cbA = rq(int(RQ_AT.cb)).toVar(`swgCloud${t}CbA`);
      const cbB = rq(int(RQ_AT.cb + 1)).toVar(`swgCloud${t}CbB`);
      const storm: StormCore<Any> = { k: sv.z, kd: sv.w, fill: cbB.z, cells: cbB.x, density: cbB.y, gs: cbA.x, ge: cbA.y, typeV: cbA.z, kb: sv.y, kbd: tw.x };
      const a = recipeStormAdjustOf(SHAPE_NODE, place, cur, q1.x, s0, Q, storm, {} as StormAdjust<Any>);
      // (Each answer worked into a variable of its own before any of the place's is written: they read the place's own.)
      const v = (name: string, x: Any): Any => float(x).toVar(`swgCloud${t}S${name}`);
      const aH = v('H', a.height);
      const aGs = v('Gs', a.gs);
      const aGe = v('Ge', a.ge);
      const aT = v('T', a.typeV);
      const aD = v('D', a.density);
      cellsV.assign(a.cells);
      place.height.assign(aH);
      place.gs.assign(aGs);
      place.ge.assign(aGe);
      place.typeV.assign(aT);
      place.density.assign(aD);
      // Step 3's part 4: with the storm's own Growing and Dying (each times k, the slice's life page: a second tap of the same picture,
      // only here, where a storm's core stands and a sheet of its own does) laid on cumulonimbus's sheet by `stormSheetOf`, the rain gate's
      // rule: own (1 - k) + max(cb k + Growing's change times kGrow + Dying's times kDying, 0). Its Raining reads the place's wetness, which
      // the map's rings already lay as the larger of its own and k times the storm's rain phase.
      If(rlF.z.greaterThan(0.75), () => {
        const lv = vec4(face.stormLifeAt(li, mp)).toVar(`swgCloud${t}Lv`);
        const sR = clamp(g3.z.sub(rq(int(RQ_AT.tp)).w).mul(rq(int(RQ_AT.tr)).w), 0, 1);
        const cbS = vec3(Q.re.x, Q.re.y, Q.re.z).add(rq(int(RQ_AT.cb + 2)).xyz).add(rq(int(RQ_AT.cb + 3)).xyz.mul(sR));
        sheet.assign(stormSheetOf(SHAPE_NODE, sheet, cbS, sv.z, rq(int(RQ_AT.cb + 4)).xyz, lv.x, rq(int(RQ_AT.cb + 5)).xyz, lv.y));
      });
    });
    // Part 6: out of every core, under a lingering anvil the body softens by cumulonimbus's Dying change times the egg's Dying (page two's
    // y), never under nought; read only where a sheet of the layer's own is laid (the writer's flag: Dying's change is one).
    if (R.anvil !== false) {
      If(sv.z.lessThanEqual(0).and(skinV.z.greaterThan(0)).and(rlF.z.greaterThan(0.75)), () => {
        sheet.assign(max(sheet.add(rq(int(RQ_AT.cb + 5)).xyz.mul(skinV.z)), vec3(0, 0, 0)));
      });
    }
  });
  // (Row 24a's item 7: the calm program hands no egg, so the cut builds no anvil.)
  if (R.anvil !== false) place.egg = eggV;
  return { place, cur, cells: cellsV, sheet, own: rlF.w, skin: skinV };
}

/** What a layer's map read needs before its place: the wind's direction and strength, the warp's offset and the layer's streak (`cutReadAt`). */
interface CutReadKit {
  wd: Any;
  wl: Any;
  o2W: Any;
  skW: Any;
}

function cutReadKit(R: Reads, t: string, li: Any): CutReadKit {
  const wv = vec4(R.face.slot(li, 3)).zw;
  const wl = length(wv).toVar(`swgCloud${t}Wl`);
  const wd = wv.div(max(wl, 1e-3)).toVar(`swgCloud${t}Wd`);
  const o2W = vec4(R.off2.element(li)).toVar(`swgCloud${t}O2`);
  const skW = vec4(R.streak.element(li)).toVar(`swgCloud${t}Sk`);
  return { wd, wl, o2W, skW };
}

/**
 * Where a low layer's map is read for a point `p` (relative to the camera) of world height `y`, ours' rule (`densityFn`'s, one-model.md:
 * the lean and the curl warp of the map's read stay ours', each a dial): leaned downwind by the height over the layer's base
 * (`lean`) and warped sideways by the curl walked up the column (`warp`, its own offset wrapped at four tiles: the lesson on whole
 * tiles). The role swap first took the warp away as moving nothing in slow fields; near a whole cover the calibrated cut is steep,
 * and His sky without it stood a level and a half apart from the build before at one pinned moment, so it is back.
 */
function cutReadAt(R: Reads, k: CutReadKit, t: string, p: Any, y: Any, s0: Any): Any {
  const upM = y.sub(s0.x);
  const lean = R.l9.x.mul(min(k.wl.mul(0.1), 2)).mul(upM);
  const wa = p.x.mul(k.o2W.z).add(p.z.mul(k.o2W.w)).div(k.skW.x).div(k.skW.y.mul(4)).add(k.skW.z);
  const wc = p.z.mul(k.o2W.z).sub(p.x.mul(k.o2W.w)).div(k.skW.y.mul(4)).add(k.skW.w);
  const wy = upM.div(k.skW.y.mul(R.l5.y)).add(k.o2W.x);
  const wq = vec4(R.curl.sample(vec2(wa, wc).add(vec2(wy.mul(0.35), wy.mul(-0.27)))).level(0)).xy.mul(2).sub(1);
  return p.sub(vec3(k.wd.x, 0, k.wd.y).mul(lean)).add(vec3(wq.x, 0, wq.y).mul(R.l9.z)).toVar(`swgCloud${t}Mp`);
}

/** A place handed in as its two vectors (`(base, height, W, wet)`, `(gs, ge, typeV, density)`), as the light steps take it. */
function placeOfVecs(pa: Any, pb: Any): RecipePlace<Any> {
  return { base: pa.x, height: pa.y, x: pa.z, W: pa.z, wet: pa.w, gs: pb.x, ge: pb.y, typeV: pb.z, density: pb.w };
}

/** The cut at a point of a place's column before any noise is read (`recipeCutWiredOf`): its column, its frame, the threshold, the anvil's lean. */
function cutFrameNodes(Q: RecipeReads, t: string, y: Any, place: RecipePlace<Any>): { col: RecipeColumn<Any>; fr: RecipeFrame<Any>; thr: Any; leanK: Any; an: RecipeAnvil<Any> } {
  const keep = (name: string, v: Any): Any => float(v).toVar(`swgCloud${t}${name}`);
  // Step 3's part 5: the storm anvil's lanes (the cut's array's storm block, cb[6] and cb[7]), so `recipeCutWiredOf` lays the anvil by the
  // place's egg (nought outside every egg and every storm layer: the cut to the bit).
  const rqA = (k: number): Any => vec4(Q.rq.element(int(k).add(RQ_BASE)));
  // (Row 24a's item 7: a place handed no egg, the calm program's, takes no lanes, and the cut lays no anvil.)
  const QA = place.egg === undefined ? Q : { ...Q, ra: rqA(RQ_AT.cb + 6), rb: rqA(RQ_AT.cb + 7) };
  const an = {} as RecipeAnvil<Any>;
  const wired = recipeCutWiredOf(SHAPE_NODE, keep, y, place, QA, { col: {} as RecipeColumn<Any>, frame: {} as RecipeFrame<Any>, anvil: an } as RecipeWired<Any>);
  const thr = float(wired.frame.threshold).toVar(`swgCloud${t}Thr`);
  const leanK = float(wired.frame.lean).toVar(`swgCloud${t}Lean`);
  if (an.A === undefined) an.A = float(0);
  return { col: wired.col, fr: wired.frame, thr, leanK, an };
}

/**
 * Where the threshold lets anything through: the shape volume at the world place (its own offset, our slow warp of the outlines,
 * our anvil's lean), his low cloud, his detail (the full form wherever the low cloud stands; the light steps' only where `det` says
 * the view ray still lets enough through), then by `recipeDensityWiredOf` his rise against the column, "Thickness" and the core's
 * weight (the types' density and the wetness by the cloud's depth inside, `recipeCoreOf`), times our sigma, the layer's own density
 * and the reach's fade. Built inside the caller's branch.
 */
function cutValueNodes(R: Reads, Q: RecipeReads, t: string, full: boolean, li: Any, p: Any, y: Any, det: Any, far: Any, s0: Any, rc: Any, place: RecipePlace<Any>, f: { col: RecipeColumn<Any>; fr: RecipeFrame<Any>; thr: Any; leanK: Any; an: RecipeAnvil<Any> }, skin: Any): { pd: Any; l3: Any; lo: RecipeLow<Any>; ext: Any; fadeK: Any } {
  const P = R.prof;
  const rq = (k: Any): Any => vec4(Q.rq.element(int(k).add(RQ_BASE)));
  const eL = float(f.fr.eLow).toVar(`swgCloud${t}EL`);
  const eH = float(f.fr.eHigh).toVar(`swgCloud${t}EH`);
  const lq = li.mul(RQ_AT.layer).toVar(`swgCloud${t}Lq`);
  const ro = rq(lq.add(RQ_AT.ro)).toVar(`swgCloud${t}Ro`);
  const ro2 = rq(lq.add(RQ_AT.ro2)).toVar(`swgCloud${t}Ro2`);
  const rd = rq(lq.add(RQ_AT.rd)).toVar(`swgCloud${t}Rd`);
  // Ours: the slow warp of the outlines, a second read of the curl at its own tile and its own offset (`rl.xy`) moving the shape's
  // read sideways by `warp` metres; off (nought) it reads nothing and moves nothing.
  const sOff = vec3(0, 0, 0).toVar(`swgCloud${t}Warp`);
  If(Q.rv.x.greaterThan(0), () => {
    const rl = rq(lq.add(RQ_AT.rl));
    const wq2 = vec4(Q.curl.sample(p.xz.mul(Q.rv.y).add(rl.xy)).level(0)).xy.mul(2).sub(1);
    sOff.assign(vec3(wq2.x, 0, wq2.y).mul(Q.rv.x));
  });
  // Step 2's part B: Lean with the wind and Stretch along the wind (the layer's, `lx`): the shape's read moved upwind by the lean
  // times the height over the layer's base (so the cloud's upper part stands downwind), then its along-axis taken in by the stretch
  // (b the layer's axis times the root of the stretch's share: p - b (b . p), the main thread's offsets taken in alike). Each at
  // nought, the place itself to the bit. The quiet re-timing: worked only where the layer leans or stretches (its lanes flag over 1.5,
  // the writer's), so every layer at the base sheets reads the place as it stands.
  const lx = Q.lx;
  const pS = vec3(p).toVar(`swgCloud${t}PS`);
  If(Q.own.greaterThan(1.5), () => {
    const pL = p.sub(vec3(lx.x, 0, lx.y).mul(y.sub(s0.x)));
    pS.assign(pL.sub(vec3(lx.z, 0, lx.w).mul(pL.x.mul(lx.z).add(pL.z.mul(lx.w)))));
  });
  // The shape volume at the point's world place (isotropic, read at world height: its own offset, `ro.xyz`), moved by our warp and
  // leaned downwind by our anvil (both nought at their starts and at a cumulus).
  const sh = vec4(Q.shape.sample(pS.mul(Q.rt.x).add(ro.xyz).add(sOff).sub(vec3(rd.x, 0, rd.y).mul(f.leanK))).level(0)).toVar(`swgCloud${t}Sh`);
  const lo = recipeLowOf(SHAPE_NODE, sh.x, sh.y, sh.z, sh.w, f.thr, eL, {} as RecipeLow<Any>);
  const l3 = float(lo.l3).toVar(`swgCloud${t}L3`);
  const val = float(l3).toVar(`swgCloud${t}Val`);
  const want = full ? l3.greaterThan(0) : l3.greaterThan(0).and(det.greaterThan(0.5));
  If(want, () => {
    // The curl (2D, at the horizontal place, its own offset) moves the detail's read, less toward the column's top.
    const cq = vec4(Q.curl.sample(p.xz.mul(Q.rt.z).add(vec2(ro.w, ro2.w))).level(0)).xy.mul(2).sub(1);
    const bend = Q.rt.w.mul(float(1).sub(f.col.alt.mul(0.5)));
    // Step 3's part 6: inside the anvil the billows' read drawn out along the storm's axis about its core ("Anvil streaks": the place's
    // along-axis distance from the core, page two's stretch, taken in by 1 - 1/streaks times the anvil's share), and his turn of the detail
    // toward its inverse held off by that share with the streaks (the anvil keeps the wispy channels; none at streaks 1). At a share of
    // nought, or streaks 1, his read and turn to the bit.
    // (Row 24a's item 7: the calm program, no egg handed, reads his detail with neither: at a share of nought, the same to the bit.)
    const anv = place.egg !== undefined;
    const cb8 = vec4(Q.rq.element(int(RQ_AT.cb + 8).add(RQ_BASE)));
    const pD = anv ? p.sub(vec3(skin.x, 0, skin.y).mul(f.an.A.mul(cb8.x))) : p;
    const duv = pD.mul(Q.rt.y).add(ro2.xyz).add(vec3(cq.x, 0, cq.y).mul(bend)).sub(vec3(rd.z, 0, rd.w).mul(f.leanK));
    const dt = vec4(Q.detail.sample(duv).level(0)).toVar(`swgCloud${t}Dt`);
    val.assign(recipeDetailOf(SHAPE_NODE, l3, dt.x, dt.y, dt.z, f.col.alt, eH, anv ? f.an.A.mul(cb8.z) : undefined));
  });
  // Faded out over the last of the layer's reach (ours, as the march's end is no line). Our extinction (the layer's density and
  // our sigma) times his rise, "Thickness" and the core's weight (`recipeDensityWiredOf`): the types' extra density and our
  // wetness laid on the cloud by its depth inside (`l3`, nought at the skin), never on the whole cloud evenly.
  const fadeK = float(1).sub(smoothstep(rc.y, rc.x, far)).toVar(`swgCloud${t}FadeK`);
  const ext = s0.z.mul(P.pl0.x).toVar(`swgCloud${t}Ext`);
  const pd = float(recipeDensityWiredOf(SHAPE_NODE, val, l3, f.col, place, Q)).mul(ext).mul(fadeK).toVar(`swgCloud${t}D`);
  return { pd, l3, lo, ext, fadeK };
}

/**
 * The cut on our map in one layer at a view-ray point (after the method of the 2016 Stingray clouds plugin and post; `cloudRecipe.ts`'
 * functions handed the march's node operations), the full form's (the march's lit samples and its edge searches), its sums into
 * ours' records as ours' layers add theirs, so our march and our light take it as they take ours (`densityFn`, whose layer loop calls
 * this for every layer not of high types alone). The light steps take the cut apart (`cutLightFn`, the place's column, types and base
 * read at the lit sample and handed to them, each step's own cover and wetness read where it stands: the role swap and its fixer).
 *   1. The place (`cutPlaceNodes`: the map read, the types, the column, the allowance and the cut).
 *   2. The frame at the point's height (`cutFrameNodes`), and the cover met (1 less the threshold) for the step's growth.
 *   3. Where the threshold lets anything through, the cloud (`cutValueNodes`).
 *   4. The full form's: the margin (his red's cut before its clamp), the light's depth (his low cloud), and the cloud above for the
 *      sky's light (the allowance counted as cloud up the type's column, our rain belly in a tall column's lowest third).
 */
function cutLayerOf(R: Reads, Q0: RecipeReads, tag: string, at: CutAt, sum: CutSums): void {
  const P = R.prof;
  const { li, p, y, far, s0, s1, rc, hi } = at;
  const t = `${tag}C`;
  const { place, sheet, own, skin } = cutPlaceNodes(R, Q0, t, li, p, y, s0, s1, hi);
  // Step 2's part B: the cut's lanes for this layer and place (the place's own Carving, Wispy edges and Thickness, the layer's tiles,
  // flat base, dense from, wetness dials, lean and stretch; read only where the layer holds its own, `own`).
  const Q = sheetLanesOf(Q0, t, li, sheet, own);
  const f = cutFrameNodes(Q, t, y, place);
  const ac = float(max(f.fr.altCov, f.fr.anvilW)).toVar(`swgCloud${t}Ac`);
  // What the march counts as cloud here, from the cut (`recipeCoverOf`): the cover met is 1 less the threshold (nought over and
  // under the column), the sky's fill the allowance.
  const cv = recipeCoverOf(SHAPE_NODE, f.thr, place.x, {} as RecipeCover<Any>);
  sum.cov.assign(max(sum.cov, cv.met));
  If(f.thr.lessThan(0.9999), () => {
    const v = cutValueNodes(R, Q, t, true, li, p, y, null, far, s0, rc, place, f, skin);
    const col = f.col;
    sum.sigma.addAssign(v.pd);
    sum.hw.addAssign(v.pd.mul(col.alt));
    if (sum.dimW) {
      // The approach's margin: his red's cut before its clamp over `nearBand`, far outside the type's column.
      const inside = select(ac.greaterThan(0), float(1), float(0));
      sum.marg.assign(max(sum.marg, profileMarginOf(SHAPE_NODE, v.lo.pre, float(0), inside, P.pl4.z)));
      sum.dimW.addAssign(v.pd.mul(v.l3));
      // The cloud over the point for the sky's light: the allowance counted as cloud at our extinction up the type's column (to its
      // curve's end), and our rain belly in a tall column's lowest third. A column's estimate, not a point's: it takes "Thickness"
      // and the core's weight whole (`recipeCoreOf` at a value of one, the types' density and the wetness as the build before took
      // them), since a column's depth over a point is mostly its clouds' cores.
      const colM = max(place.ge.mul(col.height), 1);
      const above = max(col.base.add(colM).sub(y), 0);
      // (Step 2's part A: the window is a cloud's height, the column read in cloud space, over the scale `l9.w`.)
      const belly = R.l11.x.mul(smoothstep(2500, 8000, colM.mul(R.l9.w))).mul(float(1).sub(smoothstep(0, 0.35, y.sub(col.base).div(colM))));
      const extCol = v.ext.mul(Q.re.z).mul(recipeCoreOf(SHAPE_NODE, float(1), place.density, Q.rk.z, place.wet));
      sum.upTau.addAssign(cv.fill.mul(extCol).mul(R.l8.y).mul(above).add(belly.mul(cv.fill)).mul(v.fadeK));
      // Step 3's part 5: and the storm anvil's band over the point where its egg stands (from the flare's underside over the point, or the
      // point, to the ceiling), counted at "Anvil fill" (the cut's storm block, cb[8].y): a storm's body and the cloud under an anvil take
      // its shade. Nought outside every egg (to the bit).
      if (place.egg !== undefined) {
        const ra = vec4(Q.rq.element(int(RQ_AT.cb + 6).add(RQ_BASE)));
        const aFill = vec4(Q.rq.element(int(RQ_AT.cb + 8).add(RQ_BASE))).y;
        const aAbove = max(ra.x.sub(max(y, f.an.under)), 0).mul(clamp(place.egg.mul(1e20), 0, 1));
        sum.upTau.addAssign(aFill.mul(extCol).mul(R.l8.y).mul(aAbove).mul(v.fadeK));
      }
    }
    If(v.pd.greaterThan(sum.most), () => {
      sum.most.assign(v.pd);
      sum.mostL.assign(float(li));
    });
  });
}

/**
 * The role swap: the cut's extinction at a light step, a function of the program, from the place the lit sample read (`pa`, `pb`:
 * `placeOfVecs`' two vectors) and handed to its light steps a few hundred metres toward the light, where a field of tens of km does
 * not change: no map read at all, the shape volume (and the detail where `det` says the view ray still lets enough through) and the
 * place's own column, frame and core. Nought outside the layer's band and reach.
 */
function cutLightFn(R: Reads, Q0: RecipeReads): Any {
  const face = R.face;
  return Fn((args: Any[]) => {
    const [p, y, det, li, pa, pb, ps, lz, lw, lx, pk] = [...args];
    const out = float(0).toVar('swgCloudLCOut');
    const s0 = vec4(face.slot(li, 0)).toVar('swgCloudLCS0');
    const rc = vec4(R.rch.element(li)).toVar('swgCloudLCRc');
    const far = length(p).toVar('swgCloudLCFar');
    If(y.greaterThan(s0.x.sub(R.t11.x)).and(y.lessThan(s0.y)).and(far.lessThan(rc.x)), () => {
      const place = placeOfVecs(pa, pb);
      // Step 3's part 5: the lit sample's storm anvil's egg (`pk.x`) and part 6's stretch (`pk.yz`), handed with the place (none in
      // row 24a's calm program).
      if (R.anvil !== false) place.egg = pk.x;
      // Step 2's part B: the lit sample's place's own Carving, Wispy edges and Thickness (`ps.xyz`), the layer's own lanes (its three
      // vectors read once at the lit sample and handed in, `lz`, `lw`, `lx`). The quiet re-timing: the layer's lanes flag rides in
      // `ps.w` (the lean and the stretch worked only where it says so).
      const Q = sheetLanesWith(Q0, ps, lz, lw, lx, ps.w);
      const f = cutFrameNodes(Q, 'LC', y, place);
      If(f.thr.lessThan(0.9999), () => {
        out.assign(cutValueNodes(R, Q, 'LC', false, li, p, y, det, far, s0, rc, place, f, pk.yz).pd);
      });
    });
    return out;
  }).setLayout({
    name: 'swgCloudCutLight',
    type: 'float',
    inputs: [
      { name: 'p', type: 'vec3' },
      { name: 'y', type: 'float' },
      { name: 'det', type: 'float' },
      { name: 'li', type: 'int' },
      { name: 'pa', type: 'vec4' },
      { name: 'pb', type: 'vec4' },
      { name: 'ps', type: 'vec4' },
      { name: 'lz', type: 'vec4' },
      { name: 'lw', type: 'vec4' },
      { name: 'lx', type: 'vec4' },
      { name: 'pk', type: 'vec4' },
    ],
  });
}

// ---------------------------------------------------------------- row 24a's item 3: the light bake

/** The bake's frame as a graph's nodes (single uniforms of the render group, `cloudBakeGpu.ts`' `BAKE_U`). */
interface BakeNodes {
  bk0: Any;
  bk1: Any;
  bk2: Any;
  bk3: Any;
}
function bakeUniformNodes(g: (v: unknown) => Any): BakeNodes {
  return { bk0: g(BAKE_U.bk0), bk1: g(BAKE_U.bk1), bk2: g(BAKE_U.bk2), bk3: g(BAKE_U.bk3) };
}

/** A filtered tap's window: a grid's stored cells reach the centre's -128 to +127, and a tap needs its cell and the next (one spare). */
const BAKE_WINDOW = BAKE_N / 2 - 1.5;

/** A grid's picture coordinates across (u, v) for a point's lattice offset (`nx`, `nz`, cells from the centre) and the centre's stored cell. */
function bakeAcross(nx: Any, nz: Any, b: Any): Any {
  return vec2(nx.add(b.z).add(0.5).mul(1 / BAKE_N), nz.add(b.w).add(0.5).mul(1 / BAKE_N));
}

/**
 * The bake's depth at a lit sample `p` (relative to the camera) of world height `y`: the near grid's R where the sample stands inside it
 * (by a cell), else the far grid's, nought past both (one filtered tap and a choice of channel, `bakePartOf`); with `long`, the far
 * grid's G added (item 5: from the reach to the top). Read in a bake program alone.
 */
function bakeReadNodes(T: Any, B: BakeNodes, p: Any, y: Any, long: boolean, only = 0): Any {
  // (Row 24a's item 0, debugging's light probes 5 and 6: `only` 1 the near grid alone, 2 the far grid alone, -1 where it does not serve.)
  if (only !== 0) return bakeReadOnlyNodes(T, B, p, y, only);
  const out = float(0).toVar('swgBakeR');
  const nx = p.x.sub(B.bk0.x).div(B.bk2.y).toVar('swgBakeNx');
  const nz = p.z.sub(B.bk0.y).div(B.bk2.y).toVar('swgBakeNz');
  const fx = p.x.sub(B.bk1.x).div(B.bk2.z).toVar('swgBakeFx');
  const fz = p.z.sub(B.bk1.y).div(B.bk2.z).toVar('swgBakeFz');
  const inNear = max(abs(nx.add(0.5)), abs(nz.add(0.5))).lessThan(BAKE_WINDOW);
  const inFar = max(abs(fx.add(0.5)), abs(fz.add(0.5))).lessThan(BAKE_WINDOW);
  const F = BAKE_GRIDS.far.slices;
  // (A slice's height is its cell's times the grids' upward stretch, `bk3.w`: 1 but where the stack's top stands over 13 km.)
  const pf = bakePartOf(JUMP_NODE, y.sub(B.bk2.x).div(B.bk2.z.mul(B.bk3.w)), F, F, 1, BAKE_R.depth, 0, { c: null, z: null } as Any);
  const uvF = vec3(bakeAcross(fx, fz, B.bk1), pf.z).toVar('swgBakeUvF');
  If(inNear, () => {
    const pn = bakePartOf(JUMP_NODE, y.sub(B.bk2.x).div(B.bk2.y.mul(B.bk3.w)), BAKE_GRIDS.near.slices, BAKE_R.nearStride, BAKE_R.nearParts, BAKE_R.depth, 0, { c: null, z: null } as Any);
    const t = vec4(T.sample(vec3(bakeAcross(nx, nz, B.bk0), pn.z)).level(0)).toVar('swgBakeTn');
    out.assign(select(float(pn.c).lessThan(0.5), t.x, t.y));
    if (long) {
      If(inFar, () => {
        out.addAssign(vec4(T.sample(uvF).level(0)).w);
      });
    }
  }).ElseIf(inFar, () => {
    const t = vec4(T.sample(uvF).level(0)).toVar('swgBakeTf');
    out.assign(long ? t.z.add(t.w) : t.z);
  });
  return out;
}

/** Row 24a's item 0 (debugging's): one grid's R alone at a lit sample, `only` 1 the near grid, 2 the far; -1 where that grid does not serve. */
function bakeReadOnlyNodes(T: Any, B: BakeNodes, p: Any, y: Any, only: number): Any {
  const out = float(-1).toVar('swgBakeOnly');
  const F = BAKE_GRIDS.far.slices;
  if (only === 1) {
    const nx = p.x.sub(B.bk0.x).div(B.bk2.y);
    const nz = p.z.sub(B.bk0.y).div(B.bk2.y);
    If(max(abs(nx.add(0.5)), abs(nz.add(0.5))).lessThan(BAKE_WINDOW), () => {
      const pn = bakePartOf(JUMP_NODE, y.sub(B.bk2.x).div(B.bk2.y.mul(B.bk3.w)), BAKE_GRIDS.near.slices, BAKE_R.nearStride, BAKE_R.nearParts, BAKE_R.depth, 0, { c: null, z: null } as Any);
      const t = vec4(T.sample(vec3(bakeAcross(nx, nz, B.bk0), pn.z)).level(0)).toVar('swgBakeOnlyN');
      out.assign(select(float(pn.c).lessThan(0.5), t.x, t.y));
    });
  } else {
    const fx = p.x.sub(B.bk1.x).div(B.bk2.z);
    const fz = p.z.sub(B.bk1.y).div(B.bk2.z);
    If(max(abs(fx.add(0.5)), abs(fz.add(0.5))).lessThan(BAKE_WINDOW), () => {
      const pf = bakePartOf(JUMP_NODE, y.sub(B.bk2.x).div(B.bk2.z.mul(B.bk3.w)), F, F, 1, BAKE_R.depth, 0, { c: null, z: null } as Any);
      out.assign(vec4(T.sample(vec3(bakeAcross(fx, fz, B.bk1), pf.z)).level(0)).z);
    });
  }
  return out;
}

/**
 * Row 24a's item 6: the sky's openness at a lit sample: the far grid's O (the depth straight up to the grids' top) read over the top of
 * the sample's own layer (`dw`, the density's layer that gave the most), so its own column, which `d.z` counts, is never counted twice;
 * nought past the far grid. Read `BAKE_OPEN_OVER` far cells over that top: the filtered tap's lower slice then stands a far cell over
 * it, and that slice's first read half a near cell over that, where neither grid's densities reach down into the layer (a near cell's
 * tap reaches a cell under, a far cell's a far cell under), so with one layer O is nought exactly.
 */
const BAKE_OPEN_OVER = 2;
function bakeOpenNodes(T: Any, B: BakeNodes, p: Any, face: CloudMapFace, dw: Any): Any {
  const out = float(0).toVar('swgBakeO');
  const fx = p.x.sub(B.bk1.x).div(B.bk2.z).toVar('swgBakeOx');
  const fz = p.z.sub(B.bk1.y).div(B.bk2.z).toVar('swgBakeOz');
  If(max(abs(fx.add(0.5)), abs(fz.add(0.5))).lessThan(BAKE_WINDOW), () => {
    const top = vec4(face.slot(int(dw), 0)).y;
    const F = BAKE_GRIDS.far.slices;
    const po = bakePartOf(JUMP_NODE, top.sub(B.bk2.x).div(B.bk2.z.mul(B.bk3.w)).add(BAKE_OPEN_OVER), F, F, 1, BAKE_R.depth, BAKE_R.farOAt, { c: null, z: null } as Any);
    out.assign(vec4(T.sample(vec3(bakeAcross(fx, fz, B.bk1), po.z)).level(0)).z);
  });
  return out;
}

/**
 * A cell's light-form density for the bake, as a function of the program: every layer at a point `p` (relative to the camera) of world
 * height `y`, ours' high layers by `densityFn`'s light form (`densL`, at the footprint `fp`, the cell), each low layer by the light
 * steps' own code at the cell's own point (its place by `cutPlaceNodes`, its own cover and wetness by `recipeCoverWiredOf`, the cut by
 * `cutLightFn` with his detail read: stage 0's correction, without which the far part was 1.5 to 2.1 times too deep), so a cell is the
 * light steps' own density there, never a copy of it.
 */
function bakeDensityFn(R: Reads, Q: RecipeReads, densL: Any, cutL: Any): Any {
  const face = R.face;
  return Fn((args: Any[]) => {
    const [p, y, fp] = [...args];
    const sum = float(0).toVar('swgBakeSum');
    If(Q.rv.z.greaterThan(0.5), () => {
      sum.addAssign(vec4(densL(p, y, fp)).x);
    });
    const far = length(p).toVar('swgBakeFar');
    Loop({ start: int(0), end: int(face.frame.x), type: 'int', condition: '<', name: 'bl' }, ({ bl }: Any) => {
      const s0 = vec4(face.slot(bl, 0)).toVar('swgBakeS0');
      const s1 = vec4(face.slot(bl, 1)).toVar('swgBakeS1');
      const rcP = vec4(R.rch.element(bl));
      const hiP = float(vec4(face.slot(bl, 6)).w).toVar('swgBakeHi');
      If(s1.w.greaterThan(0.5).and(hiP.lessThan(0.5)).and(y.greaterThan(s0.x.sub(R.t11.x))).and(y.lessThan(s0.y)).and(far.lessThan(rcP.x)), () => {
        const pc = cutPlaceNodes(R, Q, 'BK', bl, p, y, s0, s1, hiP);
        const pl = pc.place;
        const pa = vec4(pl.base, pl.height, pl.W, pl.wet).toVar('swgBakePA');
        const pb = vec4(pl.gs, pl.ge, pl.typeV, pl.density).toVar('swgBakePB');
        const ps = vec4(pc.sheet, pc.own).toVar('swgBakePS');
        const lsv = layerSheetVecs(Q, 'BKL', bl, pc.own);
        const pk = (pl.egg !== undefined ? vec4(pl.egg, pc.skin.x, pc.skin.y, 0) : vec4(0, 0, 0, 0)).toVar('swgBakePK');
        const kitL = cutReadKit(R, 'BKK', bl);
        const rqL = (k: Any): Any => vec4(Q.rq.element(int(k).add(RQ_BASE)));
        const pairAtL = (i: Any): readonly [Any, Any] => {
          const pr = rqL(int(i).add(RQ_AT.cut));
          return [pr.x, pr.y] as const;
        };
        const g3k = vec4(face.cutCover(bl, cutReadAt(R, kitL, 'BKK0', p, y, s0))).toVar('swgBakeKG3');
        const keepL = (name: string, v: Any): Any => float(v).toVar(`swgBakeK${name}`);
        const rimsL = (h: Any, heaps: () => Any, plain: Any): Any => {
          const x = float(plain).toVar('swgBakeKRim');
          If(h.greaterThan(0), () => {
            x.assign(heaps());
          });
          return x;
        };
        const cv = recipeCoverWiredOf(SHAPE_NODE, keepL, s0, g3k, pc.cells, Q, rimsL, (v: Any) => floor(v), pairAtL, { x: null, W: null, wet: null });
        sum.addAssign(float(cutL(p, y, float(1), bl, vec4(pa.x, pa.y, cv.W, cv.wet), pb, ps, lsv.lz, lsv.lw, lsv.lx, pk)));
      });
    });
    return sum;
  }).setLayout({
    name: 'swgBakeDensity',
    type: 'float',
    inputs: [
      { name: 'p', type: 'vec3' },
      { name: 'y', type: 'float' },
      { name: 'fp', type: 'float' },
    ],
  });
}

/** What the bake's computes read: the march's own sources less the scene. */
export interface BakeSources {
  noise: CloudNoise;
  face: CloudMapFace;
  recipe: RecipeNoise;
}

/**
 * The light form's density for a compute (the bake's and the clouds' shadow's check's): the march's own reads and uniforms made
 * as nodes of its own (a compute reads the very `CLOUD_U` vectors the march does) and `bakeDensityFn` over them; `g` the render group's
 * uniform maker.
 */
function lightFormOf(u: CloudMarchUniforms, s: BakeSources): { g: (v: unknown) => Any; cellD: Any } {
  const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
  const A = MARCH_ARRAYS;
  const ARR = uniformArray(marchArrayList0(), 'vec4').setGroup(renderGroup);
  const view = (base: number): Any => ({ element: (i: Any): Any => ARR.element(int(i).add(int(base))) });
  const shape = texture3D(s.noise.shape);
  const curl = texture(s.noise.curl);
  const composite = texture3D(s.noise.composite);
  const prof = { composite, pl0: g(u.pl0), pl1: g(u.pl1), pl2: g(u.pl2), pl3: g(u.pl3), pl4: g(u.pl4), pl5: g(u.pl5), pn: g(u.pn), pm: g(u.pm), poff: view(A.poff), ptypes: view(A.ptypes) };
  const RCH = view(A.rch);
  const R: Reads = { face: s.face, shape, curl, off: view(A.off), off2: view(A.off2), streak: view(A.streak), l1: g(u.l1), l5: g(u.l5), l6: g(u.l6), rch: RCH, l8: g(u.l8), l9: g(u.l9), l11: g(u.l11), t5: g(u.t5), t11: g(u.t11), t13: g(u.t13), prof };
  const Q = recipeReadsOf(s.recipe, g, RCH);
  return { g, cellD: bakeDensityFn(R, Q, densityFn(R, Q, 'light'), cutLightFn(R, Q)) };
}

/**
 * Row 24a's item 8's check (debugging's alone, built at its first ask): a grid of `SUN_CHECK_N`² points round the clouds' camera on a level
 * plane (`SUN_CHECK_U.ck0`: the spacing, the plane's world height, the truth's steps, its footprint), each written (the truth's depth: the
 * light form's density marched from the point toward the light to the stack's top in that many steps, at most `SUN_CHECK_REACH` along it,
 * both at the clouds' scale (`ck1`, written at the ask); the bake's depth, read as a lit fragment reads it, through the readers' own
 * picture and `sunBakeDepthNodes`; 0; 0). The proofs' mean |ΔT|, edge widths and pictures are made from its read-back.
 */
export const SUN_CHECK_N = 256;
export const SUN_CHECK_U = { ck0: new THREE.Vector4(62.5, 0.5, 256, 30), ck1: new THREE.Vector4(0.5, 0.5, 0.5, 0.5) };
let sunCheckPicture: WEBGPU.Storage3DTexture | null = null;
export function sunCheckPictureOf(): WEBGPU.Storage3DTexture {
  if (!sunCheckPicture) {
    const t = new WEBGPU.Storage3DTexture(SUN_CHECK_N, SUN_CHECK_N, 1);
    t.name = 'fx.gpu.clouds.shadow.check';
    t.type = THREE.HalfFloatType;
    t.format = THREE.RGBAFormat;
    t.minFilter = THREE.NearestFilter;
    t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    sunCheckPicture = t;
  }
  return sunCheckPicture;
}
export function sunCheckCompute(u: CloudMarchUniforms, s: BakeSources): Any {
  const { g, cellD } = lightFormOf(u, s);
  const S = cloudSunUniformNodes();
  const P0 = g(u.p0);
  const C = g(SUN_CHECK_U.ck0);
  const C1 = g(SUN_CHECK_U.ck1);
  const n = SUN_CHECK_N;
  const MOST = 1024;
  return Fn(() => {
    const idx = int(instanceIndex).toVar('swgSkIdx');
    const j = idx.div(int(n)).toVar('swgSkJ');
    const i = idx.sub(j.mul(int(n))).toVar('swgSkI');
    const sp = C.x;
    const y = C.y;
    const p = vec3(float(i).sub((n - 1) / 2).mul(sp), y.sub(S.cs0.y), float(j).sub((n - 1) / 2).mul(sp)).toVar('swgSkP');
    const L = S.cs1.xyz;
    const truth = float(0).toVar('swgSkTruth');
    If(L.y.greaterThan(SUN_LIGHT_LEAST), () => {
      const len = min(max(C1.x.sub(y), 0).div(L.y), C1.y).toVar('swgSkLen');
      const steps = min(C.z, MOST).toVar('swgSkSteps');
      const ds = len.div(steps).toVar('swgSkDs');
      Loop({ start: int(0), end: int(steps), type: 'int', condition: '<', name: 'tk' }, ({ tk }: Any) => {
        const t = float(tk).add(0.5).mul(ds);
        const q = p.add(L.mul(t)).toVar('swgSkQ');
        const yq = P0.z.add(q.y);
        truth.addAssign(float(cellD(q, yq, C.w)).mul(ds));
      });
    });
    // (Its own names: three renames a name met twice in a program, with a warning.)
    const a = float(sunBakeDepthNodes(S.tex, S, p, y, 'KA')).toVar('swgSkA');
    storageTexture3D(sunCheckPictureOf(), ivec3(i, j, int(0)), vec4(truth, a, 0, 0)).toWriteOnly().toStack();
  })().computeKernel([64]);
}

/**
 * Row 24a's item 8's check, `twin`: the card's own bake column (read through the very nodes a lit fragment reads) held to the call-free
 * twin (`cloudSunNum`) at every point, over the bake's depths read back in the check's own turn and the frame's numbers kept there
 * (written into the uniforms' objects for the twin's reads alone, in one turn, and put back). Answers the worst and mean |Δ depth| and
 * the worst |ΔT|, beside the half floats' own step at the depths read. On asking only.
 */
async function sunTwinAgainst(v: Float32Array, spacing: number, y: number, kept: THREE.Vector4[], bakeRaw: Any[], halfOf: (raw: Any, count: number) => Float32Array): Promise<Record<string, unknown>> {
  const per = BAKE_N * BAKE_N * 4;
  const bake = bakeRaw.length === BAKE_R.depth ? new Float32Array(per * BAKE_R.depth) : null;
  if (bake) for (let k = 0; k < BAKE_R.depth; k++) bake.set(halfOf(bakeRaw[k], per), k * per);
  const live = [SUN_U.cs0, SUN_U.cs1, BAKE_U.bk0, BAKE_U.bk1, BAKE_U.bk2, BAKE_U.bk3];
  const now = live.map((x) => x.clone());
  const picture = SUN_TWIN.bake;
  const n = SUN_CHECK_N;
  const res: Record<string, Record<string, number> | string> = {};
  try {
    live.forEach((x, i) => x.copy(kept[i]));
    SUN_TWIN.bake = bake;
    const cy = SUN_U.cs0.y;
    if (!bake) res.bake = 'its picture was not read back';
    else {
      // (The bake's column is read as drawn, whatever this frame drew.)
      SUN_U.cs0.x = 1;
      let worst = 0;
      let worstT = 0;
      let sum = 0;
      let biggest = 0;
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          SUN_TWIN_IN[0] = (i - (n - 1) / 2) * spacing;
          SUN_TWIN_IN[1] = y - cy;
          SUN_TWIN_IN[2] = (j - (n - 1) / 2) * spacing;
          SUN_TWIN_IN[3] = y;
          cloudSunNum();
          const card = v[(j * n + i) * 4 + 1];
          const d = Math.abs(SUN_TWIN_OUT[1] - card);
          sum += d;
          if (d > worst) worst = d;
          const dt = Math.abs(Math.exp(-SUN_TWIN_OUT[1]) - Math.exp(-card));
          if (dt > worstT) worstT = dt;
          if (card > biggest) biggest = card;
        }
      }
      res.bake = { worstDepth: Number(worst.toPrecision(3)), meanDepth: Number((sum / (n * n)).toPrecision(3)), worstT: Number(worstT.toPrecision(3)), deepest: Number(biggest.toPrecision(4)), halfStepThere: Number((2 ** (Math.floor(Math.log2(Math.max(biggest, 6.1e-5))) - 10)).toPrecision(3)) };
    }
  } finally {
    live.forEach((x, i) => x.copy(now[i]));
    SUN_TWIN.bake = picture;
  }
  return res;
}

/**
 * Row 24a's item 3: the bake's two computes (`cloudBakeGpu.ts`' `CloudBake` dispatches them), both over the frame's lines (`BAKE_U.lines`,
 * a row or a column of stored cells, every slice), an invocation a texel of the picture each writes, its four channels together:
 *   - **the densities**: each channel's cell (near slices in 0 to 2, far in 3: `BAKE_D`) by `bakeDensityFn` at its lattice point;
 *   - **the depths**: each channel's cell (`BAKE_R`: near R in 0 and 1, far R and O in 2, far G in 3) marched through the densities,
 *     R toward the light from a tenth of the reach to the reach in `BAKE_READS` reads, G from the reach to where the light's line
 *     leaves the top (or `longReach`), O straight up to the top a near cell a read; each read the near grid's densities where the
 *     point stands inside it by a cell, else the far grid's, nought past both and over the top.
 * The march's reads and their uniforms are its own nodes (a compute reads the very `CLOUD_U` vectors the march does).
 */
export function bakeComputes(u: CloudMarchUniforms, s: BakeSources): { dens: Any; depth: Any } {
  const { g, cellD } = lightFormOf(u, s);
  const B = bakeUniformNodes(g);
  const LINES = uniformArray(BAKE_U.lines, 'vec4').setGroup(renderGroup);
  const P0 = g(u.p0);
  const T1 = g(u.t1);
  const LIGHT = g(u.light);
  const DP = BAKE_PICTURES.densities;
  const RP = BAKE_PICTURES.depths;
  const half = BAKE_N / 2;
  /** A texel of a line: the line, the cell along it and the depth `k` (`per` texels a line), and the stored column and row. */
  const texelOf = (per: number): { i: Any; j: Any; k: Any; ok: Any } => {
    const idx = int(instanceIndex).toVar('swgBakeIdx');
    const line = idx.div(int(per)).toVar('swgBakeLine');
    const within = idx.sub(line.mul(int(per)));
    const a = within.mod(int(BAKE_N)).toVar('swgBakeA');
    const k = within.div(int(BAKE_N)).toVar('swgBakeK');
    const ln = vec4(LINES.element(min(line, int(BAKE_LINES_MOST - 1)))).toVar('swgBakeLn');
    const row = ln.x.lessThan(0.5);
    const at = int(ln.y);
    const i = select(row, a, at).toVar('swgBakeI');
    const j = select(row, at, a).toVar('swgBakeJ');
    return { i, j, k, ok: float(line).lessThan(B.bk3.x) };
  };
  /** A stored cell's lattice offset from its grid's centre (`bakeRelOf`), in cells. */
  const relOf = (i: Any, cm: Any): Any => float(i.sub(int(cm)).add(int(3 * half)).mod(int(BAKE_N)).sub(int(half)));
  const onehot = (c: Any, v: Any): Any => vec4(select(c.equal(int(0)), v, float(0)), select(c.equal(int(1)), v, float(0)), select(c.equal(int(2)), v, float(0)), select(c.equal(int(3)), v, float(0)));

  // ---- the densities
  const dens = Fn(() => {
    const t = texelOf(BAKE_N * BAKE_D.depth);
    If(t.ok, () => {
      const pnx = B.bk0.x.add(relOf(t.i, B.bk0.z).mul(B.bk2.y)).toVar('swgBakePnx');
      const pnz = B.bk0.y.add(relOf(t.j, B.bk0.w).mul(B.bk2.y)).toVar('swgBakePnz');
      const pfx = B.bk1.x.add(relOf(t.i, B.bk1.z).mul(B.bk2.z)).toVar('swgBakePfx');
      const pfz = B.bk1.y.add(relOf(t.j, B.bk1.w).mul(B.bk2.z)).toVar('swgBakePfz');
      const out = vec4(0, 0, 0, 0).toVar('swgBakeDOut');
      Loop({ start: int(0), end: int(4), type: 'int', condition: '<', name: 'bc' }, ({ bc }: Any) => {
        const nearC = bc.lessThan(int(BAKE_D.nearParts));
        const m = select(nearC, bc.mul(int(BAKE_D.nearStride)).add(t.k), t.k).toVar('swgBakeM');
        const lim = select(nearC, int(BAKE_GRIDS.near.slices), int(BAKE_GRIDS.far.slices));
        If(m.lessThan(lim), () => {
          const cell = select(nearC, B.bk2.y, B.bk2.z).toVar('swgBakeCell');
          // (A slice's height: its cell's times the grids' upward stretch, `bk3.w`.)
          const yW = B.bk2.x.add(float(m).mul(cell.mul(B.bk3.w))).toVar('swgBakeYw');
          const pp = vec3(select(nearC, pnx, pfx), yW.sub(P0.z), select(nearC, pnz, pfz)).toVar('swgBakePp');
          const dv = float(cellD(pp, yW, cell)).toVar('swgBakeDv');
          out.assign(out.add(onehot(bc, dv)));
        });
      });
      storageTexture3D(DP, ivec3(t.i, t.j, t.k), out).toWriteOnly().toStack();
    });
  })().computeKernel([64]);

  // ---- the depths
  const DT = texture3D(DP);
  /** The densities at a point `q` relative to the camera: the near grid's inside it by a cell, else the far grid's; nought past both and over the top. */
  const dRead = (q: Any): Any => {
    const v = float(0).toVar('swgBakeDr');
    const yq = P0.z.add(q.y).toVar('swgBakeYq');
    const wN = yq.sub(B.bk2.x).div(B.bk2.y.mul(B.bk3.w)).toVar('swgBakeWn');
    If(wN.greaterThanEqual(0).and(wN.lessThanEqual(BAKE_GRIDS.near.slices - 1)), () => {
      const nx = q.x.sub(B.bk0.x).div(B.bk2.y).toVar('swgBakeQnx');
      const nz = q.z.sub(B.bk0.y).div(B.bk2.y).toVar('swgBakeQnz');
      If(max(abs(nx.add(0.5)), abs(nz.add(0.5))).lessThan(BAKE_WINDOW), () => {
        const pn = bakePartOf(JUMP_NODE, wN, BAKE_GRIDS.near.slices, BAKE_D.nearStride, BAKE_D.nearParts, BAKE_D.depth, 0, { c: null, z: null } as Any);
        const tv = vec4(DT.sample(vec3(bakeAcross(nx, nz, B.bk0), pn.z)).level(0)).toVar('swgBakeDn');
        const c = float(pn.c);
        v.assign(select(c.lessThan(0.5), tv.x, select(c.lessThan(1.5), tv.y, tv.z)));
      }).Else(() => {
        const fx = q.x.sub(B.bk1.x).div(B.bk2.z).toVar('swgBakeQfx');
        const fz = q.z.sub(B.bk1.y).div(B.bk2.z).toVar('swgBakeQfz');
        If(max(abs(fx.add(0.5)), abs(fz.add(0.5))).lessThan(BAKE_WINDOW), () => {
          const F = BAKE_GRIDS.far.slices;
          const pf = bakePartOf(JUMP_NODE, yq.sub(B.bk2.x).div(B.bk2.z.mul(B.bk3.w)), F, F, 1, BAKE_D.depth, 0, { c: null, z: null } as Any);
          v.assign(vec4(DT.sample(vec3(bakeAcross(fx, fz, B.bk1), pf.z)).level(0)).w);
        });
      });
    });
    return v;
  };
  const depth = Fn(() => {
    const t = texelOf(BAKE_N * BAKE_R.depth);
    If(t.ok, () => {
      const pnx = B.bk0.x.add(relOf(t.i, B.bk0.z).mul(B.bk2.y)).toVar('swgBakePnx');
      const pnz = B.bk0.y.add(relOf(t.j, B.bk0.w).mul(B.bk2.y)).toVar('swgBakePnz');
      const pfx = B.bk1.x.add(relOf(t.i, B.bk1.z).mul(B.bk2.z)).toVar('swgBakePfx');
      const pfz = B.bk1.y.add(relOf(t.j, B.bk1.w).mul(B.bk2.z)).toVar('swgBakePfz');
      const Ld = normalize(LIGHT.xyz).toVar('swgBakeL');
      const reach = T1.z;
      const k = t.k;
      const out = vec4(0, 0, 0, 0).toVar('swgBakeROut');
      Loop({ start: int(0), end: int(4), type: 'int', condition: '<', name: 'bc' }, ({ bc }: Any) => {
        // Which cell the channel holds here (`bakeRTexelOf`'s rule): near R in 0 and 1, far R then O in 2, far G in 3.
        const isN = bc.lessThan(int(BAKE_R.nearParts));
        const sN = bc.mul(int(BAKE_R.nearStride)).add(k);
        const oAt = int(BAKE_R.farOAt);
        const F = int(BAKE_GRIDS.far.slices);
        const kind = select(
          isN,
          select(sN.lessThan(int(BAKE_GRIDS.near.slices)), int(BAKE_KIND.nearR), int(BAKE_KIND.none)),
          select(bc.equal(int(BAKE_R.farR)), select(k.lessThan(F), int(BAKE_KIND.farR), select(k.greaterThanEqual(oAt).and(k.sub(oAt).lessThan(F)), int(BAKE_KIND.farO), int(BAKE_KIND.none))), select(k.lessThan(F), int(BAKE_KIND.farG), int(BAKE_KIND.none))),
        ).toVar('swgBakeKind');
        If(kind.greaterThanEqual(int(0)), () => {
          const slice = select(isN, sN, select(kind.equal(int(BAKE_KIND.farO)), k.sub(oAt), k));
          const nearK = kind.equal(int(BAKE_KIND.nearR));
          const isO = kind.equal(int(BAKE_KIND.farO));
          const isG = kind.equal(int(BAKE_KIND.farG));
          const cell = select(nearK, B.bk2.y, B.bk2.z).toVar('swgBakeRCell');
          const yW = B.bk2.x.add(float(slice).mul(cell.mul(B.bk3.w))).toVar('swgBakeRYw');
          const pc = vec3(select(nearK, pnx, pfx), yW.sub(P0.z), select(nearK, pnz, pfz)).toVar('swgBakePc');
          // Where the light's line from the cell leaves the grids' top (the light under the horizon: never), capped by `longReach` (bk3.y).
          const tTop = select(Ld.y.greaterThan(1e-3), B.bk2.w.sub(yW).div(max(Ld.y, 1e-3)), float(1e9));
          const gEnd = max(min(tTop, B.bk3.y), reach);
          const from = select(isG, reach, select(isO, float(0), reach.mul(BAKE_FROM))).toVar('swgBakeFrom');
          const to = select(isG, gEnd, select(isO, max(B.bk2.w.sub(yW), 0), reach));
          const count = select(isO, int(ceil(max(B.bk2.w.sub(yW), 0).div(B.bk2.y.mul(B.bk3.w)))), int(BAKE_READS)).toVar('swgBakeCount');
          const ds = select(isO, B.bk2.y.mul(B.bk3.w), to.sub(from).mul(1 / BAKE_READS)).toVar('swgBakeDs');
          const dir = select(isO, vec3(0, 1, 0), Ld).toVar('swgBakeDir');
          const sum = float(0).toVar('swgBakeRSum');
          Loop({ start: int(0), end: count, type: 'int', condition: '<', name: 'br' }, ({ br }: Any) => {
            const q = pc.add(dir.mul(from.add(float(br).add(0.5).mul(ds)))).toVar('swgBakeQ');
            sum.addAssign(dRead(q).mul(ds));
          });
          out.assign(out.add(onehot(bc, sum)));
        });
      });
      storageTexture3D(RP, ivec3(t.i, t.j, k), out).toWriteOnly().toStack();
    });
  })().computeKernel([64]);
  return { dens, depth };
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
  /** The one model: his noise set, which the cut reads (made with the clouds' first graphs, baked behind the loading screen). */
  recipe: RecipeNoise;
  /** Row 24a's item 3: the bake's depths picture, read by a bake program alone (`MarchVariant.bake`). */
  bake?: THREE.Texture;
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
/**
 * The clouds' consolidation, C3.4: a run of the light march's kernel steps drawn as one loop, as the light steps' callers are handed it:
 * the loop's index (a node, set inside the loop), where the depth's last step stands in the run (-1 none), how many of its steps are depth
 * steps (they lead it), and how many it holds.
 */
type LightRun = { i: Any; last: number; under: number; n: number };
/**
 * Row 24a: what else a march program is built with beside the jump and the light reads. `arrays`: the per-frame arrays read from
 * one uniform array (the game's), or as the six uniform arrays they were (the build before's program, built only for the debugging
 * probe that holds the two to the byte on the card). `ceiling` (row 24a's item 2, debugging's alone): the light march ends at
 * the third cone step's end (180 m of 1,800), the steps past it, Ultra's eighth and the far step not written, and a layer met only
 * within that span: the most the light bake could save (it keeps those steps live and reads the rest from its grid in one read), its
 * light wrong past 180 m. Drawn only while `__debug.clouds({ ceiling: true })` asks, built off the frame as a tier's light reads are.
 */
export interface MarchVariant {
  readonly arrays: 'one' | 'six';
  readonly ceiling: boolean;
  /**
   * Row 24a's item 3, the light bake: 0 today's light march; 1 to 3 the bake's program, its first one, two or three cone steps live
   * (`BAKE_PICKS`: Low's, Medium's and High's first part, to the third's end, 180 m of 1,800) and then one read of the bake's depth from
   * there to the reach (`bakeReadNodes`) for every layer at once, no further step written; the sky's openness read with it (item 6).
   */
  readonly bake: number;
  /** Row 24a's item 5: with the bake, the long shadows (the far grid's G, from the reach to the top, added to its read). */
  readonly long: boolean;
  /**
   * Row 24a's item 0 (debugging's alone, `LIGHT_PROBES`): a bake program whose depth past its live steps (a tenth of the reach to the
   * reach) is taken live instead of read from the grids, to tell apart why the bake's light differs from today's: 1 the bake's own sum
   * (`bakeDensityFn`, `BAKE_READS` reads on the light's axis at the lit sample itself, no grid), 2 today's light steps' own density (a
   * layer's place read at the lit sample, its detail by the view's light, ours' light form) over the same reads, 3 the same with the
   * detail always read, 4 the truth (the bake's density in reads of 20 m), 5 the near grid's R where it serves and 1's sum elsewhere, 6
   * the far grid's the same way. No sky's openness in any (item 6 apart). Absent or 0: none.
   */
  readonly probe?: number;
  /**
   * Row 24a's item 7 (his decision of 6 December): the calm program, built without the storm anvil's code (`Reads.anvil`), for the frames
   * no storm layer stands in (`STORM_COUNT` nought), where every egg is nought and its code gives nought to the bit. Absent or false: the
   * anvil's code built, as every program before it.
   */
  readonly calm?: boolean;
  /**
   * Row 24a's item 7 (debugging's): the storm program without the storm light gate, the program it stands for, so the programs probe can
   * read the two the same to the byte (clouds({ programs: { a: {}, b: { ungated: true } } })). Absent or false: the gate built.
   */
  readonly ungated?: boolean;
  /**
   * The clouds' consolidation, waves C2 and C3 (debugging's): the program as C1's tip built it in the parts named (`MARCH_BEFORE`'s
   * bits), so the programs probe can hold today's program to it to the byte within one session (clouds({ programs: { a: {}, b: { before:
   * true } } })). Absent or 0: today's.
   */
  readonly before?: number;
}
/**
 * Wave C2's parts a `before` program builds as C1's tip did: C2.1 the map's face (each ring's read written twice), C2.3 the bands' reach
 * (worked a pixel from the layers' reaches, not read from the band's lane), C2.4 the ray's light values (worked a pixel from the air's
 * tables, not read from the frame's compute); and wave C3's: C3.1 the surface walk's edge search (written out six times, each its own
 * density call, not one loop), C3.4 the light march's kernel steps (each written out with its numbers as constants, each caller's body
 * compiled once a step, not one loop over two constant arrays); and the lean clouds experiment's (round 1, its first version): `reread`,
 * the values the step loop holds but never changes (each body's octave phases, the two ambients and the ground's bounce, the camera's
 * multiple scattering, the light's way and its cosine to the ray, the bands' stretches, the ray's way) worked once a ray before the loop
 * and carried across it, as the trunk's tip builds them, not read or worked again where the step uses them; and `reread`'s four parts
 * each alone (the ray's way and the bands, the light's way and its cosine, the phases, the ambients with the bounce), to find which re-read
 * moved a byte (none did).
 */
export const MARCH_BEFORE = { face: 1, reach: 2, light: 4, edge: 8, steps: 16, reread: 32, rereadRay: 64, rereadLight: 128, rereadPhase: 256, rereadAmb: 512 } as const;
/** Every part `before` knows (`before: true`). */
export const MARCH_BEFORE_ALL = Object.values(MARCH_BEFORE).reduce((a, b) => a | b, 0);

/**
 * The clouds' consolidation, C2.4: the ray's light values, the same at every pixel of a frame, worked once a frame by a compute of one
 * thread (`lightValuesCompute`, built with the march in `build`, its landing among the march's, dispatched before the march each frame,
 * so no program reads it unwritten) into three vectors the march reads: (the sky's light from above and the far side with the night's
 * floor, `ambUp`; the multiple scattering at the camera along the night light's way, `msCamL`), (the sunward sky's, `ambSun`; 0) and (each
 * sun's light on level ground through the air, `sunGround`; 0). Their nodes are `lightValuesOf`'s, the very expressions each pixel worked.
 */
export const LIGHT_VALUES = new WEBGPU.StorageBufferAttribute(new Float32Array(12), 4);
/** The light values' one thread (a workgroup of one), its dispatch kept (nothing made a frame). */
const LIGHT_DISPATCH: [number, number, number] = [1, 1, 1];

/** The ray's light values as nodes (C2.4: the compute's; the march's own before it, `before`'s `light`), named as the march named them. */
function lightValuesOf(tables: Any, n: Any, LIGHT: Any, NIGHT: Any, P0: Any): { ambUp: Any; ambSun: Any; sunGround: Any; msCamL: Any } {
  const Ldir = normalize(LIGHT.xyz).toVar('swgCloudLDir');
  const sunAz = normalize(vec3(n.sunDir.x, 0, n.sunDir.z).add(vec3(1e-4, 0, 0))).toVar('swgCloudSunAz');
  // The look wave, round 1: the ambient in two parts, the zenith's and the far side's (with the night's floor) and the sun's side's, so
  // the light march's depth can take the sunward sky from a cloud's shaded side (`skyBorrow`).
  const ambUp = vec3(tables.skyRadiance(vec3(0, 1, 0)))
    .add(vec3(tables.skyRadiance(normalize(sunAz.negate().add(vec3(0, 0.15, 0))))))
    .mul(1 / 3)
    // Pass 3, wave 2 (maker B, the night): the drama's share of the night's floor beside the sky's own light.
    .add(NIGHT.xyz)
    .toVar('swgCloudAmb');
  const ambSun = vec3(tables.skyRadiance(normalize(sunAz.add(vec3(0, 0.15, 0))))).mul(1 / 3).toVar('swgCloudAmbSun');
  // The colour wave (pass 3, W1): each sun's light on level ground through the air (the ground's bounce takes it over pi).
  const sunGround = n.sunTop
    .mul(vec3(tables.transmittanceAt(float(0.001), n.sunDir.y)))
    .mul(max(n.sunDir.y, 0))
    .add(n.sun2Top.mul(vec3(tables.transmittanceAt(float(0.001), n.sun2Dir.y))).mul(max(n.sun2Dir.y, 0)));
  // Pass 3, wave 2 (maker B, the night): the height ratio read along the night light's way.
  const msCamL = dot(vec3(tables.multiScatterAt(P0.w, Ldir.y)), vec3(1 / 3)).toVar('swgCloudMsCam');
  return { ambUp, ambSun, sunGround, msCamL };
}

/** C2.4: the compute that works the ray's light values once a frame into `LIGHT_VALUES` (one thread; the air's tables must exist). */
export function lightValuesCompute(u: CloudMarchUniforms): Any {
  const tables = AIR.tables;
  if (!tables) throw new Error('the clouds march through the air: its tables must exist first');
  const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
  const out = storage(LIGHT_VALUES, 'vec4', 3);
  return Fn(() => {
    const v = lightValuesOf(tables, tables.nodes, g(u.light), g(u.night), g(u.p0));
    out.element(int(0)).assign(vec4(v.ambUp, v.msCamL));
    out.element(int(1)).assign(vec4(v.ambSun, 0));
    out.element(int(2)).assign(vec4(v.sunGround, 0));
  })().computeKernel([1]);
}
export const MARCH_PLAIN: MarchVariant = { arrays: 'one', ceiling: false, bake: 0, long: false };
/** Row 24a's item 2: the ceiling's program (`MarchVariant.ceiling`). */
export const MARCH_CEILING: MarchVariant = { arrays: 'one', ceiling: true, bake: 0, long: false };
/**
 * Row 24a's item 2: whether the ceiling's program is asked for (debugging's switch, `__debug.clouds({ ceiling })`; off); item 0: the
 * light probe asked (`MarchVariant.probe`, `__debug.clouds({ lightProbe })`; 0 none); item 7: whether the calm program is drawn while no
 * storm layer stands (`MarchVariant.calm`, `__debug.clouds({ calm })`; on: off holds the anvil's program in every sky, for the bench).
 */
export const MARCH_ASK = { ceiling: false, probe: 0, calm: true };
/** Row 24a's item 7: a variant's calm twin (its program without the storm anvil's code), and a pair's. */
const calmOf = (v: MarchVariant): MarchVariant => ({ ...v, calm: true });
/** Row 24a's item 0: the light probes by name (`MarchVariant.probe`'s numbers, 1 on). */
export const LIGHT_PROBES = ['live', 'today', 'todayDetail', 'truth', 'nearGrid', 'farGrid'] as const;
/** The truth probe's reads from a tenth of the reach to the reach (20 m each at the 1,800 m reach: stage 0's truth). */
const PROBE_TRUTH_READS = 81;
/** The light step number a probe's own reads are built under (past every cone step's, so none counts toward the rims' depth). */
const PROBE_STEP = 90;

/** Pass 3, wave 2 (maker B): one over pi, the floor's light into a sky radiance. */
const INV_PI = 1 / Math.PI;

/**
 * The march (the full-screen draw into the trace). Every picture read inside its loops is at a named level; its loop is built
 * to `CLOUD_STEPS_MOST` and walks `CLOUD_TUNE.steps` of it, so a change of steps builds nothing.
 * The one model (3 December): one program; its density (`densityFn`, the full form and the light march's) draws every layer of
 * high types alone by ours' profile and every other by the cut on our map (`cutLayerOf`). The role swap: the light march takes the
 * cut apart (`cutLightFn`), each low layer's column, types and base read at the lit sample and handed to its light steps, each
 * step reading its own cover and wetness (the role swap's fixer), ours' light form called only where the stack holds a high layer.
 * The empty-air jump (3 December): built twice, with the jump written in (`jump`) and without it, the program the build before drew
 * to the byte; the pass draws the first only while the jump's lane says so. Carried untaken, the jump's code alone cost the march
 * on the card (the open view at dusk some 0.26 ms, the far storm from 4 km 0.4 to 0.47, one run), so with the switch off the frame
 * is the build before's in cost as well as in picture.
 */
export function marchGraph(u: CloudMarchUniforms, s: MarchSources, jump = true, reads = LIGHT_READS_ALL, v: MarchVariant = MARCH_PLAIN): ChainGraph {
  const tables = AIR.tables;
  if (!tables) throw new Error('the clouds march through the air: its tables must exist first');
  CLOUD_MARCH_STATS.built++;
  // (The frame's timers sum the march by this name.)
  const m = chainMaterial('fx.gpu.clouds.march');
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
  const L1 = g(u.l1);
  const L2 = g(u.l2);
  const L3 = g(u.l3);
  const L4 = g(u.l4);
  const L5 = g(u.l5);
  const L6 = g(u.l6);
  const LIGHT = g(u.light);
  // Pass 3, wave 2 (maker B, the night): the floor's sky radiance and the drama now.
  const NIGHT = g(u.night);
  // Row 24a, item 1: the per-frame arrays are views of one uniform array (`cloudArrays.ts`, the same vectors): each uniform array was
  // a uniform buffer of its own, and the march stood at the card's twelve. A view reads its array's base plus the index it read
  // before. (`arrays: 'six'` builds them as they were, for the probe alone. A read-only storage buffer timed dearer: see there.)
  const A = MARCH_ARRAYS;
  const ARR = v.arrays === 'six' ? null : uniformArray(marchArrayList0(), 'vec4').setGroup(renderGroup);
  const view = (base: number, vs: THREE.Vector4[]): Any => (ARR === null ? uniformArray(vs, 'vec4').setGroup(renderGroup) : { element: (i: Any): Any => ARR.element(int(i).add(int(base))) });
  const OFF = view(A.off, u.off);
  const OFF2 = view(A.off2, u.off2);
  const STREAK = view(A.streak, u.streak);
  // Pass 3, wave 2 (maker T): the tier's steps, each layer's reach and band, the fill-in's frame (`CLOUD_RU.ru`, `qs`).
  const ST = g(u.st);
  // The one model: the cut's own vectors (`RECIPE_U.rq`) ride after the layers' reaches in this one array (read by reference, so
  // each keeps its own writer): every uniform array is a binding, and ours' body beside the cut bound thirteen of the card's twelve.
  const RCH = ARR === null ? uniformArray([...u.rch, ...RECIPE_U.rq], 'vec4').setGroup(renderGroup) : view(A.rch, u.rch);
  const RU = g(CLOUD_RU.ru);
  const QS = g(CLOUD_RU.qs);
  const depth = texture(s.depth);
  const shape = texture3D(s.noise.shape);
  const curl = texture(s.noise.curl);
  const composite = texture3D(s.noise.composite);
  // The look wave, round 1: the light's new numbers and the sky's light numbers; `t4.w` the hashed jitter's distance.
  const L7 = g(u.l7);
  const L8 = g(u.l8);
  const T4 = g(u.t4);
  // The look wave, round 2: the map read's, the motion's and the colour's numbers.
  const L9 = g(u.l9);
  const L11 = g(u.l11);
  const T5 = g(u.t5);
  // The look wave, round 3: the octaves' gain (`l12.w`).
  const L12 = g(u.l12);
  // Pass 3, W2a: the walk's least light let through (`l14.z`), the lens's steps and the edge search, the sun's glow and the
  // jitter, the straddle's reach and depth, and the blue-noise mask the rays' jitter is taken from.
  const L14 = g(u.l14);
  const T7 = g(u.t7);
  const T8 = g(u.t8);
  const T10 = g(u.t10);
  // Pass 3, W2b part C: the map's base channel's scale.
  const T11 = g(u.t11);
  // The static wave: the clear map's stride, the fine steps in cloud (and part 3's mip biases).
  const T12 = g(u.t12);
  const T13 = g(u.t13);
  const T14 = g(u.t14);
  const T15 = g(u.t15);
  const T16 = g(u.t16);
  // Row 24a's item 3: the bake's depths and its frame, bound by a bake program alone (today's programs bind nothing more).
  if (v.bake > 0 && !s.bake) throw new Error('a bake program reads the bake: its picture must be handed in');
  const BKT = v.bake > 0 ? texture3D(s.bake) : null;
  const BK = v.bake > 0 ? bakeUniformNodes(g) : (null as unknown as BakeNodes);
  const blue = texture(blueNoiseTexture());
  // The density's reads (the shape proof's: the composite, its frames and clock, the types' curves, the look's dials).
  const PL4 = g(u.pl4);
  const PL5 = g(u.pl5);
  const prof = { composite, pl0: g(u.pl0), pl1: g(u.pl1), pl2: g(u.pl2), pl3: g(u.pl3), pl4: PL4, pl5: PL5, pn: g(u.pn), pm: g(u.pm), poff: view(A.poff, u.poff), ptypes: view(A.ptypes, u.ptypes) };
  // (Wave C2's `before`, debugging's: C2.1's face as C1's tip wrote it.)
  const before = v.before ?? 0;
  if ((before & MARCH_BEFORE.face) !== 0 && !s.face.before) throw new Error("the programs probe's before: this map's face keeps no before");
  const face = (before & MARCH_BEFORE.face) !== 0 ? s.face.before! : s.face;
  // The lean clouds experiment, round 1 (`lean/1-reread`): the values the step loop holds but never changes are read again, or worked again,
  // where the step uses them, so none is carried across the loop (the Mac's register map, the critique's section 4); `before`'s `reread`
  // (and its `light`, whose values are worked a pixel from the air's tables) carries them as the trunk's tip does.
  const carriedOf = (part: number): boolean => (before & (MARCH_BEFORE.reread | MARCH_BEFORE.light | part)) !== 0;
  // (Its parts, to find which re-read moves a byte: the ray's way and bands, the light's way and cosine, the phases, the ambients.)
  const carriedRay = carriedOf(MARCH_BEFORE.rereadRay);
  const carriedLight = carriedOf(MARCH_BEFORE.rereadLight);
  const carriedPhase = carriedOf(MARCH_BEFORE.rereadPhase);
  const carriedAmb = carriedOf(MARCH_BEFORE.rereadAmb);
  const R: Reads = { face, shape, curl, off: OFF, off2: OFF2, streak: STREAK, l1: L1, l5: L5, l6: L6, rch: RCH, l8: L8, l9: L9, l11: L11, t5: T5, t11: T11, t13: T13, prof, anvil: v.calm !== true, gate: v.calm !== true && v.ungated !== true };
  // The cut's reads, and the density's two forms (ours' profile and the cut, by layer).
  const Q = recipeReadsOf(s.recipe, g, RCH);
  const dens = densityFn(R, Q, 'full');
  const densL = densityFn(R, Q, 'light');
  const cutL = cutLightFn(R, Q);
  // Row 24a's item 0 (debugging's alone): the light probe, in a bake program only (`MarchVariant.probe`); today's programs and the bake's
  // build none of it.
  const probing = v.bake > 0 && (v.probe ?? 0) > 0;
  const probeToday = probing && (v.probe === 2 || v.probe === 3);
  const probeLive = probing && (v.probe === 1 || v.probe === 4);
  const probeGrid = probing && (v.probe === 5 || v.probe === 6);
  const cellP = probeLive || probeGrid ? bakeDensityFn(R, Q, densL, cutL) : null;
  /** The bake's density summed live on the light's axis from a tenth of the reach to the reach, `count` reads, at the lit sample `p`. */
  const probeFarNodes = (p: Any, fpLit: Any, count: number): Any => {
    const sum = float(0).toVar('swgProbeSum');
    const share = (1 - BAKE_FROM) / count;
    const ds = T1.z.mul(share).toVar('swgProbeDs');
    const Lp = normalize(LIGHT.xyz).toVar('swgProbeL');
    Loop({ start: int(0), end: int(count), type: 'int', condition: '<', name: 'pq' }, ({ pq }: Any) => {
      const q = p.add(Lp.mul(T1.z.mul(float(pq).add(0.5).mul(share).add(BAKE_FROM)))).toVar('swgProbeQ');
      sum.addAssign(float(cellP(q, P0.z.add(q.y), max(fpLit, ds))).mul(ds));
    });
    return sum;
  };
  // The profile's light terms read the look's dials as `profileAt` does (`ambientDepthOf`, `depthGlowOf`).
  const plookL = profileLookNodes(prof);
  const n = tables.nodes;
  // The colour wave (pass 3, W1): the shade's numbers (the octaves' ramp and the ground's bounce), the ground's albedo, and the
  // fine surface step's (its count, its longest step, its reach).
  const L13 = g(u.l13);
  const G0 = g(u.g0);
  const T6 = g(u.t6);
  const look = { forward: L2.x, back: L2.y, forwardShare: L2.z, octaveExtinction: L3.x, octaveLight: L3.y, octavePhase: L3.z, powder: L3.w, octaveGain: L12.w };
  // The empty-air jump (3 December, `cloudJump.ts`), a function of the program the march calls only where its switch's lane says so
  // (T10.x over 1.5). The walk across empty air: from `t0`, never past `tLim`, cell after cell of each layer's grid along the ray's
  // read place (leaned as every map read is), each layer proving its stretch empty from its cell's bound (`jumpFreeOf`, `jumpZoneOf`,
  // `jumpCellOf`, `jumpLayerOf`), at most `JUMP_CELLS_MOST` cells: vec4(how far the air is proven empty, where a test that failed could
  // next pass, 0, 0).
  const jumpWalkFn = Fn((args: Any[]) => {
    const [t0, tLim, dirJ, dyJ] = [...args];
    const camYJ = P0.z;
    const tA = float(t0).toVar('swgJumpTA');
    const block = float(t0).toVar('swgJumpBlock');
    const done = float(0).toVar('swgJumpDone');
    Loop({ start: int(0), end: int(JUMP_CELLS_MOST), type: 'int', condition: '<', name: 'jk' }, () => {
      If(done.greaterThan(0.5), () => {
        Break();
      });
      const e = float(JUMP_BIG).toVar('swgJumpE');
      const blk = float(tA).toVar('swgJumpBlk');
      Loop({ start: int(0), end: int(face.frame.x), type: 'int', condition: '<', name: 'jl' }, ({ jl }: Any) => {
        const s0 = vec4(face.slot(jl, 0)).toVar('swgJumpS0');
        const on = select(float(vec4(face.slot(jl, 1)).w).greaterThan(0.5), float(1), float(0)).toVar('swgJumpOn');
        const reach = float(vec4(RCH.element(jl)).x).toVar('swgJumpReach');
        const bandLo = s0.x.sub(T11.x).toVar('swgJumpBandLo');
        If(float(jumpFreeOf(JUMP_NODE, tA, camYJ, dyJ, bandLo, s0.y, reach, on)).lessThan(0.5), () => {
          // The read's place unwarped (the density's lean: downwind by the height over the layer's base), and how it moves a metre on.
          const wv = vec4(face.slot(jl, 3)).zw;
          const wl = length(wv);
          const wd = wv.div(max(wl, 1e-3)).toVar('swgJumpWd');
          const lk = L9.x.mul(min(wl.mul(0.1), 2)).toVar('swgJumpLk');
          const yA = camYJ.add(dyJ.mul(tA));
          const lean = lk.mul(yA.sub(s0.x));
          const mx = dirJ.x.mul(tA).sub(wd.x.mul(lean)).toVar('swgJumpMx');
          const mz = dirJ.z.mul(tA).sub(wd.y.mul(lean)).toVar('swgJumpMz');
          const vx = dirJ.x.sub(wd.x.mul(lk).mul(dyJ)).toVar('swgJumpVx');
          const vz = dirJ.z.sub(wd.y.mul(lk).mul(dyJ)).toVar('swgJumpVz');
          const ro = vec4(face.ringOff(jl)).toVar('swgJumpRo');
          const stormL = select(float(vec4(face.slot(jl, 6)).w).lessThan(-0.5), float(1), float(0));
          const zone = jumpZoneOf(JUMP_NODE, max(abs(mx), abs(mz)), stormL, { near: null, far: null } as Any);
          const lo = float(JUMP_BIG).toVar('swgJumpLo');
          const hi = float(-JUMP_BIG).toVar('swgJumpHi');
          const tX = float(JUMP_BIG).toVar('swgJumpTX');
          const ring = (nearRing: boolean): void => {
            const G = nearRing ? JUMP_GRID.near : JUMP_GRID.far;
            const k = G.size / (nearRing ? CLOUD_MAP_RINGS.near.span : CLOUD_MAP_RINGS.far.span);
            const cx = mx.add(nearRing ? ro.x : ro.z).mul(k).add(G.size / 2 - 0.5);
            const cz = mz.add(nearRing ? ro.y : ro.w).mul(k).add(G.size / 2 - 0.5);
            const c = jumpCellOf(JUMP_NODE, cx, cz, vx.mul(k), vz.mul(k), G.cell, G.cells, { idx: null, exit: null } as Any);
            const b = vec4(face.jumpBound(jl, int(c.idx).add(nearRing ? JUMP_FAR_CELLS : 0)));
            lo.assign(min(lo, b.x));
            hi.assign(max(hi, b.y));
            tX.assign(min(tX, tA.add(c.exit)));
          };
          If(float(zone.near).greaterThan(0.5), () => ring(true));
          If(float(zone.far).greaterThan(0.5), () => ring(false));
          const r = jumpLayerOf(JUMP_NODE, tA, tX, camYJ, dyJ, lo, hi, bandLo, s0.y, reach, on, { e: null, block: null } as Any);
          const re = float(r.e).toVar('swgJumpRe');
          e.assign(min(e, re));
          If(re.lessThanEqual(tA), () => {
            blk.assign(max(blk, r.block));
          });
        });
      });
      e.assign(min(e, tLim));
      If(e.lessThanEqual(tA.add(0.5)), () => {
        block.assign(blk);
        done.assign(1);
      }).Else(() => {
        tA.assign(e);
        block.assign(e);
        If(tA.greaterThanEqual(tLim), () => {
          done.assign(1);
        });
      });
    });
    return vec4(tA, block, 0, 0);
  }).setLayout({
    name: 'swgCloudJumpWalk',
    type: 'vec4',
    inputs: [
      { name: 't0', type: 'float' },
      { name: 'tLim', type: 'float' },
      { name: 'dirJ', type: 'vec3' },
      { name: 'dyJ', type: 'float' },
    ],
  });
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
    // (The static wave's far fill-in, a far tile marched one frame in four and each of its pixels once in sixteen, shipped off
    // and was removed in the shape rebuild's step 2: every tile is marched every frame, one pixel of its four.)
    const subPx = select(quarter, select(edge, pick, inOrder), float(0)).toVar('swgCloudSub');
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
    // A point's world height (the decks are flat: the look wave's curved decks, `curveRadius`, shipped off and were removed in
    // the shape rebuild's step 2).
    const heightOf = (q: Any): Any => camY.add(q.y);
    // The bands along the ray: each one's stretch of it (t0, t1), empty where the band is not or the ray misses it.
    const bands = int(face.frame.y);
    const iv: Any[] = [];
    const tEnter = float(1e9).toVar('swgCloudTIn');
    const tExit = float(-1).toVar('swgCloudTOut');
    // (The lean round's `lean/1-reread`: the ray's height step from its way, the same rule before the loop and at each step.)
    const dyOf = (d: Any, tag: string): Any => select(abs(d.y).lessThan(1e-5), select(d.y.lessThan(0), float(-1e-5), float(1e-5)), d.y).toVar(`swgCloudDy${tag}`);
    const dy = dyOf(dir, '');
    // One band's stretch of the ray (worked before the loop, and with `lean/1-reread` again at each step rather than carried).
    const bandIvOf = (b: number, dyB: Any, tag: string): Any => {
      const band = vec4(face.band(int(b))).toVar(`swgCloudB${tag}${b}`);
      // Pass 3, wave 2 (maker T): a band reaches as far as the farthest-reaching layer standing in it (a storm deck's 80 km,
      // the rest 50), so a sky with towers in its low deck walks no farther through its high one. The clouds' consolidation, C2.3:
      // worked once a frame on the CPU from the same numbers, rounded as the card rounds them (`bandReachInto`), into the band's
      // third lane; `before`'s program works it here a pixel, six layers a band, as C1's tip did.
      let rb: Any = band.z;
      if ((before & MARCH_BEFORE.reach) !== 0) {
        rb = float(0);
        for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
          const rl = vec4(RCH.element(l));
          rb = max(rb, select(rl.z.lessThanEqual(band.y).and(rl.w.greaterThanEqual(band.x)), rl.x, float(0)));
        }
      }
      const ta = band.x.sub(camY).div(dyB);
      const tb = band.y.sub(camY).div(dyB);
      const a0 = max(min(ta, tb), 0);
      const a1 = min(max(ta, tb), min(maxT, rb));
      const ok = int(b).lessThan(bands).and(a1.greaterThan(a0));
      return vec2(select(ok, a0, float(1e9)), select(ok, a1, float(-1))).toVar(`swgCloudIv${tag}${b}`);
    };
    for (let b = 0; b < CLOUD_LAYER_MAX; b++) {
      const v = bandIvOf(b, dy, '');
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
    // (`lean/1-reread`: these, the phases and the light's cosine to the ray are made here only where they are carried; else the lit arm
    // reads or works each where it uses it.)
    const Ldir = carriedLight ? normalize(LIGHT.xyz).toVar('swgCloudLDir') : null;
    // The clouds' consolidation, C2.4: the ray's light values the same at every pixel are read from the frame's compute
    // (`LIGHT_VALUES`, worked by `lightValuesOf`'s very expressions); `before`'s `light` works them here a pixel, as C1's tip did.
    const lightBefore = (before & MARCH_BEFORE.light) !== 0;
    const LV = lightBefore ? null : storage(LIGHT_VALUES, 'vec4', 3).toReadOnly().setGroup(renderGroup);
    const lv0 = LV && carriedAmb ? vec4(LV.element(int(0))).toVar('swgCloudLv0') : null;
    const sunAz = lightBefore ? normalize(vec3(n.sunDir.x, 0, n.sunDir.z).add(vec3(1e-4, 0, 0))).toVar('swgCloudSunAz') : null;
    // The look wave, round 1: the ambient in two parts, the zenith's and the far side's (with the night's floor) and the sun's
    // side's, so the light march's depth can take the sunward sky from a cloud's shaded side (`skyBorrow`).
    const ambUp = !carriedAmb
      ? null
      : lightBefore
      ? vec3(tables.skyRadiance(vec3(0, 1, 0)))
          .add(vec3(tables.skyRadiance(normalize(sunAz.negate().add(vec3(0, 0.15, 0))))))
          .mul(1 / 3)
          // Pass 3, wave 2 (maker B, the night): the drama's share of the night's floor beside the sky's own light (at 1, as the land's
          // hemisphere takes it; at the 0 start, none).
          .add(NIGHT.xyz)
          .toVar('swgCloudAmb')
      : lv0.xyz.toVar('swgCloudAmb');
    const ambSun = !carriedAmb ? null : lightBefore ? vec3(tables.skyRadiance(normalize(sunAz.add(vec3(0, 0.15, 0))))).mul(1 / 3).toVar('swgCloudAmbSun') : vec4(LV.element(int(1))).xyz.toVar('swgCloudAmbSun');
    // The colour wave (pass 3, W1): the ground's light thrown up into a base (`groundBounce`, L13.w), once a ray: the ground's
    // albedo (the air record's, G0) times each sun's light on level ground through the air over pi (a Lambert ground's
    // radiance), nought with the suns down.
    const sunGround = lightBefore
      ? n.sunTop
          .mul(vec3(tables.transmittanceAt(float(0.001), n.sunDir.y)))
          .mul(max(n.sunDir.y, 0))
          .add(n.sun2Top.mul(vec3(tables.transmittanceAt(float(0.001), n.sun2Dir.y))).mul(max(n.sun2Dir.y, 0)))
      : vec4(LV.element(int(2))).xyz;
    const bounce = carriedAmb ? G0.xyz.mul(sunGround).mul(INV_PI).mul(L13.w).toVar('swgCloudBounce') : null;
    // The look wave, round 1: the angle terms once a ray (the cosines and each body's octaves' phases are the same at
    // every sample of it), the rim lobe in single scattering. (`lean/1-reread`: worked again at each lit sample from the ray's way.)
    const phaseRay = (dirV: Any, dirB: Any, tag: string): Any[] => rayPhasesOf(LIGHT_NODE, look, dot(dirV, dirB), L7.x, L7.y, [0, 0, 0, 0]).map((v: Any, k: number) => float(v).toVar(`swgCloudPh${tag}${k}`));
    const phS = carriedPhase ? phaseRay(dir, n.sunDir, 'S') : null;
    const phS2 = carriedPhase ? phaseRay(dir, n.sun2Dir, 'S2') : null;
    const phM = carriedPhase ? phaseRay(dir, n.moonDir, 'M') : null;
    const cL = carriedLight ? dot(dir, Ldir!).toVar('swgCloudCL') : null;
    // Pass 3, wave 2 (maker B, the night): the height ratio read along the night light's way (the sun by day, to the bit; the
    // moon by night), never the sun's under the horizon, whose multiple scattering is nought at night (the read-back's).
    const msCamL = !carriedAmb ? null : lightBefore ? dot(vec3(tables.multiScatterAt(P0.w, Ldir!.y)), vec3(1 / 3)).toVar('swgCloudMsCam') : lv0.w.toVar('swgCloudMsCam');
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
    // noise over both by `blueNoise`; walked each frame nearer than the hold's distance, held past it (the static wave). The
    // shape proof: the density's own distance, `PROFILE_LOOK.holdFrom` (PL5.x), in place of the static wave's `jitterHoldFrom`
    // (T12.x, which the resolve and the composite's held read still take).
    const holdAt = PL5.x;
    const jitAt = (tt: Any): Any => select(tt.lessThan(holdAt), mix(select(tt.greaterThan(T4.w), jitH, jit), jitB, T8.z), select(tt.greaterThan(T4.w), jitHeldH, jitHeld));
    // Pass 3, W2a: `jitterStart` of the jitter laid at the ray's start (and at each band it enters), a share of its first step.
    const t = float(tEnter.add(T8.w.mul(jitAt(tEnter)).mul(stepOfT(tEnter)))).toVar('swgCloudTT');
    // Pass 3, wave 2 (maker T): the tier's steps, the most looking up and the most along the horizon, by how high the ray looks.
    const vSum = vec2(0).toVar('swgCloudVSum');
    const steps = int(mix(ST.y, ST.x, clamp(abs(dir.y).mul(2), 0, 1)));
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
    // The empty-air jump: the distance from which the next test of the air ahead may pass (a test that fails says where).
    // (Only in the program with the jump written in: the other is the build before's to the byte.)
    const jumpAt = jump ? float(0).toVar('swgCloudJumpAt') : null;
    If(tEnter.lessThan(tExit), () => {
      Loop({ start: int(0), end: int(CLOUD_STEPS_MOST), type: 'int', condition: '<', name: 'cs' }, ({ cs }: Any) => {
        If(cs.greaterThanEqual(steps.add(sfSpent)).or(t.greaterThanEqual(tExit)).or(T.lessThan(T1.w)), () => {
          Break();
        });
        // The lean round's `lean/1-reread`: the ray's way, its height step and the bands' stretches worked again at the step's head from
        // what made them before the loop (the same expressions), so none is carried across it; `before`'s `reread` carries them.
        const dirS = carriedRay ? dir : normalize(TURN.mul(vec3(ndc.x.mul(P1.x), ndc.y.mul(P1.y), -1))).toVar('swgCloudDirS');
        const dyS = carriedRay ? dy : dyOf(dirS, 'S');
        const ivS = carriedRay ? iv : iv.map((_v: Any, b: number) => bandIvOf(b, dyS, 'S'));
        // Inside a band, or jumped to the next one's start along the ray (the gaps between layers cost no step).
        const inBand = float(0).toVar('swgCloudIn');
        const next = float(1e9).toVar('swgCloudNext');
        const bandEnd = float(1e9).toVar('swgCloudEnd');
        for (const v of ivS) {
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
          for (const v of ivS) {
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
        // The empty-air jump (3 December, `cloudJump.ts`; in the program with it written in alone): outside the fine walks, where the map's
        // bound proves the air ahead empty in every layer, the ray lands on the last step of its own grid before the proven end with no
        // density read and no step spent: the steps it skips held empty samples, so it leaves the walk as they would (the last empty
        // sample's place, armed, the growth multiplied once a step). A test that fails says where the next may pass. Only on every
        // `JUMP_EVERY`-th step of the loop, the same step for every ray: a test that one lane of a workgroup takes costs every lane its
        // time, and an empty sample costs the card little (`cloudJump.ts`' note).
        if (jump) If(T10.x.greaterThan(1.5).and(sfOn.lessThan(0.5)).and(clOn.lessThan(0.5)).and(t.greaterThanEqual(jumpAt)).and(cs.mod(int(JUMP_EVERY)).equal(int(0))), () => {
          const jr = vec4(jumpWalkFn(t, min(bandEnd, tExit).sub(1), dirS, dyS)).toVar('swgCloudJr');
          jumpAt.assign(jr.y);
          // The landing: the walk's own steps over the proven air taken dry (no density read, none of the budget), each by the walk's own
          // rule over clear air (`stepOfT`, `clearStrideOf` at the growth now, the growth multiplied each empty sample), up to the last
          // step whose whole stretch the proven air holds; so the ray stands on the very step its walk would have reached.
          const dryPrev = float(t).toVar('swgCloudDryPrev');
          const dryN = float(0).toVar('swgCloudDryN');
          Loop({ start: int(0), end: int(CLOUD_STEPS_MOST), type: 'int', condition: '<', name: 'jd' }, () => {
            const dds = float(clearStrideOf(SHAPE_NODE, stepOfT(t), grow, T12.y)).toVar('swgCloudDryDs');
            If(t.add(dds).greaterThan(jr.x), () => {
              Break();
            });
            dryPrev.assign(t);
            t.addAssign(dds);
            grow.assign(min(grow.mul(T2.x), T2.w));
            dryN.addAssign(1);
          });
          If(dryN.greaterThan(0.5), () => {
            sfLast.assign(dryPrev.add(t.sub(dryPrev).mul(jitAt(dryPrev)).mul(jitIn)));
            sfWas.assign(1);
          });
        });
        // The step: fine over the first kilometre, its distance's share past it, grown over clear map. The colour wave: the fine
        // surface step's own length while its steps last. Pass 3, W2a: the lens's metre steps and the sun's glow's shorter ones
        // (`stepOfT`).
        const base = stepOfT(t);
        // The static wave, part 2: the stride grown over clear map and over a heap's top stops at `clearMost` (T12.y), never under
        // the distance step itself (`clearStrideOf`, the rule the node tests run).
        const ds0 = float(clearStrideOf(SHAPE_NODE, base, grow, T12.y)).toVar('swgCloudDs0');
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
        const p = dirS.mul(tm).toVar('swgCloudP');
        const y = heightOf(p).toVar('swgCloudY');
        // (The shape proof: the density reads its composite no finer than the step's length over 2^`stepMip`, the pixel's
        // footprint else: `cubed.md` S2's rule, the step only as a floor. The shape proof's fixer: within the fine walk the floor
        // is the walk's own step before a thin cloud lengthens it (`cloudStepTau`): the lengthened step through a cirrus, some
        // 400 m at 18 km, floored its composite to the mean and drew a deck of fibres as one smooth body, 2.7 L* off its
        // fine-stepped render where the pixel's footprint alone reads 0.5, while a thin cloud's step is too clear for its hit or
        // miss to show as grain.)
        const fStep = select(clOn.greaterThan(0.5).and(clMiss.lessThan(0.5)), min(ds, clBase), ds);
        const d = vec4(dens(p, y, max(tm.mul(T14.x), fStep.mul(PL5.y)))).toVar('swgCloudDen');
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
            const cp = dirS.mul(cm).toVar('swgCloudClP');
            const cy = heightOf(cp).toVar('swgCloudClY');
            If(vec4(dens(cp, cy, cm.mul(T14.x))).x.greaterThan(1e-7), () => {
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
          // The clouds' consolidation, C3.1: one call site of the density for the walk's halvings, a loop entered only while it searches,
          // `edgeSearch` of them never past `EDGE_SEARCH_MOST` (the straddle's and the fine walk's form); `before`'s `edge` writes them
          // out six times, each behind its own test, as C1's tip did.
          if ((before & MARCH_BEFORE.edge) !== 0) {
            for (let k = 0; k < EDGE_SEARCH_MOST; k++) {
              If(searching.and(T7.z.greaterThan(k + 0.5)), () => {
                const em = ea.add(eb).mul(0.5).toVar(`swgCloudSfM${k}`);
                const ep = dirS.mul(em).toVar(`swgCloudSfP${k}`);
                const ey = heightOf(ep).toVar(`swgCloudSfY${k}`);
                If(vec4(dens(ep, ey, em.mul(T14.x))).x.greaterThan(1e-7), () => {
                  eb.assign(em);
                }).Else(() => {
                  ea.assign(em);
                });
              });
            }
          } else {
            If(searching, () => {
              Loop({ start: int(0), end: int(min(T7.z.add(0.5), EDGE_SEARCH_MOST)), type: 'int', condition: '<', name: 'sfk' }, () => {
                const em = ea.add(eb).mul(0.5).toVar('swgCloudSfM');
                const ep = dirS.mul(em).toVar('swgCloudSfP');
                const ey = heightOf(ep).toVar('swgCloudSfY');
                If(vec4(dens(ep, ey, em.mul(T14.x))).x.greaterThan(1e-7), () => {
                  eb.assign(em);
                }).Else(() => {
                  ea.assign(em);
                });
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
            // past `EDGE_SEARCH_MOST`), the form the walk's search takes since C3.1.
            Loop({ start: int(0), end: int(min(T7.z.add(0.5), EDGE_SEARCH_MOST)), type: 'int', condition: '<', name: 'sk' }, () => {
              const em = ea.add(eb).mul(0.5).toVar('swgCloudStM');
              const ep = dirS.mul(em).toVar('swgCloudStP');
              const ey = heightOf(ep).toVar('swgCloudStY');
              If(vec4(dens(ep, ey, em.mul(T14.x))).x.greaterThan(1e-7), () => {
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
          // The light march: six steps in a cone toward the light and one far, the light form of the density at each (the
          // composite at its means). The look wave, round 1: the depth over its first three steps (about a tenth of its reach)
          // kept for the rims and the glow.
          const tau = float(0).toVar('swgCloudTau');
          const tauN = float(0).toVar('swgCloudTauN');
          // The static wave, part 3: the lit sample's footprint (its distance times the trace pixel's angle); each light step
          // reads at its own length's, never under it (`lightMip`'s bias on top).
          const fpLit = tm.mul(T14.x).toVar('swgCloudFpLit');
          // The cut: the light march's samples read his detail only while the view ray still lets more than 1 - `shadeDetail`
          // through (his rule; ours' layers read nothing of it).
          const detL = float(select(T.greaterThan(Q.re.w), float(1), float(0))).toVar('swgCloudRDet');
          // (The lean round's `lean/1-reread`: the light's way read here, at the lit sample, not carried across the loop.)
          const Ld = carriedLight ? Ldir! : normalize(LIGHT.xyz).toVar('swgCloudLDirL');
          const cone = LIGHT_STEPS.ends.length - 1;
          // Step 6 (the clouds cost less): the cone reads this program's lit samples take (`reads`, the tier's "light reads", fixed when
          // the program is built: a count a lit sample chose at run time, a branch round each step, cost the light code's whole price
          // with every read still taken, the lessons' "code a program carries but never runs still costs"). With all six it is the build
          // before's program to the byte; with fewer the cone's own span is read coarser (`lightPicksOf`: fewer, longer steps ending at
          // some of the six's ends, always at the third's, where the rims' depth is kept, and the sixth's), the far step as it was and
          // Ultra's eighth not written. (The far step run from the last of the first few ends instead, one read through most of the
          // reach, drew Low's cores dark grey.)
          const whole = reads >= cone;
          const xOn = ST.z.greaterThan(0.5);
          // Each light step's place and length: the cone's six, Ultra's eighth (`ST.z`, in the cone past the sixth, the far one
          // then shorter) and the far step on the light's own axis from the cone's end to the reach.
          // The clouds' consolidation, C3.4: a run of the cone's kernel steps (the bake's picks, the ceiling's, `lightPicksOf`'s, the cone's
          // six) is one loop whose body is each caller's once, each step's middle, length and kernel read from two small constant arrays
          // made from the same `LIGHT_STEPS` numbers in the same order (written out, each caller's whole body was compiled once a step);
          // the steps whose shape differs (Ultra's eighth and the far step) stay written out, and the light probes' reads keep their own loop
          // outside the run (`pr`). `each` is handed the step's
          // number where it is written out, or the loop's run (`LightRun`) inside it; `before`'s `steps` writes every step out, as C1's tip.
          const stepsBefore = (before & MARCH_BEFORE.steps) !== 0;
          const lightSteps = (each: (lp: Any, len: Any, k: number, run: LightRun | null) => void): void => {
            let prevEnd = 0;
            const kernelRun = (picks: readonly number[]): void => {
              if (stepsBefore) {
                for (const k of picks) {
                  const e = LIGHT_STEPS.ends[k];
                  const mid = (prevEnd + e) * 0.5;
                  const len = e - prevEnd;
                  prevEnd = e;
                  const kv = LIGHT_STEPS.kernel[k];
                  const dist = T1.z.mul(mid);
                  each(p.add(Ld.mul(dist)).add(vec3(kv[0], kv[1], kv[2]).mul(dist.mul(L4.w))), T1.z.mul(len), k, null);
                }
                return;
              }
              if (picks.length === 0) return;
              const km: Any[] = [];
              const ln: Any[] = [];
              for (const k of picks) {
                const e = LIGHT_STEPS.ends[k];
                const kv = LIGHT_STEPS.kernel[k];
                km.push(vec4(kv[0], kv[1], kv[2], (prevEnd + e) * 0.5));
                ln.push(float(e - prevEnd));
                prevEnd = e;
              }
              const KM = array(km).toConst('swgCloudLsKm');
              const LN = array(ln).toConst('swgCloudLsLen');
              const run = { i: null as Any, last: picks.indexOf(DEPTH_STEPS - 1), under: picks.filter((k) => k < DEPTH_STEPS).length, n: picks.length };
              Loop({ start: int(0), end: int(picks.length), type: 'int', condition: '<', name: 'ls' }, ({ ls }: Any) => {
                const s = vec4(KM.element(ls));
                const dist = T1.z.mul(s.w);
                run.i = ls;
                each(p.add(Ld.mul(dist)).add(s.xyz.mul(dist.mul(L4.w))), T1.z.mul(LN.element(ls)), -1, run);
              });
            };
            // Row 24a's item 3, the light bake: its live steps alone, to the third's end (`BAKE_PICKS`); the rest is the bake's one read below.
            if (v.bake > 0) {
              kernelRun(BAKE_PICKS[liveStepsOf(v.bake)]);
              // Row 24a's item 0 (debugging's): today's own density over the bake's span in the bake's reads, on the light's axis.
              if (probeToday) {
                const share = (1 - BAKE_FROM) / BAKE_READS;
                Loop({ start: int(0), end: int(BAKE_READS), type: 'int', condition: '<', name: 'pr' }, ({ pr }: Any) => {
                  each(p.add(Ld.mul(T1.z.mul(float(pr).add(0.5).mul(share).add(BAKE_FROM)))), T1.z.mul(share), PROBE_STEP, null);
                });
              }
              return;
            }
            // Row 24a's item 2, the ceiling: the program's own picks to the third's end alone (High's three, Medium's two, Low's one),
            // nothing past them.
            if (v.ceiling) {
              kernelRun((whole ? [0, 1, 2] : lightPicksOf(reads)).filter((k) => k < DEPTH_STEPS));
              return;
            }
            if (!whole) {
              kernelRun(lightPicksOf(reads));
              each(p.add(Ld.mul(T1.z.mul((prevEnd + 1) * 0.5))), T1.z.mul(1 - prevEnd), cone + 1, null);
              return;
            }
            kernelRun(Array.from({ length: cone }, (_, k) => k));
            const last = prevEnd;
            If(xOn, () => {
              const xm = (last + LIGHT_EXTRA.end) * 0.5;
              const kv = LIGHT_EXTRA.kernel;
              const dist = T1.z.mul(xm);
              each(p.add(Ld.mul(dist)).add(vec3(kv[0], kv[1], kv[2]).mul(dist.mul(L4.w))), T1.z.mul(LIGHT_EXTRA.end - last), cone, null);
            });
            const from = select(xOn, float(LIGHT_EXTRA.end), float(last));
            each(p.add(Ld.mul(T1.z.mul(from.add(1).mul(0.5)))), T1.z.mul(float(1).sub(from)), cone + 1, null);
          };
          // (C3.4: a step's name, its number written out or the run's `R` in the loop; and the two rules of the rims' depth, `tauN`, on
          // the step's number where it is written out and on the loop's index inside the run: the depth's last step assigns it, every
          // depth step adds to it.)
          const stepTag = (k: number, run: LightRun | null): string => (run === null ? String(k) : 'R');
          const atDepthLast = (k: number, run: LightRun | null, then: () => void): void => {
            if (run === null) {
              if (k === DEPTH_STEPS - 1) then();
            } else if (run.last >= 0) {
              if (run.n === 1) then();
              else If(run.i.equal(int(run.last)), then);
            }
          };
          const inDepth = (k: number, run: LightRun | null, then: () => void): void => {
            if (run === null) {
              if (k < DEPTH_STEPS) then();
            } else if (run.under >= run.n) then();
            else if (run.under > 0) If(run.i.lessThan(int(run.under)), then);
          };
          // Ours' high layers by ours' light form, only where the stack holds one (`RECIPE_U.rv.z`).
          If(Q.rv.z.greaterThan(0.5), () => {
            lightSteps((lp0, len, k, run) => {
              const lp = vec3(lp0).toVar(`swgCloudLp${stepTag(k, run)}`);
              tau.addAssign(vec4(densL(lp, heightOf(lp), max(fpLit, len))).x.mul(len));
              atDepthLast(k, run, () => tauN.assign(tau));
            });
          });
          // The role swap: the cut's low layers, each place's column, types and base read here, at the lit sample (the map's slow
          // fields, several to tens of km), and handed to its light steps a few hundred metres toward the light (`cutLightFn`, which
          // reads no map); its fixer: each step reads its own cover and wetness (the third slice alone), since near a whole cover the
          // calibrated cut is steep. (The lit sample's density read its place too: one more read, not shared.) Only a layer the
          // light's reach can meet.
          Loop({ start: int(0), end: int(face.frame.x), type: 'int', condition: '<', name: 'lc' }, ({ lc }: Any) => {
            const s0 = vec4(face.slot(lc, 0)).toVar('swgCloudPCS0');
            const s1 = vec4(face.slot(lc, 1)).toVar('swgCloudPCS1');
            const rcP = vec4(RCH.element(lc));
            // (Step 3's part 3: the lane kept, minus one a storm layer, for the place's storm read.)
            const hiP = float(vec4(face.slot(lc, 6)).w).toVar('swgCloudPCHi');
            const lowL = hiP.lessThan(0.5);
            // (Row 24a's ceiling, and the bake's live steps: a layer met within the span its light steps reach.)
            const spanL = v.ceiling || (v.bake > 0 && !probeToday) ? T1.z.mul(LIGHT_STEPS.ends[DEPTH_STEPS - 1]) : T1.z;
            const meets = y.add(spanL).greaterThan(s0.x.sub(T11.x)).and(y.sub(spanL).lessThan(s0.y));
            If(s1.w.greaterThan(0.5).and(lowL).and(meets).and(length(p).lessThan(rcP.x)), () => {
              // Row 24a's item 7, the storm light gate (only in a program drawn while a storm layer stands: the calm twin has none): in a
              // storm layer, the gate's page at the lit sample's own map place (`cutReadAt`'s, handed on to the place, so no read is taken
              // twice). Where it reads nought no storm's cloud stands within the reach of any of this layer's light steps' map reads
              // (`stormGateReachKept`), so their cover is nought: a storm deck's steps are skipped, and a deck of its own is met by its own
              // top (`RCH`'s w, its band's, never under it) instead of the storm's.
              let readG: { kit: CutReadKit; mp: Any } | undefined;
              let go: Any = null;
              if (R.gate === true) {
                const kitG = cutReadKit(R, 'PC', lc);
                const mpG = cutReadAt(R, kitG, 'PC', p, y, s0);
                readG = { kit: kitG, mp: mpG };
                const gate = float(1).toVar('swgCloudPCGo');
                If(hiP.lessThan(-0.5), () => {
                  const gv = vec4(face.stormGateAt(lc, mpG)).toVar('swgCloudPCGv');
                  If(gv.x.lessThanEqual(0), () => {
                    gate.assign(select(gv.y.greaterThan(0.5).and(y.sub(spanL).lessThan(rcP.w)), float(1), float(0)));
                  });
                });
                go = gate;
              }
              const layerLight = (): void => {
                const pc = cutPlaceNodes(R, Q, 'PC', lc, p, y, s0, s1, hiP, readG);
                const pl = pc.place;
                const pa = vec4(pl.base, pl.height, pl.W, pl.wet).toVar('swgCloudPCA');
                const pb = vec4(pl.gs, pl.ge, pl.typeV, pl.density).toVar('swgCloudPCB');
                // Step 2's part B: the place's own Carving, Wispy edges and Thickness, handed to its light steps with the rest; the quiet
                // re-timing: and the layer's lanes flag in w, the layer's three vectors read here only where it holds lanes of its own.
                const ps = vec4(pc.sheet, pc.own).toVar('swgCloudPCS');
                const lsv = layerSheetVecs(Q, 'PCL', lc, pc.own);
                // Step 3's parts 5 and 6: the place's storm anvil egg and stretch, handed to its light steps with the rest.
                const pk = (pl.egg !== undefined ? vec4(pl.egg, pc.skin.x, pc.skin.y, 0) : vec4(0, 0, 0, 0)).toVar('swgCloudPCK');
                // The role swap's fixer: each light step's own cover and wetness (the third slice alone, where the step stands, by
                // ours' lean and warp), since the calibrated cut is steep near a whole cover; the column, the types and the base are
                // the lit sample's (`recipeCoverWiredOf`).
                const kitL = cutReadKit(R, 'LK', lc);
                const rqL = (k: Any): Any => vec4(Q.rq.element(int(k).add(RQ_BASE)));
                const pairAtL = (i: Any): readonly [Any, Any] => {
                  const pr = rqL(int(i).add(RQ_AT.cut));
                  return [pr.x, pr.y] as const;
                };
                lightSteps((lp0, len, k, run) => {
                  const kt = stepTag(k, run);
                  const lp = vec3(lp0).toVar(`swgCloudLc${kt}`);
                  const ly = float(heightOf(lp)).toVar(`swgCloudLy${kt}`);
                  const g3k = vec4(face.cutCover(lc, cutReadAt(R, kitL, `LK${kt}`, lp, ly, s0))).toVar(`swgCloudLK${kt}G3`);
                  const keepL = (name: string, v: Any): Any => float(v).toVar(`swgCloudLK${kt}${name}`);
                  const rimsL = (h: Any, heaps: () => Any, plain: Any): Any => {
                    const x = float(plain).toVar(`swgCloudLK${kt}Rim`);
                    If(h.greaterThan(0), () => {
                      x.assign(heaps());
                    });
                    return x;
                  };
                  // (Step 3's part 3: in a storm's core the cover read here is already at least "Storm core fill" times its k, the map's.)
                  const cv = recipeCoverWiredOf(SHAPE_NODE, keepL, s0, g3k, pc.cells, Q, rimsL, (v: Any) => floor(v), pairAtL, { x: null, W: null, wet: null });
                  // (Row 24a's item 0: the probe's today with his detail always read, in its own reads alone.)
                  const detK = k === PROBE_STEP && v.probe === 3 ? float(1) : detL;
                  const e = float(cutL(lp, ly, detK, lc, vec4(pa.x, pa.y, cv.W, cv.wet), pb, ps, lsv.lz, lsv.lw, lsv.lx, pk)).mul(len);
                  tau.addAssign(e);
                  inDepth(k, run, () => tauN.addAssign(e));
                });
              };
              if (go !== null) If(go.greaterThan(0.5), layerLight);
              else layerLight();
            });
          });
          // Row 24a's item 3, the light bake: the depth past the live steps (a tenth of the reach to the reach) for every layer at once, one
          // read of the bake's grids at the lit sample (and with item 5's long shadows, the far grid's depth from the reach to the top).
          // (Row 24a's item 0: a probe takes that depth live instead, the bake's density at the lit sample's own axis, or today's above.)
          if (v.bake > 0 && !probing) tau.addAssign(bakeReadNodes(BKT, BK, p, y, v.long));
          if (probeLive) tau.addAssign(probeFarNodes(p, fpLit, v.probe === 4 ? PROBE_TRUTH_READS : BAKE_READS));
          if (probeGrid) {
            const rg = float(bakeReadNodes(BKT, BK, p, y, false, v.probe === 5 ? 1 : 2)).toVar('swgProbeGrid');
            If(rg.lessThan(0), () => {
              rg.assign(probeFarNodes(p, fpLit, BAKE_READS));
            });
            tau.addAssign(rg);
          }
          // Each body's light at the sample's own height through the air, through the cloud by the light march's depth: the
          // octaves' falls worked once a sample for every body, each body's phases its ray's (the look wave, round 1).
          const hKm = max(y.mul(0.001), 0.001).toVar('swgCloudHKm');
          // The colour wave: the multiple-scattering octaves eased up the layer from `octaveBase` (L13.y) at its base.
          // The shape proof: the full form packs its light's depth into the profile beside the height share (`packDimHwOf`),
          // read apart here.
          const dY = fract(d.y).toVar('swgCloudHwP');
          const dimP = floor(d.y).mul(1 / PROFILE_DIM_STEPS).toVar('swgCloudDimP');
          const falls = octaveFallsOf(LIGHT_NODE, look, tau, [0, 0, 0, 0], mix(L13.y, float(1), dY)).map((v: Any, k: number) => float(v).toVar(`swgCloudFall${k}`));
          // The lean round's `lean/1-reread`: the light's cosine to the ray, each body's octave phases, the two ambients, the camera's
          // multiple scattering and the ground's bounce worked or read here, at the lit sample, by the very expressions the ray's start
          // used (`before`'s `reread` carries them from there).
          const cLS = carriedLight ? cL : dot(dirS, Ld).toVar('swgCloudCLL');
          const phSS = carriedPhase ? phS! : phaseRay(dirS, n.sunDir, 'SL');
          const phS2S = carriedPhase ? phS2! : phaseRay(dirS, n.sun2Dir, 'S2L');
          const phMS = carriedPhase ? phM! : phaseRay(dirS, n.moonDir, 'ML');
          const lv0S = carriedAmb ? null : vec4(LV.element(int(0))).toVar('swgCloudLv0L');
          const ambUpS = carriedAmb ? ambUp : lv0S.xyz;
          const msCamS = carriedAmb ? msCamL : lv0S.w;
          const ambSunS = carriedAmb ? ambSun : vec4(LV.element(int(1))).xyz;
          const bounceS = carriedAmb ? bounce : G0.xyz.mul(vec4(LV.element(int(2))).xyz).mul(INV_PI).mul(L13.w);
          // The shape proof (WIRING section 4): the glow of multiple scattering weighted by the profile (`depthGlowOf`, its
          // extinction relaxed toward the light and deeper in), a share of the light like an octave's fall, added to each body's
          // octaves at its first multiple-scattering octave's phase. Arithmetic on numbers the sample has: no read.
          const glowP = float(depthGlowOf(SHAPE_NODE, plookL, dimP, dY, tau, cLS)).toVar('swgCloudGlowP');
          const lit = (dirB: Any, top: Any, ph: Any[], tag: string): Any => {
            const ta = vec3(tables.transmittanceAt(hKm, dirB.y)).toVar(`swgCloudTa${tag}`);
            return top.mul(ta).mul(octavesWith(LIGHT_NODE, falls, ph).add(glowP.mul(ph[1])));
          };
          // The look wave, round 2: the sun's light taken toward a neutral white of its luminance by day (`sunNeutral` now,
          // `L11.y`) and the moon's raised by `moonLight` (`L11.w`).
          const lS = lit(n.sunDir, n.sunTop, phSS, 'S').add(lit(n.sun2Dir, n.sun2Top, phS2S, 'S2')).toVar('swgCloudLsun');
          const lsY = dot(lS, vec3(0.2126, 0.7152, 0.0722));
          const Ls = mix(lS, vec3(lsY), L11.y).add(lit(n.moonDir, n.moonTop, phMS, 'M').mul(L11.w)).toVar('swgCloudLs');
          // The look wave, round 1: dark rims with the light behind and the inner glow with it ahead, by the depth toward the
          // light over the light march's first three steps (wave 1's powder by the sample's own density darkened every thin
          // part alike; its switch, `rimsByDepth`, and `powderDepth` went in the shape rebuild's step 2). The light's inner glow
          // is taken at `todayGlow` (PL4.w) of itself, beside the density's glow by depth.
          const dl = depthLightOf(LIGHT_NODE, look, L7.z.mul(PL4.w), tauN, cLS);
          // Pass 3, wave 2 (maker B, the night): along the night light's way, as at the camera.
          const ms = dot(vec3(tables.multiScatterAt(hKm, Ld.y)), vec3(1 / 3));
          // The look wave, round 1: the sky's light taken by the cloud above (`skyAbove`, never under `skyLeast`), and its sunward
          // third by the light march's depth (`skyBorrow`), so a shaded side takes the zenith's and the far side's colour.
          // Row 24a's item 6, the sky's openness (with the bake): the cloud over the sample's own layer's top counted with its own column
          // (`d.z`), the far grid's O read over that top (`bakeOpenNodes`) so the sample's own column is never counted twice: with one
          // layer O is nought there, and the sky's light is the build before's to the bit. Times "Sky light under higher clouds" (`openness`, `bk3.z`).
          const sky = skyLightOf(LIGHT_NODE, v.bake > 0 && !probing ? d.z.add(BK.bk3.z.mul(bakeOpenNodes(BKT, BK, p, face, d.w))) : d.z, L8.x, L8.z);
          const amb0 = ambUpS.add(ambSunS.mul(exp(tau.mul(L8.w).negate()))).mul(sky).mul(ambientShareOf(LIGHT_NODE, ms, msCamS, dY, L4.z)).mul(L4.y).mul(L11.z);
          // The shape proof (WIRING section 4): the ambient falls with the sample's depth into the profile (`ambientDepthOf`:
          // creases and a heart dark in shade, billow tops sky-lit), on top of the light's own terms.
          const amb = amb0.mul(ambientDepthOf(SHAPE_NODE, plookL, dimP));
          // The colour wave: the ground's light up into the base, fading to none at the layer's top.
          const S = Ls.mul(dl).add(amb).add(bounceS.mul(float(1).sub(dY))).mul(L2.w).toVar('swgCloudS');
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
        });
        t.addAssign(ds);
      });
    });
    const endD = min(maxT, T1.y);
    const meanD = select(wSum.greaterThan(1e-4), dSum.div(max(wSum, 1e-9)), endD);
    const light = min(L.mul(stored), vec3(PRE_FIXED.cap));
    const bad = notFinite(light.x).or(notFinite(light.y)).or(notFinite(light.z)).or(notFinite(T));
    // Pass 3, wave 2 (maker T): the distances in kilometres (a storm's reach is past a half float's metres), the drift beside them.
    const vel = select(wSum.greaterThan(1e-4), vSum.div(max(wSum, 1e-9)), vec2(0));
    // (The pick says which pixel of its two by two this texel marched.)
    return TRACE_OUT(select(bad, vec4(0, 0, 0, 1), vec4(light, clamp(T, 0, 1))), vec4(meanD.mul(DIST_UNIT), endD.mul(DIST_UNIT), vel.x, vel.y), vec4(subPx, 0, 0, 1));
  })().toConst();
  m.fragmentNode = outputStruct(out.get('light'), out.get('dist'), out.get('pick'));
  // (Its pictures: the scene's depth, the shape volume, the curl, the blue noise, the noise composite, the map's slices near and far,
  // his recipe's pictures and the storms' pages, and a bake program's bake. The count is the program's own as the census reads it from
  // its text when it lands (`MARCH_BINDINGS`, the clouds' consolidation, C1.7: it said nine since the first march), the start until
  // then today's 15 and the bake's one more, wave C2's count; nothing draws by it.)
  return graph(m, MARCH_BINDINGS.tex + (v.bake > 0 ? MARCH_BINDINGS.bakeTex : 0), { uniforms: { p0: P0, p1: P1, turn: TURN, tr: TR, t0: T0, t1: T1, t2: T2, l1: L1, l2: L2, l3: L3, l4: L4, light: LIGHT, st: ST, ru: RU, qs: QS, t12: T12, t13: T13, t14: T14, t15: T15, t16: T16 }, textures: { depth, shape, curl, blue, composite } });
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
  /** Row 16e: the layer's world share (`airSee.ts`; a black stand-in where the target has none, so the sum is wave 1's). */
  world: THREE.Texture;
  reversed: boolean;
}

/** Row 16e: the world share's stand-in for a scene target made without one (a test's of three outputs): nought, read as none. */
const WORLD_NONE = (() => {
  const t = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  t.name = 'fx.gpu.clouds.worldNone';
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
})();

function halfFallback(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/**
 * The composite: each pixel's trace from its four nearest texels by the bilinear weights times how near each texel's ray end
 * is to the pixel's own distance (where none is near, the nearest in distance whole), the cloud hazed at its mean distance by
 * the haze pass's rule, laid over the picture with the see-through layer back over it and (row 16e) the layer's world share, the
 * water, taken back down to what gets through the cloud. Opaque, writing its alpha as one (a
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
  const world = texture(s.world);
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
    // Row 16e: the layer's world share (the water's light in it), read as none wherever anything is not a number.
    const wv = vec3(vec4(world.load(px)).rgb).toVar('swgCloudCW');
    If(notFinite(wv.x).or(notFinite(wv.y)).or(notFinite(wv.z)), () => {
      wv.assign(vec3(0));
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
    // cloud; then the layer over it. Row 16e (`airHazeMath.ts`' `cloudLayIn`, the same sums in the same order): then the
    // layer's world share (the water) taken back down to what gets through, as the solid's is, so a cloud in front covers the
    // water as it covers the ground and the sky; nothing where no cloud is in front (`Tc` one) or no water is drawn.
    const solid = max(c.rgb.sub(sv.rgb), vec3(0));
    const outC = solid.mul(Tc).add(cloud).add(sv.rgb).sub(wv.mul(float(1).sub(Tc))).toVar('swgCloudCOut');
    // The console's views (`setMarchView`), in the stored picture's units so the eye shows them grey: the mean distance, what gets through.
    If(VIEW.equal(1), () => {
      outC.assign(vec3(clamp(meanD.div(T1.y), 0, 1)).mul(storedOf()));
    }).ElseIf(VIEW.equal(2), () => {
      outC.assign(vec3(Tc).mul(storedOf()));
    });
    const bad = notFinite(outC.x).or(notFinite(outC.y)).or(notFinite(outC.z));
    return vec4(clamp(select(bad, c.rgb, outC), vec3(0), vec3(CHAIN_NUMBERS.sanitize.stored)), 1);
  })();
  return graph(m, 6, { uniforms: { p0: P0, p1: P1, turn: TURN, ct: CT, t1: T1, t2: T2, t12: T12, t14: T14 }, textures: { input, traceLight: tl, traceDist: td, depth, see, world } });
}

// ---------------------------------------------------------------- the pass

/**
 * Row 24a's item 3: whether this device draws the bake's program (one texture more in the march, `gpuLimits.ts`). A device held to the
 * defaults keeps today's light march whatever the switch says. (The clouds' consolidation, C1.1: from the march's own count,
 * `MARCH_BINDINGS` (15 textures and 13 samplers until its text is counted as its programs land), plus the bake's picture and its
 * sampler, against the device's textures and samplers a stage.) Wave C2's check: C2.4 took a picture and a sampler out of the march, so
 * the bake's program (16 textures, 14 samplers) came to fit a device held to WebGPU's default 16 textures, which drew without it until
 * then. C2's fix kept it from such a device so that wave changed no look; after C3 the owner gave weaker GPUs the bake (8 December), so
 * the decision is the programs' real count alone: today every grant a WebGPU device can have (16 textures and 16 samplers a stage at the
 * least) draws it, and a march that grows past the room says so here, not a number held beside it.
 */
export function bakeFits(): boolean {
  const M = MARCH_BINDINGS;
  return M.tex + M.bakeTex <= GPU_LIMITS.maxSampledTexturesPerShaderStage && M.smp + M.bakeSmp <= GPU_LIMITS.maxSamplersPerShaderStage;
}

/**
 * Row 24a: the bake program the dials ask for, as one number (nought none: the switch off, the device without room, or the ceiling
 * asked; else the live steps, 1 to 3, times two, plus one with the long shadows). The ceiling (item 2's, debugging's) asks for no bake,
 * so its program is the one drawn and no bake dispatch rides in its time (the check of row 24a's second run: with the bake on, the ceiling
 * asked was built but the bake's program drawn whenever its grids were whole).
 */
export function bakeWantOf(): number {
  if (!bakeFits() || MARCH_ASK.ceiling) return 0;
  // Row 24a's item 0: a light probe asked is drawn whatever the switch says (debugging's), High's three live steps before it.
  if (MARCH_ASK.probe > 0) return BAKE_VARIANTS_PLAIN + MARCH_ASK.probe;
  if (!(CLOUD_TUNE.lightBake > 0.5)) return 0;
  return liveStepsOf(CLOUD_TUNE.liveSteps) * 2 + (CLOUD_TUNE.longShadows > 0.5 ? 1 : 0);
}

/** The bake's programs' variants by that number (made once): 2 to 7 the bake's, 9 on the light probes (item 0's, debugging's). */
const BAKE_VARIANTS_PLAIN = 8;
const BAKE_VARIANTS: readonly MarchVariant[] = Array.from({ length: BAKE_VARIANTS_PLAIN + LIGHT_PROBES.length + 1 }, (_, k) =>
  k > BAKE_VARIANTS_PLAIN ? { arrays: 'one' as const, ceiling: false, bake: 3, long: false, probe: k - BAKE_VARIANTS_PLAIN } : { arrays: 'one' as const, ceiling: false, bake: k >> 1, long: (k & 1) === 1 },
);
export function bakeVariantOf(key: number): MarchVariant {
  return key > 1 && key !== BAKE_VARIANTS_PLAIN ? BAKE_VARIANTS[key] : MARCH_PLAIN;
}

/** Every pass made and not yet let go of, newest last: the console's word on what draws. */
const LIVE: GpuCloudPass[] = [];
// Step 6: the tier's curtain waits out the march's programs at its light reads (`CLOUD_READS`).
CLOUD_READS.ready = () => cloudPassNow()?.readsReady() ?? Promise.resolve();
// Row 24a's close: the loading screen's wait for the light bake's grids whole (`BAKE_QUICK`).
BAKE_QUICK.settled = () => cloudPassNow()?.bakeSettled() ?? true;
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
  /** Row 16e: the layer's world share beside it (null on a target made with three outputs: the stand-in is read). */
  private readonly seeWorld: THREE.Texture | null;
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
   * The empty-air jump: the march without the jump written in (the build before's program to the byte), drawn wherever the jump's lane
   * is off (`CLOUD_U.t10.x`); `marchG` carries it. Both built and compiled together (no switch builds anything in play).
   */
  private marchOff: ChainGraph | null = null;
  /**
   * Step 6 (the clouds cost less): the cone reads `marchG` and `marchOff` are built with (`lightReadsOf(CLOUD_TUNE.lightCone)`, the
   * tier's light reads), and the pair for another count while it compiles off the frame (`followReads`), the pair before drawn until
   * it has landed.
   */
  private reads = LIGHT_READS_ALL;
  private readsNext: { reads: number; ceil: boolean; bake: number; on: ChainGraph; off: ChainGraph; bon: ChainGraph | null; boff: ChainGraph | null; con: ChainGraph | null; coff: ChainGraph | null; bcon: ChainGraph | null; bcoff: ChainGraph | null; landed: boolean; done: Promise<void> } | null = null;
  /**
   * Row 24a's item 7 (his decision of 6 December): each pair's calm twin (`MarchVariant.calm`, no storm anvil's code), built and compiled
   * with it and drawn in its place while no storm layer stands (`STORM_COUNT` nought) and `MARCH_ASK.calm` holds; none beside the
   * ceiling's (debugging's) pair.
   */
  private calmG: ChainGraph | null = null;
  private calmOff: ChainGraph | null = null;
  private bakeCalmG: ChainGraph | null = null;
  private bakeCalmOff: ChainGraph | null = null;
  /** Row 24a's item 7: whether the last frame drew a calm program (the console's). */
  private calmLast = false;
  /** Row 24a's item 2: whether the pair drawn is the ceiling's (debugging's, `MARCH_ASK`). */
  private ceil = false;
  /**
   * Row 24a's item 3, the light bake: the pair built for the bake the dials ask (`bakeWantOf`, `bakeKey` its number, nought none), drawn
   * in place of `marchG` and `marchOff` only while the bake's grids are whole (`bakeValid`, its cadence's); the bake's computes (`bakeC`),
   * made with the first pair and compiled beside it.
   */
  private bakeG: ChainGraph | null = null;
  private bakeOff: ChainGraph | null = null;
  private bakeKey = 0;
  private bakeC: CloudBake | null = null;
  /** The clouds' consolidation, C2.4: the ray's light values' compute (lightValuesCompute), made in `build`, run before the march each frame. */
  private lightC: Any = null;
  private bakeValid = false;
  private bakeVersion = -1;
  /** Row 24a's item 8: the clouds' shadow's check's compute, debugging's, made at its first ask. */
  private sunCheckC: Any = null;
  private compG: ChainGraph | null = null;
  private building: Promise<void> | null = null;
  private landed = false;
  private noise: CloudNoise | null = null;
  /**
   * The one model: his noise set, which the cut reads (made with the graphs, its computes compiled beside them and baked with ours'
   * noise behind the loading screen), and a bake of it again behind a curtain for a moved dilation (`recipeAsk`).
   */
  private rn: RecipeNoise | null = null;
  private recipePrep: Promise<void> | null = null;
  private readonly size = new Int32Array(2);
  private readonly streaks = new Float64Array(CLOUD_LAYER_MAX * 2);
  /** The static wave: the shared clock's seconds last frame (the history's drift is moved by the clock's own advance). */
  private readonly secs = new Float64Array(1);
  private streakVersion = -1;
  private frameNo = 0;
  /** Whether it drew last frame, and why not where it did not (for the console). */
  drewLast = false;
  whyNot: string | null = 'off';

  /** The clouds' consolidation, C1.1: this pass's check of a census's rows, handed to the census (`CLOUD_GUARD.check`) and taken back as the pass is let go. */
  private readonly guardCheck = (rows: CensusRow[]): void => this.guardRows(rows);

  constructor(renderer: Any, sceneTarget: THREE.RenderTarget) {
    this.renderer = renderer;
    // (The clouds' consolidation, C1.1: every census's rows read for the clouds' own failed programs, and the march's count kept.)
    CLOUD_GUARD.check = this.guardCheck;
    this.sceneTarget = sceneTarget;
    this.see = seeTextureOf(sceneTarget.texture);
    this.seeWorld = seeWorldTextureOf(sceneTarget.texture);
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
    return this.marchG !== null && this.marchOff !== null && this.compG !== null && this.resolveG !== null && this.motionG !== null;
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
    // The one model: his noise set, read by the cut in the one march (its computes compiled beside the graphs, below).
    this.rn = recipeNoise(r);
    const reversed = r.reversedDepthBuffer === true;
    const depth = this.sceneTarget.depthTexture as THREE.Texture;
    // Step 6: the tier's light reads (every one at High and Ultra: the build before's programs to the byte).
    this.reads = lightReadsOf(CLOUD_TUNE.lightCone);
    this.ceil = MARCH_ASK.ceiling;
    const mv = this.ceil ? MARCH_CEILING : MARCH_PLAIN;
    this.marchG = marchGraph(CLOUD_U, { depth, reversed, noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn }, true, this.reads, mv);
    // The empty-air jump: the same march without it (the build before's program), drawn while the jump is off.
    this.marchOff = marchGraph(CLOUD_U, { depth, reversed, noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn }, false, this.reads, mv);
    // Row 24a's item 3: the bake's pair beside them where the dials ask for it, and its computes (none built in play).
    this.bakeKey = bakeWantOf();
    if (this.bakeKey > 0) {
      const bs = { depth, reversed, noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn, bake: BAKE_PICTURES.depths };
      this.bakeG = marchGraph(CLOUD_U, bs, true, this.reads, bakeVariantOf(this.bakeKey));
      this.bakeOff = marchGraph(CLOUD_U, bs, false, this.reads, bakeVariantOf(this.bakeKey));
    }
    this.compG = compositeGraph(CLOUD_U, { input: this.input, trace: this.traceIn, depth, see: this.see, world: this.seeWorld ?? WORLD_NONE, reversed });
    // Pass 3, wave 2 (maker T): the resolve against a history target, the motion against a chain buffer's kind (one half-float
    // output, no depth), the march against both of its targets (one kind: entering flight mode builds nothing).
    const mn: MarchNodes = this.marchNodes();
    this.resolveG = resolveGraph(mn, CLOUD_RU, { quarter: this.marchIn, history: this.histIn, depth, reversed });
    this.motionG = motionGraph(mn, CLOUD_RU, { motion: this.sceneMotion ?? MOTION_STAND_IN, depth, light: this.traceIn.light, dist: this.traceIn.dist, reversed });
    const jobs: Promise<unknown>[] = [this.noise.compile(), this.rn.compile()];
    // C2.4: the ray's light values' compute, compiled beside the graphs: the march lands only once it has, so none reads it unwritten.
    // (Its failure swallowed as every other compile here is: the march still lands, and the census that runs then finds a refused compute
    // and stands the clouds down with its one line, C1.1's guard, where a failure let through would leave the march never landed.)
    this.lightC = lightValuesCompute(CLOUD_U);
    markCloudComputes([this.lightC], 'light');
    jobs.push(Promise.resolve(r.compileComputeAsync([this.lightC])).catch(() => {}));
    const prev = r.getRenderTarget();
    try {
      for (const [into, g] of [
        [this.quarter, this.marchG],
        [this.whole, this.marchG],
        [this.quarter, this.marchOff],
        [this.whole, this.marchOff],
        [this.hist[0], this.resolveG],
        [WARM_BUFFER, this.motionG],
        [WARM_BUFFER, this.compG],
      ] as const) {
        r.setRenderTarget(into);
        jobs.push(Promise.resolve(withTargetDepth(r, () => r.compileAsync(g.mesh, FX_CAMERA))).catch(() => {}));
      }
      if (this.bakeG && this.bakeOff) jobs.push(...this.compileBakePair(this.bakeG, this.bakeOff));
    } finally {
      r.setRenderTarget(prev);
    }
    if (this.bakeKey > 0) jobs.push(this.bakeComputesReady());
    // Row 24a's item 7: each pair's calm twins (none beside the ceiling's), made from a timer, outside the frame's own calls (graphs made
    // inside them left the frame's hot functions making numbers ever after: the allocation suite's lesson, and `followReads`' rule), and
    // compiled against both targets; the march lands once they have too, so a storm coming or going builds nothing.
    if (!this.ceil) {
      const key = this.bakeKey;
      jobs.push(
        new Promise<void>((done) => {
          setTimeout(() => {
            const twins = this.calmTwinsOf(this.reads, mv, key);
            this.calmG = twins.on;
            this.calmOff = twins.off;
            this.bakeCalmG = twins.bon;
            this.bakeCalmOff = twins.boff;
            void Promise.all(twins.jobs).then(() => done());
          }, 0);
        }),
      );
    }
    CLOUD_MARCH_STATS.compiles++;
    this.building = Promise.all(jobs).then(() => {
      this.landed = true;
      CLOUD_MARCH_STATS.landed++;
      // (C1.1: what landed counted, and a program the card refused stands the clouds down.)
      censusNow(this.renderer);
    });
  }

  /**
   * Step 6: the march's pair kept at the light reads the dials ask for (`lightReadsOf(CLOUD_TUNE.lightCone)`, the tier's), each frame
   * before the march draws: a pair for another count is built and compiled off the frame (`compileAsync` against both targets, as `build`
   * does, started from a timer: `startReads`), the pair before drawn until it has landed, then swapped in and the one before disposed.
   * The tier's curtain waits the work out (`readsReady`). Allocates nothing while nothing moves.
   */
  private followReads(): void {
    const next = this.readsNext;
    if (next && next.landed) {
      // (Row 24a: a pair carried over unchanged is the very pair drawn, never disposed.)
      if (next.on !== this.marchG) this.marchG?.material.dispose();
      if (next.off !== this.marchOff) this.marchOff?.material.dispose();
      this.marchG = next.on;
      this.marchOff = next.off;
      this.reads = next.reads;
      this.ceil = next.ceil;
      if (next.bon !== this.bakeG) this.bakeG?.material.dispose();
      if (next.boff !== this.bakeOff) this.bakeOff?.material.dispose();
      this.bakeG = next.bon;
      this.bakeOff = next.boff;
      this.bakeKey = next.bake;
      // (Row 24a's item 7: the calm twins swapped with their pairs, the same rule.)
      if (next.con !== this.calmG) this.calmG?.material.dispose();
      if (next.coff !== this.calmOff) this.calmOff?.material.dispose();
      if (next.bcon !== this.bakeCalmG) this.bakeCalmG?.material.dispose();
      if (next.bcoff !== this.bakeCalmOff) this.bakeCalmOff?.material.dispose();
      this.calmG = next.con;
      this.calmOff = next.coff;
      this.bakeCalmG = next.bcon;
      this.bakeCalmOff = next.bcoff;
      this.readsNext = null;
    }
    // A pair to build is started outside the frame (a timer): built inside the frame's own calls, the graphs' making left the frame's
    // hot functions recompiled to make numbers (48 bytes a frame in the allocation suite's stand-in, ever after).
    if (this.readsNext || this.readsQueued || !this.landed || (lightReadsOf(CLOUD_TUNE.lightCone) === this.reads && MARCH_ASK.ceiling === this.ceil && bakeWantOf() === this.bakeKey)) return;
    this.readsQueued = true;
    setTimeout(this.startReadsLater, 0);
  }

  /**
   * Row 24a's item 3: the bake's frame (its computes landed): the frame's numbers into its kept record field by field, its floor, its
   * uniforms, its share of rows dispatched; answers whether the grids are whole. The grids start again (invalid) at the layers' change, a
   * cut, a frame the bake did not run, and the cadence's own (a jump, the reach, the floor, the scale, the light handed over). Allocates
   * nothing.
   */
  private bakeFrameNo = -10;
  /** C1.6(a): the bake's clock at its last frame (the game's, or the wall's on `bakeRealClock`; begun as a fraction), and the last frame the clouds stood down. */
  private bakeClockAt = 0.5;
  private stoodAt = -10;
  private bakeStep(ctx: FxFrameContext): boolean {
    const c = this.bakeC;
    if (c === null || !c.landed) return false;
    const F = CLOUD_FEED;
    const u = CLOUD_U;
    const T = CLOUD_TUNE;
    const I = BAKE_IN;
    const cam = ctx.camera.position;
    const missed = ctx.frame !== this.bakeFrameNo + 1;
    // C1.6(a), on its switch: a resize alone keeps the grids (they stand on the world, not the screen), and so does a gap of frames the
    // bake did not run on, shorter than its period by the bake's own clock, the clouds never stood down in it: the gap is one frame of the
    // cadence's (at most an eighth of the period; its edges handed over). Every other reset stands.
    const keep = T.bakeKeep > 0.5;
    const clock = T.bakeRealClock > 0.5 ? ctx.realTime : ctx.time;
    const span = clock - this.bakeClockAt;
    const gapKept = missed && keep && this.bakeFrameNo >= 0 && this.stoodAt <= this.bakeFrameNo && span >= 0 && span < T.bakePeriod;
    const cut = ctx.cameraCut === true && !(keep && ctx.cutJump !== true);
    this.bakeFrameNo = ctx.frame;
    this.bakeClockAt = clock;
    const reset = (missed && !gapKept) || F.version !== this.bakeVersion || cut;
    this.bakeVersion = F.version;
    I[0] = ctx.dt > 0 ? ctx.dt : 0;
    // (C1.4: the frame's real interval beside it, and whether the bake keeps its period by the wall clock, off to start.)
    I[16] = ctx.realDt > 0 ? ctx.realDt : 0;
    I[17] = T.bakeRealClock;
    if (gapKept) {
      const most = T.bakePeriod * BAKE_REAL_CAP;
      I[0] = span < most ? span : most;
      I[16] = I[0];
    }
    // (C1.6(b): the first two sweeps' pace, 1 to start.)
    I[18] = T.bakeFirstSweeps;
    I[1] = cam.x;
    I[2] = cam.z;
    I[3] = reset ? 1 : 0;
    I[4] = CLOUD_SCALE[0];
    I[12] = F.baseScale;
    bakeFloorFrame(F.stack, F.count);
    if (!(I[5] === I[5])) return false;
    I[6] = u.t1.z;
    I[7] = u.light.x;
    I[8] = u.light.y;
    I[9] = u.light.z;
    I[10] = T.bakePeriod;
    I[11] = I[4] * T.longReach;
    I[13] = T.openness;
    // (Row 24a's close: behind the loading screen a frame that finds the grids not valid bakes them whole.)
    I[15] = BAKE_QUICK.screen;
    writeBakeFrame();
    return c.frame(this.renderer);
  }

  /**
   * Row 24a's close: whether the bake leaves the loading screen nothing to wait for: its grids whole as last drawn, or nothing to bake
   * (the clouds not drawn last frame, the bake not asked or its computes not landed, no layer drawn). `BAKE_QUICK.settled`.
   */
  bakeSettled(): boolean {
    if (!this.drewLast || this.bakeKey === 0 || this.bakeC === null || !this.bakeC.landed) return true;
    if (!(BAKE_IN[5] === BAKE_IN[5])) return true;
    return this.bakeValid;
  }

  /**
   * Row 24a's item 3: the bake's own card time over `frames` of its frames (`CloudBake.time`, the console's `clouds({ time })` beside the
   * map's), or null where it does not run (the switch off, a device without room, its computes not landed).
   */
  bakeTime(frames: number): ReturnType<CloudBake['time']> | null {
    const c = this.bakeC;
    return c !== null && c.landed && this.bakeKey > 0 ? c.time(frames) : null;
  }

  /** Row 24a's item 3: a bake pair (and item 7's calm pairs) compiled against both targets, as every march program is (the caller sets the target back). */
  private compileBakePair(on: ChainGraph, off: ChainGraph): Promise<unknown>[] {
    const r = this.renderer;
    const jobs: Promise<unknown>[] = [];
    for (const [into, g] of [[this.quarter, on], [this.whole, on], [this.quarter, off], [this.whole, off]] as const) {
      r.setRenderTarget(into);
      jobs.push(Promise.resolve(withTargetDepth(r, () => r.compileAsync(g.mesh, FX_CAMERA))).catch(() => {}));
    }
    return jobs;
  }

  /** Row 24a's item 3: the bake's computes made once (from the march's own functions) and compiled off the frame; answers their landing. */
  private bakeComputesReady(): Promise<void> {
    if (!this.bakeC) {
      const c = bakeComputes(CLOUD_U, { noise: this.noise!, face: CLOUD_FACE.face!, recipe: this.rn! });
      this.bakeC = new CloudBake(c.dens, c.depth);
    }
    return this.bakeC.compile(this.renderer).catch(() => {});
  }

  /**
   * Row 24a's item 8: the clouds' shadow's frame, after the bake's (`cloudSunFrame`: the bake's shadow drawn where its grids are whole,
   * the client's tile giving way there): the frame's numbers into its kept record field by field (the lit programs bind the bake's
   * picture for good and read whether it is drawn from the uniforms alone). Allocates nothing.
   */
  private sunStep(ctx: FxFrameContext): void {
    const I = SUN_IN;
    const F = CLOUD_FEED;
    const u = CLOUD_U;
    const cam = ctx.camera.position;
    I[0] = cam.x;
    I[1] = cam.y;
    I[2] = cam.z;
    // (The clouds' consolidation, C2.5: whether a layer is drawn, the stack alone handed over; the span, the scale and the map's base
    // spread are worked when the check or the report asks.)
    sunSpanFrame(F.stack, F.count);
    const lx = u.light.x;
    const ly = u.light.y;
    const lz = u.light.z;
    const ll = Math.sqrt(lx * lx + ly * ly + lz * lz);
    I[6] = ll > 0 ? lx / ll : 0;
    I[7] = ll > 0 ? ly / ll : 0;
    I[8] = ll > 0 ? lz / ll : 0;
    I[9] = this.bakeValid ? 1 : 0;
    I[10] = 1;
    cloudSunFrame();
  }

  /**
   * Row 24a's item 8's check (debugging's): `frames` frames waited out, then the check's grid (`sunCheckCompute`, built and compiled at
   * its first ask) dispatched at the plane's world height `y` (NaN: 2 m under the camera) and read back: (the truth's depth, the bake's,
   * 0, 0) a point, `SUN_CHECK_N`² of them, with the frame's numbers it was made at.
   */
  async sunCheck(o: { spacing?: number; y?: number; steps?: number; foot?: number; frames?: number; twin?: boolean }): Promise<Record<string, unknown>> {
    if (!this.landed || !this.noise || !this.rn || !CLOUD_FACE.face) return { none: 'the clouds are not built' };
    const r = this.renderer;
    if (!this.sunCheckC) {
      this.sunCheckC = sunCheckCompute(CLOUD_U, { noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn });
      markCloudComputes([this.sunCheckC], 'sun');
      await r.compileComputeAsync([this.sunCheckC]);
    }
    const t0 = performance.now();
    const want = Math.max(1, Math.round(o.frames ?? 40));
    const f0 = CLOUD_MARCH_STATS.drawn;
    while (CLOUD_MARCH_STATS.drawn - f0 < want && performance.now() - t0 < 30000) await new Promise((res) => setTimeout(res, 30));
    const ck = SUN_CHECK_U.ck0;
    ck.x = o.spacing ?? 62.5;
    ck.y = Number.isFinite(o.y) ? (o.y as number) : SUN_IN[1] - 2;
    ck.z = o.steps ?? 256;
    ck.w = o.foot ?? 30;
    // (The truth's top, the stack's, and its longest line, both at the clouds' scale: nought where no layer is drawn. C2.5: worked here, on
    // asking, from the run's feed and the scale.)
    const span = new Float64Array(2);
    sunSpanOf(CLOUD_FEED.stack, CLOUD_FEED.count, CLOUD_FEED.baseScale, span);
    const ck1 = SUN_CHECK_U.ck1;
    const sc = CLOUD_SCALE[0];
    ck1.x = Number.isFinite(span[1]) ? span[1] : 0;
    ck1.y = SUN_CHECK_REACH * (sc > 0 ? sc : 1);
    r.compute(this.sunCheckC, [(SUN_CHECK_N * SUN_CHECK_N) / 64, 1, 1]);
    // (With `twin`: the bake's depths read back in the same turn, before any frame moves them, and the frame's numbers kept.)
    const halfOf = (raw: Any, count: number): Float32Array => {
      const h = new Uint16Array(raw.buffer, raw.byteOffset, count);
      const out = new Float32Array(count);
      for (let i = 0; i < count; i++) out[i] = THREE.DataUtils.fromHalfFloat(h[i]);
      return out;
    };
    const kept = o.twin === true ? [SUN_U.cs0, SUN_U.cs1, BAKE_U.bk0, BAKE_U.bk1, BAKE_U.bk2, BAKE_U.bk3].map((x) => x.clone()) : null;
    const checkRead = r.backend.copyTextureToBuffer(sunCheckPictureOf(), 0, 0, SUN_CHECK_N, SUN_CHECK_N, 0);
    const bakeReads = kept && BAKE_PICTURES.depths ? Array.from({ length: BAKE_R.depth }, (_, k) => r.backend.copyTextureToBuffer(BAKE_PICTURES.depths, 0, 0, BAKE_N, BAKE_N, k)) : [];
    const v = halfOf(await checkRead, SUN_CHECK_N * SUN_CHECK_N * 4);
    const out: Record<string, unknown> = { n: SUN_CHECK_N, spacing: ck.x, y: ck.y, steps: ck.z, foot: ck.w, camera: [SUN_IN[0], SUN_IN[1], SUN_IN[2]], light: [SUN_IN[6], SUN_IN[7], SUN_IN[8]], span: [span[0], span[1]], bakeWhole: SUN_IN[9] > 0.5, values: v };
    if (kept) out.twin = await sunTwinAgainst(v, ck.x, ck.y, kept, await Promise.all(bakeReads), halfOf);
    return out;
  }

  /** Step 6: whether a pair's start is queued (`followReads`), and the one callback that starts it (made once, nothing a frame). */
  private readsQueued = false;
  private readonly startReadsLater = (): void => {
    this.readsQueued = false;
    this.startReads();
  };

  /** Step 6: the pair for the light reads the dials ask for, built and compiled off the frame; answers its landing, or null. */
  private startReads(): Promise<void> | null {
    if (this.readsNext) return this.readsNext.done;
    const want = lightReadsOf(CLOUD_TUNE.lightCone);
    const wantCeil = MARCH_ASK.ceiling;
    const wantBake = bakeWantOf();
    if (!this.landed || (want === this.reads && wantCeil === this.ceil && wantBake === this.bakeKey) || !this.noise || !this.rn || !CLOUD_FACE.face) return null;
    const r = this.renderer;
    const reversed = r.reversedDepthBuffer === true;
    const depth = this.sceneTarget.depthTexture as THREE.Texture;
    const mv = wantCeil ? MARCH_CEILING : MARCH_PLAIN;
    const jobs: Promise<unknown>[] = [];
    // Row 24a: only the pairs that change are built (the bake moved alone keeps today's pair, and the other way round).
    const plainSame = want === this.reads && wantCeil === this.ceil && this.marchG !== null && this.marchOff !== null;
    const on = plainSame ? this.marchG! : marchGraph(CLOUD_U, { depth, reversed, noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn }, true, want, mv);
    const off = plainSame ? this.marchOff! : marchGraph(CLOUD_U, { depth, reversed, noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn }, false, want, mv);
    // (A bake program takes its live steps from the bake's number alone: the tier's light reads build nothing of it.)
    const bakeSame = wantBake === this.bakeKey && (wantBake === 0 || this.bakeG !== null);
    let bon: ChainGraph | null = bakeSame ? this.bakeG : null;
    let boff: ChainGraph | null = bakeSame ? this.bakeOff : null;
    if (!bakeSame && wantBake > 0) {
      const bs = { depth, reversed, noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn, bake: BAKE_PICTURES.depths };
      bon = marchGraph(CLOUD_U, bs, true, want, bakeVariantOf(wantBake));
      boff = marchGraph(CLOUD_U, bs, false, want, bakeVariantOf(wantBake));
      jobs.push(this.bakeComputesReady());
    }
    const prev = r.getRenderTarget();
    try {
      if (!plainSame) {
        for (const [into, g] of [[this.quarter, on], [this.whole, on], [this.quarter, off], [this.whole, off]] as const) {
          r.setRenderTarget(into);
          jobs.push(Promise.resolve(withTargetDepth(r, () => r.compileAsync(g.mesh, FX_CAMERA))).catch(() => {}));
        }
      }
      if (!bakeSame && bon && boff) jobs.push(...this.compileBakePair(bon, boff));
    } finally {
      r.setRenderTarget(prev);
    }
    // Row 24a's item 7: the calm twins made again with either pair (none beside the ceiling's), here outside the frame already.
    const twinsSame = plainSame && bakeSame && (wantCeil || this.calmG !== null);
    let con: ChainGraph | null = twinsSame ? this.calmG : null;
    let coff: ChainGraph | null = twinsSame ? this.calmOff : null;
    let bcon: ChainGraph | null = twinsSame ? this.bakeCalmG : null;
    let bcoff: ChainGraph | null = twinsSame ? this.bakeCalmOff : null;
    if (!twinsSame && !wantCeil) {
      const t = this.calmTwinsOf(want, mv, wantBake);
      con = t.on;
      coff = t.off;
      bcon = t.bon;
      bcoff = t.boff;
      jobs.push(...t.jobs);
    }
    CLOUD_MARCH_STATS.compiles++;
    const made = { reads: want, ceil: wantCeil, bake: wantBake, on, off, bon, boff, con, coff, bcon, bcoff, landed: false, done: Promise.resolve() };
    made.done = Promise.all(jobs).then(() => {
      made.landed = true;
      censusNow(this.renderer);
    });
    this.readsNext = made;
    return made.done;
  }

  /**
   * Row 24a's item 7: the calm twins (`MarchVariant.calm`) of today's pair at `reads` and variant `mv`, and of the bake's pair where `bake`
   * names one, made and their compiles asked against both targets (the target put back). Called outside the frame alone (a timer).
   */
  private calmTwinsOf(reads: number, mv: MarchVariant, bake: number): { on: ChainGraph; off: ChainGraph; bon: ChainGraph | null; boff: ChainGraph | null; jobs: Promise<unknown>[] } {
    const r = this.renderer;
    const reversed = r.reversedDepthBuffer === true;
    const depth = this.sceneTarget.depthTexture as THREE.Texture;
    const s = { depth, reversed, noise: this.noise!, face: CLOUD_FACE.face!, recipe: this.rn! };
    const on = marchGraph(CLOUD_U, s, true, reads, calmOf(mv));
    const off = marchGraph(CLOUD_U, s, false, reads, calmOf(mv));
    const bs = { ...s, bake: BAKE_PICTURES.depths };
    const bon = bake > 0 ? marchGraph(CLOUD_U, bs, true, reads, calmOf(bakeVariantOf(bake))) : null;
    const boff = bake > 0 ? marchGraph(CLOUD_U, bs, false, reads, calmOf(bakeVariantOf(bake))) : null;
    const prev = r.getRenderTarget();
    const jobs: Promise<unknown>[] = [];
    try {
      jobs.push(...this.compileBakePair(on, off));
      if (bon && boff) jobs.push(...this.compileBakePair(bon, boff));
    } finally {
      r.setRenderTarget(prev);
    }
    return { on, off, bon, boff, jobs };
  }

  /**
   * Step 6: the march's programs at the light reads the dials ask for, built and landed (the tier's curtain waits it out; a frame
   * then swaps them in); at once where they stand already or the clouds are not built.
   */
  readsReady(): Promise<void> {
    return this.startReads() ?? Promise.resolve();
  }

  /**
   * His noise baked again at the dilation now, the work a curtain runs (`recipeAsk`, a moved dilation): the graphs built first (his
   * noise is made with them), then the bake. Asked again while it runs, it answers the same work.
   */
  prepareRecipe(): Promise<void> {
    if (this.recipePrep) return this.recipePrep;
    const run = async (): Promise<void> => {
      const t0 = performance.now();
      this.build();
      if (this.building) await this.building;
      if (this.rn) await this.rn.bakeAll();
      RECIPE_STATS.prepareMs = performance.now() - t0;
    };
    this.recipePrep = run().finally(() => {
      this.recipePrep = null;
    });
    return this.recipePrep;
  }

  /** Whether his noise is whole at the dilation now (the cut draws only then). */
  recipeReady(): boolean {
    return this.rn !== null && this.rn.baked;
  }

  /** Whether a bake of his noise behind a curtain is under way on this pass. */
  get recipePreparing(): boolean {
    return this.recipePrep !== null;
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
    // The one model: his noise too, behind the screen at an arrival, else a slab a frame (the clouds turned on in play, or a moved
    // dilation where no curtain runs its bake); nothing is drawn until it is whole at the dilation now. A moved dilation's curtain,
    // asked and not yet finished (`recipeAsk`: its screen paints first, then `prepareRecipe` bakes it whole), owns the bake: the
    // frames meanwhile bake nothing, or they ran the bake in play while the screen painted and the curtain's bake ran it again.
    const curtained = this.recipeCurtain || this.recipePrep !== null;
    if (curtained ? !this.rn!.baked : !this.rn!.bakeStep()) {
      CLOUD_DRAW.waiting = curtained ? 'his noise (baked again behind the loading screen)' : 'his noise (a slab a frame)';
      return false;
    }
    if (!CLOUD_FACE.ready()) {
      CLOUD_DRAW.waiting = "the map's pipelines";
      return false;
    }
    CLOUD_DRAW.waiting = '';
    return true;
  }

  /** Whether a curtain has been asked to bake his noise again on this pass and has not finished (no slab-a-frame bake meanwhile). */
  recipeCurtain = false;

  /** The bakes whole behind a loading screen (the world's arrival, with the switch on), ours' noise and his: answers once they are. */
  async bakeBehindScreen(): Promise<void> {
    if (!CLOUD_DRAW.want) return;
    this.build();
    if (this.building) await this.building;
    if (this.noise) await this.noise.bakeAll();
    if (this.rn) await this.rn.bakeAll();
    // (C1.1: the noises' computes landed too: counted, and a failed one stands the clouds down.)
    censusNow(this.renderer);
  }

  /**
   * The clouds' consolidation, C1.1: a census's rows read for the march's own count (`bakeFits`) and for any of the clouds' programs
   * the card refused (three's pipeline state, never the warm-up's timer): then the clouds stand down with one console line saying which
   * and why, and nothing is retried (`CLOUD_GUARD.why`; `enabled` answers no from then on, the report says it).
   */
  private guardRows(rows: CensusRow[]): void {
    countMarch(rows);
    if (CLOUD_GUARD.why !== null) return;
    const bad = cloudFailures(rows);
    if (bad.length === 0) return;
    // (The stage that says why: one at or over a limit first, else a fragment's or a compute's; a refused pipeline marks both its stages.)
    const pick = bad.find((r) => r.at.length > 0) ?? bad.find((r) => r.stage !== 'vertex') ?? bad[0];
    const more = bad.filter((r) => r.stage !== 'vertex').length - 1;
    CLOUD_GUARD.why = `a program of theirs failed on this card: ${rowWords(pick, deviceLimitsOf(this.renderer))}${more > 0 ? ` (and ${more} more of their programs)` : ''}`;
    console.error(`[clouds] stood down, ${CLOUD_GUARD.why}; nothing is retried, and the sky is drawn without them until a reload`);
  }

  enabled(ctx: FxFrameContext): boolean {
    CLOUD_DRAW.ready = this.progress();
    if (CLOUD_GUARD.why !== null) {
      // (C1.1: stood down, a program of theirs failed on the card.)
      this.drewLast = false;
      CLOUD_DRAW.drew = false;
      this.stoodAt = ctx.frame;
      return false;
    }
    // Under water is the camera really below the surface (cameraSubmerged, what anything that draws reads), never the safe
    // answer with its margin (cameraUnderwater, true in plain air near water: the march stood down over Mos Eisley's street).
    const draws = cloudsWouldDraw(ctx.space, ctx.cameraSubmerged, AIR.frame.on && AIR.tables !== null && AIR.tables.ready);
    if (!draws) {
      // Why, in words, only when the console asks (`reason`): a word made each frame is a string made each frame.
      this.drewLast = false;
      CLOUD_DRAW.drew = false;
      // (C1.6(a): a gap the clouds stood down in is never kept by the bake.)
      this.stoodAt = ctx.frame;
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
    // The shape proof: the density's dials (allocating nothing).
    writeProfileDials(u);
    // Through a kept record (`EVOLVE_IN`): the shared seconds always hold a fraction, and handed across the call they were a
    // number made every frame.
    EVOLVE_IN[0] = CLOUD_FEED.seconds;
    EVOLVE_IN[1] = AIR.frame.sunDir.y;
    writeEvolveKept(u);
    // Pass 3, W2b part C: the map's base channel's scale, as the run packed the map this frame.
    u.t11.x = CLOUD_FEED.baseScale;
    this.frameNo++;
    // A golden-ratio walk of the jitter's phase, frame by frame (the edge smoothing gathers it), for the samples nearer than
    // the hold's distance (`PROFILE_LOOK.holdFrom`); past it the march takes each pixel's own fraction with no phase (the static
    // wave, part 1).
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
    // The one model: the cut's numbers (allocating nothing).
    writeRecipeFrame(cam);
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
    // Step 6b: the clouds give way under load (`cloudDyn.ts`): the controller's frame, its lever the raised budget on foot, which the
    // flight flip's `writeWayInto` below writes.
    const TT = CLOUD_TUNE;
    // (C1.5: in flight too on its switch, and down to its floor; `giveWayActs`.)
    dynStep(DYN_STATE, giveWayActs(flying, cut), TT.raisedSteps, TT.raisedStepsHorizon, dynFloorOf(TT.steps), dynFloorOf(TT.stepsHorizon));
    if (flying && !CLOUD_FLIGHT.on) CLOUD_REUSE_STATS.flightEntered++;
    CLOUD_FLIGHT.on = flying;
    // The flight flip (4 December): the budget and the skip by flight mode, on this very frame.
    writeWayInto(u, flying);
    // Step 2's part A: each of these is a sampling length, the clouds' one scale times its own (`writeDials`' rule; "everywhere",
    // `CLOUD_FINE_ALL`, stays everywhere).
    const sc = CLOUD_SCALE[0];
    // The fine surface step's reach: its own in flight mode, where every ray is marched each frame (`surfaceFlight`).
    u.t6.z = sc * (flying ? CLOUD_TUNE.surfaceFlight : CLOUD_TUNE.surfaceReach);
    // Pass 3, W2b: and the edge search's (`searchFlight`), for the same reason.
    u.t10.z = sc * (flying ? CLOUD_TUNE.searchFlight : CLOUD_TUNE.searchReach);
    // The static wave: and the fine walk's (`cloudStepFlight` in flight; on foot the march's whole reach).
    u.t15.z = flying ? sc * CLOUD_TUNE.cloudStepFlight : CLOUD_FINE_ALL;
    // And the longest stride over clear map: short on foot, where the jitter is held and a long stride would step over a small
    // heap at the same pixels every frame; flight mode's own, where every ray is marched each frame and the budget is tight.
    u.t12.y = sc * (flying ? CLOUD_TUNE.clearMostFlight : CLOUD_TUNE.clearMost);
    const whole = flying || CLOUD_TUNE.reuse < 0.5;
    this.wholeNow = whole;
    const missed = ctx.frame !== this.lastFrame + 1;
    this.lastFrame = ctx.frame;
    const moved = F.version !== this.layersVersion;
    this.layersVersion = F.version;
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
    ru.z = reset ? 1 : 0;
    // The static wave: the history is moved back by the clouds' drift over the shared clock's own advance this frame, not the
    // frame's seconds, so a held clock (the bench's pin, a paused weather) moves no history: with the drift's wind and the frame's
    // seconds, a cloud standing still was reprojected as if it drifted, and a far tile then kept on its history for sixteen frames
    // (the far fill-in, since removed) slid half a pixel before each refresh (V4's heaps flickered 6 levels at the 99th). Within a
    // second (a larger jump is no frame's).
    const adv = F.seconds - this.secs[0];
    this.secs[0] = F.seconds;
    // Step 2's part A: the trace's drift is each layer's cloud-space wind (the stack's s3.zw, which the lean reads as the wind's
    // strength); the clouds move in the world at the scale times it, so the history moves by the advance times the scale (the one
    // number the resolve and the motion multiply that drift by).
    ru.w = (adv > 0 && adv < 1 ? adv : 0) * sc;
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
  }

  /**
   * Step 6b (his Mac at Ultra, where Metal's watchdog ended a frame's work and the device with it): the march drawn into `into` in
   * `bands` bands of rows, each its own render and so its own submission to the card, so no single submission holds the whole march.
   * Each band is scissored to its rows (the bounds even, so no 2 by 2 quad straddles two), the target cleared as the one render clears it
   * by the first alone (a clear is the whole target's, whatever the scissor), the others drawing over what stands. Every pixel's ray is
   * its own, so the picture is the one render's to the bit (the probe below holds it on the card). One band: the one render, as it was.
   * Allocates nothing.
   */
  private marchInBands(r: Any, into: Any, mesh: Any, bands: number): void {
    if (bands <= 1) {
      r.render(mesh, FX_CAMERA);
      return;
    }
    const auto = r.autoClear;
    const w = into.width;
    const h = into.height;
    into.scissorTest = true;
    // (The clouds' consolidation, C1.2: the clear and the scissor put back whatever a band's render throws, as the specks', the air's and
    // the water's passes do, so a frame that fails leaves no later pass drawing into a scissored target without its clear.)
    try {
      for (let b = 0; b < bands; b++) {
        const y0 = b === 0 ? 0 : Math.floor((h * b) / bands / 2) * 2;
        const y1 = b + 1 === bands ? h : Math.floor((h * (b + 1)) / bands / 2) * 2;
        into.scissor.set(0, y0, w, y1 - y0);
        if (b === 1) r.autoClear = false;
        r.render(mesh, FX_CAMERA);
      }
    } finally {
      r.autoClear = auto;
      into.scissorTest = false;
      into.scissor.set(0, 0, w, h);
    }
    CLOUD_MARCH_STATS.bandFrames++;
  }

  /**
   * Step 6b's probe (`__debug.clouds.bands(n)`, asked by `probeBandsNext`): on the next frame the march drawn whole in one render and
   * each texel of both its targets read back, then in `n` bands and read back again, the frame going on with the second; answers
   * whether every texel is the same to the bit. Debugging's alone: its readbacks are made only when asked.
   */
  private probe: { bands: number; done: (out: Record<string, unknown>) => void } | null = null;
  /** Step 6b: the clouds' card time's timer (made at its first use), whether its span is open, and its answer's two kept handlers. */
  private cardTimer: Any = null;
  private cardOn = false;
  private readonly cardAnswer = (a: number | { delta: number } | null): void => dynCard(DYN_STATE, timerMs(a));
  private readonly cardLost = (): void => {};
  probeBandsNext(bands: number): Promise<Record<string, unknown>> {
    return new Promise((done) => {
      this.probe = { bands: bandsOf(bands), done };
    });
  }

  /**
   * Row 24a's program probe (`__debug.clouds({ programs: { a, b } })`, debugging's alone): two march programs, each a jump, a count of
   * light reads and a variant (`MarchVariant`), built and compiled off the frame against both targets when asked (the only programs
   * it builds, never in a frame the player did not ask for), then on the next frame each drawn into both the quarter and the whole
   * trace at that frame's numbers and read back, every byte compared; the frame then draws its own program over them as ever.
   */
  private pprobe: { a: ChainGraph; b: ChainGraph; ready: boolean; keep: boolean; done: (out: Record<string, unknown>) => void; spec: { a: MarchProgramSpec; b: MarchProgramSpec } } | null = null;
  probeProgramsNext(a: MarchProgramSpec, b: MarchProgramSpec, keep = false): Promise<Record<string, unknown>> {
    if (!this.landed || !this.noise || !this.rn || !CLOUD_FACE.face) return Promise.resolve({ programs: 'the march has not landed' });
    const r = this.renderer;
    const reversed = r.reversedDepthBuffer === true;
    const depth = this.sceneTarget.depthTexture as THREE.Texture;
    const make = (p: MarchProgramSpec): ChainGraph => marchGraph(CLOUD_U, { depth, reversed, noise: this.noise!, face: CLOUD_FACE.face!, recipe: this.rn!, bake: p.variant.bake > 0 ? BAKE_PICTURES.depths : undefined }, p.jump, p.reads, p.variant);
    const ga = make(a);
    const gb = make(b);
    const jobs: Promise<unknown>[] = [];
    const prev = r.getRenderTarget();
    try {
      for (const [into, g] of [[this.quarter, ga], [this.whole, ga], [this.quarter, gb], [this.whole, gb]] as const) {
        r.setRenderTarget(into);
        jobs.push(Promise.resolve(withTargetDepth(r, () => r.compileAsync(g.mesh, FX_CAMERA))).catch(() => {}));
      }
    } finally {
      r.setRenderTarget(prev);
    }
    return new Promise((done) => {
      const p = { a: ga, b: gb, ready: false, keep, done, spec: { a, b } };
      this.pprobe = p;
      void Promise.all(jobs).then(() => {
        p.ready = true;
        censusNow(this.renderer);
      });
    });
  }
  private probePrograms(r: Any, frameInto: Any): void {
    const p = this.pprobe!;
    this.pprobe = null;
    const reads: Promise<ArrayBufferView>[][] = [];
    const sizes: number[][] = [];
    const targets = [frameInto, frameInto === this.quarter ? this.whole : this.quarter];
    const spec = p.spec;
    for (const into of targets) {
      for (const g of [p.a, p.b]) {
        r.setRenderTarget(into);
        // (The clouds' consolidation, C3.1: a side drawn with `edgeSearch` of its own has the edge search's uniform written for its draw
        // alone, put back after, so a view can be shown to run the search within one frame's numbers; put back too if the draw throws.)
        const es = (g === p.a ? spec.a : spec.b).edgeSearch;
        const kept = CLOUD_U.t7.z;
        if (es !== undefined) CLOUD_U.t7.z = es;
        try {
          r.render(g.mesh, FX_CAMERA);
        } finally {
          CLOUD_U.t7.z = kept;
        }
        const out: Promise<ArrayBufferView>[] = [];
        for (let i = 0; i < into.textures.length; i++) out.push(r.readRenderTargetPixelsAsync(into, 0, 0, into.width, into.height, i));
        reads.push(out);
      }
      sizes.push([into.width, into.height]);
    }
    r.setRenderTarget(frameInto);
    void Promise.all(reads.map((x) => Promise.all(x))).then(
      (got) => {
        const per: Record<string, unknown>[] = [];
        let all = 0;
        for (let t = 0; t < 2; t++) {
          const A = got[t * 2];
          const B = got[t * 2 + 1];
          let differ = 0;
          let bytes = 0;
          let worst = 0;
          for (let i = 0; i < A.length; i++) {
            const x = new Uint8Array(A[i].buffer, A[i].byteOffset, A[i].byteLength);
            const y = new Uint8Array(B[i].buffer, B[i].byteOffset, B[i].byteLength);
            bytes += x.length;
            if (x.length !== y.length) differ += Math.max(x.length, y.length);
            else for (let k = 0; k < x.length; k++) if (x[k] !== y[k]) differ++;
            // The largest difference of the light's alpha (what gets through), read as half floats.
            if (i === 0 && x.length === y.length) {
              const hx = new Uint16Array(A[i].buffer, A[i].byteOffset, A[i].byteLength >> 1);
              const hy = new Uint16Array(B[i].buffer, B[i].byteOffset, B[i].byteLength >> 1);
              for (let k = 3; k < hx.length; k += 4) {
                const d = Math.abs(THREE.DataUtils.fromHalfFloat(hx[k]) - THREE.DataUtils.fromHalfFloat(hy[k]));
                if (d > worst) worst = d;
              }
            }
          }
          all += differ;
          per.push({ target: t === 0 ? 'the frame\'s' : 'the other', size: sizes[t], bytes, bytesDiffering: differ, worstThrough: worst });
        }
        // (Kept where asked, so their programs can be read off the renderer's cache afterwards: `keep: true`.)
        if (!p.keep) {
          p.a.material.dispose();
          p.b.material.dispose();
        }
        p.done({ programs: p.spec, targets: per, same: all === 0 });
      },
      (err) => p.done({ programs: p.spec, error: String(err) }),
    );
  }
  private probeBands(r: Any, into: Any, mesh: Any): void {
    const p = this.probe!;
    this.probe = null;
    const w = into.width;
    const h = into.height;
    const n = into.textures.length;
    const read = (): Promise<ArrayBufferView>[] => {
      const out: Promise<ArrayBufferView>[] = [];
      for (let i = 0; i < n; i++) out.push(r.readRenderTargetPixelsAsync(into, 0, 0, w, h, i));
      return out;
    };
    this.marchInBands(r, into, mesh, 1);
    const one = read();
    this.marchInBands(r, into, mesh, p.bands);
    const many = read();
    void Promise.all([Promise.all(one), Promise.all(many)]).then(
      ([a, b]) => {
        let differ = 0;
        let texels = 0;
        for (let i = 0; i < n; i++) {
          const x = new Uint8Array(a[i].buffer, a[i].byteOffset, a[i].byteLength);
          const y = new Uint8Array(b[i].buffer, b[i].byteOffset, b[i].byteLength);
          texels += x.length;
          if (x.length !== y.length) differ += Math.max(x.length, y.length);
          else for (let k = 0; k < x.length; k++) if (x[k] !== y[k]) differ++;
        }
        p.done({ bands: p.bands, size: [w, h], targets: n, bytes: texels, bytesDiffering: differ, same: differ === 0 });
      },
      (err) => p.done({ bands: p.bands, error: String(err) }),
    );
  }

  render(ctx: FxFrameContext, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget | null): boolean {
    // Step 6: the march's pair at the tier's light reads, swapped in once a pair built for them has landed.
    if (this.readsNext !== null || this.landed) this.followReads();
    if (output === null || !this.marchG || !this.marchOff || !this.compG || !this.resolveG || !this.motionG) return false;
    const r = ctx.renderer as Any;
    const u = CLOUD_U;
    const R = CLOUD_RU;
    if (u.p1.z !== input.width || u.p1.w !== input.height) {
      u.p1.z = input.width;
      u.p1.w = input.height;
    }
    const whole = this.wholeNow;
    this.sizeTrace(whole);
    // Step 6b: the clouds' own card time for the controller (`cloudDyn.ts`): one span of three's GPUTimer from the map's computes to the
    // clouds' last pass, on the frames the controller asks for it (`timeCard`: one in `cardEvery`, on foot, sampling, where the card's
    // clock is trusted and it is on). Three gives every pass the span holds its timestamp writes and reads them back, making its records
    // on a frame it times (the timer's, an array a pass, a map, the readback and its promises: 2.8 KB a frame timed every frame, step 6b's
    // check and fixes), so it times one frame in eight and none in flight, held, or with the controller off.
    if (this.cardOn) {
      // (A span a frame that never reached its end left open: closed first, its answer still the clouds' alone.)
      this.cardOn = false;
      this.cardTimer.end().then(this.cardAnswer, this.cardLost);
    }
    if (DYN_STATE.timeCard) {
      this.cardTimer ??= new GPU_TIMER(r);
      this.cardTimer.begin();
      this.cardOn = true;
    }
    // The map rewritten for this camera first (the map's maker's frame), then the march, then the resolve, the composite and
    // the clouds' motion.
    CLOUD_FACE.frame?.(ctx.camera);
    // Row 24a's item 3: the light bake's share of its grids this frame, after the map is rewritten for this camera (its densities read the
    // map), within the clouds' card time; its program drawn only while the grids are whole.
    this.bakeValid = this.bakeKey > 0 && this.bakeStep(ctx);
    // Row 24a's item 8 and its close: the clouds' shadow's frame after the bake's (drawn from the bake where its grids are whole, the
    // client's tile given way to it), nothing dispatched.
    this.sunStep(ctx);
    // C2.4: the ray's light values for this frame, before any march program reads them (the air's tables and the march's uniforms
    // are this frame's by now).
    if (this.lightC !== null) r.compute(this.lightC, LIGHT_DISPATCH);
    let readL: THREE.Texture;
    let readD: THREE.Texture;
    // Pass 3, wave 2 (maker T): the march into the quarter (the fill-in) or into the whole trace (flight mode, the fill-in off).
    const into = whole ? this.whole : this.quarter;
    r.setRenderTarget(into);
    // The empty-air jump: its program only while its lane is on (the way the skip, the map's slots valid, the warp within the borders).
    const jumping = u.t10.x > 1.5;
    if (jumping) CLOUD_MARCH_STATS.jumpFrames++;
    const baking = this.bakeValid && this.bakeG !== null && this.bakeOff !== null;
    // Row 24a's item 7: the calm twin while no storm layer stands this frame (every egg nought: the same picture to the byte), built and
    // compiled with its pair.
    const calm = MARCH_ASK.calm && STORM_COUNT[0] < 0.5 && (baking ? this.bakeCalmG !== null && this.bakeCalmOff !== null : this.calmG !== null && this.calmOff !== null);
    this.calmLast = calm;
    const march = (
      calm ? (baking ? (jumping ? this.bakeCalmG! : this.bakeCalmOff!) : jumping ? this.calmG! : this.calmOff!) : baking ? (jumping ? this.bakeG! : this.bakeOff!) : jumping ? this.marchG : this.marchOff
    ).mesh;
    // Row 24a: the program probe's two programs drawn and read back first, where asked and built (debugging's alone).
    if (this.pprobe !== null && this.pprobe.ready) this.probePrograms(r, into);
    // Step 6b: the march in its bands (`marchBands`), each its own submission, only while the frame runs long (`dynBands`: each band costs
    // the slowest rays' wait again); the probe's check of them first where asked.
    if (this.probe !== null) this.probeBands(r, into, march);
    else this.marchInBands(r, into, march, dynBands(bandsOf(CLOUD_TUNE.marchBands)));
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
    // Step 6b: the clouds' card time's span closed (begun before the map's computes), its answer to the controller frames late.
    if (this.cardOn) {
      this.cardOn = false;
      this.cardTimer.end().then(this.cardAnswer, this.cardLost);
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
    // The noise baked whole while the warm-up's screen is up (its computes compiled first, off the frame), ours' and his.
    if ((this.noise && !this.noise.baked) || (this.rn && !this.rn.baked)) void this.bakeBehindScreen();
    const out: FxWarmItem[] = [];
    if (this.marchG) out.push({ material: this.marchG.material, object: this.marchG.mesh, where: 'target', into: this.quarter });
    if (this.marchG) out.push({ material: this.marchG.material, object: this.marchG.mesh, where: 'target', into: this.whole });
    // The empty-air jump: the march without it as well (the switch moved in play builds nothing).
    if (this.marchOff) out.push({ material: this.marchOff.material, object: this.marchOff.mesh, where: 'target', into: this.quarter });
    if (this.marchOff) out.push({ material: this.marchOff.material, object: this.marchOff.mesh, where: 'target', into: this.whole });
    // Row 24a's item 7: their calm twins (a storm coming or going builds nothing).
    for (const g of [this.calmG, this.calmOff]) {
      if (g) out.push({ material: g.material, object: g.mesh, where: 'target', into: this.quarter });
      if (g) out.push({ material: g.material, object: g.mesh, where: 'target', into: this.whole });
    }
    if (this.resolveG) out.push({ material: this.resolveG.material, object: this.resolveG.mesh, where: 'target', into: this.hist[0] });
    if (this.motionG) out.push({ material: this.motionG.material, object: this.motionG.mesh, where: 'target' });
    if (this.compG) out.push({ material: this.compG.material, object: this.compG.mesh, where: 'target' });
    return out;
  }

  /** What `__debug.clouds()` says of the march. */
  report(): Record<string, unknown> {
    return {
      drewLast: this.drewLast,
      // (C1.1: why the clouds stood down, a program of theirs refused by the card; null while they stand.)
      stoodDown: CLOUD_GUARD.why,
      whyNot: this.drewLast ? null : CLOUD_GUARD.why !== null ? `stood down: ${CLOUD_GUARD.why}` : cloudsWhyNot(false, false, AIR.frame.on && AIR.tables !== null && AIR.tables.ready),
      trace: [this.hist[0].width, this.hist[0].height],
      // Pass 3, wave 2 (maker T): the fill-in, flight mode and the tier's steps.
      reuse: {
        // The fixer: with the fill-in off the whole trace is marched at the trace's own size even in flight (`sizeTrace`).
        mode: this.wholeNow ? (CLOUD_FLIGHT.on && CLOUD_TUNE.reuse >= 0.5 ? 'flight: the whole trace each frame at its smaller size' : 'every pixel each frame (the fill-in off)') : 'the fill-in: a quarter a frame',
        quarter: [this.quarter.width, this.quarter.height],
        whole: [this.whole.width, this.whole.height],
        flight: { on: CLOUD_FLIGHT.on, ship: CLOUD_FLIGHT.ship, climb: +this.flight.vy.toFixed(1) },
        tier: CLOUD_TIER.name,
        // Step 6b: the march's bands a frame (each its own submission) at this tier, drawn only while the frame runs long (`give.bands`).
        bands: bandsOf(CLOUD_TUNE.marchBands),
        bandFrames: CLOUD_MARCH_STATS.bandFrames,
        reach: +CLOUD_U.t1.y.toFixed(0),
        ...CLOUD_REUSE_STATS,
      },
      graphs: { march: this.marchG !== null, composite: this.compG !== null, resolve: this.resolveG !== null, motion: this.motionG !== null, landed: this.landed },
      // Row 24a's item 2: whether the pair drawn is the ceiling's (debugging's; it asks for no bake while it is).
      ceiling: this.ceil,
      // Row 24a's item 7: the calm twins (no storm anvil's code): built, asked, and whether the last frame drew one.
      calm: { built: this.calmG !== null && this.calmOff !== null, asked: MARCH_ASK.calm, drawing: this.calmLast, stormLayers: STORM_COUNT[0] },
      // (Item 7: the storm light gate, in every program but the calm twin: its reach in metres and the proof's two mutations.)
      gate: { reach: Math.round(STORM_GATE[0]), short: STORM_GATE[1], anvil: STORM_GATE[2] === 1 },
      // Row 24a's item 3: the light bake: what the dials ask, what is built and drawn, its cadence and its card memory.
      bake: {
        asked: bakeWantOf(),
        fits: bakeFits(),
        program: this.bakeKey,
        liveSteps: bakeVariantOf(this.bakeKey).bake,
        long: (this.bakeKey & 1) === 1 && this.bakeKey < BAKE_VARIANTS_PLAIN,
        // (Row 24a's item 0: the light probe drawn in the bake's place, debugging's alone.)
        probe: this.bakeKey > BAKE_VARIANTS_PLAIN ? LIGHT_PROBES[this.bakeKey - BAKE_VARIANTS_PLAIN - 1] : null,
        computes: this.bakeC ? (this.bakeC.landed ? 'landed' : 'compiling') : 'not made',
        whole: this.bakeValid,
        drawing: this.bakeValid && this.bakeG !== null,
        sweep: +BAKE_OUT[5].toFixed(3),
        // (The grids' upward stretch: 1, or more where the stack's top stands over the grids' 13 km above their floor.)
        stretch: BAKE_IN[14] > 1 ? +BAKE_IN[14].toFixed(4) : 1,
        floor: BAKE_IN[5] === BAKE_IN[5] ? Math.round(BAKE_IN[5]) : null,
        ...BAKE_STATS,
        // (Row 24a's close: the last loading screen's wait for the grids whole, and the screens that waited.)
        screenWait: { ms: Math.round(BAKE_QUICK.waitMs), frames: BAKE_QUICK.waitFrames, waits: BAKE_QUICK.waits },
      },
      noise: this.noise ? this.noise.report() : 'not made (the switch has not been on)',
      // The one model: his noise (the cut's), whether it is whole, and a bake of it again behind a curtain.
      recipe: {
        ready: this.recipeReady(),
        preparing: this.recipePrep !== null,
        curtain: this.recipeCurtain,
        noise: recipeNoiseNow()?.report() ?? 'not made (made with the clouds\' graphs)',
        ...RECIPE_STATS,
      },
      ...CLOUD_MARCH_STATS,
    };
  }

  dispose(): void {
    this.marchG?.material.dispose();
    this.marchOff?.material.dispose();
    if (this.readsNext && this.readsNext.on !== this.marchG) this.readsNext.on.material.dispose();
    if (this.readsNext && this.readsNext.off !== this.marchOff) this.readsNext.off.material.dispose();
    if (this.readsNext && this.readsNext.bon !== this.bakeG) this.readsNext.bon?.material.dispose();
    if (this.readsNext && this.readsNext.boff !== this.bakeOff) this.readsNext.boff?.material.dispose();
    this.bakeG?.material.dispose();
    this.bakeOff?.material.dispose();
    // (Row 24a's item 7: the calm twins and any waiting.)
    const n = this.readsNext;
    for (const [g, w] of [[this.calmG, n?.con], [this.calmOff, n?.coff], [this.bakeCalmG, n?.bcon], [this.bakeCalmOff, n?.bcoff]] as const) {
      g?.material.dispose();
      if (w && w !== g) w.material.dispose();
    }
    this.bakeC?.dispose();
    this.lightC?.dispose?.();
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
    // (C1.1: a pass let go is no longer reached by later censuses, nor kept by them.)
    dropCloudCheck(this.guardCheck);
  }
}

const NO_NEEDS: readonly FxProductId[] = [];

/**
 * Step 6b's check of the march's bands (`__debug.clouds({ bands: n })`): the next frame's march drawn in one render and in `n` bands,
 * both read back, every texel compared to the bit. Answers once the frame has drawn (an answer in words where no march draws).
 */
export function cloudBandsProbe(n: number): Promise<Record<string, unknown>> | Record<string, unknown> {
  const p = cloudPassNow();
  if (!p || !CLOUD_DRAW.want) return { bands: "no march draws now: turn the clouds on ({ on: true }) with Effects on" };
  return p.probeBandsNext(n);
}

/** Row 24a's program probe: a march program as the probe names it (a jump, a count of light reads, a variant). */
export interface MarchProgramSpec {
  jump: boolean;
  reads: number;
  variant: MarchVariant;
  /** The clouds' consolidation, C3.1 (debugging's): the edge search's halvings this side is drawn with (its uniform alone, put back after); absent, the frame's. */
  edgeSearch?: number;
}

/**
 * Row 24a's program probe (`__debug.clouds({ programs: { a: {...}, b: {...} } })`): two march programs drawn at one frame's numbers
 * into both targets and read back, every byte compared. Each side names `jump` (true), `reads` (the tier's) and the variant's fields
 * (`arrays`, 'one' the game's, 'six' the build before's; `ceiling`). Debugging's alone: it builds the two it is asked for. A field
 * it does not know, or a value no program is built with, is refused in words before anything is built: the march's graph reads any
 * `arrays` but 'six' as 'one', so an unchecked mistyped value would hold the game's program to itself and answer the same.
 */
export function cloudProgramsProbe(o: Record<string, unknown>): Promise<Record<string, unknown>> | Record<string, unknown> {
  const spec = (x: unknown, side: string): MarchProgramSpec | string => {
    if (x !== undefined && (x === null || typeof x !== 'object')) return `${side}: an object of { jump, reads, arrays, ceiling, bake, long, calm, ungated, before, edgeSearch }, or nothing for the game's`;
    const s = (x ?? {}) as Record<string, unknown>;
    for (const k of Object.keys(s)) if (k !== 'jump' && k !== 'reads' && k !== 'arrays' && k !== 'ceiling' && k !== 'bake' && k !== 'long' && k !== 'calm' && k !== 'ungated' && k !== 'before' && k !== 'edgeSearch') return `${side}.${k}: no such field (jump, reads, arrays, ceiling, bake, long, calm, ungated, before, edgeSearch)`;
    // (C3.1: the edge search's halvings this side is drawn with, a whole number 0 to `EDGE_SEARCH_MOST`, as the dial's writer floors it.)
    if (s.edgeSearch !== undefined && !(Number.isInteger(s.edgeSearch) && (s.edgeSearch as number) >= 0 && (s.edgeSearch as number) <= EDGE_SEARCH_MOST)) return `${side}.edgeSearch: a whole number of halvings 0 to ${EDGE_SEARCH_MOST}, not ${JSON.stringify(s.edgeSearch)}`;
    // (Waves C2 and C3: the program as C1's tip built it, wholly (`true`) or in the parts named.)
    const parts = Object.keys(MARCH_BEFORE) as (keyof typeof MARCH_BEFORE)[];
    let before = 0;
    if (s.before === true) before = MARCH_BEFORE_ALL;
    else if (Array.isArray(s.before) && s.before.every((p) => (parts as unknown[]).includes(p))) for (const p of s.before as (keyof typeof MARCH_BEFORE)[]) before |= MARCH_BEFORE[p];
    else if (s.before !== undefined && s.before !== false) return `${side}.before: true (C1's tip's program in every part waves C2 and C3 trim) or a list of the parts (${parts.join(', ')}), not ${JSON.stringify(s.before)}`;
    if (s.calm !== undefined && typeof s.calm !== 'boolean') return `${side}.calm: true (the calm program, no storm anvil's code) or false, not ${JSON.stringify(s.calm)}`;
    // (Row 24a's item 7: the storm program without the storm light gate, the program the gate stands for.)
    if (s.ungated !== undefined && typeof s.ungated !== 'boolean') return `${side}.ungated: true (the storm program without the storm light gate) or false, not ${JSON.stringify(s.ungated)}`;
    if (s.arrays !== undefined && s.arrays !== 'one' && s.arrays !== 'six') return `${side}.arrays: 'one' (the game's one uniform array) or 'six' (the build before's six), not ${JSON.stringify(s.arrays)}`;
    if (s.ceiling !== undefined && typeof s.ceiling !== 'boolean') return `${side}.ceiling: true or false, not ${JSON.stringify(s.ceiling)}`;
    if (s.jump !== undefined && typeof s.jump !== 'boolean') return `${side}.jump: true or false, not ${JSON.stringify(s.jump)}`;
    if (s.reads !== undefined && !Number.isFinite(s.reads)) return `${side}.reads: a number of light reads, not ${JSON.stringify(s.reads)}`;
    // Row 24a's item 3: the bake's program, its live steps (0 none, 1 to 3) and the long shadows (with a bake alone).
    if (s.bake !== undefined && s.bake !== 0 && s.bake !== 1 && s.bake !== 2 && s.bake !== 3) return `${side}.bake: 0 (no bake) or its live steps 1, 2 or 3, not ${JSON.stringify(s.bake)}`;
    if (s.long !== undefined && typeof s.long !== 'boolean') return `${side}.long: true or false, not ${JSON.stringify(s.long)}`;
    if (s.long === true && !(Number(s.bake) > 0)) return `${side}.long: the long shadows are read from the bake: name its live steps too`;
    if (Number(s.bake) > 0 && s.ceiling === true) return `${side}: the ceiling and the bake are two programs, not one`;
    if (Number(s.bake) > 0 && !bakeFits()) return `${side}.bake: this device does not draw the bake (no room for it: the march's ${MARCH_BINDINGS.tex} textures and ${MARCH_BINDINGS.smp} samplers and the bake's ${MARCH_BINDINGS.bakeTex} and ${MARCH_BINDINGS.bakeSmp}, against ${GPU_LIMITS.maxSampledTexturesPerShaderStage} and ${GPU_LIMITS.maxSamplersPerShaderStage} a stage)`;
    const variant: MarchVariant = { arrays: s.arrays === 'six' ? 'six' : MARCH_PLAIN.arrays, ceiling: s.ceiling === true, bake: Number(s.bake) > 0 ? Number(s.bake) : 0, long: s.long === true, calm: s.calm === true, ungated: s.ungated === true, before };
    const out: MarchProgramSpec = { jump: s.jump !== false, reads: Number.isFinite(s.reads) ? lightReadsOf(Number(s.reads)) : lightReadsOf(CLOUD_TUNE.lightCone), variant };
    if (s.edgeSearch !== undefined) out.edgeSearch = s.edgeSearch as number;
    return out;
  };
  const a = spec(o.a, 'a');
  const b = spec(o.b, 'b');
  if (typeof a === 'string' || typeof b === 'string') return { programs: 'refused', why: [a, b].filter((w) => typeof w === 'string') };
  const p = cloudPassNow();
  if (!p || !CLOUD_DRAW.want) return { programs: "no march draws now: turn the clouds on ({ on: true }) with Effects on" };
  return p.probeProgramsNext(a, b, o.keep === true);
}

/** The march's numbers for `__debug.clouds()` (the switch, the trace, the dials, what drew), whichever chain is live. */
export function cloudMarchReport(): Record<string, unknown> {
  const p = cloudPassNow();
  return {
    switch: { ...CLOUD_DRAW },
    pass: p ? p.report() : "no chain: the Effects setting is off, or the sky is SWG's",
    tune: { ...CLOUD_TUNE },
    look: { ...CLOUD_LOOK },
    // The shape proof: the density's dials and each type's curves, beside the look.
    profile: { ...PROFILE_LOOK },
    profileTypes: Object.fromEntries(Object.entries(PROFILE_TYPE_TUNE).map(([k, v]) => [k, { ...v }])),
    // The cut's dials (`clouds({ tune: { recipe: { heapsDraw: 0.5 } } })`).
    recipe: { ...RECIPE_TUNE },
    // The empty-air jump: whether the map gathers its bound now (a way could take the skip), whether the map's slots hold its rings as
    // they stand, whether the march jumps this frame (its lane: off where the warp passes the borders), and the map's dispatches that
    // gathered and were whole. The flight flip (4 December): each way and the one the march takes now, and the steps it marches.
    jump: { gathers: jumpGathers(), valid: JUMP_STATE.valid, marching: CLOUD_U.t10.x > 1.5, warpMost: JUMP_WARP_MOST, dispatches: JUMP_STATE.dispatches, wholes: JUMP_STATE.wholes },
    // Step 6b: the clouds giving way under load (`cloudDyn.ts`): where the controller stands, its medians and its last word.
    give: dynReport(),
    way: { onFoot: MARCH_WAYS[CLOUD_TUNE.footWay] ?? null, inFlight: MARCH_WAYS[CLOUD_TUNE.flightWay] ?? null, now: MARCH_WAYS[CLOUD_FLIGHT.on ? CLOUD_TUNE.flightWay : CLOUD_TUNE.footWay] ?? null, flight: CLOUD_FLIGHT.on, steps: [CLOUD_U.st.x, CLOUD_U.st.y], raised: [CLOUD_TUNE.raisedSteps, CLOUD_TUNE.raisedStepsHorizon] },
  };
}

/**
 * The cut's dials moved (`tuneRecipe`): a moved dilation (`RECIPE_ASK.ask`) bakes his shape volume again, on the live pass behind
 * the app's curtain (`RECIPE_CURTAIN`), so no frame waits on it; with no curtain (the node tests) a slab a frame, the clouds drawn
 * again once it is whole. Every other dial reaches the next frame. Answers what it did, in words.
 */
export function recipeAsk(): string {
  if (!RECIPE_ASK.ask) return 'the cut: set (the next frame draws it)';
  RECIPE_ASK.ask = false;
  const p = cloudPassNow();
  if (!p) return "the cut: no chain now (Effects off, or SWG's sky): its noise is baked at the dilation now when the clouds next draw";
  if (!CLOUD_DRAW.want) return 'the cut: the clouds are off: its noise is baked at the dilation now when they are next turned on';
  if (p.recipeReady()) return 'the cut: its noise stands at that dilation already';
  if (p.recipeCurtain || p.recipePreparing) return 'the cut: its noise is being baked again';
  const run = RECIPE_CURTAIN.run;
  if (!run) return 'the cut: its noise is baked again a slab a frame (the clouds drawn once it is whole)';
  p.recipeCurtain = true;
  RECIPE_STATS.curtains++;
  void run("the clouds' noise at the new dilation", () => p.prepareRecipe())
    .catch(() => {})
    .finally(() => {
      p.recipeCurtain = false;
    });
  return 'the cut: its noise is being baked again behind the loading screen';
}
