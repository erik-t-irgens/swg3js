// The types of `places.js` (SWG's places and the rules the game places them by, plain JavaScript shared with the space
// body viewer) as the game's TypeScript reads them (pass 2, wave 5, maker S). Only the numbers; the reader of a pack's
// sky and the places' records are typed loosely.

export const CELESTIAL_DISTANCE: number;
export const DISC_FILL: number;
export const GLOW_FILL: number;
export const STAR_DISC_FILL: number;
export const STAR_GLOW_FILL: number;
export const DAY_NIGHT_SPLIT: number;
export const SWG_LIGHT_ELEVATION: number;
export const CLIENT_DAY_SECONDS: number;
export const SPACE_FRAME: { distance: number; radius: number };
export function skyDirection(yawDeg: number, pitchDeg: number): { x: number; y: number; z: number };
export function yawPitchOf(d: { x: number; y: number; z: number }): { yaw: number; pitch: number };
export function offsetDir(dir: { x: number; y: number; z: number }, yawDeg: number, pitchDeg: number): { x: number; y: number; z: number };
/** A light held against a body as one sees it: `azimuthDeg` round its disc (0 from the right, 90 from above), `elevationDeg` toward the eye. */
export function heldLight(dir: { x: number; y: number; z: number }, azimuthDeg: number, elevationDeg: number): { x: number; y: number; z: number };
export function dayAt(hours: number): Record<string, unknown>;
export function clockText(hours: number): string;
export function skySquareDegrees(size: number): number;
export function skyOfPack(id: string, sky: Record<string, unknown>, zone?: Record<string, unknown> | null): Record<string, unknown>;
export function worldName(id: string): string;
/** The star the game lights a zone by (`suns.ts`' own rule), of its star pictures; null where it has none. */
export function pickZoneSun(stars: readonly { shader: string; size: number; yaw: number; pitch: number; img: unknown }[]): { sun: { yaw: number; pitch: number } | null; groups: unknown[] };
/** The curves the game's lights are read by (three's sRGB). */
export function srgbToLinear(c: number): number;
export function linearToSrgb(c: number): number;
export function buildPlaces(skies: Map<string, Record<string, unknown>>, extras?: unknown[]): Record<string, unknown>[];
export function unknownPlace(id: string): Record<string, unknown>;
