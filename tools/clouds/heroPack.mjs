// Packs one hero storm's shape into one file. In: a header and three byte files, the tower (each point its distance to the storm's skin), the anvil
// and the base (each point how thick the cloud is). Out: one block of bytes, the three pieces and two coarser copies of each side by side, that the
// card holds as one 3D picture (three uploads only a 3D picture's first level, so the copies must lie in the same block), behind a short header of
// sizes and places (`cloudHero.ts` reads both).
//
//   node tools/clouds/heroPack.mjs <header.json> <out file> [--name="Large storm"] [--hold=1200] [--clear=1000]
//
// What it does to a piece:
//   - the axes become the game's: x, z (the header's y the other way round), then up. The rows are turned, so nothing is turned later;
//   - the box is the cloud's own, one empty point more on every side (the tower's: `clear` metres of clear air more, so the distance is held as far out as
//     "Hero skin out" may go), then filled out with empty points at its far sides to 4k + 1, so the half and the quarter copy hold every second and every
//     fourth point of it: a place in the piece is the same share of the way across all three;
//   - the tower's distance is worked out to `hold` metres either side of its skin (`distancesOf`): the exporter gives it to 600 m only, and how deep the
//     noise may bite is how big its heads stand;
//   - a coarser copy's point is the average of the 27 points about it (weights 1 2 1 along each side): the distances averaged; the thicknesses averaged as the
//     rule takes them, whole from `WHOLE`, so a coarser copy holds as much cloud as the full one;
//   - the outermost points of every copy are empty: nothing jumps at a box's side.
// The pieces lie two points apart, so no read mixes two of them.
//
// This maker names no shape and its test packs a made-up one. A packed shape goes into `public/clouds/storms/` with its credit; what it was packed from, and the
// tool that made that, stay out of the repository.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

export const GAP = 2;
export const COPIES = 3;
export const MAGIC = 'HERO';
export const VERSION = 2;
export const CREDIT = 'Cloud shapes generated with Sky by Wolf';
/** The metres either side of the skin the tower's bytes run to: 1,200, so a byte is 9.4 m. */
export const HOLD = 1200;
/** The metres of clear air the tower's box keeps about its skin, the farthest out the noise may raise cloud. */
export const CLEAR = 1000;
/** A point of the anvil or the base is wholly cloud from this thickness: a third of the points with any cloud hold over 0.9 and the edges fall slowly, so half keeps the edge soft and the middle whole. */
export const WHOLE = 0.5;
/** Over this last stretch of what the exporter's distances hold, the packer's own take over from them (metres). */
const JOIN = 100;
const NAMES = ['tower', 'anvil', 'base'];
/** What an empty point holds: the tower's farthest distance outside, no thickness. */
const EMPTY = { tower: 255, anvil: 0, base: 0 };
/** Whether a point's byte is cloud: inside the tower's skin, any thickness. */
const CLOUD = { tower: (q) => q < 128, anvil: (q) => q > 0, base: (q) => q > 0 };
/** The most of a byte the average for a coarser copy takes: a distance whole, a thickness to where the rule calls it whole. */
const MOST = { tower: 255, anvil: 255 * WHOLE, base: 255 * WHOLE };

/** A 16-bit float's value. */
const halfOf = (v) => {
  const e = (v >> 10) & 31;
  const m = v & 1023;
  const s = v & 32768 ? -1 : 1;
  return s * (e === 0 ? m * 2 ** -24 : e === 31 ? Infinity : (1 + m / 1024) * 2 ** (e - 15));
};
/** Every point of a box `n` points a side, in the order its bytes lie: its number, then its place along each side. */
function eachPoint([nx, ny, nz], work) {
  let o = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) work(o++, i, j, k);
}
/** A place taken into a box's least and most corner. */
function widen(lo, hi, at) {
  for (let c = 0; c < 3; c++) {
    if (at[c] < lo[c]) lo[c] = at[c];
    if (at[c] > hi[c]) hi[c] = at[c];
  }
}

