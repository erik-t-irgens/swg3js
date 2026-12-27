// The noise the murk of a world's places is made natural with, the same on every machine:
//   the pull that tears the edge between two places (`tearOf`), worked into a world's map while it loads (`murkMap.ts`);
//   the patches the wind carries over the land (`patchesPicture`): one small picture for every world, that joins at its own edges and is laid
//   again and again (`murkNodes.ts`).
//
// Our own lines. Pure: no three, no DOM.
import { MURK_POINTS } from './murkApi.ts';

const N = MURK_POINTS;
const MID = (N - 1) / 2;

/** A number from nought to one for a point of a lattice. */
function speck(i: number, j: number, seed: number): number {
  let h = Math.imul(i, 0x27d4eb2f) ^ Math.imul(j, 0x165667b1) ^ Math.imul(seed, 0x2545f491);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

// ---------------------------------------------------------------- the pull that tears an edge

/** Smooth noise between a lattice's points, from nought to one, a unit of `x` and `y` from point to point. */
function smooth(x: number, y: number, seed: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = ease(x - i);
  const v = ease(y - j);
  return (speck(i, j, seed) * (1 - u) + speck(i + 1, j, seed) * u) * (1 - v) + (speck(i, j + 1, seed) * (1 - u) + speck(i + 1, j + 1, seed) * u) * v;
}
/** Three sizes laid together, the largest the strongest: from -1 to 1, seldom past a half. */
const wander = (u: number, v: number, seed: number): number => ((smooth(u, v, seed) * 2 - 1) + 0.5 * (smooth(u * 2 + 7.3, v * 2 - 3.1, seed + 1) * 2 - 1) + 0.25 * (smooth(u * 4 - 1.7, v * 4 + 9.2, seed + 2) * 2 - 1)) / 1.2;

/** Metres between the points of the slowest noise; it is as long again along the one way as across it, as wind draws it. */
const TEAR_M = 750;
/** How far a pull of one reaches past the number asked for: the noise seldom comes near its ends. */
const TEAR_REACH = 1.4;
/** Every how many points of the map the pull is worked out; between them it is read as it is drawn, between four. */
const TEAR_EACH = 2;

/** Where each point of a map takes its murk from: two numbers a point, in points, `far` of them being the reach asked for. */
export function tearOf(far: number, metres: number): Float32Array {
  const out = new Float32Array(N * N * 2);
  const n = Math.ceil((N - 1) / TEAR_EACH) + 1;
  const some = new Float32Array(n * n * 2);
  // Turned a little off the map's own ways, so no lattice lies along a side of SWG's boxes.
  const [c, s] = [Math.cos(0.42), Math.sin(0.42)];
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k += 2) {
      const x = (i * TEAR_EACH - MID) * metres;
      const z = (j * TEAR_EACH - MID) * metres;
      const u = (c * x + s * z) / TEAR_M / 2;
      const v = (c * z - s * x) / TEAR_M;
      some[k] = wander(u, v, 11) * far * TEAR_REACH;
      some[k + 1] = wander(u, v, 23) * far * TEAR_REACH;
    }
  for (let j = 0, k = 0; j < N; j++) {
    const b = (j % TEAR_EACH) / TEAR_EACH;
    const row = Math.floor(j / TEAR_EACH) * n;
    for (let i = 0; i < N; i++, k += 2) {
      const a = (i % TEAR_EACH) / TEAR_EACH;
      const at = (row + Math.floor(i / TEAR_EACH)) * 2;
      const right = a > 0 ? 2 : 0;
      const down = b > 0 ? n * 2 : 0;
      for (let q = 0; q < 2; q++) out[k + q] = (some[at + q] * (1 - a) + some[at + right + q] * a) * (1 - b) + (some[at + down + q] * (1 - a) + some[at + down + right + q] * a) * b;
    }
  }
  return out;
}

// ---------------------------------------------------------------- the patches

/** Points along a side of the patches' picture, and the metres it covers where a patch lies `PATCH_KM` from the next. */
export const PATCH_POINTS = 256;
export const PATCH_M = 8192;
export const PATCH_KM = 1.5;

/** One size of the picture, each half the one before, down to one point. */
export interface PatchSize {
  n: number;
  /** Two numbers a point: how much of a gap there is (0 none, 1 all of it), and how far the top is raised or lowered (-1 to 1). */
  data: Float32Array;
}

/** Two steps along the picture's sides, told in the points of the lattice a noise is made on: across and down for the first, the same for the second. */
type Steps = readonly [number, number, number, number];
/**
 * The lattices the patches are made on. Every step is a whole number of points, so the picture joins at its edges; and none runs along a
 * side, so nothing in it does. The first is the slower: `PATCH_KM` from patch to patch across the wind's way and twice that along it.
 * Nothing is finer than the second, half of it: the haze's cells some km off are a quarter of a km wide, and what is narrower than two of
 * them comes and goes as one flies.
 */
const PATCHES: readonly Steps[] = [[5, 2, -4, 10], [11, 3, -6, 22]];
const TOPS: Steps = [9, 3, -5, 15];
/** Under this the noise is all gap, and this far over it none. */
const GAP_FROM = 0.25;
const GAP_OVER = 0.4;

/** Noise on such a lattice at a place of the picture (0 to 1 each way): the lattice's points that a whole picture's step carries into one another are one point. */
function joined(m: Steps, x: number, y: number, seed: number): number {
  const u = m[0] * x + m[1] * y;
  const v = m[2] * x + m[3] * y;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const a = ease(u - i);
  const b = ease(v - j);
  const all = m[0] * m[3] - m[1] * m[2];
  const at = (p: number, q: number): number => {
    const r = (m[3] * p - m[1] * q) % all;
    const s = (m[0] * q - m[2] * p) % all;
    return speck(r < 0 ? r + all : r, s < 0 ? s + all : s, seed);
  };
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
}

/** The patches' picture made, in all its sizes. */
export function patchesPicture(): PatchSize[] {
  const n = PATCH_POINTS;
  const first = new Float32Array(n * n * 2);
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k += 2) {
      const x = (i + 0.5) / n;
      const y = (j + 0.5) / n;
      // (The two together, told as the larger alone would be: from a little under nought to a little over one.)
      const thick = (joined(PATCHES[0], x, y, 37) - 0.5 + 0.5 * (joined(PATCHES[1], x, y, 38) - 0.5)) / 1.13 + 0.5;
      const t = Math.min(1, Math.max(0, (thick - GAP_FROM) / GAP_OVER));
      first[k] = 1 - t * t * (3 - 2 * t);
      first[k + 1] = joined(TOPS, x, y, 51) * 2 - 1;
    }
  const sizes: PatchSize[] = [{ n, data: first }];
  while (sizes[sizes.length - 1].n > 1) {
    const from = sizes[sizes.length - 1];
    const half = from.n / 2;
    const data = new Float32Array(half * half * 2);
    for (let j = 0; j < half; j++)
      for (let i = 0; i < half; i++)
        for (let q = 0; q < 2; q++) {
          const at = (j * 2 * from.n + i * 2) * 2 + q;
          data[(j * half + i) * 2 + q] = (from.data[at] + from.data[at + 2] + from.data[at + from.n * 2] + from.data[at + from.n * 2 + 2]) / 4;
        }
    sizes.push({ n: half, data });
  }
  return sizes;
}
