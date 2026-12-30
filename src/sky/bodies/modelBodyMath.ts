// The owner's bought model of the second Death Star in a ground sky (the Death Star wave): its pure rules and its dials. Which
// held pictures it stands for, how big it is on SWG's square, the face it starts by, how big its picture is, and what it covers
// on the screen; the drawing is `modelBody.ts` (WebGPU alone). Pure: no three, no page, so the node tests read these very rules.
import type { DialGroup, DialSet, NumberDial } from '../../ui/dials.ts';
import { readDials } from '../../ui/dials.ts';

/**
 * The held pictures the model is drawn for, and its folder under `public/models/`. SWG's stage 1 (`moon_deathstar1`, the
 * half-built sphere, about 1 ABY: the owner's answer) and its stage-less picture (`moon_deathstar`, the same half-built station
 * painted again) are the model: side by side, its open side, its dish and its trench are theirs. Stage 2 (a whole sphere) and
 * stage 3 (the station breaking up in fire) are not this model, so they keep SWG's pictures.
 */
export const MODEL_PICTURES: Readonly<Record<string, string>> = { moon_deathstar1: 'death-star-2', moon_deathstar: 'death-star-2' };

/** The model's folder for a held picture's SWG name, or null where SWG's picture stays. */
export function modelForPicture(picture: string): string | null {
  return Object.prototype.hasOwnProperty.call(MODEL_PICTURES, picture) ? MODEL_PICTURES[picture] : null;
}

/** SWG's celestial distance: a held body's `size` is its square's half width at 3 m (`sky.ts`' `CELESTIAL_DISTANCE`). */
export const CELESTIAL_AT = 3;

/**
 * The station's width as a share of SWG's square: 0.77, measured off `moon_deathstar1`'s alpha (a circle fitted to its top,
 * its built left limb and its upper edge, where the painted fade does not eat it: its radius 0.38 of the square, its middle at
 * 0.50 across and 0.46 down), so the model stands where SWG's painted station stood at the held body's own size.
 */
export const MODEL_FILL = 0.77;

/**
 * How far SWG's painted station's middle stands above its square's middle, as a share of the square's width: 0.04, off the same
 * circle as `MODEL_FILL` (its middle 0.46 down; fitted again where the alpha first rises from nought, 0.459 to 0.466 down and
 * 0.51 across, within a pixel and a half of the square's middle across, which is left alone). The model's middle is raised by
 * it along the card's own up (its roll with it), so its top and its limbs stand where the picture's do rather than about 5% of
 * the station's width lower. A measure of SWG's picture, not a taste.
 */
export const MODEL_RISE = 0.04;

/**
 * The tangent of the angle the model's middle stands above its held card's, for a card whose half width's tangent is `tanHalf`:
 * the rise is a share of the square's whole width, twice its half.
 */
export function modelRiseTan(tanHalf: number): number {
  return 2 * MODEL_RISE * tanHalf;
}

/**
 * Where SWG's stage 1 paints the superlaser's dish: its middle 0.255 of the disc's radius left of the station's middle and 0.393
 * above it (read off `moon_deathstar1`), the face the film shows from the forest moon: the dish up and to the left, the
 * unbuilt half on the right limb. The model's own dish (the importer's `dish`, 21.6 degrees north) stands 0.368 above at no
 * tilt, so its turn alone matches the picture.
 */
export const SWG_DISH = { x: -0.255, y: 0.393 } as const;

/**
 * The model's start turn about its own pole (radians, its +Z toward the eye and its +Y the card's up before the turn): the turn
 * that puts its dish where SWG's picture paints it, `SWG_DISH.x` across. `dish` the importer's unit direction in the model's
 * axes. For this model, -105.9 degrees, which leaves its unbuilt side's middle on the right limb as SWG's picture has it.
 */
export function startTurnOf(dish: readonly number[]): number {
  const x = Number(dish?.[0]) || 0;
  const z = Number(dish?.[2]) || 0;
  const across = Math.sqrt(x * x + z * z);
  if (!(across > 1e-6)) return 0;
  const s = SWG_DISH.x / across;
  return Math.asin(s < -1 ? -1 : s > 1 ? 1 : s) - Math.atan2(x, z);
}

