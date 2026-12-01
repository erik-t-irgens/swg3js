// The cloud bench's measures (pass 3: one library for every later cloud wave and checker). Pure functions over a picture
// `{ w, h, d }` (`d` 8-bit RGBA, row by row, as `tools/swg/png.mjs`'s `decodePng` gives it), each named and documented here
// and in the README's "The cloud bench". Ported from W2a's stand tools (`grain.mjs`, `speck.mjs`, `gdiff.mjs`, the colour
// wave's `measure.mjs`) and the shape study's `Img.cs` (`Edge`, `Outline`, `BaseLine`, `Texture`, `Column`), their methods kept
// so a number here is the number those tools gave. A box is fractions of the frame, `[x0, y0, x1, y1]`.
import { readFileSync } from 'node:fs';
import { decodePng } from '../../png.mjs';

/** sRGB byte to linear, as every tool read it. */
export const LIN = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** CIE L* of a linear luminance. */
export function Lstar(Y) {
  return Y > 0.008856 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y;
}

/** A picture from a PNG file. */
export function loadPng(file) {
  const p = decodePng(readFileSync(file));
  if (!p) throw new Error(`not an 8-bit PNG: ${file}`);
  return { w: p.width, h: p.height, d: p.rgba };
}

/** The linear luminance of the pixel at byte offset `o`. */
export function Yat(d, o) {
  return 0.2126 * LIN[d[o]] + 0.7152 * LIN[d[o + 1]] + 0.0722 * LIN[d[o + 2]];
}

/** Every pixel's L*. */
export function lumaL(img) {
  const n = img.w * img.h;
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = Lstar(Yat(img.d, i * 4));
  return L;
}

/** A box of fractions as whole pixels, the shape study's way: the corner floored, the size floored. */
export function boxPx(img, box = [0, 0, 1, 1]) {
  const x0 = Math.floor(box[0] * img.w), y0 = Math.floor(box[1] * img.h);
  const w = Math.floor((box[2] - box[0]) * img.w), h = Math.floor((box[3] - box[1]) * img.h);
  return { x0, y0, w: Math.max(1, Math.min(w, img.w - x0)), h: Math.max(1, Math.min(h, img.h - y0)) };
}

/** The central `frac` of the width (a photo's own field in a wider frame), as a new picture. */
export function cropWidth(img, frac) {
  const w = Math.round(img.w * frac), x0 = Math.round((img.w - w) / 2);
  const d = new Uint8Array(w * img.h * 4);
  for (let y = 0; y < img.h; y++) d.set(img.d.subarray((y * img.w + x0) * 4, (y * img.w + x0 + w) * 4), y * w * 4);
  return { w, h: img.h, d };
}

/** A pixel is cloud where any channel stands more than `levels` from the clouds-off twin's (the stands' mask). */
export function isCloud(a, off, o, levels = 8) {
  return Math.abs(a[o] - off[o]) > levels || Math.abs(a[o + 1] - off[o + 1]) > levels || Math.abs(a[o + 2] - off[o + 2]) > levels;
}

/**
 * **The cloud's share of the frame** (per cent): pixels more than 8 levels from the clouds-off twin in any channel, inside
 * `box` (the whole frame by default).
 */
export function cloudShare(img, off, box) {
  const b = boxPx(img, box);
  let n = 0;
  for (let y = b.y0; y < b.y0 + b.h; y++) for (let x = b.x0; x < b.x0 + b.w; x++) if (isCloud(img.d, off.d, (y * img.w + x) * 4)) n++;
  return r2((100 * n) / (b.w * b.h));
}

const r2 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);
const r3 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1000) / 1000);
const med = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((p, q) => p - q);
  return s[s.length >> 1];
};

/**
 * **Grain** (W2a's maker, `grain.mjs`): the picture cut into 24 by 24 tiles inside `box`; a tile is cloud where over half its
 * pixels stand off the clouds-off twin (every tile when no twin is given); a lit patch where its mean L* is in the brightest
 * fifth of the cloud tiles and no pixel is clipped (L* 99). Each tile's grain is the spread of L* after each pixel's 5 by 5
 * mean is taken out (so the billows' shading does not count, only what changes pixel to pixel). `grain` is the median over
 * the lit tiles (the lit-patch spread), `grainAll` over every cloud tile (the all-cloud spread), `spread` the lit tiles'
 * plain spread, `edgeGrain` the median over tiles a fifth to four fifths cloud (with a twin).
 */
export function grain(img, { box = [0, 0, 1, 1], off = null, tile = 24 } = {}) {
  const L = lumaL(img);
  const W = img.w;
  const x0 = Math.floor(box[0] * img.w), y0 = Math.floor(box[1] * img.h), x1 = Math.floor(box[2] * img.w), y1 = Math.floor(box[3] * img.h);
  const T = tile;
  const tiles = [];
  const edges = [];
  for (let ty = y0 + 2; ty + T + 2 <= y1; ty += T) {
    for (let tx = x0 + 2; tx + T + 2 <= x1; tx += T) {
      let cloud = 0, clip = false, sum = 0, sum2 = 0, rs = 0, rs2 = 0, n = 0;
      for (let y = ty; y < ty + T; y++) {
        for (let x = tx; x < tx + T; x++) {
          const i = y * W + x;
          const v = L[i];
          if (v > 99) clip = true;
          if (off && isCloud(img.d, off.d, i * 4)) cloud++;
          let m = 0;
          for (let yy = -2; yy <= 2; yy++) for (let xx = -2; xx <= 2; xx++) m += L[(y + yy) * W + x + xx];
          const r = v - m / 25;
          sum += v; sum2 += v * v; rs += r; rs2 += r * r; n++;
        }
      }
      const mean = sum / n;
      const g = Math.sqrt(Math.max(0, rs2 / n - (rs / n) ** 2));
      if (off && cloud >= n * 0.2 && cloud <= n * 0.8 && !clip) edges.push(g);
      if (off && cloud < n * 0.5) continue;
      if (clip) continue;
      tiles.push({ mean, spread: Math.sqrt(Math.max(0, sum2 / n - mean * mean)), grain: g });
    }
  }
  tiles.sort((a, b) => b.mean - a.mean);
  const lit = tiles.slice(0, Math.max(1, Math.ceil(tiles.length / 5)));
  return {
    tiles: tiles.length,
    lit: tiles.length ? lit.length : 0,
    litL: r2(med(lit.map((t) => t.mean))),
    grain: r2(med(lit.map((t) => t.grain))),
    spread: r2(med(lit.map((t) => t.spread))),
    grainAll: r2(med(tiles.map((t) => t.grain))),
    edgeTiles: edges.length,
    edgeGrain: r2(med(edges)),
  };
}

