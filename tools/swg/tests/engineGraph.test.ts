// The two drawings of every engine (`src/core/gpu/gpuEngines.ts`) as the card is handed them: the game's own graphs over the
// game's own buffer, built into WGSL by three's own builder (`wgslBuild.ts`). Held here: that both build, every number of the
// buffer reaches them, neither binds a picture, the nozzle leaves the depth test to the card while the plume, which cannot read the
// scene's depth from inside the scene's own pass, writes the depth it is to be tested at, that the plume is added to the scene and a lit
// nozzle hides the metal it lies on, that both come through the air under either sky, that the ring round a nozzle's middle keeps its
// colour however bright the nozzle is made, and that a bent band's plume begins at its own bent face.
//
// Run: node tools/swg/tests/engineGraph.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { tslLines, tslMakers, tslRun } from './tslRun.ts';
import { fragmentOf, picturesOf } from './wgslBuild.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
// Some of what the graphs reach carries parameter properties: `src/` is loaded through the repository's own TypeScript.
register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
const at = (p: string): string => pathToFileURL(join(ROOT, 'src', p)).href;
const { engineNozzleNode, enginePlumeNode } = await import(at('core/gpu/gpuEngines.ts'));
const { EngineLook, FLOATS } = await import(at('vehicles/engineLook.ts'));
const { ENGINE_LOOK } = await import(at('vehicles/engineTune.ts'));

let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};

const look = new EngineLook(new THREE.Scene());
for (const [mesh, material, what] of [
  [look.nozzles, engineNozzleNode(), 'the nozzle'],
  [look.plumes, enginePlumeNode(), 'the plume'],
] as [THREE.Mesh, Any, string][]) {
  const own = mesh.material as THREE.Material;
  mesh.material = material;
  const wgsl = fragmentOf(mesh);
  ok(/@fragment/.test(wgsl) && !/undefined|NaN/.test(wgsl), `${what} builds (${wgsl.length} characters)`);
  ok(picturesOf(wgsl).length === 0, `${what} binds no picture: its fire is worked out`);
  ok(/frag_depth/.test(wgsl) === (what === 'the plume'), what === 'the plume' ? 'the plume writes the depth it is tested at' : 'the nozzle is tested where it lies');
  ok(own.transparent && !own.depthWrite && own.depthTest, `${what} lies over what is drawn, and nothing after it is held against it`);
  if (what === 'the plume') ok(own.blending === THREE.AdditiveBlending, 'the plume is added to what is behind it');
  else ok(own.blending === THREE.CustomBlending && own.blendSrc === THREE.OneFactor && own.blendDst === THREE.OneMinusSrcAlphaFactor, 'the nozzle takes away as much of what is behind it as it hides');
  const g = mesh.geometry as THREE.InstancedBufferGeometry;
  const names = Object.keys(g.attributes);
  const each = names.filter((n) => (g.attributes[n] as Any).isInterleavedBufferAttribute || (g.attributes[n] as Any).isInstancedBufferAttribute);
  ok(names.length <= 16 && each.reduce((n, a) => n + g.attributes[a].itemSize, 0) === FLOATS, `${what}: ${names.length} attributes of the 16 a pipeline may have, and between them every number of a nozzle's row`);
}

const text = readFileSync(join(ROOT, 'src', 'core', 'gpu', 'gpuEngines.ts'), 'utf8').replace(/\r/g, '');
// Where the eye is from the rows' own place, for whatever camera draws: nothing in the frame's own view, and far from the world's middle still
// right to far less than a hair.
{
  const lines = tslLines(text, ['const c = f.camera.matrixWorld', 'const m = f.object.matrixWorld', 'self.value.set(c[12]']);
  const [camera, object] = [new THREE.Object3D(), new THREE.Object3D()];
  const self = { value: new THREE.Vector3(9, 9, 9) };
  object.position.set(-7950.123456, 411.25, 6100.654321);
  camera.position.copy(object.position);
  for (const o of [camera, object]) o.updateMatrixWorld(true);
  tslRun(lines, { f: { camera, object }, self });
  ok(self.value.length() === 0, "in the frame's own view the eye is where the rows are told from");
  camera.position.x += 0.0001;
  camera.updateMatrixWorld(true);
  tslRun(lines, { f: { camera, object }, self });
  ok(Math.abs(self.value.x - 0.0001) < 1e-9 && self.value.y === 0, `and in another camera's a tenth of a millimetre is still a tenth, 10 km out (${self.value.x})`);
  ok((text.match(/onObjectUpdate\(eyeFromMesh\)/g) ?? []).length === 1, 'both drawings ask it of the camera that draws');
}