/**
 * The dials (feel and taste are the owner's; each start's reason beside it). `__debug.deathStar({ tune })` and the debug menu's
 * `deathStar` sliders move them through `tuneModelBodies`.
 */
export const MODEL_BODY_TUNE = {
  /** The model (1) or SWG's own picture at the same numbers (0): the dial to compare the two by. 1 to start: the owner's word. */
  on: 1,
  /**
   * Its turn about its own pole, degrees from the face SWG's stage 1 shows (`startTurnOf`): 0 to start, the dish up and to the
   * left and the unbuilt half on the right limb, toward the forest moon's ground as SWG's picture and the film hang it. The face
   * it shows is the owner's to pick.
   */
  turnDeg: 0,
  /** Its pole tipped toward the eye, degrees. 0 to start: the model's dish already stands where SWG paints it at no tilt. */
  tiltDeg: 0,
  /**
   * Its own lights (the model's `Emissive`), as a share of the light a white surface facing the star sends: 6 to start. The
   * lamps are a few texels each, so on a station some 290 pixels across a pixel averages a lamp with the dark hull round it; at
   * 1 they read as a faint dust on the night side, at 6 as the points of light the film shows, still under the bloom's knee.
   */
  glow: 6,
  /**
   * Light from the ground under it on its lower side, as a share of the star's: the forest moon's daylight thrown back up (a
   * ground's reflectance of about a sixth over the half of the sky it fills below a low orbit), while the sun is up over that
   * ground. 0.08 to start; 0 is space's own black on the side away from the star.
   */
  fill: 0.08,
  /**
   * The cut's edge sharpened by its own screen derivative where the map is magnified (1) or left soft (0). 1 to start: at a
   * size the owner gives that brings the station near, the 1024 map's edges would blur; at SWG's size the map is minified and
   * the lattice is drawn by its mean cover, which this leaves alone.
   */
  sharpen: 1,
  /**
   * The picture's largest side, pixels. 2048 to start: at SWG's size the station needs a 512 picture on a 1440-line screen; a
   * size the owner makes large is held here rather than at the card's whole width.
   */
  pictureMost: 2048,
};

/** Each dial's range. */
export const MODEL_BODY_RANGE: Record<keyof typeof MODEL_BODY_TUNE, readonly [number, number]> = {
  on: [0, 1],
  turnDeg: [-180, 180],
  tiltDeg: [-90, 90],
  glow: [0, 50],
  fill: [0, 1],
  sharpen: [0, 1],
  pictureMost: [256, 4096],
};

/** Counts every move of the dials: the drawing draws its picture again when it moves. */
export const MODEL_BODY_STATE = { version: 0 };

/**
 * (The Death Star in Endor's eclipses) How far the station's share of the star's light (`skyShade.ts`' `heldLight`, a channel at
 * a time) moves before its picture is drawn again: a fiftieth of itself (`share` 0.02: steps of about 2% in a light's brightness
 * are about the least the eye tells apart, so a fade drawn in them reads smooth), and never less than `least` 0.0005 of the
 * star's whole light (below a fortieth of its light the steps go even, so the last of a fade into a giant's shadow takes some
 * fifty more draws, and the station held at its brightest is then some three levels of an eight-bit screen from black). Through
 * a giant's fade the share falls from 1 to its ring's ten-thousandth in about 236 such steps, against the picture drawn about
 * once a second as the star moves, so its fade is smooth and the picture is never drawn every frame for long. Not a feel.
 */
export const MODEL_LIGHT_STEP = { share: 0.02, least: 0.0005 };

/**
 * Whether the station's light `now` (r, g, b) has moved a step (`MODEL_LIGHT_STEP`) from what its picture was last drawn with
 * (`last[at]`, `last[at + 1]`, `last[at + 2]`): any channel by more than a fiftieth of what it was, or than `least`, whichever
 * is the more. Read off kept fields, so nothing is made.
 */
