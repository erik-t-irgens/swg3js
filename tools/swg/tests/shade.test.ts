// One shadow a body (`src/world/mobiles/shade.ts`), over made-up bodies with three in node: the shape poured from a look's pieces has the very
// triangles of the pieces where they stand, in any pose, with their sliders, their bind matrices, what their clothes hide and their draw ranges; a
// piece that throws its shadow some other way is left out of it and casts for itself; a clone of the look moves with its own bones and shares the
// shape; exactly one of a piece and the shape casts whatever is asked, for the sun and for a lamp; a hologram's copy has none; the sun's maps, made by the
// game's own `makeSun`, see it where no view does; and the wiring, read as text.
//
// Everything here is synthetic: numbers chosen for this test, nothing read from the game's files.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { FX_LAYERS } from '../../../src/core/fxRegistry.ts';
import { SUN_SEES, makeSun } from '../../../src/core/gpu/sun.ts';
import { SHADOW_ONLY_MASK } from '../../../src/player/headHide.ts';
import { lampCasts, mayCast, type Thing } from '../../../src/world/lamps/casters.ts';
import { cloneShared } from '../../../src/world/mobiles/cloneShared.ts';
import { SHADE_MATERIAL, SHADE_TUNE, castBody, dropShade, isShade, pourShade, standsAside } from '../../../src/world/mobiles/shade.ts';
import { ACTOR_LAYER, INTERIOR_LAYER, markActor } from '../../../src/world/portalRender.ts';
import { SHADOW_SPLIT_TUNE, splitBreaks } from '../../../src/world/shadowSplits.ts';
import { rolls, triangles } from './lampStand.ts';

let checks = 0;
const ok = (cond: unknown, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const roll = rolls(20261230);
const near = (a: number, b: number) => a + (b - a) * roll();

/** A skeleton of `n` joints in a chain with side branches, hung under a frame of its own turn and size as a converted model's is. */
function skeletonOf(n: number): { root: THREE.Group; frame: THREE.Group; skeleton: THREE.Skeleton } {
  const root = new THREE.Group();
  const frame = new THREE.Group();
  frame.rotation.set(near(-1, 1), near(-1, 1), near(-1, 1));
  frame.scale.setScalar(near(0.5, 1.5));
  root.add(frame);
  const bones: THREE.Bone[] = [];
  for (let i = 0; i < n; i++) {
    const b = new THREE.Bone();
    b.position.set(near(-0.2, 0.2), near(0.05, 0.3), near(-0.2, 0.2));
    b.rotation.set(near(-0.5, 0.5), near(-0.5, 0.5), near(-0.5, 0.5));
    (i === 0 ? frame : bones[Math.floor(roll() * i)]).add(b);
    bones.push(b);
  }
  root.updateMatrixWorld(true);
  return { root, frame, skeleton: new THREE.Skeleton(bones) };
}

/** A piece of `n` places held by four joints each. */
function piece(skeleton: THREE.Skeleton, n: number, material: THREE.Material, over: { index?: boolean; morphs?: number; range?: boolean; bind?: boolean } = {}): THREE.SkinnedMesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, () => near(-1, 1)), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(0.5), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  const joints: number[] = [];
  const weights: number[] = [];
  for (let i = 0; i < n; i++) {
    const w = [roll(), roll(), roll(), roll()];
    const all = w[0] + w[1] + w[2] + w[3];
    for (let k = 0; k < 4; k++) {
      joints.push(Math.floor(roll() * skeleton.bones.length));
      weights.push(w[k] / all);
    }
  }
  g.setAttribute('skinIndex', new THREE.Float32BufferAttribute(joints, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  // (What the clothes hide is cut out of the index, so some places are in no triangle.)
  if (over.index !== false) g.setIndex(Array.from({ length: Math.floor(n / 2) * 3 }, () => Math.floor(roll() * n * 0.8)));
  if (over.range) g.setDrawRange(3, Math.floor((g.index ? g.index.count : n) / 6) * 3);
  if (over.morphs) {
    g.morphTargetsRelative = true;
    g.morphAttributes.position = Array.from({ length: over.morphs }, () => new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, () => near(-0.1, 0.1)), 3));
  }
  const m = new THREE.SkinnedMesh(g, material);
  if (over.morphs) m.morphTargetInfluences = Array.from({ length: over.morphs }, (_x, i) => (i % 2 ? 0 : roll()));
  m.position.set(near(-3, 3), near(-3, 3), near(-3, 3));
  m.bind(skeleton, over.bind ? new THREE.Matrix4().compose(new THREE.Vector3(roll(), roll(), roll()), new THREE.Quaternion().setFromEuler(new THREE.Euler(roll(), roll(), roll())), new THREE.Vector3(1.2, 1.2, 1.2)) : new THREE.Matrix4());
  return m;
}

