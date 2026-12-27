// A trial, for the owner to judge by eye: the thin rays between leaves, laid over the soft shafts of the haze's near cells. A cell is some 24
// pixels wide at 3840, so a gap between two leaves is laid across it as wide as the cell is. Here the sun's own maps are asked again, along the
// sun's beams, and what the cells had too little or too much of is put right. Only that difference is ever added, so nothing is lit twice.
//
// Every way the eye can look along one line that starts at the sun lies in one flat sheet with the sun in it. A place `s` metres aside of the
// way to the sun, whose highest thing stands `h` metres toward the sun, is lit for just the ways nearer the sun than atan(s / h). So one look
// at a map answers every way of its sheet, and a fan of such sheets round the sun answers the whole picture (`thinFan.ts`).
//
// Here stand the trial's numbers and the fan's laws. Pure: no three's build here.
import { NEAR_FROM_M } from './nearRays.ts';

/** The owner's numbers, read each frame; none of them builds anything. */
export const THIN_RAYS = {
  /** Whether the thin rays are worked and drawn. They stand on the near cells, so with no shafts near by there are none. */
  on: false,
  /** How much of the difference is laid on: 1 is what the maps say, 0 none of it. */
  strength: 1,
  /**
   * How soft a ray's sides are: how many of the fan's lines wide each look at the maps is spread. A line is two thirds of a degree round the
   * sun, which some 15 degrees off it is about 4 pixels at 3840. 1 leaves no gap between the lines and is as sharp as they can show.
   */
  soft: 1,
};

/**
 * Whether the picture would take the rays at all, the thin ones and the long: the effects' chain asks their pass (`thinPass.ts`) each frame while
 * Effects and "God rays" are on in the settings, and not otherwise. `since` is how many times the air has been worked since it last asked.
 * Unasked, neither fan is worked, for nothing would lay it on.
 */
export const RAYS_ASKED = { since: 100 };
/** (A few, since the air may be worked more than once for one picture.) */
export const raysAsked = (): boolean => RAYS_ASKED.since <= 8;

/** The fan's counts. */
export const FAN = {
  /** Lines round the sun. Twice as many are a little nearer the truth far off the sun and cost a tenth of a millisecond more at 3840 by 1600. */
  lines: 512,
  /** Ways along each line, closest together by the sun (`fanAngle`). */
  angles: 128,
  /** Stretches the ground aside of the sun is counted in, each about a sixth longer than the last. */
  spans: 64,
  /**
   * Distances along each way at which what it has gathered is kept: the ends of the last so many of the near cells' own slices, so that between
   * two of them the fan and the cells are read alike. Nearer than the first of them (2.7 m) next to no light has gathered.
   */
  depths: 24,
  /** Looks at a map along a stretch, no fewer and no more; it is otherwise one a dot of the map. */
  along: [8, 32],
} as const;

/** How far off the sun the last way lies, and where its light begins to go out so that it ends without an edge, radians. */
export const FAN_WIDE = (100 * Math.PI) / 180;
export const FAN_FADE = (85 * Math.PI) / 180;
/** The last stretch ends this much past the maps' end, so that the farthest place asked is inside one. */
export const FAN_PAST = 1.03;

/** How far off the sun way `j` of a line lies, radians: by the square of its place, so they are closest where the rays draw together. */
export const fanAngle = (j: number): number => FAN_WIDE * ((j + 0.5) / FAN.angles) ** 2;
/** The place of an angle among the ways, a fraction: `fanAngle` backwards. */
export const fanPlace = (angle: number): number => Math.sqrt(Math.max(angle, 0) / FAN_WIDE) * FAN.angles - 0.5;
/** Metres to distance `k` of those kept, of `slices` near cells deep, `end` the maps' end (`airTables.ts`' `sliceEnd`). */
export const fanDepth = (k: number, slices: number, end: number): number => NEAR_FROM_M * Math.exp((Math.log(end / NEAR_FROM_M) * (slices - FAN.depths + k)) / (slices - 1));
/** Metres aside at which stretch `g` ends, the first being about one `dot` of the finest map wide. */
export const fanSpanEnd = (g: number, dot: number, end: number): number => dot * Math.exp((Math.log((end * FAN_PAST) / dot) * (g + 1)) / FAN.spans);
