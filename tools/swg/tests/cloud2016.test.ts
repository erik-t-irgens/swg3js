// His march, his picture, his history and his fade (the brief's parts 1 to 7; method-2016's parts 1 to 16 as its section 3.1 maps them
// onto ours). The rules the card follows are run here as numbers where they are one rule for both (`bayerPlaceInto`, `writeFarPhase`,
// `quarterOf`, `freshShareOf`, `farFreshOf`, `staleShareOf`, `windShareOf`, `turnTermOf`, `lagrangeWeightsWith`, `horizonFadeOf`,
// `farStepOf`, and the clouds' rebuild's wave 6's `nearCutOf` (its near fog's reach wave 6b's), `pastShareOf`, `historyPointOf`,
// `handedOnOf`, `nearFogMarkOf`, `nearFogShareOf`, and the steady samples' `steadyShareOf`, section 1c); node builds no WGSL, so what
// only the card runs (the march's steps and its offset among them) is pinned as the files' own text. What still holds of the march
// before his (the patches out, four programs, the most steps, flying drawn as on foot) is kept below.
//
// Run: node tools/swg/tests/cloud2016.test.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BAYER_ORDER, BAYER_SHARE, CLOUD_TIER_KEYS, CLOUD_TUNE, CLOUD_TUNE_RANGE, NEAR_CUT_SHARE, NEAR_FOG_MARK, bayerPlaceInto, fadeSineOf, farStepOf, handedOnOf, historyPointOf, horizonFadeOf, nearCutOf, pastShareOf, quarterOf, steadyShareOf, traceSizeAt, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import { JUMP_NUM, type JumpOps } from '../../../src/sky/clouds/cloudJump.ts';
import { CLOUD_U, FAR_PHASE_STEP, writeDials, writeFarPhase } from '../../../src/sky/clouds/cloudMarch.ts';
import { CLOUD_SCALE, CLOUD_SCALE_RANGE } from '../../../src/sky/clouds/cloudScale.ts';
import * as TUNE_MOD from '../../../src/sky/clouds/cloudTune.ts';
import * as RESOLVE_MOD from '../../../src/sky/clouds/cloudResolve.ts';
import { CLOUD_REUSE_STATS, farFreshOf, freshShareOf, lagrangeWeightsWith, nearFogMarkOf, nearFogShareOf, newReuseUniforms, staleShareOf, turnTermOf, windShareOf, writeReuseDials } from '../../../src/sky/clouds/cloudResolve.ts';
import { SHAPE_NUM, type ShapeOps } from '../../../src/sky/clouds/cloudShape.ts';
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

