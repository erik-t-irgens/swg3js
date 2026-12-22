// What the movement tools' lines (src/ui/moveLines.ts) and graphs (src/ui/moveGraphs.ts) look at: one read a frame of the body,
// the ledges, the feet, the limbs, the camera and the drawn joints into kept arrays, after the picture is drawn and only while
// one of them is on. The joints come off the very matrices that made the picture, so a mark on an ankle is on the ankle he sees.
//
// It only reads. Nothing here writes to the body, the figure or the view, asks the engine for a ray, or works out a matrix of
// the scene's; a test holds this file's text to that. What each owner of a number knows how to read of itself it writes for
// itself (`readInto`, `solesInto`); the rest is read off fields anybody may read.
//
// Two frames. The body, its ledges, its feet and its limbs are kept in the frame the engine moves them in: the world's, or aboard
// a ship its rooms', which stand still while the ship flies. The joints, the soles, the spheres and the camera are the world's.
// `room` is what carries the first into the second (nothing in the world), and `here` is the joints carried the other way, so a
// height or a slip is measured against the floor stood on. On gravity boots the engine's frame is neither, and `lost` says so.
//
// Nothing is made in a frame: every number rides in a kept array.
import type * as THREE from 'three';
import { CAMERA_READ } from '../core/camera.ts';
import { SPHERE_COUNT } from './bodySpheres.ts';
import { FEET_RAYS, FEET_RAY_NUMBERS, FEET_READ, FEET_SOLES } from './footIk.ts';
import { LEDGE_LINES, LEDGE_READ } from './ledge.ts';
import { LIMB_READ } from './limbPlace.ts';
import { PLAYER_READ, readJoints, type TapRig } from './topOutTap.ts';

/** The drawn joints looked at, by the skeleton's own names; `J_*` are their places in `joints` (three numbers each). */
export const SIGHT_JOINTS: readonly string[] = ['root', 'lThigh', 'lShin', 'lAnkle', 'lToe', 'rThigh', 'rShin', 'rAnkle', 'rToe', 'lWrist', 'lIndex01', 'rWrist', 'rIndex01'];
export const J_PELVIS = 0;
/** A side's first leg joint (its hip), the knee, the ankle and the toe's joint after it; and how far the right side's stand on. */
export const J_HIP = 1;
export const J_KNEE = 2;
export const J_ANKLE = 3;
export const J_TOE = 4;
export const J_SIDE = 4;
const J_WRIST = 9;

// Where the numbers both the lines and the graphs draw by stand in what their owner wrote; what one of them alone reads it finds itself.
export const B_X = placeIn(PLAYER_READ, 'body.x');
export const B_MIDDLE = placeIn(PLAYER_READ, 'capsule.middle');
export const F_WEIGHT = placeIn(FEET_READ, 'feet.weight');
/** The left foot's first number, and how far on the right's stand; so for the soles. */
export const F_CLIP = placeIn(FEET_READ, 'lFoot.clip');
export const F_SIDE = placeIn(FEET_READ, 'rFoot.clip') - F_CLIP;
export const S_HEEL = placeIn(FEET_SOLES, 'lFoot.heel.x');
export const S_SIDE = placeIn(FEET_SOLES, 'rFoot.heel.x') - S_HEEL;
export const L_PHASE = placeIn(LEDGE_READ, 'ledge.phase');
export const L_GRIP = LEDGE_READ.length + placeIn(LEDGE_LINES, 'grip.x');
export const C_DISTANCE = placeIn(CAMERA_READ, 'cam.distance');

