// The movement pass, wave 1: the inspector's own frames make nothing (run twelve at once by `inspectAlloc.test.ts`; prints one
// line of JSON). Each part is the game's own code, measured with no collection between, at the harness's own constant:
//  - lines: the feet's channel (`FootIk.drawInto`, over the game's own feet stepped up a staircase on the real Rapier, its rays,
//    its targets and its held feet as they stand mid-flight), the climbing's (`drawClimb` over the game's own ledge hanging on a
//    lip, the limbs' grips and wall and the wall climb's holds) and the pen's own marks, in the world's frame and a room's by turns;
//  - camera: the chase's update with its block test kept (`ThirdPersonCamera.traceOn`), stopped by a wall and clear by turns;
//  - graphs: every value written and a sample into the ring (`GraphRing.push`) with four lines picked;
//  - record: the top-out record's frame (`TopOutRecord.frame`) over the game's own ledge carried through a climb up's crossfade
//    (its `standKeep` a fraction), the stand and the tail after it, the feet's and the follow's own objects read.
//
// The frame is a function of its own reading kept fields, called from a loop kept out of the optimizer (wave 2a's lesson).
import v8 from 'node:v8';
import { PerformanceObserver } from 'node:perf_hooks';
import * as THREE from 'three';
import { Physics, RAPIER, TRIMESH_FLAGS, cleanTrimesh, Group, groups } from '../../../src/core/physics.ts';
import { FootIk } from '../../../src/player/footIk.ts';
import { LOCO_TUNE } from '../../../src/anim/locoTune.ts';
import { DebugLines } from '../../../src/core/debugLines.ts';
import { drawClimb } from '../../../src/player/climbDraw.ts';
import { LimbPlace } from '../../../src/player/limbPlace.ts';
import { ClimbHolds } from '../../../src/player/climbHolds.ts';
import { LedgeHang, LEDGE_HANG, LEDGE_MOVE, LEDGE_NONE } from '../../../src/player/ledge.ts';
import { ClimbCamFollow } from '../../../src/player/climbCam.ts';
import { ThirdPersonCamera } from '../../../src/core/camera.ts';
import { GRAPHS, GRAPH_SOURCES, GRAPH_VALUES } from '../../../src/ui/inspect.ts';
import { TopOutRecord } from '../../../src/player/topOutRecord.ts';
import { glbSkeleton, repoRoot, speciesBodies, targetSkeleton } from './animFixtures.ts';

let scavenges = 0;
new PerformanceObserver((l) => {
  scavenges += l.getEntries().length;
}).observe({ entryTypes: ['gc'] });
const turn = () => new Promise<void>((r) => setImmediate(r));
const young = () => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;

const root = repoRoot(import.meta.url);
const body = speciesBodies(root).find((b) => b.id === 'human_male');
const target = body ? glbSkeleton(body.body) : targetSkeleton();

/** A skeleton the feet can bend (the footIkAllocOwn harness's own). */
function figure(): { root: THREE.Group; rig: { root: THREE.Group; boneNamed(n: string): THREE.Bone | null; restSkeleton(): typeof target; legPose: { restore(): void } | null } } {
  const r = new THREE.Group();
  const inner = new THREE.Group();
  inner.position.fromArray(target.base.p);
  inner.quaternion.fromArray(target.base.q);
  r.add(inner);
  const bones = new Map<string, THREE.Bone>();
  const made: THREE.Bone[] = [];
  target.joints.forEach((j) => {
    const b = new THREE.Bone();
    b.name = j.name;
    b.position.fromArray(j.restP);
    b.quaternion.fromArray(j.restQ);
    made.push(b);
    bones.set(j.name, b);
    (j.parent < 0 ? inner : made[j.parent]).add(b);
  });
  return { root: r, rig: { root: r, boneNamed: (n) => bones.get(n) ?? null, restSkeleton: () => target, legPose: null } };
}
function box(p: Physics, min: number[], max: number[]): void {
  const [x0, y0, z0] = min;
  const [x1, y1, z1] = max;
  const c = cleanTrimesh(new Float32Array([x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]), new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5]))!;
  const d = RAPIER.ColliderDesc.trimesh(c.vertices, c.indices, TRIMESH_FLAGS);
  d.setCollisionGroups(groups(Group.exterior, Group.all));
  p.world.createCollider(d);
}

