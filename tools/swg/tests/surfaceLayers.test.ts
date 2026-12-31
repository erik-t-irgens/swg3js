// What is laid over a surface (ivy, moss, a second brick, the dirt), the game's half: a file in the converter's own format goes
// through the game's loader, its records, its keys and the node copy three draws with, in node.
//
//   1. the file read: every picture, coordinate set and number of the file reaches the record a material names, a surface with
//      nothing over it and one whose square lacks the set stay as they were, and the extra sets are held side by side unchanged;
//   2. the colour: the very lines the card's program is made from (`laidOver`), run over the file's own pictures at the record's
//      own sets, give the client's colour, and the four steps by hand for numbers of any size;
//   3. the program: its pictures go through one sampler, one that wraps another way brings its own, two surfaces of one kind are
//      one program whatever their sets, and what each draws with is read off the material three draws;
//   4. what has no layers: a plain surface and one with a detail map alone are the programs they were before, letter for letter;
//   5. the card's limits: layers, a detail map, relief, a shine, a room's lamps, the sun's shadows, the clouds' and the hills', a
//      colour at each corner and instances, all at once;
//   6. the records' life: shared by copies, handed the listed pictures, freed with the last wearer;
//   7. a borrowed material is refused a geometry that lacks a set it reads, and a figure's shared program is not used for one.
//
// Run: node tools/swg/tests/surfaceLayers.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { LightsNode } from 'three/webgpu';
import { ROWS, colourInFile, layersModel, shaderOf, texel } from './layersModel.ts';
import { readGlb } from '../glbclips.mjs';
import { readPicture } from '../pictureRead.mjs';
import { atBase, traceHash } from './atBase.ts';
import { TslV } from './tslRun.ts';
import { fragmentOf, picturesOf, textRenderer } from './wgslBuild.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
// Some of what is built names its neighbours without an extension: `src/` is loaded as `sunReach.test.ts` loads it.
register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
const at = (p: string): string => pathToFileURL(join(ROOT, 'src', p)).href;

// A page's own parts, stood in: a picture is decoded for its numbers.
const g = globalThis as Any;
g.self ??= globalThis;
g.createImageBitmap = async (blob: Blob) => {
  const p = readPicture(Buffer.from(await blob.arrayBuffer())) as Any;
  return { width: p.width, height: p.height, rgba: p.rgba, close() {} };
};

const { AnimatedSurfaces, LAYER_SLOTS, joinExtraSets, surfaces } = await import(at('world/surfaces.ts'));
const { applyDetail, detailWrap, layersKind, layersWrap } = await import(at('world/detailMap.ts'));
const D = await import(at('core/gpu/gpuDetail.ts'));
const { specPart } = await import(at('core/gpu/gpuSpec.ts'));
const { lightHoldPart } = await import(at('core/gpu/gpuLightHold.ts'));
const { cardPart } = await import(at('core/gpu/gpuCard.ts'));
const { GPU_LOOKS, installLooks, LOOK_PARTS, setLooks } = await import(at('core/gpu/looks.ts'));
const { specWrap } = await import(at('world/specular.ts'));
const { countBindings } = await import(at('core/gpu/bindingCensus.ts'));
const { makeSun } = await import(at('core/gpu/sun.ts'));
const { SHADOW_SPLIT_TUNE, splitBreaks } = await import(at('world/shadowSplits.ts'));
const { INTERIOR_LIGHT_CAP } = await import(at('world/roomLights.ts'));
const { lookRefusal } = await import(at('world/rowMaterials.ts'));
const { factsOf, outsideWhy, shapeKey } = await import(at('world/personKeys.ts'));

let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};

const renderer = textRenderer();
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
LOOK_PARTS.push(lightHoldPart, D.detailPart, specPart, cardPart);
installLooks(renderer);
/** The builder of the last program, for what its text alone does not say. */
let built: Any = null;
const makeBuilder = renderer.backend.createNodeBuilder;
renderer.backend.createNodeBuilder = function (this: Any, ...a: Any[]) {
  return (built = makeBuilder.apply(this, a));
};

const load = async (glb: Buffer, into: Any = surfaces): Promise<Map<string, THREE.Mesh>> => {
  const ab = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength) as ArrayBuffer;
  const gltf = await into.withPlugin(new GLTFLoader()).parseAsync(ab, '');
  const out = new Map<string, THREE.Mesh>();
  gltf.scene.traverse((o: Any) => {
    if (o.isMesh) out.set(o.material.name, o);
  });
  return out;
};
const glb = layersModel();
const { json } = readGlb(glb) as Any;
const primOf = (shader: string): Any => json.meshes[0].primitives.find((p: Any) => json.materials[p.material].name === shader);
const model = await load(glb);
const wearing = (name: string): THREE.Mesh => model.get(shaderOf(name))!;
const mat = (name: string): THREE.MeshStandardMaterial => wearing(name).material as THREE.MeshStandardMaterial;
const rec = (name: string): Any => surfaces.layersOf(mat(name));