/**
 * **Speck share** (W2a's skeptic, `speck.mjs`): 24 by 24 tiles inside `box`; with a twin, a tile is a rim tile where a fifth to
 * four fifths of its pixels are cloud and a body tile where over nine tenths are (every tile is one set, `all`, without one).
 * `speck` is the share of pixels whose L* (on the frame halved, the trace's own size) stands more than 1.5 from the median of
 * its 3 by 3 neighbours, less the same share of the twin's same pixels (the sky's own dither), per cent. With `next` (a second
 * shot 0.4 s later, the view, clock and eye held) `flicker50` and `flicker90` are the median and 90th centile of |L* change|.
 */
export function speck(img, { box = [0, 0, 1, 1], off = null, next = null, tile = 24 } = {}) {
  const W = img.w, H = img.h;
  const half = (A) => {
    const w = W >> 1, h = H >> 1, o = new Float32Array(W * H);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = 2 * y * W + 2 * x;
      const v = (A[i] + A[i + 1] + A[i + W] + A[i + W + 1]) / 4;
      o[i] = o[i + 1] = o[i + W] = o[i + W + 1] = v;
    }
    return o;
  };
  const nb = new Float32Array(9);
  const outlier = (L, i) => {
    let k = 0;
    for (let yy = -2; yy <= 2; yy += 2) for (let xx = -2; xx <= 2; xx += 2) nb[k++] = L[i + yy * W + xx];
    nb.sort();
    return Math.abs(L[i] - nb[4]) > 1.5;
  };
  const L = lumaL(img), L0 = off ? lumaL(off) : null, L2 = next ? lumaL(next) : null;
  const Lh = half(L), L0h = L0 ? half(L0) : null;
  const T = tile;
  const x0 = Math.floor(box[0] * W) + 4, y0 = Math.floor(box[1] * H) + 4, x1 = Math.floor(box[2] * W) - 4, y1 = Math.floor(box[3] * H) - 4;
  const mk = () => ({ tiles: 0, n: 0, sp: 0, sp0: 0, fl: [] });
  const acc = off ? { rim: mk(), body: mk() } : { all: mk() };
  for (let ty = y0; ty + T <= y1; ty += T) for (let tx = x0; tx + T <= x1; tx += T) {
    let c = 0;
    if (off) for (let y = ty; y < ty + T; y++) for (let x = tx; x < tx + T; x++) if (isCloud(img.d, off.d, (y * W + x) * 4)) c++;
    const f = c / (T * T);
    const a = !off ? acc.all : f >= 0.2 && f <= 0.8 ? acc.rim : f > 0.9 ? acc.body : null;
    if (!a) continue;
    a.tiles++;
    for (let y = ty; y < ty + T; y++) for (let x = tx; x < tx + T; x++) {
      const i = y * W + x;
      a.n++;
      if (outlier(Lh, i)) a.sp++;
      if (L0h && outlier(L0h, i)) a.sp0++;
      if (L2) a.fl.push(Math.abs(L[i] - L2[i]));
    }
  }
  const q = (a, f) => {
    if (!a.length) return null;
    const s = Float32Array.from(a).sort();
    return r2(s[Math.min(s.length - 1, Math.floor(f * s.length))]);
  };
  const out = {};
  for (const [k, a] of Object.entries(acc)) out[k] = { tiles: a.tiles, speck: a.n ? r2((100 * (a.sp - a.sp0)) / a.n) : null, flicker50: L2 && a.n ? q(a.fl, 0.5) : null, flicker90: L2 && a.n ? q(a.fl, 0.9) : null };
  return out;
}

/** Every pixel's linear colour and luminance, for the colour boxes. */
function px5(img, o, off) {
  return [Yat(img.d, o), LIN[img.d[o]], LIN[img.d[o + 1]], LIN[img.d[o + 2]], off ? Yat(off.d, o) : 0];
}

/** The brightest and darkest tenth of a set of pixels (each [Y, r, g, b, Y of the twin]), the colour wave's way. */
function tenths(px) {
  px.sort((a, b) => a[0] - b[0]);
  const n = px.length, t = Math.max(1, Math.floor(n / 10));
  const mean = (a, b) => {
    let y = 0, r = 0, g = 0, bb = 0, s = 0;
    for (let j = a; j < b; j++) { y += px[j][0]; r += px[j][1]; g += px[j][2]; bb += px[j][3]; s += px[j][4]; }
    const k = b - a;
    return { y: y / k, r: r / k, g: g / k, b: bb / k, s: s / k };
  };
  const warm = (m) => (m.r - m.b) / (m.r + m.g + m.b + 1e-9);
  const dk = mean(0, t), br = mean(n - t, n), all = mean(0, n);
  return { n, litL: r3(Lstar(br.y)), litWarm: r3(warm(br)), darkL: r3(Lstar(dk.y)), darkWarm: r3(warm(dk)), darkVsLit: r3(dk.y / br.y), Lp95: r3(Lstar(px[Math.min(n - 1, Math.floor(0.95 * n))][0])), meanY: all.y, litY: br.y, litSkyBehind: br.s > 0 ? r3(br.y / br.s) : null, litColour: [1, r3(br.g / br.r), r3(br.b / br.r)] };
}

function boxPixels(img, bx, off) {
  const [a, b, c, d] = bx;
  const px = [];
  for (let y = Math.floor(b * img.h); y < Math.ceil(d * img.h); y++) for (let x = Math.floor(a * img.w); x < Math.ceil(c * img.w); x++) px.push(px5(img, (y * img.w + x) * 4, off));
  return px;
}

