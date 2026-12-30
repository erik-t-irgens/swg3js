// A lamp's shadow map is kept until something in its light moves (`src/world/lamps/shadowTurns.ts`, `lampThings.ts`, `keptShadows.ts`): which
// lamps a frame draws, what counts as something moving, and the real portal renderer drawing a building's rooms on a renderer that stands in
// for three as it is on WebGPU, where a map is drawn inside the pass that lights with it and only where it is asked for.
//
// Run: node tools/swg/tests/lampShadows.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GPU } from '../../../src/core/gpuSwitch.ts';
import { ACTOR_LAYER, INTERIOR_LAYER, PortalRenderer } from '../../../src/world/portalRender.ts';
import { LampThings } from '../../../src/world/lamps/lampThings.ts';
import { ShadowTurns } from '../../../src/world/lamps/shadowTurns.ts';
import { LAMP_TUNE } from '../../../src/world/lamps/lampTune.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const rolls = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

// ---- Whose turn it is. ----
{
  const N = 12;
  /** A run of frames: each lamp's things move by chance, it goes in and out of the picture and is itself changed now and then. Answers what was drawn and how far behind a map in the picture ever stood. */
  const run = (late: number, busy: number) => {
    const t = new ShadowTurns(N);
    const roll = rolls(late + 5);
    const sums = new Int32Array(N * 2);
    const map = new Float64Array(N).fill(-1);
    const since = new Int32Array(N);
    const seen = new Array(N).fill(false);
    let drawn = 0;
    let most = 0;
    let worst = 0;
    let atOnce = true;
    let needless = 0;
    // What a fair share of the frames' asking comes to, with every lamp that may not wait beside it.
    let share = 0;
    const own = new Int32Array(N);
    for (let f = 0; f < 4000; f++) {
      let may = 0;
      const itself: boolean[] = [];
      const came: boolean[] = [];
      for (let i = 0; i < N; i++) {
        if (roll() < busy) sums[i * 2 + (f & 1)]++;
        itself[i] = roll() < 0.01;
        if (itself[i]) own[i]++;
        const view = roll() < 0.02 ? !seen[i] : seen[i];
        came[i] = view && !seen[i];
        seen[i] = view;
        if (view) t.ask(i, sums, itself[i]);
        else {
          t.unseen(i);
          if (itself[i]) t.forget(i);
        }
        if (view && (itself[i] || came[i])) share++;
        else if (view) may++;
      }
      share += Math.ceil(may / (late + 1));
      t.settle(N, late);
      let now = 0;
      for (let i = 0; i < N; i++) {
        const want = (sums[i * 2] * 4096 + sums[i * 2 + 1]) * 512 + own[i];
        if (t.draw[i]) {
          if (!seen[i]) atOnce = false;
          if (map[i] === want) needless++;
          map[i] = want;
          t.drawn(i);
          now++;
        }
        const stale = seen[i] && map[i] !== want;
        since[i] = stale ? since[i] + 1 : 0;
        if (stale && (itself[i] || came[i])) atOnce = false;
        worst = Math.max(worst, since[i]);
      }
      drawn += now;
      most = Math.max(most, now);
    }
    return { drawn, most, worst, atOnce, needless, share };
  };
  const never = run(0, 0.3);
  ok(never.worst === 0 && never.atOnce && never.needless === 0, `never late: every map in the picture shows this frame's things, and none is drawn that would come out the same (${never.drawn} drawn of ${4000 * N})`);
  const still = run(0, 0);
  ok(still.drawn < 700 && still.worst === 0, `with nothing moving only a lamp that is itself changed is drawn (${still.drawn})`);
  for (const late of [1, 2, 5]) {
    const r = run(late, 1);
    ok(r.worst <= late && r.atOnce && r.drawn <= r.share * 1.1, `up to ${late} late: none stands further behind, a lamp changed or come into the picture never waits, and ${r.drawn} are drawn where every frame's would be ${run(0, 1).drawn}`);
  }
  const alone = new ShadowTurns(2);
  const s = new Int32Array(4);
  let waits = 0;
  for (let f = 0; f < 50; f++) {
    s[0]++;
    alone.ask(0, s, false);
    alone.unseen(1);
    alone.settle(2, 6);
    if (alone.draw[0] !== 1) waits++;
    else alone.drawn(0);
  }
  ok(waits === 0, 'a lamp that alone asks never waits, whatever is allowed');
  s[0]++;
  alone.ask(0, s, false);
  alone.settle(1, 0);
  assert.equal(alone.draw[0], 1);
  alone.ask(0, s, false);
  alone.settle(1, 0);
  ok(alone.draw[0] === 1, 'a map asked for and not drawn is asked for again');
  alone.drawn(0);
  alone.forget(0);
  alone.ask(0, s, false);
  alone.settle(1, 0);
  ok(alone.draw[0] === 1, 'and one that something else drew into is drawn anew');
}

