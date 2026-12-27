// Row 24a's item 3 (the brief `A:\swg3js\port\pass3-design\shape-rebuild\light-bake.md`, with stage 0's corrections): the clouds'
// light bake, its pure part. The light march's last steps (the cone's fourth to sixth, Ultra's eighth and the far step: 180 m to
// the light's 1.8 km reach) are read from two grids baked on the card, so a lit sample takes its first one to three steps live (the
// rims' and the glow's depth, `DEPTH_STEPS`) and then one read for every layer at once.
//
//   - **The grids' frame**: they ride the wind of the lowest drawn layer (the low deck wherever it draws; `bakeFloorFrame` picks it by the
//     floor's own rule, `BAKE_IN[19]`): their lattice stands in that layer's drifting frame, as the map's rings stand in each layer's, so a
//     cell stays on the cloud it was baked from and baking its row again finds the same cloud there. The march hands the cadence and the
//     uniforms the camera's place in that frame (the camera less the drift, in doubles, never wrapped: `bakeStep`); the card is handed a
//     cell's place less the camera and knows no drift. The other layers slide through the grids by their own wind less that one.
//   - **The grids**: near 256² cells of 125 m over the central 32 km, far 256² of 500 m over 128 km, both from the grid's floor (the
//     lowest band's bottom, on the far cell's lattice) up 13 km (104 and 26 slices), wrapped as the map's rings are (a lattice cell
//     kept at its index modulo 256), so only the rows and columns that come in are new. Cells are the clouds' one scale times these
//     (`cloudScale.ts`: everything new is born scaled). Where the stack's highest top stands over those 13 km (a 14 km storm ceiling
//     with its dome), every slice stands taller by one share so the grids reach it (`BAKE_IN[14]`, `bakeFloorFrame`'s stretch).
//   - **Three computes** (`cloudMarch.ts`' `bakeComputes`): a cell's light-form density (every layer by the cut, with its detail read
//     at the cell's point, stage 0's correction: without it the far part is 1.5 to 2.1 times too deep), then a march a cell toward
//     the light through those densities, keeping R, the depth from a tenth of the reach to the reach (32 reads), in both grids, and
//     in the far grid alone G, from the reach to the grid's top or its window's end (or `longReach`; its reads by that line's length,
//     a far cell apart at the most), and O, the depth straight up from the cell to the top (the sky's openness); then the light those
//     depths let through, each cell's own e^(-strength x depth), blended with its eight neighbours' (`BAKE_SOFT`): the shadow on the
//     ground's and, G's alone at a strength of its own, the shadow on lower clouds'.
//   - **Three pictures**, half floats in four channels, each channel a stretch of one grid's slices so a read is one filtered tap and a
//     choice of channel (`bakePartOf`): the densities `BAKE_D` (near in channels 0 to 2, 35 slices apart with one shared at each seam;
//     far in 3), the depths `BAKE_R` (near R in 0 and 1, 52 apart; far R in 2's first 26 slices and O in its last 26 after a gap; far G
//     in 3), the light `BAKE_L` (laid out as the depths are, the clouds' own where O stands). About 75 MB on the card together.
//   - **The cadence** (`bakeFrame`, stage 0's scheduler with two grids): whole every `bakePeriod` seconds by the clock, a frame's
//     share of rows from the frame's own interval with the fraction carried (staleness never follows the frame rate over 20 frames a
//     second, where the game's capped step is the real one; under it the sweep takes longer than its period), the rows and
//     columns that came in (the camera's move against the wind's) handed over first, on top of the share. A valid flag as the jump's: an
//     arrival, a jump, the reach or the scale moved, the floor moved, another layer the lowest drawn or the light handed over clears it,
//     and two whole sweeps after (a cell's march reads its neighbours' densities, so one sweep may read a neighbour from before) set it;
//     until then the march draws today's programs.
//
// Every number lives in kept arrays (no number is handed to a frame's call, nothing is made). Nothing of three here.

