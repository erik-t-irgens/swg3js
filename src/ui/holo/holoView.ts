// What the hologram display is drawn from: one plain record the game fills in place, so the display is a drawing of numbers
// and reaches for nothing. Every share runs 0 to 1, and NaN is "there is none of this" and not "it is empty".
//
// Directions are radians. A heading is the game's own (0 along +z, growing toward +x), and places are the game's own frame;
// the plate turns with you, so nothing here is in the map's raw frame.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts`.
import type { Object3D, Quaternion } from 'three';
import type { HoloHouses } from './holoHouses.ts';
import type { HurtPlaces } from './holoHurt.ts';
import type { HoloLand } from './holoLand.ts';

/** The sights: which gun you hold is read off the shape round the middle of the screen. */
export const SIGHT_NONE = 0;
export const SIGHT_FORCE = 1;
export const SIGHT_PISTOL = 2;
export const SIGHT_CARBINE = 3;
export const SIGHT_RIFLE = 4;
export const SIGHT_SCATTER = 5;
export const SIGHT_HEAVY = 6;
/** What a gun is looked through: nothing, a dot, a rifle's scope, a long one's, a disruptor's. */
export const SCOPE_NONE = 0;
export const SCOPE_DOT = 1;
export const SCOPE_RIFLE = 2;
export const SCOPE_LONG = 3;
export const SCOPE_DISRUPTOR = 4;

/** What a mark on the map is. */
export const DOT_FOE = 0;
export const DOT_FRIEND = 1;
export const DOT_OTHER = 2;
export const DOT_RIDER = 3;
/** A contact's row: x, y and z in the game's frame, what it is, and whether it is the one you have picked. */
export const DOT_STRIDE = 5;
export const DOTS_MOST = 48;

/** A service's row on the map: x, z, and which mark it has. */
export const PLACE_STRIDE = 3;
export const PLACE_BANK = 0;
export const PLACE_PORT = 1;
export const PLACE_OTHER = 2;

/** A row of a course's line: x, z and half the road's width. */
export const ROAD_STRIDE = 3;

/** The class's abilities, as `Kit` has them (`src/combat/kit.ts`). */
export interface HoloKit {
  readonly id: string;
  readonly slots: readonly { readonly key: string; readonly name: string; readonly cost: string }[];
  readonly resource: { readonly value: number; readonly max: number } | null;
  slotActive(i: number): boolean;
  slotCooldown(i: number): number;
}

/** One waypoint placed in the world, as `PlacedMark` has it (`src/world/waypointPlace.ts`). */
export interface HoloMark {
  readonly name: string;
  readonly colour: string;
  readonly tracked: boolean;
  readonly kind: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly d: number;
}

/** The grapple's own record, as the display before this one keeps it (`HudGrappleMark` in `hud.ts`). */
export interface HoloHook {
  readonly enabled: boolean;
  readonly shows: boolean;
  readonly held: boolean;
  readonly next: boolean;
  readonly vehicle: boolean;
  readonly flash: number;
  readonly onScreen: boolean;
  readonly x: number;
  readonly y: number;
  readonly anchorOn: boolean;
  readonly ax: number;
  readonly ay: number;
  readonly ropeUsed: number;
}

const NONE = new Float64Array(0);

/**
 * The record itself. A class and not a plain object written out in braces: one of those with a hundred and twenty-eight names or
 * more is kept by the engine in a way that makes a number of every fraction written into it, and the game writes some forty a frame.
 */
export class HoloView {
  /** `SEAT_FOOT`, `SEAT_SHIP` or `SEAT_RIDE`. */
  seat = 0;
  /**
   * Where you are, in the game's frame, and which way the map is turned: the way you look on foot, the craft's nose at its
   * controls. `facing` is the way your own body faces, which on foot need not be the way you look.
   */
  x = 0.5;
  y = 0.5;
  z = 0.5;
  heading = 0.5;
  facing = 0.5;

  // --- the body
  hp = 1;
  stamina = NaN;
  tired = false;
  /** Under water: what is left of a breath. NaN on dry land. */
  breath = NaN;
  kit: HoloKit | null = null;
  /** Each slot's mark (`hudIcons.ts`), in the kit's order, written when the kit's slots change. */
  slotIcons: string[] = [];
  /** And the key that fires it, as it is bound. */
  slotKeys: string[] = [];

  // --- the hands
  /** What is in them, in words, and a saber's stance or ''. Shown when it changes. */
  weapon = '';
  style = '';
  /** The held models themselves. */
  right: Object3D | null = null;
  left: Object3D | null = null;
  saber = false;
  /** A blade out of both its ends. */
  staff = false;
  /** How far its blade is out, and the stance's tilt in degrees clockwise from upright. */
  blade = 0;
  tilt = 0.5;

  // --- the sight
  sight = 0;
  /** How far the shot may stray, in pixels from the middle. */
  spread = 7.5;
  charge = 0;
  /** What a gun says of itself where it does (`gunReading`), NaN where it does not: its heat, a vent under way and its good moment, its rounds. */
  heat = NaN;
  vent = NaN;
  ventFrom = NaN;
  ventTo = NaN;
  rounds = NaN;
  roundsMost = NaN;
  /** A reload under way, 0 to 1, or NaN. */
  reload = NaN;
  /** What the gun is looked through (`SCOPE_*`), whether it is at the eye, how much closer it sees, the breath left, how far a slug falls (the tangent for each metre off) and how far off what it points at is (m, NaN for nothing). */
  scope = 0;
  scoped = false;
  zoom = 1.5;
  /** The dots of the screen a tangent of one is across, as the view now stands. */
  focal = 900.5;
  breathHeld = 1.5;
  drop = 0.5;
  range = NaN;
  /** The keys it is worked by, in words, while they are still being said; or ''. */
  scopeKeys = '';
  hook: HoloHook | null = null;
  /** What it would bite is bare ground, which counts nearly everywhere out of doors and so goes unsaid. */
  hookGround = false;
  /** How much rope is out, in metres, while there is any. */
  rope = 0;

