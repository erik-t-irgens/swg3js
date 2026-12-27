// A trial (`murkNatural.ts`): what of it is worked out while a world loads, in the worker the map of the places' haze is made in anyway. The
// same two pictures come out of it as out of `softMurk`, so whoever reads them reads this map the same way:
//   the edge is averaged twice, for once leaves the square it was averaged over standing at every corner;
//   the land past the playable one, whose areas are told every 256 m alone, is averaged widely, or its squares show from the air as a comb;
//   the edge is torn: every point takes its haze from a little to one side, by a slow noise, so SWG's boxes and circles are gone;
//   the ground is averaged, and the haze lies level over it in the hollows.
// And the banks and gaps in it: one small picture, the same for every world, that joins at its own edges and is laid over the land again and
// again while the wind carries it (`murkNaturalCard.ts`).
//
// Our own noise and lines. Pure: no three, no DOM.
import { MURK_LEVELS, MURK_POINTS } from './murkApi.ts';
import { halfBits, softMurk, type MurkAsk, type MurkReply } from './murkMap.ts';

const N = MURK_POINTS;
const POINTS = N * N;
const MID = (N - 1) / 2;

/** What a map is worked out with besides `softMurk`'s own numbers. */
export interface Grown {
  /** How far the playable land reaches from the map's middle, in points. */
  land: number;
  /** The edge averaged twice, else once as `softMurk` does. */
  twice: boolean;
  tornM: number;
  settleM: number;
  outside: boolean;
}

/** Metres the coarse land outside is averaged over, and the points over which it takes the playable land's place, half of them inside. */
const OUTSIDE_M = 1500;
const OUTSIDE_JOIN = 16;

/** The map asked for, by whichever of the two ways it is asked. */
export function workMurk(ask: MurkAsk): MurkReply {
  return ask.grown ? grownMurk(ask, ask.grown) : softMurk(ask);
}

/** Two pages, one written out of the other: `at` always holds the last. */
class Pages {
  at = new Float32Array(POINTS);
  private to = new Float32Array(POINTS);
  private readonly sums = new Float64Array(N);

  /** The mean over a square `wide` metres across, `times` times over. Its last points weigh by the part of them it covers; the land's edge goes on. */
  spread(wide: number, metres: number, times: number): void {
    const half = wide / metres / 2;
    if (!(half > 0.5)) return;
    const whole = Math.floor(half - 0.5);
    const part = half - 0.5 - whole;
    const each = 1 / (2 * half);
    const top = N - 1;
    for (let t = 0; t < times; t++) {
      let a = this.at;
      let b = this.to;
      for (let q = 0; q < POINTS; q += N) {
        let sum = 0;
        for (let k = -whole; k <= whole; k++) sum += a[q + (k < 0 ? 0 : k > top ? top : k)];
        for (let k = 0; k < N; k++) {
          const ahead = k + whole + 1;
          const behind = k - whole - 1;
          const next = a[q + (ahead > top ? top : ahead)];
          b[q + k] = (sum + part * (a[q + (behind < 0 ? 0 : behind)] + next)) * each;
          sum += next - a[q + (behind + 1 < 0 ? 0 : behind + 1)];
        }
      }
      // Down the columns a whole row at a time.
      const sums = this.sums.fill(0);
      for (let k = -whole; k <= whole; k++) {
        const q = (k < 0 ? 0 : k > top ? top : k) * N;
        for (let i = 0; i < N; i++) sums[i] += b[q + i];
      }
      for (let k = 0; k < N; k++) {
        const next = (k + whole + 1 > top ? top : k + whole + 1) * N;
        const last = (k - whole - 1 < 0 ? 0 : k - whole - 1) * N;
        const gone = (k - whole < 0 ? 0 : k - whole) * N;
        const q = k * N;
        for (let i = 0; i < N; i++) {
          const ahead = b[next + i];
          a[q + i] = (sums[i] + part * (b[last + i] + ahead)) * each;
          sums[i] += ahead - b[gone + i];
        }
      }
    }
  }

