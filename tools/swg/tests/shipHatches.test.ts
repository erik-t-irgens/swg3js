// The escape hatches and the pilot's chair of the ships with rooms: SOE's server stood them, so they are kept as names and places
// beside the converter (`tools/swg/shiphatches.mjs`, `ngeref/ship-hatches.json`), written by the ships command as pieces of the
// hull's furniture, hung by the garage in their rooms; E beside a hatch leaves the ship as the ship menu does, and who takes the
// controls sits in the chair.
//
// The reference is read as committed; the garage and the rooms are the game's own, over a hull built here in the converter's
// naming; what only the app does with it is pinned as text. On a ships pack on disk (`SWG3JS_PACKS`, else assets-private) that
// has hatches, each is held to stand in the room the reference names.
//
// Run: node tools/swg/tests/shipHatches.test.ts
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { register } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO } from './airTrees.ts';
import { BRIDGE_ROOM } from '../../../src/vehicles/garageShips.ts';
import { furniturePassable, isPilotChair } from '../../../src/vehicles/shipAssembly.ts';
import { hullFurniturePlace, nodeTransform } from '../ilf.mjs';
import { NGE_REF_DIR, SHIP_HATCHES_FILE } from '../ngeref.mjs';
import { HATCH_TEMPLATE, chairNodes, hatchNodes, hatchesText, readChairs, readHatches, shipsWithoutChairs, shipsWithoutHatches, writeHatches } from '../shiphatches.mjs';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const SRC = join(REPO, 'src');
const text = (p: string): string => readFileSync(join(REPO, p), 'utf8').replace(/\r\n/g, '\n');

