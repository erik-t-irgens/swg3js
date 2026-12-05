// The Death Star wave: the importer's pieces on made-up inputs, the shipped model as committed, the drawing's pure rules, the
// drawing itself over a stand-in model and renderer (its card hung, the held card stood down and back, a model that does not
// load leaving SWG's picture), and the world's wiring, pinned as the files' text.
//
// Run: node tools/swg/tests/deathStar.test.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let checks = 0;
const ok = (cond: unknown, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const text = (rel: string) => readFileSync(`${root}${rel}`, 'utf8');

const IMP = (await import('../../deathstar/importer.mjs')) as Any;
const PNG = (await import('../../deathstar/png.mjs')) as Any;
const MATH = await import('../../../src/sky/bodies/modelBodyMath.ts');
const { ModelBodies } = await import('../../../src/sky/bodies/modelBody.ts');
const { BodyCardState } = await import('../../../src/sky/bodies/skyBody.ts');

// ---------------------------------------------------------------- 1. the importer's pieces
{
  // PNG: every channel count back to its bytes, and the same bytes for the same pixels
  for (const c of [1, 2, 3, 4]) {
    const w = 37;
    const h = 11;
    const px = new Uint8Array(w * h * c);
    for (let i = 0; i < px.length; i++) px[i] = (i * 2654435761) >>> 24;
    const a = PNG.writePng(w, h, c, px);
    const b = PNG.writePng(w, h, c, px);
    const back = PNG.readPng(a);
    ok(back.width === w && back.height === h && back.channels === c && Buffer.from(back.data).equals(Buffer.from(px)), `a ${c}-channel PNG reads back to its own bytes`);
    ok(a.equals(b), `the same ${c}-channel pixels write the same bytes`);
  }
}
{
  // the OBJ: two objects by their names, quads split, at radius 1, v turned to glTF's, the winding against the normals
  const obj = ['v 100 0 0', 'v 0 100 0', 'v 0 0 100', 'v 0 0 -100', 'vt 0 0', 'vt 1 0', 'vt 1 1', 'vt 0 1', 'vn 0.577 0.577 0.577', 'o DS1', 'usemtl DS2', 'f 1/1/1 2/2/1 3/3/1', 'o inside', 'usemtl inside', 'f 1/1/1 2/2/1 3/3/1 4/4/1'].join('\n');
  const o = IMP.readObj(obj);
  ok(o.outside && o.inside, 'the OBJ reads into the outside (DS1 under DS2) and the inside');
  ok(o.outside.indices.length === 3 && o.inside.indices.length === 6, 'a triangle stays one, a quad becomes two');
  ok(o.outside.positions[0] === 1 && o.outside.uvs[1] === 1 && o.outside.uvs[5] === 0, 'positions at radius 1 (the source is 100), v from the picture\'s top');
  ok(o.outside.windingAgrees === 1, "a face turned counter-clockwise about its normal counts as agreeing");
}
{
  // the normal map's green: a height field's slopes written both ways round, each read as what it is
  const W = 128;
  const make = (dx: boolean) => {
    const d = new Uint8Array(W * W * 3);
    for (let y = 0; y < W; y++)
      for (let x = 0; x < W; x++) {
        // h = sin(x/7) sin(y/9): its slopes along x and down the rows
        const hx = (Math.cos(x / 7) / 7) * Math.sin(y / 9) * 6;
        const hy = Math.sin(x / 7) * (Math.cos(y / 9) / 9) * 6;
        let nx = -hx;
        let ny = dx ? -hy : hy;
        const l = Math.sqrt(nx * nx + ny * ny + 1);
        nx /= l;
        ny /= l;
        const i = (y * W + x) * 3;
        d[i] = Math.round((nx + 1) * 127.5);
        d[i + 1] = Math.round((ny + 1) * 127.5);
        d[i + 2] = Math.round((1 / l + 1) * 127.5);
      }
    return { width: W, height: W, channels: 3, data: d };
  };
  ok(IMP.normalConvention(make(false), 1).convention === 'opengl', "a map whose green runs up the picture reads as OpenGL's (glTF's)");
  ok(IMP.normalConvention(make(true), 1).convention === 'directx', "a map whose green runs down it reads as DirectX's");
}
{
  // the shell by direction: a sphere whose coordinates are its longitude and latitude, cut open round +X, reads its cut there
  const geo = new THREE.SphereGeometry(1, 48, 24);
  const pos = geo.getAttribute('position').array as Float32Array;
  const n = pos.length / 3;
  const uvs = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = pos[3 * i];
    const y = pos[3 * i + 1];
    const z = pos[3 * i + 2];
    uvs[2 * i] = Math.atan2(x, z) / (2 * Math.PI) + 0.5;
    uvs[2 * i + 1] = 0.5 - Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI;
  }
  const opa = { width: 64, height: 32, channels: 1, data: new Uint8Array(64 * 32).fill(255) };
  // the hole: longitude 60 to 120 degrees, latitude -20 to 20 (round +X, a little south of nothing)
  for (let r = 0; r < 32; r++)
    for (let c = 0; c < 64; c++) {
      const lon = ((c + 0.5) / 64 - 0.5) * 360;
      const lat = 90 - ((r + 0.5) / 32) * 180;
      if (lon > 60 && lon < 120 && Math.abs(lat) < 20) opa.data[r * 64 + c] = 0;
    }
  const idx = geo.getIndex()!.array;
  const mesh = { positions: pos, uvs, indices: idx };
  const cover = IMP.coverByDirection(mesh, opa, 128, 64);
  const at = (lonDeg: number, latDeg: number) => cover.data[Math.floor((0.5 - latDeg / 180) * 64) * 128 + Math.floor((lonDeg / 360 + 0.5) * 128)];
  ok(at(90, 0) < 30 && at(-90, 0) > 225 && at(0, 60) > 225, 'the cover picture holds the cut where the shell is cut (+X) and the hull elsewhere');
  const u = IMP.unbuiltOf(cover);
  ok(u.dir[0] > 0.98 && Math.abs(u.share - 0.09) < 0.03, `the unbuilt side's middle is +X (${u.dir.map((v: number) => v.toFixed(3))}) and its share the hole's (${u.share.toFixed(3)})`);
  // a dent: the dish's middle where the corners sink
  const dent = new Float32Array(pos);
  for (let i = 0; i < n; i++) if (dent[3 * i + 2] > 0.95) for (let k = 0; k < 3; k++) dent[3 * i + k] *= 0.9;
  const dish = IMP.dishOf({ positions: dent });
  ok(dish.dir[2] > 0.99 && Math.abs(dish.deepest - 0.9) < 1e-6, 'the dish is where the shell sinks (+Z), its bowl a tenth deep');
}
{
  // the GLB: its header, its JSON, its pictures beside it by name, the same bytes again
  const tri = { name: 't', positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), uvs: new Float32Array([0, 0, 1, 0, 0, 1]), indices: new Uint16Array([0, 1, 2]) };
  const glb = IMP.buildGlb([tri], [{ name: 'm' }], ['a.png'], { dish: [1, 0, 0] });
  const again = IMP.buildGlb([tri], [{ name: 'm' }], ['a.png'], { dish: [1, 0, 0] });
  ok(glb.toString('latin1', 0, 4) === 'glTF' && glb.readUInt32LE(4) === 2 && glb.readUInt32LE(8) === glb.length, 'a GLB of version 2 whose length is its own');
  const jl = glb.readUInt32LE(12);
  const json = JSON.parse(glb.toString('utf8', 20, 20 + jl));
  ok(json.images[0].uri === 'a.png' && json.meshes[0].primitives[0].indices !== undefined && json.scenes[0].extras.dish[0] === 1 && json.accessors[0].max[0] === 1, 'its JSON names the picture by its file, the indices, the scene\'s numbers and the bounds');
  ok(glb.equals(again), 'the same meshes write the same bytes');
  const credits = IMP.creditsText({ 'DS2+OBJ.obj': 'ab' }, { outside: 2048, inside: 1024 }, { meshes: { outside: { triangles: 1 }, inside: { triangles: 2 } } });
  ok(/MetaBallStudios/.test(credits) && /4031414/.test(credits) && /2022-10-04/.test(credits) && /Royalty Free/.test(credits) && /29 November 2026/.test(credits) && /cgtrader\.com/.test(credits) && /`DS2\+OBJ\.obj`: `ab`/.test(credits), 'the credits name the model, its maker, the listing, the licence, the purchase and each file read by its hash');
}

