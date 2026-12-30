// The game's reader of the space body viewer's Save to game (the GPU port's pass 2, wave 4; the owner's answer to the
// design's question 1): `public/sky/bodies.json`, which the viewer writes (`viewer/gameBodies.mjs`) and he commits as he
// does his maps. Read again at every loading screen (`World.load` behind it), so a Save to game shows at the next one.
//
// It holds numbers only, and this reader keeps it so whatever the file says: his generated looks (recipe, seed, dials,
// size, air), which place wears which, the systems he applied, each ground world's air dials, the photos of his he marked
// to ship (by name under `sky/pictures/`), and a credits line. A string is kept only where it is a colour (`#rrggbb`), a
// short word (a recipe, a mode, an id) or a shipped photo's path; anything else is dropped, a look a place names that the
// file does not hold is dropped with it, and a file of a later version or not an object is refused whole.
//
// **What draws from it** (pass 2, wave 4b, maker A): a place's look is what its body wears (`lookPictures.ts`'s `lookOfPlace`,
// baked on the card behind the screen, `skyLooks.ts`), and a ground world's saved air is that world's air (`applyFileAir`,
// behind the screen before the world's air is made): the sky from its ground, and the world seen from space where the look it wears
// there names no air of its own. The applied systems wait for wave 5.
//
// **How the viewer's air dials reach the game** (`gameAirOf`; the README says it for the owner too). A viewer dial with a twin
// among the game's own air dials sets that dial exactly as the live dial would (`tuneAirDials`):
//   - Haze (clear-day visibility), km -> the world's `visibilityKm` (held to the game's 0.2 to 300 km: at 300 the game's haze is
//     nought, as the viewer's 1000 is);
//   - Haze colour -> the world's `hazeR`, `hazeG`, `hazeB` (each channel's share of the haze's scattering, its brightest 1:
//     the viewer's own `hazeTintFromHex`);
//   - Haze forward glow (the viewer's `hazeG`, its phase's g) -> the world's `glow` ("Glow round the sun", the sky and light fix
//     round's dial, held to its 0 to 0.95 as the viewer's is). A record field until the two lines met (22 November); now the dial
//     is the one number every path lays (the run's rows, the fit's ask, a body's record), so the file and the dial never fight:
//     the file sets the dial at each loading screen as it sets the visibility, the owner's live move holds until the next.
//   - (pass 2, wave 6) Smoke and ash (depth, fine or coarse, brightness, brown, height, thickness, forward glow), Glow from below
//     and Glow colour -> the world's dials of the same names (`smokeDepth` ... `glowKelvin`), held to their ranges; a look that
//     names none leaves the world's own (none to start but Mustafar's measured plume).
// A dial with no twin among the game's dials but naming a field of the game's record that no fit moves sets that field on the
// world's record (`airParams.ts`'s `AIR_FILE_FIELDS`, laid over by `worldRecord`, so the fitted rows, the twin and the body's
// record all carry it):
//   - Planet radius -> the record's bottom; Thickness -> its top (the bottom plus it);
//   - How fast it thins -> Rayleigh's scale height (the ozone's centre and half width scaled by it, as the viewer's record does);
//   - Haze height -> the haze's scale height; Haze brightness -> its single-scattering albedo (its extinction split again by
//     it); Ground bounce -> the ground's albedo in every channel.
// The rest stay the viewer's (`VIEWER_ONLY_AIR`, listed for the owner): Sky colour and Sky strength (Rayleigh's colour and
// amount) and Ozone, which the game fits to SWG's own sky of each hour (`airFit.ts`, with its steer dial), so a saved value would
// fight the fit; Limb brightness and Twilight brightness, the rim's gains, one pair for every body in the game
// (`BODY_TUNE.limb`, `.twilight`), not a world's; and the look's lighting dials (limb darkening, glint, cloud relief, silver
// edge and shadows, night-side fill), which shape how the viewer lights a look's surface, not the air.
//
// Rule for this file (node runs it with type stripping for the tests): every value import with its `.ts` extension,
// nothing that touches the page at load.

import { fetchPublic } from '../../world/packFiles.ts';
import { AIR_DIAL_RANGE, AIR_FILE_FIELD_NAMES, AIR_SAVED, airDialsOf, setAirFileFields, setClearDay, tuneAirDials, type AirFileFields } from '../air/airParams.ts';
import { SMOKE_DIAL_NAMES } from './airProfile.js';
import { HELD_DISTANCE_KM } from '../bodies/heldBodies.ts';
import { ADDED_RANGE, SPACE_LIGHTS, cleanLight, cleanSwgAway, cleanZoneWays, swgIsAway, type ChosenLight, type SwgAway, type ZoneWay } from '../system/zoneWays.js';
import { linearToSrgb, pickZoneSun, srgbToLinear } from '../system/places.js';
import { modelLook } from './looks.js';
import type { SkyData } from '../../world/sky.ts';

/** The version this reader knows (the viewer's `GAME_BODIES_VERSION`). */
export const BODIES_VERSION = 1;
/** Where the file is, under the site's public folder. */
export const BODIES_PATH = 'sky/bodies.json';
/** Where his shipped photos are, under the same. */
export const BODIES_PICTURES = 'sky/pictures/';

