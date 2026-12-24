// The note-taker for falls (src/world/fallNotes.ts), over a real engine: a body that goes through a floor writes one line that
// says what, where and how, and everything a body does without going through one writes nothing.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, groups, Physics, RAPIER, STILL } from '../../../src/core/physics.ts';
import type { DriveInput } from '../../../src/vehicles/vehicle.ts';
import { FALL_ASK, FALL_NOTE, FallNotes, askHull, newWatched, type Watched } from '../../../src/world/fallNotes.ts';
import { DT, PUSH, Yard, freighter } from './hullYard.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const physics = await Physics.create();
const names = new Map<number, string>();
const flat = new Float32Array(17 * 17);
const ground = physics.createHeightfield(-32, -32, 64, 16, flat);
names.set(ground.handle, 'the ground');
// A floor 10 m up and a room's floor 5 m up, thin plates of triangles as a building's are.
const plate = (y: number, x0: number, x1: number, set: number): RAPIER.Collider =>
  physics.world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array([x0, y, -8, x1, y, -8, x1, y, 8, x0, y, 8]), new Uint32Array([0, 2, 1, 0, 3, 2])).setCollisionGroups(set));
const roof = plate(10, 0, 16, STILL.outside);
names.set(roof.handle, 'a roof');
const room = plate(5, 0, 16, STILL.room);
names.set(room.handle, 'a room');
// A ship's outline over the open ground: no floor to anybody.
const hull = physics.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setGravityScale(0).setTranslation(-16, 6, 0));
const outline = physics.world.createCollider(RAPIER.ColliderDesc.cuboid(4, 0.5, 4).setCollisionGroups(groups(Group.solid, Group.solid)), hull);
physics.markOutline(outline, true);
physics.stepOnce();

let groundThere = true;
const told: string[] = [];
const notes = new FallNotes({
  physics,
  groundAt: () => (groundThere ? 0 : Number.NaN),
  nameOf: (h) => names.get(h) ?? null,
  place: (x, y, z) => `Naboo ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`,
  told: (line) => told.push(line),
});
/** A body moved through some places a frame apart, and the lines that came of it. */
const walk = (points: readonly [number, number, number][], o: { inside?: boolean; tall?: number; dt?: number; grounded?: boolean[]; w?: Watched; watch?: boolean } = {}): string[] => {
  const w = o.w ?? newWatched();
  const from = told.length;
  const dt = o.dt ?? 1 / 60;
  points.forEach(([x, y, z], i) => {
    const was = points[Math.max(0, i - 1)];
    notes.frame(dt, 1);
    FALL_ASK.x = x;
    FALL_ASK.y = y;
    FALL_ASK.z = z;
    FALL_ASK.tall = o.tall ?? 1;
    FALL_ASK.speed = Math.hypot(x - was[0], y - was[1], z - was[2]) / dt;
    FALL_ASK.inside = o.inside ?? false;
    FALL_ASK.grounded = o.grounded?.[i] ?? false;
    notes.look(w, 'you', o.watch ?? true);
  });
  return told.slice(from);
};

