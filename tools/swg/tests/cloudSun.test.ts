// Row 24a's item 8 and its close: the clouds' shadow's pure parts (`src/sky/clouds/cloudSun.ts`): the frame's word (`cloudSunFrame`:
// the bake's shadow drawn where its grids are whole, the client's tile giving way there and under a clear sky, and showing wherever
// the bake has nothing), the hold that stands every reader down on a frame the clouds did not write and moves the rest onto this
// frame's camera (`cloudSunHold`), the call-free twin of the one function (`cloudSunNum`) over a picture of known depths, the check's
// numbers (`sunCheckStats`), the console's dial (`tuneShadow`, the prototype's `from` gone with the design's map), and "Cloud
// shadows", the group the menu and the lab both list. The twin is held to the card's own nodes on the page (the check's `twin`),
// which node cannot run.
//
// Run: node tools/swg/tests/cloudSun.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BAKE_GRIDS, BAKE_N, BAKE_R } from '../../../src/sky/clouds/cloudBake.ts';
import { BAKE_U } from '../../../src/sky/clouds/cloudBakeGpu.ts';
import { CLOUD_LAYER_VEC4, CLOUD_STACK_FLOATS } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_TUNE } from '../../../src/sky/clouds/cloudTune.ts';
import { CLOUD_SHADOW_TUNE, SHADOW_FROM_GONE, SUN_CAM, SUN_TWIN_BAKE, SUN_BAKE_SEAM, SUN_BAKE_WINDOW, SUN_IN, SUN_LIGHT_LEAST, SUN_LIGHT_LEAST_F, SUN_OUT, SUN_STATE, SUN_TWIN, SUN_TWIN_IN, SUN_TWIN_OUT, SUN_U, cloudSunFrame, cloudSunHold, cloudSunNum, cloudSunReport, cloudSunReset, sunCheckBytes, sunCheckStats, sunSpanFrame, sunSpanOf, tuneShadow } from '../../../src/sky/clouds/cloudSun.ts';
import { CLOUD_SHADOWS_GROUP, cloudDialGroups, marchDialGroups } from '../../../src/sky/clouds/cloudDials.ts';
import { dialText } from '../../../src/ui/dials.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

