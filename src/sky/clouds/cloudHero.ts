// A hero storm: one big storm whose shape was made outside the game and packed into one block of bytes (`tools/clouds/heroPack.mjs`),
// as one more term of the cut on our map (`cloudRecipe.ts`' `recipeCutWiredOf`, beside our own anvil). From a world place it works the place in the storm's
// own frame, reads the pieces that reach it and answers one number, H, nought to one: how much of the storm is there. H lowers the cut's threshold toward
// the calibrated cut of "Hero fill" (the lower of the two stands), brings in the hero's own Carving and Wispy edges, and measures the column from the base
// to the storm's lid. So the light, the haze, the bake and the ground's shade are the clouds' own. At H nought every number is today's to the bit.
//
// Written once over the shape's operations (`ShapeOps`), so the card and node run one text; the block's read is handed in.
//
// The storm belongs to its own storm layer: its caller works it only where the layer carries the storm's mark, as our own anvil's egg is read, or every
// layer whose heights hold the point would lay it again.
//
// The storm's life is a handful of numbers (`HeroLife`), written each frame from its age (`heroLifeInto`): a lid that rises, an anvil that spreads from the
// moment the lid meets the ceiling, a floor that rises under the dying tower. Full grown they are `HERO_GROWN`, which leaves the shape as it was made.
//
// Its turning is our noise's, not the shape's: the place the noise is read at goes round the storm's middle (`turnX`, `turnZ`), so the storm's outline stands and
// its heads wind about it. A shape that turned as one piece would read as a model on a stand.
import { SHAPE_NUM, type ShapeOps } from './cloudShape.ts';
import type { Lanes } from './cloudRecipe.ts';

// ---------------------------------------------------------------------------------------------------------------------- the owner's dials

/** Whose a storm's tower, anvil or base is: our own storm's, the made shape's, or nobody's (left out, so the other two can be looked at alone); and the words for each, by its number. */
export const PIECE_OURS = 0;
export const PIECE_MADE = 1;
export const PIECE_NONE = 2;
export const PIECE_WORDS: readonly string[] = ['our own', 'made shape', 'none'];

/** The hero's dials (more is more). Every number is a start for the owner's eye; metres are at a cloud scale of 1 and shrink with it. */
export const HERO_TUNE = {
  /** The storm's three pieces, each the made shape's to start (`PIECE_MADE`). A piece taken back is our own storm's there at once: it is the storm slice that lays ours, so no program is made. */
  tower: PIECE_MADE,
  anvil: PIECE_MADE,
  base: PIECE_MADE,
  /** Hero size: the storm's width over the shape's own; 1, as it was made. (Its height is the world's: from the cloud layer's base to the ceiling and the overshoot.) */
  size: 1,
  /** Hero anvil width: the anvil's width over the shape's own, every way; 1. */
  anvilWidth: 1,
  /** Hero base width: the low skirt's width over the shape's own; 0.65. At 1 it is a flat plate as wide as the anvil's upwind side, and from 40 km the storm stands like a mushroom; at 0.65 the tower widens into its own foot. */
  baseWidth: 0.65,
  /** Hero skin out (m): how far outside the tower's skin our noise may still raise cloud; 800, with the skin in below. */
  skinOut: 800,
  /** Hero skin in (m): how far inside its skin the tower is whole, so how deep our noise may bite; 1,100. A thin skin (400 in, 200 out) covers the tower in small knobs and pits; this deep, the heads stand as big and round as our own heaps'. */
  skinIn: 1100,
  /** Hero fill: the cover the storm's heart is cut at; 1, whole, as "Storm core fill" and "Anvil fill". */
  fill: 1,
  /** Hero carving: the hero's own Carving; 0.15, half our own storms' (0.3): in the desk's pictures the bare shape at 0 reads as packed sand, and at half its billows stand crisp and round. */
  carving: 0.15,
  /** Hero wispy edges: the hero's own Wispy edges; 0.125, half our own storms' (0.25), judged in the same pictures with the carving; 0 is the bare shape. */
  wispy: 0.125,
  /** Hero density: 1.6, our own storms' (cumulonimbus's in the types' table). */
  density: 1.6,
  /** Hero turn (degrees): the tower and the base turned from the way they stand; 0. */
  turn: 0,
  /** The tower's own lean laid downwind (1), or the storm turned any way, by its own seed (0); 1, since real towers lean with the wind. */
  leanDownwind: 1,
  /**
   * Hero full shape: how long a step may grow before a coarser copy of the shape is read, over the length at which that copy's own points are as far apart
   * as the step. 2: the march's steps are 1.6% of the distance, so at 1 the tower's crumbs were gone from 13 km out and its heads from 25; at 2 the
   * tower's half copy comes at 25 km, its quarter at 50, and the anvil's and the base's half at 50.
   */
  fullShape: 2,
  /** Turns an hour: how fast the tower's heads wind about its middle; 1.5, some twenty metres a second at its rim: half a real storm's pace (about three an hour), since the slower turn looks the heavier. */
  turns: 1.5,
  /** Hero bands (degrees for every km up the storm): how far round its heads are drawn for each km they stand higher, so they lie in slanting bands. 5: the heads lean round it and are still round; from 10 they are drawn out into streaks. */
  banding: 5,
  /** Big storms: whether the weather brings any (1), by each world's own chance (`cloudHeroWeather.ts`), or none (0): the weather is then what it is without them, to the bit. 1. */
  weather: 1,
  /** Big storm grows for (minutes): from its first heap to its anvil spread, which is as its rain begins; 15: a strong storm's top climbs ten metres a second and more, so eleven km in a quarter of an hour. */
  grows: 15,
  /** Big storm fades for (minutes): from the end of its rain to the last shred of its anvil; 15, as it grew. (A real anvil hangs an hour or more; the two together part one rain's storm from the next one's.) */
  fades: 15,
  /** Rain falls downwind (km): how far down the wind from the tower the storm's rain comes down; 6, so the base under the tower stands dry and dark, as a great storm's does, and the rain meets a walker beside it. */
  rainAside: 6,
};
/** Every dial's start: what the weather's own rule of its big storms reads (`cloudHeroBorn.ts`), so a player's sliders move how one looks and never which one comes. */
export const HERO_START: Readonly<typeof HERO_TUNE> = Object.freeze({ ...HERO_TUNE });
/** Each dial's slider: its two ends and its step. (The two skins are held besides to what the shape's bytes hold: `HERO_SKIN`.) */
export type HeroDial = keyof typeof HERO_TUNE;
export const HERO_RANGE: Readonly<Record<HeroDial, readonly [number, number, number]>> = Object.freeze({
  tower: [PIECE_OURS, PIECE_NONE, 1],
  anvil: [PIECE_OURS, PIECE_NONE, 1],
  base: [PIECE_OURS, PIECE_NONE, 1],
  size: [0.5, 2, 0.05],
  anvilWidth: [0.5, 2, 0.05],
  baseWidth: [0.3, 1.5, 0.05],
  skinOut: [50, 1000, 25],
  skinIn: [50, 1200, 25],
  fill: [0, 1, 0.01],
  carving: [0, 1, 0.01],
  wispy: [0, 1, 0.005],
  density: [0.2, 4, 0.05],
  turn: [-180, 180, 5],
  leanDownwind: [0, 1, 1],
  fullShape: [1, 8, 0.25],
  turns: [0, 6, 0.1],
  banding: [0, 45, 1],
  weather: [0, 1, 1],
  grows: [5, 90, 1],
  fades: [5, 90, 1],
  rainAside: [0, 12, 0.5],
});
/** The dials that are a choice of words, by the numbers the words stand for (the copied line writes the word, and either is taken). */
const HERO_CHOICES: Readonly<Partial<Record<HeroDial, readonly string[]>>> = Object.freeze({ tower: PIECE_WORDS, anvil: PIECE_WORDS, base: PIECE_WORDS, leanDownwind: ['off', 'on'], weather: ['off', 'on'] });
/** The dials' change (`clouds({ tune: { hero: { carving: 0.3, base: 'our own' } } })`): each held to its range; words for anything held or refused. */
export function tuneHero(o: Record<string, unknown>): string[] {
  const words: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (!(k in HERO_TUNE)) {
      words.push(`hero: "${k}" is not one of ${Object.keys(HERO_TUNE).join(', ')}`);
      continue;
    }
    const key = k as HeroDial;
    const choice = HERO_CHOICES[key];
    const n = choice && typeof v === 'string' ? choice.indexOf(v) : typeof v === 'number' ? v : Number.NaN;
    if (!Number.isFinite(n) || (choice && !(n in choice))) {
      words.push(`hero.${k}: ${JSON.stringify(v) ?? String(v)} is not ${choice ? choice.map((w) => `'${w}'`).join(', ') : 'a number'}`);
      continue;
    }
    const [lo, hi] = HERO_RANGE[key];
    HERO_TUNE[key] = Math.min(hi, Math.max(lo, n));
    if (HERO_TUNE[key] !== n) words.push(`hero.${k} held to ${HERO_TUNE[key]} (its range ${lo} to ${hi})`);
  }
  return words;
}