/** The triangles three would draw of a mesh, where they stand: its index cut to its range. */
function drawnOf(m: THREE.SkinnedMesh): number[] {
  const all = triangles(m as unknown as Thing);
  const from = Math.max(0, m.geometry.drawRange.start) * 3;
  return [...all.slice(from, Math.min(all.length, from + m.geometry.drawRange.count * 3))];
}

const pose = (root: THREE.Object3D) => {
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone) o.rotation.set(near(-1, 1), near(-1, 1), near(-1, 1));
  });
  root.position.set(near(-50, 50), near(-5, 5), near(-50, 50));
  root.rotation.y = near(-3, 3);
  root.scale.setScalar(near(0.6, 1.4));
  root.updateMatrixWorld(true);
};

// ---- The shape is the pieces. ----
{
  let most = 0;
  let corners = 0;
  let places = 0;
  let had = 0;
  for (let k = 0; k < 40; k++) {
    const { root, frame, skeleton } = skeletonOf(4 + Math.floor(roll() * 40));
    const material = new THREE.MeshStandardMaterial();
    const pieces: THREE.SkinnedMesh[] = [];
    for (let i = 0; i < 2 + (k % 7); i++) {
      const m = piece(skeleton, 30 + Math.floor(roll() * 200), material, { index: i % 3 !== 2, morphs: i % 2 ? 7 : 0, range: k % 5 === 1 && i === 0, bind: k % 3 === 1 });
      (i % 2 ? root : frame).add(m);
      pieces.push(m);
    }
    const shade = pourShade(root)!;
    assert.ok(shade !== null && shade.parent === root && shade.skeleton === skeleton);
    for (let turn = 0; turn < 5; turn++) {
      pose(root);
      const want: number[] = [];
      root.traverse((o) => {
        if (pieces.includes(o as THREE.SkinnedMesh)) want.push(...drawnOf(o as THREE.SkinnedMesh));
      });
      const got = drawnOf(shade);
      assert.equal(got.length, want.length);
      // (Each within the reach of the pose: metres a few tens off.)
      for (let i = 0; i < got.length; i++) most = Math.max(most, Math.abs(got[i] - want[i]));
      corners += got.length / 3;
    }
    places += shade.geometry.attributes.position.count;
    for (const m of pieces) had += m.geometry.attributes.position.count;
  }
  ok(most < 2e-5, `40 bodies of two to eight pieces in five poses each: every one of ${corners} corners of the shape stands where its piece's does (${(most * 1e6).toFixed(1)} millionths of a metre at the most)`);
  ok(places < had, `places no triangle uses are left out of it (${places} of ${had})`);
}