// ---------------------------------------------------------------- 2. the shipped model as committed
const PACK = `${root}public/models/death-star-2/`;
let shippedDish: number[] | null = null;
{
  ok(existsSync(`${PACK}death-star-2.glb`) && existsSync(`${PACK}CREDITS.md`), 'the shipped folder holds the GLB and its credits');
  const glb = readFileSync(`${PACK}death-star-2.glb`);
  const json = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  ok(json.meshes.map((m: Any) => m.name).join() === 'outside,inside' && json.materials.length === 2, 'its two meshes and their materials');
  let largest = 0;
  for (const im of json.images) {
    ok(existsSync(`${PACK}${im.uri}`), `its picture ${im.uri} is beside it`);
    const b = readFileSync(`${PACK}${im.uri}`);
    largest = Math.max(largest, b.readUInt32BE(16), b.readUInt32BE(20));
  }
  ok(largest <= 1024, `no picture past 1024, the owner's choice (the bought maps are 8192 and 4096): the largest ${largest}`);
  const x = json.scenes[0].extras;
  shippedDish = x.dish;
  ok(Array.isArray(x.dish) && Array.isArray(x.unbuilt) && existsSync(`${PACK}${x.cover}`), "its scene carries the dish's and the unbuilt side's middles and names the cover picture beside it");
  const credits = readFileSync(`${PACK}CREDITS.md`, 'utf8');
  ok(/MetaBallStudios/.test(credits) && /Royalty Free/.test(credits) && /SHA-256/.test(credits) && /`DS2\+OBJ\.obj`: `[0-9a-f]{64}`/.test(credits), 'its credits say whose it is and hash the bought files');
  const bad = ['fbx', 'obj', 'c4d', 'rar', 'zip'];
  const { readdirSync } = await import('node:fs');
  ok(readdirSync(PACK).every((f) => !bad.includes(f.split('.').pop()!.toLowerCase())), 'nothing of the bought files themselves in it');
}

