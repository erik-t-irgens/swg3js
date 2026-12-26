// The game's one list of pictures: one decoded copy, and one texture on the card, for every wearer of the same image, whichever
// file it came in.
//
// A converted model and an imported one alike carry their own copy of each picture they wear: a wall's stone is embedded once per
// wall, and three's GLTFLoader shares within one file only. So a picture is told apart by its content (`pictureKey`, its mime type
// beside it) and decoded once; each file is handed a clone, which shares the one `Source` and takes the file's own sampler, colour
// space and name.
//
// Three's WebGPU renderer keeps its upload by the `Texture` object (`renderers/common/Textures.js`), never by the source, so
// uses drawn alike are then put on one texture (`land`): after the load and not in the loader, which gives a texture its colour
// space, coordinate set and offset only once it has been handed out. Alike is everything that changes how it is drawn
// (`textureParams`, and its offset, repeat, rotation and centre). One that scrolls is kept apart, since `surfaces.ts` writes its
// offset as it plays; nothing writes any other once its file has landed, a flip-book's frames and a detail layer's picture among
// them, so those are shared as the rest are.
//
// **Counted by its wearers.** A texture on the list is held by each that wears it (`PictureHold`: a loaded model of a world, a
// ship, a weapon or a creature, a dressed character, the people the mobiles stand, the figure in a window, a row's copy of a
// material) and goes off the card with the last. Whoever wears one gives its hold back and never disposes it: the list holds its
// textures itself, so a wearer dropped without giving back keeps them for the page's life.
//
// A picture's decoded copy goes once the card holds every texture of it (`close`), and is made again only for a later file that
// draws it another way (`open`): a lost graphics device ends in a reload of the page (`src/ui/deviceLost.ts`), so nothing else
// needs it. A window that draws with a renderer of its own (the wardrobe's, the ship window's) sends it up for itself, whenever it
// is opened, so a picture one of those may show stays decoded (`land`'s `windows`).
//
// A picture the converter packed for the card (`packedPictures.ts`) is one of the list's like any other. It is told apart by the
// digest its file names it by, so nothing of it is read to know it. Its decoded copy is its blocks, a list of sizes that every
// texture of it shares, and that list's bytes are what goes and comes back.
import * as THREE from 'three';
import type { GLTF, GLTFLoaderPlugin, GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PACKED_PICTURE, bytesAPoint, packedBytes, packedPictures, packedSmall, sizesOf, type PackedImageDef } from './packedPictures.ts';
import { surfaces } from './surfaces.ts';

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
type ImageDef = PackedImageDef & { uri?: string; name?: string };
type SamplerDef = { magFilter?: number; minFilter?: number; wrapS?: number; wrapT?: number };
type ParserJson = { textures?: TextureDef[]; images?: ImageDef[]; samplers?: SamplerDef[] };

/** The most pieces of a PNG read for its key: the converter writes three. */
const PNG_CHUNKS = 16;

/**
 * A PNG told apart by the checksums it carries: every chunk's kind, length and CRC-32, and the Adler-32 of its pixels unpacked,
 * which ends its packed ones. Null for a file that is no whole PNG or is cut into many pieces.
 */
function pngKey(bytes: ArrayBuffer): string | null {
  const v = new DataView(bytes);
  if (v.byteLength < 8 || v.getUint32(0) !== 0x89504e47 || v.getUint32(4) !== 0x0d0a1a0a) return null;
  let key = 'png';
  let pixels = 0;
  let at = 8;
  for (let i = 0; i < PNG_CHUNKS && at + 12 <= v.byteLength; i++) {
    const length = v.getUint32(at);
    const kind = v.getUint32(at + 4);
    const end = at + 8 + length;
    if (end + 4 > v.byteLength) return null;
    if (kind === 0x49444154 && length >= 4) pixels = v.getUint32(end - 4);
    key += `:${kind.toString(16)},${length},${v.getUint32(end).toString(16)}`;
    at = end + 4;
    if (kind === 0x49454e44) return at === v.byteLength ? `${key}:${pixels.toString(16)}` : null;
  }
  return null;
}

