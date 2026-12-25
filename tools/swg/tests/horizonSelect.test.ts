// The far ground's selection (the horizon pass's first wave, DESIGN.md §2.4): the CDLOD quadtree from kept stacks held to
// a slow recursive brute force (every node, its reach, its box from the pyramid, the frustum, its range and the edge's
// level) on 500 random cameras from 2 m to 2 km up, and to what the hole means: no leaf on a standing chunk, a leaf on
// every chunk-less cell of the square the view reaches, nothing selected twice and every place of the reach in view under
// exactly one, every leaf edge with a standing chunk across it under a skirt; and the counts of §2.4's table. Held besides:
// the walk to the bytes of the one it took over from; the choice kept over frames (`RingChoice`) at its worst, the eye
// moved the whole slack and the look turned the whole allowance at once, to leave out nothing that could be seen; and each
// reason it is made again to its own line. Each check is shown failing with its cause taken out of today's own file.
//
// Run: node tools/swg/tests/horizonSelect.test.ts
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as TODAY from '../../../src/world/horizon/horizonMath.ts';
import { HORIZON_TUNE, HoleGrid, LEAF, RingSelector, cameraFrustum, ringEdgeLevel, type MinMaxPyramid, type RingAsk } from '../../../src/world/horizon/horizonMath.ts';
import { atBase, withFault } from './atBase.ts';
import { newAsk, rolling, testAsk, testCamera, testHole, testPyramid } from './horizonFixtures.ts';
import { tierStart } from '../../../src/ui/qualityTiers.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const shift = { x: 1, z: 0 };
const pyr = testPyramid(24000, shift);
const hole = new HoleGrid();
const sel = new RingSelector();
const cam = testCamera();
const frustum = new THREE.Frustum();
const m = new THREE.Matrix4();
const ask = newAsk();

/** The slow way: every node by its definition, recursively, with boxes made fresh. */
function brute(f: THREE.Frustum, a: RingAsk, p: MinMaxPyramid, h: HoleGrid, out: Set<string>, skirts: Set<string>): void {
  const top = Math.min(a.levels - 1, p.levels - 1);
  const S = LEAF * 2 ** top;
  const sq = { x0: a.cx0 * LEAF + a.shiftX, x1: (a.cx1 + 1) * LEAF + a.shiftX, z0: a.cz0 * LEAF + a.shiftZ, z1: (a.cz1 + 1) * LEAF + a.shiftZ };
  const visit = (L: number, i: number, j: number): void => {
    const size = LEAF * 2 ** L;
    const x0 = a.shiftX + i * size;
    const z0 = a.shiftZ + j * size;
    const near = Math.hypot(Math.max(x0 - a.ex, 0, a.ex - x0 - size), Math.max(z0 - a.ez, 0, a.ez - z0 - size));
    if (near > a.reach) return;
    // A node finer than a leaf (wave 3b) reads its leaf's heights.
    const pL = Math.max(L, 0);
    const pSize = LEAF * 2 ** pL;
    const n = p.n / 2 ** pL;
    const pi = Math.floor((x0 - p.x0) / pSize);
    const pj = Math.floor((z0 - p.z0) / pSize);
    if (pi < 0 || pj < 0 || pi >= n || pj >= n) return;
    const lo = p.lo[pL][pj * n + pi];
    const hi = p.hi[pL][pj * n + pi];
    if (!(lo <= hi)) return;
    if (!f.intersectsBox(new THREE.Box3(new THREE.Vector3(x0, lo - a.drop - a.pad, z0), new THREE.Vector3(x0 + size, hi + a.pad, z0 + size)))) return;
    const meets = sq.x0 <= x0 + size && sq.x1 >= x0 && sq.z0 <= z0 + size && sq.z1 >= z0;
    const dy = Math.max(lo - a.drop - a.ey, 0, a.ey - hi);
    const d = Math.hypot(Math.max(x0 - a.ex, 0, a.ex - x0 - size), dy, Math.max(z0 - a.ez, 0, a.ez - z0 - size));
    if (L <= 0) {
      if (L === 0 && i >= a.cx0 && i <= a.cx1 && j >= a.cz0 && j <= a.cz1 && h.standing(i, j)) return;
      // The finer levels (wave 3b): by range alone, level 0 at the 4 m level's range, the 4 m level at the 2 m level's.
      if (L > a.finest && d < (L === 0 ? a.r1 : a.r2)) {
        for (let q = 0; q < 4; q++) visit(L - 1, i * 2 + (q & 1), j * 2 + (q >> 1));
        return;
      }
      out.add(`${L},${i},${j}`);
      if (meets) {
        const k = 2 ** -L;
        const li = Math.floor(i / k);
        const lj = Math.floor(j / k);
        const mi = i - li * k;
        const mj = j - lj * k;
        if (mj === 0 && h.standing(li, lj - 1)) skirts.add(`${L},${i},${j},1`);
        if (mi === k - 1 && h.standing(li + 1, lj)) skirts.add(`${L},${i},${j},2`);
        if (mj === k - 1 && h.standing(li, lj + 1)) skirts.add(`${L},${i},${j},3`);
        if (mi === 0 && h.standing(li - 1, lj)) skirts.add(`${L},${i},${j},4`);
      }
      return;
    }
    const gap = Math.max(sq.x0 - (x0 + size), x0 - sq.x1, sq.z0 - (z0 + size), z0 - sq.z1);
    if (meets || d < a.lod0 * 2 ** (L - 1) || L > Math.floor(ringEdgeLevel(gap, a.edgeBand, a.morph))) {
      for (let q = 0; q < 4; q++) visit(L - 1, i * 2 + (q & 1), j * 2 + (q >> 1));
    } else out.add(`${L},${i},${j}`);
  };
  for (let j = Math.floor((a.ez - a.reach - a.shiftZ) / S); j <= Math.floor((a.ez + a.reach - a.shiftZ) / S); j++) for (let i = Math.floor((a.ex - a.reach - a.shiftX) / S); i <= Math.floor((a.ex + a.reach - a.shiftX) / S); i++) visit(top, i, j);
}

