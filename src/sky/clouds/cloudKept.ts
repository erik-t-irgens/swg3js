// The kept pictures of the far clouds: which are kept, where each is looked from, for which moment, when the next is made and how one gives
// way to the next. Past the border (`cloudBorder.ts`) no cloud is walked every frame: a SET of pictures of them, all the way round, is laid
// there instead, and while it stands the next is made beside it, a strip a frame. How a dot is made and read is `cloudKeptGpu.ts`; the march
// draws the strips and lays the sets.
//
//   - A set is three rings by bearing and height, one behind the other, each finer where its clouds are nearer, looked from one place at one
//     moment. A ring is kept in patches of fifteen degrees, each as high as its own clouds and storms; the sheet never grows, so a sky whose
//     clouds stand high all round is kept with fewer dots a degree, as many up and down as across.
//   - A set is right for the place and the moment it was made for and a little wrong round them: the clouds climb through their own outline,
//     and what stands nearer moves against what stands behind it. How long it may stand is its STRETCH, the shortest of what the climb, the
//     way aside and the way up allow. It is made for where the eye and the clouds' clock will be in the middle of its life.
//   - A stretch goes in making the next set and in easing it in: two thirds easing for a slow eye, so nothing is seen to change, one third
//     for a fast one, whose sets have to follow each other. The two share the clouds between them all the while (`borderRealOf`).
//   - With no whole set there, or none that fits (a new sky, a jump, another hour, a gap in which no frame was drawn), the walk draws
//     everything, as without a border. The first set takes the far sky from it in one frame, as soon as it is whole.
//
// Two seats, so two sets at most are in memory; a set keeps its seat for its life, and a seat is drawn into only while nothing is read from
// it. Pure: no three, no DOM. All of it is stepped by the run once a frame (`keptStep`) and allocates nothing.
import { BORDER_IN, BORDER_NOW } from './cloudBorder.ts';
import { CLOUD_LAYER_MAX } from './cloudLayers.ts';
import { CLOUD_SCALE } from './cloudScale.ts';
import { SHEET_LAYER } from './cloudSheets.ts';
import { STORM_TUNE } from './cloudStorm.ts';
import { STORM_LIST, STORM_LIST_FLOATS, STORM_LIST_N, STORM_WIDE } from './cloudStormTable.ts';
import { QualityStarts } from '../../ui/qualityStarts.ts';
import { START_TIER, startRowsOf, tierStart } from '../../ui/qualityTiers.ts';

const DEG = Math.PI / 180;

// ------------------------------------------------------------------------------------------------ the dials

/**
 * The far clouds' dials. `from`: where the clouds that are walked end, km along the ground; 0 is all of them walked, and nothing here is
 * made. `width`: over which last share of that distance the change runs. `dots`, `dotsFar`: dots a degree of the two near rings and of the
 * far one (never finer than the near two); the first starts from the quality, and the sheets are as large as it asks for. `life`: how long a set may stand before the clouds' own climb is two dots at 15 km, seconds. `ease`, `easeFast`: which part of a
 * stretch goes in easing the next set in, up to 60 m/s and from 120. `cap`: the most dots made in one frame. `rise`: how much of the
 * clouds' climb a standing set is moved up by (their outlines stand still while what is in them climbs, so neither nought nor all is right).
 */
export const KEPT_TUNE = { from: 0, width: 0.2, dots: tierStart('kept.dots', START_TIER), dotsFar: 17, life: 8.8, ease: 2 / 3, easeFast: 1 / 3, cap: 45000, rise: 0.4 };
export type KeptDial = keyof typeof KEPT_TUNE;
/** The one of them that starts from the quality (`qualityTiers.ts`' `kept.` row). */
export const KEPT_STARTS = new QualityStarts(KEPT_TUNE, startRowsOf('kept'));
/** (Twenty-four dots a degree is a sheet of 7,152 by 1,746, two of them 400 MB; no card need hold one wider than 8,192.) */
export const KEPT_RANGE: Readonly<Record<KeptDial, readonly [number, number, number]>> = Object.freeze({
  from: [0, 40, 1],
  width: [0.05, 0.6, 0.01],
  dots: [6, 24, 1],
  dotsFar: [4, 24, 1],
  life: [2, 30, 0.1],
  ease: [0.1, 0.9, 0.01],
  easeFast: [0.1, 0.9, 0.01],
  cap: [5000, 200000, 1000],
  rise: [0, 1, 0.05],
});
/** What is shown past the border, for looking at: the pictures, the walk all the way out, or nothing. The pictures are kept up whichever it is, so a change of it shows at once. */
export const KEPT_SHOWS = ['pictures', 'real', 'nothing'] as const;
/** [0] which of `KEPT_SHOWS`; [1] one while the set that stands is held and no next one is begun; [2] how strongly each ring and each set is given a colour of its own (0 none). */
export const KEPT_VIEW = Float64Array.of(0, 0, 0);

/** The dials set, words for anything refused. (`show`, `hold` and `tint` are the view's.) */
export function tuneKept(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (k === 'show') {
      const i = KEPT_SHOWS.indexOf(v as never);
      if (i < 0) said.push(`kept.show: one of ${KEPT_SHOWS.join(', ')}`);
      else KEPT_VIEW[0] = i;
    } else if (k === 'hold') KEPT_VIEW[1] = v === true || v === 'on' || v === 1 ? 1 : 0;
    else if (k === 'tint') KEPT_VIEW[2] = Math.min(1, Math.max(0, Number(v === true ? 0.35 : v) || 0));
    else if (k in KEPT_TUNE) {
      const n = Number(v);
      const [lo, hi] = KEPT_RANGE[k as KeptDial];
      if (!Number.isFinite(n)) said.push(`kept.${k}: a number from ${lo} to ${hi}`);
      else {
        KEPT_TUNE[k as KeptDial] = Math.min(hi, Math.max(lo, n));
        KEPT_STARTS.hold(k);
        if (n < lo || n > hi) said.push(`kept.${k} held to ${lo} to ${hi}`);
      }
    } else said.push(`kept.${k}: no such dial (${[...Object.keys(KEPT_TUNE), 'show', 'hold', 'tint'].join(', ')})`);
  }
  return said;
}

// ------------------------------------------------------------------------------------------------ the sheet

