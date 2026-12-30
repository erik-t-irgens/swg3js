// The border of the clouds that are walked. Every frame the march (`cloudMarch.ts`) walks each look out to where the last cloud may stand,
// eighty kilometres off. With a border it walks to the border alone, and past it the clouds are read off pictures kept of them, each looked
// from a place of its own (`cloudKeptGpu.ts`). Here is the rule of who draws what.
//
//   - A picture takes a cloud's part by how far off it stands from the picture's own place, never from the eye: nothing of it nearer than `from`, all
//     of it past `to`, and between the two a share of its density (`borderTakenOf`). What the pictures do not take is walked (`borderRealOf`), so
//     the parts of any cloud add to one wherever the eye stands and however far a change of pictures has come.
//   - How far off is said ALONG THE GROUND, so a storm overhead is the walk's to its top; or ALONG THE LOOK, the straight distance, where what
//     hangs over the eye is to be the pictures' too, however near its foot stands along the ground (a closed sky of rain a kilometre up).
//   - Two pictures may stand at once, each with a share of the far sky, while one gives way to the next, and each is asked by a border of its own.
//     (The game's own two share only while theirs is the same one: `cloudKept.ts`.) What neither has, the walk still draws all the way out, so with no picture there
//     no cloud is missing. (The game's own two always have all of it between them, from the frame the first is there: a small share of a thick
//     cloud hides nearly as much as all of it, so a share left to the walk is seen as every cloud twice.)
//   - A look that ends on land, a roof or a ship is walked all the way whatever the border: a picture holds no edge of a roof. So is one steeper down than the pictures have dots for
//     (`BORDER_IN[14]`), which sees the sky past the end of the land from high over it.
//   - A storm whose nearest cloud stands past the border is the pictures' own (`BORDER_NOW`'s storm distance): it neither makes the walk the
//     dear one that holds a storm's code nor sends every look up to a storm's top.
//
// "All" (an end of nought, the start) is no border: every cloud is then walked by programs that hold nothing of all this (`MarchVariant.laid`), and the numbers here say so too.
//
// Pure: no three, no DOM. The sums are written over the operations (numbers or nodes), so the tests hold the very ones the card works.
import type { KeptOps } from './cloudKeptGpu.ts';

/** A distance no look reaches, metres: what "never" is written as. */
export const BORDER_NEVER = 1e9;

/**
 * What the border is asked, metres from the camera and shares: [0] where it ends (nought: none, every cloud walked); [1] over which last share of
 * that distance the change runs; then the two pictures' places and what share of the far sky each has: [2] x, [3] z, [4] share of the first, [5] x,
 * [6] z, [7] share of the second. The two shares add to one at the most, and what they leave the walk draws. Then, the first's and the second's in
 * turn: [8] and [9] the picture's own border, metres (nought: where [0] says); [10] and [11] one where it is met along the look, nought along the
 * ground; [12] and [13] how high over the camera its place stands, metres (read along the look alone); [14] the steepest look down the pictures have dots for, its way's y (-1: straight
 * down). The start: the change over the last fifth of
 * the way (long enough that no cloud's edge can be followed through it, short enough that little is drawn twice), and one picture looked from where
 * the camera is.
 */
export const BORDER_IN = Float64Array.of(0, 0.2, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1);
/**
 * What the rule is worked from besides: [0] how far storms are drawn at all, metres; [1] the eye's height, [2] the lowest foot any cloud has and
 * [3] the highest land of the world, world y; [4] how far off land may be drawn, metres.
 */
export const BORDER_SEE = Float64Array.of(80000, 0, 0, 0, 0);
/**
 * The frame's answers: [0] from and [1] to, metres from the first picture's place; [2] its share, [3] the second's; [4] how far from the eye, along
 * any look, no picture has taken anything yet, metres (the nearer of the two `from`, each less how far the eye has gone from that picture's place,
 * nought where it has gone farther than that); [5] one where a look at the sky ends at the border (nought while the walk still has a share of the far
 * sky); [6] how far off along the ground a storm's nearest cloud may stand and still be the walk's, metres (under nought: none is); [7] from and [8]
 * to, metres from the second's place. (A picture with no share has the other's border, as it has its place: `writeBorderInto`.)
 */
export const BORDER_NOW = Float64Array.of(0.9 * BORDER_NEVER, BORDER_NEVER, 0, 0, 0.9 * BORDER_NEVER, 0, 80000, 0.9 * BORDER_NEVER, BORDER_NEVER);

