// The ground under the clouds (pass 3, W2b part D: the brief's item 5): one coarse height field of the world's own terrain
// rules, in the world's frame, made once at an arrival behind the loading screen and read the same way by the cloud map's
// JavaScript twin (`cloudMap.ts`' `evalTexel`) and its card (`cloudMapGpu.ts`, four loads of a float picture and the same lerp).
// Pass 3, W2b fixer: the picture holds the bare grid and the same smoothed (`smoothGround`, `groundSmooth` metres), the bases
// riding the bare one and the cover's terms reading the smoothed one, each term faded by its read's edge weight. The map's face
// has the same read written for any other graph (`CloudMapFace.groundRise`), but no graph calls it yet, so it has never been
// compiled or held to `groundAt`: pass 5's fog builds it into its graph and proves it first. The march reads the ground only
// through the map's base channel (a layer measured over the ground, `overGround`): a read at every sample of the march cost High
// 0.3 ms in flight even with no layer asking.
//
// Where it comes from (the part's trace, `A:\swg3js\port\scratch\w2b\notes.md`): every layer's base stands at the world's
// ground, `groundMedianOf`'s median of 225 heights over ±7 km about the arrival, the same for the whole world, so the clouds
// knew nothing of the ground under them. The horizon's far bake holds the heights to the horizon (64 m past the map, out to
// 16 km round it) but is a converted file a player may not have made (its switch starts at the tiles, and a world of his own
// makes its own in the browser), so two players could read two grounds; the terrain's own rules every client holds, run on a
// coarse pole grid (`TerrainSampler.generate`, the far tiles' and the bake's own way, from the terrain worker where it runs),
// are the same for every player. At 256 m a pole the grid's samples stand on the fine ground's own heights to the bit at every
// world probed (the generator's height layers read no slope here), and the bake's extent is kept: the map and 16 km round it.
//
// Pure: no three, no DOM. The read (`groundAt`) and the frame allocate nothing.

/** The picture's side, texels: a world's grid fits it whatever its step (the step grows past 64 km of extent). */
export const GROUND_N = 256;
/** The grid's step at its least, metres: 256, a quarter of the far ring's texel and twice the near ring's, the slope's reach (600 m) two and a half texels. */
export const GROUND_STEP_MIN = 256;
/** How far the grid reaches past a converted world's map, metres: 16,384, the far bake's coarse margin (`BAKE_DEFAULTS.farMargin`): the ground the rings draw. */
export const GROUND_MARGIN = 16384;
/** A world with no converted terrain (a noise or real-elevation world of his own): the grid's half extent, metres, a 16 km map's with the margin. */
export const GROUND_HALF_DEFAULT = 8192 + GROUND_MARGIN;
/**
 * The texels over which the ground's say fades out at the grid's edges: 16 (4 km at 256 m), so past the grid the hook is off,
 * with no step. Pass 3, W2b fixer (part D's checker, item 2): each read's terms fade by its own place's edge weight
 * (`groundEdgeOf`); the heights themselves are kept bare to the edge, since heights eased to the reference made a slope the
 * world does not have (Dathomir's ground 376 m off the reference 20 km out: straight bands of cloud along the world's axes).
 */
export const GROUND_FADE = 16;
/** The widest the smoothing's kernel reaches, texels either way (`smoothGround`): a Gaussian's three spreads, held. */
export const GROUND_SMOOTH_MOST = 48;

/**
 * The field, a kept record: on (0 none, 1 a grid), the grid's south-west corner in the world's frame (game x, z, metres), its
 * step and side, the reference height (the world's ground, what the layers stand on: the run's `groundY`), the grid's least
 * and most heights, and the heights row by row (z rows, x columns, `GROUND_N` a row whatever the side). `version` moves at
 * every new grid (the card copies the picture again).
 */
export class CloudGround {
  on = 0;
  x0 = 0.5;
  z0 = 0.5;
  step = 256.5;
  n = 0;
  hRef = 0.5;
  hMin = 0.5;
  hMax = 0.5;
  version = 0;
  /** Where it came from, for the report. */
  from = 'none';
  /** How long the grid took to make, milliseconds (behind the loading screen). */
  ms = 0.5;
  /** The bare heights at the poles (what the bases ride), and the same smoothed (what the cover's terms read: `smoothGround`). */
  readonly data = new Float32Array(GROUND_N * GROUND_N);
  readonly smooth = new Float32Array(GROUND_N * GROUND_N);
  /** The card's picture: the two interleaved (red the bare height, green the smoothed), copied whenever `version` moves. */
  readonly pic = new Float32Array(GROUND_N * GROUND_N * 2);
  /** The smoothing's spread the smoothed grid was made at, metres (the run makes it again when `groundSmooth` moves). */
  smoothedAt = -1.5;
  /** The smoothing's scratch: one row's or column's sums. */
  readonly row = new Float64Array(GROUND_N * 2);
  readonly kernel = new Float64Array(GROUND_SMOOTH_MOST + 1);
}

