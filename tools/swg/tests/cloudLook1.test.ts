// The clouds' look wave, round 1 (the GPU port's pass 3): light and sampling, and the map's two cheap shape lines.
//   1. the angle terms once a ray: each body's octaves' phases worked from the ray's cosine and each sample's falls from its
//      depth give the octaves exactly, the rim lobe at nought; the rim lobe added on top sharpens the forward peak;
//   2. light by depth: dark rims with the light behind, the inner glow with it ahead, by the depth toward the light; the sky's
//      light under the cloud above;
//   3. dusk from below: the sun lights a cloud over its own height's horizon, and the clouds' light way stays the sun's while it
//      does though the land's has turned to the moon;
//   4. the map: the turrets move the tops alone (now on the heaps' lattice), and the cover gathers in groups with holes, its
//      mean held (pass 3, W2b part B replaced the domes and the clusters with the layout's cascade: `cloudLayout.test.ts`);
//   5. the march's text: the plain heights (the cheap pass, the detail's fade and the curved decks gone), the sky's light and the
//      rims.
//
// Run: node tools/swg/tests/cloudLook1.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLOUD_LAYER_MAX, CLOUD_STACK_FLOATS, CLOUD_TYPE_FLOATS, cleanLayer, newStackFrame, packStack, packTypes, type CloudLayer } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_MAP_TUNE, CloudMapFrame, PLAN_FLOATS, TexelOut, evalTexel, planRings } from '../../../src/sky/clouds/cloudMap.ts';
import { LIGHT_NUM, depthLightOf, hgOf, lightLookNumbers, octaveFallsOf, octavesWith, phaseOf, rayPhasesOf, skyLightOf, sunLightsClouds } from '../../../src/sky/clouds/cloudLight.ts';
import { CLOUD_LOOK } from '../../../src/sky/clouds/cloudShape.ts';
import { CLOUD_FEED, CLOUD_TUNE } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_U, GpuCloudPass } from '../../../src/sky/clouds/cloudMarch.ts';
import { AIR } from '../../../src/sky/air/airApi.ts';
import { sphereOf } from './sphereOf.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = new URL('../../../', import.meta.url);
const src = (p: string): string => readFileSync(new URL(p, root), 'utf8');

// ---------------------------------------------------------------------------------------------- 1. the angle terms once a ray
{
  const L = lightLookNumbers();
  const ph: number[] = [0, 0, 0, 0];
  const fa: number[] = [0, 0, 0, 0];
  // Wrenninge's octaves written out from the game's own phase (octave i: `exp(−a^i τ)`, `b^i` of the light times the gain past
  // the first, and `p^i` of the droplets' phase with the rest scattered evenly; three past single scattering): what the ray's
  // phases and the sample's falls must make between them, the rim at nought. (The single function they were held to, `octavesOf`,
  // called by nothing of the game's, went in the shape rebuild's step 2.)
  const sum = (tau: number, c: number): number => {
    const a = L.octaveExtinction;
    const b = L.octaveLight;
    const p = L.octavePhase;
    const p0 = phaseOf(LIGHT_NUM, L, c);
    const even = 1 / (4 * Math.PI);
    let s = Math.exp(-tau) * p0;
    for (let i = 1; i <= 3; i++) s += b ** i * L.octaveGain * Math.exp(-(a ** i) * tau) * (even + (p0 - even) * p ** i);
    return s;
  };
  let worst = 0;
  let n = 0;
  for (const c of [-1, -0.7, -0.2, 0, 0.3, 0.8, 0.97, 1]) {
    rayPhasesOf(LIGHT_NUM, L, c, 0, 0.9, ph);
    for (const tau of [0, 0.01, 0.3, 1, 4, 20, 80]) {
      octaveFallsOf(LIGHT_NUM, L, tau, fa);
      const want = sum(tau, c);
      worst = Math.max(worst, Math.abs(octavesWith(LIGHT_NUM, fa, ph) - want) / Math.max(want, 1e-300));
      n++;
    }
  }
  ok(worst < 1e-12, `a ray's phases and a sample's falls give the four octaves (single scattering and three of multiple) with no rim (${n} cases, relative ${worst.toExponential(1)})`);
  // The rim added (the colour wave's form, the side it shipped and the only one since the shape rebuild's step 2): the body
  // light keeps its whole phase and the rim's share comes on top, sharpening the forward peak. (Over the sphere in steps that
  // shrink toward the cosine 1, where the droplets' spike is a few ten-thousandths of the cosine wide at their 5 micrometres.)
  const added = sphereOf((c) => rayPhasesOf(LIGHT_NUM, L, c, 0.3, 0.9, ph)[0]);
  ok(Math.abs(added - 1.3) < 1e-6, `with the rim added single scattering's phase integrates to one and the rim's share, 0.3 (${added.toFixed(7)}): the body light is never traded for the rim`);
  const plain = phaseOf(LIGHT_NUM, L, 0.995);
  const rimmed = rayPhasesOf(LIGHT_NUM, L, 0.995, 0.3, 0.9, ph)[0];
  ok(rimmed > 1.5 * plain && hgOf(LIGHT_NUM, 0.9, 0.995) > plain, `the rim lobe sharpens the silver lining toward the sun (${plain.toFixed(2)} to ${rimmed.toFixed(2)} a steradian)`);
}

