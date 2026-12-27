// The one answer to "how much of the sun reaches this point" on WebGPU (`src/core/gpu/sunReach.ts`) and everything that asks it: the
// game's own sun, looks, leaf cards, ground, far rings, corner shading and haze, each built into the text the card is handed by
// three's own builder (`wgslBuild.ts`), since node draws nothing.
//
//   1. the answer: what is solid is the darker of what the near maps say and what the land lets past, what is cloud is looked up at the
//      place, and a second sun is told of the land alone
//   2. what the sun lights (a wall, a leaf card, the ground of either kind, the far rings): the cloud's lookup once a pixel; each near
//      map's five soft taps once a pixel, and only inside the branch on its own range; the land's once a sun, with no sampler; without
//      shade taken, or with Shadows off, no map in the program, and the cloud and the land all the same
//   3. the corner shading takes the solid part alone and binds no cloud; the haze takes both, and binds no near map
//   4. nobody asks past it: the bake's lookups and the land's are named by the answer alone, and by nothing else of the game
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

// Three says each name met twice in one program, which is a lookup written into it twice: heard here, and none asked for at the end.
const heard: string[] = [];
const warnOf = console.warn;
console.warn = (...a: unknown[]): void => {
  if (/already in use/.test(a.join(' '))) heard.push(a.join(' '));
  else warnOf(...a);
};

