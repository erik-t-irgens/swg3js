// Where a vehicle put down in front of somebody stands (`src/world/clearGround.ts`), over the game's own physics: long hulls stood
// one after another by somebody who does not move, a wall, a hall one would fit inside, a slope and a hill, and nowhere clear at
// all; and a small vehicle standing where it always did, to the bit, against the search as it stood before (out of git).
//
// Run: node tools/swg/tests/clearGround.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { Group, groups, Physics, RAPIER } from '../../../src/core/physics.ts';
import { LANDING } from '../../../src/vehicles/landing.ts';
import { Vehicle, specFor } from '../../../src/vehicles/vehicle.ts';
import { clearSpot, noClearGround, type ClearSpot, type SpotAsk, type SpotWorld } from '../../../src/world/clearGround.ts';
import { stoodAt, withFault } from './atBase.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};

type Ground = (x: number, z: number) => number;
interface Place extends SpotWorld {
  physics: Physics;
  vehicles: { pos: { x: number; z: number }; radius: number }[];
}
/** A stretch of world: its ground (a heightfield under it as the game's chunks are), its water, and nothing on it. */
async function place(ground: Ground, water = -1000, solidReach = 170): Promise<Place> {
  const physics = await Physics.create();
  const n = 128;
  const size = 512;
  const heights = new Float32Array((n + 1) ** 2);
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) heights[i * (n + 1) + j] = ground(-size / 2 + (i * size) / n, -size / 2 + (j * size) / n);
  physics.createHeightfield(-size / 2, -size / 2, size, n, heights);
  physics.world.step();
  return { physics, world: physics.world, vehicles: [], terrain: { heightAt: ground, waterHeightAt: () => water }, solidReach };
}
const boxOf = (w: number, h: number, l: number): SpotAsk['bounds'] => ({ min: [-w / 2, 0, -l / 2], max: [w / 2, h, l / 2] });
/** The YT-1300's size, and a speeder bike's. */
const YT = boxOf(29.4, 9.6, 41.2);
const BIKE = boxOf(0.9, 1.2, 2.4);
const halfOf = (b: SpotAsk['bounds']): number => Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]) / 2;
/** A vehicle stood there: in the world's list and, as the garage does it, in the physics. */
function stand(p: Place, s: ClearSpot, b: SpotAsk['bounds'], heading: number): void {
  const [w, h, l] = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
  p.vehicles.push({ pos: { x: s.x, z: s.z }, radius: Math.max(w, l) / 2 });
  const body = p.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(s.x, s.y + h / 2, s.z).setRotation({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }));
  p.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, l / 2), body);
  p.world.step();
}
const wall = (p: Place, x: number, y: number, z: number, hx: number, hy: number, hz: number): void => {
  p.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setCollisionGroups(groups(Group.exterior, Group.all)));
};
/** What of the world, the ground apart, a box of these bounds standing there meets. */
function meets(p: Place, s: ClearSpot, b: SpotAsk['bounds'], heading: number): number {
  let n = 0;
  const [w, h, l] = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
  p.world.intersectionsWithShape({ x: s.x, y: s.y + h / 2, z: s.z }, { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }, new RAPIER.Cuboid(w / 2, h / 2 - 0.1, l / 2), () => (n++, true), undefined, groups(Group.all, Group.all & ~Group.terrain));
  return n;
}
const flat: Ground = () => 0;
const apartBy = (a: ClearSpot, b: ClearSpot): number => Math.hypot(a.x - b.x, a.z - b.z);
type Search = typeof clearSpot;
const faulty = async (from: string, to: string): Promise<Search> => (await withFault<{ clearSpot: Search }>('src/world/clearGround.ts', from, to)).clearSpot;

// ---------------------------------------------------------------- the search as it stood before
const BASE = '2435701';
type Old = (this: { terrain: Any; vehicles: Any; physics: Any }, b: SpotAsk['bounds'], at: { x: number; z: number }, heading: number, animal?: boolean) => [number, number, number];
const before = ((): Old | null => {
  const text = stoodAt('src/world/world.ts', BASE);
  if (text === null) return null;
  const from = text.indexOf('  private clearGround(');
  const body = text.slice(from, text.indexOf('\n  }\n', from) + 4).replace('  private clearGround(', 'function clearGround(');
  return new Function('R', 'Group', 'groups', `${stripTypeScriptTypes(body)}\nreturn clearGround;`)(RAPIER, Group, groups) as Old;
})();

