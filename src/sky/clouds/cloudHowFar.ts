// How far off the clouds are walked, of the sky as it stands. The player says how far at the most (the slider, `KEPT_TUNE.from`); by itself the
// border (`cloudBorder.ts`) comes nearer than that where it pays, and where it does not every cloud is walked and no picture is made.
//
// A set of pictures has a price of its own, whatever it shows: its making, and its laying in every look. It pays where many looks would else be
// walked far: so where a lot of cloud stands far off, and the eye stands under it. An eye among the clouds or over them looks level into those
// round it, which end the walk early, or down onto land, and a look that ends on land is walked to it whatever the border.
//
// What decides is how the eye stands to the lowest cloud (which is also how near the nearest one is), and how much cloud the map holds past the
// border's nearest place, all the way round, so that turning the head changes nothing. Never how long a frame took: that would swing with the
// load.
//
// In fast flight the border goes out besides, as far as it has to for the sets to keep up with the eye (`keptKeepsUp` in `cloudKept.ts`, the sum a set
// is begun by: there it does count how long a frame takes, since a set is made a strip a frame), but never past the player's own place: where even
// that is too near for them, every cloud is walked and no picture is made. It comes back by itself as the eye slows down.
//
// And while the weather is on its way from one level to another every cloud is walked, whatever the slider says: a picture shows the sky it was made
// of, so clouds that have grown since would be missing in it, and clouds that are gone would hang in an open sky. A level takes forty seconds.
//
// The sky of steady rain is a case of the same rule, asked first, whatever the slider says (`KEPT_TUNE.rain`): with the eye under a deck that the
// rain has closed (`RAIN_SKY`) there is one grey underside and nothing in it to look for, so all but the nearest few hundred metres of it are
// pictures. That border is met along the look, since the whole sky hangs over the eye. In fast flight it goes out, so that the eye does not fly
// into what was a picture a moment ago and the sets keep up with it; and where they cannot, and over the lowest foot of the deck, it is the slider's
// word again. Its pictures too come only once the rain's clouds have closed as far as they will, and go as soon as the weather sets out for a level
// that opens them, not when they are half gone. Between two levels closed the both of them they stay, made the oftener for it.
//
// Its answer is where the next sets' borders are to be, and no more: the sets before are used up first (`cloudKept.ts`), so nothing of it is seen
// to move. It changes its mind only past a margin, and once a minute at the most (but at once for an eye that comes up into the deck, or that goes
// too fast).
//
// No three, no DOM. Stepped by the run once a frame; allocates nothing.
import { BORDER_NEVER } from './cloudBorder.ts';
import { IN_BORDER, IN_FOOT, IN_LEVEL, IN_NEAR, IN_NOW, IN_TAU, IN_VERSION, IN_WET, IN_X, IN_Y, IN_Z, KEPT_GREY, KEPT_IN, KEPT_TRY, KEPT_TUNE, KEPT_USED, NEAR_END, NEAR_UNDER, keptKeepsUp, keptSpeedInto, nearShown, nearsBorder } from './cloudKept.ts';
import { CLOUD_LAYER_VEC4, STACK_COUNT, STACK_MARK } from './cloudLayers.ts';
import { RAINY_LEVEL, RING_FLOATS, TexelOut, evalTexel, rainyLevel, type CloudMapFrame, type CloudMapTune } from './cloudMap.ts';

/** What it is asked, written lane by lane (`FAR_*`), metres and seconds. */
export const FAR_IN = new Float64Array(13);
/** The slider: how far at the most (nought: every cloud walked, whatever else is said here). */
export const FAR_MOST = 0;
/** How near the border may come. */
export const FAR_LEAST = 1;
/** One while it decides by itself; nought: the slider's own place. */
export const FAR_ITSELF = 2;
/** The time, real seconds. */
export const FAR_CLOCK = 3;
/** The eye's height and the lowest foot any drawn cloud has, world y. */
export const FAR_EYE = 4;
export const FAR_FOOT = 5;
/** How much of what lies past the nearest place holds cloud, nought to one (`farCloudStep`); under nought while that is not known yet. */
export const FAR_CLOUD = 6;
/** One while rain may close the sky into pictures at all (the switch, and a world whose rain does); how closed the rain has made it over the eye, nought to one (under nought: not looked at yet); where its border is then, metres along the look; and how fast the eye goes, metres a second. */
export const FAR_WET = 7;
export const FAR_RAIN = 8;
export const FAR_RAIN_AT = 9;
export const FAR_SPEED = 10;
/** The weather's level the clouds stand at, and the one they are on their way to (the same where nothing says it), 0 to 4. */
export const FAR_LEVEL = 11;
export const FAR_TO = 12;

