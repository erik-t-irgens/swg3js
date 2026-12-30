// The clouds' model at run time (pass 3, wave 1, maker M): a world's stack of layers (its start, the clouds file's, and what
// the owner changes live), the shared level and drift in closed form, the frame's packing into the contract's layout
// (`cloudLayers.ts`) for the march and the map, the map's dispatch on the card, and `__debug.clouds(...)`'s model, layers,
// views and report, and the debug menu's `clouds` dials.
//
// WebGPU only: reached through the runtime (`GPU.rt.clouds`, made in `start.ts`); nothing here is imported by the WebGL path.
// The frame's path (`CloudRun.frame`, `dispatch`) allocates nothing: the world writes `CLOUD_IN`'s fields, the run writes
// its kept typed arrays and the march's feed in place.
import { CLOUD_DRAW, CLOUD_FEED, CLOUD_READS, setCloudsOn, tuneMarch } from './cloudTune.ts';
// Pass 3, wave 1 (maker V): the march's own views ({ view: 'distance' }, 'transmittance').
import { setMarchView } from './cloudTune.ts';
import { CLOUDS_TUNE_HOOK, CLOUD_ADVANCED, MAP_NO_SLIDER, MAP_WORDS, SHIP_CEILING_WORDS, cloudDialGroups, dialMarks, keptDials, needsStorms, needsWarp } from './cloudDials.ts';
import { CLOUD_SHELVES, type CloudPlace } from './cloudShelves.ts';
import { CLOUD_FACE, CLOUD_U, MARCH_ASK, cloudBandsProbe, cloudMarchReport, cloudPassNow, cloudProgramsProbe, recipeAsk } from './cloudMarch.ts';
// Row 24a's item 8: the clouds' shadow's dials, report and check.
import { CLOUD_SHADOW_TUNE, cloudSunReport, sunCheckBytes, sunCheckStats, tuneShadow } from './cloudSun.ts';
import { tuneDyn } from './cloudDyn.ts';
// The cut on our map (the one model): its dials, and the bake behind the loading screen when its dilation moves. The role swap: the
// lab's nearest cloud (`cutNear`) works his red at a place over numbers, against the place's own cut.
import { NOISE_KIT_NUM, RECIPE_CUT_N, RECIPE_TUNE, newRecipeColumn, recipeAllowanceOf, recipeBandOf, recipeColumnOf, recipeCutOf, recipeCutRowInto, recipeShapeAtInto, shapeTexelOf, tuneRecipe } from './cloudRecipe.ts';
import { SHAPE_NUM } from './cloudShape.ts';
import { TexelOut, cutTexelInto, evalTexel, texelLeastInto } from './cloudMap.ts';
import { CLOUD_LOOK, tuneLook } from './cloudShape.ts';
// The shape proof: the extinction and the light by depth's dials on the console and the menu.
import { tuneProfile } from './cloudProfile.ts';
// Ships' and bolts' light on the clouds, and a ship's shade on them.
import type { EngineShow } from '../../vehicles/engineThrust.ts';
import { tuneGlow } from './cloudGlow.ts';
import { GLOW_IN } from './cloudGlowGpu.ts';
import { glowGridReport } from './cloudGlowGrid.ts';
import { GLOW_BANDS, GLOW_SEE, glowReport, glowRows, glowRowsNone, type GlowBolt, type GlowRide } from './cloudGlowRows.ts';
import {
  CLOUD_BAND_FLOATS,
  CLOUD_FRAME_FLOATS,
  CLOUD_LAYER_MAX,
  CLOUD_LAYER_VEC4,
  CLOUD_LEVELS,
  CLOUD_MAP_RINGS,
  CLOUD_STACK_FLOATS,
  CLOUD_TYPES,
  CLOUD_TYPE_FLOATS,
  CLOUD_TYPE_TUNE,
  CLOUD_TYPE_WORDS,
  cleanLayer,
  copyStack,
  newCloudLayer,
  newStackFrame,
  packBands,
  BAND_UNDER,
  packCovers,
  packStack,
  packStackFrame,
  packTypes,
  COVER_FLOATS,
  setMixSoft,
  sharesAtLevel,
  CLOUD_MIX_SOFT,
  type CloudLayer,
  type CloudTypeId,
} from './cloudLayers.ts';
import { cloudDeckFor, cloudStartFor, heapsLaid, type CloudDeckId } from './cloudClimate.ts';
import { emptyCloudsFile, readCloudsFile, stackFromFile, type CloudsFileRead } from './cloudsFile.ts';
import { ADD_STARTS, editLayer, keepLine } from './cloudEdit.ts';
import {
  CLOUD_MAP_TUNE,
  CLOUD_MAP_TUNE_RANGE,
  CLOUD_REGION_MAX,
  CloudDrift,
  CloudMapFrame,
  MAP_TUNE_FLOATS,
  PLAN_FLOATS,
  REGION_DUST,
  REGION_RAIN,
  REGION_SNOW,
  evalRing,
  hash2,
  packMapTune,
  planRings,
  saltOf,
  sampleRing,
  type CloudMapTune,
} from './cloudMap.ts';
// Pass 3, W2b part B: the layout's heap table, lattices and frame, for the dials and the console's heaps.
import { LAT, LAYOUT_N, LAYOUT_ROT, LAYOUT_SALT0, RING_FLOATS, RING_LAT0, ensureHeapLut } from './cloudMap.ts';
// Pass 3, wave 2 (maker B): the card's rings kept wrapped, refreshed in parts.
import { CLOUD_MAP_PARTS, unwrapRing } from './cloudMap.ts';
import { cloudMapGpu, type CloudMapGpu } from './cloudMapGpu.ts';
// Pass 3, W2b part C: where rain falls, read from the twin at the camera for the weather.
import { RAIN_OVER, RainPlace, RainState, rainAtCamera, rainCloses, stepRain } from './cloudRain.ts';
import { RAIN_HERE, RAIN_KIND_WORDS, RAIN_ROWS, forgetRainHere } from '../../world/rainHere.ts';
// Pass 3, W2b part D: the ground under the clouds, its span for the bands, and the map's type coordinate read back.
import { CLOUD_GROUND, clearGround, groundAt, groundEdgeOf, makeGround, smoothGround, type GroundSource } from './cloudGround.ts';
// Pass 3, W2b fixer: the base channel's one rule, and the rows' least fall that counts as a wet level.
import { BASE_IO, ROWS_FALL_LEAST, baseScaleKept } from './cloudMap.ts';
import { iceOnly, mixDecodeInto, sheetLayerOf } from './cloudLayers.ts';
// The high clouds' pictures, asked for and let go by the world's sky.
import { SHEET_LOAD, sheetPictures, sheetPicturesSettled } from './cirrusSheetGpu.ts';
import { LEVEL_RATE, seedOf } from '../../world/weatherSchedule.ts';
import { sharedClock } from '../../world/sharedClock.ts';
import { WIND_PROFILES, WIND_TUNE, windEntryNow, windWorldOf, windWorldTable } from '../../world/wind.ts';
import { PACK_FLOATS, WindPattern, defaultWindTable } from '../../world/windMath.ts';
import type { DialGroup, DialSet, Dial } from '../../ui/dials.ts';
import { readDials } from '../../ui/dials.ts';
import { PALETTE_FALLBACK } from '../../core/palette.ts';
// Pass 3, wave 2 (maker B): the ships' ceiling follows the low deck; the map refreshed in parts in each layer's wrapped frame.
import { fairDeckTopOf } from './cloudCeiling.ts';
import { SHIP_CEILING, SHIP_CEILING_RANGE, setDeckTop, tuneShipCeiling } from '../../vehicles/shipCeiling.ts';
// Step 2's part A: the clouds' one scale (the world's start, the lab's dial, the drifts and the console's reads at it).
import { CLOUD_SCALE, CLOUD_SCALE_RANGE, cloudScaleHeld } from './cloudScale.ts';
// The types' pages of sliders by situation (the frame's step, the console's pages and situations, the report).
import { SHEET_IN, SHEET_KEY_COUNT, SHEET_STORM, SHEET_STRENGTH, SHEET_TUNE, SHEET_VALUE, SITUATIONS, SK, setSituationPreview, sheetsMoved, stepSheets, tuneSheets, tuneSituations, type SheetFeed } from './cloudSheets.ts';
import { STEP_SECONDS } from '../../world/weatherSchedule.ts';
// Step 3 (storms): the world's ceiling, the switch and the storm layers' numbers (part 1).
import { CB_TYPE, MARCH_COUNT, STORM_ANVIL, STORM_BAND, STORM_BAND_IN, STORM_COUNT, STORM_LAYERS, STORM_LAYER_FLOATS, STORM_NEAR, STORM_ONLY, STORM_TUNE, STORM_WORLD, WALKED, deckTopsBack, deckTopsKept, marchCountKept, standInTypesInto, stormLayersInto, tuneStorms, walkedInto } from './cloudStorm.ts';
// Where the clouds that are walked end and the kept pictures of the far sky begin.
import { BORDER_IN, BORDER_NEVER, BORDER_SEE, borderReport, borderStep } from './cloudBorder.ts';
import { FAR_CLOCK, FAR_EYE, FAR_FOOT, FAR_IN, FAR_ITSELF, FAR_LEAST, FAR_LEVEL, FAR_MOST, FAR_NEEDS, FAR_RAIN, FAR_RAIN_AT, FAR_SPEED, FAR_TO, FAR_WET, farCloudStep, howFarAsk, howFarReport, howFarStep } from './cloudHowFar.ts';
import { IN_ANY, IN_DAY, IN_FOOT, IN_HEAPS, IN_LEVEL, IN_LOW, IN_MID, IN_MIDDLE, IN_NOW, IN_TAU, IN_TOP, IN_VERSION, IN_WARP, IN_X, IN_Y, IN_Z, KEPT_CLOCK, KEPT_DECKS, KEPT_GREY, KEPT_IN, KEPT_TUNE, KEPT_USED, keptAsked, keptDialsStep, keptFlightInto, keptReport, keptStep, keptStormJumped, tuneKept } from './cloudKept.ts';
import { HORIZON_TUNE, REACH_SLIDER_TOP } from '../../world/horizon/horizonMath.ts';
// Step 3's part 3: the storm slice's numbers, its twin's read (the console's framing).
import { READ_AGE, READ_IN, READ_LIFE, READ_OUT, READ_TWO, STORM_SLICE_MOVED, STORM_SLICE_TEXEL, STORM_SLICE_U, stormReadKept, stormSliceFrameInto, stormSliceTwin, stormSlotsPerTexel } from './cloudStormSlice.ts';
// Step 3 (storms), part 2: the storm table.
import { LIST_REACH, STOOD_BY_HAND, STORM_ALIVE, STORM_FRAME_IN, STORM_IN, STORM_IN_FLOATS, STORM_STAND, STORM_STATE, STORM_TABLE, stormLayerRowsInto, stormLayersFrameInto, stormLetGo, stormTableReport, stormTableStep } from './cloudStormTable.ts';
// A hero storm: which storm wears a made shape, its loading, and the frame's hero.
import { HERO_NOW, HERO_SHAPES, HERO_RUN, HERO_WANT, handLifeInto, heroAsk, heroReport, heroRoomLeft, heroRunStep, heroShapeAsk, heroShapeOf, heroStandAge } from './cloudHeroRun.ts';
import { HERO_AGE, tuneHero } from './cloudHero.ts';
// The big storms the weather brings.
import { BIG_WORLD, BigStorms } from './cloudHeroWeather.ts';
// Lightning's light in the storms.
import { FLASH_IN, FLASH_LAND, flashByHand, flashNone, flashReport, flashStep, tuneFlash } from './cloudFlash.ts';
import { clearDayOf } from '../air/airParams.ts';
import { CLOUD_TUNE } from './cloudTune.ts';
import { BAKE_SWEEPS_VALID } from './cloudBake.ts';
import { recipeStormColumnOf } from './cloudRecipe.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** How closed a rainy sky is for everybody on a server: the number the slider starts at. */
const CLOSING_START = CLOUD_MAP_TUNE.rainClosed;

// ------------------------------------------------------------------------------------------------ the frame's inputs

/**
 * What the world hands the clouds each frame, written field by field (a number handed across a call is a number made): the
 * shared seconds the weather walks on (`Weather.windClock`), the day's time (0 midnight) and its length in seconds (the world's
 * own day, `DayCycle.lengthNow`), the camera, the weather's own continuous level and whether it follows the shared schedule (1)
 * or is held or forced on this machine (0), whether the world is a space zone, and whether the storms may flash (`cloudFlash.ts`).
 */
export class CloudInput {
  tau = 0.5;
  dayTime = 0.5;
  daySeconds = 7716.5;
  camX = 0.5;
  camY = 0.5;
  camZ = 0.5;
  wLevel = 0.5;
  wFollow = 1;
  space = 0;
  flashes = 1;
}
export const CLOUD_IN = new CloudInput();

/**
 * The clouds' own clock (4 December, "Cloud clock speed", `CLOUD_TUNE.clockSpeed`), worked where the clouds read the shared clock: the
 * world writes the clock the clouds read ([0], the weather's, `Weather.windClock`) and the shared clock's own reading, real time ([1],
 * `Weather.wallClock`), then `cloudClockStep` writes `CLOUD_IN.tau`. Kept besides: the speed in use ([2]), where the clouds' clock stood
 * when it last took a speed ([3]) and the real time it took it at ([4]). Typed, so the frame's numbers are held in place.
 */
export const CLOUD_CLOCK = new Float64Array([0.5, 0.5, 1, 0.5, 0.5]);

/**
 * `CLOUD_IN.tau` from `CLOUD_CLOCK`: at a speed of 1 the clock the clouds read, to the bit (today's); past 1, from where the clouds' clock
 * stood when the speed was taken, the speed times the real time since (a move of the slider takes the new speed from where the clock
 * stands, so nothing jumps; the lab's held weather clock is real time's still, so the clouds run in the lab too). Back at 1 the clouds
 * stand at the shared moment again at once. This machine's alone: nothing of the clouds is sent to another player. Allocates nothing.
 */
export function cloudClockStep(): void {
  const K = CLOUD_CLOCK;
  const s = CLOUD_TUNE.clockSpeed;
  if (!(s > 1)) {
    K[2] = 1;
    CLOUD_IN.tau = K[0];
    return;
  }
  if (K[2] !== s) {
    if (K[2] > 1) K[3] = K[3] + K[2] * (K[1] - K[4]);
    else K[3] = K[0];
    K[4] = K[1];
    K[2] = s;
  }
  CLOUD_IN.tau = K[3] + s * (K[1] - K[4]);
}

/** A place that forces its weather, in the world's frame (x, z, radius, kind): the run's regions (`setRegions`). */
export interface CloudRegion {
  x: number;
  z: number;
  r: number;
  kind: 'rain' | 'dust' | 'snow';
}

// ------------------------------------------------------------------------------------------------ the run

/** The anchors' layout: [drift x, z at the anchor; the base drift x, z at the anchor; the factor; the turn in radians]. */
const ANCHOR_W = 6;

/**
 * Step 2's part B fix: the most of the schedule's steps the slow level averages over (48, four hours of the shared clock: `sizeEase`'s
 * whole range, 600 game minutes, on any day up to 9.6 hours long; a star system's longest is 6), and the steps the window keeps (the
 * span, the step before it and the step ahead, within 64).
 */
const SLOW_MOST_STEPS = 48;
const SLOW_KEEP = 64;

/** How long the high clouds' pictures are kept after the last world that has a layer of ice (ms). */
const HIGH_KEPT_MS = 60000;

export class CloudRun {
  /** The world the run is attached to, and its start's key and line of why. */
  planetId = '';
  packId = '';
  /** The world whose ground rules or sky a world of his own borrows (its start's last key), or null. */
  borrowId: string | null = null;
  startKey: string | null = null;
  why = '';
  attached = false;
  /** The live stack (what the march and the map draw), its starts, and the file's read. */
  layers: CloudLayer[] = [];
  start: CloudLayer[] = [];
  file: CloudsFileRead = emptyCloudsFile();
  fileFrom: string | null = null;
  fileNotes: string[] = [];
  /** The world's ground: the median of its heights (m), what every layer's base stands on. */
  groundY = 0;
  /** Step 2's part A: the world's own clouds' scale (its climate's, `cloudScale.ts`); the scale now is `CLOUD_SCALE[0]`. */
  worldScale = 1;
  /** Step 3's part 1: the world's own storm ceiling (its climate's, metres over the ground, cloud space); the ceiling now is `STORM_WORLD[0]`. */
  worldCeiling = 11000;
  /** Pass 3, W2b part D: the camera's place in the world this frame (the map's face reads the ground's grid about it). */
  camX = 0.5;
  camZ = 0.5;
  readonly drift = new CloudDrift();
  /** The aloft speeds by whole level (m/s), and the tune they were made at (a dial moved makes them again). */
  readonly speeds = new Float64Array(CLOUD_LEVELS);
  private speedLow = Number.NaN;
  private speedFloor = Number.NaN;
  private seed = 0;
  private weights: number[] = [1];
  /** Each layer's anchor (`ANCHOR_W` numbers). */
  private readonly anchors = new Float64Array(CLOUD_LAYER_MAX * ANCHOR_W);
  /** The big storms this world's weather brings (`cloudHeroWeather.ts`). */
  readonly big = new BigStorms(this.anchors);
  /** What is left of a storm's flash at the camera this frame, by which the world lights its land (`World.flashIn`). */
  readonly flashLand = FLASH_LAND;
  /** Moves the weather's own clock on by so many minutes, set by the world that holds it (`world.ts`' `loadClouds`); null where there is none (the lab, a test). */
  clockOn: ((minutes: number) => void) | null = null;
  /** The level: held on this machine (`hold`, from `holdFrom` at `holdAt`), or let go at `freeAt` from `freeFrom`. */
  hold: number | null = null;
  private holdFrom = 0.5;
  private holdAt = 0.5;
  private freeAt = -1e12;
  private freeFrom = 0.5;
  /** The level the frame used, and where it came from (0 the schedule, 1 the weather's own, 2 a hold). */
  level = 0.5;
  levelFrom = 0;
  // The frame's kept arrays (the contract's layout).
  readonly stackF = new Float32Array(CLOUD_STACK_FLOATS);
  readonly typesF = new Float32Array(CLOUD_TYPE_FLOATS);
  readonly bandsF = new Float32Array(CLOUD_BAND_FLOATS);
  readonly frameF = new Float32Array(CLOUD_FRAME_FLOATS);
  readonly planF = new Float64Array(PLAN_FLOATS);
  readonly tuneF = new Float32Array(MAP_TUNE_FLOATS);
  /** Each layer's full drift and its wind (x, z, vx, vz), never wrapped: the march's feed and the plan's. */
  readonly fullDrift = new Float64Array(CLOUD_LAYER_MAX * 4);
  readonly sf = newStackFrame();
  readonly mf = new CloudMapFrame();
  count = 0;
  bands = 0;
  /** The regions in the world's frame, and how many. */
  private readonly regionsW = new Float64Array(CLOUD_REGION_MAX * 4);
  private regionsN = 0;
  /** Frames packed, and the main thread's cost of a frame (µs, the console's measure: the frame itself reads no clock). */
  frames = 0;
  cpuUs = 0.5;
  /** The stack's kept covers and swings, and the version its still parts were packed at. */
  readonly coversF = new Float64Array(CLOUD_LAYER_MAX * COVER_FLOATS);
  private packedVersion = -1;
  /** His notes of 5 December: the Heaps between storms the stack was last laid at (STORM_TUNE.heaps). */
  private heapsAt = 0;
  /** The map on the card, once asked (the switch on). */
  map: CloudMapGpu | null = null;
  private warming: Promise<void> | null = null;
  renderer: Any = null;
  version = 0;
  /** The map held as it stands (a read-back's check under way: the card's map must be the frame the twin is handed). */
  held = false;
  /**
   * Pass 3, wave 2 (maker B): the map refreshed in parts (`CLOUD_MAP_PARTS`), the whole rings written at the next dispatch
   * where `fullWant` is set (an arrival, the places moved, the map's tune, a read-back), where the stack's still parts were
   * packed anew, where a dispatch was missed (the switch off and on), or where a drawn layer's ring jumped past a texel; each
   * ring's centre corner's lattice index (x, z; never to the card), this frame's and the last dispatch's.
   */
  fullWant = true;
  /** The console's timing of the whole map every frame (`{ time: { full: true } }`), against the parts. */
  timeFull = false;
  private fullVersion = -1;
  private lastDispatchFrame = -2;
  /** Step 3's part 3: the storm table's version the storm slice was last written whole at (`STORM_STATE.version`). */
  private stormVersion = -1;
  /** Whether the storm stood by hand was drawn in a made shape last frame (`keptIn`). */
  private handWorn = false;
  /** The stack's version whose rain was last asked whether it closes the sky (`KEPT_GREY`). */
  private greyAt = -1;
  readonly ringIdx = new Float64Array(CLOUD_LAYER_MAX * 4);
  private readonly lastIdx = new Float64Array(CLOUD_LAYER_MAX * 4);
  /** Pass 3, W2b part C: the rain's read under the clouds at the camera (`cloudRain.ts`). */
  readonly rain = new RainState();
  /**
   * The stack drawn is a sky kept from the cloud lab (`clouds({ keep })`, its Keep this sky), not the world's: any other change of the
   * stack (an arrival, the world's start put back, the console's layers) makes it the world's again. The debug menu's "The sky".
   */
  kept = false;

  // ---------------------------------------------------------------- the world