/**
 * **Colour in a stand's boxes** (the colour wave's `measure.mjs`, the photo reader's method): `boxes` as on his photo (`cloud`,
 * `sky` and any others, fractions of the frame after the photo's own field is cut out of ours). `box`: the cloud box's lit and
 * dark tenth by luminance, their L* and warmth (R − B) / (R + G + B) of the mean linear colour, `darkVsLit`, `litVsSky` (the lit
 * tenth's luminance over the sky box's mean) and the sky's L*; each extra box's L*, its mean over the cloud box's mean and over
 * the sky's. `mask` (with a twin): the same over the cloud's own pixels, `litSkyBehind` (the lit tenth over the twin's luminance
 * under it) and the cloud's `share` of the frame.
 */
export function colourBoxes(img, { boxes, off = null } = {}) {
  const row = { box: null, mask: null, extra: {} };
  const cb = tenths(boxPixels(img, boxes.cloud, null));
  let skyY = null;
  if (boxes.sky) {
    const s = boxPixels(img, boxes.sky, null);
    skyY = s.reduce((a, p) => a + p[0], 0) / s.length;
  }
  row.box = { ...cb, litVsSky: skyY ? r3(cb.litY / skyY) : null, skyL: skyY ? r3(Lstar(skyY)) : null };
  for (const [nm, bx] of Object.entries(boxes)) {
    if (nm === 'cloud' || nm === 'sky' || !bx) continue;
    const e = tenths(boxPixels(img, bx, null));
    row.extra[nm] = { L: r3(Lstar(e.meanY)), ofCloudMean: r3(e.meanY / cb.meanY), ofSky: skyY ? r3(e.meanY / skyY) : null, litWarm: e.litWarm };
  }
  if (off) {
    const px = [];
    for (let i = 0; i < img.w * img.h; i++) {
      const o = i * 4;
      if (!isCloud(img.d, off.d, o)) continue;
      px.push(px5(img, o, off));
    }
    if (px.length > 200) {
      const m = tenths(px);
      m.share = r3((100 * px.length) / (img.w * img.h));
      row.mask = m;
    }
  }
  for (const r of [row.box, row.mask]) if (r) { delete r.meanY; delete r.litY; }
  return row;
}

/** The shape study's linear picture over a box, and its cloudness, 1 − (B − R) / (R + G + B): cloud near 1, blue sky lower. */
function cloudnessOf(img, b) {
  const c = new Float64Array(b.w * b.h);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const o = ((b.y0 + y) * img.w + b.x0 + x) * 4;
    const r = LIN[img.d[o]], g = LIN[img.d[o + 1]], bl = LIN[img.d[o + 2]];
    c[y * b.w + x] = 1 - (bl - r) / (r + g + bl + 1e-6);
  }
  return c;
}

/** The cloud and sky threshold of a box: the midpoint of its 5th and 95th percentile cloudness, and the two. */
function thresholdOf(c) {
  const s = Float64Array.from(c).sort();
  const lo = s[Math.floor(s.length * 0.05)], hi = s[Math.floor(s.length * 0.95)];
  return { th: (lo + hi) / 2, lo, hi };
}

/** Cloud islands (`val` true) or sky holes (false) under `most` px not touching the box's edge (4-neighbour). */
function specksOf(m, w, h, val, most) {
  const seen = new Uint8Array(w * h);
  const st = [];
  let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i0 = y * w + x;
    if (seen[i0] || m[i0] !== (val ? 1 : 0)) continue;
    let size = 0, edge = false;
    st.push(i0); seen[i0] = 1;
    while (st.length) {
      const q = st.pop(); const qy = (q / w) | 0, qx = q - qy * w; size++;
      if (qy === 0 || qx === 0 || qy === h - 1 || qx === w - 1) edge = true;
      const nb = [qy > 0 ? q - w : -1, qy < h - 1 ? q + w : -1, qx > 0 ? q - 1 : -1, qx < w - 1 ? q + 1 : -1];
      for (const j of nb) {
        if (j < 0 || seen[j] || m[j] !== (val ? 1 : 0)) continue;
        seen[j] = 1; st.push(j);
      }
    }
    if (size < most && !edge) n++;
  }
  return n;
}

/**
 * **Edge, specks and holes** (`Img.cs` `Edge`): over a box holding clouds on a blue sky, the cloud and sky threshold; the
 * edge's width at each crossing as the box's cloud-to-sky contrast over the steepest cloudness gradient within a pixel (for a
 * linear ramp or a Gaussian blur, the 10 to 90% width within a few percent), `edgePx` its quartiles; the boundary's box
 * counts `N` at cells of 1 to 128 px and its local dimension per octave `D`; `specksPer1000` and `holesPer1000`, cloud islands
 * and sky holes under `speckPx` (the study's 16 on our 1584-wide shots, 30 on his photos) per 1,000 boundary pixels.
 * `edgeDeg` is the median width in degrees when `degPerPx` is given (**the edge angle**, read against the box's distance).
 */
export function edge(img, box, { speckPx = 16, degPerPx = null } = {}) {
  const b = boxPx(img, box);
  const { w, h } = b;
  const c = cloudnessOf(img, b);
  const { th, lo, hi } = thresholdOf(c);
  const dl = hi - lo;
  const m = new Uint8Array(w * h);
  let area = 0;
  for (let i = 0; i < w * h; i++) { m[i] = c[i] > th ? 1 : 0; area += m[i]; }
  const wid = [];
  let boundary = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (!(m[i] !== m[i + 1] || m[i] !== m[i + w])) continue;
    boundary++;
    let gmax = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const yy = y + dy, xx = x + dx;
      if (yy < 1 || yy >= h - 1 || xx < 1 || xx >= w - 1) continue;
      const gx = (c[yy * w + xx + 1] - c[yy * w + xx - 1]) * 0.5, gy = (c[(yy + 1) * w + xx] - c[(yy - 1) * w + xx]) * 0.5;
      const g = Math.sqrt(gx * gx + gy * gy);
      if (g > gmax) gmax = g;
    }
    if (gmax > 1e-6) wid.push(Math.min(dl / gmax, 200));
  }
  wid.sort((p, q) => p - q);
  const N = {};
  const counts = [];
  for (let s = 1; s <= 128; s *= 2) {
    let n = 0;
    for (let by = 0; by + s <= h; by += s) for (let bx = 0; bx + s <= w; bx += s) {
      let any = false, none = false;
      for (let y = by; y < by + s && !(any && none); y++) for (let x = bx; x < bx + s; x++) { if (m[y * w + x]) any = true; else none = true; if (any && none) break; }
      if (any && none) n++;
    }
    counts.push(n);
    N[s] = n;
  }
  const D = {};
  for (let i = 1; i < counts.length - 1; i++) {
    const s = 1 << i;
    D[`${s}-${2 * s}`] = counts[i + 1] > 0 && counts[i] > 0 ? r2(Math.log2(counts[i] / counts[i + 1])) : null;
  }
  const islands = specksOf(m, w, h, true, speckPx), holes = specksOf(m, w, h, false, speckPx);
  const q = (f) => (wid.length > 8 ? r2(wid[Math.floor(wid.length * f)]) : null);
  const edgePx = wid.length > 8 ? { q25: q(0.25), median: q(0.5), q75: q(0.75) } : null;
  return {
    box: [b.x0, b.y0, w, h],
    threshold: r3(th), contrast: r3(dl), cloudShare: r3(area / (w * h)), boundaryPx: boundary,
    edgePx, edgeDeg: edgePx && degPerPx ? r3(edgePx.median * degPerPx) : null,
    N, D, specks: islands, holes,
    specksPer1000: r2(boundary > 0 ? (islands * 1000) / boundary : 0),
    holesPer1000: r2(boundary > 0 ? (holes * 1000) / boundary : 0),
  };
}

