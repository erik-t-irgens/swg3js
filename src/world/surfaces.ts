// Animated surfaces: the flip-book screens and the scrolling waterfalls the converter writes into a
// model's materials (`extras.swg`, tools/swg/glb.mjs). A flip-book swaps `map` (and `emissiveMap`)
// between textures of one kind and a scroll moves `texture.offset`; neither is in three's program
// key, so nothing compiles while they play. Everything that is in the key (additive blending, the
// alpha map, the alpha test, fog) is set by the GLTF plugin in `afterRoot`, before the model ever
// reaches the scene, so the loading screen and the compile queue build the program that is drawn.
//
// One record per shader per loaded GLB, shared by every material that draws it (the placed copies'
// shared material, an interior cell's clone, GLTFLoader's vertex-colour clone). The plugin only
// registers records; a material joins its record in `World.adoptMaterials`, when it is in the
// scene, and leaves on its 'dispose' (or `forget`). `sweep` drops the records no material joined.
import * as THREE from 'three';
import type { GLTF, GLTFLoader, GLTFLoaderPlugin, GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { frac, makeClock, stepClock, type FlipClock, type FlipMode } from './surfaceClock.ts';
import { skinnedPlugin } from '../core/skinnedLoad.ts';
import { markEnd, markStart, ST_MODELS } from '../core/loadTimes.ts';
import { packedPictures } from './packedPictures.ts';

/** The converter's `extras.swg` on a material (tools/swg/glb.mjs). */
export interface SwgSurface {
  anim?: { mode: FlipMode; seconds: [number, number]; map: number[]; emissive?: number[] };
  scroll?: { map?: [number, number]; alpha?: [number, number] | null };
  alphaMap?: number;
  alphaTest?: number;
  blend?: 'add';
  /** The detail map's glTF texture index: multiplied into the base colour at the second UV set. */
  detail?: number;
  /** The pictures laid over the base colour after the detail map. */
  layers?: SwgLayers;
}

/** A picture laid over a surface: its glTF texture index, and the number of the coordinate set in the file it is read at. */
export interface SwgLayer {
  map: number;
  set: number;
}

/**
 * What the game lays over a surface's own picture, in the order it goes on after the detail map. `over`: a second picture mixed
 * in as much as a mask's alpha says ('mask') or as much as it leaves ('antimask': moss on bark, two bricks in one wall). `decal`:
 * a picture on top of that by its own alpha (ivy on a wall). `dirt`: multiplied in last, and `gain` 2 where the client doubles
 * what comes out (its dodge).
 */
export interface SwgLayers {
  over?: SwgLayer & { by: 'mask' | 'antimask'; mask: number; maskSet: number };
  decal?: SwgLayer;
  dirt?: SwgLayer & { gain?: number };
}

/** What the loader plugin needs to resolve a material's indices. */
export interface SurfaceContext {
  getTexture(i: number): Promise<THREE.Texture>;
  /** Texture indices a material's standard slot names: those follow the pack, never a track. */
  referenced: Set<number>;
  /** One load's flip-books by their frames, glows, mode and seconds, so two materials of one shader share one track. */
  trackByKey: Map<string, string>;
  /** One load's layers by what the file says of them, so a material and its vertex-colour copy share one record. */
  layersByKey?: Map<string, string>;
}

/**
 * The loader's switch (the GPU port's pass 1, wave 8, cut 5). `directPictures`: a picture a model file carries is handed to
 * the browser's decoder straight from the file's own bytes (`DirectPicturesPlugin`), with the very options three's own
 * loader decodes it with, where three makes an object URL of each picture and fetches that back (1.1 s of `createObjectURL`
 * and 0.4 s of the fetch on a first arrival at Mos Eisley, on a main thread 99% busy while the buildings come in). The
 * pixels are the same to the bit on both renderers; false is three's own way, for comparing, read at each picture asked for.
 */
export const SURFACE_TUNE = { directPictures: true };

/** Frame textures uploaded per step while a flip-book first shows, so its first swap uploads nothing. */
const UPLOADS_PER_STEP = 4;
/** The longest step the clock takes: a stall or a hidden tab resumes, it does not race. */
const MAX_STEP = 0.5;
const FLIP_MODES: readonly FlipMode[] = ['time', 'random', 'pingpong', 'frame', 'randomFrame'];

/** One flip-book, shared by every material (and clone) of one shader in one loaded GLB. */
class Track {
  readonly id: string;
  readonly name: string;
  readonly key: string;
  readonly frames: THREE.Texture[];
  /** Empty, or one glow texture per frame. */
  readonly emissive: THREE.Texture[];
  /** The frame textures this track disposes: those no material slot names and the game's list of pictures does not keep. */
  owned: THREE.Texture[];
  readonly clock: FlipClock;
  readonly materials: THREE.Material[] = [];
  readonly pending: THREE.Texture[] = [];
  active = false;

  constructor(id: string, name: string, key: string, frames: THREE.Texture[], emissive: THREE.Texture[], owned: THREE.Texture[], clock: FlipClock) {
    this.id = id;
    this.name = name;
    this.key = key;
    this.frames = frames;
    this.emissive = emissive;
    this.owned = owned;
    this.clock = clock;
  }

  /**
   * Every texture a swap can bind except frame 0 (the material's own map), owned or not: a frame that is another
   * material's base colour may not have been drawn yet, and uploading it as the track starts keeps its first swap free of
   * an upload. `initTexture` on a texture already uploaded only binds it.
   */
  get warm(): THREE.Texture[] {
    const warm = new Set<THREE.Texture>([...this.frames, ...this.emissive]);
    warm.delete(this.frames[0]);
    return [...warm];
  }
}

/** One scrolling Texture object (the converter gave it its own sampler, so it has its own offset). */
class ScrollRec {
  readonly id: string;
  readonly name: string;
  readonly texture: THREE.Texture;
  readonly u: number;
  readonly v: number;
  readonly materials: THREE.Material[] = [];
  active = false;

  constructor(id: string, name: string, texture: THREE.Texture, u: number, v: number) {
    this.id = id;
    this.name = name;
    this.texture = texture;
    this.u = u;
    this.v = v;
  }
}

/**
 * One detail map, shared by every material that names it.
 *
 * It animates nothing -- the texture is bound once and never moves -- so this is a register rather
 * than a clock. It exists at all because the link has to survive `material.clone()`, which the
 * interior cells, the ship paint and GLTFLoader's own vertex-colour copies all do: `Material.copy`
 * runs `userData` through JSON and copies no field the material class does not declare, so a string
 * id in `userData` is the only thing a clone still has. That is exactly why the flip-books are
 * keyed the same way.
 */
class DetailRec {
  readonly id: string;
  readonly name: string;
  texture: THREE.Texture;
  /** Whether the texture is this record's to dispose: not where the game's list of pictures keeps it. */
  owned = true;
  readonly materials: THREE.Material[] = [];

  constructor(id: string, name: string, texture: THREE.Texture) {
    this.id = id;
    this.name = name;
    this.texture = texture;
  }
}

/** The pictures a surface's layers may read, in the order their coordinate sets are kept (`LayersRec.sets`). */
export const LAYER_SLOTS = ['over', 'mask', 'decal', 'dirt'] as const;
export type LayerSlot = (typeof LAYER_SLOTS)[number];

/**
 * The client multiplies a dirt layer in, and doubles it, on colours as they are shown; the light is worked out here on the
 * light itself, where a shown colour twice as bright is this power of two as bright. A dirt of middle grey then leaves the
 * wall as it is, as it does there.
 */
const SHOWN_TO_LIGHT = 2.2;

/**
 * What is laid over one shader's surface in one loaded GLB, shared by every material that draws it and found again the way a
 * detail map is, by an id in `userData`. It holds what differs between two surfaces drawn by one program: the pictures, the
 * coordinate set of each, and the three numbers beside them.
 */
export class LayersRec {
  readonly id: string;
  readonly name: string;
  readonly pictures: Record<LayerSlot, THREE.Texture | null>;
  /** Each picture's coordinate set, in the order of `LAYER_SLOTS`. */
  readonly sets: THREE.Vector4;
  /**
   * How much of `over` a mask's alpha `a` lets in is `a * y + x` (0 and 1 for a mask, 1 and -1 for one read the other way
   * round); `z` is what the dirt is multiplied by as it goes on.
   */
  readonly ways: THREE.Vector3;
  /** The textures this record disposes: those no material slot names and the game's list of pictures does not keep. */
  owned: THREE.Texture[];
  readonly materials: THREE.Material[] = [];

  constructor(id: string, name: string, pictures: Record<LayerSlot, THREE.Texture | null>, says: SwgLayers, owned: THREE.Texture[]) {
    this.id = id;
    this.name = name;
    this.pictures = pictures;
    this.sets = new THREE.Vector4(says.over?.set ?? 0, says.over?.maskSet ?? 0, says.decal?.set ?? 0, says.dirt?.set ?? 0);
    const turned = says.over?.by === 'antimask';
    this.ways = new THREE.Vector3(turned ? 1 : 0, turned ? -1 : 1, (says.dirt?.gain ?? 1) ** SHOWN_TO_LIGHT);
    this.owned = owned;
  }

  /** Whether a picture of these is read at a coordinate set. */
  reads(set: number): boolean {
    return LAYER_SLOTS.some((slot, i) => this.pictures[slot] !== null && this.sets.getComponent(i) === set);
  }
}

/** The coordinate sets a geometry may carry past its first. */
const EXTRA_SETS = ['uv1', 'uv2', 'uv3'] as const;

/**
 * A geometry's coordinate sets past the first put side by side in one buffer. A card takes eight buffers of vertices for one
 * draw and a wall with four sets, a normal, a colour and its instances' places fills all eight; so held they take six, and a
 * body's bones still fit. Answers whether they were put together: not where there are fewer than two, or where one is held
 * another way already. Every model loaded has it done, layered or not: three tells two geometries apart by what they carry and
 * not by how it is held, so two held differently would be drawn by one pipeline that reads one of them wrong.
 */
export function joinExtraSets(geometry: THREE.BufferGeometry): boolean {
  const names = EXTRA_SETS.filter((n) => geometry.hasAttribute(n));
  if (names.length < 2) return false;
  const from = names.map((n) => geometry.getAttribute(n));
  const count = from[0].count;
  if (from.some((a) => (a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute || a.itemSize !== 2 || a.count !== count || !(a.array instanceof Float32Array))) return false;
  const stride = names.length * 2;
  const all = new Float32Array(count * stride);
  from.forEach((a, k) => {
    for (let i = 0; i < count; i++) {
      all[i * stride + k * 2] = a.array[i * 2];
      all[i * stride + k * 2 + 1] = a.array[i * 2 + 1];
    }
  });
  const buffer = new THREE.InterleavedBuffer(all, stride);
  names.forEach((n, k) => geometry.setAttribute(n, new THREE.InterleavedBufferAttribute(buffer, 2, k * 2)));
  return true;
}

type Mapped = THREE.Material & { map?: THREE.Texture | null; emissiveMap?: THREE.Texture | null; alphaMap?: THREE.Texture | null; fog?: boolean };

/** A 1x1 black glow, standing in for a frame whose glow the converter left empty: the emissive slot never empties, so the program never changes. */
let blackGlow: THREE.DataTexture | null = null;
function noGlow(): THREE.DataTexture {
  if (!blackGlow) {
    blackGlow = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    blackGlow.colorSpace = THREE.SRGBColorSpace;
    blackGlow.name = 'swg:no-glow';
    blackGlow.needsUpdate = true;
  }
  return blackGlow;
}

function swapRemove<T>(list: T[], item: T): boolean {
  const i = list.indexOf(item);
  if (i < 0) return false;
  const last = list.length - 1;
  if (i !== last) list[i] = list[last];
  list.length = last;
  return true;
}

const round4 = (x: number): number => Math.round(x * 1e4) / 1e4;

export class AnimatedSurfaces {
  speed = 1;
  frozen = false;

  private readonly tracks = new Map<string, Track>();
  private readonly scrolls = new Map<string, ScrollRec>();
  private readonly details = new Map<string, DetailRec>();
  private readonly layered = new Map<string, LayersRec>();
  private readonly activeTracks: Track[] = [];
  private readonly activeScrolls: ScrollRec[] = [];
  private readonly ownedRefs = new Map<THREE.Texture, number>();
  private readonly scrollByTexture = new Map<THREE.Texture, string>();
  private readonly detailByTexture = new Map<THREE.Texture, string>();
  private readonly adopted = new WeakSet<THREE.Material>();
  private adoptedCount = 0;
  private nextId = 0;
  /** The module's own clock (seconds): monotonic, frozen or sped up at will. */
  private time = 0;
  private lastT = Number.NaN;
  /** One bound listener for every material, so adopting makes no closure. */
  private readonly onDispose = (e: { target: unknown }): void => this.forget(e.target as THREE.Material);

  /**
   * Register the loader plugin, the pictures' straight decode (`DirectPicturesPlugin`, `SURFACE_TUNE.directPictures`) and
   * the skinned meshes' own (`skinnedLoad.ts`: Float32 joints and the morph ladder, at load); returns the loader so a field
   * can be `surfaces.withPlugin(new GLTFLoader())`.
   */
  withPlugin(loader: GLTFLoader): GLTFLoader {
    loader.register((parser) => new SwgSurfacesPlugin(parser, this));
    loader.register(skinnedPlugin);
    // Last: three asks its own picture plugins (WebP, AVIF, Basis) first whatever the order, and ours only answer for a picture.
    loader.register((parser) => new DirectPicturesPlugin(parser));
    return loader;
  }

  /** Called by the plugin (and tests): make a flip-book's record. Adopts nothing. */
  registerTrack(key: string, name: string, frames: THREE.Texture[], emissive: (THREE.Texture | null)[], owned: THREE.Texture[], mode: FlipMode, seconds: [number, number]): string {
    const id = `track${++this.nextId}`;
    const glows = emissive.some((t) => t) ? emissive.map((t) => t ?? noGlow()) : [];
    const own = [...new Set(owned)];
    for (const tex of own) this.ownedRefs.set(tex, (this.ownedRefs.get(tex) ?? 0) + 1);
    this.tracks.set(id, new Track(id, name, key, frames, glows, own, makeClock(frames.length, mode, seconds)));
    return id;
  }

  /** Called by the plugin (and tests): a scrolling texture's record, or the one it already has. */
  registerScroll(name: string, texture: THREE.Texture, u: number, v: number): string {
    const known = this.scrollByTexture.get(texture);
    if (known && this.scrolls.has(known)) return known;
    const id = `scroll${++this.nextId}`;
    this.scrolls.set(id, new ScrollRec(id, name, texture, u, v));
    this.scrollByTexture.set(texture, id);
    return id;
  }

  /** Called by the plugin (and tests): a detail map's record, or the one that texture already has. */
  registerDetail(name: string, texture: THREE.Texture): string {
    const known = this.detailByTexture.get(texture);
    if (known && this.details.has(known)) return known;
    const id = `detail${++this.nextId}`;
    this.details.set(id, new DetailRec(id, name, texture));
    this.detailByTexture.set(texture, id);
    return id;
  }

  /** Called by the plugin (and tests): what is laid over one shader's surface. `owned` are the textures no material slot names. */
  registerLayers(name: string, pictures: Partial<Record<LayerSlot, THREE.Texture | null>>, says: SwgLayers, owned: THREE.Texture[] = []): string {
    const id = `layers${++this.nextId}`;
    const own = [...new Set(owned)];
    for (const tex of own) this.ownedRefs.set(tex, (this.ownedRefs.get(tex) ?? 0) + 1);
    this.layered.set(id, new LayersRec(id, name, { over: null, mask: null, decal: null, dirt: null, ...pictures }, says, own));
    return id;
  }

  /** What is laid over the surface a material's `userData.swgLayers` names, or null. */
  layersOf(m: THREE.Material | null | undefined): LayersRec | null {
    const id = m?.userData?.swgLayers as string | undefined;
    return (id ? this.layered.get(id) : null) ?? null;
  }

  /** Set by the game's one list of pictures (`sharedImages.ts`): whether a texture is on it, and so never disposed here. */
  listed: ((t: THREE.Texture) => boolean) | null = null;

  /** Whether a texture's offset is moved here (`update`): the one thing written to a texture once its file has loaded. */
  moves(t: THREE.Texture): boolean {
    return this.scrollByTexture.has(t);
  }

  /**
   * The textures a material reads beside its slots, a flip-book's frames and glows, a detail layer's picture and what is laid
   * over it, each put through `on` and what that answers read from then on: how the list of pictures puts them on the textures
   * it keeps, and counts who wears them.
   */
  beside(m: THREE.Material, on: (t: THREE.Texture) => THREE.Texture): void {
    /** Of the textures a record would dispose, those the list does not keep. */
    const stillOwned = (owned: THREE.Texture[]): THREE.Texture[] =>
      owned.filter((t) => {
        if (!this.listed?.(on(t))) return true;
        this.ownedRefs.delete(t);
        return false;
      });
    const track = this.tracks.get(m.userData.swgTrack as string);
    if (track) {
      for (const list of [track.frames, track.emissive]) for (let i = 0; i < list.length; i++) list[i] = on(list[i]);
      track.owned = stillOwned(track.owned);
    }
    const layers = this.layersOf(m);
    if (layers) {
      for (const slot of LAYER_SLOTS) {
        const t = layers.pictures[slot];
        if (t) layers.pictures[slot] = on(t);
      }
      layers.owned = stillOwned(layers.owned);
    }
    const detail = this.details.get(m.userData.swgDetail as string);
    if (detail) {
      if (this.detailByTexture.get(detail.texture) === detail.id) this.detailByTexture.delete(detail.texture);
      detail.texture = on(detail.texture);
      detail.owned = !this.listed?.(detail.texture);
    }
  }

  /** The texture a material's `userData.swgDetail` names, or null. What the shader injection reads. */
  detailTexture(id: string | undefined): THREE.Texture | null {
    return (id ? this.details.get(id)?.texture : null) ?? null;
  }

  /** A material in the scene (original or clone) joins its track and scrolls. Idempotent. Adds one 'dispose' listener. */
  adopt(m: THREE.Material): void {
    if (this.adopted.has(m)) return;
    const trackId = m.userData.swgTrack as string | undefined;
    const scrollIds = m.userData.swgScroll as string[] | undefined;
    const detailId = m.userData.swgDetail as string | undefined;
    const layers = this.layersOf(m);
    if (!trackId && !detailId && !layers && !(Array.isArray(scrollIds) && scrollIds.length)) return;
    const detail = detailId ? this.details.get(detailId) : undefined;
    if (detail) detail.materials.push(m);
    if (layers) layers.materials.push(m);
    this.adopted.add(m);
    this.adoptedCount++;
    m.addEventListener('dispose', this.onDispose);
    const track = trackId ? this.tracks.get(trackId) : undefined;
    if (track) {
      track.materials.push(m);
      if (!track.active) {
        track.active = true;
        this.activeTracks.push(track);
        track.pending.push(...track.warm);
      }
      this.show(track, m);
    }
    if (Array.isArray(scrollIds)) {
      for (const id of scrollIds) {
        const rec = this.scrolls.get(id);
        if (!rec) continue;
        rec.materials.push(m);
        if (!rec.active) {
          rec.active = true;
          this.activeScrolls.push(rec);
        }
      }
    }
  }

  /** Leave everything. Idempotent: a second call (or a second 'dispose') does nothing. */
  forget(m: THREE.Material): void {
    if (!this.adopted.has(m)) return;
    this.adopted.delete(m);
    this.adoptedCount--;
    m.removeEventListener('dispose', this.onDispose);
    const trackId = m.userData.swgTrack as string | undefined;
    const track = trackId ? this.tracks.get(trackId) : undefined;
    if (track && swapRemove(track.materials, m)) {
      // Back to the frame its own slot names, so a material that outlives this never binds a texture the track disposes.
      const mm = m as Mapped;
      mm.map = track.frames[0];
      // A slot that is null (its own glow failed to load) stays null: filling it would change the program.
      if (track.emissive.length && mm.emissiveMap) mm.emissiveMap = track.emissive[0];
      if (!track.materials.length) this.retireTrack(track);
    }
    const scrollIds = m.userData.swgScroll as string[] | undefined;
    if (Array.isArray(scrollIds)) {
      for (const id of scrollIds) {
        const rec = this.scrolls.get(id);
        if (rec && swapRemove(rec.materials, m) && !rec.materials.length) this.retireScroll(rec);
      }
    }
    const detailId = m.userData.swgDetail as string | undefined;
    const detail = detailId ? this.details.get(detailId) : undefined;
    if (detail && swapRemove(detail.materials, m) && !detail.materials.length) this.retireDetail(detail);
    const layers = this.layersOf(m);
    if (layers && swapRemove(layers.materials, m) && !layers.materials.length) this.retireLayers(layers);
  }

  /** forget() every material under a root: for owners that drop models without disposing materials. */
  forgetUnder(root: THREE.Object3D): void {
    root.traverse((o) => {
      const material = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!material) return;
      if (Array.isArray(material)) for (const m of material) this.forget(m);
      else this.forget(material);
    });
  }

  /** Drop every track, scroll, detail and set of layers no material has joined (World.unload calls it after the pack is disposed). */
  sweep(): void {
    for (const rec of [...this.layered.values()]) if (!rec.materials.length) this.retireLayers(rec);
    for (const track of [...this.tracks.values()]) if (!track.materials.length) this.retireTrack(track);
    for (const rec of [...this.scrolls.values()]) if (!rec.materials.length) this.retireScroll(rec);
    for (const rec of [...this.details.values()]) if (!rec.materials.length) this.retireDetail(rec);
  }

  /** Once per step: uploads a few frames, advances every active track, moves every active scroll. No allocation. */
  update(t: number, renderer: THREE.WebGLRenderer | null): void {
    const dt = Number.isNaN(this.lastT) || t < this.lastT ? 0 : t - this.lastT;
    this.lastT = t;
    if (!this.frozen) this.time += Math.min(dt, MAX_STEP) * this.speed;
    const time = this.time;
    let budget = UPLOADS_PER_STEP;
    const tracks = this.activeTracks;
    for (let i = 0; i < tracks.length; i++) {
      const track = tracks[i];
      const pending = track.pending;
      if (pending.length) {
        while (budget > 0 && pending.length) {
          const tex = pending.pop() as THREE.Texture;
          if (renderer) renderer.initTexture(tex);
          budget--;
        }
        if (pending.length) continue;
      }
      if (!stepClock(track.clock, time, Math.random)) continue;
      const f = track.clock.frame;
      const map = track.frames[f];
      const glow = track.emissive.length ? track.emissive[f] : null;
      const mats = track.materials;
      for (let k = 0; k < mats.length; k++) {
        const m = mats[k] as Mapped;
        m.map = map;
        if (glow && m.emissiveMap) m.emissiveMap = glow;
      }
    }
    const scrolls = this.activeScrolls;
    for (let i = 0; i < scrolls.length; i++) {
      const s = scrolls[i];
      s.texture.offset.set(frac(s.u * time), frac(s.v * time));
    }
  }

  /** For __debug.animTex: the counts, and the tracks and scrolls whose name (or a material's) holds `filter`. */
  describe(filter?: string): {
    time: number;
    speed: number;
    frozen: boolean;
    tracks: number;
    active: number;
    materials: number;
    scrolls: number;
    activeScrolls: number;
    uploadsPending: number;
    list: { name: string; frames: number; frame: number; mode: FlipMode; seconds: [number, number]; materials: number; pending: number; glows: boolean }[];
    scrolling: { name: string; rate: [number, number]; offset: [number, number]; materials: number }[];
  } {
    const want = (filter ?? '').toLowerCase();
    const named = (name: string, mats: THREE.Material[]) => !want || name.toLowerCase().includes(want) || mats.some((m) => (m.name ?? '').toLowerCase().includes(want));
    let uploadsPending = 0;
    for (const t of this.activeTracks) uploadsPending += t.pending.length;
    const list = [...this.tracks.values()]
      .filter((t) => named(t.name, t.materials))
      .map((t) => ({ name: t.name, frames: t.frames.length, frame: t.clock.frame, mode: t.clock.mode, seconds: [round4(t.clock.min), round4(t.clock.max)] as [number, number], materials: t.materials.length, pending: t.pending.length, glows: t.emissive.length > 0 }));
    const scrolling = [...this.scrolls.values()]
      .filter((s) => named(s.name, s.materials))
      .map((s) => ({ name: s.name, rate: [s.u, s.v] as [number, number], offset: [round4(s.texture.offset.x), round4(s.texture.offset.y)] as [number, number], materials: s.materials.length }));
    return {
      time: round4(this.time),
      speed: this.speed,
      frozen: this.frozen,
      tracks: this.tracks.size,
      active: this.activeTracks.length,
      materials: this.adoptedCount,
      scrolls: this.scrolls.size,
      activeScrolls: this.activeScrolls.length,
      uploadsPending,
      list,
      scrolling,
    };
  }

  /** Put a track's current frame on a material that has just joined it. */
  private show(track: Track, m: THREE.Material): void {
    const mm = m as Mapped;
    const f = track.clock.frame;
    mm.map = track.frames[f];
    if (track.emissive.length && mm.emissiveMap) mm.emissiveMap = track.emissive[f];
  }

  private retireTrack(track: Track): void {
    if (track.active) swapRemove(this.activeTracks, track);
    track.active = false;
    track.pending.length = 0;
    this.tracks.delete(track.id);
    this.letGo(track.owned);
  }

  /** The last material with these layers has gone: forget them, and free what is theirs to free. */
  private retireLayers(rec: LayersRec): void {
    this.layered.delete(rec.id);
    this.letGo(rec.owned);
  }

  /** One holder of these textures gone: each is freed with the last of them. */
  private letGo(owned: readonly THREE.Texture[]): void {
    for (const tex of owned) {
      const n = (this.ownedRefs.get(tex) ?? 1) - 1;
      if (n > 0) this.ownedRefs.set(tex, n);
      else {
        this.ownedRefs.delete(tex);
        tex.dispose();
      }
    }
  }

  private retireScroll(rec: ScrollRec): void {
    if (rec.active) swapRemove(this.activeScrolls, rec);
    rec.active = false;
    this.scrolls.delete(rec.id);
    if (this.scrollByTexture.get(rec.texture) === rec.id) this.scrollByTexture.delete(rec.texture);
  }

  /**
   * The last material naming a detail map has gone: forget it, and free the texture where it is this record's to free. No
   * standard slot names a detail map, so nothing else would; one on the game's list of pictures goes with its last wearer
   * there, since another file's layer or wall may show the same texture.
   */
  private retireDetail(rec: DetailRec): void {
    this.details.delete(rec.id);
    if (this.detailByTexture.get(rec.texture) === rec.id) this.detailByTexture.delete(rec.texture);
    if (rec.owned) rec.texture.dispose();
  }
}

export const surfaces = new AnimatedSurfaces();

const isIndex = (i: unknown): i is number => typeof i === 'number' && Number.isInteger(i) && i >= 0;
const isPair = (p: unknown): p is [number, number] => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);

