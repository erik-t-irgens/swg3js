// The points of a picture a converted model carries, whichever of its two forms it is in: the PNG the world's own commands write, or
// the blocks `pack-pictures` made of it (`packedPicture.mjs`). Every step that reads a model's pictures back asks here (the
// library's little pictures, the scenes' small copies), so a packed world reads as it did before it was packed.
import { KTX2_MARK, raiseNormals, readBlocks } from '../../src/swg/packedBlocks.ts';
import { readKtx2 } from './ktx2.mjs';
import { decodePng } from './png.mjs';

/**
 * `{ width, height, rgba }`, or null for a picture of another form and for one that is damaged. Blocks of a normal map hold two of
 * its three sides, and the third is raised from them as the card's program raises it.
 */
export function readPicture(bytes) {
  if (!KTX2_MARK.every((v, i) => bytes[i] === v)) return decodePng(bytes);
  try {
    const { width, height, kind, levels } = readKtx2(bytes, 1);
    const rgba = readBlocks(levels[0], width, height, kind);
    if (kind === 'bc5') raiseNormals(rgba);
    return { width, height, rgba };
  } catch {
    return null;
  }
}