  // --- whoever the sight is on
  who = false;
  whoKey = 0;
  whoName = '';
  /** Over their head, on the screen. */
  whoX = 0.5;
  whoY = 0.5;
  whoHp = NaN;
  /** One of yours; or something you could fight. Neither is somebody going about their day. */
  whoFriend = false;
  whoFoe = true;
  /** The sight is on them now, and not a moment ago. */
  whoAimed = false;

  // --- the craft
  craft = '';
  own: Object3D | null = null;
  /** The craft as the eye sees it turned, and the target the same. */
  ownTurn: Quaternion | null = null;
  /** Where it is hurt, for a craft that has parts. */
  ownHurt: HurtPlaces | null = null;
  hull = 1;
  /** Fore and aft. */
  shield: Float64Array = new Float64Array(2).fill(NaN);
  armour: Float64Array = new Float64Array(2).fill(NaN);
  /** Metres a second: now, its plain top, and what the gauge's end stands for. */
  speed = 0.5;
  top = 1.5;
  most = 1.5;
  boosting = false;
  boost = NaN;
  /** An engine's heat, 0 cold to 1, or NaN for a craft with none; and whether it has shut itself down. */
  engineHeat = NaN;
  locked = false;
  /** One word about the craft, shown when it changes, and whether it is a warning. */
  state = '';
  stateBad = false;
  /** Parts in trouble, the worst first: their names and what is left of each. */
  parts = 0;
  partName: string[] = ['', '', ''];
  partLeft: Float64Array = new Float64Array(3);
  /** The flight's own marks: the nose from the middle of the window, the guns from the nose, and how far you have rolled. */
  flying = false;
  ox = 0.5;
  oy = 0.5;
  cx = 0.5;
  cy = 0.5;
  roll = 0.5;
  leadOn = false;
  leadX = 0.5;
  leadY = 0.5;
  /** The shot is good. */
  onLead = false;
  gunReady = 1;
  gunsDown = 0;

  // --- whoever you have picked, from a craft
  target = false;
  targetKey = 0;
  targetName = '';
  targetModel: Object3D | null = null;
  targetTurn: Quaternion | null = null;
  targetHurt: HurtPlaces | null = null;
  targetX = 0.5;
  targetY = 0.5;
  targetBehind = false;
  targetSize = 0.5;
  targetRange = 0;
  targetFriend = false;
  /** Somebody to fight; neither that nor a friend is whoever you look at from a saddle, going about their day. */
  targetFoe = true;
  targetActive = true;
  targetShield = NaN;
  targetArmour = NaN;
  targetHull = NaN;

  // --- the map
  /** Whether there is ground to show: none in space or in a dungeon. */
  ground = false;
  land: HoloLand | null = null;
  /** How bright the ground about you is, by day and by what it is made of: 0 at night or under a roof, 1 for sand at noon. */
  bright = 0.5;
  /** What stands on it, by its own shape. */
  houses: HoloHouses | null = null;
  /** Metres to its rim. */
  reach = 200;
  planet = '';
  /** What is cut into the far and the near rim beside each other when the plate lies down. */
  region = '';
  /** Your place in the map window's own two numbers, or NaN. */
  locX = NaN;
  locZ = NaN;
  city = '';
  weather = '';
  clock = '';
  held = '';
  marks: { readonly count: number; readonly marks: readonly HoloMark[] } | null = null;
  /** What the map window guides you to, or NaN: a dashed line over the ground to it. */
  guideX = NaN;
  guideZ = NaN;
  places: Float64Array = NONE;
  placeN = 0;
  /** City outlines: each a closed line of x, z pairs, and whether players may not build in it. */
  outlines: readonly { readonly pts: Float64Array; readonly bad: boolean }[] = [];
  dots: Float64Array = new Float64Array(DOTS_MOST * DOT_STRIDE);
  dotN = 0;

  // --- a race
  racing = false;
  /** Its words, as the race block has them; the place is nought when you race alone. */
  place = 0;
  placeOf = 0;
  lap = '';
  time = '';
  split = '';
  splitGood = true;
  count = '';
  note = '';
  course = '';
  road: Float64Array = NONE;
  roadN = 0;
  roadLoop = false;
  /** How far along it each of its points is, the whole of it last (m), and how far along each gate is, in their order. */
  roadAlong: Float64Array = NONE;
  roadGates: Float64Array = NONE;
  /** Whether it is a road somebody drew, and not the straight ways from gate to gate; and the gate to cross next, -1 for none. */
  roadDrawn = false;
  roadNext = -1;
  /** The next gate: its middle and half its width, or NaN. */
  gateX = NaN;
  gateZ = NaN;
  gateHalf = NaN;

  constructor() {
    this.bright = 0;
  }
}

export function makeHoloView(): HoloView {
  return new HoloView();
}

/** One more thing on the map, or nothing once it is full. */
export function addDot(v: HoloView, x: number, y: number, z: number, kind: number, picked: boolean): void {
  if (v.dotN >= DOTS_MOST) return;
  const o = v.dotN++ * DOT_STRIDE;
  v.dots[o] = x;
  v.dots[o + 1] = y;
  v.dots[o + 2] = z;
  v.dots[o + 3] = kind;
  v.dots[o + 4] = picked ? 1 : 0;
}
