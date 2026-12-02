// The cloud lab (pass 3, the shape rebuild's wave 1; `src/lab/cloudLab.ts`, `src/lab/labMath.ts`, `tools/dev/labPhotos.mjs`):
//   1. the eleven types laid as the review's type views lay them (the bench's `views.json`), every type and only those;
//   2. the framing: each camera looks at its subject from where it says, the approach falls from 20 km to 300 m evenly in its
//      logarithm, and a held camera's quaternion looks where three's own
//      `lookAt` would;
//   3. the view's turn from the sun and its yaw are the bench stand's own (`stand.js` pinned as text), and the view the lab
//      writes is one the stand reads;
//   4. "best possible" moves only the march's own dials, inside their ranges, and the line the lab copies leaves them out;
//   5. the kept state read back field by field, anything wrong the default's;
//   6. the options' rows: none stands since the density model's went (one model, the shape rebuild's step 2), so none hides;
//   7. the pictures' middleware answers only pictures and the index inside its folder, and says how to set the folder;
//   8. the lab is the dev server's alone, draws nothing of its own (no shader, no copy of the clouds' code), and the app's
//      flight word reads its ask.
//
// Run: node tools/swg/tests/cloudLab.test.ts
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { CLOUD_TYPES } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_FLIGHT, CLOUD_TUNE, CLOUD_TUNE_RANGE, tuneMarch } from '../../../src/sky/clouds/cloudTune.ts';
import {
  APPROACH,
  LAB_BEST,
  LAB_CAMERAS,
  LAB_DEFAULTS,
  LAB_LIGHTS,
  LAB_RECIPE_PRESETS,
  LAB_TYPES,
  approachAt,
  benchView,
  clearestTurn,
  dirFromSun,
  frameCamera,
  framingDistance,
  labLayer,
  labTypeOf,
  lookOf,
  quatLooking,
  readLabState,
  sightSamples,
  yawOf,
  type LabSubject,
} from '../../../src/lab/labMath.ts';
import { CloudLab, LAB_OPTIONS } from '../../../src/lab/cloudLab.ts';
// The test hands the lab the dial set as the app does (the runtime's `clouds.dials`); the lab itself never imports the run.
import { cloudDialSet } from '../../../src/sky/clouds/cloudRun.ts';
import { EDITOR_TUNE } from '../../../src/editor/editorTune.ts';
import { LAB_PHOTOS_MOUNT, labPhotoFile, labPhotosMiddleware } from '../../dev/labPhotos.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const near = (a: number, b: number, eps: number, what: string) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} against ${b} (within ${eps})`);
let checks = 0;
const ok = (what: string) => {
  checks++;
  if (process.env.VERBOSE) console.log(`ok ${what}`);
};

// ---- 1. the types, as the review's type views lay them
{
  assert.deepEqual([...LAB_TYPES.map((t) => t.type)].sort(), [...CLOUD_TYPES].sort(), 'the lab offers every cloud type and only those');
  const views = JSON.parse(read('tools/swg/bench/clouds/views.json')) as { views: { id: string; stack?: unknown }[] };
  for (const t of LAB_TYPES) {
    const v = views.views.find((x) => x.id === `type-${t.type}`);
    assert.ok(v && Array.isArray(v.stack), `the bench has the type view type-${t.type}`);
    const s = (v.stack as { types: string[]; base: number; thickness: number; cover: number }[])[0];
    assert.deepEqual(s.types, [t.type], `${t.type}: the view lays the type alone`);
    assert.equal(t.base, s.base, `${t.type}: base as the review's view`);
    assert.equal(t.thickness, s.thickness, `${t.type}: thickness as the review's view`);
    assert.equal(t.cover, s.cover, `${t.type}: cover as the review's view`);
    const L = labLayer(t);
    assert.equal(L.cover.length, 5, 'a cover a weather level');
    assert.ok(L.cover.every((c) => c === t.cover));
  }
  assert.equal(labTypeOf('nothing').type, 'cumulus', 'an unknown type falls back to cumulus');
  ok('types');
}