  /**
   * A world arrived (behind its loading screen): its start, the file's layers for it, its ground, the schedule's seed and
   * weights and the wind's aloft speeds (`wind.ts` attached by the weather first). The drift is summed from its epoch here.
   * `skyId`: the world whose sky it stands under, whose saved clear day says how far off its big storms stand where it has none of its own.
   * `rain`: how hard rain falls on this world at each whole level (`weather.ts`' `worldRain`), which brings its big storms; none given, none come.
   */
  attach(o: { planetId: string; packId: string; borrowId?: string | null; skyId?: string | null; seed?: number; weights: readonly number[]; rain?: readonly number[]; groundY: number; renderer: Any }): void {
    this.planetId = o.planetId;
    this.packId = o.packId;
    this.borrowId = o.borrowId ?? null;
    this.renderer = o.renderer;
    const rains = (o.rain ?? []).map((fall) => fall > ROWS_FALL_LEAST);
    const s = cloudStartFor(o.planetId, o.packId, this.borrowId, rains.includes(true));
    this.startKey = s.key;
    this.why = s.why;
    this.start = s.layers;
    this.fileNotes = [];
    const got = stackFromFile(this.file, [o.planetId, o.packId], this.start, this.fileNotes);
    this.fileFrom = got.from;
    this.groundY = Number.isFinite(o.groundY) ? o.groundY : 0;
    // Step 2's part A: the world's clouds' scale (its climate's start, `cloudScale.ts`), taken about its ground.
    this.worldScale = cloudScaleHeld(s.scale);
    CLOUD_SCALE[0] = this.worldScale;
    CLOUD_SCALE[1] = this.groundY;
    // The ground's say follows the scale: the ground was made (`makeGround`, just before) smoothed at the scale that stood then, so
    // it is smoothed again here, behind the screen, where this world's own scale differs.
    this.groundSmoothed();
    // Step 2's part B: the world's air for Humid and Dry, and the last rain walked afresh (its fix: the slow level's steps go with the
    // schedule, `makeSpeeds`).
    this.worldMoist = s.moist + 0;
    // Step 3's part 1: the world's storm ceiling (its climate's, metres over the ground in cloud space; a world of his own its borrowed
    // world's), what a storm layer's cumulonimbus column reaches and its storm's top stands at with Storms on.
    this.worldCeiling = s.ceiling;
    STORM_WORLD[0] = s.ceiling;
    STORM_WORLD[1] = s.ceiling;
    this.rainEnd[1] = Number.NaN;
    // The schedule's own seed (the weather's: FNV-1a of the pack id), unless handed one.
    this.seed = (o.seed ?? seedOf(o.packId)) | 0;
    this.weights = o.weights.slice();
    this.speedLow = Number.NaN;
    this.makeSpeeds();
    this.anchors.fill(0);
    this.setLayers(got.layers, true);
    this.hold = null;
    this.freeAt = -1e12;
    // The drift summed from its epoch now, behind the screen (tens of milliseconds), not at the first frame: as far as the big storms' keeper begins, which
    // takes it from there, then to this moment.
    const now = CLOUD_IN.tau;
    this.drift.tau = this.big.earliest(now);
    this.drift.at();
    this.big.attach({ seed: this.seed, weights: this.weights, rains, clearKm: clearDayOf(o.planetId, o.skyId) }, now, this.drift, this.speeds, WIND_TUNE.heading.wanderPeriod);
    this.drift.tau = now;
    this.drift.at();
    this.attached = true;
    // Pass 3, W2b part C: the rain read at once at the first frame and its share snapped (no shower eased in over a world just come to).
    this.rain.snap = 1;
    this.rain.readAt = -1e12 + 0.5;
    RAIN_OVER[0] = -1;
    // The W2b fixer (part C's checker, item 6): the last world's read is not this one's.
    forgetRainHere();
    // The places that force their weather, as the world's index has them now (its file may land later: `regionsMoved` again).
    this.regionsMoved();
    this.publish();
    this.highPictures(true);
  }

  /**
   * Whether this world's weather may bring a big storm, told to who makes a made shape's programs (`HERO_WANT`), and its shape asked for where the clouds are wanted:
   * at an arrival, behind its loading screen (`warmBehindScreen` waits for it), else in play off the frame, for the clouds or "Big storms" switched on, or a chance
   * raised from nought. Asked again only where `again` says so (an arrival, the switch): a file that could not be had is not fetched anew at every slider's move.
   */
  bigStormsWanted(again = false): Promise<void> | null {
    const had = HERO_WANT[0] > 0.5;
    if (!this.attached || !this.big.want(this.layers) || !this.renderer || !CLOUD_DRAW.want) return null;
    return had && !again ? null : heroShapeAsk(HERO_WANT[0]);
  }

  /** The high clouds' pictures' let-go, under way since the last world that had them. */
  private highGoing: ReturnType<typeof setTimeout> | null = null;
  /**
   * The high clouds' pictures (`cirrusSheetGpu.ts`) asked for where this world's sky holds a layer of ice and the clouds are wanted: at an
   * arrival, behind its loading screen (a file that could not be had is tried again), else in play off the frame, for a layer added in
   * the lab or the clouds switched on. Kept while the world stands, whatever its layers become.
   */
  private highPictures(arrival: boolean): void {
    if (!this.attached || !this.renderer || !CLOUD_DRAW.want || sheetLayerOf(this.layers) < 0) return;
    if (this.highGoing !== null) clearTimeout(this.highGoing);
    this.highGoing = null;
    void sheetPictures(this.renderer, true, arrival);
  }
  /** No world wants them now: let go in a minute (near 80 MB of the card's), unless the next world does, so a trip between two that do reads nothing again. */
  private highLetGo(): void {
    if (SHEET_LOAD.state === 'none' || this.highGoing !== null) return;
    this.highGoing = setTimeout(() => {
      this.highGoing = null;
      void sheetPictures(this.renderer, false);
    }, HIGH_KEPT_MS);
  }

  /** One of this world's decks as a fresh layer at its real height and types (an `add` of a deck: `cloudEdit.ts`'s `StackHost`). */
  deckOf(deck: CloudDeckId): CloudLayer | null {
    return cloudDeckFor(deck, this.planetId, this.packId, this.borrowId);
  }

  /**
   * The world's places that force their weather, asked of whoever holds the places' index (the app's, set as its places are
   * first shown: `src/main.ts`), at an arrival and whenever the places move (a file landed, a write, a world state taken).
   */
  regionSource: (() => readonly CloudRegion[]) | null = null;
  regionsMoved(): void {
    const src = this.regionSource;
    if (src) this.setRegions(src());
  }

  /** The still parts packed again at the next frame (a type's tune moved: its column in a mix, its stretch in a streak). */
  touch(): void {
    this.version++;
    this.publish();
  }

  /**
   * Step 2's part A: the clouds' one scale set live (the lab's "Cloud scale", `clouds({ tune: { scale } })`), held to its range.
   * Numbers only: the stack is packed again at the next frame (its heights, cells and patches), the map laid again whole once, the
   * march's history let go (its clouds are others now); no program is built and nothing is baked again (the noise is cloud space).
   * The ships' ceiling follows the low deck's top. Answers the scale set.
   */
  setScale(v: number): number {
    const s = cloudScaleHeld(v);
    if (s !== CLOUD_SCALE[0]) {
      CLOUD_SCALE[0] = s;
      this.version++;
      this.fullWant = true;
      // The ground's say follows the scale: its smoothing is the scale times `groundSmooth` (tens of milliseconds, a moved dial's).
      this.groundSmoothed();
      // (Between worlds nothing is drawn: the next arrival publishes and sets the ceiling, at the world's own scale.)
      if (this.attached) {
        this.publish();
        setDeckTop(fairDeckTopOf(this.layers));
      }
    }
    return s;
  }

  /** Whether the clouds are wanted (the switch, the march's CLOUD_DRAW.want): the frame packs nothing while they are not. */
  wanted(): boolean {
    return CLOUD_DRAW.want;
  }

  /**
   * The switch set from the menu's Clouds row (`skyClouds`) and at the start of the game (the owner's ask, 30 November: on from
   * the start under our sky). `build` asks the map to build now (in play, off the frame, as the console's `on` does); without it
   * the next arrival warms it behind its loading screen. Answers the switch as it now stands.
   */
  setOn(on: boolean, build: boolean): boolean {
    setCloudsOn(on);
    if (on && build) this.ensureMap();
    if (on) this.highPictures(false);
    if (on) void this.bigStormsWanted(true);
    return CLOUD_DRAW.want;
  }

  /** Between worlds: nothing drawn, nothing packed. */
  detach(): void {
    this.attached = false;
    // (A storm stood by hand goes with its world: its place is that world's, and it would stand in the next one's weather's place.)
    stormLetGo();
    this.big.detach();
    heroRoomLeft();
    this.regionsN = 0;
    CLOUD_FEED.stack = null;
    CLOUD_FEED.count = 0;
    glowRowsNone();
    flashNone();
    // Pass 3, wave 2 (maker B): no deck known between worlds, so the ships' ceiling is its least.
    setDeckTop(Number.NaN);
    // Pass 3, W2b part D: no ground known between worlds (a world with no terrain keeps none: every ground term off).
    this.groundToken++;
    clearGround(CLOUD_GROUND);
    // The W2b fixer (part C's checker, item 6): nothing the clouds read stands between worlds (today's rain until they read again).
    forgetRainHere();
    this.highLetGo();
  }

  /**
   * Pass 3, W2b part D (the brief's item 5): the ground under the clouds made for the world arriving, behind its loading screen
   * (`world.ts`' `loadClouds`, after `detach` and before `attach`): the terrain's own rules on a coarse pole grid (the terrain
   * worker's, where it runs), else its heights asked place by place. The map's whole rings are written again at the next frame.
   */
  private groundToken = 0;
  async makeGround(src: GroundSource): Promise<void> {
    const token = ++this.groundToken;
    // The ground's say follows the clouds' scale: smoothed at the scale times `groundSmooth` (the scale standing now; `attach`
    // smooths it again where the arriving world's own differs).
    await makeGround(CLOUD_GROUND, src, () => token === this.groundToken, CLOUD_SCALE[0] * CLOUD_MAP_TUNE.groundSmooth);
    this.fullWant = true;
  }

  /**
   * The ground's smoothed grid made again where it was smoothed at another spread than the scale times `groundSmooth` (an arrival
   * at a world of another scale, a moved scale); the map's whole rings are written again. Not a frame's path (the frame keeps its
   * own catch-all for the dial): tens of milliseconds.
   */
  private groundSmoothed(): void {
    const G = CLOUD_GROUND;
    const want = CLOUD_SCALE[0] * CLOUD_MAP_TUNE.groundSmooth;
    if (G.on > 0 && G.smoothedAt !== want) {
      smoothGround(G, want);
      this.fullWant = true;
    }
  }

  /** The clouds file's text read at the loading screen (null: none), kept for every world until the next screen. */
  readFile(json: unknown): void {
    this.file = readCloudsFile(json);
  }

  /** The aloft speeds by whole level from the wind's world table (`wind.ts`'s aloft rule: the travel times `aloft.low`, floored). */
  private makeSpeeds(): void {
    const A = WIND_TUNE.aloft;
    this.speedLow = A.low;
    this.speedFloor = A.floor;
    const world = windWorldTable();
    if (!world) {
      for (let i = 0; i < CLOUD_LEVELS; i++) this.speeds[i] = A.floor;
    } else {
      const entry = windEntryNow() ?? windWorldOf(this.planetId || 'unknown');
      const p = new WindPattern(this.seed, this.weights, world, WIND_PROFILES, entry, WIND_TUNE as never, new Float32Array(PACK_FLOATS), defaultWindTable());
      for (let L = 0; L < CLOUD_LEVELS; L++) {
        const lv = L < world.levels ? L : world.levels - 1;
        const wp = p.worldProfileAt(lv);
        const travel = Math.max(wp.scale * world.speeds[lv], wp.floor, WIND_TUNE.gusts.travelFloor);
        this.speeds[L] = Math.max(travel * A.low, A.floor);
      }
    }
    this.drift.setWorld(this.seed, this.weights, this.speeds, WIND_TUNE.heading.wanderPeriod);
    // (An arrival hands the big storms' keeper its world after this; here the wind's own dial moved in play.)
    if (this.attached) this.big.windMoved(this.speeds, WIND_TUNE.heading.wanderPeriod);
    // Step 2's part B fix: the slow level's kept step levels are this schedule's no more.
    this.slowStep.fill(Number.NaN);
  }

  /** The places that force their weather (the world's frame), the nearest `CLOUD_REGION_MAX` taken each frame. */
  setRegions(list: readonly CloudRegion[]): void {
    const n = list.length < CLOUD_REGION_MAX ? list.length : CLOUD_REGION_MAX;
    for (let i = 0; i < n; i++) {
      const r = list[i];
      this.regionsW[i * 4] = r.x;
      this.regionsW[i * 4 + 1] = r.z;
      this.regionsW[i * 4 + 2] = r.r;
      this.regionsW[i * 4 + 3] = r.kind === 'dust' ? REGION_DUST : r.kind === 'snow' ? REGION_SNOW : REGION_RAIN;
    }
    this.regionsN = n;
    // Pass 3, wave 2 (maker B): the places moved, so the whole map at the next dispatch (and at an arrival, which sets them).
    this.fullWant = true;
  }

  // ---------------------------------------------------------------- the stack

  /**
   * The stack replaced (a start, the file's, the console's, a slider's). Each layer's drift keeps its place where a layer of
   * the same name had another drift or turn (anchored now, so the edit does not throw it across the sky; a reload puts it on
   * the shared drift again); `fresh` drops every anchor (an arrival). Clamped for safety only; past `CLOUD_LAYER_MAX`
   * layers the rest are left, in words.
   */
  setLayers(list: readonly CloudLayer[], fresh = false): string[] {
    const words: string[] = [];
    // A kept sky is laid by `keepSky`, which says so after this; any other stack is the world's (or the console's) again.
    this.kept = false;
    const next = copyStack(list.slice(0, CLOUD_LAYER_MAX));
    if (list.length > CLOUD_LAYER_MAX) words.push(`${list.length - CLOUD_LAYER_MAX} layer(s) past the ${CLOUD_LAYER_MAX} a world holds were left`);
    const old = this.layers;
    const oldAnchors = this.anchors.slice();
    this.anchors.fill(0);
    if (!fresh) {
      const D = this.drift;
      D.tau = CLOUD_IN.tau;
      D.at();
      for (let i = 0; i < next.length; i++) {
        const j = old.findIndex((l) => l.name === next[i].name);
        const L = next[i];
        const turn = (L.turn * Math.PI) / 180;
        const o = i * ANCHOR_W;
        if (j < 0) {
          this.plainAnchor(o, L.drift, turn);
          continue;
        }
        const a = j * ANCHOR_W;
        const was = old[j];
        if (was.drift === L.drift && was.turn === L.turn) {
          for (let k = 0; k < ANCHOR_W; k++) this.anchors[o + k] = oldAnchors[a + k];
          continue;
        }
        // Where the layer stands now under its old rule, carried on under the new from here.
        const ox = oldAnchors[a] + this.driftOf(oldAnchors, a, D.x, D.z, 0);
        const oz = oldAnchors[a + 1] + this.driftOf(oldAnchors, a, D.x, D.z, 1);
        this.anchors[o] = ox;
        this.anchors[o + 1] = oz;
        this.anchors[o + 2] = D.x;
        this.anchors[o + 3] = D.z;
        this.anchors[o + 4] = L.drift;
        this.anchors[o + 5] = turn;
      }
    } else for (let i = 0; i < next.length; i++) this.plainAnchor(i * ANCHOR_W, next[i].drift, (next[i].turn * Math.PI) / 180);
    this.layers = next;
    this.version++;
    this.publish();
    // Pass 3, wave 2 (maker B): the ships' ceiling follows the low deck's fair-weather top as he sets it.
    setDeckTop(fairDeckTopOf(next));
    return words;
  }

  /** The world's own stack (its start, the clouds file's layers where it names this world), kept until the world or the file changes. */
  private startMemo: { file: unknown; start: unknown; planet: string; pack: string; layers: readonly CloudLayer[] } | null = null;

  /**
   * This world's own stack as an arrival lays it (its start and the clouds file's): what each layer's slider in the debug menu is judged
   * against and goes back to (the lab-and-menu build: Reset all gives the world's sky back on whatever world it is pressed, where the
   * stack that stood when the menu was first opened may have been another world's).
   */
  worldStart(): readonly CloudLayer[] {
    const m = this.startMemo;
    if (m && m.file === this.file && m.start === this.start && m.planet === this.planetId && m.pack === this.packId) return m.layers;
    const layers = stackFromFile(this.file, [this.planetId, this.packId], this.start, []).layers;
    this.startMemo = { file: this.file, start: this.start, planet: this.planetId, pack: this.packId, layers };
    return layers;
  }

  private plainAnchor(o: number, mult: number, turn: number): void {
    this.anchors[o] = 0;
    this.anchors[o + 1] = 0;
    this.anchors[o + 2] = 0;
    this.anchors[o + 3] = 0;
    this.anchors[o + 4] = mult;
    this.anchors[o + 5] = turn;
  }

  /** A layer's drift since its anchor under its rule (axis 0 x, 1 z), from the base drift (dx, dz). The console's form. */
  private driftOf(A: Float64Array, a: number, dx: number, dz: number, axis: number): number {
    const ex = dx - A[a + 2];
    const ez = dz - A[a + 3];
    const c = Math.cos(A[a + 5]);
    const s = Math.sin(A[a + 5]);
    return A[a + 4] * (axis === 0 ? ex * c + ez * s : ez * c - ex * s);
  }

  /** The march's feed pointed at the run's arrays (its layers by reference, its version moved). */
  private publish(): void {
    CLOUD_FEED.stack = this.stackF;
    CLOUD_FEED.drift = this.fullDrift;
    CLOUD_FEED.layers = this.layers;
    CLOUD_FEED.version = this.version;
    CLOUD_FEED.bandTop = this.sf.bandTop;
    CLOUD_FEED.bands = this.bandsF;
    this.highPictures(false);
    void this.bigStormsWanted();
  }

  // ---------------------------------------------------------------- the level

  /** Hold the level on this machine (eased there at the weather's own rate), or let go (null) back to what it follows. */
  holdLevel(level: number | null): void {
    const now = CLOUD_IN.tau;
    if (level === null) {
      if (this.hold !== null) {
        this.freeFrom = this.level;
        this.freeAt = now;
      }
      this.hold = null;
      return;
    }
    const v = level < 0 ? 0 : level > CLOUD_LEVELS - 1 ? CLOUD_LEVELS - 1 : level;
    this.holdFrom = this.level;
    this.holdAt = now;
    this.hold = v;
  }

  /**
   * Pass 3, W2b part C: the level held reached at once (`clouds({ level, now: true })`): the bench's, whose clock stands still at
   * a held shared second, so a hold eased over the clock would never move from where it began (a view asking level 4 drew the
   * schedule's level). The console's hold eases as before.
   */
  holdNow(): void {
    if (this.hold !== null) this.holdFrom = this.hold;
  }

  // ---------------------------------------------------------------- the frame

