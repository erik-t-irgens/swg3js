// One decoded picture, and one texture on the card, for every copy of the same image an imports folder's models embed.
//
// The import command bakes each model into a GLB of its own, and every GLB carries its own copy of each picture it wears: a
// set of walls cut from one kit embeds the kit's textures once per wall, and three's GLTFLoader shares within one file only.
// Measured on the owner's Utapau (286 imported models over 3,782 rows): 1,881 pictures embedded, 478 of them distinct by
// their bytes, 13.3 GB decoded apart. So a picture is keyed by its bytes (a SHA-1 of the embedded file, its mime type beside
// it) and decoded once for the folder; each use is handed a clone, which shares the one `Source` and takes its own file's
// sampler, colour space and name.
//
// Three's WebGPU renderer keeps its upload by the `Texture` object (`renderers/common/Textures.js`), never by the source, so
// uses drawn alike are then put on one texture (`land`): after the load and not in the loader, which gives a texture its
// colour space, coordinate set and offset only once it has been handed out. What a flip-book, a scroll or a detail layer
// reads is left alone, since `surfaces.ts` swaps, moves or frees it. A picture's decoded copy goes once the card holds every
// texture of it (`close`), and is made again only for a later file that draws it another way (`open`): a lost graphics device
// ends in a reload of the page (`src/ui/deviceLost.ts`), so nothing else needs it while the folder stands. The folder's
// textures, and what is still decoded, are let go with it (`dispose`).
//
// A converted pack never registers this, and loads exactly as before.
import * as THREE from 'three';
import type { GLTF, GLTFLoaderPlugin, GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { textureBytes, textureParams, texturesOf } from './mobiles/lookShare.ts';
import type { SwgSurface } from './surfaces.ts';

/** glTF's sampler numbers, as GLTFLoader reads them (WEBGL_FILTERS, WEBGL_WRAPPINGS). */
const FILTERS: Record<number, THREE.MagnificationTextureFilter | THREE.MinificationTextureFilter> = {
  9728: THREE.NearestFilter,
  9729: THREE.LinearFilter,
  9984: THREE.NearestMipmapNearestFilter,
  9985: THREE.LinearMipmapNearestFilter,
  9986: THREE.NearestMipmapLinearFilter,
  9987: THREE.LinearMipmapLinearFilter,
};
const WRAPS: Record<number, THREE.Wrapping> = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping, 10497: THREE.RepeatWrapping };

type TextureDef = { source?: number; sampler?: number; name?: string; extensions?: Record<string, unknown> };
type ImageDef = { bufferView?: number; uri?: string; mimeType?: string; name?: string };
type SamplerDef = { magFilter?: number; minFilter?: number; wrapS?: number; wrapT?: number };
type ParserJson = { textures?: TextureDef[]; images?: ImageDef[]; samplers?: SamplerDef[] };

/** A key for an image's bytes: SHA-1 where the page has the digest (any secure origin, and node), else two FNV-1a 32s and the length. */
async function digestOf(bytes: ArrayBuffer): Promise<string> {
  const subtle = (globalThis as { crypto?: Crypto }).crypto?.subtle;
  if (subtle) {
    const h = new Uint8Array(await subtle.digest('SHA-1', bytes));
    let s = '';
    for (let i = 0; i < h.length; i++) s += h[i].toString(16).padStart(2, '0');
    return s;
  }
  const b = new Uint8Array(bytes);
  let a = 0x811c9dc5;
  let c = 0x01000193;
  for (let i = 0; i < b.length; i++) {
    a = Math.imul(a ^ b[i], 0x01000193);
    c = Math.imul(c ^ b[b.length - 1 - i], 0x811c9dc5);
  }
  return `${b.length}:${(a >>> 0).toString(16)}:${(c >>> 0).toString(16)}`;
}

/** Whether `surfaces.ts` moves, plays or reads beside its slots any texture of a material: its marks, set as the file loads. */
function movesItsPictures(m: THREE.Material): boolean {
  return !!(m.userData.swgTrack || m.userData.swgScroll || m.userData.swgDetail);
}

/**
 * The textures of a loaded file that are left alone: every one a flip-book's, a scroll's or a detail layer's material holds,
 * and the ones such a material names beside its slots (a flip-book's later frames, the detail layer's own picture:
 * `applySurface` reads the same names), out of `handed`, the file's textures by their index in it.
 */
