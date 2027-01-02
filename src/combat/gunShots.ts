// Which shot a gun of the packs fires, where the client's own row for it is only a stand-in.
//
// SOE gave every gun a row of its weapon effects, and some hundred of them the three plain ones: red for any pistol, green for
// any carbine, blue for any rifle. Among them are copies of guns that have a row of their own (a static E-11 carbine fires
// green where the E-11 fires red, a Striker for newcomers a red bolt where the Striker throws a slug), and a few whose own name
// says what they fire. Under the new gun rules those take the shot, the flash, the hit and the sounds of the gun they are; the rest
// keep the plain row. Under the game's own rules every gun has the row SOE gave it, so each copy keeps both and the switch puts one in
// (`putShots`, called by `setGunRules` in `gunRules.ts`).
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

type Shot = Pick<WeaponDef, 'id' | 'fx'> & Partial<Pick<WeaponDef, 'template' | 'like'>>;
/** A copy on the rack: its own row and its own name in the sound tables, and those of the gun it is a copy of. */
interface Copy {
  gun: Shot;
  fx: Shot['fx'];
  like: string | undefined;
  asFx: Shot['fx'];
  asLike: string | undefined;
}
let copies: Copy[] = [];

/** Every copy on the rack given the shot and the sounds of the gun it is (`shared`), or its own again. */
export function putShots(shared: boolean): void {
  for (const c of copies) {
    c.gun.fx = shared ? c.asFx : c.fx;
    const like = shared ? c.asLike : c.like;
    if (like === undefined) delete c.gun.like;
    else c.gun.like = like;
  }
}

/** The copies found on a rack as it is read, and given what `shared` says. Answers how many there are. */
export function shareShots(weapons: readonly Shot[], shared: boolean): number {
  putShots(false);
  copies = [];
  const by = new Map(weapons.map((w) => [w.id, w]));
  for (const w of weapons) {
    const of = LIKE[w.id] ?? (COPY.test(w.id) ? w.id.replace(COPY, '') : '');
    const is = of ? by.get(of) : undefined;
    const fx = is?.fx;
    if (!is || !fx || !w.fx || w.fx === fx || (fx.id === w.fx.id && fx.index === w.fx.index)) continue;
    copies.push({ gun: w, fx: w.fx, like: w.like, asFx: fx, asLike: is.like ?? is.template });
  }
  putShots(shared);
  return copies.length;
}
