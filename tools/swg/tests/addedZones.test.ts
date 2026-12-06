// Row 23d: the owner's own space zones flown with no pack, and his pairings of ground worlds and zones. Under node, with made-up
// designs (never his files):
//   1. the viewer's Save to game writes each zone of his (its name, its sun, its bodies where the Place tab hangs them) and his
//      pairings into the game's file (`viewer/gameBodies.mjs`), and the game's reader keeps them, and drops what is not his to
//      write (`bodiesFile.ts`);
//   2. the pairings: SWG's first (each orbit's planet, Talus and Rori in their neighbour's zone), his laid over them; a world is
//      the ground of one zone; a zone may be the space of several, its own planet first; '' takes a world off every zone;
//   3. laying the zones (`addedZones.ts`): each a space zone of the list with no pack, named "<name> orbit" where a world has its
//      name; one a pairing names with no design laid as unsaved; one with SWG's id skipped; its pack answered with no file asked
//      (`loadSpacePack`), its bodies where the design hangs them in the client's frame, a launch point for each world it is the
//      space of and a point of its own where it is nobody's; its sky file lit from his sun; a body's place his design's, his
//      moves over it;
//   4. the landing among several worlds: the body nearest the nose, else the zone's own planet first;
//   5. the maps: the Mustafar system's zone is his once paired, its stars Mustafar's system's, its jump his zone's launch point,
//      its "no orbit" words gone; SWG's systems as before;
//   6. the check's mends: a pairing across systems never moves a zone the galaxy names into another system (its stars); a zone
//      of his over worlds of two systems takes the system of the world whose body it hangs; a world paired with no zone has no
//      orbit on the maps or a ticket; Mustafar's tickets fly through his zone once paired; the ship menu's landing list reaches
//      every world below (Talus from Corellia's zone); what planetsBelow keeps is made again when his worlds are merged;
//   7. the wiring, pinned as text: the world builds a zone of his behind its screen from a pack made in memory, lays the file
//      at every screen and at boot (a late boot answer laid when it comes), the ship menu, Land and Eject ask the heading's
//      choice and the menu's rows, and the tunnel counts WebGPU's pipelines.
//
// Run: node tools/swg/tests/addedZones.test.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gameBodiesFile, addedZonesForGame, groundsForGame } from '../../../viewer/gameBodies.mjs';
import { cleanBodiesFile, SKY_BODIES, spacePlaceOf, addedZoneOf } from '../../../src/sky/look/bodiesFile.ts';
import { PLANETS, planetBelow, planetsBelow, setSpaceGrounds, spaceZoneOf, swgSpaceZoneId, zoneHangsWorld } from '../../../src/data/planets.ts';
import { ADDED_ZONES, ADDED_ZONE_TUNE, addedSkyData, addedSpacePack, addedZoneName, bodyNameOf, layAddedZones } from '../../../src/data/addedZones.ts';
import { mergeOurWorlds, planetsVersion } from '../../../src/data/ourWorlds.ts';
import { isMadeSpacePack, loadSpacePack, destinationsOf, HyperspaceCatalogue } from '../../../src/space/spaceData.ts';
import { bodyNamesWorld, landingRows, landingWorld } from '../../../src/space/landingChoice.ts';
import { GALAXY_SYSTEMS, destinationFor, idsOf, noOrbitOf, routeFactsOf, systemOf, systemZoneOf, zoneFor } from '../../../src/data/galaxy.ts';
import { skipOffer, spaceLegOf } from '../../../src/world/rideRoute.ts';
import { zoneSkyOf } from '../../../src/sky/night/spaceStars.ts';

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, e = 1e-9) => Math.abs(a - b) <= e;
const planet = (id: string) => PLANETS.find((p) => p.id === id)!;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// A made-up design, as the page hands it to Save to game (never his own numbers).
const design = {
  space_testzone: {
    name: 'Testzone',
    sun: { yaw: 30, pitch: 20, colour: '#ffcc88', brightness: 1.5 },
    bodies: {
      'space_testzone:mustafar': { name: 'Mustafar', yaw: 10, pitch: -5, size: 40, distance: 300 },
      'space_testzone:big_giant': { name: 'A giant', yaw: 120, pitch: 15, size: 60, distance: 2000 },
      'space_testzone:moon#2': { name: 'Second moon', yaw: -90, pitch: 30, size: 3, distance: 900 },
      'space_elsewhere:stray': { name: 'not this zone', yaw: 0, pitch: 0, size: 1, distance: 1 },
      'space_testzone:bad name': { name: 'a bad id', yaw: 0, pitch: 0, size: 1, distance: 1 },
    },
  },
  space_tatooine: { name: 'not his', sun: {}, bodies: {} },
  'not a zone': { name: 'x' },
};