export const CLOUD_GROUND = new CloudGround();

/** No ground: the hook off (every orographic term nought, every base the layer's own). */
export function clearGround(G: CloudGround): void {
  G.on = 0;
  G.n = 0;
  G.data.fill(0);
  G.smooth.fill(0);
  G.pic.fill(0);
  G.hMin = 0;
  G.hMax = 0;
  G.from = 'none';
  G.smoothedAt = -1.5;
  G.version++;
}

/**
 * A grid laid into the field: `heights` row by row (`n` a row, z rows from `z0`, x columns from `x0`, every `step` metres), bare
 * to its edge (pass 3, W2b fixer: the terms fade at the edge by each read's weight, `groundEdgeOf`, not the heights), the rest of
 * the picture the edge's own poles held out (a read past the grid is clamped to its edge anyway), then smoothed at `spread`
 * metres (`smoothGround`).
 */
export function setGround(G: CloudGround, heights: ArrayLike<number>, n: number, x0: number, z0: number, step: number, hRef: number, from: string, spread = 0): void {
  const N = GROUND_N;
  const m = n < N ? n : N;
  G.data.fill(hRef);
  let lo = Infinity;
  let hi = -Infinity;
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < m; i++) {
      const raw = heights[j * n + i];
      G.data[j * N + i] = Number.isFinite(raw) ? raw : hRef;
      const f = G.data[j * N + i];
      if (f < lo) lo = f;
      if (f > hi) hi = f;
    }
  }
  G.on = m > 1 ? 1 : 0;
  G.n = m;
  G.x0 = x0;
  G.z0 = z0;
  G.step = step;
  G.hRef = hRef;
  G.hMin = m > 1 ? lo : hRef;
  G.hMax = m > 1 ? hi : hRef;
  G.from = from;
  smoothGround(G, spread);
}

/**
 * The smoothed grid (`G.smooth`) from the bare one at a Gaussian's `spread` metres (nought: the bare grid), each pass along one
 * axis over the grid's own poles alone (its weights summed again where the kernel runs off the grid, so the edge is not pulled to
 * anything), and the card's picture with it; `version` moves. Pass 3, W2b fixer (part D's checker, item 1). Not a frame's path:
 * an arrival's and a moved dial's (tens of milliseconds at 256 × 256).
 */
export function smoothGround(G: CloudGround, spread: number): void {
  const N = GROUND_N;
  const m = G.n;
  const sig = G.step > 0 ? spread / G.step : 0;
  const r = Math.min(GROUND_SMOOTH_MOST, Math.ceil(3 * sig));
  const K = G.kernel;
  for (let k = 0; k <= GROUND_SMOOTH_MOST; k++) K[k] = k <= r ? (sig > 1e-3 ? Math.exp(-(k * k) / (2 * sig * sig)) : k === 0 ? 1 : 0) : 0;
  const D = G.data;
  const S = G.smooth;
  S.set(D);
  if (m > 1 && r > 0) {
    const row = G.row;
    // Along x, into the smoothed grid; then along z, from it.
    for (let pass = 0; pass < 2; pass++) {
      const from = pass === 0 ? D : S;
      for (let a = 0; a < m; a++) {
        for (let b = 0; b < m; b++) {
          let sum = 0;
          let wsum = 0;
          const lo = b - r < 0 ? 0 : b - r;
          const hi = b + r > m - 1 ? m - 1 : b + r;
          for (let c = lo; c <= hi; c++) {
            const w = K[c > b ? c - b : b - c];
            sum += w * from[pass === 0 ? a * N + c : c * N + a];
            wsum += w;
          }
          row[b] = sum / wsum;
        }
        for (let b = 0; b < m; b++) S[pass === 0 ? a * N + b : b * N + a] = row[b];
      }
    }
  }
  const P = G.pic;
  for (let k = 0; k < N * N; k++) {
    P[k * 2] = D[k];
    P[k * 2 + 1] = S[k];
  }
  G.smoothedAt = spread;
  G.version++;
}

/**
 * How much the ground has its say at a place given in the grid's texels (`gu`, `gv`): one a fade's width inside the grid, easing
 * to nought at its edge and nought past it (the card's `groundEdgeN`, line for line). Pass 3, W2b fixer (part D's checker, item 2).
 */
