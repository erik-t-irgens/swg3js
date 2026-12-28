// The ships a player spawns and flies (src/vehicles/garageShips.ts): which hulls the garage offers and by what name, how near
// one a player stands to get in, the room its controls are in, and where somebody who leaves one is put.
//
// On a ships pack on disk (`SWG3JS_PACKS`, else assets-private) every hull no player flew in SWG is either offered or is
// one of those left to the NPC tab, named here with why, by the function the garage lists its ships with (`garageShip`).
//
// Run: node tools/swg/tests/garageShips.test.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRIDGE_ROOM, SHIPS_FLOWN_TOO, SHIPS_MISDRAWN, garageShip, shipLeave, shipReach, shipReachAfloat, type ReachedShip } from '../../../src/vehicles/garageShips.ts';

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

// In the open a ship lies any way up: the same box, asked in the ship's own frame.
const about = (x: number, y: number, z: number, a: number) => ({ x: x * Math.sin(a / 2), y: y * Math.sin(a / 2), z: z * Math.sin(a / 2), w: Math.cos(a / 2) });
const afloat = (v: ReachedShip, q: ReturnType<typeof about>, x: number, y: number, z: number) => shipReachAfloat(v, q, { x: v.pos.x + x, y: v.pos.y + y, z: v.pos.z + z });
const level = about(0, 1, 0, 0);
ok(Math.abs(afloat(frigate, level, 0, 253, 0) - 3) < 1e-9 && Math.abs(afloat(frigate, level, 57, 0, 240) - 5) < 1e-9 && afloat(frigate, level, 200, 0, 0) > RANGE && afloat(frigate, level, 0, 5, 0) === 0, 'adrift, a ship is as near as its box from every side, over it too');
ok(Math.abs(afloat(frigate, about(1, 0, 0, Math.PI / 2), 0, -239, 0) - 3) < 1e-6 && Math.abs(afloat(frigate, about(0, 0, 1, Math.PI / 2), 0, 57, 0) - 3) < 1e-6, 'pitched onto its nose or rolled onto its side, its box goes with it');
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
  ok(domed.how === 'hull' && Math.abs(domed.y - 905.15) < 1e-9 && domed.z > 5, 'where the hull is steep over their head: on the nearest flat of it');
  ok(leave(900, { from: [4, -7], roof: (x) => 3 + x }).how === 'hull', 'with no flat on it at all, on top of it all the same');
  const bare = leave(900, { roof: () => null });
  ok(bare.how === 'air' && bare.y === 900 && Math.abs(bare.x + 11.2) < 1e-9, 'and with nothing of it to stand on, in the air beside it');
  const quarter = leave(0, { at: { heading: Math.PI / 2 } });
  ok(Math.abs(quarter.z - 11.2) < 1e-9 && Math.abs(quarter.x) < 1e-9, 'beside a ship turned a quarter is beside its flank still');
  const rolled = leave(20, { q: about(0, 0, 1, Math.PI / 2), at: { airborne: true } });
  ok(rolled.how === 'hull' && leave(12, { q: about(0, 0, 1, Math.PI / 2), at: { airborne: true } }).how === 'floor', 'one rolled onto its side is by the ground where its lowest edge is');
}
{
  const main = src('main.ts').replace(/\r\n/g, '\n');
  const mount = main.slice(main.indexOf('  private handleMount(): boolean {'), main.indexOf('\n  }\n', main.indexOf('  private handleMount(): boolean {')));
  ok((mount.match(/this\.leaveShip\(/g) ?? []).length === 1 && /if \(isSurfaceRoom\(p\.aboard\)\) \{[\s\S]*?this\.leaveShip\(false\);/.test(mount), 'the use key takes the boots off a surface and never puts anybody out of a ship');
  ok(/leave: \(\) => \{\s*this\.shipMenu\.hide\(\);\s*this\.freeMouse\(false\);\s*this\.leaveShip\(false\);/.test(main) && /s\.aboard = true;[\s\S]{0,400}s\.shipMenu \|\|= 'here';/.test(main), 'the ship menu does, and is offered in the rooms of every ship, over a world as in space');
}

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
  const m = JSON.parse(readFileSync(file, 'utf8')) as { npcHulls?: number; ships: { id: string; label: string; class: string; file: string; npc?: boolean }[] };
  const ids = new Set(m.ships.map((s) => s.id));
  const npc = m.ships.filter((s) => s.npc).map((s) => s.id);
  if (!npc.length) console.log('note: the ships pack was converted before the NPC-only hulls; its checks are skipped (status asks for it)');
  else {
    const hullOf = (id: string) => m.ships.find((s) => s.id === id)?.file.replace(/(_npc|_player)?\.glb$/, '');
    const lost = npc.filter((id) => !(id in SHIPS_FLOWN_TOO) && !(id in LEFT));
    ok(!lost.length, `every hull no player flew in SWG is offered by the garage or left out with a reason (${lost.join(', ') || npc.length})`);
    ok(Object.entries(LEFT).every(([id, own]) => !(id in SHIPS_FLOWN_TOO) && (!own || !ids.has(id) || (ids.has(own) && hullOf(id) === hullOf(own)))), 'and each left out as a double has the ship itself in the garage, on the same hull');
    ok(Object.entries(SHIPS_MISDRAWN).every(([id, real]) => !ids.has(real) || (real in SHIPS_FLOWN_TOO && ids.has(id))), 'a name drawn on the wrong hull gives way to the real one');
    const listed = m.ships.map((s) => ({ id: s.id, ours: s.npc, as: garageShip(s, ids) }));
    ok(listed.filter((s) => s.as === null).map((s) => s.id).join() === Object.keys(SHIPS_MISDRAWN).filter((id) => ids.has(id)).join() && garageShip({ id: 'lambda', label: 'lambda', class: 'x' }, new Set(['lambda'])) !== null, 'so it alone is left out, and only where the real one is there');
    ok(listed.every((s) => !s.as || (s.id in SHIPS_FLOWN_TOO ? s.as.label === SHIPS_FLOWN_TOO[s.id] && !s.as.npc : s.as.npc === !!s.ours)), `the garage offers the ${listed.filter((s) => s.id in SHIPS_FLOWN_TOO).length} by their own names and leaves ${listed.filter((s) => s.as?.npc).length} hulls to the NPC tab`);
    const names = Object.values(SHIPS_FLOWN_TOO).map((n) => n.toLowerCase());
    ok(new Set(names).size === names.length && !m.ships.some((s) => !s.npc && names.includes(s.label.toLowerCase())), 'no two ships of the garage share a name');
  }
}

console.log(`\n${passed} checks passed`);
