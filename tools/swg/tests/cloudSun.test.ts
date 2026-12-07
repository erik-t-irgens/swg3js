// Row 24a's item 8: the clouds' shadow's pure parts (`src/sky/clouds/cloudSun.ts`): the frame's choice of source and the map's sweep
// (`cloudSunFrame`), the hold that stands every reader down on a frame the clouds did not write (`cloudSunHold`), the call-free twin
// of the one function (`cloudSunNum`) over pictures of known depths, the check's numbers (`sunCheckStats`), the console's dials
// (`tuneShadow`), and the dial group the menu and the lab both list. The twin is held to the card's own nodes on the page (the
// check's `twin`), which node cannot run.
//
// Run: node tools/swg/tests/cloudSun.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BAKE_GRIDS, BAKE_N, BAKE_R } from '../../../src/sky/clouds/cloudBake.ts';
import { BAKE_U } from '../../../src/sky/clouds/cloudBakeGpu.ts';
import { CLOUD_LAYER_VEC4, CLOUD_STACK_FLOATS } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_SHADOW_FROM, CLOUD_SHADOW_TUNE, SUN_CAM, SUN_TWIN_BAKE, SUN_BAKE_SEAM, SUN_BAKE_WINDOW, SUN_IN, SUN_MAP, SUN_MAP_WINDOW, SUN_OUT, SUN_STATE, SUN_TWIN, SUN_TWIN_IN, SUN_TWIN_OUT, SUN_U, cloudSunFrame, cloudSunHold, cloudSunNum, cloudSunReset, sunCheckStats, sunSpanFrame, tuneShadow } from '../../../src/sky/clouds/cloudSun.ts';
import { marchDialGroups } from '../../../src/sky/clouds/cloudDials.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

// ---------------------------------------------------------------- the dials
ok(CLOUD_SHADOW_TUNE.from === 2 && CLOUD_SHADOW_TUNE.strength === 1, "the clouds' shadow starts from the map at strength 1");
ok(tuneShadow({ from: 'the map' }).length === 0 && CLOUD_SHADOW_TUNE.from === 2, "from takes its words ('the map' is 2)");
ok(tuneShadow({ from: 0 }).length === 0 && CLOUD_SHADOW_TUNE.from === 0, 'from takes its number');
ok(tuneShadow({ from: 'clouds' }).length === 1 && CLOUD_SHADOW_TUNE.from === 0, 'a word that is no source is refused, the dial unmoved');
ok(tuneShadow({ strength: 9 }).length === 0 && CLOUD_SHADOW_TUNE.strength === 3, 'strength is held to its range');
ok(tuneShadow({ nothing: 1 }).length === 1, 'a key that is no shadow dial is refused in words');
tuneShadow({ from: 2, strength: 1 });
const group = marchDialGroups().find((g) => g.title === "The clouds' shadow");
ok(!!group && group.dials.length === 2 && group.dials[0].key === 'tune.shadow.from' && group.dials[1].key === 'tune.shadow.strength', "the menu's and the lab's list hold one group, The clouds' shadow, its source and its strength");
const fromDial = group!.dials[0] as { choices: readonly string[]; get(): string; set(v: string): void };
fromDial.set(CLOUD_SHADOW_FROM[1]);
ok(CLOUD_SHADOW_TUNE.from === 1 && fromDial.get() === 'the bake', "the source's buttons set the dial and read it back");
fromDial.set(CLOUD_SHADOW_FROM[2]);

