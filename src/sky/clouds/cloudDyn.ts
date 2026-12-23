// The clouds give way under load (his answer of 4 December: "I'd like clouds to disappear more or get worse rather than everything"),
// down one ladder in his order of 19 December: the far steps, then the reach of heaps and storms, then the clouds' picture's size, and
// never the march's steps, whose fewer, longer steps made near clouds pulse (`pass3-design/clouds-rebuild/GIVEWAY-BRIEF.md`). The
// controller watches the whole frame against its target (60 a second, a dial) and, while the frame stands over it, the main thread is not
// what holds it back and the clouds take enough of it to matter, goes down one rung at a time; after a long calm it comes back up one; at a
// run of frames past twice the target it goes to the ladder's end at once (the panic). A rung is numbers the frame writes (`DYN_LADDER`,
// `dynRungInto`): nothing is built, reallocated or reset. Nothing else in the game is made worse.
//
// What it reads, once a frame (`dynStep`, the march's `prepareReuse`): the frame's interval and the main thread's time for the frame
// before (`DYN_IN`, written by the app), and, where the card's clock can be trusted, the clouds' own card time (the map's computes and the
// clouds' passes, one span of three's GPUTimer round them, `GpuCloudPass.render`), taken one frame in `cardEvery` (`timeCard`) and
// answering frames late (`dynCard`). Each is the median of the last `DYN_WINDOW` it holds, the windows emptied at a held frame. With no
// timestamps, or Apple's (coarse, and on his Mac the clouds' time fell in another pass's), it acts on the frame's interval alone, and
// only while the main thread holds well under it.
//
// Pure and allocation-free (kept records; the tests run it in node). Off, or at the ladder's top, the march's numbers are its dials'
// own, to the bit.
import { CLOUD_TUNE } from './cloudTune.ts';

/** How many frames each median is taken over: about sixteen (the verdict's). */
export const DYN_WINDOW = 16;
/** Frames past a change before the next decision: the window, so the medians hold only frames after it, and the card's late answers. */
export const DYN_SETTLE = DYN_WINDOW + 4;

/**
 * One rung: what it says of itself (the report's word, whole, since the console prints one alone), whether the far steps stand at their
 * fewest (`farLeast`), whether the layers of heaps and storms reach only as far as every other cloud (`reach` for `stormReach`, which a
 * layer whose heaps the map can raise into towers has as a storm's does: `writeReachInto`), and how far the clouds' picture has gone from
 * the tier's share to its smallest (`traceLeast`), nought to one, even in ratio.
 */
export interface DynRung {
  readonly says: string;
  readonly far: boolean;
  readonly reach: boolean;
  readonly size: number;
}

/**
 * The ladder, in his order (19 December: the far steps, the reach, the picture's size, "never the steps"), each rung what the one above it
 * gave and one thing more; `DynState.level` is the row stood on. One rung of far steps, not two: half way to 64 a view's rays keep 98 steps
 * in 100 or more (worked over twelve skies), and the rung after it would wait a third of a second longer. The first two rungs save little
 * by the same count (nought to 5 steps in 100 the first, to 11 both, a storm from the ground at Low), so the sizes are where the time is:
 * three of them, each drawing about half the rays of the one above it at High (the display's own to his 0.35), so a rung is worth its change.
 */
export const DYN_LADDER: readonly DynRung[] = [
  { says: 'nothing given way', far: false, reach: false, size: 0 },
  { says: 'the fewest far steps', far: true, reach: false, size: 0 },
  { says: "the fewest far steps, and heaps and storms reaching only as far as every other cloud", far: true, reach: true, size: 0 },
  { says: "the far steps and the reach given way, and the clouds' picture a third of the way to its smallest", far: true, reach: true, size: 1 / 3 },
  { says: "the far steps and the reach given way, and the clouds' picture two thirds of the way to its smallest", far: true, reach: true, size: 2 / 3 },
  { says: "the ladder's end: the far steps and the reach given way, and the clouds' picture at its smallest", far: true, reach: true, size: 1 },
];
/** The ladder's last rung. */
export const DYN_END = DYN_LADDER.length - 1;

/**
 * The controller's dials (the debugging shelf's "The clouds give way", the last three its "A stuck frame"), each with its start and its
 * reason. The look under load is his (answer 2); these numbers only say how soon and how far.
 */
