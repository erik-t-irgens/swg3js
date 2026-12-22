// The movement tools' bodies in node: a body of the climbing harness (tools/swg/tests/grappleBody.ts) wearing the fields the
// game's own `Player.readInto` and `Player.stepClimbCam` read, so the tap of the top-out record (src/player/topOutTap.ts) reads
// it by the game's own code, and so does the look the lines and the graphs take (src/player/moveSight.ts); and a climb up from a hang by the game's own figure (tools/swg/tests/climbFigure.ts), feet and
// chase camera, drawn frame by frame and recorded. Used by topOutRecord, moveToolsCourse, moveToolsAlloc and
// moveLines, moveGraphs and moveViewAlloc.
import * as THREE from 'three';
import { figure, figureScale, drawHang, type Figure } from './climbFigure.ts';
import { bodyAt, standPiece, type Stood } from './climbCourseBody.ts';
import type { TestBody } from './grappleBody.ts';

const { RAPIER } = await import('./grappleBody.ts');
const { Player } = await import('../../../src/player/player.ts');
const { ClimbCamFollow } = await import('../../../src/player/climbCam.ts');
const { FootIk } = await import('../../../src/player/footIk.ts');
const { LEDGE_HANG, LEDGE_NONE } = await import('../../../src/player/ledge.ts');
const { LOCO_TUNE } = await import('../../../src/anim/locoTune.ts');
const { CLIMB_TUNE } = await import('../../../src/anim/climbTune.ts');
const { climbCourse } = await import('../../../src/anim/climbCourse.ts');
const { ThirdPersonCamera } = await import('../../../src/core/camera.ts');
const { TOP_OUT_NAMES, TopOutTap } = await import('../../../src/player/topOutTap.ts');
const { TopOutRecorder } = await import('../../../src/player/topOutRecord.ts');
const { LimbPlace } = await import('../../../src/player/limbPlace.ts');
const { SPHERE_COUNT } = await import('../../../src/player/bodySpheres.ts');
type SightBody = import('../../../src/player/moveSight.ts').SightBody;
type TapBody = import('../../../src/player/topOutTap.ts').TapBody;
type TapRig = import('../../../src/player/topOutTap.ts').TapRig;

/** The game's own two methods, off its own class. */
const readInto = Player.prototype.readInto as (this: unknown, out: Float64Array, at: number) => void;
const stepClimbCam = Player.prototype.stepClimbCam as (this: unknown, dt: number) => void;

/** A harness body as the tap is handed the player: the player's own field names, copied from the body once a frame. */
export class ToolBody implements TapBody, SightBody {
  readonly b: TestBody;
  readonly rig: TapRig | null;
  readonly group: THREE.Object3D;
  readonly feet = new FootIk(LOCO_TUNE.ik, () => new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }));
  readonly spheres: SightBody['spheres'];
  readonly limbs: SightBody['limbs'];
  aboard: SightBody['aboard'] = null;
  readonly pos: THREE.Vector3;
  readonly vel: THREE.Vector3;
  readonly slope: unknown;
  readonly stepUp: unknown;
  readonly shape: unknown;
  readonly body: unknown;
  readonly physics: unknown;
  readonly ledge: TapBody['ledge'] & TestBody['ledge'];
  readonly wall: TestBody['wall'];
  readonly vault: TestBody['vault'];
  readonly drawn = { offset: 0.5 };
  readonly camFollow = new ClimbCamFollow();
  camStepped = -1;
  frameNo = 0;
  camLastX = 0.5;
  camLastY = 0.5;
  camLastZ = 0.5;
  camLastOk = false;
  heading = 0.5;
  grounded = false;
  colliderOffsetY = 0.5;
  crouching = false;
  climbHolds = false;
  readonly followed = new THREE.Vector3();

  constructor(b: TestBody, F: Figure | null) {
    this.b = b;
    this.rig = F ? (F.rig as unknown as TapRig) : null;
    this.group = F ? F.group : new THREE.Group();
    const none = () => new Float64Array(SPHERE_COUNT);
    this.spheres = F ? F.spheres : { cx: none(), cy: none(), cz: none(), r: none(), on: new Uint8Array(SPHERE_COUNT), after: none(), push: { x: 0, y: 0, z: 0 } };
    this.limbs = F ? F.lp : new LimbPlace(null);
    this.pos = b.pos;
    this.vel = b.vel;
    this.slope = b.slope;
    this.stepUp = b.stepUp;
    this.shape = b.shape;
    this.body = b.body;
    this.physics = b.physics;
    this.ledge = b.ledge;
    this.wall = b.wall;
    this.vault = b.vault;
    this.drawn.offset = 0;
    this.camLastX = 0;
    this.camLastY = 0;
    this.camLastZ = 0;
  }

  /** The frame the harness has just made, in the player's fields, and the camera's follow stepped (`Player.stepClimbCam`). */
  after(dt: number): void {
    const b = this.b;
    this.heading = b.heading;
    this.grounded = b.grounded;
    this.colliderOffsetY = b.colliderOffsetY;
    this.crouching = b.crouching;
    this.climbHolds = b.ledge.holding || b.wall.holding || b.bar.holding || b.rope.holding || b.pole.holding || b.vault.holding;
    this.frameNo++;
    stepClimbCam.call(this, dt);
  }

  /** What the player's own follow reads with nothing smoothing it. */
  rawFollowAt(): THREE.Vector3 {
    return this.pos;
  }

  /** The place the chase follows (`Player.followAt`). */
  followAt(): THREE.Vector3 {
    const F = this.camFollow;
    return F.on && this.camStepped === this.frameNo ? this.followed.set(F.x, F.y, F.z) : this.pos;
  }

  readInto(out: Float64Array, at: number): void {
    readInto.call(this, out, at);
  }
}

