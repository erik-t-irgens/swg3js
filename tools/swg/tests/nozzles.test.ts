// Where a machine's engines are (src/vehicles/nozzles.ts), over shapes made up here, never a file of the game's: a bell with its
// point behind it or deep inside it, two points in one bell, a bell with a spike or a cone in it, a slot, a slot on the slant and one that
// follows a round hull, a flat face, a pipe closed by a plate, a wall with a gap in it, metal across part of a bell, a point on nothing or on a thin tine,
// a leak past the lip, the game's own flat "on" pieces (a disc in a ring, a band, a booster's), and a machine with nothing to go by; then
// the table on a model: one reading for every copy of a machine, no two in step, a nozzle on a wing that goes with the wing, one on a jointed
// machine that goes with its metal, the game's own point kept beside it, an "on" piece put out, and which machine burns in which colour.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { markOn } from '../../../src/vehicles/shipAssembly.ts';
import { NozzleTable, familyOf, nozzleRows, sortOf, type NozzlePiece, type NozzlePoint, type NozzleRow, type NozzleSource } from '../../../src/vehicles/nozzles.ts';
import type { Wing } from '../../../src/vehicles/wings.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, by: number) => Math.abs(a - b) <= by;
const say = (r: NozzleRow | undefined) => (r ? `${r.band ? 'band' : 'round'} ${r.a.toFixed(3)} by ${r.b.toFixed(3)} at ${r.at.map((n) => n.toFixed(2)).join(' ')}` : 'none');

/** A shape's triangles, nine numbers each, moved to a place and turned. */
function tris(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, turn: [number, number, number] = [0, 0, 0]): number[] {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1));
  const flat = (g.index ? g.toNonIndexed() : g).applyMatrix4(m).getAttribute('position');
  return Array.from(flat.array);
}
/** A bell: a pipe along the machine with its mouth at the back and a floor `deep` metres in. */
const bell = (r: number, deep: number, x: number, y: number, back: number, wide = r): number[] => [
  ...tris(new THREE.CylinderGeometry(r, wide, deep, 40, 6, true).rotateX(Math.PI / 2), x, y, back + deep / 2),
  ...tris(new THREE.CircleGeometry(r, 40), x, y, back + deep),
];
/** A slot: four walls and a floor, `a` by `b` half widths, turned about the machine's length. */
const slot = (a: number, b: number, deep: number, x: number, y: number, back: number, turn = 0): number[] => {
  const out: number[] = [];
  const plane = (w: number, h: number, px: number, py: number, pz: number, rx: number, ry: number) => out.push(...tris(new THREE.PlaneGeometry(w, h, 12, 4), px, py, pz, [rx, ry, 0]));
  plane(2 * a, deep, 0, b, deep / 2, Math.PI / 2, 0);
  plane(2 * a, deep, 0, -b, deep / 2, Math.PI / 2, 0);
  plane(deep, 2 * b, a, 0, deep / 2, 0, Math.PI / 2);
  plane(deep, 2 * b, -a, 0, deep / 2, 0, Math.PI / 2);
  plane(2 * a, 2 * b, 0, 0, deep, 0, 0);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return tris(g, x, y, back, [0, 0, turn]);
};
/** A hull ahead of the engines, so the machine has a length: 4 wide, 2 high, 10 long, its back at z -5. */
const hull = tris(new THREE.BoxGeometry(4, 2, 10));
const box = { min: [-3, -1, -7], max: [3, 1, 5] };
const point = (at: number[], more: Partial<NozzlePoint> = {}): NozzlePoint => ({ tier: 0, at, z: [0, 0, -1], booster: false, part: false, by: 0, ...more });
const machine = (skin: number[], points: NozzlePoint[], pieces: NozzlePiece[] = [], sort: NozzleSource['sort'] = 'ship'): NozzleSource => ({ skin, points, pieces, box, sort });

