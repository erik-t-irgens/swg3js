// His noise on the card and the cut's numbers (pass 3's shape rebuild, the one model of 3 December; after the method of the 2016
// Stingray clouds plugin and post): his noise set baked by our own compute, and the numbers the march's cut reads each frame. The
// maths is `cloudRecipe.ts`' (pure), handed three's shading language here, so the bake's graphs are those very functions; the
// node tests run them with numbers.
//
// The noise set is made with the clouds' own graphs (`cloudMarch.ts`' build) and baked behind the loading screen at start
// (`RecipeNoise.bakeAll`, the warm-up's), its computes compiled off the frame first; where no screen can stand (the clouds turned
// on in play) a slice a frame, the clouds drawn once it is whole. A moved dilation bakes the shape volume again behind the screen.
// (His weather map, its compute and its five dials went with the one model: the map gives the cover, the type and the wetness
// per place.) Nothing here is loaded on the WebGL path.

import * as THREE from 'three';
import { Storage3DTexture, StorageTexture } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { pcg3Node } from './cloudNoise.ts';
import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_TYPE_COUNT } from './cloudLayers.ts';
import { CLOUD_MAP_TUNE } from './cloudMap.ts';
import { CLOUD_FEED } from './cloudTune.ts';
import { markCloudComputes } from '../../core/gpu/bindingCensus.ts';
// Step 2's part A: the clouds' one scale, folded into the cut's tiles and metres (`writeRecipeFrame`).
import { CLOUD_SCALE } from './cloudScale.ts';
import { CB_TYPE, STORM_LAYERS, STORM_TUNE, TOWERING_TYPE } from './cloudStorm.ts';
import { CLOUD_TYPE_TUNE } from './cloudLayers.ts';
// Step 2's part B: each low type's sheet by situation (the per-layer and per-type lanes, the curves, the anvil).
import { LAYER_FLOATS, SHEETS, SHEET_KEY_COUNT, SHEET_LAYER, SHEET_OF_TYPE, SHEET_STORM, SHEET_STRENGTH, SHEET_TUNE, SHEET_VALUE, SIT_DYING, SIT_GROWING, SIT_RAINING, SITUATION_COUNT, SK } from './cloudSheets.ts';
import { RECIPE_CUT_N, RECIPE_FRAME_FLOATS, RECIPE_LAYER_FLOATS, RECIPE_SIZES, RECIPE_SPEC, RECIPE_TUNE, RECIPE_TYPE_VALUE, curlTexelOf, detailTexelOf, gradientOf, recipeCurvesInto, recipeCutRowInto, recipeFrameInto, shapeTexelOf, worleyF1Of, type NoiseKit, type NoiseOps } from './cloudRecipe.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, Loop, clamp, float, floor, instanceIndex, int, ivec2, ivec3, max, min, mix, pow, renderGroup, smoothstep, storageTexture3D, textureStore, uint, uniform, vec3, vec4 } = TSL as Any;

// ---------------------------------------------------------------- the noise's operations in three's shading language

/** The noise's operations over nodes (the bake's graphs are `cloudRecipe.ts`' functions handed these). */
export const NOISE_NODE: NoiseOps<Any> = {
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
  keep: (a) => a.toVar(),
  salt: (v) => uint(v >>> 0),
  hash3: (x, y, z, s) => {
    const h = pcg3Node(uint(int(x)).add(s), uint(int(y)), uint(int(z))).toVar();
    return [h.x, h.y, h.z];
  },
  least27: (f) => {
    const best = float(8).toVar();
    Loop(27, ({ i }: Any) => {
      const ox = float(i.mod(3)).sub(1);
      const oy = float(i.div(3).mod(3)).sub(1);
      const oz = float(i.div(9)).sub(1);
      best.assign(min(best, f(ox, oy, oz)));
    });
    return best;
  },
};

/** Worley's F1 and Perlin's gradient noise as functions of the program (each call one call), made at the first bake's build. */
let KIT: NoiseKit<Any> | null = null;
function kitNode(): NoiseKit<Any> {
  if (KIT) return KIT;
  const worleyFn = Fn(([p, cells, salt]: Any[]) => worleyF1Of(NOISE_NODE, p.x, p.y, p.z, cells, salt)).setLayout({ name: 'swgRecipeWorley', type: 'float', inputs: [{ name: 'p', type: 'vec3' }, { name: 'cells', type: 'float' }, { name: 'salt', type: 'uint' }] });
  const gradientFn = Fn(([p, pxy, pz, salt]: Any[]) => gradientOf(NOISE_NODE, p.x, p.y, p.z, pxy, pz, salt)).setLayout({ name: 'swgRecipeGradient', type: 'float', inputs: [{ name: 'p', type: 'vec3' }, { name: 'pxy', type: 'float' }, { name: 'pz', type: 'float' }, { name: 'salt', type: 'uint' }] });
  KIT = {
    o: NOISE_NODE,
    worley: (x, y, z, cells, salt) => worleyFn(vec3(x, y, z), cells, salt),
    gradient: (x, y, z, pxy, pz, salt) => gradientFn(vec3(x, y, z), pxy, pz, salt),
  };
  return KIT;
}

// ---------------------------------------------------------------- the computes

