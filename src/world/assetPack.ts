import * as THREE from 'three';
import { isReflective, registerReflective } from './envmap.ts';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { surfaces } from './surfaces.ts';
import { WornPictures, sharedImages, type PictureHold } from './sharedImages.ts';
import { drawnLevels } from './lodLevels.ts';
import { mergeFloraCollision, modelExtentOf, type FloraCollision } from './floraCollision.ts';
import { DOORS_PACK_VERSION, type DoorsFile } from './doorMath.ts';
import { CARD_LIGHT_TUNE } from './cardLight.ts';
import { prepareCardModel, registerPackCards, registerSharedCards } from './cardRule.ts';
import { prepareSwayModel } from './floraSway.ts';
import { manifestText } from './packFiles.ts';
import type { LayoutStateBlock } from './worldState.ts';
import { meshCellOf } from '../vehicles/cells.ts';
import { interiorsReadable, type InteriorsFile } from './interiors.ts';
import { roomWindows } from './roomWindows.ts';
import { cutDoorways, fitDoorways, isBent, type DoorwayFit } from './doorwayFit.ts';
import { browserBreath } from '../core/breath.ts';

export interface CellLight {
  type: number;
  color: number[];
  position: number[];
  direction: number[];
  attenuation: number[];
}

/**
 * One cell's walkable floor, as the converter read it out of the cell's own floor file and mirrored
 * into the model's frame with the meshes. Flat arrays of plain numbers: nothing is allocated to
 * read one, and a reader indexes rather than walks.
 *
 *   v   three numbers a vertex: x, y, z
 *   t   ten numbers a triangle, in this order:
 *         0..2  the three corner indices into `v`, wound so (b - a) x (c - a) points up
 *         3..5  the triangle across edge k, or -1 where the mesh ends. Edge k runs from corner k
 *               to corner k + 1 (mod 3).
 *         6..8  the cell's own portal link index behind edge k (an index into `cells[i].portals`),
 *               or -1. Only ever set on an edge with no neighbour.
 *         9     a three-bit mask: bit k is set when edge k may be walked over. Every edge with a
 *               neighbour is set; a set edge with no neighbour is a doorway or a step across to
 *               another piece of the same floor.
 */
export interface CellFloor {
  v: number[];
  t: number[];
}

/**
 * The node graph the client walked that floor by.
 *   n   five numbers a node: x, y, z, then its type (1 an ordinary node, 0 one standing in a
 *       doorway) and, for a doorway node, the cell's own portal link index; -1 otherwise.
 *   e   two node indices an edge. Every edge is listed both ways round, as the file stores it.
 */
export interface CellGraph {
  n: number[];
  e: number[];
}

/** The floors.json shape this game reads; a file that says anything else is passed over. */
export const FLOOR_PACK_VERSION = 1;

/** An effect a model or a placed object carries: the particle file, and where it hangs in the model's own (unflipped) space. */
export interface PackEffect {
  file: string;
  id: string;
  transform?: number[];
  cell?: number;
}

/** The shape of `objeffects.json` this build reads; the converter's `OBJECT_EFFECTS_VERSION` (`tools/swg/clientfx.mjs`), which a node test holds equal. */
export const OBJECT_EFFECTS_VERSION = 1;

export interface PackModelDef {
  id: string;
  file: string;
  bounds: { min: number[]; max: number[] };
  triangles: number;
  /** Portal buildings: one entry per cell, index 0 being the exterior shell. */
  cells?: {
    index: number;
    name: string;
    bounds: { min: number[]; max: number[] };
    portals?: { geometry: number; target: number; passable: boolean }[];
    /** The cell's own lights from the portal file: 0 ambient, 1 parallel, 2 point; Direct3D attenuation constants. */
    lights?: CellLight[];
    /** The walkable floor the cell names, from the pack's floors.json. Absent on a pack converted before floors. */
    floor?: CellFloor;
    /** The path graph beside that floor. Absent where the cell's floor file carries none. */
    graph?: CellGraph;
  }[];
  /** Portal polygons in model space (vertices and triangle indices), indexed by the cells' `geometry` field. */
  portals?: { v: number[][]; i: number[] }[];
  /** Flora models: the appearance file the terrain's flora families name (e.g. appearance/tree_x.apt). */
  appearance?: string;
  /**
   * Flora models: the collision shapes the client authored for the appearance, from the pack's
   * flora-collision.json (src/world/floraCollision.ts); an empty list is walked through. Absent on a
   * pack converted before the pass, whose plantings stand on the guessed cylinder they always did.
   */
  collision?: FloraCollision;
  /** A particle effect (particles/<id>.json) rather than a mesh; placed like any other object. */
  particle?: boolean;
  /** Particle effects attached to this model (a lamp's flame), transforms in the converter's unflipped model space. */
  effects?: PackEffect[];
  /**
   * The client's own detail levels the pack carries (step 7), finest first: the client's level number, where
   * it takes over and where the next carried level does (metres from the eye), and what it draws. The finest
   * is the model's own nodes; the others are the `lod:<n>` nodes of the GLB's `lods` scene. Absent on a model
   * with one level and on every model of a pack converted before levels were carried.
   */
  lods?: PackLevel[];
  /**
   * An imported model's own looks (Map-maker II's tenth wave): the game's pictures and materials its record borrows, by its
   * material's name (`<id>:<name>`), as a row's look names them (`RowLook`), worn wherever a row of it stands and laid under
   * the row's own looks (`withModelLooks`). Never on a converted model; a committed import names the game's pictures here and
   * never carries them, for each player's install to supply.
   */
  looks?: { of: string; tint?: string; map?: string; like?: string }[];
  /** A building there to be looked at only (`__debug.compareBuildings`): no list of things to put down offers it. */
  lookOnly?: boolean;
}

