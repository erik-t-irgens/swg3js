// Row 24a's item 8 and its close: the clouds' shadow's pure parts (`src/sky/clouds/cloudSun.ts`): the frame's word (`cloudSunFrame`:
// the bake's shadow drawn where its grids are whole, the client's tile giving way there and under a clear sky, and showing wherever
// the bake has nothing), the hold that stands every reader down on a frame the clouds did not write and moves the rest onto this
// frame's camera (`cloudSunHold`), the call-free twin of the one function (`cloudSunNum`) over a picture of known light, the check's
// numbers (`sunCheckStats`), the console's dial (`tuneShadow`, the prototype's `from` gone with the design's map), and "Cloud
// shadows", the group the menu and the lab both list. Then the shadow's edges: the bake's own light compute (`bakeComputes`' third) and
// the readers' own nodes (`sunBakeLightNodes`), their lines run over the march walk's stand-in of TSL (`marchWalk.ts`): the twin gives the
// readers' answer; each cell's light is worked before anything is blended, with weights that sum to one; an edge runs where its cloud's
// does, never along the cells, where the order before (the depth blended, then e to the minus it: 22 December's blocks 500 m a side) runs
// along them and fails; a whole deck and open air stay as they were; an edge stands on its cloud wherever the grids have moved to. The
// same for the clouds' shadows on lower clouds, the light's own stretch at their own strength, read by the march's own lines
// (`bakeReadNodes`); the lit sample's light over it is `cloudFar.test.ts`'. The twin is held to the card itself on the page (the check's
// `twin`), which node cannot run.
//
// Run: node tools/swg/tests/cloudSun.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { atBase } from './atBase.ts';
import { KITS, MARCH_TEXT, Nd, standInMakers } from './marchWalk.ts';
import { BAKE_GRIDS, BAKE_L, BAKE_N, BAKE_R, BAKE_SOFT, bakePartOf, bakeRelOf } from '../../../src/sky/clouds/cloudBake.ts';
import { BAKE_LIGHT_WIDE, BAKE_U } from '../../../src/sky/clouds/cloudBakeGpu.ts';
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
  ok(at === list.length - 1 && before.title === 'The march' && before.dials.slice(-4).map((d) => d.key).join() === 'tune.march.lightBake,tune.march.liveSteps,tune.march.bakePeriod,tune.march.bakeFirstSweeps', "the one list holds it last, right after the march's light bake switch, its live steps, its period and its pace after a cut");
  // Each note says in a line what it shades, and no note counts from the camera. What it needs, its row says while it is missing.
  const bakeWas = CLOUD_TUNE.lightBake;
  for (const d of shadows.dials) {
    CLOUD_TUNE.lightBake = 1;
    const on = d.idle?.() ?? null;
    CLOUD_TUNE.lightBake = 0;
    const off = d.idle?.() ?? null;
    ok(on === null && off === 'needs Light bake on' && !/camera|round you|around you|near you|from you|the eye/i.test(d.note) && !/\n/.test(d.note), `"${d.label}" says what it needs while that is off, and names no camera: ${d.note}`);
  }
  CLOUD_TUNE.lightBake = bakeWas;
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
  ok(/texture3D\(BAKE_PICTURES\.light\)/.test(code) && !/BAKE_PICTURES\.(depths|densities)/.test(code), "the bake's light picture is bound in every reader for good, a picture made once a session, and no other of the bake's");
  // (Light blended, never depth: the readers take no exponential, so no depth can be blended before one.)
  ok(!/\bexp\b/.test(code) && !/cs1\.w/.test(code) && !/cs1\.w/.test(pure) && /SUN_U\.cs1\.w = CLOUD_SHADOW_TUNE\.strength;\n\s*writeBakeFrame\(\);/.test(march), "the readers blend light alone: no exponential among their nodes, and the strength read by none of them, written once a frame just before the bake's own frame");
  ok(!/\.value\s*=(?!=)/.test(code) && !/updateType/.test(code) && !/SUN_TEX\b/.test(code + march + pure), 'no reader\'s picture is ever swapped: no node value written, no node updated a render, no picture handed over a frame');
  ok(/dispose\(\)/.test(code) === false, "the picture is never let go (a picture made again is a binding three's still and bundled objects never refresh)");
  // The design's map (source B) went whole: its picture, its compute, its sampler and binding in every lit program, its nodes.
  ok(!/SUN_PICTURES|SUN_MAP|sunMap|texB|Storage3DTexture/.test(code + pure) && !/sunMapCompute|SUN_MAP|SUN_PICTURES|shadow\.map/.test(march), "the design's map is gone: no picture, compute, binding or node of it");
  // (The clouds' consolidation, C2.5: `cs0.x` alone decides in both, the light's test beside it and the give-way's own lane dead: every
  // writer sets `cs0.x` to 1 only with them, the sweep below. The clamp under the light, `max(L.y, SUN_LIGHT_LEAST)`, stays.)
  ok(/If\(n\.cs0\.x\.greaterThan\(0\.5\), \(\) => \{\n\s*through\.assign\(sunBakeLightNodes\(n\.tex, n, p, y\)\)/.test(code), "the one function reads the bake's light where the uniform says it is drawn (which it says only where the light casts)");
  ok(/If\(n\.cs0\.x\.greaterThan\(0\.5\), \(\) => \{\n\s*give\.assign\(sunBakeFadeNodes\(n, a\.p, a\.y, 'G'\)\.fade\)/.test(code) && (code.match(/SUN_LIGHT_LEAST/g) ?? []).length === 2 && /const ly = max\(L\.y, SUN_LIGHT_LEAST\);/.test(code), "the give-way reads the bake's window where the uniform says it is drawn, and the light's least is read only by the window's clamp (and its import)");
  // Three renames a name met twice in one program (with a warning, a program at a time): the ground's give-way and the check's column
  // each carry names of their own beside the light's call.
  ok(/sunBakeFadeNodes\(n, a\.p, a\.y, 'G'\)/.test(code), "the give-way's window sums carry names of their own ('G'), beside the light's call in the same ground program");
  ok(/sunBakeLightNodes\(S\.tex, S, p, y, 'KA'\)/.test(march), "the check's bake column reads the very function the readers do, with names of its own");
  ok(!/toVar\('swgSun(?!Through'|Give')/.test(code), "every name the light's nodes take is tagged by its call (only the one function's and the give-way's own are fixed)");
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
ok(near(SUN_U.cs1.x * SUN_U.cs1.x + SUN_U.cs1.y * SUN_U.cs1.y + SUN_U.cs1.z * SUN_U.cs1.z, 1) && SUN_U.cs0.y === 40.5, "the uniforms carry the light's way, unit, and the camera's height");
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

// ---------------------------------------------------------------- the twin over a picture of known light
// The bake's light: the near grid's own part 0.5 in both its channels, the far grid's for the whole line 0.3, its part past the reach
// 0.8, everywhere.
const depth = BAKE_L.depth;
const bake = new Float32Array(BAKE_N * BAKE_N * depth * 4);
for (let i = 0; i < BAKE_N * BAKE_N * depth; i++) {
  bake[i * 4] = 0.5;
  bake[i * 4 + 1] = 0.5;
  bake[i * 4 + 2] = 0.3;
  bake[i * 4 + 3] = 0.8;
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
ok(near(twin(0, 50, 0), 0.5 * 0.8) && SUN_TWIN_OUT[1] === 1, "under the floor at the camera: the near grid's part times the far grid's past the reach (0.5 times 0.8), the light followed up to the floor");
ok(near(twin(200 * BAKE_GRIDS.near.cell, 50, 0), 0.3), "past the near grid: the far grid's for the whole line (0.3)");
ok(twin(130 * BAKE_GRIDS.far.cell, 50, 0) === 1, 'past the far grid: nothing');
const seamAt = (SUN_BAKE_WINDOW - SUN_BAKE_SEAM / 2 - 0.5) * BAKE_GRIDS.near.cell;
ok(near(twin(seamAt, 50, 0), (0.4 + 0.3) / 2), "half way through the near grid's seam: half its light, half the far grid's");
const fadeAt = (SUN_BAKE_WINDOW - SUN_BAKE_SEAM / 2 - 0.5) * BAKE_GRIDS.far.cell;
ok(near(twin(fadeAt, 50, 0), (1 + 0.3) / 2), "half way through the far grid's last cells: half its shadow (the tile comes back as it goes)");
SUN_U.cs1.w = 2;
ok(near(twin(0, 50, 0), 0.4), "the strength is the bake's: a reader takes the light as it is stored");
SUN_U.cs1.w = 1;
SUN_U.cs0.x = 0;
ok(twin(0, 50, 0) === 1 && SUN_TWIN_OUT[1] === 0, 'the bake not drawn: exactly 1');
SUN_U.cs0.x = 1;
SUN_U.cs1.set(0.99995, 0.01, 0, 1);
// (The clouds' consolidation, C2.5: the twin follows the card, `cs0.x` alone deciding. No writer marks the bake drawn under a light too
// low (the sweep above); marked so by hand, the twin reads the bake as the card's function would, the light clamped to the least.)
{
  const t = twin(0, 50, 0);
  ok(SUN_TWIN_OUT[1] === 1 && t > 0 && t <= 1, `a light too low, the bake marked drawn by hand (no writer does): read as the card reads it, the light clamped to the least (${t.toFixed(4)})`);
}
SUN_U.cs1.set(0, 1, 0, 1);

// ---------------------------------------------------------------- the shadow's edges: the bake's light and its readers' own lines
{
  type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** The tip the wave started from, whose readers blended the depth and took e to the minus it after. */
  const EDGE_BASE = '24440327dc74659e918af9835c709fa5096ad6de';
  const N = BAKE_N;
  const FAR = BAKE_GRIDS.far.cell;
  /** Lines with their comments and type words out. */
  const plain = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/: \{(?: \w+: Any;?)+ \}/g, '').replace(/: (?:Any|number|string|BakeNodes)\b/g, '').replace(/ as Any\b/g, '');
  const between = (text: string, a: string, b: string): string => {
    const i = text.indexOf(a);
    assert.ok(i >= 0 && text.indexOf(a, i + 1) < 0, `one ${JSON.stringify(a)}`);
    return text.slice(i, text.indexOf(b, i) + b.length);
  };

  /** A whole number of a compute's (its division and remainder a card's `i32`'s). */
  class Whole extends Nd {
    constructor(v: number) {
      super([Math.trunc(v)], false);
    }
    add(o: Any): Whole {
      return new Whole(this.n[0] + o.n[0]);
    }
    sub(o: Any): Whole {
      return new Whole(this.n[0] - o.n[0]);
    }
    mul(o: Any): Whole {
      return new Whole(this.n[0] * o.n[0]);
    }
    div(o: Any): Whole {
      return new Whole(this.n[0] / o.n[0]);
    }
    mod(o: Any): Whole {
      return new Whole(this.n[0] % o.n[0]);
    }
    toVar(): Whole {
      return this;
    }
  }
  /** The makers the lines call, in one arithmetic. */
  const kitOf = (single: boolean): Any => {
    const lift = (a: Nd | number): Nd => (typeof a === 'number' ? new Nd([a], single) : a);
    return { ...standInMakers(single), int: (a: Nd | number) => new Whole(lift(a).n[0]), ivec3: (...a: Nd[]) => a.map((x) => x.n[0]), exp: (a: Nd | number) => new Nd(lift(a).n.map(Math.exp), single) };
  };
  const DOUBLES = kitOf(false);
  const SINGLES = kitOf(true);

  // ---- the light compute's own lines, a dispatch at a time
  const TEXEL = plain(between(MARCH_TEXT, 'const texelOf = (per: number, wide = 1)', '\n  };\n'));
  const LIGHT = plain(between(MARCH_TEXT, 'const t = texelOf(BAKE_N * BAKE_L.depth, BAKE_LIGHT_WIDE);', '\n    });\n'));
  const LINES_MOST = BAKE_U.lines.length;
  const LIGHT_NAMES = ['int', 'float', 'vec4', 'ivec3', 'min', 'select', 'If', 'exp', 'instanceIndex', 'LINES', 'B', 'CS1', 'L4', 'RT', 'storageTexture3D', 'BAKE_PICTURES', 'BAKE_N', 'BAKE_L', 'BAKE_LIGHT_WIDE', 'BAKE_LINES_MOST', 'BAKE_SOFT', 'sheet'];
  const lightRun = new Function(...LIGHT_NAMES, `${TEXEL}\n${LIGHT}`) as (...a: unknown[]) => void;
  /** The two pictures the lines read and write, their floor's slice alone (all these reads stand under the floor). */
  const depths = new Float32Array(N * N * BAKE_R.depth * 4);
  const lit = bake;
  /**
   * The light of `lines` (a row, 0, or a column, 1, and its stored index) as the bake dispatches it, at the floor's slice; with `clouds`,
   * the clouds' own at that strength (`L4.x`), at the floor's slice of their stretch, in place of the ground's.
   */
  const lightLines = (lines: [number, number][], o: { strength?: number; clouds?: number; soft?: number; wide?: number; kit?: Any } = {}): void => {
    const k = o.kit ?? DOUBLES;
    const wide = o.wide ?? BAKE_LIGHT_WIDE;
    const single = k === SINGLES;
    const cs1 = new Nd([0, 1, 0, o.strength ?? 1], single);
    const l4 = new Nd([o.clouds ?? 1, 0, 0, 0], single);
    const slice = o.clouds === undefined ? 0 : BAKE_L.cloudsAt;
    // (Any slice but the floor's holds no cloud near and no number far, so a far depth read from the wrong slice shows.)
    const RT = { load: (at: number[]) => new Nd(at[2] === 0 ? [...depths.subarray((at[1] * N + at[0]) * 4, (at[1] * N + at[0]) * 4 + 4)] : [0, 0, NaN, NaN], single) };
    const store = (_p: unknown, at: number[], v: Nd): Any => ({ toWriteOnly: () => ({ toStack: () => lit.set(v.n, (at[2] * N * N + at[1] * N + at[0]) * 4) }) });
    for (let from = 0; from < lines.length; from += LINES_MOST) {
      const some = lines.slice(from, from + LINES_MOST);
      const LINES = { element: (i: Nd) => new Nd([...(some[i.n[0]] ?? [0, 0]), 0, 0], single) };
      const B = { bk3: new Nd([some.length, 0, 0, 0], single) };
      for (let q = 0; q < some.length * wide; q++)
        for (let a = 0; a < N; a++) lightRun(k.int, k.float, k.vec4, k.ivec3, k.min, k.select, k.If, k.exp, new Whole((q * BAKE_L.depth + slice) * N + a), LINES, B, cs1, l4, RT, store, { light: null }, N, BAKE_L, wide, LINES_MOST, o.soft ?? BAKE_SOFT, null); // (A sky without the high clouds' sheet; with one, `cirrusSheetGpu.test.ts`.)
    }
  };
  const ROWS = (from: number, to: number): [number, number][] => Array.from({ length: to - from + 1 }, (_, i) => [0, (((from + i) % N) + N) % N]);
  /** The depths at every stored cell: near R (both channels), far R, far G. */
  const layDepths = (f: (i: number, j: number) => [number, number, number]): void => {
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const [nr, r, g] = f(i, j);
        depths.set([nr, nr, r, g], (j * N + i) * 4);
      }
  };

  // ---- the readers' own lines
  const gpuText = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../../src/sky/clouds/cloudSunGpu.ts'), 'utf8').replace(/\r\n/g, '\n');
  const READ = plain(`${between(gpuText, 'function across(', '\n}\n')}\n${between(gpuText, 'function sunBakeFadeNodes(', '\n}\n')}\n${between(gpuText, 'export function sunBakeLightNodes(', '\n}\n').replace('export ', '')}`);
  const READ_NAMES = ['float', 'abs', 'clamp', 'floor', 'max', 'min', 'mix', 'select', 'vec3', 'If'];
  const cardLines = new Function(...READ_NAMES, 'BAKE_GRIDS', 'BAKE_L', 'BAKE_N', 'SUN_BAKE_SEAM', 'SUN_BAKE_WINDOW', 'SUN_LIGHT_LEAST', 'tex', 'n', 'p', 'y', `${READ}\nreturn sunBakeLightNodes(tex, n, p, y);`) as (...a: unknown[]) => Nd;
  /** A card's filtered tap of the light picture: eight texels, wrapped across and held at the ends. */
  const filtered = (u: number, v: number, w: number): number[] => {
    const out = [0, 0, 0, 0];
    const at = [u * N - 0.5, v * N - 0.5, w * BAKE_L.depth - 0.5];
    for (let c = 0; c < 8; c++) {
      const cell = at.map((x, i) => Math.floor(x) + ((c >> i) & 1));
      const share = at.reduce((s, x, i) => s * (1 - Math.abs(x - cell[i])), 1);
      const [i, j] = cell.map((x) => ((x % N) + N) % N);
      const k = Math.min(Math.max(cell[2], 0), BAKE_L.depth - 1);
      for (let ch = 0; ch < 4; ch++) out[ch] += share * lit[(k * N * N + j * N + i) * 4 + ch];
    }
    return out;
  };
  const cardAt = (k: Any, x: number, y: number, z: number): number => {
    const single = k === SINGLES;
    const V = (v: { x: number; y: number; z: number; w: number }): Nd => new Nd([v.x, v.y, v.z, v.w], single);
    const tex = { sample: (at: Nd) => ({ level: () => new Nd(filtered(at.n[0], at.n[1], at.n[2]), single) }) };
    const n = { cs1: V(SUN_U.cs1), bk0: V(BAKE_U.bk0), bk1: V(BAKE_U.bk1), bk2: V(BAKE_U.bk2), bk3: V(BAKE_U.bk3) };
    return cardLines(...READ_NAMES.map((m) => k[m]), BAKE_GRIDS, BAKE_L, N, SUN_BAKE_SEAM, SUN_BAKE_WINDOW, SUN_LIGHT_LEAST, tex, n, new Nd([x, y, z], single), new Nd([y], single)).n[0];
  };

  // ---- the march's own read of it at a lit sample (`bakeReadNodes`), the clouds' own shadows
  const MARCH_READ = plain(`${between(MARCH_TEXT, 'function bakeAcross(', '\n}\n')}\n${between(MARCH_TEXT, 'function bakeReadNodes(', '\n}\n')}`);
  const MARCH_READ_NAMES = ['float', 'abs', 'max', 'select', 'vec2', 'vec3', 'vec4'];
  const marchLines = new Function(...MARCH_READ_NAMES, 'If', 'BAKE_GRIDS', 'BAKE_L', 'BAKE_R', 'BAKE_N', 'BAKE_WINDOW', 'JUMP_NODE', 'bakePartOf', 'T', 'L', 'B', 'p', 'y', `${MARCH_READ}\nreturn bakeReadNodes(T, L, B, p, y);`) as (...a: unknown[]) => { r: Nd; e: Nd; g: Nd };
  /** What a lit sample at (`x`, `z`) under the floor is told of the cloud past the reach: `e`, the light it lets through, and `g`, its depth times the strength. */
  const farOf = (x: number, z: number): { e: number; g: number } => {
    const V = (v: { x: number; y: number; z: number; w: number }): Nd => new Nd([v.x, v.y, v.z, v.w], false);
    const If = (c: Nd, body: () => void): Any => {
      let done = !!c.n[0];
      if (done) body();
      const chain = {
        ElseIf: (c2: Nd, b2: () => void): Any => {
          if (!done && c2.n[0]) {
            done = true;
            b2();
          }
          return chain;
        },
      };
      return chain;
    };
    const T = { sample: () => ({ level: () => new Nd([0, 0, 0, 0], false) }) };
    const L = { sample: (at: Nd) => ({ level: () => new Nd(filtered(at.n[0], at.n[1], at.n[2]), false) }) };
    const B = { bk0: V(BAKE_U.bk0), bk1: V(BAKE_U.bk1), bk2: V(BAKE_U.bk2), bk3: V(BAKE_U.bk3) };
    const a = marchLines(...MARCH_READ_NAMES.map((m) => DOUBLES[m]), If, BAKE_GRIDS, BAKE_L, BAKE_R, N, N / 2 - 1.5, KITS.find((q) => !q.single)!.jn, bakePartOf, T, L, B, new Nd([x, 50, z], false), new Nd([50], false));
    return { e: a.e.n[0], g: a.g.n[0] };
  };

  // ---- the twin gives the readers' answer
  let seed = 11;
  const rnd = (): number => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  {
    for (let i = 0; i < lit.length; i++) lit[i] = rnd();
    let worst = 0;
    let worstS = 0;
    let shaded = 0;
    for (let q = 0; q < 6000; q++) {
      const reach = [0.4, 1, 4.6][q % 3] * (N / 2) * BAKE_GRIDS.near.cell;
      BAKE_U.bk0.set(-125 * rnd(), -125 * rnd(), Math.floor(rnd() * N), Math.floor(rnd() * N));
      BAKE_U.bk1.set(-500 * rnd(), -500 * rnd(), Math.floor(rnd() * N), Math.floor(rnd() * N));
      BAKE_U.bk3.w = q % 5 === 0 ? 31 / 26 : 1;
      const up = 0.02 + 0.98 * rnd() ** 2;
      const az = 6.283 * rnd();
      SUN_U.cs1.set(Math.sqrt(1 - up * up) * Math.cos(az), up, Math.sqrt(1 - up * up) * Math.sin(az), 1);
      const at = [(2 * rnd() - 1) * reach, q % 2 ? 1000 - 900 * rnd() : 500 + 16_000 * rnd(), (2 * rnd() - 1) * reach] as const;
      const t = twin(...at);
      worst = Math.max(worst, Math.abs(t - cardAt(DOUBLES, ...at)));
      worstS = Math.max(worstS, Math.abs(t - cardAt(SINGLES, ...at)));
      if (t < 1) shaded++;
    }
    ok(worst < 1e-12 && worstS < 1e-4 && shaded > 3000, `the twin is the readers' own lines over a picture of random light (${worst.toExponential(1)} apart at the most in doubles, ${worstS.toExponential(1)} in single floats, where a place rounds; 6000 points in both grids, their seams and past them, under the floor and over it, any light, the grids stretched, ${shaded} of them shaded)`);
  }
  // (The light overhead again, the grids' middle cells anywhere: every point below stands under the floor.)
  lit.fill(1);
  SUN_U.cs1.set(0, 1, 0, 1);
  BAKE_U.bk3.w = 1;
  /** The far grid with the camera on its middle cell, stored at (`mi`, `mj`); the near one out of the way. */
  const farAt = (mi: number, mj: number): void => {
    BAKE_U.bk0.set(1e9, 0, 0, 0);
    BAKE_U.bk1.set(0, 0, mi, mj);
  };

  // ---- the blend's weights
  {
    // One cell black past any strength, every other clear: what it takes at a point is its weight there. Walked in sixteenths of a cell
    // across the picture's middle and across its wrap, in the far grid and in the near one.
    const weightsOf = (ci: number, cj: number, nearCell = false): number[] => {
      layDepths((i, j) => (i === ci && j === cj ? [nearCell ? 1e6 : 0, 0, nearCell ? 0 : 1e6] : [0, 0, 0]));
      lightLines(ROWS(cj - 2, cj + 2));
      farAt(ci, cj);
      if (nearCell) BAKE_U.bk0.set(0, 0, ci, cj);
      const cell = nearCell ? BAKE_GRIDS.near.cell : FAR;
      const out: number[] = [];
      for (const row of [0, 0.4]) for (let s = -48; s <= 48; s++) out.push(1 - twin((s / 16) * cell, 50, row * cell));
      layDepths(() => [0, 0, 0]);
      lightLines(ROWS(cj - 2, cj + 2));
      return out;
    };
    const mid = weightsOf(100, 90);
    const others = [weightsOf(0, N - 1), weightsOf(100, 90, true), weightsOf(N - 1, 0, true)];
    const steps = mid.map((w, i) => (i % 97 ? Math.abs(w - mid[i - 1]) : 0));
    const most = Math.max(...steps);
    ok(mid.every((w) => w >= -1e-7) && Math.max(...mid) < 0.45 && most < 0.021 && mid[0] < 1e-7 && mid[96] < 1e-7, `a cell's share of the light at a point falls off smoothly over two cells either way: ${Math.max(...mid).toFixed(3)} at its middle, never moving by more than ${most.toFixed(4)} in a sixteenth of a cell`);
    ok(others.every((o) => mid.every((w, i) => Math.abs(w - o[i]) < 1e-6)), "and the same across the picture's wrap, its row and column both at the seam, and in the near grid's own cells");
    // The shares at a point sum to one: a sky black everywhere lets nothing through, a clear one everything, and an even one its own
    // light, exactly, in doubles and as the card's single floats sum them.
    for (const [k, name] of [[DOUBLES, 'doubles'], [SINGLES, 'single floats']] as const) {
      const even = (d: number, strength = 1): number[] => {
        layDepths(() => [d, d, d]);
        lightLines(ROWS(60, 66), { kit: k, strength });
        farAt(63, 63);
        return [twin(0.3 * FAR, 50, -0.7 * FAR), lit[(63 * N + 63) * 4], lit[(63 * N + 63) * 4 + 3], lit[(63 * N + 63) * 4 + 2]];
      };
      const clear = even(0);
      const black = even(1e6);
      const thin = even(0.7);
      const nought = even(0.7, 0);
      ok(clear.every((x) => x === 1) && nought.every((x) => x === 1) && black.every((x) => x === 0) && Math.abs(thin[1] - Math.exp(-0.7)) < 1e-7 && Math.abs(thin[2] - Math.exp(-0.7)) < 1e-7 && Math.abs(thin[3] - Math.exp(-1.4)) < 1e-7, `the shares sum to one, in ${name}: open air is 1 exactly, and so is any sky with the strength at nought (the picture of a shadow never drawn, to the bit); a black sky 0; an even one its own light, the far grid's whole line its R and G together`);
    }
  }

  // ---- an edge runs where its cloud's does
  {
    const OLD = await atBase<Any>('src/sky/clouds/cloudSun.ts', EDGE_BASE);
    if (OLD) {
      OLD.SUN_TWIN.bake = depths;
      OLD.SUN_TWIN_BAKE.u = BAKE_U;
      OLD.SUN_U.cs0.set(1, 0, 1, 0);
      OLD.SUN_U.cs1.set(0, 1, 0, 1);
    }
    /** Today's read as it stood at the base: the depth blended, then e to the minus it. */
    const before = (x: number, y: number, z: number): number => {
      OLD.SUN_TWIN_IN.set([x, y, z, y]);
      OLD.cloudSunNum();
      return OLD.SUN_TWIN_OUT[0];
    };
    /** Along an edge laid straight at `deg` to the cells: its width (cells, from a fifth to four fifths of the light, the mean), its steps
     *  (how far the half-light line strays from straight, the most either way, over that width: a step narrower than half the edge it stands
     *  in is no block), and the share of the line that runs within ten degrees of the cells' own ways. */
    const edgeOf = (read: (x: number, y: number, z: number) => number, deg: number): { steps: number; hugs: number; wide: number } => {
      const m = Math.tan((deg * Math.PI) / 180);
      const crossing = (x: number, at: number): number => {
        let lo = m * x - 6;
        let hi = m * x + 6;
        for (let q = 0; q < 40; q++) {
          const c = (lo + hi) / 2;
          if (read(x * FAR, 50, c * FAR) > at) lo = c;
          else hi = c;
        }
        return (lo + hi) / 2;
      };
      const off: number[] = [];
      const y: number[] = [];
      let wide = 0;
      for (let s = -160; s <= 160; s++) {
        const x = s / 16;
        y.push(crossing(x, 0.5));
        off.push(y[y.length - 1] - m * x);
        if (s % 16 === 0) wide += ((crossing(x, 0.2) - crossing(x, 0.8)) * Math.cos((deg * Math.PI) / 180)) / 21;
      }
      const mean = off.reduce((a, b) => a + b, 0) / off.length;
      let along = 0;
      let hugs = 0;
      for (let q = 1; q < y.length; q++) {
        const dy = y[q] - y[q - 1];
        const l = Math.hypot(dy, 1 / 16);
        const way = (Math.abs(Math.atan2(dy, 1 / 16)) * 180) / Math.PI;
        along += l;
        if (way < 10 || way > 80) hugs += l;
      }
      return { steps: (Math.max(...off.map((o) => Math.abs(o - mean))) * Math.cos((deg * Math.PI) / 180)) / wide, hugs: hugs / along, wide };
    };
    const word = (e: { steps: number; hugs: number; wide: number }): string => `${(e.wide * FAR).toFixed(0)} m wide, its steps ${e.steps.toFixed(2)} of its width, ${(100 * e.hugs).toFixed(0)}% of it along the cells`;
    for (const deg of [5, 12, 20, 27, 35, 45]) {
      const m = Math.tan((deg * Math.PI) / 180);
      // (The cloud over the edge: a cell is deep where its middle stands past the line, as a cell of the bake holds the depth at its middle.)
      layDepths((i, j) => [0, 0, j - 128 > m * (i - 128) + 0.21 ? 40 : 0]);
      farAt(128, 128);
      lightLines(ROWS(110, 146), { wide: 1 });
      const now = edgeOf(twin, deg);
      const holds = (e: ReturnType<typeof edgeOf>): boolean => e.steps < 0.5 && e.wide > 0.7 && e.wide < 1.5 && (deg < 25 || e.hugs < 0.1);
      ok(holds(now), `a cloud's edge at ${deg} degrees to the cells: ${word(now)}`);
      if (OLD) {
        const was = edgeOf(before, deg);
        ok(!holds(was) && was.steps > 5 && was.hugs > 0.75, `with the order before (its reader out of git: the depth blended, e to the minus it after) the same edge fails: ${word(was)}`);
      }
      // (Light first and no neighbour blended, the cure's first half alone: no longer black at once, its line still stepped by the cells.)
      lightLines(ROWS(110, 146), { wide: 1, soft: 0 });
      const alone = edgeOf(twin, deg);
      ok(!holds(alone) && alone.steps > 1.7 * now.steps, `and with the light first but no neighbour blended: ${word(alone)}`);
      // The same cloud's shadow on the clouds under it: the march's own read of the clouds' stretch, at noon's strength and a low sun's (the
      // light's height in it, 10 degrees); the order before, the depth blended by the tap and e to the minus it after, fails.
      if (deg !== 20 && deg !== 35) continue;
      for (const s of [1, 0.17]) {
        lightLines(ROWS(110, 146), { wide: 1, clouds: s });
        const own = edgeOf((x, _y, z) => farOf(x, z).e, deg);
        ok(holds(own), `the same cloud's shadow on a lower cloud, "On lower clouds" and the light's height at ${s}: ${word(own)}`);
        lightLines(ROWS(110, 146), { wide: 1, clouds: s, soft: 0 });
        const was = edgeOf((x, _y, z) => Math.exp(-farOf(x, z).g), deg);
        ok(!holds(was) && was.steps > 1.7 * own.steps, `with the order before (the depth blended, e to the minus it after) it fails: ${word(was)}`);
      }
    }
  }

  // ---- the clouds' own stretch of the light: its shares, its strength, and what it leaves alone
  {
    const S = 0.6;
    farAt(128, 128);
    const spots = Array.from({ length: 400 }, () => [(rnd() * 8 - 4) * FAR, (rnd() * 8 - 4) * FAR] as const);
    // One cell black, every other clear: its share of the light at a point is its share of the depth there.
    layDepths((i, j) => [0, 0, i === 128 && j === 128 ? 1e6 : 0]);
    lightLines(ROWS(120, 136), { clouds: S });
    const parts = spots.map(([x, z]) => farOf(x, z));
    const worst = Math.max(...parts.map((q) => Math.abs(1 - q.e - q.g / (S * 1e6))));
    ok(worst < 1e-6 && parts.some((q) => q.e < 0.6) && parts.some((q) => q.e === 1), `a far cell's share of the light at a lit sample is its share of the depth there (${worst.toExponential(1)} apart at the most over ${spots.length} points)`);
    // The two strengths, each its own: a sky of any depths, the ground's strength moved under the clouds' stretch and theirs under its.
    layDepths(() => [rnd() * 3, rnd() * 3, rnd() * 6]);
    const SLICE = N * N * 4;
    const both = (strength: number, clouds: number): [Float32Array, Float32Array] => {
      lightLines(ROWS(124, 132), { strength });
      lightLines(ROWS(124, 132), { strength, clouds });
      return [lit.slice(0, SLICE), lit.slice(BAKE_L.cloudsAt * SLICE, (BAKE_L.cloudsAt + 1) * SLICE)];
    };
    const alike = (a: Float32Array, b: Float32Array, chans: readonly number[]): boolean => {
      for (let q = 124 * N; q < 133 * N; q++) for (const c of chans) if (!Object.is(a[q * 4 + c], b[q * 4 + c])) return false;
      return true;
    };
    const one = both(1, S);
    const ground = both(0.4, S);
    const clouds = both(1, 0.3);
    // (The far depth beside the clouds' light is of their strength too: at half of it, half the depth.)
    const scaled = (a: Float32Array, b: Float32Array, by: number): boolean => {
      for (let q = 124 * N; q < 133 * N; q++) if (Math.abs(a[q * 4 + 3] - by * b[q * 4 + 3]) > 1e-6 * a[q * 4 + 3]) return false;
      return true;
    };
    ok(alike(one[1], ground[1], [2, 3]) && !alike(one[0], ground[0], [2, 3]) && alike(one[0], clouds[0], [0, 1, 2, 3]) && !alike(one[1], clouds[1], [2]) && scaled(one[1], clouds[1], S / 0.3), "the shadow on the ground and the shadow on lower clouds each keep their own strength: neither's moves the other's light; and the far depth beside the clouds' light is worked at the clouds' strength, as that light is");
    // Nought, open air, an even deck, and a rough one's mean.
    const at = (g: () => number, clouds: number, k: Any = DOUBLES): { e: number; g: number }[] => {
      layDepths(() => [0, 0, g()]);
      lightLines(ROWS(120, 136), { clouds, kit: k });
      return spots.map(([x, z]) => farOf(x, z));
    };
    // (The slices beside theirs open air's, as the bake writes them, the unread one under in the ground's way, all light, and the clouds'
    // own next in theirs, no depth: a tap on a slice may weigh the next by a rounding's sliver.)
    for (let q = 0; q < N * N; q++) {
      lit.set([1, 1, 1, 1], (BAKE_L.cloudsAt - 1) * SLICE + q * 4);
      lit.set([1, 1, 1, 0], (BAKE_L.cloudsAt + 1) * SLICE + q * 4);
    }
    const cells = (c: number, v: number): boolean => alike(new Float32Array(SLICE).fill(v), lit.slice(BAKE_L.cloudsAt * SLICE, (BAKE_L.cloudsAt + 1) * SLICE), [c]);
    let bare = true;
    let even = 0;
    for (const k of [DOUBLES, SINGLES]) {
      const open = at(() => 0, 1, k);
      bare = bare && cells(2, 1) && cells(3, 0) && open.every((q) => near(q.e, 1, 1e-12) && q.g === 0);
      const nought = at(() => 5, 0, k);
      bare = bare && cells(2, 1) && cells(3, 0) && nought.every((q) => near(q.e, 1, 1e-12) && q.g === 0);
      even = Math.max(even, ...at(() => 6, 0.17, k).map((q) => Math.max(Math.abs(q.e - Math.exp(-0.17 * 6)), Math.abs(q.g - 0.17 * 6))));
    }
    ok(bare && even < 1e-5, `open air lets all of the light through and holds no depth, and so does any sky at the strength's nought, every cell exactly 1 and 0 (the march then draws the light of a sky with no far cloud, to the bit); an even deck lets its own light through (${even.toExponential(1)} off)`);
    const rough = at(() => 4.5 + 3 * rnd(), 0.17);
    const mean = (f: (q: { e: number; g: number }) => number): number => rough.reduce((a, q) => a + f(q), 0) / rough.length;
    const apart = Math.abs(mean((q) => q.e) - mean((q) => Math.exp(-q.g)));
    ok(apart < 0.01, `under a whole deck 4.5 to 7.5 deep the light on the clouds below stays as it was on the mean (${apart.toFixed(4)} apart)`);
  }

  // ---- a whole deck and open air
  {
    const OLD = await atBase<Any>('src/sky/clouds/cloudSun.ts', EDGE_BASE);
    const rough = Array.from({ length: N * N }, () => rnd());
    let deck = 0;
    let open = 0;
    let thin = 0;
    let even = 0;
    for (const [d, spread] of [[6, 1.5], [0, 0], [0.7, 0], [0.7, 0.03]]) {
      layDepths((i, j) => [0, d * 0.1, d * 0.9 + spread * (2 * rough[j * N + i] - 1)]);
      lightLines(ROWS(108, 148), { wide: 1 });
      farAt(128, 128);
      if (!OLD) continue;
      OLD.SUN_TWIN.bake = depths;
      OLD.SUN_TWIN_BAKE.u = BAKE_U;
      OLD.SUN_U.cs0.set(1, 0, 1, 0);
      OLD.SUN_U.cs1.set(0, 1, 0, 1);
      for (let q = 0; q < 4000; q++) {
        const at = [(rnd() * 36 - 18) * FAR, 50, (rnd() * 36 - 18) * FAR] as const;
        OLD.SUN_TWIN_IN.set([at[0], at[1], at[2], at[1]]);
        OLD.cloudSunNum();
        const apart = Math.abs(twin(...at) - OLD.SUN_TWIN_OUT[0]);
        if (d === 6) deck = Math.max(deck, apart);
        else if (d === 0) open = Math.max(open, apart);
        else if (spread === 0) even = Math.max(even, apart);
        else thin = Math.max(thin, apart);
      }
    }
    // (An uneven thin deck's own light runs over 0.03 from its thickest cell to its thinnest: the smooth read can differ by part of that.)
    const own = Math.exp(-0.67) - Math.exp(-0.73);
    if (OLD) ok(deck < 0.01 && open === 0 && even < 1e-6 && thin < own / 2, `against the reader before: under a whole deck 4.5 to 7.5 deep at most ${deck.toFixed(4)} apart, in open air exactly the same, under an even thin one ${even.toExponential(1)}, under an uneven thin one (0.67 to 0.73 deep) ${thin.toFixed(4)}, less than half its own light's spread (${own.toFixed(4)})`);
  }

  // ---- an edge stands on its cloud wherever the grids have moved to
  {
    // A cloud laid on the ground's own far cells (the grids ride it, `cloudBake.test.ts` 6, so it stands still in their frame), the window
    // walked 9 cells east and 5 south across the picture's seam a cell at a time, each line that comes in baked as the frame bakes it: its
    // depths, then its light with the line on each side. Looked at over the 41 stored rows round the seam, where the window's two ends meet.
    const SOME = ROWS(236, 20 + N);
    const some = new Set(SOME.map(([, j]) => j));
    const deep = (ci: number, cj: number): number => (Math.sin(ci * 0.7) + Math.cos(cj * 0.9 + ci * 0.2) > 0.3 ? 30 : 0);
    const stored = (c: number): number => ((c % N) + N) % N;
    const start = [N * 3 + 251, N * 5 + 126];
    const cellOf = (i: number, c: number): number => c + bakeRelOf(i, stored(c));
    const lay = (c: number[]): void => layDepths((i, j) => [0, 0, deep(cellOf(i, c[0]), cellOf(j, c[1]))]);
    const walk = (wide: number): { ci: number; cj: number } => {
      const c = start.slice();
      lay(c);
      lightLines(SOME, { wide: 1 });
      const line = (kind: number, at: number): void => {
        for (let a = 0; a < N; a++) {
          const [i, j] = kind ? [at, a] : [a, at];
          depths[(j * N + i) * 4 + 3] = deep(cellOf(i, c[0]), cellOf(j, c[1]));
        }
        lightLines([[kind, at]], { wide });
      };
      for (let s = 0; s < 9; s++) {
        c[0] += 1;
        line(1, stored(c[0] + N / 2 - 1));
        if (s < 5) {
          c[1] += 1;
          line(0, stored(c[1] + N / 2 - 1));
        }
      }
      return { ci: c[0], cj: c[1] };
    };
    /** Every cell a reader's tap may weigh: the most it stands off the light a whole bake there would give it. */
    const stale = (c: { ci: number; cj: number }): number => {
      const kept = lit.slice(0, N * N * 4);
      lay([c.ci, c.cj]);
      lightLines(SOME, { wide: 1 });
      let worst = 0;
      for (let a = -N / 2 + 1; a < N / 2 - 1; a++)
        for (let b = -N / 2 + 1; b < N / 2 - 1; b++) {
          const at = (stored(c.cj + b) * N + stored(c.ci + a)) * 4 + 3;
          if (some.has(stored(c.cj + b))) worst = Math.max(worst, Math.abs(kept[at] - lit[at]));
        }
      lit.set(kept);
      return worst;
    };
    // (Clear of the far grid's own fade, which goes with the window.)
    const cloudAt = Array.from({ length: 300 }, (_, q) => [start[0] + rnd() * 200 - 90, start[1] + (q % 2 ? 111 + 6 * rnd() : -112 + 5 * rnd())]);
    const readFrom = (c: number[]): number[] => {
      farAt(stored(c[0]), stored(c[1]));
      return cloudAt.map(([x, z]) => twin((x - c[0]) * FAR, 50, (z - c[1]) * FAR));
    };
    lay(start);
    lightLines(SOME, { wide: 1 });
    const first = readFrom(start);
    const c = walk(BAKE_LIGHT_WIDE);
    const then = readFrom([c.ci, c.cj]);
    const off = stale(c);
    const worst = Math.max(...first.map((t, i) => Math.abs(t - then[i])));
    ok(off === 0 && worst < 1e-6 && first.some((t) => t > 0.2 && t < 0.8), `the window walked 9 cells east and 5 south over its cloud, a line baked as it comes in: every cell a reader may weigh holds the light a whole bake there gives it (${off} off), and 300 points of the cloud's shadow read what they read before (${worst.toExponential(1)} apart)`);
    const narrow = stale(walk(1));
    ok(narrow > 0.1, `with a line's light worked without its neighbours' the cells beside it keep the light of a cloud that is gone (${narrow.toFixed(2)} off)`);
  }
}

// ---------------------------------------------------------------- the check's numbers
// A truth with a sharp edge and the bake with the same edge over four cells: the widths and the errors as made.
const n = 64;
const v = new Float32Array(n * n * 4);
for (let j = 0; j < n; j++) {
  for (let i = 0; i < n; i++) {
    const k = (j * n + i) * 4;
    v[k] = i < 32 ? 2 : 0;
    // (The bake's column is what gets through; its ramp here the depth's, so the light falls over less of it.)
    const ramp = i < 30 ? 1 : i > 34 ? 0 : (34 - i) / 4;
    v[k + 1] = Math.exp(-2 * ramp);
  }
}
const st = sunCheckStats(v, n, 62.5, 1) as Record<string, Record<string, number>>;
ok(st.truth.edges === n && st.truth.medianWidthM < 62.5, `the truth's edge in every row, under a cell wide (${st.truth.medianWidthM} m)`);
// (The ramp is the depth's; what gets through falls over less of it, its fifth to four fifths about two cells of the four.)
ok(st.bake.medianWidthM > 1.5 * 62.5 && st.bake.medianWidthM < 4 * 62.5 && st.bake.meanDT < 0, `the bake's ramp measured between a fifth and four fifths of its fall (${st.bake.medianWidthM} m), darker than the truth past its edge`);
{
  // (The strength is the truth's alone: the bake's column has it in it already.)
  const [t1, b1] = sunCheckBytes(v, n, 1);
  const [t2, b2] = sunCheckBytes(v, n, 2);
  ok(!('map' in st) && sunCheckBytes(v, n, 1).length === 2 && t1[0] === Math.round(255 * Math.exp(-2)) && t2[0] === Math.round(255 * Math.exp(-4)) && b1.every((x, i) => x === b2[i]), "the check holds the truth and the bake, no map; the strength asked moves the truth's column alone, the bake's having it in it");
}

cloudSunReset();
tuneShadow({ strength: 1 });
console.log(`\ncloudSun: ${checks} checks passed`);