function leftAlone(handed: ReadonlyMap<number, THREE.Texture>, materials: ReadonlySet<THREE.Material>): Set<THREE.Texture> {
  const out = new Set<THREE.Texture>();
  for (const m of materials) {
    if (!movesItsPictures(m)) continue;
    texturesOf(m, out);
    const s = m.userData.swg as SwgSurface | undefined;
    for (const named of [[s?.detail], s?.anim?.map, s?.anim?.emissive]) {
      if (!Array.isArray(named)) continue;
      for (const i of named) {
        const t = handed.get(i as number);
        if (t) out.add(t);
      }
    }
  }
  return out;
}

/** The small copy of a picture kept as its decoded copy goes, by its source: the world editor's swatches' (`smallPictureOf`). */
const SMALL = new WeakMap<object, HTMLCanvasElement>();
/** The swatches' own side (`editorEntry.ts`' `swatchOf`). */
const SMALL_SIDE = 32;

function keepSmall(source: object, image: CanvasImageSource): void {
  if (SMALL.has(source)) return;
  const c = document.createElement('canvas');
  c.width = SMALL_SIDE;
  c.height = SMALL_SIDE;
  c.getContext('2d')?.drawImage(image, 0, 0, SMALL_SIDE, SMALL_SIDE);
  SMALL.set(source, c);
}

/** The small copy of a texture's picture, where its decoded copy was let go and one was kept; else null. */
export function smallPictureOf(t: THREE.Texture): HTMLCanvasElement | null {
  return SMALL.get(t.source) ?? null;
}

/** One distinct picture of a folder: the source every texture of it reads, and what still needs its decoded copy. */
class Picture {
  readonly source: THREE.Texture['source'];
  /** Textures of it handed to files that have not landed. */
  loading = 0;
  /** Its kept textures not on the card yet. */
  readonly waiting = new Set<THREE.Texture>();
  /** Something moves, plays or layers a texture of it. */
  held = false;
  /** Its decoded copy let go: the source holds its size alone. */
  closed = false;
  /** It is being decoded again. */
  opening: Promise<void> | null = null;

  constructor(source: THREE.Texture['source']) {
    this.source = source;
  }

  /** Whether nothing needs the decoded copy any more. */
  get spent(): boolean {
    return !this.closed && !this.held && this.loading === 0 && this.waiting.size === 0;
  }
}

/** The pack's one picture per distinct image, its one texture per picture drawn alike, and what that has saved (`pictures`). */
export class SharedImages {
  private readonly byContent = new Map<string, Promise<THREE.Texture | null>>();
  /** The folder's pictures by their sources: a texture on any other source is not the folder's, and is never swapped or let go. */
  private readonly sources = new Map<object, Picture>();
  /** What each file still loading was handed, by the texture's index in it. */
  private readonly handed = new WeakMap<GLTFParser, Map<number, THREE.Texture>>();
  /** The one texture kept for each picture and way of drawing it (`keyOf`). */
  private readonly kept = new Map<string, THREE.Texture>();
  /** Every texture handed out here that a model of the folder reads, kept and left alone alike: what `dispose` lets go. */
  private readonly worn = new Set<THREE.Texture>();
  private gone = false;
  /** Textures the pack's files asked for, pictures decoded for them, and the decoded bytes each kind came to (RGBA, no mips). */
  asked = 0;
  decoded = 0;
  askedBytes = 0;
  decodedBytes = 0;
  /** Textures that gave way to one already kept, and pictures decoded a second time for a way of drawing none had. */
  swapped = 0;
  again = 0;
  /** Whether a small copy of each picture is kept as its decoded copy goes: on the dev server alone, as the world editor is. */
  small = import.meta.env?.DEV === true;

  /** The GLTFLoader plugin for one file's parser: `loader.register((parser) => images.plugin(parser))`. */
  plugin(parser: GLTFParser): GLTFLoaderPlugin {
    return new SharedImagePlugin(parser, this);
  }

  /**
   * What the sharing has done, for the console: `worn` and `wornMB` are the textures it holds and their size on the card with
   * their mips, `openMB` the decoded copies still in the page's memory.
   */
  get pictures(): { asked: number; decoded: number; askedMB: number; decodedMB: number; worn: number; wornMB: number; swapped: number; openMB: number; again: number } {
    let bytes = 0;
    for (const t of this.worn) bytes += textureBytes(t);
    let open = 0;
    for (const p of this.sources.values()) {
      const image = p.source.data as { width?: number; height?: number } | null;
      if (!p.closed) open += (image?.width ?? 0) * (image?.height ?? 0) * 4;
    }
    return {
      asked: this.asked,
      decoded: this.decoded,
      askedMB: Math.round(this.askedBytes / 1048576),
      decodedMB: Math.round(this.decodedBytes / 1048576),
      worn: this.worn.size,
      wornMB: Math.round(bytes / 1048576),
      swapped: this.swapped,
      openMB: Math.round(open / 1048576),
      again: this.again,
    };
  }

