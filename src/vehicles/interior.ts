// A ship's interior as its own still room: the meshes ride inside the hull in the world, but the
// physics lives in a world of the interior's own, in the hull's local frame, never rotated,
// with gravity straight down. Whoever is aboard walks, jumps and stands in that still room, and
// is drawn each frame where the hull's transform puts them. The hull can bank, loop or be thrown
// about and nobody inside feels it, which is how Garry's Mod's Gravity Hull Designator did it.
//
// The rooms come one of two ways: a separate interior model the ship's template names (the
// YT-1300s), or the hull model itself when it is a portal building, its rooms converted as
// cell:<index>:<name> nodes beside the shell, cell 0 (the yacht, the Sorosuub cruisers).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { cleanTrimesh, Group, groups, Physics, RAPIER, TRIMESH_FLAGS } from '../core/physics';
import { markActor } from '../world/portalRender';
import { sharedImages, type PictureHold } from '../world/sharedImages';
import { surfaces } from '../world/surfaces';
import { LIFT_CELL, liftStops, stopAt, type LiftStop } from '../world/lifts';
import { BRIDGE_ROOM } from './garageShips.ts';
import { EYE_OVER_PELVIS, SEATED_PELVIS_FALLBACK } from './cockpitSeat.ts';
import { shapeFromOutside } from './roomCut.ts';
import type { Vehicle } from './vehicle';
import { cellIndexOf, cellNameOf, ownCellIndex } from './cells.ts';
import { markSeeInside } from '../sky/air/airHazeMath.ts';

/** What the ships manifest says of an interior model: its cells and bounds, as a pack model carries them. */
export interface InteriorDef {
  bounds?: { min: number[]; max: number[] };
  cells?: { index: number; name: string; bounds: { min: number[]; max: number[] }; lights?: CellLight[]; portals?: { geometry: number; target: number; passable?: boolean }[] }[];
  /** The portal polygons in model space, which the cells' portals index: the lifts' stops are read off them. */
  portals?: { v: number[][]; i: number[] }[];
}

/** A cell's light from the portal file: type 0 ambient, 1 parallel, 2 point; Direct3D attenuation constants. */
export interface CellLight {
  type: number;
  color: number[];
  position: number[];
  direction: number[];
  attenuation: number[];
}

/** A room's point light, in the hull's frame, as the flash pool takes it. */
export interface RoomLight {
  pos: THREE.Vector3;
  color: number;
  intensity: number;
  distance: number;
  /** The room the light belongs to, for keeping its glow inside that room; absent on the world-space copies `roomLights` returns. */
  cell?: number;
}

/** The chair a ship with rooms is flown from, in the hull's frame: where its pilot's hips go, and the way they face. */
export interface PilotSeat {
  readonly hips: THREE.Vector3;
  readonly heading: number;
}

/**
 * What a ship's rooms ask of the hull they are inside, and the whole of it. Everything the class
 * below reads or writes of the hull goes through this, so the rooms themselves know nothing of
 * flight, collision, guns or a fit: a frame to live in, a name for the lift's title, the two places
 * a view is taken from, and the two flags that say somebody is in them.
 *
 * `Vehicle` satisfies it, and so does the stand-in hull another player's picture is given
 * (`src/net/remoteInterior.ts`). That stand-in is a real Vehicle rather than a bare object, because
 * `WalkableRoom.vehicle` is read as one at some thirty places outside these rooms -- the prompts, the
 * bolts' frame, the camera, the room air, the motion blur -- and narrowing every one of them is a
 * change for another day. This interface is what makes that day a small one: when those readers are
 * narrowed too, `vehicle` below becomes an `InteriorHost` and nothing in this file moves.
 */
export interface InteriorHost {
  /** The frame the rooms live in: their meshes hang under it and their physics is in its space. */
  readonly group: THREE.Object3D;
  /** What to call the hull, for a lift's title. */
  readonly spec: { readonly label: string };
  /** Where the view sits at the controls, in the hull's frame, and what put it there. */
  cockpit: [number, number, number] | null;
  eyeSource: string;
  /** Somebody is in the rooms: the hull shows its glass clear and counts itself occupied. */
  occupied: boolean;
  setGlassClear(on: boolean): void;
}

/** What names the way in among a room's hardpoints. */
const ENTRY_HARDPOINT = /spawn|entry|entrance|start|arriv|player_?start|boarding/i;
/** How bright a room's lights are over the client's values, as the world's rooms have them. */
const ROOM_LIGHT_SCALE = 3;

// Which cell a node is, and which it belongs to: the converter's one spelling of a cell's node,
// kept in `cells.ts` so the hull can ask it without loading the rooms, and handed on from here.
export { cellIndexOf, cellNameOf, ownCellIndex };

/** A hardpoint node's name without its hp: prefix (the loader keeps the original name in userData), or null. */
function hardpointNameOf(o: THREE.Object3D): string | null {
  const name = ((o.userData as { name?: string }).name ?? o.name) || '';
  const m = /^hp[:_]?(.+)$/i.exec(name);
  return m ? m[1] : null;
}


