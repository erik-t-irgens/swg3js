// The storm table (pass 3's shape rebuild, step 3, part 2; the brief `A:\swg3js\port\pass3-design\shape-rebuild\storm-life.md`):
// where each storm of a storm layer stands, when it was born, how strong it is, and where it is in its life, worked on the CPU as a
// pure function of the world's seed, the shared clock, the schedule's level and the place (but for a level held on this machine), so
// every player sees the same storm at the same age. Read by the run (each frame), the map's compute (part 3: the table's storage
// layout, laid out by cell, made once at its most), the twins, the lab and the console.
//
//   - Slots: each layer holding cumulonimbus has its own table on a square lattice in its own drifting frame (the run's full drift),
//     salted by its own seed and the world's. A cell's side is the square root of 20,000 km² over "Storms at most" (two slots a cell:
//     40 km at its start of 12.5 per 10,000 km²), the scale times it. Each cell holds two slots half an epoch apart, each with its own
//     phase (as `cloudMap.ts`' `living` gives a lattice point its own). An epoch is a storm's whole life, "Storm lifetime".
//   - Each slot's storm, from a hash of (world seed, layer, cell, slot, epoch) alone (the map's PCG): its place in the cell, its
//     strength (one plus or minus "Storms differ"), and whether it is born: its draw under its potential.
//   - The potential: the layer's cumulonimbus share (by level, eased between whole levels as the map eases its cuts; a layer of
//     cumulonimbus alone, a storm deck, its own share by level) at the storm centre's level at its birth step: the birth step's level
//     (the schedule's, so a browser joining an hour later works out the same; or the frame's own while the level is held or forced on
//     this machine) plus the map's own weather field there (`weatherFieldKept`), read with the wetness of that level. Fixed for the
//     storm's life, so nothing pops; a higher share is a superset of storms (the same draw under a higher bar).
//   - The clock (`lifeClockInto`'s rule: a wrapped whole number and a fraction): the age a share of the life. Growing: the top climbs
//     from the stand-in's top (towering's column in that deck) at "Tower rise" times the strength (times 130 over the lifetime: his
//     answer 2) toward the world's ceiling; never longer than the growing-and-mature part, so a storm still climbing at its end never
//     meets the ceiling (a failed storm, raining out from where its top stands). Mature from the ceiling moment, then raining out, then
//     lingering: the three parts' weights normalised to one, so at any lifetime a storm passes through the same stages in the same
//     proportions. The anvil (its radius and streaming) is counted from the ceiling moment, its axis frozen there (the layer's wind
//     heading then, turned by the layer's own turn).
//   - The frame's path: ages every frame; presence worked when a slot's epoch turns, the window moves a cell or a dial moves, with a
//     fixed share of the window walked every frame besides, so that code stays hot (the lesson: code run now and then is unoptimised
//     and makes every number). Kept arrays; nothing made.
//
// Pure: no three, no DOM.
import { BORDER_NOW } from './cloudBorder.ts';
import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_LEVELS, CLOUD_MAP_RINGS, CLOUD_TYPE_TUNE, levelMixInto, type CloudLayer } from './cloudLayers.ts';
import { CLOUD_MAP_TUNE, FIELD_AT, FIELD_IN, weatherFieldKept } from './cloudMap.ts';
import { CLOUD_SCALE, CLOUD_SCALE_RANGE } from './cloudScale.ts';
import { CB_TYPE, DECK_TOP, STORM_ANVIL, STORM_BAND, STORM_BAND_IN, STORM_NEAR, STORM_ONLY, STORM_RANGE, STORM_SPEED_LIFE, STORM_TUNE, STORM_WALKED, STORM_WALKED_BAND, STORM_WORLD } from './cloudStorm.ts';
import { STEP_SECONDS } from '../../world/weatherSchedule.ts';

/** The read's reach in cells either side (part 3's slice: an egg longer than this fades over its last tenth): 6, 13 by 13 cells. */
export const STORM_REACH_CELLS = 6;
/** The far ring's half-span, metres (what the slice covers): the table's window is this plus the reach, either side. */
const HALF_SPAN = CLOUD_MAP_RINGS.far.span / 2;
/** A cell's side at the dials' ends: the smallest scale and the most storms (the window's most cells). */
const SIDE_LEAST = CLOUD_SCALE_RANGE[0] * Math.sqrt(2e10 / STORM_RANGE.most[1]);
/** The window's most cells either side of its middle cell, and its most cells a side (the table made once at its most). */
export const STORM_HALF_MOST = Math.ceil(HALF_SPAN / SIDE_LEAST) + STORM_REACH_CELLS;
export const STORM_CELLS_MOST = 2 * STORM_HALF_MOST + 1;
/** Two slots a cell. */
export const STORM_SLOTS = 2;

/**
 * The table's storage layout (part 3's map compute reads it; the CPU writes it): `STORM_SLOT_FLOATS` 32-bit floats a slot, laid out by
 * cell (cell (ix, iz) at (iz mod N, ix mod N), its two slots side by side), one page of N² slots a layer, N `STORM_CELLS_MOST`, every
 * layer's page whether it holds storms or not (made once):
 *   [0] the storm's core x, metres from the camera; [1] its z;
 *   [2] its age, a share of its life (0 born, 1 gone), or -1 where the slot holds no storm;
 *   [3] its strength (one plus or minus "Storms differ"); [4] the share of its life at which its top meets the ceiling (2: it never does);
 *   [5] its anvil's axis, x, frozen at that moment; [6] its z; [7] its top now, world y.
 */
export const STORM_SLOT_FLOATS = 8;
export const STORM_PAGE_FLOATS = STORM_CELLS_MOST * STORM_CELLS_MOST * STORM_SLOTS * STORM_SLOT_FLOATS;
export const STORM_TABLE = new Float32Array(CLOUD_LAYER_MAX * STORM_PAGE_FLOATS);
/** The table's bytes (the report's). */
export const STORM_TABLE_BYTES = STORM_TABLE.byteLength;

/** What the CPU keeps of each slot (doubles): its cell, epoch, phase, the draws, the potential and level it was born at, its moments. */
const CPU_FLOATS = 16;
const C_CX = 0;
const C_CZ = 1;
const C_EPOCH = 2;
const C_PHASE = 3;
const C_BORN = 4;
const C_FX = 5;
const C_FZ = 6;
const C_STRENGTH = 7;
const C_POTENTIAL = 8;
const C_LEVEL = 9;
const C_CEIL = 10;
const C_AX = 11;
const C_AZ = 12;
const C_DRAW = 13;
const C_FORCED = 14;
/** Which shape the storm wears: 0 our own storm's, 1 on a made shape's number in the list (`cloudHeroRun.ts`' `HERO_SHAPES`): the stand's own say (`STORM_STAND`), nought in every other slot. */
const C_SHAPE = 15;
const STORM_CPU = new Float64Array(CLOUD_LAYER_MAX * STORM_CELLS_MOST * STORM_CELLS_MOST * STORM_SLOTS * CPU_FLOATS).fill(Number.NaN);

/**
 * What the run hands the table each frame for each layer (`STORM_IN_FLOATS` numbers a layer, written field by field):
 *   [0] 1 where the layer holds cumulonimbus at any level (it has a table), else 0;
 *   [1] its full drift x, [2] z (world metres, never wrapped: its frame); [3] the cosine of its turn, [4] its sine; [5] its drift factor;
 *   [6] the stand-in's top, world y (towering's column in the deck from the layer's base: its thickness over the deck's tallest type's
 *       times the deck's thickness, at the scale), where a storm's climb starts;
 *   [7] its seed; [8..12] its cumulonimbus share at each whole level (the potential's rows).
 */
export const STORM_IN_FLOATS = 13;
export const STORM_IN = new Float64Array(CLOUD_LAYER_MAX * STORM_IN_FLOATS);

/** The frame's inputs, a kept record (fields: no number crosses a call). */
export class StormFrameIn {
  /** The shared clock's seconds. */
  tau = 0.5;
  /** The camera's world place. */
  camX = 0.5;
  camZ = 0.5;
  /** The clouds' ground, world y. */
  groundY = 0.5;
  /** Where the frame's level comes from: 0 the schedule's, 1 the weather's own, 2 held (the run's `levelFrom`). */
  levelFrom = 0;
  /** The frame's level as it stands (what every slot reads while it is held or forced). */
  levelNow = 0.5;
  /** The world's seed (the weather field's salts and the storms' own). */
  worldSeed = 0;
  /** The stack's version (a change re-works every slot's presence). */
  version = 0;
}
export const STORM_FRAME_IN = new StormFrameIn();