export function lightMoved(last: Float64Array, at: number, now: { readonly x: number; readonly y: number; readonly z: number }): boolean {
  const k = MODEL_LIGHT_STEP.share;
  const least = MODEL_LIGHT_STEP.least;
  const r = last[at];
  const g = last[at + 1];
  const b = last[at + 2];
  const dr = now.x - r;
  const dg = now.y - g;
  const db = now.z - b;
  if ((dr < 0 ? -dr : dr) > (k * r > least ? k * r : least)) return true;
  if ((dg < 0 ? -dg : dg) > (k * g > least ? k * g : least)) return true;
  return (db < 0 ? -db : db) > (k * b > least ? k * b : least);
}

// ---------------------------------------------------------------- the model worn as a look (`build.js`, `lookBody.ts`, `placeview.js`)

/** A direction or a colour as three numbers in a record's fields. */
interface Three {
  x: number;
  y: number;
  z: number;
}

/**
 * The way from a station in space to the world it hangs over, both seen from the eye: the world's place less the station's
 * (each its direction times its distance, in the zone's own file units, alone as a ratio), unit, into `out`. False (and `out`
 * straight down) where they stand on one point. Worked as the zone is hung, never in a frame.
 */
export function shineWay(station: Three, stationAt: number, world: Three, worldAt: number, out: Three): boolean {
  const x = world.x * worldAt - station.x * stationAt;
  const y = world.y * worldAt - station.y * stationAt;
  const z = world.z * worldAt - station.z * stationAt;
  const l = Math.sqrt(x * x + y * y + z * z);
  const ok = l > 1e-9;
  out.x = ok ? x / l : 0;
  out.y = ok ? y / l : -1;
  out.z = ok ? z / l : 0;
  return ok;
}

/**
 * The world's own shine on a station in space: from `way` (unit, toward the world), as strong as the `fill` dial times the
 * share of the world's face the station sees by day (half of one less the cosine between the way to the world and the way to the
 * star: all of it with the star behind the station, none with the star behind the world). Into `below`'s fields, so a frame
 * makes nothing. `fill` is the same share of the star's the forest moon's ground gives the station held over it.
 */
export function shineInto(below: Three & { w: number }, way: Three, star: Three): void {
  const seen = 0.5 - 0.5 * (way.x * star.x + way.y * star.y + way.z * star.z);
  below.x = way.x;
  below.y = way.y;
  below.z = way.z;
  below.w = MODEL_BODY_TUNE.fill * (seen > 0 ? seen : 0);
}

/**
 * The light from below on a station in a ground's sky, held there or worn as a look: straight up from the land, `fill` of the
 * star's while the star is up over it (eased over its height round the horizon), times the world's own daylight where a system is
 * applied (the share its eclipses leave the land: night-dark under a giant), all of it with none. Into `below`'s fields.
 */
export function groundShineInto(below: Three & { w: number }, star: Three, world: { readonly daylight?: number } | null): void {
  const lift = star.y / 0.25 + 0.5;
  const raised = lift < 0 ? 0 : lift > 1 ? 1 : lift;
  below.x = 0;
  below.y = -1;
  below.z = 0;
  if (world !== null && world.daylight !== undefined) below.w = MODEL_BODY_TUNE.fill * raised * world.daylight;
  else below.w = MODEL_BODY_TUNE.fill * raised;
}

/** Lamps as bright as they are, for a drawing that lays the `glow` dial on them itself (`build.js`' look of a model). */
const LAMPS_PLAIN = { glow: 1 };

/**
 * The lamps' colour under a light of colour `light` laid on the whole picture afterwards: what leaves them their own colour at the
 * light's brightness, times `of.glow` (the held station hands the dials themselves, `MODEL_BODY_TUNE`). Each branch is written into
 * the field itself: a dial's field merged with a worked number in one expression is a number made.
 */