// ---------------------------------------------------------------- 1. the file read
{
  ok(model.size === ROWS.length, `the converter's own model comes in through the game's loader: ${model.size} squares, one of each case`);
  const bare = ROWS.filter((r) => !json.materials[primOf(shaderOf(r.name)).material].extras?.swg?.layers).map((r) => r.name);
  ok(bare.join() === 'plain,short' && bare.every((n) => mat(n).userData.swgLayers === undefined && !surfaces.layersOf(mat(n))), `what the file lays nothing over has no record (${bare.join(', ')})`);
  for (const r of ROWS) {
    const says = json.materials[primOf(shaderOf(r.name)).material].extras?.swg?.layers;
    if (!says) continue;
    const got = rec(r.name);

    const sets = { over: says.over?.set, mask: says.over?.maskSet, decal: says.decal?.set, dirt: says.dirt?.set } as Any;
    const index = { over: says.over?.map, mask: says.over?.mask, decal: says.decal?.map, dirt: says.dirt?.map } as Any;
    const file = fileOf(primOf(shaderOf(r.name)));
    ok(
      LAYER_SLOTS.every((s: string, i: number) => (index[s] === undefined ? got.pictures[s] === null : Buffer.from(got.pictures[s].image.rgba).equals(Buffer.from(file.picture(index[s]).rgba)) && got.sets.getComponent(i) === sets[s] && got.pictures[s].colorSpace === (s === 'mask' ? THREE.NoColorSpace : THREE.SRGBColorSpace))),
      `${r.name}: its pictures are the file's, each at the file's own coordinate set, the colours as colours and the mask as numbers (${LAYER_SLOTS.filter((s: string) => index[s] !== undefined).map((s: string) => `${s} ${got.sets.getComponent(LAYER_SLOTS.indexOf(s))}`).join(', ')})`,
    );
    const turned = says.over?.by === 'antimask';
    ok(got.ways.x === (turned ? 1 : 0) && got.ways.y === (turned ? -1 : 1) && Math.abs(got.ways.z - (says.dirt?.gain ?? 1) ** 2.2) < 1e-12, `${r.name}: which way round its mask is and how strong its dirt comes`);
  }

}
{
  // The extra sets side by side in one buffer, every number where it was.

  const kept: string[] = [];
  for (const [name, mesh] of model) {
    const geo = mesh.geometry;
    const extra = ['uv1', 'uv2', 'uv3'].filter((n) => geo.hasAttribute(n)).map((n) => geo.getAttribute(n) as Any);
    const same = [0, 1, 2, 3].every((set) => {
      const a = geo.getAttribute(set ? `uv${set}` : 'uv') as Any;
      const want = fileOf(primOf(name)).set(set);
      if (!a || !want) return !a && !want;
      return want.length === a.count * 2 && want.every((v, i) => (i % 2 ? a.getY(i >> 1) : a.getX(i >> 1)) === v);
    });
    const one = extra.length < 2 ? extra.every((a) => !a.isInterleavedBufferAttribute) : new Set(extra.map((a) => a.data)).size === 1 && extra[0].data.stride === extra.length * 2;
    if (same && one) kept.push(name);
  }
  ok(kept.length === model.size, `every square keeps each number of each of its sets, and those past the first are one buffer where there are two or more (${kept.length} of ${model.size})`);
  const twice = new THREE.PlaneGeometry(1, 1);
  twice.setAttribute('uv1', twice.getAttribute('uv').clone());
  ok(!joinExtraSets(twice) && !(twice.getAttribute('uv1') as Any).isInterleavedBufferAttribute, 'a wall with one extra set, which is every wall with a detail map alone, is left as it is');
  twice.setAttribute('uv2', twice.getAttribute('uv').clone());
  ok(joinExtraSets(twice) && !joinExtraSets(twice), 'and a second time changes nothing');
}

