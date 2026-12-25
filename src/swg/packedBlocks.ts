// A packed picture read: the four kinds of block a graphics card takes a picture in, back into points, and the head of the KTX2
// file they come in. The converter writes both (`tools/swg/bcblocks.mjs`, `tools/swg/ktx2.mjs`) and reads them here; the game
// reads the head of every packed picture, and the points only where something wants them (`src/world/packedPictures.ts`).
//
// Pure, and it imports nothing: Node with its types stripped, a worker and the page all call this one file.

export type BlockKind = 'bc1' | 'bc3' | 'bc5' | 'bc7';

/** Bytes a block of four by four points takes, by kind. */
export const BLOCK_BYTES: Readonly<Record<BlockKind, number>> = Object.freeze({ bc1: 8, bc3: 16, bc5: 16, bc7: 16 });

/** Bytes a picture of this size takes in a kind of block. */
export const blocksBytes = (width: number, height: number, kind: BlockKind): number => Math.max(1, (width + 3) >> 2) * Math.max(1, (height + 3) >> 2) * BLOCK_BYTES[kind];

// ---------------------------------------------------------------------------------------------
// The file: a head, where each size lies, what the blocks are, and the sizes, each squeezed on its own.

/** A KTX2 file's first twelve bytes. */
export const KTX2_MARK = Uint8Array.of(0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a);
/** Bytes of its head, and of each size's own line after it. */
export const KTX2_HEAD = 80;
export const KTX2_LEVEL = 24;
/** Zstandard's number in it, the one way its sizes are squeezed. */
export const KTX2_ZSTD = 2;
/** The file's number for each kind of block, as numbers and as a colour in sRGB. */
export const KTX2_NUMBERS: Readonly<Record<BlockKind, { data: number; colour: number | null }>> = Object.freeze({
  bc1: { data: 133, colour: 134 },
  bc3: { data: 137, colour: 138 },
  bc5: { data: 141, colour: null },
  bc7: { data: 145, colour: 146 },
});

/** What a packed picture's file says of itself, its sizes the largest first: where each lies, its bytes there and unsqueezed. */
export interface PackedHead {
  width: number;
  height: number;
  kind: BlockKind;
  colour: boolean;
  squeezed: boolean;
  levels: { at: number; length: number; bytes: number }[];
}

/** The head of a packed picture's file. Throws, in words, on any file the converter does not write. */
export function packedHead(b: Uint8Array): PackedHead {
  if (b.length < KTX2_HEAD || KTX2_MARK.some((v, i) => b[i] !== v)) throw new Error('not a KTX2 file');
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const number = v.getUint32(12, true);
  const kind = (Object.keys(KTX2_NUMBERS) as BlockKind[]).find((k) => KTX2_NUMBERS[k].data === number || KTX2_NUMBERS[k].colour === number);
  if (!kind) throw new Error(`a KTX2 file of format ${number}, which the converter never writes`);
  const scheme = v.getUint32(44, true);
  if (scheme !== KTX2_ZSTD && scheme !== 0) throw new Error(`a KTX2 file squeezed by scheme ${scheme}`);
  const width = v.getUint32(20, true);
  const height = v.getUint32(24, true);
  const count = v.getUint32(40, true);
  if (KTX2_HEAD + count * KTX2_LEVEL > b.length) throw new Error('a KTX2 file cut short');
  const levels: PackedHead['levels'] = [];
  for (let i = 0; i < count; i++) {
    const o = KTX2_HEAD + i * KTX2_LEVEL;
    const level = { at: Number(v.getBigUint64(o, true)), length: Number(v.getBigUint64(o + 8, true)), bytes: Number(v.getBigUint64(o + 16, true)) };
    if (level.at + level.length > b.length) throw new Error('a KTX2 file cut short');
    levels.push(level);
  }
  return { width, height, kind, colour: KTX2_NUMBERS[kind].colour === number, squeezed: scheme === KTX2_ZSTD, levels };
}

// ---------------------------------------------------------------------------------------------
// The blocks. BC4 is eight steps between two values, which BC3 keeps its alpha in and BC5 each of its two channels.

