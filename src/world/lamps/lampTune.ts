// The lamps' numbers of look, each a slider of the debug menu's group "Lamps", with where it starts and why. Read as they stand every frame,
// so none of them builds a program.
//
// Pure. Rule for this file (node runs it with type stripping): no enum, no namespace, no constructor parameter properties.

/**
 * The most lamps drawn at once, the bright and near ones first: more than any of SWG's worlds has street lamps. Two worlds have as many small blinking lights again,
 * and the farthest of those give way. No setting, since fewer buy no time one can measure.
 */
export const LAMP_PLACES = 1024;

/** How many lamps of a room may have a shadow at once, as the Graphics page offers it. */
export const LAMP_SHADOWS: readonly number[] = [0, 2, 4, 8];

/** The offered number nearest above what is asked: one kept from when there was a 1 is 2. */
export function lampShadowsFor(asked: number): number {
  for (const n of LAMP_SHADOWS) if (asked <= n) return n;
  return LAMP_SHADOWS[LAMP_SHADOWS.length - 1];
}

export const LAMP_TUNE = {
  /**
   * How strongly a lamp glows in the air about it: 1 is what the haze that stands there gives by the light shafts' rule. Starts at 2, the
   * owner's pick among 0.5, 1, 2 and 4: at 1 a lamp more than 25 m off is a dot with hardly a halo, at 2 the halo shows down a street.
   */
  glow: 2,
  /** How bright the lamp itself is. */
  lamp: 1,
  /** Degrees the sun stands over the horizon when the lamps begin to burn: two under it the street is dark enough to want them and the sky still shows its colours. */
  sunDeg: -2,
  /** Metres from the eye at which a lamp is no longer seen: half of a world across, so a town shows from the next hill and from the air. */
  far: 8000,
  /** How dark the shadow of a room's lamp is: 1 takes the whole of the lamp's light away, as a thing in its way does, and what is left is the room's own light from all round and the other lamps. */
  dark: 1,
  /** How wide the edge of that shadow is, in texels of the picture it is drawn in: three is the least that shows no steps at any distance, four centimetres on a floor 3 m under its lamp. */
  soft: 3,
  /** Texels a side of each of the six pictures of a lamp: at 512 one is a little over a centimetre at 3 m, about a finger. */
  sharp: 512,
  /** The most of those pictures drawn anew in one frame, the others a frame or two late: 0 is all that something moved in. */
  windows: 0,
  /** How much flames flicker, and the light about them with them: 1 is each kind of fire's own shape (`BURN_TUNE` of `world/lightFlicker.ts`), 0 is steady. */
  flames: 1,
};

/** What each may be moved to, least and most. */
export const LAMP_RANGE = {
  glow: [0, 4],
  lamp: [0, 4],
  sunDeg: [-12, 10],
  far: [100, 16000],
  dark: [0, 1],
  soft: [1, 5],
  sharp: [256, 1024],
  windows: [0, 48],
  flames: [0, 2],
} as const;

/** What a number is a whole count of, where it cannot stand between two: pictures are made in these sizes, and there is no half of one. */
export const LAMP_WHOLE: Partial<Record<keyof typeof LAMP_RANGE, number>> = { sharp: 256, windows: 1 };
