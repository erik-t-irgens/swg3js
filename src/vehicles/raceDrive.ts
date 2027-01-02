// The race drive: how a pod, or a speeder bike in racing mode, drives (the design's §5). One per vehicle spawned as a
// pod or a bike, attached by the garage (`attachRace`) and never by `Vehicle`'s constructor, so a vehicle made with
// none drives exactly as it always did; while it holds the hull, `Vehicle.update` runs `step` and nothing of the
// springs.
//
// What it is, in short. The speed is four parts (a curve the throttle climbs, a boost charged at speed that burns the
// engines' heat, a slope's push, and whatever the curve can no longer hold, easing down at the brake), held under the
// owner's ceiling. The travel lags the nose by a time constant, so a pod drifts wide at speed and grips as it slows;
// the turn eases toward what the stick asks, never past the maximum turn rate; the hull banks with the turn and leans
// on Z and V. Its height is set rather than sprung: its posed lowest point is held at its ride over a line read off
// the ground under the hull (bridged over pits narrower than half a second of travel) and raised halfway toward the
// ground half a second ahead, rising at once and settling within a band; and held there loosely (`RACE_TUNE.hold`
// 'loose'): never pulled down harder than the cushion's grip, and over its band falling at the world's own gravity, so
// a crest is a jump and a dip is carried over, where the first ride's firm rule ('firm') fell hard. The body moves
// only on the physics' whole sixtieths of a second, so every frame the drive asks how many of them the coming step
// will take (`Physics.stepsAhead`) and plans exactly that travel, in sub-steps, with every sweep (the strikes, the
// bridge's odometer, the climbing judge) running from a mark of its own; a frame on which the physics takes no step
// plans nothing.
//
// Walls are scored by two measures (scrape or crash), steep terrain faces and rises too tall to clear in time are
// scored the same way, and the hull wears to a floor that only a crash crosses. Everything the drive does to the speed
// is in its own command, so its own cuts are never read as a hit; and while play stands still (`RACE_CLOCK.live`
// false) it holds the hull where it is and comes back at the speed it had.
//
// `step` reads only its `DriveInput`: never the keyboard, the camera or the player, so whatever writes a drive (the
// player, a later AI pilot) drives it the same way. Nothing is allocated in a step: every vector, ring and sample row
// is made once with the drive. Node loads it (`tools/swg/tests/raceDrive.test.ts`).
import { Kept3, KeptGround, KeptSpot } from '../core/keptRecords.ts';
import * as THREE from 'three';
import { FIXED_DT, Group, groups, RAPIER, type Physics } from '../core/physics.ts';
import { newTurnBetween, turnBetween } from '../core/turnBetween.ts';
import {
  BAND,
  FALL,
  HIT_CRASH,
  HIT_NONE,
  HIT_SCRAPE,
  LatticeRing,
  bankTarget,
  boostOf,
  bridgeClose,
  bridgedBetweenOf,
  climbVerdictOf,
  ease,
  faceVerdict,
  hitVerdict,
  hitVerdictOf,
  lagBlendOf,
  len3,
  levelsAt,
  lineFromOf,
  lineRateOfQ,
  lowestOffsetOf,
  newBase,
  newClimbPass,
  newLineQuery,
  newLagStep,
  newLineWalk,
  newSweptPath,
  newLooseStep,
  newShareAsk,
  newYawStep,
  resolveRace,
  shareSpeed,
  shareSpeedOf,
  slopePush,
  speedOf,
  stepLooseOf,
  stepVerticalOf,
  stepYawRateOf,
  strikeKick,
  thrustA,
  thrustCapOf,
  thrustFor,
  underAheadOfQ,
  walkLineOf,
  wrap,
  yawWanted,
  type ClimbJudged,
  type ClimbPass,
  type LineReader,
  type RaceBase,
  type RaceLevels,
  type ShareAsk,
  type SpeedParts,
} from './raceMath.ts';
import { RACE_GEN, RACE_TUNE, RACE_UPGRADES, baseFor } from './raceTune.ts';
import { PodPieces, SPOT, boxLift, type BoxLift } from './podPieces.ts';
import { CAB, LEFT, partAt, type PodShape } from './podShape.ts';
import { ENGINE_TUNE, damageAny, damagePart, hitSide, newEngineSet, overheat, sideBand, stepEngines, type EngineSet } from './drivetrain.ts';
import { BODY_SPEED_CAP, type DriveInput, type Vehicle } from './vehicle.ts';
import { LAVA_HARM } from '../world/lavaHarmMath.ts';
import { CourseTracker, trackAsk } from '../race/courseTrack.ts';
import { COURSE_TUNE } from '../race/courseTune.ts';
import type { CourseCarve } from '../swg/terrain/courseCarve.ts';
import { wallCross, wallRay, type RaceWallSet, type WallCross } from '../race/raceWalls.ts';
import { GRIP_DT, GRIP_STEPS, GRIP_TUNE, GripState, HOP, TRAVELS, addNear, boxFeelers, crawl, feelStep, landStep, pushed, rubStep, struckCost, thinNose, unpushed } from './gripDrive.ts';
import { atPace, paceFor, stepDriveOf } from './driveModel.ts';
import { GroundAsk, NEAR as WALL, climbDrag, onSlope, stepRideOf } from './rideModel.ts';

/**
 * How far short of a race wall a hull is stopped (m): the crossing less this, so its box stands on its own side of the face and
 * the next plan's move along the wall starts off it. Precision, not feel.
 */
export const WALL_GAP = 0.05;

/**
 * Whether play is running: `stepVehicles` writes it every step from its own `simulate` (which `__debug.advance` passes
 * as true). While it is false every race-driven hull is paused where it stands, since the frame loop steps the
 * vehicles and the physics behind every panel.
 */
export const RACE_CLOCK = { live: true };

/**
 * What watches a race-driven hull's travel (a run's gates, `src/race/raceRun.ts`): handed the hull as each live step
 * begins, with its body where the physics left it, so the segment from its last look to here is every metre the body
 * moved since, whatever the frame loop or the accumulator did between. It must allocate nothing.
 */
export interface DriveWatch {
  cross(v: Vehicle): void;
}

/** What a race-driven hull reads of the ground ahead: built blocks and the far grid's lattice (`LineReader`), and the flat water. */
export interface RaceGround extends LineReader {
  water(x: number, z: number): number;
  /**
   * `near`, `far` and `water` through a kept record: the height at its `x`, `z` (the far lattice's own `i` and `j` for `far`) into
   * `y` (NaN where `near` or `far` is null). The grip handling asks a few hundred times a step, and each number handed to the world and back is a number made. False, or left out: asked plainly.
   */
  nearInto?(q: { x: number; z: number; y: number }): boolean;
  farInto?(q: { x: number; z: number; y: number }): boolean;
  waterInto?(q: { x: number; z: number; y: number }): boolean;
}

/** What the garage hands a drive when it attaches it: the world's cached ground, or nothing (a test, a world with none). */
export interface RaceDeps {
  ground: RaceGround | null;
  /**
   * The world's drawn courses (the race drawer's second wave), read live: the carve and the raw frame's centre (raw x =
   * `cx - x`, z = `z + cz`). Absent, or `carve` null: the drive's path is today's.
   */
  course?: { carve: CourseCarve | null; cx: number; cz: number } | null;
  /** Every track's race walls on the world (the third wave), read live: what a hull meets with `COURSE_TUNE.walls` 'racing'. */
  walls?: { all: RaceWallSet | null } | null;
}

export type RaceMode = 'traversal' | 'racing';

const D2R = Math.PI / 180;
/** A floor the far ray and the middle ray may find: only what stands still (a ray from inside the hull would find the hull). */
const stillOnly = (c: RAPIER.Collider): boolean => {
  const b = c.parent();
  return !b || b.isFixed();
};
const FLOOR_ALL = groups(Group.all, Group.all);
/** The words as the module's own, for a choice that seldom comes out at them (`INF` in `raceMath.ts` says why). */
const INF = Infinity;
const NAN = Number.NaN;

/** Scratch for the step: nothing is made per frame. */
const euler = new THREE.Euler();
const quat = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
/** Nought, handed to the engine's setters. Never written. */
const ZERO = Object.freeze({ x: 0, y: 0, z: 0 });
/** Where a plan began (`RaceDrive.from`). */
class PlanFrom extends Kept3 {
  low = 0.5;
  heading = 0.5;
  way = 0.5;
  pitch = 0.5;
  bob = 0.5;
  dip = 0.5;
}
/** The most other players' rides a hull is nudged from at once: a group's seven others and one spare. */
export const NEAR_MOST = 8;

/** One sub-step's place along the travel, and the plan's start. */
interface Place {
  x: number;
  z: number;
}

export class RaceDrive {
  /** The drive, by the kind the vehicle was spawned as. */
  readonly kind: 'pod' | 'bike';
  /** A bike's two modes (traversal is the springs', racing the drive's); a pod has none. */
  readonly modes: boolean;
  mode: RaceMode;
  /** Whether the drive holds the hull now (from `adopt` to `release`). */
  active = false;
  /** The handling now, resolved from the base of its kind, the ceiling and the upgrades (`resolve`). */
  readonly handling: RaceBase = newBase();
  private readonly baseNow: RaceBase = newBase();
  private gen = -1;
  /** Upgrade levels (kept with the character in the vehicle's fit, `shipFit.ts`'s `race_*` keys), and the condition (reserved: 1). */
  readonly levels: RaceLevels = levelsAt(0);
  condition = 1.5;
  /**
   * The engines (`drivetrain.ts`): two of three parts raced as a pod, one raced as a bike. Their damage takes a share
   * off the plain top (`topNow`, laid on the resolved `V`, which is kept whole as `vFull`), pulls the stick and can
   * refuse the boost.
   */
  readonly engines: EngineSet;
  /** The random numbers a scrape, a strike or an overheat draws (which part): replaceable for tests. */
  rng: () => number = Math.random;
  /** A run's watch on this hull's travel, handed the hull as each live step begins; null outside a run. */
  watch: DriveWatch | null = null;
  /**
   * The race walls a run hands this hull with its watch (the race drawer's third wave, `handRun` in `raceRun.ts`), null for
   * none: met under `COURSE_TUNE.walls` 'run'. 'racing' reads every track's walls on the world instead (`deps.walls`), 'off'
   * none; with none set the step is the one before the walls to the bit.
   */
  walls: RaceWallSet | null = null;
  /** The walls this plan meets (resolved at its start), the crossing's and the clip's kept asks, the clip's three rays' distances. */
  private wallsNow: RaceWallSet | null = null;
  private readonly wq = wallCross();
  private readonly wr = wallRay();
  private readonly clipD = new Float64Array(3);
  private clipOn = false;
  /** A wall met this plan: the body commanded to the crossing and along the wall for the rest of the plan (`command`). */
  private wallSlide = false;
  private slideX = 0.5;
  private slideZ = 0.5;
  /** The sub-step the walls are asked over (on the odometer) and the hull's lowest point at each end. */
  private kS0 = 0.5;
  private kS1 = 0.5;
  private kLowA = 0.5;
  private kLowB = 0.5;
  /**
   * The last wall met, for the console and the tests: its index in the set, how it was scored, the speed into it, the step,
   * and where the body was stopped (its middle, game frame). Fields of the drive's own, so a hull held into a wall makes nothing.
   */
  lastWallIdx = -1;
  lastWallKind: '' | 'touch' | 'scrape' | 'crash' = '';
  lastWallLoss = 0.5;
  lastWallAt = 0;
  lastWallX = 0.5;
  lastWallZ = 0.5;
  /**
   * Other players' rides drawn near this hull (their pictures, reckoned where their own games put them), filled by the game
   * before the hulls step on the frames the player races this one (`RemotePlayers.nearPictures`), `n` nought on every
   * other: the turn is nudged away from them (`nudgeStick`), and with none near the step takes no part of it.
   */
  readonly near = { n: 0, x: new Float64Array(NEAR_MOST), y: new Float64Array(NEAR_MOST), z: new Float64Array(NEAR_MOST) };
  /** The nudge the last step laid on the stick, for the console. */
  nudged = 0.5;
  /**
   * A run's start boost: the thrust's rate is multiplied by this while it stands over one, and it falls back to one the
   * step the throttle is let go or the speed passes `startCap` of the plain top. Set by the run at go (`TRACK_TUNE`).
   */
  startBoost = 1.5;
  startCap = 0.5;
  private vFull = 0.5;
  private topNow = 1.5;
  /** The velocity a hit just lost, across (written before `score`, for the side it struck). */
  private lossX = 0.5;
  private lossZ = 0.5;
  /** The spec's two tops as they were before the drive wrote the race tops into them, put back on hand-over. */
  private keptMax = 0.5;
  private keptBoost = 0.5;
  private specKept = false;

  // --- the speed's parts --------------------------------------------------------------------------------------------
  /** The thrust on the curve, the boost's charge, the charge-up, whether boosting, the engines' coolness (100 cold). */
  T = 0.5;
  B = 0.5;
  charge = 0.5;
  boosting = false;
  heat = 100.5;
  /** Overheated: the boost refused until the heat is back to `readyAt`. */
  locked = false;
  /** The slope's push and the speed the curve cannot hold. */
  p = 0.5;
  over = 0.5;
  /** The horizontal speed now (signed: below nought reversing). */
  h = 0.5;
  private readonly parts: SpeedParts = { T: 0, B: 0, p: 0, over: 0 };

  // --- direction, turn, pose ----------------------------------------------------------------------------------------
  /** The travel's direction (a horizontal unit vector), the lag's eased multiplier, the yaw rate (deg/s), the heading (rad). */
  readonly u = new KeptSpot(0, 1);
  slideMul = 1.5;
  w = 0.5;
  heading = 0.5;
  private lastSign = 0;
  /** The stick this step, for the console. */
  stick = 0.5;
  /** Bank and the ground's roll (degrees, the right side down positive), the lean (-1 left to 1 right), the nose (degrees, up positive). */
  bank = 0.5;
  groundRoll = 0.5;
  lean = 0.5;
  pitch = 0.5;
  /** The vertical speed the height rule carries, and the one the body was last told. */
  vy = 0.5;
  private cmdVy = 0.5;

  // --- the command and the walls ------------------------------------------------------------------------------------
  private readonly cmd = new THREE.Vector3();
  private cmdValid = false;
  /** A scrape's timers: the throttle cut, the lag's kick, and the command held off the wall along `holdNormal`. */
  cut = 0.5;
  kick = 0.5;
  hold = 0.5;
  private readonly holdNormal = new THREE.Vector3();
  /** The last hit, for the console (its numbers begun as fractions, so its first strike or scrape changes no shape). */
  readonly lastHit = { kind: '' as '' | 'scrape' | 'crash' | 'face' | 'climb' | 'strike' | 'wall', loss: 0.5, drop: 0.5, at: 0 };
  /** Words for the message line, taken once by the game (`takeNote`). */
  private note = '';
  /** Every time the strike sweep met the ground and lifted the hull out of it, slight or hard, ever: the ground's own push, which a measure of the hold sets apart. */
  lifts = 0;
  /** Steps taken, for the console's clock of when things happened. */
  private steps = 0;

  // --- pause --------------------------------------------------------------------------------------------------------
  private paused = false;
  /** Whether play standing still holds the hull where it is (`RACE_CLOCK.live` false): no velocity and no turn. */
  get isPaused(): boolean {
    return this.paused;
  }
  private readonly keptPos = new THREE.Vector3();
  private readonly keptQuat = new THREE.Quaternion();

  // --- the plan on the physics' clock -------------------------------------------------------------------------------
  /** The fixed steps the last plan covered (0: none this frame), its travel, whether the hull was over its band or airborne. */
  planned = 0;
  planTravel = 0.5;
  overLine = 0.5;
  airborne = false;
  onBand = true;
  /** The distance travelled along the path (the odometer) and where the last plan started. */
  odo = 0.5;
  private readonly planFrom: Place = new KeptSpot();
  private planFromValid = false;
  /** Each sweep's own mark on the odometer: the strike sweep's and the climbing judge's. */
  sweptTo = 0.5;
  judgedTo = 0.5;

  // --- the look-ahead -----------------------------------------------------------------------------------------------
  private readonly ring: LatticeRing;
  private readonly walk = newLineWalk(64);
  /** The look-ahead's reach this plan, whether the far ray was taken, and the line's rate. */
  reach = 0.5;
  rayTaken = false;
  lineRate = 0.5;
  line = 0.5;
  /**
   * The rate the height rule is fed: the line's own under the firm hold; under the loose the rate the ground under the
   * hull has risen at over the last tenth of a second, taken up no faster than `looseFeed` (`planRate`), which is where
   * the upward speed it keeps comes from (`keep`).
   */
  rateFed = 0.5;
  /** The loose hold's rate for its rise and its settle (`looseRate`): the ground's own rise ahead while it rises, else the line's fall as it falls now. */
  looseLine = 0.5;
  /** The ground under the footprint a tenth of a second on less the ground under it now, over that time (m/s, bridged): how far the cushion may run ahead of its line. */
  underRate = 0.5;
  /** The ground under the hull at the plan's start, raw (unbridged): what its kept upward speed is fed from. */
  private rawNow = 0.5;
  /** The upward speed the ground has given the hull and gravity alone may take back (`stepLooseOf`'s `keep`). */
  keep = 0.5;
  /** The line at the last sub-step, whether it may be read against (a sub-step of the same run of plans), and the rate a run's first sub-step takes. */
  private lastLine = 0.5;
  private lastLineOk = false;
  private firstRate = 0.5;
  /** The loose hold's look behind: the line under the hull at each plan's start and the plan's clock then, in a ring (`pastRate`). */
  private readonly pastT = new Float64Array(16);
  private readonly pastL = new Float64Array(16);
  private pastN = 0;
  private pastHead = 0;
  private pastClock = 0.5;
  private pastLine = 0.5;
  private pastFed = 0.5;

  // --- the bridge ---------------------------------------------------------------------------------------------------
  private readonly bridgeRing: number;
  private readonly ringVal: Float64Array;
  private readonly ringKey: Int32Array;
  private readonly ahead = new Float64Array(256);
  private aheadFrom = 0;
  private aheadCount = 0;
  private readonly rowS = new Float64Array(1024);
  private readonly rowDil = new Float64Array(1024);
  private readonly rowDeque = new Int32Array(1024);
  /** The ground under the hull on the plan's last sub-step (bridged), and the hull's lowest point at the plan's end. */
  under = 0.5;
  low = 0.5;
  /** How much the bridge lifted the ground under the hull on the last sub-step, and its span. */
  bridgeLift = 0.5;
  span = 0.5;

  // --- the slope and the strikes ------------------------------------------------------------------------------------
  slopeTheta = 0.5;
  private readonly path = newSweptPath(16);
  /** Where the strike sweep met the ground deepest in its last sub-step, and how deep. */
  private metX = 0.5;
  private metZ = 0.5;
  private metDepth = 0.5;
  private readonly judged: ClimbJudged = { to: 0, allowed: Infinity, points: 0 };

  /** The ground readers of the step now running, kept only for its length (cleared after). */
  private stepGround: ((x: number, z: number) => number) | null = null;
  private stepWater: ((x: number, z: number) => number) | null = null;
  private stepLava: ((x: number, z: number) => boolean) | null = null;
  private stepPhysics: Physics | null = null;
  private stepVehicle: Vehicle | null = null;
  private readonly deps: RaceDeps;

  // --- the drawn courses (the race drawer's second wave) -------------------------------------------------------------
  /** Which drawn road the hull is on (`courseTrack.ts`), stepped as each plan begins; never asked with no course. */
  readonly tracker = new CourseTracker();
  /** The tracker's kept ask and its answer (the tracked pass and the deck under the hull). */
  readonly track = trackAsk();
  /** Whether the far ray took a bridge read over the tracked pass's deck this plan (the console's). */
  deckRay = false;
  /**
   * With `COURSE_TUNE.deck` 'drawn' and a tracked pass: the ground ahead (the walk's samples, the climbing judge's reads) is
   * the higher of the world's and the tracked pass's deck there, where that deck stands within `deckBand` of the hull's own
   * line (a hull hurled far over or under its road reads its own ground). Laid on after the world has answered, through the
   * drive's own fields (`footDeck`), never by wrapping the world's reader: a reader answers a number, and a deck's height
   * handed back across a call the compiler does not build in is a number made at every read.
   */
  private deckDrawn(): boolean {
    return this.track.on && COURSE_TUNE.deck === 'drawn';
  }

  constructor(kind: 'pod' | 'bike', deps: RaceDeps, pod?: PodShape) {
    this.kind = kind;
    this.modes = kind === 'bike';
    this.mode = kind === 'bike' ? 'traversal' : 'racing';
    this.deps = deps;
    this.grip = new GripState(kind, pod);
    this.ring = new LatticeRing(RACE_TUNE.latticeRing);
    this.bridgeRing = Math.max(16, Math.round(RACE_TUNE.bridgeRing));
    this.ringVal = new Float64Array(this.bridgeRing);
    this.ringKey = new Int32Array(this.bridgeRing).fill(-0x7fffffff);
    // Every number field above starts as a fraction, so its field holds a number of its own from the first and a step
    // writes it in place; a field first written a whole number and later a fraction is one the engine may keep making
    // numbers for. Their real starting values:
    this.T = 0;
    this.B = 0;
    this.charge = 0;
    this.heat = 100;
    this.p = 0;
    this.over = 0;
    this.h = 0;
    this.slideMul = 1;
    this.w = 0;
    this.heading = 0;
    this.stick = 0;
    this.bank = 0;
    this.groundRoll = 0;
    this.lean = 0;
    this.pitch = 0;
    this.vy = 0;
    this.cmdVy = 0;
    this.cut = 0;
    this.kick = 0;
    this.hold = 0;
    this.planTravel = 0;
    this.overLine = 0;
    this.odo = 0;
    this.sweptTo = 0;
    this.judgedTo = 0;
    this.reach = 0;
    this.lineRate = 0;
    this.line = 0;
    this.rateFed = 0;
    this.looseLine = 0;
    this.underRate = 0;
    this.rawNow = 0;
    this.keep = 0;
    this.lastLine = 0;
    this.firstRate = 0;
    this.pastClock = 0;
    this.pastLine = 0;
    this.pastFed = 0;
    this.bridgeLift = 0;
    this.span = 0;
    this.slopeTheta = 0;
    this.keptMax = 0;
    this.keptBoost = 0;
    this.metX = 0;
    this.metZ = 0;
    this.metDepth = 0;
    this.condition = 1;
    this.engines = newEngineSet(kind);
    this.vFull = 0;
    this.topNow = 1;
    this.lossX = 0;
    this.lossZ = 0;
    this.startBoost = 1;
    this.startCap = 0;
    this.nudged = 0;
    this.sPx = 0;
    this.sPz = 0;
  }

  /**
   * Whether the drive should hold the hull this step: the switch on and the drive rule 'racer'; the hull not a ship,
   * not adrift, held or ghosted, not destroyed; and a pod, or a bike in racing mode.
   */
  wants(v: Vehicle): boolean {
    if (!RACE_TUNE.on || RACE_TUNE.drive !== 'racer') return false;
    if (v.spec.ship || v.drift || v.held || v.holding || v.ghosted || v.destroyed || v.disposed) return false;
    if (this.kind === 'pod' || this.mode === 'racing') return true;
    // Getting about, only what the player rides is its own; let go of at speed, it is kept until it has rolled to a stand.
    return this.travels && (this.ridden || (this.active && Math.abs(this.h) > 0.5));
  }

  /** The share of every speed it is held to, for a hull that limps (`Vehicle.setLimp`). */
  private slowed = 1;
  slow(share: number, v: Vehicle): void {
    if (share === this.slowed) return;
    this.slowed = share;
    this.resolve(v);
  }

