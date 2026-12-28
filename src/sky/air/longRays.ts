// The long rays of the hills and towers, laid over the haze's far cells. A far cell is some 40 pixels wide at 3840 and hundreds of metres long,
// so the edge of a ridge's shade is laid across it as wide as the cell is, and the shade close behind the ridge, within 150 m of what throws it,
// is left out of the cells altogether, which lets a glow stand before the dark side of a hill. Here the land's own shade is asked again, finely,
// and what the cells had too little or too much of is put right. Only that difference is ever added.
//
// The land's shade is kept as heights: over one place of the land the sun is free from such a height up. So one look at a place answers for every
// way of the eye that passes over it, and a line of looks along one compass way answers the whole upright sheet of ways that lie over it
// (`longFan.ts`). The lines stand by the sun's bearing and the ways by their height over the level, never by the screen, so turning the head moves
// none.
//
// Here stand the fan's numbers and laws, each law once for plain numbers and for the card's (`LawOps`). Pure: no three's build here.
import type { LawOps } from './airShafts.ts';

/**
 * The counts. How many lines stand round the compass goes by the quality (`SHAFTS.long`), and the stretches of land a line is counted in are the
 * haze's own far slices (`SHAFTS.far`), at whose ends what a way has gathered is kept: a slice was given one word of the cells and is read evenly
 * along its length, so only what is taken away slice for slice can never be more than was laid there.
 */
export const LONG = {
  /** Ways along each line, from far under the level to far over it, closest together at the level (`longAngle`): a quarter of a degree there. */
  ways: 128,
  /** Looks at the land along a stretch, laid side to side over the line's width as well. */
  looks: 8,
  /**
   * How many ways over its own a way that has run into the land may take in its place, to go on along the land's top, for the pixels behind a crest
   * round which every way ends in it (`LONG_FAINT`). Four would do for a level crest; beside a slope the way over the land climbs from line to line.
   */
  climb: 6,
} as const;

/** How far over and under the level the last ways lie and where their light begins to go out, and how near the level they lie evenly, radians. */
export const LONG_WIDE = (60 * Math.PI) / 180;
export const LONG_FADE = (48 * Math.PI) / 180;
const LONG_EVEN = (6 * Math.PI) / 180;
const LONG_LAW = Math.asinh(LONG_WIDE / LONG_EVEN);

/**
 * `half` times twice the hyperbolic sine of `x`, and the hyperbolic arc sine of an `x` not under nought: places that lie evenly about nought and
 * from there each a share wider than the last.
 */
const spread = <N>(o: LawOps<N>, x: N, half: number): N => o.mul(o.sub(o.exp(x), o.exp(o.neg(x))), half);
const drawn = <N>(o: LawOps<N>, x: N): N => o.log(o.add(x, o.sqrt(o.add(o.mul(x, x), 1))));

/** How far over the level way `j` lies, radians, under nought below it. */
export const longAngle = <N>(o: LawOps<N>, j: N): N => spread(o, o.kept(o.mul(o.sub(o.mul(o.add(j, 0.5), 2 / LONG.ways), 1), LONG_LAW)), 0.5 * LONG_EVEN);
/** The place of an angle among the ways, a fraction: `longAngle` backwards. */
export const longPlace = <N>(o: LawOps<N>, e: N): N => o.sub(o.mul(o.add(o.div(o.mul(o.sign(e), drawn(o, o.div(o.abs(e), LONG_EVEN))), LONG_LAW), 1), 0.5 * LONG.ways), 0.5);
/**
 * Within how much of the sun's bearing the lines lie evenly, radians, on either side of it, and wider apart from there round to its back. A ridge's
 * shade is laid no finer than a line is wide, and it is seen against the sun, where the air is brightest: there a line is 2.2 times as narrow as
 * lines laid evenly round would be, and with the sun behind one 2.4 times as wide.
 */
const LONG_ROUND = 0.6;
const LONG_TURN = Math.asinh(Math.PI / LONG_ROUND);
/** How far off the sun's bearing the place `u` round the lines lies (0 to 1, and round again), radians, half round to either side. */
export const longOff = <N>(o: LawOps<N>, u: N): N => spread(o, o.kept(o.mul(o.sub(u, o.floor(o.add(u, 0.5))), 2 * LONG_TURN)), 0.5 * LONG_ROUND);
/** The place of a bearing `a` off the sun's round the lines, half a turn under nought to half a turn over it: `longOff` backwards. */
export const longLine = <N>(o: LawOps<N>, a: N): N => o.div(o.mul(o.sign(a), drawn(o, o.kept(o.div(o.abs(a), LONG_ROUND)))), 2 * LONG_TURN);
/**
 * The first stretch of land begins at this much of the sun maps' end: near enough that a way 45 degrees off the level is followed from there.
 * Every stretch ends as the haze's far slices do (`farSliceEnd`).
 */
export const LONG_FIRST = 0.7;
/**
 * What a way weighs past where the land took it, one that comes so far weighing 1: read beside a clear way it is not seen, and where every way round
 * a pixel ends in the land, behind a peak narrower than a line, it is all there is and is read whole.
 */
export const LONG_FAINT = 1 / 512;
/** How much of the sun a place must have over or under what the cells said of it for the difference to be worked: under this nobody sees it. */
export const LONG_LEAST = 0.004;
