// How a room's lamps read their shadows off the one sheet (`src/core/gpu/lampShade.ts`), held in node over the very text three
// writes for a lit material:
//
//   1. The program: with no lamp to have a shadow it is the text it always was, and with eight it carries one list, one picture,
//      one sampler and the reading once, whatever sheet, softness or lamps there are; what it takes with every lamp and spot. The
//      sheet made anew in play, at another size or for more lamps: whatever read the old one reads the new one.
//   2. A floor with a box on it, its sheet drawn here by the sheet's own ways (`LampSheet.ways`, `row`, `eye`): no floor or box
//      shades itself, the box's shadow lies where the box is in the way, begins at its foot, and no seam shows where two of a
//      lamp's six windows meet.
//   3. The edge: from dark to light without a step, by a slow walk over it, at every softness the slider gives.
//   4. What a surface faces: a solid thing's far side is dark, a leaf's is not, and neither shades itself; the slider of how dark
//      a shadow is, a shadow half faded, and a lamp with none.
//   5. A spot, read by its own matrix.
//   6. A wall between two rooms: nothing of the lamp comes through at its foot, and its near face, in one plane with what throws
//      the shadow, is not shaded by it.
//
// Run: node tools/swg/tests/lampShade.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import BindGroup from 'three/src/renderers/common/BindGroup.js';
import Bindings from 'three/src/renderers/common/Bindings.js';
import Textures from 'three/src/renderers/common/Textures.js';
import { atBase } from './atBase.ts';
import { functionOf, type Value } from './wgslEval.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
const at = (p: string): string => pathToFileURL(join(ROOT, 'src', p)).href;
const { LightsNode, WebGPURenderer } = (await import('three/webgpu')) as Any;
const { groupsOf, picturesOf, stagesOf, textRenderer } = (await import('./wgslBuild.ts')) as Any;
const { LampRound } = (await import(at('core/gpu/lampRound.ts'))) as Any;
const { LampSheet, ACROSS, LAMP_ROWS } = (await import(at('world/lamps/lampSheet.ts'))) as Any;
const { LAMP_TUNE } = (await import(at('world/lamps/lampTune.ts'))) as Any;
const { LAMP_SHADES, swapSheet } = (await import(at('core/gpu/lampShade.ts'))) as Any;

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

// ---- 1. The program. ----

textRenderer().shadowMap.enabled = true;
const points = Array.from({ length: 8 }, () => new THREE.PointLight(0xffeecc, 2, 9, 2));
const spots = Array.from({ length: 4 }, () => new THREE.SpotLight(0xffeecc, 2, 9, 0.5, 0.2, 2));
// (One and the same in every program: three writes the numbers all things share in the order their nodes were made.)
const ambient = new THREE.AmbientLight();
const box = new THREE.BoxGeometry(1, 1, 1);
const textOf = (lights: THREE.Light[], side: THREE.Side = THREE.FrontSide): string => {
  const mesh = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: 0x888888, side }));
  mesh.receiveShadow = true;
  return stagesOf(mesh, { lights: new LightsNode().setLights([ambient, ...lights]) }).fragment as string;
};
const plain = textOf(points);
const plainAll = textOf([...points, ...spots]);
const sheet = new LampSheet();
sheet.setLamps(8);
LAMP_SHADES.read(sheet);
const hang = (on: boolean): void =>
  [...points, ...spots].forEach((l, i) => {
    l.castShadow = on;
    (l.shadow as Any).shadowNode = on ? LAMP_SHADES.node(i) : null;
  });
