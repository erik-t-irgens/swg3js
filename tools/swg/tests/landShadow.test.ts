// The land's own long shadows (`src/world/landShadow/`, `src/core/gpu/landShadowGpu.ts`): the rules, the heights and the rounds as the
// game runs them, and the card's walk and read run in node from the very text the card is handed (`landShadowStand.ts`), over a made-up
// land with hills, a range of mountains and a lone cone.
//
//   1. the two sheets lie over the land's own lattices, the game's x the other way from the data's, and lie still
//   2. a cell's answer beside a slow ray over the same heights, at 1, 3, 5, 10 and 30 degrees; the edge on the ground, in metres
//   3. a tower: its own sunlit wall is lit, its shade falls, the near maps' own blockers are left to them within their reach, the least
//      height and the switch; and the far rings, which are asked for by the ground itself: wherever they are drawn, however far the eye,
//      beside a house, under an arch and under a roof's rim, and never a height read a sample off
//   4. past the map, and where nothing stands: lit; no picture is read without a branch
//   5. the rounds: the same seconds at 30, 60 and 144 frames a second, nothing with the clock standing, a half-made round never shown,
//      the clock at its fastest and dragged by hand
//   6. land moved by an edit is laid as the whole would be, and the shade follows
//   7. the towers are never ground: who may read their list
//   8. the dials
//   9. a shape read out of a converted file by its few runs of bytes, and the dev server that answers with them
//
// Run: node tools/swg/tests/landShadow.test.ts
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { getFormat } from 'three/src/renderers/webgpu/utils/WebGPUTextureUtils.js';
import { picturesOf, roadsOf } from './wgslBuild.ts';
import { CARD, CardWalk, LandBlockers, LandFrame, LandHeights, LandShadow, LazyCard, ROOT, RULES, boxOf, cardLook, cardRead, keptAt, madeLand, slowClear, slowRay } from './landShadowStand.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const at = (p: string): string => pathToFileURL(join(ROOT, 'src', p)).href;
const { stampBlockers } = (await import(at('world/landShadow/stampBlockers.ts'))) as typeof import('../../../src/world/landShadow/stampBlockers.ts');
const { lowestPiecesOf, readLowShape, throwsShade } = (await import(at('world/landShadow/blockerShapes.ts'))) as typeof import('../../../src/world/landShadow/blockerShapes.ts');
const { HORIZON_TUNE } = (await import(at('world/horizon/horizonMath.ts'))) as typeof import('../../../src/world/horizon/horizonMath.ts');

let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};
let seed = 12345;
const rnd = (): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const slopeOf = (deg: number): number => Math.tan((deg * Math.PI) / 180);
const CELLS = 1024;

const land = madeLand();
const sheets = RULES.landSheets(land, land.centre, CELLS);
const h = new LandHeights(sheets);
h.lay(land, null, 20);

// ---------------------------------------------------------------- 1. the sheets
{
  const { fine, coarse } = sheets;
  ok(fine.n === CELLS && fine.cell === 9 && coarse.n === 768 && coarse.cell === 64, `the playable land in ${fine.n} cells of ${fine.cell} m, the land beyond in ${coarse.n} of ${coarse.cell} m`);
  // The game's x is the centre's less the data's, its z the data's less the centre's.
  let worst = 0;
  for (let k = 0; k < 400; k++) {
    const i = Math.floor(rnd() * CELLS);
    const j = Math.floor(rnd() * CELLS);
    const rawX = land.centre.x - (fine.x0 + (i + 0.5) * fine.cell);
    const rawZ = fine.z0 + (j + 0.5) * fine.cell + land.centre.z;
    const u = (rawX - land.fine.x0) / 8;
    const v = (rawZ - land.fine.z0) / 8;
    const a = Math.min(land.fine.nx - 2, Math.floor(u));
    const b = Math.min(land.fine.nz - 2, Math.floor(v));
    const H = (x: number, z: number): number => land.fineH[z * land.fine.nx + x];
    const y = (H(a, b) * (1 - u + a) + H(a + 1, b) * (u - a)) * (1 - v + b) + (H(a, b + 1) * (1 - u + a) + H(a + 1, b + 1) * (u - a)) * (v - b);
    worst = Math.max(worst, Math.abs(h.at(0, i, j) - y));
  }
  // The heights are kept in fourteen bits over the land's own range, cut down: a step of them is the most a cell may be out by.
  const step = (h.range * (RULES.CODE_MOST - RULES.HEIGHT_BITS + 1)) / RULES.CODE_MOST;
  ok(step < 0.08 && worst < step + 0.002, `a cell keeps the land's own height at its middle, x turned about (${(worst * 100).toFixed(1)} cm at worst in 400 cells)`);
  let far = 0;
  for (let k = 0; k < 400; k++) {
    const i = Math.floor(rnd() * 768);
    const j = Math.floor(rnd() * 768);
    far = Math.max(far, Math.abs(h.at(1, i, j) - land.coarseH[j * land.coarse.nx + (land.coarse.nx - 1 - i)]));
  }
  ok(far < step + 0.002, `and a cell of the land beyond one sample of it (${(far * 100).toFixed(1)} cm)`);
  // The game's own size, worked out.
  const full = RULES.landSheets({ fine: { x0: -9216, z0: -9216, step: 8, nx: 2305, nz: 2305 }, coarse: { x0: -24576, z0: -24576, step: 64, nx: 768, nz: 768 } }, { x: 0, z: 0 }, RULES.FINE_CELLS);
  const heightsMB = (full.count * 2) / 1048576;
  const pageMB = ((full.fine.n * (full.fine.n + full.coarse.n)) * 4) / 1048576;
  ok(full.fine.cell === 9 && heightsMB < 11 && pageMB === 22, `a whole world: ${heightsMB.toFixed(1)} MB of heights and ${pageMB} MB an answer (two kept a sun, so ${pageMB * 2} MB with one and ${pageMB * 4} with two)`);
}

