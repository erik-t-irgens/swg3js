// The GPU port's performance step (`A:\swg3js\port\STEP-PERF.md`, item 2): each of its ways of issuing the same draws for
// less of the main thread, driven over stand-ins of three's own pieces, held to give exactly what three gives with the
// switch off, and to save what it is for; and the frame report's counters, held to count and to put everything back.
//
//  1. `replay` (`patchReplay.ts`): a scripted run of renders over render objects watched by three's own
//     `NodeMaterialObserver` (imported from three's source), replayed by a stand-in of three's replay loop with the patch on
//     and off: every refresh three would answer, object by object and render by render, through a moved matrix, a flag
//     turned on, an attribute disposed, a target changed and a bundle recorded again, comes out the same, and with the
//     patch on three is asked far less;
//     and `shadow` (`patchShadow.ts`), its third part: casters of two cascades drawn and replayed by three's own renderer
//     through the one shadow material, each keeping its own cut whoever was drawn last, with no refresh more than three makes;
//     and its second: a street of people, ground, a plant and a house under the sun, drawn by three's whole renderer over a
//     stand-in of the card: each caster is written again in the frame something of its own changed and in no other, and holds
//     after every frame what a write in every frame would have given it;
//  2. `shadowCull` (`shadowCull.ts`): three's own drawing pipeline (imported from its source) walks a scene with the cull
//     on and off: in a shadow pass exactly the things the shadow function draws are listed with it on, and with it off
//     those and the rest; a main pass and the variance shadow type's receivers are untouched;
//  3. the frame report's counters (`framePerf.ts`): every call counted with its bytes, and every prototype and instance
//     method put back after; and the draws, the things looked over and the refreshes by pass and by kind (`drawKinds.ts`),
//     the report itself run over three's own walk of a street of every kind: the kinds add up to the renderer's own whole, and
//     no frame outside the counting window has a wrapper over it;
//  4. the doorways' passes (`portalRender.ts`): whole frames of the game's own portal renderer over a small card of pixels,
//     three's own walk and sort between them: every opening with its depth reset in one call, every restore in one or along
//     with the next house's openings, in that order and with those stencil numbers, and each pixel as WebGL's own calls,
//     a polygon at a time, leave it.
//
// Run: node tools/swg/tests/gpuDraw.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import * as THREE from 'three';
import NodeMaterialObserver from '../../../node_modules/three/src/materials/nodes/manager/NodeMaterialObserver.js';
import Info from '../../../node_modules/three/src/renderers/common/Info.js';
import StandardDrawingPipeline from '../../../node_modules/three/src/renderers/common/StandardDrawingPipeline.js';
import Renderer from '../../../node_modules/three/src/renderers/common/Renderer.js';
import NodeManager from '../../../node_modules/three/src/renderers/common/nodes/NodeManager.js';
import NodeFrame from '../../../node_modules/three/src/nodes/core/NodeFrame.js';
import NodeMaterial from '../../../node_modules/three/src/materials/nodes/NodeMaterial.js';
import { materialReference } from '../../../node_modules/three/src/nodes/accessors/MaterialReferenceNode.js';
import { DRAW_COST, DRAW_STATS, setDrawSwitch } from '../../../src/core/gpu/drawCost.ts';
import { installReplayPatch } from '../../../src/core/gpu/patchReplay.ts';
import { installShadowPatch, setShadowPatch, SHADOW_PATCH } from '../../../src/core/gpu/patchShadow.ts';
import { installShadowCull } from '../../../src/core/gpu/shadowCull.ts';
import { completeCardFrames, gpuFramePerf, installCounters, writeBufferBytes } from '../../../src/core/gpu/framePerf.ts';
import { DRAW_KINDS, kindOfDrawn, ROOMS_LAYER } from '../../../src/core/gpu/drawKinds.ts';
import type { DrawKind } from '../../../src/core/gpuSwitch.ts';
import { FxMoverList } from '../../../src/core/fx/velocity.ts';
import { PASS, perf, SEC } from '../../../src/core/perf.ts';
import RenderList from '../../../node_modules/three/src/renderers/common/RenderList.js';
import { GPU } from '../../../src/core/gpuSwitch.ts';
import { PORTAL_REF } from '../../../src/world/stencilRef.ts';
import { PortalRenderer } from '../../../src/world/portalRender.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
};

// ---------------------------------------------------------------- 0. what each allocates, in a process of its own
// Run as `node --expose-gc gpuDraw.test.ts --alloc` by the test below: the bytes the young generation gains a render with
// each switch on and off, over a stand-in replay of a still bundle (200 objects of 10 programs) and three's own drawing
// pipeline walking a scene of 200 meshes for a shadow pass; a window with a collection in it is measured again.
if (process.argv.includes('--alloc')) {
  const v8 = await import('node:v8');
  const { PerformanceObserver } = await import('node:perf_hooks');
  const gc = (globalThis as Any).gc as (o?: unknown) => void;
  let collections = 0;
  new PerformanceObserver((l) => (collections += l.getEntries().length)).observe({ entryTypes: ['gc'] });
  const young = (): number => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;
  const turn = () => new Promise((r) => setImmediate(r));
  const window_ = async (step: () => void, n: number): Promise<number> => {
    for (let tries = 0; tries < 6; tries++) {
      for (let i = 0; i < 2000; i++) step();
      gc({ type: 'minor' });
      await turn();
      await turn();
      const c0 = collections;
      const b = young();
      for (let i = 0; i < n; i++) step();
      const a = young();
      await turn();
      await turn();
      if (collections === c0) return (a - b) / n;
    }
    return NaN;
  };
  const replayStep = (on: boolean): (() => void) => {
    const canvasTarget = { name: 'canvas' };
    const fake = { getRenderTarget: () => null, getOutputRenderTarget: () => null, getCanvasTarget: () => canvasTarget, getMRT: () => null };
    const nodeFrame = { renderId: 0, renderer: fake };
    const attributes = { disposeVersion: 0 };
    const group: Any = { static: true, version: 0 };
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    const material = new THREE.MeshStandardMaterial();
    const scene = new THREE.Scene();
    const lightsNode = { getBuiltinLights: () => [] };
    const context = {};
    const mons: Any[] = [];
    const ros: Any[] = [];
    for (let i = 0; i < 200; i++) {
      const object = new THREE.Mesh(geometry, material);
      if (i < 10) mons.push(new NodeMaterialObserver({ material: {}, context: {}, object } as Any));
      ros.push({ object, material, geometry, scene, lightsNode, context, renderer: fake, bundle: group, _geometries: { attributes }, _monitor: mons[i % 10], getMonitor() { return this._monitor; } });
    }
    const data: Any = { version: 0 };
    const r: Any = {
      _nodes: { nodeFrame, needsRefresh: (ro: Any) => ro.getMonitor().needsRefresh(ro, nodeFrame) },
      _attributes: attributes,
      _currentRenderContext: context,
      _bundles: { get: () => data },
      backend: { get: (x: Any) => x },
      getRenderTarget: () => null,
      getOutputRenderTarget: () => null,
      getCanvasTarget: () => canvasTarget,
      getMRT: () => null,
      _bundleNeedsUpdate: (g: Any, d: Any) => d.version !== g.version,
      _renderBundle(this: Any) {
        for (let i = 0; i < ros.length; i++) this._nodes.needsRefresh(ros[i]);
      },
    };
    installReplayPatch(r);
    const bundle = { bundleGroup: group, camera: null };
    return () => {
      DRAW_COST.replay = on;
      nodeFrame.renderId++;
      r._renderBundle(bundle, scene, lightsNode);
    };
  };
  const cullStep = (on: boolean): (() => void) => {
    const dp: Any = new StandardDrawingPipeline();
    const renderer: Any = { drawingPipeline: dp, sortObjects: false, _currentRenderObjectFunction: Object.assign(() => undefined, { shadowType: 1 }) };
    dp.renderer = renderer;
    installShadowCull(renderer);
    const scene = new THREE.Scene();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial();
    for (let i = 0; i < 200; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set((i % 20) - 10, 0, -5 - Math.floor(i / 20));
      m.castShadow = i % 4 === 0;
      scene.add(m);
    }
    scene.updateMatrixWorld();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.updateMatrixWorld();
    const list: Any = { push: () => undefined, pushLight: () => undefined, pushBundle: () => undefined };
    const ctx = { frustumArray: null };
    return () => {
      DRAW_COST.shadowCull = on;
      dp.begin(camera, ctx);
      dp.project(scene, camera, 0, list, null);
    };
  };
  const out: Record<string, number> = {};
  for (const [k, make] of [['replay', replayStep], ['shadowCull', cullStep]] as const) {
    // The cleanest of three windows each, the two settings in turn.
    for (const on of [false, true, false, true, false, true]) {
      const b = await window_(make(on), 20000);
      const key = `${k}.${on ? 'on' : 'off'}`;
      if (!(key in out) || b < out[key]) out[key] = b;
    }
  }
  // The doorways of two houses queued and passed as a frame does it, the pass itself (three's, and the log's line) left out.
  GPU.webgpu = true;
  GPU.rt = { lampRound: { may: false } } as Any;
  const portals: Any = new PortalRenderer({ shadowMap: {}, state: {}, info: { render: {} } } as Any);
  portals.pass = () => undefined;
  const camera = new THREE.PerspectiveCamera();
  const a = Array.from({ length: 5 }, () => new THREE.Mesh()), b = Array.from({ length: 3 }, () => new THREE.Mesh());
  const doorways = (): void => {
    portals.drawPortals(a, 5, camera, 1, true);
    portals.resetDepth(2, camera);
    portals.drawPortals(a, 5, camera, 1, false, true);
    portals.drawPortals(b, 3, camera, 1, true);
    portals.resetDepth(2, camera);
    portals.drawPortals(b, 3, camera, 1, false, true);
    portals.passDoorways(camera);
  };
  out.doorways = Infinity;
  for (let i = 0; i < 3; i++) out.doorways = Math.min(out.doorways, await window_(doorways, 20000));
  console.log(JSON.stringify(out));
  process.exit(0);
}

