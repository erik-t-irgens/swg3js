// The border of the clouds that are walked. Every frame the march (`cloudMarch.ts`) walks each look out to where the last cloud may stand,
// eighty kilometres off. With a border it walks to the border alone, and past it the clouds are read off pictures kept of them, each looked
// from a place of its own (`cloudKeptGpu.ts`). Here is the rule of who draws what.
//
//   - A picture takes a cloud's part by how far off it stands ALONG THE GROUND from the picture's own place, never from the eye: nothing of it
//     nearer than `from`, all of it past `to`, and between the two a share of its density (`borderTakenOf`). What the pictures do not take is
//     walked (`borderRealOf`), so the parts of any cloud add to one wherever the eye stands and however far a change of pictures has come.
//   - Two pictures may stand at once, each with a share of the far sky, while one gives way to the next. What neither has, the walk still draws
//     all the way out, so with no picture there no cloud is missing. (The game's own two always have all of it between them, from the frame the
//     first is there: a small share of a thick cloud hides nearly as much as all of it, so a share left to the walk is seen as every cloud twice.)
//   - A look that ends on land, a roof or a ship is walked all the way whatever the border: a picture holds no edge of a roof.
//   - A storm whose nearest cloud stands past the border is the pictures' own (`BORDER_NOW`'s storm distance): it neither makes the walk the
//     dear one that holds a storm's code nor sends every look up to a storm's top.
//
// "All" (an end of nought, the start) is no border: every number here then says so in a way that leaves the walk as it is without one, to the bit.
//
// Pure: no three, no DOM. The sums are written over the operations (numbers or nodes), so the tests hold the very ones the card works.
import type { KeptOps } from './cloudKeptGpu.ts';

/** A distance no look reaches, metres: what "never" is written as. */
export const BORDER_NEVER = 1e9;

/**
 * What the border is asked, metres from the camera and shares: [0] where it ends (nought: none, every cloud walked); [1] over which last share of
 * that distance the change runs; then the two pictures' places and what share of the far sky each has: [2] x, [3] z, [4] share of the first, [5] x,
 * [6] z, [7] share of the second. The two shares add to one at the most, and what they leave the walk draws. The start: the change over the last
 * fifth of the way (long enough that no cloud's edge can be followed through it, short enough that little is drawn twice), and one picture looked
 * from where the camera is.
 */
export const BORDER_IN = Float64Array.of(0, 0.2, 0, 0, 1, 0, 0, 0);
/**
 * What the rule is worked from besides: [0] how far storms are drawn at all, metres; [1] the eye's height, [2] the lowest foot any cloud has and
 * [3] the highest land of the world, world y; [4] how far off land may be drawn, metres.
 */
export const BORDER_SEE = Float64Array.of(80000, 0, 0, 0, 0);
/**
 * The frame's answers: [0] from and [1] to, metres along the ground from a picture's place; [2] the first picture's share, [3] the second's; [4] how
 * far from the eye, along any look, no picture has taken anything yet, metres (`from` less how far the eye has gone from the farther place, nought
 * where it has gone farther than that); [5] one where a look at the sky ends at the border (nought while the walk still has a share of the far
 * sky); [6] how far off a storm's nearest cloud may stand and still be the walk's, metres.
 */
export const BORDER_NOW = Float64Array.of(0.9 * BORDER_NEVER, BORDER_NEVER, 0, 0, 0.9 * BORDER_NEVER, 0, 80000);

/**
 * The frame's border from what is asked. How far the walk's own storms stand: the border's end from the farther picture's place, as the eye sees it;
 * or as far as land is drawn where that is farther and a look may meet a cloud on its way to land (the eye over the lowest foot of the clouds, or
 * land that stands over it), since such a look is walked past the border. (A look that ends on a ship past the border may lack a storm that stands
 * between: a few dots, and no ship is told from a far storm's shade there.) Allocates nothing.
 */
export function borderStep(): void {
  const I = BORDER_IN;
  const S = BORDER_SEE;
  const N = BORDER_NOW;
  N[6] = S[0];
  const taken = I[4] + I[7];
  if (!(I[0] > 0) || !(taken > 0)) {
    N[0] = 0.9 * BORDER_NEVER;
    N[1] = BORDER_NEVER;
    N[2] = 0;
    N[3] = 0;
    N[4] = N[0];
    N[5] = 0;
    return;
  }
  const width = Math.min(0.9, Math.max(0.01, I[1]));
  N[1] = I[0];
  N[0] = I[0] * (1 - width);
  N[2] = I[4];
  N[3] = I[7];
  let off = 0;
  if (I[4] > 0) off = Math.sqrt(I[2] * I[2] + I[3] * I[3]);
  if (I[7] > 0) off = Math.max(off, Math.sqrt(I[5] * I[5] + I[6] * I[6]));
  N[4] = Math.max(0, N[0] - off);
  // (A share the pictures do not have is walked all the way out, its storms with it. A ten-thousandth is none: two shares of a fade need not add to one to the bit.)
  N[5] = taken > 0.9999 ? 1 : 0;
  if (N[5] < 0.5) return;
  let reach = I[0] + off;
  if (Math.max(S[1], S[3]) > S[2] && S[4] > reach) reach = S[4];
  if (reach < N[6]) N[6] = reach;
}

