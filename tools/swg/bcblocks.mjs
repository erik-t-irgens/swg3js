// The four kinds of block a graphics card reads a picture in, written: sixteen points, four by four, in 8 or 16 bytes where the
// points themselves take 64.
//
//   BC1 (the client's DXT1)   8 bytes: a line of four colours (or three and a clear point, which is read and never written)
//   BC3 (the client's DXT5)  16 bytes: BC1's colours and beside them an alpha line of eight steps
//   BC5                      16 bytes: two lines of eight steps, red and green, which is what a normal map takes
//   BC7                      16 bytes: one of eight layouts, the writer's to choose for each block
//
// A writer looks for the block whose points come nearest the picture's, by the sum of the squared differences. Each one fits a
// line through the sixteen points (the direction they spread most in), sets its ends to what the block can hold, gives every point
// its nearest step, and then works out the best ends again from the steps the points took, for as long as that comes nearer.
//
// BC7's writer uses six of the eight layouts, tried in the order of how often they win, and stops at the first that is near enough:
// one line through all four channels in sixteen steps (6); two groups of points with a line each, opaque (1 and 3) or with alpha
// (7); and one channel on a line of its own beside the other three (4 and 5), which is what a cut-out or a mask of two unlike
// halves wants. The two with three groups (0 and 2) are left out: they are the slowest to search and win the fewest blocks.
//
// **A cut-out.** Where the game throws a point away by its alpha, which side of the cut the point falls on is what the eye sees, so
// a step that would carry one over it costs more than its distance says. That is done for every block with an alpha, whatever
// wears the picture: it takes nothing a surface that reads no alpha would miss (a tenth of a decibel), and a picture worn both ways
// is then one picture. Without it leaves come and go at the smaller sizes, by an eighth of the points at the worst.
//
// The reader is the game's too (`src/swg/packedBlocks.ts`), with the tables both of them go by.
//
// Pure: bytes in, bytes out, nothing kept but the arrays the work is done in.
import { BLOCK_BYTES, SPLITS, SPLIT_ANCHOR, W2, W3, W4, colourSteps, scalarSteps, widen } from '../../src/swg/packedBlocks.ts';

/** The alpha a point of a cut-out must reach to be drawn: half, which every cut-out material of the packs asks for. */
const CUT = 127.5;
/** What a point carried over the cut costs, in squared levels: as much as an alpha 64 levels out, further than any step of the eight. */
const OVER_THE_CUT = 4096;
/** How near the cut, in levels, a block's alphas may come before it is minded. */
const NEAR_CUT = 32;
/** A BC7 block this near is taken as it is (squared levels over the whole block: a third of a level a value). */
const NEAR_ENOUGH = 16;

// ---------------------------------------------------------------------------------------------
// BC4: eight steps between two values, which BC3 keeps its alpha in and BC5 each of its two channels.

const SV = new Float64Array(16);
const SP = new Float64Array(8);
const SI = new Uint8Array(16);
const SB = new Uint8Array(16);

/** Each value's nearest step of `SP` into `SI`, and what they cost together. */
function scalarChoose(alpha) {
  let cost = 0;
  for (let i = 0; i < 16; i++) {
    const v = SV[i];
    let best = 1e9;
    let at = 0;
    for (let k = 0; k < 8; k++) {
      const e = SP[k] - v;
      let d = e * e;
      if (alpha && (SP[k] >= CUT) !== (v >= CUT)) d += OVER_THE_CUT;
      if (d < best) {
        best = d;
        at = k;
      }
    }
    SI[i] = at;
    cost += best;
  }
  return cost;
}

let sHigh = 0;
let sLow = 0;
let sCost = 0;

function scalarTry(a, b, alpha) {
  scalarSteps(a, b, SP);
  const cost = scalarChoose(alpha);
  if (cost < sCost) {
    sCost = cost;
    sHigh = a;
    sLow = b;
    SB.set(SI);
    return true;
  }
  return false;
}

const byte = (v) => (v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v));

/** Ends moved a level or two each way while that comes nearer. */
function scalarNudge(alpha, six) {
  for (let round = 0; round < 6 && sCost > 0; round++) {
    const a = sHigh;
    const b = sLow;
    let moved = false;
    for (let da = -1; da <= 1; da++) {
      for (let db = -1; db <= 1; db++) {
        if (!da && !db) continue;
        const x = a + da;
        const y = b + db;
        if (x < 0 || x > 255 || y < 0 || y > 255 || (six ? x > y : x <= y)) continue;
        if (scalarTry(x, y, alpha)) moved = true;
      }
    }
    if (!moved) break;
  }
}

