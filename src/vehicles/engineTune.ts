// How engines look, in numbers: the light in a nozzle, the plume behind it, how they answer the throttle, and the colours each
// family burns in. Every one is a matter of feel: a start with its reason, read live, for a slider to move. Which nozzle stands
// where is `nozzles.ts`, how hard it burns `engineThrust.ts`, and what draws it `engineLook.ts` and `src/core/gpu/gpuEngines.ts`.
//
// A colour is a hue in degrees (0 red, 30 orange, 60 yellow, 210 blue) and how deep it is (0 white, 1 with no white in it); how bright
// it is is `bright`'s. It is the light's own, not the screen's: the picture's film curve pulls a bright light toward yellow or cyan and
// then toward white, so a wall that shows amber is lit red, and the middle of the fire, in much the same colour, shows white.
import type { EngineFamily } from './nozzles.ts';

export type Rgb = [number, number, number];

/** What one family of engines burns like. */
export interface FamilyLook {
  /** The flame: the plume and, `rim` deeper, the edge of the fire in the nozzle and the wall it lights. */
  hue: number;
  depth: number;
  rim: number;
  /** What a boost does to the plume's colour: so many degrees round the wheel from the flame's, and so much paler. 0 and 0: nothing. */
  pushed: number;
  paler: number;
  /** The hot middle of the nozzle, and how bright it is against the others' (`bright`): less, and its colour is still seen in it. */
  middleHue: number;
  middleDepth: number;
  middle: number;
  /** The bell behind the nozzle's mouth: how deep it goes, in widths of the mouth (a band's height), and how wide the plate that burns at its end is against the mouth. */
  bell: number;
  plate: number;
  /** What lies on that plate: 0 nothing, 1 the streaks of a torn fire, 2 a wheel of petals with a ring of lights round it. */
  face: number;
  /** The plume's length against the others', and how torn it is: 0 a smooth cone, 1 licks of fire. */
  long: number;
  tear: number;
}

/** The most nozzles there is ever room for; `ENGINE_LOOK.places` is how many are drawn. */
export const MOST_PLACES = 256;

/** The look's one clock, 0 to 1 and round again every `every` seconds: every fire turns, streams and flickers a whole number of times in it, so nothing jumps where it starts over. */
export const ENGINE_CLOCK = { at: 0, every: 20 };

