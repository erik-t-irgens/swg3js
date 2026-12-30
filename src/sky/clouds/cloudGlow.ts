// What lights and shades the clouds from outside the sky's own light, this frame: one kept record, written by those who know (the ships and
// bolts by `cloudGlowRows.ts`, the storms' flashes by `cloudFlash.ts`) and read by the clouds' composite (`cloudGlowGpu.ts`), and its sliders.
// Plain numbers and nothing else: no three, nothing made in a frame.
//
// A light's row holds all that any reader of lights needs (a wall, the haze, a cloud), so one list can serve them all: two ends, a width, a
// reach, a colour, a strength, the way it shines, whose it is, and its marks.
//
// Every place is in metres from a camera's place, in the world's axes (x and z across, y up), and that camera's place is kept beside the rows in
// doubles: a row written before the camera's last move is moved by the difference as it is read, and no place measured from the world's middle
// reaches the card.
//
// Every strength is what the eye sees of it: one is white paper in full light, at any hour. The picture is stored with the eye's own opening in
// it, some sixty thousand times wider by night than at noon, and whoever draws one of these takes that opening back off, as every light the
// game makes itself is drawn (`eyeGlowNode`).

/** The lights at most and the ships that shade at most. (Of flashes one stands at most, over the whole sky.) */
export const GLOW_LIGHTS = 8;
export const GLOW_SHIPS = 8;

/**
 * A light's row, `LIGHT_FLOATS` numbers: [0..2] its one end and [4..6] its other (the same place twice is a point), metres; [3] its half-width,
 * metres (the light's own size, inside which it grows no brighter); [7] its reach, metres (nought past it); [8..10] its colour, linear, the
 * largest of the three one; [11] its strength: how bright white paper is one metre from a point of it, facing it; [12..14] the way it shines
 * most, a unit way, and [15] how much of it goes only that way: one for a light with none of it the other way, `ALL_ROUND` for one that shines every
 * way alike.
 */
export const LIGHT_FLOATS = 16;
export const ALL_ROUND = 0;
/** A light's marks, added together: it moves too fast for anything that gathers over frames; it lights the air and not only surfaces. */
export const MARK_FAST = 1;
export const MARK_AIR = 2;

/**
 * The flash's row, `FLASH_FLOATS` numbers: [0..2] its middle and [3] its radius, metres; [4..6] its colour, linear, the largest of the three one;
 * [7] its strength now: how bright thick cloud would be at its middle with no cloud before it (one is white; nought before and after it, the
 * flicker already in it), of which little comes out where it stands deep in its storm; [8] its own number,
 * nought to one, the same for all its life, which its shape is worked from; [9] the base and [10] the top of the cloud it stands in, metres
 * from the camera's height as every y here.
 */
export const FLASH_FLOATS = 11;

/**
 * A ship that shades, `SHAPE_FLOATS` numbers, and how its pictures lie (`OUTLINE`): [0..2] the place their middle stands for; [3..5] and [6..8] the ways across and up them, square to
 * the light, in texels for each metre; [9] a texel's own size, metres; [10] how much of the sunlight its shade takes where the ship hides the whole of the sun, over how far `[11]` goes there
 * (it comes in and leaves softly, and a small ship's is less: the lit cloud round it fills it in); [11] how fast that comes with how much of the sun is hidden (`shadeOnOf`).
 */
export const SHAPE_FLOATS = 12;

/** The finest picture of a ship's outline is `CORE` across, each next one half that, and each has `RIM` more, for its soft edge and the reader's reach; there are `LEVELS` of them. */
const CORE = 64;
const RIM = 14;
const LEVELS = 7;
/**
 * The pictures of a ship's outline as the light sees it (`shipOutline.ts`), in texels where nothing else is said: the first the finest, each next one half as fine and twice as soft, side
 * by side. In each, how much of the light a place behind the ship is without.
 */
export const OUTLINE = {
  /** The ball round the ship, across: the finest picture holds it whichever way the ship is turned, with room for wings that open. */
  ball: 60,
  /** A texel is no smaller than this, metres: the sharpest edge a cloud shows is over three of them. */
  least: 0.3,
  core: CORE,
  rim: RIM,
  levels: LEVELS,
  /** All of one ship's pictures side by side. */
  across: 2 * CORE - CORE / 2 ** (LEVELS - 1) + LEVELS * RIM,
  up: CORE + RIM,
  /** How soft each is as it is read: the square of its spread, in the finest one's texels, is `soft` times four to its level, less `less`. */
  soft: 7 / 12,
  less: 1 / 12,
} as const;

