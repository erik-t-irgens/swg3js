// The light in a space zone in true orbit (`src/sky/system/zoneOrbit.ts`): how much of the sun's light the world, its air and its
// moons leave the place the zone hangs, and what that does to the lights a ship is seen by.
//
// **Two things stand apart here.** The sun's own strength is what lights the planets, the moons and their rims, which hang far
// off and are in nobody's shadow because the zone is. What the shadow takes is taken from the ships, the stations, the effects
// and the sky's light on them, and how much of it is taken is the owner's (`ZoneOrbit.dark`): with all of it a ship behind the
// world is lit by the stars, some millionths of the sun, and nothing of it is left to fly by.
//
// Pure: no three, no page. A frame allocates nothing.
import type { ZoneOrbit } from '../sky/system/zoneOrbit.ts';
import type { SkyLighting } from '../world/sky.ts';

const LR = 0.2126;
const LG = 0.7152;
const LB = 0.0722;

/** The least of a light that is left: far under anything seen, and still something `back` can be worked from. */
const LEAST = 1e-6;

export class ZoneLight {
  /** What is left of the sun's light on the ships, r, g, b: 1 less `dark` of what the shadow takes. */
  readonly left = new Float64Array([0.5, 0.5, 0.5]);
  /** One over it: what gives the whole sun back to what stands beyond the shadow (the bodies, their rims, the far gas). */
  readonly back = new Float64Array([0.5, 0.5, 0.5]);
  /** What the shadow itself leaves, as brightness: for what sees the sun, never for what is lit by it. */
  sun = 0.5;
  /** How much of the world's face its moons and its giant leave in the sun, written before `step` by whoever knows their shadows on it (`ZoneFrame`). */
  readonly face = new Float64Array([1]);
  /** What is left of the fill light, which here is the world's own shine: by how much of its lit face the zone sees. */
  shine = 0.5;

  /** This moment's shares, from the record `orbitStep` has just written. */
  step(orbit: ZoneOrbit): void {
    const s = orbit.share;
    const dark = orbit.dark;
    const o = this.left;
    const b = this.back;
    for (let k = 0; k < 3; k++) {
      const v = 1 - dark * (1 - s[k]);
      o[k] = v > LEAST ? v : LEAST;
      b[k] = 1 / o[k];
    }
    this.sun = LR * s[0] + LG * s[1] + LB * s[2];
    this.shine = 1 - dark * (1 - orbit.worldLit[0] * this.face[0]);
  }

  /** The frame's lights dimmed in place, once, after the sky has written them anew. */
  dim(L: SkyLighting): void {
    const o = this.left;
    L.main.r *= o[0];
    L.main.g *= o[1];
    L.main.b *= o[2];
    L.ambient.r *= o[0];
    L.ambient.g *= o[1];
    L.ambient.b *= o[2];
    L.bounce.r *= o[0];
    L.bounce.g *= o[1];
    L.bounce.b *= o[2];
    L.fillScale *= this.shine;
  }
}
