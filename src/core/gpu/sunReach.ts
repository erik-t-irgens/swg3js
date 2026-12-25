// The one answer on WebGPU to "how much of the sun reaches this point": two numbers, 0 to 1 each, what solid things let through and
// what cloud lets through. Whatever the sun lights asks here with the place it stands at, so no reader works a shade of its own:
//   - a lit fragment, walls, ships, people, the ground and the far rings alike: the sun's light asks for it (`cloudSunLight.ts` lays
//     the cloud's part on the light's colour, `sun.ts` the solid part where a thing takes shadow);
//   - a leaf card, its share of its own tree's shade taken first (`gpuCard.ts`);
//   - the corner shading's sunlit share (`gpuSsao.ts`);
//   - a sample of the haze (`airTables.ts`).
//
// **Solid things are put together by the darkest of them, the cloud by multiplying.** Two ways of telling that a hill or a wall
// stands in the way tell of the same shade, and multiplied they would darken the place twice where both see it; a cloud is another
// thing altogether and dims whatever the solid ones leave.
//
// The near shadow maps are the solid thing known today. Each reader looks them up as it must (three's soft lookup at a fragment,
// four loads on a screen pass) and hands in what they say, so a map is read once a pixel however many ask; they are read only where
// they reach (three's cascades each stand under a branch on their own range), and a place outside them, or a sample of the haze,
// hands in nothing. The cloud's part is the light bake's (`cloudSunGpu.ts`): its soft edges and its ease at a low sun are worked into
// the baked light itself, so they come with it.
//
// A part with nothing to say is null and never a 1: the reader then writes no multiply for it, and its program holds nothing for it.
// Each call writes its lookup into the program it is asked in, so a reader asks once and keeps what it was told.
//
// Nothing here is loaded on the WebGL path.
import * as TSL from 'three/tsl';
import { cloudSunAtViewNode, cloudSunNode } from '../../sky/clouds/cloudSunGpu.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { positionView } = TSL as Any;

/**
 * Where the question is asked. A drawn fragment by its place before the camera (three's `positionView`); anything else, a compute's
 * sample or a screen pass's pixel, by its offset from the clouds' camera in the world's axes (metres) and its height in the world.
 * Never by its place from the world's middle, which is too far off to be told finely on the card.
 */
export type SunPlace = { readonly view: Any } | { readonly offset: Any; readonly height: Any };

/** What gets through to a place, 0 to 1: past the solid things and through the cloud. Null where nothing of that kind is known. */
export interface SunReach {
  readonly solid: Any | null;
  readonly cloud: Any | null;
}

/** The place of the fragment being drawn. */
export const SUN_AT_FRAGMENT: SunPlace = { view: positionView };

/**
 * How much of a sun reaches `place`. `near` is what the near shadow maps say there, looked up the reader's own way, or null from a
 * reader that looks none up. `sun` is 1 for the light that casts (the first sun, the moon by night), 2 for a world's second sun:
 * no map is drawn from it and the bake holds the light toward the first alone, so all of it gets through.
 */
export function sunReach(place: SunPlace, near: Any | null = null, sun: 1 | 2 = 1): SunReach {
  if (sun === 2) return { solid: null, cloud: null };
  return { solid: near, cloud: 'view' in place ? cloudSunAtViewNode(place.view) : cloudSunNode(place.offset, place.height) };
}