/**
 * What an image's bytes are told apart by: a PNG's own checksums (`pngKey`), which cost nothing to read, where a SHA-1 of a
 * world's pictures costs a sixth of decoding them. Any other file by its SHA-1, where the page has the digest (any secure origin,
 * and node), else by two FNV-1a 32s and the length.
 */
export async function pictureKey(bytes: ArrayBuffer): Promise<string> {
  const png = pngKey(bytes);
  if (png) return png;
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

/**
 * Everything about a texture besides its pixels that changes how it is drawn: its colour space, which way up it is, how it wraps
 * and filters, how sharp it stays at a slant, which coordinate set it reads and its format. Two textures of the same pixels are
 * the same texture only when all of these agree too: a part's normal map and a render of the same one differ in their
 * anisotropy, and stay two.
 */
export function textureParams(t: THREE.Texture): string {
  return [t.colorSpace, t.flipY, t.wrapS, t.wrapT, t.minFilter, t.magFilter, t.anisotropy, t.channel, t.generateMipmaps, t.format, t.type, t.premultiplyAlpha, t.unpackAlignment].join(',');
}

/** Bytes of a texture on the card, with its mips. */
export function textureBytes(t: THREE.Texture): number {
  return packedBytes(t) ?? pointBytes(t) * 1.34;
}

/** Bytes of a texture's picture as points, without its mips. */
function pointBytes(t: THREE.Texture): number {
  const img = t.image as { width?: number; height?: number } | null;
  return (img?.width ?? 0) * (img?.height ?? 0) * bytesAPoint(t);
}

/** Which picture a texture shows and everything about how it is drawn: two of one key are one texture. */
function keyOf(t: THREE.Texture): string {
  return `${t.source.uuid}|${textureParams(t)}|${t.offset.x},${t.offset.y}|${t.repeat.x},${t.repeat.y}|${t.rotation}|${t.center.x},${t.center.y}`;
}

/** What the textures a material reads beside its slots are called where a slot's name is asked for. */
const BESIDE = 'frame or detail';

/**
 * Every texture a material wears, on its slots and beside them (`AnimatedSurfaces.beside`), put through `on` with its slot's
 * name, and what that answers worn in its place.
 */
function wearThrough(m: THREE.Material, on: (t: THREE.Texture, slot: string) => THREE.Texture): void {
  const slots = m as unknown as Record<string, unknown>;
  for (const slot of Object.keys(slots)) {
    const t = slots[slot] as THREE.Texture | null | undefined;
    if (!t?.isTexture) continue;
    const worn = on(t, slot);
    if (worn !== t) slots[slot] = worn;
  }
  surfaces.beside(m, (t) => on(t, BESIDE));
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

/** A packed picture's own smaller size on a canvas, which is what can be drawn of it; null for any other, or once its bytes are gone. */
function drawable(t: THREE.Texture): HTMLCanvasElement | null {
  const s = packedSmall(t, SMALL_SIDE);
  if (!s) return null;
  const c = document.createElement('canvas');
  c.width = s.width;
  c.height = s.height;
  c.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(s.rgba.buffer), s.width, s.height), 0, 0);
  return c;
}

/**
 * The small copy of a texture's picture, where its decoded copy was let go and one was kept; else null, and what the texture holds
 * is drawn as it is. A packed picture holds nothing a canvas can draw, so its small copy is made here where it is still open.
 */
export function smallPictureOf(t: THREE.Texture): HTMLCanvasElement | null {
  const kept = SMALL.get(t.source);
  if (kept) return kept;
  const open = drawable(t);
  if (open) keepSmall(t.source, open);
  return SMALL.get(t.source) ?? null;
}