  /** One file's texture: the shared picture of its image's bytes, cloned with this file's own sampler and name. */
  async texture(parser: GLTFParser, textureIndex: number, def: TextureDef, src: ImageDef): Promise<THREE.Texture | null> {
    const json = parser.json as ParserJson;
    const bytes = (await parser.getDependency('bufferView', src.bufferView!)) as ArrayBuffer;
    const key = `${src.mimeType ?? ''}:${await digestOf(bytes)}`;
    let base = this.byContent.get(key);
    const first = !base;
    if (!base) {
      base = parser.loadTextureImage(textureIndex, def.source!, parser.textureLoader) as Promise<THREE.Texture | null>;
      this.byContent.set(key, base);
    }
    const shared = await base;
    if (!shared) return null;
    let picture = this.sources.get(shared.source);
    if (!picture) this.sources.set(shared.source, (picture = new Picture(shared.source)));
    picture.loading++;
    const image = shared.image as { width?: number; height?: number } | null;
    const size = (image?.width ?? 0) * (image?.height ?? 0) * 4;
    this.asked++;
    this.askedBytes += size;
    if (first) {
      this.decoded++;
      this.decodedBytes += size;
    }
    // Cloning marks the shared source changed (`Texture.copy`). The WebGL renderer alone reads that, and would send the picture
    // up again, so the version is put back; these lines go with that renderer.
    const version = shared.source.version;
    const own = shared.clone();
    own.source.version = version;
    const s = (json.samplers ?? [])[def.sampler ?? -1] ?? {};
    own.flipY = false;
    own.name = def.name || src.name || '';
    own.magFilter = (FILTERS[s.magFilter ?? -1] as THREE.MagnificationTextureFilter | undefined) ?? THREE.LinearFilter;
    own.minFilter = FILTERS[s.minFilter ?? -1] ?? THREE.LinearMipmapLinearFilter;
    own.wrapS = WRAPS[s.wrapS ?? -1] ?? THREE.RepeatWrapping;
    own.wrapT = WRAPS[s.wrapT ?? -1] ?? THREE.RepeatWrapping;
    own.generateMipmaps = own.minFilter !== THREE.NearestFilter && own.minFilter !== THREE.LinearFilter;
    parser.associations.set(own, { textures: textureIndex });
    let handed = this.handed.get(parser);
    if (!handed) this.handed.set(parser, (handed = new Map()));
    handed.set(textureIndex, own);
    return own;
  }

