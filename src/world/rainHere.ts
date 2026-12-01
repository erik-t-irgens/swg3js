// Where rain falls, at the camera (pass 3, W2b part C, the cloud wave's item 4b): the one record the clouds' run writes each
// frame it runs (`src/sky/clouds/cloudRain.ts`, from the cloud map's JavaScript twin) and the weather reads (`weather.ts`), so
// the falling strength and the wet ground follow the cloud over the camera: rain under a raining cloud, none between cells.
//
// No imports and nothing but numbers: the weather reads it on every path, the clouds write it only on WebGPU with the clouds
// on, and a record the clouds have not written this second is not taken (the weather keeps today's rain by the level alone).
// Every field starts as a fraction (a field that will hold a fraction, started whole, is a number made at its first write).

/** The kinds of rain, by the types the climate gives the column (`RAIN_HERE.kind`). */
export const RAIN_NONE = 0;
export const RAIN_DRIZZLE = 1;
export const RAIN_STEADY = 2;
export const RAIN_SHOWERS = 3;
export const RAIN_KIND_WORDS = ['none', 'drizzle', 'steady rain', 'showers'] as const;

/** How long a write holds, seconds of the shared clock: past it the clouds are off, gone or between worlds, and today's rain stands. */
export const RAIN_HERE_STALE = 2;

export class RainHere {
  /** The shared second the clouds last wrote it at. */
  stamp = -1e12 + 0.5;
  /**
   * The factor on the weather's falling strength now: `1 + rainFollowsCloud · (share − 1)`, so 1 is today's (rain by the level
   * alone) and, at `rainFollowsCloud` 1, the share the cloud over the camera rains.
   */
  factor = 0.5;
  /** The share of today's strength the cloud over the camera rains, eased over `rainFade` (what `factor` follows). */
  share = 0.5;
  /** What the last read asked: its rate over `rainFull`, held to one. */
  target = 0.5;
  /** The rain rate at the camera (the map's second slice's r, summed over the layers and held to one), and its three kinds. */
  rate = 0.5;
  shower = 0.5;
  steady = 0.5;
  drizzle = 0.5;
  /** The largest kind (`RAIN_NONE` to `RAIN_SHOWERS`) over the camera, and the most rate on the ring round it and its kind: rain coming. */
  kind = 0;
  coming = 0.5;
  comingKind = 0;
  /** Reads taken since the world arrived. */
  reads = 0;
  /**
   * Pass 3, W2b fixer (part C's checker, item 6): how many frames the clouds have written it (every frame they run). The weather
   * takes the factor only while this moves (`weather.ts`' `fallHere`), so with the shared clock held and the clouds then switched
   * off the stamp no longer stands fresh for ever; the stamp is put back at an arrival and between worlds too.
   */
  writes = 0;
}

export const RAIN_HERE = new RainHere();

/** Between worlds, or at an arrival: nothing the clouds wrote stands (the weather's rain by the level alone until they write). */
export function forgetRainHere(): void {
  RAIN_HERE.stamp = -1e12 + 0.5;
  RAIN_HERE.share = 1;
  RAIN_HERE.factor = 1;
  RAIN_HERE.reads = 0;
}

/**
 * Pass 3, W2b fixer (part C's checker, item 1): the weather's own rows the clouds' rain reads, written by the weather (`weather.ts`)
 * whenever its rows in force or its forced kind change: how hard rain or snow falls at each whole level 0 to 4 in the area now
 * (`fall`), and whether any rows are in force (`on`). The cloud map's level wetness is whole at every level these rain or snow
 * (`CLOUD_MAP_TUNE.wetFromRows`), so the rows and the clouds agree which levels are wet.
 */
export class RainRows {
  readonly fall = new Float64Array(5);
  on = 0;
  /** Moves at every write. */
  version = 0;
}
export const RAIN_ROWS = new RainRows();