/** The anvil's edge eased over this share of its half-width while it spreads (no part of it shows while the reveal stands past the rim, as a full-grown storm's does). */
const REVEAL_EASE = 0.08;
/** For the sky's light under the anvil: its cloud counted whole within this share of its half-width and gone past the next, and hung over the lowest part of its own depth. */
const ROOF_IN = 0.45;
const ROOF_OUT = 0.95;
const ROOF_DEPTH = 0.62;
/** Past any storm: a lid that stands over everything, or a floor under it. */
const OPEN = 1e6;

/**
 * How the storm grows and dies (`heroLifeInto`), by the desk's pictures of it against real ones. It rises as a round-headed column, narrow at first (a fifth of
 * its width at birth, so it stands as one heap among small ones) and `COLUMN_ROUND` of its tower's own reach in radius as its top meets the ceiling (4.5 km for a
 * tower that reaches 9.9), wider toward its foot by `COLUMN_TAPER` of each metre down.
 */
const COLUMN_ROUND = 0.456;
const COLUMN_YOUNG = 0.2;
const COLUMN_TAPER = 0.15;
/**
 * The low skirt stands at its own size all its life and is shown outward from the column: thinning from `SKIRT_WHOLE` of the column's radius out to nothing at
 * `SKIRT_ROUND` of it, so a young storm has a few low heaps about its foot and they come out with it; and it is as thick as it will be at `SKIRT_THICK` of the
 * climb. (Drawn in to a small width instead, with its height kept, its broad heaps stand as spikes.)
 */
const SKIRT_ROUND = 2;
const SKIRT_EASE = 1.5;
const SKIRT_WHOLE = SKIRT_ROUND * Math.sqrt(1 - 1 / SKIRT_EASE);
const SKIRT_THICK = 0.4;
/** The share of its grown time in which the anvil spreads to its rim and the column widens to the whole of the shape; past it the storm is `HERO_GROWN` to the bit. */
const SPREAD = 0.4;
/**
 * Dying, in shares of the time our own storms rain out in: the skirt is gone at a half; the floor has risen past the tower's top at one and a half, the tower eaten
 * meanwhile from outside to `WORN` metres deep; and the anvil, left hanging, thins from a half on to the storm's end.
 */
const SKIRT_GONE = 0.5;
const FLOOR_UP = 1.5;
const WORN = 600;
const ANVIL_THINS = 0.5;
/** The least height the storm's column is measured over (metres). */
const LEAST_COLUMN = 500;
/** The share of the grown-and-growing part at which a storm's top meets the ceiling, at least and at most: a made storm always climbs, and always meets it. */
const CEIL_LEAST = 0.25;
const CEIL_MOST = 0.75;

// ---------------------------------------------------------------------------------------------------------------------- the packed file

