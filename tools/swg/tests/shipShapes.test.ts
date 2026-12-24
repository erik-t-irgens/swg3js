// What a ship meets the world with (src/vehicles/vehicle.ts, `HULL_RULE` in src/vehicles/hullRule.ts, the groups in
// src/core/physics.ts): its full model for people, shots, blades and the camera, a few simple parts for walls and other ships,
// and no walls at all while it stands where it was left.
//
// The fault it ends: one big ship parked on a town's square took the game from 120 frames a second to 30, because a hull laid
// over a building was hundreds of triangles against thousands, worked out again every step, for a ship nobody was flying. The
// old way is one switch away, so each part below runs both: the old way must show the fault, or the test proves nothing.
//
// The yard's own hulls and walls are made up. Where this checkout has converted ships (`assets-private/`), the same is asked of
// them, put together by the game's own garage, over the real buildings of a town.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { DEFAULT_SOLVER, Group, HULL_SOLVER, ON_FOOT_SOLVER, PLAYER_SOLVER, Physics, RAPIER, STILL, TRIMESH_FLAGS, WALK_THROUGH_SOLVER, defaultGroups, groups } from '../../../src/core/physics.ts';
import { partnerLoss } from '../../../src/space/shipDamage.ts';
import { bumpKind } from '../../../src/vehicles/bumpView.ts';
import { cellIndexOf } from '../../../src/vehicles/cells.ts';
import { HULL_RULE } from '../../../src/vehicles/hullRule.ts';
import { BODY_SPEED_CAP, vehicleOfCollider, type Vehicle } from '../../../src/vehicles/vehicle.ts';
import { DT, HAVE_SHIPS, PUSH, ROOT, Yard, building, carrier, dice, fighter, freighter, inside, meet, quiet, ramNose, realGarage, speeder, spire, wallPairs, way } from './hullYard.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const src = (rel: string): string => readFileSync(`${ROOT}/${rel}`, 'utf8').replace(/\r\n/g, '\n');
const n2 = (n: number): string => n.toFixed(2);

await Physics.create();

// ---- 1: who meets whom ----------------------------------------------------------------------------
{
  const y = new Yard();
  way('new');
  const a = y.put(freighter());
  const b = y.put(freighter(), 60);
  const w = y.physics.world;
  const said = (d: RAPIER.ColliderDesc, body?: RAPIER.RigidBody): number => w.createCollider(d, body).collisionGroups();
  const ball = (): RAPIER.ColliderDesc => RAPIER.ColliderDesc.ball(0.5).setTranslation(0, 500, 0);
  const moving = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 600, 0));
  const walked = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 700, 0));
  const fixed = w.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, 800, 0));
  const skin = inside(a).skins[0].collisionGroups();
  const outline = inside(a).solids[0].collisionGroups();
  const still = {
    'a building seen from outside': STILL.outside,
    'a tree or a rock': y.physics.createStaticCylinder(0, 0, 200, 1, 2)!.collisionGroups(),
    'a rock of its own shape': y.physics.createStaticPart({ kind: 'box', x: 0, y: 0, z: 210, hx: 1, hy: 1, hz: 1, qy: 0, qw: 1 } as never)!.collisionGroups(),
    'a thing somebody forgot to give groups': said(ball()),
    'the same on a body that stands still': said(ball(), fixed),
  };
  const movers = { 'a person': said(ball(), walked), 'a creature, a corpse or a thrown ball': said(ball(), moving), 'a crate': groups(Group.exterior | Group.prop, Group.all) };
  const ground = y.physics.createHeightfield(-8, -8, 16, 4, new Float32Array(25)).collisionGroups();
  for (const [what, g] of Object.entries(still)) ok(meet(outline, g) && !meet(skin, g), `1: ${what} meets a ship's outline and not its full model`);
  for (const [what, g] of Object.entries(movers)) ok(meet(skin, g) && !meet(outline, g), `1: ${what} meets a ship's full model and not its outline`);
  ok(!meet(outline, ground) && !meet(skin, ground), '1: the ground meets neither, as it never did: a ship stands on its springs or its gear');
  ok(meet(outline, inside(b).solids[0].collisionGroups()) && !meet(skin, inside(b).skins[0].collisionGroups()) && !meet(skin, outline), "1: two ships meet by their outlines, and an outline never meets a full model");
  ok(Object.values(movers).every((g) => Object.values(still).every((s) => meet(g, s))) && meet(groups(Group.exterior | Group.prop, Group.all), groups(Group.exterior | Group.prop, Group.all)), '1: people, creatures and crates meet everything that stands still, and crates one another, as before');
  ok((Group.all & (Group.solid | Group.prop | Group.bulk | Group.shell | Group.stood)) === 0 && !meet(groups(Group.all, Group.all), outline), "1: a lookup that names 'all' cannot see an outline");
  ok(!meet(groups(Group.all, Group.all & ~(Group.terrain | Group.exterior)), movers['a crate']), '1: and from inside a room a crate lying outside is still not found');
  ok(defaultGroups(undefined) === STILL.any && defaultGroups(fixed) === STILL.any && defaultGroups(moving) === groups(Group.all, Group.all), '1: a shape made with nothing said is a wall where it stands still, and never meets an outline where it moves');
  const push = (d: RAPIER.ColliderDesc): number => w.createCollider(d, moving).solverGroups();
  ok(inside(a).skins.every((c) => c.solverGroups() === HULL_SOLVER) && !meet(HULL_SOLVER, ON_FOOT_SOLVER) && meet(ON_FOOT_SOLVER, DEFAULT_SOLVER), '1: nobody on foot pushes a ship, and pushes everything else as before');
  ok(push(ball()) === DEFAULT_SOLVER && [DEFAULT_SOLVER, PLAYER_SOLVER, WALK_THROUGH_SOLVER].every((g) => meet(HULL_SOLVER, g)), '1: a creature, a crate, a corpse and the player still push one');
  y.physics.markWalkThrough(inside(a).skins[0], true);
  const ridden = inside(a).skins[0].solverGroups();
  y.physics.markWalkThrough(inside(a).skins[0], false);
  ok(!meet(ridden, PLAYER_SOLVER) && !meet(ridden, ON_FOOT_SOLVER) && inside(a).skins[0].solverGroups() === HULL_SOLVER, '1: a ship a rope has ridden is still one nobody on foot pushes');
  // The weight: all of it on the outline, and the same as the old way's to the gram, so nothing flies or rides differently.
  way('old');
  const old = y.put(freighter(), 120);
  y.physics.stepOnce();
  const ia = a.body.principalInertia();
  const io = old.body.principalInertia();
  ok(Math.abs(a.body.mass() - old.body.mass()) < 0.5 && Math.abs(ia.x - io.x) < io.x * 1e-4 && Math.abs(ia.y - io.y) < io.y * 1e-4 && Math.abs(ia.z - io.z) < io.z * 1e-4, `1: the ship weighs and turns as it did (${a.body.mass().toFixed(0)} kg)`);
  ok(inside(old).solids.length === 0 && inside(old).ownHull.length === 4 && inside(a).skins.length === 4 && inside(a).solids.length >= 1, '1: the old way is one switch away: one shape that meets everything');
  ok(inside(a).solids.every((c) => y.physics.isOutline(c.handle) && vehicleOfCollider(c.handle) === a && !a.colliderHandles.includes(c.handle)), '1: an outline is known for one by its handle, and is not among the shapes a shot can find');
  const left = y.physics.outlineCount();
  ok(left === inside(a).solids.length + inside(b).solids.length, '1: only the new way has outlines');
  y.free();
}

// ---- 2: nothing still is left on a filter that would let a ship through ------------------------------
{
  const files = readdirSync(`${ROOT}/src`, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\\/g, '/'));
  const wrong: string[] = [];
  // Two make worlds of their own, a ship's rooms and a thing's top one walks on, where no outline can ever be.
  const apart = ['vehicles/interior.ts', 'vehicles/surfaceRoom.ts'];
  for (const f of files) {
    if (apart.includes(f)) continue;
    const text = src(`src/${f}`);
    // `Group.exterior` or `Group.interior` as what a shape IS, with `Group.all` as what it takes: a wall no outline meets.
    for (const m of text.matchAll(/groups\(\s*Group\.(?:exterior|interior)[^,)]*,\s*(?:Group\.all|0xf83f)\s*\)/g)) if (!m[0].includes('Group.prop')) wrong.push(`${f}: ${m[0]}`);
  }
  ok(files.length > 200 && wrong.length === 0, `2: no still thing in the game's ${files.length} files is made with a filter that leaves outlines out ${wrong.join('; ')}`);
}

