// A hero storm in the cut (`cloudHero.ts`), on a made-up shape: a ball between two slabs. No private file is needed.
//   1. Nought is nought: at H nought every number of the game's own cut, with the hero's lines in it, is today's to the bit.
//   2. At H one the column runs from the base to the storm's lid, the threshold is the calibrated cut of "Hero fill", the skin's two dials are the hero's.
//   3. It stands where it should: the tower's distance is the ball's own, worked again from its formula; right way up; its three pieces joined; its foot at
//      the layer's base and its top at the ceiling and the overshoot, whatever the world's.
//   4. Turned to the wind: a wind turned about turns the whole storm; the anvil reaches farther downwind; the tower leans downwind; each width its own piece's.
//   5. The block: at most one read a piece and none outside its box, no read touches a gap; the copy the step asks for is the one read, at the same place of the
//      shape, on every size; the coarser copies hold as much cloud; the pixel's dither spreads the change from one to the next.
//   6. Its reach: past the circle, under the foot and over the top it says, H is nought, whatever the copy, the sky, the size, the skins and the life.
//   7. The skins: never past what the bytes hold: the heart whole and the far air clear at any slider, sky and size.
//   8. The clouds' scale: at half of it the whole storm is the same storm half the size.
//   9. The numbers of a storm's life, held at the full-grown one: its dials change nothing, to the bit; each number does its work when it is moved. The turn and the
//      bands move the place our noise is read at and nothing of the shape, and at nought not even that, to the bit. And each piece can be our own or none.
//  10. One text for the card and node: the rule over things that are not numbers answers the same to the bit.
//  11. Its starts are our own storms' where they say so, and every dial has its slider; its heights come from one rule and its lengths are its anvil's own.
//  12. The march's lines: the hero is worked in the storm's own layer alone, its noise read where the turn says, and the bands hold it whole.
//  13. Its life from its age: nothing there at birth and at the end, its parts met, no pop at any half minute, the grown storm to the bit in between; its reach holds
//      it at every age and is near; and its clock, whose minutes and whose shares are one another's.
//
// Run: node tools/swg/tests/cloudHero.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { packHero } from '../../clouds/heroPack.mjs';
import { HERO_AGE, HERO_GROWN, HERO_LAYER_AT, HERO_LENGTHS, HERO_NUM, HERO_RANGE, HERO_REACH, HERO_ROWS, HERO_SKIN, HERO_SPAN, HERO_TUNE, HERO_VECS, PIECE_NONE, PIECE_OURS, heroLanesOf, heroLeadsOf, heroLifeInto, heroMinutesInto, heroPointOf, heroReadNum, heroRowsOf, heroShareInto, heroSpan, heroStepOf, heroThresholdOf, newHeroPoint, writeHero, type HeroHead, type HeroLife, type HeroOps, type HeroPoint, type HeroRead, type HeroStand } from '../../../src/sky/clouds/cloudHero.ts';
import { BALL, LEAN, ballFar, madeStorm } from './heroShapeMade.ts';
import { SHAPE_NUM } from '../../../src/sky/clouds/cloudShape.ts';
import * as RC from '../../../src/sky/clouds/cloudRecipe.ts';
import { STORM_MARK as SL_MARK } from '../../../src/sky/clouds/cloudStorm.ts';
import * as CL from '../../../src/sky/clouds/cloudLayers.ts';
import { MARCH_BINDINGS } from '../../../src/core/gpu/bindingCensus.ts';

