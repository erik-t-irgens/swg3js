// The sweep in play on WebGPU (the Effects switch, a chain made again, a quality tier), the world's half of it, in node: the
// game's own methods (`World.sweepInPlay` and what it stands on, `PortalRenderer.eachRoomSeen`) lifted out of their files and
// run over a small scene, the warm-up under them standing in and recording what it is handed. The warm-up's own half, the
// clock and what of a sweep it makes, is `gpuWarmTurns.test.ts`'s.
//
//  1. what a frame can draw from where the camera stands is handed over to be made whole: everything shown under all it hangs
//     from, whichever way the camera looks, and what is hidden between frames, the rooms seen from there and the region tiers'
//     bundles;
//  2. the scene is walked again until a walk finds nothing that came in meanwhile, at most so many times;
//  3. what an Effects switch's own handovers have made for its target already is not taken again;
//  4. what is left is handed over behind the new picture a frame after the change-over, the nearest first, and not at all
//     where a newer sweep has begun;
//  5. the rooms seen: the camera's own building whole, of the others the rooms marked seen with their doors and furniture;
//  6. until an Effects off changes over, the old chain draws every pass it drew, and the clouds' shade on the ground changes over
//     with the picture; a new chain is shown only once its clouds can draw (`App.reconcileEffects`, lifted likewise).
//
// Run: node tools/swg/tests/gpuSweepInPlay.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import * as THREE from 'three';
import { FX_DEFAULTS, FX_PASSES, fxPassWanted } from '../../../src/core/fxRegistry.ts';
import { BUNDLE_TUNE, TierBundles } from '../../../src/core/gpu/bundles.ts';
import { STENCIL_PATCH } from '../../../src/core/gpu/patchStencilBundles.ts';
import { SUN_STATE, SUN_U, cloudSunDown, cloudSunHold } from '../../../src/sky/clouds/cloudSun.ts';
import { maskSeen } from '../../../src/world/furnitureHost.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};
const ROOT = join(import.meta.dirname, '..', '..', '..');
const text = (rel: string): string => readFileSync(join(ROOT, ...rel.split('/')), 'utf8').replace(/\r\n/g, '\n');
/** A class's member as its file has it, from the line `head` begins to its closing brace (or its line's end, a field). */
const member = (src: string, head: string): string => {
  const at = src.indexOf(`\n  ${head}`);
  assert.ok(at > 0 && src.indexOf(`\n  ${head}`, at + 1) < 0, `it stands there once: ${head}`);
  const line = src.slice(at + 1, src.indexOf('\n', at + 1));
  return line.endsWith('{') ? src.slice(at + 1, src.indexOf('\n  }\n', at) + 4) : line;
};
/** The game's own members as a class of their own, over whatever a test puts on it. */
const lifted = (rel: string, heads: string[], names: Record<string, unknown>): new () => Any => {
  const src = text(rel);
  const body = stripTypeScriptTypes(`class Lifted {\n${heads.map((h) => member(src, h)).join('\n')}\n}`);
  return new Function(...Object.keys(names), `${body}\nreturn Lifted;`)(...Object.values(names)) as new () => Any;
};

/** What the warm-up was handed, in order; `during` runs while a sweep is waited for. */
interface Handed {
  whole: THREE.Object3D[];
  others: THREE.Object3D[];
}
let sweeps: Handed[] = [];
let rests: THREE.Object3D[][] = [];
let during: (n: number) => void = () => undefined;
/** The region tiers' bundles, the game's own, as the runtime holds them. */
let bundles = new TierBundles();
BUNDLE_TUNE.on = STENCIL_PATCH.on = STENCIL_PATCH.applied = true;
const GPU = {
  webgpu: true,
  rt: {
    get bundles(): TierBundles {
      return bundles;
    },
    sweep: async (whole: THREE.Object3D[], others: THREE.Object3D[], list: (o: readonly THREE.Object3D[]) => void): Promise<void> => {
      sweeps.push({ whole: [...whole], others: [...others] });
      list([...whole, ...others]);
      await Promise.resolve();
      during(sweeps.length);
    },
    sweepRest: (objects: THREE.Object3D[], list: (o: readonly THREE.Object3D[]) => void): void => {
      rests.push([...objects]);
      list(objects);
    },
  },
};
const WorldPart = lifted('src/world/world.ts', ['private eachDrawable(', 'private async sweepInPlay(', 'private sweepNo = 0;', 'private sweepBehind(', 'gpuSwitchOver(): void {', 'readonly gpuSwitchLast = '], { GPU });

