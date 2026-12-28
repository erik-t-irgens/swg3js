// The pictures of a finished pack made ready for the graphics card (`pack-pictures`: tools/swg/packpictures.mjs and what it stands
// on), over pictures, a small install and small packs all made up here, never assets-private.
//
// The writer alone: each kind of block read back by known bytes and by a writing of its own, the split table against the one three's
// own transcoder carries, the smaller sizes against the card's way of making them worked out here a second time, the points a cut-out
// keeps at every size, which way round a normal's two sides lie, and the whole file through three's own reader.
//
// Then the real command: which pictures pass over in the client's own blocks (by their points, whatever they are called), which are
// written and which are left alone; everything but the pictures the same byte for byte; a second run; a run stopped by force at every
// place it can stand; a file another program holds; a model converted again; a picture another pack already has; a model with some of
// its pictures packed already; the whole folder at once, with what is left out of it and who reads that; and what `status` says after
// each, the sizes the other steps know a model by among it.
//
// Run: node tools/swg/tests/packPictures.test.ts
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { SPLITS, SPLIT_ANCHOR, blocksBytes, readBlocks } from '../../../src/swg/packedBlocks.ts';
import { layoutsUsed, writeBlocks } from '../bcblocks.mjs';
import { decodeDds } from '../dds.mjs';
import { clientMarks, clientPicture, samePoints } from '../clientPictures.mjs';
import { buildGlb } from '../glb.mjs';
import { readKtx2, writeKtx2 } from '../ktx2.mjs';
import { LOD_FORMAT } from '../lodlevels.mjs';
import { madeLodsKey, readGlb, writeGlb } from '../madelods.mjs';
import { MOBILES_FORMAT, unitState } from '../mobiles.mjs';
import { allSizes, packPicture, pictureName, slopeOf } from '../packedPicture.mjs';
import { pictureOf } from '../library.mjs';
import { OLDER_GAMES, STAYS, coresToUse, imageUses, packPictures } from '../packpictures.mjs';
import { CLIENT_PICTURES_FILE, PICTURES_FILE, PICTURE_FORMAT, convertedSizes, folderModels, picturesStatus, putInPlace, readPictures, worldModels } from '../pictureRecord.mjs';
import { readPicture } from '../pictureRead.mjs';
import { clientOf } from '../pictureWorker.mjs';
import { decodePng, encodePng } from '../png.mjs';
import { relayout, shrinkModel } from '../sceneglb.mjs';
import { MATERIAL_FORMAT } from '../surface.mjs';
import { openVfs } from '../tre.mjs';
import { writeToc, writeTre } from './tocWriter.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

type Picture = { width: number; height: number; rgba: Uint8Array };
type Kind = 'bc1' | 'bc3' | 'bc5' | 'bc7';
/** What the step answers, as far as it is read here. */
type Counts = { packed: number; refused: number; why: Record<string, { n: number; on: string[] }>; unwritten: string[] };

/** A picture drawn point by point: `at(x, y)` its four channels, across and down it in 0 to 1. */
function draw(width: number, height: number, at: (x: number, y: number) => number[]): Picture {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rgba.set(at((x + 0.5) / width, (y + 0.5) / height).map((v) => Math.min(255, Math.max(0, Math.round(v)))), (y * width + x) * 4);
  return { width, height, rgba };
}
const waves = (x: number, y: number, k: number) => Math.sin(x * 21 + k * 2 + Math.sin(y * 9)) * Math.cos(y * 17 - k);
/** Stone: three channels that go their own ways, with a grain. */
const stone = (seed: number, size = 64) => draw(size, size, (x, y) => [120 + 60 * waves(x, y, seed), 110 + 50 * waves(y, x, seed + 1), 90 + 40 * waves(x, y, seed + 2) + 12 * waves(x * 5, y * 5, seed), 255]);
/** Leaves on nothing: ragged discs whose edges run from clear to whole over a point or two. */
const leaves = (seed: number, size = 64) =>
  draw(size, size, (x, y) => {
    const cx = ((x * 3) % 1) - 0.5;
    const cy = ((y * 3) % 1) - 0.5;
    const r = Math.sqrt(cx * cx + cy * cy) + 0.08 * Math.sin(Math.atan2(cy, cx) * 5 + seed);
    return [40 + 30 * waves(x, y, seed), 120 + 50 * waves(y, x, seed), 30 + 20 * waves(x, y, seed + 3), (0.36 - r) * 2200 + 127];
  });
/** A bumpy ground's normals. */
const bumps = (seed: number, size = 64) =>
  draw(size, size, (x, y) => {
    const nx = 0.5 * waves(x, y, seed);
    const ny = 0.3 * waves(y, x, seed + 5);
    const l = Math.sqrt(nx * nx + ny * ny + 1);
    return [(nx / l + 1) * 127.5, (ny / l + 1) * 127.5, (1 / l + 1) * 127.5, 255];
  });

/** How near two pictures are over some channels, in decibels, and the farthest any value is off. */
function near(a: ArrayLike<number>, b: ArrayLike<number>, channels: number[]) {
  let e = 0;
  let worst = 0;
  let n = 0;
  for (let i = 0; i < a.length; i += 4) for (const c of channels) {
    const d = Math.abs(a[i + c] - b[i + c]);
    e += d * d;
    if (d > worst) worst = d;
    n++;
  }
  return { db: e ? 10 * Math.log10(65025 / (e / n)) : 99, worst };
}
const meanOf = (rgba: ArrayLike<number>, c: number) => {
  let s = 0;
  for (let i = c; i < rgba.length; i += 4) s += rgba[i];
  return s / (rgba.length / 4);
};

// ---------------------------------------------------------------------------------------------
// 1. The blocks.

