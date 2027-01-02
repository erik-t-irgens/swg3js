// The grip handling's frames make nothing (`src/vehicles/gripDrive.ts` and its three models, the race drive's own part of it, a pod's
// pieces stepped and drawn with it, the close view): `gripAllocOwn.ts`'s six hulls, one held at a wall and the view, each in twelve
// processes at once, since which calls the compiler builds in changes from run to run. Under a byte a frame: a landing, a wall met and a
// part lost are events, each with a few numbers of its own.
//
// Run: node tools/swg/tests/gripAlloc.test.ts
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dozen, type Made } from './allocLoop.ts';
import { bakedWorlds } from './horizonWorld.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./gripAllocOwn.ts', import.meta.url));
const drove = (a: Made) => a.planned > 50_000 && a.rubbed > 10_000 && a.near > 25_000;
const pod = (a: Made) => drove(a) && a.pieced > 100_000;
for (const [hull, says, fair] of [
  ['pod', 'a pod over hills, ditches and cliffs', (a: Made) => pod(a) && a.landed > 250],
  ['bike', 'a racing bike over the same', (a: Made) => drove(a) && a.landed > 250],
  ['travel', 'a speeder getting about', (a: Made) => drove(a) && a.landed > 250],
  ['seated', 'a landspeeder getting about', (a: Made) => drove(a) && a.landed > 100],
  ['stones', 'a pod among rocks its feelers find', (a: Made) => pod(a) && a.hits > 50_000],
  ['walls', 'a pod down a lane of race walls', pod],
  ['held', 'a hull held slow at a wall with the steer over, after driving on', (a: Made) => a.held > 40_000],
  ['view', 'the steering by the way it goes and the close view', () => true],
] as const) {
  const { good, words } = await dozen(file, [hull], fair);
  ok(good, `${says}: ${words}`);
}
// And over a real world's ground, read as the game reads it: fractions, which the table above is too kind to hold. What is left is three's own
// turn of the hull into angles and the seldom-run ways (coasting, a crash), which the compiler never comes to.
if (!bakedWorlds().length) console.log('note no baked world on disk: the real ground is skipped');
else
  for (const [hull, says] of [['pod', 'a pod over a real world'], ['travel', 'a speeder getting about one']] as const) {
    const { good, words } = await dozen(file, [hull, 'world'], (a) => a.planned > 50_000 && a.rubbed > 10_000, 4);
    ok(good, `${says}: ${words}`);
  }
console.log(`\ngripAlloc: ${checks} checks passed`);