// ---------------------------------------------------------------- 1. replay
{
  // The stand-ins three's observer reads: a renderer for the output target and velocity, attributes with a dispose
  // counter, lights, a context.
  const targetA = { name: 'target A' };
  const targetB = { name: 'target B' };
  let target: object = targetA;
  // Each render object's own vertex buffer, and the buffers a disposal has destroyed (three's `Attributes.has` is false for
  // one until a full refresh uploads it again).
  const gone = new Set<object>();
  const attributes = { disposeVersion: 0, has: (b: object) => !gone.has(b) };
  const lightsNode = { getBuiltinLights: () => [] };
  const context = { width: 640, height: 360 };
  const scene = new THREE.Scene();
  const fakeRenderer = { getRenderTarget: () => target, getOutputRenderTarget: () => null, getCanvasTarget: () => null, getMRT: () => null };

  // Monitors: one program shared by objects 0..3, one by 4..5, one flagged (a node of its own) for 6, one for a skinned 7.
  const group: Any = { static: true, version: 0 };
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  const material = new THREE.MeshStandardMaterial();
  const plainBuilder = (object: Any) => ({ material: {}, context: {}, object });
  const meshes: Any[] = [];
  for (let i = 0; i < 8; i++) meshes.push(new THREE.Mesh(geometry, material));
  const monA = new NodeMaterialObserver(plainBuilder(meshes[0]) as Any);
  const monB = new NodeMaterialObserver(plainBuilder(meshes[4]) as Any);
  const monNode = new NodeMaterialObserver({ material: { colorNode: { isNode: true } }, context: {}, object: meshes[6] } as Any);
  const skinned = Object.assign(new THREE.Mesh(geometry, material), { isSkinnedMesh: true });
  meshes[7] = skinned;
  const monSkin = new NodeMaterialObserver(plainBuilder(skinned) as Any);
  ok(monNode.hasNode === true && monSkin.hasAnimation === true && monA.hasNode === false, 'the stand-in programs are flagged as three flags them');
  const monitors = [monA, monA, monA, monA, monB, monB, monNode, monSkin];
  const vbs = meshes.map((_, i) => ({ name: `vertex buffer ${i}` }));
  const ros: Any[] = meshes.map((object, i) => ({ object, material, geometry, scene, lightsNode, context, renderer: fakeRenderer, bundle: group, _geometries: { attributes }, _monitor: monitors[i], getMonitor() { return this._monitor; }, getVertexBuffers: () => [vbs[i]], getIndex: () => null }));

  // The render objects the bundle holds in a run (all of them, or the first few: none flagged).
  let live: Any[] = ros;
  // A stand-in of three's node manager (its `needsRefresh` is three's: the observer asked through the shared node frame)
  // and of three's replay loop (every object asked, in order, and what it was told recorded).
  const nodeFrame = { renderId: 0, renderer: fakeRenderer };
  const make = (patched: boolean) => {
    const asked: number[] = [];
    const nodes: Any = {
      nodeFrame,
      needsRefresh(ro: Any): number {
        asked.push(1);
        return ro.getMonitor().needsRefresh(ro, nodeFrame);
      },
    };
    const told: number[][] = [];
    // What each object's observer keeps of the attributes and the target it last saw, after every render: three's own
    // records, read without making one (`renderObjects` is the observer's own map).
    const records: string[] = [];
    let recorded = 0;
    // A full refresh uploads the object's attributes again (three's `updateForRender` of its geometry).
    const ask = (self: Any, ro: Any): number => {
      const v = self._nodes.needsRefresh(ro);
      if (v === 2) for (const b of ro.getVertexBuffers()) gone.delete(b);
      return v;
    };
    const r: Any = {
      _nodes: nodes,
      _attributes: attributes,
      _currentRenderContext: context,
      _bundles: { get: () => rb },
      backend: { get: () => data },
      getRenderTarget: () => target,
      getOutputRenderTarget: () => null,
      getCanvasTarget: () => null,
      getMRT: () => null,
      // Three's `_bundleNeedsUpdate` (0.187): recorded again on a new version, and, once an attribute anywhere was disposed,
      // when any of the bundle's own objects has lost a buffer (its version then nulled so it stays to be recorded).
      _bundleNeedsUpdate(g: Any, d: Any): boolean {
        if (d.version !== g.version) return true;
        if (d.dispose !== attributes.disposeVersion) {
          d.dispose = attributes.disposeVersion;
          for (const ro of live) {
            const index = ro.getIndex();
            let disposed = index !== null && attributes.has(index) === false;
            for (const b of ro.getVertexBuffers()) if (attributes.has(b) === false) disposed = true;
            if (disposed) {
              d.version = null;
              return true;
            }
          }
        }
        return false;
      },
      _renderBundle(this: Any): void {
        // Three's replay: a bundle recorded again has each object refreshed through its draw; else every object asked.
        const row: number[] = [];
        if (this._bundleNeedsUpdate(group, data)) {
          data.version = group.version;
          recorded++;
          for (const ro of live) row.push(ask(this, ro));
        } else for (const ro of live) row.push(ask(this, ro));
        told.push(row);
        records.push(
          live
            .map((ro) => {
              const d = ro._monitor.renderObjects.get(ro);
              return d ? `${d.attributesDisposeVersion}/${d.outputTarget?.name ?? '-'}` : 'none';
            })
            .join(','),
        );
      },
    };
    const rb = {};
    const data: Any = { version: -1, dispose: 0 };
    if (patched) installReplayPatch(r);
    return { r, told, asked, records, recorded: () => recorded };
  };
  // The script: renders one after another, with a change made before some of them. The two flag steps are markers the run
  // reads (a program's flag is its observer's, which each run makes afresh).
  const flagOn = (): void => undefined;
  const flagOff = (): void => undefined;
  const script: ((m: { r: Any }) => void)[] = [
    () => undefined,
    () => undefined,
    () => undefined,
    () => meshes[1].matrixWorld.elements[12]++, // a matrix moved
    () => undefined,
    flagOn, // a flag turned on for a program
    () => undefined,
    flagOff, // and off again
    () => undefined,
    () => undefined,
    () => attributes.disposeVersion++, // an attribute disposed somewhere
    () => undefined,
    () => {
      target = targetB; // drawn into another target
    },
    () => undefined,
    () => {
      target = targetA;
    },
    () => undefined,
    () => group.version++, // recorded again
    () => undefined,
    () => undefined,
    () => undefined,
  ];
  // Each run needs its own render objects' records in the observers, so each runs on observers of its own: rebuild them.
  const run = (patched: boolean, n = ros.length, switchOn = true): { told: number[][]; asked: number; records: string[]; recorded: number } => {
    // Fresh observers and object state for each run, the same start.
    const fresh = [new NodeMaterialObserver(plainBuilder(meshes[0]) as Any), new NodeMaterialObserver(plainBuilder(meshes[4]) as Any), new NodeMaterialObserver({ material: { colorNode: { isNode: true } }, context: {}, object: meshes[6] } as Any), new NodeMaterialObserver(plainBuilder(skinned) as Any)];
    const map = [0, 0, 0, 0, 1, 1, 2, 3];
    for (let i = 0; i < ros.length; i++) ros[i]._monitor = fresh[map[i]];
    for (const mesh of meshes) mesh.matrixWorld.identity();
    attributes.disposeVersion = 0;
    gone.clear();
    target = targetA;
    group.version = 0;
    nodeFrame.renderId = 0;
    live = ros.slice(0, n);
    const m = make(patched);
    const was = DRAW_COST.replay;
    DRAW_COST.replay = switchOn;
    try {
      for (const step of script) {
        // The flags are the program's: read through whichever observer the shared program has in this run.
        const a = fresh[0];
        if (step === flagOn) a.hasNode = true;
        else if (step === flagOff) a.hasNode = false;
        else step(m);
        nodeFrame.renderId++;
        m.r._renderBundle({ bundleGroup: group, camera: null }, scene, lightsNode);
      }
    } finally {
      DRAW_COST.replay = was;
    }
    return { told: m.told, asked: m.asked.length, records: m.records, recorded: m.recorded() };
  };
  // With the patch on the stand-in loop records three's answer where three was asked and the patch's own "nothing" where it
  // answered, each at the object's place in the row.
  const flat = (rows: number[][]) => rows.map((r) => r.join('')).join(' ');
  // A bundle that holds things three refreshes in full whatever (a node of its own, a skeleton): never a clean replay, so
  // every object is asked, and every answer is three's.
  {
    const off = run(false);
    const on = run(true);
    ok(off.told.length === script.length && on.told.length === script.length, 'every render replayed the bundle once');
    ok(flat(on.told) === flat(off.told), `with flagged objects in it, every object is told what three tells it with the patch off (on ${flat(on.told)}, off ${flat(off.told)})`);
    ok(on.asked === off.asked, 'and a bundle holding a flagged object is never stepped over');
  }
  // A bundle of still things alone (the region tiers' are): after its first clean replay the patch asks only where three's
  // answer could be other than nothing.
  {
    const skipped0 = DRAW_STATS.replaySkipped;
    const off = run(false, 6);
    const on = run(true, 6);
    ok(flat(on.told) === flat(off.told), `every object is told what three tells it with the patch off, render by render, through a moved matrix, a flag on and off, an attribute disposed, another target and a bundle recorded again (on ${flat(on.told)}, off ${flat(off.told)})`);
    ok(/2/.test(flat(off.told)) && /1/.test(flat(off.told)), 'the script makes three answer both a full and a shared refresh, so the comparison is not of "nothing" alone');
    ok(on.asked < off.asked, `the patch asks three less even through a render of changes every second render (${on.asked} of ${off.asked})`);
    ok(DRAW_STATS.replaySkipped > skipped0, 'the patch counted what it stepped over');
    // Renders with nothing changed: three is asked once a program a render (two programs here) after the first replay.
    const quiet = script.splice(0, script.length);
    for (let i = 0; i < 20; i++) script.push(() => undefined);
    try {
      const qOff = run(false, 6);
      const qOn = run(true, 6);
      ok(flat(qOn.told) === flat(qOff.told), 'quiet renders: every object told what three tells it');
      ok(qOff.asked === 6 * 20 && qOn.asked === 6 + 6 + 2 * 18, `quiet renders: three is asked about every object in the first two replays and then once a program a render (${qOn.asked} of ${qOff.asked})`);
    } finally {
      script.splice(0, script.length, ...quiet);
    }
    // Off, the patch is three's own loop: asked as often as without it.
    const offAgain = run(true, 6, false);
    ok(offAgain.asked === off.asked && flat(offAgain.told) === flat(off.told), 'with its switch off the patch asks three about every object, as three does');
    // The records three's observers keep (the attributes and the target each object last saw) are three's own after every
    // render of the script: the patch steps over only what three would leave as it is.
    ok(on.records.join(' | ') === off.records.join(' | '), `every object's record of the attributes and the target it last saw is three's own after every render (on ${on.records.join(' | ')}, off ${off.records.join(' | ')})`);
  }
  // A real disposal (three's `Attributes.dispose`): one of the bundle's own objects loses its vertex buffer, and later a buffer
  // outside the bundle goes. Three records the bundle again for the first and refreshes that object in full, which uploads
  // its buffer again; the second records nothing. The patch must never answer "nothing" across either: the object whose
  // buffer went is told FULL, and after a disposal anywhere the next replay asks every object, so each one's record of the
  // attributes it last saw is three's own (stepped over, it would keep the old dispose count until it was next asked).
  {
    const quiet = script.splice(0, script.length);
    const noop = (): void => undefined;
    const disposeOwn = (): void => {
      gone.add(vbs[1]);
      attributes.disposeVersion++;
    };
    const disposeElsewhere = (): void => {
      attributes.disposeVersion++;
    };
    script.push(noop, noop, noop, disposeOwn, noop, noop, noop, disposeElsewhere, noop, noop, noop);
    try {
      const off = run(false, 6);
      const on = run(true, 6);
      const at = 3;
      ok(flat(on.told) === flat(off.told), `through a disposal of one of the bundle's own buffers and one elsewhere, every object is told what three tells it (on ${flat(on.told)}, off ${flat(off.told)})`);
      ok(off.told[at][1] === 2 && on.told[at][1] === 2, `the object whose buffer was disposed is refreshed in full, its buffer uploaded again, with the patch on as off (on ${on.told[at][1]}, off ${off.told[at][1]})`);
      ok(on.recorded === off.recorded && off.recorded === 2, `the bundle is recorded again for the disposal of its own buffer and for nothing else (on ${on.recorded}, off ${off.recorded})`);
      ok(on.records.join(' | ') === off.records.join(' | '), `after each render every object's record of the attributes and target it last saw is three's own, a disposal outside the bundle included (on ${on.records.join(' | ')}, off ${off.records.join(' | ')})`);
      ok(on.asked < off.asked, `and the quiet renders between still ask three less (${on.asked} of ${off.asked})`);
    } finally {
      script.splice(0, script.length, ...quiet);
    }
  }
}