const srcText = (name: string): string => readFileSync(new URL(`../../../src/sky/clouds/${name}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
let seed = 7;
const rnd = (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const between = (a: number, b: number): number => a + (b - a) * rnd();
const keep = (_n: string, v: number): number => v;
/** The game's own starts, for the owner's eye; and the dials the made-up shape is held to, given outright so that no check hangs on where a slider starts. */
const STARTS = { ...HERO_TUNE };
const START = { ...STARTS, skinIn: 400, skinOut: 200, baseWidth: 1, carving: 0, wispy: 0, fullShape: 2, turns: 0, banding: 0 };
const made = madeStorm();
const { head, block } = packHero('A ball between two slabs', made) as { head: HeroHead; block: Uint8Array };
const rows = heroLanesOf(heroRowsOf(head));
const read = heroReadNum(block, head.block);
const STAND: HeroStand = { x: 1200.5, z: -800.25, base: 900, ceiling: 11000, over: 800, ax: 0.8, az: 0.6, seed: 0.31, cut: 0.42, scale: 1, layer: 1 };
type Shape = { head: HeroHead; rows: ReturnType<typeof heroLanesOf>; read: HeroRead<number> };
const SHAPE: Shape = { head, rows, read };
/** A stood storm's answer at a point given from its core. */
function stood(stand: Partial<HeroStand> = {}, life: Partial<HeroLife> = {}, dials: Partial<typeof HERO_TUNE> = {}, by: HeroRead<number> | null = null, shape = SHAPE) {
  Object.assign(HERO_TUNE, START, dials);
  const s = { ...STAND, ...stand };
  const out = new Float32Array(HERO_VECS * 4);
  writeHero(s, { ...HERO_GROWN, ...life }, shape.head, out);
  Object.assign(HERO_TUNE, START);
  const h = heroLanesOf(out);
  const p = newHeroPoint();
  return { h, reach: [...HERO_REACH], skin: [...HERO_SKIN], at: (x: number, y: number, z: number, step = 0): HeroPoint<number> => heroPointOf(HERO_NUM, keep, s.x + x, y, s.z + z, step, h, shape.rows, by ?? shape.read, p) };
}
type Stood = ReturnType<typeof stood>;
const same = (a: unknown, b: unknown): boolean => (typeof a === 'number' ? Object.is(a, b) : a !== null && typeof a === 'object' ? Object.keys(a).every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) : a === b);
/** The skies tried: Naboo's, a low one, one lower than the shape itself. */
const SKIES: [string, Partial<HeroStand>][] = [['Naboo\'s 11 km sky', {}], ['a low sky of 8 km', { ceiling: 8000, over: 600, base: 700 }], ['a sky lower than the shape, 5 km', { ceiling: 5000, over: 400, base: 700 }]];

// ------------------------------------------------------------------------------------------------ 1
{
  let off = 0;
  let anvils = 0;
  const n = 60_000;
  for (let i = 0; i < n; i++) {
    const v = (a: number, b: number) => between(a, b);
    const U = { re: { x: v(0, 1), y: v(0, 1), z: v(0.3, 2), w: v(0, 1) }, rh: { x: v(0, 1), y: v(0, 1), z: v(0, 1), w: v(50, 600) }, rk: { x: v(0, 1), y: v(200, 2000), z: v(0, 1), w: v(0, 1) }, rm: { x: v(0, 1), y: v(0, 1), z: v(0, 1), w: v(0, 1) }, rv: { x: 0, y: 0, z: 0, w: 0 }, ra: { x: 11000, y: v(1000, 5000), z: v(0.5, 4), w: v(0.01, 0.3) }, rb: { x: 300, y: v(0.2, 0.8), z: v(0, 1), w: v(0, 1) } };
    const place = { base: v(300, 2500), height: v(200, 11000), x: v(0, 1), W: v(0.2, 1), wet: v(0, 1), gs: v(0, 0.3), ge: v(0.4, 1), typeV: v(0, 1), density: v(0.5, 1.6), egg: i % 3 ? 0 : v(0, 1) };
    const y = v(0, 13000);
    const hero = { ...newHeroPoint(), H: 0, lid: v(5000, 13000), cut: v(0.2, 0.8), carve: v(0, 1), wispy: v(0, 1), density: v(0.5, 2) };
    const a = RC.recipeCutWiredOf(SHAPE_NUM, keep, y, place, U, RC.newRecipeWired());
    const b = RC.recipeCutWiredOf(SHAPE_NUM, keep, y, place, U, RC.newRecipeWired(), hero);
    if (!same(a, b) || !Object.is(RC.coreMixOf(SHAPE_NUM, place.density, hero.density, 0), place.density)) off++;
    if ((a.anvil?.A ?? 0) > 0) anvils++;
  }
  ok(off === 0 && anvils > 500, `at H nought the cut's every number is the cut's with no hero handed at all, to the bit, at ${n} random places (our own anvil in ${anvils} of them)`);
  const s = stood();
  let over = 0;
  for (let i = 0; i < 20_000; i++) if (s.at(between(-7000, 7000), between(s.reach[2], 15000), between(-7000, 7000)).above !== 0) over++;
  const under = s.at(100, 5000, 100);
  ok(over === 0 && under.tower === 1 && Math.abs(under.above - 6800) < 1, 'the cloud over a point, for the sky\'s light: none over one above the lid, and at 5 km in the tower all the tower to the lid, 6,800 m');
  const beside = stood({}, {}, { skinOut: 200 }).at(4500 * 0.8, 6000, 4500 * 0.6);
  ok(beside.H === 0 && beside.above > 500 && beside.above < 2500, `and under the anvil, beside the tower, the anvil's own depth (${beside.above.toFixed(0)} m)`);
}

// ------------------------------------------------------------------------------------------------ 2
{
  const s = stood({}, {}, { carving: 0.3, wispy: 0.25 });
  const p = s.at(300 * 0.8, 6000, 300 * 0.6);
  const U = { re: { x: 0.7, y: 0.6, z: 1, w: 0 }, rh: { x: 0, y: 1, z: 350, w: 300 }, rk: { x: 0.9, y: 1050, z: 0.5, w: 0.3 }, rm: { x: 0, y: 0, z: 0, w: 0 }, rv: { x: 0, y: 0, z: 0, w: 0 } };
  const place = { base: 900, height: 700, x: 0, W: 1, wet: 0, gs: 0, ge: 1, typeV: 1, density: 1.15, egg: 0 };
  const w = RC.recipeCutWiredOf(SHAPE_NUM, keep, 6000, place, U, RC.newRecipeWired(), p);
  const f = Math.fround;
  ok(p.H === 1 && w.col.height === 11800 - 900 && Math.abs(w.frame.threshold - f(0.42)) < 1e-15, `inside, H is one: the column is ${w.col.height} m tall, the threshold the calibrated cut, where the map has no cloud at all`);
  ok(Math.abs(w.frame.eLow - f(0.3)) < 1e-6 && Math.abs(w.frame.eHigh - f(0.25)) < 1e-6 && p.density === f(START.density), 'and the skin is cut by the hero\'s own Carving and Wispy edges, at its own density');
  const wide = { ...place, W: 0.3 };
  ok(RC.recipeCutWiredOf(SHAPE_NUM, keep, 6000, wide, U, RC.newRecipeWired(), p).frame.threshold <= w.frame.threshold, 'where the map has more cloud than the hero, the more cloud stands');
}

// ------------------------------------------------------------------------------------------------ 3
{
  // (The skins of this section are its own: at 400 in and 200 out H stands within the exporter's own distances, where the leaned ball's formula is what was packed.)
  const near = { skinIn: 400, skinOut: 200 };
  for (const [name, st] of SKIES) {
    const s = stood(st, {}, near);
    const g = { ...STAND, ...st };
    const lid = g.ceiling + g.over;
    const vs = (lid - g.base) / 6000;
    const metre = Math.min(1, vs);
    const len = Math.sqrt(LEAN[0] ** 2 + LEAN[1] ** 2);
    const [lx, lz] = [LEAN[0] / len, -LEAN[1] / len];
    let worst = 0;
    let mean = 0;
    const n = 20_000;
    for (let i = 0; i < n; i++) {
      // A place of the shape in the game's axes; the storm turned so that its lean lies along the wind.
      const X = between(-4000, 4000);
      const Z = between(-4000, 4000);
      const up = between(2000, 8400);
      const along = X * lx + Z * lz;
      const across = Z * lx - X * lz;
      const p = s.at(along * g.ax - across * g.az, g.base + (up - 2000) * vs, along * g.az + across * g.ax);
      const e = Math.abs(p.tower - (1 - SHAPE_NUM.smoothstep(-400, 200, ballFar(X, -Z, up) * metre)));
      worst = Math.max(worst, e);
      mean += e / n;
    }
    ok(worst < 0.06 && mean < 0.006, `${name}: the tower is the ball its formula says, whichever way it is turned (at worst ${worst.toFixed(3)} off, ${mean.toFixed(4)} on average)`);
    // The three pieces along the storm's own middle, from the foot to the lid.
    let least = 1;
    let foot = Infinity;
    let top = -Infinity;
    for (let y = g.base - 500; y < lid + 800; y += 10) {
      const up = 2000 + (y - g.base) / vs;
      const x = BALL.x + LEAN[0] * (up - BALL.up);
      const z = -BALL.y - LEAN[1] * (up - BALL.up);
      const along = x * lx + z * lz;
      const across = z * lx - x * lz;
      const H = s.at(along * g.ax - across * g.az, y, along * g.az + across * g.ax).H;
      if (H > 0.5) {
        foot = Math.min(foot, y);
        top = Math.max(top, y);
      }
      if (y > g.base + 250 * vs && y < lid - 450 * vs) least = Math.min(least, H);
    }
    ok(least > 0.95 && Math.abs(foot - g.base) < 220 && Math.abs(top - lid) < 220, `${name}: joined from its foot at ${foot} m to its top at ${top} m (the layer's base ${g.base}, the ceiling and the overshoot ${lid}); never under ${least.toFixed(2)} between`);
    const low = s.at(3500 * g.ax, g.base + 600 * vs, 3500 * g.az);
    const lowB = low.base;
    const lowA = low.anvil;
    const high = s.at(6000 * g.ax, g.ceiling - 500 * vs, 6000 * g.az);
    ok(lowB > 0.3 && lowA === 0 && high.anvil > 0.5 && high.base === 0 && s.at(6000 * g.ax, g.base + 3500 * vs, 6000 * g.az).H === 0, `${name}: right way up, the base low, the anvil high, clear air between them past the tower`);
  }
  // Deep skins, past what the exporter's own distances hold: a ball that does not lean, whose formula is exact.
  const straight = packHero('A ball that does not lean', madeStorm([0, 0])) as { head: HeroHead; block: Uint8Array };
  const deep = stood({}, {}, { skinIn: 1050, skinOut: 850 }, null, { head: straight.head, rows: heroLanesOf(heroRowsOf(straight.head)), read: heroReadNum(straight.block, straight.head.block) });
  const vs = 10900 / 6000;
  let worst = 0;
  let mean = 0;
  for (let i = 0; i < 20_000; i++) {
    const [X, Z, up] = [between(-4500, 4500), between(-4500, 4500), between(2000, 9000)];
    // (With no lean to lay downwind the shape stands as it was made.)
    const e = Math.abs(deep.at(X, 900 + (up - 2000) * vs, Z).tower - (1 - SHAPE_NUM.smoothstep(-1050, 850, ballFar(X, -Z, up, [0, 0]))));
    worst = Math.max(worst, e);
    mean += e / 20_000;
  }
  ok(worst < 0.03 && mean < 0.002, `with skins of 1,050 m in and 850 out, nearly all the file holds, the tower is still the ball its formula says (at worst ${worst.toFixed(3)} off, ${mean.toFixed(4)} on average)`);
  // A cloud's base is flat: that deep skin closes under the layer's base within the way the base's own does.
  const under = Array.from({ length: 200 }, (_, i) => deep.at(BALL.x, 900 - i * 5, -BALL.y).tower);
  const closed = under.findIndex((v) => v === 0) * 5;
  ok(under[0] > 0.3 && closed > 0 && closed < 300 && under.every((v, i) => i === 0 || v <= under[i - 1]) && deep.reach[1] > 600, `and hangs nothing under the storm: whole at its foot, closed ${closed} m under it (the skin runs 850 m out)`);
}

// ------------------------------------------------------------------------------------------------ 4
{
  const a = stood();
  const turn = 1.234;
  const [c, n] = [Math.cos(turn), Math.sin(turn)];
  const b = stood({ ax: 0.8 * c - 0.6 * n, az: 0.8 * n + 0.6 * c });
  let worst = 0;
  for (let i = 0; i < 20_000; i++) {
    const x = between(-9000, 9000);
    const z = between(-9000, 9000);
    const y = between(500, 12500);
    const h = a.at(x, y, z).H;
    worst = Math.max(worst, Math.abs(h - b.at(x * c - z * n, y, x * n + z * c).H));
  }
  ok(worst < 0.01, `a wind turned about turns the whole storm with it (at worst ${worst.toFixed(4)} off)`);
  const far = (s: Stood, way: number, piece: 'anvil' | 'base' = 'anvil', y = 10400): number => {
    let r = 0;
    for (let d = 0; d < 20_000; d += 50) if (s.at(way * d * 0.8, y, way * d * 0.6)[piece] > 0.5) r = d;
    return r;
  };
  const [down, up] = [far(a, 1), far(a, -1)];
  ok(down > up * 1.5, `the anvil reaches ${down} m downwind and ${up} m upwind`);
  const skirt = far(a, 1, 'base', 1800);
  const wideA = stood({}, {}, { anvilWidth: 1.5 });
  ok(far(wideA, 1) > down * 1.45 && far(wideA, 1, 'base', 1800) === skirt, 'Hero anvil width: half as much again is half as far again, and the base stays');
  const wideB = stood({}, {}, { baseWidth: 0.6 });
  let apart = 0;
  for (let i = 0; i < 5000; i++) {
    const [x, y, z] = [between(-6000, 9000), between(1000, 11500), between(-6000, 6000)];
    const p = { ...a.at(x, y, z) };
    const q = wideB.at(x, y, z);
    if (p.tower !== q.tower || p.anvil !== q.anvil) apart++;
  }
  ok(Math.abs(far(wideB, 1, 'base', 1800) - 0.6 * skirt) <= 50 && apart === 0 && wideB.reach[0] === a.reach[0], `Hero base width: at 0.6 the base reaches ${far(wideB, 1, 'base', 1800)} m where it reached ${skirt}, and the anvil and the tower stay`);
  const middle = (s: Stood, y: number): number => {
    let w = 0;
    let m = 0;
    for (let d = -6000; d <= 6000; d += 50) {
      const t = s.at(d * 0.8, y, d * 0.6).tower;
      w += t;
      m += t * d;
    }
    return m / w;
  };
  const lean = middle(a, 9000) - middle(a, 4000);
  ok(lean > 200, `the tower leans downwind: its middle at 9 km stands ${lean.toFixed(0)} m past its middle at 4 km`);
  const about = stood({}, {}, { leanDownwind: 0 });
  const about2 = stood({ seed: 0.81 }, {}, { leanDownwind: 0 });
  let moved = 0;
  for (let i = 0; i < 5000; i++) {
    const [x, y, z] = [between(-4000, 4000), between(1000, 11500), between(-4000, 4000)];
    if (Math.abs(about.at(x, y, z).tower - about2.at(x, y, z).tower) > 0.05) moved++;
  }
  ok(moved > 200 && Math.abs(middle(about2, 9000) - middle(about2, 4000) - lean) > 100, 'with the lean switched off its seed turns it');
  const big = stood({}, {}, { size: 2 });
  ok(Math.abs(far(big, 1) - 2 * down) <= 100 && Math.abs(big.reach[0] - 2 * a.reach[0]) < 1000, `Hero size 2: twice as wide (${far(big, 1)} m downwind), as tall as before`);
  // Hero turn is counted the way the storm's axes are: from x toward z. A quarter turn carries what stood along the wind to across it.
  const turned = stood({}, {}, { turn: 90 });
  let astray = 0;
  for (let i = 0; i < 5000; i++) {
    const [x, y, z] = [between(-4000, 4000), between(1000, 11500), between(-4000, 4000)];
    const t = a.at(x, y, z).tower;
    if (Math.abs(turned.at(-z, y, x).tower - t) > 0.01) astray++;
  }
  ok(astray === 0, 'Hero turn at 90 degrees turns the tower a quarter, from x toward z');
}

// ------------------------------------------------------------------------------------------------ 5
{
  const B = head.block;
  const PIECES = Object.values(head.pieces);
  const boxes = PIECES.flatMap((p, i) => p.copies.map((o, l) => ({ i, l, o, n: p.points.map((v) => (v - 1) / 2 ** l) })));
  const seen: { i: number; l: number; at: number[] }[] = [];
  let outside = 0;
  const counted: HeroRead<number> = (u, v, w, want, none) => {
    if (want > 0) {
      const g = [u * B[0] - 0.5, v * B[1] - 0.5, w * B[2] - 0.5];
      const b = boxes.find((q) => g.every((x, k) => x >= q.o[k] - 1e-3 && x <= q.o[k] + q.n[k] + 1e-3));
      if (!b) outside++;
      else seen.push({ i: b.i, l: b.l, at: g.map((x, k) => PIECES[b.i].lo[k] + (x - b.o[k]) * PIECES[b.i].step * 2 ** b.l) });
    }
    return read(u, v, w, want, none);
  };
  const noisy = packHero('gaps filled', made, { gapFill: 77 }) as { block: Uint8Array };
  const other = heroReadNum(noisy.block, B);
  let most = 0;
  let total = 0;
  let differ = 0;
  let wrong = 0;
  let astray = 0;
  const levels = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const n = 60_000;
  for (const [stand, dials] of [[{}, {}], [{}, { size: 2 }], [{}, { size: 0.5, fullShape: 1 }], [{ scale: 0.5, base: 450, ceiling: 5500, over: 400 }, { fullShape: 3 }]] as [Partial<HeroStand>, Partial<typeof HERO_TUNE>][]) {
    const s = stood(stand, {}, dials, counted);
    const t = stood(stand, {}, dials, other);
    const size = (dials.size ?? 1) * (stand.scale ?? 1);
    const later = dials.fullShape ?? START.fullShape;
    for (let i = 0; i < n / 4; i++) {
      const [x, y, z] = [between(-11000, 11000) * size, between(0, 13000) * (stand.scale ?? 1), between(-11000, 11000) * size];
      seen.length = 0;
      const H = s.at(x, y, z).H;
      const full = seen.slice();
      if (H !== t.at(x, y, z).H || full.some((q) => q.l !== 0)) differ++;
      most = Math.max(most, full.length);
      total += full.length;
      // The same place read by a longer step: the same pieces, each from the copy the step asks for, at the same place of the shape.
      const step = between(0, 2500 * size * later * 0.8);
      seen.length = 0;
      const F = s.at(x, y, z, step).H;
      if (F !== t.at(x, y, z, step).H) differ++;
      if (seen.length !== full.length) astray++;
      seen.forEach((q, k) => {
        const r = PIECES[q.i].step;
        const fine = step / (size * later);
        if (q.l !== (fine > 4 * r ? 2 : fine > 2 * r ? 1 : 0)) wrong++;
        if (q.i !== full[k].i || q.at.some((v, e) => Math.abs(v - full[k].at[e]) > 0.5)) astray++;
        levels[q.i * 3 + q.l]++;
      });
    }
  }
  ok(outside === 0 && most <= 2, `every read lies inside one piece's own copy; at most ${most} for a point, ${(total / n).toFixed(2)} on average over a box half again as wide as the storm`);
  ok(differ === 0, 'the points between the pieces are never read: filled with other bytes, every answer is the same to the bit');
  ok(wrong === 0 && levels.every((v) => v > 200), `the copy read is the one the step asks for, at sizes a half, one and two and at half the clouds' scale: the half copy past twice the points' spacing times Hero full shape, the quarter past four times (${levels.join(', ')} reads of the nine)`);
  ok(astray === 0, 'and it is read at the very place of the shape the full copy is');
  // As much cloud in every copy, and nearly the same cloud: over the points any copy has some at.
  const s = stood();
  const sums = [0, 1, 2].map(() => [0, 0, 0]);
  const off = [0, 0];
  let where = 0;
  for (let i = 0; i < 60_000; i++) {
    const [x, y, z] = [between(-7000, 11000), between(300, 13000), between(-7000, 7000)];
    const p = { ...s.at(x * 0.8 - z * 0.6, y, x * 0.6 + z * 0.8) };
    const [q, r] = [[600, 1200], [1200, 3000]].map(([t, a]) => ({ tower: s.at(x * 0.8 - z * 0.6, y, x * 0.6 + z * 0.8, t).tower, anvil: s.at(x * 0.8 - z * 0.6, y, x * 0.6 + z * 0.8, a).anvil, base: s.at(x * 0.8 - z * 0.6, y, x * 0.6 + z * 0.8, a).base }));
    [p, q, r].forEach((v, l) => ['tower', 'anvil', 'base'].forEach((k, e) => (sums[l][e] += v[k as 'tower'])));
    if (p.H > 0 || q.tower + q.anvil + q.base > 0) {
      where++;
      [q, r].forEach((v, l) => (off[l] += Math.abs(Math.max(v.tower, v.anvil, v.base) - p.H)));
    }
  }
  const more = [1, 2].map((l) => sums[l].map((v, e) => 100 * (v / sums[0][e] - 1)));
  const say = (m: number[]): string => m.map((v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`).join(', ');
  // (These slabs are 1,200 m thick, three points of the half copy: each flat face, soft over twice the way, costs them a twelfth.)
  ok([0, 1].every((l) => Math.abs(more[l][0]) < 4 && more[l].every((v) => v < 2)) && more[0].every((v) => v > -20), `the coarser copies make no piece fuller, and the tower holds its cloud in each (tower, anvil, base): the half ${say(more[0])}; the quarter ${say(more[1])}`);
  ok(off[0] / where < 0.07 && off[1] / where < 0.2, `and nearly the same cloud: ${(off[0] / where).toFixed(3)} and ${(off[1] / where).toFixed(3)} off on average where there is any`);
  ok(s.at(500, 3000, 900, 399).H === s.at(500, 3000, 900, 0).H, 'and a step shorter than the half copy\'s takes the full one');
  // The change from one copy to the next, over the pixels' own dither: none of them before, all of them after, evenly in between.
  const T = stood({}, {}, {}, counted);
  const half = (step: number): number => {
    let c = 0;
    for (let i = 0; i < 1000; i++) {
      seen.length = 0;
      T.at(300, 6000, 200, heroStepOf(HERO_NUM, step, (i + 0.5) / 1000));
      if (seen[0].i === 0 && seen[0].l > 0) c++;
    }
    return c / 1000;
  };
  const change = 200 * START.fullShape;
  const shares = [0.79, 0.9, 1, 1.15, 1.34].map((k) => half(change * k));
  ok(shares[0] === 0 && shares[1] > 0.1 && shares[1] < shares[2] && Math.abs(shares[2] - 0.5) < 0.01 && shares[2] < shares[3] && shares[3] < 0.95 && shares[4] === 1, `the pixel's own dither spreads the change of copy from four fifths to four thirds of its place: ${shares.map((v) => (100 * v).toFixed(0)).join(', ')}% of pixels read the coarser one at 0.79, 0.9, 1, 1.15 and 1.34 of it`);
}

// ------------------------------------------------------------------------------------------------ 6 and 7
{
  let past = 0;
  let loose = 0;
  let loosest = '';
  let tried = 0;
  let hearts = 0;
  let heartsWhole = 0;
  let clear = 0;
  let held = 0;
  for (const [name, st] of SKIES) for (const size of [0.5, 1, 2]) for (const skins of [{}, { skinIn: 400, skinOut: 200 }, { skinIn: 1100, skinOut: 900 }, { skinIn: 5000, skinOut: 5000 }]) for (const life of [{}, { lid: 4000 }, { under: 3000 }] as Partial<HeroLife>[]) for (const scale of [1, 0.5]) {
    const stand = { ...STAND, ...st, scale };
    stand.base *= scale;
    stand.ceiling *= scale;
    stand.over *= scale;
    const s = stood(stand, life.lid ? { lid: life.lid * scale } : life.under ? { under: life.under * scale } : {}, { ...skins, size, baseWidth: 1.2 });
    const [r, foot, top] = s.reach;
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < 1500; i++) {
      const t = between(0, 2 * Math.PI);
      const d = r * Math.sqrt(rnd());
      const [x, z] = [d * Math.cos(t), d * Math.sin(t)];
      const step = [0, 900, 2000][i % 3] * size * scale;
      tried += 4;
      if (s.at(x, foot - between(0, 900), z, step).H !== 0 || s.at(x, top + between(0, 900), z, step).H !== 0) past++;
      const w = r * between(1, 5);
      if (s.at(w * Math.cos(t), between(foot, top), w * Math.sin(t), step).H !== 0) past++;
      // Under its lowest and over its highest place there is some: the numbers are not only safe but near.
      const g = between(0, 0.3);
      if (s.at(x * 0.25, foot + (top - foot) * g, z * 0.25).H > 0) low = Math.min(low, foot + (top - foot) * g);
      if (s.at(x * 0.25, top - (top - foot) * g, z * 0.25).H > 0) high = Math.max(high, top - (top - foot) * g);
    }
    const slack = Math.max(low - foot, top - high) / (top - foot);
    if (slack > loose) {
      loose = slack;
      loosest = `${name}, size ${size}, ${JSON.stringify(skins)}, ${JSON.stringify(life)}`;
    }
    if (!life.lid && !life.under) {
      hearts++;
      // The ball's own middle, along the wind by its lean.
      const len = Math.sqrt(LEAN[0] ** 2 + LEAN[1] ** 2);
      const along = ((BALL.x * LEAN[0] + BALL.y * LEAN[1]) / len) * size * scale;
      const across = ((-BALL.y * LEAN[0] + BALL.x * LEAN[1]) / len) * size * scale;
      const y = stand.base + (stand.ceiling + stand.over - stand.base) / 2;
      if (s.at(along * stand.ax - across * stand.az, y, along * stand.az + across * stand.ax).tower === 1) heartsWhole++;
      if (s.at(60_000, y, 0).H === 0 && s.at(-3000, y, 90_000).H === 0) clear++;
      if (skins.skinIn === 5000 ? s.skin[1] < 5000 * scale && s.skin[0] < 5000 * scale : true) held++;
    }
  }
  ok(past === 0, `past the circle, under the foot and over the top it says, H is nought at ${tried} places: three skies, three sizes, four skins, three moments of its life, two scales, every copy`);
  ok(loose < 0.1, `and what it says is near: at most ${(100 * loose).toFixed(1)}% of the storm's height past its last cloud (${loosest})`);
  ok(heartsWhole === hearts && clear === hearts, `the skins past what the bytes hold are held to it: in all ${hearts} storms the tower's heart is whole and the air 60 and 90 km off is clear`);
  ok(held === hearts, 'and the depths they stand at are said (HERO_SKIN)');
  const n = stood({}, {}, { skinIn: 5000, skinOut: 5000 }).skin;
  ok(Math.abs(n[1] - 1200) < 0.01 && Math.abs(n[0] - 1000) < 0.01, `a storm as wide as its shape under Naboo's sky holds ${n[1].toFixed(0)} m in and ${n[0].toFixed(0)} m out`);
  ok(Number.isFinite(stood({}, {}, { skinIn: 0, skinOut: 0 }).at(300, 5000, 300).H), 'and skins at nought are still a skin');
}

// ------------------------------------------------------------------------------------------------ 8
{
  let worst = 0;
  for (const [life, small] of [[{}, {}], [{ lid: 7000, round: 3000, wear: 0.3, reveal: 0 }, { lid: 3500, round: 1500, wear: 0.3, reveal: 0 }], [{ under: 4000, reveal: 0.6 }, { under: 2000, reveal: 0.6 }]] as Partial<HeroLife>[][]) {
    const a = stood({}, life);
    const b = stood({ scale: 0.5, base: 450, ceiling: 5500, over: 400 }, small);
    ok(b.reach.every((v, i) => Math.abs(v * 2 - a.reach[i]) < 0.01), `at half the clouds' scale it reaches half as far, ${b.reach.map((v) => v.toFixed(0)).join(', ')} m for ${a.reach.map((v) => v.toFixed(0)).join(', ')}`);
    for (let i = 0; i < 10_000; i++) {
      const [x, y, z, step] = [between(-9000, 9000), between(0, 13000), between(-9000, 9000), between(0, 3000)];
      const p = { ...a.at(x, y, z, step) };
      const q = b.at(x / 2, y / 2, z / 2, step / 2);
      worst = Math.max(worst, Math.abs(p.H - q.H), Math.abs(p.above - 2 * q.above) / 1000);
    }
  }
  ok(worst < 0.002, `and is the same storm, half the size: its skins, its lid and its wear with it (at worst ${worst.toFixed(5)} off)`);
}

// ------------------------------------------------------------------------------------------------ 9
{
  const a = stood();
  const b = stood({}, { hours: 0 }, { grows: 60, fades: 5, turns: 1.5 });
  const pts = Array.from({ length: 20_000 }, () => [between(-9000, 9000), between(500, 12500), between(-9000, 9000)] as const);
  const all = (s: Stood): HeroPoint<number>[] => pts.map((p) => ({ ...s.at(...p) }));
  const A = all(a);
  ok(all(b).every((p, i) => Object.entries(p).every(([k, v]) => v === A[i][k as 'H'])), 'held at the full-grown storm, its hours at nought, how long it grows and fades and its turn change no number');
  // The rule with those numbers taken out of it, written plainly: the tower's distance alone, the anvil whole.
  const plain = pts.every((p, i) => {
    const g = stoodRead(p);
    return p[1] < 901 || Object.is(1 - SHAPE_NUM.smoothstep(a.h[4].x, a.h[4].y, g), A[i].tower);
  });
  function stoodRead(p: readonly [number, number, number]): number {
    let got = 1;
    let k = 0;
    const s = stood({}, {}, {}, (u, v, w, want, none) => {
      const r = read(u, v, w, want, none);
      if (k++ === 0) got = r;
      return r;
    });
    s.at(...p);
    return got;
  }
  ok(plain, 'and the tower is its distance alone, to the bit: the lid, the floor and the wear stand clear of it');
  const sum = (s: Stood, f: (p: HeroPoint<number>, q: readonly [number, number, number]) => number): number => pts.reduce((t, p) => t + f(s.at(...p), p), 0);
  const thin = { skinIn: 400, skinOut: 200 };
  const low = stood({}, { lid: 6000, round: 6000 }, thin);
  ok(sum(low, (p, q) => (q[1] > 6300 ? p.tower : 0)) === 0 && sum(low, (p, q) => (q[1] > 3000 && q[1] < 5000 && Math.hypot(q[0], q[2]) < 1000 ? Math.abs(p.tower - 1) : 0)) === 0, 'the rising lid: at 6 km no tower stands over it, and what is well under it stands whole');
  let [mid, side] = [0, 0];
  for (let y = 1500; y < 7000; y += 10) {
    if (low.at(0, y, 0).tower > 0.5) mid = y;
    if (low.at(1800 * 0.8, y, 1800 * 0.6).tower > 0.5) side = y;
  }
  ok(mid - side > 150, `its top is a dome, ${mid - side} m lower 1.8 km from its middle`);
  {
    // The column under it, by its formula: a round body of the dome's radius, a seventh of a metre wider for each metre down.
    const slim = stood({}, { lid: 7000, round: 1500, reveal: 0, base: 0 }, thin);
    const wide = (y: number): number => {
      let r = 0;
      for (let d = 0; d < 4000; d += 10) if (slim.at(d * 0.6, y, -d * 0.8).tower > 0.5) r = d;
      return r;
    };
    const at = [5500, 3500].map(wide);
    ok(Math.abs(at[0] - 1500) < 130 && Math.abs(at[1] - at[0] - 0.15 * 2000) < 30, `and under it stands a round column of the dome's own radius, wider toward its foot: ${at[0]} m at 5.5 km, ${at[1]} at 3.5`);
  }
  ok(sum(stood({}, { under: 6000 }, thin), (p, q) => (q[1] < 5700 ? p.tower : 0)) === 0, 'the rising floor: a dying tower is gone from under 6 km');
  const T0 = sum(a, (p) => p.tower);
  const worn = sum(stood({}, { wear: 0.5 }), (p) => p.tower);
  ok(worn < T0 * 0.95 && worn > T0 * 0.4, `the wear eats the tower from outside: half worn, ${((100 * worn) / T0).toFixed(0)}% of it stands`);
  const A0 = sum(a, (p) => p.anvil);
  const half = sum(stood({}, { reveal: 0.5 }), (p) => p.anvil);
  ok(half < A0 * 0.6 && half > A0 * 0.1 && sum(stood({}, { anvil: 0 }), (p) => p.anvil) === 0 && sum(stood({}, { base: 0 }), (p) => p.base) === 0, `the anvil spreads: half out, ${((100 * half) / A0).toFixed(0)}% of it stands; and the anvil and the base each go alone`);
  // The slow turn and the bands: the place our noise is read at goes round the storm's middle, and no number of the shape moves.
  {
    const shape = ['H', 'tower', 'anvil', 'base', 'above', 'lid', 'cut', 'carve', 'wispy', 'density'] as const;
    /** How far, at worst, the noise's place is from its own carried back round the middle by `angle` (radians, from x toward z), over the points the tower or the base has; how many those are; and how many of the shape's numbers moved, or the noise moved where the anvil is the larger. */
    const wound = (s: Stood, angle: (y: number) => number): [number, number, number] => {
      const bad: [number, number, number] = [0, 0, 0];
      pts.forEach(([x, y, z], i) => {
        const p = s.at(x, y, z);
        if (shape.some((k) => !Object.is(p[k], A[i][k]))) bad[2]++;
        if (p.anvil > Math.max(p.tower, p.base)) {
          if (p.turnX !== 0 || p.turnZ !== 0) bad[2]++;
          return;
        }
        const [c, n] = [Math.cos(angle(y)), Math.sin(angle(y))];
        bad[0] = Math.max(bad[0], Math.hypot(x + p.turnX - (x * c + z * n), z + p.turnZ - (z * c - x * n)));
        if (p.H > 0) bad[1]++;
      });
      return bad;
    };
    const quarter = wound(stood({}, { hours: 0.25 }, { turns: 1 }), () => Math.PI / 2);
    ok(quarter[0] < 0.01 && quarter[1] > 1000 && quarter[2] === 0, `the slow turn: a quarter of an hour at one turn an hour has our noise a quarter round, from x toward z (at worst ${quarter[0].toFixed(4)} m off, at ${quarter[1]} places of the tower and the base), and the shape as it stood, to the bit; the anvil's noise stands`);
    const lots = [0.499999, 0.500001, 0.999999, 1.25, 7.8].map((t) => wound(stood({}, { hours: t }, { turns: 1 }), () => t * 2 * Math.PI));
    ok(lots.every((w) => w[0] < 0.05 && w[2] === 0), `at any age the same, past a half turn and past whole ones (at worst ${Math.max(...lots.map((w) => w[0])).toFixed(3)} m off): nothing steps where the angle comes round`);
    const vs = 6000 / 10900;
    const bands = wound(stood({}, {}, { banding: 20 }), (y) => ((20 * Math.PI) / 180) * ((2000 + (y - 900) * vs) / 1000));
    ok(bands[0] < 0.05 && bands[2] === 0, `the bands: 20 degrees for every km up the shape, at every height its own angle and at one height one, so nothing winds up with time (at worst ${bands[0].toFixed(3)} m off)`);
    ok(A.every((p) => p.turnX === 0 && p.turnZ === 0) && a.h[HERO_LAYER_AT].w === 0 && a.h[1].w === 0, 'and with both at nought the noise is read at its own place, to the bit');
    // Whose noise stands at a point: the storm's where its threshold is the one the cut went by, the map's own beside it.
    const cut = (own: number, H: number): number => {
      const p = { ...newHeroPoint(), H, cut: 0.4 };
      return heroLeadsOf(HERO_NUM, p, Math.min(own, heroThresholdOf(HERO_NUM, p)));
    };
    ok(heroThresholdOf(HERO_NUM, { H: 0.5, cut: 0.4 }) === 0.7 && cut(1, 0.5) === 1 && cut(0.3, 0.5) === 0 && cut(0.3, 1) === 0 && cut(1, 1) === 1 && cut(1, 0) === 1, "it moves only where the storm's threshold is the lower: a heap of the map's own beside it reads its noise where it always did");
  }
  // Whose each piece is: one that is not the made shape's is nowhere, and the others stand to the bit.
  for (const piece of ['tower', 'anvil', 'base'] as const) {
    let bad = 0;
    let gone = 0;
    for (const whose of [PIECE_OURS, PIECE_NONE]) {
      const s = stood({}, {}, { [piece]: whose });
      pts.forEach((p, i) => {
        const q = s.at(...p);
        if (q[piece] !== 0 || !(['tower', 'anvil', 'base'] as const).every((k) => k === piece || Object.is(q[k], A[i][k])) || q.H !== Math.max(q.tower, q.anvil, q.base)) bad++;
        if (A[i][piece] > 0) gone++;
        if (piece !== 'base' && q.above > A[i].above) bad++;
      });
      // (The sky's light under the anvil goes with it: 4.5 km downwind of the middle there is the anvil alone overhead.)
      if (piece === 'anvil' && s.at(4500 * 0.8, 6000, 4500 * 0.6).above !== 0) bad++;
    }
    ok(bad === 0 && gone > 500, `the ${piece} our own or left out: no part of the made one is anywhere (it was at ${gone / 2} places), the other two to the bit`);
  }
}

// ------------------------------------------------------------------------------------------------ 10
{
  // Every operation goes through the ones handed in: these hold their number in a box, and a sum of two boxes is not a number.
  type Box = { v: number };
  const box = (v: number): Box => ({ v });
  const O = Object.fromEntries((Object.keys(HERO_NUM) as (keyof HeroOps<number>)[]).map((k) => [k, k === 'k' ? box : (...a: Box[]) => {
    for (const x of a) if (typeof x !== 'object' || typeof x.v !== 'number') throw new Error(`${k} was handed a bare number`);
    return box((HERO_NUM[k] as (...n: number[]) => number)(...a.map((x) => x.v)));
  }])) as unknown as HeroOps<Box>;
  const boxed = (l: { x: number; y: number; z: number; w: number }[]) => l.map((q) => ({ x: box(q.x), y: box(q.y), z: box(q.z), w: box(q.w) }));
  const s = stood({}, { lid: 9000, round: 3000, wear: 0.1, reveal: 0.8, hours: 0.3 }, { turns: 1.5, banding: 5, carving: 0.2, baseWidth: 0.7 });
  const named = new Set<string>();
  const R: HeroRead<Box> = (u, v, w, want, none) => box(read(u.v, v.v, w.v, want.v, none.v));
  let off = 0;
  for (let i = 0; i < 5000; i++) {
    const [x, y, z] = [between(-9000, 9000), between(500, 12500), between(-9000, 9000)];
    const [step, dither] = [i % 3 ? 0 : 700, rnd()];
    const a = s.at(x, y, z, heroStepOf(HERO_NUM, step, dither));
    const b = heroPointOf(O, (n, v) => { named.add(n); return v; }, box(STAND.x + x), box(y), box(STAND.z + z), heroStepOf(O, box(step), box(dither)), boxed(s.h), boxed(rows), R, {} as HeroPoint<Box>);
    if (!Object.entries(a).every(([k, v]) => Object.is(v, b[k as keyof HeroPoint<Box>].v))) off++;
  }
  ok(off === 0 && named.size === 10, 'one text: over boxed numbers, as over the card\'s nodes, every answer is the same to the bit');
  ok(rows.length === HERO_ROWS && s.h.length === HERO_VECS && srcText('cloudRecipe.ts').includes('hero?: HeroCut<N>'), `the storm rides in ${HERO_VECS} vectors, its shape in ${HERO_ROWS}`);
}

// ------------------------------------------------------------------------------------------------ 11
{
  const types = (CL as unknown as { CLOUD_TYPE_TABLE?: Record<string, { density: number }> } & Record<string, unknown>);
  const table = Object.values(types).find((v): v is Record<string, { density: number }> => typeof v === 'object' && v !== null && typeof (v as Record<string, { density?: unknown }>).cumulonimbus?.density === 'number');
  ok(table !== undefined && STARTS.density === table.cumulonimbus.density, `Hero density starts at our own storms', ${STARTS.density}`);
  ok(STARTS.turns === 1.5 && STARTS.banding === 5 && STARTS.grows === 15 && STARTS.fades === 15 && STARTS.turn === 0 && STARTS.carving === 0.15 && STARTS.wispy === 0.125 && STARTS.fullShape === 2, "the storm turns one and a half times an hour, its bands wound five degrees a km, grows for a quarter of an hour and fades for another; Hero turn starts at nought, Hero carving and Hero wispy edges at half our own storms', and the coarser copies are read twice as late as their points are apart");
  ok(Object.keys(STARTS).every((k) => { const [a, b, s] = HERO_RANGE[k as keyof typeof STARTS]; const v = STARTS[k as keyof typeof STARTS]; return a <= v && v <= b && s > 0 && s <= b - a; }) && Object.keys(HERO_RANGE).length === Object.keys(STARTS).length, 'every dial has a slider, and starts on it');
  const first = stood({}, {}, STARTS);
  ok(first.skin[0] === STARTS.skinOut && first.skin[1] === STARTS.skinIn && first.at(0, 6000, 0).tower === 1 && first.at(60000, 6000, 0).H === 0, `at its starts, on Naboo's sky, the file holds both skins whole (${first.skin.map((v) => v.toFixed(0)).join(' out, ')} in): the heart is whole and the air 60 km off is clear`);
  // The one rule of its heights and skins (`heroSpan`), which the storm's numbers of a frame and the light bake's room both take: asked alone it answers what a stood
  // storm reaches, under every sky and size; and its lengths for the storm list are the anvil the rule draws, to its rim and no farther.
  let apart = 0;
  let past = 0;
  let short = 0;
  for (const [, sky] of SKIES) for (const dials of [{}, { size: 1.4, skinOut: 1000 }, { anvilWidth: 0.7, size: 0.8 }] as Partial<typeof HERO_TUNE>[]) {
    const s = stood(sky, {}, dials);
    const L = [...HERO_LENGTHS];
    Object.assign(HERO_TUNE, START, dials);
    HERO_SPAN.fill(0);
    heroSpan({ ...STAND, ...sky }, HERO_GROWN, head);
    // (The foot is kept as the card has it, a number of half the length.)
    if (!Object.is(Math.fround(HERO_SPAN[5]), s.reach[1]) || !Object.is(HERO_SPAN[6], s.reach[2])) apart++;
    Object.assign(HERO_TUNE, START);
    const y = { ...STAND, ...sky }.ceiling - 300;
    const along = (way: number, across: number): number => s.at(way * STAND.ax - across * STAND.az, y, way * STAND.az + across * STAND.ax).anvil;
    if (L[0] !== { ...STAND, ...sky }.ceiling + { ...STAND, ...sky }.over) apart++;
    for (const [way, across, rim] of [[1, 0, L[2]], [-1, 0, L[3]], [0, 1, L[1]], [0, -1, L[1]]]) {
      if (along(way * (rim + 50), across * (rim + 50)) !== 0) past++;
      if (!(along(way * rim * 0.7, across * rim * 0.7) > 0)) short++;
    }
  }
  ok(apart === 0 && past === 0 && short === 0, `its foot and top come from one rule, asked alone or with the storm (${apart} apart), and the lengths it tells the storm list are its anvil's own: none of it past them (${past}), cloud at seven tenths of each (${short} without)`);
}

// ------------------------------------------------------------------------------------------------ 12
{
  const t = srcText('cloudMarch.ts');
  // Every place the hero is worked, by what it is worked under: the layer's own mark and number (`heroIn`), or the lit sample's hand-over, which is nought but there.
  const calls = [...t.matchAll(/heroNodes\((R, Q, .*?)\)\)?;/g)].map((m) => m[1]);
  ok(calls.length === 2 && calls[0] === 'R, Q, t, heroIn(R, Q, hi, li), p, y, at.stepH' && calls[1].startsWith("R, Q, 'LC', onH, p, y") && t.includes('const onH = R.hero === undefined ? null : pk.w.greaterThan(0.5);'), `the hero is worked in ${calls.length} places of the march, the view's and the light's, each in its own storm layer alone`);
  ok(t.includes('hi.lessThan(-0.5).and(int(heroVec(Q, HERO_LAYER_AT).x.add(0.5)).equal(li))') && SL_MARK === -1 && stood().h[HERO_LAYER_AT].x === STAND.layer, 'that layer by the storm\'s mark our own anvil\'s egg is read by, and by the number the storm was stood with');
  ok([...t.matchAll(/heroMarkOf\(onH, /g)].length === 2 && t.includes('return on === null ? 0 : select(on, step.add(1), float(0));'), 'and the mark handed to the light steps, by the lit sample and by the bake, is nought in every other layer');
  ok(/\n {2}If\(on, \(\) => \{\n[\s\S]{0,900}heroPointOf\(HERO_NODE/.test(t), 'a layer without it works nothing of the hero and reads nothing: the rule stands inside the branch');
  // Its noise is read where its turn says, by the view and by the light alike, and nothing else of the cut goes by that place.
  const reads = [...t.matchAll(/cutValueNodes\(R, Q, (.*?), y, /g)].map((m) => m[1]);
  ok(reads.length === 2 && reads[0] === 't, true, li, noisePlaceOf(t, p, f.thr, hero)' && reads[1] === "'LC', false, li, noisePlaceOf('LC', p, f.thr, hero)" && /function noisePlaceOf\(t: string, p: Any, thr: Any, hero\?: HeroCut<Any>\): Any \{\n {2}if \(hero === undefined\) return p;\n {2}const leads = heroLeadsOf\(SHAPE_NODE, hero, thr\);\n {2}return p\.add\(vec3\(hero\.turnX\.mul\(leads\), 0, hero\.turnZ\.mul\(leads\)\)\)/.test(t), "the noise is read where the storm's turn says, by the view and by the light alike; a program with no hero reads it at the point itself");
  // Its program is counted apart by its name, and asks for the room of one picture and one sampler more than the bake's own.
  const fits = /export function heroFits\(\): boolean \{\n([\s\S]*?)\n\}/.exec(t)?.[1] ?? 'return true;';
  const heroFits = (pictures: number, samplers: number): boolean => new Function('MARCH_BINDINGS', 'GPU_LIMITS', fits)(MARCH_BINDINGS, { maxSampledTexturesPerShaderStage: pictures, maxSamplersPerShaderStage: samplers });
  ok(heroFits(16, 16) && heroFits(15, 12) && !heroFits(14, 16) && !heroFits(16, 11) && t.includes("chainMaterial(v.hero === true ? 'fx.gpu.clouds.march-hero' : 'fx.gpu.clouds.march')"), "a device held to the 16 pictures and samplers a stage every one binds draws the hero (its program with the bake binds 15 and 12), and the count of a march without one stays by its name");
  // The bands hold it whole, and are today's where none stands.
  const L = CL;
  const V = CL.CLOUD_LAYER_VEC4 * 4;
  const stack = new Float32Array(V * CL.CLOUD_LAYER_MAX);
  [[1100, 4100], [8500, 10000], [1100, 12040]].forEach(([a, b], i) => stack.set([a, b, 1, 0, 0, 0, 0, 1], i * V));
  const bands = (): string => { const o = new Float32Array(CL.CLOUD_BAND_FLOATS); const n = L.packBands(stack, 3, o); return `${n}: ${[...o.subarray(0, n * 4)].join(' ')}`; };
  L.BAND_HERO[0] = -1;
  const now = bands();
  L.BAND_HERO.set([2, 700, 12600]);
  const held = bands();
  L.BAND_HERO.set([1, 700, 12600]);
  const other = bands();
  // (Its foot and its top inside the layer's own heights move nothing.)
  L.BAND_HERO.set([2, 2000, 9000]);
  const within = bands();
  L.BAND_HERO.set([-1, 0, 0]);
  ok(now === '1: 1100 12040 0 0' && within === now && held === '1: 700 12600 0 0' && other === held, `the march's bands: with none stood the layers' own (${now}); with one, its own layer's from its foot to its top (${held})`);
}

// ------------------------------------------------------------------------------------------------ 13
{
  // Our own storms' moments under a sky of 11 km: the ceiling met at 0.12 of a life, raining out from 0.385 for 0.154 of it.
  const MOMENTS = [0.1197, 0.3846, 0.1538];
  /** Its own, in minutes: grown in the start's quarter of an hour, an hour of rain, and faded in another quarter. */
  const OWN = [15, 75, 90];
  const clock = (moments = MOMENTS, own = OWN): void => {
    HERO_AGE.set(moments, 1);
    HERO_AGE.set(own, 5);
  };
  /** A storm at an age of its own (a share, as the table counts it), at the game's own starts but for the skins. */
  const aged = (share: number, st: Partial<HeroStand> = {}, dials: Partial<typeof HERO_TUNE> = {}): { life: HeroLife; storm: Stood } => {
    Object.assign(HERO_TUNE, START, dials);
    clock();
    HERO_AGE[0] = share;
    const life = { ...HERO_GROWN };
    heroLifeInto({ ...STAND, ...st }, head, life);
    return { life, storm: stood(st, life, dials) };
  };
  const at = (minutes: number, own: number[]): number => {
    clock(MOMENTS, own);
    HERO_AGE[4] = minutes;
    heroShareInto();
    return HERO_AGE[0];
  };
  const pts = Array.from({ length: 12_000 }, () => [between(-9000, 9000), between(500, 12500), between(-9000, 9000)] as const);
  const H = (share: number, dials: Partial<typeof HERO_TUNE> = {}): Float64Array => Float64Array.from(pts, ((s) => (p) => s.at(...p).H)(aged(share, {}, dials).storm));
  const full = H(0.35);
  const stoodFull = stood();
  const amount = (a: Float64Array): number => a.reduce((t, v) => t + v, 0);
  // Its clock.
  {
    const [cs, g] = MOMENTS;
    const rim = cs + 0.4 * (g - cs);
    const shares = [0, 0.05, cs, 0.2, rim, 0.35, g, 0.45, 0.6, 1];
    /** Lives as the rains make them: the start's with an hour of rain, five minutes of it, thirteen hours, and two that share the dry between their rains. */
    const LIVES = [OWN, [15, 20, 35], [15, 795, 810], [15, 75, 82.5], [4, 9, 40]];
    let bad = 0;
    for (const own of LIVES) {
      const said = shares.map((share) => {
        clock(MOMENTS, own);
        HERO_AGE[0] = share;
        heroMinutesInto();
        const m = HERO_AGE[4];
        heroShareInto();
        if (!(Math.abs(HERO_AGE[0] - share) < 1e-12)) bad++;
        return m;
      });
      if (!said.every((m, i) => (i === 0 ? m === 0 : m > said[i - 1]))) bad++;
      // (Its top at the ceiling half way through its growing, its anvil at the rim as it is grown, raining out as its rain ends, and gone at its own moment.)
      [[cs, own[0] / 2], [rim, own[0]], [g, own[1]], [1, own[2]]].forEach(([share, m]) => {
        if (!(Math.abs(said[shares.indexOf(share)] - m) < 1e-9)) bad++;
      });
    }
    ok(bad === 0, `its clock is its rain's: over ${LIVES.length} lives its top is at the ceiling half way through its growing, it is full grown the minute the rain begins, rains out the minute that ends and is gone at its own; and a minute and its share are one another's`);
    // A storm of ours that would never meet its ceiling, or is born at it: a made one climbs all the same, and is grown at the same minute.
    const odd = [2, 0].map((never) => {
      clock([never, MOMENTS[1], MOMENTS[2]]);
      HERO_AGE[4] = 1;
      heroShareInto();
      const life = { ...HERO_GROWN };
      heroLifeInto(STAND, head, life);
      const low = life.lid;
      HERO_AGE[4] = OWN[0] + 1e-6;
      heroShareInto();
      heroLifeInto(STAND, head, life);
      return [low, Object.is(life.reveal, HERO_GROWN.reveal) ? 1 : 0];
    });
    ok(odd.every(([low, whole]) => low < 4000 && whole === 1), `where a storm of ours would never meet the ceiling, or is born at it, a made one still climbs (its top at ${odd.map((v) => (v[0] / 1000).toFixed(1)).join(' and ')} km a minute after its birth) and is full grown on its minute`);
  }
  // Its ends, and where its parts meet.
  {
    ok(amount(H(0)) === 0 && amount(H(1)) === 0 && amount(H(0.004)) < amount(full) * 0.001 && amount(H(0.996)) < amount(full) * 0.01, 'nothing of it is there at its birth or at its end, and next to nothing a minute on either side');
    const [cs, g, r] = MOMENTS;
    const spread = cs + 0.4 * (g - cs);
    let worst = 0;
    const sizes: Partial<typeof HERO_TUNE>[] = [{}, { size: 0.5 }, { size: 2 }, { baseWidth: 1.5 }];
    for (const dials of sizes) for (const m of [cs * 0.4, cs, spread, g, g + r * 0.5, g + r * 1.5]) {
      const [p, q] = [H(m - 1e-7, dials), H(m + 1e-7, dials)];
      for (let i = 0; i < p.length; i++) worst = Math.max(worst, Math.abs(p[i] - q[i]));
    }
    ok(worst < 1e-3, `its parts meet, at half and at twice its size and on a skirt half as wide again: a ten-millionth of a life either side of each of its six moments no place changes by more than ${worst.toExponential(1)}`);
    // Its column, over the climb and the spreading: the same share of the storm at every size, and it never narrows.
    const rounds = sizes.map((dials) => Array.from({ length: 200 }, (_, i) => aged((spread * i) / 200, {}, dials).life.round));
    const climb = Math.floor((200 * cs) / spread);
    ok(rounds.every((a) => a.every((v, i) => i === 0 || v >= a[i - 1])) && [0.5, 2].every((k, j) => rounds[j + 1].slice(0, climb).every((v, i) => Math.abs(v / (k * rounds[0][i]) - 1) < 1e-12)), `its column only widens, whatever its size, and is as large a share of a small storm as of a great one (${rounds.map((a) => (a[climb - 1] / 1000).toFixed(1)).join(', ')} km as its top nears the ceiling)`);
    // Its low skirt is the grown storm's own from the first, shown as far out as the column lets it, never drawn in: the same heaps in the same places.
    let apart = 0;
    let near = 0;
    let beyond = 0;
    for (const share of [cs * 0.5, cs * 0.8, cs + 1e-6]) {
      const young = aged(share);
      const R = young.life.round;
      for (const [x, y, z] of pts) {
        const d = Math.hypot(x, z);
        const now = young.storm.at(x, y, z).base;
        const grown = d < 1.15 * R || d > 2 * R ? stoodFull.at(x, y, z).base : 0;
        if (d < 1.15 * R && !Object.is(now, grown)) apart++;
        if (d < 1.15 * R && grown > 0) near++;
        if (d > 2 * R && now !== 0) apart++;
        if (d > 2 * R && grown > 0) beyond++;
      }
    }
    ok(apart === 0 && near > 200 && beyond > 200, `its low skirt while it climbs is the grown storm's own to the bit about its foot (${near} places), and none of it stands past twice the column's radius (where the grown one has it at ${beyond})`);
    const out = new Float32Array(HERO_VECS * 4);
    const grown = new Float32Array(HERO_VECS * 4);
    writeHero(STAND, HERO_GROWN, head, grown);
    const reach = [...HERO_REACH, ...HERO_LENGTHS];
    const same13 = [spread + 1e-9, 0.3, g].every((share) => {
      writeHero(STAND, aged(share).life, head, out);
      return out.every((v, i) => Object.is(v, grown[i])) && [...HERO_REACH, ...HERO_LENGTHS].every((v, i) => Object.is(v, reach[i]));
    });
    ok(same13, 'and between them, once its anvil has spread and until it rains out, every number written of it is the full-grown storm\'s, to the bit');
  }
  // No pop: its life beside itself a few seconds before, all the way through, with the skins the game starts at. What would show as a pop is a step that stays as large
  // however short the time it is taken over; so it is walked at one pace and at half of it, and the largest step must halve.
  {
    const skins = { skinIn: STARTS.skinIn, skinOut: STARTS.skinOut };
    const some = pts.slice(0, 5000);
    const S = (share: number): Float64Array => Float64Array.from(some, ((s) => (p) => s.at(...p).H)(aged(share, {}, skins).storm));
    const whole = amount(S(0.35));
    // (Five minutes of rain: through a longer one it is the grown storm to the bit, as above.)
    for (const own of [[15, 20, 35]]) {
      const walk = (by: number): { most: number; when: number; one: number; wrong: number; steps: number } => {
        const r = { most: 0, when: 0, one: 0, wrong: 0, steps: 0 };
        let was = S(0);
        for (let m = by; m <= own[2]; m += by, r.steps++) {
          const now = S(at(m, own));
          let d = 0;
          for (let i = 0; i < now.length; i++) {
            const v = Math.abs(now[i] - was[i]);
            d += v;
            r.one = Math.max(r.one, v);
          }
          if (d > r.most) [r.most, r.when] = [d, m];
          if (m < own[0] / 2 && amount(now) < amount(was)) r.wrong++;
          if (m > own[2] - 9 && amount(now) > amount(was)) r.wrong++;
          was = now;
        }
        return r;
      };
      const [slow, fine] = [walk(own[0] / 192), walk(own[0] / 384)];
      ok(slow.most < whole * 0.04 && slow.one < 0.75 && fine.most < slow.most * 0.6 && fine.one < slow.one * 0.7 && slow.wrong + fine.wrong === 0, `no pop in it, with ${own[1] - own[0]} minutes of rain: of ${slow.steps} steps of ${((own[0] / 192) * 60).toFixed(1)} seconds the largest is ${((100 * slow.most) / whole).toFixed(1)}% of the grown storm (minute ${slow.when.toFixed(1)}) and no place goes by more than ${slow.one.toFixed(2)} in one; at half the step ${((100 * fine.most) / whole).toFixed(1)}% and ${fine.one.toFixed(2)}; it only grows while it climbs and only thins while it lingers`);
    }
  }
  // Its reach, at every age: nothing of the storm past it, and it near the storm; and what the storm list is told.
  {
    let past = 0;
    let tried = 0;
    const slack = [0, 0, 0];
    const where = ['', '', ''];
    const said: string[] = [];
    for (const share of [0.02, 0.06, 0.1, 0.13, 0.17, 0.3, 0.4, 0.45, 0.5, 0.58, 0.7, 0.95]) for (const [name, st] of SKIES) {
      const { life, storm: s } = aged(share, st);
      const [r, foot, top] = s.reach;
      let [low, high, far] = [Infinity, -Infinity, 0];
      for (let i = 0; i < 6000; i++) {
        const t = between(0, 2 * Math.PI);
        const [d, w] = [r * Math.sqrt(rnd()), r * between(1, 4)];
        tried += 3;
        if (s.at(d * Math.cos(t), foot - between(0, 1500), d * Math.sin(t)).H !== 0 || s.at(d * Math.cos(t), top + between(0, 1500), d * Math.sin(t)).H !== 0) past++;
        const y = between(foot, top);
        if (s.at(w * Math.cos(t), y, w * Math.sin(t)).H !== 0) past++;
        if (s.at(d * Math.cos(t), y, d * Math.sin(t)).H > 0) [low, high, far] = [Math.min(low, y), Math.max(high, y), Math.max(far, d)];
      }
      [low - foot, top - high, r - far].forEach((v, k) => {
        if (v > slack[k]) [slack[k], where[k]] = [v, `${v.toFixed(0)} m ${['under', 'over', 'round'][k]} it (${name}, ${share})`];
      });
      if (st.base === undefined) said.push(`${share}: ${(r / 1000).toFixed(1)}`);
      // (The list is told the anvil no farther out than it has spread, and none before there is one.)
      const [lid, across] = HERO_LENGTHS;
      if (!(lid <= STAND.ceiling + STAND.over) || (life.reveal === 0) !== (across === 0)) past++;
    }
    ok(past === 0, `at twelve ages under three skies nothing of it is past the circle, under the foot or over the top it says (${tried} places), and it grows with the storm (km round its core by the share of its life: ${said.join(', ')})`);
    ok(slack[0] < 1500 && slack[1] < 1500 && slack[2] < 3000, `and those are near it, at most ${where.join(', ')}`);
  }
}
console.log(`\ncloudHero: ${checks} checks passed`);
