// Where rain falls (pass 3, W2b part C, the brief's item 4b): the cloud map's JavaScript twin read at the camera and at a ring
// round it a few times a second (`rainEvery`), on the CPU, never read back from the card: the rain rate the map lays at each
// place (its second slice's r, `cloudMap.ts`' item 9) and its kind (showers from heaps' cores and towers, steady rain from a
// wet sheet, drizzle from a sheet that rains little), eased over `rainFade` into the share of today's falling strength the
// weather takes (`src/world/rainHere.ts`; `rainFollowsCloud` 0 is today's, rain by the level alone).
//
// A pure function of the world, the shared clock and the place: every player under one shower at one place is rained on alike.
// The camera's read is the card's own sampler over the four texels about it (each the texel's middle, as the card stores it),
// the ring's the nearest texel at each of eight bearings. The frame's path (`stepRain`) allocates nothing: every place handed
// to the twin is a whole texel (a whole number crosses a call as itself), every answer is written into a kept record.
import { CLOUD_LAYER_VEC4, CLOUD_TYPE_VEC4 } from './cloudLayers.ts';
import { RING_FLOATS, TexelOut, evalTexel, type CloudMapFrame, type CloudMapTune } from './cloudMap.ts';
import { RAIN_DRIZZLE, RAIN_HERE, RAIN_NONE, RAIN_SHOWERS, RAIN_STEADY } from '../../world/rainHere.ts';

/** The ring's bearings round the camera (eight, every 45 degrees from north): where rain coming is looked for. Not a dial: the ring's layout. */
export const RAIN_RING_N = 8;
const RING_X = new Float64Array(RAIN_RING_N);
const RING_Z = new Float64Array(RAIN_RING_N);
for (let k = 0; k < RAIN_RING_N; k++) {
  RING_X[k] = Math.sin((k * 2 * Math.PI) / RAIN_RING_N);
  RING_Z[k] = Math.cos((k * 2 * Math.PI) / RAIN_RING_N);
}

/** The least rate a kind is named at (a hundredth: under it the place reads as none). Not a dial: the word's line, not the rain's. */
export const RAIN_LEAST = 0.01;

/** One place's rain over the whole stack, a kept record: the rate held to one and its three kinds, the largest the kind. */
export class RainPlace {
  rate = 0.5;
  shower = 0.5;
  steady = 0.5;
  drizzle = 0.5;
  kind = 0;
}

/**
 * The read's state and the frame's numbers it is handed (a kept record: a fraction handed to a call the compiler leaves out is
 * a number made): the shared second now, the last read's second, the last frame's, and whether the next read snaps the share
 * to its target (an arrival: no shower eased in over a world just come to).
 */
export class RainState {
  tau = 0.5;
  readAt = -1e12 + 0.5;
  lastTau = -1e12 + 0.5;
  snap = 1;
  /** A layer's place in texels and its bilinear weights, the read's scratch. */
  fu = 0.5;
  fv = 0.5;
}

const OUT = new TexelOut();
/** The sums over the layers, kept (rate, shower, steady, drizzle), and the weight the next texel is added by. */
const SUM = new Float64Array(4);
const W = new Float64Array(1);

/** One layer's texel (whole tx, tz on the near ring's plan) added into `SUM` by `W[0]`. */
function addTexel(stack: Float32Array, types: Float32Array, plan: Float64Array, frame: CloudMapFrame, T: CloudMapTune, l: number, tx: number, tz: number): void {
  evalTexel(stack, types, plan, frame, T, l, 0, tx, tz, OUT);
  const w = W[0];
  SUM[0] += OUT.wet * w;
  SUM[1] += OUT.shower * w;
  SUM[2] += OUT.steady * w;
  SUM[3] += OUT.drizzle * w;
}

/** Whether layer `l` can rain anything: drawn, and a type of it wet or a place forcing its weather. */
function rains(stack: Float32Array, types: Float32Array, frame: CloudMapFrame, l: number): boolean {
  const s = l * CLOUD_LAYER_VEC4 * 4;
  if (!(stack[s + 7] > 0)) return false;
  if (frame.regionCount > 0) return true;
  const TV = CLOUD_TYPE_VEC4 * 4;
  return types[stack[s + 4] * TV + 9] > 0 || types[stack[s + 5] * TV + 9] > 0 || types[stack[s + 6] * TV + 9] > 0;
}

/** `SUM` into a place's record: the rate held to one (its kinds held with it) and the largest kind. */
function placeOf(out: RainPlace): void {
  const sum = SUM[0];
  const f = sum > 1 ? 1 / sum : 1;
  out.rate = sum * f;
  out.shower = SUM[1] * f;
  out.steady = SUM[2] * f;
  out.drizzle = SUM[3] * f;
  const a = out.shower;
  const b = out.steady;
  const c = out.drizzle;
  out.kind = !(out.rate > RAIN_LEAST) ? RAIN_NONE : a >= b && a >= c ? RAIN_SHOWERS : b >= c ? RAIN_STEADY : RAIN_DRIZZLE;
}

