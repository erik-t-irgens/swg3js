// Where a shuttle will take you, and what the game charged.
//
// The rules are pure, so this runs the real ones; and because every number they work on is the
// game's own and is already in the packs, the second half runs them over the **real** worlds and
// prints what comes out. That is the only way to know that a rule written against a fixture offers
// a real player somewhere real to go.
//
// Run: node tools/swg/tests/shuttle.test.ts

import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { SHUTTLE_TUNE, fareText, isPortKind, landingOn, portAt, portPlacedAt, portsOf, ridesFrom, type FareTable, type PoiRow, type Port } from '../../../src/world/shuttle.ts';
import { roomOverhead, type FloorSource } from '../../../src/world/nav/navMesh.ts';

let passed = 0;
function ok(cond: boolean, what: string): void {
  assert.ok(cond, what);
  passed++;
  console.log(`ok   ${what}`);
}
function note(what: string): void {
  console.log(`note ${what}`);
}

const poi = (name: string, x: number, z: number, kind: string): PoiRow => ({ name, x, z, kind });
const port = (name: string, x: number, z: number, kind: 'starport' | 'shuttleport'): Port => ({ name, x, z, kind });
const label = (p: string) => (p === 'nowhere' ? null : p.replace(/_/g, ' '));

// ---------------------------------------------------------------- the frame

{
  const ports = portsOf([poi('A', 100, 200, 'starport'), poi('B', 0, 0, 'city'), poi('C', -50, 20, 'shuttleport')], { x: 10, z: 20 });
  ok(ports.length === 2, 'only starports and shuttleports are ports');
  ok(ports[0].x === -90 && ports[0].z === 180, 'a port is mirrored in X and centred exactly as the streamer does it');
  ok(ports[1].kind === 'shuttleport', 'and each keeps which kind it is');
}

{
  // The mirror is the streamer's, not the pack's, so a pack whose centre moves needs no rerun: the
  // same POI against two centres lands two different places and neither is wrong.
  const a = portsOf([poi('A', 100, 200, 'starport')], { x: 0, z: 0 })[0];
  const b = portsOf([poi('A', 100, 200, 'starport')], { x: 100, z: 200 })[0];
  ok(a.x === -100 && a.z === 200, 'against the origin a port keeps its own numbers, X flipped');
  ok(b.x === 0 && b.z === 0, 'and a port at the centre stands at the world origin');
}

{
  const bad = portsOf([poi('A', Number.NaN, 200, 'starport'), poi('B', 1, 2, 'starport')], { x: 0, z: 0 });
  ok(bad.length === 1, 'a place with no real coordinates is not a port');
}

// ---------------------------------------------------------------- standing at one

{
  const ports = [port('near', 0, 0, 'starport'), port('far', 500, 0, 'shuttleport')];
  ok(portAt(ports, { x: 5, z: 5 })?.name === 'near', 'standing beside one puts you at it');
  ok(portAt(ports, { x: 0, z: SHUTTLE_TUNE.reach + 1 }) === null, 'and standing past the reach puts you at none');
  ok(portAt(ports, { x: 0, z: SHUTTLE_TUNE.reach - 1 })?.name === 'near', 'the reach is a circle about the point, since a port in the packs has no size of its own');
  ok(portAt([], { x: 0, z: 0 }) === null, 'a world with no ports has none to stand at');
}

{
  // Corellia really does have a starport and a shuttleport in the same town; the nearer one wins.
  const ports = [port('starport', 0, 0, 'starport'), port('shuttleport', 10, 0, 'shuttleport')];
  ok(portAt(ports, { x: 9, z: 0 })?.name === 'shuttleport', 'two ports in one town: the one you are standing at is the one you get');
  ok(portAt(ports, { x: 1, z: 0 })?.name === 'starport', 'and a step the other way is the other one');
}

// ---------------------------------------------------------------- where it goes