// ---- 2. the framing
{
  const s: LabSubject = { x: 1000, z: -2000, base: 1500, top: 3000, width: 2000 };
  const sun = [0.6, 0.5, -0.62];
  const flat = (x: number) => 100 + 0 * x;
  for (const light of LAB_LIGHTS) {
    for (const cam of LAB_CAMERAS) {
      const p = frameCamera(cam.id, s, sun, light.rot, 1, flat);
      assert.ok([p.x, p.y, p.z, p.yaw, p.up].every(Number.isFinite), `${cam.id} at ${light.id}: a finite pose`);
      const look = lookOf(p);
      const [hx, hz] = dirFromSun(sun, light.rot);
      // Every framing looks along the view's own turn from the sun.
      near(Math.atan2(look[0], look[2]), Math.atan2(hx, hz), 1e-9, `${cam.id} at ${light.id}: looks along its turn from the sun`);
      if (cam.id === 'ground' || cam.id === 'level' || cam.id === 'above') {
        const d = Math.hypot(p.x - s.x, p.z - s.z);
        near(d, framingDistance(cam.id, s, 1), 1e-6, `${cam.id}: stands its framing distance off`);
        // It faces the subject: the subject's middle lies ahead along the look.
        const ahead = (s.x - p.x) * look[0] + (s.z - p.z) * look[2];
        assert.ok(ahead > 0.99 * d * Math.hypot(look[0], look[2]), `${cam.id}: the subject is straight ahead`);
      }
    }
  }
  const g = frameCamera('ground', s, sun, 90, 1, flat);
  near(g.y, 130, 1e-9, 'from the ground: 30 m over the ground');
  assert.ok(g.up > 0 && g.up < 60, 'from the ground: looking up at the cloud');
  const u = frameCamera('under', s, sun, 90, 1, flat);
  assert.deepEqual([u.x, u.z, u.y, u.up], [s.x, s.z, 130, 80], 'underneath: on the ground under its middle, looking up');
  const a = frameCamera('above', s, sun, 90, 1, flat);
  assert.ok(a.y > s.top && a.up < 0, 'from above: over its top, looking down');
  const l = frameCamera('level', s, sun, 90, 1, flat);
  assert.ok(l.y < s.base && l.y > s.base - 300 && l.up > 0 && l.up < 20, 'level with the base: just under it, looking a little up');
  // The line to the subject, through the layer's band and short of the subject itself.
  const pts = sightSamples(g, s, 8);
  assert.equal(pts.length, 8);
  const dTot = Math.hypot(s.x - g.x, s.z - g.z);
  const yAt = (px: number, pz: number) => g.y + ((s.base + s.top) / 2 - g.y) * (Math.hypot(px - g.x, pz - g.z) / dTot);
  for (const [px, pz] of pts) {
    const y = yAt(px, pz);
    assert.ok(y >= s.base - 1e-6 && y <= s.top + 1e-6, `a sample in the band (${y.toFixed(0)} m)`);
    assert.ok(Math.hypot(px - s.x, pz - s.z) >= 0.5 * s.width - 1e-6, 'short of the subject itself');
  }
  assert.deepEqual(sightSamples({ ...g, x: s.x, z: s.z }, s, 8), [], 'no line from the subject itself');
  // From above the band the line enters it at its top.
  for (const [px, pz] of sightSamples(a, s, 8)) {
    const da = Math.hypot(s.x - a.x, s.z - a.z);
    const y = a.y + ((s.base + s.top) / 2 - a.y) * (Math.hypot(px - a.x, pz - a.z) / da);
    assert.ok(y >= s.base - 1e-6 && y <= s.top + 1e-6, `from above, a sample in the band (${y.toFixed(0)} m)`);
  }
  // The clearest turn: the asked one where it is clear, else the clearest, a farther turn costing a little.
  assert.equal(clearestTurn([90, 105, 75], [0, 0, 0]), 90, 'clear as asked: as asked');
  assert.equal(clearestTurn([90, 105, 75], [3, 0.1, 0]), 75, 'blocked as asked: the clearest');
  assert.equal(clearestTurn([90, 105, 75, 270], [3, 0.5, 0.5, 0.3]), 105, 'a turn halfway round costs more than a little cover');
  assert.equal(clearestTurn([90, 105], [1, 1]), 90, 'equally blocked: as asked');
  near(framingDistance('ground', s, 2), 2 * framingDistance('ground', s, 1), 1e-9, 'the distance dial scales the framing');
  // The approach
  const a0 = approachAt(0, s, sun, 90);
  const a1 = approachAt(1, s, sun, 90);
  const ah = approachAt(0.5, s, sun, 90);
  near(Math.hypot(a0.x - s.x, a0.z - s.z), APPROACH.from, 1e-6, 'the approach starts 20 km off');
  near(Math.hypot(a1.x - s.x, a1.z - s.z), APPROACH.to, 1e-6, 'and ends 300 m off');
  near(Math.hypot(ah.x - s.x, ah.z - s.z), Math.sqrt(APPROACH.from * APPROACH.to), 1e-6, 'halfway in time is halfway in the logarithm');
  near(a0.y, s.base + 0.15 * (s.top - s.base), 1e-9, 'at the height of its body, low in its band');
  near(frameCamera('inside', s, sun, 90, 1, flat).y, a0.y, 1e-9, 'inside at the same height');
  near(Math.hypot(approachAt(2, s, sun, 90).x - s.x, approachAt(2, s, sun, 90).z - s.z), APPROACH.to, 1e-6, 'held at its end');
  // The held camera's quaternion looks where three's own lookAt looks.
  const q = [0, 0, 0, 1];
  for (const d of [[0.3, 0.2, -0.9], [-0.5, 0.7, 0.2], [0, -0.4, 1], [0.9, 0.05, 0.1], lookOf(u)]) {
    quatLooking(d, q);
    const cam = new THREE.PerspectiveCamera();
    cam.lookAt(new THREE.Vector3(d[0], d[1], d[2]));
    const dot = Math.abs(q[0] * cam.quaternion.x + q[1] * cam.quaternion.y + q[2] * cam.quaternion.z + q[3] * cam.quaternion.w);
    near(dot, 1, 1e-9, `the held camera looks along [${d.map((v) => v.toFixed(2))}] as three's lookAt does`);
  }
  ok('framing');
}

