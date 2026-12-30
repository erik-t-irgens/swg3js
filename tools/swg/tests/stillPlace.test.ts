// What a world stands once and never moves (`src/world/stillPlace.ts`): three's matrix walk works nothing out for it, and every
// matrix it is drawn at is the one worked out in full.
//
// First the mark itself and the root the walk stops at, over three's own walk. Then the game's own streamer in node
// (`streamHarness.ts`) over a layout with a rock, a hall with rooms, chairs in and out of doors, a model with detail levels,
// a permanent row folded into its tier and a landmark's piece: every mesh it stands is marked, and after the walk its world
// matrix is the one its place, its turn and its parents give. The same after everything a hand does to a placed thing: put
// down, hidden and shown where it stands, picked up as the editor's live copies, moved, taken away, put back, a house with
// what stands in it; and with a tier's meshes hung in the game's own render bundles and taken out again. Last, read as text:
// nothing that can reach one of these meshes writes a place, a turn or a size on an object of the scene but the listed
// sites, since a mesh so marked and moved would be drawn where it was.
//
// Run: node tools/swg/tests/stillPlace.test.ts
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
// The harness first: it stands a stub in for the particle player before anything loads the streamer.
const { makeStreamer, loadedOf, boxGeo, HALL, THREE } = await import('./streamHarness.ts');
const { StillRoot, standStill } = await import('../../../src/world/stillPlace.ts');
const { BUNDLE_TUNE, TierBundles } = await import('../../../src/core/gpu/bundles.ts');
const { STENCIL_PATCH } = await import('../../../src/core/gpu/patchStencilBundles.ts');
type Object3D = InstanceType<typeof THREE.Object3D>;
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

/** An object's world matrix worked out in full, by its place, its turn and its size, under its parents' worked out so. */
function inFull(o: Object3D, at: InstanceType<typeof THREE.Matrix4> | null): InstanceType<typeof THREE.Matrix4> {
  const own = new THREE.Matrix4().compose(o.position, o.quaternion, o.scale);
  if (at) own.premultiply(at);
  return o.parent ? own.premultiply(inFull(o.parent, null)) : own;
}
const equal = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => {
  for (let i = 0; i < 16; i++) if (a[i] !== b[i]) return false;
  return true;
};

// ---- 1. The mark, and the root the walk stops at. ----
{
  const scene = new THREE.Scene();
  const still = new THREE.Mesh();
  standStill(still);
  const plain = new THREE.Mesh();
  scene.add(still, plain);
  let composed = 0;
  still.updateMatrix = () => void composed++;
  for (let f = 0; f < 3; f++) scene.updateMatrixWorld();
  ok(composed === 0 && equal(still.matrixWorld.elements, new THREE.Matrix4().elements), "a thing that stands still is never worked out again by three's walk, and stands where it was made");
  still.position.x = 5;
  plain.position.x = 5;
  scene.updateMatrixWorld();
  ok(plain.matrixWorld.elements[12] === 5 && !equal(still.matrixWorld.elements, inFull(still, null).elements), 'and moved all the same it would be drawn where it was: what the comparison below would show of one marked by mistake');
  const root = new StillRoot();
  const under = new THREE.Mesh();
  standStill(under);
  root.add(under);
  scene.add(root);
  let walked = 0;
  under.updateMatrixWorld = () => void walked++;
  scene.updateMatrixWorld();
  scene.updateMatrixWorld(true);
  ok(walked === 0 && equal(root.matrixWorld.elements, new THREE.Matrix4().elements), 'under a root of still things the walk asks nobody');
}

