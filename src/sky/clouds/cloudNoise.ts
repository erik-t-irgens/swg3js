// The clouds' noise on WebGPU (the GPU port's pass 3, wave 1, maker V; the design's 2.2): three pictures baked on compute
// from fixed seeds, behind the loading screen, and read by the shape function (`cloudShape.ts`) at a named level:
//
//   - **the shape volume**, 128 cubed, eight bits a channel (8 MiB): red a Perlin noise dilated by a Worley one (the low
//     frequency's billows), green, blue and alpha Worley noise summed over three octaves at 4, 8 and 16 cells a tile (the
//     cells the billows are made of, coarse to fine);
//   - **the detail volume**, 32 cubed: Worley noise summed over three octaves at 2, 4 and 8 cells a tile, which erodes the
//     edges;
//   - **the curl picture**, 128 square: the curl of a two-dimensional gradient noise, which turns the detail's samples about
//     so the edges curl as rising air curls them.
//
// Every picture tiles in every direction (each octave's lattice wraps at its own period), so the march reads them at any
// place with no seam. The method is the published one (Schneider's "Nubis" talks, 2015 and 2017: a Perlin-Worley low
// frequency and Worley octaves; Worley 1996; Perlin 2002's quintic fade), written here from those papers; nothing is lifted
// from any other program. Every cell's number is an integer hash (PCG, Jarzynski and Olano, JCGT 2020) of its whole-number
// place and a fixed seed, so every card bakes the same pictures to the last bit of the hash.
//
// Made once a session (the volumes are the session's), only when the clouds are on: with the switch off nothing here is
// made, so the frame is the base's. Behind a loading screen every slab is baked at once; switched on in play, the bake
// is spread over frames (`CLOUD_NOISE_SPEC.slabs` of the shape volume a frame), its pipelines compiled first off the frame,
// and the clouds draw only once it is whole. Nothing here is loaded on the WebGL path.

import * as THREE from 'three';
import { Storage3DTexture, StorageTexture } from 'three/webgpu';
import * as TSL from 'three/tsl';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, Loop, abs, clamp, dot, float, floor, instanceIndex, int, ivec2, ivec3, max, min, mix, renderGroup, sqrt, storageTexture3D, texture3D, textureStore, uint, uniform, vec2, vec3, vec4 } = TSL as Any;

/**
 * The pictures' sizes: texels along each side (not dials: the bake's memory and every reader's scale are made for them). The
 * shape proof's composite (`composite`, 128 cubed) is read by the profile density model alone (`cloudProfile.ts`).
 */
export const CLOUD_NOISE_SIZES = { shape: 128, detail: 32, curl: 128, composite: 128 } as const;

/**
 * How the pictures are made (not dials: a picture changed is a new noise everywhere, and the shape's dials read them as
 * they stand). Frequencies are cells (Worley) or lattice periods (Perlin) across one tile, each a whole number so the
 * tile wraps. `fbm` is the three Worley octaves' shares (coarse to fine, summing to one). `seed` is the session's one
 * fixed seed; each octave and channel adds its own offset to it. `slabs`: the shape volume baked in this many slices
 * of its depth when it is baked in play (8 of 128 deep a frame, about an eighth of the whole bake's card time).
 */
export const CLOUD_NOISE_SPEC = {
  seed: 0x2f6b1c3d,
  shape: { perlinFreq: 4, perlinOctaves: 6, worley: [4, 8, 16] as readonly number[] },
  detail: { worley: [2, 4, 8] as readonly number[] },
  curl: { freq: 4, octaves: 3, scale: 0.35 },
  fbm: [0.625, 0.25, 0.125] as readonly number[],
  slabs: 16,
  /**
   * The shape proof's composite (the 2023 method's four channels, in our own construction): a coarse and a finer wispy channel
   * (a Perlin-Worley turned so it is high where it erodes, then made sparse: most of an edge stands and streaks are torn out of
   * it) and a coarse and a finer billowy channel (Worley's distances summed over three octaves: high between the billows, so
   * eroding by it leaves round billows). The finer of each pair changes faster than its partner by the ratio the 2023 readers
   * measured in the released noise (1.7 for the wisps, 1.3 for the billows: `wispy` 3 to 5 cells a tile, `billowy` 3 to 4).
   * Each pair is then carried from `range` onto 0 to 1, the range measured over 16 slices of the baked volume (the shape
   * proof's notes): the turned Perlin-Worley stands between 0.23 and 0.45 (its 1st and 99th hundredths, median 0.33), so the
   * wisps are read from its median to its 99th (half of every edge left whole: sparse, as the readers measured the released
   * noise's wisps, a mean of 0.13), and the billows' sums, 0.25 to 0.81, are read over that whole spread. Not dials: the noise's
   * own scaling, measured again whenever the noise is changed.
   */
  composite: { wispy: [3, 5] as readonly number[], billowy: [3, 4] as readonly number[], perlinOctaves: 4, wispyRange: [0.33, 0.45] as readonly number[], billowyRange: [0.25, 0.81] as readonly number[] },
} as const;

