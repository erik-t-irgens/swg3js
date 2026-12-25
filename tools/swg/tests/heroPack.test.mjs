// The hero storm's packer (`heroPack.mjs`), on a made-up shape: a ball between two slabs.
//   1. Every point of the slabs stands in the block where the header says, in the game's axes, and so does every distance of the ball's.
//   2. The tower's distances: the exporter's own where it knows them, and past them true to `HOLD` metres either side, by the ball's own formula.
//   3. The coarser copies: each point the average of the 27 about it (a thickness counted to where it is whole), the outermost empty.
//   4. No box overlaps another, and two points lie between any two.
//   5. The file opens again to the same bytes; the header holds sizes, places and the credit line, and nothing of the tool that made the shape.
//   6. How far the pieces reach is said for every copy.
//   7. A piece whose cloud reaches its own side gets a point more there and loses nothing.
//
// Run: node tools/swg/tests/heroPack.test.mjs
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { CLEAR, COPIES, CREDIT, GAP, HOLD, WHOLE, distancesOf, heroFile, packHero, shellDistances } from '../../clouds/heroPack.mjs';
import { heroHeadOf } from '../../../src/sky/clouds/cloudHero.ts';
import { BALL, CLAMP, LEAN, ballFar, madeStorm } from './heroShapeMade.ts';

let checks = 0;
const ok = (cond, what) => { assert.ok(cond, what); checks++; console.log(`ok   ${what}`); };
const made = madeStorm(), P = packHero('A ball between two slabs', made), { head, block } = P, B = head.block;
const at = (o, i, j, k) => block[((o[2] + k) * B[1] + o[1] + j) * B[0] + o[0] + i];
const NONE = { tower: 255, anvil: 0, base: 0 };

for (const k of ['tower', 'anvil', 'base']) {
  const p = made[k], h = head.pieces[k], [nx, ny, nz] = p.n; let wrong = 0, seen = 0;
  for (let c = 0; c < nz; c++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
    if (a === 0 || b === 0 || c === 0 || a === nx - 1 || b === ny - 1 || c === nz - 1) continue;
    // The point's place in the game's axes: x, z (the header's y the other way round), up. (The tower's own distances stand as given to 100 m short of the last it knows.)
    const m = p.metres?.[(c * ny + b) * nx + a]; if (m !== undefined && Math.abs(m) > CLAMP - 100) continue;
    const i = (p.lo[0] + a * p.r - h.lo[0]) / h.step, j = (-(p.lo[1] + b * p.r) - h.lo[1]) / h.step, u = (p.lo[2] + c * p.r - h.lo[2]) / h.step; seen++;
    // (Past the piece's own box, which is the cloud's, there is none to lose.)
    if ([i, j, u].some((v, q) => v < 0 || v >= h.points[q])) { if (m !== undefined || p.bytes[(c * ny + b) * nx + a] !== 0) wrong++; } else if (at(h.copies[0], i, j, u) !== (m === undefined ? p.bytes[(c * ny + b) * nx + a] : Math.round(255 * (0.5 + m / (2 * HOLD))))) wrong++;
  }
  ok(wrong === 0 && seen > 2000 && h.points.every((n) => n % 4 === 1), `${k}: every one of ${seen} points stands where the header says, in the game's axes; ${h.points.join(' by ')} points`);
}