/**
 * What it answers and keeps. By the slider: [0] where the next set's border is to be, metres (nought: no set, all of them walked); [7] the same but for the eye's speed and the weather; [1]
 * when that last changed, real seconds; [2] the slider's place and [3] the nearest it last answered for; [8] when the speed last moved it and [9] the last frame's [7]. By the rain: [4] where it is to be, metres along the look (nought:
 * this is no closed sky of rain, and the slider's holds); [5] till when it says neither on nor off again, real seconds; [6] the place it was asked for.
 */
export const FAR_NOW = Float64Array.of(0, -BORDER_NEVER, 0, 0, 0, -BORDER_NEVER, 0, 0, -BORDER_NEVER, 0);

/**
 * Its numbers. `more`, `less`: from how much far cloud on pictures pay, and under how much they no longer do. `full`: at how much the border is at
 * its nearest. `under`: how far under the lowest cloud the eye must stand, metres, and `over` the same for sets that are laid already. `step`: the
 * least the border moves by, metres. `rest`: the least seconds between two changes. `slow`: how long the eye has gone slower before the border that
 * went out for its speed comes back, seconds.
 *
 * (Under a fair sky with 0.29 of it cloud past 10 km, pictures from 15 km on cost half a millisecond and save eight tenths, by a strong card at
 * 3840 by 1600; what they save goes with how much cloud there is, so they are even at some 0.17.)
 *
 * The rain's: `wet`, `dry`: how closed the sky over the eye has to be for it to come on, and under how much it goes, or is to be at the level the weather goes to (nought at a level of 2,
 * nearly a half at 2.5, 0.9 at 3). `near`: how near the clouds must have come to that level for any picture to come on, levels. `climb`: how long it waits to come on again once the eye has
 * been up into the deck, seconds. `flight`: how many seconds of the eye's way its border is ahead of it at the least. (`slow` is its own wait too, where the pictures that went for the
 * eye's speed were seen.)
 */
export const FAR_RULE = { more: 0.2, less: 0.15, full: 0.6, under: 100, over: 0, step: 2500, rest: 60, slow: 5, wet: 0.6, dry: 0.35, near: 0.01, climb: 10, flight: 3.75 };

/**
 * A frame of it, between the run's word of the frame (`KEPT_IN`) and the sets' own step (`keptStep`): what it is asked, out of the dials as they are in use and of the eye and the sky as
 * they stand; its answer; and that into the two shelves' asks. How closed the rain has made the sky, where the weather goes and how much far cloud there is, the run writes before
 * (`FAR_RAIN`, `FAR_TO`) or has written (`farCloudStep`).
 */
export function howFarFrame(): void {
  const I = FAR_IN;
  const K = KEPT_IN;
  const U = KEPT_USED;
  I[FAR_MOST] = 1000 * U.from;
  I[FAR_LEAST] = 1000 * U.nearest;
  I[FAR_ITSELF] = U.itself;
  I[FAR_CLOCK] = K[IN_NOW];
  I[FAR_EYE] = K[IN_Y];
  I[FAR_FOOT] = K[IN_FOOT];
  I[FAR_WET] = U.rain * KEPT_GREY[0];
  I[FAR_RAIN_AT] = 1000 * KEPT_TUNE.rainAt;
  I[FAR_LEVEL] = K[IN_LEVEL];
  keptSpeedInto(I, FAR_SPEED);
  howFarStep();
  howFarAsk();
}

/** The step: from `FAR_IN` into `FAR_NOW`, by the rain and by the slider; the rain's stands before the other. */
export function howFarStep(): void {
  // Whether the weather is on its way from one level to another (asked once, in every frame: a question the rain asks now and then would be a call no compiler builds in there).
  const moves = Math.abs(FAR_IN[FAR_TO] - FAR_IN[FAR_LEVEL]) > FAR_RULE.near;
  rainStep(moves);
  sliderStep();
  flightStep();
  if (moves) FAR_NOW[0] = 0;
}