let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
let agree = 0;
let leafOnChunk = 0;
let overlaps = 0;
let uncovered = 0;
let covered = 0;
let skirtMiss = 0;
let rangeBad = 0;
let edgeBad = 0;
const radius = 6;
const CAMERAS = 500;
for (let c = 0; c < CAMERAS; c++) {
  const x = (rnd() * 2 - 1) * 6000;
  const z = (rnd() * 2 - 1) * 6000;
  // Every tenth from 3 to 5 km, where a node beside the square escapes the range rule and the edge's bands decide it.
  const up = c % 10 === 0 ? 3000 + 2000 * rnd() : c % 5 === 0 ? 2000 * rnd() : 2 + 40 * rnd();
  cam.position.set(x, rolling(x, z) + up, z);
  // Every tenth looks nearly straight down from up to 2 km: only there do the edge's bands, not the range, decide the nodes by
  // the square (from near the ground the range rule always splits them first).
  cam.rotation.set(c % 10 === 0 ? -1.4 - 0.15 * rnd() : -0.5 * rnd() + (up > 300 ? -0.4 : 0), rnd() * Math.PI * 2, 0, 'YXZ');
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  HORIZON_TUNE.reach = [3300, 8000, 16000][c % 3];
  const pcx = Math.floor(x / LEAF);
  const pcz = Math.floor(z / LEAF);
  // A few chunks of the radius still streaming, as an arrival leaves them.
  testHole(hole, pcx, pcz, radius, (cx, cz) => (cx * 7 + cz * 13 + c) % 23 === 0);
  testAsk(ask, cam.position, 0, radius, shift);
  cameraFrustum(cam, m, frustum);
  sel.select(frustum, ask, pyr, hole);
  const got = new Set<string>();
  for (let k = 0; k < sel.patchCount; k++) {
    const L = sel.patches[k * 4 + 2];
    const size = LEAF * 2 ** L;
    got.add(`${L},${Math.round((sel.patches[k * 4] - shift.x) / size)},${Math.round((sel.patches[k * 4 + 1] - shift.z) / size)}`);
  }
  const gotSkirts = new Set<string>();
  for (let k = 0; k < sel.skirtCount; k++) {
    const sL = sel.skirts[k * 4 + 2];
    const sSize = LEAF * 2 ** sL;
    gotSkirts.add(`${sL},${Math.round((sel.skirts[k * 4] - shift.x) / sSize)},${Math.round((sel.skirts[k * 4 + 1] - shift.z) / sSize)},${sel.skirts[k * 4 + 3]}`);
  }
  const want = new Set<string>();
  const wantSkirts = new Set<string>();
  brute(frustum, ask, pyr, hole, want, wantSkirts);
  if (got.size === want.size && [...want].every((k) => got.has(k)) && gotSkirts.size === wantSkirts.size && [...wantSkirts].every((k) => gotSkirts.has(k)) && got.size === sel.patchCount) agree++;
  // Cells of 16 m (a quarter of a leaf, the finest node wave 3b draws): every one under one node at most; none on a standing chunk.
  const cells = new Map<number, number>();
  const key = (i: number, j: number) => (i + 400000) * 800003 + (j + 400000);
  for (const k of got) {
    const [L, i, j] = k.split(',').map(Number);
    const s = 2 ** (L + 2);
    if (L <= 0 && hole.standing(Math.floor(i / 2 ** -L), Math.floor(j / 2 ** -L))) leafOnChunk++;
    // A finer node stands past its own coarser level's range (wave 3b): level 0 past the 4 m level's, the 4 m level past the 2 m level's.
    if (L === 0 || L === -1) {
      const size = LEAF * 2 ** L;
      const x0 = shift.x + i * size;
      const z0 = shift.z + j * size;
      const n0 = pyr.n;
      const li = Math.floor((x0 - pyr.x0) / LEAF);
      const lj = Math.floor((z0 - pyr.z0) / LEAF);
      const lo = pyr.lo[0][lj * n0 + li];
      const hi = pyr.hi[0][lj * n0 + li];
      const d = Math.hypot(Math.max(x0 - x, 0, x - x0 - size), Math.max(lo - ask.drop - cam.position.y, 0, cam.position.y - hi), Math.max(z0 - z, 0, z - z0 - size));
      if (L > ask.finest && d < (L === 0 ? ask.r1 : ask.r2)) rangeBad++;
    }
    for (let b = 0; b < s; b++) for (let a = 0; a < s; a++) cells.set(key(i * s + a, j * s + b), (cells.get(key(i * s + a, j * s + b)) ?? 0) + 1);
    // The range rule: a node of level L stands past level L-1's range; the edge rule: never coarser than the edge asks.
    if (L > 0) {
      const leaves = 2 ** L;
      const size = LEAF * leaves;
      const x0 = shift.x + i * size;
      const z0 = shift.z + j * size;
      const n = pyr.n / leaves;
      const lo = pyr.lo[L][Math.round((z0 - pyr.z0) / size) * n + Math.round((x0 - pyr.x0) / size)];
      const hi = pyr.hi[L][Math.round((z0 - pyr.z0) / size) * n + Math.round((x0 - pyr.x0) / size)];
      const d = Math.hypot(Math.max(x0 - x, 0, x - x0 - size), Math.max(lo - ask.drop - cam.position.y, 0, cam.position.y - hi), Math.max(z0 - z, 0, z - z0 - size));
      if (d < ask.lod0 * 2 ** (L - 1)) rangeBad++;
      const gap = Math.max((ask.cx0 * LEAF + shift.x) - (x0 + size), x0 - ((ask.cx1 + 1) * LEAF + shift.x), (ask.cz0 * LEAF + shift.z) - (z0 + size), z0 - ((ask.cz1 + 1) * LEAF + shift.z));
      if (L > Math.floor(ringEdgeLevel(gap, ask.edgeBand, ask.morph))) edgeBad++;
    }
  }
  for (const v of cells.values()) if (v > 1) overlaps++;
  // Every place of the reach in view: under exactly one node, or a standing chunk.
  for (let s = 0; s < 40; s++) {
    const px = x + (rnd() * 2 - 1) * ask.reach;
    const pz = z + (rnd() * 2 - 1) * ask.reach;
    if (Math.hypot(px - x, pz - z) > ask.reach) continue;
    const pt = new THREE.Vector3(px, rolling(px, pz), pz);
    if (!frustum.containsPoint(pt)) continue;
    const ci = Math.floor((px - shift.x) / LEAF);
    const cj = Math.floor((pz - shift.z) / LEAF);
    if (hole.standing(ci, cj) && ci >= ask.cx0 && ci <= ask.cx1 && cj >= ask.cz0 && cj <= ask.cz1) continue;
    covered++;
    if ((cells.get(key(Math.floor((px - shift.x) / 16), Math.floor((pz - shift.z) / 16))) ?? 0) !== 1) uncovered++;
  }
  // Every node edge on a leaf's edge with a standing chunk across: a skirt, at the node's own level.
  for (const k of got) {
    const [L, i, j] = k.split(',').map(Number);
    if (L > 0) continue;
    const f = 2 ** -L;
    const li = Math.floor(i / f);
    const lj = Math.floor(j / f);
    const sides: [number, number, number, boolean][] = [[li, lj - 1, 1, j - lj * f === 0], [li + 1, lj, 2, i - li * f === f - 1], [li, lj + 1, 3, j - lj * f === f - 1], [li - 1, lj, 4, i - li * f === 0]];
    for (const [ni, nj, side, onEdge] of sides) {
      const inSquare = li >= ask.cx0 - 1 && li <= ask.cx1 + 1 && lj >= ask.cz0 - 1 && lj <= ask.cz1 + 1;
      if (onEdge && inSquare && hole.standing(ni, nj) && !gotSkirts.has(`${L},${i},${j},${side}`)) skirtMiss++;
    }
  }
}
HORIZON_TUNE.reach = 8000;
ok(agree === CAMERAS, `the kept stacks select what the slow brute force does on ${agree} of ${CAMERAS} cameras from 2 m to 5 km up`);
ok(leafOnChunk === 0, 'no leaf stands on a standing chunk');
ok(overlaps === 0, 'no two selected nodes overlap');
ok(uncovered === 0 && covered > 1000, `every place of the reach in view is under exactly one node or a standing chunk (${covered} places)`);
ok(skirtMiss === 0, 'every leaf edge with a standing chunk across it is under a skirt');
ok(rangeBad === 0, "every node coarser than a leaf stands past the finer level's range");
ok(edgeBad === 0, "no node is coarser than the edge's level at its nearest point to the square");

