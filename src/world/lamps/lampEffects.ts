// Which of the game's effects are lamps, and what each says of its lamp. SOE hung a lamp's light on the lamp as a particle effect: one
// soft picture two and a half metres wide that always faces the eye. The record of lamps (`lamps.ts`) takes each of them for a row and the
// drawing draws the lamp itself, so such an effect is never started. A fire's effect is its flames, its smoke and its sparks: it plays on,
// and its row adds the light the fire sends into the air. An effect this table does not know plays as it always did and is no lamp.
//
// A hue is what the effect shows as a whole: its picture's mean colour times its colours over its life, linear, at a luminance of 1. The
// blue lamp's is its middle's alone, since the picture itself is gold and leaves no blue in the rest of it. A fire's is that of all in it
// that shines.
//
// Pure: no three, no DOM. Rule for this file (node runs it with type stripping): every value import with its `.ts` extension, no enum, no
// namespace, no constructor parameter properties.
import { BURNS } from '../lightFlicker.ts';

/** What one of these effects says of its lamp. */
export interface LampLook {
  /** Its colour, linear, luminance 1. */
  readonly hue: readonly [number, number, number];
  /** Which rhythm it blinks in (`BLINKS`, from 1), or 0 for a lamp that burns steadily by night. */
  readonly blink: number;
  /** Radius of what shines where no lamp's own glass says better, metres. */
  readonly glass: number;
  /** What burns in it (`BURNS`), by which its light wavers, `BURNS.steady` for a light that never does: a lamp that says it burns at every hour. Absent for one that goes by the hour. */
  readonly burns?: number;
  /** Whether every model that carries it is lit by itself, at every hour: a house's lamps, whose shade is modelled bright. From near by that shade is the lamp. */
  readonly lit?: true;
  /** A fire's: how high over its effect's foot the middle of its flames stands, metres, and how bright it is beside a street lamp. Its effect plays as well. */
  readonly flame?: { readonly rise: number; readonly power: number };
}

/** A street lamp's glass where its model is not one of `GLASS`. */
const GLASS_ELSE = 0.15;
/** The colour of the common lamp's picture, and of the game's common flame and its green one. */
const GOLD = [1.289, 0.971, 0.437] as const;
const FLAME_HUE = [2.24, 0.722, 0.104] as const;
const GREEN_FIRE = [0.352, 1.226, 0.672] as const;
// How bright a fire is comes of what such fires give: a torch a third of a small street lamp, a campfire as much as one, a candle a
// hundredth, of which a little more is told here so that it is seen at all.
const LAMPS: Readonly<Record<string, LampLook>> = {
  fx_pt_light_streetlamp_gold: { hue: GOLD, blink: 0, glass: GLASS_ELSE },
  fx_pt_light_streetlamp_red: { hue: [2.641, 0.587, 0.263], blink: 0, glass: GLASS_ELSE },
  fx_pt_light_streetlamp_blue: { hue: [0.78, 1.042, 1.221], blink: 0, glass: GLASS_ELSE },
  fx_pt_light_streetlamp_green: { hue: [0.569, 1.204, 0.248], blink: 0, glass: GLASS_ELSE },
  // The lit lamps of a house wear the street lamp's own picture: theirs is a bulb in the shade, which shines by itself.
  fx_pt_light_indoor_glow: { hue: GOLD, blink: 0, glass: 0.06, lit: true },
  // The small lights on antennas, shuttleports and harvesters: as wide as the solid middle of their pictures.
  fx_pt_light_blink_orange: { hue: [2.383, 0.667, 0.224], blink: 1, glass: 0.085 },
  fx_pt_light_blink_blue: { hue: [0.515, 0.846, 3.955], blink: 2, glass: 0.166 },
  fx_pt_light_blink_green: { hue: [0.221, 1.284, 0.48], blink: 3, glass: 0.133 },
  fx_pt_light_blink_yellow: { hue: [1.17, 1.015, 0.354], blink: 2, glass: 0.166 },
  // The blue one again on a tower's top, which never blinks and never goes out.
  fx_pt_light_constant_blue: { hue: [0.515, 0.846, 3.955], blink: 0, glass: 0.166, burns: BURNS.steady },
  // The one electric light SOE says is broken.
  fx_pt_flickering_light_electricblue: { hue: [0.39, 0.839, 4.396], blink: 0, glass: 0.166, burns: BURNS.broken },
  // Fires.
  fx_pt_burning_smokeandembers_md: { hue: FLAME_HUE, blink: 0, glass: 0.12, burns: BURNS.fire, flame: { rise: 0.1, power: 0.7 } },
  fx_pt_burning_smokeandembers_large: { hue: FLAME_HUE, blink: 0, glass: 0.35, burns: BURNS.fire, flame: { rise: 0.15, power: 3 } },
  fx_pt_campfire_s01: { hue: FLAME_HUE, blink: 0, glass: 0.2, burns: BURNS.fire, flame: { rise: 0.1, power: 1 } },
  fx_pt_campfire_smokeless_s01: { hue: FLAME_HUE, blink: 0, glass: 0.2, burns: BURNS.fire, flame: { rise: 0.1, power: 1 } },
  fx_pt_fire_huge_smokeless: { hue: FLAME_HUE, blink: 0, glass: 0.8, burns: BURNS.fire, flame: { rise: 3, power: 4 } },
  fx_pt_fountain_corl_brazier_round_s01: { hue: [1.763, 0.85, 0.241], blink: 0, glass: 1, burns: BURNS.fire, flame: { rise: 2.5, power: 6 } },
  fx_pt_lair_evil_fire_large_green: { hue: GREEN_FIRE, blink: 0, glass: 0.3, burns: BURNS.fire, flame: { rise: 0.8, power: 1 } },
  fx_pt_lair_evil_fire_large_green_nosmoke: { hue: GREEN_FIRE, blink: 0, glass: 0.3, burns: BURNS.fire, flame: { rise: 0.8, power: 1 } },
  fx_pt_lair_evil_fire_large_red: { hue: [3.247, 0.417, 0.155], blink: 0, glass: 0.3, burns: BURNS.fire, flame: { rise: 0.9, power: 1 } },
  fx_pt_lair_evil_fire_small: { hue: [0.303, 1.238, 0.698], blink: 0, glass: 0.15, burns: BURNS.fire, flame: { rise: 0.2, power: 0.35 } },
  // A candle's flame alone, without the star SOE laid over it: its light stands where that stood, in the flame's middle.
  fx_pt_candle_flame: { hue: [1.36, 0.94, 0.56], blink: 0, glass: 0.015, burns: BURNS.small, flame: { rise: 0.045, power: 0.03 } },
};