/** One distinct picture: the source every texture of it reads, and what still needs its decoded copy. */
class Picture {
  readonly key: string;
  /** Its first decode, which every file embedding it waits on; null out of it where it would not decode. */
  readonly first: Promise<THREE.Texture | null>;
  /** Null until that is in. */
  source: THREE.Texture['source'] | null = null;
  /** The texture it came as, where it is packed: its sizes are the very ones every texture of it holds. */
  packed: THREE.Texture | null = null;
  /** How many of a packed one's largest sizes were left out as it was read, and are when it is read again. */
  readonly leaveOut: number;
  /** Textures of it asked for by files that have not landed. */
  loading = 0;
  /** Its textures on the list, and those of them not on the card yet. */
  listed = 0;
  readonly waiting = new Set<THREE.Texture>();
  /** A window with a renderer of its own may show it. */
  windows = false;
  /** Its decoded copy let go: the source holds its size alone. */
  closed = false;
  /** It is being decoded again. */
  opening: Promise<void> | null = null;

  constructor(key: string, first: Promise<THREE.Texture | null>, leaveOut: number) {
    this.key = key;
    this.first = first;
    this.leaveOut = leaveOut;
  }

  /** Whether nothing needs the decoded copy any more. */
  get spent(): boolean {
    return !this.closed && !this.windows && this.loading === 0 && this.waiting.size === 0;
  }
}

/**
 * One texture of the list: its picture, the key another use of it is found by (null for one no other may wear), the slot it was
 * first worn on, and how many wear it.
 */
class Listed {
  readonly texture: THREE.Texture;
  readonly picture: Picture;
  key: string | null;
  readonly slot: string;
  wearers = 0;

  constructor(texture: THREE.Texture, picture: Picture, key: string | null, slot: string) {
    this.texture = texture;
    this.picture = picture;
    this.key = key;
    this.slot = slot;
  }
}

/** What one wearer holds of the list, each texture counted once for it. Given back once: a second time does nothing. */
export class PictureHold {
  private worn: Set<Listed> | null = new Set();
  private readonly letGo: (e: Listed) => void;

  constructor(letGo: (e: Listed) => void) {
    this.letGo = letGo;
  }

  take(e: Listed): void {
    if (!this.worn || this.worn.has(e)) return;
    this.worn.add(e);
    e.wearers++;
  }

  /** The same textures held once more, by a wearer of its own. */
  again(): PictureHold {
    const hold = new PictureHold(this.letGo);
    for (const e of this.worn ?? []) hold.take(e);
    return hold;
  }

  /** The textures it holds: none once given back. */
  get textures(): THREE.Texture[] {
    return [...(this.worn ?? [])].map((e) => e.texture);
  }

  give(): void {
    const worn = this.worn;
    if (!worn) return;
    this.worn = null;
    for (const e of worn) this.letGo(e);
  }
}

/** What one file was handed, by the texture's index in it, and whether the file is done with: landed, failed or not wanted. */
interface Handed {
  textures: Map<number, THREE.Texture>;
  over: boolean;
}

/** The list (`sharedImages` below is the game's one; a test makes its own). */
export class SharedImages {
  private readonly byContent = new Map<string, Picture>();
  /** The pictures by their sources: a texture on any other source is not the list's, and is never swapped or let go by it. */
  private readonly bySource = new Map<object, Picture>();
  private readonly listed = new Map<THREE.Texture, Listed>();
  private readonly byKey = new Map<string, Listed>();
  private readonly handed = new WeakMap<GLTFParser, Handed>();
  /** Textures files asked for, pictures decoded for them, and the decoded bytes each kind came to (RGBA, no mips; a packed one's blocks). */
  asked = 0;
  decoded = 0;
  askedBytes = 0;
  decodedBytes = 0;
  /** Pictures decoded a second time for a way of drawing none had. */
  again = 0;
  /** Whether a small copy of each picture is kept as its decoded copy goes: on the dev server alone, as the world editor is. */
  small = import.meta.env?.DEV === true;
  /**
   * How sharp a picture stays where its surface runs away from the eye: the most looks the card takes along the slant. One is a
   * smear on a wall seen along a street. The game gives it the ground's own (`World.anisotropy`) before the first model is asked for,
   * and never after: a picture handed out at another number would be a second texture on the card.
   */
  slant = 1;