/** One piece as the packed file's header holds it (axes x, z, up; metres of the shape's own). */
export interface HeroPiece {
  /** Points along each side of the full copy (4k + 1), the first point's place, the metres between two. */
  points: number[];
  lo: number[];
  step: number;
  /** The heights its cloud starts and ends at, by the shape's own outline. */
  foot: number;
  top: number;
  /** How far from the middle its cloud reaches, whichever copy is read; the tower's, how far its skin does. */
  reach: number;
  /** Where the full, the half and the quarter copy start in the block. */
  copies: number[][];
  /** The anvil's and the base's: the thickness from which a point is wholly cloud (their coarser copies are averaged by it). */
  whole?: number;
  /**
   * The tower's: the distance its bytes run to either side of the skin; the clear air its box keeps about the skin; how far over its top its skin stands by the
   * bytes themselves; and its own lean (metres sideways for every metre up).
   */
  clamp?: number;
  clear?: number;
  over?: number;
  lean?: number[];
}
export interface HeroHead {
  version: number;
  name: string;
  credit: string;
  block: number[];
  gap: number;
  pieces: { tower: HeroPiece; anvil: HeroPiece; base: HeroPiece };
}
/** The version of the packed file this rule reads. */
export const HERO_VERSION = 2;
const PIECES = ['tower', 'anvil', 'base'] as const;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const threeOf = (v: unknown, good: (q: number) => boolean): v is number[] => Array.isArray(v) && v.length === 3 && v.every((q) => finite(q) && good(q));
/** What is wrong with one piece of a header whose block has these sides, in words ('' where nothing is). */
function pieceWrong(P: Partial<HeroPiece> | null | undefined, block: readonly number[], tower: boolean): string {
  if (P === null || typeof P !== 'object') return 'is missing';
  if (!threeOf(P.points, (q) => Number.isInteger(q) && q > 4 && q % 4 === 1)) return 'has no sides its coarser copies can hold';
  if (!threeOf(P.lo, () => true) || !finite(P.step) || !(P.step > 0)) return 'has no place';
  if (!finite(P.foot) || !finite(P.top) || !(P.top > P.foot) || !finite(P.reach) || !(P.reach > 0)) return 'has no height or no width';
  const n = P.points;
  const copies = P.copies;
  if (!Array.isArray(copies) || copies.length !== 3 || !copies.every((c, l) => threeOf(c, (q) => Number.isInteger(q) && q >= 0) && c.every((q, a) => q + (n[a] - 1) / 2 ** l + 1 <= block[a]))) return 'has a copy that is not in the block';
  if (tower) {
    if (!finite(P.clamp) || !(P.clamp > 0) || !finite(P.clear) || !(P.clear > 0) || !(P.clear <= P.clamp) || !finite(P.over)) return "does not say how far its skin's distances run";
    if (!Array.isArray(P.lean) || P.lean.length !== 2 || !P.lean.every(finite)) return 'does not say how it leans';
  } else if (!finite(P.whole) || !(P.whole > 0)) return 'does not say from what thickness it is whole';
  return '';
}
/**
 * What is wrong with a packed file's header, in words ('' where nothing is). Every number the shape's table and the storm's numbers of a frame are worked from
 * is looked at here, so a damaged file is refused while our own storm still stands, and no frame ever meets one.
 */
function headWrong(head: Partial<HeroHead> | null): string {
  if (head === null || typeof head !== 'object') return 'its header is not one';
  if (head.version !== HERO_VERSION) return `it is of version ${head.version}, and this game reads version ${HERO_VERSION}: pack it again (tools/clouds/heroPack.mjs)`;
  if (typeof head.name !== 'string' || typeof head.credit !== 'string') return 'its header names no storm or nobody who made it';
  if (!threeOf(head.block, (q) => Number.isInteger(q) && q > 1)) return "its header does not say its block's sides";
  for (const name of PIECES) {
    const wrong = pieceWrong(head.pieces?.[name], head.block, name === 'tower');
    if (wrong) return `its ${name} ${wrong}`;
  }
  return '';
}
/** The header of a packed file, whole and checked, and where its block starts (squeezed: the browser opens it with `DecompressionStream('gzip')`); throws in words where the file is no hero storm or a damaged one. */
export function heroHeadOf(bytes: Uint8Array): { head: HeroHead; from: number } {
  if (bytes.length < 8 || String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== 'HERO') throw new Error('it is not a hero storm file');
  const from = 8 + bytes[4] + bytes[5] * 256 + bytes[6] * 65536;
  let head: Partial<HeroHead> | null = null;
  try {
    head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, from))) as Partial<HeroHead> | null;
  } catch {
    throw new Error('its header cannot be read');
  }
  const wrong = headWrong(head);
  if (wrong) throw new Error(wrong);
  return { head: head as HeroHead, from };
}

const TOWER = 0;
const ANVIL = 1;
const BASE = 2;
/** Rows of a piece in the shape's table, and of the whole table: three pieces and the block's own row. */
const ROWS = 5;
export const HERO_ROWS = 3 * ROWS + 1;
/**
 * The shape's table (four numbers a row, written once when a shape is loaded): for each piece the first point's place and one over the metres between two;
 * the last point's number along each side and the step in metres from which the half copy is read (the quarter from twice it: a copy is read
 * once the step is as long as its points are apart, `HERO_TUNE.fullShape` times over); the middles of the three copies' first points, and beside the first
 * half the piece's width. Last, one over the block's sides.
 */
