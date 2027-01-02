// What the player's hands do every frame makes nothing: `handsAllocOwn.ts`'s paths, a ship flown by pointing and its views, and the new
// guns' own rules, each in twelve processes at once, since which calls the compiler builds in changes from run to run. (A shot is an
// event, with a few numbers of its own, and the guns' path fires one now and then.)
//
// Run: node tools/swg/tests/handsAlloc.test.ts
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dozen, type Made } from './allocLoop.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./handsAllocOwn.ts', import.meta.url));
for (const [path, says, fair] of [
  ['fly', 'a ship flown by the mark, in air and in space, pulled, rolled, boosted and let slide', (a: Made) => a.pulled > 1000 && a.rolled > 1000 && a.space > 10_000],
  ['slow', 'the same hands over the old flight', () => true],
  ['views', 'the view from behind, from the seat, and the shake', () => true],
  ['lead', 'the lead on a ship that turns, and the mark going along with it', (a: Made) => a.leads > 10_000],
  ['turn', 'a turn part of the way between two', () => true],
  ['gun', "the new guns' rules, the kick and the scope", (a: Made) => a.shots > 100],
  ['sight', 'whom the sight is on, asked a few times a second', (a: Made) => a.asked > 1000],
] as const) {
  const { good, words } = await dozen(file, [path], fair);
  ok(good, `${says}: ${words}`);
}
console.log(`\nhandsAlloc: ${checks} checks passed`);