function rainStep(moves: boolean): void {
  const I = FAR_IN;
  const N = FAR_NOW;
  const R = FAR_RULE;
  if (I[FAR_WET] < 0.5 || !(I[FAR_FOOT] < BORDER_NEVER)) {
    N[4] = 0;
    N[5] = -BORDER_NEVER;
    return;
  }
  const hangs = I[FAR_FOOT] - I[FAR_EYE];
  const seen = nearShown();
  RAINY_LEVEL[0] = I[FAR_TO];
  rainyLevel();
  const opens = RAINY_LEVEL[1] < R.dry;
  // (Whether it comes on in this frame, which it does by the narrower limit; once on, it and the sets made for it go by the wider one, seen or not.)
  const fresh = !(N[4] > 0);
  if (!fresh) {
    if (!(hangs > R.over)) {
      // (Up into the deck: every cloud round it is near.)
      N[4] = 0;
      N[5] = I[FAR_CLOCK] + R.climb;
      return;
    }
    if (opens || (I[FAR_RAIN] < R.dry && I[FAR_CLOCK] >= N[5])) {
      N[4] = 0;
      N[5] = I[FAR_CLOCK] + R.rest;
      return;
    }
    if (N[6] !== I[FAR_RAIN_AT]) N[4] = I[FAR_RAIN_AT];
  } else {
    if (!(hangs > R.under) || I[FAR_RAIN] < R.wet || opens || moves || I[FAR_CLOCK] < N[5]) return;
    N[4] = I[FAR_RAIN_AT];
    N[5] = I[FAR_CLOCK] + R.rest;
  }
  N[6] = I[FAR_RAIN_AT];
  // Twice as far, and twice again, as the eye flies faster, till it is ahead of the eye by its seconds and sets keep up there. (By such steps, since each is a new set's.)
  const ahead = R.flight * I[FAR_SPEED];
  while (N[4] < 0.5 * NEAR_UNDER && N[4] < ahead) N[4] = 2 * N[4];
  // A turning eye's too, where that can be: one made for a border farther off may be off its place by more, so it goes out before those that stand are lost.
  const least = N[4] + 0;
  KEPT_TRY[0] = least;
  let turns = keptKeepsUp(true, fresh, true);
  while (!turns && KEPT_TRY[0] < 0.5 * NEAR_UNDER) {
    KEPT_TRY[0] = 2 * KEPT_TRY[0];
    turns = keptKeepsUp(true, fresh, true);
  }
  if (!turns) {
    KEPT_TRY[0] = least;
    while (KEPT_TRY[0] < 0.5 * NEAR_UNDER && !keptKeepsUp(true, fresh, false)) KEPT_TRY[0] = 2 * KEPT_TRY[0];
  }
  N[4] = KEPT_TRY[0];
  if (!keptKeepsUp(true, fresh, false)) {
    // (Too fast for the near sets, wherever they begin; and the far ones alone save nothing under a closed deck. Where some were seen the walk has their clouds for a while now.)
    N[4] = 0;
    N[5] = I[FAR_CLOCK] + 0;
    if (seen) N[5] += R.slow;
    return;
  }
  // And back once it is slower by a margin.
  while (N[4] > 1.9 * I[FAR_RAIN_AT] && ahead < 0.4 * N[4]) {
    KEPT_TRY[0] = 0.5 * N[4];
    if (!keptKeepsUp(true, true, true)) break;
    N[4] = KEPT_TRY[0];
  }
}

/** The two shelves' asks out of its answers (`KEPT_IN`): a border nearer than the far pictures may begin is the near ones', and the far ones begin where those end. */
export function howFarAsk(): void {
  const N = FAR_NOW;
  const K = KEPT_IN;
  K[IN_BORDER] = N[0];
  K[IN_NEAR] = 0;
  K[IN_WET] = 0;
  if (N[4] > 0) {
    K[IN_NEAR] = N[4];
    K[IN_WET] = 1;
  } else if (nearsBorder(N[0])) K[IN_NEAR] = N[0];
  if (K[IN_NEAR] > 0) K[IN_BORDER] = NEAR_END;
}