// ---------------------------------------------------------------- 1. the writer and the reader
{
  const zones = addedZonesForGame(design);
  ok(Object.keys(zones).sort().join() === 'space_tatooine,space_testzone', "the writer keeps every zone id of the viewer's shape (the game skips SWG's own when it lays them)");
  const z = zones.space_testzone;
  ok(Object.keys(z.bodies).sort().join() === 'space_testzone:big_giant,space_testzone:moon#2,space_testzone:mustafar', 'only the bodies of that zone, by the ids the viewer makes');
  ok(z.sun.colour === '#ffcc88' && z.sun.brightness === 1.5 && z.sun.yaw === 30, 'its sun as the Place tab shows it');
  const g = groundsForGame({ mustafar: 'space_testzone', kashyyyk_main: '', talus: 'space_testzone', space_x: 'space_y', rori: 'tatooine' });
  ok(g.mustafar === 'space_testzone' && g.kashyyyk === '' && g.talus === 'space_testzone' && !('space_x' in g) && !('rori' in g), "the pairings by the game's ids ('kashyyyk_main' is 'kashyyyk'), a zone or '' only");
  const made = gameBodiesFile({ looks: {}, uses: {}, addedZones: design, grounds: { mustafar: 'space_testzone' } }, { at: 'now' });
  ok(made.zones && made.grounds && made.grounds.mustafar === 'space_testzone', 'Save to game writes the zones and the pairings');
  const plain = gameBodiesFile({ looks: {}, uses: {} }, { at: 'now' });
  ok(!('zones' in plain) && !('grounds' in plain), 'and a page with neither writes the file as before');
  const kept = cleanBodiesFile(JSON.parse(JSON.stringify(made)));
  ok(!!kept.file && !!kept.file.zones.space_testzone && kept.file.grounds.mustafar === 'space_testzone', "the game's reader keeps them");
  const k = kept.file!.zones.space_testzone;
  ok(Object.keys(k.bodies).length === 3 && k.bodies['space_testzone:moon#2'].name === 'Second moon', "a body's name as he typed it");
  const wild = cleanBodiesFile({ version: 1, zones: { space_a: { sun: { yaw: 9999, pitch: -500, brightness: 'x', colour: 'red' }, bodies: { 'space_a:b': { size: 500, distance: -3, name: 'pic.png' } } }, 'space_B!': {} }, grounds: { a: 'space_a', b: 'nowhere', space_c: 'space_a', 'D': 'space_a' } });
  const a = wild.file!.zones.space_a;
  ok(a.sun.yaw === 720 && a.sun.pitch === -90 && a.sun.brightness === 1 && a.sun.colour === '#ffffff', 'a hand-edited sun held to its ranges, a colour that is none white');
  ok(a.bodies['space_a:b'].size === 179 && a.bodies['space_a:b'].distance === 0.001 && a.bodies['space_a:b'].name === 'b', "a body's numbers held, a file's name never a name");
  ok(!wild.file!.zones['space_B!'] && Object.keys(wild.file!.grounds).join() === 'a' && wild.dropped >= 4, 'a zone of no id and a pairing of no world or zone dropped and counted');
}