const mat = new THREE.MeshBasicMaterial();
const box = new THREE.BufferGeometry();
const mesh = (name: string, under: THREE.Object3D, x = 0): THREE.Mesh => {
  const m = new THREE.Mesh(box, mat);
  m.name = name;
  m.position.x = x;
  under.add(m);
  return m;
};
/** A small town: a house in sight, one under a hidden block, a hidden one by itself, a room, and a plant that stands in nothing. */
function town(): { w: Any; frames: (() => void)[]; scene: THREE.Scene; o: Record<'house' | 'block' | 'hidden' | 'room' | 'attic' | 'plant', THREE.Mesh>; rooms: THREE.Object3D[]; compiled: { objects: THREE.Object3D[]; target: unknown }[] } {
  const scene = new THREE.Scene();
  const block = new THREE.Group();
  block.visible = false;
  scene.add(block);
  const o = {
    house: mesh('house', scene, 5),
    block: mesh('block', block, 30),
    hidden: mesh('hidden', scene, 10),
    room: mesh('room', scene, 2),
    attic: mesh('attic', scene, 20),
    plant: mesh('plant', new THREE.Group()),
  };
  o.hidden.visible = o.room.visible = o.attic.visible = false;
  scene.updateMatrixWorld(true);
  const rooms: THREE.Object3D[] = [o.room];
  const compiled: { objects: THREE.Object3D[]; target: unknown }[] = [];
  const frames: (() => void)[] = [];
  const w = new WorldPart();
  Object.assign(w, {
    scene,
    renderer: {},
    camera: new THREE.PerspectiveCamera(),
    gpuSwitch: null,
    portals: { eachRoomSeen: (each: (x: THREE.Object3D) => void) => rooms.forEach(each) },
    compileFor: (_r: unknown, _c: unknown, objects: THREE.Object3D[], target: unknown) => compiled.push({ objects: [...objects], target }),
    compileTarget: () => 'the frames\' own',
    nextFrame: () => new Promise<void>((res) => frames.push(res)),
  });
  sweeps = [];
  rests = [];
  bundles = new TierBundles();
  during = () => undefined;
  return { w, frames, scene, o, rooms, compiled };
}
const names = (l: readonly THREE.Object3D[]): string => l.map((o) => o.name).join(' ');
const said: [number, number][] = [];
const say = (done: number, total: number): void => void said.push([done, total]);
/** The frame a sweep's rest waits for, and what it does then. */
const frame = async (frames: (() => void)[]): Promise<void> => {
  while (frames.length) frames.shift()!();
  await new Promise((r) => setImmediate(r));
};