/**
 * The rain at the camera, as the card's sampler reads its near ring there: each raining layer's four texels about the camera
 * (whole texels, their middles), weighed by the camera's place between them, summed over the stack. `st.fu`/`st.fv` are the
 * read's scratch. The frame's `plan` and `frame` must be this frame's (`planRings`, the regions relative to the camera).
 */
export function rainAtCamera(stack: Float32Array, types: Float32Array, plan: Float64Array, frame: CloudMapFrame, T: CloudMapTune, count: number, st: RainState, out: RainPlace): void {
  SUM[0] = 0;
  SUM[1] = 0;
  SUM[2] = 0;
  SUM[3] = 0;
  for (let l = 0; l < count; l++) {
    if (!rains(stack, types, frame, l)) continue;
    const o = l * 2 * RING_FLOATS;
    const texel = plan[o + 18];
    // The camera's place in the ring's texels (a texel's middle at i + 0.5 past the ring's centre corner).
    st.fu = plan[o] / texel - 0.5;
    st.fv = plan[o + 1] / texel - 0.5;
    const i0 = Math.floor(st.fu);
    const j0 = Math.floor(st.fv);
    st.fu -= i0;
    st.fv -= j0;
    W[0] = (1 - st.fu) * (1 - st.fv);
    addTexel(stack, types, plan, frame, T, l, i0, j0);
    W[0] = st.fu * (1 - st.fv);
    addTexel(stack, types, plan, frame, T, l, i0 + 1, j0);
    W[0] = (1 - st.fu) * st.fv;
    addTexel(stack, types, plan, frame, T, l, i0, j0 + 1);
    W[0] = st.fu * st.fv;
    addTexel(stack, types, plan, frame, T, l, i0 + 1, j0 + 1);
  }
  placeOf(out);
}

/**
 * The rain at the nearest texel to a place `RING_X[k] · reach`, `RING_Z[k] · reach` metres from the camera (bearing k of the
 * ring, reach `st.fu`), summed over the stack.
 */
function rainOnRing(stack: Float32Array, types: Float32Array, plan: Float64Array, frame: CloudMapFrame, T: CloudMapTune, count: number, k: number, st: RainState, out: RainPlace): void {
  SUM[0] = 0;
  SUM[1] = 0;
  SUM[2] = 0;
  SUM[3] = 0;
  for (let l = 0; l < count; l++) {
    if (!rains(stack, types, frame, l)) continue;
    const o = l * 2 * RING_FLOATS;
    const texel = plan[o + 18];
    st.fv = T.rainRing;
    const i = Math.floor((plan[o] + RING_X[k] * st.fv) / texel);
    const j = Math.floor((plan[o + 1] + RING_Z[k] * st.fv) / texel);
    W[0] = 1;
    addTexel(stack, types, plan, frame, T, l, i, j);
  }
  placeOf(out);
}

const HERE = new RainPlace();
const RING = new RainPlace();

/**
 * One frame of the rain's read (the clouds' run's, after the plan): the twin read at the camera and the ring when `rainEvery`
 * has passed on the shared clock (`st.tau`, written by the caller; a clock gone back reads at once), the share eased toward
 * what the cloud over the camera rains over `rainFade` (snapped at an arrival), and the weather's factor written with the
 * second it holds for (`RAIN_HERE`). Allocates nothing.
 */
export function stepRain(stack: Float32Array, types: Float32Array, plan: Float64Array, frame: CloudMapFrame, T: CloudMapTune, count: number, st: RainState): void {
  const R = RAIN_HERE;
  const tau = st.tau;
  if (!(tau >= st.readAt && tau < st.readAt + T.rainEvery)) {
    st.readAt = tau;
    rainAtCamera(stack, types, plan, frame, T, count, st, HERE);
    R.rate = HERE.rate;
    R.shower = HERE.shower;
    R.steady = HERE.steady;
    R.drizzle = HERE.drizzle;
    R.kind = HERE.kind;
    let most = 0;
    let mk = RAIN_NONE;
    for (let k = 0; k < RAIN_RING_N; k++) {
      rainOnRing(stack, types, plan, frame, T, count, k, st, RING);
      if (RING.rate > most) {
        most = RING.rate;
        mk = RING.kind;
      }
    }
    R.coming = most;
    R.comingKind = mk;
    const full = T.rainFull > 0.01 ? T.rainFull : 0.01;
    const want = HERE.rate / full;
    R.target = want > 1 ? 1 : want;
    R.reads++;
  }
  // The ease: a shower arrives and leaves over `rainFade` seconds of the shared clock (nought: at once), never across a jump.
  const dt = tau - st.lastTau;
  if (st.snap > 0.5 || !(dt >= 0) || dt > 5) {
    R.share = R.target;
    st.snap = 0;
  } else if (T.rainFade > 0.001) R.share += (R.target - R.share) * (1 - Math.exp(-dt / T.rainFade));
  else R.share = R.target;
  st.lastTau = tau;
  R.factor = 1 + T.rainFollowsCloud * (R.share - 1);
  R.stamp = tau;
  // The W2b fixer (part C's checker, item 6): a write a frame, so the weather knows the clouds still run though the clock stands.
  R.writes++;
}
