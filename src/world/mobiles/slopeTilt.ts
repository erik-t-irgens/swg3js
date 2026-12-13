// The creatures' slope tilt (the movement pass's wave 0f, the owner's Q12): a body on more than two legs -- a creature, an
// animal mount -- far enough from the camera that nobody looks at its feet is drawn pitched to the ground under it, the
// ground's height a body's half length ahead against as far behind, shared, capped and eased. Near the camera it stands
// level, as every body always has; between, it fades in over a band, so nothing pops. Only the drawn group turns, about the
// point on the ground under the body: the collider stays as it was (locked upright), and nothing of it goes on the wire.
// Every number is the crowd's (`CROWD_TUNE.tilt*`), the owner's to judge by eye on the `crowd` dials.
//
// A frame allocates nothing: the numbers go in and out through the record's own fields (a number handed to or back from a
// call the compiler does not build in is a number made), each declared as a fraction. Pure, and run by node with type
// stripping for the tests: value imports carry `.ts`, no enum, no namespace, no constructor parameter property.
import * as THREE from 'three';
import { CROWD_TUNE } from './crowd.ts';

const DEG = Math.PI / 180;
const turn = new THREE.Quaternion();
/** `turn`'s own four numbers, which three keeps behind its accessors. */
const turnFields = turn as unknown as { _x: number; _y: number; _z: number; _w: number };
const shift = new THREE.Vector3();

/**
 * Where the camera stands, written once a frame by the game's loop (main.ts, beside the peers' own copy of it): every tilt
 * measures its distance from here. Until it is known, no body tilts.
 */
export const TILT_VIEW = { x: 0.5, y: 0.5, z: 0.5, known: false };

/**
 * Seconds between a body's two reads of the ground (`due`). Not feel but cost: two terrain reads for every far beast every
 * frame would be the dearest part of the tilt, and the ground under a walking beast hardly changes in a tenth of a second
 * (15 cm at a run of 1.5 m/s), which the ease (a quarter of a second as shipped) smooths away. By the clock, not by frames,
 * so a slow machine and a fast one see the same ground as often.
 */
export const TILT_READ_EVERY = 0.1;

/** One body's tilt, kept between frames: the caller `measure`s, writes `dt`, reads the ground when `due`, `step`s and `apply`s. */
export class SlopeTilt {
  /** In: metres from the camera to the body. (Declared as a fraction, as every number below.) */
  dist = 0.5;
  /** Out of `weigh`: how much of the tilt the body takes at that distance, 0 near to 1 far. */
  weight = 0.5;
  /** In: the ground's height `along` metres ahead of the body and as far behind (read only where `weight` is over nought). */
  ahead = 0.5;
  behind = 0.5;
  /** In: whether both heights are known (a far ground nobody holds answers nothing, and the pitch is then held). */
  known = false;
  /** In: metres between the body's middle and where the ground is read, ahead and behind. */
  along = 0.5;
  /** In: the frame's seconds. */
  dt = 0.5;
  /** In: metres from the drawn group's origin down to the ground under the body (what `apply` turns it about). */
  feet = 0.5;
  /** Out of `step`: the pitch the body is drawn at, radians, nose up for a rise ahead. */
  pitch = 0.5;
  /** Seconds since the ground was last read (`due`). */
  since = 0.5;

  constructor() {
    this.dist = 0;
    this.weight = 0;
    this.ahead = 0;
    this.behind = 0;
    this.along = 1;
    this.dt = 0;
    this.feet = 0;
    this.pitch = 0;
    this.since = TILT_READ_EVERY;
  }

