// A person from the catalogue as a finished look: a parts character (a player species for a dressed
// NPC, or the NPC's own parts model) with the entry's shape sliders and colours, and its outfit on,
// each piece in its own colours, the textures drawn before anything is cloned. A look is fixed by
// its entry, so one prototype serves every spawn of it: the clones share its geometry, its rendered
// textures and its materials, and so its compiled programs. Through its hold (lookShare.ts) it also
// shares every piece it has in common with the other looks: the same body's geometry, the same clothes,
// and every render of the same colours. The pictures its parts brought are the game's one list's
// (`sharedImages.ts`), as every model's are.
//
// No rig is fetched: a species rig is two hundred megabytes of clips, and an NPC plays its animation
// pack, which the mobile's animator binds to the clone by joint name.
import * as THREE from 'three';
import { Character } from '../../player/character.ts';
import type { MobileCatalogue } from './catalogue';
import { shareLook, type LookHold } from './lookShare.ts';
import { lookCacheKey } from './ownLooks.ts';
import { dressLook } from './dressLook.ts';
import type { MobileEntry } from './types';

export interface BuiltLook {
  /** The prototype: the character's group, its skeleton and every mesh worn, dressed and coloured. */
  scene: THREE.Group;
  /** Outfit pieces that would not go on, by item id: reported once, and the spawner says the outfit is short. */
  missing: string[];
  /** Where the body came from, for the console. */
  source: string;
}

/**
 * The key a look is cached under in the asset cache (never a file path, so it cannot collide with a model's): a look of the
 * owner's own (Map-maker II's thirteenth wave) carries its content's hash, so an edited one is never served from the cache.
 */
export function lookKey(entry: MobileEntry): string {
  return lookCacheKey(entry);
}

/** Whether an entry stands on a look (a parts body) rather than a plain model. */
export function isLook(entry: MobileEntry, cat: MobileCatalogue): boolean {
  if (entry.kind === 'dressed') return true;
  return cat.appearanceOf(entry)?.form === 'parts';
}

/** The folder, under assets-private/, whose parts.json is the body: a dressed entry's species, or the NPC's own parts model. */
export function lookFolder(entry: MobileEntry, cat: MobileCatalogue): string | null {
  if (entry.kind === 'dressed') return entry.species ? `characters/${entry.species}/` : null;
  const app = cat.appearanceOf(entry);
  if (!app || app.form !== 'parts') return null;
  return app.file.replace(/[^/]*$/, '');
}

/**
 * Build an entry's look: the body (and, for its own parts model, what the model wears by default),
 * the shape sliders, the shared colours (`custom`), then each outfit item from the wardrobe folder
 * the catalogue names, with its own colours as that item's private values; then wait until every
 * colour recipe has been drawn. Throws when the body will not load; a piece that will not go on is
 * left off and named in `missing`.
 *
 * The colours are drawn through the shared renders and the finished look is put on the shared pieces
 * before it is handed back (`shareLook`), so nothing it has in common with another look is kept, uploaded
 * or counted twice; `hold` is then what the look holds of them. A hold of no folder builds the look alone:
 * its geometry and its renders are its own, and only its pictures are shared.
 */
export async function buildLook(baseUrl: string, entry: MobileEntry, cat: MobileCatalogue, hold: LookHold): Promise<BuiltLook> {
  const folder = lookFolder(entry, cat);
  if (!folder) throw new Error(`${entry.id} has no parts body to build`);
  const dressed = entry.kind === 'dressed';
  // A dressed body starts bare (its outfit is the catalogue's, not the species pack's default
  // clothes); an NPC's own parts model wears what it was converted wearing.
  const character = await Character.load(baseUrl, dressed ? (entry.species ?? 'human_male') : (entry.appearance ?? entry.id), dressed ? [] : undefined, { dir: folder, skipRig: true, share: hold.folder === null ? undefined : hold });
  try {
    const missing = await dressLook(character, entry, baseUrl);
    // Every piece onto the shared one, now that nothing about the look will change again.
    shareLook(hold, character.lookSources());
    const scene = character.group;
    scene.name = `look:${entry.id}`;
    scene.updateMatrixWorld(true);
    return { scene, missing, source: `${folder}parts.json${missing.length ? `, ${missing.length} piece${missing.length === 1 ? '' : 's'} short` : ''}` };
  } finally {
    // What the finished look wears is its hold's by now; what its parts brought and it does not wear goes.
    character.letGo();
  }
}