export const DYN_TUNE = {
  /** The switch: 1 on (his answer 2, the clouds first to give way), 0 off (every number the march reads is its own dial's, to the bit). */
  on: 1,
  /**
   * The frame the game aims at, frames a second: 60 on every machine (his of 19 December; "if not possible on lower-end, goal is 30", the
   * number a tier's own starts are judged by, never a second aim here).
   */
  fps: 60,
  /**
   * The fewest far steps a ray may give way to (`farSteps` its most): 64. Over a 50 km reach a far step is then at most 1.6 times today's
   * length at Low, 1.7 at Medium and 1.8 at High and Ultra, wherever it stands; 32 is 5 to 11 times. Under some 46 at High (40 at Low) the
   * far part can no longer ease in from the even steps (`farStepOf`'s third rule) and its first step jumps to 7 times and more, a contour
   * across the deck at 12 km. A storm reaching further takes the same steps longer until the next rung brings its reach in. Never nought: a
   * ray with no far steps stops at the even part, 12 km of cloud, and everything past it goes. His to move.
   */
  farLeast: 64,
  /** The smallest the clouds' picture may give way to, a share of the display each way (`trace` its own share): 0.35 (his, 4 December). */
  traceLeast: 0.35,
  /**
   * How far over the target's interval the frame's median stands before the clouds give way, a share: 0.1, so a frame at the target that
   * wavers by the display's own pacing moves nothing (a 60 Hz screen's frames read 16.7 ms give or take a millisecond). A screen hands its
   * frames over in whole steps of its own: at 120 Hz (his Mac's) they read 16.7 or 25 ms and nothing between, so at an aim of 60 the median
   * passes the line only once half the frames read 25, some 48 frames a second, whatever this says up to a quarter. The panic's mark stands
   * the same share over twice the target, since a screen's whole steps can fall on twice the target exactly.
   */
  over: 0.1,
  /**
   * The main thread's share of the frame's interval past which the frame is the main thread's to hold back, and the clouds do not give
   * way (no rung costs the main thread less): 0.75, "well under it" (the brief) with room for the browser's own work.
   */
  mainShare: 0.75,
  /**
   * With the card's clock: the clouds give way only while they take at least this share of what the frame stands over its target; under it
   * giving way could not matter, so they keep their quality, or come back to it after the calm (a city at 30 ms with the clouds taking 2).
   * 0.3: where giving way starts at 60 (a tenth over, 1.7 ms) it asks the half millisecond the rule before it asked at any frame, and more
   * the further over the frame stands. Judged at the top's size whatever rung they stand on (`dynCard`), so clouds made cheap by giving way
   * are not taken for clouds that never cost much. Nought: never held.
   */
  cardShare: 0.3,
  /** Seconds the frame holds within its target before a raise: 4 (a long calm, the verdict's). */
  calm: 4,
  /** A raise a lowering follows within its own calm doubles the next calm, up to this many seconds: 64 (a screen at its edge stops trying). */
  calmMost: 64,
  /**
   * Frames in a row past twice the target's interval (by `over`'s share) that go to the ladder's end at once: 3, the brief's "two or three"
   * at its longer end, since a frame's work outside the game's own step (a collection, a task between frames) reads as a long frame with
   * the main thread free, and on the PC's bench two such in a row once dropped the clouds for half a minute.
   */
  panic: 3,
  /**
   * The clouds' card time is taken one frame in this many: 8. Not a look: on a frame it times, three's timer writes timestamps on every
   * pass the span holds and reads them back, making its records as it goes (the timer's, an array a pass, a map, the readback and its
   * promises): timed every frame, 2.8 KB a frame on Dantooine's storm view from the ground on the PC, where one in eight makes 0.44 KB
   * (step 6b's fixes, three's functions under the heap's sampling). Its main-thread time read +0.5 to 0.7 ms in the check's readings of
   * 600 frames, and +0.00 to +0.09 ms against an off-against-off floor of 0.05 switched every 80 frames over 4,800 a way (the fixes'),
   * so it is small. The card time is only the controller's gate (do the clouds take enough of the card for giving way to give anything
   * back), which moves with the view and not by the frame: at 8 its median of 16 answers spans about two seconds at 60 a second, half the
   * calm. 1 times every frame.
   */
  cardEvery: 8,
  /**
   * The march's bands (`marchBands`, Ultra's 4) are drawn only while the frame runs past this many milliseconds with the main thread free,
   * ms: 150, so only for a truly stuck frame (the clouds' consolidation, C1.3, the Mac's step A of 7 December). On Apple a band pass costs
   * about its slowest rays (some 25 ms at open sky for any pass of 32 to 97 rows, against 36 ms for the whole march of 202), so each band
   * past the first added 12 to 15 ms and four bands cost the Mac half its frame rate (one band at Ultra: 12.4 to 24.8 frames a second in
   * the open sky, 8.4 to 14.5 in flight); held at one band the whole march survived six 60 s runs at Ultra with no lost device, its worst
   * frames 92 ms in flight and 111 ms at High in Kashyyyk's storm, so in his play the bands never come on. On the PC each band past the
   * first costs about half a millisecond (3.1 ms of march whole, 4.2 in two, 5.0 in four, 7.4 in eight in open dusk), and no PC frame of
   * the bench's views comes near the mark. Was 25 (step 6b), which put Ultra's bands on at every frame under 40 a second. Nought draws them
   * always. Not a look: the bands are the one render's picture to the byte.
   */
  bandFrom: 150,
  /**
   * The bands' own cost must never hold them on (his Mac, 6 December: a clear Tatooine day at Ultra stood at 30 frames a second with its
   * four bands and at 50 without, so once a long moment had put them on, their own cost kept the frame past three quarters of the mark
   * and they never let go). While they are on, the march is tried whole for a moment (`BAND_TRY` frames) whenever the banded frame runs
   * under this, ms: 150, the mark itself (C1.3). The bands hold only while the frame stays past three quarters of the mark (112.5 ms), and
   * at the old 45 no banded frame there could ever be tried; at the mark, a banded frame under it says the stuck moment has passed, and a
   * whole march is never slower than the same march in bands, so a trial runs no frame past the mark. The trial's own frames decide: under
   * the mark, the bands go; past it, they come back and the next trial waits twice as long. Nought never tries. (The one device his Mac
   * lost, on 4 December, was the whole march at 52 ms a frame, which no mark that lets the Mac draw whole guards against.)
   */
  bandSafe: 150,
  /** Seconds of bands before the first trial (and the wait a passed trial starts again from): 4, the give's own calm; doubled by each failed trial, to sixteen times it. */
  bandRetry: 4,
};
export const DYN_TUNE_RANGE: Readonly<Record<keyof typeof DYN_TUNE, readonly [number, number]>> = {
  on: [0, 1],
  fps: [20, 240],
  farLeast: [1, 128],
  traceLeast: [0.2, 1],
  over: [0, 1],
  mainShare: [0.1, 1],
  cardShare: [0, 1],
  calm: [0.25, 60],
  calmMost: [1, 600],
  panic: [1, 10],
  cardEvery: [1, 120],
  bandFrom: [0, 200],
  bandSafe: [0, 200],
  bandRetry: [0.5, 120],
};