/** What the noise has done, for `__debug.clouds()` and the tests. */
export const CLOUD_NOISE_STATS = { made: 0, compiled: 0, baked: 0, slabsBaked: 0, mipsBaked: 0, bakeMs: -1, bakeWhere: 'not yet' as 'not yet' | 'screen' | 'play' };

/**
 * The static wave, part 3: the mip levels each volume carries, level 0 the bake's own (the shape's 128 cubed: 8, down to one
 * texel; the detail's 32 cubed: 6). Not dials: the volumes' sizes make them. The curl picture has none (it is read at level 0).
 */
export const CLOUD_NOISE_LEVELS = { shape: 8, detail: 6, composite: 8 } as const;

/** The sizes of a volume's levels after the first (`n` texels a side, `levels` in all): 64, 32, ... 1 for the shape's 128. */
export function mipSizesOf(n: number, levels: number): number[] {
  const out: number[] = [];
  for (let l = 1; l < levels; l++) out.push(Math.max(1, n >> l));
  return out;
}

/**
 * One texel of a level below from its 2 by 2 by 2 block in the level above, as numbers (the node tests' twin of `boxBake`'s
 * graph): the mean of the eight, channel by channel. `at(x, y, z, c)` reads the level above.
 */
export function boxTexelOf(at: (x: number, y: number, z: number, c: number) => number, x: number, y: number, z: number, c: number): number {
  let s = 0;
  for (let k = 0; k < 8; k++) s += at(2 * x + (k & 1), 2 * y + ((k >> 1) & 1), 2 * z + (k >> 2), c);
  return s * 0.125;
}

// ---------------------------------------------------------------- the hash and the two noises, in three's shading language

/**
 * PCG's three-wide step (Jarzynski and Olano 2020, "pcg3d"): three unsigned whole numbers in, three fractions in [0, 1) out.
 * Integer arithmetic alone (wrapping 32-bit), so every card answers the same bits.
 */
export function pcg3Node(ax: Any, ay: Any, az: Any): Any {
  const x0 = ax.mul(uint(1664525)).add(uint(1013904223));
  const y0 = ay.mul(uint(1664525)).add(uint(1013904223));
  const z0 = az.mul(uint(1664525)).add(uint(1013904223));
  const x1 = x0.add(y0.mul(z0));
  const y1 = y0.add(z0.mul(x1));
  const z1 = z0.add(x1.mul(y1));
  const x2 = x1.bitXor(x1.shiftRight(uint(16)));
  const y2 = y1.bitXor(y1.shiftRight(uint(16)));
  const z2 = z1.bitXor(z1.shiftRight(uint(16)));
  const x3 = x2.add(y2.mul(z2));
  const y3 = y2.add(z2.mul(x3));
  const z3 = z2.add(x3.mul(y3));
  return vec3(float(x3), float(y3), float(z3)).mul(1 / 4294967296);
}

/** PCG3D over plain numbers (the node's twin, for the tests): three unsigned whole numbers into `out` as fractions. */
export function pcg3Number(ax: number, ay: number, az: number, out: Float64Array | number[]): void {
  let x = (Math.imul(ax >>> 0, 1664525) + 1013904223) >>> 0;
  let y = (Math.imul(ay >>> 0, 1664525) + 1013904223) >>> 0;
  let z = (Math.imul(az >>> 0, 1664525) + 1013904223) >>> 0;
  x = (x + Math.imul(y, z)) >>> 0;
  y = (y + Math.imul(z, x)) >>> 0;
  z = (z + Math.imul(x, y)) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  y = (y ^ (y >>> 16)) >>> 0;
  z = (z ^ (z >>> 16)) >>> 0;
  x = (x + Math.imul(y, z)) >>> 0;
  y = (y + Math.imul(z, x)) >>> 0;
  z = (z + Math.imul(x, y)) >>> 0;
  out[0] = x / 4294967296;
  out[1] = y / 4294967296;
  out[2] = z / 4294967296;
}