// --- 1: bells ----------------------------------------------------------------------------------------------------------
{
  const two = [...hull, ...bell(0.4, 1, 1.5, 0, -6), ...bell(0.4, 1, -1.5, 0, -6)];
  for (const [what, z] of [['at its lip', -6], ['deep inside it', -5.3], ['a quarter of a metre behind it', -6.25]] as const) {
    const r = nozzleRows(machine(two, [point([1.5, 0, z]), point([-1.5, 0, z])]));
    ok(r.length === 2 && r.every((n) => !n.band && near(n.a, 0.4, 0.02) && near(n.b, n.a, 1e-9) && n.at[2] > -6.05 && n.at[2] < -5.5), `a bell with its point ${what}: a round nozzle as wide as the bell, a little inside the lip (${say(r[0])})`);
    ok(r.every((n) => near(n.dir[2], -1, 1e-6)) && near(r[0].at[0], -r[1].at[0], 1e-3), 'and it blows straight back, the twin alike on the other side');
  }
  const one = nozzleRows(machine([...hull, ...bell(0.5, 1, 0, 0, -6)], [point([0.12, 0, -6]), point([-0.12, 0.05, -6])]));
  ok(one.length === 1 && near(one[0].a, 0.5, 0.03) && near(one[0].at[0], 0, 0.03), `two points in one bell are one nozzle, in its middle (${say(one[0])})`);
  const spike = nozzleRows(machine([...hull, ...bell(0.5, 1, 0, 0, -6), ...tris(new THREE.ConeGeometry(0.2, 0.9, 24).rotateX(-Math.PI / 2), 0, 0, -5.55)], [point([0, 0, -5.8])]));
  ok(spike.length === 1 && near(spike[0].a, 0.5, 0.05), `a spike standing in the bell is not taken for its wall (${say(spike[0])})`);
  ok(spike[0].spike[0] === 0, 'nor is one that is only a point where the light lies counted as a cone in it');
  // A cone that stands well out of its bell, and one that runs on as a rod.
  const coned = nozzleRows(machine([...hull, ...bell(0.5, 1, 0, 0, -6), ...tris(new THREE.ConeGeometry(0.4, 2, 40).rotateX(-Math.PI / 2), 0, 0, -6.2)], [point([0, 0, -5.9])]))[0];
  const left = (coned?.at[2] ?? 0) + 7.2;
  ok(!!coned && near(coned.a, 0.5, 0.03) && near(coned.spike[0], left * 0.2, 0.03) && near(coned.spike[1], left, 0.16) && near(coned.spike[2], left, 0.16), `a cone standing out of a bell is known: ${coned?.spike.map((n) => n.toFixed(2)).join(' ')} for ${(left * 0.2).toFixed(2)} at the light and ${left.toFixed(2)} long`);
  const rod = [...tris(new THREE.CylinderGeometry(0.35, 0.1, 1, 40, 1, true).rotateX(Math.PI / 2), 0, 0, -6), ...tris(new THREE.CylinderGeometry(0.1, 0.1, 3, 40).rotateX(Math.PI / 2), 0, 0, -8)];
  const tailed = nozzleRows(machine([...hull, ...bell(0.5, 1, 0, 0, -6), ...rod], [point([0, 0, -5.8])]))[0];
  const thins = tailed && tailed.spike[0] / tailed.spike[1];
  ok(!!tailed && tailed.spike[0] > 0.25 && near(tailed.spike[2], tailed.at[2] + 9.5, 0.1) && thins > 0.2 && tailed.spike[1] < 1.4, `one that runs on as a rod is a cone inside the metal, with the rod's own end known (${tailed?.spike.map((n) => n.toFixed(2)).join(' ')})`);
  // The bell stands in a ring twice as wide, with a gap in the bell's own wall near the lip.
  const leaky = [...hull, ...bell(0.4, 1, 0, 0, -6), ...tris(new THREE.CylinderGeometry(1.1, 1.1, 0.8, 40, 1, true, 0.6, Math.PI * 2 - 1.2).rotateX(Math.PI / 2), 0, 0, -6.2)];
  const kept = nozzleRows(machine(leaky, [point([0, 0, -5.8])]));
  ok(kept.length === 1 && near(kept[0].a, 0.4, 0.03) && kept[0].at[2] > -6.05, `a wider ring round the lip, open on one side, does not draw the nozzle out into it (${say(kept[0])})`);
}

