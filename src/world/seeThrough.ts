// The see-through light (the cloud-light handoff's doc 09, part B): the light the scene sends a thing that is neither a
// surface nor a glow -- the weather's rain, snow and sandstorms (SWG's particle effects) and the client's smoke, dust and
// steam (its alpha-blended batches) -- worked once a frame on the main thread, so nothing of theirs shows white at night.
//
// Why it is needed (`src/core/gpu/gpuPrograms.ts`' `particlesNode`): the weather's program draws its picture times its
// painted colour with no light at all and takes the eye's exposure, which opens some fifteen stops at night, so a painted
// rain colour alone would show thirty thousand times brighter than at noon: white. The client's batches take the emissive
// rule (times the eye's glow factor), so their smoke alone would keep its noon brightness on the screen against a night some
// four stops darker.
//
// The light is the rain's own formula, worked by the rain's own function (`airParticleMath.ts`' `rainColourIn`), in the
// scene's light units (`AIR_LIGHT`): the sky's light above, `L.ambient · L.ambientScale · AIR_LIGHT.ambient`, and the main
// light, `L.main · L.mainScale · AIR_LIGHT.main`, by the main light's height (a smoothstep to `upTo`, the rain's own
// `sunUpTo`) and the overcast. It is divided channel by channel by its value at a clear Tatooine noon (`SEE_THROUGH_REF`, the
// twin's own), so a painted colour keeps meaning "how it looks at noon": exactly one there, the night's light by its ratio to
// noon's anywhere else.
//
//   - the weather's quads take it outright (`weather`): they take the eye's exposure besides, as a lit surface does;
//   - the client's alpha quads take the glow rule (their program takes `glow` of the eye's stops back off, `EYE_TUNE.glow`, 1
//     to start: the whole of them), so they take it times the make-up the eye's own curve gives that light against the
//     reference noon for the share of the eye their program takes off (`alpha`): `2^(glow · (stops(light) − stops(noon)))`,
//     `stops` the eye's "off" rule (`eyeMath.ts`' `kneeInto` over `OFF_MEAN`);
//   - the owner's floor (`floor`) is a share of the noon look a quad keeps however dark the light, in the light as the eye
//     shows it: the weather's at least `floor` over the eye's whole make-up, the alpha quads at least `floor` over the part of
//     it their program keeps (at `glow` 1, none: at least `floor`).
//
// With no lighting fields to read (a space zone, a sky with none) both answers are exactly one and the particles multiply by
// nothing; in a zone in true orbit alone they are what the world's shadow leaves the ships (`left`). Quads inside a building's
// room or a hull's frame, a modulate batch, the client's batches that add (fire, sparks, glows), its flat-colour batch and any
// effect whose shader is named as a glow (`SEE_THROUGH_GLOW`) are drawn as painted (the weather's quads take the light whatever
// their blend but modulate: its program has no glow rule of its own).
//
// Pure: no three, no DOM; the node test runs it. A frame allocates nothing (every number in kept records).
import { LUMA_B as LB, LUMA_G as LG, LUMA_R as LR } from '../sky/air/airParams.ts';
import { AIR_LIGHT } from '../sky/air/airTwin.ts';
import { EK, EYE_TUNE, OFF_MEAN, kneeInto } from '../sky/exposure/eyeMath.ts';
import { rainColourIn, type RainLight } from './volumetrics/airParticleMath.ts';

/**
 * The see-through light at a clear Tatooine noon, linear rgb in the scene's light units: the twin's main light there (67.5
 * degrees up, 40 km of visibility, one sun: luminance 1.906, today's key light 1.903 within the twin's own 1%) and the sky's
 * light above (0.340), as `world.ts` turns the lighting fields into lights. Worked by the game's own twin, its doubles as they
 * came (`smallFixes1.test.ts` builds them again, as `airTwin.test.ts` builds the noon key, and holds these to them).
 */
export const SEE_THROUGH_REF = [2.320000082952795, 2.2327421081638716, 2.15833822797965] as const;
/** Its luminance. */
export const SEE_THROUGH_REF_LUM = LR * SEE_THROUGH_REF[0] + LG * SEE_THROUGH_REF[1] + LB * SEE_THROUGH_REF[2];

