// Falling out of the world asks the ground under the point as well as the world's floor (`src/world/fellOut.ts`), so a
// sinkhole sculpted deeper than the floor is ground; and ground still to come from the terrain worker is a floor too, so
// nobody falls that far for want of it. Run with `node tools/swg/tests/fellOut.test.ts`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import * as THREE from 'three';
import { Physics, RAPIER } from '../../../src/core/physics.ts';
import { HeightEdits } from '../../../src/swg/terrain/heightEdits.ts';
import { fellOut, FELL_UNDER } from '../../../src/world/fellOut.ts';
import { groundChunkAt } from '../../../src/world/groundTiles.ts';
import { GroundStands } from '../../../src/world/groundWait.ts';
import { CHUNK_SIZE, chunkHeightfield, Terrain } from '../../../src/world/terrain.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
};

// A flat world at 0 m: floor -30, as Terrain makes it (minH - 30).
const flat = (g: (x: number, z: number) => number) => ({ floor: -30, heightAt: g });

// 1. Wherever the ground stands at least FELL_UNDER over the floor, the answer is the old floor test's, at every margin.
{
  const t = flat(() => 0);
  for (const margin of [0, 20]) {
    for (let y = -200; y <= 10; y += 0.25) {
      ok(fellOut(t, 3, 4, y, margin) === y < t.floor - margin, `unsculpted ground: the old answer at y ${y}, margin ${margin}`);
    }
  }
  const high = flat(() => 412.5);
  for (let y = -200; y <= 10; y += 0.5) ok(fellOut(high, 0, 0, y) === y < high.floor, `raised ground: the old answer at y ${y}`);
}

// 2. A sinkhole sculpted to -300 m on that world: standing on its floor or anywhere down its walls is not falling out.
{
  const hole = (x: number, z: number): number => (Math.hypot(x, z) < 50 ? -300 : 0);
  const t = flat(hole);
  for (let y = -300; y <= 0; y += 1) ok(!fellOut(t, 10, 10, y), `in the sinkhole at y ${y}`);
  ok(!fellOut(t, 10, 10, -300 - FELL_UNDER + 0.01), 'just over the catch under the sinkhole');
  ok(fellOut(t, 10, 10, -300 - FELL_UNDER - 0.01), 'fallen through the sinkhole floor: caught');
  ok(fellOut(t, 10, 10, -300 - FELL_UNDER - 20.01, 20), 'a creature fallen through it: caught with its margin');
  ok(!fellOut(t, 10, 10, -300 - FELL_UNDER - 19.99, 20), 'a creature just over its margin');
  ok(fellOut(t, 200, 0, -31), 'outside the sinkhole the floor is the floor');
}

// 3. Ground that reads NaN, and a stand-in with no ground, keep the floor alone.
{
  ok(fellOut({ floor: -30, heightAt: () => NaN }, 0, 0, -31), 'NaN ground: the floor alone');
  ok(!fellOut({ floor: -30, heightAt: () => NaN }, 0, 0, -29), 'NaN ground over the floor: not out');
  ok(fellOut({ floor: -30 }, 0, 0, -30.5), 'no heightAt: the floor alone');
  ok(!fellOut({ floor: -30 }, 0, 0, -29.5), 'no heightAt over the floor: not out');
}

// 4. The ground is read only once the floor has been passed.
{
  let reads = 0;
  const t = { floor: -30, heightAt: (): number => (reads++, 0) };
  for (let y = -29; y < 100; y++) fellOut(t, 0, 0, y);
  ok(reads === 0, 'no ground read over the floor');
  fellOut(t, 0, 0, -40);
  ok(reads === 1, 'one ground read under it');
}

// 5. The three places that catch a fall ask it: the player with the ground it already has, the creatures and the people.
{
  const src = (p: string): string => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8');
  ok(src('src/player/player.ts').includes('this.pos.y < terrain.floor && !(this.pos.y >= ground - FELL_UNDER)'), 'the player asks the ground under it');
  ok(src('src/world/creatures.ts').includes('fellOut(this.terrain, c.pos.x, c.pos.z, c.pos.y, 20)'), 'the creatures ask fellOut');
  ok(src('src/world/mobiles/manager.ts').includes('fellOut(this.deps.terrain, m.pos.x, m.pos.z, m.pos.y, 20)'), 'the people ask fellOut');
  for (const f of ['src/player/player.ts', 'src/world/creatures.ts', 'src/world/mobiles/manager.ts']) {
    ok(!/pos\.y < (this\.)?(deps\.)?terrain\.floor - 20/.test(src(f)), `${f}: no bare floor test left`);
  }
}

