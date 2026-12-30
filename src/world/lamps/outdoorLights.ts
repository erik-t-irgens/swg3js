// The world editor's lights outdoors (`RoomLightEdits.outdoor`, the lights file's rows of scope `outdoor`) put into the record of lamps:
// they glow as the street's own lamps do and burn by the same hour, and light nothing round them yet.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts` extension, no enum, no namespace, no constructor
// parameter properties.
import { rawToGameX, rawToGameZ } from '../../story/waypoints.ts';
import type { LightRow } from '../editFiles/lightsFile.ts';
import type { LampLook } from './lampEffects.ts';
import type { Lamps } from './lamps.ts';

/** What carries them all in the record, so that a landing of the file takes out what the last one put in. */
const CARRIER = { what: "the editor's lights outdoors" };
/** The radius of what shines, metres: a file says how bright and how far, never how large. */
const GLASS_M = 0.1;
/** The brightest one of them is drawn, in street lamps. */
const MOST = 4;

/** The rows of a world's file in force: their places in the file's frame, which on a planet is SWG's own about `centre`, and with none the game's. */
export function standOutdoorLights(lamps: Lamps, rows: readonly LightRow[], centre: { x: number; z: number } | null): void {
  lamps.drop(CARRIER);
  for (const r of rows) {
    // A light from one side only, as the sun's, stands nowhere.
    if (!r.pos || r.type === 'directional' || !(r.brightness! > 0)) continue;
    const [x, y, z] = r.pos;
    const c = r.color ?? [1, 1, 1];
    const bright = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    if (!(bright > 0)) continue;
    const look: LampLook = { hue: [c[0] / bright, c[1] / bright, c[2] / bright], blink: 0, glass: GLASS_M };
    lamps.put(CARRIER, look, centre ? rawToGameX(centre.x, x) : x, y, centre ? rawToGameZ(centre.z, z) : z, GLASS_M, false, false, Math.min(MOST, bright * r.brightness!));
  }
}