// ---------------------------------------------------------------------------------------------- 2. light by depth, the sky's light
{
  const L = lightLookNumbers();
  // (Wave 1's powder by the sample's own density, `powderOf` and `rimsByDepth` 0, went in the shape rebuild's step 2: the rims
  // read the light march's depth, the side shipped since the look wave's round 1.)
  ok(Math.abs(depthLightOf(LIGHT_NUM, L, 0.4, 0, -1) - (1 - L.powder)) < 1e-12, 'with the light behind, the skin (no depth toward the light) keeps one less the powder: a dark rim');
  ok(depthLightOf(LIGHT_NUM, L, 0.4, 6, -1) > 0.999, 'with the light behind, a crevice deep toward the light keeps its whole light: bright');
  ok(Math.abs(depthLightOf(LIGHT_NUM, L, 0.4, 6, 1) - 1.4) < 1e-4 && depthLightOf(LIGHT_NUM, L, 0.4, 0, 1) === 1, 'with the light ahead, the deep heart glows by the glow while the thin edge keeps its own (the phase\'s silver lining)');
  ok(skyLightOf(LIGHT_NUM, 0, 1, 0.08) === 1 && skyLightOf(LIGHT_NUM, 5, 0, 0.08) === 1, 'no cloud above, or the dial at nought, leaves the sky\'s light whole (wave 2\'s)');
  ok(Math.abs(skyLightOf(LIGHT_NUM, 200, 1, 0.08) - 0.08) < 1e-9 && skyLightOf(LIGHT_NUM, 1, 1, 0.08) < 0.45, 'under a storm\'s column the sky\'s light falls to its least: a dark base');
  ok(CLOUD_LOOK.skyAbove > 0 && CLOUD_LOOK.rim > 0 && CLOUD_LOOK.glow > 0 && CLOUD_LOOK.skyBorrow > 0, 'the round\'s light starts on (every strength a dial of his)');
}
// ---------------------------------------------------------------------------------------------- 3. dusk from below
{
  const deg = Math.PI / 180;
  ok(sunLightsClouds(Math.sin(-2 * deg), 8) && !sunLightsClouds(Math.sin(-4 * deg), 8), 'a sun two degrees down still lights an 8 km top (the dip there is 2.9 degrees), four down does not');
  ok(sunLightsClouds(Math.sin(0.1 * deg), 0) && !sunLightsClouds(Math.sin(-0.1 * deg), 0), 'at the datum the horizon is the level');
  const f = AIR.frame;
  const keep = { sun: f.sunDir.clone(), light: f.lightDir.clone(), st: f.sunTop.clone(), mt: f.moonTop.clone(), h: f.heightKm, stack: CLOUD_FEED.stack, count: CLOUD_FEED.count, p0z: CLOUD_U.p0.z };
  try {
    const stack = new Float32Array(CLOUD_STACK_FLOATS);
    stack[0] = 1500;
    stack[1] = 8000;
    stack[2] = 1;
    stack[7] = 1;
    CLOUD_FEED.stack = stack;
    CLOUD_FEED.count = 1;
    CLOUD_U.p0.z = 20;
    f.heightKm = 0.02;
    f.moonDir.set(0.3, 0.8, 0.1).normalize();
    f.lightDir.copy(f.moonDir);
    f.sunTop.setRGB(0.6, 0.3, 0.1);
    f.moonTop.setRGB(1e-6, 1e-6, 1e-6);
    const way = (GpuCloudPass.prototype as unknown as { lightWay(): { x: number; y: number; z: number } }).lightWay;
    f.sunDir.set(Math.cos(-2 * deg), Math.sin(-2 * deg), 0);
    ok(way.call({}) === f.sunDir, "two degrees down, with the land's light the moon's, the clouds' light march still looks toward the sun");
    f.sunDir.set(Math.cos(-4 * deg), Math.sin(-4 * deg), 0);
    ok(way.call({}) === f.lightDir, "four degrees down, under every layer's horizon, it looks the air's way (the moon's)");
    f.sunDir.set(Math.cos(-2 * deg), Math.sin(-2 * deg), 0);
    f.sunTop.setRGB(0, 0, 0);
    ok(way.call({}) === f.lightDir, 'a sun whose light is gone (a totality) never takes the light march from the moon');
  } finally {
    f.sunDir.copy(keep.sun);
    f.lightDir.copy(keep.light);
    f.sunTop.copy(keep.st);
    f.moonTop.copy(keep.mt);
    f.heightKm = keep.h;
    CLOUD_FEED.stack = keep.stack;
    CLOUD_FEED.count = keep.count;
    CLOUD_U.p0.z = keep.p0z;
  }
}

