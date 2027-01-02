// A pod in its three pieces: the springs and the flight (src/vehicles/podPieces.ts), its sizes (podShape.ts), its joints
// (podRig.ts), what the race drive does with them, and another player's pod (src/net/peerPod.ts).
//
// What is held: the pod drives the same to the last bit with its pieces and without; the pieces' steps are the same however
// many of them a frame takes, and what is drawn of them moves evenly at 60, 120 and 144 frames a second; in a bend the outer
// engine rises, first, the inner one sinks, and the cockpit swings out; no engine's real corner goes into the ground; the
// cables stay on at both ends; a pod nobody rides stands dead still; with the switch off no joint is touched, and the clips'
// own pose is always given back to the bit; nothing is made in a frame; the engine a wall is met with is the one that pays,
// the cockpit none; steep ground is felt by the pod's own sizes; the view stands the same way behind every tail; and on
// another screen the pilot sits still in the cockpit.
//
// On a made-up pod of boxes, and on every converted pod where the packs are here (read, never written).
// Run: node tools/swg/tests/podPieces.test.ts
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { Physics, RAPIER } from '../../../src/core/physics.ts';
import { PEER_PIECES, PeerPod, riderOnBody } from '../../../src/net/peerPod.ts';
import { GRIP_DT, podFeelers } from '../../../src/vehicles/gripDrive.ts';
import { buildHybrid, framedExtents } from '../../../src/vehicles/podHybrid.ts';
import { DRAWN, FLIGHT_TUNE, PARTS_TUNE, POD_RISE, PodPieces, SPOT } from '../../../src/vehicles/podPieces.ts';
import { PodRig, hangPieces, measurePod } from '../../../src/vehicles/podRig.ts';
import { seatPod } from '../../../src/vehicles/podSeat.ts';
import { CAB, LEFT, RIGHT, STOCK_SHAPE, boxShape, partAt } from '../../../src/vehicles/podShape.ts';
import { attachRace, type RaceDrive } from '../../../src/vehicles/raceDrive.ts';
import { RACE_TUNE, tuneRace } from '../../../src/vehicles/raceTune.ts';
import { ThirdPersonCamera } from '../../../src/core/camera.ts';
import { CLOSE_VIEW, closeSeatOf, newCloseInput, newClosePlace, newCloseView, stepCloseView } from '../../../src/vehicles/raceView.ts';
import { Vehicle, specFor, type DriveInput } from '../../../src/vehicles/vehicle.ts';
import { loadSkinnedGlb, madeUpPod, type MadeUpTriangle } from './podFixtures.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string): void => console.log(`note ${what}`);
const f2 = (n: number): string => n.toFixed(2);
type G = (x: number, z: number) => number;
const DRY = (): number => -Infinity;

// --- the pods --------------------------------------------------------------------------------------------------------
type Model = { scene: THREE.Object3D; animations: THREE.AnimationClip[]; hybrid?: unknown };
/** A box of twelve triangles on one joint. */
function box(joint: string, x: number, y: number, z: number, w: number, h: number, l: number): MadeUpTriangle[] {
  const g = new THREE.BoxGeometry(w, h, l, 2, 2, 4).toNonIndexed().translate(x, y, z), p = g.getAttribute('position'), out: MadeUpTriangle[] = [];
  for (let i = 0; i < p.count; i += 3) out.push({ joints: [joint, joint, joint], corners: [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]) as [number, number, number][] });
  return out;
}
/** Two engines with a cable each to the cockpit; `low` and `high` give it an idle and a run that stand the cockpit metres apart. */
function madeUp(clips = false): Model {
  const cable = (s: number, engine: string, leg: string): MadeUpTriangle[] => [
    { joints: [engine, engine, leg], corners: [[2 * s, 2, -2], [2 * s, 2.2, -2], [1.5 * s, 2.5, -4]] },
    { joints: [leg, leg, 'body'], corners: [[1.5 * s, 2.5, -4], [1.5 * s, 2.7, -4], [0.3 * s, 2.5, -7]] },
  ];
  const pod = madeUpPod({ triangles: [...box('lft_engine', 2, 2, 1, 1.4, 1.6, 6), ...box('rght_engine', -2, 2, 1, 1.4, 1.6, 6), ...box('body', 0, 2.6, -8, 1.6, 1.2, 2.4), ...cable(1, 'lft_engine', 'lft_leg'), ...cable(-1, 'rght_engine', 'rght_leg')], points: [{ name: 'player', joint: 'body', at: [0, 0.4, 0] }] });
  const track = (y: number): THREE.KeyframeTrack => new THREE.VectorKeyframeTrack('left_foot.position', [0, 0.5, 1], [-1.5, y, -6, -1.5, y + 0.05, -6, -1.5, y, -6]);
  // (A track that stands still beside one that moves: three writes a joint only when its clip moves it.)
  const still = new THREE.VectorKeyframeTrack('lft_engine.position', [0, 1], [2, 0, 0, 2, 0, 0]);
  return { scene: pod.scene, animations: clips ? [new THREE.AnimationClip('idle', 1, [track(-2.5), still]), new THREE.AnimationClip('run', 1, [track(0.5), still])] : [] };
}
const packs = process.env.SWG3JS_PACKS ?? fileURLToPath(new URL('../../../assets-private', import.meta.url));
const REAL: Record<string, string> = { podracer_anakin: 'anakin_podracer', podracer_sebulba: 'pv_sebulba_podracer', pod_racer_one: 'gasgano_pod_racer', pod_racer_two: 'mawhonical_pod_racer', pod_racer_ipg_longtail: 'ipg_podracer', pod_racer_balta_podracer: 'balta_podracer' };
const fileOf = (id: string): string => join(packs, 'gallery', `${REAL[id]}.glb`);
const here = Object.keys(REAL).filter((id) => existsSync(fileOf(id)));
const load = (id: string): Model => {
  if (id === 'made up') return madeUp();
  if (id === 'made up, with clips') return madeUp(true);
  const [cockpit, engines] = id.split(' on ');
  const a = loadSkinnedGlb(fileOf(cockpit));
  return engines ? { scene: buildHybrid(a, loadSkinnedGlb(fileOf(engines)), { cockpit, engines }).model, animations: a.animations, hybrid: { cockpit } } : a;
};

