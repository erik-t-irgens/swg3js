// The sun's shadow maps made again at another size in play on WebGPU (the Shadow resolution row, a quality tier: `src/core/gpu/sun.ts`'s
// sync, `bundles.ts`'s `relight`, the runtime's `resized`), with nothing left drawing with a destroyed one: the card refuses the
// whole frame that does. Three refreshes a thing's bindings after such a move only where the size its observer reads (the sun
// light's own, never a cascade's copy) differs from the one it wrote down at the thing's last draw. The game's own `makeSun` over a
// stand-in renderer, as `heldCsm.test.ts` builds it:
//
//   1. the sizes alike, the sync resizes nothing and tells nobody
//   2. the classic cascades moved to another size: the sun's own size moves with them (three's own observer reads it: its
//      `getLightsData` run over the sun gives the new width), each cascade's copy takes it, each map is made again at it once,
//      before anything draws, and the hook is told once; a sync after changes nothing
//   3. back again, the same; and the hook optional (a sun made without one resizes alike)
//   4. the region tiers' bundles: `relight` records every bundle taken again, and none not taken
//   5. a thing out of the picture for one size: the size three's observer wrote down for it comes round again, so it is not
//      refreshed, and it still binds the maps standing now. Three's own texture records and bindings over real render targets, the
//      card alone a stand-in; a sun that leaves the rest to three's observer is shown to fail it
//
// Run: node tools/swg/tests/gpuShadowResize.test.ts
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ShadowNode, NodeMaterialObserver } from 'three/webgpu';
import BindGroup from 'three/src/renderers/common/BindGroup.js';
import Bindings from 'three/src/renderers/common/Bindings.js';
import Textures from 'three/src/renderers/common/Textures.js';
import { NodeSampledTexture } from 'three/src/renderers/common/nodes/NodeSampledTexture.js';
import NodeSampler from 'three/src/renderers/common/nodes/NodeSampler.js';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import { SHADOW_SPLIT_TUNE, splitBreaks } from '../../../src/world/shadowSplits.ts';
import { makeSun } from '../../../src/core/gpu/sun.ts';
import { TierBundles } from '../../../src/core/gpu/bundles.ts';
import { STENCIL_PATCH } from '../../../src/core/gpu/patchStencilBundles.ts';
import { withFault } from './atBase.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};

// Three's draw stood in (nothing is drawn in node).
(ShadowNode.prototype as Any).updateShadow = function (this: Any): void {
  this.shadow.updateMatrices(this.light);
};

function stage(withHook: boolean, make: typeof makeSun = makeSun, records: object = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1600 / 900, 0.05, 9000);
  const splits = (amount: number, near: number, far: number, target: number[]): void => splitBreaks(amount, near, far, SHADOW_SPLIT_TUNE, target);
  const csm = new CSM({ camera, parent: scene, cascades: 3, maxFar: 320, mode: 'custom', customSplitsCallback: splits, shadowMapSize: 2048, lightDirection: new THREE.Vector3(0.3, -1, 0.2).normalize(), lightIntensity: 2, lightMargin: 150, lightNear: 1, lightFar: 470 });
  for (const l of csm.lights) l.visible = false;
  const renderer = { coordinateSystem: THREE.WebGPUCoordinateSystem, reversedDepthBuffer: true, shadowMap: { enabled: true }, ...records };
  const told = { n: 0 };
  const sun = make(renderer, scene, camera, { maxFar: 320, mapSize: 2048, lightMargin: 150, splits, ...(withHook ? { resized: () => void told.n++ } : {}) });
  const node = sun.node as Any;
  // Three makes each cascade's map at its first build; stand-ins that keep what they were sized to, and how often.
  const maps = (node._shadowNodes as Any[]).map((sn) => {
    const m = { w: 2048, h: 2048, depth: 1, sized: 0, setSize(w: number, h: number, d?: number) { if (w !== this.w || h !== this.h) this.sized++; this.w = w; this.h = h; this.depth = d ?? 1; } };
    sn.shadowMap = m;
    return m;
  });
  return { csm, camera, sun, node, maps, told };
}

