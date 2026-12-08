// Pass 3, W2b, item 1: the bands go (W2c's item 1, built in W2b). The shape study measured far heaps and towers drawn as stacks
// of flat saucers, and their cause in the march: shared horizontal slabs (every ray of a row starts at the layer's base plane and
// steps a share of its distance), each straddling slab drawn by one jittered sample (a ramp of its in-cloud share ending in a
// seam), and the sky light above read at the step's unjittered middle (a staircase on the same planes); past W1's walk (6 km)
// nothing re-walked such a step. This holds, as the game's own code runs under node:
//   - the dials, their starts, ranges and the card's vectors they are written into each frame (`searchReach`, `searchFlight`,
//     `straddle`, `growMost`; the column above's switch, `skyAtSample`, went in the shape rebuild's step 2); flight mode's own reach is driven through the real pass in `cloudReuse.test.ts`;
//   - the straddling step's length, the game's own `straddleLengthOf` over numbers (the card runs it over nodes): a sample that
//     landed short of a surface and one that landed past it hold the same cloud, where the one sample anywhere in the step held
//     a step more or less (the ramp);
//   - what only the card runs (the column above at the sample's height, the one search loop serving the walk and the straddle,
//     the length the lit sample takes, the clear map's most) pinned as the files' text; the bench's pictures are the proof.
//   node tools/swg/tests/cloudBands.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHAPE_NUM } from '../../../src/sky/clouds/cloudShape.ts';
import { CLOUD_TYPES, CLOUD_TYPE_FLOATS, packTypes } from '../../../src/sky/clouds/cloudLayers.ts';
import { PROFILE_LOOK, PROFILE_TYPE_FLOATS, blendProfileType, newProfileAt, newProfileType, packProfileTypes, profileAt, profileLookNumbers } from '../../../src/sky/clouds/cloudProfile.ts';
import { CLOUD_TUNE, CLOUD_TUNE_RANGE, stepAt, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_U, EDGE_SEARCH_MOST, STRADDLE_FROM, straddleLengthOf, writeDials } from '../../../src/sky/clouds/cloudMarch.ts';
import { marchDialGroups } from '../../../src/sky/clouds/cloudDials.ts';

const here = dirname(fileURLToPath(import.meta.url));
const src = (p: string): string => readFileSync(join(here, '../../../src', p), 'utf8').replace(/\r\n/g, '\n');

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, tol: number): boolean => Math.abs(a - b) <= tol;

// ---------------------------------------------------------------- 1. the dials
{
  const T = CLOUD_TUNE;
  // (The column above is read at the sample's own height always: its switch, `skyAtSample`, its other side never used, went in
  // the shape rebuild's step 2, with the far rim's most beside it in t10.)
  ok(!('skyAtSample' in T) && T.straddle === 1 && T.straddleDepth === 2 && T.searchReach === 50_000 && T.searchReach === T.reach && T.searchFlight === 0 && T.growMost === 8, "the starts: the straddling step lit in its cloud stretch (whole by an optical depth of 2), the search to the march's reach on foot and off in flight (where it took flight over High's 2.0 ms at every reach that helps), the clear map's most at the march's constant 8");
  const keep = { ...T };
  const said = tuneMarch({ searchReach: -5, searchFlight: 1e9, straddle: -1, straddleDepth: 0, growMost: 0.2 });
  ok(T.searchReach === 0 && T.searchFlight === CLOUD_TUNE_RANGE.searchFlight[1] && T.straddle === 0 && T.straddleDepth === 0.01 && T.growMost === 1 && said.length === 5, `each is held to its range and says so (${said.length} held)`);
  Object.assign(T, keep);
  const dials = marchDialGroups()[0].dials.map((d) => d.key);
  ok(['searchReach', 'searchFlight', 'straddle', 'straddleDepth', 'growMost'].every((k) => dials.includes(`tune.march.${k}`)), "each is a slider in the debug menu's march group, keyed by the console's own path");
  writeDials(CLOUD_U);
  ok(CLOUD_U.t10.z === T.searchReach && CLOUD_U.t10.w === T.straddleDepth && CLOUD_U.t2.w === T.growMost, "they reach the card's vectors each frame (t10: the search's reach and the straddle as its whole depth) beside the clear map's growth (t2)");
  T.straddle = 0;
  writeDials(CLOUD_U);
  const off = CLOUD_U.t10.w;
  T.straddle = keep.straddle;
  T.growMost = 0.5;
  writeDials(CLOUD_U);
  const held = CLOUD_U.t2.w;
  T.growMost = keep.growMost;
  writeDials(CLOUD_U);
  ok(off === 0 && held === 1, 'the straddle off is a depth of nought (the card reads it as off), and a most under one is written as one (a step never shrinks over clear map)');
}