/**
 * The bands' guard (`dynBands`, the march's frame): the frame's interval and the main thread's time, each smoothed (quick to rise, a
 * quarter a frame; slow to fall, a fiftieth), the frames a hitch of the game's own makes left out; whether the march is drawn in bands
 * now, and how many frames were; the trials of the march whole (`bandSafe`): seconds banded since the last, the wait now, frames left
 * of one under way, its sum and count, and how many were tried and how many let the bands go. Kept; the report's and the tests'. Every
 * field that holds a fraction starts as one.
 */
export const DYN_BANDS = { iv: 16.5, mn: 0.5, on: false, frames: 0, since: 0.5, wait: 4.5, trying: 0, sum: 0.5, n: 0, tries: 0, freed: 0 };

/** A trial of the march whole: this many frames, the first `BAND_TRY_SKIP` not read (the bands' last frames still draining). */
export const BAND_TRY = 24;
export const BAND_TRY_SKIP = 4;

/**
 * One frame of the bands' guard: the march's bands now, `max` (the tier's `marchBands`) while the frame runs past `bandFrom` with the
 * main thread under `mainShare` of it, else one; off again under three quarters of `bandFrom` or with the main thread holding the frame.
 * Since the bands' own cost can hold the frame past that (his Mac, 6 December), after `bandRetry` seconds of them the march is tried
 * whole for `BAND_TRY` frames wherever the banded frame runs under `bandSafe`; the trial's own frames say whether the bands are needed.
 * Independent of the switch: the guard is the watchdog's, not the look's. Allocates nothing.
 */
