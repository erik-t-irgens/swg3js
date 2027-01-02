// Another player's pod in its three pieces (src/vehicles/podPieces.ts), worked out here from what is already sent of it.
//
// Nothing of the pieces goes on the wire: each screen hangs them on springs of its own and pushes them by the speed, the turn and the
// bank the picture is drawn with, so the two screens see the same pod doing the same things, never the same wobble. The pilot is
// therefore seated on the cockpit drawn here (`sit`) and not where their own game had them: that place is sent without the swing of the
// cockpit there (`PodRig.unswung`), for a browser that draws the pod in one piece.
//
// It steps on a clock of its own, sixty times a second as the rider's own game does, and is drawn between two steps by the same rule,
// whatever this screen's frame rate. Far off the springs and the ground are left out (`PodPieces.stepFar`), and further still the whole.
//
// Nothing here makes anything in a frame.
import * as THREE from 'three';
import { KeptGround } from '../core/keptRecords.ts';
import { SPOT, boxLift, type BoxLift } from '../vehicles/podPieces.ts';
import type { PodRig } from '../vehicles/podRig.ts';
import { GRIP_DT, GRIP_STEPS } from '../vehicles/gripDrive.ts';
import { RACE_BASE, RACE_TUNE } from '../vehicles/raceTune.ts';

/** This world's ground at the record's `x`, `z`, into its `y`: NaN where it isn't known. (Through a record, since a number handed to the world and back is a number made, and a pod asks two dozen times a step.) */
export type GroundUnder = (q: KeptGround) => void;

/** From how near a pod's pieces are worked out whole, and from how near at all (m): past that it is a pod in one piece, a few pixels high. */
export const PEER_PIECES = { near: 220, far: 900 };
/** A pod's plain top on stock parts as the pieces reckon with it (m/s), how high it rides, and its bank in the hardest turn (rad). */
const TOP = 100;
const STEP = GRIP_DT * GRIP_STEPS;
/** The most steps caught up with after a frame that took too long. */
const MOST = 6;

const nose = new THREE.Vector3();
const side = new THREE.Vector3();
const inverse = new THREE.Quaternion();

/** Whether pods are drawn in their pieces on this screen: with the grip handling, and with the switch. */
function piecesDrawn(): boolean {
  return RACE_TUNE.on && RACE_TUNE.handling === 'grip' && RACE_TUNE.pieces === 'on';
}

export class PeerPod {
  readonly rig: PodRig;
  /** The pilot's seat, hung on the cockpit's joint. */
  readonly seat: THREE.Object3D;
  /** What of it is drawn now: nothing of ours, or the pieces. */
  on = false;
  /** The frame's step (s) and how fast the picture turns (rad/s), written before `draw`. */
  dt = 0.5;
  yaw = 0.5;
  private far = 0.5;
  private behind = 0.5;
  private steps = 1;
  /** The speed along its nose and its rise, eased from one message to the next: how they change is what pushes the pieces. */
  private goes = 0.5;
  private rises = 0.5;
  private slopeX = 0.5;
  private readonly lifted: BoxLift = { roll: 0.5, ride: 0.5, out: 0.5 };
  private readonly under = new KeptGround();

  constructor(rig: PodRig, seat: THREE.Object3D) {
    this.rig = rig;
    this.seat = seat;
    this.behind = this.goes = this.rises = this.slopeX = 0;
  }

  /** Before its clips are stepped: the joints as they left them. Whether its pieces are to be drawn this frame, seen from `eye`. */
  begin(obj: THREE.Object3D, eye: THREE.Vector3): boolean {
    this.rig.undo();
    const x = obj.position.x - eye.x, y = obj.position.y - eye.y, z = obj.position.z - eye.z;
    this.far = Math.sqrt(x * x + y * y + z * z);
    const on = piecesDrawn() && this.far < PEER_PIECES.far;
    if (on && !this.on) {
      this.rig.pieces.still();
      this.behind = 0;
      this.steps = 1;
      this.goes = this.rises = this.slopeX = 0;
    }
    this.on = on;
    return on;
  }