import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, STACK_BASE, STACK_COUNT, STACK_MARK, STACK_TOP } from './cloudLayers.ts';
import { CLOUD_SCALE } from './cloudScale.ts';
import { STORM_FAR } from './cloudStorm.ts';
import type { JumpOps } from './cloudJump.ts';

/** The grids' cells a side (both grids). */
export const BAKE_N = 256;

/**
 * The two grids (metres at the clouds' scale 1; each length is the scale times these): a cell's size and how many slices it stands
 * up from the floor (13 km of each). Not dials: where the bake's cells stand.
 */
export const BAKE_GRIDS = {
  near: { cell: 125, slices: 104 },
  far: { cell: 500, slices: 26 },
} as const;

/** The densities' picture: its depth, and the near grid's slices a channel apart (one shared at each seam, so a filtered tap never spans two). */
export const BAKE_D = { depth: 36, nearStride: 35, nearParts: 3, farChannel: 3 } as const;
/** The depths' picture: its depth, the near R's slices a channel apart, where the far O starts in channel 2. */
export const BAKE_R = { depth: 53, nearStride: 52, nearParts: 2, farR: 2, farO: 2, farOAt: 27, farG: 3 } as const;
/**
 * The light's picture, its near slices where the depths' stand. For the clouds' shadow on the ground, everything lit and the haze
 * (`cloudSunGpu.ts`): the near grid's e^(-strength x R) in channels 0 and 1; in the far grid's 26 slices, the whole line's
 * e^(-strength x (R + G)) in 2, for where the near grid has ended, and G's alone in 3, which goes on where the near grid's R leaves off.
 * For the clouds themselves (the march's `bakeReadNodes`), in the same two channels from slice `cloudsAt` up (one unread between, so a
 * filtered tap never spans the two): G's light at "On lower clouds"' own strength in 2, and that strength x G in 3, by the same weights.
 */
export const BAKE_L = { depth: BAKE_R.depth, nearStride: BAKE_R.nearStride, nearParts: BAKE_R.nearParts, cloudsAt: BAKE_R.farOAt } as const;
/**
 * How a cell's light is blended with its neighbours' across, on each axis: this share from each side and the rest its own, so 1/6, 2/3,
 * 1/6, a cubic B-spline's weights at its own cells, and a filtered tap between two cells then runs along that smooth curve. The light is
 * blended and never the depth: beside a cell 100 deep a blended depth is black at a twentieth of the way, so the edge stood against the
 * empty cell and drew the squares. (Unity's clouds filter their shadow's light by nearly these weights, a Gaussian's 1 to 3.4.) Not a
 * dial: a narrower blend leaves small steps along the squares and a wider one only blurs.
 */
export const BAKE_SOFT = 1 / 6;
/** The reads a cell's R takes toward the light, and the fewest its G takes (more where its line is longer: `bakeComputes`). */
export const BAKE_READS = 32;
/** The lines (a row or a column of the grids, every slice) one dispatch of each compute takes. */
export const BAKE_LINES_MOST = 8;
/**
 * Where a cell's R starts, a share of the light's reach: the third cone step's end, where the live steps stop. It must be
 * `LIGHT_STEPS.ends[DEPTH_STEPS - 1]` (`cloudLight.ts`, `cloudMarch.ts`), the program's light span: the clouds' consolidation, C1.7, ties the
 * two in `cloudBake.test.ts` rather than reading one from the other here (the march's module reads this one; the shader text the same).
 */
export const BAKE_FROM = 0.1;
/** The live light steps a bake program takes before its one read (`liveSteps` 1, 2, 3: Low's, Medium's and High's first part). */
export const BAKE_PICKS: readonly (readonly number[])[] = [[], [2], [1, 2], [0, 1, 2]];
/** Whole sweeps after the grid was made invalid before the march reads it (a cell's march reads its neighbours' densities). */
export const BAKE_SWEEPS_VALID = 2;
/** The grids' height (metres at scale 1): both stand this tall over their floor. */
export const BAKE_HEIGHT = BAKE_GRIDS.far.cell * BAKE_GRIDS.far.slices;