/** The same small fire on a pole is a torch: it burns quicker and gives less. By the models that carry one. */
const TORCH: LampLook = { hue: FLAME_HUE, blink: 0, glass: 0.1, burns: BURNS.torch, flame: { rise: 0.1, power: 0.35 } };
const TORCHES: Readonly<Record<string, LampLook>> = {
  thm_endr_tiki_torch_s01_l0_torch: TORCH,
  frn_all_tiki_torch_s1: TORCH,
  // The camps' light, a small fire in a bowl on a pole.
  frn_all_glow_light_s1: TORCH,
};

/** Seconds from one blink to the next, every one of them alike. */
export const BLINK_SECONDS = 2;
/** Points in a rhythm. */
export const BLINK_POINTS = 5;
/** How bright a blink stands over its two seconds, as its effect fades its picture: five pairs a rhythm, the time (a share of the whole) and the light then, straight between two. */
export const BLINKS = new Float64Array([
  0, 0, 0.0303, 1, 0.1178, 0.5859, 0.2862, 0.185, 1, 0, // orange
  0, 0, 0.0236, 1, 0.101, 0.8992, 0.3367, 0.2442, 1, 0, // blue and yellow
  0, 0, 0.0337, 1, 0.1481, 0.6473, 0.4074, 0.1628, 1, 0, // green
]);

/**
 * The glass that shines on each of the game's lamps, by its model: its radius, metres, a flat panel's that of a disc as large, and whether
 * the model has a piece of its own that shines. Where it has one that piece is seen from near by, and without one there is only what the
 * drawing puts there.
 */
const GLASS: Readonly<Record<string, readonly [number, boolean]>> = {
  thm_nboo_thed_imprv_streetlamp_s01: [0.08, true],
  mun_all_imprv_streetlamp_lg_s01: [0.14, true],
  mun_all_imprv_streetlamp_lg_s02: [0.17, true],
  mun_all_imprv_streetlamp_m_s01: [0.28, true],
  mun_all_imprv_streetlamp_m_s02: [0.09, true],
  mun_all_imprv_streetlamp_sm_s01: [0.04, false],
  mun_all_imprv_streetlamp_sm_s02: [0.15, true],
};

/**
 * How far that glass's middle stands from the foot of the effect SOE hung on it, metres in the model's own frame. Their picture was two and a
 * half metres wide, so a hand's breadth beside the lamp was not to be seen; the light itself, drawn there, would hang under a panel or over
 * three dishes. A model that is not here has its effect in its glass.
 */
const GLASS_AT: Readonly<Record<string, readonly [number, number, number]>> = {
  mun_all_imprv_streetlamp_lg_s01: [0, 0.1, 0],
  mun_all_imprv_streetlamp_lg_s02: [0, 0.15, 0],
  mun_all_imprv_streetlamp_m_s02: [0.1, -0.165, -0.145],
};
const HERE = [0, 0, 0] as const;

/** Where a street lamp's light burns on its model, from the foot of its effect, in the model's own frame. */
export function glassAt(model: string, lamp: LampLook): readonly [number, number, number] {
  return lamp.blink === 0 && !lamp.flame && Object.hasOwn(GLASS_AT, model) ? GLASS_AT[model] : HERE;
}

/** The lamp an effect file is, whatever folder it is named from, on the model that carries it (none for one that stands by itself), or null for every other effect. */
export function lampOf(file: string, model = ''): LampLook | null {
  const name = file.slice(file.lastIndexOf('/') + 1);
  const dot = name.indexOf('.');
  const key = dot < 0 ? name : name.slice(0, dot);
  if (!Object.hasOwn(LAMPS, key)) return null;
  const look = LAMPS[key];
  return look.flame && Object.hasOwn(TORCHES, model) ? TORCHES[model] : look;
}

/** Whether the lamps' own drawing stands for an effect, which is then never started. A fire's plays on: its row is the light it sends into the air, and its flames are drawn as they were. */
export function drawnByLamps(file: string): boolean {
  const look = lampOf(file);
  return look !== null && !look.flame;
}

/** The radius of the glass a lamp shines from on a model, metres. */
export function glassOf(model: string, lamp: LampLook): number {
  return lamp.blink === 0 && Object.hasOwn(GLASS, model) ? GLASS[model][0] : lamp.glass;
}

/** Whether a model is a street lamp with shining glass of its own. */
export function hasLampGlass(model: string): boolean {
  return Object.hasOwn(GLASS, model) && GLASS[model][1];
}

/** Whether a lamp's model has glass of its own that shines while the lamp burns. */
export function glassShines(model: string, lamp: LampLook): boolean {
  return lamp.blink === 0 && hasLampGlass(model);
}
