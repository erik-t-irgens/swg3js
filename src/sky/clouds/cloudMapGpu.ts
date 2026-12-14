// The cloud map on the card (pass 3, wave 1, maker M): both rings of `cloudMap.ts`'s function on compute, rewritten each
// frame, one slice a layer of an RGBA8 array picture (the near ring 512² over ±32 km, the far 256² over ±128 km, two samples
// a texel), and the face the march, the shadow map and the bakes read it through (`CloudMapFace`, `cloudLayers.ts`). Since
// the shape proof's preparation a third slice a layer in pictures of their own (`near3`, `far3`: the graded cover and the
// per-cloud density scale), written beside the first and read by the density. (W2b part B's second slice, the rain rate, the
// core, the tower and the level, was written into pictures of its own too, which no graph read: the rain at the camera reads
// the twin's; the shape rebuild's step 2 stopped writing it.)
//
// The compute is `evalTexel` line for line (`cloudMap.ts`); `checkMap` reads a ring back and holds it to the twin.
//
// WebGPU only: nothing here is loaded on the WebGL path. Every number a frame writes goes into a `Vector4` a uniform array
// holds by reference, copied from the run's kept typed arrays (`write`): nothing is made per frame. Both computes are
// compiled behind the loading screen (`warm`), so no pipeline is built in play.
import * as THREE from 'three';
import * as WEBGPU from 'three/webgpu';
import { StorageArrayTexture, StorageBufferAttribute } from 'three/webgpu';
import { timerMs } from '../../core/gpu/gpuTimer.ts';
import * as TSL from 'three/tsl';
import {
  BAND_REACH,
  CLOUD_BAND_FLOATS,
  CLOUD_LAYER_MAX,
  CLOUD_LAYER_VEC4,
  CLOUD_MAP_RINGS,
  bandReachInto,
  CLOUD_STACK_FLOATS,
  CLOUD_TYPE_COUNT,
  CLOUD_TYPE_FLOATS,
  CLOUD_TYPE_VEC4,
  type CloudMapFace,
} from './cloudLayers.ts';
import { CLOUD_MAP_PARTS, CLOUD_REGION_MAX, EMPTY_FROM, FAR_SAMPLES, HEAP_FROM, MAP_TUNE_FLOATS, MIX_OCTAVES, PLAN_FLOATS, REGION_DUST, RING_VEC4, SALT_TURRETS, SHEET_OCTAVES, STORM_TYPE_A, STORM_TYPE_B, TURRET_SHIFT } from './cloudMap.ts';
import { censusNow, markCloudComputes } from '../../core/gpu/bindingCensus.ts';
// Pass 3, W2b part B: the layout's lattices, salts and rank tables.
import { LAT, LAYOUT_N, LAYOUT_SALT0, LUT_FLOATS, LUT_HEAP, LUT_LIFE, LUT_N, LUT_ONE, LUT_TWO, MAP_LUTS, MAP_LUT_STATE, RING_LAT0, RING_STEP0 } from './cloudMap.ts';
// Pass 3, W2b part D: the sheet's table, the ranks' ends, the level's encoding, the ground's plan and its grid.
import { LEVEL_ENC_LO, LEVEL_ENC_SPAN, LUT_COUNT, LUT_SHEET, RANK_END, RING_GROUND, RING_UPWIND } from './cloudMap.ts';
import { CLOUD_GROUND, GROUND_FADE, GROUND_N } from './cloudGround.ts';
// The shape proof's preparation: the third slice's rule, the functions the twin calls over numbers (`profileTexelInto`).
import { PROFILE_SCALE_ENC, PROFILE_SPREAD_SALT, mapGradeOf, mapScaleOf, type ProfileMapIn, type ProfileMapLook } from './cloudProfile.ts';
// The one model: the cut's numbers in a low layer's third slice (the twin's own rule).
import { cutPlaceOf, type CutPlace } from './cloudMap.ts';
import type { ShapeOps } from './cloudShape.ts';
// Step 3's part 3: the storm slice (the table it is worked from, its numbers and its per-slot rule, the twin's).
import { STORM_CELLS_MOST, STORM_SLOTS, STORM_SLOT_FLOATS, STORM_STATE, STORM_TABLE } from './cloudStormTable.ts';
import { STORM_LIFE_PAGE0, STORM_SLICE_C0, STORM_SLICE_LAYER_FLOATS, STORM_SLICE_ON, STORM_SLICE_PAGES, STORM_SLICE_U, STORM_SLICE_VEC4, STORM_STRETCH_KM, STORM_STRETCH_MARGIN, stormAnvilOf, stormLifeOf, stormSlotOf, type StormAnvil, type StormAnvilC, type StormLife, type StormSlot } from './cloudStormSlice.ts';
// The empty-air jump (3 December; the add-back on 2b, 13 December): the gathering picture the rings' computes keep beside the map, and the
// bound the march reads.
import {
  JC,
  JUMP_CH,
  JUMP_FAR_CELLS,
  JUMP_FAR_SLOTS,
  JUMP_GRID,
  JUMP_LAYER_CELLS,
  JUMP_LAYER_SLOTS,
  JUMP_MIN_CH,
  JUMP_MIN_START,
  JUMP_STATE,
  type JumpGather,
  jumpGatherAfter,
  jumpGatherBefore,
  jumpBoundOf,
  jumpCurveOpen,
  jumpStormOf,
  jumpTexelOf,
  type JumpChannels,
  type JumpGlobal,
  type JumpLayerIn,
  type JumpOps,
  type JumpTexel,
} from './cloudJump.ts';
import { CLOUD_FEED, jumpGathers } from './cloudTune.ts';
// Clouds step A, P2's map gate (debugging's alone): the probe's rules, over numbers (`cloudMapProbe.ts`).
import { newProbeState, probeAnswer, probeCompare, probeEnough, probeLayersOf, probePoisonFill, probePoisonTexel, probeRowsInto, probeTallyInto, type ProbeDispatch, type ProbeRing, type ProbeSlice, type ProbeState, type ProbeTarget } from './cloudMapProbe.ts';
import { CLOUD_LOOK } from './cloudShape.ts';
import { RECIPE_TUNE } from './cloudRecipe.ts';
import { CLOUD_MAP_TUNE } from './cloudMap.ts';
import { STORM_LAYERS, STORM_LAYER_FLOATS } from './cloudStorm.ts';
import { RECIPE_U } from './cloudRecipeGpu.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, If, Loop, abs, atomicMax, atomicMin, ceil, clamp, exp2, float, floatBitsToUint, floor, fract, instanceIndex, int, ivec2, localId, log2, max, min, mix, pow, renderGroup, select, smoothstep, sqrt, step, storage, storageTexture, texture, uint, uintBitsToFloat, uniform, uniformArray, vec2, vec3, vec4, workgroupArray, workgroupBarrier } = TSL as Any;

/** The jump's operations over nodes for the map's computes (`cloudJump.ts`' `JumpOps`). */
const JUMP_MAP: JumpOps<Any> = {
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
  floor: (a) => floor(a),
  ceil: (a) => ceil(a),
  abs: (a) => abs(a),
  log2: (a) => log2(a),
  exp2: (a) => exp2(a),
  pick: (c, a, b) => select(float(c).greaterThan(0.5), b, a),
  gt: (a, b) => select(float(a).greaterThan(b), float(1), float(0)),
  keep: (a) => float(a).toVar(),
};

/**
 * The shape proof's preparation: the shape's operations over nodes for the map's own graph (the march's `SHAPE_NODE`, written
 * here so the map imports nothing of the march), so the third slice's rule on the card is `cloudProfile.ts`' functions
 * themselves.
 */