export function lampTintInto(tint: Three, light: Three, of: { readonly glow: number } = LAMPS_PLAIN): void {
  const lum = of.glow * (0.2126 * light.x + 0.7152 * light.y + 0.0722 * light.z);
  if (light.x > 1e-6) tint.x = lum / light.x;
  else tint.x = of.glow;
  if (light.y > 1e-6) tint.y = lum / light.y;
  else tint.y = of.glow;
  if (light.z > 1e-6) tint.z = lum / light.z;
  else tint.z = of.glow;
}

/** The least of the star's light left on a station in a world's shadow: under it nothing is seen, and its lamps can still be divided by it. */
const HELD_LEAST = 1e-4;

/**
 * A station beside the ships in a zone in true orbit: the world's shadow takes the star's light (`star`, its colour as it would be
 * whole, left times `held`, r, g, b) and with it what the world throws up of it, never the lamps. Those are lit at the star's
 * brightness (`build.js`' `modelLight`), so `tint`, what they are multiplied by, gives back what the shadow takes.
 */
export function heldInto(star: Three, tint: Three, held: Float64Array): void {
  const whole = 0.2126 * star.x + 0.7152 * star.y + 0.0722 * star.z;
  star.x *= held[0] > HELD_LEAST ? held[0] : HELD_LEAST;
  star.y *= held[1] > HELD_LEAST ? held[1] : HELD_LEAST;
  star.z *= held[2] > HELD_LEAST ? held[2] : HELD_LEAST;
  const back = whole / (0.2126 * star.x + 0.7152 * star.y + 0.0722 * star.z);
  if (!(back > 0)) return;
  tint.x *= back;
  tint.y *= back;
  tint.z *= back;
}

/**
 * Whether what a station's picture holds besides the star's light has moved a step since it was last drawn: the light from below
 * (`last[at]`) by 0.002 of the star's, or the lamps' red or blue (`last[at + 1]`, `last[at + 2]`) by a hundredth of itself. Under
 * those nothing on the screen changes, and the picture is kept.
 */
export function shineMoved(last: Float64Array, at: number, below: { readonly w: number }, lamps: { readonly x: number; readonly z: number }): boolean {
  const w = last[at];
  const r = last[at + 1];
  const b = last[at + 2];
  const dw = below.w - w;
  const dr = lamps.x - r;
  const db = lamps.z - b;
  return (dw < 0 ? -dw : dw) > 0.002 || (dr < 0 ? -dr : dr) > r * 0.01 + 1e-6 || (db < 0 ? -db : db) > b * 0.01 + 1e-6;
}

/** The dials set from the console's argument, each held to its range; words for anything held or refused. */
export function tuneModelBodies(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  if (!o || typeof o !== 'object') return [`deathStar takes { tune: { ${Object.keys(MODEL_BODY_TUNE).join(', ')} } }`];
  const t = MODEL_BODY_TUNE as Record<string, number>;
  for (const [k, v] of Object.entries(o)) {
    if (!Object.prototype.hasOwnProperty.call(MODEL_BODY_RANGE, k)) {
      said.push(`${k}: not a dial (${Object.keys(MODEL_BODY_TUNE).join(', ')})`);
      continue;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      said.push(`${k}: a number`);
      continue;
    }
    const [lo, hi] = MODEL_BODY_RANGE[k as keyof typeof MODEL_BODY_TUNE];
    const held = v < lo ? lo : v > hi ? hi : v;
    if (held !== v) said.push(`${k}: held to ${held} (${lo} to ${hi})`);
    t[k] = k === 'on' || k === 'sharpen' ? (held >= 0.5 ? 1 : 0) : held;
  }
  MODEL_BODY_STATE.version++;
  return said;
}

/**
 * The picture's side for a held body: the card's width on the screen at the loading screen's height and the camera's view
 * (`tanHalf` the card's half width over its distance), the next power of two from 256, at most `most`.
 */
export function modelPicturePx(tanHalf: number, fovDeg: number, screenH: number, most: number): number {
  const f = screenH / 2 / Math.tan((fovDeg * Math.PI) / 360);
  const px = 2 * tanHalf * f;
  let n = 256;
  while (n < px && n < most) n *= 2;
  return n < most ? n : most;
}

