// The planet wave (7 December), its first item: every planet of a space zone whole on the first loading screen (the owner's
// "they all load fully when loading in"). The game's own code under node: the warm-up (`patchWarm.ts`, installed over a
// stand-in renderer as `gpuWarmKey.test.ts` installs it), the looks' bakes and kits (`lookBake.ts`, the viewer's `generate.js`
// and `build.js`), the look bodies (`lookBody.ts`) and the screen's one deadline (`lookBodyMath.ts`). The stand-in's pipelines
// land when the test says, and as three's cache does it hands a pipeline already asked back with no promise at all; the
// warm-up's 30 s timer (`WARM_TUNE.landMs`) and the screen's minute (`LOOK_BODY_TUNE.kitWaitMs`) are shortened a hundredfold,
// so 260 ms here is the study's 26 s. Run: node tools/swg/tests/lookKitLanding.test.ts
//   1. a kit landing at 26 of 60 s is kept (a 25 s rule put it off before), and its body made whole;
//   2. a kit the warm-up's timer counted lost and that lands after is kept;
//   3. a kit landing after the deadline is put off, and nothing waits past the deadline for it;
//   4. the screen's start (`warm`), the wait (`make`) and the bakes ask one kit by one key, its size apart;
//   5. `make` refuses a bake that drew nothing (baked again within the deadline, and put off if it never draws), and keeps one
//      that draws at its second try;
//   6. one deadline spans `make` and the flat picture's fallback;
//   7. the loading screen holds on the looks (`settle`, `World.looksHeld`) within the deadline and its grace;
//   8. the set each kit's passes were asked against is let go once they answer (the study's orphan sets);
//   9. (item 2) a planet kept on this computer is laid from its file, its kit never asked;
//  10. (the check's defect) a planet kept at one bake size and shown at another has its kit asked early all the same.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const PW = await import('../../../src/core/gpu/patchWarm.ts');
const M = await import('../../../src/sky/bodies/lookBodyMath.ts');
const K = await import('../../../src/sky/look/lookBake.ts');
const G: Any = await import('../../../src/sky/look/generate.js');
const LK: Any = await import('../../../src/sky/look/looks.js');
const LB = await import('../../../src/sky/bodies/lookBody.ts');

// ---------------------------------------------------------------- the stand-in renderer and the warm-up over it
/**
 * Milliseconds from a bake kit's pipeline's ask to its landing, read as the warm-up builds each item (the scenario's); a body's
 * own programs (its sphere, air and clouds) land `bodyLandIn` after theirs.
 */