  /** What the player rides, as the game says before each step (only getting about asks), and one sat in rather than astride, as the garage says. */
  ridden = false;
  seated = false;
  /** A bike or a landspeeder in traversal mode, got about by the grip handling (`RACE_TUNE.travel`) and not by its springs. */
  get travels(): boolean {
    return this.modes && this.mode === 'traversal' && RACE_TUNE.travel === 'grip' && RACE_TUNE.handling === 'grip';
  }
  private get travelSet(): (typeof TRAVELS)['bike'] {
    return this.seated ? TRAVELS.seated : TRAVELS.bike;
  }
  /** Whether Space hops it now, rather than sliding it: getting about, and slow. */
  get hops(): boolean {
    return this.travels && Math.abs(this.h) < this.travelSet.hop;
  }
  /** A stock bike's handling as this one gets about by it, before its pace: the stock top the grip is made from. */
  private travelBase(out: RaceBase): void {
    const t = this.travelSet;
    resolveRace(this.baseNow, this.stockLevels, 1, RACE_UPGRADES, out);
    out.V *= t.fast;
    out.BT *= t.fast;
    out.cap *= t.fast;
    out.maxTurn *= t.turns;
    out.bankMax *= t.banks;
    out.ride = t.ride;
  }

  /** The handling made again from the base, the ceiling and the levels; a speed the new handling can no longer hold is shared out again. */
  private resolve(v: Vehicle | null): void {
    baseFor(this.kind, this.baseNow);
    if (this.travels) {
      this.travelBase(this.handling);
      atPace(this.handling, paceFor(this.handling.V, Math.max(5, this.travelSet.kmh)), this.handling);
    } else resolveRace(this.baseNow, this.levels, this.condition, RACE_UPGRADES, this.handling);
    if (this.slowed !== 1) atPace(this.handling, this.slowed, this.handling);
    // The engines' share of the top laid on the resolved one, kept whole beside it for the next change of share.
    this.vFull = this.handling.V;
    this.handling.V = this.vFull * this.topNow;
    this.gen = RACE_GEN.n;
    if (this.active) {
      this.share(this.h);
      if (v) this.writeSpec(v);
    }
  }

  /** The reachable plain top and the top with a full boost, as the spec carries them (whole values). */
  plainTop(): number {
    return Math.min(this.handling.cap, RACE_TUNE.thrustCap * this.handling.V);
  }

  boostTop(): number {
    return Math.min(this.handling.cap, RACE_TUNE.thrustCap * this.handling.V + this.handling.BT);
  }

  /** What a hull over its band falls at under the hold in force (m/s²): the world's gravity loose, the firm rule's own fall. */
  fallNow(): number {
    return RACE_TUNE.hold === 'firm' ? this.handling.fall : RACE_TUNE.looseFall;
  }

  private writeSpec(v: Vehicle): void {
    if (!this.specKept) {
      this.keptMax = v.spec.maxSpeed;
      this.keptBoost = v.spec.boostSpeed;
      this.specKept = true;
    }
    v.spec.maxSpeed = this.plainTop();
    v.spec.boostSpeed = this.boostTop();
  }

  /** The spec's boost top as it was before the drive (traversal's own top: 21 m/s on a bike today). */
  traversalTop(v: Vehicle): number {
    return this.specKept ? this.keptBoost : v.spec.boostSpeed;
  }

  /** A horizontal speed shared out among the parts (`shareSpeed`), so the curve carries on from where the hull is. */
  private share(v: number): void {
    const h = this.handling;
    shareSpeed(v, this.p, this.B, h, RACE_TUNE.thrustCap, RACE_TUNE.boostHalf, this.parts);
    this.T = this.parts.T;
    this.B = this.parts.B;
    this.p = this.parts.p;
    this.over = this.parts.over;
    this.h = v;
  }

  /**
   * Take the hull from the springs: its horizontal speed shared out into the parts, its travel from its horizontal
   * velocity, its vertical speed and yaw rate from the body's; gravity and damping to nought (the drive moves it); the
   * race box in for the hull's own; the command not trusted for one step; the bridge and the marks begun afresh.
   */
  adopt(v: Vehicle): void {
    const body = v.body;
    if (!body.isValid()) return;
    // Read off the body before the drive holds it (the vehicle's heading is the drive's own from then on).
    this.heading = v.heading;
    this.active = true;
    this.paused = false;
    if (this.gen !== RACE_GEN.n || !this.specKept) this.resolve(v);
    this.writeSpec(v);
    const lv = body.linvel();
    const av = body.angvel();
    const nx = Math.sin(this.heading);
    const nz = Math.cos(this.heading);
    const hs = Math.hypot(lv.x, lv.z);
    let h = 0;
    if (hs > 0.5) {
      const forward = lv.x * nx + lv.z * nz >= 0;
      this.u.x = forward ? lv.x / hs : nx;
      this.u.z = forward ? lv.z / hs : nz;
      h = forward ? hs : -Math.min(hs, this.handling.reverseTop);
    } else {
      this.u.x = nx;
      this.u.z = nz;
    }
    this.boosting = false;
    this.charge = 0;
    this.share(h);
    this.vy = lv.y;
    this.cmdVy = lv.y;
    this.w = av.y / D2R;
    this.lastSign = 0;
    v.quaternion(quat);
    euler.setFromQuaternion(quat, 'YXZ');
    this.pitch = -euler.x / D2R;
    this.groundRoll = euler.z / D2R;
    this.bank = 0;
    this.lean = 0;
    this.slideMul = 1;
    // The hull's `justHit` takes fractions from the drive (a strike's closing, a scrape's loss) and nought before any: a
    // field that has held only whole numbers changes the hull's shape the first time it takes a fraction, and every
    // optimised function that takes the hull is thrown away there (on a hull that seldom strikes, late in a race: measured
    // in the race walls' allocation round). So it is given a fraction first, here, and its own value put back.
    const hit = v.justHit;
    v.justHit = 0.5;
    v.justHit = hit;
    body.setGravityScale(0, true);
    body.setLinearDamping(0);
    v.setRaceHull(true);
    this.cmdValid = false;
    this.hold = 0;
    this.restartMarks(v);
  }

  /** Back to the springs: the spec as it was, gravity, damping and the hull's own colliders back (`Vehicle.handBack`). */
  release(v: Vehicle): void {
    if (!this.active) return;
    this.active = false;
    this.paused = false;
    this.cmdValid = false;
    if (this.specKept) {
      v.spec.maxSpeed = this.keptMax;
      v.spec.boostSpeed = this.keptBoost;
      this.specKept = false;
    }
    this.boosting = false;
    v.boosting = false;
    v.handBack();
  }

  /** The bridge's ring, the odometer and every sweep's mark begun afresh (just adopted, put somewhere else). */
  private restartMarks(v: Vehicle): void {
    this.odo = 0;
    this.ringKey.fill(-0x7fffffff);
    this.aheadCount = 0;
    this.ring.clear();
    this.sweptTo = 0;
    this.judgedTo = this.lengthOf(v) / 2 + this.handling.climbLen;
    this.planFromValid = false;
    this.pastN = 0;
    this.rateFed = 0;
    this.keep = 0;
    this.lastLineOk = false;
    this.grip.on = false;
  }

  /** A bike's mode, as U switches it: up at any speed, down only under its traversal top. '' when done, else the words of the refusal. */
  setMode(v: Vehicle, mode: RaceMode): string {
    if (!this.modes) return 'a pod has no modes';
    if (mode === this.mode) return '';
    if (mode === 'traversal') {
      const l = v.body.linvel();
      const speed = this.active ? Math.abs(this.h) : Math.hypot(l.x, l.z);
      // Got about by the same handling, it keeps the hull and its speed, and eases down to the lower top.
      if (RACE_TUNE.travel === 'grip' && RACE_TUNE.handling === 'grip' && this.ridden) {
        this.mode = 'traversal';
        this.resolve(v);
        return '';
      }
      if (speed > this.traversalTop(v)) return 'slow down to leave racing mode';
      this.mode = 'traversal';
      this.release(v);
      return '';
    }
    const travelled = this.travels;
    this.mode = 'racing';
    if (travelled) this.resolve(v);
    return '';
  }

  /** Upgrade levels set (in memory this wave): `'max'`, `'stock'` or some of the seven; resolved at once. */
  setLevels(levels: Partial<RaceLevels> | 'max' | 'stock', v: Vehicle | null = null): void {
    const all = levels === 'max' ? levelsAt(5) : levels === 'stock' ? levelsAt(0) : levels;
    for (const [k, n] of Object.entries(all)) if (Object.hasOwn(this.levels, k) && typeof n === 'number' && Number.isFinite(n)) this.levels[k as keyof RaceLevels] = Math.max(0, Math.min(5, Math.round(n)));
    this.resolve(v);
  }

  /** The condition the upgrades are multiplied by (reserved: 1 this pass), 0 to 1. */
  setCondition(c: number, v: Vehicle | null = null): void {
    this.condition = Math.max(0, Math.min(1, Number.isFinite(c) ? c : 1));
    this.resolve(v);
  }

  /**
   * The hull stood somewhere at once, upright, still, facing `heading` (a run's grid, a put-back): the body put there
   * with nothing moving it, the drive's speed, turn, pose and boost let go, every mark of its sweeps begun afresh, and
   * the next step not measured, so nothing of the move is read as a hit. A hull held paused is held there.
   */
  standAt(v: Vehicle, x: number, y: number, z: number, heading: number): void {
    if (!v.body.isValid()) return;
    euler.set(0, heading, 0, 'YXZ');
    quat.setFromEuler(euler);
    tmpV.set(x, y, z);
    v.teleport(tmpV, quat, 0);
    this.heading = heading;
    this.u.x = Math.sin(heading);
    this.u.z = Math.cos(heading);
    this.T = 0;
    this.B = 0;
    this.p = 0;
    this.over = 0;
    this.h = 0;
    this.charge = 0;
    this.boosting = false;
    this.startBoost = 1;
    this.w = 0;
    this.lastSign = 0;
    this.vy = 0;
    this.cmdVy = 0;
    this.bank = 0;
    this.lean = 0;
    this.pitch = 0;
    this.groundRoll = 0;
    this.slideMul = 1;
    this.cut = 0;
    this.kick = 0;
    this.hold = 0;
    this.cmdValid = false;
    this.keptPos.set(x, y, z);
    this.keptQuat.copy(quat);
    v.speed = 0;
    this.restartMarks(v);
  }

  /** A rope's pull told to the hit test: what it put on the body is added to the command, so the next step reads no loss from it. */
  told(dx: number, dy: number, dz: number): void {
    if (!this.cmdValid) return;
    this.cmd.x += dx;
    this.cmd.y += dy;
    this.cmd.z += dz;
  }

  /**
   * The engines overheated now, exactly as a run dry does it (the console's `engines({ heat: 0 })`): no coolness left,
   * the boost ended and refused until `readyAt`, one part set on fire. The part's index, or -1 when none could catch.
   */
  overheatNow(): number {
    this.heat = 0;
    this.boosting = false;
    this.locked = true;
    this.charge = 0;
    this.note = 'engines overheated';
    return overheat(this.engines, this.rng);
  }

  /** The words the drive has for the message line since it was last asked, once. */
  takeNote(): string {
    const n = this.note;
    this.note = '';
    return n;
  }

  private lengthOf(v: Vehicle): number {
    const b = v.spec.bounds;
    return Math.abs(b.max[2] - b.min[2]);
  }

  private widthOf(v: Vehicle): number {
    const box = v.spec.raceBox;
    if (box) return box[0];
    const b = v.spec.bounds;
    return Math.abs(b.max[0] - b.min[0]);
  }

  /** The thresholds the scrape and crash verdict reads, the kind's own. */
  private verdictNumbers(): { hitLoss: number; crashImpact: number; crashDrop: number; crashFrom: number } {
    const h = this.handling;
    const k = this.verdictK;
    k.hitLoss = RACE_TUNE.hitLoss;
    k.crashImpact = h.crashImpact;
    k.crashDrop = h.crashDrop;
    k.crashFrom = h.crashFrom;
    return k;
  }
  private readonly verdictK = { hitLoss: 0, crashImpact: 0, crashDrop: 0, crashFrom: 0 };

  /**
   * One step (the design's §5): the pause, the hit test on what the last command left, the speed's parts, the turn,
   * the travel's lag, the pose, the height planned over the coming fixed steps with its strikes, faces and the rise
   * too tall to clear, and one command for the body. `ground` is the vehicle's own reader (the terrain under the hull,
   * or a room's floor), `water` the flat water.
   */
  step(v: Vehicle, dt: number, drive: DriveInput | null, ground: ((x: number, z: number) => number) | null, water: ((x: number, z: number) => number) | null, lava: ((x: number, z: number) => boolean) | null, physics: Physics): void {
    const body = v.body;
    if (!body.isValid()) return;
    if (!this.active) this.adopt(v);
    if (this.gen !== RACE_GEN.n) this.resolve(v);
    // Something else may have had the hull since the last step (a hold that let go): the drive's own setup again.
    if (body.gravityScale() !== 0) body.setGravityScale(0, true);
    if (body.linearDamping() !== 0) body.setLinearDamping(0);
    this.steps++;
    if (!RACE_CLOCK.live) {
      this.pause(v);
      return;
    }
    if (this.paused) {
      // Back from a pause: the step commands the kept velocity again, and this one is not measured.
      this.paused = false;
      this.cmdValid = false;
    }
    this.stepGround = ground;
    this.stepWater = water;
    this.stepLava = lava;
    this.stepPhysics = physics;
    this.stepVehicle = v;
    try {
      this.run(v, dt, drive, physics);
    } finally {
      this.stepGround = null;
      this.stepWater = null;
      this.stepLava = null;
      this.stepPhysics = null;
      this.stepVehicle = null;
    }
  }

  /** Held where it is while play stands still: its kept pose and no velocity written each step, every number kept. */
  private pause(v: Vehicle): void {
    const body = v.body;
    if (!this.paused) {
      const t = body.translation();
      this.keptPos.set(t.x, t.y, t.z);
      v.quaternion(this.keptQuat);
      this.paused = true;
    }
    body.setTranslation(this.keptPos, true);
    body.setRotation(this.keptQuat, true);
    body.setLinvel(ZERO, true);
    body.setAngvel(ZERO, true);
    this.cmdValid = false;
    v.pos.copy(this.keptPos);
    v.group.position.copy(this.keptPos);
    v.group.quaternion.copy(this.keptQuat);
    v.speed = this.h;
    v.justHit = 0;
  }

  // --- the step's own numbers -----------------------------------------------------------------------------------------
  // Every number the step's parts hand one another goes through these fields and never as an argument or a return: a
  // number handed to a call the compiler did not build into its caller is a number made, and a step makes nothing. Each
  // starts as a fraction, so its field holds a number of its own from the first and is written in place ever after.
  /** The step's seconds, the nose's direction, the throttle, the nose trim, the pose's two angles and its roll. */
  private sDt = 0.5;
  /** The frame's own seconds, where the grip handling has its steps' in `sDt`. */
  private sFrame = 0.5;
  private sNx = 0.5;
  private sNz = 0.5;
  private sTh = 0.5;
  private sTrim = 0.5;
  private sEx = 0.5;
  private sEz = 0.5;
  private sRoll = 0.5;
  private sOverWater = false;
  /** Where the body stood as the step began, across the ground: what the nudge measures other riders from. */
  private sPx = 0.5;
  private sPz = 0.5;
  /** The liquid's surface over the hull's column the last step (-Infinity where there is none). */
  private sWetTop = 0.5;
  private sBraking = false;
  /** The velocity the last step left, read once. */
  private readonly lvNow = new Kept3();
  /** The ground a point is asked of (`footAt`, `aheadAt`) and what it answers; the footprint's answer. */
  private qx = 0.5;
  private qz = 0.5;
  private qg = 0.5;
  private qa = 0.5;
  private fx = 0.5;
  private fz = 0.5;
  private fp = 0.5;
  /** The middle ray's question and answer. */
  private mx = 0.5;
  private mz = 0.5;
  private mFrom = 0.5;
  private mReach = 0.5;
  private mOut = 0.5;
  /** The bridge's question (`bridgedAt`: the odometer's place) and answer. */
  private bS = 0.5;
  private bOut = 0.5;
  private readonly bQ = { at: 0.5, out: 0.5 };
  /** The plan as it stands: its steps, seconds, speed, travel, length, half width, lowest point at its start, direction. */
  private pN = 0;
  private pT = 0.5;
  private pSpeed = 0.5;
  private pTravel = 0.5;
  private pL = 0.5;
  private pHalfW = 0.5;
  private pLow0 = 0.5;
  private pForward = false;
  private pUx = 0.5;
  private pUz = 0.5;
  private pSpan = 0.5;
  private pBridge = false;
  private pMiddleFrom = 0.5;
  private pRayReach = 0.5;
  private pM = 0;
  private pDs = 0.5;
  private pDts = 0.5;
  private pSign = 0.5;
  private pLip = 0.5;
  private pStopAt = 0.5;
  private pPhase = 0;
  /** The loose hold this plan (`RACE_TUNE.hold`), or the firm. */
  private pLoose = true;
  /** The sweep's sub-step: where it starts and ends on the odometer, the hull's lowest point at each, and whether it is the plan's last. */
  private wS0 = 0.5;
  private wS1 = 0.5;
  private wLowA = 0.5;
  private wLowB = 0.5;
  private wLast = false;
  private readonly lineQ = newLineQuery();
  private readonly vStep = newLooseStep();
  private readonly climb = newClimbPass();
  private readonly pose = { ex: 0.5, ez: 0.5, low: 0.5 };
  private readonly hitC = new Kept3();
  private readonly hitA = new Kept3();
  /**
   * The wall's touch's numbers that can come out whole (a `Math.min`, a `Math.max` or a root at nought, a choice of a
   * literal nought or one), each written into this record of fractions and read back before anything compares or works with
   * it (`wallHit`). Read from a field of fractions, the unoptimised tiers hand a number on as a heap number and never a small
   * integer, so what they learn of every comparison and sum there is "a number": learnt as "a small integer" (a hull touching
   * with no boost charged, a slide met by nothing, a touch square on), the optimised code was thrown away ("lost precision")
   * the first time a fraction came, which on a hull that seldom touches was thousands of touches later (the race walls'
   * allocation round). The same numbers to the bit: a field of fractions keeps whatever number is written into it.
   */
  private readonly wk = { hitLoss: 0.5, len: 0.5, cut: 0.5, f: 0.5, ls: 0.5, rv: 0.5, w: 0.5, push: 0.5, b: 0.5, keep: 0.5, r: 0.5, thrustCap: 0.5, boostHalf: 0.5, inf: Infinity };
  private readonly yawStep = newYawStep();
  private readonly lagStepQ = newLagStep();

  private run(v: Vehicle, dt: number, drive: DriveInput | null, physics: Physics): void {
    this.sDt = dt;
    this.sFrame = dt;
    this.pN = physics.stepsAhead(dt);
    const body = v.body;
    const t = body.translation();
    v.pos.set(t.x, t.y, t.z);
    this.sPx = t.x;
    this.sPz = t.z;
    const lv = body.linvel();
    this.lvNow.x = lv.x;
    this.lvNow.y = lv.y;
    this.lvNow.z = lv.z;
    // A run's gates, tested from the watch's own mark to where the body stands now, before anything of this step moves it.
    if (this.watch) this.watch.cross(v);
    if (RACE_TUNE.handling === 'grip') {
      const parts = RaceDrive.GRIP_FRAME;
      for (let i = 0; i < parts.length; i++) if (parts[i](this, v, drive)) return;
      return;
    }
    // Back from the grip handling: every mark of this one's sweeps begun afresh where the hull is now.
    if (this.grip.on) this.restartMarks(v);
    // The parts in order, through the list, until one says the hull was wrecked. Each part is called through the one
    // list rather than by name, so the compiler builds each on its own with its own budget: built into this method
    // they spent its budget between them, and the small arithmetic each calls was left as calls that make numbers.
    const parts = RaceDrive.PARTS;
    for (let i = 0; i < parts.length; i++) if (parts[i](this, v, drive)) return;
  }

  /**
   * The step's parts: the odometer; the hit test (wrecked: stop); the speed's thrust, boost and push; the turn; the
   * travel's lag; the pose on the ground and its bank and lean, and the turn the body is written with; the height
   * planned over the coming fixed steps (wrecked: stop); one command.
   */
  private static readonly PARTS: readonly ((d: RaceDrive, v: Vehicle, drive: DriveInput | null) => boolean)[] = [
    (d, v) => {
      d.odometer(v);
      return false;
    },
    (d, v) => d.hitTest(v),
    (d, v, drive) => {
      d.engineStep(v, drive);
      return false;
    },
    (d, _v, drive) => {
      d.thrustStep(drive);
      return false;
    },
    (d, _v, drive) => {
      d.boostStep(drive);
      return false;
    },
    (d, v) => {
      d.pushStep(v);
      return false;
    },
    (d, _v, drive) => {
      d.turnStep(drive);
      return false;
    },
    (d, v) => {
      d.turnWalls(v);
      return false;
    },
    (d, v, drive) => {
      d.lagStep(v, drive);
      return false;
    },
    (d, v) => {
      d.poseGround(v);
      return false;
    },
    (d, _v, drive) => {
      d.poseBank(drive);
      return false;
    },
    (d) => {
      d.poseTurn();
      return false;
    },
    (d, v) => d.planPart(v),
    (d, v) => {
      d.command(v);
      return false;
    },
  ];

  // --- the grip handling (`RACE_TUNE.handling` 'grip', `gripDrive.ts`) ---------------------------------------------------
  /** What the grip handling keeps of this hull. */
  readonly grip: GripState;
  /**
   * Where the hull is **drawn**, between the last two places the physics' steps put it at. Its body moves and turns on whole
   * sixtieths of a second and the view eases on every frame, so at 120 frames a second a hull drawn at its body jumped against
   * the view on every other frame: over a degree in a bend, and the eye reads that as the vehicle shaking. Drawn one step behind,
   * it goes as evenly as the view. Its underside's height, the nose's heading, the way it goes and its pitch (rad) as drawn: what
   * the view from outside is placed by. `v.pos` stays the body's.
   */
  drawnLow = 0.5;
  drawnHeading = 0.5;
  drawnWay = 0.5;
  drawnPitch = 0.5;
  /** And the view's own drop there, which a landing moves by a tenth of a metre a step. */
  drawnDip = 0.5;
  /** The same at the last plan's start, the turn as well; the steps that plan has, and how far the bodies stand behind the frame after them (s). */
  private readonly from = new PlanFrom();
  private readonly fromQ = new THREE.Quaternion();
  private readonly toQ = new THREE.Quaternion();
  private fromSteps = 1;
  private pBehind = 0.5;
  /** How far from the one to the other it is drawn, 0 to 1 (`k`), and its turn there. */
  private readonly turned = newTurnBetween();
  /** What the thrust's and the boost's own steps are handed under it: the throttle never let to brake them, which the grip's own does. */
  private readonly gripIn = { throttle: 0.5, steer: 0, boost: false, hop: false, up: false, down: false, pitch: 0.5 } as DriveInput;
  /** The handling and the engines' share it was last fitted to, the plain top on stock parts, and the base that is worked out in. */
  private gripGen = -1;
  private gripTop = 0.5;
  private readonly gripStock: RaceBase = newBase();
  /** Whether it goes on a landspeeder's cushion now; seconds a hop asked for is still waiting, and to the next one. */
  private gripSeat = false;
  private hopFor = 0;
  private hopWait = 0;
  /** The plan's start, its way, and how far along it the first race wall stands (the ground past it is read at its foot). */
  private gX = 0.5;
  private gZ = 0.5;
  private gUx = 0.5;
  private gUz = 0.5;
  private gClip = Infinity;
  /** The still floors under the way it goes (a deck, a road, a pad over the ground): where along it each was asked for, and its height. */
  private gFloors = false;
  private readonly gFloorAt = new Float64Array(6);
  private readonly gFloor = new Float64Array(6);
  /** The ground as it was last known, for a place nothing knows. */
  private gLast = 0.5;
  /** Where the race box feels for what stands on the ground, and whether anything does in reach this plan. */
  private gripFeelers: Float64Array | null = null;
  private gStones = false;
  /** Where the ground is asked of (`gripRead`) and its height there; the far lattice's and the still floor's own answers, and how far along the way that is asked at. */
  private readonly gAsk = new GroundAsk(() => this.gripRead());
  private gFarY = 0.5;
  private gFloorY = 0.5;
  private gD = 0.5;
  /**
   * What the parts of one of its steps hand one another: the speed it began at and the speed the throttle found, the thrust then, the way
   * up it had, and the nose as the plan began; how it went before it rubbed along anything, and how hard that shoved it to its left (m/s2).
   */
  private gWas = 0.5;
  private gBefore = 0.5;
  private gT0 = 0.5;
  private gVy0 = 0.5;
  private gHead0 = 0.5;
  private gWentX = 0.5;
  private gWentZ = 0.5;
  private gShoved = 0.5;
  private readonly shareQ: ShareAsk = newShareAsk();
  private readonly gRay = new RAPIER.Ray(new Kept3(), new Kept3(1, 0, 0));
  private gBox: RAPIER.Cuboid | null = null;
  private gStill = false;
  private gOther: RAPIER.Collider | null = null;
  private gTouched: RAPIER.Collider | null = null;
  private readonly gTouching = (c: RAPIER.Collider): void => {
    if (stillOnly(c)) {
      this.gStill = true;
      this.gTouched = c;
    } else this.gOther = c;
  };
  /** Where on the hull it was last met (m to its left and ahead of its middle), and whether both its sides met it alike: who pays (`gripCharge`). */
  private mLeft = 0.5;
  private mAhead = 0.5;
  private mBoth = false;
  private mCount = 0;
  private readonly mPoints = (m: RAPIER.TempContactManifold): void => {
    for (let i = m.numSolverContacts() - 1; i >= 0; i--) {
      const p = m.solverContactPoint(i);
      if (!p) continue;
      this.mLeft += p.x;
      this.mAhead += p.z;
      this.mCount++;
    }
  };

