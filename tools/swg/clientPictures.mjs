// Which of the client's own picture files a converted picture is, told by its points and never by its name.
//
// A picture the converter wrote as it stood in the client's archives need not be packed anew: the client's file holds it in the
// very blocks the graphics card reads. But a name proves nothing. A picture may carry its original's name and be a smaller copy
// of it, or another version of the file; and the same picture may lie in the archives under a name no model gives. So every
// DXT1 and DXT5 file is known by a few of its blocks' points (`markOf`), and one whose mark agrees is unpacked whole and
// compared point for point before its blocks are taken.
//
// The points are worked out exactly as the converter's own reader does (`dds.mjs`, which rounds down), since it is that reader's
// output that is compared.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { BLOCK_BYTES, blocksBytes } from '../../src/swg/packedBlocks.ts';
import { putInPlace } from './pictureRecord.mjs';

/** How many blocks of a picture its mark is made of, spread evenly over it. */
const MARKED = 8;
const HEAD = 128;

const FIVE = new Float64Array(32);
const SIX = new Float64Array(64);
for (let i = 0; i < 32; i++) FIVE[i] = (i * 255) / 31;
for (let i = 0; i < 64; i++) SIX[i] = (i * 255) / 63;

/** What a file of the client's is, if it is one flat DXT1 or DXT5 picture whose sides the card's blocks take: `{ width, height, kind }`. */
export function clientPicture(b) {
  if (!b || b.length < HEAD || b.readUInt32LE(0) !== 0x20534444) return null;
  if (b.readUInt32LE(112) & 0x200200 || !(b.readUInt32LE(80) & 4)) return null;
  const code = b.toString('latin1', 84, 88);
  const kind = code === 'DXT1' ? 'bc1' : code === 'DXT5' ? 'bc3' : null;
  const height = b.readUInt32LE(12);
  const width = b.readUInt32LE(16);
  if (!kind || !width || !height || width % 4 || height % 4 || b.length < HEAD + blocksBytes(width, height, kind)) return null;
  return { width, height, kind };
}

/** The largest size's blocks of such a file. */
export const clientBlocks = (b, p) => b.subarray(HEAD, HEAD + blocksBytes(p.width, p.height, p.kind));

const R = new Uint8Array(4);
const G = new Uint8Array(4);
const B = new Uint8Array(4);
const A = new Uint8Array(16);
const ramp = new Uint8Array(8);

/** One block's sixteen points as `dds.mjs` works them out, written into `out` with `row` bytes from one line of points to the next. */
function blockPoints(b, o, kind, out, q, row) {
  let c = o;
  if (kind === 'bc3') {
    c = o + 8;
    const a0 = b[o];
    const a1 = b[o + 1];
    ramp[0] = a0;
    ramp[1] = a1;
    if (a0 > a1) for (let i = 1; i < 7; i++) ramp[i + 1] = ((7 - i) * a0 + i * a1) / 7;
    else {
      for (let i = 1; i < 5; i++) ramp[i + 1] = ((5 - i) * a0 + i * a1) / 5;
      ramp[6] = 0;
      ramp[7] = 255;
    }
    let lo = b[o + 2] | (b[o + 3] << 8) | (b[o + 4] << 16);
    let hi = b[o + 5] | (b[o + 6] << 8) | (b[o + 7] << 16);
    for (let i = 0; i < 8; i++) {
      A[i] = ramp[lo & 7];
      A[i + 8] = ramp[hi & 7];
      lo >>= 3;
      hi >>= 3;
    }
  } else A.fill(255);
  const c0 = b[c] | (b[c + 1] << 8);
  const c1 = b[c + 2] | (b[c + 3] << 8);
  const r0 = FIVE[c0 >> 11];
  const g0 = SIX[(c0 >> 5) & 63];
  const b0 = FIVE[c0 & 31];
  const r1 = FIVE[c1 >> 11];
  const g1 = SIX[(c1 >> 5) & 63];
  const b1 = FIVE[c1 & 31];
  R[0] = r0;
  G[0] = g0;
  B[0] = b0;
  R[1] = r1;
  G[1] = g1;
  B[1] = b1;
  const clear = kind === 'bc1' && c0 <= c1;
  if (clear) {
    R[2] = (r0 + r1) / 2;
    G[2] = (g0 + g1) / 2;
    B[2] = (b0 + b1) / 2;
    R[3] = G[3] = B[3] = 0;
  } else {
    R[2] = (2 * r0 + r1) / 3;
    G[2] = (2 * g0 + g1) / 3;
    B[2] = (2 * b0 + b1) / 3;
    R[3] = (r0 + 2 * r1) / 3;
    G[3] = (g0 + 2 * g1) / 3;
    B[3] = (b0 + 2 * b1) / 3;
  }
  for (let y = 0; y < 4; y++) {
    let bits = b[c + 4 + y];
    let p = q + y * row;
    for (let x = 0; x < 4; x++, bits >>= 2, p += 4) {
      const k = bits & 3;
      out[p] = R[k];
      out[p + 1] = G[k];
      out[p + 2] = B[k];
      out[p + 3] = clear && k === 3 ? 0 : A[y * 4 + x];
    }
  }
}

