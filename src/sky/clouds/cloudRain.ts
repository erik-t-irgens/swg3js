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
// The role swap's fixer: the rain asks whether the cut draws cloud over a place (his red over the place's own cut).
import { RECIPE_CUT_N, RECIPE_TUNE, recipeCutRowInto, shapeTexelInto } from './cloudRecipe.ts';
// Step 2's part A: the clouds' one scale, the gate's read through the door as the march's.
import { CLOUD_SCALE } from './cloudScale.ts';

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
  /**
   * The role swap's fixer: the camera's world place (x, z, metres) and the layers' full drift (`CloudRun.fullDrift`, four numbers a
   * layer, held by reference; null reads the stack's wrapped one), for whether the cut draws cloud over a place (`cutGate`).
   */
  camX = 0.5;
  camZ = 0.5;
  drift: Float64Array | null = null;
}

const OUT = new TexelOut();
/** The sums over the layers, kept (rate, shower, steady, drizzle), and the weight the next texel is added by. */
const SUM = new Float64Array(4);
const W = new Float64Array(1);
/** One layer's sums by the map's rain (rate, shower, steady, drizzle), before the cut's own rain is mixed in by `heapsDraw`. */
const LSUM = new Float64Array(4);
/**
 * The cut's place at the read, as the card's sampler reads its slices (the texels' bilinear weights): the local cover
 * (`cutPlaceOf`'s), the map's base over the layer's (metres), the types' reach, the towers' soft spot, the place's wetness (the
 * whole rate it would rain under a whole cloud, `wetPlace`) and of it the showers and the drizzle (`cutShower`, `cutDrizzle`).
 */
const CUT_IN = new Float64Array(7);
/** The calibrated cut's row at the dilation `CUT_ROW_AT[0]` (worked again only when the dilation moves). */
const CUT_ROW = new Float64Array(RECIPE_CUT_N);
const CUT_ROW_AT = new Float64Array([-1.5]);
/**
 * `shapeTexelInto`'s in and out, and the gate's own numbers: the map's rain's share (`heapsDraw`), the most of his value at the column's
 * foot, the place (x, z), and the cut's own rain's factor (its share, the column's depth and his cloud over the place).
 */
const RED_IO = new Float64Array(8);
const GATE = new Float64Array(5);

/**
 * His eroded value at a column's foot over which the rain under it falls whole: 0.2, eased in from nought. His density rises from a
 * tenth at a column's foot (`recipeRiseOf`), so a fifth of his value there is a fiftieth of a whole cloud's extinction, about the
 * least that reads as cloud from under it. Not a dial: the gate's soft edge, under the rain's own ease (`rainFade`).
 */
export const RAIN_CUT_EDGE = 0.2;

/** One layer's texel (whole tx, tz on the near ring's plan) added into `LSUM` by `W[0]`, and its cut's place into `CUT_IN`. */
function addTexel(stack: Float32Array, types: Float32Array, plan: Float64Array, frame: CloudMapFrame, T: CloudMapTune, l: number, tx: number, tz: number): void {
  evalTexel(stack, types, plan, frame, T, l, 0, tx, tz, OUT);
  const w = W[0];
  LSUM[0] += OUT.wet * w;
  LSUM[1] += OUT.shower * w;
  LSUM[2] += OUT.steady * w;
  LSUM[3] += OUT.drizzle * w;
  // The cut's local cover as its third slice stores it (`cutPlaceOf`: the cascade's region and field, the living group's say by
  // "Groups gather the cover", what the places that force their weather added), the base, the reach and the towers' soft spot.
  const g = Math.min(1, Math.max(0, RECIPE_TUNE.groupsGather));
  const c2 = OUT.coverNoGroup;
  CUT_IN[0] += Math.min(1, Math.max(0, c2 + g * (1 - OUT.cut - c2) + (OUT.cover - OUT.coverPre))) * w;
  CUT_IN[1] += OUT.base * w;
  CUT_IN[2] += OUT.reach * w;
  CUT_IN[3] += Math.min(1, Math.max(0, OUT.towerSoft)) * w;
  CUT_IN[4] += OUT.wetPlace * w;
  CUT_IN[5] += OUT.wetPlace * OUT.cutShower * w;
  CUT_IN[6] += OUT.wetPlace * OUT.cutDrizzle * w;
}

/** A layer's sums and its cut's place started afresh. */
function layerStart(): void {
  LSUM[0] = 0;
  LSUM[1] = 0;
  LSUM[2] = 0;
  LSUM[3] = 0;
  CUT_IN[0] = 0;
  CUT_IN[1] = 0;
  CUT_IN[2] = 0;
  CUT_IN[3] = 0;
  CUT_IN[4] = 0;
  CUT_IN[5] = 0;
  CUT_IN[6] = 0;
}