// ---- 2. A world of them. ----
const HALL_T = 'object/building/test/shared_whall.iff';
/** The hall again as the world's own, its loaded model with the doorway its rooms are drawn through. */
const WHALL = { ...HALL, id: 'whall', file: 'whall.glb' };
function hallModel() {
  const m = loadedOf(WHALL, [{ geometry: boxGeo(20, 8, 20, 0), cell: 0 }, { geometry: boxGeo(18, 0.3, 18, 0), cell: 1 }, { geometry: boxGeo(1, 2, 1, 0), cell: 1 }], [new THREE.Box3(new THREE.Vector3(-9, 0, -9), new THREE.Vector3(9, 7.5, 9))]);
  (m as Any).portals = WHALL.portals.map((p) => ({ verts: p.v.map((v) => new THREE.Vector3(v[0], v[1], v[2])), indices: p.i, normal: new THREE.Vector3(0, 0, 1), d: 10, links: [{ from: 0, to: 1 }, { from: 1, to: 0 }], passable: true }));
  return m;
}
/** A tower with two detail levels, drawn as a level group. */
const TOWER = { id: 'tower', file: 'tower.glb', bounds: { min: [-14, 0, -14], max: [14, 20, 14] }, triangles: 24 };
function towerModel() {
  const m = loadedOf(TOWER, [{ geometry: boxGeo(28, 20, 28, 0), cell: -1 }]);
  const low = { geometry: boxGeo(28, 20, 28, 0), material: m.primitives[0].material, cell: -1 };
  (m as Any).levels = [{ level: 0, near: 0, far: 60, primitives: m.primitives }, { level: 1, near: 60, far: 4000, primitives: [low] }];
  return m;
}
/** A turn of 40 degrees about the world's up, as a layout writes one (w first). */
const TURN = [Math.cos(0.35), 0, Math.sin(0.35), 0];
const objects = [
  { template: 'object/rock', model: 'rock', x: -100, y: 0, z: 100, q: [1, 0, 0, 0], radius: 40 },
  { template: HALL_T, model: 'whall', x: -50, y: 2, z: 50, q: TURN, radius: 40 },
  { template: 'object/chair/in', model: 'crate', x: -52, y: 2.3, z: 48, q: TURN, radius: 5, contained: true },
  { template: 'object/chair/out', model: 'crate', x: -20, y: 0, z: 20, q: [1, 0, 0, 0], radius: 5 },
  { template: 'object/tower', model: 'tower', x: -140, y: 1, z: 40, q: TURN, radius: 40 },
];
const h = await makeStreamer(objects as never, { defs: [WHALL, TOWER], models: { whall: hallModel(), tower: towerModel() } });
const AT = { x: 50, z: 50 };
await h.stream.place({ model: 'crate', template: 'place/folded', x: 60, y: 0, z: 90, q: new THREE.Quaternion(), radius: 5, fold: true });
await h.settle(AT, 40);

/** Every mesh the streamer stands now, with what it is; a room's with the matrix its building stands at. */
function standing(): { o: Object3D; what: string; at: InstanceType<typeof THREE.Matrix4> | null }[] {
  const out: { o: Object3D; what: string; at: InstanceType<typeof THREE.Matrix4> | null }[] = [];
  for (const region of h.s.regions.values()) {
    for (const t of region.tiers) {
      if (!t || t === 'loading') continue;
      for (const m of t.meshes) out.push({ o: m, what: h.s.levelOfMesh.has(m) ? 'level' : h.s.furnitureOfMesh.has(m) ? 'furniture' : 'tier', at: null });
    }
  }
  for (const b of h.stream.buildings) for (const m of b.interior) out.push({ o: m, what: 'room', at: b.matrix });
  return out;
}
/** Whether, after the scene's walk, every one is marked and drawn where its place says; and how many of each there are. */
function allStill(): { right: boolean; n: Record<string, number> } {
  h.scene.updateMatrixWorld();
  const n: Record<string, number> = {};
  let right = true;
  for (const { o, what, at } of standing()) {
    n[what] = (n[what] ?? 0) + 1;
    if (o.matrixAutoUpdate || o.matrixWorldAutoUpdate || !equal(o.matrixWorld.elements, inFull(o, at).elements)) right = false;
    if (o.children.length) right = false;
  }
  return { right, n };
}
{
  const a = allStill();
  ok(a.right && a.n.tier >= 3 && a.n.room === 2 && a.n.furniture === 1 && a.n.level >= 2, `every mesh of a town stands still where its matrices say, with nothing hung under one (${JSON.stringify(a.n)})`);
  // The scene's own children that are not the streamer's: none here, so nothing it stands was missed.
  const known = new Set(standing().map((x) => x.o));
  ok(h.scene.children.every((c) => known.has(c)), 'and there is no mesh of its the count leaves out');
  const folded = h.s.placedByKey.get('place/folded');
  ok(!!h.s.foldOf.get(folded) && !h.s.runtime.get(folded) && h.meshesAt(60, 90) === 1, 'the permanent row among them is folded into its tier');
  const owner = {};
  const far = h.stream.landmarkMesh(owner, towerModel().primitives[0] as never, 3, undefined)!;
  h.scene.updateMatrixWorld();
  ok(!far.matrixAutoUpdate && !far.matrixWorldAutoUpdate && equal(far.matrixWorld.elements, inFull(far, null).elements), "a landmark's far piece stands still as well");
  h.stream.landmarkDrop(owner, [far]);
}

