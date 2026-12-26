// The three drawings of every engine (`src/core/gpu/gpuEngines.ts`) as the card is handed them: the game's own graphs over the
// game's own buffer, built into WGSL by three's own builder (`wgslBuild.ts`). Held here: that all build, every number of the
// buffer reaches them, none binds a picture, the nozzle leaves the depth test to the card while the plume, which cannot read the
// scene's depth from inside the scene's own pass, writes the depth it is to be tested at, that plume and flare are added to the scene and a lit
// nozzle hides the metal it lies on, that all come through the air under either sky, that a nozzle is a hole with a fire at its bottom: a
// line of sight through its mouth ends where a body of that shape has it end, its wall is lit as rays sent out over it say, and its own
// lip hides the fire from the side; that the wall keeps its colour however bright the nozzle is made; that a bell a few pixels wide, round or a
// long band, gives the light those pixels average to; that a ring round a cone lies on its metal; that the flare goes when the fire is hidden, and
// its shape has all of its light in it; and that a bent band's plume begins at its own bent face.
//
// Run: node tools/swg/tests/engineGraph.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register, stripTypeScriptTypes } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { TslV, tslLines, tslMakers, tslRun } from './tslRun.ts';
import { fragmentOf, picturesOf } from './wgslBuild.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
// Some of what the graphs reach carries parameter properties: `src/` is loaded through the repository's own TypeScript.
register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
const at = (p: string): string => pathToFileURL(join(ROOT, 'src', p)).href;
const { engineFlareNode, engineNozzleNode, enginePlumeNode } = await import(at('core/gpu/gpuEngines.ts'));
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
  [look.flares, engineFlareNode(), 'the flare'],
] as [THREE.Mesh, Any, string][]) {
  const own = mesh.material as THREE.Material;
  mesh.material = material;
  const wgsl = fragmentOf(mesh);
  ok(/@fragment/.test(wgsl) && !/undefined|NaN/.test(wgsl), `${what} builds (${wgsl.length} characters)`);
  ok(picturesOf(wgsl).length === 0, `${what} binds no picture: it is worked out`);
  ok(/frag_depth/.test(wgsl) === (what === 'the plume'), what === 'the plume' ? 'the plume writes the depth it is tested at' : `${what} is tested where it lies`);
  ok(own.transparent && !own.depthWrite && own.depthTest, `${what} lies over what is drawn, and nothing after it is held against it`);
  if (what !== 'the nozzle') ok(own.blending === THREE.AdditiveBlending, `${what} is added to what is behind it`);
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
  ok((text.match(/onObjectUpdate\(eyeFromMesh\)/g) ?? []).length === 1, 'every drawing asks it of the camera that draws');
}

// The light is drawn a hair nearer the eye than the metal it lies on: a push that grew without end with the distance showed a far band
// through the plate in front of it.
ok(/\.add\(n\.mul\(min\(r\.far\.mul\([\d.]+\), 0\.0\d\)\)\)/.test(text), 'the light stands off its metal by a hair at every distance');