const observed = (light: THREE.DirectionalLight): number => {
  // Three's own record of a light for its refresh (`NodeMaterialObserver.getLightsData`), run over the sun.
  const data = (NodeMaterialObserver.prototype as Any).getLightsData.call({}, [light], []);
  return data[0]?.shadowMapWidth ?? -1;
};

// ---------------------------------------------------------------- 1. alike: nothing
{
  const s = stage(true);
  s.sun.sync(s.csm as Any, s.camera);
  ok(s.told.n === 0 && s.maps.every((m) => m.sized === 0) && s.sun.light.shadow.mapSize.x === 2048, 'the sizes alike, the sync resizes no map and tells nobody');
  ok(observed(s.sun.light) === 2048, "three's observer reads the sun's own size (2048)");
}

// ---------------------------------------------------------------- 2. and 3. moved, and back
for (const withHook of [true, false]) {
  const s = stage(withHook);
  for (const l of s.csm.lights) l.shadow.mapSize.set(1024, 1024);
  s.sun.sync(s.csm as Any, s.camera);
  const own = s.node.lights as { shadow: THREE.DirectionalLightShadow }[];
  ok(s.sun.light.shadow.mapSize.x === 1024 && s.sun.light.shadow.mapSize.y === 1024, `${withHook ? '' : '(no hook) '}the classic cascades at 1024: the sun's own size moves with them`);
  ok(observed(s.sun.light) === 1024, `${withHook ? '' : '(no hook) '}three's observer reads the new size, so what was last drawn at the old one is refreshed in full (what was not is section 5's)`);
  ok(own.every((l) => l.shadow.mapSize.x === 1024), `${withHook ? '' : '(no hook) '}each cascade's copy takes it`);
  ok(s.maps.every((m) => m.sized === 1 && m.w === 1024 && m.h === 1024 && m.depth === 1), `${withHook ? '' : '(no hook) '}each map made again at it once, in the sync, before anything draws`);
  if (withHook) ok(s.told.n === 1, 'the hook told once (the bundles recorded again)');
  s.sun.sync(s.csm as Any, s.camera);
  ok(s.maps.every((m) => m.sized === 1) && (!withHook || s.told.n === 1), `${withHook ? '' : '(no hook) '}a sync after changes nothing`);
  for (const l of s.csm.lights) l.shadow.mapSize.set(4096, 4096);
  s.sun.sync(s.csm as Any, s.camera);
  ok(s.sun.light.shadow.mapSize.x === 4096 && observed(s.sun.light) === 4096 && s.maps.every((m) => m.sized === 2 && m.w === 4096) && (!withHook || s.told.n === 2), `${withHook ? '' : '(no hook) '}and to 4096 the same`);
}

// ---------------------------------------------------------------- 4. the bundles
{
  const was = { on: STENCIL_PATCH.on, applied: STENCIL_PATCH.applied };
  STENCIL_PATCH.on = true;
  STENCIL_PATCH.applied = true;
  try {
    const scene = new THREE.Scene();
    const b = new TierBundles();
    b.attach(scene, []);
    const make = () => {
      const m = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 2);
      m.computeBoundingSphere();
      scene.add(m);
      return m;
    };
    const tierA = {};
    const tierB = {};
    b.mark(tierA, [make()], 1, () => false);
    b.mark(tierB, [make()], 1, () => false);
    b.take(tierA, scene);
    b.take(tierB, scene);
    b.setOn(false);
    b.setOn(true);
    const groups = (b.root.children as Any[]).filter((g) => g.isBundleGroup === true);
    const vBefore = groups.map((g) => g.version);
    const again = b.stats.recordedAgain;
    b.relight();
    ok(groups.length === 2 && groups.every((g, i) => g.version > vBefore[i]) && b.stats.recordedAgain === again + 2, `relight records every bundle taken again (${groups.length})`);
    b.setOn(false);
    const off = b.stats.recordedAgain;
    b.relight();
    ok(b.stats.recordedAgain === off, 'and none that is not taken (the switch off)');
  } finally {
    STENCIL_PATCH.on = was.on;
    STENCIL_PATCH.applied = was.applied;
  }
}