/** A lattice coordinate (a float node holding a whole number, at least −period) wrapped into [0, period), as a `u32`. */
const wrapped = (c: Any, period: Any): Any => uint(int(c.add(period).mod(period)));

/**
 * Worley's cellular noise, the distance to the nearest of one feature point a cell (F1), tiling at `period` cells: `p` in
 * cells (a vec3 node), `seed` a whole number. 27 cells round the point, in the shader's own loop, written once as a function
 * of the program (its every call one call), so the bake's program stays small and compiles quickly.
 */
const worleyFn = /*@__PURE__*/ Fn(([p, period, seed]: Any[]) => {
  const cell = floor(p).toVar();
  const f = p.sub(cell).toVar();
  const best = float(8).toVar();
  Loop(27, ({ i }: Any) => {
    const ox = float(i.mod(3)).sub(1);
    const oy = float(i.div(3).mod(3)).sub(1);
    const oz = float(i.div(9)).sub(1);
    const o = vec3(ox, oy, oz);
    const c = cell.add(o);
    const h = pcg3Node(wrapped(c.x, period).add(seed), wrapped(c.y, period), wrapped(c.z, period));
    const d = o.add(h).sub(f);
    best.assign(min(best, dot(d, d)));
  });
  return sqrt(best);
}).setLayout({ name: 'swgCloudWorley', type: 'float', inputs: [{ name: 'p', type: 'vec3' }, { name: 'period', type: 'float' }, { name: 'seed', type: 'uint' }] });

function worleyNode(p: Any, period: number, seed: number): Any {
  return worleyFn(p, float(period), uint(seed >>> 0));
}

/** Worley noise summed over three octaves from `freq` cells a tile, inverted (one at a cell's middle), in [0, 1]. */
function worleyFbmNode(p: Any, freq: number, seed: number): Any {
  const w = CLOUD_NOISE_SPEC.fbm;
  const a = worleyNode(p.mul(freq), freq, seed);
  const b = worleyNode(p.mul(freq * 2), freq * 2, seed + 101);
  const c = worleyNode(p.mul(freq * 4), freq * 4, seed + 202);
  return clamp(float(1).sub(a.mul(w[0]).add(b.mul(w[1])).add(c.mul(w[2]))), 0, 1);
}

/** The eight corners of a lattice cell. */
const CORNERS: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];

/**
 * Perlin's gradient noise tiling at `period` lattice cells (a random unit-ish gradient a corner from the hash, the quintic
 * fade), in about [−1, 1]: `p` in lattice cells.
 */
const gradientFn = /*@__PURE__*/ Fn(([p, period, seed]: Any[]) => {
  const i0 = floor(p).toVar();
  const f = p.sub(i0).toVar();
  const u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar();
  const n: Any[] = [];
  for (const k of CORNERS) {
    const c = i0.add(vec3(k[0], k[1], k[2]));
    const g = pcg3Node(wrapped(c.x, period).add(seed), wrapped(c.y, period), wrapped(c.z, period)).mul(2).sub(1);
    n.push(dot(g, f.sub(vec3(k[0], k[1], k[2]))).toVar());
  }
  const x00 = mix(n[0], n[1], u.x);
  const x10 = mix(n[2], n[3], u.x);
  const x01 = mix(n[4], n[5], u.x);
  const x11 = mix(n[6], n[7], u.x);
  return mix(mix(x00, x10, u.y), mix(x01, x11, u.y), u.z);
}).setLayout({ name: 'swgCloudGradient', type: 'float', inputs: [{ name: 'p', type: 'vec3' }, { name: 'period', type: 'float' }, { name: 'seed', type: 'uint' }] });

function gradientNode(p: Any, period: number, seed: number): Any {
  return gradientFn(p, float(period), uint(seed >>> 0));
}

