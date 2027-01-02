// Whether a place in a room's box is in the room (`src/world/roomFaces.ts`), and who asks it (`LayoutStreamer.cellAt`, `buildingAt`, `indoorsAt`).
//   1. a made-up bunker: on its floor, jumping, hanging and on its stairs one is in it; on the hillside over and beside it, inside its box, one is not;
//      a lamp with no top, a pit with no bottom, a courtyard with no ceiling, a floor drawn from both sides and a room with no face of its own;
//   2. the streamer over two such buildings, one far from its own origin: who is put down there, what is known to be in the building, and nothing made;
//   3. the real packs, where they are converted: Echo Base's hangar and the ice round it, and the floors of every room of a few buildings.
//
// Run: node --expose-gc tools/swg/tests/roomFaces.test.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { boxGeo, loadedOf, makeStreamer, THREE, type Def, type SnapshotObject } from './streamHarness.ts';
import { HEAD_ROOM, insideRoom, type RoomModel } from '../../../src/world/roomFaces.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

type V = [number, number, number];
/** Level faces as one piece, each x0, x1, z0, z1, the height at x0 and at x1, and which way it is turned (1 up, -1 down). */
function level(cell: number, list: number[][], side: THREE.Side = THREE.FrontSide): RoomModel['primitives'][number] {
  const at: number[] = [];
  for (const [x0, x1, z0, z1, y0, y1, up] of list) {
    const q: V[] = [[x0, y0, z0], [x0, y0, z1], [x1, y1, z1], [x1, y1, z0]];
    for (const k of up > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) at.push(...q[k]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3));
  return { geometry, material: new THREE.MeshBasicMaterial({ side }), cell };
}

// ------------------------------------------------------------------------------------------------ 1. a bunker in a hill
{
  // Room 1: a hall from -10 to 0, its floor at 0 and its ceiling at 5, a stair up to a landing at 3 and a lamp hung at 4 with a bottom alone. Room 2: a pit
  // behind it with a ceiling and no bottom. Room 3: a court with no ceiling. Room 4: no face at all. Room 5: a floor drawn from both sides, nothing over it.
  const bunker: RoomModel = {
    primitives: [
      level(1, [[-10, 0, 0, 10, 0, 0, 1], [-10, 0, 0, 10, 5, 5, -1], [-9, -5, 1, 3, 0, 3, 1], [-5, -3, 1, 3, 3, 3, 1], [-9, -5, 1, 3, 0, 3, -1], [-2, -1, 7, 8, 4, 4, -1]]),
      level(2, [[0, 6, 0, 10, 5, 5, -1]]),
      level(3, [[6, 12, 0, 10, 0, 0, 1]]),
      level(5, [[20, 26, 0, 10, 0, 0, 1]], THREE.DoubleSide),
    ],
  };
  const p = new THREE.Vector3();
  const at = (cell: number, x: number, y: number, z: number): boolean => insideRoom(bunker, cell, p.set(x, y, z));
  ok(at(1, -2, 0, 5) && at(1, -2, 0.1, 5) && at(1, -2, -0.3, 5) && at(1, -2, 1.3, 5) && at(1, -8, 3.1, 8), "on the hall's floor, a hand's breadth under it, in a jump and hanging under its ceiling, one is in the hall");
  ok(at(1, -7, 1.5, 2) && at(1, -4, 3, 2) && at(1, -4, 0.1, 2), 'on its stair, on the landing and under the stair too');
  ok(at(1, -1.5, 4.2, 7.5) && at(1, -1.5, 2, 7.5), 'over a lamp that has no top, and under it');
  ok(!at(1, -2, 5.3, 5) && !at(1, -2, 9, 5) && !at(1, 0.5, 0.1, 5) && !at(1, -10.4, 0.1, 5), 'on the hill over its ceiling, and on the ground beside its wall, one is not');
  const body = (cell: number, x: number, y: number, z: number): boolean => insideRoom(bunker, cell, p.set(x, y, z), HEAD_ROOM);
  ok(at(1, -2, 4.6, 5) && !body(1, -2, 4.6, 5) && body(1, -2, 3.1, 5) && body(1, -4, 3, 2) && body(1, -4, 0.1, 2) && !body(2, 3, 4.5, 5) && body(3, 9, 7, 5), 'where the hill runs just under its ceiling a lamp is in the hall and a body put down is not; on a floor one is, however low what hangs over it');
  ok(at(2, 3, 1, 5) && at(2, 3, -40, 5) && !at(2, 3, 5.2, 5), 'in a pit with no bottom one is in the room, and on the hill over it not');
  ok(at(3, 9, 0, 5) && at(3, 9, 12, 5) && !at(3, 9, -2, 5), 'in a court with no ceiling one is in it however high, and not in the cellar under it');
  ok(at(4, 9, 0, 5) && at(5, 23, 2, 5), 'a room with no face of its own is taken by its box, and a floor drawn from both sides holds like any');
  ok(!insideRoom({ primitives: [level(1, [[0, 5, 0, 5, 0, 0, 1]]), { ...level(1, [[5, 9, 0, 5, 0, 0, 1]]), material: Object.assign(new THREE.MeshBasicMaterial(), { transparent: true }) }] }, 1, p.set(7, 0, 2)), 'glass holds nobody');
  // Against a count that looks at every face: a room of a few thousand, at places all over and round it.
  let seed = 5;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const list = Array.from({ length: 1500 }, () => {
    const x = rnd() * 60;
    const z = rnd() * 40;
    const w = rnd() < 0.05 ? 25 : 1 + rnd() * 3;
    return [x, x + w, z, z + w, rnd() * 20, rnd() * 20, rnd() < 0.5 ? 1 : -1];
  });
  const many: RoomModel = { primitives: [level(1, list)] };
  let wrong = 0;
  let inside = 0;
  for (let i = 0; i < 4000; i++) {
    p.set(rnd() * 90 - 5, rnd() * 24 - 2, rnd() * 72 - 5);
    let under = -Infinity;
    let over = Infinity;
    let so = false;
    // (Two faces within a hair of one another are one to the columns: such a place is asked of neither.)
    let hair = false;
    const way = [0, 0];
    for (const [x0, x1, z0, z1, y0, y1, up] of list) {
      if (p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1) continue;
      const y = y0 + ((y1 - y0) * (p.x - x0)) / (x1 - x0);
      hair ||= Math.abs(y - under) < 3e-3 || Math.abs(y - over) < 3e-3 || Math.abs(Math.abs(y - p.y) - 0.6) < 1e-4;
      if (up > 0 && Math.abs(y - p.y) < 0.6) so = true;
      if (y <= p.y && y > under) [under, way[0]] = [y, up];
      if (y > p.y && y < over) [over, way[1]] = [y, up];
    }
    so ||= way[0] > 0 || way[1] < 0;
    if (hair) continue;
    if (so) inside++;
    if (insideRoom(many, 1, p) !== so) wrong++;
  }
  ok(wrong === 0 && inside > 1000 && inside < 3600, `its columns answer as every face asked one by one does, at 4,000 places in and round a room of 3,000 (${inside} of them in it)`);
}