/** An outline's mean over `s` columns about `i` (the shape study's `Smooth`; NaN at an end or across a gap). */
function smoothAt(v, i, s) {
  if (s <= 1) return v[i];
  const a = i - (s >> 1), b = i + (s >> 1);
  if (a < 0 || b >= v.length) return NaN;
  let acc = 0;
  for (let k = a; k <= b; k++) { if (Number.isNaN(v[k])) return NaN; acc += v[k]; }
  return acc / (b - a + 1);
}

/**
 * An outline's roughness at sizes 1, 2, 4 ... px (`Img.cs` `Rough`): the RMS of the outline smoothed at s less smoothed at
 * 2s, over runs of valid samples (a band: how much it wiggles at each size), up to the size with fewer than 8 samples.
 */
export function roughness(v) {
  const out = {};
  for (let s = 1; s <= 256; s *= 2) {
    let acc = 0, cnt = 0;
    for (let i = 0; i < v.length; i++) {
      const a = smoothAt(v, i, s), b = smoothAt(v, i, 2 * s);
      if (Number.isNaN(a) || Number.isNaN(b)) continue;
      acc += (a - b) * (a - b); cnt++;
    }
    if (cnt < 8) break;
    out[s] = r2(Math.sqrt(acc / cnt));
  }
  return out;
}

/**
 * **Roughness growth H and the fine-to-billow ratio** (the shape study): the growth of an outline's roughness from 2 to 32 px
 * written as a power, `H = log(r32 / r2) / log 16` (his 0.49 to 0.65: billows on billows), and `fineToBillow` = r2 / r32 (his
 * 0.16 to 0.26).
 */
export function roughGrowth(rough) {
  const a = rough?.[2], b = rough?.[32];
  if (!(a > 0) || !(b > 0)) return { H: null, fineToBillow: null };
  return { H: r3(Math.log(b / a) / Math.log(16)), fineToBillow: r3(a / b) };
}

/** The straight fit of a line of rows (NaN where none), and the rows' RMS about it (`Img.cs` `LineFit`). */
export function lineFit(v) {
  let sx = 0, sy = 0, sxx = 0, sxy = 0, n = 0;
  for (let i = 0; i < v.length; i++) if (!Number.isNaN(v[i])) { sx += i; sy += v[i]; sxx += i * i; sxy += i * v[i]; n++; }
  if (n < 8) return null;
  const d = n * sxx - sx * sx;
  const k = (n * sxy - sx * sy) / d, b0 = (sy - k * sx) / n;
  let acc = 0;
  for (let i = 0; i < v.length; i++) if (!Number.isNaN(v[i])) { const e = v[i] - (k * i + b0); acc += e * e; }
  return { n, slope: r3(k), rmsPx: r2(Math.sqrt(acc / n)) };
}

/**
 * **Outline** (`Img.cs` `Outline`): in a box of clouds on blue sky, each column's topmost cloud pixel (the top outline) and
 * lowest (the base); the top edge's 10 to 90% width along the column, the top's and the base's roughness by size (with H and
 * the fine-to-billow ratio of the top), the base's straight fit, and the box's lit and dark tenth of the cloud pixels.
 */
export function outline(img, box) {
  const b = boxPx(img, box);
  const { w, h } = b;
  const c = cloudnessOf(img, b);
  const { th } = thresholdOf(c);
  const top = [], bas = [], widths = [];
  for (let x = 0; x < w; x++) {
    let t = -1, bs = -1;
    for (let y = 0; y < h; y++) if (c[y * w + x] > th) { t = y; break; }
    for (let y = h - 1; y >= 0; y--) if (c[y * w + x] > th) { bs = y; break; }
    top.push(t > 0 && t < h - 1 ? t : NaN);
    bas.push(bs > 0 && bs < h - 1 ? bs : NaN);
    if (t > 3 && t < h - 4) {
      let sky = 0, cl = 0, ns = 0, nc = 0;
      for (let y = Math.max(0, t - 40); y < t - 10; y++) { sky += c[y * w + x]; ns++; }
      for (let y = t + 10; y < Math.min(h, t + 40); y++) { cl += c[y * w + x]; nc++; }
      if (ns > 5 && nc > 5) {
        sky /= ns; cl /= nc;
        if (cl - sky > 0.05) {
          const a10 = sky + 0.1 * (cl - sky), a90 = sky + 0.9 * (cl - sky);
          let y10 = -1, y90 = -1;
          for (let y = Math.max(0, t - 40); y < Math.min(h, t + 40); y++) { if (y10 < 0 && c[y * w + x] > a10) y10 = y; if (y90 < 0 && c[y * w + x] > a90) { y90 = y; break; } }
          if (y10 >= 0 && y90 >= 0) widths.push(y90 - y10);
        }
      }
    }
  }
  widths.sort((p, q) => p - q);
  const topRough = roughness(top);
  const lum = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (c[y * w + x] > th) lum.push(Yat(img.d, ((b.y0 + y) * img.w + b.x0 + x) * 4));
  lum.sort((p, q) => p - q);
  let tenthsOut = null;
  if (lum.length > 20) {
    const n10 = Math.floor(lum.length / 10);
    let litY = 0, darkY = 0;
    for (let i = 0; i < n10; i++) { darkY += lum[i]; litY += lum[lum.length - 1 - i]; }
    litY /= n10; darkY /= n10;
    tenthsOut = { cloudPx: lum.length, litL: r2(Lstar(litY)), darkL: r2(Lstar(darkY)), darkOverLit: r3(darkY / litY) };
  }
  return {
    box: [b.x0, b.y0, w, h], threshold: r3(th),
    edge1090px: widths.length > 4 ? { n: widths.length, q25: widths[widths.length >> 2], median: widths[widths.length >> 1], q75: widths[(widths.length * 3) >> 2] } : null,
    topRough, ...roughGrowth(topRough), baseRough: roughness(bas), baseFit: lineFit(bas), ...(tenthsOut ?? {}),
  };
}

