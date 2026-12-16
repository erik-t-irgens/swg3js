// A phase's integral over the sphere, for the tests that hold the clouds' light to one (`cloudMarch.test.ts`, `cloudLook1.test.ts`):
// 2π times its integral over the cosine from −1 to 1, by Simpson's rule over pieces that shrink by a quarter each toward the cosine 1,
// where the droplets' forward spike is sharpest. Its half width there is some (1 − g)² of the cosine: a few ten-thousandths at 5
// micrometres (g 0.971), a few millionths at 50 (g 0.998), which even steps miss. The last piece is some 3e−8 of the cosine wide, every
// piece 64 intervals.
//
// Not a test of its own: the two suites above import it.

const PIECES = 64;
const PER = 64;

/** The integral over the sphere of a phase `p` of the cosine (per steradian): one for a phase that keeps all its light. */
export function sphereOf(p: (c: number) => number): number {
  let sum = 0;
  let lo = -1;
  for (let k = 1; k <= PIECES; k++) {
    const hi = k === PIECES ? 1 : 1 - 2 * 0.75 ** k;
    const h = (hi - lo) / PER;
    let s = p(lo) + p(hi);
    for (let i = 1; i < PER; i++) s += (i % 2 ? 4 : 2) * p(lo + i * h);
    sum += (s * h) / 3;
    lo = hi;
  }
  return 2 * Math.PI * sum;
}