// ---------------------------------------------------------------- 5. out of the picture for one size
{
  /** A lit thing: its group over the three maps, the size three's observer wrote down at its last draw. */
  interface Lit { group: Any; saw: number }
  /** The sizes moved Ultra, High, Ultra as a player moves the quality, one thing in the picture throughout and one turned away from at High. */
  const run = (make: typeof makeSun): Any => {
    const card = new WeakMap<object, Any>();
    const cardOf = (o: object): Any => card.get(o) ?? card.set(o, {}).get(o);
    const dead = new Set<Any>();
    const count = { pictures: 0, groups: 0 };
    const backend: Any = {
      get: cardOf,
      delete: (o: object) => card.delete(o),
      createTexture: (t: Any) => (count.pictures++, (cardOf(t).picture = { width: t.image.width })),
      destroyTexture: (t: Any) => (dead.add(cardOf(t).picture), card.delete(t)),
      updateSampler: () => 'the one key',
      destroySampler() {},
      // The GPU's own group: the pictures standing now, for good.
      updateBindings: (g: Any) => (count.groups++, (cardOf(g).group = g.bindings.filter((b: Any) => b.isSampledTexture === true).map((b: Any) => cardOf(b.texture).picture))),
    };
    const textures: Any = new Textures({ reversedDepthBuffer: true } as Any, backend, { createTexture() {}, destroyTexture() {}, updateTexture() {}, memory: { renderTargets: 0 } } as Any);
    const three: Any = new Bindings(backend, { updateGroup: () => true } as Any, textures, null as Any, {} as Any, null as Any);
    const s = stage(true, make, { _textures: textures, backend });
    // The cascades' maps as three's `ShadowNode` makes them: a render target with a depth texture compared.
    const maps = (s.node._shadowNodes as Any[]).map((sn) => {
      const map = new THREE.RenderTarget(2048, 2048);
      map.depthTexture = new THREE.DepthTexture(2048, 2048);
      map.depthTexture.compareFunction = THREE.GreaterEqualCompare;
      sn.shadowMap = map;
      return map;
    });
    const lit = (): Lit => ({
      group: new BindGroup('object', maps.flatMap((m, i) => { const node = { value: m.depthTexture }; return [new NodeSampledTexture(`shadow${i}`, node as Any, null as Any), new NodeSampler(`shadow${i}_sampler`, node as Any, null as Any)]; }) as Any, 1),
      saw: -1,
    });
    // A draw: three's `ShadowNode` updates the maps' targets, then the thing's bindings are looked at only where the observer's
    // size for the sun moved since the thing's own last draw (`NodeMaterialObserver.equals`); it binds its group as it stands.
    const draw = (o: Lit): { bad: number; widths: string } => {
      for (const m of maps) textures.updateRenderTarget(m);
      const size = observed(s.sun.light);
      if (o.saw !== size) three._update(o.group, [o.group]);
      o.saw = size;
      const g = cardOf(o.group).group as Any[];
      return { bad: g.filter((p) => dead.has(p)).length, widths: g.map((p) => p.width).join() };
    };
    const move = (size: number): void => {
      for (const l of s.csm.lights) l.shadow.mapSize.set(size, size);
      s.sun.sync(s.csm as Any, s.camera);
    };
    const near = lit();
    const away = lit();
    move(4096);
    const first = [draw(near), draw(away)];
    move(2048);
    const high = draw(near);
    const before = count.pictures;
    count.groups = 0;
    move(4096);
    const made = count.pictures - before;
    const groups = count.groups;
    const again = [draw(near), draw(away)];
    return { first, high, again, made, groups, drawnMade: count.pictures - before, drawnGroups: count.groups, told: s.told.n, remade: (s.sun.describe() as Any).remade };
  };
  const ultra = '4096,4096,4096';
  const r = run(makeSun);
  ok(r.first.every((d: Any) => d.bad === 0 && d.widths === ultra) && r.high.bad === 0 && r.high.widths === '2048,2048,2048', 'both things draw with the maps standing at the first move to Ultra, and the one in the picture at High');
  ok(r.again[1].bad === 0 && r.again[1].widths === ultra, 'the thing turned away from at High draws with the new maps at the second move to Ultra, though three finds its size unmoved and does not refresh it');
  ok(r.again[0].bad === 0 && r.again[0].widths === ultra, 'and so does the one that never left the picture');
  ok(r.groups === 2 && r.remade.groups === 2 && r.remade.bindings === 12 && r.remade.left === 0, `each thing's group is made again once for the three maps (${JSON.stringify(r.remade)})`);
  ok(r.made === 6 && r.drawnMade === r.made && r.drawnGroups === r.groups, "and the draws after make no map and no group again: three's own update of the maps finds them at their size");
  ok(r.told === 3, 'the bundles told at every move');
  // The maps resized and the rest left to three's observer.
  const { makeSun: old } = await withFault<{ makeSun: typeof makeSun }>('src/core/gpu/sun.ts', '  return rebindTextures(renderer, depths, () => {', '  return ((_r: Any, _d: Any, make: () => unknown): null => (make(), null))(renderer, depths, () => {');
  const o = run(old);
  ok(o.first.every((d: Any) => d.bad === 0) && o.high.bad === 0 && o.again[0].bad === 0 && o.again[1].bad === 3, `the check catches the old way: the thing turned away from binds ${o.again[1].bad} destroyed maps at the second move to Ultra, and nothing else does`);
}