/**
 * How the meshes of a ship's rooms take part in the sun's shadows: each casts and receives, but one drawn as nothing (an invisible
 * pane, a collider only) casts nothing, and a passable piece of furniture keeps what the garage gave it. Every room of a hull model
 * (each cell past the shell), or `all` the meshes under `root` where the model is the rooms and nothing else.
 *
 * **Called before the rooms are prepared, never after** (`Garage.assemble`, `ShipInterior.load`): on WebGPU `receiveShadow` is in
 * the key a drawable's pipeline is found by, so a room given it once prepared was drawn by a pipeline nobody had built.
 */
export function shadeRooms(root: THREE.Object3D, all = false): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.passableFurniture || !(all || cellIndexOf(o) > 0)) return;
    m.castShadow = !drawnAsNothing(m);
    m.receiveShadow = true;
  });
}

/** Whether a mesh wears nothing but the invisible materials of a collider (a room's window opening). */
function drawnAsNothing(m: THREE.Mesh): boolean {
  const mats = Array.isArray(m.material) ? m.material : [m.material];
  return mats.length > 0 && mats.every((mat) => mat.userData.invisible);
}

/** How far across the floor an escape hatch may be for E to take it, metres: a step and an arm, since it is a small panel and nobody should have to find the one spot. */
const HATCH_REACH = 2;
/** How high over the feet its lower edge may be: the yacht's hangs over a person's head, 2.3 m up. */
const HATCH_HIGH = 3;

const inverse = new THREE.Matrix4();
const localA = new THREE.Vector3();
const localB = new THREE.Vector3();
const sizeTmp = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
export { LIFT_CELL };

export class ShipInterior {
  /** The interior's own physics world, in the hull's frame. */
  readonly physics: Physics;
  /** The rooms' meshes, whether a model of their own or the hull's cell nodes. */
  readonly group: THREE.Object3D;
  /** Where someone boarding stands, in the hull's frame. */
  readonly entry = new THREE.Vector3(0, 0.5, 0);
  /** The room's extent in the hull's frame, a little widened: outside it, whoever was aboard has fallen out. */
  readonly bounds = new THREE.Box3();
  /** How many rooms, when the model told them apart. */
  readonly cells: number;
  private colliders: RAPIER.Collider[] = [];
  /** The room nodes, to show only from inside when they are part of the hull model (a room drawn through the hull's skin looks wrong from outside). */
  private readonly rooms: THREE.Object3D[] = [];
  /** The parts of them that stand out through the hull, each as it is and as it is drawn from outside (`cutRooms`): without that, or not at all. */
  private readonly cuts: { readonly mesh: THREE.Mesh; readonly whole: THREE.BufferGeometry; readonly within: THREE.BufferGeometry | null }[] = [];
  /** Every room's box, for asking once a frame whether the eye is in one. */
  private readonly boxes: THREE.Box3[] = [];
  /** Somebody is aboard, and the eye is out of every room: what was last shown by. */
  private shown = false;
  private eyeOut = false;
  /** Where the pilot stands to take the controls, in the hull's frame: by the pilot's chair, else the front of the bridge, when the rooms have one. */
  pilotSpot: THREE.Vector3 | null = null;
  /** The pilot's chair among the rooms' furniture, which whoever has the controls sits in; null where the ship has none, and they stand. */
  pilotSeat: PilotSeat | null = null;
  /** The escape hatches among the rooms' furniture, each its box in the hull's frame: E beside one leaves the ship. */
  readonly hatches: THREE.Box3[] = [];
  /** The room each of them is in, by its index. */
  private readonly hatchCells: number[] = [];
  /** The rooms' point lights, in the hull's frame. */
  readonly lights: RoomLight[] = [];
  /** The rooms' hardpoints, in the hull's frame: seats, terminals and the way in, by name. */
  readonly hardpoints: { cell: number; name: string; pos: THREE.Vector3 }[] = [];
  private entryBox = new THREE.Box3();
  /** Each room's box in the hull's frame and its name from the model, for telling a lift shaft from a hallway. */
  private readonly cellBoxes = new Map<number, THREE.Box3>();
  private readonly cellNames = new Map<number, string>();
  /** The manifest's frame to the hull's: the garage re-centres a hull model, so its rooms' portals sit off by this. */
  private readonly modelOffset = new THREE.Vector3();
  /** The half turn the garage gave a hull authored back to front (`HULLS_FACING_BACK`); none for every other. */
  private readonly modelTurn = new THREE.Quaternion();

  /**
   * @param frame the object whose frame the room's physics is in: the hull's group.
   * @param meshes the room's meshes, each with its matrixWorld current.
   * @param owned whether the meshes are the interior's own model (removed and disposed with it) or the hull's.
   */
  /**
   * The hull these rooms are in, as everything outside them knows it. Nothing in this class reads it:
   * the class reads `host` (InteriorHost above), which is the same object seen as the little the rooms
   * really need.
   */
  readonly vehicle: Vehicle;
  /** The hull as these rooms need it, and the only way this class may reach it. */
  private readonly host: InteriorHost;