  /**
   * The frame's numbers from `CLOUD_IN`: the level, the drift, the stack, its bands, the rings' plan, the regions and the
   * map's tune, into the kept arrays and the march's feed. Allocates nothing.
   */
  frame(): void {
    if (!this.attached) return;
    const I = CLOUD_IN;
    const tau = I.tau;
    // A dial of the wind aloft moved: the speeds made again and the drift summed again (a jump, as any change of the wind's rule).
    if (WIND_TUNE.aloft.low !== this.speedLow || WIND_TUNE.aloft.floor !== this.speedFloor) this.makeSpeeds();
    // The level.
    let followed = 0.5;
    // The schedule's level in closed form every frame (its walk kept hot and its next step kept, whatever the level follows).
    const S = this.drift.sched;
    S.tau = tau;
    S.at();
    if (I.wFollow > 0.5) {
      followed = S.level;
      this.levelFrom = 0;
    } else {
      followed = I.wLevel + 0;
      this.levelFrom = 1;
    }
    let lv = followed;
    const ramp = 1 / LEVEL_RATE;
    const h = this.hold;
    if (h !== null) {
      // Eased to the hold at the weather's rate (a level in 40 s): 0 to 4 over 160 s, "over minutes".
      const span = Math.abs(h - this.holdFrom) * ramp;
      // Math.min and Math.max: a conditional write of 0 or 1 makes the local a boxed value (CLAUDE.md).
      const f = span > 0 ? Math.min(1, Math.max(0, (tau - this.holdAt) / span)) : 1;
      lv = this.holdFrom + f * (h - this.holdFrom);
      this.levelFrom = 2;
    } else if (tau < this.freeAt + ramp * 4) {
      const span = Math.abs(followed - this.freeFrom) * ramp;
      const f = span > 0 ? Math.min(1, Math.max(0, (tau - this.freeAt) / span)) : 1;
      lv = this.freeFrom + f * (followed - this.freeFrom);
    }
    this.level = lv;
    // The drift, and each layer's under its anchor.
    const D = this.drift;
    D.tau = tau;
    D.at();
    const n = this.layers.length < CLOUD_LAYER_MAX ? this.layers.length : CLOUD_LAYER_MAX;
    const A = this.anchors;
    const fd = this.fullDrift;
    const sd = this.sf.drift;
    // Step 2's part A: each layer's drift is the clouds' one scale times its cloud-space drift (`cloudScale.ts`), so the clouds move
    // the same against their own size; its wind (m/s) stays the cloud space's, what the lean reads as the wind's strength (the
    // march's history moves by it times the scale: `prepareReuse`'s `ru.w`).
    const sc = CLOUD_SCALE[0];
    if (n === 0) {
      // A sky with no layer has its wind all the same, and the patches of the places' murk go by the first layer's (`murkNodes.ts`).
      fd[0] = sc * D.x;
      fd[1] = sc * D.z;
    }
    for (let i = 0; i < n; i++) {
      const a = i * ANCHOR_W;
      const ex = D.x - A[a + 2];
      const ez = D.z - A[a + 3];
      const c = Math.cos(A[a + 5]);
      const s = Math.sin(A[a + 5]);
      const m = A[a + 4];
      const dx = sc * (A[a] + m * (ex * c + ez * s));
      const dz = sc * (A[a + 1] + m * (ez * c - ex * s));
      const vx = m * (D.vx * c + D.vz * s);
      const vz = m * (D.vz * c - D.vx * s);
      fd[i * 4] = dx;
      fd[i * 4 + 1] = dz;
      fd[i * 4 + 2] = vx;
      fd[i * 4 + 3] = vz;
      let wx = dx % 65536;
      if (wx < 0) wx += 65536;
      let wz = dz % 65536;
      if (wz < 0) wz += 65536;
      sd[i * 4] = wx;
      sd[i * 4 + 1] = wz;
      sd[i * 4 + 2] = vx;
      sd[i * 4 + 3] = vz;
      // Step 3's part 2: the storm table's frame for the layer (its full drift, its turn and its drift factor's sign: its anvils' axes).
      const io = i * STORM_IN_FLOATS;
      STORM_IN[io + 1] = dx;
      STORM_IN[io + 2] = dz;
      STORM_IN[io + 3] = c;
      STORM_IN[io + 4] = s;
      STORM_IN[io + 5] = m;
    }
    // The stack at this level and hour.
    const sf = this.sf;
    const T = CLOUD_MAP_TUNE;
    sf.groundY = this.groundY + 0;
    sf.regions = this.regionsN;
    sf.level = lv;
    sf.hour = Math.cos(2 * Math.PI * (I.dayTime - 0.625));
    const wt = Math.min(1, Math.max(0, (lv - T.wetFrom) / Math.max(0.01, T.wetFull - T.wetFrom)));
    sf.wet = wt * wt * (3 - 2 * wt);
    // Pass 3, W2b part B: how far the weather field moves the level anywhere now (up, and down only on a day not wholly wet),
    // so a layer it lays somewhere keeps its slot though the level now holds none of it.
    const reach = T.weatherAmp * (1 - T.wetNarrow * sf.wet);
    sf.reachUp = reach;
    sf.reachDown = reach * (1 - sf.wet);
    // Pass 3, W2b part D (part B's checker, item 2): how much each deck's mean is held to its cover now over the field.
    sf.hold = T.holdMean;
    sf.holdEnds = T.holdEnds;
    let sec = tau % 65536;
    if (sec < 0) sec += 65536;
    sf.seconds = sec;
    // The stack's still parts packed when it changed (its layers, a dial of the mix), its frame's own every frame.
    // His notes of 5 December: "Heaps between storms" moved lays the stack again (a moved dial's cost, never a steady frame's).
    if (this.heapsAt !== STORM_TUNE.heaps) {
      this.heapsAt = STORM_TUNE.heaps;
      this.version++;
    }
    if (this.packedVersion !== this.version) {
      this.packedVersion = this.version;
      // (The storm decks' covers raised by "Heaps between storms": the stack itself at nought.)
      const laid = heapsLaid(this.layers, STORM_TUNE.heaps);
      this.count = packStack(laid, sf, this.stackF);
      packCovers(laid, this.coversF);
      // Step 3's part 1: each layer's own top as packed (a storm layer's slot holds its storm's top while it is one).
      deckTopsKept(this.stackF, this.count);
      // Step 3's part 2: each layer's storm rows (its cumulonimbus share by level, the potential's; whether it has a table at all).
      for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
        if (i < this.count && i < laid.length) stormLayerRowsInto(laid[i], i);
        else {
          STORM_IN[i * STORM_IN_FLOATS] = 0;
          STORM_ONLY[i] = 0;
        }
      }
    }
    // Step 3's part 1: every layer's own top back before the frame's packing reads it (`stormLayersInto` raises a storm layer's again).
    deckTopsBack(this.stackF, this.count);
    packStackFrame(this.count, this.coversF, sf, this.stackF);
    packTypes(this.typesF);
    // Step 3's part 3: with Storms on, cumulonimbus's row the stand-in's (towering's numbers, its thickness kept the deck's tallest).
    standInTypesInto(this.typesF);
    // Pass 3, W2b part C: each heap stands on its own base (the map's first slice's b, `baseSpread` either way about the
    // layer's), so the march's bands reach that far under each layer's base, and the march decodes the base at its scale.
    // Part D: and as far as the ground takes a base (`baseTerrain` of the ground's reach under and over the world's ground), the
    // channel's scale the same reach either way (`baseScaleOf`, written out: a number handed back from a call is a number made).
    // The W2b fixer (part D's checker, item 6): one rule with the tests' frames (`baseScaleKept`, through kept records).
    const G = CLOUD_GROUND;
    baseScaleKept(T, G);
    BAND_UNDER[0] = BASE_IO[2];
    CLOUD_FEED.baseScale = BASE_IO[1];
    this.mf.baseScale = CLOUD_FEED.baseScale;
    // The W2b fixer (part D's checker, item 1): the smoothed ground made again where its spread's dial moved (not a frame's
    // path: a moved dial's, tens of milliseconds); and (part C's checker, item 1) the weather's rows' wet levels for the rain.
    // The ground's say follows the clouds' scale: the spread is the scale times the dial (an arrival and a moved scale smooth it
    // before a frame does, `groundSmoothed`).
    if (G.on > 0 && G.smoothedAt !== sc * T.groundSmooth) {
      smoothGround(G, sc * T.groundSmooth);
      this.fullWant = true;
    }
    const RR = RAIN_ROWS;
    const rw = this.mf.rowsWet;
    for (let k = 0; k < 5; k++) rw[k] = RR.on > 0 && RR.fall[k] > ROWS_FALL_LEAST ? T.wetFromRows : 0;
    // Step 3's part 2: the storm table (where each storm of each layer holding cumulonimbus stands, born from the schedule's level at its
    // birth step or the level held here, its age, stage and anvil), then the storm layers now (part 1's cumulonimbus at a level the field
    // spans, part 2's storm alive in the window; a storm deck's, since the check of step 3, a storm of its own near: `cloudStorm.ts`'
    // `stormLayersInto`), each one's storm's top, and its band walked to its storms near.
    const SF = STORM_FRAME_IN;
    SF.tau = tau;
    SF.camX = I.camX + 0;
    SF.camZ = I.camZ + 0;
    SF.groundY = sf.groundY;
    SF.levelFrom = this.levelFrom;
    SF.levelNow = lv;
    SF.worldSeed = this.seed & 0xffffff;
    SF.version = this.version;
    stormLayersFrameInto(this.stackF, this.count);
    // The check of step 3: each layer's band's top as packed, where the storms near raise it from (a storm deck's its base: it lays no
    // cloud of its own). Written by plain writes into the kept record (a choice between two numbers read off the arrays is a number made).
    const V = CLOUD_LAYER_VEC4 * 4;
    for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
      STORM_BAND_IN[i] = 0;
      if (!(i < this.count)) continue;
      STORM_BAND_IN[i] = sf.bandTop[i];
      if (STORM_ONLY[i] > 0.5) STORM_BAND_IN[i] = this.stackF[i * V];
    }
    LIST_REACH[0] = CLOUD_TUNE.stormReach;
    // Where the clouds that are walked end this frame, and how far their own storms stand (`cloudBorder.ts`), from the eye, the lowest foot any drawn layer may have, the
    // world's highest land (its ground's grid; a world without one may have any) and the farthest land is drawn, a high eye's too.
    const BS = BORDER_SEE;
    BS[0] = CLOUD_TUNE.stormReach;
    BS[1] = I.camY;
    BS[2] = BORDER_NEVER;
    for (let i = 0; i < this.count; i++) {
      if (this.stackF[i * V] - BASE_IO[2] < BS[2]) BS[2] = this.stackF[i * V] - BASE_IO[2];
    }
    BS[3] = BORDER_NEVER;
    if (G.on > 0) BS[3] = G.hMax;
    BS[4] = Math.max(REACH_SLIDER_TOP, HORIZON_TUNE.reach);
    // The kept pictures' step before it, since it says where they are looked from and what share of the far sky each has. (While every cloud is walked there are none to step, but
    // for the one frame that lets go of the last ones.)
    KEPT_CLOCK[0] = CLOUD_CLOCK[1];
    keptDialsStep();
    if (keptAsked() || BORDER_IN[0] > 0) {
      this.keptIn();
      // And how far off they are to be walked, of this sky.
      const FI = FAR_IN;
      FI[FAR_MOST] = KEPT_USED.from * 1000;
      FI[FAR_LEAST] = KEPT_USED.nearest * 1000;
      FI[FAR_ITSELF] = KEPT_USED.itself;
      FI[FAR_CLOCK] = CLOUD_CLOCK[1];
      FI[FAR_EYE] = I.camY;
      FI[FAR_FOOT] = KEPT_IN[IN_FOOT];
      FI[FAR_WET] = KEPT_USED.rain * KEPT_GREY[0];
      FI[FAR_RAIN] = RAIN_OVER[0];
      FI[FAR_RAIN_AT] = KEPT_TUNE.rainAt * 1000;
      keptFlightInto(FI, FAR_SPEED, FAR_NEEDS);
      // (Where the weather is going: a level held here, or the schedule's own step; a level this machine's weather has says nothing of it.)
      FI[FAR_LEVEL] = lv;
      FI[FAR_TO] = lv;
      if (h !== null) FI[FAR_TO] = h;
      else if (this.levelFrom === 0) FI[FAR_TO] = S.here;
      howFarStep();
      howFarAsk();
      keptStep();
    }
    borderStep();
    // Step 3's part 5: cumulonimbus's sheet's overshoot now (its situations' too), which the storm layers' top and the slice's dome read.
    STORM_ANVIL[0] = SHEET_VALUE[SHEET_STORM * SHEET_KEY_COUNT + SK.overshoot];
    STORM_ANVIL[1] = SHEET_VALUE[SHEET_STORM * SHEET_KEY_COUNT + SK.overshootWidth];
    // The weather's big storm, where one lives now, into the stand (a storm stood by hand wins). Then which made shape is drawn this frame, if any: the table answers
    // with the nearest storm that wears it.
    this.big.step();
    heroAsk();
    stormTableStep(this.drift.sched, this.drift);
    stormLayersInto(this.stackF, this.count, sf, STORM_ALIVE);
    // The hero storm's numbers for the card, its place in the bands before they are packed, and the light bake's room for one.
    heroRunStep(this.stackF, this.count);
    // Which storm flashes now, by the shared clock itself (the clouds' own, which a slider quickens, would quicken the flashes past what is safe to look at).
    const FI = FLASH_IN;
    FI.t = CLOUD_CLOCK[1];
    FI.on = I.flashes;
    FI.camX = I.camX + 0;
    FI.camY = I.camY + 0;
    FI.camZ = I.camZ + 0;
    flashStep(this.stackF);
    // Step 3's part 3: the storm slice's numbers (each storm layer's window, the reach, the spot, the life's shares), and the slice
    // written whole where a layer became or stopped being a storm layer or the table was worked afresh (a page new to a layer is stale).
    stormSliceFrameInto(this.stackF, this.count);
    if (STORM_SLICE_MOVED[0] > 0.5 || this.stormVersion !== STORM_STATE.version) this.fullWant = true;
    this.stormVersion = STORM_STATE.version;
    // A storm layer's band walked to its storms near (the check of step 3: to each one's top by how near the nearest of its own cloud comes,
    // whole within the reach, from the layer's own band top, a storm deck's from its base), never to the ceiling at once: a storm far off
    // neither merges the decks' bands nor moves the march's walk over them as it comes into sight.
    const SL = STORM_LAYERS;
    const tops = sf.bandTop;
    for (let i = 0; i < this.count; i++) {
      if (SL[i * STORM_LAYER_FLOATS] > 0.5) tops[i] = STORM_BAND[i];
    }
    this.bands = packBands(this.stackF, this.count, this.bandsF, sf.bandTop);
    const fr = this.frameF;
    // The march's layer count: the stack's but a storm deck idle at its end (the check of step 3: `marchCountKept`).
    marchCountKept(this.stackF, this.count);
    // And what of it the clouds that are walked may meet.
    walkedInto(this.stackF, this.count, tops, HERO_NOW);
    fr[0] = MARCH_COUNT[0];
    fr[1] = this.bands;
    fr[2] = lv;
    fr[3] = sec;
    // The heaps' life as a wrapped whole number and a fraction of the shared seconds over it.
    const mf = this.mf;
    mf.groundY = this.groundY + 0;
    if (T.cellLife > 0) {
      const u = tau / T.cellLife;
      const fl = Math.floor(u);
      let li = fl % 65536;
      if (li < 0) li += 65536;
      mf.lifeI = li;
      mf.lifeF = u - fl;
    } else {
      mf.lifeI = 0;
      mf.lifeF = 0;
    }
    // Pass 3, W2b part B: the groups' life the same way, the level the weather field moves about, the world's seed (the field's
    // salts) and the one wind aloft's full drift (the field's frame), before the plan reads them.
    if (T.groupLife > 0) {
      const u = tau / T.groupLife;
      const fl = Math.floor(u);
      let li = fl % 65536;
      if (li < 0) li += 65536;
      mf.groupI = li;
      mf.groupF = u - fl;
    } else {
      mf.groupI = 0;
      mf.groupF = 0;
    }
    mf.level = lv;
    // (Who is rained on and who is seen goes by it, so where a server is there nobody has a closing of his own: the number it starts at, whatever the slider says.)
    mf.closing = T.rainClosed;
    if (sharedClock.shared) mf.closing = CLOSING_START;
    mf.worldSeed = this.seed & 0xffffff;
    // Step 2's part A: the weather field's frame drifts with the clouds, at the scale (as each layer's drift above).
    mf.aloftX = sc * D.x;
    mf.aloftZ = sc * D.z;
    // Pass 3, W2b part D: the camera, for the face's read of the ground's grid.
    this.camX = I.camX + 0;
    this.camZ = I.camZ + 0;
    planRings(this.stackF, this.count, I, fd, T, this.planF, this.ringIdx, mf);
    // The regions relative to the camera.
    const rn = this.regionsN;
    const R = mf.regions;
    const W = this.regionsW;
    for (let i = 0; i < rn; i++) {
      R[i * 4] = W[i * 4] - I.camX;
      R[i * 4 + 1] = W[i * 4 + 1] - I.camZ;
      R[i * 4 + 2] = W[i * 4 + 2];
      R[i * 4 + 3] = W[i * 4 + 3];
    }
    mf.regionCount = rn;
    packMapTune(T, mf, this.tuneF);
    // How much cloud stands far off, for the next frame's border (`cloudHowFar.ts`; only while it moves by itself).
    if (KEPT_USED.from > 0 && KEPT_USED.itself > 0.5) farCloudStep(this.stackF, this.typesF, this.planF, mf, T, this.count);
    // And whether rain closes this world's sky at all, once a stack: no picture of such a sky is made ready where it never does.
    if (KEPT_USED.rain > 0.5 && this.greyAt !== this.version) {
      this.greyAt = this.version;
      KEPT_GREY[0] = rainCloses(this.stackF, this.typesF, this.planF, mf, T, this.count) ? 1 : 0;
    }
    // Pass 3, W2b part C (item 4b): the twin read at the camera and its ring a few times a second, the share of today's rain
    // the cloud over the camera rains eased, for the weather (`src/world/rainHere.ts`).
    const rs = this.rain;
    rs.tau = tau;
    // The role swap's fixer: the camera's world place and the full drift, for whether the cut draws cloud over a place.
    rs.camX = this.camX;
    rs.camZ = this.camZ;
    rs.drift = fd;
    // Every type's page by situation, the high clouds' with them (`cloudSheets.ts`): the strengths' inputs written field by field, then the
    // types' values and each layer's numbers, before the rain asks where the cut draws cloud (it reads them) and the march writes them.
    const SI = SHEET_IN;
    SI.tau = tau;
    SI.hour = 24 * I.dayTime;
    SI.level = lv;
    SI.moist = this.worldMoist + 0;
    SI.wind = Math.sqrt(D.vx * D.vx + D.vz * D.vz);
    SI.daySeconds = I.daySeconds + 0;
    this.rainSheetStep();
    this.slowLevelStep();
    const sfd = this.sheetFeed;
    sfd.count = this.count;
    sfd.layers = this.layers;
    stepSheets(sfd);
    stepRain(this.stackF, this.typesF, this.planF, mf, T, this.count, rs);
    CLOUD_FEED.count = this.count;
    // The look wave, round 2: the shared clock for the detail's and the curl's own clocks (`writeEvolve`). Its finisher: the
    // unwrapped seconds, since `writeEvolve` takes each clock's fraction of its tile itself; the 65536 s wrap above jumped the
    // detail by a part of its tile every 18.2 hours.
    CLOUD_FEED.seconds = tau;
    this.frames++;
  }

  /**
   * The kept pictures' inputs for this frame (`cloudKept.ts`): the clocks, the eye, the heights the clouds stand between but for their storms, and the winds of the lowest
   * layer and of the one over it. From the stack as packed, each layer's drift and the clouds' one scale, which it reads itself: a fraction handed to it was a number made
   * every frame. Allocates nothing.
   */
  private keptIn(): void {
    const sc = CLOUD_SCALE[0];
    const K = KEPT_IN;
    const I = CLOUD_IN;
    const S = this.stackF;
    const tops = this.sf.bandTop;
    const fd = this.fullDrift;
    const V = CLOUD_LAYER_VEC4 * 4;
    K[IN_TAU] = I.tau;
    K[IN_NOW] = CLOUD_CLOCK[1];
    K[IN_X] = I.camX;
    K[IN_Y] = I.camY;
    K[IN_Z] = I.camZ;
    K[IN_DAY] = I.dayTime;
    K[IN_VERSION] = this.version;
    K[IN_LEVEL] = this.level;
    K[IN_ANY] = 0;
    K[IN_FOOT] = BORDER_NEVER;
    K[IN_TOP] = -BORDER_NEVER;
    K[IN_HEAPS] = -BORDER_NEVER;
    K[IN_WARP] = sc * CLOUD_LOOK.warp;
    // (A storm stood by hand puts on its made shape once that shape's programs are here, whole, in one frame.)
    const worn = STORM_STAND[0] === STOOD_BY_HAND && HERO_NOW[0] > 0.5;
    if (worn !== this.handWorn) {
      this.handWorn = worn;
      handStormJumped();
    }
    let low = 0;
    let mid = 0;
    for (let i = this.count - 1; i >= 0; i--) {
      const o = i * V;
      // (Its lean a metre up, as the walk works it: the look's by the wind aloft, twice that at the most.)
      const wx = S[o + 14];
      const wz = S[o + 15];
      const wl = Math.sqrt(wx * wx + wz * wz);
      const lean = (CLOUD_LOOK.lean * Math.min(wl * 0.1, 2)) / Math.max(wl, 1e-3);
      KEPT_DECKS[i * 4] = S[o];
      KEPT_DECKS[i * 4 + 1] = wx * lean;
      KEPT_DECKS[i * 4 + 2] = wz * lean;
      KEPT_DECKS[i * 4 + 3] = STORM_BAND[i];
      // (A layer of no cloud, a storm deck with no storm, and the high clouds' sheets, which no program walks, are not among them.)
      const storms = STORM_ONLY[i] > 0.5;
      if (storms ? !(STORM_ALIVE[i] > 0) : !(S[o + 7] > 0) || S[o + 27] > 0.5) continue;
      if (!(S[o + 2] > 0)) continue;
      K[IN_ANY] = 1;
      if (S[o] - BASE_IO[2] < K[IN_FOOT]) K[IN_FOOT] = S[o] - BASE_IO[2];
      if (storms) {
        if (tops[i] > K[IN_HEAPS]) K[IN_HEAPS] = tops[i];
        continue;
      }
      if (tops[i] > K[IN_TOP]) K[IN_TOP] = tops[i];
      mid = low;
      low = i;
    }
    if (I.space > 0.5) K[IN_ANY] = 0;
    // (Storms alone: rows as high as their own heaps.)
    if (K[IN_TOP] < K[IN_FOOT]) K[IN_TOP] = Math.max(K[IN_HEAPS], K[IN_FOOT] + 100);
    if (mid < low) mid = low;
    K[IN_MIDDLE] = mid;
    for (let k = 0; k < 2; k++) {
      K[IN_LOW + k] = fd[low * 4 + k];
      K[IN_LOW + 2 + k] = sc * fd[low * 4 + 2 + k];
      K[IN_MID + k] = fd[mid * 4 + k];
      K[IN_MID + 2 + k] = sc * fd[mid * 4 + 2 + k];
    }
  }

  /**
   * The engines and bolts near a cloud and the ships over one, for the clouds' light and shade of them (`cloudGlowRows.ts`): after `frame`, from
   * its camera and its bands, and by the light's way the clouds were last drawn with, which turns too slowly for a frame to matter.
   */
  shipsNear(vehicles: readonly GlowRide[], peers: readonly EngineShow[], bolts: { readonly bolts: readonly GlowBolt[]; readonly stepped: number }): void {
    if (!this.attached) return;
    const S = GLOW_SEE;
    const L = GLOW_IN;
    S[0] = CLOUD_IN.camX;
    S[1] = CLOUD_IN.camY;
    S[2] = CLOUD_IN.camZ;
    S[3] = bolts.stepped;
    S[4] = L[3];
    S[5] = L[4];
    S[6] = L[5];
    S[7] = L[6];
    GLOW_BANDS.rows = this.bandsF;
    GLOW_BANDS.n = this.bands;
    glowRows(vehicles, peers, bolts.bolts);
  }

  /** What the types' pages are worked from (the stack, the drift and the layers by reference; the count written each frame). */
  readonly sheetFeed: SheetFeed = { stack: this.stackF, count: 0, drift: this.fullDrift, layers: [] };
  /** The world's air (its climate's character, `cloudClimate.ts`' `moist`): what Humid and Dry read at its fair level. */
  worldMoist = 0.5;
  /**
   * The schedule's last rain's end (shared seconds: the start of the first dry step after a raining one; -1 none within reach), the
   * step it was walked at, the rows' wet levels then, whether that step rained (1) and the wet ramp's middle then.
   */
  private readonly rainEnd = new Float64Array([-1, Number.NaN, -1, 0.5, Number.NaN]);
  /** `rainsLevel`'s whole level asked and its answer (1 it rains, 0 dry); `rainsStep`'s step asked (fields: no number across a call). */
  private rainLv = 0.5;
  private rainOut = 0.5;
  private rainAsk = 0.5;

  /**
   * Whether a whole level `rainLv` rains, into `rainOut`: the weather's rows say rain falls there, or the clouds' wet ramp stands past
   * its middle there. The one rule both the rain's end and how wet the level is now are read by (step 2's part B fix: After rain's
   * onset and its "still wet" were two rules, so it came in at whole strength the moment rain began).
   */
  private rainsLevel(): void {
    const RR = RAIN_ROWS;
    const T = CLOUD_MAP_TUNE;
    const L = this.rainLv;
    this.rainOut = 0;
    if (L >= 0.5 * (T.wetFrom + T.wetFull) || (RR.on > 0 && RR.fall[Math.min(4, Math.max(0, Math.round(L)))] > ROWS_FALL_LEAST)) this.rainOut = 1;
  }

  /** Whether the schedule's step `rainAsk` rains, into `rainOut` (its level through the run's own schedule's memo). */
  private rainsStep(): void {
    const S = this.drift.sched;
    S.askStep = this.rainAsk;
    S.levelAsked();
    this.rainLv = S.asked;
    this.rainsLevel();
  }

  /**
   * The situation After rain's inputs, into `SHEET_IN` (fields read and written: no number crosses a call), both by the one rule of
   * which whole levels rain (`rainsLevel`), so the rain's end and the wetness after it never disagree:
   *   - `wetNow`, how wet the level the clouds draw now is: that rule at the whole levels either side, eased between them as the level
   *     is (following the schedule, the step before's rain eased to the step's over the level's 40 s ease): 1 while it rains, 0 dry;
   *   - `sinceRain`, seconds since the schedule's rain last ended: the start of the latest step at or before now that is dry after a
   *     raining one (while rain comes back, still the last end's, so After rain goes out over the ease as the wetness comes in), -1
   *     where none did within `afterSpan`'s reach. Carried on at each step's turn, walked back whole only where the record cannot
   *     carry on (an arrival, a clock moved by more than a step, the rows or the ramp changed); a pure function of the world and the
   *     shared clock, so every player has the same.
   */
  private rainSheetStep(): void {
    const RR = RAIN_ROWS;
    const SI = SHEET_IN;
    const c = Math.min(4, Math.max(0, this.level));
    const lo0 = Math.floor(c);
    const hi0 = lo0 < 4 ? lo0 + 1 : lo0;
    this.rainLv = lo0;
    this.rainsLevel();
    const ra = this.rainOut;
    this.rainLv = hi0;
    this.rainsLevel();
    const rb = this.rainOut;
    SI.wetNow = ra + (rb - ra) * (c - lo0);
    const tau = SI.tau;
    const step = Math.floor(tau / STEP_SECONDS);
    const rowsKey = RR.on > 0 ? RR.fall[0] + 2 * RR.fall[1] + 4 * RR.fall[2] + 8 * RR.fall[3] + 16 * RR.fall[4] : -1;
    const E = this.rainEnd;
    const T = CLOUD_MAP_TUNE;
    const mid = 0.5 * (T.wetFrom + T.wetFull);
    // The step now asked every frame (kept hot: code run only now and then runs unoptimised and makes every number it works out), the
    // end carried on at a step's turn; the whole walk back only where the record cannot carry on, which gives the same answer as
    // walking every frame. (The run's own schedule, `CloudSchedule`: the same levels as the weather's `levelAtStep`, read through its
    // kept memo with no number made; the step now is in the memo already, `at` walked it this frame.)
    this.rainAsk = step;
    this.rainsStep();
    const rNow = this.rainOut;
    const carry = E[2] === rowsKey && E[4] === mid && (E[1] === step || E[1] === step - 1);
    if (carry) {
      // A step turned: dry now after a raining step is the rain's end, at this step's start.
      if (E[1] === step - 1 && rNow === 0 && E[3] === 1) E[0] = step * STEP_SECONDS;
      E[1] = step;
      E[3] = rNow;
    } else {
      E[1] = step;
      E[2] = rowsKey;
      E[3] = rNow;
      E[4] = mid;
      E[0] = -1;
      const reach = Math.min(64, Math.ceil(SHEET_TUNE.afterSpan / STEP_SECONDS) + 1);
      // Back from now: the latest step that is dry while the one before it rained.
      let rj = rNow;
      for (let k = 0; k <= reach; k++) {
        this.rainAsk = step - k - 1;
        this.rainsStep();
        if (rj === 0 && this.rainOut === 1) {
          E[0] = (step - k) * STEP_SECONDS;
          break;
        }
        rj = this.rainOut;
      }
    }
    // (By plain branches: a choice between a whole number and a fraction makes the fraction a number.)
    if (E[0] < 0) SI.sinceRain = -1;
    else SI.sinceRain = tau - E[0];
  }

  /** The slow level's window: each step's level kept by its step modulo `SLOW_KEEP` (its step beside it), and the scratch. */
  private readonly slowStep = new Float64Array(SLOW_KEEP).fill(Number.NaN);
  private readonly slowLv = new Float64Array(SLOW_KEEP);
  /** [0] a step's level answered, [1] the span (s), [2] the window's start, [3] the sum, [4] [5] the step's levels before and its own, [6] [7] the ease's integral at the piece's ends, [8] the average. */
  private readonly slowK = new Float64Array(9);
  /** The step `slowLevelOf` asks (a field: no number across a call). */
  private slowAsk = 0.5;

  /** The schedule's level at step `slowAsk` into `slowK[0]`: kept by the window, walked through the schedule's memo where not. */
  private slowLevelOf(): void {
    const k = this.slowAsk;
    const i = k - SLOW_KEEP * Math.floor(k / SLOW_KEEP);
    if (this.slowStep[i] !== k) {
      const S = this.drift.sched;
      S.askStep = k;
      S.levelAsked();
      this.slowStep[i] = k;
      this.slowLv[i] = S.asked;
    }
    this.slowK[0] = this.slowLv[i];
  }

  /**
   * Step 2's part B fix: the slow level the sizes, the swirl and the lean follow (`SHEET_IN.levelSlow`, `windSlow`): the schedule's
   * level averaged over the last `sizeEase` game minutes of the shared clock, in closed form (each step's piece of the window
   * integrated exactly: the step before's level, then the level's ease to the step's own at `LEVEL_RATE`, a share of `R u^2 / 2`
   * then `u - 1 / (2R)`), so it keeps no history and every player has the same at the same moment, and a level step comes in evenly
   * over the span. A level held or forced on this machine (the frame's level not the schedule's) is taken as it stands. The wind
   * aloft at it is the drift's own speeds' (the wind follows the schedule, as the drift does). Allocates nothing.
   */
  private slowLevelStep(): void {
    const SI = SHEET_IN;
    const S = this.drift.sched;
    const K = this.slowK;
    const tau = SI.tau;
    const step = Math.floor(tau / STEP_SECONDS);
    // The step ahead asked afresh every frame (its level is in the schedule's memo: `at` walked it), so the window's own keeping runs
    // hot and a step's turn finds its level kept.
    this.slowAsk = step + 1;
    this.slowStep[step + 1 - SLOW_KEEP * Math.floor((step + 1) / SLOW_KEEP)] = Number.NaN;
    this.slowLevelOf();
    K[1] = Math.min((SHEET_TUNE.sizeEase * Math.max(SI.daySeconds, 1)) / 1440, SLOW_MOST_STEPS * STEP_SECONDS);
    K[8] = S.level;
    if (K[1] >= 1) {
      K[2] = tau - K[1];
      K[3] = 0;
      const r = LEVEL_RATE;
      const e1 = 1 / r;
      const kA = Math.floor(K[2] / STEP_SECONDS);
      for (let k = kA; k <= step; k++) {
        const st = k * STEP_SECONDS;
        const lo = Math.max(K[2], st);
        const hi = Math.min(tau, st + STEP_SECONDS);
        if (!(hi > lo)) continue;
        this.slowAsk = k - 1;
        this.slowLevelOf();
        K[4] = K[0];
        this.slowAsk = k;
        this.slowLevelOf();
        K[5] = K[0];
        // The ease's integral from the step's start to each end (by plain branches into the kept slots: the lesson on a choice).
        const ua = lo - st;
        const ub = hi - st;
        K[6] = ua - 0.5 * e1;
        if (ua < e1) K[6] = 0.5 * r * ua * ua;
        K[7] = ub - 0.5 * e1;
        if (ub < e1) K[7] = 0.5 * r * ub * ub;
        K[3] = K[3] + K[4] * (hi - lo) + (K[5] - K[4]) * (K[7] - K[6]);
      }
      K[8] = K[3] / K[1];
    }
    // The wind aloft at the averaged level (the drift's speeds by whole level, eased between them as the drift's own are).
    const lc = Math.min(4, Math.max(0, K[8]));
    const l0 = Math.floor(lc);
    const l1 = l0 < 4 ? l0 + 1 : l0;
    const sp = this.drift.speeds;
    SI.windSlow = Math.abs(sp[l0] + (lc - l0) * (sp[l1] - sp[l0]));
    SI.levelSlow = K[8];
    if (!(this.level === S.level)) SI.levelSlow = this.level + 0;
  }

  /** The map rewritten on the card for this frame (the march's `CLOUD_FACE.frame`, before it marches). */
  dispatch(): void {
    const map = this.map;
    if (!map || !map.warmed || !this.attached || !this.renderer || this.held) return;
    map.write(this);
    // Pass 3, wave 2 (maker B): a part of each ring, or the whole where a part would leave too much behind (`fullWant`).
    let full = this.fullWant || this.timeFull || this.fullVersion !== this.version || this.frames - this.lastDispatchFrame > 1;
    const idx = this.ringIdx;
    const last = this.lastIdx;
    const n = this.count * 4;
    for (let k = 0; k < n; k++) {
      const d = idx[k] - last[k];
      if (d > 1 || d < -1) full = true;
    }
    for (let k = 0; k < CLOUD_LAYER_MAX * 4; k++) last[k] = idx[k];
    // Step 3's part 3: the storm slice beside the rings wherever a storm layer stands now (a fair sky dispatches the rings alone).
    map.compute(this.renderer, full, STORM_COUNT[0] > 0);
    this.fullWant = false;
    this.fullVersion = this.version;
    this.lastDispatchFrame = this.frames;
  }

  /** The map made and its computes compiled (off the frame); the march's face handed over. True once ready. */
  ensureMap(): boolean {
    if (!this.renderer) return false;
    if (!this.map) {
      this.map = cloudMapGpu();
      CLOUD_FACE.face = this.map.face;
    }
    if (!this.map.warmed && !this.warming) this.warming = this.map.warm(this.renderer).catch((e: unknown) => console.warn(`clouds: the map's computes did not compile: ${String(e)}`));
    return this.map.warmed && this.attached;
  }

  /** The map warmed behind a loading screen (an arrival with the switch on), and the high clouds' pictures here, where this sky has any. */
  async warmBehindScreen(): Promise<void> {
    if (!CLOUD_DRAW.want) return;
    this.ensureMap();
    // (A big storm's shape beside them, on a world whose weather may bring one: its programs are made with the clouds' others, `cloudMarch.ts`.)
    const shape = this.bigStormsWanted(true);
    if (this.warming) await this.warming;
    await sheetPicturesSettled();
    if (shape) await shape;
  }
}