// ---------------------------------------------------------------- the dials
ok(CLOUD_SHADOW_TUNE.strength === 1 && Object.keys(CLOUD_SHADOW_TUNE).join() === 'strength', "the clouds' shadow's one dial is its strength, 1 to start (the prototype's source went with the design's map)");
{
  const said = tuneShadow({ from: 'the map' });
  ok(said.length === 1 && said[0] === SHADOW_FROM_GONE && /light bake/.test(said[0]) && /grey tile/.test(said[0]), `the old console key 'from' is answered in words, nothing moved ("${said[0]}")`);
}
ok(tuneShadow({ strength: 9 }).length === 0 && CLOUD_SHADOW_TUNE.strength === 3, 'strength is held to its range');
ok(tuneShadow({ nothing: 1 }).length === 1, 'a key that is no shadow dial is refused in words');
tuneShadow({ strength: 1 });
{
  const groups = marchDialGroups();
  const shadows = groups.find((g) => g.title === CLOUD_SHADOWS_GROUP)!;
  ok(CLOUD_SHADOWS_GROUP === 'Cloud shadows' && !!shadows, 'one group, "Cloud shadows"');
  const keys = shadows.dials.map((d) => d.key);
  // (Wave 7: the light under decks beside the shadow on lower clouds and its reach, and a deck's underside after the sky's light.)
  ok(keys.join() === 'tune.shadow.strength,tune.march.longShadows,tune.march.longReach,tune.march.longDiffuse,tune.march.openness,tune.march.deckSky', `its dials in the brief's order, every console key kept (${keys.join(', ')})`);
  ok(shadows.dials.map((d) => d.label).join('|') === "On the ground and everything lit|On lower clouds|On lower clouds: reach|Light under decks|Sky light under higher clouds|A deck's underside lights the cloud below", 'their labels as the briefs word them');
  const march = groups.find((g) => g.title === 'The march')!;
  ok(!march.dials.some((d) => keys.includes(d.key)) && !groups.some((g) => g.dials.some((d) => d.key === 'tune.shadow.from')), 'no dial stands in two groups, and "Cloud shadow from" is gone');
  // Next to the light bake's switch: the one list (the menu's groups and the lab's tabs) puts the group right after the march, whose last
  // dials are the light bake's.
  const list = cloudDialGroups();
  const at = list.findIndex((g) => g.title === CLOUD_SHADOWS_GROUP);
  const before = list[at - 1];
  ok(at === list.length - 1 && before.title === 'The march' && before.dials.slice(-6).map((d) => d.key).join() === 'tune.march.lightBake,tune.march.liveSteps,tune.march.bakePeriod,tune.march.bakeRealClock,tune.march.bakeKeep,tune.march.bakeFirstSweeps', "the one list holds it last, right after the march's light bake switch, its live steps, its period, its clock (C1.4), its keeping and its pace after a cut (C1.6)");
  // Each note says in a line what it shades and what it needs, and no note counts from the camera.
  for (const d of shadows.dials) ok(/light bake/.test(d.note) && !/camera|round you|around you|near you|from you|the eye/i.test(d.note) && !/\n/.test(d.note), `"${d.label}" says what it needs and names no camera: ${d.note}`);
  ok(!/camera/i.test(shadows.note), "the group's note names no camera");
  const strength = shadows.dials[0] as { kind: string; get(): number; set(v: number): string[]; unit: string };
  strength.set(2);
  ok(strength.kind === 'number' && strength.unit === '×' && CLOUD_SHADOW_TUNE.strength === 2 && strength.get() === 2, 'the strength is a slider, more is darker');
  strength.set(1);
  // (Wave 7: "On lower clouds" is the light's far part's strength, a slider 0 to 1 at 1, his answer of 19 December.)
  const on = shadows.dials[1] as { kind: string; min: number; max: number; get(): number };
  ok(on.kind === 'number' && on.min === 0 && on.max === 1 && on.get() === 1, 'on lower clouds: a strength 0 to 1, 1 to start');
  const reach = shadows.dials[2] as { kind: string; unit: string; get(): number };
  ok(reach.kind === 'number' && reach.unit === 'm' && reach.get() === CLOUD_TUNE.longReach && /150 km$/.test(dialText(shadows.dials[2])), `its reach kept in metres as its key, said in km beside them (${dialText(shadows.dials[2])})`);
  const under = shadows.dials[3] as { kind: string; min: number; max: number; get(): number };
  ok(under.kind === 'number' && under.min === 0 && under.max === 1 && under.get() === 1, 'the light under decks a slider 0 to 1, 1 to start');
  const open = shadows.dials[4] as { kind: string; get(): number };
  ok(open.kind === 'number' && open.get() === 1, 'the sky light under higher clouds a slider, 1 to start');
  const deck = shadows.dials[5] as { kind: string; min: number; max: number; get(): number };
  ok(deck.kind === 'number' && deck.min === 0 && deck.max === 1 && deck.get() === 1, "a deck's underside as sky light a slider 0 to 1, 1 to start");
}

