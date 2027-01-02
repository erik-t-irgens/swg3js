// The lamps' frames make nothing, one frame a process, named by its argument. `record`: a world of 1,600 lamps, a quarter of them blinking
// and another burning, one in twenty in a building's rooms, half of which nobody sees, with the eye walking among them, the sun going down and up, the murk drawn and the clock on by a different share of a second each frame,
// once with a place for all that are in reach and once with a choice to be made. `shadows`: a scene of two thousand things and twelve people, and a house of
// two hundred pieces, chairs and doors, looked over for seven lamps and a spot that share four lamps' windows (`KeptShadows.look`), somebody always moving, the eye turning and walking, and the
// windows that show something new drawn in one round (`LampRound.draw`) over a renderer that draws nothing.
// `glow`: the pass that draws them (`GpuLampPass`'s `enabled`, `prepare` and `render`) over a renderer that draws nothing, the camera turning.
// Each over a window of frames with no collection, the cleanest of three kept. Not a test itself: `lampsAlloc.test.ts` runs each in twelve
// processes at once (`node --expose-gc --allow-natives-syntax`).
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import * as THREE from 'three';
import { Lamps } from '../../../src/world/lamps/lamps.ts';
import { lampOf } from '../../../src/world/lamps/lampEffects.ts';
import { LAMP_PLACES, LAMP_TUNE } from '../../../src/world/lamps/lampTune.ts';
import { KeptShadows } from '../../../src/world/lamps/keptShadows.ts';
import { LAMP_MASK } from '../../../src/world/portalRender.ts';
import { LampRound } from '../../../src/core/gpu/lampRound.ts';
import { newAirRecord } from '../../../src/sky/air/airParams.ts';
import { MURK } from '../../../src/sky/air/murkApi.ts';
import { hazeThick } from '../../../src/sky/air/murkNodes.ts';

const POSES = 1024;
const px = new Float64Array(POSES);
const py = new Float64Array(POSES);
const pz = new Float64Array(POSES);
const ps = new Float64Array(POSES);
const pd = new Float64Array(POSES);
for (let p = 0; p < POSES; p++) {
  const t = (p / POSES) * Math.PI * 2;
  px[p] = Math.cos(t) * 3000.3;
  pz[p] = Math.sin(t) * 3000.7;
  py[p] = 2 + (Math.sin(t * 3) * 0.5 + 0.5) * 900;
  ps[p] = Math.sin(t) * 0.3;
  pd[p] = 1 / 60 + (p % 7) * 0.0011;
}
const st = new Float64Array(2);

/** A path: its frame (compiled as itself), what is done between two windows, the windows' own settings, and what it answers. */
interface Path {
  frames: number;
  settings: number[];
  set(v: number): void;
  between(attempt: number): void;
  frame(): void;
  said(): { of: number; did: number; over?: number };
}

function record(): Path {
  const gold = lampOf('fx_pt_light_streetlamp_gold')!;
  const blue = lampOf('fx_pt_light_blink_blue')!;
  const fires = ['fx_pt_campfire_s01', 'fx_pt_candle_flame', 'fx_pt_flickering_light_electricblue'].map((n) => lampOf(n)!);
  const l = new Lamps(MURK);
  const owners: object[] = [];
  for (let i = 0; i < 1600; i++) {
    const owner = {};
    owners.push(owner);
    const p = (i * 5) & (POSES - 1);
    if (i % 4 === 1) l.put(owner, fires[i % 3], px[p] + (i % 11) * 9.3, 4.1, pz[p] - (i % 7) * 8.7, 0.6, true, i % 19 === 0, 1, 1 + (i % 7));
    else l.put(owner, i % 3 ? gold : blue, ((i * 7919) % 16000) - 8000.4, 5 + (i % 13) * 0.7, ((i * 104729) % 16000) - 8000.7, 0.14, true, i % 19 === 0, 1, 1 + (i % 7));
  }
  l.unseen = (_, cell) => (cell & 1) === 1;
  l.air = newAirRecord();
  l.hazeThick = hazeThick;
  MURK.on = true;
  MURK.strength = 0.5;
  for (let i = 0; i < MURK.low.length; i++) MURK.low[i] = (i * 2654435761) & 65535;
  for (let i = 0; i < MURK.high.length; i++) MURK.high[i] = (i * 2246822519) & 65535;
  let rows = 0;
  /** Frames with more lamps in reach than there are places. */
  const over = new Float64Array(1);
  return {
    frames: 60_000,
    settings: [3000, 16000],
    set(v) {
      LAMP_TUNE.far = v;
    },
    between(attempt) {
      const owner = owners[attempt * 7];
      l.drop(owner);
      l.put(owner, gold, attempt * 31.7, 6, 40.2, 0.14, true, false);
    },
    frame() {
      st[0] += 1;
      const p = (st[0] | 0) & (POSES - 1);
      const eye = l.show.eye;
      eye[0] = px[p];
      eye[1] = py[p];
      eye[2] = pz[p];
      l.sine = ps[p];
      l.dt = pd[p];
      l.seconds += pd[p];
      l.step();
      rows += l.show.count;
      if (l.wanted > LAMP_PLACES) over[0] += 1;
    },
    said: () => ({ of: l.count, did: Math.round(rows / st[0]), over: over[0] }),
  };
}