/** Program-key flags and track/scroll registration for one material; the plugin's per-material work, factored for tests. */
export async function applySurface(target: AnimatedSurfaces, m: THREE.Material, s: SwgSurface, ctx: SurfaceContext): Promise<void> {
  const mm = m as Mapped;
  if (s.blend === 'add') {
    m.blending = THREE.AdditiveBlending;
    m.transparent = true;
    m.depthWrite = false;
    if (mm.fog !== undefined) mm.fog = false;
  }
  if (typeof s.alphaTest === 'number' && s.alphaTest > 0) m.alphaTest = s.alphaTest;
  if (isIndex(s.alphaMap) && mm.alphaMap !== undefined) {
    // Data, with no colour space: the converter wrote the alpha as grey and three's alphaMap reads green.
    const tex = await ctx.getTexture(s.alphaMap);
    if (tex) mm.alphaMap = tex;
  }
  // The detail map. Registered here rather than bound to a slot, because there is no slot for it:
  // it is multiplied into the base colour at the second coordinate set by an injection of our own
  // (`detailMap.ts`), which reads it back through the id.
  if (isIndex(s.detail)) {
    const tex = await ctx.getTexture(s.detail);
    if (tex) {
      tex.colorSpace = THREE.SRGBColorSpace;
      m.userData.swgDetail = target.registerDetail(m.name, tex);
    }
  }
  if (s.layers) await applyLayers(target, m, s.layers, ctx);
  const scroll = s.scroll;
  if (scroll) {
    const ids: string[] = [];
    if (isPair(scroll.map) && mm.map) ids.push(target.registerScroll(m.name, mm.map, scroll.map[0], scroll.map[1]));
    if (isPair(scroll.alpha) && mm.alphaMap) ids.push(target.registerScroll(`${m.name} (alpha)`, mm.alphaMap, scroll.alpha[0], scroll.alpha[1]));
    if (ids.length) m.userData.swgScroll = ids;
  }
  const anim = s.anim;
  if (anim && Array.isArray(anim.map) && anim.map.length > 1 && anim.map.every(isIndex) && mm.map) {
    // A glow swaps only into a slot that holds a glow already: a null slot (its texture failed to load) was compiled without one.
    const glowIdx = mm.emissiveMap && Array.isArray(anim.emissive) && anim.emissive.length === anim.map.length ? anim.emissive : null;
    const mode = FLIP_MODES.includes(anim.mode) ? anim.mode : 'time';
    const seconds: [number, number] = isPair(anim.seconds) ? [anim.seconds[0], anim.seconds[1]] : [0.1, 0.1];
    // The timing is in the key: two shaders on the same frames (a loop and a ping-pong) each keep their own clock.
    const key = `${anim.map.join(',')}|${(glowIdx ?? []).join(',')}|${mode}|${seconds[0]},${seconds[1]}`;
    let id = ctx.trackByKey.get(key);
    if (!id) {
      const frames = await Promise.all(anim.map.map((i) => ctx.getTexture(i)));
      const glows = glowIdx ? await Promise.all(glowIdx.map((i) => (isIndex(i) ? ctx.getTexture(i) : Promise.resolve(null)))) : [];
      // A frame that failed to load would empty the slot mid-play (and change the program): no animation, the material keeps its own texture.
      if (frames.every((f) => f)) {
        const owned: THREE.Texture[] = [];
        anim.map.forEach((i, k) => {
          frames[k].colorSpace = THREE.SRGBColorSpace;
          if (!ctx.referenced.has(i)) owned.push(frames[k]);
        });
        if (glowIdx) {
          glowIdx.forEach((i, k) => {
            const g = glows[k];
            if (!g) return;
            g.colorSpace = THREE.SRGBColorSpace;
            if (!ctx.referenced.has(i)) owned.push(g);
          });
        }
        id = target.registerTrack(key, m.name, frames, glows, owned, mode, seconds);
        ctx.trackByKey.set(key, id);
      }
    }
    // A string, not a texture: material.clone() copies userData through JSON.
    if (id) m.userData.swgTrack = id;
  }
}

