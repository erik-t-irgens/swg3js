// How the haze's cells are read back. A cell is some 24 to 60 pixels wide at 3840, so between the cells the picture is whatever the reading
// makes of them.
//
// Read straight from cell to cell a brightness runs in flat facets that meet in creases, and the eye sees a crease as a step. This reading
// lays a cubic B-spline through the cells, whose slope and bend run on without a break: sixteen cells' weights across the screen folded into
// four of the card's own filtered reads, as the ground's and the clouds' own smooth reads are, and through the depth the card's own straight
// one. It has no noise in it and no memory, so it can make no grain and works with the edge smoothing off.
//
// Pure but for the shading language handed in.

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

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

/**
 * How a picture of `size` columns and rows is read at `at` across the screen (0 to 1) through that reading's four places: answers what takes
 * `one`, which reads it, so that several pages read at one place ask for the places once.
 */
export function smoothRead(at: Any, size: Any, K: Any): (one: (at: Any) => Any) => Any {
  const { float, floor, mix, vec2, vec4 } = K;
  const p = at.mul(size).sub(0.5).toVar();
  const i = floor(p).toVar();
  const x = foldedCubic(p.x.sub(i.x), { float });
  const y = foldedCubic(p.y.sub(i.y), { float });
  const x0 = i.x.add(x.a).add(0.5).div(size.x).toVar();
  const x1 = i.x.add(x.b).add(0.5).div(size.x).toVar();
  const y0 = i.y.add(y.a).add(0.5).div(size.y).toVar();
  const y1 = i.y.add(y.b).add(0.5).div(size.y).toVar();
  return (one) => mix(mix(vec4(one(vec2(x0, y0))), vec4(one(vec2(x1, y0))), x.share), mix(vec4(one(vec2(x0, y1))), vec4(one(vec2(x1, y1))), x.share), y.share);
}

/** Whether `x` is no number or endless, by a 32 bit fraction's own exponent, which only then is full. */
export function notFinite(x: Any, K: Any): Any {
  const { floatBitsToUint, uint } = K;
  return floatBitsToUint(x).bitAnd(uint(0x7f800000)).equal(uint(0x7f800000));
}