let landIn = 0;
const bodyLandIn = 10;
/** The bake kits' pass materials (every preset's), told from a body's own. */
const kitMats = new WeakSet<object>();
/** Three's pipeline cache: a material asked once has its pipeline there, and a second ask is handed it with no promise. */
const cached = new WeakSet<object>();
/** Each read-back answers a drawn picture, or one all of one texel (a pass the card never drew), by the scenario. */
let reads: 'drawn' | 'blank' = 'drawn';
let blankReadsLeft = 0;
const drawn = (n: number): Uint8Array => {
  const a = new Uint8Array(n);
  for (let i = 0; i < a.length; i++) a[i] = (i * 37 + 11) & 255;
  return a;
};
const blank = (n: number): Uint8Array => {
  // the renderer's clear on this card: black and opaque (every undrawn texel alike)
  const a = new Uint8Array(n);
  for (let i = 3; i < a.length; i += 4) a[i] = 255;
  return a;
};
const ctx = { id: 3 };
const r: Any = {
  _renderTarget: null,
  _currentRenderContext: null,
  _currentSourceMaterial: null,
  depth: true,
  stencil: true,
  shadowMap: { enabled: false },
  getRenderTarget(): unknown {
    return this._renderTarget;
  },
  setRenderTarget(t: unknown): void {
    this._renderTarget = t;
  },
  getActiveCubeFace: () => 0,
  getActiveMipmapLevel: () => 0,
  _createObjectPipeline: null,
  _objects: { get: (object: THREE.Object3D, material: THREE.Material) => ({ object, material, context: ctx, getNodeBuilderState() {}, getCacheKey: () => 1, drawRange: null, group: null }) },
  _geometries: { updateForRender() {} },
  _nodes: { updateForRender() {} },
  _bindings: { updateForRender() {} },
  _pipelines: {
    get: () => ({}),
    getForRender: (ro: Any, promises: Promise<unknown>[]) => {
      if (cached.has(ro.material)) return;
      cached.add(ro.material);
      promises.push(sleep(kitMats.has(ro.material) ? landIn : bodyLandIn));
    },
  },
  backend: { createRenderPipeline: () => undefined },
  render() {},
  clear() {},
  getClearColor: (c: THREE.Color) => c,
  getClearAlpha: () => 1,
  setClearColor() {},
  getDrawingBufferSize: (v: THREE.Vector2) => v.set(1920, 1080),
  // (item 2) a kept bake's layers laid into its targets
  copyTextureToTexture() {},
  readRenderTargetPixelsAsync: async (_t?: unknown, _x = 0, _y = 0, w = 1, h = 1) => {
    if (reads === 'blank' || blankReadsLeft > 0) {
      if (blankReadsLeft > 0) blankReadsLeft--;
      return blank(w * h * 4);
    }
    return drawn(w * h * 4);
  },
};
/** Three's own walk, as far as the warm-up uses it (as `gpuWarmKey.test.ts`'s): every drawable listed through its hook. */
function nativeCompileAsync(root: THREE.Object3D, camera: THREE.Camera, scene: THREE.Object3D | null): Promise<void> {
  r._currentRenderContext = ctx;
  root.traverse((o: Any) => {
    if (o !== root && o.material) r._createObjectPipeline.call(r, o, o.material, scene ?? root, camera, { id: 1 }, null, null, undefined);
  });
  return Promise.resolve();
}
PW.WARM_PATCH.applied = true;
PW.WARM_PATCH.on = true;
const warm = PW.installWarm(r, nativeCompileAsync as never, { shadowNodes: () => [], lampRound: () => null, loading: () => true });
// the game's runtime hands `compileAsync` to the warm-up (`start.ts`' `RT_HOOKS.compile`)
r.compileAsync = (scene: THREE.Object3D, camera: THREE.Camera, target?: THREE.Scene | null) => warm.compile(scene, camera, target ?? null);

// the warm-up's 30 s timer and the screen's minute, a hundredfold shorter (the old 25 s rule, 250 ms here)
const SCALE = 100;
PW.WARM_TUNE.landMs = 30000 / SCALE;
M.tuneLookBodies({ kitWaitMs: 60000 / SCALE, retryMs: 20, holdGraceMs: 5000 / SCALE });
const D = M.LOOK_BODY_TUNE.kitWaitMs;

// every set a kit's passes are asked against, to see that each is let go (item 8)
const warmedSets: Any[] = [];
const warmOwn = G.GeneratedSet.prototype.warm;
G.GeneratedSet.prototype.warm = function (this: Any, ...a: unknown[]) {
  warmedSets.push(this);
  return warmOwn.apply(this, a);
};

/** A look made whole as the bodies make it (each scenario its own recipe, so its own kit). */
const lookOf = (preset: string): Any => LK.makeLook(G.presetLook(preset));
const group = new THREE.Group();
/** A space planet's plan, as `spaceLookPlans` makes it. */
const planOf = (place: string, look: Any): Any => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 4), new THREE.MeshBasicMaterial());
  mesh.position.set(0, 0, -4000);
  mesh.scale.setScalar(600);
  return { place, id: place, look, record: null, where: 'space', mesh, radius: 1, item: -1, group, order: 0, halfRad: Math.asin(600 / 4000), fovDeg: 60 };
};
LB.LOOK_BODY_IN.screenH = 1080;

// the presets used: one recipe each, so one kit each (a kit is its recipe, version, blend and features)
const PRESETS = Object.entries(G.PRESETS as Record<string, Any>)
  .filter(([, p]) => p.recipe && !p.shape && !p.volume)
  .map(([id, p]) => ({ id, key: K.kitKeyOf(LK.makeLook(G.presetLook(id))) , recipe: p.recipe }));
