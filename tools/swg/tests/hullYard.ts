// A yard to try hulls in, for `shipShapes.test.ts` and the measures it runs in processes of their own: the game's own
// `Physics`, `Vehicle` and, where this checkout has a converted pack, the game's own garage putting real ships together off the
// disc (their pictures left out). Everything made here is boxes and round numbers of our own.
import { existsSync, readFileSync } from 'node:fs';
import { register } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { Physics, RAPIER, STILL, TRIMESH_FLAGS, cleanTrimesh } from '../../../src/core/physics.ts';
import { HULL_RULE } from '../../../src/vehicles/hullRule.ts';
import { markShapes, setHullShapes } from '../../../src/vehicles/hullShapes.ts';
import { HULL_SHAPES_FORMAT, packShell, wrapOf, type PackedShell } from '../../../src/vehicles/hullWrap.ts';
import type { Shelled } from '../../../src/vehicles/shells.ts';
import { Vehicle, specFor, type DriveInput, type VehicleKind } from '../../../src/vehicles/vehicle.ts';
import { shellRound } from '../hullgaps.mjs';
import { platingOf } from '../hullshapes.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const DT = 1 / 60;

/** What a test may see of a vehicle that the game has no need to show. */
export interface Inside {
  skins: RAPIER.Collider[];
  solids: RAPIER.Collider[];
  shell: RAPIER.Collider | null;
  /** The look ahead for shells, which a test may take away to see what it is for. */
  keepOffShells: (dt: number, physics: Physics) => void;
  /** The very big ship whose shell the last look ahead stopped it short of. */
  shellMet: Shelled | null;
  ownHull: RAPIER.Collider[];
  colliderHandles: number[];
  loose: boolean;
  landedOn: RAPIER.RigidBody | null;
  /** The velocity a ship in flight was last told to fly at; and of the last blow, with whom, what it was charged for and what it flew at then. */
  commanded: THREE.Vector3;
  commandedValid: boolean;
  hitCooldown: number;
  blowWith: Vehicle | null;
  blowTaken: number;
  blowSeen: THREE.Vector3;
  /** The very big ship whose shell it is inside, and so does not meet. */
  insideOf: Shelled | null;
  /** Whether it is in something now, asked as it is let go in the air. */
  standsIn: () => boolean;
  /** Where a seam of the wall it slides along last stopped it. */
  seamAt: THREE.Vector3;
  /** Let out of where walls held it: which place of its way in it is going back to (under nought: it is not). */
  outTo: number;
}
export const inside = (v: Vehicle): Inside => v as unknown as Inside;

/** Make the next hulls the old way (one shape, the full model, that meets everything) or the new (`HULL_RULE.parts`). */
export const way = (now: 'old' | 'new'): void => {
  HULL_RULE.parts = now === 'new';
};