{
  // Bytes written by hand from the format's own words, so the reader is held to the format and not to the writer.
  const at = (kind: Kind, bytes: number[]) => readBlocks(Uint8Array.from(bytes), 4, 4, kind);
  const four = at('bc1', [0x00, 0xf8, 0x1f, 0x00, 0b11100100, 0b11100100, 0b11100100, 0b11100100]);
  ok(Array.from(four.subarray(0, 16)).join() === '255,0,0,255,0,0,255,255,170,0,85,255,85,0,170,255', 'BC1 of a red and a blue reads as the two and the two thirds between them');
  const three = at('bc1', [0x1f, 0x00, 0x00, 0xf8, 0b11100100, 0, 0, 0]);
  ok(Array.from(three.subarray(0, 16)).join() === '0,0,255,255,255,0,0,255,128,0,128,255,0,0,0,0', 'with its colours the other way round it reads as three and a clear point');
  const ramp = [255, 0, 0b10001000, 0b11000110, 0b11111010, 0b10001000, 0b11000110, 0b11111010];
  const alpha = at('bc3', [...ramp, 0x00, 0xf8, 0x1f, 0x00, 0, 0, 0, 0]);
  ok([0, 1, 2, 3, 4, 5, 6, 7].map((i) => alpha[i * 4 + 3]).join() === '255,0,219,182,146,109,73,36' && alpha[0] === 255 && alpha[2] === 0, "BC3's alpha reads as eight even steps, its colours beside it always four");
  const two = at('bc5', [...ramp, 200, 200, 0, 0, 0, 0, 0, 0]);
  ok(two[0] === 255 && two[4] === 0 && two[1] === 200 && two[5] === 200 && two[2] === 0, 'BC5 reads its first line as the red and its second as the green');
  // BC7's sixth layout: seven bits, then the four channels' two ends at seven bits each, a last bit an end, and sixteen steps.
  const bits: number[] = [];
  const put = (v: number, n: number) => { for (let i = 0; i < n; i++) bits.push((v >> i) & 1); };
  put(64, 7);
  for (const [a, b] of [[127, 0], [0, 127], [64, 64], [127, 127]]) { put(a, 7); put(b, 7); }
  put(1, 1);
  put(0, 1);
  put(0, 3);
  for (let i = 1; i < 16; i++) put(i, 4);
  const whole = at('bc7', Array.from({ length: 16 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((s, b, k) => s | (b << k), 0)));
  ok(whole[0] === 255 && whole[1] === 1 && whole[60] === 0 && whole[61] === 254 && whole[2] === 129 && whole[3] === 255 && whole[63] === 254 && whole[7 * 4] === (34 * 0 + 30 * 0 + (64 - 30) * 255 + 32) >> 6, "BC7's sixth layout reads as the format lays it out, bit by bit");

  // The 64 splits and their short-written points, as three's own transcoder has them in its memory.
  const wasm = readFileSync(join(dirname(fileURLToPath(import.meta.resolve('three/examples/jsm/loaders/KTX2Loader.js'))), '..', 'libs', 'basis', 'basis_transcoder.wasm'));
  const memory = Buffer.alloc(4 * 1048576);
  let p = 8;
  const leb = (signed = false) => {
    let r = 0n;
    let s = 0n;
    let b: number;
    do {
      b = wasm[p++];
      r |= BigInt(b & 127) << s;
      s += 7n;
    } while (b & 128);
    if (signed && b & 64) r -= 1n << s;
    return Number(r);
  };
  while (p < wasm.length) {
    const id = wasm[p++];
    const size = leb();
    const end = p + size;
    if (id === 11) {
      for (let i = leb(); i > 0; i--) {
        const flags = leb();
        if (flags === 2) leb();
        let to = 0;
        if (flags !== 1) {
          p++;
          to = leb(true);
          p++;
        }
        const length = leb();
        wasm.copy(memory, to, p, p + length);
        p += length;
      }
    }
    p = end;
  }
  const flat = Buffer.alloc(1024);
  SPLITS.forEach((split: number, s: number) => { for (let i = 0; i < 16; i++) flat[s * 16 + i] = (split >> i) & 1; });
  ok(memory.indexOf(flat) > 0 && memory.indexOf(Buffer.from(SPLIT_ANCHOR)) > 0, "the 64 ways of splitting a block and their short-written points are, byte for byte, the ones three's own transcoder carries");

  const cases: [Kind, string, Picture, number[], number, number][] = [
    ['bc1', 'stone', stone(1), [0, 1, 2], 30.9, 36],
    ['bc3', 'leaves', leaves(2), [0, 1, 2, 3], 36.1, 30],
    ['bc7', 'stone', stone(1), [0, 1, 2], 36.5, 20],
    ['bc7', 'leaves', leaves(2), [0, 1, 2, 3], 36.8, 26],
    ['bc5', 'a bumpy ground', bumps(3), [0, 1], 46.2, 8],
  ];
  for (const [kind, what, pic, channels, db, off] of cases) {
    const got = near(readBlocks(writeBlocks(pic.rgba, pic.width, pic.height, kind), pic.width, pic.height, kind), pic.rgba, channels);
    ok(got.db >= db && got.worst <= off, `${kind} writes ${what} and reads it back ${got.db.toFixed(1)} dB near (${db} asked), no value more than ${got.worst} off (${off})`);
  }
  const used = layoutsUsed(Buffer.concat([stone(1), leaves(2), stone(4), leaves(5)].map((q) => writeBlocks(q.rgba, q.width, q.height, 'bc7'))));
  ok([1, 3, 4, 5, 6, 7].every((m) => used[m] > 0) && !used[0] && !used[2], `all six of BC7's layouts the writer has are written and read here (${used.join(', ')} blocks of layouts 0 to 7)`);
  for (const kind of ['bc1', 'bc7'] as Kind[]) {
    const flatOff = [0, 37, 128, 200, 255].map((v) => near(readBlocks(writeBlocks(draw(4, 4, () => [v, 255 - v, v >> 1, 255]).rgba, 4, 4, kind), 4, 4, kind), draw(4, 4, () => [v, 255 - v, v >> 1, 255]).rgba, [0, 1, 2]).worst);
    ok(Math.max(...flatOff) <= (kind === 'bc1' ? 4 : 1), `one flat colour comes back within ${Math.max(...flatOff)} of itself in ${kind}`);
  }
}

// ---------------------------------------------------------------------------------------------
// 2. The smaller sizes, a cut-out, a normal map.

{
  // The card's own way, worked out here from the words alone: the mean of four, a colour's by its light.
  const light = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const shown = (l: number) => 255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055);
  const wide = draw(32, 8, (x, y) => [255 * ((Math.floor(x * 32) + Math.floor(y * 8)) % 2), 200 * x, 90 + 80 * waves(x, y, 1), 255 * y]);
  for (const colour of [true, false]) {
    const sizes = allSizes(wide.rgba, 32, 8, colour) as Picture[];
    ok(sizes.map((s) => `${s.width}x${s.height}`).join() === '32x8,16x4,8x2,4x1,2x1,1x1', `every size down to one point (${colour ? 'a colour' : 'numbers'})`);
    let off = 0;
    for (let l = 1; l < sizes.length; l++) {
      const a = sizes[l - 1];
      const b = sizes[l];
      for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) for (let c = 0; c < 4; c++) {
        const of4 = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => a.rgba[(Math.min(a.height - 1, y * (a.height > 1 ? 2 : 1) + j) * a.width + Math.min(a.width - 1, x * (a.width > 1 ? 2 : 1) + i)) * 4 + c]);
        const want = colour && c < 3 ? shown(of4.reduce((s, v) => s + light(v), 0) / 4) : of4.reduce((s, v) => s + v, 0) / 4;
        off = Math.max(off, Math.abs(b.rgba[(y * b.width + x) * 4 + c] - want));
      }
    }
    ok(off <= 0.51, `each the mean of four of the size above${colour ? ', the colours by their light and the alpha as it stands' : ''} (at most ${off.toFixed(3)} of a level from it)`);
  }
  ok(allSizes(wide.rgba, 32, 8, true)[1].rgba[0] === 188 && allSizes(wide.rgba, 32, 8, false)[1].rgba[0] === 128, 'black and white in turn come to 188 as a colour and to 128 as numbers, as they do on the card');

  // What the blocks make of those sizes: no size darker or lighter than today's.
  const drift: number[] = [];
  for (const [pic, use] of [[stone(6, 128), 'colour'], [leaves(7, 128), 'colour'], [stone(8, 128), 'data']] as [Picture, string][]) {
    const r = packPicture({ ...pic, use });
    allSizes(pic.rgba, pic.width, pic.height, use === 'colour').forEach((s: Picture, l: number) => {
      const got = readBlocks(r.levels[l], s.width, s.height, r.kind);
      for (let c = 0; c < 4; c++) drift.push(Math.abs(meanOf(got, c) - meanOf(s.rgba, c)));
    });
  }
  ok(Math.max(...drift) <= 2.5, `the mean of every size, each channel of it, stands within ${Math.max(...drift).toFixed(2)} levels of the size it is made from`);

  // The size of four points, which does not fill its block: all four count alike in what the block comes to.
  let turn = 7;
  const next = () => (turn = (turn * 48271) % 2147483647) % 256;
  let gone = 0;
  for (let i = 0; i < 200; i++) {
    const four = Uint8Array.from({ length: 16 }, (_, k) => (k % 4 === 3 ? 255 : next()));
    const got = readBlocks(writeBlocks(four, 2, 2, 'bc1'), 2, 2, 'bc1');
    for (let c = 0; c < 3; c++) gone += Math.abs(meanOf(got, c) - meanOf(four, c)) / 600;
  }
  ok(gone < 3, `four points as unlike as can be keep their mean within ${gone.toFixed(2)} levels, one with another`);

  // A cut-out: which side of the cut each point falls on.
  let over = 0;
  let points = 0;
  for (const seed of [2, 5, 9, 11]) {
    const pic = leaves(seed, 128);
    for (const kind of ['bc3', 'bc7'] as Kind[]) for (const s of allSizes(pic.rgba, 128, 128, true).slice(1) as Picture[]) {
      const got = readBlocks(writeBlocks(s.rgba, s.width, s.height, kind), s.width, s.height, kind);
      for (let i = 3; i < got.length; i += 4) {
        points++;
        if (got[i] >= 127.5 !== s.rgba[i] >= 127.5) over++;
      }
    }
  }
  ok(over === 0 && points > 30000, `at every smaller size of a cut-out, in BC3 and in BC7, no point of ${points} changes its side of the cut (${over})`);

  // Normals: the red is the slope across, the green the slope down, and the game works out the third.
  const tilted = draw(16, 16, () => [(0.6 + 1) * 127.5, (-0.3 + 1) * 127.5, (Math.sqrt(1 - 0.45) + 1) * 127.5, 255]);
  const n = packPicture({ ...tilted, use: 'normal' });
  const back = readBlocks(n.levels[0], 16, 16, 'bc5');
  ok(n.kind === 'bc5' && !n.colour && Math.abs(back[0] / 127.5 - 1 - 0.6) < 0.01 && Math.abs(back[1] / 127.5 - 1 + 0.3) < 0.01, `a slope of 0.6 across and -0.3 down is kept as red and green in that order (${(back[0] / 127.5 - 1).toFixed(3)}, ${(back[1] / 127.5 - 1).toFixed(3)})`);
  const ground = bumps(4, 128);
  const g = packPicture({ ...ground, use: 'normal' });
  let worst = 0;
  allSizes(ground.rgba, 128, 128, false).forEach((s: Picture, l: number) => {
    const got = readBlocks(g.levels[l], s.width, s.height, 'bc5');
    for (let i = 0; i < got.length; i += 4) {
      const x = got[i] / 127.5 - 1;
      const y = got[i + 1] / 127.5 - 1;
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
      const a = [0, 1, 2].map((c) => s.rgba[i + c] / 127.5 - 1);
      const len = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
      worst = Math.max(worst, (Math.acos(Math.min(1, (x * a[0] + y * a[1] + z * a[2]) / len)) * 180) / Math.PI);
    }
  });
  ok(worst < 4, `and the third worked out from them, every size of a bumpy ground points within ${worst.toFixed(2)} degrees of the way it did`);
  // A mean of unlike normals is short; the game makes it a whole step long before it lights with it.
  const short = slopeOf(Uint8Array.of(191, 128, 191, 255));
  ok(Math.abs(short.sides[0] - 127.5 * (1 + Math.SQRT1_2)) < 0.6 && short.inward === 0, `a short normal keeps the way it points, not its shortness (${(short.sides[0] / 127.5 - 1).toFixed(3)} across, not 0.5)`);
  const inward = slopeOf(Uint8Array.of(128, 200, 20, 255, 128, 128, 255, 255));
  ok(inward.inward === 1 && inward.sides[1] > 254, 'one that points into the surface is counted and laid along it');
}

