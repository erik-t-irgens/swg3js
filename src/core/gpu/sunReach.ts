// The one answer on WebGPU to "how much of the sun reaches this point": two numbers, 0 to 1 each, what solid things let through and
// what cloud lets through. Whatever the sun lights asks here with the place it stands at, so no reader works a shade of its own:
//   - a lit fragment, walls, ships, people, the ground and the far rings alike: the suns' lights ask for it (`cloudSunLight.ts`);
//   - a leaf card, its share of its own tree's shade taken first (`gpuCard.ts`);
//   - the corner shading's sunlit share (`gpuSsao.ts`);
//   - a sample of the haze (`airTables.ts`), which stands for a whole cell of the air and is told of the land over all of it.
//
// **Solid things are put together by the darkest of them, the cloud by multiplying.** Two ways of telling that a hill or a wall
// stands in the way tell of the same shade, and multiplied they would darken the place twice where both see it; a cloud is another
// thing altogether and dims whatever the solid ones leave.
//
// Two solid things are known. The near shadow maps: each reader looks them up as it must (three's soft lookup at a fragment, four
// loads on a screen pass) and hands in what they say, so a map is read once a pixel however many ask; they are read only where they
// reach (three's cascades each stand under a branch on their own range), and a place outside them, or a thing that takes no shadow,
// hands in nothing. And the land's own long shadows (`landShadowGpu.ts`): every ridge and tower of the world out to the horizon, for
// both suns, looked up here. Within the reach of near maps that were handed in the land leaves the close blockers to them, so nothing
// is shaded by a tower twice, once finely and once in the land's coarse cells; where the maps fade at the end of their reach, and
// wherever none was handed in (a second sun, the far rings' edge, a thing that takes no shadow), the land has them all.
//
// The cloud's part is the light bake's (`cloudSunGpu.ts`): its soft edges and its ease at a low sun are worked into the baked light
// itself, so they come with it. The bake holds the light toward the first sun alone. The clouds' own picture asks that bake itself, for the
// place of a cloud a ship's shade falls on (`cloudGlowGpu.ts`): no hill's shade is laid on a cloud.
//
// A second sun has no cloud's part: it is null there and never a 1, so the reader writes no multiply for it and its program holds nothing.
// Each call writes its lookups into the program it is asked in, so a reader asks once and keeps what it was told.
//
// Nothing here is loaded on the WebGL path.
import * as TSL from 'three/tsl';
import { cloudSunAtViewNode, cloudSunNode } from '../../sky/clouds/cloudSunGpu.ts';
import { landSunAtViewNode, landSunNode, type AirCell } from './landShadowGpu.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const { float, min, positionView } = TSL as Any;

/**
 * Where the question is asked. A drawn fragment by its place before the camera (three's `positionView`); anything else, a compute's
 * sample or a screen pass's pixel, by its offset from this frame's camera (`cloudSun.ts`' `SUN_CAM`, for which the clouds' answer and the
 * land's are both laid, clouds drawn or not) in the world's axes (metres) and its height in the world, and
 * how far into the view it stands where it is a pixel of it, or the cell of air it stands for where it is a sample of the haze. Never
 * by its place from the world's middle, which is too far off to be told finely on the card.
 */
export type SunPlace = { readonly view: Any } | { readonly offset: Any; readonly height: Any; readonly depth?: Any; readonly air?: AirCell };

/** What gets through to a place, 0 to 1: past the solid things, of which the land is always asked, and through the cloud, null where none is known of. */
export interface SunReach {
  readonly solid: Any;
  readonly cloud: Any | null;
}

/**
 * The cloud's part alone, for whoever has the land's from elsewhere: the long rays' fan (`longFan.ts`) looks the land up as heights, one look
 * for every way of the eye over a place (`landShadowGpu.ts`' `landLook`), and asks only for the cloud at each of them. The offset and the height
 * are `sunReach`'s own.
 */
export const cloudAlone = (offset: Any, height: Any): Any => cloudSunNode(offset, height);

/** The place of the fragment being drawn. */
export const SUN_AT_FRAGMENT: SunPlace = { view: positionView };

/**
 * How much of a sun reaches `place`. `near` is what the near shadow maps say there, looked up the reader's own way, or null from a
 * reader that looks none up. `sun` is 1 for the light that casts (the first sun, the moon by night), 2 for a world's second sun: no
 * map is drawn from it and the cloud's bake holds the light toward the first alone, so the land is all that stands in its way.
 *
 * The land is told how far into the view the place stands only where near maps were handed in: it leaves the close blockers out within
 * their reach, and with no map asked nobody would tell of them.
 */
export function sunReach(place: SunPlace, near: Any | null = null, sun: 1 | 2 = 1): SunReach {
  const mapped = near !== null;
  const land = 'view' in place ? landSunAtViewNode(place.view, sun, mapped) : landSunNode(place.offset, place.height, (mapped ? place.depth : null) ?? float(-1), sun, place.air ?? null);
  return {
    solid: near === null ? land : min(near, land),
    cloud: sun === 2 ? null : 'view' in place ? cloudSunAtViewNode(place.view) : cloudSunNode(place.offset, place.height),
  };
}
