// His recipe on the card (pass 3's shape rebuild, the overnight experiment of 2 December; after the method of the 2016 Stingray
// clouds plugin and post): his noise set baked by our own compute, his weather map recomputed by compute while it is on, and the
// numbers the recipe's march reads each frame. The maths is `cloudRecipe.ts`' (pure), handed three's shading language here, so
// the bake's graphs are those very functions; the node tests run them with numbers.
//
// Nothing here is made until the recipe is first switched on (`RECIPE_TUNE.on`): with it off the game makes no texture, no
// compute and no program of it, so the frame and its pipelines are the base's. Switched on, the computes are compiled off the
// frame and the volumes baked in slices behind the loading screen (`RecipeNoise.bakeAll`, the march's `prepareRecipe`); where no
// screen can stand (the clouds turned on in play with the recipe already on) a slice a frame, ours drawn until it is whole.
// Nothing here is loaded on the WebGL path.

import * as THREE from 'three';
import { Storage3DTexture, StorageTexture } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { pcg3Node } from './cloudNoise.ts';
import { CLOUD_LAYER_MAX } from './cloudLayers.ts';
import { CLOUD_FEED } from './cloudTune.ts';
import { RECIPE_FRAME_FLOATS, RECIPE_LAYER_FLOATS, RECIPE_SIZES, RECIPE_SPEC, RECIPE_TUNE, curlTexelOf, detailTexelOf, gradientOf, recipeFrameInto, shapeTexelOf, weatherTexelOf, worleyF1Of, type NoiseKit, type NoiseOps } from './cloudRecipe.ts';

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

/** His weather map's compute (256 square, half floats): each texel's four channels at the channels' slides now (`sl`). */
function weatherBake(out: StorageTexture, sl: Any): Any {
  const N = RECIPE_SIZES.weather;
  const K = kitNode();
  return Fn(() => {
    const idx = instanceIndex;
    const ix = idx.mod(N);
    const iy = idx.div(N);
    const u = float(ix).add(0.5).mul(1 / N).toVar('swgRecipeWeatherU');
    const v = float(iy).add(0.5).mul(1 / N).toVar('swgRecipeWeatherV');
    const w = weatherTexelOf(K, u, v, sl.x, sl.y, sl.z, sl.w, [] as Any[]);
    const store = textureStore(out, ivec2(int(ix), int(iy)), vec4(w[0], w[1], w[2], w[3]));
    store.toWriteOnly();
    store.toStack();
  })().compute(N * N, [64]);
}

// ---------------------------------------------------------------- the noise set

/** What his recipe's noise has done, for `__debug.clouds()` and the tests. */
export const RECIPE_NOISE_STATS = { made: 0, compiled: 0, bakes: 0, slabsBaked: 0, weatherDispatches: 0, bakeMs: -1, bakeWhere: 'not yet' as 'not yet' | 'screen' | 'play' };

