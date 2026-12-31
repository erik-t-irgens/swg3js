// The kept pictures of the clouds: which are kept, where each is looked from, for which moment, when the next is made and how one gives way to
// the next. Past the border (`cloudBorder.ts`) no cloud is walked every frame: a SET of pictures of them, all the way round, is laid there
// instead, and while it stands the next is made beside it, a strip a frame. How a dot is made and read is `cloudKeptGpu.ts`; the march draws the
// strips and lays the sets.
//
// There are two SHELVES of sets, stepped by the one rule of this file, each with sheets, a clock and a pace of its own:
//   - the FAR one, from a border of ten kilometres and more out to eighty: three rings by bearing and height, one behind the other, its border
//     met along the ground;
//   - the NEAR one, from a border of some hundred metres to nine kilometres, met along the look, out to where the far one takes over (from
//     twelve kilometres to fifteen, along the ground): a DOME round the point overhead for what stands within three kilometres along the ground,
//     and two rings behind it. It is laid only in front of a far set that begins there, and goes when that goes, so the two always have the
//     whole sky between them.
//
//   - A set is looked from one place at one moment. A ring is kept in patches of fifteen degrees, each as high as its own clouds and storms; the
//     sheet never grows, so a sky whose clouds stand high all round is kept with fewer dots a degree, as many up and down as across.
//   - A set is right for the place and the moment it was made for and a little wrong round them: the clouds climb through their own outline,
//     and what stands nearer moves against what stands behind it. How long it may stand is its STRETCH, the shortest of what the climb, the
//     way aside and the way up allow. It is made for where the eye and the clouds' clock will be in the middle of its life.
//   - A stretch goes in making the next set and in easing it in: mostly easing for a slow eye, so nothing is seen to change, less of it for a
//     fast one, whose sets have to follow each other. The two share the clouds between them all the while (`borderRealOf`).
//   - A set is made a strip a frame, so on a slow frame it takes long, and a fast eye leaves its place meanwhile. Whether sets can keep up is worked
//     out before one is begun (`paceKept`): where they cannot, none is, no strip is drawn and every cloud is walked, never both. The border goes out
//     first, as far as it may (`cloudHowFar.ts`), since what stands farther off lasts for a longer way.
//   - A set shows the sky of its making. While the weather is on its way to another the clouds grow and go, so every cloud is walked, and the sets come back once it has
//     come (`cloudHowFar.ts`' word too). Between two skies of steady rain, closed the both of them, the near sets stay and are made the oftener (`GROWN`).
//   - With no whole set there, or none that fits (a new sky, a jump, another hour, a gap in which no frame was drawn), the walk draws
//     everything, as without a border. The first set takes its clouds from it in one frame, as soon as it is whole; where that would be long, it has
//     half the dots a degree, a quarter of the work, and a fine one is eased in after it.
//   - Every set has the border it was made for. Where the border is asked for elsewhere (`cloudHowFar.ts`) the next set is made for that, and it
//     has all of the shelf's clouds from the frame after it is whole, as the first has: eased in, it would leave the walk a small and smaller share
//     of the clouds between the two borders, and a thick cloud with a twentieth of its density is still there to be seen, and seen into, brighter
//     than it is. Where pictures are no longer asked for none is begun, and the one that stands gives its clouds back to the walk at the moment it
//     was made for, when the two are most alike.
//
// Two seats a shelf, so two of its sets at most are in memory; a set keeps its seat for its life, and a seat is drawn into only while nothing is
// read from it. One strip a frame for the two shelves together, shared by what each asks for (of a first set of half the dots several, no more dots than one may have). Pure: no three, no DOM. All of it is stepped by the run once a frame (`keptStep`)
// and allocates nothing.
import { BORDER_IN, BORDER_NEVER, BORDER_NOW } from './cloudBorder.ts';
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
 * The pictures' dials. `from`: where the clouds that are walked end at the most, km along the ground (under ten, where the near pictures begin, along the look); 0 is all of them
 * walked. `itself`: one while the border comes nearer than that, or goes, by itself (`cloudHowFar.ts`); `nearest`: how near it may come, km. `width`: over which last share of that
 * distance the change runs. `dots`, `dotsFar`: dots a degree of the far shelf's two near rings and of its far one (never finer than the near two); the first starts from the quality, and
 * the sheets are as large as it asks for. `life`: how long a set may stand before the clouds' own climb is two dots at 15 km, seconds. `flight`: how far the eye may go from one set to the
 * next, as a share of 1,000 m at 15 km (3.8 degrees at every border) and of what the near shelf's own say. `ease`, `easeFast`: which part of a stretch goes in
 * easing the next set in, up to 60 m/s and from 120. `cap`: the most dots made in one frame. `rise`: how much of the clouds' climb a standing set is moved up by (their outlines stand
 * still while what is in them climbs, so neither nought nor all is right; overhead, where the underside itself is looked at, all of it is).
 *
 * The near shelf's. `rain`: one while a closed sky of rain is pictures past `rainAt` (km along the look), whatever the slider says. `near`: dots a degree of its rings, two thirds as many
 * in rain, where nothing has an edge; the dome two thirds of the rings', and half of them in rain (what hangs over the eye is near, so a degree of it is few metres). `nearLife`,
 * `rainLife`: how long a set of it may stand in a fair sky and in rain, seconds. `nearWay`: how far the eye may go in that time, metres; `nearSooner`: and no farther than this for each
 * hundred metres to the nearest cloud there is in it.
 */
export const KEPT_TUNE = {
  from: 0,
  itself: 1,
  nearest: 10,
  width: 0.2,
  dots: tierStart('kept.dots', START_TIER),
  dotsFar: 17,
  life: 8.8,
  flight: 1,
  ease: 2 / 3,
  easeFast: 1 / 3,
  cap: 45000,
  rise: 0.4,
  rain: 0,
  rainAt: 0.6,
  near: tierStart('kept.near', START_TIER),
  nearLife: 6,
  rainLife: 10,
  nearWay: 200,
  nearSooner: 13,
};
export type KeptDial = keyof typeof KEPT_TUNE;
/** The two of them that start from the quality (`qualityTiers.ts`' `kept.` rows). */
export const KEPT_STARTS = new QualityStarts(KEPT_TUNE, startRowsOf('kept'));
/** (Twenty-four dots a degree is a sheet of 7,152 by 1,746, two of them 400 MB; no card need hold one wider than 8,192.) */
export const KEPT_RANGE: Readonly<Record<KeptDial, readonly [number, number, number]>> = Object.freeze({
  from: [0, 40, 1],
  itself: [0, 1, 1],
  nearest: [6, 40, 1],
  width: [0.05, 0.6, 0.01],
  dots: [6, 24, 1],
  dotsFar: [4, 24, 1],
  life: [2, 30, 0.1],
  flight: [0.25, 4, 0.05],
  ease: [0.1, 0.9, 0.01],
  easeFast: [0.1, 0.9, 0.01],
  cap: [5000, 200000, 1000],
  rise: [0, 1, 0.05],
  rain: [0, 1, 1],
  rainAt: [0.3, 4, 0.1],
  near: [4, 18, 1],
  nearLife: [1, 30, 0.5],
  rainLife: [1, 30, 0.5],
  nearWay: [20, 1000, 10],
  nearSooner: [2, 60, 1],
});
/**
 * Those of them that a set or its sheet is made for, as they are used. A move of one lets go of the sets that stand, and a slider that is dragged moves at every step, so they are taken up
 * together, once all of them have stood for half a second (`keptDialsStep`).
 */
export const KEPT_USED = { from: 0, itself: 1, nearest: 10, width: 0.2, dots: 0, near: 0, rain: 0 };
const REST = 0.5;
/** The same as last seen, in that order, then the real second one of them last moved at and that of the last frame (under nought: there was none yet). */
const SEEN = new Float64Array(9);
SEEN[8] = -1;
/** They are taken up as they stand (not a frame's work: a world that loads, a curtain, the sheets laid). */
export function keptDialsTake(): void {
  const T = KEPT_TUNE;
  const U = KEPT_USED;
  U.from = SEEN[0] = T.from;
  U.itself = SEEN[1] = T.itself;
  U.nearest = SEEN[2] = T.nearest;
  U.width = SEEN[3] = T.width;
  U.dots = SEEN[4] = T.dots;
  U.near = SEEN[5] = T.near;
  U.rain = SEEN[6] = T.rain;
  SEEN[7] = -REST;
}
keptDialsTake();
/** The real second of the frame, for the look at them (kept, not handed over: a fraction handed to a call the frame does not build in is a number made). */
export const KEPT_CLOCK = new Float64Array(1);
/** The frame's look at them, before anything reads one. Allocates nothing. */
export function keptDialsStep(): void {
  const T = KEPT_TUNE;
  const S = SEEN;
  const now = KEPT_CLOCK[0];
  // (The clock of a session begun anew.)
  if (now < S[8]) S[7] = now;
  S[8] = now;
  if (T.from !== S[0] || T.itself !== S[1] || T.nearest !== S[2] || T.width !== S[3] || T.dots !== S[4] || T.near !== S[5] || T.rain !== S[6]) {
    S[0] = T.from;
    S[1] = T.itself;
    S[2] = T.nearest;
    S[3] = T.width;
    S[4] = T.dots;
    S[5] = T.near;
    S[6] = T.rain;
    S[7] = now;
    return;
  }
  if (now - S[7] < REST) return;
  const U = KEPT_USED;
  if (U.from !== S[0] || U.itself !== S[1] || U.nearest !== S[2] || U.width !== S[3] || U.dots !== S[4] || U.near !== S[5] || U.rain !== S[6]) keptDialsTake();
}
/** What is shown past the border, for looking at: the pictures, the walk all the way out, or nothing where a set stands. The pictures are kept up whichever it is, so a change of it shows at once. */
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
      const n = (k === 'itself' || k === 'rain') && (v === 'on' || v === 'off') ? (v === 'on' ? 1 : 0) : Number(v);
      const [lo, hi] = KEPT_RANGE[k as KeptDial];
      if (!Number.isFinite(n)) said.push(`kept.${k}: a number from ${lo} to ${hi}`);
      else {
        KEPT_TUNE[k as KeptDial] = Math.min(hi, Math.max(lo, n));
        KEPT_STARTS.hold(k);
        if (n < lo || n > hi) said.push(`kept.${k} held to ${lo} to ${hi}`);
      }
    } else said.push(`kept.${k}: no such dial (${[...Object.keys(KEPT_TUNE), 'show', 'hold', 'tint'].join(', ')})`);
  }
  // (Before the first frame there is nothing to let go of, and what is made behind the loading screen is made for them.)
  if (SEEN[8] < 0) keptDialsTake();
  return said;
}

