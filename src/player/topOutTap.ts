// The top-out record's tap: one read a frame of the body, the ledge, the feet, the figure's joints, the clips playing and the
// camera, into the record's row (src/player/topOutRecord.ts), after the picture is drawn and only while the record is on. The
// joints come off the very matrices that made the picture, so what the file holds is what was on the screen.
//
// It only reads. Nothing here writes to the body, the figure or the view, asks the engine for a ray, or works out a matrix; a
// test holds this file's text to that. What each owner of a number knows how to read of itself it writes for itself
// (`readInto`, on the ledge, the feet, the player and the camera); the rest is read off fields anybody may read.
import type * as THREE from 'three';
import { CLIMB_TUNE, CLIMB_TUNE_SHIPPED } from '../anim/climbTune.ts';
import { LOCO_TUNE, LOCO_TUNE_SHIPPED } from '../anim/locoTune.ts';
import { MOVE_TUNE, MOVE_TUNE_SHIPPED } from '../anim/moveTune.ts';
import { CAMERA_READ } from '../core/camera.ts';
import type { Action } from '../core/input.ts';
import { FEET_READ } from './footIk.ts';
import { LEDGE_READ } from './ledge.ts';
import { TIME_READ, TopOutRecorder, tuneLines, type TopOut } from './topOutRecord.ts';

/**
 * What `Player.readInto` writes, number by number in its order (named here so that nothing need load the player to know it):
 * the body's place, speed and heading; its capsule's middle over its feet and half its straight part; crouched, and the
 * crouch's share of the pose; the engine's own body's place; what the last move on foot found (stood on ground, slid, was
 * lifted a step); the drawn body's lag over a step; the figure's place and its root's within it; the place the camera
 * follows, bare and eased (`follow.on`: whether the ease is what it follows); and the physics: the steps since the game
 * began (the tap makes them this frame's) and what is left over of the frame's time.
 */
export const PLAYER_READ: readonly string[] = [
  'body.x', 'body.y', 'body.z', 'body.vx', 'body.vy', 'body.vz', 'body.heading', 'body.grounded',
  'capsule.middle', 'capsule.half', 'body.crouching', 'body.crouchShare',
  'engine.x', 'engine.y', 'engine.z', 'body.supported', 'body.sliding', 'body.stepLifted', 'body.lag',
  'figure.x', 'figure.y', 'figure.z', 'root.x', 'root.y', 'root.z',
  'follow.rawX', 'follow.rawY', 'follow.rawZ', 'follow.on', 'follow.x', 'follow.y', 'follow.z',
  'physics.steps', 'physics.left',
];

/** The other holders of the body, and the push its spheres laid on the figure. */
const HOLDER_READ: readonly string[] = [
  'wall.offX', 'wall.offY', 'wall.offZ', 'wall.lean', 'wall.holding',
  'vault.offForward', 'vault.offY', 'vault.rideY', 'vault.holdBack', 'vault.holding',
  'push.x', 'push.y', 'push.z',
];

/** The drawn joints, by the names the file gives them and the skeleton's own (the first it has). */
export const JOINT_READ: readonly { name: string; bones: readonly string[] }[] = [
  { name: 'pelvis', bones: ['root'] },
  { name: 'head', bones: ['head', 'Head'] },
  { name: 'lHip', bones: ['lThigh'] },
  { name: 'rHip', bones: ['rThigh'] },
  { name: 'lKnee', bones: ['lShin'] },
  { name: 'rKnee', bones: ['rShin'] },
  { name: 'lAnkle', bones: ['lAnkle'] },
  { name: 'rAnkle', bones: ['rAnkle'] },
  { name: 'lToe', bones: ['lToe'] },
  { name: 'rToe', bones: ['rToe'] },
  { name: 'lHand', bones: ['lWrist'] },
  { name: 'rHand', bones: ['rWrist'] },
];

/** Clips a row has room for. Every clip with any weight is counted, so a frame with more than these says so. */
export const CLIP_SLOTS = 8;
/** A clip weighing no more than this is not playing. */
const CLIP_LEAST = 1e-6;
const RIG_READ: readonly string[] = [
  'rig.state', 'clips.count',
  ...Array.from({ length: CLIP_SLOTS }, (_, i) => [`clip${i + 1}.name`, `clip${i + 1}.weight`, `clip${i + 1}.time`]).flat(),
];

/** His keys, held or not, as play reads them (one a climb has muted for the frame reads as not held): for reading beside the rest, never for playing back. */
const KEY_READ: readonly { name: string; action: Action }[] = [
  { name: 'key.forward', action: 'forward' },
  { name: 'key.back', action: 'back' },
  { name: 'key.left', action: 'left' },
  { name: 'key.right', action: 'right' },
  { name: 'key.jump', action: 'jump' },
  { name: 'key.crouch', action: 'crouch' },
  { name: 'key.use', action: 'mount' },
];