/** The shape volume's compute for one slab (`slab.x` its first depth), one invocation a texel, the dilation `dil.x`. */
function shapeBake(out: Storage3DTexture, slab: Any, dil: Any): Any {
  const N = RECIPE_SIZES.shape;
  const per = N / RECIPE_SPEC.slabs;
  const K = kitNode();
  return Fn(() => {
    const idx = instanceIndex;
    const ix = idx.mod(N);
    const iy = idx.div(N).mod(N);
    const iz = idx.div(N * N).add(uint(int(slab.x)));
    const p = vec3(float(ix), float(iy), float(iz)).add(0.5).mul(1 / N).toVar('swgRecipeShapeP');
    const c = shapeTexelOf(K, p.x, p.y, p.z, dil.x, [] as Any[]);
    const store = storageTexture3D(out, ivec3(int(ix), int(iy), int(iz)), vec4(c[0], c[1], c[2], c[3]));
    store.toWriteOnly();
    store.toStack();
  })().compute(N * N * per, [64]);
}

/** The detail volume's compute, whole (64 cubed). */
function detailBake(out: Storage3DTexture): Any {
  const N = RECIPE_SIZES.detail;
  const K = kitNode();
  return Fn(() => {
    const idx = instanceIndex;
    const ix = idx.mod(N);
    const iy = idx.div(N).mod(N);
    const iz = idx.div(N * N);
    const p = vec3(float(ix), float(iy), float(iz)).add(0.5).mul(1 / N).toVar('swgRecipeDetailP');
    const c = detailTexelOf(K, p.x, p.y, p.z, [] as Any[]);
    const store = storageTexture3D(out, ivec3(int(ix), int(iy), int(iz)), vec4(c[0], c[1], c[2], c[3]));
    store.toWriteOnly();
    store.toStack();
  })().compute(N * N * N, [64]);
}

/** The curl picture's compute (128 square): stored about a half (0.5 + 0.5 v, decoded to ±1 by the march). */
function curlBake(out: StorageTexture): Any {
  const N = RECIPE_SIZES.curl;
  const K = kitNode();
  return Fn(() => {
    const idx = instanceIndex;
    const ix = idx.mod(N);
    const iy = idx.div(N);
    const u = float(ix).add(0.5).mul(1 / N).toVar('swgRecipeCurlU');
    const v = float(iy).add(0.5).mul(1 / N).toVar('swgRecipeCurlV');
    const c = curlTexelOf(K, u, v, [] as Any[]);
    const store = textureStore(out, ivec2(int(ix), int(iy)), vec4(c[0].mul(0.5).add(0.5), c[1].mul(0.5).add(0.5), 0.5, 1));
    store.toWriteOnly();
    store.toStack();
  })().compute(N * N, [64]);
}

// ---------------------------------------------------------------- the noise set

/** What his noise has done, for `__debug.clouds()` and the tests. */
export const RECIPE_NOISE_STATS = { made: 0, compiled: 0, bakes: 0, slabsBaked: 0, bakeMs: -1, bakeWhere: 'not yet' as 'not yet' | 'screen' | 'play' };

/** His noise set: its pictures, its computes and how far the bake has come. */
export class RecipeNoise {
  readonly shape: Storage3DTexture;
  readonly detail: Storage3DTexture;
  readonly curl: StorageTexture;
  private readonly slab = new THREE.Vector4(0.5, 0, 0, 0);
  private readonly dil = new THREE.Vector4(0.3, 0, 0, 0);
  private readonly shapeNode: Any;
  private readonly detailNode: Any;
  private readonly curlNode: Any;
  private readonly renderer: Any;
  private compiling: Promise<void> | null = null;
  private compiledOnce = false;
  private baking: Promise<void> | null = null;
  /** The dilation the shape volume was last baked whole at (NaN before), and the one a slice-a-frame bake is at. */
  bakedDilate = Number.NaN;
  private stepDilate = Number.NaN;
  slabsDone = 0;
  detailDone = false;
  curlDone = false;

  constructor(renderer: Any) {
    this.renderer = renderer;
    const S = RECIPE_SIZES;
    const vol = (n: number, name: string): Storage3DTexture => {
      const t = new Storage3DTexture(n, n, n);
      t.type = THREE.UnsignedByteType;
      t.format = THREE.RGBAFormat;
      t.minFilter = THREE.LinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = (t as Any).wrapR = THREE.RepeatWrapping;
      t.generateMipmaps = false;
      t.name = name;
      return t;
    };
    const flat = (n: number, name: string): StorageTexture => {
      const t = new StorageTexture(n, n);
      t.type = THREE.UnsignedByteType;
      t.format = THREE.RGBAFormat;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.generateMipmaps = false;
      t.name = name;
      return t;
    };
    this.shape = vol(S.shape, 'clouds-recipe-shape');
    this.detail = vol(S.detail, 'clouds-recipe-detail');
    this.curl = flat(S.curl, 'clouds-recipe-curl');
    const slabU = uniform(this.slab).setGroup(renderGroup);
    const dilU = uniform(this.dil).setGroup(renderGroup);
    this.shapeNode = shapeBake(this.shape, slabU, dilU);
    this.detailNode = detailBake(this.detail);
    this.curlNode = curlBake(this.curl);
    RECIPE_NOISE_STATS.made++;
  }