/** Gradient noise summed over `octaves` from `freq` a tile, each octave twice the last's frequency at half its share, in about [−1, 1]. */
function gradientFbmNode(p: Any, freq: number, octaves: number, seed: number): Any {
  let sum: Any = float(0);
  let amp = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const fo = freq * 2 ** o;
    sum = sum.add(gradientNode(p.mul(fo), fo, seed + 31 * o).mul(amp));
    norm += amp;
    amp *= 0.5;
  }
  return sum.mul(1 / norm);
}

/** Schneider's remap: `v` carried from [l0, h0] to [l1, h1]. */
const remap = (v: Any, l0: Any, h0: Any, l1: Any, h1: Any): Any => l1.add(v.sub(l0).mul(h1.sub(l1)).div(max(h0.sub(l0), 1e-5)));

// ---------------------------------------------------------------- the bake

/** The session's noise: its pictures, their compute nodes and how far the bake has come. */
export class CloudNoise {
  readonly shape: Storage3DTexture;
  readonly detail: Storage3DTexture;
  readonly curl: StorageTexture;
  /**
   * The shape proof: the profile model's noise composite (wispy, wispy finer, billowy, billowy finer: each high where it
   * erodes), 128 cubed with its mips, baked beside the others whatever the model (the switch is live, so both programs read
   * pictures that are there), read by the profile's program alone.
   */
  readonly composite: Storage3DTexture;
  /**
   * The composite's four channels' means over the whole volume (its last level, one texel: the mean of every texel), read back
   * once after the bake (`readMeans`): the light march's forms take the noise at its mean. A half each until it lands.
   */
  readonly means = new Float64Array([0.5, 0.5, 0.5, 0.5]);
  meansRead = false;
  /** The shape volume's compute for one slab (`slab.x` its first depth), the detail's and the curl's whole. */
  private readonly shapeNode: Any;
  private readonly detailNode: Any;
  private readonly curlNode: Any;
  /** The shape proof: the composite's compute for one slab (the shape's slab, the same `slab.x`). */
  private readonly compositeNode: Any;
  /** The composite's last level's own volume (one texel), the mean read back. */
  private compositeLast: Storage3DTexture | null = null;
  private meansAsked = false;
  /** The slab's first texel row in depth (x), written in place. */
  private readonly slab = new THREE.Vector4(0.5, 0, 0, 0);
  private readonly renderer: Any;
  private compiling: Promise<void> | null = null;
  private compiledOnce = false;
  /**
   * The static wave, part 3: each mip level after the first, shape's then detail's: its own plain volume (`scratch`, written by
   * its compute `node`, the mean of each 2 by 2 by 2 block of the level above), then copied into the mipped volume's level
   * (`level`) whole (`box`).
   */
  private readonly mips: { node: Any; scratch: Storage3DTexture; into: Storage3DTexture; level: number; box: THREE.Box3 }[] = [];
  private readonly origin = new THREE.Vector3(0, 0, 0);
  /** Slabs of the shape volume baked so far (all of them, the detail and curl, and the mips: `baked`). */
  slabsDone = 0;
  detailDone = false;
  mipsDone = false;