const fares: FareTable = {
  routes: [
    { from: 'here', to: 'there', price: 1000 },
    { from: 'there', to: 'here', price: 4000 },
    { from: 'here', to: 'nowhere', price: 50 },
    { from: 'here', to: 'here', price: 9 },
    { from: 'elsewhere', to: 'there', price: 7 },
  ],
  local: { here: 100 },
};

{
  const home = port('home', 0, 0, 'shuttleport');
  const ports = [home, port('down the road', 300, 0, 'shuttleport'), port('across the map', 4000, 0, 'starport')];
  const rides = ridesFrom(home, ports, 'here', fares, label);
  ok(rides.every((r) => r.kind === 'local'), 'a shuttleport only ever moves you about its own world');
  ok(rides.length === 2, 'to every other port on it');
  ok(rides[0].name === 'down the road', 'nearest first');
  ok(rides.every((r) => r.price === 100), "at the world's own local fare");
  ok(rides[0].to?.x === 300, 'and each says where it lands you');
}

{
  const home = port('home', 0, 0, 'starport');
  const rides = ridesFrom(home, [home, port('down the road', 300, 0, 'shuttleport')], 'here', fares, label);
  const worlds = rides.filter((r) => r.kind === 'world');
  ok(rides.some((r) => r.kind === 'local'), 'a starport moves you about its own world too');
  ok(worlds.length === 1 && worlds[0].name === 'there', 'and off it, to every world the routes table names from here');
  ok(worlds[0].price === 1000, "at the table's own fare");
  ok(worlds[0].pack === 'there', 'naming the pack to travel to');
}

{
  // The fares are directed, which is the whole reason the converter keeps both rows.
  const from = ridesFrom(port('h', 0, 0, 'starport'), [], 'here', fares, label).find((r) => r.pack === 'there');
  const back = ridesFrom(port('t', 0, 0, 'starport'), [], 'there', fares, label).find((r) => r.pack === 'here');
  ok(from?.price === 1000 && back?.price === 4000, 'the fare out is not the fare back');
}

{
  const rides = ridesFrom(port('h', 0, 0, 'starport'), [], 'here', fares, label);
  ok(!rides.some((r) => r.pack === 'nowhere'), 'a route to a world this game does not carry is left out rather than offered and then refused');
  ok(!rides.some((r) => r.pack === 'here'), 'and a route that ends where it starts is not somewhere to go');
  ok(!rides.some((r) => r.pack === 'elsewhere'), 'nor is a route that starts somewhere else');
}

{
  const home = port('home', 0, 0, 'starport');
  const beside = port('beside it', SHUTTLE_TUNE.same - 1, 0, 'shuttleport');
  const rides = ridesFrom(home, [home, beside], 'here', fares, label);
  ok(!rides.some((r) => r.kind === 'local'), 'a port on the very spot you are standing is not a journey');
}

{
  const rides = ridesFrom(port('h', 0, 0, 'shuttleport'), [port('a', 100, 0, 'shuttleport')], 'unpriced', { routes: [], local: {} }, label);
  ok(rides.length === 1 && rides[0].price === 0, 'a world the table gives no local fare for still lets you move about it, free');
  ok(fareText(0) === 'free' && fareText(1000).includes('1,000'), 'and a fare reads as the number the game charged');
}

{
  ok(landingOn([poi('s', 1, 1, 'shuttleport'), poi('p', 2, 2, 'starport')])?.kind === 'starport', 'a shuttle from another world lands at a starport');
  ok(landingOn([poi('s', 1, 1, 'shuttleport')])?.name === 's', 'or at whatever port a world has, if it has no starport');
  ok(landingOn([poi('c', 1, 1, 'city')]) === null, 'a world whose only places are cities lands you wherever the world would have anyway');
  ok(landingOn([]) === null, 'and so does one with no places at all');
}

// ---------------------------------------------------------------- the room over a port's place