/** The exporter's header and its files, as the pieces `packHero` takes (still in the header's own axes: x, y, up): the tower in metres, the others in bytes. */
export function readShape(headerFile) {
  const J = JSON.parse(readFileSync(headerFile, 'utf8'));
  const dir = dirname(headerFile);
  const T = J.pieces.tower;
  const S = T.sdf[0];
  const one = (P, foot, top) => ({ n: P.dims, lo: P.lattice_lo_m, r: P.res_m, foot, top });
  const thick = (P) => {
    const D = P.density[0];
    const [lo, hi] = D.occupied_bounds_m;
    return { ...one(D, lo[2], hi[2]), bytes: new Uint8Array(readFileSync(resolve(dir, D.u8.file))) };
  };
  const raw = new Uint8Array(readFileSync(resolve(dir, S.f16.file)));
  const metres = Float32Array.from(new Uint16Array(raw.buffer, 0, raw.length / 2), halfOf);
  const [lo, hi] = T.mesh.bounds_m;
  return { tower: { ...one(S, lo[2], hi[2]), metres, clamp: S.clamp_m }, anvil: thick(J.pieces.anvil), base: thick(J.pieces.base) };
}

/** Every line of a box along its axis `a`: where it begins, the step from a point to the next, and how many points it has. */
function eachLine(n, a, work) {
  const st = [1, n[0], n[0] * n[1]];
  const b = (a + 1) % 3;
  const c = (a + 2) % 3;
  for (let k = 0; k < n[c]; k++) for (let j = 0; j < n[b]; j++) work(k * st[c] + j * st[b], st[a], n[a]);
}
/** Along one line of `d`: the square of the way from each point to the nearest place on the line where it meets the level, into `F`. */
function crossingsAlong(d, level, F, o, s, m) {
  // Where the line between a point and the next meets the level (in points), or -1 where both stand on one side of it.
  const crossing = (i) => {
    const p = d[o + i * s] - level;
    const q = d[o + (i + 1) * s] - level;
    return p < 0 !== q < 0 ? i + p / (p - q) : -1;
  };
  const nearer = (i, x) => {
    F[o + i * s] = Math.min(F[o + i * s], (x - i) ** 2);
  };
  // Up the line from the last crossing behind each point, then down it from the next one ahead.
  let last = -Infinity;
  for (let i = 0; i < m; i++) {
    if (last > -Infinity) F[o + i * s] = (i - last) ** 2;
    const x = i < m - 1 ? crossing(i) : -1;
    if (x >= 0) {
      nearer(i, x);
      last = x;
    }
  }
  let next = Infinity;
  for (let i = m - 1; i >= 0; i--) {
    if (next < Infinity) nearer(i, next);
    const x = i > 0 ? crossing(i - 1) : -1;
    if (x >= 0) {
      nearer(i, x);
      next = x;
    }
  }
}
/** Across them, along one line: the least of (the way along this axis)² + what stands there, by the lower edge of the parabolas (exact). `f`, `v`, `z` its scratch. */
function parabolasAlong(F, f, v, z, o, s, m) {
  let k = -1;
  for (let i = 0; i < m; i++) {
    const g = F[o + i * s];
    f[i] = g;
    if (g === Infinity) continue;
    let x = -Infinity;
    while (k >= 0) {
      const w = v[k];
      x = (g + i * i - f[w] - w * w) / (2 * (i - w));
      if (x > z[k]) break;
      k--;
    }
    k++;
    v[k] = i;
    z[k] = k === 0 ? -Infinity : x;
    z[k + 1] = Infinity;
  }
  if (k < 0) return;
  for (let i = 0, q = 0; i < m; i++) {
    while (z[q + 1] < i) q++;
    F[o + i * s] = (i - v[q]) ** 2 + f[v[q]];
  }
}
/** How far every point stands from the surface where `d` is `level`, in points: exact to that surface's crossings of the grid's lines (between two neighbours either side of it, where the straight line between their values meets the level). */
export function shellDistances(d, n, level) {
  const N = n[0] * n[1] * n[2];
  const best = new Float32Array(N).fill(Infinity);
  const F = new Float32Array(N);
  const most = Math.max(...n);
  const f = new Float64Array(most);
  const v = new Int32Array(most);
  const z = new Float64Array(most + 1);
  for (let a = 0; a < 3; a++) {
    // Along the lines of this axis first, then across them, one axis after the other.
    F.fill(Infinity);
    eachLine(n, a, (o, s, m) => crossingsAlong(d, level, F, o, s, m));
    for (const b of [(a + 1) % 3, (a + 2) % 3]) eachLine(n, b, (o, s, m) => parabolasAlong(F, f, v, z, o, s, m));
    for (let i = 0; i < N; i++) if (F[i] < best[i]) best[i] = F[i];
  }
  for (let i = 0; i < N; i++) best[i] = Math.sqrt(best[i]);
  return best;
}
/**
 * The tower's distances on a box with `clear` metres of clear air about its skin: the exporter's own where it knows them; past that the packer's, measured on
 * from the shell that stands `JOIN` metres short of the last the exporter knows (a distance's own rule: a point past the shell is as far from the skin as the
 * shell is, and as far again as it stands from the shell), the one eased into the other between the two. Measured on from the shell and not from the skin's
 * own place among the points: the skin has cracks and heads narrower than a point, which the exporter's distances know and the points' signs do not (from the
 * skin the Large storm's come out 25 m too far on average and 351 m at the most). `said`: how the two agree where both know.
 */
