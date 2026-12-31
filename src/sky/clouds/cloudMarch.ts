// The clouds' march and its composite on WebGPU (the GPU port's pass 3, wave 1, maker V; the design's 2.2): the owner's
// layers marched as volumes through pass 2's air, under the fill-in and its history (`cloudResolve.ts`), behind the switch that
// starts off (`cloudTune.ts`'s `CLOUD_DRAW`).
//
//   1. **The march** (one full-screen draw into the trace, the display's own width and height, capped by a ray budget,
//      `traceSizeOf`): each trace pixel's ray from the lens, through the scene's depth (the farthest of the scene's
//      pixels under it: mountains, ships and rooftops cut it, its last step cut at them; a ray that ends on a surface marked inside the
//      room or hull the camera is in, within its reach, carries no cloud: the cabin wave), walking only the height bands of the layers
//      that are on (the contract's `band`s, sorted and merged), jumping the gaps between them, in even steps over the bands' own
//      length within `evenReach` (his) and far steps past it, ended at a thousandth's transmittance or the reach. At each
//      sample every layer whose band holds it is read from the map and shaped by his cut on our map (`cutLayerOf`, `cloudRecipe.ts`;
//      the one model of 3 December), and where there is cloud it is lit (`cloudLight.ts`: six light steps in a cone and one far
//      along the air's light, the bodies through the air's transmittance at the sample's own height, the sky's ambient).
//      Out: the cloud's light (stored pre-exposed, the scene's units times `pre`) and what gets through it, and the cloud's
//      mean distance (weighted by what each step took, the haze's) beside his reprojection point or the ray's end.
//   2. **The composite** (one full-screen draw, after the haze pass and before the edge smoothing): each pixel takes the trace
//      by its four nearest texels weighed by how near each texel's ray end is to its own depth (so a roof's edge keeps its
//      own), the cloud hazed at its mean distance by the haze pass's own rule (`airTerms`), and lays it over the picture:
//      the solid as hazed times what gets through the cloud, plus the cloud; the see-through layer (falls, smoke, glass, bolts)
//      laid back over it split at its nearest thing's distance (the see-through wave: what of the cloud stands behind the thing is
//      covered by it, and what stands in front dims its light; the water, row 16e's, under every cloud, and over every cloud with
//      the camera under it: small fixes 2, item 4).
//
// Not drawn in a space zone, on SWG's Sky row (not registered there), or with the switch off: then the pass is not on and the
// frame is the base's. Under water it draws (small fixes 2, item 4): the sky seen up through the surface carries its cloud, and the
// clouds' shadow stays. Nothing here is loaded on the WebGL path.

import * as THREE from 'three';
import * as TSL from 'three/tsl';
import type { FxFrameContext } from '../../core/fx/context.ts';
import { FX_CAMERA, type FxPass, type FxWarmItem } from '../../core/fx/pass.ts';
import type { FxPassId, FxProductId, FxSettings } from '../../core/fxRegistry.ts';
import { CHAIN_NUMBERS, chainMaterial, graph, storedOf, type ChainGraph } from '../../core/gpu/gpuChain.ts';
import { liveTexture } from '../../core/gpu/gpuGround.ts';
import { withTargetDepth } from '../../core/gpu/warmDepth.ts';
import { AIR, type AirAsk } from '../air/airApi.ts';
import { airTerms } from '../air/airHaze.ts';
import { seeTextureOf, seeWorldTextureOf } from '../air/airSee.ts';
import { PRE_FIXED } from '../exposure/preExpose.ts';
import { layerTurnIn, type SheetOps } from './cirrusSheet.ts';
// The high ice clouds' one sheet: its frame, and its part in the composite, the motion and the light bake.
import { SHEET_CAM, SHEET_NOW, sheetBefore, sheetFrame, sheetOver, sheetReport, sheetShadeAt, type SheetOver, type SheetSource } from './cirrusSheetGpu.ts';
// The light of ships, bolts and flashes on the clouds, and a ship's shade: the record they stand in, and their part in the composite.
import { CLOUD_GLOW } from './cloudGlow.ts';
import { GLOW_IN, GLOW_U, glowOver, glowStands, outlineNodes, outlinePicture, roundTapsOf, sendOutlines, writeGlow, type GlowSource } from './cloudGlowGpu.ts';
import { GLOW_DISPATCH, glowBallCompute, glowGridCompute, glowGridNodes } from './cloudGlowGrid.ts';
import { BAND_REACH, CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_MAP_RINGS, CLOUD_TYPES, CLOUD_TYPE_TUNE, STACK_BASE, STACK_COUNT, STACK_CUT0_AT, STACK_CUT1_AT, STACK_DENSITY, STACK_LEVEL_HI, STACK_LEVEL_LO, STACK_MARK, STACK_TOP, STACK_TYPE0, type CloudMapFace, type CloudTypeId } from './cloudLayers.ts';
import { CLOUD_LOOK, NIGHT_EASE, type ShapeOps } from './cloudShape.ts';
import { DROPLET_FIT, FAR_LIGHT, LIGHT_STEPS, ambientShareOf, deckSkyOf, deepLightOf, depthLightOf, dropletFitInto, farDiffuseOf, farLightInto, octaveFallsOf, octavesWith, rayPhasesOf, skyLightOf, stepLightOf, sunLightsClouds, type LightOps } from './cloudLight.ts';
import { LIT_IN, LIT_LANES, litPhasesInto, writeLitFrame, type LitOps } from './cloudLitPhase.ts';
import { BAYER_SHARE, CLOUD_DRAW, CLOUD_FEED, CLOUD_STEPS_MOST, FAR_STEPS_MOST, CLOUD_READS, CLOUD_TUNE, LIGHT_READS_ALL, REACH_READ, bayerPlaceInto, cloudsWhyNot, fadeSineOf, farStepOf, handedOnOf, historyPointOf, horizonFadeOf, cloudsWouldDraw, lightPicksOf, lightReadsOf, nearCutOf, pastShareOf, quarterOf, seeFrontOf, steadyShareOf, tileShareOf, traceSizeAt, traceSizeOf } from './cloudTune.ts';
import { CLOUD_GUARD, MARCH_BINDINGS, censusNow, cloudFailures, countMarch, deviceLimitsOf, dropCloudCheck, heroFailures, keptFailures, markCloudComputes, rowSaying, rowWords, type CensusRow } from '../../core/gpu/bindingCensus.ts';
import { DYN_STATE, dynBands, dynCard, dynReport, dynStep } from './cloudDyn.ts';
import { SHUT } from './cloudSaving.ts';
import { QUALITY_NOW } from '../../ui/qualityStarts.ts';
import * as WEBGPU from 'three/webgpu';
import { timerMs } from '../../core/gpu/gpuTimer.ts';
import { MARCH_ARRAYS, marchArrayVectors, type MarchArraySources } from './cloudArrays.ts';
// Row 24a's item 3: the light bake (its grids' layout and cadence, its pictures and dispatches).
import { BAKE_D, BAKE_FROM, BAKE_GRIDS, BAKE_IN, BAKE_KIND, BAKE_L, BAKE_LINES_MOST, BAKE_N, BAKE_OUT, BAKE_PICKS, BAKE_QUICK, BAKE_R, BAKE_READS, BAKE_SOFT, bakeFloorFrame, bakePartOf, liveStepsOf } from './cloudBake.ts';
import { BAKE_LIGHT_WIDE, BAKE_PICTURES, BAKE_STATS, BAKE_U, CloudBake, writeBakeFrame } from './cloudBakeGpu.ts';
import { GPU_LIMITS } from '../../core/gpu/gpuLimits.ts';
// Row 24a's item 8: the clouds' shadow (the bake's, its frame, its check).
import { CLOUD_SHADOW_TUNE, SUN_CHECK_REACH, SUN_IN, SUN_LIGHT_LEAST, SUN_TWIN, SUN_TWIN_IN, SUN_TWIN_OUT, SUN_U, cloudSunFrame, cloudSunNum, sunSpanFrame, sunSpanOf } from './cloudSun.ts';
import { cloudSunUniformNodes, sunBakeLightNodes } from './cloudSunGpu.ts';
// Where the clouds that are walked every frame end and the kept pictures of the far sky begin.
import { BORDER_IN, BORDER_NEVER, BORDER_NOW, borderClimbOf, borderEndOf, borderRealOf, type BorderPlaces } from './cloudBorder.ts';
// A look of the trace, as the march and the kept pictures' laying both take it.
import { ndcOf, rayLengthOf, sightAt, sightFarInto, sightIsSky, sightWayOf, skyDepth, viewZ } from './cloudSight.ts';
// A kept picture of the clouds: how its dots lie and the numbers it is made by.
import { KEPT_LINES, KEPT_NODE, KEPT_OPEN, KEPT_STEPS_MOST, KEPT_U, KeptShelf, keptHalfDepthOf, keptLookNodes, keptMeetOf, keptNodes, keptSheetsOpen, keptSheetsRecord, keptSheetsShut, keptSheetsStand } from './cloudKeptGpu.ts';
// And which pictures are kept, for which moment, and when the next is made.
import { KEPT_LAID, KEPT_PIECE, KEPT_SAYS, keptAsked, keptDialsTake, keptLetGo } from './cloudKept.ts';
import { LAYER_FLOATS, SHEET_LAYER } from './cloudSheets.ts';

/** Three's `GPUTimer` (r188's; not yet in the 0.187 type declarations), as `gpuTimer.ts` reaches it: step 6b's clouds' card time. */
const GPU_TIMER = (WEBGPU as Any).GPUTimer as new (renderer: Any) => { begin(): void; end(): Promise<number | { delta: number } | null> };
// Pass 3, W2b part D: the map's tower factor, whether a heap layer's towers reach as far as a storm's.
import { CLOUD_MAP_TUNE } from './cloudMap.ts';
import { cloudNoise, type CloudNoise } from './cloudNoise.ts';
// The shape proof: the light terms by depth and the extinction the cut shares.
import { PROFILE_DIM_STEPS, PROFILE_LOOK, ambientDepthOf, depthGlowOf, packDimHwOf, type ProfileLook } from './cloudProfile.ts';
// Pass 3, wave 2 (maker T): the fill-in over frames and the clouds' motion.
import { CLOUD_REUSE_STATS, CLOUD_RU, CUT_DIALS, DIST_UNIT, TAA_MOTION_IN, writeCutDials, motionGraph, resolveGraph, traceTapsOf, writeReuseDials, type MarchNodes } from './cloudResolve.ts';
import { motionTextureOf } from '../../core/gpu/motion.ts';
import { taaPassNow } from '../../core/gpu/taa/taaPass.ts';
// The one model (the shape rebuild, 3 December; after the method of the 2016 Stingray clouds plugin and post): his cut on our map draws
// every layer.
import { RECIPE_ASK, RECIPE_CURTAIN, RECIPE_TUNE, coreMixOf, recipeCoreOf, recipeCoverOf, recipeCoverWiredOf, recipeCutWiredOf, recipeDensityWiredOf, recipeDetailOf, recipeLowOf, recipePlaceWiredOf, recipeStormAdjustOf, stormSheetOf, type RecipeAnvil, type RecipeColumn, type RecipeCover, type RecipeFrame, type RecipeLow, type RecipePlace, type RecipeWired, type StormAdjust, type StormCore } from './cloudRecipe.ts';
import { RECIPE_U, RQ_AT, recipeNoise, recipeNoiseNow, writeRecipeFrame, type RecipeNoise } from './cloudRecipeGpu.ts';
// Step 2's part A: the clouds' one scale, folded into the march's numbers (`writeDials`, `writeProfileDials`, `writeOffsets`,
// `prepareReuse`): nothing on the card reads it.
import { CLOUD_SCALE } from './cloudScale.ts';
// A hero storm (`cloudHero.ts`), laid in its own storm layer alone (`heroIn`), and its field: the whole of it written ahead into one picture (`cloudHeroField.ts`),
// which every program that draws the storm reads.
import { HERO_ROWS, HERO_VECS, heroLeadsOf, type HeroCut, type HeroOps } from './cloudHero.ts';
import { HERO_FIELD_U, type HeroShape } from './cloudHeroGpu.ts';
import { FIELD_BOX_VECS, FIELD_FROM_AT, FIELD_LAYER_AT, FIELD_READ_VECS, fieldGivenInto, fieldPointOf, fieldReadOf, fieldTurnOf, type FieldCut, type FieldPoint, type FieldTurn } from './cloudHeroField.ts';
import { FIELD_GROUP, HeroField } from './cloudHeroFieldGpu.ts';
import { HERO_NOW, HERO_RUN, heroRefused, heroWanted } from './cloudHeroRun.ts';
// The longest a screen or a curtain waits for a hero storm's programs.
import { LOADING_TUNE } from '../../world/loadingTune.ts';
// The far steps' fraction past the even part: the blue-noise mask's value, moved on by the far phase each march; and each four by
// four tile's turn of its even steps' shares, from the mask's value at the tile (`tileShareOf`).
import { BLUE_SIZE, blueNoiseRanks } from './blueNoise.ts';
import { DECK_TOP, STORM_BAND, STORM_COUNT, STORM_LAYERS, STORM_LAYER_FLOATS, STORM_ONLY, STORM_STRETCH_KM, WALKED } from './cloudStorm.ts';
// (The bake's operations keep the empty-air jump's form, `JumpOps`.)
import { JUMP_BIG, JUMP_CELLS_MOST, JUMP_EVERY, JUMP_FAR_CELLS, JUMP_GRID, JUMP_STATE, JUMP_WARP_MOST, jumpCellOf, jumpFreeOf, jumpLayerOf, jumpZoneOf, type JumpOps } from './cloudJump.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * The blue-noise mask as a picture (half floats, read texel by texel, repeating), made once a session the first time a march graph
 * is built, behind the clouds' own build (never in a frame). (The node tests read its texels as the card is handed them.)
 */
let blueTex: THREE.DataTexture | null = null;
export function blueNoiseTexture(): THREE.DataTexture {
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

// (The mask is read for the far steps' fraction, and at each four by four tile's place for that tile's shift of its even steps' Bayer
// shares, `tileShift`.)

const { Break, Fn, If, Loop, abs, array, atan, ceil, clamp, cos, dot, exp, exp2, float, floatBitsToUint, floor, fract, globalId, instanceIndex, int, inverseSqrt, ivec2, ivec3, length, log2, max, min, mix, normalize, outputStruct, pow, renderGroup, round, select, sin, smoothstep, sqrt, storage, storageTexture3D, struct, texture, texture3D, uint, uniform, uniformArray, uv, vec2, vec3, vec4 } = TSL as Any;

/**
 * What the march has done, for `__debug.clouds()` and the tests. `shut`: frames left without clouds in a room no sky is seen from;
 * `bare`: frames drawn with the high clouds' sheet alone, nothing marched.
 */
export const CLOUD_MARCH_STATS = { built: 0, drawn: 0, skipped: 0, compiles: 0, landed: 0, jumpFrames: 0, bandFrames: 0, glowFrames: 0, shut: 0, bare: 0 };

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

/**
 * The skip's, the far steps', the bake's and the resolve's operations over nodes (`cloudJump.ts`' `JumpOps`: the shape's and a floor,
 * a ceiling, logs and a choice).
 */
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

/** The hero's operations over nodes: the shape's, and the sine and cosine its banding turns by. */
export const HERO_NODE: HeroOps<Any> = { ...SHAPE_NODE, sin: (a) => sin(a), cos: (a) => cos(a) };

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

/** The high clouds' sheet's operations over nodes, and what a graph that draws the sheet is handed: those and the map it reads. */
export const SHEET_NODE: SheetOps<Any> = { ...JUMP_NODE, ...LIGHT_NODE };
export const sheetSourceOf = (face: CloudMapFace): SheetSource => ({ o: SHEET_NODE, face });
/** Half a degree's worth of angle: a body's half width from how wide it is, in degrees. */
const HALF_DEG = Math.PI / 360;

/**
 * The moon wave (M1): the lit part's phase's operations over nodes (`cloudLitPhase.ts`' `LitOps`): the light's, and an arc tangent, a
 * reciprocal root, a sign, a kept variable (a `var` assigned in place), a counted loop and a branch, so the march's graph is
 * `litPhasesInto` itself.
 */
export const LIT_NODE: LitOps<Any> = {
  ...LIGHT_NODE,
  min: (a, b) => min(a, b),
  atan2: (y, x) => atan(y, x),
  rsqrt: (a) => inverseSqrt(a),
  signOf: (a) => select(float(a).greaterThanEqual(0), float(1), float(-1)),
  keep: (v) => {
    const x = float(v).toVar();
    return { get: () => x, set: (w) => x.assign(w) };
  },
  repeat: (n, body) => Loop({ start: int(0), end: int(n), type: 'int', condition: '<', name: 'lv' }, () => body()),
  when: (x, body) => If(float(x).greaterThan(0), body),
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
  /** (the trace's width, its height, the far steps' phase this frame (`writeFarPhase`), the start offset on). */
  tr: THREE.Vector4;
  /**
   * (the tile's shift of its start shares, the even steps' most in-band length, the start share, the far steps' share of their
   * distance), (the most far steps, reach, light reach, least transmittance), (his fade's height, depth match, air front, his fade's
   * k): `tileShift` (a share, unscaled), his (`evenReach` and `fadeBase` times the scale, `fadeElev`), `startShare` (a share of each
   * step, unscaled), `grow` and `farSteps` (the far steps' shortest and longest are t14.yz).
   */
  t0: THREE.Vector4;
  t1: THREE.Vector4;
  t2: THREE.Vector4;
  /**
   * The look: (the droplets' forward spike's eccentricity, their Draine lobe's eccentricity, its share, albedo; the lobe's alpha is
   * l13.x), (octave extinction, light, phase, powder), (the light's far part's strength, ambient, belly, cone). l4.x held the older
   * density model's numbers until wave 7's far part (`FAR_LIGHT.strength`, "On lower clouds" times the light's height), which the light
   * bake alone reads (`bakeComputes`' light): the march takes the far depth with it in.
   */
  l2: THREE.Vector4;
  l3: THREE.Vector4;
  l4: THREE.Vector4;
  /**
   * (the far part's two-stream A, tallness, its C, its D): the shape's tallness the map read's warp walks up a column by (a dial), and
   * wave 7's curve (`farLightInto`, `farDiffuseOf`). x, z and w held the older model's carve, taper, anvil power and bite until then.
   */
  l5: THREE.Vector4;
  /** The light march's way (the air's `lightDir`: the sun by day, the moon by night), w 0. */
  light: THREE.Vector4;
  /**
   * Pass 3, wave 2 (maker B, the night): (the night's floor as a sky radiance, rgb: `AIR.frame.floor` over pi, the light from the
   * whole sky the land's hemisphere takes beside the sky's own, times the drama's share of it, `CLOUD_LOOK.nightDrama` eased in
   * as the sun goes 0 to 6 degrees down; 0).
   */
  night: THREE.Vector4;
  /**
   * Each layer's noise frame, worked on the main thread in double precision from the camera and the layer's full drift, so nothing measured
   * from the world's middle reaches the card: (the shape's vertical offset, the storm rise, the streak axis's cosine and sine); (the streak,
   * the shape tile in metres, the map read's warp offset along and across, wrapped at four shape tiles: its curl picture spans four, so a
   * wrap at one moved its read a quarter of the picture and every cloud jumped).
   */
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
   * The look wave, round 1: (the rim's share now, eased up at a low sun; the rim's eccentricity; the inner glow; wave 7's light under
   * decks' gain, `FAR_LIGHT.k`), (sky above, sky fill, sky least, sky borrow). w held the detail's fade by distance (removed in step 2)
   * until wave 7.
   */
  l7: THREE.Vector4;
  l8: THREE.Vector4;
  /**
   * The look wave, round 2: (lean, free, warp, one over the clouds' scale: step 2's part A), (rain belly, the sun's neutral share now, the
   * ambient's share now, the moon's light).
   */
  l9: THREE.Vector4;
  l11: THREE.Vector4;
  /**
   * The look wave, round 3: (the empty-air jump's lane, wave 7's deck's sky light's gain and its C', octave gain); y and z held the older
   * model's lobes (removed in step 2) until wave 7 (`FAR_LIGHT.deck`, `FAR_LIGHT.deckC`).
   */
  l12: THREE.Vector4;
  /**
   * The colour wave (pass 3, W1): (the droplets' Draine lobe's alpha, the octaves' base share, wave 7c's deep light's gain, the ground's
   * bounce); the ground's albedo now (the air record's, rgb). z held the rim added, a switch whose other side went in step 2, and was free
   * until the deep light (`FAR_LIGHT.deep`); x held the third octave's share, its switch gone in step 2 too, until the droplets' light
   * took it.
   */
  l13: THREE.Vector4;
  g0: THREE.Vector4;
  /**
   * Pass 3, W2b part C: (the metres the map's base channel spans either way, `CLOUD_FEED.baseScale`; free (the W2b fix 2's `growOverTops`
   * stood here, out with the growth it fed and the density's count of the cover met it set); the steady samples' reach, `steadyNear`
   * times the scale (`steadyShareOf`; `growSearch`'s lane once, which no program read from that one's drop until this); the cabin
   * wave's inside reach, metres (the frame's `insideReach`, nought outside every hull and building), written each frame by `prepare`):
   * each heap's own base read from the map's first slice's b, its x the only lane the density and the light form read, its z the
   * march's two leads alone, its w the march's inside test alone.
   */
  t11: THREE.Vector4;
  /**
   * (the near fog's reach, `nearFogReach` times the scale, the least the near cut stands at where it binds, `nearCutOf`; the shortest
   * and longest far step, times the scale; the most a far step grows over the one before, `stepGrowth`).
   */
  t14: THREE.Vector4;
  /**
   * The shape proof: `PROFILE_LOOK`'s dials, (sigma, free, free, free), (free, ambient by depth, its power, its least), (glow, its power,
   * its base, relaxed away), (relaxed toward, free, free, free).
   */
  pl0: THREE.Vector4;
  pl2: THREE.Vector4;
  pl3: THREE.Vector4;
  pl4: THREE.Vector4;
  /**
   * The moon wave (M1): the night body's lit part as the march averages its phase over it (`cloudLitPhase.ts`' `writeLitFrame`, seven
   * records: its middle and the gate, the lit side's way and the limb's radius, the terminator's way and the limb's edges, the limb's
   * first vertex and turn, the terminator's first inner vertex and turn, its direction's coefficients and edges, the lit part's middle).
   * Read by the march alone, in the render group's one uniform buffer beside the rest (no binding of its own).
   */
  lp: THREE.Vector4[];
  /**
   * The border of the clouds that are walked (`cloudBorder.ts`, written by `writeBorderInto`): (the first picture's place x and z, the second's, metres from the camera), (from
   * and to, metres from either's place; the first's share of the far sky, the second's), (the lowest foot and the highest top of the walk's own layers, world y; how many layers
   * its loops go through; one where the border is met along the look, nought along the ground), (how far from the eye no picture has taken anything yet, metres; one
   * where a look at the sky ends at the border; the steepest look down the pictures have dots for, its way's y; free), (how high over the camera the first picture's place stands and the
   * second's, metres; two free). Read by the sky's own programs, in the same one buffer.
   */
  bd: THREE.Vector4[];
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
    l2: v(),
    l3: v(),
    l4: v(),
    l5: v(),
    light: v(),
    // Pass 3, wave 2 (maker B): nought until the first frame writes it (no floor, no drama).
    night: new THREE.Vector4(0, 0, 0, 0),
    off2: each(),
    streak: each(),
    st: v(),
    rch: each(),
    l7: v(),
    l8: v(),
    l9: v(),
    l11: v(),
    l12: v(),
    l13: v(),
    g0: new THREE.Vector4(0, 0, 0, 0),
    t11: new THREE.Vector4(1, 0, 0, 0),
    t14: v(),
    pl0: v(),
    pl2: v(),
    pl3: v(),
    pl4: v(),
    // The moon wave (M1): the gate (`lp[0].w`) nought until the first frame writes it, so nothing of the average runs before.
    lp: Array.from({ length: LIT_LANES }, (_, i) => (i === 0 ? new THREE.Vector4(0.5, 0.5, 0.5, 0) : v())),
    // (No border until a frame says one: every number `cloudBorder.ts`' and `cloudStorm.ts`' own start.)
    bd: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(BORDER_NOW[0], BORDER_NOW[1], 0, 0), new THREE.Vector4(WALKED[0], WALKED[1], WALKED[2], 0), new THREE.Vector4(BORDER_NOW[4], BORDER_NOW[5], -1, 0), new THREE.Vector4(0, 0, 0, 0)],
  };
}

/**
 * The frame's border into the march's numbers (`cloudBorder.ts`' `BORDER_NOW` and the places it is asked by, `cloudStorm.ts`' `WALKED`): a picture with no share stands where
 * the other does, so a look's stretch is that one's alone. Allocates nothing.
 */
export function writeBorderInto(u: CloudMarchUniforms): void {
  const I = BORDER_IN;
  const N = BORDER_NOW;
  // (Whose place each of the two is: its own, or the other's where it has no share.)
  const a = !(I[4] > 0) && I[7] > 0 ? 1 : 0;
  const b = !(I[7] > 0) ? 0 : 1;
  const at = u.bd[0];
  at.x = I[2 + 3 * a];
  at.y = I[3 + 3 * a];
  at.z = I[2 + 3 * b];
  at.w = I[3 + 3 * b];
  const s = u.bd[1];
  s.x = N[0];
  s.y = N[1];
  s.z = N[2];
  s.w = N[3];
  const w = u.bd[2];
  w.x = WALKED[0];
  w.y = WALKED[1];
  w.z = WALKED[2];
  w.w = I[8];
  const e = u.bd[3];
  e.x = N[4];
  e.y = N[5];
  e.z = I[11];
  const h = u.bd[4];
  h.x = I[9 + a];
  h.y = I[9 + b];
}

/**
 * The shape proof: the extinction's and the light by depth's dials into their vectors (a frame's, in place, field by field):
 * `PROFILE_LOOK`. Allocates nothing.
 */
export function writeProfileDials(u: CloudMarchUniforms): void {
  const P = PROFILE_LOOK;
  // Step 2's part A: the door (`cloudScale.ts`): the extinction per metre is one over the clouds' one scale (the cut's extinction is
  // its layer's density times this), so a cloud s times as big is as opaque.
  const sc = CLOUD_SCALE[0];
  const a = u.pl0;
  a.x = P.sigma / sc;
  const c = u.pl2;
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
  // (e.y, e.z and e.w are free and written by nothing.)
}

/**
 * The look wave, round 2: the colour's shares now from the sun's height (`sunNeutral` by day, eased out from `neutralFrom` to
 * `neutralTo` degrees, the colour wave's dials; the ambient's `duskAmbient` eased in from 12 degrees to the horizon). Field by
 * field, allocating nothing. (The seconds are handed in, as every caller hands them; no clock is written from them.)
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
  const sunY = EVOLVE_IN[1];
  const L = CLOUD_LOOK;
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

/** The session's one set (every chain's pass reads the same objects). */
export const CLOUD_U: CloudMarchUniforms = newUniforms();
// The clouds' consolidation, C2.3: the map's upload works each band's reach from the layers' reaches this writer keeps (`bandReachInto`).
BAND_REACH.rch = CLOUD_U.rch;

/**
 * Row 24a, item 1: the march's per-frame arrays as one uniform array (`cloudArrays.ts`), its vectors the very objects `CLOUD_U`'s and
 * `RECIPE_U`'s writers fill, so three sends each frame what it sent from the six. Listed once a session, when the first march graph
 * is built.
 */
const MARCH_ARRAY_SOURCES: MarchArraySources = { off2: CLOUD_U.off2, streak: CLOUD_U.streak, rch: CLOUD_U.rch, rq: RECIPE_U.rq };
let marchArrayList: THREE.Vector4[] | null = null;
export function marchArrayList0(): THREE.Vector4[] {
  return (marchArrayList ??= marchArrayVectors(MARCH_ARRAY_SOURCES));
}
let marchArrayListH: THREE.Vector4[] | null = null;
/** The same for a program that draws a hero storm: what a reader of its field is handed stands after all the others, so a program without one keeps its array, and its text. */
export function marchArrayListHero(): THREE.Vector4[] {
  return (marchArrayListH ??= [...marchArrayList0(), ...HERO_FIELD_U.read]);
}
/** A kept picture's own of the vectors that say how far each layer's noise has risen (`RECIPE_U`'s ro and ro2): a set is of the clouds as they will stand a little later, so they are the frame's moved on (`keptRiseInto`). */
const KEPT_RISE = { ro: RECIPE_U.ro.map((v) => v.clone()), ro2: RECIPE_U.ro2.map((v) => v.clone()) };
const marchArrayListK: (THREE.Vector4[] | null)[] = [null, null];
/** The same array for a kept picture's program: every vector the march's own but for those. */
function marchArrayListKept(hero: boolean): THREE.Vector4[] {
  const own = (v: THREE.Vector4): THREE.Vector4 => {
    const a = RECIPE_U.ro.indexOf(v);
    const b = RECIPE_U.ro2.indexOf(v);
    return a >= 0 ? KEPT_RISE.ro[a] : b >= 0 ? KEPT_RISE.ro2[b] : v;
  };
  return (marchArrayListK[hero ? 1 : 0] ??= (hero ? marchArrayListHero() : marchArrayList0()).map(own));
}
/** The frame's noise, `ahead` seconds of the clouds' clock on: each layer's shape and detail risen by their own climb since (a share of their own tile's height, as `recipeFrameInto` writes them). Allocates nothing. */
function keptRiseInto(): void {
  const ahead = KEPT_PIECE[21];
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    const o = i * LAYER_FLOATS;
    const climb = SHEET_LAYER[o + 7];
    const a = RECIPE_U.ro[i];
    const b = RECIPE_U.ro2[i];
    const x = KEPT_RISE.ro[i];
    const y = KEPT_RISE.ro2[i];
    x.x = a.x;
    x.z = a.z;
    x.w = a.w;
    y.x = b.x;
    y.z = b.z;
    y.w = b.w;
    const u = a.y - ((climb + RECIPE_TUNE.shapeRise) * ahead) / Math.max(SHEET_LAYER[o + 4], 1);
    const v = b.y - ((climb + RECIPE_TUNE.detailRise) * ahead) / Math.max(SHEET_LAYER[o + 5], 1);
    x.y = u - Math.floor(u);
    y.y = v - Math.floor(v);
  }
}

/**
 * The look's and the march's dials into their vectors (a frame's, in place), field by field: a vector's `set` hands its
 * numbers across a call the compiler may leave out, each a number made.
 */
export function writeDials(u: CloudMarchUniforms): void {
  const T = CLOUD_TUNE;
  const L = CLOUD_LOOK;
  // Step 2's part A: the door (`cloudScale.ts`). Every length that says where the march samples a cloud (his even steps' most in-band
  // length and his start offset's span; the light's reach) and every metre of the look's (the curl's turn, the anvil's reach, the map
  // read's warp) is the clouds' one scale times its own, so a cloud at any scale gets the samples it gets at 1 in its own space. Not
  // scaled: the reach (what can be seen), the scene's depth match, and every share and optical depth.
  const sc = CLOUD_SCALE[0];
  const t0 = u.t0;
  // His march's most in-band length, times the scale (cloud metres); how far into its own step a sample may sit, a share of the step
  // (so unscaled: the step is cloud metres already); and how far each tile's shares are moved on by its own blue-noise value
  // (`tileShift`, a share, unscaled: `tileShareOf`), in t0.x, which no program read before it (the steps the march reads are `st.x`
  // and `st.y`, `writeWayInto`'s).
  t0.y = sc * T.evenReach;
  t0.z = T.startShare;
  t0.x = T.tileShift;
  // Past the even part, the far steps: their share of the distance (a share, unscaled), their count, and their shortest and longest,
  // times the scale.
  t0.w = T.grow;
  u.t1.x = T.farSteps;
  u.t14.y = sc * T.nearStep;
  u.t14.z = sc * T.farStep;
  // ...and the most a far step may grow over the one before (`stepGrowth`, a share, unscaled), so the far part eases in at the join.
  u.t14.w = T.stepGrowth;
  // The near fog's reach, times the scale (a length of the clouds, as the steps are): the near cut's floor (`nearCutOf`, wave 6b).
  u.t14.x = sc * T.nearFogReach;
  // The distance within which the even samples hold still at their steps' starts, times the scale (a length of the clouds, as the
  // steps are: `steadyShareOf`), in t11.z, a lane of a vector the march already binds that no program read before it (`growSearch`'s
  // once); t0.x beside the start share is the tile's turn, above.
  u.t11.z = sc * T.steadyNear;
  const t1 = u.t1;
  t1.y = T.reach;
  t1.z = sc * T.lightReach;
  t1.w = T.minTransmittance;
  u.t2.y = T.depthMatch;
  // The look wave, round 3: the air between the eye and a cloud, a share (the composite's).
  u.t2.z = L.airFront;
  // His fade's k (past 12 km), and the height it was made for, times the scale (the composite's).
  u.t2.w = T.fadeElev;
  u.t2.x = sc * T.fadeBase;
  // (Pass 3, W2b fix 2's `growOverTops`, t11.y, is written by nothing: the growth over clear map it fed is out, and the density's count
  // of the cover met with it.)
  // (The free lanes of l14 and off2 are written by nothing: the older density models', the detail volume's and the removed switches'
  // numbers stood there. l9's was free until step 2's part A, the scale's, l13.x until the droplets' light, l4.x, l5.xzw, l7.w and l12.yz
  // until wave 7's far part, and l13.z until wave 7c's deep light, below.)
  // The light scattered once: the droplets' fit at their size, worked here once a frame into its kept record (`dropletFitInto`, handed
  // the look itself, so no fraction crosses the call): the spike's eccentricity, the Draine lobe's and its share in l2, the lobe's alpha
  // in l13.x (a lane the march already binds).
  const fit = dropletFitInto(L, DROPLET_FIT);
  const l2 = u.l2;
  l2.x = fit.spikeG;
  l2.y = fit.draineG;
  l2.z = fit.draineShare;
  l2.w = L.albedo;
  u.l13.x = fit.draineAlpha;
  // Wave 7, the light's far part (`farLightInto`, its numbers worked here once a frame from the dials, the droplets' fit just worked
  // and the light's way `prepare` wrote before this, into its kept record): the far part's strength in l4.x; the two-stream curve's A,
  // C and D in l5.x, l5.z and l5.w; the light under decks' gain in l7.w; the deck's sky light's gain and C' in l12.y and l12.z (lanes of
  // vectors the march already binds, free until now: no binding more).
  const far = farLightInto(T, fit, u.light, FAR_LIGHT);
  u.l4.x = far.strength;
  const l5 = u.l5;
  l5.x = far.a;
  l5.z = far.c;
  l5.w = far.d;
  u.l7.w = far.k;
  u.l12.y = far.deck;
  u.l12.z = far.deckC;
  // Wave 7c: the deep light's gain ("Deep light" times the light's held height over pi) in l13.z, a lane of a vector every march program
  // already binds (the droplets' alpha's), free until now.
  u.l13.z = far.deep;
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
  // The look wave, round 1 (the rim's share now is `writeRimNow`'s, from the sun).
  const l7 = u.l7;
  l7.y = L.rimSharp;
  l7.z = L.innerGlow;
  const l8 = u.l8;
  l8.x = L.skyAbove;
  l8.y = L.skyFill;
  l8.z = L.skyLeast;
  l8.w = L.skyBorrow;
  // The look wave, round 2 (the colour's shares now are `writeEvolve`'s, from the sun). His one start offset a frame is the jitter.
  const l9 = u.l9;
  l9.x = L.lean;
  l9.z = sc * L.warp;
  // Step 2's part A: one over the scale, for the cloud height the program holds as a number (the rain belly's window; the anvil read's
  // least reach went with ours' profile in three layers): a column read in cloud space.
  l9.w = 1 / sc;
  u.l11.x = L.rainBelly;
  u.l11.w = L.moonLight;
  u.l12.w = L.octaveGain;
  // The colour wave (pass 3, W1): the shade's numbers.
  const l13 = u.l13;
  l13.y = L.octaveBase;
  l13.w = L.groundBounce;
  // (The lanes of the steps' older rules, `t7`, `t8`, `t12`, `t13` and `t16`, are written by nothing; the near fog's reach writes t14.x,
  // where the trace pixel's angle stood, the far steps t14.yzw, the tile's turn t0.x, where the steps stood, and the steady samples'
  // reach t11.z, where `growSearch` stood, above.)
}