// ---------------------------------------------------------------- 2. the colour
const vec = (...n: number[]): TslV => new TslV(n, false);
/** A picture's bytes and a coordinate set's numbers, out of the file itself. */
function fileOf(prim: Any): { picture(texture: number): Any; set(n: number): Float32Array | null } {
  const { bin } = readGlb(glb) as Any;
  const view = (i: number): Buffer => bin.subarray(json.bufferViews[i].byteOffset ?? 0, (json.bufferViews[i].byteOffset ?? 0) + json.bufferViews[i].byteLength);
  return {
    picture: (texture) => readPicture(view(json.images[json.textures[texture].source].bufferView)),
    set: (n) => {
      const a = prim.attributes[`TEXCOORD_${n}`];
      return a === undefined ? null : new Float32Array(new Uint8Array(view(json.accessors[a].bufferView)).buffer);
    },
  };
}
{
  // The four steps by hand, for every set of pictures a surface can have.
  let seed = 7;
  const roll = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let worst = 0;
  for (let kinds = 0; kinds < 8; kinds++)
    for (let n = 0; n < 50; n++) {
      const base = [roll(), roll(), roll()];
      const over = [roll(), roll(), roll(), roll()];
      const decal = [roll(), roll(), roll(), roll()];
      const dirt = [roll(), roll(), roll(), roll()];
      const [share, gain] = [roll(), 1 + roll()];
      const got = D.laidOver(vec(...base), { ...(kinds & 1 ? { over: vec(...over), share: vec(share) } : {}), ...(kinds & 2 ? { decal: vec(...decal) } : {}), ...(kinds & 4 ? { dirt: vec(...dirt), gain: vec(gain) } : {}) }) as TslV;
      const want = base.map((c, k) => {
        if (kinds & 1) c = c * (1 - share) + over[k] * share;
        if (kinds & 2) c = c * (1 - decal[3]) + decal[k] * decal[3];
        return kinds & 4 ? c * dirt[k] * gain : c;
      });
      worst = Math.max(worst, ...want.map((w, k) => Math.abs(w - got.n[k])));
    }
  ok(worst < 1e-12, `the lines the card's program is made from are the four steps in the client's order, the colour, then what is mixed in, then the leaf by its own alpha, then the dirt, for every set of pictures there can be (400 points, ${worst.toExponential(1)} off at most)`);
}
{
  // Over the file: the pictures and the sets the game holds, against the converter's own account of the client's colour and against the
  // file's four steps done on light. Shown colours and light are held apart by a plain power here, so a multiply on one is a multiply
  // on the other to the last digit.
  const light = (c: number): number => c ** 2.2;
  const onLight = (prim: Any, spot: number[]): number[] => {
    const file = fileOf(prim);
    const m = json.materials[prim.material];
    const read = (texture: number, set: number): number[] => {
      const uv = file.set(set)!;
      const t = texel(file.picture(texture), ...([0, 1].map((k) => spot.reduce((s, w, c) => s + w * uv[c * 2 + k], 0)) as [number, number]));
      return [...t.slice(0, 3).map(light), t[3]];
    };
    const { layers, detail } = m.extras?.swg ?? {};
    const b = m.pbrMetallicRoughness.baseColorTexture;
    let c = read(b.index, b.texCoord ?? 0).slice(0, 3);
    if (detail !== undefined) c = c.map((v, k) => v * read(detail, 1)[k]);
    if (layers?.over) {
      const over = read(layers.over.map, layers.over.set);
      const a = read(layers.over.mask, layers.over.maskSet)[3];
      c = c.map((v, k) => (layers.over.by === 'mask' ? v * (1 - a) + over[k] * a : v * a + over[k] * (1 - a)));
    }
    if (layers?.decal) {
      const d = read(layers.decal.map, layers.decal.set);
      c = c.map((v, k) => v * (1 - d[3]) + d[k] * d[3]);
    }
    return layers?.dirt ? c.map((v, k) => v * read(layers.dirt.map, layers.dirt.set)[k] * light(layers.dirt.gain ?? 1)) : c;
  };
  const share = [[0.07, 0.31, 0.44, 0.18], [0.52, 0.11, 0.09, 0.28], [0.25, 0.25, 0.25, 0.25], [0.02, 0.05, 0.9, 0.03], [0.4, 0.45, 0.1, 0.05], [0.61, 0.02, 0.3, 0.07]] as [number, number, number, number][];
  for (let i = 0; i < 60; i++) {
    const w = [0, 1, 2, 3].map((k) => Math.abs(Math.sin(i * 7.13 + k * 2.71)) + 0.01);
    const sum = w.reduce((a, b) => a + b, 0);
    share.push(w.map((v) => v / sum) as [number, number, number, number]);
  }
  for (const r of ROWS) {
    const mesh = wearing(r.name);
    const m = mat(r.name);
    const layers = rec(r.name);
    const detail = surfaces.detailTexture(m.userData.swgDetail);
    const read = (t: Any, set: number, spot: number[]): number[] => {
      const a = mesh.geometry.getAttribute(set ? `uv${set}` : 'uv');
      return texel(t.image, ...([0, 1].map((k) => spot.reduce((s, w, c) => s + w * (k ? a.getY(c) : a.getX(c)), 0)) as [number, number]));
    };
    const lit = (t: number[]): TslV => vec(...t.slice(0, 3).map(light), t[3]);
    let worst = 0;
    let half = 0;
    let points = 0;
    let file = 0;
    for (const spot of share) {
      const own = read(m.map, m.map!.channel, spot);
      let bare = vec(...own.slice(0, 3).map(light));
      if (detail) bare = bare.mul(lit(read(detail, 1, spot)).rgb);
      const p = {} as Any;
      const weights: number[] = [];
      if (layers) {
        const at = (slot: string): number[] | null => (layers.pictures[slot] ? read(layers.pictures[slot], layers.sets.getComponent(LAYER_SLOTS.indexOf(slot)), spot) : null);
        const [over, mask, decal, dirt] = LAYER_SLOTS.map(at);
        if (over) p.over = lit(over);
        if (mask) weights.push(mask[3] * layers.ways.y + layers.ways.x);
        if (mask) p.share = vec(weights[0]);
        if (decal) p.decal = lit(decal);
        if (decal) weights.push(decal[3]);
        if (dirt) p.dirt = lit(dirt);
        p.gain = vec(layers.ways.z);
      }
      const got = (D.laidOver(bare, p) as TslV).n;
      const want = colourInFile(glb, primOf(shaderOf(r.name)), spot as Any).map(light);
      const off = Math.max(...want.map((w, k) => Math.abs(w - got[k])));
      file = Math.max(file, ...onLight(primOf(shaderOf(r.name)), spot).map((w, k) => Math.abs(w - got[k])));
      points++;
      if (weights.every((w) => w < 1e-9 || w > 1 - 1e-9)) worst = Math.max(worst, off);
      else {
        half++;
        // Between nought and one the light is mixed and not the shown colour, so it comes out brighter there and never darker.
        assert.ok(want.every((w, k) => got[k] >= w - 1e-9), `${r.name}: a half share is darker than the client's`);
      }
    }
    ok(worst < 1e-9 && file < 1e-9, `${r.name}, ${r.what}: the colour is what the file says at ${points} points, the client's own at ${points - half} of them${half ? `, and no darker than it at the ${half} where a share is between nought and one` : ''}`);
  }
}

