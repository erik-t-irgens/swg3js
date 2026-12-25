// The shells there are in the world now: what the ships that fly close round something very big meet of it (`Group.shell`). A
// hull carries its own (`Vehicle`), and a thing a space zone stands is given one here (`LayoutStreamer`, the Star Destroyer of
// Deep Space): the same one closed surface out of the same file (`hullShapes.ts`), and to a ship the same thing to slide along,
// but that this one never moves.
//
// Kept apart from the vehicle, so what stands a zone's things knows nothing of how one flies.
import * as THREE from 'three';
import { Group, groups, RAPIER, type Physics } from '../core/physics.ts';
import type { Shell } from './hullWrap.ts';
import type { Vehicle } from './vehicle.ts';

/**
 * A shell is met from outside alone, and smoothly over the edges between its triangles, so a ship with its nose through is not
 * held by the faces round its nose. One whose middle is inside would be held by it, and meets none of it (`Vehicle.stepInside`).
 */
export const SHELL_FLAGS = RAPIER.TriMeshFlags.ORIENTED | RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES;
/** The shell of what stands still: the outlines of ships on the move meet it, and nothing else does. */
export const SHELL_STILL = groups(Group.shell, Group.solid);
/** The groups of plating with a shell round it: as `g`, but that the outlines of ships are left to the shell. */
export const leftToShell = (g: number): number => (g & ~Group.solid) >>> 0;

export interface Shelled {
  readonly shell: RAPIER.Collider;
  /** How many triangles the engine kept of it. */
  readonly faces: number;
  /** From its middle to its farthest corner, or a little more (m). */
  readonly reach: number;
  /** The hull that carries it, which says itself where it is; null for what stands where `middle` and `turn` say. */
  readonly hull: Vehicle | null;
  readonly middle: THREE.Vector3;
  readonly turn: THREE.Quaternion;
}

/** Every shell there is, which a ship on the move looks ahead for (`Vehicle.keepOffShells`). */
export const SHELLED: Shelled[] = [];

/** File a hull's shell. */
export function shellOn(hull: Vehicle, shell: RAPIER.Collider, reach: number): Shelled {
  const s: Shelled = { shell, faces: shell.indices()!.length / 3, reach, hull, middle: new THREE.Vector3(), turn: new THREE.Quaternion() };
  SHELLED.push(s);
  return s;
}

/** The shell of a thing that stands at `at`, turned by `turn`, for good: made and filed. It rubs as any wall does. */
export function standShell(physics: Physics, { points, tris }: Shell, at: { readonly x: number; readonly y: number; readonly z: number }, turn: THREE.Quaternion): RAPIER.Collider {
  const box = new THREE.Box3().setFromArray(points);
  const middle = box.getCenter(new THREE.Vector3()).applyQuaternion(turn).add(at as THREE.Vector3);
  const shell = physics.world.createCollider(
    RAPIER.ColliderDesc.trimesh(points, tris, SHELL_FLAGS)
      .setTranslation(at.x, at.y, at.z)
      .setRotation({ x: turn.x, y: turn.y, z: turn.z, w: turn.w })
      .setFriction(0.8)
      .setCollisionGroups(SHELL_STILL),
  );
  physics.markOutline(shell, true);
  SHELLED.push({ shell, faces: shell.indices()!.length / 3, reach: box.getSize(new THREE.Vector3()).length() / 2, hull: null, middle, turn: turn.clone() });
  return shell;
}

const wayRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
const waySaw = new RAPIER.RayIntersection(0.5, { x: 0, y: 0, z: 0 }, RAPIER.FeatureType.Unknown, 0);
const axis = new THREE.Vector3();
const middleAt = new THREE.Vector3();
/**
 * Whether a place is inside a shell: the first face met along `way` and the first one met the other way are both met from
 * behind, which the engine tells by a face's number past the last of them. Two ways, for a shell has small folds, where one
 * may be told wrong; `containsPoint` asks the nearest corner, and is wrong of about one place in a hundred beside the surface.
 * (`way` is turned about.)
 */
export function insideShell(shell: RAPIER.Collider, at: THREE.Vector3, way: THREE.Vector3, faces: number): boolean {
  wayRay.origin = at;
  wayRay.dir = way;
  for (let ways = 0; ways < 2; ways++) {
    const saw = shell.castRayAndGetNormal(wayRay, 1e5, true, waySaw);
    if (!saw || !(saw.featureId! >= faces)) return false;
    way.negate();
  }
  return true;
}
/**
 * The same, asked along three ways, for a place nothing is known of: one just outside a fold may be told wrong along one of them,
 * and a ship told it is inside would fly in.
 */
export function shutIn(shell: RAPIER.Collider, at: THREE.Vector3, faces: number): boolean {
  return insideShell(shell, at, axis.set(1, 0, 0), faces) && insideShell(shell, at, axis.set(0, 1, 0), faces) && insideShell(shell, at, axis.set(0, 0, 1), faces);
}

/** The shell of this world of shapes that a place is inside, or null; one whose hull is a ghost now shuts nothing in. */
export function shutInBy(world: RAPIER.World, at: THREE.Vector3): Shelled | null {
  for (let i = 0; i < SHELLED.length; i++) {
    const big = SHELLED[i];
    if (big.hull?.ghosted || world.getCollider(big.shell.handle) !== big.shell) continue;
    if ((big.hull ? big.hull.middle(middleAt) : big.middle).distanceToSquared(at) > big.reach * big.reach) continue;
    if (shutIn(big.shell, at, big.faces)) return big;
  }
  return null;
}

/** Take a shell off the list, whoever's it was; anything that is none is let be. The collider goes with its owner's others. */
export function forgetShell(physics: Physics, shell: RAPIER.Collider): void {
  const at = SHELLED.findIndex((s) => s.shell === shell);
  if (at < 0) return;
  SHELLED.splice(at, 1);
  physics.markOutline(shell, false);
}
