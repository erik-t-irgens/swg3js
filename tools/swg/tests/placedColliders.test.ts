// Things put down in play are solid: the real streamer and the real physics, driven in node.
//
// A house a player puts down was walked through and fallen through for two passes because the size tier it
// was filed in kept its object list on a copy of the region's (`buildTier`), and the collider sweep walks the
// tier's list. The same fault took collision off every travel terminal, fitting and saved prop stood on
// arrival. This puts houses and crates down the ways the game does and asks the physics itself: a ray down
// through a house's middle meets its roof, and the game's own indoor ray meets its room's floor. It also
// holds the two holes the runtime loop had while a placement was compiling (its tier unloading, and a later
// placement taken away), the per-tier instance count, and the three-way `solid` rule that keeps our seats
// from ever being solid. Nothing is written; only counts are printed.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { INDOOR_FILTER, ROCK_AT, THREE, boxGeo, gatePrepare, loadedOf, makeStreamer, type Harness, type SnapshotObject } from './streamHarness.ts';

// After the harness, never beside it: a static import here would be resolved before the harness has put
// its stub in front of the particle player, and that module will not load under plain node.
const { COLLIDER_MIN_RADIUS, collidesByRule } = await import('../../../src/world/layoutStream.ts');

let passed = 0;
function ok(cond: boolean, what: string): void {
  assert.ok(cond, what);
  passed++;
  console.log(`ok   ${what}`);
}
const near = (a: number | null, b: number, tol = 0.05): boolean => a !== null && Math.abs(a - b) <= tol;

/** How many colliders the thing filed under `key` has this instant (-1 for none filed). */
const colliders = (h: Harness, key: string): number => h.stream.placedState(key)?.colliders ?? -1;
/** The house's roof is at 8 m and its room's floor at 0.3 m; nothing else in these worlds is under it. */
const ROOF = 8;
const FLOOR = 0.3;

// ---------------------------------------------------------------------------------------------
// 1-5: one world, the rock in region (0,0) and two houses put down in region (1,0), which holds nothing.
{
  const h = await makeStreamer();
  const home = { x: 300, z: 100 };
  await h.settle(home);
  ok(h.rayDown(ROCK_AT.x, ROCK_AT.z, 40) !== null && near(h.rayDown(ROCK_AT.x, ROCK_AT.z, 40), 30), "the world's own rock is solid once its tier has loaded");
  ok(h.s.regions.get('1,0') === undefined, 'and the region the house goes in holds nothing yet');

  // 1. Into a region whose size tier holds nothing: the tier loads for the house alone.
  await h.put('home:A', 'house', home.x, home.z);
  await h.settle(home);
  const state = h.stream.placedState('home:A');
  ok(state !== null && state.tier === 0 && state.tierLoaded, '1: the house files in tier 0, and that tier has loaded for it');
  ok(colliders(h, 'home:A') === 2, `1: once a sweep has run it has a collider for its shell and one for its room (${colliders(h, 'home:A')})`);
  ok(near(h.rayDown(home.x, home.z), ROOF), `1: a ray down through its middle meets its roof (${h.rayDown(home.x, home.z)})`);
  ok(near(h.rayDown(home.x, home.z, 20, INDOOR_FILTER), FLOOR), `1: and the game's own indoor ray passes the shell and meets its room's floor (${h.rayDown(home.x, home.z, 20, INDOOR_FILTER)})`);
  const b = h.stream.buildingOf('home:A');
  ok(b !== null && h.stream.cellsSolid({ building: b, cell: 1 }), '1: a body standing in its room is told its floor is there');
  ok(h.tiersShareLists() > 0, "1: every loaded tier's object list is its region's own array");

  // 2. A second house into that tier, which was built with a placement in it.
  const second = { x: 300, z: 200 };
  await h.put('home:C', 'house', second.x, second.z);
  await h.settle(home);
  ok(colliders(h, 'home:C') === 2 && near(h.rayDown(second.x, second.z), ROOF), '2: a second house into a tier built with a placement in it is solid too');
  ok(colliders(h, 'home:A') === 2, '2: and the first still is');

  // 3. Away past every tier's reach and back: both tiers unload and load again with the houses in them.
  await h.settle({ x: 5000, z: 5000 });
  ok(colliders(h, 'home:A') === 0 && h.rayDown(home.x, home.z) === null, '3: five kilometres off, the house has no collision (its tier has gone)');
  await h.settle(home);
  ok(colliders(h, 'home:A') === 2 && colliders(h, 'home:C') === 2, '3: back again, both houses have their colliders again');
  ok(near(h.rayDown(home.x, home.z), ROOF) && near(h.rayDown(second.x, second.z, 20, INDOOR_FILTER), FLOOR), '3: a ray meets one roof and the indoor ray the other floor');
  ok(near(h.rayDown(ROCK_AT.x, ROCK_AT.z, 40), 30), '3: and the rock beside them is still solid');
  ok(h.tiersShareLists() > 0, "3: every tier loaded again shares its region's list");

  // 4. One house taken up: exactly its meshes and its colliders go.
  const before = h.scene.children.length;
  const rec = h.s.runtime.get(h.s.placedByKey.get('home:A'));
  ok(rec && rec.meshes.length === 2, '4: a house stood in play has meshes of its own (its shell and its floor)');
  ok(h.stream.unplace('home:A'), '4: it can be taken up');
  await h.settle(home);
  ok(before - h.scene.children.length === rec.meshes.length, `4: the scene loses exactly its meshes (${before - h.scene.children.length})`);
  ok(h.meshesAt(home.x, home.z) === 0 && h.stream.placedState('home:A') === null && !h.hasRecord('home:A'), '4: nothing of it is left standing or filed');
  ok(h.rayDown(home.x, home.z) === null, '4: and nothing is under where it stood');
  ok(colliders(h, 'home:C') === 2 && near(h.rayDown(ROCK_AT.x, ROCK_AT.z, 40), 30), '4: the other house and the rock are still solid');

  // 5. Every tier unloaded: the count comes back to nought.
  ok(h.stream.tierReport().loadedInstances > 0, '5: with the player there, the tiers hold instances');
  await h.settle({ x: 9000, z: 9000 });
  ok(h.tiersShareLists() === 0, '5: nine kilometres off, no tier is loaded');
  ok(h.stream.tierReport().loadedInstances === 0, `5: and the instance count is 0 (${h.stream.tierReport().loadedInstances})`);
  ok(h.stream.colliderCount === 0, '5: and no collider is left');

  // 6. The three-way rule, on things the size of a crate (tier 2) in the rock's region.
  ok(COLLIDER_MIN_RADIUS === 1.5, 'the size floor is 1.5 m of radius');
  ok(collidesByRule({ radius: 2 } as never) && !collidesByRule({ radius: 0.4 } as never), '6: absent, the size decides');
  ok(collidesByRule({ radius: 0.4, solid: true } as never) && !collidesByRule({ radius: 2, solid: false } as never), '6: true is solid whatever the size, false never');
}

