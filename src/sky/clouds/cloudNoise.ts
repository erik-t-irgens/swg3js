// The clouds' noise on WebGPU (the GPU port's pass 3, wave 1, maker V; the design's 2.2): the curl picture, 128 square, baked on
// compute from a fixed seed behind the loading screen: the curl of a two-dimensional gradient noise, which warps the map's read
// (`cloudMarch.ts`' `cutReadAt`). His recipe's own noise volumes are `cloudRecipeGpu.ts`'.
//
// The picture tiles in every direction (each octave's lattice wraps at its own period), so the march reads it at any place with
// no seam. The method is the published one (Perlin 2002's quintic fade), written here from that paper; nothing is lifted from
// any other program. Every lattice corner's gradient is an integer hash (PCG, Jarzynski and Olano, JCGT 2020) of its
// whole-number place and a fixed seed, so every card bakes the same picture to the last bit of the hash.
//
// Made once a session, only when the clouds are on: with the switch off nothing here is made, so the frame is the base's.
// Behind a loading screen it is baked at once; switched on in play, its pipeline is compiled first off the frame and the bake
// dispatched in the first frame after, and the clouds draw only once it is done. Nothing here is loaded on the WebGL path.

import * as THREE from 'three';
import { StorageTexture } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { markCloudComputes } from '../../core/gpu/bindingCensus.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { Fn, abs, clamp, dot, float, floor, instanceIndex, int, ivec2, mix, textureStore, uint, vec2, vec3, vec4 } = TSL as Any;

/** The picture's size: texels along each side (not a dial: the bake's memory and the reader's scale are made for it). */
export const CLOUD_NOISE_SIZES = { curl: 128 } as const;

/**
 * How the picture is made (not dials: a picture changed is a new noise everywhere). Frequencies are lattice periods across one
 * tile, each a whole number so the tile wraps. `seed` is the session's one fixed seed; each octave adds its own offset to it.
 */
export const CLOUD_NOISE_SPEC = {
  seed: 0x2f6b1c3d,
  curl: { freq: 4, octaves: 3, scale: 0.35 },
} as const;

/** What the noise has done, for `__debug.clouds()` and the tests. */
export const CLOUD_NOISE_STATS = { made: 0, compiled: 0, baked: 0, bakeMs: -1, bakeWhere: 'not yet' as 'not yet' | 'screen' | 'play' };

// ---------------------------------------------------------------- the hash and the gradient noise, in three's shading language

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

/**
 * PCG3D over plain numbers (the node's twin, for the tests): three unsigned whole numbers into `out` as fractions. It lives in
 * the pure `cloudRecipe.ts` since his recipe's noise twin runs it in node without three; one function, re-exported here.
 */
export { pcg3Number } from './cloudRecipe.ts';

/** A lattice coordinate (a float node holding a whole number, at least −period) wrapped into [0, period), as a `u32`. */
const wrapped = (c: Any, period: Any): Any => uint(int(c.add(period).mod(period)));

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

// ---------------------------------------------------------------- the bake

/** The session's noise: its picture, its compute node and whether the bake is done. */
export class CloudNoise {
  readonly curl: StorageTexture;
  private readonly curlNode: Any;
  private readonly renderer: Any;
  private compiling: Promise<void> | null = null;
  private compiledOnce = false;
  /** Whether the curl is baked (`baked`). */
  curlDone = false;

  constructor(renderer: Any) {
    this.renderer = renderer;
    const S = CLOUD_NOISE_SIZES;
    const curl = new StorageTexture(S.curl, S.curl);
    curl.type = THREE.UnsignedByteType;
    curl.format = THREE.RGBAFormat;
    curl.minFilter = curl.magFilter = THREE.LinearFilter;
    curl.wrapS = curl.wrapT = THREE.RepeatWrapping;
    curl.generateMipmaps = false;
    curl.name = 'clouds-curl-noise';
    this.curl = curl;
    this.curlNode = curlBake(this.curl);
    CLOUD_NOISE_STATS.made++;
  }

  /** The curl baked. */
  get baked(): boolean {
    return this.curlDone;
  }

  /** The compute's pipeline made off the frame (`compileComputeAsync`): asked once, answered by every later call. */
  compile(): Promise<void> {
    if (!this.compiling) {
      const r = this.renderer;
      const jobs: Promise<unknown>[] = [];
      if (typeof r.compileComputeAsync === 'function') {
        // (The clouds' consolidation, C1.1: marked for the census as `fx.gpu.clouds.noise` (not named: a name would enter the program's text), whose failure stands the clouds down.)
        const nodes = [this.curlNode];
        markCloudComputes(nodes, 'noise');
        for (const n of nodes) jobs.push(Promise.resolve(r.compileComputeAsync(n)).catch(() => {}));
      }
      this.compiling = Promise.all(jobs).then(() => {
        this.compiledOnce = true;
        CLOUD_NOISE_STATS.compiled++;
      });
    }
    return this.compiling;
  }

  /** Whether the compute's pipeline has landed (a compute drawn before it lands throws in the frame: `webgpu.md`). */
  get compiled(): boolean {
    return this.compiledOnce;
  }

  /**
   * Behind a loading screen: the compute compiled, the curl dispatched, and the card waited on, so `CLOUD_NOISE_STATS.bakeMs` is
   * the bake's own time on the card (from the dispatch to the queue's work done).
   */
  async bakeAll(): Promise<void> {
    await this.compile();
    if (this.baked) return;
    const r = this.renderer;
    const t0 = performance.now();
    this.dispatchCurl();
    const dev = r.backend?.device;
    if (dev?.queue?.onSubmittedWorkDone) await dev.queue.onSubmittedWorkDone();
    CLOUD_NOISE_STATS.bakeMs = performance.now() - t0;
    CLOUD_NOISE_STATS.bakeWhere = 'screen';
    CLOUD_NOISE_STATS.baked++;
  }

  /**
   * In play, once a frame while not done: the curl, only once the pipeline has landed (asked here the first time). Answers whether
   * the bake is done. Allocates nothing once compiled.
   */
  bakeStep(): boolean {
    if (this.baked) return true;
    if (!this.compiledOnce) {
      void this.compile();
      return false;
    }
    this.dispatchCurl();
    CLOUD_NOISE_STATS.bakeWhere = 'play';
    CLOUD_NOISE_STATS.baked++;
    return true;
  }

  private dispatchCurl(): void {
    this.renderer.compute(this.curlNode);
    this.curlDone = true;
  }

  /** What `__debug.clouds()` says of the noise. */
  report(): Record<string, unknown> {
    const S = CLOUD_NOISE_SIZES;
    return {
      sizes: `curl ${S.curl}² (RGBA, 8 bits a channel)`,
      memoryMB: Number(((S.curl ** 2 * 4) / 1048576).toFixed(2)),
      landed: this.compiledOnce,
      whole: this.baked,
      stats: { ...CLOUD_NOISE_STATS },
    };
  }

  dispose(): void {
    this.curl.dispose();
  }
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

/** The session's one noise (made at the first ask, with the clouds on). */
let NOISE: CloudNoise | null = null;

export function cloudNoise(renderer: Any): CloudNoise {
  if (!NOISE) NOISE = new CloudNoise(renderer);
  return NOISE;
}