/** The rings of a set, one behind the other. */
export const KEPT_RINGS = 3;
/** Each ring's first distance as a share of the border's own (15, 18.45 and 24.45 km at 15); the last runs on to `KEPT_FAR`. The first begins where the change does. */
const CUTS = Float64Array.of(1, 1.23, 1.63);
/** How far the pictures reach, metres along the ground: as far as storms are drawn. */
export const KEPT_FAR = 80000;
/** The step of each ring's walk, metres, and whether it grows with the distance: 40 m is the coarsest at which the mean of a dot over its cloud's edge does not move. */
const RING_STEP = Float64Array.of(40, 40, 90);
const RING_GROW = Float64Array.of(0, 0, 1);
/** Where along the ground each ring's first read guesses its cloud, a share of the border's distance. */
const RING_GUESS = Float64Array.of(0.967, 1.413, 2.4);
/** A ring is kept in patches, fifteen degrees of it each, twenty-four round it: each as high as the clouds of its own fifteen degrees, so a storm that stands tall costs its own patches the height and no other. */
export const KEPT_SECTORS = 24;
const SECTOR = (2 * Math.PI) / KEPT_SECTORS;
/** Every patch of a set, ring by ring, each round from the south. */
const PATCHES = KEPT_RINGS * KEPT_SECTORS;
/** As much is kept clear over every top, radians (a storm's climbs while its set stands). */
const TOP_CLEAR = 0.5 * DEG;
/**
 * The sheet is laid out so that every patch of a sky whose clouds stand up to 10 km (eighty-eight degrees of them in the three rings together, on a border of 15 km) fits at this
 * share of the dots asked for, the three rings of a direction one above another; a lower sky has all it asks for. (Such a sky has to have its room: rows farther apart than the
 * columns show as blocks in the shreds of cloud 40 km off.)
 */
const SHEET_SHARE = 14 / 17;
const SHEET_DEGREES = 88;

/** The sheet as the dials lay it: [0] wide, [1] high, [2] the dots it holds. */
export const KEPT_SHEET = new Float64Array(3);
/** The dots a degree it was laid for, and whether it still is what the dials ask for. */
export const KEPT_SHEET_FOR = Float64Array.of(0);
export const keptSheetFits = (): boolean => KEPT_SHEET_FOR[0] === Math.round(KEPT_TUNE.dots);
/** The sheet laid for the dials as they stand (not a frame's work): whether it is another than it was. */
export function keptSheetLay(): boolean {
  if (keptSheetFits()) return false;
  const near = Math.round(KEPT_TUNE.dots);
  KEPT_SHEET_FOR[0] = near;
  const S = KEPT_SHEET;
  S[0] = KEPT_SECTORS * (Math.round(15 * near * SHEET_SHARE) + 2);
  S[1] = Math.ceil(SHEET_DEGREES * near * SHEET_SHARE) + 3 * KEPT_RINGS;
  S[2] = S[0] * S[1];
  return true;
}
keptSheetLay();

// ------------------------------------------------------------------------------------------------ the frame's inputs

/** What the run hands over each frame, written lane by lane (`IN_*`). */
export const KEPT_IN = new Float64Array(24);
/** Seconds: the clouds' clock and the real one. */
export const IN_TAU = 0;
export const IN_NOW = 1;
/** The camera, world. */
export const IN_X = 2;
export const IN_Y = 3;
export const IN_Z = 4;
/** The day's time, a share of a day. */
export const IN_DAY = 5;
/** Whether there is any cloud to keep: a stack with a layer drawn, a sky that is no space zone's. */
export const IN_ANY = 6;
/** The lowest foot and the highest top of the layers but for their storms, world y. */
export const IN_FOOT = 7;
export const IN_TOP = 8;
/** The low layer's whole drift (x, z) and its speed, metres a second of the clouds' clock; then the middle layer's. */
export const IN_LOW = 9;
export const IN_MID = 13;
/** The highest the storm layers' own cloud stands (their ring of heaps, their broad base), world y; under the foot where there is none. */
export const IN_HEAPS = 17;
/** A number that changes with the sky's own make (its layers, the world, a dial that lays them again). */
export const IN_VERSION = 18;
/** Which layer counts as the middle one. */
export const IN_MIDDLE = 19;
/** How far the walk's warp may move a cloud from its place in the map, metres. */
export const IN_WARP = 20;
/**
 * The storms' layers as the run hands them over, four numbers a layer: its base (world y); how far its clouds stand downwind of their place in the map for every metre over that
 * base, x and z (the walk's lean, and the storm list has a storm's place in the map); and the highest any of its storms stands, their anvils' lids too (the list has the ceiling
 * those lie over, and the foot of them once they linger), world y.
 */
export const KEPT_DECKS = new Float64Array(CLOUD_LAYER_MAX * 4);

/** What the march's pass says: [0] one while the pictures can be drawn and laid (their programs, their sheets, the light they are lit by); [1] how many strips it has drawn in all. */
export const KEPT_SAYS = Float64Array.of(0, 0);

// ------------------------------------------------------------------------------------------------ the sets

export const KEPT_SEATS = 2;
const SEAT = 40;
const S_X = 0; // The place it is looked from, world.
const S_Y = 1;
const S_Z = 2;
const S_TAU = 3; // The moment it is made for, and both layers' drift then.
const S_LX = 4;
const S_LZ = 5;
const S_MX = 6;
const S_MZ = 7;
const S_SHARE = 8; // Its share of the far sky.
const S_WHOLE = 9;
const S_BEGUN = 10; // The real second it was begun at.
const S_DAY = 11;
const S_DOTS = 12; // The dots it takes and how many are made.
const S_MADE = 13;
const S_REGION = 14; // Its region (a patch) being drawn, and the next column in it.
const S_COLUMN = 15;
const S_COUNT = 16; // Which set it is, counted from the first.
const S_SHARP = 17; // The dots a degree its patches could be given, and how many of them reach over their ring's own clouds for a storm.
const S_TALL = 18;
const S_STRIPS = 19; // How many strips it is drawn in.
const S_LEAD = 20; // How many seconds of the eye's way past its beginning its place is, and past the moment it is whole.
const S_AFTER = 21;
/** The two seats' sets. */
const SEATS = new Float64Array(KEPT_SEATS * SEAT);

/** A set's regions, its patches, in the order they are drawn, ring by ring. By region: the first column and row of the sheet, columns, rows (its guards in all four), the angles at its left and its top edge, the radians between two dots, and the ring it belongs to. */
const REGION = 8;
const REGIONS = new Float64Array(KEPT_SEATS * PATCHES * REGION);

/**
 * What the laying reads, four numbers a row, `KEPT_LAY_ROWS` rows a seat and three for both:
 *   row 0: the eye from the set's place (metres, its clouds' drift and climb taken off it) and its share;
 *   row 1: how far the middle layer has blown from the low one since the set's moment (x, z), how far the low one has climbed (metres), and a colour's strength;
 *   rows 2 to 4, by ring: how far the middle layer stood off its place against the low one as the ring's first and last strips were drawn, x, z, x, z;
 *   then a row a patch, by ring and sector: where its dots begin (the column and 8,192 times the row), the radians between two dots, the angle at its top, and its rows.
 * The three last rows are by ring, metres along the ground: where its first read guesses the cloud, and where it looks next and last should that be open sky, near the ring's nearer end and near its farther one.
 */
