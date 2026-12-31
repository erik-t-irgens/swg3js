// The models and animation packs the mobiles stand on, loaded once and shared: a model by file, a
// pack by id. One cache per base URL at module level, so it outlives a planet (a travel must not
// throw away a model about to be used again). Every asset counts who holds it; one nobody holds
// stays until the bytes run over the budget, oldest first. The budget is enforced where it can
// be, at the spawn (`wouldCost` against `referencedBytes`), because a trim can only free what
// nothing points at.
//
// Every model is made ready once, before the first mobile wearing it is shown (the world's
// `prepareActor`: the portal stencil, the shadow cascades, its textures uploaded and its programs
// compiled a mesh at a time), so only the first of a species ever waits and no first sight stalls.
//
// The pictures a model or a look brought are the game's one list's (`sharedImages.ts`), and a person's look
// shares every piece it has in common with the other looks besides (lookShare.ts): an asset's own bytes are
// then only what is its alone, and the shared pieces are counted once each, referenced while anything that
// is out holds them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
// The value imports carry their extensions so the node tests can drive the cache itself (lookBudget.test.ts).
import { surfaces } from '../surfaces.ts';
import { packedFile } from '../packedPictures.ts';
import { sharedImages, textureBytes } from '../sharedImages.ts';
import { movesCovered, movesPlugin } from '../../core/moveTurns.ts';
import { LOOK_LABEL } from '../../core/programQueue.ts';
import { cloneShared } from './cloneShared.ts';
import type { AnimPack, MobileEntry, Vec3 } from './types';
import type { MobileCatalogue } from './catalogue';
import { makeAdditiveOnce, missingCarries, missingRoles, rolesFor, type PackClipSource } from './packClips.ts';
import { makeHologram } from './hologram.ts';
import { SHADE_MATERIAL, dropShade, pourShade } from './shade.ts';
import { buildLook, isLook, lookFolder, lookKey } from './look.ts';
import { FreeTally, LOOK_SHARE, LookShare, geometryBytes, texturesOf, type LookHold } from './lookShare.ts';
import { roomJob, type RoomJob } from '../roomDefer.ts';

/**
 * The cache's numbers: the bytes it may hold, loads at once, and how long a failed file is not asked for again (ms).
 * The budget was 180 MB until the performance pass's second wave stored every skinned mesh's joints as floats and padded
 * its morph targets to the ladder's rungs at load (`skinnedLoad.ts`), which the same people's models measure 3.1% the
 * bigger for (Bestine's square, the two hatches off and then on with the budget out of the way: 264.0 against 272.3 MB
 * referenced); 3.1% of the 180 the town filled is 5.7 MB, rounded up to the next five, 10 MB, so the same town stands the
 * same people. And 10 MB more by the same rule for the shape each look throws its shadow through (`shade.ts`): 5.4 of the
 * 185.5 MB that Mos Eisley wears round its cantina.
 */
export const MOBILE_CACHE = { budget: 200e6, concurrency: 2, failFor: 30_000, screenConcurrency: 6 };

/**
 * `MOBILE_CACHE.screenConcurrency` (the GPU port's pass 1, wave 8, cut 4): the loads at once while a loading screen covers
 * the world, from the moment it comes up to the moment it begins to go (`screenLoads`), on either renderer; play keeps
 * `concurrency`. Behind a screen a load's unpacking stutters nothing anybody sees, and the people a town stands there came
 * in about 0.9 s the sooner six at a time than two. The budget for bodies is checked at every spawn as before, so more at
 * once never stands more than it allows. 2 is the old way, for comparing (`__debug.mobileTune({ screenConcurrency: 2 })`).
 */
let behindScreen = false;

/** How many loads may be under way now: `screenConcurrency` behind a loading screen, `concurrency` in play. */
function loadSlots(): number {
  return behindScreen ? MOBILE_CACHE.screenConcurrency : MOBILE_CACHE.concurrency;
}

/**
 * The game says a loading screen came up (true) or has begun to go (false): the slots follow at once. Coming up, every
 * cache's waiting loads take the slots that opened; going, no load starts until those under way are fewer than
 * `concurrency` (a load is never stopped part way). A file's moves are read in one go behind it too, whoever's file it
 * is (`moveTurns.ts`).
 */
export function screenLoads(up: boolean): void {
  if (behindScreen === up) return;
  behindScreen = up;
  movesCovered(up);
  if (up) wakeLoads();
}

/** Every cache's waiting loads into whatever slots are free now (a screen up, a number raised live). */
export function wakeLoads(): void {
  for (const c of caches.values()) c.wake();
}