/** One carried detail level, as the manifest lists it. */
export interface PackLevel {
  level: number;
  near: number;
  far: number;
  tris: number;
  prims: number;
  /** A level the converter's `lods` made for a model the client gave none (`tools/swg/madelods.mjs`), never one of the client's. */
  made?: boolean;
  /** A made level's error, metres: how far the simplifier moved the surface. */
  error?: number;
}

/**
 * One of a model's detail levels once loaded: where it takes over, where the next does, and what it draws
 * of the exterior (a portal building's rooms are drawn by their building at every distance). A level the
 * artists left empty has no primitives: nothing is drawn there.
 */
export interface ModelLevel {
  near: number;
  far: number;
  /** The client's level number. */
  level: number;
  primitives: Primitive[];
  /** A level the converter's `lods` made (its row's `made`): its switch is moved by `LOD_LEVEL_TUNE.madeBias` (`chainNears`). */
  made?: boolean;
}

export interface PackManifest {
  planet: string;
  categories: Record<string, PackModelDef[]>;
  /**
   * The leaf cards the flora draws, by shader: whether the client blended each (else cut it out) and the emissive
   * its light adds, the very values the flora GLBs carry as `extras.swgCard` (the flora command writes both). The
   * card rule finds by it the placed objects that wear a flora card shader too (`cardRule.ts`). Absent on a pack
   * converted before the leaf pass, whose flora GLBs' own cut-out and blended materials stand in.
   */
  cards?: Record<string, { blend: boolean; emissive: number[] }>;
}

/** An object from the game's world snapshot, in SWG coordinates. */
export interface LayoutObject {
  template: string;
  model: string;
  x: number;
  y: number;
  z: number;
  /** Quaternion as w, x, y, z. */
  q: number[];
  radius: number;
  /** Inside a building's cell; positioned relative to it by the converter. */
  contained?: boolean;
  /**
   * For a contained object, the room it stands in (the cell object holding it) and its building's own index in
   * `objects`, as the snapshot says (step 7). Absent in a pack converted before, and `in` wherever the building
   * itself was not placed.
   */
  cell?: number;
  in?: number;
  /** Pack-relative terrain modification layer (.lay) flattening the ground under a building. */
  layer?: string;
  /**
   * The world state it stands in (`restuss=living`, `restuss=ruins`), where it stands in one only: Restuss's launch
   * city and its ruins (`tools/swg/restuss.mjs`). Absent, every state. Read through `standsIn` (`worldState.ts`).
   */
  state?: string;
  /**
   * A piece of a building's interior layout file (`interiors.ts`, appended after the layout's own objects): its key, its
   * building's and its index in the file. Absent on every object of the layout itself.
   */
  ilf?: string;
  /**
   * Its own word on being solid, three ways as a placement's (`RuntimePlacement.solid`): only a piece of an interior layout
   * file carries one (`false` for a seat or a table, which the seated person the data puts there would be pushed off).
   * Absent on every object of the layout itself, which is solid by its size as it always was.
   */
  solid?: boolean;
}

export interface Layout {
  planet: string;
  center: { x: number; z: number };
  /** A world's states, by key (Rori's `restuss`), where it has any: what an arrival takes them from (`worldState.ts`). */
  states?: Record<string, LayoutStateBlock>;
  radius: number;
  /** Pack-relative terrain template (.trn) copied from the game, when the converter found one. */
  terrain?: string;
  objects: LayoutObject[];
}

export interface Primitive {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** Portal cell this primitive belongs to (0 = exterior shell), or -1 for plain models. */
  cell: number;
}

export interface LoadedModel {
  def: PackModelDef;
  scene: THREE.Group;
  primitives: Primitive[];
  /** Horizontal radius from the bounds, for collision approximations. */
  radius: number;
  height: number;
  /** Interior cell boxes in model space (buildings only), used to tell when someone is inside. */
  interiorBoxes: THREE.Box3[];
  /** Overall model-space box. */
  bounds: THREE.Box3;
  /** Portal polygons (model space) with the cells on either side, for tracking which cell someone is in. */
  portals: Portal[];
  /** Per room, 1 where it has a window, which no portal says (`roomWindows.ts`); null with none in any room. */
  windows: Uint8Array | null;
  /** How its ways out are drawn where a wall or a frame stands close behind their polygons (`doorwayFit.ts`); null where each is drawn as its file has it. */
  doorways: DoorwayFit | null;
  /**
   * The detail levels its exterior switches between (step 7), finest first: `levels[0]` is `primitives` less
   * any room's, the others the GLB's `lods` scene. Null for a model with one level, or out of an older pack.
   * Never part of `scene`, so whatever draws the model whole draws it exactly as before.
   */
  levels: ModelLevel[] | null;
  /**
   * An imported model's collider-only pieces (Map-maker II's tenth wave, `extras.swgColliderOnly`: a `-colonly` stand-in):
   * never drawn, so kept out of `primitives`, which everything that draws reads, and built as colliders beside them
   * (`primitiveAt` in `layoutStream.ts`). Absent on every converted model.
   */
  colliderOnly?: Primitive[];
}

