// The low deck's fair-weather top, for the ships' ceiling (the GPU port's pass 3, wave 2, maker B; `src/vehicles/shipCeiling.ts`).
// Pure: the stack he edits in, a height out, so the ceiling follows his heights.
//
// The low deck is the stack's lowest layer that is on (his "Low deck" in every world's start, or whatever he has put lowest).
// Its fair-weather top is its base plus its thickness times the column of the tallest of its types present at weather level 0
// (`levelMixInto`'s rule, the one the march's bands read): a deck of fair cumulus with storm towers that grow only in storms
// tops out at the cumulus's 1.5 km, not the towers' ten.
// Step 2's part A: the layer's heights are cloud space, so the top over the ground is the clouds' one scale times its own
// (`cloudScale.ts`): a deck at half scale stands half as high, and the ships' ceiling follows it.
import { levelMixInto, type CloudLayer } from './cloudLayers.ts';
import { CLOUD_SCALE } from './cloudScale.ts';

const mix = new Float64Array(3);

/** The low deck's fair-weather top over the world's ground (metres, at the clouds' scale now), or NaN where no layer is on. */
export function fairDeckTopOf(layers: readonly CloudLayer[]): number {
  let low: CloudLayer | null = null;
  // Step 3's part 1: a layer of cumulonimbus alone (a world's storm deck, `cloudClimate.ts`' `thunderDecks`) is no fair-weather deck,
  // so it never stands for the low deck (were he to raise the low deck over it, the ships' ceiling would leap to its 10 km tower);
  // every world's start answers as before (its low deck is the first of its lowest). A stack of storm layers alone still has one.
  for (const l of layers) if (l.on && !(l.types.length === 1 && l.types[0] === 'cumulonimbus') && (low === null || l.base < low.base)) low = l;
  if (low === null) for (const l of layers) if (l.on && (low === null || l.base < low.base)) low = l;
  if (low === null) return Number.NaN;
  levelMixInto(low, 0, mix, 0);
  return CLOUD_SCALE[0] * (low.base + low.thickness * mix[2]);
}