// 6, in the world: the snapshot's own crate, a seat of ours and a terminal.
{
  const crateAt = { x: 60, z: 60 };
  const h = await makeStreamer([
    { template: 'object/rock', model: 'rock', x: -ROCK_AT.x, y: 0, z: ROCK_AT.z, q: [1, 0, 0, 0], radius: 40 },
    { template: 'object/crate', model: 'crate', x: -crateAt.x, y: 0, z: crateAt.z, q: [1, 0, 0, 0], radius: 2 },
  ]);
  await h.settle(ROCK_AT);
  await h.put('seat:1', 'crate', 70, 60, { radius: 2, solid: false });
  await h.put('travel:1', 'crate', 80, 60, { radius: 0.4, solid: true });
  await h.settle(ROCK_AT);
  ok(h.stream.placedState('seat:1')?.tierLoaded === true && h.stream.placedState('travel:1')?.tierLoaded === true, '6: both stand in a loaded tier');
  ok(colliders(h, 'seat:1') === 0 && h.rayDown(70, 60) === null, '6: a placement with solid false and a radius of 2 is never solid (a seat of ours under a seated person)');
  ok(colliders(h, 'travel:1') === 1 && near(h.rayDown(80, 60), 1), '6: one with solid true and a radius of 0.4 is (a travel terminal)');
  ok(near(h.rayDown(crateAt.x, crateAt.z), 1), "6: and the snapshot's own crate of radius 2, which says nothing, is solid by its size");
  // And the perch's question agrees with the sweep: a seat is never a floor to wait for.
  ok(h.s.floorAsk.collides(h.s.placedByKey.get('seat:1')) === false && h.s.floorAsk.collides(h.s.placedByKey.get('travel:1')) === true, "6: the perch's own idea of what is ever solid is the sweep's");
}

// ---------------------------------------------------------------------------------------------
// 7. The tier unloads while the first of two placements in it is being compiled.
{
  const h = await makeStreamer();
  const gate = gatePrepare(h.stream);
  const far = { x: 20000, z: 20000 };
  const at = { x: 6100, z: 100 };
  await h.settle(far, 2);
  await h.put('home:P', 'house', at.x, at.z);
  await h.put('home:Q', 'house', at.x, at.z + 60);
  ok(h.stream.placedState('home:P')?.tierLoaded === false, '7: two houses put down in a tier that has not loaded');
  gate.arm();
  for (let i = 0; i < 20 && !gate.held; i++) await h.settle(at, 1);
  ok(gate.held, "7: walking in starts the tier's build, which stops in the first house's compile");
  ok(h.stream.placedState('home:P')?.tierLoaded === true, '7: the tier is already recorded as loaded');
  await h.settle({ x: at.x + 5000, z: at.z }, 2);
  ok(h.stream.placedState('home:P')?.tierLoaded === false, '7: five kilometres off, it unloads while the compile still waits');
  gate.open();
  await h.settle({ x: at.x + 5000, z: at.z }, 5);
  ok(h.meshesAt(at.x, at.z) === 0 && h.meshesAt(at.x, at.z + 60) === 0, '7: once the compile ends, no mesh of either house stands in the scene');
  ok(!h.hasRecord('home:P') && !h.hasRecord('home:Q'), '7: and the streamer keeps no record for either');
  ok(h.stream.tierReport().loadedInstances === 0, `7: and the instance count is 0 (${h.stream.tierReport().loadedInstances})`);
  // Walked back in, both are built and solid as if nothing had happened.
  await h.settle(at);
  ok(colliders(h, 'home:P') === 2 && colliders(h, 'home:Q') === 2, '7: walked back in, both are built and solid');
  ok(h.meshesAt(at.x, at.z) === 2 && h.meshesAt(at.x, at.z + 60) === 2, '7: each with its own two meshes, once');
}

// 8. A placement taken away while an earlier one in its tier is being compiled.
{
  const h = await makeStreamer();
  const gate = gatePrepare(h.stream);
  const at = { x: -6100, z: 100 };
  await h.settle({ x: 20000, z: 20000 }, 2);
  await h.put('home:R', 'house', at.x, at.z);
  await h.put('home:S', 'house', at.x, at.z + 60);
  gate.arm();
  for (let i = 0; i < 20 && !gate.held; i++) await h.settle(at, 1);
  ok(gate.held, "8: the tier's build stops in the first house's compile");
  ok(h.stream.unplace('home:S'), '8: the second house is taken away meanwhile');
  gate.open();
  await h.settle(at);
  ok(h.meshesAt(at.x, at.z + 60) === 0 && !h.hasRecord('home:S'), '8: it is never built: no mesh of it stands, and no record keeps one');
  ok(colliders(h, 'home:R') === 2 && h.meshesAt(at.x, at.z) === 2, '8: and the first is built and solid');
  ok(h.stream.tierReport().loadedInstances === 1, `8: the tier holds the one instance (${h.stream.tierReport().loadedInstances})`);
  await h.settle({ x: 20000, z: 20000 }, 2);
  ok(h.stream.tierReport().loadedInstances === 0, '8: and none once it has unloaded');
}