// ------------------------------------------------------------------------------------------------ the sheets

/** The parts of a set, one behind the other: a far one's three rings; a near one's dome and its two rings. */
export const KEPT_RINGS = 3;
/** Each far ring's first distance as a share of the border's own (15, 18.45 and 24.45 km at 15); the last runs on to `KEPT_FAR`. The first begins where the change does. */
const CUTS = Float64Array.of(1, 1.23, 1.63);
/** How far the pictures reach, metres along the ground: as far as storms are drawn. */
export const KEPT_FAR = 80000;
/** Under this border the clouds nearer than the far shelf's own are the near shelf's, metres; and the border the far sets are made for while near ones stand before them, metres, whose change is where a near set ends. */
export const NEAR_UNDER = 10000;
export const NEAR_END = 15000;
/** Whether a border of so many metres is the near shelf's. */
export const nearsBorder = (m: number): boolean => m > 0 && m < NEAR_UNDER;
/** Where a near set's parts begin and end, metres along the ground: the dome, which gives way to the ring behind it over the last `NEAR_FADE` of its own, then the two rings. (Two of them, so that what stands at six kilometres and at three shift past each other as they do.) */
export const NEAR_DOME = 3000;
const NEAR_FADE = 300;
const NEAR_FROM = Float64Array.of(0, NEAR_DOME - NEAR_FADE, 6500);
const NEAR_TO = Float64Array.of(NEAR_DOME, 6500, NEAR_END);
/** The step of each part's walk, metres, and whether it grows with the distance: 40 m is the coarsest at which the mean of a dot over a far cloud's edge does not move; overhead, where a dot is a few metres wide, a thin cloud is cut into rows by any longer than 25; and in closed rain, which has nothing thin, 50 do. */
const RING_STEP = Float64Array.of(40, 40, 90);
const RING_GROW = Float64Array.of(0, 0, 1);
const NEAR_STEP = Float64Array.of(25, 40, 40);
const RAIN_STEP = 50;
/** Where along the ground each far ring's first read guesses its cloud, a share of the border's distance; and each near one's, metres. */
const RING_GUESS = Float64Array.of(0.967, 1.413, 2.4);
const NEAR_GUESS = Float64Array.of(0, 4100, 9200);
/** A ring is kept in patches, fifteen degrees of it each, twenty-four round it: each as high as the clouds of its own fifteen degrees, so a storm that stands tall costs its own patches the height and no other. */
export const KEPT_SECTORS = 24;
const SECTOR = (2 * Math.PI) / KEPT_SECTORS;
/** Every patch of a set, part by part, each ring's round from the south. (A dome is one patch, its part's first; the rest of that part are none.) */
const PATCHES = KEPT_RINGS * KEPT_SECTORS;
/** As much is kept clear over every top, radians (a storm's climbs while its set stands). */
const TOP_CLEAR = 0.5 * DEG;
/**
 * The lowest a near set's dots go, radians, and the steepest look down that is read off them (its way's y): one lower is walked, whatever the border. Only an eye over the clouds looks so
 * far down past the end of the land into open sky; and between the two is what a set may be off by, since what an eye that has sunk under a set's place looks at stood lower from there.
 */
const NEAR_LOW = -20 * DEG;
const NEAR_LOOK = Math.sin(-14 * DEG);
/**
 * The far sheet is laid out so that every patch of a sky whose clouds stand up to 10 km (eighty-eight degrees of them in the three rings together, on a border of 15 km) fits at this
 * share of the dots asked for, the three rings of a direction one above another; a lower sky has all it asks for. (Such a sky has to have its room: rows farther apart than the
 * columns show as blocks in the shreds of cloud 40 km off.)
 */
const SHEET_SHARE = 14 / 17;
const SHEET_DEGREES = 88;
/** The near sheet: its dome's square, as wide as the sky down to twenty degrees over the ground is, beside the two rings' patches, as many degrees of them in the two together as clouds up to 3.5 km take. */
const DOME_DEGREES = 140;
const NEAR_DEGREES = 61;

/** A shelf's sheet as the dials lay it: [0] wide, [1] high, [2] the dots it holds. The far one's, and the near one's (all nought: none is asked for). */
export const KEPT_SHEET = new Float64Array(3);
export const KEPT_NEAR_SHEET = new Float64Array(3);
/** What they were laid for: the far one's dots a degree; the near one's, its room (`nearRoomOf`) and how wide its dome's square may be, dots. */
export const KEPT_SHEET_FOR = Float64Array.of(0);
const NEAR_SHEET_FOR = Float64Array.of(0, 0, 0);
/** [0] one where the world is one whose steady rain closes its sky (`cloudMap.ts`' `RAIN_SKY`; the run says so): elsewhere the rain's pictures are never asked for, and nothing is made ready for them. */
export const KEPT_GREY = Float64Array.of(0);
/** Whether pictures may be asked for at all as the dials and the world stand: by the slider, or by a rain to come. */
export const keptAsked = (): boolean => KEPT_USED.from > 0 || (KEPT_USED.rain > 0.5 && KEPT_GREY[0] > 0.5);
/** How large a near sheet is asked for: none (0), a rain's (1), or a fair sky's, where the border may come nearer than the far shelf begins (2). */
function nearRoomOf(): number {
  const T = KEPT_USED;
  const least = T.itself > 0.5 ? Math.min(T.from, T.nearest) : T.from;
  if (nearsBorder(1000 * least)) return 2;
  return T.rain > 0.5 && KEPT_GREY[0] > 0.5 ? 1 : 0;
}
/** A near ring's dots a degree in a fair sky or in rain, and the dome's for so many of the rings'. */
const nearDotsOf = (rain: boolean): number => (rain ? Math.max(3, Math.round((KEPT_USED.near * 2) / 3)) : Math.round(KEPT_USED.near));
const domeDotsOf = (ring: number, rain: boolean): number => (rain ? 0.5 : 2 / 3) * ring;
const farFits = (): boolean => KEPT_SHEET_FOR[0] === Math.round(KEPT_USED.dots);
const nearFits = (): boolean => NEAR_SHEET_FOR[1] === nearRoomOf() && (NEAR_SHEET_FOR[1] === 0 || NEAR_SHEET_FOR[0] === Math.round(KEPT_USED.near));
/** Whether both still are what the dials ask for. */
export const keptSheetFits = (): boolean => farFits() && nearFits();
/** The sheets laid for the dials as they stand (not a frame's work): whether either is another than it was. */
export function keptSheetLay(): boolean {
  keptDialsTake();
  if (keptSheetFits()) return false;
  const near = Math.round(KEPT_USED.dots);
  KEPT_SHEET_FOR[0] = near;
  const S = KEPT_SHEET;
  S[0] = KEPT_SECTORS * (Math.round(15 * near * SHEET_SHARE) + 2);
  S[1] = Math.ceil(SHEET_DEGREES * near * SHEET_SHARE) + 3 * KEPT_RINGS;
  S[2] = S[0] * S[1];
  const N = KEPT_NEAR_SHEET;
  const room = nearRoomOf();
  NEAR_SHEET_FOR[0] = Math.round(KEPT_USED.near);
  NEAR_SHEET_FOR[1] = room;
  NEAR_SHEET_FOR[2] = 0;
  N.fill(0);
  if (room > 0) {
    const ring = nearDotsOf(room === 1);
    const side = Math.ceil(DOME_DEGREES * domeDotsOf(ring, room === 1));
    const wide = 15 * ring + 2;
    // (A direction's two rings one above the other, or, beside a dome too high for that, as many patches a column as stand there.)
    const high = Math.max(side + 2, Math.ceil(NEAR_DEGREES * ring) + 6);
    NEAR_SHEET_FOR[2] = side;
    N[0] = side + 2 + wide * Math.ceil((KEPT_SECTORS * (NEAR_DEGREES * ring + 6)) / (high * 0.94));
    N[1] = high;
    N[2] = N[0] * N[1];
  }
  return true;
}

// ------------------------------------------------------------------------------------------------ the frame's inputs

/** What the run hands over each frame, written lane by lane (`IN_*`). */
export const KEPT_IN = new Float64Array(25);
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
/** Where the next far set is to begin, metres along the ground (`cloudHowFar.ts`; nought: none is wanted). */
export const IN_BORDER = 21;
/** And the next near one, metres along the look (nought: none is wanted); and one where that is a closed sky of rain's. */
export const IN_NEAR = 22;
export const IN_WET = 23;
/** The weather's level the clouds stand at now, 0 to 4: they grow and go by it. */
export const IN_LEVEL = 24;
/**
 * The storms' layers as the run hands them over, four numbers a layer: its base (world y); how far its clouds stand downwind of their place in the map for every metre over that
 * base, x and z (the walk's lean, and the storm list has a storm's place in the map); and the highest any of its storms stands, their anvils' lids too (the list has the ceiling
 * those lie over, and the foot of them once they linger), world y.
 */