/**
 * The frame's border from what is asked. How far the walk's own storms stand: the border's end from the farther picture's place, as the eye sees it
 * (along the look: so far along the ground as a cloud at the lowest foot there is stands within it, and none where that foot hangs farther over the
 * eye than the border is); or as far as land is drawn where that is farther and a look may meet a cloud on its way to land (the eye over the lowest
 * foot of the clouds, or land that stands over it), since such a look is walked past the border. (A look that ends on a ship past the border may lack
 * a storm that stands between: a few dots, and no ship is told from a far storm's shade there.) Allocates nothing.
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
    N[7] = N[0];
    N[8] = N[1];
    return;
  }
  const width = Math.min(0.9, Math.max(0.01, I[1]));
  N[2] = I[4];
  N[3] = I[7];
  N[4] = BORDER_NEVER;
  let reach = -BORDER_NEVER;
  for (let k = 0; k < 2; k++) {
    const o = 2 + 3 * k;
    const at = 7 * k;
    if (!(I[o + 2] > 0)) continue;
    N[at + 1] = I[0];
    if (I[8 + k] > 0) N[at + 1] = I[8 + k];
    N[at] = N[at + 1] * (1 - width);
    const tall = I[10 + k] > 0.5;
    // (As far as the eye has gone from the place, by the measure the border is met by.)
    let off = I[o] * I[o] + I[o + 1] * I[o + 1];
    if (tall) off += I[12 + k] * I[12 + k];
    off = Math.sqrt(off);
    N[4] = Math.min(N[4], Math.max(0, N[at] - off));
    let to = N[at + 1] + off;
    if (tall) {
      const over = S[2] - S[1];
      if (over >= to) continue;
      if (over > 0) to = Math.sqrt(to * to - over * over);
    }
    if (to > reach) reach = to;
  }
  if (!(I[4] > 0)) {
    N[0] = N[7];
    N[1] = N[8];
  }
  if (!(I[7] > 0)) {
    N[7] = N[0];
    N[8] = N[1];
  }
  // (A share the pictures do not have is walked all the way out, its storms with it. A ten-thousandth is none: two shares of a fade need not add to one to the bit.)
  N[5] = taken > 0.9999 ? 1 : 0;
  if (N[5] < 0.5) return;
  if (Math.max(S[1], S[3]) > S[2] && S[4] > reach) reach = S[4];
  if (reach < N[6]) N[6] = reach;
}

/** The share of a cloud's density a picture takes, by how far it stands from the picture's own place. */
export function borderTakenOf<N>(O: KeptOps<N>, d: N, from: N, to: N): N {
  return O.smoothstep(from, to, d);
}
/** How far (`x`, `y`, `z`) stands from the place (`px`, `py`, `pz`): along the ground with `tall` nought, the straight distance with it one. */
export function borderFarOf<N>(O: KeptOps<N>, x: N, y: N, z: N, px: N, py: N, pz: N, tall: N): N {
  const dx = O.sub(x, px);
  const dy = O.sub(y, py);
  const dz = O.sub(z, pz);
  return O.sqrt(O.add(O.add(O.mul(dx, dx), O.mul(dz, dz)), O.mul(tall, O.mul(dy, dy))));
}
/** One picture as the border is worked from it: its place, metres from the camera; its share of the far sky; from and to which distance off that place it takes the clouds over, metres; and whether that is met along the look (one) or along the ground (nought). */
export interface BorderPlace<N> {
  x: N;
  y: N;
  z: N;
  share: N;
  from: N;
  to: N;
  tall: N;
}
/** The two pictures there may be. */
export interface BorderPlaces<N> {
  a: BorderPlace<N>;
  b: BorderPlace<N>;
}
/**
 * What is left of a cloud's density to the walk at (`x`, `y`, `z`), metres from the camera: one less what each picture takes of it. Never under
 * nought: the two shares of a fade may add to a hair over one.
 */
export function borderRealOf<N>(O: KeptOps<N>, B: BorderPlaces<N>, x: N, y: N, z: N): N {
  const part = (P: BorderPlace<N>): N => O.mul(P.share, borderTakenOf(O, borderFarOf(O, x, y, z, P.x, P.y, P.z, P.tall), P.from, P.to));
  return O.max(O.sub(O.sub(O.k(1), part(B.a)), part(B.b)), O.k(0));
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
  const meet = (P: BorderPlace<N>): N => keptMeetOf(O, O.sub(o, P.x), O.sub(o, P.y), O.sub(o, P.z), dx, dy, dz, P.to, P.tall);
  return O.max(meet(B.a), meet(B.b));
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
  const met = (k: number): string => (I[10 + k] > 0.5 ? 'along the look' : 'along the ground');
  return {
    ends: km(N[1]),
    changesFrom: km(N[0]),
    met: met(I[4] > 0 ? 0 : 1),
    places: [
      { x: Math.round(I[2]), z: Math.round(I[3]), share: I[4], ends: km(N[1]) },
      { x: Math.round(I[5]), z: Math.round(I[6]), share: I[7], ends: km(N[8]) },
    ],
    looksEnd: N[5] > 0.5,
    stormsTo: N[6] < 0 ? 'none walked' : km(N[6]),
  };
}