// ---- What is left out of it, and cases with none. ----
{
  const { root, skeleton } = skeletonOf(12);
  const other = new THREE.Skeleton(skeleton.bones.slice(0, 6), skeleton.boneInverses.slice(0, 6));
  const plain = () => new THREE.MeshStandardMaterial();
  const inside = [piece(skeleton, 40, plain()), piece(skeleton, 40, plain()), piece(skeleton, 40, plain())];
  const water = plain();
  water.userData.noShadow = true;
  const out: [string, THREE.Mesh][] = [
    ['cut out', piece(skeleton, 40, new THREE.MeshStandardMaterial({ alphaTest: 0.5 }))],
    ['blended', piece(skeleton, 40, new THREE.MeshStandardMaterial({ transparent: true }))],
    ['seen from both sides', piece(skeleton, 40, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }))],
    ['with a shadow side of its own', piece(skeleton, 40, new THREE.MeshStandardMaterial({ shadowSide: THREE.FrontSide }))],
    ['that casts nothing', piece(skeleton, 40, water)],
    ['on another skeleton', piece(other, 40, plain())],
    ['with nothing to draw', piece(skeleton, 40, plain())],
    ['the look hides', piece(skeleton, 40, plain())],
    ['stiff', new THREE.Mesh(new THREE.BoxGeometry(), plain())],
  ];
  out[6][1].geometry.setIndex([]);
  out[7][1].visible = false;
  root.add(...inside, ...out.map(([, m]) => m));
  const shade = pourShade(root)!;
  const corners = inside.reduce((n, m) => n + m.geometry.index!.count, 0);
  ok(shade.geometry.index!.count === corners && inside.every((m) => standsAside(m)), 'the three plain pieces of a body are in its shape');
  ok(out.every(([, m]) => !standsAside(m)), `left out of it, casting for themselves: a piece ${out.map(([why]) => why).join('; ')}`);
  ok(shade.layers.mask === 1 << FX_LAYERS.shadowOnly && shade.material === SHADE_MATERIAL && !shade.geometry.attributes.uv && !shade.geometry.attributes.normal, 'the shape stands on the layer no view draws, in one material for everybody, with places and joints and nothing else');
  markActor(root);
  ok(shade.layers.mask === 1 << FX_LAYERS.shadowOnly && inside[0].layers.isEnabled(ACTOR_LAYER), 'marking the body an actor leaves it there');

  const one = skeletonOf(5);
  one.root.add(piece(one.skeleton, 30, plain()), piece(one.skeleton, 30, new THREE.MeshStandardMaterial({ alphaTest: 0.5 })));
  ok(pourShade(one.root) === null && one.root.children.length === 3, 'a body with one plain piece has none: that piece casts, as it did');

  // ---- One of the two casts, whatever is asked. ----
  const things = [...inside, ...out.map(([, m]) => m)];
  let exact = 0;
  for (const on of [true, false]) {
    SHADE_TUNE.on = on;
    for (const cast of [true, false]) {
      castBody(things, shade, cast);
      for (const m of inside) {
        assert.equal(m.castShadow, cast && !on);
        assert.equal(shade.castShadow, cast && on);
        // A lamp's shadow asks nothing of the sun's distance rule: one of the two and never both, whether or not the sun's maps have them.
        assert.notEqual(lampCasts(m as unknown as Thing), lampCasts(shade as unknown as Thing));
        assert.equal(lampCasts(shade as unknown as Thing), on);
        assert.equal(mayCast(shade as unknown as Thing), on);
        exact++;
      }
      for (const [why, m] of out) if (why !== 'that casts nothing') assert.equal(m.castShadow, cast);
    }
  }
  SHADE_TUNE.on = true;
  ok(exact === 12, 'with the shape and without, told to cast and told not to: a piece and the shape are never both in a map and never neither, for the sun and for a lamp; the rest cast as they are told');

  // ---- A clone has its own bones and shares the shape. ----
  castBody(things, shade, true);
  const twin = cloneShared(root);
  let its: THREE.SkinnedMesh | null = null;
  const parts: THREE.SkinnedMesh[] = [];
  twin.traverse((o) => {
    if (isShade(o)) its = o as THREE.SkinnedMesh;
    else if (standsAside(o)) parts.push(o as THREE.SkinnedMesh);
  });
  const own = its as unknown as THREE.SkinnedMesh;
  ok(own !== null && own.geometry === shade.geometry && own.skeleton !== shade.skeleton && parts.length === 3 && parts.every((m) => m.skeleton === own.skeleton) && own.layers.mask === shade.layers.mask, "a clone's shape is the look's own geometry over the clone's own skeleton, and its pieces know they are in it");
  const was = drawnOf(shade);
  pose(twin);
  const want = parts.flatMap((m) => drawnOf(m));
  const got = drawnOf(own);
  ok(got.length === want.length && got.every((x, i) => Math.abs(x - want[i]) < 2e-5) && drawnOf(shade).every((x, i) => x === was[i]), 'the clone posed: its shape goes with its pieces, and the look stays as it stood');

  // ---- A hologram's copy. ----
  dropShade(twin);
  let left = 0;
  twin.traverse((o) => {
    if (isShade(o) || standsAside(o) || o.userData.shade !== undefined) left++;
  });
  ok(left === 0 && isShade(shade) && shade.parent === root, 'taken out of a copy, no piece of it says it is in one, and the look keeps its own');
}