// ---------------------------------------------------------------- 3. the program
/** What the game's scan of materials does to one, and the program three writes for it. */
const adopt = (m: THREE.Material): void => {
  surfaces.adopt(m);
  detailWrap(m);
  layersWrap(m);
};
for (const m of model.values()) adopt(m.material as THREE.Material);
const textOf = (mesh: THREE.Mesh, under: Any = {}): { fragment: string; vertex: string } => {
  const fragment = fragmentOf(mesh, { material: renderer.library.fromMaterial(mesh.material), ...under });
  return { fragment, vertex: built.vertexShader as string };
};
const keyOf = (m: THREE.Material): string => m.customProgramCacheKey().split('|function')[0];
{
  const kinds = ROWS.filter((r) => rec(r.name)).map((r) => [r.name, keyOf(mat(r.name))]);
  const want = { leaf: 'layers:decal', by_mask: 'layers:over+mask', crossed: 'layers:over+mask', two_dirt: 'layers:over+mask+dirt', two_dodge: 'layers:over+mask+dirt', two_shine: 'layers:over+mask+dirt', detail_dirt: 'detail|layers:detail+dirt', detail_third: 'detail|layers:detail+dirt', palace: 'layers:over+mask+decal+dirt', no_mask: 'layers:dirt' } as Record<string, string>;
  ok(kinds.length === Object.keys(want).length && kinds.every(([name, key]) => key === want[name] || key === want[name].split('|').reverse().join('|')), `a surface's program is keyed by the kinds of picture it reads and nothing else of theirs (${[...new Set(kinds.map((k) => k[1]))].join(', ')})`);
  for (const r of ROWS) {
    const layers = rec(r.name);
    if (!layers) continue;
    const { fragment, vertex } = textOf(wearing(r.name));
    const pictures = picturesOf(fragment);
    const count = LAYER_SLOTS.filter((s: string) => layers.pictures[s]).length + (mat(r.name).userData.swgDetail ? 1 : 0);
    const own = (mat(r.name).map ? 1 : 0) + (mat(r.name).roughnessMap ? 1 : 0);
    ok(pictures.length === count + own && pictures.filter((p) => p.sampler).length === own + 1 && pictures.every((p) => p.samples === 1), `${r.name}: ${count} beside the ${own} of its slots, each read once, all ${count} through one sampler`);
    ok((vertex.match(/if \(/g) ?? []).length > 0 && !/nodeUniform\d+\.[xyzw] > [012]\.5/.test(fragment), `${r.name}: which set each is read at is picked at the corners and nothing of it is worked out for a point`);
  }
}
{
  // Two surfaces of one kind over geometries alike are one text and one key, whatever is laid and at whatever sets.
  const [a, b] = ['two_dodge', 'two_shine'].map(wearing);
  const swap = new THREE.Mesh(a.geometry, b.material);
  const plainShine = (b.material as THREE.MeshStandardMaterial).roughnessMap;
  (b.material as THREE.MeshStandardMaterial).roughnessMap = null;
  const ta = textOf(a);
  const tb = textOf(swap);
  (b.material as THREE.MeshStandardMaterial).roughnessMap = plainShine;
  ok(keyOf(a.material as THREE.Material) === keyOf(b.material as THREE.Material) && !rec('two_dodge').ways.equals(rec('two_shine').ways) && ta.fragment === tb.fragment && ta.vertex === tb.vertex, 'two surfaces with the same kinds of picture are one program to the letter, though one takes its dirt twice and the other once');

  // And what is handed to it is the drawn material's own.
  const nodes: Any[] = [];
  const seen = new Set<Any>();
  const walk = (n: Any): void => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (n instanceof D.LayerTextureNode) nodes.push(n);
    if (typeof n.getChildren === 'function') for (const c of n.getChildren()) walk(c);
  };
  const copy = renderer.library.fromMaterial(mat('palace'));
  const text = fragmentOf(wearing('palace'), { material: copy });
  for (const n of built.nodes) walk(n);
  const by = new Map(nodes.map((n) => [n.slot, n]));
  // Each picture by its name in the text, the place it is read at, and the number that place is picked by, back at the corners.
  const pickedBy = (slot: string): string => {
    const name = built.uniforms.fragment.find((u: Any) => u.node === by.get(slot) && u.type === 'texture').name;
    const place = new RegExp(`textureSample\\( ${name}, \\w+, (\\w+) \\)`).exec(text)![1];
    const corner = built.vertexShader.slice(0, built.vertexShader.indexOf(`varyings.${place} = `));
    return [...corner.matchAll(/object\.\w+\.([xyzw]) > 2\.5/g)].at(-1)![1];
  };
  ok(LAYER_SLOTS.map(pickedBy).join('') === 'xyzw', "each picture is read at the place picked by its own number of the record's");
  const colour = /nodeVar\d+ = \( vec4<f32>\( (object\.\w+), 1\.0 \) \* nodeVar\d+ \);/.exec(text)![1];
  ok([...text.matchAll(new RegExp(`\\* ${colour.replace('.', '\\.')} \\)`, 'g'))].length === 2, "the material's own colour, the editor's tint, is on the two pictures laid over the first as it is on the first");
  ok(LAYER_SLOTS.every((s: string) => by.has(s)) && nodes.every((n) => n.updateType === 'object'), 'each picture is looked up once an object');
  for (const n of nodes) n.update({ material: mat('palace') });
  ok(LAYER_SLOTS.every((s: string) => by.get(s).value === rec('palace').pictures[s]), 'off the material three draws');
  for (const n of nodes) n.update({ material: mat('leaf') });
  ok(by.get('decal').value === rec('leaf').pictures.decal && by.get('over').value === rec('palace').pictures.over, 'and one that has no such picture leaves the last one where it is, never none');
  const { sets, ways } = D.layerNumbers();
  sets.update({ material: mat('palace') });
  ways.update({ material: mat('palace') });
  ok(sets.value === rec('palace').sets && ways.value === rec('palace').ways && !sets.groupNode?.shared, "the sets and the numbers beside them are the record's own, an object's and not the render's");
  ok(D.layersSwitch().groupNode?.name === 'render' && setLooks({ layers: false }).layers === false && (D.layersSwitch().update({}), D.layersSwitch().value === 0), "the console's switch is one number of the render's, off at a word");
  setLooks({ layers: true });
  D.layersSwitch().update({});
  ok(GPU_LOOKS.layers && D.layersSwitch().value === 1, 'and on again');
}
{
  // A picture that stops at its edge, among pictures that repeat.
  const m = mat('palace').clone();
  const from = rec('palace');
  const held = from.pictures.dirt.clone();
  held.wrapT = THREE.ClampToEdgeWrapping;
  const says = { over: { map: 0, set: 1, by: 'mask', mask: 0, maskSet: 2 }, decal: { map: 0, set: 0 }, dirt: { map: 0, set: 3 } };
  const m2 = m;
  m2.onBeforeCompile = () => {};
  m2.customProgramCacheKey = () => 'clamp';
  m2.userData = { swgLayers: surfaces.registerLayers('clamp', { ...from.pictures, dirt: held }, says) };
  adopt(m2);
  const mesh = new THREE.Mesh(wearing('palace').geometry, m2);
  const pictures = picturesOf(textOf(mesh).fragment);
  ok(m2.customProgramCacheKey().startsWith('layers:over+mask+decal+dirt1|') && pictures.length === 5 && pictures.filter((p) => p.sampler).length === 3, 'a picture that stops at its edge where the others repeat brings a sampler of its own, and its surface is keyed apart for it');
  m2.dispose();
}