/** The schedule's level at a step (`CloudSchedule`'s form: `askStep`, `levelAsked`, `asked`), the run's own. */
export interface StepLevels {
  askStep: number;
  asked: number;
  levelAsked(): void;
}
/** The heading's walk at a moment (`CloudDrift`'s form: `askT`, `headingAsked`, `askSx`, `askCz`), the run's own. */
export interface HeadingAt {
  askT: number;
  askSx: number;
  askCz: number;
  headingAsked(): void;
}

/**
 * The one storm that stands where it is told to, in slot 0 of the cell that holds its place, and who tells it. By hand (`clouds({ storm: { at, age } })`, the lab's
 * Shape, Stand it and Storm age): held at its age, local, never shared; cleared by `clouds({ storm: null })`, a reset and the lab's close. Or by the weather, its
 * big storm (`cloudHeroWeather.ts`), whose age runs and which every player has alike; the hand's stands in its place while there is one. [0] nought: none, 1 the
 * hand's, 2 the weather's; [1] layer, [2] x, [3] z (the layer's frame), [4] age (a share), [5] axis x, [6] axis z (frozen), [7] the shape it wears (0 our own
 * storm's, else a made shape's number: `clouds({ storm: { shape } })`), [8] its own number, whole and under 2^24: one for the hand's, the weather's by its rain.
 */
export const STORM_STAND = new Float64Array([0, 0, 0, 0, 0.3, 1, 0, 0, 1]);
/** Who told the stand (`STORM_STAND[0]`). */
export const STOOD_BY_HAND = 1;
export const STOOD_BY_WEATHER = 2;
/** The storm the stand says let go, whoever stood it. */
export function stormLetGo(): void {
  STORM_STAND[0] = 0;
  STORM_STAND[7] = 0;
  STORM_STAND[8] = 1;
}

/**
 * The weather's big storms, written by who keeps them (`cloudHeroWeather.ts`), which reads the one that lives now out of them, and read here by the common storms that
 * make way for them (`makeWay`): in `STORM_CLEAR` nine numbers a storm, the shared seconds it is born at and gone at, its place x and z in its layer's frame, its axis
 * x and z, the shape it wears, and the shared seconds it is grown at and begins to rain out at, which are its rain's first and last; in `STORM_CLEAR_IN` [0] how many the
 * common storms make way for (none while the weather brings none), [1] their layer, [2] how far round each no storm is born while it lives (metres), [3] a count moved
 * whenever the rows say another thing of a storm that may be living now, so every slot is worked again. With none, every number of the table is what it is without them,
 * to the bit. (Room for half as many again as a year of any world's weather ever laid at once, which was twenty.)
 */
export const STORM_CLEAR_FLOATS = 9;
export const STORM_CLEAR_MOST = 32;
export const STORM_CLEAR = new Float64Array(STORM_CLEAR_MOST * STORM_CLEAR_FLOATS);
export const STORM_CLEAR_IN = new Float64Array(4);

/**
 * A storm that wears a made shape (a hero storm, `cloudHero.ts`). The run says which shape is drawn this frame before the table's step (`STORM_HERO_IN`: [0] its
 * number, 0 none; [1] the circle round its core that holds all of it, metres, and [2] its top, world y, as they stood the frame before), and the table answers with
 * the nearest storm that wears it (`STORM_HERO`): [0] its layer, or -1 where none stands; [1] its core x and [2] z, metres from the camera; [3] its age; [4] its
 * strength; [5] its axis x, [6] z; [7] its own seed, nought to one, the same for all its life; [8] its slot in its layer's page; [9] how far off its core is;
 * [10] its row in the storm list, or -1 past the list's reach; and the moments of its life as shares of it, by which its age is read (`cloudHero.ts`' `HERO_AGE`):
 * [11] its top meets the ceiling (2: at its own climb it never would), [12] it begins to rain out, [13] how long that takes. In that slot our own tower, anvil and
 * base step aside (`cloudStormSlice.ts`); a farther storm of the same shape is drawn as our own storms are.
 */
export const STORM_HERO_IN = new Float64Array(3);
export const STORM_HERO = new Float64Array([-1, 0, 0, 0, 1, 1, 0, 0, 0, 0, -1, 0.12, 0.385, 0.154]);
/**
 * The storms living in the tables' windows that wear a made shape, whichever, drawn in it or not: [0] how many (with none, and none the weather may bring, no program of
 * one is made: `cloudHeroRun.ts`' `heroWanted`), and of the nearest of them [1] its layer, [2] its slot in that layer's page, one on, and [3] how far off its core is.
 * Its rain comes down beside it (`cloudStormSlice.ts`' `RAIN_SLOT`) whether the shape is drawn or our own storm stands for it.
 */
export const STORM_WORN = new Float64Array(4);

/**
 * The storm list, read by the lightning (`cloudFlash.ts`) and the report, and there for later passes (the outflow, the far shadow): each living storm within the storm reach of
 * the camera, `STORM_LIST_FLOATS` numbers each, camera-relative: [0] layer, [1] x, [2] z, [3] age, [4] stage (1 growing, 2 mature, 3
 * raining out, 4 lingering), [5] strength, [6] top (world y), [7] its anvil's half-width across the wind, [8] downwind half-length,
 * [9] upwind half-length (nought before the ceiling moment and for a failed storm), [10] axis x, [11] axis z, [12] its own number, whole and under 2^24, the same all
 * its life and for every player, [13] one for the storm the stand says, else nought. How many: `STORM_LIST_N[0]`.
 * A storm drawn in a made shape tells that shape's own top and lengths ([6] to [9], `cloudHeroRun.ts`' `heroListInto`).
 * Its most is room for every storm "Storms at most" allows within 135 km in six storm layers: none is ever dropped at the storm reach.
 */
export const STORM_LIST_FLOATS = 14;
export const STORM_LIST_MOST = 2048;
export const STORM_LIST = new Float64Array(STORM_LIST_MOST * STORM_LIST_FLOATS);
export const STORM_LIST_N = new Float64Array(1);
/** Each layer's living storms in its window this frame (a storm layer stays one while any lives: a lingering anvil never vanishes as the level falls). */
export const STORM_ALIVE = new Float64Array(CLOUD_LAYER_MAX);

/**
 * The table's state, a kept record: each layer's window (its middle cell and its half-width in cells, the cell's side), the round of
 * the fixed walk, and what the presences were worked at (a change of any re-works the window).
 */
export class StormTableState {
  readonly midX = new Float64Array(CLOUD_LAYER_MAX).fill(Number.NaN);
  readonly midZ = new Float64Array(CLOUD_LAYER_MAX).fill(Number.NaN);
  readonly half = new Float64Array(CLOUD_LAYER_MAX);
  readonly side = new Float64Array(CLOUD_LAYER_MAX);
  /** The next slot the fixed walk takes, each layer's. */
  readonly walk = new Float64Array(CLOUD_LAYER_MAX);
  /** What the presences were worked at: the dials, the ceiling, the scale, the stack's version, the level's source and level, the stand. */
  readonly key = new Float64Array(24).fill(Number.NaN);
  /** Slots whose presence was worked this frame (the report's and the tests'). */
  worked = 0;
  /** Part 3: how many times every slot's presence was worked afresh (a dial, the stand, the level's source, the stack): the slice is then written whole. */
  version = 0;
  /** The reach in metres (the longest egg the dials allow, the strongest storm's), and in cells (held to `STORM_REACH_CELLS`). */
  reachM = 0.5;
  reachCells = 0;
}
export const STORM_STATE = new StormTableState();

/** Slots whose presence the fixed walk works every frame in each layer, whatever turned (the hot path's share). */
export const STORM_WALK_PER_FRAME = 64;