  /** The numbers as they stand in place of themselves: `f` answers each point of the next page out of this one. */
  turn(f: (from: Float32Array, to: Float32Array) => void): void {
    f(this.at, this.to);
    const t = this.at;
    this.at = this.to;
    this.to = t;
  }
}

function grownMurk(ask: MurkAsk, g: Grown): MurkReply {
  const { ids, surface, murk, metres } = ask;
  const low = new Uint16Array(POINTS * 4);
  const high = new Uint16Array(POINTS * 4);
  const pages = new Pages();
  const pull = g.tornM > 0 ? tearOf(g.tornM / metres, metres) : null;
  for (let l = 0; l < MURK_LEVELS; l++) {
    // A level whose areas all stand as the last one's do is the last one's picture.
    if (l > 0 && sameLevel(murk, l)) {
      if (l < 4) for (let k = l; k < POINTS * 4; k += 4) low[k] = low[k - 1];
      else for (let k = 0; k < POINTS * 4; k += 4) high[k] = low[k + 3];
      continue;
    }
    const a = pages.at;
    for (let k = 0; k < POINTS; k++) a[k] = murk[ids[k] * MURK_LEVELS + l];
    // The card reads between four points, which widens every edge by a step of its own, so the square is that much narrower.
    pages.spread(ask.edgeM - metres, metres, g.twice ? 2 : 1);
    if (g.outside && g.land < MID) even(pages, g.land, metres);
    if (pull) pages.turn((from, to) => torn(from, to, pull));
    const out = pages.at;
    const into = l < 4 ? low : high;
    for (let k = 0, at = l < 4 ? l : 0; k < POINTS; k++, at += 4) into[at] = out[k] > 0 ? halfBits(out[k]) : 0;
  }
  let base = surface;
  if (g.settleM > 0) {
    pages.at.set(surface);
    pages.spread(g.settleM, metres, 2);
    base = pages.at;
  }
  for (let k = 0; k < POINTS; k++) high[k * 4 + 1] = halfBits(base[k]);
  return { id: ask.id, low, high };
}

/** Whether every area has the level's extra air that it had at the level before. */
function sameLevel(murk: Float64Array, l: number): boolean {
  for (let k = l; k < murk.length; k += MURK_LEVELS) if (murk[k] !== murk[k - 1]) return false;
  return true;
}

/** The land outside the playable one averaged widely, passing into the playable land's own over a kilometre. */
function even(pages: Pages, land: number, metres: number): void {
  const own = pages.at.slice();
  pages.spread(OUTSIDE_M, metres, 2);
  const a = pages.at;
  for (let j = 0; j < N; j++) {
    const v = Math.abs(j - MID);
    for (let i = 0; i < N; i++) {
      const u = Math.abs(i - MID);
      const out = ((u > v ? u : v) - land) / OUTSIDE_JOIN + 0.5;
      if (out >= 1) continue;
      const k = j * N + i;
      a[k] = out <= 0 ? own[k] : own[k] + (a[k] - own[k]) * out;
    }
  }
}

/** Every point's haze taken from where `pull` says, between that place's four points. */
function torn(from: Float32Array, to: Float32Array, pull: Float32Array): void {
  const top = N - 1.001;
  for (let k = 0, j = 0; j < N; j++) {
    for (let i = 0; i < N; i++, k++) {
      let u = i + pull[k * 2];
      let v = j + pull[k * 2 + 1];
      u = u < 0 ? 0 : u > top ? top : u;
      v = v < 0 ? 0 : v > top ? top : v;
      const p = Math.floor(u);
      const q = Math.floor(v);
      const a = u - p;
      const b = v - q;
      const at = q * N + p;
      to[k] = (from[at] * (1 - a) + from[at + 1] * a) * (1 - b) + (from[at + N] * (1 - a) + from[at + N + 1] * a) * b;
    }
  }
}

// ---------------------------------------------------------------- the noise

