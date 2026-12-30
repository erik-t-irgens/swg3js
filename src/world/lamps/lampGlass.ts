// The glass of the game's own street lamps, which shines by the hour. SOE modelled a lamp's glass as a piece that is always bright, by day as by
// night; what is marked here goes dark and bright by the one number all the lamps out of doors burn by (`Lamps.burn`), read on the card
// (`core/gpu/gpuLampGlass.ts`), so nothing is built and no material is touched as the evening comes.
//
// Pure: no three, no DOM.

/**
 * The own field of a material that is a street lamp's shining glass. Its own, and enumerable, so three's key reads it and what is marked builds
 * its own program; and a word for its value, since the key holds a field's value and not its name (`airHazeMath.ts`' `SEE_PERSON`).
 */
export const LAMP_GLASS = 'swgLampGlass';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Whether a piece of a lamp's model is its glass: one with light of its own, or one that no light falls on. */
export function shinesItself(m: Any): boolean {
  return m.isMeshBasicMaterial === true || !!m.emissiveMap || (!!m.emissive && m.emissiveIntensity > 0 && m.emissive.r + m.emissive.g + m.emissive.b > 0);
}

/** Marks the glass among a lamp model's materials. */
export function markLampGlass(materials: Iterable<object>): void {
  for (const m of materials) if (shinesItself(m)) (m as Record<string, unknown>)[LAMP_GLASS] = 'lamp';
}

/** Whether a material is a street lamp's glass. */
export function isLampGlass(m: object | null | undefined): boolean {
  return !!m && (m as Record<string, unknown>)[LAMP_GLASS] === 'lamp';
}