// ---------------------------------------------------------------- 1b. a caster refreshed by a replay keeps its own cut
{
  // Two cascades, each a bundle with a leafy caster and an opaque one, and a caster in no bundle drawn before them, all through
  // three's own renderer, node manager, observer and the one shadow material the cascades share. What each leafy caster's program
  // was last given is kept as three's bindings keep it: read off the nodes at a full refresh and at no other time.
  const plain = new THREE.MeshStandardMaterial();
  const leaf = new THREE.MeshStandardMaterial({ alphaTest: 0.5, alphaMap: new THREE.Texture() });
  const loose = new THREE.MeshStandardMaterial({ alphaTest: 0.25 });
  const cutNode: Any = materialReference('alphaTest', 'float');
  const mapNode: Any = materialReference('alphaMap', 'texture');
  type How = { patched: boolean; replay?: boolean; hasNode?: boolean };
  const run = ({ patched, replay = false, hasNode = false }: How): { held: string[]; told: string[]; full: () => number } => {
    const context = { width: 1024, height: 1024 };
    const shadow = Object.assign(new NodeMaterial(), { isShadowPassMaterial: true, alphaMap: null });
    const scene: Any = new THREE.Scene();
    scene.overrideMaterial = shadow;
    const camera = new THREE.OrthographicCamera();
    const geometry = new THREE.BufferGeometry();
    const lightsNode = { getBuiltinLights: () => [] };
    const nodes: Any = Object.create(NodeManager.prototype);
    const nodeFrame: Any = new NodeFrame();
    nodeFrame.renderId = 0;
    nodes.nodeFrame = nodeFrame;
    const kept = new Map<object, Any>();
    const ros = new Map<object, Any>();
    // One program a kind, as three shares them, told it carries no node (or not).
    const observer = (object: Any): Any => new NodeMaterialObserver({ material: hasNode ? { colorNode: { isNode: true } } : {}, context: {}, object } as Any);
    const programs = new Map<object, Any>();
    const r: Any = Object.create(Renderer.prototype);
    Object.defineProperty(r, 'drawingPipeline', { value: {} });
    Object.assign(r, {
      _nodes: nodes,
      _attributes: { disposeVersion: 0, has: () => true },
      _currentSourceMaterial: null,
      _currentRenderContext: context,
      _currentRenderBundle: null,
      _currentRenderObjectFunction: Renderer.prototype.renderObject,
      _handleObjectFunction: Renderer.prototype._renderObjectDirect,
      _cacheShadowNodes: new WeakMap(),
      _renderTarget: { name: 'the cascade map' },
      _outputRenderTarget: null,
      _canvasTarget: null,
      _mrt: null,
      shadowMap: { type: THREE.PCFShadowMap },
      opaque: true,
      transparent: true,
      info: {},
      _bundles: { get: (group: object) => group },
      backend: {
        get: (o: object) => kept.get(o) ?? kept.set(o, { renderObjects: [] }).get(o),
        beginBundle() {},
        finishBundle: (_ctx: unknown, group: object) => void (kept.get(group).bundleGPU = {}),
        addBundle() {},
        draw() {},
      },
      _geometries: { updateForRender() {} },
      _bindings: {
        updateForRender: (ro: Any) => void (ro.held = [cutNode.node.value, mapNode.node.value]),
        updateSharedForRender() {},
      },
      _pipelines: { updateForRender() {}, isReady: () => true },
      _objects: {
        get(object: Any, material: Any): Any {
          let ro = ros.get(object);
          if (ro) return ro;
          const own = r._currentSourceMaterial;
          if (!programs.has(own)) programs.set(own, observer(object));
          const state = { updateNodes: [cutNode, mapNode], updateBeforeNodes: [], updateAfterNodes: [] };
          ro = { object, material, geometry, scene, lightsNode, context, renderer: r, bundle: null, _sourceMaterial: own, _geometries: { attributes: r._attributes }, _monitor: programs.get(own), getMonitor() { return this._monitor; }, getNodeBuilderState: () => state, getVertexBuffers: () => [], getIndex: () => null, held: null };
          ros.set(object, ro);
          return ro;
        },
      },
    });
    if (patched) installShadowPatch(r);
    if (replay) installReplayPatch(r);
    let row = '';
    const ask = nodes.needsRefresh;
    nodes.needsRefresh = function (this: Any, ro: Any): number {
      const v = ask.call(nodes, ro);
      row += v;
      return v;
    };
    const mesh = (m: THREE.Material) => new THREE.Mesh(geometry, m);
    const item = (object: THREE.Mesh) => ({ object, geometry, material: object.material, group: null, clippingContext: null });
    // A group stands for its own recorded bundle too, one a cascade.
    const cascades = [[mesh(leaf), mesh(plain)], [mesh(plain), mesh(leaf)]].map((objects) => {
      const group: Any = { static: true, version: 0 };
      return { objects, group: Object.assign(group, { bundleGroup: group }) };
    });
    const person = mesh(loose);
    const told: string[] = [];
    const held: string[] = [];
    const was = DRAW_COST.replay;
    DRAW_COST.replay = true;
    try {
      // The person stands by from the third frame to the fifth; the one bundle is recorded again in the seventh, the other in the ninth,
      // and the first again in the eleventh with its leafy caster moved.
      for (let frame = 0; frame < 16; frame++) {
        if (frame === 10) cascades[1].objects[1].matrixWorld.elements[12]++;
        if (frame === 6 || frame === 10) cascades[1].group.version++;
        if (frame === 8) cascades[0].group.version++;
        row = '';
        for (const c of cascades) {
          nodeFrame.renderId++;
          if (frame >= 2 && frame < 5) r.renderObject(person, scene, camera, geometry, loose, null, lightsNode);
          if (r._bundleNeedsUpdate(c.group, r.backend.get(c.group))) kept.get(c.group).renderObjects.length = 0;
          r._renderBundle({ bundleGroup: c.group, camera, renderList: { opaque: c.objects.map(item), transparent: [], transparentDoublePass: [] } }, scene, lightsNode);
        }
        told.push(row);
        held.push(cascades.map((c) => c.objects.filter((o) => o.material === leaf).map((o) => `${ros.get(o).held[0]}${ros.get(o).held[1] === leaf.alphaMap ? '' : ' and no map'}`).join()).join('/'));
      }
    } finally {
      DRAW_COST.replay = was;
    }
    return { held, told, full: () => told.slice(-3).join('').replace(/[^2]/g, '').length };
  };
  const mine = '0.5/0.5';
  const alone = run({ patched: false });
  ok(alone.held[0] === mine && alone.held.some((h) => h !== mine), `three alone gives a leafy caster its own cut as it records it and another's as it replays it, which is what the patch is for (${alone.held.join(' | ')})`);
  const ours = run({ patched: true });
  ok(ours.held.every((h) => h === mine), `patched, a leafy caster keeps its own cut and alpha map through every replay, a caster drawn beside the bundles, a bundle recorded again and a moved caster (${ours.held.join(' | ')})`);
  ok(ours.told.every((r, i) => [...r].every((v, k) => v <= alone.told[i][k])) && ours.full() === 0, `with not one refresh more than three makes, and none once nothing moves (${ours.told.join(' ')} / ${alone.told.join(' ')})`);
  ok(ours.told[10] === '1112' && ours.told.slice(3).join('').replace(/[^2]/g, '').length === 1, `and once each is drawn the one that moved is the only one refreshed in full, whoever the one shared material was left as (${ours.told.join(' ')})`);
  const asPlayed = run({ patched: true, replay: true });
  ok(asPlayed.held.every((h) => h === mine) && asPlayed.told.join(' ') === ours.told.join(' '), `and so behind the replay patch, as the game installs them (${asPlayed.held.join(' | ')})`);
  const asMade = run({ patched: true, hasNode: true });
  ok(asMade.held.every((h) => h === mine) && asMade.told.join(' ') === ours.told.join(' '), `a program three made with its own colour node is refreshed no oftener (${asMade.told.join(' ')})`);
  setShadowPatch(false);
  const noded = run({ patched: true, hasNode: true });
  setShadowPatch(true);
  ok(noded.held.every((h) => h === mine) && noded.told.at(-1) === '2222', `and with the patch's switch off every caster is refreshed in full at every draw, as three does it, with its own cut all the same (${noded.told.at(-1)})`);
}