// ---------------------------------------------------------------- 1 and 2. what is in sight, and what comes in meanwhile
{
  const t = town();
  await t.w.sweepInPlay(t.w.renderer, t.w.camera, 'chain', [t.o.plant], say);
  ok(sweeps.length === 1 && names(sweeps[0].whole) === 'house room', `what is shown and the rooms seen from here are made whole (${names(sweeps[0].whole)})`);
  ok(names(sweeps[0].others) === 'plant block hidden attic', `and the stand-ins and all that is hidden are looked through for new programs (${names(sweeps[0].others)})`);
  ok(t.compiled.length === 1 && t.compiled[0].target === 'chain' && t.compiled[0].objects.length === 6 && said.at(-1)!.join() === '6,6', 'each listed for the target the caller changes over to, and counted for the notice');
  const last = t.w.gpuSwitchLast;
  ok(last.settled && last.rounds === 2 && last.whole === 2 && last.others === 4, `the last walk finds nothing (${last.rounds} walks)`);
}
{
  // A region tier's still meshes hang in a bundle, which the last frame left hidden: its last pass was the rooms' own, which
  // draws none of them, and one tier stands behind the camera, too far for the sun's shadows.
  const t = town();
  const tier = (x: number, ...of: string[]): THREE.InstancedMesh[] => {
    const meshes = of.map((name) => {
      const m = new THREE.InstancedMesh(new THREE.BoxGeometry(), mat, 1);
      m.name = name;
      m.setMatrixAt(0, new THREE.Matrix4().makeTranslation(x, 0, 0));
      m.computeBoundingSphere();
      t.scene.add(m);
      return m;
    });
    bundles.mark(of, meshes, meshes.length, () => false);
    bundles.take(of, t.scene);
    return meshes;
  };
  t.w.camera.lookAt(1, 0, 0);
  t.w.camera.updateMatrixWorld();
  const ahead = tier(20, 'lamp', 'lamp far off');
  const behind = tier(-20, 'wall');
  ahead[1].visible = false;
  bundles.frame(t.w.camera);
  bundles.pass(true);
  bundles.pass(false);
  ok(!bundles.root.visible && ahead[0].parent!.visible && !behind[0].parent!.visible && behind[0].parent!.parent === bundles.root, 'between frames the bundles are hidden, and the one the view does not meet is hidden itself');
  await t.w.sweepInPlay(t.w.renderer, t.w.camera, 'chain', [], say);
  ok(names(sweeps[0].whole) === 'house room lamp wall' && names(sweeps[0].others) === 'block hidden attic lamp far off', `their meshes are made whole all the same, whichever way the camera looks, and one hidden by itself is not (${names(sweeps[0].whole)})`);
}
{
  const t = town();
  let late: THREE.Mesh | null = null;
  during = (n) => {
    if (n !== 1) return;
    // While the first round is made: a passer-by comes in, and the hidden house is shown.
    late = mesh('late', t.scene, 1);
    t.o.hidden.visible = true;
  };
  await t.w.sweepInPlay(t.w.renderer, t.w.camera, 'chain', [], say);
  ok(sweeps.length === 2 && names(sweeps[1].whole) === 'hidden late' && sweeps[1].others.length === 0, `what came into sight meanwhile is made whole before the change-over, hidden till then or not there at all (${names(sweeps[1].whole)})`);
  ok(late !== null && t.w.gpuSwitchLast.settled && t.w.gpuSwitchLast.rounds === 3, 'and the walk after it finds nothing');
}
{
  const t = town();
  during = (n) => void mesh(`crowd ${n}`, t.scene);
  await t.w.sweepInPlay(t.w.renderer, t.w.camera, 'chain', [], say);
  ok(t.w.gpuSwitchLast.rounds === 6 && sweeps.length === 6 && !t.w.gpuSwitchLast.settled, 'where something comes in for ever it ends after six walks and says it did not settle');
}

// ---------------------------------------------------------------- 3 and 4. an Effects switch, and what is left
{
  const t = town();
  const whole = new WeakSet<THREE.Object3D>();
  // The room was handed over by somebody else while the switch was under way, and made for both targets.
  whole.add(t.o.room);
  t.w.gpuSwitch = { target: 'chain', whole };
  await t.w.sweepInPlay(t.w.renderer, t.w.camera, 'chain', [], say);
  ok(names(sweeps[0].whole) === 'house', "what the switch's own handovers have made for its target is not taken again");
  await frame(t.frames);
  ok(rests.length === 0, 'and nothing of the rest is begun before the picture has changed over');
  t.w.gpuSwitchOver();
  ok(rests.length === 0 && t.frames.length === 1, "nor in the change-over's own frame");
  await frame(t.frames);
  ok(rests.length === 1 && names(rests[0]) === 'hidden attic block', `then everything with no buffers of its own is handed over, the nearest first (${names(rests[0])})`);
  ok(t.compiled.at(-1)!.target === "the frames' own" && t.w.gpuSwitchLast.behind === 3, 'listed for the target drawn into by then');
}
{
  const t = town();
  await t.w.sweepInPlay(t.w.renderer, t.w.camera, 'chain', [], say);
  await frame(t.frames);
  ok(rests.length === 1 && names(rests[0]) === 'hidden attic block', 'a quality tier, whose target is the one drawn into, hands over its own rest');
  // Off, on, off quickly: the first one's rest is not begun once the second has.
  await t.w.sweepInPlay(t.w.renderer, t.w.camera, 'chain', [], say);
  const first = t.frames.length;
  await t.w.sweepInPlay(t.w.renderer, t.w.camera, 'other', [], say);
  rests = [];
  await frame(t.frames);
  ok(first === 1 && rests.length === 1, 'and where a newer sweep has begun only the newest says what is left');
  // A world left meanwhile: there is no camera to list for.
  await t.w.sweepInPlay(t.w.renderer, t.w.camera, 'chain', [], say);
  t.w.camera = null;
  rests = [];
  await frame(t.frames);
  ok(rests.length === 0, 'nor is anything begun with no camera to draw it');
}