/**
 * What the station covers on a screen at a held size (SWG's `size`) and what its outside map gives it, for the report: its
 * angular radius, its width across in pixels at the screen's middle, the pixels it covers (its disc, held to the screen), and
 * the outside map's texels a screen pixel where it faces the eye. The map wraps its longitude once round its width, so the
 * half facing the eye spans half the map's texels across the station's width; near enough the camera to fill the screen, the
 * screen shows only the patch of the sphere a ray from the eye meets, worked as the eye's height over the surface times the
 * view's tangent.
 */
export function stationCover(size: number, fovDeg: number, screenW: number, screenH: number, mapPx: number): { radiusDeg: number; acrossPx: number; coveredPx: number; texelsPerPx: number } {
  const tanR = MODEL_FILL * (size / CELESTIAL_AT);
  const alpha = Math.atan(tanR);
  const f = screenH / 2 / Math.tan((fovDeg * Math.PI) / 360);
  const acrossPx = 2 * tanR * f;
  const disc = Math.PI * (acrossPx / 2) * (acrossPx / 2);
  const screen = screenW * screenH;
  const coveredPx = disc < screen ? disc : screen;
  // texels across the station's width (half the map's width, its facing half) over its pixels across; when the station
  // overfills the view, the patch the screen's half height shows: the eye stands (D - 1) radii over the near surface, D the
  // station's distance in its radii (1 / sin alpha), so the half height takes (D - 1) tan(fov / 2) radians of its longitude
  let texelsPerPx = mapPx / 2 / acrossPx;
  if (acrossPx > screenH) {
    const D = 1 / Math.sin(alpha);
    const patch = (D - 1) * Math.tan((fovDeg * Math.PI) / 360);
    texelsPerPx = ((patch / (2 * Math.PI)) * mapPx) / (screenH / 2);
  }
  return { radiusDeg: (alpha * 180) / Math.PI, acrossPx, coveredPx, texelsPerPx };
}

// ---------------------------------------------------------------- the debug menu's sliders

function dial(key: keyof typeof MODEL_BODY_TUNE, label: string, step: number, unit: string, note: string): NumberDial {
  const [min, max] = MODEL_BODY_RANGE[key];
  return {
    kind: 'number',
    key: `tune.${key}`,
    label,
    note,
    min,
    max,
    step,
    unit,
    get: () => MODEL_BODY_TUNE[key],
    set: (v: number) => tuneModelBodies({ [key]: v }),
  };
}

const GROUPS: DialGroup[] = [
  {
    title: 'The Death Star',
    note: "The owner's bought model where Endor's sky holds SWG's half-built station: its face, its own lights and its light from below.",
    dials: [
      dial('on', 'The model (1) or SWG\'s picture (0)', 1, '', 'The same place, size, roll and light either way: the switch to compare the two by.'),
      dial('turnDeg', 'Turn about its pole', 0.5, '°', "0 is the face SWG's stage 1 shows: the dish up and left, the unbuilt half on the right limb."),
      dial('tiltDeg', 'Pole toward the eye', 0.5, '°', 'Tips its north toward you (more of its top) or away.'),
      dial('glow', 'Its own lights', 0.1, '×', "Its lamps against a white surface in full starlight: 6 reads as points on the night side."),
      dial('fill', 'Light from the ground below', 0.01, '×', "The forest moon's daylight on its underside, a share of the star's, while the sun is up."),
      dial('sharpen', 'Sharp cut when near', 1, '', 'Sharpens the cut lattice where its map is magnified (a large size); a far one is drawn by its mean cover either way.'),
      dial('pictureMost', 'Largest picture', 256, 'px', 'Its picture is drawn at the card\'s size on the loading screen, at most this. Takes effect at the next loading screen.'),
    ],
  },
];

let SET: DialSet | null = null;

/** The dials `__debug.deathStar` has, or null: what the debug menu asks as a helper is picked. */
export function modelBodyDialsFor(helper: string): DialSet | null {
  if (helper !== 'deathStar') return null;
  if (!SET) SET = { helper: 'deathStar', groups: GROUPS, shipped: readDials(GROUPS) };
  return SET;
}