// ---------------------------------------------------------------- 2. beside the slow ray
const card = new LazyCard();
const eye = { x: 0, y: 0, z: 0 };
const toLight = { x: 1, y: 0, z: 0 };
const toSecond = { x: 0, y: 1, z: 0 };
const f = new LandFrame(toLight, toSecond);
f.eye = eye;
f.strength = 1;
f.nearReach = 320;
/** Wherever a read is asked of a depth, this is past the near maps' reach. */
const FAR_OFF = 5000;
const aim = (to: { x: number; y: number; z: number }, x: number, z: number, slope: number): void => {
  const l = Math.sqrt(x * x + z * z) * Math.sqrt(1 + slope * slope);
  to.x = x / l;
  to.z = z / l;
  to.y = (slope * Math.sqrt(x * x + z * z)) / l;
};
const ls = new LandShadow(card);
await ls.stand(land, 1, CELLS);
const read = cardRead(1, card.load);
const own = (): Any => (ls as Any).heights;
/** The land's shadow whose numbers stand in the uniforms now. */
let stands = ls;
/** How lit a place of the world is by the card's read, the eye 30 m over it. */
const litAt = (x: number, y: number, z: number, depth = FAR_OFF, r = read): number => {
  eye.x = x;
  eye.y = y + 30;
  eye.z = z;
  stands.frame(f);
  return r.at({ x: 0, y: -30, z: 0 }, y, depth);
};
{
  const w = new CardWalk(h);
  for (const deg of [1, 3, 5, 10, 30]) {
    const slope = slopeOf(deg);
    const errs: number[] = [];
    let dark = 0;
    let farOver = 0;
    const farUnder: number[] = [];
    for (let n = 0; n < 300; n++) {
      const a = rnd() * Math.PI * 2;
      const sx = Math.cos(a);
      const sz = Math.sin(a);
      // (Not the last row or column, whose middle the slow ray reads off the land beyond.)
      const i = Math.floor(rnd() * (CELLS - 1));
      const j = Math.floor(rnd() * (CELLS - 1));
      w.light(sx, sz, slope);
      const c = RULES.unpackCell(w.cell(0, i, j), h.low, h.range);
      const x = sheets.fine.x0 + (i + 0.5) * 9;
      const z = sheets.fine.z0 + (j + 0.5) * 9;
      const truth = Math.max(slowRay(h, x, z, sx, sz, slope, 0).line, h.low);
      errs.push(Math.abs(c.all - truth));
      dark = Math.max(dark, c.all - truth);
      // The far line alone: only what stands past the near blockers' reach, and never a line nothing throws. The first row past it may
      // stand a whole row on, so the ray is asked from both ends of that row.
      const from = 150;
      const row = 9 / Math.max(Math.abs(sx), Math.abs(sz));
      const past = Math.max(slowRay(h, x, z, sx, sz, slope, from).line, h.low);
      const later = Math.max(slowRay(h, x, z, sx, sz, slope, from + row).line, h.low);
      farOver = Math.max(farOver, c.far - past);
      farUnder.push(Math.min(later, c.all) - c.far);
    }
    errs.sort((a, b) => a - b);
    ok(errs[150] < 0.25 && errs[285] < 0.5 && dark < 0.1, `${deg} degrees: the height a cell is lit from, beside a slow ray a metre a step, over 300 cells and ways: ${errs[150].toFixed(2)} m out in the middle, ${errs[285].toFixed(2)} at 95 in 100, ${errs[299].toFixed(2)} at worst; never more than ${Math.max(0, dark * 100).toFixed(0)} cm toward the dark`);
    farUnder.sort((a, b) => a - b);
    ok(farOver < 0.25 && farUnder[285] < 0.5, `${deg} degrees: and the far line, which a place under the near maps is told, is the line of what stands past 150 m and no other: ${Math.max(0, farOver * 100).toFixed(0)} cm over the ray's at most, and ${Math.max(0, farUnder[285]).toFixed(2)} m under it at 95 in 100`);
  }

  // The steps a walk may take are there for a wrong number, not for a land: with twelve times as many nothing is told otherwise.
  const longer = new CardWalk(h, (t) => t.replace(/(i32 = 0; walked < )\d+/, `$1${CARD.WALK_MOST * 12}`));
  let cut = 0;
  for (let n = 0; n < 200; n++) {
    const a = rnd() * Math.PI * 2;
    const [i, j] = [Math.floor(rnd() * CELLS), Math.floor(rnd() * CELLS)];
    w.light(Math.cos(a), Math.sin(a), RULES.SLOPE_LEAST);
    longer.light(Math.cos(a), Math.sin(a), RULES.SLOPE_LEAST);
    if (w.cell(0, i, j) !== longer.cell(0, i, j)) cut++;
  }
  ok(longer.cell(0, 1, 1) >= 0 && cut === 0, 'no walk under the lowest light runs out of steps');

  // The edge on the ground: along lines run away from the light over the playable land, every place the card's read turns from shade to
  // light, and the nearest place the slow ray does. The land under it is the walk's own, so what differs is the walk and the read.
  const truly = (x: number, z: number, sx: number, sz: number, slope: number): number => keptAt(own(), x, z) - slowRay(own(), x, z, sx, sz, slope, 0.5).line;
  for (const deg of [1, 3, 5, 10, 30]) {
    const slope = slopeOf(deg);
    const gaps: number[] = [];
    const heights: number[] = [];
    for (let n = 0; n < 260 && gaps.length < 40; n++) {
      const a = rnd() * Math.PI * 2;
      const sx = Math.cos(a);
      const sz = Math.sin(a);
      aim(toLight, sx, sz, slope);
      ls.whole(f);
      const cx = (rnd() - 0.5) * 7000;
      const cz = (rnd() - 0.5) * 7000;
      const g = (s: number): number => litAt(cx - sx * s, keptAt(own(), cx - sx * s, cz - sz * s), cz - sz * s);
      let was = 1;
      for (let s = 0; s < 1200 && Math.abs(cx - sx * s) < 4400 && Math.abs(cz - sz * s) < 4400; s += 8) {
        const now = g(s);
        if (was < 0.5 && now >= 0.5) {
          let lo = s - 8;
          let hi = s;
          for (let k = 0; k < 10; k++) (g((lo + hi) / 2) < 0.5 ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2));
          const T = (d: number): number => truly(cx - sx * (lo + d), cz - sz * (lo + d), sx, sz, slope);
          heights.push(Math.abs(T(0)));
          const here = T(0) > 0;
          let gap = 200;
          for (let d = 0.5; d < 200; d += d < 20 ? 0.5 : 4) {
            if (T(d) > 0 !== here || T(-d) > 0 !== here) {
              gap = d;
              break;
            }
          }
          gaps.push(gap);
        }
        was = now;
      }
    }
    if (!gaps.length) throw new Error(`${deg} degrees: no edge found to look at`);
    gaps.sort((a, b) => a - b);
    heights.sort((a, b) => a - b);
    const q = (l: number[], p: number): string => l[Math.floor(p * (l.length - 1))].toFixed(1);
    console.log(`     ${deg} degrees: ${gaps.length} edges, metres along the ground from the slow ray's: ${q(gaps, 0.5)} in the middle, ${q(gaps, 0.9)} at 90 in 100, ${q(gaps, 1)} at worst; in height ${q(heights, 0.5)}, ${q(heights, 0.9)}, ${q(heights, 1)}`);
    ok(gaps.length >= 8 && gaps[Math.floor(gaps.length / 2)] <= 9 && heights[Math.floor(0.9 * (heights.length - 1))] < 9 * slope + 1, `${deg} degrees: a ridge's edge falls within a cell of where the slow ray puts it, and at the very place the ray is out by less than the light climbs over a cell`);
  }

  // Places the sun's whole disc is seen from, with half as much again to spare, are never told any shade; and dark ones are dark.
  for (const deg of [3, 10]) {
    const slope = slopeOf(deg);
    aim(toLight, 0.6, 0.8, slope);
    ls.whole(f);
    ls.frame(f);
    let wrongDark = 0;
    let wrongLit = 0;
    let shade = 0;
    for (let n = 0; n < 1500; n++) {
      const x = (rnd() - 0.5) * 8600;
      const z = (rnd() - 0.5) * 8600;
      const y = keptAt(own(), x, z) + (n % 3 === 0 ? 0 : rnd() * 60);
      const { line, off } = slowRay(own(), x, z, 0.6, 0.8, slope, 20);
      const soft = 9 * slope + off * RULES.SUN_WIDE * (1 + slope * slope);
      const said = litAt(x, y, z);
      if (said < 0.99 && slowClear(own(), x, y, z, 0.6, 0.8, slope, 20) > 1.5) wrongDark++;
      if (line - y > soft) {
        shade++;
        if (said > 0.01) wrongLit++;
      }
    }
    ok(wrongDark === 0 && wrongLit <= shade / 20 && shade > 15, `${deg} degrees: of 1500 places at all heights ${wrongDark} from which the slow ray sees the sun's whole disc are told any shade, and ${wrongLit} of the ${shade} it calls dark any light`);
  }

  // The other way about (`landLook`): from which height up the light is free over a place. What that says of any height is what the read
  // itself says of it, the shade close behind a ridge with it, and the ground it tells is the ground, on the playable land and beyond it.
  const look = cardLook(own(), card.load);
  const drawn = seed;
  for (const deg of [3, 10]) {
    aim(toLight, 0.6, 0.8, slopeOf(deg));
    ls.whole(f);
    ls.frame(f);
    const apart: number[] = [];
    let shade = 0;
    let ground = 0;
    for (let n = 0; n < 1500; n++) {
      const wide = n % 4 === 0 ? 30000 : 8600;
      const x = (rnd() - 0.5) * wide;
      const z = (rnd() - 0.5) * wide;
      const y = keptAt(own(), x, z) + rnd() * 120;
      const said = litAt(x, y, z, -1);
      const k = look(0, 0);
      const by = 1 - (1 - Math.min(Math.max((y - k.free) / k.soft + 0.5, 0), 1)) * k.drawn;
      apart.push(Math.abs(said - by));
      if (said < 0.5) shade++;
      if (Math.abs(x) < 4300 && Math.abs(z) < 4300) ground = Math.max(ground, Math.abs(k.ground - keptAt(own(), x, z)));
    }
    apart.sort((a, b) => a - b);
    ok(apart[1425] < 0.02 && apart.filter((v) => v > 0.5).length < 8 && shade > 15,`${deg} degrees: the height the light is free from says of 1500 places what the read says (${apart[1425].toFixed(3)} apart at 95 in 100, ${shade} of them in shade)`);
    ok(ground < 0.05, `and the ground it tells is the ground the walk crossed, within ${(ground * 100).toFixed(1)} cm`);
  }
  // (The places the checks after this one look at are the ones they looked at before it stood here.)
  seed = drawn;
}