const LAY_LAG = 2;
export const KEPT_LAY_PATCHES = LAY_LAG + KEPT_RINGS;
export const KEPT_LAY_ROWS = KEPT_LAY_PATCHES + PATCHES;
export const KEPT_LAY_BOTH = KEPT_SEATS * KEPT_LAY_ROWS;
export const KEPT_LAY = new Float64Array((KEPT_LAY_BOTH + KEPT_RINGS) * 4);
/** [0] one while a set is laid this frame, [1] how many times the rows past each seat's first two have changed (the pass copies them only then). */
export const KEPT_LAID = Float64Array.of(0, 0);

/**
 * The strip asked for this frame: [0] one while one is asked; [1] its seat; [2] one where it is its set's first (the exposure it is all kept by is then taken); [3] and
 * [4] its first column and row in the sheet, [5] columns, [6] rows; [7] the angle at its left and [8] at its top edge, [9] radians between two dots, [10] its ring;
 * [11] to [13] the place it is looked from, metres from the camera; [14] and [15] from and to which distance along the ground, [16] its step, [17] whether that
 * grows; [18] and [19] over which distance it takes the clouds from the walk; [20] the middle layer; [21] how far ahead of now its moment is, the clouds' seconds.
 */
export const KEPT_PIECE = new Float64Array(22);

// ------------------------------------------------------------------------------------------------ the frame

const NONE = 0; // No set: the walk draws everything.
const MAKING = 1; // The next is made, while the last stands alone (or none does).
const EASING = 2; // The next comes in as the last goes.
const ALONE = 3; // One stands and the next is not due (nothing moves, or it is held).
/** The state between frames: `N_*`. */
const NOW = new Float64Array(32);
const N_PHASE = 0;
const N_SEAT = 1; // The seat of the set being made or eased in, or the one that stands alone.
const N_NOW = 2; // The last frame's clock, camera, day and sky.
const N_X = 3;
const N_Y = 4;
const N_Z = 5;
const N_DAY = 6;
const N_VERSION = 7;
const N_VX = 8; // The eye's speed, eased over a quarter of a second, and the clouds' clock's.
const N_VY = 9;
const N_VZ = 10;
const N_RATE = 11;
const N_TAU = 12;
const N_MAKE = 13; // How long the making takes, how long the easing, and how far the easing has come.
const N_EASE = 14;
const N_EASED = 15;
const N_FROM = 16; // The border the sets were made for.
const N_WIDTH = 17;
const N_LET = 18; // Why the sets were last let go of, and how many times they were.
const N_LETS = 19;
const N_SETS = 20; // How many sets were begun in all, how many put aside half made.
const N_ASIDE = 21;
const N_STRETCH = 22;
const N_FRAME = 23; // A frame's seconds, eased (what the cap allows a second).
const N_STARTED = 24;
const N_WAIT = 25; // Seconds yet till a set may be begun (`keptStormJumped`).
export const KEPT_LET_WORDS = ['', 'no cloud', 'all of them walked', 'another sky', 'the eye went too far', 'the hour jumped', "the clouds' clock runs too fast", 'the sheet was laid again', 'the pictures cannot be drawn', 'a storm was put there or taken away', "the clouds' clock went on without it"];

/** The sets let go of: the walk draws everything from this frame on. (The reason as a whole number: `KEPT_LET_WORDS`.) */
function letGo(why: number): void {
  if (NOW[N_PHASE] !== NONE) {
    NOW[N_LET] = why;
    NOW[N_LETS] += 1;
  }
  NOW[N_PHASE] = NONE;
  for (let s = 0; s < KEPT_SEATS; s++) {
    SEATS[s * SEAT + S_SHARE] = 0;
    SEATS[s * SEAT + S_WHOLE] = 0;
  }
}
/** The same asked from outside a frame: the sheets are gone, or were never made. */
export function keptLetGo(why: number): void {
  letGo(why);
  KEPT_PIECE[0] = 0;
  KEPT_LAID[0] = 0;
  BORDER_IN[4] = 0;
  BORDER_IN[7] = 0;
}
/**
 * A whole storm there from one frame to the next, or gone (one stood by hand; the weather's own grow): the sets have it not, and would for their whole life end it at the
 * border. They are let go of, and the next is begun `light` seconds on, once the light kept for the clouds has been over it: a set is lit once, and in a sky that stands
 * still it would keep the light of before for good.
 */
export function keptStormJumped(light: number): void {
  keptLetGo(9);
  NOW[N_WAIT] = light;
}

/**
 * The frame's stretch, into `NOW`: the shortest of what the clouds' climb allows (`life` seconds at 15 km, longer as the border is farther),
 * the way aside (1,000 m at 15 km, 3.8 degrees) and the way up (half that), and thirty seconds, past which a new set is seen to breathe; and
 * how it is parted into making and easing.
 */
function stretchKept(): void {
  const N = NOW;
  const T = KEPT_TUNE;
  const by = N[N_FROM] / 15000;
  const flat = Math.sqrt(N[N_VX] * N[N_VX] + N[N_VZ] * N[N_VZ]);
  const up = Math.abs(N[N_VY]);
  const all = Math.sqrt(flat * flat + up * up);
  let life = 30.5 - 0.5;
  if (N[N_RATE] > 1e-4) life = Math.min(life, (T.life * by) / N[N_RATE]);
  if (flat > 1e-3) life = Math.min(life, (1000 * by) / flat);
  if (up > 1e-3) life = Math.min(life, (500 * by) / up);
  const fast = Math.min(1, Math.max(0, (all - 60) / 60));
  const share = T.ease + (T.easeFast - T.ease) * fast;
  N[N_STRETCH] = life;
  N[N_EASE] = life * share;
  N[N_MAKE] = life * (1 - share);
}

/** The plan being worked: by ring, the angles its own clouds stand between; by patch, how high it has to reach; and by column of patches in the sheet, where it begins, how wide it is and how far down it is taken. */
const PLAN_FOOT = new Float64Array(KEPT_RINGS);
const PLAN_TOP = new Float64Array(KEPT_RINGS);
const PLAN_HIGH = new Float64Array(PATCHES);
const PLAN_AT = new Float64Array(PATCHES);
const PLAN_WIDE = new Float64Array(PATCHES);
const PLAN_DOWN = new Float64Array(PATCHES);
/** And where each ring begins and ends, metres along the ground from the set's place. */
const PLAN_FROM = new Float64Array(KEPT_RINGS);
const PLAN_TO = new Float64Array(KEPT_RINGS);
const CIRCLE = new Float64Array(6);
/**
 * One circle of storm (`CIRCLE`: its middle from the set's place, x and z, how far round, its top over the eye; then two numbers of the working) onto the patches: how high each
 * ring's have to reach.
 */