  /** The three computes' pipelines made off the frame (`compileComputeAsync`): asked once, answered by every later call. */
  compile(): Promise<void> {
    if (!this.compiling) {
      const r = this.renderer;
      const jobs: Promise<unknown>[] = [];
      if (typeof r.compileComputeAsync === 'function') {
        // (C1.1: marked for the census as `fx.gpu.clouds.recipe` (not named: a name would enter the program's text).)
      markCloudComputes([this.shapeNode, this.detailNode, this.curlNode], 'recipe');
      for (const n of [this.shapeNode, this.detailNode, this.curlNode]) jobs.push(Promise.resolve(r.compileComputeAsync(n)).catch(() => {}));
      }
      this.compiling = Promise.all(jobs).then(() => {
        this.compiledOnce = true;
        RECIPE_NOISE_STATS.compiled++;
      });
    }
    return this.compiling;
  }

  /** Whether the computes have landed (a compute dispatched before it lands throws in the frame: `webgpu.md`). */
  get compiled(): boolean {
    return this.compiledOnce;
  }

  /** Every slab, the detail and the curl baked at the dilation now (no bake under way). */
  get baked(): boolean {
    return this.baking === null && this.detailDone && this.curlDone && this.bakedDilate === RECIPE_TUNE.dilate;
  }

  /** Whether a bake behind a screen is under way. */
  get bakingNow(): boolean {
    return this.baking !== null;
  }

  /**
   * Behind a loading screen: the computes compiled, then every slab of the shape volume at the dilation now (the card waited on
   * after every four, so no submission of the bake comes near the browser's GPU watchdog and the screen keeps its paint), the
   * detail and the curl; `RECIPE_NOISE_STATS.bakeMs` the bake's time from its first dispatch to the card's work done.
   */
  bakeAll(): Promise<void> {
    if (this.baking) return this.baking;
    if (this.baked) return Promise.resolve();
    const run = async (): Promise<void> => {
      await this.compile();
      const r = this.renderer;
      const dev = r.backend?.device;
      const wait = async (): Promise<void> => {
        if (dev?.queue?.onSubmittedWorkDone) await dev.queue.onSubmittedWorkDone();
      };
      const t0 = performance.now();
      const d = RECIPE_TUNE.dilate;
      this.dil.x = d;
      const per = RECIPE_SIZES.shape / RECIPE_SPEC.slabs;
      for (let s = 0; s < RECIPE_SPEC.slabs; s++) {
        this.slab.x = s * per;
        r.compute(this.shapeNode);
        RECIPE_NOISE_STATS.slabsBaked++;
        if (s % 4 === 3) await wait();
      }
      if (!this.detailDone) r.compute(this.detailNode);
      if (!this.curlDone) r.compute(this.curlNode);
      await wait();
      this.slabsDone = RECIPE_SPEC.slabs;
      this.stepDilate = d;
      this.bakedDilate = d;
      this.detailDone = true;
      this.curlDone = true;
      RECIPE_NOISE_STATS.bakeMs = performance.now() - t0;
      RECIPE_NOISE_STATS.bakeWhere = 'screen';
      RECIPE_NOISE_STATS.bakes++;
    };
    this.baking = run().finally(() => {
      this.baking = null;
    });
    return this.baking;
  }

  /**
   * In play, once a frame while not whole and no bake behind a screen is under way: one slab, or the detail, or the curl, only
   * once the computes have landed (asked here the first time). A dilation moved meanwhile starts the slabs again. Answers whether
   * the noise is whole.
   */
  bakeStep(): boolean {
    if (this.baked) return true;
    if (this.baking) return false;
    if (!this.compiledOnce) {
      void this.compile();
      return false;
    }
    const r = this.renderer;
    const d = RECIPE_TUNE.dilate;
    if (this.stepDilate !== d) {
      this.stepDilate = d;
      this.slabsDone = 0;
      this.dil.x = d;
    }
    if (this.slabsDone < RECIPE_SPEC.slabs) {
      this.slab.x = this.slabsDone * (RECIPE_SIZES.shape / RECIPE_SPEC.slabs);
      r.compute(this.shapeNode);
      this.slabsDone++;
      RECIPE_NOISE_STATS.slabsBaked++;
      if (this.slabsDone >= RECIPE_SPEC.slabs) {
        this.bakedDilate = d;
        if (this.detailDone && this.curlDone) {
          RECIPE_NOISE_STATS.bakeWhere = 'play';
          RECIPE_NOISE_STATS.bakes++;
        }
      }
    } else if (!this.detailDone) {
      r.compute(this.detailNode);
      this.detailDone = true;
    } else if (!this.curlDone) {
      r.compute(this.curlNode);
      this.curlDone = true;
      RECIPE_NOISE_STATS.bakeWhere = 'play';
      RECIPE_NOISE_STATS.bakes++;
    }
    return this.baked;
  }

  /** What `__debug.clouds()` says of his noise. */
  report(): Record<string, unknown> {
    const S = RECIPE_SIZES;
    return {
      sizes: `shape ${S.shape}³, detail ${S.detail}³ (RGBA, 8 bits a channel), curl ${S.curl}²`,
      memoryMB: Number(((S.shape ** 3 * 4 + S.detail ** 3 * 4 + S.curl ** 2 * 4) / 1048576).toFixed(2)),
      landed: this.compiledOnce,
      slabs: `${this.slabsDone} of ${RECIPE_SPEC.slabs}`,
      bakedDilate: Number.isNaN(this.bakedDilate) ? null : this.bakedDilate,
      baking: this.baking !== null,
      whole: this.baked,
      stats: { ...RECIPE_NOISE_STATS },
    };
  }

