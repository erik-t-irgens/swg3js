// A hull's simple outline: a few convex parts that stand for a ship, a speeder or a pod against walls and against other
// ships, while people, shots, blades and the grapple meet its real plating (`vehicle.ts`, `Group.solid` and `Group.skin`).
//
// The parts are made beforehand on each player's own machine by the converter (`shapes`, tools/swg/hullshapes.mjs), one entry
// for each model file, in that file's own frame: a hull, a wing, an engine. Here a built vehicle is walked for the files it
// was put together from (`markShapes` wrote each one's name on it, and every copy carries it), and each one's parts are handed
// over where it stands, those on a wing with the wing they ride. So any fit a ship wears has the outline of the parts it wears.
//
// A model with no entry (no file yet, a pod put together from two) gets one wrap round it: whole, but every hollow filled.
import * as THREE from 'three';
import { cellIndexOf } from './cells.ts';
import { HULL_SHAPES_FILE, HULL_SHAPES_FORMAT, depthIn, wrapOf, type Wrap } from './hullWrap.ts';
import { partOf, underPivot } from './shipAssembly.ts';

/** One simple part of a hull: its corners, in the frame of `frame`. */
export interface SolidPart {
  /** x, y, z of each corner in `frame`'s own frame, before `frame`'s scale. */
  points: Float32Array;
  /** The node the part rides: its place in the body's frame is that node's, as a mesh's is. */
  frame: THREE.Object3D;
  /** `frame` stands under a wing's pivot, so the part moves when the wing does. */
  moving: boolean;
}

/** What the game reads of one model file's entry: its size in bytes (`status` compares it), and each part's corners. */
export interface HullShape {
  bytes: number;
  parts: number[][];
}
export interface HullShapesJson {
  format: number;
  shapes: Record<string, HullShape>;
}

/** What `solidParts` leaves out, of the things hung on a hull (never of the hull itself). */
export const FITTINGS = {
  /** A thing hung on the hull, all its parts together, shorter than this share of the whole vehicle's longest side gets no part of its own... */
  small: 0.12,
  /** ...or than this one, for a wing, an engine or a booster: those belong to the ship's shape... */
  smallEngine: 0.04,
  /** ...unless it reaches past the rest, at either end, by this share of the vehicle's length, width or height: those stay the vehicle's within a hundredth. */
  reach: 0.004,
  /** A part whose every corner lies within this share of the longest side of being inside another is left out: it adds nothing. */
  buried: 0.01,
};

// ---- the file ---------------------------------------------------------------------------------

/** Each model file's parts, by its path under the converted content; empty until `loadHullShapes` has read the file. */
const shapes = new Map<string, Float32Array[]>();
/** What the reading came to, for the console (`__debug.hullParts()`): how many models have parts, or why none has. */
export const hullShapesNote = { models: 0, why: 'not read yet' };

/** Take a file's shapes in, replacing what was there. */
export function setHullShapes(file: HullShapesJson | null): void {
  shapes.clear();
  hullShapesNote.models = 0;
  if (!file || file.format !== HULL_SHAPES_FORMAT || !file.shapes) {
    hullShapesNote.why = file ? `its format is ${file.format}, this game reads ${HULL_SHAPES_FORMAT}` : 'no file';
    return;
  }
  for (const [name, s] of Object.entries(file.shapes)) shapes.set(name, s.parts.map((p) => Float32Array.from(p)));
  hullShapesNote.models = shapes.size;
  hullShapesNote.why = '';
}

/**
 * Read the converter's shapes, once, with the garage's other files. Never throws: without them every hull gets one wrap,
 * which is said once with the command that makes them. (A dev server started with `SWG3JS_HULL_SHAPES=<file>` serves that
 * file in its place, for trying shapes before they are a player's own.)
 */
export async function loadHullShapes(baseUrl: string): Promise<void> {
  try {
    const res = await fetch(`${baseUrl}assets-private/${HULL_SHAPES_FILE}`);
    setHullShapes(res.ok && (res.headers.get('content-type') ?? '').includes('json') ? ((await res.json()) as HullShapesJson) : null);
  } catch (err) {
    setHullShapes(null);
    hullShapesNote.why = `it did not read (${err instanceof Error ? err.message : String(err)})`;
  }
  if (!hullShapesNote.models) console.info(`hull shapes: ${hullShapesNote.why}, so every ship and speeder meets walls with one simple wrap; make them with: npm run swg -- shapes assets-private`);
}