function sliderStep(): void {
  const I = FAR_IN;
  const N = FAR_NOW;
  const R = FAR_RULE;
  const most = I[FAR_MOST];
  if (!(most > 0) || I[FAR_ITSELF] < 0.5) {
    N[7] = most;
    N[2] = 0;
    return;
  }
  // (A sky just come to, not looked at yet: all of it walked, and what is said first waits for nothing.)
  if (I[FAR_CLOUD] < 0) {
    N[7] = 0;
    N[2] = 0;
    return;
  }
  const least = Math.min(I[FAR_LEAST], most);
  // (The player's word, moved, is answered at once too.)
  const asked = N[2] !== most || N[3] !== least;
  N[2] = most;
  N[3] = least;
  // Whether pictures pay: on past the one margin, off past the other.
  let more = R.more + 0;
  let under = R.under + 0;
  if (N[7] > 0 && !asked) {
    more = R.less;
    under = R.over;
  }
  let want = 0.5 - 0.5;
  if (I[FAR_FOOT] < BORDER_NEVER && I[FAR_FOOT] - I[FAR_EYE] > under && I[FAR_CLOUD] > more) {
    // The more far cloud the nearer, in whole kilometres.
    const t = Math.min(1, Math.max(0, (I[FAR_CLOUD] - R.more) / (R.full - R.more)));
    want = Math.min(most, Math.max(least, 1000 * Math.round((most + (least - most) * t) / 1000)));
  }
  if (want === N[7]) return;
  if (!asked) {
    if (I[FAR_CLOCK] - N[1] < R.rest) return;
    if (want > 0 && N[7] > 0 && Math.abs(want - N[7]) < R.step) return;
  }
  N[7] = want;
  N[1] = I[FAR_CLOCK];
}

/** And by the eye's speed: out at once as far as it has to be, nought where that is past the slider's place, and back in steps once the eye has gone slower for a while. */
function flightStep(): void {
  const I = FAR_IN;
  const N = FAR_NOW;
  const base = N[7];
  const most = I[FAR_MOST];
  // (Near pictures keep up with a slow eye or not at all: how far off they begin changes little of how far they last.)
  const was = N[9];
  N[9] = base;
  if (I[FAR_ITSELF] < 0.5 || !(base > 0) || nearsBorder(base)) {
    N[0] = base;
    return;
  }
  // The nearest place from its own on at which sets can be begun, a kilometre at a time (nought: none as far as the slider's).
  const T = KEPT_TRY;
  let far = base + 0;
  T[0] = far;
  while (far > 0 && !keptKeepsUp(false, true, true)) {
    far += 1000;
    if (far > most) far = 0;
    T[0] = far;
  }
  let want = N[0] + 0;
  // (Where it stood at its own place it goes with that at once.)
  if (want === was && want > 0) want = base;
  if (want < base || want > most) want = far;
  else {
    T[0] = want;
    if (!keptKeepsUp(false, false, false)) {
      want = far;
      if (far === 0) {
        // (Where none can be begun anywhere, those that are seen may yet go on at the slider's place.)
        T[0] = most;
        if (keptKeepsUp(false, false, false)) want = most;
      }
    } else if (far > 0 && far < want && (want - far >= FAR_RULE.step || far === base) && I[FAR_CLOCK] - N[8] >= FAR_RULE.slow) want = far;
  }
  // (While it has to stand where it does, or farther out, the time to come back has not begun.)
  if (want !== N[0] || far >= want || far === 0) N[8] = I[FAR_CLOCK];
  N[0] = want;
}
/** Where it looks: sixteen ways round at each of six distances, shares of the border's nearest place (at 10 km from 12 to 50, each a third farther than the last), each distance's ways turned from the last one's. */
const AROUND = 16;
const OUT = Float64Array.of(1.2, 1.6, 2.1, 2.8, 3.7, 5);
const PLACES = AROUND * OUT.length;
const PLACE_X = new Float64Array(PLACES);
const PLACE_Z = new Float64Array(PLACES);
for (let i = 0; i < PLACES; i++) {
  // (Handed out so that every few frames have looked all the way round and at every distance.)
  const k = (i * 29) % PLACES;
  const far = Math.floor(k / AROUND);
  const way = (2 * Math.PI * ((k % AROUND) + ((far * 0.618) % 1))) / AROUND;
  PLACE_X[i] = Math.sin(way) * OUT[far];
  PLACE_Z[i] = Math.cos(way) * OUT[far];
}
const TEXEL = new TexelOut();
/** [0] the next place, and [1] the cloud found at those before it in this round; then the sky it was last looked at in: [2] the layers as laid, [3], [4] the eye, x and z, and [5] the clouds' clock. */
const ROUND = Float64Array.of(0, 0.5, -1, 0.5, 0.5, 0.5);
/** How far the eye may go between two frames, metres, and the clouds' clock, seconds, before the sky is taken for another (farther than any ship goes, longer than a level takes to change). */
const EYE_JUMP = 2000;
const CLOCK_JUMP = 120;