  /**
   * After its clips: its pieces stepped by how the picture stands and goes (`vel` over the ground, `yaw`, `dt`), and drawn. `ground` is
   * this world's.
   */
  draw(obj: THREE.Object3D, vel: THREE.Vector3, ground: GroundUnder | null): void {
    const dt = this.dt;
    const s = this.rig.pieces;
    const i = s.in;
    const q = obj.quaternion;
    nose.set(0, 0, 1).applyQuaternion(q);
    side.set(1, 0, 0).applyQuaternion(q);
    i.heading = Math.atan2(nose.x, nose.z);
    i.pitch = Math.asin(Math.max(-1, Math.min(1, nose.y)));
    i.roll = Math.asin(Math.max(-1, Math.min(1, side.y / Math.max(0.05, Math.cos(i.pitch)))));
    i.x = obj.position.x;
    i.y = obj.position.y;
    i.z = obj.position.z;
    const level = Math.max(0.05, Math.sqrt(nose.x * nose.x + nose.z * nose.z));
    const speed = (vel.x * nose.x + vel.z * nose.z) / level;
    i.ridden = true;
    i.speed = speed;
    i.fast = Math.min(1, Math.abs(speed) / TOP);
    i.power = Math.abs(speed) < 1 ? 0 : 0.35 + 0.65 * i.fast;
    i.ax = this.yaw * speed;
    i.near = null;
    i.nears = 0;
    const base = RACE_BASE.podracer;
    const l = this.lifted;
    l.roll = i.roll;
    l.ride = base.ride;
    boxLift(this.rig.bounds, l);
    i.box = l.out;
    const low = i.y - l.out;
    i.plane = low - base.ride;
    i.slopeZ = Math.tan(i.pitch);
    i.aloft = 0;
    const whole = this.far < PEER_PIECES.near && ground !== null;
    if (whole) {
      // How the ground lies across it: what of its roll is not its bank.
      const ch = Math.cos(i.heading), sh = Math.sin(i.heading), at = this.under;
      at.x = i.x + ch * 3;
      at.z = i.z - sh * 3;
      ground(at);
      const a = at.y;
      at.x = i.x - ch * 3;
      at.z = i.z + sh * 3;
      ground(at);
      const b = at.y;
      at.x = i.x;
      at.z = i.z;
      ground(at);
      const under = at.y;
      if (Number.isFinite(a) && Number.isFinite(b)) this.slopeX += (Math.max(-0.6, Math.min(0.6, (a - b) / 6)) - this.slopeX) * (1 - Math.exp(-dt / 0.15));
      if (Number.isFinite(under)) i.aloft = (low - under - 2) / 2;
    }
    i.slopeX = this.slopeX;
    i.bank = i.roll - Math.atan(this.slopeX);
    i.turn = Math.max(-1.1, Math.min(1.1, -i.bank / ((base.bankMax * Math.PI) / 180)));
    // As many of its own steps as have come round, the last of them drawn by the share of it that has passed.
    this.behind += dt;
    let n = Math.floor(this.behind / STEP + 1e-9);
    this.behind -= n * STEP;
    n = Math.min(n, MOST);
    if (n > 0) {
      s.mark();
      this.steps = n;
      for (let k = 0; k < n; k++) {
        const ease = 1 - Math.exp(-STEP / 0.1);
        const gain = (speed - this.goes) * ease, lift = (vel.y - this.rises) * ease;
        this.goes += gain;
        this.rises += lift;
        i.az = gain / STEP;
        i.ay = lift / STEP;
        for (let h = 0; h < GRIP_STEPS; h++) {
          if (!whole) s.stepFar(GRIP_DT);
          else if (s.step(GRIP_DT)) {
            const spots = s.spots, at = this.under;
            for (let j = 0; j < spots.length; j += SPOT) {
              at.x = spots[j];
              at.z = spots[j + 1];
              ground(at);
              spots[j + 2] = Number.isFinite(at.y) ? at.y : spots[j + 4];
            }
            s.settle();
          }
        }
      }
    }
    s.share = Math.max(0, Math.min(1, (this.steps - 1 + this.behind / STEP) / this.steps));
    this.rig.draw();
  }

  /**
   * The pilot's figure on the seat of the cockpit as it is drawn here: `root` is where their riding clip puts their pelvis off the
   * figure's own place, as the rider's own game takes it off.
   */
  sit(figure: THREE.Object3D, root: THREE.Vector3 | null): void {
    this.seat.updateWorldMatrix(true, false);
    this.seat.matrixWorld.decompose(figure.position, figure.quaternion, side);
    if (root) figure.position.sub(nose.copy(root).applyQuaternion(figure.quaternion));
  }
}

/** A pod, or anything else drawn between the physics' steps, as a rider's place on it is sent. */
export interface DrawnHull {
  readonly group: THREE.Object3D;
  readonly pos: THREE.Vector3;
  readonly podRig: PodRig | null;
}
/**
 * Where a rider drawn on a hull sits on its body, which is what is sent of both: the hull is drawn up to a step behind its body, so the
 * place the rider is drawn at, sent beside the body's, had them slide to and fro along it on every other screen. And a pod's rider
 * without the swing of the cockpit here. `turn` is the body's own.
 */
export function riderOnBody(v: DrawnHull, drawn: THREE.Vector3, turn: THREE.Quaternion, out: THREE.Vector3): THREE.Vector3 {
  inverse.copy(v.group.quaternion).invert();
  out.copy(drawn).sub(v.group.position).applyQuaternion(inverse);
  if (v.podRig) v.podRig.unswung(out);
  return out.applyQuaternion(turn).add(v.pos);
}