// --- 2: bands ----------------------------------------------------------------------------------------------------------
{
  const flat = nozzleRows(machine([...hull, ...slot(1, 0.25, 0.8, 0, 0, -6)], [point([0, 0, -5.9])]));
  ok(flat.length === 1 && flat[0].band && near(flat[0].a, 1, 0.08) && near(flat[0].b, 0.25, 0.03) && Math.abs(flat[0].up[1]) > 0.99, `a slot is one long band, its short way up (${say(flat[0])})`);
  const turn = 0.5;
  const slant = nozzleRows(machine([...hull, ...slot(0.9, 0.2, 0.8, 0, 0, -6, turn)], [point([0, 0, -5.9])]));
  ok(slant.length === 1 && slant[0].band && near(slant[0].a, 0.9, 0.1) && near(Math.abs(slant[0].up[0]), Math.sin(turn), 0.05) && near(slant[0].up[1], Math.cos(turn), 0.05), `a slot on the slant is a band on the slant (up ${slant[0]?.up.map((n) => n.toFixed(2)).join(' ')})`);
  // A strip that follows a round hull: its ends lie ahead of its middle.
  const g = new THREE.PlaneGeometry(6, 0.5, 40, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, -6 + (p.getX(i) / 3) ** 2 * 0.8);
  const bowed = nozzleRows(machine(hull, [], [{ tris: tris(g), booster: false, by: 0 }]));
  ok(bowed.length === 1 && bowed[0].band && near(bowed[0].a, 3, 0.1) && near(bowed[0].b, 0.25, 0.02) && near(bowed[0].bow, 0.8, 0.12), `a strip round a hull is one band that bows with it (${say(bowed[0])}, bow ${bowed[0]?.bow.toFixed(2)})`);
}

// --- 3: the game's own "on" pieces -------------------------------------------------------------------------------------------
{
  const disc: NozzlePiece = { tris: tris(new THREE.CircleGeometry(0.35, 32), 1, 0, -5.8, [0, Math.PI, 0]), booster: false, by: 4 };
  const boost: NozzlePiece = { tris: tris(new THREE.CircleGeometry(0.15, 24), 0, 0.6, -5.4, [0, Math.PI, 0]), booster: true, by: 5 };
  const skin = [...hull, ...bell(0.4, 1, 1, 0, -6)];
  const r = nozzleRows(machine(skin, [point([0.9, 0, -5.9])], [disc, boost]));
  const on = r.find((n) => !n.booster);
  const b = r.find((n) => n.booster);
  ok(r.length === 2 && !!on && near(on.a, 0.35, 0.02) && on.by === 4, `an "on" piece is the nozzle's own outline and comes before any point (${say(on)})`);
  ok(!!b && near(b.a, 0.15, 0.01) && b.by === 5, `a booster's piece is a booster's row, lit on boost alone (${say(b)})`);
  const apart: NozzlePiece = { tris: [...tris(new THREE.CircleGeometry(0.3, 24), 1.5, 0, -6, [0, Math.PI, 0]), ...tris(new THREE.CircleGeometry(0.3, 24), -1.5, 0, -6, [0, Math.PI, 0])], booster: false, by: 0 };
  ok(nozzleRows(machine(hull, [], [apart])).length === 2, 'one piece with two discs in it is two nozzles');
  // A great ship's helpers: far smaller than its engines, they burn on boost alone; one that is merely smaller is an engine like the rest.
  const engines = (r: number): NozzlePiece => ({ tris: [...tris(new THREE.CircleGeometry(0.9, 32), 1, 0, -6, [0, Math.PI, 0]), ...tris(new THREE.CircleGeometry(r, 24), -1, 0, -6, [0, Math.PI, 0])], booster: false, by: 0 });
  const [helped, plain] = [0.15, 0.24].map((r) => nozzleRows(machine(hull, [], [engines(r)])));
  ok(helped.length === 2 && helped.find((n) => n.a > 0.5)!.booster === false && helped.find((n) => n.a < 0.5)!.booster, 'an engine a sixth as wide as its neighbour is lit on boost alone');
  ok(plain.length === 2 && plain.every((n) => !n.booster), 'and one a quarter as wide is not');
}