// ---------------------------------------------------------------- 3. a tower
{
  const flat = madeLand();
  flat.fineH.fill(100);
  flat.coarseH.fill(100);
  const c2 = new LazyCard();
  const l2 = new LandShadow(c2);
  await l2.stand(flat, 1, CELLS);
  stands = l2;
  const r2 = cardRead(1, c2.load);
  const s = RULES.landSheets(flat, flat.centre, CELLS).fine;
  const stood = new LandBlockers(s);
  const one = (x: number, z: number): number[] => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 100, z, 1];
  ok(stood.add(boxOf(30, 60, 30), one(0, 0), 100) && stood.add(boxOf(30, 15, 30), one(0, 2000), 100) && stood.add(boxOf(30, 4, 30), one(0, -2000), 100) && !stood.add(boxOf(30, 60, 30), one(9000, 0), 100), 'a tower of 60 m, a house of 15 and a wall of 4 stood on flat land, and a tower off the sheet refused');
  ok(!stood.add(boxOf(300, 40, 300), one(0, 1500), 30) && stood.count === 3, 'and a thing hung in the sky, more air under it than it is deep, which as heights would be a pillar');
  // A light in the west over flat land: shade falls east.
  const slope = slopeOf(5);
  const look = (): void => {
    aim(toLight, -1, 0, slope);
    f.now += 1000;
    l2.whole(f);
    l2.frame(f);
  };
  l2.take({ parts: stood.parts(), read: 3, failed: [], bytes: 0, ms: 0 });
  look();
  const lit = (x: number, y: number, z = 0, depth = FAR_OFF): number => litAt(x, 100 + y, z, depth, r2);
  const wall = [2, 10, 20, 30, 45, 58].map((y) => lit(-15.05, y));
  ok(wall.every((v) => v === 1), `the tower's own sunlit wall is in the sun from its foot to its top (${wall.join(', ')})`);
  ok([-20, -40, -100, -400].every((x) => lit(x, 0) === 1), 'and so is the ground before it');
  ok(lit(15.05, 5) === 0 && lit(60, 0) === 0 && lit(120, 0) === 0, 'its far wall and the ground behind it are in the shade');
  ok(lit(300, 0) === 0 && lit(560, 0) === 0 && lit(760, 0) === 1 && lit(300, 0, 60) === 1, `its shade runs out as far as 60 m throw it at 5 degrees (${(60 / slope).toFixed(0)} m), and no wider than it is`);
  ok(lit(300, 80) === 1 && lit(300, 20) === 0, 'at 300 m a ship 80 m up is over the shade and one at 20 m in it');
  const close = [10, 100, 159].map((d) => lit(60, 0, 0, d));
  ok(close.every((v) => v === 1), `within the near maps' reach its shade on the ground beside it is theirs to draw (${close.join(', ')} at 10, 100 and 159 m from the eye)`);
  ok(lit(60, 0, 0, 238) === 0 && lit(60, 0, 0, 320) === 0, 'and the land has it whole before the maps begin to fade, at three quarters of their reach');
  // The far rings on this ground: the tower's far shade is as dark on them as on the near ground, and the ground just past its tip as lit,
  // from any distance and wherever the ring is drawn over or under it.
  {
    const ring = cardRead(1, c2.load, flat);
    const drawn = [0, -HORIZON_TUNE.drop, -40, 40];
    const from = [0, 1000, 5000, 12000];
    const told = (r: typeof ring, x: number, off: number, dy: number): number => {
      eye.x = x + off;
      eye.y = 400;
      eye.z = 0;
      l2.frame(f);
      return r.at({ x: -off, y: 100 + dy - 400, z: 0 }, 100 + dy, FAR_OFF);
    };
    const every = (r: typeof ring, x: number): number[] => from.flatMap((off) => drawn.map((dy) => told(r, x, off, dy)));
    ok(every(ring, 664).every((v) => v === 0) && every(ring, 740).every((v) => v === 1), `on the far rings the tower's shade ends where it ends on the near ground (dark 664 m behind it, 2 m under the light, and lit at 740), from ${from.join(', ')} m off, drawn ${HORIZON_TUNE.drop} m under their ground, 40 under it or 40 over it`);
    // What that catches: a place lifted by its distance from the eye, as little as a metre and a half a kilometre.
    const lifted = cardRead(1, c2.load, flat, (t) => t.replace(/(swgLand1At = \( )(.*)( \);)/, '$1$2 + max( abs( object.askAt.x ), abs( object.askAt.z ) ) * 0.0015$3'));
    ok(told(lifted, 664, 0, 0) === 0 && told(lifted, 664, 5000, 0) === 1, 'the check catches a place lifted by how far off it is: lit from 5 km, where from beside it it is dark');
    ok([664, 740].every((x) => told(r2, x, 0, 0) === told(r2, x, 5000, 0) && told(r2, x, 0, 0) === told(r2, x, 12000, 0)) && picturesOf(r2.text).length === 1 && picturesOf(ring.text).length === 2, 'and everything else is told of the height it has, the same from any distance, and reads no ground');
  }
  let last = 1;
  let most = 0;
  let up = 0;
  for (let d = 150; d <= 330; d += 1) {
    const v = lit(60, 0, 0, d);
    most = Math.max(most, last - v);
    up = Math.max(up, v - last);
    last = v;
  }
  ok(most < 0.05 && up === 0, `coming in over that stretch by ${(most * 100).toFixed(1)} in 100 a metre at most and never back`);
  ok(lit(300, 0, 0, 20) === 0, 'its shade 300 m off is the land\'s at any distance from the eye: the maps look 150 m toward the sun');
  ok(lit(100, 0, 2000) === 0 && lit(25, 0, -2000) === 1, 'the 15 m house throws its shade, the 4 m wall none: the least height is 5 m');
  const waited = (patch: Record<string, unknown>): void => {
    RULES.tuneLandShadow(patch);
    for (let k = 0; k < 200; k++) {
      f.now += 1000 / 60;
      l2.frame(f);
    }
  };
  waited({ least: 20 });
  ok(lit(100, 0, 2000) === 1 && lit(300, 0) === 0, 'a higher least height, and the house throws none once the dial has rested, the tower still its own');
  waited({ landmarks: false });
  ok(lit(60, 0) === 1 && lit(300, 0) === 1, 'towers switched off: the land alone, and it is flat');
  waited({ landmarks: true, least: 5 });
  ok(lit(300, 0) === 0 && lit(100, 0, 2000) === 0, 'and back');
  RULES.tuneLandShadow({ on: false });
  l2.frame(f);
  ok(RULES.LAND_U.suns[0].a.w === 0 && lit(300, 0) === 1, 'switched off, nothing is shaded from the very next frame');
  RULES.tuneLandShadow({ on: true });
  l2.frame(f);
  ok(lit(300, 0) === 0, 'and on again at once');
  // The edge's softness by the distance and the dial.
  const width = (x: number): number => {
    let a = 0;
    let b = 0;
    for (let y = 0; y < 60; y += 0.05) {
      const v = lit(x, y);
      if (v <= 0.02) a = y;
      if (v < 0.98) b = y;
    }
    return b - a;
  };
  const near = width(500);
  RULES.tuneLandShadow({ soft: 3 });
  l2.frame(f);
  const soft = width(500);
  RULES.tuneLandShadow({ soft: 1 });
  l2.frame(f);
  ok(near > 3 && near < 6 && soft > near * 2.5, `the edge half a kilometre from the tower is ${near.toFixed(1)} m high (the sun's own width there is ${(500 * RULES.SUN_WIDE).toFixed(1)}), and three times that with the dial at 3 (${soft.toFixed(1)})`);
  f.strength = 0.4;
  l2.frame(f);
  ok(Math.abs(lit(300, 0) - 0.6) < 1e-6, 'shadows drawn at four parts in ten of their darkness (`setShadowLook`) take the land\'s with them');
  f.strength = 1;
}
{
  // Things on flat land under two suns: the first straight overhead, the second in the west at 5 degrees, which no near map is drawn from.
  const flat = madeLand();
  flat.fineH.fill(100);
  flat.coarseH.fill(100);
  const slope = slopeOf(5);
  const sheet = RULES.landSheets(flat, flat.centre, CELLS).fine;
  const piece = (wide: number, high: number, deep: number, x: number, y: number, z: number): Float32Array => {
    const g = boxOf(wide, high, deep);
    for (let i = 0; i < g.length; i += 3) {
      g[i] += x;
      g[i + 1] += y;
      g[i + 2] += z;
    }
    return g;
  };
  const oneOf = (...parts: Float32Array[]): Float32Array => {
    const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  };
  /** A thing stood on the land: how lit a place `y` over the ground is and, by `ring`, the ground there as the far rings are told of it. */
  const stood = async (shape: Float32Array): Promise<{ (x: number, y: number, z: number, depth: number): number; ring(x: number, z: number): number; cell(x: number, z: number): number }> => {
    const card = new LazyCard();
    const l = new LandShadow(card);
    await l.stand(flat, 2, CELLS);
    const b = new LandBlockers(sheet);
    b.add(shape, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 100, 0, 1], 100);
    l.take({ parts: b.parts(), read: 1, failed: [], bytes: 0, ms: 0 });
    aim(toLight, 0.001, 0, 100);
    aim(toSecond, -1, 0, slope);
    f.secondUp = true;
    l.whole(f);
    const r = cardRead(2, card.load);
    const rings = cardRead(2, card.load, flat);
    const told = (x: number, y: number, z: number, depth: number, by = r): number => {
      stands = l;
      return litAt(x, 100 + y, z, depth, by);
    };
    // (Drawn 3 m under the ground, as a coarse triangle may be; `cell` is what the shadow's own list of heights holds there.)
    return Object.assign(told, { ring: (x: number, z: number) => told(x, -3, z, -1, rings), cell: (x: number, z: number) => keptAt((l as Any).heights, x, z) - 100 });
  };
  // Nobody hands in a near map for the second sun, nor for a thing that takes no shade: they are asked with the depth under nought.
  const tower = await stood(boxOf(30, 60, 30));
  const untold = [60, 120].flatMap((x) => [10, 100, 159].map((d) => [tower(x, 0, 0, -1), tower(x, 0, 0, d)]));
  ok(untold.every(([alone]) => alone === 0) && untold.every(([, mapped]) => mapped === 1), 'a sun no near map is drawn from has its tower\'s whole shade from the land, 60 and 120 m behind it, however near the eye; told of the maps\' reach the same places are left to them');
  // A column of 60 m under a plate that stands out 30 m all round.
  const rimmed = await stood(oneOf(piece(20, 62, 20, 0, 0, 0), piece(80, 10, 80, 0, 60, 0)));
  const wall = [2, 10, 20, 30, 45, 54].map((y) => rimmed(-10.05, y, 0, FAR_OFF));
  ok(wall.every((v) => v === 1) && [-14, -25, -36].every((x) => rimmed(x, 0, 0, FAR_OFF) === 1), `a tower with a wide roof: its sunlit wall under the roof's rim is in the sun (${wall.join(', ')}), and so is the ground there`);
  ok(rimmed(300, 0, 0, FAR_OFF) === 0 && rimmed(745, 0, 0, FAR_OFF) === 0 && rimmed(745, 0, 30, FAR_OFF) === 0 && rimmed(300, 0, 30, FAR_OFF) === 1, 'its shade is still thrown, the column\'s all the way and the roof\'s where the light has come down through it (700 m off), with sun under the rim between');
  // An arch across the light: two feet and a beam 50 m up.
  const arch = await stood(oneOf(piece(20, 60, 20, 0, 0, -50), piece(20, 60, 20, 0, 0, 50), piece(20, 10, 100, 0, 50, 0)));
  ok([-1, 50, 159, FAR_OFF].every((d) => arch(0, 0, 0, d) === 1 && arch(-6, 0, 10, d) === 1), 'the ground under an arch is in the sun that shines beneath it, asked from 50 m or from afar');
  ok(arch(200, 0, 50, FAR_OFF) === 0 && arch(640, 0, 0, FAR_OFF) === 0, 'and its feet and its beam throw their shade');

  // The far rings right beside what stands: they are told of the ground, though the shadow's own cell there is as high as the thing in it.
  const house = await stood(boxOf(30, 12, 30));
  const beside = [16, 18, 24, 60, 110].map((x) => house.ring(x, 0));
  const before = [-16, -18, -24, -60].map((x) => house.ring(x, 0));
  const roof = [16, 18].map((x) => house.cell(x, 0));
  ok(roof.every((y) => y > 5) && beside.every((v) => v === 0) && before.every((v) => v === 1), `the far rings' ground right behind a 12 m house is in its shade (${beside.join(', ')} at 1, 3, 9, 45 and 95 m), though the cell there stands ${roof.map((y) => y.toFixed(0)).join(' and ')} m high with the house in it, and right before it in the sun (${before.join(', ')})`);
  ok([0, -6, 6].every((x) => arch.ring(x, 0) === 1) && arch.ring(60, 50) === 0 && arch.cell(0, 0) > 50, `the ground under an arch is told of the sun that shines beneath it, not of the beam's top, ${arch.cell(0, 0).toFixed(0)} m up`);
  ok([-14, -25, -36].every((x) => rimmed.ring(x, 0) === 1) && [14, 25, 36].every((x) => rimmed.ring(x, 0) === 0) && rimmed.cell(-25, 0) > 50, `and under a roof's rim: lit on the sun's side of the column, dark behind it, though the cells there stand ${rimmed.cell(-25, 0).toFixed(0)} m high`);
  f.secondUp = false;
}
{
  // The far rings over hills, on the playable land, over its edge and on the land beyond: what they are told is what a place on the bare
  // ground is told, to the last bits, at any height they are drawn at. The bare ground is worked here from the land's own samples.
  const ringCard = new LazyCard();
  const l = new LandShadow(ringCard);
  await l.stand(land, 1, CELLS);
  aim(toLight, 0.6, 0.8, slopeOf(3));
  l.whole(f);
  const plain = cardRead(1, ringCard.load);
  const ring = cardRead(1, ringCard.load, land);
  // The same with each height read one sample along: 8 m on the playable land, 64 beyond.
  const along = cardRead(1, ringCard.load, land, (t) => t.replaceAll(/textureLoad\( (\w+), vec2<i32>\( (.+?), (.+?) \), u32\( 0u \) \)/g, 'textureLoad( $1, vec2<i32>( ( $2 + 1 ), $3 ), u32( 0u ) )'));
  const edge = Math.abs(sheets.fine.x0) + 0.001;
  const bare = (x: number, z: number, onFar: boolean): number => {
    const L = onFar ? land.coarse : land.fine;
    const H = onFar ? land.coarseH : land.fineH;
    const u = (land.centre.x - x - L.x0) / L.step;
    const v = (z + land.centre.z - L.z0) / L.step;
    const i = Math.min(L.nx - 2, Math.floor(u));
    const j = Math.min(L.nz - 2, Math.floor(v));
    const y = (a: number, b: number): number => H[(j + b) * L.nx + i + a];
    return (y(0, 0) * (1 - u + i) + y(1, 0) * (u - i)) * (1 - v + j) + (y(0, 1) * (1 - u + i) + y(1, 1) * (u - i)) * (v - j);
  };
  for (const [what, reach, least] of [['the playable land', 4500, 0], ['its edge', edge + 60, edge - 60], ['the land beyond', 20000, edge + 40]] as const) {
    let apart = 0;
    let off = 0;
    let dark = 0;
    let lift = 0;
    for (let n = 0; n < 900; n++) {
      const x = (rnd() < 0.5 ? -1 : 1) * (least + rnd() * (reach - least));
      const z = (rnd() - 0.5) * 2 * Math.min(reach, 4400);
      const c = sheets.fine;
      const u = (x - c.x0) / c.cell - 0.5;
      const v = (z - c.z0) / c.cell - 0.5;
      const y = bare(x, z, Math.min(u, v, c.n - u, c.n - v) <= 4);
      eye.x = x + 3000;
      eye.y = 900;
      eye.z = z - 1000;
      l.frame(f);
      const p = { x: -3000, y: y - 900, z: 1000 };
      const right = plain.at(p, y, -1);
      if (Math.abs(ring.at(p, y - 25, -1) - right) > 2e-3) apart++;
      if (Math.abs(along.at(p, y, -1) - right) > 2e-3) off++;
      if (plain.at(p, y + 4.5, -1) - right > 0.02) lift++;
      if (right < 0.5) dark++;
    }
    ok(apart === 0 && dark > 50 && off > 150 && lift > 10, `${what}: at 900 places (${dark} in the shade) the rings are told what the bare ground there is told, ${apart} apart, where a height read one sample along tells ${off} of them otherwise and one 4.5 m too high ${lift}`);
  }
}

