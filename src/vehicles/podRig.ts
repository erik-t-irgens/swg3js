// The pieces of a pod put on its model: how big each is, measured from the model as it is converted, and its joints moved to where
// podPieces.ts has them.
//
// Every skinned pod stands on one skeleton (root > lft_engine > lft_leg > left_foot > body, and the right side's engine, leg and
// foot), with each engine on a joint of its own, the cockpit on `body` and the cables between them tied to both: so the pieces move by
// moving joints, and nothing is cut, converted or drawn anew. Two things about that skeleton shape what is here. It is a chain, and
// the cockpit hangs at the end of the left engine's arm, so every joint is first worked out in the pod's own frame as its clip has it,
// moved there by its piece, and only then written back through the joint above it. And which joint carries an engine differs: Anakin's
// and Sebulba's are on `engine` with the cables' middle on `leg`, the others' on `leg`, so it is asked of the triangles.
//
// The cables run from one piece to the next. What carries their middle is laid along the line between their two ends wherever those
// now are, so a cable stays straight and stays on at both ends.
//
// The joints are put back as the pod's clip has them before the clip is stepped again (`undo`): three writes a joint only when its
// clip moves it, so a turn of ours left on one would be taken for the clip's own. With the pieces off nothing is touched at all.
//
// No browser API and no value import but three and the pods' own modules, so the node test loads it. `measurePod` is spawn-time
// work; `undo` and `draw` make nothing.
import * as THREE from 'three';
import { heaviestJoint } from './podHybrid.ts';
import { BASED, DRAWN, PodPieces, drawnPieces } from './podPieces.ts';
import { POD_COCKPIT_JOINT, type PodGait } from './podSeat.ts';
import { CAB, CABIN_REACH, ENGINE_REACH, LEFT, RIGHT, UNDER_LEAN, UNDER_ROWS, UNDER_SPOTS, UNDER_WAYS, type PodPart, type PodShape } from './podShape.ts';

/** The joints of each side, from the one that may carry the engine down. */
const ARMS = [
  ['lft_engine', 'lft_leg', 'left_foot'],
  ['rght_engine', 'rght_leg', 'rght_foot'],
] as const;

/** A converted pod as its pieces are read off it: its sizes, which joint carries each engine, and where each cable is tied. */
export interface MeasuredPod {
  shape: PodShape;
  engines: readonly [string, string];
  /** Each piece's middle, and each cable's two ends (the engine's, then the cockpit's), in the frame of the joint it rides. */
  middles: readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  ties: readonly (readonly [THREE.Vector3, THREE.Vector3])[];
  /** How each piece's joint stood in the pod's frame when it was measured. */
  turns: readonly [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion];
}

/** The clip a pod is measured in: its run, which is how it is driven; null for one with none, which is measured at rest. */
function measuringClip(clips: readonly THREE.AnimationClip[]): THREE.AnimationClip | null {
  return clips.find((c) => c.name === 'run') ?? clips.find((c) => c.name === 'loop_stand:speed2') ?? null;
}

/**
 * A pod's pieces measured from its model, as the garage has framed it (the pod's frame is its parent's), in its run's first frame where
 * it has one: every triangle wholly on an engine's joint is that engine, every one on `body` the cockpit, and those between two joints
 * the cables. Null for a model that is no pod on the pods' skeleton (the FG 8T8 is one rigid piece).
 */
export function measurePod(model: THREE.Object3D, clips: readonly THREE.AnimationClip[] = []): MeasuredPod | null {
  const clip = measuringClip(clips);
  if (!clip) return measured(model);
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(clip).play();
  mixer.update(0);
  const out = measured(model);
  mixer.stopAllAction();
  mixer.uncacheRoot(model);
  model.updateMatrixWorld(true);
  return out;
}