{
  // Only a port's place is ever stood inside its building, and a place saved to the centimetre is still
  // that port's place when it is read back. (The floors themselves are `roomOverhead`'s, in nav.test.ts.)
  ok(isPortKind('starport') && isPortKind('shuttleport'), 'an arrival at a starport or a shuttleport is an arrival at a port');
  ok(!['landmark', 'city', 'place', 'area', 'region', ''].some(isPortKind), 'and at a landmark, a city or anything else it is not');
  const ports = [port('Theed Starport', 10090.42, -2425.07, 'starport'), port('Theed Shuttle B', 10285.3, -2573.2, 'shuttleport')];
  ok(portPlacedAt(ports, { x: Number((10090.42).toFixed(2)), z: Number((-2425.07).toFixed(2)) })?.name === 'Theed Starport', "a place kept at a port's own place and written to the centimetre is that port's");
  ok(portPlacedAt(ports, { x: 10090.42 + 0.99, z: -2425.07 - 0.99 })?.name === 'Theed Starport' && portPlacedAt(ports, { x: 10090.42 + 1.01, z: -2425.07 }) === null, 'to within a metre each way, the metre the building at that place is found by');
  ok(portPlacedAt(ports, { x: 10200, z: -2500 }) === null && portPlacedAt([], { x: 0, z: 0 }) === null, "and a place between the ports is nobody's");
}