/**
 * The sixteen values of `SV` as a block of 8 bytes at `o`: the evenly stepped layout, and where some value is nought or 255 the
 * layout that holds those two apart, whichever comes nearer. `alpha`: they are one, and the cut is minded.
 */
function scalarBlock(out, o, alpha) {
  let lo = 255;
  let hi = 0;
  let lo6 = 255;
  let hi6 = 0;
  for (let i = 0; i < 16; i++) {
    const v = SV[i];
    if (v < lo) lo = v;
    if (v > hi) hi = v;
    if (v > 0.5 && v < lo6) lo6 = v;
    if (v < 254.5 && v > hi6) hi6 = v;
  }
  sCost = 1e9;
  if (byte(hi) === byte(lo)) scalarTry(byte(hi), byte(hi), alpha);
  else {
    scalarTry(byte(hi), byte(lo), alpha);
    for (let pass = 0; pass < 2 && sCost > 0; pass++) {
      let aa = 0;
      let ab = 0;
      let bb = 0;
      let x = 0;
      let y = 0;
      for (let i = 0; i < 16; i++) {
        const w = SB[i] === 0 ? 0 : SB[i] === 1 ? 1 : (SB[i] - 1) / 7;
        const u = 1 - w;
        aa += u * u;
        ab += u * w;
        bb += w * w;
        x += u * SV[i];
        y += w * SV[i];
      }
      const det = aa * bb - ab * ab;
      if (det < 1e-6) break;
      const a = byte((bb * x - ab * y) / det);
      const b = byte((aa * y - ab * x) / det);
      if (a <= b || !scalarTry(a, b, alpha)) break;
    }
    if (sCost > 0.5) scalarNudge(alpha, false);
    if (sCost > 0.5 && (lo < 0.5 || hi > 254.5) && hi6 >= lo6) {
      const high = sHigh;
      const low = sLow;
      const cost = sCost;
      const kept = scalarBlock.kept;
      kept.set(SB);
      sCost = 1e9;
      scalarTry(byte(lo6), byte(hi6), alpha);
      if (sCost > 0.5) scalarNudge(alpha, true);
      if (sCost >= cost) {
        sHigh = high;
        sLow = low;
        sCost = cost;
        SB.set(kept);
      }
    }
  }
  out[o] = sHigh;
  out[o + 1] = sLow;
  let acc = 0;
  let n = 0;
  let q = o + 2;
  for (let i = 0; i < 16; i++) {
    acc |= SB[i] << n;
    n += 3;
    while (n >= 8) {
      out[q++] = acc & 255;
      acc >>>= 8;
      n -= 8;
    }
  }
  return sCost;
}
scalarBlock.kept = new Uint8Array(16);

// ---------------------------------------------------------------------------------------------
// What the colour writers share: the line through a block's points.

const mean = new Float64Array(4);
const cov = new Float64Array(16);
const axis = new Float64Array(4);
const turned = new Float64Array(4);
/** The points of the block in hand, and the two ends a fit came to. */
const PX = new Float64Array(64);
const E = new Float64Array(8);

/** The line through the `n` points of `list` (their first `ch` channels): its ends at the outermost points, into `E`. */
function fitLine(list, n, ch) {
  for (let a = 0; a < ch; a++) mean[a] = 0;
  for (let k = 0; k < n; k++) for (let a = 0; a < ch; a++) mean[a] += PX[list[k] * 4 + a];
  for (let a = 0; a < ch; a++) mean[a] /= n;
  for (let a = 0; a < 16; a++) cov[a] = 0;
  for (let k = 0; k < n; k++) {
    const i = list[k];
    for (let a = 0; a < ch; a++) {
      const v = PX[i * 4 + a] - mean[a];
      for (let b = a; b < ch; b++) cov[a * 4 + b] += v * (PX[i * 4 + b] - mean[b]);
    }
  }
  for (let a = 1; a < ch; a++) for (let b = 0; b < a; b++) cov[a * 4 + b] = cov[b * 4 + a];
  let big = 0;
  for (let a = 1; a < ch; a++) if (cov[a * 5] > cov[big * 5]) big = a;
  for (let a = 0; a < ch; a++) axis[a] = cov[big * 4 + a];
  for (let turn = 0; turn < 5; turn++) {
    let top = 0;
    for (let a = 0; a < ch; a++) {
      let s = 0;
      for (let b = 0; b < ch; b++) s += cov[a * 4 + b] * axis[b];
      turned[a] = s;
      const m = s < 0 ? -s : s;
      if (m > top) top = m;
    }
    if (top < 1e-9) break;
    for (let a = 0; a < ch; a++) axis[a] = turned[a] / top;
  }
  let len = 0;
  for (let a = 0; a < ch; a++) len += axis[a] * axis[a];
  let lo = 0;
  let hi = 0;
  if (len > 1e-9) {
    for (let k = 0; k < n; k++) {
      const i = list[k];
      let t = 0;
      for (let a = 0; a < ch; a++) t += (PX[i * 4 + a] - mean[a]) * axis[a];
      t /= len;
      if (t < lo) lo = t;
      if (t > hi) hi = t;
    }
  }
  for (let a = 0; a < ch; a++) {
    E[a] = Math.min(255, Math.max(0, mean[a] + axis[a] * lo));
    E[4 + a] = Math.min(255, Math.max(0, mean[a] + axis[a] * hi));
  }
}