// ---- 3. the bench stand's own conventions, and the view it reads
{
  const stand = read('tools/swg/bench/clouds/stand.js');
  assert.ok(stand.includes('const vx = c * sx + sn * sz, vz = c * sz - sn * sx;'), "the stand turns the view from the sun as `dirFromSun` does (pinned: if the stand's turn moves, move the lab's)");
  assert.ok(stand.includes('return [-Math.sin(cam.yaw) * Math.cos(p), Math.sin(p), -Math.cos(cam.yaw) * Math.cos(p)];'), "the stand reads a yaw as `lookOf` does");
  for (const k of ['cam.yaw', 'typeof cam.y ===', 'at.world', 'v.levelNow', 'v.lowDeg', 'cam.fov']) assert.ok(stand.includes(k), `the stand reads ${k}`);
  const sun = [0.2, 0.3, 0.9];
  const [x0, z0] = dirFromSun(sun, 0);
  near(Math.atan2(x0, z0), Math.atan2(0.2, 0.9), 1e-12, 'a turn of 0 faces the sun');
  const [x9, z9] = dirFromSun(sun, 90);
  near(x9 * x0 + z9 * z0, 0, 1e-12, 'a turn of 90 has it to the side');
  const yaw = yawOf(0.6, -0.8);
  const lk = lookOf({ yaw, up: 0 });
  near(lk[0], 0.6, 1e-12, 'yawOf and lookOf agree (x)');
  near(lk[2], -0.8, 1e-12, 'yawOf and lookOf agree (z)');
  const t = labTypeOf('towering');
  const v = benchView({ id: 'lab-x', world: 'tatooine', pose: { x: 10.123, y: 1200.5, z: -40, yaw: 1.23456, up: 12.3 }, fov: 60, layer: labLayer(t), hour: 'dusk', lowDeg: 15, title: 'x' }) as Record<string, Any>;
  assert.deepEqual(v.at, { world: [10.12, -40] }, 'the player put at the camera\'s own spot');
  assert.deepEqual(v.camera, { yaw: 1.2346, up: 12.3, fov: 60, y: 1200.5 }, 'the held camera as the stand reads it');
  assert.equal(v.levelNow, true, 'the level reached at once');
  assert.deepEqual(v.stack, [{ name: 'lab', types: ['towering'], base: t.base, thickness: t.thickness, cover: t.cover }], 'the layer as the stand lays it');
  assert.equal(v.hour, 'dusk');
  assert.equal(v.lowDeg, 15);
  assert.equal(v.ship, undefined, 'on foot: no ship');
  const vs = benchView({ id: 'x', world: 'tatooine', pose: { x: 0, y: 0, z: 0, yaw: 0, up: 0 }, fov: 60, layer: labLayer(t), hour: 'noon', lowDeg: 3, title: 'x', quality: 'ship' }) as Record<string, Any>;
  assert.deepEqual([vs.ship, vs.mode, vs.labQuality], [true, 'flight', 'ship'], 'in a ship: the stand boards one and asks for flight mode');
  assert.ok(!('labModel' in vs) && !('labDials' in vs), 'and carries no model and no dials (one model since the shape rebuild\'s step 2)');
  const vb = benchView({ id: 'x', world: 'tatooine', pose: { x: 0, y: 0, z: 0, yaw: 0, up: 0 }, fov: 60, layer: labLayer(t), hour: 'noon', lowDeg: 3, title: 'x', quality: 'best' }) as Record<string, Any>;
  assert.deepEqual(vb.labDials, { march: { ...LAB_BEST } }, "best possible's march dials carried for the bench");
  // His recipe drawn: its moved dials (its switch among them) go to the bench's dials file beside best possible's.
  const vr = benchView({ id: 'x', world: 'tatooine', pose: { x: 0, y: 0, z: 0, yaw: 0, up: 0 }, fov: 60, layer: labLayer(t, { base: 1500, thickness: 3500 }), hour: 'noon', lowDeg: 3, title: 'x', quality: 'best', recipe: { on: 1, storm: 0.5 } }) as Record<string, Any>;
  assert.deepEqual(vr.labDials, { march: { ...LAB_BEST }, recipe: { on: 1, storm: 0.5 } }, "his recipe's dials carried for the bench beside best possible's");
  assert.deepEqual([vr.stack[0].base, vr.stack[0].thickness], [1500, 3500], "the layer's own base and thickness carried");
  for (const k of ['v.ship', "v.mode === 'flight'"]) assert.ok(stand.includes(k), `the stand reads ${k}`);
  ok('stand');
}

