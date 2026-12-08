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
//   4. the screen's start (`warm`), the waits (`ready`, `make`) and the bakes ask one kit by one key, its size apart;
//   5. `make` refuses a bake that drew nothing (baked again within the deadline, and put off if it never draws), and keeps one
//      that draws at its second try;
//   6. one deadline spans `ready`, `make` and the flat picture's fallback;
//   7. the loading screen holds on the looks (`settle`, `World.looksHeld`) within the deadline and its grace;
//   8. the set each kit's passes were asked against is let go once they answer (the study's orphan sets).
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
const warm = PW.installWarm(r, nativeCompileAsync as never, { shadowNodes: () => [], loading: () => true });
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
  const kept = await LB.LookBodies.ready(r, [planOf('one', look)], putOff);
  const tr = performance.now() - t0;
  ok(kept.length === 1 && !putOff.length && tr < 30, `the wait before make asks the kit and keeps the plan at once (${tr.toFixed(0)} ms): make waits on every kit side by side`);
  const set = await LB.LookBodies.make(r, [planOf('one', look)], 2, putOff);
  const took = performance.now() - t0;
  ok(set.count === 1 && !putOff.length && took >= landIn - 5 && took < D, `a kit landing at 26 of the screen's 60 s is kept and its body made whole on the same screen (${took.toFixed(0)} ms of ${D}; the 25 s rule it replaces is ${25000 / SCALE} ms here)`);
  set.dispose(() => {});
  M.endLookScreen();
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
  const kept = await LB.LookBodies.ready(r, [planOf('three', look)], putOff);
  const set = await LB.LookBodies.make(r, [planOf('three', look)], 2, putOff);
  const took = performance.now() - t0;
  ok(kept.length === 1 && set.count === 0 && putOff.length === 1 && putOff[0] === 'three', `a kit landing at 90 of 60 s is put off by make (${putOff.length} word)`);
  ok(took >= D - 5 && took < D + 60, `and the screen waited ${took.toFixed(0)} ms for it, the deadline's ${D} and no more`);
  M.endLookScreen();
  await sleep(landIn - took + 20);
  ok(K.kitLanded(look), 'it lands after, for the next screen');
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
  const kept = await LB.LookBodies.ready(r, plans, putOff);
  const set = await LB.LookBodies.make(r, kept, 2, putOff);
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
  await baker.warm(look, 2048);
  const afterWarm = K.LOOK_BAKE_STATS.kitsAsked;
  const putOff: string[] = [];
  const kept = await LB.LookBodies.ready(r, [planOf('four', look)], putOff);
  const set = await LB.LookBodies.make(r, [planOf('four', look)], 2, putOff);
  ok(afterWarm === asked0 + 1 && K.LOOK_BAKE_STATS.kitsAsked === afterWarm && kept.length === 1 && set.count === 1, `the screen's start asked the kit once, and the wait and the body found it (${K.LOOK_BAKE_STATS.kitsAsked - asked0} ask)`);
  const sized = (s: number): Any => ({ ...look, generated: { ...look.generated, size: s } });
  ok(K.kitKeyOf(sized(512)) === K.kitKeyOf(sized(1024)) && K.kitKeyOf(sized(1024)) === K.kitKeyOf(sized(2048)) && K.kitKeyOf(look).endsWith('|clouds') === !!look.layers?.clouds?.on, `its key is the kit's identity and its clouds, never its size (${K.kitKeyOf(look)})`);
  const bake = read('src/sky/look/lookBake.ts');
  const warmBody = bake.slice(bake.indexOf('  async warm(look: BodyLook, most: number)'), bake.indexOf('  async bake(id: string'));
  ok(!/holds\(/.test(warmBody) && /const key = kitKeyOf\(look\);/.test(warmBody), "the screen's start asks a planet's kit though its flat picture is stored (no `holds` there), under the waits' own key");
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

// ---------------------------------------------------------------- 6. one deadline across ready, make and the fallback
{
  const look = freshLook();
  landIn = 5000;
  M.beginLookScreen(performance.now());
  const t0 = performance.now();
  const putOff: string[] = [];
  const kept = await LB.LookBodies.ready(r, [planOf('six', look)], putOff);
  const t1 = performance.now();
  const set = await LB.LookBodies.make(r, [planOf('six', look)], 2, putOff);
  const t2 = performance.now();
  const pics = await new K.LookBaker(r).bake('six', look, 2048, true, true);
  const t3 = performance.now();
  ok(kept.length === 1 && set.count === 0 && pics === null, "a kit that does not land: the body and the flat picture both put off");
  ok(t1 - t0 < 30 && t2 - t1 >= D - 5 && t3 - t2 < 30, `one deadline for the three: the wait before make ${(t1 - t0).toFixed(0)} ms, make ${(t2 - t1).toFixed(0)} ms and then the flat picture ${(t3 - t2).toFixed(0)} ms (a fresh minute each before)`);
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
  ok((settle.match(/while \(performance\.now\(\) - t0 < timeoutMs \|\| this\.world\.looksHeld\(\)\) \{\n\s+if \(this\.world\.settled\(this\.player\.worldPos\)\) break;/g) ?? []).length === 2, "`settle`'s two waits on the world go past its 30 s while the world's looks are held");
  const world = read('src/world/world.ts');
  ok(/looksHeld\(\): boolean \{\n\s+if \(!GPU\.webgpu\) return false;\n\s+return lookScreenHolds\(performance\.now\(\), this\.looksMaking > 0 \|\| \(!!this\.planet\?\.space && this\.packStatus === 'loading'\)\);/.test(world) && /if \(GPU\.webgpu\) beginLookScreen\(performance\.now\(\)\);/.test(world.slice(world.indexOf('  async loadPack('))) && (world.match(/this\.looksMaking\+\+;/g) ?? []).length === 2, "the world holds it through its looks' phases (a sky's and a zone's planets), a zone's while its pack loads, and begins the deadline with each pack's load");
  ok(/endLookScreen\(\);\n\s+this\.laterNextLooks\(\);/.test(main), 'the deadline closes as the screen goes, and the next zone\'s kits are put by to be asked then');
}

// ---------------------------------------------------------------- 8. the sets a kit was asked against are let go
{
  await sleep(50);
  ok(warmedSets.length >= 6 && warmedSets.every((s) => s.disposed), `every set a kit's passes were asked against is let go once they answer (${warmedSets.length} sets, ${warmedSets.filter((s) => !s.disposed).length} kept)`);
}

console.log(`\nlookKitLanding: ${checks} checks passed`);
process.exit(0);