// ---- 3: a parked ship costs nothing -------------------------------------------------------------------
{
  const cost = (now: 'old' | 'new'): { ms: number; pairs: number; still: boolean } => {
    way(now);
    const y = new Yard();
    const v = y.put(freighter());
    y.town();
    y.land(v);
    y.run(0.3);
    const t0 = performance.now();
    y.run(1);
    const ms = (performance.now() - t0) / 60;
    const out = { ms, pairs: wallPairs(y.physics, v), still: v.hasLetGo };
    y.free();
    return out;
  };
  cost('old');
  const old = cost('old');
  const now = cost('new');
  ok(old.pairs > 0 && old.ms > 0.05, `3: the old way, a ship down among walls pays for them every step (${old.pairs} touching, ${old.ms.toFixed(3)} ms a step)`);
  ok(now.still && now.pairs === 0, '3: the new way it stands still and touches none of them');
  ok(now.ms < Math.max(0.05, old.ms / 4), `3: and costs next to nothing (${now.ms.toFixed(3)} ms a step, held to 0.05)`);

  // Two hulls one inside the other.
  const two = (w: 'old' | 'new'): number => {
    way(w);
    const y = new Yard();
    const a = y.put(freighter());
    const b = y.put(freighter(), 4, 3, 0.7);
    for (const v of [a, b]) v.hold(null, v.pos.clone(), v.quaternion(new THREE.Quaternion()));
    y.run(1.5);
    const t0 = performance.now();
    y.run(1);
    const ms = (performance.now() - t0) / 60;
    let met = 0;
    for (const c of inside(a).solids) y.physics.world.contactPairsWith(c, (o) => y.physics.world.contactPair(c, o, (m) => (met += m.numContacts())));
    if (w === 'new') ok(met === 0, '3: two ships left standing one inside the other do not touch at all');
    y.free();
    return ms;
  };
  two('old');
  const o2 = two('old');
  const w2 = two('new');
  ok(w2 < Math.max(0.05, o2 / 10), `3: and cost ${w2.toFixed(3)} ms a step (held to 0.05; the old way ${o2.toFixed(3)})`);
}

// ---- 4: when a hull lets go ---------------------------------------------------------------------------
{
  way('new');
  const y = new Yard();
  const s = y.put(freighter());
  const bike = y.put(speeder(), 40, 0, 0, 'speederbike');
  const animal = y.put({ model: new THREE.Group(), bounds: speeder().bounds }, -40, 0, 0, 'ground', true);
  let first = -1;
  let t = 0;
  y.run(4, null, null, () => {
    t += DT;
    if (first < 0 && s.hasLetGo) first = t;
  });
  ok(first >= HULL_RULE.stillAfter - 0.02 && s.hasLetGo && bike.hasLetGo, `4: a ship and a speeder left on their springs let go of the walls once they have kept their place (${n2(first)} s)`);
  const left = s.pos.clone();
  const faced = s.heading;
  let stirred = 0;
  y.run(120, null, null, () => {
    if (!s.hasLetGo) stirred++;
  });
  ok(stirred === 0 && s.pos.distanceTo(left) < 5e-3 && Math.abs(s.heading - faced) < 1e-3, `4: and two minutes on it is where it was and has not taken hold again (${(s.pos.distanceTo(left) * 1000).toFixed(1)} mm)`);
  ok(!animal.hasLetGo && inside(animal).solids.length === 0, '4: an animal keeps the one shape it had, and its walls');
  y.step(PUSH, s);
  ok(!s.hasLetGo && s.shapeReport().walls === 'met', '4: a drive given is felt the same step');
  y.run(0.5, PUSH, s);
  ok(!s.hasLetGo, '4: a ship being driven never lets go');
  y.free();

  // On the move, held by something that moves, in a jump, on water: never.
  const u = new Yard();
  const v = u.put(freighter());
  const frame = new THREE.Matrix4();
  v.hold(frame, v.pos.clone(), new THREE.Quaternion());
  u.run(3);
  ok(!v.hasLetGo, '4: a ship held to something that can move keeps its walls');
  v.hold(null, v.pos.clone(), new THREE.Quaternion(), 5);
  u.run(3);
  ok(!v.hasLetGo, '4: so does one carried along a path');
  v.hold(null, v.pos.clone(), new THREE.Quaternion(), 0);
  u.run(3);
  ok(v.hasLetGo, '4: one held still at a dock that cannot move lets go');
  v.release(null);
  ok(!v.hasLetGo, '4: and has its walls back as it is let go');
  v.space = true;
  v.landed = true;
  inside(v).landedOn = u.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicVelocityBased());
  u.step();
  ok(!v.hasLetGo, '4: a ship set down on something that moves in space keeps its walls');
  inside(v).landedOn = u.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  u.step();
  ok(v.hasLetGo, '4: on something fixed it lets go');
  u.free();

  // In a room, and through a jump, both shapes' groups follow.
  const r = new Yard();
  const g = r.put(freighter());
  const filters = (): number[] => [inside(g).skins[0].collisionGroups(), inside(g).solids[0].collisionGroups()];
  const crate = groups(Group.exterior | Group.prop, Group.all);
  g.setInRoom(true);
  ok(filters().every((f) => !meet(f, STILL.outside)) && meet(filters()[1], STILL.room) && !meet(filters()[0], crate), "4: in a building's room a ship meets the room and nothing of the outside");
  g.setGhost(true);
  ok(filters().every((f) => f === 0), '4: in a jump it meets nothing at all');
  g.setInRoom(false);
  g.setGhost(false);
  ok(meet(filters()[1], STILL.outside) && meet(filters()[0], crate), '4: and after the jump it meets what it stands among then');
  g.setInRoom(true);
  g.setInRoom(false);
  r.land(g);
  const moving = r.put(freighter(), 200);
  const going = inside(moving).solids[0].collisionGroups();
  ok(g.hasLetGo && !meet(filters()[1], STILL.any) && meet(filters()[1], going) && !meet(filters()[1], filters()[1]), '4: down and still, its outline meets the outline of a ship on the move alone: no wall, and no other ship that stands still');
  moving.setInRoom(true);
  ok(meet(filters()[1], inside(moving).solids[0].collisionGroups()) && !meet(filters()[1], inside(moving).skins[0].collisionGroups()), '4: and of one on the move in a building');
  g.setGhost(true);
  g.setGhost(false);
  ok(!meet(filters()[1], STILL.outside), '4: a jump in between does not give a still ship walls it had let go of');
  r.free();
}