const byKit = new Map<string, string>();
for (const p of PRESETS) if (!byKit.has(p.key)) byKit.set(p.key, p.id);
for (const id of byKit.values()) for (const m of G.kitMaterials(LK.makeLook(G.presetLook(id)).generated, true)) kitMats.add(m);
const kitsOwn = [...byKit.values()];
ok(kitsOwn.length >= 7, `the viewer's presets give ${kitsOwn.length} kits of their own (each scenario takes one never asked before)`);
let nextKit = 0;
const freshLook = (): Any => lookOf(kitsOwn[nextKit++]);

// ---------------------------------------------------------------- 1. a kit landing at 26 of 60 s is kept
{
  const look = freshLook();
  M.beginLookScreen(performance.now());
  landIn = 26000 / SCALE;
  const t0 = performance.now();
  const putOff: string[] = [];
  const asked0 = K.LOOK_BAKE_STATS.kitsAsked;
  const making = LB.LookBodies.make(r, [planOf('one', look)], 2, putOff);
  await sleep(0);
  const tr = performance.now() - t0;
  ok(K.LOOK_BAKE_STATS.kitsAsked === asked0 + 1 && tr < 30, `make asks the kit as it begins, before any wait (${tr.toFixed(0)} ms), and waits on every kit side by side`);
  const set = await making;
  const took = performance.now() - t0;
  ok(set.count === 1 && !putOff.length && took >= landIn - 5 && took < D, `a kit landing at 26 of the screen's 60 s is kept and its body made whole on the same screen (${took.toFixed(0)} ms of ${D}; the 25 s rule it replaces is ${25000 / SCALE} ms here)`);
  set.dispose(() => {});
  M.endLookScreen();
}

// ---------------------------------------------------------------- 1b. a gas's own bake waits for its program too
// A comet or a nebula bakes its noise by one program of its own, which no kit holds: the first bake built it in its draw, and a jump
// to Yavin 4 held a frame of its tunnel for a second.
{
  const V: Any = await import('../../../src/sky/look/volume.js');
  let asked = 0;
  let bakedAt = -1;
  let ownStage: unknown = null;
  let drawnStage: unknown = null;
  const GPU3: Any = await import('three/webgpu');
  new GPU3.QuadMesh(new GPU3.NodeMaterial()).render({ render: (o: Any) => { drawnStage = o.material.vertexNode; } });
  const wasAsk = r._pipelines.getForRender;
  r._pipelines.getForRender = (ro: Any, promises: Promise<unknown>[]) => {
    if (ro.material.name !== 'volume-bake') return wasAsk(ro, promises);
    asked++;
    ownStage = ro.material.vertexNode ?? null;
    promises.push(sleep(120));
  };
  const wasBake = V.VolumeSet.prototype.bake;
  V.VolumeSet.prototype.bake = function (this: Any) {
    bakedAt = performance.now();
    this.key = 'baked';
    return Promise.resolve(1);
  };
  const gas = lookOf('v-veil-red');
  M.beginLookScreen(performance.now());
  landIn = 10;
  const t0 = performance.now();
  const putOff: string[] = [];
  const set = await LB.LookBodies.make(r, [planOf('gas', gas), planOf('gas two', lookOf('v-cloud-gold'))], 2, putOff);
  ok(asked === 1 && !putOff.length && set.count === 2, 'the program a gas is baked by is asked once, ahead of both bakes, through the warm-up');
  ok(ownStage !== null && ownStage === drawnStage, "with the vertex stage three's quad draws by, so the program asked for is the one the bake uses");
  ok(bakedAt < 0 || bakedAt - t0 >= 115, `and no gas is baked before it lands (${bakedAt < 0 ? 'none baked here' : `${(bakedAt - t0).toFixed(0)} ms`})`);
  set.dispose(() => {});
  M.endLookScreen();
  r._pipelines.getForRender = wasAsk;
  V.VolumeSet.prototype.bake = wasBake;
}