function measured(model: THREE.Object3D): MeasuredPod | null {
  model.updateWorldMatrix(true, true);
  const inverse = new THREE.Matrix4();
  if (model.parent) inverse.copy(model.parent.matrixWorld).invert();
  const joints = new Map<string, THREE.Object3D>();
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone && !joints.has(o.name)) joints.set(o.name, o);
  });
  // The corners of every triangle by the joint that carries all of it, and the ends of every one that lies between two.
  const whole = new Map<string, number[]>();
  const between = new Map<string, number[]>();
  const v = new THREE.Vector3();
  const rel = new THREE.Matrix4();
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || !m.visible) return;
    const { skinIndex, skinWeight, position } = m.geometry.attributes;
    const index = m.geometry.index, bones = m.skeleton.bones;
    rel.multiplyMatrices(inverse, m.matrixWorld);
    const count = index ? index.count : position.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const at = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      const on = at.map((c) => bones[heaviestJoint(skinIndex, skinWeight, c)]?.name ?? '');
      const one = on[0] === on[1] && on[1] === on[2];
      for (let k = 0; k < 3; k++) {
        m.getVertexPosition(at[k], v).applyMatrix4(rel);
        const list = one ? whole : between;
        const key = on[k];
        if (!list.has(key)) list.set(key, []);
        list.get(key)!.push(v.x, v.y, v.z);
      }
    }
  });
  const of = (name: string): number => whole.get(name)?.length ?? 0;
  const engines = ARMS.map((arm) => (of(arm[1]) > of(arm[0]) ? arm[1] : arm[0])) as unknown as [string, string];
  const names = [engines[LEFT], engines[RIGHT], POD_COCKPIT_JOINT];
  // (A handful of triangles is a fitting and no engine.)
  if (names.some((n) => of(n) < 9 * 12 || !joints.has(n)) || !joints.has('root')) return null;
  const parts = names.map((n, k) => partOf(whole.get(n)!, k === CAB ? CABIN_REACH : ENGINE_REACH)) as [PodPart, PodPart, PodPart];
  const rear = Math.min(parts[LEFT].z - parts[LEFT].long, parts[RIGHT].z - parts[RIGHT].long), fore = parts[CAB].z + parts[CAB].long;
  const shape: PodShape = {
    parts,
    nose: Math.max(...parts.map((p) => p.z + p.long)),
    tail: Math.min(...parts.map((p) => p.z - p.long)),
    cabFrom: (rear + fore) / 2,
  };
  const frames = names.map((n) => new THREE.Matrix4().multiplyMatrices(inverse, joints.get(n)!.matrixWorld));
  const inFrame = frames.map((m) => m.clone().invert());
  const middles = parts.map((p, k) => new THREE.Vector3(p.x, p.y, p.z).applyMatrix4(inFrame[k]));
  const turns = frames.map((m) => new THREE.Quaternion().setFromRotationMatrix(m));
  // Each side's cables: where they come off the engine and where they go into the cockpit, the middle of their corners there.
  const ties = ARMS.map((arm, k) => {
    const side = k === LEFT ? 1 : -1, part = parts[k], engineAt = arm.indexOf(engines[k] as never);
    const mean = (list: readonly number[][], else_: THREE.Vector3): THREE.Vector3 => {
      const m = new THREE.Vector3();
      let n = 0;
      for (const l of list) for (let i = 0; i < l.length; i += 3) {
        if (l[i] * side <= 0) continue;
        m.add(v.set(l[i], l[i + 1], l[i + 2]));
        n++;
      }
      return n ? m.divideScalar(n) : else_;
    };
    const near = arm.slice(0, engineAt + 1).map((n) => between.get(n) ?? []);
    const from = mean(near, new THREE.Vector3(part.x, part.y, part.z - part.long));
    const to = mean([between.get(POD_COCKPIT_JOINT) ?? []], new THREE.Vector3(0, parts[CAB].y, fore));
    return [from.applyMatrix4(inFrame[k]), to.applyMatrix4(inFrame[CAB])] as const;
  });
  return { shape, engines, middles: middles as [THREE.Vector3, THREE.Vector3, THREE.Vector3], ties, turns: turns as [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion] };
}