export function dynBands(max: number): number {
  const B = DYN_BANDS;
  const I = DYN_IN;
  const T = DYN_TUNE;
  // (The clouds' consolidation, C1.2: the first frame back from a hidden page, or any frame past `DYN_STALL_MS`, is a stop of its own.)
  const read = !I.held && !I.built && !I.away && I.interval > 0 && I.interval <= DYN_STALL_MS;
  if (read) {
    B.iv += (I.interval - B.iv) * (I.interval > B.iv ? 0.25 : 0.02);
    B.mn += (I.main - B.mn) * (I.main > B.mn ? 0.25 : 0.02);
  }
  const free = B.mn < T.mainShare * B.iv;
  if (!(T.bandFrom > 0)) {
    B.on = true;
    B.trying = 0;
  } else if (B.trying > 0) {
    // A trial: the march whole, the frames' own intervals read raw (the smoothing falls too slowly to say within a trial).
    if (read) {
      if (B.trying <= BAND_TRY - BAND_TRY_SKIP) {
        B.sum += I.interval;
        B.n++;
      }
      B.trying--;
    }
    if (B.trying === 0) {
      const whole = B.n > 0 ? B.sum / B.n : B.iv;
      B.since = 0;
      if (free && whole > T.bandFrom) {
        // Needed after all: back on, and the next trial waits twice as long.
        B.on = true;
        B.wait = Math.min(B.wait * 2, 16 * T.bandRetry);
      } else {
        // The bands held themselves on: whole, the frame runs under the mark.
        B.on = false;
        B.iv = whole;
        B.wait = T.bandRetry;
        B.freed++;
      }
    }
  } else if (B.on) {
    if (read) B.since += I.interval * 0.001;
    if (!(free && B.iv > 0.75 * T.bandFrom)) B.on = false;
    else if (T.bandSafe > 0 && B.since >= B.wait && B.iv < T.bandSafe) {
      B.on = false;
      B.trying = BAND_TRY;
      B.sum = 0;
      B.n = 0;
      B.tries++;
    }
  } else {
    B.on = free && B.iv > T.bandFrom;
    if (B.on) {
      B.since = 0;
      B.wait = T.bandRetry;
    }
  }
  if (!(max > 1) || !B.on) return 1;
  B.frames++;
  return max;
}

/**
 * What the app writes each frame (`main.ts`): the frame's interval and the main thread's time for the frame before, ms; held (a journey,
 * a loading screen); built (the frame before built a shader program, or was no frame of play: a hitch of its own, never load); away (the
 * page was hidden or shown since the frame before, `dynWatchPage`: the frame's interval holds the hidden span, never load).
 */
export const DYN_IN = { interval: 16.5, main: 0.5, held: false, built: false, away: false };

/**
 * The clouds' consolidation, C1.2: the longest frame interval the bands' guard and the give-way read, ms: 1000. Past it the frame is not
 * the card's load but the page stopped (the first frame back from a hidden tab, whose interval is the whole hidden span; a debugger; a long
 * collection; the browser's own stall). Read, one 30 s frame drove the bands' smoothed interval to 7.5 s and held them on for some 300
 * frames at a tier with bands, and handed the give-way 30 s of calm at once, raising it. The slowest frames of play read on his Mac
 * were 111 ms (High, Kashyyyk's storm) and the bands' mark is 150 ms, so a second leaves the guard every frame a card runs in play. Not a
 * look: it only says which frames are read.
 */
export const DYN_STALL_MS = 1000;