/** A fixed list of numbers 0 to 1, the same every run. */
export function dice(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Whether two shapes' groups let them meet, by the engine's own rule: each a member of something the other takes. */
export const meet = (a: number, b: number): boolean => ((a >>> 16) & b & 0xffff) !== 0 && ((b >>> 16) & a & 0xffff) !== 0;

const box = (w: number, h: number, l: number, x: number, y: number, z: number, cuts = 1): THREE.BoxGeometry => {
  const g = new THREE.BoxGeometry(w, h, l, Math.max(1, Math.round(w * cuts)), Math.max(1, Math.round(h * cuts)), Math.max(1, Math.round(l * cuts)));
  g.translate(x, y, z);
  return g;
};

export interface Made {
  model: THREE.Group;
  bounds: { min: [number, number, number]; max: [number, number, number] };
}

/** A freighter of our own, its underside at nought as every converted hull's is: a wide disc with two prongs and the gap between them, a cockpit pod on one side; four pieces. */
export function freighter(): Made {
  const model = new THREE.Group();
  const disc = new THREE.CylinderGeometry(9, 9, 3, 40, 3);
  disc.translate(0, 1.5, 0);
  for (const g of [disc, box(3, 2, 10, -4, 1.5, 12, 1.5), box(3, 2, 10, 4, 1.5, 12, 1.5), box(3, 2, 5, 10, 2, 3, 1.5)]) model.add(new THREE.Mesh(g));
  return { model, bounds: { min: [-9, 0, -9], max: [11.5, 3, 17] } };
}

/** A speeder of our own: a hull and two vanes. */
export function speeder(): Made {
  const model = new THREE.Group();
  for (const g of [box(1.6, 0.8, 4.4, 0, 0.4, 0), box(0.2, 0.6, 1.2, -1, 0.5, -1.4), box(0.2, 0.6, 1.2, 1, 0.5, -1.4)]) model.add(new THREE.Mesh(g));
  return { model, bounds: { min: [-1.1, 0, -2.2], max: [1.1, 0.8, 2.2] } };
}

/**
 * A ship of our own whose outline is two parts: a block, and a short ramp ahead of its top whose underside slopes up. Flown
 * low over another hull it meets it with the ramp first, a glancing touch, and a step later with the block, square on; or a
 * tenth of a second and more later, with the ramp carried `gap` metres ahead of the block, as a wing's guns are.
 */
export function ramNose(gap = 0): Made {
  const block = [-3, 3].flatMap((x) => [0, 3].flatMap((y) => [-6, 6].flatMap((z) => [x, y, z])));
  // The one far ahead hangs lower, or it would pass over what the block meets.
  const low = gap ? 1.4 : 2;
  const ramp = [-3, 3].flatMap((x) => [x, low, 6 + gap, x, 3, 6 + gap, x, 2.75, 8 + gap, x, 3, 8 + gap]);
  setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: { 'made/ram.glb': { bytes: 1, parts: [block, ramp] } } });
  const model = new THREE.Group();
  for (const g of [box(6, 3, 12, 0, 1.5, 0), box(6, 0.25, 2, 0, 2.875, 7 + gap)]) model.add(new THREE.Mesh(g));
  markShapes(model, 'made/ram.glb');
  return { model, bounds: { min: [-3, 0, -6], max: [3, 3, 8 + gap] } };
}

/** A fighter of our own, shorter than a ship goes in one step at the fastest there is (`BODY_SPEED_CAP`): one block. */
export function fighter(): Made {
  const model = new THREE.Group();
  model.add(new THREE.Mesh(box(5, 2, 6, 0, 1, 0)));
  return { model, bounds: { min: [-2.5, 0, -3], max: [2.5, 2, 3] } };
}

type Box = [w: number, h: number, l: number, x: number, y: number, z: number];
/** The shells made so far, by the ship's name: one takes seconds. */
const shellsMade = new Map<string, PackedShell>();
/** A hull of some lots of boxes, an outline part round each lot, and the shell the converter makes round them all unless `shell` is false. */
function bigShip(name: string, lots: Box[][], bounds: Made['bounds'], shell: boolean): Made {
  if (shell && !shellsMade.has(name)) {
    const plating = platingOf(RAPIER, Float32Array.from(lots.flat().flatMap((b) => [...box(...b, 1 / 40).toNonIndexed().getAttribute('position').array])));
    shellsMade.set(name, packShell(shellRound(plating, bounds)));
    plating.free();
  }
  const parts = lots.map((list) => [...wrapOf(list.flatMap((b) => [...box(...b, 1 / 400).getAttribute('position').array]), 0)!.corners]);
  setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: { [name]: { bytes: 1, parts, shell: shell ? shellsMade.get(name) : undefined } } });
  const model = new THREE.Group();
  for (const b of lots.flat()) model.add(new THREE.Mesh(box(...b, 1 / 40)));
  markShapes(model, name);
  return { model, bounds };
}
/**
 * A ship so big that others fly in its hollows: a slab 240 m long with a hall in its belly, 30 m wide and 80 long and open below
 * (x -15 to 15, y 0 to 20, z -20 to 60), and a tower with a bridge across it that stands out 45 m either side, 40 m over the
 * deck. Its outline is two blocks, which fill both.
 */