/** A number from nought to one for a point of a lattice, the same on every machine. */
function speck(i: number, j: number, seed: number): number {
  let h = Math.imul(i, 0x27d4eb2f) ^ Math.imul(j, 0x165667b1) ^ Math.imul(seed, 0x2545f491);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
/** Smooth noise between a lattice's points, from nought to one, a unit of `x` and `y` from point to point. */
function smooth(x: number, y: number, seed: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = ease(x - i);
  const v = ease(y - j);
  return (speck(i, j, seed) * (1 - u) + speck(i + 1, j, seed) * u) * (1 - v) + (speck(i, j + 1, seed) * (1 - u) + speck(i + 1, j + 1, seed) * u) * v;
}

/** Metres between the points of the slowest noise the edge is torn by; it is as long again along the one way as across it, as wind draws it. */
const TEAR_M = 750;
/** How far a pull of one reaches past the number asked for: the noise seldom comes near its ends. */
const TEAR_REACH = 1.4;
/** Every how many points the pull is worked out; between them it is read as it is drawn, between four. */
const TEAR_EACH = 2;

/** Where each point of the map takes its haze from: two numbers a point, in points, `far` of them being the reach asked for. */
export function tearOf(far: number, metres: number): Float32Array {
  const out = new Float32Array(POINTS * 2);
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
      some[k] = bank(u, v, 11) * far * TEAR_REACH;
      some[k + 1] = bank(u, v, 23) * far * TEAR_REACH;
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
/** Three sizes laid together, the largest the strongest: from -1 to 1, seldom past a half. */
const bank = (u: number, v: number, seed: number): number => ((smooth(u, v, seed) * 2 - 1) + 0.5 * (smooth(u * 2 + 7.3, v * 2 - 3.1, seed + 1) * 2 - 1) + 0.25 * (smooth(u * 4 - 1.7, v * 4 + 9.2, seed + 2) * 2 - 1)) / 1.2;

// ---------------------------------------------------------------- the banks

/** Points along a side of the banks' picture, and the metres it covers at the size it starts with (`NATURAL_START.sizeKm`). */
export const BANK_POINTS = 256;
export const BANK_M = 8192;
/** The picture's sizes, each half the one before, down to one point. */
export interface BankSize {
  n: number;
  /** Two numbers a point: how much of a gap there is (0 none, 1 all of it), and how far the top is raised or lowered (-1 to 1). */
  data: Float32Array;
}

/**
 * The lattices the banks are made on, each as two steps along the picture's sides told in the lattice's own points. Every step is a whole number
 * of points, so the picture joins at its edges; and none runs along a side, so nothing in it does. The first is the slower: 1.5 km from
 * bank to bank across the wind's way and twice that along it. Nothing is finer than the second, half of it: the haze's cells some km off are
 * a quarter of a km wide, and what is narrower than two of them comes and goes as one flies.
 */
const BANKS: readonly (readonly [number, number, number, number])[] = [[5, 2, -4, 10], [11, 3, -6, 22]];
const TOPS: readonly [number, number, number, number] = [9, 3, -5, 15];
/** Under this the noise is all gap, and this far over it none. */
const GAP_FROM = 0.25;
const GAP_OVER = 0.4;

/** Noise on such a lattice at a place of the picture (0 to 1 each way): the lattice's points that a whole picture's step carries into one another are one point. */
function joined(m: readonly [number, number, number, number], x: number, y: number, seed: number): number {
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

let made: BankSize[] | null = null;
/** The banks' picture in all its sizes, made once for the page. */
export function banksPicture(): readonly BankSize[] {
  if (made) return made;
  const n = BANK_POINTS;
  const first = new Float32Array(n * n * 2);
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < n; i++, k += 2) {
      const x = (i + 0.5) / n;
      const y = (j + 0.5) / n;
      // (The two together, told as the larger alone would be: from a little under nought to a little over one.)
      const thick = (joined(BANKS[0], x, y, 37) - 0.5 + 0.5 * (joined(BANKS[1], x, y, 38) - 0.5)) / 1.13 + 0.5;
      const t = Math.min(1, Math.max(0, (thick - GAP_FROM) / GAP_OVER));
      first[k] = 1 - t * t * (3 - 2 * t);
      first[k + 1] = joined(TOPS, x, y, 51) * 2 - 1;
    }
  const sizes: BankSize[] = [{ n, data: first }];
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
  return (made = sizes);
}