/** A storm's draws and its clock (the walk's kept record: no number crosses a call). */
const W = new Float64Array(26);
const W_LIFE = 0;
const W_G = 1;
const W_R = 2;
const W_SPEEDK = 3;
const W_CEILY = 4;
const W_LI = 5;
const W_LF = 6;
const W_SIDE = 7;
const W_AGE = 8;
const W_EPOCH = 9;
const W_TOP = 10;
const W_RISE = 11;
const W_CSHARE = 12;
const W_LEVEL = 13;
const W_FRESH = 14;
/** The ease past the storm reach ("Storms come in over"), world metres. */
const W_EASE = 15;
/** Part 5: the top a storm near raises its layer's band toward (its top now, or the ceiling and its dome where its anvil stands). */
const W_TOPB = 16;
/** Part 5: an anvil storm's near test, worked in kept slots (its along and across distances, the egg's length that side and then how far it reaches toward the camera). */
const W_AL = 17;
const W_AC = 18;
const W_LEN = 19;
/** How near a storm's nearest cloud stands (one within the storm reach, nought past the ease), and how far off its core is, metres. */
const W_CLOSE = 20;
const W_DIST = 21;
/** The strength a climb is worked for (`climbShare`). */
const W_STRONG = 22;
/** The shared seconds a storm is born at (`makeWay`). */
const W_BIRTH = 23;
/**
 * How much nearer than the storm reach the clouds that are walked have their storms (`cloudBorder.ts`' `BORDER_NOW`), in eases (nought with no border: the walk's storms are then
 * all of them); and `W_CLOSE` said by that distance: one and more where some cloud of the storm stands within it. There is no ease past it: the walk draws nothing there, so a
 * storm that comes over it shows no more than it did.
 */
const W_GAP = 24;
const W_WALKED = 25;
/** A slot's cell handed to the walk's helpers (a kept record: no number crosses a call). */
const SLOT_IO = new Float64Array(2);
/** The hashes' words (the map's PCG on 32-bit words in place, pcgU: no hash crosses a call). */
const HU = new Uint32Array(4);
/** PCG of HU[0] into HU[0] (cloudMap.ts' pcg, the same bits). */
function pcgU(): void {
  const v = HU[0];
  const state = (Math.imul(v | 0, 747796405) + 2891336453) >>> 0;
  const word = Math.imul(((state >>> ((state >>> 28) + 4)) ^ state) | 0, 277803737) >>> 0;
  HU[0] = (word >>> 22) ^ word;
}

/** The share of a level's wetness, the run's own rule (`CloudRun.frame`'s `sf.wet`), into `WET_IO[1]` from `WET_IO[0]`. */
export const WET_IO = new Float64Array(2);
export function levelWetKept(): void {
  const T = CLOUD_MAP_TUNE;
  const wt = Math.min(1, Math.max(0, (WET_IO[0] - T.wetFrom) / Math.max(0.01, T.wetFull - T.wetFrom)));
  WET_IO[1] = wt * wt * (3 - 2 * wt);
}

/**
 * A layer's storm inputs that hold while its stack does (the potential's rows, the stand-in's column share), from its record, into
 * `STORM_IN` at layer `i` (the run's, when the stack is packed): its cumulonimbus share at each whole level (`levelMixInto`'s cuts by
 * the slot that holds it; a layer of cumulonimbus alone its own share by level, clamped to one), and whether it holds any. Allocates
 * nothing; not a frame's path.
 */
const MIX_AT = new Float64Array(3);
export function stormLayerRowsInto(L: CloudLayer, i: number): void {
  const o = i * STORM_IN_FLOATS;
  const cb = L.types.indexOf('cumulonimbus');
  STORM_IN[o] = cb >= 0 && L.on ? 1 : 0;
  // The check of step 3: a storm deck (cumulonimbus alone, no cloud of its own at any level, no swing by the hour) is drawn by its storms
  // alone (`cloudStorm.ts`' `STORM_ONLY`).
  STORM_ONLY[i] = L.types.length === 1 && cb === 0 && L.cover.every((c) => !(c > 0)) && L.diurnal === 0 ? 1 : 0;
  let thMax = 1;
  for (const t of L.types) thMax = Math.max(thMax, CLOUD_TYPE_TUNE[t].thickness);
  // The stand-in's column share (towering's thickness over the deck's tallest), held to one; the frame makes it world y (stormLayersFrameInto).
  STORM_IN_SHARE[i] = Math.min(1, CLOUD_TYPE_TUNE.towering.thickness / thMax);
  STORM_IN[o + 7] = L.seed;
  for (let k = 0; k < CLOUD_LEVELS; k++) {
    let s = 0;
    if (cb >= 0 && L.types.length === 1) s = Math.min(1, Math.max(0, L.levelShares ? L.levelShares[0][k] : 1));
    else if (cb >= 0) {
      levelMixInto(L, k, MIX_AT, 0);
      // The slot's share from the cuts (`mixWeights`' order: 0 the first type, the second's between the cuts, the third's past them).
      s = cb === 0 ? MIX_AT[0] : cb === 1 ? (L.types.length > 2 ? MIX_AT[1] - MIX_AT[0] : 1 - MIX_AT[0]) : 1 - MIX_AT[1];
    }
    STORM_IN[o + 8 + k] = Math.max(0, s);
  }
}

/** Every slot of a layer's page emptied (its records and its storage). */
export function stormPageClear(layer: number): void {
  const n = STORM_CELLS_MOST * STORM_CELLS_MOST * STORM_SLOTS;
  STORM_CPU.fill(Number.NaN, layer * n * CPU_FLOATS, (layer + 1) * n * CPU_FLOATS);
  for (let k = 0; k < n; k++) {
    const g = (layer * n + k) * STORM_SLOT_FLOATS;
    STORM_TABLE.fill(0, g, g + STORM_SLOT_FLOATS);
    STORM_TABLE[g + 2] = -1;
  }
}

/** The life's parts (shares, summing to one) and the speeds' factor (130 over the lifetime), into `W`. */
function lifeParts(): void {
  const T = STORM_TUNE;
  const sum = T.grow + T.rainOut + T.linger;
  const s = sum > 0 ? sum : 1;
  W[W_LIFE] = Math.max(1, T.life) * 60;
  W[W_G] = T.grow / s;
  W[W_R] = T.rainOut / s;
  W[W_SPEEDK] = STORM_SPEED_LIFE / Math.max(1, T.life);
}

/**
 * The longest egg the dials allow (the strongest storm, meeting its ceiling at once, its anvil spreading and streaming to the end of
 * its life), metres: the read's reach (part 3's slice), and in cells held to `STORM_REACH_CELLS`; into `STORM_STATE`.
 */
function reachNow(): void {
  const side = W[W_SIDE] > 0 ? W[W_SIDE] : 1;
  const T = STORM_TUNE;
  lifeParts();
  const k = W[W_SPEEDK];
  const L = W[W_LIFE];
  const sc = CLOUD_SCALE[0];
  const R = sc * (500 * T.width + T.spread * k * L);
  const down = R + sc * T.stream * k * L;
  STORM_STATE.reachM = down;
  STORM_STATE.reachCells = Math.min(STORM_REACH_CELLS, Math.ceil(down / Math.max(side, 1)));
}

/**
 * The table's step for this frame (the run's): every storm layer's window, its slots' presence where an epoch turned, the window moved
 * or a dial moved (and the fixed walk), every living storm's age, top and place from the camera, the list. `levels` the schedule's level
 * at a step (the run's own), `heading` the heading's walk at a moment (the run's drift). Allocates nothing.
 */