// ---- 5: every way of moving a still ship takes hold of the walls first ----------------------------------
{
  way('new');
  const NEAR = 4;
  const front = freighter().bounds.max[2];
  /** What was done to it: `aim` metres a second toward a wall a few metres off its nose, by one of the game's own ways. */
  type Shove = (y: Yard, v: Vehicle) => void;
  const kick = (y: Yard, v: Vehicle, up: number, on: number): void => v.body.applyImpulse({ x: 0, y: up * v.body.mass(), z: on * v.body.mass() }, true);
  const shoves: Record<string, Shove> = {
    "the Force's push and wave (jedi.ts, forceWaveKnock.ts)": (y, v) => {
      v.takeHold();
      kick(y, v, 4, 9);
    },
    "a hunter's rope and blast (bountyHunter.ts)": (y, v) => {
      v.takeHold();
      kick(y, v, 3, 6);
    },
    "a grapple line's pull (pulled)": (_y, v) => v.pulled({ x: 0, y: 0, z: 12 * v.body.mass() }, v.pos),
    'the console letting it drift (main.ts)': (_y, v) => {
      v.takeHold();
      v.body.setLinvel({ x: 0, y: 0, z: 8 }, true);
    },
  };
  for (const down of [true, false]) {
    const how = down ? 'down on its gear' : 'left on its springs';
    for (const [what, shove] of Object.entries(shoves)) {
      const y = new Yard();
      const v = y.put(freighter());
      if (down) y.land(v);
      else y.run(2.5);
      const was = v.hasLetGo;
      const from = v.pos.z;
      y.wall(from + front + NEAR);
      shove(y, v);
      const walls = !v.hasLetGo;
      let far = 0;
      y.run(12, null, null, () => (far = Math.max(far, v.pos.z - from)));
      ok(was && walls && far > 1 && far < NEAR + 0.6, `5: ${what}, ${how}: it moves (${n2(far)} m) and the wall ${NEAR} m off stops it`);
      ok(v.hasLetGo && v.landed === down, `5: ... and stands still again where it stopped${down ? ', down on its gear' : ''}`);
      y.free();
    }
  }

  // A drive, a lift-off, a launch, a teleport, a turn, a release: each leaves it with its walls, and moved.
  const moves: Record<string, (y: Yard, v: Vehicle) => void> = {
    'a drive given (the throttle)': (y, v) => y.step(PUSH, v),
    'liftOff': (_y, v) => v.liftOff(),
    'launch': (_y, v) => v.launch(30),
    'teleport': (_y, v) => v.teleport(new THREE.Vector3(0, 40, -50), new THREE.Quaternion(), 25),
    'faceHeading': (_y, v) => v.faceHeading(1),
    'rightSelf': (_y, v) => v.rightSelf(),
  };
  for (const down of [true, false]) {
    for (const [what, move] of Object.entries(moves)) {
      if (what === 'rightSelf' && down) continue;
      const y = new Yard();
      const v = y.put(freighter());
      if (down) y.land(v);
      else y.run(2.5);
      const was = v.hasLetGo;
      const from = v.pos.clone();
      const turned = v.heading;
      move(y, v);
      const walls = !v.hasLetGo && meet(inside(v).solids[0].collisionGroups(), STILL.outside);
      const began = v.pos.clone();
      const wall = began.z + front + 30;
      y.wall(wall, 1, 400, 200);
      let far = -Infinity;
      let let_go = 0;
      y.run(5, PUSH, v, () => {
        far = Math.max(far, v.pos.z);
        if (v.hasLetGo) let_go++;
      });
      ok(was && walls && (began.distanceTo(from) > 0.001 || v.heading !== turned) && v.pos.distanceTo(from) > 1, `5: ${what}, ${down ? 'down on its gear' : 'left on its springs'}: walls again at once, and it moves (${n2(v.pos.distanceTo(from))} m)`);
      ok(let_go === 0 && far < wall, `5: ... and flown on at a wall it is stopped there (${n2(wall - far)} m short, its nose ${n2(front)} m ahead)`);
      y.free();
    }
  }

  // The lines that shove a vehicle from outside its own file each ask for its walls first.
  const before = (file: string, shove: RegExp, lines: number): boolean => {
    const text = src(file).split('\n');
    const at = text.flatMap((l, i) => (shove.test(l) ? [i] : []));
    return at.length > 0 && at.every((i) => text.slice(Math.max(0, i - lines), i).some((l) => /\.(takeHold(\?\.)?|liftOff)\(\)/.test(l)));
  };
  ok(before('src/combat/bountyHunter.ts', /\bsp\.body\.applyImpulse\(/, 3), "5: a hunter's rope and blast ask for the walls first");
  ok(before('src/combat/jedi.ts', /\bsp\.body\.applyImpulse\(/, 3), "5: so do the Force's push and repulse");
  ok(before('src/combat/forceWaveKnock.ts', /if \(repulse\) sp\.body\.applyImpulse\(/, 3), '5: so does the wave');
  ok(before('src/main.ts', /\bv\.body\.setTranslation\(/, 3) && before('src/main.ts', /\bv\.body\.setGravityScale\(/, 3), "5: and the console's lift and drift");
}

// ---- 6: a still ship and something strong ---------------------------------------------------------------
{
  /** Fly one ship into another that was left there, `down` on its gear or on its springs, with a wall behind it. */
  const ram = (now: 'old' | 'new', down: boolean, speed: number, wallOff: number | null): { moved: number; past: number; hurt: number; downAgain: boolean; still: boolean } => {
    way(now);
    const y = new Yard();
    const left = y.put(freighter());
    if (down) y.land(left);
    else y.run(2.5);
    const from = left.pos.clone();
    const nose = freighter().bounds.max[2];
    if (wallOff !== null) y.wall(from.z + nose + wallOff);
    const by = y.put(freighter(), 0, -70);
    by.teleport(new THREE.Vector3(0, left.pos.y + 0.5, -60), new THREE.Quaternion(), speed);
    by.launch(speed);
    const hp = left.hp;
    let past = 0;
    y.run(8, { ...PUSH, throttle: 0 }, by, () => {
      past = Math.max(past, left.pos.z - from.z);
      if (by.hp <= 0) by.hp = 1;
    });
    const out = { moved: left.pos.distanceTo(from), past, hurt: hp - left.hp, downAgain: left.landed, still: left.hasLetGo };
    y.free();
    return out;
  };
  const old = ram('old', true, 40, null);
  const now = ram('new', true, 40, null);
  ok(old.moved < 0.05, `6: the old way a ship down on its gear was not moved by one flown into it at 40 m/s (${n2(old.moved)} m)`);
  ok(now.moved > 0.5 && now.downAgain && now.still, `6: the new way it is pushed (${n2(now.moved)} m), and stands still again where it stops`);
  ok(now.hurt > 0 && Math.abs(now.hurt - old.hurt) < Math.max(20, old.hurt * 0.6), `6: and is hurt much as before (${n2(now.hurt)} of 100, the old way ${n2(old.hurt)})`);
  const walled = ram('new', true, 40, 1);
  ok(walled.past < 1.6, `6: with a wall a metre behind it, it stops at the wall (${n2(walled.past)} m)`);
  const springs = ram('new', false, 40, 1);
  ok(springs.past < 1.6, `6: so does one left on its springs (${n2(springs.past)} m)`);

  // Something shoves it that asked for nothing: it has its walls back once it has stirred.
  way('new');
  const y = new Yard();
  const v = y.put(freighter());
  y.run(2.5);
  const from = v.pos.z;
  y.wall(from + freighter().bounds.max[2] + 1);
  let far = 0;
  v.body.applyImpulse({ x: 0, y: 0, z: 6 * v.body.mass() }, true);
  y.run(5, null, null, () => (far = Math.max(far, v.pos.z - from)));
  ok(far > 0.2 && far < 1.4, `6: a shove from something that never asked still does not put it through the wall a metre off (${n2(far)} m)`);
  y.free();
}

// ---- 6b: a blow between two ships is charged whole --------------------------------------------------------
{
  // Two outlines meet part by part: a first step may take a few metres a second and a later one most of the speed. The one that
  // flies has a sloped ramp ahead of its block, so it does just that, a step later or, with the ramp carried out ahead as a
  // wing's guns are, a tenth of a second later. From two dozen places a little apart, what each ship is hurt for is held to what
  // the engine really took off the one that flew, for as long as the hit test itself is not listening.
  way('new');
  const LOTS = 1e6;
  for (const gap of [0, 8]) {
    let met = 0;
    let split = 0;
    let late = 0;
    let worst = 0;
    let worstLeft = 0;
    let least = Infinity;
    let most = 0;
    for (let i = 0; i < 24; i++) {
      const roll = dice(i + 1);
      const y = new Yard();
      const left = y.put(freighter());
      y.land(left);
      const by = y.put(ramNose(gap), 0, -90);
      // No drag of the air, so whatever its speed changes by is the other ship's doing.
      by.body.setLinearDamping(0);
      by.teleport(new THREE.Vector3((roll() - 0.5) * 14, left.pos.y + roll(), -19 - gap - roll()), new THREE.Quaternion(), 60);
      by.launch(60);
      by.hp = left.hp = LOTS;
      const flew = new THREE.Vector3();
      let took = 0;
      let next = 0;
      let first = 0;
      let after = 0;
      let hurt = 0;
      let hurtLeft = 0;
      let last = 0;
      y.run(0.8, { ...PUSH, throttle: 0 }, by, () => {
        // The pause is 24 steps long: a touch after it is another blow, and so is the ground.
        if (by.hp === LOTS || after >= 24 || !by.airborne) return;
        if (!after) {
          flew.copy(inside(by).commanded);
          first = by.justHit;
        } else if (by.justHit > 0) last = after;
        took = Math.max(took, first, next);
        hurt = (LOTS - by.hp) / 4 + 5;
        hurtLeft = (LOTS - left.hp) / 4 + 5;
        after++;
        // What the engine has taken by the end of this step, which the ship reads on its next one.
        const v = by.body.linvel();
        next = Math.hypot(flew.x - v.x, flew.y - v.y, flew.z - v.z);
      });
      const lostByIt = partnerLoss(took, by.body.mass(), left.body.mass());
      y.free();
      if (!first) continue;
      met++;
      if (last > 0) split++;
      if (last > 3) late++;
      worst = Math.max(worst, Math.abs(hurt - took));
      worstLeft = Math.max(worstLeft, Math.abs(hurtLeft - lostByIt));
      least = Math.min(least, took);
      most = Math.max(most, took);
    }
    const how = gap ? ' with a ramp carried far ahead' : '';
    ok(met >= 18 && split >= 12 && (!gap || late >= 6), `6: flown${how} at 60 m/s into one left standing, from 24 places: ${met} met it, ${split} of them over more than one step, ${late} over more than three`);
    ok(worst < 2.5, `6: and it is hurt for all that took off it, ${n2(least)} to ${n2(most)} m/s, to within ${n2(worst)}`);
    ok(worstLeft < 2.5, `6: and the one it struck for all of its own share by their weights, to within ${n2(worstLeft)}`);
  }
  // What it runs into on the way, a wall or a rock, is not the other ship's doing: neither is hurt for that.
  const y = new Yard();
  const by = y.put(ramNose());
  const other = y.put(freighter(), 80);
  by.teleport(new THREE.Vector3(0, 8, 0), new THREE.Quaternion(), 60);
  by.launch(60);
  y.wall(14);
  y.step();
  const it = inside(by);
  it.blowWith = other;
  it.blowTaken = 8;
  it.hitCooldown = 0.4;
  it.commanded.set(0, 0, 68);
  it.blowSeen.set(0, 0, 60);
  by.hp = other.hp = LOTS;
  let least = 60;
  y.run(0.3, { ...PUSH, throttle: 0 }, by, () => (least = Math.min(least, by.body.linvel().z)));
  ok(least < 10 && by.hp === LOTS && other.hp === LOTS, `6: a wall it bounces into in the same moment is not the other ship's (${n2(least)} m/s left of 60), and hurts it no more than it did`);
  y.free();
}

// ---- 6c: a hull the walls will not let settle ----------------------------------------------------------------
{
  way('new');
  const after = HULL_RULE.wedgedAfter;
  const stood = (rule: number): { y: Yard; v: Vehicle; secs: number } => {
    HULL_RULE.wedgedAfter = rule;
    const y = new Yard();
    const v = y.put(freighter());
    y.cell();
    let secs = -1;
    let t = 0;
    y.run(12, null, null, () => {
      t += DT;
      if (secs < 0 && v.hasLetGo) secs = t;
    });
    HULL_RULE.wedgedAfter = after;
    return { y, v, secs };
  };
  const never = stood(1e9);
  ok(!never.v.hasLetGo && wallPairs(never.y.physics, never.v) > 0, `6: a ship called up among walls closer together than it is wide is pushed about by them for as long as it is there (still touching after 12 s)`);
  never.y.free();
  const { y, v, secs } = stood(after);
  ok(v.hasLetGo && secs < after + 1 && wallPairs(y.physics, v) === 0 && /wedged/.test(v.shapeReport().walls), `6: so after ${n2(secs)} s it stands still where it is, and touches none of them`);
  const at = v.pos.clone();
  y.run(30);
  ok(v.hasLetGo && v.pos.distanceTo(at) < 1e-3, '6: and stays there');
  y.step(PUSH, v);
  ok(!v.hasLetGo && v.body.gravityScale() === 1 && meet(inside(v).solids[0].collisionGroups(), STILL.outside), '6: until somebody flies it: its walls and its weight again at once');
  y.run(0.5, PUSH, v);
  ok(v.pos.distanceTo(at) > 0.05, `6: and it moves (${n2(v.pos.distanceTo(at))} m)`);
  y.free();

  // Slow, with nothing against it: no reason to stand it still in the air.
  const u = new Yard();
  const s = u.put(freighter());
  u.floor = (_x, z) => z * 0.2;
  let early = 0;
  let going = 0;
  u.run(8, null, null, () => {
    const g = s.body.linvel();
    if (Math.sqrt(g.x * g.x + g.y * g.y + g.z * g.z) > 0.05) going++;
    if (/wedged/.test(s.shapeReport().walls)) early++;
  });
  ok(early === 0, `6: a ship drifting on a slope with no wall by it is left to its springs (${(going * DT).toFixed(1)} s of 8 on the move)`);
  u.free();
}

// ---- 7: a landed ship shoved: it skids and is down again --------------------------------------------------
{
  // Over a deck with its edge ahead: wherever it stops with its gear on the deck it is down on the deck, level, though its
  // nose stands out over the drop; past the edge it falls.
  way('new');
  const foot = 4; // The middle of the freighter's underside, along its length; its nose is 13 m ahead of that.
  const shoved = (short: number, high = 20): { off: number; lean: number; down: boolean; past: number } => {
    const y = new Yard();
    const v = y.put(freighter());
    const edge = foot + 100 / 12 + short; // Ten metres a second dragged at six a second goes 100 / 12 m.
    y.deck(0, -60, 60, -60, edge);
    y.floor = () => -high;
    y.land(v);
    const rest = v.pos.y;
    v.takeHold();
    v.body.applyImpulse({ x: 0, y: 0, z: 10 * v.body.mass() }, true);
    y.run(8);
    const out = { off: v.pos.y - rest, lean: THREE.MathUtils.radToDeg(new THREE.Vector3(0, 1, 0).applyQuaternion(v.quaternion(new THREE.Quaternion())).angleTo(new THREE.Vector3(0, 1, 0))), down: v.landed && v.hasLetGo, past: v.pos.z + foot - edge };
    y.free();
    return out;
  };
  for (const short of [11, 7, 3, 0]) {
    const r = shoved(short);
    ok(r.down && r.past < 0 && r.past > -short - 1.5 && Math.abs(r.off) < 0.1 && r.lean < 2, `7: shoved to ${n2(-r.past)} m from a deck's edge, 20 m up, it is down on the deck and level (${n2(r.off)} m, ${n2(r.lean)} degrees)`);
  }
  // A low deck's end falls away over the ship's length as gently as a hill does, and is an edge all the same.
  for (const high of [4, 2]) {
    const r = shoved(3, high);
    ok(r.down && r.past < 0 && Math.abs(r.off) < 0.1 && r.lean < 2, `7: the same on a deck ${high} m up (${n2(r.off)} m, ${n2(r.lean)} degrees)`);
  }
  for (const short of [-3, -5]) {
    const over = shoved(short);
    ok(over.down && over.past > 0 && over.off < -19 && over.lean < 2, `7: and shoved past the edge, it goes over it and is down on the ground below (${n2(over.off)} m)`);
  }
}
{
  way('new');
  const slide = (floor: (x: number, z: number) => number, up: number, on: number): { went: number; low: number; high: number; secs: number; landed: boolean; hp: number } => {
    const y = new Yard();
    y.floor = floor;
    const v = y.put(freighter());
    y.land(v);
    const from = v.pos.clone();
    const rest = v.pos.y - floor(v.pos.x, v.pos.z);
    v.takeHold();
    v.body.applyImpulse({ x: 0, y: up * v.body.mass(), z: on * v.body.mass() }, true);
    let low = 0;
    let high = 0;
    let secs = 0;
    while (!v.landed && secs < 20) {
      y.step();
      secs += DT;
      const off = v.pos.y - floor(v.pos.x, v.pos.z) - rest;
      low = Math.min(low, off);
      high = Math.max(high, off);
    }
    y.run(0.5);
    const out = { went: v.pos.distanceTo(from), low, high, secs, landed: v.landed && v.hasLetGo, hp: v.hp };
    y.free();
    return out;
  };
  for (const [where, floor] of [['level ground', () => 0], ['a slope of 1 in 7', (_x: number, z: number) => z / 7], ['a slope down', (_x: number, z: number) => -z / 7]] as const) {
    const r = slide(floor, 0, 10);
    ok(r.landed && r.went > 1 && r.low > -0.35 && r.high < 0.35 && r.hp === 100, `7: on ${where} a shoved ship skids ${n2(r.went)} m in ${n2(r.secs)} s, keeps to the ground (${n2(r.low)} to ${n2(r.high)} m), is down again and unhurt`);
  }
  const f = slide(() => 0, 5, 10);
  ok(f.landed && f.high > 0.2 && f.hp === 100, `7: thrown up by the Force it comes down and skids to a stop (${n2(f.went)} m, up ${n2(f.high)} m)`);
}

// ---- 8: crashes, before and after --------------------------------------------------------------------------
{
  /** Fly at a wall at `speed`, `slant` degrees off it (90 is head on). */
  const crash = (now: 'old' | 'new', slant: number, speed: number): { hurt: number; along: number; through: boolean } => {
    way(now);
    const y = new Yard();
    const v = y.put(freighter());
    const wallAt = 60;
    y.wall(wallAt, 1, 400, 120);
    const a = THREE.MathUtils.degToRad(slant);
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 - a);
    // Its middle 30 m from the wall along its own way.
    v.teleport(new THREE.Vector3(-Math.cos(a) * 45, 20, wallAt - 30 - Math.sin(a) * 15), turn, speed);
    v.launch(speed);
    let along = 0;
    let through = false;
    let hit = false;
    y.run(3, { ...PUSH, throttle: 0 }, v, () => {
      if (v.justHit > 0) hit = true;
      if (hit && along === 0) along = v.body.linvel().x;
      if (v.pos.z > wallAt + 0.5) through = true;
    });
    const out = { hurt: 100 - v.hp, along, through };
    y.free();
    return out;
  };
  for (const [what, slant] of [['head on', 90], ['at 45 degrees', 45], ['at 15 degrees', 15]] as const) {
    const old = crash('old', slant, 60);
    const now = crash('new', slant, 60);
    ok(!now.through && (slant === 90 ? now.hurt > 50 && old.hurt > 50 : now.hurt <= old.hurt + 15), `8: 60 m/s at a wall ${what}: hurt ${n2(now.hurt)} (the old way ${n2(old.hurt)}), ${n2(now.along)} m/s left along it (${n2(old.along)})`);
  }
}

// ---- 9: people, shots, blades and the camera see the same ship ----------------------------------------------
/** The same questions of a ship made each way, down in the same place: every answer the same number. */
function sameAnswers(label: string, a: { physics: Physics; v: Vehicle }, b: { physics: Physics; v: Vehicle }, n: number, seed: number): void {
  const roll = dice(seed);
  const s = a.v.spec.bounds;
  const at = a.v.pos;
  const reach = a.v.radius * 1.6 + 2;
  const all = groups(Group.all, Group.all);
  const hits = { rays: 0, same: 0, sweeps: 0, torch: 0, ground: 0 };
  let odd = '';
  const from = { x: 0, y: 0, z: 0 };
  const dir = { x: 0, y: 0, z: 0 };
  const ask = (p: Physics, how: number): number => {
    const ray = new RAPIER.Ray(from, dir);
    if (how === 0) {
      // The camera's, a person's and a grapple's: 'all' named.
      const h = p.world.castRayAndGetNormal(ray, reach * 3, true, undefined, all);
      return h ? h.timeOfImpact + h.normal.x * 1e3 + h.normal.y * 1e5 : -1;
    }
    // A bolt's and a blade's: no group, an outline passed over by its handle.
    if (how === 1) {
      const h = p.world.castRayAndGetNormal(ray, reach * 3, true, undefined, undefined, undefined, undefined, (c) => !p.isOutline(c.handle));
      return h ? h.timeOfImpact + h.normal.x * 1e3 + h.normal.y * 1e5 : -1;
    }
    if (how === 2) return p.aimDistance(from.x, from.y, from.z, dir.x, dir.y, dir.z, reach * 3, false, null);
    if (how === 3) return p.groundDistance(from.x, from.y, from.z, reach * 3) ?? -1;
    if (how === 4) return p.topSurface(from.x, from.z, from.y, reach * 3, all, () => true) ?? -1;
    // A person's body moved through the air: a capsule swept.
    const h = p.world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, dir, CAPSULE, 0, reach * 3, true, undefined, all);
    return h ? h.time_of_impact : -1;
  };
  for (let i = 0; i < n; i++) {
    const u = roll() * 2 - 1;
    const t = roll() * Math.PI * 2;
    const k = Math.sqrt(1 - u * u);
    from.x = at.x + k * Math.cos(t) * reach;
    from.y = at.y + (s.min[1] + s.max[1]) / 2 + u * reach;
    from.z = at.z + k * Math.sin(t) * reach;
    // At a place in the ship's box, so most of them cross it, its hollows with it.
    const px = at.x + s.min[0] + (s.max[0] - s.min[0]) * roll() - from.x;
    const py = at.y + s.min[1] + (s.max[1] - s.min[1]) * roll() - from.y;
    const pz = at.z + s.min[2] + (s.max[2] - s.min[2]) * roll() - from.z;
    const l = Math.sqrt(px * px + py * py + pz * pz);
    dir.x = px / l;
    dir.y = py / l;
    dir.z = pz / l;
    for (let how = 0; how < 6; how++) {
      if (how === 5 && i % 4) continue;
      const x = ask(a.physics, how);
      const y = ask(b.physics, how);
      if (Number.isFinite(x) && x !== -1) hits[(['rays', 'rays', 'torch', 'ground', 'ground', 'sweeps'] as const)[how]]++;
      if (x === y) hits.same++;
      else if (!odd) odd = `question ${how} at ${i}: ${x} and ${y}`;
    }
  }
  const asked = n * 5 + Math.ceil(n / 4);
  ok(hits.same === asked && hits.rays > n / 4 && hits.sweeps > 0, `9: ${label}: ${asked} lines and sweeps at it, every answer the same as the old way's (${hits.rays} rays, ${hits.sweeps} sweeps, ${hits.torch} of the torch's met something) ${odd}`);
}
const CAPSULE = new RAPIER.Capsule(0.5, 0.35);

/** A person walked over the top of a ship by the engine's own walker, each step written down. */
function walkOver(p: Physics, v: Vehicle, carried: (i: number) => void): number[] {
  const w = p.world;
  const top = p.topSurface(v.pos.x, v.pos.z, v.pos.y + 40, 80, groups(Group.all, Group.all), () => true)!;
  const body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(v.pos.x, top + 0.9, v.pos.z - v.radius * 0.35));
  const me = w.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.35), body);
  const walker = w.createCharacterController(0.02);
  walker.enableAutostep(0.4, 0.2, true);
  walker.enableSnapToGround(0.4);
  const path: number[] = [];
  for (let i = 0; i < 180; i++) {
    carried(i);
    w.step();
    walker.computeColliderMovement(me, { x: 0.01, y: -0.08, z: 0.05 }, undefined, groups(Group.all, Group.all));
    const m = walker.computedMovement();
    const t = body.translation();
    body.setTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z }, true);
    path.push(t.x + m.x, t.y + m.y, t.z + m.z);
  }
  w.removeCharacterController(walker);
  w.removeRigidBody(body);
  return path;
}