// 9. What a house picked up and moved leaves where it stood (`hostedBy`, the count `World.thingsInside` hands the
//    pick-up): the things put down in its rooms, counted while it stands, let go of as it comes up, and filed under
//    it again only if it is put down where its rooms cover them.
{
  const h = await makeStreamer();
  const at = { x: 300, z: 100 };
  await h.settle(at);
  const q = new THREE.Quaternion();
  await h.stream.place({ model: 'hall', template: 'home:H', x: at.x, y: 0, z: at.z, q, radius: 10, solid: true });
  // Two crates in its room on its floor, and one outside its walls.
  await h.stream.place({ model: 'crate', template: 'prop:in1', x: at.x + 2, y: 0.3, z: at.z + 3, q, radius: 0.5, inside: true });
  await h.stream.place({ model: 'crate', template: 'prop:in2', x: at.x - 3, y: 0.3, z: at.z - 2, q, radius: 0.5, inside: true });
  await h.stream.place({ model: 'crate', template: 'prop:out', x: at.x + 30, y: 0, z: at.z, q, radius: 0.5 });
  await h.settle(at);
  ok(h.stream.hostedBy('home:H') === 2, `9: a house counts the two things put down in its rooms, and not the one outside (${h.stream.hostedBy('home:H')})`);
  ok(h.stream.hostedBy('home:none') === 0 && h.stream.hostedBy('prop:in1') === 0, '9: a key nothing is filed under, or a thing that hosts nothing, counts none');
  // Taken up: it hosts nothing any more, and what stood in it still stands, where it stood.
  ok(h.stream.unplace('home:H') && h.stream.hostedBy('home:H') === 0, '9: taken up, it counts none');
  const in1 = h.s.placedByKey.get('prop:in1');
  ok(!!in1 && !in1.host && in1.x === at.x + 2 && h.stream.placedState('prop:in1') !== null && h.stream.placedState('prop:in2') !== null, '9: and the things that stood in it are still filed where they stood, with no host');
  // Put down a long way off, it takes none of them with it.
  await h.stream.place({ model: 'hall', template: 'home:H', x: at.x + 200, y: 0, z: at.z, q, radius: 10, solid: true });
  ok(h.stream.hostedBy('home:H') === 0 && !h.s.placedByKey.get('prop:in1').host, '9: moved a long way off, it hosts none of what stood in it');
  // Put down where it stood again, its rooms cover them, and they are filed under it again (`rehostAround`).
  h.stream.unplace('home:H');
  await h.stream.place({ model: 'hall', template: 'home:H', x: at.x, y: 0, z: at.z, q, radius: 10, solid: true });
  await h.settle(at);
  ok(h.stream.hostedBy('home:H') === 2 && h.s.placedByKey.get('prop:in1').host === h.s.placedByKey.get('home:H'), '9: put back over them, its rooms take both again');
}

// ---------------------------------------------------------------------------------------------
// 10-16. The one queue the solids are made from, a piece at a time. The clock the maker keeps its time by is the test's own from
// here on: a collider made takes `cost` milliseconds and nothing else takes any, so no answer turns on how fast this machine is.
const { loadOld } = await import('./oldModules.ts');
const { withFault } = await import('./atBase.ts');
const { RAPIER } = await import('../../../src/core/physics.ts');
const { FALLING_WATER_SHADERS } = await import('../../../src/world/walkThrough.ts');
const { BASIN_WATER_SHADERS } = await import('../../../src/world/surfaces.ts');
const { SOLID_SHARE, SOLID_REACH_LEAST, COLLIDER_RANGE, LayoutStreamer } = await import('../../../src/world/layoutStream.ts');
const { setHullShapes } = await import('../../../src/vehicles/hullShapes.ts');
const { HULL_SHAPES_FORMAT, packShell } = await import('../../../src/vehicles/hullWrap.ts');

const STREAM = 'src/world/layoutStream.ts';
type StreamModule = typeof import('../../../src/world/layoutStream.ts');
/** The streamer as it stood before there was a queue; null where git cannot give it. */
const before = await loadOld<StreamModule>([STREAM, 'src/world/furnitureHost.ts'], STREAM, 'ffe84e1');
/** Today's with nothing made at once, however near it is. */
const nothingAtOnce = await withFault<StreamModule>(STREAM, 'const waits = job.near > reach;', 'const waits = true;');
let clock = 0;
let cost = 0;
Object.defineProperty(performance, 'now', { configurable: true, value: () => clock });
type Prims = Parameters<typeof loadedOf>[1];
type World = Harness & { made: number };
type Extra = NonNullable<Parameters<typeof makeStreamer>[1]>;

