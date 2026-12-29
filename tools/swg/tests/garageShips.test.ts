// The ships a player spawns and flies (src/vehicles/garageShips.ts): which hulls the garage offers and by what name, how near
// one a player stands to get in, the room its controls are in, and where somebody who leaves one is put and still is ten
// seconds later.
//
// On a ships pack on disk (`SWG3JS_PACKS`, else assets-private) every hull no player flew in SWG is either offered or is
// one of those left to the NPC tab, named here with why, by the function the garage lists its ships with (`garageShip`).
//
// Run: node tools/swg/tests/garageShips.test.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { Group, PLAYER_SOLVER, Physics, RAPIER, groups } from '../../../src/core/physics.ts';
import { JkaMovement } from '../../../src/player/jkaMove.ts';
import { Vehicle, specFor } from '../../../src/vehicles/vehicle.ts';
import { answers, searchWords, spawnRow } from '../../../src/ui/catalogue.ts';
import { GARAGE_PARTS, GARAGE_SHELVES, SHIP_DOUBLES, animalName, npcShipNames, shelfOf, shipName, shipSide } from '../../../src/vehicles/garageNames.ts';
import { BRIDGE_ROOM, LEAVE, SHIPS_FLOWN_TOO, SHIPS_MISDRAWN, garageShip, shipLeave, shipReach, shipReachAfloat, type ReachedShip } from '../../../src/vehicles/garageShips.ts';

let passed = 0;
function ok(cond: boolean, what: string): void {
  assert.ok(cond, what);
  passed++;
  console.log(`ok   ${what}`);
}

/** The reach at which E takes a vehicle (`MOUNT_RANGE`), read out of the game. */
const src = (f: string) => readFileSync(new URL(`../../../src/${f}`, import.meta.url), 'utf8');
const RANGE = Number(/const MOUNT_RANGE = ([\d.]+);/.exec(src('main.ts'))?.[1]);
ok(RANGE > 0 && src('main.ts').includes('if (v.spec.ship) return this.world.planet.space ? shipReachAfloat(v, v.quaternion(reachTurn), p) : shipReach(v, p);'), `the game asks a ship by its own box, adrift by the box as it lies, and takes one within ${RANGE} m`);

const ship = (w: number, h: number, l: number, at: Partial<ReachedShip> = {}): ReachedShip => ({ pos: { x: 100, y: 10, z: -50 }, heading: 0, radius: Math.max(w, l) / 2, airborne: false, spec: { bounds: { min: [-w / 2, 0, -l / 2], max: [w / 2, h, l / 2] } }, ...at });
const near = (v: ReachedShip, x: number, y: number, z: number) => shipReach(v, { x: v.pos.x + x, y: v.pos.y + y, z: v.pos.z + z });
const frigate = ship(108, 250, 472);
ok(Math.abs(near(frigate, 56, 0, 0) - 2) < 1e-9 && Math.abs(near(frigate, 0, 0, 239) - 3) < 1e-9 && Math.abs(near(frigate, 57, 0, 240) - 5) < 1e-9, 'beside, before and off the corner of a frigate: metres from its box');
ok(near(frigate, 200, 0, 0) > RANGE, 'a frigate 146 m away across its beam is out of reach, where a circle as wide as it is long had it in');
const turned = ship(108, 250, 472, { heading: Math.PI / 2 });
ok(Math.abs(near(turned, 239, 0, 0) - 3) < 1e-9 && Math.abs(near(turned, 0, 0, 56) - 2) < 1e-9, 'turned a quarter, its length lies across');
const half = ship(20, 5, 60, { heading: 0.7 });
ok(Math.abs(near(half, Math.sin(0.7) * 32, 0, Math.cos(0.7) * 32) - 2) < 1e-9, 'and at any heading its nose is where the hull points');
const fighter = ship(12, 3, 14);
ok(near(frigate, 3, 0, 3) < 0 && near(fighter, 0, 0, 0) < near(frigate, 0, 0, 0), 'under a ship is within reach, and a fighter parked there is nearer than the ship over it');
ok(near(ship(55, 33, 181), 0, -18, 0) < RANGE && near(ship(1437, 676, 2587), 0, -27, 0) < RANGE, 'a long ship on a slope is reached from the lower ground');
ok(near(ship(55, 33, 181, { airborne: true }), 0, -18, 0) === Infinity && near(fighter, 0, -9, 0) === Infinity && near(fighter, 0, 8, 0) === Infinity, 'one flying overhead, a fighter up a cliff and one far below are not');