export const KEPT_DECKS = new Float64Array(CLOUD_LAYER_MAX * 4);

/** What the march's pass says: [0] one while the pictures can be drawn and laid (their programs, their sheets, the light they are lit by); [1] how many strips it has drawn in all. */
export const KEPT_SAYS = Float64Array.of(0, 0);

// ------------------------------------------------------------------------------------------------ the sets

/** The shelves, and the seats each has. */
export const KEPT_SHELVES = 2;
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
const S_SHARE = 8; // Its share of its shelf's clouds.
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
const S_FROM = 22; // The border it is made for, metres: where the clouds that are walked end while it is the one laid past them.
const S_WAY = 23; // How far the eye may stand off its place, aside and up, metres.
const S_UP = 24;
const S_WET = 25; // One where it is a closed sky of rain's.
const S_HALF = 26; // One where it is a first set with half the dots a degree.

/** A set's regions, its patches, in the order they are drawn, part by part. By region: the first column and row of the sheet, columns, rows (its guards in all four), the angles at its left and its top edge, the radians between two dots, and the part it belongs to. */
const REGION = 8;

/** One shelf: everything it keeps between frames, and nothing else of it anywhere. */
interface Shelf {
  /** Which: nought the far one, one the near. */
  readonly k: number;
  /** The two seats' sets, and their regions. */
  readonly seats: Float64Array;
  readonly regions: Float64Array;
  /** The state between frames: `N_*`. */
  readonly now: Float64Array;
  /** Its sheet. */
  readonly sheet: Float64Array;
  /** Where the parts of the set being made begin and end, metres along the ground from its place. */
  readonly from: Float64Array;
  readonly to: Float64Array;
  /** The strip it asks for this frame (`KEPT_PIECE`). */
  readonly piece: Float64Array;
  /** Its first row of the laying's (`KEPT_LAY`). */
  readonly row: number;
}
const PIECE_LANES = 29;
const shelfOf = (k: number, sheet: Float64Array): Shelf => ({
  k,
  seats: new Float64Array(KEPT_SEATS * SEAT),
  regions: new Float64Array(KEPT_SEATS * PATCHES * REGION),
  now: new Float64Array(52),
  sheet,
  from: new Float64Array(KEPT_RINGS),
  to: new Float64Array(KEPT_RINGS),
  piece: new Float64Array(PIECE_LANES),
  row: k * KEPT_SEATS * (2 + 2 * KEPT_RINGS + PATCHES),
});
const FAR = shelfOf(0, KEPT_SHEET);
const NEAR = shelfOf(1, KEPT_NEAR_SHEET);

/**
 * What the laying reads, four numbers a row, `KEPT_LAY_ROWS` rows a seat, the far shelf's two seats and then the near one's:
 *   row 0: the eye from the set's place (metres, its clouds' drift and climb taken off it) and its share;
 *   row 1: how far the middle layer has blown from the low one since the set's moment (x, z), how far the low one has climbed (metres), and a colour's strength;
 *   rows 2 to 4, by part: how far the middle layer stood off its place against the low one as the part's first and last strips were drawn, x, z, x, z;
 *   rows 5 to 7, by part, metres along the ground: where a ring's first read guesses the cloud, and where it looks next and last should that be open sky, near the ring's nearer end and near its farther one.
 *     (A dome's: how far along the look its nearest cloud may be, how high the lowest foot and the highest top stand over the set's place, and how much farther its clouds have climbed than row 0 says.)
 *   then a row a patch, by part and sector: where its dots begin (the column and 8,192 times the row), the radians between two dots, the angle at its top, and its rows.
 */
const LAY_LAG = 2;
export const KEPT_LAY_GUESS = LAY_LAG + KEPT_RINGS;
export const KEPT_LAY_PATCHES = KEPT_LAY_GUESS + KEPT_RINGS;
export const KEPT_LAY_ROWS = KEPT_LAY_PATCHES + PATCHES;
export const KEPT_LAY_ALL = KEPT_SHELVES * KEPT_SEATS * KEPT_LAY_ROWS;
export const KEPT_LAY = new Float64Array(KEPT_LAY_ALL * 4);
/** [0] one while the walk ends at the border this frame and what lies past it is laid, [1] how many times the rows past each seat's first two have changed (the pass copies them only then, but for the dome's guess, which moves with the clouds). */
export const KEPT_LAID = Float64Array.of(0, 0);

/**
 * The strip asked for this frame: [0] one while one is asked; [1] its seat; [2] one where it is its set's first (the exposure it is all kept by is then taken); [3] and
 * [4] its first column and row in the sheet, [5] columns, [6] rows; [7] the angle at its left and [8] at its top edge, [9] radians between two dots, [10] its part;
 * [11] to [13] the place it is looked from, metres from the camera; [14] and [15] from and to which distance along the ground, [16] its step, [17] whether that
 * grows; [18] and [19] over which distance it takes the clouds from the walk; [20] the middle layer; [21] how far ahead of now its moment is, the clouds' seconds; [22] its
 * shelf; [23] one where [18] and [19] are met along the look, nought along the ground; [24] and [25] over which distance along the ground it takes the clouds from the part
 * before it, and [26] and [27] gives them to what is behind it; [28] one where it is a dome's.
 */
export const KEPT_PIECE = new Float64Array(PIECE_LANES);

// ------------------------------------------------------------------------------------------------ the frame

const NONE = 0; // No set: the walk draws everything.
const MAKING = 1; // The next is made, while the last stands alone (or none does).
const EASING = 2; // The next comes in as the last goes.
const ALONE = 3; // One stands and the next is not due (nothing moves, or it is held).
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
const N_FROM = 16; // The slider's place and the change's width the sets were made for.
const N_WIDTH = 17;
const N_LET = 18; // Why the sets were last let go of, and how many times they were.
const N_LETS = 19;
const N_SETS = 20; // How many sets were begun in all, how many put aside half made.
const N_ASIDE = 21;
const N_STRETCH = 22;
const N_FRAME = 23; // A frame's seconds, eased (what the cap allows a second).
const N_STARTED = 24;
const N_WAIT = 25; // Seconds yet till a set may be begun (`keptStormJumped`).
const N_LEAST = 26; // The nearest border of the sets there are, metres: how long they last and how wrong they may be go by it.
const N_LIFE = 27; // By that border, how long a set may stand, the clouds' seconds, and how far the eye may go in that time, aside and up, metres.
const N_WAY = 28;
const N_UP = 29;
const N_FOR = 30; // The border the next set is to be made for, and the same three by it.
const N_LEVEL = 34; // The last frame's level of the weather, and how fast it moves, levels a second, eased as the speeds are.
const N_GROW = 35;
const N_SVX = 36; // The eye's speed along the ground eased over a second: what an eye that turns or speeds up is not at yet, or no more.
const N_SVZ = 37;
const N_STRIPS = 38; // How many strips a set takes with all the dots asked for (the last one's).
const N_ALONE = 39; // By that, and by how long a frame takes: the seconds one is made in, a strip a frame; and the same while the other shelf has its share of the frames.
const N_BOTH = 40;
const N_ASKS = 41; // What share of the frames this shelf asks for, one set a stretch (past one: more than there are).
const N_PART = 42; // How long the easing in the present stretch.
const N_WORST = 43; // How far off its place, in ways, the eye would come to be at the worst while sets follow one another at this speed: by the one time and by the other.
const N_WORST_BOTH = 44;
const N_KEEPS = 45; // One while sets can keep up with the eye.
const N_TURN = 46; // How much farther off than that, in ways, a set just begun would be for an eye that turns or changes its speed.
const N_TRY = 47; // A border somebody asks about (`keptKeepsUp`), and the same three by it.
export const KEPT_LET_WORDS = ['', 'no cloud', 'all of them walked', 'another sky', 'the eye went too far', 'the hour jumped', "the clouds' clock runs too fast", 'the sheet was laid again', 'the pictures cannot be drawn', 'a storm was put there or taken away', "the clouds' clock went on without it", 'pictures would cost more here than they save', 'the far ones behind them are not there', 'the eye goes too fast for sets to be made in time'];

/** A shelf's sets let go of: the walk draws everything of theirs from this frame on. (The reason as a whole number: `KEPT_LET_WORDS`.) */
function letGo(H: Shelf, why: number): void {
  if (H.now[N_PHASE] !== NONE) {
    H.now[N_LET] = why;
    H.now[N_LETS] += 1;
  }
  H.now[N_PHASE] = NONE;
  for (let s = 0; s < KEPT_SEATS; s++) {
    H.seats[s * SEAT + S_SHARE] = 0;
    H.seats[s * SEAT + S_WHOLE] = 0;
  }
}
/** All of them asked from outside a frame: the sheets are gone, or were never made. */
export function keptLetGo(why: number): void {
  letGo(FAR, why);
  letGo(NEAR, why);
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
  FAR.now[N_WAIT] = light;
  NEAR.now[N_WAIT] = light;
}

/**
 * How long a set may stand and how far the eye may go in that time, by the border in lane `at` (`N_LEAST`, `N_FOR` or `N_TRY`), into the three lanes after it. The far ones: what the clouds' climb
 * allows (`life` seconds at 15 km, longer as the border is farther), 1,000 m aside at 15 km (3.8 degrees) and half that up. The near ones: their dials, the way no more than
 * its share of how near a cloud there is in them, which is the border, or the lowest foot where that hangs higher over the eye. (Each way times `flight`.) `wet`: in a closed sky of
 * rain.
 */
