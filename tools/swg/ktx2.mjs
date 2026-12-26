// KTX2, Khronos' container for a picture the graphics card reads as it lies: a header, where each size begins, what the blocks
// are, and the sizes themselves, each squeezed on its own with Zstandard. Only what this converter writes is written and read:
// one flat picture in BC1, BC3, BC5 or BC7 blocks, with all its smaller sizes.
//
// The head is read by the very code the game reads it with (`src/swg/packedBlocks.ts`).
import { constants, zstdCompressSync, zstdDecompressSync } from 'node:zlib';
import { KTX2_HEAD, KTX2_LEVEL, KTX2_MARK, KTX2_NUMBERS, KTX2_ZSTD, blocksBytes, packedHead } from '../../src/swg/packedBlocks.ts';

/** How hard Zstandard tries: past nine it takes several times as long for a hundredth less. */
const EFFORT = 9;

/** Each kind of block described as the container wants it: the colour model, and each line of a block as its first bit, its bits and the channel it holds (15 the alpha). */
const KINDS = {
  bc1: { model: 128, lines: [[0, 64, 1]] },
  bc3: { model: 130, lines: [[0, 64, 15], [64, 64, 0]] },
  bc5: { model: 132, lines: [[0, 64, 0], [64, 64, 1]] },
  bc7: { model: 134, lines: [[0, 128, 0]] },
};

/** The description of the blocks: the container's own basic block, one sample a line. */
function describe(kind, colour) {
  const k = KINDS[kind];
  const size = 24 + 16 * k.lines.length;
  const b = Buffer.alloc(4 + size);
  b.writeUInt32LE(4 + size, 0);
  b.writeUInt16LE(2, 8);
  b.writeUInt16LE(size, 10);
  b[12] = k.model;
  // A colour is in sRGB's own red, green and blue and by its curve; numbers are of no colour space, as the game's unpacked ones are.
  b[13] = colour ? 1 : 0;
  b[14] = colour ? 2 : 1;
  b[16] = 3;
  b[17] = 3;
  b[20] = blocksBytes(4, 4, kind);
  k.lines.forEach(([bit, bits, channel], i) => {
    const o = 28 + i * 16;
    b.writeUInt16LE(bit, o);
    b[o + 2] = bits - 1;
    // An alpha is straight numbers whatever the colours beside it are.
    b[o + 3] = channel === 15 && colour ? channel | 0x10 : channel;
    b.writeUInt32LE(0xffffffff, o + 12);
  });
  return b;
}

/**
 * A picture's sizes, the largest first and each half the one before, down to one point, as a KTX2 file. `kind` is the blocks',
 * `colour` whether the card reads them as sRGB. `squeeze: false` leaves the sizes as they are, each on its own block's boundary.
 */
export function writeKtx2({ width, height, kind, colour, levels, squeeze = true }) {
  const number = KTX2_NUMBERS[kind]?.[colour ? 'colour' : 'data'];
  if (!number) throw new Error(`no ${colour ? 'colour' : 'data'} pictures are written in ${kind}`);
  const about = describe(kind, colour);
  const from = KTX2_HEAD + KTX2_LEVEL * levels.length;
  const head = Buffer.alloc(from);
  head.set(KTX2_MARK);
  head.writeUInt32LE(number, 12);
  head.writeUInt32LE(1, 16);
  head.writeUInt32LE(width, 20);
  head.writeUInt32LE(height, 24);
  head.writeUInt32LE(1, 36);
  head.writeUInt32LE(levels.length, 40);
  head.writeUInt32LE(squeeze ? KTX2_ZSTD : 0, 44);
  head.writeUInt32LE(from, 48);
  head.writeUInt32LE(about.length, 52);
  const parts = [head, about];
  let at = from + about.length;
  const align = squeeze ? 1 : blocksBytes(4, 4, kind);
  // The container puts the smallest size first in the file, so a reader can show something early.
  for (let i = levels.length - 1; i >= 0; i--) {
    const want = blocksBytes(Math.max(1, width >> i), Math.max(1, height >> i), kind);
    if (levels[i].length !== want) throw new Error(`size ${i} of a ${width} x ${height} picture in ${kind} is ${want} bytes, not ${levels[i].length}`);
    const bytes = squeeze ? zstdCompressSync(levels[i], { params: { [constants.ZSTD_c_compressionLevel]: EFFORT } }) : Buffer.from(levels[i]);
    const pad = (align - (at % align)) % align;
    if (pad) parts.push(Buffer.alloc(pad));
    at += pad;
    const o = KTX2_HEAD + i * KTX2_LEVEL;
    head.writeBigUInt64LE(BigInt(at), o);
    head.writeBigUInt64LE(BigInt(bytes.length), o + 8);
    head.writeBigUInt64LE(BigInt(levels[i].length), o + 16);
    parts.push(bytes);
    at += bytes.length;
  }
  return Buffer.concat(parts, at);
}

/**
 * A KTX2 file of this converter's read back: `{ width, height, kind, colour, levels }`, the sizes unsqueezed, the largest first
 * (the first `only` of them where it is given). Throws on any other file.
 */
export function readKtx2(b, only = Infinity) {
  const { width, height, kind, colour, squeezed, levels } = packedHead(b);
  const unsqueezed = levels.slice(0, only).map(({ at, length }) => {
    const bytes = b.subarray(at, at + length);
    return squeezed ? zstdDecompressSync(bytes) : bytes;
  });
  return { width, height, kind, colour, levels: unsqueezed };
}