const p = await Physics.create();
p.world.createCollider(RAPIER.ColliderDesc.cuboid(200, 1, 200).setTranslation(0, -1, 0)).setCollisionGroups(groups(Group.terrain, Group.all));
for (let i = 0; i < 6; i++) box(p, [2 + i * 0.3, 0, -2], [2 + (i + 1) * 0.3, (i + 1) * 0.2, 2]);
p.stepOnce();
const ALL = groups(Group.all, Group.all);

// ---- the state the frames read: the feet stood mid-flight, a ledge hung, the limbs and holds, a camera, a record ----------------
const feet = new FootIk(LOCO_TUNE.ik, () => new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }));
const fig = figure();
for (let k = 0; k < 200; k++) {
  const x = 1.2 + k / 120;
  const y = x < 2 ? 0 : Math.min(6, Math.floor((x - 2) / 0.3) + 1) * 0.2;
  fig.root.position.x = x;
  fig.root.position.y = y;
  fig.root.updateMatrixWorld(true);
  const fi = feet.in;
  fi.dt = 1 / 60;
  fi.on = true;
  fi.stairClip = false;
  fi.px = x;
  fi.py = y;
  fi.pz = 0;
  fi.heading = 1.5707963267948966;
  fi.filter = ALL;
  feet.step(fig.rig as never, p.world, null);
}
const noMaker = (() => {
  throw new Error('no cast in this harness');
}) as never;
const ledge = new LedgeHang({ ray: noMaker, capsule: noMaker, cuboid: noMaker });
const L = ledge as unknown as { phase: number; lip: { ex: number; ey: number; ez: number; nx: number; nz: number }; lineX: number; lineY: number; lineZ: number; lineTx: number; lineTz: number; lineSlope: number; lastLetGo: string; offX: number; offY: number; offZ: number; move: { kind: string; blending: boolean; time: number; blendAt: number } };
L.phase = LEDGE_HANG;
L.lip.ex = 3.1;
L.lip.ey = 2.4;
L.lip.ez = 0.2;
L.lip.nx = 0;
L.lip.nz = -1;
L.lineX = 3.1;
L.lineY = 2.35;
L.lineZ = -0.1;
L.lineTx = 1;
L.lineTz = 0;
L.lineSlope = 0.05;
const limbs = new LimbPlace(null);
limbs.hand.set([2.9, 2.35, -0.1, 3.3, 2.36, -0.1]);
limbs.handW[0] = 1;
limbs.handW[1] = 0.5;
limbs.wall.set([3.1, 1.6, 0.2, 0, 0, -1]);
limbs.wallW = 0.7;
const holds = new ClimbHolds();
holds.at.set([2.9, 2.35, -0.1, 3.3, 2.36, -0.1, 3.0, 1.4, 0.15, 3.2, 1.5, 0.15]);
holds.on[0] = 1;
holds.on[2] = 1;
holds.moving[1] = 1;

/** The frame's state: fields, so nothing crosses a call. */
class Run {
  d = new DebugLines();
  room = new THREE.Matrix4().makeRotationY(0.4).setPosition(10, 2, -4);
  cam = new ThirdPersonCamera(16 / 9);
  target = new THREE.Vector3(0.5, 1.5, 0.5);
  wall = false;
  i = 0;
  rec = new TopOutRecord();
  follow = new ClimbCamFollow();
  bodyAt = new THREE.Vector3(0.5, 0.5, 0.5);
  pelvis = new THREE.Vector3(0.5, 0.5, 0.5);
  eye = new THREE.Vector3(0.5, 0.5, 0.5);
  t = 0.5;
}
const st = new Run();
st.cam.traceOn = true;
const input = { locked: false, mouseDX: 0, mouseDY: 0, wheel: 0, held: () => false, pressedAction: () => false } as never;
// A wall four metres behind the target by turns, else nothing (a whole number of metres: the answer is no number made).
const blocker = (): number | null => (st.wall ? 4 : null);
GRAPHS.pick(0, 0);
GRAPHS.pick(1, 3);
GRAPHS.pick(2, 10);
GRAPHS.pick(3, GRAPH_SOURCES.length - 1);

