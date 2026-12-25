// One picture made ready for the graphics card: its blocks, by what the models do with it, and every smaller size, in a KTX2 file.
//
// Three uses, and what each is kept in:
//
//   colour   a surface's colour, its glow, a detail layer, a flip-book's frame. Read as sRGB. The client's own blocks where the
//            picture is one of its DXT1 or DXT5 files point for point, else BC7. A DXT1 with clear points is written anew: its
//            blocks hold a point as clear or not and nothing between, and a smaller size of a cut-out is mostly between.
//   data     the shine and the mirror, or an alpha written as grey: numbers, read as they are. BC7.
//   normal   BC5: the two sides of the slope, whose height the game works out again. One form for every normal map, since the game
//            builds one program for materials that differ in nothing but the kind of picture they wear.
//
// **The smaller sizes are made as the card makes them from a picture handed over as it is** (three's `generateMipmaps`): each
// point the mean of four of the size above it, a colour's in linear light, rounded to a byte at every size. So a wall far away
// looks as it does from the unpacked picture. The client's own smaller sizes are not used: they grow darker and lose leaves.
//
// Pure but for the squeezing: nothing is read or written here, so a test hands it pictures it drew itself.
import { createHash } from 'node:crypto';
import { blocksBytes } from '../../src/swg/packedBlocks.ts';
import { writeBlocks } from './bcblocks.mjs';
import { writeKtx2 } from './ktx2.mjs';

/** The uses, by name. */
export const PICTURE_USES = Object.freeze(['colour', 'data', 'normal']);

const LIGHT = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LIGHT[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
/** sRGB's byte for a linear light, by its 65,536th: twenty steps of it to the darkest byte's one. */
const SHOWN = new Uint8Array(65537);
for (let i = 0; i <= 65536; i++) {
  const l = i / 65536;
  SHOWN[i] = Math.round((l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055) * 255);
}

/** The next smaller size of an RGBA picture; `colour` averages its red, green and blue in linear light. */
export function halfSize(rgba, width, height, colour) {
  const w = width > 1 ? width >> 1 : 1;
  const h = height > 1 ? height >> 1 : 1;
  const out = new Uint8Array(w * h * 4);
  const right = width > 1 ? 4 : 0;
  const down = height > 1 ? width * 4 : 0;
  let q = 0;
  for (let y = 0; y < h; y++) {
    let p = (height > 1 ? y * 2 : y) * width * 4;
    for (let x = 0; x < w; x++, p += 8, q += 4) {
      const a = p + right;
      const b = p + down;
      const c = b + right;
      if (colour) for (let k = 0; k < 3; k++) out[q + k] = SHOWN[Math.round((LIGHT[rgba[p + k]] + LIGHT[rgba[a + k]] + LIGHT[rgba[b + k]] + LIGHT[rgba[c + k]]) * 16384)];
      else for (let k = 0; k < 3; k++) out[q + k] = (rgba[p + k] + rgba[a + k] + rgba[b + k] + rgba[c + k] + 2) >> 2;
      out[q + 3] = (rgba[p + 3] + rgba[a + 3] + rgba[b + 3] + rgba[c + 3] + 2) >> 2;
    }
  }
  return { width: w, height: h, rgba: out };
}

/** A picture with all its smaller sizes, as the card would make them: `[{ width, height, rgba }]`, the picture itself first. */
export function allSizes(rgba, width, height, colour) {
  const out = [{ width, height, rgba }];
  while (width > 1 || height > 1) {
    const next = halfSize(rgba, width, height, colour);
    out.push(next);
    ({ width, height, rgba } = next);
  }
  return out;
}

/**
 * One size of a normal map as the two sides of its slope, for the block writer: `{ sides, inward }`, red and green of four, in
 * bytes but not rounded to them. The game makes what it reads a whole step long before it lights with it, and works the height
 * out of the two sides, so they are taken from the whole step: a mean of unlike normals is short, and its sides kept short would
 * lie flatter. A normal that points into the surface is laid along it, the nearest this form can hold; `inward` counts them.
 */
export function slopeOf(rgba) {
  const sides = new Float32Array(rgba.length);
  let inward = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const x = rgba[i] / 127.5 - 1;
    const y = rgba[i + 1] / 127.5 - 1;
    let z = rgba[i + 2] / 127.5 - 1;
    // Half a level under nought is nought, which a byte cannot say.
    if (z < 0) {
      if (rgba[i + 2] < 127) inward++;
      z = 0;
    }
    const len = Math.sqrt(x * x + y * y + z * z);
    const whole = len > 1e-6 ? 127.5 / len : 0;
    sides[i] = 127.5 + x * whole;
    sides[i + 1] = 127.5 + y * whole;
    sides[i + 3] = 255;
  }
  return { sides, inward };
}

/** Whether every point of an RGBA picture is opaque. */
export function opaque(rgba) {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] !== 255) return false;
  return true;
}

/** Whether the card's blocks take a picture of this size: whole blocks at its largest, and a power of two so every half is even. */
export const fitsBlocks = (width, height) => width % 4 === 0 && height % 4 === 0 && (width & (width - 1)) === 0 && (height & (height - 1)) === 0;

/**
 * A picture packed: `{ bytes, kind, colour, passed, inward, levels }`, the last its sizes as blocks, not yet squeezed. `use` is
 * one of `PICTURE_USES`; `client` the client's own blocks for the largest size where it has them, `{ kind, blocks }`.
 */
export function packPicture({ rgba, width, height, use, client = null }) {
  if (!fitsBlocks(width, height)) throw new Error(`the card's blocks do not take ${width} x ${height}`);
  if (!PICTURE_USES.includes(use)) throw new Error(`no such use of a picture: ${use}`);
  const colour = use === 'colour';
  const kind = client ? client.kind : use === 'normal' ? 'bc5' : 'bc7';
  if (client && client.blocks.length !== blocksBytes(width, height, kind)) throw new Error('blocks of another size than the picture');
  let inward = 0;
  const levels = allSizes(rgba, width, height, colour).map((s, i) => {
    if (!i && client) return client.blocks;
    if (use !== 'normal') return writeBlocks(s.rgba, s.width, s.height, kind);
    const slope = slopeOf(s.rgba);
    if (!i) inward = slope.inward;
    return writeBlocks(slope.sides, s.width, s.height, kind);
  });
  return { bytes: writeKtx2({ width, height, kind, colour, levels }), kind, colour, passed: !!client, inward, levels };
}

/** What the game knows a packed picture by, in the place of a digest of its bytes made in play: the same bytes, the same name. */
export const pictureName = (bytes) => createHash('sha1').update(bytes).digest('hex').slice(0, 24);