// ---------------------------------------------------------------- the readers' nodes, as text (node compiles no WGSL)
// Both broke every lit program on the card while every suite passed: a layout function's body is built once for every program of the
// backend (the uniforms it read were the first program's struct members), and the plain texture node builds its place as two
// numbers whatever it is handed (a 3D picture sampled at a vec2). Held here as the source's text.
{
  const here = dirname(fileURLToPath(import.meta.url));
  const strip = (s: string) => s.replace(/\r\n/g, '\n').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const code = strip(readFileSync(join(here, '../../../src/sky/clouds/cloudSunGpu.ts'), 'utf8'));
  const march = strip(readFileSync(join(here, '../../../src/sky/clouds/cloudMarch.ts'), 'utf8'));
  const pure = strip(readFileSync(join(here, '../../../src/sky/clouds/cloudSun.ts'), 'utf8'));
  ok(!/\.setLayout\(/.test(code), "the one function is inline at each call, never a layout function (its body reads the clouds' uniforms)");
  ok(!/\bTextureNode\b|\bTexture3DNode\b/.test(code) && (code.match(/texture3D\(/g) ?? []).length === 1, "the readers' picture is a 3D texture's node (its place built as three numbers), one of it");
  // The independent check: a picture swapped under one binding reached only the render objects three refreshed in full after the swap
  // (a third of the lit world drew a one-texel nought, the bundled meshes never took the bake), while every suite passed. The bake's
  // picture is bound for good, made once and never swapped, and whether it is drawn is the uniform's alone.
  ok(/texture3D\(BAKE_PICTURES\.depths\)/.test(code), "the bake's depths picture is bound in every reader for good, a picture made once a session");
  ok(!/\.value\s*=(?!=)/.test(code) && !/updateType/.test(code) && !/SUN_TEX\b/.test(code + march + pure), 'no reader\'s picture is ever swapped: no node value written, no node updated a render, no picture handed over a frame');
  ok(/dispose\(\)/.test(code) === false, "the picture is never let go (a picture made again is a binding three's still and bundled objects never refresh)");
  // The design's map (source B) went whole: its picture, its compute, its sampler and binding in every lit program, its nodes.
  ok(!/SUN_PICTURES|SUN_MAP|sunMap|texB|Storage3DTexture/.test(code + pure) && !/sunMapCompute|SUN_MAP|SUN_PICTURES|shadow\.map/.test(march), "the design's map is gone: no picture, compute, binding or node of it");
  // (The clouds' consolidation, C2.5: `cs0.x` alone decides in both, the light's test beside it and the give-way's own lane dead: every
  // writer sets `cs0.x` to 1 only with them, the sweep below. The clamp under the light, `max(L.y, SUN_LIGHT_LEAST)`, stays.)
  ok(/If\(n\.cs0\.x\.greaterThan\(0\.5\), \(\) => \{\n\s*depth\.assign\(sunBakeDepthNodes\(n\.tex, n, p, y\)\)/.test(code), "the one function reads the bake's depth where the uniform says it is drawn (which it says only where the light casts)");
  ok(/If\(n\.cs0\.x\.greaterThan\(0\.5\), \(\) => \{\n\s*give\.assign\(sunBakeFadeNodes\(n, a\.p, a\.y, 'G'\)\.fade\)/.test(code) && (code.match(/SUN_LIGHT_LEAST/g) ?? []).length === 2 && /const ly = max\(L\.y, SUN_LIGHT_LEAST\);/.test(code), "the give-way reads the bake's window where the uniform says it is drawn, and the light's least is read only by the window's clamp (and its import)");
  // Three renames a name met twice in one program (with a warning, a program at a time): the ground's give-way and the check's column
  // each carry names of their own beside the light's call.
  ok(/sunBakeFadeNodes\(n, a\.p, a\.y, 'G'\)/.test(code), "the give-way's window sums carry names of their own ('G'), beside the light's call in the same ground program");
  ok(/sunBakeDepthNodes\(S\.tex, S, p, y, 'KA'\)/.test(march), "the check's bake column reads the very function the readers do, with names of its own");
  ok(!/toVar\('swgSun(?!Depth'|Give')/.test(code), "every name the depth's nodes take is tagged by its call (only the one function's and the give-way's own are fixed)");
}

// ---------------------------------------------------------------- the stack's span
const stack = new Float32Array(CLOUD_STACK_FLOATS);
const V = CLOUD_LAYER_VEC4 * 4;
stack[0] = 1500;
stack[1] = 2600;
stack[7] = 1;
stack[V] = 7000;
stack[V + 1] = 9000;
stack[V + 7] = 1;
stack[2 * V] = 300;
stack[2 * V + 1] = 800;
stack[2 * V + 7] = 0;
// (The clouds' consolidation, C2.5: the frame keeps only whether a layer is drawn; the span is worked on asking.)
{
  const span = new Float64Array(2);
  sunSpanOf(stack, 3, 200, span);
  ok(span[0] === 1300 && span[1] === 9000, "the span on asking: the lowest drawn band's bottom (its base less the map's spread) to the highest drawn top; a layer not drawn adds nothing");
  sunSpanOf(null, 0, 200, span);
  ok(Number.isNaN(span[0]) && Number.isNaN(span[1]), 'no stack, no span');
  sunSpanFrame(stack, 3);
  const drawn = SUN_IN[4];
  stack[7] = 0;
  stack[V + 7] = 0;
  sunSpanFrame(stack, 3);
  const none = SUN_IN[4];
  stack[7] = 1;
  stack[V + 7] = 1;
  sunSpanFrame(null, 0);
  ok(drawn === 1 && none === 0 && SUN_IN[4] === 0, "the frame's word: a layer drawn (1), every layer's count nought (0), no stack (0)");
}

// ---------------------------------------------------------------- the frame: the bake drawn, the give-way, the hold
const frameIn = (o: { bake?: boolean; drawing?: boolean; clear?: boolean; x?: number; ly?: number }) => {
  // (The sun's frame sees the camera the clouds' pass then writes: no move between them.)
  SUN_CAM[0] = o.x ?? 100.25;
  SUN_CAM[1] = 40.5;
  SUN_CAM[2] = -300.75;
  SUN_IN[0] = o.x ?? 100.25;
  SUN_IN[1] = 40.5;
  SUN_IN[2] = -300.75;
  sunSpanFrame(o.clear ? null : stack, 3);
  const ly = o.ly ?? 0.8;
  const l = Math.sqrt(0.36 + ly * ly);
  SUN_IN[6] = 0.6 / l;
  SUN_IN[7] = ly / l;
  SUN_IN[8] = 0;
  SUN_IN[9] = o.bake ? 1 : 0;
  SUN_IN[10] = o.drawing === false ? 0 : 1;
  cloudSunHold();
  cloudSunFrame();
};
cloudSunReset();
frameIn({ bake: true });
ok(SUN_OUT[0] === 1 && SUN_OUT[1] === 1 && SUN_U.cs0.x === 1 && SUN_U.cs0.z === 1, "the bake's grids whole: its shadow drawn, the client's tile giving way to it");
ok(near(SUN_U.cs1.x * SUN_U.cs1.x + SUN_U.cs1.y * SUN_U.cs1.y + SUN_U.cs1.z * SUN_U.cs1.z, 1) && SUN_U.cs1.w === 1 && SUN_U.cs0.y === 40.5, "the uniforms carry the light's way, unit, the strength and the camera's height");
frameIn({ bake: false });
ok(SUN_OUT[0] === 0 && SUN_OUT[1] === 0 && SUN_U.cs0.x === 0 && SUN_U.cs0.z === 0, "the grids not whole (the bake off, its first sweeps): nothing of ours drawn and the client's tile shows, as before row 24a");
frameIn({ bake: true, clear: true });
ok(SUN_OUT[0] === 0 && SUN_OUT[1] === 1, 'a clear sky (the clouds drawn, no layer): nothing cast and the tile gives way, no grey patch under a cloudless sky');
frameIn({ bake: true, ly: 0.01 });
ok(SUN_OUT[0] === 0 && SUN_U.cs0.z === 1, 'a light too low casts none, the tile giving way under the whole grids');
frameIn({ bake: true, drawing: false });
ok(SUN_OUT[0] === 0 && SUN_OUT[1] === 0, "the clouds not drawn: the tile shows");
{
  const r = cloudSunReport() as { frames: Record<string, number>; drawn: string };
  ok(r.frames.bake === 1 && r.frames.client === 1 && r.frames.clear === 1 && r.frames.lowLight === 1 && r.drawn === 'none' && !('from' in r) && !('map' in r), `the console's word counts each case and says nothing of a map (${JSON.stringify(r.frames)})`);
}
// The hold: a frame the clouds did not write stands every reader down at the sun's next frame.
frameIn({ bake: true });
ok(SUN_U.cs0.x === 1 && SUN_U.cs0.z === 1, 'drawing: the bake and the give-way set');
cloudSunHold();
ok(SUN_U.cs0.x === 1, "the sun's frame after a frame the clouds wrote keeps them");
cloudSunHold();
ok(SUN_U.cs0.x === 0 && SUN_U.cs0.z === 0 && SUN_OUT[6] >= 1, "the sun's frame after a frame they did not stands the shadow down and gives the tile back");
SUN_STATE[0] = 0;
// The move onto this frame's camera: the clouds' pass writes the uniforms after the scene, at that frame's camera; the sun's frame,
// before the next scene, moves every camera-relative number by the camera's move since, so a lit fragment reads the grids where they
// stand whatever the speed or the frame rate (the independent check: about 15 m at 900 m/s and 60 frames a second).
{
  frameIn({ bake: true });
  SUN_TWIN_BAKE.u = BAKE_U;
  BAKE_U.bk0.set(-30.5, -60.25, 10, 20);
  BAKE_U.bk1.set(-130.5, -260.25, 30, 40);
  const was = { b0x: BAKE_U.bk0.x, b0y: BAKE_U.bk0.y, b1x: BAKE_U.bk1.x, b1y: BAKE_U.bk1.y };
  SUN_CAM[0] = SUN_IN[0] + 15.25;
  SUN_CAM[1] = SUN_IN[1] + 3.5;
  SUN_CAM[2] = SUN_IN[2] - 7.75;
  cloudSunHold();
  ok(near(BAKE_U.bk0.x, was.b0x - 15.25) && near(BAKE_U.bk0.y, was.b0y + 7.75) && near(BAKE_U.bk1.x, was.b1x - 15.25) && near(BAKE_U.bk1.y, was.b1y + 7.75) && BAKE_U.bk0.z === 10 && BAKE_U.bk1.w === 40 && SUN_U.cs0.y === SUN_CAM[1], "the sun's frame moves the bake's grids' centres and the camera's height onto this frame's camera, their stored cells unmoved");
  ok(SUN_IN[0] === SUN_CAM[0] && SUN_IN[2] === SUN_CAM[2] && SUN_U.cs0.x === 1, "the clouds' camera (the haze's reference) moves with them, the bake still drawn");
  const b = BAKE_U.bk0.x;
  SUN_STATE[0] = 0;
  cloudSunHold();
  ok(BAKE_U.bk0.x === b, 'a second sun frame with the camera still moves nothing');
  SUN_STATE[0] = 0;
  // A long move since the clouds wrote stands nothing down: the grids stay where they stood, so a point past their window reads nothing
  // there and the give-way's own fade gives the tile back.
  SUN_CAM[0] = SUN_IN[0] + 20_000;
  cloudSunHold();
  ok(SUN_U.cs0.x === 1 && near(BAKE_U.bk0.x, b - 20_000), 'a long move keeps the bake drawn, the grids moved where they stand');
  SUN_STATE[0] = 0;
}
// The clouds' consolidation, C2.5 (the ledger's corrections 10 and 16): every writer of `SUN_U` (`cloudSunFrame`, `cloudSunHold`,
// `cloudSunReset`) sets `cs0.x` to 1 only with `cs0.z` 1 and `cs1.y` over `SUN_LIGHT_LEAST`, so the lit programs' tests of the light and
// of the give-way's lane beside `cs0.x` decided nothing: a walk of 200,000 writers' calls in any order, the frame's inputs at random
// (the clouds drawing or not, a layer or none, the grids whole or not, the light from under the horizon through the least to high noon,
// a frame the clouds did not write, a reset), the uniforms read after each.
{
  let s = 99;
  const rnd = (): number => {
    s = (s * 1103515245 + 12345) >>> 0;
    return s / 4294967296;
  };
  // (The game's own least, compared as the card compared it: a light rounded to a float against the float literal. The wave's check: a
  // light a hair over the least in doubles that rounds onto it, a window 4.8e-10 wide, cast no shadow on the card before C2.5.)
  const least = SUN_LIGHT_LEAST;
  const overLeast = (y: number): boolean => Math.fround(y) > Math.fround(SUN_LIGHT_LEAST);
  let calls = 0;
  let drawn = 0;
  let broke = 0;
  let inWindow = 0;
  const counts = { frame: 0, hold: 0, reset: 0 };
  for (let k = 0; k < 200_000; k++) {
    const p = rnd();
    if (p < 0.6) {
      SUN_IN[0] = 100.25;
      SUN_IN[1] = 40.5;
      SUN_IN[2] = -300.75;
      sunSpanFrame(rnd() < 0.15 ? null : stack, rnd() < 0.1 ? 0 : 3);
      // The light about the least, to a hair either side, inside the float's window over it, and anywhere from under the horizon to the
      // zenith.
      const q = rnd();
      const ly = q < 0.2 ? least + (rnd() - 0.5) * 1e-6 : q < 0.3 ? least + (rnd() - 0.25) * 2e-9 : q < 0.4 ? least : -0.5 + 1.5 * rnd();
      SUN_IN[6] = Math.sqrt(Math.max(0, 1 - ly * ly));
      SUN_IN[7] = ly;
      SUN_IN[8] = 0;
      SUN_IN[9] = rnd() < 0.6 ? 1 : 0;
      SUN_IN[10] = rnd() < 0.85 ? 1 : 0;
      if (rnd() < 0.5) cloudSunHold();
      cloudSunFrame();
      counts.frame++;
    } else if (p < 0.95) {
      cloudSunHold();
      counts.hold++;
    } else {
      cloudSunReset();
      counts.reset++;
    }
    calls++;
    if (SUN_U.cs0.x > 0.5) {
      drawn++;
      if (!(SUN_U.cs0.z > 0.5) || !overLeast(SUN_U.cs1.y)) broke++;
    }
    // (In the window: over the least in doubles, not as a float.)
    if (SUN_U.cs1.y > least && !overLeast(SUN_U.cs1.y) && p < 0.6) inWindow++;
  }
  ok(broke === 0 && drawn > 10_000 && counts.reset > 1000 && counts.hold > 10_000 && inWindow > 1000, `cs0.x is 1 only with cs0.z 1 and cs1.y over the least as the card compares it (in single precision), after every one of ${calls} writers' calls (${drawn} with the bake drawn; ${inWindow} frames with the light in the float's window over the least; ${counts.frame} frames, ${counts.hold} holds, ${counts.reset} resets)`);
  // One frame in the window by hand: whole grids, a layer, the light over the least in doubles and onto it as a float.
  cloudSunReset();
  const hair = least + 2e-10;
  SUN_IN[1] = 40.5;
  sunSpanFrame(stack, 3);
  SUN_IN[6] = Math.sqrt(1 - hair * hair);
  SUN_IN[7] = hair;
  SUN_IN[8] = 0;
  SUN_IN[9] = 1;
  SUN_IN[10] = 1;
  cloudSunFrame();
  ok(hair > least && Math.fround(hair) === SUN_LIGHT_LEAST_F && SUN_U.cs0.x === 0 && SUN_U.cs0.z === 1 && SUN_OUT[3] === 1, "a light a hair over the least that rounds onto it as a float casts none, as the card's own test said before C2.5 (the tile giving way under the whole grids)");
  cloudSunReset();
}

// ---------------------------------------------------------------- the twin over a picture of known depths
// The bake's depths: the near R 0.5 in both its channels, the far R 0.3, the far G 0.2, everywhere.
const depth = BAKE_R.depth;
const bake = new Float32Array(BAKE_N * BAKE_N * depth * 4);
for (let i = 0; i < BAKE_N * BAKE_N * depth; i++) {
  bake[i * 4] = 0.5;
  bake[i * 4 + 1] = 0.5;
  bake[i * 4 + 2] = 0.3;
  bake[i * 4 + 3] = 0.2;
}
SUN_TWIN.bake = bake;
SUN_TWIN_BAKE.u = BAKE_U;
BAKE_U.bk0.set(0, 0, 10, 20);
BAKE_U.bk1.set(0, 0, 30, 40);
BAKE_U.bk2.set(1000, BAKE_GRIDS.near.cell, BAKE_GRIDS.far.cell, 1000 + BAKE_GRIDS.far.cell * BAKE_GRIDS.far.slices);
BAKE_U.bk3.set(8, 150_000, 1, 1);
SUN_U.cs0.set(1, 0, 1, 0);
SUN_U.cs1.set(0, 1, 0, 1);
const twin = (x: number, y: number, z: number): number => {
  SUN_TWIN_IN[0] = x;
  SUN_TWIN_IN[1] = y;
  SUN_TWIN_IN[2] = z;
  SUN_TWIN_IN[3] = y;
  cloudSunNum();
  return SUN_TWIN_OUT[0];
};
ok(near(twin(0, 50, 0), Math.exp(-0.7)) && SUN_TWIN_OUT[2] === 1, 'under the floor at the camera: the near R and the far G (0.5 + 0.2), the light followed up to the floor');
ok(near(twin(200 * BAKE_GRIDS.near.cell, 50, 0), Math.exp(-0.5)), 'past the near grid: the far R and G (0.3 + 0.2)');
ok(twin(130 * BAKE_GRIDS.far.cell, 50, 0) === 1, 'past the far grid: nothing');
const seamAt = (SUN_BAKE_WINDOW - SUN_BAKE_SEAM / 2 - 0.5) * BAKE_GRIDS.near.cell;
ok(near(twin(seamAt, 50, 0), Math.exp(-(0.4 + 0.2))), "half way through the near grid's seam: its R eased half into the far's");
const fadeAt = (SUN_BAKE_WINDOW - SUN_BAKE_SEAM / 2 - 0.5) * BAKE_GRIDS.far.cell;
ok(near(twin(fadeAt, 50, 0), Math.exp(-0.25)), "half way through the far grid's last cells: half its depth (the tile comes back as it goes)");
SUN_U.cs1.w = 2;
ok(near(twin(0, 50, 0), Math.exp(-1.4)), 'the strength times the depth');
SUN_U.cs1.w = 1;
SUN_U.cs0.x = 0;
ok(twin(0, 50, 0) === 1 && SUN_TWIN_OUT[2] === 0, 'the bake not drawn: exactly 1');
SUN_U.cs0.x = 1;
SUN_U.cs1.set(0.99995, 0.01, 0, 1);
// (The clouds' consolidation, C2.5: the twin follows the card, `cs0.x` alone deciding. No writer marks the bake drawn under a light too
// low (the sweep above); marked so by hand, the twin reads the bake as the card's function would, the light clamped to the least.)
{
  const t = twin(0, 50, 0);
  ok(SUN_TWIN_OUT[2] === 1 && t > 0 && t <= 1, `a light too low, the bake marked drawn by hand (no writer does): read as the card reads it, the light clamped to the least (${t.toFixed(4)})`);
}
SUN_U.cs1.set(0, 1, 0, 1);

// ---------------------------------------------------------------- the check's numbers
// A truth with a sharp edge and the bake with the same edge over four cells: the widths and the errors as made.
const n = 64;
const v = new Float32Array(n * n * 4);
for (let j = 0; j < n; j++) {
  for (let i = 0; i < n; i++) {
    const k = (j * n + i) * 4;
    v[k] = i < 32 ? 2 : 0;
    const ramp = i < 30 ? 1 : i > 34 ? 0 : (34 - i) / 4;
    v[k + 1] = 2 * ramp;
  }
}
const st = sunCheckStats(v, n, 62.5, 1) as Record<string, Record<string, number>>;
ok(st.truth.edges === n && st.truth.medianWidthM < 62.5, `the truth's edge in every row, under a cell wide (${st.truth.medianWidthM} m)`);
// (The ramp is the depth's; what gets through falls over less of it, its fifth to four fifths about two cells of the four.)
ok(st.bake.medianWidthM > 1.5 * 62.5 && st.bake.medianWidthM < 4 * 62.5 && st.bake.meanDT < 0, `the bake's ramp measured between a fifth and four fifths of its fall (${st.bake.medianWidthM} m), darker than the truth past its edge`);
ok(!('map' in st) && sunCheckBytes(v, n, 1).length === 2, 'the check holds the truth and the bake, no map');

cloudSunReset();
tuneShadow({ strength: 1 });
console.log(`\ncloudSun: ${checks} checks passed`);