// ---------------------------------------------------------------- the readers' nodes, as text (node compiles no WGSL)
// Both broke every lit program on the card while every suite passed: a layout function's body is built once for every program of
// the backend (the uniforms it read were the first program's struct members), and the plain texture node builds its place as two
// numbers whatever it is handed (a 3D picture sampled at a vec2). Held here as the source's text.
{
  const here = dirname(fileURLToPath(import.meta.url));
  const strip = (s: string) => s.replace(/\r\n/g, '\n').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const code = strip(readFileSync(join(here, '../../../src/sky/clouds/cloudSunGpu.ts'), 'utf8'));
  const march = strip(readFileSync(join(here, '../../../src/sky/clouds/cloudMarch.ts'), 'utf8'));
  const pure = strip(readFileSync(join(here, '../../../src/sky/clouds/cloudSun.ts'), 'utf8'));
  ok(!/\.setLayout\(/.test(code), "the one function is inline at each call, never a layout function (its body reads the clouds' uniforms)");
  ok(!/\bTextureNode\b|\bTexture3DNode\b/.test(code) && (code.match(/texture3D\(/g) ?? []).length === 2, "the readers' pictures are 3D textures' nodes (their place built as three numbers), two of them");
  // The independent check: a picture swapped under one binding reached only the render objects three refreshed in full after the swap
  // (a third of the lit world drew a one-texel nought, the bundled meshes never took the bake), while every suite passed. Both sources'
  // pictures are bound for good, each made once and never swapped, and the source is the uniform's alone.
  ok(/texture3D\(BAKE_PICTURES\.depths\)/.test(code) && /texture3D\(SUN_PICTURES\.map\)/.test(code), "both sources' pictures are bound in every reader for good: the bake's depths and the map, each a picture made once a session");
  ok(!/\.value\s*=(?!=)/.test(code) && !/updateType/.test(code) && !/SUN_TEX\b/.test(code + march + pure), 'no reader\'s picture is ever swapped: no node value written, no node updated a render, no picture handed over a frame');
  ok(/dispose\(\)/.test(code) === false, "neither picture is ever let go (a picture made again is a binding three's still and bundled objects never refresh)");
  // Three renames a name met twice in one program (with a warning, a program at a time): the ground's give-way and the check's two
  // columns each carry names of their own beside the light's call.
  ok(/sunBakeFadeNodes\(n, a\.p, a\.y, 'G'\)/.test(code) && /sunMapFadeNodes\(n, a\.p, a\.y, 'G'\)/.test(code), "the give-way's window sums carry names of their own ('G'), beside the light's call in the same ground program");
  ok(/sunDepthNodes\(S\.texA, S\.texB, S, p, y, 1, 'KA'\)/.test(march) && /sunDepthNodes\(S\.texA, S\.texB, S, p, y, 2, 'KB'\)/.test(march), "the check's two columns read the very function the readers do, each with names of its own");
  ok(!/toVar\('swgSun(?!Depth'|Give'|GA')/.test(code), "every name the depth's nodes take is tagged by its call (only the one function's and the give-way's own are fixed)");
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
sunSpanFrame(stack, 3, 200);
ok(SUN_IN[5] === 1300 && SUN_IN[6] === 9000, "the span: the lowest drawn band's bottom (its base less the map's spread) to the highest drawn top; a layer not drawn adds nothing");
sunSpanFrame(null, 0, 200);
ok(Number.isNaN(SUN_IN[5]) && Number.isNaN(SUN_IN[6]), 'no stack, no span');

// ---------------------------------------------------------------- the frame: the source, the map's sweep, the give-way, the hold
const frameIn = (o: { cut?: boolean; bake?: boolean; drawing?: boolean; landed?: boolean; x?: number; ly?: number }) => {
  // (The sun's frame sees the camera the clouds' pass then writes: no move between them.)
  SUN_CAM[0] = o.x ?? 100.25;
  SUN_CAM[1] = 40.5;
  SUN_CAM[2] = -300.75;
  SUN_IN[0] = o.x ?? 100.25;
  SUN_IN[1] = 40.5;
  SUN_IN[2] = -300.75;
  SUN_IN[3] = o.cut ? 1 : 0;
  SUN_IN[4] = 1;
  sunSpanFrame(stack, 3, 200);
  const ly = o.ly ?? 0.8;
  SUN_IN[7] = 0.6;
  SUN_IN[8] = ly;
  SUN_IN[9] = 0;
  const l = Math.sqrt(0.36 + ly * ly);
  SUN_IN[7] /= l;
  SUN_IN[8] /= l;
  SUN_IN[10] = o.bake ? 1 : 0;
  SUN_IN[11] = o.drawing === false ? 0 : 1;
  SUN_IN[12] = o.landed === false ? 0 : 1;
  cloudSunHold();
  cloudSunFrame();
};
cloudSunReset();
tuneShadow({ from: 'the map' });
let rows = 0;
let firstWhole = -1;
for (let f = 0; f < 40; f++) {
  frameIn({ cut: f === 0 });
  rows += SUN_OUT[1];
  if (firstWhole < 0 && SUN_OUT[2] > 0.5) firstWhole = f;
}
ok(firstWhole === SUN_MAP.n / SUN_MAP.rows - 1, `the map is whole after a sweep since its cut (${SUN_MAP.n / SUN_MAP.rows} frames of ${SUN_MAP.rows} rows), and drawn from then (${firstWhole + 1})`);
ok(rows === 40 * SUN_MAP.rows && SUN_OUT[3] === 2 && SUN_U.cs0.w === 2, "the map's rows a frame every frame it is chosen; the source drawn the map");
ok(SUN_U.cs3.w === 1 && SUN_OUT[4] === 1, "the client's tile gives way where ours is chosen and the clouds draw");
ok(SUN_U.cs3.y === 1300 && SUN_U.cs3.z === 9000 && near(SUN_U.cs1.x * SUN_U.cs1.x + SUN_U.cs1.y * SUN_U.cs1.y + SUN_U.cs1.z * SUN_U.cs1.z, 1), "the uniforms carry the span and the light's way, unit");
ok(SUN_U.cs2.x <= 0 && SUN_U.cs2.x > -SUN_MAP.cell && SUN_U.cs2.y <= 0 && SUN_U.cs2.y > -SUN_MAP.cell && SUN_U.cs2.z >= 0 && SUN_U.cs2.z < SUN_MAP.n, "the map's centre cell less the camera within a cell, its stored column within the picture");
frameIn({ cut: true });
ok(SUN_OUT[2] === 0 && SUN_OUT[3] === 0 && SUN_U.cs3.w === 1, 'a cut starts the sweep again: no shadow drawn until it is whole, the tile still giving way (it never flickers in)');
for (let f = 0; f < SUN_MAP.n / SUN_MAP.rows; f++) frameIn({});
ok(SUN_OUT[3] === 2, 'whole again a sweep after the cut');
frameIn({ x: 100.25 + (SUN_MAP.n / 8) * SUN_MAP.cell });
ok(SUN_OUT[3] === 0 && SUN_OUT[2] === 0, 'a move of an eighth of the map in one frame cuts it');
// A: the bake chosen; whole, it is drawn and the map rests; not whole, the map stands in.
cloudSunReset();
tuneShadow({ from: 'the bake' });
frameIn({ bake: true });
ok(SUN_OUT[3] === 1 && SUN_OUT[1] === 0 && SUN_U.cs0.w === 1 && SUN_U.cs0.x === 1, "the bake chosen and whole: drawn, the map marches nothing; the grids said whole to every reader");
for (let f = 0; f < SUN_MAP.n / SUN_MAP.rows - 1; f++) frameIn({ bake: false });
ok(SUN_OUT[3] === 0 && SUN_OUT[1] === SUN_MAP.rows, "the bake not whole: the map marched in its place, nothing drawn until it is whole");
frameIn({ bake: false });
ok(SUN_OUT[3] === 2 && SUN_U.cs0.x === 0, "the map drawn in the bake's place once whole (A's fallback is B), the grids said not whole (nothing past the map)");
frameIn({ bake: true });
ok(SUN_OUT[3] === 1 && SUN_OUT[1] === 0, 'the bake back the frame it is whole again');
frameIn({ bake: false, landed: false });
ok(SUN_OUT[3] === 0 && SUN_OUT[1] === 0, "the map's compute not landed: nothing marched, nothing drawn");
// The client's: ours off, the tile as before.
tuneShadow({ from: 'the client' });
frameIn({ bake: true });
ok(SUN_OUT[3] === 0 && SUN_U.cs0.w === 0 && SUN_U.cs3.w === 0 && SUN_OUT[1] === 0, "the client's chosen: ours not drawn, the tile kept, no map marched");
tuneShadow({ from: 'the bake' });
// The light under the horizon's least: nothing drawn, the tile still giving way.
frameIn({ bake: true, ly: 0.01 });
ok(SUN_OUT[3] === 0 && SUN_U.cs3.w === 1, 'a light too low casts none, the tile still giving way');
// The hold: a frame the clouds did not write stands every reader down at the sun's next frame.
frameIn({ bake: true });
ok(SUN_U.cs0.w === 1 && SUN_U.cs3.w === 1, 'drawing: the bake and the give-way set');
cloudSunHold();
ok(SUN_U.cs0.w === 1, "the sun's frame after a frame the clouds wrote keeps them");
cloudSunHold();
ok(SUN_U.cs0.w === 0 && SUN_U.cs3.w === 0 && SUN_OUT[11] >= 1, "the sun's frame after a frame they did not stands the shadow down and gives the tile back");
SUN_STATE[0] = 0;
// The move onto this frame's camera: the clouds' pass writes the uniforms after the scene, at that frame's camera; the sun's frame,
// before the next scene, moves every camera-relative number by the camera's move since, so a lit fragment reads the map and the grids
// where they stand whatever the speed or the frame rate (the independent check: about 15 m at 900 m/s and 60 frames a second).
{
  tuneShadow({ from: 'the map' });
  for (let f = 0; f < SUN_MAP.n / SUN_MAP.rows; f++) frameIn({});
  SUN_TWIN_BAKE.u = BAKE_U;
  BAKE_U.bk0.set(-30.5, -60.25, 10, 20);
  BAKE_U.bk1.set(-130.5, -260.25, 30, 40);
  const was = { c2x: SUN_U.cs2.x, c2y: SUN_U.cs2.y, b0x: BAKE_U.bk0.x, b0y: BAKE_U.bk0.y, b1x: BAKE_U.bk1.x, b1y: BAKE_U.bk1.y };
  // (The map's centre cell and the grids' are lattice places, the camera's offset to them what moves: a map cell held at world x is
  // `cs2.x + camera`, the same before and after.)
  const cellX = SUN_U.cs2.x + SUN_IN[0];
  SUN_CAM[0] = SUN_IN[0] + 15.25;
  SUN_CAM[1] = SUN_IN[1] + 3.5;
  SUN_CAM[2] = SUN_IN[2] - 7.75;
  cloudSunHold();
  ok(near(SUN_U.cs2.x, was.c2x - 15.25) && near(SUN_U.cs2.y, was.c2y + 7.75) && near(SUN_U.cs2.x + SUN_CAM[0], cellX) && SUN_U.cs0.y === SUN_CAM[1], "the sun's frame moves the map's centre less the camera and the camera's height onto this frame's camera (the cell stays where it stands)");
  ok(near(BAKE_U.bk0.x, was.b0x - 15.25) && near(BAKE_U.bk0.y, was.b0y + 7.75) && near(BAKE_U.bk1.x, was.b1x - 15.25) && near(BAKE_U.bk1.y, was.b1y + 7.75) && BAKE_U.bk0.z === 10 && BAKE_U.bk1.w === 40, "and the bake's grids' centres likewise, their stored cells unmoved");
  ok(SUN_IN[0] === SUN_CAM[0] && SUN_IN[2] === SUN_CAM[2] && SUN_U.cs0.w === 2, "the clouds' camera (the haze's reference) moves with them, the map still drawn");
  const c2 = SUN_U.cs2.x;
  SUN_STATE[0] = 0;
  cloudSunHold();
  ok(SUN_U.cs2.x === c2, 'a second sun frame with the camera still moves nothing');
  SUN_STATE[0] = 0;
  // A move of an eighth of the map since the clouds wrote: the source stood down for the frame (the clouds' pass cuts it after the scene).
  SUN_CAM[0] = SUN_IN[0] + (SUN_MAP.n / 8) * SUN_MAP.cell + 1;
  cloudSunHold();
  ok(SUN_U.cs0.w === 0 && SUN_U.cs3.w === 1, "a jump of an eighth of the map stands the source down for the frame, the tile still giving way");
  SUN_STATE[0] = 0;
  // Through the twin: a point's shadow is the same read before the move at its old offset and after it at its new.
  for (let f = 0; f < SUN_MAP.n / SUN_MAP.rows; f++) frameIn({});
  const m = new Float32Array(SUN_MAP.n * SUN_MAP.n * 4);
  for (let i = 0; i < SUN_MAP.n * SUN_MAP.n; i++) {
    m[i * 4] = ((i * 7919) % 97) / 40;
    m[i * 4 + 1] = 0;
    m[i * 4 + 2] = 600;
  }
  SUN_TWIN.map = m;
  const read = (x: number, z: number) => {
    SUN_TWIN_IN[0] = x;
    SUN_TWIN_IN[1] = 0;
    SUN_TWIN_IN[2] = z;
    SUN_TWIN_IN[3] = 40.5;
    cloudSunNum();
    return SUN_TWIN_OUT[0];
  };
  const before = [read(1000.5, -2000.25), read(-3000.75, 500.5)];
  SUN_CAM[0] = SUN_IN[0] + 15.25;
  SUN_CAM[1] = SUN_IN[1];
  SUN_CAM[2] = SUN_IN[2] - 7.75;
  cloudSunHold();
  SUN_STATE[0] = 0;
  const after = [read(1000.5 - 15.25, -2000.25 + 7.75), read(-3000.75 - 15.25, 500.5 + 7.75)];
  ok(near(before[0], after[0], 1e-9) && near(before[1], after[1], 1e-9) && before[0] !== before[1], `the same ground point reads the same shadow from the moved camera (${before[0].toFixed(4)}, ${before[1].toFixed(4)})`);
  SUN_TWIN.map = null;
}

// ---------------------------------------------------------------- the twin over pictures of known depths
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
SUN_U.cs0.set(0, 0, 0, 1);
SUN_U.cs1.set(0, 1, 0, 1);
const twin = (x: number, y: number, z: number): number => {
  SUN_TWIN_IN[0] = x;
  SUN_TWIN_IN[1] = y;
  SUN_TWIN_IN[2] = z;
  SUN_TWIN_IN[3] = y;
  cloudSunNum();
  return SUN_TWIN_OUT[0];
};
ok(near(twin(0, 50, 0), Math.exp(-0.7)), 'A under the floor at the camera: the near R and the far G (0.5 + 0.2), the light followed up to the floor');
ok(near(twin(200 * BAKE_GRIDS.near.cell, 50, 0), Math.exp(-0.5)), "A past the near grid: the far R and G (0.3 + 0.2)");
ok(twin(130 * BAKE_GRIDS.far.cell, 50, 0) === 1, 'A past the far grid: nothing');
const seamAt = (SUN_BAKE_WINDOW - SUN_BAKE_SEAM / 2 - 0.5) * BAKE_GRIDS.near.cell;
ok(near(twin(seamAt, 50, 0), Math.exp(-(0.4 + 0.2))), 'A half way through the near grid\'s seam: its R eased half into the far\'s');
SUN_U.cs1.w = 2;
ok(near(twin(0, 50, 0), Math.exp(-1.4)), 'the strength times the depth');
SUN_U.cs1.w = 1;
SUN_U.cs0.w = 0;
ok(twin(0, 50, 0) === 1 && SUN_TWIN_OUT[2] === 0, 'no source drawn: exactly 1');
// The map: depth 2, cloud from 100 m to 600 m along the line from the span's bottom (1300 m).
const map = new Float32Array(SUN_MAP.n * SUN_MAP.n * 4);
for (let i = 0; i < SUN_MAP.n * SUN_MAP.n; i++) {
  map[i * 4] = 2;
  map[i * 4 + 1] = 100;
  map[i * 4 + 2] = 600;
}
SUN_TWIN.map = map;
SUN_U.cs0.w = 2;
SUN_U.cs2.set(0, 0, 3, 7);
SUN_U.cs3.set(SUN_MAP.cell, 1300, 9000, 1);
SUN_U.cs4.set(0, 0, SUN_MAP.fade, SUN_MAP.reach);
ok(near(twin(0, 40, 0), Math.exp(-2)), 'B on the ground: the whole depth');
ok(near(twin(0, 1300 + 350, 0), Math.exp(-1)), 'B half way between where the cloud starts and ends: half the depth');
ok(twin(0, 1300 + 700, 0) === 1, 'B over where the cloud ends: nothing');
ok(twin((SUN_MAP_WINDOW + 2) * SUN_MAP.cell, 40, 0) === 1, 'B past its window: nothing');
const edge = (SUN_MAP_WINDOW - SUN_MAP.fade / 2 - 0.5) * SUN_MAP.cell;
ok(near(twin(edge, 40, 0), Math.exp(-1)), 'B half way through its fade: half the depth (the bake\'s grids not whole: nothing past the map)');
// Past the map's reach the bake's grids take over where they are whole (the check: from a hill a storm 40 km off drew nothing in the
// map's 16 km, and the client's tile had given way, so the far ground lost its cloud shadow).
SUN_U.cs0.x = 1;
const past = (SUN_MAP_WINDOW + 2) * SUN_MAP.cell;
ok(near(twin(past, 40, 0), Math.exp(-0.5)) && SUN_TWIN_OUT[2] === 2, "B past its window with the bake's grids whole: the bake's there (its far R and G, 0.3 + 0.2), B still the source said");
const dB = (() => {
  SUN_U.cs0.x = 0;
  twin(edge, 40, 0);
  return SUN_TWIN_OUT[1];
})();
const dA = (() => {
  SUN_U.cs0.w = 1;
  twin(edge, 40, 0);
  SUN_U.cs0.w = 2;
  return SUN_TWIN_OUT[1];
})();
SUN_U.cs0.x = 1;
twin(edge, 40, 0);
ok(near(SUN_TWIN_OUT[1], dB + 0.5 * dA, 1e-9) && dA > 0, `B half way through its fade with the grids whole: its own half and half the bake's (${dB.toFixed(3)} + ${(0.5 * dA).toFixed(3)})`);
ok(near(twin(0, 40, 0), Math.exp(-2)), "inside the map's window the bake adds nothing");
SUN_U.cs0.x = 0;

// ---------------------------------------------------------------- the check's numbers
// A truth with a sharp edge, A with the same edge over four cells, B the truth shifted by a cell: the widths and the errors as made.
const n = 64;
const v = new Float32Array(n * n * 4);
for (let j = 0; j < n; j++) {
  for (let i = 0; i < n; i++) {
    const k = (j * n + i) * 4;
    v[k] = i < 32 ? 2 : 0;
    const ramp = i < 30 ? 1 : i > 34 ? 0 : (34 - i) / 4;
    v[k + 1] = 2 * ramp;
    v[k + 2] = i < 33 ? 2 : 0;
  }
}
const st = sunCheckStats(v, n, 62.5, 1) as Record<string, Record<string, number>>;
ok(st.truth.edges === n && st.truth.medianWidthM < 62.5, `the truth's edge in every row, under a cell wide (${st.truth.medianWidthM} m)`);
// (The ramp is the depth's; what gets through falls over less of it, its fifth to four fifths about two cells of the four.)
ok(st.bake.medianWidthM > 1.5 * 62.5 && st.bake.medianWidthM < 4 * 62.5, `A's ramp measured between a fifth and four fifths of its fall (${st.bake.medianWidthM} m)`);
ok(near(st.map.meanAbsDT, (1 - Math.exp(-2)) / n, 1e-3) && st.map.meanDT < 0, `B a cell off: its mean |ΔT| one column's in ${n} (${st.map.meanAbsDT}), darker than the truth`);

cloudSunReset();
tuneShadow({ from: 2, strength: 1 });
console.log(`\ncloudSun: ${checks} checks passed`);