// In the open a ship lies any way up: the same box, asked in the ship's own frame.
const about = (x: number, y: number, z: number, a: number) => ({ x: x * Math.sin(a / 2), y: y * Math.sin(a / 2), z: z * Math.sin(a / 2), w: Math.cos(a / 2) });
const afloat = (v: ReachedShip, q: ReturnType<typeof about>, x: number, y: number, z: number) => shipReachAfloat(v, q, { x: v.pos.x + x, y: v.pos.y + y, z: v.pos.z + z });
const level = about(0, 1, 0, 0);
ok(Math.abs(afloat(frigate, level, 0, 253, 0) - 3) < 1e-9 && Math.abs(afloat(frigate, level, 57, 0, 240) - 5) < 1e-9 && afloat(frigate, level, 200, 0, 0) > RANGE && afloat(frigate, level, 0, 5, 0) === 0, 'adrift, a ship is as near as its box from every side, over it too');
ok(Math.abs(afloat(frigate, about(1, 0, 0, Math.PI / 2), 0, -239, 0) - 3) < 1e-6 && Math.abs(afloat(frigate, about(0, 0, 1, Math.PI / 2), 0, 57, 0) - 3) < 1e-6, 'pitched onto its nose or rolled onto its side, its box goes with it');
{
  // Where somebody who leaves a ship in space is put: clear of its side, however it lies.
  const rolled = ship(20, 6, 30);
  ok(Math.abs(afloat(rolled, about(0, 0, 1, Math.PI / 2), 0, -(10 + LEAVE.side), 0) - LEAVE.side) < 1e-6 && near(rolled, 0, -(10 + LEAVE.side), 0) === Infinity, 'whoever just left a rolled ship is in reach of it again, where the level box had them far below');
}
ok(src('main.ts').includes('const d = sp.spec.ship ? shipReachAfloat(sp, sp.quaternion(tmpQ), at) : at.distanceTo(sp.pos) - sp.radius;'), 'and whoever stands in gravity boots asks it that way');