// ---------------------------------------------------------------- 4. what has no layers
{
  const texture = (): THREE.DataTexture => {
    const t = new THREE.DataTexture(new Uint8Array([60, 90, 40, 255]), 1, 1);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.setAttribute('uv1', geo.getAttribute('uv').clone());
  const detailed = new THREE.MeshStandardMaterial({ map: texture() });
  detailed.userData.swgDetail = surfaces.registerDetail('wall', texture());
  const plain = new THREE.MeshStandardMaterial({ map: texture() });
  const bareCopy = (m: THREE.Material): Any => {
    // Three's own copy of the material with no look on it, for the part under test to be put on by hand.
    const lib = new (renderer.library.constructor as Any)();
    return lib.fromMaterial(m);
  };
  const withPart = (part: Any, m: THREE.Material): string => {
    const copy = bareCopy(m);
    if (part?.applies(m)) part.apply(copy, m);
    const mesh = new THREE.Mesh(geo, m);
    const fragment = fragmentOf(mesh, { material: copy });
    return `${built.vertexShader}\n${fragment}`;
  };
  const before = withPart(null, plain);
  layersWrap(plain);
  ok(!D.detailPart.applies(plain) && withPart(D.detailPart, plain) === before && !/^(detail|layers)/.test(plain.customProgramCacheKey()), 'a surface with nothing over it has no hook, no key and no line of any of this');
  applyDetail(detailed, surfaces.detailTexture(detailed.userData.swgDetail));
  layersWrap(detailed);
  const now = withPart(D.detailPart, detailed);
  ok(detailed.customProgramCacheKey().startsWith('detail|') && !detailed.customProgramCacheKey().includes('layers') && !/nodeUniform\d+ : vec4<f32>,\n\tnodeUniform\d+ : vec3<f32>,\n\tnodeUniform\d+ : f32,\n\tnodeUniform\d+ : vec/.test(now), 'a surface with a detail map alone keeps its key');
  // The program itself, against the code from before there were layers (its hash where git has no such commit).
  const old = await atBase<Any>('src/core/gpu/gpuDetail.ts', '1caf160b');
  const OLD_TEXT = '0d232deaacb9';
  const was = old ? withPart(old.detailPart, detailed) : null;
  if (was) ok(was === now && traceHash([was]) === OLD_TEXT, 'and its program, letter for letter as it was before anything could be laid over a surface');
  else ok(traceHash([now]) === OLD_TEXT, 'and its program (held to the hash of what it was before anything could be laid over a surface)');
}

// ---------------------------------------------------------------- 5. the card's limits, everything at once
{
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 40000);
  camera.position.set(100, 20, -300);
  camera.updateMatrixWorld(true);
  const fill = new THREE.DirectionalLight(0xffffff, 1);
  const sun = makeSun(renderer, scene, camera, { second: fill, maxFar: 320, mapSize: 2048, lightMargin: 400, splits: (a: number, n: number, f: number, t: number[]) => splitBreaks(a, n, f, SHADOW_SPLIT_TUNE, t) });
  const lamps = Array.from({ length: INTERIOR_LIGHT_CAP }, () => new THREE.PointLight(0xffeecc, 2, 9, 2));
  const lights = new LightsNode().setLights([sun.light, new THREE.HemisphereLight(0xffffff, 0x444444, 1), new THREE.AmbientLight(0xffffff, 0.2), fill, ...lamps] as Any);
  /** A picture filtered as a model's are: one read point by point would be given no sampler and count for less than it does in play. */
  const numbers = (): THREE.DataTexture => new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.UVMapping, THREE.RepeatWrapping, THREE.RepeatWrapping, THREE.LinearFilter, THREE.LinearMipmapLinearFilter);
  const m = mat('palace').clone();
  m.onBeforeCompile = () => {};
  m.customProgramCacheKey = () => 'all';
  m.vertexColors = true;
  m.normalMap = numbers();
  m.roughnessMap = m.metalnessMap = numbers();
  m.userData.swgDetail = surfaces.registerDetail('all', numbers());
  m.userData.swgSpec = { mode: 0, color: [1, 1, 1], power: 20 };
  // Three ways of wrapping among its layers, the most any surface of the game's has: each way brings a sampler.
  const wide = rec('palace').pictures;
  const [dirt, decal] = [wide.dirt!.clone(), wide.decal!.clone()];
  dirt.wrapT = decal.wrapS = decal.wrapT = THREE.ClampToEdgeWrapping;
  m.userData.swgLayers = surfaces.registerLayers('all', { ...wide, dirt, decal }, { over: { map: 0, set: 1, by: 'mask', mask: 0, maskSet: 2 }, decal: { map: 0, set: 0 }, dirt: { map: 0, set: 3 } });
  adopt(m);
  specWrap(m);
  const geo = wearing('palace').geometry.clone();
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 3).fill(1), 3));
  const mesh = new THREE.InstancedMesh(geo, m, 4);
  mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  mesh.receiveShadow = true;
  mesh.updateMatrixWorld(true);
  const { fragment, vertex } = textOf(mesh, { scene, camera, lights });
  const n = countBindings(fragment);
  const v = countBindings(vertex);
  const shadows = picturesOf(fragment).filter((p) => p.type === 'texture_depth_2d').length;
  ok(shadows === 3 && picturesOf(fragment).some((p) => p.type === 'texture_3d<f32>') && /nodeUniform\d+/.test(vertex), `one program holds a detail map, four layers wrapping three ways, relief, a shine, ${lamps.length} lamps, the sun's ${shadows} near maps, the clouds' shade and the hills'`);
  ok(n.smp <= 14 && n.tex <= 16 && v.smp + v.tex <= 4, `its points read ${n.tex} pictures through ${n.smp} samplers (the card's least is 16 of each, and two samplers are kept free)`);
  const places = [...vertex.slice(vertex.indexOf('@vertex')).split(') -> VaryingsStruct')[0].matchAll(/@location\( \d+ \) (\w+)/g)].map((x) => x[1]);
  const attributes = built.getAttributesArray().map((a: Any) => a.node?.attribute ?? geo.getAttribute(a.name)).filter(Boolean);
  const buffers = renderer.backend.attributeUtils.getVertexBufferLayout({ getAttributes: () => attributes });
  ok(places.length === attributes.length && ['uv', 'uv1', 'uv2', 'uv3', 'normal', 'color', 'position'].every((p) => places.includes(p)) && buffers.length <= 8, `its corners bring ${places.length} things each in ${buffers.length} buffers, of the 8 a card takes`);
  const handed = [...vertex.slice(vertex.indexOf('struct VaryingsStruct')).split('}')[0].matchAll(/@location\( \d+ \)/g)].length;
  ok(handed <= 15, `and hand ${handed} on to the points between, of the 16 a card takes`);
  // The same with every room lamp's shadow (`lampShade.ts`): one picture and one sampler more, however many lamps.
  {
    const { LAMP_SHADES } = (await import(at('core/gpu/lampShade.ts'))) as Any;
    const { LampSheet } = (await import(at('world/lamps/lampSheet.ts'))) as Any;
    const sheet = new LampSheet();
    sheet.setLamps(8);
    LAMP_SHADES.read(sheet);
    lamps.forEach((l, i) => {
      l.castShadow = true;
      (l.shadow as Any).shadowNode = LAMP_SHADES.node(i);
    });
    const all = textOf(mesh, { scene, camera, lights: new LightsNode().setLights([sun.light, new THREE.HemisphereLight(0xffffff, 0x444444, 1), new THREE.AmbientLight(0xffffff, 0.2), fill, ...lamps] as Any) });
    const s = countBindings(all.fragment);
    ok(s.smp === n.smp + 1 && s.tex === n.tex + 1 && s.smp <= 14 && s.tex <= 16, `with ${lamps.length} lamps' shadows it reads ${s.tex} pictures through ${s.smp} samplers`);
    const passed = [...all.vertex.slice(all.vertex.indexOf('struct VaryingsStruct')).split('}')[0].matchAll(/@location\( \d+ \)/g)].length;
    ok(passed === handed, 'and nothing more is handed on from its corners');
  }
  mesh.geometry.dispose();
  m.dispose();
}