interface Pod { physics: Physics; v: Vehicle; race: RaceDrive; rig: PodRig; model: Model; bounds: { min: [number, number, number]; max: [number, number, number] }; ground: G; input: DriveInput }
async function stand(id: string, ground: G, o: { world?: (p: Physics) => void; shape?: boolean; pieces?: boolean } = {}): Promise<Pod> {
  const model = load(id), physics = await Physics.create();
  o.world?.(physics);
  const f = framedExtents({ hybrid: model.hybrid }, model.scene, model.animations)!;
  model.scene.position.sub(new THREE.Vector3(f.cx, f.minY, f.cz));
  model.scene.updateMatrixWorld(true);
  const bounds: Pod['bounds'] = { min: [-f.halfW, 0, -f.halfL], max: [f.halfW, f.h, f.halfL] };
  const measured = measurePod(model.scene, model.animations)!;
  const spec = specFor('podracer', id, id, bounds);
  spec.hull = 'box';
  spec.raceBox = [7, 3, 15];
  const v = new Vehicle(spec, model.scene, physics, new THREE.Scene(), 0, ground(0, 0) + 1.3, 0, 0);
  const race = attachRace(v, 'pod', { ground: { near: ground, far: (i, j) => ground(i * 16, j * 16), farStep: 16, farX: () => 0, farZ: () => 0, water: DRY } }, o.shape === false ? undefined : measured.shape)!;
  let seed = 12345;
  race.rng = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const { gait } = seatPod(v, { id, model: model.scene, clips: model.animations, speeds: { run: 15.6 }, find: () => null, guess: () => [0, 1, 0] });
  const rig = new PodRig(model.scene, measured, bounds, 1);
  if (o.pieces !== false) {
    race.pieces = rig.pieces;
    hangPieces(v, rig, gait, () => race.inPieces);
  }
  physics.stepOnce();
  return { physics, v, race, rig, model, bounds, ground, input: { throttle: 0, steer: 0, heading: null, boost: false, slide: false, hop: false, up: false, down: false, vertical: 0 } };
}
function frame(r: Pod, dt: number, ridden = true): void {
  r.v.justHit = 0;
  r.v.update(dt, r.physics, ridden ? r.input : null, r.ground, DRY, () => false, DRY);
  r.v.group.updateMatrixWorld(true);
  r.physics.step(dt);
}
const bonesOf = (o: THREE.Object3D): THREE.Bone[] => {
  const out: THREE.Bone[] = [];
  o.traverse((b) => {
    if ((b as THREE.Bone).isBone) out.push(b as THREE.Bone);
  });
  return out;
};
const poseOf = (r: Pod): number[] => bonesOf(r.model.scene).flatMap((b) => [...b.position.toArray(), ...b.quaternion.toArray()]);
const same = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((n, i) => Object.is(n, b[i]));
/** Each piece's own corners in the frame of the joint that carries it. */
function cornersOf(r: Pod): { bone: THREE.Bone; at: Float64Array }[] {
  const names = [...r.rig.pod.engines, 'body'], all = bonesOf(r.model.scene), at: number[][] = [[], [], []], v = new THREE.Vector3();
  r.model.scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const { position, skinIndex, skinWeight } = m.geometry.attributes, B = m.skeleton.bones, seen = new Set<string>();
    for (let i = 0; i < position.count; i++) {
      if (skinWeight.getX(i) < 0.99) continue;
      const j = skinIndex.getX(i), k = names.indexOf(B[j].name);
      if (k < 0) continue;
      const key = `${position.getX(i).toFixed(2)},${position.getY(i).toFixed(2)},${position.getZ(i).toFixed(2)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      v.fromBufferAttribute(position, i).applyMatrix4(m.bindMatrix).applyMatrix4(m.skeleton.boneInverses[j]);
      at[k].push(v.x, v.y, v.z);
    }
  });
  return names.map((n, k) => ({ bone: all.find((b) => b.name === n)!, at: Float64Array.from(at[k]) }));
}
/** How high a piece's lowest corner stands over the ground as it is drawn. */
function over(r: Pod, c: { bone: THREE.Bone; at: Float64Array }): number {
  const e = c.bone.matrixWorld.elements, p = c.at;
  let low = Infinity;
  for (let i = 0; i < p.length; i += 3) {
    const x = e[0] * p[i] + e[4] * p[i + 1] + e[8] * p[i + 2] + e[12], y = e[1] * p[i] + e[5] * p[i + 1] + e[9] * p[i + 2] + e[13], z = e[2] * p[i] + e[6] * p[i + 1] + e[10] * p[i + 2] + e[14];
    low = Math.min(low, y - r.ground(x, z));
  }
  return low;
}

tuneRace({ handling: 'grip', chase: 'close' });
const flat: G = () => 0;
const hills: G = (x, z) => 3 * Math.sin(x * 0.021) + 4 * Math.sin(z * 0.013 + 1) + 0.6 * Math.sin(x * 0.17 + z * 0.11) + (((z % 90) + 90) % 90 < 2 ? 0.5 : 0) + (x < -60 ? Math.min(30, (-60 - x) * 4) : 0);
const rough: G = (x, z) => 2.5 * Math.sin(x / 37) * Math.cos(z / 41) + 0.22 * Math.sin(x / 4.1 + 1) * Math.sin(z / 3.7) + 0.05 * Math.sin(x / 1.1) * Math.sin(z / 0.9 + 2);

// ---------------------------------------------------------------------------------------------------------------------
console.log('--- the pieces alone');
{
  const feed = (s: PodPieces, k: number): void => {
    const t = k * GRIP_DT, i = s.in;
    Object.assign(i, { ridden: true, ax: 80 * Math.sin(t), ay: k % 200 === 7 ? 90 : 0, az: 5, power: 1, turn: Math.sin(t), fast: 0.9, speed: 90, x: 90 * t, y: 1.3, z: 0, pitch: 0.02, roll: -0.9 * Math.sin(t), heading: 1.4, plane: 0, bank: -0.9 * Math.sin(t), slopeZ: 0, slopeX: 0, aloft: -0.5, box: 1.2 * Math.abs(Math.sin(t)), near: null, nears: 0 });
  };
  const ends: number[][] = [];
  for (const group of [1, 2, 3, 6]) {
    const s = new PodPieces(STOCK_SHAPE, 2);
    for (let k = 0; k < 2400; k += group * 2) {
      s.mark();
      for (let j = 0; j < group * 2; j++) {
        feed(s, k + j);
        s.stepOver(rough, GRIP_DT);
      }
    }
    ends.push([...s.now, ...s.p, ...s.f]);
  }
  ok(ends.every((e) => same(e, ends[0])), 'twenty seconds of them end the same to the bit, however many of their steps a frame takes');
  // In a bend: the outer engine first, and up; the inner after it, and down; the cockpit out, and what stands between them never closes.
  const s = new PodPieces(STOCK_SHAPE, 0), keep = { ...FLIGHT_TUNE };
  FLIGHT_TUNE.wander = 0;
  const calm = (turn: number, ax: number): void => {
    Object.assign(s.in, { ridden: true, ax, ay: 0, az: 0, power: 0, turn, fast: 0.9, speed: 90, x: 0, y: 9, z: 0, pitch: 0, roll: 0, heading: 0, bank: 0, plane: 0, slopeZ: 0, slopeX: 0, aloft: 9, box: 0, near: null, nears: 0 });
    s.stepOver(flat, GRIP_DT);
  };
  let up = 0, down = 0;
  for (let k = 1; k <= 240; k++) {
    calm(1, 85);
    if (!up && s.now[RIGHT * DRAWN + 1] > 0.6) up = k;
    if (!down && s.now[LEFT * DRAWN + 1] < -0.45) down = k;
  }
  ok(up > 0 && down > up, `turning left the outer engine, the right one, is half way up after ${(up * GRIP_DT).toFixed(2)} s and the inner half way down after ${(down * GRIP_DT).toFixed(2)}`);
  ok(s.now[RIGHT * DRAWN + 1] > 0.95 && s.now[LEFT * DRAWN + 1] < -0.75, `held there they stand ${f2(s.now[RIGHT * DRAWN + 1])} m up and ${f2(-s.now[LEFT * DRAWN + 1])} m down`);
  ok(s.now[CAB * DRAWN] < -1, `and the cockpit has swung ${f2(-s.now[CAB * DRAWN])} m out of the bend`);
  for (let k = 0; k < 240; k++) calm(-1, -85);
  ok(s.now[LEFT * DRAWN + 1] > 0.95 && s.now[RIGHT * DRAWN + 1] < -0.75 && s.now[CAB * DRAWN] > 1, 'and the other way round in a right one');
  Object.assign(FLIGHT_TUNE, keep);
  // Shaped narrow: the two are kept out of each other.
  const tight = { ...STOCK_SHAPE, parts: [{ ...STOCK_SHAPE.parts[0], x: 1.05 }, { ...STOCK_SHAPE.parts[1], x: -1.05 }, STOCK_SHAPE.parts[2]] as const };
  const n = new PodPieces(tight, 3);
  let least = 9;
  for (let k = 0; k < 4000; k++) {
    feed(n, k);
    n.stepOver(rough, GRIP_DT);
    if (k % 2) least = Math.min(least, 2.1 + n.now[LEFT * DRAWN] - n.now[RIGHT * DRAWN] - 1.9);
  }
  ok(least > 0.0999, `two engines 20 cm apart never come nearer than ${f2(least)} m`);
}

// ---------------------------------------------------------------------------------------------------------------------
console.log('--- a model and its sizes');
const IDS = ['made up', 'made up, with clips', ...here, ...(here.length > 2 ? ['podracer_anakin on podracer_sebulba', 'pod_racer_one on podracer_anakin'] : [])];
if (!here.length) note(`no converted pods here (${packs}): everything is held on the made-up one alone`);
{
  const m = measurePod(madeUp().scene)!;
  const [l, r, c] = m.shape.parts;
  ok(Math.abs(l.x - 2) < 1e-6 && Math.abs(r.x + 2) < 1e-6 && Math.abs(l.wide - 0.7) < 1e-6 && Math.abs(l.long - 3) < 1e-6 && Math.abs(c!.z + 8) < 1e-6, 'the engines and the cockpit are measured as they were made, the cables left out');
  ok(Math.abs(m.shape.nose - 4) < 1e-6 && Math.abs(m.shape.tail + 9.2) < 1e-6 && m.shape.cabFrom < -2 && m.shape.cabFrom > -6.8, 'its nose, its tail, and where the cockpit begins between them');
  ok(measurePod(new THREE.Group()) === null, 'a model with no such skeleton has no pieces');
  const at = partAt.bind(null, m.shape);
  ok(at(2, 3) === LEFT && at(-2, 3) === RIGHT && at(2, -8) === CAB, 'a place on the hull is the left engine, the right one or the cockpit');
  const rigid = boxShape([-5.35, 0, -7.07], [5.35, 4.28, 7.07]);
  ok(partAt(rigid, 1, -7) === LEFT && partAt(rigid, -1, 5) === RIGHT, 'a pod of one rigid piece is an engine a side, from end to end');
  const reach = (s: typeof rigid): { side: number; nose: number; tail: number } => ({ side: Math.max(...podFeelers(s).map((p) => p[0])), nose: Math.max(...podFeelers(s).map((p) => p[1])), tail: Math.min(...podFeelers(s).map((p) => p[1])) });
  const far = reach(rigid);
  ok(far.side === 5.35 && far.nose === 7.07 && far.tail === -7.07, 'and feels for steep ground from its own sides, nose and tail');
  const own = reach(m.shape);
  ok(Math.abs(own.side - 2.7) < 1e-6 && Math.abs(own.nose - 4) < 1e-6 && Math.abs(own.tail + 9.2) < 1e-6, 'as every pod does');
}
const MODELS = { podracer_sebulba: [6.01, 11.06, -10.9], pod_racer_one: [4.88, 9.99, -9.99], podracer_anakin: [2.52, 8.1, -8.1] } as Record<string, number[]>;
for (const id of here.filter((x) => MODELS[x])) {
  const r = await stand(id, flat), s = r.rig.pod.shape, [side, nose, tail] = MODELS[id];
  ok(Math.abs(s.parts[0].x + s.parts[0].wide - side) < 0.05 && Math.abs(s.nose - nose) < 0.05 && Math.abs(s.tail - tail) < 0.05, `${id}: its engine's side ${f2(s.parts[0].x + s.parts[0].wide)} m out, its nose ${f2(s.nose)}, its tail ${f2(s.tail)}, racing`);
}

// ---------------------------------------------------------------------------------------------------------------------
console.log('--- the same drive, to the bit');
for (const fps of [23, 60, 120, 144]) {
  const run = async (on: 'on' | 'off'): Promise<number[]> => {
    tuneRace({ pieces: on, offCourse: 'stop' });
    const r = await stand('made up', hills, { world: (p) => { for (let k = 0; k < 40; k++) p.world.createCollider(RAPIER.ColliderDesc.cuboid(3, 6, 3).setTranslation(((k * 37) % 90) - 45, 4, 60 + k * 45)); } });
    const out: number[] = [];
    for (let k = 0; k < 16 * fps && !r.v.destroyed; k++) {
      const t = k / fps;
      Object.assign(r.input, { throttle: t % 13 > 12 ? -1 : 1, steer: t % 6 < 3 ? 0 : Math.sin(t * 1.1) > 0 ? 0.8 : -0.8, boost: t % 9 > 7, slide: t % 11 > 10 });
      frame(r, 1 / fps);
      const q = r.v.body.rotation(), g = r.race.grip;
      out.push(r.v.pos.x, r.v.pos.y, r.v.pos.z, q.x, q.y, q.z, q.w, r.race.h, r.race.heat, g.ride.low, g.ride.vy, g.ride.pitch, g.ride.roll, g.drive.w, g.drive.bank, g.bob, g.dip, r.v.hp, r.race.engines.mean, r.v.group.position.y, r.v.group.quaternion.w);
    }
    return out;
  };
  const off = await run('off'), on = await run('on');
  ok(same(on, off) && on.length > 1000, `at ${fps} frames a second, over hills and kerbs and among houses, ${on.length} numbers of the hull are the same with the pieces and without`);
  tuneRace({ pieces: 'on', offCourse: 'crash' });
}

// ---------------------------------------------------------------------------------------------------------------------
console.log('--- on the model');
for (const id of IDS) {
  const r = await stand(id, flat);
  const rest = poseOf(r);
  tuneRace({ pieces: 'off' });
  r.input.throttle = 1;
  const twin = await stand(id, flat, { pieces: false });
  twin.input.throttle = 1;
  let touched = false;
  for (let k = 0; k < 120; k++) {
    frame(r, 1 / 60);
    frame(twin, 1 / 60);
    if (!same(poseOf(r), poseOf(twin))) touched = true;
  }
  ok(!touched && (r.model.animations.length > 0 || same(poseOf(r), rest)), `${id}: switched off no joint is touched, in two seconds of driving`);
  tuneRace({ pieces: 'on' });
  // The joints moved, and given back: the clip's own pose is there again before it is stepped, whatever its tracks do.
  const before = poseOf(r);
  let back = true;
  for (let k = 0; k < 200; k++) {
    r.input.steer = k < 100 ? 1 : -1;
    r.rig.undo();
    const was = poseOf(r);
    r.rig.draw();
    r.rig.undo();
    if (!same(poseOf(r), was)) back = false;
    r.rig.draw();
    frame(r, 1 / 120);
  }
  ok(back && !same(poseOf(r), before), `${id}: and switched on they are moved, and given back to the bit every time`);
  r.rig.undo();
  if (!r.model.animations.length) ok(same(poseOf(r), rest), `${id}: nothing of it is left on them after a hundred frames a side`);
  // The cables' two ends stay where the pieces are.
  r.rig.draw();
  r.v.group.updateMatrixWorld(true);
  const engines = r.rig.pod.engines.map((n) => bonesOf(r.model.scene).find((b) => b.name === n)!), body = bonesOf(r.model.scene).find((b) => b.name === 'body')!;
  let gap = 0, moved = 0;
  r.model.scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const { position, skinIndex, skinWeight } = m.geometry.attributes, B = m.skeleton.bones, a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      const on = B[skinIndex.getX(i)];
      if (skinWeight.getX(i) < 0.7 || !(engines.includes(on as THREE.Bone) || on === body)) continue;
      m.getVertexPosition(i, a).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(position, i).applyMatrix4(m.bindMatrix).applyMatrix4(m.skeleton.boneInverses[skinIndex.getX(i)]).applyMatrix4(on.matrixWorld);
      gap = Math.max(gap, a.distanceTo(b));
      moved++;
    }
  });
  ok(gap < 0.4, `${id}: what is tied to a piece goes with it, the cables' ends among it (the furthest of ${moved} corners ${f2(gap)} m off)`);
}