/** A streamer whose colliders are counted and take their time. */
async function world(objects: SnapshotObject[], extra: Extra = {}): Promise<World> {
  const h = (await makeStreamer(objects, extra)) as World;
  h.made = 0;
  const make = h.physics.world.createCollider.bind(h.physics.world);
  h.physics.world.createCollider = ((d: never, b: never) => {
    h.made++;
    clock += cost;
    return make(d, b);
  }) as never;
  return h;
}
const def = (id: string, x: number, y: number, z: number) => ({ id, file: `${id}.glb`, bounds: { min: [-x, 0, -z], max: [x, y, z] }, triangles: 12 });
/** One of the snapshot's, at a place in the game's own frame (the snapshot's x is mirrored). */
const thing = (model: string, x: number, z: number, radius: number): SnapshotObject => ({ template: `object/${model}`, model, x: -x, y: 0, z, q: [1, 0, 0, 0], radius });
/** As a space zone's streamer is made. */
const huge = (S: StreamModule['LayoutStreamer']) => class extends S {
  constructor(...[scene, physics, pack, layout, effects, o]: ConstructorParameters<StreamModule['LayoutStreamer']>) {
    super(scene, physics, pack, layout, effects, { ...o, hugeColliders: true });
  }
};
/** A tower of six pieces, each a solid of its own: four walls and a roof of its outside, and last the floor of its one room. */
const TOWER = def('tower', 5, 20, 5);
const towerPrims = (): Prims => [
  ...[[10, 20, 0.5, 0, 0, 4.75], [10, 20, 0.5, 0, 0, -4.75], [0.5, 20, 10, 4.75, 0, 0], [0.5, 20, 10, -4.75, 0, 0], [10, 0.5, 10, 0, 19.5, 0]].map(([w, t, d, x, y, z]) => ({ geometry: boxGeo(w, t, d, y).translate(x, 0, z), cell: 0 })),
  { geometry: boxGeo(9, 0.3, 9, 0), cell: 1 },
];
const tower = (): Extra => ({ defs: [TOWER], models: { tower: loadedOf(TOWER, towerPrims(), [new THREE.Box3(new THREE.Vector3(-4.5, 0, -4.5), new THREE.Vector3(4.5, 19, 4.5))]) } });
/** A thing so big that its solids are wanted with its tier: a hull, a ball of 9,800 triangles to be cut up and a pane, with the box round it as its shell or with none. */
const CARRIER = { id: 'carrier', file: 'carrier.glb', bounds: { min: [-100, 0, -250], max: [100, 60, 250] }, triangles: 9824 };
const carrier = (shell: boolean): Extra => {
  const hull = boxGeo(200, 60, 500, 0);
  setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: shell ? { 'tatooine/carrier.glb': { bytes: 1, parts: [], shell: packShell({ points: hull.getAttribute('position').array, tris: hull.getIndex()!.array }) } } : {} });
  const pane = Object.assign(new THREE.MeshStandardMaterial(), { userData: { invisible: true } });
  return { defs: [CARRIER], models: { carrier: loadedOf(CARRIER, [{ geometry: hull, cell: -1 }, { geometry: new THREE.SphereGeometry(30, 100, 50), cell: 0 }, { geometry: boxGeo(9, 9, 9, 0), cell: 1, material: pane }]) } };
};
const CARRIER_AT: SnapshotObject = { ...thing('carrier', 30, 40, 700), y: 200, q: [Math.SQRT1_2, 0, Math.SQRT1_2, 0] };
const at = new THREE.Vector3();
/** One frame of the game: the streamer, then the world's step. */
const frame = (h: World, x: number, z: number, dt: number): void => {
  h.stream.update(at.set(x, 0, z), null, dt);
  h.physics.step(dt);
};
const turn = (): Promise<void> => new Promise((r) => setImmediate(r));
/** The player kept at a place till what loads there is in, as behind a loading screen: with no limit of time, unless one is given. */
const stay = async (h: World, x: number, z: number, n = 12, dt?: number): Promise<void> => {
  for (let i = 0; i < n; i++) {
    h.stream.update(at.set(x, 0, z), null, dt);
    await turn();
    h.physics.stepOnce();
  }
};
/** Everything solid let go of, or what one model stands, and wanted again: as if its tier had come in just now. */
const again = (h: World, model?: string): void => {
  for (const o of [...h.s.colliders.keys()]) if (!model || o.model === model) h.s.removeColliders(o);
  h.s.lastColliderX = Number.NaN;
  h.made = 0;
};