export function stormTableStep(levels: StepLevels, heading: HeadingAt): void {
  const F = STORM_FRAME_IN;
  const S = STORM_STATE;
  const T = STORM_TUNE;
  const K = S.key;
  S.worked = 0;
  STORM_LIST_N[0] = 0;
  STORM_HERO[0] = -1;
  STORM_WORN[0] = 0;
  STORM_ALIVE.fill(0);
  // The check of step 3: each layer's storms near and its band's top from its own (the run's `STORM_BAND_IN`), raised by `writeSlot`.
  STORM_NEAR.fill(0);
  STORM_BAND.set(STORM_BAND_IN);
  // (And the same by the storm distance of the clouds that are walked.)
  STORM_WALKED.fill(0);
  STORM_WALKED_BAND.set(STORM_BAND_IN);
  lifeParts();
  // A change in anything the presences are worked from re-works every slot in the window (a moved dial's cost, never a steady frame's).
  let fresh = 0;
  if (K[0] !== T.most || K[1] !== T.differ || K[2] !== T.life || K[3] !== T.grow || K[4] !== T.rise || K[5] !== T.rainOut || K[6] !== T.linger || K[7] !== STORM_WORLD[0] || K[8] !== CLOUD_SCALE[0] || K[9] !== F.version || K[10] !== F.levelFrom || K[15] !== F.worldSeed || K[16] !== T.on || K[19] !== STORM_CLEAR_IN[3]) fresh = 1;
  // The stand moved: one stood, moved or let go by hand re-works every slot too, so it is there whole at once; the weather's own is born and gone in play, with
  // nothing yet and nothing left of it to see, and re-works its own two slots alone.
  if (K[11] !== STORM_STAND[0] || K[12] !== STORM_STAND[1] || K[13] !== STORM_STAND[2] || K[14] !== STORM_STAND[3] || K[18] !== STORM_STAND[7]) {
    if (K[11] === STOOD_BY_HAND || STORM_STAND[0] === STOOD_BY_HAND) fresh = 1;
    if (K[11] === STOOD_BY_WEATHER) slotAgain(K, 12);
    if (STORM_STAND[0] === STOOD_BY_WEATHER) slotAgain(STORM_STAND, 1);
  }
  // A level held or forced on this machine that jumps (a hold reached at once, the bench's) is read at once; one easing at the
  // weather's rate is read by the walk as it goes.
  if (F.levelFrom > 0.5 && !(Math.abs(K[17] - F.levelNow) < 0.05)) fresh = 1;
  K[0] = T.most;
  K[1] = T.differ;
  K[2] = T.life;
  K[3] = T.grow;
  K[4] = T.rise;
  K[5] = T.rainOut;
  K[6] = T.linger;
  K[7] = STORM_WORLD[0];
  K[8] = CLOUD_SCALE[0];
  K[9] = F.version;
  K[10] = F.levelFrom;
  K[11] = STORM_STAND[0];
  K[12] = STORM_STAND[1];
  K[13] = STORM_STAND[2];
  K[14] = STORM_STAND[3];
  K[15] = F.worldSeed;
  K[16] = T.on;
  K[18] = STORM_STAND[7];
  K[19] = STORM_CLEAR_IN[3];
  if (fresh > 0.5 || F.levelFrom > 0.5) K[17] = F.levelNow;
  if (fresh > 0.5) S.version++;
  const sc = CLOUD_SCALE[0];
  // A cell's side, world metres: the square root of 20,000 km² over the storms at most (two slots a cell), at the scale.
  // (By a plain branch into a kept slot: a choice between a whole nought and a fraction makes the fraction a number.)
  W[W_SIDE] = 0;
  if (T.most > 0) W[W_SIDE] = sc * Math.sqrt(2e10 / T.most);
  const side = W[W_SIDE];
  W[W_CEILY] = F.groundY + sc * STORM_WORLD[0];
  W[W_EASE] = 1000 * T.nearing;
  W[W_GAP] = Math.max(0, LIST_REACH[0] - BORDER_NOW[6]) / W[W_EASE];
  stormWideInto();
  reachNow();
  for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
    const io = l * STORM_IN_FLOATS;
    if (!(STORM_IN[io] > 0.5) || !(side > 0) || T.on < 0.5) {
      if (S.midX[l] === S.midX[l]) {
        stormPageClear(l);
        S.midX[l] = Number.NaN;
        S.midZ[l] = Number.NaN;
      }
      continue;
    }
    W[W_FRESH] = fresh;
    stormLayerStep(l, io, levels, heading);
  }
  if (STORM_HERO[0] >= 0) heroBandInto();
}

/** Slot 0 of the cell that holds a place worked again this frame, where the layer's window holds that cell: `from[o]` its layer, then the place x and z in the layer's frame. */
function slotAgain(from: Float64Array, o: number): void {
  const l = from[o] | 0;
  const side = STORM_STATE.side[l];
  if (!(side > 0)) return;
  const N = STORM_CELLS_MOST;
  const cx = Math.floor(from[o + 1] / side);
  const cz = Math.floor(from[o + 2] / side);
  const c = ((l * N + (((cz % N) + N) % N)) * N + (((cx % N) + N) % N)) * STORM_SLOTS * CPU_FLOATS;
  if (STORM_CPU[c + C_CX] === cx && STORM_CPU[c + C_CZ] === cz) STORM_CPU[c + C_EPOCH] = Number.NaN;
}

/**
 * The storm that wears a made shape near enough to be seen (its circle within the storm reach, by less over the ease past it, as `writeSlot`'s own
 * storms) makes its layer a storm layer at any age, and raises its band toward the ceiling and its overshoot, or its own top while it has not climbed so far.
 */
function heroBandInto(): void {
  const H = STORM_HERO;
  const l = H[0] | 0;
  const far = (LIST_REACH[0] + STORM_HERO_IN[1] + W[W_EASE] - H[9]) / W[W_EASE];
  const w = Math.min(1, Math.max(0, far));
  if (!(w > 0)) return;
  STORM_NEAR[l] = Math.max(STORM_NEAR[l], 1);
  const top = Math.min(W[W_CEILY] + CLOUD_SCALE[0] * STORM_ANVIL[0] * H[4], STORM_HERO_IN[2]);
  const b = STORM_BAND_IN[l] + w * (top - STORM_BAND_IN[l]);
  if (b > STORM_BAND[l]) STORM_BAND[l] = b;
  // (And for the clouds that are walked, by their own storm distance.)
  if (!(far - W[W_GAP] >= 1)) return;
  STORM_WALKED[l] = Math.max(STORM_WALKED[l], 1);
  if (top > STORM_WALKED_BAND[l]) STORM_WALKED_BAND[l] = top;
}

/** One layer's step (`stormTableStep`'s). */
function stormLayerStep(l: number, io: number, levels: StepLevels, heading: HeadingAt): void {
  const side = W[W_SIDE];
  const fresh = W[W_FRESH];
  const F = STORM_FRAME_IN;
  const S = STORM_STATE;
  const N = STORM_CELLS_MOST;
  // The camera in the layer's frame, and the window's middle cell and half-width.
  const qx = F.camX - STORM_IN[io + 1];
  const qz = F.camZ - STORM_IN[io + 2];
  const mx = Math.floor(qx / side);
  const mz = Math.floor(qz / side);
  const half = Math.min(STORM_HALF_MOST, Math.ceil(HALF_SPAN / side) + S.reachCells);
  // A page new to this layer, or a window of another size or cell (a dial moved), starts empty: no slot of the old lattice is read.
  if (!(S.midX[l] === S.midX[l]) || S.half[l] !== half || S.side[l] !== side) stormPageClear(l);
  S.midX[l] = mx;
  S.midZ[l] = mz;
  S.half[l] = half;
  S.side[l] = side;
  // The life clock (a wrapped whole number and a fraction of the shared seconds over the life).
  const u = F.tau / W[W_LIFE];
  const fl = Math.floor(u);
  let li = fl % 65536;
  if (li < 0) li += 65536;
  W[W_LI] = li;
  W[W_LF] = u - fl;
  const width = 2 * half + 1;
  const count = width * width * STORM_SLOTS;
  // The fixed walk: this frame's share of the window, whatever turned.
  const w0 = S.walk[l] % count;
  S.walk[l] = (w0 + STORM_WALK_PER_FRAME) % count;
  const page = l * N * N * STORM_SLOTS;
  for (let dz = -half; dz <= half; dz++) {
    for (let dx = -half; dx <= half; dx++) {
      const cx = mx + dx;
      const cz = mz + dz;
      const sx = ((cx % N) + N) % N;
      const sz = ((cz % N) + N) % N;
      for (let s = 0; s < STORM_SLOTS; s++) {
        const k = page + (sz * N + sx) * STORM_SLOTS + s;
        const c = k * CPU_FLOATS;
        const at = ((dz + half) * width + (dx + half)) * STORM_SLOTS + s;
        const walked = (at - w0 + count) % count < STORM_WALK_PER_FRAME;
        // The slot's cell: a new one (the window moved onto it) takes its phase and works its storm.
        const mine = STORM_CPU[c + C_CX] === cx && STORM_CPU[c + C_CZ] === cz;
        if (!mine) {
          STORM_CPU[c + C_CX] = cx;
          STORM_CPU[c + C_CZ] = cz;
          // Its own phase: the cell's hash at the layer's phase salt (hash2, in a kept word: no hash crosses a call).
          slotSaltU(l, io, 2);
          HU[0] = (((cx & 0xffff) | ((cz & 0xffff) << 16)) ^ HU[1]) >>> 0;
          pcgU();
          STORM_CPU[c + C_PHASE] = (HU[0] >>> 8) / 16777216 + 0.5 * s;
          STORM_CPU[c + C_EPOCH] = Number.NaN;
        }
        // Its epoch and age now.
        const ph = W[W_LF] + STORM_CPU[c + C_PHASE];
        const pf = Math.floor(ph);
        W[W_EPOCH] = (W[W_LI] + pf) & 0xffff;
        W[W_AGE] = ph - pf;
        if (!(STORM_CPU[c + C_EPOCH] === W[W_EPOCH]) || fresh > 0.5 || walked) {
          STORM_CPU[c + C_EPOCH] = W[W_EPOCH];
          SLOT_IO[0] = cx;
          SLOT_IO[1] = cz;
          presenceInto(l, io, c, s, levels, heading);
        }
        SLOT_IO[0] = cx;
        SLOT_IO[1] = cz;
        writeSlot(l, io, k, c);
      }
    }
  }
}