// ---------------------------------------------------------------------------------------------------------------------
console.log('--- in flight');
for (const id of IDS) {
  const r = await stand(id, rough), c = cornersOf(r);
  let low = 9, cab = 9, n = 0, whole = 9;
  for (let k = 0; k < 16 * 60; k++) {
    Object.assign(r.input, { throttle: 1, steer: Math.sign(Math.sin((k / 60) * 0.9)) });
    frame(r, 1 / 60);
    if (k < 60) continue;
    n++;
    low = Math.min(low, over(r, c[0]), over(r, c[1]));
    cab = Math.min(cab, over(r, c[2]));
    // The same without the pieces' own lift: the control.
    whole = Math.min(whole, Math.min(r.rig.pieces.gap[0], r.rig.pieces.gap[1]) - r.rig.pieces.raised[0]);
  }
  ok(low > -0.03 && cab > -0.03, `${id}: weaving at ${(r.race.h * 3.6).toFixed(0)} km/h over rolling ground no corner of an engine goes into it (the nearest ${f2(low)} m over it in ${n} frames, the cockpit's ${f2(cab)}; unlifted ${f2(whole)})`);
}
for (const id of IDS) {
  // Off a hill and down nose first on ground that rises: the flat ground ahead of it stands metres over the pod's own plane then, and is
  // its floor all the same; and an engine's own tip meets it before the corner that is its lowest when it lies level.
  let low = 9, sunk = 9, most = 0;
  for (const rise of [0, 0.25, 0.45]) {
    const r = await stand(id, (_x, z) => 50 + (z < 260 ? 0 : z < 300 ? -(z - 260) * 0.9 : -36 + Math.max(0, z - 340) * rise)), c = cornersOf(r);
    for (let k = 0; k < 12 * 60; k++) {
      Object.assign(r.input, { throttle: 1 });
      frame(r, 1 / 60);
      const z = r.v.group.position.z;
      if (z < 240 || z > 620) continue;
      const now = Math.min(over(r, c[0]), over(r, c[1])), up = r.rig.pieces.raised[0];
      low = Math.min(low, now);
      sunk = Math.min(sunk, now - up);
      most = Math.max(most, up);
    }
  }
  ok(low > -0.05 && sunk < -0.1, `${id}: down from a height onto rising ground no corner of an engine goes into it (the nearest ${f2(low)} m over it; unlifted ${f2(sunk)}, lifted by ${f2(most)} at most)`);
  // Along a steep cliff, pressed into it, and past its end: nothing leaps up it or off it.
  const r = await stand(id, (x, z) => (z > 200 && z < 420 ? Math.min(40, Math.max(0, x - 6) * 6) : 0));
  let leap = 0, was = 0, felt = 0;
  for (let k = 0; k < 12 * 120; k++) {
    const z = r.v.group.position.z, up = r.rig.pieces.raised[0];
    Object.assign(r.input, { throttle: 1, steer: z > 190 && z < 440 ? -0.12 : 0 });
    if (z > 180 && z < 520) leap = Math.max(leap, Math.abs(up - was));
    if (r.race.grip.ride.nears > 0) felt++;
    was = up;
    frame(r, 1 / 120);
  }
  ok(felt > 30 && leap < 0.6, `${id}: along a cliff and past its end its engines never leap (at most ${f2(leap)} m in a frame, the cliff felt for ${f2(felt / 120)} s)`);
}
if (here.length && existsSync(join(packs, 'tatooine', 'terrain.trn'))) {
  // Over a real world's own ground, by the game's own terrain: hillsides, gullies and ledges no made-up ground has. What is left is a pod
  // that runs nose first into a slope it cannot climb, where the whole hull is in it.
  const { SwgTerrain } = await import('../../../src/world/swgTerrain.ts');
  const bytes = (f: string): ArrayBuffer | null => {
    const file = join(packs, 'tatooine', f);
    if (!existsSync(file)) return null;
    const b = readFileSync(file);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  };
  const mid = /"center"\s*:\s*\{\s*"x"\s*:\s*(-?[\d.]+)\s*,\s*"z"\s*:\s*(-?[\d.]+)/.exec(readFileSync(join(packs, 'tatooine', 'layout.json'), 'utf8').slice(0, 8000))!;
  const land = await SwgTerrain.create(bytes('terrain.trn')!, [], Number(mid[1]), Number(mid[2]), async (f: string) => bytes(f));
  const ground: G = (x, z) => land.heightAt(x, z);
  for (const id of here) {
    const share: number[] = [];
    for (const pieces of [false, true]) {
      let seed = 7, n = 0, sunk = 0;
      const next = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
      for (let q = 0; q < 8; q++) {
        const r = await stand(id, ground), c = cornersOf(r), x = -3900 + (next() - 0.5) * 3000, z = -400 + (next() - 0.5) * 3000, way = next() * 6.283, hand = next() < 0.5 ? 1 : -1;
        tuneRace({ pieces: pieces ? 'on' : 'off' });
        r.race.standAt(r.v, x, ground(x, z) + 1.4, z, way);
        for (let k = 0; k < 9 * 60; k++) {
          const t = k / 60;
          Object.assign(r.input, { throttle: 1, steer: t < 4 ? 0 : t < 5.5 ? -hand : t < 7 ? hand : 0 });
          frame(r, 1 / 60);
          // (A pod that crashed is out of the count: in the game it is gone.)
          if (r.v.destroyed) break;
          if (t < 1.5) continue;
          n++;
          if (Math.min(over(r, c[0]), over(r, c[1])) < -0.1) sunk++;
        }
      }
      share.push((100 * sunk) / n);
    }
    tuneRace({ pieces: 'on' });
    ok(share[1] < 5 && share[1] < share[0], `${id}: over the real Tatooine an engine is in the ground on ${f2(share[1])} % of the frames (${f2(share[0])} % in one piece)`);
  }
}
{
  // A wall first felt with two and a half metres of the cockpit in it (a bank that grows too steep to climb as the pod passes): it is
  // pushed out quickly and never at once, the eyes of whoever sits in it with it.
  const s = new PodPieces(STOCK_SHAPE, 1), at = CAB * DRAWN;
  Object.assign(s.in, { ridden: true, ax: 0, ay: 0, az: 0, power: 0, turn: 0, fast: 0.9, speed: 80, x: 0, y: 9, z: 0, pitch: 0, roll: 0, heading: 0, bank: 0, plane: 0, slopeZ: 0, slopeX: 0, aloft: 9, box: 0, near: new Float64Array([-2.5, 1, 0, -0.85, -5.4]), nears: 1 });
  let leap = 0, was = s.now[at], k = 0;
  for (; k < 120; k++) {
    if (s.step(1 / 120)) {
      for (let q = 0; q < s.spots.length; q += SPOT) s.spots[q + 2] = -50;
      s.settle();
    }
    leap = Math.max(leap, Math.abs(s.now[at] - was));
    was = s.now[at];
  }
  ok(s.now[at] > 2 && leap > 0.05 && leap < 0.3, `a wall that is first felt deep in the cockpit puts it ${f2(s.now[at])} m aside and by no more than ${f2(leap)} m in a step`);
}
for (const id of IDS) {
  // What is seen of it in a bend: against the middle of its engines, across the way it goes.
  const out: number[] = [];
  for (const level of [0, 1]) {
    PARTS_TUNE.level = level;
    const r = await stand(id, flat), names = [...r.rig.pod.engines, 'body'], bones = names.map((n) => bonesOf(r.model.scene).find((b) => b.name === n)!), at = names.map(() => new THREE.Vector3());
    let sum = 0, n = 0;
    for (let k = 0; k < 7 * 60; k++) {
      Object.assign(r.input, { throttle: 1, steer: k > 5 * 60 ? -1 : 0 });
      frame(r, 1 / 60);
      if (k < 6 * 60) continue;
      bones.forEach((b, q) => at[q].copy(r.rig.pod.middles[q]).applyMatrix4(b.matrixWorld));
      const h = r.race.drawnHeading, x = at[2].x - (at[0].x + at[1].x) / 2, z = at[2].z - (at[0].z + at[1].z) / 2;
      sum += -(x * Math.cos(h) - z * Math.sin(h));
      n++;
    }
    out.push(sum / n);
  }
  PARTS_TUNE.level = 1;
  ok(out[1] > 0.45 && out[1] > out[0] + 0.4, `${id}: in a left bend its cockpit is seen ${f2(out[1])} m out to the right of its engines (taken with the bank it would be ${f2(Math.abs(out[0]))} m ${out[0] < 0 ? 'into the bend' : 'out of it'})`);
}
ok((await (async () => {
  // Evenness: between two of the physics' steps the pieces move as the hull does. Drawn at the last step instead, they would stand still on every other frame.
  const out: number[] = [];
  for (const fps of [60, 120, 144]) {
    const r = await stand('made up', rough), at: number[] = [];
    for (let k = 0; k < 10 * fps; k++) {
      Object.assign(r.input, { throttle: 1, steer: Math.sin((k / fps) * 0.9) });
      frame(r, 1 / fps);
      const w = r.rig.pieces, s = w.was[CAB * DRAWN], e = w.now[CAB * DRAWN];
      at.push(s + (e - s) * w.share);
    }
    let sum = 0;
    for (let k = 3 * fps; k < at.length - 1; k++) sum += (at[k + 1] - 2 * at[k] + at[k - 1]) ** 2;
    out.push(Math.sqrt(sum / (at.length - 3 * fps)) * 1000);
  }
  note(`the cockpit's sway is uneven by ${out.map((n) => n.toFixed(2)).join(', ')} mm a frame at 60, 120 and 144 frames a second`);
  return out;
})()).every((n, i, a) => i === 0 || n < a[0] * 0.55), 'and drawn between the steps a piece moves the more evenly the more frames there are');
{
  // A pod nobody rides: it comes to rest and stands dead still, on a slope and on its clips alike.
  const slope: G = (x, z) => 0.12 * x + 0.05 * z;
  for (const id of ['made up', ...here.slice(0, 1)]) {
    const r = await stand(id, slope);
    r.input.throttle = 1;
    for (let k = 0; k < 90; k++) frame(r, 1 / 60);
    let slept = -1;
    for (let k = 0; k < 60 * 60 && slept < 0; k++) {
      frame(r, 1 / 60, false);
      if (r.rig.pieces.asleep) slept = k / 60;
    }
    const was = [...r.rig.pieces.now];
    const pose = poseOf(r);
    for (let k = 0; k < 120; k++) frame(r, 1 / 144, false);
    ok(slept > 0 && same([...r.rig.pieces.now], was) && same(poseOf(r), pose) && r.v.stir === 0, `${id}: left by its rider it rolls out and, ${slept.toFixed(1)} s later, nothing of it moves any more`);
    for (let k = 0; k < 60; k++) frame(r, 1 / 60);
    ok(!r.rig.pieces.asleep && !same([...r.rig.pieces.now], was) && r.v.stir > 1e-4 && r.v.stir < 0.2, `${id}: and mounted again it hovers`);
  }
}
{
  // The cockpit comes up with the speed.
  const r = await stand('made up, with clips', flat), body = bonesOf(r.model.scene).find((b) => b.name === 'left_foot')!, heights: [number, number][] = [];
  r.input.throttle = 1;
  for (let k = 0; k < 240; k++) {
    frame(r, 1 / 60);
    r.rig.undo();
    heights.push([r.race.h, body.position.y]);
    r.rig.draw();
  }
  const at = (v: number): number => heights.find((h) => h[0] >= v)![1];
  let fastest = 0;
  for (let k = 1; k < heights.length; k++) fastest = Math.max(fastest, Math.abs(heights[k][1] - heights[k - 1][1]) * 60);
  ok(at(2) < -2.3 && at(POD_RISE.to / 2) > -2.3 && at(POD_RISE.to / 2) < 0 && heights.at(-1)![1] > 0.4, `its cockpit hangs low standing, is half way up at ${POD_RISE.to / 2} m/s and up at speed`);
  ok(fastest < 8, `no faster than ${fastest.toFixed(1)} m/s (changed over at a walking pace it came up 3 m in a fifth of a second)`);
  tuneRace({ pieces: 'off' });
  for (let k = 0; k < 60; k++) frame(r, 1 / 60);
  ok(body.position.y > 0.4 && !r.rig.shown, 'switched off at speed it plays its run alone again');
  tuneRace({ pieces: 'on' });
}

// ---------------------------------------------------------------------------------------------------------------------
console.log('--- who pays for a wall, and how near one comes');
const house = (x: number, z: number, w: number) => (p: Physics): void => void p.world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, 5, 4).setTranslation(x, 5, z));
async function paid(world: (p: Physics) => void): Promise<number[]> {
  const out = [0, 0];
  for (let seed = 1; seed <= 12; seed++) {
    const r = await stand('made up', flat, { world });
    let s = seed * 7919;
    r.race.rng = () => (s = (s * 48271) % 2147483647) / 2147483647;
    frame(r, 1 / 60);
    (r.race as unknown as { gripShare(h: number): void }).gripShare(26);
    r.input.throttle = 0.35;
    for (let k = 0; k < 240; k++) {
      frame(r, 1 / 60);
      const e = r.race.engines.parts, left = e[0].d + e[1].d + e[2].d, right = e[3].d + e[4].d + e[5].d;
      if (left + right > 0) {
        out[left > 0 ? 0 : 1]++;
        break;
      }
    }
  }
  return out;
}
{
  const right = await paid(house(-6.2, 64, 8)), left = await paid(house(6.2, 64, 8)), both = await paid(house(0, 64, 30));
  ok(right[1] === 12 && right[0] === 0, 'a house corner met with the right engine costs the right engine, twelve times of twelve');
  ok(left[0] === 12 && left[1] === 0, 'and with the left one the left');
  ok(both[0] > 1 && both[1] > 1 && both[0] + both[1] === 12, `met with both, either (${both.join(' and ')})`);
  const thin = await paid((p) => void p.world.createCollider(RAPIER.ColliderDesc.cylinder(6, 0.15).setTranslation(-2.2, 6, 60)));
  ok(thin[1] === 12, 'a thin post its feelers never saw is charged to the engine it touched');
  const r = await stand('made up', flat);
  frame(r, 1 / 60);
  const at = r.race as unknown as { mLeft: number; mAhead: number; mBoth: boolean; gripCharge(v: Vehicle, cost: number, met: number, dead: boolean, kind: string): boolean };
  Object.assign(at, { mLeft: 0.8, mAhead: -8, mBoth: false });
  const hp = r.v.hp;
  at.gripCharge(r.v, 0.4, 20, false, 'scrape');
  ok(r.v.hp < hp && r.race.engines.parts.every((p) => p.d === 0), 'a wall rubbed with the cockpit costs the hull and no engine');
}
for (const [id, side] of [['podracer_sebulba', 6.01], ['pod_racer_two', 5.71]] as const) {
  if (!here.includes(id)) continue;
  const cliff: G = (x) => (x < -12 ? Math.min(40, (-12 - x) * 6) : 0), deep: number[] = [];
  for (const shape of [false, true]) {
    const r = await stand(id, cliff, { shape });
    frame(r, 1 / 60);
    (r.race as unknown as { gripShare(h: number): void }).gripShare(60);
    let most = -9;
    for (let k = 0; k < 360; k++) {
      Object.assign(r.input, { throttle: 0.6, steer: k > 20 ? 0.35 : 0 });
      frame(r, 1 / 60);
      most = Math.max(most, -(r.v.pos.x - Math.cos(r.race.heading) * side) - 12);
    }
    deep.push(most);
  }
  ok(deep[0] > 2.5 && deep[1] < 0.6, `${id}: rubbing along a cliff its engine stands ${f2(deep[1])} m into the slope's foot, where by the stock pod's sizes it stood ${f2(deep[0])}`);
}