export const MAP_NODE: ShapeOps<Any> = {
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

/** Three's `GPUTimer` (r188's; not yet in the 0.187 type declarations), as `gpuTimer.ts` reaches it. */
const GPUTimer = (WEBGPU as Any).GPUTimer as new (renderer: Any) => { begin(): void; end(): Promise<number | { delta: number } | null> };

/** The PCG step on a `u32` node (`cloudMap.ts`'s `pcg`, the same constants). */
function pcgN(u: Any): Any {
  const v = u.mul(uint(747796405)).add(uint(2891336453));
  const w = v.shiftRight(v.shiftRight(uint(28)).add(uint(4))).bitXor(v).mul(uint(277803737));
  return w.shiftRight(uint(22)).bitXor(w);
}
/** A hash's 24 high bits as a float in [0, 1) (`unit`). */
const unitN = (h: Any): Any => float(h.shiftRight(uint(8))).mul(1 / 16777216);
/** A lattice point's hash (`hash2`): ix, iz ints already in 0 to 65,535. */
const hash2N = (ix: Any, iz: Any, salt: Any): Any => pcgN(uint(ix).bitOr(uint(iz).shiftLeft(uint(16))).bitXor(salt));
/** A layer's salt for one use (`saltOf`): `seed` a u32 node under 2^24. */
const saltN = (seed: Any, which: number): Any => pcgN(seed.mul(uint(16)).add(uint(which)));
const wrapN = (i: Any): Any => i.bitAnd(int(0xffff));

/** Value noise at a lattice cell (`valueNoise`). */
function valueNoiseN(ix: Any, iz: Any, fx: Any, fz: Any, salt: Any): Any {
  const ix1 = wrapN(ix.add(1));
  const iz1 = wrapN(iz.add(1));
  const a = unitN(hash2N(ix, iz, salt));
  const b = unitN(hash2N(ix1, iz, salt));
  const c = unitN(hash2N(ix, iz1, salt));
  const d = unitN(hash2N(ix1, iz1, salt));
  const sx = fx.mul(fx).mul(float(3).sub(fx.mul(2)));
  const sz = fz.mul(fz).mul(float(3).sub(fz.mul(2)));
  const ab = a.add(b.sub(a).mul(sx));
  const cd = c.add(d.sub(c).mul(sx));
  return ab.add(cd.sub(ab).mul(sz));
}

/** fBm of `octaves` value noises (`fbm`): the place as a wrapped integer and a running fraction on each axis. */
function fbmN(iwx: Any, gx: Any, iwz: Any, gz: Any, octaves: number, seed: Any, saltFirst: number): Any {
  let sum: Any = float(0);
  let amp = 1;
  let norm = 0;
  let scale = 1;
  for (let k = 0; k < octaves; k++) {
    const ux = gx.mul(scale);
    const uz = gz.mul(scale);
    const fx = floor(ux);
    const fz = floor(uz);
    const ix = wrapN(int(iwx).mul(1 << k).add(int(fx)));
    const iz = wrapN(int(iwz).mul(1 << k).add(int(fz)));
    sum = sum.add(valueNoiseN(ix, iz, ux.sub(fx), uz.sub(fz), saltN(seed, saltFirst + k)).mul(amp));
    norm += amp;
    amp *= 0.5;
    scale *= 2;
  }
  return sum.div(norm);
}
const rankedN = (n: Any, contrast: Any): Any => n.sub(0.5).mul(contrast).add(0.5).clamp(0, 1);

// Pass 3, wave 2 (maker B): each ring's half size in texels and its texel in metres, for the face's offsets (`faceOffsetOf`).
const HALF_N = CLOUD_MAP_RINGS.near.size / 2;
const HALF_F = CLOUD_MAP_RINGS.far.size / 2;
const TEXEL_N = CLOUD_MAP_RINGS.near.span / CLOUD_MAP_RINGS.near.size;
const TEXEL_F = CLOUD_MAP_RINGS.far.span / CLOUD_MAP_RINGS.far.size;
/** Pass 3, W2b part D: the tables' arrays of 65 vec4 (two tables a vec4): three for the five tables. */
const TABLE_HALVES = Math.ceil(LUT_COUNT / 2);

/**
 * Pass 3, W2b part D: the ground at a place in the grid's texels (`cloudGround.ts`' `groundAt`, line for line): the place held to
 * the grid, the lower pole held a texel inside its last, the four poles loaded and lerped. `last` the grid's last texel.
 */
function groundN(gT: Any, u: Any, v: Any, last: Any): Any {
  const uc = u.clamp(0, last).toVar();
  const vc = v.clamp(0, last).toVar();
  const i = min(floor(uc), last.sub(1)).toVar();
  const j = min(floor(vc), last.sub(1)).toVar();
  const fu = uc.sub(i);
  const fv = vc.sub(j);
  const ii = int(i);
  const jj = int(j);
  // The W2b fixer: both of the picture's channels in the same four loads (red the bare height, green the smoothed).
  const a = gT.load(ivec2(ii, jj)).xy;
  const b = gT.load(ivec2(ii.add(1), jj)).xy;
  const c = gT.load(ivec2(ii, jj.add(1))).xy;
  const d = gT.load(ivec2(ii.add(1), jj.add(1))).xy;
  const ab = a.add(b.sub(a).mul(fu));
  return ab.add(c.add(d.sub(c).mul(fu)).sub(ab).mul(fv));
}

/**
 * Pass 3, W2b fixer (part D's checker, item 2): how much the ground has its say at a place in the grid's texels (`cloudGround.ts`'
 * `groundEdgeOf`, line for line): one a fade's width inside the grid, nought at its edge and past it.
 */
function groundEdgeN(u: Any, v: Any, last: Any): Any {
  const e = min(min(u, v), min(last.sub(u), last.sub(v))).div(GROUND_FADE).clamp(0, 1);
  return e.mul(e).mul(float(3).sub(e.mul(2)));
}

/**
 * The map's card side: its two array pictures, its uniform arrays (each `Vector4` written in place), its two computes and
 * the face. Made once a session (`cloudMapGpu()`), dispatched each frame while the clouds are on.
 */
export class CloudMapGpu {
  readonly near: StorageArrayTexture;
  readonly far: StorageArrayTexture;
  /**
   * The shape proof's preparation: each ring's third slice a layer (the graded cover, the per-cloud density scale over
   * `PROFILE_SCALE_ENC`, two spare), in pictures of their own (a writable storage binding may not alias another of one picture),
   * read by the density (`face.sampleProfile`). 1.25 MiB a layer more, 7.5 MiB at six. (Its name keeps the twin's slices'
   * numbering: the second slice, the rain rate, the core, the tower factor and the level, is worked by the twin alone, which the
   * rain at the camera reads; the card wrote it into pictures of its own that no graph read until the shape rebuild's step 2.)
   */
  readonly near3: StorageArrayTexture;
  readonly far3: StorageArrayTexture;
  /**
   * Step 3's part 3: the storm slice (`cloudStormSlice.ts`), a 16-bit float array picture on the far ring's texels, two pages a layer
   * and part 4's life page of each after them (8 B a texel, 9 MiB at six layers), written by its own compute from the storm table
   * (`stormNode`, `stormPartNode`) and read by the
   * march's face (`stormAt`); the table itself a storage buffer of the CPU's `STORM_TABLE` (only this compute reads it), its window's
   * rows written each frame, and its numbers (`STORM_SLICE_U`) the slice's own uniform vectors.
   */
  readonly storm: StorageArrayTexture;
  private readonly stormV: THREE.Vector4[] = [];
  readonly stormTable: StorageBufferAttribute;
  readonly stormNode: Any;
  readonly stormPartNode: Any;
  /** Both rings and the storm slice, handed to three as one list (the storms' frame), and the parts' form. */
  private readonly withStorm: Any[];
  private readonly withStormParts: Any[];
  /** Dispatches that wrote the storm slice (the console's). */
  stormDispatches = 0;
  /**
   * The empty-air jump (`cloudJump.ts`): the gathering picture (each layer's slots: a cell of a ring's stored texels and a border, one
   * slot per part of the ring's rows, a float's bits a channel, gathered by atomic min and max as the rings' and the storm slice's
   * computes write their texels, each slot reset just before its rows are written again, so it holds what they hold now), the bound
   * the march reads (each layer's cells: the lowest and highest height its shape can stand at for reads in the cell, worked each frame
   * from the slots by `jumpBoundOf`), the frame's numbers the bound reads (`jumpV`: each layer's storm rise and cumulonimbus mark, then
   * the dials), and the computes: the rings' and the slice's with the gathering (the same graphs with it written in), the slots' reset
   * (a part's, or the whole), the bound. With the switch off the map dispatches the rings' and the slice's computes without it, as the
   * build before did, and nothing of the jump.
   */
  readonly jumpAcc: StorageBufferAttribute;
  readonly jumpBound: StorageBufferAttribute;
  private readonly jumpV: THREE.Vector4[] = [];
  readonly jumpResetNode: Any;
  readonly jumpResetPartNode: Any;
  readonly jumpConvertNode: Any;
  private readonly bothJ: Any[];
  private readonly bothPartsJ: Any[];
  private readonly withStormJ: Any[];
  private readonly withStormPartsJ: Any[];
  /** Whether the last dispatch gathered, and (step 6b) the parts still to gather at boarding (`jumpGatherBefore`, `jumpGatherAfter`). */
  private readonly gather: JumpGather = { was: false, left: 0 };
  /**
   * Clouds step A, P2's map gate (debugging's alone, `__debug.clouds({ mapProbe })`): a probe asked for, held from `startRingProbe` until it
   * has seen enough (`probeBefore`, `probeAfter`, `endRingProbe`). Null in every other frame, where the dispatch does nothing of it.
   */
  ringProbe: RingProbeRun | null = null;
  /** The uniforms' own vectors, written in place from the run's typed arrays. */
  private readonly stackV: THREE.Vector4[] = [];
  private readonly typesV: THREE.Vector4[] = [];
  private readonly planV: THREE.Vector4[] = [];
  private readonly bandsV: THREE.Vector4[] = [];
  private readonly tuneV: THREE.Vector4[] = [];
  private readonly regionsV: THREE.Vector4[] = [];
  /** Each layer's (near offX, offZ, far offX, offZ): the face's own, from the plan. */
  private readonly offV: THREE.Vector4[] = [];
  /**
   * Pass 3, W2b part B: the rank tables (`MAP_LUTS`) as arrays of 65 vec4 each (two tables a vec4, part D's third array the
   * sheet's and a spare), copied whenever a table is written.
   */
  private readonly tablesV: THREE.Vector4[] = [];
  private tablesAt = -1;
  /**
   * Pass 3, W2b part D: the cloud ground's grid (`cloudGround.ts`) as a float picture read by loads (four a place, the twin's
   * lerp) and its copy's version. (The face's own read of it, `groundRise`, written for pass 5's fog and never called by any
   * graph, went in the shape rebuild's step 2 with the numbers only it read.)
   */
  readonly groundTex: THREE.DataTexture;
  private groundAt = -1;
  private readonly frameV = new THREE.Vector4();
  /** (groundY, regionCount, layers, the parts' turn: 0 to `CLOUD_MAP_PARTS.far` − 1, the near ring's its remainder by `near`). */
  private readonly extraV = new THREE.Vector4();
  readonly nearNode: Any;
  readonly farNode: Any;
  /** Pass 3, wave 2 (maker B): each ring's computes for one part of its rows (`CLOUD_MAP_PARTS`), the turn in `extra.w`. */
  readonly nearPartNode: Any;
  readonly farPartNode: Any;
  /** Both computes, handed to three as one list (one pass, one submission), kept so a frame makes no array. */
  private readonly both: Any[];
  private readonly bothParts: Any[];
  readonly face: CloudMapFace;
  /** Frames dispatched, and whether the computes were compiled behind a screen. */
  dispatches = 0;
  /** Pass 3, wave 2 (maker B): dispatches of the whole rings and of a part of them, and the parts' turn (0 to far − 1). */
  fullDispatches = 0;
  partDispatches = 0;
  private turn = 0;
  warmed = false;

  constructor() {
    const L = CLOUD_LAYER_MAX;
    this.near = this.array(CLOUD_MAP_RINGS.near.size, 'clouds.near');
    this.far = this.array(CLOUD_MAP_RINGS.far.size, 'clouds.far');
    this.near3 = this.array(CLOUD_MAP_RINGS.near.size, 'clouds.near3');
    this.far3 = this.array(CLOUD_MAP_RINGS.far.size, 'clouds.far3');
    // Step 3's part 3: the storm slice (half floats, two pages a layer, part 4's life pages after them) and the table's buffer (vec4s: two a slot).
    this.storm = this.array(CLOUD_MAP_RINGS.far.size, 'clouds.storm', STORM_SLICE_PAGES, THREE.HalfFloatType);
    for (let i = 0; i < STORM_SLICE_VEC4; i++) this.stormV.push(new THREE.Vector4());
    this.stormTable = new StorageBufferAttribute(STORM_TABLE, 4);
    this.stormTable.name = 'clouds.storm table';
    // The empty-air jump: the gathering picture (a float's bits a channel, `cloudJump.ts`' slots, the least-gathering channels started
    // at the largest float as the card's own reset leaves them) and the bound the march reads (vec4 a cell: the lowest and highest
    // height a layer can draw at for reads in that cell).
    const accF = new Uint32Array(CLOUD_LAYER_MAX * JUMP_LAYER_SLOTS * JUMP_CH);
    for (let s = 0; s < CLOUD_LAYER_MAX * JUMP_LAYER_SLOTS; s++) for (let c = 0; c < JUMP_CH; c++) if (JUMP_MIN_CH[c]) accF[s * JUMP_CH + c] = JUMP_MIN_START;
    this.jumpAcc = new StorageBufferAttribute(accF, 1);
    this.jumpAcc.name = 'clouds.jump gather';
    this.jumpBound = new StorageBufferAttribute(new Float32Array(CLOUD_LAYER_MAX * JUMP_LAYER_CELLS * 4), 4);
    this.jumpBound.name = 'clouds.jump bound';
    for (let i = 0; i < CLOUD_LAYER_MAX + 2; i++) this.jumpV.push(new THREE.Vector4());
    for (let i = 0; i < L * CLOUD_LAYER_VEC4; i++) this.stackV.push(new THREE.Vector4());
    for (let i = 0; i < CLOUD_TYPE_COUNT * CLOUD_TYPE_VEC4; i++) this.typesV.push(new THREE.Vector4());
    for (let i = 0; i < L * 2 * RING_VEC4; i++) this.planV.push(new THREE.Vector4());
    for (let i = 0; i < L; i++) this.bandsV.push(new THREE.Vector4());
    for (let i = 0; i < MAP_TUNE_FLOATS / 4; i++) this.tuneV.push(new THREE.Vector4());
    for (let i = 0; i < CLOUD_REGION_MAX; i++) this.regionsV.push(new THREE.Vector4());
    for (let i = 0; i < L; i++) this.offV.push(new THREE.Vector4());
    for (let i = 0; i < TABLE_HALVES * (LUT_N + 1); i++) this.tablesV.push(new THREE.Vector4());
    // Pass 3, W2b part D: the ground's grid, read by loads (filtered nearest both ways: three fetches it with no sampler).
    // The W2b fixer: two channels, the bare height and the smoothed (`CloudGround.pic`).
    const gt = new THREE.DataTexture(CLOUD_GROUND.pic, GROUND_N, GROUND_N, THREE.RGFormat, THREE.FloatType);
    gt.name = 'clouds.ground';
    gt.minFilter = THREE.NearestFilter;
    gt.magFilter = THREE.NearestFilter;
    gt.wrapS = THREE.ClampToEdgeWrapping;
    gt.wrapT = THREE.ClampToEdgeWrapping;
    gt.generateMipmaps = false;
    gt.needsUpdate = true;
    this.groundTex = gt;
    // Every number in the render group (refreshed at every dispatch and every render: webgpu.md's lesson on the object group).
    const arr = (v: THREE.Vector4[]): Any => uniformArray(v, 'vec4').setGroup(renderGroup);
    const stack = arr(this.stackV);
    const types = arr(this.typesV);
    const plan = arr(this.planV);
    const bands = arr(this.bandsV);
    const tune = arr(this.tuneV);
    const regions = arr(this.regionsV);
    const off = arr(this.offV);
    const tables = arr(this.tablesV);
    const frame = uniform(this.frameV).setGroup(renderGroup);
    const extra = uniform(this.extraV).setGroup(renderGroup);
    // Pass 3, W2b part D: the ground's picture (one node, so the map's computes share one binding of it).
    const groundT = texture(this.groundTex);

    // Step 3's part 3: the storm slice's numbers and its picture as the rings sample it (a storm core's least allowance in their cover).
    const sU = arr(this.stormV);
    const stormS = texture(this.storm);
    const texelN = this.texelGraph(stack, types, plan, tune, regions, extra, tables, groundT, off, stormS, sU);
    const near = this.near;
    const far = this.far;
    const near3 = this.near3;
    const far3 = this.far3;
    const NN = CLOUD_MAP_RINGS.near.size;
    const NF = CLOUD_MAP_RINGS.far.size;
    const layersN = int(extra.z);
    // The empty-air jump: the gathering picture as the computes write it (atomic min and max of a float's bits), and the frame's numbers.
    const accA = storage(this.jumpAcc, 'uint', CLOUD_LAYER_MAX * JUMP_LAYER_SLOTS * JUMP_CH).toAtomic();
    const jv = arr(this.jumpV);
    /**
     * A row of stored texels gathered into their cells (`cloudJump.ts`' `jumpAxisCellsOf` each way: each texel's own cell, and the one before
     * or after it where it stands within that cell's border), into the slots of the row's part: each channel's float bits by atomic min or
     * max (`vals` in `JC` order, nought where a call gathers no such channel). A compute's workgroup is 64 texels of one row, its first on a
     * cell's edge (both rings' sizes and both cells divide 64 or are 64), so the row's cells along it are the same for the whole workgroup:
     * the 64 texels' values are put in the workgroup's memory, and one thread for each cell the row's texels reach (its border either side)
     * and each channel takes that cell's least or most over its texels and lays it with one atomic into each of the row's one or two cells
     * across (some 36 atomics a workgroup where a texel's own reached 600, which the card ran one at a time on each slot). Barriers in
     * uniform control flow only (the callers' layer loops and branches are the stack's).
     */
    const shared = workgroupArray('float', 64 * JUMP_CH);
    const gather = (l: Any, ring: 0 | 1, i: Any, j: Any, vals: readonly (Any | null)[]): void => {
      const G = ring === 0 ? JUMP_GRID.near : JUMP_GRID.far;
      const lid = int(localId.x).toVar();
      const chans: number[] = [];
      for (let c = 0; c < JUMP_CH; c++) if (vals[c]) chans.push(c);
      for (let k = 0; k < chans.length; k++) shared.element(lid.mul(int(JUMP_CH)).add(int(chans[k]))).assign(float(vals[chans[k]]));
      workgroupBarrier();
      // The workgroup's cells along the row: its first texel's cell less one to the one past its last (each with a border).
      const groups = 64 / G.cell + 2;
      const nc = chans.length;
      If(lid.lessThan(int(groups * nc)), () => {
        const gi = lid.div(int(nc));
        const ci = lid.sub(gi.mul(int(nc)));
        const q = gi.sub(int(1));
        const from = max(q.mul(int(G.cell)).sub(int(G.border)), int(0));
        const to = min(q.add(int(1)).mul(int(G.cell)).add(int(G.border)), int(64));
        // This thread's channel and whether it gathers the least (chosen among the call's channels, which the graph knows).
        let ch: Any = int(chans[0]);
        let least: Any = float(JUMP_MIN_CH[chans[0]] ? 1 : 0);
        for (let k = 1; k < nc; k++) {
          ch = select(ci.equal(int(k)), int(chans[k]), ch);
          least = select(ci.equal(int(k)), float(JUMP_MIN_CH[chans[k]] ? 1 : 0), least);
        }
        const chV = int(ch).toVar();
        const isMin = float(least).greaterThan(0.5).toVar();
        const acc = float(select(isMin, float(3.4e38), float(0))).toVar();
        Loop({ start: from, end: to, type: 'int', condition: '<', name: 'jgx' }, ({ jgx }: Any) => {
          const v = shared.element(jgx.mul(int(JUMP_CH)).add(chV));
          acc.assign(select(isMin, min(acc, v), max(acc, v)));
        });
        // The cell along the row: the workgroup's first cell plus q, wrapped; across it, the row's one or two cells.
        const cellX = i.sub(lid).div(int(G.cell)).add(q).add(int(G.cells)).mod(int(G.cells));
        const ownZ = j.div(int(G.cell)).toVar();
        const atZ = j.sub(ownZ.mul(int(G.cell)));
        const loZ = select(atZ.lessThan(int(G.border)), int(1), int(0));
        const nZ = int(1).add(loZ).add(select(int(G.cell - 1).sub(atZ).lessThan(int(G.border)), int(1), int(0)));
        const firstZ = ownZ.sub(loZ);
        const part = j.mod(int(G.parts));
        const base = l.mul(int(JUMP_LAYER_SLOTS)).add(ring === 1 ? int(0) : int(JUMP_FAR_SLOTS));
        const bits = floatBitsToUint(acc);
        Loop({ start: int(0), end: nZ, type: 'int', condition: '<', name: 'jgz' }, ({ jgz }: Any) => {
          const cz = firstZ.add(jgz).add(int(G.cells)).mod(int(G.cells));
          const at = base.add(cellX.add(cz.mul(int(G.cells))).mul(int(G.parts)).add(part)).mul(int(JUMP_CH)).add(chV);
          If(isMin, () => {
            atomicMin(accA.element(at), bits);
          }).Else(() => {
            atomicMax(accA.element(at), bits);
          });
        });
      });
      workgroupBarrier();
    };
    // Pass 3, wave 2 (maker B): one ring's compute over every `parts`-th row from the turn (`parts` 1: the whole ring). Each
    // storage texel holds the lattice index it keeps modulo the ring's size (the wrapped ring, `cloudMap.ts`' `ringStoreOf`),
    // so its offset from the ring's centre corner is `relOfStore` of the layer's base (r5), line for line. The empty-air jump's
    // variant (`jump`) gathers each texel it writes (`gather`); otherwise the graph is the build before's.
    const ringNode = (ring: 0 | 1, parts: number, jump = false): Any => {
      const N = ring === 0 ? NN : NF;
      const target = ring === 0 ? near : far;
      const target3 = ring === 0 ? near3 : far3;
      return Fn(() => {
        const idx = instanceIndex;
        const i = int(idx.mod(uint(N)));
        const jp = int(idx.div(uint(N)));
        // The row: every `parts`-th from the turn (the near ring's turn the far's remainder by its own parts).
        const j = parts > 1 ? jp.mul(int(parts)).add(int(extra.w).mod(int(parts))) : jp;
        Loop({ start: int(0), end: layersN, type: 'int', condition: '<' }, ({ i: l }: Any) => {
          // A slot of count 0 (off, or clear now with no place forcing its weather) is skipped and left as it was: nothing reads
          // a slot of count 0 (the fixer's, pass 3 wave 1; a starting deck at a level that holds none of it costs nothing).
          If(stack.element(l.mul(CLOUD_LAYER_VEC4).add(1)).w.greaterThan(0.5), () => {
            const r5 = plan.element(l.mul(2).add(ring).mul(RING_VEC4).add(5));
            // relOfStore: ((s − base + n/2) mod n) − n/2, in whole numbers (both terms under n, so one add of n keeps it positive).
            const tx = float(i.sub(int(r5.x)).add(int(N / 2 + N)).mod(int(N)).sub(int(N / 2)));
            const tz = float(j.sub(int(r5.y)).add(int(N / 2 + N)).mod(int(N)).sub(int(N / 2)));
            let v: Any;
            // The shape proof's preparation: the third slice, beside the first (`evalRing`'s `out3`). (The texel's second slice,
            // `texelGraph`'s second answer, is the twin's alone: no picture of the card holds it.)
            let v3: Any;
            if (ring === 0) [v, , v3] = texelN(l, 0, tx, tz);
            else {
              // Two samples on the texel's diagonal, as `evalRing` takes the far ring (`FAR_SAMPLES`), every slice, half of each
              // added in turn as the twin adds them: a loop of two, so the far ring's program holds one texel's graph, not two.
              v = vec4(0).toVar();
              v3 = vec4(0).toVar();
              Loop({ start: int(0), end: int(FAR_SAMPLES), type: 'int', condition: '<', name: 'smp' }, ({ smp }: Any) => {
                const sd = select(smp.equal(0), float(-0.25), float(0.25));
                const [a, , a3] = texelN(l, 1, tx.add(sd), tz.sub(sd));
                v.addAssign(a.mul(0.5));
                v3.addAssign(a3.mul(0.5));
              });
            }
            const st = storageTexture(target, ivec2(i, j), v).depth(l);
            st.toWriteOnly();
            st.toStack();
            // The shape proof's preparation: the third slice (the graded cover, the per-cloud scale), in its own picture.
            const st3 = storageTexture(target3, ivec2(i, j), v3).depth(l);
            st3.toWriteOnly();
            st3.toStack();
            // The empty-air jump: the texel as stored gathered into its cells (`jumpTexelOf`: a high layer's first slice's cover and
            // top, a low layer's third slice's; the mix and base codes each way).
            if (jump) {
              const high = stack.element(l.mul(CLOUD_LAYER_VEC4).add(6)).w;
              const jt = jumpTexelOf(JUMP_MAP, high, v.x, v.y, v.z, v.w, v3.x, v3.w, {} as JumpTexel<Any>);
              gather(l, ring, i, j, [jt.cover, jt.mixLo, jt.mixHi, jt.baseLo, jt.baseHi, jt.top, null, null]);
            }
          });
        });
      })().compute((N * N) / parts, [64]);
    };
    this.nearNode = ringNode(0, 1);
    this.farNode = ringNode(1, 1);
    this.nearPartNode = ringNode(0, CLOUD_MAP_PARTS.near);
    this.farPartNode = ringNode(1, CLOUD_MAP_PARTS.far);
    this.both = [this.nearNode, this.farNode];
    this.bothParts = [this.nearPartNode, this.farPartNode];
    const nearJ = ringNode(0, 1, true);
    const farJ = ringNode(1, 1, true);
    const nearPartJ = ringNode(0, CLOUD_MAP_PARTS.near, true);
    const farPartJ = ringNode(1, CLOUD_MAP_PARTS.far, true);

    // ------------------------------------------------------------------ step 3's part 3: the storm slice
    // `cloudStormSlice.ts`' twin line for line (`stormTexelKept`): over the far ring's texels (every `parts`-th row from the map's turn,
    // as the far ring's own compute), in each storm layer (its flag in `b.z`), the cells about the texel's middle within the reach (held
    // to the window), each cell's two slots of the table, the storm whose core weight is largest (where none is over nought the nearest),
    // its numbers into the layer's first page: (the anvil's shape, nought until part 5; the age; k; k times how far its top stands under
    // the layer's storm top). A layer that is no storm layer is left unwritten (nothing reads it).
    const table = storage(this.stormTable, 'vec4', STORM_TABLE.length / 4).toReadOnly();
    const stormT = this.storm;
    const NS = STORM_CELLS_MOST;
    const stormNodeOf = (parts: number, jump = false): Any =>
      Fn(() => {
        const idx = instanceIndex;
        const i = int(idx.mod(uint(NF)));
        const jp = int(idx.div(uint(NF)));
        const j = parts > 1 ? jp.mul(int(parts)).add(int(extra.w).mod(int(parts))) : jp;
        const g0 = sU.element(int(2 * CLOUD_LAYER_MAX));
        const g1 = sU.element(int(2 * CLOUD_LAYER_MAX + 1));
        const g2 = sU.element(int(2 * CLOUD_LAYER_MAX + 2));
        // Part 5 and his notes of 4 December: the anvil's, the base's and the ring's numbers (`STORM_SLICE_U`'s g3 to g6).
        const g3 = sU.element(int(2 * CLOUD_LAYER_MAX + 3));
        const g4 = sU.element(int(2 * CLOUD_LAYER_MAX + 4));
        const g5 = sU.element(int(2 * CLOUD_LAYER_MAX + 5));
        const g6 = sU.element(int(2 * CLOUD_LAYER_MAX + 6));
        const anvC: StormAnvilC<Any> = { r0: g2.y, spread: g2.z, stream: g2.w, upwind: g3.x, invIn: g3.y, fade: g3.z, lingerFrom: g3.w, invLinger: g4.x, over: g4.y, invDome: g4.z };
        Loop({ start: int(0), end: layersN, type: 'int', condition: '<', name: 'sl' }, ({ sl }: Any) => {
          const a = sU.element(sl.mul(2));
          const b = sU.element(sl.mul(2).add(1));
          If(b.z.greaterThan(0.5), () => {
            const pb = sl.mul(2).add(1).mul(RING_VEC4);
            const r0 = plan.element(pb);
            const r5 = plan.element(pb.add(5));
            // relOfStore of the far ring's centre corner, then the texel's middle from the camera.
            const tx = float(i.sub(int(r5.x)).add(int(NF / 2 + NF)).mod(int(NF)).sub(int(NF / 2)));
            const tz = float(j.sub(int(r5.y)).add(int(NF / 2 + NF)).mod(int(NF)).sub(int(NF / 2)));
            const px = tx.add(0.5).mul(TEXEL_F).sub(r0.x).toVar('swgStormPx');
            const pz = tz.add(0.5).mul(TEXEL_F).sub(r0.y).toVar('swgStormPz');
            const u = a.x.add(px).mul(a.z);
            const v = a.y.add(pz).mul(a.z);
            const lox = int(max(floor(u.sub(g0.x)), a.w.negate()));
            const hix = int(min(floor(u.add(g0.x)), a.w));
            const loz = int(max(floor(v.sub(g0.x)), a.w.negate()));
            const hiz = int(min(floor(v.add(g0.x)), a.w));
            // (The lean round: row 24a's item 7, the storm light gate's lane, its own loop over the cells within the gate's reach and its
            // page, is out on this branch with the gate: no program read it.)
            const best = float(-1e30).toVar('swgStormBest');
            const out = vec4(0, 0, 0, 0).toVar('swgStormOut');
            // Part 4: the life page, the largest over the storms whose core reaches the texel of each of k times Growing, Dying and the rain
            // phase (each storm's own life by its own ceiling share, the table's [4]: `stormLifeOf`, the twin's rule); since part 5 the
            // ring's and the base's lighter rain beside it, and its w the least allowance (the fill times the largest of k, kb, the ring's).
            const life = vec4(0, 0, 0, 0).toVar('swgStormLife');
            // Part 5 and his notes of 4 December: page two (kb, kbd, the stretch), and the anvil's best and next egg with the best's stretch.
            const two = vec4(0, 0, 0, 0).toVar('swgStormTwo');
            const eg = vec4(0, 0, 0, 0).toVar('swgStormEgg');
            const lb = sU.element(int(STORM_SLICE_C0).add(sl)).x;
            const page = sl.mul(NS * NS);
            Loop({ start: loz, end: hiz, type: 'int', condition: '<=', name: 'scz' }, ({ scz }: Any) => {
              const sz = int(b.y).add(scz).add(NS).mod(NS);
              Loop({ start: lox, end: hix, type: 'int', condition: '<=', name: 'scx' }, ({ scx }: Any) => {
                const sx = int(b.x).add(scx).add(NS).mod(NS);
                Loop({ start: int(0), end: int(STORM_SLOTS), type: 'int', condition: '<', name: 'sls' }, ({ sls }: Any) => {
                  const e = page.add(sz.mul(NS)).add(sx).mul(STORM_SLOTS).add(sls).mul(STORM_SLOT_FLOATS / 4);
                  const e0 = table.element(e).toVar('swgStormE0');
                  If(e0.z.greaterThanEqual(0), () => {
                    const e1 = table.element(e.add(1)).toVar('swgStormE1');
                    const dx = e0.x.sub(px).toVar('swgStormDx');
                    const dz = e0.y.sub(pz).toVar('swgStormDz');
                    const s = stormSlotOf(MAP_NODE, dx, dz, e0.z, e1.w, b.w, g0.y, g0.z, g0.w, g1.x, {} as StormSlot<Any>);
                    const an = stormAnvilOf(MAP_NODE, dx, dz, e0.z, e1.x, e0.w, e1.y, e1.z, g0.w, g1.x, anvC, {} as StormAnvil<Any>);
                    const k = float(s.k).toVar('swgStormK');
                    const kd = k.mul(max(b.w.sub(e1.w).sub(an.lift), 0)).toVar('swgStormKd');
                    const score = select(k.greaterThan(0), k, float(-1).sub(s.r));
                    If(score.greaterThan(best), () => {
                      best.assign(score);
                      out.assign(vec4(out.x, out.y, k, kd));
                    });
                    const egg = float(an.egg).toVar('swgStormE');
                    If(egg.greaterThan(eg.x), () => {
                      eg.assign(vec4(egg, eg.x, an.sx, an.sz));
                    }).ElseIf(egg.greaterThan(eg.y), () => {
                      eg.y.assign(egg);
                    });
                    two.y.assign(max(two.y, an.under));
                    // The broad base (the twin's rule in line): its weight in page one's y, its depth in page two's x.
                    const dist = pow(dx.mul(dx).add(dz.mul(dz)), 0.5).toVar('swgStormDist');
                    const kb = smoothstep(0, 1, float(2).mul(float(1).sub(dist.mul(g4.w)))).mul(s.life).toVar('swgStormKb');
                    If(kb.greaterThan(out.y), () => {
                      out.y.assign(kb);
                      two.x.assign(kb.mul(max(b.w.sub(lb.add(g5.x.mul(e1.w.sub(lb)))), 0)));
                    });
                    // The ring of cumulus (the twin's loop: the first feeder upwind, each turned from the last).
                    const kr = float(0).toVar('swgStormKr');
                    If(g5.y.greaterThan(0.5).and(dist.lessThan(g5.z.mul(1.3).add(float(2).div(g5.w)))), () => {
                      const kout = float(1).sub(smoothstep(0, 1, e0.z.sub(g0.w).mul(g1.x))).toVar('swgStormKout');
                      const seed = fract(float(sx).mul(0.7548776662).add(float(sz).mul(0.569840291)).add(float(sls).mul(0.5)).add(e0.w.mul(0.137))).toVar('swgStormSeed');
                      const u = vec2(e1.y.negate(), e1.z.negate()).toVar('swgStormU');
                      Loop({ start: int(0), end: int(g5.y), type: 'int', condition: '<', name: 'sfj' }, ({ sfj }: Any) => {
                        const jf = float(sfj);
                        const h1 = fract(seed.add(jf.mul(0.618034))).toVar('swgStormH1');
                        const h2 = fract(seed.mul(1.7).add(jf.mul(0.414214))).toVar('swgStormH2');
                        const dj = g5.z.mul(float(0.85).add(h1.mul(0.3)));
                        const sj = g5.z.mul(0.3).mul(h2.sub(0.5));
                        const fx = e0.x.add(u.x.mul(dj)).sub(u.y.mul(sj)).sub(px);
                        const fz = e0.y.add(u.y.mul(dj)).add(u.x.mul(sj)).sub(pz);
                        const kin = smoothstep(0, 1, e0.z.sub(g0.w.mul(0.5).mul(h2)).mul(g0.z));
                        const rf = pow(fx.mul(fx).add(fz.mul(fz)), 0.5).mul(g5.w.div(float(0.7).add(h1.mul(0.6))));
                        const kj = smoothstep(0, 1, float(2).mul(float(1).sub(rf))).mul(kin.mul(kout));
                        kr.assign(max(kr, kj));
                        u.assign(vec2(u.x.mul(g6.y).sub(u.y.mul(g6.z)), u.x.mul(g6.z).add(u.y.mul(g6.y))));
                      });
                    });
                    const kc = max(k, max(kb, kr)).toVar('swgStormKc');
                    If(kc.greaterThan(0), () => {
                      const lf = stormLifeOf(MAP_NODE, e0.z, e1.x, g0.w, g1.x, g2.x, {} as StormLife<Any>);
                      life.assign(max(life, vec4(k.mul(lf.grow), k.mul(lf.dying), max(k.mul(lf.rain), g6.x.mul(lf.rain).mul(max(kb, kr))), g1.w.mul(kc))));
                    });
                  });
                });
              });
            });
            out.x.assign(eg.x);
            const mw = clamp(eg.x.sub(eg.y).mul(1 / STORM_STRETCH_MARGIN), 0, 1);
            // (In km: a lingering anvil's far end lies past the 16-bit float's 65,504.)
            two.z.assign(eg.z.mul(mw).mul(STORM_STRETCH_KM));
            two.w.assign(eg.w.mul(mw).mul(STORM_STRETCH_KM));
            const st = storageTexture(stormT, ivec2(i, j), out).depth(sl.mul(2));
            st.toWriteOnly();
            st.toStack();
            const stTwo = storageTexture(stormT, ivec2(i, j), two).depth(sl.mul(2).add(1));
            stTwo.toWriteOnly();
            stTwo.toStack();
            const sl2 = storageTexture(stormT, ivec2(i, j), life).depth(sl.add(STORM_LIFE_PAGE0));
            sl2.toWriteOnly();
            sl2.toStack();
            // The empty-air jump: where a storm's core reaches the texel, how far under the layer's storm top its storm stands at the
            // least any half-float rounding allows (`jumpStormOf`), and its core weight, gathered into the far ring's cells. Part 5: where
            // an anvil's egg reaches the texel the whole storm top (its band stands under the lid, the lid under the top) and the egg as
            // cover (an anvil over clear sky is cloud the map's cover does not hold); the broad base by its own pair as a core's.
            // (Every texel of the workgroup takes part, a texel with no core with nothing: the gathering's barriers stand in uniform flow.)
            if (jump) {
              const cored = out.z.greaterThan(0);
              const based = out.y.greaterThan(0);
              const anv = out.x.greaterThan(0);
              const dCore = select(cored, jumpStormOf(JUMP_MAP, out.z, out.w), float(3.4e38));
              const dBase = select(based, jumpStormOf(JUMP_MAP, out.y, two.x), float(3.4e38));
              const dAll = select(anv, float(0), min(dCore, dBase));
              gather(sl, 1, i, j, [select(anv, out.x, float(0)), null, null, null, null, null, dAll, max(out.z, max(out.y, out.x))]);
            }
          });
        });
      })().compute((NF * NF) / parts, [64]);
    this.stormNode = stormNodeOf(1);
    this.stormPartNode = stormNodeOf(CLOUD_MAP_PARTS.far);
    // (The slice first: the rings read it, a storm core's least allowance in the cover they write.)
    this.withStorm = [this.stormNode, this.nearNode, this.farNode];
    this.withStormParts = [this.stormPartNode, this.nearPartNode, this.farPartNode];

    // ------------------------------------------------------------------ the empty-air jump: the slots' reset and the bound
    // A slot reset (to nought where a channel gathers the most, to the largest float where the least) just before its rows are written
    // again: every slot of a layer whose rings this dispatch writes (count over a half, as the rings' own skip), of the part the turn
    // writes (`parts` over one) or of every part (a whole write). A layer the rings skip keeps its slots, as its texels keep theirs.
    const accW = storage(this.jumpAcc, 'uint', CLOUD_LAYER_MAX * JUMP_LAYER_SLOTS * JUMP_CH);
    const resetOf = (whole: boolean): Any =>
      Fn(() => {
        const idx = int(instanceIndex);
        const l = idx.div(int(JUMP_LAYER_CELLS));
        const c = idx.sub(l.mul(int(JUMP_LAYER_CELLS)));
        If(l.lessThan(layersN).and(stack.element(l.mul(CLOUD_LAYER_VEC4).add(1)).w.greaterThan(0.5)), () => {
          const farCell = c.lessThan(int(JUMP_FAR_CELLS));
          const parts = select(farCell, int(JUMP_GRID.far.parts), int(JUMP_GRID.near.parts));
          const cell = select(farCell, c, c.sub(int(JUMP_FAR_CELLS)));
          const base = l.mul(int(JUMP_LAYER_SLOTS)).add(select(farCell, int(0), int(JUMP_FAR_SLOTS))).add(cell.mul(parts));
          const reset = (slot: Any): void => {
            const at = slot.mul(int(JUMP_CH));
            for (let ch = 0; ch < JUMP_CH; ch++) accW.element(at.add(int(ch))).assign(uint(JUMP_MIN_CH[ch] ? JUMP_MIN_START : 0));
          };
          if (whole) {
            Loop({ start: int(0), end: parts, type: 'int', condition: '<', name: 'jrp' }, ({ jrp }: Any) => {
              reset(base.add(jrp));
            });
          } else reset(base.add(int(extra.w).mod(parts)));
        });
      })().compute(CLOUD_LAYER_MAX * JUMP_LAYER_CELLS, [64]);
    this.jumpResetNode = resetOf(true);
    this.jumpResetPartNode = resetOf(false);
    // The bound: each layer's cell, its parts' slots taken together, through `jumpBoundOf` with the frame's numbers (the stack's, the
    // types', `jumpV`'s), into the bound the march reads.
    const accR = storage(this.jumpAcc, 'uint', CLOUD_LAYER_MAX * JUMP_LAYER_SLOTS * JUMP_CH).toReadOnly();
    const boundW = storage(this.jumpBound, 'vec4', CLOUD_LAYER_MAX * JUMP_LAYER_CELLS);
    this.jumpConvertNode = Fn(() => {
      const idx = int(instanceIndex);
      const l = idx.div(int(JUMP_LAYER_CELLS));
      const c = idx.sub(l.mul(int(JUMP_LAYER_CELLS)));
      const farCell = c.lessThan(int(JUMP_FAR_CELLS));
      const parts = select(farCell, int(JUMP_GRID.far.parts), int(JUMP_GRID.near.parts));
      const cell = select(farCell, c, c.sub(int(JUMP_FAR_CELLS)));
      const base = l.mul(int(JUMP_LAYER_SLOTS)).add(select(farCell, int(0), int(JUMP_FAR_SLOTS))).add(cell.mul(parts));
      const ch = [] as Any[];
      for (let k = 0; k < JUMP_CH; k++) ch.push(float(JUMP_MIN_CH[k] ? 3.4e38 : 0).toVar(`swgJumpCh${k}`));
      Loop({ start: int(0), end: parts, type: 'int', condition: '<', name: 'jcp' }, ({ jcp }: Any) => {
        const at = base.add(jcp).mul(int(JUMP_CH));
        for (let k = 0; k < JUMP_CH; k++) {
          const v = uintBitsToFloat(accR.element(at.add(int(k))));
          ch[k].assign(JUMP_MIN_CH[k] ? min(ch[k], v) : max(ch[k], v));
        }
      });
      const s0 = stack.element(l.mul(CLOUD_LAYER_VEC4));
      const s1 = stack.element(l.mul(CLOUD_LAYER_VEC4).add(1));
      const s6w = stack.element(l.mul(CLOUD_LAYER_VEC4).add(6)).w;
      const p2 = (t: Any): Any => types.element(int(t).mul(CLOUD_TYPE_VEC4).add(2));
      const pA = p2(s1.x);
      const pB = p2(s1.y);
      const pC = p2(s1.z);
      const tall = max(max(pA.w, pB.w), max(pC.w, 1));
      const anv = max(max(types.element(int(s1.x).mul(CLOUD_TYPE_VEC4)).w, types.element(int(s1.y).mul(CLOUD_TYPE_VEC4)).w), types.element(int(s1.z).mul(CLOUD_TYPE_VEC4)).w);
      const lv = jv.element(l);
      const g0 = jv.element(int(CLOUD_LAYER_MAX));
      const g1 = jv.element(int(CLOUD_LAYER_MAX + 1));
      const C: JumpChannels<Any> = { cover: ch[JC.cover], mixLo: ch[JC.mixLo], mixHi: ch[JC.mixHi], baseLo: ch[JC.baseLo], baseHi: ch[JC.baseHi], top: ch[JC.top], stormD: ch[JC.stormD], stormK: ch[JC.stormK] };
      const L: JumpLayerIn<Any> = { s0x: s0.x, s0y: s0.y, count: select(l.lessThan(layersN), s1.w, float(0)), high: s6w, rise: lv.x, cbMark: lv.y, rA: pA.w.sub(pA.z).div(tall), rB: pB.w.sub(pB.z).div(tall), rC: pC.w.sub(pC.z).div(tall), anv, open: lv.z };
      const Gl: JumpGlobal<Any> = { bfm: g0.x, towersRaise: g0.y, towerGain: g0.z, scale: g0.w, overTops: g1.x, anvilReach: g1.y };
      const b = jumpBoundOf(JUMP_MAP, C, L, Gl, { lo: null, hi: null } as Any);
      boundW.element(idx).assign(vec4(b.lo, b.hi, 0, 0));
    })().compute(CLOUD_LAYER_MAX * JUMP_LAYER_CELLS, [64]);
    const stormJ = stormNodeOf(1, true);
    const stormPartJ = stormNodeOf(CLOUD_MAP_PARTS.far, true);
    // A dispatch with the jump on: the slots' reset first, then the slice and the rings as before (gathering), then the bound.
    this.bothJ = [this.jumpResetNode, nearJ, farJ, this.jumpConvertNode];
    this.bothPartsJ = [this.jumpResetPartNode, nearPartJ, farPartJ, this.jumpConvertNode];
    this.withStormJ = [this.jumpResetNode, stormJ, nearJ, farJ, this.jumpConvertNode];
    this.withStormPartsJ = [this.jumpResetPartNode, stormPartJ, nearPartJ, farPartJ, this.jumpConvertNode];

    // ------------------------------------------------------------------ the face
    const halfN = CLOUD_MAP_RINGS.near.span / 2;
    const halfF = CLOUD_MAP_RINGS.far.span / 2;
    const fade0 = halfN * 0.9;
    const nearT = texture(near);
    const farT = texture(far);
    // The shape proof's preparation: the third slice's pictures, read by the same rule (`sampleProfile`).
    const near3T = texture(near3);
    const far3T = texture(far3);
    // Step 3's part 3: the storm slice's picture, read by the march's one tap (`stormAt`).
    const stormT2 = texture(this.storm);
    // The empty-air jump: the bound as the march reads it (a storage buffer read only: the march's sampled pictures and uniform buffers
    // are at the card's every binding).
    const boundR = storage(this.jumpBound, 'vec4', CLOUD_LAYER_MAX * JUMP_LAYER_CELLS).toReadOnly();
    const readN = (l: Any, rel: Any, pic: Any = nearT): Any => {
      const o = off.element(l);
      const uvN = rel.xz.add(o.xy).div(CLOUD_MAP_RINGS.near.span).add(0.5);
      return pic.sample(uvN).depth(l).level(0);
    };
    // The far ring read through a cubic B-spline in four bilinear taps (Sigg and Hadwiger's, GPU Gems 2, 2005), not one tap
    // (the fixer's, pass 3 wave 1): its texel is a kilometre, a storm's 2 km cell spans two, and a bilinear read's iso-lines
    // are straight, so towers far off drew as boxes with straight sides; the B-spline's are round. Only the far ring's reads.
    const NFR = CLOUD_MAP_RINGS.far.size;
    const readF = (l: Any, rel: Any, pic: Any = farT): Any => {
      const o = off.element(l);
      const uvF = rel.xz.add(o.zw).div(CLOUD_MAP_RINGS.far.span).add(0.5);
      const t = uvF.mul(NFR).sub(0.5);
      const i0 = floor(t);
      const f = t.sub(i0);
      const f2 = f.mul(f);
      const f3 = f2.mul(f);
      const w0 = f3.mul(-1).add(f2.mul(3)).sub(f.mul(3)).add(1).div(6);
      const w1 = f3.mul(3).sub(f2.mul(6)).add(4).div(6);
      const w2 = f3.mul(-3).add(f2.mul(3)).add(f.mul(3)).add(1).div(6);
      const w3 = f3.div(6);
      const g0 = w0.add(w1).toVar();
      const g1 = w2.add(w3).toVar();
      // Each pair's blend as one bilinear tap: its place between the pair's texel middles, in the picture's coordinates.
      const p0 = i0.sub(1).add(w1.div(g0)).add(0.5).div(NFR).toVar();
      const p1 = i0.add(1).add(w3.div(g1)).add(0.5).div(NFR).toVar();
      const tap = (u: Any, v: Any): Any => pic.sample(vec2(u, v)).depth(l).level(0);
      return tap(p0.x, p0.y).mul(g0.x.mul(g0.y)).add(tap(p1.x, p0.y).mul(g1.x.mul(g0.y))).add(tap(p0.x, p1.y).mul(g0.x.mul(g1.y))).add(tap(p1.x, p1.y).mul(g1.x.mul(g1.y)));
    };
    // The far ring's one bilinear tap of a picture at a layer (the cut's reads there: `cutPair`, `cutCover`).
    const tap1Of = (l: Any, rel: Any, pic: Any): Any => {
      const o = off.element(l);
      return pic.sample(rel.xz.add(o.zw).div(CLOUD_MAP_RINGS.far.span).add(0.5)).depth(l).level(0);
    };
    // The clouds' consolidation, C2.1: each ring read once. The near ring is read inside its reach (`halfN`) and the far ring from
    // the cross-fade's start (`fade0`) to its own reach, each written once into the program; then the near read alone inside the
    // fade, the two blended by the same smoothstep over the near ring's last tenth, or the far read alone (the three ways as before:
    // inside the fade the near read is taken as it is, never blended at a weight of nought). The same reads, places, levels and blend
    // as C1's tip, which wrote each ring's read twice (once alone and once in the blend); the programs probe held the two to the byte
    // (its `before`, out on this branch, the lean round).
    const now: CloudMapFace = {
      sample: (layer: Any, rel: Any): Any => {
        const l = int(layer);
        const d = max(abs(rel.x), abs(rel.z));
        const out = vec4(0, 0, 0, 1).toVar();
        If(d.lessThan(halfN), () => {
          out.assign(readN(l, rel));
        });
        If(d.greaterThanEqual(fade0).and(d.lessThan(halfF)), () => {
          const f = vec4(readF(l, rel)).toVar();
          If(d.lessThan(halfN), () => {
            out.assign(mix(out, f, smoothstep(fade0, halfN, d)));
          }).Else(() => {
            out.assign(f);
          });
        });
        return out;
      },
      // The shape proof's preparation: the third slice at a place, as `sample` reads the first (the near ring inside its reach,
      // cross-faded to the far ring's B-spline over its last tenth, nought past the far ring), its scale decoded.
      sampleProfile: (layer: Any, rel: Any): Any => {
        const l = int(layer);
        const d = max(abs(rel.x), abs(rel.z));
        const out = vec4(0, 1 / PROFILE_SCALE_ENC, 0, 0).toVar();
        If(d.lessThan(halfN), () => {
          out.assign(readN(l, rel, near3T));
        });
        If(d.greaterThanEqual(fade0).and(d.lessThan(halfF)), () => {
          const f = vec4(readF(l, rel, far3T)).toVar();
          If(d.lessThan(halfN), () => {
            out.assign(mix(out, f, smoothstep(fade0, halfN, d)));
          }).Else(() => {
            out.assign(f);
          });
        });
        return vec4(out.x, out.y.mul(PROFILE_SCALE_ENC), out.z, out.w);
      },
      // The role swap: a low layer's two slices at a place as the cut reads them, the first (the mix and the base) and the third (the
      // local cover, the rank, the wetness, the towers' soft spot), both in one branch; the far ring one bilinear tap of each, not the
      // B-spline's four: the cut reads only slow fields there (the mix's patches, the base's field, the cascade's cover, the towers'
      // eased spots, all several km), over which a kilometre texel's bilinear read is as round as the spline's. Into `out` (two
      // vectors); past the far ring an empty place (no cover).
      cutPair: (layer: Any, rel: Any, out: [Any, Any]): void => {
        const l = int(layer);
        const d = max(abs(rel.x), abs(rel.z));
        const [m, g] = out;
        If(d.lessThan(halfN), () => {
          m.assign(readN(l, rel));
          g.assign(readN(l, rel, near3T));
        });
        If(d.greaterThanEqual(fade0).and(d.lessThan(halfF)), () => {
          const fm = vec4(tap1Of(l, rel, farT)).toVar();
          const fg = vec4(tap1Of(l, rel, far3T)).toVar();
          If(d.lessThan(halfN), () => {
            const k = smoothstep(fade0, halfN, d);
            m.assign(mix(m, fm, k));
            g.assign(mix(g, fg, k));
          }).Else(() => {
            m.assign(fm);
            g.assign(fg);
          });
        });
      },
      // The role swap's fixer: a low layer's third slice alone by `cutPair`'s rule (a light step's own cover and wetness, the
      // column and the types being the lit sample's). Past the far ring nought (no cover).
      cutCover: (layer: Any, rel: Any): Any => {
        const l = int(layer);
        const d = max(abs(rel.x), abs(rel.z));
        const g = vec4(0, 0, 0, 0).toVar();
        If(d.lessThan(halfN), () => {
          g.assign(readN(l, rel, near3T));
        });
        If(d.greaterThanEqual(fade0).and(d.lessThan(halfF)), () => {
          const fg = vec4(tap1Of(l, rel, far3T)).toVar();
          If(d.lessThan(halfN), () => {
            g.assign(mix(g, fg, smoothstep(fade0, halfN, d)));
          }).Else(() => {
            g.assign(fg);
          });
        });
        return g;
      },
      // Step 3's part 3: the storm slice at a place, one bilinear tap of the layer's first page on the far ring's texels (the far ring's
      // own offset: the slice is kept wrapped as the ring is). Read only in a storm layer, within the storm reach (under the far ring's).
      stormAt: (layer: Any, rel: Any): Any => {
        const l = int(layer);
        const o = off.element(l);
        return stormT2.sample(rel.xz.add(o.zw).div(CLOUD_MAP_RINGS.far.span).add(0.5)).depth(l.mul(2)).level(0);
      },
      // Step 3's part 4: the layer's life page by the same rule (k times Growing, Dying and the rain phase, and k): the same picture, so no
      // binding more; read by the march only where a storm's core stands and the layer holds a sheet of its own.
      stormLifeAt: (layer: Any, rel: Any): Any => {
        const l = int(layer);
        const o = off.element(l);
        return stormT2.sample(rel.xz.add(o.zw).div(CLOUD_MAP_RINGS.far.span).add(0.5)).depth(l.add(STORM_LIFE_PAGE0)).level(0);
      },
      // Part 5: the layer's second page by the same rule (the broad base's pair, the anvil's stretch): the same picture, no binding more.
      stormTwoAt: (layer: Any, rel: Any): Any => {
        const l = int(layer);
        const o = off.element(l);
        return stormT2.sample(rel.xz.add(o.zw).div(CLOUD_MAP_RINGS.far.span).add(0.5)).depth(l.mul(2).add(1)).level(0);
      },
      // (The lean round: row 24a's item 7, the storm light gate's page read, `stormGateAt`, is out on this branch with the gate.)
      // Pass 3, W2b part D (part B's checker, item 3): the mix channel is the weights' type coordinate at the place's own cuts.
      weights: (_layer: Any, mixV: Any): Any => mixDecodeN(mixV),
      slot: (layer: Any, k: number): Any => stack.element(int(layer).mul(CLOUD_LAYER_VEC4).add(k)),
      typeSlot: (type: Any, k: number): Any => types.element(int(type).mul(CLOUD_TYPE_VEC4).add(k)),
      frame,
      band: (i: Any): Any => bands.element(int(i)),
      // The empty-air jump: a layer's offsets into its wrapped rings (the near ring's xy, the far's zw: the face's own reads' `off`), and
      // its bound at a cell (`cloudJump.ts`' layout: the far ring's cells, then the near ring's), read only.
      ringOff: (layer: Any): Any => off.element(int(layer)),
      jumpBound: (layer: Any, cell: Any): Any => boundR.element(int(layer).mul(int(JUMP_LAYER_CELLS)).add(int(cell))),
    };
    // (The lean round: C2.1's face as C1's tip wrote it, each ring's read written twice for the programs probe's `before`, debugging's
    // alone, is out on this branch with `before`.)
    this.face = now;
  }

  private array(size: number, name: string, depth: number = CLOUD_LAYER_MAX, type: THREE.TextureDataType = THREE.UnsignedByteType): StorageArrayTexture {
    const t = new StorageArrayTexture(size, size, depth);
    t.name = name;
    t.format = THREE.RGBAFormat;
    t.type = type;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    // Pass 3, wave 2 (maker B): repeating, since each ring is kept wrapped in its layer's frame (`cloudMap.ts`' `ringStoreOf`).
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = false;
    return t;
  }

  /**
   * `evalTexel` on the card: a layer's two vec4 at an offset from a ring's centre corner in texels, the first (cover, mix, the
   * base encoded by `baseEncOf`, top: part C's, every number the march reads) and, pass 3, W2b part B, the second (part C: the
   * rain rate, the core's depth, the tower factor, the level over four). Line for line with the twin: the weather field, the
   * cascade, the heaps, the sheet, the rain, the regions.
   */
  private texelGraph(stack: Any, types: Any, plan: Any, tune: Any, regions: Any, extra: Any, tables: Any, groundT: Any, off: Any, stormS: Any, stormU: Any): (l: Any, ring: number, tx: Any, tz: Any) => [Any, Any, Any] {
    // ---- the layout's pieces (W2b part B), each the twin's function of the same name handed nodes
    /** A layout lattice's place at the texel from the plan (`latAt`): the corner's wrapped integers, the running fractions. */
    const latN = (pb: Any, k: number, tx: Any, tz: Any): { iu: Any; gu: Any; iv: Any; gv: Any } => {
      const c = plan.element(pb.add(RING_LAT0 + k));
      const st = plan.element(pb.add(RING_STEP0 + (k >> 1)));
      const a = (k & 1) === 0 ? st.x : st.z;
      const b = (k & 1) === 0 ? st.y : st.w;
      return { iu: c.x, gu: c.y.add(tx.mul(a)).sub(tz.mul(b)).toVar(), iv: c.z, gv: c.w.add(tx.mul(b)).add(tz.mul(a)).toVar() };
    };
    /** Value noise at a lattice place (`vnLat`). */
    const vnRotN = (p: { iu: Any; gu: Any; iv: Any; gv: Any }, salt: Any): Any => {
      const fu = floor(p.gu);
      const fv = floor(p.gv);
      return valueNoiseN(wrapN(int(p.iu).add(int(fu))), wrapN(int(p.iv).add(int(fv))), p.gu.sub(fu), p.gv.sub(fv), salt);
    };
    /** A living lattice value (`living`): two draws turned along a rational quarter circle by the point's own phase in its life. */
    const livingN = (h: Any, LI: Any, LF: Any, phase: Any): Any => {
      const ph = LF.add(phase);
      const pf = floor(ph);
      const e = uint(wrapN(int(LI).add(int(pf))));
      const f = ph.sub(pf).toVar();
      const a = unitN(pcgN(h.add(e)));
      const b = unitN(pcgN(h.add(e).add(uint(1))));
      const f2 = f.mul(f);
      const d = float(1).div(float(1).add(f2));
      return float(0.5).add(a.sub(0.5).mul(float(1).sub(f2)).mul(d)).add(b.sub(0.5).mul(2).mul(f).mul(d));
    };
    /** Living value noise (`livingNoise`): the four corners' living values, smoothstepped. */
    const livingNoiseN = (ix: Any, iz: Any, fx: Any, fz: Any, salt: Any, LI: Any, LF: Any): Any => {
      const ix1 = wrapN(ix.add(1));
      const iz1 = wrapN(iz.add(1));
      const corner = (cx: Any, cz: Any): Any => {
        const h = hash2N(cx, cz, salt).toVar();
        return livingN(h, LI, LF, unitN(h));
      };
      const a = corner(ix, iz);
      const b = corner(ix1, iz);
      const c = corner(ix, iz1);
      const d = corner(ix1, iz1);
      const sx = fx.mul(fx).mul(float(3).sub(fx.mul(2)));
      const sz = fz.mul(fz).mul(float(3).sub(fz.mul(2)));
      const ab = a.add(b.sub(a).mul(sx));
      const cd = c.add(d.sub(c).mul(sx));
      return ab.add(cd.sub(ab).mul(sz));
    };
    /**
     * The peak field (`peaks`): the highest living cone among the 3 × 3 nearest jittered points, held at the proven floor. A
     * loop on the card, not nine copies: the program is a ninth of the size there, and compiles behind the screen that much
     * sooner (the same arithmetic point by point, the same order of the `max`).
     */
    const peaksN = (ix: Any, iz: Any, fx: Any, fz: Any, salt: Any, LI: Any, LF: Any, jit: Any, fall: Any, floorV: Any): [Any, Any, Any, Any] => {
      const best = float(floorV).toVar();
      // Part D (part B's checker, item 6): the next highest cone, held at the same floor (the crease between two heaps).
      const best2 = float(floorV).toVar();
      // The shape proof's preparation: the highest cone's apex and hash (`peaksApexInto`), from the floor and no heap.
      const apexA = float(floorV).toVar();
      const hashA = uint(0).toVar();
      Loop({ start: int(-1), end: int(2), type: 'int', condition: '<', name: 'pkz' }, ({ pkz }: Any) => {
        Loop({ start: int(-1), end: int(2), type: 'int', condition: '<', name: 'pkx' }, ({ pkx }: Any) => {
          const h = hash2N(wrapN(ix.add(pkx)), wrapN(iz.add(pkz)), salt).toVar();
          const px = float(h.bitAnd(uint(255))).mul(1 / 256).add(1 / 512 - 0.5).mul(jit).add(float(pkx).add(0.5));
          const pz = float(h.shiftRight(uint(8)).bitAnd(uint(255))).mul(1 / 256).add(1 / 512 - 0.5).mul(jit).add(float(pkz).add(0.5));
          const hgt = livingN(h, LI, LF, float(h.shiftRight(uint(16))).mul(1 / 65536)).toVar();
          const ddx = fx.sub(px);
          const ddz = fz.sub(pz);
          const cone = hgt.sub(fall.mul(ddx.mul(ddx).add(ddz.mul(ddz)))).toVar();
          best2.assign(max(best2, min(best, cone)));
          best.assign(max(best, cone));
          // The shape proof's preparation: whose apex and hash the highest is, read off the highest just written (the twin's lines).
          const isA = best.equal(cone).toVar();
          apexA.assign(select(isA, hgt, apexA));
          hashA.assign(select(isA, h, hashA));
        });
      });
      return [best, best2, apexA, hashA];
    };
    /**
     * A rank table read (`lutRead`): one index and one lerp into the tables' uniform (its vec4 i holds two tables' entries i and
     * i + 1: the first array the static and the living octave's, the second, from 65 on, the two octaves' and the heaps'; each
     * array's 65th vec4 their lows and highs).
     */
    const lutN = (which: number, x: Any): Any => {
      // Part D: a third array, from 130 on, the sheet's table (and a spare).
      const at = (which >> 1) * (LUT_N + 1);
      const lh = tables.element(int(at + LUT_N));
      const lo = (which & 1) === 0 ? lh.x : lh.z;
      const hi = (which & 1) === 0 ? lh.y : lh.w;
      const t = x.sub(lo).div(hi.sub(lo)).mul(LUT_N).clamp(0, LUT_N).toVar();
      const i = floor(t).min(LUT_N - 1).toVar();
      const e = tables.element(int(i).add(at));
      const c0 = (which & 1) === 0 ? e.x : e.z;
      const c1 = (which & 1) === 0 ? e.y : e.w;
      return c0.add(c1.sub(c0).mul(t.sub(i)));
    };
    /** The region's step (`regionSplit`). */
    const regionSplitN = (u: Any, c: Any, z: Any, k: Any): Any => {
      const ze = min(z, float(1).sub(c.mul(2)));
      const tt = u.sub(ze).div(float(1).sub(ze));
      const rLo = max(tt, 0).mul(c.mul(2).div(float(1).sub(ze)));
      const rHi = c.mul(2).sub(1).add(float(2).sub(c.mul(2)).mul(u));
      const r = select(c.lessThanEqual(0.5), rLo, rHi);
      const v = float(1).sub(k).mul(c).add(k.mul(r));
      return select(c.greaterThanEqual(1), float(1), select(c.lessThanEqual(0), float(0), v));
    };
    /** The field's and the group's step (`spread`). */
    const spreadN = (u: Any, c: Any, k: Any): Any => c.add(k.mul(u.mul(2).sub(1)).mul(min(c, float(1).sub(c))));
    /** smoothstep's curve of an argument already worked out (`sm`): clamped, then t²(3 − 2t). */
    const smN = (x: Any): Any => {
      const t = x.clamp(0, 1);
      return t.mul(t).mul(float(3).sub(t.mul(2)));
    };

    return (l: Any, ring: number, tx: Any, tz: Any): [Any, Any, Any] => {
      const sb = l.mul(CLOUD_LAYER_VEC4);
      const s0 = stack.element(sb);
      const s1 = stack.element(sb.add(1));
      const s2 = stack.element(sb.add(2));
      const s4 = stack.element(sb.add(4));
      const s5 = stack.element(sb.add(5));
      const s6 = stack.element(sb.add(6));
      const pb = l.mul(2).add(ring).mul(RING_VEC4);
      const r0 = plan.element(pb);
      const r2 = plan.element(pb.add(2));
      const r3 = plan.element(pb.add(3));
      const r4 = plan.element(pb.add(4));
      const t0v = tune.element(int(0));
      const t1v = tune.element(int(1));
      const t2v = tune.element(int(2));
      const t3v = tune.element(int(3));
      const t4v = tune.element(int(4));
      const t5v = tune.element(int(5));
      const t6v = tune.element(int(6));
      const t7v = tune.element(int(7));
      const t8v = tune.element(int(8));
      const t9v = tune.element(int(9));
      const t10v = tune.element(int(10));
      const t11v = tune.element(int(11));
      const t12v = tune.element(int(12));
      const t13v = tune.element(int(13));
      const t14v = tune.element(int(14));
      // Part C: an empty texel's base is the layer's (0.5 encoded), its rate nought. Part D: the level from −2 to 6.
      const out = vec4(0, 0, 0.5, 1).toVar();
      const out2 = vec4(0, 0, 0, float(t3v.w).sub(LEVEL_ENC_LO).div(LEVEL_ENC_SPAN).clamp(0, 1)).toVar();
      // The shape proof's preparation: the third slice, an empty texel's no grade and a scale of one (`emptyTexel`'s), and what
      // it is worked from, kept outside the branches that write them (the twin's `TexelOut` fields of the same names).
      // The one model: a low layer's empty texel is the cut's nothing (no cover, no rank, dry, its top the layer's whole).
      const out3 = vec4(select(s6.w.greaterThan(0.5), vec4(0, 1 / PROFILE_SCALE_ENC, 0, 0), vec4(0, 0, 0, 1))).toVar();
      const pRank = float(0).toVar();
      const pBand = float(0).toVar();
      const pSheet = float(0).toVar();
      const pSheetBand = float(0).toVar();
      const pApex = float(0).toVar();
      const pHash = uint(0).toVar();
      const pSeam = float(1).toVar();
      const count = s1.w;
      If(count.greaterThan(0.5), () => {
        const seed = uint(int(s4.w)).toVar();
        const wetNow = s4.z;
        // 1. The level here: the run's moved by the world-fixed weather field (item 4), narrowed and one-sided on a wet day.
        const level = float(t3v.w).toVar();
        const dLevel = float(0).toVar();
        If(t9v.x.greaterThan(0), () => {
          const wSeed = uint(int(t3v.z));
          const n0 = vnRotN(latN(pb, LAT.weather0, tx, tz), saltN(wSeed, LAYOUT_SALT0 + 11));
          const n1 = vnRotN(latN(pb, LAT.weather1, tx, tz), saltN(wSeed, LAYOUT_SALT0 + 12));
          const u = lutN(LUT_TWO, n0.add(n1.mul(0.5)).div(1.5));
          const d = t9v.x.mul(float(1).sub(t9v.y.mul(wetNow))).mul(u.mul(2).sub(1)).toVar();
          If(d.lessThan(0), () => {
            d.assign(d.mul(float(1).sub(wetNow)));
          });
          dLevel.assign(d);
          level.assign(level.add(d));
        });
        // The layer's cover at that level (s5, s6: its covers by level and its swing now), its end segments carried on past 0
        // and 4 (the level is never clamped, so its mean over the world is the run's).
        const lo = floor(level).clamp(0, 3).toVar();
        const ca = select(lo.lessThan(0.5), s5.x, select(lo.lessThan(1.5), s5.y, select(lo.lessThan(2.5), s5.z, s5.w)));
        const cb = select(lo.lessThan(0.5), s5.y, select(lo.lessThan(1.5), s5.z, select(lo.lessThan(2.5), s5.w, s6.x)));
        // Part D (part B's checker, item 2): less the shift that holds the deck's mean over the field (s6.z).
        const c0 = ca.add(level.sub(lo).mul(cb.sub(ca))).add(s6.y).sub(s6.z).clamp(0, 1).toVar();
        out2.w.assign(level.sub(LEVEL_ENC_LO).div(LEVEL_ENC_SPAN).clamp(0, 1));
        // `evalTexel`'s early answer: no cover here and no place forcing its weather lays nothing.
        If(c0.greaterThan(0).or(extra.y.greaterThan(0.5)), () => {
          const edge = s0.w;
          const texel = r4.z;
          // The mix and the weights.
          const m = float(0).toVar();
          If(count.greaterThan(1.5), () => {
            const step = r4.x;
            m.assign(rankedN(fbmN(r3.x, r3.y.add(tx.mul(step)), r3.z, r3.w.add(tz.mul(step)), MIX_OCTAVES, seed, 5), t0v.y));
          });
          // Part D (part B's checker, item 3): the cuts at the level here (s7 to s9, the layer's cuts by whole level).
          const s7 = stack.element(sb.add(7));
          const s8 = stack.element(sb.add(8));
          const s9 = stack.element(sb.add(9));
          const lc = level.clamp(0, 4).toVar();
          const kl = floor(lc).min(3).toVar();
          const fl = lc.sub(kl);
          const ka = select(kl.lessThan(0.5), s7.x, select(kl.lessThan(1.5), s7.y, select(kl.lessThan(2.5), s7.z, s7.w)));
          const kb = select(kl.lessThan(0.5), s7.y, select(kl.lessThan(1.5), s7.z, select(kl.lessThan(2.5), s7.w, s8.x)));
          const la = select(kl.lessThan(0.5), s8.y, select(kl.lessThan(1.5), s8.z, select(kl.lessThan(2.5), s8.w, s9.x)));
          const lb = select(kl.lessThan(0.5), s8.z, select(kl.lessThan(1.5), s8.w, select(kl.lessThan(2.5), s9.x, s9.y)));
          const cut0 = ka.add(fl.mul(kb.sub(ka))).toVar();
          const cut1 = la.add(fl.mul(lb.sub(la))).toVar();
          const w = weightsN(count, cut0, cut1, s2.z, m).toVar();
          const pT0 = types.element(int(s1.x).mul(CLOUD_TYPE_VEC4).add(1));
          const pT1 = types.element(int(s1.y).mul(CLOUD_TYPE_VEC4).add(1));
          const pT2 = types.element(int(s1.z).mul(CLOUD_TYPE_VEC4).add(1));
          const qT0 = types.element(int(s1.x).mul(CLOUD_TYPE_VEC4).add(2));
          const qT1 = types.element(int(s1.y).mul(CLOUD_TYPE_VEC4).add(2));
          const qT2 = types.element(int(s1.z).mul(CLOUD_TYPE_VEC4).add(2));
          const cells = w.x.mul(pT0.x).add(w.y.mul(pT1.x)).add(w.z.mul(pT2.x)).toVar();
          const wetShare = w.x.mul(qT0.y).add(w.y.mul(qT1.y)).add(w.z.mul(qT2.y)).toVar();
          // The W2b fixer: the storm types' weight here (part C's checker, item 4) and the deck's sheet rain at the place's level
          // with its steady share (item 2), the twin's `K_STORM`, `K_DECK` and `K_DECKST`.
          const isStorm = (t: Any): Any => select(t.equal(float(STORM_TYPE_A)).or(t.equal(float(STORM_TYPE_B))), float(1), float(0));
          const storm = w.x.mul(isStorm(s1.x)).add(w.y.mul(isStorm(s1.y))).add(w.z.mul(isStorm(s1.z))).toVar();
          const q0 = qT0.y.mul(float(1).sub(pT0.x.mul(2).sub(1).clamp(0, 1)));
          const q1 = qT1.y.mul(float(1).sub(pT1.x.mul(2).sub(1).clamp(0, 1)));
          const q2 = qT2.y.mul(float(1).sub(pT2.x.mul(2).sub(1).clamp(0, 1)));
          const p1 = cut1.sub(cut0);
          const p2 = float(1).sub(cut1);
          const deck = cut0.mul(q0).add(p1.mul(q1)).add(p2.mul(q2)).toVar();
          // The W2b fix 2: the deck's sheet share at the place's level (each type's one less its shower share), the twin's `K_SHEETDECK`.
          const ss = (p: Any): Any => float(1).sub(p.x.mul(2).sub(1).clamp(0, 1));
          const sheetDeck = cut0.mul(ss(pT0)).add(p1.mul(ss(pT1))).add(p2.mul(ss(pT2))).toVar();
          // 2. The region, two octaves ranked, its contrast fading with the wetness by the deck's sheet share (the W2b fix 2: a deck
          //    of heaps takes `gapShowers`, t14.w, of it).
          const fade = float(1).sub(t5v.x.mul(wetNow).mul(t14v.w.add(float(1).sub(t14v.w).mul(sheetDeck)))).toVar();
          const rr0 = vnRotN(latN(pb, LAT.region0, tx, tz), saltN(seed, LAYOUT_SALT0 + LAYOUT_N.region0));
          const rr1 = vnRotN(latN(pb, LAT.region1, tx, tz), saltN(seed, LAYOUT_SALT0 + LAYOUT_N.region1));
          const U1 = lutN(LUT_TWO, rr0.add(rr1.mul(0.5)).div(1.5)).toVar();
          const c1 = regionSplitN(U1, c0, t4v.x, t4v.y.mul(fade)).toVar();
          // 3. Part D (the brief's item 5): the ground's say where a ground was made (the plan's r1.z over nought): three reads
          //    of its grid (here, the slope's and the lee's upwind, r21), more over high ground and on the windward slopes, less
          //    in the lee, a share of the room either way.
          const r1 = plan.element(pb.add(RING_GROUND));
          const dTer = float(0).toVar();
          const hRel = float(0).toVar();
          If(r1.z.greaterThan(0), () => {
            const rU = plan.element(pb.add(RING_UPWIND));
            const gu0 = r1.x.add(tx.mul(r1.z)).toVar();
            const gv0 = r1.y.add(tz.mul(r1.z)).toVar();
            // The W2b fixer (part D's checker, items 1 to 3): the cover's terms from the smoothed grid (green), the base from the
            // bare (red), each faded by its read place's edge weight, the rise's room the cover here at `orogRoom` 1 (t12.w).
            const gu1 = gu0.add(rU.x);
            const gv1 = gv0.add(rU.y);
            const gu2 = gu0.add(rU.z);
            const gv2 = gv0.add(rU.w);
            const hHere = groundN(groundT, gu0, gv0, t10v.w).toVar();
            const hUp = groundN(groundT, gu1, gv1, t10v.w);
            const hFar = groundN(groundT, gu2, gv2, t10v.w);
            const w0 = groundEdgeN(gu0, gv0, t10v.w).toVar();
            const w1 = groundEdgeN(gu1, gv1, t10v.w);
            const w2 = groundEdgeN(gu2, gv2, t10v.w);
            hRel.assign(hHere.x.sub(extra.x).mul(w0));
            const slope = hHere.y.sub(hUp.y).mul(t12v.x);
            const high = hHere.y.sub(extra.x).mul(t12v.y);
            const lee = hFar.y.sub(hHere.y).mul(t12v.y);
            dTer.assign(w0.mul(t11v.x.mul(high.clamp(-1, 1)).add(t11v.y.mul(w1).mul(slope.clamp(-1, 1))).sub(t11v.z.mul(w2).mul(lee.clamp(0, 1)))));
            const roomHere = min(c1, float(1).sub(c1)).toVar();
            const room = roomHere.add(float(1).sub(t12v.w).mul(min(c0, float(1).sub(c1)).sub(roomHere)));
            c1.assign(c1.add(max(dTer, 0).mul(2).mul(room)).add(min(dTer, 0).mul(2).mul(roomHere)).clamp(0, 1));
          });
          // 4. The field and the living group.
          const U2 = lutN(LUT_ONE, vnRotN(latN(pb, LAT.field, tx, tz), saltN(seed, LAYOUT_SALT0 + LAYOUT_N.field)));
          const c2 = spreadN(U2, c1, t4v.z.mul(fade)).toVar();
          const g = latN(pb, LAT.group, tx, tz);
          const gu = floor(g.gu);
          const gv = floor(g.gv);
          const U3 = lutN(LUT_LIFE, livingNoiseN(wrapN(int(g.iu).add(int(gu))), wrapN(int(g.iv).add(int(gv))), g.gu.sub(gu), g.gv.sub(gv), saltN(seed, LAYOUT_SALT0 + LAYOUT_N.group), t3v.x, t3v.y)).toVar();
          const c3 = spreadN(U3, c2, t4v.w).toVar();
          // 5 to 7. The heaps: the peaks and their rough octave ranked, cut over a centred band; the core; the tower; the top.
          const cc = float(0).toVar();
          const heapTop = float(1).toVar();
          const core = float(0).toVar();
          const tower = float(0).toVar();
          const towerSoft = float(0).toVar();
          If(cells.greaterThan(0), () => {
            const p = latN(pb, LAT.peaks, tx, tz);
            const pu = floor(p.gu);
            const pv = floor(p.gv);
            const [pk, pk2, apA, hsA] = peaksN(wrapN(int(p.iu).add(int(pu))), wrapN(int(p.iv).add(int(pv))), p.gu.sub(pu), p.gv.sub(pv), saltN(seed, LAYOUT_SALT0 + LAYOUT_N.peaks), t2v.z, t2v.w, t6v.x, t6v.y, t6v.z);
            const rough = vnRotN(latN(pb, LAT.rough, tx, tz), saltN(seed, LAYOUT_SALT0 + LAYOUT_N.rough));
            // Part D (part B's checker, item 1): the rank held `RANK_END` inside its ends.
            const US = lutN(LUT_HEAP, pk.add(t5v.z.mul(rough.sub(0.5)))).mul(1 - 2 * RANK_END).add(RANK_END).toVar();
            // Part D (item 6): the crease, from how far the heap's own cone stands over the next.
            const crease = float(1).sub(t10v.z.mul(float(1).sub(smN(pk.sub(pk2).mul(t0v.x)))));
            const th = float(1).sub(c3).toVar();
            const ed = min(t5v.y, c3, float(1).sub(c3)).toVar();
            // The shape proof's preparation: the third slice's heap numbers (the twin's `K_US`, `K_ED`, `K_APEX`, `K_SEAM`).
            pRank.assign(US);
            pBand.assign(ed);
            pApex.assign(apA);
            pHash.assign(hsA);
            pSeam.assign(pk.sub(pk2).mul(t0v.x).clamp(0, 1));
            cc.assign(select(c3.greaterThanEqual(1), float(1), select(ed.greaterThan(1e-6), smN(US.sub(th.sub(ed)).div(ed.mul(2))), select(US.greaterThan(th), float(1), float(0)))));
            core.assign(US.sub(th).div(max(float(1).sub(th), 1e-4)).clamp(0, 1));
            const Ut = lutN(LUT_ONE, vnRotN(latN(pb, LAT.tower, tx, tz), saltN(seed, LAYOUT_SALT0 + LAYOUT_N.tower)));
            // The W2b fixer (part C's checker, item 4): and the storm types' weight here (`towerStorm`, t14.z).
            const ts = t8v.y.mul(float(1).add(t8v.z.mul(U3.mul(2).sub(1)))).add(t14v.z.mul(storm)).add(t8v.w.mul(max(dLevel, 0))).add(t11v.w.mul(max(dTer, 0))).clamp(1e-4, 1).toVar();
            tower.assign(sqrt(Ut.sub(float(1).sub(ts)).div(ts).clamp(0, 1)));
            // The role swap: the same spot eased over its edge for the cut's column (the twin's `K_TSOFT`).
            towerSoft.assign(smN(Ut.sub(float(1).sub(ts)).div(ts)));
            heapTop.assign(t7v.z.mul(t7v.w.add(float(1).sub(t7v.w).mul(sqrt(core)))).mul(float(1).add(t8v.x.mul(tower))).mul(crease).min(1));
            // The look wave, round 1: the turrets (`cellTurrets`), on the heaps' own lattice at four to a square.
            If(t2v.y.greaterThan(0), () => {
              const ux = p.gu.mul(1 << TURRET_SHIFT);
              const uz = p.gv.mul(1 << TURRET_SHIFT);
              const tfx = floor(ux);
              const tfz = floor(uz);
              const tix = wrapN(int(p.iu).mul(1 << TURRET_SHIFT).add(int(tfx)));
              const tiz = wrapN(int(p.iv).mul(1 << TURRET_SHIFT).add(int(tfz)));
              heapTop.assign(heapTop.mul(float(1).sub(t2v.y.mul(valueNoiseN(tix, tiz, ux.sub(tfx), uz.sub(tfz), saltN(seed, SALT_TURRETS))))));
            });
          });
          // 8. The base, metres about the layer's: the group's own and the region's.
          const Ub = lutN(LUT_ONE, vnRotN(latN(pb, LAT.base, tx, tz), saltN(seed, LAYOUT_SALT0 + LAYOUT_N.base)));
          // Part D: and a share of the ground's rise under it (`baseTerrain`), nought where no ground was made (s6.w, a layer's
          // `overGround`, is free since the shape rebuild's step 2).
          const base = t7v.x.mul(t7v.y.mul(Ub.mul(2).sub(1)).sub(float(1).sub(t7v.y).mul(U1.mul(2).sub(1)))).add(t12v.z.mul(hRel));
          // The continuous sheet, cut at the cascade's local cover over a centred band. Part D (part B's checker, item 1): its
          // four octaves ranked through their table, held `RANK_END` inside its ends.
          const cs = float(0).toVar();
          If(cells.lessThan(1), () => {
            const step = r0.w;
            const n = lutN(LUT_SHEET, fbmN(r2.x, r2.y.add(tx.mul(step)), r2.z, r2.w.add(tz.mul(step)), SHEET_OCTAVES, seed, 1)).mul(1 - 2 * RANK_END).add(RANK_END).toVar();
            const wd = min(t0v.z.add(t0v.w.mul(edge)), c3, float(1).sub(c3)).toVar();
            const th = float(1).sub(c3);
            cs.assign(select(c3.greaterThanEqual(1), float(1), select(wd.greaterThan(1e-6), smN(n.sub(th.sub(wd)).div(wd.mul(2))), select(n.greaterThan(th), float(1), float(0)))));
            // The shape proof's preparation: the sheet's rank and band (the twin's `K_SHEET`, `K_WD`).
            pSheet.assign(n);
            pSheetBand.assign(wd);
          });
          const cov = cs.add(cc.sub(cs).mul(cells)).toVar();
          // The shape proof's preparation: the cover before the places that force their weather take their say (`K_COVPRE`).
          const covPre = cov.clamp(0, 1).toVar();
          const top = float(1).add(heapTop.sub(1).mul(cells)).toVar();
          // 9. Part C (item 4b): the rain rate here, the twin's item 9: the sheet's share of the types' wetness falling evenly,
          // the cellular share (`showeryOf`) from the heaps' cores and harder from towers, by the cover, the column's depth and
          // the wetness of the level here.
          const sha = pT0.x.mul(2).sub(1).clamp(0, 1);
          const shb = pT1.x.mul(2).sub(1).clamp(0, 1);
          const shc = pT2.x.mul(2).sub(1).clamp(0, 1);
          const showerWet = w.x.mul(qT0.y).mul(sha).add(w.y.mul(qT1.y).mul(shb)).add(w.z.mul(qT2.y).mul(shc)).toVar();
          const sheetWet = wetShare.sub(showerWet);
          // The W2b fixer (part C's checker, item 1): the larger of the ramp and the rows' say (t13, t14.x), eased between levels.
          const rl = level.clamp(0, 4).toVar();
          const rk0 = floor(rl).min(3).toVar();
          const rf = rl.sub(rk0);
          const rwA = select(rk0.lessThan(0.5), t13v.x, select(rk0.lessThan(1.5), t13v.y, select(rk0.lessThan(2.5), t13v.z, t13v.w)));
          const rwB = select(rk0.lessThan(0.5), t13v.y, select(rk0.lessThan(1.5), t13v.z, select(rk0.lessThan(2.5), t13v.w, t14v.x)));
          const rwl = rwA.add(rwB.sub(rwA).mul(smN(rf)));
          const wl = max(smN(level.sub(t9v.z).mul(t9v.w)), rwl);
          const dk = top.mul(s0.y.sub(s0.x)).mul(t10v.y).clamp(0, 1);
          const ck = smN(core.sub(t5v.w).div(max(float(1).sub(t5v.w), 1e-4))).mul(float(1).add(t10v.x.mul(tower)));
          // And (item 2) at least the deck's sheet rain at the place's level (`rainEmbed`, t14.y).
          const own = sheetWet.add(showerWet.mul(ck));
          const wet = cov.mul(wl).mul(dk).mul(max(own, t14v.y.mul(deck))).toVar();
          // The one model: the place's wetness the cut reads (the twin's `K_WETP`), the rate's own wetness term.
          const wetP = wl.mul(max(wetShare, t14v.y.mul(deck))).toVar();
          // The regions, world-fixed.
          const rc = int(extra.y);
          If(rc.greaterThan(0), () => {
            const px = tx.add(0.5).mul(texel).sub(r0.x);
            const pz = tz.add(0.5).mul(texel).sub(r0.y);
            Loop({ start: int(0), end: rc, type: 'int', condition: '<', name: 'r' }, ({ r }: Any) => {
              const R = regions.element(r);
              const ddx = px.sub(R.x);
              const ddz = pz.sub(R.y);
              const dist = sqrt(ddx.mul(ddx).add(ddz.mul(ddz)));
              const k = float(1).sub(smoothstep(R.z.sub(t1v.x), R.z.add(t1v.x), dist)).toVar();
              If(k.greaterThan(0), () => {
                If(R.w.equal(float(REGION_DUST)), () => {
                  If(s0.x.lessThan(extra.x.add(t2v.x)), () => {
                    cov.assign(cov.mul(float(1).sub(k.mul(t1v.w))));
                    wet.assign(wet.mul(float(1).sub(k)));
                    wetP.assign(wetP.mul(float(1).sub(k)));
                  });
                }).Else(() => {
                  const want = max(cov, t1v.y);
                  cov.assign(cov.add(k.mul(want.sub(cov))));
                  const ws = max(wetShare, t1v.z);
                  const wantWet = max(cov.mul(ws), wet);
                  wet.assign(wet.add(k.mul(wantWet.sub(wet))));
                  wetP.assign(wetP.add(k.mul(max(ws, wetP).sub(wetP))));
                });
              });
            });
          });
          // Part C: the first slice (cover, mix, base, top), all the march reads in one picture; the second (rate, core, tower,
          // level / 4), the rain's, which the rain at the camera reads off the twin (no picture of the card holds it since the
          // shape rebuild's step 2; it stays in the graph as the twin's mirror, and nothing stores it).
          // Part C: a place's numbers eased to the empty texel's as its cover at the level comes to none, the heaps' core and tower
          // as their share does (`EMPTY_FROM`, `HEAP_FROM`), as the twin eases them.
          const keep = select(extra.y.greaterThan(0.5), float(1), min(c0.div(EMPTY_FROM), 1)).toVar();
          const hk = keep.mul(min(cells.div(HEAP_FROM), 1));
          // Part D (part B's checker, item 3): the mix channel the weights' type coordinate (`mixCodeOf`) at the place's own cuts.
          const tau = w.y.mul(0.5).add(w.z);
          out.assign(vec4(cov.clamp(0, 1), tau.mul(keep), float(0.5).add(base.mul(keep).mul(0.5).div(t6v.w)).clamp(0, 1), float(1).add(top.sub(1).mul(keep)).clamp(0, 1)));
          out2.assign(vec4(wet.clamp(0, 1), core.mul(hk), tower.mul(hk), level.sub(LEVEL_ENC_LO).div(LEVEL_ENC_SPAN).clamp(0, 1)));
          // The shape proof's preparation: the third slice (the graded cover, the per-cloud density scale over its encoding), by
          // `cloudProfile.ts`' `mapGradeOf` and `mapScaleOf` over nodes, the functions the twin's `profileTexelInto` calls over
          // numbers: the heap's apex ranked through the heap table as the heaps' rank is, its own draw its hash drawn again, the
          // types' column in the layer as the march blends it (`reach`).
          const t15v = tune.element(int(15));
          const t16v = tune.element(int(16));
          const t17v = tune.element(int(17));
          // (Step 3's part 3: a type's own column its thickness less p2.z, nought but for cumulonimbus's stand-in.)
          const reach = w.x.mul(qT0.w.sub(qT0.z)).add(w.y.mul(qT1.w.sub(qT1.z))).add(w.z.mul(qT2.w.sub(qT2.z))).div(max(max(qT0.w, qT1.w), max(qT2.w, 1)));
          const pin: ProfileMapIn<Any> = {
            heapRank: pRank,
            sheetRank: pSheet,
            cut: float(1).sub(c3),
            heapBand: pBand,
            sheetBand: pSheetBand,
            cells,
            coverPre: covPre,
            cover: cov.clamp(0, 1),
            rankA: lutN(LUT_HEAP, pApex).mul(1 - 2 * RANK_END).add(RANK_END),
            unitA: unitN(pcgN(pHash.bitXor(uint(PROFILE_SPREAD_SALT)))),
            seam: pSeam,
            group: U3,
            top: float(1).add(top.sub(1).mul(keep)).clamp(0, 1),
            reach,
            span: s0.y.sub(s0.x),
            wet: wet.clamp(0, 1),
            keep,
          };
          const plook: ProfileMapLook<Any> = { gradeReach: t15v.x, gradePower: t15v.y, smallScale: t15v.z, sizePower: t15v.w, tallInv: t16v.x, tallLeast: t16v.y, tallMost: t16v.z, cloudSpread: t16v.w, sheetSpread: t17v.x, rainDensity: t17v.y };
          // The one model: a high layer's third slice the profile's (ours draws it); every other layer's the cut's four (the local
          // cover with the group's say by "Groups gather the cover" (t17.z), the rank, the wetness, the towers' soft spot: the role
          // swap's `cutPlaceOf`, the twin's `cutTexelInto`). One branch a layer.
          If(s6.w.greaterThan(0.5), () => {
            const grade = mapGradeOf(MAP_NODE, pin, plook);
            const pscale = mapScaleOf(MAP_NODE, pin, plook);
            out3.assign(vec4(grade, pscale.div(PROFILE_SCALE_ENC).clamp(0, 1), 0, 0));
          }).Else(() => {
            const cp = cutPlaceOf(MAP_NODE, c2, c3, cov.clamp(0, 1), covPre, pSheet, pRank, cells, towerSoft.mul(hk).mul(cells.clamp(0, 1)), t17v.z, {} as CutPlace<Any>);
            out3.assign(vec4(cp.cover, cp.rank, wetP.clamp(0, 1).mul(keep), cp.tower));
          });
        });
      });
      // Step 3's part 3: in a storm layer (s6.w the storm mark, minus one) the cut's cover the larger of its own and a storm core's least
      // allowance ("Storm core fill" times the storm slice's core weight at the place the sampler shows the texel at, one tap of the slice
      // this frame's storm compute wrote first), an empty texel's too: the twin's `evalTexel` and `cutTexelInto` (`stormLeastKept`).
      // Part 4: the tap reads the layer's life page (its w the core weight, page one's very number), and the place's wetness is the larger
      // of its own and k times the storm's rain phase (its z), so every reader of the wetness (the view samples, each light step, Raining's
      // strength, the cloud over a point) takes the storm's rain where it reads it already: the twin's `slicesInto` and the rain's `addTexel`.
      If(s6.w.lessThan(-0.5), () => {
        const sx = tx.add(0.5).mul(r4.z).sub(r0.x);
        const sz = tz.add(0.5).mul(r4.z).sub(r0.y);
        const so = off.element(l);
        const sk = stormS.sample(vec2(sx, sz).add(so.zw).div(CLOUD_MAP_RINGS.far.span).add(0.5)).depth(l.add(STORM_LIFE_PAGE0)).level(0);
        // (Parts 5 and 6: the life page's w is the least allowance itself, the fill applied by the slice, the ring and the base in it.)
        out3.assign(vec4(max(out3.x, sk.w), out3.y, max(out3.z, sk.z), out3.w));
      });
      return [out, out2, out3];
    };
  }

  /**
   * The frame's numbers from the run's typed arrays into the uniforms' vectors (field by field: a vector's `set` hands its
   * numbers across a call the compiler may leave out). Allocates nothing.
   */
  write(src: CloudMapSource): void {
    // Read off the run's record (a double handed across a call the compiler leaves out is a number made).
    const stack = src.stackF;
    const types = src.typesF;
    const plan = src.planF;
    const bands = src.bandsF;
    const tune = src.tuneF;
    const regions = src.mf.regions;
    const frame = src.frameF;
    copyInto(this.stackV, stack, CLOUD_STACK_FLOATS);
    copyInto(this.typesV, types, CLOUD_TYPE_FLOATS);
    copyInto(this.planV, plan, PLAN_FLOATS);
    // The clouds' consolidation, C2.3: each band's reach into its spare lane, from the layers' reaches the march's writer kept this
    // frame (the march's start read the band and the reaches and worked it a pixel before).
    const rch = BAND_REACH.rch;
    if (rch !== null) bandReachInto(bands, rch);
    copyInto(this.bandsV, bands, CLOUD_BAND_FLOATS);
    copyInto(this.tuneV, tune, MAP_TUNE_FLOATS);
    copyInto(this.regionsV, regions, CLOUD_REGION_MAX * 4);
    // Pass 3, W2b part B: the rank tables, whenever one was written (the heap table rebuilt for its dials): each vec4 two
    // tables' entries k and k + 1 (the static and the living octave's, then from 65 the two octaves' and the heaps'), each
    // array's 65th their lows and highs.
    if (this.tablesAt !== MAP_LUT_STATE.version) {
      this.tablesAt = MAP_LUT_STATE.version;
      const T = MAP_LUTS;
      // Part D: a third array, the sheet's table and an empty spare (its lanes nought; nothing reads them).
      for (let half = 0; half < TABLE_HALVES; half++) {
        const a = (half * 2) * LUT_FLOATS;
        const b = (half * 2 + 1) * LUT_FLOATS;
        const bOn = half * 2 + 1 < LUT_COUNT ? 1 : 0;
        for (let k = 0; k < LUT_N; k++) {
          const v = this.tablesV[half * (LUT_N + 1) + k];
          v.x = T[a + 2 + k];
          v.y = T[a + 3 + k];
          v.z = bOn > 0 ? T[b + 2 + k] : 0;
          v.w = bOn > 0 ? T[b + 3 + k] : 0;
        }
        const e = this.tablesV[half * (LUT_N + 1) + LUT_N];
        e.x = T[a];
        e.y = T[a + 1];
        e.z = bOn > 0 ? T[b] : 0;
        e.w = bOn > 0 ? T[b + 1] : 1;
      }
    }
    // Part D: the ground's grid copied to its picture at every new grid.
    const G = CLOUD_GROUND;
    if (this.groundAt !== G.version) {
      this.groundAt = G.version;
      this.groundTex.needsUpdate = true;
    }
    // Pass 3, wave 2 (maker B): the face's offsets into the wrapped rings (`faceOffsetOf`: the camera past its centre corner
    // plus where the ring keeps that corner, less half the ring), each under a ring's span, so nothing far reaches the card.
    // Written out here (a number handed back from a helper the compiler leaves out is a number made a frame).
    const RF = RING_VEC4 * 4;
    for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
      const v = this.offV[l];
      const on = l * 2 * RF;
      const of = (l * 2 + 1) * RF;
      v.x = plan[on] + (plan[on + 20] - HALF_N) * TEXEL_N;
      v.y = plan[on + 1] + (plan[on + 21] - HALF_N) * TEXEL_N;
      v.z = plan[of] + (plan[of + 20] - HALF_F) * TEXEL_F;
      v.w = plan[of + 1] + (plan[of + 21] - HALF_F) * TEXEL_F;
    }
    const f = this.frameV;
    f.x = frame[0];
    f.y = frame[1];
    f.z = frame[2];
    f.w = frame[3];
    const e = this.extraV;
    e.x = src.groundY;
    e.y = src.mf.regionCount;
    e.z = src.count;
    // Step 3's part 3: the storm slice's numbers (`stormSliceFrameInto`'s, this frame's).
    copyInto(this.stormV, STORM_SLICE_U, STORM_SLICE_VEC4 * 4);
    // The empty-air jump: the numbers the bound reads, as the march's writers wrote them this frame (the march's frame runs before the
    // map's dispatch): each layer's storm rise (the warp's offset's lane, `writeOffsets`) and the most cumulonimbus mark of its types (the
    // cut's curves' w, `writeRecipeFrame`), then "Bases from the map", "Towers raise", the map's tower gain, the base channel's scale,
    // the growth over the tops and the anvil's reach.
    const V = CLOUD_LAYER_VEC4 * 4;
    const rc = RECIPE_U.rc;
    // (Cumulonimbus's own curve, a storm core's, `RECIPE_U.cb[0]`: a column that may have no top by it too.)
    const cb0 = RECIPE_U.cb[0];
    for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
      const v = this.jumpV[l];
      v.x = STORM_LAYERS[l * STORM_LAYER_FLOATS + 2];
      const ta = stack[l * V + 4] | 0;
      const tb = stack[l * V + 5] | 0;
      const tc = stack[l * V + 6] | 0;
      let cb = 0;
      let open = jumpCurveOpen(cb0.x, cb0.y) ? 1 : 0;
      if (ta >= 0 && ta < rc.length) {
        if (rc[ta].w > cb) cb = rc[ta].w;
        if (jumpCurveOpen(rc[ta].x, rc[ta].y)) open = 1;
      }
      if (tb >= 0 && tb < rc.length) {
        if (rc[tb].w > cb) cb = rc[tb].w;
        if (jumpCurveOpen(rc[tb].x, rc[tb].y)) open = 1;
      }
      if (tc >= 0 && tc < rc.length) {
        if (rc[tc].w > cb) cb = rc[tc].w;
        if (jumpCurveOpen(rc[tc].x, rc[tc].y)) open = 1;
      }
      v.y = cb;
      v.z = open;
      v.w = 0;
    }
    const g0 = this.jumpV[CLOUD_LAYER_MAX];
    g0.x = RECIPE_TUNE.baseFromMap;
    g0.y = RECIPE_TUNE.towersRaise;
    g0.z = CLOUD_MAP_TUNE.towerGain;
    g0.w = CLOUD_FEED.baseScale;
    const g1 = this.jumpV[CLOUD_LAYER_MAX + 1];
    // (On 2b the growth over the tops is 1 always: `growOverTops` went with the growth over clear map it fed and the density's count of
    // the cover over the tops, so a high layer's cover counts within its column alone and its bound is that column.)
    g1.x = 1;
    g1.y = CLOUD_LOOK.anvilReach;
    g1.z = 0;
    g1.w = 0;
  }

  /**
   * Step 3's part 3: the storm table's window rows written into its buffer on the card (each storm layer's: the rows of cells its window
   * spans, whole rows of the table's layout, one or two ranges where the window wraps), straight into three's buffer once three has made
   * it (as the bones' pool writes its ranges: an attribute's version would upload all 1.6 MB), the whole table at three's own first upload
   * before that. Allocates nothing.
   */
  private uploadStorms(renderer: Any): void {
    const backend = renderer.backend;
    // (A stand-in renderer with no card, the allocation suites', takes nothing.)
    if (!backend) return;
    const buf = backend.get(this.stormTable).buffer;
    if (!buf) {
      this.stormTable.needsUpdate = true;
      return;
    }
    const queue = backend.device.queue;
    const N = STORM_CELLS_MOST;
    const row = N * STORM_SLOTS * STORM_SLOT_FLOATS;
    const S = STORM_STATE;
    for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
      if (!(STORM_SLICE_U[l * STORM_SLICE_LAYER_FLOATS + STORM_SLICE_ON] > 0.5)) continue;
      const half = S.half[l];
      const rows = Math.min(N, 2 * half + 1);
      let s0 = (S.midZ[l] - half) % N;
      if (s0 < 0) s0 += N;
      const page = l * N * row;
      const first = Math.min(rows, N - s0);
      queue.writeBuffer(buf, (page + s0 * row) * 4, STORM_TABLE, page + s0 * row, first * row);
      if (rows > first) queue.writeBuffer(buf, page * 4, STORM_TABLE, page, (rows - first) * row);
    }
  }

  /**
   * Both rings rewritten (the run's `frame` calls it once the numbers are written): whole (`full`), or one part of each
   * (pass 3, wave 2, maker B: every `CLOUD_MAP_PARTS.near`-th row of the near ring and `far`-th of the far from the turn,
   * the turn moved on after).
   */
  compute(renderer: Any, fullAsked: boolean, storms = false): void {
    const timing = this.timing;
    const part = this.timePart;
    if (timing) this.timer ??= new GPUTimer(renderer);
    // The empty-air jump: its computes beside the rings (the slots' reset, the rings and the slice gathering, the bound) wherever a way
    // could take the skip now (`jumpGathers`: the flight flip of 4 December, so with no way at the skip, on foot or in a ship, the map's
    // computes are the build before the jump's; P2 on foot gathers on foot while the skip is asked there), and the rings written whole on
    // the first dispatch that gathers after one that did not, so every slot holds its rows.
    const jump = jumpGathers();
    // Step 6b: at boarding the rings gathered in their parts over a whole turn of them (`JUMP_SPREAD`), the march jumping from its end.
    const full = jumpGatherBefore(this.gather, jump, fullAsked, CLOUD_MAP_PARTS.far);
    // The parts' turn into the uniform (a small whole number, never boxed) before the dispatch reads it.
    this.extraV.w = this.turn;
    // Step 3's part 3: where a storm layer stands, the storm slice beside the rings (its table's window uploaded first); a fair sky
    // dispatches the rings alone.
    if (storms) {
      this.uploadStorms(renderer);
      this.stormDispatches++;
    }
    const both = jump ? (storms ? (full ? this.withStormJ : this.withStormPartsJ) : full ? this.bothJ : this.bothPartsJ) : storms ? (full ? this.withStorm : this.withStormParts) : full ? this.both : this.bothParts;
    // Clouds step A, P2's map gate (debugging's alone): with a probe asked for (`{ mapProbe }`), 2b's plain computes first at the same numbers,
    // read back, then the twins as the frame dispatches them, read back and held to them (`probeBefore`, `probeAfter`). With none, nothing.
    const probed = this.ringProbe !== null && this.probeBefore(renderer, jump, full, fullAsked, storms);
    if (part === 0 || jump) {
      // Both rings in one compute pass, one submission (two calls were two submissions with the card idle between them). (With the
      // jump on, the console's split timings are not taken: its reset and its bound must stand round the rings in the one pass.)
      if (timing) this.timer.begin();
      renderer.compute(both);
      if (timing) this.spans.push(this.timer.end());
      if (probed) this.probeAfter(renderer);
    } else if (part === 3) {
      // The console's storm timing: the slice in a pass of its own, timed alone, then the rings in one pass.
      if (storms) {
        if (timing) this.timer.begin();
        renderer.compute(full ? this.stormNode : this.stormPartNode);
        if (timing) this.spans.push(this.timer.end());
      }
      renderer.compute(full ? this.both : this.bothParts);
    } else {
      // The console's split timing: each ring in a pass of its own.
      const rings = full ? this.both : this.bothParts;
      if (storms) renderer.compute(full ? this.stormNode : this.stormPartNode);
      if (timing && part === 1) this.timer.begin();
      renderer.compute(rings[0]);
      if (timing && part === 1) this.spans.push(this.timer.end());
      if (timing && part === 2) this.timer.begin();
      renderer.compute(rings[1]);
      if (timing && part === 2) this.spans.push(this.timer.end());
    }
    if (full) this.fullDispatches++;
    else {
      this.partDispatches++;
      this.turn = this.turn + 1 < CLOUD_MAP_PARTS.far ? this.turn + 1 : 0;
    }
    this.dispatches++;
    // The march jumps only once the slots hold the rings as they stand (from this dispatch on, with the switch on): after a whole write,
    // or (step 6b) the last of a whole turn of parts gathered since the first that gathered.
    JUMP_STATE.valid = jumpGatherAfter(this.gather, jump, full);
    if (jump) {
      JUMP_STATE.dispatches++;
      if (full) JUMP_STATE.wholes++;
    }
  }

  /**
   * Clouds step A, P2's map gate (debugging's alone, `__debug.clouds({ mapProbe })`): a probe over the next dispatches that gather, at most
   * `most` of them, let go once it has seen a whole dispatch and every part turn; its answer (`probeAnswer`) when its last reads are held. The
   * console asks the first dispatch whole. Refused while the console times the map (its timer stands round the twins' pass alone).
   */
  startRingProbe(most: number): Promise<Record<string, unknown>> {
    if (this.ringProbe !== null) return this.ringProbe.answer;
    if (this.timing) return Promise.resolve({ mapProbe: 'refused', why: 'the map is being timed: ask again when its timing is done' });
    let resolve: (v: Record<string, unknown>) => void = () => undefined;
    const answer = new Promise<Record<string, unknown>>((r) => {
      resolve = r;
    });
    this.ringProbe = { S: newProbeState(most), cur: null, pending: [], poison: new Map(), answer, resolve };
    return answer;
  }

  /** The probe let go (it has seen enough, or the console's wait ran out): its comparisons awaited, then its answer. Null with none standing. */
  endRingProbe(why: string): Promise<Record<string, unknown>> | null {
    const P = this.ringProbe;
    if (P === null) return null;
    this.ringProbe = null;
    // (No dispatch is left between its halves: both run within one `compute`. Each comparison catches its own failure.)
    void Promise.all(P.pending).then(() => P.resolve(probeAnswer(P.S, why, CLOUD_MAP_PARTS.far)));
    return P.answer;
  }

  /**
   * The probe's first half at a dispatch, before the twins run. Where the map does not gather, nothing (the dispatch counted as not
   * gathering). Else the layers and rows these computes write, found by the card's own tests over this frame's uniforms (`probeLayersOf`,
   * `probeRowsInto`); every page they write laid with 2b's poison in those rows; 2b's plain computes dispatched at the same numbers (the list
   * 2b's frame dispatches for the same whole or part and the same storms); every page read back; the same rows laid with the twins' poison.
   * True where it ran (the twins then run as the frame dispatches them, and `probeAfter`).
   */
  private probeBefore(renderer: Any, jump: boolean, full: boolean, fullAsked: boolean, storms: boolean): boolean {
    const P = this.ringProbe as RingProbeRun;
    if (!jump) {
      P.S.skipped++;
      return false;
    }
    const backend = renderer.backend;
    const NN = CLOUD_MAP_RINGS.near.size;
    const NF = CLOUD_MAP_RINGS.far.size;
    const ringFlags: number[] = [];
    const stormFlags: number[] = [];
    for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
      ringFlags.push(this.stackV[l * CLOUD_LAYER_VEC4 + 1].w);
      stormFlags.push(this.stormV[l * 2 + 1].z);
    }
    const layers = probeLayersOf(this.extraV.z, ringFlags);
    const stormLayers = storms ? probeLayersOf(this.extraV.z, stormFlags) : [];
    const nearRows = new Uint8Array(NN);
    const farRows = new Uint8Array(NF);
    const nearN = probeRowsInto(nearRows, full, this.turn, CLOUD_MAP_PARTS.near);
    const farN = probeRowsInto(farRows, full, this.turn, CLOUD_MAP_PARTS.far);
    const reads: ProbeRead[] = [];
    const add = (ring: ProbeRing, slice: ProbeSlice, tex: StorageArrayTexture, layer: number, page: number, n: number, bpt: number, rows: Uint8Array, rowsN: number): void => {
      reads.push({ ring, slice, target: tex.name, layer, page, n, bpt, tex, rows, rowsN, a: null, b: null });
    };
    for (const l of layers) {
      add('near', 'first', this.near, l, l, NN, 4, nearRows, nearN);
      add('near', 'third', this.near3, l, l, NN, 4, nearRows, nearN);
      add('far', 'first', this.far, l, l, NF, 4, farRows, farN);
      add('far', 'third', this.far3, l, l, NF, 4, farRows, farN);
    }
    for (const l of stormLayers) {
      add('far', 'storm one', this.storm, l, l * 2, NF, 8, farRows, farN);
      add('far', 'storm two', this.storm, l, l * 2 + 1, NF, 8, farRows, farN);
      add('far', 'storm life', this.storm, l, STORM_LIFE_PAGE0 + l, NF, 8, farRows, farN);
    }
    const d: ProbeDispatch = { dispatch: P.S.probed, full, fullAsked, turn: this.turn, storms, layers, stormLayers, nearRows: nearN, farRows: farN, reads: reads.length };
    // Every page's picture on the card, in the format its bytes are counted by; else nothing is laid and the probe is let go.
    for (const r of reads) {
      const g = backend?.get?.(r.tex);
      const want = r.bpt === 4 ? 'rgba8unorm' : 'rgba16float';
      const fmt = g?.textureDescriptorGPU?.format;
      if (!g?.texture || fmt !== want || !backend?.device?.queue) {
        P.S.errors.push(`${r.target} page ${r.page}: ${!g?.texture ? 'no picture on the card yet' : fmt !== want ? `format ${fmt}, not ${want}` : 'no queue'}`);
        d.error = 'refused';
        P.S.dispatches.push(d);
        this.endRingProbe('refused');
        return false;
      }
    }
    this.probePoison(backend, reads, 'a');
    renderer.compute(storms ? (full ? this.withStorm : this.withStormParts) : full ? this.both : this.bothParts);
    for (const r of reads) r.a = this.probeRead(backend, r);
    this.probePoison(backend, reads, 'b');
    P.cur = { d, reads };
    return true;
  }

  /**
   * The probe's second half, the twins dispatched: every page read back again, held to 2b's once both reads land (`probeSettle`), and the
   * probe let go once it has seen enough (`probeEnough`).
   */
  private probeAfter(renderer: Any): void {
    const P = this.ringProbe as RingProbeRun;
    const cur = P.cur;
    P.cur = null;
    if (cur === null) return;
    for (const r of cur.reads) r.b = this.probeRead(renderer.backend, r);
    const S = P.S;
    S.probed++;
    if (cur.d.full) S.wholes++;
    else S.turns |= 1 << cur.d.turn;
    P.pending.push(this.probeSettle(P, cur.d, cur.reads));
    if (probeEnough(S, CLOUD_MAP_PARTS.far)) this.endRingProbe('done');
  }

  /** A page read back whole (three's copy encodes and submits at once, before its first wait: the read stands in the queue's order). */
  private probeRead(backend: Any, r: ProbeRead): Promise<Uint8Array> {
    const bytes = r.n * r.n * r.bpt;
    const p = backend.copyTextureToBuffer(r.tex, 0, 0, r.n, r.n, r.page) as Promise<ArrayBufferView>;
    const late = new Promise<never>((_, no) => setTimeout(() => no(new Error(`${r.target} page ${r.page}: the read-back did not answer in 20 s`)), 20000));
    return Promise.race([p, late]).then((raw) => new Uint8Array(raw.buffer, raw.byteOffset, bytes));
  }

  /** Every page's rows this dispatch writes laid with one poison, straight into the card's picture through the queue (in its order). */
  private probePoison(backend: Any, reads: ProbeRead[], which: 'a' | 'b'): void {
    const P = this.ringProbe as RingProbeRun;
    const q = backend.device.queue;
    for (const r of reads) {
      const key = `${r.n}|${r.bpt}|${which}`;
      let src = P.poison.get(key);
      if (!src) {
        src = probePoisonFill(new Uint8Array(r.n * r.n * r.bpt), r.bpt, which);
        P.poison.set(key, src);
      }
      const texture = backend.get(r.tex).texture;
      const bytesPerRow = r.n * r.bpt;
      if (r.rowsN === r.n) q.writeTexture({ texture, mipLevel: 0, origin: { x: 0, y: 0, z: r.page } }, src, { offset: 0, bytesPerRow, rowsPerImage: r.n }, { width: r.n, height: r.n, depthOrArrayLayers: 1 });
      else for (let j = 0; j < r.n; j++) if (r.rows[j] === 1) q.writeTexture({ texture, mipLevel: 0, origin: { x: 0, y: j, z: r.page } }, src, { offset: 0, bytesPerRow, rowsPerImage: 1 }, { width: r.n, height: 1, depthOrArrayLayers: 1 });
    }
  }

  /** A dispatch's reads held two by two once all have landed (`probeCompare`), into the probe's tallies; a read that failed is said. */
  private async probeSettle(P: RingProbeRun, d: ProbeDispatch, reads: ProbeRead[]): Promise<void> {
    const got = await Promise.allSettled(reads.flatMap((r) => [r.a as Promise<Uint8Array>, r.b as Promise<Uint8Array>]));
    for (let k = 0; k < reads.length; k++) {
      const r = reads[k];
      const a = got[k * 2];
      const b = got[k * 2 + 1];
      r.a = null;
      r.b = null;
      try {
        if (a.status !== 'fulfilled') throw a.reason;
        if (b.status !== 'fulfilled') throw b.reason;
        const c = probeCompare(a.value, b.value, r.n, r.bpt, r.rows, probePoisonTexel(r.bpt, 'a'), probePoisonTexel(r.bpt, 'b'));
        probeTallyInto(P.S.tallies, r, r.rows, d.full, d.dispatch, d.turn, c);
      } catch (e) {
        d.error = String((e as Error)?.message ?? e);
        P.S.errors.push(`dispatch ${d.dispatch}, ${r.ring} ${r.slice} layer ${r.layer}: ${d.error}`);
      }
    }
    P.S.dispatches.push(d);
  }

  /** Timing (`time`): three's own timer round both computes, each frame's span kept until read. Off, nothing of it is made. */
  private timing = false;
  /** Which passes a span covers: 0 both, 1 the near ring's, 2 the far ring's. */
  timePart = 0;
  private timer: Any = null;
  private spans: Promise<number | { delta: number } | null>[] = [];

  /**
   * The map's card time over `frames` frames by three's timer spans (`GPUTimer`: from the first compute pass's start to the
   * last's end, each frame): the median, the 95th and the most, in milliseconds. Asynchronous; the console's.
   */
  async time(frames: number): Promise<{ frames: number; read: number; medianMs: number; p95Ms: number; mostMs: number } | { none: string }> {
    this.spans = [];
    this.timing = true;
    const t0 = performance.now();
    while (this.spans.length < frames && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 50));
    this.timing = false;
    const got = await Promise.race([Promise.all(this.spans), new Promise<null>((r) => setTimeout(() => r(null), 15000))]);
    this.spans = [];
    if (!got) return { none: 'the timer did not answer in time' };
    const ms = got.map((a) => timerMs(a)).filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
    if (!ms.length) return { none: 'no span read (no timestamp queries on this device?)' };
    const at = (q: number): number => ms[Math.min(ms.length - 1, Math.floor(q * ms.length))];
    return { frames, read: ms.length, medianMs: Number(at(0.5).toFixed(4)), p95Ms: Number(at(0.95).toFixed(4)), mostMs: Number(ms[ms.length - 1].toFixed(4)) };
  }

  /** Pass 3, W2b part B: how long the four computes took to compile behind the screen (ms; the console's report). */
  warmMs = 0;

  /** Both computes compiled, behind the loading screen. */
  async warm(renderer: Any): Promise<void> {
    if (this.warmed) return;
    const t0 = performance.now();
    // Pass 3, wave 2 (maker B): the parts' computes with the whole rings' (four compute pipelines, none built in play). Step 3's part 3:
    // and the storm slice's two with them (warmed with the map's, so a storm day builds nothing in play).
    // The empty-air jump: the gathering variants of all six, the slots' two resets and the bound, with them (none built in play).
    // (The clouds' consolidation, C1.1: marked for the census as `fx.gpu.clouds.map` (not named: a name would enter the program's text); a failed one stands the clouds down.)
    markCloudComputes([this.nearNode, this.farNode, this.nearPartNode, this.farPartNode, this.stormNode, this.stormPartNode, ...this.withStormJ, ...this.withStormPartsJ], 'map');
    await renderer.compileComputeAsync([this.nearNode, this.farNode, this.nearPartNode, this.farPartNode, this.stormNode, this.stormPartNode, ...this.withStormJ, ...this.withStormPartsJ]);
    censusNow(renderer);
    this.warmMs = performance.now() - t0;
    this.warmed = true;
  }

  /**
   * One layer's ring read back as stored (RGBA8), asynchronously (never in a frame); `slice` 2 its third (the shape proof's
   * preparation: the graded cover and the per-cloud scale; the twin's numbering: no picture holds the second).
   */
  async readBack(renderer: Any, layer: number, ring: 0 | 1, slice: 0 | 2 = 0): Promise<Uint8Array> {
    const t = slice === 2 ? (ring === 0 ? this.near3 : this.far3) : ring === 0 ? this.near : this.far;
    const N = ring === 0 ? CLOUD_MAP_RINGS.near.size : CLOUD_MAP_RINGS.far.size;
    // Raced against ten seconds: a lost device never answers, and the console must not wait for ever.
    const raw = await Promise.race([renderer.backend.copyTextureToBuffer(t, 0, 0, N, N, layer), new Promise<never>((_, no) => setTimeout(() => no(new Error('the read-back did not answer in 10 s')), 10000))]);
    return new Uint8Array(raw.buffer, raw.byteOffset, N * N * 4).slice();
  }

  /**
   * Step 3's part 3: one layer's storm slice page read back (its first page, half floats decoded), asynchronously (never in a frame): the
   * check's read against the twin. Four numbers a texel, the storage's own order (wrapped as the far ring is).
   */
  async readBackStorm(renderer: Any, layer: number, life: boolean | 'two' = false): Promise<Float32Array> {
    const N = CLOUD_MAP_RINGS.far.size;
    // (Part 4: `life` true reads the layer's life page; part 5, 'two' its second page. The lean round: row 24a's item 7's 'gate', its
    // gate page, is out on this branch with the gate.)
    const page = life === 'two' ? layer * 2 + 1 : life ? STORM_LIFE_PAGE0 + layer : layer * 2;
    const raw = await Promise.race([renderer.backend.copyTextureToBuffer(this.storm, 0, 0, N, N, page), new Promise<never>((_, no) => setTimeout(() => no(new Error('the read-back did not answer in 10 s')), 10000))]);
    const h = new Uint16Array(raw.buffer, raw.byteOffset, N * N * 4);
    const out = new Float32Array(N * N * 4);
    for (let i = 0; i < out.length; i++) out[i] = THREE.DataUtils.fromHalfFloat(h[i]);
    return out;
  }

  dispose(): void {
    this.near.dispose();
    this.far.dispose();
    this.near3.dispose();
    this.far3.dispose();
    this.storm.dispose();
  }
}

