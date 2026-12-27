// How the haze's cells are read back for a picture, and how many looks a cell takes at what stands in the sun's way (a trial, for the
// owner to judge by eye: the shafts' and the far rays' steps). A cell is some 24 to 40 pixels wide at 3840, so between the cells the
// picture is whatever the reading makes of them.
//
// Read straight from cell to cell a brightness runs in flat facets that meet in creases, and the eye sees a crease as a step. The smooth
// reading lays a cubic B-spline through the cells, whose slope and bend run on without a break: sixteen cells' weights across the screen
// folded into four of the card's own filtered reads, as the ground's and the clouds' own smooth reads are, and through the depth the
// card's own straight one. It has no noise in it and no memory, so it can make no grain and works with the edge smoothing off.
//
// Pure but for the shading language handed in.

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The ways of reading, as `HAZE_READ.way` holds them. */
export const HAZE_WAYS = { plain: 0, smooth: 1 } as const;

/** The numbers of the reading and of a cell's looks, read each frame: none of them builds anything. */
export const HAZE_READ = {
  way: 1 as number,
  /** Looks a near cell takes at the sun's maps. */
  looks: 16,
};

/**
 * A cubic B-spline's four weights at `f` between two cells folded two and two: how far off the first cell's middle each pair is read,
 * and the second pair's share.
 */
export function foldedCubic(f: Any, K: Any): { a: Any; b: Any; share: Any } {
  const { float } = K;
  const g = float(1).sub(f);
  const f2 = f.mul(f);
  const w0 = g.mul(g).mul(g).div(6);
  const w1 = f2.mul(f.sub(2)).mul(3).add(4).div(6);
  const w3 = f2.mul(f).div(6);
  const first = w0.add(w1).toVar();
  const share = float(1).sub(first).toVar();
  return { a: w1.div(first).sub(1), b: w3.div(share).add(1), share };
}