/** One piece from the corners of its triangles: its box, and its lowest corner for every way it may be rolled, in each fifth of its length and on either tip. */
function partOf(p: readonly number[], reach: number): PodPart {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) {
    const c = i % 3;
    if (p[i] < min[c]) min[c] = p[i];
    if (p[i] > max[c]) max[c] = p[i];
  }
  const x = (min[0] + max[0]) / 2, y = (min[1] + max[1]) / 2, z = (min[2] + max[2]) / 2;
  const high = (max[1] - min[1]) / 2, long = (max[2] - min[2]) / 2;
  const under = new Float64Array(UNDER_SPOTS * UNDER_WAYS * 3);
  const low = new Float64Array(UNDER_SPOTS * UNDER_WAYS).fill(Infinity);
  const keep = (q: number, h: number, i: number): void => {
    if (h >= low[q]) return;
    low[q] = h;
    under[q * 3] = p[i] - x;
    under[q * 3 + 1] = p[i + 1] - y;
    under[q * 3 + 2] = p[i + 2] - z;
  };
  const steep = Math.tan(UNDER_LEAN);
  for (let j = 0; j < UNDER_ROWS; j++) for (let w = 0; w < UNDER_WAYS; w++) {
    // (A fifth with nothing in it is asked at its middle, as low as the whole.)
    under[(j * UNDER_WAYS + w) * 3 + 1] = -high;
    under[(j * UNDER_WAYS + w) * 3 + 2] = ((j - 1) * 2 * long) / UNDER_ROWS;
  }
  for (let i = 0; i < p.length; i += 3) {
    const j = Math.max(0, Math.min(UNDER_ROWS - 1, Math.floor(((p[i + 2] - min[2]) / Math.max(1e-6, 2 * long)) * UNDER_ROWS)));
    for (let w = 0; w < UNDER_WAYS; w++) {
      const a = ((w - 18) * 5 * Math.PI) / 180, h = (p[i] - x) * Math.sin(a) + (p[i + 1] - y) * Math.cos(a), ahead = (p[i + 2] - z) * steep;
      keep(j * UNDER_WAYS + w, h, i);
      keep(UNDER_ROWS * UNDER_WAYS + w, h + ahead, i);
      keep((UNDER_ROWS + 1) * UNDER_WAYS + w, h - ahead, i);
    }
  }
  return { x, y, z, wide: (max[0] - min[0]) / 2, high, long, reach: long * reach, under };
}

// --- places and turns in flat arrays: seven numbers each (x, y, z, then the turn x, y, z, w), so that no number crosses a call ---------
/** `out[o]` = `a[i]` after `b[j]`: a place and turn `b` in the frame of `a`. */
function after(out: Float64Array, o: number, a: Float64Array, i: number, b: Float64Array, j: number): void {
  const qx = a[i + 3], qy = a[i + 4], qz = a[i + 5], qw = a[i + 6], x = b[j], y = b[j + 1], z = b[j + 2];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  const bx = b[j + 3], by = b[j + 4], bz = b[j + 5], bw = b[j + 6];
  out[o] = a[i] + x + qw * tx + (qy * tz - qz * ty);
  out[o + 1] = a[i + 1] + y + qw * ty + (qz * tx - qx * tz);
  out[o + 2] = a[i + 2] + z + qw * tz + (qx * ty - qy * tx);
  out[o + 3] = qw * bx + qx * bw + qy * bz - qz * by;
  out[o + 4] = qw * by - qx * bz + qy * bw + qz * bx;
  out[o + 5] = qw * bz + qx * by - qy * bx + qz * bw;
  out[o + 6] = qw * bw - qx * bx - qy * by - qz * bz;
}
/** `out[o]` = `b[j]` seen from `a[i]`: the place and turn that `after` would put back. */
function within(out: Float64Array, o: number, a: Float64Array, i: number, b: Float64Array, j: number): void {
  const qx = -a[i + 3], qy = -a[i + 4], qz = -a[i + 5], qw = a[i + 6], x = b[j] - a[i], y = b[j + 1] - a[i + 1], z = b[j + 2] - a[i + 2];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  const bx = b[j + 3], by = b[j + 4], bz = b[j + 5], bw = b[j + 6];
  out[o] = x + qw * tx + (qy * tz - qz * ty);
  out[o + 1] = y + qw * ty + (qz * tx - qx * tz);
  out[o + 2] = z + qw * tz + (qx * ty - qy * tx);
  out[o + 3] = qw * bx + qx * bw + qy * bz - qz * by;
  out[o + 4] = qw * by - qx * bz + qy * bw + qz * bx;
  out[o + 5] = qw * bz + qx * by - qy * bx + qz * bw;
  out[o + 6] = qw * bw - qx * bx - qy * by - qz * bz;
}
const POSE = 7;

