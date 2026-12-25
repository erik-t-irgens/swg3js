// The one answer to "how much of the sun reaches this point" on WebGPU (`src/core/gpu/sunReach.ts`) and everything that asks it: the
// game's own sun, looks, leaf cards, ground, far rings, corner shading and haze, each built into the text the card is handed by
// three's own builder (`wgslBuild.ts`), since node draws nothing.
//
//   1. the answer: what is solid as it was handed in, what is cloud looked up at the place, a part with nothing to say null, and a
//      second sun let through whole
//   2. what the sun lights (a wall, a leaf card, the ground of either kind, the far rings): the cloud's lookup once a pixel; each near
//      map's five soft taps once a pixel, and only inside the branch on its own range; without shade taken, or with Shadows off,
//      no map in the program and the cloud all the same
//   3. the corner shading takes the solid part alone and binds no cloud; the haze takes the cloud's and binds no near map
//   4. nobody asks past it: the bake's lookups are named by the answer alone, and by nothing else of the game
//
// Run: node tools/swg/tests/sunReach.test.ts
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { LightsNode } from 'three/webgpu';
import * as TSL from 'three/tsl';
import { computeOf, fragmentOf, picturesOf, roadsOf, textRenderer } from './wgslBuild.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
// Some of what is built names its neighbours without an extension or carries parameter properties: `src/` is loaded through the
// repository's own TypeScript, as `liveSlots.test.ts` does.
register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
const at = (p: string): string => pathToFileURL(join(ROOT, 'src', p)).href;
const { SUN_AT_FRAGMENT, sunReach } = await import(at('core/gpu/sunReach.ts'));
const { CLOUD_SUN_LIGHT } = await import(at('core/gpu/cloudSunLight.ts'));
const { makeSun } = await import(at('core/gpu/sun.ts'));
const { installLooks, LOOK_PARTS } = await import(at('core/gpu/looks.ts'));
const { lightHoldPart } = await import(at('core/gpu/gpuLightHold.ts'));
const { cardPart } = await import(at('core/gpu/gpuCard.ts'));
const { groundFamiliesNode, groundTilesNode, ringNode } = await import(at('core/gpu/gpuGround.ts'));
const { gtaoGraph, singleSampled } = await import(at('core/gpu/gpuSsao.ts'));
const { chainMaterial, chainMesh } = await import(at('core/gpu/gpuChain.ts'));
const { SsaoPass } = await import(at('core/fx/ssao.ts'));
const { applyCard, prepareCardModel } = await import(at('world/cardRule.ts'));
const { makeGroundTileUniforms } = await import(at('world/terrainTextures.ts'));
const { makeRingUniforms } = await import(at('world/horizon/horizonRings.ts'));
const { SHADOW_SPLIT_TUNE, splitBreaks } = await import(at('world/shadowSplits.ts'));
const { makeAirTables } = await import(at('sky/air/airTables.ts'));
const { worldRecord } = await import(at('sky/air/airParams.ts'));

let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};

// Three says each name met twice in one program (the haze asks at five places in its text): its own words are not this suite's.
const said = console.warn;
const quiet = <T>(f: () => T): T => {
  console.warn = () => {};
  try {
    return f();
  } finally {
    console.warn = said;
  }
};