// --- 4: faces, strays and nothing --------------------------------------------------------------------------------------------
{
  const plate = [...hull, ...tris(new THREE.CircleGeometry(0.3, 32), 1, 0, -5.4, [0, Math.PI, 0])];
  const face = nozzleRows(machine(plate, [point([1, 0, -5.45])]));
  ok(face.length === 1 && !face[0].band && near(face[0].a, 0.3, 0.03), `a point on a flat round face: the face is the nozzle (${say(face[0])})`);
  const stray = nozzleRows(machine([...hull, ...bell(0.4, 1, 0, 0, -6)], [point([0, 0, -5.9]), point([0, 4, 2])]));
  ok(stray.length === 1, 'a point in the air over the hull gives nothing while another stands in a bell');
  ok(nozzleRows(machine(hull, [])).length === 0, 'a ship with neither piece nor point has no engine');
  ok(nozzleRows(machine(hull, [], [], 'none')).length === 0 && nozzleRows(machine(hull, [], [], 'speeder')).length === 2, 'nor has a walker; a speeder has two at the rear of its box');
  const b = nozzleRows(machine([...hull, ...bell(0.4, 1, 0, 0, -6), ...bell(0.2, 1, 1.4, 0, -6)], [point([0, 0, -5.9]), point([1.4, 0, -5.9], { booster: true, part: true })]));
  ok(b.length === 2 && b.filter((n) => n.booster).length === 1 && near(b.find((n) => n.booster)!.a, 0.2, 0.02), "a booster part's point gives the booster its own row and leaves the engine's alone");
}

{
  // A pipe closed by a plate a hand's breadth in, its point behind the plate: the plate is what is lit, and no light stands on its far side.
  const shutPipe = [...hull, ...tris(new THREE.CylinderGeometry(0.3, 0.3, 1.4, 40, 4, true).rotateX(Math.PI / 2), 1, 0, -5.3), ...tris(new THREE.CircleGeometry(0.3, 40), 1, 0, -5.95, [0, Math.PI, 0])];
  const plate = nozzleRows(machine(shutPipe, [point([1, 0, -5.6])]));
  ok(plate.length === 1 && near(plate[0].a, 0.3, 0.04) && plate[0].at[2] <= -5.94, `a pipe closed by a plate is lit on the plate, not behind it (${say(plate[0])})`);
  // A funnel whose wall is whole at its lip alone: farther in there is a gap in it.
  const gaps = [...hull, ...tris(new THREE.CylinderGeometry(0.42, 0.5, 0.35, 40, 3, true).rotateX(-Math.PI / 2), 0, 0, -5.85), ...tris(new THREE.CylinderGeometry(0.42, 0.42, 0.8, 40, 1, true, 0.9, Math.PI * 2 - 1.8).rotateX(Math.PI / 2), 0, 0, -5.3)];
  const lip = nozzleRows(machine(gaps, [point([0, 0, -5.2])]));
  ok(lip.length === 1 && near(lip[0].a, 0.45, 0.06) && lip[0].at[2] < -5.65, `a wall that closes all round is the nozzle's before one with a gap in it (${say(lip[0])})`);
  // A plate just inside the lip of a bell covers its upper part: a light behind it would be cut off there.
  const covered = nozzleRows(machine([...hull, ...bell(0.4, 1, 0, 0, -6), ...tris(new THREE.PlaneGeometry(0.76, 0.34), 0, 0.22, -5.97, [0, Math.PI, 0])], [point([0, 0, -5.8])]));
  ok(covered.length === 1 && !covered[0].band && near(covered[0].a, 0.4, 0.04) && covered[0].at[2] <= -5.97, `metal that would hide part of a light has the light brought out onto it (${say(covered[0])})`);
  // A speeder's point at the end of a thin tine: a disc there would hang in the air round it. On a tail as thick as the light it stands.
  const tail = (thick: number): NozzleRow[] => nozzleRows(machine([...hull, ...tris(new THREE.ConeGeometry(thick, 2, 24, 8).rotateX(-Math.PI / 2), 0.6, 0, -5.9)], [point([0.6, 0, -6.85])], [], 'speeder')).filter((r) => r.at[2] < -6);
  ok(tail(0.05).length === 0 && tail(1.5).length === 1, `at the end of a thin tine there is nothing to light, on a thick one there is (${say(tail(1.5)[0])})`);
}