/** The golden ratio's fraction, 1/phi: the R1 sequence's one-dimensional step, by which the far steps' phase moves on a march. */
export const FAR_PHASE_STEP = 0.6180339887498949;

/**
 * The far steps' phase this frame, `tr.z`, which every far sample's fraction into its step adds to its pixel's blue-noise value
 * (`marchGraph`'s `jit`, read by the march's steps and the skip's dry steps alike): the R1 sequence on the count of a pixel's marches,
 * frac(n / phi). Under the fill-in a pixel is marched once in sixteen frames (`frameNo` 16n plus its place in the Bayer order,
 * `bayerPlaceInto`), so its n is the frame over sixteen; with the fill-in off (`whole`) every pixel is marched every frame, so n is the
 * frame. Each march samples a fraction the golden ratio on from the last, the sequence that spreads any run of them most evenly
 * through the step, so the far history's blend of a pixel's marches (`freshFar`, `farFreshOf`) covers the step evenly within a few of
 * them; with the fill-in off the clouds keep no history of their own, so each frame shows its own fraction. Worked in doubles from
 * the frame's count, never a sum carried, so it never drifts; written in place.
 */
export function writeFarPhase(u: CloudMarchUniforms, frameNo: number, whole: boolean): void {
  const n = whole ? frameNo : frameNo >> 4;
  const x = n * FAR_PHASE_STEP;
  u.tr.z = x - Math.floor(x);
}

/** The types whose layers reach the storm reach (pass 3, wave 2, maker T): towering cumulus and cumulonimbus, by index. */
export const STORM_TYPES: readonly number[] = [CLOUD_TYPES.indexOf('towering'), CLOUD_TYPES.indexOf('cumulonimbus')];
/** Pass 3, W2b part D: whether each type (by index) is a heap type, wholly cellular (the map's tower factor raises towers from it). */
export const HEAP_TYPE: readonly number[] = CLOUD_TYPES.map((t) => (CLOUD_TYPE_TUNE[t].cells >= 1 ? 1 : 0));

/**
 * Pass 3, wave 2 (maker T): the extra light step (`u.st.z`; the steps in `st.x` and `st.y` are `writeWayInto`'s) and each layer's
 * reach and band (`u.rch`) from the packed stack (`count` slots): a drawn layer holding towers now (a storm type's share over a
 * thousandth at the level, from its cuts) reaches `stormReach`, every other `reach`, its fade beginning `fade` of its reach before
 * it. Answers the farthest a drawn layer reaches (the plain reach when none is drawn): the ray's end. Allocates nothing.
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
  u.st.z = T.lightExtra;
  const V = CLOUD_LAYER_VEC4 * 4;
  let most = 0;
  let plain = false;
  let storms = false;
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    const r = u.rch[i];
    const o = i * V;
    // The high clouds' sheet (`cirrusSheet.ts`) is worked where a ray crosses it, never walked: its reach is nought, and every loop over the
    // layers asks whether a place lies within it (the density's, the light's, the bake's, the rain curtain's, the empty-air jump's).
    const sheet = stack !== null && i < count && stack[o + STACK_MARK] > 0.5;
    const drawn = !sheet && stack !== null && i < count && stack[o + STACK_COUNT] > 0 && stack[o + STACK_DENSITY] > 0;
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
    if (drawn && storm) storms = true;
    else if (drawn) plain = true;
    r.x = sheet ? 0 : reach;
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
  // (Whether any cloud of this sky goes by each of the two distances: their sliders say so where none does.)
  if (stack !== null) {
    REACH_READ.plain = plain;
    REACH_READ.storm = storms;
  }
}

/**
 * The march's steps and its empty-air skip: the most steps (`raisedSteps` and `raisedStepsHorizon`, which never give way under load),
 * with the jump's lane on where the map's slots hold its rings and the read's warp stays within the borders, on foot and in flight
 * alike. The steps go in the two lanes the march reads them from, `st.x` and `st.y` (nothing else writes them); the jump's lane, `l12.x`
 * (a lane of a uniform the march already binds, nothing else reads or writes it: 0.5 where it is off), picks the program
 * (`GpuCloudPass.render`). Allocates nothing.
 */
export function writeWayInto(u: CloudMarchUniforms): void {
  const T = CLOUD_TUNE;
  const st = u.st;
  st.x = T.raisedSteps;
  st.y = T.raisedStepsHorizon;
  u.l12.x = JUMP_STATE.valid && CLOUD_SCALE[0] * CLOUD_LOOK.warp <= JUMP_WARP_MOST ? 2 : 0.5;
}

/**
 * Step 6b, with the clouds' consolidation's C1.5: whether the give-way's ladder reaches the march this frame (`dynStep`'s `acting`): always
 * but on a cut, on foot and in flight alike. Allocates nothing.
 */
export function giveWayActs(cut: boolean): boolean {
  return !cut;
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
  out[at] = seed;
  out[at + 1] = turnDeg;
  layerTurnIn(out, at);
  out[at] = w > 0 ? s / w : 1;
}

/**
 * Each layer's noise frame, in double precision, into `u.off2`, `u.streak`: the camera less the layer's FULL drift,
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
  }
}

// ---------------------------------------------------------------- the density at a point

/** The graph's readers, built once a graph. */
interface Reads {
  face: CloudMapFace;
  curl: Any;
  off2: Any;
  streak: Any;
  /** The shape's tallness the map read's warp walks up a column by (`CLOUD_U.l5.y`). */
  l5: Any;
  /** Pass 3, wave 2 (maker T): each layer's reach and where its fade begins (`CLOUD_U.rch`). */
  rch: Any;
  /** The look wave, round 1: the sky's light numbers (`CLOUD_U.l8`: the column above's share, `skyFill`). */
  l8: Any;
  /** The look wave, round 2: the map read's lean and warp and one over the scale (`CLOUD_U.l9`), the rain belly (`l11.x`). */
  l9: Any;
  l11: Any;
  /** Pass 3, W2b part C: the map's base channel's scale (`CLOUD_U.t11`, its x: the only lane of it the density reads). */
  t11: Any;
  /**
   * The shape proof's reads the cut and the light by depth take: the extinction (`CLOUD_U.pl0.x`) and the light by depth's dials (`pl2` to
   * `pl4`).
   */
  prof: { pl0: Any; pl2: Any; pl3: Any; pl4: Any };
  /**
   * Row 24a's item 7 (his decision of 6 December): false in the calm program (`MarchVariant.calm`), built without the storm anvil's code
   * (step 3's parts 5 and 6: its share, column, lid, threshold and lean in the cut's frame, its stretch and hold of the detail, its band
   * in the sky's column, the softening under it), drawn only while no storm layer stands, where every egg is nought and the anvil gives
   * nought to the bit. Absent, the anvil's code is built.
   */
  anvil?: boolean;
  /** A hero storm's field (`cloudHeroField.ts`): in a program that draws one alone. Absent, nothing of the hero is written into the program. */
  hero?: Any;
  /**
   * The place a layer's reach and its fade are measured from, metres from the camera: a kept picture's own (`cloudKeptGpu.ts`), so a cloud that fades out at the reach fades
   * in a picture where it fades from the place it is looked from, however far the eye has gone since. Absent: the camera, where every place is measured from.
   */
  from?: Any;
  /** How many layers the loops go through, made afresh at each: the sky's programs under a border (`WALKED`). Absent: the frame's own count. */
  layers?: () => Any;
}
/** The layers a program's loops go through. */
const layersOf = (R: Reads): Any => (R.layers === undefined ? int(R.face.frame.x) : R.layers());
/** How far a point `p` (metres from the camera) is from where a layer's reach is measured. */
const reachFar = (R: Reads, p: Any): Any => length(R.from === undefined ? p : p.sub(R.from));

/** The shape proof: the light by depth's dials as the card reads them (`CLOUD_U.pl2` to `pl4`), for the light terms. */
function profileLookNodes(P: Reads['prof']): ProfileLook<Any> {
  return { ambientDepth: P.pl2.y, ambientPower: P.pl2.z, ambientLeast: P.pl2.w, glow: P.pl3.x, glowPower: P.pl3.y, glowBase: P.pl3.z, relaxAway: P.pl3.w, relaxToward: P.pl4.x };
}

/**
 * Pass 3, W2b part C: a heap's own base, world y, from its layer's base `s0x` and the map's base channel `enc` (0.5 the layer's;
 * `baseEncOf`'s 0.5 + 0.5 · metres / scale), at the channel's scale in metres (`CLOUD_FEED.baseScale`), held a metre under the layer's top
 * `s0y` (a heap whose air condenses lower stands taller, one whose air condenses higher shorter, as a real deck's tops are held by the air
 * above while its bases follow the dew point). One rule for the card (`SHAPE_NODE`) and the node tests.
 */
export function heapBaseOf<N>(o: ShapeOps<N>, s0x: N, s0y: N, enc: N, scale: N): N {
  return o.min(o.add(s0x, o.mul(o.sub(o.mul(enc, o.k(2)), o.k(1)), scale)), o.sub(s0y, o.k(1)));
}

/**
 * The cloud at a point `p` (metres from the camera, vec3) whose world height is `y`, as a function of the program: every layer whose band
 * holds it shaped by the cut on our map (`cutLayerOf`), their extinctions summed. Answers vec4(extinction per metre, the height share it was
 * weighed at with the light's depth into the cloud packed beside it (`packDimHwOf`), the optical depth of the cloud above, the layer that
 * gave the most). Every picture is read at a named level, so it may run inside the march's loops. The density has one form, the march's
 * samples' (the light steps take the cut apart, `cutLightFn`). Pass 3, wave 2 (maker T): a layer is read only within its own reach and
 * fades out over the last `fade` of it (the storm reach for a layer holding towers), so the march's end is no line; and the layer that
 * gave the most is said, so the ray's drift is its own layer's.
 */
function densityFn(R: Reads, Q: RecipeReads): Any {
  const face = R.face;
  const tag = 'V';
  const inputs = [
    { name: 'p', type: 'vec3' },
    { name: 'y', type: 'float' },
  ];
  return Fn((args: Any[]) => {
    // (Three hands a laid-out function's inputs as an iterable, not an array: read in order, never by index.)
    const [p, y] = [...args];
    const sigma = float(0).toVar(`swgCloud${tag}Sig`);
    const hw = float(0).toVar(`swgCloud${tag}Hw`);
    // The look wave, round 1: the optical depth of the cloud over the point in its own cells' columns.
    const upTau = float(0).toVar(`swgCloud${tag}Up`);
    // Pass 3, wave 2 (maker T): how far the point is, the most a layer gave and which.
    const far = reachFar(R, p).toVar(`swgCloud${tag}Far`);
    const most = float(0).toVar(`swgCloud${tag}Most`);
    const mostL = float(0).toVar(`swgCloud${tag}MostL`);
    // The shape proof: the light's depth `dim` weighed by each layer's extinction (the light reads it).
    const dimW = float(0).toVar(`swgCloud${tag}DimW`);
    const layers = layersOf(R);
    Loop({ start: int(0), end: layers, type: 'int', condition: '<', name: 'li' }, ({ li }: Any) => {
      const s0 = vec4(face.slot(li, 0)).toVar(`swgCloud${tag}S0`);
      const s1 = vec4(face.slot(li, 1)).toVar(`swgCloud${tag}S1`);
      const rc = vec4(R.rch.element(li)).toVar(`swgCloud${tag}Rc`);
      // The stack's s6.w for the layer: minus one marks a storm layer (step 3's part 3), nought every other. One read a layer.
      const hiL = float(vec4(face.slot(li, 6)).w).toVar(`swgCloud${tag}Hi`);
      // Pass 3, W2b part C: from as far under the layer's base as a heap's own base may stand (`t11.x`, the map's base scale).
      const span = layerSpanOf(Q, heroIn(R, Q, hiL, li), s0, R.t11.x);
      const inBand = s1.w.greaterThan(0.5).and(y.greaterThan(span.lo)).and(y.lessThan(span.top)).and(far.lessThan(rc.x));
      // The one model: every layer, the cut on our map, its sums into these records (the light steps take the cut apart, the place's
      // column and types read at the lit sample: `cutLightFn`).
      If(inBand, () => {
        cutLayerOf(R, Q, tag, { li, p, y, far, s0, s1, rc, hi: hiL }, { sigma, hw, upTau, most, mostL, dimW });
      });
    });
    // The light's depth `dim` packed beside the height share in y where there is cloud (`packDimHwOf`: the depth in the whole part,
    // the share in the fraction), nought where there is none; the cloud above in z; the layer that gave the most in w (`int(w)`).
    const sg = max(sigma, 1e-9);
    return vec4(sigma, select(sigma.greaterThan(1e-9), packDimHwOf(SHAPE_NODE, (x: Any) => floor(x), dimW.div(sg), hw.div(sg)), float(0)), upTau, mostL);
  }).setLayout({ name: 'swgCloudDensity', type: 'vec4', inputs });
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
  /** The layer's lean and stretch (`RECIPE_U.lx`), set where a layer's lanes are made (`sheetLanesOf`). */
  lx?: Any;
  /**
   * The quiet re-timing: the layer's lanes flag (`RECIPE_U.rl`'s w, the writer's): over 0.75 where the layer holds lanes of its own,
   * over 1.5 where it also leans or stretches; 0.5 at the base sheets, where its lanes are the shared numbers and nothing is read.
   */
  own?: Any;
}

/**
 * A type's own page by situation (`cloudSheets.ts`; no high ice cloud comes here): the cut's lanes for one layer and one place, as the wirings
 * read them, from the shared ones: Carving, Wispy edges and Solidity the place's own (`sheet`, worked in `cutPlaceNodes` by the
 * place's type weights), the soft base, thin below and the wetness dials the layer's (`lw`), the tiles the layer's (`lz` in `rt`'s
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
  upTau: Any;
  most: Any;
  mostL: Any;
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
function cutPlaceNodes(R: Reads, Q: RecipeReads, t: string, li: Any, p: Any, y: Any, s0: Any, s1: Any, hi: Any): { place: RecipePlace<Any>; cur: Any; cells: Any; sheet: Any; own: Any; skin: Any } {
  const face = R.face;
  const kit = cutReadKit(R, t, li);
  const mp = cutReadAt(R, kit, t, p, y, s0);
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
  // The place's own Carving, Wispy edges and Solidity: each type's own less the shared (`tp`) blended by the place's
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
  // numbers toward cumulonimbus's own from the cut's array's storm block, `RQ_AT.cb`) and its own Carving, Wispy edges and Solidity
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

/** The vector `k` of what a reader of the hero's field is handed (`FIELD_READ`): after the cut's own in the one array. */
const heroVec = (Q: RecipeReads, k: number): Any => vec4(Q.rq.element(int(RQ_BASE + RQ_AT.size + k)));

/**
 * Whether the hero stands in layer `li`: the storm layer's mark (`hi`, the stack's s6.w, minus one), by which our own anvil's egg is read, and the hero's own
 * layer, since a deck that holds storms and a storm deck may both carry the mark. Every layer whose heights hold the point is added up, so a hero worked in two
 * would be laid twice. Null in a program that draws none.
 */
function heroIn(R: Reads, Q: RecipeReads, hi: Any, li: Any): Any {
  return R.hero === undefined ? null : hi.lessThan(-0.5).and(int(heroVec(Q, FIELD_LAYER_AT).z.add(0.5)).equal(li));
}

/**
 * The heights a layer's cloud is looked for between: from as far under its base as a heap's own may stand (`under`, `t11.x`) to its top; in the hero's own layer
 * (`on`) down to the hero's foot and up to its top where they reach past those.
 */
function layerSpanOf(Q: RecipeReads, on: Any, s0: Any, under: Any): { lo: Any; top: Any } {
  const lo = s0.x.sub(under);
  if (on === null) return { lo, top: s0.y };
  const f = heroVec(Q, 6);
  return { lo: select(on, min(lo, f.x), lo), top: select(on, max(s0.y, f.y), s0.y) };
}

/** What the hero's own layer hands its light steps and its bake beside the egg (`pk.w`): one, that it is its layer; nought in every other. */
function heroMarkOf(on: Any): Any {
  return on === null ? 0 : select(on, float(1), float(0));
}

/** What a program that draws the hero knows of it at a point: the cut's part, and what the reader of its field is handed. */
interface HeroAt extends FieldCut<Any> {
  r: Any[];
}
/** How far along x or z a point stands from the storm's core, whose place (`at`) is counted from the camera as the point's is. */
const fromCore = (t: string, way: string, p: Any, at: Any): Any => float(p.sub(at)).toVar(`swgHero${t}${way}`);

/**
 * The hero at a point `p` (relative to the camera, as its core is written) of world height `y`, worked where `on` alone: one read of its field (`fieldReadOf`);
 * nought elsewhere, where nothing of it is read.
 */
function heroNodes(R: Reads, Q: RecipeReads, t: string, on: Any, p: Any, y: Any): HeroAt | undefined {
  if (on === null) return undefined;
  const r = Array.from({ length: FIELD_READ_VECS }, (_, k) => heroVec(Q, k));
  const out = { r } as HeroAt;
  out.H = float(0).toVar(`swgHero${t}On`);
  out.above = float(0).toVar(`swgHero${t}Over`);
  out.turns = float(0).toVar(`swgHero${t}Turns`);
  fieldGivenInto(r, out);
  If(on, () => {
    const read = (u: Any, v: Any, w: Any): Any => vec4(R.hero.sample(vec3(u, v, w)).level(0)).toVar(`swgHero${t}F`);
    const at = {} as FieldCut<Any>;
    fieldReadOf(HERO_NODE, (name, v) => float(v).toVar(`swg${t}${name}`), fromCore(t, 'X', p.x, r[0].x), y, fromCore(t, 'Z', p.z, r[0].y), r, read, at);
    out.H.assign(at.H);
    out.above.assign(at.above);
    out.turns.assign(at.turns);
  });
  return out;
}

/**
 * The place the noise is read at for a point `p`: its own, but where a hero's cloud is what stands (`heroLeadsOf`, by the threshold met) and it is the part of the storm
 * that turns (`FieldCut.turns`) the place its turn and its bands ask for, worked there alone.
 */
function noisePlaceOf(t: string, p: Any, y: Any, thr: Any, hero?: HeroAt): Any {
  if (hero === undefined) return p;
  const at = vec3(p).toVar(`swgHero${t}At`);
  If(heroLeadsOf(SHAPE_NODE, hero, thr).mul(hero.turns).greaterThan(0), () => {
    const off = {} as FieldTurn<Any>;
    fieldTurnOf(HERO_NODE, (name, v) => float(v).toVar(`swg${t}${name}`), fromCore(t, 'TurnX', p.x, hero.r[0].x), y, fromCore(t, 'TurnZ', p.z, hero.r[0].y), hero.r, off);
    at.addAssign(vec3(off.turnX, 0, off.turnZ));
  });
  return at;
}

/** The cut at a point of a place's column before any noise is read (`recipeCutWiredOf`): its column, its frame, the threshold, the anvil's lean. */
function cutFrameNodes(Q: RecipeReads, t: string, y: Any, place: RecipePlace<Any>, hero?: HeroCut<Any>): { col: RecipeColumn<Any>; fr: RecipeFrame<Any>; thr: Any; leanK: Any; an: RecipeAnvil<Any> } {
  const keep = (name: string, v: Any): Any => float(v).toVar(`swgCloud${t}${name}`);
  // Step 3's part 5: the storm anvil's lanes (the cut's array's storm block, cb[6] and cb[7]), so `recipeCutWiredOf` lays the anvil by the
  // place's egg (nought outside every egg and every storm layer: the cut to the bit).
  const rqA = (k: number): Any => vec4(Q.rq.element(int(k).add(RQ_BASE)));
  // (Row 24a's item 7: a place handed no egg, the calm program's, takes no lanes, and the cut lays no anvil.)
  const QA = place.egg === undefined ? Q : { ...Q, ra: rqA(RQ_AT.cb + 6), rb: rqA(RQ_AT.cb + 7) };
  const an = {} as RecipeAnvil<Any>;
  const wired = recipeCutWiredOf(SHAPE_NODE, keep, y, place, QA, { col: {} as RecipeColumn<Any>, frame: {} as RecipeFrame<Any>, anvil: an } as RecipeWired<Any>, hero);
  // (Inside a hero storm the place's density goes toward the hero's own, by H.)
  if (hero) place.density = float(coreMixOf(SHAPE_NODE, place.density, hero.density, hero.H)).toVar(`swgCloud${t}HeroD`);
  const thr = float(wired.frame.threshold).toVar(`swgCloud${t}Thr`);
  const leanK = float(wired.frame.lean).toVar(`swgCloud${t}Lean`);
  if (an.A === undefined) an.A = float(0);
  return { col: wired.col, fr: wired.frame, thr, leanK, an };
}

/**
 * Where the threshold lets anything through: the shape volume at the world place (its own offset, our slow warp of the outlines,
 * our anvil's lean), his low cloud, his detail (the full form wherever the low cloud stands; the light steps' only where `det` says
 * the view ray still lets enough through), then by `recipeDensityWiredOf` his rise against the column, "Solidity" and the core's
 * weight (the types' density and the wetness by the cloud's depth inside, `recipeCoreOf`), times our sigma, the layer's own density
 * and the reach's fade. Built inside the caller's branch.
 */
function cutValueNodes(R: Reads, Q: RecipeReads, t: string, full: boolean, li: Any, p: Any, y: Any, det: Any, far: Any, s0: Any, rc: Any, place: RecipePlace<Any>, f: { col: RecipeColumn<Any>; fr: RecipeFrame<Any>; thr: Any; leanK: Any; an: RecipeAnvil<Any> }, skin: Any): { pd: Any; l3: Any; ext: Any; fadeK: Any } {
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
  // Lean with the wind and Stretch along the layer's axis (`lx`): the shape's read moved upwind by the lean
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
  // our sigma) times his rise, "Solidity" and the core's weight (`recipeDensityWiredOf`): the types' extra density and our
  // wetness laid on the cloud by its depth inside (`l3`, nought at the skin), never on the whole cloud evenly.
  const fadeK = float(1).sub(smoothstep(rc.y, rc.x, far)).toVar(`swgCloud${t}FadeK`);
  const ext = s0.z.mul(P.pl0.x).toVar(`swgCloud${t}Ext`);
  const pd = float(recipeDensityWiredOf(SHAPE_NODE, val, l3, f.col, place, Q)).mul(ext).mul(fadeK).toVar(`swgCloud${t}D`);
  return { pd, l3, ext, fadeK };
}

/**
 * The cut on our map in one layer at a view-ray point (after the method of the 2016 Stingray clouds plugin and post; `cloudRecipe.ts`'
 * functions handed the march's node operations), the full form's (the march's samples), its sums into
 * ours' records as ours' layers add theirs, so our march and our light take it as they take ours (`densityFn`, whose layer loop calls
 * this for every layer). The light steps take the cut apart (`cutLightFn`, the place's column, types and base
 * read at the lit sample and handed to them, each step's own cover and wetness read where it stands: the role swap and its fixer).
 *   1. The place (`cutPlaceNodes`: the map read, the types, the column, the allowance and the cut).
 *   2. The frame at the point's height (`cutFrameNodes`).
 *   3. Where the threshold lets anything through, the cloud (`cutValueNodes`).
 *   4. The full form's: the light's depth (his low cloud), and the cloud above for the sky's light (the allowance counted as cloud
 *      up the type's column, our rain belly in a tall column's lowest third).
 */