export function distancesOf(P, clear) {
  const [nx, ny, nz] = P.n;
  const m = P.metres;
  if (m.length !== nx * ny * nz) throw new Error(`tower: ${m.length} distances for ${P.n.join(' by ')} points`);
  // The cloud's own box, and that box with its clear air, laid with the exporter's distances where it has them.
  const at = [Infinity, Infinity, Infinity];
  const to = [-1, -1, -1];
  eachPoint(P.n, (o, i, j, k) => {
    if (m[o] < 0) widen(at, to, [i, j, k]);
  });
  const pad = Math.ceil(clear / P.r) + 1;
  const n = at.map((a, k) => to[k] - a + 1 + 2 * pad);
  const lo = P.lo.map((l, k) => l + (at[k] - pad) * P.r);
  const d = new Float32Array(n[0] * n[1] * n[2]).fill(P.clamp);
  eachPoint(n, (o, i, j, k) => {
    const a = i + at[0] - pad;
    const b = j + at[1] - pad;
    const c = k + at[2] - pad;
    if (a >= 0 && b >= 0 && c >= 0 && a < nx && b < ny && c < nz) d[o] = m[(c * ny + b) * nx + a];
  });
  // Past the shell, outside the skin and inside it.
  const near = P.clamp - JOIN;
  const out = Float32Array.from(d);
  const said = { seen: 0, mean: 0, off: 0, most: 0 };
  for (const side of [-1, 1]) {
    const on = shellDistances(d, n, side * near);
    for (let i = 0; i < d.length; i++) {
      const e = side * d[i];
      if (e < near) continue;
      const w = near + on[i] * P.r;
      const t = Math.min(1, (e - near) / JOIN);
      out[i] = side * (e * (1 - t) + w * t);
      if (e >= P.clamp - 1) continue;
      const g = w - e;
      said.seen++;
      said.mean += g;
      said.off += Math.abs(g);
      said.most = Math.max(said.most, Math.abs(g));
    }
  }
  said.mean /= said.seen;
  said.off /= said.seen;
  return { n, lo, metres: out, said };
}

