// The figure's push on dynamic bodies (`Player.pushBodies`, `__debug.pushBodies(true)`) against the engine fault it was
// turned off for (docs/lessons/physics.md: "Rapier's character controller with 'apply impulses to dynamic bodies' panics on
// a trimesh collider"), on the real engine, through the player's own frame (the grapple harness, `grappleBody.ts`, which
// runs the player's update in the player's order with the player's controller).
//
// The fault is the engine's issue 1027: the controller's push worked out against a dynamic body whose shape is a trimesh
// that overlaps another (two closed boxes of triangles, 0.1 m into each other; a hull of several overlapping pieces is the
// same) threw "unreachable" from inside `computeColliderMovement`, and every call into that world failed after it as
// "recursive use of an object". It was in @dimforge/rapier3d-compat 0.20 and not 0.19; 0.21 mends it. So:
//  - 1: the issue's own scene (a ground, two overlapping dynamic boxes made of triangles the game's way, `cleanTrimesh` and
//    `TRIMESH_FLAGS`), the figure walking into them with the push on at 30, 60, 144 and 240 frames a second: on 0.20 it throws
//    (so the scene is the fault and not a guard against nothing), on the engine installed now it walks on and the boxes move;
//  - 2: a hull as the game builds one (a dynamic body with three overlapping pieces of triangles, its mass on the first, in the
//    hull's groups), dropped onto from 1.5 m with the push on and walked across: the world is never broken.
//
// Run: node tools/swg/tests/pushHull.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as H from './grappleBody.ts';
import { Group, RAPIER, TRIMESH_FLAGS, cleanTrimesh, groups } from '../../../src/core/physics.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

// The engine as resolved (a resolve hook may point it at another install, which is how the fault was shown on 0.20).
const entry = import.meta.resolve('@dimforge/rapier3d-compat');
const engine = JSON.parse(readFileSync(new URL(entry.slice(0, entry.indexOf('/@dimforge/rapier3d-compat/') + 27) + 'package.json'), 'utf8')).version as string;
/** The engine the fault lives in. */
const FAULTY = engine === '0.20.0';
const FPS = [30, 60, 144, 240] as const;
/** The hull's own groups (`vehicle.ts`'s `HULL_GROUPS`): everything but the terrain. */
const HULL_GROUPS = groups(Group.all, Group.all & ~Group.terrain);

/** A closed box of twelve triangles about its own middle, cleaned and flagged as every trimesh the game makes is. */
function boxMesh(hx: number, hy: number, hz: number): RAPIER.ColliderDesc {
  const v: number[] = [];
  const idx: number[] = [];
  const face = (o: number[], u: number[], w: number[]) => {
    const base = v.length / 3;
    v.push(o[0], o[1], o[2], o[0] + u[0], o[1] + u[1], o[2] + u[2], o[0] + w[0], o[1] + w[1], o[2] + w[2], o[0] + u[0] + w[0], o[1] + u[1] + w[1], o[2] + u[2] + w[2]);
    idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  };
  face([-hx, -hy, -hz], [2 * hx, 0, 0], [0, 2 * hy, 0]);
  face([-hx, -hy, hz], [0, 2 * hy, 0], [2 * hx, 0, 0]);
  face([-hx, -hy, -hz], [0, 2 * hy, 0], [0, 0, 2 * hz]);
  face([hx, -hy, -hz], [0, 0, 2 * hz], [0, 2 * hy, 0]);
  face([-hx, -hy, -hz], [0, 0, 2 * hz], [2 * hx, 0, 0]);
  face([-hx, hy, -hz], [2 * hx, 0, 0], [0, 0, 2 * hz]);
  const clean = cleanTrimesh(new Float32Array(v), new Uint32Array(idx))!;
  return RAPIER.ColliderDesc.trimesh(clean.vertices, clean.indices, TRIMESH_FLAGS);
}

/** Frames of the player's own update with W held, the push on; what was thrown, if anything. */
function walk(b: H.TestBody, p: H.Physics, fps: number, seconds: number): Error | null {
  const dt = 1 / fps;
  try {
    for (let i = 0; i < Math.round(seconds * fps); i++) b.frame(dt);
  } catch (e) {
    return e as Error;
  }
  return p.broken ? new Error(String(p.broken)) : null;
}