hang(true);
const eight = textOf(points);
const all = textOf([...points, ...spots]);
const count = (t: string, re: RegExp): number => (t.match(re) ?? []).length;
{
  ok(!/swgLamp|textureGather|texture_depth/.test(plain), 'with no lamp to have a shadow the program has nothing of this in it');
  hang(false);
  ok(textOf(points) === plain && textOf([...points, ...spots]) === plainAll, 'and is that very text again once none may have one');
  hang(true);
  // The rooms' pool as the page builds it with no lamp's shadow, against the pool from before there was a sheet (where git hands it over).
  const old = await atBase<Any>('src/world/roomLightPool.ts', '1c9dc84b', ['src/world/roomLights.ts']);
  if (old) {
    const now = (await import(at('world/roomLightPool.ts'))) as Any;
    const roomOf = (from: Any, spots: number): string => {
      // (The world's own points: lit, and casting nothing. This file's have been hung on the sheet by now.)
      const own = points.map((l) => Object.assign(l.clone(), { castShadow: false }));
      const pool = new from.RoomLightPool(own, new THREE.DirectionalLight(), ambient);
      pool.setShape(from.roomPoolShape(spots, 0), new THREE.Scene(), 0);
      return textOf([...pool.points, ...pool.spots, pool.parallel]);
    };
    ok([0, 4].every((n) => roomOf(old, n) === roomOf(now, n)), 'with none a wall in a lit room is drawn by the program it had before, letter for letter, with four spots and without');
  }
  const more = (t: string, was: string): string => `${count(t, /var \w+ : texture_/g) - count(was, /var \w+ : texture_/g)} picture, ${count(t, /: sampler/g) - count(was, /: sampler/g)} sampler, ${count(t, /var<uniform>/g) - count(was, /var<uniform>/g)} list`;
  ok(more(eight, plain) === '1 picture, 1 sampler, 1 list' && more(all, plainAll) === '1 picture, 1 sampler, 1 list', `eight lamps take ${more(eight, plain)} more than none, and eight with four spots the same`);
  ok(picturesOf(eight).some((p: Any) => p.type === 'texture_depth_2d'), 'the picture is a depth picture, read through a comparing sampler');
  ok(count(eight, /textureGatherCompare/g) === 5 && count(all, /textureGatherCompare/g) === 5 && count(eight, /^fn swgLamp\w+/gm) === 2 && count(all, /^fn swgLamp\w+/gm) === 2, 'the reading stands in it once, however many lamps and spots there are');
  ok(count(eight, /\bswgLampEvery\(/g) === 1 && count(all, /\bswgLampEvery\(/g) === 1 && count(all, /\bswgLampEdge\(/g) === 1, 'and is called once, for all of them');
  console.log(`     the program: ${plain.length} letters with none, ${eight.length} with eight lamps (${plainAll.length} and ${all.length} with four spots)`);
  LAMP_TUNE.soft = 5;
  sheet.setSide(1024);
  sheet.setLamps(4);
  LAMP_SHADES.node(0);
  ok(textOf(points) === eight, 'another softness, another size of the sheet and another number of lamps in it leave the program as it is');
  LAMP_TUNE.soft = 3;
  sheet.setSide(512);
  sheet.setLamps(8);
  LAMP_SHADES.node(0);
  // Every program names its list and its picture itself: the reading in one with four spots, or with both sides drawn, asks for nothing by another's name.
  for (const t of [eight, all, textOf(points, THREE.DoubleSide)]) {
    const read = /^fn swgLampEdge[\s\S]*?^\}/m.exec(t)![0];
    const names = new Set((read.match(/nodeUniform\d+(_sampler)?/g) ?? []).filter((n) => !new RegExp(`(var|var<uniform>) ${n} :|^\\s*${n} :`, 'm').test(t)));
    assert.equal(names.size, 0, `named and not bound: ${[...names]}`);
  }
  ok(true, 'and every program that has it binds what the reading asks for under its own names');
  // The card refuses a program that names something by a word its language keeps for itself, and says so only in the page's console.
  const kept = new Set('NULL Self abstract active alignas alignof as asm asm_fragment async attribute auto await become cast catch class co_await co_return co_yield coherent column_major common compile compile_fragment concept const_cast consteval constexpr constinit crate debugger decltype delete demote demote_to_helper do dynamic_cast enum explicit export extends extern external fallthrough filter final finally friend from fxgroup get goto groupshared highp impl implements import inline instanceof interface layout lowp macro macro_rules match mediump meta mod module move mut mutable namespace new nil noexcept noinline nointerpolation non_coherent noncoherent noperspective null nullptr of operator package packoffset partial pass patch pixelfragment precise precision premerge priv protected pub public readonly ref regardless register reinterpret_cast require resource restrict self set shared sizeof smooth snorm static static_assert static_cast std subroutine super target template this thread_local throw trait try type typedef typeid typename typeof union unless unorm unsafe unsized use using varying virtual volatile wgsl where with writeonly yield alias break case const const_assert continue continuing default diagnostic discard else enable false fn for if let loop override requires return struct switch true var while'.split(' '));
  const taken = [...all.matchAll(/(?:\bvar(?:<[^>]*>)?|\blet|\bfn)\s+(\w+)|(?<=[(,]\s*)(\w+)(?=\s*:\s*[a-z])/g)].map((x) => x[1] ?? x[2]).filter((x) => kept.has(x));
  ok(taken.length === 0, `no name in it is a word the card's language keeps for itself (${taken.join(', ') || 'none'})`);
  ok(textOf(points, THREE.DoubleSide) !== eight, 'a material drawn from both sides has a word of its own in it');
}

// ---- The sheet made anew in play. ----

{
  const dead = new Set<Any>();
  const card = new WeakMap<object, Any>();
  const cardOf = (o: object): Any => card.get(o) ?? card.set(o, {}).get(o);
  let pictures = 0;
  const backend: Any = {
    get: cardOf,
    delete: (o: object) => card.delete(o),
    createTexture: (t: Any) => (pictures++, (cardOf(t).picture = { width: t.image.width, height: t.image.height })),
    destroyTexture: (t: Any) => (dead.add(cardOf(t).picture), card.delete(t)),
    updateSampler: () => 'the one key',
    destroySampler() {},
    updateBindings: (g: Any) => (cardOf(g).group = g.bindings.filter((b: Any) => b.isSampledTexture === true).map((b: Any) => cardOf(b.texture).picture)),
  };
  const textures: Any = new Textures({ reversedDepthBuffer: true } as Any, backend, { createTexture() {}, destroyTexture() {}, updateTexture() {}, memory: { renderTargets: 0 } } as Any);
  const three: Any = new Bindings(backend, { updateGroup: () => true } as Any, textures, null as Any, {} as Any, null as Any);
  const one = new LampSheet();
  one.setLamps(2);
  LAMP_SHADES.read(one);
  const round = new LampRound(new WebGPURenderer({ canvas: { style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null } as Any, reversedDepthBuffer: true } as Any));
  round.sheet = one;
  // Two walls of a lit room as three draws them: the group that holds the sheet, taken out of the program's own; the second is out of the picture from here on, so three never looks at it again.
  const wall = (): Any => {
    LAMP_SHADES.node(0);
    const mesh = new THREE.Mesh(box, new THREE.MeshStandardMaterial());
    mesh.receiveShadow = true;
    const holds = (groupsOf(mesh, { lights: new LightsNode().setLights(points) }) as Any[]).filter((g) => g.bindings.some((b: Any) => b.texture === one.texture));
    assert.equal(holds.length, 1);
    const g = new BindGroup('object', holds[0].bindings.filter((b: Any) => b.texture === one.texture), 1) as Any;
    return g;
  };
  const near = wall();
  const away = wall();
  ok(near.bindings.length === 2 && near.bindings.every((b: Any) => b.isSampler === true), 'the sheet is bound with the thing it falls on, a picture and its sampler, and not in the group all things share');
  const draw = (g: Any): Any[] => {
    textures.updateRenderTarget((round as Any).target);
    if (g === near || cardOf(g).group === undefined) three._update(g, [g]);
    return cardOf(g).group;
  };
  const right = (g: Any, w: number, h: number): boolean => draw(g).length === 1 && draw(g).every((p: Any) => !dead.has(p) && p.width === w && p.height === h);
  const relays = (): boolean[] => {
    const out: boolean[] = [];
    for (const [side, lamps] of [[256, 2], [256, 4], [1024, 4], [1024, 8], [512, 8], [512, 2]]) {
      one.setSide(side);
      one.setLamps(lamps);
      out.push(right(near, ACROSS * side, one.lines * side), right(away, ACROSS * side, one.lines * side));
    }
    return out;
  };
  round.refit();
  ok(right(near, 4096, one.lines * 512) && right(away, 4096, one.lines * 512), 'both walls read the sheet as it stands');
  one.swap = (old: Any, make: Any) => void swapSheet({ _textures: textures, backend }, old, make, () => round.refit());
  const was = pictures;
  const said = relays();
  ok(said.every((x) => x), 'made anew at another size or for another number of lamps, it is what a wall reads that three finds unchanged and does not look at again');
  ok(pictures - was === 6, `and is made on the card once each time (${pictures - was} for six changes)`);
  one.swap = null;
  ok(relays().some((x) => !x), 'and a sheet that is only made anew, with nothing handed to those who read it, fails that check');
  LAMP_SHADES.read(sheet);
  LAMP_SHADES.node(0);
}

// ---- The sheet drawn here: what a lamp sees along the way of each texel, by the sheet's own ways. ----

type V = [number, number, number];
interface Solid {
  min: V;
  max: V;
  /** Only its near faces, as a card drawn from both sides casts. */
  thin?: boolean;
  /** Turned about the world's upright by this, radians. */
  turn?: number;
}
/** `p` turned about the world's upright. */
const turned = (p: V, by: number): V => [p[0] * Math.cos(by) + p[2] * Math.sin(by), p[1], p[2] * Math.cos(by) - p[0] * Math.sin(by)];
const FLOOR = 0;
/** How far along `d` from `o` the shadow's first face stands: a solid's far side, the under side of the floor; Infinity for none. */
function stops(from: V, way: V, solids: Solid[]): number {
  let best = way[1] < 0 ? (FLOOR - 1e-9 - from[1]) / way[1] : Infinity;
  // (The floor is drawn from above alone, so it casts from below: nothing of it is met from over it.)
  if (from[1] > FLOOR) best = Infinity;
  for (const s of solids) {
    const o = s.turn ? turned(from, -s.turn) : from;
    const d = s.turn ? turned(way, -s.turn) : way;
    let lo = 0;
    let hi = Infinity;
    for (let k = 0; k < 3; k++) {
      const a = (s.min[k] - o[k]) / d[k];
      const b = (s.max[k] - o[k]) / d[k];
      lo = Math.max(lo, Math.min(a, b));
      hi = Math.min(hi, Math.max(a, b));
    }
    if (lo < hi) best = Math.min(best, s.thin ? lo : hi);
  }
  return best;
}

const ways = new Float64Array(10);
let solids: Solid[] = [];
/** What the card's fetch of four compared texels answers over a sheet drawn from the lamps' places: a texel passes where the asked depth is at least the one that stands there. */
const gather = (_picture: Value, _sampler: Value, uv: Value, depth: Value): Value => {
  const side = sheet.side as number;
  const cx = (uv as number[])[0] * ACROSS * side;
  const cy = (uv as number[])[1] * sheet.lines * side;
  const texel = (tx: number, ty: number): number => {
    const w = Math.floor(ty / side) * ACROSS + Math.floor(tx / side);
    let p = -1;
    for (let q = 0; q < sheet.places; q++) if (sheet.placeKey[q] !== '' && w >= sheet.placeFirst[q] && w < sheet.placeFirst[q] + sheet.placeWindows[q]) p = q;
    if (p < 0) return 0;
    sheet.ways(p, w, ways);
    const u = (((tx % side) + 0.5) / side) * 2 - 1;
    const v = 1 - (((ty % side) + 0.5) / side) * 2;
    const o = sheet.at.slice(p * 9, p * 9 + 5) as Float64Array;
    const d: V = [0, 0, 0];
    for (let k = 0; k < 3; k++) d[k] = ways[k] + u * ways[9] * ways[3 + k] + v * ways[9] * ways[6 + k];
    const z = stops([o[0], o[1], o[2]], d, solids);
    const near = o[4];
    const far = o[3];
    // (A face before the window's near plane is not drawn, and the far plane is the end of it.)
    return z >= far || z < near ? 0 : (near * far) / (far - near) / z - near / (far - near);
  };
  // The four texels about the corner asked for.
  const L = Math.floor(cx - 0.5 + 1e-4);
  const T = Math.floor(cy - 0.5 + 1e-4);
  const pass = (tx: number, ty: number): number => ((depth as number) >= texel(tx, ty) ? 1 : 0);
  return [pass(L, T + 1), pass(L + 1, T + 1), pass(L + 1, T), pass(L, T)];
};
const listName = /var<uniform> (\w+) : \1Struct;[\s\S]*/.exec(all) && /struct (\w+)Struct \{\s*value : array< vec4<f32>, \d+ >/.exec(all)![1];
const every = functionOf(all, 'swgLampEvery', { textureGatherCompare: gather });
/** What passes of the lamp of row `row` at `p` (three columns of four rows each). */
const passesOf = (G: Record<string, Value>, row: number, p: V, n: V, both: number): number => (every(G, [p[0] - EYE[0], p[1] - EYE[1], p[2] - EYE[2]], n, both) as unknown as number[][])[row >> 2][row & 3];
const pictureName = /var (\w+) : texture_depth_2d;/.exec(all)![1];
/** The camera as the program is handed it, by its own rule. */
const camera = new THREE.PerspectiveCamera();
const handed = (() => {
  const mesh = new THREE.Mesh(box, new THREE.MeshStandardMaterial());
  mesh.receiveShadow = true;
  const numbers = (groupsOf(mesh, { lights: new LightsNode().setLights(points) }) as Any[]).flatMap((g) => g.bindings).flatMap((b) => b.uniforms ?? []);
  return numbers.map((u) => u.nodeUniform.node).find((n) => n.name === 'swgLampCamera') as Any;
})();
const given = (): Record<string, Value> => {
  camera.position.set(...EYE);
  camera.updateMatrixWorld();
  handed.update({ camera });
  const n = LAMP_SHADES.list as Float32Array;
  const fours: number[][] = [];
  for (let i = 0; i < n.length; i += 4) fours.push([n[i], n[i + 1], n[i + 2], n[i + 3]]);
  return { [listName as string]: fours as unknown as Value, [pictureName]: 0, [`${pictureName}_sampler`]: 0, swgLampCamera: handed.value.toArray() };
};
const EYE: V = [3, 1.7, 6];
/** The sheet with one lamp in row `row`, drawn and written as a frame does. */
const stand = (light: THREE.PointLight | THREE.SpotLight, row = 0, off: V = [0, 0, 0]): void => {
  light.updateMatrixWorld(true);
  sheet.askNone();
  sheet.ask(row, `lamp ${row}`, light, 0.1, ...off, false);
  sheet.step.set([0.016, 0, 0, 0]);
  sheet.place();
  for (let p = 0; p < sheet.places; p++) if (sheet.placeKey[p] !== '') sheet.drawn(p);
  sheet.place();
  sheet.write();
  LAMP_SHADES.node(0);
};
/** (A sum of weights that come to one is off by its last bits.) */
const clean = (v: number): number => Math.round(v * 1e9) / 1e9;
const passes = (p: V, n: V, both = 0, G = given()): number => clean(passesOf(G, 0, p, n, both));
const UP: V = [0, 1, 0];

// ---- 2. A floor with a box on it. ----

const lamp = new THREE.PointLight(0xffffff, 5, 12, 2);
lamp.position.set(0.31, 3.1, -0.17);
lamp.color.setRGB(1, 1, 1);
const crate: Solid = { min: [1, 0, 0.6], max: [1.8, 0.9, 1.5] };
{
  solids = [crate];
  stand(lamp);
  const G = given();
  ok(sheet.row[0] >= 0 && sheet.row[1] === 1, 'a lamp asked for has its windows, and its shadow whole with the light');
  // The same room at the far end of a world, and the camera with it.
  {
    const spotsOf = (x: number, y: number, z: number): number[] => {
      const g = given();
      return Array.from({ length: 300 }, (_, i) => passes([x - 0.4 + (i % 20) * 0.171, y + FLOOR, z - 0.3 + Math.floor(i / 20) * 0.173], UP, 0, g));
    };
    const here = spotsOf(0, 0, 0);
    const [x, y, z] = [7913, 41, -6107];
    const home = lamp.position.clone();
    lamp.position.add(new THREE.Vector3(x, y, z));
    solids = [{ min: [crate.min[0] + x, crate.min[1] + y, crate.min[2] + z], max: [crate.max[0] + x, crate.max[1] + y, crate.max[2] + z] }];
    [EYE[0], EYE[1], EYE[2]] = [EYE[0] + x, EYE[1] + y, EYE[2] + z];
    stand(lamp);
    const there = spotsOf(x, y, z);
    const g = given();
    const most = Math.max(...(g[listName as string] as unknown as number[][]).flat().filter((v) => v !== sheet.side).map(Math.abs), ...(g.swgLampCamera as number[]).map(Math.abs));
    ok(most < 50 && Math.max(...here.map((v, i) => Math.abs(v - there[i]))) < 0.05, `ten kilometres from the world's middle the shadow is the same, and the card is handed no number over ${Math.ceil(most)}`);
    lamp.position.copy(home);
    [EYE[0], EYE[1], EYE[2]] = [EYE[0] - x, EYE[1] - y, EYE[2] - z];
    solids = [crate];
    stand(lamp);
  }
  // Whether the box is in the way, truly.
  const shut = (x: number, z: number): boolean => {
    const o = lamp.position;
    const d: V = [x - o.x, FLOOR - o.y, z - o.z];
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 3; k++) {
      const from = [o.x, o.y, o.z][k];
      const a = (crate.min[k] - from) / d[k];
      const b = (crate.max[k] - from) / d[k];
      lo = Math.max(lo, Math.min(a, b));
      hi = Math.min(hi, Math.max(a, b));
    }
    return lo < hi;
  };
  let wrong = 0;
  let edge = 0;
  let dark = 0;
  let n = 0;
  for (let i = 0; i < 56; i++) {
    for (let k = 0; k < 56; k++) {
      const x = -5.03 + i * 0.181;
      const z = -5.01 + k * 0.183;
      // (Under the box itself nobody can see.)
      if (x > crate.min[0] && x < crate.max[0] && z > crate.min[2] && z < crate.max[2]) continue;
      const v = passes([x, FLOOR, z], UP, 0, G);
      n++;
      // Within a softness of the edge (six centimetres at five metres) either answer is right.
      const near = [-0.07, 0, 0.07].some((a) => [-0.07, 0, 0.07].some((b) => shut(x + a, z + b) !== shut(x, z)));
      if (near) edge++;
      else if (Math.abs(v - (shut(x, z) ? 0 : 1)) > 1e-6) wrong++;
      if (v < 0.5) dark++;
    }
  }
  ok(wrong === 0 && dark > 30, `over ${n} spots of a floor ten metres across the shadow lies where the box is in the way and nowhere else (${dark} dark, ${edge} on its edge)${wrong ? `: ${wrong} wrong` : ''}`);
  // The foot: behind the box along the way from the lamp, how far from it the shadow is whole.
  let loose = 0;
  for (let z = 0.7; z < 1.45; z += 0.05) {
    let d = 0.002;
    while (d < 0.4 && passes([crate.max[0] + d, FLOOR, z], UP, 0, G) > 0.02) d += 0.002;
    loose = Math.max(loose, d);
  }
  ok(loose < 0.03, `the shadow begins at the box's foot (whole ${(loose * 100).toFixed(1)} cm from it at the farthest)`);
  // The box's own faces the lamp shines on.
  let self = 1;
  for (let a = 0.02; a < 0.99; a += 0.07) for (let b = 0.02; b < 0.99; b += 0.07) {
    self = Math.min(self, passes([1 + 0.8 * a, 0.9, 0.6 + 0.9 * b], UP, 0, G), passes([1, 0.9 * a, 0.6 + 0.9 * b], [-1, 0, 0], 0, G), passes([1 + 0.8 * a, 0.9 * b, 0.6], [0, 0, -1], 0, G));
  }
  ok(self === 1, 'no spot of the box the lamp shines on is shaded by the box itself');
  // Round the lamp on the walls of a room, over every line where two windows meet, with nothing in the way; and with a post there.
  solids = [];
  let least = 1;
  const ring = (f: (p: V, q: V) => void): void => {
    for (let k = 0; k < 720; k++) {
      const t = (k / 720) * Math.PI * 2;
      const o = lamp.position;
      for (const up of [-1.02, -0.5, 0, 0.5, 0.99]) f([o.x + 4 * Math.cos(t), o.y + 4 * up, o.z + 4 * Math.sin(t)], [-Math.cos(t), 0, -Math.sin(t)]);
    }
  };
  ring((p, q) => {
    least = Math.min(least, passes(p, q, 0, G));
  });
  ok(least === 1, 'with nothing in the way no line shows where the windows meet, all round the lamp and at five heights');
  // A post in front of the very corner of two windows: its shadow on the wall is one shadow.
  solids = [{ min: [0.31 + 1.0, 0, -0.17 + 1.0], max: [0.31 + 1.1, 6, -0.17 + 1.1] }];
  const across: number[] = [];
  for (let k = -200; k <= 200; k++) {
    const t = Math.PI / 4 + k * 0.0006;
    across.push(passes([0.31 + 4 * Math.cos(t), 3.0, -0.17 + 4 * Math.sin(t)], [-Math.cos(t), 0, -Math.sin(t)], 0, G));
  }
  const middle = across.slice(150, 251);
  let jump = 0;
  for (let k = 1; k < across.length; k++) jump = Math.max(jump, Math.abs(across[k] - across[k - 1]));
  ok(middle.every((v) => v === 0) && across[0] === 1 && across[400] === 1, 'a post before the corner of two windows throws one shadow, whole across the line where they meet');
  ok(jump < 0.2, `and its edges come without a jump (the most between two spots 2.4 mm apart ${jump.toFixed(3)})`);
}

// ---- 3. The edge, by a slow walk. ----

{
  solids = [{ min: [1, 0.8, -3], max: [1.2, 1.2, 3] }];
  const texel = (3.1 * 2) / (512 - 16);
  const walk = (soft: number): number[] => {
    LAMP_TUNE.soft = soft;
    stand(lamp);
    const G = given();
    const out: number[] = [];
    // (Over the near edge of the beam's shadow, which its lower corner throws, a fiftieth of a texel at a time.)
    const x0 = 0.31 + (1 - 0.31) * (3.1 / (3.1 - 0.8));
    for (let k = -200; k <= 200; k++) out.push(passes([x0 + (k / 50) * texel, FLOOR, 0.443], UP, 0, G));
    return out;
  };
  for (const soft of [1, 2, 3, 4, 5]) {
    const v = walk(soft);
    let up = 0;
    let most = 0;
    for (let k = 1; k < v.length; k++) {
      const d = v[k - 1] - v[k];
      if (d < -1e-9) up = Math.max(up, -d);
      most = Math.max(most, d);
    }
    const wide = v.filter((x) => x > 0.02 && x < 0.98).length / 50;
    // The hill's own slope is 1.5 a width at its middle; a step would be a jump many times that.
    ok(up < 1e-6 && most < (1.5 / soft / 50) * 1.6 && v[0] === 1 && v[400] < 1e-9, `soft ${soft}: from light to dark over ${wide.toFixed(1)} texels with no step and never back (the most in a fiftieth of a texel ${most.toFixed(4)})`);
  }
  LAMP_TUNE.soft = 3;
}

// ---- 4. What a surface faces, how dark, and no shadow at all. ----

{
  solids = [crate];
  stand(lamp);
  const G = given();
  const behind: V = [1.9, 0.3, 1.2];
  ok(passes([1.8, 0.4, 1], [1, 0, 0], 0, G) === 0 && passes([-2, 1, 1], [-1, 0, 0], 0, G) === 0, "a solid thing's side that looks away from the lamp is in its own shadow, with nothing read");
  // A leaf drawn from both sides, casting with both: lit on both its faces, dark behind the box.
  solids = [crate, { min: [-2, 0.5, 0.5], max: [-1.999, 1.5, 1.5], thin: true }];
  let own = 1;
  for (let a = 0.55; a < 1.45; a += 0.03) for (let b = 0.55; b < 1.45; b += 0.03) own = Math.min(own, passes([-1.999, a, b], [1, 0, 0], 1, G), passes([-1.999, a, b], [-1, 0, 0], 1, G));
  ok(own === 1, 'a leaf drawn from both sides shades neither of its own faces, and the light that comes through it is not taken away');
  ok(passes(behind, [-1, 0, 0], 1, G) === 0 && passes(behind, [1, 0, 0], 1, G) === 0, 'and one behind the box is dark on both');
  solids = [crate];
  LAMP_TUNE.dark = 0.4;
  LAMP_SHADES.node(0);
  ok(Math.abs(passes([2.2, FLOOR, 1.3], UP) - 0.6) < 1e-6 && passes([-2, FLOOR, -2], UP) === 1, 'at four tenths dark a shadow lets six tenths of the light through, and the light beside it is whole');
  LAMP_TUNE.dark = 1;
  sheet.row[1] = 0.5;
  LAMP_SHADES.node(0);
  ok(Math.abs(passes([2.2, FLOOR, 1.3], UP) - 0.5) < 1e-6, 'a shadow half faded takes half');
  // The other rows hold no lamp.
  const rest = Array.from({ length: 11 }, (_, i) => passesOf(given(), i + 1, [2.2, FLOOR, 1.3], UP, 0));
  ok(rest.every((v) => v === 1) && LAMP_ROWS === 16, 'a row with no shadow is one everywhere');
  // Seen from another place than the light's: the shadow falls from there.
  stand(lamp, 0, [0, -0.5, 0]);
  ok(Math.abs(sheet.eye[1] - 2.6) < 1e-6 && passes([-2, FLOOR, -2], UP) === 1, "a shadow seen from half a metre under its lamp is read from there too");
}

// ---- 5. A spot. ----

{
  const s = new THREE.SpotLight(0xffffff, 5, 12, 0.6, 0.2, 2);
  s.position.set(-1, 3, 0.5);
  s.target.position.set(1.4, 0, 1);
  s.target.updateMatrixWorld(true);
  solids = [crate];
  stand(s, 9);
  const G = given();
  const v = (p: V, n: V): number => clean(passesOf(G, 9, p, n, 0));
  const beyond: V = [2.3, FLOOR, 1.2];
  ok(sheet.row[9 * 4] >= 48 && v([0.6, FLOOR, 0.9], UP) === 1 && v(beyond, UP) === 0 && v([1.4, 0.9, 1], UP) === 1, "a spot's floor before the box is lit, behind it dark, and the box's own top lit");
}

// ---- 6. A wall between two rooms, the lamp in the one. ----

{
  // The next room's face of it, which is what throws the shadow; the lamp's own room's face lies in one plane with it.
  const C = 2.1;
  const round = new THREE.PointLight(0xffffff, 5, 14, 2);
  round.position.set(0, 1.9, 0);
  const cone = new THREE.SpotLight(0xffffff, 5, 14, 0.9, 0.2, 2);
  cone.position.set(0, 1.9, 0);
  /** How much light the ten centimetres next to the wall get, as centimetres of whole light: of the floor and of a side wall in the next room; how wide the dark is before its foot in the lamp's own; and the least light on that room's face of the wall. */
  const atWall = (row: number, turn: number): { floor: number; side: number; before: number; own: number } => {
    solids = [{ min: [C - 0.2, 0, -6], max: [C, 4, 2.5], turn }];
    if (row >= 8) {
      cone.target.position.set(...turned([C, 0.6, 0.6], turn));
      cone.target.updateMatrixWorld(true);
    }
    stand(row < 8 ? round : cone, row);
    const G = given();
    const read = (p: V, n: V): number => clean(passesOf(G, row, turned(p, turn), turned(n, turn), 0));
    const out = { floor: 0, side: 0, before: 0, own: 1 };
    for (let k = 0; k < 40; k++) {
      const d = 0.0005 + k * 0.0025;
      out.floor += read([C + d, FLOOR, 0.21], UP) * 0.25;
      out.side += read([C + d, 1.1, 2.5], [0, 0, -1]) * 0.25;
      out.before += (1 - read([C - d, FLOOR, 0.21], UP)) * 0.25;
    }
    for (let a = 0; a < 9; a++) for (let b = 0; b < 7; b++) out.own = Math.min(out.own, read([C, 0.15 + b * 0.27, -1.1 + a * 0.271], [-1, 0, 0]));
    return out;
  };
  for (const side of [512, 256]) {
    sheet.setSide(side);
    for (const soft of [1, 3, 5]) {
      LAMP_TUNE.soft = soft;
      const walls = [0, 9].flatMap((row) => [0, 0.2, 0.62].map((turn) => atWall(row, turn)));
      const most = (k: 'floor' | 'side' | 'before'): number => Math.max(...walls.map((x) => x[k]));
      const own = Math.min(...walls.map((x) => x.own));
      const texel = (2 * C) / side;
      // (The widest hill's last texel may still take a thousandth of the light off a face seen aslant: a quarter of the least step a screen has.)
      ok(most('floor') < 0.4 + 60 * texel && most('side') < 0.4 + 60 * texel && most('before') < 1 + 100 * soft * texel && own > (soft < 4 ? 1 - 1e-9 : 0.998), `${side} texels, soft ${soft}: behind a wall between two rooms no line of light shows at its foot (${most('floor').toFixed(2)} cm of it on the floor, ${most('side').toFixed(2)} on a side wall), the dark before it is ${most('before').toFixed(2)} cm wide, and the lamp's own room's face of it is not shaded by it (${own.toFixed(4)} of the light at the least); a round lamp and a spot, the wall straight and turned`);
    }
  }
  sheet.setSide(512);
  LAMP_TUNE.soft = 3;
}

console.log(`\nlampShade: ${checks} checks passed`);