/** Whether a loading screen covers the world as far as the loads know: for the console and the tests. */
export function loadsBehindScreen(): boolean {
  return behindScreen;
}

/**
 * GPU bytes a model takes, over its bytes on disk as the catalogue has them, until it has been loaded and measured: its PNGs as four
 * bytes a point with their smaller sizes, or, where the converter packed them for the card, the blocks they became, whose bytes
 * on disk the catalogue does not have. People's and creatures' own models came to 3.2 and 0.9 in all, their variants to 3.6 and 1.
 */
const DISK_TO_GPU = 3.5;
const DISK_TO_GPU_PACKED = 1;
/** A model or pack the catalogue gives no size for is taken to be this big. */
const UNKNOWN_BYTES = 4e6;
/** What a hologram asset weighs of its own: one material (its geometry and textures are its plain asset's). */
const HOLOGRAM_BYTES = 1024;

export interface ModelAsset {
  kind: 'model';
  key: string;
  file: string;
  scene: THREE.Group;
  joints: number;
  meshes: THREE.Mesh[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
  bounds: { min: Vec3; max: Vec3 };
  bytes: number;
  refs: number;
  lastUsed: number;
  prepared: Promise<void> | null;
  hologram: boolean;
  /** A hologram's plain asset, held for its life: its geometry and textures are that one's. */
  base: ModelAsset | null;
  /** A look (a parts body dressed from the catalogue) rather than a model file; `file` is then its key. */
  look?: boolean;
  /** A look's outfit pieces that would not go on. */
  missing?: string[];
  /**
   * What it holds of the shared pieces (lookShare.ts), its pictures on the game's list among them: `bytes` is
   * only what is its alone, and what it holds is counted by the share, once however many hold it. A hologram
   * has none, its pieces its plain asset's.
   */
  hold?: LookHold;
  /**
   * Its rooms pass's programs (the room deferral, `roomDefer.ts`): `ready` false while an asset first wanted by a body
   * stood outdoors has had only its world pass built, until the job pushed after it answers; `promote` makes that job
   * urgent (a body of it counts in a room before it is ready). Read by `Mobile.roomReady`. Ready from the start for an
   * asset first wanted indoors, which keeps both passes urgent. Marked `gone` when the asset is disposed, so work still
   * queued for it compiles nothing; left not ready when a world's unload let its work go unbuilt (`resume` asks again).
   */
  roomJob?: RoomJob;
}

export interface PackAsset extends PackClipSource {
  kind: 'pack';
  key: string;
  id: string;
  json: AnimPack;
  bytes: number;
  refs: number;
  lastUsed: number;
}

export interface AssetStat {
  key: string;
  refs: number;
  bytes: number;
  /** Seconds since something last took it. */
  age: number;
  /** The bytes of the shared pieces it wears (counted once, by the share), and of those no other model or look wears. */
  shared?: number;
  alone?: number;
}

// The hologram's look lives in hologram.ts; re-exported for anything that took it from here.
export { makeHologram };

/** What a look asset is built from: the entry (a dressed NPC, or a person on a parts model) and the catalogue it is in. */
export interface LookSpec {
  entry: MobileEntry;
  cat: MobileCatalogue;
}

/**
 * A dressed look's GPU bytes before it has been built: a species body and head, and each piece of
 * the outfit, on disk (times DISK_TO_GPU). Measured in a browser, 19 human and Twi'lek looks of 3
 * to 6 pieces weighed 8.3 to 14.1 MB; these give 9.1 to 13.3 MB for them. Once a species' look has
 * been measured, its estimates are scaled by what the measured ones came to (`lookScale`).
 */
const LOOK_BODY_BYTES = 2.0e6;
const LOOK_PIECE_BYTES = 0.3e6;
/**
 * The measured-over-guessed scale a species' dressed estimates take, never below or above these. The guess is of pictures as points:
 * of 58 looks the lightest came to a half of it, and to a fifth with their files packed.
 */
const LOOK_SCALE_MIN = 0.15;
const LOOK_SCALE_MAX = 3;
/**
 * That scale for a species none of whose looks has been measured, where the last model read was packed. The same sixty looks came to
 * 1.1 of the guess in the middle with their files plain, and to 0.57 packed: more than their own pictures shrank by, since what is
 * recoloured in play stands as points either way.
 */
const LOOK_SCALE_PACKED = 0.6;

/** A dressed look's GPU bytes by the formula alone, before any of its species has been measured. */
function dressedGuess(entry: MobileEntry): number {
  return (LOOK_BODY_BYTES + LOOK_PIECE_BYTES * (entry.outfit?.length ?? 0)) * DISK_TO_GPU;
}

/**
 * The share of a look's bytes that are its own when another look of its body is out, as measured, never
 * below or above these: what a look's estimate is scaled by then (`uniqueShare`).
 */
const UNIQUE_MIN = 0.05;
const UNIQUE_MAX = 1;

function clipBytes(c: THREE.AnimationClip): number {
  let n = 0;
  for (const t of c.tracks) n += t.times.byteLength + (t.values as Float32Array).byteLength;
  return n;
}

const caches = new Map<string, MobileAssets>();

export class MobileAssets {
  /** The one cache for a base URL. */
  static for(baseUrl: string): MobileAssets {
    let c = caches.get(baseUrl);
    if (!c) {
      c = new MobileAssets(baseUrl);
      caches.set(baseUrl, c);
    }
    return c;
  }