// ---------------------------------------------------------------------------------------------
// 3. The file, by three's own reader.

{
  const loader = new KTX2Loader();
  Object.assign(loader, { workerConfig: { astcSupported: false, astcHDRSupported: false, etc1Supported: false, etc2Supported: false, dxtSupported: true, bptcSupported: true, pvrtcSupported: false } });
  const parse = (b: Buffer) => new Promise<THREE.CompressedTexture>((resolve, reject) => (loader as unknown as { parse(b: Uint8Array, ok: (t: THREE.CompressedTexture) => void, no: (e: unknown) => void): void }).parse(new Uint8Array(b), resolve, reject));
  const formats: [Kind, boolean, number, Picture][] = [
    ['bc1', true, THREE.RGBA_S3TC_DXT1_Format, stone(1)],
    ['bc3', true, THREE.RGBA_S3TC_DXT5_Format, leaves(1)],
    ['bc7', true, THREE.RGBA_BPTC_Format, stone(2)],
    ['bc7', false, THREE.RGBA_BPTC_Format, stone(3)],
    ['bc5', false, THREE.RED_GREEN_RGTC2_Format, bumps(1)],
  ];
  for (const [kind, colour, format, pic] of formats) {
    const levels = (allSizes(pic.rgba, 64, 64, colour) as Picture[]).map((s) => writeBlocks(s.rgba, s.width, s.height, kind));
    for (const squeeze of [true, false]) {
      const b = writeKtx2({ width: 64, height: 64, kind, colour, levels, squeeze });
      const t = await parse(b);
      const maps = t.mipmaps as { data: Uint8Array; width: number; height: number }[];
      const same = maps.length === 7 && maps.every((m, i) => m.width === Math.max(1, 64 >> i) && m.height === Math.max(1, 64 >> i) && Buffer.from(m.data.buffer, m.data.byteOffset, m.data.byteLength).equals(Buffer.from(levels[i])));
      ok(same && t.format === format && t.colorSpace === (colour ? THREE.SRGBColorSpace : THREE.NoColorSpace) && t.minFilter === THREE.LinearMipmapLinearFilter && !t.generateMipmaps, `three reads ${kind} as ${colour ? 'a colour' : 'numbers'}, ${squeeze ? 'squeezed' : 'not squeezed'}: its format, its colour space and its seven sizes byte for byte`);
      const own = readKtx2(b);
      ok(own.kind === kind && own.colour === colour && own.levels.every((l: Uint8Array, i: number) => Buffer.from(l).equals(Buffer.from(levels[i]))), 'and so does the reader here');
    }
  }
  const b = writeKtx2({ width: 64, height: 64, kind: 'bc7', colour: true, levels: (allSizes(stone(2).rgba, 64, 64, true) as Picture[]).map((s) => writeBlocks(s.rgba, s.width, s.height, 'bc7')) });
  const begins = Array.from({ length: 7 }, (_, i) => Number(b.readBigUInt64LE(80 + i * 24)));
  ok(begins.every((v, i) => !i || v < begins[i - 1]) && begins[0] + Number(b.readBigUInt64LE(88)) === b.length, 'the smallest size lies first in the file and the largest last, so the largest can be left out by cutting the end off');
}

// ---------------------------------------------------------------------------------------------
// 4. The command.

/** One of the client's picture files: its blocks as they are, and smaller sizes of its own that are black, which nothing may read. */
function ddsOf(pic: Picture, kind: 'bc1' | 'bc3', blocks = writeBlocks(pic.rgba, pic.width, pic.height, kind)): Buffer {
  const h = Buffer.alloc(128);
  h.write('DDS ', 0, 'latin1');
  h.writeUInt32LE(124, 4);
  h.writeUInt32LE(0x21007, 8);
  h.writeUInt32LE(pic.height, 12);
  h.writeUInt32LE(pic.width, 16);
  h.writeUInt32LE(2, 28);
  h.writeUInt32LE(32, 76);
  h.writeUInt32LE(4, 80);
  h.write(kind === 'bc1' ? 'DXT1' : 'DXT5', 84, 'latin1');
  return Buffer.concat([h, blocks, Buffer.alloc(blocksBytes(pic.width / 2, pic.height / 2, kind))]);
}
const sha = (b: Uint8Array) => createHash('sha1').update(b).digest('hex');
const filesOf = (dir: string, under = ''): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const e of readdirSync(join(dir, under), { withFileTypes: true })) {
    const f = under ? `${under}/${e.name}` : e.name;
    if (e.isDirectory()) Object.assign(out, filesOf(dir, f));
    else out[f] = sha(readFileSync(join(dir, f)));
  }
  return out;
};
const copyAll = (from: string, to: string): void => {
  for (const f of Object.keys(filesOf(from))) {
    mkdirSync(dirname(join(to, f)), { recursive: true });
    copyFileSync(join(from, f), join(to, f));
  }
};
type Gltf = { images?: { name?: string; mimeType: string; bufferView: number; extras?: { swgPicture?: { name: string; use: string; from: string } } }[]; bufferViews: { byteOffset?: number; byteLength: number }[]; buffers: { byteLength: number }[]; materials: Record<string, unknown>[]; textures: { source: number }[]; scenes: { extras?: { swgMadeLods?: { before: { bufferViews: number; byteLength: number } } } }[]; extras?: { swgPictures?: { format: number; was: number } } };
const glbAt = (file: string) => readGlb(readFileSync(file)) as { json: Gltf; bin: Buffer };
const viewOf = (g: { json: Gltf; bin: Buffer }, i: number) => {
  const v = g.json.bufferViews[g.json.images![i].bufferView];
  return g.bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
};
/** A packed model with the PNGs of `was` put back in the place of its pictures and its notes taken out. */
function unpacked(file: string, was: string): Buffer {
  const a = glbAt(was);
  const b = glbAt(file);
  const pngs = new Map<number, Uint8Array>();
  const images = b.json.images?.map((im, i) => {
    if (!im.extras?.swgPicture) return im;
    pngs.set(im.bufferView, viewOf(a, i));
    const { extras: _, ...rest } = im;
    return { ...rest, mimeType: 'image/png' };
  });
  const laid = relayout({ ...b.json, ...(images ? { images } : {}) }, b.bin, pngs) as { json: Gltf; bin: Buffer };
  delete laid.json.extras;
  const before = laid.json.scenes.find((s) => s.extras?.swgMadeLods)?.extras!.swgMadeLods!.before;
  if (before) {
    const v = laid.json.bufferViews[before.bufferViews - 1];
    before.byteLength = ((v.byteOffset ?? 0) + v.byteLength + 3) & ~3;
  }
  laid.json.buffers[0].byteLength = (laid.bin.length + 3) & ~3;
  return writeGlb(laid.json, laid.bin);
}

// The step's own reader of the client's blocks, which the converter's (`decodeDds`) must agree with to the point or no picture is
// ever known for one of the client's: any bytes at all, of each kind, with a block's two colours each way round and alike.
{
  let seed = 7;
  const next = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 16) & 255;
  const wrong: string[] = [];
  for (const kind of ['bc1', 'bc3'] as const) for (const order of ['the larger first', 'the smaller first', 'alike']) {
    const blocks = Buffer.from(Uint8Array.from({ length: blocksBytes(64, 64, kind) }, next));
    const step = kind === 'bc1' ? 8 : 16;
    for (let o = step - 8; o < blocks.length; o += step) {
      const [a, b] = [blocks.readUInt16LE(o), blocks.readUInt16LE(o + 2)];
      blocks.writeUInt16LE(order === 'the smaller first' ? Math.min(a, b) : Math.max(a, b), o);
      blocks.writeUInt16LE(order === 'the larger first' ? Math.min(a, b) : Math.max(a, b), o + 2);
    }
    const file = ddsOf(stone(1), kind, blocks);
    const d = decodeDds(file) as Picture;
    const p = clientPicture(file)!;
    if (!samePoints(file, p, d.rgba, 64, 64)) wrong.push(`${kind}, ${order}`);
    d.rgba[4 * (64 * 63 + 63)] ^= 1;
    if (samePoints(file, p, d.rgba, 64, 64)) wrong.push(`${kind}, ${order}: one point off`);
  }
  ok(!wrong.length, `any block of the client's reads here as the converter reads it, and one point off is another picture${wrong.length ? ` (not: ${wrong.join('; ')})` : ''}`);

  // One picture with a clear point in both the client's kinds, the kind that cannot carry it over first.
  const half = writeBlocks(stone(33).rgba, 64, 64, 'bc1');
  half.set([0, 0, 0, 0, 0b11100100, 0b11100100, 0b11100100, 0b11100100], 0);
  const full = Buffer.alloc(half.length * 2);
  for (let i = 0; i < half.length / 8; i++) {
    full[i * 16] = 255;
    full.set(half.subarray(i * 8, i * 8 + 8), i * 16 + 8);
  }
  // Every fourth point of its first block takes the second of the block's two alphas, which is nought.
  for (let i = 3; i < 16; i += 4) full[2 + ((i * 3) >> 3)] |= 1 << ((i * 3) & 7);
  const [one, two] = [ddsOf(stone(33), 'bc1', half), ddsOf(stone(33), 'bc3', full)];
  const d = decodeDds(one) as Picture;
  assert.ok(d.rgba[15] === 0 && Buffer.from(d.rgba).equals(Buffer.from((decodeDds(two) as Picture).rgba)));
  const of = (...files: Buffer[]) => clientOf(d, async (_: string, nth: number) => files[nth] ?? null) as Promise<{ kind: string } | null>;
  ok((await of(one, two))?.kind === 'bc3' && (await of(one)) === null, 'a picture with clear points is given the DXT5 the client has of it, past a DXT1 that comes first, and no DXT1');
}