// 10. What is solid when the queue is empty is what the streamer before it made: every collider's triangles, place, groups and
//     friction, the template its surface is looked up by, and which are panes.
{
  const m = (name: string, data: Record<string, unknown> = {}): THREE.Material => Object.assign(new THREE.MeshStandardMaterial({ name }), { userData: data });
  const flat = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(18).fill(1), 3));
  const MIX = def('mix', 6, 6, 6);
  const mix = loadedOf(MIX, [
    { geometry: boxGeo(12, 1, 12, 0), cell: -1 },
    { geometry: boxGeo(12, 6, 0.2, 0), cell: 0, material: m('a decal', { decal: true }) },
    { geometry: boxGeo(1, 6, 12, 0).toNonIndexed(), cell: 0 },
    { geometry: boxGeo(3, 5, 3, 0), cell: 0, material: m([...FALLING_WATER_SHADERS][0]) },
    { geometry: boxGeo(4, 1, 4, 1), cell: 0, material: m([...BASIN_WATER_SHADERS][0]) },
    { geometry: boxGeo(2, 2, 0.1, 1), cell: 0, material: m('glass', { invisible: true }) },
    { geometry: flat, cell: 0 },
    { geometry: boxGeo(5, 0.3, 5, 0), cell: 1 },
    { geometry: boxGeo(1, 1, 1, 0), cell: 1, material: m('drawn only', { swgNoCollide: true }) },
  ]);
  (mix as { colliderOnly?: unknown }).colliderOnly = [{ geometry: boxGeo(2, 9, 2, 0), material: m('stand-in'), cell: -1 }];
  const TREE = { ...def('tree', 3, 8, 3), collision: { kind: 'CMPA', shapes: [{ t: 'cyl', c: [0, 0, 0], r: 0.3, h: 3 }, { t: 'cyl', c: [0, 3, 0], r: 0.2, h: 2 }] } };
  /** Every solid there is, in words. */
  const solids = (h: World): string[] => {
    const own = new Map<number, string>();
    for (const [o, cols] of h.s.colliders as Map<{ template: string; x: number; z: number }, { handle: number }[]>) for (const c of cols) own.set(c.handle, `${o.template} ${o.x} ${o.z}`);
    const out: string[] = [];
    h.physics.world.forEachCollider((c) => {
      const s = c.shape as { type: number; vertices?: Float32Array; indices?: Uint32Array; radius?: number; halfHeight?: number };
      const t = c.translation();
      const q = c.rotation();
      out.push([own.get(c.handle), s.type, createHash('sha1').update(new Uint8Array(s.vertices?.buffer ?? new ArrayBuffer(0))).update(new Uint8Array(s.indices?.buffer ?? new ArrayBuffer(0))).digest('hex').slice(0, 10), s.radius, s.halfHeight, t.x, t.y, t.z, q.x, q.y, q.z, q.w, c.collisionGroups(), c.solverGroups(), c.friction(), h.stream.templateOfCollider(c.handle), h.physics.isPane(c.handle)].join(' '));
    });
    return out.sort();
  };
  const stand = async (S: StreamModule['LayoutStreamer'], step: number | undefined): Promise<string[]> => {
    const h = await world([thing('rock', 100, 100, 40), thing('mix', 60, 60, 12), thing('crate', 50, 60, 2), thing('tree', 40, 90, 4)], { Streamer: S as never, defs: [MIX, TREE as never], models: { mix, tree: loadedOf(TREE as never, [{ geometry: boxGeo(6, 5, 6, 3), cell: -1 }]) }, flora: ['tree'] });
    h.stream.waterSurface = () => ({ mesh: new THREE.Mesh(), remove() {} }) as never;
    await stay(h, ROCK_AT.x, ROCK_AT.z);
    const q = [0, Math.SQRT1_2, 0, Math.SQRT1_2] as [number, number, number, number];
    const row = (key: string, model: string, x: number, z: number, more = {}) => h.stream.standPermanent({ key: `place/${key}`, model, x, y: 0, z, q, inside: false, ...more } as never, h.s.pack);
    row('mix', 'mix', 80, 40, { solid: true, scale: [2, 3, 0.5] });
    row('heard', 'crate', 60, 40, { solid: true, effectsOf: 'object/what/it/is' });
    row('tree', 'tree', 70, 90, { scale: [2, 2, 2] });
    await h.put('home:H', 'house', 130, 60);
    await h.put('prop:in', 'crate', 131, 61, { radius: 2, inside: true });
    await stay(h, 90, 70, 200);
    if (step) {
      // All of it let go of and wanted again, at ten milliseconds a solid, which is more than a frame's share.
      again(h);
      cost = 10;
      for (frames = 0; !frames || h.stream.collidersPending; frames++) frame(h, 90, 70, step);
      cost = 0;
    }
    return solids(h);
  };
  let frames = 0;
  const now = await stand(LayoutStreamer, undefined);
  const slowly = await stand(LayoutStreamer, 1 / 144);
  ok(now.length === 19 && frames > 15 && JSON.stringify(slowly) === JSON.stringify(now), `10: made at once or over ${frames} frames, a small town is the same ${now.length} solids`);
  const sum = createHash('sha1').update(now.join('\n')).digest('hex').slice(0, 12);
  if (before) ok(JSON.stringify(await stand(before.LayoutStreamer, undefined)) === JSON.stringify(now), "10: and they are the old streamer's own, solid for solid: triangles, place, groups, friction, template and panes");
  ok(sum === '15af89a4ea37', `10: which came to ${sum}, written down here for a checkout with no history`);
  // The one thing a space zone stands that is wanted with its tier: its shell first, then its primitives cut up.
  for (const shell of [true, false]) {
    const fly = async (S: StreamModule['LayoutStreamer']): Promise<string[]> => {
      const h = await world([CARRIER_AT], { ...carrier(shell), Streamer: huge(S) as never });
      await stay(h, 0, 0, 100);
      const out = solids(h);
      await stay(h, 90000, 0, 4);
      ok(h.physics.world.colliders.len() === 0 && h.physics.outlineCount() === 0, '10: (and gone with its tier)');
      return out;
    };
    const made = await fly(LayoutStreamer);
    ok(made.length === (shell ? 6 : 5) && (!before || JSON.stringify(made) === JSON.stringify(await fly(before.LayoutStreamer))), `10: a thing as big as a town, ${shell ? 'with a shell and its plating left to it' : 'with no shell'}, is the old one's own ${made.length} solids`);
  }
  setHullShapes(null);
}

