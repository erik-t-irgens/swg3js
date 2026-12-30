// What is drawn in a pass is made ready for it (`src/world/passLend.ts`, `World.compileOne` and `compileFor`): a door to the
// outside is on the world's layer and takes the rooms' only while its rooms are drawn, so a compile with the camera on the rooms'
// layers found nothing under it, and the first draw through the doorway built its program inside the frame. The world's own two
// ways of compiling (their text, out of `world.ts`, which node cannot load whole) are run here over the game's own warm-up and the
// stand-in renderer of `warmStand.ts`, whose walk skips what the camera's layers do not hold, as three's does; and over the text as
// it stood before, which built the world's program alone.
//
// Run: node tools/swg/tests/passLend.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import * as THREE from 'three';
import { FX_LAYERS, isShadowCast, isShadowOnly } from '../../../src/core/fxRegistry.ts';
import { isFurniture, markFurniture } from '../../../src/world/furnitureHost.ts';
import { lendLayer } from '../../../src/world/passLend.ts';
import { stoodAt, withFault } from './atBase.ts';
import { standIn, street, type Any } from './warmStand.ts';

let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};
const text = (rel: string): string => readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ROOMS = 1;
const ACTOR = 31;
{
  const portal = text('src/world/portalRender.ts');
  assert.ok(portal.includes(`export const INTERIOR_LAYER = ${ROOMS};`) && portal.includes(`export const ACTOR_LAYER = ${ACTOR};`), "the layers' numbers have moved");
}

const stand = standIn();
const warmModule: Any = await import('../../../src/core/gpu/patchWarm.ts');
warmModule.WARM_PATCH.applied = true;
const warm: Any = warmModule.installWarm(stand.renderer, stand.native, { shadowNodes: () => [], lampRound: () => null, loading: () => false });

/** The world as far as a compile goes: its own methods, off the text of `world.ts`, over a scene and a rooms' proxy. */
function worldOf(src: string, lend: typeof lendLayer = lendLayer): { World: Any; scene: THREE.Scene; rooms: THREE.Scene } {
  const method = (head: string): string => {
    const at = src.indexOf(`\n  ${head}`);
    assert.ok(at > 0, `world.ts has no ${head}`);
    return src.slice(at + 1, src.indexOf('\n  }\n', at) + 5);
  };
  const parts = ['private static rootOf(', 'private withLayers<T>(', 'private static passesOf(', 'private withTarget<T>(', 'private compileFor(', 'private passScene(', 'private compileOne('].map(method);
  const code = stripTypeScriptTypes(`class World {\n  static WORLD_ONLY = [0];\n  static ROOMS_ONLY = [INTERIOR_LAYER];\n  static NO_PASSES = [];\n${parts.join('\n')}\n}`);
  const World = new Function('THREE', 'INTERIOR_LAYER', 'ACTOR_LAYER', 'isShadowCast', 'isShadowOnly', 'isFurniture', 'lendLayer', 'PASS_STATES', `${code}\nreturn World;`)(THREE, ROOMS, ACTOR, isShadowCast, isShadowOnly, isFurniture, lend, { mode: 'perPass' });
  const scene = new THREE.Scene();
  const rooms = new THREE.Scene();
  const w = new World();
  w.renderer = Object.assign(stand.renderer, { info: { programs: [] }, compile: (root: THREE.Object3D, camera: THREE.Camera, against: THREE.Object3D) => void warm.compile(root, camera, against) });
  w.camera = new THREE.PerspectiveCamera();
  w.passCursor = new WeakMap();
  w.worldCursor = new WeakMap();
  w.roomsCursor = new WeakMap();
  w.compileTarget = () => null;
  w.scene = scene;
  w.portals = { passScene: (s: THREE.Scene, layer: number) => (layer === ROOMS ? rooms : s) };
  return { World: w, scene, rooms };
}
const today = text('src/world/world.ts');

/** The passes an object is built for, by the one way or the other. */
async function builtFor(src: string, how: 'one at a time' | 'all at once', make: (scene: THREE.Scene) => THREE.Object3D): Promise<{ world: number; rooms: number; layers: boolean }> {
  const { World: w, scene, rooms } = worldOf(src);
  const o = make(scene);
  const mask = o.layers.mask;
  const eye = w.camera.layers.mask;
  stand.reset();
  await stand.task(() => {
    if (how === 'all at once') w.compileFor(w.renderer, w.camera, [o], null, false);
    else for (let turns = 0; turns < 4 && !w.compileOne(o, Number.POSITIVE_INFINITY, false).done; turns++);
  });
  await stand.run();
  return { world: stand.built.filter((b) => b.object === o && b.scene === scene).length, rooms: stand.built.filter((b) => b.object === o && b.scene === rooms).length, layers: o.layers.mask === mask && w.camera.layers.mask === eye };
}

