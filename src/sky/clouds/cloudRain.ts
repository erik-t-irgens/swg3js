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
import { CLOUD_LAYER_VEC4, CLOUD_TYPE_VEC4, STACK_COUNT, STACK_MARK } from './cloudLayers.ts';
import { RAIN_SKY, RING_FLOATS, TexelOut, evalTexel, texelLeastInto, type CloudMapFrame, type CloudMapTune } from './cloudMap.ts';
import { RAIN_DRIZZLE, RAIN_HERE, RAIN_NONE, RAIN_SHOWERS, RAIN_STEADY } from '../../world/rainHere.ts';
// The role swap's fixer: the rain asks whether the cut draws cloud over a place (his red over the place's own cut).
import { RECIPE_CUT_N, RECIPE_TUNE, recipeCutRowInto, shapeTexelInto } from './cloudRecipe.ts';
// Step 2's part A: the clouds' one scale, the gate's read through the door as the march's.
import { CLOUD_SCALE } from './cloudScale.ts';
import { CB_TYPE, STORM_LAYERS, STORM_LAYER_FLOATS, STORM_TUNE, TOWERING_TYPE } from './cloudStorm.ts';
// Step 3's part 3: the storm slice's twin, read at the gate's place as the card's tap reads it.
import { READ_IN, READ_LIFE, READ_OUT, READ_TWO, STORM_WHOLE, stormReadKept } from './cloudStormSlice.ts';
// Step 2's part B: each layer's sheets (the gate reads the shape as the card does) and each place's own Carving.
import { LAYER_FLOATS, SHEETS, SHEET_KEY_COUNT, SHEET_LAYER, SHEET_OF_TYPE, SHEET_STRENGTH, SHEET_TUNE, SHEET_VALUE, SIT_DYING, SIT_GROWING, SIT_RAINING, SITUATION_COUNT, SK } from './cloudSheets.ts';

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
  /** Step 3's part 3: the frame's ring plan (the storm slice's twin reads the far ring's texels by it); written by each read. */
  plan: Float64Array | null = null;
  /**
   * Step 6b (the rain reads spread): the ring's next bearing to read, one a frame after the camera's read (`RAIN_RING_N`: no round
   * under way), and the round's most rain so far and its kind, published into `RAIN_HERE.coming` when its eighth bearing is read.
   */
  ringK = RAIN_RING_N;
  ringMost = 0.5;
  ringKind = 0;
}

/**
 * Step 6b (his research's "spread the rain reads"): 1, the ring's eight reads spread one a frame over the frames after the camera's
 * read (the camera's own read, which the share eases toward, as it was), so no frame reads nine places; 0, all nine in the one frame,
 * the build before's. A jump (an arrival, a clock gone back or more than five seconds on, where the share snaps) reads the ring whole
 * at once either way. Not a dial: a switch the tests hold the build before by.
 */
export const RAIN_SPREAD = new Float64Array([1]);

const OUT = new TexelOut();
/** [0] how closed steady rain has made the sky over the camera, nought to one, as last read there (`RAIN_SKY` of the raining layers, the most); under nought: not read yet. [1] the read's own working of it. */
export const RAIN_OVER = Float64Array.of(-1, 0);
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
const CUT_IN = new Float64Array(8);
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
  if (RAIN_SKY[0] > RAIN_OVER[1]) RAIN_OVER[1] = RAIN_SKY[0];
  // Step 3's part 3: a storm layer's least allowance at the texel (nought elsewhere), which the cut's cover takes.
  texelLeastInto(stack, plan, l, 0, tx, tz, OUT);
  const w = W[0];
  LSUM[0] += OUT.wet * w;
  LSUM[1] += OUT.shower * w;
  LSUM[2] += OUT.steady * w;
  LSUM[3] += OUT.drizzle * w;
  // The cut's local cover as its third slice stores it (`cutPlaceOf`: the cascade's region and field, the living group's say by
  // "Groups gather the cover", what the places that force their weather added), the base, the reach and the towers' soft spot.
  const g = Math.min(1, Math.max(0, RECIPE_TUNE.groupsGather));
  const c2 = OUT.coverNoGroup;
  // (Step 3's part 3: the larger of it and a storm core's least allowance at the texel, as the map writes the cut's cover.)
  CUT_IN[0] += Math.max(Math.min(1, Math.max(0, c2 + g * (1 - OUT.cut - c2) + (OUT.cover - OUT.coverPre))), OUT.stormLeast) * w;
  CUT_IN[1] += OUT.base * w;
  CUT_IN[2] += OUT.reach * w;
  CUT_IN[3] += Math.min(1, Math.max(0, OUT.towerSoft)) * w;
  // Step 3's part 4: the place's wetness the larger of its own and a storm's there (k times its rain phase: nought outside a storm layer),
  // as the card's rings write the third slice's, what the storm adds falling as showers (a storm rains from its cores).
  const wp = Math.max(OUT.wetPlace, OUT.stormWet);
  CUT_IN[4] += wp * w;
  CUT_IN[5] += (OUT.wetPlace * OUT.cutShower + (wp - OUT.wetPlace)) * w;
  CUT_IN[6] += OUT.wetPlace * OUT.cutDrizzle * w;
  // Step 2's part B: the mix as the card's sampler reads it (decoded once after, as the card decodes its filtered texel).
  CUT_IN[7] += OUT.mix * w;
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
  CUT_IN[7] = 0;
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
 * rain is the map's from their cores, to the bit; between, each its share. Every layer rains from the cut's own clouds.
 * Fields read, nothing handed across a call.
 */