// ---------------------------------------------------------------- a small vehicle stands where it did
if (before) {
  // A town's worth of walls, crates and parked speeders on rolling ground, and somebody asking from everywhere in it.
  let seed = 7;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const rolling: Ground = (x, z) => 1.4 * Math.sin(x / 31) + 1.1 * Math.cos(z / 23);
  const p = await place(rolling, 0.4);
  for (let i = 0; i < 200; i++) wall(p, (rnd() - 0.5) * 300, 1, (rnd() - 0.5) * 300, 0.5 + rnd() * 5, 4, 0.5 + rnd() * 5);
  // Crates a metre high, which only the foot of the box asked for meets.
  for (let i = 0; i < 120; i++) {
    const x = (rnd() - 0.5) * 300;
    const z = (rnd() - 0.5) * 300;
    wall(p, x, rolling(x, z) + 0.5, z, 0.5 + rnd(), 0.5, 0.5 + rnd());
  }
  for (let i = 0; i < 40; i++) p.vehicles.push({ pos: { x: (rnd() - 0.5) * 300, z: (rnd() - 0.5) * 300 }, radius: 1 + rnd() * 6 });
  p.world.step();
  const old = { terrain: p.terrain, vehicles: p.vehicles, physics: { world: p.world } };
  const asked = Array.from({ length: 3000 }, (_, i) => ({
    bounds: i % 3 === 0 ? BIKE : i % 3 === 1 ? boxOf(2.2, 1.6, 5.4) : boxOf(3, 4, 6),
    x: (rnd() - 0.5) * 280,
    z: (rnd() - 0.5) * 280,
    heading: rnd() * Math.PI * 2,
    animal: i % 3 === 2,
  }));
  const against = (search: Search): { same: number; further: number; nowhere: number; differs: number } => {
    const n = { same: 0, further: 0, nowhere: 0, differs: 0 };
    for (const ask of asked) {
      const [x, y, z] = before.call(old, ask.bounds, ask, ask.heading, ask.animal);
      const s = search(p, ask);
      const first = (ask.bounds.max[2] - ask.bounds.min[2]) / 2 + 3;
      if (Object.is(s.x, x) && Object.is(s.y, y) && Object.is(s.z, z)) n.same++;
      // It may differ only where nothing in the first 24 metres was clear: the old one then stood it on the first spot, whatever was there.
      else if (Math.abs(Math.hypot(x - ask.x, z - ask.z) - first) >= 1e-9) n.differs++;
      else if (s.clear) n.further++;
      else n.nowhere++;
    }
    return n;
  };
  const n = against(clearSpot);
  ok(n.differs === 0 && n.same > 2700 && n.further > 20, `a small vehicle stands where it did, to the bit: ${n.same} of 3000 askings in a crowded town; ${n.further} stand clear further on, where all 24 metres were taken (${n.nowhere} nowhere)`);
  const thin = against(await faulty('new RAPIER.Cuboid(w / 2 + 0.3, h / 2, l / 2 + 0.3)', 'new RAPIER.Cuboid(w / 2 + 0.3, h / 20, l / 2 + 0.3)'));
  ok(thin.differs > 20, `and the check catches a box that passes over a crate (${thin.differs} stand elsewhere)`);
  const bad = await faulty('const first = l / 2 + 3;', 'const first = l / 2 + 4;');
  const at = { x: 0, z: 0 };
  const far = await place(flat);
  const was = before.call({ terrain: far.terrain, vehicles: [], physics: { world: far.world } }, BIKE, at, 0);
  ok(!Object.is(bad(far, { bounds: BIKE, ...at, heading: 0 }).z, was[2]) && Object.is(clearSpot(far, { bounds: BIKE, ...at, heading: 0 }).z, was[2]), 'and the check catches one moved by a metre');
} else {
  const s = clearSpot(await place(flat), { bounds: BIKE, x: 3, z: -7, heading: 0.7 });
  ok(Object.is(s.x, 3 + Math.sin(0.7) * 4.2) && Object.is(s.z, -7 + Math.cos(0.7) * 4.2), 'git cannot hand over the old search: a small vehicle on open ground stands half its length and three metres ahead');
}

