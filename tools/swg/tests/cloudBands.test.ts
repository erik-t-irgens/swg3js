// Pass 3, W2b, item 1: the bands go (W2c's item 1, built in W2b). The shape study measured far heaps and towers drawn as stacks
// of flat saucers, and their cause in the march: shared horizontal slabs (every ray of a row starts at the layer's base plane and
// steps a share of its distance), each straddling slab drawn by one jittered sample (a ramp of its in-cloud share ending in a
// seam), and the sky light above read at the step's unjittered middle (a staircase on the same planes); past W1's walk (6 km)
// nothing re-walked such a step. (The lean round: the straddle, its search and `growSearch` are out on this branch, and their checks
// with them: on foot the straddle ran only past the fine walk's allowance and past 6 km, so the fine walk is what meets a far heap's
// surface now; the bench's pictures say where that moved the picture.) This holds, as the game's own code runs under node:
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
  // (The column above is read at the sample's own height always: its switch, `skyAtSample`, its other side never used, went in
  // the shape rebuild's step 2, with the far rim's most beside it in t10.)
  ok(!('skyAtSample' in T) && !('straddle' in T) && !('straddleDepth' in T) && !('searchReach' in T) && !('searchFlight' in T) && T.growMost === 8, "the starts: the clear map's most at the march's constant 8 (the straddle's four dials out on this branch)");
  const keep = { ...T };
  const said = tuneMarch({ growMost: 0.2 });
  ok(T.growMost === 1 && said.length === 1, `it is held to its range and says so (${said.length} held)`);
  Object.assign(T, keep);
  const dials = marchDialGroups()[0].dials.map((d) => d.key);
  ok(dials.includes('tune.march.growMost') && !dials.some((k) => /straddle|searchReach|searchFlight/.test(k)), "it is a slider in the debug menu's march group, keyed by the console's own path, and the straddle's are gone");
  T.growMost = 0.5;
  writeDials(CLOUD_U);
  const held = CLOUD_U.t2.w;
  T.growMost = keep.growMost;
  writeDials(CLOUD_U);
  ok(held === 1 && CLOUD_U.t2.w === T.growMost, "it reaches the card's t2 each frame, and a most under one is written as one (a step never shrinks over clear map)");
}

// (2. The straddling step's length, `straddleLengthOf`, and the wisp's share: out on this branch with the straddle.)