  constructor(renderer: Any) {
    this.renderer = renderer;
    const S = CLOUD_NOISE_SIZES;
    // The static wave, part 3: both volumes carry their whole mip chains (`generateMipmaps` sizes the chain; three never makes
    // them, `mipmapsAutoUpdate` off: the bake's box filter does), read trilinearly at a level chosen by the pixel's footprint.
    const vol = (n: number, name: string, mipped: boolean): Storage3DTexture => {
      const t = new Storage3DTexture(n, n, n);
      t.type = THREE.UnsignedByteType;
      t.format = THREE.RGBAFormat;
      t.minFilter = mipped ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = (t as Any).wrapR = THREE.RepeatWrapping;
      t.generateMipmaps = mipped;
      t.mipmapsAutoUpdate = false;
      t.name = name;
      return t;
    };
    this.shape = vol(S.shape, 'clouds-shape-noise', true);
    this.detail = vol(S.detail, 'clouds-detail-noise', true);
    // The shape proof: the composite, mipped as the static wave's volumes are.
    this.composite = vol(S.composite, 'clouds-composite-noise', true);
    for (const [into, n, levels, tag] of [
      [this.shape, S.shape, CLOUD_NOISE_LEVELS.shape, 'shape'],
      [this.detail, S.detail, CLOUD_NOISE_LEVELS.detail, 'detail'],
      [this.composite, S.composite, CLOUD_NOISE_LEVELS.composite, 'composite'],
    ] as const) {
      const sizes = mipSizesOf(n, levels);
      let src: Storage3DTexture = into;
      for (let l = 1; l < levels; l++) {
        const m = sizes[l - 1];
        const scratch = vol(m, `clouds-${tag}-noise-level${l}`, false);
        scratch.minFilter = scratch.magFilter = THREE.NearestFilter;
        this.mips.push({ node: boxBake(src, scratch, m), scratch, into, level: l, box: new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(m, m, m)) });
        src = scratch;
      }
      if (tag === 'composite') this.compositeLast = src;
    }
    const curl = new StorageTexture(S.curl, S.curl);
    curl.type = THREE.UnsignedByteType;
    curl.format = THREE.RGBAFormat;
    curl.minFilter = curl.magFilter = THREE.LinearFilter;
    curl.wrapS = curl.wrapT = THREE.RepeatWrapping;
    curl.generateMipmaps = false;
    curl.name = 'clouds-curl-noise';
    this.curl = curl;
    const slabU = uniform(this.slab).setGroup(renderGroup);
    this.shapeNode = shapeBake(this.shape, slabU);
    this.detailNode = detailBake(this.detail);
    this.curlNode = curlBake(this.curl);
    this.compositeNode = compositeBake(this.composite, slabU);
    CLOUD_NOISE_STATS.made++;
  }

  /** Every slab, the detail and the curl baked, and both volumes' mips. */
  get baked(): boolean {
    return this.detailDone && this.mipsDone && this.slabsDone >= CLOUD_NOISE_SPEC.slabs;
  }

  /** The computes' pipelines (the three bakes' and every mip level's) made off the frame (`compileComputeAsync`): asked once, answered by every later call. */
  compile(): Promise<void> {
    if (!this.compiling) {
      const r = this.renderer;
      const jobs: Promise<unknown>[] = [];
      if (typeof r.compileComputeAsync === 'function') {
        for (const n of [this.shapeNode, this.detailNode, this.curlNode, this.compositeNode, ...this.mips.map((m) => m.node)]) jobs.push(Promise.resolve(r.compileComputeAsync(n)).catch(() => {}));
      }
      this.compiling = Promise.all(jobs).then(() => {
        this.compiledOnce = true;
        CLOUD_NOISE_STATS.compiled++;
      });
    }
    return this.compiling;
  }

  /** Whether the computes' pipelines have landed (a compute drawn before it lands throws in the frame: `webgpu.md`). */
  get compiled(): boolean {
    return this.compiledOnce;
  }

  /**
   * Behind a loading screen: the computes compiled, every slab, the detail and the curl dispatched, and the card waited on,
   * so `CLOUD_NOISE_STATS.bakeMs` is the bake's own time on the card (from the first dispatch to the queue's work done).
   */
  async bakeAll(): Promise<void> {
    await this.compile();
    if (this.baked) return;
    const r = this.renderer;
    const t0 = performance.now();
    while (this.slabsDone < CLOUD_NOISE_SPEC.slabs) this.dispatchSlab();
    if (!this.detailDone) this.dispatchRest();
    if (!this.mipsDone) this.dispatchMips();
    const dev = r.backend?.device;
    if (dev?.queue?.onSubmittedWorkDone) await dev.queue.onSubmittedWorkDone();
    CLOUD_NOISE_STATS.bakeMs = performance.now() - t0;
    CLOUD_NOISE_STATS.bakeWhere = 'screen';
    CLOUD_NOISE_STATS.baked++;
    await this.readMeans();
  }

  /**
   * The shape proof: the composite's channel means read back once, never in a frame (the console's read-back's way, raced
   * against ten seconds): its last level's own volume is one texel, the box mean of every level above it, so the mean of the
   * whole volume to the rounding of each level. Written into `means`, which the march's light forms read.
   */
  async readMeans(): Promise<void> {
    if (this.meansAsked || !this.mipsDone || !this.compositeLast) return;
    this.meansAsked = true;
    const r = this.renderer;
    if (typeof r.backend?.copyTextureToBuffer !== 'function') return;
    try {
      const raw = await Promise.race([r.backend.copyTextureToBuffer(this.compositeLast, 0, 0, 1, 1, 0), new Promise<never>((_, no) => setTimeout(() => no(new Error('no answer in 10 s')), 10000))]);
      const b = new Uint8Array(raw.buffer, raw.byteOffset, 4);
      for (let c = 0; c < 4; c++) this.means[c] = b[c] / 255;
      this.meansRead = true;
    } catch {
      // A half each stays (the light forms' noise at its middle, as today's light march takes its erosion).
    }
  }

  /**
   * In play, once a frame while not whole: one slab, or the detail and the curl last, only once the pipelines have landed
   * (asked here the first time). Answers whether the bake is whole. Allocates nothing once compiled.
   */
  bakeStep(): boolean {
    if (this.baked) return true;
    if (!this.compiledOnce) {
      void this.compile();
      return false;
    }
    if (this.slabsDone < CLOUD_NOISE_SPEC.slabs) this.dispatchSlab();
    else if (!this.detailDone) this.dispatchRest();
    else if (!this.mipsDone) {
      this.dispatchMips();
      CLOUD_NOISE_STATS.bakeWhere = 'play';
      CLOUD_NOISE_STATS.baked++;
      void this.readMeans();
    }
    return this.baked;
  }

  /**
   * The static wave, part 3: every mip level of both volumes, coarser from finer: each level's compute writes its own volume
   * from the level above (the mipped volume's level 0 for the first, the last level's own volume after), and the level is
   * copied into the mipped volume whole. The queue keeps the order (each compute and copy is submitted in turn).
   */
  private dispatchMips(): void {
    const r = this.renderer;
    for (const m of this.mips) {
      r.compute(m.node);
      r.copyTextureToTexture(m.scratch, m.into, m.box, this.origin, 0, m.level);
    }
    this.mipsDone = true;
    CLOUD_NOISE_STATS.mipsBaked++;
  }

  private dispatchSlab(): void {
    const per = CLOUD_NOISE_SIZES.shape / CLOUD_NOISE_SPEC.slabs;
    this.slab.x = this.slabsDone * per;
    this.renderer.compute(this.shapeNode);
    // The shape proof: the composite's slab beside the shape's (the same depths, the same slab number).
    this.renderer.compute(this.compositeNode);
    this.slabsDone++;
    CLOUD_NOISE_STATS.slabsBaked++;
  }

  private dispatchRest(): void {
    this.renderer.compute(this.detailNode);
    this.renderer.compute(this.curlNode);
    this.detailDone = true;
  }

  /** What `__debug.clouds()` says of the noise. */
  report(): Record<string, unknown> {
    const S = CLOUD_NOISE_SIZES;
    // The mipped volumes hold 8/7 of their first level; each level's own volume beside them as much again.
    const vol = (n: number): number => n ** 3 * 4 * (8 / 7) * 2;
    return {
      sizes: `shape ${S.shape}³ (${CLOUD_NOISE_LEVELS.shape} levels), detail ${S.detail}³ (${CLOUD_NOISE_LEVELS.detail} levels), composite ${S.composite}³ (${CLOUD_NOISE_LEVELS.composite} levels) (RGBA, 8 bits a channel), curl ${S.curl}²`,
      memoryMB: Number(((vol(S.shape) - S.shape ** 3 * 4 + vol(S.detail) - S.detail ** 3 * 4 + vol(S.composite) - S.composite ** 3 * 4 + S.curl ** 2 * 4) / 1048576).toFixed(2)),
      compositeMeans: { wispy: +this.means[0].toFixed(3), wispyFine: +this.means[1].toFixed(3), billowy: +this.means[2].toFixed(3), billowyFine: +this.means[3].toFixed(3), read: this.meansRead },
      landed: this.compiledOnce,
      slabs: `${this.slabsDone} of ${CLOUD_NOISE_SPEC.slabs}`,
      mips: this.mipsDone,
      whole: this.baked,
      stats: { ...CLOUD_NOISE_STATS },
    };
  }

  dispose(): void {
    this.shape.dispose();
    this.detail.dispose();
    this.curl.dispose();
    this.composite.dispose();
    for (const m of this.mips) m.scratch.dispose();
  }
}

