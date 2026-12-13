// The lean clouds experiment, round 2 (this branch only): the 2016 version, `c2016/2a`, his march, his picture, his history and his
// fade (the brief's parts 1 to 7; method-2016's parts 1 to 16 as its section 3.1 maps them onto ours). The rules the card follows are
// run here as numbers where they are one rule for both (`bayerPlaceInto`, `quarterOf`, `freshShareOf`, `staleShareOf`, `windShareOf`,
// `turnTermOf`, `lagrangeWeightsWith`); node builds no WGSL, so what only the card runs (the march's steps and its offset among them) is
// pinned as the files' own text. Version 2c (`c2016/2c`): his even steps and his fade give way to steps a share of their distance out to
// the reach's sphere, its edge fading the clouds (sections 1 and 6). In place of `cloudLean.test.ts` (round 1's step loop, its fine walk and its held jitter, replaced here): what of
// it still holds (the patches out, four programs, the raised budget, flying drawn as on foot) is kept below.
//
// Run: node tools/swg/tests/cloud2016.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BAYER_ORDER, BAYER_SHARE, CLOUD_TIER_KEYS, CLOUD_TUNE, CLOUD_TUNE_RANGE, MARCH_WAYS, WAY_RAISED, WAY_SKIP, bayerPlaceInto, quarterOf, traceSizeAt, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import * as TUNE_MOD from '../../../src/sky/clouds/cloudTune.ts';
import * as RESOLVE_MOD from '../../../src/sky/clouds/cloudResolve.ts';
import { CLOUD_REUSE_STATS, freshShareOf, lagrangeWeightsWith, newReuseUniforms, staleShareOf, turnTermOf, windShareOf, writeReuseDials } from '../../../src/sky/clouds/cloudResolve.ts';
import { SHAPE_NUM } from '../../../src/sky/clouds/cloudShape.ts';
import { DYN_TUNE } from '../../../src/sky/clouds/cloudDyn.ts';
import { PROFILE_LOOK } from '../../../src/sky/clouds/cloudProfile.ts';

const here = dirname(fileURLToPath(import.meta.url));
const src = (p: string): string => readFileSync(join(here, '../../../src', p), 'utf8').replace(/\r\n/g, '\n');
const bare = (p: string): string => src(p).replace(/\/\/.*$/gm, '').replace(/\/\*\*?[\s\S]*?\*\//g, '');

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, tol: number): boolean => Math.abs(a - b) <= tol;

const march = src('sky/clouds/cloudMarch.ts');
const graphAt = march.indexOf('export function marchGraph(');
const graph = march.slice(graphAt, march.indexOf('\n}\n', graphAt));
const code = graph.replace(/\/\/.*$/gm, '');
const loopAt = graph.indexOf("name: 'cs' }");
const beforeLoop = graph.slice(graph.indexOf('    const stored = storedOf()'), loopAt);
const loop = graph.slice(loopAt, graph.indexOf('    const endD = min(maxT, T1.y);'));
const resolve = src('sky/clouds/cloudResolve.ts');
const resolveAt = resolve.indexOf('export function resolveGraph(');
const resolveBody = resolve.slice(resolveAt, resolve.indexOf('\n}\n', resolveAt)).replace(/\/\/.*$/gm, '');
const compAt = march.indexOf('export function compositeGraph(');
const comp = march.slice(compAt, march.indexOf('\n}\n', compAt));
ok(graphAt > 0 && loopAt > 0 && loop.length > 1000 && beforeLoop.length > 100 && resolveAt > 0 && compAt > 0, 'the march graph, its step loop, the resolve and the composite are found');