/** A piece in the game's axes (x, z, up): its cloud's own box and one empty point (the tower's: its clear air) on every side, filled out to 4k + 1 points a side, its outermost points empty. */
function fitted(name, P, hold, clear) {
  let src = P;
  let val = null;
  let said;
  if (name === 'tower') {
    const D = distancesOf(P, clear);
    src = { ...P, n: D.n, lo: D.lo };
    said = D.said;
    val = (o) => Math.round(255 * Math.min(1, Math.max(0, 0.5 + D.metres[o] / (2 * hold))));
  } else {
    if (P.bytes.length !== P.n[0] * P.n[1] * P.n[2]) throw new Error(`${name}: ${P.bytes.length} bytes for ${P.n.join(' by ')} points`);
    val = (o) => P.bytes[o];
  }
  const [nx, ny, nz] = src.n;
  // The box kept, from `a` to `b`: the tower's as its distances were laid, another piece's its cloud and an empty point about it.
  const a = [0, 0, 0];
  const b = [nx - 1, ny - 1, nz - 1];
  if (name !== 'tower') {
    a.fill(Infinity);
    b.fill(-Infinity);
    eachPoint(src.n, (o, i, j, k) => {
      if (CLOUD[name](val(o))) widen(a, b, [i, j, k]);
    });
    for (let c = 0; c < 3; c++) {
      a[c]--;
      b[c]++;
    }
  }
  const n = a.map((q, c) => Math.ceil((b[c] - q) / 4) * 4 + 1);
  const out = new Uint8Array(n[0] * n[1] * n[2]).fill(EMPTY[name]);
  for (let k = a[2] + 1; k < b[2]; k++) {
    for (let j = a[1] + 1; j < b[1]; j++) {
      for (let i = a[0] + 1; i < b[0]; i++) out[((k - a[2]) * n[1] + (b[1] - j)) * n[0] + i - a[0]] = val((k * ny + j) * nx + i);
    }
  }
  return { n, lo: [src.lo[0] + a[0] * P.r, -(src.lo[1] + b[1] * P.r), src.lo[2] + a[2] * P.r], bytes: out, said };
}
/** The copy with every second point, each the average of the 27 about it (1 2 1 along each side, no point counted for more than `most`), its outermost points empty. */
function halved({ n, bytes: T }, none, most) {
  const m = n.map((v) => (v - 1) / 2 + 1);
  const out = new Uint8Array(m[0] * m[1] * m[2]).fill(none);
  const W = [1, 2, 1];
  const about = (i, j, k) => {
    let s = 0;
    for (let c = -1; c < 2; c++) {
      for (let b = -1; b < 2; b++) {
        for (let a = -1; a < 2; a++) s += W[a + 1] * W[b + 1] * W[c + 1] * Math.min(most, T[((2 * k + c) * n[1] + 2 * j + b) * n[0] + 2 * i + a]);
      }
    }
    return Math.round(s / 64);
  };
  for (let k = 1; k < m[2] - 1; k++) {
    for (let j = 1; j < m[1] - 1; j++) {
      for (let i = 1; i < m[0] - 1; i++) out[(k * m[1] + j) * m[0] + i] = about(i, j, k);
    }
  }
  return { n: m, bytes: out };
}
/** The tower's own lean, metres sideways (x, z) for every metre up: the straight line through the middles of its levels, each weighed by its area. */
function leanOf({ n, lo, bytes }, r) {
  let [w, u, uu, x, z, xu, zu] = [0, 0, 0, 0, 0, 0, 0];
  for (let k = 0; k < n[2]; k++) {
    // This level's points of cloud, and their places summed.
    let [c, a, b] = [0, 0, 0];
    for (let j = 0; j < n[1]; j++) {
      for (let i = 0; i < n[0]; i++) {
        if (!CLOUD.tower(bytes[(k * n[1] + j) * n[0] + i])) continue;
        c++;
        a += lo[0] + i * r;
        b += lo[1] + j * r;
      }
    }
    if (!c) continue;
    const y = lo[2] + k * r;
    w += c;
    u += c * y;
    uu += c * y * y;
    x += a;
    z += b;
    xu += a * y;
    zu += b * y;
  }
  const v = uu - (u * u) / w;
  return v > 0 ? [(xu - (x * u) / w) / v, (zu - (z * u) / w) / v] : [0, 0];
}
/**
 * How far the tower's skin reaches by the bytes themselves, whichever copy is read: along the ground from the storm's middle, and how far over `top`. Each the
 * most over the points of its place less its distance, so that a place read between them at a distance d lies no more than d past it (a height is a straight
 * line between the points and a way from the middle bends no higher than one). Over the cells the outer skin may stand in: a point past `clear` with none under
 * it beside it is never read as cloud. (Under its foot the rule closes it: a cloud's base is flat.)
 */