// 11. A wall behind 400 other solids, all wanted by one step of twelve metres: walked at, and flown at.
{
  const WALL = def('wall', 1, 30, 40);
  const BLOCK = def('block', 6, 6, 6);
  const extra = (S?: unknown): Extra => ({
    ...(S ? { Streamer: S as never } : {}),
    defs: [WALL, BLOCK],
    // (The wall is of twenty pieces itself, and the one across the way is the last.)
    models: { wall: loadedOf(WALL, Array.from({ length: 20 }, (_, i) => ({ geometry: i < 19 ? boxGeo(2, 1, 80, 10 + i) : boxGeo(2, 10, 80, 0), cell: -1 }))), block: loadedOf(BLOCK, Array.from({ length: 20 }, (_, i) => ({ geometry: boxGeo(1, 6, 1, 0).translate(-5 + (i % 5) * 2, 0, -5 + Math.floor(i / 5) * 3), cell: -1 }))) },
  });
  // The way comes in along x; the wall across it at nought; twenty blocks of twenty pieces to either side of it; and the load distance
  // of each such that they are all wanted 240 m before the wall.
  const by = (model: string, x: number, z: number): SnapshotObject => thing(model, x, z, Math.hypot(x + 240, z) - COLLIDER_RANGE);
  const town = [by('wall', 0, 0), ...Array.from({ length: 20 }, (_, i) => by('block', -8 - Math.floor(i / 2) * 5, i % 2 ? 30 : -30))];
  const go = async (speed: number, fps: number, S?: unknown): Promise<{ stopped: boolean; clear: number; most: number; worst: number }> => {
    const h = await world(town, extra(S));
    cost = 0;
    await stay(h, -700, 0);
    h.made = 0;
    cost = 3;
    const dt = 1 / fps;
    const ray = new RAPIER.Ray({ x: 0, y: 2, z: 0 }, { x: 1, y: 0, z: 0 });
    // (The wall's near face is a metre short of nought. A walk begins close by where all of it is wanted.)
    let x = speed < 50 ? -260 : -700;
    if (speed < 50) for (; x > -262; x -= 1) frame(h, x, 0, 1);
    const r = { stopped: false, clear: 0, most: 0, worst: 0 };
    while (x < 0) {
      const t = clock;
      const n = h.made;
      frame(h, x, 0, dt);
      const took = clock - t;
      r.worst = Math.max(r.worst, took);
      r.most = Math.max(r.most, h.made - n);
      ray.origin.x = x;
      const hit = h.physics.world.castRay(ray, 2000, true);
      if (hit && !r.clear) r.clear = hit.timeOfImpact / speed;
      // The body's own way this frame, and what is met on it.
      if (hit && hit.timeOfImpact <= speed * dt) {
        r.stopped = Math.abs(x + hit.timeOfImpact + 1) < 0.01;
        break;
      }
      x += speed * dt;
    }
    return r;
  };
  let least = Infinity;
  for (const speed of [7, 300, 600]) {
    const all = [];
    for (const fps of [144, 60, 30]) all.push(await go(speed, fps));
    ok(all.every((r) => r.stopped), `11: at ${speed} m/s the wall stops a body at 144, 60 and 30 frames a second (solid ${all.map((r) => r.clear.toFixed(2)).join(', ')} s before it is reached; ${all.map((r) => r.most).join(', ')} solids in the fullest frame)`);
    least = Math.min(least, ...all.map((r) => r.clear));
    // A walk's frames never hold more than their share and the piece that ran over it.
    if (speed === 7) ok(all.every((r, i) => r.worst <= (1000 / [144, 60, 30][i]) * SOLID_SHARE + cost), `11: and no frame of the walk spends more on solids than its share and one piece (${all.map((r) => r.worst.toFixed(0)).join(', ')} ms, at three for a solid)`);
  }
  ok(least > 0.05, `11: the least time to spare is ${least.toFixed(3)} s`);
  if (before) {
    const r = await go(7, 144, before.LayoutStreamer);
    ok(r.most === 420, `11: the old streamer made all ${r.most} in one frame`);
  }
  ok(!(await go(600, 30, nothingAtOnce.LayoutStreamer)).stopped, '11: (and without what is near being made at once the wall is flown through)');
}

// 12. A frame's share is of its time, and of fifty milliseconds at the most; and a queue always ends, however long one piece takes.
{
  const h = await world([thing('tower', 100, 0, 20)], tower());
  cost = 0;
  await stay(h, 20, 0);
  const one = (ms: number, dt: number): number => {
    again(h);
    cost = ms;
    h.stream.update(at.set(20, 0, 0), null, dt);
    return h.made;
  };
  const few = [one(1, 1 / 144), one(1, 0.023), one(1, 0.05), one(2, 0.05), one(2, 5), one(500, 1 / 144)];
  ok(few.join() === '2,4,6,5,5,1', `12: of six pieces a frame makes its share: ${few.join(', ')} (a sixth of its time, no more than a sixth of fifty milliseconds, and one at least)`);
  let frames = 0;
  while (h.stream.collidersPending && frames < 100) {
    frame(h, 20, 0, 1 / 144);
    frames++;
  }
  ok(frames === 5 && h.stream.colliderCount === 1, `12: a piece of half a second each, the tower is whole ${frames} frames later all the same`);
}

// 13. Begun is not made: until its last piece is in and the world has stepped, whoever asks is told to wait.
{
  const asks = async (S?: unknown): Promise<string[]> => {
    const h = await world([thing('tower', 100, 0, 20), thing('rock', 0, 60, 40)], { ...tower(), ...(S ? { Streamer: S as never } : {}) });
    cost = 0;
    await stay(h, 20, 0);
    again(h, 'tower');
    cost = 10;
    const tw = [...h.stream.buildings].find((v) => v.object?.model === 'tower')!;
    // The room's floor under a body in it; the floor under one perched over the tower, and over the rock, which has long been
    // solid; whether there may be something still to come within a metre; what may be taken cover behind; and what a screen waits for.
    const said = (): string => [h.stream.cellsSolid({ building: tw, cell: 1 }) ? 'floor' : 'none', h.stream.builtAt(100, 0), h.stream.builtAt(0, 60), h.stream.solidsWait(101, 0, 1) ? 'waits' : 'clear', h.stream.solidsWait(70, 0, 1) ? 'waits' : 'clear', h.stream.blockerCount, h.stream.collidersPending].join(' ');
    const out: string[] = [];
    for (let i = 0; i < 6; i++) {
      h.stream.update(at.set(20, 0, 0), null, 1 / 60);
      const unstepped = said();
      h.physics.stepOnce();
      out.push(`${h.made}: ${unstepped}, ${said()}`);
    }
    return out;
  };
  const right = [1, 2, 3, 4, 5].map((n) => `${n}: none coming built waits clear 1 1, none coming built waits clear 1 1`).concat('6: floor coming built waits clear 2 0, floor built built clear clear 2 0').join('\n');
  const said = (await asks()).join('\n');
  ok(said === right, `13: a building with one of its six pieces in, and with five, is told of as one that is still to come, and the floor beside it as one that stands\n${said}`);
  for (const [what, from, to] of [
    ["the room's floor", 'return !b.object || this.wholeAt.has(b.object);', 'return !b.object || this.colliders.has(b.object);'],
    ['the floor under a perch', 'solid: (o) => this.wholeAt.has(o),\n    stepped: (o) => this.physics.steps > (this.wholeAt.get(o) ?? Infinity),', 'solid: (o) => this.colliders.has(o),\n    stepped: () => true,'],
    ['a floor that has long stood', '(this.wholeAt.get(o) ?? Infinity)', 'Math.max(...this.wholeAt.values())'],
    ['room to put something down', 'if (this.freshAt === this.physics.steps) for (const job of this.fresh)', 'for (const job of [] as SolidJob[])'],
  ]) ok((await asks((await withFault<StreamModule>(STREAM, from, to)).LayoutStreamer)).join('\n') !== right, `13: (and the check catches ${what} told of wrongly)`);
}

