// The buildings stood in a row to be compared (`src/world/compareRow.ts`, `__debug.compareBuildings`): how the row is laid
// out from the models' own boxes, how the ground under it is judged, where a flat place is looked for, and what an install
// without the files gets. The game's own rules run over boxes and grounds made here; what only the game does with them
// (nothing saved, everything taken away again, the menus that never offer them) is held as text.
//
// Run: node tools/swg/tests/compareRow.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLANETS } from '../../../src/data/planets.ts';
import * as THREE from 'three';
import { COMPARE_PAIRS, COMPARE_PLACES, COMPARE_TUNE, findRow, frontDoor, hallsOf, layRow, nearestHall, padGround, rowPoint, SILL, tryRow, turnedBox, type RowGround } from '../../../src/world/compareRow.ts';
import { LOOSE_DOORWAY, PortalRenderer, widenDoorway } from '../../../src/world/portalRender.ts';
import { HOUSE_TUNE } from '../../../src/world/housePlace.ts';

let passed = 0;
function ok(cond: boolean, what: string): void {
  assert.ok(cond, what);
  passed++;
  console.log(`ok   ${what}`);
}

// The list: twelve pairs, each its own two models.
ok(COMPARE_PAIRS.length === 12 && new Set(COMPARE_PAIRS.flatMap((p) => [p.rooms, p.solid, p.name])).size === 36 && COMPARE_PAIRS.every((p) => p.rooms === `ours_${p.solid}`), 'twelve pairs, each a building with rooms under an id of ours and the solid one under the game\'s own');
ok(COMPARE_TUNE.uneven + SILL <= HOUSE_TUNE.doorStep, 'the highest sill over the lowest ground is no more than a body steps up by itself, so every door is walked into');
ok(COMPARE_PLACES.length > 0 && COMPARE_PLACES.every((p) => PLANETS.some((w) => w.id === p.world && w.name === p.name) && Math.abs(p.x) < 8192 && Math.abs(p.z) < 8192), 'every known flat place is on the map of a world there is');

// The layout.
const boxes = new Map<string, { min: number[]; max: number[] }>();
COMPARE_PAIRS.forEach((p, i) => {
  boxes.set(p.rooms, { min: [-10 - i, 0, -8], max: [12 + i, 100, 9 + i] });
  boxes.set(p.solid, { min: [-20, 0, -12], max: [20, 100, 12] });
});
const boxOf = (m: string) => boxes.get(m) ?? null;
const row = layRow(COMPARE_PAIRS, boxOf);
const front = row.pads.filter((p) => !p.solid);
const back = row.pads.filter((p) => p.solid);
ok(row.pads.length === 24 && front.length === 12 && back.length === 12, 'all twenty-four stand');
ok(front.every((p) => Math.abs(p.z1) < 1e-9) && back.every((p) => Math.abs(p.z1 - back[0].z1) < 1e-9), 'the ones with rooms have their fronts on one line and the solid ones theirs on another');
ok(Math.min(...front.map((p) => p.z0)) - back[0].z1 >= COMPARE_TUNE.alley - 1e-9, 'and there is room to stand back between the two lines');
ok(front.every((p, i) => Math.abs((p.x0 + p.x1) / 2 - (back[i].x0 + back[i].x1) / 2) < 1e-9 && back[i].model === COMPARE_PAIRS[i].solid && p.model === COMPARE_PAIRS[i].rooms), 'each solid one stands straight behind its own');
let touch = false;
for (const line of [front, back]) for (let i = 1; i < line.length; i++) if (line[i].x0 - line[i - 1].x1 < COMPARE_TUNE.gap - 1e-9) touch = true;
ok(!touch, 'and nobody stands closer to the next than the gap');
ok(new Set(row.pads.map((p) => p.key)).size === 24 && row.pads.every((p) => p.key.startsWith('compare/')), 'each is filed under a name of its own');
{
  // A quarter turn the way three turns a thing: what faced +x faces +z.
  const b = turnedBox({ min: [-1, 0, -5], max: [3, 1, 5] }, -Math.PI / 2);
  ok(Math.abs(b.z1 - 3) < 1e-9 && Math.abs(b.z0 + 1) < 1e-9 && Math.abs(b.x1 - 5) < 1e-9, 'the one whose doors are on its long side is turned to show them at the front');
}
{
  const gone = COMPARE_PAIRS[0];
  const lone = COMPARE_PAIRS[1];
  const r = layRow(COMPARE_PAIRS, (m) => (m === gone.rooms || m === lone.solid ? null : boxOf(m)));
  ok(r.pads.length === 21 && !r.pads.some((p) => p.model === gone.solid) && r.pads.some((p) => p.model === lone.rooms), 'a pair whose building with rooms is not there is left out, and one whose solid twin is not there stands alone');
  ok(layRow(COMPARE_PAIRS, () => null).pads.length === 0 && (await findRow(ground(() => 0), layRow(COMPARE_PAIRS, () => null), { x: 0, z: 0 })) === null, 'with none of the files there is no row and no place for one, and no error');
}