  /**
   * Whether the caller reads the ground this frame (after `measure`, with `dt` written): at once when the tilt comes in, then
   * every `TILT_READ_EVERY` seconds while it stays in, the heights kept between; never where the weight is nought, which
   * forgets them, so the next time in reads afresh.
   */
  due(): boolean {
    if (!(this.weight > 0)) {
      this.known = false;
      this.since = TILT_READ_EVERY;
      return false;
    }
    this.since += this.dt;
    // (A hair short counts: six sixtieths summed fall just under a tenth.)
    if (this.since < TILT_READ_EVERY - 1e-9) return false;
    // The remainder carried, so the reads keep the clock's time at any rate; a long frame never owes a run of them.
    this.since -= TILT_READ_EVERY;
    if (this.since > TILT_READ_EVERY) this.since = 0;
    return true;
  }

  /** `dist` from the camera (`TILT_VIEW`) to `at`, and the share of the tilt there (`weigh`); nought where no view is known. */
  measure(at: { readonly x: number; readonly y: number; readonly z: number }): void {
    if (!TILT_VIEW.known) this.dist = 0;
    else {
      const dx = at.x - TILT_VIEW.x;
      const dy = at.y - TILT_VIEW.y;
      const dz = at.z - TILT_VIEW.z;
      this.dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    this.weigh();
  }

  /** The share of the tilt at `dist`: nought to `tiltFrom` less half the band, all of it past the band, a smooth step between. */
  weigh(): void {
    const half = CROWD_TUNE.tiltBand * 0.5;
    const from = CROWD_TUNE.tiltFrom - half;
    if (!(half > 0)) {
      this.weight = this.dist >= CROWD_TUNE.tiltFrom ? 1 : 0;
      return;
    }
    const u = (this.dist - from) / (2 * half);
    this.weight = u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
  }

  /**
   * The pitch eased toward the ground's: its slope from ahead to behind, by `tiltShare`, held to `tiltMost`, times the
   * weight; nought near the camera; held where the ground is unknown. An exact decay over `tiltEase`, so the same at every
   * frame rate.
   */
  step(): void {
    let target = 0;
    if (this.weight > 0) {
      if (!this.known || !(this.along > 0)) target = this.pitch;
      else {
        const most = CROWD_TUNE.tiltMost * DEG;
        let p = Math.atan2(this.ahead - this.behind, 2 * this.along) * CROWD_TUNE.tiltShare;
        if (p > most) p = most;
        else if (p < -most) p = -most;
        target = p * this.weight;
      }
    }
    const ease = CROWD_TUNE.tiltEase;
    const k = ease > 0 ? 1 - Math.exp(-this.dt / ease) : 1;
    this.pitch += (target - this.pitch) * k;
    // Come back to level exactly, never a tilt too small to see left on forever.
    if (target === 0 && this.pitch < 1e-5 && this.pitch > -1e-5) this.pitch = 0;
  }

  /** Back to level at once (a body stood somewhere new). */
  reset(): void {
    this.pitch = 0;
    this.known = false;
    this.since = TILT_READ_EVERY;
  }

  /**
   * The drawn group, already placed and turned as the body stands, pitched by `pitch` about its own sideways axis and moved
   * so the point `feet` metres under its origin (the ground under the body) stays where it was. Nothing at level.
   */
  apply(group: THREE.Object3D): void {
    const p = this.pitch;
    const feet = this.feet;
    if (p === 0) return;
    const c = Math.cos(p);
    const s = Math.sin(p);
    // Nose up is a turn of -p about the body's own x (its forward is +z): (-sin p/2, 0, 0, cos p/2). Every number goes into
    // three's records by their fields and every call is handed records only, so nothing is made where the compiler does not
    // build a call in (three's own `setFromAxisAngle` is handed the angle, and `setFromUnitVectors` normalises through a
    // length handed back: both were caught making a number a frame in a fresh process now and then). `turn` belongs to no
    // object, so its fields are written as they stand, with nothing to tell.
    turnFields._x = -Math.sin(p * 0.5);
    turnFields._y = 0;
    turnFields._z = 0;
    turnFields._w = Math.cos(p * 0.5);
    shift.x = 0;
    shift.y = feet * (c - 1);
    shift.z = -feet * s;
    shift.applyQuaternion(group.quaternion);
    group.quaternion.multiply(turn);
    group.position.add(shift);
  }
}