export const CLOUD_RUN = new CloudRun();

// The march's hooks: whether the map has landed (the face handed over as it is made) and the dispatch before the march; the packed stack reaches the march through CLOUD_FEED.
CLOUD_FACE.ready = () => CLOUD_RUN.ensureMap();
CLOUD_FACE.frame = () => CLOUD_RUN.dispatch();

// ------------------------------------------------------------------------------------------------ the world's side

/**
 * The world's ground for the clouds: the median of its heights over a grid of `n` × `n` points across ±`reach` metres,
 * skipping any the terrain does not answer (the arrival's, behind the screen).
 */
export function groundMedianOf(heightAt: (x: number, z: number) => number | null | undefined, reach = 7000, n = 15): number {
  const v: number[] = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -reach + (2 * reach * i) / (n - 1);
      const z = -reach + (2 * reach * j) / (n - 1);
      const h = heightAt(x, z);
      if (typeof h === 'number' && Number.isFinite(h)) v.push(h);
    }
  }
  if (!v.length) return 0;
  v.sort((a, b) => a - b);
  return v[Math.floor(v.length / 2)];
}

/**
 * Pass 3, W2b part D: the cloud ground in words for the report: where it came from, its grid, its reach about the world's ground,
 * and the ground under the camera, so each layer's base reads over the world's ground (its `base`) and over the ground here.
 */
function edgeHere(G: typeof CLOUD_GROUND, r: { camX: number; camZ: number }): number {
  return groundEdgeOf(G.n, (r.camX - G.x0) / G.step, (r.camZ - G.z0) / G.step);
}
function groundReport(): Record<string, unknown> {
  const G = CLOUD_GROUND;
  const r = CLOUD_RUN;
  if (!(G.on > 0)) return { on: false, why: 'no ground made for this world: every ground term is off' };
  const here = groundAt(G, r.camX, r.camZ);
  const round1 = (v: number): number => Math.round(v * 10) / 10;
  return {
    on: true,
    from: G.from,
    grid: `${G.n}² every ${G.step} m from (${round1(G.x0)}, ${round1(G.z0)}): ±${round1(((G.n - 1) * G.step) / 2000)} km`,
    reference: round1(G.hRef),
    least: round1(G.hMin),
    most: round1(G.hMax),
    madeMs: Math.round(G.ms),
    // The W2b fixer: the spread the cover's terms read the ground smoothed at, and how much the ground has its say here (one a fade's
    // width inside the grid, nought past it).
    smoothedAt: G.smoothedAt,
    sayHere: Math.round(edgeHere(G, r) * 1000) / 1000,
    underCamera: round1(here),
    // Each layer's base over the world's ground and over the ground here (its own, before a heap's spread: the share of the rise
    // here every base follows, `baseTerrain`, by the say here).
    layersOverHere: r.layers.slice(0, CLOUD_LAYER_MAX).map((l) => ({ name: l.name, overWorld: round1(CLOUD_SCALE[0] * l.base), overHere: round1(r.groundY + CLOUD_SCALE[0] * l.base + CLOUD_MAP_TUNE.baseTerrain * (here - G.hRef) * edgeHere(G, r) - here) })),
  };
}

/** The places of a world's index that force their weather, as the clouds' regions (a box's middle and half its larger side). */
export function regionsOfPlaces(idx: { weatherHeld: { count: number; box: Float64Array; tag: Int32Array }; rows: readonly { weather?: string | null }[]; world: { weather?: string | null } | null }): CloudRegion[] {
  const out: CloudRegion[] = [];
  const L = idx.weatherHeld;
  for (let i = 0; i < L.count; i++) {
    const w = idx.rows[L.tag[i]]?.weather;
    if (w !== 'rain' && w !== 'dust' && w !== 'snow') continue;
    const b = L.box;
    const x = (b[i * 4] + b[i * 4 + 2]) / 2;
    const z = (b[i * 4 + 1] + b[i * 4 + 3]) / 2;
    const r = Math.max(b[i * 4 + 2] - b[i * 4], b[i * 4 + 3] - b[i * 4 + 1]) / 2;
    out.push({ x, z, r, kind: w });
  }
  const ww = idx.world?.weather;
  // The world row forcing its weather is every place at once.
  if (ww === 'rain' || ww === 'dust' || ww === 'snow') out.push({ x: 0, z: 0, r: 1e7, kind: ww });
  return out;
}

// ------------------------------------------------------------------------------------------------ the console

const round = (v: number, d: number): number => Number(v.toFixed(d));

/** The tune's change (`tune: { map, types, mixSoft, march, look, profile, profileTypes, recipe }`): words for anything held or refused. */
function tuneClouds(o: Record<string, unknown>): string[] {
  const words: string[] = [];
  // Step 2's part A: the clouds' one scale (`{ scale: 0.5 }`), held to its range; numbers only, the map laid again once.
  if (o.scale !== undefined) {
    const n = Number(o.scale);
    if (!Number.isFinite(n)) words.push(`scale: ${String(o.scale)} is not a number`);
    else {
      const got = CLOUD_RUN.setScale(n);
      if (got !== n) words.push(`scale held to ${got} (its range ${CLOUD_SCALE_RANGE[0]} to ${CLOUD_SCALE_RANGE[1]})`);
    }
  }
  const map = o.map as Record<string, unknown> | undefined;
  if (map && typeof map === 'object') {
    for (const [k, v] of Object.entries(map)) {
      const range = (CLOUD_MAP_TUNE_RANGE as Record<string, [number, number]>)[k];
      if (!range) {
        words.push(`map: "${k}" is not one of ${Object.keys(CLOUD_MAP_TUNE).join(', ')}`);
        continue;
      }
      const n = Number(v);
      if (!Number.isFinite(n)) {
        words.push(`map.${k}: ${String(v)} is not a number`);
        continue;
      }
      (CLOUD_MAP_TUNE as Record<string, number>)[k] = Math.min(range[1], Math.max(range[0], n));
    }
    // Pass 3, W2b part B: the heap table built again where its dials moved (about a tenth of a second, the debug path's).
    if (ensureHeapLut(CLOUD_MAP_TUNE)) words.push("map: the heaps' rank table was built again for peakJitter, peakFall and heapRough");
    // Pass 3, wave 2 (maker B): the map's tune moved, so the whole map at the next dispatch.
    CLOUD_RUN.fullWant = true;
  }
  const types = o.types as Record<string, Record<string, unknown>> | undefined;
  if (types && typeof types === 'object') {
    for (const [t, ch] of Object.entries(types)) {
      const p = CLOUD_TYPE_TUNE[t as CloudTypeId] as unknown as Record<string, number> | undefined;
      if (!p) {
        words.push(`types: "${t}" is not a type`);
        continue;
      }
      for (const [k, v] of Object.entries(ch ?? {})) {
        if (!(k in p)) {
          words.push(`types.${t}: "${k}" is not a slot (${Object.keys(p).join(', ')})`);
          continue;
        }
        const n = Number(v);
        if (Number.isFinite(n)) p[k] = Math.max(0, Math.min(k === 'base' || k === 'thickness' ? 20000 : k === 'cellSize' ? 64000 : k === 'stretch' ? 16 : k === 'density' ? 8 : 1, n));
      }
    }
    // A type's thickness is its column in a mix and its stretch a streak's: the still parts are packed again.
    CLOUD_RUN.touch();
  }
  if (o.mixSoft !== undefined) setMixSoft(Number(o.mixSoft));
  // Step 3: the Storms tab's dials (`{ storms: { on: 0 } }`, `{ storms: { ceiling: 12 } }` this world's ceiling in km); numbers only.
  if (o.storms && typeof o.storms === 'object') words.push(...tuneStorms(o.storms as Record<string, unknown>));
  // The hero storm's dials (`{ hero: { carving: 0.3, base: 'our own' } }`): numbers only, read each frame. `chance` among them is this world's "Big storm chance".
  if (o.hero && typeof o.hero === 'object') {
    const { chance, ...dials } = o.hero as Record<string, unknown>;
    if (chance !== undefined) words.push(...bigStormChance(chance));
    words.push(...tuneHero(dials));
  }
  // (Storms, Big storms or the chance may have been switched on: the shape is then asked for now.)
  if (o.hero || o.storms) void CLOUD_RUN.bigStormsWanted();
  if (o.march && typeof o.march === 'object') words.push(...tuneMarch(o.march as Record<string, unknown>));
  // Row 24a's item 8: the clouds' shadow on the ground and everything lit (`{ shadow: { strength: 1.5 } }`).
  if (o.shadow && typeof o.shadow === 'object') words.push(...tuneShadow(o.shadow as Record<string, unknown>));
  // Ships' and bolts' light on the clouds, and a ship's shade on them (`{ glow: { light: 120, shade: 2 } }`).
  if (o.glow && typeof o.glow === 'object') words.push(...tuneGlow(o.glow as Record<string, unknown>));
  // The storms' lightning, how bright and how often (`{ flash: { bright: 2, often: 0.5 } }`).
  if (o.flash && typeof o.flash === 'object') words.push(...tuneFlash(o.flash as Record<string, unknown>));
  // The kept pictures of the far clouds (`{ kept: { from: 15 } }`, `{ kept: { show: 'real' } }`).
  if (o.kept && typeof o.kept === 'object') words.push(...tuneKept(o.kept as Record<string, unknown>));
  // Step 6b: the clouds giving way under load (`{ give: { on: 0 } }`, `{ give: { fps: 50 } }`).
  if (o.give && typeof o.give === 'object') words.push(...tuneDyn(o.give as Record<string, number>));
  if (o.look && typeof o.look === 'object') words.push(...tuneLook(o.look as Record<string, unknown>));
  // The shape proof: the extinction and the light by depth's dials (`{ profile: { glow: 0.8 } }`). The profile's type curves,
  // `profileTypes`, are out with its density: a line that sets them is told so.
  if (o.profile && typeof o.profile === 'object') words.push(...tuneProfile(o.profile as Record<string, unknown>));
  if (o.profileTypes !== undefined) words.push("profileTypes: the profile's type curves are out with its density; a type's curve is the cut's, tune.recipe.<type>From and To");
  // Each type's page (`{ sheets: { cumulus: { base: { erodeLow: 0.35 }, evening: { erodeHigh: 0.2 } } } }`, a
  // situation's numbers its changes, null clears one; `replaceSheets: true` first puts every sheet back, as a pasted line wants), the
  // strengths' dials (`{ situations: { eveningAt: 18.5 } }`) and the lab's preview (`{ preview: { evening: 1 }, live: false }`).
  if (o.sheets && typeof o.sheets === 'object') words.push(...tuneSheets(o.sheets as Record<string, unknown>, o.replaceSheets === true));
  if (o.situations && typeof o.situations === 'object') words.push(...tuneSituations(o.situations as Record<string, unknown>));
  // The strengths from the game (`{ live: true }`, as in play) or a preview of them (`{ preview: { evening: 1 }, live: false }`).
  if (o.live !== undefined || (o.preview && typeof o.preview === 'object')) {
    setSituationPreview((o.preview && typeof o.preview === 'object' ? o.preview : {}) as Record<string, number>, o.live !== false);
    words.push(`the situations' strengths ${o.live !== false ? "are the game's own" : 'previewed'}`);
  }
  // The cut's dials (`{ recipe: { heapsDraw: 0.5 } }`): each reaches the next frame; a moved dilation bakes his noise again behind
  // the loading screen.
  if (o.recipe && typeof o.recipe === 'object') {
    words.push(...tuneRecipe(o.recipe as Record<string, unknown>));
    words.push(recipeAsk());
    // The role swap: "Groups gather the cover" is worked by the map itself (its tune's t17.z), so the whole map is written again at once.
    if ('groupsGather' in (o.recipe as Record<string, unknown>)) CLOUD_RUN.fullWant = true;
  }
  return words;
}