/** The cloud's lookup begins here in a program's text, once a call. */
const CLOUD = /swgSunThrough\w* = 1\.0;/;
/** One tap of a near map, compared on the card. */
const TAP = /textureSampleCompare\w*\(/;
/** The branch three's cascades put on each map's own range. */
const IN_RANGE = /^if \( \( \( linearDepth >= csmX \) && \( linearDepth <= csmY \) \) \)$/;

// ---------------------------------------------------------------- 1. the answer
{
  const { Fn, float, positionView, vec3, vec4 } = TSL as Any;
  const near = float(0.5);
  const lit = sunReach(SUN_AT_FRAGMENT, near);
  ok(SUN_AT_FRAGMENT.view === positionView && lit.solid === near && lit.cloud !== null, 'at a fragment: what is solid is what the near maps were found to say, as it was handed in, and the cloud is looked up');
  const air = sunReach({ offset: vec3(10, 20, 30), height: float(45) });
  ok(air.solid === null && air.cloud !== null, 'a sample that looks up no near map has nothing solid said of it, and the cloud is looked up at its place');
  const second = sunReach(SUN_AT_FRAGMENT, near, 2);
  ok(second.solid === null && second.cloud === null, 'a second sun is let through whole: nothing solid, no cloud, and a reader writes no multiply for either');
  const program = (of: () => Any): string => {
    const m = chainMaterial('sunReach');
    m.fragmentNode = Fn(() => vec4(vec3(of()), 1))();
    return quiet(() => fragmentOf(chainMesh(m)));
  };
  const both = program(() => air.cloud);
  const p = picturesOf(both);
  ok(p.length === 1 && p[0].type === 'texture_3d<f32>' && p[0].sampler && p[0].samples === 2, 'the cloud is one 3D picture with one sampler, read twice (the fine square and the coarse one round it)');
  ok(roadsOf(both, CLOUD).all === 1 && roadsOf(both, /textureSample\w*\(/).under.every((u) => u.length > 0), 'and read only under a branch: where no cloud is drawn the answer is 1 and no picture is touched');
  ok(!program(() => lit.solid).includes('swgSunThrough'), "a reader that takes the solid part alone has nothing of the cloud's in its program");
}

// ---------------------------------------------------------------- the game's own sun, over a scene
const renderer = textRenderer();
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
LOOK_PARTS.push(lightHoldPart, cardPart);
installLooks(renderer);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 40000);
camera.position.set(100, 20, -300);
camera.updateMatrixWorld(true);
const sun = makeSun(renderer, scene, camera, { maxFar: 320, mapSize: 2048, lightMargin: 400, splits: (a: number, n: number, f: number, t: number[]) => splitBreaks(a, n, f, SHADOW_SPLIT_TUNE, t) });
const lights = (): Any => new LightsNode().setLights([sun.light, new THREE.HemisphereLight(0xffffff, 0x444444, 1), new THREE.DirectionalLight(0xffffff, 1)]);
const under = lights();
/** The fragment stage a thing is drawn with under that sun. */
const lit = (geometry: THREE.BufferGeometry, material: Any, takesShade = true, by: Any = under): string => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = takesShade;
  mesh.updateMatrixWorld(true);
  return quiet(() => fragmentOf(mesh, { scene, camera, lights: by, material: material.isNodeMaterial ? material : renderer.library.fromMaterial(material) }));
};
const texel = (): THREE.DataTexture => new THREE.DataTexture(new Uint8Array([60, 90, 40, 255]), 1, 1);
const box = new THREE.BoxGeometry(2, 2, 2);
const wall = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ map: texel() });
const card = (): { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial } => {
  const material = new THREE.MeshStandardMaterial({ map: texel(), roughness: 1, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide });
  material.userData.swgCard = { blend: false, emissive: [0, 0, 0] };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  const model = new THREE.Group();
  model.add(mesh);
  prepareCardModel([model], { flora: true, count: false });
  applyCard(material);
  return { geometry: mesh.geometry, material };
};
const land = (): THREE.BufferGeometry => {
  const g = new THREE.PlaneGeometry(4, 4, 2, 2);
  const n = g.attributes.position.count;
  for (const [name, size] of [['aGroundLayers', 4], ['aGroundBlend', 4], ['aGroundTint', 3], ['aRing', 4], ['aFamily', 3], ['aBary', 3]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * size), size));
  return g;
};

