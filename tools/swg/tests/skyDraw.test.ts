// The GPU port's pass 2, wave 1, what draws from the air (maker B), held in node as far as node reaches. Node builds no WGSL and
// draws nothing, so the pictures are a browser's; here, every time the game's own code:
//  1. the star table (`src/sky/stars.ts`): Naboo and Rori one star, Hoth's blue-white, Tatooine's pair, every caster at 1, a
//     black body's colour (luminance one, near white at 6,500 K, warm below and blue above);
//  2. Tatooine's pair rule: the second sun `PAIR_TUNE.belowDeg` under the caster on its own azimuth, and over a whole day of
//     `DayCycle` itself it rises after the caster and sets before it; the dial moves it;
//  3. `__debug.sky`'s hours (`skyHours.ts`) against `DayCycle.update` itself, on SWG's own path and on the plain arc;
//  4. the night floor retired by wave 2's eye (its file, the world's call, the dome's hold, its dials), and the night light's aim;
//  5. the sky's dials (`skyDials.ts`), each set through `tuneSky`, held to its range;
//  6. the Sky row (`skyMode.ts`): read once, WebGL always SWG's, the storage's word, the row's note;
//  7. the haze's arithmetic (`airHazeMath.ts`): the see-through layer and the pass equal every layer drawn the old way and hazed
//     at its own distance, for every blend that goes into the layer; the kinds read off three's own materials; the distances
//     against three's own camera; the reach's extension;
//  8. the layer's blends (`airSee.ts`) worked as the GPU blends them, each draw's output its node's own lines run, give the
//     rule's stack, and the motion node hands them out;
//  9. the graphs build over the pass's own records and a stand-in of the air's tables, their text reads no world place and the
//     pass takes no sample inside a branch; past the volume's reach a see-through thing takes the very rule the solids take;
// 10. the haze pass over a stand-in renderer: what it writes, what it draws, and that it lays the layer back whatever.
//
// Run: node tools/swg/tests/skyDraw.test.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { DayCycle } from '../../../src/world/daycycle.ts';
import { STAR_SYSTEMS, PAIR_TUNE, casterOf, kelvinToLinear, pairDirectionIn, secondOf, starsOf } from '../../../src/sky/stars.ts';
import { SKY_HOURS, SKY_HOUR_NAMES, isSkyHour, skyHourTime, sunSineAt, type SkyHour } from '../../../src/sky/skyHours.ts';
import { DISC_TUNE, SKY_TUNE_RANGE, skyDialSet, tuneSky } from '../../../src/sky/skyDials.ts';
import { SKY_AT_LOAD, readSkyMode, resetSkyModeForTests, skyOurs, skyRowState } from '../../../src/sky/skyMode.ts';
import { SEE_HULL, SEE_WORLD, covers, hazeBeyondIn, hazeOwnIn, hazePixelIn, intoLayer, isSeeWorld, isSkyDepth, layerKindOf, layerStackIn, markSeeInside, markSeePerson, markSeeWorld, rayDistance, referencePixelIn, seeInvStackOf, seeKindOf, timesAlpha, viewZOfDepth, worldShareIn, type SeeKind } from '../../../src/sky/air/airHazeMath.ts';
import { SEE_BLENDS, SEE_NAME, SEE_WORLD_BLENDS, SEE_WORLD_NAME, SEE_WORLD_OWN_BLENDS, markSeeTarget, seeTextureOf, seeWorldBlendOf, seeWorldTextureOf } from '../../../src/sky/air/airSee.ts';
import { AIR, HAZE_PASS, HAZE_REACH_M, type AirTables } from '../../../src/sky/air/airApi.ts';
import { GpuHazePass, HAZE_NUMBERS, hazeFogNode, hazeGraph, hazeOwnNode, hazeTermsGraph, type HazeInputs } from '../../../src/sky/air/airHaze.ts';
import { chainMaterial, chainMesh } from '../../../src/core/gpu/gpuChain.ts';
import { airSkyMaterial } from '../../../src/sky/air/airSky.ts';
import { PIPELINE_NOW, markMotionTarget, motionMrt } from '../../../src/core/gpu/motion.ts';
import { TslV, tslMakers, tslMethodBody, tslRun } from './tslRun.ts';
import { gpuBlend, seeInvRunner, solidSignRunner } from './seeRun.ts';
import { fragmentOf, roadsOf } from './wgslBuild.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let passed = 0;
const ok = (cond: boolean, msg: string): void => {
  assert.ok(cond, msg);
  passed++;
  console.log(`ok   ${msg}`);
};
const near = (a: number, b: number, eps: number): boolean => Math.abs(a - b) <= eps;
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
// The game's text with git's line ends, so a Windows checkout's CRLF cuts the same slices as anywhere else.
const text = (p: string): string => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n');
const DEG = Math.PI / 180;

// ---------------------------------------------------------------- 1. the star table
{
  ok(starsOf('naboo') === starsOf('rori') && starsOf('naboo').suns.length === 1, 'Naboo and Rori stand under one star');
  ok(starsOf('corellia') === starsOf('talus'), 'and Corellia and Talus under Corell');
  ok(starsOf('tatooine').suns.length === 2 && secondOf('tatooine') !== null && secondOf('naboo') === null, 'Tatooine has its pair, every other world one star');
  const hoth = casterOf('adventure2');
  const c = [0, 0, 0];
  kelvinToLinear(hoth.kelvin, c);
  ok(starsOf('adventure2').system === 'hoth' && c[2] > c[0] * 1.15, `Hoth's sun is blue-white (${hoth.kelvin} K: r ${c[0].toFixed(3)}, b ${c[2].toFixed(3)})`);
  ok(starsOf('a world nobody has').system === 'plain', 'a world of no system takes the plain star');
  ok(Object.values(STAR_SYSTEMS).every((s) => s.suns[0].strength === 1 && s.suns.every((u) => u.radiusDeg > 0.1 && u.radiusDeg < 1 && u.kelvin > 2000)), 'every caster is 1 and every disc and colour is a star\'s');
  for (const k of [3000, 4600, 5778, 6500, 9500]) {
    kelvinToLinear(k, c);
    const lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    ok(near(lum, 1, 1e-9) && c.every((x) => x >= 0), `${k} K: luminance one, no channel under nought`);
  }
  kelvinToLinear(6500, c);
  ok(c.every((x) => near(x, 1, 0.06)), `6,500 K is near white (${c.map((x) => x.toFixed(3)).join(', ')})`);
  kelvinToLinear(3000, c);
  ok(c[0] > c[1] && c[1] > c[2], '3,000 K is orange: red over green over blue');
}