// --- 5: the table on a model ---------------------------------------------------------------------------------------------------
{
  const mesh = (list: number[]): THREE.Mesh => new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(list, 3)), new THREE.MeshStandardMaterial());
  const build = (): { model: THREE.Group; wing: Wing; on: THREE.Group } => {
    const model = new THREE.Group();
    model.add(mesh(hull));
    const pivot = new THREE.Group();
    pivot.position.set(1, 0, -3);
    const wingBell = mesh(bell(0.4, 1, 0.5, 0, -3));
    const exhaust = new THREE.Object3D();
    exhaust.name = 'hpexhaust1';
    exhaust.userData.name = 'hp:exhaust1';
    exhaust.position.set(0.5, 0, -2.9);
    exhaust.rotation.y = Math.PI;
    pivot.add(wingBell, exhaust);
    model.add(pivot);
    const on = new THREE.Group();
    on.userData.attachment = 'engine';
    markOn(on, 'booster');
    on.add(mesh(tris(new THREE.CircleGeometry(0.2, 24), 0, 0.6, -5.4, [0, Math.PI, 0])));
    model.add(on);
    return { model, wing: { pivot, angle: 0.6, time: 1, open: 0, label: 'w' }, on };
  };
  const table = new NozzleTable();
  const def = { id: 'made_up', kind: 'ship', source: 'ship' };
  const a = build();
  const first = table.hang(a.model, def, [a.wing]);
  ok(first.nozzles.length === 2 && first.nozzles[1].booster && !first.nozzles[0].booster && a.on.visible === false, 'the engines come before the boosters, and the "on" piece, dark from where it was hung, is read as the booster\'s all the same');
  const points = a.model.children[1].children.filter((o) => o.name === 'hpexhaust1');
  ok(points.length === 1 && first.nozzles[0].point === points[0] && first.nozzles[1].point === null, "a nozzle keeps the game's own point it was found by, for the game's own effects; one read off a piece has none");
  const at = (m: THREE.Object3D, o: THREE.Object3D) => (m.updateMatrixWorld(true), new THREE.Vector3().setFromMatrixPosition(o.matrixWorld));
  const shut = at(a.model, first.nozzles[0].object);
  ok(near(shut.x, 1.5, 0.02) && near(shut.y, 0, 0.02) && shut.z < -5.5 && shut.z > -6.05, `the wing's engine lies in its bell (${shut.toArray().map((n) => n.toFixed(2)).join(' ')})`);
  a.wing.pivot.rotation.z = 0.6;
  const up = at(a.model, first.nozzles[0].object);
  ok(near(up.x, 1 + 0.5 * Math.cos(0.6), 0.02) && near(up.y, 0.5 * Math.sin(0.6), 0.02), 'and goes with the wing when it opens');
  const z = new THREE.Vector3(0, 0, 1).transformDirection(first.nozzles[0].object.matrixWorld);
  ok(near(z.z, -1, 1e-6), "a nozzle's own forward is the way its exhaust leaves");
  // A second copy hung in another place, turned: read once, hung the same.
  const c = build();
  const holder = new THREE.Group();
  holder.position.set(50, 9, -4);
  holder.rotation.y = 1;
  holder.add(c.model);
  const second = table.hang(c.model, def, [c.wing]);
  holder.updateMatrixWorld(true);
  const there = holder.worldToLocal(new THREE.Vector3().setFromMatrixPosition(second.nozzles[0].object.matrixWorld));
  ok(there.distanceTo(shut) < 1e-5 && second.nozzles[0].object !== first.nozzles[0].object, 'another copy of the machine, turned and elsewhere, has its own nozzles in the same places');
  const seeds = [...first.nozzles, ...second.nozzles].map((n) => n.seed);
  ok(first.nozzles[0].side === 0 && new Set(seeds).size === 4 && near(first.long, 11, 0.2), `which side it is on, the machine's length (${first.long.toFixed(1)} m), and a seed of its own, so no two copies flicker in step (${seeds.map((s) => s.toFixed(2)).join(' ')})`);
}
{
  // Everywhere the garage hangs a machine's parts, the game's flat "on" pieces go dark there: a ship on the ship page is staged part by part and
  // shown before its engines are read again.
  const garage = readFileSync(new URL('../../../src/vehicles/garage.ts', import.meta.url), 'utf8');
  ok((garage.match(/\bmarkOn\(/g) ?? []).length === 2 && !/userData\.on = /.test(garage), 'a part hung by name on the ship page, or by a stand-in, is marked and put out where it is hung');
}

// --- 6: a machine on joints ------------------------------------------------------------------------------------------------------
{
  // Two joints: the first moves the bell, the second has the engine's point on it, as a pod's file may.
  const build = (): { model: THREE.Group; joints: THREE.Bone[] } => {
    const skin = [...tris(new THREE.BoxGeometry(4, 2, 10)), ...bell(0.4, 1, 1.5, 0, -6)];
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(skin, 3));
    const corners = skin.length / 3;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(corners).fill([0, 1, 0, 0]).flat(), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(corners).fill([0.9, 0.1, 0, 0]).flat(), 4));
    const joints = [new THREE.Bone(), new THREE.Bone()];
    joints[1].position.set(0, 2, 0);
    joints[0].add(joints[1]);
    const exhaust = new THREE.Object3D();
    exhaust.name = 'hpengine_1';
    exhaust.userData.name = 'hp:engine_1';
    exhaust.position.set(1.5, -2, -5.8);
    joints[1].add(exhaust);
    const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial());
    const model = new THREE.Group();
    model.add(joints[0], mesh);
    model.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(joints));
    return { model, joints };
  };
  const table = new NozzleTable();
  const def = { id: 'made_up_pod', kind: 'podracer', source: 'gallery', thrusters: ['engine_1'] };
  for (const copy of ['the first copy', 'the next']) {
    const { model, joints } = build();
    const { nozzles } = table.hang(model, def);
    ok(nozzles.length === 1 && nozzles[0].object.parent === joints[0], `on a skinned machine a nozzle rides the joint that moves its metal, not the one its point hangs on (${copy})`);
    joints[0].rotation.y = 0.5;
    joints[1].rotation.x = 1;
    model.updateMatrixWorld(true);
    const lit = new THREE.Vector3().setFromMatrixPosition(nozzles[0].object.matrixWorld);
    const want = new THREE.Vector3(1.5, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.5);
    const back = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.5);
    ok(lit.clone().sub(want).cross(back).length() < 0.02, 'and stays on the middle of its bell when the machine is posed');
  }
  // The places written out by hand belong to the engines, whoever's cockpit rides on them.
  const own = table.hang(build().model, { ...def, id: 'pod_racer_one' });
  const worn = table.hang(build().model, { ...def, id: 'made_up_pod.pod_racer_one', hybrid: { engines: 'pod_racer_one' } });
  const places = (m: typeof own) => JSON.stringify(m.nozzles.map((n) => [n.object.position.toArray(), n.a]));
  ok(own.nozzles.length === 2 && places(own) === places(worn), "a pod put together from two has its engines' own places");
}