/**
 * **Base-line RMS** (`Img.cs` `BaseLine`): in each column of a box, the row of the steepest rise in L* going down (`sign` 1: a
 * darker base over lighter below; −1 a fall), on a column smoothed over 5 px and 9 columns; the line fitted through them and
 * the rows' RMS about it, in px and as `rmsShare`, a share of the box's width (his 1192's 2.3%), with the rise's median size.
 */
export function baseLine(img, box, { sign = 1 } = {}) {
  const b = boxPx(img, box);
  const { w, h } = b;
  const L = new Float64Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) L[y * w + x] = Lstar(Yat(img.d, ((b.y0 + y) * img.w + b.x0 + x) * 4));
  const rows = [], rises = [];
  for (let x = 4; x < w - 4; x++) {
    let best = 0, by = -1;
    for (let y = 5; y < h - 5; y++) {
      let up = 0, dn = 0;
      for (let dx = -4; dx <= 4; dx++) for (let k = 1; k <= 5; k++) { up += L[(y - k) * w + x + dx]; dn += L[(y + k) * w + x + dx]; }
      const d = (sign * (dn - up)) / 45;
      if (d > best) { best = d; by = y; }
    }
    rows.push(by >= 0 ? by : NaN);
    if (by >= 0) rises.push(best);
  }
  rises.sort((p, q) => p - q);
  const fit = lineFit(rows);
  return { box: [b.x0, b.y0, w, h], fit, widthPx: w, rmsShare: fit ? r3(fit.rmsPx / w) : null, riseMedianL: rises.length ? r2(rises[rises.length >> 1]) : 0 };
}

/**
 * **Texture scales** (`Img.cs` `Texture`): L* less its 41 px box mean (the slow gradient), then the autocorrelation along x and
 * along y; `Lx` and `Ly` the lags (px) where each first falls under a half, `rmsL` the detrended L*'s RMS, `ratio` Ly / Lx (near
 * one: seen face on; under one, flattened, as a layer seen at a slant flattens by the sine of the elevation: his 1173's rows
 * 0.67 to 0.28). Also `minX` and `minY`, the lags of the first minimum (half a period of a regular field).
 */
export function texture(img, box) {
  const W = img.w, H = img.h;
  const x0 = Math.floor(box[0] * W), x1 = Math.floor(box[2] * W), y0 = Math.floor(box[1] * H), y1 = Math.floor(box[3] * H);
  const w = x1 - x0, h = y1 - y0, R = 20;
  const L = new Float64Array(W * H);
  for (let y = Math.max(0, y0 - R); y < Math.min(H, y1 + R); y++) for (let x = Math.max(0, x0 - R); x < Math.min(W, x1 + R); x++) L[y * W + x] = Lstar(Yat(img.d, (y * W + x) * 4));
  const tmp = new Float64Array(W * H);
  for (let y = Math.max(0, y0 - R); y < Math.min(H, y1 + R); y++) for (let x = x0; x < x1; x++) {
    let a = 0, n = 0;
    for (let k = -R; k <= R; k++) { const xx = x + k; if (xx < 0 || xx >= W) continue; a += L[y * W + xx]; n++; }
    tmp[y * W + x] = a / n;
  }
  const d = new Float64Array(w * h);
  let mean = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    let a = 0, n = 0;
    for (let k = -R; k <= R; k++) { const yy = y + k; if (yy < 0 || yy >= H) continue; a += tmp[yy * W + x]; n++; }
    d[(y - y0) * w + x - x0] = L[y * W + x] - a / n;
    mean += L[y * W + x];
  }
  mean /= w * h;
  let v0 = 0;
  for (let i = 0; i < w * h; i++) v0 += d[i] * d[i];
  const rms = Math.sqrt(v0 / (w * h));
  const ac = (dx, dy) => {
    let s = 0, a2 = 0, b2 = 0;
    for (let y = 0; y + dy < h; y++) for (let x = 0; x + dx < w; x++) { const p = d[y * w + x], q = d[(y + dy) * w + x + dx]; s += p * q; a2 += p * p; b2 += q * q; }
    return s / Math.sqrt(a2 * b2 + 1e-12);
  };
  let lx = -1, ly = -1, minX = -1, minY = -1;
  let prev = 1;
  for (let k = 1; k < Math.min(w >> 1, 200); k++) { const a = ac(k, 0); if (lx < 0 && a < 0.5) lx = k; if (lx > 0 && minX < 0 && a > prev) { minX = k - 1; break; } prev = a; }
  prev = 1;
  for (let k = 1; k < Math.min(h >> 1, 200); k++) { const a = ac(0, k); if (ly < 0 && a < 0.5) ly = k; if (ly > 0 && minY < 0 && a > prev) { minY = k - 1; break; } prev = a; }
  return { strip: [x0, x1, y0, y1], meanL: r2(mean), rmsL: r2(rms), Lx: lx, Ly: ly, ratio: lx > 0 && ly > 0 ? r2(ly / lx) : null, minX, minY };
}

/**
 * **Element angle** (W2c's V8; the WMO's rule for elements over 30 degrees up: altocumulus 1 to 5 degrees): the texture's
 * first-minimum lag along x and y (half a period of a regular field, a cell's own width) in degrees, their mean as `elementDeg`;
 * `halfDeg` the same of the half-correlation lags.
 */