/** Every deck walked, the ship down and the ship moving under them, and a crate dropped on it. */
function sameDeck(label: string, a: { physics: Physics; v: Vehicle; scene: THREE.Scene }, b: { physics: Physics; v: Vehicle; scene: THREE.Scene }): void {
  const walks = [a, b].map(({ physics, v }) => walkOver(physics, v, () => v.update(DT, physics, null, () => 0, () => -Infinity)));
  const at = a.v.pos.clone();
  const q = a.v.quaternion(new THREE.Quaternion());
  const rides = [a, b].map(({ physics, v }) =>
    walkOver(physics, v, (i) => {
      v.hold(null, new THREE.Vector3(at.x, at.y + 3 + i * 0.02, at.z + i * 0.04), q, 2.4);
      v.update(DT, physics, null, () => 0, () => -Infinity);
    }),
  );
  const same = (x: number[], y: number[]): boolean => x.length === y.length && x.every((n, i) => n === y[i]);
  const highest = Math.max(...walks[0].filter((_, i) => i % 3 === 1));
  ok(same(walks[0], walks[1]) && highest > at.y + a.v.spec.bounds.min[1] + 1, `9: ${label}: a person walks its top exactly as before, the ship still`);
  ok(same(rides[0], rides[1]), `9: ${label}: and the ship moving under them`);
}