// ---------------------------------------------------------------- 2. the straddling step's length (the game's own rule)
{
  const L = (on: number, t: number, ds: number, ea: number, eb: number): number => straddleLengthOf(SHAPE_NUM, on, t, ds, ea, eb);
  ok(L(0, 9000, 225, 8800, 9100) === 225, "off (or any step that does not straddle), a sample keeps its step's length");
  ok(near(L(1, 9000, 225, 9040, 9060), 9225 - 9050, 1e-9), "on, it takes the stretch from the bracketed edge's middle to the step's end");
  ok(L(1, 9000, 225, 9230, 9240) === 0, 'never under nought');
  // Walk the steps a far heap's surface is met in at the game's own step (`stepAt`), the edge anywhere in a step and the jitter
  // anywhere in [0, 1): what the ray holds from the edge to the end of the step after the edge's.
  let worstOn = 0;
  let worstOff = 0;
  let cases = 0;
  for (const t0 of [7000, 12_000, 20_000, 35_000]) {
    const ds0 = stepAt(t0);
    const t1 = t0 + ds0;
    const ds1 = stepAt(t1);
    const end1 = t1 + ds1;
    for (let f = 0.02; f < 1; f += 0.07) {
      const e = t0 + f * ds0;
      const bracket = ds0 / 2 ** EDGE_SEARCH_MOST;
      for (let j = 0.01; j < 1; j += 0.09) {
        const tm0 = t0 + j * ds0;
        // The ray from the edge to the end of the next step, held by the one or two samples taken there, on and off.
        const held = (on: number): number => {
          if (tm0 >= e) return L(on, t0, ds0, e - bracket, e + bracket) + L(0, t1, ds1, 0, 0);
          return L(on, t1, ds1, e - bracket, e + bracket);
        };
        const truth = end1 - e;
        worstOn = Math.max(worstOn, Math.abs(held(1) - truth));
        worstOff = Math.max(worstOff, Math.abs(held(0) - truth));
        cases++;
      }
    }
  }
  ok(worstOn < 1e-6, `with it, the cloud a ray holds past a far surface is the stretch from the surface whatever the jitter (${cases} cases, worst ${worstOn.toExponential(2)} m)`);
  ok(worstOff > 100, `without it, the one sample anywhere in the step holds a step more or less as the jitter falls (worst ${worstOff.toFixed(0)} m off: over frames, the ramp)`);
  // A wisp thinner than a step (a far cirrus's): the one sample hits it as often as it is long, so its mean optical depth is
  // already the wisp's; the stretch from its edge to the step's end would count about half a step a hit. The share the card
  // takes (`strW`, pinned below: a smoothstep of the step's optical depth to `straddleDepth`) leaves such a step its own.
  const sig = 0.001;
  const ds = stepAt(12_000);
  const w = 20;
  const share = SHAPE_NUM.smoothstep(0, CLOUD_TUNE.straddleDepth, sig * ds);
  const meanTau = (s: number): number => {
    let sum = 0;
    let n = 0;
    for (let x = 0; x + w <= ds; x += 2.5) {
      for (let j = 0.0025; j < 1; j += 0.005) {
        const tm = j * ds;
        if (tm >= x && tm < x + w) sum += sig * L(s, 0, ds, x - 0.5, x + 0.5);
        n++;
      }
    }
    return sum / n;
  };
  const truth = sig * w;
  ok(Math.abs(meanTau(share) / truth - 1) < 0.05 && meanTau(1) / truth < 0.6, `a ${w} m wisp in a ${ds.toFixed(0)} m step (its optical depth ${(sig * ds).toFixed(2)}, the straddle's share ${share.toFixed(3)}) keeps its depth over the jitter (${(meanTau(share) / truth).toFixed(3)} of it), where the straddle whole would halve it (${(meanTau(1) / truth).toFixed(3)})`);
  ok(SHAPE_NUM.smoothstep(0, CLOUD_TUNE.straddleDepth, PROFILE_LOOK.sigma * 225) === 1, "and a heap's step at 9 km (its heart's 0.06 a metre over 225 m) takes it whole");
}

