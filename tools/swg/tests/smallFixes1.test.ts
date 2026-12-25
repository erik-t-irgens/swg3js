// Small fixes 1 (A:\swg3js\port\pass3-design\small-fixes\FIXES-1.md), the game's own code under node, each item at its dials'
// starts and at their other values held to what the brief asks:
//   1. the see-through light (`src/world/seeThrough.ts`): at the start one at noon, darker at dusk and darker still at midnight;
//      its reference rebuilt by the air's twin, one at the reference noon to the bit, darker at night by the light's own ratio,
//      the eye's make-up by its own curve and the eye's glow dial, the floor, exactly one with no light to read; the glow names;
//      the particles' and the kick-up's lines; the particles' program's code untouched (the particles' own fill run with the
//      light is `seeThroughAlloc.test.ts`');
//   2. the night flare's numbers from the brightest body (`flareSources.ts`, `skyMotion.ts`): the disc the sky draws and the
//      moon slot's glow grown with the body, a wide one a veil; with no applied system SWG's moon, to a hash of the code that
//      knew no other; the flare pass's veil in both its programs' texts;
//   3. the town glow's dome (`cityGlow.ts`, `nightGpu.ts`): off, today's numbers to a hash of the code before; its shape at
//      0.5, 2 and 10 km; the overhead share; the card's selects;
//   4. the haze's test dials (`hazeTest.ts`, `airTables.ts`): their starts are today's constants to the bit, held to their
//      ranges, split off the worlds' dials; the compute reads them where the literals stood;
//   5. the textures' brightness (`albedoMath.ts`): the sRGB curve, the mean of decoded texels, the albedo, kinds, bands.
//   node tools/swg/tests/smallFixes1.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import ts from 'typescript';
import { F, LUMA_B, LUMA_G, LUMA_R, setVisibility, worldRecord } from '../../../src/sky/air/airParams.ts';
import { AIR_LIGHT, AirTwin, DEPTH_FLOATS, MOON_SHARE, PSI_FLOATS, TATOOINE_NOON_ELEVATION, buildDepthTable, buildPsiTable, sceneUnits, writeTwinLighting } from '../../../src/sky/air/airTwin.ts';
import { AIR_SIZES, HAZE_SUB, makeAirFrame } from '../../../src/sky/air/airApi.ts';
import { EYE_TUNE, OFF_MEAN, targetStops } from '../../../src/sky/exposure/eyeMath.ts';
import { SEE_THROUGH, SEE_THROUGH_GLOW, SEE_THROUGH_IN, SEE_THROUGH_REF, SEE_THROUGH_REF_LUM, seeThroughFrame, seeThroughGlows, tuneSeeThroughGlow } from '../../../src/world/seeThrough.ts';
import { AIR_TUNE, tuneAir } from '../../../src/world/volumetrics/airTune.ts';
import { evaluateArgs } from '../../../src/ui/debugModel.ts';
import { AIR_DIALS } from '../../../src/world/volumetrics/airDials.ts';
import { newKickLight } from '../../../src/world/volumetrics/airParticles.ts';
import { AIR_FLARE_IN, FLARE_SEEN, airFlareDiscs, airFlareLights } from '../../../src/sky/night/flareSources.ts';
import { bodyDiscRadius } from '../../../src/core/fx/flareMath.ts';
import { FLARE_AIR, NIGHT_TUNE, NIGHT_TUNE_RANGE, nightDialSet } from '../../../src/sky/night/nightTune.ts';
import { CityGlow, GLOW_OVERHEAD, glowToward } from '../../../src/sky/night/cityGlow.ts';
import { HAZE_GRIDS, HAZE_TEST, HAZE_TEST_STATE, hazeTestAtStart, hazeTestInto, hazeTestWords, tuneHazeTest } from '../../../src/sky/air/hazeTest.ts';
import { hazeTestGroup, skyAirArgument } from '../../../src/sky/air/airDials.ts';
import { ALBEDO_BANDS, albedoBand, albedoKindOf, albedoOf, albedoVerdict, baseColourInto, meanLinearInto, srgbByteToLinear } from '../../../src/world/albedoMath.ts';
import { DOME_CENTRE, DOME_TOWNS, MOS_EISLEY, codeOf, domeNumbers, flareNumbers, numbersHash, textHash } from './smallFixes1Cases.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const text = (p: string): string => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const rel = (a: number, b: number): number => Math.abs(a - b) / Math.max(Math.abs(b), 1e-300);
const lum = (r: number, g: number, b: number): number => LUMA_R * r + LUMA_G * g + LUMA_B * b;
const DEG = Math.PI / 180;

/**
 * The hashes of the code before the change (`c2016/rebuild-w5`, 4251bee), recorded by running `smallFixes1Cases.ts` over a
 * pristine archive of it (`A:\swg3js\port\scratch\small-fixes-1\t\record-base.mts`, its log `logs\record-base.out.txt`).
 */
const BASE = {
  flare: 'b137e53a473bdfa2ef3291ce00c3bf4ceea710a91fa3020609dfcb664f4ddb63',
  dome: '1e9c7434db88b5e2258609cfb173a0f4a029da8b7721d8786cb963a668241062',
  gpuProgramsCode: '57efc1d928749a154dd7f45a94f18a5b3338e554518b0cf6a33c75ab85903155',
};