// All three are seen through the air in front of them, under our sky and under SWG's own, and lifted for an eye used to the dark; and in a room
// only through its door, as every glow is.
ok(/const glowing = withGlow\(lit\);\n  finish\(m, aired\(glowing\.rgb, glowing\.a\), null\);/.test(text) && (text.match(/finish\(m, vec4\(aired\(withGlow\(lit\)\.rgb, float\(0\)\)\.rgb, 1\), null\);/g) ?? []).length === 2, "all come through the air in front of them, and are lifted by the eye's own rule for glows");
ok(/const hazed = hazeOwnNode\(rgb, float\(1\)\.sub\(hides\)\);\n  if \(hazed\) return vec4\(hazed, hides\);/.test(text), "where the nozzle hides what is behind it our sky's air still lies in front, so a far one is no dark spot in the haze");
{
  const lines = tslLines(text, ['const deep = length(positionView).mul(thick);', 'return vec4(rgb, hides).mul(exp(deep.mul(deep).negate()));']);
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

// The words of TSL the nozzle's own functions and lines are run with, over numbers.
const run = tslMakers(false);
const num = (a: Any): Any => (typeof a === 'number' ? new TslV([a], false) : a);
const of1 = (f: (v: number) => number) => (a: Any): Any => new TslV(num(a).n.map(f), false);
const smooth = (a: Any, b: Any, x: Any): Any => { const s = num(x).sub(a).div(num(b).sub(a)).max(0).min(1); return s.mul(s).mul(s.mul(-2).add(3)); };
const WORDS = {
  ...run, T: ENGINE_LOOK, max: (a: Any, b: Any) => num(a).max(b), min: (a: Any, b: Any) => num(a).min(b), smoothstep: smooth, mix: (a: Any, b: Any, t: Any) => num(a).add(num(b).sub(a).mul(t)),
  clamp: (a: Any, b: Any, c: Any) => num(a).max(b).min(c), length: (a: Any) => new TslV([Math.sqrt(a.n.reduce((s: number, v: number) => s + v * v, 0))], false),
  dot: (a: Any, b: Any) => a.dot(b), acos: of1(Math.acos), atan: (a: Any, b: Any) => new TslV([Math.atan2(a.n[0], b.n[0])], false),
  sqrt: of1(Math.sqrt), fract: of1((v) => v - Math.floor(v)), exp: of1(Math.exp), dial: (read: () => number) => run.float(read()),
};
const V = (...n: number[]): Any => new TslV(n, false);
{
  const own = stripTypeScriptTypes(text.slice(text.indexOf("/** How far inside the nozzle's outline"), text.indexOf('export function engineNozzleNode')));
  Object.assign(WORDS, new Function(...Object.keys(WORDS), `${own}\nreturn { insideOf, bellMeets, wallLight, fireOf, ringRoundCone, wheel, WHEEL };`)(...Object.values(WORDS)));
}
const { insideOf, bellMeets, wallLight, wheel, WHEEL } = WORDS as Any;
/** A bell in half heights of its mouth: so deep, its plate so wide, its mouth so long and its ends so round. */
interface Bell { deep: number; plate: number; long?: number; ends?: number }
const meets = (x: number, y: number, gx: number, gy: number, { deep, plate, long = 1, ends = 1 }: Bell): { far: number; room: number } => {
  const m = bellMeets(V(x, y), V(gx, gy), V(deep), V((1 - plate) / deep), V(long - ends, 1 - ends), V(ends));
  return { far: m.far.n[0], room: m.room.n[0] };
};
/** The row of such a nozzle, one metre from its middle to its lip, seen from far off `gx` and `gy` aside for each step in. */
const rowFrom = (gx: number, gy: number, { deep, plate, long = 1, ends = 1 }: Bell): Any => ({ bell: V(deep, plate, 0, 0), a: V(long), b: V(1), side: V(long, 0, 0, 0), up: V(0, 1, 0, ends), dir: V(0, 0, 1), e: V(-1000 * gx, -1000 * gy, 1000), far: V(1000 * Math.sqrt(1 + gx * gx + gy * gy)) });
const lightOn = (up: number, { deep, plate }: Bell, band = 0): number => wallLight(V(up), V(plate), V((1 - plate) / deep), V(deep), V(band)).n[0];
const roller = (seed: number) => (from = 0, to = 1): number => ((seed = (seed * 48271) % 2147483647), from + (seed / 2147483647) * (to - from));

// Where a line of sight ends in the bell: against the first place, of a walk so fine it cannot miss, where it is outside the outline drawn in as
// far as the bell is there; round mouths, square-ended bands and long round-ended ones, from straight behind to nearly beside.
{
  const inside = (x: number, y: number, long: number, ends: number): number => { const [kx, ky] = [Math.abs(x) - (long - ends), Math.abs(y) - (1 - ends)]; return ends - Math.sqrt(Math.max(kx, 0) ** 2 + Math.max(ky, 0) ** 2) - Math.min(Math.max(kx, ky), 0); };
  const roll = roller(77);
  let [worst, sum, walls, plates, wrong, all] = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 1500; i++) {
    const bell = { deep: roll(0.05, 3), plate: roll(0.4, 1), long: i % 3 ? 1 : roll(1.5, 10), ends: i % 3 === 0 && i % 2 ? roll(0, 1) : 1 };
    const [x, y] = [roll(-bell.long, bell.long), roll(-1, 1)];
    if (inside(x, y, bell.long, bell.ends) < 0.002) continue;
    const [lean, turn] = [Math.tan(roll(0, 1.35)), roll(0, 6.2832)];
    const [gx, gy] = [lean * Math.cos(turn), lean * Math.sin(turn)];
    const taper = (1 - bell.plate) / bell.deep;
    const out = (z: number): boolean => inside(x + gx * z, y + gy * z, bell.long, bell.ends) < taper * z;
    let z = 0;
    const step = bell.deep / 4000;
    while (z < bell.deep && !out(z + step)) z += step;
    const got = meets(x, y, gx, gy, bell);
    const plate = z >= bell.deep - step / 2;
    if (plate !== got.room > 0 && Math.abs(got.room) > 0.003) wrong++;
    if (plate) plates++;
    else walls++;
    const off = Math.abs(got.far - Math.min(z, bell.deep));
    sum += off;
    all++;
    worst = Math.max(worst, off);
  }
  ok(wrong === 0 && walls > 400 && plates > 200 && sum / all < 0.0012 && worst < 0.08, `a line of sight ends on the plate or on the wall where a walk along it does (${walls} on a wall, ${plates} on a plate; off by ${(sum / all).toFixed(5)} of a half height on the whole, ${worst.toFixed(3)} at the worst, where it grazes a lip)`);
  // And it is the line from the eye: where that goes through the plate's own plane, for nozzles turned every way.
  const lines = `${tslLines(text, ['const sight = mouth', 'const into = varying(vec3(', 'const slope = into.xy'])}\nreturn slope;`;
  let apart = 0;
  for (let i = 0; i < 200; i++) {
    const turned = new THREE.Quaternion().setFromEuler(new THREE.Euler(roll(-3, 3), roll(-3, 3), roll(-3, 3)));
    const [across, up, back] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => new THREE.Vector3(...v).applyQuaternion(turned));
    const [a, b, deep] = [roll(0.2, 9), roll(0.2, 3), roll(0.1, 2)];
    const [x, y] = [roll(-1, 1), roll(-1, 1)];
    const eye = new THREE.Vector3().addScaledVector(across, roll(-20, 20)).addScaledVector(up, roll(-20, 20)).addScaledVector(back, roll(4, 40));
    const mouth = new THREE.Vector3().addScaledVector(across, x * a).addScaledVector(up, y * b);
    const four = (v: THREE.Vector3, k: number): Any => V(v.x * k, v.y * k, v.z * k, 0);
    const slope = tslRun(lines, { ...WORDS, varying: (v: Any) => v, mouth: V(mouth.x, mouth.y, mouth.z), r: { e: V(eye.x, eye.y, eye.z), side: four(across, a), up: four(up, b), a: V(a), b: V(b), dir: V(back.x, back.y, back.z) } }) as Any;
    const ray = mouth.clone().sub(eye);
    const met = eye.clone().addScaledVector(ray, (-deep * b - eye.dot(back)) / ray.dot(back));
    apart = Math.max(apart, Math.abs(met.dot(across) / b - (x * a) / b - slope.n[0] * deep), Math.abs(met.dot(up) / b - y - slope.n[1] * deep));
  }
  ok(apart < 1e-9, 'that line is the one from the eye through this place of the mouth, however the nozzle and the eye stand');
  const deg = (d: number): number => Math.tan((d * Math.PI) / 180);
  const corvette = { deep: 2 * ENGINE_LOOK.families.corvette.bell, plate: ENGINE_LOOK.families.corvette.plate };
  const shown = (d: number): number => { let n = 0; for (let i = 0; i < 900; i++) { const [x, y] = [((i % 30) + 0.5) / 15 - 1, (Math.floor(i / 30) + 0.5) / 15 - 1]; if (x * x + y * y < 1 && meets(x, y, deg(d), 0, corvette).room > 0) n++; } return n / 707; };
  ok(Math.abs(shown(0) - corvette.plate ** 2) < 0.02 && shown(20) < shown(0) && shown(20) > 0.15 && shown(45) === 0, `the bell's own lip hides the fire from the side: ${[0, 20, 30, 45].map((d) => `${(shown(d) * 100).toFixed(0)}%`).join(', ')} of the corvette's mouth shows it from 0, 20, 30 and 45 degrees`);
}