// The distances past the exporter's. A ball that does not lean: its formula is the exact distance, inside and out.
{
  const D = distancesOf(madeStorm([0, 0]).tower, CLEAR), [nx, ny, nz] = D.n; let most = 0, off = 0, seen = 0, deep = 0, wide = 0, turned = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const want = ballFar(D.lo[0] + i * 100, D.lo[1] + j * 100, D.lo[2] + k * 100, [0, 0]), got = D.metres[(k * ny + j) * nx + i]; if (want < 0 !== got < 0) turned++; if (Math.abs(want) > HOLD) continue; const e = Math.abs(got - want); seen++; off += e; most = Math.max(most, e); deep = Math.min(deep, got); wide = Math.max(wide, got); }
  ok(turned === 0 && most < 30 && off / seen < 5 && deep < -HOLD + 60 && wide > HOLD - 60, `the ball's distances run true to ${HOLD} m either side, where the exporter's stop at ${CLAMP}: ${(off / seen).toFixed(1)} m off on average over ${seen} points, ${most.toFixed(1)} m at most`);
  // (Close by the shell the measure runs a little long, its nearest crossing of a grid line standing beside the nearest place of the shell itself; that stretch is the exporter's own.)
  ok(D.said.seen > 5000 && D.said.off < 12 && D.said.most < 45, `and close by the shell they are measured on from, where the exporter's still stand, the measure is ${D.said.off.toFixed(1)} m apart from those on average at ${D.said.seen} points, ${D.said.most.toFixed(1)} at most`);
  // Clear air on every side of the skin, out to `CLEAR`.
  const least = Math.min(...[0, 1, 2].flatMap((a) => { let m = Infinity; for (const s of [0, D.n[a] - 1]) for (let q = 0; q < D.n[(a + 1) % 3]; q++) for (let r = 0; r < D.n[(a + 2) % 3]; r++) { const c = [0, 0, 0]; c[a] = s; c[(a + 1) % 3] = q; c[(a + 2) % 3] = r; m = Math.min(m, D.metres[(c[2] * ny + c[1]) * nx + c[0]]); } return m; }));
  ok(least >= CLEAR, `the tower's box keeps ${least.toFixed(0)} m of clear air about its skin at the least (${CLEAR} are asked for)`);
  // The measure itself against the plain way (every crossing tried), on a small random field.
  const n = [9, 8, 7], f = new Float32Array(504); let s = 3; for (let i = 0; i < 504; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; f[i] = s / 4294967296 - 0.5; }
  const got = shellDistances(f, n, 0.1), cross = []; for (let k = 0; k < 7; k++) for (let j = 0; j < 8; j++) for (let i = 0; i < 9; i++) [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((v) => { const [a, b, c] = [i + v[0], j + v[1], k + v[2]]; if (a > 8 || b > 7 || c > 6) return; const p = f[(k * 8 + j) * 9 + i] - Math.fround(0.1), q = f[(c * 8 + b) * 9 + a] - Math.fround(0.1); if (p < 0 !== q < 0) { const t = p / (p - q); cross.push([i + v[0] * t, j + v[1] * t, k + v[2] * t]); } });
  let worst = 0; for (let k = 0; k < 7; k++) for (let j = 0; j < 8; j++) for (let i = 0; i < 9; i++) { let m = Infinity; for (const c of cross) m = Math.min(m, Math.hypot(c[0] - i, c[1] - j, c[2] - k)); worst = Math.max(worst, Math.abs(m - got[(k * 8 + j) * 9 + i])); }
  ok(cross.length > 300 && worst < 1e-4, `the measure is the plain one's, every one of ${cross.length} crossings tried, at every point of a random field`);
}

for (const k of ['tower', 'anvil', 'base']) {
  const h = head.pieces[k], most = k === 'tower' ? 255 : 255 * h.whole; let off = 0, sides = 0, seen = 0;
  for (let l = 1; l < COPIES; l++) {
    const n = h.points.map((v) => (v - 1) / 2 ** l + 1), W = [1, 2, 1];
    for (let c = 0; c < n[2]; c++) for (let b = 0; b < n[1]; b++) for (let a = 0; a < n[0]; a++) {
      const got = at(h.copies[l], a, b, c); if (a === 0 || b === 0 || c === 0 || a === n[0] - 1 || b === n[1] - 1 || c === n[2] - 1) { if (got !== NONE[k]) sides++; continue; }
      let s = 0; for (let z = -1; z < 2; z++) for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) s += W[x + 1] * W[y + 1] * W[z + 1] * Math.min(most, at(h.copies[l - 1], 2 * a + x, 2 * b + y, 2 * c + z)); seen++; if (got !== Math.round(s / 64)) off++;
    }
  }
  ok(off === 0 && sides === 0, `${k}: ${seen} points of its two coarser copies are the averages of the 27 about them, their outermost empty`);
}
ok(head.pieces.anvil.whole === WHOLE && head.pieces.base.whole === WHOLE && head.pieces.tower.clamp === HOLD && head.pieces.tower.clear === CLEAR, `the header says from what thickness a point is whole (${WHOLE}), how far the distances run (${HOLD} m) and how much clear air there is (${CLEAR} m)`);