{
  // Two doorways at the front, one behind; and the same building turned to bring a side's door to the front.
  const way = (x: number, z: number): { v: number[][] } => ({ v: [[x - 1, 0, z], [x + 1, 0, z], [x + 1, 3, z], [x - 1, 3, z]] });
  const def = { cells: [{ portals: [{ geometry: 0 }, { geometry: 1 }, { geometry: 2 }] }], portals: [way(-9, 20), way(5, 20), way(0, -20)] };
  ok(Math.abs(frontDoor(def, null, 0)! - 5) < 1e-9 && Math.abs(frontDoor(def, [], Math.PI)!) < 1e-9, 'with no doors read the player is stood before a doorway of the front, the one nearest its middle');
  ok(frontDoor({ cells: [{ portals: [] }], portals: [] }, null, 0) === null && frontDoor(null, null, 0) === null, 'and before the middle where it has none');
  // One doorway of five metres and a half about the middle, its door two metres off it and a pillar at the middle; one at the back, and one between two rooms.
  const wide = (x0: number, x1: number, z: number): { v: number[][] } => ({ v: [[x0, 0, z], [x1, 0, z], [x1, 2.5, z], [x0, 2.5, z]] });
  const door = (x: number, z: number, cells = [0, 1]): { cells: number[]; m: number[] } => ({ cells, m: [1, 0, 0, x, 0, 1, 0, 0, 0, 0, 1, z] });
  const one = { cells: [{ portals: [{ geometry: 0, target: 1 }, { geometry: 1, target: 1 }] }], portals: [wide(-2.8, 2.8, 12), wide(-2.8, 2.8, -12)] };
  ok(frontDoor(one, [door(-2, 11.9), door(2, -11.9), door(0.5, 11, [1, 2])], 0) === -2 && Math.abs(frontDoor(one, [door(-2, 11.9), door(2, -11.9)], Math.PI)! + 2) < 1e-9, 'a doorway far wider than its door is entered by the door that hangs in it, never by its own middle nor by a door between two rooms');
  // Two doorways of eight metres and a half that meet in the middle, their two doors there and a pillar at each one's own middle.
  const two = { cells: [{ portals: [{ geometry: 0, target: 1 }, { geometry: 1, target: 1 }] }, { index: 1, bounds: { min: [-12, 0.2, 5], max: [12, 4, 18] } }], portals: [wide(0, 8.6, 18), wide(-8.6, 0, 18)] };
  ok(frontDoor(two, [door(1, 17.8), door(-1, 17.8)], 0) === -1, 'and of two alike by the left one');

  // Doors on a side turned to the front; and two alike but for a hair.
  const doors = [door(17.8, -14), door(17.8, 16), door(-17.8, 14), door(17.8, 14), door(17.8, -16)];
  ok(Math.abs(Math.abs(frontDoor(two, doors, -Math.PI / 2)!) - 14) < 1e-9, 'a building turned to show its side is entered by a door of that side');
  ok(frontDoor(two, [door(1.4999, 9.5), door(-1.5, 9.5)], 0)! < 0, 'and a hair between two alike does not choose the right one');

  // The halls lit for whoever looks in.
  const pad = { lx: 50, lz: -18, turn: 0 };
  const stand = { x: 200, z: 300, yaw: Math.PI / 2 };
  const halls = hallsOf(two, pad, stand, 7);
  ok(halls.length === 2 && halls.every((h) => h.cell === 1 && Math.abs(h.y - 7.2) < 1e-9), 'each doorway onto the street gives the hall behind it');
  const mid = rowPoint(stand, 50, -18 + 11.5, { x: 0, z: 0 });
  ok(halls.every((h) => Math.hypot(h.x - mid.x, h.z - mid.z) < 1e-9), "by a point inside the hall's own walls, wherever the row stands and however it is turned");
  const by = rowPoint(stand, 50 + 4.3, 4, { x: 0, z: 0 });
  ok(nearestHall(halls, by.x, by.z, 90) === halls[0] && nearestHall(halls, by.x + 200, by.z, 90) === null && nearestHall([], 0, 0, 90) === null, 'the nearest doorway within reach is the one lit, and none far off');
  ok(hallsOf(null, pad, stand, 0).length === 0 && hallsOf({ cells: [{ portals: [{ geometry: 0, target: 3 }] }], portals: [wide(0, 1, 1)] }, pad, stand, 0).length === 0, 'and a building with no such room gives none');
}