const FAR_WAY = 1000 / 15000;
const FAR_UP = 500 / 15000;
function limitsOf(H: Shelf, at: number, wet: boolean): void {
  const N = H.now;
  const T = KEPT_TUNE;
  if (H.k < 1) {
    const by = N[at] / 15000;
    N[at + 1] = T.life * by;
    N[at + 2] = FAR_WAY * N[at] * T.flight;
    N[at + 3] = FAR_UP * N[at] * T.flight;
    return;
  }
  const near = Math.max(N[at] * (1 - KEPT_USED.width), KEPT_IN[IN_FOOT] - KEPT_IN[IN_Y]);
  N[at + 1] = wet ? T.rainLife : T.nearLife;
  N[at + 2] = Math.max(10, Math.min(T.nearWay, 0.01 * T.nearSooner * near)) * T.flight;
  N[at + 3] = N[at + 2];
}

/** What part of a near set's stretch goes in easing the next one in, up to 60 m/s and from 120: nearly all of it on foot, since a set that stands still between two changes makes the rims of near heaps halt and go. */
const NEAR_EASE = 0.85;
const NEAR_EASE_FAST = 0.5;
/** The least a near set stands, seconds: in fast flight the sets follow each other as quickly as they are made, and no quicker. */
const NEAR_SHORTEST = 0.5;
/**
 * How far the weather may move while a near set stands, levels: the clouds of a rain that grows or slackens grow or shrink, and a set shows them as they stood when it was made. A level
 * takes the weather forty seconds, so a near set lasts 2.4 of them then. (None else stands while the weather moves: `cloudHowFar.ts`. The far ones behind it are hidden by the closed deck.)
 */
const GROWN = 0.06;
/** The weather was put to another level from one frame to the next, levels: no set is of this sky. */
const GROWN_LEAP = 0.25;
/**
 * The frame's stretch, into the shelf's state: the shortest of what `limitsOf` allows (its lanes at `at`) by the clouds' clock and by the eye's speed, what the weather's own change allows
 * a near one (`GROWN`), and thirty seconds, past which a new set is seen to breathe; and how it is parted into making and easing.
 */
function stretchKept(H: Shelf, at: number): void {
  const N = H.now;
  const T = KEPT_TUNE;
  const flat = Math.sqrt(N[N_VX] * N[N_VX] + N[N_VZ] * N[N_VZ]);
  const up = Math.abs(N[N_VY]);
  const all = Math.sqrt(flat * flat + up * up);
  let life = 30.5 - 0.5;
  if (N[N_RATE] > 1e-4) life = Math.min(life, N[at + 1] / N[N_RATE]);
  if (flat > 1e-3) life = Math.min(life, N[at + 2] / flat);
  if (up > 1e-3) life = Math.min(life, N[at + 3] / up);
  if (H.k > 0) {
    if (N[N_GROW] > 1e-4) life = Math.min(life, GROWN / N[N_GROW]);
    if (life < NEAR_SHORTEST) life = NEAR_SHORTEST;
  }
  const fast = Math.min(1, Math.max(0, (all - 60) / 60));
  let share = T.ease + (T.easeFast - T.ease) * fast;
  if (H.k > 0) share = NEAR_EASE + (NEAR_EASE_FAST - NEAR_EASE) * fast;
  N[N_STRETCH] = life;
  N[N_PART] = life * share;
}
/**
 * How far off its place, in ways, a set may come to be at this speed for sets to be begun: where none stands, and where one does, which is let go of only past a margin (the price of a
 * frame falls with the pictures there, and they would else come and go). At one a set is as wrong as the dials say; a making that takes longer than its share of a stretch makes it more.
 */
const COMES = 1.3;
const STAYS = 1.6;
/** What part of a stretch the easing keeps at the least, where the making needs the time. */
const EASE_LEAST = 1 / 3;
/** The longest a first set may take with all its dots, seconds: where it would take longer it has half of them a degree, and is there in a third of the time or less. */
const FIRST_WAIT = 2.5;
/**
 * How far off their places sets of a shelf come to be for the border in lane `at`, by what the other shelf asks for besides. A set takes a strip a frame (`N_ALONE`). The two shelves share
 * the frames by what each asks for: where that is more than there are, both are late alike. The eye passes over a set's place in the middle of the time it is seen, so what it is off by at
 * the ends is the whole of an easing and half a making.
 */
function paceKept(H: Shelf, at: number): void {
  const N = H.now;
  const alone = N[N_ALONE] + 0;
  stretchKept(H, at);
  const life = N[N_STRETCH];
  const asks = alone / life;
  const other = H.k > 0 ? FAR.now[N_ASKS] : NEAR.now[N_ASKS];
  // (In a session's first frame nothing takes any time yet.)
  const both = alone / Math.max(asks / Math.max(asks + other, 1e-9), 1 - other);
  N[N_ASKS] = asks;
  N[N_BOTH] = both;
  const flat = Math.sqrt(N[N_VX] * N[N_VX] + N[N_VZ] * N[N_VZ]);
  const pace = Math.max(flat / N[at + 2], Math.abs(N[N_VY]) / N[at + 3]);
  let part = Math.min(N[N_PART], Math.max(EASE_LEAST * life, life - alone));
  N[N_WORST] = pace * (part + 0.5 * Math.max(alone, life - part));
  part = Math.min(N[N_PART], Math.max(EASE_LEAST * life, life - both));
  N[N_WORST_BOTH] = pace * (part + 0.5 * Math.max(both, life - part));
  const x = N[N_VX] - N[N_SVX];
  const z = N[N_VZ] - N[N_SVZ];
  N[N_TURN] = (Math.sqrt(x * x + z * z) * (part + 1.5 * alone)) / N[at + 2];
}
/** Whether any set of a shelf is seen. */
const isSeen = (H: Shelf): boolean => H.seats[S_SHARE] > 0 || H.seats[SEAT + S_SHARE] > 0;
/**
 * Whether sets at the pace just worked can keep up with the eye: `going`, where some are seen, or the rain's border has come on for them, and need only go on; else where one is to be begun. `turns`: with what the eye's turning and
 * speeding up adds to it, as a set that is begun always has it, or it would be put aside half made, and the next one too. (The near sets are nothing without the far ones, so they are made
 * only where both keep up.)
 */
function keepsKept(H: Shelf, going: boolean, turns: boolean): boolean {
  const N = H.now;
  let worst = N[N_WORST] + 0;
  if (H.k > 0) worst = Math.max(N[N_WORST_BOTH], FAR.now[N_WORST_BOTH]);
  if (turns) worst += N[N_TURN];
  return worst <= (going ? STAYS : COMES);
}
/** The border asked about, metres (kept, not handed over: a fraction handed to a call the frame does not build in is a number made). */
export const KEPT_TRY = Float64Array.of(0);
/**
 * Whether sets for the border in `KEPT_TRY` could keep up with the eye as it went in the last frame: the very sum by which a set is begun or not, so the rule that says how far off they are
 * to begin (`cloudHowFar.ts`) never asks for one that is then not made. `rain`: near ones under a closed sky of rain, with the far ones behind them; else far ones alone. `fresh`: as if none
 * were seen yet, which is the narrower of the two limits (in rain the rule says so as its border comes on, and never after); `turns`: with what a turning eye adds, for those that are seen too. Asked before the frame's step.
 */
export function keptKeepsUp(rain: boolean, fresh: boolean, turns: boolean): boolean {
  const had = NEAR.now[N_ASKS] + 0;
  FAR.now[N_TRY] = rain ? NEAR_END : KEPT_TRY[0];
  limitsOf(FAR, N_TRY, false);
  NEAR.now[N_ASKS] = 0;
  if (rain) {
    NEAR.now[N_TRY] = KEPT_TRY[0];
    limitsOf(NEAR, N_TRY, true);
    stretchKept(NEAR, N_TRY);
    NEAR.now[N_ASKS] = NEAR.now[N_ALONE] / NEAR.now[N_STRETCH];
  }
  paceKept(FAR, N_TRY);
  if (rain) paceKept(NEAR, N_TRY);
  const of = rain ? NEAR : FAR;
  const going = !fresh && (rain || isSeen(of));
  const keeps = keepsKept(of, going, turns || !going);
  NEAR.now[N_ASKS] = had;
  return keeps;
}
/** The plan being worked: by part, the angles its own clouds stand between; by patch, how high it has to reach; and by column of patches in the sheet, where it begins, how wide it is and how far down it is taken. */
const PLAN_FOOT = new Float64Array(KEPT_RINGS);
const PLAN_TOP = new Float64Array(KEPT_RINGS);
const PLAN_HIGH = new Float64Array(PATCHES);
const PLAN_AT = new Float64Array(PATCHES);
const PLAN_WIDE = new Float64Array(PATCHES);
const PLAN_DOWN = new Float64Array(PATCHES);
/** The highest a cloud over the dome stands over the eye, metres. */
const PLAN_OVER = Float64Array.of(0);
const CIRCLE = new Float64Array(6);
/** Whether a patch is none: a dome is the first of its part alone. */
const isNone = (H: Shelf, k: number): boolean => H.k > 0 && k > 0 && k < KEPT_SECTORS;
/**
 * One circle of storm (`CIRCLE`: its middle from the set's place, x and z, how far round, its top over the eye; then two numbers of the working) onto the patches: how high each
 * ring's have to reach, and how high the dome's clouds do.
 */