/** The live steps a `liveSteps` of `v` builds: whole, 1 to 3 (3 for anything not a number). */
export function liveStepsOf(v: number): number {
  if (!(v === v)) return 3;
  const n = Math.round(v);
  return n < 1 ? 1 : n > 3 ? 3 : n;
}

/**
 * A stored texel's place in its grid's window: the lattice offset from the window's centre cell of the cell kept at index `i`, the
 * centre kept at `cm` (both 0 to 255): ((i − cm + 384) mod 256) − 128, in −128 to 127. The window is the centre's −128 to +127.
 */
export function bakeRelOf(i: number, cm: number): number {
  return ((i - cm + 3 * (BAKE_N / 2)) % BAKE_N) - BAKE_N / 2;
}

/**
 * Where a continuous slice `w` (0 at the floor, one a cell) of a grid held in `parts` channels `stride` slices apart is read: the
 * channel `c` and the picture's depth coordinate `z` (texel middles at whole slices), clamped to the grid's slices so a filtered tap
 * never reaches past its stretch of the channel. `off` places the stretch within its channel (the far O's 27). Over nodes or numbers.
 */
export function bakePartOf<N>(o: JumpOps<N>, w: N, slices: number, stride: number, parts: number, depth: number, off: number, out: { c: N; z: N }): { c: N; z: N } {
  const wc = o.max(o.min(w, o.k(slices - 1)), o.k(0));
  const c = parts > 1 ? o.min(o.floor(o.div(wc, o.k(stride))), o.k(parts - 1)) : o.k(0);
  const local = o.sub(wc, o.mul(c, o.k(stride)));
  out.c = c;
  out.z = o.div(o.add(local, o.k(off + 0.5)), o.k(depth));
  return out;
}

/** Which grid, slice and quantity a depths texel's channel holds (the compute's rule, `bakeRTexelOf`'s numbers): -1 none. */
export const BAKE_KIND = { none: -1, nearR: 0, farR: 1, farO: 2, farG: 3 } as const;
/** A depths texel's channel `c` at depth `k`: its kind (`BAKE_KIND`) into out[0], its slice into out[1]. */
export function bakeRTexelOf(c: number, k: number, out: Float64Array): void {
  const N = BAKE_GRIDS.near.slices;
  const F = BAKE_GRIDS.far.slices;
  let kind: number = BAKE_KIND.none;
  let slice = 0;
  if (c < BAKE_R.nearParts) {
    slice = c * BAKE_R.nearStride + k;
    if (slice < N) kind = BAKE_KIND.nearR;
  } else if (c === BAKE_R.farR && k < F) {
    kind = BAKE_KIND.farR;
    slice = k;
  } else if (c === BAKE_R.farO && k >= BAKE_R.farOAt && k - BAKE_R.farOAt < F) {
    kind = BAKE_KIND.farO;
    slice = k - BAKE_R.farOAt;
  } else if (c === BAKE_R.farG && k < F) {
    kind = BAKE_KIND.farG;
    slice = k;
  }
  out[0] = kind;
  out[1] = slice;
}
/** A densities texel's channel `c` at depth `k`: 0 near, 1 far, -1 none into out[0]; its slice into out[1]. */
export function bakeDTexelOf(c: number, k: number, out: Float64Array): void {
  let kind = -1;
  let slice = 0;
  if (c < BAKE_D.nearParts) {
    slice = c * BAKE_D.nearStride + k;
    if (slice < BAKE_GRIDS.near.slices) kind = 0;
  } else if (k < BAKE_GRIDS.far.slices) {
    kind = 1;
    slice = k;
  }
  out[0] = kind;
  out[1] = slice;
}

// ------------------------------------------------------------------------------------------------ the cadence