  /**
   * The pod's engines and cockpit on springs of their own (`podPieces.ts`), for a pod whose model has them (the garage hands them
   * over): stepped here beside the hull, drawn by the share the hull is, and read by nothing that drives it.
   */
  pieces: PodPieces | null = null;
  private piecesOn = false;
  private readonly lifted: BoxLift = { roll: 0.5, ride: 0.5, out: 0.5 };
  /** Whether the pod is drawn in its pieces now. */
  get inPieces(): boolean {
    return this.piecesOn && this.active && this.grip.on && this.pieces !== null;
  }

  /**
   * One frame of it, in order, until a part says the hull was wrecked: what the last plan met, the engines, the coming fixed steps
   * driven two steps to each, and where they end asked of the body. Lists, as `PARTS` is, and for its reason.
   */
  private static readonly GRIP_FRAME: readonly ((d: RaceDrive, v: Vehicle, drive: DriveInput | null) => boolean)[] = [
    (d, v) => {
      d.gripBehind();
      if (d.grip.on) return d.gripMet(v);
      d.gripBegin(v);
      return false;
    },
    (d, v, drive) => {
      d.cut = 0;
      d.kick = 0;
      d.hold = 0;
      d.engineStep(v, drive);
      return false;
    },
    (d, v, drive) => {
      if (d.gripGen !== d.gen || d.gripTop !== d.topNow) d.gripFit(v);
      // (A press lasts one frame, and a fast frame may have no step of its own.)
      if (drive?.hop && d.hops && v.spec.hop) d.hopFor = 0.12;
      d.planned = d.pN;
      d.piecesSwitch();
      if (d.pN > 0) d.markFrom(v);
      return false;
    },
    (d, v) => {
      if (d.pN > 0) d.gripPlan(v);
      return false;
    },
    (d, v) => {
      if (d.pN > 0) d.gripAbout(v);
      return false;
    },
    (d, v, drive) => {
      const parts = RaceDrive.GRIP_STEP;
      for (let k = d.pN * GRIP_STEPS; k > 0; k--) for (let i = 0; i < parts.length; i++) if (parts[i](d, v, drive)) return true;
      return false;
    },
    (d, v) => d.pN > 0 && d.wallsNow !== null && d.wallsNow.nearN > 0 && d.gripWallsHeld(v, d.wallsNow),
    (d, v, drive) => {
      d.gripPose(v, drive);
      return false;
    },
    (d, v) => {
      d.gripCommand(v);
      return false;
    },
    (d, v) => {
      d.gripDraw(v);
      return false;
    },
    (d, v) => {
      turnBetween(d.fromQ, quat, d.turned);
      v.group.quaternion.copy(d.turned as unknown as THREE.Quaternion);
      return false;
    },
  ];
  /** One of its own steps (`GRIP_DT`): the speed, the steering, the move, the cushion, what stands there and the walls, what it costs, and a pod's pieces last. */
  private static readonly GRIP_STEP: readonly ((d: RaceDrive, v: Vehicle, drive: DriveInput | null) => boolean)[] = [
    (d, _v, drive) => {
      d.gripThrust(drive);
      return false;
    },
    (d) => {
      d.thrustStep(d.gripIn);
      return false;
    },
    (d) => {
      d.boostStep(d.gripIn);
      return false;
    },
    (d, _v, drive) => {
      d.gripHop(drive);
      return false;
    },
    (d, _v, drive) => {
      d.gripSpeed(drive);
      return false;
    },
    (d, _v, drive) => {
      d.gripSteer(drive);
      return false;
    },
    (d) => {
      stepDriveOf(d.grip.drive, d.grip.chassis, d.grip.steerIn, GRIP_DT);
      return false;
    },
    (d) => {
      d.gripSteered();
      return false;
    },
    (d, _v, drive) => {
      d.gripMove(drive);
      return false;
    },
    (d) => {
      stepRideOf(d.grip.ride, d.grip.cushion, d.grip.rideIn, d.gAsk, GRIP_DT);
      d.gLast = d.grip.ride.under;
      return false;
    },
    (d, v) => {
      if (d.gStones) d.gripStones(v);
      return false;
    },
    (d, v) => {
      if (d.wallsNow !== null && d.wallsNow.nearN > 0) d.gripWallsNear(v, d.wallsNow);
      return false;
    },
    (d) => {
      d.gripRub();
      return false;
    },
    (d) => {
      d.gripRubbed();
      return false;
    },
    (d, v) => d.gripCosts(v),
    (d) => {
      d.gripFeel();
      return false;
    },
    (d, v, drive) => {
      if (d.piecesOn && d.pieces) d.piecesTold(v, d.pieces, drive !== null);
      return false;
    },
    (d) => {
      if (d.piecesOn && d.pieces && d.pieces.step(GRIP_DT)) d.piecesGround(d.pieces);
      return false;
    },
  ];

  /** How far the bodies will stand behind the frame once its fixed steps are taken. */
  private gripBehind(): void {
    const ph = this.stepPhysics;
    if (ph) this.pBehind = ph.behind + this.sFrame - this.pN * FIXED_DT;
  }

  /** Where the hull stands as a plan begins: the place the next frames are drawn on from. */
  private markFrom(v: Vehicle): void {
    const g = this.grip;
    const f = this.from;
    f.x = v.pos.x;
    f.y = v.pos.y;
    f.z = v.pos.z;
    f.low = g.ride.low;
    f.heading = g.drive.heading;
    f.way = Math.atan2(g.drive.ux, g.drive.uz);
    f.pitch = g.ride.pitch;
    f.bob = g.bob;
    f.dip = g.dip;
    if (this.pieces !== null) this.pieces.mark();
    this.fromQ.copy(this.toQ);
    this.fromSteps = Math.max(1, this.pN);
  }

  /** The hull drawn between that place and the one its body is, or is about to be, put at: one step behind the frame. */
  private gripDraw(v: Vehicle): void {
    const g = this.grip;
    const f = this.from;
    const n = this.fromSteps;
    const k = Math.max(0, Math.min(1, (n - 1 + this.pBehind / FIXED_DT) / n));
    const ahead = this.pN > 0 && this.cmdValid;
    const at = v.group.position;
    at.x = f.x + ((ahead ? g.toX : v.pos.x) - f.x) * k;
    at.y = f.y + ((ahead ? g.toY : v.pos.y) - f.y) * k + f.bob + (g.bob - f.bob) * k;
    at.z = f.z + ((ahead ? g.toZ : v.pos.z) - f.z) * k;
    this.toQ.copy(quat);
    // (Its turn is drawn by the part after this one.)
    this.turned.k = k;
    v.between = true;
    this.drawnLow = f.low + (g.ride.low - f.low) * k;
    const turn = g.drive.heading - f.heading;
    this.drawnHeading = f.heading + Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
    const bend = Math.atan2(g.drive.ux, g.drive.uz) - f.way;
    this.drawnWay = f.way + Math.atan2(Math.sin(bend), Math.cos(bend)) * k;
    this.drawnPitch = f.pitch + (g.ride.pitch - f.pitch) * k;
    this.drawnDip = f.dip + (g.dip - f.dip) * k;
    if (this.pieces !== null) this.pieces.share = k;
  }

  /** The chassis made again from the handling as it stands: the parts, a dial, or the engines' share of the top moved. */
  private gripFit(v: Vehicle): void {
    baseFor(this.kind, this.baseNow);
    if (this.travels) this.travelBase(this.gripStock);
    else resolveRace(this.baseNow, this.stockLevels, 1, RACE_UPGRADES, this.gripStock);
    const seat = this.travels && this.seated;
    if (seat !== this.gripSeat) {
      this.gripSeat = seat;
      this.grip.shape(seat, v.spec.raceBox ? v.spec.raceBox[2] : this.lengthOf(v), this.widthOf(v) / 2);
    }
    this.grip.fit(this.handling, this.gripStock.V);
    this.gripGen = this.gen;
    this.gripTop = this.topNow;
    const box = v.spec.raceBox;
    this.gripFeelers = boxFeelers(box ? box[0] : this.widthOf(v), box ? box[2] : this.lengthOf(v));
  }
  private readonly stockLevels: RaceLevels = levelsAt(0);

  /** Taken over: from where the body is and as it goes. */
  private gripBegin(v: Vehicle): void {
    const g = this.grip;
    euler.setFromQuaternion(v.quaternion(quat), 'YXZ');
    const pitch = -euler.x;
    this.gLiftY = euler.z;
    this.gripLift(v);
    const low = v.pos.y - this.gLiftY;
    g.begin(v.pos.x, v.pos.z, low, low - this.handling.ride, this.lvNow.y, this.heading, this.u.x, this.u.z, Math.max(-0.6, Math.min(0.6, pitch)), 0);
    this.toQ.copy(quat);
    this.markFrom(v);
    g.drive.bank = euler.z;
    this.gLast = low - this.handling.ride;
    this.cmdValid = false;
    this.gripGen = -1;
    if (this.pieces !== null) this.pieces.still();
  }

  /**
   * How far over the cushion's height the body stands, rolled by `gLiftY` (rad), into `gLiftY`: its lowest corner may come down
   * into the gap it rides over and no further, and past that the hull is lifted.
   */
  private gripLift(v: Vehicle): void {
    const p = this.pose;
    const roll = this.gLiftY;
    p.ex = 0;
    p.ez = 0;
    lowestOffsetOf(v.spec.bounds, p);
    const flat = p.low;
    p.ez = roll;
    lowestOffsetOf(v.spec.bounds, p);
    this.gLiftY = Math.max(0, flat - p.low - Math.max(0, this.handling.ride - 0.3)) - flat;
  }
  private gLiftY = 0.5;

  /**
   * What the physics did with the last plan. Where nothing pushed the body it is where it was asked to go, but for the
   * rounding, and the place kept in full stands. Else it is where the body is, with what was lost to whatever it met. True
   * when the hull was wrecked.
   */
  private gripMet(v: Vehicle): boolean {
    const g = this.grip;
    if (!g.asked) return false;
    const dx = v.pos.x - g.toX, dy = v.pos.y - g.toY, dz = v.pos.z - g.toZ;
    const off = dx * dx + dz * dz;
    const some = 0.004 * 0.004;
    if (off < some && Math.abs(dy) < 0.004) return false;
    // Put somewhere else (a teleport, a respawn): begun afresh there.
    const far = this.planTravel * 3 + 10;
    if (off > far * far) {
      this.restartMarks(v);
      this.gripBegin(v);
      return false;
    }
    if (off >= some) {
      g.x = v.pos.x;
      g.z = v.pos.z;
    }
    if (Math.abs(dy) >= 0.004) {
      g.ride.low += dy;
      if (dy > 0 && this.lvNow.y > g.ride.vy) g.ride.vy = this.lvNow.y;
      else if (dy < 0 && this.lvNow.y > g.ride.vy) g.ride.vy = Math.min(0, this.lvNow.y);
    }
    if (!this.cmdValid) return false;
    const lx = this.cmd.x - this.lvNow.x, lz = this.cmd.z - this.lvNow.z;
    if (lx * lx + lz * lz < 0.25) return false;
    const lost = Math.hypot(lx, lz);
    const m = g.hit;
    m.lost = lost;
    m.nx = lx / lost;
    m.nz = lz / lost;
    m.went = Math.hypot(this.cmd.x, this.cmd.z);
    return this.gripStruck(v);
  }

  /** The body was stopped short by something (`grip.hit`) the feelers had not held it off. True when that was the end of it. */
  private gripStruck(v: Vehicle): boolean {
    const g = this.grip;
    const m = g.hit;
    const ph = this.stepPhysics;
    this.gStill = true;
    this.gOther = null;
    this.gTouched = null;
    if (ph && v.raceBoxCollider) {
      this.gStill = false;
      ph.world.contactPairsWith(v.raceBoxCollider, this.gTouching);
      if (!this.gOther) this.gStill = true;
    }
    const other = this.gStill ? null : this.gOther;
    if (other) {
      // Another hull: judged by how fast the two came together and not by what the engine took off, which for a tap on the
      // tail of one going nearly as fast is most of the speed.
      const o = (other as RAPIER.Collider).parent()?.linvel();
      const closing = o ? (this.cmd.x - o.x) * m.nx + (this.cmd.z - o.z) * m.nz : m.lost;
      m.lost = Math.min(m.lost, Math.max(0, closing) * GRIP_TUNE.bump + 0.5);
    }
    struckCost(g, !other);
    this.metBy(v);
    this.metTouching(v, other ?? this.gTouched);
    this.gripSlow();
    return this.gripCharge(v, m.cost >= 1, 'scrape');
  }

  /** It was met the way `grip.hit` has it (into what it met): at its corner that way, or by both sides alike when square on. */
  private metBy(v: Vehicle): void {
    const m = this.grip.hit;
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    const left = m.nx * c - m.nz * s, ahead = m.nx * s + m.nz * c;
    const box = v.spec.raceBox;
    this.mBoth = Math.abs(left) < 0.02;
    this.mLeft = (left > 0 ? 0.5 : -0.5) * this.widthOf(v);
    this.mAhead = (ahead < 0 ? -0.5 : 0.5) * (box ? box[2] : this.lengthOf(v));
  }
  /** Or, where the physics knows the places it touched, by the middle of those. */
  private metTouching(v: Vehicle, other: RAPIER.Collider | null): void {
    const ph = this.stepPhysics;
    if (!ph || !other || !v.raceBoxCollider) return;
    const left = this.mLeft, ahead = this.mAhead;
    this.mLeft = this.mAhead = this.mCount = 0;
    ph.world.contactPair(v.raceBoxCollider, other, this.mPoints);
    if (this.mCount === 0) {
      this.mLeft = left;
      this.mAhead = ahead;
      return;
    }
    const dx = this.mLeft / this.mCount - v.pos.x, dz = this.mAhead / this.mCount - v.pos.z;
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    this.mLeft = dx * c - dz * s;
    this.mAhead = dx * s + dz * c;
    this.mBoth = Math.abs(this.mLeft) < 0.3;
  }
  /** Or by the wall it rubs along: where its deepest feeler is, or both sides where the same wall is as near to the other. */
  private metRubbing(): void {
    const k = this.grip.rub, r = this.grip.ride, near = r.near;
    this.mLeft = k.left;
    this.mAhead = k.forward;
    this.mBoth = false;
    let least = Infinity;
    for (let i = 0; i < r.nears; i++) if (near[i * WALL] < least) least = near[i * WALL];
    for (let i = 0; i < r.nears; i++) if (near[i * WALL] < least + 0.05 && near[i * WALL + 3] * k.left < 0 && Math.abs(near[i * WALL + 4] - k.forward) < 0.5) this.mBoth = true;
  }

  /** What the meeting took (`grip.hit`) taken off the way it goes. */
  private gripSlow(): void {
    const s = this.grip.drive;
    const m = this.grip.hit;
    const vx = s.ux * this.h - m.nx * m.lost, vz = s.uz * this.h - m.nz * m.lost;
    const most = Math.max(Math.abs(vx), Math.abs(vz));
    const u = vx / most;
    const w = vz / most;
    const sp = most > 0 ? Math.sqrt(u * u + w * w) * most : 0;
    const back = vx * Math.sin(s.heading) + vz * Math.cos(s.heading) < 0 ? -1 : 1;
    if (sp > 0.05) {
      s.ux = (vx / sp) * back;
      s.uz = (vz / sp) * back;
    }
    s.speed = sp * back;
    this.gripShareOut();
  }

  /** A speed shared out among the curve, the boost and the rest, so the throttle carries on from it. */
  private gripShare(h: number): void {
    this.grip.drive.speed = h;
    this.gripShareOut();
  }
  /** The same of the speed in hand (`grip.drive.speed`), for the step. */
  private gripShareOut(): void {
    const q = this.shareQ;
    const h = this.grip.drive.speed;
    q.v = Math.max(0, h);
    q.p = this.p;
    q.B = this.B;
    q.thrustCap = RACE_TUNE.thrustCap;
    q.boostHalf = RACE_TUNE.boostHalf;
    const parts = shareSpeedOf(q, this.handling, this.parts);
    this.T = parts.T;
    this.B = parts.B;
    this.p = parts.p;
    this.over = parts.over;
    this.h = h;
  }

  /**
   * What a meeting costs (`grip.hit`), 0 to 1: the hull's share down to the wear floor, as every scrape's is, the rest to a part of the
   * engine that met it (`metBy`, `metTouching`, `metRubbing` say where that was), or of either where both did. Met with the cockpit
   * no engine pays: the hull has. `dead` is the end of it. True when the hull was wrecked.
   */
  private gripCharge(v: Vehicle, dead: boolean, kind: 'scrape' | 'strike' | 'wall'): boolean {
    const l = this.lastHit;
    const m = this.grip.hit;
    const cost = m.cost;
    const met = m.lost;
    if (met > 2) {
      l.kind = dead ? 'crash' : kind;
      l.loss = met;
      l.drop = met;
      l.at = this.steps;
      if (met > this.handling.strikeSpark) v.justHit = Math.max(v.justHit, Math.min(20, met));
    }
    const about = this.travels;
    if (dead && (about ? RACE_TUNE.travelCrash : RACE_TUNE.offCourse) !== 'stop') {
      v.justHit = Math.max(v.justHit, met);
      v.raceWreck();
      this.boosting = false;
      return v.destroyed;
    }
    if (!(cost > 0)) return false;
    v.raceHurt(Math.min(1, cost) * GRIP_TUNE.hull, RACE_TUNE.wearFloor);
    // (The engines' parts are a race's.)
    if (about) return false;
    if (kind === 'strike') damageAny(this.engines, Math.min(ENGINE_TUNE.strikeMost, cost * GRIP_TUNE.part), this.rng);
    else {
      const at = this.kind === 'pod' ? partAt(this.grip.pod, this.mLeft, this.mAhead) : LEFT;
      if (at !== CAB) damagePart(this.engines, this.mBoth ? (this.rng() < 0.5 ? 0 : 1) : at, Math.min(1, cost) * GRIP_TUNE.part, this.rng);
    }
    return false;
  }

  /** The coming fixed steps, before they are driven: how far they go, and what is known of the way. */
  private gripPlan(v: Vehicle): void {
    const g = this.grip;
    const s = g.drive;
    this.pT = this.pN * FIXED_DT;
    this.pL = this.lengthOf(v);
    this.pSpeed = Math.abs(this.h);
    this.pTravel = this.pSpeed * this.pT;
    this.planTravel = this.pTravel;
    this.pLow0 = g.ride.low;
    const back = this.h < -0.5 ? -1 : 1;
    this.pUx = s.ux * back;
    this.pUz = s.uz * back;
    this.trackStep(v);
    this.gX = g.x;
    this.gZ = g.z;
    this.gUx = this.pUx;
    this.gUz = this.pUz;
    const ws = this.wallsFor(v);
    this.wallsNow = ws;
    this.gClip = Infinity;
    this.gHead0 = s.heading;
    if (ws !== null) this.gripWallsAhead(v, ws);
  }
  /** What stands about the hull this plan: the floors under its way, the stones, and other players' rides. */
  private gripAbout(v: Vehicle): void {
    this.gripFloors(v);
    this.gStones = this.gripStonesNear(v);
    if (this.near.n > 0 && RACE_TUNE.nudge === 'on') this.nudgeFrom();
    else this.nudged = 0;
  }

  /** What stands about it rubbed along, from the way it goes now. */
  private gripRub(): void {
    const s = this.grip.drive;
    s.speed = this.h;
    this.gWentX = s.ux * this.h;
    this.gWentZ = s.uz * this.h;
    rubStep(this.grip, GRIP_DT);
  }
  /** The speed that left shared out, and how hard the wall shoved it aside (for a pod's pieces). */
  private gripRubbed(): void {
    const s = this.grip.drive;
    if (s.speed !== this.h) this.gripShareOut();
    const dx = s.ux * this.h - this.gWentX, dz = s.uz * this.h - this.gWentZ;
    this.gShoved = (dx * Math.cos(s.heading) - dz * Math.sin(s.heading)) / GRIP_DT;
  }

  /** What the step's rubbing and its landing cost. True when the hull was wrecked. */
  private gripCosts(v: Vehicle): boolean {
    const g = this.grip;
    const r = g.ride;
    const k = g.rub;
    const m = g.hit;
    if (k.dead || k.cost > 0 || k.met > 2) {
      m.cost = k.cost;
      m.lost = k.met;
      this.metRubbing();
      if (this.gripCharge(v, k.dead, 'scrape')) return true;
    }
    landStep(g);
    if (r.landed > 2) {
      if (this.h > 0) this.gripShare(Math.max(0, this.h - 0.25 * r.landed));
      this.lifts++;
      m.cost = g.fell;
      m.lost = r.landed;
      if (this.gripCharge(v, false, 'strike')) return true;
    }
    return false;
  }

  /** The step's speed, first: what the drive's own thrust, boost and heat (`thrustStep`, `boostStep`) are handed. */
  private gripThrust(drive: DriveInput | null): void {
    const g = this.grip;
    const s = g.drive;
    const th = drive ? drive.throttle : -1;
    const brake = th < 0;
    this.gWas = this.h;
    s.speed = this.h;
    crawl(s, brake);
    if (s.speed !== this.h) this.gripShareOut();
    g.along = s.ux * Math.sin(s.heading) + s.uz * Math.cos(s.heading);
    this.gBefore = this.h;
    this.gT0 = this.T;
    const q = this.gripIn;
    // (Braking, the thrust is asked for and then put back as it was: only what the ground's push is a share of.)
    q.throttle = brake ? 1 : th;
    if (brake) this.startBoost = 1;
    q.boost = !!drive && drive.boost && th > 0;
    q.pitch = drive && typeof drive.pitch === 'number' ? drive.pitch : 0;
    this.sDt = GRIP_DT;
  }

