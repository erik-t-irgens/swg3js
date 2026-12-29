// What a space zone draws besides SWG's own bodies, under node with a stand-in renderer that draws nothing:
//   1. the Death Star II's model worn as a look: one model shared by every look of it, its pole and the face it shows turned as
//      every look's are, its dials the held station's, the lamps' colour kept under a coloured star, let go at the end;
//   2. the numbers a place gives a body (lean, face, spin, brightness, the way its light comes from, a system's pose) in the body
//      the game hangs, and a body with none of them drawn exactly as before there were any;
//   3. a belt in a zone: no table of an air read, before the zone's bodies and after its Milky Way, at the gain the zone's own
//      stars take; from the ground the band as it was;
//   4. the drawn station and the model are two looks by two names, and a zone's hang in the world's own text: the pack's list
//      never written, its rows first, what is new built before a frame meets it.
//
// Run: node tools/swg/tests/zoneDraw.test.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { AIR, AIR_UNITS } from '../../../src/sky/air/airApi.ts';
import { sceneUnits } from '../../../src/sky/air/airTwin.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (f: string): string => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
let checks = 0;
const ok = (cond: boolean, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};
const DEG = Math.PI / 180;
const close = (a: number, b: number, by = 1e-9): boolean => Math.abs(a - b) <= by;

AIR_UNITS.scene = sceneUnits();
const { MODEL_LOOK_LOAD, acquireModel, releaseModel } = await import('../../../src/sky/bodies/modelRig.ts');
const { MODEL_BODY_TUNE, shineInto, shineWay, startTurnOf } = await import('../../../src/sky/bodies/modelBodyMath.ts');
const B = (await import('../../../src/sky/look/build.js')) as Any;
const LK = (await import('../../../src/sky/look/looks.js')) as Any;
const LB = await import('../../../src/sky/bodies/lookBody.ts');
const { presetLook } = (await import('../../../src/sky/look/generate.js')) as Any;

// A model small enough for node: a ball for the shell, a smaller one for the inside, one-texel maps.
const pic = (): THREE.Texture => Object.assign(new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1), { needsUpdate: true });
const maps = () => ({ color: pic(), normal: pic(), surface: pic(), glow: pic() });
const DISH = [0.6, 0.5, 0.62];
let loads = 0;
let freed = 0;
const asked: string[] = [];
MODEL_LOOK_LOAD.load = async (folder: string) => {
  loads++;
  asked.push(folder);
  return { outside: new THREE.SphereGeometry(1, 12, 8), inside: new THREE.SphereGeometry(0.9, 8, 6), maps: { outside: maps(), inside: maps() }, metal: { outside: 0, inside: 1 }, cover: pic(), dish: DISH, unbuilt: [0, 0, -1], dispose: () => void freed++ };
};
const MODEL = LK.modelLook('model:death-star-2');
const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 60000);
camera.updateMatrixWorld();
camera.matrixWorldInverse.copy(camera.matrixWorld).invert();

