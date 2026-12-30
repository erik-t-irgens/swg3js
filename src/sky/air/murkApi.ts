// The murk of a world's places, as one kept record: the owner's sliders, the weather's level, the map that says how much extra air lies at
// the ground of each place and where that ground stands, and what the last frame drew of it. The maker of the map (`murkMap.ts`, and
// `murkHere.ts` for the weather's level) writes the map; the sliders write their own numbers and nothing else (`airDials.ts`); the haze's
// compute reads it all and writes what it drew with (`murkNodes.ts`), for the same rule in numbers.
//
// The rule every reader keeps: there is murk only where `MURK.on` is true and `MURK.underWater` is not. Otherwise the strength is
// nought whatever the slider says, and the haze is the clear air's alone.
//
// Pure: no three, no DOM.

/** Points along each side of the map, the same for every world, so the two pictures and the program that reads them are made once. */
export const MURK_POINTS = 769;
/** Metres between two points: the edge between two places is a dozen of them wide. */
export const MURK_METRES = 64;
/** The weather's levels, the clear day first. */
export const MURK_LEVELS = 5;

/** The sight from here on is held by nothing: the slider's end, km; and the most extra air there may be then, per km, which is as good as any amount. */
export const MURK_NO_LIMIT_KM = 20.5;
export const MURK_NO_LIMIT = 1_000_000.5;

/** Where each slider starts. A part is left out by its slider at nought. */
export const MURK_START = {
  /** The owner's choice: half of what SWG gives a place over its world's commonest ground (1 is all of it). */
  strength: 0.5,
  /** Metres over which one place's murk passes into the next one's: wide enough that no border is seen from the air. */
  edgeM: 800,
  /** How far the wind has pulled that edge about, metres: a straight side wanders and a corner is gone, and a swamp still stands where it stands. */
  tornM: 400,
  /** Km of ground round about that it lies level over: it fills the hollows and does not climb a hill's side. */
  settleKm: 1,
  /** Metres from the settled ground to where the layer ends: thin air reaches high, and the hills round a swamp still stand out of it. */
  heightM: 450,
  /** Km one sees in the thickest of it at the least: under about one it would be fog. */
  sightKm: 2,
  /** How much of it a gap between two patches takes away. */
  patches: 0.5,
  /** Km from one patch to the next: from the air anything under half a km fades and wanders. */
  sizeKm: 1.5,
  /** How fast the patches go: 1 is the wind the lowest clouds go by. */
  drift: 1,
};
/** What each slider may be moved to, least and most. The sight's most is no limit at all. */
export const MURK_RANGE = {
  strength: [0, 2],
  edgeM: [100, 1500],
  tornM: [0, 800],
  settleKm: [0, 3],
  heightM: [100, 1000],
  sightKm: [0.5, MURK_NO_LIMIT_KM],
  patches: [0, 1],
  sizeKm: [0.5, 4],
  drift: [0, 3],
} as const;

/** What the last frame drew the murk with, besides the map and the sliders (`murkNodes.ts`' `MurkHeld`). Fractions from the start, so a frame that writes them makes nothing. */
export interface MurkDrawn {
  /** The most extra air there can be, per km: what leaves the sight asked for. */
  most: number;
  /** What a metre is of the patches' picture, and how far the patches have gone from where it begins, metres. */
  each: number;
  goneX: number;
  goneZ: number;
  /**
   * The drift the patches were carried at, and how far they lie from where the wind alone would have them at that drift, metres: a slider
   * moved changes how large they are or how fast they go, never where they stand. No number while nothing was drawn in this world: they lie
   * then where the wind has them, the same for every player.
   */
  went: number;
  asideX: number;
  asideZ: number;
}
export const newDrawn = (): MurkDrawn => ({ most: MURK_NO_LIMIT, each: 0.5, goneX: 0.5, goneZ: 0.5, went: Number.NaN, asideX: 0.5, asideZ: 0.5 });

export interface Murk {
  /** Whether a map of this world's places stands. False on a world with none, in space, and until the map is made. */
  on: boolean;
  /** Whether the eye is under water, where no murk is drawn. */
  underWater: boolean;
  /** The sliders' numbers, each held to its range by whoever sets it (`MURK_START` says what each is). The edge, how far it is torn and how far the murk settles are worked into the map; the others touch no map. */
  strength: number;
  edgeM: number;
  tornM: number;
  settleKm: number;
  heightM: number;
  sightKm: number;
  patches: number;
  sizeKm: number;
  drift: number;
  /** How much of each weather level is in force, summing to 1. */
  readonly levels: Float64Array;
  /** Where the map's middle point stands in the game's frame, metres. */
  midX: number;
  midZ: number;
  /** Metres between two points. */
  metres: number;
  /**
   * The map, half floats, four numbers a point, `MURK_POINTS` a side. The point in column i of row j stands at x = midX + (i - 384) *
   * metres, z = midZ + (j - 384) * metres, in the game's own frame, so a picture made of the array as it stands (row 0 first) is read
   * at u = ((x - midX) / metres + 384.5) / 769, and the same for v with z. Past its edge the last points go on.
   *
   * `low`: the extra air at the surface for the weather's levels 0 to 3, per km, at a strength of 1.
   * `high`: that of level 4; the height in metres the murk lies on (the settled ground's, or water's where that stands higher); nought; nought.
   */
  readonly low: Uint16Array;
  readonly high: Uint16Array;
  /** Moves by one each time the arrays were written again: a reader that laid them lays them whole again, and never at another time. */
  version: number;
  readonly drawn: MurkDrawn;
}

/** A question about the haze at one place and its answer, in one record its asker keeps: a fraction handed to a call, or back from one, may be made a number of, and a frame makes none. */
export interface HazeHere {
  /** Asked: how high the place is, metres. */
  y: number;
  /** The murk there: its extra air at the surface, per km, and the height that lies on, metres. */
  extra: number;
  surface: number;
  /** All that a km of the haze there takes of a light. */
  thick: number;
}
/** That question (`hazeThick` of `murkNodes.ts`), handed to whoever loads nothing of the card's side. `x` and `z` are whole metres: 64 of them lie between two points of the map. */
export type HazeThick = (m: Murk, air: ArrayLike<number>, x: number, z: number, out: HazeHere) => void;

/** The record in force. One for the page: a world that comes writes its own map over the last one's. */
export const MURK: Murk = {
  on: false,
  underWater: false,
  ...MURK_START,
  levels: new Float64Array([1, 0, 0, 0, 0]),
  midX: 0,
  midZ: 0,
  metres: MURK_METRES,
  low: new Uint16Array(MURK_POINTS * MURK_POINTS * 4),
  high: new Uint16Array(MURK_POINTS * MURK_POINTS * 4),
  version: 0,
  drawn: newDrawn(),
};
