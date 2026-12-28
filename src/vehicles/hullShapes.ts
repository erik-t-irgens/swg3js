// A hull's simple outline: a few convex parts that stand for a ship, a speeder or a pod against walls and against other
// ships, while people, shots, blades and the grapple meet its real plating (`vehicle.ts`, `Group.solid` and `Group.skin`).
//
// The parts are made beforehand on each player's own machine by the converter (`shapes`, tools/swg/hullshapes.mjs), one entry
// for each model file, in that file's own frame: a hull, a wing, an engine. Here a built vehicle is walked for the files it
// was put together from (`markShapes` wrote each one's name on it, and every copy carries it), and each one's parts are handed
// over where it stands, those on a wing with the wing they ride. So any fit a ship wears has the outline of the parts it wears.
//
// A model with no entry stands in with one wrap round it, its hollows filled, and a gun with none gets nothing; with no shapes
// file at all, a vehicle is one wrap and one for each wing. A pod put together from two has no file of its own and gets one round
// each engine and one round its cockpit, told apart by the joints they ride.
//
// A hull so big that smaller ships fly in its hollows has a shell in its entry besides (`shellOf`): one closed surface close
// round all of it, which is what those ships meet, while its plain parts are for walls and for ships as big. A thing as big that
// a space zone stands for good has a shell and no parts (`shellOfFile`): it goes nowhere, and what else meets it meets its plating.
import * as THREE from 'three';
import { cellIndexOf } from './cells.ts';
import { HULL_SHAPES_FILE, HULL_SHAPES_FORMAT, depthIn, roomIn, unpackShell, wrapOf, type PackedShell, type Shell, type Wrap } from './hullWrap.ts';
import { heaviestJoint } from './podHybrid.ts';
import { POD_COCKPIT_JOINT } from './podSeat.ts';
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

/**
 * What the game reads of one model file's entry: each part's corners, and the shell of a hull that has one, made round the whole
 * ship and kept in the hull file's own frame. `bytes` is the file's size, which `status` reads.
 */
export interface HullShape {
  bytes: number;
  parts: number[][];
  shell?: PackedShell;
}
export interface HullShapesJson {
  format: number;
  shapes: Record<string, HullShape>;
}

/** What `solidParts` leaves out, of the things hung on a hull (never of the hull itself). */
export const FITTINGS = {
  /**
   * A piece of a gun, or of what hangs on one, thinner than this share of the whole vehicle's longest side gets no part: a barrel
   * with its mount is under a fifteenth, and the one turret that stands for its vehicle a quarter.
   */
  gun: 0.1,
  /** Any other thing hung on the hull, all of it together, shorter than this share of that side gets no part (a dish, a lamp, a turret's foot)... */
  small: 0.12,
  /** ...or than this one, for a wing, an engine or a booster: those belong to the ship's shape. */
  smallEngine: 0.04,
  /** A part whose every corner lies within this share of the longest side of being inside another adds nothing, and is left out... */
  buried: 0.01,
  /** ...unless it reaches past the rest, at either end, by this share of the vehicle's length, width or height, which so stay true. */
  reach: 0.004,
  /**
   * In a pod put together from two, an engine's joint whose plating wraps to less than this share of the greatest wrap's room
   * carries a cable or a clamp: those come to under a hundredth, where an engine is the greatest or its like. The cockpit is
   * known by its own joint, since a small one on great engines comes to two hundredths.
   */
  cable: 0.05,
};

// ---- the file ---------------------------------------------------------------------------------

/** Each model file's parts, by its path under the converted content; empty until `loadHullShapes` has read the file. */
const shapes = new Map<string, Float32Array[]>();
/** The hulls with a shell, as the file has it: read out only when one is spawned. */
const shells = new Map<string, PackedShell>();
/** What the reading came to, for the console (`__debug.hullParts()`): how many models have parts, or why none has. */
export const hullShapesNote = { models: 0, why: 'not read yet' };

/** Take a file's shapes in, replacing what was there. */
export function setHullShapes(file: HullShapesJson | null): void {
  shapes.clear();
  shells.clear();
  hullShapesNote.models = 0;
  if (!file || file.format !== HULL_SHAPES_FORMAT || !file.shapes) {
    hullShapesNote.why = file ? `its format is ${file.format}, this game reads ${HULL_SHAPES_FORMAT}` : 'no file';
    return;
  }
  for (const [name, s] of Object.entries(file.shapes)) {
    shapes.set(name, s.parts.map((p) => Float32Array.from(p)));
    if (s.shell) shells.set(name, s.shell);
  }
  hullShapesNote.models = shapes.size;
  hullShapesNote.why = '';
}

let reading: Promise<void> | null = null;
/**
 * Read the converter's shapes, once, whoever asks first: the garage with its other files, or a space zone before what it
 * stands is solid. Never throws: without them every hull gets one wrap, which is said once with the command that makes them.
 * (A dev server started with `SWG3JS_HULL_SHAPES=<file>` serves that file in its place, for trying shapes before they are a
 * player's own.)
 */
