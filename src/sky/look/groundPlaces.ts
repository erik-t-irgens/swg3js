// A ground sky's places he moved or sized on their page of the space body viewer, in the game (the GPU port's pass 2, wave 6,
// maker K; waves 4b and 5 carried a space place's alone, and a ground place's size or direction never reached the game). Save
// to game writes each of SWG's slots' and celestials' own numbers he set (`viewer/gameBodies.mjs`' `groundPlacesForGame`):
// the size, as that page shows it (degrees across the square SWG draws, `2 atan(size / 3)`), and for a celestial, a second
// sun and a second moon the yaw and pitch (a celestial's place in the sky, a second body's offset from the light, as SWG's file
// has them). The game reads them at a loading screen (`bodiesFile.ts`' `places`) and lays them over SWG's sky file before the
// sky is made (`World.loadSky`, through `SwgSky.load`'s own hook for a sky made of parts), so the cards, the looks they wear
// and the motion's places all start from his numbers; a glow keeps its share of its disc. A place with none keeps SWG's. Under
// an applied star system the system still places and sizes the bodies it names (the viewer draws it so too).
//
// WebGPU's alone, as the file is (`World.loadSky`). Pure but for reading the file as read: the node test runs it.
import type { SkyData } from '../../world/sky.ts';
import { SKY_BODIES } from './bodiesFile.ts';
import { pictureNameOf } from '../system/skyMotion.ts';

const DEG = Math.PI / 180;

/** What the last loading screen laid, for the console (`__debug.sky({ bodies: true })`'s `groundPlaces`): the world and each place's numbers. */
export const GROUND_PLACES_LAID: { world: string; places: Record<string, { yaw?: number; pitch?: number; sizeDeg?: number; size?: number }> } = { world: '', places: {} };

/** A square's degrees across (the size on the viewer's page of it) as SWG's size: the inverse of `2 atan(size / 3)`. */
export function sizeOfDegrees(deg: number): number {
  const d = deg < 0.01 ? 0.01 : deg > 179 ? 179 : deg;
  return 3 * Math.tan((d * DEG) / 2);
}

/** One place's numbers from the file (the reader's ranges held already), or null. */
type GroundEdit = { yaw?: number; pitch?: number; size?: number };

/**
 * The file's ground places of `world` laid over its sky's data, or null where the file names none of them (the sky as SWG's
 * file has it, to the byte). `edits` is the file's `places` (the read file's by default); `laid` is told what was laid (the console's
 * record by default: who reads a ground's sky for something else, as a space zone does, hands one of its own).
 */
export function groundPlacesMix(world: string, edits: Record<string, GroundEdit> | null | undefined = SKY_BODIES.file?.places, laid: typeof GROUND_PLACES_LAID = GROUND_PLACES_LAID): ((d: SkyData) => SkyData) | null {
  laid.world = world;
  laid.places = {};
  if (!edits) return null;
  const prefix = `${world}:`;
  const mine = Object.keys(edits).filter((id) => id.startsWith(prefix) && !id.startsWith('space_'));
  if (!mine.length) return null;
  return (d: SkyData): SkyData => {
    // (the sky round's fixer) `placeSizes`: his sizes for the world's own extra places, beside SWG's data (`skyPlacesOf` reads them)
    const out: SkyData & { placeSizes?: Record<string, number> } = { ...d, celestials: d.celestials.map((c) => ({ ...c })) };
    const lay = (c: { size: number; glowSize: number; yaw?: number; pitch?: number } | null, id: string, turns: boolean): typeof c => {
      const e = edits[id];
      if (!c || !e) return c;
      const o = { ...c };
      if (typeof e.size === 'number') {
        const size = sizeOfDegrees(e.size);
        // A glow keeps its share of its disc.
        if (o.size > 0) o.glowSize = (o.glowSize * size) / o.size;
        o.size = size;
      }
      if (turns && typeof e.yaw === 'number') o.yaw = e.yaw;
      if (turns && typeof e.pitch === 'number') o.pitch = e.pitch;
      laid.places[id] = { yaw: o.yaw, pitch: o.pitch, size: o.size, sizeDeg: (2 * Math.atan(o.size / 3)) / DEG };
      return o;
    };
    out.sun = lay(d.sun, `${world}:sun`, false) as SkyData['sun'];
    out.supplementalSun = lay(d.supplementalSun, `${world}:sun2`, true) as SkyData['supplementalSun'];
    out.moon = lay(d.moon, `${world}:moon`, false) as SkyData['moon'];
    out.supplementalMoon = lay(d.supplementalMoon, `${world}:moon2`, true) as SkyData['supplementalMoon'];
    // A celestial by its picture's name, `#n` where the picture repeats (`skyMotion.ts`' `skyPlacesOf`, the viewer's ids).
    const counts: Record<string, number> = {};
    const swgIds = new Set([`${world}:sun`, `${world}:sun2`, `${world}:moon`, `${world}:moon2`]);
    out.celestials = out.celestials.map((c) => {
      const name = pictureNameOf(c.image?.file) ?? 'unnamed';
      counts[name] = (counts[name] ?? 0) + 1;
      const id = `${world}:celestial:${name}${counts[name] > 1 ? '#' + counts[name] : ''}`;
      swgIds.add(id);
      return lay(c, id, true) as typeof c;
    });
    // (the sky round's fixer) his sizes for the world's own extra places (one SWG's file has no square for: Mustafar's Jestefad
    // and Lefrani), which the motion's places take for their size (`skyMotion.ts`' `skyPlacesOf`), so a body he sized on
    // its page is that size in the game as in the viewer; a place's yaw and pitch stay the viewer's (the system places it)
    const sizes: Record<string, number> = {};
    let any = false;
    for (const id of mine) {
      const e = edits[id];
      if (swgIds.has(id) || !e || typeof e.size !== 'number' || !(e.size > 0)) continue;
      sizes[id] = e.size;
      laid.places[id] = { sizeDeg: e.size };
      any = true;
    }
    if (any) out.placeSizes = sizes;
    return out;
  };
}