export function heroRowsOf(head: HeroHead): Float32Array {
  const out = new Float32Array(HERO_ROWS * 4);
  PIECES.forEach((name, p) => {
    const P = head.pieces[name];
    out.set([P.lo[0], P.lo[1], P.lo[2], 1 / P.step], p * ROWS * 4);
    out.set([P.points[0] - 1, P.points[1] - 1, P.points[2] - 1, P.step * 2], (p * ROWS + 1) * 4);
    P.copies.forEach((c, l) => out.set([c[0] + 0.5, c[1] + 0.5, c[2] + 0.5, l === 0 ? ((P.points[0] - 1) * P.step) / 2 : 0], (p * ROWS + 2 + l) * 4));
  });
  out.set([1 / head.block[0], 1 / head.block[1], 1 / head.block[2], 0], (HERO_ROWS - 1) * 4);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------- the storm's numbers, once a frame

/** Where a hero stands: its core (in the frame the points are read in), its storm layer's place in the stack, that layer's base, the ceiling and the full-grown overshoot (world y), its downwind, its seed (0 to 1), the calibrated cut of "Hero fill" and the clouds' scale (`CLOUD_SCALE`). */
export interface HeroStand {
  layer: number;
  x: number;
  z: number;
  base: number;
  ceiling: number;
  over: number;
  ax: number;
  az: number;
  seed: number;
  cut: number;
  scale: number;
}
/** The storm's life as the rule takes it, written each frame from its age (`heroLifeInto`). */
export interface HeroLife {
  /** The rising lid's top (world y), and how round it is: the radius of its dome and of the column under it (metres). */
  lid: number;
  round: number;
  /** The floor rising under a dying tower (world y). */
  under: number;
  /** How far dying has worn the tower, nought to one (`WORN` metres deep at one). */
  wear: number;
  /** How far out the anvil has spread, a share of its half-width; how much of the anvil and of the base is there (the base no farther out than the column lets it: `SKIRT_ROUND`). */
  reveal: number;
  anvil: number;
  base: number;
  /** The anvil's length downwind and upwind over its half-width. */
  down: number;
  up: number;
  /** Hours since the storm's birth, for its turn. */
  hours: number;
}
/**
 * The full-grown storm. `down` is our own anvil's at the end of its mature hour (`cloudStormSlice.ts`' `stormAnvilOf`: 27.7 km downwind over 15.3 km
 * across). `up` is the shape's own: ours reaches 0.27 upwind, which would hide the anvil's upwind side inside the tower's own head.
 */
export const HERO_GROWN: Readonly<HeroLife> = Object.freeze({ lid: 2 * OPEN, round: OPEN, under: -OPEN, wear: 0, reveal: 4, anvil: 1, base: 1, down: 1.81, up: 1, hours: 0 });

/** Vectors of the storm's own numbers. */
export const HERO_VECS = 10;
/** The vector whose x is the hero's own layer: a deck that holds storms and a storm deck may both carry the storm's mark, and the hero stands in one of them. */
export const HERO_LAYER_AT = 9;
/** What the stood storm covers, every copy of its shape: its circle about the core, its foot and its top (world y). Kept by the writer for the skip's bound and the layer's band; past it H is nought. */
export const HERO_REACH = new Float64Array(3);
/**
 * The stood storm's lengths for the storm list, as our own storms' stand there: [0] its lid (world y; under nought where neither its tower nor its anvil is the
 * made shape's), [1] its anvil's half-width across the wind, [2] how far that reaches downwind and [3] upwind (metres; nought with no anvil; [1] under nought where
 * the anvil is our own storm's).
 */
export const HERO_LENGTHS = new Float64Array(4);
/** The two skins as they stand, out and in (world metres): the sliders', or the most the shape's bytes hold on this world and at this size; and those two mosts, for the words beside the sliders. */
export const HERO_SKIN = new Float64Array(4);
/**
 * What a stand makes of the shape's heights and skins (`heroSpan`): [0] the shape's metres for a metre up; [1] the byte's share for a world metre of distance;
 * [2] the skin in and [3] the skin out, as such shares; [4] the most the skin out may be; [5] the foot it stands on, the same all its life; [6] the top and [7] the
 * lowest of what stands of it now (world y), whichever copy is read; [8] the low skirt's width over the shape's own.
 */
export const HERO_SPAN = new Float64Array(9);
/**
 * A stand's span into `HERO_SPAN`: the one rule for how tall a hero storm stands, for the storm's own numbers of the frame (`writeHero`) and for the room the light
 * bake keeps for one that may come (`cloudHeroRun.ts`' `heroRoomInto`). The anvil's top stands at the ceiling, half a point over its last point with cloud; the
 * base's foot at the layer's base. By its life: a rising storm is no taller than its lid, and one that rains out no lower than what is left of it.
 */
export function heroSpan(s: HeroStand, life: HeroLife, shape: HeroHead): void {
  const T = HERO_TUNE;
  const O = HERO_SPAN;
  const tower = shape.pieces.tower;
  const anvil = shape.pieces.anvil;
  const base = shape.pieces.base;
  const lid = s.ceiling + s.over;
  const tall = Math.max(lid - s.base, 1);
  const iv = (tower.top - tower.foot) / tall;
  // A distance in the shape is this many world metres at the least, whichever way it lies: the storm is as wide as "Hero size" and as tall as the world.
  const metre = Math.min(T.size * s.scale, 1 / iv);
  const held = 2 * (tower.clamp as number);
  const share = 1 / (held * metre);
  // The skins, never past what the bytes tell: past the deepest byte the heart would not be whole, past the clear air's the storm would stand everywhere.
  const clear = (tower.clear as number) / held;
  const outer = Math.min(Math.max(T.skinOut, 1) * s.scale * share, clear);
  O[0] = iv;
  O[1] = share;
  O[2] = Math.min(Math.max(T.skinIn, 1) * s.scale * share, 0.5);
  O[3] = outer;
  O[4] = clear;
  O[8] = Math.max(T.baseWidth, 0.05);
  // Its foot: a cloud's base is flat, and under the layer's base the tower's skin closes within the way the base's own does (half a point and the box's empty
  // one), so a deep skin hangs nothing under the storm and opens no empty air to the march there. Its top: the tower's skin over the lid, or the anvil's box.
  O[5] = s.base - (base.foot - base.step / 2 - base.lo[2]) / iv;
  const high = Math.min(lid + (outer * held + (tower.over as number)) / iv, life.lid + outer / share);
  const hangs = anvil.top + anvil.step / 2;
  // The rising floor's skin: none of the tower is under it, and none is left at all once it is over the tower's top.
  const low = life.under - outer / share;
  O[6] = s.ceiling + (anvil.lo[2] + (anvil.points[2] - 1) * anvil.step - hangs) / iv;
  O[7] = s.ceiling + (anvil.lo[2] - hangs) / iv;
  if (!(life.reveal > 0)) {
    // No anvil yet: the tower, and the low skirt's box beside it.
    O[6] = high;
    const skirt = s.base + (base.lo[2] + (base.points[2] - 1) * base.step - (base.foot - base.step / 2)) / iv;
    if (life.base > 0 && skirt > high) O[6] = skirt;
  } else if (low < high && high > O[6]) O[6] = high;
  if (low < high && low < O[7]) O[7] = low;
  if (life.base > 0 || O[7] < O[5]) O[7] = O[5];
}
/**
 * A made storm's own clock, a kept record: [0] its age as our storms' table counts it, a share of a storm's life; that table's moments, as such shares: [1] its top
 * meets the ceiling (over one: a storm of ours would never), [2] it begins to rain out, [3] how long that takes; [4] the minutes since its birth; and its own moments,
 * in minutes since then, which are its rain's (`cloudHeroBorn.ts`) or, for one stood by hand, `cloudHeroRun.ts`': [5] grown, [6] it begins to rain out, [7] gone.
 */
export const HERO_AGE = new Float64Array([0.35, 0.12, 0.385, 0.154, 45.5, 15.5, 75.5, 90.5]);
/** The share of its growing its top climbs for; in the rest its anvil spreads. */
const CLIMBS = 0.5;
/** Its age as the table counts it when [0] its top meets the ceiling and [1] it is grown, its anvil out to the rim; and [2] the minutes to the first of them (`partsInto`). */
const PARTS = new Float64Array(3);
/**
 * The storm's own moments laid over the table's: it climbs and spreads its anvil in its growing, stands in the grown part from there to the end of its rain, and rains
 * out and lingers in its fading. So the table is told an age it knows, and the rain, the wetness, the lightning and the ring of heaps follow a storm that lives as
 * long as its rain; and one of a long rain spreads its anvil no slower than one of a short.
 */
function partsInto(): void {
  const A = HERO_AGE;
  const g = Math.max(A[2], 1e-6);
  const cs = Math.min(CEIL_MOST * g, Math.max(CEIL_LEAST * g, A[1]));
  PARTS[0] = cs;
  PARTS[1] = cs + SPREAD * (g - cs);
  PARTS[2] = CLIMBS * A[5];
}
/** The minutes since its birth (`HERO_AGE[4]`) from its age as the table counts it ([0]) and the moments ([1] to [3], [5] to [7]). */
export function heroMinutesInto(): void {
  partsInto();
  const A = HERO_AGE;
  const a = A[0];
  const g = Math.max(A[2], 1e-6);
  if (a < PARTS[0]) A[4] = (a / PARTS[0]) * PARTS[2];
  else if (a < PARTS[1]) A[4] = PARTS[2] + ((a - PARTS[0]) / (PARTS[1] - PARTS[0])) * (A[5] - PARTS[2]);
  else if (a < g) A[4] = A[5] + ((a - PARTS[1]) / (g - PARTS[1])) * (A[6] - A[5]);
  else A[4] = A[6] + ((a - g) / Math.max(1 - g, 1e-6)) * (A[7] - A[6]);
}
/** And back: its age as the table counts it ([0]) from the minutes since its birth ([4]); one, and over, past the end of its life. */
export function heroShareInto(): void {
  partsInto();
  const A = HERO_AGE;
  const m = A[4];
  const g = Math.max(A[2], 1e-6);
  if (m < PARTS[2]) A[0] = (m / PARTS[2]) * PARTS[0];
  else if (m < A[5]) A[0] = PARTS[0] + ((m - PARTS[2]) / (A[5] - PARTS[2])) * (PARTS[1] - PARTS[0]);
  else if (m < A[6]) A[0] = PARTS[1] + ((m - A[5]) / (A[6] - A[5])) * (g - PARTS[1]);
  else A[0] = g + ((m - A[6]) / Math.max(A[7] - A[6], 1e-6)) * (1 - g);
}
/**
 * The storm's life at its age (`HERO_AGE`, its minutes worked here), into a kept record. Its parts meet: the lid rises from under the storm's foot, where nothing of it
 * shows, to the ceiling and its overshoot; from then the anvil spreads out under the ceiling and draws out downwind while the column widens to the shape's own tower;
 * grown, it is `HERO_GROWN` to the bit; raining out, the skirt goes first, the floor rises through the tower, and the anvil is left hanging and thins to nothing.
 */
export function heroLifeInto(s: HeroStand, shape: HeroHead, L: HeroLife): void {
  const A = HERO_AGE;
  const G = HERO_GROWN;
  heroMinutesInto();
  heroSpan(s, G, shape);
  const out1 = HERO_SPAN[3] / HERO_SPAN[1];
  const in1 = HERO_SPAN[2] / HERO_SPAN[1];
  const foot = HERO_SPAN[5];
  const lid = s.ceiling + s.over;
  const a = A[0];
  const cs = PARTS[0];
  const g = Math.max(A[2], 1e-6);
  const r = Math.max(A[3], 1e-6);
  const wide = shape.pieces.tower.reach * HERO_TUNE.size * s.scale;
  const round = COLUMN_ROUND * wide;
  L.lid = G.lid;
  L.round = G.round;
  L.under = G.under;
  L.wear = G.wear;
  L.reveal = G.reveal;
  L.anvil = G.anvil;
  L.base = G.base;
  L.down = G.down;
  L.up = G.up;
  L.hours = A[4] / 60;
  if (a < cs) {
    const x = Math.max(a, 0) / cs;
    L.lid = foot - out1 + (lid - foot + out1) * x;
    L.round = round * (COLUMN_YOUNG + (1 - COLUMN_YOUNG) * x);
    const k = Math.min(1, x / SKIRT_THICK);
    L.base = k * k * (3 - 2 * k);
    L.reveal = 0;
    L.down = 1;
    return;
  }
  const q = (a - cs) / (SPREAD * (g - cs));
  if (q < 1) {
    const e = q * (2 - q);
    const P = shape.pieces.anvil;
    // (At the end the whole tower stands within the column, and the whole skirt within the circle it is shown in, however wide the sliders make them.)
    const skirt = (shape.pieces.base.reach * HERO_SPAN[8] * HERO_TUNE.size * s.scale) / SKIRT_WHOLE;
    const whole = Math.max(wide + out1, skirt);
    L.round = round + (whole - round) * e;
    // (The dome's middle rises to the lid itself, so that at the end nothing of the shape is under its roundness.)
    L.lid = lid - round * (1 - e) + L.round;
    L.reveal = (P.reach / (((P.points[0] - 1) * P.step) / 2) + REVEAL_EASE) * e;
    L.down = 1 + (G.down - 1) * e;
    return;
  }
  if (a <= g) return;
  const w = (a - g) / r;
  // (Thinned evenly: its cloud shows only over the middle of the way down, and eased at the ends it would be gone in a minute.)
  L.base = 1 - Math.min(1, w / SKIRT_GONE);
  // (From a skin's depth under the foot, where it takes nothing away, to a skin's over the highest of the tower, where nothing is left.)
  const f = Math.min(1, w / FLOOR_UP);
  L.under = foot - in1 + (HERO_SPAN[6] + out1 - foot + in1) * f;
  L.wear = f * f * (3 - 2 * f);
  const thins = g + r * ANVIL_THINS;
  L.anvil = 1 - Math.min(1, Math.max(0, (a - thins) / Math.max(1 - thins, 1e-6)));
}
/**
 * The storm's numbers of the frame into `out` (`HERO_VECS` vectors), and its reach. Nothing is made: records and typed arrays in, typed arrays out.
 *   0: the core's x and z, the lid's top (world y), the calibrated cut of "Hero fill"
 *   1: the tower's turn, its cosine and sine over the size; the shape's metres for a metre up; half the banding (radians for a metre of the shape's height)
 *   2: the downwind over the size; one over the anvil's length downwind and upwind
 *   3: the shape's height at world y nought for the tower, the anvil and the base; one over the anvil's width across
 *   4: the tower's distance byte (as a share) where it is whole and where it is gone; how much of the anvil and the base stands, over the thickness that is whole
 *   5: Hero carving, Hero wispy edges, Hero density; the height the anvil hangs at (world y, for the sky's light under it)
 *   6: the middle of the rising lid's dome (world y) and its radius, the wear and the rising floor
 *   7: how far the anvil has spread, one over the size and "Hero full shape", the ceiling, the byte's share for a world metre of distance
 *   8: one over the base's width; how much of the anvil stands; the storm's foot and its top (`HERO_REACH`'s, for the heights the march and the light look for cloud in)
 *   9: the storm layer it stands in, its place in the stack; where the tower's skin has closed under its flat foot (world y) and one over the way it closes in; half the slow turn (radians)
 */
export function writeHero(s: HeroStand, life: HeroLife, shape: HeroHead, out: Float32Array): void {
  const T = HERO_TUNE;
  // (Whose each piece is, taken out by names of its own: read as `T.base`, a whole number, the compiler takes the storm's `s.base` below for the same field and
  // makes a number at each of its reads.)
  const { tower: whoseTower, anvil: whoseAnvil, base: whoseBase } = T;
  const tower = shape.pieces.tower;
  const anvil = shape.pieces.anvil;
  const base = shape.pieces.base;
  const size = T.size * s.scale;
  const lid = s.ceiling + s.over;
  heroSpan(s, life, shape);
  const iv = HERO_SPAN[0];
  const share = HERO_SPAN[1];
  const inner = HERO_SPAN[2];
  const outer = HERO_SPAN[3];
  HERO_SKIN[0] = outer / share;
  HERO_SKIN[1] = inner / share;
  HERO_SKIN[2] = HERO_SPAN[4] / share;
  HERO_SKIN[3] = 0.5 / share;
  const lean = tower.lean as number[];
  const ll = Math.sqrt(lean[0] * lean[0] + lean[1] * lean[1]);
  let c = 1;
  let n = 0;
  if (T.leanDownwind > 0.5) {
    if (ll > 1e-6) {
      c = (s.ax * lean[0] + s.az * lean[1]) / ll;
      n = (s.az * lean[0] - s.ax * lean[1]) / ll;
    }
  } else {
    c = Math.cos(s.seed * 2 * Math.PI);
    n = Math.sin(s.seed * 2 * Math.PI);
  }
  const more = (T.turn * Math.PI) / 180;
  const mc = Math.cos(more);
  const mn = Math.sin(more);
  out[0] = s.x;
  out[1] = s.z;
  // (A column of some height always, or a storm just born would measure its few heaps' heights over nought.)
  const high = Math.max(Math.min(lid, life.lid), s.base + LEAST_COLUMN * s.scale);
  out[2] = high;
  out[3] = s.cut;
  out[4] = (c * mc - n * mn) / size;
  out[5] = (n * mc + c * mn) / size;
  out[6] = iv;
  out[7] = (T.banding * Math.PI) / 360 / 1000;
  const wide = Math.max(T.anvilWidth, 0.05);
  const skirt = HERO_SPAN[8];
  out[8] = s.ax / size;
  out[9] = s.az / size;
  out[10] = 1 / (life.down * wide);
  out[11] = 1 / (life.up * wide);
  // The tower between the layer's base and the lid; the anvil's top at the ceiling, half a point over its last point with cloud; the base's foot at the layer's base.
  const hangs = anvil.top + anvil.step / 2;
  const stands = base.foot - base.step / 2;
  out[12] = tower.foot - s.base * iv;
  out[13] = hangs - s.ceiling * iv;
  out[14] = stands - s.base * iv;
  out[15] = 1 / wide;
  // A piece that is not the made shape's stands nowhere: the tower's skin closed under every distance its bytes hold, the anvil and the base of no thickness.
  // (Plain branches into the kept slots: a choice between a whole nought and a fraction makes the fraction a number.)
  out[16] = -2;
  out[17] = -1;
  out[18] = 0;
  out[19] = 0;
  out[33] = 0;
  if (whoseTower === PIECE_MADE) {
    out[16] = 0.5 - inner;
    out[17] = 0.5 + outer;
  }
  if (whoseAnvil === PIECE_MADE) {
    out[18] = life.anvil / (anvil.whole as number);
    out[33] = life.anvil;
  }
  if (whoseBase === PIECE_MADE) out[19] = life.base / (base.whole as number);
  out[20] = T.carving;
  out[21] = T.wispy;
  out[22] = T.density;
  out[23] = s.ceiling - (ROOF_DEPTH * (anvil.top - anvil.foot)) / iv;
  out[24] = life.lid - life.round;
  out[25] = life.round;
  out[26] = life.wear * Math.min(WORN * s.scale * share, 0.5);
  out[27] = life.under;
  out[28] = life.reveal;
  out[29] = 1 / (size * Math.max(T.fullShape, 0.1));
  out[30] = s.ceiling;
  out[31] = share;
  out[32] = 1 / skirt;
  // Its reach. The tower's cloud ends where its distance is the outer skin's, so nowhere past its skin's own farthest place and that much more (a distance
  // grows by no more than a metre a metre), nor past the rising lid's column at its foot; the anvil's and the base's where their boxes do, whose outermost points
  // are empty in every copy, and no farther than each has spread. Only of what stands now: the march walks every metre of it that is empty air.
  const skin = outer * 2 * (tower.clamp as number);
  const rim = (life.reveal * (anvil.points[0] - 1) * anvil.step) / 2;
  let far = 0.5;
  if (life.reveal > 0) far = Math.max(life.down, life.up, 1) * wide * Math.min(anvil.reach, rim);
  if (life.base > 0) far = Math.max(far, Math.min(base.reach * skirt, (SKIRT_ROUND * life.round) / size));
  if (life.under - outer / share < HERO_SPAN[6]) far = Math.max(far, Math.min(tower.reach + skin, (life.round + COLUMN_TAPER * Math.max(life.lid - life.round - HERO_SPAN[5], 0) + outer / share) / size));
  HERO_REACH[0] = far * size;
  out[34] = HERO_SPAN[7];
  HERO_REACH[1] = out[34];
  HERO_REACH[2] = HERO_SPAN[6];
  out[35] = HERO_REACH[2];
  out[HERO_LAYER_AT * 4] = s.layer;
  out[37] = HERO_SPAN[5];
  out[38] = 1 / Math.max(s.base - HERO_SPAN[5], 1);
  // (Half the angle, and whole turns left out: the rule wants the half, and a number of some days' turning would step on the card.)
  const spun = T.turns * life.hours;
  out[39] = (spun - Math.round(spun)) * Math.PI;
  // And its lengths, for the storm list.
  HERO_LENGTHS[0] = -1;
  HERO_LENGTHS[1] = 0;
  HERO_LENGTHS[2] = 0;
  HERO_LENGTHS[3] = 0;
  if (whoseTower === PIECE_MADE || whoseAnvil === PIECE_MADE) HERO_LENGTHS[0] = high;
  if (whoseAnvil === PIECE_OURS) HERO_LENGTHS[1] = -1;
  if (whoseAnvil === PIECE_MADE) {
    // (By its box's own ends, whose outermost points are empty: a shape need not stand in the middle of its box. No farther than it has spread.)
    const out1 = size * wide;
    HERO_LENGTHS[1] = Math.min(rim, Math.max(-anvil.lo[1], anvil.lo[1] + (anvil.points[1] - 1) * anvil.step)) * out1;
    HERO_LENGTHS[2] = Math.min(rim, anvil.lo[0] + (anvil.points[0] - 1) * anvil.step) * out1 * life.down;
    HERO_LENGTHS[3] = Math.min(rim, -anvil.lo[0]) * out1 * life.up;
  }
}

// ---------------------------------------------------------------------------------------------------------------------- the rule

/** The shape's operations with the two the turn needs. */
export interface HeroOps<N> extends ShapeOps<N> {
  sin(a: N): N;
  cos(a: N): N;
}
export const HERO_NUM: HeroOps<number> = { ...SHAPE_NUM, sin: Math.sin, cos: Math.cos };

/** The block's read: smoothly between its points, at a place given in shares of its sides, as a share of a byte's 255; made only where `want` is over nought, and `none` elsewhere (a branch on the card). */
export type HeroRead<N> = (u: N, v: N, w: N, want: N, none: N) => N;

/** What the cut takes of the hero at a point. */
export interface HeroCut<N> {
  /** How much of the storm is there, nought to one: the largest of its three pieces'. */
  H: N;
  /** The storm's own cloud over the point (metres), for the sky's light under it: counted as our own anvil's is. */
  above: N;
  /** How far the place our noise is read at is moved, metres along x and z, for the storm's turn and its bands. */
  turnX: N;
  turnZ: N;
  /** What H brings in, the same at every point (`heroGivenInto`): the lid the column runs to (world y), the threshold, the skin's two dials, the density. */
  lid: N;
  cut: N;
  carve: N;
  wispy: N;
  density: N;
}
/** What the hero makes of a point: the cut's, and its three pieces apart. */
export interface HeroPoint<N> extends HeroCut<N> {
  tower: N;
  anvil: N;
  base: N;
}
export function newHeroPoint(): HeroPoint<number> {
  return { H: 0, tower: 0, anvil: 0, base: 0, above: 0, turnX: 0, turnZ: 0, lid: 0, cut: 1, carve: 0, wispy: 0, density: 1 };
}

/** How far either way the pixel's own dither moves the step the copies are picked by, a share of it: from three quarters to five quarters of it. */
const SMEAR = 0.5;
/**
 * The step a point's copy is picked by: the march's own (metres to the next sample), moved by the pixel's own dither (nought to one, the far steps' fraction,
 * `jit`; a half leaves it as it is). So where one copy hands over to the next, neighbouring pixels, and one pixel's own frames, hand over at distances spread from
 * four fifths to four thirds of the place itself, and the history blends them: no line stands there.
 */
export function heroStepOf<N>(o: Pick<ShapeOps<N>, 'k' | 'add' | 'mul'>, step: N, dither: N): N {
  return o.mul(step, o.add(o.k(1 - SMEAR / 2), o.mul(o.k(SMEAR), dither)));
}

/** One piece's byte at a place of the shape (x, z, up), from the copy the step asks for; `none` outside the piece's box. */
function pieceOf<N>(o: HeroOps<N>, rows: readonly Lanes<N>[], p: number, x: N, z: N, up: N, step: N, none: N, read: HeroRead<N>): N {
  const one = o.k(1);
  const a = rows[p * ROWS];
  const b = rows[p * ROWS + 1];
  const c0 = rows[p * ROWS + 2];
  const c1 = rows[p * ROWS + 3];
  const c2 = rows[p * ROWS + 4];
  const B = rows[HERO_ROWS - 1];
  const gx = o.mul(o.sub(x, a.x), a.w);
  const gz = o.mul(o.sub(z, a.y), a.w);
  const gu = o.mul(o.sub(up, a.z), a.w);
  const inside = o.min(o.min(o.min(gx, o.sub(b.x, gx)), o.min(gz, o.sub(b.y, gz))), o.min(gu, o.sub(b.z, gu)));
  // (One read: the copy is picked whole, by three shares that are nought or one. The half copy's points are every second, the quarter's every fourth.)
  const far = o.clamp01(o.mul(o.sub(step, o.mul(b.w, o.k(2))), o.k(1e20)));
  const mid = o.sub(o.clamp01(o.mul(o.sub(step, b.w), o.k(1e20))), far);
  const near = o.sub(o.sub(one, mid), far);
  const scale = o.add(near, o.add(o.mul(mid, o.k(0.5)), o.mul(far, o.k(0.25))));
  const at = (s0: N, s1: N, s2: N, g: N, over: N): N => o.mul(o.add(o.add(o.add(o.mul(s0, near), o.mul(s1, mid)), o.mul(s2, far)), o.mul(g, scale)), over);
  return read(at(c0.x, c1.x, c2.x, gx, B.x), at(c0.y, c1.y, c2.y, gz, B.y), at(c0.z, c1.z, c2.z, gu, B.z), inside, none);
}

/**
 * The hero at a world place: `X`, `Z` in the frame the core was written in, `y` the world height, `step` the metres to the next sample as `heroStepOf`
 * hands them (nought: the full copy). `h` the storm's vectors (`writeHero`), `rows` the shape's table (`heroRowsOf`). `keep` names a value on the card and is
 * the value itself over numbers. One read for a piece the place lies in the box of, none past it: two where two of them overlap. Into `out`.
 */
export function heroPointOf<N>(o: HeroOps<N>, keep: (name: string, v: N) => N, X: N, y: N, Z: N, step: N, h: readonly Lanes<N>[], rows: readonly Lanes<N>[], read: HeroRead<N>, out: HeroPoint<N>): HeroPoint<N> {
  const one = o.k(1);
  const zero = o.k(0);
  const dx = o.sub(X, h[0].x);
  const dz = o.sub(Z, h[0].y);
  const lift = keep('HeroY', o.mul(y, h[1].z));
  const fine = keep('HeroS', o.mul(step, h[7].y));
  // The tower: the place turned back by "Hero turn", over the size.
  const rx = o.add(o.mul(dx, h[1].x), o.mul(dz, h[1].y));
  const rz = o.sub(o.mul(dz, h[1].x), o.mul(dx, h[1].y));
  const upT = o.add(lift, h[3].x);
  const skin = pieceOf(o, rows, TOWER, rx, rz, upT, fine, one, read);
  // Its distance met by the rising column's (a dome on a round body, wider toward its foot) and the rising floor's, and worn from outside. (Full grown both stand a
  // thousand km off and the wear is nought.)
  const over = o.sub(y, h[6].x);
  const domed = o.max(over, zero);
  const off = keep('HeroR', o.add(o.mul(dx, dx), o.mul(dz, dz)));
  const round = o.pow(o.add(off, o.mul(domed, domed)), o.k(0.5));
  const dome = o.add(o.k(0.5), o.mul(o.sub(o.sub(round, h[6].y), o.mul(o.k(COLUMN_TAPER), o.sub(domed, over))), h[7].w));
  const floor = o.add(o.k(0.5), o.mul(o.sub(h[6].w, y), h[7].w));
  const dist = o.add(o.max(skin, o.max(dome, floor)), h[6].z);
  out.tower = keep('HeroT', o.mul(o.sub(one, o.smoothstep(h[4].x, h[4].y, dist)), o.clamp01(o.mul(o.sub(y, h[9].y), h[9].z))));
  // The anvil: along the wind and across it, drawn out more downwind than up, and shown as far out as it has spread.
  const al = o.add(o.mul(dx, h[2].x), o.mul(dz, h[2].y));
  const ac = o.sub(o.mul(dz, h[2].x), o.mul(dx, h[2].y));
  const lee = o.clamp01(o.mul(al, o.k(1e20)));
  const u = o.mul(al, o.add(o.mul(h[2].w, o.sub(one, lee)), o.mul(h[2].z, lee)));
  const v = o.mul(ac, h[3].w);
  const half = rows[ANVIL * ROWS + 2].w;
  const rim = o.div(o.pow(o.add(o.mul(u, u), o.mul(v, v)), o.k(0.5)), half);
  const spread = o.clamp01(o.mul(o.sub(h[7].x, rim), o.k(1 / REVEAL_EASE)));
  out.anvil = keep('HeroA', o.min(one, o.mul(o.mul(pieceOf(o, rows, ANVIL, u, v, o.add(lift, h[3].y), fine, zero, read), h[4].z), spread)));
  // The base under it, turned with the tower, by its own width, and shown as far out as the column lets it (full grown, a column of a thousand km, all of it).
  const circle = o.mul(o.k(SKIRT_ROUND), h[6].y);
  const shown = o.clamp01(o.mul(o.sub(one, o.div(off, o.mul(circle, circle))), o.k(SKIRT_EASE)));
  out.base = keep('HeroB', o.min(one, o.mul(o.mul(pieceOf(o, rows, BASE, o.mul(rx, h[8].x), o.mul(rz, h[8].x), o.add(lift, h[3].z), fine, zero, read), h[4].w), shown)));
  out.H = keep('HeroH', o.max(o.max(out.tower, out.anvil), out.base));
  // The storm's own cloud over the point: the anvil's depth where it hangs over it, the tower up to its lid where the tower stands.
  const roof = o.mul(o.sub(one, o.smoothstep(o.k(ROOF_IN), o.k(ROOF_OUT), rim)), o.mul(o.min(h[8].y, one), spread));
  out.above = keep('HeroUp', o.max(o.mul(roof, o.max(o.sub(h[7].z, o.max(y, h[5].w)), zero)), o.mul(out.tower, o.max(o.sub(h[0].z, y), zero))));
  // The turn and the bands: how far off its own place the noise is read, so that it goes round the storm's middle by twice `phi`, from x toward z. The anvil streams and
  // does not turn, so where it is the larger the noise stands. (`about` is one, and nought exactly with no turn: a card's sine of nought need not be.)
  const phi = o.add(h[9].w, o.mul(h[1].w, upT));
  const about = o.mul(o.clamp01(o.mul(o.mul(phi, phi), o.k(1e20))), o.sub(one, o.clamp01(o.mul(o.sub(out.anvil, o.max(out.tower, out.base)), o.k(1e20)))));
  const sn = keep('HeroSn', o.mul(o.sin(phi), about));
  const cn = keep('HeroCn', o.cos(phi));
  const far = o.mul(sn, o.k(2));
  out.turnX = o.mul(far, o.sub(o.mul(cn, dz), o.mul(sn, dx)));
  out.turnZ = o.mul(far, o.sub(o.mul(o.sub(zero, cn), dx), o.mul(sn, dz)));
  heroGivenInto(h, out);
  return out;
}
/** The threshold the hero asks of the cut at a point: from one, no cloud, toward the calibrated cut of "Hero fill" by H. */
export function heroThresholdOf<N>(o: Pick<ShapeOps<N>, 'k' | 'add' | 'sub' | 'mul'>, hero: Pick<HeroCut<N>, 'H' | 'cut'>): N {
  return o.add(o.sub(o.k(1), hero.H), o.mul(hero.cut, hero.H));
}
/**
 * Whether the hero's noise is what stands at a point: one where its threshold is the lower of the two, by which the cut went (`threshold`, `recipeCutWiredOf`'s), and
 * nought where the map's own cloud beside it is, whose noise must not turn.
 */
export function heroLeadsOf<N>(o: Pick<ShapeOps<N>, 'k' | 'add' | 'sub' | 'mul' | 'clamp01'>, hero: HeroCut<N>, threshold: N): N {
  return o.clamp01(o.mul(o.sub(threshold, o.sub(heroThresholdOf(o, hero), o.k(1e-4))), o.k(1e20)));
}
/** What the storm hands the cut whole, the same at every point of it, from its vectors. */
export function heroGivenInto<N>(h: readonly Lanes<N>[], out: HeroCut<N>): void {
  out.lid = h[0].z;
  out.cut = h[0].w;
  out.carve = h[5].x;
  out.wispy = h[5].y;
  out.density = h[5].z;
}

// ---------------------------------------------------------------------------------------------------------------------- over numbers

/** The block's read over numbers, as the card's sampler reads it (smoothly between the points, no smaller copies): the tests' and the desk's. */
export function heroReadNum(block: Uint8Array, size: readonly number[]): HeroRead<number> {
  const [w, h, d] = size;
  return (u, v, t, want, none) => {
    if (!(want > 0)) return none;
    let x = u * w - 0.5;
    let y = v * h - 0.5;
    let z = t * d - 0.5;
    const i = Math.min(Math.max(Math.floor(x), 0), w - 2);
    const j = Math.min(Math.max(Math.floor(y), 0), h - 2);
    const k = Math.min(Math.max(Math.floor(z), 0), d - 2);
    x -= i;
    y -= j;
    z -= k;
    const a = (k * h + j) * w + i;
    const row = (q: number): number => block[q] + (block[q + 1] - block[q]) * x;
    const p0 = row(a) + (row(a + w) - row(a)) * y;
    const p1 = row(a + w * h) + (row(a + w * h + w) - row(a + w * h)) * y;
    return (p0 + (p1 - p0) * z) / 255;
  };
}
/** Numbers four at a time as the vectors the rule reads. */
export function heroLanesOf(a: Float32Array): Lanes<number>[] {
  return Array.from({ length: a.length / 4 }, (_, i) => ({ x: a[i * 4], y: a[i * 4 + 1], z: a[i * 4 + 2], w: a[i * 4 + 3] }));
}