// ------------------------------------------------------------------------------------------------ 2. the streamer
{
  // A hall 20 m across whose ceiling stands at 4 under a hill, its box reaching 3 m past its wall toward +x; and its store room 300 m from the building's own origin.
  const BUNKER: Def & { cells: unknown[]; portals: unknown[] } = {
    id: 'bunker',
    file: 'bunker.glb',
    bounds: { min: [-10, -1, -10], max: [310, 9, 10] },
    triangles: 24,
    cells: [
      { index: 0, name: 'r0', bounds: { min: [-10, -1, -10], max: [310, 9, 10] }, portals: [{ geometry: 0, target: 1, passable: true }] },
      { index: 1, name: 'hall', bounds: { min: [-9, 0, -9], max: [12, 8, 9] }, portals: [{ geometry: 0, target: 0, passable: true }] },
      { index: 2, name: 'store', bounds: { min: [290, 0, -9], max: [308, 8, 9] } },
    ],
    portals: [{ v: [[-1, 0, 10], [1, 0, 10], [1, 2, 10], [-1, 2, 10]], i: [0, 1, 2, 0, 2, 3] }],
  };
  const hall = [level(1, [[-9, 9, -9, 9, 0, 0, 1], [-9, 9, -9, 9, 4, 4, -1]]), level(2, [[290, 308, -9, 9, 0, 0, 1], [290, 308, -9, 9, 4, 4, -1]])];
  const where: SnapshotObject = { template: 'object/building/bunker', model: 'bunker', x: -50, y: 2, z: 30, q: [1, 0, 0, 0], radius: 160 };
  const h = await makeStreamer([where], { defs: [BUNKER], models: { bunker: loadedOf(BUNKER, [{ geometry: boxGeo(20, 8, 20, 0), cell: 0 }, ...hall], [new THREE.Box3(new THREE.Vector3(-9, 0, -9), new THREE.Vector3(12, 8, 9)), new THREE.Box3(new THREE.Vector3(290, 0, -9), new THREE.Vector3(308, 8, 9))]) } });
  await h.settle({ x: 50, z: 30 });
  const [b] = [...h.stream.buildings];
  const at = new THREE.Vector3();
  const room = (x: number, y: number, z: number, within = false): number => h.stream.buildingAt(at.set(50 + x, 2 + y, 30 + z), within)?.cell ?? 0;
  ok(!!b && room(0, 0.1, 0) === 1 && room(0, 2.5, 0) === 1 && h.stream.indoorsAt(at.set(50, 2.1, 30)), 'whoever is put down on the floor of a room is in it');
  ok(room(0, 4.6, 0) === 0 && room(11, 1, 0) === 0 && !h.stream.indoorsAt(at.set(61, 3, 30)), "on the hill over its ceiling or beside its wall, in the room's box, nobody is");
  ok(room(0, 3.5, 0) === 1 && h.stream.bodyIn(at.set(50, 5.5, 30)) === null && h.stream.bodyIn(at.set(50, 2.1, 30))?.cell === 1, 'nor a body put down with its head through the ceiling');
  ok(room(11, 1, 0, true) === 1 && h.stream.cellAt(b, at.set(61, 3, 30), true) === 1 && h.stream.cellAt(b, at.set(61, 3, 30)) === 0, 'what is known to be in the building is in the room whose box holds it all the same');
  // (The streamed building's own reach: its radius is 160 and its store stands 300 m out.)
  ok(b.roomReach > 300 && room(300, 0.1, 0) === 2 && h.stream.trackCell({ building: b, cell: 2 }, at.set(345, 2.1, 30), new THREE.Vector3(345.1, 2.1, 30))?.cell === 2, "a room farther from its building's origin than the building is wide is found in the building as it streams in");
  await h.stream.place({ model: 'bunker', template: 'put-down', x: 50, y: 2, z: 130, q: new THREE.Quaternion(), radius: 160 });
  const put = [...h.stream.buildings].find((o) => o !== b);
  ok(!!put && put.roomReach === b.roomReach && h.stream.buildingAt(at.set(350, 2.1, 130))?.building === put, 'and in one put down in play');
  const probe = new THREE.Vector3(50, 2.1, 30);
  const beside = new THREE.Vector3(61, 3, 30);
  let n = 0;
  const ask = (): void => {
    for (let i = 0; i < 20000; i++) n += (h.stream.indoorsAt(probe) ? 1 : 0) + (h.stream.indoorsAt(beside) ? 1 : 0);
  };
  for (let i = 0; i < 5; i++) ask();
  let least = Infinity;
  if (globalThis.gc)
    for (let i = 0; i < 6; i++) {
      globalThis.gc();
      const was = process.memoryUsage().heapUsed;
      ask();
      least = Math.min(least, (process.memoryUsage().heapUsed - was) / 40000);
    }
  ok(n > 0 && (!globalThis.gc || least < 0.5), globalThis.gc ? `and the asking makes nothing (${least.toFixed(3)} bytes an ask)` : 'the asking is not weighed without --expose-gc');
  h.stream.dispose();
  const world = readFileSync(new URL('../../../src/world/world.ts', import.meta.url), 'utf8');
  ok(/buildingWithRoom\(p, room\) : null\) \?\? this\.layoutStream\?\.buildingAt\(p, true\) \?\? null,/.test(world) && /cellAt: \(p\) => this\.layoutStream\?\.buildingAt\(p, true\) \?\? this\.cellState,/.test(world) && /cellAt: \(b, x, y, z\) => this\.layoutStream\?\.cellAt\(b, tmpV\.set\(x, y, z\), true\) \?\? 0,/.test(world), 'the people and the furniture the data stands indoors are asked for as known to be in the building');
  ok(/const state = \(room > 0 \? this\.layoutStream\.buildingWithRoom\(pos, room\) : null\) \?\? this\.layoutStream\.bodyIn\(pos\);/.test(world) && /held = \{ cell: stream\.bodyIn\(mid\),/.test(world), 'a teleport and a ship first seen are not, and need some air over them');
}