function cutGate(stack: Float32Array, T: CloudMapTune, l: number, st: RainState): void {
  const R = RECIPE_TUNE;
  const s = l * CLOUD_LAYER_VEC4 * 4;
  const h = Math.min(1, Math.max(0, R.heapsDraw));
  GATE[0] = 1;
  GATE[4] = 0;
  if (h >= 1) return;
  GATE[0] = h;
  if (!(CUT_ROW_AT[0] === R.dilate)) {
    recipeCutRowInto(R.dilate, CUT_ROW);
    CUT_ROW_AT[0] = R.dilate;
  }
  // Step 3's part 3: in a storm layer (its slot's s6.w the storm mark) the storm slice's twin read at the place as the card's tap reads it
  // (`stormReadKept`): the core weight k and k times how far the storm's top stands under the layer's; nought elsewhere.
  STORM_K[0] = 0;
  STORM_K[1] = 0;
  // Step 3's part 4: and k times the storm's Growing and Dying there (its life page), which its Carving takes by `stormSheetOf`'s rule.
  STORM_K[3] = 0;
  STORM_K[4] = 0;
  const storm = stack[s + 27] < -0.5;
  if (storm && st.plan !== null) {
    READ_IN[0] = l;
    READ_IN[1] = GATE[2] - st.camX;
    READ_IN[2] = GATE[3] - st.camZ;
    stormReadKept(st.plan);
    STORM_K[0] = READ_OUT[2];
    STORM_K[1] = READ_OUT[3];
    STORM_K[3] = READ_LIFE[0];
    STORM_K[4] = READ_LIFE[1];
  }
  const kS = STORM_K[0];
  // The calibrated cut for the place's local cover (`recipeCutOf`, the row read a pair at a time; in a storm's core the map's cover is
  // already the larger of its own and "Storm core fill" times k, `addTexel`'s, as the card's rings write it).
  const ct = Math.min(1, Math.max(0, CUT_IN[0])) * (RECIPE_CUT_N - 1);
  const ci = Math.min(Math.floor(ct), RECIPE_CUT_N - 2);
  const ca = CUT_ROW[ci];
  const cut = ca + (CUT_ROW[ci + 1] - ca) * (ct - ci);
  // The place's column (`recipeColumnOf`): on the map's base by "Bases from the map", its types' reach raised by a tower's spot.
  const lb = stack[s];
  // Step 3's part 1: the deck's own top (a storm layer's slot holds its storm's top: less its rise, exactly; nought elsewhere).
  const lt = stack[s + 1] - STORM_LAYERS[l * STORM_LAYER_FLOATS + 2];
  const hb = Math.min(lb + CUT_IN[1], lt - 1);
  const base = lb + (hb - lb) * Math.min(1, Math.max(0, R.baseFromMap));
  const share = Math.min(CUT_IN[2] * (1 + Math.min(1, Math.max(0, R.towersRaise)) * T.towerGain * CUT_IN[3]), 1);
  // Step 3's part 1: a cumulonimbus weight's column reaches the world's ceiling (`recipeStormColumnOf`'s rule, the card's): the place's
  // cumulonimbus weight (the filtered mix decoded, `rainChangeInto`, by which of the layer's slots holds it) times the layer's rise
  // (`STORM_LAYERS`: nought outside a storm layer and with Storms off), never under a metre.
  rainChangeInto(stack, s);
  // (Summed in a kept slot: a local a branch carries from a whole nought is a number made.)
  CBW[0] = 0;
  if (stack[s + 4] === CB_TYPE) CBW[0] += MIX3[0];
  if (stack[s + 5] === CB_TYPE) CBW[0] += MIX3[1];
  if (stack[s + 6] === CB_TYPE) CBW[0] += MIX3[2];
  // Step 3's part 3: in a storm layer the place's own column (a cumulonimbus weight drawn by the stand-in: part 1's rise no longer
  // reaches it) toward the storm's by k, a (1 - k) + b k, as the card's (`recipePlaceWiredOf`'s `storm`); every other layer part 1's rule.
  const own = Math.max(share * (lt - base), 1);
  // (Into a kept slot by plain branches: a fraction written conditionally into a local makes it a number.)
  STORM_K[2] = Math.max(own + CBW[0] * STORM_LAYERS[l * STORM_LAYER_FLOATS + 2], 1);
  if (storm) STORM_K[2] = Math.max(own * (1 - kS) + (stack[s + 1] - base) * kS - STORM_K[1], 1);
  // His notes of 4 December: the broad base's column beside the core's, the taller standing (`recipeStormAdjustOf`'s rule: page one's y
  // its weight, page two's x its depth under the storm top).
  if (storm && READ_OUT[1] > 0) STORM_K[2] = Math.max(STORM_K[2], own * (1 - READ_OUT[1]) + (stack[s + 1] - base) * READ_OUT[1] - READ_TWO[0]);
  const height = STORM_K[2];
  // The column's foot: where its flat base has opened (`flatBase`, never over a tenth of it) and a tenth of the way up, both under
  // every low type's curve start, so his threshold there is the cut itself.
  // Step 2's part A: read through the door as the march reads it (`recipeFrameInto`, `writeRecipeFrame`): the flat base and the
  // tile the clouds' one scale times his (the drift and the column are the world's already, at the scale), the vertical about the
  // clouds' ground with the rise at the scale.
  const sc = CLOUD_SCALE[0];
  // Step 2's part B: the layer's own sheets' numbers (`cloudSheets.ts`' `SHEET_LAYER`, as the card's `lz`, `lw`, `lx` and the frame's
  // offsets read them: its tile now over its base tile, its rise, flat base and wet firms, its lean and stretch).
  const L = SHEET_LAYER;
  const lo = l * LAYER_FLOATS;
  const ramp = Math.max(Math.min(sc * L[lo + 8], 0.1 * height), 1e-3);
  const tileC = Math.max(L[lo], 1);
  const tile = tileC * sc;
  const rS = tileC / Math.max(L[lo + 4], 1);
  const slide = R.slide + R.shapeSlide;
  const d = st.drift;
  const dx = (d !== null ? d[l * 4] : stack[s + 12]) * slide;
  const dz = (d !== null ? d[l * 4 + 1] : stack[s + 13]) * slide;
  const up = (1 - sc) * CLOUD_SCALE[1] + sc * ((L[lo + 7] + R.shapeRise) * st.tau) * rS;
  // The read leaned by the height over the layer's base at the column's foot, and its along-axis taken in by the stretch, as the card's.
  const f = L[lo + 13];
  const f0 = L[lo + 18];
  const ax = L[lo + 14];
  const az = L[lo + 15];
  const lean = L[lo + 12] * (base + ramp - lb);
  const xl = GATE[2] - L[lo + 16] * lean;
  const zl = GATE[3] - L[lo + 17] * lean;
  const pp = ax * xl + az * zl;
  const pd = ax * dx + az * dz;
  const u = (xl - ax * f * pp - (dx - ax * f0 * pd) * rS) / tile;
  const w = (zl - az * f * pp - (dz - az * f0 * pd) * rS) / tile;
  RED_IO[0] = u - Math.floor(u);
  RED_IO[2] = w - Math.floor(w);
  RED_IO[3] = R.dilate;
  // His low erosions' strength at the place (`recipeCutFrameOf`'s eLow: his coverage the cut stands for, firmer by the wetness), the
  // place's own Carving as the card works it (`cutPlaceNodes`: each type's own by the place's weights, Raining's by its wetness).
  const c5 = (cut + 0.3) / 1.2 / 0.2;
  // (The mix decoded and Raining's changes by type already, `rainChangeInto` above, for the storm's column.)
  const V = SHEET_VALUE;
  const K = SHEET_KEY_COUNT;
  // Step 3's part 3: a cumulonimbus slot reads the stand-in's sheet (towering's) with Storms on, as the card's place lanes (`standInOf`).
  const ta = SHEET_OF_TYPE[standInOf(stack[s + 4] | 0)] * K;
  const tb = SHEET_OF_TYPE[standInOf(stack[s + 5] | 0)] * K;
  const tc = SHEET_OF_TYPE[standInOf(stack[s + 6] | 0)] * K;
  const da = V[ta + SK.erodeLow] - R.erodeLow;
  const dP = da + (V[tb + SK.erodeLow] - R.erodeLow - da) * MIX3[1] + (V[tc + SK.erodeLow] - R.erodeLow - da) * MIX3[2];
  const sR = Math.min(1, Math.max(0, (CUT_IN[4] - SHEET_TUNE.rainFrom) / Math.max(SHEET_TUNE.rainFull - SHEET_TUNE.rainFrom, 1e-3))) * SHEET_STRENGTH.live[0];
  const dR = RCH[0] + (RCH[1] - RCH[0]) * MIX3[1] + (RCH[2] - RCH[0]) * MIX3[2];
  // ...and in a storm's core toward cumulonimbus's own Carving by k, with its Growing's and Dying's changes by the storm's own strengths
  // times k (part 4), never under nought: `stormSheetOf`'s rule, the card's sheet blend, in line (k nought elsewhere, and with no life
  // change part 3's a (1 - k) + max(b, 0) k to the bit).
  const tcb = SHEET_OF_TYPE[CB_TYPE] * K;
  SHEET_IO[0] = Math.max(R.erodeLow + dP + dR * sR, 0);
  SHEET_IO[1] = R.erodeLow + (V[tcb + SK.erodeLow] - R.erodeLow) + RCH_CB[0] * sR;
  SHEET_IO[2] = kS;
  SHEET_IO[3] = RCH_CB[1];
  SHEET_IO[4] = STORM_K[3];
  SHEET_IO[5] = RCH_CB[2];
  SHEET_IO[6] = STORM_K[4];
  stormSheetKept();
  const eL = SHEET_IO[7];
  const eLow = eL * Math.min(1, Math.max(0, c5)) * (1 - L[lo + 11] * Math.min(1, Math.max(0, CUT_IN[4])));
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
/** Step 3's part 1: the place's cumulonimbus weight in the rain's gate (a kept slot). */
const CBW = new Float64Array(1);
/**
 * Step 3's part 3: the storm slice's k and kd at the gate's place, and the column (kept slots); part 4: [3] k times Growing, [4] k times
 * Dying there (the life page). Raining's Carving change of cumulonimbus's own sheet, and part 4's Growing's and Dying's (times `live`, as
 * the card's storm block holds them: the lab's preview lays them on the sheet itself).
 */
const STORM_K = new Float64Array(5);
const RCH_CB = new Float64Array(3);
/**
 * Step 3's part 4: `cloudRecipe.ts`' `stormSheetOf` over numbers written in line (the gate's frame path: no number crosses a call), from
 * `SHEET_IO` (the place's own, cumulonimbus's own, k, Growing's change, k times Growing, Dying's change, k times Dying) into `SHEET_IO[7]`:
 * own (1 - k) + max(cb k + Growing's change kGrow + Dying's change kDying, 0). The tests hold it to the composition (`stormSheetNumOf`).
 */
const SHEET_IO = new Float64Array(8);
function stormSheetKept(): void {
  const k = SHEET_IO[2];
  SHEET_IO[7] = SHEET_IO[0] * (1 - k) + Math.max(SHEET_IO[1] * k + SHEET_IO[3] * SHEET_IO[4] + SHEET_IO[5] * SHEET_IO[6], 0);
}
/** The tests' handle on the gate's in-line storm sheet (`stormSheetOf`'s inputs in its order, numbers): allocates nothing, answers it. */
export function stormSheetNumOf(own: number, cb: number, k: number, grow: number, kGrow: number, dying: number, kDying: number): number {
  SHEET_IO[0] = own;
  SHEET_IO[1] = cb;
  SHEET_IO[2] = k;
  SHEET_IO[3] = grow;
  SHEET_IO[4] = kGrow;
  SHEET_IO[5] = dying;
  SHEET_IO[6] = kDying;
  stormSheetKept();
  return SHEET_IO[7];
}
/** Step 3's part 3: the type whose sheet a slot reads: cumulonimbus's the stand-in's (towering's) with Storms on, every other its own. */
function standInOf(t: number): number {
  return STORM_TUNE.on > 0.5 && t === CB_TYPE ? TOWERING_TYPE : t;
}
/** The mix's three weights at the read (decoded once from the filtered mix, as the card's), and Raining's Carving change by type. */
const MIX3 = new Float64Array(3);
const RCH = new Float64Array(3);

/**
 * Raining's change of Carving for the stack's three types of layer `l` (nought where Raining does not hold it), into `RCH`, and the
 * filtered mix decoded into `MIX3` (`mixDecodeInto`'s rule written in line: no number crosses a call).
 */
function rainChangeInto(stack: Float32Array, s: number): void {
  const R0 = SIT_RAINING * SHEET_KEY_COUNT + SK.erodeLow;
  const SS = SITUATION_COUNT * SHEET_KEY_COUNT;
  const ia = SHEET_OF_TYPE[standInOf(stack[s + 4] | 0)] * SS + R0;
  const ib = SHEET_OF_TYPE[standInOf(stack[s + 5] | 0)] * SS + R0;
  const ic = SHEET_OF_TYPE[standInOf(stack[s + 6] | 0)] * SS + R0;
  const icb = SHEET_OF_TYPE[CB_TYPE] * SS + R0;
  // Step 3's part 4: Growing's and Dying's Carving changes of cumulonimbus's sheet (the rows after Raining's).
  const igb = icb + (SIT_GROWING - SIT_RAINING) * SHEET_KEY_COUNT;
  const idb = icb + (SIT_DYING - SIT_RAINING) * SHEET_KEY_COUNT;
  // (Each by a plain branch: a choice between a whole nought and a fraction makes the fraction a number.)
  RCH[0] = 0;
  RCH[1] = 0;
  RCH[2] = 0;
  RCH_CB[0] = 0;
  RCH_CB[1] = 0;
  RCH_CB[2] = 0;
  if (SHEETS.changeSet[ia] === 1) RCH[0] = SHEETS.change[ia];
  if (SHEETS.changeSet[ib] === 1) RCH[1] = SHEETS.change[ib];
  if (SHEETS.changeSet[ic] === 1) RCH[2] = SHEETS.change[ic];
  if (SHEETS.changeSet[icb] === 1) RCH_CB[0] = SHEETS.change[icb];
  if (SHEETS.changeSet[igb] === 1) RCH_CB[1] = SHEETS.change[igb] * SHEET_STRENGTH.live[0];
  if (SHEETS.changeSet[idb] === 1) RCH_CB[2] = SHEETS.change[idb] * SHEET_STRENGTH.live[0];
  const t = Math.min(1, Math.max(0, CUT_IN[7]));
  MIX3[0] = 0;
  MIX3[2] = 0;
  if (t <= 0.5) MIX3[0] = 1 - 2 * t;
  else MIX3[2] = 2 * t - 1;
  MIX3[1] = 1 - MIX3[0] - MIX3[2];
}

/** The layer's rain into `SUM`: the map's by its share (`GATE[0]`), the cut's own by its factor (`GATE[4]`), steady the rest of its rate. */
function layerAdd(): void {
  const g = GATE[0];
  const c = GATE[4];
  SUM[0] += LSUM[0] * g + CUT_IN[4] * c;
  SUM[1] += LSUM[1] * g + CUT_IN[5] * c;
  SUM[2] += LSUM[2] * g + Math.max(0, CUT_IN[4] - CUT_IN[5] - CUT_IN[6]) * c;
  SUM[3] += LSUM[3] * g + CUT_IN[6] * c;
}

/**
 * Whether layer `l` can rain anything: drawn, not the high clouds' sheet (flat ice rains nothing, and the cut the rain is asked of draws none
 * of it), and a type of it wet or a place forcing its weather.
 */
function rains(stack: Float32Array, types: Float32Array, frame: CloudMapFrame, l: number): boolean {
  const s = l * CLOUD_LAYER_VEC4 * 4;
  if (!(stack[s + STACK_COUNT] > 0) || stack[s + STACK_MARK] > 0.5) return false;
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
 *
 * A storm that wears a made shape rains by the same rule as our own (its tower steps aside in the picture alone), and down the wind from it ("Rain falls downwind"):
 * every storm is read whole here and on the ring (`STORM_WHOLE`).
 */
export function rainAtCamera(stack: Float32Array, types: Float32Array, plan: Float64Array, frame: CloudMapFrame, T: CloudMapTune, count: number, st: RainState, out: RainPlace): void {
  st.plan = plan;
  STORM_WHOLE[0] = 1;
  SUM[0] = 0;
  SUM[1] = 0;
  SUM[2] = 0;
  SUM[3] = 0;
  RAIN_OVER[1] = 0;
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
  RAIN_OVER[0] = RAIN_OVER[1];
  STORM_WHOLE[0] = 0;
  placeOf(out);
}

/** Whether this world's steady rain closes its sky when it pours: `RAIN_SKY` at the schedule's highest level, over the camera. Once a stack, never every frame. */
export function rainCloses(stack: Float32Array, types: Float32Array, plan: Float64Array, frame: CloudMapFrame, T: CloudMapTune, count: number): boolean {
  const level = frame.level;
  frame.level = 4;
  let most = 0;
  for (let l = 0; l < count; l++) {
    if (!rains(stack, types, frame, l)) continue;
    const o = l * 2 * RING_FLOATS;
    evalTexel(stack, types, plan, frame, T, l, 0, Math.floor(plan[o] / plan[o + 18]), Math.floor(plan[o + 1] / plan[o + 18]), OUT);
    most = Math.max(most, RAIN_SKY[0]);
  }
  frame.level = level;
  return most > 0.5;
}

/**
 * The rain at the nearest texel to a place `RING_X[k] · reach`, `RING_Z[k] · reach` metres from the camera (bearing k of the
 * ring, reach `st.fu`), summed over the stack.
 */
function rainOnRing(stack: Float32Array, types: Float32Array, plan: Float64Array, frame: CloudMapFrame, T: CloudMapTune, count: number, k: number, st: RainState, out: RainPlace): void {
  st.plan = plan;
  STORM_WHOLE[0] = 1;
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
  STORM_WHOLE[0] = 0;
  placeOf(out);
}

const HERE = new RainPlace();
const RING = new RainPlace();

/**
 * One frame of the rain's read (the clouds' run's, after the plan): the twin read at the camera when `rainEvery` has passed on the
 * shared clock (`st.tau`, written by the caller; a clock gone back reads at once) and the ring's eight bearings one a frame after it
 * (step 6b, `RAIN_SPREAD`; whole in that frame across a jump), the share eased toward
 * what the cloud over the camera rains over `rainFade` (snapped at an arrival), and the weather's factor written with the
 * second it holds for (`RAIN_HERE`). Allocates nothing.
 */
export function stepRain(stack: Float32Array, types: Float32Array, plan: Float64Array, frame: CloudMapFrame, T: CloudMapTune, count: number, st: RainState): void {
  const R = RAIN_HERE;
  const tau = st.tau;
  // The ease's own jump (below), worked first: across one the ring is read whole at once, as an arrival's.
  const dt = tau - st.lastTau;
  const jump = st.snap > 0.5 || !(dt >= 0) || dt > 5;
  let started = false;
  if (!(tau >= st.readAt && tau < st.readAt + T.rainEvery)) {
    st.readAt = tau;
    rainAtCamera(stack, types, plan, frame, T, count, st, HERE);
    R.rate = HERE.rate;
    R.shower = HERE.shower;
    R.steady = HERE.steady;
    R.drizzle = HERE.drizzle;
    R.kind = HERE.kind;
    if (jump || !(RAIN_SPREAD[0] > 0.5)) {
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
      st.ringK = RAIN_RING_N;
    } else if (!(st.ringK < RAIN_RING_N)) {
      // Step 6b: a round of the ring begun, its first bearing read next frame (a round under way runs on to its end).
      st.ringK = 0;
      st.ringMost = 0;
      st.ringKind = RAIN_NONE;
      started = true;
    }
    const full = T.rainFull > 0.01 ? T.rainFull : 0.01;
    const want = HERE.rate / full;
    R.target = want > 1 ? 1 : want;
    R.reads++;
  }
  // Step 6b: one bearing of a round under way a frame (the frame's own plan and place), its most published at its eighth.
  if (!started && st.ringK < RAIN_RING_N) {
    rainOnRing(stack, types, plan, frame, T, count, st.ringK, st, RING);
    if (RING.rate > st.ringMost) {
      st.ringMost = RING.rate;
      st.ringKind = RING.kind;
    }
    st.ringK++;
    if (!(st.ringK < RAIN_RING_N)) {
      R.coming = st.ringMost;
      R.comingKind = st.ringKind;
    }
  }
  // The ease: a shower arrives and leaves over `rainFade` seconds of the shared clock (nought: at once), never across a jump.
  if (jump) {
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
