// A hull's simple outline, made and read (tools/swg/hullshapes.mjs, src/vehicles/hullShapes.ts): the wrap, the fewest parts that
// stand near enough to a model's plating, the file beside the packs and what `status` says of it, the parts of a vehicle put
// together, and the lookups that must pass over an outline they can find. Everything here is boxes of our own.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { Physics, RAPIER } from '../../../src/core/physics.ts';
import { strikeSweep, type Striker } from '../../../src/combat/sweep.ts';
import { FITTINGS, hullShapesNote, markShapes, setHullShapes, solidParts, type SolidPart } from '../../../src/vehicles/hullShapes.ts';
import { HULL_SHAPES_FILE, HULL_SHAPES_FORMAT, PART_CORNERS, depthIn, wrapOf } from '../../../src/vehicles/hullWrap.ts';
import { hangAttachments } from '../../../src/vehicles/shipAssembly.ts';
import { FIT, fitOf, hullFiles, hullShapesWant, makeHullShapes, offBy, outlineOf, platingOf, pointsOver, shipSide } from '../hullshapes.mjs';
import { writePictures } from '../pictureRecord.mjs';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const src = (rel: string): string => readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
await Physics.create();

/** A box's triangles, nine numbers each, cut fine enough that points on its faces are corners too. */
function box(x: number, y: number, z: number, w: number, h: number, d: number): number[] {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3).translate(x, y, z).toNonIndexed();
  return Array.from(g.getAttribute('position').array);
}
const sides = (p: ArrayLike<number>): number[] => [0, 1, 2].map((k) => {
  const c = Array.from(p).filter((_, i) => i % 3 === k);
  return Math.max(...c) - Math.min(...c);
});

// ---- 1: the wrap ----------------------------------------------------------------------------------
{
  const cube = wrapOf(box(1, 2, 3, 2, 4, 6), 0.001)!;
  ok(cube.corners.length === 24 && depthIn(cube, 1, 2, 3) > 0.99 && depthIn(cube, 2.5, 2, 3) < -0.49, '1: a box is wrapped by its eight corners, and a point is told in or out of it');
  const ball = Array.from(new THREE.SphereGeometry(5, 40, 30).getAttribute('position').array);
  const round = wrapOf(ball, 0.001)!;
  ok(round.corners.length / 3 === PART_CORNERS && sides(round.corners).every((s) => s > 9.5), `1: a round thing gets ${PART_CORNERS} corners at the most, and keeps its size`);
  const plate = wrapOf([0, 0, 0, 4, 0, 0, 4, 0, 3, 0, 0, 3], 0.001);
  ok(!!plate && RAPIER.ColliderDesc.convexHull(Float32Array.from(plate.corners)) !== null, '1: a flat plate is given a little thickness, so the engine takes it');
  ok(wrapOf([0, 0, 0, 1, 0, 0, 2, 0, 0, 3, 0, 0], 0.001) === null, '1: points along a line have no wrap');
}

// ---- 2: the fewest parts that are near enough -----------------------------------------------------
{
  const one = outlineOf(RAPIER, Float32Array.from(box(0, 0, 0, 3, 2, 8)), 0.24)!;
  ok(one.wraps.length === 1 && offBy(one.fit) < 0.05, '2: a box is one part');
  const guns = Float32Array.from([...box(-3, 0, 0, 0.4, 0.4, 4), ...box(3, 0, 0, 0.4, 0.4, 4)]);
  const two = outlineOf(RAPIER, guns, 0.3)!;
  ok(two.wraps.length === 2 && offBy(two.fit) <= 0.3, '2: two guns apart are two parts, not one sheet between them');
  const plating = platingOf(RAPIER, guns);
  const sheet = fitOf([wrapOf(guns, 0.01)!], plating, pointsOver(guns, 800));
  ok(sheet[1] < 0.3 && sheet[3] > 1 && offBy(sheet) > 0.3, '2: though every point of the guns is near the face of that sheet: how far the sheet stands from the guns is what says no');
  plating.free();
  // Two long pods held apart by a bar: something to fly between them.
  const gate = Float32Array.from([...box(-5, 0, 0, 2, 2, 12), ...box(5, 0, 0, 2, 2, 12), ...box(0, 0, -5, 8, 1, 1)]);
  const three = outlineOf(RAPIER, gate, 0.36)!;
  ok(offBy(three.fit) <= 0.36 && three.wraps.length <= 6 && !three.wraps.some((w: { planes: Float64Array }) => depthIn(w as never, 0, 0, 3) > 0), `2: a hull with a gap in it keeps the gap (${three.wraps.length} parts)`);
  const held = outlineOf(RAPIER, gate, 0.001, 2)!;
  ok(held.wraps.length <= 2, '2: and never more parts than it is allowed, near enough or not');
}