/** One that writes itself into an array. */
interface ReadsInto {
  readInto(out: Float64Array, at: number, more?: boolean): void;
}
/** The little of a player looked at (`Player`). */
export interface SightBody extends ReadsInto {
  readonly ledge: ReadsInto;
  readonly feet: ReadsInto & { solesInto(out: Float64Array, at: number): void };
  readonly limbs: ReadsInto;
  readonly wall: { readonly holding: boolean; readonly holds: { readonly at: Float64Array; readonly on: Uint8Array } };
  readonly spheres: {
    readonly cx: Float64Array;
    readonly cy: Float64Array;
    readonly cz: Float64Array;
    readonly r: Float64Array;
    readonly on: Uint8Array;
    readonly after: Float64Array;
    readonly push: { readonly x: number; readonly y: number; readonly z: number };
  };
  readonly rig: TapRig | null;
  /** The rooms stood in, or none: a ship's go with its hull; a room with a frame of its own is the gravity boots'. */
  readonly aboard: { readonly frame?: unknown; readonly vehicle: { readonly group: { readonly matrixWorld: { readonly elements: ArrayLike<number> } } } } | null;
}

export class MoveSight {
  /** What each owner wrote of itself, in the order of its own names. */
  readonly body = new Float64Array(PLAYER_READ.length);
  readonly ledge = new Float64Array(LEDGE_READ.length + LEDGE_LINES.length);
  readonly feet = new Float64Array(FEET_READ.length + FEET_RAYS * FEET_RAY_NUMBERS);
  readonly soles = new Float64Array(FEET_SOLES.length);
  readonly limbs = new Float64Array(LIMB_READ.length);
  readonly cam = new Float64Array(CAMERA_READ.length);
  /** The joints in the world and in the engine's frame, and each hand's grip (between its wrist and its index knuckle) in both. */
  readonly joints = new Float64Array(SIGHT_JOINTS.length * 3);
  readonly here = new Float64Array(SIGHT_JOINTS.length * 3);
  readonly grips = new Float64Array(6);
  readonly gripsHere = new Float64Array(6);
  /**
   * What the lines draw and the graphs plot alike, worked out off the above once a frame (`measure`), metres: a leg's hip to its
   * ankle, its thigh and its shin, the left's then the right's; and the middle of the body the engine moves to the drawn hips.
   */
  readonly legs = new Float64Array(6);
  readonly gap = new Float64Array(1);
  /** The body's spheres as its climb last placed them: middle, radius and how deep each still stands in something, five each. */
  readonly spheres = new Float64Array(SPHERE_COUNT * 5);
  readonly push = new Float64Array(3);
  /** Whether a wall is climbed, and each foot's hold on it (x, y, z; NaN for none). */
  walled = false;
  readonly holds = new Float64Array(6);
  /** The rooms' frame in the world, three's sixteen; whether there is one; and whether the engine's frame is one nothing here follows. */
  readonly room = new Float64Array(16);
  aboard = false;
  lost = false;
  private rig: TapRig | null = null;
  private readonly bones: (THREE.Object3D | null)[] = SIGHT_JOINTS.map(() => null);

  /** The frame just drawn, read. */
  read(p: SightBody, cam: ReadsInto): void {
    p.readInto(this.body, 0);
    p.ledge.readInto(this.ledge, 0, true);
    p.feet.readInto(this.feet, 0, true);
    p.feet.solesInto(this.soles, 0);
    p.limbs.readInto(this.limbs, 0);
    cam.readInto(this.cam, 0);
    this.frameOf(p);
    this.figure(p.rig);
    this.climbing(p);
    this.measure();
  }

  /** The legs' lengths and the hips' from the capsule, off the joints and the body as they stand (a test that writes those by hand asks for it). */
  measure(): void {
    for (let side = 0; side < 2; side++) {
      const h = (J_HIP + side * J_SIDE) * 3;
      const k = (J_KNEE + side * J_SIDE) * 3;
      const a = (J_ANKLE + side * J_SIDE) * 3;
      this.span(h, a, side * 3);
      this.span(h, k, side * 3 + 1);
      this.span(k, a, side * 3 + 2);
    }
    const b = this.body;
    const H = this.here;
    const P = J_PELVIS * 3;
    const x = H[P] - b[B_X];
    const y = H[P + 1] - b[B_X + 1] - b[B_MIDDLE];
    const z = H[P + 2] - b[B_X + 2];
    this.gap[0] = Math.sqrt(x * x + y * y + z * z);
  }