// ---------------------------------------------------------------- 5. the rooms seen
{
  const Portals = lifted('src/world/portalRender.ts', ['eachRoomSeen(', 'private tellRooms('], { maskSeen });
  const g = new THREE.Group();
  const building = (name: string): Any => ({
    interior: [mesh(`${name} hall`, g), mesh(`${name} cellar`, g), mesh(`${name} stairs`, g)],
    interiorCell: [1, 2],
    doors: { ready: true, inner: [mesh(`${name} door`, g)], innerCells: [1, 2] },
    furniture: [
      { routed: true, ready: true, lo: 1 << 2, hi: 0, any: false, mesh: mesh(`${name} barrels`, g) },
      { routed: true, ready: false, lo: 0, hi: 0, any: true, mesh: mesh(`${name} not ready`, g) },
      { routed: false, ready: true, lo: 0, hi: 0, any: true, mesh: mesh(`${name} not routed`, g) },
    ],
  });
  const a = building('a');
  const b = building('b');
  const seen = new Map<Any, Uint8Array>([[a, new Uint8Array([0, 1, 0])], [b, new Uint8Array([0, 0, 0])]]);
  const p = new Portals();
  Object.assign(p, { camCell: { building: null }, near: [null, a, b], vis: { anySeen: (x: Any) => seen.get(x)!.some((s) => s !== 0), seenOf: (x: Any) => seen.get(x)! } });
  const told = (): string => {
    const out: THREE.Object3D[] = [];
    p.eachRoomSeen((o: THREE.Object3D) => out.push(o));
    return names(out);
  };
  ok(told() === 'a hall a stairs a door', `from outside: the rooms seen, a mesh whose room is not known, and the door between a seen room and another (${told()})`);
  p.camCell.building = b;
  ok(told() === 'b hall b cellar b stairs b door b barrels', `from inside: the whole of the building stood in, and no other (${told()})`);
}