// ---------------------------------------------------------------- 6. Shadows off, something new, Shadows on
{
  /** Three's own observer asked about a caster first met in the sun's map while Shadows are off, then again once they are on. */
  const run = (make: typeof makeSun): { noted: number; after: unknown; casts: boolean[] } => {
    const target = new THREE.RenderTarget(64, 64);
    const renderer: Any = { shadowMap: { enabled: true }, getRenderTarget: () => target, getMRT: () => null };
    const s = stage(true, make, renderer);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const observer = new (NodeMaterialObserver as Any)({ object: mesh, material: {}, context: {} });
    const thing = { object: mesh, geometry: mesh.geometry, material: mesh.material, scene: new THREE.Scene(), renderer, bundle: null, context: { width: 64, height: 64 }, lightsNode: { getBuiltinLights: () => [s.sun.light] }, _geometries: { attributes: { disposeVersion: 0 } } };
    let renderId = 0;
    const draw = (): unknown => {
      try {
        return observer.needsRefresh(thing, { renderer, renderId: ++renderId });
      } catch (e) {
        return e;
      }
    };
    // As the world does it: the renderer's switch, then the frame's sync (the sun as it was before took the switch as a third word).
    const frame = (on: boolean): boolean => {
      renderer.shadowMap.enabled = on;
      (s.sun.sync as Any)(s.csm, s.camera, on);
      return s.sun.light.castShadow;
    };
    const casts = [frame(true), frame(false)];
    draw();
    const noted = observer.renderObjects.get(thing).lights.length;
    casts.push(frame(true));
    return { noted, after: draw(), casts };
  };
  const now = run(makeSun);
  ok(now.casts.every((c) => c), "the sun casts for good: Shadows off and on again never moves its own flag, only the renderer's switch");
  ok(now.noted === 1 && typeof now.after === 'number', "what is first drawn into the sun's map while Shadows are off is noted by three with the sun as a light that casts, and is drawn again once they are on");
  // The sun told to cast none while Shadows are off.
  const { makeSun: old } = await withFault<{ makeSun: typeof makeSun }>('src/core/gpu/sun.ts', '    sync(cascades, cam) {\n', '    sync(cascades, cam, ...told: boolean[]) {\n      light.castShadow = told[0];\n');
  const was = run(old);
  ok(was.noted === 0 && was.after instanceof TypeError && /reading 'map'/.test(was.after.message), `the check catches the old way: three notes no light, and throws once the sun casts again (${(was.after as Error).message})`);
}

console.log(`\ngpuShadowResize: ${checks} checks passed`);