/**
 * The page's visibility watched once (`main.ts`' `run`): a change either way marks the next frame away (`DYN_IN.away`), which the app
 * clears at the frame's end, so the first frame after the page is shown again is read by neither the bands' guard nor the give-way. A
 * change to hidden marks it too: should the browser draw the first frame back before it tells the page it is shown, that frame is the one
 * marked, and the one after the shown word is left unread besides (harmless). Not `THREE.Timer.connect`, which would hand every other
 * reader of the frame's real interval (the message line, the story, the keepers, hyperspace, the loading log) a different number. The
 * listener is outside the frame; the frame reads one kept boolean.
 */
let watching = false;
export function dynWatchPage(doc: { addEventListener(type: 'visibilitychange', fn: () => void): void } | null | undefined): void {
  if (watching || !doc) return;
  watching = true;
  doc.addEventListener('visibilitychange', () => {
    DYN_IN.away = true;
  });
}

/** Whether the card's clock can be trusted here (`start.ts`: timestamps granted, and not Apple's coarse ones). */
export const DYN_CLOCK = { trusted: false };

/**
 * While the frame stands over its target, clouds given way come back up only where they take less than this share of `cardShare`'s line;
 * between the two the rung holds. The clouds' time at the top is worked from their picture's width (`dynCard`), but in fair weather and
 * flight it falls as the width to the power of 1.1 to 1.6 (the split study of 13 December), so each size climbed reads them up to a quarter
 * dearer (a size at High is 1.42 times the next, and 1.42 to the 0.6 is 1.23). Under four fifths, one raise never carries them past the
 * line that sends them down; with one line for both ways some steady skies went from the end nearly to the top and down again every half
 * minute for good. No lower than it must be: the lower it is, the more clouds stay given way in a city they came to from a heavier sky.
 */
const DYN_SPARE = 0.8;

/** The controller's record (kept; the report's and the tests'). Every field that holds a fraction starts as one. */
export class DynState {
  /** The rung stood on, a row of `DYN_LADDER`: nought the top, `DYN_END` the ladder's end. */
  level = 0;
  /** The medians' rings (the last `DYN_WINDOW` frames) and how many each holds. */
  readonly iv = new Float64Array(DYN_WINDOW);
  readonly mn = new Float64Array(DYN_WINDOW);
  readonly cd = new Float64Array(DYN_WINDOW);
  ivN = 0;
  cdN = 0;
  ivAt = 0;
  cdAt = 0;
  /** The medians at the last decision, ms (the report's), the card's as the ring holds it: at the ladder's top (`dynCard`). */
  ivMed = 0.5;
  mnMed = 0.5;
  cdMed = 0.5;
  /** The card's newest answer, the same way: what the panic asks, since a median of 16 at one frame in `cardEvery` follows a second late. */
  cdLast = 0.5;
  /** Frames still to pass before the next decision. */
  hold = 0;
  /**
   * Frames still to pass unsampled after a held one (a journey, a cut of the camera, a program built): the frames straight after
   * such a moment are its own hitches, not the load, and neither the medians nor the panic take them.
   */
  quiet = 0;
  /** Frames in a row past the panic's mark. */
  panicRun = 0;
  /** Seconds within the target since the last change, and the calm needed now (doubled by a raise a lowering soon followed). */
  calmFor = 0.5;
  calmNeed = 0.5;
  /**
   * Seconds the last raise has stood; under nought where none stands (a lowering took it back, or there was none), so only a raise that
   * held puts the calm back to its dial. (Counted on through a lowering, it did that at every edge: the calm never grew past 8 s and the
   * clouds went down and up every 8 s for as long as the load stood.)
   */
  sinceRaise = 0.5;
  /**
   * The rung's numbers, worked once a frame at the end of `dynStep` (`dynRungInto`): the most far steps the march takes (`writeWayInto`),
   * a storm layer's reach, metres (`writeReachInto`), the clouds' picture's share of the display each way, and how many times wider the
   * ladder's top draws that picture (one at the top).
   */
  farSteps = 0.5;
  stormReach = 0.5;
  trace = 0.5;
  toTop = 0.5;
  /** Counts for the console: lowerings, raises, panics, and what held the last decision back. */
  lowered = 0;
  raised = 0;
  panics = 0;
  why = 0;
  /** Frames since the clouds' card time was last asked for, and whether this frame's is (`cardEvery`; the march's span reads it). */
  cardTick = 0;
  timeCard = false;
  constructor() {
    dynReset(this);
  }
}