// ---------------------------------------------------------------- 3. the drawing's pure rules
{
  ok(MATH.modelForPicture('moon_deathstar1') === 'death-star-2' && MATH.modelForPicture('moon_deathstar') === 'death-star-2', "SWG's stage 1 and its stage-less picture are the model");
  ok(MATH.modelForPicture('moon_deathstar2') === null && MATH.modelForPicture('moon_deathstar3') === null && MATH.modelForPicture('cels_star_destroyer') === null, 'the whole sphere, the explosion and the ships keep their pictures');
  const turn = MATH.startTurnOf(shippedDish!);
  ok(Math.abs((turn * 180) / Math.PI + 105.92) < 0.1, `the start turn from the shipped dish: ${((turn * 180) / Math.PI).toFixed(2)} degrees`);
  // the dish where SWG paints it, and the unbuilt side's middle on the right limb, under that turn (x' = x cos t + z sin t)
  const d = shippedDish!;
  const across = d[0] * Math.cos(turn) + d[2] * Math.sin(turn);
  ok(Math.abs(across - MATH.SWG_DISH.x) < 1e-6 && Math.abs(d[1] - MATH.SWG_DISH.y) < 0.03, "the dish stands where SWG's stage 1 paints it");
  const glb = readFileSync(`${PACK}death-star-2.glb`);
  const u = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))).scenes[0].extras.unbuilt;
  ok(u[0] * Math.cos(turn) + u[2] * Math.sin(turn) > 0.9, 'and its unbuilt side on the right limb, as the picture has it');
  ok(MATH.modelPicturePx(0.2, 60, 1440, 2048) === 512 && MATH.modelPicturePx(0.2, 60, 1080, 2048) === 512 && MATH.modelPicturePx(20 / 3, 60, 1440, 2048) === 2048, "the picture at SWG's size is 512 on 1080 and 1440 lines, and held to its most at the viewer's largest");
  const here = MATH.stationCover(0.6, 60, 1920, 1080, 2048);
  ok(Math.abs(here.acrossPx - 288) < 1 && here.texelsPerPx > 3.5 && here.texelsPerPx < 3.6, `at SWG's size on 1080 lines the station is ${here.acrossPx.toFixed(0)} px across, ${here.texelsPerPx.toFixed(2)} map texels a pixel`);
  const most = MATH.stationCover(20, 60, 1920, 1080, 2048);
  ok(most.coveredPx === 1920 * 1080 && most.texelsPerPx < 0.05, `at the viewer's largest it fills the screen with ${most.texelsPerPx.toFixed(4)} texels a pixel`);
  const said = MATH.tuneModelBodies({ glow: 99, turnDeg: 10, on: 0.2, nope: 1 } as Any);
  ok(MATH.MODEL_BODY_TUNE.glow === 50 && MATH.MODEL_BODY_TUNE.turnDeg === 10 && MATH.MODEL_BODY_TUNE.on === 0 && said.length === 2, 'the dials held to their ranges, a switch to 0 or 1, a word for what is held or not a dial');
  MATH.tuneModelBodies({ glow: 6, turnDeg: 0, on: 1 });
  const set = MATH.modelBodyDialsFor('deathStar')!;
  ok(set && MATH.modelBodyDialsFor('sky') === null && set.groups[0].dials.every((d: Any) => d.key.startsWith('tune.') && Object.prototype.hasOwnProperty.call(MATH.MODEL_BODY_TUNE, d.key.slice(5))), "the debug menu's deathStar sliders are the console's own dials");
}