// ---------------------------------------------------------------- 6. what is drawn until the change-over
{
  const App = lifted('src/main.ts', ['private async reconcileEffects(', 'private gpuChangedOver('], {
    GPU,
    VOL_TUNE: { on: false },
    VOL_HATCH_OFF: true,
    VOL_WARM_NOTICE: '',
    machineAside: () => '',
    compilerVerdict: () => null,
    requestAnimationFrame: (f: () => void) => setImmediate(f),
    CHAIN_NEW_FOR: 3,
    cloudSunDown,
  });
  Object.assign(GPU.rt, { chain: { atLoad: true } });
  /** A chain as `PostFX` keeps its settings (`configure` copies them), and what the registry's own rule draws by them. */
  let cloudsIn: () => void = () => undefined;
  const clouds = { readyToDraw: () => new Promise<void>((done) => (cloudsIn = done)) };
  const chainOf = (settings: Any): Any => {
    const own = { ...settings };
    return { compileTarget: 'chain', gone: false, configure: (s: Any) => Object.assign(own, s), warmUp: async () => undefined, setSize: () => undefined, reset: () => undefined, pass: (id: string) => (id === 'clouds' ? clouds : undefined), dispose(): void { this.gone = true; }, drawn: () => FX_PASSES.filter((p) => fxPassWanted(p, own)).map((p) => p.id).join(' ') };
  };
  const settings = { ...FX_DEFAULTS, effects: true } as Any;
  const app = new App();
  const under: string[] = [];
  let answer: () => void = () => undefined;
  Object.assign(app, {
    settings,
    postfx: chainOf(settings),
    fxBusy: false,
    fxAgain: false,
    fxRemake: false,
    newChainFrames: 0,
    inWorld: true,
    volWarming: false,
    wispWarming: new Set(),
    lastPrograms: 0,
    renderer: { info: { programs: [] } },
    notice: { set: () => undefined },
    syncPreviewEffects: () => undefined,
    makePostFX: () => chainOf(settings),
    world: {
      gpuSwitch: null,
      gpuSwitchOver: () => undefined,
      compileAllAsync: () => {
        under.push(app.postfx?.drawn() ?? 'no chain');
        return new Promise<void>((done) => (answer = done));
      },
    },
  });
  const move = async (on: boolean): Promise<void> => {
    settings.effects = on;
    void app.reconcileEffects();
    await new Promise((r) => setTimeout(r, 30));
  };
  const settle = async (): Promise<void> => {
    answer();
    await new Promise((r) => setTimeout(r, 30));
  };
  const old = app.postfx;
  const whole = old.drawn();
  ok(['haze', 'clouds', 'taa', 'exposure'].every((id) => whole.split(' ').includes(id)), `with Effects on the chain draws among others the haze, the clouds, the smoothing and the eye (${whole.split(' ').length} passes)`);
  await move(false);
  ok(app.postfx === old && under.at(-1) === whole && !old.gone, 'while an Effects off is made ready the old chain goes on drawing every pass it drew');
  await move(true);
  await settle();
  ok(app.postfx === old && old.drawn() === whole && !old.gone && !app.fxBusy, 'turned on again meanwhile, it stays, as it was');
  // The clouds' shade on the ground, as the clouds' pass leaves it at the end of a frame it drew.
  const shaded = (): void => {
    SUN_U.cs0.x = 1;
    SUN_STATE[0] = 0;
  };
  shaded();
  await move(false);
  cloudSunHold();
  ok(SUN_U.cs0.x === 1, "the clouds' shade stays on the ground as long as the old picture is drawn");
  shaded();
  await settle();
  ok(app.postfx === null && old.gone && !app.fxBusy, 'and the chain goes when the new picture is ready');
  cloudSunHold();
  ok(SUN_U.cs0.x === 0 && app.newChainFrames === 0,'the shade with it, in the very first frame drawn without the clouds');
  const swept = under.length;
  await move(true);
  answer();
  await new Promise((r) => setTimeout(r, 30));
  ok(app.postfx === null && app.newChainFrames === 0 && under.length === swept, "an Effects on goes on drawing the plain picture while it is made ready, and as long as the new chain's clouds cannot draw");
  cloudsIn();
  await new Promise((r) => setTimeout(r, 30));
  ok(app.postfx === null && under.length === swept + 1, 'then the world is made ready, last, so its end is the change-over');
  shaded();
  await settle();
  cloudSunHold();
  ok(app.postfx?.drawn() === whole && app.newChainFrames === 3 && SUN_U.cs0.x === 1, 'and then the chain is new for three frames');
  // What the frame makes of that: the eye's word before the draw, the clouds' in it.
  const main = text('src/main.ts');
  const eye = main.indexOf('e.loading = this.traveling || this.loadingScreen.opaque || this.newChainFrames > 0;');
  ok(eye > 0 && main.indexOf('this.drawFrame();', eye) > eye && main.includes('BAKE_QUICK.screen = this.loadingScreen.opaque || this.newChainFrames > 0 ? 1 : 0;'), 'in which the eye takes its answer at once and the clouds bake their light whole');
}

console.log(`gpuSweepInPlay: ${checks} checks passed`);