// ---------------------------------------------------------------- 1. the model as a look
{
  const a = await B.buildLook(MODEL, { place: true });
  const b = await B.buildLook(MODEL, { place: true, amid: true });
  ok(loads === 1 && asked[0].endsWith('models/death-star-2/'), 'two looks of the station read its model once');
  const parts = (s: Any): Any[] => {
    const l: Any[] = [];
    s.spin.traverse((o: Any) => o.isMesh && l.push(o));
    return l;
  };
  ok(parts(a).length === 3 && parts(b).length === 4 && parts(b).some((o) => o.material.colorWrite === false && o.material.depthWrite === true), 'drawn in its three meshes, and among other bodies in one scene its shell writes its depth too');
  ok(a.radius >= 1 && a.radius < 1.02 && a.airMode === 'none', 'a sphere of radius one to all that places a look, with no air');
  const face = new THREE.Quaternion();
  const at = (tilt: number, turn: number | null, spin = 0, clock = 0): { pole: THREE.Vector3; dish: THREE.Vector3 } => {
    B.updateLook(a, { camera, clock, sunWorld: new THREE.Vector3(0, 0, 1), face, lightWorld: new THREE.Vector3(0, 0, 1), tilt, spin, turn, sphereRadius: null });
    a.root.updateMatrixWorld(true);
    const m = a.spin.matrixWorld;
    return { pole: new THREE.Vector3(0, 1, 0).transformDirection(m), dish: new THREE.Vector3(...(DISH as [number, number, number])).transformDirection(m) };
  };
  const p0 = at(0, null);
  ok(close(p0.pole.y, 1) && close(Math.atan2(p0.dish.x, p0.dish.z), Math.atan2(DISH[0], DISH[2]) + startTurnOf(DISH), 1e-6), 'upright, its dish turned to the side the picture of it shows');
  const p90 = at(0, 90);
  const lon = (v: THREE.Vector3): number => Math.atan2(v.x, v.z);
  const d = (((lon(p90.dish) - lon(p0.dish)) / DEG + 540) % 360) - 180;
  ok(close(d, 90, 1e-4) && close(p90.pole.y, 1), 'turned a quarter by hand it shows the face a quarter round, its pole where it was');
  const s = at(0, 0, 3, 30);
  ok(close((((lon(s.dish) - lon(p0.dish)) / DEG + 540) % 360) - 180, 90, 1e-4), 'and spun at three degrees a second the same after half a minute');
  const lean = at(40, 0);
  ok(close(Math.acos(lean.pole.y) / DEG, 40, 1e-6), 'its lean is a roll on the sky');
  ok(close(a.LU.lamps.value.x, MODEL_BODY_TUNE.glow) && close(a.model.sizes.value.z, MODEL_BODY_TUNE.sharpen), "its lamps and its cut's edge follow the held station's dials");
  B.disposeLook(a);
  B.disposeLook(b);
  await new Promise((r) => setTimeout(r, 4300));
  ok(freed === 1, 'the model is let go once nobody has drawn it for a moment');
}
{
  // let go, taken again within its moment and let go once more: one going is waited for, the last one's
  const clock = [globalThis.setTimeout, globalThis.clearTimeout];
  const due = new Map<number, () => void>();
  let n = 0;
  globalThis.setTimeout = ((fn: () => void) => (due.set(++n, fn), n)) as Any;
  globalThis.clearTimeout = ((id: number) => void due.delete(id)) as Any;
  const was = freed;
  for (let i = 0; i < 2; i++) {
    await acquireModel('again');
    releaseModel('again');
  }
  const waiting = [...due.keys()].join();
  for (const fn of due.values()) fn();
  [globalThis.setTimeout, globalThis.clearTimeout] = clock;
  await new Promise((r) => setTimeout(r, 0));
  ok(waiting === '2' && freed === was + 1, 'taken again within that moment, it has a whole one from when it is next let go');
}
{
  const out = { x: 0, y: 0, z: 0 };
  ok(shineWay({ x: 0, y: 0, z: -1 }, 1000, { x: 0, y: -1, z: 0 }, 1000, out) && close(out.y, -Math.SQRT1_2) && close(out.z, Math.SQRT1_2), 'the world a station hangs over lies from the station, not from the eye');
  const below = { x: 0, y: 0, z: 0, w: 0 };
  shineInto(below, { x: 0, y: -1, z: 0 }, { x: 0, y: 1, z: 0 });
  const day = below.w;
  shineInto(below, { x: 0, y: -1, z: 0 }, { x: 0, y: -1, z: 0 });
  ok(close(day, MODEL_BODY_TUNE.fill) && below.w === 0, 'it throws the most light at a station over its day side, and none from its night side');
}

