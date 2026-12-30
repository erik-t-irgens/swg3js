// What holds a lamp must not shade it (`src/world/lamps/lampHold.ts`): the place a lamp's shadow is seen from, found over the shapes
// of the house. In a small room of its own here, with a lamp in each kind of trouble SOE's have; then how the game asks for it
// (`lampHolds.ts`): once a kind of house, off the frame, one record a lamp.
//
// Run: node tools/swg/tests/lampHold.test.ts
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { HOLD_TUNE, HouseRays, answersOf, holdOf, spotsOf, type HoldShape } from '../../../src/world/lamps/lampHold.ts';
import { LampHolds, type HeldIn } from '../../../src/world/lamps/lampHolds.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

/** The six faces of a box, drawn from outside, or from inside (`turned`), as a room's walls are. */
function boxFaces(min: number[], max: number[], turned: boolean, skip = -1): number[] {
  const out: number[] = [];
  const [x0, y0, z0] = min;
  const [x1, y1, z1] = max;
  const quads = [
    [x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1],
    [x0, y0, z1, x0, y1, z1, x0, y1, z0, x0, y0, z0],
    [x0, y1, z0, x0, y1, z1, x1, y1, z1, x1, y1, z0],
    [x0, y0, z1, x0, y0, z0, x1, y0, z0, x1, y0, z1],
    [x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1],
    [x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0],
  ];
  quads.forEach((q, i) => {
    if (i === skip) return;
    const c = [0, 3, 6, 9].map((k) => q.slice(k, k + 3));
    const order = turned ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    for (const k of order) out.push(...c[k]);
  });
  return out;
}

// A room 8 by 3 by 6 metres, its walls seen from inside alone; a lamp's body hung from the ceiling, a crate on the floor; and a second room next to it.
const walls = boxFaces([0, 0, 0], [8, 3, 6], true);
const body = boxFaces([3.8, 2.6, 2.8], [4.2, 3, 3.2], false);
const crate = boxFaces([5, 0, 2.5], [6, 1, 3.5], false);
const next = boxFaces([8.3, 0, 0], [12, 3, 6], true);
const shapes: HoldShape[] = [
  { corners: Float32Array.from(walls), order: null, cell: 1, both: false },
  { corners: Float32Array.from(body), order: null, cell: 1, both: false },
  { corners: Float32Array.from(crate), order: null, cell: 1, both: false },
  { corners: Float32Array.from(next), order: null, cell: 2, both: false },
];

