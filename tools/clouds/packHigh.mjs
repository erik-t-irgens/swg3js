// The high clouds' pictures packed for the game: `node tools/clouds/packHigh.mjs FOLDER [OUT]` reads seven square pictures of ice depth
// (`SHEET_SHAPES`' names, FOLDER/plain.png and so on: grey, 8 or 16 bits, or any channel of a colour one by `name=file.png:1`) and
// writes `high.bin` (public/clouds/high/ unless OUT is given), the file `cirrusSheet.ts`' `readHighHead` reads. A developer's tool: run once
// when a picture changes, and the file it writes is committed, so no player needs it.
//
// A picture holds the square root of its depth over `--depth` (4, the bakes' own). The packed one holds the square root over the
// picture's own peak (`SHEET_PEAK`), so each uses the whole range of its eight bits: over one depth for all, the veil, a thirteenth
// as deep as the knots, would have fewer than fifty steps. Each smaller size averages the DEPTH, never the stored root (the average of
// roots is the root of less ice, and the far sky would thin). Then BC4: four bits a texel in blocks of 4 x 4, the card's own form for one
// channel.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { HIGH_HEAD, HIGH_MIPS, HIGH_SIZE, SHEET_PEAK, SHEET_SEEN, SHEET_SHAPES, bc4BlockInto, highLevelBytes, highPictureBytes, readHighHead, spreadHighBlocks } from '../../src/sky/clouds/cirrusSheet.ts';

/** A PNG's rows as numbers 0 to 1 of one channel: grey, grey and alpha, RGB or RGBA, 8 or 16 bits, no interlace, no palette. */
export function readChannel(file, channel = 0) {
  const b = fs.readFileSync(file);
  let o = 8, w = 0, h = 0, kind = 0, bits = 0;
  const parts = [];
  while (o < b.length) {
    const len = b.readUInt32BE(o), type = b.toString('latin1', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bits = d[8]; kind = d[9]; if (d[12]) throw new Error(`${file}: interlaced`); }
    else if (type === 'IDAT') parts.push(d);
    else if (type === 'IEND') break;
    o += 12 + len;
  }
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[kind];
  if (!channels || (bits !== 8 && bits !== 16)) throw new Error(`${file}: colour type ${kind} at ${bits} bits is not read`);
  if (channel >= channels) throw new Error(`${file}: has ${channels} channels, asked for ${channel}`);
  const bytes = bits / 8, bpp = channels * bytes, stride = w * bpp;
  const raw = zlib.inflateSync(Buffer.concat(parts));
  const out = new Float32Array(w * h);
  let up = new Uint8Array(stride), row = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const at = y * (stride + 1), f = raw[at];
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? row[i - bpp] : 0, u = up[i], c = i >= bpp ? up[i - bpp] : 0;
      let v = raw[at + 1 + i];
      if (f === 1) v += a;
      else if (f === 2) v += u;
      else if (f === 3) v += (a + u) >> 1;
      else if (f === 4) { const p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      row[i] = v & 255;
    }
    for (let x = 0; x < w; x++) { const i = x * bpp + channel * bytes; out[y * w + x] = bytes === 2 ? (row[i] * 256 + row[i + 1]) / 65535 : row[i] / 255; }
    [up, row] = [row, up];
  }
  return { w, h, data: out };
}

/** The next smaller size of a picture of depths. */
export function halve(src, n) {
  const m = n >> 1, out = new Float32Array(m * m);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const i = y * 2 * n + x * 2; out[y * m + x] = (src[i] + src[i + 1] + src[i + n] + src[i + n + 1]) / 4; }
  return out;
}

const PIX = new Float64Array(16), TRY = new Uint8Array(16), PAL = new Float64Array(8);
/** The best places in a palette for the block in `PIX`: the squared miss, the places in `TRY`; given up past `most`. */
function fitBlock(e0, e1, most) {
  PAL[0] = e0;
  PAL[1] = e1;
  if (e0 > e1) for (let i = 1; i < 7; i++) PAL[i + 1] = ((7 - i) * e0 + i * e1) / 7;
  else { for (let i = 1; i < 5; i++) PAL[i + 1] = ((5 - i) * e0 + i * e1) / 5; PAL[6] = 0; PAL[7] = 255; }
  let miss = 0;
  for (let p = 0; p < 16; p++) {
    let best = 1e9, at = 0;
    for (let i = 0; i < 8; i++) { const d = PIX[p] - PAL[i], e = d * d; if (e < best) { best = e; at = i; } }
    TRY[p] = at;
    miss += best;
    if (miss >= most) return miss;
  }
  return miss;
}

/**
 * The most a block's texels may miss by, squared and summed over its sixteen, beyond its best, to be written so that it deflates: 96 is
 * two and a half steps of 255 a texel. In the sky drawn from it that is three steps of 255 at the very most, seen three times as large as the
 * game shows it. With nothing spared the file is twice the size.
 */