/**
 * What is laid over a surface, registered as its detail map is, since three has no slot for any of it: colours, and a mask that
 * is numbers and keeps no colour space. A picture that would not load leaves the surface with its own picture alone, as half
 * the layers would show a mix of nothing.
 */
async function applyLayers(target: AnimatedSurfaces, m: THREE.Material, says: SwgLayers, ctx: SurfaceContext): Promise<void> {
  const key = JSON.stringify(says);
  let id = ctx.layersByKey?.get(key);
  if (!id) {
    const index: Record<LayerSlot, number | undefined> = { over: says.over?.map, mask: says.over?.mask, decal: says.decal?.map, dirt: says.dirt?.map };
    if (says.over && !isIndex(index.mask)) return;
    const pictures: Partial<Record<LayerSlot, THREE.Texture | null>> = {};
    const owned: THREE.Texture[] = [];
    for (const slot of LAYER_SLOTS) {
      const i = index[slot];
      if (!isIndex(i)) continue;
      const tex = await ctx.getTexture(i);
      if (!tex) return;
      if (slot !== 'mask') tex.colorSpace = THREE.SRGBColorSpace;
      pictures[slot] = tex;
      if (!ctx.referenced.has(i)) owned.push(tex);
    }
    if (!pictures.over && !pictures.decal && !pictures.dirt) return;
    id = target.registerLayers(m.name, pictures, says, owned);
    ctx.layersByKey?.set(key, id);
  }
  m.userData.swgLayers = id;
}