/** Clouds step A, P2's map gate: one page a probe reads at a dispatch (its picture, the rows written, its two reads while they stand). */
export interface ProbeRead extends ProbeTarget {
  tex: StorageArrayTexture;
  rows: Uint8Array;
  rowsN: number;
  a: Promise<Uint8Array> | null;
  b: Promise<Uint8Array> | null;
}

/** A probe on the card: its record, the dispatch between its two halves, the comparisons awaited, the poisons laid, its answer. */
export interface RingProbeRun {
  S: ProbeState;
  cur: { d: ProbeDispatch; reads: ProbeRead[] } | null;
  pending: Promise<void>[];
  poison: Map<string, Uint8Array>;
  answer: Promise<Record<string, unknown>>;
  resolve: (v: Record<string, unknown>) => void;
}

/** What the map's upload reads each frame: the run's kept arrays and numbers (`cloudRun.ts`'s `CloudRun`). */
export interface CloudMapSource {
  readonly stackF: Float32Array;
  readonly typesF: Float32Array;
  readonly planF: Float64Array;
  readonly bandsF: Float32Array;
  readonly tuneF: Float32Array;
  readonly frameF: Float32Array;
  readonly mf: { readonly regions: Float64Array; readonly regionCount: number };
  readonly groundY: number;
  readonly count: number;
  /** Pass 3, W2b part D: the camera's place in the world (game x, z), the face's read of the ground's grid. */
  readonly camX: number;
  readonly camZ: number;
}

