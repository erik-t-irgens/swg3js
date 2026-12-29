// Row 23d: the owner's own space zones, flown with no pack of SWG's. He makes a zone in the planet viewer (Add your own places:
// its bodies, their looks, sizes and places, the zone's sun), ticks on the zone's page which ground worlds it is the space of,
// and presses Save to game; the viewer writes the design and his pairings into `public/sky/bodies.json` (`zones`, `grounds`,
// `viewer/gameBodies.mjs`), and the game reads that file at boot and at every loading screen (`bodiesFile.ts`). This module
// lays what it reads:
//   - each zone as a space zone of the planet list (`PlanetDef.addedZone`, `pack: false`, so nothing under `assets-private/` is
//     ever asked for it), named as he named it ("Mustafar orbit" where a ground world has his name, as SWG's orbits are named);
//   - his pairings over SWG's (`setSpaceGrounds`), which `spaceZoneOf` and `planetBelow` read for launching, landing, the
//     Hyperspace System Map and the galaxy map alike;
//   - a zone's space pack made from the design (`addedSpacePack`, answered by `loadSpacePack` before any file is asked): its
//     bodies where their pages of the viewer hang them, no station, no field, no nebula, a launch point for each world it is the space of
//     (or one point of its own where it is nobody's), so a jump finds it;
//   - and its sky file made the same way (`addedSkyData`): no skybox, no star field of SWG's, no star picture; the light from
//     his zone sun, a dim fill and dust (`ADDED_ZONE_TUNE`, ours), the stars and Milky Way its system's own (23c's night in space).
// A zone a pairing names, or one an earlier screen laid, that the file does not (or no longer) design is laid too, with no
// bodies and a sun straight ahead: an empty sky with its stars, said once on the console, never a crash.
//
// Pure: no three, no page (node runs it with type stripping for the tests; every value import with its `.ts`).

import { PLANETS, setSpaceGrounds, spaceZonesChanged, planetsBelow, type PlanetDef } from './planets.ts';
import { bumpPlanetsVersion } from './ourWorlds.ts';
import { setMadeSpacePacks, type SpaceBody, type SpacePack } from '../space/spaceData.ts';
import type { AddedZoneDesign, BodiesFile } from '../sky/look/bodiesFile.ts';

/**
 * The numbers a zone of his is lit and dusted by, ours (SWG's zones read theirs from their own terrain files; his has none). Live
 * through `__debug.addedZones({ ... })`, laid at the next loading screen. Each is the owner's to move:
 *   - `ambient`: the fill every surface takes from no direction, sRGB 0 to 1. A dim, near-neutral grey with a breath of blue, so a
 *     ship's side away from his sun reads in the dark without a colour of its own (his bodies' looks carry their own night side).
 *   - `clear`: the colour behind everything where no star or body is drawn. Black: his sky is its stars and its bodies.
 *   - `dustCount`, `dustRadius`: the motes that drift past a flying ship, how many and how far round it (metres), so speed
 *     reads as it does in every other zone; a few hundred in a sphere a little wider than a fighter's turning circle.
 *   - `fill`: a second light opposite his sun, as a share of it (0 none): none to start, the sun alone, as his design shows it.
 */
export const ADDED_ZONE_TUNE = { ambient: [0.16, 0.16, 0.19] as [number, number, number], clear: [0, 0, 0] as [number, number, number], dustCount: 600, dustRadius: 60, fill: 0 };

/** Move a dial of `ADDED_ZONE_TUNE` (numbers held to their ranges); laid at the next loading screen. */
export function tuneAddedZones(patch: Partial<{ ambient: number[]; clear: number[]; dustCount: number; dustRadius: number; fill: number }>): typeof ADDED_ZONE_TUNE {
  const t = ADDED_ZONE_TUNE;
  const unit = (v: number) => (Number.isFinite(v) ? (v < 0 ? 0 : v > 1 ? 1 : v) : 0);
  if (Array.isArray(patch.ambient) && patch.ambient.length >= 3) t.ambient = [unit(patch.ambient[0]), unit(patch.ambient[1]), unit(patch.ambient[2])];
  if (Array.isArray(patch.clear) && patch.clear.length >= 3) t.clear = [unit(patch.clear[0]), unit(patch.clear[1]), unit(patch.clear[2])];
  if (typeof patch.dustCount === 'number' && Number.isFinite(patch.dustCount)) t.dustCount = Math.max(0, Math.min(4000, Math.round(patch.dustCount)));
  if (typeof patch.dustRadius === 'number' && Number.isFinite(patch.dustRadius)) t.dustRadius = Math.max(8, Math.min(1000, patch.dustRadius));
  if (typeof patch.fill === 'number' && Number.isFinite(patch.fill)) t.fill = Math.max(0, Math.min(1, patch.fill));
  return t;
}