// 14. Taken away while it waits, at every step of the way: nothing of it stays, and it can come again.
{
  /** What the physics and the streamer still hold of anything. */
  const left = (h: World): string => [h.physics.world.colliders.len(), h.physics.outlineCount(), h.physics.paneCount(), h.s.colliderTemplate.size, h.s.colliders.size, h.s.wholeAt.size, h.s.solidQueue.length].join(' ');
  const big_ = carrier(true);
  const pane = Object.assign(new THREE.MeshStandardMaterial(), { userData: { invisible: true } });
  const towers = tower();
  towers.models!.tower.primitives[1].material = pane;
  const key = 'place/t';
  const ways: [string, (h: World) => unknown][] = [
    ['taken up', (h) => h.stream.unplace(key)],
    ["taken away by the world's removal file", (h) => h.stream.hideObject(h.s.objects[0])],
    ['left behind', (h) => stay(h, 90000, 0, 3, 1 / 60)],
    ['its world left', (h) => h.stream.dispose()],
  ];
  const run = async (S: unknown, big: boolean, how: (h: World) => unknown, placed: boolean, pieces: number): Promise<{ pieces: number; left: string; back: string }> => {
    const objects = placed ? [] : [big ? { ...CARRIER_AT, x: -1100 } : thing('tower', 100, 0, 20)];
    const h = await world(objects, { ...(big ? big_ : towers), Streamer: S as never });
    if (placed) h.stream.standPermanent({ key, model: 'tower', x: 100, y: 0, z: 0, q: [0, 0, 0, 1], inside: false, solid: true } as never, h.s.pack);
    cost = 0;
    await stay(h, 20, 0);
    const whole = left(h);
    again(h);
    cost = 10;
    // The big one is wanted with its tier, which `again` does not bring in anew.
    if (big) h.s.wantSolid(h.s.objects[0]);
    let n = 0;
    while (n < pieces && h.stream.collidersPending) {
      h.stream.update(at.set(20, 0, 0), null, 1 / 144);
      n++;
    }
    if (pieces === 0) h.s.sweepSolids(20, 0);
    assert.equal(h.s.colliders.size, 1, 'begun');
    await how(h);
    const after = left(h);
    cost = 0;
    if (!h.s.disposed) await stay(h, 20, 0);
    return { pieces: n, left: after, back: h.s.disposed ? 'gone' : left(h) === whole ? 'whole' : 'nothing' };
  };
  const all = async (S: StreamModule['LayoutStreamer'], bigToo: boolean): Promise<string[]> => {
    const wrong: string[] = [];
    let tried = 0;
    for (const big of bigToo ? [false, true] : [false]) {
      for (const [what, how] of ways) {
        if (big && what === 'taken up') continue;
        for (let n = 0; ; n++) {
          const r = await run(big ? huge(S) : S, big, how, what === 'taken up', n);
          tried++;
          if (r.left !== '0 0 0 0 0 0 0') wrong.push(`${what} after ${r.pieces} pieces leaves ${r.left}`);
          if (r.back !== (what === 'its world left' ? 'gone' : what === 'left behind' ? 'whole' : 'nothing')) wrong.push(`${what} after ${r.pieces} pieces and gone back to: ${r.back}`);
          if (r.pieces < n) break;
        }
      }
    }
    return [`${tried}`, ...wrong];
  };
  const [tried, ...wrong] = await all(LayoutStreamer, true);
  ok(!wrong.length && Number(tried) > 40, `14: ${tried} times a tower or a very big ship half made was taken up, hidden, left behind or its world left: nothing of it stays, and gone back to it is whole again${wrong.length ? `: ${wrong.join('; ')}` : ''}`);
  // (A thing still in the queue whose solids were let go of has nowhere to put the next: the streamer throws.)
  const kept = await withFault<StreamModule>(STREAM, 'if (!this.wholeAt.delete(o)) this.unqueue(o);', 'this.wholeAt.delete(o);');
  await assert.rejects(() => all(kept.LayoutStreamer, false), TypeError);
  ok(true, '14: (and the check catches one that stays in the queue)');

  // A piece the engine will not have is said once, as it was when the whole thing was made in one go: nothing of the thing
  // stays, what waits behind it is made, and the next sweep wants it again.
  const refused = async (S?: unknown): Promise<string> => {
    const h = await world([thing('tower', 100, 0, 20), thing('rock', 0, 60, 40)], { ...tower(), ...(S ? { Streamer: S as never } : {}) });
    cost = 0;
    await stay(h, 60, 0);
    const whole = left(h);
    const it = h.s.objects.find((o: SnapshotObject) => o.model === 'tower');
    const make = h.physics.world.createCollider;
    h.physics.world.createCollider = ((d: never, b: never) => {
      if (h.s.colliders.get(it)?.length === 2) throw new Error('not this one');
      return make(d, b);
    }) as never;
    again(h);
    cost = 3;
    let threw = 0;
    for (let i = 0; i < 20; i++) {
      try {
        frame(h, 60, 0, 1 / 144);
      } catch {
        threw++;
      }
    }
    const said = `${threw}: ${left(h)}`;
    h.physics.world.createCollider = make;
    cost = 0;
    await stay(h, 75, 0);
    return `${said}, ${left(h) === whole ? 'whole' : 'not whole'}`;
  };
  const right = '1: 1 0 0 1 1 1 0, whole';
  const said = await refused();
  ok(said === right, `14: a piece the engine will not have costs one word of it and not the solids behind it (${said})`);
  ok((await refused((await withFault<StreamModule>(STREAM, 'this.removeColliders(job.o);\n        throw err;', 'throw err;')).LayoutStreamer)) !== right, '14: (and the check catches a queue that stops at it)');
}

