// "Show what things bump into" (src/vehicles/bumpView.ts), over a real engine: every kind of shape is drawn as what it is, the
// lines are the shapes', what is drawn with nothing solid in it is told apart, and while it is off nothing is asked or made.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Group, groups, Physics, RAPIER, STILL } from '../../../src/core/physics.ts';
import { PALETTE_NAMES } from '../../../src/core/palette.ts';
import { BUMP_KEY, BUMP_VIEW, BumpView, bumpKind, creaseLines, shapeLines, type BumpPlace } from '../../../src/vehicles/bumpView.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const src = (rel: string): string => readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const physics = await Physics.create();
const w = physics.world;
const trimesh = (g: THREE.BufferGeometry): RAPIER.ColliderDesc => RAPIER.ColliderDesc.trimesh(new Float32Array(g.getAttribute('position').array), new Uint32Array(g.getIndex()!.array));

// ---- 1: who is drawn as what ------------------------------------------------------------------------
const heights = new Float32Array(9 * 9);
for (let x = 0; x < 9; x++) for (let z = 0; z < 9; z++) heights[x * 9 + z] = x * 0.5 + z * 0.1;
const ground = physics.createHeightfield(0, 0, 32, 8, heights);
const house = w.createCollider(trimesh(new THREE.BoxGeometry(6, 4, 6)).setTranslation(10, 4, 10).setCollisionGroups(STILL.outside));
const hull = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(20, 10, 20).setGravityScale(0));
const plating = w.createCollider(trimesh(new THREE.BoxGeometry(4, 2, 8)).setCollisionGroups(groups(Group.skin | Group.terrain | Group.exterior | Group.interior, Group.all)), hull);
const outline = w.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(new THREE.BoxGeometry(4.2, 2.2, 8.2).getAttribute('position').array))!.setCollisionGroups(groups(Group.solid, 0xffff)), hull);
physics.markOutline(outline, true);
const person = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(12, 6, 20));
const capsule = w.createCollider(RAPIER.ColliderDesc.capsule(0.6, 0.3), person);
const crateBody = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(16, 9, 12));
const crate = w.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5).setCollisionGroups(groups(Group.exterior | Group.prop, Group.all)), crateBody);
physics.stepOnce();
ok(bumpKind(ground, physics) === 'ground' && bumpKind(house, physics) === 'still' && bumpKind(crate, physics) === 'still', '1: the ground, a building and a crate are what they are');
ok(bumpKind(plating, physics) === 'hull' && bumpKind(outline, physics) === 'outline', "1: a ship's full hull and its simple outline are told apart");
ok(bumpKind(capsule, physics) === null, '1: a person is left out');
outline.setCollisionGroups(0);
ok(bumpKind(outline, physics) === null, '1: an outline that meets nothing just now is not drawn');
outline.setCollisionGroups(groups(Group.bulk, Group.exterior | Group.interior | Group.bulk));
const flying = bumpKind(outline, physics);
outline.setCollisionGroups(groups(Group.exterior | Group.interior, Group.bulk));
ok(flying === null && bumpKind(outline, physics) === null, "1: nor are the plain parts inside a very big ship's shell, on the move or still: the shell is what is shown");
outline.setCollisionGroups(groups(Group.exterior | Group.interior | Group.stood, Group.solid | Group.shell));
ok(bumpKind(outline, physics) === 'outline', '1: a ship standing still shows its outline as before');
outline.setCollisionGroups(groups(Group.shell, Group.solid | Group.stood));
ok(bumpKind(outline, physics) === 'outline', '1: and a very big one its shell');
outline.setCollisionGroups(groups(Group.solid, 0xffff));
plating.setEnabled(false);
ok(bumpKind(plating, physics) === null, '1: nor is a shape that is switched off');
plating.setEnabled(true);

