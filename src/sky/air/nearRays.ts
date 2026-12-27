// A trial, for the owner to judge by eye: the haze's near cells. A finer grid of the air from half a metre to where the sun's near
// shadow maps end, in which each cell asks those maps how much of the sun reaches it, so a tree, an arch or a house keeps the light out of
// the air behind it. The far cells (`airTables.ts`' `hazeLight`) are worked as ever and hold everything else: the light of the air itself,
// the clouds' shade, the land's and the murk of the places. Both are summed into the one volume every reader has, its near slices laid
// finer than the far ones.
//
// Here stand the trial's numbers, the rule of the slices, and the sun whose maps are read (`sun.ts` hands it over as it is made). Pure: no
// three's build here.

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The trial's numbers. All but the counts are read each frame; the counts make the volume again before the next one. */
export const NEAR_RAYS = {
  /** Whether the near cells stand at all. Off, the haze is worked as it is without them, at its own size. */
  on: true,
  /**
   * How strong the shafts are, told as a sight: as strong as they would be in air one sees this many km through, on every world alike.
   * 5 is the owner's pick by hand. 0 is the air as it is. It multiplies the light the sun sends straight through lit air with shade
   * about it, and never the air: nothing behind it is dimmed more, and an open field stays as it is, so a clear day does not turn to fog.
   * Air already that thick, by its own haze or by a place's murk, gets nothing put on.
   */
  sightKm: 5,
  /** What that comes to as times the light of the air as it is, for this frame (`airTables.ts` writes it, the panel tells it). */
  strength: 1,
  /** How much of the first sun's shade the near cells ask for this frame: nought by night and with Shadows off, when no shaft can stand (written and told as `strength` is). */
  sun: 0,
  /** Columns and rows over the screen, slices from half a metre to the maps' end, and slices from there to the volume's reach. Columns times rows a whole number of 64s. */
  cols: 160,
  rows: 90,
  slices: 32,
  farSlices: 48,
  /** How wide a cell looks at the maps, in cells: 1 its own width, 2 as far as its neighbours' middles, which lays the edges smooth. */
  wide: 2,
  /** Metres round a place over which it is asked whether shade stands about it, and the share of its distance added to them. */
  aboutM: 10,
  aboutShare: 0.1,
};

/** Where the first near slice ends, metres: nearer than this the air is nothing to see. */
export const NEAR_FROM_M = 0.5;
/** The grid that is told how much shade stands round about, and its looks a cell. Columns times rows a whole number of 64s. */
export const NEAR_ABOUT = [32, 20, 16] as const;
export const NEAR_ABOUT_TAPS = 24;

/** The sun whose near maps are read: three's cascade node and the light it stands for (`sun.ts`), null before there is one. */
export const NEAR_SUN: { node: Any; light: Any } = { node: null, light: null };