function circleOnto(): void {
  const C = CIRCLE;
  const d = Math.sqrt(C[0] * C[0] + C[1] * C[1]);
  const at = Math.atan2(C[0], C[1]) + Math.PI;
  C[4] = Math.PI;
  if (C[2] < d) C[4] = Math.asin(C[2] / d);
  // (The first patch it touches and the last, once round at the most; it begins less than half a round behind the first one there is.)
  const a = Math.floor((at - C[4]) / SECTOR) | 0;
  let b = Math.floor((at + C[4]) / SECTOR) | 0;
  if (b > a + KEPT_SECTORS - 1) b = a + KEPT_SECTORS - 1;
  for (let r = 0; r < KEPT_RINGS; r++) {
    if (d - C[2] > PLAN_TO[r] || d + C[2] < PLAN_FROM[r]) continue;
    C[5] = PLAN_FROM[r];
    if (d - C[2] > C[5]) C[5] = d - C[2];
    C[5] = Math.atan2(C[3], C[5]) + TOP_CLEAR;
    if (C[5] <= PLAN_TOP[r]) continue;
    for (let k = a; k <= b; k++) {
      const o = r * KEPT_SECTORS + ((k + 2 * KEPT_SECTORS) % KEPT_SECTORS);
      if (C[5] > PLAN_HIGH[o]) PLAN_HIGH[o] = C[5];
    }
  }
}
/** How many strips a patch of so many columns and rows is drawn in: as few as the most dots a frame allow, all but alike. */
const stripsOf = (cols: number, rows: number): number => Math.ceil(cols / Math.max(1, Math.floor(KEPT_TUNE.cap / rows)));
/** The patches by their height, the tallest first. */
const PLAN_ORDER = new Float64Array(PATCHES);
function orderPatches(): void {
  for (let n = 0; n < PATCHES; n++) {
    const high = PLAN_HIGH[n] - PLAN_FOOT[Math.floor(n / KEPT_SECTORS)];
    let i = n;
    for (; i > 0; i--) {
      const k = PLAN_ORDER[i - 1];
      if (PLAN_HIGH[k] - PLAN_FOOT[Math.floor(k / KEPT_SECTORS)] >= high) break;
      PLAN_ORDER[i] = k;
    }
    PLAN_ORDER[i] = n;
  }
}
/**
 * The patches of the set in seat `s` laid into the sheet at `wide` dots a patch (the far ring's own, where it is asked for fewer), into its regions and the laying's rows: whether
 * all of them stand there. Each goes into the first column with room under those before it: direction by direction with its three rings together (`tallest` false), which wastes
 * nothing where the clouds stand high all round, since the sheet is as high as those three are; or the tallest first, which wastes least where a few storms stand over the rest.
 */