/**
 * The scheduler's dials and state: [0] the period (s), [1] the sweep's carried fraction, [2] the sweep's next row, [3] rows swept since
 * the grids were last made invalid, [4] valid, [5] the near centre's column, [6] its row, [7] the far centre's column, [8] its row,
 * [9] a camera held, [10] the near cell (m), [11] the far cell (m), [12] the floor (world m), [13] the reach (m), [14..16] the light's
 * way baked (x, y, z), [17] the scale, [18] the grids' upward stretch, [19] the layer whose wind the grids ride (its slot),
 * [20] rows swept since the grids last came to stand elsewhere in the clouds.
 */
export const BAKE_STATE = new Float64Array(21);
BAKE_STATE[0] = 2;
/**
 * The frame's numbers, written by the caller field by field (a number handed across a call is a number made): [0] dt (s), [1] the
 * camera's x, [2] its z (metres, in the frame the grids ride: the world's less the drift of layer [19]), [3] reset (1), [4] the scale,
 * [5] the floor (world m, `bakeFloorFrame`'s), [6] the reach (m),
 * [7..9] the light's way (x, y, z), [10] the period (s), [11] the long shadows' cap (m), [12] the map's base spread (m, `t11.x`),
 * [13] the sky's openness's strength, [14] the grids' upward stretch (`bakeFloorFrame`'s: 1, or more where the stack's top stands
 * over the grids' 13 km; nought read as 1), [15] a whole bake allowed this frame (`BAKE_QUICK.screen`),
 * [16] and [17] free, [18] the share's multiplier while the grids are not valid (`bakeFirstSweeps`: nought or 1, the share alone), [19] the lowest drawn layer's slot in the stack (`bakeFloorFrame`'s), whose
 * wind the grids ride.
 */
export const BAKE_IN = new Float64Array(20);
/**
 * The frame's work: [0] lines handed over (`BAKE_LINES`), [1] valid (1), [2] sweeps finished since the start, [3] resets since the
 * start, [4] edges handed over since the start, [5] the sweep's place in its round (0 to 1), [6] lines dropped by a reset, [7] both
 * grids baked whole this frame (1: the quick first sweep, `BAKE_QUICK`), [8] the densities whole (1): every one of them is of the place it
 * is read for, though the light's way through them may still be being worked (the light handed over at dusk, its reach moved by a quality).
 */
export const BAKE_OUT = new Float64Array(9);
/**
 * The quick first sweep: `screen` 1 while the loading screen stands opaque, and in the first frames of a chain the Effects switch
 * has just put in place (`main.ts`' `drawFrame` writes it each draw). A frame of the cadence that finds the grids not valid then
 * bakes both whole at once (every density, then every depth, then their light: a cell's march reads its neighbours' densities, all
 * of them new, so one whole bake stands for the two sweeps) and they are valid that frame, so the screen lifts, or the new picture
 * comes, on the clouds' own shadow and their light bake, never on the first two sweeps' 4 s of the client's tile and the old light
 * march. Everywhere else in play the two sweeps' cadence stands: a whole bake in one frame is tens of milliseconds of card.
 */
export const BAKE_QUICK: { screen: number; settled: (() => boolean) | null; waitMs: number; waitFrames: number; waits: number } = {
  screen: 0,
  /**
   * Whether the bake leaves the loading screen nothing to wait for (handed in by the march's module, `GpuCloudPass.bakeSettled`): its
   * grids whole, or no bake to wait on (the clouds not drawn, the bake off or not landed, no layer drawn). Null with no clouds' pass.
   */
  settled: null,
  /** The last screen's wait for it, ms, and the frames it drew meanwhile (nought where nothing was waited for); screens that waited. */
  waitMs: 0,
  waitFrames: 0,
  waits: 0,
};
/** The most lines one frame may hand over (a sweep at 4 frames a second and a grid's worth of edges are fewer). */
export const BAKE_LINES_FRAME = 256;
/** The frame's lines: (axis, index) pairs, axis 0 a row (every column of it), 1 a column; index the stored one (0 to 255). */
export const BAKE_LINES = new Float64Array(2 * BAKE_LINES_FRAME);