/** This world's "Big storm chance" set (`{ hero: { chance: 0.25 } }`), held to nought to one; words for anything held or refused, and how often one now comes. */
function bigStormChance(v: unknown): string[] {
  const n = typeof v === 'number' ? v : Number.NaN;
  if (!Number.isFinite(n)) return [`hero.chance: ${JSON.stringify(v) ?? String(v)} is not a number`];
  const big = CLOUD_RUN.big;
  if (big.rule === null) return ['hero.chance: each world has its own, and no world stands now'];
  big.setChance(n);
  const words = big.hoursWords(BIG_WORLD[0]);
  return [`Big storm chance ${BIG_WORLD[0]}${BIG_WORLD[0] !== n ? ' (its range is 0 to 1)' : ''}: ${words}`];
}

/** From this level on most worlds' low clouds are rain clouds over most of the sky (`cloudClimate.ts`): a storm behind them may not be seen. */
const LOOK_HIDES = 3;
/**
 * The weather moved on to a big storm for a look (`clouds({ storm: 'next' })`): this machine's weather clock put where the one that lives now, or else the next one,
 * stands grown under the clearest sky of its hours; says what it did, where to look, whether that sky may still hide it, and the line that puts the clock back.
 * Nothing of it reaches another player.
 */
function lookAtBigStorm(r: CloudRun): string[] {
  const none = r.big.whyNone();
  if (none) return [`storm: ${none}`];
  if (STORM_STAND[0] === STOOD_BY_HAND) return ["storm: one stands by hand, in the weather's place; let it go first: clouds({ storm: null })"];
  if (CLOUD_TUNE.clockSpeed > 1) return ['storm: "Cloud clock speed" runs the clouds on a clock of their own; set it to 1 first'];
  const move = r.clockOn;
  const to = r.big.look();
  if (!move || !to) return [move ? 'storm: none is due in 4,000 hours' : "storm: no weather clock to move here (the lab holds its own; stand one with { storm: { shape: 'large-storm', km: 40 } })"];
  // (Whole minutes, and never short of the moment, or the same storm would be the next again.)
  const minutes = Math.ceil((to.tau - CLOUD_IN.tau) / 60);
  move(minutes);
  // (The clouds' own reading of that clock is the next frame's: put there now, so this answer is already of the sky it moves to.)
  CLOUD_IN.tau += minutes * 60;
  r.big.lay(CLOUD_IN.tau, true);
  const hidden = to.level >= LOOK_HIDES ? '; the sky never clears while it stands, so rain clouds may be in front of it' : '';
  return [`this PC's weather clock is ${minutes} minutes on (${(minutes / 60).toFixed(1)} hours), where a big storm stands grown${to.tau < to.storm.grown ? ', a minute or so before its rain' : ' in a dry spell between its rains'}: storms.bigStorms.now says how far off and which way${hidden}. __debug.weather({ skip: ${-minutes} }) puts it back`];
}

/**
 * Step 3's part 3: the storm slice in words (the console's): the reach each texel reads (the longest egg the dials allow, held to six
 * cells each side), the slots a texel reads at it (by where the texel stands in its cell), the stand-in, and the dispatches that wrote it.
 */
function stormSliceReport(): Record<string, unknown> {
  const S = STORM_STATE;
  let side = 0;
  for (let l = 0; l < CLOUD_LAYER_MAX; l++) if (S.side[l] > 0) side = S.side[l];
  const per = side > 0 ? stormSlotsPerTexel(S.reachM, side) : null;
  return {
    reachKm: Math.round(S.reachM / 100) / 10,
    cellKm: side > 0 ? Math.round(side / 100) / 10 : null,
    reachCells: per ? Math.round(per.reachCells * 100) / 100 : null,
    slotsPerTexel: per ? (per.least === per.most ? per.least : `${per.least} to ${per.most}`) : null,
    standIn: STORM_TUNE.on > 0.5 ? "cumulonimbus drawn by towering cumulus's numbers where no storm stands (its thickness the deck's tallest)" : 'off (Storms off: cumulonimbus as packed)',
    dispatches: CLOUD_RUN.map ? CLOUD_RUN.map.stormDispatches : 0,
  };
}

/** A storm stood by hand came, went, moved or put on its shape: the kept pictures of the far sky are made again, once the light kept for the clouds has swept all of them with it. */
function handStormJumped(): void {
  keptStormJumped(BAKE_SWEEPS_VALID * CLOUD_TUNE.bakePeriod);
}

/**
 * Step 3's part 2: one storm stood by hand (`clouds({ storm: { at: 'here' | [x, z], age, layer } })`, the lab's Shape, Stand it and
 * Storm age): slot 0 of the cell holding the place (world metres; 'here' the camera's), in the first layer holding cumulonimbus unless one is
 * named, born, of strength one and held at the age (a share of its life, 0.35 a mature storm), its anvil's axis the layer's wind now;
 * its place kept in the layer's frame, so it drifts with its clouds. Local, never shared; `null` lets it go, and so do a reset and the
 * lab's close. Words for anything refused.
 *
 * `at: 'there'` keeps the place and the layer of the storm that stands already (another shape in the same place).
 * `km` stands it that far from the place, on the `bearing` (degrees, 0 toward +z and 90 toward +x, as the report's; without one, the way the camera looks).
 * `shape` dresses it in a made shape (`HERO_SHAPES`: 'large-storm'), fetched and its programs made the first time it is asked for, our own storm standing
 * meanwhile and wherever it cannot be had. `minutes` holds such a storm at that many minutes since its birth, in place of `age`: it grows and fades by its two sliders, and stands an hour between.
 * `'next'` stands none: it moves the weather on to its own next big storm (`lookAtBigStorm`).
 */
function standStorm(r: CloudRun, spec: unknown): string[] {
  if (spec === 'next') return lookAtBigStorm(r);
  if (spec === null || spec === false) {
    const hand = STORM_STAND[0] === STOOD_BY_HAND;
    if (hand) {
      stormLetGo();
      handStormJumped();
    }
    return [hand || STORM_STAND[0] < 0.5 ? 'the storm stood by hand let go' : 'no storm stands by hand; the one there is the weather\'s own (clouds({ tune: { hero: { weather: \'off\' } } }) for none)'];
  }
  if (!spec || typeof spec !== 'object') return ['storm: give { at: "here" | [x, z], age } (age a share of its life, 0 born, 1 gone), or null'];
  const o = spec as { at?: unknown; age?: unknown; minutes?: unknown; layer?: unknown; shape?: unknown; km?: unknown; bearing?: unknown };
  const shape = heroShapeOf(o.shape);
  if (shape < 0) return [`storm: no shape called ${JSON.stringify(o.shape)} (${HERO_SHAPES.map((s) => `'${s.id}'`).join(', ')}, or none for our own)`];
  const stays = o.at === 'there';
  if (stays && !(STORM_STAND[0] > 0.5)) return ["storm: none stands, so there is no 'there' to stand one at"];
  let layer = typeof o.layer === 'number' ? Math.floor(o.layer) : stays ? STORM_STAND[1] : -1;
  if (layer < 0) for (let i = 0; i < r.count && layer < 0; i++) if (STORM_IN[i * STORM_IN_FLOATS] > 0.5) layer = i;
  if (layer < 0 || layer >= r.count || !(STORM_IN[layer * STORM_IN_FLOATS] > 0.5)) return ['storm: no layer holding cumulonimbus to stand it in (a storm is a deck\'s cumulonimbus: lay one, or a world whose storms these are)'];
  const at = stays ? [STORM_STAND[2] + r.fullDrift[STORM_STAND[1] * 4], STORM_STAND[3] + r.fullDrift[STORM_STAND[1] * 4 + 1]] : o.at === undefined || o.at === 'here' ? [CLOUD_IN.camX, CLOUD_IN.camZ] : Array.isArray(o.at) && o.at.length >= 2 ? [Number(o.at[0]), Number(o.at[1])] : null;
  if (!at || !Number.isFinite(at[0]) || !Number.isFinite(at[1])) return [`storm: at ${JSON.stringify(o.at)} is no place ('here', 'there' where one stands already, or [x, z] world metres)`];
  if (o.km !== undefined || o.bearing !== undefined) {
    const km = o.km === undefined ? 0 : Number(o.km);
    if (!Number.isFinite(km) || km < 0) return [`storm: km ${JSON.stringify(o.km)} is no distance`];
    // (Straight ahead: the third column of the camera's turn, looked along the other way.)
    const e = CLOUD_U.turn.elements;
    const b = o.bearing === undefined ? Math.atan2(-e[6], -e[8]) : (Number(o.bearing) * Math.PI) / 180;
    if (!Number.isFinite(b)) return [`storm: bearing ${JSON.stringify(o.bearing)} is no bearing (degrees, 0 toward +z, 90 toward +x)`];
    at[0] += km * 1000 * Math.sin(b);
    at[1] += km * 1000 * Math.cos(b);
  }
  const age = Math.min(0.999, Math.max(0, Number.isFinite(Number(o.age)) ? Number(o.age) : 0.35));
  // The layer's wind now, turned by its turn (the axis, frozen as it is stood).
  const io = layer * STORM_IN_FLOATS;
  const D = r.drift;
  const sp = Math.hypot(D.vx, D.vz) || 1;
  const m = STORM_IN[io + 5] < 0 ? -1 : 1;
  const ax = (m * (D.vx * STORM_IN[io + 3] + D.vz * STORM_IN[io + 4])) / sp;
  const az = (m * (D.vz * STORM_IN[io + 3] - D.vx * STORM_IN[io + 4])) / sp;
  STORM_STAND[0] = STOOD_BY_HAND;
  STORM_STAND[1] = layer;
  STORM_STAND[2] = at[0] - r.fullDrift[layer * 4];
  STORM_STAND[3] = at[1] - r.fullDrift[layer * 4 + 1];
  STORM_STAND[4] = age;
  STORM_STAND[5] = ax;
  STORM_STAND[6] = az;
  STORM_STAND[7] = shape;
  STORM_STAND[8] = 1;
  handStormJumped();
  // A made storm asked for by its minutes: they stand as the share its own clock makes of them.
  if (shape > 0 && Number(o.minutes) >= 0) {
    HERO_AGE[4] = Number(o.minutes);
    handLifeInto();
    heroStandAge();
    STORM_STAND[4] = Math.min(0.999, STORM_STAND[4]);
  }
  const out = [`a storm stood in ${r.layers[layer]?.name ?? `layer ${layer}`} at (${Math.round(at[0])}, ${Math.round(at[1])}), held at ${STORM_STAND[4].toFixed(2)} of its life`];
  if (shape > 0) {
    void heroShapeAsk(shape);
    const words = HERO_SHAPES[shape - 1].words;
    out.push(HERO_RUN.landed === shape ? `wearing ${words}` : HERO_RUN.refused ? HERO_RUN.why : `to wear ${words} once it is here: ${HERO_RUN.why}`);
  }
  return out;
}

/** The report (`__debug.clouds()`): the switch, the world, the stack, the level, the drift, the map and the march, and the line that keeps the stack. */
export function cloudsReport(r: CloudRun): Record<string, unknown> {
  const D = r.drift;
  const head = Math.atan2(D.vx, D.vz);
  const map = r.map;
  return {
    on: CLOUD_DRAW.want,
    ready: CLOUD_DRAW.ready,
    waiting: CLOUD_DRAW.waiting || null,
    world: { planet: r.planetId || null, pack: r.packId || null, start: r.startKey ?? 'the temperate default', why: r.why, ground: round(r.groundY, 1), groundField: groundReport(), file: r.fileFrom ? `public/sky/clouds.json's ${r.fileFrom}` : r.file.refused ? `refused: ${r.file.refused}` : 'none for this world', fileNotes: [...r.file.notes, ...r.fileNotes] },
    // Step 2's part A: the clouds' one scale now and the world's own (its climate's), about the ground.
    scale: { now: CLOUD_SCALE[0], world: r.worldScale, about: round(CLOUD_SCALE[1], 1), note: 'every cloud and its weather taken about the ground and multiplied by it (the layers below are their own heights; the stack is at the scale)' },
    // The lab-and-menu build: whether the stack drawn is a sky kept from the cloud lab (clouds({ keep })), or the world's.
    sky: r.kept ? 'kept from the cloud lab: the debug menu\'s Reset all (or clouds({ keep: null })) gives the world\'s sky back' : "the world's",
    // Each type's page by situation: the strengths now (the game's, and the lab's preview where it stands), the
    // inputs, and what the sheets hold off their starts.
    sheets: {
      live: SHEET_STRENGTH.live[0] > 0.5,
      strengths: Object.fromEntries(SITUATIONS.map((s, i) => [s, round(SHEET_STRENGTH.now[i], 3)])),
      game: Object.fromEntries(SITUATIONS.map((s, i) => [s, round(SHEET_STRENGTH.liveNow[i], 3)])),
      // The slow strengths: what the sizes, the swirl and the lean follow (the air's from the schedule's level averaged over sizeEase).
      slow: Object.fromEntries(SITUATIONS.map((s, i) => [s, round(SHEET_STRENGTH.slow[i], 3)])),
      inputs: { hour: round(SHEET_IN.hour, 2), level: round(SHEET_IN.level, 3), levelSlow: round(SHEET_IN.levelSlow, 3), moist: r.worldMoist, windAloft: round(SHEET_IN.wind, 2), windSlow: round(SHEET_IN.windSlow, 2), daySeconds: round(SHEET_IN.daySeconds, 1), sinceRain: Math.round(SHEET_IN.sinceRain), wetNow: round(SHEET_IN.wetNow, 3) },
      moved: sheetsMoved(),
      note: 'clouds({ tune: { sheets: { cumulus: { base: { erodeLow: 0.35 }, evening: { erodeHigh: 0.2 } } } } }); the strengths\' dials: clouds({ tune: { situations: { eveningAt: 18.5 } } }); README, "Each type\'s sheet"',
    },
    level: { now: round(r.level, 3), from: r.levelFrom === 2 ? `held at ${r.hold}` : r.levelFrom === 1 ? "the weather's own (held or forced on this machine)" : "the shared schedule's, in closed form" },
    // Step 3 (storms): the switch, this world's ceiling and its climate's, and the storm layers now (cumulonimbus at a level the
    // weather field spans: each one's column reaches the ceiling, its band and gates its storm's top).
    storms: {
      on: STORM_TUNE.on > 0.5,
      ceilingKm: round(STORM_WORLD[0] / 1000, 2),
      worldCeilingKm: round(r.worldCeiling / 1000, 2),
      // (The check of step 3: `near`, how many of its storms that can be drawn stand near, which a storm deck needs to be a storm layer;
      // its band walked to `bandM`.)
      layers: r.layers.slice(0, r.count).flatMap((l, i) => (STORM_LAYERS[i * STORM_LAYER_FLOATS] > 0.5 ? [{ i, name: l.name, topM: round(STORM_LAYERS[i * STORM_LAYER_FLOATS + 3] - r.groundY, 0), riseM: round(STORM_LAYERS[i * STORM_LAYER_FLOATS + 2], 0), near: STORM_NEAR[i], bandM: round(STORM_BAND[i] - r.groundY, 0) }] : [])),
      // A storm deck (cumulonimbus alone, no cloud of its own) is drawn only while one of its storms is near: idle, it is drawn nowhere.
      stormDecks: r.layers.slice(0, r.count).flatMap((l, i) => (STORM_ONLY[i] > 0.5 ? [{ i, name: l.name, drawn: STORM_LAYERS[i * STORM_LAYER_FLOATS] > 0.5 }] : [])),
      // Step 3's part 2: the storm table (its windows, its bytes, the storms in reach, which level they read).
      table: stormTableReport(),
      // Step 3's part 3: the storm slice (what each texel reads, the stand-in, the dispatches that wrote it).
      slice: stormSliceReport(),
      // A storm in a made shape: which is loaded, whether it is drawn now, or why it is not.
      hero: heroReport(),
      // Lightning: what flashes now and how to throw or hold one (`cloudFlash.ts`).
      flash: flashReport(),
      // The big storms the weather brings here: the one now, the last and the next, and how often.
      bigStorms: r.big.report(),
      note: "clouds({ tune: { storms: { on: 0 } } }) is step 2's sky exactly; clouds({ tune: { storms: { ceiling: 12 } } }) this world's ceiling in km; README, \"Storms\"",
    },
    layers: r.layers.map((l, i) => {
      const o = i * CLOUD_LAYER_VEC4 * 4;
      // Its types' shares at the level now (a deck whose rain type grows with the weather says so).
      const sh = sharesAtLevel(l, r.level, []);
      const total = sh.reduce((a, b) => a + Math.max(0, b), 0);
      return {
        i,
        name: l.name,
        on: l.on,
        types: l.types.map((t, k) => (l.types.length > 1 ? `${CLOUD_TYPE_WORDS[t]} ${total > 0 ? Math.round((100 * Math.max(0, sh[k])) / total) : k === 0 ? 100 : 0}%` : CLOUD_TYPE_WORDS[t])).join(' + '),
        ...(l.levelShares ? { sharesByLevel: l.types.map((t, k) => `${t}: ${l.levelShares![k].join(', ')}`) } : {}),
        base: round(r.stackF[o], 0),
        top: round(r.stackF[o + 1], 0),
        bandTop: round(r.sf.bandTop[i], 0),
        // Pass 3, W2b part D: the shift every place's cover takes so the deck's mean over the weather field is its cover now.
        meanShift: round(r.stackF[o + 26], 4),
        drawn: r.stackF[o + 7] > 0,
        coverNow: round(r.stackF[o + 11], 3),
        cover: l.cover,
        density: l.density,
        cellSize: l.cellSize,
        drift: { factor: l.drift, turn: l.turn, km: [round(r.fullDrift[i * 4] / 1000, 3), round(r.fullDrift[i * 4 + 1] / 1000, 3)], wind: round(Math.sqrt(r.fullDrift[i * 4 + 2] ** 2 + r.fullDrift[i * 4 + 3] ** 2), 2) },
        diurnal: l.diurnal,
        edge: l.edge,
        seed: l.seed,
      };
    }),
    bands: Array.from({ length: r.bands }, (_, b) => [round(r.bandsF[b * 4], 0), round(r.bandsF[b * 4 + 1], 0)]),
    wind: { speeds: Array.from(r.speeds, (v) => round(v, 2)), now: round(Math.sqrt(D.vx * D.vx + D.vz * D.vz), 2), headingDeg: Math.round((head * 180) / Math.PI), driftKm: [round(D.x / 1000, 3), round(D.z / 1000, 3)], summedSteps: D.steps, sumMs: round(D.primeMs, 1) },
    map: map
      ? { warmed: map.warmed, warmMs: round(map.warmMs, 0), dispatches: map.dispatches, rings: { near: `${CLOUD_MAP_RINGS.near.size}² over ±${CLOUD_MAP_RINGS.near.span / 2000} km`, far: `${CLOUD_MAP_RINGS.far.size}² over ±${CLOUD_MAP_RINGS.far.span / 2000} km` }, slices: CLOUD_LAYER_MAX, regions: r.mf.regionCount, mainThreadUs: round(r.cpuUs, 1) }
      : { made: false, why: 'made the first time the switch is on' },
    march: cloudMarchReport(),
    // The kept pictures of the far clouds (`{ kept: { from: 15 } }`), then where the clouds that are walked end, and what of the sky's they may meet: the band, the layers, the
    // storm layers with a storm there.
    kept: { ...keptReport(), itself: howFarReport() },
    border: { ...borderReport(), walked: { band: [round(WALKED[0], 0), round(WALKED[1], 0)], layers: WALKED[2], stormLayers: WALKED[3], hero: WALKED[4] > 0.5 } },
    // Row 24a's item 8: the clouds' shadow (its strength, whether the bake's is drawn, the tile's give-way, the frames' counts, the stack's span).
    // (The span from the march's feed, the stack the shadow's check reads: none between worlds, where the run keeps the last world's.)
    shadow: cloudSunReport(CLOUD_FEED.stack, CLOUD_FEED.count, CLOUD_FEED.baseScale),
    // Pass 3, W2b part C (item 4b): the rain under the clouds at the camera, read from the twin a few times a second.
    rain: (() => {
      const R = RAIN_HERE;
      return { rate: round(R.rate, 3), kind: RAIN_KIND_WORDS[R.kind] ?? 'none', parts: { showers: round(R.shower, 3), steady: round(R.steady, 3), drizzle: round(R.drizzle, 3) }, coming: { rate: round(R.coming, 3), kind: RAIN_KIND_WORDS[R.comingKind] ?? 'none', ringM: CLOUD_MAP_TUNE.rainRing }, share: round(R.share, 3), target: round(R.target, 3), factor: round(R.factor, 3), follows: CLOUD_MAP_TUNE.rainFollowsCloud, reads: R.reads, writes: R.writes, rowsWet: Array.from(r.mf.rowsWet, (v) => round(v, 2)), closed: round(r.mf.closing, 2), note: "factor is what the weather's falling strength (our rain's share, the game's rain and snow sheets) and the wet ground take; 1 is today's" };
    })(),
    tune: { map: { ...CLOUD_MAP_TUNE }, mixSoft: CLOUD_MIX_SOFT },
    keep: keepLine(r.layers),
  };
}

