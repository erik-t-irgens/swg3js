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
// reads is left alone, since `surfaces.ts` swaps, moves or frees it. The folder's textures are let go with it (`dispose`).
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

/** The pack's one picture per distinct image, its one texture per picture drawn alike, and what that has saved (`pictures`). */
export class SharedImages {
  private readonly byContent = new Map<string, Promise<THREE.Texture | null>>();
  /** The sources handed out here: a texture on any other is not the folder's, and is never swapped or let go. */
  private readonly sources = new WeakSet<object>();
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
  /** Textures that gave way to one already kept. */
  swapped = 0;

  /** The GLTFLoader plugin for one file's parser: `loader.register((parser) => images.plugin(parser))`. */
  plugin(parser: GLTFParser): GLTFLoaderPlugin {
    return new SharedImagePlugin(parser, this);
  }

  /** What the sharing has done, for the console: `worn` and `wornMB` are the textures it holds and their size on the card with their mips. */
  get pictures(): { asked: number; decoded: number; askedMB: number; decodedMB: number; worn: number; wornMB: number; swapped: number } {
    let bytes = 0;
    for (const t of this.worn) bytes += textureBytes(t);
    return {
      asked: this.asked,
      decoded: this.decoded,
      askedMB: Math.round(this.askedBytes / 1048576),
      decodedMB: Math.round(this.decodedBytes / 1048576),
      worn: this.worn.size,
      wornMB: Math.round(bytes / 1048576),
      swapped: this.swapped,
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
    this.sources.add(shared.source);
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
   * texture that gives way was never on the card. A model landing after its folder was let go keeps nothing here.
   */
  land(gltf: Pick<GLTF, 'scene' | 'scenes' | 'parser'>): void {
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
    for (const t of alone) if (this.sources.has(t.source)) this.worn.add(t);
    const gave = new Set<THREE.Texture>();
    for (const m of materials) {
      const slots = m as unknown as Record<string, unknown>;
      for (const slot of Object.keys(slots)) {
        const t = slots[slot] as THREE.Texture | null | undefined;
        if (!t?.isTexture || alone.has(t) || !this.sources.has(t.source)) continue;
        const key = this.keyOf(t);
        const kept = this.kept.get(key);
        if (!kept) {
          this.kept.set(key, t);
          this.worn.add(t);
        } else if (kept !== t) {
          slots[slot] = kept;
          gave.add(t);
        }
      }
    }
    this.swapped += gave.size;
  }

  /** Which picture a texture shows and everything about how it is drawn: two of one key are one texture. */
  private keyOf(t: THREE.Texture): string {
    return `${t.source.uuid}|${textureParams(t)}|${t.offset.x},${t.offset.y}|${t.repeat.x},${t.repeat.y}|${t.rotation}|${t.center.x},${t.center.y}`;
  }

  /**
   * The folder let go: every texture of its own, once, and never one it did not hand out (a row's copy of a material can wear
   * another pack's picture). A model still loading keeps nothing when it lands.
   */
  dispose(): void {
    this.gone = true;
    for (const t of this.worn) t.dispose();
    this.worn.clear();
    this.kept.clear();
    this.byContent.clear();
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