function cutLayerOf(R: Reads, Q0: RecipeReads, tag: string, at: CutAt, sum: CutSums): void {
  const P = R.prof;
  const { li, p, y, far, s0, s1, rc, hi } = at;
  const t = `${tag}C`;
  const { place, sheet, own, skin } = cutPlaceNodes(R, Q0, t, li, p, y, s0, s1, hi);
  // The cut's lanes for this layer and place (the place's own Carving, Wispy edges and Solidity, the layer's tiles,
  // soft base, thin below, wetness dials, lean and stretch; read only where the layer holds its own, `own`).
  const Q = sheetLanesOf(Q0, t, li, sheet, own);
  const hero = heroNodes(R, Q, t, heroIn(R, Q, hi, li), p, y);
  const f = cutFrameNodes(Q, t, y, place, hero);
  const ac = float(max(f.fr.altCov, f.fr.anvilW)).toVar(`swgCloud${t}Ac`);
  // The sky's fill from the cut (`recipeCoverOf`): the allowance. (Its cover met, 1 less the threshold, is read by nothing: the growth
  // over clear map it stopped is out.)
  const cv = recipeCoverOf(SHAPE_NODE, f.thr, place.x, {} as RecipeCover<Any>);
  If(f.thr.lessThan(0.9999), () => {
    const v = cutValueNodes(R, Q, t, true, li, noisePlaceOf(t, p, y, f.thr, hero), y, null, far, s0, rc, place, f, skin);
    const col = f.col;
    sum.sigma.addAssign(v.pd);
    sum.hw.addAssign(v.pd.mul(col.alt));
    if (sum.dimW) {
      sum.dimW.addAssign(v.pd.mul(v.l3));
      // The cloud over the point for the sky's light: the allowance counted as cloud at our extinction up the type's column (to its
      // curve's end), and our rain belly in a tall column's lowest third. A column's estimate, not a point's: it takes "Solidity"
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
      // And the hero storm's own cloud over the point.
      if (hero) sum.upTau.addAssign(extCol.mul(R.l8.y).mul(hero.above).mul(v.fadeK));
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
    const far = reachFar(R, p).toVar('swgCloudLCFar');
    // (The hero in the lit sample's own layer, by the mark handed over, its field read at each step's own point.)
    const onH = R.hero === undefined ? null : pk.w.greaterThan(0.5);
    const span = layerSpanOf(Q0, onH, s0, R.t11.x);
    If(y.greaterThan(span.lo).and(y.lessThan(span.top)).and(far.lessThan(rc.x)), () => {
      const place = placeOfVecs(pa, pb);
      // Step 3's part 5: the lit sample's storm anvil's egg (`pk.x`) and part 6's stretch (`pk.yz`), handed with the place (none in
      // row 24a's calm program).
      if (R.anvil !== false) place.egg = pk.x;
      // The lit sample's place's own Carving, Wispy edges and Solidity (`ps.xyz`), the layer's own lanes (its three
      // vectors read once at the lit sample and handed in, `lz`, `lw`, `lx`). The quiet re-timing: the layer's lanes flag rides in
      // `ps.w` (the lean and the stretch worked only where it says so).
      const Q = sheetLanesWith(Q0, ps, lz, lw, lx, ps.w);
      const hero = heroNodes(R, Q, 'LC', onH, p, y);
      const f = cutFrameNodes(Q, 'LC', y, place, hero);
      If(f.thr.lessThan(0.9999), () => {
        out.assign(cutValueNodes(R, Q, 'LC', false, li, noisePlaceOf('LC', p, y, f.thr, hero), y, det, far, s0, rc, place, f, pk.yz).pd);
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
 * The bake at a lit sample `p` (relative to the camera) of world height `y`: `r`, from the depths `T`, the near grid's R where the sample
 * stands inside it (by a cell), else the far grid's, nought past both (one filtered tap and a choice of channel, `bakePartOf`), the depth
 * from the live steps to the reach; and the light's far part (wave 7), from the reach to the top, from one filtered tap of the light `L`:
 * `e`, the far grid's e^(-strength x G) as the bake worked it in each cell and blended it with its neighbours' (never e to the minus of a
 * depth blended here, which is black at a small share of a deep cell: a far cloud's shadow ran along the cells in squares), and `g`,
 * strength x G blended by the same weights, one and nought past the far grid. Read in a bake program alone.
 */
function bakeReadNodes(T: Any, L: Any, B: BakeNodes, p: Any, y: Any): { r: Any; e: Any; g: Any } {
  const out = float(0).toVar('swgBakeR');
  const outE = float(1).toVar('swgBakeE');
  const outG = float(0).toVar('swgBakeG');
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
  }).ElseIf(inFar, () => {
    out.assign(vec4(T.sample(uvF).level(0)).z);
  });
  If(inFar, () => {
    // (The clouds' own stretch stands `cloudsAt` slices up from the ground's, in the depths' own coordinates.)
    const t = vec4(L.sample(uvF.add(vec3(0, 0, BAKE_L.cloudsAt / BAKE_L.depth))).level(0)).toVar('swgBakeTl');
    outE.assign(t.z);
    outG.assign(t.w);
  });
  return { r: out, e: outE, g: outG };
}

/**
 * The bake's densities `T` at a point `q` relative to the camera, of world height `y`: how much a metre of cloud there takes from the light that crosses it, the near grid's
 * inside it by a cell, else the far grid's; nought past both and over the top. The bake reads its own once a program, its values `named` there; a program that reads them at
 * many places (`cloudGlowGrid.ts`) takes them without names, which may stand once in a program. `rounded`, the far grid is read by a cubic B-spline: eight filtered taps
 * where the plain read has one. Its cells are half a kilometre wide and many depths of cloud thick, so between two of them a cloud's outline is a cell's own straight side and
 * corner: a storm lit from behind stood in blocks at thirty kilometres, and so read its heaps are round.
 */
function bakeDensityNodes(T: Any, B: BakeNodes, q: Any, y: Any, named: boolean, rounded = false): Any {
  const as = (name: string): string | undefined => (named ? name : undefined);
  const v = float(0).toVar(as('swgBakeDr'));
  const yq = y.toVar(as('swgBakeYq'));
  const wN = yq.sub(B.bk2.x).div(B.bk2.y.mul(B.bk3.w)).toVar(as('swgBakeWn'));
  If(wN.greaterThanEqual(0).and(wN.lessThanEqual(BAKE_GRIDS.near.slices - 1)), () => {
    const nx = q.x.sub(B.bk0.x).div(B.bk2.y).toVar(as('swgBakeQnx'));
    const nz = q.z.sub(B.bk0.y).div(B.bk2.y).toVar(as('swgBakeQnz'));
    If(max(abs(nx.add(0.5)), abs(nz.add(0.5))).lessThan(BAKE_WINDOW), () => {
      const pn = bakePartOf(JUMP_NODE, wN, BAKE_GRIDS.near.slices, BAKE_D.nearStride, BAKE_D.nearParts, BAKE_D.depth, 0, { c: null, z: null } as Any);
      const tv = vec4(T.sample(vec3(bakeAcross(nx, nz, B.bk0), pn.z)).level(0)).toVar(as('swgBakeDn'));
      const c = float(pn.c);
      v.assign(select(c.lessThan(0.5), tv.x, select(c.lessThan(1.5), tv.y, tv.z)));
    }).Else(() => {
      const fx = q.x.sub(B.bk1.x).div(B.bk2.z).toVar(as('swgBakeQfx'));
      const fz = q.z.sub(B.bk1.y).div(B.bk2.z).toVar(as('swgBakeQfz'));
      If(max(abs(fx.add(0.5)), abs(fz.add(0.5))).lessThan(BAKE_WINDOW), () => {
        const F = BAKE_GRIDS.far.slices;
        const tap = (ax: Any, az: Any, w: Any): Any => vec4(T.sample(vec3(bakeAcross(ax, az, B.bk1), bakePartOf(JUMP_NODE, w, F, F, 1, BAKE_D.depth, 0, { c: null, z: null } as Any).z)).level(0)).w;
        const wF = yq.sub(B.bk2.x).div(B.bk2.z.mul(B.bk3.w));
        if (!rounded) v.assign(tap(fx, fz, wF));
        else {
          const [X, Z, W] = [fx, fz, wF].map((a) => roundTapsOf<Any>(SHEET_NODE, a));
          const level = (w: Any): Any => mix(mix(tap(X.first, Z.first, w), tap(X.second, Z.first, w), X.share), mix(tap(X.first, Z.second, w), tap(X.second, Z.second, w), X.share), Z.share);
          v.assign(mix(level(W.first), level(W.second), W.share));
        }
      });
    });
  });
  return v;
}

/**
 * What the composite's twin with ships' and bolts' light and a storm's flash is handed, and the computes of its grid: the operations they are written over and, for a program, the
 * bake's densities and the grid.
 */
const GLOW_SOURCE: GlowSource = {
  o: SHEET_NODE,
  bake: (g) => {
    const T = texture3D(BAKE_PICTURES.densities);
    const B = bakeUniformNodes(g);
    return { at: (q, y) => bakeDensityNodes(T, B, q, y, false), round: (q, y) => bakeDensityNodes(T, B, q, y, false, true) };
  },
  grid: () => glowGridNodes(SHEET_NODE),
  outline: outlineNodes,
};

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
 * height `y` by the light steps' own code at the cell's own point (its place by `cutPlaceNodes`, its own cover and wetness by
 * `recipeCoverWiredOf`, the cut by `cutLightFn` with his detail read: stage 0's correction, without which the far part was 1.5 to 2.1 times
 * too deep), so a cell is the light steps' own density there, never a copy of it.
 */
function bakeDensityFn(R: Reads, Q: RecipeReads, cutL: Any): Any {
  const face = R.face;
  return Fn((args: Any[]) => {
    const [p, y] = [...args];
    const sum = float(0).toVar('swgBakeSum');
    const far = length(p).toVar('swgBakeFar');
    Loop({ start: int(0), end: int(face.frame.x), type: 'int', condition: '<', name: 'bl' }, ({ bl }: Any) => {
      const s0 = vec4(face.slot(bl, 0)).toVar('swgBakeS0');
      const s1 = vec4(face.slot(bl, 1)).toVar('swgBakeS1');
      const rcP = vec4(R.rch.element(bl));
      // (The stack's s6.w: minus one a storm layer, for the place's storm read.)
      const hiP = float(vec4(face.slot(bl, 6)).w).toVar('swgBakeHi');
      const onH = heroIn(R, Q, hiP, bl);
      const span = layerSpanOf(Q, onH, s0, R.t11.x);
      If(s1.w.greaterThan(0.5).and(y.greaterThan(span.lo)).and(y.lessThan(span.top)).and(far.lessThan(rcP.x)), () => {
        const pc = cutPlaceNodes(R, Q, 'BK', bl, p, y, s0, s1, hiP);
        const pl = pc.place;
        const pa = vec4(pl.base, pl.height, pl.W, pl.wet).toVar('swgBakePA');
        const pb = vec4(pl.gs, pl.ge, pl.typeV, pl.density).toVar('swgBakePB');
        const ps = vec4(pc.sheet, pc.own).toVar('swgBakePS');
        const lsv = layerSheetVecs(Q, 'BKL', bl, pc.own);
        const pk = (pl.egg !== undefined ? vec4(pl.egg, pc.skin.x, pc.skin.y, heroMarkOf(onH)) : vec4(0, 0, 0, 0)).toVar('swgBakePK');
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
    ],
  });
}

/**
 * The compute that writes a hero storm's field into `out` (`cloudHeroField.ts`): a point an invocation, whole rows of height from the one its box says on, each the
 * storm's own rule (`heroPointOf`) at the point's place. `shape` the storm's packed shape.
 */
export function heroFieldCompute(out: WEBGPU.Storage3DTexture, shape: THREE.Texture): Any {
  const ARR = uniformArray([...HERO_FIELD_U.h, ...HERO_FIELD_U.rows], 'vec4').setGroup(renderGroup);
  const S = texture3D(shape);
  return Fn(() => {
    const vec = (k: number): Any => vec4(ARR.element(int(k)));
    const h = Array.from({ length: HERO_VECS + FIELD_BOX_VECS }, (_, k) => vec(k));
    const rows = Array.from({ length: HERO_ROWS }, (_, k) => vec(HERO_VECS + FIELD_BOX_VECS + k));
    const i = int(globalId.x).toVar('swgFieldI');
    const j = int(globalId.y).toVar('swgFieldJ');
    const k = int(globalId.z).add(int(h[FIELD_FROM_AT].z.add(0.5))).toVar('swgFieldK');
    const keep = (name: string, v: Any): Any => float(v).toVar(`swgField${name}`);
    let n = 0;
    const read = (u: Any, v: Any, w: Any, want: Any, none: Any): Any => {
      const x = float(none).toVar(`swgFieldR${n++}`);
      If(want.greaterThan(0), () => {
        x.assign(vec4(S.sample(vec3(u, v, w)).level(0)).x);
      });
      return x;
    };
    const p = {} as FieldPoint<Any>;
    fieldPointOf(HERO_NODE, keep, float(i), float(j), float(k), h, rows, read, p);
    storageTexture3D(out, ivec3(i, j, k), vec4(p.tower, p.anvil, p.base, p.over)).toWriteOnly().toStack();
  })().computeKernel([...FIELD_GROUP]);
}

/** What the bake's computes read: the march's own sources less the scene. */
export interface BakeSources {
  noise: CloudNoise;
  face: CloudMapFace;
  recipe: RecipeNoise;
  /** A hero storm's field, in the computes that hold one alone. */
  hero?: THREE.Texture;
}

/**
 * The light form's density for a compute (the bake's and the clouds' shadow's check's): the march's own reads and uniforms made
 * as nodes of its own (a compute reads the very `CLOUD_U` vectors the march does) and `bakeDensityFn` over them; `g` the render group's
 * uniform maker. `cellOf` makes the function, and is called inside the compute that uses it, so each build of it has its own
 * (`marchGraph`'s `out` says why).
 */
function lightFormOf(u: CloudMarchUniforms, s: BakeSources): { g: (v: unknown) => Any; cellOf: () => Any } {
  const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
  const A = MARCH_ARRAYS;
  const ARR = uniformArray(s.hero ? marchArrayListHero() : marchArrayList0(), 'vec4').setGroup(renderGroup);
  const view = (base: number): Any => ({ element: (i: Any): Any => ARR.element(int(i).add(int(base))) });
  const curl = texture(s.noise.curl);
  const prof = { pl0: g(u.pl0), pl2: g(u.pl2), pl3: g(u.pl3), pl4: g(u.pl4) };
  const RCH = view(A.rch);
  const R: Reads = { face: s.face, curl, off2: view(A.off2), streak: view(A.streak), l5: g(u.l5), rch: RCH, l8: g(u.l8), l9: g(u.l9), l11: g(u.l11), t11: g(u.t11), prof, hero: s.hero ? texture3D(s.hero) : undefined };
  const Q = recipeReadsOf(s.recipe, g, RCH);
  return { g, cellOf: () => bakeDensityFn(R, Q, cutLightFn(R, Q)) };
}

/**
 * Row 24a's item 8's check (debugging's alone, built at its first ask): a grid of `SUN_CHECK_N`² points round the clouds' camera on a level
 * plane (`SUN_CHECK_U.ck0`: the spacing, the plane's world height, the truth's steps; its last lane is read by nothing), each written (the
 * truth's depth: the bake's own cell density, the cut's light form, `lightFormOf`, marched from the point toward the light to the stack's
 * top in that many steps, at most `SUN_CHECK_REACH` along it, both at the clouds' scale (`ck1`, written at the ask); what the bake lets
 * through, the strength in it, read as a lit fragment reads it, through the readers' own picture and `sunBakeLightNodes`; 0; 0). The
 * proofs' mean |ΔT|, edge widths and pictures are made from its read-back.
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
/** With `sheet` the truth holds the high clouds' sheet too, as the bake's light then does. */
export function sunCheckCompute(u: CloudMarchUniforms, s: BakeSources, sheet: SheetSource | null = null): Any {
  const { g, cellOf } = lightFormOf(u, s);
  const S = cloudSunUniformNodes();
  const P0 = g(u.p0);
  const C = g(SUN_CHECK_U.ck0);
  const C1 = g(SUN_CHECK_U.ck1);
  const n = SUN_CHECK_N;
  const MOST = 1024;
  return Fn(() => {
    const cellD = cellOf();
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
        truth.addAssign(float(cellD(q, yq)).mul(ds));
      });
      if (sheet !== null) truth.addAssign(sheetShadeAt(sheet, p, L, sp));
    });
    // (Its own names: three renames a name met twice in a program, with a warning.)
    const a = float(sunBakeLightNodes(S.tex, S, p, y, 'KA')).toVar('swgSkA');
    storageTexture3D(sunCheckPictureOf(), ivec3(i, j, int(0)), vec4(truth, a, 0, 0)).toWriteOnly().toStack();
  })().computeKernel([64]);
}

/**
 * Row 24a's item 8's check, `twin`: the card's own bake column (read through the very nodes a lit fragment reads) held to the call-free
 * twin (`cloudSunNum`) at every point, over the bake's light read back in the check's own turn and the frame's numbers kept there
 * (written into the uniforms' objects for the twin's reads alone, in one turn, and put back). Answers the worst and mean |ΔT|, what gets
 * through on the card less the twin's; a half float's own step near 1 is 0.0005. On asking only.
 */
async function sunTwinAgainst(v: Float32Array, spacing: number, y: number, kept: THREE.Vector4[], bakeRaw: Any[], halfOf: (raw: Any, count: number) => Float32Array): Promise<Record<string, unknown>> {
  const per = BAKE_N * BAKE_N * 4;
  const bake = bakeRaw.length === BAKE_L.depth ? new Float32Array(per * BAKE_L.depth) : null;
  if (bake) for (let k = 0; k < BAKE_L.depth; k++) bake.set(halfOf(bakeRaw[k], per), k * per);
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
      let sum = 0;
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          SUN_TWIN_IN[0] = (i - (n - 1) / 2) * spacing;
          SUN_TWIN_IN[1] = y - cy;
          SUN_TWIN_IN[2] = (j - (n - 1) / 2) * spacing;
          SUN_TWIN_IN[3] = y;
          cloudSunNum();
          const d = Math.abs(SUN_TWIN_OUT[0] - v[(j * n + i) * 4 + 1]);
          sum += d;
          if (d > worst) worst = d;
        }
      }
      res.bake = { worstT: Number(worst.toPrecision(3)), meanT: Number((sum / (n * n)).toPrecision(3)) };
    }
  } finally {
    live.forEach((x, i) => x.copy(now[i]));
    SUN_TWIN.bake = picture;
  }
  return res;
}

/**
 * Row 24a's item 3: the bake's three computes (`cloudBakeGpu.ts`' `CloudBake` dispatches them), all over the frame's lines (`BAKE_U.lines`,
 * a row or a column of stored cells, every slice), an invocation a texel of the picture each writes, its four channels together:
 *   - **the densities**: each channel's cell (near slices in 0 to 2, far in 3: `BAKE_D`) by `bakeDensityFn` at its lattice point;
 *   - **the depths**: each channel's cell (`BAKE_R`: near R in 0 and 1, far R and O in 2, far G in 3) marched through the densities,
 *     R toward the light from a tenth of the reach to the reach in `BAKE_READS` reads, G from the reach to where the light's line
 *     leaves the top or the far grid's window (or `longReach`) in reads by that line's length, a far cell apart at the most, O
 *     straight up to the top a near cell a read; each read the near grid's densities where the point stands inside it by a cell,
 *     else the far grid's, nought past both and over the top;
 *   - **the light** (`BAKE_L`): each channel's cell and its eight neighbours across, every one its own e^(-strength x depth) (the
 *     clouds' shadow's strength, `SUN_U.cs1.w`), blended by `BAKE_SOFT`: the light is worked in each cell before anything is blended,
 *     so a deep cell's edge falls between it and an empty one, where a blend of the depth would leave it black. In its far slices from
 *     `cloudsAt` up, the clouds' own: G's light at the far part's strength (`L4.x`, "On lower clouds" times the light's height), and
 *     that strength x G by the same weights, for the light that comes through scattered (both here, so the two are always of one
 *     strength). A line baked is worked with the line on each side of it, whose blends read its depths (`BAKE_LIGHT_WIDE`).
 * The march's reads and their uniforms are its own nodes (a compute reads the very `CLOUD_U` vectors the march does).
 */
export function bakeComputes(u: CloudMarchUniforms, s: BakeSources): { dens: Any; depth: Any; light: Any; lightSheet: Any } {
  const { g, cellOf } = lightFormOf(u, s);
  const B = bakeUniformNodes(g);
  const LINES = uniformArray(BAKE_U.lines, 'vec4').setGroup(renderGroup);
  const P0 = g(u.p0);
  const T1 = g(u.t1);
  const LIGHT = g(u.light);
  const DP = BAKE_PICTURES.densities;
  const RP = BAKE_PICTURES.depths;
  const half = BAKE_N / 2;
  /**
   * A texel of a line: the line, the cell along it and the depth `k` (`per` texels a line), and the stored column and row. With `wide`
   * over 1, that many lines side by side for each of the frame's, the frame's own the middle one, wrapped as the grids are.
   */
  const texelOf = (per: number, wide = 1): { i: Any; j: Any; k: Any; ok: Any } => {
    const idx = int(instanceIndex).toVar('swgBakeIdx');
    const line = idx.div(int(per)).toVar('swgBakeLine');
    const within = idx.sub(line.mul(int(per)));
    const a = within.mod(int(BAKE_N)).toVar('swgBakeA');
    const k = within.div(int(BAKE_N)).toVar('swgBakeK');
    const own = wide > 1 ? line.div(int(wide)) : line;
    const ln = vec4(LINES.element(min(own, int(BAKE_LINES_MOST - 1)))).toVar('swgBakeLn');
    const row = ln.x.lessThan(0.5);
    const at = wide > 1 ? int(ln.y).add(line.mod(int(wide))).add(int(BAKE_N - (wide - 1) / 2)).mod(int(BAKE_N)) : int(ln.y);
    const i = select(row, a, at).toVar('swgBakeI');
    const j = select(row, at, a).toVar('swgBakeJ');
    return { i, j, k, ok: float(own).lessThan(B.bk3.x) };
  };
  /** A stored cell's lattice offset from its grid's centre (`bakeRelOf`), in cells. */
  const relOf = (i: Any, cm: Any): Any => float(i.sub(int(cm)).add(int(3 * half)).mod(int(BAKE_N)).sub(int(half)));
  const onehot = (c: Any, v: Any): Any => vec4(select(c.equal(int(0)), v, float(0)), select(c.equal(int(1)), v, float(0)), select(c.equal(int(2)), v, float(0)), select(c.equal(int(3)), v, float(0)));

  // ---- the densities
  const dens = Fn(() => {
    const cellD = cellOf();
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
          const dv = float(cellD(pp, yW)).toVar('swgBakeDv');
          out.assign(out.add(onehot(bc, dv)));
        });
      });
      storageTexture3D(DP, ivec3(t.i, t.j, t.k), out).toWriteOnly().toStack();
    });
  })().computeKernel([64]);

  // ---- the depths
  const DT = texture3D(DP);
  /** The densities at a point `q` relative to the camera. */
  const dRead = (q: Any): Any => bakeDensityNodes(DT, B, q, P0.z.add(q.y), true);
  /** How far along the light's way the far grid's window ends on one axis: the way's part `w` on it, a cell at lattice offset `at`. */
  const windowEnd = (at: Any, w: Any): Any => select(w.greaterThan(0), float(BAKE_WINDOW - 0.5).sub(at), at.add(BAKE_WINDOW + 0.5)).mul(B.bk2.z).div(max(abs(w), 1e-6));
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
          // Where the light's line from the cell leaves the grids' top (the light under the horizon: never) or the far grid's window (every
          // read past it is nought), capped by `longReach` (bk3.y).
          const tTop = select(Ld.y.greaterThan(1e-3), B.bk2.w.sub(yW).div(max(Ld.y, 1e-3)), float(1e9));
          const tOut = min(windowEnd(relOf(t.i, B.bk1.z), Ld.x), windowEnd(relOf(t.j, B.bk1.w), Ld.z));
          const gEnd = max(min(min(tTop, tOut), B.bk3.y), reach).toVar('swgBakeGEnd');
          // G's reads, by its line's length: a far cell apart at the most (farther apart, a low sun's line steps over whole clouds and a
          // cell is lit or black by where its reads fell: square shadows), and never fewer than R's, which a short line takes at any sun
          // (near the grids' top or the window's edge, and nearly every one under a high sun, where fewer read worse).
          const gCount = int(ceil(max(gEnd.sub(reach).div(B.bk2.z), BAKE_READS)));
          const from = select(isG, reach, select(isO, float(0), reach.mul(BAKE_FROM))).toVar('swgBakeFrom');
          const to = select(isG, gEnd, select(isO, max(B.bk2.w.sub(yW), 0), reach));
          const count = select(isO, int(ceil(max(B.bk2.w.sub(yW), 0).div(B.bk2.y.mul(B.bk3.w)))), select(isG, gCount, int(BAKE_READS))).toVar('swgBakeCount');
          const ds = select(isO, B.bk2.y.mul(B.bk3.w), to.sub(from).mul(select(isG, float(1).div(float(count)), float(1 / BAKE_READS)))).toVar('swgBakeDs');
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

  // ---- the light
  const RT = texture3D(RP);
  const CS1 = g(SUN_U.cs1);
  const L4 = g(u.l4);
  // The light's program, and its twin for a sky with the high clouds' sheet (`sheet`): the sheet is in none of the bake's densities, so its
  // shade goes in here, the last program, where the light on its way to each cell of the far grid crosses it (`sheetShadeAt`). In the far
  // grid's channels alone (2 and 3), since every reader takes one of them: the ground near the camera the near grid's light times channel 3,
  // past it channel 2, the clouds the far part's pair.
  const lightOf = (sheet: SheetSource | null): Any => Fn(() => {
    const t = texelOf(BAKE_N * BAKE_L.depth, BAKE_LIGHT_WIDE);
    If(t.ok, () => {
      const out = vec4(0, 0, 0, 0).toVar('swgBakeLOut');
      const N = int(BAKE_N);
      // Whether channels 2 and 3 hold the clouds' own here, and the far grid's slice they are worked from.
      const clouds = t.k.greaterThanEqual(int(BAKE_L.cloudsAt)).toVar('swgBakeLc');
      const kf = select(clouds, t.k.sub(int(BAKE_L.cloudsAt)), t.k).toVar('swgBakeLk');
      const by = vec4(CS1.w, CS1.w, select(clouds, L4.x, CS1.w), CS1.w).negate().toVar('swgBakeLs');
      for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
          const w = (a === 0 ? 1 - 2 * BAKE_SOFT : BAKE_SOFT) * (b === 0 ? 1 - 2 * BAKE_SOFT : BAKE_SOFT);
          const i = t.i.add(int(BAKE_N + a)).mod(N).toVar(`swgBakeLi${a + 1}${b + 1}`);
          const j = t.j.add(int(BAKE_N + b)).mod(N).toVar(`swgBakeLj${a + 1}${b + 1}`);
          const d = vec4(RT.load(ivec3(i, j, t.k))).toVar(`swgBakeL${a + 1}${b + 1}`);
          const f = vec4(RT.load(ivec3(i, j, kf))).toVar(`swgBakeLf${a + 1}${b + 1}`);
          const e = exp(vec4(d.x, d.y, select(clouds, f.w, f.z.add(f.w)), f.w).mul(by)).toVar(`swgBakeLe${a + 1}${b + 1}`);
          out.addAssign(vec4(e.x, e.y, e.z, select(clouds, f.w.mul(L4.x), e.w)).mul(w));
        }
      }
      if (sheet !== null) {
        const cell = B.bk2.z;
        const rel = vec3(B.bk1.x.add(relOf(t.i, B.bk1.z).mul(cell)), B.bk2.x.add(float(kf).mul(cell.mul(B.bk3.w))).sub(P0.z), B.bk1.y.add(relOf(t.j, B.bk1.w).mul(cell))).toVar('swgBakeSheetRel');
        const beam = sheetShadeAt(sheet, rel, normalize(LIGHT.xyz).toVar('swgBakeSheetL'), cell);
        const deep = beam.mul(select(clouds, L4.x, CS1.w)).toVar('swgBakeSheetD');
        const through = exp(deep.negate()).toVar('swgBakeSheetT');
        out.assign(vec4(out.x, out.y, out.z.mul(through), select(clouds, out.w.add(deep), out.w.mul(through))));
      }
      storageTexture3D(BAKE_PICTURES.light, ivec3(t.i, t.j, t.k), out).toWriteOnly().toStack();
    });
  })().computeKernel([64]);
  return { dens, depth, light: lightOf(null), lightSheet: lightOf(sheetSourceOf(s.face)) };
}

// ---------------------------------------------------------------- the march's graph

/**
 * The march's two outputs: the light and what gets through (rgba; since the clouds' rebuild's wave 6 the alpha is what the ray hands
 * on, `handedOnOf`, eased to nothing at the march's stop); the distances in kilometres and the ray's drift (m/s, x and z, its clouds'
 * own layer's, weighed by each step's own opacity, his). The distances: the haze's mean cloud distance (weighed by what reaches the
 * eye), then his reprojection point under the fill-in (`historyPointOf`: from the steps past the near cut, the ray's first step or the
 * near fog's reach, `nearCutOf`, signed under nought where fog stood within the cut and the ray ends past it) or the ray's end with it
 * off.
 */
const TRACE_OUT = struct({ light: 'vec4', dist: 'vec4' });

/** A value that is not a number or is infinite (the f32's exponent field filled: WGSL has no `isnan` that holds). */
const notFinite = (x: Any): Any => floatBitsToUint(x).bitAnd(uint(0x7f800000)).equal(uint(0x7f800000));