function lineFrame(): void {
  const s = st;
  const d = s.d;
  s.i++;
  d.clear();
  if ((s.i & 1) === 0) d.frameBy(s.room.elements);
  else d.worldFrame();
  feet.drawInto(d);
  drawClimb(d, ledge, limbs, holds);
  d.worldFrame();
  d.ax = s.target.x;
  d.ay = s.target.y;
  d.az = s.target.z;
  d.r = 0.06;
  d.cross();
}
function lines(n: number): void {
  for (let k = 0; k < n; k++) lineFrame();
}
function camFrame(): void {
  const s = st;
  s.i++;
  s.wall = (s.i & 31) < 12;
  s.target.x = (s.i & 255) * 0.01;
  s.cam.update(input, s.target, blocker);
}
function cams(n: number): void {
  for (let k = 0; k < n; k++) camFrame();
}
function graphFrame(): void {
  const s = st;
  s.i++;
  const V = GRAPH_VALUES;
  for (let k = 0; k < V.length; k++) V[k] = (s.i & 63) * 0.013 + k * 0.1;
  GRAPHS.dt = 1 / 60;
  GRAPHS.push();
}
function graphs(n: number): void {
  for (let k = 0; k < n; k++) graphFrame();
}
/** A climb up of 240 frames (its last 60 the crossfade into the crouch), its stand, and 150 frames after: and again. */
function recFrame(): void {
  const s = st;
  s.i++;
  const f = s.i % 420;
  const m = L.move;
  if (f < 240) {
    L.phase = LEDGE_MOVE;
    m.kind = 'climb';
    m.time = f / 120;
    m.blending = f >= 180;
    m.blendAt = 1.5;
    L.lastLetGo = '';
  } else {
    L.phase = LEDGE_NONE;
    L.lastLetGo = 'climbed up';
  }
  L.offX = (f & 15) * 0.01;
  L.offY = 0.3;
  L.offZ = 0.1;
  s.follow.on = f < 300;
  s.bodyAt.y = f * 0.004;
  s.pelvis.y = f * 0.004 + 0.9;
  s.eye.y = f * 0.004 + 2;
  const R = s.rec;
  R.dt = 1 / 120;
  R.crouch = f >= 180 ? (f - 180) / 240 : 0;
  R.frame(ledge, feet, s.follow, s.bodyAt, s.pelvis, s.eye);
}
function recs(n: number): void {
  for (let k = 0; k < n; k++) recFrame();
}
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(lines)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(cams)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(graphs)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(recs)');

interface Part {
  bytes: number;
  frames: number;
  clean: boolean;
}
async function measure(run: (n: number) => void, window: number): Promise<Part> {
  run(4000);
  let best: Part = { bytes: Number.POSITIVE_INFINITY, frames: window, clean: false };
  for (let tries = 0; tries < 4; tries++) {
    run(240);
    globalThis.gc!({ type: 'minor' } as never);
    await turn();
    await turn();
    const s0 = scavenges;
    const y0 = young();
    run(window);
    const y1 = young();
    await turn();
    await turn();
    if (scavenges === s0 && y1 - y0 < best.bytes) best = { bytes: y1 - y0, frames: window, clean: true };
  }
  return best;
}

const line = await measure(lines, 100000);
const segments = st.d.n;
// The chase's update with its block test kept, and without (what the update makes of its own, whatever the trace).
const cam = await measure(cams, 100000);
const traced = st.cam.traceFrom.x === st.cam.traceFrom.x;
st.cam.traceOn = false;
const camOff = await measure(cams, 100000);
const graph = await measure(graphs, 100000);
const rec = await measure(recs, 100000);
console.log(JSON.stringify({ line, cam, camOff, graph, rec, segments, dropped: st.d.over, traced, recorded: st.rec.done, rows: st.rec.n }));