// ---------------------------------------------------------------- 3. what only the card runs, as the file's text
{
  const m = src('sky/clouds/cloudMarch.ts');
  // (The shape proof: the density takes a wider footprint, `stepMip`; the column above is read at the sample's own height, no
  // step's middle handed in: its switch went in the shape rebuild's step 2.)
  ok(/const d = vec4\(dens\(p, y, max\(tm\.mul\(T14\.x\), fStep\.mul\(PL5\.y\)\)\)\)\.toVar\('swgCloudDen'\);/.test(m) && !/yMid/.test(m) && /const above = max\(b0\.add\(colM\)\.sub\(y\), 0\);/.test(m), "the column above a lit sample is read at the sample's own height (the step's middle, a staircase on far heaps, is never taken)");
  // The lean round: the chain is the fine walk's entry, a lit sample, an empty one (`If(clEnter).ElseIf(lit).Else(empty)`); the surface
  // walk's step and the straddle's search at the head of the lit branch are out on this branch.
  ok(/If\(clEnter, \(\) => \{/.test(m) && /\}\)\.ElseIf\(sig\.greaterThan\(1e-7\), \(\) => \{/.test(m) && !/straddl|strW|strL|If\(surf,/.test(m.replace(/\/\/[^\n]*\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')) && /stepLightOf\(LIGHT_NODE, S, sig, ds\)/.test(m) && /const Tn = T\.mul\(exp\(sig\.mul\(ds\)\.negate\(\)\)\)/.test(m), 'the walk entered at an edge takes no sample at its step, any other sample in cloud is lit over its own step, an empty one arms the next walk; no straddle');
  // (The static wave: the full pass's growth is held at one within the fine walk, `select(inFine, float(1), ...)`.)
  const grows = m.match(/min\(grow\.mul\(select\(fract\([dq]\.w\)\.lessThan\(1e-3\), T2\.x, float\(1\)\)\), [^)]+\)/g) ?? [];
  ok(grows.length === 1 && grows.every((g) => g.endsWith('T2.w)')), "the clear map's growth stops at `growMost` (no 8 written in; the cheap pass that grew too went in the shape rebuild's step 2)");
  // The W2b fix 2 (the realism checker's defect 1): the cover met counts only within the place's own column (its base to the
  // most its top can reach, the map's top: the types' reach is never over one), so the growth runs over a heap's top and under
  // its base as over clear map; `growOverTops` 0 counts it at every height, as before. Every form takes it (the cheap pass's
  // growth and the full pass's), before the shape's own test of the cover.
  ok(/const b0 = float\(heapBaseOf\(SHAPE_NODE, s0\.x, s0\.y, m\.z, R\.t11\.x\)\)\.toVar\(`swgCloud\$\{tag\}B0`\);\n\s*const h = float\(heapShareOf\(SHAPE_NODE, y, b0, s0\.y\)\)\.toVar\(`swgCloud\$\{tag\}H`\);[\s\S]{0,1400}?const inCol = select\(h\.greaterThanEqual\(0\)\.and\(h\.lessThanEqual\(max\(m\.w, 0\.02\)\)\), float\(1\), float\(1\)\.sub\(R\.t11\.y\)\);\n\s*cov\.assign\(max\(cov, m\.x\.mul\(inCol\)\)\);\n\s*If\(m\.x\.greaterThan\(1e-3\), \(\) => \{/.test(m) && !/cov\.assign\(max\(cov, m\.x\)\)/.test(m), "the cover met counts toward the growth's stop only within the place's own column (`growOverTops` of it outside, t11.y)");
  // (The static wave: the full form answered the cut's margin in y where there is no cloud; the lean round: nought, the margin out on
  // this branch with the approach that read it.)
  ok(/return vec4\(sigma, select\(sigma\.greaterThan\(1e-9\), packDimHwOf\(SHAPE_NODE, \(x: Any\) => floor\(x\), dimW\.div\(sg\), hw\.div\(sg\)\), float\(0\)\), upTau, mostL\.add\(min\(cov, 0\.999\)\)\);/.test(m), "and the cover met is what the growth reads (`fract` of the density's w)");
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
// ---------------------------------------------------------------- 4. the growth over the tops (the W2b fix 2), its dial
{
  ok(CLOUD_TUNE.growOverTops === 1 && CLOUD_TUNE_RANGE.growOverTops[0] === 0 && CLOUD_TUNE_RANGE.growOverTops[1] === 1, '`growOverTops` starts at 1 (the air over a top and under a base clear), 0 to 1');
  const keep = CLOUD_TUNE.growOverTops;
  tuneMarch({ growOverTops: 0.25 });
  writeDials(CLOUD_U);
  const a = CLOUD_U.t11.y;
  tuneMarch({ growOverTops: keep });
  writeDials(CLOUD_U);
  ok(a === 0.25 && CLOUD_U.t11.y === keep && marchDialGroups()[0].dials.map((d) => d.key).includes('tune.march.growOverTops'), "it reaches the card's t11.y through the dials' writer, and is a slider in the march's group");
  // (`growSearch`, a grown step that met cloud searched for its edge past the search's reach, is out on this branch with the straddle.)
  ok(!('growSearch' in CLOUD_TUNE) && !marchDialGroups()[0].dials.map((d) => d.key).includes('tune.march.growSearch'), '`growSearch` is gone with the straddle');
}

console.log(`\ncloudBands: ${checks} checks passed`);