/** What the last lay did, for the console and `__debug.addedZones()`. */
export const ADDED_ZONES = { laid: [] as string[], unsaved: [] as string[], skipped: [] as { id: string; why: string }[], grounds: {} as Record<string, string> };

/** A body's name in its zone: its place id's own part, its `#n` left off (`space_mustafar:nur#2` is `nur`). */
export function bodyNameOf(place: string): string {
  const colon = place.indexOf(':');
  return (colon >= 0 ? place.slice(colon + 1) : place).replace(/#\d+$/, '');
}

/** A zone's name as the lists show it: his, else its id made words; "<name> orbit" where a ground world has that name. */
export function addedZoneName(id: string, design: AddedZoneDesign | null, planets: readonly PlanetDef[] = PLANETS): string {
  const own = (design?.name || '').trim();
  const name = own || id.replace(/^space_/, '').split('_').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  const low = name.toLowerCase();
  return planets.some((p) => !p.space && p.name.toLowerCase() === low) ? `${name} orbit` : name;
}

/** A small number from a zone's id, its seed (the loading screen's fallback globe and nothing else). */
function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return 6000 + ((h >>> 0) % 1000);
}

/** One zone of his as a space zone of the planet list, in the shape every space system has. */
function zonePlanet(id: string, design: AddedZoneDesign | null): PlanetDef {
  const bodies = design ? Object.keys(design.bodies).map(bodyNameOf) : [];
  return {
    id,
    name: addedZoneName(id, design),
    tagline: 'A space zone of your own, made in the planet viewer',
    description: design
      ? `A space zone you made in the planet viewer: ${bodies.length ? `${bodies.length} bod${bodies.length === 1 ? 'y' : 'ies'} in its sky` : 'nothing in its sky yet'}, lit by its own sun, under its system's stars. Flown in a ship.`
      : 'A space zone named for a world of yours that the viewer has not saved a design for yet: its stars and nothing else.',
    seed: seedOf(id),
    gravity: 0,
    // Truthy, as every space zone's is; no world has this id, so nothing pairs with it by code.
    space: id,
    pack: false,
    addedZone: { bodies, saved: !!design },
    sky: { top: 0x000000, horizon: 0x000000, sunColor: 0xffffff, suns: 1, sunElevation: 0.9, sunAzimuth: 1.2 },
    fog: { color: 0x000000, density: 0 },
    swgFogScale: 0,
    light: { sunIntensity: 2.2, ambientSky: 0x9fb0c8, ambientGround: 0x303848, ambientIntensity: 0.8 },
    terrain: { base: -3000, amplitude: 0, frequency: 0.004, octaves: 1, ridged: 0, flatten: 1, detail: 0 },
    palette: { low: 0x1a1210, mid: 0x5a3a2a, high: 0xb08a6a, slope: 0x1a1210, shore: 0x5a3a2a },
    props: { treeDensity: 0, rockDensity: 0, treeStyle: 'none', canopy: 0x000000, trunk: 0x000000, rock: 0x000000, treeScale: 1 },
    creatures: { name: 'Nothing', count: 0, color: 0x000000, size: 1, speed: 0, hp: 1, aggressive: false, damage: 0 },
  };
}

/**
 * Lay the file's zones and pairings (behind a loading screen, and once at boot): every zone it designs laid or updated in place
 * (a world standing in one keeps its object), a zone a pairing names or an earlier screen laid that it does not design laid as
 * unsaved, his pairings over SWG's, and each zone's pack made. A zone whose id is one of SWG's is skipped and named.
 */