// --- 7: colours ------------------------------------------------------------------------------------------------------------------
{
  // The seven there are pictures of, and those that burn beside one of them.
  const want = { xwing: 'xwing advanced_xwing z95 basic_z95 twing bwing', ywing: 'ywing ywing_longprobe', awing: 'awing', corvette: 'corellian_corvette npc_eow_nebulon_frigate gunship_rebel npc_rebel_gunboat npc_rebel_shuttle npc_eow_rebel_transport snow_speeder_s01', republic: 'naboo_n1 arc170 vwing jedi_starfighter', destroyer: 'star_destroyer lambda npc_lambdashuttle gunship_imperial npc_imperial_gunboat', falcon: 'yt1300 yt1300_decorated_01 yt2400 npc_ykl37r firespray', imperial: 'tiefighter tieadvanced decimator', amber: 'blacksun_light_s01 hutt_heavy_s01 npc_freighterheavy' };
  for (const [family, ids] of Object.entries(want)) ok(ids.split(' ').every((id) => familyOf(id, 'ship') === family), `${ids} burn${ids.includes(' ') ? '' : 's'} as ${family}`);
}
ok(familyOf('anything', 'pod') === 'pod' && familyOf('anything', 'speeder') === 'speeder' && sortOf({ id: 'at_st', kind: 'ground', source: 'gallery' }) === 'none', 'pods burn as pods, speeders as speeders, and a walker has no engine');

console.log(`\nnozzles: ${checks} checks passed`);