// ---------------------------------------------------------------- 2. Tatooine's pair
{
  const o = { x: 0, y: 0, z: 0 };
  for (const [x, y, z] of [
    [0.3, 0.5, -0.81],
    [-0.9, 0.05, 0.43],
    [0.1, 0.92, 0.37],
  ]) {
    const l = Math.sqrt(x * x + y * y + z * z);
    pairDirectionIn(x / l, y / l, z / l, o);
    const len = Math.sqrt(o.x * o.x + o.y * o.y + o.z * o.z);
    const elC = Math.asin(y / l);
    const elS = Math.asin(o.y);
    const azC = Math.atan2(x, z);
    const azS = Math.atan2(o.x, o.z);
    ok(near(len, 1, 1e-12) && near(elC - elS, PAIR_TUNE.belowDeg * DEG, 1e-12) && near(azC, azS, 1e-12), `the second sun stands ${PAIR_TUNE.belowDeg}° under the caster on its own azimuth (caster at ${(elC / DEG).toFixed(1)}°)`);
  }
  // A whole day of the day's own path: when each crosses the horizon.
  const day = new DayCycle(0.6, 70 * DEG);
  day.swg = true;
  const N = 20000;
  let rise1 = -1;
  let rise2 = -1;
  let set1 = -1;
  let set2 = -1;
  let prev1 = 0;
  let prev2 = 0;
  for (let i = 0; i <= N; i++) {
    // From an hour before the day's dawn (06:00) round to it again.
    day.time = (0.2 + i / N) % 1;
    day.update(0, false);
    // The sun's own direction (by night the day's path hands it opposite the moon).
    pairDirectionIn(day.sunDir.x, day.sunDir.y, day.sunDir.z, o);
    const y1 = day.sunDir.y;
    const y2 = o.y;
    if (i > 0) {
      if (prev1 <= 0 && y1 > 0 && rise1 < 0) rise1 = i;
      if (prev2 <= 0 && y2 > 0 && rise2 < 0) rise2 = i;
      if (prev1 > 0 && y1 <= 0 && set1 < 0) set1 = i;
      if (prev2 > 0 && y2 <= 0 && set2 < 0) set2 = i;
    }
    prev1 = y1;
    prev2 = y2;
  }
  ok(rise1 >= 0 && rise2 > rise1, `over a whole day of the day's own path the second rises after the caster (${rise1} < ${rise2} of ${N})`);
  ok(set1 > 0 && set2 > 0 && set2 < set1, `and sets before it (${set2} < ${set1})`);
  const was = PAIR_TUNE.belowDeg;
  ok(tuneSky({ pair: { belowDeg: 4 } }).length === 0 && PAIR_TUNE.belowDeg === 4, 'the pair\'s dial moves it');
  pairDirectionIn(0, Math.sin(30 * DEG), Math.cos(30 * DEG), o);
  ok(near(Math.asin(o.y) / DEG, 26, 1e-9), 'and the second then stands 4° under');
  PAIR_TUNE.belowDeg = was;
}

// ---------------------------------------------------------------- 3. the hours
{
  ok(SKY_HOUR_NAMES.length === 4 && SKY_HOUR_NAMES.every(isSkyHour) && !isSkyHour('morning'), "the hours are dawn, noon, dusk and night");
  for (const swg of [true, false]) {
    const maxEl = 55 * DEG;
    const day = new DayCycle(1.1, maxEl);
    day.swg = swg;
    const el = (t: number): number => {
      day.time = t;
      day.update(0, false);
      return Math.asin(Math.max(-1, Math.min(1, day.sunDir.y))) / DEG;
    };
    let hi = -90;
    let lo = 90;
    for (let i = 0; i < 4000; i++) {
      const e = el(i / 4000);
      if (e > hi) hi = e;
      if (e < lo) lo = e;
    }
    const at = (h: SkyHour) => skyHourTime(h, swg, maxEl);
    const dawn = el(at('dawn'));
    const dawnAfter = el(at('dawn') + 1e-3);
    ok(near(dawn, SKY_HOURS.lowDeg, 0.02) && dawnAfter > dawn, `${swg ? "SWG's path" : 'the plain arc'}: dawn has the sun ${dawn.toFixed(3)}° up and rising`);
    const dusk = el(at('dusk'));
    const duskAfter = el(at('dusk') + 1e-3);
    ok(near(dusk, SKY_HOURS.lowDeg, 0.02) && duskAfter < dusk, `${swg ? "SWG's path" : 'the plain arc'}: dusk has it ${dusk.toFixed(3)}° up and setting`);
    ok(near(el(at('noon')), hi, 0.05), `${swg ? "SWG's path" : 'the plain arc'}: noon is the day's highest (${hi.toFixed(2)}°)`);
    ok(near(el(at('night')), lo, 0.05), `${swg ? "SWG's path" : 'the plain arc'}: night is its lowest (${lo.toFixed(2)}°)`);
    // The console's sun for a time just written, before the day's next update (the review: it read a frame behind).
    let worstSine = 0;
    for (let i = 0; i < 997; i++) {
      const t = i / 997;
      el(t);
      const d = Math.abs(sunSineAt(t, swg, maxEl) - day.sunDir.y);
      if (d > worstSine) worstSine = d;
    }
    ok(worstSine < 1e-12, `${swg ? "SWG's path" : 'the plain arc'}: the sun's height worked from a time is the day's own after its update, to ${worstSine.toExponential(1)}`);
    if (swg) {
      el(at('night'));
      ok(!day.isDay && day.lightDir.equals(day.moonDir), "on SWG's path the night lights the world by the moon at its highest");
    }
  }
  // A write of the time is a hold, as the console's own `time` is.
  const day = new DayCycle(0, 1);
  day.update(0.016, false);
  day.time = skyHourTime('noon', true, 1);
  day.update(0.016, false);
  ok(day.held === true, 'an hour written is held by the day');
  day.release();
  ok(day.held === false, 'and released, the shared clock has it again');
}