// ---------------------------------------------------------------- long hulls, one after another, by somebody who does not move
async function row(search: Search, hulls: number, heading: number): Promise<{ spots: ClearSpot[]; met: number }> {
  const p = await place(flat);
  const spots: ClearSpot[] = [];
  let met = 0;
  for (let i = 0; i < hulls; i++) {
    const s = search(p, { bounds: YT, x: 5, z: 9, heading, ship: true });
    met += meets(p, s, YT, heading);
    spots.push(s);
    stand(p, s, YT, heading);
  }
  return { spots, met };
}
const closest = (spots: ClearSpot[]): number => {
  let d = Infinity;
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) d = Math.min(d, apartBy(spots[i], spots[j]));
  return d;
};
{
  const heading = 0.6;
  const { spots, met } = await row(clearSpot, 5, heading);
  ok(met === 0 && spots.every((s) => s.clear), `each of five is stood on clear ground, meeting nothing (${spots.map((s) => Math.hypot(s.x - 5, s.z - 9).toFixed(1)).join(', ')} m away)`);
  ok(Math.abs(Math.hypot(spots[0].x - 5, spots[0].z - 9) - 23.6) < 1e-9, 'the first stands half its length and three metres ahead, as it always did');
  ok(closest(spots) >= 41.2 + 0.5, `five of them, and none nearer another than their own length (${closest(spots).toFixed(1)} m between the closest middles)`);
  const ahead = (s: ClearSpot): number => (s.x - 5) * Math.sin(heading) + (s.z - 9) * Math.cos(heading);
  ok(Math.abs(ahead(spots[1]) - Math.hypot(spots[1].x - 5, spots[1].z - 9)) < 1e-6, 'the second straight ahead, past the first');
  ok(spots.every((s) => Math.hypot(s.x - 5, s.z - 9) > 20.6), 'and none over whoever asked');
  if (before) {
    const old = before;
    const was = await row((p, ask) => {
      const [x, y, z] = old.call({ terrain: p.terrain, vehicles: p.vehicles, physics: { world: p.world } }, ask.bounds, ask, ask.heading);
      return { x, y, z, clear: true };
    }, 2, heading);
    ok(closest(was.spots) === 0 && was.met > 0, 'where the search before stood the second on the first, to the metre');
  }
  const short = await row(await faulty('const far = Math.max(first + NEAR,', 'const far = -1 + 0 * Math.max(first + NEAR,'), 2, heading);
  ok(closest(short.spots) < 41.2, 'and the check catches a search that gives up after 24 metres');
}

// ---------------------------------------------------------------- a wall, and a hall a ship would fit inside
{
  const p = await place(flat);
  // A long wall across the way, forty metres ahead: no spot in the first 24 metres has room before it, and there is room past it.
  wall(p, 0, 6, 40, 90, 6, 0.5);
  p.world.step();
  const s = clearSpot(p, { bounds: YT, x: 0, z: 0, heading: 0, ship: true });
  ok(s.clear && meets(p, s, YT, 0) === 0 && Math.abs(s.x) < 1e-9 && s.z > 60, `a wall across the way: the ship stands past it, straight ahead (${s.z.toFixed(1)} m), and meets nothing`);
  // And a crate no higher than its belly just past the wall, which the hull would stand on.
  wall(p, 0, 0.8, s.z, 2, 0.8, 2);
  p.world.step();
  const over = clearSpot(p, { bounds: YT, x: 0, z: 0, heading: 0, ship: true });
  ok(over.clear && meets(p, over, YT, 0) === 0, `a low crate there as well: it stands clear of that too (${over.x.toFixed(1)}, ${over.z.toFixed(1)})`);
}
{
  // A house is a hollow shell: walls and a roof with nothing within, a hundred metres of it ahead.
  const hall = async (search: Search): Promise<{ s: ClearSpot; within: boolean }> => {
    const p = await place(flat);
    wall(p, 0, 15, 40, 60, 15, 0.5);
    wall(p, 0, 15, 160, 60, 15, 0.5);
    wall(p, -60, 15, 100, 0.5, 15, 60);
    wall(p, 60, 15, 100, 0.5, 15, 60);
    wall(p, 0, 30, 100, 60, 0.5, 60);
    p.world.step();
    const s = search(p, { bounds: YT, x: 0, z: 0, heading: 0, ship: true });
    assert.equal(meets(p, s, YT, 0) === 0, true, 'the ship meets a wall of the hall');
    return { s, within: Math.abs(s.x) < 60 && s.z > 40 && s.z < 160 };
  };
  const { s, within } = await hall(clearSpot);
  ok(s.clear && !within, `a hall it would fit inside: the ship stands outside it (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`);
  const bad = await hall(await faulty('if (beyond && at.world.castRay(', 'if (beyond && h < 0 && at.world.castRay('));
  ok(bad.within, 'and the check catches a ship stood in the hall');
}

