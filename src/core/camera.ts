import { KeptTurn } from './keptRecords.ts';
import * as THREE from 'three';
import type { Input } from './input';
import { shakeAt, type ViewShake } from '../space/nebulaMath.ts';
import type { ClosePlace } from '../vehicles/raceView.ts';
import { newTurnBetween, turnBetween } from './turnBetween.ts';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * How hard the view is being shaken, 0 to 1, and for how long it has been: there is one view, so
 * one register for it. Whatever shakes the camera writes the amount every frame (`setViewShake`)
 * and the camera spends it wherever it put itself that frame -- orbiting, behind a ship, or in a
 * cockpit -- so nothing that places the camera has to know about it. An amount that stops being
 * written dies on its own: `update`, `chase` and `cockpit` fade it as they use it, so the view
 * settles within a fraction of a second of the last ask.
 */
const viewShake = { amount: 0, seconds: 0 };
/** Seconds an unrepeated ask takes to fade to nothing. INVENTED, and small enough not to be a lag. */
const SHAKE_HOLD = 0.15;
const shakeValues: ViewShake = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0 };
const shakeQuat = new THREE.Quaternion();
const shakeEuler = new THREE.Euler();
const shakeRight = new THREE.Vector3();
const shakeUp = new THREE.Vector3();

/** Shake the view this frame by `amount` (0 to 1); called every frame by whatever is shaking it. */
export function setViewShake(amount: number): void {
  viewShake.amount = Math.max(viewShake.amount, clamp(amount, 0, 1));
}

/** How hard the view is shaking right now: for the console, and for anything that wants to know. */
export function viewShakeAmount(): number {
  return viewShake.amount;
}

/** Distance along from->to at which the world blocks the camera, or null when clear. */
export type CameraBlocker = (from: THREE.Vector3, to: THREE.Vector3) => number | null;

/** Closer than this and the view is from the eyes: the body stays, the head goes. */
const FIRST_PERSON_BELOW = 0.5;
/** The nearest the orbit sits when it is not first person: the shoulders fill the side of the view. */
const NEAREST_ORBIT = 0.7;
/** One wheel notch scales the distance by this: small steps in close, larger ones far out. */
const ZOOM_STEP = 1.08;
/** Seconds for the distance to settle on the wheel's target. */
const ZOOM_LAG = 0.09;
/** How far below level the third-person camera itself may go; the view tilts on past it. */
const LOWEST_CAMERA_PITCH = -0.35;
const EYE_HEIGHT = 1.5;
/** Aiming a blaster in third person: how far the view sits over the right shoulder, and how much higher. */
const AIM_SHOULDER = 0.6;
const AIM_RAISE = 0.15;
const shoulder = new THREE.Vector3();
const chaseOffset = new THREE.Vector3();
/**
 * First person on foot: how far short of whatever stands between the body's own axis and its eyes the view is held,
 * in metres. A clip that leans carries the eyes outside the body's capsule (a sprint's by half a metre and more),
 * so a body pressed to a wall had its view through the wall's face; this is the camera's near plane and a margin.
 */
const FIRST_PERSON_CLEAR = 0.1;
const eyeAxis = new THREE.Vector3();
const eyeReach = new THREE.Vector3();
const eyeEnd = new THREE.Vector3();
/** Seconds for the follow camera to catch up with the ship's frame. */
const CHASE_LAG = 0.28;
const FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
/** A touch of nose-down, so the ship sits below the middle of the view. */
const chaseTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.1);
/** How high the chase stands over what it follows, for each metre it stands behind: a ship in flight's. */
export const CHASE_RISE = 0.32;
/** Seconds a chase pulled in by something in the way takes to go back out once it is clear: in at once, out eased. */
const CHASE_OUT = 0.5;
/** The nearest a chase that something is in the way of comes to what it follows, in metres, and how far it stops short of the thing. */
const CHASE_NEAREST = 0.3;
const CHASE_SHORT = 0.35;
const frameInverse = new THREE.Quaternion();

/** What the view of a ship flown by pointing is handed (`flown`): the hull's heading, how far behind it stands, the seconds it eases over, how many times as far off, and two small turns of the view (rad). */
export interface FlownView {
  heading: number;
  reach: number;
  lag: number;
  back: number;
  shakeX: number;
  shakeY: number;
}