// ---- The sun's own maps see it, and no view does. ----
{
  const { root, skeleton } = skeletonOf(8);
  root.add(piece(skeleton, 30, new THREE.MeshStandardMaterial()), piece(skeleton, 30, new THREE.MeshStandardMaterial()));
  const shade = pourShade(root)!;
  markActor(root);
  const scene = new THREE.Scene();
  const eye = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
  const renderer = { coordinateSystem: THREE.WebGPUCoordinateSystem, reversedDepthBuffer: true, shadowMap: { enabled: true } };
  const sun = makeSun(renderer, scene, eye, { maxFar: 320, mapSize: 2048, lightMargin: 150, splits: (n: number, near_: number, far: number, out: number[]) => splitBreaks(n, near_, far, SHADOW_SPLIT_TUNE, out) });
  const cascades = (sun.node as unknown as { lights: { shadow: { camera: THREE.Camera } }[] }).lights.map((l) => l.shadow.camera);
  // What the portal renderer's passes see: the world or a building's rooms, and the actors in both.
  const view = (layer: number) => {
    const l = new THREE.Layers();
    l.set(layer);
    l.enable(ACTOR_LAYER);
    return l;
  };
  const world = view(0);
  const hidden = new THREE.Mesh();
  hidden.layers.mask = SHADOW_ONLY_MASK;
  ok(cascades.length === 3 && cascades.every((c) => shade.layers.test(c.layers) && hidden.layers.test(c.layers)) && !shade.layers.test(world) && !shade.layers.test(view(INTERIOR_LAYER)), "each of the sun's three maps sees a body's shape, and the head first person hides; the world's pass and the rooms' see neither");
  ok(cascades.every((c) => c.layers.mask === (world.mask | shade.layers.mask) && c.layers.mask === SUN_SEES), "besides those they see what the world's pass sees and nothing more: no building's rooms, no batch of casters whose sources cast");
  const three = readFileSync(new URL('../../../node_modules/three/src/nodes/lighting/ShadowNode.js', import.meta.url), 'utf8');
  ok(cascades.every((c) => (c.layers.mask & 0xfffffffe) !== 0) && three.includes('if ( ( shadow.camera.layers.mask & 0xFFFFFFFE ) === 0 ) {') && three.includes('shadow.camera.layers.mask = camera.layers.mask;'), "three puts the view's layers in their place only where a shadow's camera has none of its own, and these have");
}

// ---- The wiring. ----
{
  const text = (f: string) => readFileSync(new URL(`../../../src/${f}`, import.meta.url), 'utf8').replace(/\r/g, '');
  const assets = text('world/mobiles/assets.ts');
  const measure = assets.slice(assets.indexOf('private static measure('), assets.indexOf('private async loadLook('));
  ok(measure.indexOf('pourShade(scene);') > 0 && measure.indexOf('pourShade(scene);') < measure.indexOf('scene.traverse(') && measure.includes('if (mat === SHADE_MATERIAL) continue;'), "a look's shape is poured before its meshes are counted, so its geometry is counted and let go with the look, and never its material");
  ok(/cloneShared\(base\.scene\) as THREE\.Group;\n\s+dropShade\(scene\);\n\s+const materials = makeHologram\(scene\);/.test(assets), "a hologram's copy has it taken out before it is made one");
  const manager = text('world/mobiles/manager.ts');
  ok(manager.includes('castBody(m.meshes, m.shade, cast);') && !/castShadow = /.test(manager), "the manager tells a body's shadow in that one place");
  ok(text('world/world.ts').includes('mesh.castShadow = !standsAside(mesh);'), 'a body made ready casts by its shape, so the programs of its pieces\' shadows, which nothing draws, are not built');
  const mobile = text('world/mobiles/mobile.ts');
  ok(mobile.includes('if (isShade(m)) this.shade = m;\n        else this.meshes.push(m);'), 'a body keeps its shape apart from its pieces: it is no small part and no empty one');
}

console.log(`shade: ${checks} checks passed`);