// ------------------------------------------------------------------------------------------------ 1. version 2c's march: steps a share of their distance
{
  const T = CLOUD_TUNE;
  ok(T.footWay === WAY_RAISED && T.raisedSteps === 256 && T.raisedStepsHorizon === 256 && T.minTransmittance === 0.001 && !('evenReach' in T) && !('evenReach' in CLOUD_TUNE_RANGE), "the starts: 256 steps at most up and along the horizon (the raised budget, the march's way), the ray ended under a thousandth through, his; his even steps' 12 km is out");
  ok(T.stepShare === 0.016 && T.stepMin === 6 && T.stepMax === 2500 && T.reach === 50_000 && T.stormReach === 80_000 && T.edgeFade === 500, "version 2c's starts: steps 1.6% of their distance, 6 to 2,500 m, out to the 50 km sphere (80 km a storm layer's), its last 500 m fading");
  // What the starts make of the rule (the brief's numbers for the owner): a cloud straight overhead in the cumulus layer is stepped 24 m
  // at 1.5 km (2a: about 6 m); the floor binds only within 375 m of the lens; the longest step never binds inside the storm reach.
  ok(near(1500 * T.stepShare, 24, 1e-9) && near(T.stepMin / T.stepShare, 375, 1e-9) && T.stepMax / T.stepShare > T.stormReach, `the starts' steps: 24 m at 1.5 km, the floor to ${T.stepMin / T.stepShare} m, the ceiling past ${(T.stepMax / T.stepShare / 1000).toFixed(0)} km`);
  // (The steps' arithmetic is the card's alone: these checks hold the march's own text.)
  ok(/const steps = int\(mix\(ST\.y, ST\.x, clamp\(abs\(dir\.y\)\.mul\(2\), 0, 1\)\)\);/.test(graph) && !/evenLen|inBand/.test(code), "the ray's most steps the budget's; no even length, no in-band sum");
  ok(/const a1 = min\(max\(ta, tb\), rb\);/.test(graph), "the bands are walked along the ray within each band's reach, a sphere round the lens");
  ok(/const t = float\(tEnter\)\.toVar\('swgCloudTT'\);/.test(graph) && /const rest = float\(0\)\.toVar\('swgCloudRest'\);/.test(graph) && /const ds = float\(0\)\.toVar\('swgCloudDs'\);/.test(graph) && /If\(tEnter\.lessThan\(maxT\), \(\) => \{\n\s*Loop\(\{ start: int\(0\), end: int\(CLOUD_STEPS_MOST\),/.test(graph), 'the ray starts at its entry, no rest, and marches only where a band is met before its end');
  ok(/If\(cs\.greaterThanEqual\(steps\)\.or\(T\.lessThan\(T1\.w\)\), \(\) => \{\n\s*Break\(\);/.test(loop), 'it stops at its steps or under the exit');
  ok(/const len = clamp\(t\.add\(rest\)\.mul\(T0\.y\), T0\.w, T1\.x\)\.toVar\('swgCloudLen'\);/.test(loop) && /const lead = len\.mul\(startAt\)\.toVar\('swgCloudLead'\);/.test(loop) && /t\.addAssign\(rest\.add\(lead\)\);/.test(loop) && /rest\.assign\(len\.sub\(lead\)\);/.test(loop) && /ds\.assign\(len\);/.test(loop), "each step is its share of where it starts (the last sample plus its step's rest), held between the shortest and the longest; its sample the start share into it, the advance the last step's rest and this one's lead");
  ok(loop.indexOf('ds.assign(len);') < loop.indexOf('nx.add(t.sub(bandEnd))'), 'the step is sized before any gap is jumped');
  ok(/t\.assign\(select\(none, float\(1e9\), nx\.add\(t\.sub\(bandEnd\)\)\)\);/.test(loop) && /If\(t\.lessThan\(bandEnd\), \(\) => \{\n\s*Break\(\);/.test(loop), "a gap between bands is jumped: the step's rest carried into the next band, at no step's cost");
  ok(/t0\.y = T\.stepShare;/.test(march) && /t0\.z = T\.startShare;/.test(march) && /t0\.w = sc \* T\.stepMin;/.test(march) && /u\.t1\.x = sc \* T\.stepMax;/.test(march) && /t1\.w = T\.minTransmittance;/.test(march), "the writer hands the card the step's share and the start share (shares, unscaled), the shortest and the longest step times the scale, and the exit");
  ok(/r\.y = reach - Math\.max\(T\.edgeFade, 1\);/.test(march) && /const fadeK = float\(1\)\.sub\(smoothstep\(rc\.y, rc\.x, far\)\)/.test(march), "each layer's density fades over the reach's last `edgeFade` metres by the sample's own distance from the lens");
  const densCalls = loop.match(/\bdens\(/g) ?? [];
  ok(densCalls.length === 1 && /const d = vec4\(dens\(p, y, max\(tm\.mul\(T14\.x\), ds\.mul\(PL5\.y\)\)\)\)/.test(loop), `one full density call a step, its read floor the step (${densCalls.length})`);
  ok(/If\(sig\.greaterThan\(1e-7\), \(\) => \{/.test(loop) && loop.indexOf('If(sig.greaterThan(1e-7)') < loop.indexOf('const e = exp(sig.mul(ds).negate())'), 'lit only where the density is not nought, the light and the extinction inside');
  ok(!/\bgrow\b|clOn|clBase|spent|halvings|EDGE_SEARCH|sfWas|sfLast|clEmpty|clIn\b|cloudStepOf|clearStrideOf|T12|T16|T7\b/.test(code), 'no growth, no walk, no search: none of their names is left in the graph');
  const declared = [...beforeLoop.matchAll(/const (\w+) = [^;]*?\.toVar\('swgCloud\w+'\);/g)].map((m) => m[1]);
  const carried = declared.filter((v) => new RegExp(`\\b${v}\\.(assign|addAssign)\\(`).test(loop));
  ok(carried.length === 10 && ['t', 'T', 'L', 'dSum', 'wSum', 'vSum', 'hSum', 'bandEnd', 'rest', 'ds'].every((v) => carried.includes(v)), `the loop carries ten values (round 1's fifteen less the growth, the arming, the counter and the walk's five, with the band's end, after the round's check the haze's own sum, and version 2c's step and its rest): ${carried.join(', ')}`);
  ok(/dSum\.addAssign\(tm\.mul\(a\)\);/.test(loop) && /wSum\.addAssign\(a\);/.test(loop) && /const a = float\(1\)\.sub\(e\)/.test(loop) && /const some = wSum\.greaterThan\(1e-3\);/.test(graph), "his reprojection point: the steps' distances weighed by each step's own opacity (part 11), the ray's end where under a thousandth was met");
  // After the round's check: our haze unchanged (the plan's list). One distance served both until then, so his point moved the haze's
  // input; the haze's own is each step's distance weighed by what reaches the eye, T(1 - e), over what the ray let go, 1 - T (the same
  // weights' sum), floored at a ten-thousandth as before this version; his point rides beside it for the resolve.
  ok(/hSum\.addAssign\(tm\.mul\(T\.mul\(a\)\)\);/.test(loop) && loop.indexOf('hSum.addAssign') < loop.indexOf('T.assign(T.mul(e))') && /const gone = float\(1\)\.sub\(T\);/.test(graph) && /const hazeD = select\(gone\.greaterThan\(1e-4\), hSum\.div\(max\(gone, 1e-9\)\), endD\);/.test(graph), "the haze's distance is the one before this version: each step's distance weighed by what of it reaches the eye");
  ok(/vec4\(hazeD\.mul\(DIST_UNIT\), select\(quarter, meanD, endD\)\.mul\(DIST_UNIT\), vel\.x, vel\.y\)/.test(graph), "the march hands the haze's distance in x, his point in y under the fill-in and the ray's end with it off (the composite's depth match then reads the march's own)");
  ok(/return \{ tr, meanD: dd\.x\.div\(DIST_UNIT\), vel: dd\.yz \};/.test(resolve) && /const a = airTerms\(tables, ndc, max\(meanD, 1\), P1, TURN, 'Cloud'\);/.test(comp) && /const meanD = taps\.meanD\.toVar\('swgCloudCMean'\);/.test(comp), "the composite hazes the cloud at the x it reads (the haze's distance), as before this version");
}

// ------------------------------------------------------------------------------------------------ 2. the held Bayer offset
{
  const out = [0, 0, 0];
  let all = true;
  for (let k = 0; k < 64; k++) {
    bayerPlaceInto(k, out);
    all = all && out[2] === (k & 15) / 16;
  }
  ok(all, "a frame's offset share is its place's Bayer value over sixteen, the sixteen walked over sixteen frames, then again");
  // The versions 2b and 2c's base: the start share in place of his 5 m, a whole step to start (the sixteen places of a tile sample
  // sixteen even places through each step), within nought and one.
  ok(CLOUD_TUNE.startShare === 1 && CLOUD_TUNE.jitter === 1 && !('startOffset' in CLOUD_TUNE), "the start share starts at a whole step (`t0.z`), on; his 5 m span is out");
  ok(/const startAt = T0\.z\.mul\(select\(quarter, RU\.y, ownShare\)\)\.mul\(select\(TR\.w\.greaterThan\(0\.5\), float\(1\), float\(0\)\)\)\.toVar\('swgCloudStartAt'\);/.test(graph), "the card's share of a step under the fill-in is one number a frame (the start share, the frame's place's Bayer value, the switch): the marched pixel's own place's");
  {
    const was = CLOUD_TUNE.startShare;
    tuneMarch({ startShare: 3 });
    const hi = CLOUD_TUNE.startShare;
    tuneMarch({ startShare: -1 });
    const lo = CLOUD_TUNE.startShare;
    tuneMarch({ startShare: was });
    ok(hi === 1 && lo === 0, `the start share is held within nought and a whole step (${lo}, ${hi})`);
  }
  // After the round's check: with the fill-in off every pixel is marched each frame; the frame's one share then cycled every ray's start
  // through sixteen values a frame (the lab's best and the bench's every pixel), so each pixel takes its own place's share, held: the
  // share the fill-in gives that place on the frame it marches it.
  let same = BAYER_SHARE.length === 16;
  for (let k = 0; k < 16; k++) {
    bayerPlaceInto(k, out);
    same = same && BAYER_SHARE[out[1] * 4 + out[0]] === out[2];
  }
  ok(same && new Set(BAYER_SHARE).size === 16, "each place's own share is the one the fill-in gives it (every place, sixteen values)");
  ok(/const BAYER_K = array\(BAYER_SHARE\.map\(\(v\) => float\(v\)\)\)\.toConst\('swgCloudBayer'\);/.test(graph) && /const placeIn = fract\(tp\.mul\(0\.25\)\)\.mul\(4\);/.test(graph) && /const ownShare = float\(BAYER_K\.element\(int\(placeIn\.y\.mul\(4\)\.add\(placeIn\.x\)\)\)\);/.test(graph) && /const tp = select\(quarter, tq\.mul\(4\)\.add\(QS\.zw\), tq\);/.test(graph), "with the fill-in off the card reads its own pixel's place in its tile (row by row) from that table: nothing cycles");
  ok(!/blueNoise|interleavedGradientNoise|pcg3Node|halton|jit\b|jitOn|bln\b|frameIndex/i.test(code), 'no noise, hash or Halton: the held offset is the only jitter');
  ok(/bayerPlaceInto\(this\.frameNo, pl\);/.test(march) && /ru\.y = pl\[2\];/.test(march), "the pass writes the frame's share from the frame's place");
}

// ------------------------------------------------------------------------------------------------ 3. his picture: one in sixteen in the Bayer order
{
  const BAYER = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];
  const seen = new Set<number>();
  let byValue = BAYER_ORDER.length === 32;
  for (let k = 0; k < 16; k++) {
    const x = BAYER_ORDER[k * 2];
    const y = BAYER_ORDER[k * 2 + 1];
    seen.add(y * 4 + x);
    byValue = byValue && BAYER[y][x] === k;
  }
  ok(seen.size === 16 && byValue, 'the order is the four by four Bayer table, value by value: every place of a tile once in sixteen frames');
  let any16 = true;
  const out = [0, 0, 0];
  for (let start = 0; start < 16; start++) {
    const s = new Set<number>();
    for (let f = start; f < start + 16; f++) {
      bayerPlaceInto(f, out);
      s.add(out[1] * 4 + out[0]);
    }
    any16 = any16 && s.size === 16;
  }
  ok(any16, 'any sixteen frames running rebuild the whole picture');
  bayerPlaceInto(0, out);
  const a = [out[0], out[1]];
  bayerPlaceInto(1, out);
  ok(Math.abs(a[0] - out[0]) === 2 && Math.abs(a[1] - out[1]) === 2, 'two frames running march places far apart in the tile (the Bayer order\'s spread)');
  ok(/const tq = floor\(uv\(\)\.mul\(select\(quarter, QS\.xy, TR\.xy\)\)\)\.toVar\('swgCloudTq'\);/.test(graph) && /const tp = select\(quarter, tq\.mul\(4\)\.add\(QS\.zw\), tq\);/.test(graph), "the card marches the frame's place (`qs.zw`) of every four by four, the same in every tile");
  ok(!/checker|wantFar|inOrder|order\(o4\)|phase\.add/.test(code), 'no checkerboard, no depth-edge rule');
  ok(quarterOf(1600) === 400 && quarterOf(1601) === 401 && quarterOf(3) === 1, 'the rays marched a frame: a quarter of the trace each way, a part tile marched whole');
  const ws = [0, 0];
  traceSizeAt(1600, 900, CLOUD_TUNE.trace, ws);
  ok(CLOUD_TUNE.trace === 1 && ws[0] === 1600 && ws[1] === 900, 'the trace is the display at its own size (High)');
  ok(/const c = p\.sub\(R\.qs\.zw\)\.mul\(0\.25\)\.toVar\('swgCloudRC'\);/.test(resolveBody) && /const fresh = f\.x\.lessThan\(0\.125\)\.and\(f\.y\.lessThan\(0\.125\)\);/.test(resolveBody), "the resolve reads this frame's rays on their own lattice (the pixel's place less the frame's, over four): a marched pixel reads its own ray, every other the bilinear of the four round it");
  ok((resolveBody.match(/ql\.load\(at\)/g) ?? []).length === 1 && /for \(let j = 0; j <= 1; j\+\+\) \{\n\s*for \(let i = 0; i <= 1; i\+\+\) \{/.test(resolveBody), 'four loads of the new rays, bilinear');
  // The versions 2b and 2c's base: the four rays weighed by their bilinear weights times how near each one's own ray end is to this
  // pixel's (the composite's rule), the nearest whole where none is near; a marched pixel stands on its own ray (its fraction nought,
  // its own ray end the pixel's: its gap nought), so it still reads its own ray exactly.
  ok(/const stQ = qn\.mul\(4\)\.add\(R\.qs\.zw\)\.add\(0\.5\)\.div\(size\)/.test(resolveBody) && /const reQ = traceRayEndOf\(depth, stQ, ndcAt\(stQ\), m0\.p0, m0\.p1, m0\.t1, s\.reversed, `R\$\{i\}\$\{j\}`\)\.mul\(DIST_UNIT\);/.test(resolveBody), "each new ray's own ray end is worked where it was marched (its lattice point times four plus the frame's place), by the march's rule");
  ok(/const tolN = re\.mul\(R\.rd1\.w\)\.add\(2 \* DIST_UNIT\)/.test(resolveBody) && /const w = bw\.div\(float\(1\)\.add\(k\.mul\(k\)\.mul\(16\)\)\)/.test(resolveBody) && /C\.assign\(select\(near, C\.div\(max\(ws, 1e-9\)\), select\(behind, vec4\(0, 0, 0, 1\), bestC\)\)\);/.test(resolveBody), "each new ray weighed by its bilinear weight over 1 + 16 (its ray end's gap over the depth match's share)^2, the nearest whole where none is near");
  // The base's fix: where none is near and the nearest ray's cloud stands behind the pixel's own surface (a part of a solid thinner
  // than the lattice), the pixel takes an empty ray ending at its surface (the march's own empty ray), not the sky's cloud whole; the
  // composite's and the motion's taps the same where none matched.
  ok(/const behind = bestCB\.x\.greaterThan\(re\.add\(tolN\)\);/.test(resolveBody) && /CB\.assign\(select\(near, CB\.div\(max\(ws, 1e-9\)\), select\(behind, vec4\(re, re, 0, 0\), bestCB\)\)\);/.test(resolveBody), "a pixel with no ray of its own surface near takes an empty ray at its own ray end where the nearest ray's cloud stands behind it");
  const taps = resolve.slice(resolve.indexOf('export function traceTapsOf('), resolve.indexOf('// ---------------------------------------------------------------- the resolve'));
  ok(/const behind = bestD\.x\.greaterThan\(distK\.add\(tol\)\);/.test(taps) && /const tr = select\(matched, acc\.div\(max\(wsum, 1e-6\)\), select\(behind, vec4\(0, 0, 0, 1\), bestL\)\)/.test(taps) && /const dd = select\(matched, accD\.div\(max\(wsum, 1e-6\)\), select\(behind, vec3\(distK, 0, 0\), bestD\)\)/.test(taps), "the composite's taps where none matched: an empty ray at the pixel where the nearest texel's cloud stands behind it (no sky cloud on a solid's fringe)");
  ok(/vec4\(hazeD\.mul\(DIST_UNIT\), select\(quarter, meanD, endD\)\.mul\(DIST_UNIT\), vel\.x, vel\.y\)/.test(graph) && /const vel = select\(some, vSum\.div\(max\(wSum, 1e-9\)\), vec2\(0\)\);/.test(graph) && /const meanD = select\(some, dSum\.div\(max\(wSum, 1e-9\)\), endD\);/.test(graph), "that empty ray is the march's own for a ray that met no cloud: its distances its end, no drift");
}

// ------------------------------------------------------------------------------------------------ 4. his history: wFresh, wStale, the Lagrange cubic
{
  const T = CLOUD_TUNE;
  ok(T.freshWind === 0.75 && T.staleCalm === 1 / 64 && T.staleWind === 0.5 && T.staleMost === 0.75 && T.turnShare === 0.5 && T.turnFull === 0.01 && T.windFull === 500, 'the starts, his: 0.75, 1/64, 1/2, 3/4, a half at a hundredth of a radian, 500');
  ok(freshShareOf(SHAPE_NUM, 0, 0.75) === 1 && freshShareOf(SHAPE_NUM, 1, 0.75) === 0.75 && near(freshShareOf(SHAPE_NUM, 0.5, 0.75), 0.875, 1e-12), 'a marched pixel takes mix(1, 0.75, s) of its new ray: the whole in calm air');
  ok(staleShareOf(SHAPE_NUM, 0, 0, 1 / 64, 0.5, 0.75) === 1 / 64 && staleShareOf(SHAPE_NUM, 0, 1, 1 / 64, 0.5, 0.75) === 0.5 && staleShareOf(SHAPE_NUM, 0.5, 1, 1 / 64, 0.5, 0.75) === 0.75 && near(staleShareOf(SHAPE_NUM, 0.1, 0.5, 1 / 64, 0.5, 0.75), 0.1 + (1 / 64 + 0.5) / 2, 1e-12), 'every other pixel leans clamp(turn + mix(1/64, 1/2, s), 1/64, 3/4) toward the new rays');
  ok(windShareOf(SHAPE_NUM, 0, 500) < 1e-5 && near(windShareOf(SHAPE_NUM, 125, 500), 0.5, 1e-12) && windShareOf(SHAPE_NUM, 500, 500) === 1 && windShareOf(SHAPE_NUM, 5000, 500) === 1, "the wind's share is the root of the drift over 500 m/s, held to one");
  ok(turnTermOf(0) === 0 && near(turnTermOf(0.005), 0.25, 1e-12) && turnTermOf(0.01) === 0.5 && turnTermOf(1) === 0.5, "the turn's term is a half times 100 times the turn, held to one");
  const u = newReuseUniforms();
  writeReuseDials(u);
  ok(u.rd0.x === 0.75 && u.rd0.y === 1 / 64 && u.rd0.z === 0.5 && u.rd0.w === 0.75 && u.rd2.y === 500, 'the dials go to the card field by field');
  ok(/const wFresh = freshShareOf\(o, sw, R\.rd0\.x\);/.test(resolveBody) && /const wStale = staleShareOf\(o, R\.rd2\.x, sw, R\.rd0\.y, R\.rd0\.z, R\.rd0\.w\);/.test(resolveBody) && /const w = select\(held, select\(fresh, wFresh, wStale\), float\(1\)\)/.test(resolveBody) && /const sw = float\(windShareOf\(o, length\(CB\.zw\)\.mul\(R\.rd2\.z\), R\.rd2\.y\)\)/.test(resolveBody), "the card's weights are those rules, the wind its own pixel's drift times the scale, the turn the frame's");
  ok(/const light = max\(mix\(Hn, C, w\), vec4\(0\)\);/.test(resolveBody), 'the resolved light is mix(history, new, weight), never under nought');
  // The Lagrange cubic: through its four texels, so a cubic is drawn back exactly, and its weights sum to one.
  const f = (x: number): number => 0.3 * x * x * x - 1.2 * x * x + 0.7 * x + 2;
  let exact = true;
  let one = true;
  for (let x = 0; x <= 1; x += 1 / 32) {
    const w = lagrangeWeightsWith(SHAPE_NUM, x);
    exact = exact && near(w[0] * f(-1) + w[1] * f(0) + w[2] * f(1) + w[3] * f(2), f(x), 1e-12);
    one = one && near(w[0] + w[1] + w[2] + w[3], 1, 1e-12);
  }
  const w0 = lagrangeWeightsWith(SHAPE_NUM, 0);
  ok(exact && one && w0[1] === 1 && w0[0] === 0 && w0[2] === 0 && w0[3] === 0, 'the history fetch is the interpolating Lagrange cubic (a cubic drawn back exactly, the weights summing to one, a texel read on its place as it is)');
  // (The second load of a history texel whole is the base's same-surface rule, below.)
  ok((resolveBody.match(/hl\.load\(at\)/g) ?? []).length === 2 && /for \(let j = 0; j < 4; j\+\+\) \{\n\s*for \(let i = 0; i < 4; i\+\+\) \{/.test(resolveBody) && /i0\.add\(vec2\(i - 1, j - 1\)\)/.test(resolveBody) && /lagrangeWeightsWith\(o, fx\.x\)/.test(resolveBody) && /lagrangeWeightsWith\(o, fx\.y\)/.test(resolveBody), "sixteen point loads, at -1 to 2 each way, weighed by the rule's x and y weights");
}

// ------------------------------------------------------------------------------------------------ 5. no clamp, no distance test; the base's surface test; our motion and resets
{
  const clampLines = resolveBody.split('\n').filter((l) => l.includes('clamp('));
  const indexClamps = clampLines.filter((l) => /clamp\(.*, vec2\(0\), (?:qMax|hMax|size\.sub\(1\))\)/.test(l));
  ok(clampLines.length === indexClamps.length && clampLines.length === 3, `the resolve clamps nothing but texel indices (${clampLines.length} clamps, ${indexClamps.length} of them indices: the new rays', the cubic's and the same-surface rule's): no box of the new rays round the history`);
  ok(!/boxOk|dLo|dHi|distOkOf|sameSurface|clampWiden|historySharp|nearW|keepF|wFloor|moving|motionPx|youngMost|heldK|staleHeld/.test(resolveBody), 'no distance test, no switch for the same-surface rule, no motion weight, no young mean, no held keep');
  // The versions 2b and 2c's base: C3's ray-end test (its tolerance the pixel's own ray end's share, `surfaceMatch`, plus metres,
  // `surfaceMatchM`, and the camera's move) and its same-surface rule: the history is used only where it was marched against the
  // surface this pixel's ray meets now, so no ghost stands over his character or a hull and no hole is left where one stood.
  ok(/const endTol = re\.mul\(R\.rd1\.x\)\.add\(length\(R\.dc\.xyz\)\.mul\(DIST_UNIT\)\)\.add\(R\.rd1\.y\)/.test(resolveBody) && /const ok = select\(endDev\(HD\.y\)\.lessThan\(endTol\), float\(1\), float\(0\)\)/.test(resolveBody), "the history's own ray end (its y) against this pixel's, within the share, the metres and the camera's move");
  // The base's fix: the reach flips between `reach` and `stormReach` as storms come and go (no reset), so two ray ends each at their
  // own frame's reach are one surface (the nearer reach less a thousandth, in kilometres, the lane `rd2.w`).
  ok(/const farK = R\.rd2\.w;/.test(resolveBody) && /const atReach = re\.greaterThanEqual\(farK\);/.test(resolveBody) && /const endDev = \(hy: Any\): Any => select\(atReach\.and\(hy\.greaterThanEqual\(farK\)\), float\(0\), abs\(hy\.sub\(re\)\)\);/.test(resolveBody), "two ray ends each at their frame's reach are one surface: the sky's history is not refused when the reach flips with the storms");
  {
    const u2 = newReuseUniforms();
    writeReuseDials(u2);
    const want = Math.min(CLOUD_TUNE.reach, CLOUD_TUNE.stormReach) * 0.001 * (1 - 1e-3);
    ok(near(u2.rd2.w, want, 1e-12) && u2.rd2.w < CLOUD_TUNE.reach * 0.001 && u2.rd2.w < CLOUD_TUNE.stormReach * 0.001, `the lane is the nearer reach less a thousandth, in kilometres (${u2.rd2.w.toFixed(3)})`);
  }
  ok(/If\(ok\.lessThan\(0\.5\)\.and\(onPic\)\.and\(h\.front\), \(\) => \{/.test(resolveBody) && /const dev = endDev\(dq\.y\);/.test(resolveBody) && /If\(bestDev\.lessThan\(endTol\), \(\) => \{\n\s*const at = ivec2\(bestQ\);\n\s*H\.assign\(vec4\(hl\.load\(at\)\)\);\n\s*HD\.assign\(vec4\(hd\.load\(at\)\)\);\n\s*ok\.assign\(1\);/.test(resolveBody), "the same-surface rule: where it fails, the nearest of the history texels round its place whose ray ended at this surface, taken whole");
  // The base's fix: the three by three round the texel the place stands in (at rest the place sits on a texel's middle, where the
  // bilinear two by two missed a matching texel above or to the left), its own first, then its sides, then its corners.
  const order = RESOLVE_MOD.SAME_SURFACE_ORDER;
  const offs = new Set(order.map(([i, j]) => `${i},${j}`));
  ok(order.length === 9 && offs.size === 9 && order.every(([i, j]) => Math.abs(i) <= 1 && Math.abs(j) <= 1) && order[0][0] === 0 && order[0][1] === 0 && order.slice(1, 5).every(([i, j]) => Math.abs(i) + Math.abs(j) === 1), 'the same-surface rule looks at the nine texels round the place, its own first, its sides before its corners');
  ok(/const hb = floor\(huv\.mul\(size\)\)\.toVar\('swgCloudRSb'\);/.test(resolveBody) && /for \(const \[i, j\] of SAME_SURFACE_ORDER\) \{/.test(resolveBody) && (resolveBody.match(/hd\.load\(ivec2\(qh\)\)/g) ?? []).length === 1, "the card walks those nine round the texel the place stands in (one load each, only where the history is refused)");
  ok(/const held = onPic\.and\(h\.front\)\.and\(ok\.greaterThan\(0\.5\)\)\.and\(R\.ru\.z\.lessThan\(0\.5\)\);/.test(resolveBody) && /const h = historyUvOf\(dir, CB\.y\.div\(DIST_UNIT\), CB\.zw, R\);/.test(resolveBody), "ours: each pixel's history found from its own distance (his point, the march's y) and drift and the camera's move; a reset, off the picture, behind the camera or another surface takes the new value whole");
  const u1 = newReuseUniforms();
  writeReuseDials(u1);
  ok(CLOUD_TUNE.surfaceMatch === 0.12 && CLOUD_TUNE.surfaceMatchM === 4 && u1.rd1.x === 0.12 && u1.rd1.y === 4 * 0.001 && u1.rd1.w === CLOUD_TUNE.depthMatch, "the test's starts are C3's (0.12 of the ray end, 4 m), handed to the card in kilometres beside the depth match");
  ok(/const meanK = select\(held, mix\(HD\.x, CB\.x, w\), CB\.x\);/.test(resolveBody) && /return RESOLVE_OUT\(light, vec4\(meanK, re, CB\.z, CB\.w\)\);/.test(resolveBody), "the history carries the haze's distance (x) for the composite and the motion, its own ray end in y");
  const gone = ['nearStep', 'nearReach', 'grow', 'farStep', 'clearGrow', 'jitterHoldFrom', 'heldSmooth', 'heldBlur', 'heldStale', 'heldStill', 'history', 'clampWiden', 'motionFrom', 'motionTo', 'motionKeep', 'distChange', 'lensStep', 'lensGrow', 'edgeSearch', 'glowStep', 'glowDeg', 'historyNear', 'historyNearTo', 'historyFar', 'historyStale', 'historySharp', 'sharpRing', 'sharpMove', 'clampMove', 'sameSurface', 'youngMost', 'growMost', 'growOverTops', 'cloudStepK', 'cloudStepMin', 'cloudStepEmpty', 'cloudStepTau', 'cloudStepDepth', 'cloudApproachMost', 'clearMost', 'evenReach', 'fadeElev', 'fadeBase', 'fade'];
  const left = gone.filter((k) => k in CLOUD_TUNE || k in CLOUD_TUNE_RANGE);
  ok(left.length === 0, `the replaced parts' dials are gone with them (${gone.length}${left.length ? `; left: ${left.join(', ')}` : ''})`);
  const fresh = ['stepShare', 'stepMin', 'stepMax', 'edgeFade', 'startShare', 'freshWind', 'staleCalm', 'staleWind', 'staleMost', 'turnShare', 'turnFull', 'windFull', 'surfaceMatch', 'surfaceMatchM'];
  ok(fresh.every((k) => k in CLOUD_TUNE && k in CLOUD_TUNE_RANGE), "his numbers are dials, each with its range");
  ok(!('stepAt' in TUNE_MOD) && !('cloudStepOf' in TUNE_MOD) && !('clearStrideOf' in TUNE_MOD) && !('motionShareOf' in RESOLVE_MOD) && !('subPixelOf' in RESOLVE_MOD) && !('TILE_ORDER' in RESOLVE_MOD) && !('bsplineCellsOf' in RESOLVE_MOD), "the replaced rules are gone: the steps' growth, the stride, the motion weight, the two by two's order, the held blur");
}

// ------------------------------------------------------------------------------------------------ 6 and 7. the far blur off; his fade out (version 2c)
{
  ok(!/bspline|heldSmooth|heldBlur|T12|swgCloudCHeld/i.test(comp.replace(/\/\/.*$/gm, '')), 'the held smoothing past 250 m is off: the composite reads no B-spline');
  ok(/traceTapsOf\(/.test(comp), "the composite's depth-matched taps stay");
  // Version 2c: his fade past 12 km is out with the even steps' 12 km; the reach's sphere's edge fades the clouds in the march instead
  // (section 1). The composite takes the trace's light and what it lets through as they are.
  ok(/const tr = taps\.tr;/.test(comp) && !/fadeSineOf|horizonFadeOf|swgCloudCFade|T2\.x|T2\.w/.test(comp.replace(/\/\/.*$/gm, '')), "the composite fades nothing: the trace's light and what gets through, as marched");
  ok(!('horizonFadeOf' in TUNE_MOD) && !('fadeSineOf' in TUNE_MOD), "his fade's two rules are gone with it");
  ok(!/u\.t2\.x|u\.t2\.w/.test(march.replace(/\/\/.*$/gm, '')), "nothing writes the fade's two lanes");
}

// ------------------------------------------------------------------------------------------------ what of round 1's floor still holds
{
  ok(!/\bsfOn\b|\bsfLeft\b|\bsfIn\b|\bsfMore\b|\bsfDs\b|\bclMiss\b|\bclMarg\b|clApp|clEase|straddl|growSearch|T10\b/.test(code), 'the surface walk, the approach and the straddle stay gone');
  ok(!/jumpWalkFn|jumpAt|swgCloudJumpWalk|JUMP_EVERY|stormGateAt|R\.gate|ungated|MARCH_BEFORE|MARCH_CEILING|LIGHT_PROBES/.test(bare('sky/clouds/cloudMarch.ts')), 'the empty-air jump, the storm light gate and the debugging builds stay gone');
  ok(!('holdFrom' in PROFILE_LOOK), "the walked jitter's distance stays gone");
  ok(/const march = \(calm \? \(baking \? this\.bakeCalmG! : this\.calmG!\) : baking \? this\.bakeG! : this\.marchG\)\.mesh;/.test(march) && !/marchOff|bakeOff|calmOff|bakeCalmOff/.test(march), 'four programs drawn: the live light and the bake, each with its calm twin');
  const compileBoth = march.slice(march.indexOf('private compileBoth('), march.indexOf('private compileBoth(') + 600);
  ok(/for \(const into of \[this\.quarter, this\.whole\]\)/.test(compileBoth), 'each compiled against its two targets: eight compiles');
  ok(MARCH_WAYS.length === 3 && WAY_SKIP === 1 && WAY_RAISED === 2 && CLOUD_TUNE.footWay === WAY_RAISED, 'the march on the raised budget, his 256');
  const said = tuneMarch({ footWay: 1 });
  ok(said.length === 1 && /the skip is out/.test(said[0]) && CLOUD_TUNE.footWay === WAY_RAISED, 'the skip is refused in words');
  const FLIGHT_ONLY = ['flightTrace', 'flightHistory', 'flightNear', 'flightClimb', 'flightHold', 'cloudStepFlight', 'clearMostFlight', 'flightWay'];
  ok(FLIGHT_ONLY.every((k) => !(k in CLOUD_TUNE) && !(k in CLOUD_TUNE_RANGE)) && !('inFlight' in DYN_TUNE) && !CLOUD_TIER_KEYS.some((k) => (k as string) === 'flightTrace'), 'flying is drawn as on foot: no flight-only setting (the brief\'s part 8)');
  ok(!('CLOUD_FLIGHT' in TUNE_MOD) && !('flightStep' in RESOLVE_MOD) && !('flightFrames' in CLOUD_REUSE_STATS), 'no flight word from the app, no flight rule, no flight counts');
  const res = resolve.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  ok(/const react = cover\.mul\(R\.rd1\.z\)\.mul\(float\(1\)\.sub\(R\.ru\.x\)\);/.test(res) && CLOUD_TUNE.reactive === 0.05, "the reactive mark stays (the fill-in off's)");
}

console.log(`cloud2016: ${checks} checks passed`);