// ---------------------------------------------------------------- 2. lost by the warm-up's timer, then landed: kept
{
  const look = freshLook();
  M.beginLookScreen(performance.now());
  landIn = 45000 / SCALE;
  const lostBefore = PW.WARM_STATS.pipelinesLost;
  const t0 = performance.now();
  const putOff: string[] = [];
  const set = await LB.LookBodies.make(r, [planOf('two', look)], 2, putOff);
  const took = performance.now() - t0;
  ok(PW.WARM_STATS.pipelinesLost > lostBefore, `the warm-up's timer counted the kit's pipelines lost at ${PW.WARM_TUNE.landMs} ms (${PW.WARM_STATS.pipelinesLost - lostBefore} batches) and answered then`);
  ok(set.count === 1 && !putOff.length && took >= landIn - 5, `and the kit, landing at ${landIn} ms, is kept and its body made whole (${took.toFixed(0)} ms): the landing is the pipelines' own`);
  // a second ask of a pipeline still compiling answers at once with nothing (three's cache): never taken for a landing
  const second: Promise<unknown>[] = [];
  r._pipelines.getForRender({ material: G.kitMaterials(look.generated, true)[0] }, second);
  ok(second.length === 0, "a second ask of a kit's pipeline is handed no promise (three's cache), so the game never asks again to learn of a landing");
  set.dispose(() => {});
  M.endLookScreen();
}

// ---------------------------------------------------------------- 3. landing after the deadline: put off, nothing waits past it
{
  const look = freshLook();
  M.beginLookScreen(performance.now());
  landIn = 90000 / SCALE;
  const t0 = performance.now();
  const putOff: string[] = [];
  const set = await LB.LookBodies.make(r, [planOf('three', look)], 2, putOff);
  const took = performance.now() - t0;
  ok(set.count === 0 && putOff.length === 1 && putOff[0] === 'three', `a kit landing at 90 of 60 s is put off by make (${putOff.length} word)`);
  ok(M.putOffWords(putOff) === "three (its kit not landed by the screen's deadline)", `and the console's line says why (${M.putOffWords(putOff)})`);
  ok(took >= D - 5 && took < D + 60, `and the screen waited ${took.toFixed(0)} ms for it, the deadline's ${D} and no more`);
  M.endLookScreen();
  await sleep(landIn - took + 20);
  const kitThree = ((new K.LookBaker(r).report() as Any).kitList as { kit: string; landed: boolean }[]).find((k) => k.kit === K.kitKeyOf(look));
  ok(kitThree?.landed === true, 'it lands after, for the next screen');
}

// ---------------------------------------------------------------- 3b. a slow kit holds no other
// The study's cold Mustafar: its molten world's kit landed at 72 s, its other planets' at 9 to 48 s, and waited on one plan after
// another the molten world's wait spent the deadline and every planet after it was put off, their own programs left no time.
{
  const slow = freshLook();
  const landed = lookOf(kitsOwn[0]);
  M.beginLookScreen(performance.now());
  landIn = 150000 / SCALE;
  const t0 = performance.now();
  const putOff: string[] = [];
  const plans = [planOf('slow', slow), planOf('quick-a', landed), planOf('quick-b', landed)];
  const set = await LB.LookBodies.make(r, plans, 2, putOff);
  const took = performance.now() - t0;
  const made = (set.report() as Any).made.map((m: Any) => m.place);
  ok(set.count === 2 && made.join() === 'quick-a,quick-b' && putOff.join() === 'slow', `a kit landing at 150 of 60 s, asked first, holds no other plan: the two whose kits had landed are made whole (${made.join(', ')}) and it alone is put off (${putOff.join(', ')})`);
  ok(took >= D - 5 && took < D + 60, `and the screen is decided at its deadline (${took.toFixed(0)} ms of ${D})`);
  set.dispose(() => {});
  M.endLookScreen();
  landIn = 0;
}