export const carrier = (shell = true): Made =>
  bigShip('made/carrier.glb', [[[120, 20, 240, 0, 30, 0], [45, 20, 240, -37.5, 10, 0], [45, 20, 240, 37.5, 10, 0], [30, 20, 60, 0, 10, 90], [30, 20, 100, 0, 10, -70]], [[20, 40, 30, 0, 60, -60], [110, 16, 30, 0, 88, -60]]], { min: [-60, 0, -120], max: [60, 96, 120] }, shell);
/**
 * The carrier as a space zone would stand it: its plating as one mesh, and the file name `named` given what the converter files
 * for such a thing, a shell and no parts, or with `shell` false nothing.
 */
export function placedCarrier(named: string, shell = true): { geometry: THREE.BufferGeometry; bounds: Made['bounds'] } {
  const { model, bounds } = carrier(true);
  const at = model.children.flatMap((m) => [...(m as THREE.Mesh).geometry.toNonIndexed().getAttribute('position').array]);
  setHullShapes({ format: HULL_SHAPES_FORMAT, shapes: shell ? { [named]: { bytes: 1, parts: [], shell: shellsMade.get('made/carrier.glb') } } : {} });
  return { geometry: new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(Float32Array.from(at), 3)), bounds };
}
/** A station that is all height, as some are: 400 m of it on a foot of 40, its nought at the bottom. */
export const spire = (): Made => bigShip('made/spire.glb', [[[40, 400, 40, 0, 200, 0]]], { min: [-20, 0, -20], max: [20, 400, 20] }, true);

/** One world with a flat floor at nought (`floor` gives another), and the vehicles in it. */
export class Yard {
  readonly physics: Physics;
  readonly scene = new THREE.Scene();
  readonly vehicles: Vehicle[] = [];
  floor: (x: number, z: number) => number = () => 0;
  constructor(gravity = 20) {
    this.physics = Physics.local(gravity);
  }

  /** Stand a hull at (x, z), its underside on its springs' height, the kind a ship unless said. */
  put(made: Made, x = 0, z = 0, heading = 0, kind: VehicleKind = 'ship', animal = false): Vehicle {
    const spec = specFor(kind, 'made', 'made', made.bounds, { animal });
    const v = quiet(() => new Vehicle(spec, made.model, this.physics, this.scene, x, this.floor(x, z) - made.bounds.min[1] + (spec.fly?.floor ?? spec.hover), z, heading));
    this.vehicles.push(v);
    return v;
  }

  /** A wall across the way, `thick` metres through, its near face at `z`, as triangles: what the game's own walls are. */
  wall(z: number, thick = 1, wide = 120, high = 60): RAPIER.Collider {
    const g = box(wide, high, thick, 0, high / 2 - 5, z + thick / 2, 0.25);
    const clean = cleanTrimesh(Float32Array.from(g.getAttribute('position').array), Uint32Array.from(g.getIndex()!.array))!;
    return this.physics.world.createCollider(RAPIER.ColliderDesc.trimesh(clean.vertices, clean.indices, TRIMESH_FLAGS).setCollisionGroups(STILL.outside));
  }

  /** Rows of thin walls through one another every few metres: a hull stood there overlaps a dozen of them. */
  town(): RAPIER.Collider {
    const rows: THREE.BoxGeometry[] = [];
    for (let i = -20; i <= 20; i += 4) rows.push(box(0.4, 10, 40, i, 5, 0, 1), box(40, 10, 0.4, 0, 5, i, 1));
    return this.walls(rows);
  }

  /** Four high walls closer together than the freighter is wide or long: one stood there is pushed back by each onto the other. */
  cell(): RAPIER.Collider {
    return this.walls([box(0.4, 60, 60, -7, 20, 0, 0.25), box(0.4, 60, 60, 7, 20, 0, 0.25), box(60, 60, 0.4, 0, 20, -6, 0.25), box(60, 60, 0.4, 0, 20, 12, 0.25)]);
  }

  /** A gap between two walls from z = 0 on, `wide` at its mouth and `by` narrower for every metre in: what flies into it is stopped from both sides, with no room to turn. */
  closing(wide: number, by: number): RAPIER.Collider {
    return this.walls([-1, 1].map((side) => box(10, 60, 20, side * 5, 20, 10, 0.25).rotateY(-side * Math.atan(by / 2)).translate((side * wide) / 2, 0, 0) as THREE.BoxGeometry));
  }