{
  const stand = (now: 'old' | 'new'): Yard => {
    way(now);
    const y = new Yard();
    y.put(freighter(), 3, -2, 0.4);
    y.land(y.vehicles[0]);
    return y;
  };
  const a = stand('old');
  const b = stand('new');
  const as = { physics: a.physics, v: a.vehicles[0], scene: a.scene };
  const bs = { physics: b.physics, v: b.vehicles[0], scene: b.scene };
  ok(as.v.pos.equals(bs.v.pos) && bs.v.hasLetGo, '9: both ways stand the ship at the same place');
  sameAnswers('the made-up freighter', as, bs, 1500, 3);
  sameDeck('the made-up freighter', as, bs);
  // The point of it: a lookup that names nothing and asks nothing does find the outline, in the gap between the prongs.
  const gap = new THREE.Vector3(0, 2, 13).applyQuaternion(bs.v.quaternion(new THREE.Quaternion())).add(bs.v.pos);
  const down = new RAPIER.Ray({ x: gap.x, y: gap.y + 20, z: gap.z }, { x: 0, y: -1, z: 0 });
  const blind = b.physics.world.castRay(down, 60, true);
  ok(!!blind && b.physics.isOutline(blind.collider.handle), "9: (a line that names no group and asks nothing does stop in the empty gap between the prongs, on the outline)");
  ok(b.physics.groundDistance(gap.x, gap.y + 20, gap.z, 60) === null && b.physics.aimDistance(gap.x, gap.y + 20, gap.z, 0, -1, 0, 60, false, null) === Infinity && !b.physics.pointInSolid(gap.x, gap.y, gap.z), "9: the game's own ground line, the torch and the prop's place do not");
  let answers = 0;
  for (const c of inside(bs.v).solids) if (c.contactShape(CAPSULE, gap, { x: 0, y: 0, z: 0, w: 1 }, 1) === null) answers++;
  const skinSays = inside(bs.v).skins.some((c) => c.contactShape(CAPSULE, bs.v.pos, { x: 0, y: 0, z: 0, w: 1 }, 6) !== null);
  ok(answers === inside(bs.v).solids.length && skinSays, "9: and the rope's own question of a shape in hand hears nothing from an outline, and the hull from the full model");
  a.free();
  b.free();
}

// ---- 10: a crate and a person against a moving ship -------------------------------------------------------
{
  way('new');
  const y = new Yard();
  const v = y.put(freighter());
  y.land(v);
  const w = y.physics.world;
  const top = y.physics.topSurface(v.pos.x, v.pos.z, 40, 80, groups(Group.all, Group.all), () => true)!;
  const crate = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(v.pos.x, top + 2, v.pos.z));
  w.createCollider(RAPIER.ColliderDesc.cuboid(0.4, 0.4, 0.4).setCollisionGroups(groups(Group.exterior | Group.prop, Group.all)), crate);
  const who = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(v.pos.x + 3, top + 2, v.pos.z).lockRotations());
  w.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.35), who);
  y.run(3);
  ok(Math.abs(crate.translation().y - top - 0.4) < 0.05 && Math.abs(who.translation().y - top - 0.85) < 0.05, "10: a crate and a creature dropped on a parked ship's back lie on its plating");
  ok(v.hasLetGo && v.landed, '10: and it stands still under them');
  y.free();
}
// A townsperson walks through whatever is not a wall, their body written along a frame at a time: one crossing a ship that
// hangs on its springs carried it off at walking pace, by either way of shaping a hull.
for (const now of ['new', 'old'] as const) {
  way(now);
  const crossed = (made: ReturnType<typeof freighter>, solver: number): number => {
    const y = new Yard();
    const v = y.put(made);
    y.run(4);
    const from = v.body.translation();
    const b = y.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(-14, 0.9, 0));
    y.physics.world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.3).setSolverGroups(solver), b);
    let x = -14;
    y.run(14, null, null, () => b.setNextKinematicTranslation({ x: (x += 2 * DT), y: 0.9, z: 0 }));
    const at = v.body.translation();
    y.free();
    return Math.hypot(at.x - from.x, at.z - from.z);
  };
  for (const [what, made] of [['freighter', freighter], ['speeder', speeder]] as const) {
    const was = crossed(made(), DEFAULT_SOLVER);
    const is = crossed(made(), ON_FOOT_SOLVER);
    ok(was > 5 && is < 0.01, `10: a ${what} with somebody walking through it stays where it was left, the ${now} way (${n2(is)} m, where any other such body carries it ${n2(was)} m)`);
  }
}
way('new');
ok(/capsuleDrop\(\), 0\)\.setSolverGroups\(ON_FOOT_SOLVER\), this\.body\)/.test(src('src/world/npcs.ts')), "10: and the game's people on foot are such bodies");

