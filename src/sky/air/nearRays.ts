// A trial, for the owner to judge by pictures: the haze's near cells. A finer grid of the air from half a metre to where the sun's near
// shadow maps end, in which each cell asks those maps how much of the sun reaches it, so a tree, an arch or a house keeps the light out of
// the air behind it. The far cells (`airTables.ts`' `hazeLight`) are worked as ever and hold everything else: the light of the air itself,
// the clouds' shade and the land's. Both are summed into the one volume every reader has, its near slices laid finer than the far ones.
//
// Here stand the trial's numbers, the rule of the slices, and the sun whose maps are read (`sun.ts` hands it over as it is made). Pure: no
// three's build here.

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The trial's numbers. All but the counts are read each frame; the counts make the volume again before the next one. */
export const NEAR_RAYS = {
  /** Whether the near cells stand at all. Off, the haze is worked as it is without them, at its own size. */
  on: true,
  /**
   * How strongly the lit air shows where part of the air round about is in shade, 1 what the light itself does. It multiplies the light the
   * sun sends straight through such air, and never the air: nothing behind it is dimmed more, and air with no shade about it (an open
   * field) stays at 1 whatever this says, so a clear day does not turn to fog.
   */
  strength: 1,
  /**
   * Which lit air the strength puts light on: 0 all of it where shade stands about, 1 only as far as it is brighter than the mean of the air
   * round it, so a lane between two trunks shows and a wide lit clearing does not mist over.
   */
  lanes: 0,
  /** The share of that added light sent evenly every way in place of forward, as the haze sends it: 0 the haze's own. */
  even: 0,
  /** Columns and rows over the screen, and slices from half a metre to the maps' end. Columns times rows a whole number of 64s. */
  cols: 160,
  rows: 90,
  slices: 64,
  /** The most of the near shade that is taken: 1 all of it, 0 none (to see what the finer grid does alone). */
  shade: 1,
  /** How wide a cell looks at the maps, in cells: 1 its own width, 2 as far as its neighbours' middles, which lays the edges smooth. */
  wide: 2,
  /** Metres round a place over which it is asked whether shade stands about it, and the share of its distance added to them. */
  aboutM: 10,
  aboutShare: 0.1,
};

/** Where the first near slice ends, metres: nearer than this the air is nothing to see. */
export const NEAR_FROM_M = 0.5;
/** The far slices, laid from the maps' end to the volume's reach. */
export const NEAR_FAR_SLICES = 48;
/** Looks at the shadow maps a cell, spread over its width, its height and its depth. */
export const NEAR_TAPS = 8;
/** The grid that is told how much shade stands round about, and its looks a cell. Columns times rows a whole number of 64s. */
export const NEAR_ABOUT = [32, 20, 16] as const;
export const NEAR_ABOUT_TAPS = 24;

/** The sun whose near maps are read: three's cascade node and the light it stands for (`sun.ts`), null before there is one. */
export const NEAR_SUN: { node: Any; light: Any } = { node: null, light: null };