// ---------------------------------------------------------------- the air's twin at a clear Tatooine noon and a moonlit night
const rec = worldRecord('tatooine');
setVisibility(rec, 40);
const depth = new Float64Array(DEPTH_FLOATS);
buildDepthTable(rec, depth);
const psi = new Float64Array(PSI_FLOATS);
buildPsiTable(rec, depth, psi);
const K = sceneUnits();
const blank = () => {
  const c = (r = 0, g = 0, b = 0) => ({ r, g, b });
  return { main: c(), mainScale: 0, ambient: c(), ambientScale: 0, bounce: c(), bounceScale: 0, fill: c(), fillScale: 0, fog: c(), fogDensity: 0 };
};
/** The twin's lighting fields with the sun `sunDeg` up (and the moon opposite, or `moonDeg` up at night). */
function twinLighting(sunDeg: number, moonDeg: number, night: boolean): ReturnType<typeof blank> {
  const tw = new AirTwin();
  tw.useDepth(depth);
  tw.useRecord(rec, psi);
  for (let k = 0; k < 3; k++) {
    tw.sunTop[k] = rec[F.sunR + k] * rec[F.sunStrength] * K;
    tw.moonTop[k] = tw.sunTop[k] * MOON_SHARE;
  }
  const s = sunDeg * DEG;
  const m = moonDeg * DEG;
  tw.inp.set([Math.cos(s), Math.sin(s), 0, -Math.cos(m), Math.sin(m), 0, 0, -1, 0, 0.01]);
  tw.sun2 = false;
  tw.frame();
  (tw as unknown as { sumNow(): void }).sumNow();
  tw.out.night = night;
  const L = blank();
  writeTwinLighting(tw.out, blank(), L);
  return L;
}
/** The see-through light's inputs from lighting fields, as `world.ts`' `writeSeeThrough` writes them. */
function inputs(L: ReturnType<typeof blank>, lightY: number, overcast: number, floor: number): void {
  const i = SEE_THROUGH_IN;
  i.floor = floor;
  i.none = false;
  i.ambient[0] = L.ambient.r;
  i.ambient[1] = L.ambient.g;
  i.ambient[2] = L.ambient.b;
  i.ambientScale = L.ambientScale;
  i.main[0] = L.main.r;
  i.main[1] = L.main.g;
  i.main[2] = L.main.b;
  i.mainScale = L.mainScale;
  i.lightY = lightY;
  i.overcast = overcast;
  i.upTo = AIR_TUNE.rain.sunUpTo;
}