// ---- 4. best possible
{
  for (const [k, val] of Object.entries(LAB_BEST)) {
    assert.ok(k in CLOUD_TUNE, `best possible moves the march's own ${k}`);
    const [lo, hi] = CLOUD_TUNE_RANGE[k as keyof typeof CLOUD_TUNE];
    assert.ok(val >= lo && val <= hi, `${k} ${val} within its range [${lo}, ${hi}]`);
  }
  assert.equal(LAB_BEST.trace, 1, 'the whole trace');
  assert.equal(LAB_BEST.reuse, 0, 'every pixel every frame');
  // The line the lab copies leaves best possible's own dials out and keeps his.
  const lab = new CloudLab({ camera: () => new THREE.PerspectiveCamera(), playerAt: () => [0, 0, 0], cloudDials: () => cloudDialSet(), heightAt: () => 0, swgToWorld: (x, z) => [x, z], planetId: () => 'tatooine', inWorld: () => false });
  const L = lab as unknown as { state: { quality: string }; dialLine(): string };
  const was = { trace: CLOUD_TUNE.trace, historySharp: CLOUD_TUNE.historySharp };
  // The dials' set reads what ships the first time it is asked for (the menu's, or the lab's first panel): asked here first.
  assert.equal(L.dialLine(), '', 'nothing moved at start');
  try {
    tuneMarch({ trace: 1, historySharp: 0.5 });
    L.state.quality = 'best';
    const line = L.dialLine();
    assert.ok(line.includes('historySharp: 0.5'), `his own march dial kept in the line: ${line}`);
    assert.ok(!line.includes('trace:'), `best possible's trace left out: ${line}`);
    L.state.quality = 'foot';
    assert.ok(L.dialLine().includes('trace: 1'), 'on the game\'s drawing every moved dial is in the line');
  } finally {
    tuneMarch(was);
  }
  ok('best');
}

// ---- 4b. what a close gives back, and a step the lab was closed under writing nothing more
{
  const calls: string[] = [];
  const say = (name: string) => (...a: unknown[]) => {
    calls.push(`${name}(${a.map((x) => JSON.stringify(x)).join(', ')})`);
    return name === 'god' ? { on: false } : name === 'clouds' ? { on: true } : name === 'exposure' ? Promise.resolve({ held: null }) : 'ok';
  };
  const debug = { clouds: say('clouds'), sky: say('sky'), weather: say('weather'), exposure: say('exposure'), god: say('god'), teleport: say('teleport'), gpu: () => ({}) };
  const g = globalThis as unknown as Record<string, unknown>;
  g.window = { __debug: debug, addEventListener() {}, removeEventListener() {} };
  g.document = { getElementById: () => null };
  g.cancelAnimationFrame = () => {};
  const { MATCH_HOLD } = await import('../../../src/sky/skyMatch.ts');
  const { SKY_HOURS } = await import('../../../src/sky/skyHours.ts');
  const run = async (eyeHeldBefore: boolean, samePlanet: boolean) => {
    calls.length = 0;
    const lab = new CloudLab({ camera: () => new THREE.PerspectiveCamera(), playerAt: () => [10, 20, 30], cloudDials: () => cloudDialSet(), heightAt: () => 0, swgToWorld: (x, z) => [x, z], planetId: () => (samePlanet ? 'naboo' : 'tatooine'), inWorld: () => true });
    const L = lab as unknown as Record<string, Any>;
    L.open = true;
    L.before = { god: false, lowDeg: 3, cloudsOn: false, at: [10, 20, 30], planet: 'naboo', eyeHeld: eyeHeldBefore };
    L.bestBack = { trace: 0.5 };
    L.eyeByLab = true;
    L.skyTimer = setInterval(() => {}, 100000);
    CLOUD_FLIGHT.asked = true;
    MATCH_HOLD.on = true;
    SKY_HOURS.lowDeg = 15;
    const said = L.closeLab() as string;
    assert.equal(CLOUD_FLIGHT.asked, false, 'the flight word the game\'s again');
    assert.equal(MATCH_HOLD.on, false, 'the camera the game\'s again');
    assert.equal(SKY_HOURS.lowDeg, 3, "the dusk sun's height as it was");
    assert.equal(L.skyTimer, null, "the hour's timer stopped");
    assert.ok(calls.includes('clouds({"tune":{"march":{"trace":0.5}}})'), `best possible's march dials put back: ${calls.join(' ')}`);
    assert.ok(calls.includes('sky({"match":null})'), 'the hour let go');
    assert.ok(calls.includes('weather(null)') && calls.includes('weather({"timeScale":1})'), "the weather and its clock the game's again");
    assert.ok(calls.includes('clouds({"reset":true,"level":null})'), "the world's layers back and its level following the weather");
    assert.ok(calls.includes('clouds({"on":false})'), 'the clouds off again, as they were');
    assert.ok(calls.includes('god(false)'), 'god mode as it was');
    assert.equal(calls.includes('exposure({"hold":false})'), !eyeHeldBefore, 'the eye freed only where the lab held it and nothing did before');
    assert.equal(calls.includes('teleport(10, 30)'), samePlanet, 'put back where he stood, on the world he stood on');
    assert.ok(samePlanet ? said.includes('back where you stood') : said.includes("at the lab's stage"), `the close says where he is: ${said}`);
    // A step begun before the close: it stops at its next check and holds nothing.
    calls.length = 0;
    L.writeHold({ x: 1, y: 2, z: 3, yaw: 0, up: 0 });
    assert.equal(MATCH_HOLD.on, false, 'no camera held after the close');
    await L.applyQuality();
    assert.equal(calls.length, 0, 'no dial moved after the close');
    assert.throws(() => L.live(), /the lab closed/, 'a step finds the lab closed');
  };
  await run(false, true);
  await run(true, false);
  delete g.window;
  delete g.document;
  delete g.cancelAnimationFrame;
  ok('close');
}