/** The last decision's reason, by `DynState.why`. */
export const DYN_WHY = [
  'not yet',
  'within the target',
  'down a rung',
  'up a rung',
  "panic: to the ladder's end",
  'over the target, but the main thread holds the frame',
  'over the target, but the clouds take too little of it for giving way to matter',
  "at the ladder's end and still over the target: the clouds have no more to give",
  'held (a journey, a loading screen, a program built or a cut)',
  'off',
] as const;

/** Back to the ladder's top and empty rings (a new state, or the switch turned on). Allocates nothing. */
export function dynReset(s: DynState): void {
  s.level = 0;
  s.ivN = 0;
  s.cdN = 0;
  s.ivAt = 0;
  s.cdAt = 0;
  s.hold = 0;
  s.quiet = 0;
  s.panicRun = 0;
  s.calmFor = 0;
  s.calmNeed = DYN_TUNE.calm;
  s.sinceRaise = -1;
  s.cardTick = 0;
  s.timeCard = false;
  dynRungInto(s);
}

/**
 * The rung's numbers from the march's dials as they stand and the ladder's two ends (`farLeast`, `traceLeast`): never past what the dial
 * itself asks (a dial set by hand under a rung's end is taken as it stands, no far steps among them), and at the top the dials' own to the
 * bit. The sizes between go even in ratio. Worked by `dynStep` for the frame's writers; allocates nothing.
 */
export function dynRungInto(s: DynState): void {
  const T = DYN_TUNE;
  const C = CLOUD_TUNE;
  const r = DYN_LADDER[s.level];
  s.farSteps = r.far && T.farLeast < C.farSteps ? T.farLeast : C.farSteps;
  s.stormReach = r.reach && C.reach < C.stormReach ? C.reach : C.stormReach;
  if (!(r.size > 0) || !(T.traceLeast < C.trace)) s.trace = C.trace;
  else if (r.size < 1) s.trace = C.trace * Math.pow(T.traceLeast / C.trace, r.size);
  else s.trace = T.traceLeast;
  s.toTop = C.trace / s.trace;
}

/**
 * The card time's turn (a frame the controller samples or waits out its quiet): this frame's clouds timed one frame in `cardEvery`,
 * and only where the card's clock is trusted. Allocates nothing.
 */
function cardTurn(s: DynState): void {
  const n = DYN_TUNE.cardEvery >= 1 ? DYN_TUNE.cardEvery : 1;
  s.cardTick = s.cardTick + 1 < n ? s.cardTick + 1 : 0;
  s.timeCard = DYN_CLOCK.trusted && s.cardTick === 0;
}

/** The controller's state (one a page). */
export const DYN_STATE = new DynState();

const SORT = new Float64Array(DYN_WINDOW);
/** The median of the first `n` of a ring (copied and sorted in a kept scratch). Allocates nothing. */
function medianOf(a: Float64Array, n: number): number {
  for (let i = 0; i < n; i++) {
    const v = a[i];
    let j = i - 1;
    while (j >= 0 && SORT[j] > v) {
      SORT[j + 1] = SORT[j];
      j--;
    }
    SORT[j + 1] = v;
  }
  const h = n >> 1;
  return n % 2 === 1 ? SORT[h] : 0.5 * (SORT[h - 1] + SORT[h]);
}

/**
 * A card time answered (ms; a frame's clouds, frames late), kept as what the clouds would take at the ladder's top: times how many times
 * wider the top draws their picture than the rung stood on. Their time falls about as that width does, somewhat faster in fair weather and
 * flight, hardly at all under a storm, and never faster than the picture's pixels (the split study of 13 December: at 0.72 of the width,
 * half the rays, the march kept 0.59 to 0.69 of its time in the first and 0.93 to 1.01 under a storm), so the ring holds nearly one
 * measure on every rung and `cardShare` asks nearly the same of cheap clouds that gave way as of the same clouds whole; `DYN_SPARE` is for
 * what is left of the difference. Allocates nothing.
 */
export function dynCard(s: DynState, ms: number): void {
  if (!(ms >= 0)) return;
  s.cdLast = ms * s.toTop;
  s.cd[s.cdAt] = s.cdLast;
  s.cdAt = s.cdAt + 1 < DYN_WINDOW ? s.cdAt + 1 : 0;
  if (s.cdN < DYN_WINDOW) s.cdN++;
}