  private walls(boxes: readonly THREE.BoxGeometry[]): RAPIER.Collider {
    const verts: number[] = [];
    const idx: number[] = [];
    for (const g of boxes) {
      const base = verts.length / 3;
      verts.push(...g.getAttribute('position').array);
      for (const i of g.getIndex()!.array) idx.push(base + i);
    }
    const clean = cleanTrimesh(Float32Array.from(verts), Uint32Array.from(idx))!;
    return this.physics.world.createCollider(RAPIER.ColliderDesc.trimesh(clean.vertices, clean.indices, TRIMESH_FLAGS).setCollisionGroups(STILL.outside));
  }

  /** A deck or a roof: a slab two metres thick whose top is `top`, from x0 to x1 and z0 to z1. */
  deck(top: number, x0: number, x1: number, z0: number, z1: number): RAPIER.Collider {
    return this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, 1, (z1 - z0) / 2)
        .setTranslation((x0 + x1) / 2, top - 1, (z0 + z1) / 2)
        .setCollisionGroups(STILL.outside),
    );
  }

  /** A deck with its top at nought that goes along at `speed` (m/s): returns how to move it on by one step, and tells how far it has gone. */
  lift(speed: number): () => number {
    const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -1, 0));
    this.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(60, 1, 60).setCollisionGroups(STILL.outside), body);
    let gone = 0;
    return () => {
      gone += speed * DT;
      body.setNextKinematicTranslation({ x: 0, y: -1, z: gone });
      return gone;
    };
  }

  /** One frame's worth: every vehicle's update, then the engine's step, as the game orders them. */
  step(drive: DriveInput | null = null, driven: Vehicle | null = this.vehicles[0] ?? null): void {
    for (const v of this.vehicles) v.update(DT, this.physics, v === driven ? drive : null, this.floor, dry);
    this.physics.stepOnce();
  }

  run(seconds: number, drive: DriveInput | null = null, driven: Vehicle | null = this.vehicles[0] ?? null, each?: () => void): void {
    for (let i = Math.round(seconds / DT); i > 0; i--) {
      this.step(drive, driven);
      each?.();
    }
  }

  /** Down on its gear, engines cut, as a pilot who has landed leaves it. */
  land(v: Vehicle): void {
    v.cutEngines();
    for (let i = 0; i < 600 && !v.landed; i++) this.step(null);
    this.run(0.1);
  }

  free(): void {
    for (const v of this.vehicles) v.dispose(this.physics, this.scene);
    this.physics.world.free();
  }
}

const dry = (): number => -Infinity;

export const PUSH: DriveInput = { throttle: 1, steer: 0, heading: null, boost: false, hop: false, up: false, down: false };

/** How many shapes of the still world a hull really touches (contacts with points), and how many pairs the engine keeps for it. */
export function wallPairs(physics: Physics, v: Vehicle): number {
  let n = 0;
  for (let i = 0; i < v.body.numColliders(); i++) {
    const mine = v.body.collider(i);
    physics.world.contactPairsWith(mine, (other) => {
      const on = other.parent();
      if (on && !on.isFixed()) return;
      let touching = false;
      physics.world.contactPair(mine, other, (m) => {
        if (m.numContacts() > 0) touching = true;
      });
      if (touching) n++;
    });
  }
  return n;
}

/** What the console would say, kept off it while something is made. */
export function quiet<T>(make: () => T): T {
  const info = console.info;
  const warn = console.warn;
  const back = (): void => {
    console.info = info;
    console.warn = warn;
  };
  console.info = () => {};
  console.warn = () => {};
  try {
    const out = make();
    if (out instanceof Promise) return out.finally(back) as T;
    back();
    return out;
  } catch (err) {
    back();
    throw err;
  }
}

// ---- the real ships ---------------------------------------------------------------------------

/** What the test uses of the garage and of one of its rows. */
export interface RealGarage {
  vehicles: { id: string; source: string }[];
  find(id: string): { id: string; source: string } | undefined;
  spawn(def: unknown, physics: Physics, scene: THREE.Scene, x: number, y: number, z: number, heading: number): Promise<Vehicle>;
}