  private constructor(vehicle: Vehicle, group: THREE.Object3D, frame: THREE.Object3D, meshes: THREE.Mesh[], private readonly def: InteriorDef, gravity: number, private readonly owned: boolean) {
    this.vehicle = vehicle;
    this.host = vehicle;
    this.physics = Physics.local(gravity);
    this.group = group;
    const w = this.physics.world;
    let triangles = 0;
    frame.updateMatrixWorld(true);
    const frameInverse = new THREE.Matrix4().copy(frame.matrixWorld).invert();
    const measured = new THREE.Box3();
    const cellBoxes = this.cellBoxes;
    const corner = new THREE.Vector3();
    for (const m of meshes) {
      const posAttr = m.geometry.getAttribute('position');
      if (!posAttr || posAttr.count < 3 || posAttr.itemSize !== 3 || (posAttr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) continue;
      const idx = m.geometry.getIndex();
      const raw = idx ? new Uint32Array(idx.array as ArrayLike<number>) : Uint32Array.from({ length: posAttr.count - (posAttr.count % 3) }, (_, i) => i);
      const clean = cleanTrimesh(new Float32Array(posAttr.array as ArrayLike<number>), raw);
      if (!clean) continue;
      const indices = clean.indices;
      // The mesh's own place within the hull, since the colliders are in the hull's frame.
      const local = new THREE.Matrix4().copy(frameInverse).multiply(m.matrixWorld);
      const p = new THREE.Vector3();
      const q = new THREE.Quaternion();
      const s = new THREE.Vector3();
      local.decompose(p, q, s);
      const desc = RAPIER.ColliderDesc.trimesh(clean.vertices, indices, TRIMESH_FLAGS)
        .setTranslation(p.x, p.y, p.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
        .setFriction(0.8)
        .setCollisionGroups(groups(Group.interior, Group.all));
      this.colliders.push(w.createCollider(desc));
      triangles += indices.length / 3;
      // An invisible pane (a room's window opening) is a collider only: drawn as nothing. (What the rooms cast and receive was
      // settled before they were prepared, `shadeRooms`; nothing here may move what a pipeline is keyed by.)
      if (drawnAsNothing(m)) m.visible = false;
      // The mesh's box in the hull's frame, and its cell's.
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox!;
      const box = new THREE.Box3();
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(local);
        box.expandByPoint(corner);
      }
      measured.union(box);
      const cell = cellIndexOf(m);
      if (cell > 0) (cellBoxes.get(cell) ?? cellBoxes.set(cell, new THREE.Box3()).get(cell)!).union(box);
    }
    // The manifest's boxes are in the model's own frame, which for a hull's rooms is not the
    // vehicle's (the garage re-centres the model), so those go by what was measured here.
    const b = owned ? def.bounds : undefined;
    if (b) this.bounds.set(new THREE.Vector3(b.min[0], b.min[1], b.min[2]), new THREE.Vector3(b.max[0], b.max[1], b.max[2]));
    else this.bounds.copy(measured);
    this.bounds.expandByScalar(1.5);
    this.boxes.push(...cellBoxes.values());
    this.cells = Math.max(cellBoxes.size, (def.cells ?? []).filter((c) => c.index > 0).length);
    // The entry: a spot on the floor of the first room (an entry, lobby or airlock by name when
    // there is one, else the lowest-numbered), found in the room's own physics.
    const named = /entry|entrance|lobby|airlock|ramp|hall|corridor|foyer/i;
    const cellNames = this.cellNames;
    for (const m of meshes) {
      const c = cellIndexOf(m);
      if (c > 0 && !cellNames.has(c)) cellNames.set(c, cellNameOf(m));
    }
    const ordered = [...cellBoxes.keys()].sort((a, c) => a - c);
    const preferred = ordered.find((c) => named.test(cellNames.get(c) ?? '')) ?? ordered[0];
    const first = owned ? (def.cells ?? []).find((c) => c.index === preferred) : undefined;
    const box = first ? new THREE.Box3(new THREE.Vector3(...(first.bounds.min as [number, number, number])), new THREE.Vector3(...(first.bounds.max as [number, number, number]))) : (preferred !== undefined ? cellBoxes.get(preferred) : undefined) ?? this.bounds.clone().expandByScalar(-1.5);
    this.entryBox = box;
    // The engine's scene queries only see colliders after a step: without one, every ray cast
    // here missed everything and the entry fell back to the box's edge (in a wall, or under the deck).
    // Through `stepOnce`, never the raw call: that is the step that keeps the engine's own collision
    // cache honest and catches a throw (src/core/physics.ts, `keeper`).
    this.physics.stepOnce();
    this.findEntry(box);
    console.info(`ship interior (${owned ? 'its own model' : 'rooms of the hull model'}): ${this.colliders.length} colliders, ${triangles} triangles, ${this.cells} cells; entry at ${this.entry.toArray().map((v) => v.toFixed(1)).join(',')}`);
  }

  /**
   * A standing spot in a room: floors are sought under a grid of points across the room's box,
   * each needing head room above and elbow room around, and the one nearest the room's middle
   * wins. The box's middle alone stood the boarder in a pit, a wall or an open stairwell.
   */
  private findEntry(box: THREE.Box3): void {
    const centre = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const best = this.findSpot(box, centre);
    if (best) this.entry.copy(best);
    else {
      // No floor with room found: the middle, on whatever is under it.
      this.entry.copy(centre);
      const down = this.physics.groundDistance(centre.x, box.max.y - 0.05, centre.z, size.y + 1);
      this.entry.y = down !== null ? box.max.y - 0.05 - down + 0.15 : box.min.y + 0.3;
      console.warn('ship interior: no clear floor found in the entry room; standing the boarder at its middle');
    }
  }

  /**
   * The pilot's place. First SOE's own chair, where the rooms have it (`isPilotChair`, hung with their furniture): its pilot sits in
   * it and looks out from there, and takes the controls from the clear floor behind it. Else the front of the bridge (a cell
   * named for it; the Star Destroyer's is its `commandeck`), standing, which is a guess: where a bridge has two decks or a wall in
   * front, as the gunships' and the Decimator's have, it is a wall one looks at. Rooms with neither have none, and the ship is flown
   * from its seat outside.
   */
  private findPilotSpot(): void {
    if (this.findPilotSeat()) return;
    const boxes = new Map<number, THREE.Box3>();
    const names = new Map<number, string>();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      const cell = cellIndexOf(o);
      if (!m.isMesh || cell <= 0) return;
      if (!names.has(cell)) names.set(cell, cellNameOf(o));
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const box = m.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().copy(this.host.group.matrixWorld).invert().multiply(m.matrixWorld));
      (boxes.get(cell) ?? boxes.set(cell, new THREE.Box3()).get(cell)!).union(box);
    });
    const bridge = [...names.entries()].find(([, n]) => BRIDGE_ROOM.test(n))?.[0];
    if (bridge === undefined) return;
    const box = boxes.get(bridge)!;
    // Toward the nose (+Z in the hull's frame), on the bridge's centre line.
    const target = new THREE.Vector3((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, box.max.z);
    const spot = this.findSpot(box, target);
    if (!spot) return;
    this.pilotSpot = spot;
    // The view from the controls: standing eyes over the spot.
    this.host.cockpit = [spot.x, spot.y + 1.55, spot.z];
    this.host.eyeSource = 'bridge';
    console.info(`ship interior: the controls are at the front of "${names.get(bridge)}", ${spot.toArray().map((n) => n.toFixed(1)).join(',')}`);
  }

  /** The pilot's chair among the furniture: the seat, the floor beside it and the seated eyes; false where there is none. */
  private findPilotSeat(): boolean {
    let chair: THREE.Object3D | null = null;
    this.group.traverse((o) => {
      if (o.userData.pilotChair) chair ??= o;
    });
    const node = chair as THREE.Object3D | null;
    if (!node) return false;
    const inv = new THREE.Matrix4().copy(this.host.group.matrixWorld).invert();
    const at = node.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    const ahead = new THREE.Vector3(0, 0, 1).transformDirection(new THREE.Matrix4().multiplyMatrices(inv, node.matrixWorld));
    const heading = Math.atan2(ahead.x, ahead.z);
    // The chair's own `player` point is the sitter's hips, as a vehicle's is.
    let hips: THREE.Vector3 | null = null;
    node.traverse((o) => {
      if (!hips && hardpointNameOf(o) === 'player') hips = o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    });
    const seat = (hips as THREE.Vector3 | null) ?? at.clone().add(localA.set(0, SEATED_PELVIS_FALLBACK[1], 0));
    this.pilotSeat = { hips: seat, heading };
    // Behind the chair, a step from it, on the deck it stands on and in its room; a cockpit too close for that is stood up in where the chair is.
    const behind = at.clone().addScaledVector(ahead.setY(0).normalize(), -0.9);
    const near = new THREE.Box3(new THREE.Vector3(at.x - 1.8, at.y - 0.2, at.z - 1.8), new THREE.Vector3(at.x + 1.8, at.y + 1, at.z + 1.8));
    const room = this.cellBoxes.get(cellIndexOf(node));
    this.pilotSpot = this.findSpot(room ? near.intersect(room) : near, behind) ?? at.clone().add(localA.set(0, 0.15, 0));
    const [x, y, z] = EYE_OVER_PELVIS;
    const eye = new THREE.Vector3(x, y, z).applyAxisAngle(UP, heading).add(seat);
    this.host.cockpit = [eye.x, eye.y, eye.z];
    this.host.eyeSource = 'chair';
    console.info(`ship interior: the controls are at the pilot's chair, ${at.toArray().map((n) => n.toFixed(1)).join(',')}, taken from ${this.pilotSpot.toArray().map((n) => n.toFixed(1)).join(',')}`);
    return true;
  }

  private findHatches(): void {
    const frame = this.host.group;
    const inv = new THREE.Matrix4().copy(frame.matrixWorld).invert();
    this.group.traverse((o) => {
      if (!o.userData.escapeHatch) return;
      const box = new THREE.Box3();
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!m.isMesh) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        box.union(m.geometry.boundingBox!.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
      });
      if (box.isEmpty()) return;
      this.hatches.push(box);
      this.hatchCells.push(cellIndexOf(o));
    });
  }

  /** Whether someone standing at `pos` (their feet, in the hull's frame) is by an escape hatch: near it across the floor, in the room it hangs in. */
  atHatch(pos: THREE.Vector3): boolean {
    for (let i = 0; i < this.hatches.length; i++) {
      const { min, max } = this.hatches[i];
      if (max.y < pos.y - 0.3 || min.y > pos.y + HATCH_HIGH) continue;
      const x = Math.max(min.x - pos.x, pos.x - max.x, 0);
      const z = Math.max(min.z - pos.z, pos.z - max.z, 0);
      if (x * x + z * z > HATCH_REACH * HATCH_REACH) continue;
      const room = this.cellBoxes.get(this.hatchCells[i]);
      if (room && (pos.x < room.min.x - 0.3 || pos.x > room.max.x + 0.3 || pos.z < room.min.z - 0.3 || pos.z > room.max.z + 0.3)) continue;
      return true;
    }
    return false;
  }

  /** The standing spot nearest the nth escape hatch, for the console; null where there is none or no floor is clear before it. */
  beforeHatch(n: number): THREE.Vector3 | null {
    const box = this.hatches[n];
    if (!box) return null;
    const near = box.clone().expandByVector(localA.set(1.5, 2.5, 1.5));
    const room = this.cellBoxes.get(this.hatchCells[n]);
    return this.findSpot(room ? near.intersect(room) : near, box.getCenter(new THREE.Vector3()));
  }

  /** A standing spot on a floor within a box, nearest a target point, with head and elbow room; null when there is none. */
  private findSpot(box: THREE.Box3, target: THREE.Vector3): THREE.Vector3 | null {
    const centre = target;
    const size = box.getSize(new THREE.Vector3());
    const steps = 7;
    type Spot = { x: number; y: number; z: number; d: number };
    const found: { best: Spot | null } = { best: null };
    const w = this.physics.world;
    const clear = (x: number, y: number, z: number, dx: number, dz: number, reach: number) => w.castRay(new RAPIER.Ray({ x, y, z }, { x: dx, y: 0, z: dz }), reach, true) === null;
    // A floor is wanted under a ceiling first (the top of a room's roof is a floor to a ray from
    // above, and standing there put the boarder in the hull's skin); a roofless bay comes second.
    for (const wantCeiling of [true, false]) {
      for (let i = 0; i < steps; i++) {
        for (let j = 0; j < steps; j++) {
          const x = box.min.x + ((i + 0.5) / steps) * size.x;
          const z = box.min.z + ((j + 0.5) / steps) * size.z;
          const d = Math.hypot(x - centre.x, z - centre.z);
          if (found.best && d >= found.best.d) continue;
          // The floors from the top down; the lowest that has room is the one, so the roof loses to the deck.
          const floors = this.physics.floorsAt(x, z, box.max.y + 0.5, box.min.y - 0.5).reverse();
          for (const y of floors) {
            // Head room: nothing within 1.9 m above the floor; a ceiling within 15 m; elbow room: nothing within 0.5 m around the waist.
            const up = w.castRay(new RAPIER.Ray({ x, y: y + 0.1, z }, { x: 0, y: 1, z: 0 }), wantCeiling ? 15 : 1.9, true);
            if (up && up.timeOfImpact < 1.9) continue;
            if (wantCeiling && !up) continue;
            const waist = y + 0.9;
            if (!clear(x, waist, z, 1, 0, 0.5) || !clear(x, waist, z, -1, 0, 0.5) || !clear(x, waist, z, 0, 1, 0.5) || !clear(x, waist, z, 0, -1, 0.5)) continue;
            found.best = { x, y, z, d };
            break;
          }
        }
      }
      if (found.best) break;
    }
    const best = found.best;
    return best ? new THREE.Vector3(best.x, best.y + 0.15, best.z) : null;
  }

  /**
   * The materials of an interior model of its own, so whoever built these rooms can take them out of
   * the world's sets when it takes the rooms down (`World.forgetMaterials`: the portal renderer's set
   * and the shadow cascades' map are both strong). Empty for rooms that are part of the hull model,
   * whose materials are the hull's and are neither ours to forget nor ours to dispose.
   */
  readonly ownMaterials: THREE.Material[] = [];

  /** What such a model holds of the game's one list of pictures, given back as the rooms come down; null for the hull's own rooms. */
  private pictures: PictureHold | null = null;

  /**
   * Load an interior model and hang it inside a hull, with its own physics world at the planet's gravity.
   *
   * `opts.hidden` hangs it out of sight, for rooms that must not show until somebody is in them (a hull
   * somebody else flies, whose rooms would otherwise be seen through its skin from outside); `opts.prepare`
   * is given the loaded scene before the rooms are measured, so its materials join the world's schemes and
   * its programs are built before any frame draws them.
   */
  static async load(vehicle: Vehicle, url: string, def: InteriorDef, gravity: number, opts: { hidden?: boolean; prepare?: (roots: THREE.Object3D[]) => Promise<void> } = {}): Promise<ShipInterior> {
    const gltf = await surfaces.withPlugin(new GLTFLoader()).register((parser) => sharedImages.plugin(parser)).loadAsync(url);
    // Its pictures are the game's one list's: another hull of the kind, flown by anybody, has its rooms wearing the same ones.
    const pictures = await sharedImages.land(gltf, true);
    // Rooms are never rained on: every material is marked dry before the scan can meet it (each
    // load makes materials of its own, so nothing outside these rooms shares them). And each is
    // marked as the ship's inside (`markSeeInside`) before the preparation below builds its programs,
    // so the clouds carry none in front of these rooms while the camera is among them.
    const mine: THREE.Material[] = [];
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        mat.userData.dry = true;
        markSeeInside(mat);
        if (!mine.includes(mat)) mine.push(mat);
      }
    });
    // Out of sight until somebody is in them, when that is what was asked for: set before the scene
    // is hung, so no frame ever draws them.
    if (opts.hidden) gltf.scene.visible = false;
    // Inside the hull: the model's frame is the hull's, so the room moves, banks and rolls with it.
    vehicle.group.add(gltf.scene);
    markActor(gltf.scene);
    // Its materials join the world's schemes and its programs are built now, not on the frame it is
    // first drawn: a room shown in play must compile nothing. Its shadows first, which the programs are keyed by.
    shadeRooms(gltf.scene, true);
    try {
      if (opts.prepare) await opts.prepare([gltf.scene]);
      const meshes: THREE.Mesh[] = [];
      gltf.scene.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
      });
      const interior = new ShipInterior(vehicle, gltf.scene, vehicle.group, meshes, def, gravity, true);
      interior.ownMaterials.push(...mine);
      interior.pictures = pictures;
      return interior;
    } catch (err) {
      // Nobody is handed these rooms, so nobody can take them down: they come off the hull here.
      vehicle.group.remove(gltf.scene);
      pictures.give();
      throw err;
    }
  }

  /**
   * The rooms the hull model itself carries, when it is a portal building: every cell but the
   * shell becomes the room, in the hull's frame, so the ship needs no interior file of its own.
   * Null when the hull has no rooms.
   */
  static fromHull(vehicle: Vehicle, gravity: number, def: InteriorDef = {}): ShipInterior | null {
    const meshes: THREE.Mesh[] = [];
    const rooms: THREE.Object3D[] = [];
    vehicle.group.traverse((o) => {
      const cell = cellIndexOf(o);
      const m = o as THREE.Mesh;
      if (cell <= 0) return;
      // The cell's own node, not the meshes under it (showing those again would show a window's invisible pane).
      if (ownCellIndex(o) >= 0 && ownCellIndex(o.parent) < 0) rooms.push(o);
      // A seat of the ship's own furniture (the interior layout files' wave, `Garage.hangFurniture`) is drawn and never
      // solid, as a seat is everywhere else: whoever stands at the controls beside it is never pushed off.
      if (m.isMesh && !m.userData.passableFurniture) meshes.push(m);
    });
    if (!meshes.length) return null;
    const interior = new ShipInterior(vehicle, vehicle.group, vehicle.group, meshes, def, gravity, false);
    interior.rooms.push(...rooms);
    for (const m of meshes) {
      const within = m.visible ? shapeFromOutside(m) : m.geometry;
      if (within !== m.geometry) interior.cuts.push({ mesh: m, whole: m.geometry, within });
    }
    interior.readHardpointsAndLights(def);
    interior.findPilotSpot();
    interior.findHatches();
    interior.reveal(false);
    return interior;
  }

  /**
   * Show or hide the rooms that are part of the hull model. The game's rooms are often larger
   * than the hull that holds them and are only ever seen through its portals, so until the
   * windows are portals they show only to whoever is aboard. A separate interior model stays as
   * it is: it fits its hull.
   */
  reveal(aboard: boolean): void {
    this.shown = aboard;
    this.cutOff(false);
    for (const r of this.rooms) r.visible = aboard;
    // The hull's glass is the game's own solid pane while the rooms are hidden (nothing behind it
    // to see) and clear while someone is aboard, so those outside see them in (the vehicle's own
    // panes, shared with a pilot at the controls).
    this.host.occupied = aboard;
    this.host.setGlassClear(aboard);
  }

  /**
   * Told every frame by the view, for whoever is aboard: where the eye is, or null where it is somebody's own eyes in here. Some of
   * the game's rooms are larger than the ship and stand out through its skin: a lounge on top of the YT-1300, a hall beside the
   * corvette's neck, the walls of a gunship's bridge. What stands out is for whoever looks from among the rooms; from outside, as
   * from the view behind the ship, only what lies within the skin is drawn, so a bridge stays lit behind its windows.
   */
  seenFrom(eye: THREE.Vector3 | null): void {
    if (this.shown) this.cutOff(eye !== null && !this.holds(eye));
  }

  /** What stands out through the hull taken off the rooms, or put back. */
  private cutOff(out: boolean): void {
    if (out === this.eyeOut) return;
    this.eyeOut = out;
    for (const c of this.cuts) {
      if (c.within) c.mesh.geometry = out ? c.within : c.whole;
      else c.mesh.visible = !out;
    }
  }

  /** Whether a place in the world is in one of the rooms, by their boxes and a hand's breadth round them. */
  private holds(world: THREE.Vector3): boolean {
    const p = localA.copy(world).applyMatrix4(inverse.copy(this.host.group.matrixWorld).invert());
    for (let i = 0; i < this.boxes.length; i++) {
      const { min, max } = this.boxes[i];
      if (p.x > min.x - 0.1 && p.x < max.x + 0.1 && p.y > min.y - 0.1 && p.y < max.y + 0.1 && p.z > min.z - 0.1 && p.z < max.z + 0.1) return true;
    }
    return false;
  }

  /**
   * The rooms' hardpoints from the hull model (the loader keeps their names in userData) and
   * their lights from the manifest, both brought into the hull's frame; a hardpoint naming the
   * way in becomes the entry.
   */
  private readHardpointsAndLights(def: InteriorDef): void {
    const v = this.host;
    v.group.updateMatrixWorld(true);
    const groupInverse = new THREE.Matrix4().copy(v.group.matrixWorld).invert();
    v.group.traverse((o) => {
      const cell = cellIndexOf(o);
      if (cell > 0) {
        const name = hardpointNameOf(o);
        if (name !== null) this.hardpoints.push({ cell, name, pos: o.getWorldPosition(new THREE.Vector3()).applyMatrix4(groupInverse) });
      }
      // The model node the garage re-centred, and turned where the hull faced back: how it stands is the way out of the manifest's frame.
      if (cell === -1 && o.parent === v.group && o.children.some((c) => cellIndexOf(c) >= 0)) {
        this.modelOffset.copy(o.position);
        this.modelTurn.copy(o.quaternion);
      }
    });
    const byCell = new Map<number, string[]>();
    for (const hp of this.hardpoints) (byCell.get(hp.cell) ?? byCell.set(hp.cell, []).get(hp.cell)!).push(hp.name);
    if (this.hardpoints.length) console.info(`ship interior hardpoints: ${[...byCell.entries()].map(([c, names]) => `cell ${c}: ${names.join(', ')}`).join('; ')}`);
    const way = this.hardpoints.find((hp) => ENTRY_HARDPOINT.test(hp.name));
    if (way) {
      this.entry.copy(way.pos);
      // On the floor under it, if the hardpoint floats.
      const down = this.physics.groundDistance(way.pos.x, way.pos.y + 0.5, way.pos.z, 3);
      if (down !== null) this.entry.y = way.pos.y + 0.5 - down + 0.15;
      console.info(`ship interior: boarding at the "${way.name}" hardpoint, ${this.entry.toArray().map((n) => n.toFixed(1)).join(',')}`);
    }
    for (const c of def.cells ?? []) {
      if (c.index <= 0) continue;
      for (const l of c.lights ?? []) {
        if (l.type !== 2) continue;
        // Direct3D falloff 1 / (c + l d + q d^2) matched at 3 m to three's I / d^2, cut where it fades below 5%.
        const [ca, li, q] = l.attenuation;
        const at3 = 1 / Math.max(0.05, ca + 3 * li + 9 * q);
        let range = 40;
        for (let d = 1; d <= 40; d++) {
          if (1 / (ca + li * d + q * d * d) < at3 * 0.05) {
            range = d;
            break;
          }
        }
        this.lights.push({ pos: this.fromModel(new THREE.Vector3(l.position[0], l.position[1], l.position[2])), color: new THREE.Color(l.color[0], l.color[1], l.color[2]).getHex(), intensity: 9 * at3 * ROOM_LIGHT_SCALE, distance: range, cell: c.index });
      }
    }
    if (this.lights.length) console.info(`ship interior: ${this.lights.length} room lights`);
  }

  /**
   * The `count` room lights nearest a point in the hull's frame, their positions in the world, for the flash pool each frame. None while
   * the eye is outside the ship: a lamp of the pool knows nothing of the hull round it, and lay on its skin in bright white spots.
   */
  roomLights(near: THREE.Vector3, count: number, out: RoomLight[] = []): RoomLight[] {
    out.length = 0;
    if (!this.lights.length || this.eyeOut) return out;
    const sorted = this.lights.map((l) => ({ l, d: l.pos.distanceToSquared(near) })).sort((a, b) => a.d - b.d).slice(0, count);
    this.host.group.updateMatrixWorld(true);
    for (const { l } of sorted) out.push({ pos: l.pos.clone().applyMatrix4(this.host.group.matrixWorld), color: l.color, intensity: l.intensity, distance: l.distance });
    return out;
  }

  /** Whether a point in the hull's frame is still within the room. */
  contains(local: THREE.Vector3): boolean {
    return this.bounds.containsPoint(local);
  }

  /** The room a point in the hull's frame stands in (the smallest box holding it), or 0. */
  cellAt(local: THREE.Vector3): number {
    let best = 0;
    let bestVolume = Infinity;
    for (const [index, box] of this.cellBoxes) {
      if (local.x < box.min.x - 0.3 || local.x > box.max.x + 0.3 || local.y < box.min.y - 0.5 || local.y > box.max.y + 0.5 || local.z < box.min.z - 0.3 || local.z > box.max.z + 0.3) continue;
      const s = box.getSize(sizeTmp);
      const v = s.x * s.y * s.z;
      if (v < bestVolume) {
        bestVolume = v;
        best = index;
      }
    }
    return best;
  }

  /** A room's box in the hull's frame as measured from its meshes (the manifest's boxes are in the model's frame), or null. */
  cellBox(index: number): THREE.Box3 | null {
    return this.cellBoxes.get(index) ?? null;
  }

  /** The rooms a room opens onto, by the manifest's portals (both directions); none when the manifest has no portals. Allocates; callers keep the answer. */
  neighbourCells(index: number): number[] {
    const out: number[] = [];
    for (const c of this.def.cells ?? []) {
      for (const p of c.portals ?? []) {
        if (c.index === index && p.target > 0 && p.target !== index && !out.includes(p.target)) out.push(p.target);
        if (p.target === index && c.index > 0 && c.index !== index && !out.includes(c.index)) out.push(c.index);
      }
    }
    return out;
  }

  /**
   * Whether a point in the hull's frame stands in a lift shaft: a room the model names for an
   * elevator (elevator1, reactorlift, empelevator). The game's lifts were objects the server
   * spawned in these shafts; here the shaft itself is the lift, and the floors on its vertical
   * line are the stops.
   */
  inLift(local: THREE.Vector3): boolean {
    const cell = this.cellAt(local);
    return cell > 0 && LIFT_CELL.test(this.cellNames.get(cell) ?? '');
  }

  /**
   * The lift shaft a point in the hull's frame stands in: the stops it reaches (its doorways and
   * those of the shafts it opens into, lifts.ts), which one the point is at, and a title; null
   * outside a shaft or in one with a single level. The stops are in the model's own frame: the
   * hull's rooms are offset by the garage's re-centring, an interior model of its own is not.
   */
  liftHere(local: THREE.Vector3): { stops: LiftStop[]; current: number; title: string } | null {
    const cell = this.cellAt(local);
    if (cell <= 0 || !LIFT_CELL.test(this.cellNames.get(cell) ?? '')) return null;
    const stops = liftStops(this.def, cell);
    if (stops.length < 2) return null;
    return { stops, current: stopAt(stops, local.y - this.modelOffset.y), title: `${this.host.spec.label} · ${(this.cellNames.get(cell) ?? 'lift').replace(/_/g, ' ')}` };
  }

  /** Ride to one of a lift's stops: the spot through that doorway, in the hull's frame. */
  rideLift(stop: LiftStop): THREE.Vector3 {
    return this.fromModel(stop.at.clone());
  }

  /** A place of the manifest's frame carried into the hull's, in place. */
  private fromModel(at: THREE.Vector3): THREE.Vector3 {
    return at.applyQuaternion(this.modelTurn).add(this.modelOffset);
  }

  /** A world-space point in the hull's frame. */
  toLocal(world: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    this.host.group.updateMatrixWorld(true);
    inverse.copy(this.host.group.matrixWorld).invert();
    return out.copy(world).applyMatrix4(inverse);
  }

  /** A point in the hull's frame, in the world. */
  toWorld(local: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    this.host.group.updateMatrixWorld(true);
    return out.copy(local).applyMatrix4(this.host.group.matrixWorld);
  }

  /** The camera's block test, run in the room: world points in, the distance along from->to where the room blocks, or null. */
  cameraBlock(from: THREE.Vector3, to: THREE.Vector3): number | null {
    this.toLocal(from, localA);
    this.toLocal(to, localB);
    return this.physics.cameraBlock(localA, localB, null, true);
  }

  dispose(): void {
    if (this.owned) {
      // These rooms' materials are this spawn's alone and nothing disposes them: their animated surfaces go now.
      surfaces.forgetUnder(this.group);
      this.host.group.remove(this.group);
      this.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
      this.pictures?.give();
    } else {
      this.reveal(true);
      for (const c of this.cuts) c.within?.dispose();
    }
    this.physics.world.free();
    this.colliders = [];
  }
}