// ---------------------------------------------------------------- 6. the records' life
{
  const S = new AnimatedSurfaces();
  const own = await load(glb, S);
  const m = own.get(shaderOf('palace'))!.material as THREE.MeshStandardMaterial;
  const r = S.layersOf(m) as Any;
  const gone: string[] = [];
  for (const slot of LAYER_SLOTS) r.pictures[slot]?.addEventListener('dispose', () => gone.push(slot));
  S.adopt(m);
  const copy = m.clone();
  ok(S.layersOf(copy) === r, 'a copy of a material names the record its original does');
  S.adopt(copy);
  S.adopt(copy);
  ok(r.materials.length === 2, 'each wearer is counted once');
  m.dispose();
  ok(S.layersOf(copy) === r && gone.length === 0, 'the first of them to go takes nothing');
  copy.dispose();
  ok(S.layersOf(copy) === null && gone.sort().join() === 'dirt,mask', 'and the last takes the record and the two pictures no other surface of the file reads, leaving the two others do');
  const never = own.get(shaderOf('leaf'))!.material as THREE.MeshStandardMaterial;
  S.sweep();
  ok(S.layersOf(never) === null && gone.sort().join() === 'decal,dirt,mask,over', 'a record nobody joined goes when the world is swept, and with the last of them the pictures they shared, each freed once');
}
{
  const S = new AnimatedSurfaces();
  const shared = (await load(glb, S)).get(shaderOf('two_dodge'))!.material as THREE.MeshStandardMaterial;
  const s = S.layersOf(shared) as Any;
  const kept = new Map<THREE.Texture, THREE.Texture>();
  const listed = new Set<THREE.Texture>();
  S.listed = (t: THREE.Texture) => listed.has(t);
  S.beside(shared, (t: THREE.Texture) => {
    if (listed.has(t)) return t;
    if (!kept.has(t)) {
      const one = t.clone();
      kept.set(t, one);
      listed.add(one);
    }
    return kept.get(t)!;
  });
  ok(LAYER_SLOTS.filter((x: string) => s.pictures[x]).every((x: string) => listed.has(s.pictures[x])) && s.owned.length === 0, "put on the game's list of pictures, a record reads the listed ones and frees none of them");
  let freed = 0;
  for (const t of listed) t.addEventListener('dispose', () => freed++);
  S.adopt(shared);
  shared.dispose();
  ok(freed === 0 && S.layersOf(shared) === null, 'which outlive it');
}