// ---------------------------------------------------------------- 2. what the sun lights
{
  ok(CLOUD_SUN_LIGHT.light === sun.light && sun.light.shadow.shadowNode === sun.node, "the sun's light carries the answer's solid part as its shadow, which is the cascades' own node");
  const tiles = makeGroundTileUniforms();
  const c = card();
  const shaded: [string, string][] = [
    ['a wall', lit(box, wall())],
    ['a leaf card', lit(c.geometry, c.material)],
    ["the ground's tiles", lit(land(), groundTilesNode(tiles))],
    ['the ground by families', lit(land(), groundFamiliesNode({ texture: new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1), layerOf: new Float32Array(4), sizeOf: new Float32Array(4).fill(1), normals: null, normalScale: { value: 1 }, glossScale: { value: 1 } }))],
    ['the far rings', lit(land(), ringNode(makeRingUniforms(), tiles))],
  ];
  for (const [what, text] of shaded) {
    const pictures = picturesOf(text);
    const maps = pictures.filter((p) => p.type === 'texture_depth_2d');
    const cloud = pictures.filter((p) => p.type === 'texture_3d<f32>');
    ok(maps.length === 3 && maps.every((m) => m.sampler) && cloud.length === 1 && cloud[0].sampler, `${what}: three near maps and one picture of the cloud, a sampler each`);
    ok(roadsOf(text, CLOUD).most === 1, `${what}: the cloud is looked up once a pixel, whatever road it takes`);
    const each = maps.map((m) => roadsOf(text, new RegExp(`textureSampleCompare\\w*\\( ${m.name}\\b`)));
    ok(each.every((r) => r.most === 5), `${what}: each near map's five soft taps are taken once a pixel, whatever road it takes`);
    ok(each.every((r) => r.under.every((heads) => heads.filter((h) => IN_RANGE.test(h)).length === 1)), `${what}: and every one under the branch on that map's own range, so past the maps' reach none is read`);
  }
  // What the last two checks catch: the same taps with the branches taken off them, and the same taps written after a branch as well.
  const open = shaded[0][1].replaceAll('if ( ( ( linearDepth >= csmX ) && ( linearDepth <= csmY ) ) )', '');
  ok(open !== shaded[0][1] && !roadsOf(open, TAP).under.some((heads) => heads.some((h) => IN_RANGE.test(h))), 'the check catches a map read whatever the distance');
  const line = /\n[^\n]*textureSampleCompare\w*\([^\n]*/.exec(shaded[0][1])![0];
  const twice = shaded[0][1].replace(/\n\s*directDiffuse = vec3/, (s) => `${line}${s}`);
  ok(roadsOf(twice, TAP).most === roadsOf(shaded[0][1], TAP).most + 1, 'and a tap taken again further on');

  const bare = (text: string): boolean => !/texture_depth_2d|sampler_comparison/.test(text) && roadsOf(text, CLOUD).most === 1;
  const c2 = card();
  ok(bare(lit(box, wall(), false)) && bare(lit(c2.geometry, c2.material, false)), 'a wall and a leaf card that take no shade have no near map in their programs, and are under the clouds all the same');
  sun.light.castShadow = false;
  ok(bare(lit(box, wall(), true, lights())), 'with Shadows switched off likewise');
  sun.light.castShadow = true;
}

// ---------------------------------------------------------------- 3. the corner shading and the haze
{
  const pass = new SsaoPass({ hasProduct: () => false, createRegionTarget: () => new THREE.WebGLRenderTarget(1, 1) } as never) as Any;
  singleSampled(pass.noShadow);
  for (const full of [false, true]) {
    const text = quiet(() => fragmentOf(gtaoGraph({ gU: pass.gU, bU: pass.bU, aU: pass.aU, pU: pass.pU }, full, true, THREE.FloatType).mesh));
    const size = full ? 'full' : 'half';
    ok(/swgAoSkyD = \( \( [\w.]+ \* \w+ \) \* swgAoSun \);/.test(text), `the corner shading at ${size} size: the sunlit share is the sun's times the solid part of the answer, the near maps as it reads them`);
    ok(!/texture_3d|swgSunThrough/.test(text), `the corner shading at ${size} size binds nothing of the cloud's`);
  }
  const haze = quiet(() => computeOf(makeAirTables(renderer, worldRecord('tatooine')).hazeNode));
  const pictures = picturesOf(haze);
  ok(pictures.filter((p) => p.type === 'texture_3d<f32>').length === 1 && !/texture_depth/.test(haze), "the haze binds the cloud's one picture and no near map");
  const asks = roadsOf(haze, CLOUD);
  ok(asks.all === 5 && asks.most === 4, 'the haze asks for the cloud once a sample, or at four places round it with its blur switched on, never both');
  ok([...haze.matchAll(/= airHCs;/g)].length === 2, 'and what it is told dims two of its three lights, the sun and the moon, whichever the clouds are lit by: the second sun comes through whole');
}

// ---------------------------------------------------------------- 4. nobody asks past it
{
  const files = (readdirSync(join(ROOT, 'src'), { recursive: true }) as string[]).filter((f) => f.endsWith('.ts'));
  const named = files.filter((f) => /import [^;]*\b(?:cloudSunNode|cloudSunAtViewNode)\b/.test(readFileSync(join(ROOT, 'src', f), 'utf8'))).map((f) => relative('.', f).replace(/\\/g, '/'));
  ok(named.length === 1 && named[0] === 'core/gpu/sunReach.ts', `the cloud's part is asked of the bake by the one answer alone (${named.join(', ')})`);
  const asking = files.filter((f) => /import [^;]*\bsunReach\b/.test(readFileSync(join(ROOT, 'src', f), 'utf8'))).map((f) => f.replace(/\\/g, '/')).sort();
  ok(asking.join() === ['core/gpu/cloudSunLight.ts', 'core/gpu/gpuCard.ts', 'core/gpu/gpuSsao.ts', 'core/gpu/sun.ts', 'sky/air/airTables.ts'].join(), `and asked by what lights and shades (${asking.join(', ')})`);
}

console.log(`\nsunReach: ${checks} checks passed`);