/** A lowering: soon after a raise, the next calm is longer (the screen stands at its edge); either way no raise stands now. Allocates nothing. */
function raiseTaken(s: DynState): void {
  const T = DYN_TUNE;
  if (s.sinceRaise >= 0 && s.sinceRaise < s.calmNeed) s.calmNeed = s.calmNeed * 2 < T.calmMost ? s.calmNeed * 2 : T.calmMost;
  s.sinceRaise = -1;
}

/**
 * One frame of the controller (the march's `prepareReuse`, once a frame): `acting` whether the ladder reaches the march now
 * (`giveWayActs`: always but on a cut), then the rung's numbers (`dynRungInto`). Allocates nothing.
 */
export function dynStep(s: DynState, acting: boolean): void {
  const T = DYN_TUNE;
  const I = DYN_IN;
  if (!(T.on > 0.5)) {
    if (s.level !== 0 || s.ivN !== 0) dynReset(s);
    s.why = 9;
    s.timeCard = false;
  } else if (I.held || I.built || I.away || !acting || !(I.interval > 0 && I.interval <= DYN_STALL_MS)) {
    // Nothing sampled: a journey's frames, a program built or a cut of the camera say nothing of the load; nor do the frames straight
    // after (`quiet`). The windows are emptied (step 6b's check: the first decision after the quiet took up to 15 frames from before a
    // journey), and the clouds' card is not timed meanwhile. (C1.2: nor does the first frame back from a hidden page, nor a stall past
    // `DYN_STALL_MS`: read, a 30 s frame gave 30 s of calm at once.)
    s.panicRun = 0;
    s.quiet = DYN_SETTLE;
    s.ivN = 0;
    s.ivAt = 0;
    s.cdN = 0;
    s.cdAt = 0;
    s.why = 8;
    s.timeCard = false;
  } else if (s.quiet > 0) {
    s.quiet--;
    s.panicRun = 0;
    s.why = 8;
    cardTurn(s);
  } else {
    cardTurn(s);
    const iv = I.interval;
    const target = 1000 / (T.fps > 1 ? T.fps : 1);
    s.iv[s.ivAt] = iv;
    s.mn[s.ivAt] = I.main;
    s.ivAt = s.ivAt + 1 < DYN_WINDOW ? s.ivAt + 1 : 0;
    if (s.ivN < DYN_WINDOW) s.ivN++;
    const free = I.main < T.mainShare * iv;
    if (s.sinceRaise >= 0) s.sinceRaise += iv * 0.001;
    // The panic: a run of frames past twice the target, the main thread not their cause: the ladder's end at once, unless the card's newest
    // answer says the clouds take too little of them (`cardShare`'s rule). Past it by `over`'s share: on a screen whose own rate is the
    // target a frame that misses one refresh reads as twice the target give or take the clock's waver (at 120 Hz and an aim of 60, a frame
    // held to four steps does), and at the bare double half of those counted, so an ordinary miss went to the ladder's end.
    if (iv > 2 * target * (1 + T.over) && free) s.panicRun++;
    else s.panicRun = 0;
    const spared = DYN_CLOCK.trusted && s.cdN > 0 && s.cdLast < T.cardShare * (iv - target);
    if (s.panicRun >= T.panic && s.level < DYN_END && !spared) {
      s.level = DYN_END;
      s.panics++;
      s.why = 4;
      s.hold = DYN_SETTLE;
      s.calmFor = 0;
      s.panicRun = 0;
      raiseTaken(s);
    } else if (s.hold > 0) s.hold--;
    else if (s.ivN >= DYN_WINDOW) {
      s.ivMed = medianOf(s.iv, s.ivN);
      s.mnMed = medianOf(s.mn, s.ivN);
      const timed = DYN_CLOCK.trusted && s.cdN > 0;
      s.cdMed = timed ? medianOf(s.cd, s.cdN) : 0;
      const over = s.ivMed > target * (1 + T.over);
      // Whether giving way could matter: over, with the clouds a small share of what the frame stands over by, counts toward the calm.
      const line = T.cardShare * (s.ivMed - target);
      const little = timed && s.cdMed < line;
      if (over && !little) {
        s.calmFor = 0;
        if (!(s.mnMed < T.mainShare * s.ivMed)) s.why = 5;
        else if (!(s.level < DYN_END)) s.why = 7;
        else {
          s.level++;
          s.lowered++;
          s.why = 2;
          s.hold = DYN_SETTLE;
          raiseTaken(s);
        }
      } else if (over && !(s.cdMed < DYN_SPARE * line)) {
        // Little, but not by enough that a rung back up would leave it so: the rung holds.
        s.calmFor = 0;
        s.why = 6;
      } else {
        s.calmFor += iv * 0.001;
        s.why = over ? 6 : 1;
        // A raise held through a whole calm: the calm back to its dial.
        if (s.sinceRaise > s.calmNeed && s.calmNeed > T.calm) s.calmNeed = T.calm;
        if (s.calmFor >= s.calmNeed && s.level > 0) {
          s.level--;
          s.raised++;
          s.why = 3;
          s.hold = DYN_SETTLE;
          s.calmFor = 0;
          s.sinceRaise = 0;
        }
      }
    }
  }
  dynRungInto(s);
}