// ---- 11: nothing kept of a ship that is gone ----------------------------------------------------------------
{
  way('new');
  const y = new Yard();
  const v = y.put(freighter());
  y.land(v);
  const handles = inside(v).solids.map((c) => c.handle);
  y.free();
  ok(y.physics.outlineCount() === 0 && handles.every((h) => vehicleOfCollider(h) === null), '11: a ship taken away leaves no outline filed');
}

// ---- 11a: a hull so big that smaller ships fly in its hollows ----------------------------------------------
{
  way('new');
  const UP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  /** A carrier held in the air with its keel at 200 m, turned as asked. */
  const hung = (shell: boolean, turn = new THREE.Quaternion()): { y: Yard; big: Vehicle; at: (x: number, up: number, z: number) => THREE.Vector3 } => {
    const y = new Yard();
    const big = y.put(carrier(shell));
    big.hold(null, new THREE.Vector3(0, 200, 0), turn);
    y.run(0.2, null, null);
    return { y, big, at: (x, up, z) => new THREE.Vector3(x, up, z).applyQuaternion(turn).add(big.pos) };
  };
  const dart = (y: Yard): Vehicle => {
    const v = y.put(fighter(), 4000);
    v.enginesOn();
    v.liftOff();
    return v;
  };
  const touches = (y: Yard, v: Vehicle, big: Vehicle): boolean => {
    let met = false;
    for (const mine of inside(v).solids) for (const c of [...inside(big).solids, ...(inside(big).shell ? [inside(big).shell!] : [])]) y.physics.world.contactPair(mine, c, (m) => { if (m.numContacts() > 0) met = true; });
    return met;
  };
  const { y, big } = hung(true);
  const small = dart(y);
  const shell = inside(big).shell!;
  const g = { shell: shell.collisionGroups(), bulk: inside(big).solids[0].collisionGroups(), small: inside(small).solids[0].collisionGroups() };
  ok(meet(g.small, g.shell) && !meet(g.small, g.bulk), '11: a smaller ship meets the shell of a very big one, and not the two blocks inside it');
  ok(meet(g.bulk, STILL.outside) && meet(g.bulk, STILL.room) && meet(g.bulk, g.bulk), '11: a building and a ship as big meet its blocks');
  ok([STILL.outside, STILL.room, STILL.any, g.shell, g.bulk].every((other) => !meet(g.shell, other)), '11: and neither a building nor another such ship meets its shell');
  // (Asked before another yard is made: a shape's number is its own world's, and whose it is is kept by the number.)
  ok(!meet(groups(Group.all, Group.all), g.shell) && !meet(groups(Group.all, Group.all), g.bulk) && y.physics.isOutline(shell.handle) && vehicleOfCollider(shell.handle) === big && !big.colliderHandles.includes(shell.handle), '11: people, shots and lookups see neither: a shell is known for an outline, and for whose it is');
  // A small one left standing, which lets go of the walls and is itself one to whatever moves.
  const yard = new Yard();
  const left = yard.put(fighter());
  yard.run(3);
  const stood = inside(left).solids[0].collisionGroups();
  ok(left.hasLetGo && meet(stood, g.shell) && meet(stood, g.small) && [STILL.outside, STILL.room, g.bulk, stood].every((other) => !meet(stood, other)), '11: a small ship left standing is met by a shell on the move and by a small ship on the move, and by no wall, no block and no other that stands');
  yard.free();
  ok([shell, inside(small).solids[0]].every((c) => bumpKind(c, y.physics) === 'outline') && inside(big).solids.every((c) => bumpKind(c, y.physics) === null), '11: the picture of what things bump into shows the shell, and not the blocks');
  // Two of them 20 cm apart at their sides and a wall as near a third side: their shells reach over that, and touch nothing.
  {
    const { y, big } = hung(true);
    const beside = y.put(carrier(true), 9000);
    beside.hold(null, new THREE.Vector3(120.2, 200, 0), new THREE.Quaternion());
    const wall = y.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(5, 40, 60).setTranslation(-65.1, 220, 0).setCollisionGroups(STILL.outside));
    const met = (): string => {
      const out = new Set<string>();
      const look = (name: string, a: RAPIER.Collider, b: RAPIER.Collider): void => y.physics.world.contactPair(a, b, (m) => { if (m.numContacts() > 0) out.add(name); });
      look('the shells', inside(big).shell!, inside(beside).shell!);
      look('the wall', inside(big).shell!, wall);
      return [...out].join(' and ');
    };
    y.run(0.1, null, null);
    const now = met();
    // The same with the shells in the groups a small ship's outline has: then they do.
    for (const v of [big, beside]) inside(v).shell!.setCollisionGroups(g.small);
    y.physics.stepOnce();
    ok(now === '' && met() === 'the shells and the wall', `11: two very big ships side by side and a wall beside one: no shell touches a shell or a wall, though they reach one another (${met()} would, as a small ship's outline)`);
    y.free();
  }
  ok(big.shapeReport().shell && !small.shapeReport().shell, '11: the console says which has one');
  const bare = hung(false);
  ok(!inside(bare.big).shell && Math.abs(bare.big.body.mass() - big.body.mass()) < 0.5 && ['x', 'y', 'z'].every((k) => Math.abs((bare.big.body.principalInertia() as never as Record<string, number>)[k] / (big.body.principalInertia() as never as Record<string, number>)[k] - 1) < 1e-4), '11: it weighs nothing: the ship weighs and turns as it did without');
  big.setGhost(true);
  ok(shell.collisionGroups() === 0 && inside(big).solids.every((c) => c.collisionGroups() === 0), '11: in a jump it meets nothing');
  big.setGhost(false);
  big.setInRoom(true);
  ok(!meet(inside(big).solids[0].collisionGroups(), STILL.outside) && !meet(shell.collisionGroups(), STILL.outside) && meet(shell.collisionGroups(), g.small), '11: in a room it meets the room, and other ships still');
  big.setInRoom(false);
  ok(shell.collisionGroups() === g.shell && inside(big).solids[0].collisionGroups() === g.bulk, '11: and outside again what it did');

  // Flown up into the hall and through under the bridge, with the shell and without one.
  const flight = (withShell: boolean, from: [number, number, number], turn: THREE.Quaternion, speed: number, seconds: number): { met: boolean; went: number } => {
    const { y, big, at } = hung(withShell);
    const v = dart(y);
    const start = at(...from);
    v.teleport(start, turn, speed);
    v.launch(speed);
    let met = false;
    y.run(seconds, { ...PUSH, throttle: 0 }, v, () => (met ||= touches(y, v, big)));
    const out = { met, went: v.pos.distanceTo(start) };
    y.free();
    return out;
  };
  const into = [true, false].map((s) => flight(s, [0, -25, 20], UP, 20, 2));
  ok(!into[0].met && into[0].went > 35 && into[1].met, `11: a small ship flies ${n2(into[0].went)} m up into the hall of a very big one and touches nothing, where the blocks alone stop it at the door`);
  const under = [true, false].map((s) => flight(s, [30, 60, -110], new THREE.Quaternion(), 40, 2.4));
  ok(!under[0].met && under[0].went > 80 && under[1].met, `11: and ${n2(under[0].went)} m through under its bridge, where they stop it too`);

  // Flown into it hard, from everywhere, held level and held askew: nobody is inside it after, and nobody goes through.
  const inShell = (v: Vehicle, them: Vehicle): number => {
    const mid = v.middle(new THREE.Vector3());
    const shell = inside(them).shell!;
    // (Of a surface of triangles `projectPoint` always says "not inside". `containsPoint` tells it of a shell of a few big faces
    // like these two; of a real ship's it is wrong here and there, and the game asks with rays, `insideShell`.)
    if (!shell.containsPoint(mid)) return 0;
    const { point } = shell.projectPoint(mid, false)!;
    return mid.distanceTo(new THREE.Vector3(point.x, point.y, point.z));
  };
  {
    const deck = (up: number): boolean => shell.containsPoint(new THREE.Vector3(40, up, 40).add(big.pos));
    ok(deck(30) && !deck(60) && !shell.containsPoint(new THREE.Vector3(0, 10, 20).add(big.pos)), '11: a place in its slab is inside its shell, one over the deck and one in the hall are not');
  }
  const askew = new THREE.Quaternion(0.3, 0.5, -0.2, 0.75).normalize();
  const rammed = (turn: THREE.Quaternion, ahead: boolean): { flown: number; met: number; deep: number } => {
    const { y, big, at } = hung(true, turn);
    const v = dart(y);
    if (!ahead) inside(v).keepOffShells = () => {};
    const roll = dice(11);
    const out = { flown: 0, met: 0, deep: 0 };
    for (const speed of [100, 300, BODY_SPEED_CAP]) {
      for (let i = 0; i < 12; i++) {
        // At a place on its deck, its flank or its belly, square on or slanting, from a tenth of a second and more away.
        const [x, z] = [(roll() - 0.5) * 90, 20 + roll() * 80];
        const [to, way] = i % 3 === 0 ? [at(x, 40, z), new THREE.Vector3(roll() - 0.5, -1, roll() - 0.5)] : i % 3 === 1 ? [at(60, 20, z), new THREE.Vector3(-1, roll() - 0.5, roll() - 0.5)] : [at(x, 0, 65 + roll() * 45), new THREE.Vector3(roll() - 0.5, 1, roll() - 0.5)];
        way.normalize().applyQuaternion(turn);
        const nose = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), way);
        v.hp = v.maxHp;
        v.teleport(to.clone().addScaledVector(way, -(20 + speed * 0.12)), nose, speed);
        v.launch(speed);
        out.flown++;
        let met = false;
        y.run(0.5, { ...PUSH, throttle: 0 }, v, () => {
          met ||= touches(y, v, big);
          v.hp = v.maxHp;
          big.hp = big.maxHp;
          out.deep = Math.max(out.deep, inShell(v, big));
        });
        if (met) out.met++;
      }
    }
    y.free();
    return out;
  };
  for (const [how, turn] of [['level', new THREE.Quaternion()], ['askew', askew]] as const) {
    const r = rammed(turn, true);
    ok(r.met > r.flown * 0.9 && r.deep < 1, `11: held ${how}, of ${r.flown} flown into it at 100, 300 and ${BODY_SPEED_CAP} m/s, the fastest anything goes, ${r.met} were stopped by it, and no middle was more than ${n2(r.deep)} m in`);
  }
  // The top of a tall one is as far from its nought as any of it, and is looked ahead for as the rest is.
  {
    const y = new Yard();
    const tall = y.put(spire());
    tall.hold(null, new THREE.Vector3(0, 200, 0), new THREE.Quaternion());
    y.run(0.2, null, null);
    const v = dart(y);
    let deep = 0;
    for (const up of [20, 200, 380]) {
      v.teleport(new THREE.Vector3(0, 200 + up, -140), new THREE.Quaternion(), BODY_SPEED_CAP);
      v.launch(BODY_SPEED_CAP);
      y.run(0.5, { ...PUSH, throttle: 0 }, v, () => {
        v.hp = v.maxHp;
        deep = Math.max(deep, inShell(v, tall), v.pos.z > 0 ? 40 : 0);
      });
    }
    ok(deep < 1, `11: a station 400 m tall stops one at ${BODY_SPEED_CAP} m/s at its foot, its middle and its top (${n2(deep)} m in at the most)`);
    y.free();
  }
  const blind = rammed(new THREE.Quaternion(), false);
  ok(blind.deep > 5, `11: which is the looking ahead: without it one is ${n2(blind.deep)} m in`);

  // The blow is one between two ships, though the look ahead may have stopped it before anything touched: both are hurt.
  {
    const { y, big, at } = hung(true);
    const hurts: { by: number; it: number; before: boolean }[] = [];
    const v = dart(y);
    for (let i = 0; i < 12; i++) {
      const nose = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 - 0.1 * i);
      v.teleport(at(20, 40, 60).addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(nose), -60 - i), nose, 200);
      v.launch(200);
      v.hp = big.hp = 1e6;
      let touched = false;
      let before = false;
      y.run(0.6, { ...PUSH, throttle: 0 }, v, () => {
        if (v.justHit > 0 && !touched) before = true;
        touched ||= touches(y, v, big);
      });
      hurts.push({ by: 1e6 - v.hp, it: 1e6 - big.hp, before });
    }
    ok(hurts.every((h) => h.by > 0 && h.it > 0), `11: of 12 flown at its deck at 200 m/s each is hurt and hurts it, though ${hurts.filter((h) => h.before).length} were stopped before they touched`);
    y.free();
  }
  // Put down beside it from somewhere else, a ship flies on from where it is, not from where it was.
  {
    const { y, big, at } = hung(true);
    const v = dart(y);
    v.teleport(at(0, 41, 60), new THREE.Quaternion(), 0);
    y.run(0.2, { ...PUSH, throttle: 0 }, v);
    v.teleport(at(0, 300, 0), new THREE.Quaternion(), 300);
    v.launch(300);
    let hit = 0;
    y.run(0.2, { ...PUSH, throttle: 0 }, v, () => (hit = Math.max(hit, v.justHit)));
    ok(hit === 0 && v.pos.z > big.pos.z + 50, `11: one moved from its deck to the open above flies straight on (${n2(v.pos.z - big.pos.z)} m in a fifth of a second) and has hit nothing`);
    y.free();
  }

  // What is put down inside all the same touches no face of it and is not pushed out, but it is not held: it flies out.
  small.teleport(new THREE.Vector3(30, 210, 60), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), 60);
  small.launch(60);
  const was = inShell(small, big);
  let slowed = 0;
  y.run(0.5, { ...PUSH, throttle: 0 }, small, () => (slowed = Math.max(slowed, small.justHit)));
  ok(was > 5 && inShell(small, big) === 0 && small.pos.y < 190 && slowed === 0, `11: one put down ${n2(was)} m inside it flies out through its belly and loses nothing by it`);

  // Left standing, it is still met by a ship on the move and by nothing that stands.
  big.hold(null, big.pos.clone(), new THREE.Quaternion());
  y.run(2);
  ok(big.hasLetGo && meet(shell.collisionGroups(), g.small) && !meet(shell.collisionGroups(), stood) && !meet(shell.collisionGroups(), g.shell) && !meet(inside(big).solids[0].collisionGroups(), STILL.outside) && meet(inside(big).solids[0].collisionGroups(), g.bulk), '11: standing still, its shell meets a ship on the move, and its blocks one as big on the move, and nothing else');

  // And gone, it is gone: a ship flown through where it stood at 300 m/s loses nothing.
  const handle = shell.handle;
  y.vehicles.splice(y.vehicles.indexOf(big), 1);
  big.dispose(y.physics, y.scene);
  const clear = (): number => {
    small.teleport(new THREE.Vector3(0, 230, -200), new THREE.Quaternion(), 300);
    small.launch(300);
    y.run(0.4, { ...PUSH, throttle: 0 }, small);
    return small.pos.z + 200;
  };
  const far = clear();
  ok(vehicleOfCollider(handle) === null && y.physics.outlineCount() === inside(small).solids.length && far > 90, `11: taken away it leaves nothing: a ship flies ${n2(far)} m on through the place`);
  bare.y.free();
  y.free();
}