  /** A slide cools the engines, and a hop asked for is made. */
  private gripHop(drive: DriveInput | null): void {
    const dt = GRIP_DT;
    const g = this.grip;
    const r = g.ride;
    if (drive?.slide && Math.abs(g.slip) > 0.2 && !this.boosting && !this.locked) this.heat = Math.min(100, this.heat + (200 / this.handling.coolSeconds) * dt);
    if (this.hopFor > 0 && this.hopWait <= 0 && !r.air) {
      r.vy = Math.max(r.vy, 0) + HOP.up;
      r.air = true;
      this.hopWait = HOP.wait;
      this.hopFor = 0;
    }
    this.hopFor = Math.max(0, this.hopFor - dt);
    this.hopWait = Math.max(0, this.hopWait - dt);
  }

  /** Then what the throttle, the brake and the ground make of them, into `drive.speed`. */
  private gripSpeed(drive: DriveInput | null): void {
    const dt = GRIP_DT;
    const g = this.grip;
    const r = g.ride;
    const h = this.handling;
    const tune = RACE_TUNE;
    const th = drive ? drive.throttle : -1;
    const brake = th < 0;
    this.slopeTheta = Math.atan(r.slope);
    const c = speedOf(this.T, h.V, thrustA(h.t75));
    this.p = ease(this.p, c > 0 ? slopePush(this.slopeTheta, c, r.air, tune) : 0, tune.slopeEase, dt);
    let curve = Math.max(-h.cap, Math.min(h.cap, c + boostOf(this.B, h.BT, tune.boostHalf) + this.p + this.over));
    if (this.T >= 0 && curve < 0) curve = 0;
    g.curve = curve;
    g.drive.speed = this.gBefore;
    if (th > 0) {
      g.drag = climbDrag(r) * dt;
      pushed(g, g.rub.since < 0.05);
    } else {
      this.T = this.gT0;
      unpushed(g, h, brake, !drive, dt);
    }
    this.sTh = th;
    this.sBraking = brake && g.drive.speed > 0.6;
  }

  /** The steering: the keys, or the way the view points, with what a hurt engine and a pod close by put on it. */
  private gripSteer(drive: DriveInput | null): void {
    const g = this.grip;
    const r = g.ride;
    const tune = RACE_TUNE;
    // (As the other handling has it: the turn goes by the square of the stick, and a heading steered for is held off by `aimLock`.)
    const aside = (this.travels ? 0 : this.engines.pull) + this.nudged;
    const i = g.steerIn;
    const keys = drive ? drive.steer : 0;
    const given = drive !== null && drive.heading !== undefined && drive.heading !== null;
    i.toward = keys === 0 && given ? drive.heading! - aside * tune.aimLock : NAN;
    i.keys = keys === 0 && given ? 0 : Math.max(-1, Math.min(1, keys + aside * Math.abs(aside)));
    i.wheel = 0;
    i.brake = this.sBraking && !r.air;
    i.slide = !!drive && drive.slide === true && !this.hops;
    i.air = r.air;
  }
  /** The nose turned (`stepDriveOf`), and the speed it left shared out. */
  private gripSteered(): void {
    const g = this.grip;
    const s = g.drive;
    this.heading = s.heading;
    if (this.sTh <= 0 || Math.abs(s.speed - g.curve) > 1e-6) this.gripShareOut();
    else this.h = s.speed;
  }

  /** The move, and the ground. */
  private gripMove(drive: DriveInput | null): void {
    const dt = GRIP_DT;
    const g = this.grip;
    const s = g.drive;
    const r = g.ride;
    const flat = onSlope(r);
    g.x += s.ux * this.h * flat * dt;
    g.z += s.uz * this.h * flat * dt;
    this.gVy0 = r.vy;
    const e = g.rideIn;
    e.x = g.x;
    e.z = g.z;
    e.heading = s.heading;
    e.ux = s.ux;
    e.uz = s.uz;
    e.speed = this.h * flat;
    e.flare = r.air && drive && this.sTh < 0 ? 1 : 0;
  }

  /** What the rider's view and the hull's look feel of the step. */
  private gripFeel(): void {
    const g = this.grip;
    const s = g.drive;
    g.slip = wrap(s.heading - Math.atan2(s.ux, s.uz));
    g.jolt = (g.ride.vy - this.gVy0) / GRIP_DT;
    g.long = (this.h - this.gWas) / GRIP_DT;
    feelStep(g, GRIP_DT);
  }

  /** Whether the pieces are stepped this frame. Just switched on, they hang in their places. */
  private piecesSwitch(): void {
    const s = this.pieces;
    const on = s !== null && RACE_TUNE.pieces === 'on';
    if (on && !this.piecesOn) s.still();
    this.piecesOn = on;
  }
  /** What the pieces' own step at the end of one of the hull's is told: where it stands and how it goes. Nothing of them is told back. */
  private piecesTold(v: Vehicle, s: PodPieces, ridden: boolean): void {
    const g = this.grip;
    const r = g.ride;
    const h = this.handling;
    const i = s.in;
    i.ridden = ridden;
    i.ax = g.drive.turning * this.h + this.gShoved;
    i.ay = g.jolt;
    i.power = Math.max(0, Math.min(1, this.sTh)) * (this.boosting ? 1.5 : 0.35 + 0.65 * Math.max(0, Math.min(1, this.h / Math.max(1, h.V))));
    const lean = this.lean;
    const bank = g.drive.bank + g.tilt;
    const roll = r.roll + bank + (lean * h.leanMax * D2R - bank) * Math.abs(lean);
    const q = this.lifted;
    q.roll = roll;
    q.ride = h.ride;
    boxLift(v.spec.bounds, q);
    i.az = g.gain;
    i.turn = -g.drive.bank / Math.max(0.01, g.chassis.bank);
    i.fast = Math.abs(this.h) / Math.max(1, h.V);
    i.speed = this.h;
    i.x = g.x;
    i.z = g.z;
    i.y = r.low + q.out - v.spec.bounds.min[1] + g.bob;
    i.pitch = r.pitch + g.nod;
    i.roll = roll;
    i.heading = g.drive.heading;
    i.bank = roll - r.roll;
    i.plane = r.low - h.ride;
    i.slopeZ = Math.tan(r.pitch);
    i.slopeX = Math.tan(r.roll);
    i.aloft = (r.low - r.under - 2) / 2;
    i.box = q.out;
    i.near = r.near;
    i.nears = r.nears;
  }
  /** The ground under the pieces, where they ask for it, as the cushion is handed it. */
  private piecesGround(s: PodPieces): void {
    const q = this.gAsk;
    const spots = s.spots;
    for (let k = 0; k < spots.length; k += SPOT) {
      q.x = spots[k];
      q.z = spots[k + 1];
      this.gripRead();
      spots[k + 2] = q.y;
    }
    s.settle();
  }

  /**
   * The ground at a point (`gAsk`), as the cushion is handed it: under and beside the hull the vehicle's own reader, further on only
   * what the world already holds (its far lattice past the built blocks); the water, the drawn deck and a still floor over it
   * where they stand higher; and past a race wall ahead, the ground at the wall's foot.
   */
  private gripRead(): void {
    const g = this.grip;
    const q = this.gAsk;
    const at = this.gPlace;
    let x = q.x;
    let z = q.z;
    const d = (x - this.gX) * this.gUx + (z - this.gZ) * this.gUz;
    if (d > this.gClip) {
      x -= this.gUx * (d - this.gClip);
      z -= this.gUz * (d - this.gClip);
    }
    const dx = x - g.x;
    const dz = z - g.z;
    at.x = x;
    at.z = z;
    this.gripGround(dx * dx + dz * dz < 400);
    let h = at.y;
    if (this.track.on && COURSE_TUNE.deck === 'drawn') {
      this.qx = x;
      this.qz = z;
      this.footDeck();
      if (!(this.qd <= h)) h = this.qd;
    }
    if (this.stepWater) {
      this.gripWater();
      if (!(at.y <= h)) h = at.y;
    }
    if (this.gFloors) {
      this.gD = d;
      this.gripFloorAt();
      const f = this.gFloorY;
      if (!(f <= h)) h = f;
    }
    q.y = Number.isFinite(h) ? h : this.gLast;
  }

  /** The place asked of the world (`gripGround`, `gripWater`), and what it answers. */
  private readonly gPlace = new KeptGround();
  /** The ground alone at `gPlace`: in a room, and `by` the hull where the world has no block of it, the vehicle's own reader's. */
  private gripGround(by: boolean): void {
    const at = this.gPlace;
    const r = this.deps.ground;
    const room = this.stepVehicle !== null && this.stepVehicle.inRoom;
    let asked = false;
    if (r && !room) {
      if (r.nearInto && r.nearInto(at)) {
        asked = true;
        if (at.y === at.y) return;
      }
      if (!by) {
        const n = asked ? null : r.near(at.x, at.z);
        if (n !== null) at.y = n;
        else {
          this.qx = at.x;
          this.qz = at.z;
          this.gripFar();
          at.y = this.gFarY;
        }
        return;
      }
    }
    at.y = this.stepGround ? this.stepGround(at.x, at.z) : NAN;
  }
  /** The water's surface there. */
  private gripWater(): void {
    const at = this.gPlace;
    const r = this.deps.ground;
    const room = this.stepVehicle !== null && this.stepVehicle.inRoom;
    if (r && !room && r.waterInto && r.waterInto(at)) return;
    at.y = this.stepWater!(at.x, at.z);
  }

  /** The far lattice at `qx`, `qz`, between its four corners, into `gFarY`; NaN where it holds none of them. */
  private gripFar(): void {
    const r = this.deps.ground!;
    const step = r.farStep;
    this.gFarY = Number.NaN;
    if (!(step > 0)) return;
    const a = (this.qx - r.farX()) / step;
    const b = (this.qz - r.farZ()) / step;
    const i = Math.floor(a);
    const j = Math.floor(b);
    const g = this.gFour;
    const at = this.gCorner;
    for (let k = 0; k < 4; k++) {
      at.x = i + (k & 1);
      at.z = j + (k >> 1);
      if (!r.farInto || !r.farInto(at)) {
        const far = r.far(i + (k & 1), j + (k >> 1));
        at.y = Number.NaN;
        if (far !== null) at.y = far;
      }
      if (at.y !== at.y) return;
      g[k] = at.y;
    }
    const s = a - i, t = b - j;
    this.gFarY = (g[0] * (1 - s) + g[1] * s) * (1 - t) + (g[2] * (1 - s) + g[3] * s) * t;
  }
  private readonly gFour = new Float64Array(4);
  private readonly gCorner = new KeptGround();

  /**
   * The still floors over the ground along the way it goes (a deck, a road's slab, a landing pad, a roof it has come down
   * on): a ray down at its tail, its middle, its nose and three places ahead. None ahead is taken from high over the hull, so
   * a trunk, a beam or an arch it passes under is never a floor.
   */
  private gripFloors(v: Vehicle): void {
    const ph = this.stepPhysics;
    this.gFloors = false;
    if (!ph || ph.steps <= 0 || v.inRoom) return;
    const g = this.grip;
    const L = g.cushion.length / 2;
    const low = g.ride.low;
    for (let k = 0; k < 6; k++) {
      const d = k < 3 ? (k - 1) * L * 0.9 : L + Math.max((k - 2) * 2, this.pSpeed * (k === 3 ? 0.12 : k === 4 ? 0.3 : 0.6));
      this.gFloorAt[k] = d;
      this.gFloor[k] = -Infinity;
      if (d > RACE_TUNE.rayReach || d > this.gClip) continue;
      const x = this.gX + this.gUx * d;
      const z = this.gZ + this.gUz * d;
      this.gAsk.x = x;
      this.gAsk.z = z;
      this.gripRead();
      const ground = this.gAsk.y;
      const over = k < 3 ? 0.9 : 1.2 + Math.min(d * 0.25, 4);
      const from = Math.max(low, ground) + over;
      const hit = ph.topSurface(x, z, from, from - ground, FLOOR_ALL, stillOnly);
      // (From inside a rock the ray stops where it starts: a wall, which the feelers find.)
      if (hit === null || hit > from - 0.05 || !(hit > ground + 0.02)) continue;
      this.gFloor[k] = hit;
    }
    for (let k = 0; k < 6; k++) if (this.gFloor[k] > -Infinity) this.gFloors = true;
  }
  /** The floor at a distance along the way (`gD`), between the places asked, into `gFloorY`; -Infinity where there is none. */
  private gripFloorAt(): void {
    const d = this.gD;
    const at = this.gFloorAt;
    const f = this.gFloor;
    if (d <= at[0] || d >= at[5]) {
      this.gFloorY = d <= at[0] ? f[0] : f[5];
      return;
    }
    let k = 0;
    while (d > at[k + 1]) k++;
    const a = f[k], b = f[k + 1];
    const t = (d - at[k]) / Math.max(1e-6, at[k + 1] - at[k]);
    this.gFloorY = a > -Infinity && b > -Infinity && Math.abs(b - a) < at[k + 1] - at[k] ? a + (b - a) * t : t < 0.5 ? a : b;
  }

  /** The groups the hull meets what stands still by: its race box's own. */
  private gripGroups(v: Vehicle): number {
    return v.raceBoxCollider ? v.raceBoxCollider.collisionGroups() : groups(Group.all, Group.all & ~Group.terrain);
  }

  /** Whether anything stands still within reach of the race box this plan: with nothing near, no feeler is asked. */
  private gripStonesNear(v: Vehicle): boolean {
    const ph = this.stepPhysics;
    if (!ph || ph.steps <= 0) return false;
    const g = this.grip;
    const box = v.spec.raceBox;
    const hh = box ? box[1] / 2 : 1;
    const reach = g.hull.feel + this.pTravel + 0.5;
    const shape = (this.gBox ??= new RAPIER.Cuboid(1, 1, 1));
    shape.halfExtents.x = (box ? box[0] / 2 : g.hull.half) + reach;
    shape.halfExtents.y = Math.max(0.2, hh - 0.1);
    shape.halfExtents.z = (box ? box[2] / 2 : g.hull.length / 2) + reach;
    tmpV.set(g.x, g.ride.low + hh + 0.1, g.z);
    euler.set(0, this.heading, 0, 'YXZ');
    return ph.world.intersectionWithShape(tmpV, quat.setFromEuler(euler), shape, undefined, this.gripGroups(v), undefined, v.body, stillOnly) !== null;
  }

  /** The rocks, houses and posts about the race box, from each of its feelers, added to the walls the cushion found in the ground. */
  private gripStones(v: Vehicle): void {
    const ph = this.stepPhysics;
    const f = this.gripFeelers;
    if (!ph || !f) return;
    const g = this.grip;
    const box = v.spec.raceBox;
    const nx = Math.sin(this.heading);
    const nz = Math.cos(this.heading);
    const lx = nz;
    const lz = -nx;
    const ray = this.gRay;
    const filter = this.gripGroups(v);
    const inset = (box ? box[0] / 2 : g.hull.half) * 0.95;
    const far = inset + g.hull.feel + GRIP_TUNE.skin;
    ray.origin.y = g.ride.low + Math.min(1, (box ? box[1] : 1.2) * 0.45);
    let nose = -1;
    for (let k = 0; k < f.length; k += 4) {
      if (f[k + 3] > 0 && nose < 0) nose = g.ride.nears;
      if (f[k + 3] < 0) {
        if (nose >= 0) thinNose(g.ride, nose, g.kind === 'pod' ? 2 : 1);
        nose = -1;
        // The tail's only where it may back into something.
        if (this.h > 3) break;
      }
      const ox = lx * f[k + 2] + nx * f[k + 3];
      const oz = lz * f[k + 2] + nz * f[k + 3];
      ray.origin.x = g.x + lx * f[k] + nx * f[k + 1] - ox * inset;
      ray.origin.z = g.z + lz * f[k] + nz * f[k + 1] - oz * inset;
      ray.dir.x = ox;
      ray.dir.z = oz;
      const hit = ph.world.castRayAndGetNormal(ray, far, true, undefined, filter, undefined, v.body, stillOnly);
      if (!hit || hit.timeOfImpact <= 0) continue;
      const n = hit.normal;
      // (Its length over the ground, and the race wall's below, as `Math.hypot` reckons it to the last bit: that hands back a number made.)
      const most = Math.max(Math.abs(n.x), Math.abs(n.z));
      const nu = n.x / most;
      const nv = n.z / most;
      const flat = most > 0 ? Math.sqrt(nu * nu + nv * nv) * most : 0;
      // A ramp it can climb is a floor (`gripFloors`), and an overhang is none of its business.
      if (flat < 0.85) continue;
      let wx = n.x / flat;
      let wz = n.z / flat;
      let square = -(wx * ox + wz * oz);
      if (square < 0) {
        wx = -wx;
        wz = -wz;
        square = -square;
      }
      if (square < 0.15) continue;
      const m = g.found;
      m.gap = (hit.timeOfImpact - inset) * square;
      m.ox = wx;
      m.oz = wz;
      m.left = f[k];
      m.forward = f[k + 1];
      addNear(g);
    }
  }

  /** The race walls gathered round the hull, and how far along its way the first stands. */
  private gripWallsAhead(v: Vehicle, ws: RaceWallSet): void {
    const b = v.spec.bounds;
    const g = this.grip;
    ws.nearX = g.x;
    ws.nearZ = g.z;
    ws.nearR = this.pTravel + this.pL + Math.abs(b.max[0] - b.min[0]) + 2 + g.hull.feel;
    ws.near();
    const q = this.wr;
    q.ox = g.x;
    q.oz = g.z;
    q.dx = this.pUx;
    q.dz = this.pUz;
    q.most = this.pL + this.pSpeed + 20;
    q.lo = g.ride.low;
    q.hi = q.lo + Math.abs(b.max[1] - b.min[1]);
    ws.clipAhead(q);
    this.gClip = q.d - WALL_GAP;
  }
  /** The race walls beside and ahead, from each of the race box's feelers: two rays a hand apart, for the way the wall runs. */
  private gripWallsNear(v: Vehicle, ws: RaceWallSet): void {
    const f = this.gripFeelers;
    if (!f) return;
    const g = this.grip;
    const box = v.spec.raceBox;
    const b = v.spec.bounds;
    const nx = Math.sin(this.heading);
    const nz = Math.cos(this.heading);
    const lx = nz;
    const lz = -nx;
    const q = this.wr;
    const inset = (box ? box[0] / 2 : g.hull.half) * 0.95;
    q.most = inset + g.hull.feel + GRIP_TUNE.skin;
    q.lo = g.ride.low;
    q.hi = q.lo + Math.abs(b.max[1] - b.min[1]);
    let nose = -1;
    for (let k = 0; k < f.length; k += 4) {
      if (f[k + 3] > 0 && nose < 0) nose = g.ride.nears;
      if (f[k + 3] < 0) {
        if (nose >= 0) thinNose(g.ride, nose, g.kind === 'pod' ? 2 : 1);
        nose = -1;
        if (this.h > 3) break;
      }
      const ox = lx * f[k + 2] + nx * f[k + 3];
      const oz = lz * f[k + 2] + nz * f[k + 3];
      const px = g.x + lx * f[k] + nx * f[k + 1] - ox * inset;
      const pz = g.z + lz * f[k] + nz * f[k + 1] - oz * inset;
      q.ox = px;
      q.oz = pz;
      q.dx = ox;
      q.dz = oz;
      ws.clipAhead(q);
      const d = q.d;
      if (d === Infinity) continue;
      q.ox = px - oz * 0.3;
      q.oz = pz + ox * 0.3;
      ws.clipAhead(q);
      // Along the wall, from the one place met to the other: its way out is square to that.
      const ax = q.d === Infinity ? -oz : -oz * 0.3 + ox * (q.d - d);
      const az = q.d === Infinity ? ox : ox * 0.3 + oz * (q.d - d);
      const most = Math.max(Math.abs(ax), Math.abs(az));
      const au = ax / most;
      const av = az / most;
      const l = Math.sqrt(au * au + av * av) * most;
      let wx = az / l;
      let wz = -ax / l;
      let square = -(wx * ox + wz * oz);
      if (square < 0) {
        wx = -wx;
        wz = -wz;
        square = -square;
      }
      if (square < 0.15) continue;
      const m = g.found;
      m.gap = (d - inset) * square;
      m.ox = wx;
      m.oz = wz;
      m.left = f[k];
      m.forward = f[k + 1];
      addNear(g);
    }
  }
  /**
   * However the feelers held it, no plan carries the hull through a race wall (`crossBox`): a turn that would is not taken,
   * and a move that would is cut short of it. True when the hull was wrecked.
   */
  private gripWallsHeld(v: Vehicle, ws: RaceWallSet): boolean {
    const g = this.grip;
    const head0 = this.gHead0;
    const s = g.drive;
    const q = this.wq;
    this.boxInto(q, v);
    q.ax = v.pos.x;
    q.az = v.pos.z;
    q.bx = g.x;
    q.bz = g.z;
    q.lowA = this.pLow0;
    q.lowB = g.ride.low;
    q.s = Math.sin(head0);
    q.c = Math.cos(head0);
    q.s2 = Math.sin(s.heading);
    q.c2 = Math.cos(s.heading);
    if (!ws.crossBox(q)) return false;
    s.heading = head0;
    s.w = 0;
    this.heading = head0;
    q.s2 = q.s;
    q.c2 = q.c;
    if (!ws.crossBox(q)) return false;
    const mx = q.bx - q.ax;
    const mz = q.bz - q.az;
    const most = Math.max(Math.abs(mx), Math.abs(mz));
    const mu = mx / most;
    const mv = mz / most;
    const len = most > 0 ? Math.sqrt(mu * mu + mv * mv) * most : 0;
    const k = len > 0 ? Math.max(0, q.t - WALL_GAP / len) : 0;
    g.x = q.ax + mx * k;
    g.z = q.az + mz * k;
    const into = (s.ux * q.gx + s.uz * q.gz) * this.h;
    if (!(into > 0.5)) return false;
    this.lastWallIdx = q.wall;
    this.lastWallLoss = into;
    this.lastWallAt = this.steps;
    this.lastWallX = g.x;
    this.lastWallZ = g.z;
    const m = g.hit;
    m.lost = into;
    m.went = Math.abs(this.h);
    m.nx = q.gx;
    m.nz = q.gz;
    struckCost(g, true);
    this.lastWallKind = m.cost >= 1 ? 'crash' : m.cost > 0 ? 'scrape' : 'touch';
    this.metBy(v);
    this.gripSlow();
    return this.gripCharge(v, m.cost >= 1, 'wall');
  }

  /** How the hull is turned, and how high its body stands over the cushion's height so turned (`gLiftY`). */
  private gripPose(v: Vehicle, drive: DriveInput | null): void {
    const g = this.grip;
    const s = g.drive;
    const r = g.ride;
    const h = this.handling;
    this.pitch = (r.pitch + g.nod) / D2R;
    this.groundRoll = r.roll / D2R;
    this.bank = (s.bank + g.tilt) / D2R;
    const leanWant = drive && Math.abs(this.h) >= h.leanFrom && this.engines.repairing < 0 ? Math.max(-1, Math.min(1, drive.lean === undefined ? 0 : drive.lean)) : 0;
    this.lean = ease(this.lean, leanWant, RACE_TUNE.leanEase, this.sFrame);
    this.poseTurn();
    this.gLiftY = this.sEz;
    this.gripLift(v);
  }