/** The controller in words and numbers, for `__debug.clouds()`. */
export function dynReport(): Record<string, unknown> {
  const s = DYN_STATE;
  return {
    on: DYN_TUNE.on > 0.5,
    clock: DYN_CLOCK.trusted ? "the card's (the clouds' own time beside the frame's)" : "none trusted here: the frame's interval alone, while the main thread holds well under it",
    // The rung stood on, of how many, what it has given way, and the three numbers it asks of the march.
    level: s.level,
    rungs: DYN_END,
    rung: DYN_LADDER[s.level].says,
    farSteps: s.farSteps,
    stormReachM: s.stormReach,
    picture: Number(s.trace.toFixed(3)),
    targetMs: Number((1000 / DYN_TUNE.fps).toFixed(2)),
    // (The clouds' card time as it is now, and what it would be at the ladder's top, which `cardShare` is asked of.)
    medians: { intervalMs: Number(s.ivMed.toFixed(2)), mainMs: Number(s.mnMed.toFixed(2)), cloudsCardMs: DYN_CLOCK.trusted ? Number((s.cdMed / s.toTop).toFixed(2)) : null, cloudsAtTopMs: DYN_CLOCK.trusted ? Number(s.cdMed.toFixed(2)) : null },
    // The card's answers its window holds now (one frame in `cardEvery` is timed).
    cardAnswers: s.cdN,
    last: DYN_WHY[s.why] ?? null,
    calmNeedS: Number(s.calmNeed.toFixed(2)),
    lowered: s.lowered,
    raised: s.raised,
    panics: s.panics,
    bands: { now: DYN_BANDS.on, frameMs: Number(DYN_BANDS.iv.toFixed(2)), mainMs: Number(DYN_BANDS.mn.toFixed(2)), framesBanded: DYN_BANDS.frames, fromMs: DYN_TUNE.bandFrom, trying: DYN_BANDS.trying > 0, tries: DYN_BANDS.tries, triesThatLetGo: DYN_BANDS.freed, nextTryInS: DYN_BANDS.on ? Number(Math.max(0, DYN_BANDS.wait - DYN_BANDS.since).toFixed(1)) : null, triesBelowMs: DYN_TUNE.bandSafe },
    tune: { ...DYN_TUNE },
  };
}

/** The console's and the shelf's setter: each number held to its range (`on` to 0 or 1). Answers what it set, in words. */
export function tuneDyn(o: Partial<Record<keyof typeof DYN_TUNE, number>>): string[] {
  const said: string[] = [];
  for (const k of Object.keys(o) as (keyof typeof DYN_TUNE)[]) {
    if (!(k in DYN_TUNE)) {
      said.push(`give way: no dial ${String(k)}`);
      continue;
    }
    const v = Number(o[k]);
    if (!Number.isFinite(v)) continue;
    const [lo, hi] = DYN_TUNE_RANGE[k];
    let x = v < lo ? lo : v > hi ? hi : v;
    if (k === 'on' || k === 'panic' || k === 'cardEvery' || k === 'farLeast') x = Math.round(x);
    DYN_TUNE[k] = x;
    said.push(`give way: ${k} ${x}`);
  }
  return said;
}