// ---- 4c. the free camera: the map editor's own flight, its keys the lab's
{
  const g = globalThis as unknown as Record<string, unknown>;
  const teleports: number[][] = [];
  g.window = { __debug: { teleport: (x: number, z: number) => teleports.push([x, z]) }, addEventListener() {}, removeEventListener() {} };
  const lab = new CloudLab({ camera: () => new THREE.PerspectiveCamera(), playerAt: () => [0, 0, 0], cloudDials: () => cloudDialSet(), heightAt: () => 450, swgToWorld: (x, z) => [x, z], planetId: () => 'tatooine', inWorld: () => true });
  const L = lab as unknown as Record<string, Any>;
  L.open = true;
  L.writeHold({ x: 0, y: 500, z: 0, yaw: 0, up: 0 });
  assert.ok(L.fly.yaw === 0 && L.fly.pitch === 0 && L.fly.moving === 0, 'a placed camera hands the flight its look, at rest');
  let stopped = 0;
  const key = (code: string) => ({ code, key: code.slice(-1).toLowerCase(), target: null, preventDefault() {}, stopImmediatePropagation() { stopped++; } });
  L.onKey(key('KeyW'));
  assert.equal(stopped, 1, 'a flight key never reaches the game');
  let t = 1000;
  // 12 s at the lab's 150 m/s: some 1.8 km.
  for (let i = 0; i < 120; i++) L.flyStep((t += 100));
  assert.ok(L.pose.z < -1500 && Math.abs(L.pose.x) < 1e-6, `W flies along the look (yaw 0 looks down -z): ${L.pose.x}, ${L.pose.z}`);
  L.onKeyUp(key('KeyW'));
  L.onKey(key('KeyQ'));
  for (let i = 0; i < 40; i++) L.flyStep((t += 100));
  assert.ok(L.pose.y >= 452 - 1e-6, `Q flies down but never under the ground (2 m over it): ${L.pose.y}`);
  L.onKeyUp(key('KeyQ'));
  for (let i = 0; i < 60; i++) L.flyStep((t += 100));
  assert.ok(L.fly.moving < 0.05, 'let go, the flight comes to rest');
  assert.equal(teleports.length, 1, 'at rest 1.5 km or more from the player, the player is put under the camera once');
  L.lookBy(100, 0);
  assert.ok(Math.abs(L.pose.yaw - -0.25 * EDITOR_TUNE.cam.look) < 1e-9, "a drag turns the look at the editor's own feel");
  delete g.window;
  ok('flight');
}