// ------------------------------------------------------------------------------------------------ 1. his march: 256 even steps within L
{
  // (The skip marches the most steps, 256, on foot and in flight.)
  ok(!('footWay' in CLOUD_TUNE) && CLOUD_TUNE.raisedSteps === 256 && CLOUD_TUNE.raisedStepsHorizon === 256 && CLOUD_TUNE.evenReach === 12_000 && CLOUD_TUNE.minTransmittance === 0.001, "the starts: 256 steps up and along the horizon (the most steps, which the skip marches, always on), within 12 km, the ray ended under a thousandth through, his");
  // (The steps' arithmetic is the card's alone: `evenSampleAt`, a copy of it in numbers that the game never called, is out, so these
  // checks hold the march's own text. A ray through 1500 m of deck takes 256 steps of 5.9 m; one longer in its bands than 12 km its 256
  // over 12 km, each 47 m; the 12 km times the clouds' scale, a band's length already the world's.)
  ok(/const steps = int\(mix\(ST\.y, ST\.x, clamp\(abs\(dir\.y\)\.mul\(2\), 0, 1\)\)\);/.test(graph) && /const evenLen = min\(inBand, T0\.y\)\.toVar\('swgCloudEvenLen'\);/.test(graph) && /const ds = evenLen\.div\(max\(float\(steps\), 1\)\)\.toVar\('swgCloudDs'\);/.test(graph), "the card's step: the in-band length within `evenReach` (times the scale, `t0.y`) over the ray's steps, every step the same length");
  ok(/inBand\.addAssign\(max\(v\.y\.sub\(v\.x\), 0\)\);/.test(graph) && /const a1 = min\(max\(ta, tb\), rb\);/.test(graph), "L is the bands' own lengths along the ray within each band's reach (never cut at the scene's surface, so a step's length is the same whatever stands in front)");
  // Each sample sits the start share into its step, so the k-th sits (k + share) steps into the bands and the steps tile the even length
  // exactly. The ray starts at its entry with nothing of a step behind it; each step's advance is the rest of the last step and the new
  // step's lead into it (the even step and the start share, then the far step and the far fraction), so the far part's first step
  // starts where the even part's last ended.
  ok(/const t = float\(tEnter\)\.toVar\('swgCloudTT'\);/.test(graph) && /const rest = float\(0\)\.toVar\('swgCloudRest'\);/.test(graph) && /const dsNow = float\(ds\)\.toVar\('swgCloudDsNow'\);/.test(graph), 'the ray starts at its entry, no step behind it, its step the even one');
  ok(/const far = cs\.greaterThanEqual\(steps\);/.test(loop) && /const len = float\(ds\)\.toVar\('swgCloudLen'\);\n\s*If\(far, \(\) => \{\n\s*len\.assign\(farStepOf\(JUMP_NODE, t\.add\(rest\), T0\.w, T14\.y, T14\.z, dsNow, T14\.w, endT, float\(steps\.add\(farN\)\.sub\(cs\)\)\)\);/.test(loop) && /const lead = len\.mul\(select\(far, jit, steadyShareOf\(JUMP_NODE, startAt, t\.add\(rest\), T0\.x\)\)\)\.toVar\('swgCloudLead'\);/.test(loop) && /t\.addAssign\(rest\.add\(lead\)\);\n\s*rest\.assign\(len\.sub\(lead\)\);\n\s*dsNow\.assign\(len\);/.test(loop), "each step: the even step with its start share faded by where it starts (`steadyShareOf`, section 1c), or past the ray's steps the far rule (`farStepOf`, the tests' own below: from where the step starts, the step before it and the far steps left), its far fraction; the advance the last step's rest and this one's lead");
  ok(/const endT = min\(maxT, iv\.reduce\(\(a: Any, v: Any\) => max\(a, v\.y\), float\(0\)\)\)\.toVar\('swgCloudEndT'\);/.test(graph) && /u\.t14\.w = T\.stepGrowth;/.test(march) && CLOUD_TUNE.stepGrowth === 0.1 && CLOUD_TUNE_RANGE.stepGrowth[0] > 0, "the ray's end the far rule reaches for is its last band's end within the reach or the scene's surface; the step's growth (0.1 to start) goes to the card in t14.w");
  ok(/Loop\(\{ start: int\(0\), end: int\(CLOUD_STEPS_MOST \+ FAR_STEPS_MOST\)/.test(graph) && /If\(cs\.greaterThanEqual\(steps\.add\(farN\)\)\.or\(T\.lessThan\(T1\.w\)\), \(\) => \{\n\s*Break\(\);/.test(loop) && /const farN = int\(T1\.x\);/.test(graph), 'the loop has room for the far steps past the even ones, and stops at the ray\'s steps and `farSteps`, or under the exit');
  // The far fraction: the pixel's blue-noise value moved on by the far steps' phase (`tr.z`, `writeFarPhase`, below), wrapped to one
  // (re-pinned from the value held alone, the far grit no history could average). One variable, read by the march's far steps and the
  // skip's dry far steps alike (the dry loop's lead and the step's lead below), so the skip lands where the march without it stands.
  ok(/const jit = select\(TR\.w\.greaterThan\(0\.5\), fract\(float\(blue\.load\(ivec2\(tp\.x\.mod\(BLUE_SIZE\), tp\.y\.mod\(BLUE_SIZE\)\)\)\.x\)\.add\(TR\.z\)\), float\(0\.5\)\)\.toVar\('swgCloudJit'\);/.test(graph) && /textures: \{ depth, curl, blue \}/.test(graph), "the far steps' fraction is the pixel's blue-noise value moved on by the far phase, wrapped to one (the step's middle with `jitter` off), its mask a picture of the program's");
  {
    // Every reader of the far fraction (the trap of the moving phase: the skip must still draw the march's picture to the byte). The
    // graph declares `jit` once; every far step's lead, the dry loop's and the march's, reads it, and nothing else reads `tr.z`.
    const leads = [...code.matchAll(/select\((\w+), (\w+), steadyShareOf\(JUMP_NODE, startAt, t\.add\(rest\), T0\.x\)\)/g)].map((m) => `${m[1]}:${m[2]}`);
    const jitDecl = (code.match(/const jit = /g) ?? []).length;
    const jitReads = (code.match(/\bjit\b/g) ?? []).length - jitDecl;
    ok(jitDecl === 1 && leads.join() === 'farD:jit,far:jit' && jitReads === 2 && (code.match(/TR\.z/g) ?? []).length === 1 && /const leadD = lenD\.mul\(select\(farD, jit, steadyShareOf\(JUMP_NODE, startAt, t\.add\(rest\), T0\.x\)\)\)\.toVar\('swgCloudDryLead'\);/.test(code) && /const lead = len\.mul\(select\(far, jit, steadyShareOf\(JUMP_NODE, startAt, t\.add\(rest\), T0\.x\)\)\)\.toVar\('swgCloudLead'\);/.test(code), `the far fraction is one variable, read by the skip's dry far steps and the march's far steps alone (${leads.join(', ')}), and the far phase by it alone`);
  }
  ok(/t0\.w = T\.grow;/.test(march) && /u\.t1\.x = T\.farSteps;/.test(march) && /u\.t14\.y = sc \* T\.nearStep;/.test(march) && /u\.t14\.z = sc \* T\.farStep;/.test(march), "the writer hands the card the far steps' share (unscaled), their count, and their shortest and longest times the scale");
  ok(CLOUD_TUNE.grow === 0.016 && CLOUD_TUNE.nearStep === 30 && CLOUD_TUNE.farStep === 900 && CLOUD_TUNE.farSteps === 128 && TUNE_MOD.FAR_STEPS_MOST === 128 && CLOUD_TUNE_RANGE.farSteps[1] === TUNE_MOD.FAR_STEPS_MOST, "the far steps' starts: his eye's 1.6% (re-pinned from 2.5%), 30 m and 900 m, 128 of them at most, all the loop is built for");
  {
    // The far part's steps by the game's own rule (`farStepOf`, the card's, over the numbers) and the lanes the writer hands the card
    // (`writeDials`: the even reach and the shortest and longest far step times the scale, the share and the growth, the count), along
    // a ray whose bands run on from the lens past the even part: from the join (`t0.y`), the step before it the even one (`t0.y` over
    // the ray's 256 steps), to the reach and the storm reach. Only the loop that counts is the test's.
    const steps = CLOUD_TUNE.raisedSteps;
    const run = (end: number): { n: number; reached: boolean; first: number; even: number; worst: number } => {
      const u = CLOUD_U;
      let t = u.t0.y;
      let prev = u.t0.y / steps;
      const even = prev;
      let n = 0;
      let first = 0;
      let worst = 0;
      while (t < end && n < u.t1.x) {
        const len = farStepOf(JUMP_NUM, t, u.t0.w, u.t14.y, u.t14.z, prev, u.t14.w, end, u.t1.x - n);
        if (n === 0) first = len;
        worst = Math.max(worst, len / prev);
        t += len;
        prev = len;
        n++;
      }
      return { n, reached: t >= end * (1 - 1e-6), first, even, worst };
    };
    const at = (scale: number, tune: Record<string, number>, end: number): ReturnType<typeof run> => {
      const was: Record<string, number> = {};
      for (const k of Object.keys(tune)) was[k] = (CLOUD_TUNE as Record<string, number>)[k];
      const sc = CLOUD_SCALE[0];
      CLOUD_SCALE[0] = scale;
      tuneMarch(tune);
      writeDials(CLOUD_U);
      const r = run(end);
      tuneMarch(was);
      CLOUD_SCALE[0] = sc;
      writeDials(CLOUD_U);
      return r;
    };
    const ends = [CLOUD_TUNE.reach, CLOUD_TUNE.stormReach];
    const s50 = at(1, {}, ends[0]);
    const s80 = at(1, {}, ends[1]);
    // (Re-pinned with the 1.6% start from 2.5%'s 72 and 105: some 97 far steps to 50 km and all 128 to 80 km, the last raised to reach it.)
    ok(s50.reached && s80.reached && s80.n <= CLOUD_TUNE.farSteps && s50.n > 85 && s50.n < 110 && s80.n > 110 && s80.n <= 128, `at the starts the far steps reach the reach and the storm reach within their count (${s50.n} to 50 km, ${s80.n} to 80 km, of ${CLOUD_TUNE.farSteps})`);
    ok(s80.first <= s80.even * (1 + CLOUD_TUNE.stepGrowth) + 1e-9 && s80.worst <= 1 + CLOUD_TUNE.stepGrowth + 1e-9 && s50.worst <= 1 + CLOUD_TUNE.stepGrowth + 1e-9, `at the starts the join eases in: the first far step ${s80.first.toFixed(1)} m after the even ${s80.even.toFixed(1)} m, no step more than ${CLOUD_TUNE.stepGrowth} over the one before (where the far rule alone jumped to 192 m, 300 m at 2.5%)`);
    // Never cut short: at both ends of the clouds' scale and at each far dial's ends the far steps reach both ends of the ray (the steps
    // grow coarser where the rule alone would spend them first). `farSteps` 0 is no far part at all (the even part alone).
    const said: string[] = [];
    let all = true;
    for (const end of ends) {
      for (const s of CLOUD_SCALE_RANGE) {
        const r = at(s, {}, end);
        all = all && r.reached;
        said.push(`scale ${s} to ${end / 1000} km: ${r.n}`);
      }
      for (const k of ['grow', 'nearStep', 'farStep', 'stepGrowth', 'evenReach'] as const) {
        for (const v of CLOUD_TUNE_RANGE[k]) {
          const r = at(1, { [k]: v }, end);
          all = all && r.reached;
        }
      }
      for (const n of [1, 8, 32]) {
        const r = at(CLOUD_SCALE_RANGE[0], { farSteps: n }, end);
        all = all && r.reached && r.n <= n;
      }
    }
    ok(all && CLOUD_SCALE[0] === 1, `the far steps reach the ray's end at every scale and every far dial's ends, never cut short (${said.join(', ')})`);
  }
  ok(/t\.assign\(select\(none, float\(1e9\), nx\.add\(t\.sub\(bandEnd\)\)\)\);/.test(loop) && /If\(t\.lessThan\(bandEnd\), \(\) => \{\n\s*Break\(\);/.test(loop), "a gap between bands is jumped: the step's rest carried into the next band, at no step's cost");
  ok(/u\.t0\.y|t0\.y = sc \* T\.evenReach;/.test(march) && /t0\.z = T\.startShare;/.test(march) && /t1\.w = T\.minTransmittance;/.test(march), "the writer hands the card the 12 km times the scale, the start share (a share of the step, unscaled), and the exit");
  const densCalls = loop.match(/\bdens\(/g) ?? [];
  ok(densCalls.length === 1 && /const d = vec4\(dens\(p, y\)\)/.test(loop), `one full density call a step (${densCalls.length})`);
  ok(/If\(sig\.greaterThan\(1e-7\), \(\) => \{/.test(loop) && loop.indexOf('If(sig.greaterThan(1e-7)') < loop.indexOf('const e = exp(sig.mul(dsNow).negate())') && loop.includes('stepLightOf(LIGHT_NODE, S, sig, dsNow)'), 'lit only where the density is not nought, the light and the extinction inside, each over the step the sample stands for');
  ok(!/\bgrow\b|clOn|clBase|spent|halvings|EDGE_SEARCH|sfWas|sfLast|clEmpty|clIn\b|cloudStepOf|clearStrideOf|T12|T16|T7\b/.test(code), 'no growth, no walk, no search: none of their names is left in the graph');
  const declared = [...beforeLoop.matchAll(/const (\w+) = [^;]*?\.toVar\('swgCloud\w+'\);/g)].map((m) => m[1]);
  const carried = declared.filter((v) => new RegExp(`\\b${v}\\.(assign|addAssign)\\(`).test(loop));
  ok(carried.length === 11 && ['t', 'T', 'L', 'pastD', 'pastW', 'wSum', 'vSum', 'hSum', 'bandEnd', 'rest', 'dsNow'].every((v) => carried.includes(v)) && !declared.includes('dSum'), `the loop carries eleven values (round 1's fifteen less the growth, the arming, the counter and the walk's five, with the band's end and, after the round's check, the haze's own sum; the step's rest and its length; wave 6: the point's two sums past the near cut in place of the old mean's, whose distance sum is gone): ${carried.join(', ')}`);
  ok(/const ap = float\(pastShareOf\(JUMP_NODE, tm, nearCut, a\)\)\.toVar\('swgCloudAPast'\);\n\s*pastD\.addAssign\(tm\.mul\(ap\)\);\n\s*pastW\.addAssign\(ap\);\n\s*wSum\.addAssign\(a\);/.test(loop) && /const a = float\(1\)\.sub\(e\)/.test(loop) && /const some = wSum\.greaterThan\(1e-3\);/.test(graph) && /const nearCut = float\(nearCutOf\(JUMP_NODE, tEnter, ds, T14\.x\)\)\.toVar\('swgCloudNearCut'\);/.test(beforeLoop) && (code.match(/\bT14\.x\b/g) ?? []).length === 1 && /const pointD = float\(historyPointOf\(JUMP_NODE, pastD, pastW, wSum, endD, nearCut\)\)\.toVar\('swgCloudPoint'\);/.test(graph) && !/\bdSum\b/.test(code), "his reprojection point: the steps' distances weighed by each step's own opacity (part 11), wave 6's past the near cut alone (the ray's first step, at least the near fog's reach from t14.x since wave 6b, the lane's one read; `nearCutOf`, worked once before the loop), the ray's end where under a thousandth was met (`historyPointOf`, marked only where the ray ends past the cut); every step's opacity still summed for the drift and the mark");
  // After the round's check: our haze unchanged (the plan's list). One distance served both until then, so his point moved the haze's
  // input; the haze's own is each step's distance weighed by what reaches the eye, T(1 - e), over what the ray let go, 1 - T (the same
  // weights' sum), floored at a ten-thousandth as before this version; his point rides beside it for the resolve.
  ok(/hSum\.addAssign\(tm\.mul\(T\.mul\(a\)\)\);/.test(loop) && loop.indexOf('hSum.addAssign') < loop.indexOf('T.assign(T.mul(e))') && /const gone = float\(1\)\.sub\(T\);/.test(graph) && /const hazeD = select\(gone\.greaterThan\(1e-4\), hSum\.div\(max\(gone, 1e-9\)\), endD\);/.test(graph), "the haze's distance is the one before this version: each step's distance weighed by what of it reaches the eye");
  ok(/vec4\(hazeD\.mul\(DIST_UNIT\), select\(quarter, pointD, endD\)\.mul\(DIST_UNIT\), vel\.x, vel\.y\)/.test(graph), "the march hands the haze's distance in x, his point in y under the fill-in (signed where fog stood within the near cut, wave 6) and the ray's end with it off (the composite's depth match then reads the march's own)");
  ok(/const Tout = float\(handedOnOf\(JUMP_NODE, T, T1\.w\)\)\.toVar\('swgCloudTOut'\);/.test(graph) && /TRACE_OUT\(select\(bad, vec4\(0, 0, 0, 1\), vec4\(light, Tout\)\)/.test(graph) && !/vec4\(light, clamp\(T, 0, 1\)\)/.test(graph), "the march hands on what gets through eased to nothing at its stop (`handedOnOf`, `minTransmittance` in t1.w; wave 6), not the stop's own thousandth");
  ok(/return \{ tr, meanD: dd\.x\.div\(DIST_UNIT\), vel: dd\.yz \};/.test(resolve) && /const a = airTerms\(tables, ndc, max\(meanD, 1\), P1, TURN, 'Cloud'\);/.test(comp) && /const meanD = taps\.meanD\.toVar\('swgCloudCMean'\);/.test(comp), "the composite hazes the cloud at the x it reads (the haze's distance), as before this version");
}

// ------------------------------------------------------------------------------------ 1b. the point past the near fog, what a ray hands on
// (The clouds' rebuild, wave 6, `incloud-ghosts.md` and `sun-through-cloud.md`: the history's point from the steps past the near cut,
// the ray's first step or, since wave 6b, the near fog's reach where that is the longer, signed where it met fog within the cut; what gets
// through eased to nothing at the march's stop. The card's rules, run as numbers.)
{
  const f = Math.fround;
  // The card's arithmetic: float32 at every operation the march's sums take; its choices and comparisons exact.
  const F32: JumpOps<number> = { ...JUMP_NUM, k: (v) => f(v), add: (a, b) => f(a + b), sub: (a, b) => f(a - b), mul: (a, b) => f(a * b), div: (a, b) => f(a / b) };
  // A ray's first samples in its first band as the card's loop places them (`t.addAssign(rest.add(lead))`, `rest.assign(len.sub(lead))`,
  // the lead the even step times the start share, faded by where the step starts: `steadyShareOf`, the game's own, here with the steady
  // samples' reach at nought, where it hands back the start share itself, section 1c), in float32; the loop's own lines held as its text
  // here, so a change to the advance fails this suite too, not only `cloudJump.test.ts`. (Section 1c runs the reach above nought.)
  ok(/const lead = len\.mul\(select\(far, jit, steadyShareOf\(JUMP_NODE, startAt, t\.add\(rest\), T0\.x\)\)\)\.toVar\('swgCloudLead'\);\n\s*t\.addAssign\(rest\.add\(lead\)\);\n\s*rest\.assign\(len\.sub\(lead\)\);/.test(loop) && /If\(t\.greaterThanEqual\(maxT\), \(\) => \{\n\s*Break\(\);/.test(loop), "the march's sample advance is the one modelled below: the step's lead the start share into it (faded by where the step starts), the rest carried on, and the ray ended at its surface before the sample is taken");
  const samplesOf = (tEnter: number, ds: number, startAt: number, n: number): number[] => {
    let t = f(tEnter);
    let rest = 0;
    const out: number[] = [];
    for (let k = 0; k < n; k++) {
      const lead = f(f(ds) * steadyShareOf(F32, f(startAt), f(t + rest), 0));
      t = f(t + f(rest + lead));
      rest = f(f(ds) - lead);
      out.push(t);
    }
    return out;
  };
  // With the near fog's reach at nought (wave 6's cut), the cut is the ray's first step at every start share the march can take (its
  // place's Bayer value over sixteen times `startShare`, under the fill-in and off it alike), whatever the step's length (a ray up
  // through a deck, one along the horizon, an odd one) and wherever the first step starts within a step of the lens; a ray whose first
  // band starts farther off has no near step at all.
  {
    let firstNear = true;
    let restPast = true;
    let cases = 0;
    for (const ds of [5.86, 47, 46.875, 47.12345, 312.5]) {
      for (const enter of [0, 0.3, 0.97]) {
        const tEnter = f(enter * ds);
        const cut = nearCutOf(F32, tEnter, f(ds), 0);
        for (const startShare of [1, 0.5, 0]) {
          for (const v of BAYER_SHARE) {
            const s = samplesOf(tEnter, ds, f(startShare * v), 6);
            cases++;
            firstNear = firstNear && JUMP_NUM.gt(cut, s[0]) === 1;
            restPast = restPast && s.slice(1).every((tm) => JUMP_NUM.gt(cut, tm) === 0);
          }
        }
      }
    }
    const none = [1, 1.5, 40].every((x) => nearCutOf(F32, f(47 * x), f(47), 0) === 0) && nearCutOf(F32, f(1e9), f(47), 0) === 0;
    ok(firstNear && restPast && none && NEAR_CUT_SHARE === 31 / 32, `with the near fog's reach at nought the near cut is the ray's first step: its first sample near and every later one past at all ${cases} cases of step, entry and start share (the share nought among them, where the first sample stands at the camera); a first band a step or more off has no near step`);
  }
  // Wave 6b (`W6b.md`): the larger of that first step and the near fog's reach (`nearFogReach` times the scale, the march's t14.x),
  // where the ray enters its first band within the reach; the first step's alone where it enters at the reach or past it. Wave 6's cut
  // as its file wrote it (c2016/rebuild-w6's line, held to the hash recorded from it, in base64 so the bases' suite does not read it as
  // a commit's) is run as that text beside the game's, over both operations types, the plain numbers and the card's float32.
  const R = CLOUD_TUNE.nearFogReach;
  {
    const W6_CUT = 'o.pick(o.gt(ds, tEnter), o.k(0), o.add(tEnter, o.mul(ds, o.k(NEAR_CUT_SHARE))))';
    const cutHash = createHash('sha1').update(W6_CUT).digest('base64').slice(0, 16);
    const tune = src('sky/clouds/cloudTune.ts');
    const cutAt = tune.indexOf('export function nearCutOf<N>(o: JumpOps<N>, tEnter: N, ds: N, fogReach: N): N {');
    const cutBody = tune.slice(cutAt, tune.indexOf('\n}\n', cutAt));
    ok(cutHash === 'o/kcaIjsWR1hz53b' && cutAt > 0 && cutBody.includes(`const step = o.keep(${W6_CUT});`), `wave 6's cut is the text its file wrote (held to its recorded hash, ${cutHash}), and the game's cut keeps it whole as its first step`);
    const w6Cut = new Function('o', 'tEnter', 'ds', 'NEAR_CUT_SHARE', `return ${W6_CUT};`) as (o: JumpOps<number>, tEnter: number, ds: number, share: number) => number;
    const opsOf: [string, JumpOps<number>][] = [['numbers', JUMP_NUM], ['float32', F32]];
    let atNought = 0;
    let rule = 0;
    let all = 0;
    const bad: string[] = [];
    for (const [name, o] of opsOf) {
      for (const ds of [5.86, 7.7, 17, 46.875, 47, 47.12345, 59.9, 60, 61, 312.5]) {
        for (const at of [0, 0.3, 12, 29.999, 45.5, 59.999, 60, 60.001, 61, 90, 400, 1e9]) {
          const tEnter = o.k(at);
          const step = w6Cut(o, tEnter, o.k(ds), NEAR_CUT_SHARE);
          all++;
          if (Object.is(nearCutOf(o, tEnter, o.k(ds), o.k(0)), step)) atNought++;
          const now = nearCutOf(o, tEnter, o.k(ds), o.k(R));
          const want = tEnter < R ? Math.max(step, R) : step;
          if (Object.is(now, want)) rule++;
          else bad.push(`${name}: step ${ds}, entry ${at}: ${now}, not ${want}`);
        }
      }
    }
    ok(R === 60 && atNought === all && rule === all, `over ${all} cases of step, entry and operations type, the cut at a reach of nought is wave 6's to the bit, and at the start's ${R} m it is the larger of wave 6's and the reach where the ray enters within the reach, wave 6's where it enters at it or past it${bad.length ? `: ${bad.slice(0, 4).join('; ')}` : ''}`);
    // Its edges, as numbers: entry inside the reach (the reach, or the first step where longer), at it and past it (the first step's).
    const c = (t: number, ds: number): number => nearCutOf(F32, f(t), f(ds), f(R));
    ok(c(0, 7.7) === 60 && c(12, 7.7) === 60 && c(0, 47) === 60 && c(59.999, 47) === 60 && c(0, 312.5) === f(312.5 * NEAR_CUT_SHARE) && c(30, 61) === f(30 + f(61 * NEAR_CUT_SHARE)) && c(60, 47) === 0 && c(61, 47) === 0 && c(60, 312.5) === f(60 + f(312.5 * NEAR_CUT_SHARE)) && c(1e9, 47) === 0, `the reach's edges: in cloud looking up (7.7 m steps) and level (47 m) the cut stands at ${R} m, at a first step of 312.5 m at its 31/32; entered at 59.999 m, ${R} m; at ${R} m or past, the first step's alone (nought for a 47 m step, which starts no step within the lens's first)`);
  }
  // Where the near fog's reach binds (the first step the shorter), the cut is the reach itself, at every share and whatever the step
  // (looking up a step is 5.9 to 17 m; level, 47): so the point (`pastShareOf`, below) leaves out every sample nearer than the reach and
  // no ray places its history within it, where wave 6 left all but its first step's sample in; how many samples that is goes by the
  // share. Where the first step is the longer (312.5 m: a large cloud scale or `evenReach`), the first sample alone at every share,
  // wave 6's. At a start share of nought the first sample stands at the camera and is within the cut.
  {
    let byReach = 0;
    let byStep = 0;
    let cases = 0;
    let atCamera = true;
    const within = new Map<number, Set<number>>();
    for (const ds of [5.86, 7.7, 17, 47]) within.set(ds, new Set());
    for (const ds of [5.86, 7.7, 17, 47, 312.5]) {
      for (const enter of [0, 0.3, 0.97]) {
        const tEnter = f(enter * Math.min(ds, 50));
        const step = nearCutOf(F32, tEnter, f(ds), 0);
        const cut = nearCutOf(F32, tEnter, f(ds), f(R));
        for (const startShare of [1, 0.5, 0]) {
          for (const v of BAYER_SHARE) {
            const s = samplesOf(tEnter, ds, f(startShare * v), 64);
            cases++;
            if (step <= R) {
              if (cut === R) byReach++;
              if (enter === 0 && startShare === 1) within.get(ds)!.add(s.filter((tm) => tm < R).length);
            } else if (cut === step && JUMP_NUM.gt(cut, s[0]) === 1 && s.slice(1).every((tm) => JUMP_NUM.gt(cut, tm) === 0)) byStep++;
            if (startShare * v === 0) atCamera = atCamera && s[0] === tEnter && JUMP_NUM.gt(cut, s[0]) === 1;
          }
        }
      }
    }
    const said = [...within].map(([ds, n]) => `${ds} m steps ${[...n].sort((a, b) => a - b).join(' or ')}`).join(', ');
    ok(byReach + byStep === cases && byStep >= 3 * 48 && atCamera && within.get(47)!.size === 2 && within.get(7.7)!.size === 2, `where the first step is the shorter the cut is the near fog's reach itself, ${R} m (${byReach} cases of step, entry and share), so the samples within it are those nearer than ${R} m, by the share: ${said}, the try's, so there the point moves a little with the share; where the first step is the longer (${byStep} cases, a 312.5 m step among them) its first sample alone, wave 6's; the share nought's sample at the camera always within`);
  }
  // A step past the cut adds its own opacity, the very number; a step within it nothing.
  ok(pastShareOf(JUMP_NUM, 50, 45.5, 0.3) === 0.3 && pastShareOf(JUMP_NUM, 45.5, 45.5, 0.3) === 0.3 && pastShareOf(JUMP_NUM, 12, 45.5, 0.3) === 0 && pastShareOf(JUMP_NUM, 5, 0, 0.3) === 0.3, 'a step at or past the cut adds its own opacity to the point, a step within it none');
  // Wave 5's point, as its own file wrote it (read out of git at its commit; where git cannot answer, the three lines held to a hash
  // recorded from them): every step's distance times its opacity and its opacity summed, their mean where the opacity is over a
  // thousandth, else the ray's end. Run here in float32 as the card's sums run.
  const W5 = '4251bee0d25a44d1ec09e6f8bac1864c6fb2dab0';
  const W5_LINES = ['dSum.addAssign(tm.mul(a));', 'wSum.addAssign(a);', 'const some = wSum.greaterThan(1e-3);', 'const meanD = select(some, dSum.div(max(wSum, 1e-9)), endD);'];
  let w5Text: string | null = null;
  try {
    w5Text = execFileSync('git', ['show', `${W5}:src/sky/clouds/cloudMarch.ts`], { cwd: join(here, '../../..'), encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).replace(/\r\n/g, '\n');
  } catch {
    w5Text = null;
  }
  // (In base64, so the bases' suite does not read the recorded hash as a commit's.)
  const linesHash = createHash('sha1').update(W5_LINES.join('\n')).digest('base64').slice(0, 16);
  ok(w5Text === null ? linesHash === 'ETlSKrrQV+ULchpr' : W5_LINES.every((l) => w5Text!.includes(l)), `wave 5's point is the rule run below (${w5Text === null ? `git could not answer: its lines held to their recorded hash ${linesHash}` : "its lines read from wave 5's own file"})`);
  const w5Point = (steps: readonly (readonly [number, number])[], endD: number): number => {
    let dSum = 0;
    let wSum = 0;
    for (const [tm, a] of steps) {
      dSum = f(dSum + f(tm * a));
      wSum = f(wSum + a);
    }
    return wSum > f(1e-3) ? f(dSum / Math.max(wSum, f(1e-9))) : endD;
  };
  // ...and wave 6's, by the game's own rules over the same steps: the cut, each step's share, the point.
  const w6Point = (steps: readonly (readonly [number, number])[], cut: number, endD: number): number => {
    let pastD = 0;
    let pastW = 0;
    let wSum = 0;
    for (const [tm, a] of steps) {
      const ap = pastShareOf(F32, tm, cut, a);
      pastD = f(pastD + f(tm * ap));
      pastW = f(pastW + ap);
      wSum = f(wSum + a);
    }
    return historyPointOf(F32, pastD, pastW, wSum, endD, cut);
  };
  // Every ray with no cloud within the cut: the number wave 5 gave it, to the bit, and unmarked. Rays of 0 to 300 steps past their
  // cut, opacities from a whiff to whole, near and far, with and without a near step that met nothing, entered within the near fog's
  // reach and past it; at the reach's nought (wave 6's cut), its start and its most (wave 6b).
  {
    let seed = 12345;
    const rnd = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    let same = 0;
    let rays = 0;
    let marked = 0;
    let entered = 0;
    for (const reach of [0, R, CLOUD_TUNE_RANGE.nearFogReach[1]]) {
      for (let r = 0; r < 4000; r++, rays++) {
        const ds = f(5 + rnd() * 60);
        const tEnter = r % 3 === 0 ? 0 : f(rnd() * 3 * ds);
        if (tEnter < reach) entered++;
        const cut = nearCutOf(F32, tEnter, ds, f(reach));
        const s = samplesOf(tEnter, ds, f(BAYER_SHARE[r % 16]), 1 + Math.floor(rnd() * 300));
        const steps: [number, number][] = [];
        for (let k = 0; k < s.length; k++) {
          const kind = rnd();
          const a = kind < 0.4 ? 0 : kind < 0.6 ? f(rnd() * 1e-4) : kind < 0.9 ? f(rnd() * 0.05) : f(rnd());
          // No cloud within the cut: a near step met none (the march adds nothing for a step with no density).
          if (JUMP_NUM.gt(cut, s[k]) === 1) continue;
          steps.push([s[k], a]);
        }
        const endD = f(r % 5 === 0 ? 50_000 : 200 + rnd() * 49_000);
        const w5 = w5Point(steps, endD);
        const w6 = w6Point(steps, cut, endD);
        if (Object.is(w5, w6)) same++;
        if (w6 < 0 || Object.is(w6, -0)) marked++;
      }
    }
    ok(same === rays && marked === 0 && entered > 2000, `every ray with no cloud within its near cut gets wave 5's point to the bit, unmarked (${same} of ${rays} rays at the near fog's reach of 0, ${R} and ${CLOUD_TUNE_RANGE.nearFogReach[1]} m, ${entered} of them entered within it; float32 sums in the card's order)`);
  }
  // The flash (a start share of nought): the first sample stands at the camera, and at a cloud's fringe a whiff of fog there is the
  // ray's only opacity. Wave 5 put its point at 0 m (the screen's middle in forward flight); now it is the ray's end, as on the frames
  // either side, where the first sample sat further into its step and met nothing, and the whiff marks the ray.
  {
    const ds = f(47);
    const cut = nearCutOf(F32, 0, ds, f(R));
    const end = f(50_000);
    const flash = samplesOf(0, ds, 0, 40);
    const whiff: [number, number][] = [[flash[0], f(0.003)]];
    const was = w5Point(whiff, end);
    const now = w6Point(whiff, cut, end);
    const either = BAYER_SHARE.slice(1).map(() => w6Point([], cut, end));
    ok(flash[0] === 0 && was === 0 && now === -end && Math.abs(now) === end && either.every((x) => x === end) && nearFogMarkOf(JUMP_NUM, now) === 1 && nearFogMarkOf(JUMP_NUM, end) === 0, `at a start share of nought a whiff of fog at the camera no longer puts the point at 0 m: ${Math.abs(now)} m, the frames either side's ${end} m, the ray marked as in fog`);
    // A whiff under the mark leaves the ray unmarked; one over it marks it.
    ok(w6Point([[0, f(NEAR_FOG_MARK * 0.5)]], cut, end) === end && w6Point([[0, f(NEAR_FOG_MARK * 2)]], cut, end) === -end && NEAR_FOG_MARK === 1e-4, `the mark is fog over a ten-thousandth of opacity within the cut (${NEAR_FOG_MARK})`);
  }
  // Inside fog, toward a far cloud: wave 5's point was pulled to the fog's own distance. With the reach at nought (wave 6's cut) the
  // point leaves out the first step's sample, the same step at every share; at the reach's start it leaves out every sample within the
  // reach (one or two by the share at a level ray's 47 m steps, the try's; seven or eight looking up 60 degrees through a deck, 7.7 m),
  // never one past it. Either way the point stands farther off than wave 5's, toward the cloud seen through the fog, and the ray is
  // marked.
  {
    const end = f(50_000);
    const said: string[] = [];
    let closer = true;
    let exact = true;
    for (const [ds, reach] of [[47, 0], [47, R], [7.7, 0], [7.7, R]] as const) {
      const cut = nearCutOf(F32, 0, f(ds), f(reach));
      const counts = new Set<number>();
      for (const v of BAYER_SHARE) {
        const s = samplesOf(0, ds, f(v), 1000);
        const steps: [number, number][] = s.map((tm) => [tm, tm < 120 ? f(0.06) : tm > 5000 && tm < 6000 ? f(0.4) : 0] as [number, number]).filter(([, a]) => a > 0);
        const left = steps.filter(([tm]) => JUMP_NUM.gt(cut, tm) === 1).length;
        counts.add(left);
        exact = exact && left === (reach > 0 ? steps.filter(([tm]) => tm < reach).length : 1);
        const was = w5Point(steps, end);
        const now = w6Point(steps, cut, end);
        closer = closer && now < 0 && Math.abs(now) > was;
      }
      said.push(`${ds} m steps at a reach of ${reach}: ${[...counts].sort((a, b) => a - b).join(' or ')}`);
    }
    ok(exact && closer && said[0].endsWith(': 1') && said[1].endsWith(': 1 or 2') && said[3].endsWith(': 7 or 8'), `in fog the point leaves out the first step's sample alone at a reach of nought and every sample within the reach at its start, at every share (samples left out: ${said.join('; ')}), and stands farther off than wave 5's, toward the cloud seen through it; the ray is marked`);
  }
  // The separating run's measure (`W6b.md`: in fog a quarter of wave 6's rays placed their history within 60 m; none of the try's): rays
  // in fog of random depth, step and share from the camera, with or without a cloud seen through it, each ending at the reach. At a
  // reach of nought some place their point within 60 m; at the reach's start none does.
  {
    let seed = 777;
    const rnd = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const within = [0, 0];
    let rays = 0;
    let fogged = 0;
    let marked = 0;
    for (let r = 0; r < 2000; r++, rays++) {
      const ds = f(5 + rnd() * 45);
      const fog = 10 + rnd() * 150;
      const far = rnd() < 0.5 ? 2000 + rnd() * 8000 : -1;
      const s = samplesOf(0, ds, f(BAYER_SHARE[r % 16]), 4000);
      const steps: [number, number][] = s.map((tm) => [tm, tm < fog ? f(0.02 + rnd() * 0.1) : far > 0 && tm > far && tm < far + 500 ? f(0.3) : 0] as [number, number]).filter(([, a]) => a > 0);
      // (A ray whose first sample falls past a thin fog's end met none of it within the cut.)
      if (steps.some(([tm]) => tm < Math.min(fog, R))) fogged++;
      [0, R].forEach((reach, i) => {
        const point = w6Point(steps, nearCutOf(F32, 0, ds, f(reach)), f(50_000));
        if (Math.abs(point) < 60) within[i]++;
        if (i === 1 && nearFogMarkOf(JUMP_NUM, point) === 1) marked++;
      });
    }
    ok(within[0] > rays / 10 && within[1] === 0 && marked === fogged && fogged > rays / 2, `of ${rays} rays in fog, ${within[0]} placed their point within 60 m with the reach at nought (wave 6's cut), ${within[1]} at the reach's ${R} m; at the reach every ray that met fog within it is marked (${marked})`);
  }
  // A ray that ends within its near cut in fog (the dashboard 1.83 m off, a body beside the camera 2.6 m, a slope 30 m, a wall just
  // short of the first step, one just short of the reach): whether its first samples fall short of its end goes by the frame's share
  // (the cowl's only at a share of nought), so it is never marked and its point is its own end at every share; a ray through the same
  // fog to its far end (50 km) is marked at every share. Wave 6's review: a mark there came on one frame in sixteen, and under the
  // fill-in every such pixel pulsed. The cut at the near fog's start reach, a level ray's 47 m steps.
  {
    const ds = f(47);
    const cut = nearCutOf(F32, 0, ds, f(R));
    const m = CLOUD_TUNE.minTransmittance;
    const a = f(1 - Math.exp(-0.06 * ds));
    // One ray in even fog (0.06 a metre) as the march's loop takes it: stopped under `minTransmittance`, ended at its surface before
    // the sample, each sample a whole even step's opacity; its point and what it hands on by the game's rules.
    const rayOf = (end: number, share: number): { point: number; mark: number; opacity: number; n: number } => {
      const steps: [number, number][] = [];
      let T = 1;
      for (const tm of samplesOf(0, ds, f(share), 256)) {
        if (T < m || tm >= end) break;
        steps.push([tm, a]);
        T = f(T * f(1 - a));
      }
      const point = w6Point(steps, cut, f(end));
      return { point, mark: nearFogMarkOf(JUMP_NUM, point), opacity: 1 - handedOnOf(F32, T, f(m)), n: steps.length };
    };
    const round = (end: number) => Array.from({ length: 16 }, (_, k) => rayOf(end, k / 16));
    let nearOk = true;
    const said: string[] = [];
    for (const end of [1.83, 2.6, 30, 44.9, 59.9]) {
      const rays = round(end);
      nearOk = nearOk && rays.every((r) => r.mark === 0 && r.point === f(end));
      said.push(`${end} m sampled at ${rays.filter((r) => r.n > 0).length} of 16`);
    }
    const sky = round(50_000);
    ok(cut === R && nearOk && sky.every((r) => r.mark === 1 && r.point < 0), `a ray that ends within the near cut (${R} m) in fog is never marked, its point its own end, at all sixteen shares (${said.join(', ')}); one through the fog to its far end is marked at all sixteen`);
    // Under the fill-in (pixel k of a four by four marched on frame k of the round, at that frame's share k/16, every pixel's new value
    // that frame's ray; calm air: `freshShareOf` on its own frame, `staleShareOf` on the others) with the near fog's share as the resolve
    // takes it, against the truth (every pixel its own share's ray every frame): a near surface in fog takes, frame for frame, what it
    // took with the rule at nought (wave 5's share), and its mean is the truth's; the sky through the fog stays whole.
    const fresh = freshShareOf(JUMP_NUM, 0, CLOUD_TUNE.freshWind);
    const stale = staleShareOf(JUMP_NUM, 0, 0, CLOUD_TUNE.staleCalm, CLOUD_TUNE.staleWind, CLOUD_TUNE.staleMost);
    const fill = (rays: readonly { mark: number; opacity: number }[], least: number): number[] => {
      const H = new Array<number>(16).fill(0);
      const frames: number[] = [];
      for (let fr = 0; fr < 16 * 40; fr++) {
        const k = fr % 16;
        for (let j = 0; j < 16; j++) H[j] += (rays[k].opacity - H[j]) * nearFogShareOf(JUMP_NUM, j === k ? fresh : stale, rays[k].mark, least);
        if (fr >= 16 * 30) frames.push(H.reduce((s, x) => s + x, 0) / 16);
      }
      return frames;
    };
    let fillOk = true;
    const fills: string[] = [];
    for (const end of [1.83, 2.6, 30, 59.9, 50_000]) {
      const rays = round(end);
      const truth = rays.reduce((s, r) => s + r.opacity, 0) / 16;
      const now = fill(rays, CLOUD_TUNE.nearFogFresh);
      const off = fill(rays, 0);
      const mean = now.reduce((s, x) => s + x, 0) / now.length;
      fillOk = fillOk && (end > 100 || now.every((x, i) => Object.is(x, off[i]))) && Math.abs(mean - truth) < 0.002;
      fills.push(`${end} m ${mean.toFixed(4)} against ${truth.toFixed(4)}, frames ${Math.min(...now).toFixed(3)} to ${Math.max(...now).toFixed(3)}`);
    }
    ok(fillOk && fresh === 1 && stale === CLOUD_TUNE.staleCalm, `under the fill-in a near surface in fog no longer pulses: frame for frame the share at nought's, its mean the truth's opacity (${fills.join('; ')})`);
  }
  // Outside fog the near fog's reach takes in cloud too. A band is a layer's height range, not a cloud, so a ray whose first band starts
  // within the reach (under a deck's base, beside a heap in its band) leaves any cloud within the reach out of its point and is marked by
  // it: on every frame where that cloud lies a step or more inside the reach, on some frames of sixteen in the last step before it, where
  // wave 6 left out a sample only within its first step. Looking up (7.7 m steps): entered 30 m off, 3 or 4 samples within the cut at
  // every share (wave 6 none); 55 m off, some sample within at 11 shares of 16 (wave 6 none); level (47 m), 59.9 m off, at the share
  // nought alone. The try's cut did the same and his eye passed it; the PC holds the flights along a flank and under a deck's base to
  // wave 6's own figures. A ray entering at the reach or past it, and any whose first step is the longer, is wave 6's.
  {
    const within = (enter: number, ds: number, reach: number): number[] => {
      const cut = nearCutOf(F32, f(enter), f(ds), f(reach));
      return BAYER_SHARE.map((v) => samplesOf(f(enter), ds, f(v), 64).filter((tm) => JUMP_NUM.gt(cut, tm) === 1).length);
    };
    const any = (c: number[]): number => c.filter((n) => n > 0).length;
    const under = within(30, 7.7, R);
    const near = within(55, 7.7, R);
    const edge = within(59.9, 47, R);
    const w6 = [within(30, 7.7, 0), within(55, 7.7, 0), within(59.9, 47, 0)];
    const at = any(within(R, 47, R));
    const long = within(40, 312.5, R);
    ok(Math.min(...under) === 3 && Math.max(...under) === 4 && any(near) === 11 && any(edge) === 1 && w6.every((c) => any(c) === 0) && at === 0 && long.every((n) => n === 1), `outside fog, a ray whose first band starts within the ${R} m reach leaves the cloud within it out: entered 30 m off looking up, ${Math.min(...under)} or ${Math.max(...under)} samples within the cut at every share; 55 m off, some within at ${any(near)} of 16 shares; level, 59.9 m off, at ${any(edge)} of 16; wave 6 at none of these; entered at ${R} m, at ${at}; a 312.5 m first step, its first sample alone at every share`);
  }
  // The dial (`W6b.md` item 1): "Near fog reach", 60 m to start, his to set, nought to 300 m; written each frame into t14.x times the
  // clouds' scale by the march's writer (`writeDials`), the one lane the cut reads and nothing else writes (the trace pixel's angle stood
  // there before the static wave); at nought the march's cut is wave 6's (above).
  {
    const T = CLOUD_TUNE;
    const tune = src('sky/clouds/cloudTune.ts');
    const marchText = src('sky/clouds/cloudMarch.ts');
    const writes = [...marchText.matchAll(/\.t14\.x\s*=(?!=)/g)].length;
    const s0 = CLOUD_SCALE[0];
    writeDials(CLOUD_U);
    const atStart = CLOUD_U.t14.x;
    CLOUD_SCALE[0] = 0.5;
    writeDials(CLOUD_U);
    const atHalf = CLOUD_U.t14.x;
    CLOUD_SCALE[0] = s0;
    tuneMarch({ nearFogReach: 120 });
    writeDials(CLOUD_U);
    const moved = CLOUD_U.t14.x;
    tuneMarch({ nearFogReach: 5000 });
    const held = T.nearFogReach;
    tuneMarch({ nearFogReach: 60 });
    writeDials(CLOUD_U);
    ok(T.nearFogReach === 60 && CLOUD_TUNE_RANGE.nearFogReach[0] === 0 && CLOUD_TUNE_RANGE.nearFogReach[1] === 300 && atStart === 60 && atHalf === 30 && moved === 120 && held === 300 && CLOUD_U.t14.x === 60 && s0 === 1, `the near fog's reach starts at 60 m, from nought to 300, and goes to the card in t14.x times the clouds' scale each frame (${atStart} at 1, ${atHalf} at a half, ${moved} moved, held at ${held} past its range)`);
    ok(writes === 1 && /u\.t14\.x = sc \* T\.nearFogReach;/.test(marchText) && !/\.t14\.x\s*=(?!=)/.test(tune) && /nearFogReach: 60,/.test(tune), "t14.x is written by the march's writer alone, the near fog's reach times the scale");
  }
  // What a ray hands on as getting through: one where it met no cloud (to the bit, no division), nothing once under the stop, eased
  // between; never more than the stop's share below what the march found; in float32 as on the card.
  {
    const m = CLOUD_TUNE.minTransmittance;
    let mono = true;
    let worst = 0;
    let prev = -1;
    for (let i = 0; i <= 2000; i++) {
      const T = i / 2000;
      const h = handedOnOf(JUMP_NUM, T, m);
      mono = mono && h >= prev && h >= 0 && h <= 1;
      prev = h;
      worst = Math.max(worst, T - h);
    }
    const ends = CLOUD_TUNE_RANGE.minTransmittance.every((mt) => handedOnOf(F32, 1, f(mt)) === 1 && handedOnOf(F32, f(mt), f(mt)) === 0 && handedOnOf(F32, f(mt * 0.5), f(mt)) === 0);
    ok(handedOnOf(F32, 1, f(m)) === 1 && handedOnOf(JUMP_NUM, 1.0000001, m) === 1 && handedOnOf(JUMP_NUM, m, m) === 0 && handedOnOf(JUMP_NUM, 0.00081, m) === 0 && handedOnOf(JUMP_NUM, 0, m) === 0 && ends && mono && worst <= m / (1 - m) + 1e-15, `a clear ray hands on one, a ray under the stop nothing (the thick place's 0.00081 of a disc 606 times the sky: none of it), eased and rising between, never more than ${(m / (1 - m)).toFixed(6)} under what the march found (${worst.toFixed(6)})`);
    // No wink at the stop: just past it a ray hands on almost nothing, so the disc fades out as a cloud's depth nears 6.9.
    const justOver = handedOnOf(JUMP_NUM, m * 1.01, m);
    const depth5 = handedOnOf(JUMP_NUM, Math.exp(-5), m);
    ok(justOver < 2e-5 && near(depth5, (Math.exp(-5) - m) / (1 - m), 1e-15) && depth5 > 0.005, `continuous at the stop (${justOver.toExponential(2)} just past it), and through a depth of 5 it hands on ${depth5.toFixed(5)} of the ${Math.exp(-5).toFixed(5)} the march found`);
  }
}

// ------------------------------------------------------------------------------------------------ 1c. steady samples near you
// (`pass3-design/clouds-rebuild/OFFSET.md`: an even step that starts within the steady samples' reach, `steadyNear` times the clouds'
// scale in the march's t0.x, samples at its start on every frame; past it the start share fades in, whole at twice the reach;
// `steadyShareOf`, the game's, run here over the plain numbers and the card's float32. Only the sample moves inside its step, so the
// steps tile the ray as before. At a reach of nought the march is the one before the steady samples to the bit: its two lead lines,
// held below to the hashes recorded from them, are the step times the start share, which `stepsOf`'s `old` works.)
{
  const f = Math.fround;
  const F32: JumpOps<number> = { ...JUMP_NUM, k: (v) => f(v), add: (a, b) => f(a + b), sub: (a, b) => f(a - b), mul: (a, b) => f(a * b), div: (a, b) => f(a / b) };
  const opsOf: [string, JumpOps<number>][] = [['numbers', JUMP_NUM], ['float32', F32]];
  const SN = CLOUD_TUNE.steadyNear;
  // The rule as its file writes it: the start share times a fade by where the step starts, chosen only where the reach is over nought,
  // so at nought the share itself comes back with no arithmetic on it; the card's choice (`JUMP_NODE.pick`) is WGSL's select, which
  // hands back one of its two values as it stands. The march's two leads (the step's and the skip's dry step's) call it alike, with the
  // reach from t0.x, its only reads; the far steps keep their own fraction (section 1).
  {
    const tune = src('sky/clouds/cloudTune.ts');
    const at = tune.indexOf('export function steadyShareOf<N>(o: JumpOps<N>, share: N, at: N, steady: N): N {');
    const body = tune.slice(at, tune.indexOf('\n}\n', at));
    const call = 'steadyShareOf(JUMP_NODE, startAt, t.add(rest), T0.x)';
    const calls = code.split(call).length - 1;
    const t0xReads = (code.match(/\bT0\.x\b/g) ?? []).length;
    const startAtReads = (code.match(/\bstartAt\b/g) ?? []).length;
    ok(at > 0 && body.includes('const fade = o.clamp01(o.div(o.sub(at, steady), o.max(steady, o.k(1e-6))));') && body.includes('return o.pick(o.gt(steady, o.k(0)), share, o.mul(share, fade));') && /pick: \(c, a, b\) => select\(float\(c\)\.greaterThan\(0\.5\), b, a\),/.test(march) && /gt: \(a, b\) => select\(float\(a\)\.greaterThan\(b\), float\(1\), float\(0\)\),/.test(march) && calls === 2 && t0xReads === 2 && startAtReads === 3, `the steady share is the start share times a fade by where the step starts, chosen only where the reach is over nought (at nought the card's select hands back the start share itself); the march's step and the skip's dry step call it alike (${calls} calls, t0.x read ${t0xReads} times, the start share ${startAtReads - 1})`);
    // With that one call taken back out, each lead is the line before the steady samples, held to the hash recorded from that line
    // (sha1, base64), so a reach of nought leaves the card's arithmetic as it stood, and `stepsOf`'s `old` below works that line.
    const wasOf = (re: RegExp): string => (re.exec(code)?.[1] ?? '').split(call).join('startAt');
    const hashOf = (s: string): string => createHash('sha1').update(s).digest('base64').slice(0, 16);
    const wasLead = wasOf(/const lead = (.*)\.toVar\('swgCloudLead'\);/);
    const wasDry = wasOf(/const leadD = (.*)\.toVar\('swgCloudDryLead'\);/);
    ok(wasLead === 'len.mul(select(far, jit, startAt))' && hashOf(wasLead) === 'YBXQ95DLR6bMMjIa' && wasDry === 'lenD.mul(select(farD, jit, startAt))' && hashOf(wasDry) === '8HIalTSHeleM5Mji', `with the steady share's call taken out, the step's lead and the dry step's are the lines before the steady samples (${hashOf(wasLead)}, ${hashOf(wasDry)}): the step times the start share`);
  }
  // Over both operations types: at a reach of nought the share itself to the bit; within the reach nought; from twice it the share to
  // the bit; between, the straight fade, never past the share.
  {
    const shares: number[] = [];
    for (const s of [1, 0.5, 0.3]) for (const v of BAYER_SHARE) shares.push(s * v);
    const ats = [0, 0.3, 1, 12, 29.999, 30, 30.001, 45.5, 59.999, 60, 60.001, 75, 90, 119.999, 120, 120.001, 150, 299, 300, 600, 601, 1200, 12_000, 1e9];
    const reaches = [0.001, 0.5, 30, 60, 120, 150, 300, 600];
    let all = 0;
    let atNought = 0;
    let within = 0;
    let past = 0;
    let between = 0;
    let checked = 0;
    const bad: string[] = [];
    for (const [name, o] of opsOf) {
      for (const s0 of shares) {
        const s = o.k(s0);
        for (const a0 of ats) {
          const a = o.k(a0);
          all++;
          if (Object.is(steadyShareOf(o, s, a, o.k(0)), s)) atNought++;
          else bad.push(`${name}: share ${s0} at ${a0} with a reach of nought`);
          for (const d0 of reaches) {
            const d = o.k(d0);
            const v = steadyShareOf(o, s, a, d);
            checked++;
            if (a <= d) {
              if (v === 0) within++;
              else bad.push(`${name}: share ${s0} at ${a0} within ${d0}: ${v}`);
            } else if (a >= 2 * d) {
              if (Object.is(v, s)) past++;
              else bad.push(`${name}: share ${s0} at ${a0}, twice ${d0} or past: ${v}`);
            } else if (v >= 0 && v <= s && Math.abs(v - (s * (a - d)) / d) <= 1e-6 * s + 1e-12) between++;
            else bad.push(`${name}: share ${s0} at ${a0} in the fade of ${d0}: ${v}`);
          }
        }
      }
    }
    ok(atNought === all && within + past + between === checked && within > 0 && past > 0 && between > 0, `over ${all} cases of share, place and operations type a reach of nought hands back the share itself to the bit; at ${checked / all} reaches each, nought within the reach (${within}), the share to the bit from twice it (${past}), the straight fade between (${between})${bad.length ? `: ${bad.slice(0, 4).join('; ')}` : ''}`);
    // No seam: swept through the fade in thousandths of the reach, the share never falls and never jumps by more than the fade's own
    // slope a step of the sweep.
    let rises = true;
    let worst = 0;
    for (const [, o] of opsOf) {
      for (const d0 of [30, 60, 300]) {
        const s = o.k(15 / 16);
        let prev = steadyShareOf(o, s, o.k(0), o.k(d0));
        for (let i = 1; i <= 3000; i++) {
          const v = steadyShareOf(o, s, o.k((i * d0) / 1000), o.k(d0));
          rises = rises && v >= prev;
          worst = Math.max(worst, v - prev);
          prev = v;
        }
      }
    }
    ok(rises && worst <= (15 / 16) / 1000 + 1e-6, `no seam: through the fade the share only rises, by at most ${worst.toExponential(3)} a thousandth of the reach (the fade's own slope, ${((15 / 16) / 1000).toExponential(3)})`);
  }
  // One ray's even steps as the card's loop takes them (the advance held as its text in sections 1 and 1b): the step starts at the last
  // sample plus its rest, its lead the step times the share there (the game's `steadyShareOf`, or with `old` the line before the steady
  // samples, held to its hash above: the step times the start share), the sample the last plus the rest and the lead, the rest the
  // step less the lead.
  type Step = { start: number; at: number; len: number; lead: number; rest: number };
  const stepsOf = (o: JumpOps<number>, tEnter: number, ds: number, share: number, n: number, steady: number, old = false): Step[] => {
    const out: Step[] = [];
    const len = o.k(ds);
    const s = o.k(share);
    let t = o.k(tEnter);
    let rest = o.k(0);
    for (let k = 0; k < n; k++) {
      const start = o.add(t, rest);
      const lead = o.mul(len, old ? s : steadyShareOf(o, s, start, o.k(steady)));
      t = o.add(t, o.add(rest, lead));
      rest = o.sub(len, lead);
      out.push({ start, at: t, len, lead, rest });
    }
    return out;
  };
  const ulp32 = (x: number): number => 2 ** (Math.floor(Math.log2(Math.max(Math.abs(x), 1e-30))) - 23);
  // Along rays up through a deck (5.86 to 17 m steps), level (47 m) and a long first step (312.5 m), entered at the camera, within the
  // reach, in its fade and past it, at reaches of nought to 600 m (300 m at a scale of 2), every share of a four by four at two start
  // shares, over both operations types: the march at a reach of nought and every ray entered at twice the reach or past it are the march
  // before the steady samples to the bit; every step that starts within the reach samples at its start, the same at every share; every
  // step from twice the reach takes the lead before them to the bit; every sample stands inside its own step; each step's next starts one
  // step on (the stretch of ray its sample stands for is its own length, within the card's rounding, as before them); and a fog
  // filling any run of whole steps is counted once a step, its every step's sample inside it and no other's, at every share and reach:
  // nothing twice, nothing lost.
  {
    const dss = [5.86, 7.7, 17, 47, 312.5];
    const enters = [0, 0.3, 12, 29.9, 55, 59.9, 60, 90, 119.9, 120, 150, 400, 5000];
    const reaches = [0, 30, SN, 120, 300, 600];
    let cases = 0;
    let nought = 0;
    let noughtCases = 0;
    let farRays = 0;
    let farSame = 0;
    let held = true;
    let heldSame = true;
    let pastSame = true;
    let inside = true;
    let slabs = 0;
    let slabsOk = 0;
    let worstTile = 0;
    let worstTileThen = 0;
    let widest = 0;
    const bad: string[] = [];
    for (const [name, o] of opsOf) {
      for (const ds of dss) {
        for (const enter of enters) {
          for (const d of reaches) {
            const firstAt: Map<number, string> = new Map();
            for (const ss of [1, 0.5]) {
              for (const v of BAYER_SHARE) {
                const share = ss * v;
                const now = stepsOf(o, enter, ds, share, 64, d);
                const then = stepsOf(o, enter, ds, share, 64, 0, true);
                cases++;
                const same = now.every((x, i) => Object.is(x.at, then[i].at) && Object.is(x.rest, then[i].rest) && Object.is(x.lead, then[i].lead));
                if (d === 0) {
                  noughtCases++;
                  if (same) nought++;
                  else if (bad.length < 4) bad.push(`${name}: ${ds} m steps from ${enter} m, share ${share}, reach 0`);
                }
                if (d > 0 && o.k(enter) >= 2 * o.k(d)) {
                  farRays++;
                  if (same) farSame++;
                }
                // The steady part's samples, as one text, the same at every share.
                const heldText = now.filter((x) => x.start < o.k(d)).map((x) => x.at).join();
                if (!firstAt.has(ss)) firstAt.set(ss, heldText);
                else heldSame = heldSame && firstAt.get(ss) === heldText;
                for (let i = 0; i < now.length; i++) {
                  const x = now[i];
                  if (x.start < o.k(d)) held = held && x.lead === 0 && x.at === x.start;
                  if (x.at < o.k(d)) held = held && x.lead === 0;
                  if (d > 0 && x.start >= 2 * o.k(d)) pastSame = pastSame && Object.is(x.lead, o.mul(x.len, o.k(share)));
                  inside = inside && x.lead >= 0 && x.lead <= o.mul(x.len, o.k(share)) && x.at >= x.start && x.at < x.start + x.len;
                  if (i > 0) {
                    const tol = (k: Step, j: number): number => Math.abs(k.start - now[j - 1].start - now[j - 1].len);
                    const ulps = name === 'float32' ? 2 * ulp32(x.start) + 2 * ulp32(x.len) : 1e-9 * Math.max(1, x.start);
                    worstTile = Math.max(worstTile, tol(x, i) / ulps);
                    worstTileThen = Math.max(worstTileThen, Math.abs(then[i].start - then[i - 1].start - then[i - 1].len) / ulps);
                    widest = Math.max(widest, (x.at - now[i - 1].at) / x.len);
                  }
                }
                // A fog filling steps i to j (from a 32nd of a step before step i's start to the same before step j's): each of its
                // steps' samples inside it, no other's.
                for (const [i, j] of [[0, 1], [0, 3], [1, 2], [1, 5], [2, 9], [3, 40], [0, 64]] as const) {
                  const a = enter + i * ds - ds / 32;
                  const b = enter + j * ds - ds / 32;
                  slabs++;
                  if (now.filter((x) => x.at >= a && x.at < b).length === j - i) slabsOk++;
                }
              }
            }
          }
        }
      }
    }
    ok(nought === noughtCases && farSame === farRays && farRays > 0 && bad.length === 0, `at a reach of nought the march's samples, rests and leads are those before the steady samples to the bit (${nought} of ${noughtCases} rays of 64 steps), and so is every ray entered at twice the reach or past it (${farSame} of ${farRays})${bad.length ? `: ${bad.join('; ')}` : ''}`);
    ok(held && heldSame, `every step that starts within the reach samples at its own start, and every sample nearer than the reach is unshifted, the same at every share (${cases} rays)`);
    ok(pastSame && inside, "every step from twice the reach takes the lead before the steady samples to the bit, and every sample stands inside its own step (its lead between nought and that lead)");
    ok(worstTile <= 1 && worstTileThen <= 1 && slabsOk === slabs, `the steps tile the ray: each next step starts one step on within the card's rounding (worst ${worstTile.toFixed(3)} of the bound, before the steady samples ${worstTileThen.toFixed(3)}), so each sample's step is the stretch it stands for; a fog over any run of whole steps holds exactly one sample a step at every share and reach (${slabsOk} of ${slabs}): nothing counted twice, nothing lost. Through the fade the samples lie up to ${widest.toFixed(3)} steps apart, each still standing for its own step`);
  }
  // In fog round the camera: with the steady reach at its start and at least the near fog's (60 m each to start), the samples within the
  // near cut are the same at every share, their count and places, where the march before them went by the share (1 or 2 at 47 m
  // steps, 7 or 8 at 7.7 m; entered 55 m off looking up, within at 11 of 16 shares; level at 59.9 m, at 1 of 16): the point and the
  // mark of fog round you hold still.
  {
    const R = CLOUD_TUNE.nearFogReach;
    const rows: string[] = [];
    let still = true;
    let moved = 0;
    for (const [enter, ds] of [[0, 47], [0, 17], [0, 7.7], [0, 5.86], [12, 7.7], [30, 7.7], [55, 7.7], [59.9, 47]] as const) {
      const cut = nearCutOf(F32, f(enter), f(ds), f(R));
      const nowIn = BAYER_SHARE.map((v) => stepsOf(F32, enter, ds, v, 64, SN).filter((x) => JUMP_NUM.gt(cut, x.at) === 1).map((x) => x.at).join());
      const thenIn = BAYER_SHARE.map((v) => stepsOf(F32, enter, ds, v, 64, 0, true).filter((x) => JUMP_NUM.gt(cut, x.at) === 1).length);
      still = still && new Set(nowIn).size === 1;
      const n = nowIn[0] === '' ? 0 : nowIn[0].split(',').length;
      if (new Set(thenIn).size > 1) moved++;
      rows.push(`${enter} m, ${ds} m steps: ${n} (before ${[...new Set(thenIn)].sort((a, b) => a - b).join(' or ')})`);
    }
    ok(SN >= R && still && moved === 8, `with the steady reach at its start (${SN} m), at least the near fog's (${R} m), the samples within the near cut are the same at every share: ${rows.join('; ')}`);
    // ...and the cost, said plainly: a surface within the first step in fog (a dashboard 1.83 m off, a wall 3 m off) is sampled on every
    // frame, a whole step's fog each (the step is not cut at the surface: the cabin's wave, OFFSET.md's question 5), where the march before
    // the steady samples sampled it at the share nought alone; it stays unmarked, its point its own end (wave 6's rule).
    const a = f(1 - Math.exp(-0.06 * 47));
    const said: string[] = [];
    let unmarked = true;
    let every = true;
    for (const end of [1.83, 3]) {
      const now = BAYER_SHARE.filter((v) => stepsOf(F32, 0, 47, v, 4, SN)[0].at < end).length;
      const then = BAYER_SHARE.filter((v) => stepsOf(F32, 0, 47, v, 4, 0, true)[0].at < end).length;
      every = every && now === 16;
      const cut = nearCutOf(F32, 0, f(47), f(R));
      const p = historyPointOf(F32, 0, 0, a, f(end), cut);
      unmarked = unmarked && p === f(end);
      said.push(`${end} m: ${now} of 16 frames (before ${then})`);
    }
    ok(every && unmarked, `a surface in fog within the first step is sampled on every frame at the steady reach's start, a whole step's fog (${(a * 100).toFixed(1)}% at density one) each, unmarked: ${said.join(', ')}`);
  }
  // The dial: "Steady samples within", 60 m to start, nought to 300, beside the start share in the march's group (the group follows
  // `CLOUD_TUNE`'s order), in metres; written each frame into t0.x times the clouds' scale by the march's writer alone (the lane the
  // steps once took, which no program read; nothing else in the game writes it).
  {
    const T = CLOUD_TUNE;
    const dials = src('sky/clouds/cloudDials.ts');
    const keys = Object.keys(T);
    const s0 = CLOUD_SCALE[0];
    writeDials(CLOUD_U);
    const atStart = CLOUD_U.t0.x;
    CLOUD_SCALE[0] = 0.5;
    writeDials(CLOUD_U);
    const atHalf = CLOUD_U.t0.x;
    CLOUD_SCALE[0] = s0;
    tuneMarch({ steadyNear: 120 });
    writeDials(CLOUD_U);
    const moved = CLOUD_U.t0.x;
    tuneMarch({ steadyNear: 5000 });
    const held = T.steadyNear;
    tuneMarch({ steadyNear: 0 });
    writeDials(CLOUD_U);
    const off = CLOUD_U.t0.x;
    tuneMarch({ steadyNear: 60 });
    writeDials(CLOUD_U);
    ok(SN === 60 && CLOUD_TUNE_RANGE.steadyNear[0] === 0 && CLOUD_TUNE_RANGE.steadyNear[1] === 300 && atStart === 60 && atHalf === 30 && moved === 120 && held === 300 && off === 0 && CLOUD_U.t0.x === 60 && s0 === 1, `the steady samples' reach starts at 60 m, from nought to 300, and goes to the card in t0.x times the clouds' scale each frame (${atStart} at 1, ${atHalf} at a half, ${moved} moved, ${off} at nought, held at ${held} past its range)`);
    ok(keys.indexOf('steadyNear') === keys.indexOf('startShare') + 1 && dials.includes("steadyNear: 'Steady samples within',") && /const MARCH_METRES: ReadonlySet<string> = new Set\(\[[^\]]*'steadyNear'[^\]]*\]\);/.test(dials) && /^\s+steadyNear: "within this of you the even samples sit at their steps' starts/m.test(dials), "the dial stands right after the start share in the march's group, \"Steady samples within\", in metres, with its note");
    // Every file of the game read for a write of t0.x (by the vector or through a name for it): the march's writer alone.
    const files: string[] = [];
    const walk = (d: string): void => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        if (e.isDirectory()) walk(join(d, e.name));
        else if (/\.(ts|mjs|js)$/.test(e.name)) files.push(join(d, e.name));
      }
    };
    walk(join(here, '../../../src'));
    let writes = 0;
    for (const p of files) writes += (readFileSync(p, 'utf8').match(/(?:^|[^\w.])t0\.x\s*=(?!=)|\.t0\.x\s*=(?!=)/gm) ?? []).length;
    const binds = files.reduce((n, p) => n + (readFileSync(p, 'utf8').match(/\bg\(u\.t0\)/g) ?? []).length, 0);
    ok(files.length > 100 && writes === 1 && /\n {2}t0\.x = sc \* T\.steadyNear;\n/.test(march) && binds === 1, `t0.x is written by the march's writer alone in all ${files.length} files of the game (the steady samples' reach times the scale), and only the march binds its vector`);
  }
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
  // The start share in place of his 5 m, a whole step to start (the sixteen places of a tile sample sixteen even places through each
  // step), within nought and one.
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
  // The far steps' fraction is the one other jitter (above); no hash, no Halton. It moves on by the far phase (`tr.z`, read there alone,
  // above); the even steps' share stays held (re-pinned from the far fraction held alone).
  ok(!/interleavedGradientNoise|pcg3Node|halton|jitOn|bln\b|frameIndex|golden/i.test(code) && (code.match(/blue\.load\(/g) ?? []).length === 1 && !/startAt[^\n]*TR\.z/.test(code), "no hash or Halton: the held offset and the far steps' fraction are the only jitters, and the far phase moves the far fraction alone");
  ok(/bayerPlaceInto\(this\.frameNo, pl\);/.test(march) && /ru\.y = pl\[2\];/.test(march), "the pass writes the frame's share from the frame's place");
  // The far phase (`writeFarPhase`, the pass's own writer, over the game's lane). Under the fill-in a pixel is marched on the frames
  // 16n plus its place, and the phase it is marched with moves on by 1/phi at each of them; with the fill-in off, every frame.
  const was = CLOUD_U.tr.z;
  const phaseAt = (f: number, whole: boolean): number => {
    writeFarPhase(CLOUD_U, f, whole);
    return CLOUD_U.tr.z;
  };
  const wrap = (x: number): number => x - Math.floor(x);
  const onStep = (a: number, b: number): boolean => near(Math.min(wrap(b - a - FAR_PHASE_STEP), 1 - wrap(b - a - FAR_PHASE_STEP)), 0, 1e-9);
  let held = true;
  let steps = true;
  let wholeSteps = true;
  for (let f = 0; f < 4096; f++) {
    const z = phaseAt(f, false);
    held = held && z >= 0 && z < 1 && (f & 15 ? z === phaseAt(f - 1, false) : true);
    steps = steps && onStep(z, phaseAt(f + 16, false));
    const w0 = phaseAt(f, true);
    wholeSteps = wholeSteps && w0 >= 0 && w0 < 1 && onStep(w0, phaseAt(f + 1, true));
  }
  ok(FAR_PHASE_STEP === (Math.sqrt(5) - 1) / 2 && held && steps && wholeSteps, "the far phase holds through a pixel's sixteen frames under the fill-in and moves on by 1/phi at each of its marches (every frame with the fill-in off), wrapped to one");
  // Every pixel's own marches: a pixel at place k (its Bayer value) is marched on the frames where the frame's share is k/16, and the
  // phase it is marched with moves on by 1/phi from one of its marches to the next, at every place, from the game's own Bayer order.
  {
    const pl = [0, 0, 0];
    let each = true;
    for (let k = 0; k < 16; k++) {
      const mine: number[] = [];
      for (let f = 0; f < 16 * 64; f++) {
        bayerPlaceInto(f, pl);
        if (pl[2] === k / 16) mine.push(phaseAt(f, false));
      }
      each = each && mine.length === 64;
      for (let i = 1; i < mine.length; i++) each = each && onStep(mine[i - 1], mine[i]);
    }
    ok(each, "at every place of the four by four, each of the pixel's marches takes the phase 1/phi on from its last");
  }
  // Any eight of a pixel's marches running (from any start, here the first 512) sample its far step's fraction with no gap wider than
  // 0.146 between them (R1's three gaps), where eight at random leave gaps near a third.
  let widest = 0;
  for (let s = 0; s < 512; s++) {
    const xs: number[] = [];
    for (let n = 0; n < 8; n++) xs.push(phaseAt((s + n) * 16 + 5, false));
    xs.sort((a, b) => a - b);
    for (let i = 0; i < 8; i++) widest = Math.max(widest, i < 7 ? xs[i + 1] - xs[i] : xs[0] + 1 - xs[7]);
  }
  ok(widest < 0.147, `eight marches running leave no gap in the step wider than ${widest.toFixed(3)}`);
  // Worked from the count, never a sum carried: asked out of order, 2^24 frames in (some three days at 60 a second) and back, the
  // phase is each frame's count's own fraction, whatever was asked before it.
  const far = phaseAt(16 * (1 << 20), false);
  const back = phaseAt(16 * 3 + 7, false);
  ok(far === wrap((1 << 20) * FAR_PHASE_STEP) && phaseAt(16 * (1 << 20) + 15, false) === far && back === wrap(3 * FAR_PHASE_STEP) && phaseAt(16 * (1 << 20), true) === wrap(16 * (1 << 20) * FAR_PHASE_STEP), `the phase is worked from the frame's count, not summed (2^20 marches in: ${far.toFixed(12)}, and back at the fourth: ${back.toFixed(12)})`);
  CLOUD_U.tr.z = was;
  // The pass writes it each frame from its own count after the count moves on, by the fill-in's one switch, beside the frame's place.
  ok(/this\.frameNo\+\+;/.test(march) && /bayerPlaceInto\(this\.frameNo, pl\);\n(?:[^\n]*\n){0,6}\s*writeFarPhase\(u, this\.frameNo, whole\);/.test(march) && /const whole = CLOUD_TUNE\.reuse < 0\.5;/.test(march) && (march.match(/writeFarPhase\(/g) ?? []).length === 2 && (march.replace(/\/\/[^\n]*\n|\/\*\*?[\s\S]*?\*\//g, '').match(/\.tr\.z = /g) ?? []).length === 1, "the pass writes the frame's far phase from its count beside the frame's place, by the fill-in's switch (`whole`), and nothing else writes the lane");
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
  // The four rays weighed by their bilinear weights times how near each one's own ray end is to this pixel's (the composite's rule), the
  // nearest whole where none is near; a marched pixel stands on its own ray (its fraction nought, its own ray end the pixel's: its gap
  // nought), so it still reads its own ray exactly.
  ok(/const stQ = qn\.mul\(4\)\.add\(R\.qs\.zw\)\.add\(0\.5\)\.div\(size\)/.test(resolveBody) && /const reQ = traceRayEndOf\(depth, stQ, ndcAt\(stQ\), m0\.p0, m0\.p1, m0\.t1, s\.reversed, `R\$\{i\}\$\{j\}`\)\.mul\(DIST_UNIT\);/.test(resolveBody), "each new ray's own ray end is worked where it was marched (its lattice point times four plus the frame's place), by the march's rule");
  ok(/const tolN = re\.mul\(R\.rd1\.w\)\.add\(2 \* DIST_UNIT\)/.test(resolveBody) && /const w = bw\.div\(float\(1\)\.add\(k\.mul\(k\)\.mul\(16\)\)\)/.test(resolveBody) && /C\.assign\(select\(near, C\.div\(max\(ws, 1e-9\)\), select\(behind, vec4\(0, 0, 0, 1\), bestC\)\)\);/.test(resolveBody), "each new ray weighed by its bilinear weight over 1 + 16 (its ray end's gap over the depth match's share)^2, the nearest whole where none is near");
  // The base's fix: where none is near and the nearest ray's cloud stands behind the pixel's own surface (a part of a solid thinner
  // than the lattice), the pixel takes an empty ray ending at its surface (the march's own empty ray), not the sky's cloud whole; the
  // composite's and the motion's taps the same where none matched.
  ok(/const behind = bestCB\.x\.greaterThan\(re\.add\(tolN\)\);/.test(resolveBody) && /CB\.assign\(select\(near, CB\.div\(max\(ws, 1e-9\)\), select\(behind, vec4\(re, re, 0, 0\), bestCB\)\)\);/.test(resolveBody), "a pixel with no ray of its own surface near takes an empty ray at its own ray end where the nearest ray's cloud stands behind it");
  const taps = resolve.slice(resolve.indexOf('export function traceTapsOf('), resolve.indexOf('// ---------------------------------------------------------------- the resolve'));
  ok(/const behind = bestD\.x\.greaterThan\(distK\.add\(tol\)\);/.test(taps) && /const tr = select\(matched, acc\.div\(max\(wsum, 1e-6\)\), select\(behind, vec4\(0, 0, 0, 1\), bestL\)\)/.test(taps) && /const dd = select\(matched, accD\.div\(max\(wsum, 1e-6\)\), select\(behind, vec3\(distK, 0, 0\), bestD\)\)/.test(taps), "the composite's taps where none matched: an empty ray at the pixel where the nearest texel's cloud stands behind it (no sky cloud on a solid's fringe)");
  ok(/vec4\(hazeD\.mul\(DIST_UNIT\), select\(quarter, pointD, endD\)\.mul\(DIST_UNIT\), vel\.x, vel\.y\)/.test(graph) && /const vel = select\(some, vSum\.div\(max\(wSum, 1e-9\)\), vec2\(0\)\);/.test(graph) && /const pointD = float\(historyPointOf\(JUMP_NODE, pastD, pastW, wSum, endD, nearCut\)\)/.test(graph) && historyPointOf(JUMP_NUM, 0, 0, 0, 7.5, 0) === 7.5 && historyPointOf(JUMP_NUM, 0, 0, 0, 7.5, 45.5) === 7.5, "that empty ray is the march's own for a ray that met no cloud: its distances its end, no drift");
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
  // (Re-pinned with the far history: a marched pixel's share is `farFreshOf`'s, his `wFresh` nearer than the join.)
  ok(/const wFresh = freshShareOf\(o, sw, R\.rd0\.x\);/.test(resolveBody) && /const wStale = staleShareOf\(o, R\.rd2\.x, sw, R\.rd0\.y, R\.rd0\.z, R\.rd0\.w\);/.test(resolveBody) && /const w = float\(nearFogShareOf\(o, select\(held, select\(fresh, wFar, wStale\), float\(1\)\), nearFog, R\.rf\.z\)\)/.test(resolveBody) && /const sw = float\(windShareOf\(o, length\(CB\.zw\)\.mul\(R\.rd2\.z\), R\.rd2\.y\)\)/.test(resolveBody), "the card's weights are those rules, the wind its own pixel's drift times the scale, the turn the frame's");
  ok(/const light = max\(mix\(Hn, C, w\), vec4\(0\)\);/.test(resolveBody), 'the resolved light is mix(history, new, weight), never under nought');
  // The far history: past the join a marched pixel takes at most `freshFar` of its new ray (the far fraction moves on each march, so
  // the far clouds are a blend of marches); nearer, his share as it was.
  ok(T.freshFar === 0.25 && TUNE_MOD.CLOUD_TUNE_RANGE.freshFar[0] > 0 && TUNE_MOD.CLOUD_TUNE_RANGE.freshFar[1] === 1, "the far share starts at a quarter, its range up to 1 (a far pixel's share as a near one's)");
  const ff = (fresh: number, d: number): number => farFreshOf(SHAPE_NUM, fresh, 0.25, d, 12);
  ok(ff(1, 3) === 1 && ff(1, 6) === 1 && ff(1, 12) === 0.25 && ff(1, 50) === 0.25 && ff(0.75, 80) === 0.25 && ff(0.2, 50) === 0.2 && ff(1, 9) > 0.25 && ff(1, 9) < 1 && near(ff(1, 9), 1 - 0.75 * 0.5, 1e-12), 'his share nearer than half the join, the lesser of it and `freshFar` from the join on, eased between');
  {
    // At 1 a far pixel's share is a near one's: every marched pixel's share his, near and far (the far steps' sample still moves on).
    let same = true;
    for (const s of [0, 0.3, 1]) for (const d of [1, 6, 9, 12, 50, 120]) same = same && farFreshOf(SHAPE_NUM, freshShareOf(SHAPE_NUM, s, T.freshWind), 1, d, 12) === freshShareOf(SHAPE_NUM, s, T.freshWind);
    ok(same, 'at 1 the far share is his own share everywhere, to the bit (the weights as they stood without this dial)');
    // ...and so in the card's arithmetic too, where a `mix` of two equal shares is not always exact: float32 at every operation and
    // WGSL's `mix` as its definition writes it, e1 (1 - e3) + e2 e3 (a `mix` of `fresh` and `min(fresh, 1)` moved many of these by a
    // unit in the last place inside the ease). The rule is `fresh` less the gap times the ease, so the gap nought leaves `fresh` itself.
    const f = Math.fround;
    const F32: ShapeOps<number> = {
      k: (v) => f(v),
      add: (a, b) => f(a + b),
      sub: (a, b) => f(a - b),
      mul: (a, b) => f(a * b),
      div: (a, b) => f(a / b),
      min: (a, b) => (a < b ? a : b),
      max: (a, b) => (a > b ? a : b),
      pow: (a, b) => f(Math.pow(a, b)),
      clamp01: (a) => (a < 0 ? 0 : a > 1 ? 1 : a),
      smoothstep: (e0, e1, x) => {
        const t0 = f(f(x - e0) / f(e1 - e0));
        const t = t0 < 0 ? 0 : t0 > 1 ? 1 : t0;
        return f(f(t * t) * f(3 - f(2 * t)));
      },
      mix: (a, b, t) => f(f(a * f(1 - t)) + f(b * t)),
    };
    let apart = 0;
    let cases = 0;
    for (let i = 0; i <= 200; i++) {
      const fresh = freshShareOf(F32, f(i / 200), f(T.freshWind));
      for (let j = 0; j <= 240; j++, cases++) if (farFreshOf(F32, fresh, f(1), f(5 + j / 30), f(12)) !== fresh) apart++;
    }
    ok(apart === 0, `at 1 the far share is his own share to the bit in the card's arithmetic too (${apart} of ${cases} apart, float32 and WGSL's mix)`);
  }
  ok(u.rf.x === 0.25 && /const wFar = farFreshOf\(o, wFresh, R\.rf\.x, CB\.y, R\.rf\.y\);/.test(resolveBody) && /R\.rf\.y = TT2\.evenReach \* sc \* DIST_UNIT;/.test(march) && /rf: g\(u\.rf\)/.test(resolve), "the card's far share: `freshFar` from the dials (`rf.x`), the join the even reach times the scale in kilometres (`rf.y`, the frame's), against the new value's reprojection point");
  // How many of a pixel's marches its history needs to settle at rest in calm air, by the game's own weights: a far pixel whose cloud
  // changed takes `farFreshOf`'s share on its marched frame and leans `staleShareOf`'s toward this frame's rays on the fifteen others.
  {
    const calm = windShareOf(SHAPE_NUM, 0, T.windFull);
    const wF = farFreshOf(SHAPE_NUM, freshShareOf(SHAPE_NUM, calm, T.freshWind), T.freshFar, 50, 12);
    const wS = staleShareOf(SHAPE_NUM, 0, calm, T.staleCalm, T.staleWind, T.staleMost);
    let left = 1;
    const by: number[] = [];
    for (let n = 1; n <= 12; n++) {
      left *= 1 - wF;
      for (let k = 0; k < 15; k++) left *= 1 - wS;
      by.push(left);
    }
    const tenth = by.findIndex((x) => x < 0.1) + 1;
    const hundredth = by.findIndex((x) => x < 0.01) + 1;
    ok(wF === 0.25 && near(by[0], 0.75 * (63 / 64) ** 15, 1e-4) && tenth === 5 && hundredth === 9, `at rest a far pixel keeps ${by[0].toFixed(3)} of its history a march: a change within a tenth after ${tenth} of its marches (${tenth * 16} frames) and a hundredth after ${hundredth}`);
  }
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
  // Our ray-end test (its tolerance the pixel's own ray end's share, `surfaceMatch`, plus metres, `surfaceMatchM`, and the camera's move)
  // and its same-surface rule: the history is used only where it was marched against the surface this pixel's ray meets now, so no ghost
  // stands over his character or a hull and no hole is left where one stood.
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
  ok(/If\(ok\.lessThan\(0\.5\)\.and\(onPic\)\.and\(world\.front\), \(\) => \{/.test(resolveBody) && /const dev = endDev\(dq\.y\);/.test(resolveBody) && /If\(bestDev\.lessThan\(endTol\), \(\) => \{\n\s*const at = ivec2\(bestQ\);\n\s*H\.assign\(vec4\(hl\.load\(at\)\)\);\n\s*HD\.assign\(vec4\(hd\.load\(at\)\)\);\n\s*ok\.assign\(1\);/.test(resolveBody), "the same-surface rule: where it fails, the nearest of the history texels round its place whose ray ended at this surface, taken whole");
  // The base's fix: the three by three round the texel the place stands in (at rest the place sits on a texel's middle, where the
  // bilinear two by two missed a matching texel above or to the left), its own first, then its sides, then its corners.
  const order = RESOLVE_MOD.SAME_SURFACE_ORDER;
  const offs = new Set(order.map(([i, j]) => `${i},${j}`));
  ok(order.length === 9 && offs.size === 9 && order.every(([i, j]) => Math.abs(i) <= 1 && Math.abs(j) <= 1) && order[0][0] === 0 && order[0][1] === 0 && order.slice(1, 5).every(([i, j]) => Math.abs(i) + Math.abs(j) === 1), 'the same-surface rule looks at the nine texels round the place, its own first, its sides before its corners');
  ok(/const hb = floor\(huv\.mul\(size\)\)\.toVar\('swgCloudRSb'\);/.test(resolveBody) && /for \(const \[i, j\] of SAME_SURFACE_ORDER\) \{/.test(resolveBody) && (resolveBody.match(/hd\.load\(ivec2\(qh\)\)/g) ?? []).length === 1, "the card walks those nine round the texel the place stands in (one load each, only where the history is refused)");
  // (The cockpit's lines in flight, 15 December: where no cloud stands in front of its surface, by its surface's own motion instead;
  // `cloudReuse.test.ts` runs that rule.)
  ok(/const held = onPic\.and\(world\.front\)\.and\(ok\.greaterThan\(0\.5\)\)\.and\(R\.ru\.z\.lessThan\(0\.5\)\);/.test(resolveBody) && /const world = historyUvOf\(dir, CB\.y\.div\(DIST_UNIT\), CB\.zw, R\);/.test(resolveBody), "ours: the history of each pixel with cloud in front of its surface, or at the reach, found from its own distance (his point, the march's y) and drift and the camera's move; a reset, off the picture, behind the camera or another surface takes the new value whole");
  const u1 = newReuseUniforms();
  writeReuseDials(u1);
  ok(CLOUD_TUNE.surfaceMatch === 0.12 && CLOUD_TUNE.surfaceMatchM === 4 && u1.rd1.x === 0.12 && u1.rd1.y === 4 * 0.001 && u1.rd1.w === CLOUD_TUNE.depthMatch, "the test's starts are C3's (0.12 of the ray end, 4 m), handed to the card in kilometres beside the depth match");
  ok(/const meanK = select\(held, mix\(HD\.x, CB\.x, w\), CB\.x\);/.test(resolveBody) && /return RESOLVE_OUT\(light, vec4\(meanK, re, CB\.z, CB\.w\)\);/.test(resolveBody), "the history carries the haze's distance (x) for the composite and the motion, its own ray end in y");
  // (The far step's share, shortest and longest, `grow`, `nearStep` and `farStep`, are the far part's.)
  const gone = ['nearReach', 'clearGrow', 'jitterHoldFrom', 'heldSmooth', 'heldBlur', 'heldStale', 'heldStill', 'history', 'clampWiden', 'motionFrom', 'motionTo', 'motionKeep', 'distChange', 'lensStep', 'lensGrow', 'edgeSearch', 'glowStep', 'glowDeg', 'historyNear', 'historyNearTo', 'historyFar', 'historyStale', 'historySharp', 'sharpRing', 'sharpMove', 'clampMove', 'sameSurface', 'youngMost', 'growMost', 'growOverTops', 'cloudStepK', 'cloudStepMin', 'cloudStepEmpty', 'cloudStepTau', 'cloudStepDepth', 'cloudApproachMost', 'clearMost'];
  const left = gone.filter((k) => k in CLOUD_TUNE || k in CLOUD_TUNE_RANGE);
  ok(left.length === 0, `the replaced parts' dials are gone with them (${gone.length}${left.length ? `; left: ${left.join(', ')}` : ''})`);
  const fresh = ['evenReach', 'startShare', 'fadeElev', 'fadeBase', 'freshWind', 'staleCalm', 'staleWind', 'staleMost', 'turnShare', 'turnFull', 'windFull', 'surfaceMatch', 'surfaceMatchM'];
  ok(fresh.every((k) => k in CLOUD_TUNE && k in CLOUD_TUNE_RANGE), "his numbers are dials, each with its range");
  ok(!('stepAt' in TUNE_MOD) && !('cloudStepOf' in TUNE_MOD) && !('clearStrideOf' in TUNE_MOD) && !('motionShareOf' in RESOLVE_MOD) && !('subPixelOf' in RESOLVE_MOD) && !('TILE_ORDER' in RESOLVE_MOD) && !('bsplineCellsOf' in RESOLVE_MOD), "the replaced rules are gone: the steps' growth, the stride, the motion weight, the two by two's order, the held blur");
}

// ------------------------------------------------------------------------------------------------ 6 and 7. the far blur off; his fade
{
  ok(!/bspline|heldSmooth|heldBlur|T12|swgCloudCHeld/i.test(comp.replace(/\/\/.*$/gm, '')), 'the held smoothing past 250 m is off: the composite reads no B-spline');
  ok(/traceTapsOf\(/.test(comp), "the composite's depth-matched taps stay");
  // His fade stays a dial, started at 64, since the far steps march the clouds past 12 km it stood in for: a cloud 5 km off keeps all of
  // its opacity, one 12 km off 1 - 2e-6, one 40 km off 0.9995, none less than 0.995 (the checks below hold his 8's rule).
  {
    const k = CLOUD_TUNE.fadeElev;
    const at64 = (d: number): number => horizonFadeOf(SHAPE_NUM, fadeSineOf(SHAPE_NUM, CLOUD_TUNE.fadeBase, d), k);
    ok(k === 64 && CLOUD_TUNE_RANGE.fadeElev[1] >= 64 && at64(5000) > 1 - 1e-9 && at64(12_000) > 1 - 1e-5 && near(at64(40_000), 0.9995, 2e-4) && at64(1e9) > 0.995, `his fade's k starts at 64: ${at64(5000).toFixed(9)} at 5 km, ${at64(12_000).toFixed(7)} at 12, ${at64(40_000).toFixed(5)} at 40, ${at64(1e9).toFixed(4)} at the farthest`);
  }
  const fade = (s: number): number => horizonFadeOf(SHAPE_NUM, s, 8);
  let formula = true;
  for (let s = -1; s <= 1; s += 1 / 64) {
    const c = Math.min(Math.max(s + 0.1, 0), 1);
    formula = formula && near(fade(s), (1 - Math.exp(-8 * c)) ** 3, 1e-12);
  }
  ok(formula && fade(-0.1) === 0 && fade(-0.5) === 0 && near(fade(0), (1 - Math.exp(-0.8)) ** 3, 1e-12), `the fade is (1 - exp(-8 clamp(sin e + 0.1)))^3: nought 5.7 degrees under the horizon, ${fade(0).toFixed(3)} at it, ${fade(0.2).toFixed(3)} at sin e 0.2, ${fade(1).toFixed(4)} overhead`);
  // After the round's check: the sine his fade reads is worked from the cloud's distance (his camera stood on the ground under a shell
  // 1,500 m up, where the ray's elevation told how far off its cloud was); read as the elevation it took every deck under the eye whole.
  ok(CLOUD_TUNE.fadeBase === 1500, "the height his fade was made for: 1,500 m, his shell's base");
  let his = true;
  for (let deg = 0.5; deg <= 90; deg += 0.5) {
    const s = Math.sin((deg * Math.PI) / 180);
    his = his && near(horizonFadeOf(SHAPE_NUM, fadeSineOf(SHAPE_NUM, 1500, 1500 / s), 8), fade(s), 1e-9);
  }
  const at = (d: number): number => horizonFadeOf(SHAPE_NUM, fadeSineOf(SHAPE_NUM, 1500, d), 8);
  ok(his, 'from the ground under a flat deck 1,500 m up, the distance gives his fade by elevation to the number at every half degree');
  const whole = (1 - Math.exp(-8)) ** 3;
  ok(near(at(0), whole, 1e-12) && near(at(500), whole, 1e-12) && near(at(1500), whole, 1e-12) && near(at(3000), fade(0.5), 1e-12) && near(at(12_000), fade(0.125), 1e-12) && at(1e9) > 0.16, `a cloud is faded by how far off it is, never taken whole by where it lies: ${at(500).toFixed(3)} at 500 m (a deck under a ship), ${at(3000).toFixed(3)} at 3 km, ${at(5000).toFixed(3)} at 5, ${at(12_000).toFixed(3)} at 12, ${at(1e9).toFixed(3)} at the farthest`);
  ok(/const sinE = float\(fadeSineOf\(SHAPE_NODE, T2\.x, meanD\)\);/.test(comp) && /const fade = float\(horizonFadeOf\(SHAPE_NODE, sinE, T2\.w\)\)/.test(comp) && /const tr = vec4\(taps\.tr\.rgb\.mul\(fade\), float\(1\)\.sub\(float\(1\)\.sub\(clamp\(taps\.tr\.w, 0, 1\)\)\.mul\(fade\)\)\)/.test(comp), "the composite fades the cloud's light and what it covers by the cloud's distance, the haze's");
  ok(comp.indexOf('const meanD = ') > 0 && comp.indexOf('const meanD = ') < comp.indexOf('const sinE = '), "the distance it reads is the pixel's own, the haze's, read first");
  ok(comp.indexOf('const fade = ') > 0 && comp.indexOf('const fade = ') < comp.indexOf('airTerms('), 'before the haze');
  ok(/u\.t2\.w = T\.fadeElev;/.test(march) && /u\.t2\.x = sc \* T\.fadeBase;/.test(march), "the writer hands the card the fade's k and its height, times the clouds' scale");
  ok(!/u\.t2\.x/.test(march.replace(/u\.t2\.x = sc \* T\.fadeBase;/, '')), 'nothing else writes the lane');
}

// ------------------------------------------------------------------------------------------------ what of round 1's floor still holds
{
  ok(!/\bsfOn\b|\bsfLeft\b|\bsfIn\b|\bsfMore\b|\bsfDs\b|\bclMiss\b|\bclMarg\b|clApp|clEase|straddl|growSearch|T10\b/.test(code), 'the surface walk, the approach and the straddle stay gone');
  // (The empty-air jump: its walk and its test are written into the twins with the jump alone, `cloudJump.test.ts`; the programs without
  // it build none of it.)
  ok(!/stormGateAt|R\.gate|ungated|MARCH_BEFORE|MARCH_CEILING|LIGHT_PROBES/.test(bare('sky/clouds/cloudMarch.ts')), 'the storm light gate and the debugging builds stay gone');
  ok(!('holdFrom' in PROFILE_LOOK), "the walked jitter's distance stays gone");
  ok(/const march = \(calm \? \(baking \? this\.bakeCalmG! : this\.calmG!\) : baking \? this\.bakeG! : this\.marchG\)\.mesh;/.test(march) && !/marchOff|bakeOff|calmOff|bakeCalmOff/.test(march), 'four programs drawn: the live light and the bake, each with its calm twin');
  const compileBoth = march.slice(march.indexOf('private compileBoth('), march.indexOf('private compileBoth(') + 600);
  ok(/for \(const into of \[this\.quarter, this\.whole\]\)/.test(compileBoth), 'each compiled against its two targets: eight compiles');
  // (The skip, at the most steps, his 256, always on, on foot and in flight: no way and no menu of ways.)
  ok(!('MARCH_WAYS' in TUNE_MOD) && !('WAY_SKIP' in TUNE_MOD) && !('WAY_RAISED' in TUNE_MOD) && !('jumpGathers' in TUNE_MOD) && !('footWay' in CLOUD_TUNE) && CLOUD_TUNE.raisedSteps === 256, 'the march at the most steps, his 256, the skip always on: no way to choose');
  const said = tuneMarch({ footWay: 2 });
  const back = tuneMarch({ flightWay: 1 });
  ok(said.length === 1 && back.length === 1 && /is not a march dial/.test(said[0]) && /is not a march dial/.test(back[0]), 'a way asked on foot or in flight is refused in words (no such dial)');
  // (Everything flight mode moved is gone: flying is drawn as on foot.)
  const FLIGHT_ONLY = ['flightTrace', 'flightHistory', 'flightNear', 'flightClimb', 'flightHold', 'cloudStepFlight', 'clearMostFlight', 'flightWay'];
  ok(FLIGHT_ONLY.every((k) => !(k in CLOUD_TUNE) && !(k in CLOUD_TUNE_RANGE)) && !('inFlight' in DYN_TUNE) && !CLOUD_TIER_KEYS.some((k) => (k as string) === 'flightTrace'), 'flying is drawn as on foot: no flight-only setting (the brief\'s part 8)');
  ok(!('CLOUD_FLIGHT' in TUNE_MOD) && !('flightStep' in RESOLVE_MOD) && !('flightFrames' in CLOUD_REUSE_STATS), 'no flight word from the app, no flight rule, no flight counts');
  const res = resolve.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  ok(/const react = cover\.mul\(R\.rd1\.z\)\.mul\(float\(1\)\.sub\(R\.ru\.x\)\);/.test(res) && CLOUD_TUNE.reactive === 0.05, "the reactive mark stays (the fill-in off's)");
}

console.log(`cloud2016: ${checks} checks passed`);