/** What moves a joint: the left engine, the right, the cockpit, the left cables, the right, or both engines alike (the joint they all hang from). */
const CABLES = 3, BOTH = 5, MOVERS = 6;

/** A pod's pieces on its own model: the joints moved to where they are, and put back. */
export class PodRig {
  readonly pieces: PodPieces;
  readonly pod: MeasuredPod;
  /** The pod's box as the garage framed it, which the drive raises in a bend. */
  readonly bounds: { readonly min: readonly number[]; readonly max: readonly number[] };
  /** Whether the joints are moved now. */
  shown = false;
  private readonly bones: THREE.Bone[] = [];
  private readonly above: number[] = [];
  private readonly mover: number[] = [];
  private readonly engineAt: [number, number, number];
  /** What stands between the pod's frame and its topmost joint: the model's own place, as the garage framed it. */
  private readonly top = new Float64Array(POSE);
  /** Each joint as the clip has it, against the joint above it; the same in the pod's frame; and there as its piece moves it. */
  private readonly own: Float64Array;
  private readonly clip: Float64Array;
  private readonly moved: Float64Array;
  private readonly local = new Float64Array(POSE);
  /** What each mover does to the pod's frame: a place and turn, so that a joint moved is `after` it. */
  private readonly moves = new Float64Array(MOVERS * POSE);
  private readonly drawn = new Float64Array(3 * DRAWN);
  private readonly before = new Float64Array(3 * DRAWN);
  /** Half of each piece's length (m). */
  private readonly longs: Float64Array;
  /** How far the pieces moved against the pod in the last frame drawn (m). */
  readonly stirred = new Float64Array(1);
  private readonly middles = new Float64Array(3 * POSE);
  private readonly ties = new Float64Array(4 * POSE);
  private readonly turned = new Float64Array(3 * POSE);
  private readonly tmp = new Float64Array(6 * POSE);

