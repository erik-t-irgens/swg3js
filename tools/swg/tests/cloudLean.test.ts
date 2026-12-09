// The lean clouds experiment, round 1 (this branch only): the march's step loop as critique 8.1's floor builds it. Node builds no WGSL, so
// what only the card runs is pinned as the march's own text, and the programs a pass builds and draws are read from the pass's own code:
// the fine walk's core present (its entry test and search, its fine step and the thin cloud's lengthening, its depth end, its empties,
// its allowance); one full density call a step and the walk's search's, no other; the state the loop carries, fifteen; one held jitter a
// pixel; the patches out of the loop gone with their dials, and the jump's map half and the storm light gate's page after them; four
// programs, eight compiles; the way on the raised budget. (Its `lean/1b`: flight mode out, flying drawn as on foot, and no flight-only
// setting left.)
//
// Run: node tools/swg/tests/cloudLean.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLOUD_TIER_KEYS, CLOUD_TUNE, CLOUD_TUNE_RANGE, MARCH_WAYS, WAY_RAISED, WAY_SKIP, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import * as TUNE_MOD from '../../../src/sky/clouds/cloudTune.ts';
import * as RESOLVE_MOD from '../../../src/sky/clouds/cloudResolve.ts';
import { CLOUD_REUSE_STATS } from '../../../src/sky/clouds/cloudResolve.ts';
import { DYN_TUNE } from '../../../src/sky/clouds/cloudDyn.ts';
import { PROFILE_LOOK } from '../../../src/sky/clouds/cloudProfile.ts';

const here = dirname(fileURLToPath(import.meta.url));
const src = (p: string): string => readFileSync(join(here, '../../../src', p), 'utf8').replace(/\r\n/g, '\n');

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const march = src('sky/clouds/cloudMarch.ts');
const graphAt = march.indexOf('export function marchGraph(');
const graphEnd = march.indexOf('\n}\n', graphAt);
const graph = march.slice(graphAt, graphEnd);
const loopAt = graph.indexOf("name: 'cs' }");
const beforeLoop = graph.slice(graph.indexOf('    const stored = storedOf()'), loopAt);
const code = graph.replace(/\/\/.*$/gm, '');
const loop = graph.slice(loopAt, graph.indexOf('    const endD = min(maxT, T1.y);'));
ok(graphAt > 0 && loopAt > 0 && loop.length > 1000 && beforeLoop.length > 100, 'the march graph and its step loop are found');