const LX = new Float64Array(4);
const LY = new Float64Array(4);
/** The best two ends for the steps the points have taken (`steps[i]` of `weights`, out of `whole`), into `E`; false where one step holds them all. */
function fitEnds(list, n, ch, steps, weights, whole) {
  let aa = 0;
  let ab = 0;
  let bb = 0;
  for (let a = 0; a < ch; a++) LX[a] = LY[a] = 0;
  for (let k = 0; k < n; k++) {
    const i = list[k];
    const w = weights[steps[i]] / whole;
    const u = 1 - w;
    aa += u * u;
    ab += u * w;
    bb += w * w;
    for (let a = 0; a < ch; a++) {
      LX[a] += u * PX[i * 4 + a];
      LY[a] += w * PX[i * 4 + a];
    }
  }
  const det = aa * bb - ab * ab;
  if (det < 1e-6) return false;
  for (let a = 0; a < ch; a++) {
    E[a] = Math.min(255, Math.max(0, (bb * LX[a] - ab * LY[a]) / det));
    E[4 + a] = Math.min(255, Math.max(0, (aa * LY[a] - ab * LX[a]) / det));
  }
  return true;
}

const ALL = Uint8Array.from({ length: 16 }, (_, i) => i);

// ---------------------------------------------------------------------------------------------
// BC1: two colours of 5, 6 and 5 bits and four steps between them, or three and a clear one.

const CP = new Float64Array(12);
const CI = new Uint8Array(16);
const CB = new Uint8Array(16);
const FOUR = Float64Array.of(0, 3, 1, 2);
let cHigh = 0;
let cLow = 0;
let cCost = 0;

const to565 = (r, g, b) => (Math.round((r * 31) / 255) << 11) | (Math.round((g * 63) / 255) << 5) | Math.round((b * 31) / 255);

function colourTry(c0, c1) {
  colourSteps(c0, c1, false, CP);
  let cost = 0;
  for (let i = 0; i < 16; i++) {
    const r = PX[i * 4];
    const g = PX[i * 4 + 1];
    const b = PX[i * 4 + 2];
    let best = 1e9;
    let at = 0;
    for (let s = 0; s < 4; s++) {
      const x = CP[s * 3] - r;
      const y = CP[s * 3 + 1] - g;
      const z = CP[s * 3 + 2] - b;
      const d = x * x + y * y + z * z;
      if (d < best) {
        best = d;
        at = s;
      }
    }
    CI[i] = at;
    cost += best;
  }
  if (cost < cCost) {
    cCost = cost;
    cHigh = c0;
    cLow = c1;
    CB.set(CI);
    return true;
  }
  return false;
}

/** The six channels of two 565 colours moved one step each way, one at a time, while that comes nearer. */
function colourNudge() {
  for (let round = 0; round < 3 && cCost > 0; round++) {
    let moved = false;
    for (let end = 0; end < 2; end++) {
      for (let c = 0; c < 3; c++) {
        const shift = c === 0 ? 11 : c === 1 ? 5 : 0;
        const top = c === 1 ? 63 : 31;
        for (let d = -1; d <= 1; d += 2) {
          const from = end ? cLow : cHigh;
          const v = ((from >> shift) & top) + d;
          if (v < 0 || v > top) continue;
          const to = (from & ~(top << shift)) | (v << shift);
          if (end ? colourTry(cHigh, to) : colourTry(to, cLow)) moved = true;
        }
      }
    }
    if (!moved) break;
  }
}