/** What a water shader is named by. Beside the function and not in it: a pattern written in a function is made at every call, and the lamps' shadows ask of every piece of a room every frame. */
const BLENDED_WATER = /(^|[/_])wter_|water/i;

/**
 * A blended surface of water on an ordinary model: a statue fountain's basin (`wter_aqua`, drawn by
 * `water.eft`), the Nightsister dungeon's pool. The converter gives `noShadow` to additive and
 * translucent results but not to these, so each basin cast its own water as a solid shadow onto the
 * stone under it. Keyed on the shader's name and on blending together: a transparent wall must keep its
 * shadow, and so must an opaque prop that merely has "water" in its name (a canister of it).
 */
export function isBlendedWater(m: THREE.Material): boolean {
  return m.transparent && BLENDED_WATER.test(m.name);
}

/**
 * The water standing in a fountain's or a pool's basin, which is drawn by the game's own water system --
 * reflecting through the water pass, rippling, ringed by rain, never swelling -- rather than as the
 * blended surface the model carries (the owner's call). Named exactly, shader by shader, because each
 * was measured: every one of these is a level surface over the whole of its area. The waterfalls and
 * the foam are not here (upright, and meant to scroll), nor the geyser bowls (half of them is rock),
 * nor the water inside a tank or a canister, nor the Nightsister pool and the mine's dirty water.
 */