export function elementAngle(img, box, degPerPx) {
  const t = texture(img, box);
  const both = (a, b) => (a > 0 && b > 0 ? (a + b) / 2 : a > 0 ? a : b > 0 ? b : null);
  const e = both(t.minX, t.minY), hf = both(t.Lx, t.Ly);
  return { ...t, elementDeg: e === null ? null : r2(e * degPerPx), halfDeg: hf === null ? null : r2(hf * degPerPx) };
}

/** A vertical profile of L* and cloudness down a column band (`Img.cs` `Column`), averaged over its width, every `step` px. */
export function column(img, box, step = 1) {
  const W = img.w, H = img.h;
  const x0 = Math.floor(box[0] * W), x1 = Math.floor(box[2] * W), y0 = Math.floor(box[1] * H), y1 = Math.floor(box[3] * H);
  const rows = [];
  for (let y = y0; y < y1; y += step) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let x = x0; x < x1; x++) { const o = (y * W + x) * 4; r += LIN[img.d[o]]; g += LIN[img.d[o + 1]]; b += LIN[img.d[o + 2]]; n++; }
    r /= n; g /= n; b /= n;
    rows.push([y, Lstar(0.2126 * r + 0.7152 * g + 0.0722 * b), 1 - (b - r) / (r + g + b + 1e-6)]);
  }
  return rows;
}

/** The middle of a list (the mean of the two middle values when the count is even), or null when empty. */
export function median(a) {
  const s = a.filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((p, q) => p - q);
  if (!s.length) return null;
  const k = s.length >> 1;
  return s.length & 1 ? s[k] : (s[k - 1] + s[k]) / 2;
}

/**
 * The seams of a profile's run of rows `lo` to `hi` (the shape study's band minima): each row the lowest within 4 rows, then
 * every seam whose shallower side (the brightest row between it and the seam or run end beside it, less its own value) is
 * under `prom` merged into its tooth, the shallowest first, until each stands at least `prom` under both sides.
 */
function seamsOf(v, lo, hi, prom) {
  const s = [];
  for (let i = lo + 1; i < hi; i++) {
    let low = true;
    for (let j = Math.max(lo, i - 4); j <= Math.min(hi, i + 4) && low; j++) if (v[j] < v[i] || (v[j] === v[i] && j < i)) low = false;
    if (low) s.push(i);
  }
  const most = (a, b) => { let m = -Infinity; for (let j = a; j <= b; j++) if (v[j] > m) m = v[j]; return m; };
  for (;;) {
    let worst = -1, wv = Infinity;
    for (let k = 0; k < s.length; k++) {
      const a = k > 0 ? s[k - 1] : lo, b = k < s.length - 1 ? s[k + 1] : hi;
      const side = Math.min(most(a, s[k]), most(s[k], b)) - v[s[k]];
      if (side < prom && side < wv) { wv = side; worst = k; }
    }
    if (worst < 0) return s;
    s.splice(worst, 1);
  }
}

/**
 * **Band sawtooth down a column** (W2c's bands, read the shape study's way: "each band brightens downward over some 12 px, then
 * drops over 6 to 8 px: a sawtooth about 3 L* deep", `shape-study.md`, off `Img.cs` `Column` down W2a's noon close-away). The
 * column band's L* profile (`column`), smoothed over 3 px (the pixel noise); rows inside the cloud (cloudness over the band's
 * threshold, 12 px clear of a cloud and sky change) are kept, every row where the band holds no blue sky. The seams are the
 * profile's minima, each the lowest row within 4 px and at least 0.5 L* under the brightest row between it and each seam beside
 * it (a shallower dip is merged into its tooth); a tooth runs from one seam down to the next, 6 to 60 px on. `depthL` is the
 * median over the teeth of the rise from the seam above to the tooth's brightest row (the study's "about 3 L*": its own picture
 * reads 2.78 here), `dropL` the median fall from there to the seam below, `risePx` and `dropPx` their lengths, `periodPx` the
 * median spacing of the seams, `seams` their rows, `teeth` how many (none: no bands, `depthL` 0). Wanted: under 1 L*.
 *
 * `residualL` is the bench's first reading, kept beside it under its own name: the profile less its 41 px running mean, then
 * the median over whole periods of each period's highest less lowest residual (`residualPeriodPx` the residual's first
 * autocorrelation peak between 6 and 60 px over 0.2, 20 px without one; `rmsL` its RMS; `rows` and `span` the rows it reads,
 * 20 clear of each end). It counts the heap's own shading and a top edge the running mean cannot follow as well as the bands,
 * and reads about twice the study's on the same picture (W2a's own close-away: 6.3 against 2.78).
 */