export const ENGINE_LOOK = {
  /** How many nozzles are lit at once, the nearest ships' first: thirty fighters and a corvette, with room left. */
  places: 160,
  /** The plume's length for everybody: 1 as below, 0 the nozzle alone. */
  plume: 1,
  /** The plume's length in nozzle widths, idling and flat out (the films': one or two in a cruise, about four at full), and how it grows between. */
  short: 0.7,
  full: 4,
  grows: 2.2,
  /** How much longer it burns while boosting, and how much more at the moment the boost is lit. */
  boosted: 0.25,
  leap: 0.8,
  /** How far the plume's soft edge reaches past the nozzle's, as a share of its half height: what spills over the metal round a long band. */
  spill: 0.55,
  /** How narrow the plume is at its tail, and what is left of its light when looked at straight along it: more, and it lies like a veil over the dark of the bell. */
  taper: 0.45,
  endOn: 0.25,
  /** Metres from the eye within which a plume has faded out, and from which it is whole. */
  nearFrom: 0.4,
  nearTo: 3,
  /** All of the light together; and the nozzle's alone, its fire, the wall that lights and the flare across it, with the plume left as it is. */
  glow: 1,
  surface: 1.5,
  /** How bright each part is against white paper in full light: the middle of a round nozzle's plate, of a long band's (wide enough to be seen with less, and its ribs drown in more), the bell's wall where it meets that plate and the plate's own edge, the plume, and the red of cooling metal. */
  bright: { core: 7, band: 2.8, edge: 2.6, plume: 1.2, ember: 0.5 },
  /** The most that wall and that edge come to however bright the rest burns, by the same measure: the film shows any colour much brighter than this as white. */
  ringMost: 2.5,
  /** How steeply that light climbs with how hard an engine burns: 1 in step with it; above that an idling engine is the darker against a full one. */
  climbs: 1.6,
  /** How much brighter it is while a boost burns, and how much brighter still at the moment one is lit. */
  boostLight: 0.2,
  leapLight: 0.4,
  /** The colour of the hot metal of a nozzle just shut off: a red with a little yellow in it, which goes first as it cools. */
  cooling: { hue: 10, depth: 0.95 },
  /** The burning plate at the bottom of a bell: how far in from its edge the family's colour has gone over into the white of its middle (a share of its half width: in every picture that edge is narrow and round; the ring round a cone has its own), the fire that turns on it (depth, turns a second), and how fast a torn plume streams (about its own half heights a second). */
  whole: 0.35,
  fire: 0.16,
  turn: 0.22,
  rush: 24,
  /** The ribs across a band: one every so many half heights, how much darker, and how much brighter one cell in four between them burns than the rest. */
  ribEvery: 0.42,
  rib: 0.34,
  cells: 0.5,
  /** The smallest a far nozzle is drawn, half its width in pixels (the smaller, the more it twinkles as it moves), and how slowly it dims from there on: 1 as real light does, 0 not at all. */
  spark: 1.6,
  dims: 0.45,
  /** Metres at which the last of a far ship's lights is gone. */
  reach: 9000,
  /** The throttle: seconds for the light to come up, to fall, and for the leap of a boost to settle; seconds a nozzle takes to cool through red. */
  up: 0.3,
  down: 0.8,
  settle: 0.7,
  cool: 1.6,
  /** The least an engine burns while it runs at all. */
  idle: 0.35,
  /** A machine longer than this lights its engines one after another: metres, seconds between two, and seconds each takes. */
  big: 45,
  gap: 0.16,
  light: 0.55,
  /** How much the light flickers, well and unwell (overheated, or the hull more than half gone). */
  flicker: 0.05,
  ill: 0.5,
  /** The flare across an engine one looks into: how strong (1 as the brightest of the corvette's look, 0 none), and how far its level streak runs, in half heights of its glow. */
  flare: 1,
  flareLong: 2.4,
  /** How differently each of a ship's engines burns, a share of its light either way (the corvette's in the films, some white and some amber, are the look; more than a few parts in a hundred reads as an engine that fails). */
  apart: 0.06,
  /**
   * The shimmer behind an engine: how strong, how many times the plume's length the hot air reaches (it outlives the flame), and
   * how wide it has spread at its end, in nozzle heights. A strength of 1 is what the game gave its lava; behind something as
   * small as an engine that moves an edge by a pixel, which nobody sees, and at three times that by three or four, and a straight
   * line wavers. The Graphics page's row moves the lava's and this together.
   */
  shimmer: 3,
  shimmerLong: 2,
  shimmerWide: 2.2,
  /** Metres a second it streams at flat out, a quarter of it idling. */
  stream: 24,
  /**
   * Which machine burns in which is `FAMILIES` in `nozzles.ts`. The first seven are after the pictures of the films and games the
   * owner gathered, each so lit that our screen shows the picture's own colour (what that is stands behind each); the rest are
   * starts of ours.
   */
  families: {
    // Shows 342 deg, depth 0.85: a hot pink, its middle white with a breath of it.
    xwing: { hue: 347, depth: 0.92, rim: 0.03, pushed: 0, paler: 0, middleHue: 342, middleDepth: 0.85, middle: 1, bell: 0.55, plate: 0.6, face: 2, long: 1, tear: 0.12 },
    // 355, 0.80: a clear red round a small white middle.
    ywing: { hue: 355, depth: 0.88, rim: 0.03, pushed: 0, paler: 0, middleHue: 355, middleDepth: 0.85, middle: 1, bell: 0.8, plate: 0.5, face: 0, long: 1, tear: 0.12 },
    // 33, 0.80: gold, and its middle pale gold (38, 0.45), not white.
    awing: { hue: 22, depth: 0.92, rim: 0.03, pushed: 0, paler: 0, middleHue: 18, middleDepth: 0.94, middle: 0.27, bell: 0.7, plate: 0.6, face: 0, long: 1, tear: 0.12 },
    // 19, 0.94: deep amber, redder where it is dimmer; the great rebel ships' plumes turn coral red at full push.
    corvette: { hue: 11, depth: 0.98, rim: 0.02, pushed: -8, paler: 0.1, middleHue: 16, middleDepth: 0.95, middle: 1, bell: 1.1, plate: 0.75, face: 1, long: 1, tear: 0.12 },
    // 218, 0.86: a deep blue, its middle blue-white.
    republic: { hue: 222, depth: 0.9, rim: 0.04, pushed: 0, paler: 0, middleHue: 214, middleDepth: 0.8, middle: 1, bell: 0.6, plate: 0.7, face: 2, long: 1, tear: 0.1 },
    // 214, 0.80, and its middle pale blue (198, 0.45), not white.
    destroyer: { hue: 224, depth: 0.92, rim: 0.04, pushed: 0, paler: 0, middleHue: 222, middleDepth: 1, middle: 0.27, bell: 0.35, plate: 0.8, face: 0, long: 0.6, tear: 0.05 },
    // 200, 0.62: cyan, its middle white with a breath of it.
    falcon: { hue: 211, depth: 0.8, rim: 0.05, pushed: 0, paler: 0, middleHue: 206, middleDepth: 0.8, middle: 0.7, bell: 0.2, plate: 0.5, face: 0, long: 0.6, tear: 0.05 },
    imperial: { hue: 3, depth: 0.92, rim: 0.03, pushed: 0, paler: 0, middleHue: 11, middleDepth: 0.32, middle: 1, bell: 0.8, plate: 0.55, face: 0, long: 0.8, tear: 0.08 },
    amber: { hue: 23, depth: 0.86, rim: 0.05, pushed: 0, paler: 0, middleHue: 39, middleDepth: 0.34, middle: 1, bell: 0.8, plate: 0.6, face: 0, long: 0.9, tear: 0.15 },
    pod: { hue: 11, depth: 0.98, rim: 0, pushed: 0, paler: 0, middleHue: 34, middleDepth: 0.7, middle: 1, bell: 0.5, plate: 0.8, face: 0, long: 1.5, tear: 0.9 },
    speeder: { hue: 213, depth: 0.67, rim: 0.05, pushed: 0, paler: 0, middleHue: 201, middleDepth: 0.14, middle: 1, bell: 0.5, plate: 0.7, face: 0, long: 0.5, tear: 0.1 },
  } as Record<EngineFamily, FamilyLook>,
};