export const BASIN_WATER_SHADERS: ReadonlySet<string> = new Set([
  'shader/corl_fountain_water_aaes23.sht',
  'shader/thed_water_aaes23.sht',
  'shader/wter_aqua.sht',
  'shader/ply_imp_garden_base_water_aa7.sht',
  'shader/ply_imp_garden_base_water_aaes20.sht',
  'shader/ply_water_ca7.sht',
  'shader/tatt_tusken_water_ca7.sht',
]);

/** Whether a converted material is a basin's water (see `BASIN_WATER_SHADERS`). */
export function isBasinWater(m: THREE.Material): boolean {
  return BASIN_WATER_SHADERS.has(m.name);
}

/**
 * Whether a mesh with these materials should cast: false when any carries `userData.noShadow`, is blended water, or is
 * a pane nobody sees (`userData.invisible`, the `e_invisible_collidable` shader: a collider only). Three's shadow pass
 * reads no opacity, so an invisible pane cast its whole shape: 94 primitives over 48 placed models did (109 with their
 * lower levels), the bombed house in Mos Eisley's among them.
 */
export function castsShadow(material: THREE.Material | THREE.Material[]): boolean {
  if (Array.isArray(material)) {
    for (const m of material) if (m.userData.noShadow || m.userData.invisible || isBlendedWater(m)) return false;
    return true;
  }
  return !material.userData.noShadow && !material.userData.invisible && !isBlendedWater(material);
}