// ------------------------------------------------------------------------------------------------ the fine walk's core
ok(/const clEnter = T12\.z\.greaterThan\(0\)\.and\(clOn\.lessThan\(0\.5\)\)\.and\(sfWas\.greaterThan\(0\.5\)\)\.and\(sig\.greaterThan\(1e-7\)\)\.and\(clBase\.lessThan\(ds0\)\)\.and\(float\(spent\)\.lessThan\(T16\.x\)\);/.test(loop), "the walk's entry test: on, armed after an empty sample, cloud met, a fine step shorter than the step, within its allowance (its reach, every distance since `lean/1b`, out after it)");
ok(/const halvings = int\(min\(max\(T7\.z, ceil\(log2\(max\(cb\.sub\(ca\)\.div\(clBase\), 1\)\)\)\), EDGE_SEARCH_MOST\)\.add\(0\.5\)\);\n\s*Loop\(\{ start: int\(0\), end: halvings, type: 'int', condition: '<', name: 'ck' \}/.test(loop), "its search: `edgeSearch` halvings at least, as many as bracket the edge within a fine step, never past six");
ok(/export const EDGE_SEARCH_MOST = 6;/.test(march), 'the search halves at most six times');
ok(/const clDs = select\(clThin, min\(clBase\.mul\(max\(T13\.y\.div\(max\(clSig\.mul\(clBase\), 1e-6\)\), 1\)\), base\), clBase\)/.test(loop), "the fine step, lengthened toward the distance step where the last fine sample was thin (`cloudStepTau`)");
ok(/If\(clIn\.greaterThanEqual\(T14\.z\)\.or\(float\(spent\)\.greaterThanEqual\(T16\.x\)\), \(\) => \{\n\s*clOn\.assign\(0\);/.test(loop), "the depth end (`cloudStepDepth`) and the allowance end the walk in cloud");
ok(/If\(clEmpty\.greaterThanEqual\(T13\.x\)\.or\(float\(spent\)\.greaterThanEqual\(T16\.x\)\), \(\) => \{\n\s*clOn\.assign\(0\);\n\s*sfWas\.assign\(1\);/.test(loop), "`cloudStepEmpty` empties in a row past the edge, or the allowance, give the ray back to the distance step, armed");
ok(/If\(tm\.greaterThanEqual\(clFrom\), \(\) => \{\n\s*clEmpty\.addAssign\(1\);/.test(loop) && !/const near\b|If\(near\b/.test(loop), "an empty sample past the edge counts, with no reset near a cut (the approach's, out)");
ok(/const fStep = select\(clOn\.greaterThan\(0\.5\), min\(ds, clBase\), ds\);/.test(loop), "the density's read floor in the walk is its fine step before the thin lengthening");
ok(/cs\.greaterThanEqual\(steps\.add\(spent\)\)/.test(loop), "one spent counter, added to the ray's budget");
ok(/sfLast\.assign\(next\);\n\s*sfWas\.assign\(1\);\n[\s\S]{0,200}clOn\.assign\(0\);/.test(loop), "a band's entry arms the walk at its edge and ends a walk under way");
ok(/grow\.assign\(select\(inFine, float\(1\), min\(grow\.mul\(select\(fract\(d\.w\)\.lessThan\(1e-3\), T2\.x, float\(1\)\)\), T2\.w\)\)\);/.test(loop), "the stride grows over clear map (and a heap's top) to `growMost`, held at one in the walk");

// ------------------------------------------------------------------------------------------------ the density's calls
const densCalls = loop.match(/\bdens\(/g) ?? [];
ok(densCalls.length === 2, `one full density call a step and the walk's search's, no other (${densCalls.length})`);
ok(/const d = vec4\(dens\(p, y, max\(tm\.mul\(T14\.x\), fStep\.mul\(PL5\.y\)\)\)\)/.test(loop) && /If\(vec4\(dens\(cp, cy, cm\.mul\(T14\.x\)\)\)\.x\.greaterThan\(1e-7\)/.test(loop), "the step's call and the search's");

// ------------------------------------------------------------------------------------------------ the state the loop carries
const declared = [...beforeLoop.matchAll(/const (\w+) = [^;]*?\.toVar\('swgCloud\w+'\);/g)].map((m) => m[1]);
const carried = declared.filter((v) => new RegExp(`\\b${v}\\.(assign|addAssign)\\(`).test(loop));
// (The trunk's loop carries 23 by this same count, dbe428c's and the re-read's alike, where the critique's section 4 said 24: the jump's
// dry count and its last, `dryN` and `dryPrev`, stand outside the block counted here.)
ok(carried.length === 15, `the loop carries fifteen values (the trunk's 23 by this count, less the surface walk's five, the approach's two and its own counter): ${carried.join(', ')}`);
ok(['t', 'T', 'L', 'dSum', 'wSum', 'vSum', 'grow', 'sfWas', 'sfLast', 'spent', 'clOn', 'clFrom', 'clEmpty', 'clSig', 'clIn'].every((v) => carried.includes(v)), 'the ray, its light and its sums, the growth, the arming, the counter and the walk');

// ------------------------------------------------------------------------------------------------ the jitter
ok(/const jit = select\(jitOn, bln, float\(0\.5\)\)\.toVar\('swgCloudJit'\);/.test(graph) && /const tm = t\.add\(ds\.mul\(jit\)\)\.toVar\('swgCloudTm'\);/.test(loop), "one held jitter a pixel, the blue noise's, each step's sample within its own stretch");
ok(!/interleavedGradientNoise|pcg3Node|jitH|jitHeld|jitIn|holdAt|TR\.z/.test(code), 'the walked, interleaved and hashed jitters and the start share are gone');

// ------------------------------------------------------------------------------------------------ the patches out
ok(!/\bsfOn\b|\bsfLeft\b|\bsfIn\b|\bsfMore\b|\bsfDs\b/.test(code), 'the surface walk is gone');
ok(!/\bclMiss\b|\bclMarg\b|clApp|clEase/.test(code), 'the approach is gone');
ok(!/straddl|growSearch|T10\b/.test(code), 'the straddle and its search on grown steps are gone');
ok(!/jumpWalkFn|jumpAt|swgCloudJumpWalk|JUMP_EVERY/.test(march.replace(/\/\/.*$/gm, '')), 'the empty-air jump is gone from the march');
ok(!/stormGateAt|R\.gate|ungated/.test(march.replace(/\/\/.*$/gm, '').replace(/\/\*\*[\s\S]*?\*\//g, '')), 'the storm light gate is gone from the march');
// (The fixes after the round's check: the jump's map half and the gate's page went after the march's reads of them.)
const bare = (p: string): string => src(p).replace(/\/\/.*$/gm, '').replace(/\/\*\*[\s\S]*?\*\//g, '');
const mapGpu = bare('sky/clouds/cloudMapGpu.ts');
ok(!/jumpAcc|jumpBound|jumpV\b|withStormJ|bothJ|gather\(|workgroupArray|atomicM|JUMP_|ringOff/.test(mapGpu) && /markCloudComputes\(\[this\.nearNode, this\.farNode, this\.nearPartNode, this\.farPartNode, this\.stormNode, this\.stormPartNode\], 'map'\);/.test(mapGpu), "the map builds nothing of the empty-air jump: six computes, the rings' and the slice's, warmed and dispatched");
const jumpMod = bare('sky/clouds/cloudJump.ts');
ok(/export interface JumpOps<N>/.test(jumpMod) && /export const JUMP_NUM/.test(jumpMod) && !/export (function|const JUMP_(?!NUM))/.test(jumpMod), "the jump's module keeps its operations' form alone (the light bake's parts are written over it)");
ok(!/STORM_GATE|TEXEL_GATE|GATE_WAS|\blane\.assign|swgStormLane|stormGate/.test(mapGpu + bare('sky/clouds/cloudStormSlice.ts') + bare('sky/clouds/cloudRun.ts') + march.replace(/\/\/.*$/gm, '')) && /export const STORM_SLICE_PAGES = 3 \* CLOUD_LAYER_MAX;/.test(src('sky/clouds/cloudStormSlice.ts')), "the storm light gate's page, its loop in the slice's compute and twin, its reach and its console are gone: three pages a layer");
ok(!/MARCH_BEFORE|MARCH_CEILING|LIGHT_PROBES|v\.ceiling|v\.probe|v\.arrays/.test(march.replace(/\/\/.*$/gm, '').replace(/\/\*\*[\s\S]*?\*\//g, '')), "debugging's builds of today's code are gone: `before`, the ceiling, the light probes, the six arrays");
const gone = ['jitterHashFrom', 'surfaceSteps', 'surfaceStep', 'surfaceReach', 'surfaceDepth', 'surfaceFlight', 'surfaceSeen', 'surfaceFrom', 'blueNoise', 'jitterStart', 'searchReach', 'searchFlight', 'straddle', 'straddleDepth', 'growSearch', 'cloudNear', 'cloudApproach', 'cloudApproachEase', 'cloudNearFrom'];
ok(gone.every((k) => !(k in CLOUD_TUNE) && !(k in CLOUD_TUNE_RANGE)), "the patches' dials are gone with them");
ok(!('holdFrom' in PROFILE_LOOK), "the walked jitter's distance (`holdFrom`) is gone");
ok(['edgeSearch', 'cloudStepK', 'cloudStepMin', 'cloudStepEmpty', 'cloudStepTau', 'cloudStepDepth', 'cloudApproachMost', 'clearMost', 'clearGrow', 'growMost', 'growOverTops'].every((k) => k in CLOUD_TUNE), "the floor's dials stay");

// ------------------------------------------------------------------------------------------------ the programs
ok(/const march = \(calm \? \(baking \? this\.bakeCalmG! : this\.calmG!\) : baking \? this\.bakeG! : this\.marchG\)\.mesh;/.test(march), 'four programs drawn: the live light and the bake, each with its calm twin');
ok(!/marchOff|bakeOff|calmOff|bakeCalmOff/.test(march), "no second program of each (the jump's twin)");
const compileBoth = march.slice(march.indexOf('private compileBoth('), march.indexOf('private compileBoth(') + 600);
ok(/for \(const into of \[this\.quarter, this\.whole\]\)/.test(compileBoth), 'each program compiled against its two targets: eight compiles');

// ------------------------------------------------------------------------------------------------ the ways
ok(MARCH_WAYS.length === 3 && WAY_SKIP === 1 && WAY_RAISED === 2 && CLOUD_TUNE.footWay === WAY_RAISED, 'the march starts on the raised budget');
const said = tuneMarch({ footWay: 1 });
ok(said.length === 1 && /the skip is out/.test(said[0]) && CLOUD_TUNE.footWay === WAY_RAISED, 'the skip is refused in words');

// ------------------------------------------------------------------------------------------------ lean/1b: flying draws as on foot
{
  const FLIGHT_ONLY = ['flightTrace', 'flightHistory', 'flightNear', 'flightClimb', 'flightHold', 'cloudStepFlight', 'clearMostFlight', 'flightWay'];
  const left = FLIGHT_ONLY.filter((k) => k in CLOUD_TUNE || k in CLOUD_TUNE_RANGE);
  ok(left.length === 0 && !('inFlight' in DYN_TUNE) && !CLOUD_TIER_KEYS.some((k) => (k as string) === 'flightTrace'), `no flight-only setting is left: none of the march's eight, nor the give-way's in flight, nor the tiers' trace in flight${left.length ? ` (${left.join(', ')})` : ''}`);
  ok(!('CLOUD_FLIGHT' in TUNE_MOD) && !('flightStep' in RESOLVE_MOD) && !('flightStepKept' in RESOLVE_MOD) && !('newFlightState' in RESOLVE_MOD) && !('flightFrames' in CLOUD_REUSE_STATS), 'no flight word from the app, no flight rule, no flight counts');
  const frameCode = march.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  ok(/const whole = CLOUD_TUNE\.reuse < 0\.5;/.test(frameCode) && /if \(this\.whole\.width !== hw \|\| this\.whole\.height !== hh\) this\.whole\.setSize\(hw, hh\);/.test(frameCode) && !/wsize|traceSizeAt|CLOUD_FINE_ALL|clReach|t15/.test(frameCode) && (frameCode.match(/t12\.y = sc \* T\.clearMost;|u\.t12\.y = /g) ?? []).length === 1 && /if \(whole\) \{/.test(frameCode), 'the frame marches the whole trace only with the fill-in off, at the trace\'s own size (the history\'s), the fine walk everywhere with no reach to test, and one stride written once a frame');
  const res = src('sky/clouds/cloudResolve.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  ok(!/const quarter = |select\(quarter|quarter\.not\(\)|quarter\.and\(|rd2\.x/.test(res) && /const q = floor\(p\.mul\(0\.5\)\)\.toVar\('swgCloudRQ'\);/.test(res), "the resolve reads the quarter alone: no flight branch, no flight history's lane");
  ok(/const react = cover\.mul\(R\.rd1\.z\)\.mul\(float\(1\)\.sub\(R\.ru\.x\)\);/.test(res) && CLOUD_TUNE.reactive === 0.05, "the reactive mark stays: it is the fill-in off's too, not flight's alone");
}

console.log(`cloudLean: ${checks} checks passed`);