// ---- 3. Moved by hand: what the world editor does to a placed thing, through the streamer's own calls. ----
{
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.8);
  await h.stream.place({ model: 'crate', template: 'mine', x: 30, y: 0, z: 30, q, radius: 5 });
  await h.settle(AT, 6);
  ok(allStill().right && h.meshesAt(30, 30) === 1, 'a thing put down in play stands still where it was put');
  // In the hand: the editor's own copies follow it, and its own mesh is hidden where it was.
  const copies = h.stream.editorCopies('mine');
  h.stream.setEditorHidden('mine', true);
  const to = new THREE.Matrix4().makeTranslation(34, 1, 31);
  for (const c of copies) {
    c.setMatrixAt(0, to);
    c.instanceMatrix.needsUpdate = true;
  }
  h.scene.updateMatrixWorld();
  const m = new THREE.Matrix4();
  copies[0].getMatrixAt(0, m);
  ok(copies.length === 1 && m.premultiply(copies[0].matrixWorld).elements[12] === 34, 'dragged, its live copy is drawn where the hand has it');
  h.stream.dropEditorCopies(copies);
  h.stream.setEditorHidden('mine', false);
  // Let go: the row is taken down and stood again at its new place.
  const move = async (key: string, x: number, z: number): Promise<void> => {
    h.stream.unplace(key);
    await h.stream.place({ model: 'crate', template: key, x, y: 0, z, q, radius: 5, scale: new THREE.Vector3(1.5, 1.5, 1.5) });
    await h.settle(AT, 6);
  };
  await move('mine', 34, 31);
  ok(allStill().right && h.meshesAt(30, 30) === 0 && h.meshesAt(34, 31) === 1, 'let go, it stands at its new place, and nothing at the old one');
  await move('mine', 30, 30);
  ok(allStill().right && h.meshesAt(30, 30) === 1 && h.meshesAt(34, 31) === 0, 'undone, it stands where it was');
  h.stream.unplace('mine');
  await h.settle(AT, 4);
  ok(allStill().right && h.meshesAt(30, 30) === 0, 'and taken away, it is gone');
  // Many at once, as the scatter brush puts them down and an undo takes them up.
  const keys = Array.from({ length: 12 }, (_, i) => `scatter/${i}`);
  await Promise.all(keys.map((k, i) => h.stream.place({ model: 'crate', template: k, x: 10 + i * 2, y: 0, z: 70, q, radius: 5, fold: true })));
  await h.settle(AT, 8);
  const down = keys.every((_, i) => h.meshesAt(10 + i * 2, 70) === 1);
  ok(allStill().right && down, 'twelve scattered at once each stand at their own place');
  h.stream.unplaceMany(keys);
  await h.settle(AT, 4);
  ok(allStill().right && keys.every((_, i) => h.meshesAt(10 + i * 2, 70) === 0), 'and are all taken up again');

  // A row folded into its tier, hidden in place, shown again, moved and put back.
  const row = h.s.placedByKey.get('place/folded');
  h.stream.hideInPlace(row, false);
  ok(allStill().right && h.meshesAt(60, 90) === 0, 'a folded row hidden where it stands is drawn nowhere');
  h.stream.showInPlace(row);
  ok(allStill().right && h.meshesAt(60, 90) === 1, 'and shown again it stands where it did');
  h.stream.unplace('place/folded');
  await h.stream.place({ model: 'crate', template: 'place/folded', x: 64, y: 0, z: 92, q, radius: 5, fold: true });
  await h.settle(AT, 6);
  ok(allStill().right && h.meshesAt(60, 90) === 0 && h.meshesAt(64, 92) === 1, 'moved, it stands at its new place');
  // The world folded again (the editor's Fold now): the same row, now one of its tier's own copies at the new place.
  h.stream.refile('model', true);
  await h.settle(AT, 40);
  const again = h.s.placedByKey.get('place/folded');
  ok(allStill().right && !!h.s.foldOf.get(again) && h.meshesAt(64, 92) === 1 && h.meshesAt(60, 90) === 0, 'and folded again it is still there');

  // One of the world's own objects taken away live and put back.
  const rock = h.stream.objects.find((o: { model: string }) => o.model === 'rock')!;
  h.stream.hideObject(rock);
  await h.settle(AT, 3);
  const gone = h.meshesAt(rock.x, rock.z) === 0;
  h.stream.showObject(rock);
  await h.settle(AT, 3);
  ok(gone && allStill().right && h.meshesAt(rock.x, rock.z) >= 1, "one of the world's own objects is taken away and stood again at its place");

  // A house put down, moved with its rooms, and taken up.
  const houseAt = (x: number, z: number): boolean => {
    const b = h.stream.buildingOf('house') as Any;
    if (!b || Math.abs(b.matrix.elements[12] - x) > 1e-9 || Math.abs(b.matrix.elements[14] - z) > 1e-9 || b.interior.length !== 2) return false;
    h.scene.updateMatrixWorld();
    return b.interior.every((r: Any) => Math.abs(r.matrixWorld.elements[12] - x) < 1e-9 && Math.abs(r.matrixWorld.elements[14] - z) < 1e-9);
  };
  const house = (x: number, z: number) => h.stream.place({ model: 'whall', template: 'house', x, y: 0, z, q, radius: 40 });
  await house(80, 20);
  await h.settle(AT, 8);
  ok(allStill().right && houseAt(80, 20), 'a house put down stands with its rooms');
  h.stream.unplace('house');
  await house(84, 24);
  await h.settle(AT, 8);
  ok(allStill().right && houseAt(84, 24), 'moved, its rooms stand where it does');
  h.stream.unplace('house');
  await h.settle(AT, 4);
  ok(allStill().right && h.stream.buildingOf('house') === null, 'and taken up they are gone with it');
}

