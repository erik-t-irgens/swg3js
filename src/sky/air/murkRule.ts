// From SWG's fog rows to the murk of a place and the clear air of a world: the one rule, in five steps.
//
// SWG gives every area of a world a fog for each of the weather's five levels. Most of a world wears one area's, and that is the
// world's own air: how clear it is goes by the weather alone, and the owner's clear day says where it starts. What another area has
// over it is murk: extra air that lies on that area's ground and nowhere else (`murkMap.ts` lays it, `murkNodes.ts` draws it).
//
//   1. A slip in the table is mended: a level between the clear day and the severe one whose fog is over twice BOTH its neighbours'.
//      SWG has four (a light rain on Etyyy thicker than its storm, a wood there, Lok's outpost, one of Naboo's): the middle of the
//      two takes its place.
//   2. The levels are held in order: no area is clearer in worse weather.
//   3. The commonest ground's own fog at the same level, treated the same, is taken off.
//   4. What is left is held in order again: a world's own air may thicken faster than an area's with the weather, and the murk a
//      swamp has by day would else thin out as a storm comes.
//   5. The unit is ours: SWG's fog falls by the square of the way, ours by the way itself, and the two agree where a fiftieth of a
//      thing is left. Extra air is per km.
//
// Pure: plain numbers, no table and no row in it, so the worker, the game and the tests run this very code.
import { KOSCHMIEDER } from './airParams.ts';
import { MURK_LEVELS } from './murkApi.ts';

/** SWG's fog leaves a fiftieth where density times way is this: exp(-(d x)^2) = 0.02. */
const SQUARE_FAR = Math.sqrt(-Math.log(0.02));

/** SWG's density (per metre, its square law) as our air per km with the same far sight. */
export function airOf(density: number): number {
  return density > 0 ? (KOSCHMIEDER * density * 1000) / SQUARE_FAR : 0;
}

/** Whether level `l` of an area's five densities is a slip: over twice both its neighbours'. The first and the last level have but one, and are taken as they stand. */
export function isSlip(d: ArrayLike<number>, l: number): boolean {
  return l > 0 && l < MURK_LEVELS - 1 && d[l] > 2 * d[l - 1] && d[l] > 2 * d[l + 1];
}

/** Steps 1 and 2: an area's five densities with its slips mended and its levels in order, into `out` (another array than `d`). */
export function heldLevels(d: ArrayLike<number>, out: Float64Array): Float64Array {
  for (let l = 0; l < MURK_LEVELS; l++) out[l] = isSlip(d, l) ? Math.sqrt(d[l - 1] * d[l + 1]) : d[l];
  for (let l = 1; l < MURK_LEVELS; l++) if (out[l] < out[l - 1]) out[l] = out[l - 1];
  return out;
}

/** All five steps: the extra air per km of an area over the commonest ground at each level, from SWG's densities of both, into `out`. */
export function murkOf(d: ArrayLike<number>, common: ArrayLike<number>, out: Float64Array): Float64Array {
  const own = heldLevels(d, new Float64Array(MURK_LEVELS));
  const base = heldLevels(common, new Float64Array(MURK_LEVELS));
  for (let l = 0; l < MURK_LEVELS; l++) {
    const more = airOf(own[l]) - airOf(base[l]);
    out[l] = more > 0 ? more : 0;
    if (l > 0 && out[l] < out[l - 1]) out[l] = out[l - 1];
  }
  return out;
}

/**
 * The clear air's share of the world's clear day at each level, from the commonest ground's densities: its clear day's over its own
 * (a storm with ten times the fog sees a tenth as far), so 1 on the clear day and never more in worse weather. A world whose
 * commonest ground has no fog on a clear day has nothing to measure by, and its weather takes nothing off.
 */
export function clearShares(common: ArrayLike<number>, out: Float64Array): Float64Array {
  const base = heldLevels(common, new Float64Array(MURK_LEVELS));
  for (let l = 0; l < MURK_LEVELS; l++) out[l] = base[0] > 0 ? base[0] / base[l] : 1;
  return out;
}
