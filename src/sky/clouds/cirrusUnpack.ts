// The high clouds' packed pictures made what the card takes: `public/clouds/high/high.bin` (`tools/clouds/packHigh.mjs` writes it,
// `cirrusSheet.ts` says how it is laid out) unpacked into one stretch of bytes a size, every picture of that size one after another, which
// is how an array picture is handed to the card. Half a second's work for a processor, so it is a worker's (`cirrusWorker.ts`), and the
// node test runs the same function. Pure: no three here.

import { HIGH_MIPS, HIGH_SIZE, SHEET_COUNT, bc4BlockInto, highLevelBytes, highPictureBytes, readHighHead, spreadHighBlocks } from './cirrusSheet.ts';

/** The bytes one size of one picture takes as handed to the card: its blocks, or a byte a texel for a card that reads none (`blocks` false). */
export function unpackedLevelBytes(level: number, blocks: boolean): number {
  return blocks ? highLevelBytes(level) : (HIGH_SIZE >> level) ** 2;
}

/** One picture's raw deflate undone, by the browser's own stream (node has it too). */
async function inflated(packed: Uint8Array): Promise<Uint8Array> {
  const way = new Blob([packed as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw' as CompressionFormat));
  return new Uint8Array(await new Response(way).arrayBuffer());
}

/** One size's blocks (`w` a side) as a byte a texel into `out` from `at`, rows from the first. */
function texelsOf(blocks: Uint8Array, from: number, w: number, out: Uint8Array, at: number): void {
  const t = new Uint8Array(16);
  const row = w * 4;
  for (let j = 0; j < w; j++) {
    for (let i = 0; i < w; i++) {
      bc4BlockInto(blocks, from + (j * w + i) * 8, t);
      const o = at + j * 4 * row + i * 4;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) out[o + y * row + x] = t[y * 4 + x];
    }
  }
}

/** The whole file as the card takes it: `HIGH_MIPS` stretches, the largest size first. Throws where the file is not one the game reads by. */
export async function unpackHigh(file: Uint8Array, blocks: boolean): Promise<Uint8Array[]> {
  const head = readHighHead(file);
  const levels = Array.from({ length: HIGH_MIPS }, (_, l) => new Uint8Array(unpackedLevelBytes(l, blocks) * SHEET_COUNT));
  for (let k = 0; k < SHEET_COUNT; k++) {
    const p = head.pictures[k];
    const raw = await inflated(file.subarray(p.at, p.at + p.bytes));
    if (raw.length !== highPictureBytes()) throw new Error(`the high clouds' picture ${k} unpacks to ${raw.length} bytes, not ${highPictureBytes()}`);
    const b = spreadHighBlocks(raw, true);
    for (let l = 0, at = 0; l < HIGH_MIPS; l++) {
      const n = highLevelBytes(l);
      if (blocks) levels[l].set(b.subarray(at, at + n), k * n);
      else texelsOf(b, at, HIGH_SIZE >> (l + 2), levels[l], k * unpackedLevelBytes(l, false));
      at += n;
    }
  }
  return levels;
}
