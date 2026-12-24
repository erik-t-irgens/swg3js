// What the bodies the mobiles stand share between them, and what their budget counts. A look (look.ts) is
// a parts body dressed and coloured once for its catalogue entry; built each alone, the thirty-two looks
// the Mos Eisley cantina stood weighed three hundred megabytes. So a look's pieces are kept once and
// shared by every look that wears them. A picture a file brought is on the game's one list
// (`../sharedImages.ts`), which any model of any kind may wear it from, and is only counted here. The
// pieces made here are kept here: a colour render by its recipe and every value it reads, a normal map by
// the files it is made from, every render once more by its pixels (two species folders hold copies of the
// same images), and a mesh's geometry by its file, its place in it, the skeleton it was fitted to and the
// triangles the outfit leaves showing. A texture is only ever the same as another when it is drawn the
// same way too, so nothing any look wears changes by a pixel.
//
// Everything shared is counted, once, by what holds it: a look, or a plain model, holds what it wears
// through its hold (`LookHold`), and goes from the count, a piece made here disposed and a picture given
// back to the list, with the last to hold it. What putting several people down together gives back is
// therefore a figure of the set and never a sum of each one's (`FreeTally`). A look's materials stay its
// own, since a material is where each look's own colours go and costs nothing to draw twice.
//
// Nothing here is drawn or compiled: a look's own copies are swapped for the shared ones before the look
// is prepared, and a shared piece taken by a later look is one already prepared, so standing another
// person of the same body compiles nothing and uploads only what is new about them.
import * as THREE from 'three';
import { hashBytes, hashRun } from '../../player/bytesHash.ts';
import { sharedImages, textureBytes, textureParams, type PictureHold } from '../sharedImages.ts';

/**
 * The switch and the one number that is ours, live through `__debug.mobileAssets({ share })`. Off, a
 * look built from then on is built alone, but for the pictures its parts brought, which are the game's
 * list's either way; looks already built keep what they have. `unique` is the share of a look's bytes
 * taken to be its own (not already held by another look of the same body) before any look of that body
 * has been measured. INVENTED.
 */
export const LOOK_SHARE = { on: true, unique: 0.45 };

/** What a shared piece is: a picture of the game's list, a colour render, a normal map made from a render's recipe, or a mesh's geometry. */
export type ShareKind = 'texture' | 'render' | 'normal' | 'geometry';

type Shared = THREE.Texture | THREE.BufferGeometry;

interface Entry {
  /**
   * Every key it is kept under: the one it was asked for by, and what its pixels are once they are known
   * (`contentKey`), and any other key whose piece came out the same, so one image is kept once whichever
   * way it was reached. None for a picture of the list, which finds its own.
   */
  keys: string[];
  kind: ShareKind;
  value: Shared;
  bytes: number;
  holds: Set<LookHold>;
  /**
   * `FreeTally`'s scratch, so a tally keeps nothing of its own per piece: the set it was last counted
   * for, how many looks that are out hold it, and how many of those the set puts down.
   */
  mark: number;
  live: number;
  gone: number;
}

// The hashes live in a module with no imports, which the characters' recipe worker runs too (`bytesHash.ts`).
export { hashBytes };

/**
 * The key a render's pixels were hashed under where they were made, the characters' worker (`Customizer`'s share
 * render): read before hashing them again here, so four megabytes are never read on the main thread to learn what the
 * worker already knew. The worker runs `hashBytes` itself, so the two are the same string.
 */
export const CONTENT_HASH = 'swgContentHash';

/**
 * A texture made from pixels here (a render) as its pixels and its drawing: two renders that came out
 * the same are one texture, whatever they were asked for by (two species folders holding copies of one
 * normal map, two recipes baking one colour). Null for a texture whose pixels are not to hand.
 */
export function contentKey(t: THREE.Texture): string | null {
  const img = t.image as { data?: ArrayBufferView; width?: number; height?: number } | null;
  const d = img?.data;
  if (!d || !ArrayBuffer.isView(d)) return null;
  const known = t.userData?.[CONTENT_HASH];
  const hash = typeof known === 'string' ? known : hashBytes(new Uint8Array(d.buffer, d.byteOffset, d.byteLength));
  return `px|${img!.width}x${img!.height}|${hash}|${textureParams(t)}`;
}