function circleOnto(H: Shelf): void {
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
    if (d - C[2] > H.to[r] || d + C[2] < H.from[r]) continue;
    if (r + H.k === 1 && r === 0) {
      if (C[3] > PLAN_OVER[0]) PLAN_OVER[0] = C[3];
      continue;
    }
    C[5] = H.from[r];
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
 * The dome of the set in seat `s` laid into the sheet's left, as many dots a degree as it is asked for by the rings' or as its square has room for: from straight up down to the lowest
 * foot at its own edge. Its region is numbered by its two angles from straight up (`cloudKeptGpu.ts`' `keptDomeWayOf`).
 */
function layDome(H: Shelf, s: number, wide: number): void {
  const L = KEPT_LAY;
  const down = Math.PI / 2 - PLAN_FOOT[0];
  const seat = s * SEAT;
  const cols = Math.min(NEAR_SHEET_FOR[2], Math.ceil((2 * down * domeDotsOf(wide / 15, H.seats[seat + S_WET] > 0.5)) / DEG));
  const a = (2 * down) / cols;
  const g = s * PATCHES * REGION;
  const R = H.regions;
  R[g] = 0;
  R[g + 1] = 0;
  R[g + 2] = cols + 2;
  R[g + 3] = cols + 2;
  R[g + 4] = -down - a;
  R[g + 5] = down + a;
  R[g + 6] = a;
  R[g + 7] = 0;
  const q = (H.row + s * KEPT_LAY_ROWS + KEPT_LAY_PATCHES) * 4;
  L[q] = 1 + 8192;
  L[q + 1] = a;
  L[q + 2] = down;
  L[q + 3] = cols;
  H.seats[seat + S_DOTS] += (cols + 2) * (cols + 2);
  H.seats[seat + S_STRIPS] += stripsOf(cols + 2, cols + 2);
}
/**
 * The patches of the set in seat `s` laid into the sheet at `wide` dots a patch (the far shelf's far ring its own, where it is asked for fewer), into its regions and the laying's rows:
 * whether all of them stand there. Each goes into the first column with room under those before it: direction by direction with its rings together (`tallest` false), which wastes
 * nothing where the clouds stand high all round, since the sheet is as high as those are; or the tallest first, which wastes least where a few storms stand over the rest.
 */
function layPatches(H: Shelf, s: number, wide: number, tallest: boolean): boolean {
  const S = H.sheet;
  const R = H.regions;
  const L = KEPT_LAY;
  let columns = 0;
  let taken = 0;
  if (H.k > 0) taken = NEAR_SHEET_FOR[2] + 2;
  let dots = 0;
  let strips = 0;
  let tall = 0;
  for (let n = 0; n < PATCHES; n++) {
    const k = tallest ? PLAN_ORDER[n] : (n % KEPT_RINGS) * KEPT_SECTORS + Math.floor(n / KEPT_RINGS);
    const r = Math.floor(k / KEPT_SECTORS);
    if (H.k > 0 && r === 0) continue;
    const cols = H.k < 1 && r === KEPT_RINGS - 1 ? Math.min(wide, 15 * Math.round(KEPT_TUNE.dotsFar)) : wide;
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
    R[g] = x;
    R[g + 1] = y;
    R[g + 2] = w;
    R[g + 3] = rows + 2;
    R[g + 4] = -Math.PI + (k - r * KEPT_SECTORS) * SECTOR - a;
    R[g + 5] = top + a;
    R[g + 6] = a;
    R[g + 7] = r;
    const q = (H.row + s * KEPT_LAY_ROWS + KEPT_LAY_PATCHES + k) * 4;
    L[q] = x + 1 + 8192 * (y + 1);
    L[q + 1] = a;
    L[q + 2] = top;
    L[q + 3] = rows;
    dots += w * (rows + 2);
    strips += stripsOf(w, rows + 2);
  }
  const seat = s * SEAT;
  H.seats[seat + S_DOTS] = dots;
  H.seats[seat + S_STRIPS] = strips;
  H.seats[seat + S_SHARP] = wide / 15;
  H.seats[seat + S_TALL] = tall;
  return true;
}
/** The plan of the set in seat `s`, from the eye's height at its place: how high each patch has to reach, then as many dots a degree as are asked for or as the sheet has room for. */
function planKept(H: Shelf, s: number): void {
  const N = H.now;
  const I = KEPT_IN;
  const A = H.seats;
  const L = KEPT_LAY;
  const seat = s * SEAT;
  const rows = H.row + s * KEPT_LAY_ROWS;
  const eye = A[seat + S_Y];
  const border = A[seat + S_FROM];
  const foot = I[IN_FOOT] - eye;
  const top = I[IN_TOP] - eye;
  for (let r = 0; r < KEPT_RINGS; r++) {
    if (H.k < 1) {
      H.from[r] = border * CUTS[r];
      if (r === 0) H.from[r] = border * (1 - N[N_WIDTH]);
      H.to[r] = KEPT_FAR;
      if (r < KEPT_RINGS - 1) H.to[r] = border * CUTS[r + 1];
    } else {
      H.from[r] = NEAR_FROM[r];
      H.to[r] = NEAR_TO[r];
    }
    const from = H.from[r];
    const to = H.to[r];
    PLAN_FOOT[r] = Math.min(Math.atan2(foot, from), Math.atan2(foot, to)) - TOP_CLEAR;
    PLAN_TOP[r] = Math.max(Math.atan2(top, from), Math.atan2(top, to)) + TOP_CLEAR;
    if (H.k > 0) {
      PLAN_FOOT[r] = Math.max(PLAN_FOOT[r], NEAR_LOW);
      PLAN_TOP[r] = Math.max(PLAN_TOP[r], PLAN_FOOT[r] + 2 * TOP_CLEAR);
    }
    for (let k = 0; k < KEPT_SECTORS; k++) PLAN_HIGH[r * KEPT_SECTORS + k] = PLAN_TOP[r];
    for (let k = 0; k < 4; k++) L[(rows + LAY_LAG + r) * 4 + k] = 0;
  }
  PLAN_OVER[0] = top;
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
      circleOnto(H);
    }
    // Its tower, foot, middle and head, each a quarter of its height up and down.
    const spread = STORM_LIST[o + 7] > 0;
    const head = spread ? lid : STORM_LIST[o + 6];
    high = Math.max(0, head - base);
    CIRCLE[2] = 0.5 * wide + warp + 0.25 * leans * high;
    for (let k = 0; k < 3; k++) {
      CIRCLE[0] = x + 0.5 * k * lx * high;
      CIRCLE[1] = z + 0.5 * k * lz * high;
      CIRCLE[3] = head - Math.max(0, 0.75 - 0.5 * k) * high - eye;
      circleOnto(H);
    }
    if (!spread) continue;
    // Its anvil from its upwind end to its downwind one, in circles as wide as it is, as far downwind as the upper third of the storm stands.
    const half = STORM_LIST[o + 7];
    const back = Math.max(0, STORM_LIST[o + 9] - half);
    const on = Math.max(0, STORM_LIST[o + 8] - half);
    const parts = Math.min(12, Math.ceil((2 * (back + on)) / half));
    CIRCLE[2] = half + warp + 0.17 * leans * high;
    CIRCLE[3] = head - eye;
    for (let k = 0; k <= parts; k++) {
      const t = parts > 0 ? ((back + on) * k) / parts - back : 0;
      CIRCLE[0] = x + 0.83 * lx * high + STORM_LIST[o + 10] * t;
      CIRCLE[1] = z + 0.83 * lz * high + STORM_LIST[o + 11] * t;
      circleOnto(H);
    }
  }
  // As many dots a degree as are asked for, or the most at which all of it stands in the sheet: tried from what its room would hold with none of it wasted.
  let high = 0.5 - 0.5;
  for (let k = H.k * KEPT_SECTORS; k < PATCHES; k++) high += PLAN_HIGH[k] - PLAN_FOOT[Math.floor(k / KEPT_SECTORS)];
  let most = 15 * KEPT_SHEET_FOR[0];
  let room = H.sheet[2];
  if (H.k > 0) {
    most = 15 * Math.min(nearDotsOf(NEAR_SHEET_FOR[1] === 1), nearDotsOf(A[seat + S_WET] > 0.5));
    room = (H.sheet[0] - NEAR_SHEET_FOR[2] - 2) * H.sheet[1];
  }
  let dots = Math.min(most, Math.ceil(Math.sqrt((room * SECTOR) / high)));
  orderPatches();
  while (dots > 15 && !layPatches(H, s, dots, false) && !layPatches(H, s, dots, true)) dots -= 3;
  N[N_STRIPS] = A[seat + S_STRIPS];
  if (H.k > 0) N[N_STRIPS] += stripsOf(NEAR_SHEET_FOR[2], NEAR_SHEET_FOR[2]);
  if (A[seat + S_HALF] > 0.5) {
    dots = Math.max(15, Math.ceil(0.5 * dots));
    while (dots > 15 && !layPatches(H, s, dots, false) && !layPatches(H, s, dots, true)) dots -= 3;
  }
  for (let r = 0; r < KEPT_RINGS; r++) {
    const o = (rows + KEPT_LAY_GUESS + r) * 4;
    const to = H.to[r];
    const from = H.from[r];
    L[o] = Math.min(to - 0.1 * (to - from), H.k < 1 ? border * RING_GUESS[r] : NEAR_GUESS[r]);
    L[o + 1] = from + 0.12 * (to - from);
    L[o + 2] = from + 0.8 * (to - from);
    L[o + 3] = 0;
  }
  if (H.k > 0) {
    layDome(H, s, dots);
    const o = (rows + KEPT_LAY_GUESS) * 4;
    L[o] = border * (1 - N[N_WIDTH]);
    L[o + 1] = foot;
    L[o + 2] = PLAN_OVER[0];
  }
  KEPT_LAID[1] += 1;
}