// ---------------------------------------------------------------- a slope, and a hill
{
  // A hill of thirty-five degrees ahead and to both sides, a plain behind, and a ship already standing ahead.
  const hill: Ground = (_x, z) => Math.max(0, z + 4) * Math.tan((35 * Math.PI) / 180);
  const lean = (s: ClearSpot): number => {
    const e = 0.45 * 41.2;
    return (Math.atan((hill(s.x, s.z + e) - hill(s.x, s.z - e)) / (2 * e)) * 180) / Math.PI;
  };
  const second = async (search: Search): Promise<{ first: ClearSpot; s: ClearSpot; met: number }> => {
    const p = await place(hill);
    const ask = { bounds: YT, x: 0, z: 0, heading: 0, ship: true };
    const first = search(p, ask);
    stand(p, first, YT, 0);
    const s = search(p, ask);
    return { first, s, met: meets(p, s, YT, 0) };
  };
  const { first, s, met } = await second(clearSpot);
  ok(first.clear && Math.abs(first.z - 23.6) < 1e-9 && Object.is(first.y, hill(first.x, first.z)), 'the first ship stands on the hill it was asked for on, at the first spot, as it always did');
  ok(s.clear && met === 0 && lean(s) <= LANDING.tilt && Object.is(s.y, Math.max(hill(s.x, s.z), hill(s.x, s.z + 20.6))), `the second, which has to look further, stands where a ship may land (${lean(s).toFixed(1)} degrees, at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}), over the highest ground under it`);
  const bad = await second(await faulty('degToRad(LANDING.tilt)', 'degToRad(80)'));
  ok(lean(bad.s) > LANDING.tilt, `and the check catches one stood further up the hill (${lean(bad.s).toFixed(1)} degrees)`);
}
{
  // Ships that had to look further, on open hills: each stood as the garage stands it and stepped as the game steps it, and how far
  // the ground ever stands into the hull. It is spawned level and its springs lean it to the slope, so both are asked: as it is
  // stood, over the ground everywhere; and once it lies there, out of it but for a hand's breadth.
  const hills = async (search: Search): Promise<{ stood: number; start: number; after: number; steepest: number }> => {
    const out = { stood: 0, start: -Infinity, after: -Infinity, steepest: 0 };
    let seed = 5;
    const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let t = 0; t < 24; t++) {
      const [high, long, cx, cz, heading] = [1 + rnd() * 9, 12 + rnd() * 50, 6000 * rnd(), -5000 * rnd(), rnd() * 6.28];
      const ground: Ground = (x, z) => high * Math.sin((x + cx) / long) * Math.cos((z + cz) / (long * 0.8)) + 0.4 * Math.sin((x + z) / 7);
      const p = await place(ground);
      const b = t % 3 === 1 ? boxOf(11, 4, 12.5) : t % 3 === 2 ? boxOf(24, 8, 70) : YT;
      const [w, h, l] = [b.max[0], b.max[1], b.max[2]].map((v, i) => (i === 1 ? v : 2 * v));
      // Something across the whole of the first look.
      const d = l / 2 + 15;
      p.world.createCollider(RAPIER.ColliderDesc.cuboid(60, 60, 12).setTranslation(Math.sin(heading) * d, 0, Math.cos(heading) * d).setRotation({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }).setCollisionGroups(groups(Group.exterior, Group.all)));
      p.world.step();
      const s = search(p, { bounds: b, x: 0, z: 0, heading, ship: true });
      if (!s.clear) continue;
      out.stood++;
      const spec = specFor('ship', 'test', 'test', b);
      const model = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(w, h, l));
      hull.position.y = h / 2;
      model.add(hull);
      const v = new Vehicle(spec, model, p.physics, new THREE.Scene(), s.x, s.y + spec.hover, s.z, heading);
      const turn = new THREE.Quaternion();
      const at = new THREE.Vector3();
      const into = (): number => {
        v.quaternion(turn);
        let worst = -Infinity;
        for (let i = 0; i <= 10; i++) {
          for (let j = 0; j <= 14; j++) {
            at.set((i / 10 - 0.5) * w, 0, (j / 14 - 0.5) * l).applyQuaternion(turn).add(v.body.translation() as THREE.Vector3);
            worst = Math.max(worst, ground(at.x, at.z) - at.y);
          }
        }
        return worst;
      };
      out.start = Math.max(out.start, into());
      for (let k = 0; k < 600; k++) {
        v.update(1 / 60, p.physics, null, ground);
        p.physics.step(1 / 60);
        assert.equal(v.justHit, 0, 'a ship is never hurt by where it was stood');
      }
      out.after = Math.max(out.after, into());
      out.steepest = Math.max(out.steepest, THREE.MathUtils.radToDeg(at.set(0, 1, 0).applyQuaternion(v.quaternion(turn)).angleTo(new THREE.Vector3(0, 1, 0))));
    }
    return out;
  };
  const say = (h: { stood: number; start: number; after: number; steepest: number }): string => `${h.stood} of 24 stood, the ground ${h.start.toFixed(2)} m into the hull at most as it is stood and ${h.after.toFixed(2)} m ten seconds on, leaning ${h.steepest.toFixed(1)} degrees at most`;
  const log = console.info;
  console.info = () => {};
  const good = await hills(clearSpot);
  const low = await hills(await faulty('      y = top;', '      y = floorAt(x, z);'));
  const crest = await hills(await faulty('> BELLY) ? null : top', '> 99) ? null : top'));
  console.info = log;
  ok(good.stood >= 16 && good.steepest > 8 && good.start < 0 && good.after < 0.25, `long ships on open hills are out of the ground, as they are stood and as they lie: ${say(good)}`);
  ok(low.start > 1, `and the check catches one stood at the height of its middle, its nose in the hill (${say(low)})`);
  ok(crest.after > 0.5, `and one laid over a crest (${say(crest)})`);
}
{
  // Why the ground is judged by itself: the physics' ground answers no box, however deep in it the box lies. An engine that began
  // to would turn every slope into a wall for the first look, and this says so.
  const p = await place((x) => x * Math.tan((10 * Math.PI) / 180));
  let hits = 0;
  p.world.intersectionsWithShape({ x: 20, y: 3, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Cuboid(15, 5, 20), () => (hits++, true), undefined, groups(Group.all, Group.all));
  const ray = p.world.castRay(new RAPIER.Ray({ x: 20, y: 50, z: 0 }, { x: 0, y: -1, z: 0 }), 100, true, undefined, groups(Group.all, Group.all));
  ok(hits === 0 && ray !== null, "the physics' ground answers a ray and no box");
}

// ---------------------------------------------------------------- nowhere clear, and where solid shapes end
{
  const p = await place((x) => x * 0.02);
  for (let x = -170; x <= 170; x += 17) for (let z = -170; z <= 170; z += 17) wall(p, x, 5, z, 1, 6, 1);
  p.world.step();
  const t0 = performance.now();
  const s = clearSpot(p, { bounds: YT, x: 0, z: 0, heading: Math.PI / 2, ship: true });
  const ms = performance.now() - t0;
  ok(!s.clear && Math.abs(s.x - 23.6) < 1e-9 && Object.is(s.y, s.x * 0.02), `nowhere clear at all: said so, and the ship stands where it does today, at the height there (${ms.toFixed(0)} ms to have looked)`);
  const bad = (await faulty('return { x, y: floorAt(x, z), z, clear: false };', 'return { x, y: floorAt(ask.x, ask.z), z, clear: false };'))(p, { bounds: YT, x: 0, z: 0, heading: Math.PI / 2, ship: true });
  ok(bad.y === 0, 'and the check catches the height taken under the player');
  ok(noClearGround('YT-1300').includes('YT-1300') && !/[{}]|undefined/.test(noClearGround('YT-1300')), `the message line's words: "${noClearGround('YT-1300')}"`);
}
{
  // Three hulls of a hundred metres: the world's things have solid shapes only so far from the player, and a spot past that reads
  // as open whatever stands there.
  const big = boxOf(60, 20, 100);
  const p = await place(flat);
  let worst = 0;
  for (let i = 0; i < 3; i++) {
    const s = clearSpot(p, { bounds: big, x: 0, z: 0, heading: 0, ship: true });
    ok(s.clear && meets(p, s, big, 0) === 0, `hull ${i + 1} of a hundred metres is stood clear, ${Math.hypot(s.x, s.z).toFixed(0)} m away`);
    worst = Math.max(worst, Math.hypot(s.x, s.z) + halfOf(big));
    stand(p, s, big, 0);
  }
  ok(worst <= 170 + 1e-9, `and none of it lies further than things have solid shapes (${worst.toFixed(0)} m of 170)`);
}

// ---------------------------------------------------------------- how the world asks
{
  const src = readFileSync(resolve(ROOT, 'src/world/world.ts'), 'utf8').replace(/\r\n/g, '\n');
  ok(src.includes("return this.clearGround(b, at, heading, def.label, (kind ?? def.kind) === 'ship', def.source === 'creature');"), 'the garage stands a vehicle through it, saying what is a ship and what swims');
  ok(src.includes('terrain: this.terrain, solidReach: COLLIDER_RANGE }') && src.includes('if (!spot.clear) this.onNote?.(noClearGround(label));'), "the world hands it its own reach of solid shapes, and says in the message line where nowhere was clear");}
console.log(`clearGround: ${checks} checks passed`);