/** Pass 3, W2b part D: the weights from the map's type coordinate (`cloudLayers.ts`' `mixDecodeInto`, line for line). */
export function mixDecodeN(tau: Any): Any {
  const t = float(tau).clamp(0, 1);
  const lo = select(t.lessThanEqual(0.5), float(1).sub(t.mul(2)), float(0));
  const hi = select(t.greaterThan(0.5), t.mul(2).sub(1), float(0));
  return vec3(lo, float(1).sub(lo).sub(hi), hi);
}

/** The mix's weights on the card (`mixWeights`): count, the cuts, their half width, the mix value. */
export function weightsN(count: Any, cut0: Any, cut1: Any, soft: Any, m: Any): Any {
  const s = max(soft, 1e-4);
  const a = m.sub(cut0.sub(s)).div(s.mul(2)).clamp(0, 1);
  const w1 = a.mul(a).mul(float(3).sub(a.mul(2)));
  const b = m.sub(cut1.sub(s)).div(s.mul(2)).clamp(0, 1);
  const w2 = b.mul(b).mul(float(3).sub(b.mul(2)));
  const two = vec3(float(1).sub(w1), w1, 0);
  const three = vec3(float(1).sub(w1), w1.sub(w2), w2);
  // One type alone, two, or three (`count` a float on the card: 1, 2 or 3).
  return mix(mix(vec3(1, 0, 0), two, step(1.5, count)), three, step(2.5, count));
}

function copyInto(v: THREE.Vector4[], a: Float32Array | Float64Array, n: number): void {
  const k = n >> 2;
  for (let i = 0; i < k; i++) {
    const x = v[i];
    x.x = a[i * 4];
    x.y = a[i * 4 + 1];
    x.z = a[i * 4 + 2];
    x.w = a[i * 4 + 3];
  }
}

let made: CloudMapGpu | null = null;
/** The session's map on the card, made the first time it is asked for (on WebGPU alone). */
export function cloudMapGpu(): CloudMapGpu {
  made ??= new CloudMapGpu();
  return made;
}