// --- 1: the issue's own scene ----------------------------------------------------------------------------------------------
for (const fps of FPS) {
  const p = await H.makePhysics();
  H.ground(p);
  const boxes: RAPIER.RigidBody[] = [];
  for (const x of [2.0, 2.9]) {
    const body = p.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, 0.5, 0));
    // (The issue's own boxes: a dynamic body's default groups, so they rest on the ground.)
    p.world.createCollider(boxMesh(0.5, 0.5, 0.5).setMass(20), body);
    boxes.push(body);
  }
  p.stepOnce();
  const b = new H.TestBody(p);
  b.jka.forceLevel = 0;
  b.controller.setApplyImpulsesToDynamicBodies(true);
  b.forward.set(1, 0, 0);
  b.right.set(0, 0, 1);
  b.place(0, 0.02, 0);
  b.key('KeyW', true);
  const was = boxes[0].translation().x;
  const thrown = walk(b, p, fps, 2);
  if (FAULTY) ok(thrown !== null && /unreachable|recursive use/.test(thrown.message), `1: ${fps} fps: on @dimforge/rapier3d-compat ${engine} the push into two overlapping boxes of triangles throws from the engine ("${thrown?.message}") -- the fault`);
  else {
    ok(thrown === null, `1: ${fps} fps: on @dimforge/rapier3d-compat ${engine} the figure walks into two overlapping boxes of triangles with the push on for 2 s and the engine never throws`);
    ok(boxes[0].translation().x > was + 0.05, `1: ${fps} fps: and the push moves them (the first box went ${(boxes[0].translation().x - was).toFixed(2)} m)`);
  }
  if (!thrown) p.world.free();
}

// --- 2: a hull of overlapping pieces, landed on and walked across ----------------------------------------------------------
for (const fps of FPS) {
  const p = await H.makePhysics();
  H.ground(p);
  // A hull meets no terrain (its groups leave it out): it rests on a pad of the kind a landing spot is, a solid box with no body.
  H.box(p, [-12, -1, -12], [12, 0, 12], false);
  const hull = p.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1, 0));
  // Three pieces into each other, as a hull's meshes are: a deck, a cabin over it and a fin through both. The mass on the
  // first, nought on the rest (the game's own rule, `hullColliders`).
  p.world.createCollider(boxMesh(3, 0.5, 1.5).setMass(2000).setFriction(0.4).setRestitution(0.1).setCollisionGroups(HULL_GROUPS), hull);
  p.world.createCollider(boxMesh(1.2, 0.6, 1).setTranslation(0.5, 0.8, 0).setDensity(0).setFriction(0.4).setCollisionGroups(HULL_GROUPS), hull);
  p.world.createCollider(boxMesh(0.2, 0.9, 0.2).setTranslation(-1.5, 0.6, 0).setDensity(0).setFriction(0.4).setCollisionGroups(HULL_GROUPS), hull);
  for (let i = 0; i < 60; i++) p.stepOnce();
  const b = new H.TestBody(p);
  b.jka.forceLevel = 0;
  b.controller.setApplyImpulsesToDynamicBodies(true);
  b.forward.set(1, 0, 0);
  b.right.set(0, 0, 1);
  // Over the deck's back end, 1.5 m up: a landing on it, then a walk forward across it (past the cabin and the fin).
  b.place(-2.5, 3.0, 0.6);
  let thrown = walk(b, p, fps, 1);
  const landed = b.pos.y;
  if (!thrown) {
    b.key('KeyW', true);
    thrown = walk(b, p, fps, 3);
  }
  if (FAULTY) {
    if (thrown) ok(true, `2: ${fps} fps: on ${engine} the hull broke the world (${thrown.message})`);
    else console.log(`note 2: ${fps} fps: on ${engine} this hull did not break the world (the fault wants the pieces pushed against each other)`);
  } else {
    ok(thrown === null && !p.broken, `2: ${fps} fps: a figure landing on a hull of three overlapping pieces of triangles with the push on, and walking across it for 3 s, never breaks the world (landed at ${landed.toFixed(2)} m)`);
  }
  if (!thrown) p.world.free();
}

console.log(`\n${checks} checks passed (@dimforge/rapier3d-compat ${engine})`);