// ---------------------------------------------------------------------------------------------------------------------
console.log('--- the view');
{
  const open = { clear: () => 1, ground: () => -Infinity }, still = { locked: false, mouseDX: 0, mouseDY: 0, wheel: 0 };
  const calm = { dt: 1 / 60, pod: true, x: 0, z: 0, low: 1.2, heading: 0, way: 0, turning: 0, bank: 0, pitch: 0, more: 0, seat: CLOSE_VIEW.pod.seat, stands: CLOSE_VIEW.pod.seat, speed: 0, top: 101, cap: 166.7, gain: 0, boosting: false, dip: 0, landed: 0, scraped: 0, rough: 0, loose: 0, look: Number.NaN, lift: 0 };
  // Getting on, with the game's own camera: the distance is thrown out to 9.5 m and glides back to where the wheel has it, wherever one had it on foot.
  const behind: number[] = [];
  for (const tail of [-7.15, -10.9, -5.97]) for (const wheel of [7, 2.6, 12]) {
    const c = Object.assign(newCloseInput(), calm, { tail: -tail }), s = newCloseView(), o = newClosePlace(), cam = new ThirdPersonCamera(1.6);
    cam.zoomTarget = cam.distance = wheel;
    cam.distance = Math.max(cam.distance, 9.5);
    for (let k = 0; k < 120; k++) {
      cam.closeInput(still as never, 1 / 60, false);
      c.wheel = cam.zoomTarget;
      stepCloseView(s, c, Number.NaN, open, o);
      behind.push(-o.ez + tail);
    }
  }
  ok(behind.every((b) => Math.abs(b - 4.05) < 0.01), `from the first frame of getting on it stands ${f2(behind[0])} m behind every pod's tail, however long the pod and wherever the wheel was on foot`);
  // The wheel: nearer to the tail and never into the pod, and further off.
  const wheeled = (to: number): number => {
    const c = Object.assign(newCloseInput(), calm, { tail: 10.9, wheel: 7 }), s = newCloseView(), o = newClosePlace();
    stepCloseView(s, c, Number.NaN, open, o);
    c.wheel = to;
    for (let k = 0; k < 120; k++) stepCloseView(s, c, Number.NaN, open, o);
    return -o.ez - 10.9;
  };
  ok(Math.abs(wheeled(3.5) - 2.025) < 0.01 && wheeled(0.8) > 1.8 && Math.abs(wheeled(14) - 8.1) < 0.01, `the wheel takes it to ${f2(wheeled(0.8))} m behind the tail at the nearest and ${f2(wheeled(24))} at the furthest`);
  // Under a roof, with a cockpit that stands high: the line to the eye stops there, and so does the eye.
  for (const roof of [6, 7, 9, 10]) {
    const c = Object.assign(newCloseInput(), calm, { tail: 10.9, wheel: 7, seat: 7.9, stands: 7.9 }), s = newCloseView(), o = newClosePlace();
    const under = { clear: (_x: number, y: number, _z: number, _tx: number, ty: number) => (ty > roof ? (roof - y) / (ty - y) : 1), ground: () => -Infinity };
    for (let k = 0; k < 240; k++) stepCloseView(s, c, Number.NaN, under, o);
    assert.ok(o.ey < roof, `under a roof ${roof} m up the eye stands ${f2(o.ey)} m up`);
  }
  ok(true, 'under a roof the eye stays under it, however high the cockpit stands');
  // How high: the cockpit in the picture through two bends, and the eye not going up and down with them.
  for (const id of ['made up', ...here]) for (const pieces of ['on', 'off'] as const) {
    tuneRace({ pieces });
    const r = await stand(id, flat), cab = cornersOf(r)[CAB], g = r.race.grip, c = Object.assign(newCloseInput(), calm), s = newCloseView(), o = newClosePlace(), eye = new THREE.PerspectiveCamera(45, 1.6, 0.1, 1000), at = new THREE.Vector3(), turn = new THREE.Quaternion();
    let seen = 1, low = Infinity, high = -Infinity, nearest = Infinity;
    for (let k = 0; k < 660; k++) {
      Object.assign(r.input, { throttle: 1, steer: k < 420 ? 0 : k < 540 ? 1 : -1 });
      frame(r, 1 / 60);
      Object.assign(c, { x: r.v.group.position.x, z: r.v.group.position.z, low: r.race.drawnLow, heading: r.race.drawnHeading, way: r.race.drawnWay, turning: g.drive.turning, bank: g.drive.bank, pitch: r.race.drawnPitch, tail: -g.pod.tail, speed: Math.abs(r.race.h), top: r.race.plainTop(), cap: r.race.handling.cap, gain: g.gain, dip: r.race.drawnDip, landed: g.landed, wheel: 7 });
      closeSeatOf(c, r.v.seat.matrixWorld, r.v.group, r.v.podRig, at, turn);
      stepCloseView(s, c, Number.NaN, { clear: () => 1, ground: flat }, o);
      if (k < 400) continue;
      eye.fov = o.fov;
      eye.position.set(o.ex, o.ey, o.ez);
      eye.lookAt(o.tx, o.ty, o.tz);
      eye.rotateZ(o.roll);
      eye.updateProjectionMatrix();
      eye.updateMatrixWorld(true);
      let n = 0;
      for (let i = 0; i < cab.at.length; i += 3) {
        at.fromArray(cab.at, i).applyMatrix4(cab.bone.matrixWorld).applyMatrix4(eye.matrixWorldInverse);
        nearest = Math.min(nearest, -at.z);
        if (at.z < 0 && Math.max(Math.abs(at.applyMatrix4(eye.projectionMatrix).x), Math.abs(at.y)) < 1) n++;
      }
      seen = Math.min(seen, (n * 3) / cab.at.length);
      low = Math.min(low, o.ey - c.low);
      high = Math.max(high, o.ey - c.low);
    }
    ok(seen > 0.85 && nearest > 1 && high - low < 1.2, `${id}, ${pieces === 'on' ? 'in its pieces' : 'in one piece'}: on a straight and through a left and a right bend never less than ${(seen * 100).toFixed(0)} % of its cockpit is in the picture, and the eye stays ${f2(low)} to ${f2(high)} m over its underside`);
  }
  tuneRace({ pieces: 'on' });
  const r = await stand('made up', flat);
  Object.assign(r.input, { throttle: 1 });
  for (let k = 0; k < 200; k++) {
    r.input.steer = k > 120 ? 1 : 0;
    frame(r, 1 / 60);
  }
  const hull = new THREE.Quaternion(), none = r.rig.cabinTurn(hull.clone(), 0), half = r.rig.cabinTurn(hull.clone(), 0.5), all = r.rig.cabinTurn(hull.clone(), 1);
  ok(none.angleTo(hull) < 1e-9 && all.angleTo(hull) > 0.15 && Math.abs(half.angleTo(hull) / all.angleTo(hull) - 0.5) < 0.02, `from inside it takes as much of the cockpit's own turn as it is told (all of it here ${((all.angleTo(hull) * 180) / Math.PI).toFixed(0)} degrees)`);
}