function layPatches(s: number, wide: number, tallest: boolean): boolean {
  const S = KEPT_SHEET;
  const L = KEPT_LAY;
  let columns = 0;
  let taken = 0;
  let dots = 0;
  let strips = 0;
  let tall = 0;
  for (let n = 0; n < PATCHES; n++) {
    const k = tallest ? PLAN_ORDER[n] : (n % KEPT_RINGS) * KEPT_SECTORS + Math.floor(n / KEPT_RINGS);
    const r = Math.floor(k / KEPT_SECTORS);
    const cols = r === KEPT_RINGS - 1 ? Math.min(wide, 15 * Math.round(KEPT_TUNE.dotsFar)) : wide;
    const a = SECTOR / cols;
    // (Every patch of a ring has its rows at the same heights, so nothing shows where two meet: one that reaches higher has whole rows more.)
    const own = Math.max(2, Math.ceil((PLAN_TOP[r] - PLAN_FOOT[r]) / a));
    const more = Math.ceil(Math.max(0, PLAN_HIGH[k] - PLAN_TOP[r]) / a);
    const rows = own + more;
    if (more > 0) tall++;
    const w = cols + 2;
    let c = 0;
    while (c < columns && (PLAN_WIDE[c] !== w || PLAN_DOWN[c] + rows + 2 > S[1])) c++;
    if (c >= columns) {
      if (taken + w > S[0] || rows + 2 > S[1]) return false;
      PLAN_AT[c] = taken;
      PLAN_WIDE[c] = w;
      PLAN_DOWN[c] = 0;
      taken += w;
      columns++;
    }
    const x = PLAN_AT[c];
    const y = PLAN_DOWN[c];
    PLAN_DOWN[c] += rows + 2;
    const top = PLAN_TOP[r] + more * a;
    const g = (s * PATCHES + k) * REGION;
    REGIONS[g] = x;
    REGIONS[g + 1] = y;
    REGIONS[g + 2] = w;
    REGIONS[g + 3] = rows + 2;
    REGIONS[g + 4] = -Math.PI + (k - r * KEPT_SECTORS) * SECTOR - a;
    REGIONS[g + 5] = top + a;
    REGIONS[g + 6] = a;
    REGIONS[g + 7] = r;
    const q = (s * KEPT_LAY_ROWS + KEPT_LAY_PATCHES + k) * 4;
    L[q] = x + 1 + 8192 * (y + 1);
    L[q + 1] = a;
    L[q + 2] = top;
    L[q + 3] = rows;
    dots += w * (rows + 2);
    strips += stripsOf(w, rows + 2);
  }
  const seat = s * SEAT;
  SEATS[seat + S_DOTS] = dots;
  SEATS[seat + S_STRIPS] = strips;
  SEATS[seat + S_SHARP] = wide / 15;
  SEATS[seat + S_TALL] = tall;
  return true;
}
/** The plan of the set in seat `s`, from the eye's height at its place: how high each patch has to reach, then as many dots a degree as are asked for or as the sheet has room for. */
function planKept(s: number): void {
  const N = NOW;
  const I = KEPT_IN;
  const A = SEATS;
  const L = KEPT_LAY;
  const seat = s * SEAT;
  const eye = A[seat + S_Y];
  for (let r = 0; r < KEPT_RINGS; r++) {
    PLAN_FROM[r] = N[N_FROM] * CUTS[r];
    if (r === 0) PLAN_FROM[r] = N[N_FROM] * (1 - N[N_WIDTH]);
    PLAN_TO[r] = KEPT_FAR;
    if (r < KEPT_RINGS - 1) PLAN_TO[r] = N[N_FROM] * CUTS[r + 1];
    const from = PLAN_FROM[r];
    const to = PLAN_TO[r];
    const foot = I[IN_FOOT] - eye;
    const top = I[IN_TOP] - eye;
    PLAN_FOOT[r] = Math.min(Math.atan2(foot, from), Math.atan2(foot, to)) - TOP_CLEAR;
    PLAN_TOP[r] = Math.max(Math.atan2(top, from), Math.atan2(top, to)) + TOP_CLEAR;
    for (let k = 0; k < KEPT_SECTORS; k++) PLAN_HIGH[r * KEPT_SECTORS + k] = PLAN_TOP[r];
    for (let k = 0; k < 4; k++) L[(s * KEPT_LAY_ROWS + LAY_LAG + r) * 4 + k] = 0;
  }
  // The storms that stand over them: their list is the last frame's, from the camera as it stood then.
  const px = N[N_X] - (A[seat + S_X] + I[IN_LOW] - A[seat + S_LX]);
  const pz = N[N_Z] - (A[seat + S_Z] + I[IN_LOW + 1] - A[seat + S_LZ]);
  const wide = 1000 * CLOUD_SCALE[0] * STORM_TUNE.width;
  const warp = I[IN_WARP];
  for (let i = 0; i < STORM_LIST_N[0]; i++) {
    const o = i * STORM_LIST_FLOATS;
    const deck = (STORM_LIST[o] | 0) * 4;
    const x = STORM_LIST[o + 1] + px;
    const z = STORM_LIST[o + 2] + pz;
    const base = KEPT_DECKS[deck];
    // How far downwind of its place in the map a metre of height lays it.
    const lx = KEPT_DECKS[deck + 1];
    const lz = KEPT_DECKS[deck + 2];
    const leans = Math.sqrt(lx * lx + lz * lz);
    // (Where its layer's cloud is cut off at the latest, whatever of the storm it is.)
    const lid = Math.max(STORM_LIST[o + 6], KEPT_DECKS[deck + 3]);
    let high = 0.5 - 0.5;
    // While its core lives, its ring of heaps, as high as the layer's own cloud whatever the storm's age, and its broad base, a share of its own height.
    if (STORM_LIST[o + 4] < 3.5) {
      high = Math.max(0, Math.min(I[IN_HEAPS], lid) - base);
      high = Math.max(high, STORM_TUNE.baseHeight * (STORM_LIST[o + 6] - base));
      CIRCLE[0] = x + 0.5 * lx * high;
      CIRCLE[1] = z + 0.5 * lz * high;
      CIRCLE[2] = Math.max(STORM_WIDE[0], STORM_WIDE[1]) + warp + 0.5 * leans * high;
      CIRCLE[3] = base + high - eye;
      circleOnto();
    }
    // Its tower, foot, middle and head, each a quarter of its height up and down.
    const spread = STORM_LIST[o + 7] > 0;
    const top = spread ? lid : STORM_LIST[o + 6];
    high = Math.max(0, top - base);
    CIRCLE[2] = 0.5 * wide + warp + 0.25 * leans * high;
    for (let k = 0; k < 3; k++) {
      CIRCLE[0] = x + 0.5 * k * lx * high;
      CIRCLE[1] = z + 0.5 * k * lz * high;
      CIRCLE[3] = top - Math.max(0, 0.75 - 0.5 * k) * high - eye;
      circleOnto();
    }
    if (!spread) continue;
    // Its anvil from its upwind end to its downwind one, in circles as wide as it is, as far downwind as the upper third of the storm stands.
    const half = STORM_LIST[o + 7];
    const back = Math.max(0, STORM_LIST[o + 9] - half);
    const on = Math.max(0, STORM_LIST[o + 8] - half);
    const parts = Math.min(12, Math.ceil((2 * (back + on)) / half));
    CIRCLE[2] = half + warp + 0.17 * leans * high;
    CIRCLE[3] = top - eye;
    for (let k = 0; k <= parts; k++) {
      const t = parts > 0 ? ((back + on) * k) / parts - back : 0;
      CIRCLE[0] = x + 0.83 * lx * high + STORM_LIST[o + 10] * t;
      CIRCLE[1] = z + 0.83 * lz * high + STORM_LIST[o + 11] * t;
      circleOnto();
    }
  }
  // As many dots a degree as are asked for, or the most at which all of it stands in the sheet: tried from what its room would hold with none of it wasted.
  let high = 0.5 - 0.5;
  for (let k = 0; k < PATCHES; k++) high += PLAN_HIGH[k] - PLAN_FOOT[Math.floor(k / KEPT_SECTORS)];
  let dots = Math.min(15 * KEPT_SHEET_FOR[0], Math.ceil(Math.sqrt((KEPT_SHEET[2] * SECTOR) / high)));
  orderPatches();
  while (dots > 15 && !layPatches(s, dots, false) && !layPatches(s, dots, true)) dots -= 3;
  for (let r = 0; r < KEPT_RINGS; r++) {
    const o = (KEPT_LAY_BOTH + r) * 4;
    const to = PLAN_TO[r];
    const from = PLAN_FROM[r];
    L[o] = Math.min(to - 0.1 * (to - from), N[N_FROM] * RING_GUESS[r]);
    L[o + 1] = from + 0.12 * (to - from);
    L[o + 2] = from + 0.8 * (to - from);
    L[o + 3] = 0;
  }
  KEPT_LAID[1] += 1;
}

/** Whether the set in seat `s` is wrong enough to be put aside for, into `OFF[0]`: how far the eye will be from its place in the middle of its life, as a share of what a set may be wrong by, aside or up. */
const OFF = Float64Array.of(0, 0);
function offKept(s: number, ahead: boolean): void {
  const N = NOW;
  const I = KEPT_IN;
  const seat = s * SEAT;
  const by = N[N_FROM] / 15000;
  let on = 0.5 - 0.5;
  if (ahead) on = Math.max(SEATS[seat + S_AFTER], SEATS[seat + S_LEAD] - (I[IN_NOW] - SEATS[seat + S_BEGUN]));
  const x = I[IN_X] + N[N_VX] * on - SEATS[seat + S_X];
  const y = I[IN_Y] + N[N_VY] * on - SEATS[seat + S_Y];
  const z = I[IN_Z] + N[N_VZ] * on - SEATS[seat + S_Z];
  OFF[0] = Math.max(Math.sqrt(x * x + z * z) / (1000 * by), Math.abs(y) / (500 * by));
}