// §2.4's table, on this rolling ground (the design's own counts were measured with a wider wedge, so these run lower).
const table: string[] = [];
for (const [label, reach, up, pitch, shape] of [['3.3 km, on foot', 3300, 2, -0.05, 0], ['8 km, on foot', 8000, 2, -0.05, 0], ['8 km, on foot, shape 0.7 km', 8000, 2, -0.05, 700], ['8 km, on foot, shape 1.2 km', 8000, 2, -0.05, 1200], ['8 km, 500 m up', 8000, 500, -0.25, 0], ['8 km, 500 m up, shape 0.7 km', 8000, 500, -0.25, 700], ['16 km, on foot', 16000, 2, -0.05, 0], ['16 km, 2 km up', 16000, 2000, -0.4, 0]] as const) {
  HORIZON_TUNE.reach = reach;
  HORIZON_TUNE.shape = shape > 0;
  HORIZON_TUNE.shapeReach = shape || 700;
  cam.position.set(0, rolling(0, 0) + up, 0);
  cam.rotation.set(pitch, 0.7, 0, 'YXZ');
  cam.updateMatrixWorld();
  testHole(hole, 0, 0, radius);
  testAsk(ask, cam.position, 0, radius, shift);
  cameraFrustum(cam, m, frustum);
  const t0 = performance.now();
  for (let r = 0; r < 50; r++) sel.select(frustum, ask, pyr, hole);
  const us = ((performance.now() - t0) * 1000) / 50;
  table.push(`${label}: ${sel.patchCount} patches (2 m ${sel.perFine[1]}, 4 m ${sel.perFine[0]}, levels ${Array.from(sel.perLevel).filter((v, i) => v || i < 2).join('/')}), ${sel.skirtCount} skirts, ${sel.patchCount * 128 + sel.skirtCount * 32} triangles, ${us.toFixed(0)} us`);
}
HORIZON_TUNE.reach = 8000;
HORIZON_TUNE.shape = true;
HORIZON_TUNE.shapeReach = 700;
console.log(table.map((t) => `note ${t}`).join('\n'));
ok(table.length === 8, "§2.4's table worked out (the notes above)");