// ---------------------------------------------------------------- 1c. a caster is written again when something of its own changed
{
  // A street under the sun drawn by three's own renderer whole, with the game's patches on it and the card alone a stand-in: two
  // people of a coat and a head of hair skinned from the bone pool, a piece of the ground, a plant whose own node moves it, a
  // house in a bundle, a leaf that comes and goes at the head of the pass. Each run is told to do the same things in the same
  // frames; what every caster's shadow is told (three's `needsRefresh`) and every number and picture its program holds after
  // each frame are kept: once as three does it (the patch off), once with the patch on, and once with the patch on and every
  // caster written at every draw all the same, whose numbers the second's have to be.
  const page = globalThis as Any;
  page.self ??= globalThis;
  page.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
  page.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
  page.GPUTextureUsage ??= { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 };
  page.GPURenderBundleEncoder ??= class {};
  page.requestAnimationFrame ??= () => 0;
  page.cancelAnimationFrame ??= () => undefined;
  const { WebGPURenderer, BundleGroup } = (await import('three/webgpu')) as Any;
  const { positionLocal, time } = (await import('three/tsl')) as Any;
  const { applyPatches } = await import('../../../src/core/gpu/patches.ts');
  const { boneFrame, releaseAll } = await import('../../../src/core/gpu/bonePool.ts');
  const { markStill } = await import('../../../src/core/gpu/stillMark.ts');

  const card = (): Any => {
    const it = (more: object = {}): Any => ({ destroy() {}, ...more });
    const texture = (): Any => it({ createView: () => it() });
    const drawn = { n: 0 };
    const encoder = (): Any => new Proxy({}, { get: (_t, k) => (k === 'drawIndexed' || k === 'draw' ? () => void drawn.n++ : k === 'finish' ? () => it() : () => undefined) });
    const pipeline = (): Any => it({ getBindGroupLayout: () => it() });
    const own: Any = {
      limits: new Proxy({}, { get: (_t, k) => (k === 'maxUniformBufferBindingSize' ? 65536 : k === 'minUniformBufferOffsetAlignment' ? 256 : 1 << 30) }),
      features: new Set(),
      lost: new Promise(() => undefined),
      queue: { writeBuffer() {}, submit() {}, writeTexture() {}, copyExternalImageToTexture() {} },
      createBuffer: (d: Any) => {
        const ab = d.mappedAtCreation ? new ArrayBuffer(d.size) : null;
        return it({ size: d.size, getMappedRange: () => ab, unmap() {} });
      },
      createTexture: texture,
      createRenderPipeline: pipeline,
      createRenderPipelineAsync: async () => pipeline(),
      createCommandEncoder: () => ({ beginRenderPass: encoder, finish: () => it() }),
      createRenderBundleEncoder: () => Object.setPrototypeOf(encoder(), page.GPURenderBundleEncoder.prototype),
      popErrorScope: async () => null,
    };
    const device = new Proxy(own, { get: (t, k) => (k in t ? t[k] : k === 'then' ? undefined : () => it()) });
    const context = { configure() {}, getCurrentTexture: texture };
    return { device, drawn, canvas: { style: {}, width: 640, height: 360, addEventListener() {}, removeEventListener() {}, getContext: () => context } };
  };
  if (!page.navigator?.gpu) Object.defineProperty(page, 'navigator', { value: { gpu: { getPreferredCanvasFormat: () => 'bgra8unorm' }, userAgent: 'node' }, configurable: true });

  /** What happens before a frame, by the frame's number; every other frame nothing does. The walker walks in all of them. */
  type Street = { [k: string]: Any };
  const script: Record<number, (s: Street) => void> = {
    12: (s) => (s.hair.material.map = s.picture(9)), // another picture on the hair
    14: (s) => (s.hair.material.alphaTest = 0.3), // its cut moved
    16: (s) => (s.coat.material = new THREE.MeshStandardMaterial({ map: s.picture(3) })), // another coat
    18: (s) => (s.coat.material.map = s.picture(4)), // and another picture on it, which its shadow does not read
    20: (s) => (s.coat.geometry.attributes.position.needsUpdate = true), // the body under it made broader
    22: (s) => (s.coat.geometry = s.coat.geometry.clone()), // another shape altogether
    23: (s) => (s.coat.morphTargetInfluences[0] = 0.5), // the body's own shape slid
    24: (s) => s.hair.bind(s.spare), // the hair hung on other bones
    26: () => releaseAll(), // every body's place in the bone list given up and taken anew
    28: (s) => (s.ground.geometry.attributes.position.needsUpdate = true), // the ground reshaped
    30: (s) => s.bones[1].rotation.set(0.5, 0, 0), // somebody who stands lifts an arm
    32: (s) => (s.leaf.visible = false),
    33: (s) => (s.leaf.visible = true),
    34: (s) => (s.leaf.visible = false),
    35: (s) => (s.leaf.visible = true),
    37: (s) => (s.hair.material.map.offset.x = 0.25), // the hair's picture slid along
    38: (s) => s.person.position.set(1, 0, -5), // and takes a step
  };
  const FRAMES = 42;
  const street = async (how: 'three' | 'ours' | 'all written'): Promise<{ told: Map<string, number[]>; held: string[]; draws: number }> => {
    const stand = card();
    const renderer: Any = new WebGPURenderer({ canvas: stand.canvas, device: stand.device, antialias: false, reversedDepthBuffer: true });
    await renderer.init();
    applyPatches(renderer);
    installShadowCull(renderer);
    setShadowPatch(how !== 'three');
    renderer.shadowMap.enabled = true;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 200);
    camera.position.set(0, 2, 4);
    const sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.position.set(4, 30, 3);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 0.1, far: 100 });
    scene.add(camera, sun, sun.target);
    const pictures: THREE.Texture[] = [];
    const picture = (i: number): THREE.Texture => {
      if (!pictures[i]) {
        pictures[i] = new THREE.DataTexture(new Uint8Array([i, i, i, 255]), 1, 1);
        pictures[i].name = `picture ${i}`;
        pictures[i].needsUpdate = true;
      }
      return pictures[i];
    };
    const names = new Map<object, string>();
    const cast = <T extends THREE.Mesh>(name: string, m: T): T => {
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      names.set(m, name);
      return m;
    };
    const skeletonUnder = (root: THREE.Object3D): THREE.Skeleton => {
      const bones = [new THREE.Bone(), new THREE.Bone()];
      root.add(bones[0]);
      bones[0].add(bones[1]);
      bones[1].position.y = 1;
      root.updateMatrixWorld(true);
      return new THREE.Skeleton(bones);
    };
    const piece = (name: string, sk: THREE.Skeleton, root: THREE.Object3D, m: THREE.Material): THREE.SkinnedMesh => {
      const g = new THREE.BoxGeometry(0.5, 1.8, 0.5);
      const n = g.attributes.position.count;
      g.morphAttributes.position = [new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.1), 3)];
      g.morphTargetsRelative = true;
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4));
      const mesh = cast(name, new THREE.SkinnedMesh(g, m));
      mesh.bind(sk);
      root.add(mesh);
      return mesh;
    };
    const body = (who: string, x: number): { root: THREE.Object3D; sk: THREE.Skeleton; coat: THREE.SkinnedMesh; hair: THREE.SkinnedMesh } => {
      const root = new THREE.Group();
      scene.add(root);
      const sk = skeletonUnder(root);
      const coat = piece(`${who}'s coat`, sk, root, new THREE.MeshStandardMaterial({ map: picture(1) }));
      const hair = piece(`${who}'s hair`, sk, root, new THREE.MeshStandardMaterial({ map: picture(2), alphaTest: 0.5 }));
      root.position.set(x, 0, -4);
      return { root, sk, coat, hair };
    };
    const one = body('the stander', 0);
    const two = body('the walker', 2);
    const ground = cast('the ground', new THREE.Mesh(new THREE.PlaneGeometry(20, 20, 4, 4), new THREE.MeshStandardMaterial({ map: picture(5) })));
    ground.rotation.x = -Math.PI / 2;
    const reeds = new THREE.MeshStandardMaterial({ map: picture(6), alphaTest: 0.4 });
    (reeds as Any).castShadowPositionNode = positionLocal.add(time);
    const plant = cast('the plant', new THREE.Mesh(new THREE.PlaneGeometry(1, 1), reeds));
    // Nearest the sun of all: the first thing three asks about in the pass, whenever it is there.
    const leaf = cast('the leaf', new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: picture(7), alphaTest: 0.2 })));
    leaf.position.set(0, 20, 0);
    const house = cast('the house', new THREE.InstancedMesh(new THREE.BoxGeometry(2, 3, 2), new THREE.MeshStandardMaterial({ map: picture(8), alphaTest: 0.6 }), 2));
    house.setMatrixAt(0, new THREE.Matrix4().makeTranslation(6, 1, -6));
    house.setMatrixAt(1, new THREE.Matrix4().makeTranslation(-6, 1, -6));
    markStill(house);
    const houses = new BundleGroup();
    houses.static = true;
    houses.add(house);
    scene.add(ground, plant, leaf, houses);
    const s: Street = { picture, person: one.root, bones: one.sk.bones, spare: skeletonUnder(one.root), coat: one.coat, hair: one.hair, ground, leaf };

    const N = renderer._nodes;
    const told = new Map<string, number[]>([...names.values()].map((n) => [n, Array.from({ length: FRAMES }, () => 0)]));
    const shadows = new Set<Any>();
    let frame = 0;
    const ask = N.needsRefresh;
    N.needsRefresh = function (this: Any, ro: Any): number {
      const v = ask.call(this, ro);
      if (ro.material.isShadowPassMaterial === true) {
        if (how === 'all written') return shadows.add(ro), 2;
        shadows.add(ro);
        const row = told.get(names.get(ro.object)!)!;
        row[frame] = Math.max(row[frame], v);
      }
      return v;
    };
    const held: string[] = [];
    for (; frame < FRAMES; frame++) {
      N.nodeFrame.time = 0; // the clock is no part of what is compared
      two.root.position.x += 0.01;
      script[frame]?.(s);
      scene.updateMatrixWorld();
      boneFrame();
      N.nodeFrame.frameId++;
      renderer.render(scene, camera);
      if (frame === 3) await new Promise((r) => setTimeout(r, 20));
      // Every number and every picture each caster's program holds, as three's own bindings hold them.
      held.push(
        [...shadows]
          .filter((ro) => ro.object.visible && ro._sourceMaterial === ro.object.material)
          .map((ro) => `${names.get(ro.object)}: ${ro.getBindings().flatMap((g: Any) => g.bindings.map((b: Any) => `${b.name.replace(/\d+/, '')}=${b.isSampledTexture ? b.texture?.name : b.isUniformBuffer && b.buffer ? [...b.buffer].map((x: number) => Math.fround(x)).join() : '-'}`)).join(' ')}`)
          .sort()
          .join('\n'),
      );
    }
    const draws = stand.drawn.n;
    renderer.dispose();
    releaseAll();
    return { told, held, draws };
  };
  const was = SHADOW_PATCH.on;
  const three = await street('three');
  const ours = await street('ours');
  const written = await street('all written');
  setShadowPatch(was);

  const FULL = 2;
  const QUIET = 10; // everything stood and drawn a few times
  const row = (r: { told: Map<string, number[]> }, name: string): number[] => r.told.get(name)!;
  const fullIn = (name: string): number[] => row(ours, name).flatMap((v, i) => (v === FULL && i >= QUIET ? [i] : []));
  const all = [...three.told.keys()].filter((n) => n !== 'the leaf' && n !== 'the house');
  ok(all.every((n) => row(three, n).slice(QUIET).every((v) => v === FULL)), `as three does it, every caster outside a bundle is written in full in every frame (${all.join(', ')})`);
  ok(String(fullIn("the stander's coat")) === '16,20,22,23,26,38', `a person who stands is written only as another coat is put on (16), the body broadens (20), its shape is another (22) or is slid (23), their place in the bone list moves (26) and they step (38): not in the ten still frames before, nor for a picture an opaque shadow does not read (18), nor as they lift an arm (30), whose bones go in the one list (${fullIn("the stander's coat")})`);
  ok(String(fullIn("the stander's hair")) === '12,14,24,26,37,38', `their hair, whose shadow reads its picture, as that changes (12), its cut moves (14), it hangs on other bones (24), its place in the bone list moves (26), the picture slides (37) and they step (38) (${fullIn("the stander's hair")})`);
  ok(["the walker's coat", "the walker's hair"].every((n) => fullIn(n).length === FRAMES - QUIET), 'one who walks is written in every frame');
  ok(String(fullIn('the ground')) === '28', `a piece of the ground is written as it is reshaped and at no other time (${fullIn('the ground')})`);
  ok(fullIn('the plant').length === FRAMES - QUIET, 'a plant that brings a node of its own, moving it, is still written in every frame');
  ok(fullIn('the house').length === 0, "a house in a bundle is not, by the caster's own material and no mark of the shadow's");
  ok([32, 33, 34, 35].every((f) => !["the stander's coat", "the stander's hair", 'the ground', 'the house'].some((n) => row(ours, n)[f] === FULL)), 'a leaf coming and going at the head of the pass, whose cut three finds on the one shared material, has nobody else written again');
  /** The first frame, once everything stands, after which two runs' programs hold different things. */
  const apart = (a: string[], b: string[]): { same: boolean; at: number; why: string } => {
    for (let i = QUIET; i < a.length; i++) {
      const x = a[i].split('\n');
      const y = b[i].split('\n');
      for (let k = 0; k < Math.max(x.length, y.length); k++) {
        if (x[k] === y[k]) continue;
        const c = [...(x[k] ?? '')].findIndex((ch, j) => ch !== y[k]?.[j]);
        return { same: false, at: i, why: `written ${x[k]?.slice(0, 20)} ... ${x[k]?.slice(c - 120, c + 60)} / ours ${y[k]?.slice(0, 20)} ... ${y[k]?.slice(c - 120, c + 60)}` };
      }
    }
    return { same: true, at: -1, why: '' };
  };
  const parts = apart(written.held, ours.held);
  ok(written.held[20].includes('picture 9') && written.held[20].split('\n').length === 8, `what each program holds is read (${written.held[20].split('\n').length} casters)`);
  ok(parts.same, `and after every frame each caster's program holds the very numbers and pictures a write in every frame would have given it (frame ${parts.at}: ${parts.why})`);
  ok(three.draws === ours.draws && written.draws === ours.draws && ours.draws > FRAMES * 8, `and the same is drawn (${three.draws}, ${ours.draws})`);
}