/**
 * The role swap's fixer: the rain of layer `l` at the world place (`GATE[2]`, `GATE[3]`): the map's rain's share into `GATE[0]` and the
 * cut's own rain's factor into `GATE[4]`. Since the role swap the noise draws every low cloud and the map's heaps no longer say where
 * one stands, yet the map's rain falls from ours' heaps' cores (`evalTexel`'s item 9), so a player in a gap of his clouds was rained
 * on from clear sky (13.9% of the raining places of a cumulonimbus deck at its start, the check's count). So a low layer rains from the
 * cut's own clouds: the place's whole rate (its wetness the cut reads, `wetPlace`, the places that force their weather in it; its
 * kinds by its types, `cutShower`, `cutDrizzle`) times the column's depth over `rainDepth` (the map's own rule, on the cut's
 * column) where the cut draws cloud over the place: his
 * low cloud (`lowAt`: the shape volume's own sums, `shapeTexelInto`, read where the march reads it, the shape's tile, the drift times
 * the slide, the rise by the shared seconds; the red over the place's own calibrated cut, `CUT_IN`'s local cover, and his three low
 * erosions) at the foot of the place's column (its types' own, raised by a tower's spot, on the map's base: `recipeColumnOf`'s rule),
 * where his threshold is the cut itself for every low type (the flat base whole, under every type's curve start); the most of his
 * value there, eased in over `RAIN_CUT_EDGE`. By "Heaps draw the edge" (`h`): at one the cut stands only in ours' heaps, so the
 * rain is the map's from their cores, to the bit; between, each its share. A high layer (ours draws it from the map) keeps the map's
 * rain whole. Fields read, nothing handed across a call.
 */
function cutGate(stack: Float32Array, T: CloudMapTune, l: number, st: RainState): void {
  const R = RECIPE_TUNE;
  const s = l * CLOUD_LAYER_VEC4 * 4;
  const h = Math.min(1, Math.max(0, R.heapsDraw));
  GATE[0] = 1;
  GATE[4] = 0;
  if (stack[s + 27] > 0.5 || h >= 1) return;
  GATE[0] = h;
  if (!(CUT_ROW_AT[0] === R.dilate)) {
    recipeCutRowInto(R.dilate, CUT_ROW);
    CUT_ROW_AT[0] = R.dilate;
  }
  // The calibrated cut for the place's local cover (`recipeCutOf`, the row read a pair at a time).
  const ct = Math.min(1, Math.max(0, CUT_IN[0])) * (RECIPE_CUT_N - 1);
  const ci = Math.min(Math.floor(ct), RECIPE_CUT_N - 2);
  const ca = CUT_ROW[ci];
  const cut = ca + (CUT_ROW[ci + 1] - ca) * (ct - ci);
  // The place's column (`recipeColumnOf`): on the map's base by "Bases from the map", its types' reach raised by a tower's spot.
  const lb = stack[s];
  const lt = stack[s + 1];
  const hb = Math.min(lb + CUT_IN[1], lt - 1);
  const base = lb + (hb - lb) * Math.min(1, Math.max(0, R.baseFromMap));
  const share = Math.min(CUT_IN[2] * (1 + Math.min(1, Math.max(0, R.towersRaise)) * T.towerGain * CUT_IN[3]), 1);
  const height = Math.max(share * (lt - base), 1);
  // The column's foot: where its flat base has opened (`flatBase`, never over a tenth of it) and a tenth of the way up, both under
  // every low type's curve start, so his threshold there is the cut itself.
  // Step 2's part A: read through the door as the march reads it (`recipeFrameInto`, `writeRecipeFrame`): the flat base and the
  // tile the clouds' one scale times his (the drift and the column are the world's already, at the scale), the vertical about the
  // clouds' ground with the rise at the scale.
  const sc = CLOUD_SCALE[0];
  const ramp = Math.max(Math.min(sc * R.flatBase, 0.1 * height), 1e-3);
  const tile = Math.max(R.shapeTile, 1) * sc;
  const slide = R.slide + R.shapeSlide;
  const d = st.drift;
  const dx = (d !== null ? d[l * 4] : stack[s + 12]) * slide;
  const dz = (d !== null ? d[l * 4 + 1] : stack[s + 13]) * slide;
  const up = (1 - sc) * CLOUD_SCALE[1] + sc * ((R.rise + R.shapeRise) * st.tau);
  const u = (GATE[2] - dx) / tile;
  const w = (GATE[3] - dz) / tile;
  RED_IO[0] = u - Math.floor(u);
  RED_IO[2] = w - Math.floor(w);
  RED_IO[3] = R.dilate;
  // His low erosions' strength at the place (`recipeCutFrameOf`'s eLow: his coverage the cut stands for, firmer by the wetness).
  const c5 = (cut + 0.3) / 1.2 / 0.2;
  const eLow = R.erodeLow * Math.min(1, Math.max(0, c5)) * (1 - R.wetFirms * Math.min(1, Math.max(0, CUT_IN[4])));
  const v1 = (base + ramp - up) / tile;
  RED_IO[1] = v1 - Math.floor(v1);
  LOW[0] = cut;
  LOW[1] = eLow;
  lowAt();
  GATE[1] = RED_IO[4];
  const v2 = (base + Math.max(ramp, 0.1 * height) - up) / tile;
  RED_IO[1] = v2 - Math.floor(v2);
  lowAt();
  GATE[1] = Math.max(GATE[1], RED_IO[4]);
  const e = Math.min(1, GATE[1] / RAIN_CUT_EDGE);
  GATE[4] = (1 - h) * Math.min(1, Math.max(0, height / Math.max(sc * T.rainDepth, 1))) * e * e * (3 - 2 * e);
}