/** The shape volume's compute for one slab of `128 / slabs` texels deep, one invocation a texel. */
function shapeBake(out: Storage3DTexture, slab: Any): Any {
  const N = CLOUD_NOISE_SIZES.shape;
  const per = N / CLOUD_NOISE_SPEC.slabs;
  const sp = CLOUD_NOISE_SPEC.shape;
  const seed = CLOUD_NOISE_SPEC.seed;
  return Fn(() => {
    const idx = instanceIndex;
    const ix = idx.mod(N);
    const iy = idx.div(N).mod(N);
    const iz = idx.div(N * N).add(uint(int(slab.x)));
    const p = vec3(float(ix), float(iy), float(iz)).add(0.5).mul(1 / N).toVar('swgCloudNoiseP');
    // The billows: gradient noise in [0, 1], dilated by the coarsest Worley octaves (Schneider's Perlin-Worley).
    const perlin = clamp(gradientFbmNode(p, sp.perlinFreq, sp.perlinOctaves, seed).mul(0.5).add(0.5), 0, 1).toVar('swgCloudNoisePn');
    const w0 = worleyFbmNode(p, sp.worley[0], seed + 1000).toVar('swgCloudNoiseW0');
    const pw = clamp(remap(perlin, w0.sub(1), float(1), float(0), float(1)), 0, 1);
    const w1 = worleyFbmNode(p, sp.worley[1], seed + 2000);
    const w2 = worleyFbmNode(p, sp.worley[2], seed + 3000);
    const store = storageTexture3D(out, ivec3(int(ix), int(iy), int(iz)), vec4(pw, w0, w1, w2));
    store.toWriteOnly();
    store.toStack();
  })().compute((N * N * per), [64]);
}

