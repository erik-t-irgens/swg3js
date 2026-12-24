// The note-taker for falls: when a person or a ship ends a frame under a floor it was above, one line is written down with
// the place, the speed, the frame rate and what the floor was, so the next such fall explains itself. It only reads: it
// asks the engine after its step, moves nobody and mends nothing, and it stays out of the player's own update.
//
// A person has gone through once their feet are `FALL_NOTE.deep` under a floor their middle was over a frame ago, a ship once
// its middle is. A step down, a jump, a run down a hill or a walk under a bridge crosses no floor and writes nothing; a body
// put somewhere else at once (a lift, a door, a journey) is not a fall either. Only a body on its way down asks anything.

import type R from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { LOOK_INSIDE, LOOK_OUTSIDE, RAPIER, type Physics } from '../core/physics.ts';

export const FALL_NOTE = {
  /** How far a person's feet have to be under the floor, metres: past anything a stair or a slope does to a body. */
  deep: 0.3,
  /** How long after a line the same body writes no other, seconds. */
  quiet: 3,
  /** How many lines are kept. */
  keep: 20,
};

/** One body as the note-taker remembers it between two frames. */
export interface Watched {
  had: boolean;
  x: number;
  y: number;
  z: number;
  inside: boolean;
  grounded: boolean;
  /** What it last stood on, and how long ago, seconds. */
  on: string;
  since: number;
  quiet: number;
}

export const newWatched = (): Watched => ({ had: false, x: 0.5, y: 0.5, z: 0.5, inside: false, grounded: false, on: '', since: 0.5, quiet: -0.5 });

export interface FallDeps {
  physics: Physics;
  /** The ground's height as the world draws it, or NaN where there is none (space, a world still loading). */
  groundAt(x: number, z: number): number;
  /** What a solid shape is, in words, or null. */
  nameOf(handle: number): string | null;
  /** The world's name, and where the game's own frame puts a point of it. */
  place(x: number, y: number, z: number): string;
  /** A line has been written. */
  told(line: string, who: string): void;
}

/** What a body is doing this frame, filled afresh by the caller: its feet (a ship's middle), and how tall it is over them. */
export const FALL_ASK = { x: 0.5, y: 0.5, z: 0.5, tall: 0.5, speed: 0.5, inside: false, grounded: false };

/** What is asked of a ship or a speeder (`Vehicle` is one). */
export interface FallHull {
  middle(out: THREE.Vector3): THREE.Vector3;
  readonly speed: number;
  readonly groundedPoints: number;
}
const hullMiddle = new THREE.Vector3();

/**
 * `FALL_ASK` filled for a hull: by its middle, never its underside, which stands a few centimetres in any ground that is not
 * level, so that every landing on a hill would read as a fall.
 */
export function askHull(v: FallHull): void {
  const a = FALL_ASK;
  v.middle(hullMiddle);
  a.x = hullMiddle.x;
  a.y = hullMiddle.y;
  a.z = hullMiddle.z;
  a.tall = 0;
  a.speed = v.speed;
  a.inside = false;
  a.grounded = v.groundedPoints > 0;
}

export class FallNotes {
  readonly lines: string[] = [];
  private readonly deps: FallDeps;
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  /** The frame's length, eased over about half a second: what the frame rate in a line is read from. */
  private pace = 1 / 60;
  private dt = 1 / 60;
  private steps = 0;

  constructor(deps: FallDeps) {
    this.deps = deps;
  }

  /** The frame begins: how long it was and how many steps of the engine it took. */
  frame(dt: number, steps: number): void {
    this.dt = dt;
    this.steps = steps;
    this.pace += (dt - this.pace) * Math.min(1, dt * 2);
  }

  /** What stands still and can be a floor: no ship, no creature, no crate. */
  private readonly floor = (c: R.Collider): boolean => this.deps.physics.stillOrWall(c);