export interface Portal {
  verts: THREE.Vector3[];
  /** Triangle indices into verts. */
  indices: number[];
  normal: THREE.Vector3;
  /** Plane offset: normal . p = d on the polygon. */
  d: number;
  /** Set where its triangles are several panes that lie in planes of their own (`isBent`); `normal` and `d` are then the first one's. */
  bent?: true;
  /** Cells joined by this portal ([from, to] pairs as the cells list them). */
  links: { from: number; to: number }[];
  passable: boolean;
}

/**
 * The way up a material's normal map is read against the world's own convention (`World.normalScale`): -1 for an imported
 * model's (Map-maker II's tenth wave, `extras.swgNormalY: -1`), whose glTF normal map has no tangents under it and is meant
 * the way three's own loader reads one (`(1, -1)`), which the world's `(1, 1)` would turn upside down; 1 for every other,
 * which is every converted model.
 */
export function normalYOf(m: THREE.Material): number {
  return m.userData.swgNormalY === -1 ? -1 : 1;
}

/** How long a model's doorways are asked before a frame is let through, milliseconds: a small part of a frame at 144 a second. */
const FIT_SLICE_MS = 2;

/** The client's level number a node's glTF name carries (`lod:<n>`, read through `userData.name`, since GLTFLoader strips the colon), walking up to its scene; -1 for none. */
function lodLevelOf(o: THREE.Object3D): number {
  for (let x: THREE.Object3D | null = o; x; x = x.parent) {
    const m = /^lod:(\d+)$/.exec(String(x.userData?.name ?? ''));
    if (m) return Number(m[1]);
  }
  return -1;
}

/**
 * A model's detail levels out of its manifest entry and the GLB's `lods` scene (step 7): the finest is the
 * exterior of what the model's own nodes draw, each lower level the meshes of its `lod:<n>` node, set up as
 * the model's own are. Null -- the model drawn at its finest everywhere, as before -- for a model with one
 * level, and for any mismatch between the entry and the file (a level the entry says draws something with no
 * node for it), since a half-read chain would draw a hole where a building stands.
 */
function modelLevels(def: PackModelDef, scenes: THREE.Group[], primitives: Primitive[]): ModelLevel[] | null {
  const lods = def.lods;
  if (!lods || lods.length < 2) return null;
  // Only the levels the pick can ever draw: a chain whose switches do not rise (a pack converted before the
  // converter dropped such levels: one gallery hull had every switch at 0 and drew its heaviest "lowest" level at
  // every distance) keeps the coarser of two that clash, and one that comes to its finest alone is drawn so.
  const kept = drawnLevels(lods.map((l) => l.near));
  if (kept.length < 2) return null;
  const wanted = new Set<number>();
  for (let j = 1; j < kept.length; j++) wanted.add(lods[kept[j]].level);
  const scene = scenes.find((s) => /^lods(_\d+)?$/.test(s.name));
  const byLevel = new Map<number, { mesh: THREE.Mesh; material: THREE.Material }[]>();
  scene?.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const level = lodLevelOf(o);
    if (!wanted.has(level)) return;
    let list = byLevel.get(level);
    if (!list) byLevel.set(level, (list = []));
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) list.push({ mesh: o, material: m });
  });
  for (let j = 1; j < kept.length; j++) {
    const row = lods[kept[j]];
    if (row.prims > 0 && !byLevel.get(row.level)?.length) return null;
  }
  // Set up as the model's own meshes are, and only once the chain is known to be whole: a level never drawn
  // registers nothing that the pack's dispose would not reach.
  const prims = new Map<number, Primitive[]>();
  for (const [level, list] of byLevel) {
    const out: Primitive[] = [];
    for (const { mesh, material } of list) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (isReflective(material)) registerReflective(material);
      if (Object.keys(mesh.geometry.morphAttributes).length) {
        mesh.geometry.morphAttributes = {};
        mesh.geometry.morphTargetsRelative = false;
      }
      out.push({ geometry: mesh.geometry, material, cell: -1 });
    }
    prims.set(level, out);
  }
  const out: ModelLevel[] = [];
  for (let j = 0; j < kept.length; j++) {
    const row = lods[kept[j]];
    const next = kept[j + 1];
    const far = next !== undefined ? lods[next].near : row.far;
    const level: ModelLevel = { near: j === 0 ? 0 : row.near, far, level: row.level, primitives: j === 0 ? primitives.filter((p) => p.cell <= 0) : (prims.get(row.level) ?? []) };
    if (j > 0 && row.made === true) level.made = true;
    out.push(level);
  }
  return out;
}

