// The two drawings of every engine (`src/core/gpu/gpuEngines.ts`) as the card is handed them: the game's own graphs over the
// game's own buffer, built into WGSL by three's own builder (`wgslBuild.ts`). Held here: that both build, every number of the
// buffer reaches them, neither binds a picture, the nozzle leaves the depth test to the card while the plume, which cannot read the
// scene's depth from inside the scene's own pass, writes the depth it is to be tested at, that both lie over the scene and hide nothing,
// come through the air under either sky, and that a bent band's plume begins at its own bent face.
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
  ok(own.transparent && !own.depthWrite && own.depthTest && own.blending === THREE.AdditiveBlending, `${what} lies over what is drawn and hides nothing itself`);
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
ok((text.match(/finish\(m, vec4\(aired\(withGlow\(lit\)\.rgb\), 1\), null\);/g) ?? []).length === 2, "both come through the air in front of them, and are lifted by the eye's own rule for glows");
{
  const lines = tslLines(text, ['const deep = length(positionView).mul(thick);', 'return rgb.mul(exp(deep.mul(deep).negate()));']).replace('.negate()', '.mul(-1)');
  const k = tslMakers(false);
  const fogged = (far: number, density: number): Any => tslRun(lines, { rgb: k.vec3(2, 1, 0.5), positionView: null, length: () => k.float(far), thick: k.float(density), exp: (a: Any) => k.float(Math.exp(a.n[0])) });
  const [near, off, none] = [fogged(10, 0.002), fogged(1000, 0.002), fogged(1000, 0)];
  ok(Math.abs(off.n[0] - 2 * Math.exp(-4)) < 1e-12 && near.n[0] > 1.99 && none.n[0] === 2, `under SWG's own sky the fog takes from a far light as from the game's own glows (at a kilometre ${off.n[0].toFixed(3)} of 2 is left)`);
  ok(/const thick = uniform\(0\)[^\n]*f\.scene\.fog\.density/.test(text), "the fog's own density of the picture being drawn");
}
{
  const src = readFileSync(join(ROOT, 'src', 'vehicles', 'engineLook.ts'), 'utf8');
  ok(/if \(GPU\.webgpu\) \{\s*Object\.assign\(material, \{ stencilWrite: true, stencilFunc: THREE\.EqualStencilFunc, stencilFuncMask: 0xff,[^\n]*\n\s*shareRef\(material\);/.test(src), 'and only where their room is seen: they carry the rooms\' stencil from the start');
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
