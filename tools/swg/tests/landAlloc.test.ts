// The ground read for the map makes nothing on a real world's terrain, near and far, nor the water over a lake (`landAllocOwn.ts`): twelve fresh processes a path,
// the worst of them under a byte a frame. Skipped where no world with a far bake is converted on this PC.
//
// Run: node tools/swg/tests/landAlloc.test.ts
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dozen } from './allocLoop.ts';
import { bakedWorlds } from './horizonWorld.ts';

let checks = 0;
const file = fileURLToPath(new URL('./landAllocOwn.ts', import.meta.url));
if (!bakedWorlds().length) console.log('note no baked world on disk: nothing to read');
else {
  const ways = [['tiles', "the near ground, the far tiles' grids and nothing past them"], ['bake', "the near ground and the far ground's bake"]];
  if (bakedWorlds().includes('talus')) ways.push(['lake', 'the water in and about a lake']);
  for (const [way, what] of ways) {
    const { good, words } = await dozen(file, [way], (a) => a.read > 300 && a.whole > 900);
    assert.ok(good, `${what}: ${words}`);
    checks++;
    console.log(`ok   ${what}: ${words}`);
  }
}
console.log(`\nlandAlloc: ${checks} checks passed`);