/** Bytes of a geometry's buffers, the blend shapes' included. */
export function geometryBytes(g: THREE.BufferGeometry): number {
  let n = g.index ? g.index.array.byteLength : 0;
  for (const a of Object.values(g.attributes)) n += (a as THREE.BufferAttribute).array.byteLength;
  for (const list of Object.values(g.morphAttributes)) for (const a of list) n += (a as THREE.BufferAttribute).array.byteLength;
  return n;
}

/** Every texture a material holds. */
export function texturesOf(m: THREE.Material, out: Set<THREE.Texture>): void {
  for (const v of Object.values(m as unknown as Record<string, unknown>)) if (v && (v as THREE.Texture).isTexture) out.add(v as THREE.Texture);
}

/**
 * Which triangles a geometry draws, as a key: the index's length and two hashes of it. Two geometries
 * of the same mesh with the same key draw exactly the same triangles, which is what an outfit changes
 * (what it covers is culled off the body), so it is what tells two copies of a body apart.
 */
export function indexKey(g: THREE.BufferGeometry): string {
  const idx = g.index;
  if (!idx) return `v${g.attributes.position?.count ?? 0}`;
  return hashRun(idx.array as ArrayLike<number>, idx.count);
}

/** What a finished look is made of and where its meshes came from, as its character says it (`Character.lookSources`). */
export interface LookSources {
  /** Everything the look draws. */
  root: THREE.Object3D;
  /** The folder the skeleton came from: a piece fitted to another species' joints is another piece. */
  skeleton: string;
  /** A mesh's part file and its place among that file's meshes; null for one of a character not built to share. */
  meshSource(mesh: THREE.Mesh): { file: string; index: number } | null;
}

/** The pieces the looks share and the pictures every body wears, one count of all of them. */
export class LookShare {
  private readonly entries = new Map<string, Entry>();
  private readonly byValue = new Map<Shared, Entry>();
  private readonly pending = new Map<string, Promise<THREE.Texture | null>>();
  private readonly holds = new Set<LookHold>();

  /** A new hold, for a look about to be built from the body in `folder`, or for a body that shares its pictures alone (null). */
  hold(folder: string | null = null): LookHold {
    const h = new LookHold(this, folder);
    this.holds.add(h);
    return h;
  }

  /** Whether a texture or geometry is one of the shared pieces (and so none of any one look's to count or dispose). */
  owns(o: unknown): boolean {
    return this.byValue.has(o as Shared);
  }

  /** A key a shared piece is kept under, or null for one that is not shared. */
  keyOf(o: unknown): string | null {
    return this.byValue.get(o as Shared)?.keys[0] ?? null;
  }

  /** Whether some look of the body in `folder` is out or being built: a new one of it would then share that body. */
  folderHeld(folder: string): boolean {
    for (const h of this.holds) if (h.folder === folder && (h.referenced || h.building)) return true;
    return false;
  }

  /**
   * Whether a look of the body in `folder` other than `except` is out now: only then does what `except`
   * holds and no look that is out holds (`soleBytes`) say what a look of that body adds beside the others.
   */
  folderOut(folder: string, except: LookHold | null = null): boolean {
    for (const h of this.holds) if (h !== except && h.folder === folder && h.referenced) return true;
    return false;
  }