// ---------------------------------------------------------------- 4. past the map, and with nothing standing
{
  stands = ls;
  aim(toLight, 0.6, 0.8, slopeOf(3));
  ls.whole(f);
  ls.frame(f);
  const y = -500;
  const line = [20000, 24400, 24560, 24700, 40000].map((x) => litAt(x, y, 0));
  ok(litAt(1000, y, 0) === 0 && line[0] === 0 && line[4] === 1 && line[3] === 1, `a place under everything is dark over the whole land and lit past its edge (${line.map((v) => v.toFixed(2)).join(', ')} at 20, 24.4, 24.56, 24.7 and 40 km)`);
  let most = 0;
  let last = litAt(24000, y, 0);
  for (let x = 24000; x < 24700; x += 4) {
    const v = litAt(x, y, 0);
    most = Math.max(most, Math.abs(v - last));
    last = v;
  }
  ok(most < 0.05, `and the edge is no line: at most ${(most * 100).toFixed(1)} in 100 over four metres`);
  const text = read.text;
  const pictures = picturesOf(text);
  ok(pictures.length === 1 && pictures[0].type === 'texture_2d_array<u32>' && !pictures[0].sampler, 'the read binds one picture of whole numbers and no sampler');
  const loads = roadsOf(text, /textureLoad\(/);
  ok(loads.all === 8 && loads.most === 8 && loads.under.every((u) => /\.w > 0\.0/.test(u[0])), `eight cells at most, four while no answer is being eased in, and every one behind the branch on the light's own share`);
  ls.drop();
  ls.frame(f);
  ok(RULES.LAND_U.suns.every((s) => s.a.w === 0) && litAt(1000, y, 0) === 1, 'with nothing standing both lights\' shares are nought: all lit, and no cell read');
  await ls.stand(land, 1, CELLS);
}

// ---------------------------------------------------------------- two suns
{
  const c3 = new LazyCard();
  const l3 = new LandShadow(c3);
  await l3.stand(land, 2, CELLS);
  stands = l3;
  const first = cardRead(1, c3.load);
  const second = cardRead(2, c3.load);
  aim(toLight, 1, 0, slopeOf(20));
  aim(toSecond, 0, 1, slopeOf(4));
  f.secondUp = true;
  l3.whole(f);
  l3.frame(f);
  let apart = 0;
  let wrong = 0;
  for (let n = 0; n < 300; n++) {
    const x = (rnd() - 0.5) * 8000;
    const z = (rnd() - 0.5) * 8000;
    const y = keptAt(h, x, z);
    const a = litAt(x, y, z, FAR_OFF, first);
    const b = litAt(x, y, z, FAR_OFF, second);
    if (a !== b) apart++;
    const { line, off } = slowRay(h, x, z, 0, 1, slopeOf(4), 20);
    if (line - y > 9 * slopeOf(4) + off * RULES.SUN_WIDE * 1.1 && b > 0.02) wrong++;
    if (b < 0.98 && slowClear(h, x, y, z, 0, 1, slopeOf(4), 20) > 1.5) wrong++;
  }
  ok(apart > 40 && wrong <= 3, `a second sun has a shade of its own (${apart} of 300 places differ from the first's), told by its own way across the land (${wrong} out beside the slow ray)`);
  f.secondUp = false;
  l3.frame(f);
  ok(RULES.LAND_U.suns[0].a.w === 1 && RULES.LAND_U.suns[1].a.w === 0, 'under the horizon the second sun\'s share is nought: that light is the world\'s plain fill again');
}
{
  // The picture of the answers is made again at a world's own size: whatever was recorded over the one before is told, once, and no
  // more while the size holds.
  let told = 0;
  const versions: number[] = [];
  let pic: Any = null;
  const textures = { has: (t: Any) => versions.push((pic = t).version) < 0, get: () => ({}), updateTexture: () => 0, updateSampler: () => '' };
  const card = new CARD.LandShadowCard({ _textures: textures, backend: { updateBindings() {} }, compute() {}, compileComputeAsync: () => Promise.resolve() } as Any, () => told++);
  await card.stand(h, 2);
  const first = told;
  await card.stand(h, 2);
  const second = told;
  await card.stand(h, 1);
  ok(first === 1 && second === 1 && told === 2 && card.ready, 'made again at another size, and only then, the picture\'s holders are told');
  // The heights are told to whoever else asks the land (the long rays) as long as a land stands, by one record while their list is the same.
  const words = card.words;
  card.leave();
  const left = card.words;
  await card.stand(h, 1);
  const again = card.words;
  ok(versions.length === 2 && versions[1] > versions[0], 'and its version moves with it: three hands back a group it made before by a picture\'s number and version');
  ok(getFormat(pic, null) === 'r32uint' && (pic.internalFormat ?? 'r32uint') === 'r32uint' && pic.isStorageTexture === true, 'the picture is one the card can make: whole numbers of 32 bits, under no other name for them');
  const start = readFileSync(join(ROOT, 'src/core/gpu/start.ts'), 'utf8');
  ok(/new LandShadowCard\(renderer, \(\) => bundles\.relight\(\)\)/.test(start), 'and the game tells the recorded bundles, which would draw on with the old one');
  await card.stand(new LandHeights(RULES.landSheets(land, land.centre, 512)), 1);
  ok(words !== null && words.count === h.words.length && left === null && again === words && card.words !== null && card.words !== words, 'the heights are told by one record while the list is the same, by none when the world is left, and by another for another size of land');

  // The walk's program: one a layout of the list. A land that stands while it is being built waits for it, another size lets the old list
  // and walk go off the card, and a build that failed is made again by the next land.
  const builds: { walk: Any; landed: () => void; failed: (e: Error) => void }[] = [];
  const gone: Any[] = [];
  const slow = new CARD.LandShadowCard({ _textures: textures, backend: { updateBindings() {} }, compute() {}, compileComputeAsync: (walk: Any) => new Promise<void>((landed, failed) => builds.push({ walk, landed, failed })) } as Any, () => {});
  const wait = async (p: Promise<void>): Promise<string> => Promise.race([p.then(() => 'landed', () => 'failed'), new Promise<string>((r) => setTimeout(() => r('waits'), 5))]);
  const one = slow.stand(h, 1);
  const two = slow.stand(h, 1);
  const waited = [await wait(one), await wait(two), slow.ready];
  builds[0].landed();
  ok(waited.join() === 'waits,waits,false' && (await wait(one)) === 'landed' && (await wait(two)) === 'landed' && slow.ready && builds.length === 1, "a land that stands while the walk's program is being built waits for that very program");
  const list = (slow as Any).list;
  for (const [name, x] of [['walk', builds[0].walk], ['list', list]] as const) x.addEventListener('dispose', () => gone.push(name));
  const small = new LandHeights(RULES.landSheets(land, land.centre, 512));
  const third = slow.stand(small, 1);
  ok(gone.sort().join() === 'list,walk' && !slow.ready && builds.length === 2, 'another size of land lets the old list and walk go, and is not walked till its own is built');
  builds[1].failed(new Error('made to fail'));
  const fourth = (await wait(third)) === 'failed' ? slow.stand(small, 1) : null;
  builds[2]?.landed();
  ok(fourth !== null && (await wait(fourth)) === 'landed' && slow.ready && builds.length === 3, 'a program that could not be built is tried again by the next land that stands');
}
{
  // The rows as the card is asked for them, by the real sender: in every round each light's rows of both sheets are walked once, onto the
  // page of that light and answer, by that light's own way.
  for (const suns of [1, 2]) {
    const asked: { page: number; from: number; rows: number; x: number; slope: number }[] = [];
    let real: Any = null;
    const seen: string[] = [];
    const renderer = {
      _textures: { has: () => false, get: () => ({}), updateTexture: () => 0, updateSampler: () => '' },
      backend: { updateBindings() {} },
      compileComputeAsync: () => Promise.resolve(),
      compute(_walk: Any, groups: number[]) {
        const a = real.ask;
        const beyond = a.rows.y === 1;
        if (groups[0] * 8 !== (beyond ? 768 : CELLS) || a.rows.w !== (beyond ? CELLS : 0) || groups[1] % 1 !== 0) seen.push(`${groups.join()} on sheet ${a.rows.y}`);
        asked.push({ page: a.rows.z, from: a.rows.w + a.rows.x, rows: groups[1] * 8, x: a.light.x, slope: a.light.z });
      },
    };
    real = new CARD.LandShadowCard(renderer as Any, () => {});
    const l = new LandShadow(real);
    await l.stand(land, suns, CELLS);
    aim(toLight, 1, 0, slopeOf(20));
    aim(toSecond, 0, 1, slopeOf(8));
    f.secondUp = true;
    l.whole(f);
    let bad = 0;
    let rounds = 0;
    const check = (into: number): void => {
      rounds++;
      for (let light = 0; light < suns; light++) {
        const page = into * suns + light;
        const mine = asked.filter((q) => q.page === page).sort((a, b) => a.from - b.from);
        let next = 0;
        for (const q of mine) {
          if (q.from !== next || Math.abs(q.x - l.rounds.ax[into * 2 + light]) > 0 || q.slope !== l.rounds.slope[into * 2 + light]) bad++;
          next = q.from + q.rows;
        }
        if (next !== CELLS + 768) bad++;
      }
      if (asked.some((q) => Math.floor(q.page / suns) !== into)) bad++;
      asked.length = 0;
    };
    check(l.rounds.shown);
    let finished = l.rounds.finished;
    for (let k = 0; k < 400; k++) {
      f.now += 1000 / 60;
      aim(toLight, 1, 0, slopeOf(20 - k * 0.02));
      l.frame(f);
      if (l.rounds.finished !== finished) {
        finished = l.rounds.finished;
        check(l.rounds.shown);
      }
    }
    f.secondUp = false;
    ok(bad === 0 && rounds >= 4 && seen.length === 0, `${suns === 1 ? 'one sun' : 'two suns'}: over ${rounds} rounds every row of both sheets is walked once a light, onto that light's page of the answer being worked (${bad} out${seen.length ? `; ${seen[0]}` : ''})`);
  }
}

// ---------------------------------------------------------------- 5. the rounds
{
  const { LandRounds, LandLights } = RULES;
  const CELL = 9;
  const ROWS = 2048 + 768;
  /** A light going up and over: `turn` degrees a second about an axis across the land, from `from` degrees up. */
  const run = (fps: number, seconds: number, degreesAt: (t: number) => number, watch?: (r: InstanceType<typeof LandRounds>, t: number) => void): { r: InstanceType<typeof LandRounds>; rows: number; walks: number[]; most: number; broken: number } => {
    const r = new LandRounds();
    r.reset(ROWS, CELL);
    const l = new LandLights();
    l.count = 1;
    const set = (t: number): void => {
      const a = (degreesAt(t) * Math.PI) / 180;
      l.x[0] = Math.cos(a);
      l.y[0] = Math.sin(a);
      l.z[0] = 0;
    };
    set(0);
    r.whole(l);
    let rows = 0;
    let most = 0;
    let broken = 0;
    const walks: number[] = [];
    let began = -1;
    let begun = r.begun;
    let taken = 1;
    let shown = r.shown;
    for (let n = 1; n <= seconds * fps; n++) {
      const t = n / fps;
      set(t);
      r.dt = 1 / fps;
      const finished = r.finished;
      r.step(l, true);
      if (r.begun !== begun) {
        begun = r.begun;
        began = t;
      }
      if (r.finished !== finished) walks.push(t - began + 1 / fps);
      rows += r.todo;
      most = Math.max(most, r.todo);
      // Rows are worked into the answer that does not show, but for the frame that ends them, which begins to show it at nought.
      if (r.todo > 0 && r.into === r.shown && !(r.finished !== finished && r.taken === 0)) broken++;
      // Neither the answer nor how far it has taken over may step: the newer begins at nought, and rises by the ease's own share a frame.
      if (r.shown !== shown && (taken < 1 || r.taken !== 0)) broken++;
      if (r.shown === shown && r.taken < taken) broken++;
      taken = r.taken;
      shown = r.shown;
      watch?.(r, t);
    }
    return { r, rows, walks, most, broken };
  };
  // The game's own day (2 h 8 min 36 s) with the light at 20 degrees: 0.0467 degrees a second.
  const PACE = 360 / 7716;
  const by: Record<number, { n: number; walk: number }> = {};
  for (const fps of [30, 60, 144]) {
    const a = run(fps, 120, (t) => 20 - PACE * t);
    const walk = a.walks.reduce((x, y) => x + y, 0) / a.walks.length;
    by[fps] = { n: a.walks.length, walk };
    ok(a.broken === 0 && a.walks.every((w) => Math.abs(w - 0.5) <= 1.01 / fps) && a.most <= ROWS / 8, `${fps} frames a second: ${a.walks.length} rounds in two minutes of the game's own day, each worked in ${walk.toFixed(3)} s (${Math.round(walk * fps)} frames, at most ${a.most} rows of ${ROWS} a frame), eased in over half a second more, no half-made round ever shown`);
  }
  ok(Math.abs(by[30].n - by[144].n) <= 1 && Math.abs(by[60].n - by[144].n) <= 1, `the same rounds at every rate (${by[30].n}, ${by[60].n}, ${by[144].n})`);
  const still = run(60, 30, () => 20);
  ok(still.rows === 0 && still.r.doing === 'nothing', 'with the clock standing not a row is worked');
  // A round is due when a hundred-metre hill's tip has moved a cell: at 20 degrees that is over a kilometre a radian, near noon hardly at all.
  const noon = run(60, 120, (t) => 88 - PACE * t);
  ok(noon.walks.length >= 1 && noon.walks.length < by[60].n / 3, `near noon the same two minutes are worth ${noon.walks.length} rounds, for a tip hardly moves`);

  // The clock at its fastest, a day in eight seconds: 45 degrees a second.
  for (const fps of [30, 60, 144]) {
    let late = 0;
    const a = run(fps, 3, (t) => 5 + 45 * t, (r, t) => {
      const shown = (Math.atan(r.slope[r.shown * 2]) * 180) / Math.PI;
      const old = (Math.atan(r.slope[(1 - r.shown) * 2]) * 180) / Math.PI;
      const mean = old + (shown - old) * r.taken;
      if (t > 1 && t < 2) late = Math.max(late, 5 + 45 * t - mean);
    });
    ok(a.broken === 0 && a.walks.every((w) => w <= 11.01 / fps) && a.most <= ROWS / 8 && late / 45 < 0.7, `the day run through in eight seconds at ${fps} a second: each round in ${Math.round(Math.max(...a.walks) * fps)} frames at most, eased in over 0.12 s, never shown half made; the shade trails the sun by ${(late / 45).toFixed(2)} s at most`);
  }
  // The time dragged by hand: still, then the hand jumps ten degrees and holds.
  for (const fps of [30, 60, 144]) {
    let there = -1;
    const a = run(fps, 3, (t) => (t < 1 ? 20 : 30), (r, t) => {
      if (there < 0 && t >= 1 && r.taken === 1 && Math.abs(Math.atan(r.slope[r.shown * 2]) - Math.PI / 6) < 1e-6) there = t - 1;
    });
    ok(a.broken === 0 && there > 0 && there < 0.5, `the time dragged ten degrees at ${fps} a second: the whole new shade stands ${there.toFixed(2)} s after`);
  }
  stands = ls;
  // Through the world's own frame and the card's read: the day at its fastest over real ground, and how much a place's light moves a frame.
  let step = 0;
  let mean = 0;
  let n = 0;
  const places = Array.from({ length: 40 }, () => [(rnd() - 0.5) * 7000, (rnd() - 0.5) * 7000]);
  let was: number[] | null = null;
  aim(toLight, 1, 0, slopeOf(6));
  ls.whole(f);
  for (let k = 0; k < 72; k++) {
    f.now += 1000 / 144;
    const a = ((6 + (45 * k) / 144) * Math.PI) / 180;
    toLight.x = Math.cos(a);
    toLight.y = Math.sin(a);
    toLight.z = 0;
    ls.frame(f);
    const now = places.map(([x, z]) => litAt(x, keptAt(h, x, z), z));
    if (was) {
      for (let i = 0; i < now.length; i++) {
        const d = Math.abs(now[i] - was[i]);
        step = Math.max(step, d);
        if (d > 0) {
          mean += d;
          n++;
        }
      }
    }
    was = now;
  }
  console.log(`     the day at its fastest over real ground, 144 a second, half a second, 40 places: the most any place's light moved in one frame is ${step.toFixed(2)}, ${(mean / Math.max(1, n)).toFixed(3)} on the mean`);
  ok(step < 0.75, `no place goes from full light to full shade in a single frame, nor three parts of the way (${step.toFixed(2)})`);
  toLight.z = 0;
}

// ---------------------------------------------------------------- 6. an edit
{
  const l = madeLand();
  const c4 = new LazyCard();
  const l4 = new LandShadow(c4);
  await l4.stand(l, 1, CELLS);
  stands = l4;
  aim(toLight, -1, 0, slopeOf(5));
  l4.whole(f);
  l4.frame(f);
  const r4 = cardRead(1, c4.load);
  const heights = (l4 as Any).heights as InstanceType<typeof LandHeights>;
  // A hill of 150 m raised at (900, -700) in the game, so at -900 from the middle in the data: 200 m across.
  const hill = (x: number, z: number): number => 150 * Math.max(0, 1 - Math.hypot(x + 900, z + 700) / 200);
  for (let j = 0; j < l.fine.nz; j++) for (let i = 0; i < l.fine.nx; i++) l.fineH[j * l.fine.nx + i] += hill(l.fine.x0 + i * 8 - l.centre.x, l.fine.z0 + j * 8 - l.centre.z);
  const place = { x: 900 + 700, z: -700 };
  const before = litAt(place.x, keptAt(heights, place.x, place.z), place.z, FAR_OFF, r4);
  l4.landMoved(l.centre.x - 1100, l.centre.z - 900, l.centre.x - 700, l.centre.z - 500);
  f.now += 16;
  l4.frame(f);
  const whole = new LandHeights(heights.sheets);
  whole.lay(l, null, 20);
  let apart = 0;
  for (let i = 0; i < whole.codes.length; i++) if (whole.codes[i] !== heights.codes[i]) apart++;
  ok(whole.low === heights.low && whole.range === heights.range && apart === 0, 'a hill raised in the editor: the cells under it and the blocks over them are laid again to the very number a whole lay gives');
  for (let k = 0; k < 90; k++) {
    f.now += 1000 / 60;
    l4.frame(f);
  }
  const after = litAt(place.x, keptAt(heights, place.x, place.z), place.z, FAR_OFF, r4);
  ok(before === 1 && after === 0, `and its shade stands 700 m behind it a second and a half later (${before} before, ${after} after)`);
  // Raised over everything: the range kept holds it by its room, or all is laid again; either way its tip is walked to.
  const top = heights.top;
  for (let j = 0; j < l.fine.nz; j++) for (let i = 0; i < l.fine.nx; i++) l.fineH[j * l.fine.nx + i] += 9 * hill(l.fine.x0 + i * 8 - l.centre.x, l.fine.z0 + j * 8 - l.centre.z);
  l4.landMoved(l.centre.x - 1100, l.centre.z - 900, l.centre.x - 700, l.centre.z - 500);
  for (let k = 0; k < 90; k++) {
    f.now += 1000 / 60;
    l4.frame(f);
  }
  ok(heights.top > top && litAt(-900, 350, -700, FAR_OFF, r4) === 1 && litAt(3000, 250, -700, FAR_OFF, r4) === 0, `raised over the highest thing in the world (${top.toFixed(0)} m, now ${heights.top.toFixed(0)}), its whole height throws`);
  const room = new LandHeights(heights.sheets);
  room.lay(l, null, 20);
  const was = room.top;
  for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) l.fineH[(500 + j) * l.fine.nx + 500 + i] = was + 20;
  const cell = (x: number): number => Math.floor(x);
  const i1 = cell((l.centre.x - (l.fine.x0 + 500 * 8) - room.sheets.fine.x0) / 9);
  const j0 = cell((l.fine.z0 + 500 * 8 - l.centre.z - room.sheets.fine.z0) / 9);
  room.written.length = 0;
  const held = room.words.slice();
  ok(room.layRect(l, null, 20, { i0: i1 - 38, j0, i1: i1 + 1, j1: j0 + 38 }) && room.top >= was + 19.9 && room.top < was + 20.1, 'a hill raised a little over the highest is the highest from then on');
  const told = new Uint8Array(held.length);
  for (let k = 0; k < room.written.length; k += 2) told.fill(1, room.written[k], room.written[k] + room.written[k + 1]);
  let moved = 0;
  let untold = 0;
  for (let k = 0; k < held.length; k++) {
    if (held[k] === room.words[k]) continue;
    moved++;
    if (!told[k]) untold++;
  }
  ok(moved > 600 && untold === 0 && told.reduce((a, b) => a + b, 0) < held.length / 20, `and every word of the list that changed (${moved}) lies in a stretch the card is told to take`);
}
{
  // Landmarks that come and go in play: only the squares under those that did are laid again, to the very numbers a whole lay gives.
  const spot = (x: number, z: number): number[] => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, land.centre.x ? 60 : 0, z, 1];
  const towers = [[0, 0], [1200, 300], [1210, 330], [-2000, 1500], [-900, -2600]] as const;
  const answerOf = (which: readonly number[]): Any => {
    const b = new LandBlockers(sheets.fine);
    for (const k of which) b.add(boxOf(40 + k * 5, 90, 40), spot(towers[k][0], towers[k][1]), 60);
    return { parts: b.parts(), read: 1, failed: [], bytes: 0, ms: 0 };
  };
  const card = new LazyCard();
  const l = new LandShadow(card);
  await l.stand(land, 1, CELLS);
  const heights = (l as Any).heights as InstanceType<typeof LandHeights>;
  const blank = heights.codes.every((c) => c === 0);
  f.behindScreen = true;
  l.frame(f);
  const early = l.stats.relaid + l.rounds.begun;
  f.behindScreen = false;
  l.take(answerOf([0, 1, 2, 3]));
  ok(blank && early === 0 && l.stats.relaid === 1, 'an arrival lays its land once, when its landmarks have been read, and no frame behind the screen lays it before');
  l.whole(f);
  heights.written.length = 0;
  l.take(answerOf([3, 1, 0, 2]));
  ok(heights.written.length === 0 && l.stats.relaid === 1 && !(l.rounds as Any).stale, 'the same landmarks read again in another order lay nothing');
  l.take(answerOf([4, 2, 0, 3]));
  const whole = new LandHeights(sheets);
  whole.lay(land, LandBlockers.of(answerOf([0, 2, 3, 4]).parts), 20);
  let apart = 0;
  for (let i = 0; i < whole.codes.length; i++) if (whole.codes[i] !== heights.codes[i]) apart++;
  ok(whole.low === heights.low && whole.range === heights.range && apart === 0 && l.stats.relaid === 1 && (l.rounds as Any).stale, 'one taken up beside another and one put down: the squares under the two are laid again to the very number a whole lay gives, and a round is due');
  // Asked again while the first reading runs: the first is answered at once and the last alone is taken.
  const g = globalThis as Any;
  const kept = g.Worker;
  const workers: Any[] = [];
  g.Worker = class {
    onmessage: Any = null;
    ended = false;
    constructor() {
      workers.push(this);
    }
    postMessage(): void {}
    terminate(): void {
      this.ended = true;
    }
  };
  try {
    const model = { file: 'x', mats: new Float32Array(16), feet: new Float32Array(2) } as Any;
    const first = l.landmarks([model]);
    const second = l.landmarks([model]);
    const said = await Promise.race([first.then(() => 'answered'), new Promise<string>((r) => setTimeout(() => r('left waiting'), 20))]);
    const between = l.stats.landmarks;
    workers[1].onmessage({ data: answerOf([0]) });
    await second;
    ok(workers.length === 2 && workers[0].ended && said === 'answered' && between === 4 && l.stats.landmarks === 1 && l.stats.relaid === 1, 'asked again while the landmarks are being read, whoever waits for the first reading is answered, and the last is the one that is taken');
    const third = l.landmarks([model]);
    l.drop();
    ok((await Promise.race([third.then(() => 'answered'), new Promise<string>((r) => setTimeout(() => r('left waiting'), 20))])) === 'answered' && workers[2].ended && l.stats.landmarks === 0 && l.stats.landmarkMs === 0, 'and so is whoever waits when the world is left, and the console no longer tells of its landmarks');
  } finally {
    g.Worker = kept;
  }
}