/** Whether the set in seat `s` is wrong enough to be put aside for, into `OFF[0]`: how far the eye will be from its place in the middle of its life, as a share of what a set may be wrong by, aside or up. */
const OFF = Float64Array.of(0, 0);
function offKept(H: Shelf, s: number, ahead: boolean): void {
  const N = H.now;
  const A = H.seats;
  const I = KEPT_IN;
  const seat = s * SEAT;
  let on = 0.5 - 0.5;
  if (ahead) on = Math.max(A[seat + S_AFTER], A[seat + S_LEAD] - (I[IN_NOW] - A[seat + S_BEGUN]));
  const x = I[IN_X] + N[N_VX] * on - A[seat + S_X];
  const y = I[IN_Y] + N[N_VY] * on - A[seat + S_Y];
  const z = I[IN_Z] + N[N_VZ] * on - A[seat + S_Z];
  OFF[0] = Math.max(Math.sqrt(x * x + z * z) / A[seat + S_WAY], Math.abs(y) / A[seat + S_UP]);
}

/** The next strip of the set being made, into the shelf's own `piece`, once the time gone asks for it: never more dots than the most a frame, all of one patch. */
function pieceKept(H: Shelf): void {
  const N = H.now;
  const I = KEPT_IN;
  const P = H.piece;
  const A = H.seats;
  const R = H.regions;
  const s = N[N_SEAT] | 0;
  const seat = s * SEAT;
  const gone = I[IN_NOW] - A[seat + S_BEGUN] + N[N_FRAME];
  const due = A[seat + S_DOTS] * Math.min(1, gone / Math.max(N[N_MAKE], 1e-3)) - A[seat + S_MADE];
  const g = (s * PATCHES + (A[seat + S_REGION] | 0)) * REGION;
  const rows = R[g + 3];
  const col = A[seat + S_COLUMN];
  const cols = Math.min(R[g + 2] - col, Math.ceil(R[g + 2] / stripsOf(R[g + 2], rows)));
  // (A strip takes the card as long as its longest walk does, however few dots stand beside that one, so a patch is drawn in as few as may be, and each waits until all of it
  // is due.)
  if (due < cols * rows && gone < N[N_MAKE]) return;
  const r = R[g + 7] | 0;
  P[0] = 1;
  P[1] = s;
  P[2] = A[seat + S_MADE] > 0 ? 0 : 1;
  P[3] = R[g] + col;
  P[4] = R[g + 1];
  P[5] = cols;
  P[6] = rows;
  P[7] = R[g + 4] + col * R[g + 6];
  P[8] = R[g + 5];
  P[9] = R[g + 6];
  P[10] = r;
  // The place it is looked from goes with the low layer's wind, so all its strips are of the clouds as they will stand at the set's moment.
  P[11] = A[seat + S_X] + (I[IN_LOW] - A[seat + S_LX]) - I[IN_X];
  P[12] = A[seat + S_Y] - I[IN_Y];
  P[13] = A[seat + S_Z] + (I[IN_LOW + 1] - A[seat + S_LZ]) - I[IN_Z];
  P[14] = H.from[r];
  P[15] = H.to[r];
  P[18] = -2;
  P[19] = -1;
  P[20] = I[IN_MIDDLE];
  P[21] = A[seat + S_TAU] - I[IN_TAU];
  P[22] = H.k;
  P[23] = H.k;
  P[24] = -2;
  P[25] = -1;
  P[26] = BORDER_NEVER;
  P[27] = 2 * BORDER_NEVER;
  P[28] = 0;
  const border = A[seat + S_FROM];
  if (H.k < 1) {
    P[16] = RING_STEP[r];
    P[17] = RING_GROW[r];
    if (r > 0) return;
    P[18] = H.from[0];
    P[19] = border;
    return;
  }
  P[16] = NEAR_STEP[r];
  if (A[seat + S_WET] > 0.5) P[16] = RAIN_STEP;
  P[17] = 0;
  P[18] = border * (1 - N[N_WIDTH]);
  P[19] = border;
  if (r === 0) {
    P[26] = H.to[0] - NEAR_FADE;
    P[27] = H.to[0];
    P[28] = 1;
  } else if (r === 1) {
    P[24] = H.from[1];
    P[25] = H.from[1] + NEAR_FADE;
  } else {
    P[26] = H.to[r] * (1 - N[N_WIDTH]);
    P[27] = H.to[r];
  }
}

/** How far the far shelf is ahead of the near one in the strips it had, each strip counted by how few of the frames its shelf asks for. */
const AHEAD = Float64Array.of(0);
/** The dots of the strips drawn in this frame. */
const DREW = Float64Array.of(0);
/**
 * The pass has drawn the strip that was asked for. Of a first set with half its dots, whose patches are small, another one is asked for in the same frame while the two are no more dots
 * than one of a whole set's may be: so the pass draws for as long as one is asked for.
 */
export function keptPieceDrawn(): void {
  const P = KEPT_PIECE;
  if (P[0] < 0.5) return;
  P[0] = 0;
  KEPT_SAYS[1] += 1;
  const H = P[22] > 0.5 ? NEAR : FAR;
  const N = H.now;
  const I = KEPT_IN;
  const s = P[1] | 0;
  const seat = s * SEAT;
  const A = H.seats;
  // How far the middle layer stood off its place against the low one, at the part's first strip and at its last.
  const q = (H.row + s * KEPT_LAY_ROWS + LAY_LAG + (P[10] | 0)) * 4;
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
  if (A[seat + S_COLUMN] >= H.regions[g + 2]) {
    A[seat + S_COLUMN] = 0;
    A[seat + S_REGION] += 1;
    if (isNone(H, A[seat + S_REGION] | 0)) A[seat + S_REGION] = KEPT_SECTORS;
    if (A[seat + S_REGION] >= PATCHES) {
      A[seat + S_WHOLE] = 1;
      KEPT_LAID[1] += 1;
      N[N_EASED] = 0;
      return;
    }
  }
  DREW[0] += P[5] * P[6];
  if (A[seat + S_HALF] < 0.5) return;
  H.piece[0] = 0;
  pieceKept(H);
  if (H.piece[0] > 0.5 && DREW[0] + H.piece[5] * H.piece[6] <= KEPT_TUNE.cap) for (let i = 0; i < PIECE_LANES; i++) P[i] = H.piece[i];
}

/** Whether the far sets have all of the far sky from where a near set ends, so that near ones may stand before them. */
function farStands(): boolean {
  const A = FAR.seats;
  let has = 0.5 - 0.5;
  for (let s = 0; s < KEPT_SEATS; s++) {
    const seat = s * SEAT;
    if (!(A[seat + S_SHARE] > 0)) continue;
    if (A[seat + S_FROM] !== NEAR_END) return false;
    has += A[seat + S_SHARE];
  }
  return has > 0.9999;
}
/** Whether any near set is seen. */
export const nearShown = (): boolean => isSeen(NEAR);
/** Whether there is any set at all, whole or in the making. */
export const keptStands = (): boolean => FAR.now[N_PHASE] !== NONE || NEAR.now[N_PHASE] !== NONE;