/** The cloud's lookup begins here in a program's text, once a call. */
const CLOUD = /swgSunThrough\w* = 1\.0;/;
/** The land's lookup likewise, for the first sun and for the second. */
const LAND = /swgLand1Lit\w* = 1\.0;/;
const LAND2 = /swgLand2Lit\w* = 1\.0;/;
/** One tap of a near map, compared on the card. */
const TAP = /textureSampleCompare\w*\(/;
/** The branch three's cascades put on each map's own range. */
const IN_RANGE = /^if \( \( \( linearDepth >= csmX \) && \( linearDepth <= csmY \) \) \)$/;

// ---------------------------------------------------------------- 1. the answer
{
  const { Fn, float, positionView, vec3, vec4 } = TSL as Any;
  const near = float(0.5);
  const lit = sunReach(SUN_AT_FRAGMENT, near);
  ok(SUN_AT_FRAGMENT.view === positionView && lit.solid !== null && lit.cloud !== null, 'at a fragment something is said of what is solid, and the cloud is looked up');
  const air = sunReach({ offset: vec3(10, 20, 30), height: float(45) });
  const second = sunReach(SUN_AT_FRAGMENT, null, 2);
  ok(second.solid !== null && second.cloud === null, 'a second sun is told of what is solid, and no cloud: a reader writes no multiply for it');
  const program = (of: () => Any): string => {
    const m = chainMaterial('sunReach');
    m.fragmentNode = Fn(() => vec4(vec3(of()), 1))();
    return fragmentOf(chainMesh(m));
  };
  const both = program(() => air.cloud);
  const p = picturesOf(both);
  ok(p.length === 1 && p[0].type === 'texture_3d<f32>' && p[0].sampler && p[0].samples === 2, 'the cloud is one 3D picture with one sampler, read twice (the fine square and the coarse one round it)');
  ok(roadsOf(both, CLOUD).all === 1 && roadsOf(both, /textureSample\w*\(/).under.every((u) => u.length > 0), 'and read only under a branch: where no cloud is drawn the answer is 1 and no picture is touched');
  const solid = program(() => lit.solid);
  ok(!solid.includes('swgSunThrough'), "a reader that takes the solid part alone has nothing of the cloud's in its program");
  ok(/min\( 0\.5, \w+ \)/.test(solid) && roadsOf(solid, LAND).most === 1 && !LAND2.test(solid), 'what is solid is the darker of what the near maps were found to say and what the land lets past, never the two multiplied');
  const alone = program(() => air.solid);
  ok(!/min\( 0\.5/.test(alone) && roadsOf(alone, LAND).most === 1, 'and the land alone where no near map is looked up');
  for (const text of [solid, alone]) {
    const land = picturesOf(text);
    ok(land.length === 1 && land[0].type === 'texture_2d_array<u32>' && !land[0].sampler, 'the land is one picture of whole numbers with no sampler');
  }
  const other = program(() => second.solid);
  ok(roadsOf(other, LAND2).most === 1 && !LAND.test(other), "a second sun is told of the land from its own direction, and of nothing of the first's");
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
/** The light that is a world's second sun by day and its plain fill else. */
const fill = new THREE.DirectionalLight(0xffffff, 1);
const sun = makeSun(renderer, scene, camera, { second: fill, maxFar: 320, mapSize: 2048, lightMargin: 400, splits: (a: number, n: number, f: number, t: number[]) => splitBreaks(a, n, f, SHADOW_SPLIT_TUNE, t) });
const lights = (): Any => new LightsNode().setLights([sun.light, new THREE.HemisphereLight(0xffffff, 0x444444, 1), fill]);
const under = lights();
/** The fragment stage a thing is drawn with under that sun: a stand-in of the game's (the ground, the rings) over a classic material, as the game puts it on its meshes. */
const lit = (geometry: THREE.BufferGeometry, material: Any, takesShade = true, by: Any = under): string => {
  const mesh = new THREE.Mesh(geometry, material.isNodeMaterial ? new THREE.MeshStandardMaterial() : material);
  mesh.receiveShadow = takesShade;
  mesh.updateMatrixWorld(true);
  return fragmentOf(mesh, { scene, camera, lights: by, material: material.isNodeMaterial ? material : renderer.library.fromMaterial(material) });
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
  ok(CLOUD_SUN_LIGHT.light === sun.light && sun.light.shadow.shadowNode === sun.node, "the sun's light carries the cascades' own node as its shadow, which the light's node hands to the answer");
  const tiles = makeGroundTileUniforms();
  const c = card();
  const shaded: [string, string][] = [
    ['a wall', lit(box, wall())],
    ['a leaf card', lit(c.geometry, c.material)],
    ["the ground's tiles", lit(land(), groundTilesNode(tiles))],
    ['the ground by families', lit(land(), groundFamiliesNode({ texture: new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1), layerOf: new Float32Array(4), sizeOf: new Float32Array(4).fill(1), normals: null, normalScale: { value: 1 }, glossScale: { value: 1 } }))],
    ['the far rings', lit(land(), ringNode(makeRingUniforms(), tiles))],
  ];
  // The game's own switch is the renderer's, thrown while only things in shade have been drawn: three keeps the maps' node over maps nobody
  // draws any more. Built here, before anything that takes no shade is: three has one node a light, and what it was first asked for stays.
  const again = (): string[] => {
    const leaf = card();
    return [lit(box, wall()), lit(leaf.geometry, leaf.material), lit(land(), ringNode(makeRingUniforms(), tiles))];
  };
  renderer.shadowMap.enabled = false;
  const shadowsOff = again();
  renderer.shadowMap.enabled = true;
  const shadowsOn = again();
  for (const [what, text] of shaded) {
    const pictures = picturesOf(text);
    const maps = pictures.filter((p) => p.type === 'texture_depth_2d');
    const cloud = pictures.filter((p) => p.type === 'texture_3d<f32>');
    ok(maps.length === 3 && maps.every((m) => m.sampler) && cloud.length === 1 && cloud[0].sampler, `${what}: three near maps and one picture of the cloud, a sampler each`);
    ok(roadsOf(text, CLOUD).most === 1, `${what}: the cloud is looked up once a pixel, whatever road it takes`);
    const whole = pictures.filter((p) => p.type === 'texture_2d_array<u32>');
    ok(whole.length === 1 && !whole[0].sampler && roadsOf(text, LAND).most === 1 && roadsOf(text, LAND2).most === 1, `${what}: the land is asked once for each sun, of one picture with no sampler`);
    const each = maps.map((m) => roadsOf(text, new RegExp(`textureSampleCompare\\w*\\( ${m.name}\\b`)));
    ok(each.every((r) => r.most === 5), `${what}: each near map's five soft taps are taken once a pixel, whatever road it takes`);
    ok(each.every((r) => r.under.every((heads) => heads.filter((h) => IN_RANGE.test(h)).length === 1)), `${what}: and every one under the branch on that map's own range, so past the maps' reach none is read`);
  }
  // The height each place is asked for at: its own, or the ground read there just before, on the same road (read under another branch, it
  // would be nought here), and beside either only what the light climbs over the way the reader stands off.
  const asked = (text: string): string[] => [1, 2].flatMap((sun) => [...text.matchAll(new RegExp(`swgLand${sun}At = \\( (.*) \\+ \\( swgLand${sun}Rise \\* 1\\.5 \\) \\);`, 'g'))].map((m) => {
    const since = text.slice(text.slice(0, m.index).lastIndexOf(`swgLand${sun}OnFar = `), m.index);
    const taps = [...since.matchAll(/^(\t*)(nodeVar\d+) = textureLoad\( \w+, vec2<i32>\(/gm)];
    const level = /(?:^|\n)(\t*)$/.exec(text.slice(0, m.index))![1];
    if (taps.length === 4 && taps.every((t) => t[1] === level && m[1].includes(t[2])) && since.includes('vRingRaw.x') && !/positionView|cameraViewMatrix/.test(m[1])) return 'the ground read there';
    return taps.length === 0 && /landEye\.x/.test(m[1]) && !/abs\(|vRing/.test(m[1]) ? 'its own' : `neither: ${m[1]}`;
  }));
  const heights = shaded.map(([what, text]) => [what, ...asked(text)]);
  ok(heights.every(([what, ...how]) => how.length >= 2 && how.every((q) => q === (what === 'the far rings' ? 'the ground read there' : 'its own'))), `the far rings ask the land by the ground itself, read where they stand, and never by the height they are drawn at; everything else by its own height, lifted by nothing (${heights.map((q) => q.join(': ')).join('; ')})`);
  // What the last two checks catch: the same taps with the branches taken off them, and the same taps written after a branch as well.
  const open = shaded[0][1].replaceAll('if ( ( ( linearDepth >= csmX ) && ( linearDepth <= csmY ) ) )', '');
  ok(open !== shaded[0][1] && !roadsOf(open, TAP).under.some((heads) => heads.some((h) => IN_RANGE.test(h))), 'the check catches a map read whatever the distance');
  const line = /\n[^\n]*textureSampleCompare\w*\([^\n]*/.exec(shaded[0][1])![0];
  const twice = shaded[0][1].replace(/\n\s*directDiffuse = vec3/, (s) => `${line}${s}`);
  ok(roadsOf(twice, TAP).most === roadsOf(shaded[0][1], TAP).most + 1, 'and a tap taken again further on');

  const bare = (text: string): boolean => !/texture_depth_2d|sampler_comparison/.test(text) && roadsOf(text, CLOUD).most === 1 && roadsOf(text, LAND).most === 1 && roadsOf(text, LAND2).most === 1;
  const c2 = card();
  const plain: [string, string][] = [
    ['a wall', lit(box, wall(), false)],
    ['a leaf card', lit(c2.geometry, c2.material, false)],
    ['the far rings', lit(land(), ringNode(makeRingUniforms(), tiles), false)],
  ];
  ok(plain.every(([, text]) => bare(text)), 'a wall, a leaf card and the far rings that take no shade have no near map and no compared sampler in their programs, and are under the clouds and behind the hills all the same');
  // How far into the view a place stands, under nought where no near map is asked: the land then tells it of its close blockers too.
  const told = (text: string, sun: 1 | 2): boolean => {
    const depth = [...text.slice(0, text.search(new RegExp(`swgLand${sun}Near\\w* = `))).matchAll(/smoothstep\( \S*landJoin\.x, \S*landJoin\.y, (.+) \);/g)].at(-1)![1].replaceAll(' ', '');
    return depth === '-1.0' || depth === '(-1.0)';
  };
  ok(plain.every(([, text]) => told(text, 1) && told(text, 2)) && shaded.every(([, text]) => !told(text, 1) && told(text, 2)), 'with no near map asked, of the first sun by a thing that takes no shade and of the second by anything, the land tells of what stands close as well');
  ok(shadowsOff.every((text) => bare(text) && told(text, 1) && told(text, 2)), 'with Shadows switched off, after they were on, a wall, a leaf card and the far rings read no near map either, and are under the clouds and behind the hills all the same');
  ok(shadowsOn.every((text) => picturesOf(text).filter((p) => p.type === 'texture_depth_2d').length === 3 && !told(text, 1)), 'and with Shadows on again each reads its three near maps as before');
  sun.light.castShadow = false;
  ok(bare(lit(box, wall(), true, lights())), 'under a sun that casts none likewise');
  sun.light.castShadow = true;
  // The leaf cards' own sum takes the sun's colour with the solid part on it where no near map is asked, and without where one is, the sum's
  // shadow holding it there: laid on neither, a card that takes no shade stood in full sun behind a hill.
  const leafSun = (text: string): string => {
    const name = [...text.matchAll(/swgSunColour = (\w+);/g)].at(-1)![1];
    return new RegExp(`\\n[^\\n]*\\b${name}\\b[^\\n=]*= ([^\\n]+)`).exec(text)![1];
  };
  ok(/swgLand1Lit/.test(leafSun(plain[1][1])) && !/swgLand1Lit|textureSampleCompare/.test(leafSun(shaded[1][1])), "a leaf card's own sum has the hills' shade once: on the sun's colour where it takes no shade, in the sum's shadow where it does");
}

// ---------------------------------------------------------------- 3. the corner shading and the haze
{
  const pass = new SsaoPass({ hasProduct: () => false, createRegionTarget: () => new THREE.WebGLRenderTarget(1, 1) } as never) as Any;
  singleSampled(pass.noShadow);
  for (const full of [false, true]) {
    const text = fragmentOf(gtaoGraph({ gU: pass.gU, bU: pass.bU, aU: pass.aU, pU: pass.pU }, full, true, THREE.FloatType).mesh);
    const size = full ? 'full' : 'half';
    ok(/swgAoSkyD = \( \( [\w.]+ \* \w+ \) \* min\( swgAoSun, swgLand1Lit\w* \) \);/.test(text), `the corner shading at ${size} size: the sunlit share is the sun's times the solid part of the answer, the darker of the near maps as it reads them and the land`);
    ok(!/texture_3d|swgSunThrough/.test(text) && roadsOf(text, LAND).most === 1 && roadsOf(text, LAND2).most === 1, `the corner shading at ${size} size binds nothing of the cloud's, and asks the land once for each sun`);
    ok(/swgAoSkyI = \( swgAoSkyI \+ \( \( [\w.]+ \* \w+ \) \* swgLand2Lit\w* \) \);/.test(text), `the corner shading at ${size} size: the fill, a world's second sun, comes as far as the land lets it past`);
  }
  const haze = computeOf(makeAirTables(renderer, worldRecord('tatooine')).hazeLight);
  const pictures = picturesOf(haze);
  const whole = pictures.filter((p) => p.type === 'texture_2d_array<u32>');
  ok(pictures.filter((p) => p.type === 'texture_3d<f32>').length === 1 && whole.length === 1 && !whole[0].sampler && !/texture_depth/.test(haze), "the haze binds the cloud's one picture and the land's, which has no sampler, and no near map");
  ok(roadsOf(haze, LAND).all === 1 && roadsOf(haze, LAND2).all === 1, 'and asks the land once a sample for each sun');
  const asks = roadsOf(haze, CLOUD);
  ok(asks.all === 1 && asks.most === 1 && [...haze.matchAll(/textureSample\w*\(/g)].length === 11, 'the haze asks for the cloud once a sample (its two lookups, beside the two slow tables once a light, the murk\'s two pictures once and the trial\'s banks once: eleven in all)');
  const whose = (word: string): string => [...haze.matchAll(new RegExp(`(\\w+)\\.([xyzw]) \\* \\( 1\\.0 - ${word} \\)`, 'g'))].map((m) => m[2]).sort().join('');
  ok(whose('airHCs') === 'wz' && whose('airHLs') === 'xy' && whose('airHLs2') === 'w', 'and what it is told dims the sun and the moon, each by its own share of the cloud\'s answer and of the land\'s, told once a frame; the second sun is told of the land alone');
}

// ---------------------------------------------------------------- 4. nobody asks past it
{
  const files = (readdirSync(join(ROOT, 'src'), { recursive: true }) as string[]).filter((f) => f.endsWith('.ts'));
  const said = new Map(files.map((f) => [f, readFileSync(join(ROOT, 'src', f), 'utf8')]));
  const named = files.filter((f) => /import [^;]*\b(?:cloudSunNode|cloudSunAtViewNode)\b/.test(said.get(f)!)).map((f) => relative('.', f).replace(/\\/g, '/')).sort();
  ok(named.join() === 'core/gpu/sunReach.ts,sky/clouds/cloudGlowGpu.ts', `the cloud's part is asked of the bake by the one answer, and by the clouds' own picture for a ship's shade on them, which no hill has a part in (${named.join(', ')})`);
  const land = files.filter((f) => /import [^;]*\b(?:landSunNode|landSunAtViewNode)\b/.test(said.get(f)!)).map((f) => f.replace(/\\/g, '/'));
  ok(land.join() === 'core/gpu/sunReach.ts', `and the land's likewise (${land.join(', ')})`);
  const asking = files.filter((f) => /import [^;]*\bsunReach\b/.test(said.get(f)!)).map((f) => f.replace(/\\/g, '/')).sort();
  ok(asking.join() === ['core/gpu/cloudSunLight.ts', 'core/gpu/gpuCard.ts', 'core/gpu/gpuSsao.ts', 'sky/air/airTables.ts'].join(), `and asked by what lights and shades (${asking.join(', ')})`);
}

console.warn = warnOf;
ok(heard.length === 0, `no program built here writes one name twice (${heard.length ? heard[0].slice(0, 160) : 'none heard'})`);

console.log(`\nsunReach: ${checks} checks passed`);