function skinReach(copies, r, lo, hold, clear, top) {
  let reach = 0;
  let over = 0;
  copies.forEach(({ n, bytes }, l) => {
    const [nx, ny, nz] = n;
    const s = r * 2 ** l;
    const metres = (o) => (bytes[o] / 255 - 0.5) * 2 * hold;
    const seen = new Uint8Array(bytes.length);
    eachPoint(n, (o, i, j, k) => {
      if (!(metres(o) < clear)) return;
      for (let c = Math.max(0, k - 1); c <= Math.min(nz - 1, k + 1); c++) {
        for (let b = Math.max(0, j - 1); b <= Math.min(ny - 1, j + 1); b++) {
          for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) seen[(c * ny + b) * nx + a] = 1;
        }
      }
    });
    eachPoint(n, (o, i, j, k) => {
      if (!seen[o]) return;
      const d = metres(o);
      const x = lo[0] + i * s;
      const z = lo[1] + j * s;
      const y = lo[2] + k * s;
      reach = Math.max(reach, Math.sqrt(x * x + z * z) - d);
      over = Math.max(over, y - d - top);
    });
  });
  return { reach: Math.ceil(reach), over: Math.ceil(over) };
}
/** How far the anvil's or the base's cloud reaches from the storm's middle along the ground, whichever copy is read: to the far corner of every cell of a copy that a point with cloud stands at. */
function reachOf(copies, r, lo, cloud) {
  let far = 0;
  copies.forEach(({ n, bytes }, l) => {
    const s = r * 2 ** l;
    const side = (i, a) => Math.max(Math.abs(lo[a] + (i - 1) * s), Math.abs(lo[a] + (i + 1) * s));
    eachPoint(n, (o, i, j) => {
      if (cloud(bytes[o])) far = Math.max(far, side(i, 0) ** 2 + side(j, 1) ** 2);
    });
  });
  return Math.ceil(Math.sqrt(far));
}
/** Where the boxes lie: each in turn, the biggest first, at the free corner that makes the block least. */
function laid(sizes) {
  const vol = (v) => v[0] * v[1] * v[2];
  const order = sizes.map((_, i) => i).sort((a, b) => vol(sizes[b]) - vol(sizes[a]) || a - b);
  const done = [];
  const at = [];
  let block = [0, 0, 0];
  for (const i of order) {
    const s = sizes[i];
    // The corners that may be free: the block's own, and one gap past every box laid, along each side.
    const [xs, ys, zs] = [0, 1, 2].map((k) => [0, ...done.map((d) => d.o[k] + d.s[k] + GAP)]);
    let best = null;
    for (const z of zs) {
      for (const y of ys) {
        for (const x of xs) {
          const o = [x, y, z];
          if (done.some((d) => o.every((v, k) => v < d.o[k] + d.s[k] + GAP && d.o[k] < v + s[k] + GAP))) continue;
          const v = block.map((b, k) => Math.max(b, o[k] + s[k]));
          if (!best || vol(v) < vol(best.v)) best = { o, v };
        }
      }
    }
    done.push({ o: best.o, s });
    at[i] = best.o;
    block = best.v;
  }
  return { block, at };
}