  /**
   * A render for `key`, held by `hold`: the one already made, the one another look is making now (waited
   * for, not made again), or `make`'s. Null when it came to nothing or the look it was for let go while
   * it waited.
   */
  async claim(hold: LookHold, key: string, kind: ShareKind, make: () => Promise<THREE.Texture | null>): Promise<THREE.Texture | null> {
    const have = this.entries.get(key);
    if (have) {
      if (hold.released) return null;
      this.join(hold, have);
      return have.value as THREE.Texture;
    }
    let p = this.pending.get(key);
    if (!p) {
      const made = make().catch((err) => {
        console.warn(`mobiles: a shared render (${kind}) failed`, err);
        return null;
      });
      p = made;
      this.pending.set(key, made);
      void made.then(() => {
        if (this.pending.get(key) === made) this.pending.delete(key);
      });
    }
    const v = await p;
    if (!v || hold.released) return null;
    // Kept by the first look still wanting it to come back to it, never before: a render every look
    // waiting for let go of meanwhile is simply dropped (it was never drawn), rather than kept for nobody.
    // And kept as its pixels too: a render that came out the same as one already kept (another folder's
    // copy of the same normal map) is that one, and the new copy, never drawn, is dropped.
    let e = this.entries.get(key);
    if (!e) {
      const content = contentKey(v);
      const same = content ? this.entries.get(content) : undefined;
      if (same) {
        this.alias(same, key);
        if (same.value !== v) v.dispose();
        e = same;
      } else e = this.add(content ? [key, content] : [key], kind, v, textureBytes(v));
    }
    this.join(hold, e);
    return e.value as THREE.Texture;
  }

  /**
   * `value` shared under `key` and held by `hold`: the piece already kept under that key when there is
   * one (the caller then wears that instead of its own), else `value` itself, kept from now on.
   */
  share<T extends Shared>(hold: LookHold, key: string, kind: 'render' | 'geometry', value: T, bytes: number): T {
    if (hold.released) return value;
    const e = this.entries.get(key) ?? this.add([key], kind, value, bytes);
    this.join(hold, e);
    return e.value as T;
  }

  /** A picture of the game's list worn by what `hold` is for (`LookHold.wear`): counted once, however many wear it. */
  count(hold: LookHold, picture: THREE.Texture): void {
    this.join(hold, this.byValue.get(picture) ?? this.add([], 'texture', picture, textureBytes(picture)));
  }

  private add(keys: string[], kind: ShareKind, value: Shared, bytes: number): Entry {
    const e: Entry = { keys, kind, value, bytes, holds: new Set(), mark: 0, live: 0, gone: 0 };
    for (const k of keys) this.entries.set(k, e);
    this.byValue.set(value, e);
    return e;
  }

  /** One more key for a piece already kept. */
  private alias(e: Entry, key: string): void {
    e.keys.push(key);
    this.entries.set(key, e);
  }

  private join(hold: LookHold, e: Entry): void {
    e.holds.add(hold);
    hold.entries.add(e);
  }

  /** `hold` lets go of one piece; the last to let go disposes it, but for a picture, which is the list's to let go. The bytes that freed. */
  leave(hold: LookHold, e: Entry): number {
    e.holds.delete(hold);
    hold.entries.delete(e);
    if (e.holds.size > 0) return 0;
    for (const k of e.keys) if (this.entries.get(k) === e) this.entries.delete(k);
    if (this.byValue.get(e.value) === e) this.byValue.delete(e.value);
    if (e.kind !== 'texture') e.value.dispose();
    return e.bytes;
  }

  /** A hold has let go of everything. */
  forgetHold(hold: LookHold): void {
    this.holds.delete(hold);
  }

  /** Every shared piece's bytes, each once. */
  bytes(): number {
    let n = 0;
    for (const e of this.byValue.values()) n += e.bytes;
    return n;
  }

  /** The bytes of the pieces some look that is out holds: what a trim cannot free. Each once. */
  referencedBytes(): number {
    let n = 0;
    for (const e of this.byValue.values()) {
      for (const h of e.holds) {
        if (h.referenced) {
          n += e.bytes;
          break;
        }
      }
    }
    return n;
  }

  /** Everything `hold` wears, shared or not: what its look would weigh built alone. */
  holdBytes(hold: LookHold): number {
    let n = 0;
    for (const e of hold.entries) n += e.bytes;
    return n;
  }

  /**
   * The bytes of what `hold` wears that no other look that is out holds: what standing its look again
   * from the cache adds, and what taking its last body down gives back when nobody else goes with it.
   * Never add this up over several looks put down together: a piece only those looks share is in none
   * of their figures, and `FreeTally` is what counts a set.
   */
  soleBytes(hold: LookHold): number {
    let n = 0;
    outer: for (const e of hold.entries) {
      for (const h of e.holds) if (h !== hold && h.referenced) continue outer;
      n += e.bytes;
    }
    return n;
  }