function shadows(): Path {
  const scene = new THREE.Scene();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const mats = [new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial()];
  const movers: THREE.Mesh[] = [];
  for (let i = 0; i < 2000; i++) {
    const m = new THREE.Mesh(box, i % 50 ? mats[i & 1] : (mats as unknown as THREE.Material));
    m.position.set(((i * 37) % 60) - 30.3, (i % 5) + 0.1, ((i * 91) % 60) - 30.7);
    m.castShadow = i % 4 !== 0;
    m.layers.set(i % 3 ? 1 : 0);
    if (i % 111 === 1) movers.push(m);
    scene.add(m);
  }
  const copies = new THREE.InstancedMesh(box, mats[0], 30);
  copies.castShadow = true;
  copies.layers.set(1);
  scene.add(copies);
  const bones: THREE.Bone[] = [];
  for (let n = 0; n < 12; n++) {
    const root = new THREE.Group();
    root.position.set(n * 1.7 - 9.1, 0, (n % 4) * 1.9);
    const own: THREE.Bone[] = [];
    for (let j = 0; j < 50; j++) {
      const b = new THREE.Bone();
      b.position.y = 0.04;
      (own[j - 1] ?? root).add(b);
      own.push(b);
    }
    root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(own);
    for (let k = 0; k < 6; k++) {
      const m = new THREE.SkinnedMesh(box, mats[0]);
      m.castShadow = true;
      m.layers.set(31);
      if (k === 0) m.morphTargetInfluences = [0.3, 0.1];
      root.add(m);
      m.bind(skeleton, new THREE.Matrix4());
    }
    bones.push(own[1]);
    scene.add(root);
  }
  const lamps: (THREE.PointLight | THREE.SpotLight)[] = [];
  for (let i = 0; i < 7; i++) {
    const l = new THREE.PointLight(0xffffff, 1 + i * 0.3, 7.3 + i);
    l.position.set(i * 2.1 - 6.3, 4.2, (i % 3) * 3.1 - 2.3);
    lamps.push(l);
  }
  const spot = new THREE.SpotLight(0xffffff, 1, 14, 0.6);
  spot.position.set(5.3, 5.2, 0.7);
  spot.target.position.set(5.1, 0, 1.2);
  lamps.push(spot);
  scene.add(...lamps, spot.target);
  scene.updateMatrixWorld(true);
  const kept = new KeptShadows();
  const { sheet } = kept;
  sheet.setLamps(4);
  const keys = lamps.map((_l, i) => `g:${i}`);
  for (let i = 0; i < 8; i++) sheet.ask(i < 7 ? i : 8, keys[i], lamps[i], 0.13, 0.02, -0.11, 0.03);
  const cameras: THREE.PerspectiveCamera[] = [];
  const views: THREE.Frustum[] = [];
  for (let i = 0; i < 64; i++) {
    const camera = new THREE.PerspectiveCamera(60, 2.4, 0.05, 9000);
    camera.position.set(Math.cos(i / 9) * 6.2, 1.7, Math.sin(i / 9) * 6.1);
    camera.rotation.y = (i / 64) * Math.PI * 2;
    camera.updateMatrixWorld(true);
    cameras.push(camera);
    views.push(new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)));
  }
  // The house's own: pieces of its rooms, furniture that casts nothing for the sun, doors, and among each a pane one sees through, all hidden between the passes and out of the walk.
  const pane = new THREE.MeshStandardMaterial({ name: 'shader/a_pane.sht', transparent: true });
  const own = (n: number, cast: boolean): THREE.Mesh[] =>
    Array.from({ length: n }, (_x, i) => {
      const m = new THREE.Mesh(box, i % 5 === 3 ? pane : mats[i & 1]);
      m.position.set(((i * 53) % 18) - 9.2, (i % 6) + 0.2, ((i * 29) % 18) - 8.8);
      m.castShadow = cast;
      m.layers.set(1);
      m.visible = false;
      m.updateMatrixWorld(true);
      return m;
    });
  const house = {
    interior: own(60, true),
    furniture: own(120, false).map((mesh, i) => ({ mesh, routed: i % 9 !== 0, ready: i % 11 !== 0 })),
    doors: { ready: true, outer: own(6, false), inner: own(6, false) },
    inverse: new THREE.Matrix4(),
    model: { def: { cells: [{}, { bounds: { min: [-9, 0, -9], max: [9, 6, 9] } }, { bounds: { min: [9, 0, -9], max: [20, 6, 9] } }] } },
  };
  const seen = new Uint8Array([0, 1, 0]);
  // The round over a renderer that draws nothing: it is handed the list, and hands each thing of it back to be drawn.
  const listed: THREE.Object3D[] = new Array(8192).fill(null);
  let n = 0;
  const list = { push: (o: THREE.Object3D) => { listed[n++] = o; } };
  const card = {
    reversedDepthBuffer: true,
    info: { render: { drawCalls: 0 } },
    drawingPipeline: null as unknown as { begin(): void; project(s: unknown, c: unknown, order: number, list: unknown, clip: unknown): void },
    sortObjects: true,
    autoClear: false,
    each: (_o: unknown) => {},
    getRenderTarget: () => null,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget: () => {},
    getRenderObjectFunction: () => null,
    setRenderObjectFunction: (f: (o: unknown) => void) => { card.each = f; },
    renderObject: () => { card.info.render.drawCalls = (card.info.render.drawCalls + 1) & 0xffff; },
    render: () => {
      n = 0;
      card.drawingPipeline.begin();
      card.drawingPipeline.project(null, null, 0, list, null);
      for (let i = 0; i < n; i++) card.each(listed[i]);
    },
  };
  const round = new LampRound(card);
  let drawn = 0;
  return {
    // (Long enough to tell what a frame makes from the 224 bytes a reading makes whatever its length.)
    frames: 8000,
    settings: [0, 3],
    set(v) {
      LAMP_TUNE.windows = v;
    },
    between(attempt) {
      lamps[0].position.x += 0.1 * attempt;
      lamps[0].updateMatrixWorld();
      // The rows moved about, and one asked for no more.
      sheet.askNone();
      for (let i = attempt; i < 8; i++) sheet.ask(i < 7 ? 6 - i : 9, keys[i], lamps[i], 0.13);
    },
    frame() {
      st[0] += 1;
      const f = st[0] | 0;
      // Two frames of three something moves, now a person and now a thing, near and far.
      if (f % 3 !== 0) {
        const e = bones[f % 12].matrixWorld.elements;
        e[12] += px[f & (POSES - 1)] * 1e-7;
        const g = movers[f % movers.length].matrixWorld.elements;
        g[13] += pd[f & (POSES - 1)] * 1e-3;
      }
      const v = (f >> 3) & 63;
      sheet.step[0] += pd[f & (POSES - 1)];
      kept.begin();
      if (kept.look(scene, LAMP_MASK, cameras[v], views[v], house, seen)) kept.draw(round);
      drawn += kept.turns.drawnNow;
    },
    said: () => ({ of: kept.casters.met, did: Math.round((100 * drawn) / st[0]) }),
  };
}