// ---- 4. Under the render bundles, and out of them again. ----
{
  BUNDLE_TUNE.on = STENCIL_PATCH.on = STENCIL_PATCH.applied = true;
  const bundles = new TierBundles();
  bundles.attach(h.scene, []);
  const tiers: Any[] = [];
  for (const region of h.s.regions.values()) for (const t of region.tiers) if (t && t !== 'loading' && t.meshes.length) tiers.push(t);
  for (const t of tiers) {
    bundles.mark(t, t.meshes, t.bulk, (x) => h.s.furnitureOfMesh.has(x));
    bundles.take(t, h.scene);
  }
  const hung = standing().filter((x) => x.o.parent !== h.scene).map((x) => x.o);
  ok(bundles.root instanceof StillRoot && hung.length >= 3 && allStill().right, `hung in the tiers' bundles (${hung.length} meshes) every one still stands where it did`);
  let asked = 0;
  const walks = hung.map((o) => o.updateMatrixWorld);
  for (const o of hung) o.updateMatrixWorld = () => void asked++;
  h.scene.updateMatrixWorld();
  hung.forEach((o, i) => (o.updateMatrixWorld = walks[i]));
  ok(asked === 0, 'and the walk stops at the bundles, asking none of them');
  for (const t of tiers) bundles.drop(t);
  ok(allStill().right && hung.every((o) => o.parent === h.scene), 'out of the bundles again they are back in the scene, where they were');
}

