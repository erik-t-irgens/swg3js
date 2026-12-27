// The murk of a world's places, as one kept record: the three numbers of the owner's sliders, the weather's level, and the map that
// says how much extra air lies at the ground of each place and where that ground stands. The maker of the map (`murkMap.ts`, and
// `murkHere.ts` for the weather's level) writes it; the haze's compute reads it (`murkNodes.ts`); the sliders write their own three
// numbers and nothing else (`airDials.ts`).
//
// The rule every reader keeps: there is murk only where `MURK.on` is true and `MURK.underWater` is not. Otherwise the strength is
// nought whatever the slider says, and the haze is the clear air's alone.
//
// Pure: no three, no DOM.
import { NATURAL, type Natural } from './murkNatural.ts';

/** Points along each side of the map, the same for every world, so the two pictures and the program that reads them are made once. */
export const MURK_POINTS = 769;
/** Metres between two points: at 64 an edge 200 m wide comes out within a tenth of the thickest murk, at 128 within a quarter. */
export const MURK_METRES = 64;
/** The weather's levels, the clear day first. */
export const MURK_LEVELS = 5;

/** Where each slider starts. */
export const MURK_START = {
  /** The owner's choice: half of what SWG gives a place over its world's commonest ground (1 is all of it). */
  strength: 0.5,
  /** Metres over which one place's murk passes into the next one's: the owner's "from about 200 m". */
  edgeM: 200,
  /** Metres from the ground to where the layer ends: low enough that the hills round a swamp stand clear over it. */
  heightM: 300,
};
/** What each slider may be moved to, least and most. */
export const MURK_RANGE = {
  strength: [0, 2],
  edgeM: [100, 1000],
  heightM: [100, 1000],
} as const;

export interface Murk {
  /** Whether a map of this world's places stands. False on a world with none, in space, and until the map is made. */
  on: boolean;
  /** Whether the eye is under water, where no murk is drawn. */
  underWater: boolean;
  /** The sliders' numbers, each held to its range by whoever sets it. The edge is worked into the map; the other two touch no map. */
  strength: number;
  edgeM: number;
  heightM: number;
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
   * `high`: that of level 4; the surface's height in metres (the ground's, or the water's where that stands higher); nought; nought.
   */
  readonly low: Uint16Array;
  readonly high: Uint16Array;
  /** Moves by one each time the arrays were written again: a reader that laid them lays them whole again, and never at another time. */
  version: number;
  /** A trial's own way of laying it (`murkNatural.ts`); without one it is laid by the numbers above alone. */
  natural?: Natural | null;
}

/** The record in force. One for the page: a world that comes writes its own map over the last one's. */
export const MURK: Murk = {
  on: false,
  underWater: false,
  strength: MURK_START.strength,
  edgeM: MURK_START.edgeM,
  heightM: MURK_START.heightM,
  levels: new Float64Array([1, 0, 0, 0, 0]),
  midX: 0,
  midZ: 0,
  metres: MURK_METRES,
  low: new Uint16Array(MURK_POINTS * MURK_POINTS * 4),
  high: new Uint16Array(MURK_POINTS * MURK_POINTS * 4),
  version: 0,
  natural: NATURAL,
};