/** The drawing pass, its modules loaded for it alone: they build the air's tables as they come. */
async function glow(): Promise<Path> {
  type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
  const { GpuLampPass } = await import('../../../src/core/gpu/gpuLamps.ts');
  const { AIR } = await import('../../../src/sky/air/airApi.ts');
  const { makeAirTables } = await import('../../../src/sky/air/airTables.ts');
  const { markSeeTarget } = await import('../../../src/sky/air/airSee.ts');
  const { markMotionTarget } = await import('../../../src/core/gpu/motion.ts');
  const { LAMP_FEED } = await import('../../../src/sky/air/lampAir.ts');
  const card: Any = { reversedDepthBuffer: true, autoClear: false, shadowMap: { enabled: false }, getRenderTarget: () => null, setRenderTarget() {}, render() {}, compute() {}, compileComputeAsync: () => Promise.resolve(), getClearColor: (c: THREE.Color) => c, getClearAlpha: () => 1, setClearColor() {} };
  AIR.tables = makeAirTables(card, newAirRecord());
  AIR.frame.on = true;
  const target = new THREE.RenderTarget(64, 36, { type: THREE.HalfFloatType, samples: 0, depthTexture: new THREE.DepthTexture(64, 36, THREE.FloatType), count: 4 });
  markMotionTarget(target);
  markSeeTarget(target);
  const l = new Lamps(MURK);
  const gold = lampOf('fx_pt_light_streetlamp_gold')!;
  for (let i = 0; i < 300; i++) l.put({}, gold, ((i * 7919) % 900) - 450.4, 5.3, ((i * 104729) % 900) - 450.7, 0.14, true, false);
  l.air = newAirRecord();
  l.sine = -0.5;
  l.step();
  LAMP_FEED.lamps = l;
  const pass = new GpuLampPass(card, target);
  if (pass.materials().length !== 4) throw new Error('the pass made no programs');
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
  const e = camera.matrixWorld.elements;
  for (let i = 0; i < 16; i++) e[i] = 0.5;
  const ctx: Any = { renderer: card, near: 0.05, far: 9000.5, inside: false, space: false, cameraSubmerged: false, camera, cameraPos: new THREE.Vector3(0.5, 0.5, 0.5) };
  const input: Any = { width: 64, height: 36, texture: new THREE.Texture() };
  const rows = (pass as Any).rows as THREE.InstancedInterleavedBuffer;
  let ran = 0;
  return {
    frames: 60_000,
    settings: [0.37, 1],
    set(v) {
      LAMP_TUNE.glow = v;
    },
    between(attempt) {
      l.put({}, gold, attempt * 31.7, 6, 40.2, 0.14, true, false);
      l.step();
    },
    frame() {
      st[0] += 1;
      const p = (st[0] | 0) & (POSES - 1);
      e[0] = px[p];
      e[2] = pz[p];
      e[8] = -pz[p];
      e[10] = px[p];
      e[12] = px[p];
      e[13] = py[p];
      if (!pass.enabled(ctx)) return;
      pass.prepare(ctx);
      pass.render(ctx, input, null);
      // What three does with the rows once the card has them.
      rows.clearUpdateRanges();
      if (rows.updateRanges[0].count === LAMP_FEED.lamps!.show.count * 12) ran++;
    },
    said: () => ({ of: l.count, did: Math.round((100 * ran) / st[0]) }),
  };
}