// ---------------------------------------------------------------- 2. the pairings
{
  setSpaceGrounds(null);
  ok(swgSpaceZoneId('tatooine') === 'space_tatooine' && swgSpaceZoneId('talus') === 'space_corellia' && swgSpaceZoneId('rori') === 'space_naboo' && swgSpaceZoneId('mustafar') === null, "SWG's pairings: each orbit's planet, Talus and Rori in their neighbour's zone, Mustafar none");
  ok(planetsBelow(planet('space_corellia')).map((p) => p.id).join() === 'corellia,talus' && planetBelow(planet('space_corellia'))!.id === 'corellia', "Corellia's zone is the space of Corellia and Talus, its own planet first");
  ok(planetBelow(planet('space_light1')) === null && planetBelow(planet('tatooine')) === null, 'a system with nothing below and a ground world have none');
  ok(zoneHangsWorld(planet('space_corellia'), 'corellia') && !zoneHangsWorld(planet('space_corellia'), 'talus'), "a zone hangs only its own planet's body of SWG's");
  setSpaceGrounds({ talus: 'space_naboo', tatooine: '' });
  const naboo = planetsBelow(planet('space_naboo')).map((p) => p.id);
  ok(spaceZoneOf(planet('talus'))!.id === 'space_naboo' && naboo[0] === 'naboo' && naboo.length === 3 && naboo.includes('rori') && naboo.includes('talus'), 'his pairing moves a world: Talus now the ground of Naboo\'s zone, after its own planet');
  ok(planetsBelow(planet('space_corellia')).map((p) => p.id).join() === 'corellia', 'and off the zone it was on');
  ok(spaceZoneOf(planet('tatooine')) === null && planetBelow(planet('space_tatooine')) === null, "'' takes a world off every zone");
  setSpaceGrounds(null);
  ok(spaceZoneOf(planet('tatooine'))!.id === 'space_tatooine', "and without his pairings, SWG's again");
}