const AT_PLAYER = TIME_READ.length;
const AT_LEDGE = AT_PLAYER + PLAYER_READ.length;
const AT_HOLDER = AT_LEDGE + LEDGE_READ.length;
const AT_FEET = AT_HOLDER + HOLDER_READ.length;
const AT_JOINT = AT_FEET + FEET_READ.length;
const AT_RIG = AT_JOINT + JOINT_READ.length * 3;
const AT_CAMERA = AT_RIG + RIG_READ.length;
const AT_KEY = AT_CAMERA + CAMERA_READ.length;

/** Every column, in order: the row's width is its length. */
export const TOP_OUT_NAMES: readonly string[] = [
  ...TIME_READ, ...PLAYER_READ, ...LEDGE_READ, ...HOLDER_READ, ...FEET_READ,
  ...JOINT_READ.flatMap((j) => [`${j.name}.x`, `${j.name}.y`, `${j.name}.z`]),
  ...RIG_READ, ...CAMERA_READ, ...KEY_READ.map((k) => k.name),
];
const AT_DT = TIME_READ.indexOf('dt');
const AT_RAW = TIME_READ.indexOf('rawDt');
const AT_SPEED = TIME_READ.indexOf('speed');
const AT_STEPPED = TIME_READ.indexOf('stepped');
const AT_STEPS = TOP_OUT_NAMES.indexOf('physics.steps');
/** The most steps of the engine one frame ever takes (`Physics.step`): a difference past it spans frames nobody read. */
const STEPS_MOST = 4;

/** One that reads itself into an array. */
interface ReadsInto {
  readInto(out: Float64Array, at: number): void;
}
/** The little of a rig the tap reads: three's mixer, and a bone by its name. */
export interface TapRig {
  readonly mixer: THREE.AnimationMixer;
  boneNamed(name: string): THREE.Object3D | null;
}
/** The little of a player the tap reads. */
export interface TapBody extends ReadsInto {
  readonly ledge: ReadsInto;
  readonly feet: ReadsInto;
  readonly wall: { readonly offX: number; readonly offY: number; readonly offZ: number; readonly lean: number; readonly holding: boolean };
  readonly vault: { readonly offFwd: number; readonly offY: number; readonly rideY: number; readonly holdBack: number; readonly holding: boolean };
  readonly spheres: { readonly push: { readonly x: number; readonly y: number; readonly z: number } };
  readonly rig: TapRig | null;
}
/** The keys (`Input`). */
export interface TapKeys {
  held(action: Action): boolean;
}
/** What three keeps for itself and the tap reads: the clips running, the first `_nActiveActions` of `_actions`, and a clip's weight as it was last laid. */
interface MixerInside {
  readonly _actions: readonly (THREE.AnimationAction & { readonly _effectiveWeight: number })[];
  readonly _nActiveActions: number;
}
/** The rig's own word for what it is doing. */
interface StateInside {
  readonly state: string | null;
}

/** Where each of these joints stands in the world, three numbers each into `out` from `at` on, off the matrices the picture was drawn with; none for a joint the figure has not. */
export function readJoints(bones: readonly (THREE.Object3D | null)[], out: Float64Array, at: number): void {
  let i = at;
  for (let j = 0; j < bones.length; j++) {
    const o = bones[j];
    if (o) {
      const e = o.matrixWorld.elements;
      out[i++] = e[12];
      out[i++] = e[13];
      out[i++] = e[14];
    } else {
      out[i++] = Number.NaN;
      out[i++] = Number.NaN;
      out[i++] = Number.NaN;
    }
  }
}

/** The game's one record. */
export const TOP_OUT =new TopOutRecorder(TOP_OUT_NAMES);

export class TopOutTap {
  /** The frame, written by the loop before `frame` (fields, so no number crosses a call): its step, the display's own interval, the play clock's speed and whether a step let it through. */
  dt = 0.5;
  rawDt = 0.5;
  speed = 0.5;
  stepped = false;
  private rig: TapRig | null = null;
  private readonly joints: (THREE.Object3D | null)[] = JOINT_READ.map(() => null);
  private steps = 0;

  constructor() {
    this.dt = 0;
    this.rawDt = 0;
    this.speed = 1;
  }