{
  // Every named place of every converted world, arrived at as the game arrives (`teleport`, then
  // `World.roomOverAt`): the row mirrored into the world, the portal building placed within a metre each
  // way of it (`buildingPlacedAt`), the body stood 0.3 m over the ground there -- taken as the building's
  // own height, which is its ground to within half a metre at every such place -- in the building's own
  // frame, and the rooms' floors asked whether one stands over it with the body on none (`roomOverhead`).
  // Of the ports, only Theed Starport, whose place is the royal hangar's origin under its deck. Of every
  // place, one landmark as well, which is why only a port's place is asked: this pins that list, so a
  // place added to it is a decision rather than an accident. Of the landmarks with a room's floor over
  // their place in plan, the two military sheds' and the Temple of Exar Kun's are the floor the body
  // stands on, and the Jedi enclave's auditorium is 26 m underground: none of them is overhead.
  const packs = join(process.cwd(), 'assets-private');
  const worlds = existsSync(packs) ? readdirSync(packs).filter((w) => ['layout.json', 'manifest.json', 'floors.json', 'pois.json'].every((f) => existsSync(join(packs, w, f)))) : [];
  type Placed = { template: string; model: string; x: number; y: number; z: number; q: number[]; contained?: boolean };
  let rows = 0;
  let atBuildings = 0;
  const ports: string[] = [];
  const others: string[] = [];
  let theedKept = false;
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  for (const w of worlds) {
    const layout = JSON.parse(readFileSync(join(packs, w, 'layout.json'), 'utf8')) as { center: { x: number; z: number }; objects: Placed[] };
    const manifest = JSON.parse(readFileSync(join(packs, w, 'manifest.json'), 'utf8')) as { categories?: Record<string, { id: string; cells?: { index: number }[] }[]> };
    const floors = JSON.parse(readFileSync(join(packs, w, 'floors.json'), 'utf8')) as { models?: Record<string, Record<string, { floor?: FloorSource }>> };
    const pois = (JSON.parse(readFileSync(join(packs, w, 'pois.json'), 'utf8')) as { pois?: PoiRow[] }).pois ?? [];
    const defs = new Map<string, { id: string; cells?: { index: number }[] }>();
    for (const list of Object.values(manifest.categories ?? {})) for (const d of list) defs.set(d.id, d);
    const c = layout.center;
    for (const row of pois) {
      rows++;
      const gx = -(row.x - c.x);
      const gz = row.z - c.z;
      const o = layout.objects.find((b) => !b.contained && !!defs.get(b.model)?.cells?.length && Math.abs(-(b.x - c.x) - gx) < 1 && Math.abs(b.z - c.z - gz) < 1);
      if (!o) continue;
      atBuildings++;
      m.compose(new THREE.Vector3(-(o.x - c.x), o.y, o.z - c.z), new THREE.Quaternion(o.q[1], -o.q[2], -o.q[3], o.q[0]), new THREE.Vector3(1, 1, 1)).invert();
      at.set(gx, o.y + 0.3, gz).applyMatrix4(m);
      const byCell = floors.models?.[o.model] ?? {};
      const cells = (defs.get(o.model)?.cells ?? []).map((cell) => ({ index: cell.index, floor: byCell[String(cell.index)]?.floor }));
      const room = roomOverhead(cells, at.x, at.y, at.z);
      if (!room) continue;
      const line = `${w}: ${row.kind} ${row.name}, ${o.model} room ${room}`;
      (isPortKind(row.kind) ? ports : others).push(line);
      // The place a passenger saved on the way there is kept at, read back: still that port's place.
      if (row.name === 'Theed Starport') theedKept = portPlacedAt(portsOf(pois, c), { x: Number(gx.toFixed(2)), z: Number(gz.toFixed(2)) })?.name === 'Theed Starport';
    }
  }
  if (!rows) note('no converted world carries a layout, a manifest, floors and its places, so no arrival is replayed: npm run swg -- snapshot @SWG all assets-private --radius=all --retail-only, then pois');
  else {
    const theed = 'naboo: starport Theed Starport, thm_nboo_thed_hangar room 5';
    if (worlds.includes('naboo')) ok(ports.length === 1 && ports[0] === theed, `of ${rows} places (${atBuildings} of them at a portal building's origin), the one port whose arrival stands under its own building's floor is Theed Starport, under the royal hangar's deck (${ports.join('; ') || 'none'})`);
    else ok(ports.length === 0, `no port on these worlds has its arrival under its own building's floor (${ports.join('; ') || 'none'})`);
    if (worlds.includes('naboo')) ok(theedKept, "and the place a passenger saved on the way there is kept at is Theed Starport's own place, so the way back in stands them in the hangar too");
    const temple = 'yavin4: landmark Great Masassi Temple, thm_yavn_great_massassi_temple room 10';
    ok(others.every((e) => e === temple), `of the places that are not ports, only the Great Massassi Temple stands under a floor (its ceremony hall, 55 m up), and a map jump there is left on the ground as it always was (${others.join('; ') || 'none'})`);
  }
  // The game asks it at a port's place and nowhere else: the arrival, and the way back in to a place saved there.
  const main = readFileSync(join(process.cwd(), 'src', 'main.ts'), 'utf8');
  ok(/if \(isPortKind\(poi\.kind\) && this\.standInPort\(\)\)/.test(main), 'an arrival is stood in its building only when it is at a port');
  ok(/await this\.settle\(\);\s*if \(ship\) this\.shipIn\(ship\);\s*(?:\/\/[^\n]*\n\s*)*if \(keptRoom > 0\) this\.standInKeptRoom\(keptRoom\);\s*else if \(c\.pos && !planet\.space && \(await this\.atPortPlace\(\)\)\) this\.standInPort\(\);/.test(main), "and a character put back where it was saved is too, once its world is in, only at a port's place, unless it was kept in a room of its own");
  // And the third: a travel to a port on another world in one screen (the performance pass's single pass), whose
  // `port` is set only from the place's own kind.
  ok(/if \(opts\.port && this\.standInPort\(\)\) this\.spawn\.copy\(p\.pos\);/.test(main) && /ground: true, port: isPortKind\(poi\.kind\) \}/.test(main), "and a travel to a port's place on another world in one screen, only when the place is a port");
  ok((main.match(/this\.standInPort\(\)/g) ?? []).length === 3 && (main.match(/this\.world\.roomOverAt\(/g) ?? []).length === 1, 'in those three places and through the one stand-in, which is the only caller of the world\'s');
}

// ---------------------------------------------------------------- the real worlds