// 15. Nobody is let go before what they could reach is solid: after a jump, where a flight without walls ends (2,000 m/s, noclip's
//     most), a ship's, a passenger's off a shuttle, a runner's, somebody put down elsewhere in one frame, and in a hidden tab.
{
  const stop = async (speed: number, fps: number, S?: unknown): Promise<{ waited: number; met: boolean }> => {
    const h = await world([thing('tower', 100, 0, 20)], { ...tower(), ...(S ? { Streamer: S as never } : {}) });
    cost = 0;
    await stay(h, -700, 0);
    cost = 6;
    const dt = 1 / fps;
    // To three metres before the tower's wall, and there on their feet.
    const end = 92;
    for (let x = speed < 100 ? -120 : -700; x < end; x += speed * dt) frame(h, x, 0, dt);
    let waited = 0;
    for (let i = 0; i < fps; i++) {
      h.stream.update(at.set(end, 0, 0), null, dt);
      h.physics.stepOnce();
      if (h.stream.solidsWait(end, 0, SOLID_REACH_LEAST)) waited++;
    }
    return { waited, met: h.physics.world.castRay(new RAPIER.Ray({ x: end, y: 2, z: 0 }, { x: 1, y: 0, z: 0 }), 5, true) !== null };
  };
  for (const [who, speed] of [['noclip', 2000], ['a ship', 600], ['a passenger off a shuttle', 60], ['a runner', 7]] as const) {
    const r = [await stop(speed, 144), await stop(speed, 30)];
    ok(r.every((x) => x.waited === 0 && x.met), `15: ${who}, stopped at ${speed} m/s three metres before a wall, never stands there with it still to be made`);
  }
  ok((await stop(2000, 30, nothingAtOnce.LayoutStreamer)).waited > 0, '15: (and the check catches a wall that is)');

  const h = await world([thing('tower', 100, 0, 20)], tower());
  cost = 5;
  await stay(h, -700, 0);
  h.stream.update(at.set(60, 0, 0), null, 1 / 144);
  h.physics.stepOnce();
  ok(h.stream.collidersPending === 0 && !h.stream.solidsWait(100, 0, 10), '15: somebody put down 760 m off in one frame finds it whole after that frame, though nobody said it was a jump');
  // A jump: the world is moved under a closed tunnel or a screen, whose wait asks `settled` and `collidersPending`.
  const j = await world([thing('tower', 100, 0, 20)], tower());
  j.stream.update(at.set(60, 0, 0));
  for (let i = 0; i < 12; i++) await turn();
  ok(j.stream.settled(60, 0) && j.stream.collidersPending > 0 && j.made === 0, '15: a jump: the tower is loaded and nobody has yet asked what of it is wanted, and whoever waits is told to wait on');
  j.stream.finishSolids();
  ok(j.made === 6 && j.stream.collidersPending === 0 && j.stream.solidsWait(60, 0, 40), '15: in a hidden tab, where no frame asks, whoever waits has it made');
  j.physics.stepOnce();
  ok(!j.stream.solidsWait(60, 0, 40), '15: and the next step has it seen');
  again(j);
  j.stream.update(at.set(60, 0, 0));
  ok(j.made === 6 && j.stream.collidersPending === 0, '15: and behind a screen one update makes it all, however long it takes');
}

// 16. For a rope, a shot or a drop of rain at a wall that is still to be made: the nearest is made first, so it is the far ones that
//     may be missed, and for how long is what the queue holds over the frame's share.
{
  const order = async (S?: unknown): Promise<string> => {
    const h = await world([thing('tower', -150, 0, 20), thing('tower', 60, 0, 20), thing('tower', 120, 0, 20)], { ...tower(), ...(S ? { Streamer: S as never } : {}) });
    cost = 0;
    await stay(h, 20, 0);
    again(h);
    cost = 1;
    const seen: string[] = [];
    for (let i = 1; i <= 60 && seen.length < 3; i++) {
      h.stream.update(at.set(20, 0, 0), null, 1 / 144);
      h.physics.stepOnce();
      // Down onto its roof, which is its last piece but one.
      for (const [off, x] of [[40, 60], [100, 120], [170, -150]]) if (!seen.some((s) => s.startsWith(`${off} m`)) && h.rayDown(x, 0, 40) === 20) seen.push(`${off} m in frame ${i}`);
    }
    return seen.join(', ');
  };
  const right = '40 m in frame 3, 100 m in frame 6, 170 m in frame 9';
  const now = await order();
  ok(now === right, `16: three towers of six pieces, two pieces a frame, are met by a ray in the order they stand off: ${now}`);
  ok((await order((await withFault<StreamModule>(STREAM, 'if (other.near < job.near) job = other;', 'void other;')).LayoutStreamer)) !== right, '16: (and the check catches them made in the order they were wanted)');
}

console.log(`\n${passed} checks passed`);