// ---------------------------------------------------------------- 3. laying the zones
{
  const v0 = planetsVersion();
  const file = cleanBodiesFile(JSON.parse(JSON.stringify(gameBodiesFile({ looks: {}, uses: {}, addedZones: design, grounds: { mustafar: 'space_testzone', talus: 'space_unsaved', rori: 'space_tatooine' } }, { at: 'now' })))).file!;
  SKY_BODIES.file = file;
  const r = layAddedZones(file);
  ok(r.laid.join() === 'space_testzone' && r.unsaved.join() === 'space_unsaved', 'the designed zone laid, the one a pairing names with no design laid as unsaved');
  ok(r.skipped.some((s) => s.id === 'space_tatooine') && planet('space_tatooine').addedZone === undefined, "one with SWG's id skipped, SWG's zone untouched");
  ok(r.grounds.rori === 'space_tatooine' && spaceZoneOf(planet('rori'))!.id === 'space_tatooine' && planetsBelow(planet('space_tatooine')).map((p) => p.id).join() === 'tatooine,rori' && !r.unsaved.includes('space_tatooine'), "a pairing with one of SWG's zones is laid as it stands (Rori in Tatooine's zone, after its own planet), no zone laid for it");
  const odd = layAddedZones({ zones: {}, grounds: { rori: 'space_corellia', talus: 'space_gone' } } as never, PLANETS.filter((p) => !p.addedZone));
  ok(odd.grounds.rori === 'space_corellia' && odd.unsaved.join() === 'space_gone' && odd.grounds.talus === 'space_gone', "and a pairing with a zone nobody designed lays that zone unsaved, which the pairing then names");
  layAddedZones(file);
  ok(planetsVersion() > v0, "the planet list's version moved (what is kept over the list is made again)");
  const z = planet('space_testzone');
  ok(!!z.space && z.pack === false && z.addedZone!.saved && z.addedZone!.bodies.join() === 'mustafar,big_giant,moon', 'a space zone of the list with no pack, its bodies by name');
  ok(z.name === 'Testzone' && addedZoneName('space_x', { name: 'Mustafar', sun: { yaw: 0, pitch: 0, colour: '#ffffff', brightness: 1 }, bodies: {} }) === 'Mustafar orbit', 'named as he named it, "<name> orbit" where a world has that name');
  ok(spaceZoneOf(planet('mustafar'))!.id === 'space_testzone' && planetBelow(z)!.id === 'mustafar' && zoneHangsWorld(z, 'mustafar') && !zoneHangsWorld(z, 'talus'), 'his pairing: Mustafar launches into it and it lands on Mustafar, whose body it hangs');
  const again = planet('space_testzone');
  layAddedZones(file);
  ok(planet('space_testzone') === again && PLANETS.filter((p) => p.id === 'space_testzone').length === 1, 'laid again in place: a world standing in it keeps its object, never two');
  ok(isMadeSpacePack('space_testzone') && isMadeSpacePack('space_unsaved') && !isMadeSpacePack('space_tatooine'), "each laid zone's pack is the game's own");
  const realFetch = globalThis.fetch;
  let asked = 0;
  globalThis.fetch = (() => {
    asked++;
    throw new Error('no file may be asked');
  }) as typeof fetch;
  const pack = (await loadSpacePack('/', 'space_testzone'))!;
  globalThis.fetch = realFetch;
  ok(!!pack && asked === 0, "its pack answered with no file asked under assets-private/");
  ok(pack.version === 3 && !pack.stations.length && !pack.fields!.length && !pack.nebulae!.length && !pack.scenery.length, 'no station, field, nebula or scenery');
  const m = pack.planets.find((b) => b.appearance === 'mustafar')!;
  const len = Math.sqrt(m.direction[0] ** 2 + m.direction[1] ** 2 + m.direction[2] ** 2);
  const yaw = (10 * Math.PI) / 180;
  const pitch = (-5 * Math.PI) / 180;
  ok(near(len, 300, 1e-9) && near(-m.direction[0] / 300, Math.cos(pitch) * Math.sin(yaw)) && near(m.direction[2] / 300, -Math.cos(pitch) * Math.cos(yaw)), "a body where the design hangs it, in the client's frame (X mirrored) as a converted zone's, its distance the direction's length");
  ok(pack.planets.some((b) => b.appearance === 'moon#2') && bodyNameOf('space_testzone:moon#2') === 'moon', "a repeated name keeps its '#n' as the viewer's place id, the world's name of it without");
  ok(pack.arrival!.kind === 'launch' && pack.arrival!.planet === 'mustafar' && pack.launches!.map((l) => l.planet).join() === 'mustafar' && pack.hyperspace && !pack.hyperspace.points.length, 'a launch point for the world it is the space of, which is its arrival');
  const unsaved = addedSpacePack('space_unsaved', null);
  ok(unsaved.planet === 'talus' && unsaved.arrival!.kind === 'launch' && !unsaved.planets.length, 'no design yet: nothing in its sky, still the launch point of the world paired with it');
  const lone = addedSpacePack('space_nobody', null);
  ok(lone.planet === null && lone.arrival!.kind === 'point' && lone.hyperspace!.points.length === 1 && !lone.planets.length, "nobody's space: one point of its own to jump to");
  ok(destinationsOf(pack, 'Mustafar').map((d) => d.name).join() === 'Mustafar: launch point', "the System Map's row for it: Mustafar's launch point");
  const sky = addedSkyData('space_testzone', file.zones.space_testzone) as { space: { lights: { yaw: number; pitch: number; diffuse: number[] }[]; dust: { count: number }; celestials: unknown[]; ambient: number[] }; stars: unknown; skybox: unknown; celestials: unknown[]; blocks: unknown[] };
  ok(sky.space.lights[0].yaw === 30 && sky.space.lights[0].pitch === 20 && sky.space.lights.length === (ADDED_ZONE_TUNE.fill > 0 ? 2 : 1), "lit from his sun's yaw and pitch, as a converted zone's first light");
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  ok(near(lin(sky.space.lights[0].diffuse[0]), lin(0xff / 255) * 1.5, 1e-9) && near(lin(sky.space.lights[0].diffuse[2]), lin(0x88 / 255) * 1.5, 1e-9), 'its colour times its brightness, written as sRGB as a zone file\'s diffuse is read');
  ok(sky.stars === null && sky.skybox === null && !sky.celestials.length && !sky.space.celestials.length && sky.blocks.length === 1 && sky.space.dust.count === ADDED_ZONE_TUNE.dustCount, "no star field, skybox or star picture of SWG's; one block; the dust of the zone's dial");
  const place = spacePlaceOf('space_testzone:big_giant')!;
  ok(place.yaw === 120 && place.size === 60 && place.distance === 2000, "a body's place is the design's");
  SKY_BODIES.file = { ...file, places: { ...file.places, 'space_testzone:big_giant': { yaw: 5 } } };
  const moved = spacePlaceOf('space_testzone:big_giant')!;
  ok(moved.yaw === 5 && moved.size === 60, 'his move over it');
  SKY_BODIES.file = file;
  ok(addedZoneOf('space_testzone') !== null && addedZoneOf('space_unsaved') === null, 'the unsaved zone has no design: its stars and nothing else');
}