// ---------------------------------------------------------------- one walk, the same pieces in the same order

type M = typeof TODAY;
const BEFORE = '98e5f0e';
{
  // The walk of before asked three for every box against every side of the view; today's hands a side a node stands wholly
  // inside on to its four. Held to it by the bytes of both arrays: their order goes to the card, nearest first.
  const old = await atBase<M>('src/world/horizon/horizonMath.ts', BEFORE);
  if (!old) console.log(`note git cannot hand ${BEFORE} over: the brute force above holds the walk alone`);
  else {
    const rooms = [
      [new RingSelector(), new old.RingSelector()],
      [new RingSelector(900, 20), new old.RingSelector(900, 20)],
    ] as const;
    let differ = 0;
    let compared = 0;
    let cutViews = 0;
    for (let c = 0; c < 600; c++) {
      const x = (rnd() * 2 - 1) * 6000;
      const z = (rnd() * 2 - 1) * 6000;
      const up = c % 4 === 0 ? 3000 * rnd() : 2 + 40 * rnd();
      cam.position.set(x, rolling(x, z) + up, z);
      cam.rotation.set(0.3 - 1.8 * rnd(), rnd() * Math.PI * 2, (rnd() - 0.5) * 0.6, 'YXZ');
      cam.updateMatrixWorld();
      HORIZON_TUNE.reach = [3300, 8000, 16000][c % 3];
      testHole(hole, Math.floor(x / LEAF), Math.floor(z / LEAF), radius, (cx, cz) => c % 2 === 0 && (cx * 7 + cz * 13 + c) % 5 === 0);
      testAsk(ask, cam.position, 0, radius, shift, { side: c % 5 === 0 ? 2048 : 1024, bakeStep: c % 5 === 0 ? 4 : 8 });
      cameraFrustum(cam, m, frustum);
      for (const [now, was] of rooms) {
        now.select(frustum, ask, pyr, hole);
        was.select(frustum, ask, pyr, hole as never);
        compared += now.patchCount;
        if (now.overflow > 0) cutViews++;
        const same = now.patchCount === was.patchCount && now.skirtCount === was.skirtCount && now.overflow === was.overflow && now.holeLeaves === was.holeLeaves && now.perLevel.every((v, i) => v === was.perLevel[i]) && now.perFine.every((v, i) => v === was.perFine[i]) && now.patches.subarray(0, now.patchCount * 4).every((v, i) => Object.is(v, was.patches[i])) && now.skirts.subarray(0, now.skirtCount * 4).every((v, i) => Object.is(v, was.skirts[i]));
        if (!same) differ++;
      }
    }
    HORIZON_TUNE.reach = 8000;
    ok(differ === 0 && compared > 500_000 && cutViews > 300, `the walk writes ${BEFORE}'s own bytes, piece for piece and skirt for skirt in its order, on 600 views with the room the game makes and with one too small (${compared} pieces; ${cutViews} views cut)`);
  }
}

// ---------------------------------------------------------------- the choice kept over frames

/** A view of the picture the owner plays in (2.4 to 1), or another. */
const viewCamera = (fov = 60, aspect = 2.4): THREE.PerspectiveCamera => {
  const c = testCamera();
  c.fov = fov;
  c.aspect = aspect;
  c.updateProjectionMatrix();
  return c;
};
/** The camera `from` turned `angle` about a world axis and moved, its matrices made. */
const turned = (to: THREE.PerspectiveCamera, from: THREE.PerspectiveCamera, axis: THREE.Vector3, angle: number, move: THREE.Vector3): void => {
  to.quaternion.setFromAxisAngle(axis, angle).multiply(from.quaternion);
  to.position.copy(from.position).add(move);
  to.updateMatrixWorld();
};
/** The furthest a view may be turned about an axis with the choice still held, by the game's own word (`holds`). */
const mostTurn = (choice: TODAY.RingChoice, from: THREE.PerspectiveCamera, to: THREE.PerspectiveCamera, axis: THREE.Vector3, move: THREE.Vector3, a: RingAsk): number => {
  let lo = 0;
  let hi = 0.35;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    turned(to, from, axis, mid, move);
    if (choice.holds(to, a, pyr, hole)) lo = mid;
    else hi = mid;
  }
  return lo;
};