const root = mkdtempSync(join(tmpdir(), 'swg3js-pack-pictures-'));
const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const env = { ...process.env, SWG: '', SWG3JS_PLACEMENTS: '' };
const run = (args: string[]) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', maxBuffer: 64 * 1048576, env });
try {
  // The install: two picture files the models wear, one whose name a model gives and whose points it has not, and one with clear
  // points in the layout that holds a point as clear or not.
  const wall = ddsOf(stone(21), 'bc1');
  const leaf = ddsOf(leaves(22), 'bc3');
  const sign = ddsOf(stone(23), 'bc1');
  const holedBlocks = writeBlocks(stone(24).rgba, 64, 64, 'bc1');
  // The first block written over as three colours and a clear point.
  holedBlocks.set([0x1f, 0x00, 0x00, 0xf8, 0b11100100, 0b11100100, 0b11100100, 0b11100100], 0);
  const holed = ddsOf(stone(24), 'bc1', holedBlocks);
  const install = join(root, 'install');
  mkdirSync(install);
  const blobs = writeTre(join(install, 'test_00.tre'), [{ bytes: wall, zip: true }, { bytes: leaf }, { bytes: sign }, { bytes: holed }]);
  const names = ['texture/wall.dds', 'texture/leaf.dds', 'texture/sign.dds', 'texture/holed.dds'];
  writeToc(join(install, 'test.toc'), ['test_00.tre'], names.map((name, i) => ({ name, tree: 0, ...blobs[i] })));

  const pngOf = (p: Picture) => encodePng(p.width, p.height, p.rgba);
  const converted = (dds: Buffer) => decodeDds(dds) as Picture;
  const signOff = converted(sign);
  signOff.rgba[40 * 4 * 64 + 5] ^= 8;
  const pics: Record<string, Buffer> = {
    wall: pngOf(converted(wall)),
    leaf: pngOf(converted(leaf)),
    sign: pngOf(signOff),
    holed: pngOf(converted(holed)),
    normal: pngOf(bumps(25)),
    shine: pngOf(stone(26)),
    glow: pngOf(stone(27)),
    odd: pngOf(draw(6, 6, (x, y) => [200 * x, 100 * y, 50, 255])),
    both: pngOf(stone(28, 32)),
    fence: pngOf(leaves(29)),
    fine: pngOf(stone(30, 32)),
    second: pngOf(stone(31, 32)),
    veil: pngOf(stone(32, 32)),
  };
  const pic = (k: string) => ({ path: k === 'wall' ? 'texture/another_name.dds' : `texture/${k}.dds`, png: pics[k] });
  type Prim = { positions: Float32Array; normals: Float32Array; uvs: Float32Array; uvs2?: Float32Array; indices: Uint16Array };
  /** A gentle hill of `n` by `n` cells: something the lower levels can be made of. */
  const hill = (n: number, seed: number): Prim => {
    const v = (n + 1) * (n + 1);
    const prim = { positions: new Float32Array(v * 3), normals: new Float32Array(v * 3), uvs: new Float32Array(v * 2), uvs2: new Float32Array(v * 2), indices: new Uint16Array(n * n * 6) };
    for (let j = 0, i = 0; j <= n; j++) for (let k = 0; k <= n; k++, i++) {
      const x = (k / n) * 8 - 4;
      const z = (j / n) * 8 - 4;
      prim.positions.set([x, Math.exp(-(x * x + z * z) / (12 + seed)), z], i * 3);
      prim.normals.set([0, 1, 0], i * 3);
      prim.uvs.set([k / n, j / n], i * 2);
      prim.uvs2.set([k, j], i * 2);
    }
    for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i += 6) {
      const a = j * (n + 1) + k;
      prim.indices.set([a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2], i);
    }
    return prim;
  };
  const model = (looks: Record<string, unknown>, cells = 2, seed = 0) => buildGlb([{ name: 'model', groups: Object.keys(looks).map((shader, i) => ({ shader, primitives: [hill(cells, seed + i)] })), hardpoints: [] }], { textures: new Map(Object.entries(looks)) });
  const models: Record<string, Buffer> = {
    // A big smooth one, which the made levels are given to; a wall of the client's with its normals, shine and glow.
    'naboo/hall.glb': model({ 'shader/wall.sht': { ...pic('wall'), normal: pic('normal'), mr: { key: '', png: pics.shine }, emissive: pic('glow'), detail: pic('fine') } }, 40),
    // Cut-outs, the client's and ours; the same wall again; a sign whose name is the client's and whose points are not.
    'naboo/garden.glb': model({ 'shader/leaf.sht': { ...pic('leaf'), hasAlpha: true, alphaMode: 'MASK' }, 'shader/fence.sht': { ...pic('fence'), hasAlpha: true, alphaMode: 'MASK' }, 'shader/wall.sht': pic('wall'), 'shader/sign.sht': pic('sign') }),
    // What stays as it is: sides the blocks do not take, and one worn as a colour and as numbers. A flip-book's frames beside them.
    'naboo/odds.glb': model({ 'shader/odd.sht': pic('odd'), 'shader/both.sht': pic('both'), 'shader/veil.sht': { ...pic('veil'), alphaImage: pic('both'), anim: { mode: 'loop', seconds: [1, 1], frames: [pic('veil'), pic('second')] } }, 'shader/holed.sht': { ...pic('holed'), hasAlpha: true, alphaMode: 'MASK' } }),
    'naboo/bare.glb': model({ 'shader/bare.sht': undefined as never }),
    'naboo/deep/well.glb': model({ 'shader/sign.sht': pic('sign'), 'shader/normal.sht': { ...pic('second'), normal: pic('normal') } }),
    'props/chair.glb': model({ 'shader/wall.sht': pic('wall') }),
    'props/table.glb': model({ 'shader/fine.sht': pic('fine') }),
    'doors/door.glb': model({ 'shader/glow.sht': { ...pic('glow'), normal: pic('normal') } }),
    'talus/hut.glb': model({ 'shader/wall.sht': pic('wall'), 'shader/leaf.sht': { ...pic('leaf'), hasAlpha: true, alphaMode: 'MASK' } }),
  };
  const plain = join(root, 'plain');
  const write = (dir: string, f: string, b: string | Uint8Array) => {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), b);
  };
  for (const [f, b] of Object.entries(models)) write(plain, f, b);
  const def = (id: string, file = `${id}.glb`) => ({ id, source: `appearance/${id}.apt`, file, bounds: { min: [-4, 0, -4], max: [4, 1, 4] }, triangles: 3200, textured: 1, shaders: 1, parts: 1 });
  for (const [world, ids] of [['naboo', ['hall', 'garden', 'odds', 'bare']], ['talus', ['hut']]] as [string, string[]][]) {
    write(plain, `${world}/manifest.json`, JSON.stringify({ planet: world, materialFormat: MATERIAL_FORMAT, lodFormat: LOD_FORMAT, categories: { layout: ids.map((i) => def(i)), flora: [] } }, null, 2));
    write(plain, `${world}/layout.json`, JSON.stringify({ planet: world, center: { x: 0, z: 0 }, objects: [] }));
  }
  write(plain, 'naboo/interiors.json', JSON.stringify({ defs: [{ id: 'chair', file: 'chair.glb' }] }));
  write(plain, 'naboo/doors.json', JSON.stringify({ styles: { swing: { door: 'door', door2: null, frame: null } } }));
  write(plain, 'props/manifest.json', JSON.stringify({ categories: { props: [def('chair'), def('table')] } }));
  write(plain, 'doors/manifest.json', JSON.stringify({ categories: { doors: [def('door')] } }));
  // The levels first, as a conversion has them.
  const made = run(['lods', plain]);
  ok(made.status === 0 && /1 models given/.test(made.stdout) && !!(glbAt(join(plain, 'naboo/hall.glb')).json.scenes[1]?.extras?.swgMadeLods), 'the hall is given levels of its own before its pictures are packed');

  const status = (dir: string) => {
    const human = run(['status', dir]);
    const json = JSON.parse(run(['status', dir, '--json']).stdout) as { steps: { command: string; args: string[]; reasons: string[] }[] };
    return { said: human.stdout.split('\n').filter((l) => /pictures: ready/.test(l)).map((l) => l.trim()), steps: json.steps, ask: json.steps.find((s) => s.command === 'pack-pictures') };
  };
  const never = status(plain);
  ok(never.said.join() === 'pictures: ready for the graphics card in 0 of 9 models' && never.steps.at(-1) === never.ask && never.ask!.args.at(-1) === '--retail-only' && !never.ask!.args.some((a) => a.startsWith('--world')) && /^9 of 9 models .*5 in naboo.* The game runs without this/.test(never.ask!.reasons[0]), `plain pictures are asked for last of everything, over the whole folder, as something the game runs without (${never.ask!.reasons[0].slice(0, 90)}...)`);
  ok(folderModels(plain).map(([p, f]: [string, string]) => `${p}/${f}`).join() === Object.keys(models).sort().join(), "every model that lies in a pack's folder is on the one list, whichever pack");
  ok(worldModels(plain, 'naboo').map(([p, f]: [string, string]) => `${p}/${f}`).sort().join() === 'doors/door.glb,naboo/bare.glb,naboo/deep/well.glb,naboo/garden.glb,naboo/hall.glb,naboo/odds.glb,props/chair.glb', "a world's models are its own, folders within it too, and the furniture and doors it names, and no others");

  const dir = join(root, 'packed');
  copyAll(plain, dir);
  const original = filesOf(plain);
  const pack = (to: string, world = 'naboo') => run(['pack-pictures', install, to, `--world=${world}`, '--cores=2']);
  const first = pack(dir);
  ok(first.status === 0 && /6 models packed, 1 already/.test(first.stdout), `the command packs them (${first.stdout.trim().split('\n').pop()}${first.stderr.replace(/mounted.*\n/, '').slice(0, 300)})`);
  const packed = filesOf(dir);
  const readme = readFileSync(fileURLToPath(new URL('../../../README.md', import.meta.url)), 'utf8');
  ok(first.stdout.indexOf(OLDER_GAMES) > 0 && first.stdout.indexOf(OLDER_GAMES) < first.stdout.indexOf('pictures written') && readme.includes('from before 25 December 2026') && OLDER_GAMES.includes('from before 25 December 2026'), 'and says before it writes, as the README does, which copies of the game cannot read what it leaves');

  // Nothing but the pictures.
  const inWorld = worldModels(dir, 'naboo').map(([p, f]: [string, string]) => `${p}/${f}`) as string[];
  const others = Object.keys(original).filter((f) => !inWorld.includes(f));
  ok(others.length >= 9 && others.every((f) => packed[f] === original[f]), `the manifests, the layouts and every other file, the models of worlds and furniture not asked for among them, are the same byte for byte (${others.length})`);
  ok(Object.keys(packed).filter((f) => !original[f]).sort().join() === [CLIENT_PICTURES_FILE, ...['doors', 'naboo', 'props'].map((p) => `${p}/${PICTURES_FILE}`)].join(), "what the step leaves beside them is each pack's record and one list of the client's own pictures");
  ok(inWorld.every((f) => unpacked(join(dir, f), join(plain, f)).equals(readFileSync(join(plain, f)))), 'and each model with its PNGs put back is the very file it was, its made levels too');
  ok(inWorld.map((f) => glbAt(join(dir, f))).every((g) => g.bin.length === g.json.buffers[0].byteLength && g.bin.length % 4 === 0), "each one's bytes are as many as it says and end on a whole four, as the converter writes them");
  ok(packed['naboo/bare.glb'] === original['naboo/bare.glb'], 'a model with no pictures is not written at all');
  ok(inWorld.filter((f) => f !== 'naboo/bare.glb').every((f) => glbAt(join(dir, f)).json.extras?.swgPictures?.format === PICTURE_FORMAT && glbAt(join(dir, f)).json.extras?.swgPictures?.was === statSync(join(plain, f)).size), 'each says that it is packed, at which format, and how large it was');

  // What each picture became.
  const seen = (f: string) => {
    const g = glbAt(join(dir, f));
    return new Map((g.json.images ?? []).map((im, i) => [im.name!.replace(/^texture\/|\.dds$/g, ''), { mime: im.mimeType, note: im.extras?.swgPicture, bytes: Buffer.from(viewOf(g, i)) }]));
  };
  const hall = seen('naboo/hall.glb');
  const garden = seen('naboo/garden.glb');
  const odds = seen('naboo/odds.glb');
  const kindOf = (e: { bytes: Buffer } | undefined) => {
    const k = readKtx2(e!.bytes, 1);
    return `${k.kind} ${k.colour ? 'colour' : 'numbers'}`;
  };
  const uses = (m: ReturnType<typeof seen>) => [...m].map(([k, e]) => `${k}: ${e.note ? `${e.note.use} ${kindOf(e)}` : e.mime}`).join('; ');
  ok(uses(hall) === 'another_name: colour bc1 colour; another_name.dds#mr: data bc7 numbers; normal: normal bc5 numbers; glow: colour bc7 colour; fine: colour bc7 colour', `each is told what it is by where it is worn (${uses(hall)})`);
  const own = (e: { bytes: Buffer } | undefined, dds: Buffer, kind: Kind) => Buffer.from(readKtx2(e!.bytes, 1).levels[0]).equals(dds.subarray(128, 128 + blocksBytes(64, 64, kind)));
  ok(own(hall.get('another_name'), wall, 'bc1') && own(garden.get('leaf'), leaf, 'bc3'), "a picture that is one of the client's own point for point has the client's own blocks, under another name too");
  ok(kindOf(garden.get('sign')) === 'bc7 colour', "one that carries a client's name and is one point off it is written anew");
  ok(kindOf(odds.get('holed')) === 'bc7 colour', "and so is one of the client's whose clear points its blocks could not keep at the smaller sizes");
  const leafSizes = readKtx2(garden.get('leaf')!.bytes);
  const today = allSizes(converted(leaf).rgba, 64, 64, true) as Picture[];
  const smaller = today.slice(1).map((s, i) => near(readBlocks(leafSizes.levels[i + 1], s.width, s.height, 'bc3'), s.rgba, [3]).db);
  ok(leafSizes.levels.length === 7 && Math.min(...smaller) > 30, `its smaller sizes are ours, made from the picture, never the client's own (black in this one; ${Math.min(...smaller).toFixed(1)} dB at the least)`);
  ok(uses(odds) === 'odd: image/png; both: image/png; veil: colour bc7 colour; second: colour bc7 colour; holed: colour bc7 colour' && Buffer.from(odds.get('both')!.bytes).equals(pics.both) && Buffer.from(odds.get('odd')!.bytes).equals(pics.odd), `one the blocks do not take and one worn as a colour and as numbers stay the PNGs they were (${uses(odds)})`);
  ok(/1 pictures left as they are: worn as two unlike things.*\(naboo\/odds\.glb\)/.test(first.stdout) && /6 x 6.*\(naboo\/odds\.glb\)/.test(first.stdout), 'and the command says so of each, with the model that wears it');
  const everything = inWorld.flatMap((f) => [...seen(f).values()].filter((e) => e.note));
  ok(everything.every((e) => e.note!.name === pictureName(e.bytes)) && new Set(everything.map((e) => e.note!.name)).size === new Set(everything.map((e) => sha(e.bytes))).size, "each picture's name is its own bytes', so the same picture has one name in whichever file");
  ok(garden.get('another_name')!.note!.name === hall.get('another_name')!.note!.name && seen('props/chair.glb').get('another_name')!.note!.name === hall.get('another_name')!.note!.name, 'the wall is one picture in the hall, the garden and on a chair');
  ok(everything.every((e) => Object.values(pics).some((p) => sha(p).slice(0, 24) === e.note!.from)), 'and each names the PNG it was made from');
  const counts = /(\d+) pictures written \((\d+) in the client's own blocks\), (\d+) worn again/.exec(first.stdout)!;
  ok(+counts[1] === new Set(everything.map((e) => e.note!.name)).size && +counts[2] === 2 && +counts[3] === everything.length - +counts[1], `a picture is written once, whoever wears it (${counts[0]})`);

  // A slot nothing here knows is left alone.
  ok(imageUses({ images: [{}, {}, {}, {}, {}], textures: [0, 1, 2, 3, 4].map((source) => ({ source })), materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0, texCoord: 1 } }, extras: { swg: { layers: { over: { map: 1, set: 2, by: 'antimask', mask: 2, maskSet: 3 }, decal: { map: 3, set: 0 }, dirt: { map: 4, set: 0 } } } } }] }).join() === 'colour,colour,data,colour,colour', 'the pictures laid over a surface are colours, and the mask one is mixed in by is numbers');
  ok(imageUses({ images: [{}, {}, {}], textures: [{ source: 0 }, { source: 1 }, { source: 2 }], materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, extensions: { KHR_materials_sheen: { sheenColorTexture: { index: 1 } } } }] }).join() === 'colour,,', 'a slot the step does not know, and a picture nothing wears, are left as they are');

  // The other steps' stamps, and status.
  const stamped = JSON.parse(readFileSync(join(dir, 'naboo/manifest.json'), 'utf8'));
  ok(madeLodsKey(join(dir, 'naboo'), stamped) === madeLodsKey(join(plain, 'naboo'), stamped) && madeLodsKey(join(dir, 'naboo'), stamped) === stamped.madeLods.key, "the made levels' stamp still holds: packing changed no model");
  const done = status(dir);
  const but = (s: ReturnType<typeof status>, d: string) => JSON.stringify(s.steps.filter((x) => x !== s.ask)).replaceAll(JSON.stringify(d).slice(1, -1), 'here');
  ok(done.said.join() === 'pictures: ready for the graphics card in 7 of 9 models; 2 pictures in them stay as they were, being none the step can pack' && but(done, dir) === but(never, plain) && /^2 of 9 models have not been through this step \(1 in props, 1 in talus\)/.test(done.ask!.reasons[0]), `status says what is done and what is left, and asks for nothing else it did not ask for before (${done.said.join()})`);
  const again = run(['lods', dir]);
  ok(again.status === 0 && JSON.stringify(filesOf(dir)) === JSON.stringify(packed), 'the levels asked for again change no byte of a packed pack');
  // A manifest written again round a kept file has lost its rows: the levels are taken off the packed file and made again.
  const { madeLods: _, ...lost } = stamped;
  for (const d of lost.categories.layout) delete d.lods;
  const manifestThen = readFileSync(join(dir, 'naboo/manifest.json'));
  writeFileSync(join(dir, 'naboo/manifest.json'), JSON.stringify(lost));
  const remade = run(['lods', dir]);
  ok(remade.status === 0 && /1 models given/.test(remade.stdout) && sha(readFileSync(join(dir, 'naboo/hall.glb'))) === packed['naboo/hall.glb'], 'levels made again on a packed model, its manifest having lost them, come to the same file');
  writeFileSync(join(dir, 'naboo/manifest.json'), manifestThen);
  const second = pack(dir);
  ok(second.status === 0 && /0 models packed, 7 already/.test(second.stdout) && !second.stdout.includes(OLDER_GAMES) && JSON.stringify(filesOf(dir)) === JSON.stringify(packed), 'and so does a second run of the step');

  // The steps that read a model's pictures back: the library's drawing and the scenes' small copies.
  {
    const both = (f: string) => [plain, dir].map((d) => readFileSync(join(d, f)));
    const drawn = ['naboo/hall.glb', 'naboo/garden.glb', 'naboo/odds.glb'].map((f) => {
      const unread: string[] = [];
      const [was, now] = both(f).map((b) => (pictureOf(b, false, undefined, { unread }) as unknown as Picture).rgba);
      return { db: near(was, now, [0, 1, 2, 3]).db, unread: unread.length };
    });
    ok(drawn.every((d) => d.db > 38 && !d.unread), `the library draws a packed model as it drew it before (${drawn.map((d) => d.db.toFixed(1)).join(', ')} dB)`);
    const normal = readPicture(hall.get('normal')!.bytes) as Picture;
    ok(near(normal.rgba, decodePng(pics.normal)!.rgba, [0, 1, 2, 3]).worst <= 10 && readPicture(Buffer.from('no picture')) === null && readPicture(hall.get('normal')!.bytes.subarray(0, 200)) === null, 'a normal map is read back with its third side, and what is no picture or is cut short is none');
    const small = both('naboo/hall.glb').map((b) => shrinkModel(b, (side: number) => (side > 32 ? 16 : side)) as { buf: Buffer; images: { index: number; from?: number; to?: number; kept?: boolean; why?: string }[] });
    const [was, now] = small.map((s) => readGlb(s.buf) as { json: Gltf; bin: Buffer });
    const fine = now.json.images!.findIndex((im) => im.name === 'texture/fine.dds');
    ok(small.every((s) => s.images.length === 5 && s.images.filter((i) => i.to === 16 && !i.why).length === 4) && was.json.images!.every((im, i) => (i === fine ? now.json.images![i].mimeType === 'image/ktx2' && viewOf(now, i).equals(hall.get('fine')!.bytes) : now.json.images![i].mimeType === 'image/png' && !now.json.images![i].extras?.swgPicture && near(decodePng(viewOf(now, i))!.rgba, decodePng(viewOf(was, i))!.rgba, [0, 1, 2, 3]).db > 38)) && !now.json.extras?.swgPictures, 'the scenes shrink its pictures as they did, into PNGs that say they are, and one that needs none keeps its blocks');
    const torn = readFileSync(join(dir, 'naboo/hall.glb'));
    const at = glbAt(join(dir, 'naboo/hall.glb'));
    const wallAt = viewOf(at, 0);
    wallAt.fill(0, 100);
    const spoilt = writeGlb(at.json, at.bin);
    const unread: string[] = [];
    pictureOf(spoilt, false, undefined, { unread });
    ok(!spoilt.equals(torn) && unread.join() === 'texture/another_name.dds' && shrinkModel(spoilt, () => 16).images.filter((i: { why?: string }) => i.why).length === 1, 'and a picture that would not read is told of by both, not passed over');
  }

  // Stopped by force, at every place: before the first model lands, and after each.
  const stopper = join(root, 'stop.mjs');
  writeFileSync(stopper, `import { packPictures } from ${JSON.stringify(new URL('../packpictures.mjs', import.meta.url).href)};
import { openVfs } from ${JSON.stringify(new URL('../tre.mjs', import.meta.url).href)};
const [dir, install, at] = process.argv.slice(2);
const die = () => process.kill(process.pid, 'SIGKILL');
await packPictures(dir, ['naboo'], openVfs(install, { log: () => {} }), { cores: 2, log: (l) => { if (at === '0' && /to do/.test(l)) die(); }, after: (n) => { if (String(n) === at) die(); } });
`);
  const stopped = join(root, 'stopped');
  const half: string[] = [];
  for (let at = 0; at <= 6; at++) {
    rmSync(stopped, { recursive: true, force: true });
    copyAll(plain, stopped);
    // What a run that died in the middle of writing leaves: a part beside the file, and a record cut short.
    if (at === 3) {
      writeFileSync(join(stopped, 'naboo/hall.glb.pictures-part'), 'glTF');
      writeFileSync(join(stopped, 'naboo/taken_away.glb.pictures-part'), 'glTF');
      writeFileSync(join(stopped, 'naboo', PICTURES_FILE), '{"format":1,"files":{"hall.g');
    }
    const died = spawnSync(process.execPath, [stopper, stopped, install, String(at)], { encoding: 'utf8', env });
    const whole = worldModels(stopped, 'naboo').filter(([p, f]: [string, string]) => {
      const now = sha(readFileSync(join(stopped, p, f)));
      return now === packed[`${p}/${f}`] || now === original[`${p}/${f}`];
    }).length;
    const ready = worldModels(stopped, 'naboo').filter(([p, f]: [string, string]) => !!glbAt(join(stopped, p, f)).json.extras?.swgPictures).length;
    // What the other steps know each model by, though the record may be behind.
    const sizes = convertedSizes(stopped);
    const known = worldModels(stopped, 'naboo').filter(([p, f]: [string, string]) => sizes(`${p}/${f}`) === statSync(join(plain, p, f)).size).length;
    const on = pack(stopped);
    const now = filesOf(stopped);
    const right = died.status !== 0 && whole === 7 && ready === at && known === 7 && on.status === 0 && new RegExp(`${6 - at} models packed, ${at + 1} already`).test(on.stdout) && JSON.stringify(now) === JSON.stringify(packed);
    if (!right) half.push(`${at}: ${died.status} ${died.signal} ${died.stderr.slice(0, 200)}, ${whole} whole, ${ready} packed, ${known} known by their size, ${on.stdout.trim().split('\n').pop()}, ${Object.keys({ ...now, ...packed }).filter((f) => now[f] !== packed[f])}`);
  }
  ok(!half.length, `stopped by force before the first model and after each of the next six, every model is whole, packed or as it was, and known by the size it had, and the run after it comes to the same bytes a run left alone does${half.length ? `: ${half.join('; ')}` : ''}`);
  const some = join(root, 'some');
  copyAll(plain, some);
  for (const f of ['naboo/hall.glb', 'naboo/garden.glb']) copyFileSync(join(dir, f), join(some, f));
  const record = readPictures(join(dir, 'naboo'));
  writeFileSync(join(some, 'naboo', PICTURES_FILE), JSON.stringify({ ...record, files: { 'hall.glb': record.files['hall.glb'], 'garden.glb': record.files['garden.glb'] } }));
  const part = status(some);
  ok(part.said.join() === 'pictures: ready for the graphics card in 2 of 9 models' && part.steps.filter((s) => s.command === 'pack-pictures').length === 1 && /^7 of 9 models/.test(part.ask!.reasons[0]), 'status says how much is left of one that was stopped, and which command goes on with it');

  // A model converted again since; a pack at a format whose PNGs are gone.
  copyFileSync(join(plain, 'naboo/garden.glb'), join(dir, 'naboo/garden.glb'));
  ok(/in 6 of 9/.test(status(dir).said[0]), 'a model converted again since is one that is not packed');
  const mended = pack(dir);
  ok(/1 models packed, 6 already/.test(mended.stdout) && /2 pictures written .*, 2 worn again/.test(mended.stdout) && JSON.stringify(filesOf(dir)) === JSON.stringify(packed), `and is packed again to the same bytes (${/\d+ pictures written.*again/.exec(mended.stdout)?.[0]})`);
  const older = join(root, 'older');
  copyAll(dir, older);
  const g = glbAt(join(older, 'naboo/garden.glb'));
  writeFileSync(join(older, 'naboo/garden.glb'), writeGlb({ ...g.json, extras: { swgPictures: { format: PICTURE_FORMAT + 1, was: 1 } } }, g.bin));
  const oldSha = sha(readFileSync(join(older, 'naboo/garden.glb')));
  const refused = pack(older);
  ok(refused.status === 1 && /1 refused/.test(refused.stdout) && /converted again first \(naboo\/garden\.glb\)/.test(refused.stdout) && sha(readFileSync(join(older, 'naboo/garden.glb'))) === oldSha, 'one packed at another format is refused in words and left as it is, its PNGs being gone');

  // A file of the client's that cannot be read just then: while its picture is packed, and while the list of them is made.
  {
    const bad = join(root, 'bad');
    copyAll(plain, bad);
    const real = openVfs(install, { log: () => {} });
    const holding = (name: string) => ({ ...real, read: (n: string) => { if (n === name) throw new Error('it is held'); return real.read(n); } });
    copyFileSync(join(dir, CLIENT_PICTURES_FILE), join(bad, CLIENT_PICTURES_FILE));
    const c = (await packPictures(bad, ['naboo'], holding('texture/wall.dds'), { cores: 2 })) as Counts;
    const wears = ['naboo/hall.glb', 'naboo/garden.glb', 'props/chair.glb'];
    const now = filesOf(bad);
    ok(c.refused === 3 && c.packed === 3 && /would not pack.*it is held/.test(Object.keys(c.why).join()) && Object.values(c.why)[0].on.sort().join() === [...wears].sort().join() && wears.every((f) => now[f] === original[f]) && !readPictures(join(bad, 'naboo')).files['hall.glb'], `a client's file that cannot be read just then leaves the models that wear its picture whole and unpacked, and says so (${JSON.stringify(c.why)})`);
    ok(/in 4 of 9/.test(status(bad).said[0]) && /^5 of 9/.test(status(bad).ask!.reasons[0]), 'status still asks for them');
    const on = pack(bad);
    ok(on.status === 0 && /3 models packed, 4 already/.test(on.stdout) && JSON.stringify(filesOf(bad)) === JSON.stringify(packed), 'and the next run takes them up and comes to the same bytes');

    const keep = join(root, 'marks.json');
    const lines: string[] = [];
    const made = () => JSON.parse(readFileSync(keep, 'utf8')) as { marks: Record<string, string[]>; unread: string[] };
    clientMarks(holding('texture/leaf.dds'), { keep, key: 'k', log: (l: string) => lines.push(l) });
    const first = made();
    clientMarks(real, { keep, key: 'k', log: (l: string) => lines.push(l) });
    const whole = JSON.parse(readFileSync(join(dir, CLIENT_PICTURES_FILE), 'utf8')) as typeof first;
    ok(first.unread.join() === 'texture/leaf.dds' && Object.values(first.marks).flat().length === 3 && !made().unread.length && JSON.stringify(Object.entries(made().marks).sort()) === JSON.stringify(Object.entries(whole.marks).sort()) && lines.some((l) => /1 of the client's picture files would not be read.*leaf/.test(l)), "one that cannot be read as the list is made is named, and tried again by the next run alone");
    clientMarks({ list: () => assert.fail('listed'), read: () => assert.fail('read') }, { keep, key: 'k' });
    ok(true, 'after which the list is taken as it lies');
    (real as { close?: () => void }).close?.();
  }

  // A model, or a pack's record, another program has open as it would be put in its place: passed over, named, and the rest done.
  {
    const real = openVfs(install, { log: () => {} });
    const fault = (code: string) => Object.assign(new Error(`${code}: not now`), { code });
    /** The step run with some of what it writes refused by Windows: `no` picks which, by the file's name. */
    const kept = async (folder: string, from: string, no: (path: string) => boolean, code = 'EPERM') => {
      if (!existsSync(folder)) copyAll(from, folder);
      let asked = 0;
      const put = (part: string, path: string): void => {
        if (!no(path.replaceAll('\\', '/'))) return putInPlace(part, path);
        asked++;
        throw fault(code);
      };
      const c = await (packPictures(folder, null, real, { cores: 2, put }) as Promise<Counts>).catch((err: Error) => err.message);
      return { c, asked, parts: Object.keys(filesOf(folder)).filter((f) => /part$/.test(f)) };
    };
    const open = join(root, 'open');
    const one = await kept(open, plain, (p) => p.endsWith('naboo/garden.glb'));
    const now = filesOf(open);
    const c = one.c as Counts;
    ok(c.packed === 7 && c.refused === 1 && Object.entries(c.why).length === 1 && /another program has it open/.test(Object.keys(c.why)[0]) && Object.values(c.why)[0].on.join() === 'naboo/garden.glb' && now['naboo/garden.glb'] === original['naboo/garden.glb'] && inWorld.every((f) => f === 'naboo/garden.glb' || now[f] === packed[f]) && !one.parts.length, `a model another program has open is left as it is and named, and every other is packed (${JSON.stringify(c.why)})`);
    const on = run(['pack-pictures', install, open, '--cores=2']);
    ok(on.status === 0 && /1 models packed, 8 already/.test(on.stdout) && filesOf(open)['naboo/garden.glb'] === packed['naboo/garden.glb'], 'and the next run takes it up');

    const listed = join(root, 'listed');
    const record = await kept(listed, plain, (p) => p.endsWith(`naboo/${PICTURES_FILE}`));
    ok((record.c as Counts).packed === 8 && (record.c as Counts).unwritten.join() === 'naboo' && !existsSync(join(listed, 'naboo', PICTURES_FILE)), "a pack's record that is open is told of, and its models are packed all the same");
    const wrote = run(['pack-pictures', install, listed, '--cores=2']);
    ok(wrote.status === 0 && /0 models packed, 9 already/.test(wrote.stdout) && filesOf(listed)[`naboo/${PICTURES_FILE}`] === packed[`naboo/${PICTURES_FILE}`], 'and written by the next run out of what the models say');

    // A folder where nothing can be written, and what is no program's holding a file.
    const many = join(root, 'many');
    for (let i = 0; i < 40; i++) write(many, `props/chair_${i}.glb`, models['props/chair.glb']);
    const stuck = await kept(many, plain, () => true);
    ok(stuck.c === 'EPERM: not now' && stuck.asked >= 10 && stuck.asked < 20, `ten one after another are the folder's doing: the step ends and says so (${stuck.asked} tried of 40)`);
    const full = await kept(join(root, 'full'), plain, (p) => p.endsWith('.glb'), 'ENOSPC');
    ok(full.c === 'ENOSPC: not now' && full.asked <= 4, 'and a full disk ends it at the first');
    (real as { close?: () => void }).close?.();

    // A broken model: named by the command, with why.
    const cut = join(root, 'cut');
    copyAll(plain, cut);
    write(cut, 'naboo/odds.glb', models['naboo/odds.glb'].subarray(0, 300));
    const broken = run(['pack-pictures', install, cut, '--cores=2']);
    ok(broken.status === 1 && /1 models left as they are: a GLB cut short \(naboo\/odds\.glb\)/.test(broken.stdout) && /7 models packed, 1 already, 1 refused/.test(broken.stdout), 'a broken model is refused by its name, and the rest are packed');
  }

  // The largest models have a turn of their own, one at a time after the others: here every model but the three smallest.
  {
    const turns = join(root, 'turns');
    copyAll(plain, turns);
    const real = openVfs(install, { log: () => {} });
    const sizes = worldModels(turns, 'naboo').map(([p, f]: [string, string]) => statSync(join(turns, p, f)).size).sort((a: number, b: number) => a - b);
    const landed: number[] = [];
    const isPacked = (p: string, f: string) => !!glbAt(join(turns, p, f)).json.extras?.swgPictures;
    const c = (await packPictures(turns, ['naboo'], real, { cores: 2, large: sizes[3], after: () => { const l = worldModels(turns, 'naboo') as [string, string][]; landed.push(l.filter(([p, f]) => isPacked(p, f) && statSync(join(plain, p, f)).size >= sizes[3]).length); } })) as { packed: number };
    (real as { close?: () => void }).close?.();
    ok(c.packed === 6 && landed.join() === '0,0,1,2,3,4' && JSON.stringify(filesOf(turns)) === JSON.stringify(packed), `the largest models are packed too, one at a time after the others, to the same bytes (${landed.join()})`);
  }

  // Another world wears pictures these packs already hold.
  const talus = pack(dir, 'talus');
  ok(talus.status === 0 && !/pictures written/.test(talus.stdout.replace(/0 pictures written.*/, '')) && sha(viewBytes(join(dir, 'talus/hut.glb'), 0)) === sha(hall.get('another_name')!.bytes), 'a second world takes the pictures the first has from its files and writes none of them again');
  const nowhere = [pack(dir, 'nowhere'), run(['pack-pictures', install, dir, '--world=']), run(['pack-pictures', install, dir, '--world']), run(['pack-pictures', install, join(root, 'nowhere')])];
  ok(nowhere.every((r) => r.status === 1 && /^pack-pictures: /.test(r.stdout.trim().split('\n').pop()!)) && !existsSync(join(dir, 'props/table.glb.pictures-part')) && !glbAt(join(dir, 'props/table.glb')).json.extras?.swgPictures, 'a world that is not there, a world asked for and not named, and a folder that is not there are told so, and nothing is packed');

  // The whole folder at once: every pack's models, whatever lies beside them left as it is and told of, by who reads it.
  {
    const whole = join(root, 'whole');
    copyAll(plain, whole);
    const beside = ['naboo/terrain/shaders/grss.png', 'naboo/terrain/radial.rgba', 'naboo/sky/clouds.png', 'space_naboo/space/stars.png', 'props/icons/chair.png', 'wardrobe/human_male/customize/shirt.png', 'ships/customize/hull.png', 'naboo/map.png', 'naboo/map_deep.png', 'naboo/water/side_0.png', 'props/particles/smoke.png', 'clouds/base.rgba', 'naboo/stray/what.png'];
    for (const f of beside) write(whole, f, pics.both);
    write(whole, 'wardrobe/human_male/shirt.glb', models['props/table.glb']);
    write(whole, 'stray.glb', models['props/table.glb']);
    const before = filesOf(whole);
    const all = run(['pack-pictures', install, whole, '--cores=2']);
    const after = filesOf(whole);
    const list = folderModels(whole).map(([p, f]: [string, string]) => `${p}/${f}`) as string[];
    ok(all.status === 0 && /9 models packed, 1 already/.test(all.stdout) && list.length === 10 && list.every((f) => f === 'naboo/bare.glb' || glbAt(join(whole, f)).json.extras?.swgPictures), `with no world named the step packs every pack (${all.stdout.trim().split('\n').pop()}${all.stderr.replace(/mounted.*\n/, '').slice(0, 300)})`);
    ok(inWorld.every((f) => after[f] === packed[f]) && after['talus/hut.glb'] === sha(readFileSync(join(dir, 'talus/hut.glb'))), 'to the same bytes as a world at a time, whichever came first');
    ok(beside.concat('stray.glb').every((f) => after[f] === before[f]), 'and what lies beside the models, and a model in no pack, are the bytes they were');
    const told = STAYS.map((s: { kind: string; reader: string }) => new RegExp(`(\\d+) pictures beside the models stay as they are, ${s.kind}: read by `).exec(all.stdout)?.[1] ?? '0').join();
    ok(told === '2,2,2,1,1,1,3' && /1 pictures beside the models are of a kind this step has no name for, and stay as they are: naboo\/stray\/what\.png/.test(all.stdout), `each kind left out is counted and named with who reads it, and one of no kind is named (${told})`);
    ok(STAYS.every((s: { reader: string }) => [...s.reader.matchAll(/src\/[\w/]+\.ts/g)].length > 0 && [...s.reader.matchAll(/src\/[\w/]+\.ts/g)].every(([f]) => existsSync(fileURLToPath(new URL(`../../../${f}`, import.meta.url))))), 'every reader the table names is there');
    const end = status(whole);
    ok(end.said.join() === 'pictures: ready for the graphics card in 10 of 10 models; 2 pictures in them stay as they were, being none the step can pack' && !end.ask && picturesStatus(whole).packs.length === 0, 'after which status asks for nothing of them');

    // How big a model was: what the other steps' stamps go by.
    const sizes = convertedSizes(whole);
    const was = convertedSizes(plain);
    ok(inWorld.every((f) => sizes(f) === statSync(join(plain, f)).size && was(f) === statSync(join(plain, f)).size) && sizes('naboo/none.glb') === null && sizes('props/icons/chair.png') === pics.both.length, 'a packed model is still known by the size it was converted at, a plain one and any other file by its own, and one that is not there by none');
    const unit = { format: MOBILES_FORMAT, source: { key: 'k' }, sig: 's', files: [{ path: 'naboo/hall.glb', bytes: statSync(join(plain, 'naboo/hall.glb')).size }] };
    const state = (d: string) => unitState(unit, { sig: 's', source: { key: 'k' } }, convertedSizes(d));
    ok(state(whole) === 'current' && state(plain) === 'current', 'so a unit of the mobiles whose pictures were packed is the unit it was');
    const record = readFileSync(join(whole, 'naboo', PICTURES_FILE));
    writeFileSync(join(whole, 'naboo', PICTURES_FILE), '{"format":1,"files":{}}');
    ok(state(whole) === 'current' && madeLodsKey(join(whole, 'naboo'), stamped) === stamped.madeLods.key, "and is while the record is behind it, by the model's own word");
    rmSync(join(whole, 'naboo', PICTURES_FILE));
    ok(state(whole) === 'current' && madeLodsKey(join(whole, 'naboo'), stamped) === stamped.madeLods.key, 'and with the record gone');
    writeFileSync(join(whole, 'naboo/hall.glb'), readFileSync(join(whole, 'naboo/garden.glb')));
    ok(state(whole) === 'incomplete', 'while a file that is another is told');
    copyFileSync(join(dir, 'naboo/hall.glb'), join(whole, 'naboo/hall.glb'));
    writeFileSync(join(whole, 'naboo', PICTURES_FILE), record);
    ok(/\n    size: convertedSizes\(outRoot\),/.test(readFileSync(cli, 'utf8')) && /const sizeOf = convertedSizes\(dir\);/.test(readFileSync(cli, 'utf8')), 'the mobiles command and status both go by it');

    // The scenes' step made again out of packed worlds: small copies with some pictures packed already and some new PNGs.
    const small = (shrinkModel(readFileSync(join(whole, 'naboo/hall.glb')), (side: number) => (side > 32 ? 16 : side)) as { buf: Buffer }).buf;
    write(whole, 'scenes/models/naboo/hall.glb', small);
    const kinds = (b: Buffer) => (readGlb(b).json as Gltf).images!.map((im) => (im.extras?.swgPicture ? 'packed' : im.mimeType!)).sort().join();
    const mixed = kinds(small);
    const kept = (b: Buffer) => { const g = readGlb(b) as { json: Gltf; bin: Buffer }; const i = g.json.images!.findIndex((im) => im.name === 'texture/fine.dds'); return sha(viewOf(g, i)); };
    const scene = run(['pack-pictures', install, whole, '--cores=2']);
    const made = readFileSync(join(whole, 'scenes/models/naboo/hall.glb'));
    ok(mixed === 'image/png,image/png,image/png,image/png,packed' && scene.status === 0 && /1 models packed, 10 already/.test(scene.stdout) && !/left as they are:/.test(scene.stdout.replace(/.*(worn as two|6 x 6).*/g, '')) && kinds(made) === 'packed,packed,packed,packed,packed' && kept(made) === kept(small), 'a model with some of its pictures packed already keeps those and has the rest packed');
    ok(readPictures(join(whole, 'scenes')).files['models/naboo/hall.glb'].pictures.length === 5 && /0 models packed, 11 already/.test(run(['pack-pictures', install, whole, '--cores=2']).stdout), 'and is whole by its record, with nothing left to do');
  }

  // A file another program holds open for a moment.
  const tried: string[] = [];
  const held = (times: number, code: string) => (a: string, b: string) => {
    tried.push(a + b);
    if (tried.length <= times) throw Object.assign(new Error(code), { code });
  };
  putInPlace('a', 'b', { wait: 1, rename: held(3, 'EPERM') });
  ok(tried.length === 4, 'a file held open by another program is tried again');
  tried.length = 0;
  assert.throws(() => putInPlace('a', 'b', { wait: 1, tries: 5, rename: held(99, 'EBUSY') }), /EBUSY/);
  ok(tried.length === 5, 'not for ever');
  tried.length = 0;
  assert.throws(() => putInPlace('a', 'b', { wait: 1, rename: held(99, 'ENOSPC') }), /ENOSPC/);
  ok(tried.length === 1, 'and any other fault is said at once');
  assert.throws(() => putInPlace('a', 'b', { wait: 1, rename: held(99, 'ENOENT') }), /another run is at work/);
  ok(tried.length === 2, 'a part another run took away with whose doing it is');
  ok(coresToUse(undefined) >= 1 && coresToUse(undefined) <= 8 && coresToUse(9999) < 9999 && coresToUse(1) === 1, `the step never takes every core (${coresToUse(undefined)} here, unless it is told)`);
  ok(!existsSync(join(plain, CLIENT_PICTURES_FILE)) && JSON.stringify(filesOf(plain)) === JSON.stringify(original), 'the pack nobody packed is still what it was');
} finally {
  rmSync(root, { recursive: true, force: true });
}

function viewBytes(file: string, image: number): Buffer {
  return Buffer.from(viewOf(glbAt(file), image));
}

console.log(`\n${checks} checks passed`);