/** A layer's salt for one use of its storms (its seed and the world's, the map's PCG). */
function slotSaltU(l: number, io: number, which: number): void {
  HU[0] = (((STORM_IN[io + 7] & 0xffffff) * 16 + 40 + which) >>> 0);
  pcgU();
  HU[0] = (HU[0] ^ Math.imul((STORM_FRAME_IN.worldSeed & 0xffffff) + l + 1, 0x9e3779b1)) >>> 0;
  pcgU();
  HU[1] = HU[0];
}

/**
 * A slot's storm in the epoch `W[W_EPOCH]` (its age `W[W_AGE]`), into its CPU record: the draws from the hash of (world seed, layer,
 * cell, slot, epoch), the potential at its birth step's level, whether it is born, the share of its life at which its top meets the
 * ceiling and its anvil's axis frozen there. The stood storm takes slot 0 of its cell. Fields read and written.
 */
function presenceInto(l: number, io: number, c: number, s: number, levels: StepLevels, heading: HeadingAt): void {
  const cx = SLOT_IO[0];
  const cz = SLOT_IO[1];
  const F = STORM_FRAME_IN;
  const T = STORM_TUNE;
  const side = W[W_SIDE];
  S_WORKED.n++;
  STORM_STATE.worked++;
  // The storm's hash (world seed, layer, cell, slot, epoch), its draws from it: every hash in a kept word (no hash crosses a call).
  slotSaltU(l, io, s);
  HU[0] = (((cx & 0xffff) | ((cz & 0xffff) << 16)) ^ HU[1]) >>> 0;
  pcgU();
  HU[0] = (HU[0] + Math.imul(W[W_EPOCH], 0x9e3779b1)) >>> 0;
  pcgU();
  HU[2] = HU[0];
  HU[0] = (HU[2] ^ 0x68bc21eb) >>> 0;
  pcgU();
  STORM_CPU[c + C_FX] = (HU[0] >>> 8) / 16777216;
  HU[0] = (HU[2] ^ 0x02e5be93) >>> 0;
  pcgU();
  STORM_CPU[c + C_FZ] = (HU[0] >>> 8) / 16777216;
  HU[0] = (HU[2] ^ 0x967a889b) >>> 0;
  pcgU();
  STORM_CPU[c + C_STRENGTH] = 1 + T.differ * (2 * ((HU[0] >>> 8) / 16777216) - 1);
  HU[0] = (HU[2] ^ 0x0b4edf4f) >>> 0;
  pcgU();
  STORM_CPU[c + C_DRAW] = (HU[0] >>> 8) / 16777216;
  STORM_CPU[c + C_FORCED] = 0;
  STORM_CPU[c + C_SHAPE] = 0;
  // The stood storm: slot 0 of its cell, born, strength one, its place, age and shape the stand's.
  const stood = STORM_STAND[0] > 0.5 && STORM_STAND[1] === l && s === 0 && Math.floor(STORM_STAND[2] / side) === cx && Math.floor(STORM_STAND[3] / side) === cz;
  if (stood) {
    STORM_CPU[c + C_FX] = STORM_STAND[2] / side - cx;
    STORM_CPU[c + C_FZ] = STORM_STAND[3] / side - cz;
    STORM_CPU[c + C_STRENGTH] = 1;
    STORM_CPU[c + C_FORCED] = 1;
    STORM_CPU[c + C_SHAPE] = STORM_STAND[7];
    STORM_CPU[c + C_BORN] = 1;
    STORM_CPU[c + C_POTENTIAL] = 1;
    STORM_CPU[c + C_LEVEL] = F.levelNow;
    W[W_AGE] = STORM_STAND[4];
    climbInto(io, c);
    STORM_CPU[c + C_AX] = STORM_STAND[5];
    STORM_CPU[c + C_AZ] = STORM_STAND[6];
    return;
  }
  // The birth step and the level it reads: the schedule's at that step, or the frame's own while held or forced.
  const birth = F.tau - W[W_AGE] * W[W_LIFE];
  if (F.levelFrom > 0.5) W[W_LEVEL] = F.levelNow;
  else {
    levels.askStep = Math.floor(birth / STEP_SECONDS);
    levels.levelAsked();
    W[W_LEVEL] = levels.asked;
  }
  // The field there, read with the wetness of that level (the map's own function; the layer's frame is the field's at the starts).
  WET_IO[0] = W[W_LEVEL];
  levelWetKept();
  FIELD_IN[0] = (cx + STORM_CPU[c + C_FX]) * side;
  FIELD_IN[1] = (cz + STORM_CPU[c + C_FZ]) * side;
  FIELD_IN[2] = WET_IO[1];
  FIELD_IN[3] = F.worldSeed;
  weatherFieldKept(CLOUD_MAP_TUNE);
  const lv = Math.min(CLOUD_LEVELS - 1, Math.max(0, W[W_LEVEL] + FIELD_AT[0]));
  const lo = Math.min(CLOUD_LEVELS - 2, Math.floor(lv));
  const pa = STORM_IN[io + 8 + lo];
  const pot = pa + (lv - lo) * (STORM_IN[io + 9 + lo] - pa);
  STORM_CPU[c + C_POTENTIAL] = pot;
  STORM_CPU[c + C_LEVEL] = W[W_LEVEL] + FIELD_AT[0];
  STORM_CPU[c + C_BORN] = 0;
  if (STORM_CPU[c + C_DRAW] < pot) STORM_CPU[c + C_BORN] = 1;
  if (STORM_CLEAR_IN[0] > 0.5 && STORM_CLEAR_IN[1] === l) {
    W[W_BIRTH] = birth;
    makeWay(c, s);
  }
  climbInto(io, c);
  // The anvil's axis at the ceiling moment: the heading's walk then, turned by the layer's turn (its drift factor's sign kept).
  heading.askT = birth + STORM_CPU[c + C_CEIL] * W[W_LIFE];
  heading.headingAsked();
  const m = STORM_IN[io + 5] < 0 ? -1 : 1;
  const ax = m * (heading.askSx * STORM_IN[io + 3] + heading.askCz * STORM_IN[io + 4]);
  const az = m * (heading.askCz * STORM_IN[io + 3] - heading.askSx * STORM_IN[io + 4]);
  const n = Math.sqrt(ax * ax + az * az);
  STORM_CPU[c + C_AX] = n > 0 ? ax / n : 1;
  STORM_CPU[c + C_AZ] = n > 0 ? az / n : 0;
}
/**
 * A common storm makes way for the weather's big ones (`STORM_CLEAR`), judged at its own birth, so none is ever seen to vanish: it is not born where it would
 * come within the clear ring of one that lives by then; and in the slot a big storm takes, not born either where the two lives would meet at all, or it would be
 * put out as the big one is born. One that lives already when a big storm is born beside it lives out its life. The slot's record at `c`, its cell `SLOT_IO`, its
 * place `FIELD_IN`, its birth `W[W_BIRTH]`.
 */
function makeWay(c: number, s: number): void {
  const R = STORM_CLEAR;
  const side = W[W_SIDE];
  const b = W[W_BIRTH];
  const x = FIELD_IN[0];
  const z = FIELD_IN[1];
  const ring = STORM_CLEAR_IN[2];
  const n = STORM_CLEAR_IN[0] * STORM_CLEAR_FLOATS;
  for (let o = 0; o < n; o += STORM_CLEAR_FLOATS) {
    if (!(b < R[o + 1])) continue;
    const dx = R[o + 2] - x;
    const dz = R[o + 3] - z;
    if (b >= R[o] && dx * dx + dz * dz < ring * ring) STORM_CPU[c + C_BORN] = 0;
    if (s === 0 && b + W[W_LIFE] > R[o] && Math.floor(R[o + 2] / side) === SLOT_IO[0] && Math.floor(R[o + 3] / side) === SLOT_IO[1]) STORM_CPU[c + C_BORN] = 0;
  }
}
/** Presences worked since the module loaded (the tests'). */
export const S_WORKED = { n: 0 };

