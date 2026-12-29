// A made storm's field (`cloudHeroField.ts`): the whole storm written ahead into one picture, held to the rule it is written from (`heroPointOf`), without a card.
//   1. The storm that ships, read from its field as the card's sampler reads it, stands where the rule has it: grown and through its life.
//   2. The reader: at the field's own points the rule to half a byte, nought in the outermost and everywhere outside, wherever the storm stands and whichever way its
//      wind blows; the noise's place goes round the storm's middle by the turn and the bands, and stands where the anvil is the larger; the cloud over a point within
//      some tens of metres.
//   3. Its key: whatever a slider, the storm's life or its sky does to the picture is in the key, and nothing that does not touch the picture is.
//   4. Its clock: whole at once the first time, at a slider, at a jump; a round in parts while the storm lives, each row once, its numbers held; nothing once grown.
//   5. Its compute: the same text built twice, one read of one picture a piece, one write of four bytes.
//   6. Its place: after the clouds' map and before the light bake; let go of with the storm's programs.
//
// Run: node tools/swg/tests/cloudHeroField.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { HERO_AGE, HERO_AT, HERO_GROWN, HERO_NUM, HERO_RANGE, HERO_SPAN, HERO_START, HERO_TUNE, HERO_VECS, heroHeadOf, heroLanesOf, heroLifeInto, heroPointOf, heroReadNum, heroRowsOf, heroShareInto, heroSpan, newHeroPoint, writeHero, type HeroDial, type HeroLife, type HeroStand } from '../../../src/sky/clouds/cloudHero.ts';
import { FIELD_MEGABYTES, FIELD_N, FIELD_NOW, FIELD_NUMBERS, FIELD_READ, FIELD_ROUND, FieldClock, fieldGivenInto, fieldNumbersInto, fieldPlaceOf, fieldReadOf, fieldTurnOf, type FieldCut, type FieldTurn } from '../../../src/sky/clouds/cloudHeroField.ts';
import { fieldTwin, type FieldTwin } from './heroFieldTwin.ts';

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
let seed = 11;
const rnd = (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const between = (a: number, b: number): number => a + (b - a) * rnd();
const keep = (_n: string, v: number): number => v;

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const file = new Uint8Array(readFileSync(join(ROOT, 'public', 'clouds', 'storms', 'large-storm.hero')));
const { head, from } = heroHeadOf(file);
const block = new Uint8Array(gunzipSync(file.subarray(from)));
const rows = heroLanesOf(heroRowsOf(head));
const read = heroReadNum(block, head.block);
/** A stand on a sky of 13 km, as Dantooine's. */
const STAND: HeroStand = { layer: 1, x: 5200.5, z: -18_300.25, base: 1200, ceiling: 13_000, over: 1100, ax: 0.8, az: 0.6, seed: 0.31, cut: 0.42, scale: 1 };

interface Stood {
  stand: HeroStand;
  life: HeroLife;
  twin: FieldTwin;
  /** By the rule and by the field, at a place from the core. */
  rule: (x: number, y: number, z: number) => ReturnType<typeof newHeroPoint>;
  field: (x: number, y: number, z: number) => FieldCut<number>;
  /** The ends of the grown storm's box, up. */
  foot: number;
  top: number;
}
const numbers = new Float32Array(HERO_VECS * 4);
const newFieldCut = (): FieldCut<number> => ({ H: 0, above: 0, turns: 1, lid: 0, cut: 1, carve: 0, wispy: 0, density: 1 });
/** The storm at `minutes` of its life (a rain of an hour between its growing and its fading; null: grown), its numbers and its field's laid as a frame lays them. */
function stood(minutes: number | null, on: Partial<HeroStand> = {}): Stood {
  const stand = { ...STAND, ...on };
  const life: HeroLife = { ...HERO_GROWN };
  if (minutes !== null) {
    HERO_AGE.set([0, 0.12, 0.385, 0.154, minutes, 25, 85, 110]);
    heroShareInto();
    heroLifeInto(stand, head, life);
  }
  writeHero(stand, life, head, numbers);
  const h = heroLanesOf(numbers.slice());
  fieldNumbersInto(stand, head, numbers);
  const r = heroLanesOf(FIELD_READ.slice());
  const twin = fieldTwin(head, block);
  const p = newHeroPoint();
  const q = newFieldCut();
  heroSpan(stand, HERO_GROWN, head);
  return {
    stand,
    life,
    twin,
    rule: (x, y, z) => heroPointOf(HERO_NUM, keep, stand.x + x, y, stand.z + z, h, rows, read, p),
    field: (x, y, z) => {
      fieldReadOf(HERO_NUM, keep, x, y, z, r, twin.read, q);
      return q;
    },
    foot: HERO_SPAN[5],
    top: HERO_SPAN[6],
  };
}
const share = (a: number[], s: number): number => {
  const b = [...a].sort((x, y) => x - y);
  return b[Math.min(b.length - 1, Math.floor(s * b.length))];
};
/** A place in the grown storm's box, from its core along its wind, across it and up between two heights, as x, y, z. */
const place = (S: Stood, y0 = S.foot, y1 = S.top): [number, number, number] => {
  const along = between(-15_700, 28_400);
  const across = between(-15_700, 15_700);
  return [along * S.stand.ax - across * S.stand.az, between(y0, y1), along * S.stand.az + across * S.stand.ax];
};

// ------------------------------------------------------------------------------------------------ 1
/**
 * How far the field's skin stands off the rule's (metres), at `n` places picked over the skin's whole depth (H between a tenth and nine tenths by the rule): what is
 * off in H, over how steeply the rule's H goes there. Between two heights, and two ways off from the core. Null where so little of the storm stands there that no place
 * is found.
 */
function skinOff(S: Stood, n: number, y0 = S.foot, y1 = S.top, r0 = 0, r1 = Infinity): { half: number; most: number } | null {
  const off: number[] = [];
  for (let tries = 0; off.length < n; tries++) {
    if (tries > 1e6) {
      if (off.length < 200) return null;
      break;
    }
    const [x, y, z] = place(S, y0, y1);
    const far = Math.hypot(x, z);
    if (far < r0 || far > r1) continue;
    const H = S.rule(x, y, z).H;
    if (!(H > 0.1 && H < 0.9)) continue;
    const d = (a: number, b: number, c: number): number => (S.rule(x + a, y + b, z + c).H - S.rule(x - a, y - b, z - c).H) / 24;
    const steep = Math.hypot(d(12, 0, 0), d(0, 12, 0), d(0, 0, 12));
    if (steep > 1e-6) off.push(Math.abs(S.field(x, y, z).H - H) / steep);
  }
  return { half: share(off, 0.5), most: share(off, 0.95) };
}
{
  ok(FIELD_N.along % 8 === 0 && FIELD_N.across % 8 === 0 && Math.abs(FIELD_MEGABYTES - 29.7) < 0.1, `the field is ${FIELD_N.along} by ${FIELD_N.across} by ${FIELD_N.up} points, ${FIELD_MEGABYTES.toFixed(1)} MB`);
  // Under 6 and 33 m, and 9 and 65 m in the lowest 300. At minute 2 only the first small heaps of the low base stand, all of them thin: 9 and 65 there, which only points
  // half as far apart, eight times as many of them, would better.
  const ages: [string, number | null, number, number][] = [['full grown', null, 6, 33], ['at minute 2', 2, 9, 65], ['at minute 8', 8, 6, 33], ['at minute 13', 13, 6, 33], ['at minute 16', 16, 6, 33], ['at minute 20', 20, 6, 33], ['at minute 88', 88, 6, 33], ['at minute 95', 95, 6, 33]];
  for (const [words, minutes, half, most] of ages) {
    const S = stood(minutes);
    const all = skinOff(S, 3000)!;
    const low = skinOff(S, 1200, S.foot, S.foot + 300);
    ok(all.half < half && all.most < most && (low === null || (low.half < 9 && low.most < 65)), `${words} half of its skin moves ${all.half.toFixed(1)} m and 95 of 100 places under ${all.most.toFixed(1)}; ${low === null ? 'nothing of it stands in the lowest 300 m' : `in the lowest 300 m ${low.half.toFixed(1)} and ${low.most.toFixed(1)}`}`);
  }
  const S = stood(null);
  // The anvil alone, past the tower and the base, whose rim runs out in horns a few of its own points wide: points laid beside those round them off (half of the skin
  // some 11 m off and 95 of 100 under 57, at points no farther apart), so out there the field's lie on them.
  {
    const rim = [skinOff(S, 2000, 10_800, 13_200, 10_800, 14_000)!, skinOff(S, 2000, 10_800, 13_200, 14_000, 28_500)!];
    ok(rim.every((q) => q.half < 5 && q.most < 33), `past the tower and the low base, where the anvil hangs alone, its rim is as sharp as the rest: half of it moves ${rim.map((q) => q.half.toFixed(1)).join(' and ')} m and 95 of 100 places under ${rim.map((q) => q.most.toFixed(1)).join(' and ')} (nearer than 14 km from its middle, and farther)`);
    const box = FIELD_NOW.slice(HERO_VECS * 4);
    const { lo, step, points } = head.pieces.anvil;
    const long = HERO_TUNE.size * HERO_TUNE.anvilWidth;
    // (Every point of the anvil's own out there, up the wind, down it and to both sides: a whole number of the field's from its ends.)
    const own = [[box[0], box[1], lo[0] * HERO_GROWN.up * long, step * HERO_GROWN.up * long], [box[0] + box[3] * box[1] + (box[8] - box[3]) * box[2] + (FIELD_N.along - 1 - box[8]) * box[11], box[11] * 2, (lo[0] + (points[0] - 1) * step) * HERO_GROWN.down * long, step * HERO_GROWN.down * long], [box[4], box[5], lo[1] * long, step * long]];
    ok(own.every(([at, by, end, apart]) => Math.abs(at - end) < 0.05 && Math.abs(by - apart) < 1e-3), `there its points are the grown anvil's own (${own.map((q) => q[3].toFixed(0)).join(', ')} m apart up the wind, down it and across), and halfway between two of those down the wind`);
  }
  // Closed where the rule has it closed: a sheet held as finished would lose a quarter of these places at the anvil's rim, and the sky would show through it.
  for (const [words, y0, y1, r0, r1] of [['the anvil beyond the tower', 10_800, 13_200, 10_800, 26_000], ['the low base', 1000, 3400, 0, 15_000]] as [string, number, number, number, number][]) {
    let rule = 0;
    let field = 0;
    for (let i = 0; i < 40_000; i++) {
      const a = between(0, 2 * Math.PI);
      const r = Math.sqrt(between(r0 * r0, r1 * r1));
      const [x, y, z] = [r * Math.cos(a), between(y0, y1), r * Math.sin(a)];
      if (S.rule(x, y, z).H > 0.99) rule++;
      if (S.field(x, y, z).H > 0.99) field++;
    }
    ok(rule > 1000 && Math.abs(field / rule - 1) < 0.05, `${words} is closed at ${field} places where the rule closes ${rule}`);
  }
}

// ------------------------------------------------------------------------------------------------ 2
{
  let worst = 0;
  let edge = 0;
  let outside = 0;
  let turnOff = 0;
  let turned = 0;
  let given = 0;
  let ties = 0;
  let both = 0;
  let flipped = 0;
  const over: number[] = [];
  const skies: Partial<HeroStand>[] = [{}, { ax: -0.28, az: 0.96, seed: 0.7 }, { ceiling: 8000, over: 600, base: 700, ax: 0, az: -1 }, { scale: 0.6, ceiling: 9000, x: 0, z: 0 }];
  for (const [n, on] of skies.entries()) {
    Object.assign(HERO_TUNE, HERO_START, { banding: 9, turn: n * 35, leanDownwind: n === 1 ? 0 : 1 });
    const S = stood(null, on);
    const life = { ...HERO_GROWN, hours: 0.37 };
    // (The turn moves with the storm's hours, which the numbers just laid had none of: laid again with some.)
    writeHero(S.stand, life, head, numbers);
    const h = heroLanesOf(numbers.slice());
    fieldNumbersInto(S.stand, head, numbers);
    const r = heroLanesOf(FIELD_READ.slice());
    const box = heroLanesOf(FIELD_NOW.slice()).slice(HERO_VECS);
    const p = newHeroPoint();
    const q = newFieldCut();
    const turn: FieldTurn<number> = { turnX: 0, turnZ: 0 };
    const at = { along: 0, across: 0, y: 0 };
    const own = (k: keyof typeof HERO_AT): number => numbers[HERO_AT[k]];
    const rounded: typeof S.twin.read = (u, v, w) => {
      const f = S.twin.read(u, v, w);
      return { x: f.x * (1 - 1e-6), y: f.y, z: f.z * (1 - 1e-6), w: f.w };
    };
    fieldGivenInto(r, q);
    if (q.lid !== own('lid') || q.cut !== own('cut') || q.carve !== own('carving') || q.wispy !== own('wispy') || q.density !== own('density') || r[5].z !== own('layer') || r[6].x !== own('foot') || r[6].y !== own('top')) given++;
    const reach = HERO_NUM.max(box[0].x * -1, 0);
    // At the field's own points.
    for (let i = 0; i < 4000; i++) {
      const [a, b, c] = [Math.floor(rnd() * FIELD_N.along), Math.floor(rnd() * FIELD_N.across), Math.floor(rnd() * FIELD_N.up)];
      fieldPlaceOf(HERO_NUM, a, b, c, box, at);
      const { along, across, y } = at;
      const [x, z] = [along * S.stand.ax - across * S.stand.az, along * S.stand.az + across * S.stand.ax];
      const H = heroPointOf(HERO_NUM, keep, S.stand.x + x, y, S.stand.z + z, h, rows, read, p).H;
      fieldReadOf(HERO_NUM, keep, x, y, z, r, S.twin.read, q);
      const rim = a === 0 || b === 0 || c === 0 || a === FIELD_N.along - 1 || b === FIELD_N.across - 1 || c === FIELD_N.up - 1;
      if (rim) edge = Math.max(edge, q.H);
      else worst = Math.max(worst, Math.abs(q.H - H));
    }
    // Between them: the turn, the cloud over a point, and nothing outside.
    for (let i = 0; i < 6000; i++) {
      const [x, y, z] = place(S);
      heroPointOf(HERO_NUM, keep, S.stand.x + x, y, S.stand.z + z, h, rows, read, p);
      fieldReadOf(HERO_NUM, keep, x, y, z, r, S.twin.read, q);
      if (p.H > 0.05) {
        over.push(Math.abs(q.above - p.above));
        // (Where the anvil and the tower are near one another either may be the larger between the points.)
        if (p.anvil > Math.max(p.tower, p.base) !== q.turns < 0.5) ties++;
        // (A card's smoothing may give a whole share back a rounding short of one, and deep in the storm the tower and the anvil are both whole.)
        const turns = q.turns;
        fieldReadOf(HERO_NUM, keep, x, y, z, r, rounded, q);
        if (p.tower === 1 && p.anvil === 1) both++;
        if (q.turns !== turns) flipped++;
        // Carried round the middle by twice the slow turn and the bands at that height, from x toward z: worked again from the storm's numbers.
        const angle = 2 * (own('slow') + own('band') * (y * own('up') + own('towerUp')));
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        fieldTurnOf(HERO_NUM, keep, x, y, z, r, turn);
        turned++;
        turnOff = Math.max(turnOff, Math.hypot(x + turn.turnX - (x * c + z * s), z + turn.turnZ - (z * c - x * s)));
      }
      const beyond: [number, number, number][] = [[x, S.foot - between(0, 900), z], [x, S.top + between(0, 4000), z], [x + (rnd() < 0.5 ? 3 : -3) * reach * 1.9, y, z], [x, y, z + (rnd() < 0.5 ? 3 : -3) * reach * 1.9]];
      for (const [bx, by, bz] of beyond) {
        fieldReadOf(HERO_NUM, keep, bx, by, bz, r, S.twin.read, q);
        if (q.H !== 0) outside++;
      }
    }
  }
  Object.assign(HERO_TUNE, HERO_START);
  // (Half a byte of the thickness, and the anvil and the base are whole from half of it on.)
  ok(worst < 0.5 / 255 / Math.min(head.pieces.anvil.whole as number, head.pieces.base.whole as number) + 1e-4, `at the field's own points it is the rule to ${worst.toFixed(4)}, a rounded byte, on four skies and winds`);
  ok(edge < 1e-4 && outside === 0, `its outermost points are nought (${edge.toExponential(0)} at a place a rounding inside of one), and so is everything under it, over it and beside it`);
  ok(turned > 3000 && turnOff < 1 && ties < turned * 0.02, `the place the noise is read at goes round the storm's middle by its turn and its bands, to ${turnOff.toFixed(3)} m at ${turned} places of the storm, and it stands where the rule has the anvil the larger (but at ${ties} of them, where the two are near alike)`);
  ok(both > 30 && flipped === 0, `and a rounding in the card's smoothed read changes nothing of that at any place, not at the ${both} where the tower and the anvil are both whole (${flipped} changed)`);
  ok(share(over, 0.5) < 60 && share(over, 0.95) < 500, `the storm's own cloud over a point is the rule's to ${share(over, 0.5).toFixed(0)} m at half the places and ${share(over, 0.95).toFixed(0)} at 95 of 100`);
  ok(given === 0, 'what it hands the cut whole, its layer and its foot and top are the rule\'s own numbers');
}

// ------------------------------------------------------------------------------------------------ 3
{
  const places = Array.from({ length: 500 }, (): [number, number, number] => [1 + Math.floor(rnd() * (FIELD_N.along - 2)), 1 + Math.floor(rnd() * (FIELD_N.across - 2)), 1 + Math.floor(rnd() * (FIELD_N.up - 2))]);
  const picture = (minutes: number | null, on: Partial<HeroStand> = {}): { key: Float32Array; told: number[] } => {
    const S = stood(minutes, on);
    const told: number[] = [];
    const key = FIELD_NOW.slice();
    for (const [i, j, k] of places) {
      const p = S.twin.point(i, j, k);
      told.push(p.tower, p.anvil, p.base, p.over);
    }
    return { key, told };
  };
  const alike = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => Array.from(a).every((v, i) => v === b[i]);
  const was = picture(null);
  const touching: string[] = [];
  const still: string[] = [];
  let missed = 0;
  for (const dial of Object.keys(HERO_RANGE) as HeroDial[]) {
    const [lo, hi, by] = HERO_RANGE[dial];
    HERO_TUNE[dial] = HERO_START[dial] + by * 2 <= hi ? HERO_START[dial] + by * (dial === 'leanDownwind' || dial === 'weather' ? 1 : 2) : Math.max(lo, HERO_START[dial] - by);
    const now = picture(null);
    HERO_TUNE[dial] = HERO_START[dial];
    const key = !alike(now.key, was.key);
    if (!alike(now.told, was.told)) {
      touching.push(dial);
      if (!key) missed++;
    } else if (!key) still.push(dial);
  }
  ok(missed === 0 && touching.length >= 9, `every slider that moves the picture moves the key: ${touching.join(', ')}`);
  ok(['fill', 'carving', 'wispy', 'density', 'turns', 'banding', 'weather', 'rainAside'].every((d) => still.includes(d)), `and these move neither: ${still.join(', ')}`);
  const moved = picture(null, { x: -40_000, z: 7000, ax: 0.8, az: 0.6, cut: 0.2, layer: 3 });
  ok(alike(moved.key, was.key), 'nor does the storm\'s place, its cut or its layer');
  const wind = picture(null, { ax: 0, az: 1 });
  ok(Array.from(wind.key).every((v, i) => Math.abs(v - was.key[i]) <= 1e-6 * Math.abs(v)), 'nor the way its wind blows, but for the last figure');
  ok([{ base: 1300 }, { ceiling: 12_000 }, { over: 900 }, { scale: 0.9 }].every((on) => !alike(picture(null, on).key, was.key)), 'and its sky and its scale do move it');
  const key = (m: number): Float32Array => {
    stood(m);
    return FIELD_NOW.slice();
  };
  ok(alike(key(30), key(84)) && alike(key(30), was.key), 'a grown storm\'s key stands still to the bit, from minute 30 to 84');
  ok([1, 4, 9, 14, 18, 23, 86, 90, 100, 108].every((m) => !alike(key(m), key(m + 0.02))), 'and a growing or a fading one\'s moves within a second or two');
}

// ------------------------------------------------------------------------------------------------ 4
{
  /** The clock run over `seconds` of frames `dt` long from `minutes` of the storm's life on, that life going `fast` times as fast as it does. */
  const run = (c: FieldClock, minutes: number, seconds: number, dt: number, fast = 1): { rows: number[]; calls: { from: number; rows: number }[]; held: boolean } => {
    const rows = new Array<number>(FIELD_N.up).fill(0);
    const calls: { from: number; rows: number }[] = [];
    let held = true;
    let numbersAt: number[] = [];
    for (let t = 0; t < seconds; t += dt) {
      stood(minutes + (t * fast) / 60);
      c.dt[0] = dt;
      c.step();
      if (c.rows === 0) continue;
      if (c.from > 0 && !c.numbers.every((v, i) => v === numbersAt[i])) held = false;
      if (c.from === 0) numbersAt = [...c.numbers];
      calls.push({ from: c.from, rows: c.rows });
      for (let k = 0; k < c.rows; k++) rows[c.from + k]++;
    }
    return { rows, calls, held };
  };
  const c = new FieldClock();
  stood(null);
  c.dt[0] = 0.016;
  c.step();
  ok(c.rows === FIELD_N.up && c.from === 0 && c.written && c.wholes === 1 && c.numbers.every((v, i) => v === FIELD_NOW[i]) && c.numbers.length === FIELD_NUMBERS, 'the first frame of it writes the whole');
  const grown = run(c, 40, 2, 1 / 60);
  ok(grown.calls.length === 0, 'a grown storm writes nothing');
  HERO_TUNE.anvilWidth *= 1.1;
  const slid = run(c, 40, 0.1, 1 / 60);
  HERO_TUNE.anvilWidth = HERO_START.anvilWidth;
  ok(slid.calls.length === 1 && slid.calls[0].rows === FIELD_N.up, 'a slider moved writes the whole in that frame, and once');
  run(c, 40, 0.1, 1 / 60);
  // (By a slider's least step, from where it starts: the smallest move a hand can make.)
  const slow: string[] = [];
  for (const dial of ['tower', 'anvil', 'base', 'size', 'anvilWidth', 'baseWidth', 'skinOut', 'skinIn', 'turn', 'leanDownwind'] as HeroDial[]) {
    const [, hi, by] = HERO_RANGE[dial];
    const before = c.wholes;
    HERO_TUNE[dial] += HERO_START[dial] + by <= hi ? by : -by;
    run(c, 40, 0.01, 1 / 60);
    if (c.wholes !== before + 1) slow.push(dial);
    HERO_TUNE[dial] = HERO_START[dial];
    run(c, 40, 0.01, 1 / 60);
  }
  ok(slow.length === 0, `the least step of each slider that moves the picture writes the whole in its frame${slow.length ? `; not so: ${slow.join(', ')}` : ''}`);
  // A sky whose storms' height eases by a metre a second: into the rounds, as life's own moving.
  {
    const before = [c.wholes, c.rounds];
    const ceiling = STAND.ceiling;
    for (let i = 0; i < 300; i++) {
      STAND.ceiling = ceiling + i / 60;
      stood(40);
      c.step();
    }
    STAND.ceiling = ceiling;
    ok(c.wholes === before[0] && c.rounds - before[1] >= 9, `a sky whose storms' height eases by a metre a second is followed in parts (${c.rounds - before[1]} rounds in five seconds)`);
    run(c, 40, 1.2, 1 / 60);
  }
  const jumped = run(c, 14, 0.01, 1 / 60);
  ok(jumped.calls.length === 1 && jumped.calls[0].rows === FIELD_N.up, 'and so does an age that jumps');
  for (const [words, dt] of [['144', 1 / 144], ['60', 1 / 60], ['20', 1 / 20]] as const) {
    const d = new FieldClock();
    run(d, 16, dt / 2, dt);
    const lived = run(d, 16, 10, dt);
    const [least, most] = [Math.min(...lived.rows), Math.max(...lived.rows)];
    const largest = Math.max(...lived.calls.map((q) => q.rows));
    ok(d.wholes === 1 && lived.held && most - least <= 1 && Math.abs(least - 10 / FIELD_ROUND) <= 2 && largest <= Math.ceil((dt * FIELD_N.up) / FIELD_ROUND), `at ${words} pictures a second a storm spreading its anvil is written in parts, ${least} rounds in ten seconds, no more than ${largest} rows a frame, each row once a round and by the numbers its round began with`);
  }
  // A life run faster than a round in parts could follow.
  const d = new FieldClock();
  run(d, 16, 0.001, 1 / 60);
  const quick = run(d, 16, 3, 1 / 60, 60);
  ok(d.wholes > 10 && quick.calls.some((q) => q.rows === FIELD_N.up), `a life run sixty times as fast is written whole every few frames (${d.wholes} times in three seconds)`);
  const last = new FieldClock();
  run(last, 24.9, 12, 1 / 60);
  stood(null);
  ok(last.numbers.every((v, i) => v === FIELD_NOW[i]), 'and once it is grown what was written last is the grown storm, to the bit');
}

// ------------------------------------------------------------------------------------------------ 5
{
  const { computeOf } = await import('./wgslBuild.ts');
  register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
  const load = async (p: string): Promise<any> => await import(pathToFileURL(join(ROOT, 'src', p)).href); // eslint-disable-line @typescript-eslint/no-explicit-any
  const M = await load('sky/clouds/cloudMarch.ts');
  const { HeroField } = await load('sky/clouds/cloudHeroFieldGpu.ts');
  const { cloudFailures, computeName, heroFailures } = await load('core/gpu/bindingCensus.ts');
  const shape = new THREE.Data3DTexture(new Uint8Array(8), 2, 2, 2);
  shape.format = THREE.RedFormat;
  shape.minFilter = shape.magFilter = THREE.LinearFilter;
  let node: unknown = null;
  const field = new HeroField((out: unknown) => (node = M.heroFieldCompute(out, shape)));
  const one = computeOf(node);
  const two = computeOf(node);
  const count = (t: string | RegExp): number => one.split(t).length - 1;
  ok(two === one && one.includes('@workgroup_size( 8, 8, 1 )'), `its compute is built twice to the same text (${one.length} letters), eight by eight points a group`);
  ok(count('textureSampleLevel(') === 3 && count('textureStore(') === 1 && /texture_storage_3d<\s*rgba8unorm\s*,\s*write\s*>/.test(one), 'it reads the shape once a piece and writes four bytes once');
  ok(count(/\b(?:sin|cos)\s*\(/) === 0, 'and works nothing of how the noise turns, which its readers do');
  const row = { program: computeName([node]), failed: true, at: [], stage: 'compute' };
  ok(heroFailures([row]).length === 1 && cloudFailures([row]).length === 0, `refused by a card, it sets the storm alone down (${row.program})`);
  const sent: number[][] = [];
  const card = { compute: (_n: unknown, size: number[]) => sent.push([...size]), compileComputeAsync: () => Promise.resolve() };
  stood(null);
  field.frame(card);
  ok(sent.length === 0 && !field.clock.written, 'nothing is dispatched before it has landed');
  await field.compile(card);
  field.frame(card);
  ok(field.clock.written && sent.length === 1 && sent[0].join() === [FIELD_N.along / 8, FIELD_N.across / 8, FIELD_N.up].join(), `and its first frame after that writes the whole (${sent[0].join(' by ')} groups) and may be read`);
  field.dispose();
  const lost = new HeroField((out: unknown) => M.heroFieldCompute(out, shape));
  const why = await lost.compile({ compileComputeAsync: () => Promise.reject(new Error('refused')) }).then(
    () => 'made',
    (err: Error) => err.message,
  );
  lost.frame(card);
  ok(why === 'refused' && !lost.landed && sent.length === 1, 'and one whose compute could not be made is never dispatched');
  lost.dispose();
}

// ------------------------------------------------------------------------------------------------ 6
{
  const march = readFileSync(join(ROOT, 'src', 'sky', 'clouds', 'cloudMarch.ts'), 'utf8').replaceAll('\r\n', '\n');
  const at = (t: string): number => march.indexOf(t);
  const [map, field, bake] = [at('    CLOUD_FACE.frame?.(ctx.camera);'), at('      hero.field.frame(r);'), at('    this.bakeValid = this.bakeKey > 0 && this.bakeStep(ctx);')];
  ok(map > 0 && field > map && bake > field, 'the frame writes it after the clouds\' map and before the light bake');
  ok(march.includes('if (s.field !== kept) s.field.dispose();') && march.includes('this.dropHero(was, was.shape !== next.shape, next.field);'), 'it is let go of with the storm\'s last set of programs, and handed on from one set to the next');
  ok(march.includes("if (!field.landed && this.heroNext === made) this.heroDown('the program that writes its field could not be made');"), 'and a storm whose field nobody can write is set down, our own in its place');
}

console.log(`\ncloudHeroField: ${checks} checks passed`);
process.exit(0);
