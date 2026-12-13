// Pass 3, W2b, item 1: the bands go (W2c's item 1, built in W2b). The shape study measured far heaps and towers drawn as stacks
// of flat saucers, and their cause in the march: shared horizontal slabs (every ray of a row starts at the layer's base plane and
// steps a share of its distance), each straddling slab drawn by one jittered sample (a ramp of its in-cloud share ending in a
// seam), and the sky light above read at the step's unjittered middle (a staircase on the same planes); past W1's walk (6 km)
// nothing re-walked such a step. (The lean round: the straddle, its search and `growSearch` are out on this branch, and their checks
// with them: on foot the straddle ran only past the fine walk's allowance and past 6 km, so the fine walk is what meets a far heap's
// surface now; the bench's pictures say where that moved the picture. The 2016 version, `c2016/2a`: the steps are even, his, so the
// growth over clear map, its most and its count over the tops are out with the growing steps, and their checks with them; every ray's
// samples are the same length apart wherever its band lies, so no slab is shared by a row.) This holds, as the game's own code runs under node:
//   - the clear map's most, its start, range and the card's vector it is written into each frame (`growMost`; the column above's
//     switch, `skyAtSample`, went in the shape rebuild's step 2);
//   - what only the card runs (the column above at the sample's height, the length the lit sample takes, the clear map's most)
//     pinned as the files' text; the bench's pictures are the proof.
//   node tools/swg/tests/cloudBands.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHAPE_NUM } from '../../../src/sky/clouds/cloudShape.ts';
import { CLOUD_TYPES, CLOUD_TYPE_FLOATS, packTypes } from '../../../src/sky/clouds/cloudLayers.ts';
import { PROFILE_LOOK, PROFILE_TYPE_FLOATS, blendProfileType, newProfileAt, newProfileType, packProfileTypes, profileAt, profileLookNumbers } from '../../../src/sky/clouds/cloudProfile.ts';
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
  ok(!('skyAtSample' in T) && !('straddle' in T) && !('straddleDepth' in T) && !('searchReach' in T) && !('searchFlight' in T) && !('growMost' in T) && !('growOverTops' in T) && !('growMost' in CLOUD_TUNE_RANGE), "the growth's dials are out with the growing steps (the 2016 version), the straddle's before them");
  const dials = marchDialGroups()[0].dials.map((d) => d.key);
  ok(!dials.some((k) => /straddle|searchReach|searchFlight|growMost|growOverTops/.test(k)), "and none is a slider in the debug menu's march group");
  writeDials(CLOUD_U);
  ok(!/u\.t11\.y =/.test(src('sky/clouds/cloudMarch.ts')), "the density's count of the cover over the tops, t11.y, is written no longer (the count is out with the growth it stopped)");
}

// (2. The straddling step's length, `straddleLengthOf`, and the wisp's share: out on this branch with the straddle.)