// ---- the reference --------------------------------------------------------------------------------------------------------
const ships: Any = readHatches();
const hulls = Object.keys(ships);
const chairs: Any = readChairs();
const flown = Object.keys(chairs);
ok(hulls.length === 9 && hulls.every((h) => ships[h].length >= 1 && ships[h].length <= 3), `nine hulls have hatches, one to three each (${hulls.map((h) => `${h} ${ships[h].length}`).join(', ')})`);
ok(!('star_destroyer' in ships) && !hatchNodes('star_destroyer', ships).length && !hatchNodes('corellian_corvette', ships).length && !hatchNodes('xwing', ships).length, 'the Star Destroyer, the corvette and a fighter have none: the ship menu is their way out');
ok(hatchNodes('yt1300_decorated_01', ships).length === 1 && !hatchNodes('yt13', ships).length && !hatchNodes('yt2400x', ships).length, "a painted variant has its hull's, and no other ship whose name begins alike does");
{
  const raw = text(`tools/swg/ngeref/${SHIP_HATCHES_FILE}`);
  ok(raw === hatchesText(ships, chairs), 'the file is what the converter writes, to the byte');
  const strings = [...JSON.stringify([ships, Object.values(chairs).map(({ template, ...c }: Any) => c)]).matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  ok(strings.every((s) => /^[a-z0-9_]+$/.test(s)) && !/script|\.tab|objvar/i.test(raw), 'names and numbers only: nothing of a script and no table by name');
  const turned = [...hulls.flatMap((h) => hatchNodes(h, ships)), ...flown.flatMap((h) => chairNodes(h, chairs))].map(({ m }) => {
    const col = (k: number) => [m[k], m[4 + k], m[8 + k]];
    const [i, j, k] = [col(0), col(1), col(2)];
    const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    return Math.max(Math.abs(dot(i, i) - 1), Math.abs(dot(j, j) - 1), Math.abs(dot(k, k) - 1), Math.abs(dot(i, j)), Math.abs(dot(j, k)), Math.abs(dot(i, k)));
  });
  ok(Math.max(...turned) < 1e-3, `every turn is a turn and nothing else (off by ${Math.max(...turned).toExponential(1)} at most)`);
}
{
  // The chairs: one in every hull with rooms but the Star Destroyer, each the client's own, in its bridge and facing the nose.
  ok(flown.length === 10 && !('star_destroyer' in chairs) && flown.every((h) => BRIDGE_ROOM.test(chairs[h].cell)), `ten hulls have a pilot's chair, each in the room this game knows for the bridge (${flown.map((h) => `${h} ${chairs[h].cell}`).join(', ')})`);
  ok(flown.every((h) => isPilotChair(chairs[h]) && furniturePassable({ file: 'x.glb', template: chairs[h].template }) && chairs[h].ahead[2] > 0.99 && chairs[h].up[1] === 1), 'the game knows each for a pilot\'s chair by its template and never makes it solid; each faces the nose, upright');
  ok(!isPilotChair({ template: HATCH_TEMPLATE }) && !isPilotChair({ template: 'object/tangible/furniture/space/shared_frn_chair_falcon_passenger_s02.iff' }) && !isPilotChair({}) && !isPilotChair({ template: 'object/tangible/shipcontrol/shared_shipoperations_falcon.iff' }), 'and no hatch, passenger\'s seat or other station for one');
  ok(chairNodes('yt1300_decorated_01', chairs).length === 1 && chairNodes('corellian_corvette', chairs).length === 1 && !chairNodes('xwing', chairs).length && !chairNodes('star_destroyer', chairs).length, 'a painted variant has its hull\'s; the corvette is found by its name in the pack');
  const [c] = chairNodes('yt1300', chairs);
  const f = hullFurniturePlace(c.m);
  ok(c.cell === 'cockpit' && Math.abs(f.place[0] + 12.2638) < 1e-3 && Math.abs(f.place[2] - 12.5489) < 1e-3, `it goes into the pack as a hatch does, mirrored across (${f.place.join(', ')})`);
}
{
  // The freighter's: against the side of the ring, its face turned back along the hull.
  const [n] = hatchNodes('yt1300', ships);
  const f = hullFurniturePlace(n.m);
  ok(n.template === HATCH_TEMPLATE && n.cell === 'hall1' && Math.abs(f.place[0] + 11.6066) < 1e-3 && Math.abs(f.place[2] - 1.0166) < 1e-3, `it goes into the pack as the client's own pieces do, mirrored across (${f.place.join(', ')})`);
  const { q } = nodeTransform(n.m);
  ok(Math.abs(Math.hypot(...q) - 1) < 1e-4 && Math.abs(q[2]) > 0.99, 'turned half round about up');
}
ok(!existsSync(join(NGE_REF_DIR, 'nothing.json')) && Object.keys(readHatches(join(NGE_REF_DIR, 'nowhere'))).length === 0 && Object.keys(readChairs(join(NGE_REF_DIR, 'nowhere'))).length === 0, 'a converter without the file stands none and says nothing');
{
  const dir = mkdtempSync(join(tmpdir(), 'test_ship_hatches_'));
  ok(writeHatches(dir, dir) === 0 && !existsSync(join(dir, SHIP_HATCHES_FILE)), 'a folder that is no copy writes nothing over the file');
  rmSync(dir, { recursive: true, force: true });
}

// ---- status asks for them ---------------------------------------------------------------------------------------------------
{
  const rooms = { hull: true, cells: 7 };
  const list = [{ id: 'yt1300', interior: rooms, furniture: [{ template: 'chair' }] }, { id: 'yt2400', interior: rooms }, { id: 'decimator', interior: rooms, furniture: [{ template: HATCH_TEMPLATE }] }, { id: 'xwing', interior: null }, { id: 'star_destroyer', interior: rooms }];
  ok(shipsWithoutHatches(list, ships).join() === 'yt1300,yt2400', 'the ships converted before the hatches are named, and no other');
  const cli = text('tools/swg/cli.mjs');
  ok(cli.includes('const hatchless = shipsWithoutHatches(ships.ships, readHatches());\n    if (hatchless.length) need(`ships <swg-dir> ${dir} --retail-only`'), 'and `status` asks for the ships again for them');
  ok(cli.includes('const label = shipsModule.shipLabelOf(template);\n      const nodes = [...(layout ?? []), ...hatchNodes(label, hatches), ...chairNodes(label, chairs)];\n      if (!layout && !nodes.length) return null;'), "the ships command hangs them among the client's own pieces");
  const seats = [{ id: 'yt1300', interior: rooms, furniture: [{ template: chairs.yt1300.template }] }, { id: 'corellian_corvette', interior: rooms }, { id: 'star_destroyer', interior: rooms }, { id: 'xwing', interior: null }];
  ok(shipsWithoutChairs(seats, chairs).join() === 'corellian_corvette', 'the ships converted before the chairs are named too, and no other');
  ok(cli.includes('const chairless = shipsWithoutChairs(ships.ships, readChairs());\n    if (chairless.length) need(`ships <swg-dir> ${dir} --retail-only`'), 'and asked for again');
}

// ---- hung in the game's own rooms -------------------------------------------------------------------------------------------
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [SRC], packageBase: join(REPO, 'package.json') } });
const load = async (p: string): Promise<Any> => import(pathToFileURL(join(SRC, p)).href);
const THREE = (await import('three')) as typeof import('three');
{
  const { plainFile } = await import('./listedPictures.ts');
  const { Physics } = await load('core/physics.ts');
  const { Garage } = await load('vehicles/garage.ts');
  const { ShipInterior } = await load('vehicles/interior.ts');
  const { cutRooms } = await load('vehicles/roomCut.ts');
  const physics = await Physics.create();
  const mesh = (name: string, size: [number, number, number], at: [number, number, number]): Any => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial());
    m.name = name;
    m.position.set(...at);
    return m;
  };
  const files: Record<string, () => Any> = {
    hull: () => {
      const s = new THREE.Group();
      const shell = mesh('cell:0:shell', [22, 5, 22], [0, 2, 0]);
      shell.userData.name = shell.name;
      const room = new THREE.Group();
      room.name = room.userData.name = 'cell:1:hall';
      room.add(mesh('floor', [20, 0.2, 20], [0, 0, 0]), mesh('ceiling', [20, 0.2, 20], [0, 3.2, 0]), mesh('wall', [0.2, 3, 20], [10, 1.6, 0]));
      return s.add(shell, room);
    },
    hatch: () => new THREE.Group().add(mesh('hatch', [1.6, 2.4, 0.4], [0, 1.2, 0])),
    // A chair as the client's are: its origin on the floor, the sitter's hips named by its `player` point.
    chair: () => {
      const hips = new THREE.Object3D();
      hips.name = 'hpplayer';
      hips.userData.name = 'hp:player';
      hips.position.set(0.01, 0.5, -0.03);
      return new THREE.Group().add(mesh('chair', [0.6, 1.2, 0.6], [0, 0.6, 0]), hips);
    },
    // A ship whose bridge has a wall before its front and its deck behind that, and a lounge that stands out of its top.
    decked: () => {
      const s = new THREE.Group();
      const shell = mesh('cell:0:shell', [22, 5, 22], [0, 2, 0]);
      shell.userData.name = shell.name;
      const cell = (i: number, name: string, ...parts: Any[]): Any => {
        const room = new THREE.Group();
        room.name = room.userData.name = `cell:${i}:${name}`;
        return room.add(...parts);
      };
      return s.add(
        shell,
        cell(1, 'bridge', mesh('floor', [20, 0.2, 20], [0, 0, 0]), mesh('ceiling', [20, 0.2, 20], [0, 3.2, 0]), mesh('wall', [20, 3, 0.2], [0, 1.6, 7]), mesh('front', [20, 0.2, 0.2], [0, 1.6, 10])),
        cell(2, 'lounge', mesh('deck', [4, 0.2, 4], [0, 5, 0]), mesh('dome', [4, 0.2, 4], [0, 8, 0])),
      );
    },
    // A ship whose bridge is wider than the ship.
    wide: () => {
      const s = new THREE.Group();
      const shell = mesh('cell:0:shell', [22, 5, 22], [0, 2, 0]);
      shell.userData.name = shell.name;
      const room = new THREE.Group();
      room.name = room.userData.name = 'cell:1:bridge';
      return s.add(shell, room.add(mesh('floor', [28, 0.2, 20], [0, 0, 0]), mesh('ceiling', [20, 0.2, 20], [0, 3.2, 0])));
    },
  };
  const garage: Any = Reflect.construct(Garage, ['']);
  garage.loader = { loadAsync: async (url: string) => plainFile(files[url.replace(/^.*\//, '')]()) };
  const cells = [{ index: 1, name: 'hall', bounds: { min: [0, 0, 0], max: [1, 1, 1] } }];
  const hatch = { file: 'hatch', template: HATCH_TEMPLATE, cell: 1, place: [9.6, 0.1, 4], turn: [Math.SQRT1_2, 0, Math.SQRT1_2, 0] };
  const said = { info: console.info, warn: console.warn };
  console.info = console.warn = () => {};
  const quietly = async <T,>(f: () => Promise<T>): Promise<T> => {
    const now = { info: console.info, warn: console.warn };
    console.info = console.warn = () => {};
    try {
      return await f();
    } finally {
      Object.assign(console, now);
    }
  };
  const spawn = async (id: string, furniture: Any[], file = 'hull'): Promise<Any> => {
    const v = await garage.spawn({ id, label: id, kind: 'ship', inferred: false, source: 'ship', file, cells, furniture, cockpit: null, interior: null }, physics, new THREE.Scene(), 30, 5, -20, 0.8, 'ship', undefined, {});
    return ShipInterior.fromHull(v, 9.8, { cells, portals: [] });
  };
  const seat = { file: 'chair', template: chairs.yt1300.template, cell: 1, place: [-3, 0.1, -4], turn: [Math.cos(0.15), 0, Math.sin(0.15), 0] };
  const sat = await spawn('yt1300', [seat], 'decked');
  const stood = await spawn('yt1300_decorated_01', [], 'decked');
  const plainShip = await spawn('roomed', [seat], 'decked');
  const rooms = await spawn('roomed', [hatch]);
  const turned = await spawn('star_destroyer', [hatch]);
  const bare = await spawn('roomed', []);
  Object.assign(console, said);
  ok(rooms.hatches.length === 1 && !bare.hatches.length && !bare.atHatch(new THREE.Vector3(9, 0.1, 4)) && bare.beforeHatch(0) === null, 'the rooms know the hatch hung in them, and rooms without one have none in reach');
  const mid = rooms.hatches[0].getCenter(new THREE.Vector3());
  const size = rooms.hatches[0].getSize(new THREE.Vector3());
  ok(Math.abs(size.x - 0.4) < 1e-3 && Math.abs(size.z - 1.6) < 1e-3 && Math.abs(size.y - 2.4) < 1e-3, `its box is the hatch as it hangs, against the wall, wherever the ship stands and points (${size.toArray().map((n: number) => n.toFixed(2)).join(' x ')} m)`);
  const at = (off: number, along = 0): boolean => rooms.atHatch(new THREE.Vector3(mid.x - Math.sign(mid.x) * off, rooms.entry.y, mid.z + along));
  ok(at(0.9) && at(2) && at(0.9, 2.4) && !at(2.4) && !at(0.9, 3.2) && !at(8), 'E reaches it from two metres across the floor and from nowhere else in the room');
  // The yacht's hangs over a person's head: its lower edge 2.3 m over the floor.
  const lift = (up: number): boolean => { const b = rooms.hatches[0].clone(); rooms.hatches[0].translate(new THREE.Vector3(0, up - b.min.y + rooms.entry.y, 0)); const yes = at(1.5); rooms.hatches[0].copy(b); return yes; };
  ok(lift(2.3) && !lift(3.4), 'also where it hangs over a person\'s head, and not from under one on the deck above');
  ok(!rooms.atHatch(new THREE.Vector3(mid.x + Math.sign(mid.x) * 1.5, rooms.entry.y, mid.z)), 'nor through the wall it hangs on');
  ok(!rooms.atHatch(new THREE.Vector3(mid.x - Math.sign(mid.x) * 0.9, rooms.entry.y - 4, mid.z)), 'nor from the deck below');
  const stand = rooms.beforeHatch(0);
  ok(!!stand && rooms.atHatch(stand) && rooms.beforeHatch(1) === null, 'the console stands one before it, in reach; there is no second');
  // ---- the pilot's chair
  const V = (x: number, y: number, z: number): Any => new THREE.Vector3(x, y, z);
  const chair = sat.pilotSeat;
  const model = sat.vehicle.group.children[0].position;
  const place = V(-3, 0.1, -4).add(model);
  const inHull = V(0.01, 0.5, -0.03).applyAxisAngle(V(0, 1, 0), 0.3).add(place);
  ok(chair.hips.distanceTo(inHull) < 1e-3 && Math.abs(chair.heading - 0.3) < 1e-3, `the rooms know the pilot's chair by what hangs in them: the hips on its own point, facing as it does, wherever the ship stands and points (${chair.hips.toArray().map((n: number) => n.toFixed(2)).join(', ')})`);
  const eye = sat.vehicle.cockpitEye(V(0, 0, 0));
  ok(sat.vehicle.eyeSource === 'chair' && Math.abs(eye.y - chair.hips.y - 0.708) < 1e-6 && Math.hypot(eye.x - chair.hips.x, eye.z - chair.hips.z) < 0.12, "the view from the controls is a seated pilot's from it");
  const walk = Math.hypot(sat.pilotSpot.x - place.x, sat.pilotSpot.z - place.z);
  ok(walk > 0.6 && walk < 1.4 && Math.abs(sat.pilotSpot.y - place.y) < 0.3 && sat.cellAt(sat.pilotSpot) === 1, `and they are taken from the floor a step behind it (${walk.toFixed(2)} m)`);
  ok(stood.pilotSeat === null && stood.vehicle.eyeSource === 'bridge' && stood.pilotSpot.z - model.z > 7, 'a ship converted before the chairs is flown as it was, standing at the front of its bridge: here before the wall one sees nothing past');
  // ---- what stands out of the ship
  const roomOf = (r: Any, name: string): Any => { let found: Any = null; r.vehicle.group.traverse((o: Any) => { if (o.userData.name === name) found ??= o; }); return found; };
  /** Whether anything of each of the two rooms is drawn. */
  const views = (r: Any): boolean[] => ['cell:1:bridge', 'cell:2:lounge'].map((n) => { const room = roomOf(r, n); return !!room?.visible && room.children.some((m: Any) => m.visible); });
  const world = (r: Any, at: Any): Any => r.toWorld(at.add(model), V(0, 0, 0));
  ok(views(sat).join() === 'false,false', 'with nobody aboard no room of a ship is drawn');
  sat.seenFrom(world(sat, V(0, 20, -60)));
  ok(views(sat).join() === 'false,false', 'whatever looks');
  sat.reveal(true);
  ok(views(sat).join() === 'true,true', 'somebody aboard, all of them are');
  const from = (r: Any, at: Any): string => { r.seenFrom(at && world(r, at)); return views(r).join(); };
  ok(from(sat, null) === 'true,true', "from the pilot's own eyes, and a walker's, they stay");
  ok(from(sat, V(1, 1.5, 2)) === 'true,true' && from(sat, V(1, 6.5, 1)) === 'true,true', 'and from a view that follows somebody about the cabin, in whichever room it is');
  ok(from(sat, V(0, 20, -60)) === 'true,false', 'from behind the ship the lounge, which stands out of its top, is not drawn, and the bridge is still lit behind its windows');
  ok(from(sat, V(0, 21, -62)) === 'true,false' && from(sat, null) === 'true,true' && from(sat, V(0, 20, -60)) === 'true,false', 'and so on as the view goes in and out');
  sat.reveal(false);
  ok(views(sat).join() === 'false,false', 'left, nothing is');
  sat.seenFrom(null);
  ok(views(sat).join() === 'false,false', 'and no view brings it back');
  sat.reveal(true);
  ok(views(sat).join() === 'true,true' && from(sat, V(0, 20, -60)) === 'true,false', 'boarded again, the next look from outside is asked afresh');
  stood.reveal(true);
  plainShip.reveal(true);
  ok(from(stood, V(0, 20, -60)) === 'true,false' && from(plainShip, V(0, 20, -60)) === 'true,false', 'it is asked of the ship itself, whichever it is');
  // What stands half out of the skin: the bridge's floor runs to the shell's own side, and a lamp shines in it.
  {
    const wide = await quietly(() => spawn('wide', [seat], 'wide'));
    const deck = roomOf(wide, 'cell:1:bridge').children[0];
    const whole = deck.geometry;
    const reach = (): number => { const g = deck.geometry; const ix = g.getIndex(); const p = g.getAttribute('position'); let most = 0; for (let i = 0; i < ix.count; i++) most = Math.max(most, Math.abs(p.getX(ix.getX(i)))); return most; };
    wide.reveal(true);
    wide.lights.push({ pos: V(0, 2, 0), color: 0xffffff, intensity: 5, distance: 6 });
    const before = [reach(), wide.roomLights(V(0, 0, 0), 3).length];
    from(wide, V(0, 20, -60));
    const after = [reach(), wide.roomLights(V(0, 0, 0), 3).length];
    ok(before[0] === 14 && after[0] < 11 && after[0] > 10.5 && deck.geometry !== whole && deck.geometry.getAttribute('uv').count === deck.geometry.getAttribute('position').count, `a floor that runs out through the ship's side is seen from outside as far as the side (${before[0]} m of it, ${after[0].toFixed(2)} drawn)`);
    ok(before[1] === 1 && after[1] === 0, 'and the lamps of the rooms light nothing for that view: they would shine on the skin from within');
    from(wide, null);
    ok(deck.geometry === whole && wide.roomLights(V(0, 0, 0), 3).length === 1, 'from within it is whole and lit again');
  }
  // Another player's ship: its rooms hang under a stand-in hull, which knows which ship it is by its spec alone.
  {
    const picture = await garage.visualParts({ id: 'yt1300', label: 'yt1300', kind: 'ship', inferred: false, source: 'ship', file: 'decked', cells, furniture: [seat], cockpit: null, interior: null }, {});
    const host: Any = { group: new THREE.Group(), spec: { id: 'yt1300', label: 'theirs' }, cockpit: null, eyeSource: '', occupied: false, setGlassClear() {} };
    const copy = garage.visualRooms(picture.holder);
    host.group.add(copy);
    await cutRooms(copy, picture.holder.children[0]);
    const theirs = ShipInterior.fromHull(host, 9.8, { cells, portals: [] });
    copy.visible = true;
    theirs.reveal(true);
    const shown = (): string => { const got: boolean[] = []; host.group.traverse((o: Any) => { if (/^cell:[12]:/.test(o.userData.name ?? '')) got.push(o.visible && o.children.some((m: Any) => m.visible)); }); return got.join(); };
    theirs.seenFrom(null);
    const within = shown();
    theirs.seenFrom(V(0, 40, -60));
    ok(within === 'true,true' && shown() === 'true,false' && theirs.pilotSeat !== null, "aboard another player's ship it is the same, and the chair is there");
  }
  const far = turned.hatches[0].getCenter(new THREE.Vector3());
  ok(Math.abs(far.x + mid.x) < 1e-3 && Math.abs(far.z + mid.z) < 1e-3, 'in a hull the game turns half round, the hatch is where the turned rooms are');
}

// ---- E and its words -------------------------------------------------------------------------------------------------------
{
  const main = text('src/main.ts');
  const press = main.slice(main.indexOf('const side = this.crossSideOf(room);\n      if (side?.kind'), main.indexOf('this.messages.note(this.wayOutNote());\n      return true;'));
  const order = ['at the controls of the', 'void this.crossTo(room, across);', 'if (room.atHatch?.(p.pos)) {\n        this.leaveShip(false);\n        return true;'].map((s) => press.indexOf(s));
  ok(order.every((n, i) => n > 0 && (!i || n > order[i - 1])), 'E in a ship\'s rooms: the controls, then the way across to a clamped ship, then the hatch, and then only the words');
  ok(main.includes('s.atHatch = room.atHatch?.(p.pos) ?? false;') && main.includes("S8.atHatch ? `<b>E</b> leave by the escape hatch`"), 'the bar and the long line are told of it');
  ok(main.includes("return this.player.aboard?.hatches?.length ? `an escape hatch or ${menu} is the way out` : `${menu} has the way out`;"), 'and what is said on going aboard names it where there is one');
  const jump = main.slice(main.indexOf('private pressJumpE(): void {'), main.indexOf('private jumpPrompt('));
  ok(jump.length > 0 && !jump.includes('atHatch'), 'in the tunnel of a jump it does nothing: there is no outside');
  ok(/player\.aboard\?\.seenFrom\?\.\(this\.cam\.firstPerson \? null : this\.cam\.camera\.position\);\n(\s*\/\/[^\n]*\n)*\s*this\.fillShadowMovers\(dt\);/.test(main), 'every frame, once the camera stands, the rooms somebody is in are told where the picture is taken from');
  // The body in the chair: only the player's own update does it, before anything that walks.
  const body = text('src/player/player.ts');
  const update = body.slice(body.indexOf('  update(dt: number, input: Input, cam: ThirdPersonCamera, world: World): void {'));
  const sits = ['this.eva = false;', 'if (this.piloting) this.holdAtControls(this.piloting);\n    else if (this.controlsOf) this.riseFromControls();', 'const chair = this.piloting ? this.aboard?.pilotSeat : null;', 'this.sitAtControls(dt, chair);\n      return;', 'if (this.bar.holding) {'].map((s) => update.indexOf(s));
  ok(sits.every((n, i) => n > 0 && (!i || n > sits[i - 1])), 'at the controls of a ship with the chair the body sits in it, and gets up once they are let go of, before anything of a body on its feet runs');
  const sit = body.slice(body.indexOf('  private sitAtControls('), body.indexOf('  private riseFromControls('));
  ok(/const clip = this\.seatedClip\(\);\s*const root = clip \? this\.rig\?\.rootOffset\(clip, seatOffset\) : null;[\s\S]*this\.pos\.copy\(seat\.hips\)\.sub\(seatOffset\.applyAxisAngle\(UP_AXIS, seat\.heading\)\);/.test(sit), "its hips on the chair's point in the fighter pilot's own pose, as a rider's are on a vehicle's");
}

// ---- a pack that has them -----------------------------------------------------------------------------------------------------
{
  const file = join(process.env.SWG3JS_PACKS ?? join(REPO, 'assets-private'), 'ships', 'manifest.json');
  const m: Any = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  const with_ = (m?.ships ?? []).filter((s: Any) => (s.furniture ?? []).some((f: Any) => f.template === HATCH_TEMPLATE));
  if (!with_.length) console.log('skip the ships pack: none here, or converted before the hatches');
  else {
    ok(shipsWithoutHatches(m.ships, ships).length === 0, `every ship of the pack that ought to have a hatch has it (${with_.length})`);
    const wrong = with_.filter((s: Any) => {
      const rooms = new Map((m.models.find((x: Any) => x.id === s.model)?.cells ?? []).map((c: Any) => [c.index, c.name]));
      return s.furniture.filter((f: Any) => f.template === HATCH_TEMPLATE).map((f: Any) => rooms.get(f.cell)).join() !== hatchNodes(s.id, ships).map((n) => n.cell).join();
    });
    ok(!wrong.length, `each in the room the reference names (${wrong.map((s: Any) => s.id).join(', ') || 'all'})`);
  }
  const seated = (m?.ships ?? []).filter((s: Any) => (s.furniture ?? []).some(isPilotChair));
  if (!seated.length) console.log('skip the chairs of the ships pack: none here, or converted before them');
  else ok(shipsWithoutChairs(m.ships, chairs).length === 0 && seated.every((s: Any) => s.furniture.filter(isPilotChair).length === 1), `every ship of the pack that ought to have a pilot's chair has one (${seated.length})`);
}
console.log(`\n${checks} checks passed`);