// ---------------------------------------------------------------- 4. the night floor, retired by wave 2's eye, and the night light
{
  // Pass 2, wave 2: the floor is gone whole (its file, the world's call, the dome's hold and the dials), the nights the air's
  // own, made readable by the eye (`src/sky/exposure/`); the night light aims at the brightest body up.
  ok(!existsSync(join(root, 'src/sky/air/nightFloor.ts')), 'the night floor\'s file is gone (wave 2 retired it)');
  const worldSrc = text('src/world/world.ts');
  ok(!/applyNightFloor|swgNight|nightFloor\.ts/.test(worldSrc), 'the world lays no floor under the air\'s lights');
  ok(/if \(GPU\.webgpu && AIR\.frame\.on\) this\.sun\.position\.copy\(playerPos\)\.addScaledVector\(AIR\.frame\.lightDir, 220\);\r?\n    else this\.sun\.position\.copy\(playerPos\)\.addScaledVector\(this\.day\.lightDir, 220\);/.test(worldSrc), "under our sky the main light shines from the air's brightest body up, elsewhere from the day's light as before");
  ok(!/NIGHT_FLOOR|floorShare/.test(text('src/sky/air/airSky.ts')), 'the dome holds no floor');
  ok(!/NIGHT_INDEX|lightingAt\(/.test(text('src/sky/air/airRun.ts')) && /o\.night = moonLum > sunLum;/.test(text('src/sky/air/airRun.ts')), "the air's night is the moon's light over the sun's at the ground, not the clock's split");
  ok(!('floor' in SKY_TUNE_RANGE), 'and the sky\'s dials have no floor');
}

// ---------------------------------------------------------------- 5. the dials
{
  const set = skyDialSet();
  // Three groups of its own since wave 2 took the night floor's away (the discs, the pair, the hours), and the air's beside them.
  ok(set.helper === 'sky' && set.groups.length >= 3, 'the sky\'s dials are the `sky` helper\'s');
  for (const g of set.groups) {
    for (const d of g.dials) {
      if (d.kind !== 'number') continue;
      const was = d.get();
      const most = d.max;
      d.set(d.max + 100);
      const top = d.get();
      d.set(d.min - 100);
      const bottom = d.get();
      d.set(was);
      ok(near(top, most, 1e-12) && near(bottom, d.min, 1e-12) && near(d.get(), was, 1e-12), `the dial ${d.key} sets through tuneSky and is held to ${d.min} to ${most}`);
    }
  }
  ok(tuneSky({ floor: { share: 1 } }).length === 0 && !('floor' in SKY_TUNE_RANGE), "the night floor's dials are gone with it (a `floor` part is no section of the sky's dials now)");
  ok(tuneSky({ disc: { nope: 1 } }).length === 1 && tuneSky({ disc: { limb: 'a' } }).length === 1, 'a dial that is not there, or a value not a number, is said');
  ok(DISC_TUNE.limb === 0.6 && DISC_TUNE.edge === 0.15 && DISC_TUNE.gain === 1 && SKY_TUNE_RANGE.disc.gain[1] === 4, "the discs start at our sun's limb, a pixel's rim and the star's own light");
}

// ---------------------------------------------------------------- 6. the Sky row
{
  resetSkyModeForTests();
  ok(readSkyMode(false, 1) === false && SKY_AT_LOAD.how === 'webgl' && !skyOurs(), 'on WebGL the sky is SWG\'s whatever the row says');
  ok(skyRowState(false, 1)?.hide === true, 'and the row is left off the page');
  resetSkyModeForTests();
  ok(readSkyMode(true, 1) === true && skyOurs() && readSkyMode(true, 0) === true, 'on WebGPU the row at ours draws ours, read once (a later read changes nothing)');
  ok(skyRowState(true, 1) === null && /next start/.test(skyRowState(true, 0)?.note ?? ''), 'a change on the page waits for the next start, and the row says so');
  resetSkyModeForTests();
  ok(readSkyMode(true, 0) === false && SKY_AT_LOAD.asked === 0, "the row at SWG's draws today's sky");
  resetSkyModeForTests();
  readSkyMode(true, 1);
}

// ---------------------------------------------------------------- 7. the haze's arithmetic
{
  const mat = (o: Partial<THREE.Material> & Record<string, unknown>): THREE.Material => Object.assign(new THREE.MeshBasicMaterial(), o);
  const kinds: [THREE.Material, SeeKind][] = [
    [mat({}), 'solid'],
    [mat({ transparent: true }), 'over'],
    [mat({ transparent: true, premultipliedAlpha: true }), 'overPremultiplied'],
    [mat({ blending: THREE.AdditiveBlending }), 'add'],
    [mat({ blending: THREE.AdditiveBlending, premultipliedAlpha: true }), 'addPremultiplied'],
    [mat({ blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 'over'],
    [mat({ blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), 'addPremultiplied'],
    [mat({ blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor }), 'keep'],
    [mat({ blending: THREE.MultiplyBlending, premultipliedAlpha: true }), 'keep'],
    [mat({ blending: THREE.NoBlending, transparent: true }), 'solid'],
  ];
  for (const [m, k] of kinds) ok(seeKindOf(m as never) === k, `a ${m.transparent ? 'see-through' : 'solid'} material of blending ${m.blending}${m.premultipliedAlpha ? ' premultiplied' : ''} goes into the layer as ${k}`);
  // Random stacks: the layer's composite against every layer drawn and hazed the old way.
  let seed = 12345;
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return seed / 4294967296;
  };
  const into: SeeKind[] = ['over', 'overPremultiplied', 'add', 'addPremultiplied'];
  let worst = 0;
  for (let n = 0; n < 2000; n++) {
    const solid = [rnd() * 3, rnd() * 3, rnd() * 3];
    const st = rnd();
    const sl = [rnd(), rnd(), rnd()];
    const hazed = rnd() > 0.2;
    const layers = Array.from({ length: Math.floor(rnd() * 5) }, () => ({ kind: into[Math.floor(rnd() * into.length)], rgb: [rnd() * 4, rnd() * 4, rnd() * 4], a: rnd(), t: rnd(), l: [rnd(), rnd(), rnd()] }));
    const c = [...solid];
    const s = [0, 0, 0, 1];
    layerStackIn(layers, c, s);
    const got = [0, 0, 0];
    hazePixelIn(c, s, st, sl, hazed, got);
    const want = [0, 0, 0];
    referencePixelIn(solid, st, sl, hazed, layers, want);
    for (let i = 0; i < 3; i++) worst = Math.max(worst, Math.abs(got[i] - want[i]));
  }
  ok(worst < 1e-12, `2,000 stacks of up to four see-through layers over a solid: the layer's composite is every layer drawn and hazed at its own distance (worst ${worst.toExponential(1)})`);
  // A smoke before a far ridge: hazed at its own distance, never at the ridge's.
  {
    // A white smoke of 90% a few metres off (2% of its light lost, a little air added) before a ridge 90% hazed.
    const ridge = [0.3, 0.25, 0.2];
    const smoke = { kind: 'over' as SeeKind, rgb: [0.9, 0.9, 0.9], a: 0.9, t: 0.98, l: [0.01, 0.01, 0.012] };
    const ridgeT = 0.1;
    const ridgeL = [0.3, 0.33, 0.36];
    const c = [...ridge];
    const s = [0, 0, 0, 1];
    layerStackIn([smoke], c, s);
    const got = [0, 0, 0];
    hazePixelIn(c, s, ridgeT, ridgeL, true, got);
    const own = smoke.rgb[0] * smoke.t + smoke.l[0];
    // The old way's fault: the picture as drawn (smoke over ridge) hazed as a whole at the ridge's distance.
    const asRidge = (smoke.rgb[0] * smoke.a + ridge[0] * (1 - smoke.a)) * ridgeT + ridgeL[0];
    ok(near(got[0], own * smoke.a + (ridge[0] * ridgeT + ridgeL[0]) * (1 - smoke.a), 1e-12) && got[0] - asRidge > 0.3, `a white smoke of 90% before a ridge 90% hazed keeps its own haze (${got[0].toFixed(3)}, where the picture hazed at the ridge's distance reads ${asRidge.toFixed(3)})`);
  }
  // A room's solid pixel from inside: the layer laid back, no haze.
  {
    const got = [0, 0, 0];
    hazePixelIn([0.2, 0.2, 0.2], [0.1, 0, 0, -0.5], 0.5, [1, 1, 1], false, got);
    ok(got[0] === 0.30000000000000004 || near(got[0], 0.3, 1e-15), 'a pixel left unhazed takes the colour and the layer alone');
  }
  // Distances against three's own camera, reversed and not.
  for (const reversed of [true, false]) {
    const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
    (cam as Any).coordinateSystem = THREE.WebGPUCoordinateSystem;
    (cam as Any)._reversedDepth = reversed;
    cam.updateProjectionMatrix();
    let worstZ = 0;
    let worstD = 0;
    const tx = Math.tan((cam.fov * DEG) / 2) * cam.aspect;
    const ty = Math.tan((cam.fov * DEG) / 2);
    for (const z of [0.3, 2, 40, 900, 8000]) {
      for (const [nx, ny] of [
        [0, 0],
        [0.7, -0.4],
        [-0.95, 0.9],
      ]) {
        const p = new THREE.Vector3(nx * tx * z, ny * ty * z, -z);
        const c = p.clone().applyMatrix4(cam.projectionMatrix);
        const zz = viewZOfDepth(c.z, cam.near, cam.far, reversed);
        worstZ = Math.max(worstZ, Math.abs(zz - z) / z);
        worstD = Math.max(worstD, Math.abs(rayDistance(z, c.x, c.y, tx, ty) - p.length()) / p.length());
      }
    }
    ok(worstZ < 1e-9 && worstD < 1e-9, `${reversed ? 'reversed' : 'ordinary'} depth: a texel's view depth and its ray's length are three's camera's own (worst ${worstZ.toExponential(1)}, ${worstD.toExponential(1)})`);
    ok(isSkyDepth(reversed ? 0 : 1, reversed) && !isSkyDepth(0.5, reversed), `${reversed ? 'reversed' : 'ordinary'} depth: the clear is the sky`);
  }
  // Past the reach.
  {
    const o = [0, 0, 0, 0];
    const l = [0.2, 0.25, 0.3];
    const sky = [0.6, 0.7, 0.9];
    hazeBeyondIn(HAZE_REACH_M, HAZE_REACH_M, l, 0.3, sky, o);
    ok(o[3] === 0.3 && o[0] === 0.2, 'at the reach the haze is the volume\'s own');
    hazeBeyondIn(HAZE_REACH_M * 1.0001, HAZE_REACH_M, l, 0.3, sky, o);
    ok(near(o[3], 0.3, 1e-4) && near(o[0], 0.2, 1e-4), 'and just past it no step');
    hazeBeyondIn(HAZE_REACH_M * 60, HAZE_REACH_M, l, 0.3, sky, o);
    ok(o[3] < 1e-30 && near(o[2], 0.9, 1e-12), 'and far past it the light behind is lost and the air is the sky itself');
  }
}

// ---------------------------------------------------------------- 8. the layer's blends
{
  // One output blended as a GPU blends it (`seeRun.ts`' `gpuBlend`: the colour a factor a channel, the alpha apart, added or the larger).
  const blend = gpuBlend;
  let worst = 0;
  let seed = 99;
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return seed / 4294967296;
  };
  const into: SeeKind[] = ['over', 'overPremultiplied', 'add', 'addPremultiplied', 'keep'];
  // Row 16e's fixes: each draw's output into the layer and into its world share is the nodes' own `setup` lines out of
  // `airSee.ts` (`SeeLayerNode`, `SeeWorldNode`), run over `tslRun.ts`' stand-in of TSL's vectors with the game's own kind rules
  // and a material of each kind three keys a draw on, marked as the world's or not: node builds no graph to run, and a copy
  // of their sums here could drift from them with every suite green.
  const seeSrc = text('src/sky/air/airSee.ts');
  const T = tslMakers(false);
  const seeStats = { built: { solid: 0, over: 0, overPremultiplied: 0, add: 0, addPremultiplied: 0, keep: 0 }, world: 0 };
  // (The cabin wave: a solid's sign is `solidSign`'s, run as its own lines too (`seeRun.ts`' `solidSignRunner`): minus one on a material
  // marked as a ship's inside, a body's own on a body, the pass's on every other; `sign` under nought is the rooms pass.)
  const signOf = solidSignRunner(seeSrc);
  const solidSignOf = (sign: number): ((builder: { material: THREE.Material }) => number) => signOf(sign < 0);
  // (The see-through wave: a draw's distance into the share's alpha is `seeInvNode`'s, run as its own lines too, the draw standing
  // `d` metres off straight ahead of the camera: `seeRun.ts`' `seeInvRunner`.)
  const seeInvOfLines = seeInvRunner(seeSrc, T);
  const nodeOut = (cls: string): ((m: THREE.Material, output: number[], sign: number, d?: number) => number[]) => {
    const body = tslMethodBody(seeSrc, cls, 'setup');
    return (m, output, sign, d = 1) => {
      const r = tslRun(body, { builder: { material: m }, layerKindOf, intoLayer, isSeeWorld, timesAlpha, covers, vec3: T.vec3, vec4: T.vec4, output: T.vec4(output[0], output[1], output[2], output[3]), solidSign: solidSignOf(sign), seeInvNode: seeInvOfLines(d), SEE_STATS: seeStats });
      if (!(r instanceof TslV) || r.n.length !== 4) throw new Error(`${cls}'s setup answers no vec4`);
      return r.n;
    };
  };
  const layerOut = nodeOut('SeeLayerNode');
  const worldOut = nodeOut('SeeWorldNode');
  const kindMat = (k: SeeKind, world: boolean): THREE.Material => {
    const m = new THREE.MeshBasicMaterial({
      transparent: k !== 'solid',
      blending: k === 'solid' ? THREE.NoBlending : k === 'add' || k === 'addPremultiplied' ? THREE.AdditiveBlending : k === 'keep' ? THREE.MultiplyBlending : THREE.NormalBlending,
      premultipliedAlpha: k === 'overPremultiplied' || k === 'addPremultiplied',
    });
    return world ? markSeeWorld(m) : m;
  };
  const MATS = new Map<string, THREE.Material>();
  for (const k of ['solid', ...into] as SeeKind[]) for (const w of [false, true]) MATS.set(`${k}/${w}`, kindMat(k, w));
  const matOf = (k: SeeKind, world: boolean): THREE.Material => MATS.get(`${k}/${world}`)!;
  ok([...MATS].every(([key, m]) => layerKindOf(m) === key.split('/')[0] && isSeeWorld(m) === key.endsWith('/true')), "a material of each kind three keys a draw on reads as that kind, marked as the world's or not");
  /** What a draw hands its outputs: its light and alpha, the light already times the alpha where three premultiplies it. */
  const drawOutput = (m: THREE.Material, own: ArrayLike<number>, a: number): number[] => {
    const p = m.premultipliedAlpha ? a : 1;
    return [own[0] * p, own[1] * p, own[2] * p, a];
  };
  for (let n = 0; n < 500; n++) {
    const layers = Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => ({ kind: into[Math.floor(rnd() * 4)], rgb: [rnd() * 3, rnd() * 3, rnd() * 3], a: rnd(), t: 1, l: [0, 0, 0] }));
    const sign = rnd() > 0.5 ? 1 : -1;
    const ref = [0, 0, 0, sign];
    layerStackIn(layers, [0, 0, 0], ref);
    // The layer as the GPU leaves it: the solid's write, then each draw's output (`SeeLayerNode`'s own lines) through its kind's blend.
    let dst = blend(SEE_BLENDS.solid, layerOut(matOf('solid', false), [0, 0, 0, 1], sign), [0, 0, 0, 1]);
    for (const ly of layers) {
      const m = matOf(ly.kind, false);
      dst = blend(SEE_BLENDS[layerKindOf(m)], layerOut(m, drawOutput(m, ly.rgb, ly.a), sign), dst);
    }
    for (let i = 0; i < 4; i++) worst = Math.max(worst, Math.abs(dst[i] - ref[i]));
  }
  ok(worst < 1e-12, `500 stacks, each draw's output the layer node's own lines, blended into the layer by its own blends give the rule's layer, its alpha's sign kept (worst ${worst.toExponential(1)})`);
  // Row 16e: the layer's world share, the same stacks with some draws the world's (the water), blended by the share's own blends
  // (`seeWorldBlendOf`, by the kind and the mark): its light is the rule's share (`worldShareIn`, the layer's own blends with every
  // other draw's light nought); and the layer less the share is the layer the same stack leaves with the world's light nought (the
  // blends are linear in the light), so the composite taking the share down touches nothing that is not the world's. The see-through
  // wave: its alpha, cleared to nought, is the nearest draw's 1/d in kilometres that is not the world's and stands for its pixel
  // (`seeInvStackOf`), each draw at its own distance; the world's draws leave it as it is.
  let worstW = 0;
  let worstRest = 0;
  let worstInv = 0;
  let worldDraws = 0;
  let distances = 0;
  const shareBlend = (m: THREE.Material): Any => seeWorldBlendOf(layerKindOf(m), isSeeWorld(m));
  const layerBlend = (m: THREE.Material): Any => SEE_BLENDS[layerKindOf(m)];
  for (let n = 0; n < 500; n++) {
    const layers = Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => ({ kind: into[Math.floor(rnd() * 5)], rgb: [rnd() * 3, rnd() * 3, rnd() * 3], a: rnd(), t: rnd(), l: [rnd(), rnd(), rnd()], world: rnd() > 0.5, d: rnd() < 0.1 ? rnd() * 0.1 : rnd() * 40_000 }));
    const sign = rnd() > 0.5 ? 1 : -1;
    const ref = [0, 0, 0];
    worldShareIn(layers, ref);
    // Each draw's material marked as the world's where `marked` says, its output the node's own lines, through its blend (`blendOf`).
    const run = (marked: (ly: (typeof layers)[number]) => boolean, node: typeof worldOut, blendOf: (m: THREE.Material) => Any, clear: number[]): number[] => {
      let dst = blend(blendOf(matOf('solid', false)), node(matOf('solid', false), [0, 0, 0, 1], sign), clear);
      const own = [0, 0, 0];
      for (const ly of layers) {
        hazeOwnIn(ly.kind, ly.rgb, ly.t, ly.l, own);
        const m = matOf(ly.kind, marked(ly));
        dst = blend(blendOf(m), node(m, drawOutput(m, own, ly.a), sign, ly.d), dst);
      }
      return dst;
    };
    // The share (the world's draws marked), the layer itself, and the share were every other draw marked instead: the layer with
    // the world's light nought.
    const share = run((ly) => ly.world, worldOut, shareBlend, [0, 0, 0, 0]);
    const all = run((ly) => ly.world, layerOut, layerBlend, [0, 0, 0, 1]);
    const rest = run((ly) => !ly.world, worldOut, shareBlend, [0, 0, 0, 0]);
    for (const ly of layers) if (ly.world && intoLayer(ly.kind)) worldDraws++;
    for (let i = 0; i < 3; i++) {
      worstW = Math.max(worstW, Math.abs(share[i] - ref[i]));
      worstRest = Math.max(worstRest, Math.abs(all[i] - share[i] - rest[i]));
    }
    const inv = seeInvStackOf(layers);
    if (inv > 0) distances++;
    worstInv = Math.max(worstInv, Object.is(share[3], inv) ? 0 : Math.abs(share[3] - inv) + 1e-300);
  }
  ok(worldDraws > 300 && worstW < 1e-12, `500 stacks with ${worldDraws} of the world's draws, each output the world share node's own lines through the share's blends: its light is the rule's (worst ${worstW.toExponential(1)})`);
  ok(worstRest < 1e-12, `and the layer less the share is the layer of the same stack with the world's light nought (worst ${worstRest.toExponential(1)})`);
  ok(distances > 200 && worstInv === 0, `the see-through wave: its alpha is the nearest draw's 1/d in kilometres that is not the world's and stands for its pixel, to the bit (${distances} of 500 stacks hold one; the rest nought)`);
  ok(seeStats.world > 0 && seeStats.built.solid > 0 && seeStats.built.over > 0 && seeStats.built.keep > 0,"the nodes' own lines ran down every branch they take (a solid, the world's light, a kind kept out)");
  {
    // The share's blends, read as three makes the pipeline: an over kind that is not the world's takes what it lets through from its
    // colour (its alpha carries its distance), its alpha the larger at one and one (WebGPU's only factors for `max`); the world's own
    // draws blend their light as the layer does and keep the alpha; a solid overwrites.
    const o = SEE_WORLD_BLENDS.over;
    const a = SEE_WORLD_BLENDS.add;
    const w = SEE_WORLD_OWN_BLENDS.over;
    ok(
      o.blendSrc === THREE.ZeroFactor && o.blendDst === THREE.OneMinusSrcColorFactor && o.blendEquationAlpha === THREE.MaxEquation && o.blendSrcAlpha === THREE.OneFactor && o.blendDstAlpha === THREE.OneFactor &&
        a.blendSrc === THREE.ZeroFactor && a.blendDst === THREE.OneFactor && a.blendEquationAlpha === THREE.MaxEquation &&
        w.blendSrc === THREE.OneFactor && w.blendDst === THREE.OneMinusSrcAlphaFactor && w.blendSrcAlpha === THREE.ZeroFactor && w.blendDstAlpha === THREE.OneFactor && w.blendEquationAlpha === THREE.AddEquation &&
        SEE_WORLD_BLENDS.solid.blending === THREE.NoBlending && SEE_WORLD_OWN_BLENDS.solid.blending === THREE.NoBlending,
      "the share's blends: another's colour kept times one less its own colour (its alpha), its alpha the larger at one and one; the water's light as the layer's, its alpha kept; a solid overwrites",
    );
  }
  {
    const plainMat = new THREE.MeshBasicMaterial({ transparent: true });
    const waterMat = markSeeWorld(new THREE.MeshBasicMaterial({ transparent: true }));
    ok(!isSeeWorld(plainMat) && isSeeWorld(waterMat) && SEE_WORLD in waterMat && Object.prototype.hasOwnProperty.call(waterMat, SEE_WORLD) && layerKindOf(waterMat) === layerKindOf(plainMat), "the world's mark is an own field three's key reads, and it leaves the layer's kind (and so every blend) as it was");
    const water = text('src/world/waterBodies.ts');
    ok(water.includes('const lit = markSeeWorld(createWaterMaterial(look, waves, wind ? { wind } : {}));') && water.includes('const air = markSeeWorld(createWaterAirMaterial(b.lit));'), "the water's lit material and its current variant carry the world's mark (the mask twins draw into no scene target)");
  }
  ok(covers('over') && covers('overPremultiplied') && !covers('add') && !intoLayer('keep') && !intoLayer('solid'), 'only an over-blend covers; neither a solid nor another blend writes the layer');
  const node = motionMrt() as Any;
  ok(node.has(SEE_NAME) && node.has('fx.scene') && node.has('motion'), "the motion's multi-output node carries the colour's entry and the layer beside the motion");
  for (const k of ['solid', 'over', 'add', 'keep'] as SeeKind[]) {
    PIPELINE_NOW.see = k;
    ok(node.getBlendMode(SEE_NAME) === SEE_BLENDS[k], `a pipeline of a ${k} draw blends the layer by its kind's rule`);
  }
  PIPELINE_NOW.see = 'solid';
  ok(node.getClearColor(SEE_NAME)?.a === 1 && node.getClearColor(SEE_NAME)?.r === 0, 'the layer is cleared to (0, 0, 0, 1): nothing in front, all of the solid let through');
  ok(node.has(SEE_WORLD_NAME), "row 16e: the node carries the layer's world share beside it");
  for (const k of ['solid', 'over', 'overPremultiplied', 'add', 'addPremultiplied', 'keep'] as SeeKind[]) {
    PIPELINE_NOW.see = k;
    PIPELINE_NOW.world = false;
    const other = node.getBlendMode(SEE_WORLD_NAME);
    PIPELINE_NOW.world = true;
    const water = node.getBlendMode(SEE_WORLD_NAME);
    ok(other === SEE_WORLD_BLENDS[k] && water === SEE_WORLD_OWN_BLENDS[k] && node.getBlendMode(SEE_NAME) === SEE_BLENDS[k], `a pipeline of a ${k} draw blends the world share by the share's rule for its kind and the world's mark (the layer by its own)`);
  }
  PIPELINE_NOW.see = 'solid';
  PIPELINE_NOW.world = false;
  ok(node.getClearColor(SEE_WORLD_NAME)?.a === 0 && node.getClearColor(SEE_WORLD_NAME)?.r === 0 && node.getClearColor(SEE_WORLD_NAME)?.g === 0 && node.getClearColor(SEE_WORLD_NAME)?.b === 0, 'and it is cleared to nought: no light of the world in front, and no see-through thing\'s distance (past every cloud)');
  ok(/PIPELINE_NOW\.world = isSeeWorld\(m\);/.test(text('src/core/gpu/patchMotion.ts')) && /PIPELINE_NOW\.world = false;/.test(text('src/core/gpu/patchMotion.ts')), "the patch hands the world's mark in as three makes the pipeline, and puts it back after");
  const see = text('src/sky/air/airSee.ts');
  ok(see.includes('return vec4(timesAlpha(k) ? o.rgb.mul(o.a) : o.rgb, o.a);') && see.includes("if (k === 'solid') return vec4(0, 0, 0, solidSign(builder));") && see.includes('return vec4(0, 0, 0, vec4(output).a);'), "the layer's outputs are the rule's: a straight kind's light times its alpha, a solid's sign (run below), nought into the colour with the alpha");
  {
    // The cabin wave: a solid marked as a ship's inside writes minus one into the layer in any pass; unmarked, the pass's own sign (the
    // rooms' minus one, else plus one). The see-through wave: into the world share every solid writes nought (its alpha the nearest
    // see-through thing's distance; the inside sign is the layer's alone). Run as the nodes' own lines.
    const inside = markSeeInside(new THREE.MeshBasicMaterial());
    const plain = new THREE.MeshBasicMaterial();
    const got = [layerOut(inside, [0.2, 0.3, 0.4, 1], 1), worldOut(inside, [0.2, 0.3, 0.4, 1], 1), layerOut(inside, [0.2, 0.3, 0.4, 1], -1), layerOut(plain, [0.2, 0.3, 0.4, 1], 1), layerOut(plain, [0.2, 0.3, 0.4, 1], -1), worldOut(plain, [0.2, 0.3, 0.4, 1], -1)].map((v) => v.join(','));
    ok(got.join(' / ') === '0,0,0,-1 / 0,0,0,0 / 0,0,0,-1 / 0,0,0,1 / 0,0,0,-1 / 0,0,0,0', `a ship's inside writes minus one into the layer wherever it is drawn, any other solid the pass's sign; every solid nought into the world share (${got.join(' / ')})`);
    // The people aboard (22 December): a body's sign is the frame's. With the camera inside no hull it is every other solid's, value for
    // value, in the world's pass and the rooms'; inside one it is the inside's in both, and no other solid's moves. Its share is nought.
    const person = markSeePerson(new THREE.MeshBasicMaterial());
    const out = (m: THREE.Material): string => [layerOut(m, [0.2, 0.3, 0.4, 1], 1), layerOut(m, [0.2, 0.3, 0.4, 1], -1), worldOut(m, [0.2, 0.3, 0.4, 1], 1)].map((v) => v.join(',')).join(' / ');
    const all = (): string[] => [person, plain, inside].map(out);
    const away = all();
    SEE_HULL.inside = true;
    const aboard = all();
    SEE_HULL.inside = false;
    ok(away[0] === away[1] && away[0] === '0,0,0,1 / 0,0,0,-1 / 0,0,0,0', `the camera inside no hull, a body signs as any other solid does in each pass (${away[0]})`);
    ok(aboard[0] === '0,0,0,-1 / 0,0,0,-1 / 0,0,0,0' && aboard[1] === away[1] && aboard[2] === away[2] && all().join() === away.join(), `inside one, a body signs the inside's in both, and no other solid's sign moves (${aboard[0]})`);
  }
  {
    // Row 16e and the see-through wave: the world share's output, held as text besides being run above: the water's light as the layer
    // holds it with its alpha for its own blend; any other see-through draw what it lets through and its distance; a solid nought.
    const at = see.indexOf('class SeeWorldNode');
    const body = at < 0 ? '' : see.slice(at, see.indexOf('\n}\n', at));
    ok(
      body.includes('if (!intoLayer(k)) return vec4(0, 0, 0, 0);') &&
        !body.includes("k === 'solid'") &&
        body.includes('if (!isSeeWorld(builder.material)) return vec4(vec3(covers(k) ? o.a : 0), seeInvNode(k, o));') &&
        body.includes('return vec4(timesAlpha(k) ? o.rgb.mul(o.a) : o.rgb, o.a);') &&
        !body.includes('solidSign'),
      "the world share's output: the water's light as the layer's, nought of any other's light but what it lets through and its distance, a solid nought",
    );
  }
  ok(text('src/world/passScenes.ts').includes('this.rooms.userData.swgRoomsPass = true;'), "a room's solid pixels are signed by the rooms' own scene (the rule is run above)");
}