/** The next strip of the set being made, into `KEPT_PIECE`, once the time gone asks for it: never more dots than the most a frame, all of one patch. */
function pieceKept(): void {
  const N = NOW;
  const I = KEPT_IN;
  const P = KEPT_PIECE;
  const s = N[N_SEAT] | 0;
  const seat = s * SEAT;
  const gone = I[IN_NOW] - SEATS[seat + S_BEGUN] + N[N_FRAME];
  const due = SEATS[seat + S_DOTS] * Math.min(1, gone / Math.max(N[N_MAKE], 1e-3)) - SEATS[seat + S_MADE];
  const g = (s * PATCHES + (SEATS[seat + S_REGION] | 0)) * REGION;
  const rows = REGIONS[g + 3];
  const col = SEATS[seat + S_COLUMN];
  const cols = Math.min(REGIONS[g + 2] - col, Math.ceil(REGIONS[g + 2] / stripsOf(REGIONS[g + 2], rows)));
  // (A strip takes the card as long as its longest walk does, however few dots stand beside that one, so a patch is drawn in as few as may be, and each waits until all of it
  // is due.)
  if (due < cols * rows && gone < N[N_MAKE]) return;
  const r = REGIONS[g + 7] | 0;
  P[0] = 1;
  P[1] = s;
  P[2] = SEATS[seat + S_MADE] > 0 ? 0 : 1;
  P[3] = REGIONS[g] + col;
  P[4] = REGIONS[g + 1];
  P[5] = cols;
  P[6] = rows;
  P[7] = REGIONS[g + 4] + col * REGIONS[g + 6];
  P[8] = REGIONS[g + 5];
  P[9] = REGIONS[g + 6];
  P[10] = r;
  // The place it is looked from goes with the low layer's wind, so all its strips are of the clouds as they will stand at the set's moment.
  P[11] = SEATS[seat + S_X] + (I[IN_LOW] - SEATS[seat + S_LX]) - I[IN_X];
  P[12] = SEATS[seat + S_Y] - I[IN_Y];
  P[13] = SEATS[seat + S_Z] + (I[IN_LOW + 1] - SEATS[seat + S_LZ]) - I[IN_Z];
  P[14] = PLAN_FROM[r];
  P[15] = PLAN_TO[r];
  P[16] = RING_STEP[r];
  P[17] = RING_GROW[r];
  P[18] = -2;
  P[19] = -1;
  if (r === 0) {
    P[18] = PLAN_FROM[0];
    P[19] = N[N_FROM];
  }
  P[20] = I[IN_MIDDLE];
  P[21] = SEATS[seat + S_TAU] - I[IN_TAU];
}

/** The pass has drawn the strip that was asked for. */
export function keptPieceDrawn(): void {
  const P = KEPT_PIECE;
  if (P[0] < 0.5) return;
  P[0] = 0;
  KEPT_SAYS[1] += 1;
  const N = NOW;
  const I = KEPT_IN;
  const s = P[1] | 0;
  const seat = s * SEAT;
  const A = SEATS;
  // How far the middle layer stood off its place against the low one, at the ring's first strip and at its last.
  const q = (s * KEPT_LAY_ROWS + LAY_LAG + (P[10] | 0)) * 4;
  const x = I[IN_MID] - A[seat + S_MX] - (I[IN_LOW] - A[seat + S_LX]);
  const z = I[IN_MID + 1] - A[seat + S_MZ] - (I[IN_LOW + 1] - A[seat + S_LZ]);
  if (A[seat + S_COLUMN] < 0.5 && (A[seat + S_REGION] | 0) === (P[10] | 0) * KEPT_SECTORS) {
    KEPT_LAY[q] = x;
    KEPT_LAY[q + 1] = z;
  }
  KEPT_LAY[q + 2] = x;
  KEPT_LAY[q + 3] = z;
  A[seat + S_MADE] += P[5] * P[6];
  A[seat + S_COLUMN] += P[5];
  const g = (s * PATCHES + (A[seat + S_REGION] | 0)) * REGION;
  if (A[seat + S_COLUMN] >= REGIONS[g + 2]) {
    A[seat + S_COLUMN] = 0;
    A[seat + S_REGION] += 1;
    if (A[seat + S_REGION] >= PATCHES) {
      A[seat + S_WHOLE] = 1;
      KEPT_LAID[1] += 1;
      N[N_EASED] = 0;
    }
  }
}

/**
 * The frame: the eye's speed, whether the sets still stand for this sky, what is made, how far a change of sets has come; then the border's
 * two places and shares (`BORDER_IN`, so before `borderStep`), the strip asked for and what the laying reads. Allocates nothing.
 */