/** The frame's inputs, written by the world into the record's own fields (a number handed across a call is a number made). */
export const SEE_THROUGH_IN = {
  /** The owner's floor (`AIR_TUNE.seeThrough.floor`, a share of the noon look). */
  floor: 0.5,
  /**
   * The sky's light above (unit luminance colour) and its scale, and the main light's, as the lighting fields hold them (plain
   * arrays of fractions, as the rain's own record keeps them: `rainColourIn` reads both, so it meets one kind of array).
   */
  ambient: [0.5, 0.5, 0.5] as [number, number, number],
  ambientScale: 0.5,
  main: [0.5, 0.5, 0.5] as [number, number, number],
  mainScale: 0.5,
  /** The main light's height (its direction's y: the sun's by day, the brightest body's by night). */
  lightY: 0.5,
  /** The weather's overcast, 0 to 1. */
  overcast: 0.5,
  /** The rain's `sunUpTo`: the main light comes in from nought to this height. */
  upTo: 0.1,
  /** No lighting fields this frame (a space zone, no sky): the answers stand at one. */
  none: false,
  /** Where a zone hangs in true orbit, what the world's shadow leaves of the light on what flies there (r, g, b); null elsewhere. */
  left: null as Float64Array | null,
};

/** The frame's answers: the weather's and the alpha quads' factors (linear rgb), whether they act, and the eye's make-up. */
export const SEE_THROUGH = {
  /** Whether anything takes the light this frame (lighting fields to read). */
  on: false,
  weather: new Float64Array([1, 1, 1]),
  alpha: new Float64Array([1, 1, 1]),
  /** The see-through light's luminance over the reference noon's (unfloored). */
  share: 1.5,
  /** The eye's make-up for it against the reference noon, `2^(stops(light) − stops(noon))`. */
  eye: 1.5,
};

/**
 * The rain's own colour's record (`rainColourIn`), read from `SEE_THROUGH_IN` each frame with the scales in the scene's light
 * units and `bright` one: the sky's light and the main light are `SEE_THROUGH_IN`'s own arrays.
 */
const RAIN_IN: RainLight = {
  ambient: SEE_THROUGH_IN.ambient,
  ambientScale: 0.5,
  main: SEE_THROUGH_IN.main,
  mainScale: 0.5,
  sunY: 0.5,
  overcast: 0.5,
  sunUpTo: 0.1,
  bright: 1,
};
const RAIN_RGB: [number, number, number] = [0.5, 0.5, 0.5];

/**
 * The frame's see-through light from `SEE_THROUGH_IN` into `SEE_THROUGH`. With nothing to read both answers are exactly one.
 * Allocates nothing.
 */
export function seeThroughFrame(): void {
  const i = SEE_THROUGH_IN;
  const o = SEE_THROUGH;
  const w = o.weather;
  const a = o.alpha;
  const left = i.left;
  if (i.none && left !== null) {
    // the eye in space stands still, so smoke goes dark by just what the hulls beside it do
    o.on = true;
    w[0] = a[0] = left[0];
    w[1] = a[1] = left[1];
    w[2] = a[2] = left[2];
    o.share = LR * left[0] + LG * left[1] + LB * left[2];
    o.eye = 1;
    return;
  }
  if (i.none) {
    o.on = false;
    w[0] = w[1] = w[2] = 1;
    a[0] = a[1] = a[2] = 1;
    o.share = 1;
    o.eye = 1;
    return;
  }
  o.on = true;
  // The rain's own colour, its scales in the scene's light units (field by field: a number handed across a call is made).
  const R = RAIN_IN;
  R.ambientScale = i.ambientScale * AIR_LIGHT.ambient;
  R.mainScale = i.mainScale * AIR_LIGHT.main;
  R.sunY = i.lightY;
  R.overcast = i.overcast;
  R.sunUpTo = i.upTo;
  rainColourIn(R, RAIN_RGB);
  const r = RAIN_RGB[0];
  const g = RAIN_RGB[1];
  const b = RAIN_RGB[2];
  const lum = LR * r + LG * g + LB * b;
  o.share = lum / SEE_THROUGH_REF_LUM;
  // The eye's stops for this light and for the reference noon's, by its "off" rule, worked in `EK` in place (no number handed
  // to a call or back: a call the compiler leaves out of line would make one).
  EK[0] = Math.log2((lum > 1e-30 ? lum : 1e-30) * OFF_MEAN);
  kneeInto();
  const sNow = EK[1];
  EK[0] = Math.log2(SEE_THROUGH_REF_LUM * OFF_MEAN);
  kneeInto();
  const ds = sNow - EK[1];
  const eye = Math.pow(2, ds);
  o.eye = eye;
  // The alpha quads' program takes `glow` of the eye's stops back off and keeps the rest: their make-up is the part it takes
  // off, and the floor stands over the part it keeps (at `glow` 1, the start: the whole make-up and a floor of `floor`).
  const gl = EYE_TUNE.glow;
  const eyeOff = Math.pow(2, gl * ds);
  const eyeKept = Math.pow(2, (1 - gl) * ds);
  const f = i.floor > 0 ? (i.floor < 1 ? i.floor : 1) : 0;
  const fw = f / eye;
  const fa = f / eyeKept;
  const sr = r / SEE_THROUGH_REF[0];
  const sg = g / SEE_THROUGH_REF[1];
  const sb = b / SEE_THROUGH_REF[2];
  w[0] = sr > fw ? sr : fw;
  w[1] = sg > fw ? sg : fw;
  w[2] = sb > fw ? sb : fw;
  a[0] = sr * eyeOff > fa ? sr * eyeOff : fa;
  a[1] = sg * eyeOff > fa ? sg * eyeOff : fa;
  a[2] = sb * eyeOff > fa ? sb * eyeOff : fa;
}