// ---- 11b: what an update makes ------------------------------------------------------------------------------
{
  // Twelve processes of their own, two at a time (what the compiler builds in changes from run to run): `hullAllocOwn.ts`.
  const file = fileURLToPath(new URL('./hullAllocOwn.ts', import.meta.url));
  const one = (): Promise<Record<'down' | 'left' | 'flying' | 'past' | 'onto', { old: number; now: number }>> =>
    new Promise((resolve, reject) => {
      execFile(process.execPath, ['--expose-gc', '--allow-natives-syntax', '--min-semi-space-size=64', '--max-semi-space-size=64', file], { encoding: 'utf8', timeout: 300_000 }, (err, out) => {
        if (err) reject(err);
        else resolve(JSON.parse(out.trim().split('\n').pop()!));
      });
    });
  const all: Awaited<ReturnType<typeof one>>[] = [];
  for (let i = 0; i < 6; i++) all.push(...(await Promise.all([one(), one()])));
  // The least of the twelve is what the code itself makes, and is what is held. On its springs a hull's update is compiled one of
  // two ways, 927 bytes apart, in one run of five for the old way and the new alike: which one the middle or the worst falls on is
  // chance, so those are only told.
  const sorted = (n: number[]): number[] => n.sort((a, b) => a - b);
  for (const [how, what] of [['down', 'down on its gear'], ['left', 'left on its springs'], ['flying', 'flying past one left standing']] as const) {
    const old = sorted(all.map((a) => a[how].old));
    const now = sorted(all.map((a) => a[how].now));
    ok(now[0] - old[0] < 8, `11: the update of a ship ${what} makes no more than the old way's: ${now[0].toFixed(0)} bytes and ${old[0].toFixed(0)} (the least of twelve processes; the middle ${now[6].toFixed(0)} and ${old[6].toFixed(0)}, the most ${now[11].toFixed(0)} and ${old[11].toFixed(0)})`);
  }
  // The look ahead for a shell, alone. What it makes is the engine's own answers (a speed read, a face met and its three places),
  // so it is a number and not nothing, and it is made only within reach of a very big ship. One quaternion made and thrown away
  // at each look that meets the shell is 152 bytes more, which is what the two bounds are set to tell.
  for (const [how, what, most] of [['past', 'along a very big ship and clear of it', 400], ['onto', 'down onto one, cut at every look,', 1900]] as const) {
    const without = sorted(all.map((a) => a[how].old));
    const now = sorted(all.map((a) => a[how].now));
    ok(without[0] < 100 && now[0] < most, `11: the look ahead of a ship flying ${what} makes ${now[0].toFixed(0)} bytes, ${without[0].toFixed(0)} by the same ship with no shell (the least of twelve processes; the most ${now[11].toFixed(0)} and ${without[11].toFixed(0)}), ${most} at most`);
  }
}