/** The detail volume's compute, one invocation a texel. */
function detailBake(out: Storage3DTexture): Any {
  const N = CLOUD_NOISE_SIZES.detail;
  const dp = CLOUD_NOISE_SPEC.detail;
  const seed = CLOUD_NOISE_SPEC.seed + 5000;
  return Fn(() => {
    const idx = instanceIndex;
    const ix = idx.mod(N);
    const iy = idx.div(N).mod(N);
    const iz = idx.div(N * N);
    const p = vec3(float(ix), float(iy), float(iz)).add(0.5).mul(1 / N).toVar('swgCloudNoiseQ');
    const a = worleyFbmNode(p, dp.worley[0], seed);
    const b = worleyFbmNode(p, dp.worley[1], seed + 1000);
    const c = worleyFbmNode(p, dp.worley[2], seed + 2000);
    const store = storageTexture3D(out, ivec3(int(ix), int(iy), int(iz)), vec4(a, b, c, 1));
    store.toWriteOnly();
    store.toStack();
  })().compute(N * N * N, [64]);
}

/**
 * The shape proof: the noise composite's compute for one slab of `128 / slabs` texels deep, one invocation a texel. Each channel
 * is high where it takes cloud away (`cloudProfile.ts`' `ProfileIn`):
 *   - r, g: the wisps, coarse and finer: a Perlin-Worley (the shape volume's own rule at `wispy` cells a tile) turned over, so it
 *     is high between its blobs, then made sparse (read from `sparse` up), so most of an edge stands and streaks are torn out;
 *   - b, a: the billows, coarse and finer: Worley's distances summed over three octaves from `billowy` cells a tile, high
 *     between the cells, so eroding by it leaves round billows standing.
 * The method is the 2023 talk's (as its readers took it, `nubis-close\cubed.md` H2), built here from our own noises.
 */