// ---------------------------------------------------------------- 3. what only the card runs, as the file's text
{
  const m = src('sky/clouds/cloudMarch.ts');
  // (The shape proof: the density takes a wider footprint, `stepMip`; the column above is read at the sample's own height, no
  // step's middle handed in: its switch went in the shape rebuild's step 2.)
  ok(/const d = vec4\(dens\(p, y, max\(tm\.mul\(T14\.x\), dsNow\.mul\(PL5\.y\)\)\)\)\.toVar\('swgCloudDen'\);/.test(m) && !/yMid/.test(m) && /const above = max\(b0\.add\(colM\)\.sub\(y\), 0\);/.test(m), "the column above a lit sample is read at the sample's own height (the step's middle, a staircase on far heaps, is never taken)");
  // (The 2016 version: a sample in cloud is lit over its own step, an empty one passed; no walk, no straddle, no growth.)
  ok(/If\(sig\.greaterThan\(1e-7\), \(\) => \{/.test(m) && !/clEnter|straddl|strW|strL|If\(surf,|grow\.assign/.test(m.replace(/\/\/[^\n]*\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')) && /stepLightOf\(LIGHT_NODE, S, sig, dsNow\)/.test(m) && /const e = exp\(sig\.mul\(dsNow\)\.negate\(\)\)/.test(m), 'a sample in cloud is lit over its own step (2b: the even step or its own far one), an empty one passed; no walk, no straddle, no growth');
  // The W2b fix 2 (the realism checker's defect 1) counted the cover met only within the place's own column, so the growth ran over a
  // heap's top and under its base as over clear map (`growOverTops`); the 2016 version's steps are even and nothing grows, so the count,
  // the cut's cover met beside it and the fraction of the density's w it rode in are out, the layer that gave the most alone in w (read
  // whole, `int(d.w)`, by the drift and the bake's openness: the same layer as before, since the cover rode under one).
  const code3 = m.replace(/\/\/[^\n]*\n/g, '\n');
  ok(/const b0 = float\(heapBaseOf\(SHAPE_NODE, s0\.x, s0\.y, m\.z, R\.t11\.x\)\)\.toVar\(`swgCloud\$\{tag\}B0`\);\n\s*const h = float\(heapShareOf\(SHAPE_NODE, y, b0, s0\.y\)\)\.toVar\(`swgCloud\$\{tag\}H`\);\n\s*If\(m\.x\.greaterThan\(1e-3\), \(\) => \{/.test(code3) && !/\binCol\b|\bcov\b|swgCloud\$\{tag\}Cov|sum\.cov|cv\.met/.test(code3), "the density counts no cover met: no column test, no cover sum, the cut's cover met read by nothing");
  // (The static wave: the full form answered the cut's margin in y where there is no cloud; the lean round: nought, the margin out on
  // this branch with the approach that read it.)
  ok(/return vec4\(sigma, select\(sigma\.greaterThan\(1e-9\), packDimHwOf\(SHAPE_NODE, \(x: Any\) => floor\(x\), dimW\.div\(sg\), hw\.div\(sg\)\), float\(0\)\), upTau, mostL\);/.test(m) && /return vec4\(sigma, hw\.div\(max\(sigma, 1e-9\)\), upTau, mostL\);/.test(m) && !/fract\(d\.w\)/.test(code3) && /face\.slot\(int\(d\.w\), 3\)/.test(code3), "and the density's w is the layer that gave the most alone, read whole");
  // The density is nought outside that column whatever the grade (so counting the air there clear moves no cloud it draws):
  // under its base the bottom curve is nought, over its column the top curve is. Its own function, over numbers.
  const curvesF = new Float32Array(PROFILE_TYPE_FLOATS);
  packProfileTypes(curvesF);
  const typesF = new Float32Array(CLOUD_TYPE_FLOATS);
  packTypes(typesF);
  const iCu = CLOUD_TYPES.indexOf('cumulus');
  const iCb = CLOUD_TYPES.indexOf('cumulonimbus');
  const P = blendProfileType(curvesF, typesF, iCu, iCb, iCb, 1, 0, 0, newProfileType());
  const look = profileLookNumbers();
  const shapeAt = (h: number, top: number): number => profileAt(SHAPE_NUM, { h, top, grade: 0.95, cloudScale: 1, layerDensity: 1, wispy: 0, wispyFine: 0, billowy: 0, billowyFine: 0, base: 1 }, P, look, newProfileAt()).sigma;
  ok(P.reach < 1 && shapeAt(-0.01, 0.4) === 0 && shapeAt(0.4 * P.reach + 1e-4, 0.4) === 0 && shapeAt(0.41, 0.4) === 0 && shapeAt(0.05, 0.4) > 0, 'the density is nought under a heap\'s own base and over its top (its column: the top times a reach under one), and not inside');
  // (The frame's writes of the surface walk's and the search's reaches, t6.z and t10.z, are out on this branch with them.)
  ok(!/u\.t6\.z =|u\.t10\.z =/.test(m), "the frame writes no surface walk's or straddle's reach");
}
// (4. The growth over the tops, `growOverTops`: out with the growth, the 2016 version.)

console.log(`\ncloudBands: ${checks} checks passed`);