export function layAddedZones(file: Pick<BodiesFile, 'zones' | 'grounds'> | null, planets: PlanetDef[] = PLANETS): typeof ADDED_ZONES {
  const zones = file?.zones ?? {};
  const grounds = file?.grounds ?? {};
  const want = new Set<string>(Object.keys(zones));
  // (a pairing with one of SWG's own zones, his world in Kessel's, names a zone there already: nothing to lay for it)
  const swgZone = (id: string) => planets.some((p) => p.id === id && !!p.space && !p.addedZone);
  for (const z of Object.values(grounds)) if (z && !swgZone(z)) want.add(z);
  for (const p of planets) if (p.addedZone) want.add(p.id);
  ADDED_ZONES.laid = [];
  ADDED_ZONES.unsaved = [];
  ADDED_ZONES.skipped = [];
  let changed = false;
  for (const id of [...want].sort()) {
    const had = planets.find((p) => p.id === id);
    if (had && !had.addedZone) {
      ADDED_ZONES.skipped.push({ id, why: had.space ? 'one of SWG\'s zones has this id' : 'a world has this id' });
      continue;
    }
    const design = zones[id] ?? null;
    const next = zonePlanet(id, design);
    if (had) {
      if (had.name !== next.name || had.description !== next.description || had.addedZone!.saved !== next.addedZone!.saved || had.addedZone!.bodies.join() !== next.addedZone!.bodies.join()) changed = true;
      Object.assign(had, next);
    } else {
      planets.push(next);
      changed = true;
    }
    (design ? ADDED_ZONES.laid : ADDED_ZONES.unsaved).push(id);
  }
  const pairs: Record<string, string> = {};
  // Each pairing with a zone of the list (SWG's or one of his laid above), or with none.
  for (const [w, z] of Object.entries(grounds)) if (!z || planets.some((p) => p.id === z && !!p.space)) pairs[w] = z;
  if (setSpaceGrounds(pairs)) changed = true;
  ADDED_ZONES.grounds = pairs;
  if (changed) {
    spaceZonesChanged();
    bumpPlanetsVersion();
  }
  setMadeSpacePacks([...ADDED_ZONES.laid, ...ADDED_ZONES.unsaved].map((id) => addedSpacePack(id, zones[id] ?? null, planets)));
  return ADDED_ZONES;
}

/** The viewer's `skyDirection` (degrees; yaw 0 toward -Z, 90 toward +X; pitch up), the game's frame. */
function skyDirection(yawDeg: number, pitchDeg: number): [number, number, number] {
  const y = (yawDeg * Math.PI) / 180;
  const p = (pitchDeg * Math.PI) / 180;
  const c = Math.cos(p);
  return [c * Math.sin(y), Math.sin(p), -c * Math.cos(y)];
}

/**
 * The space pack the game makes for a zone of his: each body where the design hangs it (its direction in the CLIENT frame, X
 * mirrored, as a converted zone's file has it, its length the body's distance, so the world's reading of a converted pack
 * reads this one the same), no station, scenery, field, nebula or lane, and the arrival: a launch point for each world it is
 * the space of (all at its middle), or one point of its own where it is nobody's space. Version 3, so a jump to it is offered.
 */