  /** `model` framed and hung under the pod's own frame already, its joints as they rest or as a clip has them. */
  constructor(model: THREE.Object3D, pod: MeasuredPod, bounds: PodRig['bounds'], seed = 0) {
    this.pod = pod;
    this.bounds = bounds;
    this.pieces = new PodPieces(pod.shape, seed);
    this.longs = Float64Array.from(pod.shape.parts, (p) => p?.long ?? 0);
    const index = new Map<THREE.Object3D, number>();
    model.traverse((o) => {
      if (!(o as THREE.Bone).isBone) return;
      const up = o.parent ? index.get(o.parent) : undefined;
      // (Only the pods' own skeleton: one tree of joints, each under another but the first.)
      if (up === undefined && this.bones.length) return;
      index.set(o, this.bones.length);
      this.bones.push(o as THREE.Bone);
      this.above.push(up ?? -1);
      this.mover.push(moverOf(o.name, pod.engines));
    });
    const n = this.bones.length;
    this.own = new Float64Array(n * POSE);
    this.clip = new Float64Array(n * POSE);
    this.moved = new Float64Array(n * POSE);
    const at = (name: string): number => this.bones.findIndex((b) => b.name === name);
    this.engineAt = [at(pod.engines[LEFT]), at(pod.engines[RIGHT]), at(POD_COCKPIT_JOINT)];
    // From the topmost joint's parent up to the pod's frame.
    const m = new THREE.Matrix4();
    const step = new THREE.Matrix4();
    for (let o = this.bones[0]?.parent ?? null; o && o !== model.parent; o = o.parent) m.premultiply(step.compose(o.position, o.quaternion, o.scale));
    const p = new THREE.Vector3(), q = new THREE.Quaternion();
    m.decompose(p, q, new THREE.Vector3());
    p.toArray(this.top, 0);
    q.toArray(this.top, 3);
    for (let k = 0; k < 3; k++) {
      pod.middles[k].toArray(this.middles, k * POSE);
      this.middles[k * POSE + 6] = 1;
      // How its joint stood when it was measured, the other way about: what the clip has turned it since is this after its turn now.
      const t = pod.turns[k];
      this.turned[k * POSE + 3] = -t.x;
      this.turned[k * POSE + 4] = -t.y;
      this.turned[k * POSE + 5] = -t.z;
      this.turned[k * POSE + 6] = t.w;
    }
    pod.ties.forEach((tie, k) => tie.forEach((v, e) => {
      v.toArray(this.ties, (k * 2 + e) * POSE);
      this.ties[(k * 2 + e) * POSE + 6] = 1;
    }));
    for (let k = 0; k < MOVERS; k++) this.moves[k * POSE + 6] = 1;
    // Where the pieces are now, for the first step that asks the ground about them.
    this.draw();
    this.undo();
  }

  /** The joints put back as the pod's own clip left them, before it is stepped again. */
  undo(): void {
    if (!this.shown) return;
    this.shown = false;
    for (let i = 0; i < this.bones.length; i++) {
      this.bones[i].position.fromArray(this.own, i * POSE);
      this.bones[i].quaternion.fromArray(this.own, i * POSE + 3);
    }
  }

  /** The joints moved to where the pieces are drawn, over the clip's pose as it now stands (`undo` and the clip's own step before). */
  draw(): void {
    const { bones, own, clip, moved, top, above } = this;
    for (let i = 0; i < bones.length; i++) {
      bones[i].position.toArray(own, i * POSE);
      bones[i].quaternion.toArray(own, i * POSE + 3);
      if (above[i] < 0) after(clip, i * POSE, top, 0, own, i * POSE);
      else after(clip, i * POSE, clip, above[i] * POSE, own, i * POSE);
    }
    this.based();
    this.before.set(this.drawn);
    drawnPieces(this.pieces, this.drawn);
    this.stirs();
    this.lay();
    for (let i = 0; i < bones.length; i++) {
      after(moved, i * POSE, this.moves, this.mover[i] * POSE, clip, i * POSE);
      if (above[i] < 0) within(this.local, 0, top, 0, moved, i * POSE);
      else within(this.local, 0, moved, above[i] * POSE, moved, i * POSE);
      bones[i].position.fromArray(this.local, 0);
      bones[i].quaternion.fromArray(this.local, 3);
    }
    this.shown = true;
  }

  /** How far the piece that moved the most has moved against the pod since it was last drawn, turned ends and all: its shade is drawn again by it. */
  private stirs(): void {
    const a = this.before, b = this.drawn, most = this.stirred;
    most[0] = 0;
    for (let k = 0; k < 3; k++) {
      const o = k * DRAWN, x = b[o] - a[o], y = b[o + 1] - a[o + 1], z = b[o + 2] - a[o + 2];
      const turned = Math.abs(b[o + 3] - a[o + 3]) + Math.abs(b[o + 4] - a[o + 4]) + Math.abs(b[o + 5] - a[o + 5]);
      const far = Math.sqrt(x * x + y * y + z * z) + turned * this.longs[k];
      if (far > most[0]) most[0] = far;
    }
  }

