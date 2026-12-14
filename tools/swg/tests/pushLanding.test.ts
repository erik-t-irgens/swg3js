// The character controller's push against dynamic bodies, landed on a body whose collider is a trimesh
// (src/player/player.ts, `Player.pushBodies`, `setPushBodies`; docs/lessons/physics.md, the push lesson).
//
// The push is off in the game: on @dimforge/rapier3d-compat 0.20 (engine 0.35) a figure landing on a
// ship with it on panicked the engine ("recursive use of an object" at every call after), and the cause
// was put down to the push working against a hull's own triangles. Research named a likelier cause,
// Rapier #1027 (fixed in 0.21): `computeColliderMovement` with impulses on traps ("unreachable") when the
// character walks into two dynamic bodies whose trimesh colliders overlap; it did not on 0.18.2 or 0.19.3.
// This file builds both on whatever engine it runs on and says, case by case, what the engine did, so the
// same file run on 0.20 (a git-archive copy pointed at a 0.20 install) and on 0.21 (here) is the comparison.
// Nothing is turned on in the game here; the push stays off until the game's own capped push (step 4).
//
// The cases (A to C in a bare world with the game's own world settings, stepped raw so a throw is met where it
// is thrown):
//   A. a kinematic capsule made with `Player.makeBody`'s own lines (pinned below) and the push on lands on one
//      dynamic body with one closed trimesh collider, resting on the ground, and walks across it and off;
//   B. #1027's shape as built here: two dynamic bodies with closed trimesh colliders overlapping by 0.1, and a
//      capsule of the player's size with nothing set but a 0.01 offset walking into them 0.05 m a frame for 120
//      frames;
//   C. one dynamic body carrying two trimesh colliders that overlap (a hull of two meshes), landed on and
//      walked across; with two controls, C0 the same with the push off and C2 the two trimeshes edge to edge;
//   D. the harness's on-foot frame (the grapple harness, `TestBody`, whose capsule and controller are pinned
//      here to `Player.makeBody`'s) with the push turned on as `__debug.pushBodies(true)` turns it, dropped onto
//      a made-up hull of two overlapping meshes (round numbers, no game data) built through the game's own
//      `Vehicle`, walking forward across it and off, at 30, 60, 144 and 240 frames a second.
// What 0.20 did (13 December 2026, this file in a copy of dbe428c, run three times): A, B and C0 stepped clean;
// C and C2 panicked ("unreachable") inside the controller's move as the capsule met the body's second trimesh,
// and every D panicked ("unreachable", caught at the frame) as it came to the second mesh; with the push off D
// stepped clean at every rate. The world answered nothing after a panic. So in these scenes on 0.20 the push
// failed where the capsule met a second trimesh collider of the one pushed body, and not on one trimesh alone.
// That is these scenes, not a rule: #1027 reports the same panic between two overlapping trimesh bodies, which
// B as built here did not reproduce, the crash in the game (a figure landing on a ship) was never reproduced on
// 0.20 in a browser, and the engine's own line is not known (its release carries no names).
// On the engine this game ships (0.21 and on) every case must step clean.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { FIXED_DT, PLAYER_SOLVER, Physics, RAPIER, TRIMESH_FLAGS, cleanTrimesh, isEngineFault } from '../../../src/core/physics.ts';
import { Vehicle, specFor } from '../../../src/vehicles/vehicle.ts';
import { CAPSULE_RADIUS, STAND_HALF_HEIGHT, TestBody, ground as flatGround } from './grappleBody.ts';
import { STEP_UP_REG } from '../../../src/player/stepUpTune.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const GRAVITY = 20;
await RAPIER.init();
const engine = RAPIER.version();