/** The light's way moved more than this cosine's angle in one frame: handed over (the sun to the moon at dusk), the grids made invalid. */
const LIGHT_JUMP_COS = Math.cos((2 * Math.PI) / 180);

function pushLine(axis: number, at: number, n: number): number {
  if (n >= BAKE_LINES_FRAME) return n;
  const w = at - Math.floor(at / BAKE_N) * BAKE_N;
  BAKE_LINES[n * 2] = axis;
  BAKE_LINES[n * 2 + 1] = w;
  return n + 1;
}

/**
 * The edges a grid's centre moving from (ci0, cj0) to (ci, cj) brings in, onto the lines from `n`: for a move of +d the rows (or
 * columns) old + 128 .. new + 127, for −d new − 128 .. old − 129 (the window being the centre's −128 to +127). Answers the new count.
 */
function edgesInto(ci0: number, cj0: number, ci: number, cj: number, n: number): number {
  const half = BAKE_N / 2;
  const dj = cj - cj0;
  const di = ci - ci0;
  if (dj > 0) for (let r = cj0 + half; r <= cj + half - 1; r++) n = pushLine(0, r, n);
  else if (dj < 0) for (let r = cj - half; r <= cj0 - half - 1; r++) n = pushLine(0, r, n);
  if (di > 0) for (let c = ci0 + half; c <= ci + half - 1; c++) n = pushLine(1, c, n);
  else if (di < 0) for (let c = ci - half; c <= ci0 - half - 1; c++) n = pushLine(1, c, n);
  return n;
}

/**
 * One frame of the cadence (no arguments, no calls but the built-in floor and the edges' own): reads `BAKE_IN`, writes `BAKE_LINES`
 * and `BAKE_OUT`. A row of the sweep is a row of both grids at once (the near and the far cells kept at that stored row), and an edge
 * of either grid is handed over whole, both grids' cells on it worked again (the compute writes a texel's four channels together).
 */