// ---------------------------------------------------------------- 3. what only the card runs, as the file's text
{
  const m = src('sky/clouds/cloudMarch.ts');
  // (The shape proof: the density takes a wider footprint, `stepMip`; the column above is read at the sample's own height, no
  // step's middle handed in: its switch went in the shape rebuild's step 2.)
  ok(/const d = vec4\(dens\(p, y, max\(tm\.mul\(T14\.x\), fStep\.mul\(PL5\.y\)\)\)\)\.toVar\('swgCloudDen'\);/.test(m) && !/yMid/.test(m) && /const above = max\(b0\.add\(colM\)\.sub\(y\), 0\);/.test(m), "the column above a lit sample is read at the sample's own height (the step's middle, a staircase on far heaps, is never taken)");
  // Part A's checker: the colour wave's chain kept (`If(surf).ElseIf(lit).Else(empty)`); the straddle tested and searched at the
  // head of the lit branch alone, so flight, where nothing new runs, costs what it did.
  ok(/\}\)\.ElseIf\(sig\.greaterThan\(1e-7\), \(\) => \{[\s\S]{0,2600}?const straddling = sfOn\.lessThan\(0\.5\)\.and\(sfWas\.greaterThan\(0\.5\)\)\.and\(ds0\.greaterThan\(T7\.w\)\)\.and\(T\.greaterThan\(L14\.z\)\)\.and\(T10\.w\.greaterThan\(0\)\)\.and\(T7\.z\.greaterThan\(0\.5\)\)\.and\(tm\.lessThan\(T10\.z\)\.or\(grow\.greaterThan\(1\.5\)\.and\(T11\.z\.greaterThan\(0\.5\)\)\)\)\.and\(sig\.mul\(ds\)\.greaterThan\(T10\.w\.mul\(STRADDLE_FROM\)\)\);/.test(m) && !/atEdge|walkHere|surf\.or\(straddling\)/.test(m), "a surface met past the walk's reach (or with the walk off) within the search's reach straddles, and past it (flight mode's included) where the step was grown over clear air (`growSearch`, T11.z: the W2b fix 2), with `straddle` and the search on, and only where its share counts (no search over a thin step), tested in the lit branch alone");
  const at = SHAPE_NUM.smoothstep(0, 1, STRADDLE_FROM);
  ok(/const strW = smoothstep\(0, max\(T10\.w, 1e-3\), sig\.mul\(ds\)\);/.test(m) && at > 0.009 && at < 0.011, `the straddle's share is the step's optical depth eased to \`straddleDepth\` (the rule the wisp above is held by), searched for only once it passes a hundredth (${at.toFixed(4)} at \`STRADDLE_FROM\`)`);
  ok(/If\(straddling, \(\) => \{\n\s*const ea = float\(max\(sfLast, t\.sub\(ds\)\)\)\.toVar\('swgCloudStA'\);\n\s*const eb = float\(tm\)\.toVar\('swgCloudStB'\);/.test(m) && /Loop\(\{ start: int\(0\), end: int\(min\(T7\.z\.add\(0\.5\), EDGE_SEARCH_MOST\)\), type: 'int', condition: '<', name: 'sk' \}/.test(m) && (m.match(/dens\(ep, ey, em\.mul\(T14\.x\)\)/g) ?? []).length === 3 && /const searching = T7\.z\.greaterThan\(0\.5\)\.and\(tm\.sub\(sfLast\)\.greaterThan\(T6\.x\.mul\(T6\.y\)\)\)\.toVar\('swgCloudSfFind'\);/.test(m), "the straddle's search is a loop of its own (one call site of the density, `edgeSearch` halvings), its bracket never more than the step's own length behind its start; the walk's is the colour wave's (since the clouds' consolidation's C3.1 a loop too, its six written-out copies kept for the programs probe's `before` alone: three call sites in the source)");
  ok(/const strL = float\(straddleLengthOf\(SHAPE_NODE, strW, t, ds, ea, eb\)\)\.toVar\('swgCloudStrL'\);\n\s*t\.assign\(t\.add\(ds\)\.sub\(strL\)\);\n\s*ds\.assign\(strL\);/.test(m) && /stepLightOf\(LIGHT_NODE, S, sig, ds\)/.test(m) && /const Tn = T\.mul\(exp\(sig\.mul\(ds\)\.negate\(\)\)\)/.test(m) && /t\.addAssign\(ds\);\n\s*\}\);\n\s*\}\);\n\s*const endD = /.test(m), "a straddling step's start moves up to the edge and its length is that stretch (the rule above, run over nodes), so the lit sample reads `ds` as always and the step still ends where it did");
  ok(/If\(surf, \(\) => \{/.test(m) && /T\.assign\(Tn\);\n\s*\}\)\.Else\(\(\) => \{\n\s*\/\/ The colour wave: an empty sample at the distance step arms/.test(m), 'a surface walked takes no sample at its step, any other sample in cloud is lit, an empty one arms the next search');
  // (The static wave: the full pass's growth is held at one within the fine walk, `select(inFine, float(1), ...)`.)
  const grows = m.match(/min\(grow\.mul\(select\(fract\([dq]\.w\)\.lessThan\(1e-3\), T2\.x, float\(1\)\)\), [^)]+\)/g) ?? [];
  ok(grows.length === 1 && grows.every((g) => g.endsWith('T2.w)')), "the clear map's growth stops at `growMost` (no 8 written in; the cheap pass that grew too went in the shape rebuild's step 2)");
  // The W2b fix 2 (the realism checker's defect 1): the cover met counts only within the place's own column (its base to the
  // most its top can reach, the map's top: the types' reach is never over one), so the growth runs over a heap's top and under
  // its base as over clear map; `growOverTops` 0 counts it at every height, as before. Every form takes it (the cheap pass's
  // growth and the full pass's), before the shape's own test of the cover.
  ok(/const b0 = float\(heapBaseOf\(SHAPE_NODE, s0\.x, s0\.y, m\.z, R\.t11\.x\)\)\.toVar\(`swgCloud\$\{tag\}B0`\);\n\s*const h = float\(heapShareOf\(SHAPE_NODE, y, b0, s0\.y\)\)\.toVar\(`swgCloud\$\{tag\}H`\);[\s\S]{0,1400}?const inCol = select\(h\.greaterThanEqual\(0\)\.and\(h\.lessThanEqual\(max\(m\.w, 0\.02\)\)\), float\(1\), float\(1\)\.sub\(R\.t11\.y\)\);\n\s*cov\.assign\(max\(cov, m\.x\.mul\(inCol\)\)\);\n\s*If\(m\.x\.greaterThan\(1e-3\), \(\) => \{/.test(m) && !/cov\.assign\(max\(cov, m\.x\)\)/.test(m), "the cover met counts toward the growth's stop only within the place's own column (`growOverTops` of it outside, t11.y)");
  // (The static wave: the full form answers the cut's margin in y where there is no cloud.)
  ok(/return vec4\(sigma, select\(sigma\.greaterThan\(1e-9\), packDimHwOf\(SHAPE_NODE, \(x: Any\) => floor\(x\), dimW\.div\(sg\), hw\.div\(sg\)\), marg\), upTau, mostL\.add\(min\(cov, 0\.999\)\)\);/.test(m), "and the cover met is what the growth reads (`fract` of the density's w)");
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
  // (Step 2's part A: each a sampling length, the clouds' one scale times its own, `sc`.)
  ok(/u\.t6\.z = sc \* \(flying \? CLOUD_TUNE\.surfaceFlight : CLOUD_TUNE\.surfaceReach\);\n\s*\/\/[^\n]*\n\s*u\.t10\.z = sc \* \(flying \? CLOUD_TUNE\.searchFlight : CLOUD_TUNE\.searchReach\);/.test(m), "the frame writes the search's reach for flight mode beside the walk's");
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
  ok(CLOUD_TUNE.growSearch === 1 && CLOUD_TUNE_RANGE.growSearch[0] === 0 && CLOUD_TUNE_RANGE.growSearch[1] === 1, '`growSearch` starts at 1 (a grown step that meets cloud has its edge searched past the search\'s reach), 0 to 1');
  const keepS = CLOUD_TUNE.growSearch;
  tuneMarch({ growSearch: 0 });
  writeDials(CLOUD_U);
  const s0 = CLOUD_U.t11.z;
  tuneMarch({ growSearch: keepS });
  writeDials(CLOUD_U);
  ok(s0 === 0 && CLOUD_U.t11.z === keepS && marchDialGroups()[0].dials.map((d) => d.key).includes('tune.march.growSearch'), "it reaches the card's t11.z through the dials' writer, and is a slider in the march's group");
}

console.log(`\ncloudBands: ${checks} checks passed`);