/**
 * His low cloud at the place in `RED_IO[0..3]` (`recipeLowOf`'s: the red carried from [the threshold, 1], then eroded by the green,
 * the blue and the alpha in turn by `eLow`), the threshold `LOW[0]` and the erosions' strength `LOW[1]`, into `RED_IO[4]`.
 */
function lowAt(): void {
  shapeTexelInto(RED_IO);
  const thr = LOW[0];
  const e = LOW[1];
  const l0 = Math.min(1, Math.max(0, (RED_IO[4] - thr) / Math.max(1 - thr, 1e-4)));
  const lg = RED_IO[5] * e;
  const l1 = Math.min(1, Math.max(0, (l0 - lg) / Math.max(1 - lg, 1e-4)));
  const lb = RED_IO[6] * e;
  const l2 = Math.min(1, Math.max(0, (l1 - lb) / Math.max(1 - lb, 1e-4)));
  const la = RED_IO[7] * e;
  RED_IO[4] = Math.min(1, Math.max(0, (l2 - la) / Math.max(1 - la, 1e-4)));
}
const LOW = new Float64Array(2);

/** The layer's rain into `SUM`: the map's by its share (`GATE[0]`), the cut's own by its factor (`GATE[4]`), steady the rest of its rate. */
function layerAdd(): void {
  const g = GATE[0];
  const c = GATE[4];
  SUM[0] += LSUM[0] * g + CUT_IN[4] * c;
  SUM[1] += LSUM[1] * g + CUT_IN[5] * c;
  SUM[2] += LSUM[2] * g + Math.max(0, CUT_IN[4] - CUT_IN[5] - CUT_IN[6]) * c;
  SUM[3] += LSUM[3] * g + CUT_IN[6] * c;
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
    layerStart();
    W[0] = (1 - st.fu) * (1 - st.fv);
    addTexel(stack, types, plan, frame, T, l, i0, j0);
    W[0] = st.fu * (1 - st.fv);
    addTexel(stack, types, plan, frame, T, l, i0 + 1, j0);
    W[0] = (1 - st.fu) * st.fv;
    addTexel(stack, types, plan, frame, T, l, i0, j0 + 1);
    W[0] = st.fu * st.fv;
    addTexel(stack, types, plan, frame, T, l, i0 + 1, j0 + 1);
    // The role swap's fixer: the layer's rain only where the cut draws cloud over the camera.
    GATE[2] = st.camX;
    GATE[3] = st.camZ;
    cutGate(stack, T, l, st);
    layerAdd();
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
    // Step 2's part A: the ring is a few minutes of drift away, and the drift is at the clouds' one scale.
    st.fv = CLOUD_SCALE[0] * T.rainRing;
    const i = Math.floor((plan[o] + RING_X[k] * st.fv) / texel);
    const j = Math.floor((plan[o + 1] + RING_Z[k] * st.fv) / texel);
    layerStart();
    W[0] = 1;
    addTexel(stack, types, plan, frame, T, l, i, j);
    // The role swap's fixer: the layer's rain only where the cut draws cloud over that place.
    GATE[2] = st.camX + RING_X[k] * st.fv;
    GATE[3] = st.camZ + RING_Z[k] * st.fv;
    cutGate(stack, T, l, st);
    layerAdd();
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