// ---- 3: a vehicle put together --------------------------------------------------------------------
const mesh = (w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial());
  m.position.set(x, y, z);
  return m;
};
/** A hull with a wing on a pivot, an engine and a lamp, each a model of its own. */
function ship(): THREE.Object3D {
  const model = new THREE.Group();
  const hull = new THREE.Group();
  hull.add(mesh(3, 2, 10));
  markShapes(hull, 'assets-private/ships/hull.glb');
  model.add(hull);
  const hang = (file: string, m: THREE.Mesh, on: THREE.Object3D): THREE.Object3D => {
    const g = new THREE.Group();
    g.add(m);
    g.userData.attachment = 0;
    markShapes(g, file);
    on.add(g);
    return g;
  };
  const pivot = new THREE.Object3D();
  pivot.userData.wingPivot = true;
  pivot.position.set(1.5, 0, 0);
  model.add(pivot);
  hang('ships/wing.glb', mesh(5, 0.2, 3, 2.5), pivot);
  hang('ships/engine.glb', mesh(1, 1, 2, -2, 0, -5), model);
  hang('ships/lamp.glb', mesh(0.2, 0.2, 0.2, 0, 0.905, 0), model);
  return model;
}
const corners = (w: number, h: number, d: number, x = 0, y = 0, z = 0): number[] => Array.from(wrapOf(box(x, y, z, w, h, d), 0.001)!.corners);
const entry = (...parts: number[][]): { bytes: number; parts: number[][] } => ({ bytes: 1, parts });
/** A part's corners in the vehicle's own frame. */
const placed = (p: SolidPart, model: THREE.Object3D): number[] => {
  model.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const out: number[] = [];
  for (let i = 0; i < p.points.length; i += 3) out.push(...v.fromArray(p.points, i).applyMatrix4(p.frame.matrixWorld).toArray());
  return out;
};
{
  setHullShapes(null);
  const m = ship();
  const bare = solidParts(m);
  ok(bare.length === 2 && bare.filter((p) => p.moving).length === 1, '3: with no shapes file a hull is one wrap and its wing another');
  ok(hullShapesNote.models === 0 && hullShapesNote.why === 'no file', '3: and the reader knows why');

  setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: { 'ships/hull.glb': entry(corners(3, 2, 5, 0, 0, 2.5), corners(3, 2, 5, 0, 0, -2.5)), 'ships/wing.glb': entry(corners(5, 0.2, 3, 2.5)), 'ships/engine.glb': entry(corners(1, 1, 2, -2, 0, -5)), 'ships/lamp.glb': entry(corners(0.2, 0.2, 0.2, 0, 0.905, 0)) } });
  const parts = solidParts(m);
  ok(hullShapesNote.models === 4 && parts.length === 4, "3: with the file each model's own parts are used, and a lamp far smaller than the ship gets none");
  const wing = parts.filter((p) => p.moving);
  ok(wing.length === 1 && sides(placed(wing[0], m)).every((s, k) => Math.abs(s - [5, 0.2, 3][k]) < 0.01), '3: the wing is the one part that moves');
  const all = parts.flatMap((p) => placed(p, m));
  const whole = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).toArray();
  ok(sides(all).every((s, k) => Math.abs(s / whole[k] - 1) <= FITTINGS.reach + 0.06), '3: the outline is as long, as wide and as high as the ship');
  (m.children.find((c) => c.userData.wingPivot) as THREE.Object3D).rotation.z = 1;
  ok(sides(placed(wing[0], m))[1] > 3, '3: turned on its pivot, the wing takes its part with it');

  // What is too small for a part of its own is asked of the whole thing hung there, and of an engine less strictly than of a gun.
  const withThing = (slot: string, ...halves: number[][]): number => {
    const m = ship();
    const g = new THREE.Group();
    for (const [z, d] of halves) g.add(mesh(0.2, 0.2, d, -1.8, 0.5, z));
    Object.assign(g.userData, { attachment: 'component', slot });
    markShapes(g, 'ships/thing.glb');
    m.add(g);
    setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: { 'ships/hull.glb': entry(corners(3, 2, 10)), 'ships/wing.glb': entry(corners(5, 0.2, 3, 2.5)), 'ships/engine.glb': entry(corners(1, 1, 2, -2, 0, -5)), 'ships/lamp.glb': entry(), 'ships/thing.glb': entry(...halves.map(([z, d]) => corners(0.2, 0.2, d, -1.8, 0.5, z))) } });
    return solidParts(m).length - 3;
  };
  ok(withThing('weapon_0', [0, 0.8]) === 0 && withThing('booster', [0, 0.8]) === 1, '3: a short gun gets no part of its own, a booster as short does');
  ok(withThing('weapon_0', [-0.5, 1], [0.5, 1]) === 2 && withThing('booster', [0, 0.3]) === 0, '3: a long gun made of two short halves gets both, and a booster of a thirtieth of the ship none');

  setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: { 'ships/hull.glb': entry(), 'ships/wing.glb': entry(), 'ships/engine.glb': entry(), 'ships/lamp.glb': entry() } });
  ok(solidParts(ship()).length === 0, '3: a model the file says has no body gets no outline');
  setHullShapes({ format: HULL_SHAPES_FORMAT + 1, shapes: {} } as never);
  ok(hullShapesNote.models === 0 && /format/.test(hullShapesNote.why) && solidParts(ship()).length === 2, '3: a file of another format is not read, and the wraps stand in');
  setHullShapes(null);
}