export function sawtooth(img, box) {
  const prof = column(img, box, 1);
  const n = prof.length;
  const Lc = prof.map((p) => p[1]);
  const cn = prof.map((p) => p[2]);
  const t = thresholdOf(Float64Array.from(cn));
  // A band with no blue sky in it (its 5th percentile cloudness 0.92 or more, a grey or cream cloud's) keeps every row.
  const th = t.lo >= 0.92 || t.hi - t.lo < 0.05 ? -Infinity : t.th;
  const run = (a, R) => a.map((_, i) => { let s = 0, k = 0; for (let j = i - R; j <= i + R; j++) if (j >= 0 && j < n) { s += a[j]; k++; } return s / k; });
  const inside = cn.map((v) => v > th);
  const clear = inside.map((v, i) => { if (!v) return false; for (let j = i - 12; j <= i + 12; j++) if (j >= 0 && j < n && !inside[j]) return false; return true; });
  // The study's reading: seams and teeth on the profile smoothed over 3 px, over every run of clear rows.
  const sm = run(Lc, 1);
  const rises = [], drops = [], riseLen = [], dropLen = [], gaps = [], seamRows = [];
  let clearRows = 0;
  for (let i = 0; i < n; ) {
    if (!clear[i]) { i++; continue; }
    let j = i;
    while (j + 1 < n && clear[j + 1]) j++;
    clearRows += j - i + 1;
    if (j - i >= 12) {
      const seams = seamsOf(sm, i, j, 0.5);
      for (const k of seams) seamRows.push(prof[k][0]);
      for (let k = 0; k + 1 < seams.length; k++) {
        const a = seams[k], b = seams[k + 1];
        if (b - a < 6 || b - a > 60) continue;
        let p = a + 1;
        for (let q = a + 1; q < b; q++) if (sm[q] > sm[p]) p = q;
        rises.push(sm[p] - sm[a]); drops.push(sm[p] - sm[b]); riseLen.push(p - a); dropLen.push(b - p); gaps.push(b - a);
      }
    }
    i = j + 1;
  }
  const study = clearRows < 24
    ? { teeth: 0, depthL: null, dropL: null, risePx: null, dropPx: null, periodPx: null, seams: [] }
    : { teeth: rises.length, depthL: rises.length ? r2(median(rises)) : 0, dropL: rises.length ? r2(median(drops)) : 0, risePx: median(riseLen), dropPx: median(dropLen), periodPx: median(gaps), seams: seamRows };
  // The bench's first reading: the residual off a 41 px running mean, 20 rows clear of each end.
  const trend = run(Lc, 20);
  const res = run(Lc.map((v, i) => v - trend[i]), 1);
  const idx = [];
  for (let i = 0; i < n; i++) if (clear[i] && i >= 20 && i < n - 20) idx.push(i);
  if (idx.length < 24) return { ...study, rows: idx.length, residualL: null, residualPeriodPx: null, rmsL: null };
  // The longest run of kept rows carries the autocorrelation and the periods.
  let best = [0, -1], s = idx[0];
  for (let k = 1; k <= idx.length; k++) if (k === idx.length || idx[k] !== idx[k - 1] + 1) { if (idx[k - 1] - s > best[1] - best[0]) best = [s, idx[k - 1]]; if (k < idx.length) s = idx[k]; }
  const seg = res.slice(best[0], best[1] + 1);
  const m = seg.reduce((a, v) => a + v, 0) / seg.length;
  const z = seg.map((v) => v - m);
  const rms = Math.sqrt(z.reduce((a, v) => a + v * v, 0) / z.length);
  const ac = (lag) => { let a = 0, a2 = 0, b2 = 0; for (let i = 0; i + lag < z.length; i++) { a += z[i] * z[i + lag]; a2 += z[i] * z[i]; b2 += z[i + lag] * z[i + lag]; } return a / Math.sqrt(a2 * b2 + 1e-12); };
  let period = null;
  for (let lag = 6; lag <= Math.min(60, (z.length >> 1)); lag++) {
    const a = ac(lag);
    if (a > 0.2 && a >= ac(lag - 1) && a >= ac(lag + 1)) { period = lag; break; }
  }
  let depth = null;
  const P = period ?? 20;
  const depths = [];
  for (let i = 0; i + P <= z.length; i += P) { let lo = Infinity, hi = -Infinity; for (let j = i; j < i + P; j++) { lo = Math.min(lo, z[j]); hi = Math.max(hi, z[j]); } depths.push(hi - lo); }
  if (depths.length) depth = med(depths);
  return { ...study, rows: z.length, span: [prof[best[0]][0], prof[best[1]][0]], residualL: r2(depth), residualPeriodPx: period, rmsL: r2(rms) };
}

/**
 * **Ghost share** (W2a's skeptic, `gdiff.mjs`): a frame drawn in motion against the same pose stood still and settled: the mean
 * |ΔL*| over the frame, the signed mean (positive: the moving frame lighter, a bright cloud's trail over sky) and `over6`, the
 * share of pixels more than 6 L* off the settled frame (per cent; a trail or a smear shows as a band of these behind an edge).
 * `diff` (when asked) is a grey picture of |ΔL*| times 8 for the page.
 */
export function ghost(moving, still, { picture = false } = {}) {
  const n = moving.w * moving.h;
  let s = 0, sg = 0, big = 0;
  const img = picture ? new Uint8Array(n * 4) : null;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const d = Lstar(Yat(moving.d, o)) - Lstar(Yat(still.d, o));
    s += Math.abs(d); sg += d; if (Math.abs(d) > 6) big++;
    if (img) { const v = Math.min(255, Math.abs(d) * 8); img[o] = img[o + 1] = img[o + 2] = v; img[o + 3] = 255; }
  }
  return { meanAbs: r2(s / n), signed: r2(sg / n), over6: r2((100 * big) / n), ...(img ? { diff: { w: moving.w, h: moving.h, d: img } } : {}) };
}

/**
 * **Frame change** (the settle's measure): the mean |ΔL*| between two frames of the same size over the pixels `mask` marks
 * (every pixel without one), and `over2`, the share of those more than 2 L* apart (per cent). The bench takes small captures
 * about 150 ms apart and hands each change to `settleStep`.
 */
export function frameChange(a, b, mask = null) {
  let s = 0, big = 0, n = 0;
  for (let i = 0; i < a.w * a.h; i++) {
    if (mask && !mask[i]) continue;
    const o = i * 4;
    const d = Math.abs(Lstar(Yat(a.d, o)) - Lstar(Yat(b.d, o)));
    s += d; if (d > 2) big++; n++;
  }
  return { n, meanAbs: n ? s / n : 0, over2: n ? (100 * big) / n : 0 };
}

/**
 * **The settle's rule**, one capture at a time (`bench.mjs`'s `settlePixels` keeps `state` and hands each capture's change):
 * `last` the change against the capture before (`frameChange`), `far` against the capture three back (null until there is
 * one). A capture counts toward the exit only when the change against three back is no more than `ratioMost` (1.3) times the
 * change against the last (or is under 0.02 L*, no change at all): a converging history or a drift reads larger the longer
 * the gap, a stationary flicker does not. With that, it counts when the change is under the thresholds (`mean` and
 * `over2`, the share over 2 L*) or has stopped falling (from six changes on, the median of the last three at least 0.85 of the
 * three before). Two counted captures running, and at least `least` (5) captures, end the settle; `why` says which exit.
 */
export function settleStep(state, last, far, { mean = 0.3, over2 = 0.5, ratioMost = 1.3, least = 5 } = {}) {
  const med3 = (a) => [...a].sort((p, q) => p - q)[1];
  state.n = (state.n ?? 0) + 1;
  (state.changes ??= []).push(last.meanAbs);
  const ratio = far ? far.meanAbs / Math.max(1e-6, last.meanAbs) : null;
  const ratioOk = !!far && (far.meanAbs <= ratioMost * last.meanAbs || far.meanAbs < 0.02);
  const under = last.meanAbs < mean && last.over2 < over2;
  const k = state.changes.length;
  const plateau = k >= 6 && med3(state.changes.slice(k - 3)) >= 0.85 * med3(state.changes.slice(k - 6, k - 3));
  const counts = ratioOk && (under || plateau);
  state.ok = counts ? (state.ok ?? 0) + 1 : 0;
  state.why = counts ? (under ? 'under the thresholds' : 'at its floor') : null;
  state.ratio = ratio;
  state.done = state.ok >= 2 && state.n >= least;
  return state;
}