{
  // The allowance is what the pad is worth at the picture's corners, not at its sides.
  const still = new THREE.Vector3();
  const worth = (fov: number, aspect: number): number => {
    const from = viewCamera(fov, aspect);
    from.position.set(10, rolling(10, 10) + 2, 10);
    from.updateMatrixWorld();
    testHole(hole, 0, 0, radius);
    testAsk(ask, from.position, 0, radius, shift);
    const choice = new TODAY.RingChoice();
    choice.take(from, ask, pyr, hole);
    let least = 1;
    for (const axis of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.6, 0.64, 0.48]]) least = Math.min(least, mostTurn(choice, from, viewCamera(fov, aspect), new THREE.Vector3(...axis), still, ask));
    return (least * 180) / Math.PI;
  };
  const a = worth(60, 2.4);
  const b = worth(90, 2.4);
  const c = worth(45, 3840 / 1431);
  ok(Math.abs(a - 3.2) < 0.01 && Math.abs(b - 2.54) < 0.01 && c > 3 && c < TODAY.KEEP_PAD, `a pad of ${TODAY.KEEP_PAD} degrees at the sides allows a turn of ${a.toFixed(2)} degrees at 60 degrees high and 2.4 to 1, ${b.toFixed(2)} at 90, ${c.toFixed(2)} on the owner's own screen at 45: what it is worth at the corners`);
}

/**
 * The choice of module `mod` at its worst: from places, heights and looks at random, the eye moved the whole slack and the
 * view turned as far as the choice says it holds (its own `holds`), at once, straight over each side at each of the
 * picture's corners, about random axes, and straight up; then everything today's walk picks for that very picture looked
 * for in the kept pieces. One is held if it is kept, or if the kept walk split it and every quarter the picture meets is
 * held in turn; one left out is looked at with 4,000 points of its box, and any of them in the picture could be seen.
 */
function worst(mod: M, poses: number): { wanted: number; left: number; seen: number; views: number; let: number; kept: number; fresh: number } {
  const from = viewCamera();
  const live = viewCamera();
  const kept = new mod.RingSelector();
  const fresh = new RingSelector();
  const wide = new mod.RingChoice();
  const now = newAsk();
  const first = newAsk();
  const pv = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const box = new THREE.Box3();
  const T = Math.tan(Math.PI / 6);
  const A = 2.4;
  const out = { wanted: 0, left: 0, seen: 0, views: 0, let: 0, kept: 0, fresh: 0 };
  const sizeOf = (L: number) => LEAF * 2 ** L;
  const key = (x: number, z: number, L: number) => ((x - shift.x) / 16 + 40000) * 1_000_000 + ((z - shift.z) / 16 + 40000) * 10 + L + 2;
  const boxOf = (x: number, z: number, L: number, pad: number): boolean => {
    const pl = Math.max(L, 0);
    const n = pyr.n >> pl;
    const i = Math.floor((x - pyr.x0) / sizeOf(pl));
    const j = Math.floor((z - pyr.z0) / sizeOf(pl));
    if (i < 0 || j < 0 || i >= n || j >= n) return false;
    box.min.set(x, pyr.lo[pl][j * n + i] - now.drop - pad, z);
    box.max.set(x + sizeOf(L), pyr.hi[pl][j * n + i] + pad, z + sizeOf(L));
    return true;
  };
  const inReach = (a: RingAsk, x: number, z: number, L: number): boolean => {
    const hx = Math.max(x - a.ex, 0, a.ex - x - sizeOf(L));
    const hz = Math.max(z - a.ez, 0, a.ez - z - sizeOf(L));
    return hx * hx + hz * hz <= a.reach * a.reach;
  };
  const stands = (x: number, z: number, L: number): boolean => L <= 0 && hole.standing(Math.floor((x - shift.x) / LEAF), Math.floor((z - shift.z) / LEAF));
  const canBeSeen = (x: number, z: number, L: number): boolean => {
    boxOf(x, z, L, now.pad);
    for (let q = 0; q < 4000; q++) {
      at.set(box.min.x + rnd() * (box.max.x - box.min.x), box.min.y + rnd() * (box.max.y - box.min.y), box.min.z + rnd() * (box.max.z - box.min.z)).applyMatrix4(live.matrixWorldInverse);
      if (-at.z > 0.05 && Math.abs(at.x) <= -at.z * T * A && Math.abs(at.y) <= -at.z * T) return true;
    }
    return false;
  };
  let set = new Set<number>();
  const lost: [number, number, number][] = [];
  const held = (x: number, z: number, L: number): boolean => {
    if (set.has(key(x, z, L))) return true;
    if (L <= -2 || !inReach(wide.ask, x, z, L) || !boxOf(x, z, L, now.pad) || !wide.frustum.intersectsBox(box)) {
      lost.push([x, z, L]);
      return false;
    }
    let all = true;
    for (let q = 0; q < 4; q++) {
      const qx = x + (q & 1) * (sizeOf(L) / 2);
      const qz = z + (q >> 1) * (sizeOf(L) / 2);
      if (inReach(now, qx, qz, L - 1) && !stands(qx, qz, L - 1) && boxOf(qx, qz, L - 1, now.pad) && frustum.intersectsBox(box) && !held(qx, qz, L - 1)) all = false;
    }
    return all;
  };
  const askAt = (a: RingAsk, p: THREE.Vector3, up: number, cx: number, cz: number): void => {
    testAsk(a, p, 0, radius, shift, { eyeOver: up });
    // The square is the stream's, about the player and not the eye: the same for both (a change of it chooses again).
    a.cx0 = cx - radius - 1;
    a.cx1 = cx + radius + 1;
    a.cz0 = cz - radius - 1;
    a.cz1 = cz + radius + 1;
  };
  for (let c = 0; c < poses; c++) {
    const x = (rnd() * 2 - 1) * 4000;
    const z = (rnd() * 2 - 1) * 4000;
    const up = rnd() < 0.5 ? 5 + 1000 * rnd() : 1.8;
    const cx = Math.floor(x / LEAF);
    const cz = Math.floor(z / LEAF);
    // A third with every near chunk standing, a third with some still to come, a third with none (a fast ship).
    testHole(hole, cx, cz, radius, () => c % 3 === 2 || (c % 3 === 1 && rnd() < 0.4));
    from.position.set(x, rolling(x, z) + up, z);
    from.rotation.set(0.2 - 1.4 * rnd(), rnd() * Math.PI * 2, 0, 'YXZ');
    from.updateMatrixWorld();
    askAt(first, from.position, up, cx, cz);
    wide.take(from, first, pyr, hole);
    kept.select(wide.frustum, wide.ask, pyr, hole);
    out.kept += kept.patchCount;
    set = new Set();
    for (let k = 0; k < kept.patchCount; k++) set.add(key(kept.patches[k * 4], kept.patches[k * 4 + 1], kept.patches[k * 4 + 2]));
    for (let v = 0; v < 14; v++) {
      const move = new THREE.Vector3();
      const axis = new THREE.Vector3();
      if (v < 8) {
        // A corner's ray turned straight over one of its two sides, the eye moved straight out through that side.
        const sx = v & 1 ? 1 : -1;
        const sy = v & 2 ? 1 : -1;
        const ray = new THREE.Vector3(sx * T * A, sy * T, -1).applyMatrix3(new THREE.Matrix3().setFromMatrix4(from.matrixWorld)).normalize();
        const n = wide.frustum.planes[v < 4 ? (sx > 0 ? 0 : 1) : sy > 0 ? 3 : 2].normal;
        axis.crossVectors(n, ray).normalize();
        move.copy(n).multiplyScalar(-1);
      } else {
        axis.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
        // Two straight up, where the reach grows fastest.
        if (v < 12) move.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
        else move.set(0, 1, 0);
      }
      move.multiplyScalar(TODAY.KEEP_SLACK * 0.9999);
      live.position.copy(from.position).add(move);
      askAt(now, live.position, up + move.y, cx, cz);
      turned(live, from, axis, mostTurn(wide, from, live, axis, move, now), move);
      out.views++;
      if (!wide.holds(live, now, pyr, hole)) {
        out.let++;
        continue;
      }
      cameraFrustum(live, pv, frustum);
      fresh.select(frustum, now, pyr, hole);
      out.fresh += fresh.patchCount;
      for (let k = 0; k < fresh.patchCount; k++) {
        out.wanted++;
        lost.length = 0;
        if (held(fresh.patches[k * 4], fresh.patches[k * 4 + 1], fresh.patches[k * 4 + 2])) continue;
        out.left++;
        if (lost.some((q) => canBeSeen(...q))) out.seen++;
      }
    }
  }
  return out;
}