type Plain = number | boolean | string | null | Plain[] | { [k: string]: Plain };

/** One look as the file keeps it: the viewer's look, numbers only. */
export interface BodyLook {
  name: string;
  /** What it is drawn on; 'model' is a model of ours (`looks.js`' `MODEL_LOOKS`), which `model` names. */
  kind: 'sphere' | 'dome' | 'sheet' | 'model';
  model?: string;
  layers: Record<string, Record<string, Plain>>;
  adjust: Record<string, Plain>;
  generated: Record<string, Plain> | null;
  air: Record<string, Plain> | null;
}

/**
 * A body held still in a ground world's sky (pass 2, wave 4b; the brief's `held` key): the Death Star over Endor, any of SWG's
 * sky sprites he places. `picture` a sky pack picture's SWG name with no extension; `yawDeg`, `pitchDeg` and `size` SWG's
 * celestial numbers as the converter writes them; `rollDeg` its turn on the card; `light` its brightness's scale (1 as
 * converted); (the Death Star in Endor's eclipses) `distanceKm` its distance from the world's middle, which sets its light
 * through the eclipses alone (0 none; a file of before it reads `HELD_DISTANCE_KM`). Numbers and one plain word, nothing else.
 */
export interface HeldBody {
  picture: string;
  yawDeg: number;
  pitchDeg: number;
  size: number;
  rollDeg: number;
  light: number;
  distanceKm: number;
}

/** The pictures a held body may name (a sky pack's, by SWG's names): the Death Star's four stages and SWG's two ship sprites. */
export const HELD_PICTURES = ['moon_deathstar1', 'moon_deathstar2', 'moon_deathstar3', 'moon_deathstar', 'cels_moncal_cruiser', 'cels_star_destroyer'] as const;

/**
 * Each number's range (a held body's numbers are held to them; SWG's celestial size is the square's, 0 to 20; the distance 0,
 * none, to 100,000 km, some forty times Endor's own radius and still well inside its giant's reach).
 */
export const HELD_RANGE = { yawDeg: [-360, 360], pitchDeg: [-90, 90], size: [0.01, 20], rollDeg: [-360, 360], light: [0, 8], distanceKm: [0, 100000] } as const;

/**
 * A space place as his Save to game sets it (pass 2, wave 5, maker L; deferred from 4b): its direction's yaw and pitch and its
 * size across, degrees, as the space body viewer's places read a zone's planet (`places.js`' `spacePlace`: yaw 0 toward -Z, the
 * file's direction mirrored in X as the game reads it, the size twice the asin of its radius over its distance), and its distance
 * in the zone's file; its lean on the sky and which face it shows (`tilt`, `turn`, degrees), its spin (degrees a second), its
 * brightness (times its light) and where its light comes from (`light`); each only where he moved it.
 */
export interface SpacePlace {
  yaw?: number;
  pitch?: number;
  size?: number;
  distance?: number;
  tilt?: number;
  turn?: number;
  spin?: number;
  brightness?: number;
  light?: ChosenLight;
}

/** The file as kept. */
export interface BodiesFile {
  version: number;
  made: string;
  credits: string;
  looks: Record<string, BodyLook>;
  uses: Record<string, string>;
  systems: Record<string, Record<string, Plain>>;
  air: Record<string, Record<string, Plain>>;
  pictures: Record<string, { kind: string }>;
  /** Bodies held still in a ground world's sky, by world, then by the body's own id (`deathstar`, `cruiser`, ...). */
  held: Record<string, Record<string, HeldBody>>;
  /** Pass 2, wave 5 (maker L): space places he moved or sized, by place (`<zone>:<appearance>`, `#n` where it repeats). */
  places: Record<string, SpacePlace>;
  /** Row 23d: the space zones of his own (the viewer's Add your own places), each flown with no pack (`src/data/addedZones.ts`). */
  zones: Record<string, AddedZoneDesign>;
  /** Row 23d: his pairings, a ground world to the zone it is the ground of ('' for none), laid over SWG's (`setSpaceGrounds`). */
  grounds: Record<string, string>;
  /** How each space zone he changed is filled besides SWG's own bodies (`zoneWays.js`); none for a zone nobody touched. */
  zoneWays: Record<string, ZoneWay>;
  /** SWG's own placements put away or brought back, in every sky or in one (`swgPutAway`); absent where he said nothing of them. */
  swgAway?: SwgAway;
}

/** Whether SWG's own placements are put away in a sky: a ground's by its sky's id (its pack), a zone's by its own. */
export function swgPutAway(sky: string): boolean {
  return swgIsAway(SKY_BODIES.file?.swgAway, sky);
}

/** Row 23d: one body of a zone of his, as its page of the viewer has it (its start with his edits over it) and its name. */
export interface AddedZoneBody {
  name: string;
  yaw: number;
  pitch: number;
  size: number;
  distance: number;
}

/**
 * Row 23d: a space zone of his own: its name, its sun (yaw and pitch in the viewer's convention, `places.js`' `skyDirection`, the
 * same as a zone's first light in its sky file; its colour, `#rrggbb` as the viewer shows it; its brightness, the viewer's linear
 * scale), and its bodies by place id (`<zone>:<name>`, `#n` where it repeats).
 */