/**
 * `__debug.clouds(o)`'s model, layers, level, views and report (WebGPU's), and the draw's switch and tune handed to the
 * march's side: `()` the report; `{ on }` the switch; `{ layers: [...] }` the stack replaced; `{ layer: {...} }` one layer
 * changed, added, removed or moved (`editLayer`); `{ set: { <index>: {...} } }` the debug menu's form of the same; `{ level:
 * n | null }` held or followed; `{ reset: true }` the world's start (and the file's); `{ tune }`; `{ view }` an overlay of
 * the map; `{ picture }`, `{ check }`, `{ cells }` the proofs' reads (asynchronous).
 */
/** Bytes as base64 (the shadow check's pictures; on asking). */
function bytesToB64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export function cloudsDebug(o: unknown): unknown {
  const r = CLOUD_RUN;
  if (o === undefined || o === null) return cloudsReport(r);
  if (typeof o !== 'object') return { said: [`clouds(${JSON.stringify(o)}): give an object, e.g. { on: true }, { layer: { name: 'cumulus', base: 1500 } }, { level: 3 }`] };
  const a = o as Record<string, unknown>;
  const said: string[] = [];
  if (a.check) return checkMap(r, a.check);
  // Step 6b: the march in `n` bands held to the march in one, texel for texel, on the next frame (`{ bands: 4 }`).
  if (a.bands !== undefined) return cloudBandsProbe(Number(a.bands));
  // Row 24a: two march programs held to each other byte for byte at one frame (`{ programs: { a: { calm: true }, b: {} } }`; any field
  // or value it does not know is refused before anything is built).
  if (a.programs !== undefined) return cloudProgramsProbe((a.programs ?? {}) as Record<string, unknown>);
  // Row 24a's item 7: the calm twin drawn while no storm layer stands (`{ calm: true }`, as it starts), or the anvil's program held in every
  // sky (`{ calm: false }`, the bench's other half). Both are built with the pair: the switch builds nothing.
  if (a.calm !== undefined) {
    if (a.calm !== true && a.calm !== false) return { said: ['calm: true (the calm twin while no storm layer stands) or false (the anvil\'s program in every sky)'] };
    MARCH_ASK.calm = a.calm;
    return { calm: MARCH_ASK.calm };
  }
  // How far the clouds are walked every frame, km along the ground (`cloudKept.ts`; `{ kept: { from: 15 } }`, 0 for all of them, as it starts), the kept pictures' other dials, what
  // is shown past that distance (`{ kept: { show: 'real' } }`), and where they stand (`{ kept: true }`).
  if (a.kept !== undefined) {
    const words = typeof a.kept === 'object' && a.kept !== null ? tuneClouds({ kept: a.kept }) : [];
    return { kept: { ...keptReport(), itself: howFarReport(), ...(KEPT_BLIND.shown.length ? { blind: KEPT_BLIND.shown } : {}) }, ...(words.length ? { said: words } : {}) };
  }
  // Row 24a's item 8's check (debugging's): the clouds' shadow from the bake held to the truth on a level grid round the camera
  // (`{ shadowCheck: { spacing, y, steps, foot, frames, pictures, twin } }`): the numbers, and with `pictures` the truth's and the
  // bake's what-gets-through as bytes (base64), `n`² a picture.
  // (`shadowForce` kept the design's map marched for the prototype's checks, and went with it.)
  if (a.shadowForce !== undefined) return { said: ["shadowForce is gone with the design's map: the check reads the bake as it stands"] };
  if (a.shadowCheck !== undefined) {
    const sc = (typeof a.shadowCheck === 'object' && a.shadowCheck ? a.shadowCheck : {}) as Record<string, number | boolean>;
    const pass = cloudPassNow();
    if (!pass) return { shadowCheck: 'the clouds are not drawing' };
    return pass.sunCheck(sc as never).then((c) => {
      const v = c.values as Float32Array | undefined;
      if (!v) return c;
      const n = c.n as number;
      const k = CLOUD_SHADOW_TUNE.strength;
      const out: Record<string, unknown> = { ...c, values: undefined, stats: sunCheckStats(v, n, c.spacing as number, k), strength: k };
      if (sc.pictures === true) {
        const b = sunCheckBytes(v, n, k);
        out.pictures = { truth: bytesToB64(b[0]), bake: bytesToB64(b[1]) };
      }
      return out;
    });
  }
  // The map's card time by three's timer spans (`{ time: { frames } }`), at the stack drawn now.
  if (a.time) {
    const n = typeof a.time === 'object' && a.time && Number.isFinite((a.time as { frames?: number }).frames) ? Math.max(10, Math.min(2000, Math.round((a.time as { frames: number }).frames))) : 120;
    if (!r.map || !r.map.warmed) return { time: 'the map has not landed: turn the clouds on first ({ on: true })' };
    // The main thread's frame of the model, timed here (the frame reads no clock): 2,000 frames at this moment.
    const c0 = performance.now();
    for (let i = 0; i < 2000; i++) r.frame();
    r.cpuUs = ((performance.now() - c0) * 1000) / 2000;
    // Pass 3, wave 2 (maker B): `full: true` times the whole map every frame, else the parts as they run.
    r.timeFull = (a.time as { full?: boolean }).full === true;
    const whole = r.timeFull;
    // Row 24a: the light bake's own dispatches beside the map's (compute passes, which the chain's pass timers never see), timed over
    // the same frames: what its share of rows costs a frame, which the clouds' whole adds as it adds the map (the bench's `cost`).
    const bakeT = cloudPassNow()?.bakeTime(n) ?? null;
    return Promise.all([r.map.time(n), bakeT]).then(([x, bk]) => {
      r.timeFull = false;
      return { map: x, bake: bk ?? { none: 'the light bake is not running (off, no room on this device, or its computes not landed)' }, mainThreadUs: Number(r.cpuUs.toFixed(2)), stormLayers: STORM_COUNT[0], stormSlice: stormSliceReport(), refresh: whole ? 'the whole map every frame' : `in parts (a ${CLOUD_MAP_PARTS.near}th of the near ring, an ${CLOUD_MAP_PARTS.far}th of the far a frame; the whole at a jump)`, layers: r.count, on: r.layers.filter((l) => l.on).length, rings: '512² and 256² (2×2 supersampled)', note: 'three GPUTimer spans of the two compute passes a frame' };
    });
  }
  // What lights and shades the clouds now besides the sky: which ships and bolts, whether the program with them in it is drawn, and why not.
  if (a.glow) return { ...glowReport(), ...glowGridReport() };
  // The lightning: one flash thrown, one held for a still (or at so many seconds after its beginning), let go (`{ flash: 'now' | 'hold' | 0.12 | null }`), and what stands
  // now (`{ flash: true }`).
  if ('flash' in a) {
    const words = a.flash === true ? [] : flashByHand(a.flash);
    if (r.attached) r.frame();
    return { said: words, ...flashReport() };
  }
  if (a.picture) return pictureOf(r, a.picture as string, a);
  if (a.cells) return cellsNear(r, a);
  if (a.cut) return cutNear(r, a);
  // The lab-and-menu build: what the dials shipped at is read before anything moves them (the debug menu's pins run at start before
  // the menu is first opened, and a dial moved before the set is first asked for would look shipped: the lab's lesson).
  if (a.tune || a.layers || a.layer || a.set || a.reset || 'keep' in a || 'level' in a || a.ship) cloudDialSet();
  // A sky kept from the cloud lab (its Keep this sky, or its pin run at start): its layers, its dials and sheets, in play.
  if ('keep' in a) said.push(...keepSky(r, a.keep));
  if (typeof a.on === 'boolean') {
    setCloudsOn(a.on);
    if (a.on) r.ensureMap();
    if (a.on) void r.bigStormsWanted(true);
  }
  if (a.reset === true) {
    said.push(...r.setLayers(stackFromFile(r.file, [r.planetId, r.packId], r.start, r.fileNotes).layers));
    // Step 3's part 2: a storm stood by hand goes with a reset. (The weather's own is written again by the next frame.)
    stormLetGo();
  }
  // Step 3's part 2: one storm stood by hand (`{ storm: { at: 'here' | [x, z], age, layer, km, bearing, shape } }`), or let go (`{ storm: null }`).
  if ('storm' in a) said.push(...standStorm(r, a.storm));
  if (Array.isArray(a.layers)) {
    const words: string[] = [];
    const list = (a.layers as unknown[]).map((l) => cleanLayer((l ?? {}) as Record<string, unknown>, r.start.find((s) => s.name === (l as { name?: string } | null)?.name) ?? null, words));
    said.push(...words, ...r.setLayers(list));
  }
  if (a.layer && typeof a.layer === 'object') said.push(...editLayer(r, a.layer as Record<string, unknown>));
  if (a.set && typeof a.set === 'object') {
    for (const [k, v] of Object.entries(a.set as Record<string, unknown>)) {
      if (v && typeof v === 'object') said.push(...editLayer(r, { ...(v as Record<string, unknown>), index: Number(k) }));
    }
  }
  if ('level' in a) {
    const lv = a.level;
    if (lv === null || lv === 'follow') r.holdLevel(null);
    else if (typeof lv === 'number' && Number.isFinite(lv)) {
      r.holdLevel(lv);
      // Pass 3, W2b part C: `now: true` reaches it at once (the bench under a held clock).
      if (a.now === true) r.holdNow();
    } else said.push(`level ${String(lv)}: a number 0 to 4 holds, null follows`);
  }
  if (a.tune && typeof a.tune === 'object') said.push(...tuneClouds(a.tune as Record<string, unknown>));
  // Pass 3, wave 2 (maker B): the ships' ceiling's dials (`{ ship: { above, least } }`), and the night's drama in `tune.look`.
  if (a.ship && typeof a.ship === 'object') said.push(...tuneShipCeiling(a.ship as { above?: number; least?: number }));
  if ('view' in a) said.push(setView(r, a.view as string | null, a));
  // The report after a change is the change's: the stack packed now (its heights, covers and bands), not the last frame's.
  if (r.attached && (a.layers || a.layer || a.set || a.reset || a.tune || 'level' in a || 'keep' in a || 'storm' in a)) r.frame();
  const rep = cloudsReport(r);
  // Pass 3, wave 2 (maker B): the ships' ceiling now, from the low deck he set, and the map's parts.
  const ship = { ceilingM: Math.round(SHIP_CEILING.now), deckTopM: Number.isFinite(SHIP_CEILING.deckTop) ? Math.round(SHIP_CEILING.deckTop) : null, above: SHIP_CEILING.above, least: SHIP_CEILING.least };
  const parts = r.map ? { near: CLOUD_MAP_PARTS.near, far: CLOUD_MAP_PARTS.far, full: r.map.fullDispatches, inParts: r.map.partDispatches } : null;
  return said.length ? { said, ...rep, ship, parts } : { ...rep, ship, parts };
}

// ------------------------------------------------------------------------------------------------ the proofs' reads

/** The layers' slots and the world the check reads the twin with (a copy of this frame's numbers, taken at once). */
function snapshot(r: CloudRun): { stack: Float32Array; types: Float32Array; plan: Float64Array; mf: CloudMapFrame; tune: CloudMapTune } {
  const mf = new CloudMapFrame();
  mf.lifeI = r.mf.lifeI;
  mf.lifeF = r.mf.lifeF;
  mf.groupI = r.mf.groupI;
  mf.groupF = r.mf.groupF;
  mf.level = r.mf.level;
  mf.worldSeed = r.mf.worldSeed;
  mf.aloftX = r.mf.aloftX;
  mf.aloftZ = r.mf.aloftZ;
  mf.groundY = r.mf.groundY;
  mf.regions.set(r.mf.regions);
  mf.regionCount = r.mf.regionCount;
  // Pass 3, W2b part D: the base channel's scale (the spread and the ground's reach), which the twin encodes the base with.
  mf.baseScale = r.mf.baseScale;
  // The W2b fixer: the weather's rows' wet levels the rate reads (left out, the check held a card that read the rows to a twin
  // that read none: 194/255 in the rain on Yavin 4 while every other channel agreed within 1/255).
  mf.rowsWet.set(r.mf.rowsWet);
  mf.closing = r.mf.closing;
  return { stack: r.stackF.slice(), types: r.typesF.slice(), plan: r.planF.slice(), mf, tune: { ...CLOUD_MAP_TUNE } };
}

/**
 * The map against its twin (`{ check: true }`): every on layer's near and far ring read back and held to `evalRing` at the
 * numbers the card was handed that frame, the map held from that dispatch until the reads are done. Within 2/255 at every
 * texel and channel is the tolerance (the card's float32 against the twin's doubles, each rounded to eight bits: the wave's
 * read-backs met it at 1/255 over six layers' twelve rings). Asynchronous.
 */
async function checkMap(r: CloudRun, spec?: unknown): Promise<unknown> {
  const map = r.map;
  if (!map || !map.warmed || !r.renderer) return { check: 'the map has not landed: turn the clouds on first ({ on: true })' };
  // Pass 3, wave 2 (maker B): `{ check: { snap: [dx, dz], parts: k } }` writes the whole map where the camera stands, then
  // moves the camera by (dx, dz) metres at the same moment (crossing a texel or more: a snap), and writes only k parts of each
  // ring (0 to `CLOUD_MAP_PARTS.far`) before the read: every texel the ring kept across the snap must still be its twin's (no
  // jump), and only the strip just come into the ring may differ until its part comes round.
  const opt = spec && typeof spec === 'object' ? (spec as { snap?: [number, number]; parts?: number }) : null;
  const I = CLOUD_IN;
  let before: Float64Array | null = null;
  let after: Float64Array | null = null;
  let partsRun = 0;
  let snapM: number[] | null = null;
  // The numbers handed this frame, the dispatch, then the reads with the map held (no frame rewrites it until they are done):
  // the map read back is the very frame the twin is handed.
  r.frame();
  r.fullWant = true;
  r.dispatch();
  if (opt) {
    before = r.ringIdx.slice();
    const sx = Array.isArray(opt.snap) && Number.isFinite(opt.snap[0]) ? opt.snap[0] : 130;
    const sz = Array.isArray(opt.snap) && Number.isFinite(opt.snap[1]) ? opt.snap[1] : -260;
    const kx = I.camX;
    const kz = I.camZ;
    I.camX = kx + sx;
    I.camZ = kz + sz;
    r.frame();
    // Kept now: the world's own frames run on while the reads are awaited, and write the run's indices again.
    after = r.ringIdx.slice();
    I.camX = kx;
    I.camZ = kz;
    partsRun = Math.max(0, Math.min(CLOUD_MAP_PARTS.far, Math.round(Number(opt.parts ?? 0)) || 0));
    for (let k = 0; k < partsRun; k++) {
      map.write(r);
      map.compute(r.renderer, false);
    }
    snapM = [sx, sz];
  }
  r.held = true;
  const snap = snapshot(r);
  // Step 3's part 3: the storm table and the slice's numbers that dispatch read (the world's frames go on rewriting both meanwhile).
  const tableSnap = STORM_TABLE.slice();
  const sliceSnap = STORM_SLICE_U.slice();
  const out: Record<string, unknown>[] = [];
  let allOk = true;
  try {
    // Step 3's part 3: each storm layer's slice read back and held to its twin, each channel within its half float's step (the card works in
    // 32-bit floats and stores 16; the twin in doubles), plus a ten-thousandth of a whole for the card's own rounding. Part 4: and each
    // storm layer's life page so (k times Growing, Dying and the rain phase, and k: every lane premultiplied, as kd is). Part 5 and the
    // second run's fixes: and page two (the base's depth, the anvil's underside and its stretch in km), whose every lane is a length, so
    // each takes the card's 32-bit rounding by its size as page one's last lane does.
    for (const life of [false, true, 'two'] as const)
    for (let l = 0; l < r.count; l++) {
      if (!(sliceSnap[l * 8 + 6] > 0.5)) continue;
      const card = await map.readBackStorm(r.renderer, l, life);
      const keepT = STORM_TABLE.slice();
      const keepU = STORM_SLICE_U.slice();
      STORM_TABLE.set(tableSnap);
      STORM_SLICE_U.set(sliceSnap);
      const twin = stormSliceTwin(snap.plan, l, life);
      STORM_TABLE.set(keepT);
      STORM_SLICE_U.set(keepU);
      let worstSteps = 0;
      let over = 0;
      let cored = 0;
      let kMost = 0;
      const odd: number[][] = [];
      for (let i = 0; i < card.length; i++) {
        const tw = twin[i];
        const stepH = Math.max(Math.abs(tw), 6.1e-5) * 2 ** -10;
        const d = Math.abs(card[i] - tw);
        const steps = d / (stepH + 1e-4 * ((i & 3) === 3 || life === 'two' ? Math.max(1, Math.abs(tw)) : 1));
        if (steps > worstSteps) worstSteps = steps;
        if (steps > 1) {
          over++;
          if (odd.length < 6) odd.push([(i >> 2) % CLOUD_MAP_RINGS.far.size, Math.floor((i >> 2) / CLOUD_MAP_RINGS.far.size), i & 3, card[i], tw]);
        }
        // (Page one's and the life page's k; page two's texels any lane of which is set.)
        if (life === 'two' ? (i & 3) === 0 && (tw !== 0 || twin[i + 1] !== 0 || twin[i + 2] !== 0 || twin[i + 3] !== 0) : (i & 3) === 2 && tw > 0) {
          cored++;
          if (life !== 'two') kMost = Math.max(kMost, tw);
        }
      }
      const ok = over === 0;
      allOk &&= ok;
      const slice = life === 'two' ? "storms page two (the base's depth under the layer's top, the anvil's underside, the stretch along its axis x and z in km)" : life ? 'storms life (k times Growing, Dying and the rain phase, and the least allowance)' : "storms (the anvil's egg, the base's weight kb, k, k times the top under the layer's)";
      out.push({ layer: l, name: r.layers[l]?.name, slice, ok, worstInSteps: Number(worstSteps.toFixed(3)), over, ...(life === 'two' ? { texelsSet: cored } : { texelsWithCore: cored, kMost: Number(kMost.toFixed(4)) }), ...(odd.length ? { past: odd } : {}) });
    }
    for (let l = 0; l < r.count; l++) {
      if (!(snap.stack[l * CLOUD_LAYER_VEC4 * 4 + 7] > 0)) continue;
      for (const ring of [0, 1] as const) {
        const NR = ring === 0 ? CLOUD_MAP_RINGS.near.size : CLOUD_MAP_RINGS.far.size;
        // The twin's slices in one evaluation: the first and the third (the graded cover and the per-cloud scale the density
        // reads). (Its second, the rain's, has no picture on the card since the shape rebuild's step 2: the rain at the camera
        // reads the twin itself, so it has nothing to be held to.)
        const twins = [new Uint8Array(NR * NR * 4), new Uint8Array(NR * NR * 4), new Uint8Array(NR * NR * 4)];
        // (Step 3's part 3: the storm table and the slice's numbers that dispatch read, put back for the twin's while it works: a storm
        // layer's cut cover takes a storm core's least allowance from them.)
        const keepT = STORM_TABLE.slice();
        const keepU = STORM_SLICE_U.slice();
        STORM_TABLE.set(tableSnap);
        STORM_SLICE_U.set(sliceSnap);
        evalRing(snap.stack, snap.types, snap.plan, snap.mf, snap.tune, l, ring, twins[0], twins[1], twins[2]);
        STORM_TABLE.set(keepT);
        STORM_SLICE_U.set(keepU);
        for (const slice of [0, 2] as const) {
        // The card's ring is kept wrapped in the layer's frame: turned into the twin's centred layout first.
        const card = unwrapRing(await map.readBack(r.renderer, l, ring, slice), snap.plan, l, ring);
        const twin = twins[slice];
        let worst = 0;
        let over2 = 0;
        const hist = [0, 0, 0, 0, 0];
        const odd: number[][] = [];
        const N = ring === 0 ? CLOUD_MAP_RINGS.near.size : CLOUD_MAP_RINGS.far.size;
        // After a snap: the strip whose lattice places were not in the ring before (each axis's new index against the old).
        const ki = (l * 2 + ring) * 2;
        const nx = after ? after[ki] : 0;
        const nz = after ? after[ki + 1] : 0;
        const ox = before ? before[ki] : nx;
        const oz = before ? before[ki + 1] : nz;
        // (with no snap asked, nothing is counted as come into the ring: both indices nought)
        let entering = 0;
        let enteringOff = 0;
        for (let i = 0; i < card.length; i++) {
          const t = i >> 2;
          const kx = nx + (t % N) - N / 2;
          const kz = nz + Math.floor(t / N) - N / 2;
          const isNew = kx < ox - N / 2 || kx >= ox + N / 2 || kz < oz - N / 2 || kz >= oz + N / 2;
          const d = Math.abs(card[i] - twin[i]);
          if (isNew) {
            if ((i & 3) === 0) entering++;
            if (d > 2) enteringOff++;
            continue;
          }
          if (d > worst) worst = d;
          if (d > 2) {
            over2++;
            // The first few texels past the tolerance, as [i, j, channel, card, twin].
            if (odd.length < 6) odd.push([t % N, Math.floor(t / N), i & 3, card[i], twin[i]]);
          }
          hist[d > 3 ? 4 : d]++;
        }
        const share = over2 / card.length;
        const ok = worst <= 2;
        allOk &&= ok;
        out.push({ layer: l, name: r.layers[l]?.name, ring: ring === 0 ? 'near' : 'far', slice: slice === 0 ? 'cover, mix, base, top' : "the cut's local cover, rank, wetness, towers' spot", ok, worst255: worst, over2Share: Number(share.toExponential(2)), byDiff: { 0: hist[0], 1: hist[1], 2: hist[2], 3: hist[3], more: hist[4] }, ...(odd.length ? { past: odd } : {}), ...(before ? { moved: [nx - ox, nz - oz], entering, enteringOff } : {}) });
        }
      }
    }
  } finally {
    r.held = false;
    // The check's own snap left a strip written for a place the camera is not: the whole map at the next dispatch.
    r.fullWant = true;
  }
  const what = opt ? `after a snap of ${JSON.stringify(snapM)} m and ${partsRun} of ${CLOUD_MAP_PARTS.far} parts, every texel the ring kept` : 'the map';
  const place = new RainPlace();
  const rst = new RainState();
  rst.tau = CLOUD_IN.tau;
  rst.camX = r.camX;
  rst.camZ = r.camZ;
  rst.drift = r.fullDrift;
  rainAtCamera(snap.stack, snap.types, snap.plan, snap.mf, snap.tune, r.count, rst, place);
  const rain = { twinRead: round(place.rate, 4), kind: RAIN_KIND_WORDS[place.kind], note: "the twin's read at the camera, as the weather takes it (the card keeps no rain picture to hold it to)" };
  return { check: allOk ? `${what} is its twin within 2/255 at every texel` : 'NOT within tolerance', tolerance: '2/255 at every texel and channel (the strip just come into the ring counted apart)', rings: out, rainAtCamera: rain };
}