// ---- What stands in a lamp's light. ----
const MASK = (1 << INTERIOR_LAYER) | (1 << ACTOR_LAYER);
const box = new THREE.BoxGeometry(1, 1, 1);
const plain = new THREE.MeshStandardMaterial();
const mesh = (x: number, y: number, z: number, layer = INTERIOR_LAYER): THREE.Mesh => {
  const m = new THREE.Mesh(box, plain);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.layers.set(layer);
  return m;
};
/** A body of two parts over one skeleton of eight bones, as the game's rigs are. */
const body = (x: number, z: number) => {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  const bones: THREE.Bone[] = [];
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Bone();
    b.position.y = 0.22;
    (bones[i - 1] ?? root).add(b);
    bones.push(b);
  }
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const parts = [0, 1].map(() => {
    const m = new THREE.SkinnedMesh(box, plain);
    m.castShadow = true;
    m.layers.set(ACTOR_LAYER);
    m.frustumCulled = false;
    root.add(m);
    m.bind(skeleton, new THREE.Matrix4());
    return m;
  });
  return { root, bones, parts };
};
{
  const scene = new THREE.Scene();
  const lamp = new THREE.PointLight(0xffffff, 1, 8);
  lamp.position.set(0, 3, 0);
  const spot = new THREE.SpotLight(0xffffff, 1, 8, Math.PI / 6);
  spot.position.set(0, 3, 0);
  spot.target.position.set(0, 0, 0);
  scene.add(lamp, spot, spot.target);
  const wall = mesh(4, 1, 0);
  const door = mesh(0, 1, 5);
  const far = mesh(30, 1, 0);
  const street = mesh(3, 1, 3, 0);
  const crate = mesh(0, 0.5, 0.5, ACTOR_LAYER);
  const copies = new THREE.InstancedMesh(box, plain, 4);
  copies.castShadow = true;
  copies.layers.set(INTERIOR_LAYER);
  for (let i = 0; i < 4; i++) copies.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-6, 0, i));
  const man = body(3, 3);
  const away = body(40, 0);
  scene.add(wall, door, far, street, crate, copies, man.root, away.root);
  const things = new LampThings(4);
  const look = (): string => {
    scene.updateMatrixWorld();
    things.take(MASK, [lamp, spot], 2);
    things.look(scene);
    return `${things.sums[0]},${things.sums[1]}|${things.sums[2]},${things.sums[3]}`;
  };
  /** What a change does to the two lamps' numbers: which of them move. */
  let before = look();
  const moves = (change: () => void): string => {
    change();
    const after = look();
    const [a, b] = before.split('|');
    const [c, d] = after.split('|');
    before = after;
    return `${a !== c ? 'all round' : ''}${b !== d ? ' spot' : ''}`.trim();
  };
  ok(moves(() => {}) === '', 'with nothing moved a look says what the last one said');
  ok(moves(() => (crate.position.y += 1e-6)) === 'all round spot', 'the least move of a thing under both lamps moves both');
  ok(moves(() => door.rotateY(0.01)) === 'all round', 'a door moves the lamp whose light it stands in, and not the spot whose cone it is out of');
  ok(moves(() => (man.bones[5].rotation.x = 0.001)) === 'all round', 'a person breathing does');
  ok(moves(() => (away.bones[5].rotation.x = 0.4)) === '' && moves(() => (far.position.y += 1)) === '', 'a person and a thing beyond its reach do not');
  ok(moves(() => (street.position.y += 1)) === '', "nor does what the rooms' pass cannot see");
  ok(moves(() => (wall.visible = false)) === 'all round' && moves(() => (wall.visible = true)) === 'all round', 'a room shown or hidden does');
  ok(moves(() => scene.remove(crate)) === 'all round spot', 'a thing taken away does');
  ok(moves(() => scene.add(crate)) === 'all round spot' && moves(() => { scene.children.reverse(); }) === '', 'and put back; the order they stand in says nothing');
  ok(moves(() => (crate.castShadow = false)) === 'all round spot' && moves(() => (crate.castShadow = true)) === 'all round spot', 'one that stops casting does');
  ok(moves(() => { copies.setMatrixAt(1, new THREE.Matrix4().makeTranslation(-6, 0.5, 1)); copies.instanceMatrix.needsUpdate = true; }) === 'all round' && moves(() => (copies.count = 3)) === 'all round', 'a copy moved or taken out does');
  ok(moves(() => (wall.geometry = new THREE.BoxGeometry(1, 2, 1))) === 'all round' && moves(() => (wall.material = new THREE.MeshStandardMaterial())) === 'all round' && moves(() => ((wall.material as THREE.Material).visible = false)) === 'all round', 'another shape, another look, or none does');
  ok(moves(() => { man.root.position.set(7.9, 0, 2); }) === 'all round' && moves(() => { man.root.position.set(12, 0, 2); }) === 'all round' && moves(() => { man.root.position.set(13, 0, 2); }) === '', 'somebody walking out of its light does until they are out');
  const own = Array.from(things.own.subarray(0, 4)).join();
  look();
  assert.equal(Array.from(things.own.subarray(0, 4)).join(), own);
  const says = (change: () => void): string => {
    const was = Array.from(things.own.subarray(0, 4));
    change();
    look();
    const is = Array.from(things.own.subarray(0, 4));
    return `${was[0] !== is[0] || was[1] !== is[1]} ${was[2] !== is[2] || was[3] !== is[3]}`;
  };
  ok(says(() => (lamp.position.x = 0.001)) === 'true false' && says(() => (spot.target.position.x = 0.01)) === 'false true' && says(() => (spot.angle = 0.5)) === 'false true' && says(() => (lamp.distance = 9)) === 'true false', 'a lamp moved, turned, narrowed or reaching further says so of itself');
  ok(says(() => { lamp.intensity = 3; lamp.color.set(0xff0000); }) === 'false false', 'and one that only burns brighter or in another colour does not: its map holds no light');
}