export function keptStep(): void {
  const N = NOW;
  const I = KEPT_IN;
  const A = SEATS;
  const T = KEPT_TUNE;
  const B = BORDER_IN;
  const from = T.from * 1000;
  B[0] = from;
  B[1] = T.width;
  KEPT_PIECE[0] = 0;
  KEPT_LAID[0] = 0;
  // The clock, and how fast the eye goes.
  let dt = I[IN_NOW] - N[N_NOW];
  const mx = I[IN_X] - N[N_X];
  const my = I[IN_Y] - N[N_Y];
  const mz = I[IN_Z] - N[N_Z];
  const moved = Math.sqrt(mx * mx + my * my + mz * mz);
  // (Farther in one frame than anything flies: the eye was put there, and has no speed.)
  const put = !(dt >= 0) || moved > 100 + 1500 * dt || N[N_STARTED] < 0.5;
  if (!(dt > 0)) dt = 0;
  // Whether the clouds' clock went on in one frame by more than half of what a set stands for: no frame was drawn for a while (a tab put behind, a menu that holds the game), or
  // it was put forward. Every set, the one in the making too, is of the sky before; and it is no speed of the clock's.
  const leapt = N[N_STARTED] > 0.5 && Math.abs(I[IN_TAU] - N[N_TAU]) > (0.5 * T.life * from) / 15000;
  if (dt > 0 && dt < 0.25) N[N_FRAME] += (dt - N[N_FRAME]) * 0.05;
  if (!(N[N_FRAME] > 0.002)) N[N_FRAME] = 0.0165;
  if (put) {
    N[N_VX] = 0;
    N[N_VY] = 0;
    N[N_VZ] = 0;
    N[N_RATE] = 1;
  } else if (dt > 0) {
    const k = 1 - Math.exp(-dt / 0.25);
    N[N_VX] += (mx / dt - N[N_VX]) * k;
    N[N_VY] += (my / dt - N[N_VY]) * k;
    N[N_VZ] += (mz / dt - N[N_VZ]) * k;
    if (!leapt) N[N_RATE] += ((I[IN_TAU] - N[N_TAU]) / dt - N[N_RATE]) * k;
  }
  // (A number eased toward nought never comes there: under this it stands.)
  if (Math.abs(N[N_VX]) + Math.abs(N[N_VY]) + Math.abs(N[N_VZ]) < 0.01) {
    N[N_VX] = 0;
    N[N_VY] = 0;
    N[N_VZ] = 0;
  }
  if (!(N[N_RATE] > 1e-4)) N[N_RATE] = 0;
  const day = I[IN_DAY] - N[N_DAY];
  const hour = Math.abs(day - Math.round(day));
  // Whether the sets still stand for this sky.
  if (!(from > 0)) letGo(2);
  else if (I[IN_ANY] < 0.5) letGo(1);
  else if (KEPT_SAYS[0] < 0.5) letGo(8);
  else if (I[IN_VERSION] !== N[N_VERSION] || N[N_FROM] !== from || N[N_WIDTH] !== T.width) letGo(3);
  else if (leapt && KEPT_VIEW[1] < 0.5) letGo(10);
  else if (hour > 0.0007 + 0.001 * dt) letGo(5);
  else if (T.life * (from / 15000) < N[N_RATE]) letGo(6);
  N[N_FROM] = from;
  N[N_WIDTH] = T.width;
  N[N_VERSION] = I[IN_VERSION];
  if (N[N_WAIT] > 0) N[N_WAIT] = Math.max(0, N[N_WAIT] - dt);
  const can = from > 0 && I[IN_ANY] > 0.5 && KEPT_SAYS[0] > 0.5 && T.life * (from / 15000) >= N[N_RATE] && !(N[N_WAIT] > 0);
  if (can) {
    const s = N[N_SEAT] | 0;
    // The least a set takes to make, seconds: a strip a frame, as many as the last set's, or a guess of a whole sheet's before there was one.
    let had = Math.max(A[S_STRIPS], A[SEAT + S_STRIPS]);
    if (!(had > 0)) had = (1.25 * KEPT_SHEET[2]) / T.cap;
    const least = had * N[N_FRAME];
    if (N[N_PHASE] !== NONE) {
      // The set that is seen, or will be: far from where it was made for, it is worse than the walk's price.
      const seen = N[N_PHASE] === MAKING && A[(1 - s) * SEAT + S_WHOLE] > 0.5 ? 1 - s : s;
      offKept(seen, false);
      if (OFF[0] > 3 || (put && OFF[0] > 1)) letGo(4);
    }
    // The seat a set is begun in this frame (none: -1), and whether it is made as fast as the most dots a frame allow, the one that is seen being wrong already.
    let begin = -1;
    let hurry = true;
    // (None there: every cloud is walked till one is, so it is made as soon as it can be.)
    if (N[N_PHASE] === NONE) begin = 0;
    else if (N[N_PHASE] === MAKING) {
      if (A[s * SEAT + S_WHOLE] > 0.5) {
        // (The first has no set to take the place of and is there at once: a small share of a thick cloud hides nearly as much as all of it, so shares of the pictures and of the
        // walk would be seen as every cloud twice, one through the other.)
        if (A[(1 - s) * SEAT + S_WHOLE] > 0.5) N[N_PHASE] = EASING;
        else {
          A[s * SEAT + S_SHARE] = 1;
          N[N_PHASE] = ALONE;
        }
      } else if (A[s * SEAT + S_MADE] < 0.5 * A[s * SEAT + S_DOTS]) {
        // The eye turned or stopped, and will be nowhere near the place this one is made for: another in its stead, at once.
        offKept(s, true);
        if (OFF[0] > 1) {
          N[N_ASIDE] += 1;
          begin = s;
        }
      }
    }
    if (N[N_PHASE] === EASING) {
      const t = N[N_SEAT] | 0;
      const make = N[N_MAKE];
      const was = N[N_EASE];
      stretchKept();
      // (An eye that has sped up since eases faster; one that has slowed ends the change as it was begun.)
      if (N[N_EASE] > was) N[N_EASE] = was;
      N[N_MAKE] = make;
      N[N_EASED] = Math.min(1, N[N_EASED] + dt / Math.max(N[N_EASE], 0.05));
      const u = N[N_EASED];
      const share = u * u * (3 - 2 * u);
      A[t * SEAT + S_SHARE] = share;
      A[(1 - t) * SEAT + S_SHARE] = 1 - share;
      if (u >= 1) {
        A[t * SEAT + S_SHARE] = 1;
        A[(1 - t) * SEAT + S_SHARE] = 0;
        A[(1 - t) * SEAT + S_WHOLE] = 0;
        N[N_PHASE] = ALONE;
      }
    }
    if (N[N_PHASE] === ALONE && KEPT_VIEW[1] < 0.5) {
      const t = N[N_SEAT] | 0;
      offKept(t, false);
      // (In a frozen sky, seen from the place it was made for, a set is right for as long as nothing moves.)
      const since = Math.abs(I[IN_DAY] - A[t * SEAT + S_DAY]);
      const still = OFF[0] < 0.01 && N[N_RATE] === 0 && Math.abs(I[IN_TAU] - A[t * SEAT + S_TAU]) < 0.25 && Math.abs(since - Math.round(since)) < 0.0003;
      if (!still) {
        begin = 1 - t;
        hurry = OFF[0] > 1;
      }
    }
    // A set begun: for where the eye, the clouds' clock and the wind will have come by the middle of the time it stands alone. (Written out here, in what runs every frame: a
    // function that runs once a set is never compiled for that, and makes every number it works with.)
    if (begin >= 0) {
      const seat = begin * SEAT;
      stretchKept();
      if (hurry) N[N_MAKE] = Math.min(N[N_MAKE], least);
      const make = Math.max(N[N_MAKE], least);
      // (How long past the moment it is whole that middle comes: the next set takes as long to make as this one, and this one is eased in first, but for the first, which is there
      // at once and stands alone while the next is made at its ease.)
      let after = N[N_EASE] + 0.5 * make;
      if (A[(1 - begin) * SEAT + S_WHOLE] < 0.5) after = 0.5 * Math.max(N[N_STRETCH] - N[N_EASE], least);
      const lead = make + after;
      const by = N[N_FROM] / 15000;
      // (Never farther ahead than a set may be wrong by: an eye that speeds up hard is not yet where its speed says.)
      let on = lead + 0;
      const speed = Math.sqrt(N[N_VX] * N[N_VX] + N[N_VY] * N[N_VY] + N[N_VZ] * N[N_VZ]);
      if (speed * on > 1500 * by) on = (1500 * by) / speed;
      A[seat + S_LEAD] = on;
      A[seat + S_AFTER] = Math.min(after, on);
      A[seat + S_X] = I[IN_X] + N[N_VX] * on;
      A[seat + S_Y] = I[IN_Y] + N[N_VY] * on;
      A[seat + S_Z] = I[IN_Z] + N[N_VZ] * on;
      const ahead = N[N_RATE] * lead;
      A[seat + S_TAU] = I[IN_TAU] + ahead;
      A[seat + S_LX] = I[IN_LOW] + I[IN_LOW + 2] * ahead;
      A[seat + S_LZ] = I[IN_LOW + 1] + I[IN_LOW + 3] * ahead;
      A[seat + S_MX] = I[IN_MID] + I[IN_MID + 2] * ahead;
      A[seat + S_MZ] = I[IN_MID + 1] + I[IN_MID + 3] * ahead;
      A[seat + S_SHARE] = 0;
      A[seat + S_WHOLE] = 0;
      A[seat + S_BEGUN] = I[IN_NOW];
      A[seat + S_DAY] = I[IN_DAY];
      A[seat + S_MADE] = 0;
      A[seat + S_REGION] = 0;
      A[seat + S_COLUMN] = 0;
      N[N_SETS] += 1;
      A[seat + S_COUNT] = N[N_SETS];
      N[N_SEAT] = begin;
      N[N_PHASE] = MAKING;
      planKept(begin);
    }
    if (N[N_PHASE] === MAKING) pieceKept();
  }
  // What is drawn past the border: the border's two places, which go with the low wind as the pictures' clouds do, and each one's share.
  const show = KEPT_VIEW[0];
  let any = 0;
  for (let s = 0; s < KEPT_SEATS; s++) {
    const seat = s * SEAT;
    const b = 2 + 3 * s;
    const dx = I[IN_LOW] - A[seat + S_LX];
    const dz = I[IN_LOW + 1] - A[seat + S_LZ];
    let share = A[seat + S_SHARE];
    if (show > 0.5) share = 0;
    B[b] = 0;
    B[b + 1] = 0;
    B[b + 2] = share;
    const q = s * KEPT_LAY_ROWS * 4;
    KEPT_LAY[q + 3] = share;
    if (!(share > 0)) continue;
    any = 1;
    B[b] = A[seat + S_X] + dx - I[IN_X];
    B[b + 1] = A[seat + S_Z] + dz - I[IN_Z];
    const up = T.rise * CLOUD_SCALE[0] * SHEET_LAYER[7] * (I[IN_TAU] - A[seat + S_TAU]);
    KEPT_LAY[q] = -B[b];
    KEPT_LAY[q + 1] = I[IN_Y] - A[seat + S_Y] - up;
    KEPT_LAY[q + 2] = -B[b + 1];
    KEPT_LAY[q + 4] = I[IN_MID] - A[seat + S_MX] - dx;
    KEPT_LAY[q + 5] = I[IN_MID + 1] - A[seat + S_MZ] - dz;
    KEPT_LAY[q + 6] = up;
    KEPT_LAY[q + 7] = KEPT_VIEW[2];
  }
  KEPT_LAID[0] = any;
  // (Nothing past the border, for looking at the walk alone: one picture that has everything there and shows none of it.)
  if (show > 1.5 && from > 0) B[4] = 1;
  N[N_NOW] = I[IN_NOW];
  N[N_X] = I[IN_X];
  N[N_Y] = I[IN_Y];
  N[N_Z] = I[IN_Z];
  N[N_DAY] = I[IN_DAY];
  N[N_TAU] = I[IN_TAU];
  N[N_STARTED] = 1;
}