// ---------------------------------------------------------------- 7. a tower is never ground
{
  const files = (readdirSync(join(ROOT, 'src'), { recursive: true }) as string[]).filter((x) => x.endsWith('.ts')).map((x) => x.replace(/\\/g, '/'));
  const importers = (name: string): string[] => files.filter((x) => new RegExp(`from '[^']*/${name}\\.ts'`).test(readFileSync(join(ROOT, 'src', x), 'utf8'))).sort();
  const lists = importers('landBlockers');
  ok(lists.every((x) => x.startsWith('world/landShadow/')) && lists.length === 4, `the towers' list is known in the land's shadow's own folder and nowhere else (${lists.join(', ')})`);
  const laid = importers('landHeights');
  ok(laid.join() === ['core/gpu/landShadowGpu.ts', 'world/horizon/horizonField.ts', 'world/landShadow/landShadow.ts'].join(), `the heights with towers on them by the card's walk (${laid.join(', ')})`);
  ok(/import type \{ LandSource \} from '\.\.\/landShadow\/landHeights\.ts'/.test(readFileSync(join(ROOT, 'src/world/horizon/horizonField.ts'), 'utf8')), 'the far ground by the name of its shape alone, to hand its own heights over');
  const askers = importers('landShadow');
  ok(askers.join() === 'core/gpuSwitch.ts,world/world.ts' && /import type \{ LandCard \} from '[^']*landShadow\.ts'/.test(readFileSync(join(ROOT, 'src/core/gpuSwitch.ts'), 'utf8')), 'and all of it is stood by the world alone (the switch to WebGPU knows the name of its shape)');
  const world = readFileSync(join(ROOT, 'src/world/world.ts'), 'utf8');
  const own = world.slice(world.indexOf('  landShadow: LandShadow | null = null;'), world.indexOf('  updateShadows(now: number): void {'));
  const uses = [...world.matchAll(/this\.landShadow\??\.(\w+)/g), ...own.matchAll(/\bls\??\.(\w+)/g)].map((m) => m[1]);
  ok(uses.length > 5 && uses.every((u) => ['stand', 'drop', 'landMoved', 'landmarks', 'whole', 'frame', 'standing'].includes(u)), `which asks it for nothing it could stand anyone on (${[...new Set(uses)].join(', ')})`);
  // And the land it was laid over is the land it was: laying towers writes nothing back.
  const kept = land.fineH.slice();
  const b = new LandBlockers(sheets.fine);
  b.add(boxOf(200, 300, 200), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 0);
  const t = new LandHeights(sheets);
  t.lay(land, b, 20);
  ok(kept.every((y, i) => y === land.fineH[i]) && t.at(0, 512, 512) > 299, 'laying a tower writes nothing on the land\'s own heights');
}