// ---- 2: the lines are the shapes' -------------------------------------------------------------------
{
  const count = (l: Float32Array): number => l.length / 6;
  ok(count(creaseLines(new THREE.BoxGeometry(2, 2, 2, 4, 4, 4).getAttribute('position').array, new THREE.BoxGeometry(2, 2, 2, 4, 4, 4).getIndex()!.array)) === 12 * 4, '2: a box cut into many squares is drawn by its edges, not by its squares');
  ok(count(shapeLines(house)) === 12 && count(shapeLines(outline)) === 12 && count(shapeLines(crate)) === 12, '2: a mesh, a wrap and a plain box are twelve lines each');
  const sheet = creaseLines([0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1], [0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0]);
  ok(count(sheet) <= 4, '2: a sheet with both its sides is drawn by its rim');
  // A round shape's lines lie on its face and go all the way round it: every end of a line is where the engine's own nearest point is.
  const egg: number[] = [];
  for (let i = 0; i < 40; i++) {
    const y = 1 - (2 * i + 1) / 40;
    const r = Math.sqrt(1 - y * y);
    egg.push(Math.cos(i * 2.4) * r * 2, y * 1.5, Math.sin(i * 2.4) * r * 4);
  }
  const { ColliderDesc } = RAPIER;
  for (const [name, desc, half] of [
    ['a ball', ColliderDesc.ball(0.7), [0.7, 0.7, 0.7]],
    ['a capsule', ColliderDesc.capsule(0.6, 0.3), [0.3, 0.9, 0.3]],
    ['a cylinder', ColliderDesc.cylinder(0.8, 0.4), [0.4, 0.8, 0.4]],
    ['a cone', ColliderDesc.cone(0.8, 0.4), [0.4, 0.8, 0.4]],
    ['an egg', ColliderDesc.convexHull(Float32Array.from(egg))!, [0, 1, 2].map((k) => Math.max(...egg.filter((_, i) => i % 3 === k)))],
  ] as const) {
    const c = w.createCollider(desc.setTranslation(-40, 30, -40));
    const l = shapeLines(c);
    let off = 0;
    const far = [0, 0, 0];
    for (let i = 0; i < l.length; i += 3) {
      const hit = c.projectPoint({ x: l[i] - 40, y: l[i + 1] + 30, z: l[i + 2] - 40 }, false)!;
      off = Math.max(off, Math.abs(hit.point.x + 40 - l[i]), Math.abs(hit.point.y - 30 - l[i + 1]), Math.abs(hit.point.z + 40 - l[i + 2]));
      for (let k = 0; k < 3; k++) far[k] = Math.max(far[k], l[i + k]);
    }
    ok(off < 0.002 && far.every((x, k) => Math.abs(x - half[k]) < 0.002), `2: ${name} is drawn as what it is, out to its face on every side (${off.toFixed(4)} m off it)`);
    w.removeCollider(c, false);
  }
  // The ground's lines lie on the ground the engine has.
  const l = shapeLines(ground);
  const at = ground.translation();
  let worst = 0;
  for (let i = 0; i < l.length; i += 3 * 37) {
    const x = Math.min(31.9, Math.max(0.1, l[i] + at.x));
    const z = Math.min(31.9, Math.max(0.1, l[i + 2] + at.z));
    const hit = w.castRay(new RAPIER.Ray({ x, y: 50, z }, { x: 0, y: -1, z: 0 }), 100, true, undefined, undefined, undefined, undefined, (c) => c.handle === ground.handle);
    worst = Math.max(worst, Math.abs(50 - hit!.timeOfImpact - (l[i + 1] + at.y)));
  }
  ok(count(l) === 2 * 8 * 9 && worst < 0.06, `2: the ground's lines lie on the ground the engine has (${worst.toFixed(3)} m)`);
}

