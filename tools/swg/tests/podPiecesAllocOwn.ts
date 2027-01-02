// What a pod's pieces make in a frame, in a node process of its own, the engine's answers kept: `podPieces.test.ts` runs this and
// reads the one line of JSON it prints. Not a test itself.
//
// Run: node --expose-gc tools/swg/tests/podPiecesAllocOwn.ts
import * as THREE from 'three';
import { PeerPod } from '../../../src/net/peerPod.ts';
import { SPOT } from '../../../src/vehicles/podPieces.ts';
import { PodRig, measurePod } from '../../../src/vehicles/podRig.ts';
import { tuneRace } from '../../../src/vehicles/raceTune.ts';
import { madeUpPod, type MadeUpTriangle } from './podFixtures.ts';

const gc = (globalThis as { gc?: () => void }).gc;
if (!gc) {
  console.log(JSON.stringify({ skipped: 'run with node --expose-gc' }));
  process.exit(0);
}
tuneRace({ handling: 'grip', pieces: 'on' });
const box = (joint: string, x: number, y: number, z: number, w: number, h: number, l: number): MadeUpTriangle[] => {
  const p = new THREE.BoxGeometry(w, h, l, 2, 2, 4).toNonIndexed().translate(x, y, z).getAttribute('position'), out: MadeUpTriangle[] = [];
  for (let i = 0; i < p.count; i += 3) out.push({ joints: [joint, joint, joint], corners: [0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]) as [number, number, number][] });
  return out;
};
const model = madeUpPod({ triangles: [...box('lft_engine', 2, 1, 1, 1.4, 1.6, 6), ...box('rght_engine', -2, 1, 1, 1.4, 1.6, 6), ...box('body', 0, 1.6, -8, 1.6, 1.2, 2.4)], points: [] }).scene;
const holder = new THREE.Group();
holder.add(model);
const rig = new PodRig(model, measurePod(model)!, { min: [-2.7, 0, -9], max: [2.7, 2.4, 4] }, 1);

/** Bytes a call, past the warming up. */
const bytes = (f: (k: number) => void, n = 20000): number => {
  for (let k = 0; k < 60000; k++) f(k);
  gc();
  const a = process.memoryUsage().heapUsed;
  for (let k = 0; k < n; k++) f(k);
  return (process.memoryUsage().heapUsed - a) / n;
};
const s = rig.pieces;
const i = s.in;
i.ridden = true;
i.y = 1.3;
i.fast = 0.9;
i.power = 1.1;
// The ground read beside the step, as the race drive reads it: no number handed across a call.
const step = bytes((k) => {
  i.ax = 60 * Math.sin(k * 0.01);
  i.turn = 0.9 * Math.sin(k * 0.01);
  i.roll = -i.turn;
  i.x += 0.5;
  if (!s.step(1 / 120)) return;
  const q = s.spots;
  for (let j = 0; j < q.length; j += SPOT) q[j + 2] = 0.2 * Math.sin(q[j] * 0.3) * Math.cos(q[j + 1] * 0.2);
  s.settle();
});
const joints = bytes((k) => {
  s.share = 0.4 + 0.3 * Math.sin(k);
  rig.undo();
  rig.draw();
});
const pod = new PeerPod(rig, new THREE.Object3D());
const eye = new THREE.Vector3(0, 5, -20);
const vel = new THREE.Vector3(0, 0, 80.5);
const ground = (): number => 0;
const turn = new THREE.Euler();
const peer = bytes((k) => {
  turn.set(0, 0, 0.8 * Math.sin(k * 0.01), 'YXZ');
  holder.quaternion.setFromEuler(turn);
  pod.begin(holder, eye);
  pod.dt = 1 / 120;
  pod.yaw = Math.sin(k * 0.01);
  pod.draw(holder, vel, ground);
});
console.log(JSON.stringify({ step, joints, peer }));
