// Where a vehicle put down in front of somebody stands (`World.clearGround`: the garage's spawn, a model stood ready-made).
//
// Ahead first, every two metres over the first 24, which is all a small vehicle ever needs: a box of the vehicle's own size,
// half a metre off the ground, meeting nothing solid and no other vehicle. A second ship as long as the first can never pass it
// in 24 metres. So where those hold nowhere the search goes on along the same line, then in rings all the way round, nearest
// first, as far as the vehicle and the largest one near by need to stand clear of each other. Out there two things more are
// asked, which the first look does not ask: in those 24 metres a vehicle stands where it was put, on a hill or under a hangar's
// roof. The sky has to be open: a house is a hollow shell, and a box that fits inside one meets nothing. And a ship asks for
// ground it can lie on, judged by itself: the physics' ground is a heightfield, and that answers no box, however deep in a hill
// it lies. A ship is spawned level and its springs then lean it to the ground under it, so the ground is taken all along its
// footprint: no steeper than a ship lands on (`LANDING.tilt`), nowhere standing up into a hull that lies along it, and the ship
// is stood over the highest of it, to come down onto the rest. Water is a floor to it, as it is to any hovering hull.
//
// Never further than where the world's things have solid shapes, which stand near the player only: beyond that a spot in the
// middle of a house reads as open.
//
// Asked once a spawn, never on a frame.
import * as THREE from 'three';
import { Group, groups, RAPIER } from '../core/physics.ts';
import { LANDING, fitFloor, landingFoot, planeY, restPose, type FloorPlane, type HullBounds } from '../vehicles/landing.ts';

/** What the search reads of the world. */
export interface SpotWorld {
  readonly world: RAPIER.World;
  readonly vehicles: readonly { readonly pos: { readonly x: number; readonly z: number }; readonly radius: number }[];
  readonly terrain: { heightAt(x: number, z: number): number; waterHeightAt(x: number, z: number): number };
  /** How far from the player placed things have solid shapes (m). */
  readonly solidReach: number;
}

/** What is to be stood, and where from. */
export interface SpotAsk {
  readonly bounds: HullBounds;
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  /** Swims chest-deep rather than floating on the surface. */
  readonly animal?: boolean;
  /** Hovers and leans as a ship does, so past the first look the ground under it is one it can lie on. */
  readonly ship?: boolean;
}

export interface ClearSpot {
  readonly x: number;
  /** What it is stood over: the ground at the spot, or for a ship past the first look the highest ground under its footprint. */
  readonly y: number;
  readonly z: number;
  /** False where nowhere was clear: the spot is then the first one ahead, whatever stands there. */
  readonly clear: boolean;
}

/** How far ahead the first look goes past the first spot, and how far apart its spots are (m). */
const NEAR = 24;
const STEP = 2;
/** How high over a spot the sky has to be open (m): over any hall's roof. */
const SKY = 120;
/** How many places across a ship's footprint its ground is read, and how many along. */
const ACROSS = 3;
const ALONG = 5;
/**
 * The most the ground may stand over the plane a ship lies along (m): its springs carry its underside about a metre off that
 * plane, a little less at the ends since it does not take on the whole of a slope. Less than this finds nowhere on open hills.
 */
const BELLY = 0.75;
/** With a group: a query that passes none is not group-tested at all, and would find the things that are meant to be found only
 * by what is aimed at them -- another player's body, and the box round the hull they ride. */
const SOLID = groups(Group.all, Group.all);

/** What the game says where nowhere is clear. */
export const noClearGround = (label: string): string => `no clear ground near you for the ${label}: it stands ahead of you, in whatever is there`;