  /**
   * Set by the world on every load (to `World.prepareActor`): register, upload and compile an
   * actor before it is shown. This is the hook anything else that must see a new mobile prototype
   * chains onto (the motion blur's own preparation among them), not the fighters' compile hook.
   * `roomsLater` is the room deferral's handle (`roomDefer.ts`) for an asset first wanted by a body stood outdoors.
   */
  prepare: ((root: THREE.Object3D, label?: string, roomsLater?: RoomJob) => Promise<void>) | null = null;
  /** Set by the world: take disposed materials out of the portal set and the cascades' map. */
  forget: ((materials: readonly THREE.Material[]) => void) | null = null;
  /** Set by the game once: what else must see a new prototype before it is shown, after `prepare` (the motion blur's shaders for its morph counts). */
  alsoPrepare: ((root: THREE.Object3D) => Promise<void>) | null = null;

  private readonly models = new Map<string, ModelAsset>();
  private readonly packs = new Map<string, PackAsset>();
  /**
   * Loads in flight, each with who has asked for it and what it is expected to weigh: a load with
   * claims counts as referenced from the moment it starts, so several spawns in one tick cannot
   * all pass the budget before any of them has landed.
   */
  private readonly modelJobs = new Map<string, { promise: Promise<ModelAsset>; claims: number; estimate: number }>();
  private readonly packJobs = new Map<string, { promise: Promise<PackAsset>; claims: number; estimate: number }>();
  private readonly jsons = new Map<string, Promise<AnimPack>>();
  private readonly failures = new Map<string, { at: number; message: string }>();
  private readonly loader = surfaces.withPlugin(new GLTFLoader());
  private active = 0;
  private readonly waiting: (() => void)[] = [];
  /** Packs whose roles name clips the GLB lacks, reported once each. */
  private readonly reported = new Set<string>();
  /**
   * Per species, what its dressed looks weighed against what `estimate` guessed for them (the
   * largest ratio seen), so the budget check for the next look of that species is not too low.
   */
  private readonly lookScale = new Map<string, number>();
  /** What a plain model is taken to weigh over its bytes on disk, by the last one read, since the converter packs them all in one go: the larger until one is read. A species' first dressed look goes by it too (`estimate`). */
  private diskToGpu = DISK_TO_GPU;
  /** The pieces the models and looks share (lookShare.ts), counted once each whoever holds them. */
  readonly shared = new LookShare();
  /**
   * Per body folder, the share of a look's bytes that standing it really added while another look of
   * that body was out (the largest seen, as `lookScale` keeps the largest ratio, so a budget check made on
   * the estimate is not too low): what the next one's estimate is scaled by while its body is out or being
   * built (`estimate`).
   */
  private readonly uniqueShare = new Map<string, number>();
  /** The one set the standing people make room by (`MobileManager.frees`), counted together. */
  readonly freeTally = new FreeTally();
  private readonly baseUrl: string;

  private constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
    this.loader.register((parser) => sharedImages.plugin(parser));
    this.loader.register(movesPlugin);
  }

  private url(path: string): string {
    return `${this.baseUrl}assets-private/${path}`;
  }

  /** The failure remembered for a file, if it is recent: the same message, not another fetch. */
  failure(file: string): string | null {
    const f = this.failures.get(file);
    if (!f) return null;
    if (performance.now() - f.at > MOBILE_CACHE.failFor) {
      this.failures.delete(file);
      return null;
    }
    return f.message;
  }

  private fail(file: string, err: unknown): Error {
    const message = `${file} would not load: ${String((err as Error)?.message ?? err)}`;
    this.failures.set(file, { at: performance.now(), message });
    console.warn(`mobiles: ${message}`);
    return new Error(message);
  }

  /** Let as many waiting loads go as there are free slots now; each looks at the slots again before it starts. */
  wake(): void {
    for (let free = loadSlots() - this.active; free > 0 && this.waiting.length; free--) this.waiting.shift()?.();
  }

