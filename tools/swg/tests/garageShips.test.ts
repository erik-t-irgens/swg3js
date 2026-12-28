// The ships a player spawns and flies (src/vehicles/garageShips.ts): which hulls the garage offers, how near one a player
// stands to get in, and the room its controls are in.
//
// On a ships pack on disk (`SWG3JS_PACKS`, else assets-private) every hull no player flew in SWG is either offered or is
// one of those left to the NPC tab, named here with why; the garage's real reading of that pack is run in node.
//
// Run: node tools/swg/tests/garageShips.test.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRIDGE_ROOM, SHIPS_FLOWN_TOO, SHIPS_MISDRAWN, shipReach, type ReachedShip } from '../../../src/vehicles/garageShips.ts';

let passed = 0;
function ok(cond: boolean, what: string): void {
  assert.ok(cond, what);
  passed++;
  console.log(`ok   ${what}`);
}

/** The reach at which E takes a vehicle (`MOUNT_RANGE`), read out of the game. */
const src = (f: string) => readFileSync(new URL(`../../../src/${f}`, import.meta.url), 'utf8');
const RANGE = Number(/const MOUNT_RANGE = ([\d.]+);/.exec(src('main.ts'))?.[1]);
ok(RANGE > 0 && src('main.ts').includes('if (v.spec.ship) return shipReach(v, p);'), `the game asks a ship by its own box, and takes one within ${RANGE} m`);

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

ok(['bridge66', 'cockpit', 'commandeck', 'commanddeck'].every((n) => BRIDGE_ROOM.test(n)) && !['mainhangar', 'communications', 'elevator_e3_up', 'hall61', 'anteroom', 'r0'].some((n) => BRIDGE_ROOM.test(n)), 'the controls are on the bridge, or the command deck');

/** The NPC-only hulls the garage does not offer: the computer's own make of a ship it has, and what is no ship. */
const LEFT: Record<string, string> = {
  npc_blacksun_transport: 'gunship_neutral', npc_ykl37r: 'ykl37r', npc_yt1300: 'yt1300', npc_decimator: 'decimator', npc_imperial_gunboat: 'gunship_imperial', npc_rebel_gunboat: 'gunship_rebel', npc_y8_mining_ship: 'y8_mining_ship',
  npc_kessel_mine_turret: '', npc_spacestation_imperial_gcw: '', npc_spacestation_rebel_gcw: '',
};
const packs = process.env.SWG3JS_PACKS ?? fileURLToPath(new URL('../../../assets-private/', import.meta.url));
const file = join(packs, 'ships', 'manifest.json');
if (!existsSync(file)) console.log(`note: no ships pack at ${packs}; its checks are skipped`);
else {
  const m = JSON.parse(readFileSync(file, 'utf8')) as { npcHulls?: number; ships: { id: string; label: string; file: string; npc?: boolean }[] };
  const ids = new Set(m.ships.map((s) => s.id));
  const npc = m.ships.filter((s) => s.npc).map((s) => s.id);
  if (!npc.length) console.log('note: the ships pack was converted before the NPC-only hulls; its checks are skipped (status asks for it)');
  else {
    const hullOf = (id: string) => m.ships.find((s) => s.id === id)?.file.replace(/(_npc|_player)?\.glb$/, '');
    const lost = npc.filter((id) => !(id in SHIPS_FLOWN_TOO) && !(id in LEFT));
    ok(!lost.length, `every hull no player flew in SWG is offered by the garage or left out with a reason (${lost.join(', ') || npc.length})`);
    ok(Object.entries(LEFT).every(([id, own]) => !(id in SHIPS_FLOWN_TOO) && (!own || !ids.has(id) || (ids.has(own) && hullOf(id) === hullOf(own)))), 'and each left out as a double has the ship itself in the garage, on the same hull');
    ok(Object.entries(SHIPS_MISDRAWN).every(([id, real]) => !ids.has(real) || (real in SHIPS_FLOWN_TOO && ids.has(id))), 'a name drawn on the wrong hull gives way to the real one');
    const names = Object.values(SHIPS_FLOWN_TOO).map((n) => n.toLowerCase());
    ok(new Set(names).size === names.length && !m.ships.some((s) => !s.npc && names.includes(s.label.toLowerCase())), 'no two ships of the garage share a name');
  }
}

console.log(`\n${passed} checks passed`);
