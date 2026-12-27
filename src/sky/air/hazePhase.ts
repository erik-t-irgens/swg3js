// Which way the haze sends the light that reaches it. The air's own shape for that (Cornette and Shanks', one number `g`) sends a good
// deal ahead and little to the side; haze that has been measured sends more in a narrow ring round the sun and more to the side, for the
// same balance of ahead and behind. This file holds the second shape and the switch between them, and both ways of asking read it: the
// tables on the card (`airTables.ts`) and the twin on the main thread (`airTwin.ts`), so the haze, the sky, the light close by and the
// murk go on meeting each other.
//
// The shape is the clouds' own pair of lobes (`cloudLight.ts`' `hgOf` and `draineOf`, after Jendersie and d'Eon 2023, "An approximate Mie
// scattering function for fog and cloud rendering"), at numbers of haze's in place of the droplets'. Their fit is of drops of one size,
// which show rings of colour and a sharp look back at the sun; haze is grains of every size and shows neither. So the numbers are taken
// from haze in the sky: AERONET's sun photometers (NASA, version 3, level 2.0), whole days' answers at eight places from forest smoke to
// desert dust, whose balance (the mean cosine) runs from 0.5 to 0.8. One rule serves them all: the narrow lobe stays as it is, the wide
// one follows the balance, and the share of each is what makes the balance come out exactly.
//
// The sum over the sphere is one and the mean cosine is the record's `mieG`, for every one of them, so a world keeps its own haze and
// what the haze lets through and hands on (which take no shape at all) does not move. Pure: no three, nothing of the page.
import { draineOf, hgOf, type LightOps } from '../clouds/cloudLight.ts';

/** How much of the measured shape stands: 0 the air's own shape alone, to the bit; 1 the measured one alone; between, both by share. */
export const HAZE_LIGHT = { measured: 0 };

export const HAZE_SHAPE = {
  /**
   * The narrow lobe's `g`: the ring of light close round the sun. Measured haze asks 0.92 to 0.95 and is told as well by any of them past
   * four degrees; the least is taken because the sky's own picture has a row every two to three degrees, and a sharper ring would beat as
   * the sun climbs from one row to the next.
   */
  narrow: 0.92,
  /** The wide lobe's `g` against the balance `m`, a straight line, and its flattening (Draine's alpha). */
  wideAt: -0.141,
  wideBy: 1.086,
  alpha: 0.761,
  /** The least balance the line is laid for. Under it both lobes come in together, so no balance leaves no ring. */
  least: 0.5,
  /**
   * The narrowest lobe a sum over a few looks may be handed (`hazeSoftInto`). The twin adds up the whole sky's light from 28 looks and the
   * horizon's from seven, some 25 degrees apart: whenever the sun climbed past one of them the ring would stand for the sky all round it,
   * and the light on the land would come out half as strong again. Laid as wide as this, the sum is within a tenth of the true one at every
   * height of the sun.
   */
  soft: 0.75,
} as const;

/** Where each number stands in the four `hazeLobesInto` writes: the wide lobe's share, the two lobes' `g`, and how much of it all stands. */
export const HAZE_AT = { share: 0, narrow: 1, wide: 2, on: 3 } as const;

/**
 * The two lobes for the balance `rec[at]`, and the switch as it stands, into `out` (`HAZE_AT`). It is handed the record and the number's
 * place in it, and writes what it finds into a kept array, so no fraction crosses a call and a frame makes nothing.
 */
export function hazeLobesInto(rec: ArrayLike<number>, at: number, out: Float64Array): void {
  const S = HAZE_SHAPE;
  const m = rec[at];
  const low = Math.max(Math.min(m / S.least, 1), 1e-3);
  const held = Math.max(m, S.least);
  // Never under the balance itself, which past 0.92 no two lobes could make: from 0.8 up it goes to one as the balance does.
  const narrow = Math.max(S.narrow, 1 - 0.4 * (1 - held)) * low;
  const wide = (S.wideAt + S.wideBy * held) * low;
  const w2 = wide * wide;
  // The wide lobe's own mean cosine; the balance lies between it and the narrow one's, which is its `g`.
  const mean = (wide * (1 + (S.alpha * (3 + 2 * w2)) / 5)) / (1 + (S.alpha * (1 + 2 * w2)) / 3);
  out[HAZE_AT.share] = (narrow - Math.max(m, S.least * 1e-3)) / (narrow - mean);
  out[HAZE_AT.narrow] = narrow;
  out[HAZE_AT.wide] = wide;
  out[HAZE_AT.on] = HAZE_LIGHT.measured;
}

/**
 * The same four for a sum over a few looks: neither lobe narrower than such a sum can hold, their shares as they are. What the whole sky
 * sheds hardly asks how wide the ring is, only that no look stares into it.
 */
export function hazeSoftInto(four: Float64Array, out: Float64Array): void {
  const S = HAZE_SHAPE;
  out[HAZE_AT.share] = four[HAZE_AT.share];
  out[HAZE_AT.narrow] = Math.min(four[HAZE_AT.narrow], S.soft);
  out[HAZE_AT.wide] = Math.min(four[HAZE_AT.wide], S.soft);
  out[HAZE_AT.on] = four[HAZE_AT.on];
}

/** The measured shape at the cosine `c` between the light's way and the view's (per steradian), over numbers or over the card's nodes. */
export function hazePhaseOf<N>(o: Pick<LightOps<N>, 'k' | 'add' | 'sub' | 'mul' | 'div' | 'max' | 'sqrt' | 'mix'>, share: N, narrow: N, wide: N, c: N): N {
  const ops = o as LightOps<N>;
  return o.mix(hgOf(ops, narrow, c), draineOf(ops, wide, o.k(HAZE_SHAPE.alpha), c), share);
}
