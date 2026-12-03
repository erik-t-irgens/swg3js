// The clouds' one scale (pass 3's shape rebuild, step 2, part A; the owner's word of 2 December): one number for every cloud and
// its weather, never for their pieces. At 0.5 a 10 km ceiling is 5 km over the ground and every cloud half as wide and tall, the
// same look; at 2 twice. Its value is proportion against SWG's small worlds, per world, judged by his eye: each world's start is
// its climate's (`cloudClimate.ts`, every world 1), the lab's "Cloud scale" dial moves it live.
//
// The door: every reader asks the clouds at a place in CLOUD SPACE, the world taken about the clouds' ground (the world's median
// ground, the stack's base) and divided by the scale: q = (x / s, g + (y - g) / s, z / s). Nothing on the card does that
// division. The scale is folded into the numbers the CPU already hands the card and the twins (the CPU's writers each say where):
// every length of the clouds is the scale times its cloud-space length (the noise tiles, the layers' bases and tops over the
// ground, the map's cells and its metre dials, the column's metres, the drifts, the march's step lengths, the light's reach), the
// extinction is one over the scale (a half-size cloud as opaque as a whole one), and shares stay as they are. What can be seen
// (the march's reach, the map's rings), the air, the terrain, the planet, the sun, the places that force their weather and the
// ground wind stay in world metres. So at scale 1 every number the card reads is the one it read before, to the bit, and no
// program is built again when the scale moves.
//
// Pure: no three, no DOM, no import (every module of the clouds may read it).

/**
 * The scale now and the ground it is taken about, a kept record every writer reads on the frame's path (a typed array: a field
 * that begins as a whole number boxes every fraction written after it): [0] the scale (1 the clouds as they were), [1] the
 * clouds' ground, world y (the run's `groundY`, written at a world's arrival).
 */
export const CLOUD_SCALE = new Float64Array([1, 0]);

/** The dial's range (the lab's "Cloud scale", the console's `clouds({ tune: { scale } })`): a quarter to twice. */
export const CLOUD_SCALE_RANGE: readonly [number, number] = [0.25, 2];

/** A scale held to its range (anything not a finite number is 1). */
export function cloudScaleHeld(v: number): number {
  if (!Number.isFinite(v)) return 1;
  return v < CLOUD_SCALE_RANGE[0] ? CLOUD_SCALE_RANGE[0] : v > CLOUD_SCALE_RANGE[1] ? CLOUD_SCALE_RANGE[1] : v;
}

/**
 * The door: a world place (`x`, `y`, `z`) into cloud space at scale `s` about the ground `g`, into `out` (x, y, z). At scale 1 the
 * place itself. Not the frame's path (the writers fold the scale into their numbers instead): the tests', the lab's and the console's.
 */
export function cloudSpaceInto(x: number, y: number, z: number, s: number, g: number, out: Float64Array | number[]): void {
  out[0] = x / s;
  // g + (y - g) / s, written so that at 1 it is y to the bit.
  out[1] = y + (y - g) * (1 / s - 1);
  out[2] = z / s;
}

/** The way back out of the door: a cloud-space place at scale `s` about the ground `g` into the world, into `out` (x, y, z). */
export function worldOfCloudInto(x: number, y: number, z: number, s: number, g: number, out: Float64Array | number[]): void {
  out[0] = x * s;
  // g + (y - g) s, written so that at 1 it is y to the bit.
  out[1] = y + (y - g) * (s - 1);
  out[2] = z * s;
}