// ---------------------------------------------------------------- 4. the drawing over a stand-in model and renderer
{
  const stand: Any = { getRenderTarget: () => null, setRenderTarget() {}, render() {}, clear() {}, compileAsync: async () => {}, getClearColor: (c: THREE.Color) => c, getClearAlpha: () => 1, setClearColor() {} };
  let renders = 0;
  stand.render = () => renders++;
  const texel = () => new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  const maps = () => ({ color: texel(), normal: texel(), surface: texel(), glow: texel() });
  const parts: Any = { outside: new THREE.SphereGeometry(1, 8, 4), inside: new THREE.SphereGeometry(0.5, 8, 4), maps: { outside: maps(), inside: maps() }, metal: { outside: 0, inside: 1 }, cover: texel(), dish: shippedDish, unbuilt: [0, 0, -1], dispose() {} };
  const held = (picture: string) => {
    const sky = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
    const dir = new THREE.Vector3(0.5567, 0.5, 0.6634).normalize();
    disc.position.copy(dir).multiplyScalar(3500);
    disc.scale.set(1400, 1400, 1);
    sky.add(disc);
    const st = new BodyCardState(new THREE.Texture(), { pic: new THREE.Texture(), t: new THREE.Texture(), ms: new THREE.Texture(), e: new THREE.Texture() } as Any);
    disc.userData.swgBodyCard = st;
    const card: Any = { disc, glow: null, file: picture, map: new THREE.Texture(), air: { kind: 'airless' }, slot: 'celestial', held: { name: 'deathstar', picture, light: 1.5, rollRad: 0, dir, quaternion: new THREE.Quaternion() } };
    return { sky, disc, st, card };
  };
  const a = held('moon_deathstar1');
  const set = await ModelBodies.make(stand, [a.card], { screenH: 1440, fovDeg: 60, base: '/', load: async () => parts });
  ok(set.count === 1 && a.sky.children.length === 2 && a.st.lookDrawn === true && renders === 1, 'stage 1: its card hung beside the held card, the held card stood down, its picture drawn once behind the screen');
  const cardMesh = a.sky.children[1] as THREE.Mesh;
  ok(cardMesh.renderOrder === a.disc.renderOrder && (cardMesh.material as Any).transparent === true && (cardMesh.material as Any).depthWrite === false, "its card drawn with the sky's order, see-through, writing no depth");
  const scene = (set as Any).bodies[0].scene as THREE.Scene;
  const meshes: THREE.Mesh[] = [];
  scene.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
  const by = (name: string) => meshes.find((m) => m.name.endsWith(name))!;
  ok(by('inside').material && (by('inside').material as Any).depthWrite === true && (by('inside').material as Any).transparent === false && (by('inside').material as Any).side === THREE.DoubleSide, 'the inside drawn first, solid, writing its depth');
  ok((by('far half').material as Any).side === THREE.BackSide && by('far half').renderOrder === 1 && (by('near half').material as Any).side === THREE.FrontSide && by('near half').renderOrder === 2 && (by('near half').material as Any).blendSrc === THREE.OneFactor && (by('near half').material as Any).blendDst === THREE.OneMinusSrcAlphaFactor, "the shell's far half and then its near half, blended premultiplied over by their built share");
  a.st.shown = true;
  a.st.dir.set(0.5567, 0.5, 0.6634).normalize();
  a.st.right.set(0.766, 0, -0.643);
  a.st.up.set(-0.321, 0.866, -0.383);
  a.st.card.w = 0.7;
  set.frame();
  const b0 = (set as Any).bodies[0];
  ok(cardMesh.visible && b0.cardV.y === 0.7 && b0.cardV.z === 1.5, "shown with its held card's place, the storms' fade and the held body's light");
  // its middle raised along the card's up to where SWG's picture paints its station's: 4% of the square (1400 wide at 3500)
  {
    const k = cardMesh.matrix.elements;
    const mid = new THREE.Vector3(k[12], k[13], k[14]).normalize();
    const want = (MATH.MODEL_RISE * 1400) / 3500;
    ok(Math.abs(MATH.modelRiseTan(1400 / 2 / 3500) - want) < 1e-12, `the rise is ${MATH.MODEL_RISE} of the square's whole width`);
    const expect = a.st.dir.clone().addScaledVector(a.st.up, want).normalize();
    const upWant = a.st.up.clone().addScaledVector(a.st.dir, -want).multiplyScalar(1 / Math.sqrt(1 + want * want));
    const root = b0.root.matrix.elements;
    const modelMid = new THREE.Vector3(root[12], root[13], root[14]).normalize();
    const rise = Math.atan2(mid.dot(a.st.up), mid.dot(a.st.dir));
    ok(mid.distanceTo(expect) < 1e-9 && modelMid.distanceTo(expect) < 1e-9 && b0.upV.distanceTo(upWant) < 1e-9 && b0.rightV.distanceTo(a.st.right) < 1e-12 && Math.abs(rise - Math.atan(want)) < 1e-3, `its card and its model stand ${((rise * 180) / Math.PI).toFixed(3)} degrees above the held card's middle along its up (the picture's ${((Math.atan(want) * 180) / Math.PI).toFixed(3)}), the frame turned with them about the card's right`);
  }
  set.draw();
  const drawn = renders;
  set.frame();
  set.draw();
  ok(renders === drawn, 'a still star draws nothing again');
  MATH.tuneModelBodies({ turnDeg: 30 });
  set.frame();
  set.draw();
  ok(renders === drawn + 1, 'a dial moved draws its picture again');
  MATH.tuneModelBodies({ turnDeg: 0, on: 0 });
  set.frame();
  ok(a.st.lookDrawn === false && !cardMesh.visible, "on 0: SWG's picture shows again and the model's card stands down");
  MATH.tuneModelBodies({ on: 1 });
  set.dispose(() => {});
  ok(a.sky.children.length === 1 && a.st.lookDrawn === false, 'let go: its card out of the sky, the held card shown again');
  const b = held('moon_deathstar2');
  const none = await ModelBodies.make(stand, [b.card], { screenH: 1440, fovDeg: 60, base: '/', load: async () => parts });
  ok(none.count === 0 && b.st.lookDrawn === false, 'stage 2 keeps its picture');
  const c = held('moon_deathstar1');
  const warn = console.warn;
  console.warn = () => {};
  const failed = await ModelBodies.make(stand, [c.card], { screenH: 1440, fovDeg: 60, base: '/', load: async () => Promise.reject(new Error('gone')) });
  console.warn = warn;
  ok(failed.count === 0 && failed.why.includes('gone') && c.st.lookDrawn === false && c.sky.children.length === 1, "a model that does not load leaves SWG's picture, and says why");
}