// ---- 12: the real ships, over a real town ------------------------------------------------------------------
if (HAVE_SHIPS) {
  const garage = await realGarage();
  const stand = async (id: string, now: 'old' | 'new', land = true): Promise<{ physics: Physics; v: Vehicle; scene: THREE.Scene; free: () => void }> => {
    way(now);
    const physics = Physics.local(20);
    const scene = new THREE.Scene();
    const v = await quiet(() => garage.spawn(garage.find(id), physics, scene, 0, 0, 0, 0.3));
    v.hold(null, new THREE.Vector3(0, -v.spec.bounds.min[1], 0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.3));
    if (land) v.landed = true;
    v.update(DT, physics, null, () => 0, () => -Infinity);
    physics.stepOnce();
    return {
      physics,
      v,
      scene,
      free: () => {
        v.dispose(physics, scene);
        physics.world.free();
      },
    };
  };
  const wanted = ['yt1300', 'xwing', 'lambda', 'decimator', 'sorosuub_space_yacht', 'y8_mining_ship', 'awing', 'ykl37r'];
  const ids = wanted.map((id) => garage.find(id)?.id).filter((id): id is string => !!id);
  const six = [...new Set(ids)].slice(0, 6);
  ok(six.length >= 3, `12: real ships to try (${six.join(', ')})`);
  for (const id of six) {
    const a = await stand(id, 'old');
    const b = await stand(id, 'new');
    ok(b.v.hasLetGo && inside(b.v).solids.length > 0 && Math.abs(a.v.body.mass() - b.v.body.mass()) < 1, `12: ${id}: ${inside(b.v).skins.length} pieces of the full model, ${inside(b.v).solids.length} of the outline, the same weight`);
    sameAnswers(id, a, b, 500, 11);
    a.free();
    b.free();
  }
  // Its deck, walked both ways.
  const deckOf = six.includes('yt1300') ? 'yt1300' : six[0];
  const a = await stand(deckOf, 'old');
  const b = await stand(deckOf, 'new');
  sameDeck(deckOf, a, b);
  a.free();
  b.free();

  // Wings: the outline's parts ride them, shut and open. Measured by the outline's reach against the full model's.
  // (The Lambda's fold is no moving part in the converted ships; these are ones whose wings do move.)
  for (const id of ['xwing', 'bwing', 'arc170'].map((n) => garage.find(n)?.id).filter((n): n is string => !!n)) {
    const s = await stand(id, 'new', false);
    if (!s.v.wings.length) {
      s.free();
      continue;
    }
    const box = (list: RAPIER.Collider[]): number[] => {
      const lo = [Infinity, Infinity, Infinity];
      const hi = [-Infinity, -Infinity, -Infinity];
      for (const c of list) {
        const t = c.translation();
        const r = c.rotation();
        const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
        const pts = c.vertices();
        const p = new THREE.Vector3();
        for (let i = 0; i < pts.length; i += 3) {
          p.set(pts[i], pts[i + 1], pts[i + 2]).applyQuaternion(q);
          const at = [p.x + t.x, p.y + t.y, p.z + t.z];
          for (let k = 0; k < 3; k++) {
            lo[k] = Math.min(lo[k], at[k]);
            hi[k] = Math.max(hi[k], at[k]);
          }
        }
      }
      return [...lo, ...hi];
    };
    // The plating as it stands now, with the guns or without them: a gun has no part in the outline.
    const plating = (guns: boolean): number[] => {
      const b = new THREE.Box3();
      const p = new THREE.Vector3();
      const walk = (o: THREE.Object3D): void => {
        // What is hidden is no plating.
        if (!o.visible) return;
        if (!guns && /^weapon/.test((o.userData.slot as string | undefined) ?? '')) return;
        const m = o as THREE.Mesh;
        if (m.isMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh && !m.userData.noCollider && cellIndexOf(m) <= 0) {
          const at = m.geometry.getAttribute('position');
          const ix = m.geometry.getIndex();
          for (let i = 0; i < (ix ? ix.count : at.count); i++) b.expandByPoint(p.fromBufferAttribute(at, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld));
        }
        for (const c of o.children) walk(c);
      };
      s.v.group.updateWorldMatrix(true, true);
      walk(s.v.group);
      return [...b.min.toArray(), ...b.max.toArray()];
    };
    const apart = (a: readonly number[], b: readonly number[]): number => Math.max(...a.map((n, i) => Math.abs(n - b[i])));
    const poses: { hull: number[]; off: number; seen: number }[] = [];
    for (const open of [false, true]) {
      s.v.snapWings(open);
      s.v.update(DT, s.physics, null, () => 0, () => -Infinity);
      s.physics.stepOnce();
      const hull = plating(false);
      poses.push({ hull, off: apart(hull, box(inside(s.v).solids)), seen: apart(plating(true), box(inside(s.v).skins)) });
    }
    const [shut, open] = poses;
    const long = Math.max(...[0, 1, 2].map((k) => shut.hull[k + 3] - shut.hull[k]));
    const moved = apart(shut.hull, open.hull);
    ok(poses.every((p) => p.seen < 0.05), `12: ${id}: the plating read here is what the game's full model is made of (within ${n2(Math.max(shut.seen, open.seen))} m)`);
    ok(moved > 0.3 && poses.every((p) => p.off < long * 0.05), `12: ${id}: its wings move ${n2(moved)} m and the outline goes with them (reaches within ${n2(shut.off)} m of the ship without its guns shut and ${n2(open.off)} m open, of ${n2(long)} m)`);
    s.free();
  }

  // Down in a town: what all of this is for.
  const TOWN = { 'a town block': 'naboo/thm_nboo_thed_imprv_building_s04.glb', 'a town house': 'naboo/thm_nboo_thed_imprv_building_s02.glb', 'a bridge': 'naboo/thm_nboo_thed_imprv_bridge_s01.glb' };
  let allNew = 0;
  let allOld = 0;
  let touching = 0;
  let tried = 0;
  for (const [, file] of Object.entries(TOWN)) {
    const b = await building(file);
    if (!b) continue;
    const roll = dice(7);
    for (let i = 0; i < 4; i++) {
      const x = b.min[0] + (b.max[0] - b.min[0]) * roll();
      const z = b.min[2] + (b.max[2] - b.min[2]) * roll();
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll() * 6.28);
      for (const now of ['old', 'new'] as const) {
        const s = await stand(deckOf, now);
        s.physics.world.createCollider(RAPIER.ColliderDesc.trimesh(b.vertices, b.indices, TRIMESH_FLAGS).setCollisionGroups(STILL.outside));
        s.v.landed = false;
        s.v.hold(null, new THREE.Vector3(x, -s.v.spec.bounds.min[1] + 0.2, z), turn);
        s.v.landed = true;
        const one = (): void => {
          s.v.update(DT, s.physics, null, () => 0, () => -Infinity);
          s.physics.stepOnce();
        };
        for (let k = 0; k < 10; k++) one();
        const t0 = performance.now();
        for (let k = 0; k < 30; k++) one();
        const ms = (performance.now() - t0) / 30;
        if (now === 'old') allOld += ms;
        else {
          allNew += ms;
          touching += wallPairs(s.physics, s.v);
        }
        s.free();
      }
      tried++;
    }
  }
  if (tried) {
    ok(touching === 0, `12: ${deckOf} down at ${tried} places in a town touches nothing of it`);
    ok(allNew / tried < Math.max(0.05, allOld / tried / 10), `12: and costs ${(allNew / tried).toFixed(3)} ms a step on the mean, where the old way costs ${(allOld / tried).toFixed(3)} (held to 0.05)`);
  }
} else console.log('     (no converted ships in this checkout: the made-up ones stand for them)');

way('new');
console.log(`shipShapes: ${checks} checks passed`);
process.exit(0);
