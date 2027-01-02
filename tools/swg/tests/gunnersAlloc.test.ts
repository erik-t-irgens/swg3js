// What a ship's guns and the gunners who aren't players do every frame makes nothing: `gunnersAllocOwn.ts`'s paths, each in twelve
// processes at once, since which calls the compiler builds in changes from run to run.
//
// Run: node tools/swg/tests/gunnersAlloc.test.ts
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dozen, type Made } from './allocLoop.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./gunnersAllocOwn.ts', import.meta.url));
for (const [path, says, fair] of [
  ['turret', "two guns turned and stepped, over their own ship's table and to the end of a turn", (a: Made) => a.edges > 1000 && a.lifted > 1000],
  ['gunner', 'two gunners picking, following, firing and looking about', (a: Made) => a.shots > 1000 && a.picks > 10_000 && a.idle > 1000],
  ['ship', 'a whole ship with six others round it, you at a gun, computers at both and your trigger at the controls', (a: Made) => a.shots > 1000 && a.leads > 1000 && a.called > 1000 && a.edges > 100],
] as const) {
  const { good, words } = await dozen(file, [path], fair);
  ok(good, `${says}: ${words}`);
}
console.log(`\ngunnersAlloc: ${checks} checks passed`);