// ---- The rooms' pass, on a renderer that draws a map as three does on WebGPU. ----
{
  const quad = (z: number) => ({ v: [[-1, 0, z], [1, 0, z], [1, 2.2, z], [-1, 2.2, z]], i: [0, 1, 2, 0, 2, 3] });
  const building = (x: number) => {
    const def = {
      id: 'two_rooms',
      bounds: { min: [-5, 0, -5], max: [5, 3, 5] },
      cells: [
        { index: 0, name: 'r0', bounds: { min: [-5, 0, -5], max: [5, 3, 5] }, portals: [{ geometry: 1, target: 2, passable: true }] },
        { index: 1, name: 'front', bounds: { min: [-5, 0, -5], max: [5, 3, 0] }, portals: [{ geometry: 0, target: 2, passable: true }] },
        { index: 2, name: 'back', bounds: { min: [-5, 0, 0], max: [5, 3, 5] }, portals: [{ geometry: 0, target: 1, passable: true }, { geometry: 1, target: 0, passable: true }] },
      ],
    };
    const matrix = new THREE.Matrix4().makeTranslation(x, 0, 0);
    const portals = [quad(0), quad(5)].map((poly) => {
      const verts = poly.v.map((v) => new THREE.Vector3(v[0], v[1], v[2]));
      const normal = new THREE.Vector3(0, 0, 1);
      return { verts, indices: poly.i.slice(), normal, d: normal.dot(verts[0]), links: [] as { from: number; to: number }[], passable: true };
    });
    for (const c of def.cells) for (const l of c.portals) portals[l.geometry].links.push({ from: c.index, to: l.target });
    const interior = [mesh(x, 1, -3), mesh(x, 1, 3)];
    for (const m of interior) m.visible = false;
    return { model: { portals, def }, matrix, inverse: matrix.clone().invert(), x, z: 0, radius: 5, interior, interiorCell: [1, 2] };
  };
  const b = building(0);
  const other = building(14);
  const scene = new THREE.Scene();
  const lamps = [new THREE.PointLight(0xffffff, 1, 2), new THREE.PointLight(0xffffff, 1, 2)];
  lamps[0].position.set(-2, 2, -3.5);
  lamps[1].position.set(2, 2, -3.5);
  for (const l of lamps) {
    l.castShadow = true;
    l.shadow.autoUpdate = false;
    l.layers.set(INTERIOR_LAYER);
  }
  const crate = mesh(-2, 0.5, -3, ACTOR_LAYER);
  const cup = mesh(2, 0.5, -3, ACTOR_LAYER);
  scene.add(...lamps, ...b.interior, ...other.interior, crate, cup);
  const drew: string[] = [];
  let passes = 0;
  /** What stood shown and casting when a map was drawn: what three would have drawn into it. */
  const stands = () => scene.children.filter((o) => (o as THREE.Mesh).isMesh && o.visible && o.castShadow).length;
  let shown = 0;
  const stub = {
    autoClear: true,
    info: { render: { calls: 0, triangles: 0 } },
    shadowMap: { enabled: true, autoUpdate: false, needsUpdate: false },
    state: { buffers: { stencil: { setClear: () => undefined } } },
    renderBufferDirect: () => undefined,
    clear: () => undefined,
    getDrawingBufferSize: (v: THREE.Vector2) => v.set(1920, 1080),
    render: (s: THREE.Object3D) => {
      if (s !== portals.passScenes.rooms) return;
      passes++;
      for (let i = 0; i < lamps.length; i++) {
        if (!lamps[i].shadow.needsUpdate) continue;
        lamps[i].shadow.needsUpdate = false;
        drew.push(String(i));
        shown = stands();
      }
    },
    compile: () => new Set(),
  };
  const any: unknown = new Proxy(() => undefined, { get: (_t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => 0 : any), apply: () => undefined });
  const gpu = GPU as unknown as { webgpu: boolean; rt: unknown };
  gpu.webgpu = true;
  gpu.rt = any;
  const portals = new PortalRenderer(stub as unknown as THREE.WebGLRenderer);
  portals.roomShadows = { casterList: lamps, litCasters: lamps, litN: 2 };
  portals.roomShadowBuilding = b as never;
  const camera = new THREE.PerspectiveCamera(60, 1920 / 1080, 0.05, 9000);
  camera.coordinateSystem = THREE.WebGLCoordinateSystem;
  const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => {
    camera.position.set(x, y, z);
    camera.lookAt(tx, ty, tz);
    camera.updateMatrixWorld(true);
  };
  const rooms = { inside: true };
  const frame = (): string => {
    drew.length = 0;
    const list = [b, other] as never;
    if (rooms.inside) {
      portals.cameraCell({ building: b, cell: 1 } as never, camera.position, camera.position, list);
      portals.computeVisibility(camera, list);
    }
    portals.render(scene, camera, rooms.inside ? (b as never) : null, list);
    return drew.join();
  };
  look(0, 1.6, -0.6, 0, 1.6, -4);
  ok(frame() === '0,1' && passes === 1 && shown > 2, 'the first frame of a lit room draws both maps, with its things shown');
  ok(frame() === '' && frame() === '', 'and then, with nothing moving, none');
  crate.position.x += 0.01;
  ok(frame() === '0' && frame() === '', 'a thing pushed under one of them has that one drawn, in the same frame, once');
  cup.visible = false;
  ok(frame() === '1', 'a thing gone from under the other has the other');
  lamps[0].position.y -= 0.1;
  ok(frame() === '0', 'a lamp moved is drawn');
  lamps[1].intensity = 0;
  cup.visible = true;
  ok(frame() === '' && frame() === '', 'a lamp that is out is not, whatever moves under it');
  lamps[1].intensity = 1;
  ok(frame() === '1', 'and as it comes on it is, at once');
  look(0, 1.6, -0.6, 0, 1.6, 4);
  const turned = frame();
  crate.position.x += 0.5;
  cup.position.x += 0.1;
  ok(turned === '' && frame() === '' && frame() === '', 'with the eye turned from all they light, none is drawn though things move');
  look(0, 1.6, -0.6, 0, 1.6, -4);
  ok(frame() === '0,1', 'and in the frame it turns back, both');
  // Somebody breathes under each: the maps are drawn every frame, and nobody looks the room over to learn it.
  const people = [body(-2, -3), body(2, -3)];
  scene.add(people[0].root, people[1].root);
  frame();
  const walks = () => portals.keptShadows.report().walks;
  const breathe = (...who: number[]) => {
    for (const w of who) people[w].bones[4].rotation.x += 0.01;
    return frame();
  };
  let from = walks();
  ok([1, 2, 3, 4].every(() => breathe(0, 1) === '0,1') && walks() === from, 'with somebody breathing under each lamp both are drawn every frame, without the room being looked over');
  ok(breathe(0) === '0,1' && walks() === from + 1, 'the frame one of them holds still the room is, and what was drawn meanwhile without a count is drawn once more');
  ok(breathe(0) === '0' && breathe(0) === '0', 'and then that map is kept');
  breathe(0, 1);
  const stood = crate.position.x;
  crate.position.x += 0.3;
  breathe(0, 1);
  crate.position.x = stood;
  ok(frame() === '0,1' && frame() === '', 'a thing moved and put back while others breathed is never left standing where it was');
  breathe(0, 1);
  people[0].root.visible = false;
  ok(breathe(0, 1) === '0,1' && breathe(0, 1) === '1', 'somebody hidden moves the map once, and no longer though they go on breathing');
  people[0].root.visible = true;
  frame();
  breathe(0, 1);
  people[0].root.position.x = -40;
  ok(breathe(0, 1) === '0,1' && breathe(0, 1) === '1', 'and so does somebody gone from its light');
  scene.remove(people[0].root, people[1].root);
  frame();
  from = walks();
  look(0, 1.6, -0.6, 0, 1.6, 4);
  ok(frame() === '' && frame() === '' && walks() === from, 'with the eye turned from all they light the room is not looked over either');
  look(0, 1.6, -0.6, 0, 1.6, -4);
  frame();
  // Late by a frame: two that ask take turns.
  LAMP_TUNE.late = 1;
  const turns: string[] = [];
  for (let f = 0; f < 6; f++) {
    crate.position.x += 0.01;
    cup.position.x += 0.01;
    turns.push(frame());
  }
  ok(turns.every((t) => t === '0' || t === '1') && turns.every((t, i) => i === 0 || t !== turns[i - 1]), `allowed a frame late, two lamps that ask take turns (${turns.join(' ')})`);
  // The house left and come back to, however late a map may be: a frame begins with its rooms not drawn in the last.
  LAMP_TUNE.late = 5;
  for (let f = 0; f < 8; f++) frame();
  for (let f = 0; f < 3; f++) portals.keptShadows.begin();
  crate.position.x += 0.2;
  cup.position.x += 0.2;
  ok(frame() === '0,1', 'the rooms drawn again after frames without them have every map drawn that shows something new, in that frame');
  LAMP_TUNE.late = 0;
  frame();
  // Something else asks for a map (a slot just made): it is drawn, and what was written down of it no longer trusted.
  lamps[0].shadow.needsUpdate = true;
  ok(frame() === '0' && frame() === '', 'a map asked for from outside is drawn, and once');
  // From the street, another building's rooms are drawn first: the lit building's own pass alone asks for the maps.
  rooms.inside = false;
  portals.keptShadows.begin();
  look(12, 1.6, 22, 7, 1.6, 0);
  passes = 0;
  crate.position.x += 0.01;
  const outside = frame();
  ok(passes === 2 && outside === '0' && frame() === '', `from the street with two buildings' rooms in view, the lamp's map is drawn once, by its own building's pass (${passes} passes, ${outside || 'none'})`);
  portals.roomShadowBuilding = null;
  crate.position.x += 0.01;
  ok(frame() === '', 'and with no lamp casting none');
  gpu.webgpu = false;
  gpu.rt = null;
}

// ---- As text. ----
{
  const text = readFileSync(new URL('../../../src/world/portalRender.ts', import.meta.url), 'utf8').replace(/\r/g, '');
  const pass = text.slice(text.indexOf('private renderRooms('), text.indexOf('/** Objects hidden because they failed to draw'));
  ok(pass.indexOf('try {') > pass.indexOf('o.visible = false;') && pass.indexOf('this.askLampMaps(') > pass.indexOf('try {') && pass.indexOf('this.askLampMaps(') < pass.indexOf('this.renderLayer(') && pass.indexOf('kept.after()') > pass.indexOf('this.renderLayer(') && pass.indexOf('kept.before(') > pass.indexOf('private askLampMaps('), "what stands in a lamp's light is looked over once all that is hidden for the pass is, and written down once it is drawn");
}
console.log(`\nlampShadows: ${checks} checks passed`);
process.exit(0);