  /**
   * A file of the folder has loaded: each of its textures put on the one kept for the same picture drawn alike, on every
   * material of every scene of it (the lower levels' and the collider-only pieces' too). Called before anything else reads
   * the materials, so a room's copy of a material is made wearing the kept texture, and before anything is drawn, so a
   * texture that gives way was never on the card. A model landing after its folder was let go keeps nothing here. Answers at
   * once but for a file that needs a picture whose decoded copy has gone: that one waits until it is decoded again.
   */
  async land(gltf: Pick<GLTF, 'scene' | 'scenes' | 'parser'>): Promise<void> {
    const handed = this.handed.get(gltf.parser);
    if (this.gone || !handed) return;
    const materials = new Set<THREE.Material>();
    for (const root of gltf.scenes?.length ? gltf.scenes : [gltf.scene]) {
      root.traverse((o) => {
        const worn = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(worn)) for (const m of worn) materials.add(m);
        else if (worn) materials.add(worn);
      });
    }
    const alone = leftAlone(handed, materials);
    const needed = new Set<Picture>();
    for (const t of alone) {
      const p = this.sources.get(t.source);
      if (!p) continue;
      this.worn.add(t);
      p.held = true;
      needed.add(p);
    }
    const gave = new Set<THREE.Texture>();
    for (const m of materials) {
      const slots = m as unknown as Record<string, unknown>;
      for (const slot of Object.keys(slots)) {
        const t = slots[slot] as THREE.Texture | null | undefined;
        const p = t?.isTexture && !alone.has(t) ? this.sources.get(t.source) : undefined;
        if (!t || !p) continue;
        const key = this.keyOf(t);
        const kept = this.kept.get(key);
        if (!kept) {
          this.kept.set(key, t);
          this.worn.add(t);
          p.waiting.add(t);
          t.onUpdate = this.sentUp;
          needed.add(p);
        } else if (kept !== t) {
          slots[slot] = kept;
          gave.add(t);
        }
      }
    }
    this.swapped += gave.size;
    // The file has landed: what it needs of a picture whose decoded copy has gone is asked for again, and it waits for every
    // picture of its own being decoded again, whichever file asked, so nothing of it is ever drawn from an empty one.
    const opening = new Set<Promise<void>>();
    for (const [index, t] of handed) {
      const p = this.sources.get(t.source)!;
      p.loading--;
      if (p.closed && needed.has(p)) p.opening ??= this.open(p, gltf.parser, index, t.name);
      if (p.opening) opening.add(p.opening);
      else this.closeWhenSpent(p);
    }
    this.handed.delete(gltf.parser);
    if (opening.size) await Promise.all(opening);
  }

  /** Three's word that a kept texture is on the card with its smaller sizes made (`Texture.onUpdate`): an upload's, never a frame's. */
  private readonly sentUp = (t: THREE.Texture): void => {
    t.onUpdate = null;
    const p = this.sources.get(t.source);
    if (p?.waiting.delete(t)) this.closeWhenSpent(p);
  };

  /** A picture nothing needs decoded any more let go in a task of its own, off the frame that sent it up, if that still holds then. */
  private closeWhenSpent(p: Picture): void {
    if (!p.spent) return;
    setTimeout(() => {
      if (p.spent) this.close(p);
    }, 0);
  }

  /**
   * A picture's decoded copy let go: its size stays in its place, which the leaf cards read at every draw (`gpuCard.ts`'
   * `mapSizeOf`), and nothing is sent up from it (`dataReady`) until it is decoded again.
   */
  private close(p: Picture): void {
    const image = p.source.data as { width: number; height: number; close?(): void };
    if (this.small && !this.gone) keepSmall(p.source, image as CanvasImageSource);
    p.source.data = { width: image.width, height: image.height };
    p.source.dataReady = false;
    p.closed = true;
    image.close?.();
  }

  /**
   * A picture decoded again from a file's own copy of its bytes, into the source every texture of it reads. It has decoded
   * once, so a refusal is the moment's (the browser short of memory) and it is asked for once more; refused twice it is said,
   * and the model stands with that picture blank until the folder is read again.
   */
  private async open(p: Picture, parser: GLTFParser, textureIndex: number, name: string): Promise<void> {
    const source = (parser.json as ParserJson).textures![textureIndex].source!;
    for (let left = 1; p.closed && left >= 0; left--) {
      try {
        const fresh = (await parser.loadImageSource(source, parser.textureLoader)) as THREE.Texture;
        p.source.data = fresh.source.data;
        p.source.dataReady = true;
        p.closed = false;
        this.again++;
      } catch (err) {
        // Three keeps the refusal as this file's answer for the picture, so it is taken out before asking again.
        delete (parser as unknown as { sourceCache: Record<number, unknown> }).sourceCache[source];
        if (!left) console.warn(`shared images: the picture ${name ? `"${name}"` : `of no name, ${source} in its file,`} would not decode again, and a model wears it blank`, err);
      }
    }
    p.opening = null;
  }

  /** Which picture a texture shows and everything about how it is drawn: two of one key are one texture. */
  private keyOf(t: THREE.Texture): string {
    return `${t.source.uuid}|${textureParams(t)}|${t.offset.x},${t.offset.y}|${t.repeat.x},${t.repeat.y}|${t.rotation}|${t.center.x},${t.center.y}`;
  }

  /**
   * The folder let go: every texture of its own, once, and never one it did not hand out (a row's copy of a material can wear
   * another pack's picture), and every picture still decoded. A model still loading keeps nothing when it lands.
   */
  dispose(): void {
    this.gone = true;
    for (const t of this.worn) t.dispose();
    for (const p of this.sources.values()) if (!p.closed) this.close(p);
    this.worn.clear();
    this.kept.clear();
    this.byContent.clear();
    this.sources.clear();
  }
}

class SharedImagePlugin implements GLTFLoaderPlugin {
  readonly name = 'SWG_shared_images';
  private readonly parser: GLTFParser;
  private readonly share: SharedImages;

  constructor(parser: GLTFParser, share: SharedImages) {
    this.parser = parser;
    this.share = share;
  }

  /** An embedded image (a GLB's bufferView) is shared; anything else (a URI, an extension's own source) is three's. */
  loadTexture(textureIndex: number): Promise<THREE.Texture> | null {
    const json = this.parser.json as ParserJson;
    const def = json.textures?.[textureIndex];
    const src = def?.source !== undefined ? json.images?.[def.source] : undefined;
    if (!def || !src || src.bufferView === undefined || src.uri !== undefined) return null;
    // A picture that would not decode answers null, as three's own loadTextureImage does (its typing says otherwise).
    return this.share.texture(this.parser, textureIndex, def, src) as Promise<THREE.Texture>;
  }
}