/** The block's colours at `o` in 8 bytes: always the four colours, in the order of their ends that BC1 and BC3 both read as four. */
function colourBlock(out, o) {
  cCost = 1e18;
  fitLine(ALL, 16, 3);
  colourTry(to565(E[4], E[5], E[6]), to565(E[0], E[1], E[2]));
  for (let pass = 0; pass < 3 && cCost > 0; pass++) {
    if (!fitEnds(ALL, 16, 3, CB, FOUR, 3)) break;
    if (!colourTry(to565(E[0], E[1], E[2]), to565(E[4], E[5], E[6]))) break;
  }
  if (cCost > 0) colourNudge();
  const swap = cHigh < cLow;
  const c0 = swap ? cLow : cHigh;
  const c1 = swap ? cHigh : cLow;
  out[o] = c0 & 255;
  out[o + 1] = c0 >> 8;
  out[o + 2] = c1 & 255;
  out[o + 3] = c1 >> 8;
  let bits = 0;
  // Two like ends are the three-colour layout to BC1, whose first step is that colour in both.
  if (c0 !== c1) for (let i = 0; i < 16; i++) bits |= (swap ? CB[i] ^ 1 : CB[i]) << (2 * i);
  out[o + 4] = bits & 255;
  out[o + 5] = (bits >>> 8) & 255;
  out[o + 6] = (bits >>> 16) & 255;
  out[o + 7] = bits >>> 24;
  return cCost;
}

// ---------------------------------------------------------------------------------------------
// BC7.

/** Each split's two groups, by their points. */
const GROUP = Array.from(SPLITS, (bits) => {
  const zero = [];
  const one = [];
  for (let i = 0; i < 16; i++) ((bits >> i) & 1 ? one : zero).push(i);
  return [Uint8Array.from(zero), Uint8Array.from(one)];
});

/** The block being written: whether its cut is minded (some alpha of it lies near or over it), and the best found so far. */
let minded = false;
let bCost = 0;
let bMode = 0;
let bSplit = 0;
let bTurn = 0;
let bSwapped = 0;
const bEnds = new Int32Array(16);
const bLast = new Int32Array(4);
const bSteps = new Uint8Array(16);
const bOther = new Uint8Array(16);

/** One group's fit in hand: its ends as the block keeps them (two of four channels), each end's last bit, its steps; and the best of it. */
const gEnds = new Int32Array(8);
const gLast = new Int32Array(2);
const gSteps = new Uint8Array(16);
const fEnds = new Int32Array(8);
const fLast = new Int32Array(2);
const fSteps = new Uint8Array(16);
const full = new Float64Array(8);
const SPAL = new Float64Array(64);

/** What `end`'s channels come to when each is kept in `bits` bits under a last bit of `last` (or none, -1), into `gEnds` and `full`: how far off. */
function keepEnd(end, ch, bits, last) {
  let off = 0;
  const top = (1 << bits) - 1;
  for (let c = 0; c < ch; c++) {
    const want = E[end * 4 + c];
    let v;
    let got;
    if (last < 0) {
      v = Math.round((want * top) / 255);
      v = v < 0 ? 0 : v > top ? top : v;
      got = widen(v, bits);
      // Widening is not even: the neighbour may be nearer.
      if (v < top && got < want) {
        const up = widen(v + 1, bits);
        if (up - want < want - got) {
          v++;
          got = up;
        }
      } else if (v > 0 && got > want) {
        const down = widen(v - 1, bits);
        if (want - down < got - want) {
          v--;
          got = down;
        }
      }
    } else {
      const all = 2 * top + 1;
      v = Math.round(((want * all) / 255 - last) / 2);
      v = v < 0 ? 0 : v > top ? top : v;
      got = widen(v * 2 + last, bits + 1);
    }
    gEnds[end * 4 + c] = v;
    full[end * 4 + c] = got;
    off += (got - want) * (got - want);
  }
  return off;
}

/** Each point of the group its nearest step between the two ends of `full`, into `gSteps`: what they cost together. */
function groupChoose(list, n, ch, weights, count) {
  let len = 0;
  for (let c = 0; c < ch; c++) len += (full[4 + c] - full[c]) * (full[4 + c] - full[c]);
  for (let s = 0; s < count; s++) for (let c = 0; c < ch; c++) SPAL[s * 4 + c] = ((64 - weights[s]) * full[c] + weights[s] * full[4 + c] + 32) >> 6;
  let cost = 0;
  const last = count - 1;
  const withAlpha = ch === 4;
  for (let k = 0; k < n; k++) {
    const i = list[k];
    const r = PX[i * 4];
    const g = PX[i * 4 + 1];
    const b = PX[i * 4 + 2];
    const a = PX[i * 4 + 3];
    let near = 0;
    if (len > 0) {
      let t = (r - full[0]) * (full[4] - full[0]) + (g - full[1]) * (full[5] - full[1]) + (b - full[2]) * (full[6] - full[2]);
      if (withAlpha) t += (a - full[3]) * (full[7] - full[3]);
      near = Math.round((t / len) * last);
      near = near < 0 ? 0 : near > last ? last : near;
    }
    // The steps are not quite even and each is rounded, so the ones beside it are tried too; past a cut, all of them.
    const from = minded && withAlpha ? 0 : near > 0 ? near - 1 : 0;
    const to = minded && withAlpha ? last : near < last ? near + 1 : last;
    let best = 1e18;
    let at = from;
    for (let s = from; s <= to; s++) {
      const x = SPAL[s * 4] - r;
      const y = SPAL[s * 4 + 1] - g;
      const z = SPAL[s * 4 + 2] - b;
      let d = x * x + y * y + z * z;
      if (withAlpha) {
        const q = SPAL[s * 4 + 3] - a;
        d += q * q;
        if (minded && (SPAL[s * 4 + 3] >= CUT) !== (a >= CUT)) d += OVER_THE_CUT;
      }
      if (d < best) {
        best = d;
        at = s;
      }
    }
    gSteps[i] = at;
    cost += best;
  }
  return cost;
}