/** A loaded model's levels past the finest, whose meshes are its own (the finest's are `primitives`). */
export function lowerLevels(m: LoadedModel): readonly ModelLevel[] {
  return m.levels && m.levels.length > 1 ? m.levels.slice(1) : NO_LEVELS;
}
const NO_LEVELS: readonly ModelLevel[] = [];

/**
 * A pack's `floors.json` laid onto its manifest's cells (`floor` and `graph` on each cell its block names), the converted
 * packs' and an imports folder's alike; a file of another version, or of no models, lays nothing.
 */
export function mergeFloors(manifest: PackManifest, file: unknown): void {
  const floors = file as { version?: number; models?: Record<string, Record<string, { floor?: CellFloor; graph?: CellGraph }>> } | null;
  if (!floors || floors.version !== FLOOR_PACK_VERSION || !floors.models) return;
  for (const list of Object.values(manifest.categories)) {
    for (const def of list) {
      const byCell = floors.models[def.id];
      if (!byCell || !def.cells) continue;
      for (const cell of def.cells) {
        const block = byCell[String(cell.index)];
        if (!block) continue;
        if (block.floor) cell.floor = block.floor;
        if (block.graph) cell.graph = block.graph;
      }
    }
  }
}

/** The session's one read of the table of every world's leaf card shaders, by the site root it was read from. */
const sharedCards = new Map<string, Promise<void>>();

/**
 * `flora-cards.json` beside the packs (the flora command writes it with every world's flora, `cardRule.ts`'s
 * `registerSharedCards` says what it is), read once a session and answered at once after. A site with no such
 * file (packs converted before it) answers all the same, and the cards are known by the pack's own table and its
 * flora's names as they were.
 */
function loadSharedCards(base: string): Promise<void> {
  let p = sharedCards.get(base);
  if (!p) {
    p = (async () => {
      try {
        const res = await fetch(`${base}assets-private/flora-cards.json`);
        if (res.ok && (res.headers.get('content-type') ?? '').includes('json')) registerSharedCards(await res.json());
      } catch {
        /* no table: each pack's own and its flora's names, as before */
      }
    })();
    sharedCards.set(base, p);
  }
  return p;
}

/** Converted SWG content for one planet, loaded from the private assets folder. */
export class AssetPack {
  private readonly loader = surfaces.withPlugin(new GLTFLoader());
  private readonly cache = new Map<string, Promise<LoadedModel>>();
  private readonly ready = new Map<string, LoadedModel>();
  private readonly bytesCache = new Map<string, Promise<ArrayBuffer | null>>();

  layout: Layout | null = null;

  /**
   * The effects each kind of placed object's client data hangs on it -- a brazier's fire, a fountain's
   * spray, a tiki torch's flame, a streetlamp's glow -- keyed by object template, from the pack's
   * `objeffects.json` (the converter's `objeffects` pass). Keyed by template rather than by model,
   * because templates sharing one model hang different things on it. Null for a pack converted before
   * the pass existed, which places what it always did.
   */
  objectEffects: Record<string, PackEffect[]> | null = null;

  /**
   * The doors standing in its buildings' doorways, from the pack's `doors.json` (the converter's `doors`
   * pass): per model, each door's portal, style, the cells on its two sides and where it hangs, and the
   * styles they use. Null for a pack converted before the pass, whose doorways stand open as they always did.
   */
  doors: DoorsFile | null = null;

  private effectsLoad: Promise<void> | null = null;
  private interiorsLoad: Promise<InteriorsFile | null> | null = null;

  /**
   * The furniture the client stood in this pack's buildings' rooms (`interiors.json`, the converter's `interiors` pass:
   * `interiors.ts`), fetched once and answered at once after: null for a pack with no building with rooms (no file is ever
   * asked of it), one converted before the pass, or a file of another shape, which stands what it always stood.
   */
  loadInteriors(): Promise<InteriorsFile | null> {
    this.interiorsLoad ??= (async () => {
      if (!Object.values(this.manifest.categories).some((list) => list.some((d) => !!d.cells?.length))) return null;
      try {
        const res = await fetch(`${this.baseUrl}interiors.json`);
        if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
        const file: unknown = await res.json();
        return interiorsReadable(file) ? file : null;
      } catch {
        return null;
      }
    })();
    return this.interiorsLoad;
  }

  /**
   * Reads `objeffects.json`, once: every caller gets the one fetch, so a placement can wait on it for
   * nothing once it has landed. A pack that has no table keeps `objectEffects` null.
   */
  loadObjectEffects(): Promise<void> {
    this.effectsLoad ??= this.fetchObjectEffects();
    return this.effectsLoad;
  }

  private async fetchObjectEffects(): Promise<void> {
    try {
      const res = await fetch(`${this.baseUrl}objeffects.json`);
      if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return;
      const table = (await res.json()) as { version?: number; templates?: Record<string, PackEffect[]> };
      if (table.version === OBJECT_EFFECTS_VERSION && table.templates) this.objectEffects = table.templates;
    } catch {
      /* no table: the objects stand as they always did */
    }
  }