  dispose(): void {
    this.shape.dispose();
    this.detail.dispose();
    this.curl.dispose();
  }
}

/** The session's one noise set of his (made with the clouds' first graphs). */
let RN: RecipeNoise | null = null;

export function recipeNoise(renderer: Any): RecipeNoise {
  if (!RN) RN = new RecipeNoise(renderer);
  return RN;
}

/** His noise set if it has been made (the console's), never making it. */
export function recipeNoiseNow(): RecipeNoise | null {
  return RN;
}

// ---------------------------------------------------------------- the numbers the cut reads

/**
 * Every number the cut reads, each a vector written in place once a frame in the shared render group (a double written into a
 * uniform's `value` is a number made each write), every field begun as a fraction:
 *   ro[layer]  = (the shape's offsets x, up, z; the curl's x), each a share of its own tile;
 *   ro2[layer] = (the detail's offsets x, up, z; the curl's z);
 *   rl[layer]  = ours: (the warp's offsets x, z, shares of the warp's tile; step 2's part B: 1 where one of the layer's types holds a
 *                place sheet of its own, else 0.5; the quiet re-timing: the layer's lanes flag, 0.5 where its `lz`, `lw` and `lx` are
 *                the shared numbers (the card reads none of them), 1 where it holds lanes of its own, 2 where it also leans or stretches);
 *   rd[layer]  = ours: the anvil's lean at the top along the layer's downwind (x, z over the shape tile; x, z over the detail tile);
 *   rt = (one over the shape tile, one over the detail tile, one over the curl tile, the curl's reach over the detail tile);
 *   re = (erodeLow, erodeHigh, density, the transmittance over which the light reads the detail: 1 - shadeDetail);
 *   rh = (heapsDraw, towersRaise, flatBase, denseFrom);
 *   rk = (anvil, anvilDepth, wetThickens, wetFirms);
 *   rv = ours: (the warp over the shape tile, one over the warp's tile, 1 where the stack holds a high layer (ours' light form is
 *        called only then: the role swap), the map's towerGain (the tower factor "Towers raise" takes in full));
 *   rm = the map's own bands: (heapEdge, edgeMin, edgeSpan; `CLOUD_MAP_TUNE`'s), baseFromMap;
 *   rc[type] = each type's curve and value (from, to, his type value, 0), `CLOUD_TYPES` order;
 *   rcut[i] = the calibrated cut's row at the dilation now, (cut i, cut i + 1, 0, 0), `RECIPE_CUT_N` of them (the last's y its own).
 * The six arrays are one on the card (`rq`, laid out by `RQ_AT`: each layer's four, then the types', then the cut's row), the
 * others views of its vectors: every uniform array is a binding of its own, and the one march carries ours' body beside the cut, so
 * six more would pass the card's twelve uniform buffers a stage (WebGPU's limit: the first one-program build bound seventeen).
 */
export interface RecipeUniforms {
  rq: THREE.Vector4[];
  ro: THREE.Vector4[];
  ro2: THREE.Vector4[];
  rl: THREE.Vector4[];
  rd: THREE.Vector4[];
  /**
   * Step 2's part B (each low type's sheet by situation, `cloudSheets.ts`), after the cut's row in the one array:
   *   lz[layer] = the layer's tiles now (one over the shape's, the billows', the swirl's, each at the scale; the swirl's reach over
   *               the billows' tile): what `rt` holds for every layer, now each layer's own (equal to it at the base sheets);
   *   lw[layer] = (flatBase at the scale, denseFrom at the scale, wetThickens, wetFirms): the layer's, by its mix now;
   *   lx[layer] = (the lean's x and z, metres downwind a metre up; the stretch's axis times the root of its share, x and z);
   *   tp[type]  = the type's own Carving, Wispy edges and Thickness now less the shared ones (`re`'s), and Raining's floor;
   *   tr[type]  = Raining's change of those three, and one over Raining's span (nought where the strengths are the lab's preview).
   * At the base sheets every difference is nought and every per-layer number the shared one's, so the card reads today's numbers.
   */
  lz: THREE.Vector4[];
  lw: THREE.Vector4[];
  lx: THREE.Vector4[];
  tp: THREE.Vector4[];
  tr: THREE.Vector4[];
  /**
   * Step 3's part 3 (the storm's core), after the sheets in the one array: cumulonimbus's own numbers, which the core blends toward while
   * its type's row, curve and sheet stand packed with towering's (the stand-in, with Storms on):
   *   cb[0] = its curve and value (from, to, his type value, 1);
   *   cb[1] = (how cellular, its density, "Storm core fill", 0);
   *   cb[2] = its own Carving, Wispy edges and Thickness less the shared ones (`tp`'s form), cb[3] Raining's change of them (`tr`'s).
   * Part 4 (the storm's life), appended after them:
   *   cb[4] = Growing's change of those three in cumulonimbus's sheet, cb[5] Dying's (nought where the strengths are the lab's preview, as
   *           Raining's: the preview lays them on the sheet itself), each by the storm's own strengths times k from the slice's life page.
   * Part 5 (the anvil) and part 6 (its skin), appended after them (cumulonimbus's sheet's anvil keys, cloudSheets.ts' STORM_ANVIL_KEYS):
   *   cb[6] = (the ceiling, world y; "Anvil depth" at the scale; "Flare toward the top"; "Flare softness"): RecipeLanes.ra;
   *   cb[7] = ("Soft lid" at the scale; the calibrated cut of "Anvil fill"; "Anvil carving"; "Anvil wispy edges"): RecipeLanes.rb;
   *   cb[8] = (the stretch's share, 1 - 1 / "Anvil streaks"; "Anvil fill"; 0; 0).
   */
  cb: THREE.Vector4[];
  rt: THREE.Vector4;
  re: THREE.Vector4;
  rh: THREE.Vector4;
  rk: THREE.Vector4;
  rv: THREE.Vector4;
  rm: THREE.Vector4;
  rc: THREE.Vector4[];
  rcut: THREE.Vector4[];
}

