// One packed picture's file made ready to be sent up: each of its sizes unsqueezed, and turned into points where the card takes no
// blocks. The work `packedPictures.ts` asks for, in its worker (`pictureUnpack.worker.ts`) or, where no worker can be had, on the
// page's own thread.
import { ZSTDDecoder } from 'three/examples/jsm/libs/zstddec.module.js';
import { blocksBytes, packedHead, raiseNormals, readBlocks, type BlockKind } from '../swg/packedBlocks.ts';

/** One size of a picture: its blocks or its points. */
export interface PictureSize {
  data: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
}

/** A picture ready for a texture: the kind of its blocks (null for points, four bytes each), whether it is a colour, and its sizes, the largest first. */
export interface ReadyPicture {
  kind: BlockKind | null;
  colour: boolean;
  sizes: PictureSize[];
}

const zstd = new ZSTDDecoder();

/**
 * A packed picture's file read. `leaveOut` is how many of its largest sizes are left out, never down to one the card's blocks do
 * not take (four points a side at the least); `points` turns the blocks into points, a normal map's height worked out again.
 */
export async function unpackPicture(bytes: Uint8Array, leaveOut: number, points: boolean): Promise<ReadyPicture> {
  const { width, height, kind, colour, squeezed, levels } = packedHead(bytes);
  if (squeezed) await zstd.init();
  let first = 0;
  while (first < leaveOut && Math.min(width, height) >> (first + 1) >= 4) first++;
  const sizes: PictureSize[] = [];
  for (let i = first; i < levels.length; i++) {
    const w = Math.max(1, width >> i);
    const h = Math.max(1, height >> i);
    const level = levels[i];
    const lying = bytes.subarray(level.at, level.at + level.length);
    // A copy either way, so what is handed over is its own and the file's bytes stay whole.
    const blocks = (squeezed ? zstd.decode(lying, level.bytes) : lying.slice()) as Uint8Array<ArrayBuffer>;
    const want = blocksBytes(w, h, kind);
    if (blocks.length !== want) throw new Error(`size ${i} of a packed picture of ${width} x ${height} in ${kind} is ${blocks.length} bytes and should be ${want}`);
    let data = blocks;
    if (points) {
      data = readBlocks(blocks, w, h, kind);
      if (kind === 'bc5') raiseNormals(data);
    }
    sizes.push({ data, width: w, height: h });
  }
  return { kind: points ? null : kind, colour, sizes };
}