  readonly manifest: PackManifest;
  private readonly baseUrl: string;
  /** A folder of the owner's own imported models (`load`'s `dir`), not a converted pack: what the world lets go and reloads apart. */
  imported = false;
  /** What its loaded models wear of the game's one list of pictures (`sharedImages.ts`), given back with the pack. */
  private readonly worn = new WornPictures();

  // Written out, not as parameter properties: node's type stripping runs this file in the leaf cards' wiring test.
  private constructor(manifest: PackManifest, baseUrl: string) {
    this.manifest = manifest;
    this.baseUrl = baseUrl;
    for (const list of Object.values(manifest.categories)) for (const def of list) cutDoorways(def);
    this.loader.register((parser) => sharedImages.plugin(parser));
  }

  /** The folder this pack is served from, which a pack standing behind another's needs to be named relative to. */
  get root(): string {
    return this.baseUrl;
  }

  /**
   * A pack over a folder whose manifest is already in hand and is not a planet's.
   *
   * The props pack is the one of these: it is a catalogue of things first and a bag of models
   * second, so its file lists eight and a half thousand props over three thousand models and is
   * read by the panel rather than by the streamer. Building a pack from that list here, instead of
   * writing the whole manifest twice in the converter, is the difference between a change of file
   * shape (a nine-hundred-megabyte reconversion) and no change at all.
   *
   * Nothing is fetched: there is no layout to place and no floors to read, because nobody walks
   * inside a chair.
   */
  static from(manifest: PackManifest, baseUrl: string): AssetPack {
    return new AssetPack(manifest, baseUrl);
  }