/**
 * What the view from one of a ship's guns is handed (`gunned`): the hull's heading, how far back along the aim and out over the gun
 * the view from behind stands (m), and how high the hull stands that way as the gun sees it (rad).
 */
export interface GunView {
  heading: number;
  back: number;
  over: number;
  rise: number;
}

/** SWG-style free-orbit third-person camera that becomes first person when zoomed all the way in. */
export class ThirdPersonCamera {
  readonly camera: THREE.PerspectiveCamera;
  yaw = Math.PI;
  pitch = 0.32;
  distance = 7;
  /** Where the wheel has asked the distance to go; the distance eases there. */
  zoomTarget = 7;
  /** Zoomed in past the character: first person, from the eyes. */
  firstPerson = false;
  /** Aiming a blaster: the camera comes in over the shoulder and the view narrows. */
  aim = false;
  /** Mouse look speed over the game's own, and whether pushing forward looks down. */
  sensitivity = 1;
  invertY = false;
  /** The field of view when not aiming, degrees. */
  baseFov = 60;
  /**
   * The race view's widening at speed, degrees over `baseFov` (src/vehicles/raceView.ts, written by the game); nought
   * everywhere else, where the view is exactly what it always was.
   */
  speedFov = 0;
  /** A widened view was written last, so the first-person branch writes the base back once the widening has gone. */
  private speedFovShown = false;
  /**
   * How far toward the shoulder the view comes each frame while aiming: a share a frame, as it always was, which
   * the player's progress writes (`gun.aimRate`, 0.15 until something is earned). The view's only: a shot's
   * spread does not blend with it.
   */
  aimRate = 0.15;
  private aimBlend = 0;
  /** How much closer the gun in hand sees when it is aimed (`gunRules.ts`), or 1: fourteen degrees narrower over the shoulder, as it always was. */
  aimZoom = 1;
  private zoomShown = false;
  /** The gun in hand is looked through (its scope, `gunRules.ts`): from the eye, whatever the wheel has the view at, until it is lowered. */
  scoped = false;
  private readonly scopeEye = new THREE.Vector3();
  private scopeWas = false;
  /** How far up the aim is, 0 to 1. */
  get aimed(): number {
    return this.aimBlend;
  }
  /** How much narrower the view is for aiming just now (degrees). */
  private aimNarrow(): number {
    if (this.aimZoom <= 1) return 14 * this.aimBlend;
    const half = (this.baseFov * Math.PI) / 360;
    return (this.baseFov - (Math.atan(Math.tan(half) / this.aimZoom) * 360) / Math.PI) * this.aimBlend;
  }
  /** How far the aimed camera has eased in, 0 to 1: the effects narrow with it, not with the key. */
  get aimAmount(): number {
    return this.aimBlend;
  }
  /** Metres from the camera to the orbit's centre this frame: the shooter's plane while aiming over the shoulder. 0 in first person and in a ship's chase. */
  orbitDistance = 0;
  private readonly focus = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private readonly posDir = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly chaseFrame = new THREE.Quaternion();
  private chasing = false;
  /** How far out along its line a blocked chase may stand this frame, in metres: pulled in at once, let out again eased. */
  private chaseClear = Infinity;
  /**
   * Climbing II, Smoothness II, item 7: seconds the orbit, pulled in by a wall, takes to go back out (the player's `climbCamOut`
   * while it climbs; nought everywhere else, the orbit exactly as it always was), and how far out it may stand this frame.
   */
  blockOut = 0.5;
  private orbitClear = 0.5;
  /** (The letting out's ask, kept: the orbit's distance this frame and the frame's seconds; no number crosses a call.) */
  private orbitWant = 0.5;
  private orbitDt = 0.5;
  /**
   * The frame the view is upright in: the world's, or aboard a ship the hull's, so the orbit,
   * its up and the yaw all follow the room whatever the hull is doing. Yaw and pitch are in this frame.
   */
  private readonly frame = new THREE.Quaternion();
  private framed = false;
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.05, 9000);
    // (A field that will hold a fraction starts as one and is put to nought here.)
    this.blockOut = 0;
    this.orbitClear = Infinity;
    this.orbitWant = 0;
    this.orbitDt = 0;
  }

  /**
   * The wheel moves a target the distance glides to, by a fraction of itself per notch, so the
   * steps are fine in close and the motion never jumps. In past the nearest orbit it drops to the
   * eyes; out from there it comes back to that orbit.
   */
  private zoom(input: Input, dt: number, max = 24): void {
    if (input.wheel) {
      let t = this.zoomTarget;
      if (t < NEAREST_ORBIT) t = input.wheel > 0 ? NEAREST_ORBIT : 0;
      else {
        t = clamp(t * Math.pow(ZOOM_STEP, input.wheel), 0, max);
        if (t < NEAREST_ORBIT) t = input.wheel > 0 ? NEAREST_ORBIT : 0;
      }
      this.zoomTarget = t;
      input.wheel = 0;
    }
    this.distance += (this.zoomTarget - this.distance) * (1 - Math.exp(-dt / ZOOM_LAG));
    if (Math.abs(this.zoomTarget - this.distance) < 0.002) this.distance = this.zoomTarget;
    this.firstPerson = this.distance < FIRST_PERSON_BELOW;
  }

  /**
   * Behind a ship in its own frame: above and behind it looking along its nose, rolling and
   * looping with it. The orbit's yaw is kept at the ship's heading so leaving it is seamless.
   *
   * `blocked` pulls the camera in along its line to the target in front of whatever it would stand
   * behind (the orbit's own rule): in at once, so a wall or a roof is never seen from its far side, and
   * out again over `CHASE_OUT` once it is clear, so a view freed of it does not spring back. A ship's
   * own chase passes none and stands where it always has. `rise` is how high the camera stands for each
   * metre it stands back (`CHASE_RISE`, a ship in flight's). Allocates nothing.
   */
  chase(input: Input, dt: number, target: THREE.Vector3, attitude: THREE.Quaternion, heading: number, reach: number, cockpit: THREE.Vector3 | null, blocked: CameraBlocker | null = null, rise = CHASE_RISE): void {
    this.orbitDistance = 0;
    // The chase view never aims: let the blend settle so nothing reads a stale aim from before the controls were taken.
    this.aimBlend += (0 - this.aimBlend) * 0.15;
    this.zoom(input, dt);
    this.yaw = heading + Math.PI;
    // Level in the cockpit, so Alt and the hovering cockpit start from the nose; tilted behind the ship otherwise.
    this.pitch = this.firstPerson ? 0 : 0.32;
    // The camera's frame follows the ship's with a lag (a quarter of a second to catch up), so a
    // turn shows the ship swinging and banking against the view before the view comes round.
    if (!this.chasing) {
      this.chaseFrame.copy(attitude);
      this.chasing = true;
    }
    this.chaseFrame.slerp(attitude, 1 - Math.exp(-dt / CHASE_LAG)).normalize();
    if (this.firstPerson) {
      // In the cockpit: on the ship's own frame exactly, looking along its nose.
      chaseOffset.copy(cockpit ?? chaseOffset.set(0, 1, 0)).applyQuaternion(attitude);
      this.camera.position.copy(target).add(chaseOffset);
      this.camera.quaternion.copy(attitude).multiply(FLIP);
    } else {
      // The wheel sets how far back, scaled to the ship: zoomed out it sits well behind a barge.
      const distance = reach * (0.35 + this.distance / 12);
      chaseOffset.set(0, distance * rise, -distance).applyQuaternion(this.chaseFrame);
      if (blocked) {
        this.desired.copy(target).add(chaseOffset);
        const full = chaseOffset.length();
        const hit = blocked(target, this.desired);
        const allowed = hit === null ? full : Math.max(CHASE_NEAREST, Math.min(full, hit - CHASE_SHORT));
        this.chaseClear = allowed <= this.chaseClear ? allowed : this.chaseClear + (allowed - this.chaseClear) * (1 - Math.exp(-dt / CHASE_OUT));
        if (this.chaseClear < full && full > 1e-6) chaseOffset.multiplyScalar(this.chaseClear / full);
      } else this.chaseClear = Infinity;
      this.camera.position.copy(target).add(chaseOffset);
      // Cameras look down their own -Z; the ship's nose is its +Z.
      this.camera.quaternion.copy(this.chaseFrame).multiply(FLIP).multiply(chaseTilt);
    }
    this.focus.copy(target);
    this.applyShake(dt);
  }

  /**
   * The view of a ship flown by pointing (src/space/shipHand.ts): behind it, in the frame `behind` eased over `at.lag` seconds and
   * `at.back` times as far off, or from its seat at `eye`, looking as `seat` does. The widening with its speed is `speedFov`'s;
   * answers whether the view's width changed, for the cascades to be fitted again.
   */
  flown(input: Input, dt: number, target: THREE.Vector3, behind: THREE.Quaternion, seat: THREE.Quaternion, eye: THREE.Vector3, at: FlownView): boolean {
    this.orbitDistance = 0;
    this.aimBlend += (0 - this.aimBlend) * 0.15;
    this.zoom(input, dt);
    this.yaw = at.heading + Math.PI;
    this.pitch = this.firstPerson ? 0 : 0.32;
    if (!this.chasing) {
      this.chaseFrame.copy(behind);
      this.chasing = true;
    }
    const turn = this.chaseTurn;
    turn.k = 1 - Math.exp(-dt / at.lag);
    turnBetween(this.chaseFrame, behind, turn);
    this.chaseFrame.copy(turn as unknown as THREE.Quaternion).normalize();
    this.chaseClear = Infinity;
    if (this.firstPerson) {
      this.camera.position.copy(eye);
      this.camera.quaternion.copy(seat).multiply(FLIP);
    } else {
      const distance = at.reach * (0.35 + this.distance / 12) * at.back;
      chaseOffset.x = 0;
      chaseOffset.y = distance * CHASE_RISE;
      chaseOffset.z = -distance;
      this.camera.position.copy(target).add(chaseOffset.applyQuaternion(this.chaseFrame));
      this.camera.quaternion.copy(this.chaseFrame).multiply(FLIP).multiply(chaseTilt);
    }
    if (at.shakeX || at.shakeY) {
      shakeEuler.x = at.shakeX;
      shakeEuler.y = at.shakeY;
      shakeEuler.z = 0;
      this.camera.quaternion.multiply(shakeQuat.setFromEuler(shakeEuler));
    }
    this.focus.copy(target);
    const fov = this.baseFov + this.speedFov;
    const wider = Math.abs(this.camera.fov - fov) > 0.01;
    if (wider) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.speedFovShown = this.speedFov > 0;
    this.applyShake(dt);
    return wider;
  }

  /** The guns' own zoom, which starts at the gunner's eye, so that the pilot's is as it was left when one is back at the controls. */
  private gunDistance = 0;
  private gunTarget = 0;
  /** The view is from the gunner's own eye, and not from behind the gun. */
  gunInside = true;
  /**
   * From one of a ship's guns (src/space/shipGunners.ts): at `eye`, or the wheel's distance behind `middle`, the gun's own, and out
   * over it along `out`, the way out of the hull there; looking as `frame` does (+Z the way, +Y up). To everything else that asks it
   * is a view from outside, for it is not the figure's own eyes. Answers whether its width changed, as `flown` does.
   */
  gunned(input: Input, dt: number, frame: THREE.Quaternion, eye: THREE.Vector3, middle: THREE.Vector3, out: THREE.Vector3, at: GunView): boolean {
    this.orbitDistance = 0;
    this.aimBlend += (0 - this.aimBlend) * 0.15;
    const distance = this.distance;
    const target = this.zoomTarget;
    this.distance = this.gunDistance;
    this.zoomTarget = this.gunTarget;
    this.zoom(input, dt);
    this.gunInside = this.firstPerson;
    this.gunDistance = this.distance;
    this.gunTarget = this.zoomTarget;
    this.distance = distance;
    this.zoomTarget = target;
    this.firstPerson = false;
    this.release();
    this.yaw = at.heading + Math.PI;
    this.pitch = 0.32;
    this.camera.quaternion.copy(frame).multiply(FLIP);
    if (this.gunInside) this.camera.position.copy(eye);
    else {
      const way = chaseOffset.set(0, 0, 1).applyQuaternion(frame);
      // As far out as it is back, so that the wheel keeps the gun where it is on the screen.
      const share = 0.6 + this.gunDistance / 16;
      const over = at.over * share;
      let far = at.back * share;
      // Aimed out of the hull, or with something standing behind the gun, it comes in: it stays a little over whatever is there, and
      // the steeper the aim the further over the gun itself.
      const up = Math.max(-1, Math.min(1, way.dot(out)));
      const falls = up + Math.sqrt(1 - up * up) * Math.tan(Math.min(1.2, at.rise + 0.05));
      if (falls > 0.02) far = Math.min(far, (over - 0.6 - 1.6 * Math.max(0, up)) / falls);
      this.camera.position.copy(middle).addScaledVector(out, over).addScaledVector(way, -far);
    }
    this.focus.copy(middle);
    const fov = this.baseFov + this.speedFov;
    const wider = Math.abs(this.camera.fov - fov) > 0.01;
    if (wider) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.speedFovShown = this.speedFov > 0;
    this.applyShake(dt);
    return wider;
  }

  private readonly chaseTurn = newTurnBetween();

  /**
   * Seated in a ship's cockpit, not flying: at the eye, looking down the hull's nose and turned with it. The wheel still
   * zooms out, unless `zoom` is false (the frame on which the orbit has just zoomed in, drawn here instead).
   */
  cockpit(input: Input, dt: number, eye: THREE.Vector3, hull: THREE.Quaternion, heading: number, zoom = true): void {
    this.orbitDistance = 0;
    this.aimBlend += (0 - this.aimBlend) * 0.15;
    if (zoom) this.zoom(input, dt);
    // The orbit's yaw kept at the hull's heading and its pitch level, so zooming out starts behind the nose.
    this.yaw = heading + Math.PI;
    this.pitch = 0;
    input.mouseDX = 0;
    input.mouseDY = 0;
    this.camera.position.copy(eye);
    // Cameras look down their own -Z; the hull's nose is its +Z.
    this.camera.quaternion.copy(hull).multiply(FLIP);
    this.focus.copy(eye);
    this.applyShake(dt);
  }

  /**
   * The race's close view (src/vehicles/raceView.ts, `stepCloseView`), begun for a frame: the wheel's zoom taken, the mouse's
   * pitch handed back (rad) for that view to swing by, and its sideways movement turning the orbit's yaw only while Alt looks
   * round. Whether the wheel has just brought the view in to the eyes is `firstPerson`, as ever.
   */
  closeInput(input: Input, dt: number, alt: boolean): void {
    const k = input.locked ? 0.0025 * this.sensitivity : 0;
    if (alt) this.yaw -= input.mouseDX * k;
    this.closeLift = input.mouseDY * k * (this.invertY ? -1 : 1);
    input.mouseDX = 0;
    input.mouseDY = 0;
    this.zoom(input, dt);
  }
  closeLift = 0.5;
  /** The race's close view placed: the eye, what it looks at, its tip and its shake, how wide it sees; the orbit's yaw kept behind it, so leaving it is seamless. */
  closePlace(at: ClosePlace, dt: number): void {
    const eye = this.camera.position;
    const look = this.focus;
    eye.x = at.ex;
    eye.y = at.ey;
    eye.z = at.ez;
    look.x = at.tx;
    look.y = at.ty;
    look.z = at.tz;
    this.aimBlend += (0 - this.aimBlend) * 0.15;
    this.yaw = at.yaw + Math.PI;
    this.camera.lookAt(look);
    // (Turned about its own three ways by kept turns: `rotateZ` and its like are each handed a number made.)
    const t = this.closeTip;
    const q = this.camera.quaternion;
    t.x = t.y = 0;
    t.z = Math.sin(at.roll / 2);
    t.w = Math.cos(at.roll / 2);
    q.multiply(this.closeTurn.copy(t as unknown as THREE.Quaternion));
    t.y = t.z = 0;
    t.x = Math.sin(at.shakeX / 2);
    t.w = Math.cos(at.shakeX / 2);
    q.multiply(this.closeTurn.copy(t as unknown as THREE.Quaternion));
    t.x = t.z = 0;
    t.y = Math.sin(at.shakeY / 2);
    t.w = Math.cos(at.shakeY / 2);
    q.multiply(this.closeTurn.copy(t as unknown as THREE.Quaternion));
    if (Math.abs(this.camera.fov - at.fov) > 0.01) {
      this.camera.fov = at.fov;
      this.camera.updateProjectionMatrix();
    }
    this.speedFovShown = true;
    this.orbitDistance = eye.distanceTo(look);
    this.applyShake(dt);
  }
  private readonly closeTip = new KeptTurn();
  private readonly closeTurn = new THREE.Quaternion();

  /**
   * Climbing II, Smoothness II, item 7 (`blockOut` over nought, the player's while it climbs under `climb.camera` 'eased'):
   * a wall's pull-in taken at once, its letting out eased over `blockOut` seconds, as the race view's chase lets out.
   * Reads its ask from kept fields (`orbitWant`, `orbitDt`), so no number crosses a call; answers whether the orbit is
   * held in (`orbitClear`, the place written into `desired`). Nought: today's (the caller never asks).
   */
  private letOut(): boolean {
    const want = this.orbitWant;
    if (want < this.orbitClear) {
      this.orbitClear = want;
      return false;
    }
    const c = this.orbitClear + (want - this.orbitClear) * (1 - Math.exp(-this.orbitDt / this.blockOut));
    this.orbitClear = c;
    if (!(c < want)) return false;
    const d = this.desired;
    const pd = this.posDir;
    const f = this.focus;
    d.x = pd.x * c + f.x;
    d.y = pd.y * c + f.y;
    d.z = pd.z * c + f.z;
    return true;
  }

  /**
   * Spend this frame's shake on wherever the camera has just put itself: a small turn in its own
   * axes and a small shift across its view. It is taken at the end of every way the camera is
   * placed, and what was asked for fades as it is taken, so the shake lasts as long as something
   * keeps asking for it and settles when nothing does. Nothing is allocated.
   */
  private applyShake(dt: number): void {
    const amount = viewShake.amount;
    // What was asked for fades rather than being spent outright: the view is placed twice on the
    // frame a ship's cockpit takes it over, while the ask arrives once, and a writer that stops
    // (leaving a nebula) should let the view settle rather than cut.
    viewShake.amount = Math.max(0, amount - dt / SHAKE_HOLD);
    viewShake.seconds += dt;
    if (!(amount > 0)) return;
    const s = shakeAt(viewShake.seconds, amount, shakeValues);
    shakeEuler.set(s.pitch, s.yaw, s.roll, 'YXZ');
    this.camera.quaternion.multiply(shakeQuat.setFromEuler(shakeEuler));
    shakeRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    shakeUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    this.camera.position.addScaledVector(shakeRight, s.x).addScaledVector(shakeUp, s.y);
  }

  /** Back to orbiting: the next chase starts from the ship's frame afresh, with nothing in its way. */
  release(): void {
    this.chasing = false;
    this.chaseClear = Infinity;
  }

  /**
   * Put the view in a frame (a ship's hull, aboard) or back in the world's (null). The way the
   * camera looks is kept across the change: its yaw and pitch are re-read in the new frame.
   */
  setFrame(q: THREE.Quaternion | null): void {
    const was = this.framed;
    if (!q && !was) return;
    if (q && was) {
      // The frame turning under a view already in it: the view turns with it, as the body does,
      // so the yaw and pitch stay what they are in the room.
      this.frame.copy(q);
      this.up.set(0, 1, 0).applyQuaternion(q);
      this.camera.up.copy(this.up);
      return;
    }
    const cp = Math.cos(this.pitch);
    this.dir.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    if (was) this.dir.applyQuaternion(this.frame);
    if (q) {
      this.frame.copy(q);
      this.dir.applyQuaternion(frameInverse.copy(q).invert());
    }
    this.framed = !!q;
    this.yaw = Math.atan2(this.dir.x, this.dir.z);
    this.pitch = clamp(Math.asin(clamp(this.dir.y, -1, 1)), -1.4, 1.4);
    this.up.set(0, 1, 0);
    if (this.framed) this.up.applyQuaternion(this.frame);
    this.camera.up.copy(this.up);
  }

  /** Horizontal forward direction (from camera toward the player), in the view's frame: the world's, or aboard, the hull's. */
  forward(out: THREE.Vector3): THREE.Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  right(out: THREE.Vector3): THREE.Vector3 {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  /** The height of the orbit's centre over the target, eased: the standing eye height, lower for a crouch, a kneel or lying down. */
  private eyeHeight = EYE_HEIGHT;

  /**
   * The first-person view, already placed, pulled back along the line from the body's axis (at the eyes' own height
   * over `target`) to itself wherever something stands on that line or within `FIRST_PERSON_CLEAR` past it. With
   * nothing there the view is left exactly where it was put.
   */
  private holdEye(target: THREE.Vector3, eyes: THREE.Vector3, blocked: CameraBlocker): void {
    const rise = eyeAxis.copy(eyes).sub(target).dot(this.up);
    eyeAxis.copy(target).addScaledVector(this.up, rise);
    eyeReach.copy(this.camera.position).sub(eyeAxis);
    const len = eyeReach.length();
    if (len < 1e-4) return;
    eyeEnd.copy(this.camera.position).addScaledVector(eyeReach, FIRST_PERSON_CLEAR / len);
    const hit = blocked(eyeAxis, eyeEnd);
    if (hit !== null) this.camera.position.copy(eyeAxis).addScaledVector(eyeReach, Math.max(0, hit - FIRST_PERSON_CLEAR) / len);
  }

  /**
   * @param blocked  physics query for what the camera would cut through; null skips collision (noclip)
   * @param eyes     where the character's eyes are this frame, for the first-person view; the standing eye height over `target` otherwise
   * @param scale    the orbit's distance over the wheel's, for orbiting something larger than a figure (a ship)
   * @param eyeHeight  how high over `target` the view centres: the posture's eye height
   * @param eyeAhead   how far ahead of the eyes along the view first person sits (0: at the eye itself, a ship's cockpit eye)
   */
  update(input: Input, target: THREE.Vector3, blocked: CameraBlocker | null, dt = 1 / 60, eyes: THREE.Vector3 | null = null, scale = 1, eyeHeight = EYE_HEIGHT, eyeAhead = 0.12): void {
    if (input.locked) {
      // (Seen closer, the mouse turns the view by as much less, so a thing is as easy to stay on.)
      const k = 0.0025 * this.sensitivity * (this.aimZoom > 1 ? 1 + (1 / this.aimZoom - 1) * this.aimBlend : 1);
      this.yaw -= input.mouseDX * k;
      this.pitch = clamp(this.pitch + input.mouseDY * k * (this.invertY ? -1 : 1), this.firstPerson ? -1.4 : -1.25, 1.4);
    }
    // The movement is spent here, not at the end of the frame: an error later in the frame used to
    // leave it accumulating, and every frame after re-applied the growing sum, so the view slid
    // on with a momentum of its own whenever something in a particular direction failed to draw.
    input.mouseDX = 0;
    input.mouseDY = 0;
    this.zoom(input, dt);
    const through = this.scoped && eyes !== null;
    if (through) this.firstPerson = true;

    // A posture change moves the view's centre down or up over a few frames, not in one jump.
    this.eyeHeight += (eyeHeight - this.eyeHeight) * Math.min(1, dt * 8);
    this.focus.copy(target).addScaledVector(this.up, this.eyeHeight);
    // Aiming a blaster: the view comes in over the right shoulder, and back to the middle after.
    this.aimBlend += ((this.aim ? 1 : 0) - this.aimBlend) * this.aimRate;
    if (this.aimBlend > 0.001 && !this.firstPerson) {
      this.right(shoulder);
      if (this.framed) shoulder.applyQuaternion(this.frame);
      this.focus.addScaledVector(shoulder, AIM_SHOULDER * this.aimBlend).addScaledVector(this.up, AIM_RAISE * this.aimBlend);
    }
    const cp = Math.cos(this.pitch);
    this.dir.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    // Behind the player the camera cannot go below the ground, so past a mild upward pitch it stays at that
    // height and tilts up instead, the player sliding down the frame: the view keeps going where the mouse does.
    const posPitch = this.firstPerson ? this.pitch : Math.max(this.pitch, LOWEST_CAMERA_PITCH);
    const cpp = Math.cos(posPitch);
    this.posDir.set(Math.sin(this.yaw) * cpp, Math.sin(posPitch), Math.cos(this.yaw) * cpp);
    // Aboard, the orbit is in the hull's frame: the room stays upright however the hull banks.
    if (this.framed) {
      this.dir.applyQuaternion(this.frame);
      this.posDir.applyQuaternion(this.frame);
    }

    if (this.firstPerson) {
      // From the eyes as the animation carries them (a crouch, a jump, a run's bob), a touch
      // forward of the head's joint so the neck is not in the picture.
      if (eyes) this.focus.copy(eyes);
      // Through a scope the head's own small movements would be the picture's: eased, and taken up afresh when it goes to the eye.
      if (through) {
        if (!this.scopeWas || this.scopeEye.distanceToSquared(this.focus) > 1) this.scopeEye.copy(this.focus);
        else this.scopeEye.lerp(this.focus, 1 - Math.exp(-dt / 0.08));
        this.focus.copy(this.scopeEye);
      }
      this.scopeWas = through;
      this.camera.position.copy(this.focus).addScaledVector(this.dir, -eyeAhead);
      // A figure's own eyes (never a cockpit's, which passes no reach ahead): held this side of whatever stands
      // between the body's axis at the eyes' height and the view, since a lean carries the eyes out of the capsule.
      if (blocked && eyes && eyeAhead > 0) this.holdEye(target, eyes, blocked);
      this.camera.lookAt(this.desired.copy(this.camera.position).sub(this.dir));
      this.orbitDistance = 0;
      // The race view's widening, here too, and the base written back once it has gone: with none ever (anything but
      // a vehicle racing) this writes nothing, as first person never has.
      // (And a gun's own narrowing, `aimZoom`, which is as good through the eyes as over the shoulder.)
      const closer = this.aimZoom > 1 && this.aimBlend > 0.001;
      if (this.speedFov > 0 || this.speedFovShown || closer || this.zoomShown) {
        const fov = this.baseFov + this.speedFov - (closer ? this.aimNarrow() : 0);
        this.zoomShown = closer;
        if (Math.abs(this.camera.fov - fov) > 0.01) {
          this.camera.fov = fov;
          this.camera.updateProjectionMatrix();
        }
        this.speedFovShown = this.speedFov > 0;
      }
      this.applyShake(dt);
      return;
    }

    this.scopeWas = false;
    // Narrowed while aiming, and widened by the race view at speed (`speedFov`, nought everywhere else).
    const fov = this.baseFov + this.speedFov - this.aimNarrow();
    this.speedFovShown = this.speedFov > 0;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    let dist = this.distance * scale * (1 - 0.45 * this.aimBlend);
    this.desired.copy(this.posDir).multiplyScalar(dist).add(this.focus);
    if (blocked) {
      // Pull the camera in front of whatever it would cut through: walls, props, ground.
      const hit = blocked(this.focus, this.desired);
      if (hit !== null) {
        dist = Math.max(0.3, hit - 0.35);
        this.desired.copy(this.posDir).multiplyScalar(dist).add(this.focus);
      }
    }
    // Climbing II, Smoothness II, item 7 (`blockOut` over nought, the player's while it climbs under `climb.camera` 'eased'): a
    // wall's pull-in at once, its letting out eased over `blockOut` seconds, as the race view's chase lets out; nought, today's.
    if (this.blockOut > 0) {
      this.orbitWant = dist;
      this.orbitDt = dt;
      if (this.letOut()) dist = this.orbitClear;
    } else this.orbitClear = Infinity;
    this.camera.position.copy(this.desired);
    this.orbitDistance = dist;
    if (posPitch === this.pitch) this.camera.lookAt(this.focus);
    else this.camera.lookAt(this.lookTarget.copy(this.camera.position).addScaledVector(this.dir, -Math.max(dist, 1)));
    this.applyShake(dt);
  }
}