export const CLOUD_GLOW = {
  /** The camera's place the lights and the shapes were measured from, world metres. */
  eye: new Float64Array(3),
  /** How many lights stand, their rows, whose each is (a number counted on each time a place is taken, so the same number is the same light; nought for nobody's) and its marks. */
  lights: 0,
  light: new Float64Array(GLOW_LIGHTS * LIGHT_FLOATS),
  owner: new Int32Array(GLOW_LIGHTS),
  marks: new Uint8Array(GLOW_LIGHTS),
  /** How many of the ships' places are in use, counted to the last of them, their rows (nought at [10] where no ship holds the place), their pictures as half numbers, and which of those were drawn anew. */
  shapes: 0,
  shape: new Float64Array(GLOW_SHIPS * SHAPE_FLOATS),
  outlines: new Uint16Array(GLOW_SHIPS * OUTLINE.across * OUTLINE.up),
  redrawn: new Uint8Array(GLOW_SHIPS),
  /** The camera's place the flash was measured from, world metres; whether one stands (one or nought), and its row. */
  flashEye: new Float64Array(3),
  flashes: 0,
  flash: new Float64Array(FLASH_FLOATS),
  /** Whether the clouds are drawn by the program with these in it this frame: something stands in the record (`glowWanted`). */
  wanted: false,
};

/**
 * Whether anything stands that the clouds must be lit or shaded by, into `CLOUD_GLOW.wanted`. Each writer sets its own count every frame, to
 * nought too, so what stood last frame never stands on; a light or a flash without strength, or a shape without its shade, is nothing.
 */
export function glowWanted(): boolean {
  const G = CLOUD_GLOW;
  let on = false;
  for (let i = 0; i < G.lights && !on; i++) on = G.light[i * LIGHT_FLOATS + 11] > 0;
  if (G.flashes > 0 && G.flash[7] > 0) on = true;
  for (let i = 0; i < G.shapes && !on; i++) on = G.shape[i * SHAPE_FLOATS + 10] > 0;
  G.wanted = on;
  return on;
}

/** The sliders of the ships' light and shade on the clouds: a matter of taste, each a start with its reason. */
export const GLOW_TUNE = {
  /**
   * How much brighter engines and bolts light a cloud than the picture shows them to be. The picture holds a nozzle to seven times white paper,
   * since more would only be white; a real one is some hundreds of times that. A start by eye: plain at dusk and by night, a breath at noon.
   */
  light: 35,
  /**
   * How far a light on the clouds reaches at the most, kilometres, however strong it is. A fighter's own reach is some hundreds of metres and never comes to it; a corvette's is two and a
   * half kilometres and a Star Destroyer's more than twenty, and held to four each lights a whole country of cloud. At one the light of either is a glow behind
   * its engines, a few lengths of a corvette and less than one of a Star Destroyer. The greatest are the gentler for it too (`reachIn`, `cloudGlowRows.ts`).
   */
  reach: 1,
  /**
   * How dark a ship's shade lies on the clouds: one as it would in life, where the lit cloud round a small ship's shade fills nearly all of it in. A
   * start by eye: a fighter's is plainly seen from 200 m over a deck, and a great ship's is nearly as dark as a cloud with no sun on it.
   */
  shade: 14,
  /** How soft its edge is: one as the sun's own width makes it. */
  shadeSoft: 1,
  /** The smallest ship that casts one, its longest side in metres: under a landspeeder's, over a person's. */
  shadeLeast: 3,
  /**
   * How far behind a ship its shade is whole, metres; from a quarter of that inward there is none. In a cloud one sees some forty metres of it, all of that near the ship, so the shade goes
   * as the ship sinks in and is back as it climbs out (the owner's word: inside a cloud it can be off). A start for a fighter: from 50 m over a deck its shade is nearly whole. A great ship's
   * hull reaches farther than this and never comes to it. Nought keeps the shade in the cloud too.
   */
  shadeFrom: 60,
};
export type GlowDial = keyof typeof GLOW_TUNE;
export const GLOW_RANGE: Readonly<Record<GlowDial, readonly [number, number]>> = { light: [0, 400], reach: [0.2, 6], shade: [0, 30], shadeSoft: [0, 6], shadeLeast: [0, 200], shadeFrom: [0, 300] };

/** The sliders set by their names (`clouds({ tune: { glow: { light: 120 } } })`), each held to its range; words come back for what was refused. */
export function tuneGlow(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (!Object.hasOwn(GLOW_TUNE, k)) said.push(`${k} is not a dial of the ships' light and shade (${Object.keys(GLOW_TUNE).join(', ')})`);
    else if (typeof v !== 'number' || !Number.isFinite(v)) said.push(`${k} wants a number`);
    else {
      const [lo, hi] = GLOW_RANGE[k as GlowDial];
      GLOW_TUNE[k as GlowDial] = v < lo ? lo : v > hi ? hi : v;
    }
  }
  return said;
}