// The light is drawn a hair nearer the eye than the metal it lies on: a push that grew without end with the distance showed a far band
// through the plate in front of it.
ok(/\.add\(n\.mul\(min\(r\.far\.mul\([\d.]+\), 0\.0\d\)\)\)/.test(text), 'the light stands off its metal by a hair at every distance');

// Both are seen through the air in front of them, under our sky and under SWG's own, and lifted for an eye used to the dark; and in a room
// only through its door, as every glow is.
ok(/const glowing = withGlow\(lit\);\n  finish\(m, aired\(glowing\.rgb, glowing\.a\), null\);/.test(text) && /finish\(m, vec4\(aired\(withGlow\(lit\)\.rgb, float\(0\)\)\.rgb, 1\), null\);/.test(text), "both come through the air in front of them, and are lifted by the eye's own rule for glows");
ok(/const hazed = hazeOwnNode\(rgb, float\(1\)\.sub\(hides\)\);\n  if \(hazed\) return vec4\(hazed, hides\);/.test(text), "where the nozzle hides what is behind it our sky's air still lies in front, so a far one is no dark spot in the haze");
{
  const lines = tslLines(text, ['const deep = length(positionView).mul(thick);', 'return vec4(rgb, hides).mul(exp(deep.mul(deep).negate()));']).replace('.negate()', '.mul(-1)');
  const k = tslMakers(false);
  const fogged = (far: number, density: number): Any => tslRun(lines, { vec4: k.vec4, rgb: k.vec3(2, 1, 0.5), hides: k.float(1), positionView: null, length: () => k.float(far), thick: k.float(density), exp: (a: Any) => k.float(Math.exp(a.n[0])) });
  const [near, off, none] = [fogged(10, 0.002), fogged(1000, 0.002), fogged(1000, 0)];
  ok(Math.abs(off.n[0] - 2 * Math.exp(-4)) < 1e-12 && near.n[0] > 1.99 && none.n[0] === 2 && Math.abs(off.n[3] - Math.exp(-4)) < 1e-12 && none.n[3] === 1, `under SWG's own sky the fog takes from a far light as from the game's own glows (at a kilometre ${off.n[0].toFixed(3)} of 2 is left)`);
  ok(/const thick = uniform\(0\)[^\n]*f\.scene\.fog\.density/.test(text), "the fog's own density of the picture being drawn");
}
{
  const src = readFileSync(join(ROOT, 'src', 'vehicles', 'engineLook.ts'), 'utf8');
  ok(/if \(GPU\.webgpu\) \{\s*Object\.assign\(material, \{ stencilWrite: true, stencilFunc: THREE\.EqualStencilFunc, stencilFuncMask: 0xff,[^\n]*\n\s*shareRef\(material\);/.test(src), 'and only where their room is seen: they carry the rooms\' stencil from the start');
}

// The light on the nozzle: its own slider brightens the middle and the ring together and leaves the plume alone; the ring's light comes toward
// its most and never past it, or the film would show its colour as white; the middle fills the inner half and is round; and a lit nozzle hides what it lies
// on, a cold one or one turned down to nothing hides nothing.
{
  const k = tslMakers(false);
  const step3 = (a: Any, b: Any, x: Any): Any => { const [p, q, v] = [a, b, x].map((o) => (typeof o === 'number' ? o : o.n[0])); const s = Math.min(1, Math.max(0, (v - p) / (q - p))); return k.float(s * s * (3 - 2 * s)); };
  const blend = (a: Any, b: Any, s: Any): Any => a.add(b.sub(a).mul(s));
  const names = ['const white = smoothstep(', 'const lip = ', 'const heat = burns(light)', 'const asked = ', 'const held = ', 'const middle = heat', 'const flame = mix('];
  const lines = `${tslLines(text, names)}\nreturn { flame, held, middle, white };`;
  const edge = k.vec4(1, 0.05, 0.3, 0);
  const lit = (deep: number, light = 1, more: Record<string, number> = {}, burning = 1): Any =>
    tslRun(lines, { ...k, T: { ...ENGINE_LOOK, ...more }, dial: (read: () => number) => k.float(read()), smoothstep: step3, mix: blend, burns: (x: Any) => k.float(x.n[0] ** ENGINE_LOOK.climbs), deep: k.float(deep), light: k.float(light), burning: k.float(burning), ribs: k.float(1), band: k.float(0), edge, core: k.vec4(1, 0.2, 0.4, 0) });
  const slider = [0.5, 1, 1.5, 3, 6].map((surface) => lit(0.15, 1, { surface }));
  ok(slider.every((s, i) => i === 0 || s.held.n[0] > slider[i - 1].held.n[0]) && slider.every((s) => s.held.n[0] < ENGINE_LOOK.ringMost), `the ring brightens with the slider and never past its most (${slider.map((s) => s.held.n[0].toFixed(2)).join(', ')})`);
  ok(slider.every((s) => Math.abs(s.flame.n[1] / s.flame.n[0] - 0.05) < 1e-9 && Math.abs(s.flame.n[2] / s.flame.n[0] - 0.3) < 1e-9), "and is the family's own colour at every setting, nothing of the middle in it");
  ok(Math.abs(slider[3].middle.n[0] / slider[1].middle.n[0] - 3) < 1e-9, 'while the middle goes all the way with it');
  ok(lit(0.5).white.n[0] < 0.4 && lit(1).white.n[0] === 1 && lit(0.25).white.n[0] === 0, 'the middle takes over at half way in from the edge');
  {
    // How far in the middle has half taken over, where the fire is at its brightest and at its darkest.
    const halfAt = (burning: number): number => {
      let at = 0;
      while (lit(at, 1, {}, burning).white.n[0] < 0.5) at += 0.002;
      return at;
    };
    const [bright, dark] = [halfAt(1 + 2 * ENGINE_LOOK.fire), halfAt(1 - 2 * ENGINE_LOOK.fire)];
    ok(dark > bright && dark - bright < 0.12, `the fire moves the middle's edge by a tenth of the nozzle at the very most, so it is round (${bright.toFixed(3)} to ${dark.toFixed(3)})`);
    ok(Math.abs(lit(1, 1, {}, 1.2).middle.n[0] / lit(1).middle.n[0] - 1.2) < 1e-9, 'and burns in its light as deep as it did');
  }
  const plume = text.slice(text.indexOf('export function enginePlumeNode'));
  ok(!/T\.surface|core\.rgb/.test(plume) && /return vec4\(hue\.rgb\.mul\(some\)/.test(plume), "the plume knows nothing of that slider, and is the family's colour alone");
  const covers = (light: number, more: Record<string, number> = {}): number => (tslRun(`${tslLines(text, ['const covers = '])}\nreturn covers;`, { min: k.min, light: k.float(light), T: { ...ENGINE_LOOK, ...more }, dial: (read: () => number) => k.float(read()) }) as Any).n[0];
  ok(covers(0) === 0 && covers(ENGINE_LOOK.idle) === 1 && covers(0.1) > 0 && covers(0.1) < 1 && /return vec4\(flame\.add\(ember\), covers\)\.mul\(inside\)\.mul\(seen\);/.test(text), 'an engine that runs hides the metal under its light, and one that is out hides none');
  ok(covers(1, { surface: 0 }) === 0 && covers(1, { glow: 0 }) === 0 && covers(1, { surface: 0.1 }) < 1 && covers(1, { surface: 0.3 }) === 1, 'nor one whose light is turned down to nothing: it is no black disc');
  const ember = (light: number): number => (tslRun(`${tslLines(text, ['const alight = ', 'const ember = '])}\nreturn ember;`, { ...k, light: k.float(light), hot: k.float(1), T: { ...ENGINE_LOOK, surface: 0 }, dial: (read: () => number) => k.float(read()), COOLING_COLOUR: [1, 0.2, 0.1] }) as Any).n[0];
  ok(ember(0) === ENGINE_LOOK.bright.ember && ember(1) === 0 && ember(ENGINE_LOOK.idle) === 0, 'nor does its metal glow red while it runs: that is for one that has just gone out');
}
// One cell in four of a long band is the brighter for it, as the Falcon's are; none on a round nozzle, nor where a cell is finer than a pixel.
{
  const k = tslMakers(false);
  const line = `${tslLines(text, ['const cell = step(0.75'])}\nreturn cell;`;
  const cell = (rolled: number, band: number, pixel: number): number =>
    (tslRun(line, { hash: () => k.float(rolled), step: (a: number, x: Any) => k.float(x.n[0] >= a ? 1 : 0), smoothstep: (a: number, b: number, x: Any) => { const s = Math.min(1, Math.max(0, (x.n[0] - a) / (b - a))); return k.float(s * s * (3 - 2 * s)); }, vec3: () => null, floor: () => null, each: null, core: k.vec4(0, 0, 0, 0.3), dial: (read: () => number) => k.float(read()), T: ENGINE_LOOK, band: k.float(band), float: k.float, fwidth: () => k.float(pixel) }) as Any).n[0];
  ok(cell(0.9, 1, 0.01) === ENGINE_LOOK.cells && cell(0.7, 1, 0.01) === 0 && cell(0.9, 0, 0.01) === 0 && cell(0.9, 1, 0.6) === 0, 'one cell in four of a long band burns brighter, none on a round nozzle, none too far off to be told apart');
}
// Round a cone the plume leaves the ring and not the middle, so nothing hangs over the metal; with no cone it is whole.
{
  const k = tslMakers(false);
  const line = tslLines(text, ['w.mulAssign(smoothstep(0, max(spike.z']);
  const left = (cone: number, out: number): number => {
    let got = 0;
    tslRun(line, { w: { mulAssign: (v: Any) => (got = v.n[0]) }, smoothstep: (a: number, b: Any, x: Any) => { const s = Math.min(1, Math.max(0, (x.n[0] - a) / (b.n[0] - a))); return k.float(s * s * (3 - 2 * s)); }, max: k.max, length: () => k.float(out / (ENGINE_LOOK.spill + 1)), off: null, spill: k.float(ENGINE_LOOK.spill), spike: k.vec4(0, 0, cone, 0) });
    return got;
  };
  ok(left(0.6, 0) === 0 && left(0.6, 0.3) < 0.6 && left(0.6, 0.6) === 1 && left(0, 0.01) === 1, "a cone's plume is dark along its middle and whole from the ring out");
}

// A band bent round a hull: a line that comes in at the front of the box, inside the hull, meets no light until it crosses the band's own bent
// face, and it is from there on that it is held against the scene. The graph's own lines, against the first of forty thousand places.
{
  const names = ['const bent = size.w.div(size.x.mul(size.x));', 'const into = from.add(d.mul(box));', 'const lacks = ', 'const climb = ', 'const bends = ', 'const crosses = ', 'const enter = select(lacks'];
  const lines = `${tslLines(text, names)}\nreturn enter;`;
  const k = tslMakers(false);
  let seed = 5;
  const roll = (from: number, to: number): number => ((seed = (seed * 16807) % 2147483647), from + (seed / 2147483647) * (to - from));
  let [worst, late, same] = [0, 0, 0];
  for (let i = 0; i < 300; i++) {
    const [a, bow, box] = [roll(1, 12), i % 5 === 0 ? 0 : roll(0.05, 4), roll(0, 0.3)];
    const from = [roll(-14, 14), 0, roll(-20, 6)];
    const d = [roll(-14, 14) - from[0], 0, roll(-bow, 8) - from[2]];
    const got = tslRun(lines, { ...k, sqrt: (v: Any) => k.float(Math.sqrt(v.n[0])), from: k.vec3(...from), d: k.vec3(...d), size: k.vec4(a, 1, 8, bow), box: k.float(box) }) as Any;
    const light = (t: number): boolean => from[2] + d[2] * t + bow * ((from[0] + d[0] * t) / a) ** 2 >= -1e-9;
    let first = box;
    if (!light(box)) {
      late++;
      while (first < 1 && !light(first)) first += 1 / 40000;
      first = Math.min(first, 1);
    } else if (got.n[0] === box) same++;
    worst = Math.max(worst, Math.abs(got.n[0] - first));
  }
  ok(worst < 1 / 20000 && late > 80 && late + same === 300, `a bent band's light is looked for from its own face on (${late} of 300 lines came in ahead of it, the farthest out by ${worst.toFixed(6)} of the line)`);
}

console.log(`\nengineGraph: ${checks} checks passed`);