// ---------------------------------------------------------------- 4. the landing among several worlds
{
  const worlds = [{ id: 'corellia' }, { id: 'talus' }];
  const bodies = [
    { name: 'planet_corellia', dir: { x: 0, y: 0, z: -1 } },
    { name: 'planet_talus', dir: { x: 1, y: 0, z: 0 } },
  ];
  ok(landingWorld(worlds, bodies, { x: 0.9, y: 0, z: -0.1 })!.id === 'talus' && landingWorld(worlds, bodies, { x: 0, y: 0.2, z: -0.9 })!.id === 'corellia', "the world whose body hangs nearest the ship's nose");
  ok(landingWorld(worlds, [bodies[0]], { x: 1, y: 0, z: 0 })!.id === 'corellia', 'a world with no body is not chosen over one that has one');
  ok(landingWorld(worlds, [], { x: 1, y: 0, z: 0 })!.id === 'corellia' && landingWorld([{ id: 'x' }], [], { x: 1, y: 0, z: 0 })!.id === 'x' && landingWorld([], bodies, { x: 1, y: 0, z: 0 }) === null, 'none with a body: the first (its own planet); one world: that one; none: null');
  ok(bodyNamesWorld('planet_talus', 'talus') && bodyNamesWorld('mustafar', 'mustafar') && !bodyNamesWorld('planet_talus_moon', 'talus') && !bodyNamesWorld('planet_corl_moon_01', 'corellia'), "a body is a world's by its id or SWG's planet of it, never a moon of it");
}

// ---------------------------------------------------------------- 5. the maps
{
  const sys = systemOf('mustafar')!;
  ok(systemZoneOf(sys) === 'space_testzone' && systemOf('space_testzone')?.id === 'mustafar', "the Mustafar system's zone is his once paired, and his zone is the Mustafar system's");
  ok(zoneSkyOf('space_testzone').system === 'mustafar', "so its stars and band are Mustafar's system's (23c's own lookup)");
  const def = sys.worlds.find((w) => w.planet === 'mustafar')!;
  ok(noOrbitOf(def, planet('mustafar')) === null && routeFactsOf().noOrbit('mustafar') === '', "its 'no orbit' words gone");
  const pack = (await loadSpacePack('/', 'space_testzone'))!;
  const cat = new HyperspaceCatalogue([{ id: 'space_testzone', name: 'Testzone', title: 'Testzone', pack, destinations: destinationsOf(pack, 'Mustafar') }]);
  ok(destinationFor(sys, planet('mustafar'), cat)?.kind === 'launch', "the galaxy map's jump to Mustafar comes out at his zone's launch point");
  ok(routeFactsOf().hasDisc('space_testzone', 'mustafar') && !routeFactsOf().hasDisc('space_corellia', 'talus'), "a shuttle's ride sees Mustafar's body in his zone, and none of Talus in Corellia's");
  layAddedZones(null);
  ok(noOrbitOf(def, planet('mustafar')) === "There is no orbit over Mustafar to fly: it is reached by travelling there." && systemZoneOf(sys) === null && !planet('space_testzone').addedZone!.saved, "with no file: SWG's again, the zone kept unsaved for anyone standing in it");
  ok(ADDED_ZONES.unsaved.includes('space_testzone'), 'and said so');
}