/** Write on a loaded model which file it is, so every copy of it can be known for that file's in an assembled vehicle. */
export function markShapes(scene: THREE.Object3D, file: string): void {
  scene.userData.shapeFile = file.replace(/^assets-private\//, '');
}

// ---- an assembled vehicle's parts ---------------------------------------------------------------

const toModel = new THREE.Matrix4();
const rel = new THREE.Matrix4();
const v = new THREE.Vector3();

/** Some corners carried from a node's frame into the model's. */
function carried(points: ArrayLike<number>, m: THREE.Matrix4): Float64Array {
  const out = new Float64Array(points.length);
  for (let i = 0; i + 2 < points.length; i += 3) {
    v.set(points[i], points[i + 1], points[i + 2]).applyMatrix4(m);
    out[i] = v.x;
    out[i + 1] = v.y;
    out[i + 2] = v.z;
  }
  return out;
}

/** A mesh of the vehicle's own outside: not a room's, not the cockpit frame's, and not one the garage marked as a picture only. */
function isPlating(o: THREE.Object3D): o is THREE.Mesh {
  return (o as THREE.Mesh).isMesh && !!(o as THREE.Mesh).geometry?.getAttribute('position') && cellIndexOf(o) <= 0 && !o.userData.noCollider && !o.userData.cockpit;
}

/** One wrap round some meshes, in `frame`'s own frame, posed as they stand; null when there is nothing to wrap. */
function wrapRound(meshes: readonly THREE.Mesh[], frame: THREE.Object3D): Float32Array | null {
  const inverse = new THREE.Matrix4().copy(frame.matrixWorld).invert();
  const points: number[] = [];
  for (const m of meshes) {
    rel.multiplyMatrices(inverse, m.matrixWorld);
    const count = m.geometry.getAttribute('position').count;
    for (let i = 0; i < count; i++) {
      m.getVertexPosition(i, v).applyMatrix4(rel);
      points.push(v.x, v.y, v.z);
    }
  }
  const w = wrapOf(points, 0.01);
  return w ? Float32Array.from(w.corners) : null;
}

/** The nearest thing above a node that came from a file of its own (the node itself first), up to the model; null for none. */
function fileRootOf(o: THREE.Object3D, model: THREE.Object3D): THREE.Object3D | null {
  for (let n: THREE.Object3D | null = o; n; n = n.parent) {
    if (typeof n.userData.shapeFile === 'string') return n;
    if (n === model) break;
  }
  return null;
}

/** A part with what the leaving-out asks of it: its corners, its wrap and its box in the model's frame, and how small a thing it may be of. */
interface Candidate {
  part: SolidPart;
  own: boolean;
  small: number;
  at: Float64Array;
  wrap: Wrap | null;
  min: number[];
  max: number[];
}

/**
 * Every simple part of an assembled vehicle, wings shut and matrices up to date. A file with an entry gives its own parts; one
 * without, and a pod put together from two (`cockpitAlone`), one wrap round what stands still together. Then the small fittings
 * are left out, and what lies inside another part (`FITTINGS`). Empty only for a model with no plating at all, or one the file
 * says has no body: that vehicle keeps the one box it always had. (An animal is never asked.)
 */
export function solidParts(model: THREE.Object3D): SolidPart[] {
  model.updateMatrixWorld(true);
  const hybrid = model.userData.cockpitAlone !== undefined;
  const byRoot = new Map<THREE.Object3D, THREE.Mesh[]>();
  model.traverse((o) => {
    if (!isPlating(o)) return;
    const root = (hybrid ? null : fileRootOf(o, model)) ?? model;
    const list = byRoot.get(root);
    if (list) list.push(o);
    else byRoot.set(root, [o]);
  });
  toModel.copy(model.matrixWorld).invert();
  const all: Candidate[] = [];
  const add = (points: Float32Array, frame: THREE.Object3D, own: boolean): void => {
    const at = carried(points, rel.multiplyMatrices(toModel, frame.matrixWorld));
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < at.length; i++) {
      min[i % 3] = Math.min(min[i % 3], at[i]);
      max[i % 3] = Math.max(max[i % 3], at[i]);
    }
    const hung = partOf(frame, model)?.userData;
    const small = hung?.attachment === 'wing' || /^(engine|booster)/.test(hung?.slot ?? '') ? FITTINGS.smallEngine : FITTINGS.small;
    all.push({ part: { points, frame, moving: underPivot(frame, model) }, own, small, at, wrap: null, min, max });
  };
  // With no shapes read at all, one wrap for the whole hull and one for each wing: few, and nothing is left out of them.
  const none = !hybrid && ![...byRoot.keys()].some((r) => shapes.has(r.userData.shapeFile as string));
  if (hybrid || none) {
    const still = new Map<THREE.Object3D, THREE.Mesh[]>();
    for (const list of byRoot.values()) {
      for (const m of list) {
        let ride: THREE.Object3D = model;
        for (let n: THREE.Object3D | null = m; n && n !== model; n = n.parent) {
          if (n.userData.wingPivot !== true) continue;
          ride = n;
          break;
        }
        const g = still.get(ride);
        if (g) g.push(m);
        else still.set(ride, [m]);
      }
    }
    for (const [frame, meshes] of still) {
      const w = wrapRound(meshes, frame);
      if (w) add(w, frame, true);
    }
    return all.map((c) => c.part);
  }
  for (const [root, meshes] of byRoot) {
    const parts = shapes.get(root.userData.shapeFile as string);
    if (parts) for (const p of parts) add(p, root, root === model);
    else {
      const w = wrapRound(meshes, root);
      if (w) add(w, root, root === model);
    }
  }
  return leaveOut(all);
}