  /** The frame just drawn, read into the record's row and handed to it. */
  frame(rec: TopOutRecorder, p: TapBody, cam: ReadsInto, keys: TapKeys): void {
    const r = rec.row;
    r[AT_DT] = this.dt;
    r[AT_RAW] = this.rawDt;
    r[AT_SPEED] = this.speed;
    r[AT_STEPPED] = this.stepped ? 1 : 0;
    p.readInto(r, AT_PLAYER);
    // The engine's steps since the game began, made this frame's own (not known on the first frame read after others went by).
    const steps = r[AT_STEPS];
    const since = steps - this.steps;
    r[AT_STEPS] = since >= 0 && since <= STEPS_MOST ? since : Number.NaN;
    this.steps = steps;
    p.ledge.readInto(r, AT_LEDGE);
    this.holders(r, p);
    p.feet.readInto(r, AT_FEET);
    this.figure(rec, r, p.rig);
    cam.readInto(r, AT_CAMERA);
    for (let i = 0; i < KEY_READ.length; i++) r[AT_KEY + i] = keys.held(KEY_READ[i].action) ? 1 : 0;
    // The hips' own clocks after the body has its feet back: what the legs asked is held, then let go of, and the line eased.
    const ik = LOCO_TUNE.ik;
    rec.tail = ik.hipHold + 3 * (ik.hipEase > ik.hipRelease ? ik.hipEase : ik.hipRelease);
    rec.frame();
  }

  private holders(r: Float64Array, p: TapBody): void {
    const w = p.wall;
    const v = p.vault;
    const s = p.spheres.push;
    let i = AT_HOLDER;
    r[i++] = w.offX;
    r[i++] = w.offY;
    r[i++] = w.offZ;
    r[i++] = w.lean;
    r[i++] = w.holding ? 1 : 0;
    r[i++] = v.offFwd;
    r[i++] = v.offY;
    r[i++] = v.rideY;
    r[i++] = v.holdBack;
    r[i++] = v.holding ? 1 : 0;
    r[i++] = s.x;
    r[i++] = s.y;
    r[i++] = s.z;
  }

  /** The joints where the picture had them, and every clip with weight, off the mixer itself by index, so one fading out is seen. */
  private figure(rec: TopOutRecorder, r: Float64Array, rig: TapRig | null): void {
    const joints = this.joints;
    if (rig !== this.rig) {
      this.rig = rig;
      for (let j = 0; j < joints.length; j++) {
        joints[j] = null;
        if (rig) for (const name of JOINT_READ[j].bones) joints[j] = joints[j] ?? rig.boneNamed(name);
      }
    }
    readJoints(joints, r, AT_JOINT);
    let i = AT_RIG;
    const state = rig ? (rig as unknown as StateInside).state : null;
    r[i++] = state ? rec.wordOf(state) : 0;
    const countAt = i++;
    let n = 0;
    if (rig) {
      const m = rig.mixer as unknown as MixerInside;
      const on = m._nActiveActions;
      for (let a = 0; a < on; a++) {
        const act = m._actions[a];
        const w = act._effectiveWeight;
        if (!(w > CLIP_LEAST)) continue;
        if (n < CLIP_SLOTS) {
          r[i++] = rec.wordOf(act.getClip().name);
          r[i++] = w;
          r[i++] = act.time;
        }
        n++;
      }
    }
    r[countAt] = n;
    for (; i < AT_CAMERA; i++) r[i] = 0;
  }
}

/** The game's one tap. */
export const TOP_TAP = new TopOutTap();

/** What of each tune stands in every file's head, moved or not: the numbers and switches the way up and the hand-back read. */
const ALWAYS = {
  climb: ['ease', 'transitions', 'transitionBlend', 'camera', 'camEase', 'camOut', 'bodyClear', 'pushOff'],
  move: ['vault'],
  ik: ['hips', 'hipHold', 'hipEase', 'hipRelease'],
} as const;

/** The tunes for a file's head: what is off its shipped value, and `ALWAYS`. Makes words, so it is asked for only when a climb has been kept. */
export function tuneHead(): string[][] {
  return [
    ...tuneLines('climb', CLIMB_TUNE, CLIMB_TUNE_SHIPPED, ALWAYS.climb),
    ...tuneLines('move', MOVE_TUNE, MOVE_TUNE_SHIPPED, ALWAYS.move),
    ...tuneLines('ik', LOCO_TUNE.ik, LOCO_TUNE_SHIPPED.ik, ALWAYS.ik),
    ...tuneLines('stairs', LOCO_TUNE.stairs, LOCO_TUNE_SHIPPED.stairs),
  ];
}

/** The lip a kept climb went up over, for its head, off the row it began on: its place, how high it stands over where the body last stood, how the figure hung from it, and its slope. */
export function lipHead(rec: TopOutRecorder, r: TopOut): string[][] {
  const row = rec.moments(r)[0]?.row ?? 0;
  const v = (name: string) => rec.value(r, row, name);
  const high = v('lip.y') - r.floor;
  return [
    ['lip', `${v('lip.x').toFixed(3)}`, `${v('lip.y').toFixed(3)}`, `${v('lip.z').toFixed(3)}`],
    ['lip over the floor', Number.isFinite(high) ? `${high.toFixed(3)} m` : 'not known: the body has not stood since the record was turned on'],
    ['hang', v('ledge.braced') === 1 ? 'braced (feet on the wall)' : 'free (no wall under the feet)'],
    ['lip slope', `${((Math.atan(v('lip.slope')) * 180) / Math.PI).toFixed(1)} degrees`],
  ];
}