/**
 * How much cloud stands past the border's nearest place, into `FAR_IN`: what the map lays there of the layers that are walked, off its twin on the processor, one place a frame, the
 * mean of all of them said as a round of them is whole (some second and a half at sixty frames). The frame's own stack, types, plan and numbers, so after the rings are planned.
 * Another sky (its layers laid again, the eye put elsewhere, the clock put on) is looked at afresh, and nothing is said of it till that is done.
 */
export function farCloudStep(stack: Float32Array, types: Float32Array, plan: Float64Array, frame: CloudMapFrame, T: CloudMapTune, count: number): void {
  const K = KEPT_IN;
  if (
    K[IN_VERSION] !== ROUND[2] ||
    Math.abs(K[IN_X] - ROUND[3]) > EYE_JUMP ||
    Math.abs(K[IN_Z] - ROUND[4]) > EYE_JUMP ||
    Math.abs(K[IN_TAU] - ROUND[5]) > CLOCK_JUMP
  )
    farCloudForget();
  ROUND[2] = K[IN_VERSION];
  ROUND[3] = K[IN_X];
  ROUND[4] = K[IN_Z];
  ROUND[5] = K[IN_TAU];
  const at = ROUND[0] | 0;
  const near = FAR_IN[FAR_LEAST];
  let open = 1.5 - 0.5;
  for (let l = 0; l < count; l++) {
    const s = l * CLOUD_LAYER_VEC4 * 4;
    if (!(stack[s + STACK_COUNT] > 0) || stack[s + STACK_MARK] > 0.5) continue;
    const o = (l * 2 + 1) * RING_FLOATS;
    const texel = plan[o + 18];
    if (!(texel > 0)) continue;
    // (Whole texels, so nothing is made as they are handed over.)
    evalTexel(stack, types, plan, frame, T, l, 1, Math.floor((plan[o] + PLACE_X[at] * near) / texel), Math.floor((plan[o + 1] + PLACE_Z[at] * near) / texel), TEXEL);
    open *= 1 - Math.min(1, Math.max(0, TEXEL.cover));
  }
  if (at === 0) ROUND[1] = 0;
  ROUND[1] += 1 - open;
  ROUND[0] = at + 1;
  if (at + 1 < PLACES) return;
  ROUND[0] = 0;
  FAR_IN[FAR_CLOUD] = ROUND[1] / PLACES;
}

/** The sky looked at afresh. */
export function farCloudForget(): void {
  ROUND[0] = 0;
  FAR_IN[FAR_CLOUD] = -1;
}
farCloudForget();

/** It as the console says it (`__debug.clouds().kept.itself`), distances in km. */
export function howFarReport(): Record<string, unknown> {
  const I = FAR_IN;
  const rain = { on: I[FAR_WET] > 0.5, closed: I[FAR_RAIN] < 0 ? 'not looked at yet' : +I[FAR_RAIN].toFixed(3), walkedTo: FAR_NOW[4] > 0 ? FAR_NOW[4] / 1000 : 'as the slider says' };
  if (I[FAR_ITSELF] < 0.5) return { on: false, rain };
  return {
    on: true,
    rain,
    walkedTo: FAR_NOW[0] > 0 ? FAR_NOW[0] / 1000 : 'all of them',
    farCloud: I[FAR_CLOUD] < 0 ? 'not looked at yet' : +I[FAR_CLOUD].toFixed(3),
    underTheLowest: I[FAR_FOOT] < BORDER_NEVER ? Math.round(I[FAR_FOOT] - I[FAR_EYE]) : 'no cloud',
    changed: FAR_NOW[1] > 0 ? `${Math.round(I[FAR_CLOCK] - FAR_NOW[1])} s ago` : 'never',
    ...(FAR_NOW[0] !== FAR_NOW[7] ? { forTheSpeed: FAR_NOW[0] > 0 ? `out from ${FAR_NOW[7] / 1000}` : 'no picture can be made in time' } : {}),
  };
}