/** Where each of the cut's arrays stands in its one array on the card (`rq`): a layer's four (ro, ro2, rl, rd) at `layer × 4 +`. */
const RQ_CUT = CLOUD_LAYER_MAX * 4 + CLOUD_TYPE_COUNT;
const RQ_LZ = RQ_CUT + RECIPE_CUT_N;
export const RQ_AT = {
  layer: 4,
  ro: 0,
  ro2: 1,
  rl: 2,
  rd: 3,
  types: CLOUD_LAYER_MAX * 4,
  cut: RQ_CUT,
  // Step 2's part B: appended after the cut's row, so every vector before keeps its place (`RecipeUniforms`' lz, lw, lx, tp, tr).
  lz: RQ_LZ,
  lw: RQ_LZ + CLOUD_LAYER_MAX,
  lx: RQ_LZ + 2 * CLOUD_LAYER_MAX,
  tp: RQ_LZ + 3 * CLOUD_LAYER_MAX,
  tr: RQ_LZ + 3 * CLOUD_LAYER_MAX + CLOUD_TYPE_COUNT,
  // Step 3's part 3: the storm block, appended after the sheets', so every vector before keeps its place (`RecipeUniforms`' cb); part 4's
  // two after part 3's four.
  cb: RQ_LZ + 3 * CLOUD_LAYER_MAX + 2 * CLOUD_TYPE_COUNT,
  // Part 5's and part 6's three after part 4's (the anvil's: RecipeUniforms' cb[6] to cb[8]).
  size: RQ_LZ + 3 * CLOUD_LAYER_MAX + 2 * CLOUD_TYPE_COUNT + 9,
} as const;

function newRecipeUniforms(): RecipeUniforms {
  const v = (): THREE.Vector4 => new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  const rq = Array.from({ length: RQ_AT.size }, v);
  const layerOf = (k: number): THREE.Vector4[] => Array.from({ length: CLOUD_LAYER_MAX }, (_, i) => rq[i * RQ_AT.layer + k]);
  return {
    rq,
    ro: layerOf(RQ_AT.ro),
    ro2: layerOf(RQ_AT.ro2),
    rl: layerOf(RQ_AT.rl),
    rd: layerOf(RQ_AT.rd),
    rt: v(),
    re: v(),
    rh: v(),
    rk: v(),
    rv: v(),
    rm: v(),
    rc: rq.slice(RQ_AT.types, RQ_AT.types + CLOUD_TYPE_COUNT),
    rcut: rq.slice(RQ_AT.cut, RQ_AT.cut + RECIPE_CUT_N),
    lz: rq.slice(RQ_AT.lz, RQ_AT.lz + CLOUD_LAYER_MAX),
    lw: rq.slice(RQ_AT.lw, RQ_AT.lw + CLOUD_LAYER_MAX),
    lx: rq.slice(RQ_AT.lx, RQ_AT.lx + CLOUD_LAYER_MAX),
    tp: rq.slice(RQ_AT.tp, RQ_AT.tp + CLOUD_TYPE_COUNT),
    tr: rq.slice(RQ_AT.tr, RQ_AT.tr + CLOUD_TYPE_COUNT),
    cb: rq.slice(RQ_AT.cb, RQ_AT.cb + 9),
  };
}

/** The session's one set (every pass's march reads the same objects). */
export const RECIPE_U: RecipeUniforms = newRecipeUniforms();

/** The frame's numbers as `recipeFrameInto` writes them, before they are copied into the vectors. */
const FRAME = new Float64Array(RECIPE_FRAME_FLOATS);
/** The cut's row at the dilation it was last written at (NaN: not yet), and the types' curves. */
const CUT_ROW = new Float64Array(RECIPE_CUT_N);
const CUT_AT = new Float64Array([Number.NaN]);
const CURVES = new Float64Array(CLOUD_TYPE_COUNT * 3);

/**
 * The cut's numbers for this frame (the march's `prepare`): the offsets from the camera and the feed (`recipeFrameInto`, in
 * doubles), the dials, the map's bands, the types' curves, and the calibrated cut's row when the dilation has moved. Field by
 * field; allocates nothing.
 */