// ---- 4: the file beside the packs ------------------------------------------------------------------
interface Spot {
  name: string;
  translation: number[];
  rotation: number[];
}
/** A model file of plain triangles, the least a GLB can be, with any hardpoints it has. */
function glb(tris: number[], spots: Spot[] = []): Buffer {
  const pos = Buffer.from(Float32Array.from(tris).buffer);
  const min = [0, 1, 2].map((k) => Math.min(...tris.filter((_, i) => i % 3 === k)));
  const max = [0, 1, 2].map((k) => Math.max(...tris.filter((_, i) => i % 3 === k)));
  let json = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, children: spots.map((_, i) => i + 1) }, ...spots], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ bufferView: 0, componentType: 5126, count: tris.length / 3, type: 'VEC3', min, max }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.length }], buffers: [{ byteLength: pos.length }] });
  json += ' '.repeat((4 - (json.length % 4)) % 4);
  const head = Buffer.alloc(20);
  head.write('glTF', 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + json.length + pos.length, 8);
  head.writeUInt32LE(json.length, 12);
  head.write('JSON', 16);
  const bin = Buffer.alloc(8);
  bin.writeUInt32LE(pos.length, 0);
  bin.write('BIN\0', 4);
  return Buffer.concat([head, Buffer.from(json), bin, pos]);
}
{
  const dir = mkdtempSync(join(tmpdir(), 'swg3js-shapes-'));
  try {
    ok(hullShapesWant(dir) === null, '4: with no ships and no speeders nothing is asked for');
    mkdirSync(join(dir, 'ships'));
    writeFileSync(join(dir, 'ships/manifest.json'), JSON.stringify({ ships: [{ id: 'made_up', file: 'made_up.glb', attachments: [{ file: 'flame_on.glb' }, { file: 'gun.glb' }] }] }));
    writeFileSync(join(dir, 'ships/made_up.glb'), glb(box(0, 0, 0, 3, 2, 10)));
    writeFileSync(join(dir, 'ships/gun.glb'), glb(box(0, 1, 5, 0.4, 0.4, 3)));
    ok([...hullFiles(dir).keys()].sort().join(' ') === 'ships/gun.glb ships/made_up.glb', "4: a hull and what hangs on it are outlined, an engine's flame is not");
    ok(/no simple outlines yet/.test(hullShapesWant(dir) ?? ''), '4: status asks for the file while there is none');
    const quiet = (): void => {};
    const a = await makeHullShapes(dir, { log: quiet });
    const file = JSON.parse(readFileSync(join(dir, HULL_SHAPES_FILE), 'utf8'));
    ok(a.files === 2 && a.made === 2 && a.parts === 2 && file.format === HULL_SHAPES_FORMAT && file.shapes['ships/made_up.glb'].parts[0].length === 24, '4: the command writes a part for each');
    ok(Math.abs(file.shapes['ships/gun.glb'].near - 11.5 * FIT.share) < 0.02, "4: how near a gun has to be is the whole ship's length to say, not its own");
    ok(hullShapesWant(dir) === null, '4: and status is content');
    writeFileSync(join(dir, 'ships/gun.glb'), glb([...box(0, 1, 5, 0.4, 0.4, 3), ...box(0, 2, 5, 0.4, 0.4, 3)]));
    ok(/1 ship or speeder models/.test(hullShapesWant(dir) ?? ''), '4: a model converted again is asked for');
    const b = await makeHullShapes(dir, { log: quiet });
    ok(b.files === 2 && b.made === 1, '4: and only that one is worked out again');
    const c = await makeHullShapes(dir, { only: 'gun', log: quiet });
    ok(c.files === 1 && Object.keys(JSON.parse(readFileSync(join(dir, HULL_SHAPES_FILE), 'utf8')).shapes).length === 2, '4: --only leaves the rest of the file as it was');
    // Its pictures packed (`pack-pictures`): another size on the disk, and the same plates.
    const path = join(dir, 'ships/gun.glb');
    const was = statSync(path).size;
    writeFileSync(path, Buffer.concat([readFileSync(path), Buffer.alloc(64)]));
    ok(hullShapesWant(dir) !== null, '4: a model of another size is asked for');
    writePictures(join(dir, 'ships'), { files: { 'gun.glb': { was, now: was + 64, left: 0, pictures: [] } } });
    const d = await makeHullShapes(dir, { log: quiet });
    ok(hullShapesWant(dir) === null && d.files === 2 && d.made === 0, '4: but not one whose pictures were packed, which keeps the outline it has');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  // How big a ship is with its parts on: the converter's own rule against the game's assembly, on a ship hung every way there is.
  {
    const at = (name: string, x: number, y: number, z: number, turn: THREE.Euler): Spot => ({ name: `hp:${name}`, translation: [x, y, z], rotation: new THREE.Quaternion().setFromEuler(turn).toArray() });
    const files: Record<string, { box: number[]; spots: Spot[] }> = {
      'hull.glb': { box: [0, 0, 0, 3, 2, 10], spots: [at('Wing_Left', 1.5, 0.3, -1, new THREE.Euler(0.2, 0.4, 0.1))] },
      'wing.glb': { box: [4, 0, 0, 8, 0.2, 3], spots: [at('gun1', 7.5, 0, 1, new THREE.Euler(0, 0.9, 0.3))] },
      'gun.glb': { box: [0, 0, 3, 0.3, 0.3, 6], spots: [] },
      'glow_on.glb': { box: [0, 0, -40, 1, 1, 1], spots: [] },
    };
    const attachments = [
      { kind: 'engine', file: 'glow_on.glb', on: 'engine', parent: null, hardpoint: null, place: null },
      { kind: 'wing', file: 'wing.glb', parent: null, hardpoint: 'wing_left', place: [1, 0.5, -2, 30, 10, -20], turn: { angle: 14, time: 3 } },
      { kind: 'component', file: 'gun.glb', parent: 1, hardpoint: 'gun1', place: null, slot: 'weapon_0' },
      { kind: 'component', file: 'gun.glb', parent: null, hardpoint: 'not_there', place: null, slot: 'weapon_1' },
      { kind: 'engine', file: 'wing.glb', parent: null, hardpoint: null, place: [-60, 0, 0, 0, 0, 0], standInFor: 'weapon' },
    ];
    const made = mkdtempSync(join(tmpdir(), 'swg3js-side-'));
    try {
      mkdirSync(join(made, 'ships'));
      for (const [name, f] of Object.entries(files)) writeFileSync(join(made, 'ships', name), glb(box(...(f.box as [number, number, number, number, number, number])), f.spots));
      const stand = (name: string): THREE.Object3D => {
        const [x, y, z, w, h, d] = files[name].box;
        const g = new THREE.Group();
        g.add(mesh(w, h, d, x, y, z));
        for (const s of files[name].spots) {
          const o = new THREE.Object3D();
          o.name = s.name;
          o.position.fromArray(s.translation);
          o.quaternion.fromArray(s.rotation);
          g.add(o);
        }
        return g;
      };
      const hull = stand('hull.glb');
      const got = await hangAttachments(hull, attachments as never, async (f) => stand(f));
      got.parts[0]!.removeFromParent();
      hull.updateMatrixWorld(true);
      const size = new THREE.Box3().setFromObject(hull, true).getSize(new THREE.Vector3());
      const ours = shipSide(made, { file: 'hull.glb', attachments });
      ok(got.hung === 3 && ours > 11 && Math.abs(ours - Math.max(size.x, size.y, size.z)) < 1e-4, `4: a ship is as big to the converter as the game puts it together (${ours.toFixed(3)} m, ${got.hung} parts on, the game's ${Math.max(size.x, size.y, size.z).toFixed(3)})`);
    } finally {
      rmSync(made, { recursive: true, force: true });
    }
  }
  const cli = src('tools/swg/cli.mjs');
  ok(/case 'shapes'/.test(cli) && /need\(`shapes \$\{dir\}`, why\)/.test(cli), '4: the command is there, and status names it');
}

// ---- 5: the lookups that name no group ---------------------------------------------------------------
{
  // A blade swung through the air beside a hull, where only its outline stands: it cuts nothing. The same blade at the plating does.
  const physics = await Physics.create();
  const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const outline = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(2, 2, 2), body);
  physics.markOutline(outline, true);
  const plating = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5).setTranslation(6, 0, 0), body);
  physics.stepOnce();
  let cut = 0;
  const target = { pos: new THREE.Vector3(), halfHeight: 0, hp: 1, damage: () => cut++ };
  const who = { physics, hittableAt: () => target, effects: null, source: null, from: new THREE.Vector3(), exclude: undefined, spare: null, radius: 0.1, damage: 1, push: 0, color: 0, now: 0, matrix: null, kind: 'melee' } as unknown as Striker;
  strikeSweep(who, { x: 0, y: 0, z: -1 } as never, { x: 0, y: 0, z: 1 } as never, new Set() as never);
  ok(cut === 0, '5: a blade passes through the outline round a hull');
  strikeSweep(who, { x: 6, y: 0, z: -1 } as never, { x: 6, y: 0, z: 1 } as never, new Set() as never);
  ok(cut === 1, '5: and cuts the plating');
  physics.markOutline(outline, false);
  strikeSweep(who, { x: 0, y: 0, z: -1 } as never, { x: 0, y: 0, z: 1 } as never, new Set() as never);
  ok(cut === 2, '5: which it is only because the shape is filed as an outline');
  // Each of the rest asks by the shape itself, and never by naming a group: that would hide every other player's body.
  ok(/passable = \(c: RAPIER\.Collider\): boolean => c\.collisionGroups\(\) !== 0 && !this\.peers\?\.isOutline\(c\.handle\)/.test(src('src/combat/bolts.ts')), '5: a bolt flies through an outline and still finds another player');
  ok((src('src/combat/bountyHunter.ts').match(/physics\.world\.castRay\(ray, \d+, true, undefined, undefined, undefined, player\.body, physics\.notOutline\)/g) ?? []).length === 2, "5: the hunter's aim and shot pass over it");
  ok(/solidOnly = .*!this\.rayWorld\?\.isOutline\(c\.handle\)/.test(src('src/space/npcBrain.ts')), '5: and a ship looking where it flies sees the hull ahead by its plating');
}
console.log(`hullOutline: ${checks} checks passed`);
