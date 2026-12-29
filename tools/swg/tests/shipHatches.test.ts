// The escape hatches of the ships with rooms: SOE's server stood them, so they are kept as names and places beside the converter
// (`tools/swg/shiphatches.mjs`, `ngeref/ship-hatches.json`), written by the ships command as pieces of the hull's furniture, hung by
// the garage in their rooms, and E beside one leaves the ship as the ship menu does.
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
import { hullFurniturePlace, nodeTransform } from '../ilf.mjs';
import { NGE_REF_DIR, SHIP_HATCHES_FILE } from '../ngeref.mjs';
import { HATCH_TEMPLATE, hatchNodes, hatchesText, readHatches, shipsWithoutHatches, writeHatches } from '../shiphatches.mjs';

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
ok(hulls.length === 9 && hulls.every((h) => ships[h].length >= 1 && ships[h].length <= 3), `nine hulls have hatches, one to three each (${hulls.map((h) => `${h} ${ships[h].length}`).join(', ')})`);
ok(!('star_destroyer' in ships) && !hatchNodes('star_destroyer', ships).length && !hatchNodes('corellian_corvette', ships).length && !hatchNodes('xwing', ships).length, 'the Star Destroyer, the corvette and a fighter have none: the ship menu is their way out');
ok(hatchNodes('yt1300_decorated_01', ships).length === 1 && !hatchNodes('yt13', ships).length && !hatchNodes('yt2400x', ships).length, "a painted variant has its hull's, and no other ship whose name begins alike does");
{
  const raw = text(`tools/swg/ngeref/${SHIP_HATCHES_FILE}`);
  ok(raw === hatchesText(ships), 'the file is what the converter writes, to the byte');
  const strings = [...JSON.stringify(ships).matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  ok(strings.every((s) => /^[a-z0-9_]+$/.test(s)) && !/script|\.tab|objvar/i.test(raw), 'names and numbers only: nothing of a script and no table by name');
  const turned = hulls.flatMap((h) => hatchNodes(h, ships)).map(({ m }) => {
    const col = (k: number) => [m[k], m[4 + k], m[8 + k]];
    const [i, j, k] = [col(0), col(1), col(2)];
    const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    return Math.max(Math.abs(dot(i, i) - 1), Math.abs(dot(j, j) - 1), Math.abs(dot(k, k) - 1), Math.abs(dot(i, j)), Math.abs(dot(j, k)), Math.abs(dot(i, k)));
  });
  ok(Math.max(...turned) < 1e-3, `every turn is a turn and nothing else (off by ${Math.max(...turned).toExponential(1)} at most)`);
}
{
  // The freighter's: against the side of the ring, its face turned back along the hull.
  const [n] = hatchNodes('yt1300', ships);
  const f = hullFurniturePlace(n.m);
  ok(n.template === HATCH_TEMPLATE && n.cell === 'hall1' && Math.abs(f.place[0] + 11.6066) < 1e-3 && Math.abs(f.place[2] - 1.0166) < 1e-3, `it goes into the pack as the client's own pieces do, mirrored across (${f.place.join(', ')})`);
  const { q } = nodeTransform(n.m);
  ok(Math.abs(Math.hypot(...q) - 1) < 1e-4 && Math.abs(q[2]) > 0.99, 'turned half round about up');
}
ok(!existsSync(join(NGE_REF_DIR, 'nothing.json')) && Object.keys(readHatches(join(NGE_REF_DIR, 'nowhere'))).length === 0, 'a converter without the file stands none and says nothing');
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
  ok(cli.includes('const nodes = [...(layout ?? []), ...hatchNodes(shipsModule.shipLabelOf(template), hatches)];\n      if (!layout && !nodes.length) return null;'), "the ships command hangs them among the client's own pieces");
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
  };
  const garage: Any = Reflect.construct(Garage, ['']);
  garage.loader = { loadAsync: async (url: string) => plainFile(files[url.replace(/^.*\//, '')]()) };
  const cells = [{ index: 1, name: 'hall', bounds: { min: [0, 0, 0], max: [1, 1, 1] } }];
  const hatch = { file: 'hatch', template: HATCH_TEMPLATE, cell: 1, place: [9.6, 0.1, 4], turn: [Math.SQRT1_2, 0, Math.SQRT1_2, 0] };
  const said = { info: console.info, warn: console.warn };
  console.info = console.warn = () => {};
  const spawn = async (id: string, furniture: Any[]): Promise<Any> => {
    const v = await garage.spawn({ id, label: id, kind: 'ship', inferred: false, source: 'ship', file: 'hull', cells, furniture, cockpit: null, interior: null }, physics, new THREE.Scene(), 30, 5, -20, 0.8, 'ship', undefined, {});
    return ShipInterior.fromHull(v, 9.8, { cells, portals: [] });
  };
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
}
console.log(`\n${checks} checks passed`);