/** The share of a storm's life at which its top meets the ceiling (2: it never does, a failed storm), into its record and `W`. */
function climbInto(io: number, c: number): void {
  W[W_STRONG] = STORM_CPU[c + C_STRENGTH];
  climbShare(io);
  STORM_CPU[c + C_CEIL] = W[W_CSHARE] <= W[W_G] ? W[W_CSHARE] : 2;
}
/** The climb of a storm of strength `W[W_STRONG]` in the layer whose inputs start at `io`: its rise and the share of its life the climb takes, into `W`. */
function climbShare(io: number): void {
  const sc = CLOUD_SCALE[0];
  W[W_RISE] = STORM_TUNE.rise * W[W_SPEEDK] * W[W_STRONG] * sc;
  const climb = W[W_CEILY] - STORM_IN[io + 6];
  W[W_CSHARE] = 0;
  if (climb > 0) W[W_CSHARE] = climb / Math.max(W[W_RISE], 1e-6) / W[W_LIFE];
}
/**
 * The moments of the storm the stand says (`STORM_STAND`'s layer, strength one), as shares of its life, for who writes its age: [0] its top meets the ceiling (later
 * than [1] where, at its climb, it never would), [1] it begins to rain out, [2] how long that takes. What `STORM_HERO` [11] to [13] say once it stands.
 */
export const STORM_MOMENTS = new Float64Array(3);
export function stormStoodMoments(): void {
  lifeParts();
  W[W_CEILY] = STORM_FRAME_IN.groundY + CLOUD_SCALE[0] * STORM_WORLD[0];
  W[W_STRONG] = 1;
  climbShare((STORM_STAND[1] | 0) * STORM_IN_FLOATS);
  STORM_MOMENTS[0] = W[W_CSHARE];
  STORM_MOMENTS[1] = W[W_G];
  STORM_MOMENTS[2] = W[W_R];
}

/**
 * The stage, top and egg of a storm at its age `W[W_AGE]` into `EGG` (stage, top (world y), half-width, downwind, upwind), from its
 * record: growing (its top climbing from the stand-in's at its rise), mature (at the ceiling), raining out (its top sinking back to the
 * stand-in's), lingering; a failed storm never mature, its top where it stood at the end of its growing-and-mature part. The anvil from
 * the ceiling moment: half "Storm width" plus the spread speed times the time since, the streaming beside it, upwind its share times
 * the strength (speeds times 130 over the lifetime, lengths at the scale).
 */
export const EGG = new Float64Array(5);
function eggInto(io: number, c: number): void {
  const T = STORM_TUNE;
  const sc = CLOUD_SCALE[0];
  const a = W[W_AGE];
  const g = W[W_G];
  const r = W[W_R];
  const L = W[W_LIFE];
  const top0 = STORM_IN[io + 6];
  const ceil = W[W_CEILY];
  const rise = T.rise * W[W_SPEEDK] * STORM_CPU[c + C_STRENGTH] * sc;
  const cs = STORM_CPU[c + C_CEIL];
  const failed = cs > 1.5;
  // The highest the top stands: the ceiling, or where a failed storm's climb ends.
  const peak = failed ? Math.min(ceil, top0 + rise * g * L) : Math.max(ceil, top0);
  EGG[2] = 0;
  EGG[3] = 0;
  EGG[4] = 0;
  if (a < (failed ? g : cs)) {
    EGG[0] = 1;
    EGG[1] = Math.min(peak, top0 + rise * a * L);
  } else if (a < g) {
    EGG[0] = 2;
    EGG[1] = peak;
  } else if (a < g + r) {
    EGG[0] = 3;
    EGG[1] = peak + ((a - g) / Math.max(r, 1e-9)) * (top0 - peak);
  } else {
    EGG[0] = 4;
    EGG[1] = top0;
  }
  if (!failed && a >= cs) {
    const t = (a - cs) * L;
    const k = W[W_SPEEDK];
    EGG[2] = sc * (500 * T.width + T.spread * k * t);
    EGG[3] = EGG[2] + sc * T.stream * k * t;
    EGG[4] = T.upwind * STORM_CPU[c + C_STRENGTH] * EGG[3];
  }
}

/** A heap of the ring's radius, a share of the storm's spot's radius (half "Storm width"): 0.35, a towering cumulus some 3.5 km across at the starts. Not a dial: the ring's count and distance are. */
export const STORM_FEEDER_SHARE = 0.35;
/**
 * The ring of cumulus round a storm, heap by heap, in a kept record: one rule for how near a storm's cloud comes (`ringNear`) and for the slice's twin (`cloudStormSlice.ts`'
 * `stormTexelKept`; the card's compute writes the same out). `stormRingKept` for a storm's slot, its cell in the table `sx`, `sz`, its slot there `s` and its floats at `g`:
 * [0] its own draw. The caller writes [1], the ring's distance from the core, metres. Then `stormHeapKept` for heap `j`: [2] how far out it stands and [3] how far to one side,
 * metres, [4] its radius, a share of a heap's, and [5] how late it comes in, a share of half the growing-and-mature part. The first stands upwind, each turned from the last by
 * a whole turn over their count.
 */
export const STORM_RING = new Float64Array(6);
export function stormRingKept(sx: number, sz: number, s: number, g: number): void {
  let seed = sx * 0.7548776662 + sz * 0.569840291 + s * 0.5 + STORM_TABLE[g + 3] * 0.137;
  seed -= Math.floor(seed);
  STORM_RING[0] = seed;
}
export function stormHeapKept(j: number): void {
  const R = STORM_RING;
  let h1 = R[0] + j * 0.618034;
  h1 -= Math.floor(h1);
  let h2 = R[0] * 1.7 + j * 0.414214;
  h2 -= Math.floor(h2);
  R[2] = R[1] * (0.85 + 0.3 * h1);
  R[3] = R[1] * 0.3 * (h2 - 0.5);
  R[4] = 0.7 + 0.6 * h1;
  R[5] = h2;
}

/**
 * How far round its core a storm's low cloud comes while the core lives, metres: one rule for whoever asks it, how near a storm's cloud stands (`writeSlot`, `ringNear`) and how
 * high the far clouds' pictures have to reach (`cloudKept.ts`). [0] its broad base, never narrower than its core's spot; [1] its ring, nought with none: no heap stands farther
 * out than 1.15 of the ring's distance with 0.15 of it to one side, nor is wider than 1.3 of a heap's radius (`stormHeapKept`). Worked once a frame, by the table's step.
 */
export const STORM_WIDE = new Float64Array(2);
export function stormWideInto(): void {
  const T = STORM_TUNE;
  const rs = 500 * T.width * CLOUD_SCALE[0];
  STORM_WIDE[0] = 500 * T.width * Math.max(1, T.baseWidth) * CLOUD_SCALE[0];
  STORM_WIDE[1] = 0;
  if (Math.round(T.ring) > 0) STORM_WIDE[1] = 1.16 * (2 * rs * T.ringOut) + 1.3 * STORM_FEEDER_SHARE * rs;
}

/**
 * How near the ring of the storm in slot `k` (its floats at `g`) comes, into `W[W_CLOSE]` where a heap of it is nearer than the storm's other cloud: each heap by its own edge
 * and by how far it has come in, so none that is drawn is left out, and none raises the walk at once as it is born. And into `W[W_WALKED]` by the walked clouds' own distance, a
 * heap that has begun to come in whole.
 */