const SPARE = 96;
/** And to be written as one value for the whole block: far less, for a slope of ice made of such blocks is a floor of tiles straight overhead. */
const SPARE_FLAT = 6;
/** How many of the latest blocks' places a new one tries first: a repeat within the deflate's reach costs a third of a new set. */
const LATE = 300;
/** Where each of the eight places stands between the first end (0) and the second (1), where the first is the larger. */
const PLACE = [0, 1, 1 / 7, 2 / 7, 3 / 7, 4 / 7, 5 / 7, 6 / 7];

/** A picture of stored values (0 to 255, not rounded) as BC4 blocks. */
export function packBlocks(v, n, spare = SPARE) {
  const w = Math.max(1, n >> 2), out = new Uint8Array(w * w * 8), places = new Uint8Array(16);
  const late = Array.from({ length: LATE }, () => new Uint8Array(16));
  let lateN = 0, lateAt = 0;
  for (let by = 0; by < w; by++) for (let bx = 0; bx < w; bx++) {
    let lo = 1e9, hi = -1, lo0 = 1e9;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const q = v[Math.min(n - 1, by * 4 + y) * n + Math.min(n - 1, bx * 4 + x)];
      PIX[y * 4 + x] = q;
      if (q < lo) lo = q;
      if (q > hi) hi = q;
      if (q >= 0.5 && q < lo0) lo0 = q;
    }
    const o = (by * w + bx) * 8;
    if (hi < 0.5) continue; // no ice: eight noughts, which read as nought and pack to nothing
    let mean = 0;
    for (let p = 0; p < 16; p++) mean += PIX[p] / 16;
    // One value for the whole block, where that is near enough.
    const flat = Math.min(255, Math.max(1, Math.round(mean)));
    let miss = 0;
    for (let p = 0; p < 16; p++) miss += (PIX[p] - flat) ** 2;
    if (miss <= Math.min(spare, SPARE_FLAT)) { out[o] = flat; out[o + 1] = flat - 1; continue; }
    let e0 = flat, e1 = flat - 1, best = 1e9;
    const take = (a, b) => { const m = fitBlock(a, b, best); if (m < best) { best = m; e0 = a; e1 = b; places.set(TRY); } };
    // Eight steps between the ends: the ends rounded outward, inward and one inside, whichever misses least.
    const H = Math.min(255, Math.ceil(hi)), L = Math.max(0, Math.floor(lo));
    for (const a of [H, H - 1]) for (const b of [L, L + 1]) if (a > b) take(a, b);
    if (H - L > 12) { const s = Math.round((H - L) / 16); take(H - s, L + s); take(H, L + s); take(H - s, L); }
    // Or six steps and an exact nought, for a wisp's edge against clear sky.
    if (lo < 0.5) { const a = Math.max(1, Math.floor(lo0)); take(a, Math.max(a, H)); if (H > a + 1) take(a + 1, H - 1); }
    // Or a late block's places, with the ends that suit them best (least squares), where that misses by little more.
    let from = -1, most = best + spare;
    if (spare > 0) for (let q = 0; q < lateN; q++) {
      const at = late[q];
      let s1 = 0, s2 = 0, sv = 0, stv = 0;
      for (let p = 0; p < 16; p++) { const t = PLACE[at[p]]; s1 += t; s2 += t * t; sv += PIX[p]; stv += t * PIX[p]; }
      const det = 16 * s2 - s1 * s1;
      if (det < 1e-9) continue;
      const slope = (16 * stv - s1 * sv) / det, a = Math.round((sv - slope * s1) / 16), b = Math.round((sv - slope * s1) / 16 + slope);
      if (a <= b || a > 255 || b < 0) continue;
      let m = 0;
      for (let p = 0; p < 16 && m < most; p++) m += (PIX[p] - a + (a - b) * PLACE[at[p]]) ** 2;
      if (m < most) { most = m; from = q; e0 = a; e1 = b; }
    }
    if (from >= 0) places.set(late[from]);
    else if (e0 > e1) { late[lateAt].set(places); lateAt = (lateAt + 1) % LATE; lateN = Math.min(LATE, lateN + 1); }
    out[o] = e0;
    out[o + 1] = e1;
    let bits = 0, have = 0, at = o + 2;
    for (let p = 0; p < 16; p++) { bits |= places[p] << have; have += 3; while (have >= 8) { out[at++] = bits & 255; bits >>>= 8; have -= 8; } }
  }
  return out;
}

/** Blocks back to stored values, as the card reads them. */
export function unpackBlocks(blocks, n) {
  const w = Math.max(1, n >> 2), out = new Float32Array(n * n), px = new Float64Array(16);
  for (let b = 0; b < w * w; b++) {
    bc4BlockInto(blocks, b * 8, px);
    const x0 = (b % w) * 4, y0 = Math.floor(b / w) * 4;
    for (let p = 0; p < 16; p++) out[(y0 + (p >> 2)) * n + x0 + (p & 3)] = px[p];
  }
  return out;
}