// ---- 5. Who could reach one, read as text. ----
{
  const src = (rel: string): string => readFileSync(new URL(`../../../src/${rel}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const isComment = (line: string): boolean => /^\s*(\/\/|\*|\/\*)/.test(line);
  /**
   * A write of an object's place, turn or size, of either matrix of it, or of the marks themselves. A place, a turn or a
   * size set whole (`o.scale = s`) is never one: three makes them fields nothing can set, so it is some record's own number.
   */
  const WRITE = /([A-Za-z_$][\w$]*(?:(?:\.|\?\.|!\.)[A-Za-z_$][\w$]*|\[[^\]]*\])*)\.(?:(?:position|quaternion|rotation|scale|matrix|matrixWorld)(?:\.(?:set|copy|add|sub|setScalar|setFrom\w+|makeRotationFromQuaternion|compose|identity|multiply\w*|premultiply|slerp|lerp|fromArray|set[XYZ]|applyMatrix4|applyQuaternion|addScaledVector|elements\[[^\]]*\]\s*[+\-*/]?=)|\.[xyzw]\s*[+\-*/]?=(?!=))|matrix(?:World)?\s*=(?!=)|applyMatrix4\(|lookAt\(|rotate(?:X|Y|Z|OnAxis)\(|translate(?:X|Y|Z)\(|matrixAutoUpdate = |matrixWorldAutoUpdate = )/;
  const writes = (rel: string): string[] => {
    const out: string[] = [];
    for (const line of src(rel).split('\n')) {
      if (isComment(line)) continue;
      const m = WRITE.exec(line);
      if (m) out.push(m[1]);
    }
    return [...new Set(out)].sort();
  };
  ok(WRITE.test('      hit.object.position.set(1, 2, 3);') && WRITE.test('mesh.rotation.y += 0.1;') && WRITE.test('b.interior[i].matrix.copy(m)') && WRITE.test('o.matrixWorld = m;') && !WRITE.test('const y = mesh.position.y;') && !WRITE.test('if (o.scale === s)'), 'the search finds a write of a place, a turn, a size or a matrix, and no reading of one');
  // The files that hold these meshes or are handed them, and everything written in each that reads like a place: `mesh` in
  // the streamer is a room's, written once as it is made; the ghost's is its own group; a doorway's marks, the shadows'
  // probe and a shadow batch are meshes those files make for themselves; `v` is a corner of a box, `tmpV` a lamp's place on its
  // way into the record, `tmpS` a sphere,
  // and the scene and the root the doorways' marks are drawn by are only told when to walk.
  const HOLD: Record<string, string[]> = {
    'world/layoutStream.ts': ['mesh', 'tmpV', 'v'],
    'world/levelGroup.ts': [],
    'world/landmarks.ts': [],
    'world/shadowBatches.ts': ['mesh', 'tmpS'],
    'world/letGo.ts': [],
    'world/portalVis.ts': [],
    'world/portalRender.ts': ['mesh', 'scene', 'this.doorwayRoot', 'this.shadowProbe'],
    'core/gpu/bundles.ts': [],
    'core/gpu/stillMark.ts': [],
    'world/placeGhost.ts': ['this.group'],
    'world/stillPlace.ts': ['o'],
  };
  const found = Object.fromEntries(Object.keys(HOLD).map((f) => [f, writes(f)]));
  ok(JSON.stringify(found) === JSON.stringify(HOLD), `in the files that hold them nothing writes a place but the listed sites (found ${JSON.stringify(found)})`);
  const stream = src('world/layoutStream.ts');
  const room = stream.slice(stream.indexOf('  private buildInterior('), stream.indexOf('  private releaseInterior('));
  ok((stream.match(/mesh\.matrix(?:World)?\.copy\(/g) ?? []).length === 2 && room.includes('mesh.matrix.copy(b.matrix);') && room.includes('mesh.matrixWorld.copy(b.matrix);') && room.indexOf('standStill(mesh);') > 0, "the streamer's own is a room's, stood at its building's matrix as it is made");
  // Every mesh the streamer makes for good is marked where it is made; the two it hands to somebody who moves them are not.
  const made = stream.split('\n').map((l, i, all) => (/new THREE\.(?:Instanced)?Mesh\(/.test(l) ? all.slice(i, i + 4).join('\n') : '')).filter(Boolean);
  const free = made.filter((l) => !l.includes('standStill(mesh);'));
  ok(made.length === 7 && free.length === 2 && free.some((l) => l.includes('const c = new THREE.InstancedMesh(m.geometry, m.material, 1);')) && free.some((l) => l.includes('prim.geometry, worn, 1')), `each of the ${made.length - free.length} kinds it stands is marked as it is made; the editor's live copies and its ghost, which are in the hand, are not`);
  // The world editor writes places of its own camera and its own numbers, never of an object the streamer stands.
  const dir = new URL('../../../src/editor/', import.meta.url);
  const editor = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => [f, writes(`editor/${f}`)]).filter(([, w]) => (w as string[]).length));
  // (`v` is the camera's look carried into a room's frame.)
  ok(JSON.stringify(editor) === JSON.stringify({ 'editorEntry.ts': ['cam'], 'editorLights.ts': ['v'] }), `the world editor writes no object's place but the camera's (found ${JSON.stringify(editor)})`);
  // Whoever walks the whole scene only reads. (`gltf.scene` is a file's own, taken apart as it loads.)
  /** The text of a call from its name to its closing bracket. */
  const call = (text: string, at: number): string => {
    let depth = 0;
    for (let i = text.indexOf('(', at); i < text.length; i++) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')' && --depth === 0) return text.slice(at, i + 1);
    }
    return text.slice(at);
  };
  let walks = 0;
  const bad: string[] = [];
  const everywhere = (d: URL): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? everywhere(new URL(`${e.name}/`, d)) : /\.(ts|js)$/.test(e.name) ? [new URL(e.name, d).href] : []));
  const root = new URL('../../../src/', import.meta.url);
  for (const f of everywhere(root)) {
    const text = readFileSync(new URL(f), 'utf8');
    for (const m of text.matchAll(/(?<!\bgltf\.)\bscene\??\.traverse(?:Visible)?\(/g)) {
      walks++;
      for (const line of call(text, m.index).split('\n')) if (!isComment(line) && WRITE.test(line)) bad.push(`${f.slice(root.href.length)}: ${line.trim()}`);
    }
  }
  ok(walks > 10 && bad.length === 0, `none of the ${walks} walks of a scene writes a place on what it passes (${bad.join('; ') || 'none does'})`);
  // The scene itself lies at the origin, which is what makes an identity a place in the world.
  const moved = ['main.ts', 'world/world.ts', 'world/layoutStream.ts'].flatMap((f) => writes(f).filter((w) => /(?:^|\.)scene$/.test(w)).map((w) => `${f} ${w}`));
  const loaded = src('main.ts').split('\n').filter((l) => WRITE.exec(l)?.[1].endsWith('scene') && !isComment(l));
  ok(moved.every((w) => w === 'main.ts gltf.scene') && loaded.every((l) => l.includes('gltf.scene')), `the world's scene is never moved (${moved.join(', ') || 'no write'})`);
}

console.log(`\n${checks} checks passed`);