// ---- 3: the view itself -----------------------------------------------------------------------------
let asked = 0;
const places: BumpPlace[] = [{ physics, frame: null }];
const scene = new THREE.Scene();
const prepared: THREE.Object3D[] = [];
const view = new BumpView({
  scene,
  places: () => {
    asked++;
    return places;
  },
  prepare: async (o) => void prepared.push(...o),
  screen: null,
});
const eye = new THREE.Vector3(16, 9, 16);
const drawn = (kind: string): THREE.LineSegments[] => scene.children.filter((o) => o.name === `bumps ${kind}`) as THREE.LineSegments[];
const settle = (): void => {
  for (let i = 0; i < 40; i++) view.update(0.2, eye);
};
view.update(0.1, eye);
ok(asked === 0 && scene.children.length === 0 && prepared.length === 0, '3: off, nothing is asked, made or prepared');
view.show(true);
view.update(0.1, eye);
ok(scene.children.length === 0 && prepared.length === BUMP_KEY.length, '3: nothing is drawn before its programs are made, off the frame');
await new Promise((r) => setTimeout(r, 0));
settle();
ok(drawn('outline').length === 1 && drawn('hull').length === 1 && drawn('still').length === 2 && drawn('ground').length === 1, '3: on, the outline, the full hull, the house, the crate (which can be pushed, so by itself) and the ground are drawn');
ok(view.counts.outline === 1 && view.counts.hull === 1 && view.counts.still === 2 && view.counts.ground === 1, '3: and counted');
ok(!(drawn('outline')[0].material as THREE.Material).depthTest && (drawn('hull')[0].material as THREE.Material).depthTest, '3: the outline shows through the plating it lies in');
{
  const was = drawn('hull')[0].geometry;
  hull.setTranslation({ x: 21, y: 11, z: 20 }, true);
  view.update(0.5, eye);
  const at = new THREE.Vector3().setFromMatrixPosition(drawn('hull')[0].matrixWorld);
  ok(at.distanceTo(new THREE.Vector3(21, 11, 20)) < 0.05 && drawn('hull')[0].geometry === was, "3: a ship's lines go where the ship goes, and are not made again for it");
  // Seen from the eye, a line lifted off its face is where it was.
  const p = new THREE.Vector3(2, 1, 4).applyMatrix4(drawn('hull')[0].matrixWorld).sub(eye).normalize();
  const q = new THREE.Vector3(23, 12, 24).sub(eye).normalize();
  ok(p.angleTo(q) < 1e-5, '3: and stand over the ship in the picture');
}
// Something drawn in copies: one stands on a solid block, one hangs in the air with nothing solid in it, one is too small to ask about.
{
  const copies = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 3, 4, 4, 4, 4), new THREE.MeshBasicMaterial(), 3);
  copies.setMatrixAt(0, new THREE.Matrix4().makeTranslation(6, 14, 22));
  copies.setMatrixAt(1, new THREE.Matrix4().makeTranslation(26, 16, 6));
  copies.setMatrixAt(2, new THREE.Matrix4().makeScale(0.1, 0.1, 0.1).setPosition(16, 14, 6));
  copies.updateMatrixWorld(true);
  scene.add(copies);
  w.createCollider(RAPIER.ColliderDesc.cuboid(2, 1.5, 2).setTranslation(6, 14, 22).setCollisionGroups(STILL.any));
  physics.stepOnce();
  settle();
  const red = drawn('pass');
  const at = red[0]?.geometry.getAttribute('position');
  ok(red.length === 1 && view.counts.pass === 1 && at.count === 24, '3: a thing drawn with nothing solid in it gets a box, a solid one and a tiny one get none');
  ok(Math.abs(at.getX(0) - 26) <= 2.01 && Math.abs(at.getY(0) - 16) <= 1.51, '3: and the box stands round it');
}
// Far off, nothing.
eye.set(1000, 50, 1000);
settle();
ok(scene.children.filter((o) => o.name.startsWith('bumps')).length === 0, `3: nothing farther than ${BUMP_VIEW.reach} m is drawn`);
eye.set(16, 9, 16);
settle();
// Aboard: the rooms' shapes stand in the hull's frame.
{
  const rooms = Physics.local(20);
  rooms.world.createCollider(RAPIER.ColliderDesc.cuboid(3, 0.1, 3).setCollisionGroups(STILL.room));
  rooms.stepOnce();
  const frame = new THREE.Object3D();
  frame.position.set(16, 40, 16);
  places.push({ physics: rooms, frame });
  frame.updateMatrixWorld(true);
  eye.set(16, 41, 16);
  settle();
  ok(drawn('still').some((o) => o.geometry.getAttribute('position').count === 24 && Math.abs(new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).y - 40) < 0.1), "3: aboard a ship its rooms' shapes are drawn where the ship is");
  // The ship put away with somebody's crate in its rooms, all between two looks. A body that is gone panics the engine when it is
  // asked where it stands, and the panic takes every world of shapes with it: the game had to load again.
  const loose = rooms.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(1, 0.7, 1));
  rooms.world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5).setCollisionGroups(groups(Group.interior | Group.prop, Group.all)), loose);
  rooms.stepOnce();
  settle();
  const aboard = drawn('still').length;
  places.pop();
  rooms.world.free();
  view.update(0.001, eye);
  ok(drawn('still').length === aboard - 1, '3: a ship whose rooms are let go of takes the lines of what lay loose in them');
}
eye.set(16, 9, 16);
settle();
{
  const had = drawn('hull').length === 1 && drawn('outline').length === 1;
  physics.removeBody(hull);
  view.update(0.001, eye);
  ok(had && drawn('hull').length === 0 && drawn('outline').length === 0 && drawn('ground').length === 1, "3: a ship put away takes its lines with it at once, and nothing else's");
  physics.stepOnce();
  settle();
  ok(view.counts.hull === 0 && view.counts.still >= 2, '3: and the engine goes on');
}
view.show(false);
const before = asked;
view.update(1, eye);
ok(scene.children.filter((o) => o.name.startsWith('bumps')).length === 0 && asked === before && Object.values(view.counts).every((n) => n === 0), '3: off again, every line is taken down and nothing more is asked');

// ---- 4: the key, and where the switch stands ------------------------------------------------------------
ok(BUMP_KEY.every((k) => (PALETTE_NAMES as readonly string[]).includes(k.colour)) && new Set(BUMP_KEY.map((k) => k.colour)).size === BUMP_KEY.length, "4: each kind has a colour of its own out of the interface's palette");
{
  const main = src('src/main.ts');
  ok(/if \(this\.bumps\?\.shown\) this\.bumps\.update\(dt, this\.cam\.camera\.position\);\n\s*const tPhys/.test(main), '4: the game reads one flag a frame while it is off, and asks before its step, where the bodies are drawn');
  ok(/switches: \[\{ label: 'Show what things bump into', helper: 'bumps'/.test(main), "4: the switch stands at the head of the debug window's side");
}
console.log(`bumpView: ${checks} checks passed`);