export interface TopOutRun {
  rec: InstanceType<typeof TopOutRecorder>;
  /** Kept as the climb was told of. */
  kept: import('../../../src/player/topOutRecord.ts').TopOut[];
  s: Stood;
  /** Frames drawn, and the pelvis' height over the body's feet each frame from the hand-back on, by seconds after it. */
  frames: number;
  hips: { t: number; y: number }[];
}

export interface TopOutAsk {
  id: string;
  /** Frames a second the display makes. */
  fps: number;
  /** What play is multiplied by (the play clock's). */
  speed?: number;
  /** Called between the figure's draw and the tap, with the record's own frame number: where a test moves the figure. */
  spoil?: (frame: number, F: Figure) => void;
  /** Called last in every frame, after the picture and the tap: where a test looks at it. */
  look?: (T: ToolBody, cam: InstanceType<typeof ThirdPersonCamera>, dt: number) => void;
  /** No record. */
  bare?: boolean;
  /** Seconds after the hand-back. */
  after?: number;
}

/** A climb up from a hang over one piece of the course: E and a jump to the lip, a rest in the hang, W to the top, and on past the record's end. */
export async function topOutRun(ask: TopOutAsk): Promise<TopOutRun> {
  const s = await standPiece(climbCourse({ extras: true, pieces: [ask.id] }).pieces[0]);
  // (The body's 0.3 s of settling is the harness's, before the record is on.)
  const { b } = bodyAt(s, 'stand', ask.fps);
  const F = figure();
  // (The game's own crouch and stand are clips of the converted pack, which node does not load: two clips the figure has stand in
  // for them, so the climb has something to fade into as it has in the game.)
  F.rig.prefer('crouch', /crouched_walking$/);
  F.rig.prefer('idle', /free_hang_hanging_idle$/);
  b.ledgeScale = figureScale(F);
  const T = new ToolBody(b, F);
  const cam = new ThirdPersonCamera(16 / 9);
  const tap = new TopOutTap();
  const rec = new TopOutRecorder(TOP_OUT_NAMES);
  const kept: TopOutRun['kept'] = [];
  rec.onKept = (r) => kept.push(r);
  rec.set(!ask.bare);
  const rawDt = 1 / ask.fps;
  const speed = ask.speed ?? 1;
  const dt = rawDt * speed;
  const hips: TopOutRun['hips'] = [];
  let frames = 0;
  let up = Number.NaN;
  let clock = 0;
  const one = () => {
    const held = b.ledge.holding;
    b.frame(dt);
    clock += dt;
    const L = b.ledge;
    if (held || L.holding) drawHang(b, F, dt);
    else {
      F.climbing = false;
      if (b.grounded) F.rig.setState('idle', 0, null);
      F.rig.update(dt);
      const h = b.heading;
      F.group.position.copy(b.pos);
      F.group.rotation.set(0, h, 0);
      F.root.position.set(L.offX * Math.cos(h) - L.offZ * Math.sin(h), L.offY, L.offX * Math.sin(h) + L.offZ * Math.cos(h));
      F.group.updateMatrixWorld(true);
    }
    const fi = T.feet.in;
    fi.dt = dt;
    fi.on = !L.holding && b.grounded;
    fi.px = b.pos.x;
    fi.py = b.pos.y;
    fi.pz = b.pos.z;
    fi.heading = b.heading;
    fi.filter = b.filter;
    T.feet.step(F.rig as never, b.physics.world, null);
    F.group.updateMatrixWorld(true);
    T.after(dt);
    cam.update(b.input, T.followAt(), null, dt);
    if (!(up === up) && L.phase === LEDGE_NONE && L.lastLetGo === 'climbed up') up = clock;
    if (up === up) hips.push({ t: clock - up, y: F.bones[0].matrixWorld.elements[13] - b.pos.y });
    ask.spoil?.(frames, F);
    frames++;
    if (rec.on) {
      tap.dt = dt;
      tap.rawDt = rawDt;
      tap.speed = speed;
      tap.stepped = false;
      rec.now = clock * 1000;
      tap.frame(rec, T, cam, b.input);
    }
    ask.look?.(T, cam, dt);
  };
  const until = (seconds: number, done: () => boolean) => {
    for (let t = 0; t < seconds && !done(); t += dt) one();
  };
  // (Standing first, so the record knows the floor the body last stood on.)
  until(0.2, () => false);
  b.key('KeyE', true);
  b.key('Space', true);
  one();
  b.key('Space', false);
  until(3, () => b.ledge.phase === LEDGE_HANG);
  b.key('KeyE', false);
  until(0.7, () => false);
  b.forward.set(Math.sin(b.heading), 0, Math.cos(b.heading));
  b.right.set(-Math.cos(b.heading), 0, Math.sin(b.heading));
  b.key('KeyW', true);
  until(6, () => up === up);
  b.key('KeyW', false);
  until(ask.after ?? 4, () => false);
  b.physics.world.removeRigidBody(b.body);
  return { rec, kept, s, frames, hips };
}

/** The seconds the record goes on after a hand-back, off the tune as the tap counts it (written again here for the check). */
export const tailNow = (): number => LOCO_TUNE.ik.hipHold + 3 * Math.max(LOCO_TUNE.ik.hipEase, LOCO_TUNE.ik.hipRelease);
export { CLIMB_TUNE, LOCO_TUNE };