const strip = Buffer.alloc(MARKED * 64);
/** The blocks a mark is made of: their numbers, spread over the picture. */
const marked = (count, i) => Math.floor((i * (count - 1)) / (MARKED - 1));
const seal = (width, height) => `${width}x${height}:${createHash('sha1').update(strip).digest('base64').slice(0, 12)}`;

/** The mark of one of the client's files, by the points its blocks stand for. */
function markOfFile(b, p) {
  const step = BLOCK_BYTES[p.kind];
  const count = blocksBytes(p.width, p.height, p.kind) / step;
  for (let i = 0; i < MARKED; i++) blockPoints(b, HEAD + marked(count, i) * step, p.kind, strip, i * 64, 16);
  return seal(p.width, p.height);
}

/** The mark of an RGBA picture, by the same points. */
export function markOf(rgba, width, height) {
  const across = width >> 2;
  const count = across * (height >> 2);
  for (let i = 0; i < MARKED; i++) {
    const n = marked(count, i);
    const x = (n % across) * 4;
    const y = Math.floor(n / across) * 4;
    for (let r = 0; r < 4; r++) for (let k = 0; k < 16; k++) strip[i * 64 + r * 16 + k] = rgba[((y + r) * width + x) * 4 + k];
  }
  return seal(width, height);
}

const line = Buffer.alloc(4096 * 16);
/** Whether a file of the client's is this picture, every point of it. */
export function samePoints(b, p, rgba, width, height) {
  if (p.width !== width || p.height !== height || width > 4096) return false;
  const step = BLOCK_BYTES[p.kind];
  const row = width * 4;
  const theirs = Buffer.from(rgba.buffer, rgba.byteOffset, rgba.length);
  let o = HEAD;
  for (let y = 0; y < height; y += 4) {
    for (let x = 0; x < width; x += 4, o += step) blockPoints(b, o, p.kind, line, x * 4, row);
    if (line.compare(theirs, y * row, (y + 4) * row, 0, 4 * row) !== 0) return false;
  }
  return true;
}

/**
 * The marks of every such file in the archives: `{ [mark]: [path, ...] }`. Read once for an install and kept in `keep` under the
 * archives' own `key`, since it opens every picture file the client has. Those that would not be read out of the archives are kept
 * by name (`unread`) and tried again by every run, so one bad moment does not cost a picture its own blocks for good.
 */
export function clientMarks(vfs, { keep = null, key = null, log = () => {} } = {}) {
  let had = null;
  if (keep && key && existsSync(keep)) {
    try {
      had = JSON.parse(readFileSync(keep, 'utf8'));
    } catch {
      // Cut short by a run that was stopped: read again below.
    }
    if (had?.key !== key) had = null;
  }
  const t0 = Date.now();
  const marks = had?.marks ?? {};
  const unread = [];
  let files = 0;
  for (const name of had?.unread ?? vfs.list('.dds')) {
    let b;
    try {
      b = vfs.read(name);
    } catch {
      unread.push(name);
      continue;
    }
    const p = clientPicture(b);
    if (!p) continue;
    (marks[markOfFile(b, p)] ??= []).push(name);
    files++;
  }
  if (!had) log(`the client's own pictures: ${files} whose blocks the card reads as they are, looked through in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (unread.length) log(`${unread.length} of the client's picture files would not be read out of the archives, so a picture that is one of them is written anew: ${unread.slice(0, 3).join(', ')}${unread.length > 3 ? ', ...' : ''}`);
  if (keep && key && unread.length !== had?.unread?.length) {
    writeFileSync(`${keep}.part`, JSON.stringify({ key, marks, unread }));
    putInPlace(`${keep}.part`, keep);
  }
  return marks;
}