// The light on the wall: the share of what a place on it looks out on that the plate fills, counted with rays; brightest at the plate and dark
// toward the lip, and the same rule for a long band.
{
  const roll = roller(4242);
  const counted = (up: number, { deep, plate }: Bell, band: boolean): number => {
    const taper = (1 - plate) / deep;
    const out = plate + taper * up;
    const k = Math.sqrt(1 + taper * taper);
    let hit = 0;
    const rays = 60000;
    for (let i = 0; i < rays; i++) {
      // A way out of the wall, as often as light leaves it that way: its own ways are up the wall (-z is the mouth), round it, and off it.
      const [u, t] = [roll(), roll(0, 6.2832)];
      const [a, b, c] = [Math.sqrt(u) * Math.cos(t), Math.sqrt(u) * Math.sin(t), Math.sqrt(1 - u)];
      const dx = -c / k + (a * -taper) / k;
      const dz = -(c * taper) / k + a / k;
      if (dz <= 0) continue;
      const far = up / dz;
      const [x, y] = [out + dx * far, b * far];
      if (band ? Math.abs(x) < plate : x * x + y * y < plate * plate) hit++;
    }
    return hit / rays;
  };
  let worst = 0;
  for (const bell of [{ deep: 2.2, plate: 0.75 }, { deep: 0.84, plate: 0.6 }, { deep: 0.4, plate: 0.8 }])
    for (const band of [false, true]) {
      const taper = (1 - bell.plate) / bell.deep;
      const foot = 0.5 * (1 - taper / Math.sqrt(1 + taper * taper));
      const between = Math.min(bell.deep / 3, 1);
      for (const at of [0.1, 0.35, 0.7, 1]) {
        const once = counted(bell.deep * at, bell, band) / foot;
        const want = once * (1 + between * (1 - once));
        const got = lightOn(bell.deep * at, bell, band ? 1 : 0);
        worst = Math.max(worst, Math.abs(got - want));
      }
    }
  ok(worst < 0.02, `the wall is lit as sixty thousand rays from each of 24 places say it is, to ${worst.toFixed(3)} of its light at the plate`);
  const up = [0, 0.2, 0.5, 1, 1.6, 2.2].map((v) => lightOn(v, { deep: 2.2, plate: 0.75 }));
  ok(Math.abs(up[0] - 1) < 1e-9 && up.every((v, i) => i === 0 || v < up[i - 1]) && up[5] < 0.12, `it meets the plate as bright as the plate's own edge and falls all the way to the lip (${up.map((v) => v.toFixed(2)).join(', ')})`);
}