  /** The bytes of what `hold` wears that nothing else holds at all: what its look really added. */
  onlyBytes(hold: LookHold): number {
    let n = 0;
    for (const e of hold.entries) if (e.holds.size === 1) n += e.bytes;
    return n;
  }

  /** The console's view: how many pieces of each kind, their bytes, and how many looks hold any. */
  stats(): { entries: number; bytes: number; referenced: number; kinds: Record<ShareKind, { n: number; bytes: number; worn: number }>; looks: { out: number; kept: number; building: number } } {
    const kinds: Record<ShareKind, { n: number; bytes: number; worn: number }> = {
      texture: { n: 0, bytes: 0, worn: 0 },
      render: { n: 0, bytes: 0, worn: 0 },
      normal: { n: 0, bytes: 0, worn: 0 },
      geometry: { n: 0, bytes: 0, worn: 0 },
    };
    for (const e of this.byValue.values()) {
      const k = kinds[e.kind];
      k.n++;
      k.bytes += e.bytes;
      k.worn += e.holds.size;
    }
    const looks = { out: 0, kept: 0, building: 0 };
    for (const h of this.holds) {
      if (h.folder === null) continue;
      if (h.building) looks.building++;
      else if (h.referenced) looks.out++;
      else looks.kept++;
    }
    return { entries: this.byValue.size, bytes: this.bytes(), referenced: this.referencedBytes(), kinds, looks };
  }

  /** Everything (the page going away). */
  dispose(): void {
    for (const h of [...this.holds]) h.release();
    this.pending.clear();
  }
}

/**
 * What one look or plain model holds of the shared pieces, from the moment it starts being built until it
 * is disposed. It is the look's `RenderShare` while the look is coloured, then `shareLook` swaps the
 * look's own copies for the shared ones and lets go of whatever the finished look does not wear.
 */
export class LookHold {
  readonly store: LookShare;
  /** The body folder the look stands on (`lookFolder`); null for a plain model, and for a look built alone, which share their pictures and no more. */
  readonly folder: string | null;
  /** The pieces held, each once. */
  readonly entries = new Set<Entry>();
  /** What it holds on the game's list of pictures (`wear`). */
  private pictures: PictureHold | null = null;
  /** The look's asset once built: the look is out while that has references. Null while it is built. */
  owner: { refs: number } | null = null;
  released = false;

  constructor(store: LookShare, folder: string | null) {
    this.store = store;
    this.folder = folder;
  }

  /** The listed pictures the finished body wears, taken over and counted: given back to the list as this lets go. Once a hold. */
  wear(pictures: PictureHold): void {
    if (this.released) {
      pictures.give();
      return;
    }
    this.pictures = pictures;
    for (const t of pictures.textures) this.store.count(this, t);
  }

  /** Still being built (nothing owns it yet). */
  get building(): boolean {
    return !this.released && !this.owner;
  }

  /** Out: its look is worn by somebody standing. */
  get referenced(): boolean {
    return !this.released && !!this.owner && this.owner.refs > 0;
  }

  /** As `RenderShare.claim`: the customizer's way in. */
  claim(key: string, kind: 'render' | 'normal', make: () => Promise<THREE.Texture | null>): Promise<THREE.Texture | null> {
    return this.store.claim(this, key, kind, make);
  }

  /** Let go of every piece not in `worn`; the bytes that freed. */
  keep(worn: ReadonlySet<unknown>): number {
    let n = 0;
    for (const e of [...this.entries]) if (!worn.has(e.value)) n += this.store.leave(this, e);
    return n;
  }

  /** Let go of everything (the look disposed, or its build failed); the bytes that freed. */
  release(): number {
    if (this.released) return 0;
    this.released = true;
    let n = 0;
    for (const e of [...this.entries]) n += this.store.leave(this, e);
    this.pictures?.give();
    this.store.forgetHold(this);
    return n;
  }
}

/**
 * What the asset cache counts of one of its assets (a model, a look or an animation pack): its own bytes,
 * how many bodies hold it, and for a model or a look what it holds of the shared pieces.
 */
