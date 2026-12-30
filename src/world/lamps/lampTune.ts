// The lamps' numbers of look, each a slider of the debug menu's group "Lamps", with where it starts and why. Read as they stand every frame,
// so none of them builds a program.
//
// Pure. Rule for this file (node runs it with type stripping): no enum, no namespace, no constructor parameter properties.

/** The most lamps there are places for in the drawing: more than any of SWG's worlds has street lamps. Two worlds have as many small blinking lights again, and the farthest of those give way. */
export const LAMP_PLACES = 1024;

export const LAMP_TUNE = {
  /** How strongly a lamp glows in the air about it: 1 is what the haze that stands there gives by the light shafts' rule. */
  glow: 1,
  /** How bright the lamp itself is. */
  lamp: 1,
  /** Degrees the sun stands over the horizon when the lamps begin to burn: two under it the street is dark enough to want them and the sky still shows its colours. */
  sunDeg: -2,
  /** Metres from the eye at which a lamp is no longer seen: half of a world across, so a town shows from the next hill and from the air. */
  far: 8000,
  /** The most lamps that glow at once, the bright and near ones first: all there are places for, as a far lamp is a pixel or two. */
  most: LAMP_PLACES,
  /** Frames a room lamp's shadow may be late by where several want theirs drawn in one frame: 0 is never. */
  late: 0,
  /** How much flames flicker, and the light about them with them: 1 is each kind of fire's own shape (`BURN_TUNE` of `world/lightFlicker.ts`), 0 is steady. */
  flames: 1,
};

/** What each may be moved to, least and most. */
export const LAMP_RANGE = {
  glow: [0, 4],
  lamp: [0, 4],
  sunDeg: [-12, 10],
  far: [100, 16000],
  most: [0, LAMP_PLACES],
  late: [0, 12],
  flames: [0, 2],
} as const;