// A doorway cut wider than the opening, in the wall's own plane: its polygon steps back from whoever looks, so the wall stands before it.
{
  const m = new THREE.Matrix4().makeRotationY(0.6).setPosition(10, 2, -4);
  const verts = [[-8.6, 0, 18], [0, 0, 18], [0, 2.5, 18], [-8.6, 2.5, 18]].map((v) => new THREE.Vector3(...(v as [number, number, number])));
  const normal = new THREE.Vector3(0, 0, 1);
  const w = widenDoorway(verts, normal, LOOSE_DOORWAY);
  const xs = [w[0], w[3], w[6], w[9]], ys = [w[1], w[4], w[7], w[10]];
  ok(Math.abs(Math.min(...xs) + 8.6 + LOOSE_DOORWAY) < 1e-9 && Math.abs(Math.max(...xs) - LOOSE_DOORWAY) < 1e-9 && Math.abs(Math.min(...ys) + LOOSE_DOORWAY) < 1e-9 && [w[2], w[5], w[8], w[11]].every((z) => Math.abs(z - 18) < 1e-9), 'the polygon grows on every side in its own plane, so stepped back it still fills the opening from the side');
  const mesh = new THREE.Mesh();
  mesh.matrix.copy(m);
  const step = (PortalRenderer.prototype as unknown as { stepBack: (b: unknown, k: number, mesh: THREE.Mesh, cam: THREE.Vector3) => void }).stepBack;
  const plane = (z: number): number => new THREE.Vector3(-4, 1, z).applyMatrix4(mesh.matrixWorld).applyMatrix4(m.clone().invert()).z;
  const b = { model: { portals: [{ verts, normal }] }, matrix: m };
  step(b, 0, mesh, new THREE.Vector3(-4, 1.6, 30).applyMatrix4(m));
  const outside = plane(18);
  step(b, 0, mesh, new THREE.Vector3(-4, 1.6, 12).applyMatrix4(m));
  ok(Math.abs(outside - (18 - LOOSE_DOORWAY)) < 1e-6 && Math.abs(plane(18) - (18 + LOOSE_DOORWAY)) < 1e-6, 'into the hall seen from the street, into the street seen from the hall');
  const render = readFileSync(new URL('../../../src/world/portalRender.ts', import.meta.url), 'utf8');
  ok(/if \(b\.model\.def\.looseDoorways === true\) this\.stepBack\(/.test(render) && /const loose = b\.model\.def\.looseDoorways === true;/.test(render) && (render.match(/this\.stepBack\(/g) ?? []).length === 1 && !/lookOnly/.test(render), 'and no building but the ones the converter marks is drawn that way, whatever menu offers it');
}

function ground(heightAt: (x: number, z: number) => number, o: Partial<RowGround> = {}): RowGround {
  return { heightAt, waterAt: () => -Infinity, taken: () => false, onMap: () => true, ...o };
}

// The ground.
const at = { x: 100, z: -50, yaw: 0.7 };
{
  const p = row.pads[3];
  const level = padGround(ground(() => 12), at, p, COMPARE_TUNE.uneven);
  ok(level?.y === 12 && level.falls === 0, 'level ground takes a building at its own height');
  const slope = padGround(ground((x) => x * 0.005), at, p, 1);
  const q = { x: 0, z: 0 };
  const corners = [[p.x0, p.z0], [p.x1, p.z0], [p.x0, p.z1], [p.x1, p.z1]].map(([x, z]) => rowPoint(at, x, z, q).x * 0.005);
  ok(!!slope && Math.abs(slope.y - Math.max(...corners)) < 1e-9, 'on a gentle slope it stands at the highest ground under it, so no floor is buried');
  ok(padGround(ground((x) => x * 0.1), at, p, COMPARE_TUNE.uneven) === null, 'a hillside does not take it');
  const mid = rowPoint(at, (p.x0 + p.x1) / 2 + 6, (p.z0 + p.z1) / 2 - 5, { x: 0, z: 0 });
  ok(padGround(ground((x, z) => (Math.hypot(x - mid.x, z - mid.z) < 5 ? 3 : 0)), at, p, COMPARE_TUNE.uneven) === null, 'nor does a mound its corners and its middle miss');
  ok(padGround(ground(() => 0, { waterAt: () => 1 }), at, p, COMPARE_TUNE.uneven) === null && padGround(ground(() => 0, { onMap: () => false }), at, p, COMPARE_TUNE.uneven) === null, 'nor does water, nor the edge of the map');
}
ok(tryRow(ground(() => 4), row, at)?.heights.length === 24 && tryRow(ground(() => 4, { taken: () => true }), row, at) === null, 'a row stands where all its buildings can, and nowhere something already stands');

// The search: the nearest flat place, by the row's own middle.
const small = { ...COMPARE_TUNE, step: 100, reach: 3000, turns: 4 };
{
  const got = await findRow(ground(() => 0), row, { x: 5, z: 7 }, small);
  const m = rowPoint(got!, (row.x0 + row.x1) / 2, (row.z0 + row.z1) / 2, { x: 0, z: 0 });
  ok(!!got && got.away === 0 && Math.hypot(m.x - 5, m.z - 7) < 1e-6, 'on flat ground the row stands about the player');
  // Rough everywhere but a plain two kilometres off.
  const rough = (x: number, z: number) => (Math.abs(x - 2000) < 700 && Math.abs(z) < 700 ? 1 : Math.sin(x / 7) * 4 + Math.cos(z / 9) * 4);
  const plain = await findRow(ground(rough), row, { x: 0, z: 0 }, small);
  ok(!!plain && plain.heights.every((h) => h === 1) && plain.falls === 0, `and finds the one plain there is (${plain?.away} m off)`);
  ok((await findRow(ground(rough), row, { x: 0, z: 0 }, { ...small, reach: 300 })) === null, 'and says so where there is none within reach');
}

// What only the game does with it.
{
  const main = readFileSync(new URL('../../../src/main.ts', import.meta.url), 'utf8');
  const editor = readFileSync(new URL('../../../src/editor/editorEntry.ts', import.meta.url), 'utf8');
  const library = readFileSync(new URL('../library.mjs', import.meta.url), 'utf8');
  const body = main.slice(main.indexOf('private async compareBuildings('), main.indexOf('private dropCompared('));
  ok(body.length > 500 && /await this\.groundCurtain\(/.test(body) && /this\.world\.standPlacement\(/.test(body) && !/localHomes|homes\.|postPlacements|savePlace|localStorage/.test(body), 'the game stands them behind its curtain and writes nothing down');
  ok(/private leaveTracks\(why: string\): void \{[\s\S]{0,400}this\.dropCompared\(why\);/.test(main), 'and forgets them with the world they stood on');
  ok(/if \(!pad && this\.compared\) pad = nearestHall\(this\.compared\.halls, this\.player\.worldPos\.x, this\.player\.worldPos\.z, COMPARE_TUNE\.lit\);\s*this\.world\.hintRoomLight\(pad, pad\?\.cell \?\? 0\);\s*\}/.test(main), 'the nearest hall is lit through the same call a shuttle in a hangar is, and only where no shuttle asks');
  ok(/for \(const key of s\.keys\) this\.standOutOf\(key\);\s*const n = this\.world\.unplaceMany\(s\.keys\);/.test(main), 'whoever is inside one is stood outside before it is taken away');
  ok((main.match(/\(d\.cells\?\.length \?\? 0\) > 1 && !d\.lookOnly/g) ?? []).length === 2 && !/filter\(\(d\) => \(d\.cells\?\.length \?\? 0\) > 1\)/.test(main) && /if \(pack\.find\(model\)\?\.lookOnly\) return \{ error: /.test(main) && /\(d\.cells\?\.length \?\? 0\) > 1 && !d\.lookOnly/.test(editor) && /if \(!def \|\| def\.lookOnly\) continue;/.test(library), 'and no list of buildings to put down offers one of them');
}

console.log(`\n${passed} checks passed`);