/** The ends of `E` as the layout keeps them (`shared`: 0 no last bit, 1 one for both ends, 2 one each), the nearest way. */
function keepEnds(ch, bits, shared) {
  if (!shared) {
    keepEnd(0, ch, bits, -1);
    keepEnd(1, ch, bits, -1);
    return;
  }
  if (shared === 1) {
    const zero = keepEnd(0, ch, bits, 0) + keepEnd(1, ch, bits, 0);
    const one = keepEnd(0, ch, bits, 1) + keepEnd(1, ch, bits, 1);
    if (zero < one) {
      keepEnd(0, ch, bits, 0);
      keepEnd(1, ch, bits, 0);
    }
    gLast[0] = gLast[1] = zero < one ? 0 : 1;
    return;
  }
  for (let end = 0; end < 2; end++) {
    const zero = keepEnd(end, ch, bits, 0);
    const one = keepEnd(end, ch, bits, 1);
    if (zero < one) keepEnd(end, ch, bits, 0);
    gLast[end] = zero < one ? 0 : 1;
  }
}

/** The best line for one group of points in one layout, into `fEnds`, `fLast` and `fSteps` (its own points' alone): what it costs. */
function fitGroup(list, n, ch, bits, shared, weights, count, passes) {
  fitLine(list, n, ch);
  keepEnds(ch, bits, shared);
  let had = groupChoose(list, n, ch, weights, count);
  fEnds.set(gEnds);
  fLast.set(gLast);
  for (let k = 0; k < n; k++) fSteps[list[k]] = gSteps[list[k]];
  for (let pass = 0; pass < passes && had > 0; pass++) {
    if (!fitEnds(list, n, ch, fSteps, weights, 64)) break;
    keepEnds(ch, bits, shared);
    const now = groupChoose(list, n, ch, weights, count);
    if (now >= had) break;
    had = now;
    fEnds.set(gEnds);
    fLast.set(gLast);
    for (let k = 0; k < n; k++) fSteps[list[k]] = gSteps[list[k]];
  }
  return had;
}

/** One line through all four channels, sixteen steps (layout 6). */
function tryWhole() {
  const cost = fitGroup(ALL, 16, 4, 7, 2, W4, 16, 3);
  if (cost < bCost) {
    bCost = cost;
    bMode = 6;
    bEnds.set(fEnds, 0);
    bLast.set(fLast, 0);
    bSteps.set(fSteps);
  }
}

/** Two groups with a line each: layouts 1 (six bits, eight steps), 3 (seven bits, four steps) and 7 (five bits with alpha, four steps). */
function trySplit(split, mode) {
  const ch = mode === 7 ? 4 : 3;
  const bits = mode === 1 ? 6 : mode === 3 ? 7 : 5;
  const shared = mode === 1 ? 1 : 2;
  const weights = mode === 1 ? W3 : W2;
  const count = mode === 1 ? 8 : 4;
  const [zero, one] = GROUP[split];
  const first = fitGroup(zero, zero.length, ch, bits, shared, weights, count, 2);
  if (first >= bCost) return;
  const e = trySplit.ends;
  const l = trySplit.last;
  e.set(fEnds);
  l.set(fLast);
  const cost = first + fitGroup(one, one.length, ch, bits, shared, weights, count, 2);
  if (cost >= bCost) return;
  bCost = cost;
  bMode = mode;
  bSplit = split;
  bEnds.set(e, 0);
  bEnds.set(fEnds, 8);
  bLast.set(l, 0);
  bLast.set(fLast, 2);
  bSteps.set(fSteps);
}
trySplit.ends = new Int32Array(8);
trySplit.last = new Int32Array(2);

const aEnds = new Int32Array(2);
const aSteps = new Uint8Array(16);
const aKept = new Int32Array(2);
const aNow = new Uint8Array(16);