{
  const say = (r: ReturnType<typeof worst>) => `${r.wanted} pieces wanted in ${r.views} views, ${r.left} not kept, ${r.seen} of those could be seen`;
  // Low's and Medium's, the same twice as far, and High's and Ultra's.
  for (const [reach, lod0] of [[8000, 1400], [16000, 1400], [tierStart('horizon.reach', 'high'), tierStart('horizon.lod0', 'high')]]) {
    HORIZON_TUNE.reach = reach;
    HORIZON_TUNE.lod0 = lod0;
    const r = worst(TODAY, 60);
    // (A view whose taller reach asks for a level more is chosen again and not looked at: a handful.)
    ok(r.seen === 0 && r.let < r.views / 50 && r.wanted > 500_000, `at its worst, the eye moved the whole slack and the look turned the whole allowance at once, the kept choice leaves out nothing that could be seen at ${reach / 1000} km with level 0 to ${lod0} m (${say(r)}; ${(r.kept / 60).toFixed(0)} kept against ${(r.fresh / r.views).toFixed(0)} a frame's own)`);
  }
  // Each part of the margin taken out: the same test sees ground missing, so it can.
  HORIZON_TUNE.reach = 8000;
  HORIZON_TUNE.lod0 = 1400;
  const FILE = 'src/world/horizon/horizonMath.ts';
  for (const [what, was, to] of [
    ['the sides are not moved out by the slack', 'plane.constant = KEEP_SLACK - (', 'plane.constant = 0 - ('],
    ["the allowance is the sides' five degrees and not the corners'", 'if (at < least) least = at;', 'least = Math.sin((KEEP_PAD * Math.PI) / 180);'],
    ["the reach leaves out what the slack's climb grows it by", 'k.reach = most[1] + KEEP_SLACK;', 'k.reach = a.reach + KEEP_SLACK;'],
    ["level 0's range is not longer by the slack", 'splitAt[L + 2] = a.lod0 * (1 << (L - 1)) * (a.lod0 * (1 << (L - 1)));', 'splitAt[L + 2] = (a.lod0 - KEEP_SLACK) * (1 << (L - 1)) * ((a.lod0 - KEEP_SLACK) * (1 << (L - 1)));'],
  ] as const) {
    const r = worst(await withFault<M>(FILE, was, to), 60);
    ok(r.seen > 0, `and it is seen where ${what} (${say(r)})`);
  }
}