export interface AddedZoneDesign {
  name: string;
  sun: { yaw: number; pitch: number; colour: string; brightness: number };
  bodies: Record<string, AddedZoneBody>;
}

/** A zone of his own's id (never one of SWG's: the viewer refuses adding a zone that is there, and `addedZones.ts` skips one). */
export const ADDED_ZONE = /^space_[a-z0-9_]{1,40}$/;
/** The most zones and bodies a file is read with: far more than a page makes, few enough that a hand-edited file stays cheap. */
export const ADDED_ZONE_LIMITS = { zones: 32, bodies: 64 } as const;
/** His zone sun's ranges (the viewer offers a yaw of a turn either way, a pitch short of straight up or down, 0 to 3). */
export const ADDED_SUN_RANGE = { yaw: [-720, 720], pitch: [-90, 90], brightness: [0, 8] } as const;

/** One zone of his made safe, or null where nothing of it can be read. */
function cleanAddedZone(id: string, raw: unknown, count: { dropped: number }): AddedZoneDesign | null {
  if (!isObj(raw)) {
    count.dropped++;
    return null;
  }
  const held = (v: unknown, [lo, hi]: readonly [number, number], start: number): number => {
    if (v === undefined) return start;
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      count.dropped++;
      return start;
    }
    return v < lo ? lo : v > hi ? hi : v;
  };
  const s = isObj(raw.sun) ? raw.sun : {};
  const colour = typeof s.colour === 'string' && COLOUR.test(s.colour) ? s.colour.toLowerCase() : '#ffffff';
  const sun = { yaw: held(s.yaw, ADDED_SUN_RANGE.yaw, 0), pitch: held(s.pitch, ADDED_SUN_RANGE.pitch, 0), colour, brightness: held(s.brightness, ADDED_SUN_RANGE.brightness, 1) };
  const bodies: Record<string, AddedZoneBody> = {};
  let n = 0;
  for (const [place, b] of Object.entries(isObj(raw.bodies) ? raw.bodies : {})) {
    if (!SPACE_PLACE.test(place) || !place.startsWith(id + ':') || !isObj(b) || n >= ADDED_ZONE_LIMITS.bodies) {
      count.dropped++;
      continue;
    }
    const c = cleanSpacePlace(b, count) ?? {};
    const name = typeof b.name === 'string' && NAME.test(b.name) && !/\.(png|jpe?g|fbx|dds|tga)$/i.test(b.name) ? b.name : place.slice(id.length + 1);
    bodies[place] = { name, yaw: c.yaw ?? 0, pitch: c.pitch ?? 0, size: c.size ?? 1, distance: c.distance ?? 1000 };
    n++;
  }
  const name = typeof raw.name === 'string' && NAME.test(raw.name) ? raw.name : '';
  return { name, sun, bodies };
}

/** The design of a zone of his by this screen's file, or null (none saved: an empty sky with its stars). */
export function addedZoneOf(zone: string): AddedZoneDesign | null {
  return SKY_BODIES.file?.zones[zone] ?? null;
}