  /** Where the clip has each piece, for the next step's reckoning with the ground. */
  private based(): void {
    const b = this.pieces.base, t = this.tmp;
    for (let k = 0; k < 3; k++) {
      after(t, 0, this.clip, this.engineAt[k] * POSE, this.middles, k * POSE);
      b[k * BASED] = t[0];
      b[k * BASED + 1] = t[1];
      b[k * BASED + 2] = t[2];
      after(t, 0, this.clip, this.engineAt[k] * POSE, this.turned, k * POSE);
      const x = t[3], y = t[4], z = t[5], w = t[6];
      b[k * BASED + 3] = Math.asin(Math.max(-1, Math.min(1, 2 * (y * z - w * x))));
      b[k * BASED + 4] = Math.asin(Math.max(-1, Math.min(1, 2 * (x * y + w * z))));
    }
  }

  /** What each mover does to the pod's frame, from the pieces as they are drawn. */
  private lay(): void {
    const d = this.drawn, b = this.pieces.base, m = this.moves, t = this.tmp;
    for (let k = 0; k < 3; k++) {
      const a = k * DRAWN, o = k * POSE, cx = b[k * BASED], cy = b[k * BASED + 1], cz = b[k * BASED + 2];
      // Nose up, nose left and left side up, in the order the hull's own are taken (YXZ).
      const ex = -d[a + 3] / 2, ey = d[a + 4] / 2, ez = d[a + 5] / 2;
      const c1 = Math.cos(ex), s1 = Math.sin(ex), c2 = Math.cos(ey), s2 = Math.sin(ey), c3 = Math.cos(ez), s3 = Math.sin(ez);
      m[o] = 0;
      m[o + 1] = 0;
      m[o + 2] = 0;
      m[o + 3] = s1 * c2 * c3 + c1 * s2 * s3;
      m[o + 4] = c1 * s2 * c3 - s1 * c2 * s3;
      m[o + 5] = c1 * c2 * s3 - s1 * s2 * c3;
      m[o + 6] = c1 * c2 * c3 + s1 * s2 * s3;
      // About its own middle: the middle turned from the pod's frame, and taken back to where it is to be.
      t[0] = cx;
      t[1] = cy;
      t[2] = cz;
      t[3] = t[4] = t[5] = 0;
      t[6] = 1;
      after(t, POSE, m, o, t, 0);
      m[o] = cx + d[a] - t[POSE];
      m[o + 1] = cy + d[a + 1] - t[POSE + 1];
      m[o + 2] = cz + d[a + 2] - t[POSE + 2];
    }
    for (let k = 0; k < 2; k++) this.cable(k);
    const o = BOTH * POSE;
    for (let c = 0; c < 3; c++) m[o + c] = (d[LEFT * DRAWN + c] + d[RIGHT * DRAWN + c]) / 2;
  }