// ---------------------------------------------------------------- 2. a place's numbers in the hung body
const stand: Any = {
  getRenderTarget: () => null,
  setRenderTarget() {},
  render() {},
  clear() {},
  compileAsync: async () => {},
  readRenderTargetPixelsAsync: async (_t?: unknown, _x = 0, _y = 0, w = 1, h = 1) => Uint8Array.from({ length: w * h * 4 }, (_, i) => (i * 37 + 11) & 255),
  copyTextureToTexture() {},
  getClearColor: (c: THREE.Color) => c,
  getClearAlpha: () => 1,
  setClearColor() {},
  getDrawingBufferSize: (v: THREE.Vector2) => v.set(1920, 1080),
};
{
  const zone = new THREE.Group();
  const ball = (x: number, y: number, z: number): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(90, 8, 6), new THREE.MeshLambertMaterial({ color: '#806040' }));
    m.position.set(x, y, z);
    zone.add(m);
    return m;
  };
  const moon = presetLook('w-geonosis');
  const base = { record: null, where: 'space' as const, radius: 90, item: -1, group: zone, halfRad: 0.03, fovDeg: 60 };
  // the pose of a body lying on its side: its x, its axis (along the zone's x) and its meridian
  const pose = new Float64Array([0, 1, 0, 1, 0, 0, 0, 0, -1]);
  const light = { x: -0.6, y: 0, z: 0.8 };
  const plans: Any[] = [
    { ...base, place: 'space_a:plain', id: 'w', look: moon, mesh: ball(0, 0, -2600), order: -4.4 },
    { ...base, place: 'space_a:set', id: 'w', look: moon, mesh: ball(0, 0, -2600), order: -4.39, tilt: 20, turn: 50, spin: 6, brightness: 0.5, lightDir: light },
    { ...base, place: 'system:a:b', id: 'w', look: moon, mesh: ball(0, 0, -2600), order: -4.38, pose, tilt: 0, turn: 0, spin: 0, lightDir: light },
    { ...base, place: 'space_a:station', id: 'model:death-star-2', look: MODEL, mesh: ball(0, 0, -2600), order: -4.37, tilt: 0, turn: 0, brightness: 1, shine: { x: 0, y: -1, z: 0 } },
  ];
  const putOff: string[] = [];
  LB.LOOK_BODY_IN.screenH = 1080;
  const set = await LB.LookBodies.make(stand, plans, 2, putOff);
  const bodies = (set as Any).bodies as Any[];
  const by = (id: string): Any => bodies.find((b) => b.plan.place === id);
  ok(bodies.length === 4 && putOff.length === 0, 'four bodies of a zone made by the one set, the station among them');
  const I = LB.LOOK_BODY_IN;
  Object.assign(I, { sunX: 0, sunY: 0.6, sunZ: 0.8, lightR: Math.PI, lightG: Math.PI / 2, lightB: Math.PI / 4, dt: 0 });
  set.frame(null);
  set.draw();
  const plain = by('space_a:plain');
  const own = by('space_a:set');
  const posed = by('system:a:b');
  const ds = by('space_a:station');
  ok(close(plain.lightV.x, 1) && close(own.lightV.x, 0.5) && close(own.lightV.y, 0.25), 'half as bright is half the light');
  ok(close(plain.lightW.y, 0.6) && close(own.lightW.x, -0.6) && close(posed.lightW.z, 0.8) && close(ds.lightW.y, 0.6), "lit from the zone's sun, or from where its own light comes");
  const pole = (b: Any): THREE.Vector3 => {
    b.built.root.updateMatrixWorld(true);
    return new THREE.Vector3(0, 1, 0).transformDirection(b.built.axis.matrixWorld);
  };
  ok(close(Math.acos(pole(plain).y) / DEG, 0, 1e-6) && close(Math.acos(pole(own).y) / DEG, 20, 1e-6), 'leaning as its place has it, or not at all');
  const pq = pole(posed);
  ok(close(pq.x, 1, 1e-9) && close(pq.y, 0, 1e-9), "a body of a system lies along its own axis in the zone's sky");
  const turnOf = (b: Any): number => (2 * Math.atan2(b.built.spin.quaternion.y, b.built.spin.quaternion.w)) / DEG;
  ok(close(turnOf(plain), 0) && close(turnOf(own), 50, 1e-9), 'showing the face its place turns to us');
  I.dt = 1;
  for (let i = 0; i < 5; i++) set.frame(null);
  set.draw();
  ok(close(turnOf(own), 80, 1e-6) && close(turnOf(plain), 0) && close(turnOf(posed), 0), 'and turning at its own six degrees a second, a body with no spin standing still');
  const drawn = ds.drawn;
  for (let i = 0; i < 300; i++) {
    set.frame(null);
    set.draw();
  }
  ok(ds.drawn === drawn, 'a station nothing moves is drawn once and its picture kept');
  I.sunY = 0.8;
  I.sunZ = 0.6;
  for (let i = 0; i < 20; i++) {
    set.frame(null);
    set.draw();
  }
  ok(ds.drawn > drawn && close(ds.built.LU.below.value.w, MODEL_BODY_TUNE.fill * 0.9, 1e-9) && ds.built.LU.below.value.y === -1, "and drawn again when the sun moves, the world's own light on it from below");
  const t = ds.built.model.tint;
  const lum = 0.2126 + 0.7152 / 2 + 0.0722 / 4;
  ok(close(t.x * ds.lightV.x, lum, 1e-9) && close(t.z * ds.lightV.z, lum, 1e-9), "its lamps keep their own colour under the zone's coloured sun");
  ok(ds.card.renderOrder === -4.37 && ds.card.parent === zone, "its card hangs in the zone's own order");
  set.dispose(() => {});
}
{
  // a zone in true orbit: a body of its system by its row of the zone's own motion, and a station beside the ships in the world's shadow
  const zone = new THREE.Group();
  const ball = (r: number, order: number): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshLambertMaterial());
    m.position.set(0, 0, -2600);
    m.renderOrder = order;
    zone.add(m);
    return m;
  };
  const base = { record: null, where: 'space' as const, group: zone, order: -4.4, fovDeg: 60 };
  const moon = ball(200, -4.38);
  const near = ball(90, -4.39);
  const set = await LB.LookBodies.make(stand, [
    { ...base, place: 'system:a:moon', id: 'w', look: presetLook('w-geonosis'), mesh: moon, radius: 200, item: 0, halfRad: 0.1, tilt: 0, turn: 0, spin: 0 },
    { ...base, place: 'space_a:station', id: 'model:death-star-2', look: MODEL, mesh: near, radius: 90, item: -1, halfRad: 0.03, tilt: 0, turn: 0, brightness: 1, shine: { x: 0, y: -1, z: 0 } },
  ] as Any[], 2, []);
  const made = (set as Any).bodies as Any[];
  const m = made.find((b) => b.plan.place === 'system:a:moon');
  const ds = made.find((b) => b.plan.place === 'space_a:station');
  const shade = { n: 0, sunRad: 0.005, ring: 0, strength: 1, c: new Float64Array(48) };
  const motion: Any = { dir: new Float64Array([0, 0, -1]), light: new Float64Array([1, 0, 0]), spinTurn: new Float64Array([0.25]), items: [{ drawn: true, sizeDeg: 9, spinDeg: 360 }], T: 0.5, pose: new Float64Array([0, 1, 0, 1, 0, 0, 0, 0, -1]), shade: { items: [shade] }, held: new Float64Array([1, 1, 1]) };
  Object.assign(LB.LOOK_BODY_IN, { sunX: 0, sunY: 0.6, sunZ: 0.8, lightR: Math.PI, lightG: Math.PI, lightB: Math.PI, dt: 0 });
  set.frame(motion);
  set.draw();
  const pole = (b: Any): THREE.Vector3 => {
    b.built.root.updateMatrixWorld(true);
    return new THREE.Vector3(0, 1, 0).transformDirection(b.built.axis.matrixWorld);
  };
  const turnOf = (b: Any): number => (2 * Math.atan2(b.built.spin.quaternion.y, b.built.spin.quaternion.w)) / DEG;
  ok(close(pole(m).x, 1, 1e-9) && close(turnOf(m), 90, 1e-6) && m.fr.shade === shade, "a body of a zone in true orbit lies as its row has it, shows the face of the moment, and takes its neighbours' shadows");
  ok(m.card.renderOrder === -4.38 && ds.card.renderOrder === -4.39, "it is drawn in its sphere's place in the order");
  moon.renderOrder = -4.4;
  const wide = m.half;
  moon.scale.setScalar(0.5);
  motion.pose.set([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  set.frame(motion);
  set.draw();
  ok(m.card.renderOrder === -4.4 && close(pole(m).y, 1, 1e-9) && close(Math.sin(m.half) / Math.sin(wide), 0.5, 1e-9), 'which moves, as its size and its lie do');
  const lit = ds.built.LU.sunColour.value.clone();
  const lamps = ds.built.model.tint.clone();
  const own = m.lightV.clone();
  motion.held.set([0.5, 0.25, 0.1]);
  set.frame(motion);
  const now = ds.built.LU.sunColour.value;
  ok(close(lit.x, 1) && close(now.x, 0.5) && close(now.y, 0.25) && close(now.z, 0.1) && close(m.lightV.x, own.x, 1e-12), "in the world's shadow the station loses what the ships beside it lose, and a moon beyond the shadow nothing");
  const back = 1 / (0.2126 * 0.5 + 0.7152 * 0.25 + 0.0722 * 0.1);
  ok(close(ds.built.model.tint.x / lamps.x, back, 1e-9), 'while its lamps burn on as bright as they were');
  motion.held.set([1e-6, 1e-6, 1e-6]);
  set.frame(motion);
  ok(Number.isFinite(ds.built.model.tint.x) && now.x > 0, 'behind the world for good, still a number');
  const station = ds.lightV.clone();
  motion.bright = new Float64Array([0.25]);
  set.frame(motion);
  ok(close(m.lightV.x, own.x * 0.25, 1e-12) && close(m.lightV.z, own.z * 0.25, 1e-12) && ds.lightV.equals(station), "how bright the zone's bodies are is the moon's light and never the station's");
  set.frame(null);
  ok(close(m.lightV.x, own.x, 1e-12), 'and nothing of it in a zone that stands still');
  set.dispose(() => {});
}
{
  // a model that never comes: put off, and nothing thrown
  const was = MODEL_LOOK_LOAD.load;
  await new Promise((r) => setTimeout(r, 4300));
  MODEL_LOOK_LOAD.load = async () => {
    throw new Error('not here');
  };
  const zone = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(9, 8, 6), new THREE.MeshLambertMaterial());
  zone.add(mesh);
  const putOff: string[] = [];
  const warn = console.warn;
  console.warn = () => {};
  const set = await LB.LookBodies.make(stand, [{ place: 'space_a:station', id: 'm', look: MODEL, mesh, record: null, where: 'space', radius: 9, item: -1, group: zone, order: -4, halfRad: 0.01, fovDeg: 60 }] as Any[], 2, putOff);
  console.warn = warn;
  ok((set as Any).bodies.length === 0 && putOff.join() === 'space_a:station', 'a model that cannot be read leaves its body the plain ball it was hung as');
  MODEL_LOOK_LOAD.load = was;
}