// ---------------------------------------------------------------------------------------------------------------------
console.log('--- on another screen');
for (const fps of [60, 120, 144]) {
  // What is sent of the pilot beside what is sent of the pod: their place in the pod's own frame, every frame of a fast weave.
  const r = await stand('made up', rough), rel: THREE.Vector3[] = [], drawn: THREE.Vector3[] = [], q = new THREE.Quaternion(), p = new THREE.Vector3();
  for (let k = 0; k < 8 * fps; k++) {
    Object.assign(r.input, { throttle: 1, steer: k > 3 * fps ? Math.sin((k / fps) * 1.2) : 0 });
    frame(r, 1 / fps);
    if (k < 4 * fps) continue;
    r.v.seat.getWorldPosition(p);
    const t = r.v.quaternion(q).clone(), sent = riderOnBody(r.v, p, t, new THREE.Vector3());
    rel.push(sent.sub(r.v.pos).applyQuaternion(t.clone().invert()));
    drawn.push(p.clone().sub(r.v.pos).applyQuaternion(t.invert()));
  }
  const spread = (a: THREE.Vector3[]): number => new THREE.Box3().setFromPoints(a).getSize(new THREE.Vector3()).length();
  ok(spread(rel) < 1e-4, `at ${fps} frames a second the place sent of the pilot stands still on the pod (sent as drawn it wandered ${f2(spread(drawn))} m)`);
}
{
  // A rider of any height, by the game's own rig: a riding clip puts the pelvis metres from the figure's own place (Anakin's twelve),
  // and the height slider scales that with the rest of the figure.
  const stub = 'export class Character {}';
  const hook = `import { existsSync } from 'node:fs';
export async function resolve(s, c, next) {
  if (s === './character') return { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(stub)}), shortCircuit: true };
  if (s.startsWith('.') && !/\\.[a-z]+$/.test(s) && c.parentURL && existsSync(new URL(s + '.ts', c.parentURL))) return next(s + '.ts', c);
  return next(s, c);
}`;
  register('data:text/javascript,' + encodeURIComponent(hook));
  const { CharacterRig } = await import('../../../src/player/rig.ts');
  let worst = 0;
  for (const height of [0.89, 1, 1.11, 1.3]) {
    const body = new THREE.Group(), root = new THREE.Bone(), head = new THREE.Bone(), figure = new THREE.Group(), seat = new THREE.Object3D();
    root.name = 'root';
    head.name = 'head';
    body.add(root.add(head));
    figure.add(body);
    const clip = new THREE.AnimationClip('ride', 1, [new THREE.VectorKeyframeTrack('root.position', [0, 1], [0, 2.4, -12, 0, 2.4, -12])]);
    const rig = CharacterRig.fromCharacter({ group: body, clips: [clip] } as never, { scale: 0.97 });
    body.scale.setScalar(0.97 * height);
    root.position.set(0, 2.4, -12);
    seat.position.set(30, 5, -40);
    seat.rotation.set(0.1, 2, -0.3);
    PeerPod.prototype.sit.call({ seat } as never, figure, rig.rootOffset('ride', new THREE.Vector3()));
    figure.updateMatrixWorld(true);
    worst = Math.max(worst, root.getWorldPosition(new THREE.Vector3()).distanceTo(seat.position));
  }
  ok(worst < 1e-6, `the shortest and the tallest pilot alike sit on the seat (${f2(worst)} m off it at the worst)`);
}
{
  // The picture of it here: stepped by what was sent, seated by its own cockpit.
  const own = await stand('made up', rough), r = await stand('made up', rough, { pieces: false });
  const holder = new THREE.Group();
  holder.add(r.model.scene);
  const seat = new THREE.Object3D();
  bonesOf(r.model.scene).find((b) => b.name === 'body')!.add(seat);
  const pod = new PeerPod(r.rig, seat), figure = new THREE.Object3D(), eye = new THREE.Vector3(), vel = new THREE.Vector3(), rel = new THREE.Vector3();
  let off = 0, apart = 0, n = 0, rose = [0, 0];
  for (let k = 0; k < 14 * 144; k++) {
    Object.assign(own.input, { throttle: 1, steer: k > 6 * 144 && k < 9 * 144 ? -1 : 0 });
    frame(own, 1 / 144);
    holder.position.copy(own.v.pos);
    own.v.quaternion(holder.quaternion);
    eye.copy(holder.position).add(rel.set(0, 5, -30));
    const l = own.v.body.linvel();
    vel.set(l.x, l.y, l.z);
    assert.ok(pod.begin(holder, eye));
    pod.dt = 1 / 144;
    pod.yaw = (own.race.w * Math.PI) / 180;
    pod.draw(holder, vel, rough);
    holder.updateMatrixWorld(true);
    pod.sit(figure, null);
    off = Math.max(off, figure.position.distanceTo(seat.getWorldPosition(rel)));
    if (k > 8 * 144 && k < 9 * 144) {
      n++;
      rose[0] += own.rig.pieces.now[RIGHT * DRAWN + 1] - own.rig.pieces.now[LEFT * DRAWN + 1];
      rose[1] += r.rig.pieces.now[RIGHT * DRAWN + 1] - r.rig.pieces.now[LEFT * DRAWN + 1];
      apart += Math.abs(own.rig.pieces.now[CAB * DRAWN] - r.rig.pieces.now[CAB * DRAWN]);
    }
  }
  ok(off < 1e-9, 'the pilot sits on the cockpit drawn here, wherever it has swung to');
  ok(rose[0] / n > 1.2 && rose[1] / n > 1.2 && apart / n < 0.5, `and both screens see the same bend: the outer engine ${f2(rose[0] / n)} m over the inner on the rider's, ${f2(rose[1] / n)} on the other, the cockpits ${f2(apart / n)} m apart`);
  // Far off: no ground asked for, the same bend; and beyond that one piece.
  eye.copy(holder.position).add(rel.set(0, 0, PEER_PIECES.near + 50));
  let asked = 0;
  pod.begin(holder, eye);
  pod.draw(holder, vel, () => asked++);
  const moves = r.rig.shown;
  eye.copy(holder.position).add(rel.set(0, 0, PEER_PIECES.far + 1));
  ok(moves && asked === 0 && !pod.begin(holder, eye) && !r.rig.shown, `past ${PEER_PIECES.near} m the ground is not asked for, and past ${PEER_PIECES.far} it is one piece again`);
  tuneRace({ pieces: 'off' });
  ok(!pod.begin(holder, holder.position), 'and with the switch off here it is one piece, whatever the other screen does');
  tuneRace({ pieces: 'on', handling: 'lag' });
  ok(!pod.begin(holder, holder.position), 'as it is without the grip handling');
  tuneRace({ handling: 'grip' });
}