export function groundEdgeOf(n: number, gu: number, gv: number): number {
  const last = n - 1;
  const e = Math.min(gu, gv, last - gu, last - gv);
  const t = Math.min(1, Math.max(0, e / GROUND_FADE));
  return t * t * (3 - 2 * t);
}

/**
 * The ground at a world place (game x, z), metres: bilinear over the grid's four poles round it, the place clamped to the grid
 * (the card's `groundN`, line for line: the place in texels, held to 0 to n − 1, the lower pole held to n − 2, the lerp). The
 * reference where there is none. Allocates nothing.
 */
export function groundAt(G: CloudGround, x: number, z: number): number {
  if (!(G.on > 0)) return G.hRef;
  return groundAtGrid(G, (x - G.x0) / G.step, (z - G.z0) / G.step);
}

/** The same read at a place given in the grid's texels (`gu`, `gv`), as the map's twin and card take it from the plan's r1. */
export function groundAtGrid(G: CloudGround, gu: number, gv: number): number {
  return gridRead(G.data, G.n, gu, gv);
}
/** Pass 3, W2b fixer: the smoothed grid's read at a place in the grid's texels (what the cover's terms take). */
export function groundSmoothAtGrid(G: CloudGround, gu: number, gv: number): number {
  return gridRead(G.smooth, G.n, gu, gv);
}
function gridRead(D: Float32Array, n: number, gu: number, gv: number): number {
  const last = n - 1;
  const u = Math.min(last, Math.max(0, gu));
  const v = Math.min(last, Math.max(0, gv));
  const i = Math.min(last - 1, Math.floor(u));
  const j = Math.min(last - 1, Math.floor(v));
  const fu = u - i;
  const fv = v - j;
  const a = D[j * GROUND_N + i];
  const b = D[j * GROUND_N + i + 1];
  const c = D[(j + 1) * GROUND_N + i];
  const d = D[(j + 1) * GROUND_N + i + 1];
  const ab = a + (b - a) * fu;
  const cd = c + (d - c) * fu;
  return ab + (cd - ab) * fv;
}

/** The grid a world asks for: its step, side and south-west corner about the world's origin, for a half extent in metres. */
export function groundPlanOf(half: number): { n: number; step: number; x0: number } {
  let step = GROUND_STEP_MIN;
  while ((2 * half) / step + 1 > GROUND_N) step *= 2;
  const n = Math.min(GROUND_N, Math.floor((2 * half) / step) + 1);
  return { n, step, x0: -((n - 1) / 2) * step };
}

/**
 * The world's side of the field (`world.ts` behind its loading screen): a converted world's terrain run on the coarse pole grid
 * (`grid`, the terrain worker's `generatePoles` in the raw frame, whose x runs against the game's: game x = centre − raw x),
 * else its own heights asked place by place (`heightAt`, a world of his own). Answers when the grid is laid.
 */
export interface GroundSource {
  /** A converted world's map width (m) and its layout's centre in the raw frame, with the generator's grid; null where it has none. */
  swg: { mapWidth: number; centerX: number; centerZ: number; grid(startX: number, startZ: number, n: number, step: number): Promise<{ heights: ArrayLike<number> } | null> } | null;
  heightAt(x: number, z: number): number;
  /** The reference: the world's ground the layers stand on (`groundMedianOf`'s). */
  hRef: number;
}

export async function makeGround(G: CloudGround, src: GroundSource, isLive: () => boolean = () => true, spread = 0): Promise<void> {
  const t0 = performance.now();
  const half = src.swg ? src.swg.mapWidth / 2 + GROUND_MARGIN : GROUND_HALF_DEFAULT;
  const { n, step, x0 } = groundPlanOf(half);
  const heights = new Float64Array(n * n);
  let from = 'the heights asked place by place';
  let done = false;
  if (src.swg) {
    // The raw frame's grid: raw x = centre − game x, so game column i is raw column n − 1 − i; raw z = centre + game z.
    const sx = src.swg.centerX - (x0 + (n - 1) * step);
    const sz = src.swg.centerZ + x0;
    let block: { heights: ArrayLike<number> } | null = null;
    try {
      block = await src.swg.grid(sx, sz, n, step);
    } catch {
      block = null;
    }
    if (!isLive()) return;
    if (block && block.heights.length >= n * n) {
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = block.heights[j * n + (n - 1 - i)];
      from = `the terrain's own rules on a ${step} m pole grid`;
      done = true;
    }
  }
  if (!done) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = src.heightAt(x0 + i * step, x0 + j * step);
  }
  if (!isLive()) return;
  setGround(G, heights, n, x0, x0, step, src.hRef, from, spread);
  G.ms = performance.now() - t0;
}