  /** The body asked to be where the plan ended, turned as the hull now is, and what the rest of the game reads of it. */
  private gripCommand(v: Vehicle): void {
    const g = this.grip;
    const s = g.drive;
    const r = g.ride;
    const h = this.handling;
    const body = v.body;
    const y = r.low + this.gLiftY;
    this.low = y + this.pose.low;
    if (this.pN > 0) {
      const t = 1 / this.pT;
      let vx = (g.x - v.pos.x) * t;
      let vy = (y - v.pos.y) * t;
      let vz = (g.z - v.pos.z) * t;
      const k = vx * vx + vy * vy + vz * vz > BODY_SPEED_CAP * BODY_SPEED_CAP ? BODY_SPEED_CAP / Math.hypot(vx, vy, vz) : 1;
      vx *= k;
      vy *= k;
      vz *= k;
      const cmd = this.cmd;
      cmd.x = vx;
      cmd.y = vy;
      cmd.z = vz;
      g.toX = v.pos.x + vx * this.pT;
      g.toY = v.pos.y + vy * this.pT;
      g.toZ = v.pos.z + vz * this.pT;
      g.asked = true;
      this.cmdValid = true;
    }
    body.setRotation(quat, true);
    body.setAngvel(ZERO, true);
    body.setLinvel(this.cmdValid ? this.cmd : ZERO, true);

    this.u.x = s.ux;
    this.u.z = s.uz;
    this.w = s.w / D2R;
    this.stick = s.stick;
    this.vy = r.vy;
    this.airborne = r.air;
    this.onBand = !r.air;
    this.under = r.under;
    this.line = r.under;
    this.overLine = r.low - r.under - h.ride;
    this.gripWet(v);
    this.gripTell(v);
  }
  /** Whether it stands over water, and how high that is. */
  private gripWet(v: Vehicle): void {
    const at = this.gPlace;
    at.x = v.pos.x;
    at.z = v.pos.z;
    this.sWetTop = -INF;
    if (this.stepWater) {
      this.gripWater();
      this.sWetTop = at.y;
    }
    at.y = -INF;
    if (this.stepGround) this.gripGround(true);
    this.sOverWater = this.sWetTop > at.y + 0.05;
  }
  /** What the game reads off the hull itself: its speed, its meters, what it stands on. */
  private gripTell(v: Vehicle): void {
    const h = this.handling;
    v.speed = this.h;
    v.steer = this.stick;
    v.boosting = this.boosting;
    // (Getting about, it is a bike's own meter: full when the boost is ready.)
    v.meter = this.travels ? this.heat / 100 : 1 - this.heat / 100;
    v.overheated = this.locked && !this.travels ? Math.max(0.01, ((RACE_TUNE.readyAt - this.heat) / 100) * h.coolSeconds) : 0;
    v.groundedPoints = this.onBand ? 4 : 0;
    v.onWater = this.sOverWater && !this.airborne;
    v.upsideDown = false;
    v.flipped = false;
    v.lean = Math.abs(this.sRoll) * D2R;
  }

  /** The height, planned over the travel the coming fixed steps make (`pN`), and the plan's start kept. True when the hull was wrecked. */
  private planPart(v: Vehicle): boolean {
    this.planned = this.pN;
    this.wallSlide = false;
    if (this.pN > 0 && this.plan(v)) return true;
    this.planFrom.x = v.pos.x;
    this.planFrom.z = v.pos.z;
    this.planFromValid = true;
    return false;
  }

  /** The odometer, from where the body really went since the last plan began: a body put somewhere else (a teleport, a respawn) starts the bridge and the marks afresh. */
  private odometer(v: Vehicle): void {
    if (!this.planFromValid) return;
    const dx = v.pos.x - this.planFrom.x;
    const dz = v.pos.z - this.planFrom.z;
    const moved = Math.sqrt(dx * dx + dz * dz);
    if (moved > this.planTravel * 3 + 10) this.restartMarks(v);
    else if (moved > 0) {
      this.odo += moved;
      this.freezeBridge();
    }
  }

  /** The hit test: what the last command lost to a contact; a scrape's hold keeps it from reading the same wall again. True when the hull was wrecked. */
  private hitTest(v: Vehicle): boolean {
    const dt = this.sDt;
    if (this.cmdValid && this.hold <= 0) {
      const lv = this.lvNow;
      const verdict = hitVerdictOf(this.cmd, lv, this.verdictNumbers());
      if (verdict !== HIT_NONE) {
        tmpV.set(this.cmd.x - lv.x, this.cmd.y - lv.y, this.cmd.z - lv.z);
        const impact = tmpV.length();
        const drop = this.cmd.length() - len3(lv.x, lv.y, lv.z);
        this.lossX = tmpV.x;
        this.lossZ = tmpV.z;
        if (this.score(v, verdict, impact, drop, 'contact')) return true;
        // A scrape: the velocity taken from what the step left, the command held off the wall for a moment.
        this.holdNormal.copy(tmpV).normalize();
        this.hold = RACE_TUNE.scrapeHold;
        const hs = Math.sqrt(lv.x * lv.x + lv.z * lv.z);
        const nx = Math.sin(this.heading);
        const nz = Math.cos(this.heading);
        if (hs > 0.5 && lv.x * nx + lv.z * nz > 0) {
          this.u.x = lv.x / hs;
          this.u.z = lv.z / hs;
          this.share(hs);
        } else this.share(0);
        this.vy = lv.y;
      }
    }
    this.cmdValid = false;
    this.cut = Math.max(0, this.cut - dt);
    this.kick = Math.max(0, this.kick - dt);
    this.hold = Math.max(0, this.hold - dt);
    return false;
  }

  /**
   * The engines' step (`drivetrain.ts`): the repair key, the fires, the pull, the top's share and whether the boost may
   * run. A share that moved (a part out, an engine out, a repair begun or ended) lowers or raises the top the curve
   * runs to, and the speed the hull has is shared out again under it, so what the lowered top cannot hold eases down
   * at the brake as `over` and nothing in the command jumps (a jump would be read as a hit).
   */
  private engineStep(v: Vehicle, drive: DriveInput | null): void {
    const e = this.engines;
    if (this.travels) {
      // Getting about, the engines are whole: nothing breaks them, burns or mends, and what a race did to them waits for the next.
      if (this.topNow !== 1) {
        this.topNow = 1;
        this.handling.V = this.vFull;
        this.share(this.h);
        this.writeSpec(v);
      }
      return;
    }
    e.dt = this.sDt;
    e.wantRepair = !!drive && drive.repair === true;
    e.rate = this.handling.repairRate;
    stepEngines(e, ENGINE_TUNE);
    if (e.top !== this.topNow) {
      this.topNow = e.top;
      this.handling.V = this.vFull * e.top;
      this.share(this.h);
      this.writeSpec(v);
    }
  }

  /**
   * The speed's parts: the thrust on the curve, the boost and the engines' heat, what the curve cannot hold, the
   * slope's push; the speed held under the ceiling. In three parts, each small enough that the compiler builds its
   * every call into it.
   */
  private speedStep(v: Vehicle, drive: DriveInput | null): void {
    this.thrustStep(drive);
    this.boostStep(drive);
    this.pushStep(v);
  }

  /** The thrust on the curve: climbing with the throttle, coasting off it, the air brake, reversing at a crawl. */
  private thrustStep(drive: DriveInput | null): void {
    const h = this.handling;
    const tune = RACE_TUNE;
    const dt = this.sDt;
    const A = thrustA(h.t75);
    const tCap = thrustCapOf(A, tune.thrustCap);
    const th = drive ? drive.throttle : 0;
    const trim = drive && tune.pitchFrom === 'view' && typeof drive.pitch === 'number' ? Math.max(-1, Math.min(1, drive.pitch)) : 0;
    this.sTh = th;
    this.sTrim = trim;
    // A run's start boost ends the step the throttle is let go or the speed passes its share of the plain top.
    if (this.startBoost > 1 && (th <= 0 || this.h >= this.startCap * Math.min(h.cap, tune.thrustCap * h.V))) this.startBoost = 1;
    let braking = false;
    if (!drive) {
      // Nobody drives it: it brakes, so nothing coasts kilometres with nobody on it.
      this.T *= Math.exp(-dt / Math.max(1e-3, tune.idleBrake));
    } else if (this.cut > 0 || th === 0) {
      this.T *= Math.exp(-dt / Math.max(1e-3, h.coast));
    } else if (th > 0) {
      const rate = (this.boosting ? tune.boostRate : 1) * this.startBoost * (trim ? 1 + (tune.trimThrottle - 1) * -trim : 1);
      this.T = Math.min(tCap, this.T + th * rate * dt);
    } else if (this.h > tune.reverseBelow) {
      braking = true;
      this.T *= Math.exp(-dt / Math.max(1e-3, h.brake));
    } else {
      // The most reverse thrust, worked out only here where it is used: worked out every step it was a number made a
      // step once the curve's inverse had been asked for forward speeds as well (a speed shared out at a lowered top).
      this.T = Math.max(thrustFor(-h.reverseTop, h.V, A), this.T + th * dt);
    }
    if (this.T > tCap) this.T = tCap;
    this.sBraking = braking;
  }

  /** The boost: charged at speed with Shift and W, engaged once full, ended by letting go, the brake, a scrape or the heat; and what the curve cannot hold, easing down. */
  private boostStep(drive: DriveInput | null): void {
    const h = this.handling;
    const tune = RACE_TUNE;
    const dt = this.sDt;
    const th = this.sTh;
    const now = Math.abs(this.h);
    // A part out or burning, or a repair under way, refuses it (`boostOk`).
    const wantBoost = !!drive && drive.boost && th > 0 && this.cut <= 0 && !this.locked && !this.sBraking && (this.engines.boostOk || this.travels);
    if (this.boosting && !wantBoost) {
      this.boosting = false;
      this.charge = 0;
    }
    if (!this.boosting) {
      if (wantBoost && now >= tune.boostGate * h.V) {
        this.charge = Math.min(1, this.charge + dt / Math.max(1e-3, h.chargeTime));
        if (this.charge >= 1) this.boosting = true;
      } else this.charge = 0;
    }
    if (this.boosting) {
      this.B += dt;
      this.heat -= (100 / Math.max(1e-3, h.boostSeconds)) * dt;
    } else {
      this.B *= Math.exp(-dt / Math.max(1e-3, tune.boostDecay));
      this.heat = Math.min(100, this.heat + (100 / Math.max(1e-3, h.coolSeconds)) * dt);
    }
    // Over a flow the engines lose their coolness whatever the throttle does: only over one, the liquid standing over the
    // ground under the hull (`sOverWater`, the last step's) and the hull's lowest point within the reach the world's own
    // burn gives a ride over a flow (`LAVA_HARM.rideReach`), and only then is the column asked whether its liquid is a
    // flow. Asked of the column alone, every racing hull on the lava world overheated: its whole sea is a flow, under
    // dry ground as much as anywhere, so the column answered yes everywhere.
    const lava = this.stepLava;
    const sv = this.stepVehicle;
    if (lava && sv && !this.travels && this.sOverWater && this.low - this.sWetTop <= LAVA_HARM.rideReach && lava(sv.pos.x, sv.pos.z)) this.heat -= ENGINE_TUNE.lavaHeat * dt;
    if (this.heat <= 0) {
      this.heat = 0;
      if (!this.locked) {
        // Overheated: the boost refused until the engines are back to `readyAt`, and one part caught fire.
        this.boosting = false;
        this.locked = true;
        this.charge = 0;
        if (!this.travels) {
          this.note = 'engines overheated';
          overheat(this.engines, this.rng);
        }
      }
    }
    if (this.locked && this.heat >= tune.readyAt) this.locked = false;
    this.over *= Math.exp(-dt / Math.max(1e-3, h.brake));
  }

  /** The slope's push, along the travel over a fixed length centred on the hull, eased in and out; then the speed, the four parts summed under the ceiling. */
  private pushStep(v: Vehicle): void {
    const h = this.handling;
    const tune = RACE_TUNE;
    const dt = this.sDt;
    const c = speedOf(this.T, h.V, thrustA(h.t75));
    const half = h.slopeLen / 2;
    this.qx = v.pos.x + this.u.x * half;
    this.qz = v.pos.z + this.u.z * half;
    this.footAt();
    const gF = this.qg;
    this.qx = v.pos.x - this.u.x * half;
    this.qz = v.pos.z - this.u.z * half;
    this.footAt();
    const gB = this.qg;
    this.slopeTheta = Number.isFinite(gF) && Number.isFinite(gB) ? Math.atan((gF - gB) / Math.max(1e-3, h.slopeLen)) : 0;
    const pushWant = c > 0 ? slopePush(this.slopeTheta, c, !this.onBand, tune) : 0;
    this.p = ease(this.p, pushWant, tune.slopeEase, dt);

    let speed = c + boostOf(this.B, h.BT, tune.boostHalf) + this.p + this.over;
    if (speed > h.cap) speed = h.cap;
    if (speed < -h.cap) speed = -h.cap;
    // A forward thrust never reverses for a strong climb.
    if (this.T >= 0 && speed < 0) speed = 0;
    this.h = speed;
  }

  /** The stick (the keys while held, else toward the heading asked for), the yaw rate eased toward what it asks, and the heading. */
  private turnStep(drive: DriveInput | null): void {
    const h = this.handling;
    const tune = RACE_TUNE;
    const dt = this.sDt;
    const trim = this.sTrim;
    this.headBefore = this.heading;
    let s = drive ? drive.steer : 0;
    if (s === 0 && drive && drive.heading !== undefined && drive.heading !== null) s = Math.max(-1, Math.min(1, -wrap(drive.heading - this.heading) / tune.aimLock));
    // Damaged parts pull toward their side, and a side under repair toward itself (`drivetrain.ts`'s `pullOf`).
    const pull = this.engines.pull;
    if (pull !== 0) s = Math.max(-1, Math.min(1, s + pull));
    // Another player's ride drawn near: the turn nudged away from it (a step with none near asks nothing of it).
    if (this.near.n > 0 && tune.nudge === 'on') {
      this.nudgeFrom();
      s = Math.max(-1, Math.min(1, s + this.nudged));
    } else this.nudged = 0;
    this.stick = s;
    const sign = s > 0 ? 1 : s < 0 ? -1 : 0;
    const snap = sign !== 0 && this.lastSign !== 0 && sign !== this.lastSign;
    if (sign !== 0) this.lastSign = sign;
    const authority = Math.min(1, Math.max(0.3, Math.abs(this.h) / Math.max(1e-3, h.turnFullAt)));
    const reversing = this.h < -0.5 ? -1 : 1;
    const turnTrim = trim ? 1 + (tune.trimTurn - 1) * -trim : 1;
    const wantW = yawWanted(s, h.maxTurn, tune.deadBand) * authority * reversing * turnTrim;
    const y = this.yawStep;
    y.w = this.w;
    y.target = wantW;
    y.response = h.turnResponse;
    y.reverse = tune.reverseFactor;
    y.snap = snap;
    y.dt = dt;
    stepYawRateOf(y);
    this.w = y.w;
    // Never past the maximum turn rate, whatever eased into it.
    if (Math.abs(this.w) > h.maxTurn) this.w = Math.sign(this.w) * h.maxTurn;
    this.heading = wrap(this.heading + this.w * D2R * dt);
    this.sNx = Math.sin(this.heading);
    this.sNz = Math.cos(this.heading);
  }

  /** The heading the turn of this step began at (`turnStep`), judged against the walls from there (`turnWalls`). */
  private headBefore = 0.5;
  /** The slide along a wall's own crossing ask (`wallStep`), kept apart from the hit's, whose answer is read after it. */
  private readonly wq2 = wallCross();
  /** The travel a wall turned in this sub-step (`wallStep`), written into `u` after the sub-step's sweep (`subStep`). */
  private wallTurned = false;
  private wallUx = 0.5;
  private wallUz = 0.5;

  /** The race walls this hull meets now: the run's (`walls`), every track's on the world (`racing`), or none. */
  private wallsFor(v: Vehicle): RaceWallSet | null {
    const wm = COURSE_TUNE.walls;
    return wm === 'off' || v.inRoom ? null : wm === 'racing' ? (this.deps.walls?.all ?? null) : this.walls;
  }

  /** The hull's box into a crossing ask: its height and its local box across and along. */
  private boxInto(q: WallCross, v: Vehicle): void {
    const b = v.spec.bounds;
    q.hh = Math.abs(b.max[1] - b.min[1]);
    q.x0 = b.min[0] < b.max[0] ? b.min[0] : b.max[0];
    q.x1 = b.min[0] < b.max[0] ? b.max[0] : b.min[0];
    q.z0 = b.min[2] < b.max[2] ? b.min[2] : b.max[2];
    q.z1 = b.min[2] < b.max[2] ? b.max[2] : b.min[2];
  }

  /**
   * The step's turn judged against the walls this hull meets (the race walls' review): every point of the box from where the
   * turn began to where it ends, about the hull's middle (`crossBox` along each point's chord). A turn that would carry a
   * point across a wall is not taken: the heading is held where it began and the yaw rate let go, so steering into a wall
   * never swings the nose through it, while a turn away from it is free. With no walls it asks nothing.
   */
  private turnWalls(v: Vehicle): void {
    if (this.heading === this.headBefore) return;
    const ws = this.wallsFor(v);
    if (ws === null) return;
    const b = v.spec.bounds;
    ws.nearX = v.pos.x;
    ws.nearZ = v.pos.z;
    ws.nearR = this.lengthOf(v) + Math.abs(b.max[0] - b.min[0]) + 2;
    ws.near();
    if (ws.nearN === 0) return;
    const q = this.wq;
    this.boxInto(q, v);
    q.ax = v.pos.x;
    q.az = v.pos.z;
    q.bx = v.pos.x;
    q.bz = v.pos.z;
    q.lowA = v.pos.y + this.pose.low;
    q.lowB = q.lowA;
    q.s = Math.sin(this.headBefore);
    q.c = Math.cos(this.headBefore);
    q.s2 = this.sNx;
    q.c2 = this.sNz;
    if (!ws.crossBox(q)) return;
    this.heading = this.headBefore;
    this.sNx = q.s;
    this.sNz = q.c;
    this.w = 0;
  }

  /**
   * The nudge away from other players' rides drawn near (the shape of Racer's own pods' nudge away from a near pod,
   * rather than colliding), into `nudged`: each one within `nudgeReach` across the ground pushes the stick away from the
   * side it is on, by `nudgeStick` right beside the hull falling to nothing at the reach. One straight ahead or behind,
   * on no side, pushes nothing. Allocates nothing.
   */
  private nudgeFrom(): void {
    const tune = RACE_TUNE;
    const reach = tune.nudgeReach;
    const near = this.near;
    // The nose and the right (the nose crossed with up: -x at heading nought) as the step began.
    const nx = Math.sin(this.heading);
    const nz = Math.cos(this.heading);
    const rx = -nz;
    const rz = nx;
    let push = 0;
    for (let i = 0; i < near.n; i++) {
      const dx = near.x[i] - this.sPx;
      const dz = near.z[i] - this.sPz;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (!(d < reach) || d < 1e-3) continue;
      const side = dx * rx + dz * rz;
      if (side === 0) continue;
      // A stick above nought turns right: a ride on the right pushes it left.
      push += (side > 0 ? -1 : 1) * (1 - d / reach);
    }
    this.nudged = Math.max(-1, Math.min(1, push)) * tune.nudgeStick;
  }

  /** The travel's lag behind the nose, its multipliers eased in and out. */
  private lagStep(v: Vehicle, drive: DriveInput | null): void {
    const h = this.handling;
    const tune = RACE_TUNE;
    const dt = this.sDt;
    const water = this.stepWater;
    const wetHere = water ? water(v.pos.x, v.pos.z) : -Infinity;
    // Over water: the liquid standing over the ground itself. Never over `footAt`'s ground, which is the higher of the
    // ground and the water (what the hull rides on), so measured against it no column was ever over water.
    const ground = this.stepGround;
    const bed = ground ? ground(v.pos.x, v.pos.z) : -Infinity;
    const overWater = wetHere > bed + 0.05;
    this.sOverWater = overWater;
    this.sWetTop = wetHere;
    let mul = 1;
    if (drive && drive.slide) mul *= tune.slide;
    if (this.sTh <= 0) mul *= tune.offThrottle;
    if (this.airborne) mul *= tune.air;
    if (overWater) mul *= tune.water;
    if (this.kick > 0) mul *= tune.kick;
    this.slideMul = ease(this.slideMul, mul, tune.slideEase, dt);
    const lag = this.lagStepQ;
    lag.nx = this.sNx;
    lag.nz = this.sNz;
    lag.tau = h.tau * this.slideMul;
    lag.dt = dt;
    lagBlendOf(this.u, lag);
  }

  /** The turn the body is written with, from the heading, the pose's pitch, the ground's roll, the bank and the lean. */
  private poseTurn(): void {
    const h = this.handling;
    const ex = -this.pitch * D2R;
    const rollTotal = this.groundRoll + this.bank + (this.lean * h.leanMax - this.bank) * Math.abs(this.lean);
    this.sRoll = rollTotal;
    this.sEx = ex;
    this.sEz = rollTotal * D2R;
    euler.set(ex, this.heading, this.sEz, 'YXZ');
    quat.setFromEuler(euler);
  }

  /**
   * One command: the travel at the speed, the planned vertical speed, the whole held under the body cap with the
   * vertical part kept first, and during a scrape's hold nothing back into the wall; and what the rest of the game reads.
   */
  private command(v: Vehicle): void {
    const h = this.handling;
    const tune = RACE_TUNE;
    const body = v.body;
    let vx = this.h * this.u.x;
    let vz = this.h * this.u.z;
    // A race wall met this plan: the body to the crossing and along the wall for the time left (`wallStep`), once.
    if (this.wallSlide) {
      vx = this.slideX;
      vz = this.slideZ;
      this.wallSlide = false;
    }
    let vy = Math.max(-BODY_SPEED_CAP, Math.min(BODY_SPEED_CAP, this.cmdVy));
    if (this.hold > 0) {
      const into = vx * this.holdNormal.x + vy * this.holdNormal.y + vz * this.holdNormal.z;
      if (into > 0) {
        vx -= into * this.holdNormal.x;
        vy -= into * this.holdNormal.y;
        vz -= into * this.holdNormal.z;
      }
    }
    const room = Math.sqrt(Math.max(0, BODY_SPEED_CAP * BODY_SPEED_CAP - vy * vy));
    const hs = Math.sqrt(vx * vx + vz * vz);
    if (hs > room && hs > 0) {
      vx *= room / hs;
      vz *= room / hs;
    }
    // Handed over through kept objects: the engine copies what it is given, and a literal here would be one a step.
    body.setRotation(quat, true);
    body.setAngvel(ZERO, true);
    this.cmd.set(vx, vy, vz);
    body.setLinvel(this.cmd, true);
    this.cmdValid = true;

    v.speed = this.h;
    v.steer = this.stick;
    v.boosting = this.boosting;
    v.meter = 1 - this.heat / 100;
    v.overheated = this.locked ? Math.max(0.01, ((tune.readyAt - this.heat) / 100) * h.coolSeconds) : 0;
    v.groundedPoints = this.onBand ? 4 : 0;
    v.onWater = this.sOverWater && !this.airborne;
    v.upsideDown = false;
    v.flipped = false;
    v.lean = Math.abs(this.sRoll) * D2R;
    v.group.position.copy(v.pos);
    v.group.quaternion.copy(quat);
  }

  /**
   * The pose's slow parts: the ground's pitch and roll eased (or the air's), the bank toward the yaw rate, the lean
   * toward the keys. In two halves, each small enough that the compiler builds its every call into it.
   */
  private stepPose(v: Vehicle, drive: DriveInput | null): void {
    this.poseGround(v);
    this.poseBank(drive);
  }

  /** The bank toward what the yaw rate asks, the lean toward the keys once the hull is really moving. */
  private poseBank(drive: DriveInput | null): void {
    const h = this.handling;
    const tune = RACE_TUNE;
    const dt = this.sDt;
    this.bank = ease(this.bank, bankTarget(this.w, h.maxTurn, h.bankMax), h.bankEase, dt);
    // Never while a side is being repaired: the pilot's hands are full.
    const leanWant = drive && Math.abs(this.h) >= h.leanFrom && this.engines.repairing < 0 ? Math.max(-1, Math.min(1, drive.lean ?? 0)) : 0;
    this.lean = ease(this.lean, leanWant, tune.leanEase, dt);
  }

  private readonly poseReads = new Float64Array(4);

