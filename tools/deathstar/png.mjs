// The PNG reading and writing the Death Star importer needs, with Node's zlib alone: a reader for the bought maps (8 or 16
// bits, grey, grey with alpha, RGB or RGBA, any of the five row filters, not interlaced) and a writer whose rows each take the
// filter that packs them smallest (the converter's own writer, `tools/swg/png.mjs`, writes every row unfiltered, which is
// fine for its small pictures and doubles the size of a 2048 square normal map). Same pixels in, same bytes out: the choice
// of filter is a fixed rule and deflate's output is a pure function of its input and level.
import { deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])));
  return Buffer.concat([head, data, crc]);
}

/** Channels a colour type carries: grey, RGB, grey and alpha, RGBA. */
const CHANNELS = { 0: 1, 2: 3, 4: 2, 6: 4 };

/**
 * A PNG read whole: `{ width, height, channels, data }`, `data` one byte a channel (a 16-bit file keeps its high byte), rows
 * from the top. Throws on anything else (a palette, interlacing, a damaged file), naming what it met.
 */
export function readPng(buf, name = 'png') {
  if (buf.length < 33 || !buf.subarray(0, 8).equals(SIGNATURE)) throw new Error(`${name}: not a PNG`);
  let o = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let colour = -1;
  let interlace = 0;
  const idat = [];
  while (o + 8 <= buf.length) {
    const len = buf.readUInt32BE(o);
    const type = buf.toString('latin1', o + 4, o + 8);
    const data = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      colour = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    o += 12 + len;
  }
  const channels = CHANNELS[colour];
  if (!channels || (depth !== 8 && depth !== 16) || interlace !== 0) throw new Error(`${name}: a PNG of colour type ${colour}, ${depth} bits${interlace ? ', interlaced' : ''} is not read`);
  const bpp = (channels * depth) / 8;
  const stride = width * bpp;
  const raw = inflateSync(Buffer.concat(idat), { maxOutputLength: (stride + 1) * height + 16 });
  if (raw.length < (stride + 1) * height) throw new Error(`${name}: its picture data is short`);
  const rows = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    const prev = dst - stride;
    switch (filter) {
      case 0:
        rows.set(raw.subarray(src, src + stride), dst);
        break;
      case 1:
        for (let x = 0; x < stride; x++) rows[dst + x] = (raw[src + x] + (x >= bpp ? rows[dst + x - bpp] : 0)) & 255;
        break;
      case 2:
        for (let x = 0; x < stride; x++) rows[dst + x] = (raw[src + x] + (y > 0 ? rows[prev + x] : 0)) & 255;
        break;
      case 3:
        for (let x = 0; x < stride; x++) rows[dst + x] = (raw[src + x] + (((x >= bpp ? rows[dst + x - bpp] : 0) + (y > 0 ? rows[prev + x] : 0)) >> 1)) & 255;
        break;
      case 4:
        for (let x = 0; x < stride; x++) {
          const a = x >= bpp ? rows[dst + x - bpp] : 0;
          const b = y > 0 ? rows[prev + x] : 0;
          const c = y > 0 && x >= bpp ? rows[prev + x - bpp] : 0;
          const p = a + b - c;
          const pa = p > a ? p - a : a - p;
          const pb = p > b ? p - b : b - p;
          const pc = p > c ? p - c : c - p;
          rows[dst + x] = (raw[src + x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
        }
        break;
      default:
        throw new Error(`${name}: row ${y} has filter ${filter}`);
    }
  }
  if (depth === 8) return { width, height, channels, data: rows };
  // 16 bits: the high byte of each sample
  const data = new Uint8Array(width * height * channels);
  for (let i = 0; i < data.length; i++) data[i] = rows[2 * i];
  return { width, height, channels, data };
}

/**
 * Pixels written as an 8-bit PNG of `channels` (1 grey, 2 grey and alpha, 3 RGB, 4 RGBA): each row filtered by whichever of
 * the five filters leaves the smallest sum of its bytes taken as signed (the usual rule), deflated at level 9.
 */
export function writePng(width, height, channels, data) {
  const colour = { 1: 0, 2: 4, 3: 2, 4: 6 }[channels];
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = colour;
  const bpp = channels;
  const stride = width * bpp;
  const out = Buffer.alloc((stride + 1) * height);
  const trial = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    const prev = row - stride;
    let best = -1;
    let bestSum = Infinity;
    for (let f = 0; f < 5; f++) {
      let sum = 0;
      for (let x = 0; x < stride; x++) {
        const v = data[row + x];
        const a = x >= bpp ? data[row + x - bpp] : 0;
        const b = y > 0 ? data[prev + x] : 0;
        const c = y > 0 && x >= bpp ? data[prev + x - bpp] : 0;
        let pred = 0;
        if (f === 1) pred = a;
        else if (f === 2) pred = b;
        else if (f === 3) pred = (a + b) >> 1;
        else if (f === 4) {
          const p = a + b - c;
          const pa = p > a ? p - a : a - p;
          const pb = p > b ? p - b : b - p;
          const pc = p > c ? p - c : c - p;
          pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        }
        const d = (v - pred) & 255;
        trial[x] = d;
        sum += d < 128 ? d : 256 - d;
        if (sum >= bestSum) break;
      }
      if (sum < bestSum) {
        bestSum = sum;
        best = f;
        out[y * (stride + 1)] = f;
        out.set(trial, y * (stride + 1) + 1);
      }
    }
    // (a filter abandoned early left `trial` part-written; the kept row was copied whole when it won)
    if (best < 0) out[y * (stride + 1)] = 0;
  }
  return Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(out, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