// ---- when it is chosen again: each reason alone, and each seen to be missed with its own line taken out
{
  HORIZON_TUNE.reach = 8000;
  const FILE = 'src/world/horizon/horizonMath.ts';
  interface State {
    cam: THREE.PerspectiveCamera;
    ask: RingAsk;
    pyr: MinMaxPyramid | null;
    hole: HoleGrid;
  }
  /** A choice of `mod`'s taken from one standing view, then `change` made to that view: whether it is still held. */
  const heldAfter = (mod: M, change: (s: State, c: TODAY.RingChoice) => void): boolean => {
    const s: State = { cam: viewCamera(), ask: newAsk(), pyr: { ...pyr, moved: 7 }, hole: new HoleGrid() };
    s.cam.position.set(20, rolling(20, 20) + 300, 20);
    s.cam.rotation.set(-0.2, 0.7, 0, 'YXZ');
    s.cam.updateMatrixWorld();
    testHole(s.hole, 0, 0, radius, (cx, cz) => cx === 3 && cz === 3);
    testAsk(s.ask, s.cam.position, 0, radius, shift, { eyeOver: 300 });
    const c = new mod.RingChoice();
    c.take(s.cam, s.ask, s.pyr, s.hole);
    change(s, c);
    s.cam.updateMatrixWorld();
    return c.holds(s.cam, s.ask, s.pyr, s.hole);
  };
  const turn = (axis: 'rotateX' | 'rotateY' | 'rotateZ', deg: number) => (s: State) => void s.cam[axis]((deg * Math.PI) / 180);
  const lens = (f: (c: THREE.PerspectiveCamera) => void) => (s: State) => {
    f(s.cam);
    s.cam.updateProjectionMatrix();
  };
  const EYE = 'if (!(dx * dx + dy * dy + dz * dz <= KEEP_SLACK * KEEP_SLACK)) return false;';
  const SHAPE = 'for (let i = 0; i < 16; i++) if (p[i] !== shape[i]) return false;';
  const cases: [string, (s: State, c: TODAY.RingChoice) => void, string, string][] = [
    ['the eye past the slack to the side', (s) => void (s.ask.ex += TODAY.KEEP_SLACK + 0.01), EYE, ''],
    ['the eye past the slack upward', (s) => void (s.ask.ey -= TODAY.KEEP_SLACK + 0.01), EYE, ''],
    ['the eye past the slack ahead', (s) => void (s.ask.ez += TODAY.KEEP_SLACK + 0.01), EYE, ''],
    ['the look turned to the side past the allowance', turn('rotateY', 3.25), 'return same >= most[0];', 'return same === same;'],
    ['the look turned up past the allowance', turn('rotateX', 3.25), 'return same >= most[0];', 'return same === same;'],
    ['the look rolled past the allowance', turn('rotateZ', 3.25), 'return same >= most[0];', 'return same === same;'],
    ['the zoom', lens((c) => void (c.fov += 0.05)), SHAPE, ''],
    ["the window's shape", lens((c) => void (c.aspect += 0.01)), SHAPE, ''],
    ['the near plane', lens((c) => void (c.near = 0.06)), SHAPE, ''],
    ['the far plane', lens((c) => void (c.far = 31000)), SHAPE, ''],
    ['the live reach past the kept one', (s) => void (s.ask.reach += TODAY.KEEP_SLACK * HORIZON_TUNE.heightReach + 0.01), 'a.reach <= most[1] && ', ''],
    ['the live reach well short of the kept one', (s) => void (s.ask.reach *= 1 - TODAY.KEEP_SHORT - 0.001), ' && a.reach >= most[2]', ''],
    ['the streamed square, to the west', (s) => void s.ask.cx0--, 'a.cx0 !== k.cx0 || ', ''],
    ['the streamed square, to the east', (s) => void s.ask.cx1++, 'a.cx1 !== k.cx1 || ', ''],
    ['the streamed square, to the south', (s) => void s.ask.cz0--, 'a.cz0 !== k.cz0 || ', ''],
    ['the streamed square, to the north', (s) => void s.ask.cz1++, ' || a.cz1 !== k.cz1', ''],
    ["the ground's shift in x", (s) => void s.ask.shiftX++, 'a.shiftX !== k.shiftX || ', ''],
    ["the ground's shift in z", (s) => void s.ask.shiftZ++, 'a.shiftZ !== k.shiftZ || ', ''],
    ['the drop', (s) => void (s.ask.drop += 0.1), 'a.drop !== k.drop || ', ''],
    ["the edge's band", (s) => void (s.ask.edgeBand += 1), ' || a.edgeBand !== k.edgeBand', ''],
    ['a level fewer', (s) => void s.ask.levels--, 'a.levels !== k.levels || ', ''],
    ['a level more', (s) => void s.ask.levels++, 'a.levels !== k.levels || ', ''],
    ['the finest level', (s) => void s.ask.finest++, 'a.finest !== k.finest || ', ''],
    ["the 2 m heights' pad", (s) => void s.ask.pad++, ' || a.pad !== k.pad', ''],
    ["level 0's range", (s) => void (s.ask.lod0 += 0.5), 'a.lod0 + KEEP_SLACK !== k.lod0 || ', ''],
    ["the 4 m level's range", (s) => void (s.ask.r1 += 0.5), 'a.r1 + KEEP_SLACK !== k.r1 || ', ''],
    ["the 2 m level's range", (s) => void (s.ask.r2 -= 0.5), ' || a.r2 + KEEP_SLACK !== k.r2', ''],
    [
      'a chunk come and another gone in one frame, their count alike',
      (s) => {
        const n = s.hole.count;
        s.hole.set(3, 3, true);
        s.hole.set(2, 2, false);
        assert.equal(s.hole.count, n);
      },
      ' || hole.moved !== this.holeMoved',
      '',
    ],
    [
      'another hole',
      (s) => {
        const other = new HoleGrid();
        other.moved = s.hole.moved;
        s.hole = other;
      },
      'hole !== this.hole || ',
      '',
    ],
    ['the heights edited in place', (s) => void s.pyr!.moved++, ' || pyr.moved !== this.pyrMoved', ''],
    ["another world's heights", (s) => void (s.pyr = { ...s.pyr! }), 'pyr !== this.pyr || ', ''],
    ['the arrays written over', (_s, c) => c.drop(), '    this.pyr = null;\n    this.hole = null;', '    void 0;'],
  ];
  ok(heldAfter(TODAY, () => {}), 'a frame that changes nothing keeps its choice');
  ok(
    heldAfter(TODAY, (s) => {
      s.ask.ex += 1.5;
      s.ask.ey -= 1.5;
      s.ask.ez += 1.5;
      s.ask.reach += 12;
      s.cam.rotateY(0.03);
      s.cam.rotateX(-0.03);
      s.ask.morph = 0.31;
    }),
    'and one that walks and looks round within the margin',
  );
  const asked: string[] = [];
  const missed: string[] = [];
  const modules = new Map<string, M>();
  for (const [what, change, line, to] of cases) {
    if (heldAfter(TODAY, change)) asked.push(what);
    const mod = modules.get(line) ?? (await withFault<M>(FILE, line, to));
    modules.set(line, mod);
    if (!heldAfter(mod, change)) missed.push(what);
  }
  ok(asked.length === 0, `each of ${cases.length} reasons alone chooses again (${cases.map((c) => c[0]).join('; ')})${asked.length ? `: not ${asked.join('; ')}` : ''}`);
  ok(missed.length === 0, `and each is missed with its own line taken out, so each stands on that line${missed.length ? `: not ${missed.join('; ')}` : ''}`);
  const none = new TODAY.RingChoice();
  ok(!none.holds(viewCamera(), newAsk(), pyr, hole) && !heldAfter(TODAY, (s) => void (s.pyr = null)) && !heldAfter(TODAY, (s) => void (s.ask.ex = Number.NaN)) && !heldAfter(TODAY, (s) => void (s.ask.reach = Number.NaN)), 'a session that has chosen nothing, no heights, and a number that is none choose again too');
}