  /** The ground's pitch and roll under the hull eased, or in the air a level roll and a gently dropping nose. */
  private poseGround(v: Vehicle): void {
    const tune = RACE_TUNE;
    const dt = this.sDt;
    const b = v.spec.bounds;
    if (this.airborne) {
      this.groundRoll = ease(this.groundRoll, 0, tune.airRoll, dt);
      if (this.pitch > tune.airNoseMost) this.pitch = Math.max(tune.airNoseMost, this.pitch - tune.airNose * dt);
    } else {
      const nx = this.sNx;
      const nz = this.sNz;
      const L = Math.max(1.2, Math.abs(b.max[2] - b.min[2]) * 0.6);
      const W = Math.max(0.8, Math.abs(b.max[0] - b.min[0]) * 0.6);
      // The right is the nose crossed with up: -x at heading nought. The four reads (ahead, behind, to the right and
      // to the left) from one call in a loop, which the compiler builds in once.
      const rx = -nz;
      const rz = nx;
      const g4 = this.poseReads;
      // The walls this hull meets stop each read at the last point on its side (the race walls' review): ground past a
      // wall a scraping hull stands against neither rolls nor pitches it, so never lifts it.
      const ws = this.wallsFor(v);
      for (let i = 0; i < 4; i++) {
        const along = i === 0 ? L : i === 1 ? -L : 0;
        const across = i === 2 ? W : i === 3 ? -W : 0;
        if (ws === null) {
          this.qx = v.pos.x + nx * along + rx * across;
          this.qz = v.pos.z + nz * along + rz * across;
        } else {
          // (The read's offset from the middle and its length through fields: nothing crosses the call as a number.)
          this.qx = nx * along + rx * across;
          this.qz = nz * along + rz * across;
          this.qLen = i < 2 ? L : W;
          this.poseReadClipped(v, ws);
        }
        this.footAt();
        g4[i] = this.qg;
      }
      const ahead = g4[0];
      const behind = g4[1];
      const toRight = g4[2];
      const toLeft = g4[3];
      if (Number.isFinite(ahead) && Number.isFinite(behind) && Number.isFinite(toRight) && Number.isFinite(toLeft)) {
        const wantPitch = Math.atan((ahead - behind) / (2 * L)) / D2R;
        const wantRoll = -Math.atan((toRight - toLeft) / (2 * W)) / D2R;
        this.pitch = ease(this.pitch, wantPitch, wantPitch > this.pitch ? tune.pitchUp : tune.pitchDown, dt);
        this.groundRoll = ease(this.groundRoll, wantRoll, tune.roll, dt);
      }
    }
  }

  private qLen = 0.5;
  /**
   * A pose read with walls set: `qx`, `qz` its offset from the hull's middle and `qLen` its length on entry, its place on
   * leaving, moved back to `WALL_GAP` short of the first wall the hull meets along it (`clipAhead`, as the look-ahead's clip).
   */
  private poseReadClipped(v: Vehicle, ws: RaceWallSet): void {
    const len = this.qLen;
    const ox = this.qx;
    const oz = this.qz;
    const q = this.wr;
    q.ox = v.pos.x;
    q.oz = v.pos.z;
    q.dx = ox / len;
    q.dz = oz / len;
    q.most = len;
    q.lo = v.pos.y + this.pose.low;
    const b = v.spec.bounds;
    q.hi = q.lo + Math.abs(b.max[1] - b.min[1]);
    ws.clipAhead(q);
    const k = q.d < len ? (q.d - WALL_GAP > 0 ? q.d - WALL_GAP : 0) / len : 1;
    this.qx = v.pos.x + ox * k;
    this.qz = v.pos.z + oz * k;
  }

  /**
   * The ground the hull's own reader gives at `qx`, `qz`, the flat water over it laid on, into `qg`: what the
   * footprint, the slope and the pose read. −Infinity where there is neither.
   */
  private footAt(): void {
    const x = this.qx;
    const z = this.qz;
    let g = this.stepGround ? this.stepGround(x, z) : -Infinity;
    // With the drawn deck and a tracked pass, its deck where it stands within the band of the hull's own line (the race drawer).
    if (this.track.on && COURSE_TUNE.deck === 'drawn') {
      this.footDeck();
      if (this.qd > g) g = this.qd;
    }
    const w = this.stepWater ? this.stepWater(x, z) : -Infinity;
    const top = g > w ? g : w;
    this.qg = Number.isFinite(top) ? top : -Infinity;
  }
  /** The drawn deck at `qx`, `qz` into `qd` (-Infinity for none or out of the band); left at -Infinity with no course. */
  private qd = -Infinity;
  private footDeck(): void {
    this.qd = -Infinity;
    const rc = this.deps.course;
    const c = rc ? rc.carve : null;
    if (!c) return;
    const at = this.tracker.at;
    at.x = rc!.cx - this.qx;
    at.z = this.qz + rc!.cz;
    this.tracker.deckHere(c, this.track);
    const d = at.out;
    if (d > -Infinity && Math.abs(d - this.track.line) <= COURSE_TUNE.deckBand) this.qd = d;
  }

  /** The ground at a point, read as `footAt` reads it: for the rare callers (a wall's slope, the console) that are not stepped. */
  private footGround(x: number, z: number): number {
    this.qx = x;
    this.qz = z;
    this.footAt();
    return this.qg;
  }

  /** The highest ground under the hull's footprint with its middle at `fx`, `fz`, turned with the heading (its four corners and the middles of its sides), into `fp`. */
  private footprintAt(v: Vehicle): void {
    const b = v.spec.bounds;
    const px = this.fx;
    const pz = this.fz;
    const s = this.sinH;
    const c = this.cosH;
    const x0 = b.min[0] < b.max[0] ? b.min[0] : b.max[0];
    const x1 = b.min[0] < b.max[0] ? b.max[0] : b.min[0];
    const z0 = b.min[2] < b.max[2] ? b.min[2] : b.max[2];
    const z1 = b.min[2] < b.max[2] ? b.max[2] : b.min[2];
    const zm = (z0 + z1) / 2;
    let top = -Infinity;
    for (let i = 0; i < 6; i++) {
      const lx = i & 1 ? x1 : x0;
      const lz = i < 2 ? z0 : i < 4 ? z1 : zm;
      this.qx = px + lx * c + lz * s;
      this.qz = pz - lx * s + lz * c;
      this.footAt();
      if (this.qg > top) top = this.qg;
    }
    this.fp = top;
  }
  /** The heading's sine and cosine as the plan began, for the footprint. */
  private sinH = 0.5;
  private cosH = 0.5;

  /** The middle ray down at `mx`, `mz` from `mFrom` for `mReach`, among what stands still (a deck, a floor, a rock under the hull), into `mOut`; −Infinity with nothing, or before the world has stepped. */
  private middleRayAt(v: Vehicle): void {
    const ph = this.stepPhysics;
    if (!ph || ph.steps <= 0 || v.inRoom) {
      this.mOut = -Infinity;
      return;
    }
    const hit = ph.topSurface(this.mx, this.mz, this.mFrom, this.mReach, FLOOR_ALL, stillOnly);
    this.mOut = hit === null ? -Infinity : hit;
  }

  /** The ground across the box's width at `qx`, `qz` on the path ahead, cached only (its left and right edges and its middle), into `qa`; NaN where the cache cannot answer. */
  private aheadAt(): void {
    const r = this.reader();
    if (!r) {
      this.qa = Number.NaN;
      return;
    }
    const x = this.qx;
    const z = this.qz;
    const ax = -this.cosH * this.pHalfW;
    const az = this.sinH * this.pHalfW;
    const deck = this.deckDrawn();
    let top = -Infinity;
    for (let i = 0; i < 3; i++) {
      const k = i - 1;
      let px = x + ax * k;
      let pz = z + az * k;
      // Past the wall this line meets (the race walls' clip): read at the last point on the hull's side of it instead.
      if (this.clipOn) {
        const lim = this.clipD[i] - WALL_GAP;
        const d = (x - this.planFrom.x) * this.pUx + (z - this.planFrom.z) * this.pUz;
        if (d > lim) {
          px -= this.pUx * (d - lim);
          pz -= this.pUz * (d - lim);
        }
      }
      const g = r.near(px, pz);
      if (g === null || !Number.isFinite(g)) {
        this.qa = Number.NaN;
        this.qx = x;
        this.qz = z;
        return;
      }
      if (g > top) top = g;
      // The drawn deck there, within the band (the race drawer).
      if (deck) {
        this.qx = px;
        this.qz = pz;
        this.footDeck();
        if (this.qd > top) top = this.qd;
      }
    }
    this.qx = x;
    this.qz = z;
    const w = this.stepWater ? this.stepWater(x, z) : -Infinity;
    this.qa = w > top ? w : top;
  }

  /** The walk's samples (and the one past its end) raised to the tracked pass's drawn deck where it stands within the band. */
  private deckWalk(): void {
    const w = this.walk;
    for (let i = 0; i < w.n; i++) {
      this.qx = w.x[i];
      this.qz = w.z[i];
      this.footDeck();
      if (this.qd > w.g[i]) w.g[i] = this.qd;
    }
    if (Number.isFinite(w.past)) {
      this.qx = w.x0 + w.dx * w.pastD;
      this.qz = w.z0 + w.dz * w.pastD;
      this.footDeck();
      if (this.qd > w.past) w.past = this.qd;
    }
  }

  /** In a building's rooms the ground ahead is the room's own ray (the vehicle's reader there), and nothing is far. */
  private readonly roomNear = (x: number, z: number): number | null => {
    const g = this.stepGround ? this.stepGround(x, z) : -Infinity;
    return Number.isFinite(g) ? g : null;
  };
  private readonly roomReader: LineReader = { near: (x, z) => this.roomNear(x, z), far: () => null, farStep: 0, farX: () => 0, farZ: () => 0 };

  private reader(): LineReader | null {
    const v = this.stepVehicle;
    if (v?.inRoom) return this.roomReader;
    return this.deps.ground;
  }

  /** The climbing judge's reading of the ground at a distance travelled (`climbVerdictOf`), cached only. */
  private readonly climbGround = (q: ClimbPass): boolean => {
    const d = q.at - this.odo;
    this.qx = this.planFrom.x + this.u.x * d;
    this.qz = this.planFrom.z + this.u.z * d;
    this.aheadAt();
    if (!Number.isFinite(this.qa)) return false;
    q.g = this.qa;
    return true;
  };

  /** The samples the hull's middle has passed go from the ahead row into the ring behind it. */
  private freezeBridge(): void {
    const step = RACE_TUNE.bridgeStep;
    const upTo = Math.floor(this.odo / step);
    for (let i = 0; i < this.aheadCount; i++) {
      const k = this.aheadFrom + i;
      if (k > upTo) break;
      const slot = ((k % this.bridgeRing) + this.bridgeRing) % this.bridgeRing;
      this.ringKey[slot] = k;
      this.ringVal[slot] = this.ahead[i];
    }
  }

  /**
   * The bridged ground at the footprint's rear and nose for the middle at `bS` on the odometer, the plan's span and
   * length, into `bOut`: the flat closing of the samples within a span either side (the ring behind, the row read this
   * plan ahead), the higher of the two ends; −Infinity where no window can see across (the line as before).
   */
  private bridgedAt(): void {
    const step = RACE_TUNE.bridgeStep;
    const s = this.bS;
    const length = this.pL;
    const span = this.pSpan;
    // A sample's margin either side, so every window holding the rear and the nose lies within the row.
    const kLo = Math.floor((s - length / 2 - span) / step) - 1;
    const kHi = Math.ceil((s + length / 2 + span) / step) + 1;
    const n = Math.min(this.rowS.length, kHi - kLo + 1);
    const from = this.aheadFrom;
    const count = this.aheadCount;
    const ring = this.bridgeRing;
    for (let i = 0; i < n; i++) {
      const k = kLo + i;
      if (k >= from && k < from + count) this.rowS[i] = this.ahead[k - from];
      else {
        const slot = ((k % ring) + ring) % ring;
        this.rowS[i] = this.ringKey[slot] === k ? this.ringVal[slot] : Number.NaN;
      }
    }
    const nw = Math.max(1, Math.round(span / step) + 1);
    const starts = bridgeClose(this.rowS, n, nw, this.rowDil, this.rowDeque);
    if (starts <= 0) {
      this.bOut = -Infinity;
      return;
    }
    // Only where the closing lifted a sample either side: elsewhere the raw ground answers, to the bit (`bridgedBetweenOf`).
    const q = this.bQ;
    q.at = (s - length / 2) / step - kLo;
    bridgedBetweenOf(this.rowS, this.rowDil, starts, nw, q);
    const rear = q.out;
    q.at = (s + length / 2) / step - kLo;
    bridgedBetweenOf(this.rowS, this.rowDil, starts, nw, q);
    const nose = q.out;
    const r = Number.isNaN(rear) ? -Infinity : rear;
    const f = Number.isNaN(nose) ? -Infinity : nose;
    this.bOut = r > f ? r : f;
  }

  /**
   * The height over the coming fixed steps (`pN`): the walk ahead once, the climbing judge once, then sub-steps of at
   * most `sweepStep` of the travel, each with its line, its height rule and its strike sweep. The body is commanded
   * the plan's net vertical speed. True when the hull was wrecked (nothing more to command).
   */
  private plan(v: Vehicle): boolean {
    this.planStart(v);
    if (this.pForward) {
      this.planWalk(v);
      if (this.planJudge(v)) return true;
    } else {
      // Reversing or crawling: nothing ahead is judged and nothing swept, and the marks keep up with the odometer, so
      // ground the hull backed over is never swept as though it lay ahead.
      this.walk.n = 0;
      this.walk.past = Number.NaN;
      this.rayTaken = false;
      this.reach = 0;
      this.judgedTo = Math.max(this.judgedTo, this.odo + this.pTravel + this.pL / 2 + this.handling.climbLen);
      this.sweptTo = Math.max(this.sweptTo, this.odo + this.pTravel);
    }
    this.planBridgeRow(v);
    this.planRate(v);
    for (let i = 0; i < this.pM; i++) if (this.subStep(v, i)) return true;
    const h = this.handling;
    const st = this.vStep;
    this.low = st.low;
    this.overLine = st.low - (this.line + h.ride);
    this.airborne = st.low - this.line > h.airborneAt;
    this.onBand = this.pPhase !== FALL || this.overLine <= h.band;
    this.vy = st.vy;
    this.keep = st.keep;
    this.cmdVy = (st.low - this.pLow0) / this.pT;
    return false;
  }

  /** The plan's own numbers: its seconds, speed and travel, the hull's length and width, its lowest point posed, its direction. */
  private planStart(v: Vehicle): void {
    const h = this.handling;
    const tune = RACE_TUNE;
    const b = v.spec.bounds;
    this.pT = this.pN * FIXED_DT;
    this.pL = this.lengthOf(v);
    this.pHalfW = this.widthOf(v) / 2;
    this.pLoose = tune.hold !== 'firm';
    // The hull's lowest point as it rolls, banks and leans, and under the firm hold as it pitches too. The loose hold
    // leaves the pitch out: the attitude tips the nose toward the ground a hull's length ahead and behind, raw (a bridged
    // pit's floor included), so it tips the nose down 36 degrees at a pit's near edge and up 30 to 47 at its far rim, and
    // the cushion lifting the whole hull out of a dip of its own nose or tail threw it two to nine metres up at every
    // edge it passed (the firm hold does too, and its fall of fifteen times gravity brings it back down in a blink; with
    // nothing but gravity to, the loose hold hung there). What the hull holds is its flat underside over the highest
    // ground under its footprint, which a nose tipped toward ground falling away, or a tail toward ground left behind,
    // is never nearer than.
    this.pose.ex = this.pLoose ? 0 : this.sEx;
    this.pose.ez = this.sEz;
    lowestOffsetOf(b, this.pose);
    const st = this.vStep;
    st.low = v.pos.y + this.pose.low;
    st.vy = this.vy;
    this.pLow0 = st.low;
    // The travel along the path this plan: forward, or for a reversing hull nothing of the look-ahead or the bridge.
    this.pForward = this.h > 0.5;
    this.pUx = this.u.x;
    this.pUz = this.u.z;
    this.sinH = Math.sin(this.heading);
    this.cosH = Math.cos(this.heading);
    this.planFrom.x = v.pos.x;
    this.planFrom.z = v.pos.z;
    this.pBridge = tune.bridge === 'on' && !v.inRoom && !!this.deps.ground && this.pForward;
    this.pMiddleFrom = v.pos.y + (b.min[1] + b.max[1]) / 2;
    this.pRayReach = this.pMiddleFrom - this.pLow0 + 60;
    this.planTravelAt(this.pForward);
    // Which drawn road the hull is on (the race drawer): stepped from where it was by continuity, never by height alone.
    this.trackStep(v);
    this.pSign = this.h >= 0 ? 1 : -1;
    const fallTune = this.fallTune;
    fallTune.ride = h.ride;
    fallTune.riseRate = h.riseRate;
    fallTune.riseMax = h.riseMax;
    fallTune.band = h.band;
    fallTune.bandRate = h.bandRate;
    fallTune.fall = h.fall * (this.sTrim > 0 ? 1 - tune.trimGlide * this.sTrim : 1);
    fallTune.fallMax = h.fallMax;
    // The loose hold's: the firm rule's own rise, settle and fall, the world's gravity in the air (the nose trim's glide
    // on it as on the firm fall) and the cushion's grip.
    const loose = this.looseTune;
    loose.ride = h.ride;
    loose.riseRate = h.riseRate;
    loose.riseMax = h.riseMax;
    loose.band = h.band;
    loose.bandRate = h.bandRate;
    loose.fall = fallTune.fall;
    loose.fallMax = h.fallMax;
    loose.gravity = tune.looseFall * (this.sTrim > 0 ? 1 - tune.trimGlide * this.sTrim : 1);
    loose.grip = tune.looseGrip;
    st.keep = this.keep;
    this.pLip = tune.lipShare * h.ride;
    this.pPhase = BAND;
    this.pStopAt = Infinity;
    // The race walls this plan meets (the third wave): the run's, every track's on the world, or none; gathered round the
    // hull out to the plan's travel and its box's reach. With none the plan is the one before the walls.
    this.wallSlide = false;
    this.wallTurned = false;
    this.clipOn = false;
    const ws = this.wallsFor(v);
    this.wallsNow = ws;
    if (ws !== null) {
      ws.nearX = v.pos.x;
      ws.nearZ = v.pos.z;
      ws.nearR = this.pTravel + this.pL + Math.abs(b.max[0] - b.min[0]) + 2;
      ws.near();
    }
  }

  /**
   * The tracker stepped at the plan's start (`courseTrack.ts`): the hull's place in the raw frame, its line (the ground its
   * lowest point rides over), its travel there, and how far along a path it may have gone since the last plan. With no drawn
   * course (or in a building's rooms) it is let go, and nothing else of the drive changes.
   */
  private trackStep(v: Vehicle): void {
    const rc = this.deps.course;
    const c = rc ? rc.carve : null;
    const q = this.track;
    this.deckRay = false;
    if (!c || c.empty || v.inRoom) {
      if (q.on) this.tracker.reset(q);
      return;
    }
    q.x = rc!.cx - v.pos.x;
    q.z = v.pos.z + rc!.cz;
    q.line = this.pLow0 - this.handling.ride;
    q.ux = -this.pUx;
    q.uz = this.pUz;
    q.jump = this.pTravel + this.pL + 20;
    this.tracker.step(c, q);
  }

  /** The plan's speed and travel from the speed now, the bridge's span with them, and the sub-steps the travel is cut into. */
  private planTravelAt(forward: boolean): void {
    this.pSpeed = Math.abs(this.h);
    this.pTravel = this.pSpeed * this.pT;
    this.planTravel = this.pTravel;
    this.pSpan = Math.max(this.pL, RACE_TUNE.bridgeTime * this.pSpeed);
    this.span = this.pSpan;
    this.pM = Math.max(1, Math.ceil(this.pTravel / Math.max(0.25, this.handling.sweepStep)));
    this.pDs = this.pTravel / this.pM;
    this.pDts = this.pT / this.pM;
    if (!forward) this.pBridge = false;
  }

  /** The walk ahead, once a plan, from the nose along the travel; the one far ray at its farthest sample within reach. */
  private planWalk(v: Vehicle): void {
    const h = this.handling;
    const reader = this.reader();
    const walk = this.walk;
    walk.n = 0;
    walk.past = Number.NaN;
    this.rayTaken = false;
    // Where the walls this plan meets stop the look-ahead, before anything ahead is read (the bridge row and the climbing judge read through `aheadAt` after this).
    if (this.wallsNow !== null) this.clipRays(v);
    if (reader) {
      const wt = this.walkTune;
      wt.lookAhead = RACE_TUNE.lookAhead;
      wt.lookMax = h.lookMax;
      wt.lookStep = h.lookStep;
      walk.x0 = v.pos.x + this.pUx * (this.pL / 2);
      walk.z0 = v.pos.z + this.pUz * (this.pL / 2);
      walk.dx = this.pUx;
      walk.dz = this.pUz;
      walk.speed = this.pSpeed;
      walkLineOf(reader, this.ring, wt, walk, this.stepWater);
      // The drawn deck laid on (the race drawer), before the far ray reads the samples.
      if (this.deckDrawn() && !v.inRoom) this.deckWalk();
      this.farRay(v);
      // Ground past a wall the hull meets read at the last point on its side, and the owner's steep cap (both off by default).
      if (this.clipOn) this.clipWalk(v);
      if (RACE_TUNE.aheadSteepCap < 90) this.capWalk();
    }
    this.reach = walk.got;
  }

  /**
   * The look-ahead's clip (the race drawer's third wave): along the travel from the hull's middle and from either side of its
   * box (the three lines `aheadAt` reads across), how far the first wall this plan meets stands for a hull of its height
   * (`clipAhead`), into `clipD`; `clipOn` where any does. Every ground read ahead past it is then read at the last point on
   * the hull's side instead, so ground beyond a wall neither lifts nor drops the hull.
   */
  private clipRays(v: Vehicle): void {
    const set = this.wallsNow!;
    const h = this.handling;
    const b = v.spec.bounds;
    const q = this.wr;
    const ax = -this.cosH * this.pHalfW;
    const az = this.sinH * this.pHalfW;
    q.dx = this.pUx;
    q.dz = this.pUz;
    q.lo = this.pLow0;
    q.hi = this.pLow0 + Math.abs(b.max[1] - b.min[1]);
    // As far as anything ahead is read: the walk (and the sample past it), the bridge row, the climbing judge.
    const bridge = this.pSpeed * RACE_TUNE.feedAhead + this.pSpan + 2 * RACE_TUNE.bridgeStep;
    q.most = this.pL + this.pTravel + (h.lookMax + h.lookStep > bridge ? h.lookMax + h.lookStep : bridge) + h.climbLen + 4;
    let on = false;
    for (let i = 0; i < 3; i++) {
      q.ox = v.pos.x + ax * (i - 1);
      q.oz = v.pos.z + az * (i - 1);
      set.clipAhead(q);
      this.clipD[i] = q.d;
      if (q.d < Infinity) on = true;
    }
    this.clipOn = on;
  }

  /** The walk's samples past the middle line's clip read at the last point on the hull's side (`aheadAt` there), or the last sample before it. */
  private clipWalk(v: Vehicle): void {
    const w = this.walk;
    const lim = this.clipD[1] - WALL_GAP;
    if (!(lim < Infinity)) return;
    const off = this.pL / 2;
    let k = w.n;
    for (let i = 0; i < w.n; i++) {
      if (off + w.d[i] > lim) {
        k = i;
        break;
      }
    }
    const pastIn = Number.isFinite(w.past) && off + w.pastD > lim;
    if (k === w.n && !pastIn) return;
    const at = lim > 0 ? lim : 0;
    this.qx = v.pos.x + this.pUx * at;
    this.qz = v.pos.z + this.pUz * at;
    this.aheadAt();
    let g = this.qa;
    if (!Number.isFinite(g) && k > 0) g = w.g[k - 1];
    if (!Number.isFinite(g)) {
      // Nothing known on the hull's side: the walk ends at the wall.
      w.n = k;
      w.past = Number.NaN;
      return;
    }
    for (let i = k; i < w.n; i++) w.g[i] = g;
    if (pastIn) w.past = g;
  }