/** His noise set and his weather map: their pictures, their computes and how far the bake has come. */
export class RecipeNoise {
  readonly shape: Storage3DTexture;
  readonly detail: Storage3DTexture;
  readonly curl: StorageTexture;
  readonly weather: StorageTexture;
  /** The weather channels' slides now, shares of the square (coverage x, z; type x, z): written by the frame, read by the compute. */
  readonly slides = new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  private readonly slab = new THREE.Vector4(0.5, 0, 0, 0);
  private readonly dil = new THREE.Vector4(0.3, 0, 0, 0);
  private readonly shapeNode: Any;
  private readonly detailNode: Any;
  private readonly curlNode: Any;
  private readonly weatherNode: Any;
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
    const flat = (n: number, name: string, type: THREE.TextureDataType): StorageTexture => {
      const t = new StorageTexture(n, n);
      t.type = type;
      t.format = THREE.RGBAFormat;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.generateMipmaps = false;
      t.name = name;
      return t;
    };
    this.shape = vol(S.shape, 'clouds-recipe-shape');
    this.detail = vol(S.detail, 'clouds-recipe-detail');
    this.curl = flat(S.curl, 'clouds-recipe-curl', THREE.UnsignedByteType);
    // Half floats: the coverage's threshold moves by 1.2 times it, so eight bits would step the cut at the map's scale.
    this.weather = flat(S.weather, 'clouds-recipe-weather', THREE.HalfFloatType);
    const slabU = uniform(this.slab).setGroup(renderGroup);
    const dilU = uniform(this.dil).setGroup(renderGroup);
    const slU = uniform(this.slides).setGroup(renderGroup);
    this.shapeNode = shapeBake(this.shape, slabU, dilU);
    this.detailNode = detailBake(this.detail);
    this.curlNode = curlBake(this.curl);
    this.weatherNode = weatherBake(this.weather, slU);
    RECIPE_NOISE_STATS.made++;
  }

  /** The four computes' pipelines made off the frame (`compileComputeAsync`): asked once, answered by every later call. */
  compile(): Promise<void> {
    if (!this.compiling) {
      const r = this.renderer;
      const jobs: Promise<unknown>[] = [];
      if (typeof r.compileComputeAsync === 'function') {
        for (const n of [this.shapeNode, this.detailNode, this.curlNode, this.weatherNode]) jobs.push(Promise.resolve(r.compileComputeAsync(n)).catch(() => {}));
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

  /** His weather map rewritten at the channels' slides now (one dispatch; the frame's, before the march). Allocates nothing. */
  weatherStep(): void {
    if (!this.compiledOnce) return;
    this.renderer.compute(this.weatherNode);
    RECIPE_NOISE_STATS.weatherDispatches++;
  }

  /** What `__debug.clouds()` says of his noise. */
  report(): Record<string, unknown> {
    const S = RECIPE_SIZES;
    return {
      sizes: `shape ${S.shape}³, detail ${S.detail}³ (RGBA, 8 bits a channel), curl ${S.curl}², weather ${S.weather}² (half floats)`,
      memoryMB: Number(((S.shape ** 3 * 4 + S.detail ** 3 * 4 + S.curl ** 2 * 4 + S.weather ** 2 * 8) / 1048576).toFixed(2)),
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
    this.weather.dispose();
  }
}

/** The session's one noise set of his (made the first time the recipe is prepared). */
let RN: RecipeNoise | null = null;

export function recipeNoise(renderer: Any): RecipeNoise {
  if (!RN) RN = new RecipeNoise(renderer);
  return RN;
}

/** His noise set if it has been made (the console's), never making it. */
export function recipeNoiseNow(): RecipeNoise | null {
  return RN;
}

// ---------------------------------------------------------------- the numbers the recipe's march reads

/**
 * Every number the recipe's march reads, each a vector written in place once a frame in the shared render group (a double
 * written into a uniform's `value` is a number made each write), every field begun as a fraction:
 *   ro[layer]  = (the shape's offsets x, up, z; the curl's x), each a share of its own tile;
 *   ro2[layer] = (the detail's offsets x, up, z; the curl's z);
 *   rl[layer]  = (the layer's type value, its types' density; ours: the warp's offsets x, z, shares of the warp's tile);
 *   rd[layer]  = ours: the anvil's lean at the top along the layer's downwind (x, z over the shape tile; x, z over the detail tile);
 *   rsw = (his weather on, the type dial, the coverage dial, the wetness dial);
 *   rt = (one over the shape tile, one over the detail tile, one over the curl tile, the curl's reach over the detail tile);
 *   rf = (fadeFrom, fadeSpan, farReach, the density factor);
 *   re = (erodeLow, erodeHigh, one over the weather square, the transmittance over which the light reads the detail);
 *   rwo = (the weather read's offset x, z, shares of the square; 0, 0);
 *   rk = ours: (storm, stormCover, anvil, anvilFrom);
 *   rv = ours: (the warp over the shape tile, one over the warp's tile, 0, 0).
 */
export interface RecipeUniforms {
  ro: THREE.Vector4[];
  ro2: THREE.Vector4[];
  rl: THREE.Vector4[];
  rd: THREE.Vector4[];
  rsw: THREE.Vector4;
  rt: THREE.Vector4;
  rf: THREE.Vector4;
  re: THREE.Vector4;
  rwo: THREE.Vector4;
  rk: THREE.Vector4;
  rv: THREE.Vector4;
}

function newRecipeUniforms(): RecipeUniforms {
  const v = (): THREE.Vector4 => new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  const each = (): THREE.Vector4[] => Array.from({ length: CLOUD_LAYER_MAX }, v);
  return { ro: each(), ro2: each(), rl: each(), rd: each(), rsw: v(), rt: v(), rf: v(), re: v(), rwo: v(), rk: v(), rv: v() };
}

/** The session's one set (every pass's recipe program reads the same objects). */
export const RECIPE_U: RecipeUniforms = newRecipeUniforms();

/** The frame's numbers as `recipeFrameInto` writes them, before they are copied into the vectors. */
const FRAME = new Float64Array(RECIPE_FRAME_FLOATS);

/**
 * The recipe's numbers for this frame (the march's `prepare`, while the recipe draws): the offsets and the layers' types from the
 * camera and the feed (`recipeFrameInto`, in doubles), the dials, and the weather channels' slides into the compute's uniform.
 * Field by field; allocates nothing.
 */
export function writeRecipeFrame(cam: { readonly x: number; readonly y: number; readonly z: number }, rn: RecipeNoise | null): void {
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
    c.z = FRAME[o + 10];
    c.w = FRAME[o + 11];
    const d = U.rd[i];
    d.x = FRAME[o + 12];
    d.y = FRAME[o + 13];
    d.z = FRAME[o + 14];
    d.w = FRAME[o + 15];
  }
  const T = RECIPE_TUNE;
  const rsw = U.rsw;
  rsw.x = T.weather;
  rsw.y = T.type;
  rsw.z = T.coverage;
  rsw.w = T.wetness;
  const rt = U.rt;
  rt.x = 1 / Math.max(T.shapeTile, 1);
  rt.y = 1 / Math.max(T.detailTile, 1);
  rt.z = 1 / Math.max(T.curlTile, 1);
  rt.w = T.curlReach / Math.max(T.detailTile, 1);
  const rf = U.rf;
  rf.x = T.fadeFrom;
  rf.y = T.fadeSpan;
  rf.z = T.farReach;
  rf.w = T.density;
  const re = U.re;
  re.x = T.erodeLow;
  re.y = T.erodeHigh;
  re.z = 1 / Math.max(T.weatherSquare, 1);
  re.w = T.lightDetail;
  // Ours: the storm and the anvil, and the warp (its metres in shape tiles; a nought warp reads nothing more).
  const rk = U.rk;
  rk.x = T.storm;
  rk.y = T.stormCover;
  rk.z = T.anvil;
  rk.w = T.anvilFrom;
  const rv = U.rv;
  rv.x = T.warp / Math.max(T.shapeTile, 1);
  rv.y = 1 / Math.max(T.warpTile, 1);
  const g = CLOUD_LAYER_MAX * RECIPE_LAYER_FLOATS;
  U.rwo.x = FRAME[g];
  U.rwo.y = FRAME[g + 1];
  if (rn !== null) {
    const s = rn.slides;
    s.x = FRAME[g + 2];
    s.y = FRAME[g + 3];
    s.z = FRAME[g + 4];
    s.w = FRAME[g + 5];
  }
}