/**
 * The role swap's read for the lab (`clouds({ cut: { at: [[x, z], ...], layer } })`): where the cut draws cloud now, since the noise
 * draws every cloud and the map's heaps no longer say where one stands. At each world place, over numbers off the frame: the twin's
 * texel there (its local cover, rank and band, the types' reach and the towers' soft spot, the base), the allowance and the
 * calibrated cut, the column (`recipeColumnOf`), and his red at a fifth of the column's height read at the world place the march
 * reads it (the shape tile, the drift times the slide, the rise by the shared seconds); `score` the red less the cut (over nought,
 * cloud stands there at that height before the erosions). A place's reading of his noise is the exact noise, where the march reads
 * its 256-cubed bake: close, a framing's tool. Synchronous and off the frame's path (it allocates).
 */
function cutNear(r: CloudRun, a: Record<string, unknown>): unknown {
  const spec = (typeof a.cut === 'object' && a.cut ? a.cut : {}) as { at?: [number, number][]; layer?: number };
  const at = Array.isArray(spec.at) ? spec.at : [];
  const layer = typeof spec.layer === 'number' ? spec.layer : 0;
  const I = CLOUD_IN;
  r.frame();
  const snap = snapshot(r);
  const T = snap.tune;
  const R = RECIPE_TUNE;
  const V = CLOUD_LAYER_VEC4 * 4;
  const s = layer * V;
  const lb = snap.stack[s];
  // Step 3's part 1: the deck's own top (a storm layer's slot holds its storm's top: less its rise, exactly).
  const lt = snap.stack[s + 1] - STORM_LAYERS[layer * STORM_LAYER_FLOATS + 2];
  const o = layer * 2 * RING_FLOATS;
  const texel = snap.plan[o + 18];
  const row = new Float64Array(RECIPE_CUT_N);
  recipeCutRowInto(R.dilate, row);
  const t = new TexelOut();
  const col = newRecipeColumn();
  const sheetBand = T.edgeMin + T.edgeSpan * snap.stack[s + 3];
  // Step 2's part A: his noise read through the door as the march reads it (`recipeFrameInto`): the tile the clouds' one scale times
  // his, the drift the stack's (already at the scale), the vertical taken about the ground and the rise at the scale.
  // Step 2's part B: and the layer's own sheets (its tile now over its base tile, its rise, lean and stretch: `recipeShapeAtInto`).
  const uvw = new Float64Array(3);
  const px: number[] = [];
  const cutMix = new Float64Array(3);
  const out: Record<string, unknown>[] = [];
  for (const [x, z] of at) {
    const tx = (x - I.camX + snap.plan[o]) / texel - 0.5;
    const tz = (z - I.camZ + snap.plan[o + 1]) / texel - 0.5;
    evalTexel(snap.stack, snap.types, snap.plan, snap.mf, T, layer, 0, tx, tz, t);
    texelLeastInto(snap.stack, snap.plan, layer, 0, tx, tz, t);
    cutTexelInto(t, T);
    // Step 3's part 3: the storm slice's twin at the place (its core weight k and k times how far its top stands under the layer's).
    READ_IN[0] = layer;
    READ_IN[1] = x - I.camX;
    READ_IN[2] = z - I.camZ;
    stormReadKept(snap.plan);
    const k = READ_OUT[2];
    const kd = READ_OUT[3];
    // (Its local cover is the larger of the cut's and a storm core's least allowance already: `cutTexelInto`, as the card's rings write it.)
    const x0 = R.heapsDraw > 0 ? recipeAllowanceOf(SHAPE_NUM, t.localCover, t.rankMix, recipeBandOf(SHAPE_NUM, t.localCover, t.cells, T.heapEdge, sheetBand), R.heapsDraw) : t.localCover;
    const W = recipeCutOf(SHAPE_NUM, x0, Math.floor, (i) => [row[i], row[i + 1]] as const);
    recipeColumnOf(SHAPE_NUM, lb, lt, Math.min(lb + t.base, lt - 1), t.reach, t.towerCut, R.baseFromMap, R.towersRaise, T.towerGain, col);
    // Step 3's part 1, then part 3: with no storm handed, a cumulonimbus weight's column to the world's ceiling (part 1's rule, Storms off
    // and every layer that is no storm layer: a rise of nought); in a storm layer the place's own column toward the storm's by k (the
    // card's `recipePlaceWiredOf` with its `storm`).
    mixDecodeInto(t.mix, cutMix);
    let cbW = 0;
    for (let c = 0; c < 3; c++) if (snap.stack[s + 4 + c] === CB_TYPE) cbW += cutMix[c];
    if (snap.stack[s + 27] < -0.5) {
      // (His notes of 4 December: the broad base's column beside the core's, the taller standing: recipeStormAdjustOf's rule.)
      const own = col.height;
      col.height = Math.max(own * (1 - k) + (snap.stack[s + 1] - col.base) * k - kd, 1);
      if (READ_OUT[1] > 0) col.height = Math.max(col.height, own * (1 - READ_OUT[1]) + (snap.stack[s + 1] - col.base) * READ_OUT[1] - READ_TWO[0]);
    }
    else col.height = recipeStormColumnOf(SHAPE_NUM, col.height, cbW, STORM_LAYERS[layer * STORM_LAYER_FLOATS + 2]);
    const y = col.base + 0.2 * col.height;
    recipeShapeAtInto(snap.stack, r.fullDrift, CLOUD_FEED.seconds, layer, x, y, z, uvw);
    shapeTexelOf(NOISE_KIT_NUM, uvw[0], uvw[1], uvw[2], R.dilate, px);
    // (Part 4: the storm's life there, each strength as the card applies it, times k: its Growing, Dying and rain, and the wetness the cut reads.)
    out.push({ at: [x, z], score: round(px[0] - W, 4), red: round(px[0], 4), cut: round(W, 4), cover: round(t.localCover, 4), base: Math.round(col.base), height: Math.round(col.height), ...(snap.stack[s + 27] < -0.5 ? { stormK: round(k, 3), stormAge: round(READ_AGE[0], 3), anvilEgg: round(READ_OUT[0], 3), baseK: round(READ_OUT[1], 3), underK: round(READ_TWO[1], 3), stormGrowingK: round(READ_LIFE[0], 3), stormDyingK: round(READ_LIFE[1], 3), stormRainK: round(READ_LIFE[2], 3), wet: round(Math.max(t.wetPlace, t.stormWet), 3) } : {}) });
  }
  return { places: out, layer, note: 'score: his red less the cut at a fifth of the column (over nought, cloud stands there before the erosions)' };
}

/**
 * Cells and cover at chosen world places, from the card's read-back (`{ cells: { at: [[x, z], ...], layer } }`): each place's
 * stored cover, mix and wetness read by the sampler's rule, and each cellular layer's nearest cells' world places worked out
 * from the twin's lattice (their middles, x and z, metres): what two browsers compare. Asynchronous.
 */
async function cellsNear(r: CloudRun, a: Record<string, unknown>): Promise<unknown> {
  const map = r.map;
  const spec = (typeof a.cells === 'object' && a.cells ? a.cells : {}) as { at?: [number, number][]; layer?: number; tau?: number; dayTime?: number };
  const at = Array.isArray(spec.at) && spec.at.length ? spec.at : [[0, 0], [1500, -2200], [-4000, 3000], [8000, 8000]];
  const layer = typeof spec.layer === 'number' ? spec.layer : 0;
  const I = CLOUD_IN;
  // A moment and an hour asked for (two browsers asked for one moment compare one map): the frame worked at them, put back after.
  const keepTau = I.tau;
  const keepDay = I.dayTime;
  if (typeof spec.tau === 'number' && Number.isFinite(spec.tau)) I.tau = spec.tau;
  if (typeof spec.dayTime === 'number' && Number.isFinite(spec.dayTime)) I.dayTime = spec.dayTime;
  r.frame();
  // Pass 3, wave 2 (maker B): the whole map for the moment asked (a part would hold the moments before it).
  r.fullWant = true;
  if (map && map.warmed) r.dispatch();
  const snap = snapshot(r);
  const tauAt = I.tau;
  const levelAt = r.level;
  const dAt = [r.fullDrift[layer * 4], r.fullDrift[layer * 4 + 1]];
  I.tau = keepTau;
  I.dayTime = keepDay;
  const rows: Record<string, unknown>[] = [];
  // The map held from this dispatch until it is read, so the read is the frame the twin is handed.
  r.held = true;
  let card: Uint8Array | null = null;
  try {
    // Pass 3, wave 2 (maker B): the card's ring kept wrapped, turned into the twin's centred layout for the sampler.
    card = map && map.warmed && r.renderer ? unwrapRing(await map.readBack(r.renderer, layer, 0), snap.plan, layer, 0) : null;
  } finally {
    r.held = false;
  }
  const twin = evalRing(snap.stack, snap.types, snap.plan, snap.mf, snap.tune, layer, 0);
  const s = new Float64Array(4);
  for (const [x, z] of at) {
    const rx = x - I.camX;
    const rz = z - I.camZ;
    sampleRing(twin, snap.plan, layer, 0, rx, rz, s);
    const tw = [round(s[0], 4), round(s[1], 4), round(s[2], 4)];
    let cd: number[] | null = null;
    if (card) {
      sampleRing(card, snap.plan, layer, 0, rx, rz, s);
      cd = [round(s[0], 4), round(s[1], 4), round(s[2], 4)];
    }
    rows.push({ at: [x, z], card: cd, twin: tw });
  }
  // Pass 3, W2b part B: the candidate heaps near the camera on the heaps' rotated lattice (the near ring's centre corner on it,
  // from the plan, the 3 × 3 squares about it), each point's jittered place carried back into the world's frame: what two
  // browsers compare. A candidate stands as a heap where the field passes its cut there.
  const L = r.layers[layer];
  // Step 2's part A: the heaps' lattice at the clouds' scale (the stack's cells, as the map lays them).
  const cell = L ? snap.stack[layer * CLOUD_LAYER_VEC4 * 4 + 16] : 1600;
  const dx = dAt[0];
  const dz = dAt[1];
  const T = CLOUD_MAP_TUNE;
  const salt = saltOf(snap.stack[layer * CLOUD_LAYER_VEC4 * 4 + 19], LAYOUT_SALT0 + LAYOUT_N.peaks);
  const rot = LAYOUT_ROT[LAYOUT_N.peaks];
  const Lh = cell * T.heapCells;
  const c = (layer * 2) * RING_FLOATS + (RING_LAT0 + LAT.peaks) * 4;
  const iu = snap.plan[c];
  const iv = snap.plan[c + 2];
  // The near ring's corner in the layer's frame (the camera less its place past the corner), for the lattice's world frame; step
  // 2's part A: taken on as `planRings` takes each lattice's corner on (half a near texel times one less the scale, nought at 1).
  const dl = 0.5 * snap.plan[layer * 2 * RING_FLOATS + 18] * (1 - CLOUD_SCALE[0]);
  const cx = I.camX - dx - snap.plan[layer * 2 * RING_FLOATS] + dl;
  const cz = I.camZ - dz - snap.plan[layer * 2 * RING_FLOATS + 1] + dl;
  const u0 = (cx * rot[0] - cz * rot[1]) / Lh;
  const v0 = (cx * rot[1] + cz * rot[0]) / Lh;
  const cells: Record<string, unknown>[] = [];
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const h = hash2((iu + i) & 0xffff, (iv + j) & 0xffff, salt);
      // The point's place on the lattice (its square's corner on the plan's integer, jittered as `peaks` jitters it), then back
      // through the rotation (its transpose) to metres in the layer's frame, then into the world by the layer's drift.
      const pu = Math.floor(u0) + i + 0.5 + ((h & 255) / 256 + 1 / 512 - 0.5) * T.peakJitter;
      const pv = Math.floor(v0) + j + 0.5 + (((h >>> 8) & 255) / 256 + 1 / 512 - 0.5) * T.peakJitter;
      const px = (pu * rot[0] + pv * rot[1]) * Lh + dx;
      const pz = (-pu * rot[1] + pv * rot[0]) * Lh + dz;
      cells.push({ square: [(iu + i) & 0xffff, (iv + j) & 0xffff], world: [round(px, 2), round(pz, 2)] });
    }
  }
  return { tau: tauAt, asked: typeof spec.tau === 'number', cam: [round(I.camX, 2), round(I.camZ, 2)], layer, name: L?.name ?? null, driftM: [round(dx, 3), round(dz, 3)], level: round(levelAt, 4), summedSteps: r.drift.steps, places: rows, heaps: cells };
}