// ---------------------------------------------------------------- 5. the wiring
{
  const w = text('src/world/world.ts');
  const make = w.indexOf('GPU.rt!.modelBodies.make(');
  const set = w.indexOf('this.skyBodies = set;');
  const bodies = w.indexOf('await this.loadBodies(sky);');
  const ready = w.indexOf('this.gpuSkyReady(sky);', bodies);
  ok(make > set && bodies > 0 && ready > bodies && ready - bodies < 200, 'the stations are made with the sky bodies, before the sky is built');
  ok(/this\.skyBodies\.frame\(this\.camera\);\s*\/\/[^\n]*\n\s*this\.modelBodies\?\.frame\(\);/.test(w), "their frame right after the bodies' frame");
  ok(/this\.spaceLookBodies\?\.draw\(\);\s*\/\/[^\n]*\n\s*this\.modelBodies\?\.draw\(\);/.test(w), "their pictures drawn with the looks', before the scene's passes");
  ok(/if \(this\.modelBodies\) \{\s*this\.modelBodies\.dispose\(\(m\) => this\.forgetMaterials\(m\)\);/.test(w), 'let go with the bodies, their materials forgotten first');
  ok(text('src/core/gpu/start.ts').includes('make: (cards, screen) => ModelBodies.make(renderer, cards, screen)'), "made by the WebGPU runtime alone (nothing of it reached on WebGL)");
  ok(text('src/main.ts').includes('GPU.rt!.modelBodies.dials(helper)') && text('src/ui/debugModel.ts').includes("'deathStar'"), "the console's deathStar and its sliders in the debug menu's sky group");
}

console.log(`\ndeathStar: ${checks} checks passed`);