// ---------------------------------------------------------------- 9. the graphs
/** A stand-in of the air's tables: each reader a node of its own over uniforms, as the air's maker's readers are. */
function standInTables(): AirTables {
  const { uniform, vec3, vec4, float } = TSL as Any;
  const nodes = { sunDir: uniform(new THREE.Vector3(0, 1, 0)), sun2Dir: uniform(new THREE.Vector3(0, 1, 0)), moonDir: uniform(new THREE.Vector3(0, -1, 0)), sunTop: uniform(new THREE.Color(2, 2, 2)), sun2Top: uniform(new THREE.Color(0, 0, 0)), moonTop: uniform(new THREE.Color(0, 0, 0)), sunRadius: uniform(0.0047), heightKm: uniform(0.01), gain: uniform(new THREE.Vector3(1, 1, 1)), overcast: uniform(0) };
  const t = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  return {
    transmittance: t,
    multiScatter: t,
    skyView: t,
    haze: t,
    skyRadiance: (dir: Any) => vec3(dir.y.mul(0.1), 0.2, 0.3),
    transmittanceToSpace: (dir: Any) => vec3(dir.y.max(0)),
    hazeAt: (ndc: Any, d: Any) => vec4(ndc.x.mul(0), d.mul(1e-5), 0.1, float(1).sub(d.mul(1e-5))),
    skyShade: (ndc: Any) => vec4(ndc.y.mul(0.01), 0.02, 0.03, float(0.9).add(ndc.y.mul(0.01))),
    raysTo: (way: Any, d: Any) => vec3(way.x.mul(0.01), way.y.mul(0.01), d.mul(1e-9)),
    nodes,
    frame: () => {},
    ready: true,
    report: () => ({ standIn: true }),
  } as unknown as AirTables;
}
function sceneTarget(w: number, h: number, see: boolean): THREE.RenderTarget {
  const depth = new THREE.DepthTexture(w, h, THREE.FloatType);
  const t = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true, samples: 0, depthTexture: depth, count: see ? 4 : 2 });
  t.texture.name = 'fx.scene';
  markMotionTarget(t);
  if (see) markSeeTarget(t);
  return t;
}
{
  const target = sceneTarget(64, 36, true);
  ok(target.textures[2].name === SEE_NAME && seeTextureOf(target.texture) === target.textures[2] && seeTextureOf(sceneTarget(8, 8, false).texture) === null, 'a scene target made with the layer names its third texture for it; one without has none');
  ok(target.textures[3].name === SEE_WORLD_NAME && seeWorldTextureOf(target.texture) === target.textures[3] && seeWorldTextureOf(sceneTarget(8, 8, false).texture) === null, "row 16e: and its fourth for the layer's world share; one without the layer has none");
  ok(/count: see \? 4 : 2/.test(text('src/core/gpu/gpuChainPasses.ts')), "the chain's scene target is made with four outputs under our sky (the layer and its world share), two otherwise");
  const u: HazeInputs = { input: { value: null }, depth: target.depthTexture as THREE.Texture, see: target.textures[2], reversed: true, p0: new THREE.Vector4(0.05, 9000.5, 0.5, 0.5), p1: new THREE.Vector4(0.5, 0.5, 1.5, 1.5), turn: new THREE.Matrix3() };
  const plain = hazeGraph(u, false);
  ok(plain.material.name === 'fx.gpu.haze.plain' && plain.textures === 3 && plain.parts.uniforms.p0.value === u.p0 && plain.parts.textures.see.value === u.see && plain.parts.textures.depth.value === u.depth, 'the plain composite builds over the pass\'s own records');
  const kept = AIR.tables;
  AIR.tables = standInTables();
  try {
    const air = hazeGraph(u, true);
    ok(air.material.name === 'fx.gpu.haze' && air.textures === 3 && air.parts.uniforms.turn.value === u.turn && air.parts.uniforms.p1.value === u.p1 && (air.parts.textures.input as Any).isLiveTexture === true, "the air's haze builds over the pass's records and the air's readers, three pictures of its own");
    ok(air.material.depthTest === false && air.material.fog === false && air.material.toneMapped === false, 'and is a chain graph: no depth, no fog, nothing of three\'s output');
    // The half mode (the Low tier's): the terms at half size into a picture of two outputs, and the lay-on reading them.
    const tt = new THREE.RenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, samples: 0, count: 2 });
    const terms = { target: tt, size: new THREE.Vector4(1.5, 1.5, 1.5, 1.5) };
    const tg = hazeTermsGraph(u, terms)!;
    ok(tg.material.name === 'fx.gpu.haze.terms' && (tg.material as Any).swgRawOut === true && (tg.material.fragmentNode as Any)?.isOutputStructNode === true && tg.parts.uniforms.termsSize.value === terms.size, 'the half mode\'s terms write two outputs (the air\'s terms, the nearest solid\'s distance), carried through no output of three\'s');
    const hg = hazeGraph(u, true, terms);
    ok(hg.material.name === 'fx.gpu.haze.half' && hg.textures === 5 && hg.parts.textures.terms.value === tt.textures[0] && hg.parts.textures.termsDistance.value === tt.textures[1], 'and the lay-on reads both of the terms\' pictures beside the picture, the depth and the layer');
    const m = airSkyMaterial('tatooine', new THREE.Color(0.5, 0.5, 0.5), new THREE.Color(0.3, 0.4, 0.6)) as Any;
    ok(m.name === 'gpu: our sky' && m.fog === false && m.colorNode !== null && m.colorNode.isNode === true, 'our sky builds over the air\'s readers');
  } finally {
    AIR.tables = kept;
  }
  const fallback = airSkyMaterial('naboo', new THREE.Color(0.5, 0.5, 0.5), new THREE.Color(0.3, 0.4, 0.6)) as Any;
  ok(fallback.colorNode?.isNode === true, "with no air's tables our sky is today's stand-in");
  for (const f of ['src/sky/air/airHaze.ts', 'src/sky/air/airSky.ts', 'src/sky/air/airSee.ts']) {
    const src = text(f);
    ok(!/positionWorld|cameraPosition|modelWorldMatrix|cameraWorldMatrix/.test(src), `${f} reads no place measured from the world's middle`);
  }
  const haze = text('src/sky/air/airHaze.ts');
  const body = haze.slice(haze.indexOf('m.fragmentNode = Fn(() => {'), haze.indexOf('HAZE_STATS.built++;'));
  const ifAt = body.indexOf('If(hazed');
  const reads = ['input.sample(', 'see.load(', 'depth.load(', 'tl.load(', 'td.load('];
  ok(ifAt > 0 && reads.every((r) => body.indexOf(r) > 0 && body.indexOf(r) < ifAt), "every picture the haze reads by its own neighbours is read before the haze branches (three writes a `select` out as an `if`)");
  // The air's own pictures are read inside the branch, by the pixels that take it: every read of them names its level, so it asks nothing of its neighbours.
  const air = text('src/sky/air/airTables.ts');
  const readers = air.slice(air.indexOf('  const reads: GraphReads = {'), air.indexOf('  const nodes: AirNodes = {'));
  const looks = readers.match(/\btexture(?:3D)?\(/g) ?? [];
  ok(body.indexOf('airTerms(') > ifAt && (body.match(/airTerms\(/g) ?? []).length === 1 && looks.length === 3 && (readers.match(/\.level\(0\)/g) ?? []).length === 3, 'and the air before a pixel only for one that takes it, each look at its pictures naming its level');
  // The rule past the volume's reach, its own lines run over the volume's answer and the sky's, against the pure module's.
  {
    const T = { ...tslMakers(false), pow: (a: TslV, b: TslV | number) => a.op(b, Math.pow), clamp: (a: TslV, lo: number, hi: number) => a.max(lo).min(hi), HAZE_NUMBERS, HAZE_REACH_M };
    const lines = haze.slice(haze.indexOf('{\n', haze.indexOf('export function airBeyond(')) + 2, haze.indexOf('\n}\n', haze.indexOf('export function airBeyond(')));
    const want = [0, 0, 0, 0];
    let worst = 0;
    for (const t of [0.9, 0.4, 0.02]) {
      const near = [0.3, 0.42, 0.61];
      const sky = [0.5, 0.71, 1.2];
      for (const murk of [1, 0.6]) for (const d of [40, 9000, HAZE_REACH_M, HAZE_REACH_M + 1, 40000, 90000]) {
        const got = tslRun(lines, { ...T, murk: T.float(murk), h: new TslV([...near, t * murk], false), skyL: new TslV(sky, false), dist: new TslV([d], false), name: 'a' }) as { t: TslV; l: TslV };
        hazeBeyondIn(d, HAZE_REACH_M, near, t * murk, sky, want, murk);
        for (let i = 0; i < 3; i++) worst = Math.max(worst, Math.abs(got.l.n[i] - want[i]));
        worst = Math.max(worst, Math.abs(got.t.n[0] - want[3]));
      }
    }
    ok(worst < 1e-12, `the one rule for the air in front of a thing is \`hazeBeyondIn\`'s to ${worst.toExponential(1)}, near and past the reach`);
  }
  // And one rule for whatever stands there: the programs the card is handed for a see-through thing and for the pass that hazes the solids.
  {
    const kept = AIR.tables;
    AIR.tables = standInTables();
    const mode = SKY_AT_LOAD.ours;
    (SKY_AT_LOAD as { ours: boolean }).ours = true;
    try {
      const target = sceneTarget(64, 36, true);
      const u: HazeInputs = { input: { value: null }, depth: target.depthTexture as THREE.Texture, see: target.textures[2], reversed: true, p0: new THREE.Vector4(0.05, 9000.5, 0.5, 0.5), p1: new THREE.Vector4(0.5, 0.5, 1.5, 1.5), turn: new THREE.Matrix3() };
      /** A program on one line, each `let` put where it is read (a name is used again in the next block, so the last one said stands). */
      const flat = (s: string): string => {
        const said = new Map<string, string>();
        const put = (t: string): string => t.replace(/\bnodeConst\d+\b/g, (q) => said.get(q) ?? q);
        return s
          .replace(/\s+/g, ' ')
          .split(/(let nodeConst\d+ = [^;]*; ?)/)
          .map((part) => {
            const m = /^let (nodeConst\d+) = ([^;]*); ?$/.exec(part);
            if (!m) return put(part);
            said.set(m[1], put(m[2]));
            return '';
          })
          .join('');
      };
      /** The rule as it stands in a program: its two `if`s, their arms and what they are handed, under one set of names. */
      const rule = (wgsl: string, name: string, dist: string): string => {
        const s = flat(wgsl).replaceAll(`${name}T`, 'T').replaceAll(`${name}L`, 'L').replaceAll(`${name}H`, 'H').replaceAll(`${name}Sky`, 'SKY').replaceAll(`${name}Gone`, 'GONE').replaceAll(dist, 'DIST');
        const m = /if \( \( DIST > 24000\.0 \) \) \{ (\w+) = [^;]*pow\([^;]*; \} else \{ [^}]*\} T = \w+; if \( \( DIST > 24000\.0 \) \) \{[^}]*\} else \{[^}]*\} L = \w+;/.exec(s);
        const names = new Map<string, string>();
        return (m?.[0] ?? '').replace(/node(?:Var|Const)\d+/g, (q) => names.get(q) ?? (names.set(q, `v${names.size}`), `v${names.size - 1}`));
      };
      const pass = rule(fragmentOf(hazeGraph(u, true).mesh), 'swgHazeF', 'swgHazeDist');
      ok(pass.length > 60, `the pass's rule is found in its program (${pass.slice(0, 90)}...)`);
      const m = chainMaterial('see-through');
      m.transparent = true;
      const own = (node: Any): string => {
        m.fragmentNode = node;
        m.needsUpdate = true;
        return fragmentOf(chainMesh(m));
      };
      const { float, vec3, vec4 } = TSL as Any;
      const programs: [string, string][] = [
        ["the scene's fog node (glass, water, smoke that three fogs)", own(hazeFogNode())],
        ["a particle's own", own(vec4(hazeOwnNode(vec3(0.2, 0.3, 0.4), float(0)), 1))],
      ];
      for (const [what, wgsl] of programs) {
        ok(rule(wgsl, 'swgSeeAir', 'swgSeeAirDist') === pass, `${what}: past the volume's reach it takes the very rule the pass takes`);
        const under = roadsOf(wgsl, /swgSeeAirSky = /).under;
        ok(under.length === 1 && under[0].length === 1 && under[0][0] === 'if ( ( swgSeeAirDist > 24000.0 ) )', `${what}: the sky view is read only past the reach`);
        ok(/normalize\( \( vec4<f32>\( positionView, 0\.0 \) \* render\.cameraViewMatrix \)\.xyz \)/.test(wgsl), `${what}: the way it looks along is its view place before the camera's matrix, a turn undone`);
      }
      // What a solid that hazes itself binds (Effects off, no pass to do it): the volume and the sky view, and never the shade's own picture,
      // which stands at nought there. The fullest of those programs holds every sampler this card gives a stage but one.
      const tables = AIR.tables as Any;
      const real = tables.skyShade;
      let asked = 0;
      tables.skyShade = (ndc: Any) => {
        asked++;
        return real(ndc);
      };
      const seen = own(hazeFogNode());
      const seeAsked = asked;
      asked = 0;
      m.transparent = false;
      const solid = own(hazeFogNode());
      ok(seeAsked > 0 && /swgSeeAirSky/.test(seen), 'a see-through thing past the reach takes the sky with the shade off');
      ok(asked === 0 && /swgSeeAirSky/.test(solid) && rule(solid, 'swgSeeAir', 'swgSeeAirDist') === pass.replaceAll('GONE.w', '1.0'), 'a solid that hazes itself goes by the same rule with no murk told past the reach, and never asks for the shade kept off the sky');
      tables.skyShade = real;
      m.transparent = true;
      // That product, by three's own matrix: the way in the world of a place in the view, whatever the camera's place and turn.
      const camera = new THREE.PerspectiveCamera(60, 1.7, 0.1, 40000);
      camera.position.set(3210, 45, -870);
      camera.rotation.set(-0.4, 2.1, 0.2, 'YXZ');
      camera.updateMatrixWorld(true);
      const v = [120, -40, -900];
      const e = camera.matrixWorldInverse.elements;
      const row = [0, 1, 2].map((c) => v[0] * e[c * 4] + v[1] * e[c * 4 + 1] + v[2] * e[c * 4 + 2]);
      const way = new THREE.Vector3(v[0], v[1], v[2]).transformDirection(camera.matrixWorld);
      const l = Math.hypot(row[0], row[1], row[2]);
      ok(Math.abs(row[0] / l - way.x) < 1e-12 && Math.abs(row[1] / l - way.y) < 1e-12 && Math.abs(row[2] / l - way.z) < 1e-12, "and so the direction in the world the camera sees it in");
    } finally {
      AIR.tables = kept;
      (SKY_AT_LOAD as { ours: boolean }).ours = mode;
    }
  }
  const terms = haze.slice(haze.indexOf('function airTo('), haze.indexOf('export function airTerms('));
  const past = terms.indexOf('If(dist.greaterThan(HAZE_REACH_M), () => {');
  ok(past > 0 && terms.indexOf('tables.hazeAt(') > 0 && terms.indexOf('tables.hazeAt(') < past && ['tables.skyShade(ndc, shafts)', 'skyInShade(tables, way, gone, h.rgb)', 'tables.skyRadiance(way)', 'airBeyond('].every((s) => terms.indexOf(s) > past) && (terms.match(/\bIf\(/g) ?? []).length === 1, "what is near is worked out from the volume alone, and the sky's tables are read only for what stands past its reach");
  ok((haze.match(/\bairTo\(/g) ?? []).length === 3 && haze.includes('const h = airTo(tables, ndc, dist, ') && haze.includes(", true, `swgHaze${tag}`, ask.shafts);") && haze.includes(", !solid, 'swgSeeAir');"), 'by one rule for the solids, the clouds and what is see-through');
  ok(haze.slice(haze.indexOf('export function hazeTermsGraph(')).indexOf('airTerms(') > 0, "the half mode's terms are the full mode's own arithmetic (`airTerms`)");
  const sky = text('src/sky/air/airSky.ts');
  const skyBody = sky.slice(sky.indexOf('m.colorNode = Fn(() => {'));
  ok(skyBody.indexOf('tables.skyRadiance(d)') < skyBody.indexOf('disc(') && skyBody.indexOf('tables.transmittanceToSpace(d)') < skyBody.indexOf('disc('), "our sky reads the air's tables at the top of its colour");
  ok(!/smoothstep\(dayAt, nightAt/.test(sky), "the night floor's step has its edges in rising order, as WGSL asks");
}

// ---------------------------------------------------------------- 10. the haze pass over a stand-in renderer
{
  const target = sceneTarget(64, 36, true);
  const drawn: string[] = [];
  const r: Any = {
    reversedDepthBuffer: true,
    setRenderTarget(t: Any) {
      drawn.push(`target:${t === null ? 'canvas' : t.texture.name}`);
    },
    render(mesh: Any) {
      drawn.push(`draw:${mesh.material.name}`);
    },
  };
  const pass = new GpuHazePass(r, target);
  const ctx: Any = { renderer: r, near: 0.05, far: 9000, inside: false, space: false, tanHalfFov: new THREE.Vector2(0.9, 0.5), camera: new THREE.PerspectiveCamera(), settings: { godRays: true, rayStrength: 1 } };
  ctx.camera.rotation.set(0.3, 1.1, 0);
  ctx.camera.updateMatrixWorld();
  ok(pass.enabled(ctx) && pass.reason(ctx) === null, 'the pass draws over a scene target with the layer');
  pass.prepare(ctx);
  const inp = { width: 64, height: 36, texture: new THREE.Texture() } as Any;
  const out = { texture: { name: 'fx.b' } } as Any;
  ok(pass.render(ctx, inp, out) === true && drawn.join() === 'target:fx.b,draw:fx.gpu.haze.plain', "with no air's tables it lays the layer back alone, into the next buffer");
  const items = pass.materials();
  ok(items.length === 1 && items[0].where === 'target', 'and asks the warm-up for the plain graph alone');
  const kept = AIR.tables;
  AIR.tables = standInTables();
  AIR.frame.on = true;
  try {
    const items2 = pass.materials();
    ok(items2.length === 4 && items2[1].material.name === 'fx.gpu.haze', "once the air's tables exist the warm-up's ask builds the air's graphs too, behind its screen");
    drawn.length = 0;
    pass.prepare(ctx);
    pass.render(ctx, inp, out);
    ok(drawn.join() === 'target:fx.b,draw:fx.gpu.haze', 'and the frame draws it');
    const m = new THREE.Matrix3().setFromMatrix4(ctx.camera.matrixWorld);
    const p = (pass as Any).inputs as HazeInputs;
    ok(p.p0.x === 0.05 && p.p0.y === 9000 && p.p0.z === 0 && p.p0.w === 1 && p.p1.x === 0.9 && p.p1.y === 0.5 && p.p1.z === 64 && p.p1.w === 36 && p.turn.equals(m) && p.input.value === inp.texture, "it writes the frame's near, far, the building and the air's word, the view's extents, the scene's size and the camera's turn");
    drawn.length = 0;
    ctx.space = true;
    pass.prepare(ctx);
    pass.render(ctx, inp, out);
    ok(drawn.join() === 'target:fx.b,draw:fx.gpu.haze.plain', 'in space no air: the layer laid back alone');
    ctx.space = false;
    // The half mode (the Graphics page's Haze detail at Half, the Low tier's): the terms at half the scene's size first, into
    // their own picture, then laid on into the next buffer; a pixel while the full mode draws.
    const items3 = pass.materials();
    ok(items3.length === 4 && items3[2].material.name === 'fx.gpu.haze.terms' && items3[2].into === (pass as Any).terms.target && items3[3].material.name === 'fx.gpu.haze.half', 'both modes are warmed whichever draws: the terms against their own picture, the lay-on against a chain buffer');
    pass.setSize(64, 36, { hazeResolution: 0.5 } as Any);
    drawn.length = 0;
    pass.prepare(ctx);
    pass.render(ctx, inp, out);
    const tt = (pass as Any).terms.target as THREE.RenderTarget;
    ok(drawn.join() === 'target:fx.gpu.haze.terms,draw:fx.gpu.haze.terms,target:fx.b,draw:fx.gpu.haze.half' && tt.width === 32 && tt.height === 18, `at Half the terms are drawn at half the scene's size (${tt.width} by ${tt.height}) and laid on`);
    pass.setSize(64, 36, { hazeResolution: 1 } as Any);
    ok(tt.width === 1 && tt.height === 1, 'at Full the terms\' picture stands at a pixel');
  } finally {
    AIR.tables = kept;
    AIR.frame.on = false;
  }
  ok(HAZE_PASS.stands, 'while a haze pass stands the air is told so, and keeps what the shade takes off the sky for it');
  const none = new GpuHazePass(r, sceneTarget(8, 8, false));
  ok(!none.enabled(ctx) && /no see-through layer/.test(none.reason(ctx) ?? ''), 'over a scene target with no layer the pass draws nothing and says why');
  // The chain made again: the new pass stands before the old one is let go.
  const next = new GpuHazePass(r, target);
  pass.dispose();
  ok(HAZE_PASS.stands, 'and still while the chain is made again');
  next.dispose();
  ok(!HAZE_PASS.stands, 'with the last let go, or over a target that has no layer, nothing would take it off, and nothing is kept');
  none.dispose();
}

console.log(`\nskyDraw: ${passed} checks passed`);