// ---- Decals ----

/**
 * A decal's shader, by its name: every `shader/decal_*` (the scorches, the graffiti, the meatlump marks, the Death Watch
 * smears) and the three `shader/moon_decal_*`. Measured over every GLB the packs hold: 34 shaders, 57 materials over
 * eight packs (Hoth's heroic, the props, Tatooine, Dathomir, Lok, Naboo, Talus and Rori), and every one of them is
 * `effect/a_alpha.eft` in the archives -- blended (SrcAlpha, InvSrcAlpha), alpha tested at a reference of nought, no
 * depth write -- where the converter wrote each a cut-out at a half. Nothing else in the packs is named so: the
 * `*_decal_*` metal and kiosk shaders (`ksk_metl_decal_asb14`, `sd_metal_decal2_cd8`) are opaque surfaces with a sign
 * painted on, and the Arbor's ivy (`ivy_decal_arbor`) is a true cut-out.
 */
const DECAL_SHADER = /^shader\/(?:moon_)?decal_/i;

/** Whether a converted material is a decal (`DECAL_SHADER`). */
export function isDecalShader(name: string): boolean {
  return DECAL_SHADER.test(name);
}

/**
 * How a decal is drawn over what it lies on. The polygon offset is ours: the client drew its decals a few centimetres
 * clear of the surface and with no depth write, and the offset is what keeps a decal laid flush from fighting the floor
 * under it. The same numbers the marks use (`marks.ts`); the floor of the alpha test is the client's reference of nought
 * taken as "anything above nought", one level of an eight-bit alpha.
 */