// ---- 5. the kept state
{
  assert.deepEqual(readLabState(null), LAB_DEFAULTS, 'nothing kept: the defaults');
  assert.deepEqual(readLabState('nonsense'), LAB_DEFAULTS, 'a word: the defaults');
  const s = readLabState({ type: 'cirrus', camera: 'above', light: 'back', quality: 'best', zoom: 2, fov: 45, heap: 3, panel: false, photoCode: 'CI1-CI6', stageX: 100 });
  assert.deepEqual([s.type, s.camera, s.light, s.quality, s.zoom, s.fov, s.heap, s.panel, s.photoCode, s.stageX], ['cirrus', 'above', 'back', 'best', 2, 45, 3, false, 'CI1-CI6', 100]);
  const bad = readLabState({ type: 'fog', camera: 'sideways', zoom: 99, fov: -1, quality: 'ultra', lowDeg: Number.NaN, stageX: 1e9, panel: 'yes' });
  assert.deepEqual([bad.type, bad.camera, bad.zoom, bad.fov, bad.quality, bad.lowDeg, bad.stageX, bad.panel], [LAB_DEFAULTS.type, LAB_DEFAULTS.camera, LAB_DEFAULTS.zoom, LAB_DEFAULTS.fov, LAB_DEFAULTS.quality, LAB_DEFAULTS.lowDeg, LAB_DEFAULTS.stageX, LAB_DEFAULTS.panel], 'anything out of range or of a wrong kind: the default');
  // The layer's own base and thickness (his recipe's presets): -1 the type's own, a height kept, anything else the default.
  assert.deepEqual([LAB_DEFAULTS.base, LAB_DEFAULTS.thickness], [-1, -1], "the type's own base and thickness to start");
  const kept = readLabState({ base: 1500, thickness: 3500 });
  assert.deepEqual([kept.base, kept.thickness], [1500, 3500], 'his layer kept');
  const off = readLabState({ base: -5, thickness: 'tall' });
  assert.deepEqual([off.base, off.thickness], [-1, -1], 'a wrong base or thickness: the type\'s own');
  ok('state');
}

// ---- 6. the options' rows: Shape (Guerrilla's body or his recipe) and his recipe's presets
{
  // The density model's row went with the second model (the owner chose one, 2 December); the overnight experiment's Shape row
  // stands now, so the section shows again (it hides whole while no row stands).
  assert.deepEqual(LAB_OPTIONS.map((o) => o.id), ['shape'], 'one option row stands: Shape');
  assert.ok(!LAB_OPTIONS.some((o) => o.id === 'model'), 'the density model\'s row is gone');
  const lab = read('src/lab/cloudLab.ts');
  assert.ok(/if \(this\.optionsSec\) this\.optionsSec\.hidden = LAB_OPTIONS\.length === 0;/.test(lab), 'the options\' section hides while it holds no row');
  const shape = LAB_OPTIONS[0];
  assert.deepEqual([...shape.choices], ['guerrilla', 'his recipe'], 'Shape: guerrilla or his recipe');
  const { RECIPE_TUNE, RECIPE_START } = await import('../../../src/sky/clouds/cloudRecipe.ts');
  assert.equal(shape.get(), 'guerrilla', 'the recipe off at start: Guerrilla\'s body');
  RECIPE_TUNE.on = 1;
  assert.equal(shape.get(), 'his recipe', 'the row reads the recipe\'s own switch');
  RECIPE_TUNE.on = 0;
  // Its choices go through the clouds helper's own setter (the lab never imports the run); switched on it waits for his recipe to draw.
  const g = globalThis as unknown as Record<string, unknown>;
  const calls: unknown[] = [];
  let ready = false;
  g.window = { __debug: { clouds: (o?: unknown) => (o === undefined ? { ready: true, march: { pass: { drewLast: true, recipe: { ready, curtain: false } } } } : (calls.push(o), { said: ['ok'] })) }, addEventListener() {}, removeEventListener() {} };
  g.document = { getElementById: () => null, querySelector: () => null };
  g.requestAnimationFrame = (f: (t: number) => void) => setImmediate(() => f(0));
  g.cancelAnimationFrame = () => {};
  const w0 = await shape.set('guerrilla');
  assert.deepEqual(calls, [{ tune: { recipe: { on: 0 } } }], `guerrilla sets the recipe's switch off through clouds({ tune }): ${JSON.stringify(calls)}`);
  assert.deepEqual(w0, ['ok'], 'and says what the helper said');
  calls.length = 0;
  setTimeout(() => (ready = true), 600);
  const w1 = await shape.set('his recipe');
  assert.deepEqual(calls[0], { tune: { recipe: { on: 1 } } }, 'his recipe sets it on');
  assert.ok(w1.includes('his recipe draws'), `and waits until his recipe draws: ${JSON.stringify(w1)}`);
  // The presets: his sky and his weather, every dial of the recipe at its start, his weather off or on, cumulus at his layer.
  assert.deepEqual(LAB_RECIPE_PRESETS.map((p) => [p.id, p.weather]), [['his-sky', 0], ['his-weather', 1]], 'two presets: his sky (weather off) and his weather (on)');
  for (const p of LAB_RECIPE_PRESETS) {
    assert.deepEqual(p.layer, { type: 'cumulus', base: 1500, thickness: 3500 }, `${p.id}: cumulus at his 1,500 to 5,000 m`);
    const L = labLayer(labTypeOf(p.layer.type), { base: p.layer.base, thickness: p.layer.thickness });
    assert.ok(L.base === 1500 && L.base + L.thickness === 5000 && L.types[0] === 'cumulus' && L.cover[0] === labTypeOf('cumulus').cover, `${p.id}: laid through the layer's own base and thickness slots`);
  }
  assert.ok(RECIPE_START.weather === 0 && RECIPE_START.coverage === 0.35 && RECIPE_START.type === -1 && RECIPE_START.wetness === 0 && RECIPE_START.storm === 0 && RECIPE_START.warp === 0, 'the starts His sky stands at, ours where the notes give none: his weather map off, coverage 0.35, the type from the layer, wetness 0 (and our storm and warp at nought)');
  for (const p of LAB_RECIPE_PRESETS) {
    calls.length = 0;
    ready = true;
    Object.assign(RECIPE_TUNE, RECIPE_START, { storm: 0.6, warp: 200, coverage: 0.2 });
    const lab2 = new CloudLab({ camera: () => new THREE.PerspectiveCamera(), playerAt: () => [0, 0, 0], cloudDials: () => cloudDialSet(), heightAt: () => 0, swgToWorld: (x, z) => [x, z], planetId: () => 'tatooine', inWorld: () => true });
    const L2 = lab2 as unknown as Record<string, Any>;
    L2.open = true;
    L2.state.type = 'towering';
    L2.state.subject = 'one';
    L2.state.cover = 0.5;
    // (The camera's own stand is the camera's suite's; here what the preset lays and sets.)
    L2.standCamera = async () => {};
    await L2.applyRecipePreset(p.id);
    const tune = calls.find((c) => (c as Any)?.tune?.recipe) as Any;
    assert.deepEqual(tune, { tune: { recipe: { ...RECIPE_START, on: 1, weather: p.weather } } }, `${p.id}: every dial of the recipe at its start, on, his weather ${p.weather ? 'on' : 'off'}`);
    const laid = calls.find((c) => (c as Any)?.layers) as Any;
    assert.ok(laid && laid.layers[0].types[0] === 'cumulus' && laid.layers[0].base === 1500 && laid.layers[0].thickness === 3500 && laid.level === 0, `${p.id}: cumulus laid at his layer: ${JSON.stringify(laid)}`);
    assert.ok(L2.state.subject === 'field' && L2.state.cover === -1 && L2.state.base === 1500 && L2.state.thickness === 3500, `${p.id}: the field framed (his clouds are no heaps of the map's), the type's own cover, his layer kept`);
    // The preset reads as standing while the recipe and the stage stand at it.
    Object.assign(RECIPE_TUNE, RECIPE_START, { on: 1, weather: p.weather });
    assert.equal(L2.presetNow(), p.id, `${p.id}: the panel lights its button while it stands`);
    RECIPE_TUNE.storm = 0.5;
    assert.equal(L2.presetNow(), '', `${p.id}: and not once a dial has moved (the storm dragged)`);
    // A type button puts the type's own layer back.
    assert.equal(L2.layerOver().base, 1500);
    L2.state.base = -1;
    L2.state.thickness = -1;
    assert.equal(L2.layerOver(), undefined, 'a type laid alone again at its own layer');
  }
  Object.assign(RECIPE_TUNE, RECIPE_START);
  assert.ok(lab.includes('this.state.base = -1;\n      this.state.thickness = -1;'), 'a type button puts the type\'s own base and thickness back');
  delete g.window;
  delete g.document;
  delete g.requestAnimationFrame;
  delete g.cancelAnimationFrame;
  ok('option rows');
}

