// The thin rays between leaves, laid over the soft shafts of the haze's near cells (`airShafts.ts`). A cell is some 24 pixels wide at 3840,
// so a gap between two leaves is laid across it as wide as the cell is. Here the sun's own maps are asked again, along the sun's beams, and
// what the cells had too little or too much of is put right. Only that difference is ever added, so nothing is lit twice.
//
// Every way the eye can look along one line that starts at the sun lies in one flat sheet with the sun in it. A place `s` metres aside of the
// way to the sun, whose highest thing stands `h` metres toward the sun, is lit for just the ways nearer the sun than atan(s / h). So one look
// at a map answers every way of its sheet, and a fan of such sheets round the sun answers the whole picture (`thinFan.ts`).
//
// Here stand the fan's numbers and laws, each law once for plain numbers and for the card's (`LawOps`). Pure: no three's build here.
import type { LawOps } from './airShafts.ts';

/** The fan's counts. How many ways each line has goes by the quality (`SHAFTS.thin`). */
export const FAN = {
  /** Lines round the sun: two thirds of a degree each, which some 15 degrees off it is about 4 pixels at 3840. */
  lines: 512,
  /** The most ways a line has, closest together by the sun (`fanAngle`): the count is laid for so many, whatever the quality takes of them. */
  ways: 128,
  /** Stretches the ground aside of the sun is counted in, each about a sixth longer than the last. */
  spans: 64,
  /** Looks at a map along a stretch, no fewer and no more; it is otherwise one a dot of the map. */
  along: [8, 32],
} as const;

/** How far off the sun the last way lies, and where its light begins to go out so that it ends without an edge, radians. */
export const FAN_WIDE = (100 * Math.PI) / 180;
export const FAN_FADE = (85 * Math.PI) / 180;
/** The last stretch ends this much past the maps' end, so that the farthest place asked is inside one. */
export const FAN_PAST = 1.03;
/** How much wider than the screen both fans take the view to be: the lines and the ways next to those seen are read with them, and so are worked. */
export const VIEW_WIDE = 1.06;

/** How far off the sun way `j` of `ways` lies, radians: by the square of its place, so they are closest where the rays draw together. */
export const fanAngle = <N>(o: LawOps<N>, j: N, ways: N): N => {
  const f = o.div(o.add(j, 0.5), ways);
  return o.mul(o.mul(f, f), FAN_WIDE);
};
/** The place of an angle among the ways, a fraction: `fanAngle` backwards, for no angle under nought. */
export const fanPlace = <N>(o: LawOps<N>, angle: N, ways: N): N => o.sub(o.mul(o.sqrt(o.div(angle, FAN_WIDE)), ways), 0.5);
/**
 * Distances along each way at which what it has gathered is kept: the ends of the last three quarters of the near cells' own slices
 * (`nearSliceEnd`), so that between two of them the fan and the cells are read alike. Nearer than the first of them (under 3.5 m) next to no
 * light has gathered.
 */
export const fanKept = (slices: number): number => slices - Math.floor(slices / 4);
