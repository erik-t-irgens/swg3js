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
// middle of a house reads as open. And never by a thing that is still to be made solid (`SpotWorld.waits`), for the same reason.
//
// Off the ground the same question is asked of a place on a room's floor (`clearInRoom`) and out in space (`clearAir`). A ship let
// go in flight is not moved: it asks for itself, and is solid once it has the room (`Vehicle.setGhost`).
//
// Asked once a spawn, never on a frame.
import * as THREE from 'three';
import { Group, groups, LOOK_INSIDE, RAPIER } from '../core/physics.ts';
import { LANDING, fitFloor, landingFoot, planeY, restPose, type FloorPlane, type HullBounds } from '../vehicles/landing.ts';
import { SHELLED, shutInBy } from '../vehicles/shells.ts';

/** What the search reads of the world. */
export interface SpotWorld {
  readonly world: RAPIER.World;
  readonly vehicles: readonly { readonly pos: { readonly x: number; readonly z: number }; readonly radius: number }[];
  readonly terrain: { heightAt(x: number, z: number): number; waterHeightAt(x: number, z: number): number };
  /** How far from the player placed things have solid shapes (m). */
  readonly solidReach: number;
  /** Whether something within so many metres of a place is still to be made solid: what reads as open there may be a wall in a moment. */
  readonly waits: SolidsWait;
}
/** `Physics.solidsWait`, as whoever asks for room is handed it. */
type SolidsWait = ((x: number, z: number, r: number) => boolean) | null;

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

/** Nowhere is clear, and whoever asked would rather have nothing stood than something stood in a wall. */
export class NoRoom extends Error {}

/** What the game says where nowhere is clear. */
export const noClearGround = (label: string): string => `no clear ground near you for the ${label}: it stands ahead of you, in whatever is there`;

/** Whether anything solid is in a shape held at a place. */
function filled(world: RAPIER.World, middle: THREE.Vector3, turn: RAPIER.Rotation, shape: RAPIER.Shape, solid = SOLID): boolean {
  return world.intersectionWithShape(middle, turn, shape, undefined, solid) !== null;
}

/** What the looks off the ground read of the world. */
export interface RoomyWorld {
  readonly world: RAPIER.World;
  readonly vehicles: readonly { readonly pos: Place; readonly radius: number }[];
  readonly waits: SolidsWait;
}
interface Place {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * Whether a hull stood on a room's floor at `spot`, turned by `heading`, stands clear: nothing in a box of its size half a metre
 * off that floor, no other vehicle by it, and no wall of the room between it and `from`, whoever called it up. Neither the ground
 * under the building is asked nor its outer walls, which a room often pokes through (`LOOK_INSIDE`).
 */
export function clearInRoom(at: RoomyWorld, b: HullBounds, heading: number, from: Place, spot: Place): boolean {
  const w = b.max[0] - b.min[0];
  const h = b.max[1] - b.min[1];
  const l = b.max[2] - b.min[2];
  if (at.vehicles.some((v) => Math.hypot(v.pos.x - spot.x, v.pos.y - spot.y, v.pos.z - spot.z) < v.radius + Math.max(w, l) / 2 + 0.5)) return false;
  if (at.waits?.(spot.x, spot.z, Math.max(w, l) / 2)) return false;
  const middle = new THREE.Vector3(spot.x, spot.y + h / 2 + 0.5, spot.z);
  const box = new RAPIER.Cuboid((w + 0.6) / 2, h / 2, (l + 0.6) / 2);
  if (filled(at.world, middle, { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) }, box, LOOK_INSIDE)) return false;
  const eyes = new THREE.Vector3(from.x, from.y + 1, from.z);
  const way = middle.sub(eyes);
  const far = way.length();
  return at.world.castRay(new RAPIER.Ray(eyes, way.divideScalar(far)), far, true, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC | RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC, LOOK_INSIDE) === null;
}

/** The ways a ship called up in space is looked for a place, best first: how far right, up and ahead of whoever called. */
const WAYS = [[0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [0, 0, -1], [1, 0, -1], [-1, 0, -1]].map(
  ([x, y, z]) => new THREE.Vector3(x, y, z).normalize(),
);

/** What the game says where nowhere in the air is clear. */
export const noClearAir = (label: string): string => `no room near you for the ${label}: it stands ahead of you, in whatever is there`;

/**
 * Where a ship called up out in space stands, level and turned by `heading`: its own nought. Whoever calls is in a ship themselves,
 * so it is ahead of them first, then to either side, above, below and behind, and further out by turns, where a box of its size
 * meets nothing solid, no other vehicle is by it, and it is not shut inside something very big. As far out as it and the largest
 * hull near by need to stand clear of each other.
 */
export function clearAir(at: RoomyWorld, b: HullBounds, from: Place, heading: number): Place & { readonly clear: boolean } {
  const w = b.max[0] - b.min[0];
  const h = b.max[1] - b.min[1];
  const l = b.max[2] - b.min[2];
  const half = Math.max(w, h, l) / 2;
  // (Tall enough for what it hovers over the place it is given: a metre and a half at most.)
  const shape = new RAPIER.Cuboid(w / 2 + 0.3, h / 2 + 1.5, l / 2 + 0.3);
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading);
  const nought = new THREE.Vector3((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2).applyQuaternion(turn).negate();
  const middle = new THREE.Vector3();
  const near = (v: RoomyWorld['vehicles'][number], p: Place): number => Math.hypot(v.pos.x - p.x, v.pos.y - p.y, v.pos.z - p.z) - v.radius;
  // A vehicle spawned this same frame is not in the physics queries yet, so those are checked by distance; but for one with a
  // shell, which has room for a ship well inside its own reach.
  const others = at.vehicles.filter((v) => !SHELLED.some((s) => s.hull === v));
  const spot = (clear: boolean): Place & { clear: boolean } => ({ x: middle.x + nought.x, y: middle.y + nought.y, z: middle.z + nought.z, clear });
  let largest = 0;
  for (const v of at.vehicles) if (near(v, from) < 2 * half + NEAR) largest = Math.max(largest, v.radius);
  const first = half + 3;
  const far = first + 2 * (half + largest);
  for (let r = first; r <= far; r += Math.max(STEP, half / 2)) {
    for (const way of WAYS) {
      middle.copy(way).applyQuaternion(turn).multiplyScalar(r).add(from as THREE.Vector3);
      if (!others.some((v) => near(v, middle) < half + 0.5) && !at.waits?.(middle.x, middle.z, half) && !filled(at.world, middle, turn, shape) && !shutInBy(at.world, middle)) return spot(true);
    }
  }
  middle.copy(WAYS[0]).applyQuaternion(turn).multiplyScalar(first).add(from as THREE.Vector3);
  return spot(false);
}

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
    if (at.waits?.(x, z, half)) return null;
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
    if (filled(at.world, middle, turn, shape)) return null;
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