// ---------------------------------------------------------------- 2. shadowCull
{
  const dp: Any = new StandardDrawingPipeline();
  const renderer: Any = { drawingPipeline: dp, sortObjects: false, backend: {}, _currentRenderObjectFunction: null };
  dp.renderer = renderer;
  installShadowCull(renderer);
  const scene = new THREE.Scene();
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshBasicMaterial();
  const things: Any[] = [];
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set((i % 4) - 1.5, 0, -5 - Math.floor(i / 4));
    m.castShadow = i % 3 === 0;
    m.receiveShadow = i % 2 === 0;
    scene.add(m);
    things.push(m);
  }
  scene.updateMatrixWorld();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.updateMatrixWorld();
  const walk = (fn: Any): Any[] => {
    renderer._currentRenderObjectFunction = fn;
    const listed: Any[] = [];
    const list: Any = { push: (o: Any) => listed.push(o), pushLight: () => undefined, pushBundle: () => undefined };
    dp.begin(camera, { frustumArray: null });
    dp.project(scene, camera, 0, list, null);
    return listed;
  };
  const shadowFn = Object.assign(() => undefined, { shadowType: 1 });
  const vsmFn = Object.assign(() => undefined, { shadowType: 3 });
  const mainFn = () => undefined;
  const drawnBy = (listed: Any[], vsm: boolean) => listed.filter((o) => o.castShadow === true || (vsm && o.receiveShadow === true));
  setDrawSwitch('shadowCull', true);
  const onShadow = walk(shadowFn);
  const onMain = walk(mainFn);
  const onVsm = walk(vsmFn);
  setDrawSwitch('shadowCull', false);
  const offShadow = walk(shadowFn);
  const offMain = walk(mainFn);
  const offVsm = walk(vsmFn);
  setDrawSwitch('shadowCull', true);
  const ids = (a: Any[]) => a.map((o) => o.id).join(',');
  ok(offShadow.length === 12 && offMain.length === 12, 'with the cull off three lists every thing in view in every pass');
  ok(ids(onShadow) === ids(drawnBy(offShadow, false)) && onShadow.length === 4, `in a shadow pass the cull lists exactly what the shadow function draws (${onShadow.length} of ${offShadow.length})`);
  ok(ids(onMain) === ids(offMain), 'a main pass is untouched');
  ok(ids(onVsm) === ids(drawnBy(offVsm, true)), "under the variance shadow type a receiver is kept, as three's shadow function draws it");
  ok(DRAW_STATS.shadowCulled >= 8, 'the cull counted what it took');
}

// ---------------------------------------------------------------- 3. the frame report's counters
{
  ok(writeBufferBytes(new Float32Array(16), undefined, undefined) === 64 && writeBufferBytes(new Float32Array(16), 4, undefined) === 48 && writeBufferBytes(new Float32Array(16), 0, 8) === 32 && writeBufferBytes(new ArrayBuffer(100), 10, undefined) === 90, "a writeBuffer's bytes read as WebGPU reads its offset and size (elements of a typed array, bytes of a buffer)");
  // The card's time is summed over whole frames of a resolved set (three's pool, uid `r:<call>:<context>:f<frame>`): a set
  // that began in the middle of frame 7 (its overflow) and ends after two passes of frame 10 (the last frame, three's own
  // answer) gives frames 8 and 9 whole, never 7's tail or 10's head.
  {
    const ts = new Map<string, number>();
    let call = 0;
    const pass = (frame: number, ms: number): void => void ts.set(`r:${call++}:4:f${frame}`, ms);
    pass(7, 0.2); pass(7, 0.1);
    for (const f of [8, 9]) { pass(f, 0.5); pass(f, 2.5); pass(f, 0.25); pass(f, 0.75); }
    pass(10, 0.5); pass(10, 0.4);
    const whole = completeCardFrames(ts);
    ok(whole.length === 2 && whole[0].frame === '8' && whole[1].frame === '9' && whole.every((f) => f.passes === 4 && f.ms === 4), `a resolved set's whole frames are those strictly between its first and last (${JSON.stringify(whole)})`);
    ok(completeCardFrames(new Map([['r:0:4:f3', 1], ['r:1:4:f4', 1]])).length === 0 && completeCardFrames(new Map()).length === 0, 'a set of two frames or fewer holds no whole one');
  }
  const g = globalThis as Any;
  const names = ['GPURenderPassEncoder', 'GPURenderBundleEncoder', 'GPUQueue', 'GPUCommandEncoder', 'GPUDevice'];
  const had = names.map((n) => g[n]);
  class Pass {
    setPipeline() {}
    setBindGroup() {}
    draw() {}
    drawIndexed() {}
    executeBundles() {}
  }
  class Queue {
    writeBuffer() {}
    writeTexture() {}
    submit() {}
  }
  g.GPURenderPassEncoder = Pass;
  g.GPUQueue = Queue;
  const origSet = Pass.prototype.setPipeline;
  const r: Any = { _renderObjectDirect() {}, _renderBundle() {}, _renderScene() {}, _nodes: { needsRefresh: () => 2 } };
  const ownBefore = Object.keys(r).length;
  try {
    const c = installCounters(r);
    const p: Any = new Pass();
    const q: Any = new Queue();
    p.setPipeline();
    p.setPipeline();
    p.setBindGroup(0, {});
    p.drawIndexed(3);
    p.executeBundles([1, 2, 3]);
    q.writeBuffer({}, 0, new Float32Array(4));
    q.submit([]);
    r._renderObjectDirect();
    r._nodes.needsRefresh({});
    c.remove();
    ok(c.counts.calls.get('GPURenderPassEncoder.setPipeline') === 2 && c.counts.calls.get('GPURenderPassEncoder.setBindGroup') === 1 && c.counts.bundlesExecuted === 3 && c.counts.bufferBytes === 16 && c.counts.objects === 1 && c.counts.refresh[2] === 1, 'the counters count each call, the bundles executed, the bytes written, the objects handled and the refreshes by kind');
    ok(Pass.prototype.setPipeline === origSet && Object.keys(r).length === ownBefore && typeof r._nodes.needsRefresh === 'function', 'every wrapper is taken out after the counting window');
  } finally {
    names.forEach((n, i) => (g[n] = had[i]));
  }
}