export function loadHullShapes(baseUrl: string): Promise<void> {
  return (reading ??= readHullShapes(baseUrl));
}
async function readHullShapes(baseUrl: string): Promise<void> {
  try {
    const res = await fetch(`${baseUrl}assets-private/${HULL_SHAPES_FILE}`);
    setHullShapes(res.ok && (res.headers.get('content-type') ?? '').includes('json') ? ((await res.json()) as HullShapesJson) : null);
  } catch (err) {
    setHullShapes(null);
    hullShapesNote.why = `it did not read (${err instanceof Error ? err.message : String(err)})`;
  }
  if (!hullShapesNote.models) console.info(`hull shapes: ${hullShapesNote.why}, so every ship and speeder meets walls with one simple wrap; make them with: npm run swg -- shapes assets-private`);
}

/** The shell of a model file that has one, by its path under the converted content, in the file's own frame; null for any other. */
export function shellOfFile(file: string): Shell | null {
  const packed = shells.get(file);
  return packed ? unpackShell(packed) : null;
}
/** The shell of a vehicle whose hull has one. */
export const shellOf = (model: THREE.Object3D): Shell | null => shellOfFile(model.userData.shapeFile as string);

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

/**
 * The parts of a pod put together from two (`buildHybrid`), in `frame`'s own frame, posed as it stands: a wrap round what each
 * joint carries, which is an engine or the cockpit. The plating between two joints is the cables, and is left out with the
 * joints that carry nothing else (`FITTINGS.cable`), so nothing stands between the engines and the cockpit.
 */
function podParts(meshes: readonly THREE.Mesh[], frame: THREE.Object3D): Float32Array[] {
  const inverse = new THREE.Matrix4().copy(frame.matrixWorld).invert();
  const points = new Map<string, number[]>();
  for (const m of meshes) {
    const { skinIndex, skinWeight, position } = m.geometry.attributes;
    const bones = (m as THREE.SkinnedMesh).skeleton?.bones;
    const index = m.geometry.index;
    const jointOf = (i: number): string => (bones && skinIndex && skinWeight ? (bones[heaviestJoint(skinIndex, skinWeight, i)]?.name ?? '') : '');
    rel.multiplyMatrices(inverse, m.matrixWorld);
    for (let i = 0; i + 2 < (index ? index.count : position.count); i += 3) {
      const at = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      const joint = jointOf(at[0]);
      if (jointOf(at[1]) !== joint || jointOf(at[2]) !== joint) continue;
      const list = points.get(joint) ?? points.set(joint, []).get(joint)!;
      for (const c of at) {
        m.getVertexPosition(c, v).applyMatrix4(rel);
        list.push(v.x, v.y, v.z);
      }
    }
  }
  const wraps = [...points].map(([joint, p]) => ({ joint, wrap: wrapOf(p, 0.01) })).filter((w): w is { joint: string; wrap: Wrap } => w.wrap !== null);
  const most = Math.max(...wraps.map((w) => roomIn(w.wrap)));
  return wraps.filter((w) => w.joint === POD_COCKPIT_JOINT || roomIn(w.wrap) >= most * FITTINGS.cable).map((w) => Float32Array.from(w.wrap.corners));
}

/** The nearest thing above a node that came from a file of its own (the node itself first), up to the model; null for none. */
function fileRootOf(o: THREE.Object3D, model: THREE.Object3D): THREE.Object3D | null {
  for (let n: THREE.Object3D | null = o; n; n = n.parent) {
    if (typeof n.userData.shapeFile === 'string') return n;
    if (n === model) break;
  }
  return null;
}

/** An assembled vehicle's plating, by the file each piece of it came from (the model itself for what has no file of its own): all that is solid of it, and neither its rooms nor the glow of its engines. */
export function platesByPart(model: THREE.Object3D): Map<THREE.Object3D, THREE.Mesh[]> {
  const byRoot = new Map<THREE.Object3D, THREE.Mesh[]>();
  model.traverse((o) => {
    if (!isPlating(o)) return;
    const root = fileRootOf(o, model) ?? model;
    // An engine's glow is light, and stands for no plating.
    if (root.userData.on) return;
    const list = byRoot.get(root);
    if (list) list.push(o);
    else byRoot.set(root, [o]);
  });
  return byRoot;
}

/** What a node of the vehicle rides: the nearest wing pivot above it (or itself), or the model. */
export function rideOf(o: THREE.Object3D, model: THREE.Object3D): THREE.Object3D {
  for (let n: THREE.Object3D | null = o; n && n !== model; n = n.parent) if (n.userData.wingPivot === true) return n;
  return model;
}

/** A part with what the leaving-out asks of it: its corners, its wrap and its box in the model's frame, and how small a thing it may be of. */
interface Candidate {
  part: SolidPart;
  own: boolean;
  gun: boolean;
  small: number;
  at: Float64Array;
  wrap: Wrap | null;
  min: number[];
  max: number[];
}