export function bakeFrame(): void {
  const S = BAKE_STATE;
  const I = BAKE_IN;
  const O = BAKE_OUT;
  const n = BAKE_N;
  const sc = I[4] > 0 ? I[4] : 1;
  const cellN = BAKE_GRIDS.near.cell * sc;
  const cellF = BAKE_GRIDS.far.cell * sc;
  const ni = Math.floor(I[1] / cellN);
  const nj = Math.floor(I[2] / cellN);
  const fi = Math.floor(I[1] / cellF);
  const fj = Math.floor(I[2] / cellF);
  const up = I[14] > 1 ? I[14] : 1;
  // (Another layer the lowest drawn is another frame, so every kept cell stands elsewhere. The stack's version does not move when the
  // weather clears or lays a deck, and the floor alone misses it where two decks' bottoms share a 500 m slice: hence its own word.)
  let elsewhere = I[3] > 0.5 || S[9] < 0.5 || S[10] !== cellN || S[12] !== I[5] || S[17] !== sc || S[18] !== up || S[19] !== I[19];
  let invalid = elsewhere || S[13] !== I[6];
  const lc = S[14] * I[7] + S[15] * I[8] + S[16] * I[9];
  if (lc < LIGHT_JUMP_COS) invalid = true;
  let lines = 0;
  // A move of a quarter of the near grid in one frame, the camera's or the drift's (a jump; a fighter's 900 m/s is a cell in seven
  // frames), is no frame's edges.
  const adi = ni > S[5] ? ni - S[5] : S[5] - ni;
  const adj = nj > S[6] ? nj - S[6] : S[6] - nj;
  if (adi * 4 >= n || adj * 4 >= n) elsewhere = true;
  if (!invalid) {
    if (elsewhere) invalid = true;
    else {
      lines = edgesInto(S[5], S[6], ni, nj, lines);
      lines = edgesInto(S[7], S[8], fi, fj, lines);
      if (lines >= BAKE_LINES_FRAME) invalid = true;
    }
  }
  // (Made invalid by the light alone, the densities still stand; but a frame that drops the edges it moved over has some that do not.)
  if (invalid && (adi > 0 || adj > 0 || fi !== S[7] || fj !== S[8])) elsewhere = true;
  S[5] = ni;
  S[6] = nj;
  S[7] = fi;
  S[8] = fj;
  S[9] = 1;
  S[10] = cellN;
  S[11] = cellF;
  S[12] = I[5];
  S[13] = I[6];
  S[14] = I[7];
  S[15] = I[8];
  S[16] = I[9];
  S[17] = sc;
  S[18] = up;
  S[19] = I[19];
  if (I[10] > 0) S[0] = I[10];
  O[6] = 0;
  if (invalid) {
    O[6] = lines;
    lines = 0;
    S[1] = 0;
    S[3] = 0;
    S[4] = 0;
    O[3] += 1;
  } else O[4] += lines;
  if (elsewhere) S[20] = 0;
  // The frame's share of rows, its fraction carried: the grids whole every period whatever the frame rate. (On the game's
  // step, which the app caps at 50 ms, so under 20 frames a second slower than that.)
  let dt = I[0] > 0 ? I[0] : 0;
  // (Through the two sweeps after a reset, that share times `BAKE_IN[18]`, so the grids come whole sooner; at 1 it is left as it is.)
  if (S[4] < 0.5 && I[18] > 1) dt *= I[18];
  const share = (n * dt) / S[0] + S[1];
  let count = Math.floor(share);
  S[1] = share - count;
  if (count > n) {
    count = n;
    S[1] = 0;
  }
  if (count > BAKE_LINES_FRAME - lines) count = BAKE_LINES_FRAME - lines;
  const start = S[2];
  for (let r = 0; r < count; r++) lines = pushLine(0, start + r, lines);
  let next = start + count;
  if (next >= n) {
    next -= n;
    O[2] += 1;
  }
  S[2] = next;
  S[3] += count;
  if (S[3] >= n * BAKE_SWEEPS_VALID) {
    S[3] = n * BAKE_SWEEPS_VALID;
    S[4] = 1;
  }
  // (A density reads no neighbour, so one sweep has them all.)
  if (S[20] < n) S[20] += count;
  // The quick first sweep (`BAKE_QUICK`): not valid where a whole bake is allowed, both grids baked so this frame in place of its lines.
  O[7] = 0;
  if (S[4] < 0.5 && I[15] > 0.5) {
    S[3] = n * BAKE_SWEEPS_VALID;
    S[4] = 1;
    S[20] = n;
    O[7] = 1;
    lines = 0;
  }
  O[0] = lines;
  O[1] = S[4];
  O[8] = S[20] >= n ? 1 : 0;
  O[5] = next / n;
}

/**
 * The room the grids keep for a hero storm (`cloudHeroRun.ts`' `heroRoomInto` writes it each frame): [0] 1 where one stands or is due within hours, [1] the lowest
 * foot and [2] the highest top such a storm could stand with (world y). Once kept it stays till the world is left, so the grids' floor and stretch move once and never
 * as a storm comes or goes: each move starts them again, four seconds of the plainer light. Nought where none is near in time: the grids are then as they are without
 * any of this.
 */
export const BAKE_ROOM = new Float64Array(3);

/** Back to the start (an arrival's, a test's): no camera held, nothing swept, invalid. */
export function bakeReset(): void {
  BAKE_STATE[1] = 0;
  BAKE_STATE[2] = 0;
  BAKE_STATE[3] = 0;
  BAKE_STATE[4] = 0;
  BAKE_STATE[9] = 0;
  BAKE_STATE[20] = 0;
  BAKE_OUT.fill(0);
}

