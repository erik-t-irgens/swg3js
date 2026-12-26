// The pictures of a model file that the converter packed for the graphics card (`npm run swg -- pack-pictures`): KTX2 files of
// blocks the card reads as they lie, with every smaller size in them, so nothing is decoded and a picture takes a quarter or an
// eighth of the memory its points would.
//
// Read only where one is there. A file says so picture by picture (`image/ktx2`), so a pack without any, one with nothing else and
// one with both are read alike, and a player whose packs were never packed asks for nothing here: no worker is made and no
// decoder loaded.
//
// **How three takes one.** Its GLTFLoader hands a buffer's bytes straight to a loader that calls itself a KTX2 loader, and
// `loaderFor` answers ours for a packed picture wherever a parser would use its own (`surfaces.ts`' `DirectPicturesPlugin`,
// `sharedImages.ts`): the choice stands in those two places instead of on every loader the game makes. Three's own `KTX2Loader` would
// read these files too, but it unsqueezes on the page's thread, up to several milliseconds a picture, and brings a transcoder of
// half a megabyte for pictures the converter never writes. The unsqueezing here is a worker's.
//
// **A card without the blocks** (`blocks`, which `start.ts` sets from what the device was granted) gets the same pictures as
// points: the worker reads the blocks back, which costs a few seconds of its time at a city and the memory the unpacked pictures
// took, and it is said once in words. The PC and the Mac this game is tried on have them; a phone's card has not.
//
// **The sharpness** (`leaveOut`): the largest sizes of a picture left out as it is read, so they are never on the card at all.
import * as THREE from 'three';
import type { GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { blocksBytes, readBlocks, type BlockKind } from '../swg/packedBlocks.ts';
import type { PictureSize, ReadyPicture } from './pictureUnpack.ts';

/** What a model file calls a packed picture. */
export const PACKED_PICTURE = 'image/ktx2';

/** What a packed picture says of itself beside its bytes (`tools/swg/packpictures.mjs`): `name` is a digest of them. */
export interface PackedImageDef {
  bufferView?: number;
  mimeType?: string;
  extras?: { swgPicture?: { name?: unknown } };
}

const FORMATS: Readonly<Record<BlockKind, THREE.CompressedPixelFormat>> = {
  bc1: THREE.RGBA_S3TC_DXT1_Format,
  bc3: THREE.RGBA_S3TC_DXT5_Format,
  bc5: THREE.RED_GREEN_RGTC2_Format,
  bc7: THREE.RGBA_BPTC_Format,
};
const KIND_OF = new Map<number, BlockKind>((Object.keys(FORMATS) as BlockKind[]).map((k) => [FORMATS[k], k]));

/** The formats three reads a normal map's two sides alone from, and works the height out of them. */
const TWO_CHANNELS = new Set<number>([THREE.RGFormat, THREE.RED_GREEN_RGTC2_Format, THREE.RG11_EAC_Format]);
export const twoChannels = (t: THREE.Texture): boolean => TWO_CHANNELS.has(t.format);

/** A packed picture's sizes, as its textures share them: one whose decoded copy was let go holds its measure and no bytes (`sharedImages.ts`). */
export type HeldSize = Omit<PictureSize, 'data'> & { data: Uint8Array | null };
/** The sizes a texture came with: none for a picture the browser decoded, whose smaller sizes the card makes. */
export const sizesOf = (t: THREE.Texture): HeldSize[] => t.mipmaps as unknown as HeldSize[];

/** Bytes one point of a texture that is no blocks takes on the card. */
export function bytesAPoint(t: THREE.Texture): number {
  const channels = t.format === THREE.RedFormat ? 1 : t.format === THREE.RGFormat ? 2 : 4;
  return channels * (t.type === THREE.FloatType ? 4 : t.type === THREE.HalfFloatType ? 2 : 1);
}

/** Bytes on the card of a texture that came with its smaller sizes, a packed picture's blocks or a render's points, every size of it; null for any other. */
export function packedBytes(t: THREE.Texture): number | null {
  const sizes = sizesOf(t);
  if (!sizes?.length) return null;
  const kind = KIND_OF.get(t.format);
  const point = bytesAPoint(t);
  let n = 0;
  for (const s of sizes) n += kind ? blocksBytes(s.width, s.height, kind) : s.width * s.height * point;
  return n;
}

/** A packed picture's largest size no wider or higher than `side`, as points: null for any other texture (a normal map made in play as its two sides among them), and once its bytes are gone. */
export function packedSmall(t: THREE.Texture, side: number): { width: number; height: number; rgba: Uint8Array<ArrayBuffer> } | null {
  const s = sizesOf(t)?.find((x) => x.width <= side && x.height <= side);
  const kind = KIND_OF.get(t.format);
  if (!s?.data || (!kind && t.format !== THREE.RGBAFormat)) return null;
  return { width: s.width, height: s.height, rgba: kind ? readBlocks(s.data, s.width, s.height, kind) : new Uint8Array(s.data) };
}

interface Asked {
  bytes: ArrayBuffer;
  leaveOut: number;
  points: boolean;
  onLoad: (t: THREE.Texture) => void;
  onError: (err: unknown) => void;
}

export class PackedPictures {
  /** Whether the card takes the blocks. */
  blocks = true;
  /** How many of each picture's largest sizes are left out: none, one (half as sharp) or two (a quarter). For pictures read from now on. */
  leaveOut = 0;
  /** Where the one word on a card without the blocks goes besides the console: the game's message line. */
  tell: ((words: string) => void) | null = null;
  /** Pictures read, and where: in the worker, or on the page's own thread for want of one. */
  read = 0;
  where: 'nowhere yet' | 'worker' | 'here' = 'nowhere yet';
  private told = false;
  private worker: Worker | null | undefined;
  private readonly asked = new Map<number, Asked>();
  private nextId = 1;

  /** The loader for one picture of a parser's file, or null for one that is not packed and is three's to load. */
  loaderFor(parser: GLTFParser, sourceIndex: number, leaveOut = this.leaveOut): THREE.Loader | null {
    const image = (parser.json as { images?: (PackedImageDef | undefined)[] }).images?.[sourceIndex];
    if (image?.mimeType !== PACKED_PICTURE || image.bufferView === undefined) return null;
    const parse = (bytes: ArrayBuffer, onLoad: Asked['onLoad'], onError: Asked['onError']): void => this.ask({ bytes, leaveOut, points: !this.blocks, onLoad, onError });
    return { isKTX2Loader: true, parse } as unknown as THREE.Loader;
  }

  private ask(job: Asked): void {
    if (job.points && !this.told) {
      this.told = true;
      const words = 'This graphics card cannot read packed pictures, so the models\' pictures are unpacked for it: they look the same and take about four times the memory.';
      console.warn(`packed pictures: ${words}`);
      this.tell?.(words);
    }
    const w = this.workerOf();
    if (!w) {
      void this.here(job);
      return;
    }
    const id = this.nextId++;
    this.asked.set(id, job);
    w.postMessage({ id, bytes: job.bytes, leaveOut: job.leaveOut, points: job.points });
  }

  private workerOf(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    this.worker = null;
    if (typeof Worker === 'undefined') {
      console.warn('packed pictures: this browser has no workers; they are read on the main thread, which hitches while they are');
      return null;
    }
    try {
      const w = new Worker(new URL('./pictureUnpack.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<{ id: number; ready?: ReadyPicture; error?: string }>) => {
        const job = this.asked.get(e.data.id);
        if (!job) return;
        this.asked.delete(e.data.id);
        if (e.data.ready) this.made(job, e.data.ready, 'worker');
        else this.failed(job, e.data.error);
      };
      w.onerror = (e) => {
        // Its script did not load, or it died: what it held is read on this thread instead, and all that comes after.
        e.preventDefault?.();
        w.terminate();
        this.worker = null;
        console.warn(`packed pictures: the worker failed (${e.message || 'no message'}); they are read on the main thread, which hitches while they are`);
        const held = [...this.asked.values()];
        this.asked.clear();
        for (const job of held) void this.here(job);
      };
      this.worker = w;
    } catch (err) {
      console.warn('packed pictures: no worker could be made; they are read on the main thread, which hitches while they are', err);
    }
    return this.worker;
  }

  private async here(job: Asked): Promise<void> {
    try {
      const { unpackPicture } = await import('./pictureUnpack.ts');
      this.made(job, await unpackPicture(new Uint8Array(job.bytes), job.leaveOut, job.points), 'here');
    } catch (err) {
      this.failed(job, err);
    }
  }

  /** Three's loader says only that a picture did not load, and a model wears it blank: here is why. */
  private failed(job: Asked, err: unknown): void {
    console.warn('packed pictures: one could not be read:', err);
    job.onError(err);
  }

  /** The texture of a picture made ready; how it is wrapped and filtered is the file's to say, after this. */
  private made(job: Asked, { kind, colour, sizes }: ReadyPicture, where: 'worker' | 'here'): void {
    const { width, height, data } = sizes[0];
    const t = kind ? new THREE.CompressedTexture(sizes, width, height, FORMATS[kind], THREE.UnsignedByteType) : new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
    if (!kind) t.mipmaps = sizes;
    t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    this.read++;
    this.where = where;
    job.onLoad(t);
  }
}

/** The game's one reader of packed pictures. */
export const packedPictures = new PackedPictures();

/** Whether a model file's pictures are on the card as the blocks the converter packed: the file says it was packed, and the card takes them. */
export function packedFile(parser: GLTFParser): boolean {
  return packedPictures.blocks && !!(parser.json as { extras?: { swgPictures?: unknown } } | undefined)?.extras?.swgPictures;
}