  /**
   * Row 23d: a pack the game made in memory, for a space zone of the owner's own (`src/data/addedZones.ts`): its few files in
   * hand (each written as JSON, read back through `bytes` as a converted pack's are), its layout given, and nothing ever
   * fetched for it: a file it does not hold is simply not there, as a converted pack's missing file is.
   */
  static made(manifest: PackManifest, baseUrl: string, files: Readonly<Record<string, unknown>>, layout: Layout | null): AssetPack {
    const pack = new AssetPack(manifest, baseUrl);
    pack.inMemory = true;
    const enc = new TextEncoder();
    for (const [name, value] of Object.entries(files)) {
      const b = enc.encode(JSON.stringify(value));
      pack.bytesCache.set(name, Promise.resolve(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
    }
    pack.layout = layout;
    pack.effectsLoad = Promise.resolve();
    pack.interiorsLoad = Promise.resolve(null);
    return pack;
  }

  /** Row 23d: a pack made in memory (`made`), which asks the server for nothing. */
  inMemory = false;

  /**
   * `base` is the site's own root (the build's base URL unless a test names one). The manifest is the pack's one probe
   * (`manifestText` in `packFiles.ts`): shared with whatever is waiting on whether the pack is there, never asked for a
   * world that declares no pack, and asked once a session for one whose pack is missing.
   */
  /**
   * `{ layout: false }` is the **light** load a guest world is read with (a Naboo tree stood on Tatooine or on a
   * real-elevation world, `PlacementRow.from`): the manifest, the trees' collision shapes, the doors, the client data's
   * effects and, for a pack with cells, the floors, and never `layout.json`, which is 0.3 to 4 MB of a world's placed
   * objects nobody standing one model of it needs.
   *
   * `{ dir }` (Map-maker II's tenth wave) is a pack of the owner's own models, made by the import command (`imports/` or
   * `imports-private/` under the site's root, `World.importsPack`): read as any pack is, its manifest asked every time, its
   * flora's shapes read beside it, and, where a model of it is a house with rooms (the eleventh wave), its floors and doors
   * beside it as a converted pack's are, asked every time too; never a layout or the client data's effects.
   */
  static async load(planetId: string, base: string = import.meta.env.BASE_URL, opts: { layout?: boolean; dir?: string } = {}): Promise<AssetPack | null> {
    const baseUrl = opts.dir ? `${base}${opts.dir}` : `${base}assets-private/${planetId}/`;
    try {
      const text = await manifestText(planetId, base, opts.dir);
      if (text === null) return null;
      const manifest = JSON.parse(text) as PackManifest;
      // The leaf card shaders, known before any of the pack's models load, so a placed object wearing one is ruled
      // as it loads exactly as a planted one is: every world's flora cards (`flora-cards.json` beside the packs,
      // read once a session), since a world's placed trees can wear a shader only another world plants, and the
      // pack's own table over them.
      await loadSharedCards(base);
      registerPackCards(manifest.cards);
      const pack = new AssetPack(manifest, baseUrl);
      if (opts.dir) {
        // An import's folder: its flora's own shapes, and the pack's one difference from a converted one (`imported`).
        pack.imported = true;
        pack.effectsLoad = Promise.resolve();
        if (manifest.categories.flora?.length) {
          try {
            const cr = await fetch(`${baseUrl}flora-collision.json`, { cache: 'no-store' });
            if (cr.ok && (cr.headers.get('content-type') ?? '').includes('json')) mergeFloraCollision(manifest.categories.flora, await cr.json());
          } catch {
            /* no shapes: its flora stands on the guess */
          }
        }
        // A house of the owner's with rooms (the eleventh wave): its rooms' floors and its doors (rows naming a style, whose
        // numbers are the player's own gallery pack's: `Doors.moreStyles`), beside the manifest as a converted pack's are,
        // asked every time since the import command rewrites them while a session runs. A folder of no house asks neither.
        if (Object.values(manifest.categories).some((list) => list.some((d) => !!d.cells?.length))) {
          try {
            const fr = await fetch(`${baseUrl}floors.json`, { cache: 'no-store' });
            if (fr.ok && (fr.headers.get('content-type') ?? '').includes('json')) mergeFloors(manifest, await fr.json());
          } catch {
            /* no floors: a body inside steers straight at its goal */
          }
          try {
            const dr = await fetch(`${baseUrl}doors.json`, { cache: 'no-store' });
            if (dr.ok && (dr.headers.get('content-type') ?? '').includes('json')) {
              const doors = (await dr.json()) as DoorsFile;
              if (doors.version === DOORS_PACK_VERSION && doors.models && doors.styles) pack.doors = doors;
            }
          } catch {
            /* no doors: its doorways stand open */
          }
        }
        return pack;
      }
      if (opts.layout !== false) {
        try {
          const lr = await fetch(`${baseUrl}layout.json`);
          if (lr.ok && (lr.headers.get('content-type') ?? '').includes('json')) pack.layout = (await lr.json()) as Layout;
        } catch {
          pack.layout = null;
        }
      }
      // The cells' walkable floors and the doors in their doorways are written only for a pack with portal buildings
      // (a model with cells): a pack with none (every space zone, two of Kashyyyk's zones) has neither file, and is
      // not asked for them.
      const cells = Object.values(manifest.categories).some((list) => list.some((d) => !!d.cells?.length));
      // The cells' walkable floors, written beside the manifest rather than in it (the manifests
      // are written indented and a floor is thousands of plain numbers). A pack converted before
      // they were read has no such file: the cells keep no floor and everything that walks indoors
      // steers straight at its goal, which is what it did before this existed.
      if (cells) {
        try {
          const fr = await fetch(`${baseUrl}floors.json`);
          if (fr.ok && (fr.headers.get('content-type') ?? '').includes('json')) mergeFloors(manifest, await fr.json());
        } catch {
          /* no floors in this pack: the game steers, as it always has */
        }
      }
      // The trees' and rocks' own collision shapes, beside the manifest as the floors are. A pack
      // converted before the pass has none, and its plantings stand on the guessed cylinders.
      if (manifest.categories.flora?.length) {
        try {
          const cr = await fetch(`${baseUrl}flora-collision.json`);
          if (cr.ok && (cr.headers.get('content-type') ?? '').includes('json')) mergeFloraCollision(manifest.categories.flora, await cr.json());
        } catch {
          /* no collision shapes in this pack: the trees are guessed, as they always were */
        }
      }
      // The doors in the buildings' doorways, beside the manifest as the floors are. Only a pack with
      // portal buildings has the file; one converted before the pass has none and its doorways stand open.
      if (cells) {
        try {
          const dr = await fetch(`${baseUrl}doors.json`);
          if (dr.ok && (dr.headers.get('content-type') ?? '').includes('json')) {
            const doors = (await dr.json()) as DoorsFile;
            if (doors.version === DOORS_PACK_VERSION && doors.models && doors.styles) pack.doors = doors;
          }
        } catch {
          /* no doors in this pack */
        }
      }
      await pack.loadObjectEffects();
      return pack;
    } catch {
      return null;
    }
  }

  category(name: string): PackModelDef[] {
    return this.manifest.categories[name] ?? [];
  }

  /** The flora's own defs by id, made the first time they are asked for. */
  private floraIds: Map<string, PackModelDef> | null = null;
  private floraDef(id: string): PackModelDef | undefined {
    this.floraIds ??= new Map((this.manifest.categories.flora ?? []).map((d) => [d.id, d]));
    return this.floraIds.get(id);
  }

  /** The flora def a planted model loads by, or undefined for a model this pack does not plant (its collision shapes ride on it). */
  floraDefOf(id: string): PackModelDef | undefined {
    return this.floraDef(id);
  }

  /**
   * Whether a model is the planet's flora (planted by the terrain), as against a placed object or a prop: by its
   * id, since a planted model the world also places is filed under both, and a def taken from one list is never
   * the other's object.
   */
  isFlora(def: PackModelDef): boolean {
    return this.floraDef(def.id) !== undefined;
  }

  find(id: string): PackModelDef | undefined {
    for (const list of Object.values(this.manifest.categories)) {
      const hit = list.find((m) => m.id === id);
      if (hit) return hit;
    }
    return undefined;
  }

  /**
   * The def a model loads by. A planted model is its flora def, wherever it is asked for: a world that also places
   * it (Kashyyyk's wroshyrs, its trillium palms) lists it first under its placed objects, and loaded by that entry
   * every planting drew the snapshot's GLB -- no bled leaves, no card class -- and stood on a guessed cylinder,
   * since the collision shapes the client authored are merged onto the flora's defs. The two are the same
   * appearance at the same bounds and levels, so a placed copy loses nothing by the flora's file.
   */
  private defFor(id: string): PackModelDef | undefined {
    return this.floraDef(id) ?? this.find(id);
  }

  model(id: string): Promise<LoadedModel> {
    let p = this.cache.get(id);
    if (!p) {
      const def = this.defFor(id);
      if (!def) return Promise.reject(new Error(`model ${id} is not in the ${this.manifest.planet} pack`));
      p = this.file(def.file).then(async (gltf) => {
        const primitives: Primitive[] = [];
        // An imported model's collider-only pieces and any light its file carried (Map-maker II's tenth wave): the import pass
        // leaves no light, and a file put in the folder by hand is held to it here, since a light added to the scene by a path
        // that adds a model's whole scene changes the light count and rebuilds every program.
        let colliderOnly: Primitive[] | undefined;
        if (this.imported) {
          const lights: THREE.Object3D[] = [];
          for (const s of gltf.scenes ?? [gltf.scene]) s.traverse((o) => void ((o as THREE.Light).isLight && lights.push(o)));
          for (const l of lights) l.removeFromParent();
        }
        gltf.scene.traverse((o) => {
          if (o instanceof THREE.Mesh && this.imported && !Array.isArray(o.material) && o.material.userData.swgColliderOnly === true) {
            // In the room it stands under (a house's, the eleventh wave: a room's stand-in is the room's, solid to someone
            // indoors), and in none on a model with no rooms, -1 as it always was.
            (colliderOnly ??= []).push({ geometry: o.geometry, material: o.material, cell: meshCellOf(o) });
            o.visible = false;
            return;
          }
          if (o instanceof THREE.Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            // GLTFLoader strips ':' from node names, so "cell:0:exterior" arrives as "cell0exterior", and a cell whose own
            // name begins with a digit cannot be read back from that ("cell:17:4way" would be cell 174): the original name
            // it keeps (`userData.name`) is read first, on the nearest node carrying one (`meshCellOf`).
            const cell = meshCellOf(o);
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (let i = 0; i < mats.length; i++) {
              let m = mats[i];
              // Interior cells get their own material instances: the portal renderer stencils them apart from the shell.
              if (cell > 0 && !m.userData.interior) {
                const original = m;
                m = m.clone();
                m.userData.interior = true;
                // The copy alone joins the reflections' registry, which holds what it is given until that is disposed:
                // the original joins where the shell wears it, and one no piece wears would never leave it, nor would
                // its pictures. The copy takes the original's own strength, not the one the registry has written into
                // the original's field where that has joined.
                if (isReflective(m)) registerReflective(m, original as THREE.MeshStandardMaterial);
                mats[i] = m;
                if (Array.isArray(o.material)) o.material[i] = m;
                else o.material = m;
              } else if (isReflective(m)) registerReflective(m);
              primitives.push({ geometry: o.geometry, material: m, cell });
            }
            // A placed object never morphs: it stands at its default shape. A geometry that came
            // with blend targets (an NPC's clothing carries the body's) would leave the instanced
            // mesh drawn from it without morph influences, and the renderer's morph update
            // throws on that, so the targets are dropped here.
            if (Object.keys(o.geometry.morphAttributes).length) {
              o.geometry.morphAttributes = {};
              o.geometry.morphTargetsRelative = false;
            }
          }
        });
        // The leaf cards' rule, the mirror and the sway, every level of the model, before anything draws it: the
        // one place every model's geometry and materials pass, the flora's, the placed objects' and a guest pack's
        // alike (`cardRule.ts`, `cardBacks.ts`, `floraSway.ts`). Its own scene first: its cards' crown is that one's.
        const scenes = [gltf.scene, ...(gltf.scenes ?? []).filter((s) => s !== gltf.scene)];
        const flora = this.isFlora(def);
        prepareCardModel(scenes, { flora }, CARD_LIGHT_TUNE.box);
        // An imported model is measured under its content-hashed file, never its id: the sway's table is kept for the session,
        // and a model made again under its id (taller, another canopy) and read again by the editor's Reload imports would
        // otherwise sway from the shape it had.
        prepareSwayModel(scenes, `${this.baseUrl}${this.imported ? def.file : def.id}`, def.id, { flora, building: !!def.cells?.length });
        const levels = modelLevels(def, gltf.scenes ?? [], primitives);
        const { min, max } = def.bounds;
        // The corners taken as an extent, never by which is called min (the BOX lesson: a pack converted
        // before the box chunk was read properly carries them swapped, which read as a negative radius --
        // and this radius files a placed thing's tier, sizes a building's room range and decides a shadow).
        // One function the walk grid's bake reads too (`modelExtentOf`), so a guessed trunk stands alike in both.
        const extent = modelExtentOf(def.bounds);
        const interiorBoxes = (def.cells ?? [])
          .filter((c) => c.index > 0)
          .map((c) => new THREE.Box3(new THREE.Vector3(...(c.bounds.min as [number, number, number])), new THREE.Vector3(...(c.bounds.max as [number, number, number]))));
        const portals: Portal[] = (def.portals ?? []).map((poly) => {
          const verts = poly.v.map((v) => new THREE.Vector3(v[0], v[1], v[2]));
          const indices = poly.i.filter((k) => k >= 0 && k < verts.length);
          const normal = new THREE.Vector3(0, 0, 1);
          if (indices.length >= 3) {
            const a = verts[indices[0]];
            const b = verts[indices[1]];
            const c = verts[indices[2]];
            normal.copy(b).sub(a).cross(new THREE.Vector3().copy(c).sub(a)).normalize();
          }
          const own: Portal = { verts, indices, normal, d: verts.length ? normal.dot(verts[indices[0] ?? 0]) : 0, links: [], passable: true };
          if (indices.length > 3 && isBent(own)) own.bent = true;
          return own;
        });
        for (const c of def.cells ?? []) {
          for (const link of c.portals ?? []) {
            const portal = portals[link.geometry];
            if (!portal) continue;
            portal.links.push({ from: c.index, to: link.target });
            if (!link.passable) portal.passable = false;
          }
        }
        // How each doorway is drawn can take longer to find than a frame has: a piece at a time, a frame let through between.
        const fitting = fitDoorways({ primitives, portals });
        let fitted = fitting.next();
        for (let since = performance.now(); !fitted.done; fitted = fitting.next())
          if (performance.now() - since > FIT_SLICE_MS) {
            await browserBreath();
            since = performance.now();
          }
        return {
          def,
          scene: gltf.scene,
          primitives,
          radius: extent.radius,
          height: extent.height,
          interiorBoxes,
          bounds: new THREE.Box3(new THREE.Vector3(min[0], min[1], min[2]), new THREE.Vector3(max[0], max[1], max[2])),
          portals,
          windows: roomWindows({ primitives, portals }),
          doorways: fitted.value,
          levels,
          ...(colliderOnly ? { colliderOnly } : {}),
        };
      });
      this.cache.set(id, p);
      void p.then((m) => this.ready.set(id, m)).catch(() => undefined);
    }
    return p;
  }

  /**
   * One of the pack's model files, its textures put on the game's list and held there for the model, before anything reads or
   * copies a material of it. One that lands after the pack was let go keeps nothing.
   */
  private async file(file: string): Promise<GLTF> {
    const gltf = await this.loader.loadAsync(this.baseUrl + file);
    await this.worn.land(gltf);
    return gltf;
  }

  /** The textures its models wear, each once, and their size on the card with their mips, for the console. */
  get pictures(): { worn: number; wornMB: number } {
    return this.worn.tally;
  }

  /** What its models wear held once more, by whoever asks: a world loaded again while it stands keeps its pictures so. */
  holdPictures(): PictureHold[] {
    return this.worn.again();
  }

  /** A model that has already finished loading, or null. */
  loaded(id: string): LoadedModel | null {
    return this.ready.get(id) ?? null;
  }

  /** Absolute URL of a pack-relative file. */
  url(file: string): string {
    return this.baseUrl + file;
  }

  /** Raw bytes of a pack file (terrain templates, layer files); null when missing. */
  bytes(file: string): Promise<ArrayBuffer | null> {
    let p = this.bytesCache.get(file);
    if (!p && this.inMemory) return Promise.resolve(null);
    if (!p) {
      p = fetch(this.baseUrl + file)
        .then(async (res) => {
          if (!res.ok || (res.headers.get('content-type') ?? '').includes('text/html')) return null;
          return res.arrayBuffer();
        })
        .catch(() => null);
      this.bytesCache.set(file, p);
    }
    return p;
  }

  /** The planet's terrain template bytes, if the pack carries one. */
  terrain(): Promise<ArrayBuffer | null> {
    return this.layout?.terrain ? this.bytes(this.layout.terrain) : Promise.resolve(null);
  }

  async models(ids: string[]): Promise<LoadedModel[]> {
    const out: LoadedModel[] = [];
    for (const id of ids) {
      try {
        out.push(await this.model(id));
      } catch (err) {
        console.warn(`asset pack: ${id} failed to load`, err);
      }
    }
    return out;
  }

  /**
   * Every material of every model this pack has finished loading: what a world must take out of the portal
   * renderer's set and the cascades' map before the pack disposes them, since both hold what they are given.
   */
  loadedMaterials(): THREE.Material[] {
    const out: THREE.Material[] = [];
    for (const m of this.ready.values()) {
      for (const prim of m.primitives) out.push(prim.material);
      // A lower level's own materials (an atlas, a sprite card): joined to the same sets when its meshes were prepared.
      for (const lv of lowerLevels(m)) for (const prim of lv.primitives) out.push(prim.material);
    }
    return out;
  }

  /**
   * The pack let go: every model's geometry and materials, a model still loading when it lands, and at once its hold on every
   * picture they wear, so what nothing else wears is off the card before another world's come. A material's dispose frees no
   * picture, and one only dropped waits there, and decoded in the page, for the garbage collector.
   */
  dispose(): void {
    this.worn.give();
    for (const p of this.cache.values()) {
      void p.then((m) => {
        for (const prim of [...m.primitives, ...lowerLevels(m).flatMap((lv) => lv.primitives), ...(m.colliderOnly ?? [])]) {
          prim.geometry.dispose();
          prim.material.dispose();
        }
      }).catch(() => undefined);
    }
    this.cache.clear();
    this.ready.clear();
  }
}