/** The glow names' lists as the game ships them (`seeThrough({ glow: 'shipped', not: 'shipped' })` puts them back). */
const SHIPPED_GLOW: readonly string[] = ['glow', 'flare', 'fire', 'flame', 'spark', 'ember', 'lava', 'plasma', 'lightning', 'laser', 'beam', 'energy'];
const SHIPPED_NOT: readonly string[] = ['smok', 'dust', 'steam', 'mist', 'ash', 'sand', 'rain', 'snow', 'cloud', 'fog'];

/**
 * The alpha effects meant to glow (the owner's yes of 17 December, question 12), by their shader's name: a quad whose
 * client shader (or picture) names one of `words` and none of `not` keeps the glow rule. A glow word counts anywhere in
 * the name ("campfire" holds "fire"); a `not` word only at the start of one of the name's own words, its runs of letters ("ash"
 * is ash and ashes, never flash, splash or crash; "rain" is rain and raindrop, never terrain or drain). A guess from the names
 * alone (no pack is read here): `__debug.seeThrough()` lists the batches drawn with each one's name and choice, and
 * `seeThrough({ glow, not })` replaces either list (`'shipped'` puts it back). `version` moves with every change, so a kept
 * choice is read again.
 */
export const SEE_THROUGH_GLOW = {
  words: [...SHIPPED_GLOW] as string[],
  not: [...SHIPPED_NOT] as string[],
  version: 0,
};

/** Whether a shader's or a picture's name is one of the glows (lower case compared; any glow word and no `not` word). */
export function seeThroughGlows(name: string | null | undefined): boolean {
  if (!name) return false;
  const n = name.toLowerCase();
  let glow = false;
  for (const w of SEE_THROUGH_GLOW.words) if (w && n.includes(w)) glow = true;
  if (!glow) return false;
  for (const word of n.split(/[^a-z]+/)) for (const w of SEE_THROUGH_GLOW.not) if (w && word.startsWith(w)) return false;
  return true;
}

/** The console's lists replaced (`seeThrough({ glow, not })`, each a list of words or `'shipped'`): words for anything refused. */
export function tuneSeeThroughGlow(o: { glow?: unknown; not?: unknown }): string[] {
  const said: string[] = [];
  const list = (v: unknown, name: string, shipped: readonly string[]): string[] | null => {
    if (v === undefined) return null;
    if (v === 'shipped') return [...shipped];
    if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) {
      said.push(`${name}: a list of words, or 'shipped'`);
      return null;
    }
    return (v as string[]).map((x) => x.toLowerCase()).filter((x) => x.length > 0);
  };
  const g = list(o.glow, 'glow', SHIPPED_GLOW);
  const n = list(o.not, 'not', SHIPPED_NOT);
  if (g) SEE_THROUGH_GLOW.words = g;
  if (n) SEE_THROUGH_GLOW.not = n;
  if (g || n) SEE_THROUGH_GLOW.version++;
  return said;
}
