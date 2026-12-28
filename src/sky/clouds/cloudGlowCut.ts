// Where the grid of the view (`GLOW_GRID`, `cloudGlowGrid.ts`) is cut into slices from the eye outward: worked anew each frame, on the processor, from what lights the clouds in it.
//
// Every light says how closely the cloud round it must be asked: closely where it stands, and less the farther from it (`CUT_ASKS`). A place is asked as closely as the light says that wants it
// closest, and where no light is near, as closely as a cloud needs to be found at all. So one light more, a flash forty kilometres off or another ship behind a cloud, only ever adds slices:
// it makes none round a light coarser, and no light is another for it. (One even span over all that is lit does that: a far flash makes each slice forty times as deep, and a fighter's glow
// on its cloud goes out for as long as the flash stands.)
//
// All of it goes smoothly with every place and reach it is worked from, so nothing in the grid steps as a ship or the eye moves. Plain numbers, and nothing made in a frame.
import type { JumpOps } from './cloudJump.ts';

/** How closely a column is asked, in metres a look, and how much that grows with each metre. */
export const CUT = {
  /** The most slices there are, and how many times the cloud is looked at in each. (Three: the grid's compute has a slice's looks as one vector.) */
  most: 80,
  looks: 3,
  /** Where the last one ends, metres: the corner of the bake's far grid lies little farther. */
  end: 80000,
  /** Where no light is near: closely before the eye, for a cloud just there, and then as closely as cloud needs. (The bake's near cells are 125 m wide, and a heap in them some four or more.) */
  first: 20,
  firstGrows: 0.12,
  cloud: 190,
  cloudGrows: 0.01,
  /**
   * Engines and bolts: at the light itself, with a little more for how far it shines and for how far off it is (a column of the grid is wide there); and out to where it ends. (A slice at
   * one's own engines is some fifteen metres deep by it, and what lies before them, one's own hull too, reads the light within a slice evenly along it.)
   */
  light: 4,
  lightReach: 0.002,
  lightOff: 0.003,
  lightGrows: 0.08,
  /** A flash, all through its ball: a share of its radius, as the ball's own picture has some two dozen cells to that, between a least and a most. */
  flash: 1 / 24,
  flashLeast: 40,
  flashMost: 250,
  /** Past where a light ends, and past all of them, where only how much is covered is wanted. */
  awayGrows: 0.25,
  /** The most all of it may be drawn out, where more is asked than there are slices for. */
  drawn: 2.5,
} as const;

/** What each light asks, `ASK_FLOATS` numbers: how far off it stands, how far round it there is light of it, how closely it is asked at itself, and how much that grows with each metre out to where it ends. */
export const ASK_FLOATS = 4;
export const CUT_ASKS = { count: 0, rows: new Float64Array(16 * ASK_FLOATS) };
/** The cut as it stands: how many slices, where each begins (it ends where the next one does), how far off the farthest lit place is, and how many slices out that lies. */
export const CUT_NOW = { slices: 1, begins: new Float64Array(CUT.most + 1), lit: 0.5, litAt: 0.5 };

/** What the next slice is worked from, and how deep it is (kept: a number handed to a function or back is a number made). */
const W = { from: 0.5, drawn: 1.5, deep: 0.5 };

/**
 * How deep the slice is that begins at `W.from`: as many looks as it has, each as long as a look may be at the slice's own middle. What is asked goes up and down by straight lines, so the depth
 * that fits is worked outright for each of them, and the least is the slice's. None can step over a light: past it, the slice would have to be as fine as at it.
 */
function nextSlice(): void {
  const K = CUT;
  const t = W.from;
  const n = K.looks * W.drawn;
  const first = (n * (K.first + K.firstGrows * t)) / (1 - 0.5 * n * K.firstGrows);
  const cloud = (n * (K.cloud + K.cloudGrows * t)) / (1 - 0.5 * n * K.cloudGrows);
  const away = (n * K.awayGrows * (t - CUT_NOW.lit)) / (1 - 0.5 * n * K.awayGrows);
  let deep = first < cloud ? first : cloud;
  if (away > deep) deep = away;
  const A = CUT_ASKS.rows;
  for (let i = 0; i < CUT_ASKS.count; i++) {
    const k = i * ASK_FLOATS;
    const to = A[k] - t;
    // Within its reach the one line, past it the steeper: that one lies under the first within, so the larger of the two is what the light asks.
    let its = 0;
    for (let past = 0; past < 2; past++) {
      const s = past === 0 ? A[k + 3] : K.awayGrows;
      const a = A[k + 2] + (A[k + 3] - s) * A[k + 1];
      let d = to > 0 ? (n * (a + s * to)) / (1 + 0.5 * n * s) : (n * (a - s * to)) / (1 - 0.5 * n * s);
      // (Its middle would lie past the light: on the way up again there.)
      if (to > 0 && 0.5 * d > to) d = (n * (a - s * to)) / (1 - 0.5 * n * s);
      if (d > its) its = d;
    }
    if (its < deep) deep = its;
  }
  W.deep = deep;
}

/** The frame's cut from what `CUT_ASKS` holds, into `CUT_NOW`: gone through once to count the slices, and, where they are too many, all drawn out by as much as makes them fit. */
export function cutView(): void {
  const K = CUT;
  const N = CUT_NOW;
  const A = CUT_ASKS.rows;
  let lit = 1.5;
  for (let i = 0; i < CUT_ASKS.count; i++) {
    const far = A[i * ASK_FLOATS] + A[i * ASK_FLOATS + 1];
    if (far > lit) lit = far;
  }
  N.lit = lit < K.end ? lit : K.end;
  W.drawn = 1;
  W.from = 0;
  // (Counted with the last one's share, so that the drawing out goes smoothly too.)
  let asked = 0;
  while (W.from < K.end) {
    nextSlice();
    asked += W.from + W.deep < K.end ? 1 : (K.end - W.from) / W.deep;
    W.from += W.deep;
  }
  const room = K.most - 1;
  if (asked > room) W.drawn = asked < room * K.drawn ? asked / room : K.drawn;
  W.from = 0;
  let n = 0;
  const B = N.begins;
  B[0] = 0;
  while (W.from < K.end) {
    nextSlice();
    const from = W.from;
    const to = n === K.most - 1 || from + W.deep > K.end ? K.end : from + W.deep;
    if (N.lit > from && N.lit <= to) N.litAt = n + (N.lit - from) / (to - from);
    n++;
    B[n] = to;
    W.from = to;
  }
  N.slices = n;
}

/** The steps that find a slice among them all, each half the one before: enough for 128. */
const HALVES = [64, 32, 16, 8, 4, 2, 1] as const;
/** How many slices out a place `t` metres from the eye lies, of `n` that stand; `slice` tells where one of them begins and ends. */
export function sliceAtOf<N>(o: JumpOps<N>, t: N, n: N, slice: (i: N) => { from: N; to: N }): N {
  const last = o.sub(n, o.k(1));
  let at = o.k(0);
  for (const s of HALVES) {
    const on = o.keep(o.add(at, o.k(s)));
    at = o.keep(o.pick(o.mul(o.gt(n, on), o.sub(o.k(1), o.gt(slice(o.min(on, last)).from, t))), at, on));
  }
  const S = slice(at);
  return o.add(at, o.clamp01(o.div(o.sub(t, S.from), o.sub(S.to, S.from))));
}