export interface Counted {
  bytes: number;
  refs: number;
  hold?: LookHold;
}

/** The set each `FreeTally` counts, numbered across every tally so two never read each other's marks. */
let tallyMark = 0;

/**
 * What putting a set of bodies down together gives back to the budget, counted as the set grows: an
 * asset once every reference on it is in the set, and a shared piece once every look that is out and
 * holds it is an asset the set gives back. Counted together and never body by body added up, because a
 * piece several of the set share (one species' body, one render of the same colours) is in none of their
 * figures alone and goes only with the last of them, and so is a look or a pack two of them wear.
 *
 * `reset` starts a set and each `add` puts one body in it and answers the set's total so far. It keeps
 * its counts in lists it reuses and in the shared pieces themselves, so counting allocates nothing once
 * the lists have grown; one set at a time, since a second `reset` takes the pieces' marks for its own.
 */
export class FreeTally {
  /** What the set so far gives back. */
  total = 0;
  private mark = 0;
  private readonly assets: Counted[] = [];
  private readonly drops: number[] = [];

  /** Start a new, empty set. */
  reset(): void {
    this.mark = ++tallyMark;
    this.total = 0;
    this.assets.length = 0;
    this.drops.length = 0;
  }

  /** One body more in the set, holding one reference on each of these (null for none: a body still loading, or one with no pack). The set's total. */
  add(model: Counted | null, pack: Counted | null): number {
    if (model) this.drop(model);
    if (pack) this.drop(pack);
    return this.total;
  }

  private drop(a: Counted): void {
    if (a.refs <= 0) return;
    let i = this.assets.indexOf(a);
    if (i < 0) {
      i = this.assets.length;
      this.assets.push(a);
      this.drops.push(0);
    }
    // Only when the set holds every reference on it, and only once however many more it counts.
    if (++this.drops[i] !== a.refs) return;
    this.total += a.bytes;
    const hold = a.hold;
    if (!hold || !hold.referenced) return;
    for (const e of hold.entries) {
      if (e.mark !== this.mark) {
        e.mark = this.mark;
        e.gone = 0;
        e.live = 0;
        for (const h of e.holds) if (h.referenced) e.live++;
      }
      if (++e.gone === e.live) this.total += e.bytes;
    }
  }
}

/**
 * Put a finished look on the shared pieces: every mesh onto the geometry already kept for its file, its
 * place in it, its skeleton and the triangles it draws. The look's own copies that were swapped out were
 * never drawn and are simply dropped. Its colour renders are the shared ones already (the customizer took
 * them from the share), and the pictures its parts brought are the game's list's, which `hold` wears from
 * here on. Then `hold` lets go of anything it took along the way that the finished look does not wear. A
 * mesh with no known source, and a texture neither shared nor listed, is left as the look's own, and the
 * look's own bytes count it.
 *
 * Must run before the look is prepared: its own copies are then never uploaded, and nothing is compiled
 * for them. And before the character that brought the pictures gives its own holds back.
 */
export function shareLook(hold: LookHold, src: LookSources): void {
  const store = hold.store;
  const worn = new Set<unknown>();
  // Each of the look's own geometries once, to the shared one it became: two meshes of one file can share one.
  const became = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  src.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    let geo = became.get(g);
    if (!geo) {
      const from = src.meshSource(mesh);
      const key = store.keyOf(g) ?? (from ? `g|${src.skeleton}|${from.file}#${from.index}|${indexKey(g)}` : null);
      geo = key ? store.share(hold, key, 'geometry', g, geometryBytes(g)) : g;
      became.set(g, geo);
    }
    if (geo !== g) mesh.geometry = geo;
    worn.add(geo);
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(mat);
  });
  const textures = new Set<THREE.Texture>();
  for (const m of materials) texturesOf(m, textures);
  for (const t of textures) {
    worn.add(t);
    const render = store.keyOf(t);
    if (render) store.share(hold, render, 'render', t, textureBytes(t));
  }
  hold.keep(worn);
  hold.wear(sharedImages.hold(...materials));
}