// ---------------------------------------------------------------- 7. borrowed, and a figure's
{
  const donor = (name: string): Any => ({ material: mat(name), skinned: false });
  const like = { of: '*', like: 'some/wall' } as Any;
  const to = new THREE.PlaneGeometry(1, 1);
  const target = new THREE.MeshStandardMaterial();
  const said = ['leaf', 'by_mask', 'two_dirt', 'plain'].map((n) => lookRefusal(target, like, donor(n), to));
  ok(/second coordinate set/.test(said[0]!) && /second coordinate set/.test(said[1]!) && /second coordinate set/.test(said[2]!) && said[3] === null, "a layered material is not lent to a geometry that has none of the sets it reads, and a plain one is");
  to.setAttribute('uv1', to.getAttribute('uv').clone());
  ok(lookRefusal(target, like, donor('leaf'), to) === null && /third/.test(lookRefusal(target, like, donor('by_mask'), to)!), 'with the second set the leaf goes, and what needs a third says so');
  const facts = factsOf(wearing('plain'));
  ok(shapeKey(mat('leaf'), facts) !== shapeKey(mat('plain'), facts) && outsideWhy(mat('leaf'), facts, 'person').includes('pictures laid over it') && !outsideWhy(mat('plain'), facts, 'person').includes('pictures laid over it'), "a figure wearing one keeps a program of its own, and is said to and why");
}
{
  const world = readFileSync(join(ROOT, 'src/world/world.ts'), 'utf8').replace(/\r\n/g, '\n');
  const [d, l, s] = ['detailWrap(m);', 'layersWrap(m);', 'specWrap(m);'].map((t) => world.indexOf(t));
  ok(d > 0 && d < l && l < s && /swgLayers/.test(world), "the world's scan of materials joins a layered one to its record and keys it, after its detail map and before its shine");
  ok(layersKind(rec('palace'), null) === 'layers:over+mask+decal+dirt', 'the kinds of the fullest surface');
}

console.log(`\nsurfaceLayers: ${checks} checks passed`);
