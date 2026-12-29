// The types of `zoneWays.js` (how a space zone is filled besides SWG's own bodies: plain JavaScript shared with the space body
// viewer) as the game's TypeScript reads them. The compiled model and its state are `system.js`', typed loosely.

import type { BeltKit } from './beltSky.ts';

export interface Way {
  x: number;
  y: number;
  z: number;
}
/** A light as chosen on the page: where from, and the angle of a fixed one. */
export interface ChosenLight {
  source?: string;
  azimuth?: number;
  elevation?: number;
}
/** One of the system's bodies in a zone: only what was moved away from the system's. */
export interface OwnNumbers {
  across?: number;
  up?: number;
  hold?: { yaw: number; pitch: number };
  /** Degrees across. */
  size?: number;
  /** So many times as far as the system has it. */
  distance?: number;
  tilt?: number;
  turn?: number;
  spin?: number;
  brightness?: number;
  shown?: boolean;
  look?: string;
  light?: ChosenLight;
}
/** A body the owner added to one of SWG's zones, its numbers whole. */
export interface AddedBody {
  name: string;
  yaw: number;
  pitch: number;
  size: number;
  distance: number;
  tilt?: number;
  turn?: number;
  spin?: number;
  brightness?: number;
  look?: string;
  light?: ChosenLight;
}
/** What is kept of a zone (the head of `zoneWays.js` says each). */
export interface ZoneWay {
  way?: 'system';
  world?: string;
  sunInGame?: true;
  pairs?: Record<string, string>;
  system?: { bodies: Record<string, OwnNumbers> };
  hide?: string[];
  added?: Record<string, AddedBody>;
  sun?: { yaw?: number; pitch?: number; colour?: string; brightness?: number };
}
/** One body to hang in a zone besides the pack's own. */
export interface ZoneRow {
  id: string;
  name: string;
  /** The game's planet whose ground it is, or ''. */
  world: string;
  kind: string;
  dir: Way;
  /** Degrees across. */
  size: number;
  /** For the draw order alone. */
  distance: number;
  look: string;
  /** The place its look was chosen by, or '' for a look of this zone's own. */
  place: string;
  colour: string;
  tilt: number;
  turn: number;
  /** Degrees a second about its axis. */
  spin: number;
  /** Its x, its axis and its meridian as columns, as `bodyPose.ts` writes one; null for a body the owner added. */
  pose: Float64Array | null;
  brightness: number;
  /** The way toward what lights it; null for the zone's own sun. */
  light: Way | null;
}
/** A body of the zone's star system: where it would hang, what is its own and what is tied, and its row (a belt has none). */
export interface ZoneBody {
  id: string;
  key: string;
  i: number;
  j: number;
  name: string;
  kind: string;
  belt: boolean;
  world: string;
  pair: string;
  ground: boolean;
  shown: boolean;
  own: OwnNumbers;
  tied: { yaw: number; pitch: number; size: number; look: string; spin: number } | null;
  row: ZoneRow | null;
}
/** The system's belts turned into the zone's sky: the same three fields a ground's motion hands the band. */
export interface ZoneBelts {
  beltKit: BeltKit;
  belts: Float64Array;
  beltCount: number;
}
export interface ZonePlace {
  id: string;
  /** A body of a zone of the owner's own: paired by its name. */
  own?: boolean;
  name?: string;
}
export interface WorldUnder {
  world: string;
  planet: string;
  body: string;
  system: string;
  sys: Record<string, unknown>;
}

export const SPACE_PAIRS: Readonly<Record<string, string>>;
export const OWN_RANGE: Readonly<Record<string, readonly [number, number]>>;
export const BELT_OWN: readonly [number, number];
export const OWN_START: Readonly<Record<string, number>>;
export const SPACE_LIGHTS: readonly string[];
export const OWN_LIGHTS: readonly string[];
export const ADDED_RANGE: Readonly<Record<'yaw' | 'pitch' | 'size' | 'distance' | 'tilt' | 'turn' | 'spin' | 'brightness', readonly [number, number]>>;
export const SYSTEM_FROM: number;
export function pairsOf(system: string, sys: Record<string, unknown>, places: readonly ZonePlace[], own?: Record<string, string> | null): Map<string, string | null>;
export function planetOfWorld(world: string): string;
export function worldsUnder(zone: string, systems: Iterable<readonly [string, Record<string, unknown>]>, spaceOf: (planet: string) => string | null): WorldUnder[];
export function worldOver(under: readonly WorldUnder[], chosen?: string): WorldUnder | null;
export function cleanLight(raw: unknown, sources: readonly string[], count?: { dropped: number }): ChosenLight | null;
export function cleanZoneWays(raw: unknown, count?: { dropped: number }): Record<string, ZoneWay>;
export function ownKeyOf(body: string, nth?: number): string;
export function zoneTurn(M: Record<string, unknown>, st: Record<string, unknown>, sun: Way): Float64Array;
export function turnWay(turn: Float64Array, v: Way): Way;
export function lightWay(light: ChosenLight | null | undefined, dir: Way, look: { kind?: string; adjust?: Record<string, unknown> } | null): Way | null;
export function zoneBodies(o: {
  system: string;
  M: Record<string, unknown>;
  st: Record<string, unknown>;
  poses: Float64Array;
  sizes: Float64Array;
  spins?: Float64Array | null;
  sun: Way;
  places?: readonly ZonePlace[];
  record?: ZoneWay | null;
  lookOf?: (item: { place: string | null; look: string | null }) => string | null | undefined;
  lookById?: (id: string) => { kind?: string; adjust?: Record<string, unknown> } | null;
}): { turn: Float64Array; pairs: Map<string, string | null>; bodies: ZoneBody[] };
export function addedRow(id: string, a: AddedBody, look?: { kind?: string; adjust?: Record<string, unknown> } | null, below?: readonly { id: string; name: string }[]): ZoneRow;
export function zoneBelts(M: Record<string, unknown>, st: Record<string, unknown>, turn: Float64Array, bodies: readonly ZoneBody[]): ZoneBelts | null;
export function coveredBy(row: { id: string; dir: Way; size: number; distance: number }, others: readonly { id: string; name: string; dir: Way; size: number; distance: number }[]): string;
export function plainColour(look: unknown): string;