const boxes = Object.values(head.pieces).flatMap((h) => h.copies.map((o, l) => ({ o, n: h.points.map((v) => (v - 1) / 2 ** l + 1) })));
let near = 0; boxes.forEach((a, i) => boxes.forEach((b, j) => { if (i < j && a.o.every((v, k) => v < b.o[k] + b.n[k] + GAP && b.o[k] < v + a.n[k] + GAP)) near++; }));
ok(GAP === 2 && boxes.length === 9 && near === 0 && boxes.every((b) => b.o.every((v, k) => v >= 0 && v + b.n[k] <= B[k])), `nine boxes in a block ${B.join(' by ')}, two points or more between any two`);
const used = boxes.reduce((s, b) => s + b.n[0] * b.n[1] * b.n[2], 0); ok(used / block.length > 0.6, `the block is ${((100 * used) / block.length).toFixed(0)}% full`);

const file = heroFile(P), open = heroHeadOf(file), back = gunzipSync(file.subarray(open.from));
ok(Buffer.compare(back, Buffer.from(block)) === 0 && JSON.stringify(open.head) === JSON.stringify(head), `the file (${file.length} bytes for ${block.length}) opens to the same header and the same block`);
const words = file.subarray(8, open.from).toString('latin1'), known = ['version', 'name', 'credit', 'axes', 'block', 'gap', 'pieces', 'tower', 'anvil', 'base', 'points', 'lo', 'step', 'foot', 'top', 'reach', 'copies', 'whole', 'clamp', 'clear', 'over', 'lean'];
ok(open.head.credit === CREDIT && [...words.matchAll(/"(\w+)":/g)].every((m) => known.includes(m[1])), 'the header holds sizes, places and the credit line and no other word');
assert.throws(() => heroHeadOf(new Uint8Array(64)), /not a hero storm file/); ok(true, 'a file that is none is refused by name');
const old = Buffer.from(file); old.write(words.replace(`"version":${head.version}`, '"version":1'), 8, 'latin1'); assert.throws(() => heroHeadOf(old), /of version 1, and this game reads version 2/); ok(true, 'and so is a file of the version before, whose distances run half as far');

// The lean: the ball's own (the header's y the other way round), and how far the pieces reach, in every copy.
const L = head.pieces.tower.lean; ok(Math.abs(L[0] - LEAN[0]) < 0.01 && Math.abs(L[1] + LEAN[1]) < 0.01, `the tower's lean is read back: ${L.map((x) => x.toFixed(3)).join(', ')} metres sideways for a metre up (made ${LEAN[0]}, ${-LEAN[1]})`);
const farthest = Math.sqrt(BALL.x ** 2 + BALL.y ** 2) + BALL.r, T = head.pieces.tower;
ok(T.reach > farthest && T.reach < farthest + 400 && T.over >= 0 && T.over < 60, `how far the tower's skin reaches: ${T.reach} m from the middle (the ball's farthest ${farthest.toFixed(0)}) and ${T.over} m over its top`);
ok(head.pieces.anvil.reach > 5000 && head.pieces.anvil.reach < 6400, `and the anvil: ${head.pieces.anvil.reach} m, its coarsest copy's too (its rim stands at 5,200)`);

// Cloud that reaches the side of its own box.
const cut = madeStorm(); cut.anvil.n = [57, 45, 5]; cut.anvil.bytes = cut.anvil.bytes.subarray(57 * 45, 57 * 45 * 6); cut.anvil.lo = [-5600, -4400, 7200];
const C = packHero('cut', cut), h = C.head.pieces.anvil, c0 = (i, j, k) => C.block[((h.copies[0][2] + k) * C.head.block[1] + h.copies[0][1] + j) * C.head.block[0] + h.copies[0][0] + i];
let lost = 0; for (let c = 0; c < 5; c++) for (let b = 1; b < 44; b++) for (let a = 1; a < 56; a++) { const q = [(-5600 + a * 200 - h.lo[0]) / 200, (4400 - b * 200 - h.lo[1]) / 200, (7200 + c * 200 - h.lo[2]) / 200], own = cut.anvil.bytes[(c * 45 + b) * 57 + a]; if (own > 0 && (q.some((v, e) => v < 0 || v >= h.points[e]) || c0(...q) !== own)) lost++; }
ok(lost === 0 && h.lo[2] === 7000, 'a slab that fills its box from foot to top gets an empty point under it and loses none of its cloud');
assert.throws(() => packHero('short', { ...made, base: { ...made.base, n: [1, 2, 3] } }), /base: .* bytes for/); ok(true, 'a piece whose bytes do not fill its sides is refused by name');
assert.throws(() => packHero('no air', made, { hold: 600, clear: 600 }), /--clear/); ok(true, 'and so is clear air the bytes could not tell from the skin');
console.log(`\nheroPack: ${checks} checks passed`);