function ringNear(k: number, g: number): void {
  const T = STORM_TUNE;
  const n = Math.round(T.ring);
  const rs = 500 * T.width * CLOUD_SCALE[0];
  STORM_RING[1] = 2 * rs * T.ringOut;
  // (A storm whose whole ring is past the ease is done with here, and so is one whose other cloud is near enough already where its whole ring is past the walked clouds'
  // distance.)
  const ring = STORM_WIDE[1];
  if (n < 1 || W[W_DIST] > LIST_REACH[0] + W[W_EASE] + ring || (W[W_CLOSE] >= 1 && W[W_DIST] > LIST_REACH[0] - W[W_GAP] * W[W_EASE] + ring)) return;
  const s = k % STORM_SLOTS;
  const cell = ((k - s) / STORM_SLOTS) % (STORM_CELLS_MOST * STORM_CELLS_MOST);
  const sx = cell % STORM_CELLS_MOST;
  stormRingKept(sx, (cell - sx) / STORM_CELLS_MOST, s, g);
  const cos = Math.cos((2 * Math.PI) / n);
  const sin = Math.sin((2 * Math.PI) / n);
  let ux = -STORM_TABLE[g + 5];
  let uz = -STORM_TABLE[g + 6];
  for (let j = 0; j < n; j++) {
    stormHeapKept(j);
    const fx = STORM_TABLE[g] + ux * STORM_RING[2] - uz * STORM_RING[3];
    const fz = STORM_TABLE[g + 1] + uz * STORM_RING[2] + ux * STORM_RING[3];
    const off = 1 + (LIST_REACH[0] + STORM_FEEDER_SHARE * rs * STORM_RING[4] - Math.sqrt(fx * fx + fz * fz)) / W[W_EASE];
    const close = Math.min(1, off);
    // (Whole once the heap is half come in: over "Storm takes hold" from its own birth, the slice's.)
    const come = Math.min(1, Math.max(0, (2 * (W[W_AGE] - 0.5 * W[W_G] * STORM_RING[5])) / Math.max(1e-6, T.hold)));
    if (close * come > W[W_CLOSE]) W[W_CLOSE] = close * come;
    if (come > 0 && off - W[W_GAP] > W[W_WALKED]) W[W_WALKED] = off - W[W_GAP];
    const nx = ux * cos - uz * sin;
    uz = ux * sin + uz * cos;
    ux = nx;
  }
}

/** A slot's storage for this frame (its place from the camera, age, top), and the list where it lives within the storm reach. */
function writeSlot(l: number, io: number, k: number, c: number): void {
  const cx = SLOT_IO[0];
  const cz = SLOT_IO[1];
  const side = W[W_SIDE];
  const F = STORM_FRAME_IN;
  const g = k * STORM_SLOT_FLOATS;
  const forced = STORM_CPU[c + C_FORCED] > 0.5;
  if (forced) W[W_AGE] = STORM_STAND[4];
  if (!(STORM_CPU[c + C_BORN] > 0.5)) {
    // No storm here: the slot written whole (nought but its age), so a slot a storm left holds nothing of it.
    STORM_TABLE[g] = 0;
    STORM_TABLE[g + 1] = 0;
    STORM_TABLE[g + 2] = -1;
    STORM_TABLE[g + 3] = 0;
    STORM_TABLE[g + 4] = 0;
    STORM_TABLE[g + 5] = 0;
    STORM_TABLE[g + 6] = 0;
    STORM_TABLE[g + 7] = 0;
    return;
  }
  const x = (cx + STORM_CPU[c + C_FX]) * side + STORM_IN[io + 1] - F.camX;
  const z = (cz + STORM_CPU[c + C_FZ]) * side + STORM_IN[io + 2] - F.camZ;
  eggInto(io, c);
  STORM_TABLE[g] = x;
  STORM_TABLE[g + 1] = z;
  STORM_TABLE[g + 2] = W[W_AGE];
  STORM_TABLE[g + 3] = STORM_CPU[c + C_STRENGTH];
  STORM_TABLE[g + 4] = STORM_CPU[c + C_CEIL];
  STORM_TABLE[g + 5] = STORM_CPU[c + C_AX];
  STORM_TABLE[g + 6] = STORM_CPU[c + C_AZ];
  STORM_TABLE[g + 7] = EGG[1];
  STORM_ALIVE[l] += 1;
  // A storm that wears the made shape drawn now: the nearest of them kept for the run, by its slot in the layer's page.
  let hero = false;
  if (STORM_CPU[c + C_SHAPE] > 0.5) {
    W[W_DIST] = Math.sqrt(x * x + z * z);
    if (STORM_WORN[0] < 0.5 || W[W_DIST] < STORM_WORN[3]) {
      STORM_WORN[1] = l;
      STORM_WORN[2] = k - l * STORM_CELLS_MOST * STORM_CELLS_MOST * STORM_SLOTS + 1;
      STORM_WORN[3] = W[W_DIST];
    }
    STORM_WORN[0] += 1;
  }
  if (STORM_HERO_IN[0] > 0.5 && STORM_CPU[c + C_SHAPE] === STORM_HERO_IN[0]) {
    const H = STORM_HERO;
    if (!(H[0] >= 0) || W[W_DIST] < H[9]) {
      hero = true;
      H[10] = -1;
      H[0] = l;
      H[1] = x;
      H[2] = z;
      H[3] = W[W_AGE];
      H[4] = STORM_CPU[c + C_STRENGTH];
      H[5] = STORM_CPU[c + C_AX];
      H[6] = STORM_CPU[c + C_AZ];
      // Its seed from its place in its cell, which is its own from birth to its end (and a stood storm's while it stands).
      const own = STORM_CPU[c + C_FX] * 97 + STORM_CPU[c + C_FZ] * 89;
      H[7] = own - Math.floor(own);
      H[8] = k - l * STORM_CELLS_MOST * STORM_CELLS_MOST * STORM_SLOTS;
      H[9] = W[W_DIST];
      H[11] = STORM_CPU[c + C_CEIL];
      H[12] = W[W_G];
      H[13] = W[W_R];
    }
  }
  // The check of step 3: a storm with cloud of its own near enough to be seen makes its layer a storm layer (`STORM_NEAR`), and raises the
  // layer's band toward its top by how near its nearest cloud stands: whole within the storm reach, by less over the ease past it
  // (`STORM_BAND`, `cloudStorm.ts`). Its cloud, while its core lives (short of the end of its raining out): its broad base, never narrower
  // than the core's spot, and its ring's heaps (`ringNear`).
  // Step 3's part 5: and its anvil, where it stands (past its ceiling moment, a lingering one too): the storm's distance less how far its egg
  // reaches toward the camera at all (its downwind length on its downwind side, its upwind length on the other, its half-width across, each by
  // its share of that way). No place of the egg lies nearer than that whatever its shape, so none within the reach is left out. Its band then
  // to the ceiling and the strongest dome over it (the anvil's lid), so an anvil reaching toward the camera keeps its layer a storm layer and
  // is walked.
  const anvil = EGG[3] > 0;
  const cored = W[W_AGE] < W[W_G] + W[W_R];
  if (cored || anvil) {
    W[W_DIST] = Math.sqrt(x * x + z * z);
    W[W_CLOSE] = 0;
    if (cored) W[W_CLOSE] = 1 + (LIST_REACH[0] + STORM_WIDE[0] - W[W_DIST]) / W[W_EASE];
    if (anvil) {
      W[W_AL] = -x * STORM_CPU[c + C_AX] - z * STORM_CPU[c + C_AZ];
      W[W_AC] = -z * STORM_CPU[c + C_AX] + x * STORM_CPU[c + C_AZ];
      W[W_LEN] = EGG[4];
      if (W[W_AL] > 0) W[W_LEN] = EGG[3];
      W[W_AL] = W[W_AL] * W[W_LEN];
      W[W_AC] = W[W_AC] * EGG[2];
      W[W_LEN] = Math.sqrt(W[W_AL] * W[W_AL] + W[W_AC] * W[W_AC]) / Math.max(1, W[W_DIST]);
      W[W_CLOSE] = Math.max(W[W_CLOSE], 1 + (LIST_REACH[0] + W[W_LEN] - W[W_DIST]) / W[W_EASE]);
    }
    // (By the walked clouds' storm distance the same, so much farther off as that one is nearer. A ring no nearer than the storm's other cloud moves neither, so it is
    // worked where either may still be raised.)
    W[W_WALKED] = W[W_CLOSE] - W[W_GAP];
    if (cored && W[W_WALKED] < 1) ringNear(k, g);
    const w = Math.min(1, Math.max(0, W[W_CLOSE]));
    if (w > 0) {
      STORM_NEAR[l] += 1;
      W[W_TOPB] = EGG[1];
      if (anvil) W[W_TOPB] = W[W_CEILY] + CLOUD_SCALE[0] * STORM_ANVIL[0] * STORM_CPU[c + C_STRENGTH];
      const b = STORM_BAND_IN[l] + w * (W[W_TOPB] - STORM_BAND_IN[l]);
      if (b > STORM_BAND[l]) STORM_BAND[l] = b;
    }
    if (W[W_WALKED] >= 1) {
      STORM_WALKED[l] += 1;
      if (W[W_TOPB] > STORM_WALKED_BAND[l]) STORM_WALKED_BAND[l] = W[W_TOPB];
    }
  }
  // The list: every living storm within the storm reach of the camera (the list's most holds them all at the dials' ends).
  const n = STORM_LIST_N[0];
  if (x * x + z * z > LIST_REACH[0] * LIST_REACH[0] || n >= STORM_LIST_MOST) return;
  const o = n * STORM_LIST_FLOATS;
  STORM_LIST[o] = l;
  STORM_LIST[o + 1] = x;
  STORM_LIST[o + 2] = z;
  STORM_LIST[o + 3] = W[W_AGE];
  STORM_LIST[o + 4] = EGG[0];
  STORM_LIST[o + 5] = STORM_CPU[c + C_STRENGTH];
  STORM_LIST[o + 6] = EGG[1];
  STORM_LIST[o + 7] = EGG[2];
  STORM_LIST[o + 8] = EGG[3];
  STORM_LIST[o + 9] = EGG[4];
  STORM_LIST[o + 10] = STORM_CPU[c + C_AX];
  STORM_LIST[o + 11] = STORM_CPU[c + C_AZ];
  // (A common storm's own number is its first draw, 24 bits of its hash.)
  STORM_LIST[o + 12] = STORM_CPU[c + C_FX] * 16777216;
  STORM_LIST[o + 13] = STORM_CPU[c + C_FORCED];
  if (forced) STORM_LIST[o + 12] = STORM_STAND[8];
  STORM_LIST_N[0] = n + 1;
  if (hero) STORM_HERO[10] = n;
}
/** How far from the camera a storm is listed, metres (the run writes the march's storm reach here). */
export const LIST_REACH = new Float64Array([80000]);