// The light the two give. The lines of the graph from the bell to the colour, for one place of the mouth.
{
  const names = ['const fires = fireOf(r);', 'const given = varying(', 'const soft = pix.mul(', 'const thick = smoothstep(', 'const { petals, lights: spots } = ', 'const close = select(room', 'const spread = mix(given', 'const hole = mix(close', 'const wall = wallLight(', 'const ring = ringRoundCone(', 'const white = select(cone', 'const lights = select(cone', 'const torn = float(1)', 'const heat = burns(light)', 'const asked = ', 'const held = ', 'const middle = heat', 'const flame = mix('];
  const lines = `${tslLines(text, names)}\nreturn { flame, held, middle, white, lights, torn };`;
  const edge = run.vec4(1, 0.05, 0.3, 0);
  type Ask = { gy?: number; light?: number; more?: Record<string, number>; burning?: number; pix?: number; face?: number; streak?: number; cone?: number };
  /** One place, `x` and `y` of the mouth, seen `gx` (and `gy`) aside for each step in. */
  const lit = (x: number, y: number, gx: number, bell: Bell, { gy = 0, light = 1, more = {}, burning = 1, pix = 0.01, face = 0, streak = 0.5, cone = 0 }: Ask = {}): Any => {
    const { deep, plate, long = 1, ends = 1 } = bell;
    const taper = (1 - plate) / deep;
    const m = bellMeets(V(x, y), V(gx, gy), V(deep), V(taper), V(long - ends, 1 - ends), V(ends));
    return tslRun(lines, {
      ...WORDS, T: { ...ENGINE_LOOK, ...more }, burns: (v: Any) => run.float(v.n[0] ** ENGINE_LOOK.climbs), varying: (v: Any) => v, r: rowFrom(gx, gy, bell), within: insideOf(V(x, y), V(long - ends, 1 - ends), V(ends)),
      room: m.room, far: m.far, on: V(x, y).add(V(gx, gy).mul(m.far)), deep: V(deep), plate: V(plate), taper: V(taper), ends: V(ends), wide: V(long), cone: V(cone), pix: V(pix), light: V(light), burning: V(burning), streak: V(streak),
      streaked: V(1 - Math.abs(face - 1)), wheeled: V(Math.max(face - 1, 0)), ribs: V(1), band: V(long > 1 ? 1 : 0), edge, core: run.vec4(1, 0.2, 0.4, 0),
    });
  };
  const corvette = { deep: 2 * ENGINE_LOOK.families.corvette.bell, plate: ENGINE_LOOK.families.corvette.plate };
  const slider = [0.5, 1, 1.5, 3, 6].map((surface) => lit(0.9, 0, 0, corvette, { more: { surface } }));
  ok(slider.every((s, i) => i === 0 || s.held.n[0] > slider[i - 1].held.n[0]) && slider.every((s) => s.held.n[0] < ENGINE_LOOK.ringMost && s.flame.n[0] < s.held.n[0]), `the wall brightens with the slider and never past its most (${slider.map((s) => s.held.n[0].toFixed(2)).join(', ')} at the plate)`);
  ok(slider.every((s) => Math.abs(s.flame.n[1] / s.flame.n[0] - 0.05) < 1e-9 && Math.abs(s.flame.n[2] / s.flame.n[0] - 0.3) < 1e-9), "and is the family's own colour at every setting, nothing of the fire's white in it");
  ok(Math.abs(slider[3].middle.n[0] / slider[1].middle.n[0] - 3) < 1e-9, 'while the fire goes all the way with it');
  const [centre, brink, foot] = [0, corvette.plate * 0.999, corvette.plate * 1.001].map((x) => lit(x, 0, 0, corvette, { pix: 0.0001 }));
  ok(centre.white.n[0] === 1 && Math.abs(brink.flame.n[0] - foot.flame.n[0]) < 0.02, `the fire is white in its middle, and where plate and wall meet there is no seam (${brink.flame.n[0].toFixed(3)} and ${foot.flame.n[0].toFixed(3)})`);
  ok(Math.abs(lit(0, 0, 0, corvette, { burning: 1.2 }).middle.n[0] / centre.middle.n[0] - 1.2) < 1e-9, 'its slow turning is as deep as it was');
  {
    // Round a cone half as wide as the mouth the fire is a ring, flat across the mouth: its own colour and dim against the metal on both sides, white
    // half way between them, and it is never spread out far off.
    const flat = { deep: 0.05, plate: 1 };
    const [bell, middle, metal] = [0.98, 0.75, 0.52].map((x) => lit(x, 0, 0, flat, { cone: 0.5 }));
    ok(bell.white.n[0] === 0 && metal.white.n[0] === 0 && bell.lights.n[0] < 0.45 && metal.lights.n[0] < 0.45 && middle.white.n[0] > 0.99 && middle.lights.n[0] === 1, `round a cone the fire is a ring, white in its middle and dim in its own colour against the metal (${[bell, middle, metal].map((v) => v.lights.n[0].toFixed(2)).join(', ')})`);
    ok(lit(0.98, 0, 0, flat, { cone: 0.5, pix: 0.6 }).white.n[0] < 0.4 && Math.abs(lit(0.98, 0, 0, corvette, { pix: 0.6 }).white.n[0] - lit(0.1, 0, 0, corvette, { pix: 0.6 }).white.n[0]) < 1e-12, 'and far off it stays one, where a bell with no cone is spread evenly');
    let moved = 0;
    for (const x of [0.52, 0.6, 0.75, 0.9, 0.98]) for (const [gx, whole] of [[1.4, 0.35], [0, 0.05], [0, 1]]) for (const k of ['white', 'lights']) moved = Math.max(moved, Math.abs(lit(x, 0, gx, flat, { cone: 0.5, more: { whole } })[k].n[0] - lit(x, 0, 0, flat, { cone: 0.5 })[k].n[0]));
    ok(moved === 0, 'it lies on its metal from every side, and the slider for the white of a bell leaves it alone');
  }
  {
    // The streaks of a torn fire: brighter here and darker there on the plate, and none on a plate with nothing on it, under a wheel, or too far off to be told.
    const [dark, bright, bare, wheeled, far] = [[1, 0, 0.01], [1, 1, 0.01], [0, 1, 0.01], [2, 1, 0.01], [1, 1, 0.3]].map(([face, streak, pix]) => lit(0, 0, 0, corvette, { face, streak, pix }));
    ok(dark.torn.n[0] < 0.6 && bright.torn.n[0] > 1.4 && Math.abs(bright.middle.n[0] / dark.middle.n[0] - bright.torn.n[0] / dark.torn.n[0]) < 1e-9 && [bare, wheeled, far].every((s) => s.torn.n[0] === 1), `a torn fire burns in streaks, from ${dark.torn.n[0].toFixed(2)} to ${bright.torn.n[0].toFixed(2)} of its light, and only where its family says and they can be seen`);
  }
  {
    // A bell a few pixels wide, moved about under them by parts of a pixel: all its light, against what a hundred times as many places say.
    const all = (radius: number, sx: number, sy: number, gx: number, bell: Bell, face: number, fine = 1): number => {
      let sum = 0;
      const n = Math.ceil(radius + 2) * fine;
      const pix = 1 / (radius * fine);
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
        const [x, y] = [(i + 0.5) * pix + sx / radius, (j + 0.5) * pix + sy / radius];
        const within = 1 - Math.sqrt(x * x + y * y);
        if (within <= 0) continue;
        // (Told at the pixel's own size, however fine it is added up.)
        sum += (lit(x, y, gx, bell, { pix: 1 / radius, face }).flame.n[0] * smooth(0, 1 / radius, V(within)).n[0]) / (fine * fine);
      }
      return sum;
    };
    const roll = roller(9);
    let worst = 0;
    const steady: string[] = [];
    for (const [name, face] of [['corvette', 0], ['xwing', 2]] as const) for (const radius of [1.6, 2.5, 4]) for (const deg of [0, 25]) {
      const f = ENGINE_LOOK.families[name];
      const bell = { deep: 2 * f.bell, plate: f.plate };
      const g = Math.tan((deg * Math.PI) / 180);
      const true1 = all(radius, 0, 0, g, bell, face, 5);
      let off = 0;
      for (let k = 0; k < 10; k++) off = Math.max(off, Math.abs(all(radius, roll(0, 1), roll(0, 1), g, bell, face) / true1 - 1));
      worst = Math.max(worst, off);
      if (deg === 0) steady.push(`${(off * 100).toFixed(0)}%`);
    }
    ok(worst < 0.2, `a bell three to eight pixels wide gives the light those pixels average to wherever it stands under them (off by ${steady.join(', ')} straight on; ${(worst * 100).toFixed(0)}% at the worst)`);
    // And that is the light it has close up: as much white over the whole mouth, from straight behind to where the lip hides the fire, for round nozzles
    // and for long bands (the YT-1300's, square at its ends, and two shorter ones, one of them round), seen from along them and from across.
    let apart = 0;
    const kept: string[] = [];
    for (const [name, long, ends] of [['corvette', 1, 1], ['xwing', 1, 1], ['republic', 1, 1], ['destroyer', 1, 1], ['ywing', 1, 1], ['falcon', 10.65, 0.0066], ['amber', 3, 0], ['amber', 3, 1]] as const) for (const deg of [0, 10, 20, 30, 40, 50]) for (const across of [0, 1]) {
      const f = ENGINE_LOOK.families[name];
      const bell = { deep: 2 * f.bell, plate: f.plate, long, ends };
      const face = long > 1 ? 0 : f.face;
      const g = Math.tan((deg * Math.PI) / 180);
      const way = { gy: across * g, face };
      let [sum, n] = [0, 0];
      const [rows, cuts] = [24, Math.min(Math.round(24 * long), 100)];
      for (let i = 0; i < rows * cuts; i++) {
        const [x, y] = [(((i % cuts) + 0.5) / cuts - 0.5) * 2 * long, ((Math.floor(i / cuts) + 0.5) / rows) * 2 - 1];
        if (insideOf(V(x, y), V(long - ends, 1 - ends), V(ends)).n[0] <= 0) continue;
        sum += lit(x, y, (1 - across) * g, bell, { ...way, pix: 0.001 }).white.n[0];
        n++;
      }
      const far = lit(0.1, 0.1, (1 - across) * g, bell, { ...way, pix: 0.6 }).white.n[0];
      apart = Math.max(apart, Math.abs(far - sum / n));
      if (name === 'falcon' && deg === 0 && !across) kept.push(`${far.toFixed(2)} for ${(sum / n).toFixed(2)}`);
    }
    ok(apart < 0.03, `and as much white as it has close up, from any side, a long band too (off by ${apart.toFixed(3)} of a white mouth at the most; the YT-1300's band ${kept.join()})`);
  }
  {
    // The wheel's petals and lights cover as much as the numbers say that stand for them where a pixel is wider than a petal.
    const roll = roller(31);
    let [petals, lights] = [0, 0];
    const n = 40000;
    for (let i = 0; i < n; i++) {
      const [rho, turn] = [Math.sqrt(roll()), roll(0, 6.2832)];
      petals += wheel(V(rho * Math.cos(turn), rho * Math.sin(turn)), V(1), V(0), V(0.001)).petals.n[0] / n;
      lights += wheel(V(1.2 * Math.cos(turn), 1.2 * Math.sin(turn)), V(1), V(roll()), V(0.001)).lights.n[0] / n;
    }
    const gone = wheel(V(0.5, 0.1), V(1), V(0.5), V(0.3));
    ok(Math.abs(petals - WHEEL.plate) < 0.015 && Math.abs(lights - WHEEL.wall) < 0.015 && gone.petals.n[0] === WHEEL.plate && gone.lights.n[0] === WHEEL.wall, `a wheel too far off to be told apart leaves the light it had (${petals.toFixed(3)} of the plate, ${lights.toFixed(3)} of the wall)`);
    // Round a narrow fire the lights are as wide as the wall they stand on, and stay told apart when the petals no longer are.
    const [on, between] = [0, Math.PI / 14].map((turn) => wheel(V(0.55 * Math.cos(turn), 0.55 * Math.sin(turn)), V(0.1), V(0.42), V(0.03)));
    const lamp = [on.lights.n[0], between.lights.n[0]].sort((a, b) => a - b);
    ok(on.petals.n[0] === WHEEL.plate && lamp[0] === 0 && lamp[1] > 0.95, `and a narrow fire's lights stay lights while its petals run into one (${lamp.map((v) => v.toFixed(2)).join(' between them, ')} on one)`);
    ok(lit(0.3, 0, 0, corvette, { face: 0 }).white.n[0] === 1 && lit(0, 0, 0, corvette, { face: 2 }).white.n[0] === 1, 'and on a plate with nothing on it there is none');
  }
  const plume = text.slice(text.indexOf('export function enginePlumeNode'));
  ok(!/T\.surface|core\.rgb/.test(plume) && /return vec4\(hue\.rgb\.mul\(some\)/.test(plume), "the plume knows nothing of that slider, and is the family's colour alone");
  const covers = (light: number, more: Record<string, number> = {}): number => (tslRun(`${tslLines(text, ['const covers = '])}\nreturn covers;`, { min: run.min, light: V(light), T: { ...ENGINE_LOOK, ...more }, dial: WORDS.dial }) as Any).n[0];
  ok(covers(0) === 0 && covers(ENGINE_LOOK.idle) === 1 && covers(0.1) > 0 && covers(0.1) < 1 && /return vec4\(flame\.add\(ember\), covers\)\.mul\(inside\)\.mul\(seen\);/.test(text), 'an engine that runs hides the metal under its light, and one that is out hides none');
  ok(covers(1, { surface: 0 }) === 0 && covers(1, { glow: 0 }) === 0 && covers(1, { surface: 0.1 }) < 1 && covers(1, { surface: 0.3 }) === 1, 'nor one whose light is turned down to nothing: it is no black disc');
  const ember = (light: number, lights = 1): number => (tslRun(`${tslLines(text, ['const alight = ', 'const ember = '])}\nreturn ember;`, { ...WORDS, light: V(light), hot: V(1), lights: V(lights), T: { ...ENGINE_LOOK, surface: 0 }, COOLING_COLOUR: [1, 0.2, 0.1] }) as Any).n[0];
  ok(ember(0) === ENGINE_LOOK.bright.ember && ember(1) === 0 && ember(ENGINE_LOOK.idle) === 0, 'nor does its metal glow red while it runs: that is for one that has just gone out');
  ok(ember(0, 0.1) === ENGINE_LOOK.bright.ember * 0.1, 'and that red is deep in the bell too: the plate glows, and lights the wall');
}