// ---------------------------------------------------------------------------------------------------------------------
console.log('--- nothing made in a frame');
{
  const own = fileURLToPath(new URL('./podPiecesAllocOwn.ts', import.meta.url));
  const answers = [0, 1, 2].map(() => {
    const r = spawnSync(process.execPath, ['--expose-gc', '--experimental-strip-types', '--no-warnings', own], { encoding: 'utf8', maxBuffer: 1 << 20 });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout.trim().split('\n').at(-1)!) as Record<string, number>;
  });
  const least = (k: string): number => Math.min(...answers.map((a) => a[k]));
  ok(least('step') < 2, `a step of the pieces, the ground read beside it: ${least('step').toFixed(2)} bytes`);
  ok(least('joints') < 2, `the joints put back and moved again: ${least('joints').toFixed(2)} bytes a frame`);
  ok(least('peer') < 24, `another player's pod: ${least('peer').toFixed(2)} bytes a frame, its ground known`);
}

// ---------------------------------------------------------------------------------------------------------------------
console.log('--- what only the game hands over');
{
  const read = (f: string): string => readFileSync(new URL(`../../../src/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const garage = read('vehicles/garage.ts'), main = read('main.ts'), peers = read('net/remotePlayers.ts'), player = read('player/player.ts');
  ok(RACE_TUNE.pieces === 'on' && RACE_TUNE.fpCabin === 0.5, 'the pieces are on wherever the grip handling is, and the view from inside takes half of the cockpit\'s turn');
  ok(/measured\?\.shape \?\? boxShape\(bounds\.min, bounds\.max\)/.test(garage) && /attachRace\(v, race\.drive, opts\.race \?\? \{ ground: null \}, sizes\)/.test(garage), '(garage.ts: a pod\'s drive is given the sizes measured from its model, a rigid one\'s its box)');
  ok(garage.indexOf('const measured = this.podOf(def, model, animations);\n    const seat') > garage.indexOf('const engines = this.nozzles.hang(model, def, a.wings.list);\n    // And a pod'), '(garage.ts: measured after its nozzles are hung, with the pod at rest)');
  ok(/drive\.pieces = rig\.pieces;\n\s*hangPieces\(v, rig, gait, \(\) => drive\.inPieces\);/.test(garage) && garage.indexOf('hangPieces(v, rig') > garage.indexOf('= seatPod(v, {'), '(garage.ts: its pieces are hung round its clips, which its seat wired)');
  ok(/riderOnBody\(between, at, turn, riderAt\)/.test(main) && /p: \[n2\(place\.x\), n2\(place\.y\), n2\(place\.z\)\], h: n3\(facing\)/.test(main), '(main.ts: the rider is sent where they sit on the body)');
  ok(/c\.tail = c\.pod \? -race\.grip\.pod\.tail : 0;\n\s*if \(c\.pod\) closeSeatOf\(c, v\.seat\.matrixWorld, v\.group, v\.podRig,/.test(main) && /c\.wheel = cam\.zoomTarget;/.test(main) && /c\.dip = g\.on \? race\.drawnDip : 0;/.test(main), '(main.ts: the close view is told where the pod ends, where its pilot sits and where the wheel stands, and drops between the steps as the hull does)');
  ok(/const pieces = pod !== null && pod\.begin\(rv\.obj, this\.cameraAt\);\n\s*if \(rv\.gait\) rv\.gait\.rises = pieces;/.test(peers) && /pod\.sit\(r\.group, root\);/.test(peers) && /r\.label\.position\.set\(seated\.x, NAME_OVER \+ seated\.y, seated\.z\);/.test(peers), '(remotePlayers.ts: another player\'s pod is stepped round its clips, its pilot seated on it and their name over them)');
  ok(/else if \(this\.mounted\.between\) tmpQ\.copy\(this\.mounted\.group\.quaternion\);/.test(player), '(player.ts: a rider is turned as their hull is drawn)');
}

console.log(`\n${checks} checks passed`);
