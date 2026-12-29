// What colour of light a bolt gives: the colour of the picture it is drawn with.
//
// The game's own bolts are particle effects, and a gun names the one it fires (a ship's by the
// projectile table, a hand gun's by its weapon effect). Our guns' own table keeps a colour too, for
// the plain bolt drawn where there is no such effect. The two were never held together: every ship
// but a TIE lit the clouds, and its own nose, red, whatever it fired, and a rifle firing green lit
// a wall red. So a bolt drawn as an effect takes its colour from here, by that effect's name, and
// everything that asks a bolt its colour (the clouds' light, the flash at the muzzle, the shot told
// to the other players) is answered with what is seen.
//
// The numbers are ours, by eye from the effects' own tints. An effect that is not named here (a
// rocket, a slug, a flame) leaves the gun's own colour as it stands.

const RED = 0xff4a2a;
const GREEN = 0x3af06a;
const BLUE = 0x4a74ff;

/** The colours by the effect's name: its file without the folder, the `fx_pt_` and the ending. */
const BY_PICTURE: Readonly<Record<string, number>> = {
  // The hand guns'.
  bolt_red: RED,
  laser_red: RED,
  bolt_green: GREEN,
  bolt_blue: BLUE,
  bolt_taper_green: 0xa8ff50,
  ball_electric_bolt_green: 0x3cffb0,
  ball_electric_bolt_green_sm: 0x3cffb0,
  // The ships'.
  bolt_red_space: RED,
  bolt_green_space: GREEN,
  bolt_green_repeater: GREEN,
  bolt_blue_space: BLUE,
  bolt_ion_cannon_ion: 0xa0b8ff,
  bolt_ion_cannon_proton: 0x5ab4ff,
  bolt_ion_cannon_acid_2: 0xd8d030,
  bolt_advanced_laser_cannon_laser: 0xfd98ff,
  bolt_flash_cannon_flash: 0xf0ff3c,
  bolt_flash_cannon_elite_flash: 0xa4ffd4,
  bolt_lightning_cannon_lightning: 0xa0f4ff,
  bolt_plasma: 0xaab0ff,
  bolt_null: 0xd0b0ff,
  bolt_railgun: 0x60e83c,
  bolt_vulcan: 0xffaa30,
  bolt_mining_mark1: 0xffb020,
  bolt_slug_thrower_disruptor: 0xffb428,
};

/** The three colours most guns fire, which the warm-up makes a plain bolt of each. */
export const BOLT_COLOURS: readonly number[] = [RED, GREEN, BLUE];

/** What each effect's path was found to be, so that a shot cuts no string: null where it is not named above. */
const known = new Map<string, number | null>();

/** The colour of a bolt drawn as `effect` (its path in its pack), or `plain`, the gun's own, where there is none or it is not named. */
export function boltColour(effect: string | null | undefined, plain: number): number {
  if (!effect) return plain;
  let c = known.get(effect);
  if (c === undefined) {
    const name = effect.slice(effect.lastIndexOf('/') + 1).replace(/^fx_pt_/, '').replace(/\.\w+$/, '');
    c = Object.hasOwn(BY_PICTURE, name) ? BY_PICTURE[name] : null;
    known.set(effect, c);
  }
  return c ?? plain;
}