  /**
   * The GLTFLoader plugin for one file's parser: `loader.register((parser) => sharedImages.plugin(parser))`, after
   * `surfaces.withPlugin`. A file loaded with it is landed (`land`), or turned away where nobody wants it any more; one that
   * fails to load gives back what it was handed by itself.
   */
  plugin(parser: GLTFParser): GLTFLoaderPlugin {
    const parse = parser.parse;
    parser.parse = (onLoad, onError) =>
      parse.call(parser, onLoad, (err) => {
        this.turnAway(parser);
        onError?.(err);
      });
    return new SharedImagePlugin(parser, this);
  }

  /** Whether a texture is on the list, which alone lets it go. */
  owns(t: THREE.Texture): boolean {
    return this.listed.has(t);
  }

  /**
   * What the sharing has done, for the console: `worn` and `wornMB` are the textures on the list and their size on the card with
   * their mips, `cardMB` those of them the card has by now, `wearers` how many times they are held, `savedMB` what the card would
   * hold besides if each wearer had a copy of its own, `openMB` the decoded copies still in the page's memory, `packed` and
   * `packedMB` those of the textures that came packed for the card, and `biggest` the ten kinds that weigh the most, a kind being
   * the slot a texture is worn on, its size and whether it came packed.
   */
  get pictures(): {
    asked: number;
    decoded: number;
    askedMB: number;
    decodedMB: number;
    worn: number;
    wornMB: number;
    cardMB: number;
    wearers: number;
    savedMB: number;
    openMB: number;
    packed: number;
    packedMB: number;
    again: number;
    biggest: { kind: string; worn: number; wearers: number; MB: number }[];
  } {
    let bytes = 0;
    let card = 0;
    let packed = 0;
    let packedOf = 0;
    let wearers = 0;
    let saved = 0;
    const kinds = new Map<string, { kind: string; worn: number; wearers: number; bytes: number }>();
    for (const e of this.listed.values()) {
      const n = textureBytes(e.texture);
      bytes += n;
      if (!e.picture.waiting.has(e.texture)) card += n;
      wearers += e.wearers;
      saved += (e.wearers - 1) * n;
      if (e.picture.packed) {
        packed++;
        packedOf += n;
      }
      const size = e.texture.image as { width?: number; height?: number } | null;
      const kind = `${e.slot}, ${size?.width ?? 0} x ${size?.height ?? 0}${e.picture.packed ? ', packed' : ''}`;
      let k = kinds.get(kind);
      if (!k) kinds.set(kind, (k = { kind, worn: 0, wearers: 0, bytes: 0 }));
      k.worn++;
      k.wearers += e.wearers;
      k.bytes += n;
    }
    let open = 0;
    for (const p of this.bySource.values()) {
      const image = p.source!.data as { width?: number; height?: number } | null;
      if (!p.closed) open += p.packed ? packedBytes(p.packed)! : (image?.width ?? 0) * (image?.height ?? 0) * 4;
    }
    const mb = (n: number): number => Math.round(n / 1048576);
    return {
      asked: this.asked,
      decoded: this.decoded,
      askedMB: mb(this.askedBytes),
      decodedMB: mb(this.decodedBytes),
      worn: this.listed.size,
      wornMB: mb(bytes),
      cardMB: mb(card),
      wearers,
      savedMB: mb(saved),
      openMB: mb(open),
      packed,
      packedMB: mb(packedOf),
      again: this.again,
      biggest: [...kinds.values()]
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 10)
        .map((k) => ({ kind: k.kind, worn: k.worn, wearers: k.wearers, MB: mb(k.bytes) })),
    };
  }

  /** One file's texture: the one decoded picture of its image's bytes, cloned with this file's own sampler and name. */
  async texture(parser: GLTFParser, textureIndex: number, def: TextureDef, src: ImageDef): Promise<THREE.Texture | null> {
    const json = parser.json as ParserJson;
    // A packed picture by the digest its file names it by, or by its bytes where a file names none, and by how sharp it is read.
    const packed = src.mimeType === PACKED_PICTURE;
    const name = packed ? src.extras?.swgPicture?.name : null;
    const { leaveOut } = packedPictures;
    const content = typeof name === 'string' ? name : await pictureKey((await parser.getDependency('bufferView', src.bufferView!)) as ArrayBuffer);
    const key = `${src.mimeType ?? ''}:${content}${packed ? `:${leaveOut}` : ''}`;
    let p = this.byContent.get(key);
    const first = !p;
    if (!p) {
      p = new Picture(key, parser.loadTextureImage(textureIndex, def.source!, packedPictures.loaderFor(parser, def.source!, leaveOut) ?? parser.textureLoader) as Promise<THREE.Texture | null>, leaveOut);
      this.byContent.set(key, p);
    }
    p.loading++;
    const shared = await p.first;
    if (shared && !p.source) {
      p.source = shared.source;
      this.bySource.set(shared.source, p);
      if (packedBytes(shared) !== null) p.packed = shared;
    }
    const handed = this.handedTo(parser);
    if (!shared || handed.over) {
      p.loading--;
      this.settle(p);
      return null;
    }
    const size = packedBytes(shared) ?? pointBytes(shared);
    this.asked++;
    this.askedBytes += size;
    if (first) {
      this.decoded++;
      this.decodedBytes += size;
    }
    // Cloning marks the shared source changed (`Texture.copy`), which a window's WebGL renderer reads as a picture to send up
    // again, so the version is put back.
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
    // The renderer keeps to one look where a file asks for its points hard-edged.
    own.anisotropy = this.slant;
    // A packed picture brings its smaller sizes.
    own.generateMipmaps = !p.packed && own.minFilter !== THREE.NearestFilter && own.minFilter !== THREE.LinearFilter;
    parser.associations.set(own, { textures: textureIndex });
    handed.textures.set(textureIndex, own);
    return own;
  }

  private handedTo(parser: GLTFParser): Handed {
    let handed = this.handed.get(parser);
    if (!handed) this.handed.set(parser, (handed = { textures: new Map(), over: false }));
    return handed;
  }

  /**
   * A file has loaded and is wanted: each of its textures put on the one the list has for the same picture drawn alike, on every
   * material of every scene of it (the lower levels' and the collider-only pieces' too), and held for the file. Called before
   * anything else reads the materials, so a room's copy of a material is made wearing the listed texture, and before anything is
   * drawn, so a texture that gives way was never on the card. `windows` says a window with a renderer of its own may show the
   * file. Answers at once but for a file that needs a picture whose decoded copy has gone, which waits until it is decoded again.
   */
  async land(gltf: Pick<GLTF, 'scene' | 'scenes' | 'parser'>, windows = false): Promise<PictureHold> {
    const hold = new PictureHold(this.letGo);
    const handed = this.handedTo(gltf.parser);
    if (handed.over) return hold;
    handed.over = true;
    const materials = new Set<THREE.Material>();
    for (const root of gltf.scenes?.length ? gltf.scenes : [gltf.scene]) {
      root.traverse((o) => {
        const worn = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(worn)) for (const m of worn) materials.add(m);
        else if (worn) materials.add(worn);
      });
    }
    /** What each texture of the file is worn as, and the pictures whose decoded copy it needs. */
    const as = new Map<THREE.Texture, THREE.Texture>();
    const needed = new Set<Picture>();
    const on = (t: THREE.Texture, slot: string): THREE.Texture => {
      let worn = as.get(t);
      if (!worn) as.set(t, (worn = this.list(t, slot, hold, windows, needed)));
      return worn;
    };
    for (const m of materials) wearThrough(m, on);
    // The file has landed: what it needs of a picture whose decoded copy has gone is asked for again, and it waits for every
    // picture of its own being decoded again, whichever file asked, so nothing of it is ever drawn from an empty one.
    const opening = new Set<Promise<void>>();
    for (const [index, t] of handed.textures) {
      const p = this.bySource.get(t.source)!;
      p.loading--;
      if (p.closed && needed.has(p)) p.opening ??= this.open(p, gltf.parser, index, t.name);
      if (p.opening) opening.add(p.opening);
      else this.settle(p);
    }
    handed.textures.clear();
    if (opening.size) await Promise.all(opening);
    return hold;
  }

  /** A file nobody wants any more, landed or failed: what it was handed given back, and nothing of it listed. */
  turnAway(parser: GLTFParser): void {
    const handed = this.handedTo(parser);
    if (handed.over) return;
    handed.over = true;
    for (const t of handed.textures.values()) {
      const p = this.bySource.get(t.source)!;
      p.loading--;
      this.settle(p);
    }
    handed.textures.clear();
  }

  /**
   * Materials counted as one wearer of the listed textures they wear, whichever files those came in: a row's copy wearing its
   * source's pictures and one lent, a person's finished look, the figure a window draws. What is not the list's is left out.
   */
  hold(...materials: THREE.Material[]): PictureHold {
    const hold = new PictureHold(this.letGo);
    for (const m of materials) {
      wearThrough(m, (t) => {
        const e = this.listed.get(t);
        if (e) hold.take(e);
        return t;
      });
    }
    return hold;
  }

  /**
   * One texture of a landing file, worn on `slot`, held on the list, and the one it is worn as: itself where it is not the list's
   * or is the first of its kind.
   */
  private list(t: THREE.Texture, slot: string, hold: PictureHold, windows: boolean, needed: Set<Picture>): THREE.Texture {
    const p = this.bySource.get(t.source);
    if (!p) return t;
    const key = surfaces.moves(t) ? null : keyOf(t);
    let e = key === null ? this.listed.get(t) : this.byKey.get(key);
    if (!e) {
      e = new Listed(t, p, key, slot);
      this.listed.set(t, e);
      if (key !== null) this.byKey.set(key, e);
      p.listed++;
      p.waiting.add(t);
      t.onUpdate = this.sentUp;
      needed.add(p);
    }
    if (windows) {
      p.windows = true;
      needed.add(p);
    }
    hold.take(e);
    return e.texture;
  }

  /** One wearer of a texture gone, and the texture with the last: off the list and the card. */
  private readonly letGo = (e: Listed): void => {
    if (--e.wearers > 0) return;
    const p = e.picture;
    this.listed.delete(e.texture);
    if (e.key !== null) this.byKey.delete(e.key);
    p.listed--;
    p.waiting.delete(e.texture);
    e.texture.onUpdate = null;
    e.texture.dispose();
    this.settle(p);
  };

  /** Three's word that a listed texture is on the card with its smaller sizes made (`Texture.onUpdate`): an upload's, never a frame's. */
  private readonly sentUp = (t: THREE.Texture): void => {
    t.onUpdate = null;
    const p = this.bySource.get(t.source);
    if (p?.waiting.delete(t)) this.settle(p);
  };

  /**
   * What is left to do for a picture something has just let go of: forgotten, its decoded copy with it, where nothing loads or
   * wears it; else its decoded copy let go if nothing needs it, in a task of its own, off the frame that sent it up, if that still
   * holds then.
   */
  private settle(p: Picture): void {
    if (p.opening) return;
    if (p.listed === 0 && p.loading === 0) {
      if (p.source && !p.closed) this.close(p);
      if (p.source) this.bySource.delete(p.source);
      if (this.byContent.get(p.key) === p) this.byContent.delete(p.key);
    } else if (p.spent) {
      setTimeout(() => {
        if (p.spent) this.close(p);
      }, 0);
    }
  }

  /**
   * A picture's decoded copy let go: its size stays in its place, which the leaf cards read at every draw (`gpuCard.ts`'
   * `mapSizeOf`), and nothing is sent up from it (`dataReady`) until it is decoded again.
   */
  private close(p: Picture): void {
    const source = p.source!;
    const image = source.data as { width: number; height: number; close?(): void };
    if (this.small && p.listed) {
      if (p.packed) smallPictureOf(p.packed);
      else keepSmall(source, image as CanvasImageSource);
    }
    if (p.packed) for (const size of sizesOf(p.packed)) size.data = null;
    source.data = { width: image.width, height: image.height };
    source.dataReady = false;
    p.closed = true;
    image.close?.();
  }

  /**
   * A picture decoded again from a file's own copy of its bytes, into the source every texture of it reads. It has decoded
   * once, so a refusal is the moment's (the browser short of memory) and it is asked for once more; refused twice it is said,
   * and the model stands with that picture blank, on textures no later file is put on: the next to need it asks again.
   */
  private async open(p: Picture, parser: GLTFParser, textureIndex: number, name: string): Promise<void> {
    const source = (parser.json as ParserJson).textures![textureIndex].source!;
    for (let left = 1; p.closed && left >= 0; left--) {
      try {
        const fresh = (await parser.loadImageSource(source, packedPictures.loaderFor(parser, source, p.leaveOut) ?? parser.textureLoader)) as THREE.Texture;
        if (p.packed) sizesOf(p.packed).forEach((size, i) => (size.data = sizesOf(fresh)[i].data));
        p.source!.data = fresh.source.data;
        p.source!.dataReady = true;
        p.closed = false;
        this.again++;
      } catch (err) {
        // Three keeps the refusal as this file's answer for the picture, so it is taken out before asking again.
        delete (parser as unknown as { sourceCache: Record<number, unknown> }).sourceCache[source];
        if (!left) console.warn(`shared images: the picture ${name ? `"${name}"` : `of no name, ${source} in its file,`} would not decode again, and a model wears it blank`, err);
      }
    }
    if (p.closed) {
      for (const t of p.waiting) {
        const e = this.listed.get(t)!;
        if (e.key !== null) this.byKey.delete(e.key);
        e.key = null;
      }
    }
    p.opening = null;
    this.settle(p);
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

/** The game's one list. */
export const sharedImages = new SharedImages();
surfaces.listed = (t) => sharedImages.owns(t);

/**
 * What a wearer made of several files (a pack, a character) holds of the list: taken as each lands, given back together as the
 * wearer goes. A file that lands after that leaves nothing on the list.
 */
export class WornPictures {
  private holds: PictureHold[] | null = [];

  /** One of its files has loaded: `SharedImages.land`, and what it says of `windows`. */
  async land(gltf: Pick<GLTF, 'scene' | 'scenes' | 'parser'>, windows = false): Promise<void> {
    if (!this.holds) {
      sharedImages.turnAway(gltf.parser);
      return;
    }
    const hold = await sharedImages.land(gltf, windows);
    if (this.holds) this.holds.push(hold);
    else hold.give();
  }

  /** The same held once more, by whoever asks. */
  again(): PictureHold[] {
    return (this.holds ?? []).map((h) => h.again());
  }

  /** How many textures it wears, each once, and their size on the card with their mips, sent up yet or not. */
  get tally(): { worn: number; wornMB: number } {
    const all = new Set<THREE.Texture>();
    for (const h of this.holds ?? []) for (const t of h.textures) all.add(t);
    let bytes = 0;
    for (const t of all) bytes += textureBytes(t);
    return { worn: all.size, wornMB: Math.round(bytes / 1048576) };
  }

  /** The wearer goes. A second time does nothing. */
  give(): void {
    const holds = this.holds ?? [];
    this.holds = null;
    for (const h of holds) h.give();
  }
}