// The flare: as strong as the part of the fire the lip leaves to be seen, whole straight behind, gone before the fire is, and none for a small far light.
{
  const lines = `${tslLines(text, ['const { left, aside } = fireOf(r);', 'const shows = ', 'const high = r.b.div', 'const near = high', 'const fire = select(r.spike', 'const strong = burns('])}\nreturn strong;`;
  const flare = (deg: number, name: string, { light = 1, high = 60, cone = 0, more = {} }: { light?: number; high?: number; cone?: number; more?: Record<string, number> } = {}): number => {
    const f = ENGINE_LOOK.families[name];
    const r = { ...rowFrom(Math.tan((deg * Math.PI) / 180), 0, { deep: Math.max(0.05, 2 * f.bell), plate: f.plate }), spike: V(cone, 0, 0, 0), pixel: V(1 / high), at: V(0, 0, 0, light), more: V(0, 0, 1, 0) };
    return (tslRun(lines, { ...WORDS, T: { ...ENGINE_LOOK, ...more }, facing: V(Math.cos((deg * Math.PI) / 180)), plate: V(f.plate), r, burns: (v: Any) => run.float(v.n[0] ** ENGINE_LOOK.climbs) }) as Any).n[0];
  };
  const seen = [0, 10, 20, 30, 45, 80].map((d) => flare(d, 'corvette'));
  ok(seen[0] > 0.85 && seen.every((v, i) => i === 0 || v <= seen[i - 1]) && seen[4] === 0 && seen[2] < 0.5 * seen[0], `the corvette's flare goes with its fire as one leaves its line (${seen.map((v) => v.toFixed(2)).join(', ')} from 0, 10, 20, 30, 45 and 80 degrees)`);
  ok(flare(30, 'xwing') > flare(30, 'corvette') && flare(0, 'corvette', { light: 0.35 }) < 0.25 * seen[0] && flare(0, 'corvette', { high: 1 }) < 0.2 && flare(0, 'corvette', { more: { flare: 0 } }) === 0 && Math.abs(flare(0, 'corvette', { more: { flare: 2 } }) / seen[0] - 2) < 1e-9, "a shallower nozzle's lasts longer, an idling engine's and a far one's are faint, and its slider takes it to nothing and to twice");
  ok(flare(0, 'republic') > 0.5 && flare(0, 'republic', { cone: 0.3 }) === 0, 'and round a cone there is none: its middle is bare metal');
}
// Its shape leaves out the empty corners over and under its streak, and nothing else: wherever there is light to be seen there is a triangle, and nowhere two.
{
  const shape = look.flares.geometry as THREE.BufferGeometry;
  const [p, corners3] = [shape.getAttribute('position'), shape.getIndex()!];
  const reach = `${tslLines(text, ['const arm = mix(', 'const reaches = select('])}\nreturn reaches;`;
  const glow = `${tslLines(text, ['const out = max(float(1).sub(length(', 'const halo = ', 'const thin = ', 'const run = max(float(1)', 'const streak = exp('])}\nreturn halo.add(streak);`;
  const roll = roller(12);
  let [missed, twice, share] = [0, 0, 0];
  for (const [half, flareLong] of [[0, ENGINE_LOOK.flareLong], [0, 0], [0, 6], [3, ENGINE_LOOK.flareLong]]) {
    const band = half > 0 ? 1 : 0;
    const at = Array.from({ length: p.count }, (_, i) => [(tslRun(reach, { ...WORDS, T: { ...ENGINE_LOOK, flareLong }, x: V(p.getX(i)), positionGeometry: V(p.getX(i), p.getY(i), p.getZ(i)), half: V(half), tall: V(1), band: V(band) }) as Any).n[0], p.getY(i)]);
    const wide = Math.max(...at.map(([x]) => x));
    let [seen, tried] = [0, 0];
    for (let i = 0; i < 6000; i++) {
      const [x, y] = [roll(-wide, wide), roll(-1, 1)];
      let over = 0;
      for (let t = 0; t < corners3.count; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => at[corners3.getX(t + k)]);
        const side = (u: number[], v: number[]): number => (v[0] - u[0]) * (y - u[1]) - (v[1] - u[1]) * (x - u[0]);
        const s = [side(a, b), side(b, c), side(c, a)];
        if (s.every((v) => v > 0) || s.every((v) => v < 0)) over++;
      }
      if (over > 1) twice++;
      if (over) seen++;
      tried++;
      if (!over) missed = Math.max(missed, (tslRun(glow, { ...WORDS, p: V(x, y), size: V(half, flareLong, 1 - band) }) as Any).n[0]);
    }
    if (!half && flareLong === ENGINE_LOOK.flareLong) share = seen / tried;
  }
  ok(missed < 2e-5 && twice === 0 && share < 0.5, `the flare's shape has all of its light in it, once (at the most ${missed.toExponential(1)} of its middle is left out), and covers ${(share * 100).toFixed(0)}% of the square round it`);
}
// One cell in four of a long band is the brighter for it, as the Falcon's are; none on a round nozzle, nor where a cell is finer than a pixel.
{
  const k = run;
  const line = `${tslLines(text, ['const cell = step(0.75'])}\nreturn cell;`;
  const cell = (rolled: number, band: number, pixel: number): number =>
    (tslRun(line, { hash: () => k.float(rolled), step: (a: number, x: Any) => k.float(x.n[0] >= a ? 1 : 0), smoothstep: smooth, vec3: () => null, floor: () => null, each: null, core: k.vec4(0, 0, 0, 0.3), dial: (read: () => number) => k.float(read()), T: ENGINE_LOOK, band: k.float(band), float: k.float, fwidth: () => k.float(pixel) }) as Any).n[0];
  ok(cell(0.9, 1, 0.01) === ENGINE_LOOK.cells && cell(0.7, 1, 0.01) === 0 && cell(0.9, 0, 0.01) === 0 && cell(0.9, 1, 0.6) === 0, 'one cell in four of a long band burns brighter, none on a round nozzle, none too far off to be told apart');
}
// Round a cone the plume leaves the ring and not the middle, so nothing hangs over the metal; with no cone it is whole.
{
  const k = run;
  const line = tslLines(text, ['w.mulAssign(smoothstep(0, max(spike.z']);
  const left = (cone: number, out: number): number => {
    let got = 0;
    tslRun(line, { w: { mulAssign: (v: Any) => (got = v.n[0]) }, smoothstep: smooth, max: k.max, length: () => k.float(out / (ENGINE_LOOK.spill + 1)), off: null, spill: k.float(ENGINE_LOOK.spill), spike: k.vec4(0, 0, cone, 0) });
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