/** What a march graph reads beside the kept numbers: the scene's depth, the noise, the map's face. */
export interface MarchSources {
  depth: THREE.Texture;
  /**
   * The cabin wave: the scene's see-through layer (`airSee.ts`), whose alpha's sign marks a surface inside (under nought: a building's
   * rooms, a ship's rooms and cockpit frame), read at the depth's four texels.
   */
  see: THREE.Texture;
  reversed: boolean;
  noise: CloudNoise;
  face: CloudMapFace;
  /** The one model: his noise set, which the cut reads (made with the clouds' first graphs, baked behind the loading screen). */
  recipe: RecipeNoise;
  /** Row 24a's item 3: the bake's pictures, read by a bake program alone (`MarchVariant.bake`): its depths and its light (`BAKE_PICTURES`). */
  bake?: { readonly depths: THREE.Texture; readonly light: THREE.Texture };
  /** A hero storm's field (`cloudHeroFieldGpu.ts`), read by a hero's program alone (`MarchVariant.hero`). */
  hero?: THREE.Texture;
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
 * Row 24a: what else a march program is built with beside the light reads.
 */
export interface MarchVariant {
  /**
   * Row 24a's item 3, the light bake: 0 today's light march; 1 to 3 the bake's program, its first one, two or three cone steps live
   * (`BAKE_PICKS`: Low's, Medium's and High's first part, to the third's end, 180 m of 1,800) and then one read of the bake's depth from
   * there to the reach (`bakeReadNodes`) for every layer at once, no further step written; the sky's openness read with it (item 6); and
   * since wave 7 the far grid's G past the reach with them, kept apart for the light's far part (its strength a lane, no variant).
   */
  readonly bake: number;
  /**
   * Row 24a's item 7 (his decision of 6 December): the calm program, built without the storm anvil's code (`Reads.anvil`), for the frames
   * no storm layer stands in (`STORM_COUNT` nought), where every egg is nought and its code gives nought to the bit. Absent or false: the
   * anvil's code built, as every program before it.
   */
  readonly calm?: boolean;
  /**
   * The empty-air jump (3 December): the program with the jump written in (`jumpWalkFn` and its dry landing), drawn in place of its
   * twin without it while the jump's lane is on (`CLOUD_U.l12.x` over 1.5, `writeWayInto`'s). Absent or false: the program without
   * the jump, to the text. It rides the variant as `calm` does, so the callers and their pinned call keep their form.
   */
  readonly jump?: boolean;
  /** The hero storm's program (`cloudHero.ts`), drawn while one stands within the storm layer's reach. Absent or false: nothing of the hero in it, to the text. */
  readonly hero?: boolean;
  /**
   * The march for a kept picture (`cloudKeptGpu.ts`): one walk a dot, from the picture's own place along the dot's own way, between two distances
   * along the ground, in steps of its own (`keptStepOf`) with a sample at one share of each, no scene in front and no jump over empty air. Everything a sample reads and
   * how it is lit are the lines the sky's own march has. Absent or false: nothing of it in the program, to the text.
   */
  readonly kept?: boolean;
  /** The march begun at a distance along the ground (`KEPT_U.walk.x`) from a kept picture's own place and else as it is: what such a picture is held against. Debugging's alone; absent or false: nothing of it, to the text. */
  readonly past?: boolean;
  /**
   * The walk ended at the border (`cloudBorder.ts`) and the kept pictures past it laid after (`laidOf`): drawn in place of its twin without them while a set of them is laid, and
   * only then. Absent or false: every cloud walked and nothing of either in the program, to the text.
   */
  readonly laid?: boolean;
}

/**
 * The clouds' consolidation, C2.4: the ray's light values, the same at every pixel of a frame, worked once a frame by a compute of one
 * thread (`lightValuesCompute`, built with the march in `build`, its landing among the march's, dispatched before the march each frame,
 * so no program reads it unwritten) into three vectors the march reads: (the sky's light from above and the far side with the night's
 * floor, `ambUp`; the multiple scattering at the camera along the night light's way, `msCamL`), (the sunward sky's, `ambSun`; 0) and (each
 * sun's light on level ground through the air, `sunGround`; 0). Their nodes are `lightValuesOf`'s, the very expressions each pixel worked.
 */
export const LIGHT_VALUES = new WEBGPU.StorageBufferAttribute(new Float32Array(12), 4);
/** They as a graph reads them. */
const lightValuesNode = (): Any => storage(LIGHT_VALUES, 'vec4', 3).toReadOnly().setGroup(renderGroup);
/** The light values' one thread (a workgroup of one), its dispatch kept (nothing made a frame). */
const LIGHT_DISPATCH: [number, number, number] = [1, 1, 1];

/** The ray's light values as nodes (C2.4: the compute's; the march's own before it), named as the march named them. */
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
export const MARCH_PLAIN: MarchVariant = { bake: 0 };
/**
 * Row 24a's item 7: whether the calm program is drawn while no storm layer stands (`MarchVariant.calm`, `__debug.clouds({ calm })`; on: off
 * holds the anvil's program in every sky, for the bench).
 */
export const MARCH_ASK = { calm: true };
/** Row 24a's item 7: a variant's calm twin (its program without the storm anvil's code). */
const calmOf = (v: MarchVariant): MarchVariant => ({ ...v, calm: true });
/** The empty-air jump: a variant's twin with the jump written in. */
const jumpOf = (v: MarchVariant): MarchVariant => ({ ...v, jump: true });
/** A variant's twin that draws a hero storm. */
const heroOf = (v: MarchVariant): MarchVariant => ({ ...v, hero: true });
/** A variant's twin that draws the kept pictures of the far clouds. */
const keptOf = (v: MarchVariant): MarchVariant => ({ ...v, kept: true });
/** A variant's twin that lays the kept pictures past its walk. */
const laidOf = (v: MarchVariant): MarchVariant => ({ ...v, laid: true });

/** Pass 3, wave 2 (maker B): one over pi, the floor's light into a sky radiance. */
const INV_PI = 1 / Math.PI;

/**
 * The march (the full-screen draw into the trace). Every picture read inside its loops is at a named level; its loop is built
 * to `CLOUD_STEPS_MOST` and walks the steps `writeWayInto` writes of it (`CLOUD_TUNE.raisedSteps`), so a change of steps builds nothing.
 * The one model (3 December): one program; its density (`densityFn`) draws every layer by the cut on our map (`cutLayerOf`).
 * The role swap: the light march takes the cut apart (`cutLightFn`), each layer's column, types and base read at the lit sample and
 * handed to its light steps, each step reading its own cover and wetness (the role swap's fixer).
 * After the method of the 2016 Stingray clouds plugin and post: the step loop holds his even steps over the bands' own length within
 * `evenReach`, the start offset the frame's, the band jumping at no step's cost, one full density call a step and the lit arm, and
 * far steps past the even part.
 */
export function marchGraph(u: CloudMarchUniforms, s: MarchSources, reads = LIGHT_READS_ALL, v: MarchVariant = MARCH_PLAIN): ChainGraph {
  const tables = AIR.tables;
  if (!tables) throw new Error('the clouds march through the air: its tables must exist first');
  CLOUD_MARCH_STATS.built++;
  // (A kept picture's program reads no scene: open sky stands for it, whatever it was handed.)
  if (v.kept === true) s = { ...s, ...KEPT_OPEN };
  // (The frame's timers sum the march by this name; a hero's program has its own, so the count of a march without one, `countMarch`, stays that.)
  const m = chainMaterial(v.hero === true ? 'fx.gpu.clouds.march-hero' : 'fx.gpu.clouds.march');
  if (v.kept === true) m.name = v.hero === true ? 'fx.gpu.clouds.kept-hero' : 'fx.gpu.clouds.kept';
  // (Its twin that lays the pictures is one of theirs: refused, every cloud is walked by the one that stands.)
  if (v.laid === true) m.name = v.hero === true ? 'fx.gpu.clouds.kept-march-hero' : 'fx.gpu.clouds.kept-march';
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
  const L2 = g(u.l2);
  const L3 = g(u.l3);
  const L4 = g(u.l4);
  const L5 = g(u.l5);
  const LIGHT = g(u.light);
  // Pass 3, wave 2 (maker B, the night): the floor's sky radiance and the drama now.
  const NIGHT = g(u.night);
  // Row 24a, item 1: the per-frame arrays are views of one uniform array (`cloudArrays.ts`, the same vectors): each uniform array was
  // a uniform buffer of its own, and the march stood at the card's twelve. A view reads its array's base plus the index it read
  // before. (A read-only storage buffer timed dearer: see there.)
  const A = MARCH_ARRAYS;
  const withHero = v.hero === true;
  if (withHero && (!s.hero || v.calm === true)) throw new Error('a program that draws a hero storm reads its field, and is never the calm one');
  const ARR = uniformArray(v.kept === true ? marchArrayListKept(withHero) : withHero ? marchArrayListHero() : marchArrayList0(), 'vec4').setGroup(renderGroup);
  const view = (base: number, _vs: THREE.Vector4[]): Any => ({ element: (i: Any): Any => ARR.element(int(i).add(int(base))) });
  const OFF2 = view(A.off2, u.off2);
  const STREAK = view(A.streak, u.streak);
  // Pass 3, wave 2 (maker T): the tier's steps, each layer's reach and band, the fill-in's frame (`CLOUD_RU.ru`, `qs`).
  // (A kept picture's steps are its own; Ultra's light step more, `st.z`, is every program's, so a cloud is lit alike on both sides of the border.)
  const stNow = g(u.st);
  const ST = v.kept === true ? vec4(0, 0, stNow.z, 0) : stNow;
  // The one model: the cut's own vectors (`RECIPE_U.rq`) ride after the layers' reaches in this one array (read by reference, so
  // each keeps its own writer): every uniform array is a binding, and ours' body beside the cut bound thirteen of the card's twelve.
  const RCH = view(A.rch, u.rch);
  const RU = g(CLOUD_RU.ru);
  const QS = g(CLOUD_RU.qs);
  const depth = texture(s.depth);
  // The cabin wave: the scene's see-through layer, its alpha's sign the inside mark (`airSee.ts`), read where the depth is.
  const see = texture(s.see);
  const curl = texture(s.noise.curl);
  // The blue-noise mask the far steps' fraction is read from (its value plus the far phase, `jit`), and each four by four tile's shift
  // of its near start shares (its value at the tile's place, `tileShareOf`).
  const blue = texture(blueNoiseTexture());
  // The look wave, round 1: the light's new numbers and the sky's light numbers.
  const L7 = g(u.l7);
  const L8 = g(u.l8);
  // The look wave, round 2: the map read's, the motion's and the colour's numbers.
  const L9 = g(u.l9);
  const L11 = g(u.l11);
  // The look wave, round 3: the octaves' gain (`l12.w`).
  const L12 = g(u.l12);
  // Pass 3, W2b part C: the map's base channel's scale.
  const T11 = g(u.t11);
  // The near fog's reach (`t14.x`, the near cut's floor) and the far steps (`t14.yzw`).
  const T14 = g(u.t14);
  // Row 24a's item 3: the bake's depths, its light and its frame, bound by a bake program alone (today's programs bind nothing more).
  if (v.bake > 0 && !s.bake) throw new Error('a bake program reads the bake: its pictures must be handed in');
  const BKT = v.bake > 0 ? texture3D(s.bake!.depths) : null;
  const BKL = v.bake > 0 ? texture3D(s.bake!.light) : null;
  const BK = v.bake > 0 ? bakeUniformNodes(g) : (null as unknown as BakeNodes);
  // The extinction and the light by depth's dials (the shape proof's).
  const prof = { pl0: g(u.pl0), pl2: g(u.pl2), pl3: g(u.pl3), pl4: g(u.pl4) };
  const face = s.face;
  // The border of the clouds that are walked, in the programs that lay the pictures past it alone.
  const BD = v.laid === true ? u.bd.map((x) => g(x)) : null;
  const kept = v.kept === true ? keptNodes(g) : null;
  const R: Reads = { face, curl, off2: OFF2, streak: STREAK, l5: L5, rch: RCH, l8: L8, l9: L9, l11: L11, t11: T11, prof, anvil: v.calm !== true, hero: withHero ? texture3D(s.hero!) : undefined, from: kept === null ? undefined : kept.eye, layers: BD === null ? undefined : () => int(BD[2].z) };
  // The cut's reads, and the density (the cut on our map, every layer).
  const Q = recipeReadsOf(s.recipe, g, RCH);
  // The light terms by depth read the look's dials (`ambientDepthOf`, `depthGlowOf`).
  const plookL = profileLookNodes(prof);
  const n = tables.nodes;
  // The colour wave (pass 3, W1): the shade's numbers (the octaves' ramp and the ground's bounce) and the ground's albedo.
  const L13 = g(u.l13);
  const G0 = g(u.g0);
  // The moon wave (M1): the night body's lit part, seven records (`writeLitFrame`), for its phases averaged over it.
  const LP = u.lp.map((x) => g(x));
  // The light's dials as the graph reads them, once for both programs (with the skip and without): every phase of a ray is worked
  // from this one record (`phaseRay`, below).
  const look = { spikeG: L2.x, draineG: L2.y, draineAlpha: L13.x, draineShare: L2.z, octaveExtinction: L3.x, octaveLight: L3.y, octavePhase: L3.z, powder: L3.w, octaveGain: L12.w };
  // The empty-air jump (3 December, `cloudJump.ts`), a function of the program with the jump written in
  // (`MarchVariant.jump`), called only where its lane says so (L12.x over 1.5). The walk across empty air: from `t0`, never past `tLim`,
  // cell after cell of each layer's grid along the ray's read place (leaned as every map read is), each layer proving its stretch empty
  // from its cell's bound (`jumpFreeOf`, `jumpZoneOf`, `jumpCellOf`, `jumpLayerOf`), at most `JUMP_CELLS_MOST` cells: vec4(how far the air
  // is proven empty, where a test that failed could next pass, 0, 0). Built only in the program with the jump.
  const jump = v.jump === true;
  // A kept picture's own numbers, and the distance a march past one begins at. (Neither with the jump: its walk is the lens's.)
  if ((v.kept === true || v.past === true) && jump) throw new Error('a kept picture, and the march past one, take no jump over empty air');
  const PAST = v.past === true ? { eye: g(KEPT_U.eye), walk: g(KEPT_U.walk) } : null;
  const jumpWalkOf = !jump
    ? null
    : (): Any => Fn((args: Any[]) => {
        const [t0, tLim, dirJ, dyJ] = [...args];
        const camY = P0.z;
        const tA = float(t0).toVar('swgJumpTA');
        const block = float(t0).toVar('swgJumpBlock');
        const done = float(0).toVar('swgJumpDone');
        Loop({ start: int(0), end: int(JUMP_CELLS_MOST), type: 'int', condition: '<', name: 'jk' }, () => {
          If(done.greaterThan(0.5), () => {
            Break();
          });
          const e = float(JUMP_BIG).toVar('swgJumpE');
          const blk = float(tA).toVar('swgJumpBlk');
          Loop({ start: int(0), end: layersOf(R), type: 'int', condition: '<', name: 'jl' }, ({ jl }: Any) => {
            const s0 = vec4(face.slot(jl, 0)).toVar('swgJumpS0');
            const on = select(float(vec4(face.slot(jl, 1)).w).greaterThan(0.5), float(1), float(0)).toVar('swgJumpOn');
            const reach = float(vec4(RCH.element(jl)).x).toVar('swgJumpReach');
            const spanH = layerSpanOf(Q, R.hero === undefined ? null : heroIn(R, Q, float(vec4(face.slot(jl, 6)).w), jl), s0, T11.x);
            const bandLo = spanH.lo.toVar('swgJumpBandLo');
            If(float(jumpFreeOf(JUMP_NODE, tA, camY, dyJ, bandLo, spanH.top, reach, on)).lessThan(0.5), () => {
              // The read's place unwarped (the density's lean: downwind by the height over the layer's base), and how it moves a metre on.
              const wv = vec4(face.slot(jl, 3)).zw;
              const wl = length(wv);
              const wd = wv.div(max(wl, 1e-3)).toVar('swgJumpWd');
              const lk = L9.x.mul(min(wl.mul(0.1), 2)).toVar('swgJumpLk');
              const yA = camY.add(dyJ.mul(tA));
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
              const r = jumpLayerOf(JUMP_NODE, tA, tX, camY, dyJ, lo, hi, bandLo, spanH.top, reach, on, { e: null, block: null } as Any);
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
    // The program's own functions are made here, once for each build of it. Three keeps a function's text by the node it was made as,
    // with the first program's names for its uniforms in it; a program built again over the same nodes (the Shadows switch changes every
    // program's key) numbers its uniforms anew, so a function made outside would name what the second program does not hold.
    const dens = densityFn(R, Q);
    const cutL = cutLightFn(R, Q);
    const jumpWalkFn = jumpWalkOf === null ? null : jumpWalkOf();
    // His part 8: which trace pixel this one marches. Under the fill-in (`RU.x` 1) each texel of the quarter target is a four by four
    // of the trace and marches the frame's place in it (`QS.zw`, the same in every tile, walked in the Bayer order: `BAYER_ORDER`);
    // else each texel is its own trace pixel.
    const quarter = RU.x.greaterThan(0.5);
    const tq = floor(uv().mul(select(quarter, QS.xy, TR.xy))).toVar('swgCloudTq');
    const tp = select(quarter, tq.mul(4).add(QS.zw), tq);
    // (After the round's check: each place's start offset share, for the fill-in off; below.)
    const BAYER_K = array(BAYER_SHARE.map((v) => float(v))).toConst('swgCloudBayer');
    const st = sightAt(tp, TR.xy).toVar('swgCloudSt');
    // The ray: its way in the world, from the lens.
    const ndc = ndcOf(st).toVar('swgCloudNdc');
    const dir = sightWayOf(ndc, P1, TURN).toVar('swgCloudDir');
    // The scene under this trace pixel (`sightFarInto`). The cabin wave: and its farthest pixel's place, where the inside test below reads its mark.
    const far = float(0).toVar('swgCloudFar');
    const farAt = ivec2(0).toVar('swgCloudFarAt');
    sightFarInto(far, farAt, st, ndc, { depth, p0: P0, p1: P1, reversed: s.reversed });
    const maxT = min(far, T1.y).toVar('swgCloudMaxT');
    // The cabin wave: a ray that ends on a surface signed inside (the see-through layer's sign under nought at that farthest pixel: a
    // building's rooms, a ship's rooms and its cockpit frame, `markSeeInside`, the people aboard, `markSeePerson`), within the inside's
    // reach of the camera (T11.w, the frame's `insideReach`: nought, so never, unless the camera is in a ship's rooms, at a cockpit's
    // eye or in a building), carries no cloud. The air in a closed room or cockpit holds none, and the clouds' light never sees the hull
    // (`regroup\cause-inside.md`). Its end is still the surface's, so the history and the composite take it as any ray that met no
    // cloud. Rays through the glass (it writes no depth: the outdoors behind it is the farthest pixel) and every ray while the camera is
    // outside march as before, so the hull cuts no hole in the cloud seen from without. The layer is read once, at that pixel, and only
    // for a ray that ends within the reach (none outdoors); it is a nearest picture read by `load`, so it takes no sampler.
    const inside = float(0).toVar('swgCloudInside');
    If(far.lessThan(T11.w), () => {
      inside.assign(select(float(see.load(farAt).w).lessThan(0), float(1), float(0)));
    });
    // (A kept picture's look: the dot's own way in place of the lens's. Nothing stands in front of its clouds: the depth handed to its program is
    // open sky, `KEPT_OPEN`.)
    const own = kept === null ? null : kept.look();
    if (own !== null) dir.assign(own.dir);
    const camY = P0.z;
    // A point's world height (the decks are flat: the look wave's curved decks, `curveRadius`, shipped off and were removed in
    // the shape rebuild's step 2).
    const heightOf = (q: Any): Any => camY.add(q.y);
    // The bands along the ray: each one's stretch of it (t0, t1) within the band's own reach, empty where the band is not or the ray
    // misses it. His part 2: the stretches are not cut at the scene's surface, so a ray's even steps are the same length whatever
    // stands in front of the clouds; the march stops at the surface (`maxT`) as it walks, its last step cut there (the loop's end).
    const bands = int(face.frame.y);
    const iv: Any[] = [];
    const tEnter = float(1e9).toVar('swgCloudTIn');
    // The ray's height step from its way.
    const dyOf = (d: Any, tag: string): Any => select(abs(d.y).lessThan(1e-5), select(d.y.lessThan(0), float(-1e-5), float(1e-5)), d.y).toVar(`swgCloudDy${tag}`);
    const dy = dyOf(dir, '');
    const cutTo: { from: Any; to: Any } | null = own ?? (PAST === null ? null : { from: keptMeetOf(KEPT_NODE, PAST.eye.x.negate(), float(0), PAST.eye.z.negate(), dir.x, dir.y, dir.z, PAST.walk.x, float(0)).toVar('swgCloudPastFrom'), to: float(1e9) });
    // One band's stretch of the ray, worked before the loop and carried across it.
    const bandIvOf = (b: number, dyB: Any, tag: string): Any => {
      const band = vec4(face.band(int(b))).toVar(`swgCloudB${tag}${b}`);
      // Pass 3, wave 2 (maker T): a band reaches as far as the farthest-reaching layer standing in it (a storm deck's 80 km,
      // the rest 50), so a sky with towers in its low deck walks no farther through its high one. The clouds' consolidation, C2.3:
      // worked once a frame on the CPU from the same numbers, rounded as the card rounds them (`bandReachInto`), into the band's
      // third lane.
      const rb: Any = band.z;
      // (A kept picture's looks set out from its own place: the band seen from there.)
      if (kept !== null) band.assign(vec4(band.xy.sub(kept.eye.y), band.zw));
      const ta = band.x.sub(camY).div(dyB);
      const tb = band.y.sub(camY).div(dyB);
      const a0 = max(min(ta, tb), 0);
      const a1 = min(max(ta, tb), rb);
      const ok = int(b).lessThan(bands).and(a1.greaterThan(a0));
      const at = vec2(select(ok, a0, float(1e9)), select(ok, a1, float(-1))).toVar(`swgCloudIv${tag}${b}`);
      // (And of the band only what lies between its two distances; the march past one's, from its distance on.)
      if (cutTo !== null) at.assign(select(min(at.y, cutTo.to).greaterThan(max(at.x, cutTo.from)), vec2(max(at.x, cutTo.from), min(at.y, cutTo.to)), vec2(1e9, -1)));
      return at;
    };
    // The ray's in-band length within today's reach (the bands never overlap: merged where they touch, `packBands`).
    const inBand = float(0).toVar('swgCloudInBand');
    for (let b = 0; b < CLOUD_LAYER_MAX; b++) {
      const v = bandIvOf(b, dy, '');
      iv.push(v);
      tEnter.assign(min(tEnter, v.x));
      inBand.addAssign(max(v.y.sub(v.x), 0));
    }
    // His parts 2, 3 and 6: his march. The ray's steps (256 at the most steps) spread evenly over the lesser of its in-band length and
    // `evenReach` (T0.y, times the scale), every step the same length. How far into its own step each even sample sits, in order. Its
    // place's Bayer value over sixteen (the frame's place's, `RU.y`, under the fill-in, where the pixel marched is the frame's place;
    // its own place's, `BAYER_SHARE`, with the fill-in off), so the sixteen pixels of a four by four sample sixteen even places through
    // every step, where his 5 m start offset moved them by a sliver of a step and left the even steps' slices whole. That share turned
    // round by whole sixteenths by its four by four tile's own value in the far steps' blue-noise mask (read at the tile's place over
    // the mask, so neither the frame nor the march moves it) times `tileShift` (T0.x), wrapped to one (`tileShareOf`): the rays marched
    // in one frame do not share one offset, every share is still one of the sixteen, and each tile's sixteen places still take all
    // sixteen (at `tileShift` 0 the place's share itself, to the bit). That times `startShare` (T0.z), and nought with `jitter` off
    // (TR.w): the ray's start share, `startAt`, held (a pixel's own ray keeps it; under the fill-in the neighbours' rays it leans toward
    // between its own frames change share each frame, `startShare`'s note). Last, in the step's lead and the dry step's below, that
    // faded by where each even step starts (`steadyShareOf`, the steady samples' reach in T11.z): nought within the reach, so the
    // samples near the camera hold still at their steps' starts on every frame whatever their tile, and whole from twice it, where the
    // tile's share alone sets them (at `steadyNear` 0 the start share itself, to the bit). The far steps keep their own fraction.
    const steps = int(mix(ST.y, ST.x, clamp(abs(dir.y).mul(2), 0, 1)));
    const evenLen = min(inBand, T0.y).toVar('swgCloudEvenLen');
    const ds = evenLen.div(max(float(steps), 1)).toVar('swgCloudDs');
    const placeIn = fract(tp.mul(0.25)).mul(4);
    const ownShare = float(BAYER_K.element(int(placeIn.y.mul(4).add(placeIn.x))));
    const tile = floor(tp.mul(0.25));
    const tileBlue = float(blue.load(ivec2(tile.x.mod(BLUE_SIZE), tile.y.mod(BLUE_SIZE))).x);
    const startAt = T0.z.mul(tileShareOf(JUMP_NODE, select(quarter, RU.y, ownShare), tileBlue, T0.x)).mul(select(TR.w.greaterThan(0.5), float(1), float(0))).toVar('swgCloudStartAt');
    // (A kept picture has none of these, `ST` being nought in its program: its steps are the ones past them, `farN`, each as long as its own
    // numbers say (`keptStepsOf`), never by the far steps' rule, a sample at the same share of every one, `jit`.)
    const ownSteps = kept === null ? null : kept.steps(inBand, tEnter, own!.from);
    // The light: the air's numbers this frame, the ambient about the sky at the camera, the multiple scattering at the camera.
    const Ldir = normalize(LIGHT.xyz).toVar('swgCloudLDir');
    // The clouds' consolidation, C2.4: the ray's light values the same at every pixel are read from the frame's compute
    // (`LIGHT_VALUES`, worked by `lightValuesOf`'s very expressions).
    const LV = lightValuesNode();
    const lv0 = vec4(LV.element(int(0))).toVar('swgCloudLv0');
    // The look wave, round 1: the ambient in two parts, the zenith's and the far side's (with the night's floor) and the sun's
    // side's, so the light march's depth can take the sunward sky from a cloud's shaded side (`skyBorrow`).
    const ambUp = lv0.xyz.toVar('swgCloudAmb');
    const ambSun = vec4(LV.element(int(1))).xyz.toVar('swgCloudAmbSun');
    // The colour wave (pass 3, W1): the ground's light thrown up into a base (`groundBounce`, L13.w), once a ray: the ground's
    // albedo (the air record's, G0) times each sun's light on level ground through the air over pi (a Lambert ground's
    // radiance), nought with the suns down.
    const sunGround = vec4(LV.element(int(2))).xyz;
    const bounce = G0.xyz.mul(sunGround).mul(INV_PI).mul(L13.w).toVar('swgCloudBounce');
    // The look wave, round 1: the angle terms once a ray (the cosines and each body's octaves' phases are the same at
    // every sample of it), the rim lobe in single scattering.
    const phaseRay = (dirB: Any, tag: string): Any[] => rayPhasesOf(LIGHT_NODE, look, dot(dir, dirB), L7.x, L7.y, [0, 0, 0, 0]).map((v: Any, k: number) => float(v).toVar(`swgCloudPh${tag}${k}`));
    const phS = phaseRay(n.sunDir, 'S');
    const phS2 = phaseRay(n.sun2Dir, 'S2');
    const phM = phaseRay(n.moonDir, 'M');
    // The moon wave (M1): the night body's four phases averaged over its lit part (its disc, its phase and its lit side) in place of its
    // middle's, once a ray, eased in by the frame's gate (`LP[0].w`: its size from 2 to 3 degrees across, the night, its lit share);
    // at a gate of nought the branch is not taken and they stay the point's to the bit. The sun's are never touched.
    litPhasesInto(LIT_NODE, look, LP, [dir.x, dir.y, dir.z], L7.x, L7.y, phM.map((v: Any) => ({ get: () => v, set: (w: Any) => v.assign(w) })));
    const cL = dot(dir, Ldir).toVar('swgCloudCL');
    // Pass 3, wave 2 (maker B, the night): the height ratio read along the night light's way (the sun by day, to the bit; the
    // moon by night), never the sun's under the horizon, whose multiple scattering is nought at night (the read-back's).
    const msCamL = lv0.w.toVar('swgCloudMsCam');
    const stored = storedOf().toVar('swgCloudStored');
    // (A kept picture's own, the same for all its pieces.)
    if (kept !== null) stored.assign(kept.stored());
    const T = float(1).toVar('swgCloudT');
    const L = vec3(0).toVar('swgCloudL');
    // (What gets through each of a kept picture's four lines, the next step's line first: each step takes the first and puts it back last.)
    const through = kept === null ? null : vec4(1).toVar('swgKeptThrough');
    // (A kept picture's depth and its middle layer's share, weighed as the haze's distance below; it has no history to find a place in.)
    const deepSum = kept === null ? null : float(0).toVar('swgKeptDeep');
    const middleSum = kept === null ? null : float(0).toVar('swgKeptMiddle');
    // His part 11: his reprojection point, each step's distance weighed by its own opacity (not by what of it reaches the eye), and the
    // drift beside it, weighed the same (the resolve's). The clouds' rebuild, waves 6 and 6b: the point from the steps past the near
    // cut alone (`nearCutOf`: the ray's first step, or the near fog's reach read from T14.x where the ray enters its first band within
    // it and the step is the shorter; `pastShareOf`, `historyPointOf`): inside fog the fog's own few metres placed the far clouds'
    // outlines seen through it, and a first sample at the camera (a start share of nought) put the point at 0 m. The opacity of every
    // step is still summed (`wSum`) for the drift and for the mark of fog within the cut (on a ray that ends past it).
    const nearCut = float(nearCutOf(JUMP_NODE, tEnter, ds, T14.x)).toVar('swgCloudNearCut');
    const pastD = float(0).toVar('swgCloudPastD');
    const pastW = float(0).toVar('swgCloudPastW');
    const wSum = float(0).toVar('swgCloudWSum');
    const vSum = vec2(0).toVar('swgCloudVSum');
    // After the round's check: the haze's own distance, as it stood before this version (our haze unchanged, the plan's list): each
    // step's distance weighed by what of it reaches the eye, T(1 - e), whose weights sum to what the ray let go, 1 - T, so one value
    // more is carried, not two. His point is the history's alone (`resolveGraph` reprojects by it), this the composite's and the motion's.
    const hSum = float(0).toVar('swgCloudHSum');
    // Past the even part (the ray's first `evenReach` of in-band length, its even steps over it), the same ray goes on through its bands
    // to their reach (`reach`, a storm layer's `stormReach`) in far steps: `grow` (T0.w) of the step's distance from the lens, never
    // under `nearStep` (T14.y) nor over `farStep` (T14.z), each times the scale but the share; at most `farSteps` (T1.x) of them. Each
    // far sample sits the far fraction (`jit`, below; `jitter` 0: the step's middle) into its own step. The far part starts where
    // the even part's last step ended (the even length, carried past the gaps), so no stretch of band is marched twice or skipped.
    // The far steps' rule is `farStepOf`: raised where the steps left would not reach the ray's end (`endT`, its last band's end within
    // the reach or the scene's surface), so the clouds are never cut short of it, and held to `stepGrowth` (T14.w) over the step before,
    // so the join with the even steps eases in.
    // The far fraction is the pixel's blue-noise value plus the far steps' phase (`tr.z`, `writeFarPhase`: the golden ratio's R1 step on
    // the count of this pixel's marches), wrapped to one. A value held alone sampled each pixel's far clouds at the same place in every
    // step for good, a fixed grit no history can average; every pixel moves on by the same phase each time it is marched, so neighbours
    // still differ by their mask's values and each pixel's far history (`freshFar`) blends fractions spread evenly through the step.
    // The one variable: the march's far steps and the skip's dry far steps read it alike, so the skip lands where the march without it
    // stands at every phase.
    const jit = select(TR.w.greaterThan(0.5), fract(float(blue.load(ivec2(tp.x.mod(BLUE_SIZE), tp.y.mod(BLUE_SIZE))).x).add(TR.z)), float(0.5)).toVar('swgCloudJit');
    if (kept !== null) jit.assign(kept.share);
    const farN = ownSteps !== null ? ownSteps.n : int(T1.x);
    const endT = min(maxT, iv.reduce((a: Any, v: Any) => max(a, v.y), float(0))).toVar('swgCloudEndT');
    // The sample along the ray (the entry to start), the rest of its step past it (in-band metres: the next step starts there), and
    // its step's length (the even step, then each far one's own); the end of the band it stands in, and its start (the entry, then
    // each band the sample is carried into: the last step's cut sample is held in it, below).
    const t = float(tEnter).toVar('swgCloudTT');
    const rest = float(0).toVar('swgCloudRest');
    const dsNow = float(ds).toVar('swgCloudDsNow');
    const bandEnd = float(-1).toVar('swgCloudEnd');
    const bandFrom = float(tEnter).toVar('swgCloudBandFrom');
    for (const v of iv) {
      If(tEnter.greaterThanEqual(v.x).and(tEnter.lessThan(v.y)), () => {
        bandEnd.assign(v.y);
      });
    }
    // Where this look's walk ends short of all that (`cloudBorder.ts`): at the border, on a look at the sky (one that ends on land, a roof or a ship is walked to it, since a
    // kept picture holds no edge of theirs), and where it leaves the heights the walk's own layers stand between, which end under a far storm's top. Its steps are as long as
    // with no border and stand where they stood, so a cloud that comes in over the border is met where it was, and nothing within moves as a storm comes or goes past it.
    // (`sky`: asked of two numbers the loop holds already, since one more kept for each look through its every step costs a seventh of the march in a calm sky.)
    const walk =
      BD === null
        ? null
        : (() => {
            const places: BorderPlaces<Any> = {
              a: { x: BD[0].x, y: BD[4].x, z: BD[0].y, share: BD[1].z },
              b: { x: BD[0].z, y: BD[4].y, z: BD[0].w, share: BD[1].w },
              from: BD[1].x,
              to: BD[1].y,
              tall: BD[2].w,
            };
            const sky = sightIsSky(maxT, T1.y).and(dir.y.greaterThanEqual(BD[3].z));
            const ends = select(sky.and(BD[3].y.greaterThan(0.5)), borderEndOf(KEPT_NODE, places, dir.x, dir.y, dir.z), float(BORDER_NEVER));
            return { places, sky, whole: BD[3].x, end: min(maxT, min(ends, borderClimbOf(KEPT_NODE, camY, BD[2].x, BD[2].y, dy))).toVar('swgCloudWalkEnd') };
          })();
    const walkEnd = walk === null ? maxT : walk.end;
    // The empty-air jump (in the program with it written in alone): the distance from which the next test of the air ahead may pass (a
    // test that fails says where), and the steps the dry landing has taken (each one of the ray's own, counted as the march counts it:
    // the step's index along the ray is the loop's plus these).
    const jumpAt = jump ? float(0).toVar('swgCloudJumpAt') : null;
    const skipped = jump ? int(0).toVar('swgCloudSkipped') : null;
    If(tEnter.lessThan(walkEnd).and(evenLen.greaterThan(0)).and(inside.lessThan(0.5)), () => {
      Loop({ start: int(0), end: int(kept !== null ? KEPT_STEPS_MOST : CLOUD_STEPS_MOST + FAR_STEPS_MOST), type: 'int', condition: '<', name: 'cs' }, ({ cs: csL }: Any) => {
        // The empty-air jump (3 December, `cloudJump.ts`; in the program with it written in alone): where the map's
        // bound proves the air ahead empty in every layer, the ray takes its own steps dry over it (no density read: the steps it skips
        // held empty samples, which change nothing but the ray's place), each by the very expressions its step takes below (the even step,
        // or `farStepOf` by the steps left, the sample's share into it), up to the last whose sample stands in the proven air; so the ray
        // stands on the very step the march without the jump reaches. A test that fails says where the next may pass. Only on every
        // `JUMP_EVERY`-th step of the loop, the same step for every ray: a test that one lane of a workgroup takes costs every lane its
        // time (`cloudJump.ts`' note); and only on a step the ray still takes (the step's own end below). The steps are the even ones and
        // the far ones sized by the steps left, so each dry step is counted.
        if (jump)
          If(L12.x.greaterThan(1.5).and(t.greaterThanEqual(jumpAt)).and(csL.mod(int(JUMP_EVERY)).equal(int(0))).and(csL.add(skipped).lessThan(steps.add(farN))).and(T.greaterThanEqual(T1.w)), () => {
            const jr = vec4(jumpWalkFn!(t, min(bandEnd, walkEnd).sub(1), dir, dy)).toVar('swgCloudJr');
            jumpAt!.assign(jr.y);
            Loop({ start: int(0), end: int(CLOUD_STEPS_MOST + FAR_STEPS_MOST), type: 'int', condition: '<', name: 'jd' }, () => {
              const k = int(csL.add(skipped)).toVar('swgCloudDryK');
              If(k.greaterThanEqual(steps.add(farN)), () => {
                Break();
              });
              const farD = k.greaterThanEqual(steps);
              const lenD = float(ds).toVar('swgCloudDryLen');
              If(farD, () => {
                lenD.assign(farStepOf(JUMP_NODE, t.add(rest), T0.w, T14.y, T14.z, dsNow, T14.w, endT, float(steps.add(farN).sub(k))));
              });
              const leadD = lenD.mul(select(farD, jit, steadyShareOf(JUMP_NODE, startAt, t.add(rest), T11.z))).toVar('swgCloudDryLead');
              const tn = t.add(rest.add(leadD)).toVar('swgCloudDryT');
              // (The walk's limit stands a metre short of the band's end and the ray's: a dry step is never carried past its band and
              // never ends the ray. At or past the proven end the step is marched: the walk proves the air in [t, end) empty, not its
              // end, and a walk that proves nothing answers the ray's own place, where a first step at share nought puts its sample.)
              If(tn.greaterThanEqual(jr.x), () => {
                Break();
              });
              t.assign(tn);
              rest.assign(lenD.sub(leadD));
              dsNow.assign(lenD);
              skipped!.addAssign(1);
            });
          });
        // The step's index along the ray: the loop's, plus the dry steps the jump took (the jump's program alone, a variable worked after
        // them; the program without the jump reads the loop's index itself).
        const cs = jump ? int(csL.add(skipped)).toVar('swgCloudCs') : csL;
        // The ray's steps, the even ones and the far ones, and its end once it lets through under `minTransmittance` (0.001, his).
        If(cs.greaterThanEqual(steps.add(farN)).or((through === null ? T : max(max(through.x, through.y), max(through.z, through.w))).lessThan(T1.w)), () => {
          Break();
        });
        if (through !== null) T.assign(through.x);
        // The next step: in the even part the even step, its sample the start share into it (the k-th (k + share) steps into the bands),
        // faded by where the step starts (`steadyShareOf`: nought within the steady samples' reach, T11.z, whole from twice it; the step
        // itself unmoved, so the steps tile the ray); past it a far step, its length by where it starts along the ray (this sample and
        // the rest of its step: a gap jumped in between is not counted, so a far step after a gap is sized a little short), its sample
        // the far fraction (`jit`) into it, whatever the steady samples' reach.
        // The far step by `farStepOf`: the rule, raised to reach `endT` in the far steps left (this one counted), held to `stepGrowth`
        // over the step before (`dsNow`, the even step for the first).
        const far = cs.greaterThanEqual(steps);
        const len = float(ds).toVar('swgCloudLen');
        If(far, () => {
          len.assign(farStepOf(JUMP_NODE, t.add(rest), T0.w, T14.y, T14.z, dsNow, T14.w, endT, float(steps.add(farN).sub(cs))));
        });
        if (ownSteps !== null) len.assign(ownSteps.next());
        const lead = len.mul(select(far, jit, steadyShareOf(JUMP_NODE, startAt, t.add(rest), T11.z))).toVar('swgCloudLead');
        t.addAssign(rest.add(lead));
        rest.assign(len.sub(lead));
        dsNow.assign(len);
        // Past its band's end the rest of the step is carried into the next band along the ray: the gaps between layers cost no step
        // and no length (his shell is one band; ours are the stack's). A carry past a thin band goes on into the next.
        Loop({ start: int(0), end: int(CLOUD_LAYER_MAX), type: 'int', condition: '<', name: 'cb' }, () => {
          If(t.lessThan(bandEnd), () => {
            Break();
          });
          const nx = float(1e9).toVar('swgCloudNx');
          const ne = float(-1).toVar('swgCloudNe');
          for (const v of iv) {
            If(v.x.greaterThanEqual(bandEnd).and(v.x.lessThan(nx)), () => {
              nx.assign(v.x);
              ne.assign(v.y);
            });
          }
          const none = nx.greaterThan(1e8);
          t.assign(select(none, float(1e9), nx.add(t.sub(bandEnd))));
          bandEnd.assign(select(none, float(2e9), ne));
          bandFrom.assign(nx);
        });
        // ...and the ray ends past its last band or at the scene's surface: once its step starts there (the sample less its lead).
        // The cabin wave, its cause 1: the last step is cut at the surface, as the march before his cut it (dbe428c's stretches and
        // steps held to the scene's surface): a step that reaches past it counts only the metres up to it (`cut`), and its sample sits
        // its own share into those metres (the share it took of its whole step: at its step's start within the steady samples' reach,
        // `steadyShareOf`), so a sample behind the surface whose step starts in front of it is counted too. A step carried over a gap
        // between bands is placed past the gap whole, so its share of the metres cut may fall before the band it was carried into,
        // in the gap, where nothing is counted: that sample is held to the band's start (`bandFrom`). Every step that ends at or before
        // the surface is the step it was, to the bit (`over` nought: its whole length, its own sample, the place less nought, which never
        // stands before its band). Uncut, the one sample before a wall counted its whole step's fog and light, 47 m on a level ray
        // however near the wall stood. (Nine operations a step, no branch and no read: the sample's place is its own less its lead's
        // share of the metres cut, the same as its step's start plus its share of the metres left.)
        const stepFrom = t.sub(lead).toVar('swgCloudFrom');
        If(stepFrom.greaterThanEqual(walkEnd), () => {
          Break();
        });
        const over = max(t.add(rest).sub(maxT), 0).toVar('swgCloudOver');
        // (A kept picture's step stands for its own line's next stretch, as long as every line's step together.)
        const cut = (kept !== null ? dsNow.mul(KEPT_LINES) : dsNow.sub(over)).toVar('swgCloudCut');
        const tm = max(t.sub(lead.mul(over).div(len)), bandFrom).toVar('swgCloudTm');
        const p = dir.mul(tm).toVar('swgCloudP');
        // (Every place the march reads is metres from the camera: a kept picture's looks set out from its own.)
        if (kept !== null) p.addAssign(kept.eye.add(kept.aside(dir, csL, tm)));
        const y = heightOf(p).toVar('swgCloudY');
        // The step's one full density call (part 4).
        const d = vec4(dens(p, y)).toVar('swgCloudDen');
        // (A picture's own: what it takes of it.)
        if (kept !== null) d.x.mulAssign(kept.taken(p));
        const sig = d.x;
        // Lit only where the density is not nought (part 4). (And, in a kept picture, where its line still lets something through: the others may go on.)
        If(through === null ? sig.greaterThan(1e-7) : sig.greaterThan(1e-7).and(T.greaterThanEqual(T1.w)), () => {
          // The light march: six steps in a cone toward the light and one far, the cut's light steps at each. The look wave, round 1:
          // the depth over its first three steps (about a tenth of its reach) kept for the rims and the glow.
          const tau = float(0).toVar('swgCloudTau');
          const tauN = float(0).toVar('swgCloudTauN');
          // The cut: the light march's samples read his detail only while the view ray still lets more than 1 - `shadeDetail` through (his
          // rule; ours' layers read nothing of it).
          const detL = float(select(T.greaterThan(Q.re.w), float(1), float(0))).toVar('swgCloudRDet');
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
          // Each light step's place and length: the cone's six, Ultra's eighth (`ST.z`, in the cone past the sixth, the far one then
          // shorter) and the far step on the light's own axis from the cone's end to the reach. The clouds' consolidation, C3.4: a run of
          // the cone's kernel steps (the bake's picks, `lightPicksOf`'s, the cone's six) is one loop whose body is each caller's once, each
          // step's middle, length and kernel read from two small constant arrays made from the same `LIGHT_STEPS` numbers in the same order
          // (written out, each caller's whole body was compiled once a step); the steps whose shape differs (Ultra's eighth and the far
          // step) stay written out. `each` is handed the step's number where it is written out, or the loop's run (`LightRun`) inside it.
          const lightSteps = (each: (lp: Any, len: Any, k: number, run: LightRun | null) => void): void => {
            let prevEnd = 0;
            const kernelRun = (picks: readonly number[]): void => {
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
                each(p.add(Ldir.mul(dist)).add(s.xyz.mul(dist.mul(L4.w))), T1.z.mul(LN.element(ls)), -1, run);
              });
            };
            // Row 24a's item 3, the light bake: its live steps alone, to the third's end (`BAKE_PICKS`); the rest is the bake's one read below.
            if (v.bake > 0) {
              kernelRun(BAKE_PICKS[liveStepsOf(v.bake)]);
              return;
            }
            if (!whole) {
              kernelRun(lightPicksOf(reads));
              each(p.add(Ldir.mul(T1.z.mul((prevEnd + 1) * 0.5))), T1.z.mul(1 - prevEnd), cone + 1, null);
              return;
            }
            kernelRun(Array.from({ length: cone }, (_, k) => k));
            const last = prevEnd;
            If(xOn, () => {
              const xm = (last + LIGHT_EXTRA.end) * 0.5;
              const kv = LIGHT_EXTRA.kernel;
              const dist = T1.z.mul(xm);
              each(p.add(Ldir.mul(dist)).add(vec3(kv[0], kv[1], kv[2]).mul(dist.mul(L4.w))), T1.z.mul(LIGHT_EXTRA.end - last), cone, null);
            });
            const from = select(xOn, float(LIGHT_EXTRA.end), float(last));
            each(p.add(Ldir.mul(T1.z.mul(from.add(1).mul(0.5)))), T1.z.mul(float(1).sub(from)), cone + 1, null);
          };
          // (C3.4: a step's name, its number written out or the run's `R` in the loop; and the rule of the rims' depth, `tauN`, on the step's
          // number where it is written out and on the loop's index inside the run: every depth step adds to it.)
          const stepTag = (k: number, run: LightRun | null): string => (run === null ? String(k) : 'R');
          const inDepth = (k: number, run: LightRun | null, then: () => void): void => {
            if (run === null) {
              if (k < DEPTH_STEPS) then();
            } else if (run.under >= run.n) then();
            else if (run.under > 0) If(run.i.lessThan(int(run.under)), then);
          };
          // The role swap: the cut's layers, each place's column, types and base read here, at the lit sample (the map's slow fields,
          // several to tens of km), and handed to its light steps a few hundred metres toward the light (`cutLightFn`, which reads no map);
          // its fixer: each step reads its own cover and wetness (the third slice alone), since near a whole cover the calibrated cut is
          // steep. (The lit sample's density read its place too: one more read, not shared.) Only a layer the light's reach can meet.
          Loop({ start: int(0), end: layersOf(R), type: 'int', condition: '<', name: 'lc' }, ({ lc }: Any) => {
            const s0 = vec4(face.slot(lc, 0)).toVar('swgCloudPCS0');
            const s1 = vec4(face.slot(lc, 1)).toVar('swgCloudPCS1');
            const rcP = vec4(RCH.element(lc));
            // (Step 3's part 3: the lane kept, minus one a storm layer, for the place's storm read.)
            const hiP = float(vec4(face.slot(lc, 6)).w).toVar('swgCloudPCHi');
            // (The bake's live steps: a layer met within the span its light steps reach.)
            const spanL = v.bake > 0 ? T1.z.mul(LIGHT_STEPS.ends[DEPTH_STEPS - 1]) : T1.z;
            const onH = heroIn(R, Q, hiP, lc);
            const spanH = layerSpanOf(Q, onH, s0, T11.x);
            const meets = y.add(spanL).greaterThan(spanH.lo).and(y.sub(spanL).lessThan(spanH.top));
            // (Every layer.)
            If(s1.w.greaterThan(0.5).and(meets).and(reachFar(R, p).lessThan(rcP.x)), () => {
              const pc = cutPlaceNodes(R, Q, 'PC', lc, p, y, s0, s1, hiP);
              const pl = pc.place;
              const pa = vec4(pl.base, pl.height, pl.W, pl.wet).toVar('swgCloudPCA');
              const pb = vec4(pl.gs, pl.ge, pl.typeV, pl.density).toVar('swgCloudPCB');
              // The place's own Carving, Wispy edges and Solidity, handed to its light steps with the rest; the quiet
              // re-timing: and the layer's lanes flag in w, the layer's three vectors read here only where it holds lanes of its own.
              const ps = vec4(pc.sheet, pc.own).toVar('swgCloudPCS');
              const lsv = layerSheetVecs(Q, 'PCL', lc, pc.own);
              // Step 3's parts 5 and 6: the place's storm anvil egg and stretch, handed to its light steps with the rest.
              const pk = (pl.egg !== undefined ? vec4(pl.egg, pc.skin.x, pc.skin.y, heroMarkOf(onH)) : vec4(0, 0, 0, 0)).toVar('swgCloudPCK');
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
                const e = float(cutL(lp, ly, detL, lc, vec4(pa.x, pa.y, cv.W, cv.wet), pb, ps, lsv.lz, lsv.lw, lsv.lx, pk)).mul(len);
                tau.addAssign(e);
                inDepth(k, run, () => tauN.addAssign(e));
              });
            });
          });
          // Row 24a's item 3, the light bake: the depth past the live steps (a tenth of the reach to the reach) for every layer at once, one
          // read of the bake's grids at the lit sample, into the light march's depth; and (wave 7) the far grid's depth from the reach to
          // the top, G, and what of the light it lets through, kept apart for the light's far part below, never in that depth (the octaves,
          // the glow and the sunward sky keep the live steps and R alone, as before).
          const bk = v.bake > 0 ? bakeReadNodes(BKT, BKL, BK, p, y) : null;
          if (bk !== null) tau.addAssign(bk.r);
          // Each body's light at the sample's own height through the air, through the cloud by the light march's depth: the
          // octaves' falls worked once a sample for every body, each body's phases its ray's (the look wave, round 1).
          const hKm = max(y.mul(0.001), 0.001).toVar('swgCloudHKm');
          // The colour wave: the multiple-scattering octaves eased up the layer from `octaveBase` (L13.y) at its base.
          // The shape proof: the density packs its light's depth into the cloud beside the height share (`packDimHwOf`), read apart
          // here.
          const dY = fract(d.y).toVar('swgCloudHwP');
          const dimP = floor(d.y).mul(1 / PROFILE_DIM_STEPS).toVar('swgCloudDimP');
          const falls = octaveFallsOf(LIGHT_NODE, look, tau, [0, 0, 0, 0], mix(L13.y, float(1), dY)).map((v: Any, k: number) => float(v).toVar(`swgCloudFall${k}`));
          // The shape proof (WIRING section 4): the glow of multiple scattering weighted by the profile (`depthGlowOf`, its
          // extinction relaxed toward the light and deeper in), a share of the light like an octave's fall, added to each body's
          // octaves at its first multiple-scattering octave's phase. Arithmetic on numbers the sample has: no read.
          const glowP = float(depthGlowOf(SHAPE_NODE, plookL, dimP, dY, tau, cL)).toVar('swgCloudGlowP');
          // (Wave 7: a bake program keeps each body's light at the sample, its top times the air's transmittance, for the light under
          // decks below: the same bodies, the same air. Wave 7c: every program keeps them, for the deep light.)
          const tops: Any[] = [];
          const lit = (dirB: Any, top: Any, ph: Any[], tag: string): Any => {
            const ta = vec3(tables.transmittanceAt(hKm, dirB.y)).toVar(`swgCloudTa${tag}`);
            tops.push(top.mul(ta));
            return top.mul(ta).mul(octavesWith(LIGHT_NODE, falls, ph).add(glowP.mul(ph[1])));
          };
          // The look wave, round 2: the sun's light taken toward a neutral white of its luminance by day (`sunNeutral` now,
          // `L11.y`) and the moon's raised by `moonLight` (`L11.w`).
          const lS = lit(n.sunDir, n.sunTop, phS, 'S').add(lit(n.sun2Dir, n.sun2Top, phS2, 'S2')).toVar('swgCloudLsun');
          // (Wave 7c: the suns' light summed as soon as both are lit, so their air ends before the moon's light is formed.)
          const lbD = tops[0].add(tops[1]).toVar('swgCloudLbD');
          const lsY = dot(lS, vec3(0.2126, 0.7152, 0.0722));
          const Ls = mix(lS, vec3(lsY), L11.y).add(lit(n.moonDir, n.moonTop, phM, 'M').mul(L11.w)).toVar('swgCloudLs');
          // Wave 7c: the bodies' light at the sample (both suns toward white by `sunNeutral`, the moon by `moonLight`), worked once and
          // kept as one vec3, so each body's air ends here: the deep light takes it below, and a bake program's light under decks too.
          const bodies = mix(lbD, vec3(dot(lbD, vec3(0.2126, 0.7152, 0.0722))), L11.y).add(tops[2].mul(L11.w)).toVar('swgCloudBodies');
          // The deep light (every program): the bodies' light times the two-stream curve at the sample's near depth (`deepLightOf`, on the
          // far part's numbers L5.x, L5.z, L5.w and the first fall's e^(-tau)) and its gain, L13.z ("Deep light" times the light's held
          // height over pi).
          let deepB: Any = bodies.mul(float(deepLightOf(LIGHT_NODE, L5.x, L5.z, L5.w, tau, falls[0])).mul(L13.z)).toVar('swgCloudDeepB');
          // Wave 7, the light's far part (a bake program's alone; today's program carries none of it). G times its strength ("On lower
          // clouds" times the light's held height), sG, takes the direct beam, e^(-sG) (his answer: never delta-scaled), on the octaves
          // and the glow alike (`Ls`), chosen by that depth, sG over nought, so at the strength's nought and wherever nothing lies
          // past the reach the light is today's to the bit (a choice, never a product by e^(-0), which a card need not make one; it is
          // read from the bake, never under nought). Both numbers are the bake's (`bk.e`, `bk.g`): worked in each far cell and blended
          // after by the same weights, so a far cloud's shadow falls off over the cells and not along them.
          // The light that came through it scattered (`farDiffuseOf`: what the beam lost, on the two-stream's curve
          // at the droplets' g, its numbers `writeDials`' L5.x, L5.z, L5.w) takes the same bodies' light as the beam (both suns toward
          // white by `sunNeutral` and the moon by `moonLight`) times L7.w (`longDiffuse` times the light's height over pi), and stands
          // beside the sky's light below, never under it ("Sky light under higher clouds" would count the same deck twice), chosen by its
          // gain and sG alike.
          let LsF: Any = Ls;
          let underDecks: Any = null;
          let underOn: Any = null;
          if (bk !== null) {
            const sG = bk.g;
            const eG = bk.e;
            LsF = select(sG.greaterThan(0), Ls.mul(eG), Ls).toVar('swgCloudLsF');
            const kd = float(farDiffuseOf(LIGHT_NODE, L5.x, L5.z, L5.w, tau, sG, eG)).mul(L7.w);
            underDecks = bodies.mul(kd).toVar('swgCloudFarD');
            underOn = L7.w.greaterThan(0).and(sG.greaterThan(0));
            // (Wave 7c: the deep light comes through the far cloud as the beam does, e^(-sG), chosen on the same depth; where the curve is
            // the larger, the light under decks then makes the whole what the cells' own curves at tau + sG blend to, so more far cloud
            // only dims it.)
            deepB = select(sG.greaterThan(0), deepB.mul(eG), deepB).toVar('swgCloudDeepF');
          }
          // The look wave, round 1: dark rims with the light behind and the inner glow with it ahead, by the depth toward the
          // light over the light march's first three steps (wave 1's powder by the sample's own density darkened every thin
          // part alike; its switch, `rimsByDepth`, and `powderDepth` went in the shape rebuild's step 2). The light's inner glow
          // (`innerGlow`) stands beside the density's glow by depth.
          const dl = depthLightOf(LIGHT_NODE, look, L7.z, tauN, cL);
          // Pass 3, wave 2 (maker B, the night): along the night light's way, as at the camera.
          const ms = dot(vec3(tables.multiScatterAt(hKm, Ldir.y)), vec3(1 / 3));
          // The look wave, round 1: the sky's light taken by the cloud above (`skyAbove`, never under `skyLeast`), and its sunward
          // third by the light march's depth (`skyBorrow`), so a shaded side takes the zenith's and the far side's colour.
          // Row 24a's item 6, the sky's openness (with the bake): the cloud over the sample's own layer's top counted with its own column
          // (`d.z`), the far grid's O read over that top (`bakeOpenNodes`) so the sample's own column is never counted twice: with one
          // layer O is nought there, and the sky's light is the build before's to the bit. Times "Sky light under higher clouds" (`openness`, `bk3.z`).
          const openO = v.bake > 0 ? bakeOpenNodes(BKT, BK, p, face, d.w) : null;
          const sky0 = skyLightOf(LIGHT_NODE, openO !== null ? d.z.add(BK.bk3.z.mul(openO)) : d.z, L8.x, L8.z);
          // Wave 7: a deck's underside as the cloud's sky light (`deckSky`, a bake program's alone): where the deck over the sample's
          // layer covers the sky, the sky's own light it lets through (`deckSkyOf`: L12.y `deckSky` times the stand-in's A', L12.z its C'
          // times the openness, times O, and the sample's own column's share of the sky e^(-above d.z)) added to today's, chosen by the
          // dial and by the deck's own depth (the openness times O over nought), so at the dial's nought and where no deck stands the sky's
          // light is today's to the bit (its cover is worked from today's sky light and would leave a last place there). (The deck's depth
          // is worked from O by its own products, never the sum's.)
          const sky = openO === null ? sky0 : select(L12.y.greaterThan(0).and(BK.bk3.z.mul(openO).greaterThan(0)), sky0.add(deckSkyOf(LIGHT_NODE, L12.y, L12.z.mul(BK.bk3.z).mul(openO), exp(d.z.mul(L8.x).mul(-1)), L8.z, sky0)), sky0);
          const amb0 = ambUp.add(ambSun.mul(exp(tau.mul(L8.w).negate()))).mul(sky).mul(ambientShareOf(LIGHT_NODE, ms, msCamL, dY, L4.z)).mul(L4.y).mul(L11.z);
          // The shape proof (WIRING section 4): the ambient falls with the sample's depth into the profile (`ambientDepthOf`:
          // creases and a heart dark in shade, billow tops sky-lit), on top of the light's own terms.
          const amb = amb0.mul(ambientDepthOf(SHAPE_NODE, plookL, dimP));
          // (Wave 7: the light under decks beside the sky's light, chosen by its gain, L7.w, and the far depth, sG, so at either's nought
          // the ambient is today's to the bit.)
          const ambF = underDecks === null ? amb : select(underOn, amb.add(underDecks), amb);
          // Wave 7c: the deep light's lift, what the curve gives over the octaves' light where it gives more (so the sun's light is the
          // larger of the two, a colour at a time), chosen by its gain, L13.z: at "Deep light"'s nought the source adds an exact nought,
          // its sums today's to the bit.
          const deep = select(L13.z.greaterThan(0), max(deepB.sub(LsF.mul(dl)), vec3(0)), vec3(0)).toVar('swgCloudDeep');
          // The colour wave: the ground's light up into the base, fading to none at the layer's top.
          const S = LsF.mul(dl).add(ambF).add(bounce.mul(float(1).sub(dY))).add(deep).mul(L2.w).toVar('swgCloudS');
          // (Over the metres the sample stands for: its step, cut at the scene's surface where it reaches past it.)
          // (Past where all of it is the walk's, what the pictures leave of it. Asked of a lit sample alone: no other lays anything.)
          const left = walk === null ? sig : sig.mul(select(tm.greaterThan(walk.whole).and(walk.sky), borderRealOf(KEPT_NODE, walk.places, p.x, p.y, p.z), float(1))).toVar('swgCloudLeft');
          const add = stepLightOf(LIGHT_NODE, S, left, cut);
          const e = exp(left.mul(cut).negate()).toVar('swgCloudE');
          L.addAssign(add.mul(T));
          // His reprojection point (part 11): the step's own opacity weighs its distance and its layer's drift (the contract's s3.zw, m/s);
          // past the near cut alone for the point (wave 6).
          const a = float(1).sub(e).toVar('swgCloudA');
          const ap = float(pastShareOf(JUMP_NODE, tm, nearCut, a)).toVar('swgCloudAPast');
          pastD.addAssign(tm.mul(ap));
          pastW.addAssign(ap);
          wSum.addAssign(a);
          vSum.addAssign(vec4(face.slot(int(d.w), 3)).zw.mul(a));
          // The haze's: what of the step reaches the eye.
          hSum.addAssign(tm.mul(T.mul(a)));
          if (kept !== null) {
            const km = tm.mul(DIST_UNIT);
            deepSum!.addAssign(km.mul(km).mul(T.mul(a)));
            middleSum!.addAssign(select(abs(d.w.sub(kept.middle)).lessThan(0.5), T.mul(a), float(0)));
          }
          T.assign(T.mul(e));
        });
        if (through !== null) through.assign(vec4(through.yzw, T));
      });
    });
    // A kept picture's dot (`cloudKeptGpu.ts`): what gets through is kept as it is, never eased to nothing at the walk's stop, and each number beside
    // it times what the dot hides. Its four lines are a quarter of it each.
    if (kept !== null) {
      T.assign(dot(through, vec4(1 / KEPT_LINES)));
      for (const s of [L, hSum, deepSum, middleSum]) s.mulAssign(1 / KEPT_LINES);
      const hides = float(1).sub(T).toVar('swgKeptHides');
      const middleKm = hSum.mul(DIST_UNIT).div(max(hides, 1e-9));
      const half = keptHalfDepthOf(KEPT_NODE, deepSum!.div(max(hides, 1e-9)), middleKm);
      const lightK = min(L.mul(stored), vec3(PRE_FIXED.cap));
      const badK = notFinite(lightK.x).or(notFinite(lightK.y)).or(notFinite(lightK.z)).or(notFinite(T));
      return TRACE_OUT(select(badK, vec4(0, 0, 0, 1), vec4(lightK, T)), select(badK, vec4(0), vec4(hSum.mul(DIST_UNIT), half.mul(hides), middleSum!, 0)));
    }
    // Past the walk, the kept pictures (`cloudKeptGpu.ts`), as they were laid for this look before the march: one more step of it, farther off than every other, with its own
    // light, its own two distances (the haze's, weighed by what reaches the eye, and the history's, by what it hides) and its own drift. A look that ends on land, a roof or a
    // ship was walked all the way and takes nothing of them. (In a program of its own, drawn only while pictures are laid: written in and never taken it still costs the march a
    // quarter of a millisecond.)
    if (walk !== null)
      If(walk.sky, () => {
        const k = keptLookNodes(tq, QS.x);
        const a = float(1).sub(k.through).toVar('swgCloudKeptA');
        L.addAssign(k.light.div(stored).mul(T));
        hSum.addAssign(k.haze.mul(T.mul(a)));
        pastD.addAssign(k.past.mul(a));
        pastW.addAssign(a);
        wSum.addAssign(a);
        vSum.addAssign(k.vel.mul(a));
        T.mulAssign(k.through);
      });
    const endD = min(maxT, T1.y);
    // Where the summed opacity is under a thousandth, no drift (`vel`, below). His point is the steps' past the near cut, or the ray's
    // end where those hold under a thousandth (his: the shell's exit), signed under nought where the ray met fog within the cut and ends
    // past it, which the resolve reads and takes back off (`historyPointOf`).
    const some = wSum.greaterThan(1e-3);
    const pointD = float(historyPointOf(JUMP_NODE, pastD, pastW, wSum, endD, nearCut)).toVar('swgCloudPoint');
    // The haze's distance, its rule and its floor as before this version: where the ray let go under a ten-thousandth, its end.
    const gone = float(1).sub(T);
    const hazeD = select(gone.greaterThan(1e-4), hSum.div(max(gone, 1e-9)), endD);
    const light = min(L.mul(stored), vec3(PRE_FIXED.cap));
    const bad = notFinite(light.x).or(notFinite(light.y)).or(notFinite(light.z)).or(notFinite(T));
    // Pass 3, wave 2 (maker T): the distances in kilometres (a storm's reach is past a half float's metres), the drift beside them.
    // After the round's check: the haze's distance in x, read by the composite and the motion; in y his point under the fill-in (the
    // resolve's reprojection, signed where fog stood within the near cut and the ray ends past it; the history's y its own ray
    // end) and the ray's end with the fill-in off (the composite's depth match).
    const vel = select(some, vSum.div(max(wSum, 1e-9)), vec2(0));
    // What gets through, eased to nothing as the ray reaches the stop (`handedOnOf`, wave 6): a stopped ray hides what is behind it
    // whole, so a thousandth of the sun's disc no longer shows through any thickness of cloud; a ray that met none hands on one.
    const Tout = float(handedOnOf(JUMP_NODE, T, T1.w)).toVar('swgCloudTOut');
    return TRACE_OUT(select(bad, vec4(0, 0, 0, 1), vec4(light, Tout)), vec4(hazeD.mul(DIST_UNIT), select(quarter, pointD, endD).mul(DIST_UNIT), vel.x, vel.y));
  })().toConst();
  m.fragmentNode = outputStruct(out.get('light'), out.get('dist'));
  // (Its pictures: the scene's depth and its see-through layer (the cabin wave's inside mark), the blue noise of the far jitter and tiles'
  // turns, the curl, the map's rings near and far (each two pages a layer), the storms' pages, his recipe's shape, detail and curl, the air's
  // transmittance and multiple-scattering tables, and a bake program's depths and light: by its code 12 textures and 9 samplers, a bake
  // program 14 and 11 (the depth, the layer and the blue noise are nearest pictures, read by `load`, so three binds them no sampler). The
  // count is the program's own as the census reads it from its text when it lands (`MARCH_BINDINGS`, the clouds' consolidation, C1.7), the
  // start until then; nothing draws by it.)
  return graph(m, MARCH_BINDINGS.tex + (v.bake > 0 ? MARCH_BINDINGS.bakeTex : 0) + (withHero ? 1 : 0), { uniforms: { p0: P0, p1: P1, turn: TURN, tr: TR, t0: T0, t1: T1, t2: T2, l2: L2, l3: L3, l4: L4, light: LIGHT, st: ST, ru: RU, qs: QS, t14: T14 }, textures: { depth, curl, blue, see } });
}

// ---------------------------------------------------------------- the composite's graph

/**
 * What the composite reads: the picture coming in, the trace's two pictures (pass 3, wave 2, maker T: by `{ value }`, the
 * resolved history this frame or the whole trace marched with the fill-in off), the scene's depth and its see-through layer.
 */
export interface CompositeSources {
  input: { value: THREE.Texture | null };
  trace: { light: { value: THREE.Texture | null }; dist: { value: THREE.Texture | null } };
  depth: THREE.Texture;
  see: THREE.Texture;
  /**
   * Row 16e: the layer's world share (`airSee.ts`), its alpha the nearest see-through thing's 1/d in kilometres (the see-through wave);
   * a stand-in of nought where the target has none (a test's of three outputs: no water, and nothing see-through standing for a pixel,
   * so the layer reads as past every cloud).
   */
  world: THREE.Texture;
  reversed: boolean;
  /** The high clouds' sheet, for the composite's twin that draws it (`cirrusSheetGpu.ts`); absent, the program without it. */
  sheet?: SheetSource;
  /** Ships' and bolts' light on the clouds, a ship's shade on them and a storm's flashes, for the twin that draws them (`cloudGlowGpu.ts`); absent, the program without them. */
  glow?: GlowSource;
  /** Whether the light shafts stand in the air wherever the program is drawn, or never (`AirAsk`); absent, the program for both. */
  shafts?: boolean;
}

/** A composite as the two programs it is drawn by, the one while the light shafts stand and the one while they do not (`AirAsk`). */
interface CompositePair {
  shafts: ChainGraph;
  still: ChainGraph;
}
const compositePair = (s: CompositeSources): CompositePair => ({ shafts: compositeGraph(CLOUD_U, { ...s, shafts: true }), still: compositeGraph(CLOUD_U, { ...s, shafts: false }) });

/** Row 16e: the world share's stand-in for a target made without one (a test's of three outputs): nought, no water and no distance. */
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

/** The pictures the fullest of the composite's twins binds, the rays' two with them (`raysTo`); counted off its text by `cloudTwiceBuilt.test.ts`. */
export const COMPOSITE_MOST = 18;
/** The share of a pixel under which no cloud covers it: half the step of the trace's stored numbers just under one. */
const COVER_LEAST = 1 / 4096;

/**
 * The composite: each pixel's trace from its four nearest texels by the bilinear weights times how near each texel's ray end
 * is to the pixel's own distance (where none is near, the nearest in distance whole), the cloud hazed at its mean distance by
 * the haze pass's rule, laid over the picture with the see-through layer back over it and (row 16e) the layer's world share, the
 * water, taken back down to what gets through the cloud; the see-through wave splits the cloud at the layer's nearest thing (the
 * share's alpha, `seeFrontOf`), so a thing behind a cloud is dimmed by it and one in front covers it. Opaque, writing its alpha as one (a
 * full-screen pass writes its target outright: the September march's first bug was an alpha read as coverage), and keeping
 * the picture wherever anything is not a number.
 *
 * With `s.sheet` it is the twin a sky with the high clouds' sheet is drawn by: the sheet at the pixel (`sheetOver`), a second cloud laid with
 * the trace's by which of the two stands before the other, each split at the nearest see-through thing by its own distance.
 *
 * With `s.glow` it is the twin drawn while a ship, a bolt or a flash stands near enough to a cloud to show on it (`glowOver`): the trace's cloud
 * lit and shaded by them before the haze is laid over it, so all that is laid with the cloud below is laid with that.
 *
 * With `s.shafts` said, it lays the air's light with the light shafts' rays in it, or as it is where none stand; the pass has both of each.
 */
export function compositeGraph(u: CloudMarchUniforms, s: CompositeSources): ChainGraph {
  const tables = AIR.tables;
  if (!tables) throw new Error('the clouds composite through the air: its tables must exist first');
  CLOUD_MARCH_STATS.built++;
  const m = chainMaterial('fx.gpu.clouds.composite');
  if (s.sheet) m.name = 'fx.gpu.clouds.compositeSheet';
  if (s.glow) m.name += 'Glow';
  m.blending = THREE.NoBlending;
  m.transparent = false;
  // The fullest of the twins, the sheet's with the glow, has no room for the rays' two pictures on a device that holds no more than WebGPU's 16.
  const air: AirAsk = { shafts: s.shafts, rays: !(s.sheet && s.glow) || GPU_LIMITS.maxSampledTexturesPerShaderStage >= COMPOSITE_MOST };
  const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
  const P0 = g(u.p0);
  const P1 = g(u.p1);
  const TURN = g(u.turn);
  // Pass 3, wave 2 (maker T): the size of the trace read this frame (`CLOUD_RU.ct`: the history's, the whole trace's too); and in z the
  // see-through band (`prepareReuse`'s, `seeFrontOf`).
  const CT = g(CLOUD_RU.ct);
  const T1 = g(u.t1);
  const T2 = g(u.t2);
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
    // Row 16e: the layer's world share (the water's light in it), read as none wherever anything is not a number; and (the see-through
    // wave) its alpha, the nearest see-through thing's 1/d in kilometres (`airSee.ts`' `SeeWorldNode`, kept by a `max`; nought where
    // nothing see-through stands for the pixel or only the water), read as nought where not a number. One read, as before.
    const wl = vec4(world.load(px)).toVar('swgCloudCWL');
    const wv = vec3(wl.rgb).toVar('swgCloudCW');
    If(notFinite(wv.x).or(notFinite(wv.y)).or(notFinite(wv.z)), () => {
      wv.assign(vec3(0));
    });
    const seeInv = float(wl.w).toVar('swgCloudCSeeInv');
    If(notFinite(seeInv), () => {
      seeInv.assign(0);
    });
    // Small fixes 2, item 4 (`cloudLayIn`'s `under`): with the camera below the surface (CT.w, `prepareReuse`'s) the water's sheet stands
    // between the eye and every cloud, so where the water is in the layer it is taken as a see-through thing in front: its light is not
    // taken down to what gets through the cloud (its share read as none), and the cloud behind it is covered by what the layer covers
    // (`front` nought, below). Above water CT.w is nought, both selects hand back what they were given, and the sum is the base's to the bit.
    const sunk = CT.w.mul(select(wv.x.add(wv.y).add(wv.z).greaterThan(0), float(1), float(0))).toVar('swgCloudCSunk');
    wv.assign(select(sunk.greaterThan(0.5), vec3(0), wv));
    const dz = float(depth.load(px).x).toVar('swgCloudCD');
    const ndc = ndcOf(st).toVar('swgCloudCNdc');
    const dist = min(select(skyDepth(dz, s.reversed), T1.y, rayLengthOf(viewZ(dz, P0.x, P0.y, s.reversed), ndc, P1)), T1.y).toVar('swgCloudCDist');
    // The trace is sampled at its own size (`CT`, the picture read this frame): its coordinates are the pixel's share of the
    // screen times the trace's texels (the September march's third bug read a half-size product's taps at every size); its
    // four nearest texels weighed by how near each ray's end is to this pixel's distance (`traceTapsOf`, the motion's read too).
    const taps = traceTapsOf(tl, td, CT.xy, st, dist, T2.y, 'C');
    const meanD = taps.meanD.toVar('swgCloudCMean');
    // His fade (past 12 km; `horizonFadeOf`, k `fadeElev`, T2.w), the cloud's opacity times it before the haze: its light and what it
    // covers alike. His camera stood on the ground under a shell 1,500 m up, so the ray's elevation he read told how far off its cloud
    // was; read here as the elevation it took every deck under the eye whole, from above and in flight. The sine is worked from the
    // cloud's own distance instead (`fadeSineOf`, `fadeBase` T2.x over the haze's distance): his to the number from the ground under a
    // deck that high, and a deck under the eye faded by how far off it is. Its k starts at 64, where it leaves every cloud at least
    // 0.995 of its opacity (`fadeElev`'s note): the far steps march what it stood in for. (The depth-matched taps above lay the clouds
    // on the land; his display reads his picture point by point.)
    const sinE = float(fadeSineOf(SHAPE_NODE, T2.x, meanD));
    const fade = float(horizonFadeOf(SHAPE_NODE, sinE, T2.w)).toVar('swgCloudCFade');
    const tr = vec4(taps.tr.rgb.mul(fade), float(1).sub(float(1).sub(clamp(taps.tr.w, 0, 1)).mul(fade))).toVar('swgCloudCTr');
    if (s.glow) {
      const lv = lightValuesNode();
      const sky = vec4(lv.element(int(0))).xyz.add(vec4(lv.element(int(1))).xyz).mul(g(u.l4).y).mul(g(u.l11).z).mul(storedOf());
      tr.assign(vec4(glowOver(s.glow, { tr, mean: meanD, end: dist, ndc, p1: P1, turn: TURN, eyeY: P0.z, sky }), tr.w));
    }
    // The cloud hazed at its mean distance by the haze pass's own rule (the volume to 24 km, the sky view and the far rule
    // past it), the air's light stood in the stored picture's units; what the air adds laid in the share the cloud covers, and asked only where
    // there is cloud to lay it on (`COVER_LEAST`).
    const airT = float(1).toVar('swgCloudCAirT');
    const airL = vec3(0).toVar('swgCloudCAirL');
    If(tr.w.lessThan(1 - COVER_LEAST), () => {
      const a = airTerms(tables, ndc, max(meanD, 1), P1, TURN, 'Cloud', air);
      airT.assign(a.t);
      airL.assign(a.l);
    });
    const Tc = clamp(tr.w, 0, 1).toVar('swgCloudCTc');
    // The look wave, round 3: that air eased from none to the whole by `airFront` (T2.z; 1 as the air makes it).
    const cloud = tr.rgb.mul(mix(vec3(1), airT, T2.z)).add(airL.mul(storedOf()).mul(float(1).sub(Tc)).mul(T2.z));
    // The solid as the haze pass left it, less the see-through layer it laid back, times what gets through the cloud; then the
    // cloud; then the layer over it. Row 16e (`airHazeMath.ts`' `cloudLayIn`, the same sums in the same order): then the
    // layer's world share (the water) taken back down to what gets through, as the solid's is, so a cloud in front covers the
    // water as it covers the ground and the sky; nothing where no cloud is in front (`Tc` one) or no water is drawn.
    const solid = max(c.rgb.sub(sv.rgb), vec3(0));
    const laid = solid.mul(Tc).add(cloud).add(sv.rgb).sub(wv.mul(float(1).sub(Tc))).toVar('swgCloudCLaid');
    // The see-through wave (`cloudLayIn`'s two terms): the cloud split at the nearest see-through thing's distance against its own mean
    // distance, softened by "See-through band" (`seeFrontOf`, the band in CT.z, metres times the scale, held to that mean distance so it
    // never reaches behind the eye), `front` its share in front of the thing. The cloud behind the thing is covered by what the layer
    // covers (one less its alpha's size), left out where the water is in the layer (its share above nought: the check's A16 way (ii),
    // so a rain streak or a canopy over a cloud over water cuts nothing); and the layer's light that is not the water's is taken down to
    // what gets through the cloud's front share. Both terms are nought where nothing see-through is drawn or only the water (row 16e's
    // sum to the bit), and at the band's ends the thing lies wholly over the cloud (`front` 0) or wholly under it (`front` 1).
    const front = float(seeFrontOf(SHAPE_NODE, seeInv, meanD, CT.z)).toVar('swgCloudCFront');
    front.assign(select(sunk.greaterThan(0.5), float(0), front));
    const cover = select(wv.x.add(wv.y).add(wv.z).greaterThan(0), float(0), float(1).sub(abs(sv.w))).toVar('swgCloudCCover');
    const outC = laid.sub(cloud.mul(float(1).sub(front).mul(cover))).sub(sv.rgb.sub(wv).mul(front.mul(float(1).sub(Tc)))).toVar('swgCloudCOut');
    let over: SheetOver | null = null;
    if (s.sheet) {
      const g8 = g(u.l8);
      const l11 = g(u.l11);
      over = sheetOver(s.sheet, {
        ndc,
        p1: P1,
        turn: TURN,
        // (The solid's own distance, whatever the clouds' reach: a sheet low over the horizon stands some hundreds of kilometres off.)
        solid: select(skyDepth(dz, s.reversed), float(1e9), rayLengthOf(viewZ(dz, P0.x, P0.y, s.reversed), ndc, P1)),
        light: g(u.light),
        neutral: l11.y,
        moonLight: l11.w,
        airFront: T2.z,
        air,
        skyLeast: g8.z,
        skyAbove: g8.x,
        values: lightValuesNode(),
      });
      // How much of the sheet stands before the trace's cloud, by the two's distances: each is laid in full where it is the nearer, and behind
      // the other as what the other lets through.
      const first = float(sheetBefore(over.dist, meanD, over.soft)).toVar('swgSheetFirst');
      const kept = float(1).sub(over.hides).toVar('swgSheetKept');
      const lc = cloud.mul(mix(float(1), kept, first)).toVar('swgSheetLc');
      const ls = over.light.mul(mix(Tc, float(1), first)).toVar('swgSheetLs');
      // The same sums as the lines above for two clouds: what gets through is through both, and each has its own share before the nearest
      // see-through thing.
      const frontS = select(sunk.greaterThan(0.5), float(0), seeFrontOf(SHAPE_NODE, seeInv, over.dist, CT.z)).toVar('swgSheetFront');
      const dims = float(1).sub(float(1).sub(front.mul(float(1).sub(Tc))).mul(float(1).sub(frontS.mul(over.hides))));
      const behind = lc.mul(float(1).sub(front)).add(ls.mul(float(1).sub(frontS))).mul(cover);
      outC.assign(solid.mul(Tc).mul(kept).add(lc).add(ls).add(sv.rgb).sub(wv.mul(float(1).sub(Tc.mul(kept)))).sub(behind).sub(sv.rgb.sub(wv).mul(dims)));
    }
    // The console's views (`setMarchView`), in the stored picture's units so the eye shows them grey: the mean distance, what gets through,
    // what the high clouds' sheet hides.
    const views = If(VIEW.equal(1), () => {
      outC.assign(vec3(clamp(meanD.div(T1.y), 0, 1)).mul(storedOf()));
    }).ElseIf(VIEW.equal(2), () => {
      outC.assign(vec3(Tc).mul(storedOf()));
    });
    if (over !== null) {
      const { hides } = over;
      views.ElseIf(VIEW.equal(3), () => {
        outC.assign(vec3(hides).mul(storedOf()));
      });
    }
    const bad = notFinite(outC.x).or(notFinite(outC.y)).or(notFinite(outC.z));
    return vec4(clamp(select(bad, c.rgb, outC), vec3(0), vec3(CHAIN_NUMBERS.sanitize.stored)), 1);
  })();
  return graph(m, 6, { uniforms: { p0: P0, p1: P1, turn: TURN, ct: CT, t1: T1, t2: T2 }, textures: { input, traceLight: tl, traceDist: td, depth, see, world } });
}

// ---------------------------------------------------------------- the pass

/**
 * Row 24a's item 3: whether this device draws the bake's program (two textures more in the march, `gpuLimits.ts`). A device without room
 * for them keeps today's light march whatever the switch says. The decision is the programs' real count alone (the owner gave weaker GPUs the
 * bake, 8 December): the march's own (`MARCH_BINDINGS`, its start until its text is counted as its programs land) plus the bake's pictures and
 * their samplers, against the device's textures and samplers a stage. Today every grant a WebGPU device can have (16 textures and 16 samplers a
 * stage at the least) draws it, the least with two textures to spare (14 of 16), and a march that grows past the room says so here, not a
 * number held beside it.
 */
export function bakeFits(): boolean {
  const M = MARCH_BINDINGS;
  return M.tex + M.bakeTex <= GPU_LIMITS.maxSampledTexturesPerShaderStage && M.smp + M.bakeSmp <= GPU_LIMITS.maxSamplersPerShaderStage;
}

/**
 * Whether this device draws a hero storm beside the bake: its field is a picture and a sampler more than the bake's program binds (14 and 11, so 15 and 12 of
 * the 16 and 16 every device has). It says so here all the same, by the census's own numbers: where they pass a device's room, the storm layer's own storm is
 * drawn in its place.
 */
export function heroFits(): boolean {
  const M = MARCH_BINDINGS;
  return M.tex + M.bakeTex + 1 <= GPU_LIMITS.maxSampledTexturesPerShaderStage && M.smp + M.bakeSmp + 1 <= GPU_LIMITS.maxSamplersPerShaderStage;
}

/**
 * Row 24a: the bake program the dials ask for, as one number (nought none: the switch off or the device without room; else the live steps, 1
 * to 3). Every bake program reads the far grid's G (wave 7: the light's far part, its strength a lane, so "On lower clouds" builds
 * nothing).
 */
export function bakeWantOf(): number {
  if (!bakeFits()) return 0;
  if (!(CLOUD_TUNE.lightBake > 0.5)) return 0;
  return liveStepsOf(CLOUD_TUNE.liveSteps);
}

/** The bake's programs' variants by that number (made once): 1 to 3 the bake's. */
const BAKE_VARIANTS: readonly MarchVariant[] = Array.from({ length: 4 }, (_, k) => ({ bake: k }));
export function bakeVariantOf(key: number): MarchVariant {
  return key > 0 && key < BAKE_VARIANTS.length ? BAKE_VARIANTS[key] : MARCH_PLAIN;
}

/** The march's programs that lay the kept pictures past their walk, each where `laidAt` says; null where there is none of its kind (a storm's own have no calm one, and none is by the light bake where that is off). */
type LaidPrograms = (ChainGraph | null)[];
const LAID_KINDS = 8;
/** Which of them: by the light bake or by today's light, without the storm anvil's code or with it, with the empty-air jump or without. */
const laidAt = (bake: boolean, calm: boolean, jump: boolean): number => (bake ? 1 : 0) + (calm ? 2 : 0) + (jump ? 4 : 0);

/** The kept pictures' programs at one light: what they are made for (`keptKeyNow`), the one their dots are drawn by, those of the march that lay them, and whether all have landed: none is drawn before. */
interface KeptSet {
  readonly key: number;
  dots: ChainGraph | null;
  readonly laid: LaidPrograms;
  landed: boolean;
}

/** A hero storm's programs, each made in a turn of its own (null until its turn, the bake's where it is off), what they are made for (the shape and its number, the light reads, the bake's number), and whether they have all landed: none is drawn before. And the shape's field, the same one in every set of a shape. */
interface HeroSet {
  readonly number: number;
  readonly shape: HeroShape;
  readonly field: HeroField;
  readonly reads: number;
  readonly bake: number;
  /** Its programs that lay kept pictures past their walk; null where no pictures were asked for. */
  readonly laid: LaidPrograms | null;
  on: ChainGraph | null;
  jon: ChainGraph | null;
  bon: ChainGraph | null;
  bjon: ChainGraph | null;
  /** The kept pictures' program with the storm in it, for the light the set is made for; null where no pictures were asked for. */
  kept: ChainGraph | null;
  dens: Any;
  landed: boolean;
}
/**
 * The milliseconds between two of a hero storm's programs being laid out: some frames, so that no two of their long pieces of work meet in one frame or in two
 * frames running. (One program's own, its WGSL written by three's builder, is a single piece of 65 to 90 ms and cannot be cut: so where the weather may stand a
 * storm they are made behind the loading screen, `materials`, and in play only for one stood by hand elsewhere or a slider that lets the first one come.)
 */
const HERO_TURN_MS = 60;
/** The rest between two programs: twice the wait, since the first timer comes late, behind the program's own long work, and the second leaves the frames. None behind the loading screen, where no frame is seen. */
const turnRest = (next: () => void): void => {
  const rest = BAKE_QUICK.screen > 0.5 ? 0 : HERO_TURN_MS;
  setTimeout(() => setTimeout(next, rest), rest);
};

/** Every pass made and not yet let go of, newest last: the console's word on what draws. */
const LIVE: GpuCloudPass[] = [];
// Step 6: the tier's curtain waits out the march's programs at its light reads (`CLOUD_READS`).
CLOUD_READS.ready = () => cloudPassNow()?.readsReady() ?? Promise.resolve();
// Row 24a's close: the loading screen's wait for the light bake's grids whole (`BAKE_QUICK`).
BAKE_QUICK.settled = () => cloudPassNow()?.bakeSettled() ?? true;
// And for a big storm's programs, on a world whose weather may bring one, and for the kept pictures', where some are asked for.
CLOUD_READS.storm = () => {
  const pass = cloudPassNow();
  return pass === null || (pass.heroSettled() && pass.keptSettled());
};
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
 * the sun's pixel (`gpuFlare.ts`); null until a march has drawn. The flare reads it only on a frame the march drew. `part` is where
 * in the texture that picture lies, for a filtered read by texture coordinate: (the share of its width and height the picture takes,
 * the farthest coordinate each way a read may stand at: the middle of the picture's last texel, past which a filtered read would mix
 * in what lies outside it). At the give-way's top the picture is the whole texture and all four are one, so the coordinate is the
 * screen's own, to the bit.
 */
export const CLOUD_TRACE: { value: THREE.Texture | null; readonly part: THREE.Vector4 } = { value: null, part: new THREE.Vector4(0.5, 0.5, 0.5, 0.5) };

/** A target of a chain buffer's own kind (half floats, no depth, no stencil): the composite is compiled against it in play. */
const WARM_BUFFER = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, samples: 0 });
/**
 * The same for the kind of the quarter, the whole trace and the two histories (two half floats): what is drawn into any of them is compiled against this, which
 * nothing draws into and nobody resizes. three reads the format from the target's pictures as it makes a program, some frames after it was asked for it: asked
 * against the trace itself, a second move of Quality had resized that by then, its pictures had no format, the program failed, and the clouds took that for a card
 * that cannot run them and stood down until a reload (`guardRows`).
 */