/** The eight values two ends stand for: evenly between them where the first is larger, else six of those and nought and 255. */
export function scalarSteps(a: number, b: number, into: Float64Array): void {
  into[0] = a;
  into[1] = b;
  if (a > b) for (let i = 1; i < 7; i++) into[i + 1] = ((7 - i) * a + i * b) / 7;
  else {
    for (let i = 1; i < 5; i++) into[i + 1] = ((5 - i) * a + i * b) / 5;
    into[6] = 0;
    into[7] = 255;
  }
}

const RP = new Float64Array(8);
/** One channel's block read: sixteen values into `into` from `at`, four apart, to the nearest byte. */
function readScalar(buf: Uint8Array, o: number, into: Uint8Array, at: number): void {
  scalarSteps(buf[o], buf[o + 1], RP);
  let lo = buf[o + 2] | (buf[o + 3] << 8) | (buf[o + 4] << 16);
  let hi = buf[o + 5] | (buf[o + 6] << 8) | (buf[o + 7] << 16);
  for (let i = 0; i < 8; i++) {
    into[at + i * 4] = Math.round(RP[lo & 7]);
    into[at + (i + 8) * 4] = Math.round(RP[hi & 7]);
    lo >>>= 3;
    hi >>>= 3;
  }
}

/** The four colours two of 5, 6 and 5 bits stand for, three numbers each into `into`; `three`: the two and the one between them. */
export function colourSteps(c0: number, c1: number, three: boolean, into: Float64Array): void {
  const r0 = ((c0 >> 11) * 255) / 31;
  const g0 = (((c0 >> 5) & 63) * 255) / 63;
  const b0 = ((c0 & 31) * 255) / 31;
  const r1 = ((c1 >> 11) * 255) / 31;
  const g1 = (((c1 >> 5) & 63) * 255) / 63;
  const b1 = ((c1 & 31) * 255) / 31;
  into[0] = r0;
  into[1] = g0;
  into[2] = b0;
  into[3] = r1;
  into[4] = g1;
  into[5] = b1;
  if (three) {
    into[6] = (r0 + r1) / 2;
    into[7] = (g0 + g1) / 2;
    into[8] = (b0 + b1) / 2;
    return;
  }
  into[6] = (2 * r0 + r1) / 3;
  into[7] = (2 * g0 + g1) / 3;
  into[8] = (2 * b0 + b1) / 3;
  into[9] = (r0 + 2 * r1) / 3;
  into[10] = (g0 + 2 * g1) / 3;
  into[11] = (b0 + 2 * b1) / 3;
}

const RC = new Float64Array(12);
/** A BC1 or BC3 colour block read into sixteen RGBA points; `four`: always four colours, as BC3 reads it. Alpha is written only where BC1 says it. */
function readColour(buf: Uint8Array, o: number, into: Uint8Array, four: boolean): void {
  const c0 = buf[o] | (buf[o + 1] << 8);
  const c1 = buf[o + 2] | (buf[o + 3] << 8);
  const three = !four && c0 <= c1;
  colourSteps(c0, c1, three, RC);
  for (let i = 0; i < 16; i++) {
    const s = (buf[o + 4 + (i >> 2)] >> ((i & 3) * 2)) & 3;
    const clear = three && s === 3;
    for (let c = 0; c < 3; c++) into[i * 4 + c] = clear ? 0 : Math.round(RC[s * 3 + c]);
    if (!four) into[i * 4 + 3] = clear ? 0 : 255;
  }
}

/** How far along its line each step of two, three and four bits lies, in 64ths. */
export const W2 = Float64Array.of(0, 21, 43, 64);
export const W3 = Float64Array.of(0, 9, 18, 27, 37, 46, 55, 64);
export const W4 = Float64Array.of(0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64);
const STEPS = [W2, W2, W2, W3, W4];