export function addedSpacePack(id: string, design: AddedZoneDesign | null, planets: readonly PlanetDef[] = PLANETS): SpacePack {
  const zone = planets.find((p) => p.id === id);
  const worlds = zone ? planetsBelow(zone) : [];
  const title = zone?.name ?? id;
  const bodies: SpaceBody[] = [];
  for (const [place, b] of Object.entries(design?.bodies ?? {})) {
    const d = skyDirection(b.yaw, b.pitch);
    const r = b.distance > 2 ? b.distance : 2;
    // The appearance is the place's own name (with its `#n`), so the world names its place `<zone>:<name>` as the viewer does.
    bodies.push({ appearance: place.slice(id.length + 1), direction: [d[0] === 0 ? 0 : -d[0] * r, d[1] * r, d[2] * r], size: 1, texture: null, source: 'invented' });
  }
  const launches = worlds.map((w) => ({ x: 0, y: 0, z: 0, kind: 'launch' as const, planet: w.id }));
  const first = worlds[0] ?? null;
  return {
    version: 3,
    zone: id,
    planet: first ? first.id : null,
    title,
    stations: [],
    scenery: [],
    planets: bodies,
    arrival: first ? { x: 0, y: 0, z: 0, kind: 'launch', planet: first.id } : { x: 0, y: 0, z: 0, kind: 'point', point: 'arrival' },
    hyperspace: {
      points: first ? [] : [{ id: 'arrival', name: `${title}: arrival`, description: `The middle of ${title}, where a jump into it comes out.`, x: 0, y: 0, z: 0, source: 'invented', clearance: null }],
      scene: null,
      effects: { enter: null, exit: null, timing: null },
      messages: { alreadyAtPoint: null },
      frameCheck: { checked: 0, sameCloser: 0, mirroredCloser: 0, meanErrorSame: 0, meanErrorMirrored: 0 },
    },
    launches,
    landings: {},
    nebulae: [],
    nebulaLook: null,
    lightning: null,
    fields: [],
    lanes: {},
    dockEffects: {},
    distant: [],
    sandbox: null,
  };
}

/** sRGB of a linear channel (the viewer's `linearToSrgb`, past 1 by the same curve). */
function toSrgb(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}
/** A linear channel of an sRGB one (the viewer's `srgbToLinear`). */
function toLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * The sky file the game makes for a zone of his, in the shape a converted zone's `sky.json` has (`src/world/sky.ts`' `SkyData`):
 * one block of no colour ramp, no gradient, skybox, cloud, celestial or star field of SWG's, and its space environment: the
 * clear and fill of `ADDED_ZONE_TUNE`, its dust, and one light from his zone sun (its yaw and pitch, the same convention as a
 * converted zone's first light; its colour times its brightness, written as sRGB as a zone file's diffuse is read), and a fill
 * opposite where the tune asks for one. Under our sky on WebGPU the zone's own system's stars and Milky Way hang in it (23c).
 */
export function addedSkyData(id: string, design: AddedZoneDesign | null): Record<string, unknown> {
  const t = ADDED_ZONE_TUNE;
  const sun = design?.sun ?? { yaw: 0, pitch: 0, colour: '#ffffff', brightness: 1 };
  const hex = parseInt(sun.colour.slice(1), 16);
  const lin = [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255].map(toLinear);
  const diffuse = lin.map((c) => toSrgb(c * sun.brightness));
  const lights: Record<string, unknown>[] = [{ shadows: true, diffuse, specular: diffuse.slice(), yaw: sun.yaw, pitch: sun.pitch, roll: 0 }];
  if (t.fill > 0) lights.push({ shadows: false, diffuse: lin.map((c) => toSrgb(c * sun.brightness * t.fill)), specular: [0, 0, 0], yaw: sun.yaw + 180, pitch: -sun.pitch, roll: 0 });
  return {
    planet: id,
    dayNightSplit: 0.5,
    sunElevationDegrees: 0,
    sun: null,
    supplementalSun: null,
    moon: null,
    supplementalMoon: null,
    celestials: [],
    stars: null,
    nightSky: null,
    skybox: null,
    space: { clear: t.clear.slice(), ambient: t.ambient.slice(), lights, dust: { count: t.dustCount, radius: t.dustRadius }, celestials: [], environmentMap: null },
    blocks: [{ name: 'space', weatherIndex: 0, gradientSky: null, cloudBottom: null, cloudTop: null, ramp: null, shadows: true, fog: { enabled: false, min: 0, max: 0 }, dayEnvironment: null, nightEnvironment: null, windSpeedScale: 0 }],
    weather: null,
  };
}

/** The layout a zone of his stands on: nothing placed, its middle at the origin. */
export function addedLayout(id: string): { planet: string; center: { x: number; z: number }; radius: number; objects: never[] } {
  return { planet: id, center: { x: 0, z: 0 }, radius: 0, objects: [] };
}

/** A zone of his by id, or null (one of SWG's, a ground world, or nothing). */
export function addedZoneDef(id: string, planets: readonly PlanetDef[] = PLANETS): PlanetDef | null {
  const p = planets.find((x) => x.id === id);
  return p?.addedZone ? p : null;
}
