// A trial, on this branch alone: the haze of a world's places laid as haze, thin and wide with torn edges and gaps in it, beside the way it
// was. This file holds what it is told: which way is drawn, each part's number and whether the part is on. What is worked out while a world
// loads is `murkNaturalMap.ts`', what is worked out as the haze is drawn is `murkNaturalCard.ts`'.
//
// Nothing leans on it. Without the record's `natural` (`murkApi.ts`) the haze of the places is what it was, and with that haze off the air's
// own and what the weather adds to it stand alone, as they would if the places had none.
//
// Pure: no three, no DOM, and it imports nothing.

/** The ways the haze of the places is drawn: none at all; as it was; and as this trial has it. */
export const HAZE_OFF = 0;
export const HAZE_BEFORE = 1;
export const HAZE_NATURAL = 2;

/** From here on the sight in the thickest of it is held by nothing, km. */
export const NATURAL_NO_LIMIT_KM = 20.5;

/** Where each number starts. */
export const NATURAL_START = {
  /** Metres over which one place's haze passes into the next one's: wide enough that no border is seen from the air. */
  edgeM: 800,
  /** How far the wind has pulled the edge about, metres: a straight side wanders and a corner is gone, and a swamp still stands where it stands. */
  tornM: 400,
  /** Metres of ground round about that the haze lies level over: it fills the hollows and no longer climbs a hill's side. */
  settleM: 1000,
  /** Metres from the settled ground to where it ends: taller than the way it was, as thin air is. */
  heightM: 450,
  /** Km one sees at the least in the thickest of it: under about one it would be fog. */
  sightKm: 2,
  /** How much of it a gap takes away. */
  patches: 0.5,
  /** Km from one bank to the next: from the air anything under half a km fades and wanders. */
  sizeKm: 1.5,
  /** How fast the banks go: 1 is the wind the lowest clouds go by. */
  drift: 1,
};
export type NaturalNumber = keyof typeof NATURAL_START;
/** What each number may be moved to, least and most. The sight's most is no limit at all. */
export const NATURAL_RANGE: Readonly<Record<NaturalNumber, readonly [number, number]>> = {
  edgeM: [100, 1500],
  tornM: [0, 800],
  settleM: [0, 3000],
  heightM: [100, 1000],
  sightKm: [0.5, NATURAL_NO_LIMIT_KM],
  patches: [0, 1],
  sizeKm: [0.5, 4],
  drift: [0, 3],
};
/** The parts that can be left out one by one. A part left out is as the haze of the places was. `outside` is the coarse land past the playable one, averaged. */
export const NATURAL_PARTS = ['edge', 'torn', 'settled', 'outside', 'tall', 'limited', 'patchy', 'drifts'] as const;
export type NaturalPart = (typeof NATURAL_PARTS)[number];

export interface Natural {
  /** The way asked for. */
  way: number;
  edgeM: number;
  tornM: number;
  settleM: number;
  heightM: number;
  sightKm: number;
  patches: number;
  sizeKm: number;
  drift: number;
  edge: boolean;
  torn: boolean;
  settled: boolean;
  outside: boolean;
  tall: boolean;
  limited: boolean;
  patchy: boolean;
  drifts: boolean;
  /** Whether the map that lies in the record is this trial's own (`murkMap.ts`' `MurkMaker` writes it): the way on the screen changes when its map is there and not before. */
  laid: boolean;
  /**
   * What the frame drew with, written by `murkNaturalCard.ts` and read by its twin: the most extra air there can be, per km (under nought:
   * as much as there is); how much a gap takes; how far the top is raised or lowered, metres; what a metre is of the banks' picture; and how
   * far the banks have gone from where their picture begins, metres.
   */
  most: number;
  thin: number;
  topM: number;
  each: number;
  goneX: number;
  goneZ: number;
  /**
   * The drift the last frame carried them at, and how far they lie from where the wind alone would have them at that drift, metres: a slider
   * moved changes how large they are or how fast they go, never where they stand. No number while nothing was drawn in this world: they lie
   * then where the wind has them, the same for every player.
   */
  went: number;
  asideX: number;
  asideZ: number;
}

/** The record in force, one for the page. The last nine are fractions from the start, so a frame that writes them makes nothing. */
export const NATURAL: Natural = {
  way: HAZE_NATURAL,
  ...NATURAL_START,
  edge: true,
  torn: true,
  settled: true,
  outside: true,
  tall: true,
  limited: true,
  patchy: true,
  drifts: true,
  laid: false,
  most: -0.5,
  thin: 0.5,
  topM: 0.5,
  each: 0.5,
  goneX: 0.5,
  goneZ: 0.5,
  went: Number.NaN,
  asideX: 0.5,
  asideZ: 0.5,
};