// ---------------------------------------------------------------- 1. the see-through light
{
  const noon = twinLighting(TATOOINE_NOON_ELEVATION / DEG, -TATOOINE_NOON_ELEVATION / DEG, false);
  const ka = noon.ambientScale * AIR_LIGHT.ambient;
  const km = noon.mainScale * AIR_LIGHT.main;
  const want = [noon.ambient.r * ka + noon.main.r * km, noon.ambient.g * ka + noon.main.g * km, noon.ambient.b * ka + noon.main.b * km];
  ok(want.every((v, k) => rel(v, SEE_THROUGH_REF[k]) < 1e-9), `the reference is the twin's own clear Tatooine noon in the scene's light units, the sky's light above and the sun's (${want.map((v) => v.toFixed(5)).join(', ')})`);
  ok(Math.abs(lum(km * noon.main.r, km * noon.main.g, km * noon.main.b) - 1.903) < 0.02, `its sun is today's noon key light (${lum(km * noon.main.r, km * noon.main.g, km * noon.main.b).toFixed(4)} against 1.903, the twin's own 1%)`);
  ok(Object.keys(AIR_TUNE.seeThrough).join() === 'floor' && AIR_TUNE.seeThrough.floor === 0, 'the light has no switch: its one number is the floor, none to start');

  // The game's own start (nothing moved) at noon, at dusk and at midnight, on the very function the frame runs: the light acts at
  // each, noon as painted, then darker and darker, never white and never gone.
  const shown = (L: ReturnType<typeof blank>, lightY: number): { weather: number; alpha: number; on: boolean } => {
    inputs(L, lightY, 0, AIR_TUNE.seeThrough.floor);
    seeThroughFrame();
    // As the eye shows them: the weather's quads take the eye's make-up besides (`eye`), the alpha quads carry it already.
    return { weather: lum(SEE_THROUGH.weather[0], SEE_THROUGH.weather[1], SEE_THROUGH.weather[2]) * SEE_THROUGH.eye, alpha: lum(SEE_THROUGH.alpha[0], SEE_THROUGH.alpha[1], SEE_THROUGH.alpha[2]), on: SEE_THROUGH.on };
  };
  const atNoon = shown(noon, Math.sin(TATOOINE_NOON_ELEVATION));
  const atDusk = shown(twinLighting(3, -3, false), Math.sin(3 * DEG));
  const atMidnight = shown(twinLighting(-60, 60, true), Math.sin(60 * DEG));
  ok(atNoon.on && atDusk.on && atMidnight.on && Math.abs(atNoon.weather - 1) < 1e-9 && Math.abs(atNoon.alpha - 1) < 1e-9, 'at the start the light acts by day and by night, and a clear noon shows rain, dust and smoke exactly as painted');
  ok([atDusk, atMidnight].every((v) => v.weather < 1 && v.alpha < 1 && v.weather > 1e-3 && Math.abs(v.weather - v.alpha) < 1e-9) && atMidnight.weather < atDusk.weather, `as the eye shows them, of their noon look: dusk ${(atDusk.weather * 100).toFixed(1)}%, a moonlit midnight ${(atMidnight.weather * 100).toFixed(1)}%, rain and smoke alike: dim, not white and not gone`);

  // Nothing to read: exactly one, whatever the light and the floor.
  inputs(twinLighting(-30, 45, true), -0.5, 0.7, 0.03);
  SEE_THROUGH_IN.none = true;
  seeThroughFrame();
  ok(!SEE_THROUGH.on && [...SEE_THROUGH.weather, ...SEE_THROUGH.alpha].every((v) => Object.is(v, 1)) && SEE_THROUGH.share === 1 && SEE_THROUGH.eye === 1, 'with no lighting fields (a space zone, the procedural dome) both answers are exactly one, under a floor too, so the particles multiply by nothing');

  // Exactly one at the reference light: the sky's light alone, its unit taken out, standing at the reference.
  SEE_THROUGH_IN.none = false;
  for (let k = 0; k < 3; k++) SEE_THROUGH_IN.ambient[k] = SEE_THROUGH_REF[k];
  SEE_THROUGH_IN.ambientScale = 1 / AIR_LIGHT.ambient;
  SEE_THROUGH_IN.mainScale = 0;
  SEE_THROUGH_IN.floor = 0;
  ok((1 / AIR_LIGHT.ambient) * AIR_LIGHT.ambient === 1, 'the test\'s own light lands on the reference exactly (its unit\'s inverse times it is one)');
  seeThroughFrame();
  ok(SEE_THROUGH.on && [...SEE_THROUGH.weather, ...SEE_THROUGH.alpha].every((v) => v === 1) && SEE_THROUGH.eye === 1 && SEE_THROUGH.share === 1, 'at the reference light: both answers exactly one, the eye\'s make-up exactly one (the noon look kept by construction)');

  // The twin's own noon: one to the double's last bits.
  inputs(noon, Math.sin(TATOOINE_NOON_ELEVATION), 0, 0);
  seeThroughFrame();
  ok([...SEE_THROUGH.weather, ...SEE_THROUGH.alpha].every((v) => Math.abs(v - 1) < 1e-12), `at the twin's clear Tatooine noon: one (${[...SEE_THROUGH.weather].map((v) => v.toFixed(15)).join(', ')})`);
  // The floor does not bind at noon.
  inputs(noon, Math.sin(TATOOINE_NOON_ELEVATION), 0, 0.05);
  seeThroughFrame();
  ok([...SEE_THROUGH.weather, ...SEE_THROUGH.alpha].every((v) => Math.abs(v - 1) < 1e-12), 'the floor at its highest changes nothing at noon');

  // A moonlit night: darker by the light's own ratio, channel by channel.
  const night = twinLighting(-30, 45, true);
  inputs(night, Math.sin(45 * DEG), 0, 0);
  seeThroughFrame();
  const t = Math.min(1, Math.sin(45 * DEG) / AIR_TUNE.rain.sunUpTo);
  const up = t * t * (3 - 2 * t);
  const kn = night.mainScale * AIR_LIGHT.main * up;
  const kan = night.ambientScale * AIR_LIGHT.ambient;
  const c = [night.ambient.r * kan + night.main.r * kn, night.ambient.g * kan + night.main.g * kn, night.ambient.b * kan + night.main.b * kn];
  const ratio = c.map((v, k) => v / SEE_THROUGH_REF[k]);
  ok(SEE_THROUGH.weather.every((v, k) => rel(v, ratio[k]) < 1e-12), `at a moonlit night the weather's quads take the night's light over the noon's, channel by channel (${[...SEE_THROUGH.weather].map((v) => v.toExponential(3)).join(', ')})`);
  const share = lum(c[0], c[1], c[2]) / SEE_THROUGH_REF_LUM;
  ok(rel(SEE_THROUGH.share, share) < 1e-12 && share < 1e-4 && share > 1e-8, `its light is ${share.toExponential(2)} of noon's (${Math.log2(1 / share).toFixed(1)} stops darker)`);
  const eye = Math.pow(2, targetStops(Math.log2(lum(c[0], c[1], c[2]) * OFF_MEAN)) - targetStops(Math.log2(SEE_THROUGH_REF_LUM * OFF_MEAN)));
  ok(rel(SEE_THROUGH.eye, eye) < 1e-12 && SEE_THROUGH.alpha.every((v, k) => rel(v, ratio[k] * eye) < 1e-12), `the alpha quads (their program cancels the eye) take it times the eye's own make-up for that light by its curve (${eye.toExponential(2)}: the night shows ${Math.log2(1 / (share * eye)).toFixed(1)} stops under noon's look, as a lit surface does)`);
  ok(share * eye < 0.5 && share * eye > 1e-3, 'so night smoke is dim, not white and not gone');
  // The eye's glow dial below one: the alpha quads' program takes only that share of the eye's stops back off, so their
  // make-up is only that share, and they show at the lit surface's ratio to noon still.
  EYE_TUNE.glow = 0.5;
  const kept = Math.sqrt(eye); // the half of the eye's make-up their program keeps
  inputs(night, Math.sin(45 * DEG), 0, 0);
  seeThroughFrame();
  const alphaHalf = [...SEE_THROUGH.alpha];
  const shownHalf = alphaHalf.map((v, k) => (v * kept) / (ratio[k] * eye));
  inputs(night, Math.sin(45 * DEG), 0, 0.02);
  seeThroughFrame();
  const floored = [...SEE_THROUGH.alpha];
  EYE_TUNE.glow = 1;
  ok(shownHalf.every((v) => Math.abs(v - 1) < 1e-9) && floored.every((v, k) => rel(v, Math.max(alphaHalf[k], 0.02 / kept)) < 1e-9), `at the eye's glow 0.5 the alpha quads take half the make-up (their program keeps the other half), so they show at the night's ratio to noon as a lit surface does (${shownHalf.map((v) => v.toFixed(9)).join(', ')}), and the floor stands over the half they keep`);
  // The floor, as the eye shows it.
  inputs(night, Math.sin(45 * DEG), 0, 0.02);
  seeThroughFrame();
  ok(SEE_THROUGH.alpha.every((v) => v >= 0.02 - 1e-15) && SEE_THROUGH.weather.every((v) => v >= 0.02 / SEE_THROUGH.eye - 1e-18), `the floor keeps 0.02 of the noon look as the eye shows it: the alpha quads at least 0.02, the weather's at least 0.02 over the eye's make-up`);
  // The overcast takes the main light out, as the rain's own colour does.
  inputs(noon, Math.sin(TATOOINE_NOON_ELEVATION), 1, 0);
  seeThroughFrame();
  const amb = [noon.ambient.r * ka, noon.ambient.g * ka, noon.ambient.b * ka];
  ok(SEE_THROUGH.weather.every((v, k) => rel(v, amb[k] / SEE_THROUGH_REF[k]) < 1e-12), `under a full overcast at noon the sky's light alone (${(lum(amb[0], amb[1], amb[2]) / SEE_THROUGH_REF_LUM).toFixed(3)} of noon's)`);

  // The glow names.
  ok(seeThroughGlows('shader/pt_fire_flame.sht') && seeThroughGlows('particles/glow_blue.png') && !seeThroughGlows('shader/pt_smoke_fire.sht') && !seeThroughGlows('shader/pt_dust_puff.sht') && !seeThroughGlows(null), 'an alpha effect named as a glow keeps its glow; one that names smoke or dust takes the light');
  const keepGlow = ['pt_glow_flash', 'pt_muzzle_flash_glow', 'pt_lava_splash', 'pt_spark_crash', 'pt_lightning_flash', 'pt_laser_slash', 'pt_fire_terrain', 'pt_energy_drain', 'shader/pt_campfire01.sht'];
  const takeLight = ['pt_ash_glow', 'pt_fire_ashes', 'pt_smoking_fire', 'pt_fire_smoke2', 'pt_sandstorm_glow', 'pt_raindrop_spark'];
  ok(keepGlow.every((n) => seeThroughGlows(n)) && takeLight.every((n) => !seeThroughGlows(n)), `a "not" word counts only at the start of the name's own words: ${keepGlow.join(', ')} keep their glow ("ash" is not in flash, "rain" not in terrain); ${takeLight.join(', ')} take the light`);
  const was = { words: [...SEE_THROUGH_GLOW.words], not: [...SEE_THROUGH_GLOW.not], version: SEE_THROUGH_GLOW.version };
  const said = tuneSeeThroughGlow({ glow: ['Plasma'], not: 'x' as Any });
  ok(SEE_THROUGH_GLOW.words.join() === 'plasma' && said.some((s) => /not: a list/.test(s)) && SEE_THROUGH_GLOW.version === was.version + 1 && seeThroughGlows('PT_PLASMA_BALL') && !seeThroughGlows('pt_fire'), 'the console replaces a list (lower case), refuses what is not one, and moves the version an emitter\'s kept choice is read again at');
  tuneSeeThroughGlow({ glow: 'shipped', not: 'shipped' });
  ok(SEE_THROUGH_GLOW.words.join() === was.words.join() && SEE_THROUGH_GLOW.not.join() === was.not.join() && SEE_THROUGH_GLOW.version === was.version + 2, "`'shipped'` puts each list back as the game ships it");

  // The particles' and the world's lines (what only the game hands over, pinned as text; the rule itself is run through the
  // particles' own fill by `seeThroughAlloc.test.ts`).
  const P = text('src/world/particles.ts');
  const fill = P.indexOf('if (on && seeTakeOf(weather, b.blend, e.solid, e.handle.contained || e.frame !== null, e, quad.texture) < SEE_PAINTED) {');
  const lerp = P.indexOf('if (d.timeOfDayColor > 0) tmpColor.lerp(this.fogColor, d.timeOfDayColor);');
  const ramp = P.indexOf('rampColor(d.particle.color, d.particle.color.sample === 1 ? p.r3 : t, tmpColor);');
  ok(ramp > 0 && fill > ramp && lerp > fill && P.slice(fill, lerp).includes('tmpColor.r *= kl[0];') && P.includes('const kl = weather ? SEE_THROUGH.weather : SEE_THROUGH.alpha;'), "particles.ts: each quad by the one rule (`seeTakeOf`), its painted colour lit before its time-of-day share of the fog's colour; with no light to read (`on` false) nothing is");
  ok(P.includes('const sl = on && seeTakeOf(weather, b.blend, false, s.handle.contained || s.handle.frame !== null, s, tex) < SEE_PAINTED;') && (P.match(/SEE_TAKES\[seeTakeOf\(/g) ?? []).length === 2, "particles.ts: a ribbon by the same rule, and the console's list (quads and ribbons) asks that rule too");
  const W = text('src/world/world.ts');
  ok(/if \(L\) \{\n\s+k\.ambient\.value\.copy\(L\.ambient\)\.multiplyScalar\(L\.ambientScale\);\n\s+k\.sunColour\.value\.multiplyScalar\(L\.mainScale\);/.test(W), "world.ts: the kick-up dust's ambient and sun take the lighting fields' own scales, as the rain's colour does");
  // The same method run, a night and then a world with no sky to read: the light a new record has, not the night left in it.
  const method = /^ {2}private (writeKickLight\([\s\S]*?\n {2}\}\n)/m.exec(W)![1];
  const Kicked = new Function(`return ${ts.transpileModule(`(class { ${method} })`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText}`)() as new () => Any;
  const kick = newKickLight();
  const kicked = (L: ReturnType<typeof blank> | null, up: number): number => {
    const w = Object.assign(new Kicked(), { sun: { position: new THREE.Vector3(0, 1, 0), target: { position: new THREE.Vector3() }, color: new THREE.Color(1, 1, 1) }, planet: { space: false }, day: { sunDir: { y: up }, daylight: up > 0 ? 1 : 0 }, swgSky: L ? { lighting: L } : null });
    w.writeKickLight({ kickLight: kick });
    return lum(kick.ambient.value.r, kick.ambient.value.g, kick.ambient.value.b);
  };
  const byNight = kicked(night, -0.5);
  const noSky = kicked(null, 0.9);
  ok(byNight < 1e-3 && kick.ambient.value.equals(newKickLight().ambient.value) && kick.sunColour.value.r === 1, `world.ts: the kick-up dust is dark by night (${byNight.toExponential(1)}), and a world with no sky after it has the light a new record has (${noSky.toFixed(2)})`);
  ok(/updateCardLight\(L\.card, this\.day\.lightDir, 0\);\n(?:\s*\/\/[^\n]*\n)*\s+this\.writeSeeThrough\(L\);\n {2}\}/.test(W) && W.includes('this.writeSeeThrough(null);'), "world.ts: the light is worked from the very fields the lights are made from, once a frame, and answers one with none");
  // The particles' programs (gpuPrograms.ts): a comment changed, no code.
  ok((await textHash(codeOf(text('src/core/gpu/gpuPrograms.ts')))) === BASE.gpuProgramsCode, "gpuPrograms.ts: its code (comments out) is the code before the change's to the byte: no particle program changes");
  const set = AIR_DIALS.groups.find((g) => g.dials.some((d) => d.key === 'tune.seeThrough.floor'))!;
  const floor = set.dials.find((d) => d.key === 'tune.seeThrough.floor') as Any;
  ok(set.dials.length === 1 && floor.get() === 0 && AIR_DIALS.shipped.get('tune.seeThrough.floor') === 0, `the floor is the group's one dial in the air's set ("${set.title}"), none to start`);
  // Read in the game on Naboo's clouded midnight, the light alone leaves the rain 0.11 of its painted look: the slider goes well past it.
  const READ_AT_NIGHT = 0.11;
  inputs(night, Math.sin(45 * DEG), 0, floor.max);
  seeThroughFrame();
  ok(floor.max >= 4 * READ_AT_NIGHT && SEE_THROUGH.alpha.every((v) => Math.abs(v - floor.max) < 1e-12), `and its top (${floor.max} of noon) lifts a night's rain and dust well above the ${READ_AT_NIGHT} they show with none`);
  // The owner's pinned line for the light, from before it was on for everyone: a word, nothing thrown, nothing moved.
  const pin = evaluateArgs('{ tune: { seeThrough: { lit: 1 } } }');
  const word = tuneAir(((pin.ok ? pin.args[0] : {}) as { tune: Any }).tune).notes;
  ok(pin.ok && word.join() === 'air: no number "seeThrough.lit"' && Object.keys(AIR_TUNE.seeThrough).join() === 'floor', `a pinned line naming the switch is answered with a word (${word.join('; ')})`);
}

// ---------------------------------------------------------------- 2. the night flare's numbers
{
  const m = { airFlareLights, airFlareDiscs, AIR_FLARE_IN, FLARE_SEEN, makeAirFrame };
  ok(Object.keys(FLARE_AIR).join() === 'moonWeight,seenFrom,seenTo,maxDeg' && Object.keys(NIGHT_TUNE_RANGE.flare).join() === Object.keys(FLARE_AIR).join() && FLARE_AIR.maxDeg === 6, 'the flare has no switch between the body and SWG\'s moon; the veil threshold at the handoff\'s 6 degrees');
  // With no applied system the world has no night body of its own (`nightSizeDeg` 0): SWG's moon.
  ok((await numbersHash(flareNumbers(m, THREE))) === BASE.flare, 'with no applied system every number of both slots and the seen gate over a day and a night on three worlds is what the code gave when it knew SWG\'s moon alone, to a hash of it');
  const f = makeAirFrame();
  const out = [0, 1].map(() => ({ dir: new THREE.Vector3(0, 1, 0), color: new THREE.Color(1, 1, 1), alpha: 0, discRadius: 0, glowRadius: 0, weight: 0, star: false, skyDistance: Infinity, veil: 0 }));
  const d = airFlareDiscs('tatooine', { size: 0.6, glowSize: 1.2 }, { size: 0.4, glowSize: 0 });
  const night = (): void => {
    f.sunDir.set(0, -0.8, -0.6);
    f.moonDir.set(0, 0.8, 0.6);
    f.lightDir.copy(f.moonDir);
    f.moonHere.setRGB(2e-6, 2e-6, 2.2e-6);
    f.sun2 = false;
  };
  night();
  f.nightShare = 1;
  f.nightSizeDeg = 0;
  airFlareLights(out, f, d);
  const today = { disc: out[0].discRadius, glow: out[0].glowRadius, seen: FLARE_SEEN.radiance[0] };
  ok(today.disc === d.moonRadius && today.glow === d.moonGlow && out[0].veil === 0, "with no applied system (no body of its own): SWG's moon slot, no veil");
  // The disc the system gives a moon or a giant of a square `deg` across: its whole square (`skyMotion.ts`' item `discFill`, 1),
  // handed to the frame as `nightDiscFill`.
  f.nightDiscFill = 1;
  const drawn = (deg: number): number => Math.atan(Math.tan((deg * DEG) / 2) * f.nightDiscFill);
  // A body the size of SWG's moon slot (its square of size 0.4 seen 3 m out), all the night's light: its own disc, the moon
  // slot's glow, and its light over that disc.
  const moonSquare = (2 * Math.atan(0.4 / 3)) / DEG;
  f.nightSizeDeg = moonSquare;
  f.nightShare = 1;
  airFlareLights(out, f, d);
  const moon = { disc: out[0].discRadius, glow: out[0].glowRadius, seen: FLARE_SEEN.radiance[0], veil: out[0].veil };
  ok(rel(moon.disc, drawn(moonSquare)) < 1e-12 && rel(moon.glow, today.glow) < 1e-12 && rel(moon.seen, (today.seen * today.disc * today.disc) / (moon.disc * moon.disc)) < 1e-12 && moon.veil === 1, `a body the size of SWG's moon (${moonSquare.toFixed(2)} degrees) with all the light: its own disc (${((2 * moon.disc) / DEG).toFixed(2)} degrees across, not a sun sprite's ${((2 * today.disc) / DEG).toFixed(2)}), the moon slot's glow, its seen light ${(today.seen / moon.seen).toFixed(1)} times fainter than SWG's slot reads it, and wider than 6 degrees: a veil`);
  // Its own share of the light: the seen light by it.
  f.nightShare = 0.25;
  airFlareLights(out, f, d);
  ok(rel(FLARE_SEEN.radiance[0], moon.seen * 0.25) < 1e-12, 'its own share of the night\'s light (a quarter here): the seen gate reads a quarter');
  // The disc is the frame's share of the square, whatever the system says it is.
  f.nightShare = 1;
  f.nightDiscFill = 0.5;
  airFlareLights(out, f, d);
  const atHalf = out[0].discRadius;
  f.nightDiscFill = 1;
  f.nightSizeDeg = 4.1;
  airFlareLights(out, f, d);
  const small41 = out[0].discRadius;
  ok(rel(atHalf, Math.atan(Math.tan((moonSquare * DEG) / 2) * 0.5)) < 1e-12 && atHalf === bodyDiscRadius(moonSquare, 0.5) && small41 === bodyDiscRadius(4.1, 1), "the disc is the share of the square the frame hands in (`nightDiscFill`, the system's own for the body), to the bit the rule the clouds' lit part takes (`bodyDiscRadius`)");
  const SM0 = text('src/sky/system/skyMotion.ts');
  ok(SM0.includes('this.nightDiscFill = best >= 0 ? this.items[best].discFill : 1;') && SM0.includes('discFill: star ? DISC_FILL : 1,') && text('src/sky/air/airRun.ts').includes('f.nightDiscFill = mo.nightDiscFill;'), "skyMotion.ts: the brightest body's disc share is its item's (a star's sprite share, a moon's or a giant's whole card), carried by the air's frame");
  // A small moon (Endor's second, 4.1 degrees) flares whole; a giant (74.4) as a veil only, its disc its own.
  f.nightSizeDeg = 4.1;
  airFlareLights(out, f, d);
  const small = { disc: out[0].discRadius, veil: out[0].veil, glow: out[0].glowRadius };
  f.nightSizeDeg = 74.4;
  airFlareLights(out, f, d);
  const giantDisc = drawn(74.4);
  ok(small.veil === 0 && rel(small.disc, drawn(4.1)) < 1e-12 && rel(small.glow, (today.glow * Math.tan(2.05 * DEG)) / (0.4 / 3)) < 1e-9 && out[0].veil === 1 && rel(out[0].discRadius, giantDisc) < 1e-12, `a 4.1-degree moon flares whole (disc ${(2 * small.disc / DEG).toFixed(2)} degrees across, its glow the moon slot's grown with its square); a 74.4-degree giant (disc ${(2 * giantDisc / DEG).toFixed(1)} across, over 6) as a veil only`);
  ok(rel(FLARE_SEEN.radiance[0], (today.seen * today.disc * today.disc) / (giantDisc * giantDisc)) < 1e-9 && FLARE_SEEN.radiance[0] < today.seen / 100, `the giant's seen light is its light over its own drawn disc: ${(today.seen / FLARE_SEEN.radiance[0]).toFixed(0)} times fainter than SWG's moon slot gave the same light`);
  // The threshold is the dial: a 10-degree body's disc flares whole under 10.5 and as a veil over 9.5.
  f.nightSizeDeg = 10;
  FLARE_AIR.maxDeg = 10.5;
  airFlareLights(out, f, d);
  const at105 = out[0].veil;
  FLARE_AIR.maxDeg = 9.5;
  airFlareLights(out, f, d);
  ok(at105 === 0 && out[0].veil === 1, `the threshold is the dial: a 10-degree body's ${((2 * drawn(10)) / DEG).toFixed(2)}-degree disc flares whole under 10.5 and as a veil over 9.5`);
  FLARE_AIR.maxDeg = 6;
  // By day the sun's slot never reads the body.
  f.sunDir.set(0, 0.8, -0.6);
  f.lightDir.copy(f.sunDir);
  f.moonDir.set(0, -0.8, 0.6);
  airFlareLights(out, f, d);
  ok(out[0].discRadius === d.sunRadius && out[0].veil === 0, "by day the sun's slot is the sun's, whatever body is lit");
  // The night body's own numbers in the sky's motion and the air's frame.
  const SM = text('src/sky/system/skyMotion.ts');
  ok(SM.includes('this.nightShare = bestOwn;') && SM.includes('this.nightSizeDeg = best >= 0 ? this.sizeNow[best] : 0;') && /bestL = seen;\n\s+best = j;\n\s+bestOwn = l;/.test(SM), "skyMotion.ts: the brightest body's own light (not times its height) and its drawn size now, beside the sum");
  const AR = text('src/sky/air/airRun.ts');
  ok(AR.includes('f.nightShare = mo.nightShare / mo.moonShare;') && AR.includes('f.nightShare = 1;\n      f.nightSizeDeg = 0;'), "airRun.ts: the frame carries its share of the night's light and its size; with no applied system SWG's moon is all of it");
  // The flare pass: the veil alone where a source is too wide, in WebGL's text and WebGPU's graph alike.
  const LF = text('src/core/fx/lensFlare.ts');
  ok(LF.includes('uniform vec4 uSourceShape[') && LF.includes('float whole = 1.0 - shape.w;') && LF.includes('if (kind == 0) gain = uLook.x * whole;') && LF.includes('else if (kind == 1) gain = uLook.y;\n') && LF.includes('gain = uLook.z * (1.0 - src.w) * whole;') && LF.includes('gain = uLook.w * (1.0 - 0.5 * src.w) * whole;') && LF.includes('* smoothstep(0.03, 0.2, length(src.xy)) * whole;') && LF.includes('eh[i].set(s.discH, s.glowH, s.ghostGain, s.veil);'), "lensFlare.ts: the core, the starburst, the streak and the ghosts times one less the source's veil flag, the veil itself whole (times exactly one at 0)");
  const GF = text('src/sky/night/gpuFlare.ts');
  ok(GF.includes("const whole = float(1).sub(sh.w).toVar('swgFlareWhole');") && GF.includes('gain.assign(look.x.mul(whole));') && GF.includes('gain.assign(look.y);') && GF.includes('.mul(whole));\n        half.assign(vec2(min(aShape.z.mul(sh.y), look2.z)));') && GF.includes("const sh = vec4(pick(slot, shape)).toVar('swgFlareVSh');"), "gpuFlare.ts: the elements' graph the same, on the four-number shape");
}

// ---------------------------------------------------------------- 3. the town glow's dome
{
  ok(NIGHT_TUNE.glowHeightM === 0 && NIGHT_TUNE.glowOverhead === 0, "both dials start at today's shape");
  const m = { CityGlow, glowToward };
  ok((await numbersHash(domeNumbers(m, false))) === BASE.dome && (await numbersHash(domeNumbers(m, true))) === BASE.dome, "off: every town's numbers for the card and its glow toward 128 directions from seven places, in and round Mos Eisley and far off, are the code before the change's to a hash of it, read with the dome's numbers or without");
  NIGHT_TUNE.glowHeightM = 2000;
  const g = new CityGlow();
  g.setRows(DOME_TOWNS, DOME_CENTRE);
  const at = { camX: 0, camZ: 0 };
  const r = 456;
  const rows: string[] = [];
  let lastH = Infinity;
  let taller = true;
  for (const dk of [0.5, 2, 10]) {
    at.camX = MOS_EISLEY.x - dk * 1000;
    at.camZ = MOS_EISLEY.z;
    g.frame(at);
    // West of Mos Eisley, away from the other towns: it is the strongest from each of these places (the first record).
    const d = dk * 1000;
    const h = Math.atan(2000 / Math.max(d, r));
    const w = Math.atan((r + 2000) / Math.max(d, 1));
    ok(Math.fround(h) === g.shape[0] && Math.fround(w) === g.out[3] && g.shape[2] === 1 && g.shape[1] === 0, `${dk} km out: the dome ${(h / DEG).toFixed(1)} degrees high and ${(w / DEG).toFixed(1)} wide`);
    // The glow falls to 1/e at the dome's height straight toward the town.
    const e0 = 1e-6;
    const g0 = glowToward(g.out, 0, Math.cos(e0), Math.sin(e0), 0, g.shape);
    const gh = glowToward(g.out, 0, Math.cos(h), Math.sin(h), 0, g.shape);
    ok(Math.abs(gh / g0 - Math.exp(-1)) < 1e-3, `${dk} km out: straight toward the town the glow falls to 1/e at the dome's height (${(gh / g0).toFixed(4)})`);
    rows.push(`${dk} km ${(h / DEG).toFixed(1)}°`);
    if (!(h < lastH)) taller = false;
    lastH = h;
  }
  ok(taller, `taller near, lower far: ${rows.join(', ')}`);
  // Today's shape at 2 km for comparison: brightest at the horizon at any distance, falling within a few degrees.
  NIGHT_TUNE.glowHeightM = 0;
  at.camX = MOS_EISLEY.x - 2000;
  g.frame(at);
  const old45 = glowToward(g.out, 0, Math.cos(45 * DEG), Math.sin(45 * DEG), 0) / glowToward(g.out, 0, 1, 1e-6, 0);
  NIGHT_TUNE.glowHeightM = 2000;
  g.frame(at);
  const new45 = glowToward(g.out, 0, Math.cos(45 * DEG), Math.sin(45 * DEG), 0, g.shape) / glowToward(g.out, 0, 1, 1e-6, 0, g.shape);
  ok(old45 < 0.05 && new45 > 0.3, `2 km from Mos Eisley, 45 degrees up toward it: today's band keeps ${(old45 * 100).toFixed(1)}% of the horizon's glow, the dome ${(new45 * 100).toFixed(0)}% (the handoff's ~3% and "about three times taller")`);
  // The overhead share inside the town.
  at.camX = MOS_EISLEY.x;
  g.frame(at);
  const zen0 = glowToward(g.out, 0, 0, 1, 0, g.shape);
  NIGHT_TUNE.glowOverhead = 0.5;
  g.frame(at);
  const zen1 = glowToward(g.out, 0, 0, 1, 0, g.shape);
  const o = g.shape[1];
  ok(Math.abs(o - 0.5) < 1e-7 && zen1 > zen0 && zen1 / g.out[2] > 0.5 * (GLOW_OVERHEAD.base + GLOW_OVERHEAD.lift * Math.exp(-Math.PI / 2 / GLOW_OVERHEAD.height)) * 0.5, `inside the town the overhead share (0.5) lays the glow at every height: the zenith ${(zen1 / zen0).toFixed(2)} times the dome's alone`);
  at.camX = MOS_EISLEY.x + 3 * r;
  g.frame(at);
  ok(g.shape[1] === 0, 'past twice the town\'s reach the overhead share is none');
  NIGHT_TUNE.glowHeightM = 0;
  NIGHT_TUNE.glowOverhead = 0;
  // The card's graph: today's height and today's fall chosen past by a select where the dome is off.
  const NG = text('src/sky/night/nightGpu.ts');
  ok(NG.includes('const height = select(s.z.greaterThan(0.5), s.x, glow.w.add(t.w.sub(CITY_GLOW.width).mul(0.5)));') && NG.includes('const up = select(s.y.greaterThan(0).and(e.greaterThan(0)), overhead, up0);') && (NG.match(/townsGlow\(d, towns, shapes, G\)/g) ?? []).length === 2, "nightGpu.ts: the band's and the stars' graphs read each town's dome, and at the dials' starts choose today's height and fall by a select");
  const dials = nightDialSet().groups.flatMap((x) => x.dials).filter((x) => x.key === 'tune.glowHeightM' || x.key === 'tune.glowOverhead' || x.key === 'flare.body' || x.key === 'flare.maxDeg') as Any[];
  ok(dials.map((x) => `${x.key} ${x.get()}`).join() === 'tune.glowHeightM 0,tune.glowOverhead 0,flare.maxDeg 6', "the stars' set has the dome's two dials and the veil's threshold, each at its start, and none for where the night's flare comes from");
}

// ---------------------------------------------------------------- 4. the haze's test dials
{
  const AT = text('src/sky/air/airTables.ts');
  const n = { cols: 0.5, rows: 0.5, slices: 0.5, sub: 0.5, stepX: 0.5, stepY: 0.5, blur: 0.5 };
  hazeTestInto(n);
  ok(n.cols === AIR_SIZES.haze.width && n.rows === AIR_SIZES.haze.height && n.slices === AIR_SIZES.haze.depth && n.sub === HAZE_SUB && HAZE_SUB === 2 && n.blur === 0 && AIR_SIZES.haze.width === 32 && AIR_SIZES.haze.height === 32 && AIR_SIZES.haze.depth === 32, `at their starts the dials hand the compute today's volume: ${n.cols} by ${n.rows} by ${n.slices}, ${n.sub} sub-steps, one shadow read`);
  ok(n.stepX === 2 / AIR_SIZES.haze.width && Math.fround(n.stepX) === Math.fround(0.0625) && Math.fround(n.stepY) === Math.fround(2 / 32) && Object.is(Math.fround(32), 32), "and each column's width in the view, 2 / 32, the very float the literal was (its uniform's f32 to the bit)");
  ok(hazeTestAtStart() && HAZE_TEST.blur === 0 && HAZE_TEST.grid === 0 && HAZE_TEST.depth === 32 && HAZE_TEST.sub === 2, 'every dial starts at today\'s');
  const v0 = HAZE_TEST_STATE.version;
  const said = tuneHazeTest({ grid: 9, depth: 50, sub: 0, blur: 1, bogus: 1 });
  ok(HAZE_TEST.grid === HAZE_GRIDS.length - 1 && HAZE_TEST.depth === 64 && HAZE_TEST.sub === 1 && HAZE_TEST.blur === 1 && said.some((s) => /bogus: no such dial/.test(s)) && HAZE_TEST_STATE.version === v0 + 1 && !hazeTestAtStart(), `the dials are held to their ranges and steps (${said.join('; ')})`);
  hazeTestInto(n);
  ok(n.cols === 128 && n.rows === 72 && n.stepX === 2 / 128 && n.stepY === 2 / 72 && n.blur === 1 && (n.cols * n.rows) % 64 === 0 && HAZE_GRIDS.every(([w, h]) => (w * h) % 64 === 0), 'the biggest grid is 128 by 72, and every grid is whole workgroups of 64 (no thread outside the volume)');
  const words = hazeTestWords();
  ok(words.columns === '128 by 72' && words.slices === 64 && words.subSteps === 1 && words.blur === 1 && words.atStart === false && AT.includes('      haze: hazeTestWords(),'), "the air tables' report (`sky().air.tables`) carries the volume as the dials have it now, beside the shipped sizes");
  const back = skyAirArgument({ haze: { blur: 0, grid: 0, depth: 32, sub: 2 } });
  ok(back.length === 0 && hazeTestAtStart(), "`sky({ air: { haze } })` sets them apart from the worlds' dials, and back at today's");
  ok(skyAirArgument({ haze: { grid: 0 }, tatooine: { bogus: 1 } }).some((s) => /bogus/.test(s)), "the worlds' dials beside them are read as before");
  const grp = hazeTestGroup();
  ok(grp.dials.length === 4 && grp.dials.every((x) => x.key.startsWith('air.haze.')) && (grp.dials as Any[]).every((x) => x.get() === ({ 'air.haze.blur': 0, 'air.haze.grid': 0, 'air.haze.depth': 32, 'air.haze.sub': 2 } as Any)[x.key]), "the sky's set has the four test dials, each at today's");
  // The compute reads them where the literals stood.
  ok(AT.includes('const ndc = vec2(float(ix).add(0.5).mul(hzStep.x).sub(1), float(iy).add(0.5).mul(hzStep.y).sub(1));') && AT.includes('const cols = uint(hzGrid.x);') && AT.includes("Loop({ start: 0, end: int(slices), type: 'int', condition: '<' }") && AT.includes('const w = float(i).add(0.5).div(slices);') && AT.includes("Loop({ start: 0, end: int(sub), type: 'int', condition: '<', name: 'k' }") && AT.includes('.mul(float(k).add(1).div(sub))'), 'airTables.ts: the volume\'s index, its slices and its sub-steps read from the dials\' numbers where the literals stood');
  ok(AT.includes('private readonly uHazeGrid = new THREE.Vector4(AIR_SIZES.haze.width, AIR_SIZES.haze.height, AIR_SIZES.haze.depth, HAZE_SUB);') && AT.includes('private readonly uHazeStep = new THREE.Vector4(2 / AIR_SIZES.haze.width, 2 / AIR_SIZES.haze.height, 0, 0);') && AT.includes('private hazeTestSeen = 0;') && !/hazeSub/.test(AT), "airTables.ts: the numbers start at the shipped constants (one home each: `AIR_SIZES.haze` and `HAZE_SUB`), and nothing is read again until a dial moves");
  const hz = AT.slice(AT.indexOf("const hm = tm.mul(1000).toVar('airHHm');"), AT.indexOf('const csSun = select('));
  ok(hz.length > 0 && hz.includes("const cs = float(0).toVar('airHCs');") && hz.includes('If(hzStep.z.greaterThan(0.5), () => {') && (hz.match(/sunReach\(\{ offset: at\.add\(off\), height: atY\.add\(off\.y\) \}\)\.cloud/g) ?? []).length === 1 && hz.includes('}).Else(() => {\n          cs.assign(float(sunReach({ offset: cloudCam.xyz.add(d.mul(hm)), height: cloudCam.w.add(d.y.mul(hm)) }).cloud));\n        });') && (hz.match(/sunReach\(/g) ?? []).length === 2, "airTables.ts: the shadow at the cell's one point only where the taps are off, the four taps where they are on (four reads, not five), a branch on a number every thread reads alike; the distance a variable before it, so both branches read it");
}

// ---------------------------------------------------------------- 5. the textures' brightness
{
  ok(srgbByteToLinear(0) === 0 && srgbByteToLinear(255) === 1 && Math.abs(srgbByteToLinear(128) - 0.2158605) < 1e-6 && Math.abs(srgbByteToLinear(10) - 10 / 255 / 12.92) < 1e-12, 'the sRGB curve: 0, 1, 128 at 0.216, its straight foot');
  const px = new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255, 9, 9, 9, 0]);
  const out: [number, number, number] = [0, 0, 0];
  meanLinearInto(px, 0, px.length, 1, true, out);
  ok(out.every((v) => v === 0.5), 'the mean of decoded texels (black and white: 0.5), not the decoded mean (128 would read 0.216), a texel of nought alpha left out');
  meanLinearInto(px, 0, px.length, 1, false, out);
  ok(out.every((v) => v === 0.5), 'bytes already linear are read as they stand');
  ok(meanLinearInto(new Uint8Array([1, 2, 3, 0]), 0, 4, 1, true, [0, 0, 0]) === null, 'no texel to read: none');
  const base = baseColourInto([0.8, 0.6, 0.4], [0.5, 0.5, 0.5], [0, 0, 0]);
  ok(base[0] === 0.4 && base[1] === 0.3 && base[2] === 0.2 && Math.abs(albedoOf(base) - (0.2126 * 0.4 + 0.7152 * 0.3 + 0.0722 * 0.2)) < 1e-15, "the base colour is the material's colour times its picture's mean, its albedo that colour's luminance");
  ok(albedoKindOf('tatooine_sand_dune')?.kind === 'desert sand' && albedoKindOf('NABOO GRASS')?.kind === 'green grass' && albedoKindOf('theed_wall_plaster')?.kind === 'concrete' && albedoKindOf('hoth_snow')?.kind === 'fresh snow' && albedoKindOf('xyz') === null, 'a name says its kind');
  const sand = albedoKindOf('sand')!;
  ok(albedoVerdict(0.6, sand) === 'over' && albedoVerdict(0.35, sand) === 'within' && albedoVerdict(0.1, sand) === 'under' && albedoVerdict(0.1, null) === 'no kind' && sand.low === 0.3 && sand.high === 0.45, 'against its real range: over, within, under (desert sand 0.3 to 0.45)');
  ok(albedoBand(0.0499) === 0 && albedoBand(0.05) === 1 && albedoBand(0.4999) === 1 && albedoBand(0.5) === 2 && albedoBand(0.8) === 3 && albedoBand(2) === 3 && ALBEDO_BANDS.map((b) => b.colour).join() === 'pool,good,component,bad', "the false colour's bands: under 0.05 the palette's blue, to 0.5 green, to 0.8 yellow, over red");
}

console.log(`\nsmallFixes1: ${checks} checks passed`);