// 6. Ground that has not come yet holds a body too (`World.groundHolds`, `Player.heldByTerrain`): whoever flies faster than the
// terrain worker makes the ground, and lets go over a chunk still to be made, stands on the terrain's own height, not a frame
// under it, and stays there as the chunk comes. The world's own lines that put a heightfield up and take it down, and the
// player's own rule and the line that asks it, over a real Rapier with a capsule and a controller set as the player's.
{
  type Any = any;
  const src = (p: string): string => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const worldSrc = src('src/world/world.ts');
  const playerSrc = src('src/player/player.ts');
  const RADIUS = Number(/const PHYSICS_RADIUS = (\d+);/.exec(worldSrc)![1]);
  const GAP = Number(/const GROUND_GAP = ([\d.]+);/.exec(playerSrc)![1]);
  const SNAP = Number(/const GROUND_SNAP = ([\d.]+);/.exec(playerSrc)![1]);

  // The kept record itself.
  {
    const s = new GroundStands(RADIUS);
    ok(!s.holds(0, 0, 9), 'no heightfield up: nothing holds');
    s.up(0, 0, 9);
    ok(!s.holds(0, 0, 9), 'a heightfield just up holds nothing until the physics has stepped');
    ok(s.holds(0, 0, 10) && !s.holds(1, 0, 10) && !s.holds(0, -1, 10), 'a step on it holds, and its neighbours do not');
    // (Two chunks that share a place in the kept square: whoever stands far off is no ground of the near one's.)
    const across = 2 * (RADIUS + 2) + 1;
    ok(!s.holds(across, 0, 10) && !s.holds(0, across, 10) && !s.holds(-across, -across, 10), 'nor does a chunk as far off as the square is wide');
    s.up(1, 0, 10);
    ok(s.holds(0, 0, 10), "a neighbour's coming takes nothing from the one that stands");
    s.up(0, 0, 10);
    ok(!s.holds(0, 0, 10) && s.holds(0, 0, 11), 'one made again waits for its own step');
    s.down(0, 0);
    ok(!s.holds(0, 0, 99) && s.holds(1, 0, 99), 'one taken down holds no more');
    let apart = true;
    for (let cz = -RADIUS - 1; cz <= RADIUS + 1; cz++) for (let cx = -RADIUS - 1; cx <= RADIUS + 1; cx++) s.up(cx - 40, cz - 900, 3);
    for (let cz = -RADIUS - 1; cz <= RADIUS + 1; cz++) for (let cx = -RADIUS - 1; cx <= RADIUS + 1; cx++) if (!s.holds(cx - 40, cz - 900, 4)) apart = false;
    ok(apart, "a whole square of them, a chunk wider than the physics' reach, stands at once");
    s.down(-40 + 2 * RADIUS + 5, -900);
    ok(s.holds(-40, -900, 4), 'and one far off, long gone, takes none of them down');
  }

  /** A method's own text out of a class, as a function of `this`, over the names it reads. */
  const method = (text: string, head: string, args: string, free: Any): ((this: Any, ...a: Any[]) => Any) => {
    const at = text.indexOf(head);
    assert.ok(at > 0, `${head} stands where the test reads it`);
    const body = text.slice(text.indexOf('{\n', at + head.length - 2) + 1, text.indexOf('\n  }\n', at));
    return new Function(...Object.keys(free), `${stripTypeScriptTypes(`function lifted(${args}) {${body}\n}`)}\nreturn lifted;`)(...Object.values(free));
  };
  const heldByTerrain = method(playerSrc, 'private heldByTerrain(', 'terrain: any, wasGrounded: boolean', { GROUND_GAP: GAP, GROUND_SNAP: SNAP });
  const askAt = playerSrc.indexOf('this.heldByTerrain(terrain, wasGrounded)');
  const askLine = playerSrc.slice(playerSrc.lastIndexOf('\n', askAt) + 1, playerSrc.indexOf('\n', askAt));
  ok(askAt > 0 && playerSrc.indexOf('this.heldByTerrain(', askAt + 10) < 0, 'the update asks the rule once');
  const judged = playerSrc.lastIndexOf('this.slope.judge(', askAt);
  const zeroed = playerSrc.indexOf('if (this.grounded && this.vel.y < 0) this.vel.y = 0;', askAt);
  const ledges = playerSrc.indexOf('this.anim.leftGround(this.rig, this.jkaActing);', askAt);
  ok(judged > 0 && askAt - judged < 900 && zeroed - askAt < 400 && zeroed < ledges, "after the controller's and the slope's word, before the fall is spent and before anything asks whether the body stands");
  const ask = new Function(`return function (world, terrain, wasGrounded) {${askLine}}`)() as (this: Any, world: Any, terrain: Any, wasGrounded: boolean) => void;

  const planet: Any = { id: 'test', seed: 7, palette: { low: 0, mid: 0, high: 0, slope: 0, shore: 0 }, terrain: { base: 0, amplitude: 30, frequency: 0.012, octaves: 2, ridged: 0, flatten: 1, detail: 0 }, water: null };
  const terrain = new Terrain(planet);
  const DT = 1 / 60;

  /** A world of heightfields alone, and a body over it: `floor` false takes the rule's line out. */
  const stand = async (floor: boolean): Promise<Any> => {
    const physics = await Physics.create();
    const free = { RAPIER, chunkHeightfield, plantingColliders: () => {}, groundChunkAt, CHUNK_SIZE };
    const w: Any = { planet, terrain, physics, groundUp: new GroundStands(RADIUS), chunkGroundAt: () => 0 };
    w.addChunkPhysics = method(worldSrc, 'private addChunkPhysics(', 'c: any', free);
    w.removeChunkPhysics = method(worldSrc, 'private removeChunkPhysics(', 'c: any', free);
    w.groundHolds = method(worldSrc, '  groundHolds(', 'at: any', free);
    const chunk = (cx: number, cz: number): Any => {
      const b = terrain.buildChunk(cx, cz);
      b.geometry.dispose();
      return { cx, cz, origin: b.origin, heights: b.heights, colliders: [], physics: null };
    };
    const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    const collider = physics.world.createCollider(RAPIER.ColliderDesc.capsule(0.45, 0.35).setTranslation(0, 0.8, 0), body);
    const controller = physics.world.createCharacterController(0.04);
    controller.enableAutostep(0.5, 0.2, true);
    controller.setMaxSlopeClimbAngle((55 * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((60 * Math.PI) / 180);
    controller.enableSnapToGround(SNAP);
    const p: Any = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), grounded: false, swimming: false, inside: null, aboard: null, heldByTerrain };
    const reads = { n: 0 };
    const asked = { heightAt: (x: number, z: number) => (reads.n++, terrain.heightAt(x, z)) };
    const frame = (): void => {
      p.vel.y -= 20 * DT;
      body.setTranslation(p.pos, true);
      physics.world.propagateModifiedBodyPositionsToColliders();
      controller.computeColliderMovement(collider, { x: p.vel.x * DT, y: p.vel.y * DT, z: p.vel.z * DT });
      const mv = controller.computedMovement();
      p.pos.x += mv.x;
      p.pos.y += mv.y;
      p.pos.z += mv.z;
      const was = p.grounded;
      p.grounded = controller.computedGrounded();
      if (floor) ask.call(p, w, asked, was);
      if (p.grounded && p.vel.y < 0) p.vel.y = 0;
      physics.step(DT);
    };
    const over = (): number => p.pos.y - terrain.heightAt(p.pos.x, p.pos.z);
    return { physics, w, p, frame, over, chunk, reads };
  };
  const CX = 2;
  const CZ = -3;
  const X = CX * CHUNK_SIZE + 21;
  const Z = CZ * CHUNK_SIZE + 40;

  // Let down two metres over a chunk whose heights are still being made, for three seconds; then it comes.
  for (const floor of [true, false]) {
    const s = await stand(floor);
    s.w.addChunkPhysics(s.chunk(CX + 1, CZ));
    s.p.pos.set(X, terrain.heightAt(X, Z) + 2, Z);
    let low = Infinity;
    let stood = 0;
    for (let i = 0; i < 180; i++) {
      s.frame();
      low = Math.min(low, s.over());
      if (s.p.grounded && Math.abs(s.over() - GAP) < 1e-6) stood++;
    }
    if (!floor) {
      ok(low < -20, `without the rule the body falls (${low.toFixed(0)} m under after three seconds)`);
      continue;
    }
    ok(low >= GAP - 1e-6 && stood > 120 && s.p.vel.y === 0, `over ground still to come the body lands on the terrain's height and stands there (${stood} of 180 frames), never a frame under it`);
    const here = s.chunk(CX, CZ);
    s.w.addChunkPhysics(here);
    ok(!s.w.groundHolds(s.p.pos), 'the chunk come this frame holds nothing before the physics steps');
    let moved = 0;
    for (let i = 0; i < 60; i++) {
      const y = s.p.pos.y;
      s.frame();
      moved = Math.max(moved, Math.abs(s.p.pos.y - y));
      low = Math.min(low, s.over());
    }
    ok(s.w.groundHolds(s.p.pos) && s.p.grounded && low >= GAP - 1e-6 && moved < 0.06, `and as it comes nothing jumps (${moved.toFixed(3)} m at the most in a frame)`);
    const before = s.reads.n;
    for (let i = 0; i < 30; i++) s.frame();
    ok(s.reads.n === before && s.p.grounded, 'over ground that stands the terrain is asked nothing and the controller alone holds the body');
    s.w.removeChunkPhysics(here);
    for (let i = 0; i < 60; i++) s.frame();
    ok(s.p.grounded && Math.abs(s.over() - GAP) < 1e-6 && !s.w.groundHolds(s.p.pos), 'and one taken away again leaves the body where it stood');
  }

  // Down in a hollow sculpted deeper than the world's floor, over ground still to come there: its own bottom is the floor.
  {
    const edits = new HeightEdits();
    for (let tz = -1; tz <= 1; tz++) for (let tx = -1; tx <= 1; tx++) edits.writable(Math.floor(-X / 64) + tx, Math.floor(Z / 64) + tz)!.fill(-300);
    terrain.heights = edits;
    const s = await stand(true);
    const bed = terrain.heightAt(X, Z);
    s.p.pos.set(X, bed + 2, Z);
    let low = Infinity;
    for (let i = 0; i < 90; i++) {
      s.frame();
      low = Math.min(low, s.over());
    }
    s.w.addChunkPhysics(s.chunk(CX, CZ));
    for (let i = 0; i < 60; i++) {
      s.frame();
      low = Math.min(low, s.over());
    }
    ok(bed < terrain.floor - 200 && low >= GAP - 1e-6 && s.p.grounded && s.over() < 0.2 && s.w.groundHolds(s.p.pos), `the bottom of a hollow sculpted to ${bed.toFixed(0)} m (the world's floor is ${terrain.floor.toFixed(0)}) holds the body before its ground comes and after`);
    terrain.heights = null;
  }

  // Walking over it, up hill and down: on the ground every frame; a jump leaves it and comes back.
  {
    const s = await stand(true);
    s.p.pos.set(X, terrain.heightAt(X, Z), Z);
    let off = 0;
    let climb = 0;
    let fall = 0;
    s.frame();
    for (let i = 0; i < 600; i++) {
      s.p.vel.x = -5.5;
      s.p.vel.z = 3;
      const y = s.p.pos.y;
      s.frame();
      climb = Math.max(climb, s.p.pos.y - y);
      fall = Math.max(fall, y - s.p.pos.y);
      if (!s.p.grounded || Math.abs(s.over() - GAP) > 1e-6) off++;
    }
    ok(off === 0 && climb > 0.01 && fall > 0.01, `ten seconds of running over ground still to come, up and down hill, stand on it every frame (${climb.toFixed(2)} m up and ${fall.toFixed(2)} m down in a frame at the most)`);
    s.p.vel.set(0, 6, 0);
    let top = 0;
    for (let i = 0; i < 60; i++) {
      s.frame();
      top = Math.max(top, s.over());
    }
    ok(top > 0.7 && s.p.grounded, `a jump leaves it (${top.toFixed(2)} m) and lands on it`);
  }

  // What the rule leaves alone: something solid higher than the ground, a room under it, the water's float, a ship's deck.
  {
    const s = await stand(true);
    s.p.pos.set(X, terrain.heightAt(X, Z) + 1.3, Z);
    const top = terrain.heightAt(X, Z) + 0.2;
    s.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(2, 0.5, 2).setTranslation(X, top - 0.5, Z));
    s.physics.step(DT);
    for (let i = 0; i < 60; i++) s.frame();
    ok(s.p.grounded && Math.abs(s.p.pos.y - top - 0.04) < 0.01, 'a kerb over ground still to come is stood on, never pulled off');
    const deep = terrain.heightAt(X, Z) - 12;
    for (const room of ['inside', 'aboard']) {
      s.p.inside = null;
      s.p.aboard = null;
      s.p[room] = {};
      s.p.pos.y = deep;
      s.p.vel.set(0, 0, 0);
      const n = s.reads.n;
      ask.call(s.p, s.w, terrain, true);
      ok(s.p.pos.y === deep && s.reads.n === n, `${room === 'inside' ? 'in a room under the ground' : 'on a deck'} the terrain is no floor`);
    }
    s.p.aboard = null;
    s.p.swimming = true;
    s.p.grounded = false;
    s.p.pos.y = terrain.heightAt(X, Z) + 0.2;
    const y = s.p.pos.y;
    ask.call(s.p, s.w, terrain, true);
    ok(s.p.pos.y === y && !s.p.grounded, 'a swimmer just over the bed is not drawn down to it');
    s.p.pos.y = y - 3;
    ask.call(s.p, s.w, terrain, true);
    ok(Math.abs(s.over() - GAP) < 1e-6, 'and never sinks through it');
    ok(s.w.groundHolds.call({ ...s.w, planet: { space: true } }, s.p.pos), 'space has no ground to wait for');
  }

  // The people and the creatures are held where they stand over it, out of doors, by the hold a room with no floor gives them.
  {
    const manager = src('src/world/mobiles/manager.ts');
    const waits = method(manager, 'private groundWaits(', 'm: any', {});
    const says = (holds: boolean | undefined, solid: boolean): boolean => waits.call({ deps: holds === undefined ? {} : { groundHolds: () => holds }, groundSolid: () => solid }, { pos: { x: 0, y: 0, z: 0 } });
    ok(says(false, true) && !says(true, true) && !says(false, false) && !says(undefined, true), "a body waits for its ground within the physics' reach, and not where the ground stands, past that reach, or with nothing wired");
    ok(manager.includes('m.setAirless(m.perched || (held.cell !== null && !(this.deps.cellSolid?.(held.cell) ?? true)) || (held.cell === null && this.groundWaits(m)));'), 'and is held for it as it is in a room with no floor, one in a room by the room alone');
    ok(worldSrc.includes('groundHolds: (at) => this.groundHolds(at),') && worldSrc.includes('this.creatures.groundHolds = (at) => this.groundHolds(at);'), 'the world hands both the question');
    const creatures = src('src/world/creatures.ts');
    ok(creatures.includes('if (!c.dead) c.setAirless(this.groundHolds !== null && !this.groundHolds(c.pos));') && creatures.includes('if (c.airless && !lifted) holdAir(c.body);') && /this\.dead = true;\n    this\.deadTimer = 9;\n    this\.setAirless\(false\);/.test(creatures), 'a creature is held while it lives, and falls once dead');
    ok(worldSrc.split('c.physics[0] = chunkHeightfield(this.physics, c);\n        this.groundUp.up(c.cx, c.cz, this.physics.steps);').length === 2 && worldSrc.split('chunkHeightfield(this.physics, c)').length === 3, 'every heightfield the world puts up is written down as it goes up, the sculpted ones too');
  }
}

console.log(`fellOut: ${checks} checks passed`);