// ---------------------------------------------------------------- 8. the dials
{
  const T = RULES.LAND_SHADOW_TUNE;
  ok(T.on === true && T.landmarks === true && T.soft === 1 && T.least === 5, 'they start on, as soft as the real sun, with everything of 5 m and more throwing');
  const words = RULES.tuneLandShadow({ soft: 9, least: 'tall', on: 'maybe', landmarks: 'off', shine: 3 });
  ok(T.soft === 3 && T.least === 5 && T.on === true && T.landmarks === false && words.length === 4, `a number past its range is held at it, and what is not one refused, in words (${words.join('; ')})`);
  RULES.tuneLandShadow({ soft: 1, landmarks: 'on' });
  const v = RULES.landShadowVersion();
  RULES.tuneLandShadow({ soft: 1.5 });
  RULES.tuneLandShadow({ on: false });
  RULES.tuneLandShadow({ on: true, soft: 1 });
  ok(RULES.landShadowVersion() === v, 'the softness and the switch are read each frame and lay no heights again');
  RULES.tuneLandShadow({ least: 50 });
  RULES.tuneLandShadow({ least: 5 });
  ok(RULES.landShadowVersion() === v + 2, 'the least height does');
}

// ---------------------------------------------------------------- 9. a shape out of a file
{
  /** A converted file by hand: two levels in the `lods` scene and the model itself, each a box of its own height, with a long picture between. */
  const boxes = [boxOf(4, 40, 4), boxOf(6, 30, 6), boxOf(8, 20, 8)];
  const PIC = 400000;
  const bin = new Uint8Array(boxes.reduce((a, b) => a + b.byteLength, 0) + PIC);
  const views: Any[] = [];
  let o = 0;
  boxes.forEach((b, i) => {
    bin.set(new Uint8Array(b.buffer), o);
    views.push({ buffer: 0, byteOffset: o, byteLength: b.byteLength });
    o += b.byteLength;
    if (i === 1) o += PIC;
  });
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }, { name: 'lods', nodes: [1, 2] }],
    nodes: [{ mesh: 0 }, { name: 'lod:1', mesh: 1 }, { name: 'lod:2', children: [3] }, { mesh: 2, translation: [5, 0, 0] }],
    meshes: boxes.map((_b, i) => ({ primitives: [{ attributes: { POSITION: i } }] })),
    accessors: boxes.map((b, i) => ({ bufferView: i, componentType: 5126, count: b.length / 3, type: 'VEC3' })),
    bufferViews: views,
  };
  let text = JSON.stringify(json);
  while (text.length % 4) text += ' ';
  const file = Buffer.alloc(12 + 8 + text.length + 8 + bin.length);
  file.writeUInt32LE(0x46546c67, 0);
  file.writeUInt32LE(2, 4);
  file.writeUInt32LE(file.length, 8);
  file.writeUInt32LE(text.length, 12);
  file.writeUInt32LE(0x4e4f534a, 16);
  file.write(text, 20, 'utf8');
  file.writeUInt32LE(bin.length, 20 + text.length);
  file.writeUInt32LE(0x004e4942, 24 + text.length);
  file.set(bin, 28 + text.length);

  // Over the dev server's own answer, a part at a time.
  const dir = mkdtempSync(join(tmpdir(), 'swg3js-land-'));
  const path = join(dir, 'tower.glb');
  writeFileSync(path, file);
  const { sendBytes } = (await import(pathToFileURL(join(ROOT, 'tools/dev/sendBytes.mjs')).href)) as Any;
  const server = createServer((req, res) => sendBytes(req, res, path));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(server.address() as Any).port}/tower.glb`;
  let bytes = 0;
  const read = async (_f: string, start: number, end: number): Promise<{ bytes: Uint8Array; start: number }> => {
    const res = await fetch(url, { headers: { Range: `bytes=${start}-${end - 1}` } });
    assert.equal(res.status, 206);
    const got = new Uint8Array(await res.arrayBuffer());
    bytes += got.length;
    return { bytes: got, start };
  };
  const def = { file: 'tower', lods: [{ level: 0, near: 0, prims: 1 }, { level: 1, near: 60, prims: 1 }, { level: 2, near: 200, prims: 1 }] };
  const shape = (await readLowShape(read, def))!;
  let high = -Infinity;
  let left = Infinity;
  for (let i = 0; i < shape.length; i += 3) {
    high = Math.max(high, shape[i + 1]);
    left = Math.min(left, shape[i]);
  }
  ok(shape.length === boxes[2].length && high === 20 && left === 1, 'the lowest level a far copy is drawn at, where its own node stands it');
  ok(bytes < 70000 && file.length > 400000, `read by its runs alone: ${bytes} bytes of the file's ${file.length}`);
  const whole = await fetch(url);
  const past = await fetch(url, { headers: { Range: `bytes=${file.length + 5}-` } });
  ok(whole.status === 200 && (await whole.arrayBuffer()).byteLength === file.length && past.status === 416, 'the server still answers a plain ask with the whole file, and an ask past its end with a refusal');
  await new Promise((r) => server.close(r));
  unlinkSync(path);
  rmdirSync(dir);

  // What throws no shade in the near maps throws none here: the two rules asked of every kind of surface there is.
  const { castsShadow } = (await import(at('world/surfaces.ts'))) as typeof import('../../../src/world/surfaces.ts');
  let apart = 0;
  let none = 0;
  for (const name of ['shader/wall_a.sht', 'shader/wter_aqua.sht', 'shader/ply_water_ca7.sht', 'shader/canister_water.sht', '']) {
    for (const alphaMode of ['OPAQUE', 'MASK', 'BLEND']) {
      for (const extras of [{}, { noShadow: true }, { invisible: true }, { glass: true }, { unlit: true }]) {
        const m = new THREE.MeshStandardMaterial({ name, transparent: alphaMode === 'BLEND' });
        Object.assign(m.userData, extras);
        const casts = throwsShade({ name, alphaMode, extras });
        if (casts !== castsShadow(m)) apart++;
        if (!casts) none++;
      }
    }
  }
  ok(apart === 0 && none > 30, `a surface throws shade here where it does in the near maps, and nowhere else (${none} of 75 kinds throw none)`);
  const falls = { nodes: [{ mesh: 0 }], scenes: [{ nodes: [0] }], materials: [{ name: 'shader/wall_a.sht' }, { name: 'shader/fall.sht', alphaMode: 'BLEND', extras: { noShadow: true } }], meshes: [{ primitives: [{ attributes: { POSITION: 3 }, material: 0 }, { attributes: { POSITION: 7 }, material: 1 }] }] };
  ok(lowestPiecesOf(falls, { file: 'cliff' }).map((p) => p.position).join() === '3', "of a cliff with a waterfall the rock alone is a blocker");
  const sheet = sheets.fine;
  const mats = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 100, 50, 100, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -400, 70, 300, 1]);
  const from = async (name: string, start: number, end: number): Promise<{ bytes: Uint8Array; start: number } | null> => (name === 'tower' ? { bytes: file.subarray(start, Math.min(end, file.length)), start } : null);
  const a = await stampBlockers({ sheet, models: [{ ...def, mats, feet: new Float32Array([50, 70]) }, { file: 'gone', mats, feet: new Float32Array([0, 0]) }] }, from);
  ok(a.read === 1 && a.parts.count === 2 && a.parts.tops[0] === 20 && a.parts.tops[1] === 20 && a.failed.join() === 'gone', 'a model stamped at each place it stands, its height told from its own foot; a file that is not there is named and shades nothing');
}

console.log(`\nlandShadow: ${checks} checks passed`);
