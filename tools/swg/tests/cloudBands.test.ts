// Pass 3, W2b, item 1: the bands go (W2c's item 1, built in W2b). The shape study measured far heaps and towers drawn as stacks
// of flat saucers, and their cause in the march: shared horizontal slabs (every ray of a row starts at the layer's base plane and
// steps a share of its distance), each straddling slab drawn by one jittered sample (a ramp of its in-cloud share ending in a
// seam), and the sky light above read at the step's unjittered middle (a staircase on the same planes); past W1's walk (6 km)
// nothing re-walked such a step. The straddle, its search and `growSearch` are out, and their checks with them; his steps are even,
// so the growth over clear map, its most and its count over the tops are out with the growing steps, and their checks with them; every
// ray's samples are the same length apart wherever its band lies, so no slab is shared by a row. This holds, as the game's own code
// runs under node:
//   - the clear map's most, its start, range and the card's vector it is written into each frame (`growMost`; the column above's
//     switch, `skyAtSample`, went in the shape rebuild's step 2);
//   - what only the card runs (the column above at the sample's height, the length the lit sample takes, the clear map's most)
//     pinned as the files' text; the bench's pictures are the proof.
//   node tools/swg/tests/cloudBands.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLOUD_TUNE, CLOUD_TUNE_RANGE, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_U, writeDials } from '../../../src/sky/clouds/cloudMarch.ts';
import { marchDialGroups } from '../../../src/sky/clouds/cloudDials.ts';

const here = dirname(fileURLToPath(import.meta.url));
const src = (p: string): string => readFileSync(join(here, '../../../src', p), 'utf8').replace(/\r\n/g, '\n');

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

// ---------------------------------------------------------------- 1. the dials
{
  const T = CLOUD_TUNE;
  ok(!('skyAtSample' in T) && !('straddle' in T) && !('straddleDepth' in T) && !('searchReach' in T) && !('searchFlight' in T) && !('growMost' in T) && !('growOverTops' in T) && !('growMost' in CLOUD_TUNE_RANGE), "the growth's dials are out with the growing steps, the straddle's before them");
  const dials = marchDialGroups()[0].dials.map((d) => d.key);
  ok(!dials.some((k) => /straddle|searchReach|searchFlight|growMost|growOverTops/.test(k)), "and none is a slider in the debug menu's march group");
  writeDials(CLOUD_U);
  ok(!/u\.t11\.y =/.test(src('sky/clouds/cloudMarch.ts')), "the density's count of the cover over the tops, t11.y, is written no longer (the count is out with the growth it stopped)");
}

// (2. The straddling step's length, `straddleLengthOf`, and the wisp's share: out with the straddle.)

// ---------------------------------------------------------------- 3. what only the card runs, as the file's text
{
  const m = src('sky/clouds/cloudMarch.ts');
  // (The shape proof: the column above is read at the sample's own height, no step's middle handed in: its switch went in the shape
  // rebuild's step 2. The column above is the cut's, from its place's base.)
  ok(/const d = vec4\(dens\(p, y\)\)\.toVar\('swgCloudDen'\);/.test(m) &&!/yMid/.test(m) && /const above = max\(col\.base\.add\(colM\)\.sub\(y\), 0\);/.test(m), "the column above a lit sample is read at the sample's own height (the step's middle, a staircase on far heaps, is never taken)");
  // (His march: a sample in cloud is lit over its own step, an empty one passed; no walk, no straddle, no growth.)
  // (A kept picture's program has two more words here: its four lines each have what still gets through of their own, and a step of one stands for that line's next stretch.)
  ok(/If\(through === null \? sig\.greaterThan\(1e-7\) : sig\.greaterThan\(1e-7\)\.and\(T\.greaterThanEqual\(T1\.w\)\), \(\) => \{/.test(m) && !/clEnter|straddl|strW|strL|If\(surf,|grow\.assign/.test(m.replace(/\/\/[^\n]*\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')) && /const left = walk === null \? sig : sig\.mul\(/.test(m) && /stepLightOf\(LIGHT_NODE, S, left, cut\)/.test(m) && /const e = exp\(left\.mul\(cut\)\.negate\(\)\)/.test(m) && /const cut = \(kept !== null \? dsNow\.mul\(KEPT_LINES\) : dsNow\.sub\(over\)\)\.toVar\('swgCloudCut'\);/.test(m), 'a sample in cloud is lit over its own step (the even step or its own far one), an empty one passed; no walk, no straddle, no growth');
  // The W2b fix 2 (the realism checker's defect 1) counted the cover met only within the place's own column, so the growth ran over a
  // heap's top and under its base as over clear map (`growOverTops`); his steps are even and nothing grows, so the count, the cut's
  // cover met beside it and the fraction of the density's w it rode in are out, the layer that gave the most alone in w (read whole,
  // `int(d.w)`, by the drift and the bake's openness: the same layer as before, since the cover rode under one).
  const code3 = m.replace(/\/\/[^\n]*\n/g, '\n');
  ok(!/\binCol\b|\bcov\b|swgCloud\$\{tag\}Cov|sum\.cov|cv\.met/.test(code3), "the density counts no cover met: no column test, no cover sum, the cut's cover met read by nothing");
  // (The static wave: the full form answered the cut's margin in y where there is no cloud; now nought, the margin out with the
  // approach that read it.)
  ok(/return vec4\(sigma, select\(sigma\.greaterThan\(1e-9\), packDimHwOf\(SHAPE_NODE, \(x: Any\) => floor\(x\), dimW\.div\(sg\), hw\.div\(sg\)\), float\(0\)\), upTau, mostL\);/.test(m) && !/return vec4\(sigma, hw\.div\(max\(sigma, 1e-9\)\), upTau, mostL\);/.test(m) && !/fract\(d\.w\)/.test(code3) && /face\.slot\(int\(d\.w\), 3\)/.test(code3), "and the density's w is the layer that gave the most alone, read whole");
  // (The frame's writes of the surface walk's and the search's reaches, t6.z and t10.z, are out with them.)
  ok(!/u\.t6\.z =|u\.t10\.z =/.test(m), "the frame writes no surface walk's or straddle's reach");
}
// (4. The growth over the tops, `growOverTops`: out with the growth.)

console.log(`\ncloudBands: ${checks} checks passed`);