  /** The owner's steep cap: a rise or fall between two of the walk's samples steeper than `aheadSteepCap` left out, the walk held at the last height it kept. */
  private capWalk(): void {
    const w = this.walk;
    if (w.n === 0) return;
    const tc = Math.tan(RACE_TUNE.aheadSteepCap * D2R);
    let prev = w.g[0];
    let pd = w.d[0];
    for (let i = 1; i < w.n; i++) {
      const dd = w.d[i] - pd;
      if (Math.abs(w.g[i] - prev) > tc * dd) w.g[i] = prev;
      else prev = w.g[i];
      pd = w.d[i];
    }
    if (Number.isFinite(w.past) && Math.abs(w.past - prev) > tc * (w.pastD - pd)) w.past = prev;
  }

  /** The climbing judge, once a plan: every point ahead judged once as it passes climbLen off the nose. True when the cut wrecked the hull. */
  private planJudge(v: Vehicle): boolean {
    const h = this.handling;
    const c = this.climb;
    c.nose = this.odo + this.pL / 2;
    c.from = Math.max(this.judgedTo, c.nose);
    c.travel = this.pTravel;
    c.low = this.pLow0;
    c.step = h.sweepStep;
    climbVerdictOf(this.climbGround, h, c);
    this.judgedTo = c.to;
    this.judged.to = c.to;
    this.judged.allowed = c.allowed;
    this.judged.points = c.points;
    const speed = this.pSpeed;
    if (c.allowed < speed) {
      const left = c.allowed;
      if (this.scoreCut(v, speed - left, speed, left, 'climb')) return true;
      // The plan's travel is the cut speed's from here on, so the sweep's marks keep tiling what the body really travels.
      this.planTravelAt(Math.abs(this.h) > 0.5);
    }
    return false;
  }

  /** The bridge's row ahead: from the first lattice point past the middle to a span past the nose at the plan's end, or the line's rate's reach. */
  private planBridgeRow(v: Vehicle): void {
    this.aheadCount = 0;
    if (!this.pBridge) return;
    const step = RACE_TUNE.bridgeStep;
    this.aheadFrom = Math.floor(this.odo / step) + 1;
    // Two samples past the farthest window the plan's last sub-step reads (`bridgedAt` keeps a sample's margin), or the
    // line's rate reads `feedAhead` on, whichever is further.
    const reachOut = Math.max(this.pTravel, this.pSpeed * RACE_TUNE.feedAhead);
    const last = Math.ceil((this.odo + reachOut + this.pL / 2 + this.pSpan) / step) + 2;
    const count = Math.min(this.ahead.length, last - this.aheadFrom + 1);
    for (let i = 0; i < count; i++) {
      const d = (this.aheadFrom + i) * step - this.odo;
      this.qx = v.pos.x + this.pUx * d;
      this.qz = v.pos.z + this.pUz * d;
      this.aheadAt();
      this.ahead[i] = this.qa;
    }
    this.aheadCount = Math.max(0, count);
  }

  /** The line's rate, from the same walk: the ground under the hull now and under the footprint `feedAhead` on, both bridged. */
  private planRate(v: Vehicle): void {
    this.mx = v.pos.x;
    this.mz = v.pos.z;
    this.mFrom = this.pMiddleFrom;
    this.mReach = this.pRayReach;
    this.middleRayAt(v);
    this.fx = v.pos.x;
    this.fz = v.pos.z;
    this.footprintAt(v);
    let underNow = this.fp > this.mOut ? this.fp : this.mOut;
    this.rawNow = underNow;
    if (this.pBridge) {
      this.bS = this.odo;
      this.bridgedAt();
      if (this.bOut > underNow) underNow = this.bOut;
    }
    if (!this.pForward) {
      this.lineRate = 0;
      this.rateFed = 0;
      this.pastN = 0;
      this.lastLineOk = false;
      this.firstRate = 0;
      this.underRate = 0;
      return;
    }
    const q = this.lineQ;
    const f = this.pSpeed * RACE_TUNE.feedAhead;
    // The ground under the footprint `f` on, bridged as `under` will be when the hull is there: read raw, the line's
    // rate dived toward every pit's floor ahead while the line itself, bridged, never would.
    q.under = underNow;
    q.f = f;
    q.length = this.pL;
    underAheadOfQ(this.walk, q);
    let underAhead = q.out;
    if (this.pBridge) {
      this.bS = this.odo + f;
      this.bridgedAt();
      if (this.bOut > underAhead) underAhead = this.bOut;
    }
    q.under = underNow;
    q.underAhead = underAhead;
    q.speed = this.pSpeed;
    lineRateOfQ(this.walk, q, RACE_TUNE);
    this.lineRate = q.out;
    if (!this.pLoose) {
      this.rateFed = this.lineRate;
      // (The loose hold's look behind and its line's own rate begin afresh if the hold is switched back.)
      this.pastN = 0;
      this.lastLineOk = false;
      return;
    }
    // A hull riding its line carries on at the vertical speed it has, which on a slope is the slope's, wherever nothing
    // is behind it to read (just taken over, or put somewhere else). Read as nought, a hull taken over halfway down a
    // descent levelled off and flew off its own slope as off a crest.
    const h = this.handling;
    const over = this.pLow0 - underNow - h.ride;
    const riding = over <= h.band && over >= -h.band;
    const vyNow = this.vy > h.riseMax ? h.riseMax : this.vy < -h.fallMax ? -h.fallMax : this.vy;
    if (!this.lastLineOk) this.firstRate = riding ? vyNow : 0;
    // How far the ground under the footprint will have risen a tenth of a second on (`stepLooseOf`'s `ahead`): the
    // cushion's own lift may run that far ahead of its line, as the firm rule's rise on the line's rate ahead does, so a
    // rise met at the foot of a step is climbed from before it rather than from it. Held to its line alone, a bike at its
    // top met the far wall of a pit 6 m deep, vertical, at its line half a wall below the rim and crashed, which the firm
    // hold rises out of.
    this.underRate = RACE_TUNE.feedAhead > 0 ? (underAhead - underNow) / RACE_TUNE.feedAhead : 0;
    // What the hull keeps comes from the rate of the ground itself under it over the last tenth of a second, never the
    // line's rate ahead (the look-ahead raises the line to anticipate a rise, which the ground has given nothing yet),
    // nor the bridged ground's (the bridge is the drive's own glide over a pothole, and gives nothing either: fed the
    // bridged ground, a hull carried up a slope over its potholes kept more of the slope's speed than one that met
    // them, flew further off the crest beyond, and with the bridge on spent more time high over open ground than with
    // it off, by 0.6 of a point on hilly ground, past the half point the bridge is held to; fed the ground itself, 0.3).
    this.pastLine = this.rawNow;
    const first = this.pastN === 0;
    this.pastRate();
    if (first) {
      this.rateFed = riding ? vyNow : 0;
      return;
    }
    // And taken up no faster than `looseFeed` a second: a slope's rate is taken within a fraction of a second, while a
    // step (a kerb, the far rim of a pit the hull is carried over) is the ground's whole height in one sub-step, read
    // over the look behind as hundreds of metres a second, and taken whole it threw the hull tens of metres up. (The
    // climb does not wait for it: the rise is the firm rule's own, `looseRate`.)
    const most = RACE_TUNE.looseFeed * this.pT;
    const d = this.pastFed - this.rateFed;
    this.rateFed += d > most ? most : d < -most ? -most : d;
  }

  /**
   * The loose hold's rate for its rise and its settle at this sub-step (its line in `line`): the line's own rate ahead
   * while it rises (`lineRate`, exactly the firm rule's, so a rise is climbed as the firm hold climbs it and the
   * climbing judge's reckoning holds), else the line's fall as it falls now, from sub-step to sub-step (the first of a
   * run taking `firstRate`, the hull's own while it rides its line). The line's own
   * rate ahead reads nought on a descent wherever the footprint a tenth of a second on still overlaps the one now (at
   * the halved speeds a stock pod's whole range), and fed nought a hull riding a descent fell behind it in the band and
   * then could only follow it at the grip; fed what the ground has done over a tenth of a second behind it, a hull
   * reaching a descent's foot was still being taken down at the descent's speed after the ground had levelled, and sank
   * into the foot. The line's own fall now stops with the line.
   */
  private looseRate(): void {
    // (Read off `line` and written into `looseLine`, fields both: nothing crosses the call as a number.)
    const line = this.line;
    const inst = this.lastLineOk ? (line - this.lastLine) / this.pDts : this.firstRate;
    this.lastLine = line;
    this.lastLineOk = true;
    this.looseLine = this.lineRate > 0 ? this.lineRate : inst < 0 ? inst : 0;
  }

  /**
   * The line's rate over the last `feedAhead` seconds of the physics' own steps, behind the hull as the line's own rate
   * is ahead of it, into `pastFed`: the line under the hull now (`pastLine`) kept in a ring with the plan's clock, and
   * read against the newest kept a `feedAhead` ago (or the oldest, nearer). Over one plan alone it was the line's own
   * jitter between plans, a fixed step apart at one frame rate and three at another.
   */
  private pastRate(): void {
    const now = this.pastClock;
    const size = this.pastT.length;
    let at = -1;
    let oldest = -1;
    for (let k = 0; k < this.pastN; k++) {
      const i = (this.pastHead - 1 - k + size * 2) % size;
      oldest = i;
      if (now - this.pastT[i] >= RACE_TUNE.feedAhead - 1e-9) {
        at = i;
        break;
      }
    }
    if (at < 0) at = oldest;
    this.pastFed = at >= 0 && now - this.pastT[at] > 1e-9 ? (this.pastLine - this.pastL[at]) / (now - this.pastT[at]) : 0;
    this.pastT[this.pastHead] = now;
    this.pastL[this.pastHead] = this.pastLine;
    this.pastHead = (this.pastHead + 1) % size;
    if (this.pastN < size) this.pastN++;
    this.pastClock = now + this.pT;
  }

  /** One sub-step of the plan: the ground under it (bridged), its line, the height rule, and the strike sweep over what it crossed. True when the hull was wrecked. */
  private subStep(v: Vehicle, i: number): boolean {
    const h = this.handling;
    const st = this.vStep;
    const s0 = Math.min(this.odo + i * this.pDs, this.pStopAt);
    let s1 = Math.min(s0 + this.pDs, this.pStopAt);
    // The race walls (the race drawer's third wave) first, either way of travel: a wall met cuts this sub-step at the stop
    // before anything of it reads the ground, so neither the footprint, the line nor the strike sweep ever reads ground
    // past the wall (asked after the sweep, as first designed, the sweep struck ground rising behind the wall and lifted the
    // hull onto it).
    if (this.wallsNow !== null && s1 > s0) {
      this.kS0 = s0;
      this.kS1 = s1;
      this.kLowA = st.low;
      this.kLowB = st.low;
      if (this.wallStep(v)) return true;
      if (this.pStopAt < s1) s1 = this.pStopAt;
    }
    const along = (s1 - this.odo) * this.pSign;
    const px = v.pos.x + this.pUx * along;
    const pz = v.pos.z + this.pUz * along;
    this.fx = px;
    this.fz = pz;
    this.footprintAt(v);
    this.mx = px;
    this.mz = pz;
    this.mFrom = this.pMiddleFrom + (st.low - this.pLow0);
    this.mReach = this.pRayReach;
    this.middleRayAt(v);
    let raw = this.fp > this.mOut ? this.fp : this.mOut;
    if (!Number.isFinite(raw)) raw = st.low - h.ride;
    let under = raw;
    if (this.pBridge) {
      this.bS = s1;
      this.bridgedAt();
      if (this.bOut > under) under = this.bOut;
      this.bridgeLift = Math.max(0, under - raw);
    } else this.bridgeLift = 0;
    let line = under;
    if (this.pForward) {
      const q = this.lineQ;
      q.under = under;
      q.from = s1 - this.odo;
      q.share = RACE_TUNE.lookShare;
      q.past = false;
      lineFromOf(this.walk, q);
      line = q.out;
    }
    this.line = line;
    this.under = under;
    const lowA = st.low;
    st.line = line;
    st.dt = this.pDts;
    if (this.pLoose) {
      this.looseRate();
      st.rate = this.looseLine;
      st.feed = this.rateFed;
      st.ahead = this.underRate * RACE_TUNE.feedAhead;
      this.pPhase = stepLooseOf(st, this.looseTune);
    } else {
      st.rate = this.rateFed;
      this.pPhase = stepVerticalOf(st, this.fallTune);
    }
    // The strike sweep: every point the footprint crossed since its mark, against the hull's height there.
    if (this.pForward && s1 > s0) {
      this.wS0 = s0;
      this.wS1 = s1;
      this.wLowA = lowA;
      this.wLowB = st.low;
      this.wLast = i === this.pM - 1;
      const met = this.sweep(v);
      // A race wall's turn of the travel this sub-step, once its sweep has read the ground along the way the hull came.
      if (this.wallTurned) this.turnTravel();
      if (met) {
        const wall = this.strike(v, st, Math.abs(this.h), this.pLip);
        if (wall === 2) return true;
        // Written at every strike, the same stop kept where it does not stop (a store first made late, a strike's first
        // stop on a hull walls hold to a course, threw the optimised code away there: the race walls' allocation round).
        this.pStopAt = wall === 1 ? s1 : this.pStopAt;
      }
    }
    if (this.wallTurned) this.turnTravel();
    return false;
  }

  /** The travel a race wall turned (`wallStep`) written into `u`, and its slide marked swept. */
  private turnTravel(): void {
    this.u.x = this.wallUx;
    this.u.z = this.wallUz;
    if (this.slideMark > this.sweptTo) this.sweptTo = this.slideMark;
    this.wallTurned = false;
  }
  private slideMark = 0.5;

  /**
   * Whether the hull's box, moved over this sub-step (`kS0` to `kS1` on the odometer along the plan's way), crosses a wall
   * this plan meets between its foot and top (`crossBox`), and if so the face rule: the speed into the wall cut along its
   * horizontal normal, scored by the drive's own thresholds (`hitVerdict`, `offCourse`), the travel turned along the wall, and
   * the plan stopped `WALL_GAP` short of the crossing (`pStopAt`), the body commanded there and along the wall for the plan's
   * time left (`wallSlide`), so it stops at the same place whatever the frame rate. True when the hull was wrecked.
   */
  private wallStep(v: Vehicle): boolean {
    const q = this.wq;
    const b = v.spec.bounds;
    const a = (this.kS0 - this.odo) * this.pSign;
    const e = (this.kS1 - this.odo) * this.pSign;
    q.ax = v.pos.x + this.pUx * a;
    q.az = v.pos.z + this.pUz * a;
    q.bx = v.pos.x + this.pUx * e;
    q.bz = v.pos.z + this.pUz * e;
    q.lowA = this.kLowA;
    q.lowB = this.kLowB;
    q.hh = Math.abs(b.max[1] - b.min[1]);
    q.s = this.sinH;
    q.c = this.cosH;
    q.s2 = this.sinH;
    q.c2 = this.cosH;
    q.x0 = b.min[0] < b.max[0] ? b.min[0] : b.max[0];
    q.x1 = b.min[0] < b.max[0] ? b.max[0] : b.min[0];
    q.z0 = b.min[2] < b.max[2] ? b.min[2] : b.max[2];
    q.z1 = b.min[2] < b.max[2] ? b.max[2] : b.min[2];
    if (!this.wallsNow!.crossBox(q)) return false;
    return this.wallHit(v);
  }

  /**
   * The face rule at the wall `crossBox` found (its answer in `wq`), the slide along the wall after it and the speed shared
   * out again. True when the hull was wrecked.
   *
   * Asked only on a touch, so written out whole and branch-free (the race walls' allocation round): every number of it is
   * worked out on every touch and only chosen between afterwards, and the verdict (`hitVerdictOf`), the slide and the share
   * (`shareSpeedOf`) are written out here, each to the bit, never asked of a function of their own. A function asked this
   * seldom is optimised only after some three thousand touches, and code that first meets an operation on a rarer path (a
   * reverse, a boost charged, a second wall in the slide, a crash) is thrown away there and left in the unoptimised tiers
   * for as many touches again, every number it works out a number made: measured under load, 40 to 300 bytes a touch, the
   * verdict's and the share's functions (asked from here alone, so tiered on touches alone) the most of it.
   */
  private wallHit(v: Vehicle): boolean {
    const q = this.wq;
    const sg = this.pSign;
    const speed = Math.abs(this.h);
    // The way the hull moves, and its speed into the face along the face's horizontal normal.
    const mx = this.u.x * sg;
    const mz = this.u.z * sg;
    const into = speed * (mx * q.gx + mz * q.gz);
    if (!(into > 0)) return false;
    const lx = speed * mx - into * q.gx;
    const lz = speed * mz - into * q.gz;
    const left = Math.sqrt(lx * lx + lz * lz);
    // The verdict: `hitVerdictOf` on the kept records with `verdictNumbers`, then the off-course rule, to the bit.
    const hc = this.hitC;
    const ha = this.hitA;
    hc.x = speed * mx;
    hc.y = 0;
    hc.z = speed * mz;
    ha.x = lx;
    ha.y = 0;
    ha.z = lz;
    const hd = this.handling;
    const tune = RACE_TUNE;
    const wk = this.wk;
    wk.hitLoss = tune.hitLoss;
    const hitLoss = wk.hitLoss;
    const ix = hc.x - ha.x;
    const iy = hc.y - ha.y;
    const iz = hc.z - ha.z;
    const impact = Math.sqrt(ix * ix + iy * iy + iz * iz);
    const from = Math.sqrt(hc.x * hc.x + hc.y * hc.y + hc.z * hc.z);
    const drop = from - Math.sqrt(ha.x * ha.x + ha.y * ha.y + ha.z * ha.z);
    const scored = impact > hitLoss;
    const crashes = impact >= hd.crashImpact && drop >= hd.crashDrop && from >= hd.crashFrom;
    const stopRule = tune.offCourse === 'stop';
    const verdict = !scored ? HIT_NONE : crashes && !stopRule ? HIT_CRASH : HIT_SCRAPE;
    const isCrash = verdict === HIT_CRASH;
    const isScrape = verdict === HIT_SCRAPE;
    // Where it stops: the crossing less the gap (never behind the sub-step's start), and the plan's time spent getting there.
    const kS0 = this.kS0;
    const odo = this.odo;
    const pT = this.pT;
    const pTravel = this.pTravel;
    const crossing = kS0 + (this.kS1 - kS0) * q.t;
    const gapped = crossing - WALL_GAP;
    const stop = gapped > kS0 ? gapped : kS0;
    const spent = ((stop - odo) / pTravel) * pT;
    const used = pTravel > 0 ? spent : 0;
    const timeLeft = pT - used;
    const rest = timeLeft > 0 ? timeLeft : 0;
    const toStop = stop - odo;
    this.lossX = into * q.gx;
    this.lossZ = into * q.gz;
    this.lastWallIdx = q.wall;
    this.lastWallKind = isCrash ? 'crash' : isScrape ? 'scrape' : 'touch';
    this.lastWallLoss = into;
    this.lastWallAt = this.steps;
    this.lastWallX = v.pos.x + this.pUx * sg * toStop;
    this.lastWallZ = v.pos.z + this.pUz * sg * toStop;
    // The body's whole move this plan: along the plan's way to the stop, then along the wall at what is left, the slide
    // judged against the walls in its turn, so a corner or an arc's next run stops it as the plan's own travel would at any
    // frame rate.
    this.slideDx = this.pUx * sg * toStop;
    this.slideDz = this.pUz * sg * toStop;
    this.slideVx = lx;
    this.slideVz = lz;
    this.slideT = rest;
    // The slide along a wall for the plan's time left (the race walls' review): from the stop along the slide, a crossing
    // cuts it `WALL_GAP` short; a touch there (the verdict's first test says nothing) turns it along that wall too and it
    // goes on, at most four walls; anything harder ends the slide there with its velocity kept, so the next plan meets that
    // wall whole and scores it. The answer in `slideDx`, `slideDz` (the move from the plan's start) and `slideVx`, `slideVz`
    // (the travel at its end). Every number of a meeting is worked out whether the slide met a wall or not.
    const set = this.wallsNow!;
    const s = this.wq2;
    const sb = v.spec.bounds;
    const bx0 = sb.min[0];
    const bx1 = sb.max[0];
    const bz0 = sb.min[2];
    const bz1 = sb.max[2];
    s.hh = Math.abs(sb.max[1] - sb.min[1]);
    s.x0 = bx0 < bx1 ? bx0 : bx1;
    s.x1 = bx0 < bx1 ? bx1 : bx0;
    s.z0 = bz0 < bz1 ? bz0 : bz1;
    s.z1 = bz0 < bz1 ? bz1 : bz0;
    s.s = this.sinH;
    s.c = this.cosH;
    s.s2 = this.sinH;
    s.c2 = this.cosH;
    s.lowA = this.kLowB;
    s.lowB = this.kLowB;
    for (let k = 0; k < 4 && this.slideT > 0; k++) {
      const tNow = this.slideT;
      const svx0 = this.slideVx;
      const svz0 = this.slideVz;
      const smx = svx0 * tNow;
      const smz = svz0 * tNow;
      wk.len = Math.sqrt(smx * smx + smz * smz);
      const len = wk.len;
      if (!(len > 1e-6)) break;
      s.ax = v.pos.x + this.slideDx;
      s.az = v.pos.z + this.slideDz;
      s.bx = s.ax + smx;
      s.bz = s.az + smz;
      const crossed = set.crossBox(s);
      const reach = s.t * len - WALL_GAP;
      wk.cut = reach > 0 ? reach : 0;
      const share = wk.cut / len;
      // Clear: the whole move (times one, the same to the bit). Met: cut at the crossing.
      wk.f = crossed ? share : 1;
      const f = wk.f;
      this.slideDx += smx * f;
      this.slideDz += smz * f;
      const tCut = tNow * (1 - f);
      this.slideT = crossed ? tCut : tNow;
      const sInto = svx0 * s.gx + svz0 * s.gz;
      const ax = svx0 - sInto * s.gx;
      const az = svz0 - sInto * s.gz;
      hc.x = svx0;
      hc.y = 0;
      hc.z = svz0;
      ha.x = ax;
      ha.y = 0;
      ha.z = az;
      const jx = hc.x - ha.x;
      const jy = hc.y - ha.y;
      const jz = hc.z - ha.z;
      const goesOn = sInto > 0;
      const harder = Math.sqrt(jx * jx + jy * jy + jz * jz) > hitLoss;
      if (!crossed || !goesOn || harder) break;
      this.slideVx = ax;
      this.slideVz = az;
    }
    this.slideX = this.slideDx / pT;
    this.slideZ = this.slideDz / pT;
    this.wallSlide = true;
    this.pStopAt = stop;
    // The travel turned along the wall (and along any it touched sliding): written into `u` after this sub-step's sweep,
    // which reads the ground along the way the hull really came (`subStep`). And the slide marked swept then, as far as the
    // odometer will find the body went (the chord of its move): the next plan's sweep would otherwise lay the slide's
    // metres behind it along its own travel, which the lag has already turned off the wall.
    const svx = this.slideVx;
    const svz = this.slideVz;
    wk.ls = Math.sqrt(svx * svx + svz * svz);
    const ls = wk.ls;
    const turnedX = (sg * svx) / ls;
    const turnedZ = (sg * svz) / ls;
    const keptX = this.u.x;
    const keptZ = this.u.z;
    const along = ls > 1e-6;
    this.wallUx = along ? turnedX : keptX;
    this.wallUz = along ? turnedZ : keptZ;
    this.wallTurned = true;
    this.slideMark = odo + Math.sqrt(this.slideDx * this.slideDx + this.slideDz * this.slideDz);
    // The speed along the wall shared out again: `share` through `shareSpeedOf`, both ways of travel worked out and the
    // one the speed goes chosen, to the bit.
    const sv = sg * ls;
    const V = hd.V;
    const A = hd.t75 / 3;
    // Infinity as a float read from the kept record: the global `Infinity` in a choice among floats made the optimised code
    // keep that choice as a tagged value, and every float chosen there a number made (16 to 48 bytes a touch, measured).
    const inf = wk.inf;
    // Backward: the curve's alone.
    wk.rv = -hd.reverseTop;
    const rv = wk.rv;
    const nrv = -rv;
    const rvFin = (A * rv) / (V - rv);
    const nrvFin = -(A * nrv) / (V - nrv);
    const trv = rv >= 0 ? (rv >= V ? inf : rvFin) : nrv >= V ? -inf : nrvFin;
    const reverseT = -trv;
    wk.w = Math.max(sv, rv);
    const w = wk.w;
    const nw = -w;
    const wFin = (A * w) / (V - w);
    const nwFin = -(A * nw) / (V - nw);
    const tw = w >= 0 ? (w >= V ? inf : wFin) : nw >= V ? -inf : nwFin;
    const tBack = Math.max(-reverseT, tw);
    // Forward: the push, then the boost's share, then the curve, the rest over.
    wk.thrustCap = tune.thrustCap;
    wk.boostHalf = tune.boostHalf;
    const thrustCap = wk.thrustCap;
    const boostHalf = wk.boostHalf;
    const p0 = this.p;
    const B0 = this.B;
    const pushLess = Math.min(p0, sv);
    wk.push = p0 > 0 ? pushLess : p0;
    const push = wk.push;
    let ahead = sv - push;
    const BT = hd.BT;
    const bOf = (BT * B0) / (B0 + boostHalf);
    wk.b = B0 > 0 ? bOf : 0;
    const b = wk.b;
    wk.keep = Math.min(b, Math.max(0, ahead));
    const keep = wk.keep;
    const keepFor = (boostHalf * keep) / (BT - keep);
    const kept = keep === b;
    const keepsAny = keep > 0;
    const keepsAll = keep >= BT;
    const bNext = kept ? B0 : !keepsAny ? 0 : keepsAll ? inf : keepFor;
    ahead -= keep;
    wk.r = Math.min(Math.max(0, ahead), thrustCap * V);
    const r = wk.r;
    const nr = -r;
    const rFin = (A * r) / (V - r);
    const nrFin = -(A * nr) / (V - nr);
    const tr = r >= 0 ? (r >= V ? inf : rFin) : nr >= V ? -inf : nrFin;
    const tAhead = Math.min((thrustCap / (1 - thrustCap)) * A, tr);
    const overAhead = Math.max(0, ahead - r);
    const back = sv < 0;
    this.T = back ? tBack : tAhead;
    this.B = back ? 0 : bNext;
    this.p = back ? 0 : push;
    this.over = back ? 0 : overAhead;
    this.h = sv;
    // What a scored hit costs is read by `scoreKept` from these; written on every touch (nothing else reads them). The note
    // is written on a scored hit alone and never read here: read, its never having changed is what the optimised code would
    // count on, and the first note anywhere (an overheat, a scrape) would throw that code away.
    this.sImpact = into;
    this.sDrop = speed - left;
    if (verdict === HIT_NONE) return false;
    this.note = isCrash ? 'Crashed into the wall.' : 'Scraped the wall.';
    return this.scoreKept(v, verdict, 'wall');
  }
  /** The slide after a wall's hit (`wallStep`): the body's move from the plan's start so far, the slide's velocity, its time left. */
  private slideDx = 0.5;
  private slideDz = 0.5;
  private slideVx = 0.5;
  private slideVz = 0.5;
  private slideT = 0.5;