/** A space place's id as the viewer names it (`spaceAir.ts`' `spacePlaceIds`). */
const SPACE_PLACE = /^space_[a-z0-9_]{1,40}:[a-z0-9_]{1,60}(?:#\d{1,3})?$/;
/** Pass 2, wave 6 (maker K): a ground sky's place of SWG's as the viewer names it (`viewer/gameBodies.mjs`' `GROUND_PLACE`). */
export const GROUND_PLACE = /^(?!space_)[a-z0-9_]{1,40}:(?:sun|sun2|moon|moon2|celestial:[a-z0-9_]{1,60}(?:#\d{1,3})?)$/;
/** Each space place number's range (yaw any turn, the size under a half turn across, the distance positive): `zoneWays.js`' own. */
export const SPACE_PLACE_RANGE = ADDED_RANGE;

/** A space place made safe: numbers only, each held to its range; null where none is left. */
export function cleanSpacePlace(raw: unknown, count: { dropped: number } = { dropped: 0 }): SpacePlace | null {
  if (!isObj(raw)) {
    count.dropped++;
    return null;
  }
  const out: SpacePlace = {};
  for (const k of Object.keys(SPACE_PLACE_RANGE) as (keyof typeof SPACE_PLACE_RANGE)[]) {
    const v = raw[k];
    if (v === undefined) continue;
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      count.dropped++;
      continue;
    }
    const [lo, hi] = SPACE_PLACE_RANGE[k];
    out[k] = v < lo ? lo : v > hi ? hi : v;
  }
  const light = cleanLight(raw.light, SPACE_LIGHTS, count);
  if (light) out.light = light;
  return Object.keys(out).length ? out : null;
}
/** What a ground sky's place keeps of the same numbers (its lean, spin and light are the look's own page's). */
const GROUND_KEEPS = ['yaw', 'pitch', 'size'];

/**
 * A space place as the file sets it (pass 2, wave 5), or null: the zone's own. (Row 23d) A body of a zone of his own is where its
 * design hangs it, his moves over it.
 */
export function spacePlaceOf(id: string): SpacePlace | null {
  const f = SKY_BODIES.file;
  if (!f) return null;
  const moved = f.places[id] ?? null;
  const colon = id.indexOf(':');
  const body = colon > 0 ? f.zones[id.slice(0, colon)]?.bodies[id] : undefined;
  if (!body) return moved;
  return { yaw: body.yaw, pitch: body.pitch, size: body.size, distance: body.distance, ...(moved ?? {}) };
}

/**
 * One of SWG's zones lit by the sun the owner moved, where he sends it to the game (`zoneWays`' `sun`): what he set of it laid over
 * the zone's sky file as it is read, the star's own pictures and the light they stand for together, so the disc, the light, the
 * shadows and the flare never part. Null for every other zone: its sky as SWG's file has it, to the byte.
 */
export function zoneSunMix(zone: string, sun: ZoneWay['sun'] | null = SKY_BODIES.file?.zoneWays?.[zone]?.sun ?? null): ((d: SkyData) => SkyData) | null {
  if (!sun) return null;
  return (d: SkyData): SkyData => {
    const space = d.space;
    if (!space) return d;
    const was = pickZoneSun(space.celestials.map((c) => ({ shader: c.shader, size: c.size, yaw: c.yaw, pitch: c.pitch, img: c.image }))).sun;
    const first = space.lights[0];
    const at = was ?? first ?? { yaw: 0, pitch: 0 };
    const yaw = sun.yaw ?? at.yaw;
    const pitch = sun.pitch ?? at.pitch;
    const lights = space.lights.map((l) => ({ ...l }));
    if (first) {
      lights[0].yaw = yaw;
      lights[0].pitch = pitch;
      if (sun.colour !== undefined || sun.brightness !== undefined) {
        // the colour and brightness as the page has them: the light's largest linear part, one at least, and its colour over it
        const lin = first.diffuse.map((c) => srgbToLinear(c > 0 ? c : 0));
        const bright = Math.max(1, ...lin);
        const n = sun.colour !== undefined ? parseInt(sun.colour.slice(1), 16) : 0;
        const colour = sun.colour !== undefined ? [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => srgbToLinear(c / 255)) : lin.map((c) => c / bright);
        lights[0].diffuse = colour.map((c) => linearToSrgb(c * (sun.brightness ?? bright))) as typeof first.diffuse;
      }
    }
    const celestials = was ? space.celestials.map((c) => (c.yaw === was.yaw && c.pitch === was.pitch ? { ...c, yaw, pitch } : c)) : space.celestials;
    return { ...d, space: { ...space, lights, celestials } };
  };
}

/**
 * One held body made safe: its picture one of `HELD_PICTURES`, every number finite and held to `HELD_RANGE` (a missing one
 * takes SWG's placement's, `start`), or null where its picture is not one of them. `count` counts what is dropped or held.
 */
export function cleanHeld(raw: unknown, start: HeldBody, count: { dropped: number } = { dropped: 0 }): HeldBody | null {
  if (!isObj(raw)) {
    count.dropped++;
    return null;
  }
  const pic = typeof raw.picture === 'string' ? raw.picture.toLowerCase().replace(/\.(dds|png|tga)$/, '') : start.picture;
  if (!(HELD_PICTURES as readonly string[]).includes(pic)) {
    count.dropped++;
    return null;
  }
  const num = (k: keyof typeof HELD_RANGE): number => {
    const v = raw[k];
    const [lo, hi] = HELD_RANGE[k];
    if (v === undefined) return start[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      count.dropped++;
      return start[k];
    }
    return v < lo ? lo : v > hi ? hi : v;
  };
  return { picture: pic, yawDeg: num('yawDeg'), pitchDeg: num('pitchDeg'), size: num('size'), rollDeg: num('rollDeg'), light: num('light'), distanceKm: num('distanceKm') };
}

/**
 * SWG's own placement of Endor's Death Star (its environment's `GSCL` chunks, the sweep's reading): yaw 140°, pitch 30°, size
 * 0.6, at stage 1, the half-built sphere (`moon_deathstar1`, about 1 ABY: the owner's answer), unrolled, as converted, and (the
 * Death Star in Endor's eclipses) at Endor's synchronous height (`HELD_DISTANCE_KM`, its reason there). What a held body the
 * file names takes for a number it leaves out; the converter's own numbers stand where the sky pack has them.
 */
export const HELD_DEATH_STAR: HeldBody = { picture: 'moon_deathstar1', yawDeg: 140, pitchDeg: 30, size: 0.6, rollDeg: 0, light: 1, distanceKm: HELD_DISTANCE_KM };

/** A ground world's held bodies by the file (its own ids to each body), or null where the file names none for it. */
export function heldBodiesOf(world: string): Record<string, HeldBody> | null {
  return SKY_BODIES.file?.held[world] ?? null;
}

/** What the last loading screen read, for the bodies and `__debug.sky({ bodies: true })`. */
export const SKY_BODIES: { file: BodiesFile | null; reads: number; at: string; why: string; dropped: number } = { file: null, reads: 0, at: '', why: 'not read yet', dropped: 0 };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const WORD = /^[A-Za-z0-9_.:# -]{0,64}$/;
const COLOUR = /^#[0-9a-fA-F]{6}$/;
/** A key the file may use: an id, a slot, a dial. */
const KEY = /^[A-Za-z0-9_.:#-]{1,96}$/;
/** A name as he typed it (pass 2, wave 6): up to 80 of any printable letters but a folder's and markup's marks. */
const NAME = /^[^\u0000-\u001f\u007f<>\\/]{1,80}$/u;

/** A photo's path as a look names it, `pictures/<name>`, its name plain and its kind a picture's. */
function photoPath(s: string, pictures: Record<string, { kind: string }>): boolean {
  if (!s.startsWith('pictures/')) return false;
  const name = s.slice('pictures/'.length);
  return /^[A-Za-z0-9][A-Za-z0-9 _-]{0,98}[A-Za-z0-9]?\.(png|jpg)$/.test(name) && Object.prototype.hasOwnProperty.call(pictures, name);
}

/** A value kept numbers only (`count` counts what is dropped), or undefined where nothing of it is kept. */
function keep(v: unknown, pictures: Record<string, { kind: string }>, count: { dropped: number }, depth = 0, key = ''): Plain | undefined {
  if (depth > 8) {
    count.dropped++;
    return undefined;
  }
  if (typeof v === 'number') return Number.isFinite(v) ? v : (count.dropped++, undefined);
  if (typeof v === 'boolean' || v === null) return v;
  if (typeof v === 'string') {
    if (v === '' || COLOUR.test(v) || photoPath(v, pictures)) return v;
    if (WORD.test(v) && !/\.(png|jpe?g|fbx|dds|tga)$/i.test(v)) return v;
    // Pass 2, wave 6 (maker K): a body's own name is kept as he typed it (an apostrophe, a comma, an accent), so a body of his
    // own shows its name on the map and in the game, never its id; still never a file's name.
    if (key === 'name' && NAME.test(v) && !/\.(png|jpe?g|fbx|dds|tga)$/i.test(v)) return v;
    count.dropped++;
    return undefined;
  }
  if (Array.isArray(v)) {
    if (v.length > 4096) {
      count.dropped++;
      return undefined;
    }
    const out: Plain[] = [];
    for (const x of v) {
      const k = keep(x, pictures, count, depth + 1);
      if (k !== undefined) out.push(k);
    }
    return out;
  }
  if (isObj(v)) {
    const out: Record<string, Plain> = {};
    for (const [k, x] of Object.entries(v)) {
      if (!KEY.test(k)) {
        count.dropped++;
        continue;
      }
      const kept = keep(x, pictures, count, depth + 1, k);
      if (kept !== undefined) out[k] = kept;
    }
    return out;
  }
  count.dropped++;
  return undefined;
}

const objectOf = (v: Plain | undefined): Record<string, Plain> => (isObj(v) ? (v as Record<string, Plain>) : {});

/** The file made safe to keep: `null` and why where it is refused whole; otherwise the file and how much was dropped. */
export function cleanBodiesFile(raw: unknown): { file: BodiesFile | null; why: string; dropped: number } {
  if (!isObj(raw)) return { file: null, why: 'not an object', dropped: 0 };
  const version = raw.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return { file: null, why: 'no version', dropped: 0 };
  if (version > BODIES_VERSION) return { file: null, why: `version ${version} is a later viewer's (this game reads ${BODIES_VERSION})`, dropped: 0 };
  const count = { dropped: 0 };
  const pictures: Record<string, { kind: string }> = {};
  for (const [name, p] of Object.entries(isObj(raw.pictures) ? raw.pictures : {})) {
    if (/^[A-Za-z0-9][A-Za-z0-9 _-]{0,98}[A-Za-z0-9]?\.(png|jpg)$/.test(name) && isObj(p) && typeof p.kind === 'string' && WORD.test(p.kind) && p.kind !== 'still') pictures[name] = { kind: p.kind };
    else count.dropped++;
  }
  const looks: Record<string, BodyLook> = {};
  for (const [id, l] of Object.entries(isObj(raw.looks) ? raw.looks : {})) {
    if (!KEY.test(id) || !isObj(l)) {
      count.dropped++;
      continue;
    }
    const layers: Record<string, Record<string, Plain>> = {};
    for (const [slot, L] of Object.entries(isObj(l.layers) ? l.layers : {})) {
      if (!KEY.test(slot)) {
        count.dropped++;
        continue;
      }
      layers[slot] = objectOf(keep(L, pictures, count));
    }
    const generated = isObj(l.generated) ? objectOf(keep(l.generated, pictures, count)) : null;
    const air = isObj(l.air) ? objectOf(keep(l.air, pictures, count)) : null;
    // (a model of ours is one of `looks.js`' own, by the look's id: the file never names another)
    const model = l.kind === 'model' ? modelLook(id) : null;
    if (l.kind === 'model' && !model) {
      count.dropped++;
      continue;
    }
    looks[id] = {
      name: typeof l.name === 'string' ? l.name.slice(0, 120) : '',
      kind: model ? 'model' : l.kind === 'dome' || l.kind === 'sheet' ? l.kind : 'sphere',
      ...(model ? { model: String(model.model) } : {}),
      layers,
      adjust: objectOf(keep(l.adjust, pictures, count)),
      generated,
      air,
    };
  }
  const uses: Record<string, string> = {};
  for (const [place, id] of Object.entries(isObj(raw.uses) ? raw.uses : {})) {
    if (KEY.test(place) && typeof id === 'string' && Object.prototype.hasOwnProperty.call(looks, id)) uses[place] = id;
    else count.dropped++;
  }
  const systems: Record<string, Record<string, Plain>> = {};
  for (const [id, s] of Object.entries(isObj(raw.systems) ? raw.systems : {})) {
    if (KEY.test(id) && isObj(s)) systems[id] = objectOf(keep(s, pictures, count));
    else count.dropped++;
  }
  const air: Record<string, Record<string, Plain>> = {};
  for (const [world, a] of Object.entries(isObj(raw.air) ? raw.air : {})) {
    if (/^[a-z0-9_]{1,40}$/.test(world) && isObj(a)) air[world] = objectOf(keep(a, pictures, count));
    else count.dropped++;
  }
  // Pass 2, wave 4b: the bodies held still in a ground sky (additive: a file without the key holds none).
  const held: Record<string, Record<string, HeldBody>> = {};
  for (const [world, bodies] of Object.entries(isObj(raw.held) ? raw.held : {})) {
    if (!/^[a-z0-9_]{1,40}$/.test(world) || !isObj(bodies)) {
      count.dropped++;
      continue;
    }
    const kept: Record<string, HeldBody> = {};
    for (const [id, b] of Object.entries(bodies)) {
      if (!/^[a-z0-9_]{1,40}$/.test(id)) {
        count.dropped++;
        continue;
      }
      const h = cleanHeld(b, HELD_DEATH_STAR, count);
      if (h) kept[id] = h;
    }
    if (Object.keys(kept).length) held[world] = kept;
  }
  // Pass 2, wave 5 (maker L): the space places he moved or sized (additive: a file without the key moves none).
  const places: Record<string, SpacePlace> = {};
  for (const [id, p] of Object.entries(isObj(raw.places) ? raw.places : {})) {
    // Pass 2, wave 6 (maker K): and a ground sky's slots and celestials he moved or sized (`groundPlaces.ts` lays them).
    if (!SPACE_PLACE.test(id) && !GROUND_PLACE.test(id)) {
      count.dropped++;
      continue;
    }
    const c = cleanSpacePlace(p, count);
    // (pass 2, wave 6) a ground place keeps what its page of the viewer moves there: no distance, and a sun's or moon's size alone (its
    // direction is the day's)
    if (c && GROUND_PLACE.test(id)) {
      for (const k of Object.keys(c)) if (!GROUND_KEEPS.includes(k)) delete c[k as keyof SpacePlace];
      if (/:(sun|moon)$/.test(id)) {
        delete c.yaw;
        delete c.pitch;
      }
      if (!Object.keys(c).length) continue;
    }
    if (c) places[id] = c;
  }
  // Row 23d: the space zones of his own and his pairings (additive: a file without them adds no zone and pairs as SWG did).
  const zones: Record<string, AddedZoneDesign> = {};
  for (const [id, z] of Object.entries(isObj(raw.zones) ? raw.zones : {})) {
    if (!ADDED_ZONE.test(id) || Object.keys(zones).length >= ADDED_ZONE_LIMITS.zones) {
      count.dropped++;
      continue;
    }
    const c = cleanAddedZone(id, z, count);
    if (c) zones[id] = c;
  }
  const grounds: Record<string, string> = {};
  for (const [world, zone] of Object.entries(isObj(raw.grounds) ? raw.grounds : {})) {
    if (/^[a-z0-9_]{1,40}$/.test(world) && !world.startsWith('space_') && typeof zone === 'string' && (zone === '' || ADDED_ZONE.test(zone))) grounds[world] = zone;
    else count.dropped++;
  }
  const swgAway = cleanSwgAway(raw.swgAway, count);
  const file: BodiesFile = {
    zoneWays: cleanZoneWays(raw.zoneWays, count),
    ...(swgAway ? { swgAway } : {}),
    version,
    made: typeof raw.made === 'string' && raw.made.length <= 40 ? raw.made : '',
    credits: typeof raw.credits === 'string' ? raw.credits.replace(/[\u0000-\u001f]/g, ' ').slice(0, 200) : '',
    looks,
    uses,
    systems,
    air,
    pictures,
    held,
    places,
    zones,
    grounds,
  };
  return { file, why: '', dropped: count.dropped };
}

/** The little of a public file's ask this reader uses (`fetchPublic`, or a test's stand-in). */
export type PublicFetch = (path: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> } | null>;

/**
 * The file read at a loading screen (`World.load`, behind the screen): asked fresh every time (a Save to game while the game
 * runs shows at the next screen), kept in `SKY_BODIES`. A file not there, or not the file (the dev server can answer a miss
 * with the page itself), leaves none, quietly; a refused file leaves none and says why once on the console.
 */
export async function readBodiesFile(ask: PublicFetch = (p) => fetchPublic(p, { cache: 'no-store' }) as ReturnType<PublicFetch>): Promise<BodiesFile | null> {
  SKY_BODIES.reads++;
  SKY_BODIES.at = new Date().toISOString();
  let res: Awaited<ReturnType<PublicFetch>> = null;
  try {
    res = await ask(BODIES_PATH);
  } catch {
    res = null;
  }
  if (!res || !res.ok) {
    SKY_BODIES.file = null;
    SKY_BODIES.dropped = 0;
    SKY_BODIES.why = res ? `no file (${res.status})` : 'no file in this build';
    return null;
  }
  let raw: unknown = null;
  try {
    raw = JSON.parse(await res.text());
  } catch {
    SKY_BODIES.file = null;
    SKY_BODIES.dropped = 0;
    SKY_BODIES.why = 'not the file (no JSON)';
    return null;
  }
  const c = cleanBodiesFile(raw);
  SKY_BODIES.file = c.file;
  SKY_BODIES.dropped = c.dropped;
  SKY_BODIES.why = c.why;
  if (!c.file) console.warn(`sky: ${BODIES_PATH} refused: ${c.why}`);
  return c.file;
}

/** The look a place wears by his Save to game, or null (SWG's, or a placeholder of the bodies' own). */
export function bodyLookOf(placeId: string): BodyLook | null {
  const f = SKY_BODIES.file;
  const id = f?.uses[placeId];
  return id ? (f!.looks[id] ?? null) : null;
}

/** A ground world's air dials by his Save to game (the look its planet wears in its space zone), or null. */
export function bodyAirOf(world: string): Record<string, Plain> | null {
  return SKY_BODIES.file?.air[world] ?? null;
}

/** What `__debug.sky({ bodies: true })` says of the file. */
export function bodiesReport(): Record<string, unknown> {
  const f = SKY_BODIES.file;
  return {
    path: BODIES_PATH,
    reads: SKY_BODIES.reads,
    at: SKY_BODIES.at,
    file: f
      ? {
          version: f.version,
          made: f.made,
          credits: f.credits,
          looks: Object.keys(f.looks).length,
          generated: Object.values(f.looks).filter((l) => l.generated).length,
          uses: Object.keys(f.uses).length,
          systems: Object.keys(f.systems),
          air: Object.keys(f.air),
          pictures: Object.keys(f.pictures),
          held: Object.fromEntries(Object.entries(f.held).map(([w, b]) => [w, Object.keys(b)])),
          places: Object.keys(f.places),
          zones: Object.fromEntries(Object.entries(f.zones).map(([z, d]) => [z, Object.keys(d.bodies)])),
          grounds: { ...f.grounds },
          zoneWays: Object.fromEntries(Object.entries(f.zoneWays).map(([z, w]) => [z, { way: w.way ?? 'swg', own: Object.keys((w.way === 'orbit' ? w.orbit?.bodies : w.system?.bodies) ?? {}), ...(w.way === 'orbit' ? { orbit: { ...w.orbit, bodies: undefined } } : {}), added: Object.keys(w.added ?? {}), hide: w.hide ?? [], sun: !!w.sun }])),
          swgAway: f.swgAway ?? null,
          dropped: SKY_BODIES.dropped,
        }
      : null,
    why: SKY_BODIES.why,
    airApplied: { ...FILE_AIR.report },
  };
}

// ---------------------------------------------------------------- the saved air in the game (pass 2, wave 4b, maker A)

/** The viewer's air dials that stay the viewer's (the header says why), for the owner's list and the tests. */
export const VIEWER_ONLY_AIR = ['skyColour', 'skyStrength', 'ozone', 'limbBright', 'twilightBright', 'limbDark', 'glint', 'glintRough', 'cloudRelief', 'cloudForward', 'cloudShadow', 'nightFill', 'mode'] as const;

/** The game's dials a saved air sets (`tuneAirDials`' own names). */
export interface FileAirDials {
  visibilityKm?: number;
  hazeR?: number;
  hazeG?: number;
  hazeB?: number;
  /** The haze's forward glow (the viewer's `hazeG`, its phase's g) as the game's glow round the sun. */
  glow?: number;
  /** Pass 2, wave 6: the smoke and ash and the glow from below (the viewer's dials and the game's share their names). */
  smokeDepth?: number;
  smokeAngstrom?: number;
  smokeAlbedo?: number;
  smokeBrown?: number;
  smokeHeightKm?: number;
  smokeThickKm?: number;
  smokeG?: number;
  glowLux?: number;
  glowKelvin?: number;
}

/** The haze colour as its three shares (the viewer's `hazeTintFromHex`, number for number: linear channels over the brightest). */
export function hazeSharesOf(hex: string): [number, number, number] | null {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return null;
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const r = lin(((n >> 16) & 255) / 255);
  const g = lin(((n >> 8) & 255) / 255);
  const b = lin((n & 255) / 255);
  const m = Math.max(r, g, b);
  if (!(m > 1e-6)) return [1, 1, 1];
  return [r / m, g / m, b / m];
}

/**
 * A viewer look's air (the file's `air[world]`) as the game takes it: the game's dials it twins, the record fields it names,
 * and the dials it held or left to the viewer (the header's mapping). Numbers outside a range are held to it.
 */
export function gameAirOf(air: Record<string, Plain> | null | undefined): { dials: FileAirDials; fields: AirFileFields; viewerOnly: string[] } {
  const dials: FileAirDials = {};
  const fields: AirFileFields = {};
  const viewerOnly: string[] = [];
  if (!air || typeof air !== 'object') return { dials, fields, viewerOnly };
  const num = (k: string): number | null => {
    const v = air[k];
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  };
  const vis = num('visibilityKm');
  if (vis !== null) {
    const [lo, hi] = AIR_DIAL_RANGE.visibilityKm;
    dials.visibilityKm = vis < lo ? lo : vis > hi ? hi : vis;
  }
  if (typeof air.hazeColour === 'string') {
    const t = hazeSharesOf(air.hazeColour);
    if (t) {
      dials.hazeR = t[0];
      dials.hazeG = t[1];
      dials.hazeB = t[2];
    }
  }
  // The viewer's `hazeG` is the haze's phase (its forward glow), not the haze colour's green: the game's glow dial, held to its
  // range (the viewer's own 0 to 0.95).
  const fg = num('hazeG');
  if (fg !== null) {
    const [lo, hi] = AIR_DIAL_RANGE.glow;
    dials.glow = fg < lo ? lo : fg > hi ? hi : fg;
  }
  // Pass 2, wave 6: the smoke and ash and the glow from below, the viewer's dials of the game's own names, held to their range;
  // a look that names none leaves the world's (none to start, Mustafar's measured plume).
  for (const k of SMOKE_DIAL_NAMES) {
    const v = num(k);
    if (v === null) continue;
    const [lo, hi] = AIR_DIAL_RANGE[k];
    dials[k] = v < lo ? lo : v > hi ? hi : v;
  }
  // The viewer's own ranges (airProfile.js's AIR_DIALS), so a file edited by hand stays within what the viewer offers.
  const span: Record<(typeof AIR_FILE_FIELD_NAMES)[number], [number, number]> = {
    radiusKm: [200, 80000],
    thicknessKm: [5, 3000],
    rayleighHeightKm: [0.5, 120],
    hazeHeightKm: [0.1, 60],
    hazeAlbedo: [0.2, 1],
    groundAlbedo: [0, 1],
  };
  for (const k of AIR_FILE_FIELD_NAMES) {
    const v = num(k);
    if (v === null) continue;
    const [lo, hi] = span[k];
    fields[k] = v < lo ? lo : v > hi ? hi : v;
  }
  for (const k of VIEWER_ONLY_AIR) if (air[k] !== undefined) viewerOnly.push(k);
  return { dials, fields, viewerOnly };
}

/** What the last screen's saved air set, and what it found the dials at before, so a later file that drops a world puts them back. */
const FILE_AIR: { set: Record<string, { before: FileAirDials; to: FileAirDials }>; report: Record<string, unknown> } = { set: {}, report: {} };

/**
 * The file's saved air made each named world's air (behind a loading screen, before the world's air is made): its dials set
 * as the live dials set them (`tuneAirDials`), its record fields laid (`setAirFileFields`) and its saved visibility kept as its
 * own clear day (`setClearDay`). What an earlier screen set for a
 * world the file no longer names is put back first, where the owner has not moved it since. With no file, or a file naming no
 * world, nothing is touched: every sky as before. (Skies of his own worlds) `lends`: a world of his and the world whose sky it
 * borrows (`{ <its id>: <the lender's> }`): such a world takes its own saved air where the file names it, else its lender's.
 */
export function applyFileAir(file: BodiesFile | null = SKY_BODIES.file, lends: Readonly<Record<string, string>> | null = null): Record<string, unknown> {
  const named: Record<string, Record<string, Plain>> = file ? { ...file.air } : {};
  if (lends) for (const [world, from] of Object.entries(lends)) if (!named[world] && named[from]) named[world] = named[from];
  // Undo what an earlier screen set, dial by dial, where the dial still stands where the file put it.
  for (const [world, was] of Object.entries(FILE_AIR.set)) {
    const now = airDialsOf(world) as unknown as Record<string, number>;
    const back: Record<string, number> = {};
    for (const [k, v] of Object.entries(was.to)) if (now[k] === v) back[k] = (was.before as Record<string, number>)[k];
    if (Object.keys(back).length) tuneAirDials({ [world]: back });
    delete AIR_SAVED[world];
    setAirFileFields(world, null);
    setClearDay(world, null);
  }
  FILE_AIR.set = {};
  const report: Record<string, unknown> = {};
  for (const [world, air] of Object.entries(named)) {
    const g = gameAirOf(air);
    const before: Record<string, number> = {};
    const d = airDialsOf(world) as unknown as Record<string, number>;
    for (const k of Object.keys(g.dials)) before[k] = d[k];
    if (Object.keys(g.dials).length) tuneAirDials({ [world]: g.dials as Record<string, number> });
    const to: Record<string, number> = {};
    const after = airDialsOf(world) as unknown as Record<string, number>;
    for (const k of Object.keys(g.dials)) to[k] = after[k];
    FILE_AIR.set[world] = { before: before as FileAirDials, to: to as FileAirDials };
    // (where those sliders start while this file stands: `airStartOf`)
    AIR_SAVED[world] = to as FileAirDials;
    setAirFileFields(world, g.fields);
    // The saved visibility is the world's own clear day: what its clean air's blue is read off the painting under, wherever the
    // live slider goes after (`airParams.ts`' `clearDayOf`).
    setClearDay(world, g.dials.visibilityKm ?? null);
    report[world] = { dials: g.dials, fields: g.fields, viewerOnly: g.viewerOnly };
  }
  FILE_AIR.report = report;
  return report;
}