// ---------------------------------------------------------------- 3b. the draws by pass and by kind
// The game's own report (`gpuFramePerf`) run over frames drawn through three's own walk and its own count of draws, with a
// stand-in for the rest of the renderer: a street of every kind of thing, a sun cascade drawn inside the world pass as three
// draws it, a bundle played back, the rooms and the effects. What hangs where is said by the game's own two methods, cut out
// of `world.ts` and `main.ts`.
{
  const read = (p: string): string => readFileSync(new URL(`../../../src/${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const method = (file: string, head: string): string => {
    const text = read(file);
    const at = text.indexOf(`\n  ${head}`);
    assert.ok(at > 0, `${file} holds ${head}`);
    return stripTypeScriptTypes(`class Cut {${text.slice(at, text.indexOf('\n  }\n', at) + 4)}\n}`);
  };
  const cut = (code: string, names: Record<string, unknown>): Any => new (new Function(...Object.keys(names), `${code}\nreturn Cut;`)(...Object.values(names)))();
  const loose = new THREE.Group();
  const worldPart = cut(method('world/world.ts', 'drawnKinds(out: Map<object, DrawKind>): void {'), {});
  const mainPart = cut(method('main.ts', 'private drawnKinds(out: Map<object, DrawKind>): void {'), { FxMoverList, loosePropsGroup: () => loose });

  const scene = new THREE.Scene();
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshBasicMaterial();
  const want = new Map<object, string>();
  /** A mesh hung under `parent`, with the kind it must be counted as. */
  const hang = (parent: THREE.Object3D, kind: string, how: { name?: string; data?: object; layer?: number } = {}): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.name = how.name ?? '';
    Object.assign(m.userData, how.data);
    if (how.layer !== undefined) m.layers.set(how.layer);
    m.frustumCulled = false;
    parent.add(m);
    want.set(m, kind);
    return m;
  };
  const group = (parent: THREE.Object3D, name = ''): THREE.Group => {
    const g = new THREE.Group();
    g.name = name;
    parent.add(g);
    return g;
  };
  // The ground: a chunk's own mesh, what grows on it, its grass, the far tiles and the far ground's patch, all under one root.
  const chunkRoot = group(scene);
  const chunk = group(chunkRoot);
  hang(chunk, 'near ground');
  const props = group(chunk);
  const flora = group(props);
  for (let i = 0; i < 3; i++) hang(flora, 'plants');
  hang(chunkRoot, 'plants', { name: 'grass' });
  hang(chunkRoot, 'plants', { name: 'far card field' });
  const tile = hang(chunkRoot, 'far ground');
  const patch = hang(chunkRoot, 'far ground');
  // Placed: a house, a placed tree (it carries both marks), a landmark, a door, a lake, a star, a room of the house's.
  const house = hang(scene, 'buildings and props', { data: { casterRadius: 4, casterFlora: false } });
  hang(scene, 'plants', { name: 'level:a-tree', data: { casterRadius: 3, casterFlora: true } });
  hang(scene, 'buildings and props', { name: 'landmark' });
  hang(scene, 'buildings and props', { name: 'door:a' });
  hang(scene, 'sky and water', { name: 'water:a-lake' });
  hang(group(scene, 'night sky'), 'sky and water', { name: 'night: stars' });
  hang(scene, 'buildings and props', { layer: ROOMS_LAYER });
  // People: one in the crowd's own root whose skin has a plant's name, never hung with the plants' marks; one fighter.
  const mobiles = group(scene, 'mobiles');
  hang(group(mobiles, 'mobile:a'), 'people', { name: 'nightsister_body' });
  const fighter = group(scene);
  hang(fighter, 'people');
  // A speeder with its rider on it, a ship with its own rooms on the rooms' layer, and one crate.
  const speeder = group(scene);
  hang(speeder, 'ships and vehicles');
  const player = group(speeder);
  hang(player, 'people');
  const ship = group(scene);
  hang(ship, 'ships and vehicles');
  hang(ship, 'ships and vehicles', { layer: ROOMS_LAYER });
  const cabin = group(scene);
  hang(cabin, 'ships and vehicles');
  scene.add(loose);
  hang(loose, 'buildings and props');
  // Sparks nobody speaks for, and a hidden branch no walk may go into.
  hang(scene, 'the rest');
  const hidden = group(scene);
  hidden.visible = false;
  hang(hidden, 'never');
  // And a room of a house out of sight.
  const outOfSight = group(scene, 'door:b');
  outOfSight.visible = false;
  scene.updateMatrixWorld(true);
  // The bundle played back: two of the houses' pieces, drawn by no draw of three's.
  const bundled = [new THREE.Mesh(geo, mat), new THREE.Mesh(geo, mat)];
  for (const b of bundled) b.userData.casterRadius = 2;

  Object.assign(worldPart, { chunkRoot, chunks: new Map([['a', { props, extra: null }]]), farTiles: new Map([['b', tile]]), horizonSession: { patch, skirt: null }, sky: null, swgSky: null, spaceBodies: null, spaceVolumes: null, nebulae: null, weather: { scene: new THREE.Scene() }, turrets: { group: group(scene, 'turret') }, structures: [], creatures: { group: group(scene) }, mobiles: { group: mobiles } });
  worldPart.doors = { moved: [] };
  mainPart.world = worldPart;
  mainPart.collectMovers = (out: FxMoverList): void => {
    out.add(player, true, 'player');
    out.add(speeder, true, 'ridden');
    out.add(ship, false, 'vehicle', null, cabin);
    out.add(fighter, false, 'npc');
    out.add(loose, false, 'vehicle');
  };

  const roots = new Map<object, DrawKind>();
  mainPart.drawnKinds(roots);
  const seen = new Map<object, DrawKind | null>();
  const wrong = [...want].filter(([o, kind]) => kind !== 'never' && kindOfDrawn(o, roots, seen) !== kind).map(([o, kind]) => `${(o as Any).name || 'a mesh'}: ${kindOfDrawn(o, roots, seen)}, not ${kind}`);
  ok(wrong.length === 0 && new Set(want.values()).size === DRAW_KINDS.length + 1, `each thing in the street is of its own kind, every kind among them, by the nearest word over it (${wrong.join('; ')})`);
  ok(new RegExp(`export const INTERIOR_LAYER = ${ROOMS_LAYER};`).test(read('world/portalRender.ts')), "the rooms' layer is the portal renderer's own number");

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.layers.enableAll();
  camera.updateMatrixWorld();
  const cascade = new THREE.OrthographicCamera(-50, 50, 50, -50, 0.1, 100);
  cascade.updateMatrixWorld();
  const quad = new THREE.Mesh(geo, mat);
  const fxScene = new THREE.Scene();
  fxScene.name = 'fx.gpu.output';
  fxScene.add(quad);
  // Three's own answers: the house written whole every time, the people for what they share, the rest not at all.
  const refresh = (o: object): number => (o === house || bundled.includes(o as THREE.Mesh) ? 2 : want.get(o) === 'people' ? 1 : 0);
  const stage: Any = {
    info: new Info(),
    drawingPipeline: new StandardDrawingPipeline(),
    sortObjects: false,
    backend: {},
    _nodes: { needsRefresh: (ro: Any) => refresh(ro.object) },
    _renderObjectDirect(object: Any) {
      this._nodes.needsRefresh({ object });
      this.info.update(object, 36, 1);
    },
    _renderBundle() {
      for (const object of bundled) this._nodes.needsRefresh({ object });
    },
    _renderScene(s: Any, cam: Any) {
      const dp = this.drawingPipeline;
      const listed: Any[] = [];
      dp.begin(cam, { frustumArray: null });
      dp.project(s, cam, 0, { push: (o: Any) => listed.push(o), pushLight: () => undefined, pushBundle: () => undefined }, null);
      if (s === scene && cam === camera) {
        this._renderScene(scene, cascade);
        this._renderBundle();
      }
      for (const o of listed) this._renderObjectDirect(o);
    },
  };
  stage.drawingPipeline.renderer = stage;
  /** Everything a counter may lie over, as it stands: the four things of three's, each member with whose it is. */
  const lies = (): string => [stage, stage._nodes, stage.info, stage.drawingPipeline].map((o) => Object.getOwnPropertyNames(o).filter((k) => typeof o[k] === 'function').join()).join(' | ');
  const held = (): unknown[] => [stage._renderObjectDirect, stage._renderBundle, stage._renderScene, stage._nodes.needsRefresh, stage.info.update, stage.drawingPipeline.project];
  const before = held();
  const laidBefore = lies();

  let ended = 0;
  let t = 1000;
  const wrappedAt: number[] = [];
  const drawFrame = (): void => {
    if (held().some((f, i) => f !== before[i])) wrappedAt.push(ended);
    // The frame's milliseconds on this clock: two of the player's, one of nobody's, and in the drawing one that makes it ready,
    // two of the passes', a half of nobody's and a quarter of the effects'.
    perf.frameStart(t);
    perf.begin(SEC.player);
    t += 2;
    perf.end(SEC.player);
    t += 1;
    perf.begin(SEC.draw);
    perf.begin(SEC.prepare);
    t += 1;
    perf.end(SEC.prepare);
    perf.begin(SEC.portals);
    perf.passBegin(PASS.world);
    stage._renderScene(scene, camera);
    t += 2;
    perf.passEnd(PASS.world);
    perf.end(SEC.portals);
    t += 0.5;
    perf.passBegin(PASS.post);
    stage._renderScene(fxScene, camera);
    t += 0.25;
    perf.passEnd(PASS.post);
    perf.end(SEC.draw);
    perf.frameEnd(t, 0);
    ended++;
  };
  const now = performance.now;
  Object.defineProperty(performance, 'now', { value: () => t, configurable: true, writable: true });
  for (let i = 0; i < 5; i++) drawFrame();
  let out: Any = null;
  void gpuFramePerf(stage, { ended: () => ended, cascadeNodes: () => [{ shadow: { camera: cascade } }], switches: () => ({}), timer: {} as Any, kinds: (m) => mainPart.drawnKinds(m) }, { frames: 8 }).then((r) => (out = r));
  const from = ended;
  for (let i = 0; i < 400 && !out; i++) {
    drawFrame();
    await new Promise((r) => setImmediate(r));
  }
  const upTo = ended;
  for (let i = 0; i < 5; i++) drawFrame();
  Object.defineProperty(performance, 'now', { value: now, configurable: true, writable: true });
  assert.ok(out, 'the report answered');
  ok(out.mainThread.unnamed.frame === 1 && out.mainThread.unnamed.draw === 0.5, `the report says what of the frame, and of its drawing, stands under no name (${JSON.stringify(out.mainThread.unnamed)})`);
  const p = out.byPass;
  const [DRAWS, LOOKED, SHARED, FULL, BUNDLED] = ['draws', 'looked over', 'shared', 'full', 'in bundles'].map((c) => p.columns.indexOf(c));
  ok([DRAWS, LOOKED, SHARED, FULL, BUNDLED].join() === '0,1,2,3,4', `the columns are named (${p.columns})`);

  // The whole, counted here by hand: every thing not hidden, walked once a pass that walks the street, and the effects' own.
  let shown = 0;
  let meshes = 0;
  const count = (o: THREE.Object3D): void => {
    if (!o.visible) return;
    shown++;
    if ((o as THREE.Mesh).isMesh) meshes++;
    for (const c of o.children) count(c);
  };
  count(scene);
  // The cascade's camera sees the first layer alone: it goes into the things of the rooms' layer and lists none of them.
  const onRooms = [...want.keys()].filter((o) => (o as THREE.Mesh).layers.mask === 1 << ROOMS_LAYER).length;
  const w = p.passes['world pass'];
  const c0 = p.passes['cascade 0'];
  const fx = p.passes.effects;
  ok(w && c0 && fx && Object.keys(p.passes).length === 3, `three passes, the cascade three draws inside the world pass its own (${Object.keys(p.passes)})`);
  ok(w.whole[LOOKED] === shown && c0.whole[LOOKED] === shown && fx.whole[LOOKED] === 2, `each walk's things are counted once, the hidden branch not gone into (${w.whole[LOOKED]} and ${c0.whole[LOOKED]} of ${shown}, ${fx.whole[LOOKED]})`);
  ok(w.whole[DRAWS] === meshes && c0.whole[DRAWS] === meshes - onRooms && fx.whole[DRAWS] === 1 && p.hidden === 4 && JSON.stringify(p.hiddenKinds) === JSON.stringify({ 'buildings and props': 2, 'the rest': 2 }), `each pass's draws are its own (${w.whole[DRAWS]}, ${c0.whole[DRAWS]}, ${fx.whole[DRAWS]}), and each hidden thing is met once a walk of the street, under its own kind (${JSON.stringify(p.hiddenKinds)})`);
  // By kind, against the street as it was laid.
  const laid = (kind: string, layer = true): number => [...want].filter(([o, k]) => k === kind && (layer || (o as THREE.Mesh).layers.mask !== 1 << ROOMS_LAYER)).length;
  ok(DRAW_KINDS.every((k) => (w[k]?.[DRAWS] ?? 0) === laid(k) && (c0[k]?.[DRAWS] ?? 0) === laid(k, false)), `in both passes each kind draws what was laid of it (${DRAW_KINDS.map((k) => `${k} ${w[k]?.[DRAWS] ?? 0}`).join(', ')})`);
  ok(w['buildings and props'][BUNDLED] === 2 && w.whole[BUNDLED] === 2 && w['buildings and props'][FULL] === 3 && w.people[SHARED] === 3 && w.whole[SHARED] === 3, "what a bundle plays back is counted apart from the draws, with its refreshes under its kind; the people's are the shared ones");
  // The kinds add up to the whole, in every pass and over them all, and to the renderer's own whole counted beside them.
  const sums = (rows: Record<string, number[]>): string => p.columns.map((_: string, c: number) => Object.entries(rows).reduce((a, [k, v]) => (k === 'whole' ? a : a + v[c]), 0)).join();
  ok(Object.values(p.passes).every((rows) => sums(rows as Any) === (rows as Any).whole.join()) && sums(p.kinds) === p.whole.join(), 'the kinds add up to the whole of each pass, and the passes to the whole of the frame');
  ok(p.whole[DRAWS] === out.perFrame.draws && p.whole[SHARED] === out.perFrame.refresh.shared && p.whole[FULL] === out.perFrame.refresh.full && out.perFrame.draws > 0 && p.apart.draws === 0 && p.apart.shared === 0 && p.apart.full === 0, `and that whole is the renderer's own (${p.whole[DRAWS]} draws a frame of ${out.perFrame.draws}; ${JSON.stringify(p.apart)} apart)`);
  // An ordinary frame pays nothing: not one wrapper lies over three's before the report is asked, while it times, or after it.
  ok(held().every((f, i) => f === before[i]) && lies() === laidBefore, 'nothing is left over three once the count is done, and no field of its own is left behind');
  ok(wrappedAt.length >= 8 && wrappedAt.length <= 9 && wrappedAt[0] >= from + 8 && wrappedAt[wrappedAt.length - 1] < upTo, `the wrappers lay over the counting window alone: frames ${wrappedAt[0]} to ${wrappedAt[wrappedAt.length - 1]} of ${from} to ${upTo}, after the frames that are timed`);
  const uses = read('core/gpu/framePerf.ts').split('installCounters(').length - 1;
  const others = ['main.ts', 'core/gpu/start.ts', 'world/world.ts'].filter((f) => /installCounters|new KindCounts/.test(read(f)));
  ok(uses === 2 && others.length === 0, 'and they are put in by the report alone, in its one window');
}

// ---------------------------------------------------------------- 4. the doorways' passes
{
  // The game's own portal renderer draws whole frames over a card of a few thousand pixels, once as WebGPU has it and once as
  // WebGL has it (each polygon by a call of its own, in the order the picture is defined by). What a call draws is listed and
  // sorted by three's own drawing pipeline and render list, and each thing's stencil and depth are done to the pixels as its
  // material asks when it is drawn.
  const W = 96, H = 60;
  interface Call { what: string; items: { mesh: THREE.Mesh; is: string; ref: number; tests: boolean }[] }
  const camera = new THREE.PerspectiveCamera(60, W / H, 0.05, 9000);
  const rays: THREE.Vector3[] = [];
  const card = () => {
    const stencil = new Uint8Array(W * H), depth = new Float64Array(W * H), colour = new Uint16Array(W * H);
    const calls: Call[] = [];
    const lists = new Map<object, Any>();
    const dp: Any = new StandardDrawingPipeline();
    let rooms = 0;
    const s: Any = {
      calls, stencil, depth, colour, portals: null, world: null, backwards: false, sortObjects: true,
      autoClear: true, info: { render: { calls: 0, triangles: 0 } }, shadowMap: { enabled: false }, renderBufferDirect: () => undefined,
      state: { buffers: { stencil: { setClear: () => undefined } } },
      getDrawingBufferSize: (v: THREE.Vector2) => v.set(W, H),
      clear() { stencil.fill(1); depth.fill(Infinity); colour.fill(0); rooms = 0; calls.length = 0; },
      render(target: Any, cam: THREE.Camera) {
        s.info.render.calls++;
        if (target.matrixWorldAutoUpdate === true) target.updateMatrixWorld();
        if (target === s.world || target === s.portals.passScenes.rooms) {
          // The world a wall forty metres off with a post before it at three; a building's rooms sixty off, behind the wall, so
          // that they show where the depth was reset and nowhere else.
          const world = target === s.world;
          if (!world) rooms++;
          for (let i = 0; i < W * H; i++) {
            const d = !world ? 60 : i % W > 44 && i % W < 48 ? 3 : 40;
            if (stencil[i] !== PORTAL_REF.value || d > depth[i]) continue;
            depth[i] = d;
            colour[i] = world ? 1 : 1 + rooms;
          }
          calls.push({ what: world ? 'world' : 'rooms', items: [] });
          return;
        }
        let list = lists.get(target);
        if (!list) lists.set(target, (list = new RenderList({ getNode: () => ({ setLights: () => undefined }), enabled: true } as Any, target, cam as Any)));
        dp.begin(cam, { frustumArray: null });
        dp.beginRenderList(list);
        dp.project(target, cam, 0, list, null);
        dp.finishRenderList(list);
        list.sort(null, null);
        const items: Call['items'] = [];
        for (const { object, material: m } of s.backwards ? [...list.opaque].reverse() : list.opaque) {
          const reset = m === s.portals.resetMat;
          items.push({ mesh: object, is: reset ? 'reset' : m.stencilRef === 1 ? 'open' : 'restore', ref: m.stencilRef, tests: m.depthTest });
          assert.ok(m.stencilWrite && m.stencilFunc === THREE.EqualStencilFunc && m.stencilFuncMask === 0xff && m.stencilZPass === (reset ? THREE.KeepStencilOp : THREE.IncrementStencilOp) && m.stencilFail === THREE.KeepStencilOp && m.stencilZFail === THREE.KeepStencilOp, 'each asks for one number of the stencil, and a doorway writes the next');
          for (let i = 0; i < W * H; i++) {
            if (stencil[i] !== m.stencilRef) continue;
            const d = reset ? Infinity : reach(object, rays[i]);
            if (d < 0 || (m.depthTest && m.depthFunc !== THREE.AlwaysDepth && d > depth[i])) continue;
            if (m.stencilZPass === THREE.IncrementStencilOp) stencil[i]++;
            if (m.depthWrite) depth[i] = d;
          }
        }
        assert.ok(list.transparent.length === 0 && list.lightsArray.length === 0, 'nothing of it is drawn as see-through, and no light is met');
        calls.push({ what: 'doorways', items });
      },
    };
    dp.renderer = s;
    return s;
  };
  const ray = new THREE.Ray(), at = new THREE.Vector3(), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  /** How far off along a pixel's ray a polygon stands, or -1 where it does not cover the pixel (a box is there for an eye that sees its faces' fronts alone). */
  const reach = (mesh: THREE.Mesh, dir: THREE.Vector3): number => {
    ray.set(camera.position, dir);
    const p = mesh.geometry.getAttribute('position'), index = mesh.geometry.getIndex(), front = (mesh.material as THREE.Material).side === THREE.FrontSide;
    for (let k = 0; k < (index ?? p).count; k += 3) {
      for (let c = 0; c < 3; c++) v[c].fromBufferAttribute(p, index ? index.getX(k + c) : k + c).applyMatrix4(mesh.matrixWorld);
      if (ray.intersectTriangle(v[0], v[1], v[2], front, at)) return at.distanceTo(camera.position);
    }
    return -1;
  };
  /** A house of one room whose ways out are holes in the wall toward the street, the lower corners of each at `x0` and `x1`. */
  const house = (id: string, x: number, z: number, doors: [number, number][]): Any => {
    const def = { id, bounds: { min: [-6, 0, -5], max: [6, 3, 5] }, cells: [
      { index: 0, name: 'r0', bounds: { min: [-6, 0, -5], max: [6, 3, 5] }, portals: doors.map((_, k) => ({ geometry: k, target: 1, passable: true })) },
      { index: 1, name: 'room', bounds: { min: [-6, 0, -5], max: [6, 3, 5] }, portals: doors.map((_, k) => ({ geometry: k, target: 0, passable: true })) },
    ] };
    const portals = doors.map(([x0, x1], k) => {
      const verts = [[x0, 0.2], [x1, 0.2], [x1, 2.6], [x0, 2.6]].map(([a, b]) => new THREE.Vector3(a, b, 5));
      const normal = new THREE.Vector3(0, 0, 1);
      return { verts, indices: [0, 1, 2, 0, 2, 3], normal, d: 5, links: [{ from: 0, to: 1 }, { from: 1, to: 0 }], passable: true, k };
    });
    const matrix = new THREE.Matrix4().makeTranslation(x, 0, z);
    return { model: { portals, def }, matrix, inverse: matrix.clone().invert(), x, z, radius: 8, interior: [], interiorCell: [] };
  };
  // Two doorways of the first lap over one another, and the second's and third's stand behind the first's on the screen.
  const near = house('near', 0, 0, [[-5, -3], [-3.5, -1], [0, 1.5], [3, 5]]);
  const middle = house('middle', 1.5, -12, [[-5, -2], [-1, 2], [3, 5.5]]);
  const far = house('far', -1, -20, [[-6, 0], [1, 6]]);
  const world = new THREE.Scene();
  const look = (z: number, toward: number): void => {
    camera.position.set(0.3, 1.6, z);
    camera.lookAt(0.3, 1.6, z + toward);
    camera.updateMatrixWorld(true);
    rays.length = 0;
    for (let i = 0; i < W * H; i++) rays.push(new THREE.Vector3((((i % W) + 0.5) / W) * 2 - 1, 1 - ((Math.floor(i / W) + 0.5) / H) * 2, 0.5).unproject(camera).sub(camera.position).normalize());
  };
  const nothing = (): void => undefined;
  const rtWas = GPU.rt;
  /** One frame, or a few: the pixels and the calls the last one left. */
  const frames = (gpu: boolean, view: Any, houses: Any[], n = 1, backwards = false): Any => {
    GPU.webgpu = gpu;
    GPU.rt = { bones: { frame: nothing }, motion: { frame: nothing }, morphBake: { frame: nothing }, bundles: { frame: nothing, pass: nothing }, lampRound: { may: false }, standIns: { depthReset: () => new THREE.MeshBasicMaterial() } } as Any;
    const s = card();
    try {
      s.portals = new PortalRenderer(s);
      s.world = world;
      s.backwards = backwards;
      for (let i = 0; i < n; i++) s.portals.render(world, camera, view, houses);
    } finally {
      GPU.webgpu = false;
      GPU.rt = rtWas;
    }
    return s;
  };
  const said = (s: Any): string => s.calls.map((c: Call) => (c.items.length ? c.items.map((i) => `${i.is} ${i.ref}`).join(' ') : c.what)).join(' | ');
  const alike = (a: Any, b: Any): boolean => ['stencil', 'depth', 'colour'].every((k) => a[k].every((x: number, i: number) => x === b[k][i]));
  const count = (s: Any, n: number): number => s.stencil.reduce((a: number, x: number) => a + (x === n ? 1 : 0), 0);

  look(17, -1);
  const one = frames(true, null, [near]), oneGl = frames(false, null, [near]);
  ok(said(one) === 'world | open 1 open 1 open 1 open 1 reset 2 | rooms | restore 2 restore 2 restore 2 restore 2', `a house's four doorways and the depth reset behind them are one call, and their restore another (${said(one)})`);
  ok(one.calls[1].items.every((i: Any) => i.tests) && one.calls[3].items.every((i: Any) => !i.tests), 'the openings and the reset ask the depth, the restore does not');
  ok(oneGl.calls.filter((c: Call) => c.what === 'doorways').length === 9 && alike(one, oneGl) && count(one, 3) > 100 && count(one, 2) === 0, `the nine calls WebGL makes of it leave every pixel's stencil, depth and colour the same (${count(one, 3)} pixels of rooms)`);

  const street = [near, middle, far];
  const three = frames(true, null, street), threeGl = frames(false, null, street);
  ok(said(three) === 'world | open 1 open 1 open 1 open 1 reset 2 | rooms | restore 2 restore 2 restore 2 restore 2 open 1 open 1 open 1 reset 2 | rooms | restore 2 restore 2 restore 2 open 1 open 1 reset 2 | rooms | restore 2 restore 2', `of three houses each restore goes along with the next one's openings, before them (${said(three)})`);
  ok(threeGl.calls.filter((c: Call) => c.what === 'doorways').length === 21 && alike(three, threeGl) && new Set(three.colour).size === 4, `twenty-one calls are four, and every pixel is the same, with the rooms of all three seen (${[...new Set(three.colour)].sort()})`);
  ok(!alike(frames(true, null, street, 1, true), threeGl), 'and drawn in the wrong order they would not be: the pixels tell');
  const log = three.portals.passLog.map((p: Any) => p.label);
  ok(log.join() === 'world,doorways,interior,doorways,interior,doorways,interior,doorways' && three.portals.passes === 8 && three.portals.passLog.every((p: Any) => p.calls === 1), `the log says every pass once (${log})`);

  look(0, 1);
  const inside = frames(true, near, [near]), insideGl = frames(false, near, [near]);
  ok(said(inside) === 'rooms | open 1 open 1 open 1 open 1 reset 2 | world', `from inside the ways out are one call with their reset (${said(inside)})`);
  ok(alike(inside, insideGl) && count(inside, 2) > 100 && insideGl.calls.length === inside.calls.length + inside.calls[1].items.length - 1, 'and every pixel is as WebGL leaves it');

  // Kept from frame to frame: the one root and its slots, with nothing of a house in them between frames, no parent given to
  // a doorway and its place left as it was written.
  look(17, -1);
  const kept = frames(true, null, street, 3), slots = kept.portals.doorwayRoot.children;
  ok(alike(kept, three) && slots.length === 8 && slots.every((o: Any) => o === kept.portals.noDoorway && !o.visible), `after three frames the slots are the longest pass's (${slots.length}), and hold no doorway`);
  const doors = [near, middle, far].flatMap((b) => kept.portals.portalMeshes.get(b).map((d: Any) => [b, d.plain]));
  ok(doors.length === 9 && doors.every(([b, m]: Any) => m.parent === null && m.matrixWorld.equals(b.matrix)), 'a doorway has no parent and stands where its house does');

  // A house two of whose doorways are boxes, their frames standing close behind them (`doorwayFit.ts`): the same calls in the same
  // order, each of the two kinds on materials of its own, and the same pixels from both renderers, for an eye in the street and in the room.
  const boxed = house('boxed', 0, 0, [[-5, -3], [-3.5, -1], [0, 1.5], [3, 5]]);
  for (const p of boxed.model.portals) {
    p.normal.set(0, 0, -1);
    p.d = -5;
  }
  boxed.model.doorways = { street: Float64Array.of(0.3, 0, 0.2, 0), room: Float64Array.of(0, 0, 0.25, 0), shut: new Uint8Array(4) };
  const sides = (c: Call): string => c.items.filter((i) => i.is !== 'reset').map((i) => ((i.mesh.material as THREE.Material).side === THREE.FrontSide ? 'box' : 'polygon')).sort().join(' ');
  for (const [z, toward, view, want] of [[17, -1, null, 'box box polygon polygon'], [0, 1, boxed, 'box polygon polygon polygon']] as const) {
    look(z, toward);
    const gpu = frames(true, view, [boxed]), gl = frames(false, view, [boxed]), plain = frames(true, view, [near]);
    const shown = view ? 2 : 3;
    ok(said(gpu) === said(plain) && alike(gpu, gl) && count(gpu, shown) >= count(plain, shown) && count(gpu, shown) < count(plain, shown) * 1.1, `a doorway drawn as a box ${view ? 'from the room' : 'from the street'} takes the same calls as its polygon and leaves the same pixels open (${count(plain, shown)}, ${count(gpu, shown)} as boxes)`);
    const at2 = gpu.calls.findIndex((c: Call) => c.what === 'doorways');
    ok(sides(gpu.calls[at2]) === want && gpu.calls.filter((c: Call) => c.what === 'doorways').every((c: Call) => sides(c) === want), `and each of them wears its own kind's material in both passes (${want})`);
  }
}

// ---------------------------------------------------------------- 5. nothing more made a frame
{
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, ['--expose-gc', new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), '--alloc'], { encoding: 'utf8', timeout: 300000 });
  const line = (r.stdout ?? '').trim().split('\n').pop() ?? '';
  let b: Record<string, number> = {};
  try {
    b = JSON.parse(line);
  } catch {
    ok(false, `the allocation measure answered (${line || r.stderr})`);
  }
  for (const k of ['replay', 'shadowCull']) {
    const on = b[`${k}.on`], off = b[`${k}.off`];
    ok(Number.isFinite(on) && Number.isFinite(off), `${k}: measured with no collection in the window (${on}, ${off})`);
    ok(on <= off + 0.5, `${k}: with it on a render makes no more than with it off (${on.toFixed(2)} bytes a render against ${off.toFixed(2)})`);
  }
  ok(Number.isFinite(b.doorways) && b.doorways < 0.5, `the doorways of two houses are queued and passed with nothing made (${b.doorways?.toFixed(2)} bytes a frame)`);
}

console.log(`gpuDraw: ${checks} checks passed`);
// The warm-up's kept message channel, loaded with the patches, would hold the process open.
process.exit(0);