/** One shelf's frame: the eye's speed, whether its sets still stand for this sky, what is made, how far a change of sets has come; and the strip it asks for. Allocates nothing. */
function stepShelf(H: Shelf): void {
  const N = H.now;
  const I = KEPT_IN;
  const A = H.seats;
  const T = KEPT_USED;
  const from = T.from * 1000;
  H.piece[0] = 0;
  // The border the next set is to be made for (nought: none is wanted), and the nearest one of the sets there are, or of the first to come. (The far ones begin where the near ones
  // end for as long as any of those stands.)
  let want = I[IN_BORDER + H.k];
  let asked = keptAsked();
  if (H.k > 0) asked = asked && H.sheet[2] > 0;
  else if (I[IN_NEAR] > 0 || nearShown()) want = NEAR_END;
  N[N_LEAST] = BORDER_NEVER;
  if (N[N_PHASE] === NONE) {
    if (want > 0) N[N_LEAST] = want;
  } else {
    for (let s = 0; s < KEPT_SEATS; s++) {
      if (A[s * SEAT + S_WHOLE] > 0.5 || s === (N[N_SEAT] | 0)) N[N_LEAST] = Math.min(N[N_LEAST], A[s * SEAT + S_FROM]);
    }
  }
  const wet = I[IN_WET] > 0.5;
  limitsOf(H, N_LEAST, wet);
  N[N_FOR] = want;
  limitsOf(H, N_FOR, wet);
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
  const leapt = N[N_STARTED] > 0.5 && Math.abs(I[IN_TAU] - N[N_TAU]) > 0.5 * N[N_LIFE];
  const grown = Math.abs(I[IN_LEVEL] - N[N_LEVEL]);
  // (How long a frame takes: the shortest of the first three, one of which may be a hitch, and eased from there.)
  if (dt > 0 && N[N_STARTED] > 3.5) {
    if (dt < 0.25) N[N_FRAME] += (dt - N[N_FRAME]) * 0.05;
  } else if (dt > 0 && N[N_STARTED] > 0.5) {
    N[N_FRAME] = Math.min(dt, 0.25, N[N_STARTED] > 1.5 ? N[N_FRAME] : 0.25);
  }
  if (put) {
    N[N_VX] = 0;
    N[N_VY] = 0;
    N[N_VZ] = 0;
    N[N_SVX] = 0;
    N[N_SVZ] = 0;
    N[N_RATE] = 1;
    N[N_GROW] = 0;
  } else if (dt > 0) {
    const k = 1 - Math.exp(-dt / 0.25);
    N[N_VX] += (mx / dt - N[N_VX]) * k;
    N[N_VY] += (my / dt - N[N_VY]) * k;
    N[N_VZ] += (mz / dt - N[N_VZ]) * k;
    const slow = 1 - Math.exp(-dt);
    N[N_SVX] += (N[N_VX] - N[N_SVX]) * slow;
    N[N_SVZ] += (N[N_VZ] - N[N_SVZ]) * slow;
    if (!leapt) N[N_RATE] += ((I[IN_TAU] - N[N_TAU]) / dt - N[N_RATE]) * k;
    if (!leapt && grown < GROWN_LEAP) N[N_GROW] += (grown / dt - N[N_GROW]) * k;
  }
  // (A number eased toward nought never comes there: under this it stands.)
  if (Math.abs(N[N_VX]) + Math.abs(N[N_VY]) + Math.abs(N[N_VZ]) < 0.01) {
    N[N_VX] = 0;
    N[N_VY] = 0;
    N[N_VZ] = 0;
  }
  if (!(N[N_RATE] > 1e-4)) N[N_RATE] = 0;
  if (!(N[N_GROW] > 1e-4)) N[N_GROW] = 0;
  const day = I[IN_DAY] - N[N_DAY];
  const hour = Math.abs(day - Math.round(day));
  const behind = H.k < 1 || farStands();
  // Whether the sets still stand for this sky.
  if (!asked) letGo(H, 2);
  else if (I[IN_ANY] < 0.5) letGo(H, 1);
  else if (KEPT_SAYS[0] < 0.5) letGo(H, 8);
  else if (!behind) letGo(H, 12);
  else if (I[IN_VERSION] !== N[N_VERSION] || N[N_FROM] !== from || N[N_WIDTH] !== T.width || grown >= GROWN_LEAP) letGo(H, 3);
  else if (leapt && KEPT_VIEW[1] < 0.5) letGo(H, 10);
  else if (hour > 0.0007 + 0.001 * dt) letGo(H, 5);
  else if (N[N_LIFE] < N[N_RATE]) letGo(H, 6);
  // (No longer wanted, and the weather on its way to another sky: the walk has its clouds again in the first frame of it, while they are still those of the pictures.)
  else if (!(want > 0) && N[N_GROW] > 0) letGo(H, 11);
  N[N_FROM] = from;
  N[N_WIDTH] = T.width;
  N[N_VERSION] = I[IN_VERSION];
  if (N[N_WAIT] > 0) N[N_WAIT] = Math.max(0, N[N_WAIT] - dt);
  const can = asked && behind && I[IN_ANY] > 0.5 && KEPT_SAYS[0] > 0.5 && N[N_LIFE] >= N[N_RATE] && !(N[N_WAIT] > 0) && N[N_STARTED] > 2.5;
  // (As many strips as the last set took, or a guess of a whole sheet's before there was one.)
  let strips = N[N_STRIPS] + 0;
  if (!(strips > 0)) strips = Math.max(1, H.sheet[2] / KEPT_TUNE.cap);
  N[N_ALONE] = strips * N[N_FRAME];
  N[N_ASKS] = 0;
  N[N_KEEPS] = 1;
  if (want > 0) {
    paceKept(H, N_FOR);
    // (Whether sets can be begun for the rain's border was asked as it came on, and they go on by the wider limit from there, seen or not: the far ones first and the near ones after them take
    // seconds, and asked anew by the narrower in each frame of those, sets would be begun and put aside by turns.)
    const going = wet || isSeen(H);
    N[N_KEEPS] = keepsKept(H, going, !going) ? 1 : 0;
  }
  const keeps = N[N_KEEPS] > 0.5;
  if (can) {
    const s = N[N_SEAT] | 0;
    // The least a set takes to make, seconds: longer while the other shelf has its share of the strips.
    let least = N[N_ALONE] + 0;
    if (H.k > 0 || NEAR.now[N_PHASE] !== NONE) least = N[N_BOTH];
    if (N[N_PHASE] !== NONE) {
      // The set that is seen, or will be: far from where it was made for, it is worse than the walk's price. (One that is still in the making with none before it is seen by nobody, and
      // in fast flight stands far ahead.)
      const shown = N[N_PHASE] === MAKING && A[(1 - s) * SEAT + S_WHOLE] > 0.5 ? 1 - s : s;
      offKept(H, shown, false);
      if ((OFF[0] > 3 && A[shown * SEAT + S_WHOLE] > 0.5) || (put && OFF[0] > 1)) letGo(H, 4);
    }
    // The seat a set is begun in this frame (none: -1), and whether it is made as fast as the most dots a frame allow, the one that is seen being wrong already.
    let begin = -1;
    let hurry = true;
    // (None there: every cloud is walked till one is, so it is made as soon as it can be.)
    if (N[N_PHASE] === NONE) {
      if (want > 0) {
        if (keeps) begin = 0;
        else N[N_LET] = 13;
      }
    } else if (N[N_PHASE] === MAKING) {
      if (!(want > 0)) {
        // Pictures are no longer wanted: the one in the making is put aside, and the one that stands, where one does, stands alone from here.
        N[N_ASIDE] += 1;
        A[s * SEAT + S_WHOLE] = 0;
        N[N_PHASE] = NONE;
        if (A[(1 - s) * SEAT + S_WHOLE] > 0.5) {
          N[N_SEAT] = 1 - s;
          N[N_PHASE] = ALONE;
        }
      } else if (A[s * SEAT + S_WHOLE] > 0.5) {
        // (The first has no set to take the place of and is there at once: a small share of a thick cloud hides nearly as much as all of it, so shares of the pictures and of the
        // walk would be seen as every cloud twice, one through the other. So is one with another border than the set it takes the place of: the walk has a share between the two.)
        if (A[(1 - s) * SEAT + S_WHOLE] > 0.5 && A[(1 - s) * SEAT + S_FROM] === A[s * SEAT + S_FROM]) N[N_PHASE] = EASING;
        else {
          A[s * SEAT + S_SHARE] = 1;
          A[(1 - s) * SEAT + S_SHARE] = 0;
          A[(1 - s) * SEAT + S_WHOLE] = 0;
          N[N_PHASE] = ALONE;
        }
      } else if (A[s * SEAT + S_MADE] < 0.5 * A[s * SEAT + S_DOTS]) {
        // The eye turned or stopped, and will be nowhere near the place this one is made for: another in its stead, at once, or none where none can keep up.
        offKept(H, s, true);
        if (OFF[0] > COMES) {
          N[N_ASIDE] += 1;
          if (keeps) begin = s;
          else {
            N[N_PHASE] = NONE;
            if (A[(1 - s) * SEAT + S_WHOLE] > 0.5) {
              N[N_SEAT] = 1 - s;
              N[N_PHASE] = ALONE;
            }
          }
        }
      }
    }
    if (N[N_PHASE] === EASING) {
      const t = N[N_SEAT] | 0;
      stretchKept(H, N_LEAST);
      // (An eye that has sped up since eases faster; one that has slowed ends the change as it was begun.)
      if (N[N_PART] < N[N_EASE]) N[N_EASE] = N[N_PART];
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
      offKept(H, t, false);
      // (In a frozen sky, seen from the place it was made for, a set is right for as long as nothing moves.)
      const since = Math.abs(I[IN_DAY] - A[t * SEAT + S_DAY]);
      const still = OFF[0] < 0.01 && N[N_RATE] === 0 && Math.abs(I[IN_TAU] - A[t * SEAT + S_TAU]) < 0.25 && Math.abs(since - Math.round(since)) < 0.0003 && A[t * SEAT + S_FROM] === want;
      if (!(want > 0)) {
        // (None wanted after it: the walk has its clouds again at the moment this one was made for, when it is most like what is walked; at once where the clock stands or the eye is
        // far from its place.)
        if (I[IN_TAU] >= A[t * SEAT + S_TAU] || N[N_RATE] === 0 || OFF[0] > 1) letGo(H, 11);
      } else if (!still) {
        if (keeps) begin = 1 - t;
        else if (OFF[0] > STAYS) letGo(H, 13);
        hurry = OFF[0] > 1 || A[t * SEAT + S_HALF] > 0.5;
      }
    }
    // A set begun: for where the eye, the clouds' clock and the wind will have come by the middle of the time it stands alone. (Written out here, in what runs every frame: a
    // function that runs once a set is never compiled for that, and makes every number it works with.)
    if (begin >= 0) {
      const seat = begin * SEAT;
      A[seat + S_FROM] = want;
      A[seat + S_WET] = I[IN_WET];
      // (How far off its place it may stand: by its own border; how long till the next: by the nearer of its own and that of the set that stands.)
      A[seat + S_WAY] = N[N_FOR + 2];
      A[seat + S_UP] = N[N_FOR + 3];
      for (let k = 0; k < 4; k++) if (N[N_FOR + k] < N[N_LEAST + k]) N[N_LEAST + k] = N[N_FOR + k];
      stretchKept(H, N_LEAST);
      A[seat + S_HALF] = 0;
      if (least > FIRST_WAIT && A[(1 - begin) * SEAT + S_WHOLE] < 0.5) {
        A[seat + S_HALF] = 1;
        least *= 0.3;
      }
      // (A making that needs more than its part of the stretch has it off the easing's.)
      N[N_EASE] = Math.min(N[N_PART], Math.max(EASE_LEAST * N[N_STRETCH], N[N_STRETCH] - least));
      N[N_MAKE] = N[N_STRETCH] - N[N_EASE];
      if (hurry) N[N_MAKE] = Math.min(N[N_MAKE], least);
      const make = Math.max(N[N_MAKE], least);
      // (How long past the moment it is whole that middle comes: the next set takes as long to make as this one, and this one is eased in first, but for the first and one with a
      // border of its own, which is there at once and stands alone while the next is made at its ease.)
      let after = N[N_EASE] + 0.5 * make;
      if (A[(1 - begin) * SEAT + S_WHOLE] < 0.5 || A[(1 - begin) * SEAT + S_FROM] !== want) after = 0.5 * Math.max(N[N_STRETCH] - N[N_EASE], least);
      const lead = make + after;
      // (Never farther ahead than a set may be wrong by, since an eye that speeds up hard is not yet where its speed says; but at least by the time the making itself takes, or the sets
      // of a near sky would trail behind an eye in fast flight.)
      let on = lead + 0;
      const speed = Math.sqrt(N[N_VX] * N[N_VX] + N[N_VY] * N[N_VY] + N[N_VZ] * N[N_VZ]);
      const most = Math.max(1.5 * A[seat + S_WAY], speed * (1.5 * least + N[N_EASE]));
      if (speed * on > most) on = most / speed;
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
      planKept(H, begin);
    }
    if (N[N_PHASE] === MAKING) pieceKept(H);
  }
  N[N_NOW] = I[IN_NOW];
  N[N_X] = I[IN_X];
  N[N_Y] = I[IN_Y];
  N[N_Z] = I[IN_Z];
  N[N_DAY] = I[IN_DAY];
  N[N_TAU] = I[IN_TAU];
  N[N_LEVEL] = I[IN_LEVEL];
  if (N[N_STARTED] < 4) N[N_STARTED] += 1;
}