/** The parts without the small fittings and without those lying inside another (`FITTINGS`): the hull's own always stay, and the biggest are judged first. */
function leaveOut(all: readonly Candidate[]): SolidPart[] {
  if (!all.length) return [];
  const sizeOf = (c: { min: number[]; max: number[] }): number => Math.max(c.max[0] - c.min[0], c.max[1] - c.min[1], c.max[2] - c.min[2]);
  const boxOf = (list: readonly Candidate[]) => ({ min: [0, 1, 2].map((k) => Math.min(...list.map((c) => c.min[k]))), max: [0, 1, 2].map((k) => Math.max(...list.map((c) => c.max[k]))) });
  const whole = boxOf(all);
  const { min, max } = whole;
  const long = sizeOf(whole);
  const things = new Map<THREE.Object3D, number>();
  for (const { part } of all) if (!things.has(part.frame)) things.set(part.frame, sizeOf(boxOf(all.filter((c) => c.part.frame === part.frame))));
  const order = [...all].sort((a, b) => Number(b.own) - Number(a.own) || sizeOf(b) - sizeOf(a));
  const kept: Candidate[] = [];
  const boxMin = [Infinity, Infinity, Infinity];
  const boxMax = [-Infinity, -Infinity, -Infinity];
  for (const c of order) {
    const reaches = [0, 1, 2].some((k) => boxMin[k] - c.min[k] > (max[k] - min[k]) * FITTINGS.reach || c.max[k] - boxMax[k] > (max[k] - min[k]) * FITTINGS.reach);
    if (!c.own && !reaches && (things.get(c.part.frame)! < long * c.small || inside(c, kept, long * FITTINGS.buried))) continue;
    kept.push(c);
    for (let k = 0; k < 3; k++) {
      boxMin[k] = Math.min(boxMin[k], c.min[k]);
      boxMax[k] = Math.max(boxMax[k], c.max[k]);
    }
  }
  return kept.map((c) => c.part);
}

/** Whether every corner of a part lies in one or another of the kept parts it moves with, or within `slack` of it. */
function inside(c: Candidate, kept: readonly Candidate[], slack: number): boolean {
  for (let i = 0; i < c.at.length; i += 3) {
    let held = false;
    for (const k of kept) {
      // A still part covers nothing of a wing's: the wing opens away from it.
      if (k.part.moving !== c.part.moving) continue;
      k.wrap ??= wrapOf(k.at, 0);
      if (k.wrap && depthIn(k.wrap, c.at[i], c.at[i + 1], c.at[i + 2]) > -slack) {
        held = true;
        break;
      }
    }
    if (!held) return false;
  }
  return true;
}