/** One channel on a line of its own (the fourth of `PX` as it stands), `bits` an end: into `aKept` and `aSteps`, and what it costs. */
function fitAlone(bits, weights, count) {
  let lo = 255;
  let hi = 0;
  for (let i = 0; i < 16; i++) {
    const v = PX[i * 4 + 3];
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  let had = 1e18;
  const top = (1 << bits) - 1;
  for (let pass = 0; pass < 3; pass++) {
    aEnds[0] = Math.min(top, Math.max(0, Math.round((lo * top) / 255)));
    aEnds[1] = Math.min(top, Math.max(0, Math.round((hi * top) / 255)));
    const x = widen(aEnds[0], bits);
    const y = widen(aEnds[1], bits);
    let cost = 0;
    for (let i = 0; i < 16; i++) {
      const v = PX[i * 4 + 3];
      let best = 1e18;
      for (let s = 0; s < count; s++) {
        const got = ((64 - weights[s]) * x + weights[s] * y + 32) >> 6;
        let d = (got - v) * (got - v);
        if (minded && (got >= CUT) !== (v >= CUT)) d += OVER_THE_CUT;
        if (d < best) {
          best = d;
          aNow[i] = s;
        }
      }
      cost += best;
    }
    if (cost >= had) break;
    had = cost;
    aKept.set(aEnds);
    aSteps.set(aNow);
    if (!had) break;
    let aa = 0;
    let ab = 0;
    let bb = 0;
    let p = 0;
    let q = 0;
    for (let i = 0; i < 16; i++) {
      const w = weights[aSteps[i]] / 64;
      const u = 1 - w;
      aa += u * u;
      ab += u * w;
      bb += w * w;
      p += u * PX[i * 4 + 3];
      q += w * PX[i * 4 + 3];
    }
    const det = aa * bb - ab * ab;
    if (det < 1e-6) break;
    lo = (bb * p - ab * q) / det;
    hi = (aa * q - ab * p) / det;
  }
  return had;
}

/** The channel that changes places with the alpha: nothing for 0, else red, green or blue. Its own undoing. */
function turnChannels(turn) {
  if (!turn) return;
  const c = turn - 1;
  for (let i = 0; i < 64; i += 4) {
    const v = PX[i + c];
    PX[i + c] = PX[i + 3];
    PX[i + 3] = v;
  }
}

/** One channel apart from the other three (layouts 5, and 4 with its finer steps given to the three or to the one). */
function tryApart(turn) {
  turnChannels(turn);
  for (let way = 0; way < 3; way++) {
    const five = way === 0;
    const swapped = way === 2 ? 1 : 0;
    const cost = fitGroup(ALL, 16, 3, five ? 7 : 5, 0, swapped ? W3 : W2, swapped ? 8 : 4, 2);
    if (cost >= bCost) continue;
    const whole = cost + fitAlone(five ? 8 : 6, five || swapped ? W2 : W3, five || swapped ? 4 : 8);
    if (whole >= bCost) continue;
    bCost = whole;
    bMode = five ? 5 : 4;
    bTurn = turn;
    bSwapped = swapped;
    bEnds.set(fEnds, 0);
    bEnds[3] = aKept[0];
    bEnds[7] = aKept[1];
    bSteps.set(fSteps);
    bOther.set(aSteps);
  }
  turnChannels(turn);
}

// How far a group's points lie off their own line, from the sums over them alone.
const MOM = new Float64Array(16 * 9);
const total = new Float64Array(9);
const part = new Float64Array(9);

function offLine(m, n) {
  if (n < 2) return 0;
  const k = 1 / n;
  const xx = m[3] - m[0] * m[0] * k;
  const yy = m[6] - m[1] * m[1] * k;
  const zz = m[8] - m[2] * m[2] * k;
  const xy = m[4] - m[0] * m[1] * k;
  const xz = m[5] - m[0] * m[2] * k;
  const yz = m[7] - m[1] * m[2] * k;
  const spread = xx + yy + zz;
  if (spread < 1e-6) return 0;
  // The share the longest direction holds, by four turns of the matrix on its own largest column.
  let a = xx;
  let b = xy;
  let c = xz;
  if (yy > xx && yy >= zz) {
    a = xy;
    b = yy;
    c = yz;
  } else if (zz > xx && zz > yy) {
    a = xz;
    b = yz;
    c = zz;
  }
  let s = 0;
  for (let t = 0; t < 3; t++) {
    const p = xx * a + xy * b + xz * c;
    const q = xy * a + yy * b + yz * c;
    const r = xz * a + yz * b + zz * c;
    const g = Math.max(Math.abs(p), Math.abs(q), Math.abs(r));
    if (g < 1e-12) return spread;
    a = p / g;
    b = q / g;
    c = r / g;
  }
  s = a * a + b * b + c * c;
  const along = (a * (xx * a + xy * b + xz * c) + b * (xy * a + yy * b + yz * c) + c * (xz * a + yz * b + zz * c)) / s;
  return spread - along;
}

const bestSplit = new Uint8Array(4);
const bestOff = new Float64Array(4);
/** The `want` splits whose two groups lie nearest a line each, by the colours alone, into `bestSplit`, nearest first. */
function rankSplits(want) {
  total.fill(0);
  for (let i = 0; i < 16; i++) {
    const r = PX[i * 4];
    const g = PX[i * 4 + 1];
    const b = PX[i * 4 + 2];
    const o = i * 9;
    MOM[o] = r;
    MOM[o + 1] = g;
    MOM[o + 2] = b;
    MOM[o + 3] = r * r;
    MOM[o + 4] = r * g;
    MOM[o + 5] = r * b;
    MOM[o + 6] = g * g;
    MOM[o + 7] = g * b;
    MOM[o + 8] = b * b;
    for (let k = 0; k < 9; k++) total[k] += MOM[o + k];
  }
  bestOff.fill(1e18);
  for (let s = 0; s < 64; s++) {
    const one = GROUP[s][1];
    part.fill(0);
    for (let j = 0; j < one.length; j++) {
      const o = one[j] * 9;
      for (let k = 0; k < 9; k++) part[k] += MOM[o + k];
    }
    let off = offLine(part, one.length);
    if (off >= bestOff[want - 1]) continue;
    for (let k = 0; k < 9; k++) part[k] = total[k] - part[k];
    off += offLine(part, 16 - one.length);
    if (off >= bestOff[want - 1]) continue;
    let at = want - 1;
    while (at > 0 && bestOff[at - 1] > off) {
      bestOff[at] = bestOff[at - 1];
      bestSplit[at] = bestSplit[at - 1];
      at--;
    }
    bestOff[at] = off;
    bestSplit[at] = s;
  }
}

let acc = 0;
let held = 0;
let at = 0;
function put(out, v, n) {
  acc |= v << held;
  held += n;
  while (held >= 8) {
    out[at++] = acc & 255;
    acc >>>= 8;
    held -= 8;
  }
}

/** The best block found, written at `o`: a group whose short-written point stands in the upper half has its ends and steps turned round. */
function writeFound(out, o) {
  acc = 0;
  held = 0;
  at = o;
  const mode = bMode;
  put(out, 1 << mode, mode + 1);
  if (mode === 6) {
    const turn = bSteps[0] > 7;
    const x = turn ? 4 : 0;
    const y = turn ? 0 : 4;
    for (let c = 0; c < 4; c++) {
      put(out, bEnds[x + c], 7);
      put(out, bEnds[y + c], 7);
    }
    put(out, bLast[turn ? 1 : 0], 1);
    put(out, bLast[turn ? 0 : 1], 1);
    for (let i = 0; i < 16; i++) put(out, turn ? 15 - bSteps[i] : bSteps[i], i ? 4 : 3);
    return;
  }
  if (mode === 4 || mode === 5) {
    const cbits = mode === 5 ? 7 : 5;
    const abits = mode === 5 ? 8 : 6;
    const three = mode === 4 && bSwapped ? 7 : 3;
    const alone = mode === 5 || bSwapped ? 3 : 7;
    put(out, bTurn, 2);
    if (mode === 4) put(out, bSwapped, 1);
    const turn = bSteps[0] > three >> 1;
    const other = bOther[0] > alone >> 1;
    for (let c = 0; c < 3; c++) {
      put(out, bEnds[(turn ? 4 : 0) + c], cbits);
      put(out, bEnds[(turn ? 0 : 4) + c], cbits);
    }
    put(out, bEnds[other ? 7 : 3], abits);
    put(out, bEnds[other ? 3 : 7], abits);
    // The two-bit steps are always written first, whichever they belong to.
    const first = !(mode === 4 && bSwapped);
    for (let pass = 0; pass < 2; pass++) {
      const colours = first === (pass === 0);
      const most = colours ? three : alone;
      const bits = most === 7 ? 3 : 2;
      const from = colours ? bSteps : bOther;
      const back = colours ? turn : other;
      for (let i = 0; i < 16; i++) put(out, back ? most - from[i] : from[i], i ? bits : bits - 1);
    }
    return;
  }
  const ch = mode === 7 ? 4 : 3;
  const bits = mode === 1 ? 6 : mode === 3 ? 7 : 5;
  const most = mode === 1 ? 7 : 3;
  const step = mode === 1 ? 3 : 2;
  const anchor = SPLIT_ANCHOR[bSplit];
  const zero = bSteps[0] > most >> 1;
  const one = bSteps[anchor] > most >> 1;
  put(out, bSplit, 6);
  for (let c = 0; c < ch; c++) {
    put(out, bEnds[(zero ? 4 : 0) + c], bits);
    put(out, bEnds[(zero ? 0 : 4) + c], bits);
    put(out, bEnds[(one ? 12 : 8) + c], bits);
    put(out, bEnds[(one ? 8 : 12) + c], bits);
  }
  if (mode === 1) {
    put(out, bLast[0], 1);
    put(out, bLast[2], 1);
  } else {
    put(out, bLast[zero ? 1 : 0], 1);
    put(out, bLast[zero ? 0 : 1], 1);
    put(out, bLast[one ? 3 : 2], 1);
    put(out, bLast[one ? 2 : 3], 1);
  }
  const split = SPLITS[bSplit];
  for (let i = 0; i < 16; i++) {
    const back = (split >> i) & 1 ? one : zero;
    put(out, back ? most - bSteps[i] : bSteps[i], i === 0 || i === anchor ? step - 1 : step);
  }
}

/** The block of `PX` as BC7 at `o`. */
function bestBlock(out, o, opaque) {
  bCost = 1e18;
  tryWhole();
  if (bCost > NEAR_ENOUGH) {
    if (opaque) {
      rankSplits(3);
      // Not worth a search where the best split still leaves more than has been reached.
      for (let k = 0; k < 3; k++) if (bestOff[k] < bCost) trySplit(bestSplit[k], 1);
      if (bestOff[0] < bCost) trySplit(bestSplit[0], 3);
      if (bCost > NEAR_ENOUGH) for (let turn = 1; turn < 4; turn++) tryApart(turn);
    } else {
      tryApart(0);
      if (bCost > NEAR_ENOUGH) {
        rankSplits(2);
        trySplit(bestSplit[0], 7);
        trySplit(bestSplit[1], 7);
      }
    }
  }
  writeFound(out, o);
  return bCost;
}

// ---------------------------------------------------------------------------------------------
// A picture.

/**
 * An RGBA picture in blocks of one kind. BC1 keeps no alpha, and BC5 the red and the green alone. A size smaller than a block
 * fills it with its own points over and over, which the card never reads: each then counts alike in what the block comes to.
 */
export function writeBlocks(rgba, width, height, kind) {
  const step = BLOCK_BYTES[kind];
  const bw = Math.max(1, (width + 3) >> 2);
  const bh = Math.max(1, (height + 3) >> 2);
  const out = new Uint8Array(bw * bh * step);
  let o = 0;
  for (let by = 0; by < bh; by++) {
    const high = Math.min(4, height - by * 4);
    for (let bx = 0; bx < bw; bx++, o += step) {
      const wide = Math.min(4, width - bx * 4);
      let q = 0;
      let least = 255;
      let most = 0;
      for (let y = 0; y < 4; y++) {
        const row = (by * 4 + (y % high)) * width;
        for (let x = 0; x < 4; x++, q += 4) {
          const p = (row + bx * 4 + (x % wide)) * 4;
          PX[q] = rgba[p];
          PX[q + 1] = rgba[p + 1];
          PX[q + 2] = rgba[p + 2];
          const a = rgba[p + 3];
          PX[q + 3] = a;
          if (a < least) least = a;
          if (a > most) most = a;
        }
      }
      if (kind === 'bc7') {
        // A block wholly on one side is minded too where it lies near: a step's own error could carry it over.
        minded = least < CUT + NEAR_CUT && most > CUT - NEAR_CUT;
        bestBlock(out, o, least === 255);
      } else if (kind === 'bc5') {
        for (let c = 0; c < 2; c++) {
          for (let i = 0; i < 16; i++) SV[i] = PX[i * 4 + c];
          scalarBlock(out, o + c * 8, false);
        }
      } else if (kind === 'bc3') {
        for (let i = 0; i < 16; i++) SV[i] = PX[i * 4 + 3];
        scalarBlock(out, o, true);
        colourBlock(out, o + 8);
      } else if (kind === 'bc1') colourBlock(out, o);
      else throw new Error(`no such kind of block: ${kind}`);
    }
  }
  return out;
}

/** Which layout each BC7 block of a picture is in: how many of each, for the numbers a test or a report says. */
export function layoutsUsed(buf) {
  const n = new Array(8).fill(0);
  for (let o = 0; o < buf.length; o += 16) for (let m = 0; m < 8; m++) if ((buf[o] >> m) & 1) {
    n[m]++;
    break;
  }
  return n;
}