// ------------------------------------------------------------------------------------------------ 3. the real packs
const root = new URL('../../../assets-private/', import.meta.url);
type Cell = { index: number; name: string; bounds: { min: V; max: V } };
/** A converted building's rooms as the game holds them: each piece with its cell, out of its own file. */
function modelOf(pack: string, id: string): (RoomModel & { def: { cells: Cell[] } }) | null {
  const manifest = new URL(`${pack}/manifest.json`, root);
  if (!existsSync(manifest)) return null;
  const def = Object.values((JSON.parse(readFileSync(manifest, 'utf8')) as { categories: Record<string, { id: string; file: string; cells: Cell[] }[]> }).categories).flat().find((d) => d.id === id);
  const file = def && new URL(`${pack}/${def.file}`, root);
  if (!def || !file || !existsSync(file)) return null;
  const b = readFileSync(file);
  const n = b.readUInt32LE(12);
  const g = JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
  const bin = b.subarray(28 + n);
  const wide: Record<number, number> = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 };
  const read = (k: number, size: number): number[] => {
    const a = g.accessors[k];
    const v = g.bufferViews[a.bufferView];
    const w = wide[a.componentType];
    const off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const step = v.byteStride ?? w * size;
    const out: number[] = [];
    for (let i = 0; i < a.count; i++)
      for (let c = 0; c < size; c++) {
        const q = off + i * step + c * w;
        out.push(a.componentType === 5126 ? bin.readFloatLE(q) : w === 4 ? bin.readUInt32LE(q) : w === 2 ? bin.readUInt16LE(q) : bin[q]);
      }
    return out;
  };
  const primitives: RoomModel['primitives'][number][] = [];
  for (const node of g.nodes) {
    const m = /^cell:(\d+)/.exec(node.name ?? '');
    if (!m || node.mesh === undefined) continue;
    for (const p of g.meshes[node.mesh].primitives) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(read(p.attributes.POSITION, 3)), 3));
      if (p.indices !== undefined) geometry.setIndex(read(p.indices, 1));
      const own = g.materials[p.material];
      const material = new THREE.MeshBasicMaterial({ side: own?.doubleSided ? THREE.DoubleSide : THREE.FrontSide });
      material.transparent = own?.alphaMode === 'BLEND';
      if (own?.extras?.invisible || /invisible/i.test(own?.name ?? '')) material.userData.invisible = true;
      primitives.push({ geometry, material, cell: Number(m[1]) });
    }
  }
  return { primitives, def };
}
const p = new THREE.Vector3();
{
  const base = modelOf('adventure2', 'echo_base_pob');
  if (!base) console.log("skip Echo Base's hangar: adventure2 is not converted");
  else {
    // In the base's own frame: the floor one arrives on, in the air under the ceiling, and the ice beside and over the hangar, where its box still reaches.
    const hangar = base.def.cells.find((c) => c.name === 'r15')!;
    const held = (x: number, y: number, z: number): boolean => [x, y, z].every((v, k) => v > hangar.bounds.min[k] - 0.5 && v < hangar.bounds.max[k] + 0.5);
    const inside = (x: number, y: number, z: number): boolean => held(x, y, z) && insideRoom(base, hangar.index, p.set(x, y, z));
    ok(inside(219, 73.5, 526) && inside(219, 80, 526) && inside(240.8, 73.4, 546) && inside(199, 74, 592), "the floor of Echo Base's hangar, the air over it and its opening are in the hangar");
    ok(held(228.2, 83, 617.9) && !inside(228.2, 83, 617.9) && held(290, 105, 480) && !inside(290, 110.5, 478), 'the ice beside its opening and over it, where a teleport fell through the ground, are not');
  }
}
for (const [pack, id, name] of [['tatooine', 'thm_tato_cantina', "Mos Eisley's cantina"], ['naboo', 'mun_nboo_capitol_s01', "Naboo's city hall"], ['lok', 'thm_all_cave_s03', 'a cave of Lok'], ['tatooine', 'mun_tato_starport_s01_u01', "Mos Eisley's starport"]] as const) {
  const m = modelOf(pack, id);
  const floors = new URL(`${pack}/floors.json`, root);
  if (!m || !existsSync(floors)) {
    console.log(`skip ${name}: ${pack} is not converted or has no ${id}`);
    continue;
  }
  const file = JSON.parse(readFileSync(floors, 'utf8')) as { models: Record<string, Record<string, { v: number[]; t: number[] }>> };
  const own = file.models[id] as unknown as Record<string, { floor?: { v: number[]; t: number[] }; v?: number[]; t?: number[] }>;
  let all = 0;
  let lost = 0;
  for (const [cell, row] of Object.entries(own)) {
    const f = (row.floor ?? row) as { v: number[]; t: number[] };
    // (The first is the floor outside.)
    if (!f?.t || cell === '0') continue;
    for (let i = 0; i + 9 < f.t.length; i += 10) {
      const c = [0, 1, 2].map((k) => (f.v[f.t[i] * 3 + k] + f.v[f.t[i + 1] * 3 + k] + f.v[f.t[i + 2] * 3 + k]) / 3);
      all++;
      if (!insideRoom(m, Number(cell), p.set(c[0], c[1] + 0.1, c[2]))) lost++;
    }
  }
  ok(all > 50 && lost <= 1 + all * 0.002, `${name}: on ${all - lost} of the ${all} pieces of its rooms' walkable floors one is in that room`);
}

console.log(`\nroomFaces: ${checks} checks passed`);