// ---------------------------------------------------------------- 4. one kit, one key: the screen's start, the waits and the bakes
{
  const look = freshLook();
  M.beginLookScreen(performance.now());
  landIn = 50;
  const asked0 = K.LOOK_BAKE_STATS.kitsAsked;
  const baker = new K.LookBaker(r);
  baker.warm(look, 'space');
  const afterWarm = K.LOOK_BAKE_STATS.kitsAsked;
  const putOff: string[] = [];
  const set = await LB.LookBodies.make(r, [planOf('four', look)], 2, putOff);
  ok(afterWarm === asked0 + 1 && K.LOOK_BAKE_STATS.kitsAsked === afterWarm && set.count === 1, `the screen's start asked the kit once, and the body's wait found it (${K.LOOK_BAKE_STATS.kitsAsked - asked0} ask)`);
  const sized = (s: number): Any => ({ ...look, generated: { ...look.generated, size: s } });
  ok(K.kitKeyOf(sized(512)) === K.kitKeyOf(sized(1024)) && K.kitKeyOf(sized(1024)) === K.kitKeyOf(sized(2048)) && K.kitKeyOf(look).endsWith('|clouds') === !!look.layers?.clouds?.on, `its key is the kit's identity and its clouds, never its size (${K.kitKeyOf(look)})`);
  const bake = read('src/sky/look/lookBake.ts');
  const warmBody = bake.slice(bake.indexOf("  warm(look: BodyLook, where: 'sky' | 'space'): void"), bake.indexOf('  async bake(id: string'));
  ok(warmBody.length > 100 && !/holds\(/.test(warmBody) && /const key = kitKeyOf\(look\);/.test(warmBody), "the screen's start asks a planet's kit though its flat picture is stored (no `holds` there), under the waits' own key");
  set.dispose(() => {});
  M.endLookScreen();
}

// ---------------------------------------------------------------- 5. make refuses a bake that drew nothing
{
  ok(!K.bakeDrew(blank(4096)) && K.bakeDrew(drawn(4096)) && !K.bakeDrew(new Uint8Array(4096)) && !K.bakeDrew(null), "a read-back all of one texel (the clear, black and opaque on this card, or nought) is no drawn picture");
  const look = freshLook();
  M.beginLookScreen(performance.now());
  landIn = 20;
  reads = 'blank';
  const before = { ...LB.LOOK_SCREEN_STATS };
  const t0 = performance.now();
  const putOff: string[] = [];
  const kids = group.children.length;
  const set = await LB.LookBodies.make(r, [planOf('five', look)], 2, putOff);
  const took = performance.now() - t0;
  ok(set.count === 0 && putOff[0] === 'five' && group.children.length === kids, `a bake that never draws is put off, no card left behind (${LB.LOOK_SCREEN_STATS.rebakes - before.rebakes} bakes again within the deadline)`);
  ok(M.putOffWords(putOff) === "five (its bake still blank at the screen's deadline)", `and the console's line says why (${M.putOffWords(putOff)})`);
  ok(LB.LOOK_SCREEN_STATS.blankBakes === before.blankBakes + 1 && LB.LOOK_SCREEN_STATS.rebakes - before.rebakes >= 2 && took < D + 60, `baked again every ${M.LOOK_BODY_TUNE.retryMs} ms until the deadline (${took.toFixed(0)} ms of ${D})`);
  reads = 'drawn';
  M.endLookScreen();
  // a bake blank at its first read that draws at its second is kept
  const look2 = freshLook();
  M.beginLookScreen(performance.now());
  blankReadsLeft = 1;
  const putOff2: string[] = [];
  const set2 = await LB.LookBodies.make(r, [planOf('five-b', look2)], 2, putOff2);
  ok(set2.count === 1 && !putOff2.length && LB.LOOK_SCREEN_STATS.rebakes > before.rebakes, 'a bake blank at first and drawn when baked again is kept');
  set2.dispose(() => {});
  M.endLookScreen();
}

// ---------------------------------------------------------------- 6. one deadline across make and the fallback
{
  const look = freshLook();
  landIn = 5000;
  M.beginLookScreen(performance.now());
  const putOff: string[] = [];
  const t1 = performance.now();
  const set = await LB.LookBodies.make(r, [planOf('six', look)], 2, putOff);
  const t2 = performance.now();
  const pics = await new K.LookBaker(r).bake('six', look, 2048, true, true);
  const t3 = performance.now();
  ok(set.count === 0 && pics === null, "a kit that does not land: the body and the flat picture both put off");
  ok(t2 - t1 >= D - 5 && t2 - t1 < D + 60 && t3 - t2 < 30, `one deadline for the two: make ${(t2 - t1).toFixed(0)} ms and then the flat picture ${(t3 - t2).toFixed(0)} ms (a fresh minute each before)`);
  ok(M.lookScreenLeft(performance.now()) === 0 && M.LOOK_SCREEN.open, 'the deadline stands spent for the rest of the screen');
  M.endLookScreen();
  ok(M.lookScreenLeft(performance.now()) > D - 5, "and the next screen's waits begin a deadline of their own");
  M.endLookScreen();
}

// ---------------------------------------------------------------- 7. the loading screen holds on the looks
{
  M.beginLookScreen(1000);
  ok(M.lookScreenHolds(1000 + D - 1, true) && M.lookScreenHolds(1000 + D + M.LOOK_BODY_TUNE.holdGraceMs - 1, true), "the screen holds while its looks are made, to the deadline and its grace");
  ok(!M.lookScreenHolds(1000 + D + M.LOOK_BODY_TUNE.holdGraceMs, true) && !M.lookScreenHolds(1000 + 10, false), 'and never past them, nor with no looks being made');
  M.endLookScreen();
  ok(!M.lookScreenHolds(1000 + 10, true), 'nor with no screen open');
  const main = read('src/main.ts');
  const settle = main.slice(main.indexOf('  private async settle(timeoutMs = 30000)'), main.indexOf('    // Every shader compiles now, behind the screen'));
  ok((settle.match(/while \(performance\.now\(\) - t0 < timeoutMs \|\| this\.world\.looksHeld\(\) \|\| \([^\n]*floorStillOwed\(\)\)\) \{\n\s+if \(this\.world\.settled\(this\.player\.worldPos\)\) break;/g) ?? []).length === 2, "`settle`'s two waits on the world go past its 30 s while the world's looks are held");
  const world = read('src/world/world.ts');
  ok(/looksHeld\(\): boolean \{\n\s+if \(!GPU\.webgpu\) return false;\n\s+return lookScreenHolds\(performance\.now\(\), this\.looksMaking > 0 \|\| \(!!this\.planet\?\.space && this\.packLoading\)\);/.test(world) && /if \(GPU\.webgpu\) beginLookScreen\(performance\.now\(\)\);/.test(world.slice(world.indexOf('  async loadPack('))) && (world.match(/this\.looksMaking\+\+;/g) ?? []).length === 2, "the world holds it through its looks' phases (a sky's and a zone's planets), a zone's while its pack loads, and begins the deadline with each pack's load");
  ok(/endLookScreen\(\);\n\s+this\.laterNextLooks\(\);/.test(main), 'the deadline closes as the screen goes, and the next zone\'s kits are put by to be asked then');
}

// ---------------------------------------------------------------- 8. the sets a kit was asked against are let go
{
  await sleep(50);
  ok(warmedSets.length >= 6 && warmedSets.every((s) => s.disposed), `every set a kit's passes were asked against is let go once they answer (${warmedSets.length} sets, ${warmedSets.filter((s) => !s.disposed).length} kept)`);
}

// ---------------------------------------------------------------- 9. (item 2) a planet kept on this computer
// The store's real server (`tools/launcher/bakeStore.mjs`) over a folder of the test's own, and the page's half as it stands: a
// fresh bake drawn whole is kept; a kept look is laid from its file at the next screen with no kit asked and no bake, its
// programs alone compiled; and the screen's start leaves its kit alone.
{
  const { createServer } = await import('node:http');
  const os = await import('node:os');
  const BS: Any = await import('../../launcher/bakeStore.mjs');
  const PS = await import('../../../src/sky/look/planetStore.ts');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swg-bakes-'));
  const server = createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    void BS.handleBakes(req, res, { dir, sub: u.pathname.slice('/__bakes'.length) || '/' });
  });
  await new Promise<void>((res) => server.listen(0, '127.0.0.1', () => res()));
  const port = (server.address() as Any).port as number;
  PS.PLANET_STORE_IO.local = () => true;
  PS.PLANET_STORE_IO.fetch = (url: string, init?: RequestInit) =>
    fetch(`http://127.0.0.1:${port}${url}`, { ...init, headers: { ...((init?.headers as Record<string, string>) ?? {}), ...(init?.method && init.method !== 'GET' ? { origin: `http://127.0.0.1:${port}` } : {}) } });
  await PS.planetStoreHook({ use: true });
  const bakes = (): string[] => fs.readdirSync(dir).filter((f) => f.endsWith('.bake'));
  // a fresh bake (its kit landed on an earlier screen), kept once drawn whole
  landIn = 0;
  M.beginLookScreen(performance.now());
  const setA = await LB.LookBodies.make(r, [planOf('nine', lookOf(kitsOwn[0]))], 2, []);
  for (let i = 0; i < 100 && PS.PLANET_STORE_STATS.writes < 1; i++) await sleep(20);
  const genA = (setA.bakedBodies()[0]?.built.gen ?? null) as Any;
  ok(setA.count === 1 && genA && genA.bakes === 1 && PS.PLANET_STORE_STATS.writes === 1 && bakes().length === 1 && bakes()[0].endsWith(`-${genA.width}.bake`), `a fresh bake drawn whole is kept on this computer, every layer (${bakes().join(', ')})`);
  const W = genA ? genA.width : 2048;
  setA.dispose(() => {});
  M.endLookScreen();
  // the next screen: laid from its file
  M.beginLookScreen(performance.now());
  const setA2 = await LB.LookBodies.make(r, [planOf('nine-again', lookOf(kitsOwn[0]))], 2, []);
  const genA2 = (setA2.bakedBodies()[0]?.built.gen ?? null) as Any;
  ok(setA2.count === 1 && genA2?.filled === 1 && genA2?.bakes === 0 && PS.PLANET_STORE_STATS.hits === 1 && PS.PLANET_STORE_STATS.writes === 1 && (setA2.report() as Any).made[0].kept === true, 'at the next screen it is laid from its file: no bake, nothing written again, its body made whole');
  setA2.dispose(() => {});
  M.endLookScreen();
  // a look whose kit no screen has asked, kept already (its layers handed to the store as a fresh bake hands them)
  const unasked = kitsOwn.slice(nextKit);
  if (unasked.length) {
    const lookB = lookOf(unasked[0]);
    const genB = { ...lookB.generated, size: W };
    const cloudsB = !!lookB.layers.clouds.on;
    const n = W * (W / 2) * 4;
    const layersB = { surface: drawn(n), relief: drawn(n), clouds: cloudsB ? drawn(n) : null, more: G.extraChannels(genB) ? drawn(n) : null };
    ok(await PS.writePlanet(genB, cloudsB, W, W / 2, layersB), 'a look whose kit was never asked is kept');
    const kitB = K.kitKeyOf(lookB);
    const kitsNow = (): string[] => ((new K.LookBaker(r).report() as Any).kitList as { kit: string }[]).map((k) => k.kit);
    const skipped0 = PS.PLANET_STORE_STATS.kitsSkipped;
    const warmed0 = warmedSets.length;
    landIn = 5000; // were its kit asked, it would not land on this screen
    M.beginLookScreen(performance.now());
    const asked = LB.LookBodies.warm(r, [planOf('nine-b', lookB)]);
    new K.LookBaker(r).warm(lookB, 'space');
    const laterB = new K.LookBaker(r).later(lookB, 'space');
    const t0 = performance.now();
    const putB: string[] = [];
    const setB = await LB.LookBodies.make(r, [planOf('nine-b', lookB)], 2, putB);
    const took = performance.now() - t0;
    const genSetB = (setB.bakedBodies()[0]?.built.gen ?? null) as Any;
    ok(asked === 0 && !laterB && PS.PLANET_STORE_STATS.kitsSkipped === skipped0 + 2 && !kitsNow().includes(kitB) && warmedSets.length === warmed0, "the screen's start and the next zone's looks put by leave its kit alone (never asked, no set warmed for it)");
    ok(setB.count === 1 && !putB.length && genSetB?.filled === 1 && genSetB?.bakes === 0 && took < D / 2 && !kitsNow().includes(kitB), `and it stands whole on the screen with no kit and no bake, in ${took.toFixed(0)} ms (its kit would not have landed in ${D})`);
    setB.dispose(() => {});
    M.endLookScreen();
    landIn = 0;
  } else console.log('note no kit of the presets is left unasked: the kit-skip is not tried here');

  // ---------------------------------------------------------------- 10. kept at one size, shown at another: its kit asked early
  // The planet wave's check: a ground sky bakes a look by its need (Mustafar's Jestefad at 4096, Lefrani at 1024) and the orbit at
  // 2048; a kept-at-any-size test skipped the kit at the screen's start and for the next zone, so `make` asked it late, after the
  // pack had loaded. The screen here: its start, then the zone's pack (40 s, scaled), then make; the kit lands 30 s after its ask.
  if (unasked.length > 1) {
    const lookC = lookOf(unasked[1]);
    const cloudsC = !!lookC.layers.clouds.on;
    const P = M.lookSizeFor('space', lookC);
    const W2 = P === 1024 ? 2048 : 1024;
    const genC = { ...lookC.generated, size: W2 };
    const nC = W2 * (W2 / 2) * 4;
    ok(await PS.writePlanet(genC, cloudsC, W2, W2 / 2, { surface: drawn(nC), relief: drawn(nC), clouds: cloudsC ? drawn(nC) : null, more: G.extraChannels(genC) ? drawn(nC) : null }), `a look is kept at ${W2} (a ground sky's bake of it)`);
    ok(PS.planetKeptAt(lookC, [W2]) && !PS.planetKeptAt(lookC, [P]) && !PS.planetKeptAt(lookC, M.lookSizesFor('space', lookC)), `kept at ${W2}, it is not kept at the ${P} its orbit bakes it at`);
    const skySizes = M.lookSizesFor('sky', lookC);
    ok(skySizes[0] === M.lookSizeFor('sky', lookC) && skySizes[skySizes.length - 1] === M.lookSizeFor('sky', lookC, 1e9) && skySizes.every((s, i) => i === 0 || s === 2 * skySizes[i - 1]), `a ground sky not yet planned may bake it at any of ${skySizes.join(', ')}: kept at one of them is not kept for its screen's start`);
    const kitC = K.kitKeyOf(lookC);
    const skipped0 = PS.PLANET_STORE_STATS.kitsSkipped;
    const asked0 = K.LOOK_BAKE_STATS.kitsAsked;
    landIn = 30000 / SCALE;
    M.beginLookScreen(performance.now());
    const t0 = performance.now();
    const putLater = new K.LookBaker(r).later(lookC, 'space');
    new K.LookBaker(r).warm(lookC, 'space');
    const atStart = K.LOOK_BAKE_STATS.kitsAsked - asked0;
    await sleep(40000 / SCALE);
    const tm = performance.now();
    const putC: string[] = [];
    const setC = await LB.LookBodies.make(r, [planOf('ten', lookC)], 2, putC);
    const tookMake = performance.now() - tm;
    const took = performance.now() - t0;
    const genSetC = (setC.bakedBodies()[0]?.built.gen ?? null) as Any;
    ok(putLater && atStart === 1 && PS.PLANET_STORE_STATS.kitsSkipped === skipped0, `the next zone's early ask puts its kit by and the screen's start asks it (${atStart} ask, ${PS.PLANET_STORE_STATS.kitsSkipped - skipped0} skipped)`);
    ok(setC.count === 1 && !putC.length && genSetC?.bakes === 1 && !genSetC?.filled && genSetC?.width === P, `and the body is baked fresh at ${P}, whole (its file at ${W2} is not its)`);
    ok(tookMake < 100 && took < 40000 / SCALE + 100 && K.LOOK_BAKE_STATS.kitsAsked - asked0 === 1, `its kit landed while the pack loaded, so make waited on nothing (${tookMake.toFixed(0)} ms after the pack's ${40000 / SCALE}; asked once, ${kitC})`);
    setC.dispose(() => {});
    M.endLookScreen();
    landIn = 0;
  } else console.log('note fewer than two kits of the presets are left unasked: the kept-at-another-size case is not tried here');

  // with no store the game bakes as before (the store's own test tries the rest of its silence)
  PS.PLANET_STORE_IO.local = () => false;
  await PS.planetStoreHook({ use: true });
  M.beginLookScreen(performance.now());
  const setC = await LB.LookBodies.make(r, [planOf('nine-c', lookOf(kitsOwn[0]))], 2, []);
  const genC = (setC.bakedBodies()[0]?.built.gen ?? null) as Any;
  ok(setC.count === 1 && genC?.bakes === 1 && !genC?.filled, 'with no store it bakes as it always did');
  setC.dispose(() => {});
  M.endLookScreen();
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(`\nlookKitLanding: ${checks} checks passed`);
process.exit(0);