const path = process.argv[2] === 'shadows' ? shadows() : process.argv[2] === 'glow' ? await glow() : record();
const frame = path.frame;
/** The loop round the frame, kept out of the optimizer. */
function frames(n: number): void {
  for (let i = 0; i < n; i++) frame();
}
try {
  new Function('f', '%NeverOptimizeFunction(f)')(frames);
} catch {
  // Without the flag the loop is left to the compiler.
}

let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));
const settle = async () => {
  await tick();
  await tick();
};

const N = path.frames;
/** What the reading itself makes, one window whatever its length: read once with no frames in it. */
let reading = Infinity;
for (let i = 0; i < 4; i++) {
  (globalThis as unknown as { gc: (o?: { type: string }) => void }).gc({ type: 'minor' });
  await settle();
  const before = young();
  frames(0);
  reading = Math.min(reading, Math.max(0, young() - before));
}
let worst = { made: -1, scavenges: 0 };
for (const v of path.settings) {
  path.set(v);
  frames(Math.min(3000, N));
  let own = { made: Infinity, scavenges: Infinity };
  for (let attempt = 0; attempt < 3; attempt++) {
    // An event between two windows, whose frames start from what that left.
    path.between(attempt);
    frames(1000);
    (globalThis as unknown as { gc: (o?: { type: string }) => void }).gc({ type: 'minor' });
    await settle();
    scavenges = 0;
    const before = young();
    frames(N);
    const made = Math.max(0, young() - before - reading);
    await settle();
    if (scavenges < own.scavenges || (scavenges === own.scavenges && made < own.made)) own = { made, scavenges };
    if (own.scavenges === 0 && own.made <= 0) break;
  }
  if (own.scavenges > worst.scavenges || (own.scavenges === worst.scavenges && own.made > worst.made)) worst = own;
}
const t0 = performance.now();
frames(1000);
const ms = (performance.now() - t0) / 1000;
console.log(JSON.stringify({ frames: N, made: worst.made, scavenges: worst.scavenges, reading, ...path.said(), ms }));
process.exit(0);