  /** How many loads are under way now (holding a slot), for the console and the tests. */
  get underWay(): number {
    return this.active;
  }

  /** One of the loading slots (`loadSlots`: `concurrency`, or `screenConcurrency` behind a screen); a load waits for a free one. */
  private async slot<T>(fn: () => Promise<T>): Promise<T> {
    // A load let go that finds the slots still full (a screen went meanwhile) waits again at the head of the line, so the
    // loads still start in the order they were asked.
    for (let again = false; this.active >= loadSlots(); again = true) {
      await new Promise<void>((resolve) => {
        if (again) this.waiting.unshift(resolve);
        else this.waiting.push(resolve);
      });
    }
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      this.waiting.shift()?.();
    }
  }

  /** How many loads are in flight or queued. */
  get loading(): number {
    return this.modelJobs.size + this.packJobs.size;
  }

  /**
   * A model, loaded and prepared, with a reference taken for the caller (one `release` each).
   * A hologram is its own asset, `<file>#holo`, made from the plain one's parsed scene and never
   * fetched twice.
   */
  acquireModel(file: string, opts: { hologram: boolean; bounds?: { min: Vec3; max: Vec3 }; estimate?: number; look?: LookSpec; indoors?: boolean }): Promise<ModelAsset> {
    const key = opts.hologram ? `${file}#holo` : file;
    const have = this.models.get(key);
    if (have) {
      have.refs++;
      have.lastUsed = performance.now();
      // Wanted indoors before its rooms programs are in (it was first stood outdoors): that job goes ahead now. Wanted
      // outdoors after its rooms work was let go unbuilt (a world unloaded while it waited): that work is asked for again,
      // below the urgent rank; while it is merely still waiting, `resume` does nothing.
      if (have.roomJob && !have.roomJob.ready) {
        if (opts.indoors) have.roomJob.promote();
        else have.roomJob.resume();
      }
      return (have.prepared ?? Promise.resolve()).then(() => have);
    }
    const failed = this.failure(file);
    if (failed) return Promise.reject(new Error(failed));
    let job = this.modelJobs.get(key);
    if (!job) {
      // A hologram's own weight is its material; the plain asset it holds is a job of its own, with the model's estimate.
      const j = { promise: null as unknown as Promise<ModelAsset>, claims: 0, estimate: opts.hologram ? HOLOGRAM_BYTES : (opts.estimate ?? UNKNOWN_BYTES) };
      // The first body to want it decides whether its rooms pass may follow it (stood outdoors) or not (indoors).
      const later = !opts.indoors;
      j.promise = (opts.hologram ? this.loadHologram(file, opts.bounds, opts.estimate, opts.look, later) : opts.look ? this.loadLook(file, opts.look, opts.bounds, later) : this.loadModel(file, opts.bounds, later)).then(
        (asset) => {
          // Everyone who asked while it loaded holds it from the moment it lands, before any
          // continuation runs, so a trim in between can never take it.
          asset.refs = j.claims;
          asset.lastUsed = performance.now();
          this.models.set(key, asset);
          this.modelJobs.delete(key);
          return asset;
        },
        (err) => {
          this.modelJobs.delete(key);
          throw err;
        },
      );
      job = j;
      this.modelJobs.set(key, job);
    }
    job.claims++;
    return job.promise;
  }

  private async loadModel(file: string, bounds?: { min: Vec3; max: Vec3 }, roomsLater = false): Promise<ModelAsset> {
    let gltf;
    try {
      gltf = await this.slot(() => this.loader.loadAsync(this.url(file)));
    } catch (err) {
      throw this.fail(file, err);
    }
    this.diskToGpu = packedFile(gltf.parser) ? DISK_TO_GPU_PACKED : DISK_TO_GPU;
    // No window shows one, so its pictures' decoded copies go once the card has them.
    const hold = this.shared.hold();
    hold.wear(await sharedImages.land(gltf));
    const asset = MobileAssets.measure(file, gltf.scene, bounds, this.shared);
    asset.hold = hold;
    hold.owner = asset;
    asset.prepared = this.prepareRoot(asset.scene, `model:${file}`, roomsLater ? asset.roomJob : undefined);
    await asset.prepared;
    return asset;
  }

  /**
   * A fresh asset around a parsed scene: its meshes, materials and textures, and the GPU bytes they hold.
   * A geometry or texture that is one of the shared pieces is neither counted nor listed as the asset's
   * own: the share counts it, once, and it goes when the last to hold it lets go. Its shade is poured here
   * (`shade.ts`), its geometry the asset's own like any other's and its material everybody's.
   */
  private static measure(file: string, scene: THREE.Group, bounds: { min: Vec3; max: Vec3 } | undefined, shared: LookShare): ModelAsset {
    pourShade(scene);
    const meshes: THREE.Mesh[] = [];
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    let joints = 0;
    let bytes = 0;
    const geometries = new Set<THREE.BufferGeometry>();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      meshes.push(m);
      if (!shared.owns(m.geometry)) geometries.add(m.geometry);
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        if (mat === SHADE_MATERIAL) continue;
        materials.add(mat);
        texturesOf(mat, textures);
      }
      const s = o as THREE.SkinnedMesh;
      if (s.isSkinnedMesh && s.skeleton) joints = Math.max(joints, s.skeleton.bones.length);
    });
    for (const t of [...textures]) if (shared.owns(t)) textures.delete(t);
    for (const g of geometries) bytes += geometryBytes(g);
    for (const t of textures) bytes += textureBytes(t);
    return {
      kind: 'model',
      key: file,
      file,
      scene,
      joints,
      meshes,
      materials: [...materials],
      textures: [...textures],
      bounds: bounds ?? { min: [0, 0, 0], max: [0, 0, 0] },
      bytes,
      refs: 0,
      lastUsed: performance.now(),
      prepared: null,
      hologram: false,
      base: null,
      roomJob: roomJob(),
    };
  }

  /**
   * A person's look (look.ts): the parts body dressed and coloured from the entry, its textures
   * drawn, then prepared exactly as a model is before anything clones it. Two slots are shared
   * with the model loads, so a burst of dressed spawns cannot start a dozen builds at once.
   */
  private async loadLook(key: string, spec: LookSpec, bounds?: { min: Vec3; max: Vec3 }, roomsLater = false): Promise<ModelAsset> {
    // Taken before the build starts, so a look of the same body built meanwhile counts as already out.
    const folder = LOOK_SHARE.on ? (lookFolder(spec.entry, spec.cat) ?? '') : null;
    const hold = this.shared.hold(folder);
    let built;
    try {
      built = await this.slot(() => buildLook(this.baseUrl, spec.entry, spec.cat, hold));
    } catch (err) {
      hold.release();
      throw this.fail(key, err);
    }
    const asset = MobileAssets.measure(key, built.scene, bounds, this.shared);
    asset.look = true;
    asset.hold = hold;
    hold.owner = asset;
    // What the look weighs whole, shared pieces and all: what its species' estimates are measured
    // against, since a guess is of a whole look whoever else is out.
    const whole = asset.bytes + this.shared.holdBytes(hold);
    if (spec.entry.kind === 'dressed' && spec.entry.species && whole > 0) {
      const ratio = whole / dressedGuess(spec.entry);
      const scale = THREE.MathUtils.clamp(Math.max(ratio, this.lookScale.get(spec.entry.species) ?? 0), LOOK_SCALE_MIN, LOOK_SCALE_MAX);
      this.lookScale.set(spec.entry.species, scale);
    }
    // And what standing it adds, when another look of its body is out now: its own bytes and every shared
    // piece no look that is out holds, whoever else keeps it (a piece shared only with a look kept or
    // still being built is referenced the moment this one stands). What the next such look's estimate is
    // scaled by (`estimate`), as the largest seen. Measured only while another of its body is out, since
    // with none out the whole look is its own and says nothing about what a second one adds.
    if (folder !== null && whole > 0 && this.shared.folderOut(folder, hold)) {
      const own = (asset.bytes + this.shared.soleBytes(hold)) / whole;
      const was = this.uniqueShare.get(folder) ?? 0;
      this.uniqueShare.set(folder, THREE.MathUtils.clamp(Math.max(was, own), UNIQUE_MIN, UNIQUE_MAX));
    }
    asset.missing = built.missing;
    if (built.missing.length) console.warn(`mobiles: ${spec.entry.id} wears ${built.missing.length} piece${built.missing.length === 1 ? '' : 's'} this pack has not got: ${built.missing.join(', ')}`);
    // Labelled a look's (`LOOK_LABEL`), so a program built in play for it is counted as a dressed person's.
    asset.prepared = this.prepareRoot(asset.scene, key.startsWith(LOOK_LABEL) ? key : `${LOOK_LABEL}${key}`, roomsLater ? asset.roomJob : undefined);
    await asset.prepared;
    return asset;
  }

  private async loadHologram(file: string, bounds?: { min: Vec3; max: Vec3 }, estimate?: number, look?: LookSpec, roomsLater = false): Promise<ModelAsset> {
    // The plain asset first (a model, or a look), held for the hologram's life.
    const base = await this.acquireModel(file, { hologram: false, bounds, estimate, look, indoors: !roomsLater });
    // One skeleton for the meshes that shared one (commit 3a), so every body cloned from this shares one too.
    const scene = cloneShared(base.scene) as THREE.Group;
    dropShade(scene);
    const materials = makeHologram(scene);
    const meshes: THREE.Mesh[] = [];
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
    });
    const asset: ModelAsset = {
      kind: 'model',
      key: `${file}#holo`,
      file,
      scene,
      joints: base.joints,
      meshes,
      materials,
      textures: [],
      bounds: base.bounds,
      // Only its own material: the geometry and textures are the plain asset's, counted there.
      bytes: HOLOGRAM_BYTES,
      refs: 0,
      lastUsed: performance.now(),
      prepared: null,
      hologram: true,
      base,
      roomJob: roomJob(),
    };
    asset.prepared = this.prepareRoot(scene, `hologram:${file}`, roomsLater ? asset.roomJob : undefined);
    await asset.prepared;
    return asset;
  }

  /**
   * Make an object ready to be drawn without a stall, as every asset is before it is shown (a weapon a mobile will
   * hold). `label` names it on the program queue, so a program built in play says whose it was. `roomsLater` is the
   * room deferral's handle for an asset first wanted by a body stood outdoors (`roomDefer.ts`).
   */
  prepareRoot(root: THREE.Object3D, label?: string, roomsLater?: RoomJob): Promise<void> {
    const prepare = this.prepare;
    const also = this.alsoPrepare;
    const first = prepare ? prepare(root, label, roomsLater).catch((err) => console.warn('mobiles: preparing a model failed', err)) : Promise.resolve();
    return also ? first.then(() => also(root)).catch((err) => console.warn('mobiles: the effects could not prepare a model', err)) : first;
  }

  /**
   * What an entry's body is cached under: its model file (the colour variant's when it has one),
   * or its look's key for a person on a parts body or a dressed NPC. Null when it has neither.
   */
  static modelKey(entry: MobileEntry, cat: MobileCatalogue): string | null {
    const file = cat.modelFile(entry);
    if (file) return file;
    return isLook(entry, cat) ? lookKey(entry) : null;
  }

  /** A pack's JSON alone (roles, gaits, clip list), fetched once: what `mobileRoles` reads without loading the clips. */
  packJson(id: string, jsonPath: string): Promise<AnimPack> {
    let p = this.jsons.get(id);
    if (!p) {
      p = fetch(this.url(jsonPath)).then(async (res) => {
        if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) throw new Error(`${jsonPath}: ${res.status}`);
        return (await res.json()) as AnimPack;
      });
      p.catch(() => this.jsons.delete(id));
      this.jsons.set(id, p);
    }
    return p;
  }

  /** An animation pack, parsed once and shared by every mobile on it, with a reference taken for the caller. */
  acquirePack(id: string, file: string, json: string, estimate = UNKNOWN_BYTES): Promise<PackAsset> {
    const have = this.packs.get(id);
    if (have) {
      have.refs++;
      have.lastUsed = performance.now();
      return Promise.resolve(have);
    }
    const failed = this.failure(file);
    if (failed) return Promise.reject(new Error(failed));
    let job = this.packJobs.get(id);
    if (!job) {
      const j = { promise: null as unknown as Promise<PackAsset>, claims: 0, estimate };
      j.promise = this.loadPack(id, file, json).then(
        (asset) => {
          asset.refs = j.claims;
          asset.lastUsed = performance.now();
          this.packs.set(id, asset);
          this.packJobs.delete(id);
          return asset;
        },
        (err) => {
          this.packJobs.delete(id);
          throw err;
        },
      );
      job = j;
      this.packJobs.set(id, job);
    }
    job.claims++;
    return job.promise;
  }

  private async loadPack(id: string, file: string, jsonPath: string): Promise<PackAsset> {
    let json: AnimPack;
    let clips: THREE.AnimationClip[];
    try {
      const [j, gltf] = await Promise.all([this.packJson(id, jsonPath), this.slot(() => this.loader.loadAsync(this.url(file)))]);
      json = j;
      clips = gltf.animations;
      // A pack is its clips alone, so nothing its file may embed is kept.
      sharedImages.turnAway(gltf.parser);
    } catch (err) {
      throw this.fail(file, err);
    }
    const byName = new Map(clips.map((c) => [c.name, c]));
    const additive = new Set(json.clips.filter((c) => c.additive).map((c) => c.name));
    const asset: PackAsset = { kind: 'pack', key: id, id, json, clips: byName, additive, rigClips: new Map(), bytes: 0, refs: 0, lastUsed: performance.now() };
    for (const c of clips) asset.bytes += clipBytes(c);
    makeAdditiveOnce(asset);
    if (!this.reported.has(id)) {
      this.reported.add(id);
      const missing = missingRoles(rolesFor(json, null), byName);
      if (missing.length) console.warn(`mobiles: pack ${id} names clips its GLB has not got, for ${missing.join(', ')}; those roles count as missing`);
      // The carry rows as well, which `missingRoles` does not reach: a row names what the animation
      // table holds rather than what the bake wrote, so the two can differ.
      const gaps = missingCarries(json.carries, byName);
      if (gaps.length) console.warn(`mobiles: pack ${id} carries rows naming clips its GLB has not got, for ${gaps.join(', ')}; a body holding that weapon falls back on the pack's own`);
    }
    return asset;
  }

  /** Let go of one reference. At none the asset stays, unreferenced, until a trim needs the room. */
  release(a: ModelAsset | PackAsset): void {
    a.refs = Math.max(0, a.refs - 1);
    a.lastUsed = performance.now();
  }

  /** Every byte held, each shared piece once. */
  private total(): number {
    let n = 0;
    for (const a of this.models.values()) n += a.bytes;
    for (const a of this.packs.values()) n += a.bytes;
    return n + this.shared.bytes();
  }

  /** Dispose unreferenced assets, oldest first, while the bytes held are over the budget. */
  trim(budget = MOBILE_CACHE.budget): { disposed: number; bytes: number } {
    let total = this.total();
    let disposed = 0;
    let freed = 0;
    // A hologram goes before its plain asset: it holds a reference on it.
    const idle = [...this.models.values(), ...this.packs.values()].filter((a) => a.refs === 0).sort((a, b) => Number(b.kind === 'model' && (b as ModelAsset).hologram) - Number(a.kind === 'model' && (a as ModelAsset).hologram) || a.lastUsed - b.lastUsed);
    // (A plain asset a disposed hologram was the last to hold joins the end of the list, so it can
    // go in the same pass; `for...of` over an array sees what is pushed while it runs.)
    for (const a of idle) {
      if (total <= budget) break;
      if (a.refs > 0) continue;
      // A model or a look gives back its own bytes and the shared pieces no other holds.
      let gone = a.bytes;
      disposed++;
      if (a.kind === 'model') {
        const base = a.hologram ? a.base : null;
        gone += this.disposeModel(a);
        if (base && base.refs === 0 && this.models.get(base.key) === base && !idle.includes(base)) idle.push(base);
      } else this.packs.delete(a.key);
      total -= gone;
      freed += gone;
    }
    return { disposed, bytes: freed };
  }

  /** Dispose a model; answers the bytes of shared pieces that went with it (the last to hold them). */
  private disposeModel(a: ModelAsset): number {
    this.models.delete(a.key);
    // Its rooms work still queued (the room deferral) compiles nothing from here on: compiled after the dispose below,
    // three would build programs for materials nothing releases and the cascades' map would take them back.
    if (a.roomJob) a.roomJob.gone = true;
    this.forget?.(a.materials);
    for (const m of a.materials) m.dispose();
    if (a.hologram) {
      // Its geometry and textures are the plain asset's; only the reference goes back.
      if (a.base) this.release(a.base);
      a.base = null;
      return 0;
    }
    // Its own geometry only: a shared one is the share's, and goes when the last look lets go of it.
    const geometries = new Set<THREE.BufferGeometry>();
    for (const m of a.meshes) if (!this.shared.owns(m.geometry)) geometries.add(m.geometry);
    for (const g of geometries) g.dispose();
    // Its own textures: a colour render the look has alone. A picture its files brought is given back with its hold.
    for (const t of a.textures) t.dispose();
    return a.hold ? a.hold.release() : 0;
  }

  /**
   * Bytes held by assets something still points at: what a trim can never free, and what the spawn
   * cap must respect. A load in flight that someone has asked for counts at its estimate. A shared
   * piece counts once, while any model or look that is out holds it.
   */
  referencedBytes(): number {
    let n = 0;
    for (const a of this.models.values()) if (a.refs > 0) n += a.bytes;
    for (const a of this.packs.values()) if (a.refs > 0) n += a.bytes;
    for (const j of this.modelJobs.values()) if (j.claims > 0) n += j.estimate;
    for (const j of this.packJobs.values()) if (j.claims > 0) n += j.estimate;
    return n + this.shared.referencedBytes();
  }

  /**
   * What an entry's model and pack are expected to weigh before they have been loaded and measured:
   * the model's share of its appearance's bytes on disk, as GPU bytes, and the pack's bytes. A look
   * whose body another look already has out is expected to add only its own share of that
   * (`uniqueShare`), since the body, the clothes it has in common and every render of the same
   * colours are held already.
   */
  estimate(entry: MobileEntry, cat: MobileCatalogue): { model: number; pack: number } {
    const app = cat.appearanceOf(entry);
    const files = 1 + Object.values(app?.variants ?? {}).filter((v) => v.file && !v.same).length;
    // A dressed look has no appearance of its own: a species body and head, and its outfit's pieces,
    // scaled by what this species' looks have measured so far.
    const scale = this.lookScale.get(entry.species ?? '') ?? (this.diskToGpu === DISK_TO_GPU ? 1 : LOOK_SCALE_PACKED);
    const dressed = entry.kind === 'dressed' ? dressedGuess(entry) * scale : 0;
    let model = dressed || (app?.bytes ? (app.bytes / files) * this.diskToGpu : UNKNOWN_BYTES);
    if (LOOK_SHARE.on && isLook(entry, cat)) {
      const folder = lookFolder(entry, cat);
      if (folder !== null && this.shared.folderHeld(folder)) model *= this.uniqueShare.get(folder) ?? LOOK_SHARE.unique;
    }
    const info = cat.packOf(entry);
    return { model, pack: info ? (info.bytes ?? UNKNOWN_BYTES) : 0 };
  }

  /**
   * Whether an entry's body is held by something standing, or is being built for something: standing it
   * again adds nothing to `referencedBytes`. A model only cached, held by nobody, would count again.
   */
  holds(entry: MobileEntry, cat: MobileCatalogue): boolean {
    const key = MobileAssets.modelKey(entry, cat);
    if (!key) return false;
    const have = this.models.get(key);
    if (have) return have.refs > 0;
    return (this.modelJobs.get(key)?.claims ?? 0) > 0;
  }

  /**
   * What one more spawn of this entry would add to `referencedBytes`: 0 when everything it needs is
   * already held, or already loading for someone (that load counts at its estimate already).
   */
  wouldCost(entry: MobileEntry, cat: MobileCatalogue): number {
    let bytes = 0;
    const file = MobileAssets.modelKey(entry, cat);
    const guess = this.estimate(entry, cat);
    if (file) {
      const plain = this.models.get(file);
      if (!plain) {
        if (!this.modelJobs.has(file)) bytes += guess.model;
      } else if (plain.refs === 0) bytes += plain.bytes + (plain.hold ? this.shared.soleBytes(plain.hold) : 0);
    }
    const pack = cat.packOf(entry);
    if (pack) {
      const have = this.packs.get(pack.id);
      if (!have) {
        if (!this.packJobs.has(pack.id)) bytes += guess.pack;
      } else if (have.refs === 0) bytes += have.bytes;
    }
    return bytes;
  }

  stats(): {
    models: AssetStat[];
    packs: AssetStat[];
    bytes: number;
    referenced: number;
    budget: number;
    loading: number;
    failed: string[];
    shared: ReturnType<LookShare['stats']> & { on: boolean; uniqueShare: Record<string, number> };
  } {
    const now = performance.now();
    const stat = (a: ModelAsset | PackAsset): AssetStat => {
      const s: AssetStat = { key: a.key, refs: a.refs, bytes: Math.round(a.bytes), age: Number(((now - a.lastUsed) / 1000).toFixed(1)) };
      const hold = a.kind === 'model' ? a.hold : undefined;
      if (hold) {
        s.shared = Math.round(this.shared.holdBytes(hold));
        s.alone = Math.round(this.shared.onlyBytes(hold));
      }
      return s;
    };
    const failed: string[] = [];
    for (const [file, f] of this.failures) if (now - f.at <= MOBILE_CACHE.failFor) failed.push(file);
    const uniqueShare: Record<string, number> = {};
    for (const [folder, v] of this.uniqueShare) uniqueShare[folder] = Number(v.toFixed(2));
    return {
      models: [...this.models.values()].map(stat),
      packs: [...this.packs.values()].map(stat),
      bytes: Math.round(this.total()),
      referenced: Math.round(this.referencedBytes()),
      budget: MOBILE_CACHE.budget,
      loading: this.loading,
      failed,
      shared: { on: LOOK_SHARE.on, ...this.shared.stats(), uniqueShare },
    };
  }

  /** Everything, held or not (the page going away). */
  dispose(): void {
    for (const a of [...this.models.values()].sort((x, y) => Number(y.hologram) - Number(x.hologram))) this.disposeModel(a);
    this.models.clear();
    this.packs.clear();
    this.jsons.clear();
    this.shared.dispose();
  }
}