/** A slot's stored record (the console's and the tests'): its cell, epoch, born, place in the cell, strength, potential, level, ceiling share, axis. */
export function stormSlotRecord(layer: number, cx: number, cz: number, slot: number): Record<string, number> {
  const N = STORM_CELLS_MOST;
  const sx = ((cx % N) + N) % N;
  const sz = ((cz % N) + N) % N;
  const c = ((layer * N * N + sz * N + sx) * STORM_SLOTS + slot) * CPU_FLOATS;
  const g = ((layer * N * N + sz * N + sx) * STORM_SLOTS + slot) * STORM_SLOT_FLOATS;
  return {
    cellX: STORM_CPU[c + C_CX],
    cellZ: STORM_CPU[c + C_CZ],
    epoch: STORM_CPU[c + C_EPOCH],
    born: STORM_CPU[c + C_BORN],
    fx: STORM_CPU[c + C_FX],
    fz: STORM_CPU[c + C_FZ],
    strength: STORM_CPU[c + C_STRENGTH],
    potential: STORM_CPU[c + C_POTENTIAL],
    level: STORM_CPU[c + C_LEVEL],
    ceilShare: STORM_CPU[c + C_CEIL],
    draw: STORM_CPU[c + C_DRAW],
    forced: STORM_CPU[c + C_FORCED],
    shape: STORM_CPU[c + C_SHAPE],
    age: STORM_TABLE[g + 2],
    relX: STORM_TABLE[g],
    relZ: STORM_TABLE[g + 1],
    top: STORM_TABLE[g + 7],
    ax: STORM_TABLE[g + 5],
    az: STORM_TABLE[g + 6],
  };
}

/**
 * A storm's whole life at a world's numbers, by its age (a share): its stage, top, egg, over numbers: the tests' and the report's form
 * of what the table works (`climbInto`, `eggInto`), for the stand-in's top `top0` and the ceiling `ceilY` (world y), a strength. Into a
 * fresh record (not a frame's path).
 */
export function stormLifeAt(age: number, strength: number, top0: number, ceilY: number): { stage: number; top: number; ceilShare: number; failed: boolean; halfWidth: number; downwind: number; upwind: number; climbMin: number } {
  lifeParts();
  W[W_CEILY] = ceilY;
  const io = 0;
  const keepIn = STORM_IN[io + 6];
  STORM_IN[io + 6] = top0;
  const c = 0;
  const keep = STORM_CPU.slice(0, CPU_FLOATS);
  STORM_CPU[c + C_STRENGTH] = strength;
  climbInto(io, c);
  W[W_AGE] = age;
  eggInto(io, c);
  const out = { stage: EGG[0], top: EGG[1], ceilShare: STORM_CPU[c + C_CEIL], failed: STORM_CPU[c + C_CEIL] > 1.5, halfWidth: EGG[2], downwind: EGG[3], upwind: EGG[4], climbMin: (W[W_CSHARE] * W[W_LIFE]) / 60 };
  STORM_CPU.set(keep, 0);
  STORM_IN[io + 6] = keepIn;
  return out;
}

/** The table's report (the console's `clouds()`): its window, its bytes, the storms in reach, which level they read. */
export function stormTableReport(): Record<string, unknown> {
  const S = STORM_STATE;
  const F = STORM_FRAME_IN;
  const storms: Record<string, unknown>[] = [];
  const n = STORM_LIST_N[0];
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.hypot(STORM_LIST[a * STORM_LIST_FLOATS + 1], STORM_LIST[a * STORM_LIST_FLOATS + 2]) - Math.hypot(STORM_LIST[b * STORM_LIST_FLOATS + 1], STORM_LIST[b * STORM_LIST_FLOATS + 2]));
  const stageWords = ['none', 'growing', 'mature', 'raining out', 'lingering'];
  for (const i of order.slice(0, 12)) {
    const o = i * STORM_LIST_FLOATS;
    const x = STORM_LIST[o + 1];
    const z = STORM_LIST[o + 2];
    storms.push({
      layer: STORM_LIST[o],
      km: Math.round(Math.hypot(x, z) / 100) / 10,
      bearingDeg: Math.round(((Math.atan2(x, z) * 180) / Math.PI + 360) % 360),
      age: Math.round(STORM_LIST[o + 3] * 1000) / 1000,
      stage: stageWords[STORM_LIST[o + 4]] ?? 'none',
      strength: Math.round(STORM_LIST[o + 5] * 100) / 100,
      topM: Math.round(STORM_LIST[o + 6] - F.groundY),
      anvilKm: STORM_LIST[o + 7] > 0 ? [Math.round(STORM_LIST[o + 7] / 100) / 10, Math.round(STORM_LIST[o + 8] / 100) / 10, Math.round(STORM_LIST[o + 9] / 100) / 10] : null,
    });
  }
  const layers: Record<string, unknown>[] = [];
  for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
    if (!(S.midX[l] === S.midX[l])) continue;
    const w = 2 * S.half[l] + 1;
    layers.push({ layer: l, cellKm: Math.round(S.side[l] / 100) / 10, cells: `${w} by ${w}`, slots: w * w * STORM_SLOTS });
  }
  return {
    reads: F.levelFrom > 0.5 ? `the frame's level as it stands (${Math.round(F.levelNow * 100) / 100}: held or forced on this machine, so storms come and go here alone)` : "the shared schedule's level at each storm's birth step (every player the same storms)",
    stood: STORM_STAND[0] > 0.5 ? { by: STORM_STAND[0] === STOOD_BY_HAND ? 'hand' : 'the weather', layer: STORM_STAND[1], age: STORM_STAND[4], shape: STORM_STAND[7] } : null,
    tables: layers,
    reachKm: Math.round(S.reachM / 100) / 10,
    reachCells: S.reachCells,
    bytes: STORM_TABLE_BYTES,
    inReach: n,
    nearest: storms,
    note: 'clouds({ storm: { at: "here" | [x, z], age } }) stands one storm (the lab\'s Stand it and Storm age); clouds({ storm: null }) clears it',
  };
}

/**
 * Each packed layer's stand-in's top in world y into `STORM_IN` (the frame's: the layer's base plus its thickness at the scale times
 * its stand-in's share, `stormLayerRowsInto`'s). The run writes each layer's drift and turn lanes itself, where it works them.
 */
export function stormLayersFrameInto(stack: Float32Array, count: number): void {
  const V = CLOUD_LAYER_VEC4 * 4;
  for (let i = 0; i < count && i < CLOUD_LAYER_MAX; i++) {
    const s = i * V;
    // (The deck's own top, DECK_TOP: a storm layer's slot holds its storm's.)
    STORM_IN[i * STORM_IN_FLOATS + 6] = stack[s] + (DECK_TOP[i] - stack[s]) * STORM_IN_SHARE[i];
  }
}
/** Each layer's stand-in column share (towering's over the deck's tallest), kept apart from the frame's lane it makes world y. */
export const STORM_IN_SHARE = new Float64Array(CLOUD_LAYER_MAX);
void CB_TYPE;