/** The pieces into one block and its header. `gapFill`: what the points between the pieces hold (nought; the test fills them with noise). */
export function packHero(name, pieces, { gapFill = 0, hold = HOLD, clear = CLEAR } = {}) {
  if (!(clear <= hold - 100)) throw new Error('--clear must stand 100 m or more under --hold: the bytes must tell clear air from the skin');
  const all = NAMES.map((k) => {
    const copies = [fitted(k, pieces[k], hold, clear)];
    while (copies.length < COPIES) copies.push(halved(copies[copies.length - 1], EMPTY[k], MOST[k]));
    return copies;
  });
  const flat = all.flat();
  const { block, at } = laid(flat.map((c) => c.n));
  const out = new Uint8Array(block[0] * block[1] * block[2]).fill(gapFill);
  flat.forEach((c, i) => {
    const [w, h, d] = c.n;
    const o = at[i];
    for (let k = 0; k < d; k++) for (let j = 0; j < h; j++) out.set(c.bytes.subarray((k * h + j) * w, (k * h + j + 1) * w), ((k + o[2]) * block[1] + j + o[1]) * block[0] + o[0]);
  });
  const said = {};
  NAMES.forEach((k, i) => {
    const P = pieces[k];
    const c = all[i][0];
    const own =
      k === 'tower'
        ? { ...skinReach(all[i], P.r, c.lo, hold, clear, P.top), clamp: hold, clear, lean: leanOf(c, P.r) }
        : { reach: reachOf(all[i], P.r, c.lo, CLOUD[k]), whole: WHOLE };
    said[k] = { points: c.n, lo: c.lo, step: P.r, foot: P.foot, top: P.top, copies: all[i].map((_, l) => at[i * COPIES + l]), ...own };
  });
  return { head: { version: VERSION, name, credit: CREDIT, axes: 'x, z, up; metres', block, gap: GAP, pieces: said }, block: out, agree: all[0][0].said };
}
/** The one file: four letters, the header's length, the header (filled out with spaces to four bytes), then the block, squeezed (gzip). */
export function heroFile({ head, block }) {
  let text = JSON.stringify(head);
  while (text.length % 4) text += ' ';
  const h = Buffer.from(text, 'latin1');
  const front = Buffer.alloc(8);
  front.write(MAGIC, 0, 'latin1');
  front.writeUInt32LE(h.length, 4);
  return Buffer.concat([front, h, gzipSync(block, { level: 9 })]);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const files = args.filter((a) => !a.startsWith('--'));
  const word = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const name = word('name') ?? 'Hero storm';
  if (files.length !== 2) {
    console.error('node heroPack.mjs <header.json> <out file> [--name="Large storm"] [--hold=1200] [--clear=1000]');
    process.exit(1);
  }
  const P = packHero(name, readShape(files[0]), { hold: +(word('hold') ?? HOLD), clear: +(word('clear') ?? CLEAR) });
  const f = heroFile(P);
  const g = P.agree;
  writeFileSync(files[1], f);
  console.log(`${name}: block ${P.head.block.join(' by ')}, ${(P.block.length / 1e6).toFixed(2)} MB on the card, ${(f.length / 1e6).toFixed(2)} MB to download`);
  console.log(`  the tower's distances past the exporter's reach, against the exporter's own at the ${g.seen} points both know: ${g.off.toFixed(1)} m apart on average, ${g.mean.toFixed(1)} m farther on average, ${g.most.toFixed(0)} m at most`);
  for (const [k, v] of Object.entries(P.head.pieces)) {
    const skin = v.clear ? ` (its skin ${v.over} m over its top by the bytes)` : '';
    const lean = v.lean ? `, lean ${v.lean.map((x) => x.toFixed(4)).join(', ')}` : '';
    console.log(`  ${k}: ${v.points.join(' by ')} points ${v.step} m apart, ${v.reach} m from the middle${skin}; copies at ${v.copies.map((c) => c.join(',')).join('  ')}${lean}`);
  }
}