/**
 * **The median of several captures** of one settled picture, and their spread: `list` holds each capture's measures (alike in
 * shape). Every number is taken as the median over the captures that gave one (the mean of the middle two for an even count),
 * and `spread` holds the same path's [least, most]; arrays, words and nulls are the first capture's. Answers `{ median, spread }`.
 */
export function medianSpread(list) {
  const rows = list.filter((r) => r && typeof r === 'object');
  const walk = (vals) => {
    const nums = vals.filter((x) => typeof x === 'number' && Number.isFinite(x));
    if (nums.length && vals.every((x) => typeof x === 'number' || x === null || x === undefined)) {
      const m = median(nums);
      return { m: Math.round(m * 1e4) / 1e4, s: [Math.min(...nums), Math.max(...nums)] };
    }
    if (vals.length && vals.every((x) => x && typeof x === 'object' && !Array.isArray(x))) {
      const m = {}, s = {};
      for (const key of [...new Set(vals.flatMap((o) => Object.keys(o)))]) {
        const r = walk(vals.map((o) => o[key]));
        m[key] = r.m;
        if (r.s !== undefined) s[key] = r.s;
      }
      return { m, s };
    }
    return { m: vals.find((x) => x !== undefined) ?? null, s: undefined };
  };
  if (!rows.length) return { median: null, spread: null };
  const r = walk(rows);
  return { median: r.m, spread: r.s ?? {} };
}

/**
 * **Flicker** (the static wave, the owner's `flicker.py` of 30 November, ported line for line so its numbers are his): over
 * several captures of one settled still (the bench's `-main`, `-main-c2` and on), each pixel's 8-bit luminance (the RGB bytes
 * dotted with 0.2126, 0.7152, 0.0722, not linearised, as his script reads them); cloud where the captures' mean stands more
 * than 10 from the clouds-off twin's; `median` and `p99` the per-pixel standard deviation over the captures (numpy's, over n)
 * in cloud, in 8-bit levels; `grain99` the 99th percentile in cloud of |first capture - its Gaussian blur at sigma 1.5| (scipy's
 * `gaussian_filter`: radius 6, the edge mirrored with the edge pixel repeated). Percentiles interpolated as numpy's. `map`, when
 * asked, is the flicker as a grey picture (sd x 10, clipped), his `-flicker.png`. Answers null with fewer than two captures.
 */
export function flicker(imgs, off, { map = false } = {}) {
  if (!imgs || imgs.length < 2 || !off) return null;
  const n = imgs[0].w * imgs[0].h;
  const W = imgs[0].w, H = imgs[0].h;
  const Y8 = (img) => {
    const y = new Float32Array(n);
    for (let i = 0; i < n; i++) { const o = i * 4; y[i] = 0.2126 * img.d[o] + 0.7152 * img.d[o + 1] + 0.0722 * img.d[o + 2]; }
    return y;
  };
  const Ys = imgs.map(Y8);
  const Yo = Y8(off);
  const k = Ys.length;
  const sd = new Float32Array(n);
  const cloud = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < k; j++) s += Ys[j][i];
    const m = s / k;
    let v = 0;
    for (let j = 0; j < k; j++) { const d = Ys[j][i] - m; v += d * d; }
    sd[i] = Math.sqrt(v / k);
    cloud[i] = Math.abs(m - Yo[i]) > 10 ? 1 : 0;
  }
  // scipy.ndimage.gaussian_filter(Y0, 1.5): separable, truncate 4 (radius 6), mode 'reflect' (d c b a | a b c d).
  const R = 6, sig = 1.5, wts = new Float64Array(2 * R + 1);
  let ws = 0;
  for (let t = -R; t <= R; t++) { wts[t + R] = Math.exp(-(t * t) / (2 * sig * sig)); ws += wts[t + R]; }
  for (let t = 0; t < wts.length; t++) wts[t] /= ws;
  const refl = (i, N) => { let x = i; while (x < 0 || x >= N) x = x < 0 ? -x - 1 : 2 * N - x - 1; return x; };
  const Y0 = Ys[0], tmp = new Float64Array(n), blur = new Float64Array(n);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let t = -R; t <= R; t++) a += wts[t + R] * Y0[y * W + refl(x + t, W)]; tmp[y * W + x] = a; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let t = -R; t <= R; t++) a += wts[t + R] * tmp[refl(y + t, H) * W + x]; blur[y * W + x] = a; }
  const inCloud = [], hp = [];
  for (let i = 0; i < n; i++) if (cloud[i]) { inCloud.push(sd[i]); hp.push(Math.abs(Y0[i] - blur[i])); }
  const pct = (a, p) => {
    if (!a.length) return null;
    const s = Float64Array.from(a).sort();
    const r = (p / 100) * (s.length - 1), lo = Math.floor(r), hi = Math.min(s.length - 1, lo + 1);
    return s[lo] + (s[hi] - s[lo]) * (r - lo);
  };
  const out = { median: r2(pct(inCloud, 50)), p99: r2(pct(inCloud, 99)), grain99: r2(pct(hp, 99)), cloudPx: inCloud.length, captures: k };
  if (map) {
    const rgba = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { const g = Math.max(0, Math.min(255, Math.floor(sd[i] * 10))); rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = g; rgba[i * 4 + 3] = 255; }
    out.map = { w: W, h: H, rgba };
  }
  return out;
}

/** A cloud mask (1 cloud) from a frame and its clouds-off twin, at `levels` (the stands' 8). */
export function maskOf(img, off, levels = 8) {
  const m = new Uint8Array(img.w * img.h);
  for (let i = 0; i < m.length; i++) m[i] = isCloud(img.d, off.d, i * 4, levels) ? 1 : 0;
  return m;
}

/** Degrees a pixel under a vertical field of `vfov` degrees over `h` px, the shape study's way (60 over 805: 0.0745). */
export function degPerPx(vfov, h) {
  return vfov / h;
}