/** What a family's numbers come to: the colours a nozzle's row is written with, made again when one of them moves; and what the cooling metal's do. */
export const FAMILY_COLOURS = {} as Record<EngineFamily, { readonly core: Rgb; readonly edge: Rgb; readonly plume: Rgb; readonly pushed: Rgb }>;
export const COOLING_COLOUR: Rgb = [1, 1, 1];
for (const family of Object.keys(ENGINE_LOOK.families) as EngineFamily[]) FAMILY_COLOURS[family] = { core: [1, 1, 1], edge: [1, 1, 1], plume: [1, 1, 1], pushed: [1, 1, 1] };
colourAll();

/** A hue in degrees, so deep, as linear light with its strongest channel at `bright`. */
function lightOf(hue: number, depth: number, out: Rgb, bright = 1): void {
  const s = Math.min(1, Math.max(0, depth));
  for (let i = 0; i < 3; i++) {
    const k = ([5, 3, 1][i] + hue / 60) % 6;
    out[i] = bright * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)));
  }
}
function colourAll(): void {
  for (const family of Object.keys(FAMILY_COLOURS) as EngineFamily[]) {
    const f = ENGINE_LOOK.families[family];
    const c = FAMILY_COLOURS[family];
    lightOf(f.hue, f.depth, c.plume);
    lightOf(f.hue + f.pushed, f.depth - f.paler, c.pushed);
    lightOf(f.hue, f.depth + f.rim, c.edge);
    lightOf(f.middleHue, f.middleDepth, c.core, f.middle);
  }
  lightOf(ENGINE_LOOK.cooling.hue, ENGINE_LOOK.cooling.depth, COOLING_COLOUR);
}

/** What a number may be typed as, least and most, where it is not 0 to 100: a time is never nought, and a colour stays a colour. */
const HELD: Record<string, readonly [number, number]> = {
  places: [0, MOST_PLACES],
  spark: [0, 20],
  dims: [0, 4],
  reach: [10, 60000],
  big: [0, 10000],
  up: [0.01, 20],
  down: [0.01, 20],
  settle: [0.01, 20],
  cool: [0.01, 60],
  light: [0.01, 20],
  ribEvery: [0.05, 20],
  climbs: [0.1, 6],
  hue: [0, 360],
  depth: [0, 1],
  rim: [0, 1],
  pushed: [-180, 180],
  paler: [0, 1],
  whole: [0.01, 1],
  bell: [0, 10],
  face: [0, 2],
  apart: [0, 1],
  plate: [0.05, 1],
  middleHue: [0, 360],
  middleDepth: [0, 1],
  ringMost: [0.01, 100],
  tear: [0, 1],
  long: [0, 10],
};

/** Numbers of the look set by their names, as `__debug.engineLook` takes them (`{ plume: 1.5, families: { pod: { hue: 20 } } }`); words come back for what was refused or held. */
export function tuneEngineLook(o: Record<string, unknown>): string[] {
  const words = put(ENGINE_LOOK as unknown as Table, o, '');
  colourAll();
  return words;
}
type Table = { [k: string]: number | Table };
function put(into: Table, o: Record<string, unknown>, path: string): string[] {
  const words: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    const was = Object.hasOwn(into, k) ? into[k] : undefined;
    if (was === undefined) words.push(`no number is called ${path}${k}`);
    else if (typeof was === 'object') words.push(...(v && typeof v === 'object' ? put(was, v as Record<string, unknown>, `${path}${k}.`) : [`${path}${k} holds several numbers`]));
    else if (typeof v !== 'number' || !Number.isFinite(v)) words.push(`${path}${k} wants a number`);
    else {
      const [least, most] = HELD[k] ?? [0, 100];
      into[k] = Math.min(most, Math.max(least, v));
      if (into[k] !== v) words.push(`${path}${k} held to ${into[k]}`);
    }
  }
  return words;
}