// ---- where somebody who leaves is put ---------------------------------------------------------------------------------------
{
  /** A ship 20 m wide, 6 high and 30 long over flat ground, its hull a box of the same size less `gap`, a hole over its middle. */
  const leave = (over: number, o: { at?: Partial<ReachedShip>; q?: ReturnType<typeof about>; ground?: number; from?: [number, number]; roof?: (x: number, z: number) => number | null } = {}) => {
    const v = ship(20, 6, 30, { pos: { x: 100, y: over, z: -50 }, ...o.at });
    const floors: number[] = [];
    const out = { x: 0, y: 0, z: 0 };
    const roof = o.roof ?? ((x: number, z: number) => (Math.abs(x) <= 10 && Math.abs(z) <= 15 ? 6 : null));
    const how = shipLeave(v, o.q ?? about(0, 1, 0, v.heading), { x: 100 + (o.from?.[0] ?? 0), z: -50 + (o.from?.[1] ?? 0) }, (x, z, eye, reach) => (floors.push(eye - reach), (o.ground ?? 0) >= eye - reach ? (o.ground ?? 0) : null), (x, z) => { const y = roof(x - 100, z + 50); return y === null ? null : over + y; }, out);
    return { how, x: out.x - 100, y: out.y, z: out.z + 50 };
  };
  const parked = leave(0);
  ok(parked.how === 'floor' && Math.abs(parked.x + 11.2) < 1e-9 && Math.abs(parked.z) < 1e-9 && Math.abs(parked.y - 0.15) < 1e-9, 'out of a ship on the ground: on the ground beside it');
  ok(leave(3).how === 'floor' && leave(3, { at: { airborne: true } }).y === 0.15, 'and out of one hanging a stride over it');
  const flown = leave(900, { from: [4, -7], at: { airborne: true } });
  ok(flown.how === 'hull' && flown.x === 4 && flown.z === -7 && Math.abs(flown.y - 906.15) < 1e-9, 'out of one flying 900 m up: on top of its hull, over where they stood in it, and not on the ground');
  const domed = leave(900, { from: [4, -7], roof: (x, z) => (Math.abs(x - 4) < 1 ? 9 - Math.abs(x - 4) * 3 : z > 5 ? 5 : z < -5 ? null : 3 + z) });
  ok(domed.how === 'hull' && Math.abs(domed.y - 905.15) < 1e-9 && domed.z > 5, 'where the hull is steep over their head: on a flat of it');
  const ledge = leave(900, { from: [4, -7], at: { heading: 0 }, roof: (x, z) => (Math.abs(x) > 10 || Math.abs(z) > 15 ? null : Math.abs(x - 8) < 1.5 && Math.abs(z + 7) < 1.5 ? 5 : z > 5 ? 2 : 3 + z) });
  ok(ledge.how === 'hull' && Math.abs(ledge.x - 8) < 1e-9 && Math.abs(ledge.z + 7) < 1e-9, 'and on one close by before any about its middle');
  ok(leave(900, { from: [4, -7], roof: (x) => 3 + x }).how === 'hull', 'with no flat on it at all, on top of it all the same');
  const bare = leave(900, { roof: () => null });
  ok(bare.how === 'air' && bare.y === 900 && Math.abs(bare.x + 11.2) < 1e-9, 'and with nothing of it to stand on, in the air beside it');
  const quarter = leave(0, { at: { heading: Math.PI / 2 } });
  ok(Math.abs(quarter.z - 11.2) < 1e-9 && Math.abs(quarter.x) < 1e-9, 'beside a ship turned a quarter is beside its flank still');
  const rolled = leave(20, { q: about(0, 0, 1, Math.PI / 2), at: { airborne: true } });
  ok(rolled.how === 'hull' && leave(12, { q: about(0, 0, 1, Math.PI / 2), at: { airborne: true } }).how === 'floor', 'one rolled onto its side is by the ground where its lowest edge is');
}
// ---- and the seconds after it -----------------------------------------------------------------------------------------------
{
  const f = await Physics.create();
  const DT = f.world.timestep;
  const none = { throttle: 0, steer: 0, heading: null, boost: false, hop: false, up: false, down: false, vertical: 0 } as never;
  const flat = () => 0;
  /** A box of a ship 900 m up, flying at `speed` for a third of a second with its pilot's hands off, and what steps it. */
  const flying = (w: number, h: number, l: number, speed: number) => {
    const physics = Physics.local(20);
    const box = new THREE.BoxGeometry(w, h, l, 4, 2, 6);
    box.translate(0, h / 2, 0);
    const v = new Vehicle(specFor('ship', 'made', 'made', { min: [-w / 2, 0, -l / 2], max: [w / 2, h, l / 2] }), new THREE.Group().add(new THREE.Mesh(box)), physics, new THREE.Scene(), 0, 900, 0, 0);
    physics.stepOnce();
    // Off the ground at its first step, by its speed; then the one asked for.
    v.cruise = 10;
    const step = (drive: typeof none | null, ground: (x: number, z: number) => number = flat) => {
      v.update(DT, physics, drive, ground, () => -Infinity);
      physics.stepOnce();
    };
    for (let k = 0; k < 20; k++) {
      step(none);
      if (!k) v.cruise = speed;
    }
    return { physics, v, step };
  };
  const ships = [[12, 3, 14, 120], [20, 6, 30, 60], [55, 33, 181, 100]] as const;

  // One that hangs in the air is stood on.
  const stays = ([w, h, l]: readonly number[]): boolean => {
    const { physics, v, step } = flying(w, h, l, 0);
    const at = new THREE.Vector3();
    const goes = v.flyOn();
    const how = shipLeave(v, v.quaternion(new THREE.Quaternion()), v.pos, () => null, (x, z, eye, reach) => physics.topHit(x, z, eye, reach, undefined, (c) => c.parent()?.handle === v.body.handle && !physics.isOutline(c.handle))?.y ?? null, at);
    const vel = new THREE.Vector3();
    const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y, at.z));
    const capsule = physics.world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.35).setTranslation(0, 0.9, 0).setSolverGroups(PLAYER_SOLVER), body);
    const walker = physics.world.createCharacterController(0.04);
    walker.enableSnapToGround(0.35);
    const move = new JkaMovement();
    const cmd = { forward: new THREE.Vector3(0, 0, 1), right: new THREE.Vector3(1, 0, 0), fmove: 0, smove: 0, walk: false, crouch: false, roll: false, jump: false, jumpPressed: false, attack: false, speedScale: 1 };
    let grounded = true;
    for (let k = 0; k * DT < 10; k++) {
      move.step(DT, vel, at, grounded, cmd, { value: 100, spend() {} } as never);
      walker.computeColliderMovement(capsule, { x: vel.x * DT, y: vel.y * DT - (grounded ? 0.02 : 0), z: vel.z * DT }, undefined, groups(Group.all, Group.all));
      at.add(walker.computedMovement() as THREE.Vector3);
      body.setNextKinematicTranslation(at);
      grounded = walker.computedGrounded();
      if (grounded && vel.y < 0) vel.y = 0;
      step(null);
    }
    return !goes && how === 'hull' && Math.abs(at.y - v.pos.y - h) < 0.2;
  };
  ok(ships.every(stays), 'whoever is put on top of a ship that hangs in the air still stands there ten seconds on, on a fighter as on one 181 m long');

  // One that is going somewhere goes on without its pilot.
  const gone = ([w, h, l, speed]: readonly number[], leave: boolean, secs = 10, ground = flat) => {
    const { v, step } = flying(w, h, l, speed);
    if (leave) assert.ok(v.flyOn());
    const from = v.pos.clone();
    for (let k = 0; k * DT < secs; k++) step(null, ground);
    return { v, step, far: v.pos.z - from.z, off: Math.hypot(v.pos.x - from.x, v.pos.y - from.y) };
  };
  ok(ships.every((s) => { const g = gone(s, true); return Math.abs(g.v.cruise - s[3]) < 1e-9 && Math.abs(g.far - s[3] * 10) < s[3] * 0.05 && g.off < 0.01; }), 'left in flight, each goes on ten seconds later at the speed and on the course it had');
  ok(ships.every((s) => gone(s, false).v.cruise < s[3] * 0.5), 'where one whose pilot only let go of the controls slows, as it always did');
  const hill = (_x: number, z: number) => (z < 300 ? 0 : Math.min(1200, (z - 300) * 4));
  const into = gone(ships[1], true, 14, hill);
  ok(into.v.crashed > 50 && into.v.cruise === 0 && !into.v.airborne, 'it flies into a mountain in its way');
  ok(gone(ships[1], false, 14, hill).v.crashed === 0, 'and only then: nothing crashes a ship that slows');
  const taken = gone(ships[1], true, 2);
  taken.step(none);
  for (let k = 0; k * DT < 3; k++) taken.step(null);
  ok(taken.v.cruise < 60 * 0.95, 'somebody at its controls ends it: let go of again, it slows');
  const long = gone(ships[0], true, 90);
  ok(long.far > 8000 && long.far < 8400 && long.v.cruise === 0, `and with nothing in its way it stops ${(long.far / 1000).toFixed(1)} km on`);
}
{
  const main = src('main.ts').replace(/\r\n/g, '\n');
  ok(/const goes = v\.flyOn\(\);\n    const on = this\.placeByShip\(v, v\.quaternion\(tmpQ\), from, v, !goes\);/.test(main), 'the game has a ship that is left fly on, and puts nobody on top of one that does');
  ok(!/steps out(`|, and)/.test(main), 'and tells nobody that the use key steps out of a ship');
  const mount = main.slice(main.indexOf('  private handleMount(): boolean {'), main.indexOf('\n  }\n', main.indexOf('  private handleMount(): boolean {')));
  ok((mount.match(/this\.leaveShip\(/g) ?? []).length === 2 && /if \(isSurfaceRoom\(p\.aboard\)\) \{[\s\S]*?this\.leaveShip\(false\);/.test(mount) && /if \(room\.atHatch\?\.\(p\.pos\)\) \{\n        this\.leaveShip\(false\);/.test(mount), 'the use key takes the boots off a surface, and puts nobody out of a ship but beside an escape hatch');
  ok(/leave: \(\) => \{\s*this\.shipMenu\.hide\(\);\s*this\.freeMouse\(false\);[\s\S]{0,200}flown\.cruise = Math\.max\(flown\.cruise, this\.menuCruise\);\s*this\.leaveShip\(false\);/.test(main) && /s\.aboard = true;[\s\S]{0,500}s\.shipMenu \|\|= 'here';/.test(main), 'the ship menu does, leaving a ship as fast as it flew before the menu braked it, and is offered in the rooms of every ship, over a world as in space');
}

ok(['bridge66', 'cockpit', 'commandeck', 'commanddeck'].every((n) => BRIDGE_ROOM.test(n)) && !['mainhangar', 'communications', 'elevator_e3_up', 'hall61', 'anteroom', 'r0'].some((n) => BRIDGE_ROOM.test(n)), 'the controls are on the bridge, or the command deck');

/** The NPC-only hulls the garage does not offer: the computer's own make of a ship it has, and what is no ship. */
const LEFT: Record<string, string> = { ...SHIP_DOUBLES, npc_kessel_mine_turret: '', npc_spacestation_imperial_gcw: '', npc_spacestation_rebel_gcw: '' };

// --- the names: read by the player in both of the spawner's tabs ---
{
  ok(answers(searchWords(' TIE  imp'), 'TIE Bomber tiebomber', 'Imperial ships bomber') && !answers(['rat'], 'TEST', 'Hutt, pirate and smuggler ships') && answers(['bomb'], 'TEST', 'Rebel ships bomber') && answers([], 'TEST'), 'a search takes any part of a name or an id, and of what is said of a row only how its words begin');
  const row = spawnRow({ title: 'TEST', name: 'TEST <name>', note: 'TEST note', main: '<button data-a>Spawn</button>', more: '<button data-b>three</button><select data-c></select>', below: '<select data-d></select>' });
  const [line, under] = [row.slice(0, row.indexOf('<span class="cat-more">')), row.slice(row.indexOf('<span class="cat-more">'))];
  ok(line.includes('TEST &lt;name&gt;') && line.match(/<(button|select)/g)?.length === 1 && line.includes('data-a') && /TEST note.*data-b.*data-c.*data-d/.test(under) && !spawnRow({ title: '', name: 'TEST', main: '' }).includes('cat-more'), "a row's name has its line to itself but for the button that stands one, so no control can squeeze it away");
  const shelf = (id: string, kind: 'ship' | 'ground' | 'speederbike' = 'ship', more = {}) => shelfOf({ id, kind, source: 'gallery', ...more });
  ok(shelf('xwing') === 'ship:rebel' && shelf('npc_yt1300') === 'ship:trader' && shelf('a_new_one') === 'ship:more' && shelf('barc_speeder', 'speederbike') === 'bikes' && shelf('x34', 'speederbike', { seated: true }) === 'cars' && shelf('bantha', 'ground', { source: 'creature' }) === 'animals' && shelf('at_st', 'ground') === 'walkers', 'a ship stands with who flew it, a speeder by whether one sits astride it, an animal apart from the walkers');
  const kinds = ['ship', 'podracer', 'speederbike', 'ground', 'flyer'] as const;
  ok(kinds.every((kind) => GARAGE_SHELVES.some((s) => s.id === shelfOf({ id: 'a_new_one', kind, source: 'gallery' }))) && GARAGE_SHELVES.every((s) => GARAGE_PARTS.some((p) => p.id === s.part)), 'whatever a pack brings has a group, and every group a button that shows it');
  ok(shipSide('xwing') === 'rebel' && shipSide('star_destroyer') === 'imperial' && shipSide('npc_blacksun_transport') === 'blacksun' && shipSide('firespray') === 'pirate' && shipSide('a_new_one') === 'neutral', 'a ship stood as an NPC flies for its own side');
  ok(animalName('cu_pa') === 'Cu-pa' && animalName('gaping_spider') === 'Gaping Spider' && animalName('x', 'Lantern bird') === 'Lantern bird', "an animal's name is written by hand, else read out of its id, and ours keep their own");
  const names = npcShipNames([
    { hull: 'xwing', name: 'TEST one' }, { hull: 'blacksun_medium_s03', name: 'TEST two', style: 's02' }, { hull: 'blacksun_medium_s03', name: 'TEST two', style: 's03' },
    { hull: 'star_destroyer', name: 'TEST three' }, { hull: 'star_destroyer', name: 'star destroyer' }, { hull: 'a_new_one', name: 'TEST four' },
  ]);
  ok(names.join('|') === `X-wing|${shipName('blacksun_medium_s03')} (variant 1)|${shipName('blacksun_medium_s03')} (variant 2)|Star Destroyer (TEST three)|Star Destroyer|TEST four`, `a list of NPC ships calls each by its hull, and two on one hull apart (${names.join(' | ')})`);
}
const packs = process.env.SWG3JS_PACKS ?? fileURLToPath(new URL('../../../assets-private/', import.meta.url));
const file = join(packs, 'ships', 'manifest.json');
if (!existsSync(file)) console.log(`note: no ships pack at ${packs}; its checks are skipped`);
else {
  const m = JSON.parse(readFileSync(file, 'utf8')) as { npcHulls?: number; ships: { id: string; label: string; class: string; file: string; npc?: boolean }[] };
  const ids = new Set(m.ships.map((s) => s.id));
  const npc = m.ships.filter((s) => s.npc).map((s) => s.id);
  if (!npc.length) console.log('note: the ships pack was converted before the NPC-only hulls; its checks are skipped (status asks for it)');
  else {
    const hullOf = (id: string) => m.ships.find((s) => s.id === id)?.file.replace(/(_npc|_player)?\.glb$/, '');
    const lost = npc.filter((id) => !SHIPS_FLOWN_TOO.has(id) && !(id in LEFT));
    ok(!lost.length, `every hull no player flew in SWG is offered by the garage or left out with a reason (${lost.join(', ') || npc.length})`);
    ok(Object.entries(LEFT).every(([id, own]) => !SHIPS_FLOWN_TOO.has(id) && (!own || !ids.has(id) || (ids.has(own) && hullOf(id) === hullOf(own)))), 'and each left out as a double has the ship itself in the garage, on the same hull');
    ok(Object.entries(SHIPS_MISDRAWN).every(([id, real]) => !ids.has(real) || (SHIPS_FLOWN_TOO.has(real) && ids.has(id))), 'a name drawn on the wrong hull gives way to the real one');
    const listed = m.ships.map((s) => ({ id: s.id, ours: s.npc, as: garageShip(s, ids) }));
    ok(listed.filter((s) => s.as === null).map((s) => s.id).join() === Object.keys(SHIPS_MISDRAWN).filter((id) => ids.has(id)).join() && garageShip({ id: 'lambda' }, new Set(['lambda'])) !== null, 'so it alone is left out, and only where the real one is there');
    ok(listed.every((s) => !s.as || s.as.npc === (!!s.ours && !SHIPS_FLOWN_TOO.has(s.id))), `the garage offers ${listed.filter((s) => SHIPS_FLOWN_TOO.has(s.id)).length} of them and leaves ${listed.filter((s) => s.as?.npc).length} hulls to the NPC tab`);
    const nameless = m.ships.filter((s) => shipName(s.id) === null).map((s) => s.id);
    ok(!nameless.length, `every ship of the pack has a name written for it (${nameless.join(', ') || m.ships.length})`);
    const names = listed.filter((s) => s.as && !s.as.npc).map((s) => s.as!.label.toLowerCase());
    ok(new Set(names).size === names.length, `no two ships of the garage share a name (${names.length})`);
  }
}

console.log(`\n${passed} checks passed`);