/** The 64 ways the format splits a block's sixteen points in two groups: a bit a point, the first point the lowest. */
export const SPLITS = Uint16Array.from(
  (
    'cccc 8888 eeee ecc8 c880 feec fec8 ec80 c800 ffec fe80 e800 ffe8 ff00 fff0 f000 f710 008e 7100 08ce 008c 7310 3100 8cce 088c 3110 6666 366c 17e8 0ff0 718e 399c ' +
    'aaaa f0f0 5a5a 33cc 3c3c 55aa 9696 a55a 73ce 13c8 324c 3bdc 6996 c33c 9966 0660 0272 04e4 4e40 2720 c936 936c 39c6 639c 9336 9cc6 817e e718 ccf0 0fcc 7744 ee22'
  ).split(' ').map((h) => parseInt(h, 16)),
);
/** The point of each split's second group whose step is written a bit short (the first group's is always the first point). */
export const SPLIT_ANCHOR = Uint8Array.of(
  15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 2, 8, 2, 2, 8, 8, 15, 2, 8, 2, 2, 8, 8, 2, 2,
  15, 15, 6, 8, 2, 8, 15, 15, 2, 8, 2, 2, 2, 15, 15, 6, 6, 2, 6, 8, 15, 15, 2, 2, 15, 15, 15, 15, 15, 2, 2, 15,
);

/** A value of `bits` bits as the byte it stands for. */
export const widen = (v: number, bits: number): number => (bits >= 8 ? v : (v << (8 - bits)) | (v >> (2 * bits - 8)));

/** BC7's layouts the converter writes, by number: bits of the split, a colour's and an alpha's end, how many share a last bit, bits of a step and of the steps apart. */
const LAYOUT: Readonly<Record<number, { split: number; colour: number; alpha: number; last: number; steps: number; other: number }>> = {
  1: { split: 6, colour: 6, alpha: 0, last: 1, steps: 3, other: 0 },
  3: { split: 6, colour: 7, alpha: 0, last: 2, steps: 2, other: 0 },
  4: { split: 0, colour: 5, alpha: 6, last: 0, steps: 2, other: 3 },
  5: { split: 0, colour: 7, alpha: 8, last: 0, steps: 2, other: 2 },
  6: { split: 0, colour: 7, alpha: 7, last: 2, steps: 4, other: 0 },
  7: { split: 6, colour: 5, alpha: 5, last: 2, steps: 2, other: 0 },
};

/** The block being read: its first byte and how many bits of it are behind; its up to four ends, its steps and the steps apart. */
let blockAt = 0;
let bitsRead = 0;
const ENDS = new Int32Array(16);
const LAST = new Int32Array(4);
const STEP = new Uint8Array(16);
const APART = new Uint8Array(16);

/** The next `n` bits, eight at the most. */
function take(buf: Uint8Array, n: number): number {
  const at = blockAt + (bitsRead >> 3);
  const from = bitsRead & 7;
  bitsRead += n;
  const v = from + n > 8 ? buf[at] | (buf[at + 1] << 8) : buf[at];
  return (v >> from) & ((1 << n) - 1);
}