/** Whether a node is a gun's, or of something that hangs on one: the ship's own data says so by the slot it fills. */
function ofGun(o: THREE.Object3D, model: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = o; n && n !== model; n = n.parent) if (/^weapon/.test((n.userData.slot as string | undefined) ?? '')) return true;
  return false;
}

/**
 * Every simple part of an assembled vehicle, wings shut and matrices up to date. A file with an entry gives its own parts, and
 * one without gives one wrap; a pod put together from two (`cockpitAlone`) gives its engines and its cockpit (`podParts`).
 * Then the guns, the small fittings and what lies inside another part are left out (`FITTINGS`), and a vehicle none of whose files
 * has an entry is shut in one wrap (`shutIn`). Empty only for a model with no plating at all, or one the file says has no body:
 * that vehicle keeps its one box. (An animal is never asked.)
 */
export function solidParts(model: THREE.Object3D): SolidPart[] {
  model.updateMatrixWorld(true);
  const byRoot = platesByPart(model);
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
    all.push({ part: { points, frame, moving: underPivot(frame, model) }, own, gun: ofGun(frame, model), small, at, wrap: null, min, max });
  };
  if (model.userData.cockpitAlone !== undefined) {
    for (const p of podParts([...byRoot.values()].flat(), model)) add(p, model, true);
    return all.map((c) => c.part);
  }
  let known = false;
  for (const [root, meshes] of byRoot) {
    const parts = shapes.get(root.userData.shapeFile as string);
    if (parts) {
      known = true;
      for (const p of parts) add(p, root, root === model);
    } else if (!ofGun(root, model)) {
      // (One wrap round a gun's barrels and the air between them says nothing of how thick they are: it gets no part.)
      const w = wrapRound(meshes, root);
      if (w) add(w, root, root === model);
    }
  }
  const kept = leaveOut(all);
  return known ? kept.map((c) => c.part) : shutIn(kept, model);
}

/**
 * One wrap round all that stands still, and one round what rides each wing: what a vehicle with no shapes meets walls with.
 * A part alone is a wrap already and stays as it is: wrapped again it loses the points lying flat on its faces, and the engine
 * answers the same solid another way.
 */
function shutIn(kept: readonly Candidate[], model: THREE.Object3D): SolidPart[] {
  const rides = new Map<THREE.Object3D, Candidate[]>();
  for (const c of kept) {
    const ride = rideOf(c.part.frame, model);
    const list = rides.get(ride);
    if (list) list.push(c);
    else rides.set(ride, [c]);
  }
  return [...rides].flatMap(([frame, list]) => {
    if (list.length === 1) return [list[0].part];
    rel.copy(frame.matrixWorld).invert().multiply(model.matrixWorld);
    const w = wrapOf(list.flatMap((c) => [...carried(c.at, rel)]), 0);
    return w ? [{ points: Float32Array.from(w.corners), frame, moving: frame !== model }] : [];
  });
}

/** The parts without the guns, the small fittings and those lying inside another (`FITTINGS`): the hull's own always stay, and the biggest are judged first. */
function leaveOut(found: readonly Candidate[]): Candidate[] {
  if (!found.length) return [];
  const sizeOf = (c: { min: number[]; max: number[] }): number => Math.max(c.max[0] - c.min[0], c.max[1] - c.min[1], c.max[2] - c.min[2]);
  const thinOf = (c: Candidate): number => Math.min(c.max[0] - c.min[0], c.max[1] - c.min[1], c.max[2] - c.min[2]);
  const boxOf = (list: readonly Candidate[]) => ({ min: [0, 1, 2].map((k) => Math.min(...list.map((c) => c.min[k]))), max: [0, 1, 2].map((k) => Math.max(...list.map((c) => c.max[k]))) });
  const long = sizeOf(boxOf(found));
  const all = found.filter((c) => !c.gun || thinOf(c) >= long * FITTINGS.gun);
  const { min, max } = boxOf(all);
  const things = new Map<THREE.Object3D, number>();
  for (const { part } of all) if (!things.has(part.frame)) things.set(part.frame, sizeOf(boxOf(all.filter((c) => c.part.frame === part.frame))));
  const order = [...all].sort((a, b) => Number(b.own) - Number(a.own) || sizeOf(b) - sizeOf(a));
  const kept: Candidate[] = [];
  const boxMin = [Infinity, Infinity, Infinity];
  const boxMax = [-Infinity, -Infinity, -Infinity];
  for (const c of order) {
    if (!c.own && things.get(c.part.frame)! < long * c.small) continue;
    const reaches = [0, 1, 2].some((k) => boxMin[k] - c.min[k] > (max[k] - min[k]) * FITTINGS.reach || c.max[k] - boxMax[k] > (max[k] - min[k]) * FITTINGS.reach);
    if (!c.own && !reaches && inside(c, kept, long * FITTINGS.buried)) continue;
    kept.push(c);
    for (let k = 0; k < 3; k++) {
      boxMin[k] = Math.min(boxMin[k], c.min[k]);
      boxMax[k] = Math.max(boxMax[k], c.max[k]);
    }
  }
  return kept;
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