/** Whether this checkout has converted ships to try. */
export const HAVE_SHIPS = existsSync(`${ROOT}/assets-private/ships/manifest.json`);

/** A GLB with its pictures taken out, as the loader wants it: node has nothing to decode them with. */
function stripped(file: string): ArrayBuffer {
  const buf = readFileSync(file);
  const len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
  const rest = buf.subarray(20 + len);
  delete json.images;
  delete json.textures;
  delete json.samplers;
  for (const m of json.materials ?? []) {
    for (const k of ['normalTexture', 'emissiveTexture', 'occlusionTexture', 'extensions']) delete m[k];
    if (m.pbrMetallicRoughness) for (const k of ['baseColorTexture', 'metallicRoughnessTexture']) delete m.pbrMetallicRoughness[k];
  }
  let text = Buffer.from(JSON.stringify(json), 'utf8');
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20);
  [0x46546c67, 2, 20 + text.length + rest.length, text.length, 0x4e4f534a].forEach((n, i) => head.writeUInt32LE(n, i * 4));
  const all = Buffer.concat([head, text, rest]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length) as ArrayBuffer;
}

const parser = async (): Promise<(file: string) => Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>> => {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();
  return (file) => loader.parseAsync(stripped(file), '') as unknown as Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>;
};

/**
 * The game's garage over the converted ships, with a page of node's making round it. Its shapes file is the player's own
 * (`assets-private/hull-shapes.json`), or the one `SWG3JS_HULL_SHAPES` names; with neither, each hull and each wing is one wrap.
 */
export async function realGarage(): Promise<RealGarage> {
  // The garage names its neighbours without an extension, which node's own rule refuses: `airLoader.mjs` finds them, and gives
  // the modules imported above by their full names back as they are.
  register(new URL('./airLoader.mjs', import.meta.url).href, import.meta.url, { data: { roots: [`${ROOT}/src`], packageBase: `${ROOT}/package.json` } });
  const page = globalThis as unknown as Record<string, unknown>;
  page.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
  page.self ??= globalThis;
  page.fetch = async (url: unknown) => {
    const asked = String(url).replace(/^\/+/, '');
    const file = process.env.SWG3JS_HULL_SHAPES && asked.endsWith('hull-shapes.json') ? process.env.SWG3JS_HULL_SHAPES : `${ROOT}/${asked}`;
    if (!existsSync(file)) return { ok: false, headers: { get: () => '' }, json: async () => null };
    return { ok: true, headers: { get: () => 'application/json' }, json: async () => JSON.parse(readFileSync(file, 'utf8')) };
  };
  const { Garage } = (await import(pathToFileURL(`${ROOT}/src/vehicles/garage.ts`).href)) as { Garage: { load(base: string): Promise<RealGarage> } };
  const garage = await quiet(() => Garage.load(''));
  const parse = await parser();
  (garage as unknown as { loader: unknown }).loader = { loadAsync: (url: string) => parse(`${ROOT}/${url}`) };
  return garage;
}

/** One of the pack's buildings as triangles in its own frame, or null where this checkout has not got it. */
export async function building(file: string): Promise<{ vertices: Float32Array; indices: Uint32Array; min: number[]; max: number[] } | null> {
  const path = `${ROOT}/assets-private/${file}`;
  if (!existsSync(path)) return null;
  const { scene } = await (await parser())(path);
  scene.updateMatrixWorld(true);
  const verts: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const pos = m.geometry.getAttribute('position');
    const ix = m.geometry.getIndex();
    const base = verts.length / 3;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      verts.push(p.x, p.y, p.z);
    }
    const n = ix ? ix.count : pos.count - (pos.count % 3);
    for (let i = 0; i < n; i++) idx.push(base + (ix ? ix.getX(i) : i));
  });
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < verts.length; i++) {
    min[i % 3] = Math.min(min[i % 3], verts[i]);
    max[i % 3] = Math.max(max[i % 3], verts[i]);
  }
  const clean = cleanTrimesh(Float32Array.from(verts), Uint32Array.from(idx))!;
  return { vertices: clean.vertices, indices: clean.indices, min, max };
}