  /** One body, from `FALL_ASK`; `watch` false for one that is carried, flown through things or being put somewhere. */
  look(w: Watched, who: string, watch: boolean): void {
    const a = FALL_ASK;
    w.quiet -= this.dt;
    w.since += this.dt;
    const jumped = 5 + a.speed * 2 * Math.max(this.dt, this.steps / 60);
    if (watch && w.had && w.inside === a.inside && (a.x - w.x) ** 2 + (a.y - w.y) ** 2 + (a.z - w.z) ** 2 < jumped * jumped) {
      if (a.y < w.y - 1e-3) this.crossed(w, who);
      if (a.grounded) w.since = 0;
      else if (w.grounded) w.on = this.under(w.x, w.y + 0.3, w.z, w.inside);
    }
    w.had = watch;
    w.x = a.x;
    w.y = a.y;
    w.z = a.z;
    w.inside = a.inside;
    w.grounded = a.grounded;
  }

  /** The name of what is right under a point, for a body that has just left it. */
  private under(x: number, y: number, z: number, inside: boolean): string {
    const hit = this.deps.physics.topHit(x, z, y, 1.5, inside ? LOOK_INSIDE : LOOK_OUTSIDE, this.floor);
    return hit ? (this.deps.nameOf(hit.handle) ?? 'a floor') : 'nothing solid';
  }

  private crossed(w: Watched, who: string): void {
    const a = FALL_ASK;
    const deep = a.tall > 0 ? FALL_NOTE.deep : 0;
    // From its middle a frame ago to that much over its feet now: a floor on the way is one it went through.
    const from = w.y + a.tall / 2;
    const dx = a.x - w.x;
    const dy = a.y + deep - from;
    const dz = a.z - w.z;
    if (dy >= 0) return;
    const far = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const o = this.ray.origin;
    const d = this.ray.dir;
    o.x = w.x;
    o.y = from;
    o.z = w.z;
    d.x = dx / far;
    d.y = dy / far;
    d.z = dz / far;
    const hit = this.deps.physics.world.castRayAndGetNormal(this.ray, far, true, undefined, a.inside ? LOOK_INSIDE : LOOK_OUTSIDE, undefined, undefined, this.floor);
    let floorY = Number.NaN;
    let what = '';
    if (hit && Math.abs(hit.normal.y) > 0.5) {
      floorY = from + d.y * hit.timeOfImpact;
      what = this.deps.nameOf(hit.collider.handle) ?? 'a floor';
    } else if (!a.inside) {
      // The ground is drawn before it is solid, and is let go behind: a fall there meets nothing at all.
      const now = this.deps.groundAt(a.x, a.z);
      if (a.y + deep < now && from >= this.deps.groundAt(w.x, w.z)) {
        floorY = now;
        what = 'the ground, which had no solid shape there';
      }
    }
    if (!(floorY === floorY)) return;
    if (w.quiet <= 0) this.write(w, who, what, floorY);
    w.quiet = FALL_NOTE.quiet;
  }

  private write(w: Watched, who: string, what: string, floorY: number): void {
    const a = FALL_ASK;
    const f = (n: number): string => n.toFixed(1);
    const stood = w.grounded || w.since < 0.05 ? `standing on ${w.on || what} the moment before` : w.on ? `last stood on ${w.on}, ${f(w.since)} s before` : 'not seen standing before';
    const line = `${new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}: ${who} went through ${what} at ${this.deps.place(a.x, a.y, a.z)}, now ${f(floorY - a.y)} m under it, going ${f(a.speed)} m/s (${f((w.y - a.y) / Math.max(this.dt, 1e-3))} down), ${Math.round(1 / Math.max(this.pace, 1e-3))} frames a second (this one ${Math.round(this.dt * 1000)} ms, ${this.steps} step${this.steps === 1 ? '' : 's'}), ${a.inside ? 'indoors' : 'outdoors'}, ${stood}`;
    this.lines.push(line);
    if (this.lines.length > FALL_NOTE.keep) this.lines.shift();
    this.deps.told(line, who);
  }
}
