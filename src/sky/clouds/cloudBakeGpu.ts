// Row 24a's item 3: the light bake on the card (its pure part, the grids' layout and cadence, is `cloudBake.ts`; its three computes
// are built by the march's module, `cloudMarch.ts`' `bakeComputes`, from the very functions the march's density and light steps
// are, and handed in here). This holds the three pictures, the lines' uniform, the frame's dispatches and the read-back.
//
// The pictures are storage textures written on compute (`storageTexture3D(...).toWriteOnly().toStack()`, half floats, linear,
// wrapped across as the rings are and clamped up), read by the depth compute (the densities), by the march's bake programs and the
// light's compute (the depths) and by every lit program and the haze (the light), each reader's read one filtered tap. A frame's lines
// go in chunks of `BAKE_LINES_MOST`: every chunk's densities, then every chunk's depths (a cell's march reads its neighbours'
// densities), then every chunk's light (a cell's blend reads its neighbours' depths), every dispatch sized by a kept array written in
// place (`computeKernel`, three's dispatch with no count), so a frame allocates nothing.

import * as THREE from 'three/webgpu';
import { Storage3DTexture } from 'three/webgpu';
import { BAKE_D, BAKE_GRIDS, BAKE_IN, BAKE_L, BAKE_LINES, BAKE_LINES_MOST, BAKE_N, BAKE_OUT, BAKE_R, bakeFrame } from './cloudBake.ts';
import { timerMs } from '../../core/gpu/gpuTimer.ts';
import { censusNow, markCloudComputes } from '../../core/gpu/bindingCensus.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Three's `GPUTimer` (r188's; not yet in the 0.187 type declarations), as `gpuTimer.ts` reaches it: the console's timing of the bake. */
const GPUTimer = (THREE as Any).GPUTimer as new (renderer: Any) => { begin(): void; end(): Promise<number | { delta: number } | null> };
/** A frame the bake dispatched nothing in, timed (made once). */
const BAKE_NONE: Promise<number> = Promise.resolve(0);

/** The bake's frame on the card: single uniforms the computes and the bake programs read (`renderGroup`, written in place). */
export interface BakeUniforms {
  /** The near grid: (its centre cell's x and z less the camera's, metres; the centre's stored column and row, 0 to 255). */
  bk0: THREE.Vector4;
  /** The far grid's, the same. */
  bk1: THREE.Vector4;
  /** (the floor, world metres; the near cell; the far cell; the grids' top, world metres). */
  bk2: THREE.Vector4;
  /** (lines in this dispatch; the long shadows' reach cap, metres; the sky's openness's strength; the grids' upward stretch, a slice's
   * height over its cell, 1 but where the stack's top stands over 13 km). */
  bk3: THREE.Vector4;
  /** The lines of this dispatch: (axis, stored index, 0, 0), `BAKE_LINES_MOST` of them. */
  lines: THREE.Vector4[];
}

export function newBakeUniforms(): BakeUniforms {
  const v = (): THREE.Vector4 => new THREE.Vector4(0.5, 0.5, 0.5, 0.5);
  return { bk0: v(), bk1: v(), bk2: v(), bk3: v(), lines: Array.from({ length: BAKE_LINES_MOST }, () => new THREE.Vector4(0, 0, 0, 0)) };
}

/** The session's one set (every chain's pass reads the same objects). */
export const BAKE_U: BakeUniforms = newBakeUniforms();

/** What the bake's report says (`__debug.clouds()`): counts since the start, the card's memory. */
export const BAKE_STATS = { frames: 0, dispatches: 0, lines: 0, valid: 0, built: 0, landed: 0, warmMs: -1, megabytes: 0, quick: 0 };

function volume(depth: number, name: string): Storage3DTexture {
  const t = new Storage3DTexture(BAKE_N, BAKE_N, depth);
  t.name = name;
  t.type = THREE.HalfFloatType;
  t.format = THREE.RGBAFormat;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  (t as Any).wrapR = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = false;
  return t;
}

/** The bake's three pictures (made once a session; the card's memory is taken at their first dispatch). */
export const BAKE_PICTURES = (() => {
  let d: Storage3DTexture | null = null;
  let r: Storage3DTexture | null = null;
  let l: Storage3DTexture | null = null;
  return {
    get densities(): Storage3DTexture {
      return (d ??= volume(BAKE_D.depth, 'fx.gpu.clouds.bake.densities'));
    },
    get depths(): Storage3DTexture {
      return (r ??= volume(BAKE_R.depth, 'fx.gpu.clouds.bake.depths'));
    },
    get light(): Storage3DTexture {
      return (l ??= volume(BAKE_L.depth, 'fx.gpu.clouds.bake.light'));
    },
  };
})();
BAKE_STATS.megabytes = Math.round((BAKE_N * BAKE_N * (BAKE_D.depth + BAKE_R.depth + BAKE_L.depth) * 8) / 1e5) / 10;
/** The lines the light's compute works for each line baked: it and the one on each side, whose blends read its depths. */
export const BAKE_LIGHT_WIDE = 3;

/**
 * The bake's computes and their frame. Made by the clouds' pass once its graphs exist, with the three compute nodes built by the march's
 * module; compiled off the frame (`compile`), dispatched only once landed (a compute drawn before it lands throws in the frame).
 */
export class CloudBake {
  /** The densities' compute drawn now: the plain one, or its twin with a hero storm in it (`hero`). */
  dens: Any;
  private readonly plainDens: Any;
  readonly depth: Any;
  /** The light's compute drawn now: the plain one, or its twin with the high clouds' sheet in the light's way (`sheet`). */
  light: Any;
  private readonly lights: readonly [Any, Any];
  /** The dispatch's workgroups, written in place: (lines times a line's texels over 64, 1, 1). */
  private readonly dispatchD: [number, number, number] = [1, 1, 1];
  private readonly dispatchR: [number, number, number] = [1, 1, 1];
  private readonly dispatchL: [number, number, number] = [1, 1, 1];
  landed = false;
  private compiling: Promise<void> | null = null;

  constructor(dens: Any, depth: Any, light: Any, lightSheet: Any = null) {
    this.dens = dens;
    this.plainDens = dens;
    this.depth = depth;
    this.light = light;
    this.lights = [light, lightSheet];
    BAKE_STATS.built++;
  }

  /** Which of the two the lines baked from now on are lit by: the sheet's twin while a sheet stands (`SHEET_NOW.on`). Both are compiled together. */
  sheet(on: boolean): void {
    this.light = on && this.lights[1] !== null ? this.lights[1] : this.lights[0];
  }
  /**
   * Which densities the lines baked from now on are worked by: a hero storm's twin while one is drawn (made, compiled and let go of by the pass, with the hero's
   * other programs), or the plain ones (null). Called in the frame that draws the hero's own program, so the light and the shade never miss the storm they belong to.
   */
  hero(dens: Any): void {
    this.dens = dens !== null ? dens : this.plainDens;
  }

  /** The computes compiled off the frame; answers their landing. */
  compile(renderer: Any): Promise<void> {
    if (this.compiling) return this.compiling;
    const t0 = performance.now();
    // (The clouds' consolidation, C1.1: marked for the census as `fx.gpu.clouds.bake` (not named: a name would enter the program's text).)
    const all = [this.dens, this.depth, ...this.lights.filter((l) => l !== null)];
    markCloudComputes(all, 'bake');
    this.compiling = Promise.resolve(renderer.compileComputeAsync(all)).then(() => {
      this.landed = true;
      BAKE_STATS.landed++;
      BAKE_STATS.warmMs = performance.now() - t0;
      // (C1.1: a compute the card refused stands the clouds down.)
      censusNow(renderer);
    });
    return this.compiling;
  }

  /**
   * Debugging's (the proofs' read-back): the grids held as they stand, no row baked again, the march still reading them; and the whole
   * of both grids baked at once (`wholeNow`), so a read-back holds densities and the depths and light worked from those very densities.
   * The quick first sweep behind the loading screen is the same whole bake (`frame`, `BAKE_QUICK`).
   */
  held = false;
  wholeNow(renderer: Any): void {
    if (!this.landed) return;
    const u = BAKE_U;
    for (let pass = 0; pass < 3; pass++) {
      for (let at = 0; at < BAKE_N; at += BAKE_LINES_MOST) {
        for (let i = 0; i < BAKE_LINES_MOST; i++) {
          u.lines[i].x = 0;
          u.lines[i].y = at + i;
        }
        u.bk3.x = BAKE_LINES_MOST;
        if (pass === 0) {
          this.dispatchD[0] = (BAKE_LINES_MOST * BAKE_N * BAKE_D.depth) / 64;
          renderer.compute(this.dens, this.dispatchD);
        } else if (pass === 1) {
          this.dispatchR[0] = (BAKE_LINES_MOST * BAKE_N * BAKE_R.depth) / 64;
          renderer.compute(this.depth, this.dispatchR);
        } else {
          this.dispatchL[0] = (BAKE_LINES_MOST * BAKE_LIGHT_WIDE * BAKE_N * BAKE_L.depth) / 64;
          renderer.compute(this.light, this.dispatchL);
        }
      }
    }
  }

  /**
   * The frame's bake: the cadence's lines (`bakeFrame`, its inputs in `BAKE_IN`, written by the caller), dispatched in chunks, every
   * chunk's densities, then its depths, then its light. Answers whether the grids are valid (the march may read them). Allocates nothing.
   */
  frame(renderer: Any): boolean {
    // (Not landed, nothing is baked and the cadence waits: it starts afresh, invalid, at the first frame it runs.)
    if (!this.landed) return false;
    if (this.held) {
      if (this.timing) this.spans.push(BAKE_NONE);
      return BAKE_OUT[1] > 0.5;
    }
    bakeFrame();
    BAKE_STATS.frames++;
    // Row 24a's close: the quick first sweep behind the loading screen (`BAKE_QUICK`), both grids whole this frame (no line besides).
    if (BAKE_OUT[7] > 0.5) {
      this.wholeNow(renderer);
      BAKE_STATS.quick++;
      BAKE_STATS.dispatches += (3 * BAKE_N) / BAKE_LINES_MOST;
      BAKE_STATS.lines += BAKE_N;
    }
    const n = BAKE_OUT[0];
    const valid = BAKE_OUT[1] > 0.5;
    const u = BAKE_U;
    // The console's timing (`time`): one span of three's timer round the frame's dispatches, a frame with none timed as nought.
    if (this.timing) {
      if (n > 0) {
        this.timer ??= new GPUTimer(renderer);
        this.timer.begin();
      } else this.spans.push(BAKE_NONE);
    }
    // Densities for every chunk first, then the depths (a cell's march reads its neighbours' densities, this frame's lines among them),
    // then the light (a cell's blend reads its neighbours' depths, so a line baked is worked with the line on each side of it).
    for (let pass = 0; pass < 3; pass++) {
      for (let at = 0; at < n; at += BAKE_LINES_MOST) {
        const m = n - at < BAKE_LINES_MOST ? n - at : BAKE_LINES_MOST;
        for (let i = 0; i < m; i++) {
          const v = u.lines[i];
          v.x = BAKE_LINES[(at + i) * 2];
          v.y = BAKE_LINES[(at + i) * 2 + 1];
        }
        u.bk3.x = m;
        if (pass === 0) {
          this.dispatchD[0] = (m * BAKE_N * BAKE_D.depth) / 64;
          renderer.compute(this.dens, this.dispatchD);
        } else if (pass === 1) {
          this.dispatchR[0] = (m * BAKE_N * BAKE_R.depth) / 64;
          renderer.compute(this.depth, this.dispatchR);
        } else {
          this.dispatchL[0] = (m * BAKE_LIGHT_WIDE * BAKE_N * BAKE_L.depth) / 64;
          renderer.compute(this.light, this.dispatchL);
        }
        BAKE_STATS.dispatches++;
      }
    }
    if (this.timing && n > 0) this.spans.push(this.timer.end());
    BAKE_STATS.lines += n;
    if (valid) BAKE_STATS.valid++;
    return valid;
  }

  /** Timing (`time`): three's own timer round each frame's dispatches, each frame's span kept until read. Off, nothing of it is made. */
  private timing = false;
  private timer: Any = null;
  private spans: Promise<number | { delta: number } | null>[] = [];

  /**
   * The bake's own card time over `frames` frames it runs (three's timer spans from its first dispatch's start to its last's end, a
   * frame with no line nought), as the map's `time` is: the median, the 95th, the most and the mean, in milliseconds. These dispatches
   * are compute passes, which the chain's pass timers (render passes) never see, so the clouds' whole adds them as it adds the map's
   * (the bench's `cost`). Asynchronous; the console's.
   */
  async time(frames: number): Promise<{ frames: number; read: number; medianMs: number; p95Ms: number; mostMs: number; meanMs: number } | { none: string }> {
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
    const mean = ms.reduce((a, b) => a + b, 0) / ms.length;
    return { frames, read: ms.length, medianMs: Number(at(0.5).toFixed(4)), p95Ms: Number(at(0.95).toFixed(4)), mostMs: Number(ms[ms.length - 1].toFixed(4)), meanMs: Number(mean.toFixed(4)) };
  }

  /**
   * One slice of a picture read back (half floats decoded, four a texel, the storage's own order), asynchronously (never in a frame): the
   * proofs' read against the twin.
   */
  async readSlice(renderer: Any, which: 'densities' | 'depths' | 'light', k: number): Promise<Float32Array> {
    const t = BAKE_PICTURES[which];
    const raw = await Promise.race([renderer.backend.copyTextureToBuffer(t, 0, 0, BAKE_N, BAKE_N, k), new Promise<never>((_, no) => setTimeout(() => no(new Error('the read-back did not answer in 10 s')), 10000))]);
    const h = new Uint16Array(raw.buffer, raw.byteOffset, BAKE_N * BAKE_N * 4);
    const out = new Float32Array(BAKE_N * BAKE_N * 4);
    for (let i = 0; i < out.length; i++) out[i] = THREE.DataUtils.fromHalfFloat(h[i]);
    return out;
  }

  dispose(): void {
    this.plainDens.dispose?.();
    this.depth.dispose?.();
    for (const l of this.lights) l?.dispose?.();
  }
}

/**
 * The bake's uniforms from the frame's numbers (`BAKE_IN`, written by the caller field by field): each grid's centre cell less the
 * camera (metres; the camera's own place never reaches the card) and its stored column and row, the floor, the cells, the top, the long
 * shadows' cap and the openness. No argument, nothing made.
 */
export function writeBakeFrame(): void {
  const I = BAKE_IN;
  const s = I[4] > 0 ? I[4] : 1;
  const cellN = BAKE_GRIDS.near.cell * s;
  const cellF = BAKE_GRIDS.far.cell * s;
  const u = BAKE_U;
  const ni = Math.floor(I[1] / cellN);
  const nj = Math.floor(I[2] / cellN);
  const fi = Math.floor(I[1] / cellF);
  const fj = Math.floor(I[2] / cellF);
  u.bk0.x = ni * cellN - I[1];
  u.bk0.y = nj * cellN - I[2];
  u.bk0.z = ni - Math.floor(ni / BAKE_N) * BAKE_N;
  u.bk0.w = nj - Math.floor(nj / BAKE_N) * BAKE_N;
  u.bk1.x = fi * cellF - I[1];
  u.bk1.y = fj * cellF - I[2];
  u.bk1.z = fi - Math.floor(fi / BAKE_N) * BAKE_N;
  u.bk1.w = fj - Math.floor(fj / BAKE_N) * BAKE_N;
  // (The upward stretch, `bakeFloorFrame`'s: a slice's height is its cell's times it, 1 where the stack's top is within 13 km.)
  const up = I[14] > 1 ? I[14] : 1;
  u.bk2.x = I[5];
  u.bk2.y = cellN;
  u.bk2.z = cellF;
  u.bk2.w = I[5] + BAKE_GRIDS.far.slices * cellF * up;
  u.bk3.y = I[11];
  u.bk3.z = I[13];
  u.bk3.w = up;
}
