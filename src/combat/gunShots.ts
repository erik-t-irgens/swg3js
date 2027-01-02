// Which shot a gun of the packs fires, where the client's own row for it is only a stand-in.
//
// SOE gave every gun a row of its weapon effects, and some hundred of them the three plain ones: red for any pistol, green for
// any carbine, blue for any rifle. Among them are copies of guns that have a row of their own (a static E-11 carbine fires
// green where the E-11 fires red, a Striker for newcomers a red bolt where the Striker throws a slug), and a few whose own name
// says what they fire. Those take the shot, the flash, the hit and the sounds of the gun they are; the rest keep the plain row.
//
// Pure: no three, no DOM, so node runs it (`tools/swg/tests/gunRules.test.ts`).
import type { WeaponDef } from '../player/weapons';

/** A copy of another gun, by its name's end. */
const COPY = /_(static|generic|noob|npe)$/;
/** A gun that fires as another does. */
const LIKE: Readonly<Record<string, string>> = {
  carbine_dc15: 'rifle_dc15',
  carbine_slug: 'carbine_nym_slugthrower',
  heavy_lightning_beam: 'rifle_lightning_heavy',
  heavy_lightning_beam_static: 'rifle_lightning_heavy',
  heavy_rebel: 'pistol_scatter',
  pistol_ion_stunner: 'rifle_jawa_ion',
  pistol_wookiee_bowcaster: 'rifle_bowcaster',
  rifle_acid_beam: 'heavy_acid_beam',
  som_lava_cannon: 'som_republic_flamer',
  som_lava_cannon_generic: 'som_republic_flamer',
};

type Shot = Pick<WeaponDef, 'id' | 'fx'>;
/** Every gun of a rack given the shot of the gun it is a copy of, once, as the rack is read. Answers how many took another's. */
export function shareShots(weapons: readonly Shot[]): number {
  const by = new Map(weapons.map((w) => [w.id, w]));
  let took = 0;
  for (const w of weapons) {
    const of = LIKE[w.id] ?? (COPY.test(w.id) ? w.id.replace(COPY, '') : '');
    const fx = of ? by.get(of)?.fx : undefined;
    if (!fx || !w.fx || w.fx === fx || (fx.id === w.fx.id && fx.index === w.fx.index)) continue;
    w.fx = fx;
    took++;
  }
  return took;
}