{
  const galaxy = join('assets-private', 'galaxy.json');
  if (!existsSync(galaxy)) {
    note('no galaxy.json here, so the real routes are not read (npm run swg -- maps @SWG assets-private --retail-only)');
  } else {
    const file = JSON.parse(readFileSync(galaxy, 'utf8')) as FareTable & { planets?: { id: string }[] };
    const packs = (file.planets ?? []).map((p) => p.id);
    const name = (p: string) => (packs.includes(p) ? p.replace(/_/g, ' ') : null);
    ok(file.routes.length > 0, `the pack carries ${file.routes.length} shuttle routes between worlds`);

    let withPorts = 0;
    let totalPorts = 0;
    let reachable = 0;
    const oneWay: string[] = [];
    const uneven: string[] = [];
    for (const pack of packs) {
      const poisFile = join('assets-private', pack, 'pois.json');
      if (!existsSync(poisFile)) continue;
      const data = JSON.parse(readFileSync(poisFile, 'utf8')) as { center: { x: number; z: number }; pois: PoiRow[] };
      const ports = portsOf(data.pois ?? [], data.center ?? { x: 0, z: 0 });
      if (!ports.length) continue;
      withPorts++;
      totalPorts += ports.length;
      const star = ports.find((p) => p.kind === 'starport');
      if (!star) continue;
      const rides = ridesFrom(star, ports, pack, file, name);
      const worlds = rides.filter((r) => r.kind === 'world');
      if (worlds.length) reachable++;
      // Every ride must be somewhere a player can really be put: a real fare and a real place.
      for (const r of rides) {
        assert.ok(r.price >= 0 && Number.isFinite(r.price), `${pack}: ${r.name} has a real fare`);
        if (r.kind === 'local') assert.ok(Number.isFinite(r.to!.x) && Number.isFinite(r.to!.z), `${pack}: ${r.name} has a real place`);
        else assert.ok(packs.includes(r.pack!), `${pack}: ${r.name} is a world this game carries`);
      }
      // Standing at the starport, the starport itself is what `portAt` answers.
      assert.ok(portAt(ports, { x: star.x, z: star.z })?.name === star.name, `${pack}: standing at its starport puts you at it`);
      for (const w of worlds) {
        const back = (file.routes ?? []).find((r) => r.from === w.pack && r.to === pack);
        if (!back) oneWay.push(`${pack} -> ${w.pack}`);
        else if (back.price !== w.price) uneven.push(`${pack} to ${w.pack} ${w.price} but back ${back.price}`);
      }
    }
    passed++;
    console.log(`ok   every ride on every converted world has a real fare and a real place to land`);
    note(`${withPorts} converted worlds carry ports, ${totalPorts} of them in all, and ${reachable} can fly off-world`);
    note(oneWay.length ? `${oneWay.length} route${oneWay.length === 1 ? ' is' : 's are'} one-way in the game's own table: ${oneWay.slice(0, 3).join(', ')}` : "every route in the game's own table can be flown both ways");
    // Whether the fare really differs by direction is the reason the converter keeps both rows and
    // the reason this file never folds a pair into one. Measured rather than assumed.
    note(uneven.length ? `${uneven.length / 2} pair${uneven.length === 2 ? '' : 's'} cost different amounts each way, which is why the fare is kept directed: ${uneven[0]}` : 'and every pair costs the same in both directions, so the directed fare is a faithfulness rather than a difference you can feel');

    // What a player standing at one real starport is actually offered.
    const show = packs.find((p) => existsSync(join('assets-private', p, 'pois.json')));
    if (show) {
      const data = JSON.parse(readFileSync(join('assets-private', show, 'pois.json'), 'utf8')) as { center: { x: number; z: number }; pois: PoiRow[] };
      const ports = portsOf(data.pois ?? [], data.center ?? { x: 0, z: 0 });
      const star = ports.find((p) => p.kind === 'starport');
      if (star) {
        const rides = ridesFrom(star, ports, show, file, name);
        note(`at ${star.name} on ${show} a player is offered ${rides.filter((r) => r.kind === 'local').length} places on this world and ${rides.filter((r) => r.kind === 'world').length} other worlds:`);
        for (const r of rides.slice(0, 6)) note(`     ${r.name.padEnd(34)} ${fareText(r.price)}${r.away ? ` (${(r.away / 1000).toFixed(1)} km)` : ''}`);
      }
    }
  }
}

console.log(`\n${passed} checks passed`);
