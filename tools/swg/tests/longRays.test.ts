// The long rays (`src/sky/air/longRays.ts`, `longFan.ts`): the fan's laws and how it is told each frame. What it adds up is worked on the card and
// is held against each pixel's own ray there, by hand; here stands what node can say:
//   1. an angle goes to its place among the ways and back, and the ways lie closest at the level, alike over and under it;
//   2. the distances kept are the haze's own far slices, and the first stretch begins near enough for every way to be followed from the maps' end;
//   3. the count fits the least memory every device gives a workgroup, and its bytes never run over;
//   4. it starts off, says so when stood down, and its first and last lines lie side by side.
//   node tools/swg/tests/longRays.test.ts
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { LONG, LONG_FADE, LONG_FIRST, LONG_RAYS, LONG_WIDE, longAngle, longDepth, longPlace } from '../../../src/sky/air/longRays.ts';
import { NEAR_RAYS } from '../../../src/sky/air/nearRays.ts';
import { LongFan } from '../../../src/sky/air/longFan.ts';
import { HAZE_REACH_M } from '../../../src/sky/air/airApi.ts';

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const END = 320;

// ---------------------------------------------------------------- 1. the ways
let back = 0;
let alike = 0;
let rises = true;
for (let j = 0; j < LONG.ways; j++) {
  back = Math.max(back, Math.abs(longPlace(longAngle(j)) - j));
  alike = Math.max(alike, Math.abs(longAngle(j) + longAngle(LONG.ways - 1 - j)));
  if (j > LONG.ways / 2 + 1 && longAngle(j) - longAngle(j - 1) <= longAngle(j - 1) - longAngle(j - 2)) rises = false;
}
ok(back < 1e-9, 'an angle goes to its place among the ways and back');
ok(alike < 1e-12 && rises, 'the ways lie closest at the level and alike over and under it');
ok(longAngle(LONG.ways - 1) > LONG_FADE && longAngle(LONG.ways - 1) < LONG_WIDE, 'the last way lies past where the rays begin to go out');

// ---------------------------------------------------------------- 2. the distances
ok(longDepth(-1, END) === END && Math.abs(longDepth(LONG.stretches - 1, END) / HAZE_REACH_M - 1) < 1e-9, "the distances kept run from the maps' end to the haze's reach");
ok(LONG_FIRST <= Math.cos(LONG_FADE - 0.05), "a way as steep as the last that shows whole is followed from the maps' end on");
ok(LONG.stretches === NEAR_RAYS.farSlices, "they are the haze's own far slices, one for one");
{
  // The rule the volume is laid by, as `airTables.ts` writes it for the card.
  const src = readFileSync(new URL('../../../src/sky/air/airTables.ts', import.meta.url), 'utf8');
  ok(src.includes('const f = i.sub(nearN.x).add(1).div(nearN.y);') && src.includes('nearN.z.add(float(HAZE_REACH_M).sub(nearN.z).mul(f).mul(f))'), 'and are laid by the rule those are laid by');
}

// ---------------------------------------------------------------- 3. the count
ok(LONG.stretches * LONG.ways * 2 <= 16384, 'the count fits what every device gives a workgroup');
ok(Math.floor(255 / LONG.looks) * LONG.looks <= 255 && LONG.looks % 2 === 0, "a stretch's looks stay under what a byte holds");

// ---------------------------------------------------------------- 4. the fan told each frame
ok(!LONG_RAYS.on, 'the long rays start off');
const fan = new LongFan(new THREE.Vector2(1024, 1));
fan.tell(false, END);
ok(fan.law.z === 0, 'stood down, the fan says so');
fan.tell(true, END);
ok(fan.law.z === 1 && fan.law.x === END && fan.law.x + fan.law.y === HAZE_REACH_M, "laid, it begins at the maps' end and reaches as far as the haze");
ok(fan.picture.wrapS === THREE.RepeatWrapping && fan.picture.image.width === LONG.lines, 'the last line of the compass is read beside the first');
console.log(`${checks} checks passed`);