// ---- the hole's own number: up at every real change, and at nothing else
{
  const h = new HoleGrid();
  const steps: [string, () => void, number][] = [
    ['made at a radius', () => void h.resize(6), 1],
    ['the same radius again', () => void h.resize(6), 0],
    ['emptied while empty', () => h.clear(), 0],
    ['a chunk come', () => h.set(1, 1, true), 1],
    ['the same come again', () => h.set(1, 1, true), 0],
    ['another gone that never stood', () => h.set(2, 2, false), 0],
    ["one come into a gone one's cell before it is let go", () => h.set(1 + h.size, 1, true), 1],
    ['the old one let go after', () => h.set(1, 1, false), 0],
    ['the new one gone', () => h.set(1 + h.size, 1, false), 1],
    ['one more come', () => h.set(4, 4, true), 1],
    ['emptied', () => h.clear(), 1],
    ['another radius', () => void h.resize(9), 1],
  ];
  const wrong = steps.filter(([, f, by]) => {
    const was = h.moved;
    f();
    return h.moved - was !== by;
  });
  ok(wrong.length === 0, `the hole's number goes up at every real change and at nothing else (${steps.map((s) => s[0]).join('; ')})${wrong.length ? `: not at ${wrong.map((s) => s[0]).join('; ')}` : ''}`);
}

// ---- how often a walk and a look round choose, for the report
{
  const c = viewCamera();
  const choice = new TODAY.RingChoice();
  const share = (metres: number, degrees: number): string => {
    choice.made = 0;
    choice.drop();
    const N = 1440;
    for (let f = 0; f < N; f++) {
      const x = 20 + (f / 144) * metres;
      c.position.set(x, rolling(x, 20) + 2, 20);
      c.rotation.set(-0.05, ((f / 144) * degrees * Math.PI) / 180, 0, 'YXZ');
      c.updateMatrixWorld();
      testAsk(ask, c.position, 0, radius, shift, { eyeOver: 2 });
      if (!choice.holds(c, ask, pyr, hole)) choice.take(c, ask, pyr, hole);
    }
    return `${choice.made} of ${N}`;
  };
  console.log(`note choices in ten seconds at 144 frames a second (no chunk made): standing ${share(0, 0)}, walking 5 m a second ${share(5, 0)}, looking round at 30 degrees a second ${share(0, 30)}, at 120 ${share(0, 120)}, both at once ${share(5, 30)}`);
}

console.log(`\nhorizonSelect: ${checks} checks passed`);