// ---------------------------------------------------------------------------------------------- 4. the map
const types = new Float32Array(CLOUD_TYPE_FLOATS);
packTypes(types);
function stackOf(layers: CloudLayer[]): { stack: Float32Array; n: number } {
  const fr = newStackFrame();
  fr.groundY = 0;
  fr.level = 0;
  fr.hour = 0;
  fr.wet = 1;
  const stack = new Float32Array(CLOUD_STACK_FLOATS);
  return { stack, n: packStack(layers, fr, stack) };
}
{
  // Pass 3, W2b part B replaced round 1's domes and clusters with the layout's cascade and heaps (`cloudLayout.test.ts` holds
  // the layout); what of round 1 is kept is held here: the turrets, now on the heaps' own lattice, and the grouping the
  // clusters stood for, which the cascade now lays.
  const decks: CloudLayer[][] = [
    [cleanLayer({ name: 'cu', types: ['cumulus'], shares: [1], cover: [0.4, 0.4, 0.4, 0.4, 0.4] }, null)],
    [cleanLayer({ name: 'mix', types: ['cumulus', 'stratocumulus'], shares: [1, 1], cover: [0.6, 0.6, 0.6, 0.6, 0.6] }, null)],
  ];
  const drift = new Float64Array(CLOUD_LAYER_MAX * 4);
  drift[0] = 4321.5;
  drift[1] = -876.25;
  const plan = new Float64Array(PLAN_FLOATS);
  const T0 = { ...CLOUD_MAP_TUNE, cellLife: 0, groupLife: 0, cellTurrets: 0 };
  const T1 = { ...CLOUD_MAP_TUNE, cellLife: 0, groupLife: 0 };
  const a = new TexelOut();
  const b = new TexelOut();
  const fr = new CloudMapFrame();
  fr.level = 1;
  let sameElse = true;
  let cases = 0;
  let lower = 0;
  let higher = 0;
  for (const layers of decks) {
    const { stack, n } = stackOf(layers);
    planRings(stack, n, { camX: 123.5, camZ: -456.25 }, drift, T1, plan, undefined, fr);
    for (let tz = -128; tz < 128; tz += 3) {
      for (let tx = -128; tx < 128; tx += 3) {
        evalTexel(stack, types, plan, fr, T0, 0, 0, tx, tz, a);
        evalTexel(stack, types, plan, fr, T1, 0, 0, tx, tz, b);
        if (a.cover !== b.cover || a.mix !== b.mix || a.wet !== b.wet || a.base !== b.base || a.core !== b.core || a.tower !== b.tower) sameElse = false;
        if (a.cover > 0.05) {
          cases++;
          if (b.top < a.top - 1e-6) lower++;
          if (b.top > a.top + 1e-9) higher++;
        }
      }
    }
  }
  ok(sameElse, 'the turrets move only the tops: cover, mix, wet, base, core and tower are the same with them at nought');
  ok(lower > cases / 2 && higher === 0, `at their start the turrets lower most cloudy texels' tops and raise none (${lower} of ${cases} lower)`);
  // Groups and holes: blocks of four cells, their covers spread wider than an even field's (the cascade's contrasts at nought),
  // the mean held.
  const { stack, n } = stackOf([decks[0][0]]);
  planRings(stack, n, { camX: 0, camZ: 0 }, drift, T1, plan, undefined, fr);
  const blockSpread = (T: typeof T1): { mean: number; sd: number } => {
    const blocks: number[] = [];
    let all = 0;
    let k = 0;
    for (let bz = -256; bz < 256; bz += 32) {
      for (let bx = -256; bx < 256; bx += 32) {
        let s = 0;
        for (let z = 0; z < 32; z += 2) for (let x = 0; x < 32; x += 2) {
          evalTexel(stack, types, plan, fr, T, 0, 0, bx + x, bz + z, a);
          s += a.cover;
          all += a.cover;
          k++;
        }
        blocks.push(s / 256);
      }
    }
    const mean = blocks.reduce((p, q) => p + q, 0) / blocks.length;
    const sd = Math.sqrt(blocks.reduce((p, q) => p + (q - mean) * (q - mean), 0) / blocks.length);
    return { mean: all / k, sd };
  };
  // The stack is packed wet (its frame's wetness 1), so the region's and the field's contrast is faded as a rain deck's
  // (`gapShowers` 1): since the W2b fix 2 a deck of heaps alone keeps them whole on a wet day, and one 64 km window then stands in
  // one or two of the region's 72 km cells, whose wander is the region's own (the mean over 4,000 km is `cloudLayout.test.ts`'s).
  const even = blockSpread({ ...T1, gapShowers: 1, regionK: 0, fieldK: 0, groupK: 0 });
  const grouped = blockSpread({ ...T1, gapShowers: 1 });
  ok(grouped.sd > 1.5 * even.sd, `the cover gathers in groups and fields: its spread over blocks of four cells ${even.sd.toFixed(3)} even, ${grouped.sd.toFixed(3)} by the cascade`);
  ok(Math.abs(grouped.mean - even.mean) < 0.35 * even.mean, `and the mean cover holds near the layer's (${even.mean.toFixed(3)} even, ${grouped.mean.toFixed(3)} by the cascade)`);
  const gpu = src('src/sky/clouds/cloudMapGpu.ts');
  ok(/If\(t2v\.y\.greaterThan\(0\), \(\) => \{/.test(gpu) && /const tix = wrapN\(int\(p\.iu\)\.mul\(1 << TURRET_SHIFT\)\.add\(int\(tfx\)\)\);/.test(gpu) && /saltN\(seed, SALT_TURRETS\)/.test(gpu), "the card's map takes the turrets on the heaps' lattice line for line with the twin");
  ok(/out\[9\] = T\.cellTurrets;/.test(src('src/sky/clouds/cloudMap.ts')), "the map's tune hands them on in its third vector");
}

// ---------------------------------------------------------------------------------------------- 5. the march's text
{
  const m = src('src/sky/clouds/cloudMarch.ts');
  // The cheap pass (shipped off, measured dearer than the full density at every step), the detail's fade and the curved decks
  // (shipped flat) went in the shape rebuild's step 2: the march takes the full density at every step, every height plain.
  ok(!/densP|swgCloudProbe|T3\./.test(m) && !('probe' in CLOUD_TUNE) && !('detailNear' in CLOUD_TUNE) && !('curveRadius' in CLOUD_TUNE), 'no cheap pass, no detail fade and no curved decks are left in the march or its dials');
  ok(/const heightOf = \(q: Any\): Any => camY\.add\(q\.y\);/.test(m) && /const ta = band\.x\.sub\(camY\)\.div\(dyB\);/.test(m), 'every sample and band through one plain height (the flat decks the curve shipped as)');
  // (Row 24a's item 6: a bake program adds the sky's openness to the column above; today's program reads `d.z` alone, as before, and so do item 0's light probes.)
  // (Wave 7: a bake program's sky's light may take a deck's underside, `deckSky`, its own `sky` over today's `sky0`; today's program's
  // `sky` is `sky0` itself.)
  ok(/const sky0 = skyLightOf\(LIGHT_NODE, openO !== null \? d\.z\.add\(BK\.bk3\.z\.mul\(openO\)\) : d\.z, L8\.x, L8\.z\);/.test(m) && /const sky = openO === null \? sky0 : select\(/.test(m) && /ambUp\.add\(ambSun\.mul\(exp\(tau\.mul\(L8\.w\)\.negate\(\)\)\)\)\.mul\(sky\)/.test(m), "the ambient is the sky's light through the cloud above, its sunward third taken by the light march's depth");
  // (The cut's light steps add each of the first steps' depth as they walk them, `inDepth`.)
  ok(/const dl = depthLightOf\(LIGHT_NODE, look, L7\.z\.mul\(PL4\.w\), tauN, cL\);/.test(m) && /inDepth\(k, run, \(\) => tauN\.addAssign\(e\)\);/.test(m) && !/atDepthLast/.test(m.replace(/\/\/[^\n]*/g, '')) &&/if \(run === null\) \{\s*if \(k < DEPTH_STEPS\) then\(\);\s*\} else if \(run\.under >= run\.n\) then\(\);\s*else if \(run\.under > 0\) If\(run\.i\.lessThan\(int\(run\.under\)\), then\);/.test(m), "the rims and the glow read the light march's first steps' depth");
  // (The phases are worked once a ray and carried.)
  ok(/const phS = phaseRay\(n\.sunDir, 'S'\);/.test(m) && /octavesWith\(LIGHT_NODE, falls, ph\)/.test(m), 'the phases once a ray and the octaves once a sample, for every body');
  ok(/const ld = this\.lightWay\(\);/.test(m), "the light march's way is the clouds' own (the sun while it lights them)");
}

console.log(`\ncloudLook1: ${checks} checks passed`);