export const DECAL_TUNE = { factor: -2, units: -2, alphaFloor: 1 / 255 };

/**
 * A decal drawn the client's way: blended at its own alpha, writing no depth, cut only where it is wholly clear, held over
 * what it lies on by a polygon offset, and casting no shadow (`noShadow`, which `castsShadow` reads). Every field it sets
 * that is in three's program key (`transparent`, the alpha test) is set here, in the loader's `afterRoot`, before the
 * model is ever compiled, as the emissive and scrolling surfaces are. Three turns the offset's factor and its units
 * round under reversed depth (three 0.185 turned the factor alone, and the units were turned here as the marks' were).
 */
export function applyDecal(m: THREE.Material): void {
  m.transparent = true;
  m.depthWrite = false;
  m.alphaTest = DECAL_TUNE.alphaFloor;
  m.polygonOffset = true;
  m.polygonOffsetFactor = DECAL_TUNE.factor;
  m.polygonOffsetUnits = DECAL_TUNE.units;
  m.userData.decal = true;
  m.userData.noShadow = true;
  m.needsUpdate = true;
}

/** Whether a material was made a decal (`applyDecal`): what the collider sweep leaves out. */
export function isDecal(m: THREE.Material | THREE.Material[]): boolean {
  if (Array.isArray(m)) return m.some((x) => x.userData.decal === true);
  return m.userData.decal === true;
}

/** Every decal material of a loaded model made one, each once (GLTFLoader's vertex-colour copies included). */
function markDecals(result: GLTF): void {
  const roots = result.scenes?.length ? result.scenes : [result.scene];
  for (const root of roots) {
    root.traverse((o) => {
      const material = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!material) return;
      for (const m of Array.isArray(material) ? material : [material]) if (!m.userData.decal && isDecalShader(m.name)) applyDecal(m);
    });
  }
}

/** Every geometry of a loaded model with its extra coordinate sets in one buffer (`joinExtraSets`). */
function joinAllExtraSets(result: GLTF): void {
  for (const root of result.scenes?.length ? result.scenes : [result.scene]) {
    root.traverse((o) => {
      const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      if (g) joinExtraSets(g);
    });
  }
}

/** Whether a placed mesh with this material is a translucent converted surface that must draw after the water. */
export function drawsAfterWater(material: THREE.Material | THREE.Material[]): boolean {
  const one = (m: THREE.Material) => m.transparent && !!(m.userData.swg || m.userData.noShadow);
  return Array.isArray(material) ? material.some(one) : one(material);
}

// ---- What a surface keeps of a foot ----

/**
 * INVENTED: which of the surfaces a foot can land on takes a footprint, and how deeply -- 0 is
 * ground that keeps nothing of a step and 1 is ground that keeps all of it.
 *
 * The words are the ones the feet already resolve (`resolveSurface` in `src/audio/footsteps.ts`):
 * the nine the terrain paints (sand, rock, grass, mud, snow, surf, stone, harddirt, softdirt), the
 * four the interior table gives a room (metal, stone, wood, carpet), and the two the water answers
 * with (water, surf). Which of them is soft enough to keep a mark is ours -- the archives hold no
 * such list, and nothing in the client ever left a print -- so it is one table, here, beside the
 * rest of what a surface is, rather than a rule spread over the code that lays the marks.
 *
 * Everything absent keeps nothing, which is deliberate for the ones worth naming: rock, stone,
 * harddirt and grass out of doors, metal, wood and carpet in a room, and water and surf, where a
 * print would wash out as it was made.
 */
export const PRINT_SURFACES: Record<string, number> = {
  sand: 1,
  snow: 1,
  mud: 0.85,
  softdirt: 0.6,
};

/**
 * How deeply a surface takes a print, 0 for ground that keeps none of it and for no surface at all
 * (which is what a body swimming answers with). Pure, so the node test reads the table itself.
 */
export function printDepth(surface: string | null | undefined): number {
  if (!surface) return 0;
  const depth = PRINT_SURFACES[surface];
  return typeof depth === 'number' && depth > 0 ? depth : 0;
}

/** The texture indices any material's standard slot names. */
function referencedTextures(json: { materials?: unknown[] }): Set<number> {
  const out = new Set<number>();
  const add = (ref: unknown) => {
    const i = (ref as { index?: unknown } | undefined)?.index;
    if (isIndex(i)) out.add(i);
  };
  for (const def of (json.materials ?? []) as Record<string, unknown>[]) {
    if (!def) continue;
    const pbr = def.pbrMetallicRoughness as Record<string, unknown> | undefined;
    add(pbr?.baseColorTexture);
    add(pbr?.metallicRoughnessTexture);
    add(def.emissiveTexture);
    add(def.normalTexture);
    add(def.occlusionTexture);
  }
  return out;
}

/** What `DirectPicturesPlugin` reads of a file's own index of its pictures. */
interface PictureJson {
  images?: ({ bufferView?: unknown; uri?: unknown; mimeType?: string } | undefined)[];
}

/** The parser's loader of pictures, as three makes it in a browser that has `createImageBitmap` (`ImageBitmapLoader`). */
type PictureLoader = { isImageBitmapLoader?: boolean; options?: ImageBitmapOptions };