  /** A side's cables laid along the line between where their two ends now are. */
  private cable(k: number): void {
    const t = this.tmp, m = this.moves, o = (CABLES + k) * POSE;
    // Their ends as the clip has them, then as the two pieces carry them.
    after(t, 0, this.clip, this.engineAt[k] * POSE, this.ties, k * 2 * POSE);
    after(t, POSE, this.clip, this.engineAt[CAB] * POSE, this.ties, (k * 2 + 1) * POSE);
    after(t, 2 * POSE, m, k * POSE, t, 0);
    after(t, 3 * POSE, m, CAB * POSE, t, POSE);
    const P = POSE, ax = t[P] - t[0], ay = t[P + 1] - t[1], az = t[P + 2] - t[2];
    const bx = t[3 * P] - t[2 * P], by = t[3 * P + 1] - t[2 * P + 1], bz = t[3 * P + 2] - t[2 * P + 2];
    // The shortest turn from the one line to the other.
    const a = Math.sqrt(ax * ax + ay * ay + az * az), b = Math.sqrt(bx * bx + by * by + bz * bz);
    let qx = ay * bz - az * by, qy = az * bx - ax * bz, qz = ax * by - ay * bx, qw = a * b + ax * bx + ay * by + az * bz;
    const l = Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw);
    if (l > 1e-9) {
      qx /= l;
      qy /= l;
      qz /= l;
      qw /= l;
    } else {
      qx = qy = qz = 0;
      qw = 1;
    }
    m[o] = m[o + 1] = m[o + 2] = 0;
    m[o + 3] = qx;
    m[o + 4] = qy;
    m[o + 5] = qz;
    m[o + 6] = qw;
    // The middle of the one line onto the middle of the other.
    const s = 4 * P;
    for (let c = 0; c < 3; c++) t[s + c] = (t[c] + t[P + c]) / 2;
    t[s + 3] = t[s + 4] = t[s + 5] = 0;
    t[s + 6] = 1;
    after(t, 5 * P, m, o, t, s);
    for (let c = 0; c < 3; c++) m[o + c] = (t[2 * P + c] + t[3 * P + c]) / 2 - t[5 * P + c];
  }

  /** A place in the pod's frame that rides the cockpit, as it would be were the cockpit in its place: what the other players are sent of the pilot. Written into `at`. */
  unswung(at: THREE.Vector3): THREE.Vector3 {
    if (!this.shown) return at;
    const t = this.tmp;
    at.toArray(t, 0);
    t[3] = t[4] = t[5] = 0;
    t[6] = 1;
    within(t, POSE, this.moves, CAB * POSE, t, 0);
    return at.fromArray(t, POSE);
  }

  /** `share` of the cockpit's own turn against the hull, over `turn`: what the view from the cockpit takes of its swinging. Written into `turn`. */
  cabinTurn(turn: THREE.Quaternion, share: number): THREE.Quaternion {
    if (!this.shown || share === 0) return turn;
    const a = CAB * DRAWN, d = this.drawn;
    return turn.multiply(cabinQ.setFromEuler(cabinE.set(-d[a + 3] * share, d[a + 4] * share, d[a + 5] * share, 'YXZ')));
  }
}
/** How much further than its box a pod's pieces may stand (m): what the sun's shade allows a pod in pieces. */
export const PIECES_REACH = 2.5;

/** What a pod's pieces are hung on: a Vehicle satisfies it, and the node test passes a plain object. */
export interface PiecesTarget<T, D> {
  onUpdate: ((dt: number, self: T, drive: D) => void) | null;
  podRig: PodRig | null;
  swing: number;
  stir: number;
}
/**
 * The pieces hung on a pod that is driven, round whatever its update does already, its clips' step among it: the joints put back before
 * that and moved again after it, while `on` says so. With it saying no the joints are the clip's, or at rest, as if there were no pieces.
 */
export function hangPieces<T, D>(target: PiecesTarget<T, D>, rig: PodRig, gait: PodGait | null, on: () => boolean): void {
  const before = target.onUpdate;
  target.podRig = rig;
  // (A fraction first, so the hull's own shape is the one it keeps.)
  target.stir = 0.5;
  target.stir = 0;
  target.onUpdate = (dt, self, drive) => {
    const live = on();
    rig.undo();
    if (gait) gait.rises = live;
    before?.(dt, self, drive);
    if (live) rig.draw();
    target.swing = live ? PIECES_REACH : 0;
    target.stir = live ? rig.stirred[0] : 0;
  };
}

const cabinQ = new THREE.Quaternion();
const cabinE = new THREE.Euler();

/** Which piece moves a joint, by its name and by which joints carry the engines. */
function moverOf(name: string, engines: readonly [string, string]): number {
  if (name === POD_COCKPIT_JOINT) return CAB;
  for (const k of [LEFT, RIGHT]) {
    const arm = ARMS[k] as readonly string[], i = arm.indexOf(name);
    if (i >= 0) return i <= arm.indexOf(engines[k]) ? k : CABLES + k;
  }
  return BOTH;
}
