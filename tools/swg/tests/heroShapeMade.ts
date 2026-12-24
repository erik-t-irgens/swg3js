// A made-up storm for the tests: a ball between two slabs, the slabs' edges falling off slowly, everything a little off the middle so that a turned or
// mirrored axis shows. In the exporter's own axes (x, y, up), as `packHero` takes it. No test needs the private shapes.
export interface MadePiece {
  n: number[];
  lo: number[];
  r: number;
  foot: number;
  top: number;
  /** The slabs' thickness, a byte a point. */
  bytes?: Uint8Array;
  /** The tower's distance to its skin in metres, held to `clamp` either side, as the exporter gives it. */
  metres?: Float32Array;
  clamp?: number;
}
/** The ball's middle (x, y, up) and radius; it leans, being drawn sideways by `LEAN` metres for each metre up. */
export const BALL = { x: 300, y: -500, up: 5000, r: 3000 };
export const LEAN = [0.1, 0.05];
/** The metres either side of the skin the made exporter's distances run to. */
export const CLAMP = 600;
/** How far a place stands from the leaned ball's skin, by its formula (exact for a ball that does not lean). */
export function ballFar(x: number, y: number, up: number, lean: readonly number[] = LEAN): number {
  const h = up - BALL.up;
  const a = x - BALL.x - lean[0] * h;
  const b = y - BALL.y - lean[1] * h;
  return Math.sqrt(a * a + b * b + h * h) - BALL.r;
}
/** `lean`: the ball's (none makes a true ball, whose formula is the exact distance everywhere). */
export function madeStorm(lean: readonly number[] = LEAN): { tower: MadePiece; anvil: MadePiece; base: MadePiece } {
  const over = <T extends Uint8Array | Float32Array>(b: T, n: number[], lo: number[], r: number, f: (x: number, y: number, up: number) => number): T => {
    for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) b[(k * n[1] + j) * n[0] + i] = f(lo[0] + i * r, lo[1] + j * r, lo[2] + k * r);
    return b;
  };
  // (A slab: whole in the middle, gone at its rim; longer toward +x, so that which way it points is known.)
  const slab = (foot: number, top: number, rim: number) => (x: number, y: number, up: number): number => {
    if (up < foot || up > top) return 0;
    const l = x > 0 ? rim : rim * 0.6;
    return Math.round(255 * Math.min(1, Math.max(0, 1.6 * (1 - Math.sqrt((x / l) ** 2 + (y / (rim * 0.7)) ** 2)))));
  };
  const T = { n: [83, 78, 74], lo: [-3900, -4400, 1300], r: 100 };
  const A = { n: [57, 45, 9], lo: [-5600, -4400, 7000], r: 200 };
  const B = { n: [51, 41, 9], lo: [-5000, -4000, 1400], r: 200 };
  const size = (n: number[]): number => n[0] * n[1] * n[2];
  return {
    tower: { ...T, metres: over(new Float32Array(size(T.n)), T.n, T.lo, T.r, (x, y, up) => Math.min(CLAMP, Math.max(-CLAMP, ballFar(x, y, up, lean)))), foot: 2000, top: 8000, clamp: CLAMP },
    anvil: { ...A, bytes: over(new Uint8Array(size(A.n)), A.n, A.lo, A.r, slab(7200, 8400, 5200)), foot: 7200, top: 8400 },
    base: { ...B, bytes: over(new Uint8Array(size(B.n)), B.n, B.lo, B.r, slab(1600, 2800, 4600)), foot: 1600, top: 2800 },
  };
}