export function writeRecipeFrame(cam: { readonly x: number; readonly y: number; readonly z: number }): void {
  recipeFrameInto(CLOUD_FEED, cam, FRAME);
  const U = RECIPE_U;
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    const o = i * RECIPE_LAYER_FLOATS;
    const a = U.ro[i];
    a.x = FRAME[o];
    a.y = FRAME[o + 1];
    a.z = FRAME[o + 2];
    a.w = FRAME[o + 3];
    const b = U.ro2[i];
    b.x = FRAME[o + 4];
    b.y = FRAME[o + 5];
    b.z = FRAME[o + 6];
    b.w = FRAME[o + 7];
    const c = U.rl[i];
    c.x = FRAME[o + 8];
    c.y = FRAME[o + 9];
    c.z = 0.5;
    c.w = 0.5;
    const d = U.rd[i];
    d.x = FRAME[o + 10];
    d.y = FRAME[o + 11];
    d.z = FRAME[o + 12];
    d.w = FRAME[o + 13];
  }
  const T = RECIPE_TUNE;
  // Step 2's part A: the door (`cloudScale.ts`): every tile and every metre of a column the clouds' one scale times his (the card
  // reads a world place against them, so it reads his noise and his column where the cloud-space place stands); a reach over a tile
  // (the curl's, the warp's) is a share and stays. The extinction's one over the scale is the march's sigma (`writeProfileDials`).
  const sc = CLOUD_SCALE[0];
  const rt = U.rt;
  rt.x = 1 / (Math.max(T.shapeTile, 1) * sc);
  rt.y = 1 / (Math.max(T.detailTile, 1) * sc);
  rt.z = 1 / (Math.max(T.curlTile, 1) * sc);
  rt.w = T.curlReach / Math.max(T.detailTile, 1);
  const re = U.re;
  re.x = T.erodeLow;
  re.y = T.erodeHigh;
  re.z = T.density;
  re.w = 1 - T.shadeDetail;
  const rh = U.rh;
  rh.x = T.heapsDraw;
  rh.y = T.towersRaise;
  rh.z = sc * T.flatBase;
  rh.w = sc * T.denseFrom;
  const rk = U.rk;
  // Step 2's part B: the anvil's spread and depth are cumulonimbus's sheet's (the only type past towering), the shared start at its base.
  rk.x = SHEET_VALUE[SHEET_STORM * SHEET_KEY_COUNT + SK.anvil];
  rk.y = sc * SHEET_VALUE[SHEET_STORM * SHEET_KEY_COUNT + SK.anvilDepth];
  rk.z = T.wetThickens;
  rk.w = T.wetFirms;
  // Step 2's part B: each layer's own numbers (`cloudSheets.ts`' `SHEET_LAYER`, blended by `recipeFrameInto`'s step above): its tiles,
  // its flat base, dense from and wetness dials, its lean and stretch; each type's own place dials less the shared, and Raining's.
  const L = SHEET_LAYER;
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    const lo = i * LAYER_FLOATS;
    const z = U.lz[i];
    z.x = 1 / (Math.max(L[lo], 1) * sc);
    z.y = 1 / (Math.max(L[lo + 1], 1) * sc);
    z.z = 1 / (Math.max(L[lo + 2], 1) * sc);
    z.w = L[lo + 3] / Math.max(L[lo + 1], 1);
    const w = U.lw[i];
    w.x = sc * L[lo + 8];
    w.y = sc * L[lo + 9];
    w.z = L[lo + 10];
    w.w = L[lo + 11];
    const x = U.lx[i];
    x.x = L[lo + 12] * L[lo + 16];
    x.y = L[lo + 12] * L[lo + 17];
    const rf = Math.sqrt(Math.max(L[lo + 13], 0));
    x.z = L[lo + 14] * rf;
    x.w = L[lo + 15] * rf;
    // The quiet re-timing: the layer's lanes flag (`rl.w`), so the card reads the layer's three vectors and leans and stretches its
    // shape's read only where they differ from what it reads in their place: 0.5 where they are the shared numbers to the bit (every
    // layer at the base sheets: nothing read, as the build before the sheets), 1 where the layer's tiles, flat base, dense from or
    // wetness dials are its own, 2 where it also leans or stretches. (By plain branches into the kept slot: the lesson on a choice.)
    const c = U.rl[i];
    c.w = 0.5;
    if (z.x !== rt.x || z.y !== rt.y || z.z !== rt.z || z.w !== rt.w || w.x !== rh.z || w.y !== rh.w || w.z !== rk.z || w.w !== rk.w) c.w = 1;
    if (x.x !== 0 || x.y !== 0 || x.z !== 0 || x.w !== 0) c.w = 2;
  }
  const ST = SHEET_TUNE;
  const live = SHEET_STRENGTH.live[0];
  const rainK = live / Math.max(ST.rainFull - ST.rainFrom, 1e-3);
  for (let c = 0; c < CLOUD_TYPE_COUNT; c++) {
    const t = SHEET_OF_TYPE[c] * SHEET_KEY_COUNT;
    const p = U.tp[c];
    p.x = SHEET_VALUE[t + SK.erodeLow] - T.erodeLow;
    p.y = SHEET_VALUE[t + SK.erodeHigh] - T.erodeHigh;
    p.z = SHEET_VALUE[t + SK.density] - T.density;
    p.w = ST.rainFrom;
    const r = U.tr[c];
    const rs = (SHEET_OF_TYPE[c] * SITUATION_COUNT + SIT_RAINING) * SHEET_KEY_COUNT;
    // (Each by a plain branch: a choice between a whole nought and a fraction makes the fraction a number.)
    r.x = 0;
    r.y = 0;
    r.z = 0;
    if (SHEETS.changeSet[rs + SK.erodeLow] === 1) r.x = SHEETS.change[rs + SK.erodeLow];
    if (SHEETS.changeSet[rs + SK.erodeHigh] === 1) r.y = SHEETS.change[rs + SK.erodeHigh];
    if (SHEETS.changeSet[rs + SK.density] === 1) r.z = SHEETS.change[rs + SK.density];
    r.w = rainK;
  }
  // Step 3's part 3: cumulonimbus's own sheet lanes kept in the storm block (its core blends toward them), then, with Storms on, its
  // place lanes the stand-in's (towering's: the brief's answer 3), so where no storm stands a cumulonimbus weight is drawn as towering.
  const cp = U.tp[CB_TYPE];
  const cr = U.tr[CB_TYPE];
  const b2 = U.cb[2];
  const b3 = U.cb[3];
  b2.x = cp.x;
  b2.y = cp.y;
  b2.z = cp.z;
  b2.w = 0;
  b3.x = cr.x;
  b3.y = cr.y;
  b3.z = cr.z;
  b3.w = 0;
  // Part 4: Growing's and Dying's changes of cumulonimbus's sheet, the storm's own life by place (times `live`, as Raining's: in the lab's
  // preview the situations' strengths lay their changes on the sheet itself, `SHEET_VALUE`, and the place adds nothing).
  const gs = (SHEET_OF_TYPE[CB_TYPE] * SITUATION_COUNT + SIT_GROWING) * SHEET_KEY_COUNT;
  const ds = (SHEET_OF_TYPE[CB_TYPE] * SITUATION_COUNT + SIT_DYING) * SHEET_KEY_COUNT;
  const b4 = U.cb[4];
  const b5 = U.cb[5];
  // (Each by a plain branch: a choice between a whole nought and a fraction makes the fraction a number.)
  b4.x = 0;
  b4.y = 0;
  b4.z = 0;
  b4.w = 0;
  b5.x = 0;
  b5.y = 0;
  b5.z = 0;
  b5.w = 0;
  if (SHEETS.changeSet[gs + SK.erodeLow] === 1) b4.x = SHEETS.change[gs + SK.erodeLow] * live;
  if (SHEETS.changeSet[gs + SK.erodeHigh] === 1) b4.y = SHEETS.change[gs + SK.erodeHigh] * live;
  if (SHEETS.changeSet[gs + SK.density] === 1) b4.z = SHEETS.change[gs + SK.density] * live;
  if (SHEETS.changeSet[ds + SK.erodeLow] === 1) b5.x = SHEETS.change[ds + SK.erodeLow] * live;
  if (SHEETS.changeSet[ds + SK.erodeHigh] === 1) b5.y = SHEETS.change[ds + SK.erodeHigh] * live;
  if (SHEETS.changeSet[ds + SK.density] === 1) b5.z = SHEETS.change[ds + SK.density] * live;
  if (STORM_TUNE.on > 0.5) {
    const tp = U.tp[TOWERING_TYPE];
    const tr = U.tr[TOWERING_TYPE];
    cp.x = tp.x;
    cp.y = tp.y;
    cp.z = tp.z;
    cp.w = tp.w;
    cr.x = tr.x;
    cr.y = tr.y;
    cr.z = tr.z;
    cr.w = tr.w;
  }
  // The flag the card's place reads before it blends the place's own Carving, Wispy edges and Thickness (`rl.z`): 1 where one of
  // the layer's types holds a sheet of its own (its own less the shared, or Raining's change, anything but nought), else 0.5, the
  // lane's value before, so the base sheets write today's numbers and the card blends nothing.
  const sk = CLOUD_FEED.stack;
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    const c = U.rl[i];
    c.z = 0.5;
    if (sk === null || i >= CLOUD_FEED.count) continue;
    const b = i * CLOUD_LAYER_VEC4 * 4;
    for (let j = 4; j < 7; j++) {
      const p = U.tp[sk[b + j] | 0];
      const r = U.tr[sk[b + j] | 0];
      if (p.x !== 0 || p.y !== 0 || p.z !== 0 || r.x !== 0 || r.y !== 0 || r.z !== 0) c.z = 1;
      // Step 3's part 3: a layer holding cumulonimbus blends toward its own sheet in a storm's core (the storm block's), so its own
      // counts too; part 4: and its Growing's and Dying's changes.
      if ((sk[b + j] | 0) === CB_TYPE && (b2.x !== 0 || b2.y !== 0 || b2.z !== 0 || b3.x !== 0 || b3.y !== 0 || b3.z !== 0)) c.z = 1;
      if ((sk[b + j] | 0) === CB_TYPE && (b4.x !== 0 || b4.y !== 0 || b4.z !== 0 || b5.x !== 0 || b5.y !== 0 || b5.z !== 0)) c.z = 1;
    }
  }
  const rv = U.rv;
  rv.x = T.warp / Math.max(T.shapeTile, 1);
  rv.y = 1 / (Math.max(T.warpTile, 1) * sc);
  // The role swap: whether any layer drawn is high (ours' light form is called only then), from the feed's stack (s6.w, s1.w).
  const st = CLOUD_FEED.stack;
  let high = 0;
  if (st !== null) {
    const V = CLOUD_LAYER_VEC4 * 4;
    for (let i = 0; i < CLOUD_FEED.count; i++) if (st[i * V + 27] > 0.5 && st[i * V + 7] > 0) high = 1;
  }
  rv.z = high;
  const M = CLOUD_MAP_TUNE;
  rv.w = M.towerGain;
  const rm = U.rm;
  rm.x = M.heapEdge;
  rm.y = M.edgeMin;
  rm.z = M.edgeSpan;
  rm.w = T.baseFromMap;
  recipeCurvesInto(CURVES);
  for (let t = 0; t < CLOUD_TYPE_COUNT; t++) {
    const v = U.rc[t];
    // Step 2's part B: each type's curve its sheet's now (its own base and the situations' changes; the shared curve at its base).
    const s = SHEET_OF_TYPE[t] * SHEET_KEY_COUNT;
    v.x = SHEET_VALUE[s + SK.from];
    v.y = SHEET_VALUE[s + SK.to];
    v.z = CURVES[t * 3 + 2];
    // Step 3's part 1: the last lane marks the storm type (1 cumulonimbus, nought every other; the lane stood unwritten and unread),
    // so the place's blend of these vectors by the map's weights hands the cut the place's cumulonimbus weight in its w, read by
    // nothing but the storm's column (`recipePlaceWiredOf`). (By a plain branch: a choice between a whole nought and one.)
    v.w = 0;
    if (t === CB_TYPE) v.w = 1;
  }
  // Step 3's part 3: cumulonimbus's own curve, value, cells and density in the storm block, and "Storm core fill"; then, with Storms on,
  // its curve and value the stand-in's (towering's, its last lane nought too, so part 1's rise to the ceiling reaches no stand-in: a
  // storm's column comes through its core alone).
  const cbc = U.rc[CB_TYPE];
  const b0 = U.cb[0];
  b0.x = cbc.x;
  b0.y = cbc.y;
  b0.z = cbc.z;
  b0.w = 1;
  const b1 = U.cb[1];
  b1.x = CLOUD_TYPE_TUNE.cumulonimbus.cells;
  b1.y = CLOUD_TYPE_TUNE.cumulonimbus.density;
  b1.z = STORM_TUNE.fill;
  b1.w = 0;
  if (STORM_TUNE.on > 0.5) {
    const tw = U.rc[TOWERING_TYPE];
    cbc.x = tw.x;
    cbc.y = tw.y;
    cbc.z = tw.z;
    cbc.w = tw.w;
  }
  if (CUT_AT[0] !== T.dilate) {
    CUT_AT[0] = T.dilate;
    recipeCutRowInto(T.dilate, CUT_ROW);
    for (let i = 0; i < RECIPE_CUT_N; i++) {
      const v = U.rcut[i];
      v.x = CUT_ROW[i];
      v.y = CUT_ROW[i < RECIPE_CUT_N - 1 ? i + 1 : i];
    }
  }
  // Step 3's part 5: with Storms on today's anvil is off (its type value held to towering's in a storm's core: no place passes it, so its
  // spread and its lean are nought everywhere), and the storm's anvil reads cumulonimbus's sheet's own keys (cb[6] to cb[8]).
  if (STORM_TUNE.on > 0.5 && b0.z > RECIPE_TYPE_VALUE.towering) b0.z = RECIPE_TYPE_VALUE.towering;
  const sv = SHEET_STORM * SHEET_KEY_COUNT;
  const b6 = U.cb[6];
  b6.x = STORM_LAYERS[1];
  b6.y = sc * SHEET_VALUE[sv + SK.stormAnvilDepth];
  b6.z = SHEET_VALUE[sv + SK.anvilFlare];
  b6.w = SHEET_VALUE[sv + SK.anvilFlareSoft];
  const b7 = U.cb[7];
  b7.x = sc * SHEET_VALUE[sv + SK.anvilLid];
  // The calibrated cut of "Anvil fill" (`recipeCutOf` over the row, in line: no number across a call).
  const fill = SHEET_VALUE[sv + SK.anvilFill];
  const ft = (fill < 0 ? 0 : fill > 1 ? 1 : fill) * (RECIPE_CUT_N - 1);
  const fi = Math.min(Math.floor(ft), RECIPE_CUT_N - 2);
  b7.y = CUT_ROW[fi] + (CUT_ROW[fi + 1] - CUT_ROW[fi]) * (ft - fi);
  b7.z = SHEET_VALUE[sv + SK.anvilErodeLow];
  b7.w = SHEET_VALUE[sv + SK.anvilErodeHigh];
  const b8 = U.cb[8];
  b8.x = 1 - 1 / Math.max(SHEET_VALUE[sv + SK.anvilStreaks], 1);
  b8.y = fill;
  // Part 6: how far the detail's turn to billows is held off inside the anvil (its wispy channels kept), with the streaks: none at
  // "Anvil streaks" 1 (no fibres: the tower's own detail), whole from 3 (its start) up.
  b8.z = Math.min(1, 1.5 * b8.x);
  b8.w = 0;
  // (With Storms off no place holds an egg and nothing reads them: nought, the array the build before's after its end.)
  if (!(STORM_TUNE.on > 0.5)) {
    b6.set(0, 0, 0, 0);
    b7.set(0, 0, 0, 0);
    b8.set(0, 0, 0, 0);
  }
}