/** A type's colour in the views: one of the palette's eleven non-structural names a type, so every type reads apart. */
const TYPE_COLOURS = [0, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].map((i) => hexRgb(PALETTE_FALLBACK[i]));
function hexRgb(s: string): [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec(s);
  if (!m) return [200, 200, 200];
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/**
 * The map as a picture (`{ picture: 'cover' | 'type' | 'layer', layer?, ring? }`): cover in grey, the dominant type's colour
 * by its cover, or each layer's colour by its cover over the stack, read back from the card (the twin where the card has
 * not landed). A PNG as a data URL, for the proofs' pictures. Asynchronous.
 */
async function pictureOf(r: CloudRun, view: string, a: Record<string, unknown>): Promise<unknown> {
  const ring = a.ring === 1 || a.ring === 'far' ? 1 : 0;
  const N = ring === 0 ? CLOUD_MAP_RINGS.near.size : CLOUD_MAP_RINGS.far.size;
  r.frame();
  const map = r.map;
  const fromCard = !!(map && map.warmed && r.renderer);
  // Pass 3, wave 2 (maker B): the whole map for the picture's frame.
  r.fullWant = true;
  if (fromCard) r.dispatch();
  const snap = snapshot(r);
  const slices: Uint8Array[] = [];
  const only = typeof a.layer === 'number' ? a.layer : -1;
  // The map held from this dispatch until every slice is read (one frame's map, whatever the reads take).
  r.held = fromCard;
  try {
    for (let l = 0; l < r.count; l++) {
      // A slot of count 0 is not laid this frame (off, or clear with no place forcing its weather): nothing to draw of it.
      if ((only >= 0 && l !== only) || !(snap.stack[l * CLOUD_LAYER_VEC4 * 4 + 7] > 0)) {
        slices.push(new Uint8Array(0));
        continue;
      }
      // Pass 3, wave 2 (maker B): the card's ring unwrapped into the centred layout the picture lays out.
      slices.push(fromCard ? unwrapRing(await map!.readBack(r.renderer, l, ring), snap.plan, l, ring) : evalRing(snap.stack, snap.types, snap.plan, snap.mf, snap.tune, l, ring));
    }
  } finally {
    r.held = false;
  }
  const px = new Uint8ClampedArray(N * N * 4);
  const w = [0, 0, 0];
  for (let k = 0; k < N * N; k++) {
    let R = 6;
    let G = 10;
    let B = 18;
    for (let l = 0; l < slices.length; l++) {
      const s = slices[l];
      if (!s.length) continue;
      const c = s[k * 4] / 255;
      if (view === 'cover') {
        const g = Math.min(255, (R + c * 255) | 0);
        R = G = B = Math.max(R, g);
      } else {
        const o = l * CLOUD_LAYER_VEC4 * 4;
        let col: [number, number, number];
        if (view === 'type') {
          // Pass 3, W2b part D: the mix channel is the weights' type coordinate, worked at each place's own cuts.
          mixDecodeInto(s[k * 4 + 1] / 255, w);
          const best = w[0] >= w[1] && w[0] >= w[2] ? 0 : w[1] >= w[2] ? 1 : 2;
          col = TYPE_COLOURS[snap.stack[o + 4 + best] | 0];
        } else col = TYPE_COLOURS[(l * 2 + 1) % TYPE_COLOURS.length];
        R = R + (col[0] - R) * c * 0.85;
        G = G + (col[1] - G) * c * 0.85;
        B = B + (col[2] - B) * c * 0.85;
      }
    }
    // Rows top to bottom with +Z down the picture's height read as the map's j.
    px[k * 4] = R;
    px[k * 4 + 1] = G;
    px[k * 4 + 2] = B;
    px[k * 4 + 3] = 255;
  }
  const canvas = document.createElement('canvas');
  canvas.width = N;
  canvas.height = N;
  const g = canvas.getContext('2d')!;
  g.putImageData(new ImageData(px, N, N), 0, 0);
  return { view, ring: ring === 0 ? 'near' : 'far', from: fromCard ? 'the card' : 'the twin', layers: r.layers.map((l) => `${l.name}: ${l.types.join(' + ')}`), typeColours: Object.fromEntries(CLOUD_TYPES.map((t, i) => [t, PALETTE_FALLBACK[[0, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17][i]]])), png: canvas.toDataURL('image/png') };
}

// ------------------------------------------------------------------------------------------------ the on-screen views

let viewCanvas: HTMLCanvasElement | null = null;
let viewTimer: ReturnType<typeof setInterval> | null = null;
let viewBusy = false;

/**
 * A view of the map over the screen's corner (`{ view: 'cover' | 'type' | 'layer' | null, layer? }`), drawn from a read-back
 * twice a second: debug only, so it reads asynchronously off the frame and builds no program. The march's distance view is
 * the march's (`{ view: 'distance' }`).
 */
function setView(r: CloudRun, view: string | null, a: Record<string, unknown>): string {
  if (viewTimer) clearInterval(viewTimer);
  viewTimer = null;
  // Pass 3, wave 1 (maker V): the march's own views over the picture (a uniform of its composite's: nothing built), and none
  // for any other view.
  const ofMarch = view === 'distance' || view === 'transmittance' || view === 'ice';
  const marchWord = setMarchView(ofMarch ? view : null);
  if (ofMarch) {
    viewCanvas?.remove();
    viewCanvas = null;
    return marchWord;
  }
  if (!view || view === 'off' || view === 'distance') {
    viewCanvas?.remove();
    viewCanvas = null;
    return view === 'distance' ? "the distance view is the march's" : 'the map view is off';
  }
  if (!viewCanvas) {
    viewCanvas = document.createElement('canvas');
    viewCanvas.style.cssText = 'position:fixed;left:12px;bottom:12px;width:256px;height:256px;z-index:50;pointer-events:none;image-rendering:pixelated;border:1px solid rgba(127,215,255,0.28)';
    document.body.appendChild(viewCanvas);
  }
  const c = viewCanvas;
  viewTimer = setInterval(() => {
    if (viewBusy) return;
    viewBusy = true;
    void (pictureOf(r, view, a) as Promise<{ png: string }>)
      .then((p) => {
        const img = new Image();
        img.onload = () => {
          c.width = img.width;
          c.height = img.height;
          c.getContext('2d')?.drawImage(img, 0, 0);
        };
        img.src = p.png;
      })
      .finally(() => (viewBusy = false));
  }, 500);
  return `the map's ${view} view in the corner, from ${r.map?.warmed ? 'the card' : 'the twin'}, twice a second`;
}

// ------------------------------------------------------------------------------------------------ the debug menu's dials

/**
 * Each type's own row (`CLOUD_TYPE_TUNE`) as Advanced's sliders: label, note, least, most, step, unit. The ranges hold every start (a high
 * type's density 0.015 among them) on its step; the console's setter takes a number typed past them up to its own clamps (heights 20 km,
 * cells 64 km, the stretch 16, the density 8, the rest 1).
 */
const TYPE_SLOT_WORDS: Readonly<Record<keyof (typeof CLOUD_TYPE_TUNE)[CloudTypeId], readonly [string, string, number, number, number, string]>> = {
  cells: ['Cells', 'How much a layer of this type breaks up into separate clouds. 0 is one sheet with holes; 1 is single clouds.', 0, 1, 0.01, ''],
  stretch: ['Outline bends drawn out', "How far the bends in this type's outlines are drawn out along the layer's own line. 1 is even all round.", 0.25, 16, 0.05, '×'],
  density: ['Density', 'How solid clouds of this type are beside the others. Higher is darker and harder to see through.', 0, 4, 0.005, '×'],
  wet: ['Wetness', 'How readily clouds of this type rain. 0 never do.', 0, 1, 0.01, ''],
  base: ["A new layer's base", 'How high over the ground a layer you add of this type starts.', 0, 12000, 50, 'm'],
  thickness: ['Thickness (its column in a mix)', 'How tall clouds of this type stand in a layer that mixes types. A layer you add of it starts this tall.', 50, 12000, 50, 'm'],
  cellSize: ["A new layer's layout spread", 'The Layout spread a layer you add of this type starts with.', 100, 8000, 50, 'm'],
};

const DIAL_FIELDS: { k: string; label: string; min: number; max: number; step: number; unit: string; note: string }[] = [
  { k: 'base', label: 'Base', min: 0, max: 20000, step: 50, unit: 'm', note: "How high over the ground this layer's undersides stand." },
  { k: 'thickness', label: 'Thickness', min: 50, max: 20000, step: 50, unit: 'm', note: 'How tall this layer is, from its underside to its top.' },
  { k: 'cover0', label: 'Cover, level 0', min: 0, max: 1, step: 0.01, unit: '', note: 'How much of the sky it fills on the clearest days.' },
  { k: 'cover1', label: 'Cover, level 1', min: 0, max: 1, step: 0.01, unit: '', note: 'How much of the sky it fills in fair weather.' },
  { k: 'cover2', label: 'Cover, level 2', min: 0, max: 1, step: 0.01, unit: '', note: 'How much of the sky it fills in unsettled weather.' },
  { k: 'cover3', label: 'Cover, level 3', min: 0, max: 1, step: 0.01, unit: '', note: 'How much of the sky it fills in bad weather.' },
  { k: 'cover4', label: 'Cover, level 4', min: 0, max: 1, step: 0.01, unit: '', note: 'How much of the sky it fills in the worst weather.' },
  { k: 'share0', label: "First type's share", min: 0, max: 4, step: 0.05, unit: '×', note: 'How much of this layer is its first type. Higher takes room from the others. In a layer of storm cloud alone it is how readily storms come.' },
  { k: 'share1', label: "Second type's share", min: 0, max: 4, step: 0.05, unit: '×', note: 'How much of this layer is its second type. Higher takes room from the others.' },
  { k: 'share2', label: "Third type's share", min: 0, max: 4, step: 0.05, unit: '×', note: 'How much of this layer is its third type. Higher takes room from the others.' },
  { k: 'mixScale', label: 'Mix patches', min: 500, max: 64000, step: 100, unit: 'm', note: "How large each type's patches are where this layer mixes types." },
  { k: 'density', label: 'Density', min: 0, max: 4, step: 0.05, unit: '×', note: 'How solid this layer is. Higher is darker and harder to see through.' },
  // (The map's lattices, its regions, fields, groups and tower spots, are counted in the layer's cells: this moves them all together, and no
  // cloud's own size, which is `shapeTile`'s.)
  { k: 'cellSize', label: 'Layout spread', min: 100, max: 8000, step: 50, unit: 'm', note: "How far apart this layer's groups, gaps and towers are laid. Higher spreads them all wider; the clouds themselves stay as big." },
  { k: 'drift', label: 'Drift', min: -4, max: 4, step: 0.05, unit: '×', note: 'How fast this layer moves with the wind. 0 stands still; below 0 goes against it.' },
  { k: 'turn', label: 'Turn', min: -180, max: 180, step: 1, unit: '°', note: 'How far this layer drifts off to the side of the wind.' },
  { k: 'diurnal', label: 'Diurnal swing', min: -1, max: 1, step: 0.01, unit: '', note: 'How much more of it there is in mid-afternoon, and how much less before dawn. Below 0 is the other way round.' },
  { k: 'edge', label: 'Edge softness', min: 0, max: 1, step: 0.01, unit: '', note: 'How soft the edge is where its heaps meet clear sky.' },
];

function layerGroup(i: number): DialGroup {
  const L = (): CloudLayer | undefined => CLOUD_RUN.layers[i];
  // The lab-and-menu build: each slider is judged against this world's own layer i (`worldStart`), never the stack that stood when the
  // menu was first opened, so Reset all gives the world's sky back on whatever world it is pressed. A layer the world has not got, or
  // one gone, is the stack's own change (The sky, on the stack's page).
  const S = (): CloudLayer | undefined => CLOUD_RUN.worldStart()[i];
  const set = (ch: Record<string, unknown>): string[] => (CLOUD_RUN.layers[i] ? editLayer(CLOUD_RUN, { ...ch, index: i }) : [`no layer ${i}: add one with __debug.clouds({ layer: { add: 'cumulus' } })`]);
  /** Why a slider of it moves nothing just now: no such layer here, one not drawn, or one that lacks what the slider is about. */
  const idle = (k: string) => (): string | null => {
    const l = L();
    if (!l) return `this world has no layer ${i}`;
    if (k === 'on') return null;
    if (l.on === false) return 'needs Drawn on';
    // (A layer of storm cloud alone has no other type to give room to: its share by level is how much of that weather is storm.)
    if (k === 'share0' && l.types.length === 1 && l.types[0] === 'cumulonimbus' && l.levelShares) return needsStorms();
    if ((k.startsWith('share') || k === 'mixScale') && l.types.length < 2) return 'needs a second type in this layer';
    if (k === 'share2' && l.types.length < 3) return 'needs a third type in this layer';
    if (k === 'thickness' && iceOnly(l.types)) return 'a layer of high ice alone is one flat sheet';
    return k === 'edge' && !(RECIPE_TUNE.heapsDraw > 0) ? 'needs Heaps draw the edge above 0' : null;
  };
  const choice = (k: string, label: string, list: readonly string[], of: (l: CloudLayer | undefined) => string, note: string, as: (v: string) => unknown = (v) => v): Dial => ({
    kind: 'choice',
    key: `set.${i}.${k}`,
    label,
    note,
    place: 'layer' satisfies CloudPlace,
    idle: idle(k),
    start: () => (S() ? of(S()) : undefined),
    choices: list,
    get: () => of(L()),
    set: (v) => set({ [k]: as(v) }),
    hold: { moved: () => !!L() && (!S() || of(L()) !== of(S())), clear: () => (L() && S() ? set({ [k]: as(of(S())) }) : []) },
  });
  const dials: Dial[] = [
    choice('on', 'Drawn', ['on', 'off'], (l) => (l?.on === false ? 'off' : 'on'), 'Shows this layer. Off hides it, and it costs nothing.', (v) => v === 'on'),
    choice('type0', 'Type', CLOUD_TYPES, (l) => l?.types[0] ?? 'cumulus', 'What kind of cloud this layer is, at whatever height it stands.'),
    choice('type1', 'Second type', ['none', ...CLOUD_TYPES], (l) => l?.types[1] ?? 'none', 'A second kind of cloud in patches among the first.'),
    choice('type2', 'Third type', ['none', ...CLOUD_TYPES], (l) => l?.types[2] ?? 'none', 'A third kind of cloud in patches among the first two.'),
  ];
  for (const f of DIAL_FIELDS) {
    const of = (l: CloudLayer | undefined): number => {
      if (!l) return f.min;
      if (f.k.startsWith('cover')) return l.cover[Number(f.k[5])];
      if (f.k.startsWith('share')) return l.shares[Number(f.k[5])] ?? 0;
      return (l as unknown as Record<string, number>)[f.k];
    };
    const share = f.k.startsWith('share') ? Number(f.k[5]) : -1;
    const put = (v: number): string[] => {
      // A share that moves with the weather level keeps its shape by level: its row scaled so its mean is the slider's. A row brought to
      // nought has no shape left to scale, so it takes the world's own again.
      const own = L()?.levelShares?.[share];
      const row = own && !own.some((x) => x > 0) ? S()?.levelShares?.[share] : own;
      if (row) {
        const mean = row.reduce((s, x) => s + x, 0) / row.length;
        if (mean > 0) return set({ [f.k]: row.map((x) => (x * v) / mean) });
      }
      return set({ [f.k]: v });
    };
    // (A share goes back to the world's own row by level, never to its mean alone.)
    const back = (s: CloudLayer): string[] => (share >= 0 && s.levelShares?.[share] ? set({ [f.k]: [...s.levelShares[share]] }) : put(of(s)));
    dials.push({
      kind: 'number',
      key: `set.${i}.${f.k}`,
      label: f.label,
      note: f.note,
      place: (f.k === 'edge' ? 'olderEdges' : 'layer') satisfies CloudPlace,
      idle: idle(f.k),
      start: () => (S() ? of(S()) : undefined),
      min: f.min,
      max: f.max,
      step: f.step,
      unit: f.unit,
      get: () => of(L()),
      set: put,
      hold: { value: () => of(L()), put, moved: () => !!L() && (!S() || Math.abs(of(L()) - of(S())) > 1e-9), clear: () => (L() && S() ? back(S()!) : []) },
    });
  }
  return { title: `Layer ${i}`, dials };
}

/** What a page of Advanced's says over its sliders: which cloud a layer is here, and what the high types' numbers do not do. */
function advancedNotes(page: string): string[] {
  const layer = /^layer(\d+)$/.exec(page);
  if (layer) {
    const l = CLOUD_RUN.layers[Number(layer[1])];
    return [l ? `${l.name}: ${l.types.map((t) => CLOUD_TYPE_WORDS[t].toLowerCase()).join(', ')}.` : `This world has no layer ${layer[1]}. Add a layer, above, makes one.`];
  }
  const type = page.startsWith('type-') ? (page.slice(5) as CloudTypeId) : null;
  return type && iceOnly([type]) ? ['A layer of high ice alone is one flat sheet: of these it reads only Cells, and the three a new layer starts with. Its look is under High clouds.'] : [];
}

/**
 * The stack drawn as the debug menu's undo history keeps it ("The sky"'s `hold.value`): its world, whether it is kept from the lab, and
 * its layers, as one line of text (a layer is plain numbers, words and lists, so the line gives them back to the bit).
 */
function stackNow(): string {
  return JSON.stringify({ planet: CLOUD_RUN.planetId, kept: CLOUD_RUN.kept, layers: CLOUD_RUN.layers });
}

/**
 * A stack `stackNow` kept, laid again (an undo or a redo of "The sky": Reset all taken back lays the kept sky or the changed stack
 * that stood). Only on the world it stood on: a kept or changed stack holds until a travel, so another world's is refused, in words.
 */
function stackAgain(v: string): string[] {
  type Kept = { planet?: unknown; kept?: unknown; layers?: unknown };
  let k: Kept | null;
  try {
    k = JSON.parse(v) as Kept | null;
  } catch {
    k = null;
  }
  if (!k || typeof k !== 'object' || !Array.isArray(k.layers)) return ['the sky to lay again could not be read'];
  if (k.planet !== CLOUD_RUN.planetId) return [`that sky stood on ${String(k.planet)}: a kept or changed stack holds until a travel, so it is not laid here`];
  const words = CLOUD_RUN.setLayers(k.layers as CloudLayer[]);
  CLOUD_RUN.kept = k.kept === true;
  return words;
}

/** Whether the stack drawn differs from this world's own in its make-up (a layer added, taken out, or another in its place by name). */
function stackChanged(): boolean {
  const s = CLOUD_RUN.worldStart();
  const l = CLOUD_RUN.layers;
  if (s.length !== l.length) return true;
  for (let i = 0; i < l.length; i++) if (s[i].name !== l[i].name) return true;
  return false;
}

let DIALS: DialSet | null = null;
// The cut's sliders reach the console's own setter (so a moved dilation asks for its bake behind the loading screen).
CLOUDS_TUNE_HOOK.tune = (o) => tuneClouds(o);
CLOUDS_TUNE_HOOK.bigHours = (chance) => CLOUD_RUN.big.hoursWords(chance);

/**
 * A sky kept from the cloud lab (the lab-and-menu build of 3 December: its Keep this sky, or the pin of it run at start): `{ layers,
 * tune }`, the lab's stack laid as this world's (until a travel, the world's start put back, or the menu's Reset all) and its dials
 * and sheets set through the console's own setters, with the world's own level, clock and weather (the level followed again, the
 * situations' strengths the game's own). `null` puts this world's own layers back. Answers what was held or refused, in words.
 */
function keepSky(r: CloudRun, o: unknown): string[] {
  if (o === null || o === false) {
    const words = r.setLayers(r.worldStart());
    return ["the world's own layers again", ...words];
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return ["keep: give { layers: [...], tune: {...} } (the cloud lab's Keep this sky writes it), or null for the world's own sky"];
  const k = o as { layers?: unknown; tune?: unknown };
  const words: string[] = [];
  if (k.tune && typeof k.tune === 'object') words.push(...tuneClouds(k.tune as Record<string, unknown>));
  if (Array.isArray(k.layers) && k.layers.length) {
    const list = (k.layers as unknown[]).map((l) => cleanLayer((l ?? {}) as Record<string, unknown>, r.start.find((s) => s.name === (l as { name?: string } | null)?.name) ?? null, words));
    words.push(...r.setLayers(list));
    r.kept = true;
  }
  // The world's own clock and weather: its level followed again and the situations' strengths its own (the lab held and previewed them).
  r.holdLevel(null);
  setSituationPreview({}, true);
  return words;
}

/**
 * The blind test of the far clouds' pictures: while it is on, each press of F9 shows the pictures or the clouds themselves, whichever chance picks, and says nothing; what
 * was shown, press by press, is told by the console alone (`__debug.clouds({ kept: true })`). Off, it hears no key.
 */
const KEPT_BLIND = {
  shown: [] as string[],
  hears: null as ((e: KeyboardEvent) => void) | null,
  get(): boolean {
    return KEPT_BLIND.hears !== null;
  },
  set(on: boolean): string[] {
    if (on === KEPT_BLIND.get() || typeof window === 'undefined') return [];
    if (on) {
      KEPT_BLIND.shown = [];
      KEPT_BLIND.hears = (e) => {
        if (e.code !== 'F9' || e.repeat) return;
        const show = Math.random() < 0.5 ? 'pictures' : 'real';
        tuneKept({ show });
        KEPT_BLIND.shown.push(show);
      };
      window.addEventListener('keydown', KEPT_BLIND.hears);
      return [];
    }
    window.removeEventListener('keydown', KEPT_BLIND.hears!);
    KEPT_BLIND.hears = null;
    return tuneKept({ show: 'pictures' });
  },
};

/**
 * The debug menu's Advanced group, after the one list the lab shares (`cloudDialGroups`): what the game reads and the lab does not show, a
 * page each. The stack (whether the sky is a kept one, a layer added, the world's start put back), each layer's own sliders, the map's tune,
 * the ships' ceiling and each type's own row. The keys are the console's (`set.0.base`, `tune.map.regionK`).
 */
function advancedGroup(): DialGroup {
  const dials: Dial[] = [];
  const stack = ['stack'] as const;
  const place: CloudPlace = 'stack';
  const none = (): undefined => undefined;
  dials.push(
    // (A mark, never in the copied line: the world's puts this world's own layers back whole, as Reset all does, and Undo after either lays
    // the kept or changed stack again, on the world it stood on.)
    {
      kind: 'choice',
      key: 'keep',
      label: 'The sky',
      note: "Whose layers these are: this world's own, a sky kept from the cloud lab, or one changed here. Choosing the world's puts its own back.",
      place,
      start: none,
      choices: ["the world's", 'kept from the lab', 'changed here'],
      get: () => (CLOUD_RUN.kept ? 'kept from the lab' : stackChanged() ? 'changed here' : "the world's"),
      set: (v: string) => (v === "the world's" ? (CLOUD_RUN.kept || stackChanged() ? keepSky(CLOUD_RUN, null) : []) : ["a kept sky is made in the cloud lab (Keep this sky: __debug.lab()), a changed stack by Add a layer or a layer's own sliders"]),
      // The undo history keeps the stack itself, not the mark's word (which `set` refuses, so Ctrl+Z after Reset all would bring the kept
      // sky's dials back over the world's decks): the whole stack, whether it was kept, and its world.
      hold: { moved: () => CLOUD_RUN.kept || stackChanged(), clear: () => keepSky(CLOUD_RUN, null), value: stackNow, put: stackAgain },
      page: stack,
      line: false,
    },
    // The stack itself: a layer added from one of this world's decks at its real height and types, a blank one, or a type at its starts; and
    // the world's start put back.
    { kind: 'choice', key: 'layer.add', label: 'Add a layer', note: "Adds a layer of cloud after the others: a copy of one of this world's decks, a blank one with no cloud yet, or one type. Its sliders are its own Layer page.", place, start: none, choices: ['—', ...ADD_STARTS, ...CLOUD_TYPES], get: () => '—', set: (v: string) => (v === '—' ? [] : editLayer(CLOUD_RUN, { add: v })), page: stack },
    { kind: 'choice', key: 'reset', label: "This world's start", note: "Puts this world's own layers back.", place, start: none, choices: ['—', 'put back'], get: () => '—', set: (v: string) => (v === 'put back' ? CLOUD_RUN.setLayers(stackFromFile(CLOUD_RUN.file, [CLOUD_RUN.planetId, CLOUD_RUN.packId], CLOUD_RUN.start, CLOUD_RUN.fileNotes).layers) : []), page: stack },
  );
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) for (const d of layerGroup(i).dials) dials.push({ ...d, page: [`layer${i}`] });
  for (const k of Object.keys(CLOUD_MAP_TUNE) as (keyof CloudMapTune)[]) {
    if (MAP_NO_SLIDER.includes(k)) continue;
    const [min, max] = CLOUD_MAP_TUNE_RANGE[k];
    const [label, note, where] = MAP_WORDS[k] ?? [k, '', 'mapWorkings'];
    dials.push({ kind: 'number', key: `tune.map.${k}`, label, note, ...dialMarks(`tune.map.${k}`, where), min, max, step: max - min > 100 ? 10 : max - min > 10 ? 0.5 : 0.01, unit: '', page: ['map'], get: () => CLOUD_MAP_TUNE[k], set: (v: number) => tuneClouds({ map: { [k]: v } }) });
  }
  // The ships' ceiling over the low deck (`src/vehicles/shipCeiling.ts`).
  for (const k of ['above', 'least'] as const) {
    const [min, max] = SHIP_CEILING_RANGE[k];
    dials.push({ kind: 'number', key: `ship.${k}`, label: SHIP_CEILING_WORDS[k][0], note: SHIP_CEILING_WORDS[k][1], ...dialMarks(`ship.${k}`, 'ships'), min, max, step: 50, unit: 'm', page: ['ship'], get: () => SHIP_CEILING[k], set: (v: number) => tuneShipCeiling({ [k]: v }) });
  }
  // The far clouds' kept pictures (`cloudKept.ts`).
  dials.push(...keptDials(KEPT_BLIND));
  // What the game reads of each type's own row (`tune.types.<type>.<slot>`, packed for the card and read by the map, the mixes and a new
  // layer) and the mix's soft borders (`tune.mixSoft`); a page each type, through the console's own setter, so the copied line is the
  // console's.
  dials.push({ kind: 'number', key: 'tune.mixSoft', label: 'Soft borders between types', note: 'How softly one type gives way to the next in a layer that mixes them. Higher is a wide blend; lower is a line.', place, min: 0.01, max: 0.5, step: 0.01, unit: '', page: stack, get: () => CLOUD_MIX_SOFT, set: (v: number) => tuneClouds({ mixSoft: v }) });
  for (const t of CLOUD_TYPES) {
    for (const k of Object.keys(TYPE_SLOT_WORDS) as (keyof typeof TYPE_SLOT_WORDS)[]) {
      const [label, note, min, max, step, unit] = TYPE_SLOT_WORDS[k];
      dials.push({ kind: 'number', key: `tune.types.${t}.${k}`, label, note, ...dialMarks(`tune.types.${t}.${k}`, 'kinds'), ...(k === 'stretch' ? { idle: needsWarp } : {}), min, max, step, unit, page: [`type-${t}`], get: () => CLOUD_TYPE_TUNE[t][k], set: (v: number) => tuneClouds({ types: { [t]: { [k]: v } } }) });
    }
  }
  return {
    title: CLOUD_ADVANCED,
    facets: [{ label: 'Which', choices: [{ id: 'stack', label: 'The stack' }, ...Array.from({ length: CLOUD_LAYER_MAX }, (_, i) => ({ id: `layer${i}`, label: `Layer ${i}` })), { id: 'map', label: 'The map' }, { id: 'ship', label: "Ships' ceiling" }, { id: 'far', label: 'Far clouds as pictures' }, ...CLOUD_TYPES.map((t) => ({ id: `type-${t}`, label: CLOUD_TYPE_WORDS[t] }))] }],
    pageNotes: (page) => advancedNotes(page[0] ?? ''),
    dials,
  };
}

/**
 * The clouds' dials: THE one list the lab shares (`cloudDialGroups`) and the menu's Advanced after it, with the shelves they are shown on
 * (`cloudShelves.ts`). Made once a page, the first time anything asks or anything is changed through the console, so what each dial shipped
 * at is read before it moves.
 */
export function cloudDialSet(): DialSet {
  if (!DIALS) {
    const groups: DialGroup[] = [...cloudDialGroups(), advancedGroup()];
    DIALS = { helper: 'clouds', groups, shipped: readDials(groups), shelves: CLOUD_SHELVES };
  }
  return DIALS;
}

/** The dials the clouds' helper of `__debug` has, or null (the debug menu's ask as a helper is picked). */
export function cloudDialsFor(helper: string): DialSet | null {
  return helper === 'clouds' ? cloudDialSet() : null;
}