  private readonly fallTune = { ride: 0.5, riseRate: 0.5, riseMax: 0.5, band: 0.5, bandRate: 0.5, fall: 0.5, fallMax: 0.5 };
  private readonly looseTune = { ride: 0.5, riseRate: 0.5, riseMax: 0.5, band: 0.5, bandRate: 0.5, fall: 0.5, fallMax: 0.5, gravity: 0.5, grip: 0.5 };
  private readonly walkTune = { lookAhead: 0.5, lookMax: 0.5, lookStep: 0.5 };

  /**
   * The far ray at the walk's farthest sample within `rayReach`, cast from `rayAbove` over the hull among what stands
   * still, taken only when what it finds stands within `rayAccept` of the cached ground there: a road, a plaza, a
   * ramp's foot, never a trunk, a roof or a deck high over the ground.
   */
  private farRay(v: Vehicle): void {
    const ph = this.stepPhysics;
    const w = this.walk;
    if (!ph || ph.steps <= 0 || v.inRoom || !w.n) return;
    const tune = RACE_TUNE;
    let k = -1;
    for (let i = w.n - 1; i >= 0; i--) {
      if (w.d[i] <= tune.rayReach) {
        k = i;
        break;
      }
    }
    if (k < 0) return;
    const from = v.pos.y + tune.rayAbove;
    const reach = from - w.g[k] + tune.rayAccept + 1;
    if (!(reach > 0)) return;
    const hit = ph.topSurface(w.x[k], w.z[k], from, reach, FLOOR_ALL, stillOnly);
    if (hit !== null && Math.abs(hit - w.g[k]) <= tune.rayAccept && hit > w.g[k]) {
      w.g[k] = hit;
      this.rayTaken = true;
    } else if (hit !== null && hit > w.g[k] && this.track.on) {
      // The crossing hint (the race drawer): where the sample lies over a deck of the tracked pass, a still top within
      // `rayAccept` of that deck is the bridge ahead, read as a road is. A hull tracked on the lower road has no deck there.
      const rc = this.deps.course;
      const c = rc ? rc.carve : null;
      if (!c) return;
      const at = this.tracker.at;
      at.x = rc!.cx - w.x[k];
      at.z = w.z[k] + rc!.cz;
      this.tracker.deckHere(c, this.track);
      const d = at.out;
      if (d > -Infinity && Math.abs(hit - d) <= tune.rayAccept) {
        w.g[k] = hit;
        this.rayTaken = true;
        this.deckRay = true;
      }
    }
  }

  /**
   * The strike sweep over one sub-step (`wS0` to `wS1` on the odometer, the hull's lowest point `wLowA` to `wLowB`):
   * the points a `sweepStep` apart from the mark, each the footprint's ground there, the ground `faceLen` behind it and
   * the hull's lowest point interpolated to it. True when the footprint met ground over the hull anywhere.
   */
  private sweep(v: Vehicle): boolean {
    const h = this.handling;
    const step = Math.max(0.25, h.sweepStep);
    const path = this.path;
    const s0 = this.wS0;
    const s1 = this.wS1;
    const lowA = this.wLowA;
    const lowB = this.wLowB;
    path.n = 0;
    // From its own mark, even where the body went further than the last plan said (a step nobody planned, a
    // `stepOnce`): that ground is behind the hull now, and is judged at the height the sub-step starts from.
    let q = this.sweptTo;
    if (q > s1) return false;
    let met = false;
    const ds = s1 - s0;
    while (path.n < path.g.length) {
      let next = q + step;
      if (next > s1) {
        // The sub-step's end is judged too on the plan's last sub-step, so nothing between plans goes unjudged.
        if (!this.wLast || q >= s1 - 1e-9) break;
        next = s1;
      }
      q = next;
      const along = q - this.odo;
      const x = this.planFrom.x + this.u.x * along;
      const z = this.planFrom.z + this.u.z * along;
      this.fx = x;
      this.fz = z;
      this.footprintAt(v);
      const g = this.fp;
      this.fx = x - this.u.x * h.faceLen;
      this.fz = z - this.u.z * h.faceLen;
      this.footprintAt(v);
      const back = this.fp;
      const y = q <= s0 ? lowA : ds > 0 ? lowA + ((lowB - lowA) * (q - s0)) / ds : lowB;
      path.g[path.n] = Number.isFinite(g) ? g : -Infinity;
      path.back[path.n] = Number.isFinite(back) ? back : path.g[path.n];
      path.y[path.n] = y;
      if (path.g[path.n] > y) {
        // The deepest point met, where a face's own slope is read if it turns out to be a wall. Its depth and the comparison
        // worked out at every point met, the first of a sweep's included (the race walls' allocation round): worked out only
        // from a sweep's second point met on, they first came late on a hull walls hold to a course, and the optimised code
        // was thrown away there, every number made until it was built again.
        const depth = path.g[path.n] - y;
        const deeper = depth > this.metDepth;
        if (!met || deeper) {
          this.metDepth = depth;
          this.metX = x;
          this.metZ = z;
        }
        met = true;
      }
      path.n++;
    }
    this.sweptTo = q;
    return met;
  }

  /**
   * What the footprint met: a face steeper than `climbGrade` standing over the lip is a wall (the speed into it cut
   * to nought and scored); anything else a strike, the hull lifted out at once and its vertical speed set to the
   * ground's own rise (`strikeKick`), the closing sparking past `strikeSpark` and costing hull past `strikeHurt`, never
   * past `strikeMost` and never under the wear floor. 0 a strike (or nothing), 1 a wall the hull stopped at, 2 a wall
   * that wrecked it.
   */
  private strike(v: Vehicle, st: { low: number; vy: number }, speed: number, lip: number): number {
    const h = this.handling;
    const tune = RACE_TUNE;
    const path = this.path;
    const face = faceVerdict(path, lip, h);
    if (face > h.climbGrade) {
      // A wall: the speed into it cut to nought along the face's own horizontal normal (from the ground's slope where
      // it was met; along the travel where the slope says nothing), and no lift: a cliff is not climbed by being struck.
      const e = 1;
      let gx = this.footGround(this.metX + e, this.metZ) - this.footGround(this.metX - e, this.metZ);
      let gz = this.footGround(this.metX, this.metZ + e) - this.footGround(this.metX, this.metZ - e);
      let gl = Math.hypot(gx, gz);
      if (!(gl > 1e-6) || !Number.isFinite(gl)) {
        gx = this.u.x;
        gz = this.u.z;
        gl = 1;
      }
      gx /= gl;
      gz /= gl;
      const into = speed * (this.u.x * gx + this.u.z * gz);
      if (!(into > 0)) return 0;
      const lx = speed * this.u.x - into * gx;
      const lz = speed * this.u.z - into * gz;
      const left = Math.hypot(lx, lz);
      const k = this.verdictNumbers();
      let verdict = hitVerdict(speed * this.u.x, 0, speed * this.u.z, lx, 0, lz, k);
      if (verdict === HIT_CRASH && RACE_TUNE.offCourse === 'stop') verdict = HIT_SCRAPE;
      if (left > 1e-6) {
        this.u.x = lx / left;
        this.u.z = lz / left;
      }
      this.share(left);
      // What it lost is the speed into the face, along the face's own normal: the side it struck.
      this.lossX = into * gx;
      this.lossZ = into * gz;
      if (verdict !== HIT_NONE && this.score(v, verdict, into, speed - left, 'face')) return 2;
      return 1;
    }
    let top = -Infinity;
    for (let i = 0; i < path.n; i++) if (path.g[i] > top) top = path.g[i];
    this.lifts++;
    const rise = strikeKick(path, speed, h);
    const closing = Math.max(0, rise - st.vy);
    if (top > st.low) st.low = top;
    if (rise > st.vy) st.vy = rise;
    if (closing > h.strikeSpark) {
      v.justHit = Math.max(v.justHit, Math.min(20, closing));
      this.lastHit.kind = 'strike';
      this.lastHit.loss = closing;
      this.lastHit.drop = 0;
      this.lastHit.at = this.steps;
      if (closing > h.strikeHurt) {
        v.raceHurt(Math.min(h.strikeMost, (closing - h.strikeHurt) * h.strikeHull), tune.wearFloor);
        // And a part of either engine, never much: a bad landing is felt in the engines, never ruinous.
        damageAny(this.engines, Math.min(ENGINE_TUNE.strikeMost, (closing - h.strikeHurt) * ENGINE_TUNE.strikePart), this.rng);
      }
    }
    return 0;
  }

  /**
   * A cut of the horizontal speed the drive makes itself (a steep face met, a rise too tall to clear in time), scored as
   * a contact's loss would be: the speed shared out again at what is left. With `offCourse: 'stop'` a terrain face is
   * never more than a scrape (W1 has no runs). True when the hull was wrecked.
   */
  private scoreCut(v: Vehicle, cut: number, from: number, left: number, why: 'face' | 'climb'): boolean {
    const k = this.verdictNumbers();
    let verdict = hitVerdict(from * this.u.x, 0, from * this.u.z, left * this.u.x, 0, left * this.u.z, k);
    if (verdict === HIT_CRASH && RACE_TUNE.offCourse === 'stop') verdict = HIT_SCRAPE;
    this.share(Math.max(0, left));
    if (verdict === HIT_NONE) return false;
    // Lost straight ahead: square on, so a coin picks the engine it is felt in.
    this.lossX = cut * this.u.x;
    this.lossZ = cut * this.u.z;
    return this.score(v, verdict, cut, cut, why);
  }

  /**
   * A hit scored: a crash wrecks the hull (the game's own path takes the vehicle away and throws the rider, no harder
   * than `flingMost`); a scrape costs hull past `hitLoss` down to the wear floor, cuts the throttle and the boost for a
   * moment and kicks the travel's lag. True when the hull was wrecked.
   */
  private score(v: Vehicle, verdict: number, impact: number, drop: number, why: 'contact' | 'face' | 'climb' | 'wall'): boolean {
    this.sImpact = impact;
    this.sDrop = drop;
    return this.scoreKept(v, verdict, why);
  }
  /** What a hit scored costs, read from `sImpact` and `sDrop` (a wall's touch hands its numbers over in fields, never as arguments). */
  private sImpact = 0.5;
  private sDrop = 0.5;
  private scoreKept(v: Vehicle, verdict: number, why: 'contact' | 'face' | 'climb' | 'wall'): boolean {
    const impact = this.sImpact;
    const drop = this.sDrop;
    const tune = RACE_TUNE;
    this.lastHit.kind = verdict === HIT_CRASH ? 'crash' : why === 'contact' ? 'scrape' : why;
    this.lastHit.loss = impact;
    this.lastHit.drop = drop;
    this.lastHit.at = this.steps;
    if (verdict === HIT_CRASH) {
      v.justHit = Math.max(v.justHit, impact);
      v.raceWreck();
      this.boosting = false;
      return v.destroyed;
    }
    v.justHit = Math.max(v.justHit, Math.min(20, impact));
    // The engines take most of a scrape (a part of the struck side; a bike's one engine) and the hull the rest, never
    // under its floor.
    const past = impact - tune.hitLoss;
    v.raceHurt(past * tune.scrapeHull * ENGINE_TUNE.hullShare, tune.wearFloor);
    const side = hitSide(this.lossX, this.lossZ, -Math.cos(this.heading), Math.sin(this.heading), this.rng);
    damagePart(this.engines, side, past * ENGINE_TUNE.scrapePart, this.rng);
    this.cut = tune.scrapeCut;
    this.kick = tune.kickTime;
    this.boosting = false;
    this.charge = 0;
    return false;
  }

  /** The race walls this hull meets, for the console (`race()`): whose, how many, the nearest and the last met. Allocates, never called in a frame. */
  wallsReport(v: Vehicle): Record<string, unknown> {
    const wm = COURSE_TUNE.walls;
    const set = wm === 'off' ? null : wm === 'racing' ? (this.deps.walls?.all ?? null) : this.walls;
    const source = wm === 'off' ? 'off' : set === null ? 'none' : wm === 'racing' ? 'racing' : 'run';
    if (!set) return { mode: wm, source, count: 0, nearest: null, lastMet: null };
    let best = Infinity;
    let at = -1;
    for (let i = 0; i < set.n; i++) {
      const ex = set.bx[i] - set.ax[i];
      const ez = set.bz[i] - set.az[i];
      const l2 = ex * ex + ez * ez;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((v.pos.x - set.ax[i]) * ex + (v.pos.z - set.az[i]) * ez) / l2)) : 0;
      const d = Math.hypot(set.ax[i] + ex * t - v.pos.x, set.az[i] + ez * t - v.pos.z);
      if (d < best) {
        best = d;
        at = set.wallOf[i];
      }
    }
    const named = (i: number) => (i >= 0 && set.walls[i] ? `${set.walls[i].name} (${set.walls[i].track})` : null);
    return {
      mode: wm,
      source,
      count: set.walls.length,
      nearest: at >= 0 ? { wall: named(at), metres: Number(best.toFixed(2)) } : null,
      lastMet: this.lastWallKind ? { wall: named(this.lastWallIdx), kind: this.lastWallKind, into: Number(this.lastWallLoss.toFixed(2)), stoppedAt: [Number(this.lastWallX.toFixed(2)), Number(this.lastWallZ.toFixed(2))], stepsAgo: this.steps - this.lastWallAt } : null,
    };
  }

  /** The engines in numbers, for the console (`__debug.engines()`, `race()`); allocates, never called in a frame. */
  enginesReport(): Record<string, unknown> {
    const e = this.engines;
    const r2 = (n: number) => Number(n.toFixed(2));
    return {
      engines: e.sides,
      parts: e.parts.map((p, i) => ({ part: enginePartName(e.sides, i), damage: r2(p.out ? 1 : p.d), burning: p.fire > 0 ? r2(p.fire) : 0, out: p.out })),
      pull: r2(e.pull),
      topShare: r2(e.top),
      limp: e.limp,
      boostAllowed: e.boostOk,
      repairing: e.repairing >= 0 ? enginePartName(e.sides, e.repairing) : null,
      repairHeld: r2(e.held),
      repairRate: r2(this.handling.repairRate),
      thrust: e.sides === 1 ? [r2(e.thrust[0])] : [r2(e.thrust[0]), r2(e.thrust[1])],
      bands: e.sides === 1 ? [sideBand(e, 0)] : [sideBand(e, 0), sideBand(e, 1)],
      meanDamage: r2(e.mean),
    };
  }

  /** The drive in numbers, for the console (`__debug.race()`); allocates, never called in a frame. */
  report(v: Vehicle): Record<string, unknown> {
    // A knob moved since the last step: the handling it asks for, as the next step would build it, so the console says
    // what is in force rather than what was.
    if (this.gen !== RACE_GEN.n) this.resolve(v);
    const h = this.handling;
    const r2 = (n: number) => Number(n.toFixed(2));
    const A = thrustA(h.t75);
    const c = speedOf(this.T, h.V, A);
    const b = boostOf(this.B, h.BT, RACE_TUNE.boostHalf);
    return {
      kind: this.kind,
      mode: this.modes ? this.mode : null,
      active: this.active,
      paused: this.paused,
      plannedSteps: this.planned,
      levels: { ...this.levels },
      condition: this.condition,
      handling: { V: r2(h.V), plainTop: r2(this.plainTop()), boostTop: r2(this.boostTop()), cap: r2(h.cap), t75: r2(h.t75), tau: r2(h.tau), turnResponse: r2(h.turnResponse), brake: r2(h.brake), coolSeconds: r2(h.coolSeconds), ride: h.ride, band: h.band },
      T: r2(this.T),
      B: r2(this.B),
      charge: r2(this.charge),
      heat: r2(this.heat),
      boosting: this.boosting,
      overheated: this.locked,
      parts: { curve: r2(c), boost: r2(b), push: r2(this.p), over: r2(this.over) },
      speed: r2(this.h),
      kmh: Math.round(Math.abs(this.h) * 3.6),
      tau: r2(h.tau * this.slideMul),
      heading: Number(this.heading.toFixed(4)),
      yawRate: r2(this.w),
      bank: r2(this.bank),
      lean: r2(this.lean),
      pitch: r2(this.pitch),
      driven: RACE_TUNE.handling,
      hold: { rule: RACE_TUNE.hold, fall: r2(this.fallNow()), grip: RACE_TUNE.hold === 'firm' ? null : RACE_TUNE.looseGrip, kept: RACE_TUNE.hold === 'firm' ? null : r2(Math.max(0, this.keep)), vy: r2(this.vy) },
      overLine: r2(this.overLine),
      airborne: this.airborne,
      lookAhead: { reach: r2(this.reach), farRayTaken: this.rayTaken, latticeReads: this.ring.reads },
      bridge: { span: r2(this.span), lift: r2(this.bridgeLift), on: RACE_TUNE.bridge },
      // The race drawer's tracker and deck: the drawn road the hull is on, and the deck there (the bridge's height the far ray reads ahead).
      track: this.track.on ? { track: this.track.track, path: this.track.path, edge: this.track.edge, sample: this.track.sample, along: r2(this.track.arc), kept: this.tracker.kept, found: this.tracker.found, lost: this.tracker.lost } : { on: false, kept: this.tracker.kept, found: this.tracker.found, lost: this.tracker.lost },
      deck: { mode: COURSE_TUNE.deck, here: Number.isFinite(this.track.deck) ? r2(this.track.deck) : null, farRayTookBridge: this.deckRay },
      slope: { degrees: r2(this.slopeTheta / D2R), push: r2(this.p) },
      nudge: { on: RACE_TUNE.nudge, near: this.near.n, stick: r2(this.nudged), reach: RACE_TUNE.nudgeReach },
      lastHit: this.lastHit.kind ? { ...this.lastHit, loss: r2(this.lastHit.loss), drop: r2(this.lastHit.drop), stepsAgo: this.steps - this.lastHit.at } : null,
      walls: this.wallsReport(v),
      lookAheadSteepCap: RACE_TUNE.aheadSteepCap,
      hull: r2(v.hp),
      wearFloor: RACE_TUNE.wearFloor,
      engines: this.enginesReport(),
      raceBox: v.spec.raceBox ?? null,
      raceBoxOn: !!v.raceBoxCollider?.isEnabled(),
    };
  }
}

/** The part names the console and the display use: the engine, then top, middle or bottom. */
export function enginePartName(sides: number, i: number): string {
  const engine = sides === 1 ? 'engine' : i < 3 ? 'left engine' : 'right engine';
  return `${engine}, ${['top', 'middle', 'bottom'][i % 3]} part`;
}

/** The drive for a vehicle spawned as a pod or a bike, attached at once (nothing is awaited after `new Vehicle`); null for anything else. */
export function attachRace(v: Vehicle, drive: 'pod' | 'bike' | null, deps: RaceDeps, pod?: PodShape): RaceDrive | null {
  if (!drive) return null;
  const race = new RaceDrive(drive, deps, pod);
  v.race = race;
  return race;
}

/**
 * The rider's throw off a hull blown up under them, written into `vel` (the hull's own velocity as it went): a hull the
 * race drive held is wrecked before its body has slowed, however it came to be wrecked, so the throw is held to
 * `flingMost`, never the hull's own hundreds of metres a second. Any other hull's is left as it is.
 */
export function raceFling(v: Vehicle, vel: THREE.Vector3): THREE.Vector3 {
  if (v.raceDriven && vel.length() > RACE_TUNE.flingMost) vel.setLength(RACE_TUNE.flingMost);
  return vel;
}

/**
 * Whether the living are held (nothing new stood or put away): the hull a drive holds racing faster than the hold asks
 * (`RACE_TUNE.livingAbove`, `holdLiving`), or a timed run standing (`inRun`), whatever the speed and with the hull down
 * after a crash too. A run's course was warmed and compiled behind its curtain, and the body stood beside it as it
 * passes is a clone and a compile on a live frame: a bike's plain top sits just under `livingAbove`, and its lap round
 * the TEST course built seventeen programs of the people and creatures stood as it went.
 */
export function holdsLiving(v: Vehicle | null, inRun = false): boolean {
  const how = RACE_TUNE.holdLiving;
  if (how === 'never' || !RACE_TUNE.on) return false;
  if (inRun) return true;
  if (!v?.raceDriven) return false;
  if (how === 'always') return true;
  return Math.abs(v.speed) > RACE_TUNE.livingAbove;
}