// ---------------------------------------------------------------- 3. a belt in a zone
{
  AIR.tables = null as Any;
  const { NightSky } = await import('../../../src/sky/night/nightGpu.ts');
  const { BELT_ORDER, SPACE_BELT_ORDER, BeltBand } = await import('../../../src/sky/night/beltBand.ts');
  const { SPACE_STARS_OUT, zoneSkyOf } = await import('../../../src/sky/night/spaceStars.ts');
  const { skyMotionFor } = await import('../../../src/sky/system/skyMotion.ts');
  const { draftSystem } = (await import('../../../src/sky/system/drafts.js')) as Any;
  const sys = JSON.parse(JSON.stringify(draftSystem('karthakk')));
  sys.bodies.find((b: Any) => b.id === 'spine').drawn = true;
  const motion = skyMotionFor({ karthakk: sys } as Any, 'lok', 'lok', { sun: { size: 0.6 }, moon: { size: 0.5 }, celestials: [] } as Any)!;
  motion.at({ count: 1000.25 });
  const still = { beltKit: motion.beltKit, belts: motion.belts.slice(), beltCount: motion.beltCount };
  const at = zoneSkyOf('space_lok');
  const night = new NightSky(stand, { planet: 'space_lok', key: at.key, placeOf: at.placeOf, space: true });
  ok(night.belts === null, 'a zone with no belt makes no band');
  const mesh = night.standBelts(still) as Any;
  ok(mesh === night.belts!.mesh && night.group.children.includes(mesh) && mesh.material.name === 'gpu: belts (space)', "the zone's band is made with no air's tables, and handed to the world to be built");
  ok(mesh.renderOrder === SPACE_BELT_ORDER && SPACE_BELT_ORDER > -8 && SPACE_BELT_ORDER < -7 && mesh.material.depthTest === false, 'drawn after the Milky Way and before the stars and every body, which then cover it');
  const all = (night.belts as Any).u.all;
  AIR.frame.overcast = 1;
  SPACE_STARS_OUT.gain = 1;
  night.frame();
  const one = all.x;
  SPACE_STARS_OUT.gain = 6600;
  night.frame();
  ok(close(all.x / one, 6600, 1e-6) && (night.belts as Any).u.shape[0].w === 1, "at the gain the zone's stars take, which is what it is seen by");
  night.belts!.lift = 4;
  night.frame();
  ok(close(all.x / one, 4 * 6600, 1e-6) && SPACE_STARS_OUT.gain === 6600, "a page whose own exposure stands at one lifts its band alone, and the stars' gain is as it was");
  ok(night.standBelts(null) === null && night.belts === null, 'and let go with the last belt');
  let threw = false;
  try {
    new BeltBand(motion.beltKit, (TSL as Any).vec4(0));
  } catch {
    threw = true;
  }
  ok(threw, "from the ground it still waits for the air's tables");
  AIR.tables = { transmittanceToSpace: () => (TSL as Any).vec3(1), skyRadiance: () => (TSL as Any).vec3(0) } as Any;
  const ground = new BeltBand(motion.beltKit, (TSL as Any).vec4(0)) as Any;
  ground.frame(motion);
  ok(ground.mesh.renderOrder === BELT_ORDER && ground.mesh.material.depthTest === true && ground.mesh.material.name === 'gpu: belts' && close(ground.u.all.x, one), 'and there it is the band it was, with no gain');
  AIR.frame.overcast = 0;
}