function main() {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const scale = Number((process.argv.find((a) => a.startsWith('--depth=')) ?? '--depth=4').slice(8));
  const from = args[0];
  if (!from) { console.log('node tools/clouds/packHigh.mjs FOLDER [OUT] [name=file.png:channel ...] [--depth=4]'); process.exit(1); }
  const named = Object.fromEntries(args.filter((a) => a.includes('=')).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
  const out = args[1] && !args[1].includes('=') ? args[1] : path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'clouds', 'high');
  fs.mkdirSync(out, { recursive: true });
  const packed = [];
  console.log('picture    cover  mean depth  most   | packed: cover  mean depth  worst step  | smallest sizes keep | file');
  SHEET_SHAPES.forEach((name, k) => {
    const [, file, ch] = /^(.*?)(?::(\d))?$/.exec(named[name] ?? path.join(from, `${name}.png`));
    const p = readChannel(file.includes(path.sep) || file.includes('/') ? file : path.join(from, file), Number(ch ?? 0));
    if (p.w !== HIGH_SIZE || p.h !== HIGH_SIZE) throw new Error(`${name}: ${p.w} x ${p.h}, not ${HIGH_SIZE}`);
    let depth = p.data, n = HIGH_SIZE, most = 0;
    for (let i = 0; i < depth.length; i++) { depth[i] = scale * depth[i] * depth[i]; if (depth[i] > most) most = depth[i]; }
    if (most > SHEET_PEAK[k] * 1.002) throw new Error(`${name}: ${most.toFixed(3)} deep, over the ${SHEET_PEAK[k]} the game reads it by (SHEET_PEAK)`);
    const all = new Uint8Array(highPictureBytes());
    let at = 0;
    const tell = {};
    const mean0 = depth.reduce((s, v) => s + v, 0) / depth.length;
    for (let l = 0; l < HIGH_MIPS; l++) {
      const v = new Float32Array(n * n);
      for (let i = 0; i < v.length; i++) v[i] = 255 * Math.sqrt(Math.min(1, depth[i] / SHEET_PEAK[k]));
      const blocks = packBlocks(v, n), back = unpackBlocks(blocks, n);
      let m = 0, seen = 0, miss = 0;
      for (let i = 0; i < back.length; i++) { const d = SHEET_PEAK[k] * (back[i] / 255) ** 2; m += d; if (d > SHEET_SEEN) seen++; const e = Math.abs(back[i] - v[i]); if (e > miss) miss = e; }
      if (l === 0) { let c = 0; for (let i = 0; i < depth.length; i++) if (depth[i] > SHEET_SEEN) c++; Object.assign(tell, { cover: c / depth.length, seen: seen / back.length, mean: m / back.length, miss }); }
      tell.last = m / back.length / mean0;
      all.set(blocks, at);
      at += highLevelBytes(l);
      if (l + 1 < HIGH_MIPS) { depth = halve(depth, n); n >>= 1; }
    }
    const z = zlib.deflateRawSync(spreadHighBlocks(all, false), { level: 9, memLevel: 9 });
    packed.push(z);
    console.log(`${name.padEnd(9)} ${tell.cover.toFixed(4)}  ${mean0.toFixed(4)}    ${most.toFixed(3)}  |         ${tell.seen.toFixed(4)}  ${tell.mean.toFixed(4)}    ${tell.miss.toFixed(1)} of 255  |     ${(100 * tell.last).toFixed(1)}%          | ${(z.length / 1e6).toFixed(2)} MB`);
  });
  const head = Buffer.alloc(HIGH_HEAD);
  head.write('SWGHIGH1', 0, 'latin1');
  head.writeUInt32LE(HIGH_SIZE, 8);
  head.writeUInt32LE(packed.length, 12);
  head.writeUInt32LE(HIGH_MIPS, 16);
  let at = HIGH_HEAD;
  packed.forEach((z, k) => { head.writeFloatLE(SHEET_PEAK[k], 20 + k * 12); head.writeUInt32LE(at, 24 + k * 12); head.writeUInt32LE(z.length, 28 + k * 12); at += z.length; });
  const whole = Buffer.concat([head, ...packed]);
  readHighHead(whole);
  fs.writeFileSync(path.join(out, 'high.bin'), whole);
  console.log(`${path.join(out, 'high.bin')}: ${(whole.length / 1e6).toFixed(1)} MB to download, ${((packed.length * highPictureBytes()) / 1048576).toFixed(1)} MB on the card (${((packed.length * highPictureBytes() * 2) / 1048576).toFixed(1)} where the card has no BC4)`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