  /** How far apart two of the joints stand, into `legs[out]`. */
  private span(i: number, j: number, out: number): void {
    const J = this.joints;
    const x = J[j] - J[i];
    const y = J[j + 1] - J[i + 1];
    const z = J[j + 2] - J[i + 2];
    this.legs[out] = Math.sqrt(x * x + y * y + z * z);
  }

  private frameOf(p: SightBody): void {
    const a = p.aboard;
    this.lost = a !== null && a.frame !== undefined;
    this.aboard = a !== null && !this.lost;
    if (a === null || this.lost) return;
    const e = a.vehicle.group.matrixWorld.elements;
    const m = this.room;
    for (let i = 0; i < 16; i++) m[i] = e[i];
  }

  private figure(rig: TapRig | null): void {
    const bones = this.bones;
    if (rig !== this.rig) {
      this.rig = rig;
      for (let j = 0; j < bones.length; j++) bones[j] = rig ? rig.boneNamed(SIGHT_JOINTS[j]) : null;
    }
    const J = this.joints;
    readJoints(bones, J, 0);
    // Into the engine's frame: the rooms' own turn and place taken off (a hull's frame is a turn and a place, no scale).
    const H = this.here;
    const m = this.room;
    const aboard = this.aboard;
    for (let k = 0; k < H.length; k += 3) {
      if (aboard) {
        const x = J[k] - m[12];
        const y = J[k + 1] - m[13];
        const z = J[k + 2] - m[14];
        H[k] = m[0] * x + m[1] * y + m[2] * z;
        H[k + 1] = m[4] * x + m[5] * y + m[6] * z;
        H[k + 2] = m[8] * x + m[9] * y + m[10] * z;
      } else {
        H[k] = J[k];
        H[k + 1] = J[k + 1];
        H[k + 2] = J[k + 2];
      }
    }
    this.gripsOf(J, this.grips);
    this.gripsOf(H, this.gripsHere);
  }

  /** Each hand's grip off the joints in `from`: between the wrist and the index knuckle, or the wrist of a hand with none (`LimbPlace.gripNow`'s). */
  private gripsOf(from: Float64Array, out: Float64Array): void {
    for (let s = 0; s < 2; s++) {
      const w = (J_WRIST + s * 2) * 3;
      for (let c = 0; c < 3; c++) {
        const a = from[w + c];
        const b = from[w + 3 + c];
        out[s * 3 + c] = b === b ? (a + b) * 0.5 : a;
      }
    }
  }

  private climbing(p: SightBody): void {
    const S = p.spheres;
    const out = this.spheres;
    for (let i = 0; i < SPHERE_COUNT; i++) {
      const k = i * 5;
      out[k] = S.cx[i];
      out[k + 1] = S.cy[i];
      out[k + 2] = S.cz[i];
      out[k + 3] = S.on[i] === 1 ? S.r[i] : 0;
      out[k + 4] = S.after[i];
    }
    this.push[0] = S.push.x;
    this.push[1] = S.push.y;
    this.push[2] = S.push.z;
    const W = p.wall;
    this.walled = W.holding;
    const H = W.holds;
    // (A climb's limbs are two hands, then two feet.)
    for (let s = 0; s < 2; s++) {
      const on = W.holding && H.on[2 + s] === 1;
      for (let c = 0; c < 3; c++) this.holds[s * 3 + c] = on ? H.at[(2 + s) * 3 + c] : Number.NaN;
    }
  }
}

/** Where a number stands in a list of names; a name the list does not have is a mistake in the code that asks. */
export function placeIn(names: readonly string[], name: string): number {
  const i = names.indexOf(name);
  if (i < 0) throw new Error(`no number named ${name}`);
  return i;
}