// --- the harness's capsule is the player's ---------------------------------------------------------------
// Case D's capsule and controller are the harness's; these are the very lines `Player.makeBody` makes the
// player's with, and the push the console's knob writes is the controller's own setter.
{
  const player = readFileSync(new URL('../../../src/player/player.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const harness = readFileSync(new URL('./grappleBody.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const makeBody = player.slice(player.indexOf('  private static makeBody('), player.indexOf('\n  }\n', player.indexOf('  private static makeBody(')));
  const ctor = harness.slice(harness.indexOf('  constructor(physics: Physics) {'), harness.indexOf('this.controller = controller;', harness.indexOf('  constructor(physics: Physics) {')));
  const lines = [/createCollider\(RAPIER\.ColliderDesc\.capsule\(([^)]*\)\.setTranslation\([^)]*\)\.setSolverGroups\([^)]*\))/,/createCharacterController\(([^)]*)\)/, /enableAutostep\(([^)]*)\)/, /setMaxSlopeClimbAngle\(([^;]*)\);/, /setMinSlopeSlideAngle\(([^;]*)\);/, /enableSnapToGround\(([^)]*)\)/, /setCharacterMass\(([^)]*)\)/];
  const pairs = lines.map((re) => [(makeBody.match(re) ?? [])[1] ?? '?', (ctor.match(re) ?? [])[1] ?? '!']);
  ok(pairs.every(([a, b]) => a === b), `the harness's capsule and controller are made with the player's own lines (${pairs.map(([a]) => a.slice(0, 40)).join(' | ')})`);
  // Cases A and C make their capsule with `mover` below, by the same lines: every controller setting of the
  // player's, in its order, the push alone left to the case. And the sizes those lines name are the player's.
  const own = readFileSync(new URL(import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const from = own.search(/^function mover\(/m);
  const moverText = own.slice(from, own.indexOf('\n}\n', from));
  const players = moverText.slice(moverText.indexOf('if (players) {'), moverText.indexOf('return { body, collider, c: controller };'));
  const moverPairs = lines.map((re) => [(makeBody.match(re) ?? [])[1] ?? '?', (players.match(re) ?? [])[1] ?? '!']);
  const settings = (text: string) => [...text.matchAll(/\bcontroller\.(\w+\([^;]*\));/g)].map((m) => m[1]).filter((s) => !s.startsWith('setApplyImpulsesToDynamicBodies('));
  ok(from >= 0 && moverPairs.every(([a, b]) => a === b) && settings(players).length > 0 && settings(makeBody).join(' | ') === settings(players).join(' | '), `cases A and C's capsule and controller are made with the player's own lines too (${settings(players).length} controller settings, the push the case's)`);
  const size = (name: string) => Number(new RegExp(`const ${name} = ([\\d.]+);`).exec(player)?.[1]);
  ok(size('CAPSULE_RADIUS') === CAPSULE_RADIUS && size('STAND_HALF_HEIGHT') === STAND_HALF_HEIGHT, `and the sizes those lines name are the player's own (radius ${CAPSULE_RADIUS} m, half height ${STAND_HALF_HEIGHT} m)`);
  ok(/controller\.setApplyImpulsesToDynamicBodies\(Player\.pushBodies\);/.test(makeBody) && /static pushBodies = false;/.test(player), 'the player\'s push is off, read from `Player.pushBodies`');
  const knob = player.slice(player.indexOf('  setPushBodies(on: boolean): void {'), player.indexOf('\n  }\n', player.indexOf('  setPushBodies(on: boolean): void {')));
  ok(/this\.controller\.setApplyImpulsesToDynamicBodies\(on\);/.test(knob), "and `__debug.pushBodies(true)` is the controller's own setter, which case D calls on the harness's controller");
}

/** A closed box of twelve triangles about its own centre, cleaned and flagged as every trimesh in the game is. */
function boxMesh(hx: number, hy: number, hz: number): { vertices: Float32Array; indices: Uint32Array } {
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
  return { vertices: clean.vertices, indices: clean.indices };
}

/** What one case did: clean to its end, or the frame the engine panicked at and what it said. */
interface Outcome {
  name: string;
  frames: number;
  /** Where it panicked: in the controller's move (`computeColliderMovement`), in the world's step, or in the frame as a whole (case D). */
  panic: { frame: number; message: string; engine: boolean; where: string } | null;
  /** The fastest the pushed body (or bodies) moved, m/s. */
  pushed: number;
  /** The highest the capsule's feet stood while grounded over the body's top, or NaN where it never did. */
  stoodAt: number;
  /** The least and most z the figure stood at on that top: whether it crossed from one collider onto the other. */
  span: [number, number];
  /** Whether a call into the world still answered after the case (a later step). */
  after: string;
}

function say(o: Outcome): void {
  const what = o.panic ? `PANIC at frame ${o.panic.frame} in ${o.panic.where} ("${o.panic.message.slice(0, 80)}"${o.panic.engine ? ', the engine\'s' : ''})` : `clean through ${o.frames} frames`;
  console.log(`case ${o.name} on @dimforge/rapier3d-compat ${engine}: ${what}; the body pushed to ${o.pushed.toFixed(2)} m/s at most; stood on its top at ${Number.isNaN(o.stoodAt) ? 'never' : `y ${o.stoodAt.toFixed(2)}, z ${o.span[0].toFixed(2)} to ${o.span[1].toFixed(2)}`}; afterwards ${o.after}`);
}

/** The game's own world settings, read off a world the game's wrapper makes rather than written out here. */
const GAME_WORLD = Physics.local(GRAVITY).world;

/**
 * A bare world of this engine with the game's gravity, fixed step and solver passes (`GAME_WORLD`), stepped raw
 * with a queue and hooks of its own, so a panic is met in the call that throws it rather than caught by the wrapper.
 */
function bareWorld(): { world: RAPIER.World; step: () => void } {
  const world = new RAPIER.World(GAME_WORLD.gravity);
  world.timestep = GAME_WORLD.timestep;
  world.integrationParameters.numSolverIterations = GAME_WORLD.integrationParameters.numSolverIterations;
  const events = new RAPIER.EventQueue(false);
  const hooks = { filterContactPair: () => RAPIER.SolverFlags.COMPUTE_IMPULSE, filterIntersectionPair: () => true };
  world.createCollider(RAPIER.ColliderDesc.cuboid(100, 1, 100).setTranslation(0, -1, 0).setFriction(0.9));
  return { world, step: () => world.step(events, hooks) };
}

/**
 * A kinematic capsule with a character controller. With `players`, made with `Player.makeBody`'s own lines (pinned
 * at the top), the push alone the case's; without, case B's: a capsule of the player's size with nothing set but a
 * 0.01 offset.
 */
function mover(world: RAPIER.World, x: number, y: number, z: number, players: boolean, push = true): { body: RAPIER.RigidBody; collider: RAPIER.Collider; c: RAPIER.KinematicCharacterController } {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z));
  if (players) {
    const collider = world.createCollider(RAPIER.ColliderDesc.capsule(STAND_HALF_HEIGHT, CAPSULE_RADIUS).setTranslation(0, CAPSULE_RADIUS + STAND_HALF_HEIGHT, 0).setSolverGroups(PLAYER_SOLVER), body);
    const controller = world.createCharacterController(0.04);
    controller.enableAutostep(STEP_UP_REG[0], STEP_UP_REG[1], true);
    controller.setMaxSlopeClimbAngle((55 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((60 * Math.PI) / 180);
    controller.enableSnapToGround(0.35);
    controller.setApplyImpulsesToDynamicBodies(push);
    controller.setCharacterMass(80);
    return { body, collider, c: controller };
  }
  const collider = world.createCollider(RAPIER.ColliderDesc.capsule(STAND_HALF_HEIGHT, CAPSULE_RADIUS).setTranslation(0, CAPSULE_RADIUS + STAND_HALF_HEIGHT, 0), body);
  const c = world.createCharacterController(0.01);
  c.setApplyImpulsesToDynamicBodies(push);
  return { body, collider, c };
}

/** A dynamic body standing on the ground, carrying a closed trimesh per box given (centre and half sizes in the body's frame). */
function trimeshBody(world: RAPIER.World, x: number, y: number, z: number, boxes: number[][], mass: number): RAPIER.RigidBody {
  const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(0.12).setAngularDamping(1.5).setCcdEnabled(true));
  boxes.forEach(([cx, cy, cz, hx, hy, hz], i) => {
    const m = boxMesh(hx, hy, hz);
    const desc = RAPIER.ColliderDesc.trimesh(m.vertices, m.indices, TRIMESH_FLAGS).setTranslation(cx, cy, cz).setFriction(0.4).setRestitution(0.1);
    if (i === 0) desc.setMass(mass);
    else desc.setDensity(0);
    world.createCollider(desc, b);
  });
  return b;
}

function speedOf(b: RAPIER.RigidBody): number {
  const v = b.linvel();
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

/**
 * A bare case's frames: gravity on the capsule's own speed, the controller's move, grounded zeroes the fall, the
 * kinematic body sent there, the world stepped; a throw anywhere ends the case and is kept.
 */
function bareRun(name: string, frames: number, world: RAPIER.World, step: () => void, m: ReturnType<typeof mover>, pushed: RAPIER.RigidBody[], top: number, walk: (f: number) => { x: number; z: number }): Outcome {
  const o: Outcome = { name, frames, panic: null, pushed: 0, stoodAt: Number.NaN, span: [Infinity, -Infinity], after: '' };
  const pos = { ...m.body.translation() };
  let vy = 0;
  let where = '';
  for (let f = 0; f < frames; f++) {
    try {
      const w = walk(f);
      vy -= GRAVITY * FIXED_DT;
      where = "the controller's move";
      m.c.computeColliderMovement(m.collider, { x: w.x, y: vy * FIXED_DT, z: w.z });
      const d = m.c.computedMovement();
      const grounded = m.c.computedGrounded();
      if (grounded) vy = 0;
      pos.x += d.x;
      pos.y += d.y;
      pos.z += d.z;
      m.body.setNextKinematicTranslation(pos);
      where = "the world's step";
      step();
      for (const b of pushed) o.pushed = Math.max(o.pushed, speedOf(b));
      if (grounded && pos.y > top - 0.3) {
        o.stoodAt = Number.isNaN(o.stoodAt) ? pos.y : Math.max(o.stoodAt, pos.y);
        o.span[0] = Math.min(o.span[0], pos.z);
        o.span[1] = Math.max(o.span[1], pos.z);
      }
    } catch (e) {
      o.panic = { frame: f, message: e instanceof Error ? e.message : String(e), engine: isEngineFault(e), where };
      break;
    }
  }
  try {
    step();
    o.after = 'the world still steps';
  } catch (e) {
    o.after = `the world refuses every call ("${(e instanceof Error ? e.message : String(e)).slice(0, 50)}")`;
  }
  return o;
}

const outcomes: Outcome[] = [];

// --- A: one dynamic body, one trimesh, landed on --------------------------------------------------------------
{
  const { world, step } = bareWorld();
  // A hull of 8 by 2 by 12 metres, two tonnes, its top at 2 m.
  const hull = trimeshBody(world, 0, 1, 0, [[0, 0, 0, 4, 1, 6]], 2000);
  for (let i = 0; i < 30; i++) step();
  const m = mover(world, 0, 5, -3, true);
  step();
  // Falls 3 m onto the top, stands, then walks at a run along it and off its far end.
  outcomes.push(bareRun('A (one body, one trimesh, landed on)', 300, world, step, m, [hull], 2, (f) => ({ x: 0, z: f >= 60 ? 5.5 * FIXED_DT : 0 })));
}

// --- B: #1027's shape ----------------------------------------------------------------------------------------
{
  const { world, step } = bareWorld();
  const left = trimeshBody(world, 0, 0.5, 0, [[0, 0, 0, 0.5, 0.5, 0.5]], 10);
  const right = trimeshBody(world, 0.9, 0.5, 0, [[0, 0, 0, 0.5, 0.5, 0.5]], 10);
  const m = mover(world, -2, 0, 0, false);
  step();
  outcomes.push(bareRun("B (#1027's two overlapping trimesh bodies, walked into)", 120, world, step, m, [left, right], 1, () => ({ x: 0.05, z: 0 })));
}

// --- C: one body, two overlapping trimeshes, landed on ----------------------------------------------------------
{
  const { world, step } = bareWorld();
  const hull = trimeshBody(
    world,
    0,
    1,
    0,
    [
      [0, 0, -2.75, 4, 1, 3.5],
      [0, 0, 2.75, 4, 1, 3.5],
    ],
    2000,
  );
  for (let i = 0; i < 30; i++) step();
  const m = mover(world, 0, 5, -3, true);
  step();
  outcomes.push(bareRun('C (one body, two overlapping trimeshes, landed on)', 300, world, step, m, [hull], 2, (f) => ({ x: 0, z: f >= 60 ? 5.5 * FIXED_DT : 0 })));
}

// --- C's two controls: the same with the push off, and with the two trimeshes edge to edge rather than overlapping ---
for (const [name, boxes, push] of [
  [
    'C0 (as C, the push off)',
    [
      [0, 0, -2.75, 4, 1, 3.5],
      [0, 0, 2.75, 4, 1, 3.5],
    ],
    false,
  ],
  [
    'C2 (as C, the two trimeshes edge to edge, not overlapping)',
    [
      [0, 0, -3, 4, 1, 3],
      [0, 0, 3, 4, 1, 3],
    ],
    true,
  ],
] as [string, number[][], boolean][]) {
  const { world, step } = bareWorld();
  const hull = trimeshBody(world, 0, 1, 0, boxes, 2000);
  for (let i = 0; i < 30; i++) step();
  const m = mover(world, 0, 5, -3, true, push);
  step();
  outcomes.push(bareRun(name, 300, world, step, m, [hull], 2, (f) => ({ x: 0, z: f >= 60 ? 5.5 * FIXED_DT : 0 })));
}

// --- D: the harness's frame on a made-up hull built through the game's own `Vehicle` ----------------------------------
async function onShip(fps: number): Promise<Outcome> {
  const physics = await Physics.create();
  flatGround(physics, 0);
  // A made-up hull of two overlapping meshes, 8 by 2 by 12 metres: the game builds a hull's collision from its meshes'
  // own triangles, cleaned and flagged, on the hull's dynamic body (`Vehicle.hullColliders`).
  const model = new THREE.Group();
  for (const z of [-2.75, 2.75]) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(8, 2, 7), new THREE.MeshBasicMaterial());
    mesh.position.set(0, 1, z);
    model.add(mesh);
  }
  const spec = specFor('ship', 'test', 'a made-up hull', { min: [-4, 0, -6], max: [4, 2, 6] });
  const scene = new THREE.Scene();
  const ship = new Vehicle(spec, model, physics, scene, 0, 0.2, 0, 0);
  const groundAt = () => 0;
  physics.stepOnce();
  const dt = 1 / fps;
  // Let the hull come to rest on its own first.
  for (let i = 0; i < 2 * fps; i++) {
    ship.update(dt, physics, null, groundAt);
    physics.step(dt);
  }
  const body = new TestBody(physics);
  body.beforeStep = (d) => ship.update(d, physics, null, groundAt);
  body.controller.setApplyImpulsesToDynamicBodies(true);
  const hullTop = ship.pos.y + 2;
  // Forward at heading nought is toward -z: from +3 the run crosses from the after mesh onto the fore one (they meet at z 0).
  body.place(0, hullTop + 3, 3);
  const frames = Math.round(5 * fps);
  const o: Outcome = { name: `D (the harness's frame on a made-up two-mesh Vehicle hull, ${fps} fps)`, frames, panic: null, pushed: 0, stoodAt: Number.NaN, span: [Infinity, -Infinity], after: '' };
  for (let f = 0; f < frames; f++) {
    try {
      // Falls onto the top, stands a second, then runs along it and off its far end.
      if (f === Math.round(1.5 * fps)) body.key('KeyW', true);
      body.frame(dt);
      o.pushed = Math.max(o.pushed, speedOf(ship.body));
      if (body.grounded && body.pos.y > hullTop - 0.3) {
        o.stoodAt = Number.isNaN(o.stoodAt) ? body.pos.y : Math.max(o.stoodAt, body.pos.y);
        o.span[0] = Math.min(o.span[0], body.pos.z);
        o.span[1] = Math.max(o.span[1], body.pos.z);
      }
    } catch (e) {
      o.panic = { frame: f, message: e instanceof Error ? e.message : String(e), engine: isEngineFault(e), where: 'the frame' };
      break;
    }
    if (physics.broken) {
      o.panic = { frame: f, message: physics.broken.message, engine: true, where: "the world's step" };
      break;
    }
  }
  o.after = physics.broken ? 'the world is called broken' : physics.answers() ? 'the world still answers' : 'the world does not answer';
  return o;
}
// At the four rates the movement suites hold to: the figure's frame is the rate, the engine's step stays 1/60 s.
for (const fps of [30, 60, 144, 240]) outcomes.push(await onShip(fps));

for (const o of outcomes) say(o);

// On the engine the game ships, every case steps clean, and the figure really did stand on each landed-on top.
for (const o of outcomes) ok(o.panic === null, `${o.name}: steps clean on ${engine}${o.panic ? ` (it panicked at frame ${o.panic.frame}: "${o.panic.message.slice(0, 60)}")` : ''}`);
for (const o of outcomes.filter((x) => !x.name.startsWith('B'))) ok(!Number.isNaN(o.stoodAt), `${o.name}: the figure stood on the body's top (y ${o.stoodAt.toFixed(2)}), so the push met the trimesh it landed on`);
for (const o of outcomes.filter((x) => x.name.startsWith('C') || x.name.startsWith('D'))) ok(o.span[0] < -0.5 && o.span[1] > 0.5, `${o.name}: and it crossed from one of the body's trimeshes onto the other (stood from z ${o.span[0].toFixed(2)} to ${o.span[1].toFixed(2)}, their seam at 0)`);
ok(outcomes.some((o) => o.pushed > 0.01), 'and the push really reached a body: something was moved by it');

console.log(`\n${checks} checks passed`);