/** The share of a cloud's density a picture takes, by how far along the ground it stands from the picture's own place. */
export function borderTakenOf<N>(O: KeptOps<N>, d: N, from: N, to: N): N {
  return O.smoothstep(from, to, d);
}
/** How far along the ground (`x`, `z`) stands from the place (`px`, `pz`). */
export function borderFarOf<N>(O: KeptOps<N>, x: N, z: N, px: N, pz: N): N {
  const dx = O.sub(x, px);
  const dz = O.sub(z, pz);
  return O.sqrt(O.add(O.mul(dx, dx), O.mul(dz, dz)));
}
/** The two places a border is measured from and what share of the far sky each picture has. */
export interface BorderPlaces<N> {
  ax: N;
  az: N;
  bx: N;
  bz: N;
  /** The first picture's share, the second's. */
  a: N;
  b: N;
  from: N;
  to: N;
}
/**
 * What is left of a cloud's density to the walk at (`x`, `z`), metres from the camera: one less what each picture takes of it. Never under nought: the
 * two shares of a fade may add to a hair over one.
 */
export function borderRealOf<N>(O: KeptOps<N>, B: BorderPlaces<N>, x: N, z: N): N {
  const tA = borderTakenOf(O, borderFarOf(O, x, z, B.ax, B.az), B.from, B.to);
  const tB = borderTakenOf(O, borderFarOf(O, x, z, B.bx, B.bz), B.from, B.to);
  return O.max(O.sub(O.sub(O.k(1), O.mul(B.a, tA)), O.mul(B.b, tB)), O.k(0));
}

/**
 * How far along a look a distance `r` from a place is met: from (`ex`, `ey`, `ez`), the eye seen from that place, along (`dx`, `dy`, `dz`); `tall` 1
 * for the straight distance, 0 for the distance along the ground. The far meeting, the one ahead of an eye that stands within it; an eye outside it
 * that looks past gets the nearest point it passes.
 */
export function keptMeetOf<N>(O: KeptOps<N>, ex: N, ey: N, ez: N, dx: N, dy: N, dz: N, r: N, tall: N): N {
  const a = O.max(O.add(O.add(O.mul(dx, dx), O.mul(dz, dz)), O.mul(tall, O.mul(dy, dy))), O.k(1e-9));
  const b = O.add(O.add(O.mul(ex, dx), O.mul(ez, dz)), O.mul(tall, O.mul(ey, dy)));
  const c = O.sub(O.add(O.add(O.mul(ex, ex), O.mul(ez, ez)), O.mul(tall, O.mul(ey, ey))), O.mul(r, r));
  return O.max(O.div(O.sub(O.sqrt(O.max(O.sub(O.mul(b, b), O.mul(a, c)), O.k(0))), b), a), O.k(0));
}
/**
 * How far along a look from the camera the pictures have all of what it meets from there on. A picture whose share is nought stands where the other
 * does (the writer's, `writeBorderInto`), so it does not move it. (Where they begin to take is no look's own: `BORDER_NOW`'s one distance for the
 * frame, since a number kept for each look through the walk's every step costs more than the few samples it would spare the question.)
 */
export function borderEndOf<N>(O: KeptOps<N>, B: BorderPlaces<N>, dx: N, dy: N, dz: N): N {
  const o = O.k(0);
  const meet = (px: N, pz: N): N => keptMeetOf(O, O.sub(o, px), o, O.sub(o, pz), dx, dy, dz, B.to, o);
  return O.max(meet(B.ax, B.az), meet(B.bx, B.bz));
}
/**
 * How far along a look the walk's own bands may reach: from their lowest foot to their highest top (world y), seen from `eye`, by the look's rise a
 * metre (`dy`, never nought). Under nought where the look only goes away from them. (The top never under the foot; where the walk has no band at all
 * the writer puts both at the eye, and every look ends where it begins.)
 */
export function borderClimbOf<N>(O: KeptOps<N>, eye: N, foot: N, top: N, dy: N): N {
  return O.max(O.div(O.sub(top, eye), dy), O.div(O.sub(foot, eye), dy));
}

/** The border as the console says it (`__debug.clouds()`), distances in km. */
export function borderReport(): Record<string, unknown> {
  const I = BORDER_IN;
  const N = BORDER_NOW;
  const km = (m: number): number => Math.round(m / 10) / 100;
  if (N[1] >= BORDER_NEVER) return { ends: 'all of them walked' };
  return {
    ends: km(N[1]),
    changesFrom: km(N[0]),
    places: [
      { x: Math.round(I[2]), z: Math.round(I[3]), share: I[4] },
      { x: Math.round(I[5]), z: Math.round(I[6]), share: I[7] },
    ],
    looksEnd: N[5] > 0.5,
    stormsTo: km(N[6]),
  };
}