// ---- 1. The rule. ----
{
  const house = new HouseRays(shapes);
  ok(house.count === 48, 'the pieces of a house are read into one tree, twelve faces a box');
  ok(Math.abs(house.hit(4, 1.5, 1, 0, 1, 0, 0, 10, 0) - 1.5) < 1e-6 && house.hit(4, 1.5, 1, 0, 1, 0, 0, 10, 1) < 0, "a ray to the ceiling from in the room meets its drawn side: nothing there casts, as three draws a shadow");
  ok(Math.abs(house.hit(4, 5, 1, 0, -1, 0, 0, 10, 1) - 2) < 1e-6, 'and from above it is stopped by its back');
  const spots = spotsOf(house, 1);
  ok(spots.at.length / 6 > 100 && spots.at.length % 6 === 0, `the room is judged by spots of its own faces (${spots.at.length / 6})`);
  let bad = 0;
  for (let k = 0; k < spots.at.length; k += 6) {
    const [x, y, z] = spots.at.slice(k, k + 3);
    // The crate stands on the floor: what it covers nobody sees. (Its own underside looks down, where no lamp of the room lights it.)
    if (y < 1e-6 && spots.at[k + 4] > 0 && x > 5.02 && x < 5.98 && z > 2.52 && z < 3.48) bad++;
    if (x > 8.01) bad++;
  }
  ok(bad === 0, 'none of them where nobody can see, under the crate, and none of another room');
  const at = (x: number, y: number, z: number, cell = 1, range = 12): ReturnType<typeof holdOf> => holdOf(house, cell === 1 ? spots : spotsOf(house, cell), { x, y, z, range, cell });

  const free = at(2, 2, 3);
  ok(!free.none && free.x === 0 && free.y === 0 && free.z === 0 && free.near === 0.1 && free.after > 0.9, `a lamp that hangs free keeps its own place (${(free.after * 100).toFixed(0)} of 100 of its light passes)`);
  const inside = at(4, 2.8, 3);
  ok(inside.before < 0.1 && inside.after > 0.85 && !inside.none, `one in the middle of its own body: ${(inside.before * 100).toFixed(0)} of 100 passes from its place, ${(inside.after * 100).toFixed(0)} from where its shadow is seen`);
  const above = at(2, 3.9, 3);
  ok(above.before < 0.1 && above.after > 0.85 && !above.none && above.y < -0.9 && above.y > -HOLD_TUNE.most && Math.hypot(above.x, above.z) < 0.6, `one 0.9 m above the ceiling: its shadow is seen from ${(-above.y).toFixed(2)} m under it, in the room, ${Math.hypot(above.x, above.z).toFixed(2)} m aside`);
  const far = at(4, 3 + HOLD_TUNE.most + 1.5, 3);
  ok(far.none && far.x === 0 && far.y === 0 && far.z === 0, 'one farther above than a shadow may be moved has none, and lights as before');
  const other = at(10, 1.5, 3, 1, 1.5);
  ok(other.none, 'one that lights nothing of the room it is of has none');
  const crated = at(5.5, 0.5, 3);
  ok(!crated.none && crated.after > crated.before + HOLD_TUNE.wins && Math.hypot(crated.x, crated.y, crated.z) < HOLD_TUNE.most, 'one inside a solid thing on the floor is seen from outside it');
  // The rule moves a shadow only for a good deal more light.
  let moved = 0;
  let worse = 0;
  for (let k = 0; k < 60; k++) {
    const h = at(0.5 + ((k * 0.37) % 7), 0.4 + ((k * 0.61) % 2.4), 0.5 + ((k * 0.53) % 5));
    const off = h.near !== 0.1 || h.x !== 0 || h.y !== 0 || h.z !== 0;
    if (off) moved++;
    if (h.after < h.before - 1e-9 || (off && h.after < h.before + HOLD_TUNE.wins - 1e-9)) worse++;
  }
  ok(worse === 0, `over sixty places of the room none is made worse, and none moved for less than a tenth more light (${moved} moved)`);
  const again = at(4, 2.8, 3);
  assert.deepEqual(again, inside);
  ok(true, 'asked again the answer is the same to the bit');
  const answers = [...answersOf({ id: 3, shapes, lamps: Array.from({ length: 30 }, (_, i) => ({ x: 1 + i * 0.2, y: 2, z: 3, range: 12, cell: 1 })) })];
  ok(answers.length === 3 && answers.every((a, i) => a.from === i * 12 && a.last === (i === 2)) && answers.reduce((n, a) => n + a.holds.length, 0) === 30, "a big house's lamps are answered a dozen at a time, those asked for first before the rest");
}

// ---- 2. How the game asks. ----
{
  const wall = new THREE.MeshBasicMaterial();
  const glass = new THREE.MeshBasicMaterial({ transparent: true });
  const geometry = (c: number[]): THREE.BufferGeometry => new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(Float32Array.from(c), 3));
  const lights = [
    { type: 2, position: [4, 2.8, 3], attenuation: [0, 0, 1] },
    { type: 2, position: [2, 2, 3], attenuation: [0, 0, 1] },
    { type: 0, position: [0, 0, 0], attenuation: [1, 0, 0] },
  ];
  const house: HeldIn = {
    primitives: [
      { geometry: geometry(walls), material: wall, cell: 1 },
      { geometry: geometry(body), material: wall, cell: 1 },
      { geometry: geometry(crate), material: glass, cell: 1 },
      { geometry: geometry(boxFaces([-50, -1, -50], [50, 40, 50], false)), material: wall, cell: 0 },
    ],
    def: { cells: [{ index: 1, lights }] },
  };
  let asked = 0;
  const holds = new LampHolds((m) => {
    asked++;
    return (m as THREE.Material).transparent !== true;
  });
  const before = (house.primitives[0].geometry.getAttribute('position').array as Float32Array).slice();
  const first = holds.of(house, { x: 2, y: 2, z: 3, range: 9, cell: 1 });
  ok(!first.ready, 'a lamp asked for is handed its record at once, not yet known');
  ok(holds.of(house, { x: 2, y: 2, z: 3, range: 9, cell: 1 }) === first && asked === 0, 'the same record each time, and nothing worked out in that call');
  await new Promise((r) => setTimeout(r, 0));
  ok(first.ready && !first.none && first.y === 0, 'known when the page has had its turn (in the game a worker says it)');
  ok(holds.stats.worked === 3 && asked === 3, "the house's other lamps are worked out with it, its fill left out, and its outside is not read");
  ok(holds.stats.moved === 1 && holds.stats.noRoom === 0, 'the one in its body has its shadow moved');
  assert.deepEqual(house.primitives[0].geometry.getAttribute('position').array, before);
  ok(house.primitives[0].geometry.getAttribute('position').array.length === before.length, "the house's own numbers stay where they are: the worker is handed copies");
}

console.log(`\nlampHold: ${checks} checks passed`);