const door = (scene: THREE.Scene): THREE.Object3D => {
  const d = street(scene, 1, 1, 'door')[0];
  d.layers.set(0);
  markFurniture(d);
  return d;
};
const chair = (scene: THREE.Scene): THREE.Object3D => {
  const c = street(scene, 1, 1, 'chair')[0];
  c.layers.set(ROOMS);
  markFurniture(c);
  return c;
};
const body = (scene: THREE.Scene): THREE.Object3D => {
  const b = street(scene, 1, 1, 'body')[0];
  b.layers.enable(ACTOR);
  return b;
};
const house = (scene: THREE.Scene): THREE.Object3D => street(scene, 1, 1)[0];
const wall = (scene: THREE.Scene): THREE.Object3D => {
  const s = street(scene, 1, 1, 'wall')[0];
  s.layers.set(ROOMS);
  return s;
};
const hidden = (scene: THREE.Scene): THREE.Object3D => {
  const h = street(scene, 1, 1, 'head')[0];
  h.layers.set(FX_LAYERS.shadowOnly);
  return h;
};

for (const how of ['one at a time', 'all at once'] as const) {
  const d = await builtFor(today, how, door);
  ok(d.world === 1 && d.rooms === 1 && d.layers, `${how}: a door to the outside is built for the world's pass and the rooms', its own layers and the camera's as they were after`);
  const c = await builtFor(today, how, chair);
  ok(c.world === 1 && c.rooms === 1 && c.layers, `${how}: a room's furniture for both, whichever its switch left it on`);
  const h = await builtFor(today, how, hidden);
  ok(h.world === 1 && h.rooms === 1 && h.layers, `${how}: what first person hides of the player for both, before it is shown again`);
  const b = await builtFor(today, how, body);
  ok(b.world === 1 && b.rooms === 1 && b.layers, `${how}: a body for both, as it was`);
  const s = await builtFor(today, how, house);
  const r = await builtFor(today, how, wall);
  ok(s.world === 1 && s.rooms === 0 && r.world === 0 && r.rooms === 1, `${how}: a house for the world's alone, a room's wall for the rooms' alone: nothing is lent a pass that does not draw it`);
}

// ---------------------------------------------------------------- several at once, some lent and some not
/** The passes each of a street's things is built for, handed over together. */
async function builtTogether(lend: typeof lendLayer): Promise<string> {
  const { World: w, scene, rooms } = worldOf(today, lend);
  const all = [door(scene), house(scene), door(scene), wall(scene)];
  const masks = all.map((o) => o.layers.mask);
  stand.reset();
  await stand.task(() => w.compileFor(w.renderer, w.camera, all, null, false));
  await stand.run();
  assert.ok(all.every((o, i) => o.layers.mask === masks[i]), 'each has its own layers alone again');
  const n = (o: THREE.Object3D, s: THREE.Scene): number => stand.built.filter((b) => b.object === o && b.scene === s).length;
  return all.map((o) => `${n(o, scene)}/${n(o, rooms)}`).join(' ');
}
const { lendLayer: first } = await withFault<{ lendLayer: typeof lendLayer }>('src/world/passLend.ts', '    o.layers.enable(layer);\n', '    o.layers.enable(layer);\n    break;\n');
{
  const is = await builtTogether(lendLayer);
  ok(is === '1/1 1/0 1/1 0/1', `a door, a house, another door and a room's wall at once: each built for its own passes and no other (${is})`);
  const bad = await builtTogether(first);
  ok(bad === '1/1 1/0 1/0 0/1', `the check catches a second door lent nothing (${bad})`);
}

// ---------------------------------------------------------------- the code before, and a fault planted
const before = stoodAt('src/world/world.ts', '2435701');
if (before !== null) {
  for (const how of ['one at a time', 'all at once'] as const) {
    const d = await builtFor(before, how, door);
    ok(d.world === 1 && d.rooms === 0, `${how}: the code before built the door for the world's pass alone`);
  }
}
for (const [how, from] of [['one at a time', 'lendLayer(one, camera, layer, () => '], ['all at once', 'lendLayer(list, camera, layer, () => ']] as const) {
  assert.equal(today.split(from).length, 2, `the fault's place has moved: ${from}`);
  const d = await builtFor(today.replace(from, '((fn) => fn())(() => '), how, door);
  ok(d.rooms === 0, `${how}: the check catches a compile that lends nothing`);
}

// ---------------------------------------------------------------- the lending itself
{
  const camera = new THREE.PerspectiveCamera();
  camera.layers.set(ROOMS);
  camera.layers.enable(ACTOR);
  /** The masks of two objects that lack the layer and of one that has it, while they are lent it and after a compile that throws. */
  const masks = (lend: typeof lendLayer): { within: number[]; after: number[] } => {
    const all = [new THREE.Object3D(), new THREE.Object3D(), new THREE.Object3D()];
    all[1].layers.set(5);
    all[2].layers.set(ROOMS);
    let within: number[] = [];
    assert.throws(() =>
      lend(all, camera, ROOMS, () => {
        within = all.map((o) => o.layers.mask);
        throw new Error('a compile that throws');
      }),
    );
    return { within, after: all.map((o) => o.layers.mask) };
  };
  const own = [1, 1 << 5, 1 << ROOMS];
  const is = masks(lendLayer);
  assert.deepEqual(is.within, [1 | (1 << ROOMS), (1 << 5) | (1 << ROOMS), 1 << ROOMS]);
  assert.deepEqual(is.after, own);
  ok(true, 'each object keeps its own layers beside the one lent, and has them alone again after a compile that throws');
  ok(masks(first).within[1] === 1 << 5, 'the check catches the second of them lent nothing');
}

console.log(`passLend: ${checks} checks passed`);