/** One shelf's sets into the laying's rows; and, where it is the `first` to be met along a look, into the border and its two places, which go with the low wind as the pictures' clouds do. */
function layShelf(H: Shelf, first: boolean): void {
  const I = KEPT_IN;
  const A = H.seats;
  const B = BORDER_IN;
  const L = KEPT_LAY;
  for (let s = 0; s < KEPT_SEATS; s++) {
    const seat = s * SEAT;
    const b = 2 + 3 * s;
    const q = (H.row + s * KEPT_LAY_ROWS) * 4;
    // (Shown as nothing, a set has the clouds it stands for and lays none of them.)
    let share = A[seat + S_SHARE];
    if (KEPT_VIEW[0] === 1) share = 0;
    L[q + 3] = share;
    if (KEPT_VIEW[0] > 1.5) L[q + 3] = 0;
    if (first) {
      B[b] = 0;
      B[b + 1] = 0;
      B[b + 2] = share;
      B[9 + s] = 0;
    }
    if (!(share > 0)) continue;
    KEPT_LAID[0] = 1;
    const dx = I[IN_LOW] - A[seat + S_LX];
    const dz = I[IN_LOW + 1] - A[seat + S_LZ];
    const climb = CLOUD_SCALE[0] * SHEET_LAYER[7] * (I[IN_TAU] - A[seat + S_TAU]);
    const up = KEPT_TUNE.rise * climb;
    const x = A[seat + S_X] + dx - I[IN_X];
    const z = A[seat + S_Z] + dz - I[IN_Z];
    L[q] = -x;
    L[q + 1] = I[IN_Y] - A[seat + S_Y] - up;
    L[q + 2] = -z;
    L[q + 4] = I[IN_MID] - A[seat + S_MX] - dx;
    L[q + 5] = I[IN_MID + 1] - A[seat + S_MZ] - dz;
    L[q + 6] = up;
    L[q + 7] = KEPT_VIEW[2];
    // (The dome's clouds go up with the whole of the climb.)
    if (H.k > 0) L[q + 4 * KEPT_LAY_GUESS + 3] = climb - up;
    if (!first) continue;
    B[b] = x;
    B[b + 1] = z;
    // (Two of a shelf are seen together only while they have one border: `stepShelf`.)
    B[0] = A[seat + S_FROM];
    B[9 + s] = A[seat + S_Y] + (H.k > 0 ? climb : up) - I[IN_Y];
  }
}

/**
 * The frame: both shelves stepped; then the border, its two places and their shares (`BORDER_IN`, so before `borderStep`), the strip asked for and what the laying reads. Allocates
 * nothing.
 */
export function keptStep(): void {
  const B = BORDER_IN;
  const P = KEPT_PIECE;
  P[0] = 0;
  DREW[0] = 0;
  KEPT_LAID[0] = 0;
  stepShelf(FAR);
  stepShelf(NEAR);
  // The strip of the frame: that of the shelf that asks for one; where both do they take turns, by the share of the frames each needs to be in time, which is what `paceKept` counts on.
  // (By which set is the later, the far one would have every strip while two near ones went by.) One that asks for none saves up no turns.
  let of = FAR;
  if (NEAR.piece[0] > 0.5 && (FAR.piece[0] < 0.5 || AHEAD[0] > 0)) of = NEAR;
  if (of.piece[0] > 0.5) {
    // (A first set asks for all of them: until it is whole every cloud is walked.)
    const each = 1 / (isSeen(of) ? Math.max(of.now[N_ASKS], 1e-3) : 1);
    if (of.k > 0) AHEAD[0] -= each;
    else AHEAD[0] += each;
  }
  if (NEAR.piece[0] < 0.5 && AHEAD[0] > 0) AHEAD[0] = 0;
  if (FAR.piece[0] < 0.5 && AHEAD[0] < 0) AHEAD[0] = 0;
  if (of.piece[0] > 0.5) for (let i = 0; i < PIECE_LANES; i++) P[i] = of.piece[i];
  // Where the walk ends: at the near sets where any stands, else at the far ones, else nowhere.
  const near = nearShown();
  B[0] = 0;
  B[1] = KEPT_USED.width;
  B[8] = near ? 1 : 0;
  B[11] = near ? NEAR_LOOK : -1;
  layShelf(FAR, !near);
  layShelf(NEAR, near);
}

/** How fast the eye goes, metres a second, as the sets' own places are worked out by it, into `out[at]`. */
export function keptSpeedInto(out: Float64Array, at: number): void {
  const N = FAR.now;
  out[at] = Math.sqrt(N[N_VX] * N[N_VX] + N[N_VY] * N[N_VY] + N[N_VZ] * N[N_VZ]);
}

/** The pictures as the console says them (`__debug.clouds().kept`). */
export function keptReport(): Record<string, unknown> {
  if (!keptAsked()) return { sets: 'none kept: all the clouds are walked' };
  const of = (H: Shelf): Record<string, unknown> => {
    const N = H.now;
    const A = H.seats;
    const set = (s: number): Record<string, unknown> => {
      const o = s * SEAT;
      return {
        set: A[o + S_COUNT],
        share: +A[o + S_SHARE].toFixed(4),
        from: A[o + S_FROM] / 1000,
        whole: A[o + S_WHOLE] > 0.5,
        made: A[o + S_DOTS] > 0 ? +(A[o + S_MADE] / A[o + S_DOTS]).toFixed(3) : 0,
        dots: A[o + S_DOTS],
        dotsADegree: +A[o + S_SHARP].toFixed(1),
        patchesForStorms: A[o + S_TALL],
        strips: A[o + S_STRIPS],
        offPlace: Math.round(Math.sqrt((N[N_X] - A[o + S_X]) ** 2 + (N[N_Z] - A[o + S_Z]) ** 2)),
        offUp: Math.round(N[N_Y] - A[o + S_Y]),
        offMoment: +(N[N_TAU] - A[o + S_TAU]).toFixed(2),
      };
    };
    return {
      phase: ['no set yet: all walked', 'the next set is being made', 'one set gives way to the next', 'one set stands alone'][N[N_PHASE]],
      stretch: { all: +N[N_STRETCH].toFixed(2), making: +N[N_MAKE].toFixed(2), easing: +N[N_EASE].toFixed(2) },
      keepsUp: N[N_KEEPS] > 0.5,
      sheet: { wide: H.sheet[0], high: H.sheet[1], MB: +((H.sheet[2] * 16 * KEPT_SEATS) / 1e6).toFixed(0) },
      seats: [set(0), set(1)],
      begun: N[N_SETS],
      putAside: N[N_ASIDE],
      letGo: { times: N[N_LETS], last: KEPT_LET_WORDS[N[N_LET]] },
    };
  };
  const N = FAR.now;
  return {
    ...of(FAR),
    show: KEPT_SHOWS[KEPT_VIEW[0]],
    held: KEPT_VIEW[1] > 0.5,
    speed: +Math.sqrt(N[N_VX] ** 2 + N[N_VY] ** 2 + N[N_VZ] ** 2).toFixed(1),
    near: KEPT_NEAR_SHEET[2] > 0 ? { ...of(NEAR), rain: NEAR.seats[(NEAR.now[N_SEAT] | 0) * SEAT + S_WET] > 0.5 } : 'no room asked for',
    strips: KEPT_SAYS[1],
    border: { from: BORDER_NOW[0], to: BORDER_NOW[1] },
  };
}

/** The tests' own reads of what is kept between frames (never the game's): the far shelf's, and the near one's beside them. */
export const KEPT_STATE = { SEATS: FAR.seats, SEAT, REGIONS: FAR.regions, REGION, NOW: FAR.now, NEAR, PLAN_HIGH, PHASE: { NONE, MAKING, EASING, ALONE }, S_TAU, S_SHARE, S_WHOLE, S_DOTS, S_MADE, S_COUNT, S_SHARP, S_TALL, S_STRIPS, S_X, S_Y, S_Z, S_LX, S_LZ, S_FROM, S_WAY, S_UP, S_WET, S_HALF, N_SEAT, N_MAKE, N_EASE, N_STRETCH, N_SETS, N_ASIDE, N_LETS, N_LET, N_PHASE, N_KEEPS, N_WORST, N_STRIPS, N_FRAME } as const;
/** All of it as at the start (the tests', a new world's). */
export function keptForget(): void {
  keptDialsTake();
  for (const H of [FAR, NEAR]) {
    H.seats.fill(0);
    H.now.fill(0);
    H.piece.fill(0);
  }
  KEPT_LAY.fill(0);
  KEPT_PIECE.fill(0);
  KEPT_LAID[0] = 0;
  KEPT_LAID[1] += 1;
  AHEAD[0] = 0;
}
keptSheetLay();