// ---------------------------------------------------------------- 6. the fix pass (the check of row 23d)
{
  // a. a pairing across systems moves where a ship launches, never the system a zone the galaxy names draws the stars of
  layAddedZones(null);
  setSpaceGrounds({ talus: 'space_naboo', tatooine: 'space_kashyyyk' });
  ok(systemOf('space_naboo')!.id === 'naboo' && systemOf('space_kashyyyk')!.id === 'kashyyyk' && systemOf('talus')!.id === 'corellian' && systemOf('tatooine')!.id === 'tatoo', "Talus paired with Naboo's zone and Tatooine with Kashyyyk's: every zone and world stays its own system's (the first match had made Naboo's zone Corellian)");
  ok(zoneSkyOf('space_naboo').system === 'naboo' && zoneSkyOf('space_kashyyyk').system === 'kashyyyk', "so each zone draws its own system's stars (23c's one lookup)");
  ok(spaceZoneOf(planet('talus'))!.id === 'space_naboo' && zoneFor(systemOf('tatooine')!, planet('tatooine')) === 'space_kashyyyk', 'while the way up goes where he paired it');
  const claims = new Map<string, number>();
  for (const s of GALAXY_SYSTEMS) for (const id of idsOf(s)) claims.set(id, (claims.get(id) ?? 0) + 1);
  ok([...claims.values()].every((n) => n === 1), 'and no id is claimed by two systems');

  // b. a zone of his paired with worlds of two systems: the system of the world whose body it hangs
  const two = cleanBodiesFile(JSON.parse(JSON.stringify(gameBodiesFile({ looks: {}, uses: {}, addedZones: design, grounds: { talus: 'space_testzone', mustafar: 'space_testzone' } }, { at: 'now' })))).file!;
  layAddedZones(two);
  ok(planetsBelow(planet('space_testzone')).map((p) => p.id).join() === 'talus,mustafar' && systemOf('space_testzone')!.id === 'mustafar' && zoneSkyOf('space_testzone').system === 'mustafar', "his zone over Talus and Mustafar, hanging Mustafar's body: the Mustafar system's, though Talus comes first in the list");
  const bare = cleanBodiesFile(JSON.parse(JSON.stringify(gameBodiesFile({ looks: {}, uses: {}, addedZones: { space_testzone: { ...design.space_testzone, bodies: {} } }, grounds: { talus: 'space_testzone', mustafar: 'space_testzone' } }, { at: 'now' })))).file!;
  layAddedZones(bare);
  ok(systemOf('space_testzone')!.id === 'corellian', 'hanging no world of them: the system of the first world below');

  // c. a world he paired with no zone has no orbit anywhere: no jump to its system's zone, no flight on a shuttle's ticket
  layAddedZones(null);
  setSpaceGrounds(null);
  const tat = systemOf('tatooine')!;
  const pack = addedSpacePack('space_testzone', design.space_testzone as never);
  const cat = new HyperspaceCatalogue([{ id: 'space_tatooine', name: 'Tatooine orbit', title: 'Tatooine orbit', pack, destinations: destinationsOf(pack, 'Tatooine') }]);
  const before = destinationFor(tat, planet('tatooine'), cat);
  setSpaceGrounds({ tatooine: '' });
  const words = noOrbitOf(tat.worlds[0], planet('tatooine'));
  ok(before !== null && destinationFor(tat, planet('tatooine'), cat) === null && zoneFor(tat, planet('tatooine')) === null, "Tatooine paired with no zone: the galaxy map's jump to its system's zone goes, as its way up did");
  ok(!!words && words.includes('no space zone') && routeFactsOf().noOrbit('tatooine') === words && routeFactsOf().orbitOf('tatooine') === null, 'and the panel and the shuttle say why in his words');
  ok(skipOffer('tatooine', 'naboo', routeFactsOf(), true).locked && spaceLegOf('tatooine', 'naboo', routeFactsOf()).kind === 'none', "a ticket from it skips space, locked");
  setSpaceGrounds(null);
  ok(destinationFor(tat, planet('tatooine'), cat) !== null && zoneFor(tat, planet('tatooine')) === 'space_tatooine', "SWG's again without it");

  // d. Mustafar's shuttle tickets: a locked ground skip with no zone, a flight through his zone once it is paired (the check's
  // live ride: Bestine to Mensix through space_tatooine and his zone, landing on Mustafar)
  ok(skipOffer('tatooine', 'mustafar', routeFactsOf(), true).locked && spaceLegOf('tatooine', 'mustafar', routeFactsOf()).kind === 'none', "with no zone of his: Tatooine to Mustafar skips space, locked, as before");
  const paired = cleanBodiesFile(JSON.parse(JSON.stringify(gameBodiesFile({ looks: {}, uses: {}, addedZones: design, grounds: { mustafar: 'space_testzone' } }, { at: 'now' })))).file!;
  layAddedZones(paired);
  const offer = skipOffer('tatooine', 'mustafar', routeFactsOf(), true);
  ok(spaceLegOf('tatooine', 'mustafar', routeFactsOf()).kind === 'jump' && !offer.locked && !offer.checked && routeFactsOf().orbitOf('mustafar') === 'space_testzone', 'with Mustafar paired with his zone: a jump through it, the skip free and unticked');

  // e. the ship menu's landing list: every world a zone is the space of can be landed on from it
  const zc = planet('space_corellia');
  const rowsC = landingRows('corellia', planetsBelow(zc), (w) => zoneHangsWorld(zc, w), (w) => (w === 'corellia' ? 4 : w === 'talus' ? 3 : 0));
  ok(rowsC.length === 7 && rowsC.slice(0, 4).every((r, i) => r.world === 'corellia' && r.at === i) && rowsC.slice(4).every((r, i) => r.world === 'talus' && r.at === i), "Corellia's zone: Corellia's places, then Talus's (no body of it hangs there, so the nose never picks it)");
  ok(landingRows('corellia', planetsBelow(zc), (w) => zoneHangsWorld(zc, w), (w) => (w === 'talus' ? 3 : 0)).map((r) => `${r.world}${r.at}`).join() === 'corellia-1,talus0,talus1,talus2', "with no places of Corellia's own: its own arrival first, where Land went before");
  ok(landingRows('mustafar', [{ id: 'mustafar' }, { id: 'monument' }], () => true, () => 0).length === 0 && landingRows('tatooine', [{ id: 'tatooine' }], () => true, () => 4).map((r) => r.at).join() === '0,1,2,3', 'every world below with a body (the nose decides) or one world: the list as before');
  ok(landingRows('mustafar', [{ id: 'mustafar' }, { id: 'monument' }], (w) => w === 'mustafar', () => 0).map((r) => `${r.world}${r.at}`).join() === 'mustafar-1,monument-1', 'a world of his with no body in his zone: its own arrival on the list');
  ok(landingRows(null, [{ id: 'x' }], () => false, () => 2).length === 0, 'nothing below: no list');

  // f. what planetsBelow keeps is made again when his worlds are merged, even at the same count
  layAddedZones(null);
  setSpaceGrounds({ ours_fix_world: 'space_corellia' });
  const row = { id: 'ours_fix_world', kind: 'new', name: 'Fix world', size: 4096, start: { kind: 'flat', height: 0 } } as never;
  mergeOurWorlds([row]);
  const first = planetsBelow(zc).find((p) => p.id === 'ours_fix_world');
  mergeOurWorlds([row]);
  const second = planetsBelow(zc).find((p) => p.id === 'ours_fix_world');
  ok(!!first && !!second && first !== second && second === planet('ours_fix_world'), "a world of his merged again at the same count: the zone's list holds the new one");
  mergeOurWorlds([]);
  setSpaceGrounds(null);
}