{
  const got = walk([[8, 10.02, 0], [8, 10.02, 0], [8, 9.4, 0], [8, 8.6, 0]], { grounded: [true, true, false, false] });
  ok(got.length === 1, 'a body that drops through the floor it stood on writes one line, not one a frame');
  ok(/you went through a roof at Naboo 8\.0, 9\.4, 0\.0, now 0\.6 m under it/.test(got[0]) && /60 frames a second/.test(got[0]) && /standing on a roof the moment before/.test(got[0]), `it says who, what, where, how far under, the frame rate and what it stood on: ${got[0]}`);
}
ok(walk([[8, 40, 0], [8, 26, 0], [8, 12, 0], [8, -1.2, 0]], { dt: 1 / 6 }).length === 1, 'a long fall through a floor and the ground under it in one frame is one line');
ok(walk([[-4, 1, 0], [-4, 0.2, 0], [-4, -0.6, 0]]).length === 1, 'the ground is a floor');
{
  // Sinking a centimetre a frame: said once the feet are well under, not before.
  const slow: [number, number, number][] = [];
  for (let i = 0; i <= 60; i++) slow.push([8, 10 - i * 0.01, 0]);
  ok(walk(slow.slice(0, 25)).length === 0 && walk(slow).length === 1, `a body that sinks slowly is written down once its feet are ${FALL_NOTE.deep} m under`);
}
{
  const steps: [number, number, number][] = [];
  for (let i = 0; i < 40; i++) steps.push([-20 + i * 0.12, 0.01 + Math.abs(Math.sin(i / 6)) * 1.2, 0]);
  ok(walk(steps).length === 0, 'jumping about on the ground writes nothing');
}
ok(walk([[-0.5, 10.02, 0], [-0.9, 9.8, 0], [-1.2, 9, 0], [-1.5, 7.5, 0], [-1.7, 5, 0], [-1.9, 2, 0], [-2, 0.01, 0]]).length === 0, 'stepping off a roof edge and falling past it writes nothing');
ok(walk([[8, 5.01, 0], [8, 5.01, 0], [8, 4.4, 0]], { inside: true }).length === 1, 'inside, the room is the floor');
ok(walk([[8, 10.4, 0], [8, 9.4, 0]], { inside: true }).length === 0, "and the building's shell is none, as it is none to the body");
ok(walk([[-16, 8, 0], [-16, 5, 0], [-16, 2, 0]]).length === 0, "a ship's outline is no floor");
ok(walk([[8, 12, 0], [8, 0.01, 0]], { dt: 1 / 60 }).length === 1 && walk([[8, 300, 0], [8, 0.01, 0]].map((p, i) => [p[0] + i, p[1], p[2]] as [number, number, number]).slice(0, 2), { dt: 1 / 60, watch: false }).length === 0, 'a body nobody watches writes nothing');
{
  const w = newWatched();
  walk([[8, 12, 0]], { w });
  FALL_ASK.x = 8;
  FALL_ASK.y = 0.01;
  FALL_ASK.speed = 0;
  const from = told.length;
  notes.look(w, 'you', true);
  ok(told.length === from, 'a body put somewhere else at once (a lift, a door) has not fallen');
}
ok(walk([[4, 11, 0], [6, 10.2, 0], [8, 9.8, 0]], { tall: 0, dt: 1 / 30 }).length === 1, "a ship's middle under a floor it was over is written down");
// A ship brought down by its pilot, asked for exactly as the game asks (`askHull`): on ground that is not level its underside
// settles a few centimetres in, and that is no fall.
{
  const lands = (floor: (x: number, z: number) => number, byUnderside: boolean, drop = false): { lines: string[]; down: boolean } => {
    const y = new Yard();
    y.floor = floor;
    const lines: string[] = [];
    const n = new FallNotes({ physics: y.physics, groundAt: floor, nameOf: () => null, place: (x, h, z) => `${x.toFixed(1)}, ${h.toFixed(1)}, ${z.toFixed(1)}`, told: (l) => lines.push(l) });
    const v = y.put(freighter(), 0, 0, 0.4);
    const w = newWatched();
    const frames = (count: number, drive: Partial<DriveInput> | null, until = false): void => {
      for (let i = 0; i < count && !(until && v.landed); i++) {
        y.step(drive && { ...PUSH, throttle: 0, ...drive });
        n.frame(DT, 1);
        askHull(v);
        if (byUnderside) FALL_ASK.y = v.pos.y;
        n.look(w, 'the freighter', true);
      }
    };
    frames(180, null);
    frames(120, { up: true });
    frames(900, { down: true }, true);
    const down = v.landed;
    frames(60, null);
    if (drop) {
      // The floor goes from under it and it is let go: what a real fall is.
      v.takeHold();
      for (let i = 0; i < 40; i++) {
        v.body.setTranslation({ x: v.pos.x, y: v.pos.y - 0.2, z: v.pos.z }, true);
        v.group.position.copy(v.body.translation() as never);
        v.pos.copy(v.group.position);
        n.frame(DT, 1);
        askHull(v);
        n.look(w, 'the freighter', true);
      }
    }
    y.free();
    return { lines, down };
  };
  const hills = (x: number, z: number): number => 1.5 * Math.sin(x * 0.05) + 2 * Math.sin(z * 0.04 + 1) + 0.3 * Math.sin(z * 0.3);
  const slopes: [string, (x: number, z: number) => number][] = [['level ground', () => 0], ['a slope of 7 degrees', (x, z) => 0.12 * z + 0.05 * x], ['hills', hills], ['a steep hill', (x, z) => 0.3 * z + 0.1 * x]];
  const got = slopes.map(([, floor]) => lands(floor, false));
  ok(got.every((g) => g.down && g.lines.length === 0), `a ship set down by its pilot on ${slopes.map(([what]) => what).join(', ')} writes nothing`);
  ok(slopes.some(([, floor]) => lands(floor, true).lines.length > 0), '(asked by its underside, as it once was, it does)');
  const fell = lands(() => 0, false, true);
  ok(fell.lines.length === 1 && /the freighter went through the ground/.test(fell.lines[0]), `and one that does go through the ground writes one line: ${fell.lines[0]}`);
}
{
  physics.removeCollider(ground);
  physics.stepOnce();
  const got = walk([[-8, 1, 0], [-8, 0.1, 0], [-8, -0.7, 0]]);
  ok(got.length === 1 && /which had no solid shape there/.test(got[0]), 'ground that is drawn and not yet solid is named as that');
  groundThere = false;
  ok(walk([[-8, 1, 0], [-8, 0.1, 0], [-8, -0.7, 0]]).length === 0, 'and with no ground at all (space) nothing is written');
}
ok(notes.lines.length <= FALL_NOTE.keep, `no more than ${FALL_NOTE.keep} lines are kept`);
{
  const main = readFileSync(new URL('../../../src/main.ts', import.meta.url), 'utf8');
  ok(/this\.physics\.step\(dt\);[\s\S]{0,200}this\.stepFalls\(dt, this\.physics\.steps - stepsBefore, simulate\)/.test(main), 'the game asks after its step');
  ok(!/fallNotes/.test(readFileSync(new URL('../../../src/player/player.ts', import.meta.url), 'utf8')), "and nothing of it is in the player's own update");
}
console.log(`fallNotes: ${checks} checks passed`);