/**
 * The grids' floor (world metres) into `BAKE_IN[5]`: the lowest drawn band's bottom (a layer's base less the map's base spread,
 * `BAKE_IN[12]`), down to the far cell's lattice (at the scale `BAKE_IN[4]`), so the near and the far slices stand on one plane. NaN
 * with no layer drawn. Reads the stack as packed (`CLOUD_FEED`). Only the stack and its whole count are handed in.
 *
 * And that lowest drawn layer's slot into `BAKE_IN[19]` (the first of layers with one bottom: the low deck before its storm deck), whose
 * wind the grids ride: the low deck wherever it draws, the lowest of the others where it is off or clear.
 *
 * And the grids' upward stretch into `BAKE_IN[14]` (the row's check: a world whose storms top out over the floor's 13 km, Yavin 4's 14 km
 * ceiling with its dome, or a storm ceiling raised on the Storms tab, had its top clamped to the grids' last slice, so the cloud up
 * there was in no cell): 1 wherever the highest drawn layer's top stands within the grids' 13 km over the floor (every slice where it
 * was, to the bit), else the slices the top needs on the far lattice over the far grid's 26, so both grids' slices stand taller by that
 * share and reach it. On the lattice, so a top that moves a little moves nothing (a moved stretch makes the grids invalid).
 *
 * The high clouds' sheet (`cirrusSheet.ts`) stands in no cell: its shade goes into the light where a cell's line toward the light crosses
 * it, so it asks for no floor and no height. Alone in the sky it gives the grids its wind, and they stand on the ground: with the sheet's
 * own base for a floor, 8 km up, a place under it is followed up the light to there, which under a sun below some 8 degrees is past the
 * grids' edge, and the sheet's shade ended on a straight line across the land.
 */
export function bakeFloorFrame(stack: Float32Array | Float64Array | null, count: number): void {
  const I = BAKE_IN;
  I[5] = Number.NaN;
  I[14] = 1;
  I[19] = 0;
  if (!stack) return;
  const V = CLOUD_LAYER_VEC4 * 4;
  let lo = Number.POSITIVE_INFINITY;
  let hi = Number.NEGATIVE_INFINITY;
  let sheet = -1;
  for (let i = 0; i < count && i < CLOUD_LAYER_MAX; i++) {
    const o = i * V;
    if (!(stack[o + STACK_COUNT] > 0.5)) continue;
    if (stack[o + STACK_MARK] > 0.5) {
      sheet = i;
      continue;
    }
    // (A storm deck whose storms all stand past the march: the grids hold none of it.)
    if (STORM_FAR[i] > 0.5) continue;
    const b = stack[o + STACK_BASE] - I[12];
    if (b < lo) {
      lo = b;
      I[19] = i;
    }
    if (stack[o + STACK_TOP] > hi) hi = stack[o + STACK_TOP];
  }
  if (lo === Number.POSITIVE_INFINITY) {
    if (sheet < 0) return;
    I[19] = sheet;
    lo = CLOUD_SCALE[1];
    hi = lo;
  }
  // (And the room of a hero storm that may come, whether or not one stands: its foot may lie under every band's bottom, its top over every layer's.)
  if (BAKE_ROOM[0] > 0.5) {
    if (BAKE_ROOM[1] < lo) lo = BAKE_ROOM[1];
    if (BAKE_ROOM[2] > hi) hi = BAKE_ROOM[2];
  }
  const cellF = BAKE_GRIDS.far.cell * (I[4] > 0 ? I[4] : 1);
  I[5] = Math.floor(lo / cellF) * cellF;
  const need = Math.ceil((hi - I[5]) / cellF);
  if (need > BAKE_GRIDS.far.slices) I[14] = need / BAKE_GRIDS.far.slices;
}

/** The same as a number (the tests'): writes `BAKE_IN[4]`, `[12]`, `[5]`, `[14]` (the stretch) and `[19]` (the lowest layer). */
export function bakeFloorOf(stack: Float32Array | Float64Array | null, count: number, baseScale: number, sc: number): number {
  BAKE_IN[4] = sc;
  BAKE_IN[12] = baseScale;
  bakeFloorFrame(stack, count);
  return BAKE_IN[5];
}