/** A BC7 block read into sixteen RGBA points, by the format's own layout: every kind of block the converter writes, and no other. */
function readBc7(buf: Uint8Array, o: number, into: Uint8Array): void {
  let mode = 0;
  while (mode < 8 && !((buf[o] >> mode) & 1)) mode++;
  const L = LAYOUT[mode];
  if (!L) throw new Error(`a BC7 block of layout ${mode}, which the converter never writes`);
  blockAt = o;
  bitsRead = mode + 1;
  const split = L.split ? take(buf, 6) : 0;
  const turn = mode === 4 || mode === 5 ? take(buf, 2) : 0;
  const swapped = mode === 4 && take(buf, 1) === 1;
  const ends = L.split ? 4 : 2;
  const channels = L.alpha ? 4 : 3;
  for (let c = 0; c < channels; c++) for (let e = 0; e < ends; e++) ENDS[e * 4 + c] = take(buf, c < 3 ? L.colour : L.alpha);
  if (L.last === 2) for (let e = 0; e < ends; e++) LAST[e] = take(buf, 1);
  else if (L.last === 1) for (let e = 0; e < ends; e += 2) LAST[e] = LAST[e + 1] = take(buf, 1);
  for (let e = 0; e < ends; e++) {
    for (let c = 0; c < channels; c++) {
      const bits = c < 3 ? L.colour : L.alpha;
      ENDS[e * 4 + c] = L.last ? widen(ENDS[e * 4 + c] * 2 + LAST[e], bits + 1) : widen(ENDS[e * 4 + c], bits);
    }
    if (channels === 3) ENDS[e * 4 + 3] = 255;
  }
  const anchor = L.split ? SPLIT_ANCHOR[split] : 0;
  for (let i = 0; i < 16; i++) STEP[i] = take(buf, i === 0 || i === anchor ? L.steps - 1 : L.steps);
  if (L.other) for (let i = 0; i < 16; i++) APART[i] = take(buf, i === 0 ? L.other - 1 : L.other);
  const groups = L.split ? SPLITS[split] : 0;
  const along = STEPS[L.steps];
  const alongApart = STEPS[L.other];
  for (let i = 0; i < 16; i++) {
    const a = ((groups >> i) & 1) * 8;
    const cw = swapped ? alongApart[APART[i]] : along[STEP[i]];
    const aw = L.other ? (swapped ? along[STEP[i]] : alongApart[APART[i]]) : cw;
    for (let c = 0; c < 4; c++) {
      const w = c < 3 ? cw : aw;
      into[i * 4 + c] = ((64 - w) * ENDS[a + c] + w * ENDS[a + 4 + c] + 32) >> 6;
    }
    if (turn) {
      const t = into[i * 4 + turn - 1];
      into[i * 4 + turn - 1] = into[i * 4 + 3];
      into[i * 4 + 3] = t;
    }
  }
}

const READ = new Uint8Array(64);
/** Blocks read back into an RGBA picture. BC5's two channels come back as red and green, with blue nought and alpha 255. */
export function readBlocks(buf: Uint8Array, width: number, height: number, kind: BlockKind, start = 0): Uint8Array<ArrayBuffer> {
  const step = BLOCK_BYTES[kind];
  if (!step) throw new Error(`no such kind of block: ${kind}`);
  if (buf.length - start < blocksBytes(width, height, kind)) throw new Error(`${width} x ${height} in ${kind} is ${blocksBytes(width, height, kind)} bytes, and ${buf.length - start} are there`);
  const out = new Uint8Array(width * height * 4);
  let o = start;
  for (let by = 0; by < height; by += 4) {
    for (let bx = 0; bx < width; bx += 4, o += step) {
      if (kind === 'bc7') readBc7(buf, o, READ);
      else if (kind === 'bc1') readColour(buf, o, READ, false);
      else if (kind === 'bc3') {
        readColour(buf, o + 8, READ, true);
        readScalar(buf, o, READ, 3);
      } else {
        readScalar(buf, o, READ, 0);
        readScalar(buf, o + 8, READ, 1);
        for (let i = 0; i < 16; i++) {
          READ[i * 4 + 2] = 0;
          READ[i * 4 + 3] = 255;
        }
      }
      for (let y = 0; y < 4 && by + y < height; y++) {
        for (let x = 0; x < 4 && bx + x < width; x++) {
          const p = ((by + y) * width + bx + x) * 4;
          const q = (y * 4 + x) * 4;
          out[p] = READ[q];
          out[p + 1] = READ[q + 1];
          out[p + 2] = READ[q + 2];
          out[p + 3] = READ[q + 3];
        }
      }
    }
  }
  return out;
}

/** The height of a normal map's points worked out of its two sides, into the blue (`readBlocks` of a BC5 leaves it nought): the picture an unpacked one is. */
export function raiseNormals(rgba: Uint8Array): void {
  for (let i = 0; i < rgba.length; i += 4) {
    const x = rgba[i] / 127.5 - 1;
    const y = rgba[i + 1] / 127.5 - 1;
    rgba[i + 2] = Math.round((Math.sqrt(Math.max(0, 1 - x * x - y * y)) + 1) * 127.5);
  }
}