// ---------------------------------------------------------------- 7. the wiring
{
  const W = read('src/world/world.ts');
  ok(/if \(planet\.addedZone\) \{\s*await this\.loadAddedZone\(planet, spawn, token\);/.test(W), "a zone of his loads in the world's no-pack branch, behind its screen");
  ok(/\{ 'sky\.json': addedSkyData\(planet\.id, design\) \}, addedLayout\(planet\.id\)\);\s*await this\.loadSky\(pack, spawn\);[\s\S]{0,80}await this\.loadSpaceBodies\(pack\);/.test(W) && W.includes('const pack = AssetPack.made('), 'from a pack made in memory, through the sky (23c bakes its night there) and the bodies as a converted zone');
  ok(W.includes('readBodiesFile().then((f) => (layAddedZones(f), f))'), 'the file laid at every loading screen');
  ok(W.includes("console.info(`space: ${planet.id} has no design saved yet"), 'a zone with no design says so on the console');
  const M = read('src/main.ts');
  ok(M.includes('layAddedZones(bodies.value ?? SKY_BODIES.file);'), 'and at boot, before the first menu');
  ok(/private async landShip\(at\?: number\): Promise<void> \{\s*const ship = this\.pilotedShip\(\);\s*const target = this\.landingTarget\(\);/.test(M) && /private async eject\(\): Promise<void> \{\s*const p = this\.player;\s*const below = this\.landingTarget\(\);/.test(M), 'Land and Eject go where the heading chooses');
  ok(M.includes("planetName: inSpace ? (this.landingTarget()?.name ?? null) : null,"), 'and the ship menu names it');
  // (the fix pass) Land takes a row of the menu's list, which carries the places of a world the zone hangs no body of
  ok(M.includes('const row = at !== undefined ? this.landingRowsNow()[at] : undefined;') && M.includes('const place = row && row.at >= 0 ? landingsOf(this.world.spaceData, below.id)[row.at] : undefined;') && M.includes('...this.landingList(inSpace),'), "Land goes to the menu's row, a place of Talus's from Corellia's zone among them");
  ok(/return landingRows\(this\.landingTarget\(\)\?\.id \?\? null, planetsBelow\(zone\), \(w\) => zoneHangsWorld\(zone, w\), \(w\) => landingsOf\(pack, w\)\.length, this\.landingRowsKept\);/.test(M), "the rows the game's own: the world under the nose, then each world below that the zone hangs no body of");
  const S = read('src/ui/shipMenu.ts');
  ok(S.includes('const landOn = (this.landingNames ? s.landingWorlds?.[Number(this.landing.value)] : undefined) ?? s.planetName;'), "and the Land button names the picked row's world");
  // (the fix pass) the jump's and the cruise's watch over their closed tunnel count WebGPU's pipelines, not WebGL's empty list
  ok((M.match(/programs: \(\) => this\.madeProgramCount\(\),/g) ?? []).length === 2 && M.includes('return GPU.rt ? GPU.rt.pipelinesMade() : (this.renderer.info.programs?.length ?? 0);'), "the tunnel's program count reads the pipeline ledger on WebGPU");
  ok(/pipelinesMade\(\): number \{\s*return LEDGER\.made;/.test(read('src/core/gpu/start.ts')), "which is every pipeline three has made, never down");
  // (the fix pass) a boot read of Save to game's file that answers late is laid when it comes, unless a screen has read since
  ok(M.includes('if (f && SKY_BODIES.reads === asked) layAddedZones(f);'), 'a late answer at boot laid, never over a newer read');
  ok(/  version\+\+;\s*\/\/ \(Row 23d's fix\)[^\n]*\n\s*spaceZonesChanged\(\);\s*return OUR_WORLDS;/.test(read('src/data/ourWorlds.ts')), "merging his worlds moves what planetsBelow keeps");
  const A = read('src/world/assetPack.ts');
  ok(A.includes('if (!p && this.inMemory) return Promise.resolve(null);'), 'a pack made in memory asks the server for nothing');
}

console.log(`\naddedZones: ${checks} checks passed`);