// ---- 7. the pictures' middleware
{
  const dir = mkdtempSync(join(tmpdir(), 'lab-photos-'));
  try {
    writeFileSync(join(dir, 'lab.json'), JSON.stringify({ questions: [{ code: 'Q1', title: 'Undersides', pictures: [{ file: 'a.jpg', name: 'a' }] }] }));
    writeFileSync(join(dir, 'a.jpg'), 'jpeg');
    writeFileSync(join(dir, 'notes.txt'), 'words');
    assert.equal(labPhotoFile(dir, '/a.jpg'), join(dir, 'a.jpg'), 'a picture in the folder');
    assert.equal(labPhotoFile(dir, '/lab.json'), join(dir, 'lab.json'), 'the index');
    assert.equal(labPhotoFile(dir, '/notes.txt'), null, 'nothing but pictures and the index');
    assert.equal(labPhotoFile(dir, '/../outside.jpg'), null, 'nothing outside the folder');
    assert.equal(labPhotoFile(dir, '/%2e%2e/outside.jpg'), null, 'nor encoded');
    assert.equal(labPhotoFile(dir, '/missing.jpg'), null, 'nothing that is not there');
    assert.equal(labPhotoFile(null, '/a.jpg'), null, 'no folder: nothing');
    const ask = (env: Record<string, string>, url: string) =>
      new Promise<{ status: number; type: string; body: string; next: boolean }>((resolve) => {
        const res = { statusCode: 200, headers: {} as Record<string, string>, chunks: [] as string[], setHeader(k: string, v: string) { this.headers[k] = v; }, end(b?: string) { resolve({ status: this.statusCode, type: this.headers['Content-Type'] ?? '', body: (b ?? '') + this.chunks.join(''), next: false }); }, write(c: Buffer) { this.chunks.push(String(c)); return true; }, on() { return this; }, once() { return this; }, emit() { return true; } };
        labPhotosMiddleware(env)({ url, method: 'GET' }, res, () => resolve({ status: 0, type: '', body: '', next: true }));
      });
    const none = await ask({}, `${LAB_PHOTOS_MOUNT}/lab.json`);
    assert.ok(JSON.parse(none.body).why.includes('CLOUD_LAB_PHOTOS'), 'with no folder the index says how to set one');
    assert.equal((await ask({ CLOUD_LAB_PHOTOS: dir }, `${LAB_PHOTOS_MOUNT}/../x.jpg`)).status, 404, 'a path out of the folder: 404');
    assert.equal((await ask({ CLOUD_LAB_PHOTOS: dir }, '/elsewhere/a.jpg')).next, true, 'another path is not its own');
    // A picture served whole, by a real server, with its type; HEAD with no body; anything else not its own.
    const http = await import('node:http');
    const mw = labPhotosMiddleware({ CLOUD_LAB_PHOTOS: dir });
    const server = http.createServer((req, res) => mw(req, res, () => {
      res.statusCode = 599;
      res.end();
    }));
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    try {
      const port = (server.address() as { port: number }).port;
      const base = `http://127.0.0.1:${port}${LAB_PHOTOS_MOUNT}`;
      const pic = await fetch(`${base}/a.jpg`);
      assert.equal(pic.status, 200);
      assert.equal(pic.headers.get('content-type'), 'image/jpeg');
      assert.equal(await pic.text(), 'jpeg', 'the picture whole');
      const head = await fetch(`${base}/a.jpg`, { method: 'HEAD' });
      assert.equal(head.status, 200);
      const idx = await fetch(`${base}/lab.json`);
      assert.equal(JSON.parse(await idx.text()).questions[0].code, 'Q1', 'the index');
      assert.equal((await fetch(`${base}/notes.txt`)).status, 404, 'no words file');
      assert.equal((await fetch(`http://127.0.0.1:${port}/other/a.jpg`)).status, 599, 'another mount passed on');
    } finally {
      server.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  ok('photos');
}

// ---- 8. the dev server's alone, drawing nothing of its own
{
  const lab = read('src/lab/cloudLab.ts');
  const math = read('src/lab/labMath.ts');
  for (const [name, text] of [['cloudLab.ts', lab], ['labMath.ts', math]] as const) {
    assert.ok(!/from 'three\/(tsl|webgpu)'/.test(text), `${name} builds no node graph`);
    assert.ok(!/wgsl|WGSL|\bFn\(|textureSample|ShaderMaterial|NodeMaterial/.test(text.replace(/\/\/.*$/gm, '')), `${name} carries no shader`);
  }
  assert.ok(!/^import \* as THREE from 'three'/m.test(lab), 'the lab makes nothing of three (types only)');
  const main = read('src/main.ts');
  assert.ok(main.includes("if (import.meta.env.DEV && new URLSearchParams(location.search).get('lab') === 'clouds') void this.loadCloudLab()"), '?lab=clouds only on the dev server');
  assert.ok(/private loadCloudLab\(\)[^{]*\{\s*if \(!import\.meta\.env\.DEV\) return Promise\.resolve\(null\);/.test(main), 'the lab is loaded only on the dev server');
  assert.ok(main.includes("import('./lab/cloudLab.ts')"), 'loaded at its first ask, never imported at the top');
  assert.ok(!/^import [^;]*'\.\/lab\//m.test(main), 'no static import of the lab');
  assert.ok(main.includes('CLOUD_FLIGHT.ship = CLOUD_FLIGHT.asked ||'), "the app's flight word reads the lab's ask");
  assert.equal(CLOUD_FLIGHT.asked, false, 'nothing asks for flight mode at start');
  assert.ok(read('vite.config.ts').includes("apply: 'serve',\n    configureServer(server) {\n      const env = { ...loadEnv('development', ROOT, ''), ...process.env } as Record<string, string | undefined>;\n      server.middlewares.use(labPhotosMiddleware(env));"), "the pictures are served by the dev server alone");
  const readme = read('README.md');
  assert.ok(readme.includes('__debug.lab('), 'the README says how to open the lab');
  assert.ok(readme.includes('CLOUD_LAB_PHOTOS'), 'and how to set the pictures folder');
  ok('dev only');
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
console.log(`cloud lab: ${checks} groups passed`);