const WARM_TRACE = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, samples: 0, count: 2 });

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
 * a chain buffer's kind, each compiled before its first draw), bakes the noise, and draws once all has landed.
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
   * Pass 3, wave 2 (maker T): the march draws into `quarter` under the fill-in (a texel for each four by four of the trace, two
   * outputs: the light and what gets through, the distances and drift), or into `whole` (the whole trace
   * marched with the fill-in off, at the trace's size); the resolve into one of `hist` (the
   * trace's size, two taken in turn), which the composite then reads; the clouds' motion into `motionRT` (the scene's size).
   * The first four are made at the tier's size and no rung of the give-way makes them again: a smaller picture is drawn into the top
   * left part of them, and each target's own `viewport` is that part (`sizeTrace`), so the size a history was drawn at is the
   * history's own word.
   */
  readonly quarter: THREE.RenderTarget;
  readonly whole: THREE.RenderTarget;
  private readonly hist: [THREE.RenderTarget, THREE.RenderTarget];
  private hLast = 0;
  readonly motionRT: THREE.RenderTarget;
  /** The trace the composite and the motion read this frame, and last frame's history the resolve reads. */
  private readonly traceIn = { light: { value: null as THREE.Texture | null }, dist: { value: null as THREE.Texture | null } };
  private readonly histIn = { light: { value: null as THREE.Texture | null }, dist: { value: null as THREE.Texture | null } };
  /** What the resolve reads of this frame's march: the quarter's two pictures. */
  private readonly marchIn = { light: { value: null as THREE.Texture | null }, dist: { value: null as THREE.Texture | null } };
  private readonly sceneMotion: THREE.Texture | null;
  private resolveG: ChainGraph | null = null;
  /** Its twin for an eye under every cloud (`resolveGraph`'s `low`), made ready with it and drawn while the eye stands under the lowest cloud (`dc.w` over nought). */
  private resolveLowG: ChainGraph | null = null;
  private motionG: ChainGraph | null = null;
  /** The next resolve takes nothing from the history (made, resized, a frame not drawn). */
  private fresh = true;
  private lastFrame = -10;
  private layersVersion = -1;
  private wholeNow = false;
  /** The history last drawn says "no cloud" at every pixel: it was resolved, from this frame's rays alone, of a sky with no layer to march. */
  private bareLaid = false;
  /** Frames were left without clouds since the last resolve (a room no sky is seen from), so its history is of another time and place. */
  private leftOut = false;
  /** Last drawn frame's camera: its place (metres, doubles), its tangents and its turn's nine elements. */
  private readonly pc = new Float64Array(14);
  private hasPrev = false;
  /**
   * The march's program: today's light (the cone and the far step) at the tier's light reads.
   */
  private marchG: ChainGraph | null = null;
  /**
   * The empty-air jump: each program's twin with the jump written in (`MarchVariant.jump`), built and compiled beside it behind the
   * loading screen, swapped and let go with it, and drawn in its place while the jump's lane is on (`CLOUD_U.l12.x` over 1.5: the
   * map's bound whole, the warp within its borders, on foot and in flight). The programs keep their names and the jump's are their
   * twins, so with the lane off the very programs without the jump are drawn.
   */
  private marchJump: ChainGraph | null = null;
  private calmJump: ChainGraph | null = null;
  private bakeJump: ChainGraph | null = null;
  private bakeCalmJump: ChainGraph | null = null;
  /**
   * Step 6 (the clouds cost less): the cone reads `marchG` is built with (`lightReadsOf(CLOUD_TUNE.lightCone)`, the tier's light reads),
   * and the set for another count while it compiles off the frame (`followReads`), the set before drawn until it has landed.
   */
  private reads = LIGHT_READS_ALL;
  private readsNext: { reads: number; bake: number; on: ChainGraph; bon: ChainGraph | null; con: ChainGraph | null; bcon: ChainGraph | null; jon: ChainGraph; bjon: ChainGraph | null; cjon: ChainGraph | null; bcjon: ChainGraph | null; landed: boolean; done: Promise<void> } | null = null;
  /**
   * Row 24a's item 7 (his decision of 6 December): each program's calm twin (`MarchVariant.calm`, no storm anvil's code), built and
   * compiled with it and drawn in its place while no storm layer stands (`STORM_COUNT` nought) and `MARCH_ASK.calm` holds.
   */
  private calmG: ChainGraph | null = null;
  private bakeCalmG: ChainGraph | null = null;
  /** Row 24a's item 7: whether the last frame drew a calm program (the console's). */
  private calmLast = false;
  /**
   * Row 24a's item 3, the light bake: the program built for the bake the dials ask (`bakeWantOf`, `bakeKey` its number, nought none),
   * drawn in place of `marchG` only while the bake's grids are whole (`bakeValid`, its cadence's); the bake's computes (`bakeC`), made
   * with the first program and compiled beside it.
   */
  private bakeG: ChainGraph | null = null;
  private bakeKey = 0;
  private bakeC: CloudBake | null = null;
  /**
   * A hero storm's programs (`cloudHeroRun.ts`): each of the march's that stands (without the jump and with it, by today's light and by the bake) and the
   * bake's densities, all reading the storm by its field, and the compute that writes the field from that shape; made and compiled away from the frame, and
   * drawn in the plain ones' place only while one stands near enough. `heroNext` is the set for another light or bake, or another shape, while it compiles:
   * for another light or bake the one before it is drawn until it has landed; for another shape our own storm stands meanwhile.
   */
  private heroSet: HeroSet | null = null;
  private heroNext: HeroSet | null = null;
  /** Whether the last frame drew a hero's program (the console's, and the bake's densities with it). */
  private heroLast = false;
  /** The clouds' consolidation, C2.4: the ray's light values' compute (lightValuesCompute), made in `build`, run before the march each frame. */
  private lightC: Any = null;
  private bakeValid = false;
  private bakeVersion = -1;
  /** Row 24a's item 8: the clouds' shadow's check's compute, debugging's, made at its first ask (and again where the high clouds' sheet has come or gone since). */
  private sunCheckC: Any = null;
  private sunCheckSheet = false;
  private sunCheckHero: THREE.Texture | null = null;
  /** The composite, and each of its twins below, as its two programs (`CompositePair`): a switch or a quality builds none. */
  private compG: CompositePair | null = null;
  /**
   * The composite's and the motion's twins with the high clouds' sheet (`cirrusSheetGpu.ts`), built and compiled beside them and drawn in
   * their place while a sheet stands (`SHEET_NOW.on`), so its coming and going, in the weather or from world to world, builds nothing.
   */
  private compSheetG: CompositePair | null = null;
  private motionSheetG: ChainGraph | null = null;
  /**
   * The composite's twins, without the sheet and with it, that light the clouds by ships, bolts and flashes and lay a ship's shade on them
   * (`cloudGlowGpu.ts`), built and compiled beside them and drawn in their place only while something of the kind stands near a cloud
   * (`CLOUD_GLOW.wanted`): every other sky is drawn by the programs it always was.
   */
  private compGlowG: CompositePair | null = null;
  private compSheetGlowG: CompositePair | null = null;
  /** The two computes those twins' light in the clouds is summed by (`cloudGlowGrid.ts`), compiled with them and run in the same frames: a flash's ball, and the grid of the view. */
  private glowBallC: Any = null;
  private glowGridC: Any = null;
  /** Both, for a frame a flash stands in: handed to the renderer together, they are one call of it. */
  private glowBothC: Any[] = [];
  private building: Promise<void> | null = null;
  private landed = false;
  private noise: CloudNoise | null = null;
  /**
   * The one model: his noise set, which the cut reads (made with the graphs, its computes compiled beside them and baked with ours'
   * noise behind the loading screen), and a bake of it again behind a curtain for a moved dilation (`recipeAsk`).
   */
  private rn: RecipeNoise | null = null;
  private recipePrep: Promise<void> | null = null;
  /** The clouds' picture's width and height this frame, in texels of the trace (`sizeTrace`). */
  private readonly size = new Int32Array(2);
  /** The canvas's width and height on the page (`askPage`); nought before the page was asked, or where it has no size. */
  private readonly page = new Int32Array(2);
  /** The give-way's share of the display each way, on its way to `traceSizeAt` (a kept list, so no number is made). */
  private readonly share = new Float64Array(1);
  /** His frame's place in its four by four and its start offset's share (`bayerPlaceInto`). */
  private readonly place = new Float64Array(3);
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
    this.quarter = target('quarter', 2, THREE.NearestFilter);
    this.whole = target('trace', 2, THREE.NearestFilter);
    this.hist = [target('history0', 2, THREE.LinearFilter), target('history1', 2, THREE.LinearFilter)];
    this.motionRT = target('motion', 1, THREE.NearestFilter);
    LIVE.push(this);
  }

  /** Whether the graphs are made (a warm-up item there to hand). */
  get built(): boolean {
    return this.marchG !== null && this.marchJump !== null && this.compG !== null && this.resolveG !== null && this.motionG !== null;
  }

  /**
   * The graphs made and compiled (`compiled`), once the switch is on and the air's tables and the map's face exist: off the frame, the
   * noise's computes beside them.
   */
  private build(): void {
    if (this.building || !this.see || !AIR.tables || !CLOUD_FACE.face) return;
    const r = this.renderer;
    this.noise = cloudNoise(r);
    // The one model: his noise set, read by the cut in the one march (its computes compiled beside the graphs, below).
    this.rn = recipeNoise(r);
    const reversed = r.reversedDepthBuffer === true;
    const depth = this.sceneTarget.depthTexture as THREE.Texture;
    // Step 6: the tier's light reads (every one at High and Ultra).
    this.reads = lightReadsOf(CLOUD_TUNE.lightCone);
    this.marchG = marchGraph(CLOUD_U, { depth, see: this.see!, reversed, noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn }, this.reads, MARCH_PLAIN);
    // The empty-air jump: the same march with the jump written in, drawn while its lane is on.
    this.marchJump = marchGraph(CLOUD_U, { depth, see: this.see!, reversed, noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn }, this.reads, jumpOf(MARCH_PLAIN));
    // Row 24a's item 3: the bake's program beside it where the dials ask for it, and its computes (none built in play).
    this.bakeKey = bakeWantOf();
    if (this.bakeKey > 0) {
      const bs = { depth, see: this.see!, reversed, noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn, bake: BAKE_PICTURES };
      this.bakeG = marchGraph(CLOUD_U, bs, this.reads, bakeVariantOf(this.bakeKey));
      this.bakeJump = marchGraph(CLOUD_U, bs, this.reads, jumpOf(bakeVariantOf(this.bakeKey)));
    }
    this.compG = compositePair({ input: this.input, trace: this.traceIn, depth, see: this.see, world: this.seeWorld ?? WORLD_NONE, reversed });
    // Pass 3, wave 2 (maker T): the march and the resolve against the kind of the pictures they are drawn into (one kind: switching the
    // fill-in off builds nothing), the motion and the composite against a chain buffer's.
    const mn: MarchNodes = this.marchNodes();
    this.resolveG = resolveGraph(mn, CLOUD_RU, { quarter: this.marchIn, history: this.histIn, depth, motion: this.sceneMotion, reversed }, JUMP_NODE);
    this.resolveLowG = resolveGraph(mn, CLOUD_RU, { quarter: this.marchIn, history: this.histIn, depth, motion: this.sceneMotion, reversed }, JUMP_NODE, true);
    this.motionG = motionGraph(mn, CLOUD_RU, { motion: this.sceneMotion ?? MOTION_STAND_IN, depth, light: this.traceIn.light, dist: this.traceIn.dist, reversed });
    const jobs: Promise<unknown>[] = [this.noise.compile(), this.rn.compile()];
    // C2.4: the ray's light values' compute, compiled beside the graphs: the march lands only once it has, so none reads it unwritten.
    // (Its failure swallowed as every other compile here is: the march still lands, and the census that runs then finds a refused compute
    // and stands the clouds down with its one line, C1.1's guard, where a failure let through would leave the march never landed.)
    this.lightC = lightValuesCompute(CLOUD_U);
    markCloudComputes([this.lightC], 'light');
    jobs.push(Promise.resolve(r.compileComputeAsync([this.lightC])).catch(() => {}));
    for (const g of [this.marchG, this.marchJump, this.resolveG, this.resolveLowG, this.bakeG, this.bakeJump]) if (g) jobs.push(this.compiled(WARM_TRACE, g));
    for (const g of [this.motionG, this.compG.shafts, this.compG.still]) jobs.push(this.compiled(WARM_BUFFER, g));
    if (this.bakeKey > 0) jobs.push(this.bakeComputesReady());
    // Row 24a's item 7: each program's calm twin, made from a timer, outside the frame's own calls (graphs made inside them left the
    // frame's hot functions making numbers ever after: the allocation suite's lesson, and `followReads`' rule), and compiled as they
    // are; the march lands once they have too, so a storm coming or going builds nothing.
    const key = this.bakeKey;
    jobs.push(
      new Promise<void>((done) => {
        setTimeout(() => {
          const twins = this.calmTwinsOf(this.reads, key);
          this.calmG = twins.on;
          this.bakeCalmG = twins.bon;
          this.calmJump = twins.jon;
          this.bakeCalmJump = twins.bjon;
          // (And the far clouds' kept pictures' programs and their sheets, where they are asked for.)
          const kept = this.keptWanted() ? [this.startKept()] : [];
          void Promise.all([...twins.jobs, ...this.sheetTwins(), ...this.glowTwins(), ...kept]).then(() => done());
        }, 0);
      }),
    );
    CLOUD_MARCH_STATS.compiles++;
    this.building = Promise.all(jobs).then(() => {
      this.landed = true;
      CLOUD_MARCH_STATS.landed++;
      // (C1.1: what landed counted, and a program the card refused stands the clouds down.)
      censusNow(this.renderer);
    });
  }

  /**
   * Step 6: the march's programs kept at the light reads the dials ask for (`lightReadsOf(CLOUD_TUNE.lightCone)`, the tier's), each frame
   * before the march draws: a set for another count is built and compiled off the frame (as `build` does,
   * started from a timer: `startReads`), the set before drawn until it has landed, then swapped in and the one before disposed. The tier's curtain waits the work out (`readsReady`). Allocates nothing while nothing moves.
   */
  private followReads(): void {
    const next = this.readsNext;
    if (next && next.landed) {
      // (Row 24a: a program carried over unchanged is the very program drawn, never disposed.)
      if (next.on !== this.marchG) this.marchG?.material.dispose();
      this.marchG = next.on;
      this.reads = next.reads;
      if (next.bon !== this.bakeG) this.bakeG?.material.dispose();
      this.bakeG = next.bon;
      this.bakeKey = next.bake;
      // (Row 24a's item 7: the calm twins swapped with their programs, the same rule.)
      if (next.con !== this.calmG) this.calmG?.material.dispose();
      if (next.bcon !== this.bakeCalmG) this.bakeCalmG?.material.dispose();
      this.calmG = next.con;
      this.bakeCalmG = next.bcon;
      // (The empty-air jump: each twin with the jump swapped with its program, the same rule.)
      if (next.jon !== this.marchJump) this.marchJump?.material.dispose();
      if (next.bjon !== this.bakeJump) this.bakeJump?.material.dispose();
      if (next.cjon !== this.calmJump) this.calmJump?.material.dispose();
      if (next.bcjon !== this.bakeCalmJump) this.bakeCalmJump?.material.dispose();
      this.marchJump = next.jon;
      this.bakeJump = next.bjon;
      this.calmJump = next.cjon;
      this.bakeCalmJump = next.bcjon;
      this.readsNext = null;
    }
    // A set to build is started outside the frame (a timer): built inside the frame's own calls, the graphs' making left the frame's
    // hot functions recompiled to make numbers (48 bytes a frame in the allocation suite's stand-in, ever after).
    if (this.readsNext || this.readsQueued || !this.landed || (lightReadsOf(CLOUD_TUNE.lightCone) === this.reads && bakeWantOf() === this.bakeKey)) return;
    this.readsQueued = true;
    setTimeout(this.startReadsLater, 0);
  }

  /**
   * Row 24a's item 3: the bake's frame (its computes landed): the frame's numbers into its kept record field by field, its floor, its
   * uniforms, its share of rows dispatched; answers whether the grids are whole. The grids start again (invalid) at the layers' change, a
   * cut, a frame the bake did not run, and the cadence's own (a jump, the reach, the floor, the lowest drawn layer, the scale, the light
   * handed over). Allocates nothing.
   */
  private bakeFrameNo = -10;
  private bakeStep(ctx: FxFrameContext): boolean {
    const c = this.bakeC;
    if (c === null || !c.landed) return false;
    const F = CLOUD_FEED;
    const u = CLOUD_U;
    const T = CLOUD_TUNE;
    const I = BAKE_IN;
    const cam = ctx.camera.position;
    const missed = ctx.frame !== this.bakeFrameNo + 1;
    this.bakeFrameNo = ctx.frame;
    const reset = missed || F.version !== this.bakeVersion || ctx.cameraCut === true;
    this.bakeVersion = F.version;
    I[0] = ctx.dt > 0 ? ctx.dt : 0;
    // (The first two sweeps' pace, 1 to start.)
    I[18] = T.bakeFirstSweeps;
    I[1] = cam.x;
    I[2] = cam.z;
    I[3] = reset ? 1 : 0;
    I[4] = CLOUD_SCALE[0];
    I[12] = F.baseScale;
    bakeFloorFrame(F.stack, F.count);
    if (!(I[5] === I[5])) return false;
    // The camera into the lowest drawn layer's own frame (its cloud at q stands at q plus its drift, as `planRings` takes it): the grids
    // ride that layer's wind, a kept cell staying on the cloud it was baked from. A cell's place less the camera is the same in either
    // frame, and it is all the uniforms carry.
    const drift = F.drift;
    if (drift !== null) {
      I[1] -= drift[I[19] * 4];
      I[2] -= drift[I[19] * 4 + 1];
    }
    I[6] = u.t1.z;
    I[7] = u.light.x;
    I[8] = u.light.y;
    I[9] = u.light.z;
    I[10] = T.bakePeriod;
    I[11] = I[4] * T.longReach;
    I[13] = T.openness;
    // (Behind the loading screen, and in a new chain's first frames, a frame that finds the grids not valid bakes them whole.)
    I[15] = BAKE_QUICK.screen;
    // (The light with the high clouds' sheet in it, only while one stands.)
    c.sheet(SHEET_NOW.on);
    // (And the hero storm's densities, only while its program is the one drawn.)
    c.hero(this.heroLast && this.heroSet !== null ? this.heroSet.dens : null);
    // (The clouds' shadow's strength goes into each cell's light as it is baked, so it is written before the bake.)
    SUN_U.cs1.w = CLOUD_SHADOW_TUNE.strength;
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

  /**
   * One of the clouds' programs compiled off the frame against `into`, a target of the kind it is drawn into and never one that is resized (`WARM_TRACE`,
   * `WARM_BUFFER`): the renderer's depth and stencil flags that target's while it is asked (`withTargetDepth`), and its own target put back at once.
   */
  private compiled(into: THREE.RenderTarget, g: ChainGraph): Promise<unknown> {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    r.setRenderTarget(into);
    try {
      return Promise.resolve(withTargetDepth(r, () => r.compileAsync(g.mesh, FX_CAMERA))).catch(() => {});
    } finally {
      r.setRenderTarget(prev);
    }
  }

  /** Row 24a's item 3: the bake's computes made once (from the march's own functions) and compiled off the frame; answers their landing. */
  private bakeComputesReady(): Promise<void> {
    if (!this.bakeC) {
      const c = bakeComputes(CLOUD_U, { noise: this.noise!, face: CLOUD_FACE.face!, recipe: this.rn! });
      this.bakeC = new CloudBake(c.dens, c.depth, c.light, c.lightSheet);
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
   * its first ask) dispatched at the plane's world height `y` (NaN: 2 m under the camera) and read back: (the truth's depth, what the
   * bake lets through, 0, 0) a point, `SUN_CHECK_N`² of them, with the frame's numbers it was made at.
   */
  async sunCheck(o: { spacing?: number; y?: number; steps?: number; foot?: number; frames?: number; twin?: boolean }): Promise<Record<string, unknown>> {
    if (!this.landed || !this.noise || !this.rn || !CLOUD_FACE.face) return { none: 'the clouds are not built' };
    const r = this.renderer;
    // (With a hero storm drawn the truth holds it too, as the bake does.)
    const hero = this.heroLast ? this.heroSet!.field.picture : null;
    if (!this.sunCheckC || this.sunCheckSheet !== SHEET_NOW.on || this.sunCheckHero !== hero) {
      this.sunCheckC?.dispose?.();
      this.sunCheckSheet = SHEET_NOW.on;
      this.sunCheckHero = hero;
      this.sunCheckC = sunCheckCompute(CLOUD_U, { noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn, ...(hero ? { hero } : {}) }, SHEET_NOW.on ? sheetSourceOf(CLOUD_FACE.face) : null);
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
    // (With `twin`: the bake's light read back in the same turn, before any frame moves it, and the frame's numbers kept.)
    const halfOf = (raw: Any, count: number): Float32Array => {
      const h = new Uint16Array(raw.buffer, raw.byteOffset, count);
      const out = new Float32Array(count);
      for (let i = 0; i < count; i++) out[i] = THREE.DataUtils.fromHalfFloat(h[i]);
      return out;
    };
    const kept = o.twin === true ? [SUN_U.cs0, SUN_U.cs1, BAKE_U.bk0, BAKE_U.bk1, BAKE_U.bk2, BAKE_U.bk3].map((x) => x.clone()) : null;
    const checkRead = r.backend.copyTextureToBuffer(sunCheckPictureOf(), 0, 0, SUN_CHECK_N, SUN_CHECK_N, 0);
    const bakeReads = kept ? Array.from({ length: BAKE_L.depth }, (_, k) => r.backend.copyTextureToBuffer(BAKE_PICTURES.light, 0, 0, BAKE_N, BAKE_N, k)) : [];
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

  /** Step 6: the set for the light reads the dials ask for, built and compiled off the frame; answers its landing, or null. */
  private startReads(): Promise<void> | null {
    if (this.readsNext) return this.readsNext.done;
    const want = lightReadsOf(CLOUD_TUNE.lightCone);
    const wantBake = bakeWantOf();
    if (!this.landed || (want === this.reads && wantBake === this.bakeKey) || !this.noise || !this.rn || !CLOUD_FACE.face) return null;
    const r = this.renderer;
    const reversed = r.reversedDepthBuffer === true;
    const depth = this.sceneTarget.depthTexture as THREE.Texture;
    const jobs: Promise<unknown>[] = [];
    // Row 24a: only the programs that change are built (the bake moved alone keeps today's program, and the other way round).
    const plainSame = want === this.reads && this.marchG !== null && this.marchJump !== null;
    const on = plainSame ? this.marchG! : marchGraph(CLOUD_U, { depth, see: this.see!, reversed, noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn }, want, MARCH_PLAIN);
    // (The empty-air jump: its twin made again with its program, the same rule.)
    const jon = plainSame ? this.marchJump! : marchGraph(CLOUD_U, { depth, see: this.see!, reversed, noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn }, want, jumpOf(MARCH_PLAIN));
    // (A bake program takes its live steps from the bake's number alone: the tier's light reads build nothing of it.)
    const bakeSame = wantBake === this.bakeKey && (wantBake === 0 || (this.bakeG !== null && this.bakeJump !== null));
    let bon: ChainGraph | null = bakeSame ? this.bakeG : null;
    let bjon: ChainGraph | null = bakeSame ? this.bakeJump : null;
    if (!bakeSame && wantBake > 0) {
      const bs = { depth, see: this.see!, reversed, noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn, bake: BAKE_PICTURES };
      bon = marchGraph(CLOUD_U, bs, want, bakeVariantOf(wantBake));
      bjon = marchGraph(CLOUD_U, bs, want, jumpOf(bakeVariantOf(wantBake)));
      jobs.push(this.bakeComputesReady());
    }
    if (!plainSame) jobs.push(this.compiled(WARM_TRACE, on));
    if (!bakeSame && bon) jobs.push(this.compiled(WARM_TRACE, bon));
    // (The empty-air jump: and each one's twin with the jump.)
    if (!plainSame) jobs.push(this.compiled(WARM_TRACE, jon));
    if (!bakeSame && bjon) jobs.push(this.compiled(WARM_TRACE, bjon));
    // Row 24a's item 7: the calm twins made again with either program, here outside the frame already.
    const twinsSame = plainSame && bakeSame && this.calmG !== null && this.calmJump !== null;
    let con: ChainGraph | null = twinsSame ? this.calmG : null;
    let bcon: ChainGraph | null = twinsSame ? this.bakeCalmG : null;
    let cjon: ChainGraph | null = twinsSame ? this.calmJump : null;
    let bcjon: ChainGraph | null = twinsSame ? this.bakeCalmJump : null;
    if (!twinsSame) {
      const t = this.calmTwinsOf(want, wantBake);
      con = t.on;
      bcon = t.bon;
      cjon = t.jon;
      bcjon = t.bjon;
      jobs.push(...t.jobs);
    }
    CLOUD_MARCH_STATS.compiles++;
    const made = { reads: want, bake: wantBake, on, bon, con, bcon, jon, bjon, cjon, bcjon, landed: false, done: Promise.resolve() };
    made.done = Promise.all(jobs).then(() => {
      made.landed = true;
      censusNow(this.renderer);
    });
    this.readsNext = made;
    return made.done;
  }

  /**
   * Row 24a's item 7: the calm twins (`MarchVariant.calm`) of today's program at `reads`, and of the bake's where `bake` names one, made
   * and their compiles asked. Called outside the frame alone (a timer).
   */
  private calmTwinsOf(reads: number, bake: number): { on: ChainGraph; bon: ChainGraph | null; jon: ChainGraph; bjon: ChainGraph | null; jobs: Promise<unknown>[] } {
    const r = this.renderer;
    const reversed = r.reversedDepthBuffer === true;
    const depth = this.sceneTarget.depthTexture as THREE.Texture;
    const s = { depth, see: this.see!, reversed, noise: this.noise!, face: CLOUD_FACE.face!, recipe: this.rn! };
    const on = marchGraph(CLOUD_U, s, reads, calmOf(MARCH_PLAIN));
    const bon = bake > 0 ? marchGraph(CLOUD_U, { ...s, bake: BAKE_PICTURES }, reads, calmOf(bakeVariantOf(bake))) : null;
    // (The empty-air jump: each calm twin's own twin with the jump.)
    const jon = marchGraph(CLOUD_U, s, reads, jumpOf(calmOf(MARCH_PLAIN)));
    const bjon = bake > 0 ? marchGraph(CLOUD_U, { ...s, bake: BAKE_PICTURES }, reads, jumpOf(calmOf(bakeVariantOf(bake)))) : null;
    const jobs: Promise<unknown>[] = [];
    for (const g of [on, bon, jon, bjon]) if (g) jobs.push(this.compiled(WARM_TRACE, g));
    return { on, bon, jon, bjon, jobs };
  }

  /**
   * The hero storm's programs kept at what stands (the shape loaded, the light reads, the bake), each frame before the march draws: a set for anything else is made
   * and compiled away from the frame (a timer: `followReads`' rule), the one before it drawn until it has landed (another shape's never: our own storm stands
   * then), and none is made while none is wanted (`heroWanted`: no storm wears a shape and the weather here brings none). Says to the run which shape can be drawn
   * from the next frame on (`HERO_RUN.landed`), so our own storm steps aside for it and no sooner. Allocates nothing while nothing moves.
   */
  private followHero(): void {
    this.takeHero();
    if (!this.heroDue()) return;
    this.heroQueued = true;
    setTimeout(this.startHeroLater, 0);
  }
  /** A set that has landed drawn from now on in place of the one before, and the run told which shape that is. */
  private takeHero(): void {
    const next = this.heroNext;
    // (The first of them waits for the bake's grids too: they start again as a shape is loaded where they must stand taller for it, and the storm would show in
    // the plainer light until they are whole. Its own cloud comes into them over the sweep after (`bakePeriod`), as any cloud's does that is put down whole.)
    if (next !== null && next.landed && (this.heroSet !== null || this.bakeSettled())) {
      const was = this.heroSet;
      this.heroSet = next;
      this.heroNext = null;
      this.heroSince = 0;
      if (was !== null) this.dropHero(was, was.shape !== next.shape, next.field);
    }
    // (A set that can lay no pictures past its walk is drawn on where it is drawn, and none are shown; it is not taken up anew while pictures are asked for.)
    const s = this.heroSet;
    HERO_RUN.landed = s !== null && (s.laid !== null || this.heroLast || !this.keptWanted()) ? s.number : 0;
  }
  /** Whether a set is to be begun now: one is wanted for the shape loaded, the light reads and the bake as they stand, none stands for them and none is on its way. */
  private heroDue(): boolean {
    if (HERO_RUN.number === 0 || this.heroNext !== null || this.heroQueued || this.readsNext !== null || !this.landed) return false;
    if (this.heroStands() || !heroWanted()) return false;
    if (heroFits()) return true;
    HERO_RUN.why = 'this card has no room for its picture beside the clouds\' others, so our own storm stands in its place';
    return false;
  }
  /** Frames drawn since the set that stands was taken, two at the most: the run stands the storm in it a frame after, and the frame after that has it in the picture. */
  private heroSince = 2;
  /** A set made with the clouds' other programs, behind the screen or the curtain they are made behind, on a world whose weather may bring a storm that wears it. */
  private async heroBehindScreen(): Promise<void> {
    if (this.building) await this.building;
    if (this.heroDue()) this.startHero();
  }
  /** Whether a set is asked for at all, made or not: the clouds wanted, a shape here, a storm in it wanted (`heroWanted`), and room for it on this card. */
  private heroAsked(): boolean {
    return CLOUD_DRAW.want && HERO_RUN.number > 0 && heroWanted() && heroFits();
  }
  /** A curtain's wait for a set, until it is `there` or as long as the loading screen itself waits for one (`stormWaitMs`): past it the picture is shown all the same, the set before drawing until this one lands. */
  private async heroWaited(there: () => boolean): Promise<void> {
    const t0 = performance.now();
    while (!there() && performance.now() - t0 < LOADING_TUNE.stormWaitMs) await new Promise<void>((done) => setTimeout(done, 30));
  }
  /**
   * Whether a big storm's programs leave the loading screen nothing to wait for (`CLOUD_READS.storm`): none asked for, or made, taken up by a drawn frame, and a
   * storm that stands already in the picture and in its baked light. Where no frame draws the clouds (under water), made is enough.
   */
  heroSettled(): boolean {
    if (!this.heroAsked()) return true;
    if (!this.landed) return this.building === null;
    if (this.heroNext !== null && !this.heroNext.landed) return false;
    if (!this.drewLast) return true;
    return this.heroStands() && this.heroSince > 1 && this.bakeSettled();
  }
  private heroQueued = false;
  private readonly startHeroLater = (): void => {
    this.heroQueued = false;
    this.startHero();
  };
  /** Whether the set drawn is the one for the shape loaded, the light reads and the bake as they stand, and can lay kept pictures where such are asked for. */
  private heroStands(): boolean {
    const s = this.heroSet;
    return s !== null && s.number === HERO_RUN.number && s.reads === this.reads && s.bake === this.bakeKey && (s.laid !== null || !this.keptWanted());
  }
  /**
   * A set begun: its picture handed to the card, then its programs laid out and their compiles asked one a turn, some frames between two (`HERO_TURN_MS`), so the
   * picture is held up by one program's work at a time and never by them all. Let go of on the way (the pass disposed of, a program refused), the turns stop.
   */
  private startHero(): void {
    const shape = HERO_RUN.shape;
    if (shape === null || this.heroNext !== null || !this.landed || !this.noise || !this.rn || !CLOUD_FACE.face) return;
    const r = this.renderer;
    const reads = this.reads;
    const bake = this.bakeKey;
    const laid: LaidPrograms | null = this.keptWanted() ? Array.from({ length: LAID_KINDS }, () => null) : null;
    // (Its picture onto the card now, not in the first frame its field is written from it.)
    r.initTexture?.(shape.picture);
    // (Its field, which every program of the set reads: the one that stands, or one made now, its compute a small program beside the others and written whole by the first
    // frame that has the storm to draw.)
    const kept = this.heroSet !== null && this.heroSet.shape === shape ? this.heroSet.field : null;
    let field: HeroField;
    try {
      field = kept ?? new HeroField((out) => heroFieldCompute(out, shape.picture));
    } catch (err) {
      this.heroDown(err instanceof Error ? err.message : String(err));
      return;
    }
    const cut = { noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn, hero: field.picture };
    const s = { ...cut, depth: this.sceneTarget.depthTexture as THREE.Texture, see: this.see!, reversed: r.reversedDepthBuffer === true };
    const made: HeroSet = { number: HERO_RUN.number, shape, field, reads, bake, laid, on: null, jon: null, bon: null, bjon: null, kept: null, dens: null, landed: false };
    this.heroNext = made;
    const t0 = performance.now();
    const jobs: Promise<unknown>[] = [field.compile(r).catch(() => {})];
    const program = (v: MarchVariant): ChainGraph => {
      const g = marchGraph(CLOUD_U, v.bake > 0 ? { ...s, bake: BAKE_PICTURES } : s, reads, heroOf(v));
      jobs.push(this.compiled(WARM_TRACE, g));
      return g;
    };
    const turns: (() => void)[] = [() => void (made.on = program(MARCH_PLAIN)), () => void (made.jon = program(jumpOf(MARCH_PLAIN)))];
    if (bake > 0) {
      turns.push(
        () => void (made.bon = program(bakeVariantOf(bake))),
        () => void (made.bjon = program(jumpOf(bakeVariantOf(bake)))),
        () => {
          // (A step of its own, as its march is: in the ordinary bake every sky would read the storm's shape, which costs a card even where no storm stands.)
          made.dens = bakeComputes(CLOUD_U, cut).dens;
          // (By a mark of its own: refused, it sets the hero alone down.)
          markCloudComputes([made.dens], 'bake-hero');
          jobs.push(Promise.resolve(r.compileComputeAsync([made.dens])).catch(() => {}));
        },
      );
    }
    // (And where kept pictures of the far clouds are asked for, those with the storm in them, and each program's twin that lays them.)
    if (laid !== null) {
      turns.push(() => void (made.kept = program(keptOf(bakeVariantOf(bake)))));
      for (const baked of bake > 0 ? [false, true] : [false]) {
        const v = laidOf(baked ? bakeVariantOf(bake) : MARCH_PLAIN);
        turns.push(() => void (laid[laidAt(baked, false, false)] = program(v)), () => void (laid[laidAt(baked, false, true)] = program(jumpOf(v))));
      }
    }
    CLOUD_MARCH_STATS.compiles++;
    const turn = (): void => {
      if (this.heroNext !== made) return;
      const make = turns.shift();
      if (make === undefined) {
        void Promise.all(jobs).then(() => {
          if (this.heroNext !== made) return;
          made.landed = true;
          censusNow(this.renderer);
          HERO_RUN.programsMs = performance.now() - t0;
          // (Its field's compute not made, and no row of the census says why: a storm whose field nobody writes is not drawn.)
          if (!field.landed && this.heroNext === made) this.heroDown('the program that writes its field could not be made');
        });
        return;
      }
      try {
        make();
      } catch (err) {
        this.heroDown(err instanceof Error ? err.message : String(err));
        return;
      }
      turnRest(turn);
    };
    turn();
  }
  /** The hero alone set down, a program of its own refused by the card or not to be made: its programs, its field and its shape's picture let go, none made again (`heroRefused`), the clouds and our own storm as they were. */
  private heroDown(why: string): void {
    heroRefused(why);
    for (const s of [this.heroSet, this.heroNext]) if (s !== null) this.dropHero(s, true);
    this.heroSet = null;
    this.heroNext = null;
    this.heroLast = false;
  }
  /** A set let go of: its programs, its shape's picture where `picture` says so, and its field but where another set goes on with it (`kept`). */
  private dropHero(s: HeroSet, picture: boolean, kept: HeroField | null = null): void {
    for (const g of [s.on, s.jon, s.bon, s.bjon, s.kept, ...(s.laid ?? [])]) g?.material.dispose();
    s.dens?.dispose?.();
    if (s.field !== kept) s.field.dispose();
    if (picture) s.shape.picture.dispose();
  }

  /**
   * The kept pictures of the far clouds (`cloudKept.ts` says which, `cloudKeptGpu.ts` draws and lays them): their programs at the march's own light (`KeptSet`) and the laying
   * (`keptShelf`). Made behind the loading screen where pictures are asked for as the world loads, else from a timer once they are; and while anything of it is not there, `KEPT_SAYS`
   * tells the timeline and every cloud is walked. (Those with a big storm in them are the storm's own set's, made with the rest of it: `HeroSet`.)
   */
  private keptShelf: KeptShelf | null = null;
  private keptSet: KeptSet | null = null;
  private keptNext: KeptSet | null = null;
  /** Whether what is missing of them is asked for, from the asking until all of it is there. */
  private keptUnderWay = false;
  /** Why the card would not have them, in words; none are made after. */
  private keptWhy: string | null = null;
  /** Whether pictures are asked for at all. */
  private keptWanted(): boolean {
    return keptAsked() && this.keptWhy === null;
  }
  /** The light their programs have to be made for, as one number: the light reads and the bake's. */
  private keptKeyNow(): number {
    return this.reads * 8 + this.bakeKey;
  }
  /** Whether all of them is there for the march as it stands: the programs, the laying, the sheets. */
  private keptThere(): boolean {
    return this.keptSet !== null && this.keptSet.key === this.keptKeyNow() && this.keptShelf !== null && this.keptShelf.landed && keptSheetsStand();
  }
  /** Whether a big storm's programs, where such a one is drawn, can lay them past their walk: until they can, none is shown. */
  private keptLaid(): boolean {
    return HERO_NOW[0] < 0.5 || this.heroSet === null || this.heroSet.laid !== null;
  }
  /** The frame's look at them: programs that have landed taken up, what is missing asked for (from a timer: `followReads`' rule), and whether they can be drawn and laid told to the timeline. Allocates nothing while nothing moves. */
  private followKept(): void {
    const next = this.keptNext;
    if (next !== null && next.landed) {
      this.dropKeptSet(this.keptSet);
      this.keptSet = next;
      this.keptNext = null;
    }
    const wanted = this.keptWanted();
    const made = this.keptThere();
    KEPT_SAYS[0] = wanted && made && this.keptLaid() && !this.wholeNow && (this.bakeKey === 0 || this.bakeValid) ? 1 : 0;
    // (Nor while the march's own programs or a storm's are on their way, one set of programs after the other.)
    if (this.keptUnderWay || this.keptNext !== null || !this.landed || this.readsNext !== null || this.heroNext !== null) return;
    if (wanted ? made : !keptSheetsStand()) return;
    this.keptUnderWay = true;
    setTimeout(this.keptLater, 0);
  }
  private readonly keptLater = (): void => void this.startKept();
  /** What is missing of them made, and their compiles asked: the sheets for the dials as they stand, the laying, the programs; or, none asked for any more, the sheets let go of. Called outside the frame alone. Answers all of it there. */
  private async startKept(): Promise<void> {
    this.keptUnderWay = true;
    try {
      if (this.keptWanted()) {
        await this.keptMade();
        censusNow(this.renderer);
      } else {
        keptLetGo(2);
        keptSheetsShut();
      }
    } catch (err) {
      this.keptDown(err instanceof Error ? err.message : String(err));
    } finally {
      this.keptUnderWay = false;
    }
  }
  /** Their programs one a turn, as a big storm's are (`turnRest`): the dots', then for the light bake and today's light, with the storm anvil's code and without, with the empty-air jump and without, the march's that lays them. */
  private async keptMade(): Promise<void> {
    if (!this.noise || !this.rn || !CLOUD_FACE.face) return;
    const r = this.renderer;
    const reversed = r.reversedDepthBuffer === true;
    const depth = this.sceneTarget.depthTexture as THREE.Texture;
    if (!keptSheetsStand()) {
      keptLetGo(7);
      keptSheetsOpen(r, this.quarter.width * this.quarter.height);
    }
    this.keptShelf ??= new KeptShelf({ p0: CLOUD_U.p0, p1: CLOUD_U.p1, t1: CLOUD_U.t1, turn: CLOUD_U.turn, tr: CLOUD_U.tr, qs: CLOUD_RU.qs, low: CLOUD_U.bd[3], depth, reversed });
    const jobs: Promise<unknown>[] = [this.keptShelf.compile(r)];
    const key = this.keptKeyNow();
    if (this.keptNext === null && (this.keptSet === null || this.keptSet.key !== key)) {
      const made: KeptSet = { key, dots: null, laid: Array.from({ length: LAID_KINDS }, () => null), landed: false };
      this.keptNext = made;
      const s = { depth, see: this.see!, reversed, noise: this.noise, face: CLOUD_FACE.face, recipe: this.rn };
      const reads = this.reads;
      const bake = this.bakeKey;
      const program = (v: MarchVariant): ChainGraph => {
        const g = marchGraph(CLOUD_U, v.bake > 0 ? { ...s, bake: BAKE_PICTURES } : s, reads, v);
        jobs.push(this.compiled(WARM_TRACE, g));
        return g;
      };
      const turns: (() => void)[] = [() => void (made.dots = program(keptOf(bakeVariantOf(bake))))];
      for (const baked of bake > 0 ? [true, false] : [false]) {
        for (const calm of [true, false]) {
          const plain = laidOf(baked ? bakeVariantOf(bake) : MARCH_PLAIN);
          const v = calm ? calmOf(plain) : plain;
          turns.push(() => void (made.laid[laidAt(baked, calm, false)] = program(v)), () => void (made.laid[laidAt(baked, calm, true)] = program(jumpOf(v))));
        }
      }
      CLOUD_MARCH_STATS.compiles++;
      for (const turn of turns) {
        turn();
        await new Promise<void>(turnRest);
        // (Let go of on the way, the pass with them.)
        if (this.keptNext !== made) return;
      }
      await Promise.all(jobs);
      made.landed = true;
      return;
    }
    await Promise.all(jobs);
  }
  private dropKeptSet(s: KeptSet | null): void {
    if (s !== null) for (const g of [s.dots, ...s.laid]) g?.material.dispose();
  }
  /**
   * The strip of the next set the timeline asks for, drawn, once the frame's own clouds are: outside what the clouds' own card time is read over, so no give-way of theirs answers for it.
   * (Of a first set with half its dots it may ask for more than one.) Allocates nothing.
   */
  private keptStrip(r: Any): void {
    if (KEPT_PIECE[0] < 0.5 || KEPT_SAYS[0] < 0.5 || this.keptShelf === null || this.keptSet === null) return;
    const g = HERO_NOW[0] > 0.5 && this.heroSet !== null ? this.heroSet.kept : this.keptSet.dots;
    if (g === null) return;
    keptRiseInto();
    while (KEPT_PIECE[0] > 0.5) this.keptShelf.draw(r, g.mesh, FX_CAMERA);
  }
  /** The pictures alone set down, a program of theirs refused by the card: every cloud is walked from here on. */
  private keptDown(why: string): void {
    this.keptWhy = why;
    this.dropKeptSet(this.keptNext);
    this.dropKeptSet(this.keptSet);
    this.keptNext = null;
    this.keptSet = null;
    KEPT_SAYS[0] = 0;
    keptLetGo(8);
    console.warn(`[clouds] the far clouds are not kept as pictures, ${why}; every cloud is walked`);
  }
  /** All of it let go of with the pass; the sheets with the last one, since another pass goes on with the sets that stand in them. */
  private dropKept(last: boolean): void {
    this.dropKeptSet(this.keptSet);
    this.dropKeptSet(this.keptNext);
    this.keptShelf?.dispose();
    this.keptSet = null;
    this.keptNext = null;
    this.keptShelf = null;
    if (!last) return;
    KEPT_SAYS[0] = 0;
    keptLetGo(8);
    keptSheetsShut();
  }

  /** The high clouds' sheet's twins of the composite and the motion, made and their compiles asked. Called outside the frame alone (`build`'s timer). */
  private sheetTwins(): Promise<unknown>[] {
    const r = this.renderer;
    const reversed = r.reversedDepthBuffer === true;
    const depth = this.sceneTarget.depthTexture as THREE.Texture;
    const sheet = sheetSourceOf(CLOUD_FACE.face!);
    this.compSheetG = compositePair({ input: this.input, trace: this.traceIn, depth, see: this.see!, world: this.seeWorld ?? WORLD_NONE, reversed, sheet });
    this.motionSheetG = motionGraph(this.marchNodes(), CLOUD_RU, { motion: this.sceneMotion ?? MOTION_STAND_IN, depth, light: this.traceIn.light, dist: this.traceIn.dist, reversed, sheet });
    return [this.motionSheetG, this.compSheetG.shafts, this.compSheetG.still].map((g) => this.compiled(WARM_BUFFER, g));
  }

  /** The composite's twins with ships' and bolts' light, a ship's shade and a storm's flashes, made and their compiles asked. Called outside the frame alone (`build`'s timer). */
  private glowTwins(): Promise<unknown>[] {
    const from: CompositeSources = { input: this.input, trace: this.traceIn, depth: this.sceneTarget.depthTexture as THREE.Texture, see: this.see!, world: this.seeWorld ?? WORLD_NONE, reversed: this.renderer.reversedDepthBuffer === true, glow: GLOW_SOURCE };
    this.compGlowG = compositePair(from);
    this.compSheetGlowG = compositePair({ ...from, sheet: sheetSourceOf(CLOUD_FACE.face!) });
    this.renderer.initTexture?.(outlinePicture());
    this.glowBallC = glowBallCompute(GLOW_SOURCE, CLOUD_U);
    this.glowGridC = glowGridCompute(GLOW_SOURCE, CLOUD_U);
    this.glowBallC.dispatchSize = GLOW_DISPATCH.ball;
    this.glowGridC.dispatchSize = GLOW_DISPATCH.grid;
    this.glowBothC = [this.glowBallC, this.glowGridC];
    markCloudComputes([this.glowBallC], 'glow-ball');
    markCloudComputes([this.glowGridC], 'glow-grid');
    const computes = Promise.resolve(this.renderer.compileComputeAsync(this.glowBothC)).catch(() => {});
    return [this.compGlowG.shafts, this.compGlowG.still, this.compSheetGlowG.shafts, this.compSheetGlowG.still].map((g) => this.compiled(WARM_BUFFER, g)).concat(computes);
  }

  /**
   * The frame's flash and lights summed through the clouds, before the composite that reads them: only on a frame one stands (a ship's shade alone asks for none) and the bake can say
   * where there is cloud (`glowStands`). The march's landing waits for both computes, so neither is run before it can be. Allocates nothing.
   */
  private glowStep(): void {
    const { count, how } = GLOW_U;
    if (!CLOUD_GLOW.wanted || this.glowGridC === null || !(how.z > 0) || !(count.x + count.y > 0)) return;
    this.renderer.compute(count.y > 0 ? this.glowBothC : this.glowGridC);
  }

  /**
   * Step 6: the march's programs at the light reads the dials ask for, built and landed (the tier's curtain waits it out; a frame
   * then swaps them in); at once where they stand already or the clouds are not built. And then a hero storm's, where a storm wears one.
   */
  readsReady(): Promise<void> {
    return (this.startReads() ?? Promise.resolve()).then(() => this.heroReady()).then(() => this.keptReady());
  }
  /** And the kept pictures' at that light, where pictures are asked for: the same wait, for the dials as they stand now. */
  private keptReady(): Promise<void> {
    keptDialsTake();
    return this.heroWaited(() => this.keptSettled());
  }
  /**
   * Whether the kept pictures leave a screen nothing to wait for: none asked for, or all of them there and taken up; and where no frame draws the clouds. (Whether the rain of a world come
   * to is one that closes its sky, and so asks for them, is known once a frame there is drawn: `KEPT_GREY`. So the loading screen asks after its first.)
   */
  keptSettled(): boolean {
    return !this.keptWanted() || !this.drewLast || (this.readsNext === null && this.keptThere());
  }
  /**
   * A hero storm's programs at the march's own light and bake, landed and swapped in by a frame, where they are asked for (nothing to wait for else, nor where no
   * frame draws the clouds): waited for behind the same curtain, or the storm would stand at the quality before for some seconds after it, and its programs would be
   * made in play.
   */
  private heroReady(): Promise<void> {
    return this.heroWaited(() => !this.heroAsked() || !this.drewLast || (this.readsNext === null && this.heroStands()));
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
      CLOUD_DRAW.waiting = "the noise's compute (compiling off the frame)";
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
   * All that a new pass draws its first frame with, made and landed: its programs, the baked light's and the calm twins among them, which its
   * warm-up list (`materials`) cannot name yet, its computes and the noises, and a big storm's where one is wanted. The Effects switch changes the picture over
   * only after it: a chain shown sooner has no clouds and no shade under them, and its eye takes its first answer from a sky without any. Nothing where none are
   * wanted.
   */
  async readyToDraw(): Promise<void> {
    if (!CLOUD_DRAW.want) return;
    this.build();
    if (this.building) await this.building;
    if ((this.noise && !this.noise.baked) || (this.rn && !this.rn.baked)) await this.bakeBehindScreen();
    await this.heroBehindScreen();
    await this.heroWaited(() => this.heroNext === null || this.heroNext.landed);
    // (Taken here: this pass has drawn no frame to take it up in, and its first has the storm already.)
    this.takeHero();
  }

  /**
   * The clouds' consolidation, C1.1: a census's rows read for the march's own count (`bakeFits`) and for any of the clouds' programs
   * the card refused (three's pipeline state, never the warm-up's timer): then the clouds stand down with one console line saying which
   * and why, and nothing is retried (`CLOUD_GUARD.why`; `enabled` answers no from then on, the report says it).
   */
  private guardRows(rows: CensusRow[]): void {
    countMarch(rows);
    // (A hero storm's own refused: the hero alone is set down, and the clouds go on with our own storm in its place.)
    const hero = heroFailures(rows);
    if (hero.length > 0 && !HERO_RUN.refused) this.heroDown(rowWords(rowSaying(hero), deviceLimitsOf(this.renderer)));
    // (And one of the kept pictures': they alone are.)
    const kept = keptFailures(rows);
    if (kept.length > 0 && this.keptWhy === null) this.keptDown(rowWords(rowSaying(kept), deviceLimitsOf(this.renderer)));
    if (CLOUD_GUARD.why !== null) return;
    const bad = cloudFailures(rows);
    if (bad.length === 0) return;
    const more = bad.filter((r) => r.stage !== 'vertex').length - 1;
    CLOUD_GUARD.why = `a program of theirs failed on this card: ${rowWords(rowSaying(bad), deviceLimitsOf(this.renderer))}${more > 0 ? ` (and ${more} more of their programs)` : ''}`;
    console.error(`[clouds] stood down, ${CLOUD_GUARD.why}; nothing is retried, and the sky is drawn without them until a reload`);
  }

  enabled(ctx: FxFrameContext): boolean {
    CLOUD_DRAW.ready = this.progress();
    if (CLOUD_GUARD.why !== null) {
      // (C1.1: stood down, a program of theirs failed on the card.)
      this.drewLast = false;
      CLOUD_DRAW.drew = false;
      return false;
    }
    // Under water it draws as in the air (small fixes 2, item 4): the composite is told the camera is below the surface
    // (`prepareReuse`'s CT.w), and the clouds' shadow, written by `render` each frame it draws, stays on what is lit down there.
    const draws = cloudsWouldDraw(ctx.space, AIR.frame.on && AIR.tables !== null && AIR.tables.ready);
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
    return cloudsWhyNot(ctx.space, AIR.frame.on && AIR.tables !== null && AIR.tables.ready);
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
    // What lights and shades the clouds besides, by the same light's way and as wide as that light is: the sun's or the moon's.
    {
      const I = GLOW_IN;
      const sd = AIR.frame.sunDir;
      I[0] = cam.x;
      I[1] = cam.y;
      I[2] = cam.z;
      I[3] = ld.x;
      I[4] = ld.y;
      I[5] = ld.z;
      I[6] = ld.x * sd.x + ld.y * sd.y + ld.z * sd.z > 0.99999 ? AIR.frame.sunRadius : AIR.frame.nightSizeDeg * HALF_DEG;
      I[7] = ctx.dt > 0 ? ctx.dt : 0;
      writeGlow();
    }
    writeRimNow(u, AIR.frame.sunDir.y);
    // The moon wave (M1): the night body's lit part (its middle, the way to its star, its drawn size and its disc's share of it) and the
    // casting sun's height, field by field into the kept record, then its seven records worked from them (allocating nothing).
    {
      const f = AIR.frame;
      const I = LIT_IN;
      I.cx = f.moonDir.x;
      I.cy = f.moonDir.y;
      I.cz = f.moonDir.z;
      I.lx = f.nightLit.x;
      I.ly = f.nightLit.y;
      I.lz = f.nightLit.z;
      I.sizeDeg = f.nightSizeDeg;
      I.discFill = f.nightDiscFill;
      I.sunY = f.sunDir.y;
      writeLitFrame(u.lp);
    }
    // Pass 3, wave 2 (maker B, the night): the share of the night's floor the clouds take (the drama, eased in as the sun goes 0
    // to 6 degrees down: its sine 0 to -0.1) times the floor as a sky radiance (an even hemisphere giving its light on a level
    // surface is that light over pi), field by field. At the drama's 0 start the clouds are lit by the moons and the sky they
    // hide alone (a real night: dark gaps in the stars); at 1 by the floor as the land is.
    const fl = AIR.frame.floor;
    const nv = u.night;
    const sunDown = -AIR.frame.sunDir.y * NIGHT_EASE;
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
    // The cabin wave: the inside's reach this frame (the frame's `insideReach`, metres of the world, never the clouds' scale: how far
    // from the camera a surface marked inside may stand and be the inside it is in; nought outside every hull and building, where no
    // ray is cleared), in t11.w, a lane of a vector the march already binds that no program read before it. Held to nought or more here
    // as well as in `updateContext`: the clouds' suites hand the pass contexts built by hand, without the field.
    const ir = ctx.insideReach;
    u.t11.w = ir > 0 ? ir : 0;
    this.frameNo++;
    // The jitter's switch (the far steps' phase, `tr.z`, is written with the frame's place below, `prepareReuse`).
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
    // The high clouds' sheet: whether one stands this frame, and its numbers.
    SHEET_CAM[0] = cam.x;
    SHEET_CAM[1] = cam.y;
    SHEET_CAM[2] = cam.z;
    sheetFrame(F.stack, F.count, F.drift, F.layers);
    this.prepareReuse(ctx);
  }

  /**
   * Pass 3, wave 2 (maker T): the give-way's step, then each layer's reach (the ray's end the farthest a drawn layer reaches) and the
   * steps (`writeWayInto`); whether this frame resets the history (a cut, a frame not drawn, the layers changed); last frame's camera
   * against this one's (the move in doubles, its turn and tangents); the fill-in's dials. Allocates nothing.
   */
  private prepareReuse(ctx: FxFrameContext): void {
    const u = CLOUD_U;
    const R = CLOUD_RU;
    const F = CLOUD_FEED;
    const cam = ctx.camera.position;
    const cut = ctx.cameraCut === true;
    // The clouds give way under load (`cloudDyn.ts`): the controller's frame before the picture is sized (`sizeTrace`), so the frame is
    // drawn at the size of the rung it stands on. The two writers after it write the dials' own numbers on every rung. A frame that draws
    // no clouds, in a room no sky is seen from, says nothing of what they cost: nothing is sampled, and the rung holds.
    dynStep(DYN_STATE, giveWayActs(cut) && !SHUT.now);
    writeReachInto(u, F.stack, F.count);
    writeWayInto(u);
    writeBorderInto(u);
    // Step 2's part A: the clouds' one scale, which the history's drift below is multiplied by.
    const sc = CLOUD_SCALE[0];
    const whole = CLOUD_TUNE.reuse < 0.5;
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
    // His parts 6 and 8: the frame's place in every four by four, the Bayer order walked over sixteen frames, and its start offset's
    // share (the place's Bayer value over sixteen), the same for every ray of the frame.
    const pl = this.place;
    bayerPlaceInto(this.frameNo, pl);
    R.qs.z = pl[0];
    R.qs.w = pl[1];
    ru.y = pl[2];
    // ...and the far steps' phase, moved on once each time a pixel is marched: the frame over sixteen under the fill-in, every frame
    // with it off (`writeFarPhase`; the even steps' share above untouched). Both march programs, with the skip and without it, read it.
    writeFarPhase(u, this.frameNo, whole);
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
    // His part 10: his turn's term, the angle between last frame's turn and this one's (the chord of the two turns' difference,
    // sqrt(3 - their elements' sum of products), within 4e-6 of the angle at his 0.01 rad), worked in the frame's doubles.
    const dot = mw[0] * pc[5] + mw[1] * pc[6] + mw[2] * pc[7] + mw[4] * pc[8] + mw[5] * pc[9] + mw[6] * pc[10] + mw[8] * pc[11] + mw[9] * pc[12] + mw[10] * pc[13];
    const TT2 = CLOUD_TUNE;
    const turnX = reset ? 0 : Math.sqrt(dot < 3 ? 3 - dot : 0) / (TT2.turnFull > 1e-6 ? TT2.turnFull : 1e-6);
    R.rd2.x = TT2.turnShare * (turnX < 1 ? turnX : 1);
    // ...and the scale the trace's drift is times for his wind's share; and the even reach as a distance in kilometres, past which a
    // marched pixel's cloud takes at most `freshFar` of its new ray (`farFreshOf`).
    R.rd2.z = sc;
    R.rf.y = TT2.evenReach * sc * DIST_UNIT;
    // The see-through wave: the see-through band (metres times the scale, `seeFrontOf`), in ct.z, a lane of a vector the composite already
    // binds that no program read before it (its x and y the trace's size, written as the trace is read).
    R.ct.z = TT2.seeBand * sc;
    // Small fixes 2, item 4: whether the camera is below the water's surface (`cameraSubmerged`, the strict answer anything drawn
    // reads, never the safe `cameraUnderwater` with its margin over plain air), in ct.w, the vector's free lane: the composite then
    // lays the cloud behind the water's sheet. One or nought into a lane begun as a fraction (nothing is made).
    R.ct.w = ctx.cameraSubmerged ? 1 : 0;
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
    // How far over the eye the lowest cloud's bottom stands, for the resolve's twin, which is done at once with whatever ends under it;
    // 0 with the eye at that height or over it, or with no layer to be under, where the plain resolve is drawn, which never reads it.
    const b = F.bands;
    const up = b !== null && b[1] > b[0] ? b[0] - cam.y : 0;
    dc.w = up > 0 ? up * DIST_UNIT : 0;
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
   * The rows are those of the part of the target the picture takes (its `viewport`), so each band has its share of the rays at every
   * size. Allocates nothing.
   */
  private marchInBands(r: Any, into: Any, mesh: Any, bands: number): void {
    if (bands <= 1) {
      r.render(mesh, FX_CAMERA);
      return;
    }
    const auto = r.autoClear;
    const w = into.viewport.z;
    const h = into.viewport.w;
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
      into.scissor.set(0, 0, into.width, into.height);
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
   * Row 24a's program probe (`__debug.clouds({ programs: { a, b } })`, debugging's alone): two march programs, each a count of light
   * reads and a variant (`MarchVariant`), built and compiled off the frame when asked (the only programs it builds, never in a frame the
   * player did not ask for), then on the next frame each drawn into both the quarter and the whole
   * trace at that frame's numbers and read back, every byte compared; the frame then draws its own program over them as ever.
   */
  private pprobe: { a: ChainGraph; b: ChainGraph; ready: boolean; keep: boolean; done: (out: Record<string, unknown>) => void; spec: { a: MarchProgramSpec; b: MarchProgramSpec } } | null = null;
  probeProgramsNext(a: MarchProgramSpec, b: MarchProgramSpec, keep = false): Promise<Record<string, unknown>> {
    if (!this.landed || !this.noise || !this.rn || !CLOUD_FACE.face) return Promise.resolve({ programs: 'the march has not landed' });
    const r = this.renderer;
    const reversed = r.reversedDepthBuffer === true;
    const depth = this.sceneTarget.depthTexture as THREE.Texture;
    const make = (p: MarchProgramSpec): ChainGraph => marchGraph(CLOUD_U, { depth, see: this.see!, reversed, noise: this.noise!, face: CLOUD_FACE.face!, recipe: this.rn!, bake: p.variant.bake > 0 ? BAKE_PICTURES : undefined, hero: p.variant.hero === true ? this.heroSet!.field.picture : undefined }, p.reads, p.variant);
    const ga = make(a);
    const gb = make(b);
    const jobs = [this.compiled(WARM_TRACE, ga), this.compiled(WARM_TRACE, gb)];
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
    // The empty-air jump: a side built with the jump (`jump: true`) is drawn with the jump's lane on (`l12.x` 2, put back after, put
    // back too if the draw throws) wherever the map's bound is whole and the warp within its borders, as `writeWayInto` sets it, so
    // the jump is shown against the program without it within one frame's numbers whatever the frame's own lane; where the bound is
    // not whole the lane is the frame's (the answer says which): a side's own uniform for its draw alone. The program without the jump
    // reads no lane but `l12.w`.
    const lane = CLOUD_U.l12.x;
    const warpWithin = CLOUD_SCALE[0] * CLOUD_LOOK.warp <= JUMP_WARP_MOST;
    const canJump = JUMP_STATE.valid && warpWithin;
    const forced = canJump && (p.spec.a.variant.jump === true || p.spec.b.variant.jump === true);
    for (const into of targets) {
      for (const g of [p.a, p.b]) {
        r.setRenderTarget(into);
        const jumpSide = (g === p.a ? p.spec.a : p.spec.b).variant.jump === true;
        if (jumpSide && canJump) CLOUD_U.l12.x = 2;
        try {
          r.render(g.mesh, FX_CAMERA);
        } finally {
          CLOUD_U.l12.x = lane;
        }
        // (The part this frame's picture takes: the rest of the target holds what the clear left, alike on both sides.)
        const out: Promise<ArrayBufferView>[] = [];
        for (let i = 0; i < into.textures.length; i++) out.push(r.readRenderTargetPixelsAsync(into, 0, 0, into.viewport.z, into.viewport.w, i));
        reads.push(out);
      }
      sizes.push([into.viewport.z, into.viewport.w]);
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
        // (The jump's lane as the frame had it, whether a side was drawn with it on, and why it could be: the bound whole, the warp within.)
        p.done({ programs: p.spec, targets: per, same: all === 0, jump: { frameLane: lane > 1.5, forced, valid: JUMP_STATE.valid, warpWithin } });
      },
      (err) => p.done({ programs: p.spec, error: String(err) }),
    );
  }
  private probeBands(r: Any, into: Any, mesh: Any): void {
    const p = this.probe!;
    this.probe = null;
    const w = into.viewport.z;
    const h = into.viewport.w;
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
    if (HERO_RUN.number > 0) this.followHero();
    // (A hero storm is drawn by its own programs, landed, while the run has stood one near enough, in the frame our own storm steps aside.)
    const hero = this.heroSet !== null && HERO_NOW[0] > 0.5 ? this.heroSet : null;
    if (this.heroSince < 2) this.heroSince++;
    // (Behind the loading screen, and in a new chain's first frames, the first frame that draws it has the light bake's grids made whole again, its cloud in them.)
    if (hero !== null && !this.heroLast && BAKE_QUICK.screen > 0.5) this.bakeVersion = -1;
    this.heroLast = hero !== null;
    if (output === null || !this.marchG || !this.compG || !this.resolveG || !this.motionG) return false;
    const r = ctx.renderer as Any;
    const u = CLOUD_U;
    const R = CLOUD_RU;
    if (u.p1.z !== input.width || u.p1.w !== input.height) {
      u.p1.z = input.width;
      u.p1.w = input.height;
    }
    const whole = this.wholeNow;
    this.sizeTrace();
    // Step 6b: the clouds' own card time for the controller (`cloudDyn.ts`): one span of three's GPUTimer from the map's computes to the
    // clouds' last pass, on the frames the controller asks for it (`timeCard`: one in `cardEvery`, while it samples, where the card's
    // clock is trusted and it is on). Three gives every pass the span holds its timestamp writes and reads them back, making its records
    // on a frame it times (the timer's, an array a pass, a map, the readback and its promises: 2.8 KB a frame timed every frame, step 6b's
    // check and fixes), so it times one frame in eight and none held or with the controller off.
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
    // The drawn storm's field after the map and before the light bake: written whole in the first frame that has the storm to draw and wherever the storm jumps, so whatever
    // reads it in that frame reads that storm; as its life moves it on, a few rows a frame, a round some half a second long (`FieldClock`).
    if (hero !== null) {
      hero.field.clock.dt[0] = ctx.dt;
      hero.field.frame(r);
    }
    // Row 24a's item 3: the light bake's share of its grids this frame, after the map is rewritten for this camera (its densities read the
    // map), within the clouds' card time; its program drawn only while the grids are whole.
    BAKE_OUT[8] = 0;
    this.bakeValid = this.bakeKey > 0 && this.bakeStep(ctx);
    // (The ships' light in the clouds asks for the densities alone, which stand while the light's own way through them is worked anew: at dusk, and at a change of quality.)
    glowStands(this.bakeValid || BAKE_OUT[8] > 0.5);
    // Row 24a's item 8 and its close: the clouds' shadow's frame after the bake's (drawn from the bake where its grids are whole, the
    // client's tile given way to it), nothing dispatched.
    this.sunStep(ctx);
    this.followKept();
    // In a room no sky is seen from (`cloudSaving.ts`) no pixel of the frame holds a cloud: none is marched, filled in, laid on or
    // moved, and the picture goes on as it came. What is slow to make, or read by the ground outside, is done by now. The next frame drawn
    // takes nothing from the history but moves the clouds by the camera's own last frame, which was followed here all the same; and the
    // flare is told that no cloud was drawn.
    if (SHUT.now) {
      // (The far clouds' next set is made on, for the door that opens.)
      if (KEPT_PIECE[0] > 0.5) {
        if (this.lightC !== null) r.compute(this.lightC, LIGHT_DISPATCH);
        this.keptStrip(r);
      }
      this.leftOut = true;
      this.drewLast = false;
      CLOUD_DRAW.drew = false;
      CLOUD_MARCH_STATS.shut++;
      return false;
    }
    // C2.4: the ray's light values for this frame, before any march program reads them (the air's tables and the march's uniforms
    // are this frame's by now), and the high clouds' sheet, lit by them where nothing is marched.
    if (this.lightC !== null) r.compute(this.lightC, LIGHT_DISPATCH);
    let readL: THREE.Texture;
    let readD: THREE.Texture;
    // Pass 3, wave 2 (maker T): the march into the quarter (the fill-in) or into the whole trace (the fill-in off).
    const into = whole ? this.whole : this.quarter;
    // A sky whose only cloud is the high clouds' sheet (`writeReachInto`: no layer of it is marched) holds nothing for the march to find,
    // and the sheet is worked where it is laid on. Its first frame is drawn whole and takes nothing from the history, so what is resolved
    // says "no cloud" everywhere; every later one reads that same picture again, with neither the march nor the resolve.
    const bare = !whole && hero === null && !REACH_READ.plain && !REACH_READ.storm && this.probe === null && this.pprobe === null;
    const held = this.hist[this.hLast];
    const again = bare && this.bareLaid && held.viewport.z === this.size[0] && held.viewport.w === this.size[1];
    // Nothing is taken from a history that is of no such sky as this one's, or that frames were left out since. Last frame's camera stands
    // (`prepareReuse`), so what moves is moved as on any other frame.
    if (!again && (bare || this.bareLaid || this.leftOut)) R.ru.z = 1;
    // The far clouds' pictures laid for this frame's looks, for the march's last step to read.
    if (KEPT_LAID[0] > 0.5 && this.keptShelf !== null && this.keptShelf.landed) this.keptShelf.layOn(r, this.quarter.viewport.z, this.quarter.viewport.w);
    // (A hero past the border of the clouds that are walked is not met by any look's walk, so its program is not drawn: `WALKED`.)
    if (!again) this.marchOne(r, into, hero !== null && WALKED[4] > 0.5 ? hero : null);
    if (whole) CLOUD_REUSE_STATS.fullFrames++;
    if (whole) {
      // The fill-in off: the whole trace read as it is (wave 1's way, every pixel each frame); the history waits.
      readL = this.whole.textures[0];
      readD = this.whole.textures[1];
      this.fresh = true;
    } else if (again) {
      readL = held.textures[0];
      readD = held.textures[1];
      this.fresh = false;
      CLOUD_MARCH_STATS.bare++;
    } else {
      // Resolved into the history not read, from the one read: the quarter's new rays. The history read is read at the size it was drawn
      // at, its own viewport's, and the one drawn takes this frame's as it is drawn into and no sooner: a frame that throws between leaves
      // the next one last frame's picture with its own size.
      const last = this.hist[this.hLast];
      const next = this.hist[1 - this.hLast];
      this.histIn.light.value = last.textures[0];
      this.histIn.dist.value = last.textures[1];
      this.marchIn.light.value = into.textures[0];
      this.marchIn.dist.value = into.textures[1];
      R.pt.z = last.viewport.z;
      R.pt.w = last.viewport.w;
      next.viewport.set(0, 0, this.size[0], this.size[1]);
      r.setRenderTarget(next);
      r.render(R.dc.w > 0 && this.resolveLowG !== null ? this.resolveLowG.mesh : this.resolveG.mesh, FX_CAMERA);
      this.hLast = 1 - this.hLast;
      readL = next.textures[0];
      readD = next.textures[1];
      if (R.ru.z > 0.5) CLOUD_REUSE_STATS.resets++;
      CLOUD_REUSE_STATS.resolved++;
      this.fresh = false;
      this.leftOut = false;
      this.bareLaid = bare;
    }
    this.traceIn.light.value = readL;
    this.traceIn.dist.value = readD;
    this.handTrace(readL);
    this.input.value = input.texture;
    r.setRenderTarget(output);
    const sheet = SHEET_NOW.on;
    // (With ships, bolts or flashes near a cloud, the twin that has them in it.)
    const glow = CLOUD_GLOW.wanted ? (sheet ? this.compSheetGlowG : this.compGlowG) : null;
    if (glow !== null) {
      CLOUD_MARCH_STATS.glowFrames++;
      sendOutlines(r);
      this.glowStep();
    }
    const laid = glow !== null ? glow : sheet && this.compSheetG !== null ? this.compSheetG : this.compG;
    r.render((AIR.tables!.shaftsStand ? laid.shafts : laid.still).mesh, FX_CAMERA);
    // The clouds' motion for the edge smoothing, where it draws this frame (it stands after this pass in the chain).
    const taa = taaPassNow();
    if (this.sceneMotion && taa && taa.canDraw()) {
      if (this.motionRT.width !== input.width || this.motionRT.height !== input.height) this.motionRT.setSize(input.width, input.height);
      r.setRenderTarget(this.motionRT);
      r.render(sheet && this.motionSheetG !== null ? this.motionSheetG.mesh : this.motionG.mesh, FX_CAMERA);
      TAA_MOTION_IN.value = this.motionRT.texture;
      TAA_MOTION_IN.frame = ctx.frame;
      CLOUD_REUSE_STATS.motionDrawn++;
    }
    // Step 6b: the clouds' card time's span closed (begun before the map's computes), its answer to the controller frames late.
    if (this.cardOn) {
      this.cardOn = false;
      this.cardTimer.end().then(this.cardAnswer, this.cardLost);
    }
    this.keptStrip(r);
    this.drewLast = true;
    this.whyNot = null;
    CLOUD_DRAW.drew = true;
    CLOUD_DRAW.drewFrame = ctx.frame;
    CLOUD_MARCH_STATS.drawn++;
    return true;
  }

  /**
   * The frame's one march drawn into `into`: the program for the light bake, the storms, the empty-air jump and a hero storm as they stand
   * this frame. Allocates nothing.
   */
  private marchOne(r: Any, into: THREE.RenderTarget, hero: HeroSet | null): void {
    if (this.marchG === null) return;
    r.setRenderTarget(into);
    // The empty-air jump: its program only while its lane is on (the map's slots valid, the warp within the borders, on foot and in
    // flight), each program's twin with the jump in its place.
    const jumping = CLOUD_U.l12.x > 1.5 && this.marchJump !== null;
    if (jumping) CLOUD_MARCH_STATS.jumpFrames++;
    const baking = this.bakeValid && (hero !== null ? hero.bon : this.bakeG) !== null;
    // The calm twin while no storm layer stands this frame that the walk may meet a storm of (every egg nought where it goes: the same picture to the byte), built and
    // compiled with its program. With no border that is every storm layer (`WALKED`).
    const calm = hero === null && MARCH_ASK.calm && WALKED[3] < 0.5 && (baking ? this.bakeCalmG !== null : this.calmG !== null);
    this.calmLast = calm;
    const march = (hero !== null ? (baking ? hero.bon! : hero.on!) : calm ? (baking ? this.bakeCalmG! : this.calmG!) : baking ? this.bakeG! : this.marchG).mesh;
    const marchJ = !jumping ? null : hero !== null ? (baking ? hero.bjon : hero.jon) : calm ? (baking ? this.bakeCalmJump : this.calmJump) : baking ? this.bakeJump : this.marchJump;
    let drawn = marchJ ? marchJ.mesh : march;
    // With the far clouds' pictures laid this frame, its twin that ends its walk at the border and lays them past it. (By today's light in the one frame the bake's have just been
    // asked for.)
    if (KEPT_LAID[0] > 0.5) {
      const laid = hero !== null ? hero.laid : this.keptSet !== null ? this.keptSet.laid : null;
      const g = laid !== null ? (laid[laidAt(baking, calm, jumping)] ?? laid[laidAt(false, calm, jumping)]) : null;
      if (g !== null) drawn = g.mesh;
    }
    // The program probe's two programs drawn and read back first, where asked and built (debugging's alone).
    if (this.pprobe !== null && this.pprobe.ready) this.probePrograms(r, into);
    // The march in its bands (`marchBands`), each its own submission, only while the frame runs long (`dynBands`: each band costs
    // the slowest rays' wait again); the probe's check of them first where asked.
    if (this.probe !== null) this.probeBands(r, into, drawn);
    else this.marchInBands(r, into, drawn, dynBands(bandsOf(CLOUD_TUNE.marchBands)));
  }

  /**
   * The clouds' targets and the part of them this frame draws. The targets stand at the trace's own size for the display (its CSS
   * pixels: neither the pixel ratio nor the render scale multiplies it), capped by the budget: the histories and the whole trace (the
   * fill-in off) at that size, the quarter a texel for each four by four of it (`quarterOf`); made again, and the history begun again,
   * only when that size moves (the window, the tier, the dial `trace`, the budget). The picture (`size`) is as large as the give-way's
   * rung leaves it (`DYN_STATE.trace`): the whole of them at the ladder's top, the top left part of them below it, set as each target's
   * viewport, so no rung makes a target or loses the history. Every reader takes the picture's size from here and never the texture's:
   * the march and the resolve (`tr`, `qs`), the composite and the motion (`ct`), the flare (`handTrace`); the resolve reads last
   * frame's history at the size it was drawn at (`render`). Allocates nothing where no target is made.
   */
  private sizeTrace(): void {
    // Whole numbers (the page's, `askPage`; the scene's held as one), so nothing is boxed across the call. A page with no size yet (a canvas
    // not laid out as the pass was made) is asked again until it has one, the scene's size standing in.
    if (this.page[0] === 0 || this.page[1] === 0) this.askPage();
    const w = this.page[0] > 0 ? this.page[0] : CLOUD_U.p1.z | 0;
    const h = this.page[1] > 0 ? this.page[1] : CLOUD_U.p1.w | 0;
    const R = CLOUD_RU;
    const size = this.size;
    traceSizeOf(w, h, size);
    const aw = size[0];
    const ah = size[1];
    for (const t of this.hist) {
      if (t.width !== aw || t.height !== ah) {
        t.setSize(aw, ah);
        // Nothing stands in a target just made, so this very frame takes nothing from it (`prepareReuse` asked before it was made); and
        // should this frame not come to its resolve, the next takes nothing either.
        R.ru.z = 1;
        this.fresh = true;
        this.bareLaid = false;
      }
    }
    const qaw = quarterOf(aw);
    const qah = quarterOf(ah);
    if (this.quarter.width !== qaw || this.quarter.height !== qah) {
      this.quarter.setSize(qaw, qah);
      keptSheetsRecord(qaw * qah);
    }
    if (this.whole.width !== aw || this.whole.height !== ah) this.whole.setSize(aw, ah);
    // The rung's own size, never past the targets (a budget's cut to whole tiles can leave them a texel or two under a smaller share's).
    if (DYN_STATE.trace < CLOUD_TUNE.trace) {
      this.share[0] = DYN_STATE.trace;
      traceSizeAt(w, h, this.share, size);
      if (size[0] > aw) size[0] = aw;
      if (size[1] > ah) size[1] = ah;
    }
    const uw = size[0];
    const uh = size[1];
    const qw = quarterOf(uw);
    const qh = quarterOf(uh);
    this.quarter.viewport.set(0, 0, qw, qh);
    this.whole.viewport.set(0, 0, uw, uh);
    R.qs.x = qw;
    R.qs.y = qh;
    CLOUD_U.tr.x = uw;
    CLOUD_U.tr.y = uh;
    R.ct.x = uw;
    R.ct.y = uh;
  }

  /** The frame's picture handed to the flare with the part of its target it takes, both at once, so neither is ever another frame's. Allocates nothing. */
  private handTrace(light: THREE.Texture): void {
    CLOUD_TRACE.value = light;
    const uw = this.size[0];
    const uh = this.size[1];
    const aw = this.whole.width;
    const ah = this.whole.height;
    const part = CLOUD_TRACE.part;
    part.x = uw / aw;
    part.y = uh / ah;
    part.z = uw < aw ? (uw - 0.5) / aw : 1;
    part.w = uh < ah ? (uh - 0.5) / ah : 1;
  }

  /** The march's kept vectors the resolve and the motion read too, as nodes of their own (made once a build). */
  private marchNodes(): MarchNodes {
    const g = (v: unknown): Any => uniform(v as never).setGroup(renderGroup);
    return { p0: g(CLOUD_U.p0), p1: g(CLOUD_U.p1), turn: g(CLOUD_U.turn), tr: g(CLOUD_U.tr), t1: g(CLOUD_U.t1) };
  }

  /**
   * The page's size asked again: the clouds' picture is as large as the page's own pixels, whatever the pixel ratio and the render scale
   * (which the numbers handed in have in them). Every change of the page's size comes through here (the window's, the ratio's, the
   * scale's, a new chain's).
   */
  setSize(_width: number, _height: number, _settings: FxSettings): void {
    this.askPage();
  }

  /**
   * The canvas's size on the page into `page`, whole numbers. Asked where something moved it and never in a frame: the browser answers it
   * by laying the page out again whenever anything on the page has been touched since, which the frame would stand and wait for.
   */
  private askPage(): void {
    const el = this.renderer.domElement as HTMLCanvasElement | undefined;
    this.page[0] = el && el.clientWidth > 0 ? el.clientWidth : 0;
    this.page[1] = el && el.clientHeight > 0 ? el.clientHeight : 0;
  }

  /**
   * Off: nothing (the base's pipelines exactly); on: the march and the resolve against the kind of the pictures they are drawn into (`WARM_TRACE`), the
   * composite and the motion against a chain buffer's kind.
   */
  materials(): FxWarmItem[] {
    if (!CLOUD_DRAW.want) return [];
    this.build();
    // The noise baked whole while the warm-up's screen is up (its computes compiled first, off the frame), ours' and his.
    if ((this.noise && !this.noise.baked) || (this.rn && !this.rn.baked)) void this.bakeBehindScreen();
    // (And a big storm's own programs where this world's weather may bring one, its shape here since the world loaded: the screen waits for them, `heroSettled`.)
    void this.heroBehindScreen();
    const out: FxWarmItem[] = [];
    // (Row 24a's item 7: the march's calm twin, so a storm coming or going builds nothing; the empty-air jump: each with the jump, so its lane coming on builds
    // nothing.)
    for (const g of [this.marchG, this.calmG, this.marchJump, this.calmJump, this.resolveG]) if (g) out.push({ material: g.material, object: g.mesh, where: 'target', into: WARM_TRACE });
    if (this.motionG) out.push({ material: this.motionG.material, object: this.motionG.mesh, where: 'target' });
    const both = (p: CompositePair | null): ChainGraph[] => (p === null ? [] : [p.shafts, p.still]);
    for (const g of both(this.compG)) out.push({ material: g.material, object: g.mesh, where: 'target' });
    // (The resolve's twin for an eye under every cloud: climbing past the lowest builds nothing.)
    if (this.resolveLowG) out.push({ material: this.resolveLowG.material, object: this.resolveLowG.mesh, where: 'target', into: WARM_TRACE });
    // (And the sheet's twins of those two: high ice coming or going builds nothing.)
    for (const g of [this.motionSheetG, ...both(this.compSheetG)]) if (g) out.push({ material: g.material, object: g.mesh, where: 'target' });
    // (And the composite's twins with ships' and bolts' light in them: the first ship to come near a cloud builds nothing.)
    for (const g of [...both(this.compGlowG), ...both(this.compSheetGlowG)]) out.push({ material: g.material, object: g.mesh, where: 'target' });
    return out;
  }

  /** What `__debug.clouds()` says of the march. */
  report(): Record<string, unknown> {
    return {
      drewLast: this.drewLast,
      // (C1.1: why the clouds stood down, a program of theirs refused by the card; null while they stand.)
      stoodDown: CLOUD_GUARD.why,
      whyNot: this.drewLast ? null : CLOUD_GUARD.why !== null ? `stood down: ${CLOUD_GUARD.why}` : SHUT.now ? 'in a room no sky is seen from' : cloudsWhyNot(false, AIR.frame.on && AIR.tables !== null && AIR.tables.ready),
      // The clouds' picture as the last frame drew it, and the targets it is a part of (the same two numbers but under the give-way).
      trace: [this.size[0], this.size[1]],
      traceMade: [this.hist[0].width, this.hist[0].height],
      // Pass 3, wave 2 (maker T): the fill-in and the tier's steps.
      reuse: {
        mode: this.wholeNow ? 'every pixel each frame (the fill-in off)' : 'the fill-in: one pixel in sixteen a frame',
        quarter: [this.quarter.viewport.z, this.quarter.viewport.w],
        whole: [this.whole.viewport.z, this.whole.viewport.w],
        tier: QUALITY_NOW.name,
        // Step 6b: the march's bands a frame (each its own submission) at this tier, drawn only while the frame runs long (`give.bands`).
        bands: bandsOf(CLOUD_TUNE.marchBands),
        bandFrames: CLOUD_MARCH_STATS.bandFrames,
        reach: +CLOUD_U.t1.y.toFixed(0),
        ...CLOUD_REUSE_STATS,
      },
      graphs: { march: this.marchG !== null, composite: this.compG !== null, resolve: this.resolveG !== null, motion: this.motionG !== null, landed: this.landed },
      // The cabin wave: the inside's reach the last frame wrote (t11.w, metres: nought outside every hull and building, where no ray is
      // cleared; else how far off a surface marked inside may stand and carry no cloud in front of it).
      inside: { reach: +CLOUD_U.t11.w.toFixed(1), on: CLOUD_U.t11.w > 0 },
      // Row 24a's item 7: the calm twins (no storm anvil's code): built, asked, and whether the last frame drew one.
      calm: { built: this.calmG !== null, asked: MARCH_ASK.calm, drawing: this.calmLast, stormLayers: STORM_COUNT[0], walked: WALKED[3] },
      // A hero storm's programs: whether the last frame drew one, and whether they were made with the light bake's.
      hero: { fits: heroFits(), built: this.heroSet !== null, compiling: this.heroNext !== null, drawing: this.heroLast, bake: this.heroSet !== null ? this.heroSet.bake : null, settled: this.heroSettled(), screenMs: Math.round(CLOUD_READS.stormMs), field: this.heroSet !== null ? this.heroSet.field.report() : null },
      // The far clouds' kept pictures: their programs, their sheets, and whether they can be drawn now (`cloudKept.ts` says the rest).
      kept: { asked: keptAsked(), refused: this.keptWhy, program: this.keptSet !== null && this.keptSet.key === this.keptKeyNow(), compiling: this.keptNext !== null, withStorm: this.heroSet !== null && this.heroSet.laid !== null, laying: this.keptShelf !== null && this.keptShelf.landed, sheets: keptSheetsStand(), can: KEPT_SAYS[0] > 0.5, laid: KEPT_LAID[0] > 0.5 },
      // The high clouds' sheet: whether one stands, where, and its pictures' load.
      sheet: sheetReport(CLOUD_DRAW.drew),
      // Row 24a's item 3: the light bake: what the dials ask, what is built and drawn, its cadence and its card memory.
      bake: {
        asked: bakeWantOf(),
        fits: bakeFits(),
        program: this.bakeKey,
        liveSteps: bakeVariantOf(this.bakeKey).bake,
        // Wave 7: the light's far part's numbers the last frame wrote (`farLightInto`): its strength (the slider times the light's held
        // height), the droplets' g, that height, the curve's A, C and D, the light under decks' gain and the deck's sky light's gain and
        // C'; and (wave 7c) the deep light's gain, `deep`, written every frame whether or not the light bake runs (every march program
        // reads it).
        far: { ...FAR_LIGHT },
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
    const n = this.readsNext;
    if (n && n.on !== this.marchG) n.on.material.dispose();
    if (n && n.bon !== this.bakeG) n.bon?.material.dispose();
    this.bakeG?.material.dispose();
    // (Row 24a's item 7: the calm twins and any waiting.)
    for (const [g, w] of [[this.calmG, n?.con], [this.bakeCalmG, n?.bcon], [this.marchJump, n?.jon], [this.bakeJump, n?.bjon], [this.calmJump, n?.cjon], [this.bakeCalmJump, n?.bcjon]] as const) {
      g?.material.dispose();
      if (w && w !== g) w.material.dispose();
    }
    this.bakeC?.dispose();
    // (A hero storm's programs; its picture stays with the shape loaded. What can be drawn from here on is another pass's, where the Effects switch has made one in
    // this one's place, or none.)
    for (const s of [this.heroSet, this.heroNext]) if (s !== null) this.dropHero(s, s.shape !== HERO_RUN.shape);
    this.heroSet = null;
    this.heroNext = null;
    this.dropKept(LIVE.length <= 1);
    this.lightC?.dispose?.();
    for (const p of [this.compG, this.compSheetG, this.compGlowG, this.compSheetGlowG]) {
      p?.shafts.material.dispose();
      p?.still.material.dispose();
    }
    this.resolveG?.material.dispose();
    this.resolveLowG?.material.dispose();
    this.motionG?.material.dispose();
    this.glowBallC?.dispose?.();
    this.glowGridC?.dispose?.();
    this.motionSheetG?.material.dispose();
    this.quarter.dispose();
    this.whole.dispose();
    this.hist[0].dispose();
    this.hist[1].dispose();
    this.motionRT.dispose();
    const at = LIVE.indexOf(this);
    if (at >= 0) LIVE.splice(at, 1);
    HERO_RUN.landed = cloudPassNow()?.heroSet?.number ?? 0;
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

/** Row 24a's program probe: a march program as the probe names it (a count of light reads, a variant). */
export interface MarchProgramSpec {
  reads: number;
  variant: MarchVariant;
}

/**
 * Row 24a's program probe (`__debug.clouds({ programs: { a: {...}, b: {...} } })`): two march programs drawn at one frame's numbers
 * into both targets and read back, every byte compared. Each side names `reads` (the tier's) and the variant's fields (`bake`, `calm`,
 * `jump`, `hero`, `laid`). Debugging's alone: it builds the two it is asked for. A field it does not know, or a value no program is built with, is
 * refused in words before anything is built (`long` among them: since wave 7 every bake program reads the far part, its strength a
 * lane). `jump` true builds the side with the jump written in and draws it with the jump's lane on where the bound is whole; absent or
 * false, the program without the jump.
 */
export function cloudProgramsProbe(o: Record<string, unknown>): Promise<Record<string, unknown>> | Record<string, unknown> {
  const spec = (x: unknown, side: string): MarchProgramSpec | string => {
    if (x !== undefined && (x === null || typeof x !== 'object')) return `${side}: an object of { reads, bake, calm, jump }, or nothing for the game's`;
    const s = (x ?? {}) as Record<string, unknown>;
    for (const k of Object.keys(s)) if (k !== 'reads' && k !== 'bake' && k !== 'calm' && k !== 'jump' && k !== 'hero' && k !== 'laid') return `${side}.${k}: no such field (reads, bake, calm, jump, hero, laid)`;
    // The twin that ends its walk at the border and lays the pictures past it (`MarchVariant.laid`).
    if (s.laid !== undefined && typeof s.laid !== 'boolean') return `${side}.laid: true (the border and the pictures past it in the program) or false, not ${JSON.stringify(s.laid)}`;
    // A hero storm's program: only while one is drawn (its numbers are the frame's), and never the calm one.
    if (s.hero !== undefined && typeof s.hero !== 'boolean') return `${side}.hero: true or false, not ${JSON.stringify(s.hero)}`;
    if (s.hero === true && !(HERO_NOW[1] > 0.5)) return `${side}.hero: no hero storm is drawn now (clouds({ storm: { shape: 'large-storm' } }) stands one)`;
    if (s.hero === true && s.calm === true) return `${side}.hero: a storm stands, so its program is never the calm one`;
    if (s.calm !== undefined && typeof s.calm !== 'boolean') return `${side}.calm: true (the calm program, no storm anvil's code) or false, not ${JSON.stringify(s.calm)}`;
    if (s.jump !== undefined && typeof s.jump !== 'boolean') return `${side}.jump: true or false, not ${JSON.stringify(s.jump)}`;
    if (s.reads !== undefined && !Number.isFinite(s.reads)) return `${side}.reads: a number of light reads, not ${JSON.stringify(s.reads)}`;
    // Row 24a's item 3: the bake's program, its live steps (0 none, 1 to 3).
    if (s.bake !== undefined && s.bake !== 0 && s.bake !== 1 && s.bake !== 2 && s.bake !== 3) return `${side}.bake: 0 (no bake) or its live steps 1, 2 or 3, not ${JSON.stringify(s.bake)}`;
    if (Number(s.bake) > 0 && !bakeFits()) return `${side}.bake: this device does not draw the bake (no room for it: the march's ${MARCH_BINDINGS.tex} textures and ${MARCH_BINDINGS.smp} samplers and the bake's ${MARCH_BINDINGS.bakeTex} and ${MARCH_BINDINGS.bakeSmp}, against ${GPU_LIMITS.maxSampledTexturesPerShaderStage} and ${GPU_LIMITS.maxSamplersPerShaderStage} a stage)`;
    const variant: MarchVariant = { bake: Number(s.bake) > 0 ? Number(s.bake) : 0, calm: s.calm === true, jump: s.jump === true, ...(s.hero === true ? { hero: true } : {}), ...(s.laid === true ? { laid: true } : {}) };
    const out: MarchProgramSpec = { reads: Number.isFinite(s.reads) ? lightReadsOf(Number(s.reads)) : lightReadsOf(CLOUD_TUNE.lightCone), variant };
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
    // The shape proof: the extinction and the light by depth's dials, beside the look.
    profile: { ...PROFILE_LOOK },
    // The cut's dials (`clouds({ tune: { recipe: { heapsDraw: 0.5 } } })`).
    recipe: { ...RECIPE_TUNE },
    // Step 6b: the clouds giving way under load (`cloudDyn.ts`): where the controller stands, its medians and its last word.
    give: dynReport(),
    // The empty-air jump: whether the slots are valid, whether the march draws its program now (the lane), the warp's borders, and the
    // map's dispatches and whole rewrites.
    jump: { valid: JUMP_STATE.valid, marching: CLOUD_U.l12.x > 1.5, warpMost: JUMP_WARP_MOST, dispatches: JUMP_STATE.dispatches, wholes: JUMP_STATE.wholes },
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