/**
 * The pictures of a model file decoded straight from its bytes (the GPU port's pass 1, wave 8, cut 5; `SURFACE_TUNE`). Three
 * hands a picture held in the file's own buffer to its `ImageBitmapLoader` through an object URL: a `Blob` of the bytes,
 * `URL.createObjectURL`, a `fetch` of that address back into a blob, `createImageBitmap` of it, the address revoked. Here the
 * bytes go to `createImageBitmap` in a `Blob` of the picture's own type at once, with the options three's loader hands it
 * (its own `options`, `premultiplyAlpha: 'none'` as three sets it, and `colorSpaceConversion: 'none'` laid over them), and
 * the bitmap becomes a texture exactly as the parser makes one of a bitmap (`new Texture(bitmap)`, `needsUpdate`). The rest
 * is three's own: the plugin answers no texture itself but stands in front of this parser's own `loadImageSource`, handing it,
 * where it would hand the parser's bitmap loader, a decoder that goes through the branch three keeps for a loader that parses
 * a picture's bytes itself (its KTX2 branch, `isKTX2Loader` with the bytes of the buffer view). So whoever picks the texture
 * -- three's own `loadTexture`, or a plugin registered after this one that calls `loadTextureImage` with the parser's loader,
 * the game's one picture per distinct image (`sharedImages.ts`) among them -- gets the straight decode, and the
 * picture's cache, its clones, its extras and type, which way up it is (`flipY` false), its name, its sampler's filters and
 * wrapping and the parser's associations all stay three's. `directPictures.test.ts` holds those lines of three's by hash and
 * drives three's own loader both ways, with and without the shared pictures. A picture held by address (`uri`), a loader
 * that is not the parser's bitmap loader (no `createImageBitmap`: a node test, an old Safari; an extension's own loader) or
 * the switch off leave the picture to three's own way.
 *
 * A picture packed for the graphics card (`packedPictures.ts`) is none of the browser's to decode: it goes to its own loader
 * through the same branch of three's, whatever the switch says.
 */
class DirectPicturesPlugin implements GLTFLoaderPlugin {
  readonly name = 'SWG_direct_pictures';

  constructor(parser: GLTFParser) {
    const own = parser.loadImageSource;
    if (typeof own !== 'function') return;
    // This parser's own, never three's prototype: every other loader's parser is left as three made it.
    parser.loadImageSource = function (this: GLTFParser, sourceIndex: number, loader: THREE.Loader): Promise<THREE.Texture> {
      const packed = loader === (parser.textureLoader as unknown) ? packedPictures.loaderFor(parser, sourceIndex) : null;
      return own.call(this, sourceIndex, packed ?? directDecoder(parser, sourceIndex, loader) ?? loader);
    };
  }
}

/** The straight decoder for one picture of a parser's file, or null where the picture is three's to load its own way. */
function directDecoder(parser: GLTFParser, sourceIndex: number, loader: THREE.Loader): THREE.Loader | null {
  if (!SURFACE_TUNE.directPictures) return null;
  const own = loader as unknown as PictureLoader;
  if (loader !== (parser.textureLoader as unknown) || own.isImageBitmapLoader !== true || typeof createImageBitmap !== 'function') return null;
  const image = (parser.json as PictureJson).images?.[sourceIndex];
  if (!image || !isIndex(image.bufferView) || image.uri !== undefined) return null;
  const mimeType = typeof image.mimeType === 'string' ? image.mimeType : '';
  const decoder = {
    isKTX2Loader: true,
    parse(bytes: ArrayBuffer, onLoad: (texture: THREE.Texture) => void, onError: (err: unknown) => void): void {
      createImageBitmap(new Blob([bytes], { type: mimeType }), Object.assign({}, own.options, { colorSpaceConversion: 'none' as const })).then((bitmap) => {
        const texture = new THREE.Texture(bitmap as unknown as HTMLImageElement);
        texture.needsUpdate = true;
        onLoad(texture);
      }, onError);
    },
  };
  return decoder as unknown as THREE.Loader;
}

/**
 * The GLTF plugin: in `afterRoot`, which GLTFLoader awaits before the load resolves, it sets the
 * program-key flags and registers the tracks and scrolls of every material that carries
 * `extras.swg`. It walks the scenes rather than asking for materials by index, because GLTFLoader
 * gives a primitive with vertex colours a clone of its material (the clone keeps the userData).
 */
class SwgSurfacesPlugin implements GLTFLoaderPlugin {
  readonly name = 'SWG_surfaces';
  private readonly parser: GLTFParser;
  private readonly target: AnimatedSurfaces;

  /** When this file's taking apart began (`__debug.load()`'s models, `loadTimes.ts`): 0 with no journey open. */
  private unpackFrom = 0;

  constructor(parser: GLTFParser, target: AnimatedSurfaces) {
    this.parser = parser;
    this.target = target;
  }

  /** The loader's first hook, before any of the file's parts is read: where its unpacking span begins. Asks nothing. */
  beforeRoot(): null {
    this.unpackFrom = markStart();
    return null;
  }

  afterRoot(result: GLTF): Promise<void> | null {
    // A decal wherever one is worn (a placed scorch, a prop's graffiti), whether or not its model carries anything animated.
    markDecals(result);
    joinAllExtraSets(result);
    const json = this.parser.json as { materials?: { extras?: { swg?: unknown } }[] };
    if (!json.materials?.some((d) => d?.extras?.swg)) {
      markEnd(ST_MODELS, this.unpackFrom);
      return null;
    }
    return this.apply(result, json).then(() => markEnd(ST_MODELS, this.unpackFrom));
  }

  private async apply(result: GLTF, json: { materials?: unknown[] }): Promise<void> {
    const parser = this.parser;
    const ctx: SurfaceContext = {
      getTexture: (i) => parser.getDependency('texture', i) as Promise<THREE.Texture>,
      referenced: referencedTextures(json),
      trackByKey: new Map(),
      layersByKey: new Map(),
    };
    const seen = new Set<THREE.Material>();
    const list: THREE.Material[] = [];
    const roots = result.scenes?.length ? result.scenes : [result.scene];
    for (const root of roots) {
      root.traverse((o) => {
        const material = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (!material) return;
        for (const m of Array.isArray(material) ? material : [material]) {
          if (!m.userData.swg || seen.has(m)) continue;
          seen.add(m);
          list.push(m);
        }
      });
    }
    for (const m of list) {
      try {
        await applySurface(this.target, m, m.userData.swg as SwgSurface, ctx);
      } catch (err) {
        console.warn(`surfaces: ${m.name || 'a material'} kept its plain look`, err);
      }
    }
  }
}