{
  // the viewer's zone: a nearer body covers a farther one, as the game's order has it, however wide the farther one is
  const { standApart } = (await import('../../../src/sky/look/placeview.js')) as Any;
  const ball = (far: number, size: number): Any => ({ far, sin: Math.sin((size / 2) * DEG), at: 0 });
  const giant = ball(2945, 86);
  const station = ball(1023, 2.1);
  const endor = ball(600, 50);
  const list = [giant, station, endor];
  standApart(list);
  const front = (b: Any): number => b.at * (1 - b.sin);
  const back = (b: Any): number => b.at * Math.sqrt(1 - b.sin * b.sin);
  ok(list[0] === endor && back(endor) < front(station) && back(station) < front(giant), "the viewer draws the station over Endor in front of the giant's near face, not only of its middle");
  const many = Array.from({ length: 20 }, (_, i) => ball(1000 + i, 40));
  standApart(many);
  ok(many.every((b, i) => !i || front(b) > back(many[i - 1])) && back(many[19]) <= 18001 && front(many[0]) > 0.5, 'and twenty wide bodies still stand apart, before the stars');
}

// ---------------------------------------------------------------- 4. the names, and the zone's hang in the world's own text
{
  const D = LK.DRAWN_STATION;
  ok(MODEL.name === 'Death Star II' && MODEL.kind === 'model' && D.id === 'death-star-2' && D.name === 'Death Star II, the drawn one', 'the model and the drawn station are two looks by two names');
  ok(LK.isModelLook('model:death-star-2') && LK.DEFAULT_USES['space_endor:death_star_2'] === 'model:death-star-2', 'over Endor hangs the model where nobody chose');
  const e = LK.EXTRA_PLACES.find((x: Any) => x.id === 'space_endor:death_star_2').start;
  ok(e.yaw === -66.9 && e.pitch === 22.8 && e.size === 2.1 && e.distance === 1023, "at the owner's saved place");
  // the dev server's reading of the owner's own choices: a file from before the model was a look names the drawn one there as nobody's choice
  const { PRIVATE_SKY, applyPrivateSky } = await import('../../../src/sky/look/privateSky.ts');
  const PLACE = 'space_endor:death_star_2';
  const answer = (name: string): Record<string, unknown> => ({ from: 'a test', looks: { [D.id]: { ...presetLook('w-geonosis'), name }, other: { ...presetLook('w-geonosis'), name: 'Another' } }, uses: { [PLACE]: D.id, 'space_lok:planet_lok': 'other', 'endor:death_star_stage_1': D.id }, files: [] });
  applyPrivateSky(answer(D.was), '/none/');
  ok(!(PLACE in PRIVATE_SKY.uses) && PRIVATE_SKY.uses['space_lok:planet_lok'] === 'other' && PRIVATE_SKY.uses['endor:death_star_stage_1'] === D.id, "the owner's older file, which had only the drawn one to name over Endor, leaves the model there and every other choice of his as it is");
  applyPrivateSky(answer(D.name), '/none/');
  ok(PRIVATE_SKY.uses[PLACE] === D.id, 'and the drawn one chosen again since is drawn');
  applyPrivateSky(null, '');
  const w = read('src/world/world.ts');
  const body = w.slice(w.indexOf('private async loadSpaceBodies('), w.indexOf('planets and moons in the sky, each writing its depth'));
  ok(!/data\.planets\.push|data\.planets\s*=/.test(body) && body.indexOf('for (const p of data.planets)') < body.indexOf('hang?.rows.forEach('), "the pack's own list is never written, and its bodies hang first");
  ok(body.indexOf('await zoneHangOf(') < body.indexOf('for (const p of data.planets)') && body.includes('if (hang && placeIds && hang.gone.has(placeIds[data.planets.indexOf(p)])) continue;'), "those of SWG's the owner put away do not hang, which is asked before any does");
  ok(/this\.spacePlanetsHung = \[\.\.\.rimBodies, \.\.\.added\];/.test(body) && /const belts = hang\?\.belts \? this\.skyNight\?\.standBelts\(hang\.belts\) : null;\n\s+if \(GPU\.webgpu && belts\) this\.gpuMadeNow\(\[belts\]\);/.test(body) && /if \(GPU\.webgpu\) this\.gpuMadeNow\(\[group\]\);/.test(body), 'the gas stops at the added bodies as at the rest, and the band and the bodies are built before a frame meets them');
}

console.log(`\nzoneDraw: ${checks} checks passed`);
process.exit(0);