function compositeBake(out: Storage3DTexture, slab: Any): Any {
  const N = CLOUD_NOISE_SIZES.composite;
  const per = N / CLOUD_NOISE_SPEC.slabs;
  const cp = CLOUD_NOISE_SPEC.composite;
  const seed = CLOUD_NOISE_SPEC.seed + 13000;
  const wispyOf = (p: Any, f: number, s: number): Any => {
    const perlin = clamp(gradientFbmNode(p, f, cp.perlinOctaves, s).mul(0.5).add(0.5), 0, 1);
    const w = worleyFbmNode(p, f, s + 500);
    const pw = clamp(remap(perlin, w.sub(1), float(1), float(0), float(1)), 0, 1);
    return clamp(remap(float(1).sub(pw), float(cp.wispyRange[0]), float(cp.wispyRange[1]), float(0), float(1)), 0, 1);
  };
  const billowyOf = (p: Any, f: number, s: number): Any => clamp(remap(float(1).sub(worleyFbmNode(p, f, s)), float(cp.billowyRange[0]), float(cp.billowyRange[1]), float(0), float(1)), 0, 1);
  return Fn(() => {
    const idx = instanceIndex;
    const ix = idx.mod(N);
    const iy = idx.div(N).mod(N);
    const iz = idx.div(N * N).add(uint(int(slab.x)));
    const p = vec3(float(ix), float(iy), float(iz)).add(0.5).mul(1 / N).toVar('swgCloudNoiseK');
    const r = wispyOf(p, cp.wispy[0], seed).toVar('swgCloudNoiseKr');
    const g = wispyOf(p, cp.wispy[1], seed + 1000).toVar('swgCloudNoiseKg');
    const b = billowyOf(p, cp.billowy[0], seed + 2000).toVar('swgCloudNoiseKb');
    const a = billowyOf(p, cp.billowy[1], seed + 3000);
    const store = storageTexture3D(out, ivec3(int(ix), int(iy), int(iz)), vec4(r, g, b, a));
    store.toWriteOnly();
    store.toStack();
  })().compute(N * N * per, [64]);
}

/** The curl picture's compute: the curl of a tiling gradient noise by central differences, stored about a half. */
function curlBake(out: StorageTexture): Any {
  const N = CLOUD_NOISE_SIZES.curl;
  const cp = CLOUD_NOISE_SPEC.curl;
  const seed = CLOUD_NOISE_SPEC.seed + 9000;
  return Fn(() => {
    const idx = instanceIndex;
    const ix = idx.mod(N);
    const iy = idx.div(N);
    const p = vec2(float(ix), float(iy)).add(0.5).mul(1 / N).toVar('swgCloudNoiseC');
    const e = 1 / N;
    const at = (dx: number, dy: number): Any => gradientFbmNode(vec3(p.x.add(dx), p.y.add(dy), float(0.5 / N)), cp.freq, cp.octaves, seed);
    const dndx = at(e, 0).sub(at(-e, 0)).mul(1 / (2 * e));
    const dndy = at(0, e).sub(at(0, -e)).mul(1 / (2 * e));
    // The curl of a scalar field in the plane: (dN/dy, −dN/dx), scaled into about [−1, 1] by the field's frequency.
    const k = cp.scale / cp.freq;
    const cx = clamp(dndy.mul(k), -1, 1);
    const cy = clamp(dndx.mul(-k), -1, 1);
    const store = textureStore(out, ivec2(int(ix), int(iy)), vec4(cx.mul(0.5).add(0.5), cy.mul(0.5).add(0.5), abs(cx).add(abs(cy)).mul(0.5), 1));
    store.toWriteOnly();
    store.toStack();
  })().compute(N * N, [64]);
}

/**
 * The static wave, part 3: a mip level's compute, one invocation a texel of `out` (`n` a side): the mean of the 2 by 2 by 2 block
 * of `src`'s level 0 under it (`boxTexelOf`'s rule). The blocks are aligned, so a tiling volume's levels tile too.
 */
function boxBake(src: Storage3DTexture, out: Storage3DTexture, n: number): Any {
  const read = texture3D(src);
  return Fn(() => {
    const idx = instanceIndex;
    const ix = int(idx.mod(n));
    const iy = int(idx.div(n).mod(n));
    const iz = int(idx.div(n * n));
    const at = ivec3(ix.mul(2), iy.mul(2), iz.mul(2)).toVar('swgCloudMipAt');
    let sum: Any = vec4(0);
    for (let k = 0; k < 8; k++) sum = sum.add(vec4(read.load(at.add(ivec3(k & 1, (k >> 1) & 1, k >> 2))).level(0)));
    const store = storageTexture3D(out, ivec3(ix, iy, iz), sum.mul(0.125));
    store.toWriteOnly();
    store.toStack();
  })().compute(n * n * n, [64]);
}

/** The session's one noise (made at the first ask, with the clouds on). */
let NOISE: CloudNoise | null = null;

export function cloudNoise(renderer: Any): CloudNoise {
  if (!NOISE) NOISE = new CloudNoise(renderer);
  return NOISE;
}

/** The noise if it has been made (the console's), never making it. */
export function cloudNoiseNow(): CloudNoise | null {
  return NOISE;
}
