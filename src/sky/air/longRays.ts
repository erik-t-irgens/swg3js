// A trial, for the owner to judge by eye: the long rays of the hills and towers, laid over the haze's far cells. A far cell is some 40 pixels wide
// at 3840 and hundreds of metres long, so the edge of a ridge's shade is laid across it as wide as the cell is, and the shade close behind the
// ridge, within 150 m of what throws it, is left out of the cells altogether, which lets a glow stand before the dark side of a hill. Here the
// land's own shade is asked again, finely, and what the cells had too little or too much of is put right. Only that difference is ever added.
//
// The land's shade is kept as heights: over one place of the land the sun is free from such a height up. So one look at a place answers for every
// way of the eye that passes over it, and a line of looks along one compass way answers the whole upright sheet of ways that lie over it
// (`longFan.ts`). The lines stand by the compass and the ways by their height over the level, never by the screen, so turning the head moves none.
//
// Here stand the trial's numbers and the laws. Pure: no three's build here.
import { HAZE_REACH_M } from './airApi.ts';
import { NEAR_RAYS } from './nearRays.ts';

/** The owner's switch, read each frame; it builds nothing. */
export const LONG_RAYS = {
  /** Whether the long rays are worked and drawn. They begin where the sun maps end, so with no shafts near by there are none. */
  on: false,
};

/** The counts. */
export const LONG = {
  /** Lines round the compass: half a degree each, 11 pixels at 3840 in the middle of the picture, and 8 m, a cell of the land's shade, 1 km off. */
  lines: 768,
  /** Ways along each line, from far under the level to far over it, closest together at the level (`longAngle`). */
  ways: 160,
  /**
   * Stretches of land the line is counted in, and distances at which what a way has gathered is kept: the haze's own far slices, both of them. A
   * slice was given one word of the cells and is read evenly along its length, so only what is taken away slice for slice can never be more than
   * was laid there.
   */
  stretches: NEAR_RAYS.farSlices,
  /** Looks at the land along a stretch, laid side to side over the line's width as well. */
  looks: 8,
} as const;

/** How far over and under the level the last ways lie and where their light begins to go out, and how near the level they lie evenly, radians. */
export const LONG_WIDE = (60 * Math.PI) / 180;
export const LONG_FADE = (48 * Math.PI) / 180;
export const LONG_EVEN = (8 * Math.PI) / 180;
export const LONG_LAW = Math.asinh(LONG_WIDE / LONG_EVEN);

/** How far over the level way `j` lies, radians, under nought below it. */
export const longAngle = (j: number): number => LONG_EVEN * Math.sinh((((j + 0.5) / LONG.ways) * 2 - 1) * LONG_LAW);
/** The place of an angle among the ways, a fraction: `longAngle` backwards. */
export const longPlace = (e: number): number => (Math.asinh(e / LONG_EVEN) / LONG_LAW + 1) * 0.5 * LONG.ways - 0.5;
/** The first stretch of land begins at this much of the sun maps' end: near enough that a way 45 degrees off the level is followed from there. */
export const LONG_FIRST = 0.7;
/** Metres to the end of the haze's far slice `k`, `end` the sun maps' end: the rule the volume is laid by (`airTables.ts`' `sliceEnd`). */
export const longDepth = (k: number, end: number): number => end + (HAZE_REACH_M - end) * ((k + 1) / LONG.stretches) ** 2;