export function clearSpot(at: SpotWorld, ask: SpotAsk): ClearSpot {
  const { bounds: b, heading } = ask;
  const w = b.max[0] - b.min[0];
  const h = b.max[1] - b.min[1];
  const l = b.max[2] - b.min[2];
  const half = Math.max(w, l) / 2;
  // On the water rather than under it: a machine floats on the surface, an animal swims chest-deep.
  const floorAt = (x: number, z: number): number => Math.max(at.terrain.heightAt(x, z), at.terrain.waterHeightAt(x, z) - (ask.animal ? h * 0.55 : 0));
  const shape = new RAPIER.Cuboid(w / 2 + 0.3, h / 2, l / 2 + 0.3);
  const level = { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) };

  const samples = Array.from({ length: ACROSS * ALONG }, () => new THREE.Vector3());
  const plane: FloorPlane = { a: 0, b: 0, c: 0 };
  const steepest = THREE.MathUtils.degToRad(LANDING.tilt);
  const foot = landingFoot(null, b, new THREE.Vector3());
  /** How a ship lies on the ground `lieAt` read: its origin, from the spot, and its turn. */
  const lies = new THREE.Vector3();
  const lean = new THREE.Quaternion();
  /** The highest ground under a ship stood here, with `lies` and `lean` how it comes to lie on it; null where it cannot. */
  const lieAt = (x: number, z: number): number | null => {
    let top = -Infinity;
    for (let i = 0; i < samples.length; i++) {
      const side = ((i % ACROSS) / (ACROSS - 1) - 0.5) * w;
      const along = (Math.floor(i / ACROSS) / (ALONG - 1) - 0.5) * l;
      const dx = Math.cos(heading) * side + Math.sin(heading) * along;
      const dz = Math.cos(heading) * along - Math.sin(heading) * side;
      samples[i].set(dx, floorAt(x + dx, z + dz), dz);
      top = Math.max(top, samples[i].y);
    }
    fitFloor(samples, plane);
    if (restPose(plane, foot, 0, 0, heading, steepest, lies, lean) === null) return null;
    return samples.some((s) => s.y - planeY(plane, s.x, s.z) > BELLY) ? null : top;
  };

  const middle = new THREE.Vector3();
  /** The spot where the vehicle can stand at a place, or null; `beyond` the first look, on ground a ship can lie on and under the open sky. */
  const spotAt = (x: number, z: number, beyond: boolean): ClearSpot | null => {
    // A vehicle spawned this same frame is not in the physics queries yet, so those are checked by distance.
    if (at.vehicles.some((v) => Math.hypot(v.pos.x - x, v.pos.z - z) < v.radius + half + 0.5)) return null;
    let y = floorAt(x, z);
    let turn: RAPIER.Rotation = level;
    middle.set(x, y - b.min[1] + h / 2 + 0.5, z);
    if (beyond && ask.ship) {
      const top = lieAt(x, z);
      if (top === null) return null;
      y = top;
      turn = lean;
      middle.set(0, b.min[1] + h / 2, 0).applyQuaternion(lean).add(lies);
      middle.set(middle.x + x, middle.y + 0.5, middle.z + z);
    }
    let blocked = false;
    at.world.intersectionsWithShape(middle, turn, shape, () => {
      blocked = true;
      return false;
    }, undefined, SOLID);
    if (blocked) return null;
    if (beyond && at.world.castRay(new RAPIER.Ray(middle, { x: 0, y: 1, z: 0 }), SKY, true, undefined, SOLID)) return null;
    return { x, y, z, clear: true };
  };

  // Its own length and the largest one's near by past the first spot: clear of a hull standing there, whichever way it lies.
  let largest = 0;
  for (const v of at.vehicles) if (Math.hypot(v.pos.x - ask.x, v.pos.z - ask.z) - v.radius < at.solidReach) largest = Math.max(largest, v.radius);
  const first = l / 2 + 3;
  const far = Math.max(first + NEAR, Math.min(first + 2 * (half + largest), at.solidReach - half));
  for (let d = first; d <= far; d += STEP) {
    const s = spotAt(ask.x + Math.sin(heading) * d, ask.z + Math.cos(heading) * d, d > first + NEAR);
    if (s) return s;
  }
  // Round: rings as far apart as a quarter of the vehicle, the spots of each as far from one another, either side of ahead by
  // turns and so round to behind. No nearer than leaves whoever asked outside it whichever side it stands.
  const apart = Math.max(STEP, half / 2);
  for (let r = half + 3; r <= far; r += apart) {
    const n = Math.max(3, Math.ceil((Math.PI * r) / apart));
    for (let k = 1; k <= n; k++) {
      const turn = (k * Math.PI) / n;
      const right = spotAt(ask.x + Math.sin(heading + turn) * r, ask.z + Math.cos(heading + turn) * r, true);
      if (right) return right;
      if (k === n) break;
      const left = spotAt(ask.x + Math.sin(heading - turn) * r, ask.z + Math.cos(heading - turn) * r, true);
      if (left) return left;
    }
  }
  const x = ask.x + Math.sin(heading) * first;
  const z = ask.z + Math.cos(heading) * first;
  return { x, y: floorAt(x, z), z, clear: false };
}