/** The pictures as the console says them (`__debug.clouds().kept`). */
export function keptReport(): Record<string, unknown> {
  const N = NOW;
  if (!(KEPT_TUNE.from > 0)) return { sets: 'none kept: all the clouds are walked' };
  const phase = ['no set yet: all walked', 'the next set is being made', 'one set gives way to the next', 'one set stands alone'][N[N_PHASE]];
  const set = (s: number): Record<string, unknown> => {
    const o = s * SEAT;
    return {
      set: SEATS[o + S_COUNT],
      share: +SEATS[o + S_SHARE].toFixed(4),
      whole: SEATS[o + S_WHOLE] > 0.5,
      made: SEATS[o + S_DOTS] > 0 ? +(SEATS[o + S_MADE] / SEATS[o + S_DOTS]).toFixed(3) : 0,
      dots: SEATS[o + S_DOTS],
      dotsADegree: +SEATS[o + S_SHARP].toFixed(1),
      patchesForStorms: SEATS[o + S_TALL],
      offPlace: Math.round(Math.sqrt((N[N_X] - SEATS[o + S_X]) ** 2 + (N[N_Z] - SEATS[o + S_Z]) ** 2)),
      offUp: Math.round(N[N_Y] - SEATS[o + S_Y]),
      offMoment: +(N[N_TAU] - SEATS[o + S_TAU]).toFixed(2),
    };
  };
  return {
    phase,
    show: KEPT_SHOWS[KEPT_VIEW[0]],
    held: KEPT_VIEW[1] > 0.5,
    stretch: { all: +N[N_STRETCH].toFixed(2), making: +N[N_MAKE].toFixed(2), easing: +N[N_EASE].toFixed(2) },
    speed: +Math.sqrt(N[N_VX] ** 2 + N[N_VY] ** 2 + N[N_VZ] ** 2).toFixed(1),
    sheet: { wide: KEPT_SHEET[0], high: KEPT_SHEET[1], MB: +((KEPT_SHEET[2] * 16 * KEPT_SEATS) / 1e6).toFixed(0) },
    seats: [set(0), set(1)],
    begun: N[N_SETS],
    putAside: N[N_ASIDE],
    letGo: { times: N[N_LETS], last: KEPT_LET_WORDS[N[N_LET]] },
    strips: KEPT_SAYS[1],
    border: { from: BORDER_NOW[0], to: BORDER_NOW[1] },
  };
}

/** The tests' own reads of what is kept between frames (never the game's). */
export const KEPT_STATE = { SEATS, SEAT, REGIONS, REGION, NOW, PLAN_HIGH, PHASE: { NONE, MAKING, EASING, ALONE }, S_TAU, S_SHARE, S_WHOLE, S_DOTS, S_MADE, S_COUNT, S_SHARP, S_TALL, S_STRIPS, S_X, S_Y, S_Z, S_LX, S_LZ, N_SEAT, N_MAKE, N_EASE, N_STRETCH, N_SETS, N_ASIDE, N_LETS, N_LET, N_PHASE } as const;
/** All of it as at the start (the tests', a new world's). */
export function keptForget(): void {
  SEATS.fill(0);
  NOW.fill(0);
  KEPT_LAY.fill(0);
  KEPT_PIECE.fill(0);
  KEPT_LAID[0] = 0;
  KEPT_LAID[1] += 1;
}
