// Which big storms the weather brings (`cloudHeroBorn.ts`): the rule alone, over the game's own schedules.
//   1. Two fresh processes that come to a world at different hours find the same storms to the bit, over 500 hours of every world that has them.
//   2. Which worlds, and how often: rain falls where the world's own table says (`rainByLevel`), the hours the slider says are those counted over another year, and a
//      world where it never rains has none.
//   3. A year of every world, step by step: no rain without its storm grown as it begins, none that fades before its rain ends, none born late, never two at once.
//   4. Within 60 km of the world's middle, seldom near it. Where the world's clear day is hazy it is the same storm at the same hour and on the same side, up to half as
//      far off, and never nearer than that.
//   5. A higher chance keeps every storm a lower one brought.
//   6. Rains without an end bring none, wherever they are looked at from.
//
// Run: node tools/swg/tests/cloudHeroBorn.test.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { climateFor, levelAtStep, rainByLevel, seedOf, STEP_SECONDS, type FamilyRows } from '../../../src/world/weatherSchedule.ts';
import { BIG_CHANCE, BIG_FADES, BIG_FAR, BIG_GROWS, BIG_RAIN_MOST, bigStormAfter, bigStormBefore, bigStormFar, bigStormHours, bigStormsBetween, type BigStormRule } from '../../../src/sky/clouds/cloudHeroBorn.ts';
import { CLOUD_CLIMATES, cloudStartFor } from '../../../src/sky/clouds/cloudClimate.ts';
import { HERO_TUNE } from '../../../src/sky/clouds/cloudHero.ts';
import { rainsOn } from './worldRains.ts';

const H = 3600;
const NOW = Date.UTC(2026, 11, 24, 12) / 1000;
const YEAR = 8760;
const WORLDS = Object.keys(CLOUD_CLIMATES);
const ruleOf = (id: string, chance = BIG_CHANCE, clearKm = 240): BigStormRule => ({ seed: seedOf(id), weights: climateFor(id, 5), rains: rainsOn(id), chance, far: bigStormFar(clearKm) });
/** A list of storms as the bits of its numbers. */
const bits = (list: readonly object[]): string[] => list.map((s) => Object.values(s).map((v) => Buffer.from(new Float64Array([v as number]).buffer).toString('hex')).join(' '));

/** A browser that comes to a world at a moment and stays to the end: it asks for its first day, then a stretch at a time, as wide as it likes. */
const stay = (r: BigStormRule, joined: number, until: number, stretch: number): string[] => {
  const out: string[] = [];
  for (let from = joined; from < until; from += stretch) out.push(...bits(bigStormsBetween(r, from, Math.min(until, from + stretch))));
  return out;
};
if (process.argv[2] === 'stay') {
  const [joined, stretch] = [NOW + Number(process.argv[3]) * H, Number(process.argv[4]) * H];
  // (A player's own look moves nothing of it.)
  HERO_TUNE.grows = Number(process.argv[5]);
  HERO_TUNE.fades = 2 * Number(process.argv[5]);
  const told: Record<string, string[]> = {};
  for (const id of WORLDS) for (const c of [undefined, 0.4]) told[`${id} ${c ?? 'its own'}`] = stay(ruleOf(id, c), joined, NOW + 500 * H, stretch);
  process.stdout.write(JSON.stringify(told));
  process.exit(0);
}

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

// ------------------------------------------------------------------------------------------------ 1
{
  const self = fileURLToPath(import.meta.url);
  const come = (...a: number[]): Record<string, string[]> => JSON.parse(execFileSync(process.execPath, ['--no-warnings', self, 'stay', ...a.map(String)], { maxBuffer: 1 << 26 }).toString()) as Record<string, string[]>;
  const first = come(0, 36, 15);
  const later = come(211.37, 7.3, 44);
  let same = 0;
  let own = 0;
  const off: string[] = [];
  for (const [world, all] of Object.entries(first)) {
    const seen = later[world];
    const rest = all.filter((s) => Buffer.from(s.split(' ')[2], 'hex').readDoubleLE() >= NOW + 211.37 * H);
    if (rest.join('|') !== seen.join('|')) off.push(world);
    same += seen.length;
    if (world.endsWith('its own')) own += all.length;
  }
  ok(off.length === 0 && same > 800 && own > 1000, `two browsers in fresh processes, one there for 500 hours and one that came 211 hours later, asked in other stretches and with sliders of their own for how long a storm grows and fades, find the same storms to the bit on all ${WORLDS.length} worlds (${same} of them compared, at each world's own chance and at a chance of 0.4; ${own} at their own in the 500 hours)${off.length ? ` (not on ${off.join(', ')})` : ''}`);
  // And whatever hour one comes at, down to the minute a storm is alive.
  let asked = 0;
  let wrong = 0;
  for (const id of ['dantooine', 'dathomir', 'endor']) {
    const r = ruleOf(id, 0.6);
    const all = bigStormsBetween(r, NOW - 12 * H, NOW + 224 * H);
    for (let j = 0; j < 200; j += 0.77) {
      const at = NOW + j * H;
      const mine = bigStormsBetween(r, at - 6 * H, at + 24 * H);
      const theirs = all.filter((s) => s.born >= at - 6 * H && s.born < at + 24 * H);
      asked++;
      if (bits(mine).join('|') !== bits(theirs).join('|')) wrong++;
      const before = bigStormBefore(r, at);
      const after = bigStormAfter(r, at);
      const b = all.filter((s) => s.born <= at).pop();
      const a = all.find((s) => s.born > at);
      if ((b !== undefined && before?.born !== b.born) || (a !== undefined && after?.born !== a.born)) wrong++;
    }
  }
  ok(wrong === 0, `and come to at ${asked} other moments, each world tells the same storms round it, the same last one and the same next one`);
}

// ------------------------------------------------------------------------------------------------ 2
{
  // The table's own reading, `rainByLevel`, on made rows; then on the converted ones, where this machine holds a game: `worldRains.ts` is what they say.
  const rain = { cameraEffect: { file: 'a', kind: 'rain' as const, strength: 0.6 } };
  const dust = { cameraEffect: { file: 'b', kind: 'dust' as const, strength: 1 } };
  const snow = { cameraEffect: { file: 'c', kind: 'snow' as const, strength: 1 } };
  const rows = (...byLevel: number[]): FamilyRows => ({ name: '', byLevel: Int16Array.from(byLevel) });
  const blocks = [{ cameraEffect: null }, rain, dust, snow];
  ok(
    rainByLevel([rows(0, 1), rows(0, 1), rows(0, 2)], blocks, 2).join() === '0,0.6' && rainByLevel([rows(0, 2), rows(1, 2), rows(0, 3)], blocks, 2).join() === '0,0' && rainByLevel([], blocks, 2).join() === '0,0' && rainByLevel([rows(0, -1, 1)], blocks, 3).join() === '0,0,0.6',
    'a world rains at a level where half its areas or more do; dust and snow are no rain; a level with no row of its own is the one under it',
  );
  const root = new URL('../../../assets-private/', import.meta.url);
  const wrong: string[] = [];
  let read = 0;
  for (const id of [...WORLDS, 'kashyyyk_main', 'kashyyyk_rryatt_trail']) {
    const file = new URL(`${id}/sky.json`, root);
    if (!existsSync(file)) continue;
    const sky = JSON.parse(readFileSync(file, 'utf8')) as { blocks: { name: string; weatherIndex: number; cameraEffect?: (typeof rain)['cameraEffect'] | null }[] };
    const families = new Map<string, FamilyRows>();
    sky.blocks.forEach((b, i) => {
      const f = families.get(b.name) ?? rows(-1, -1, -1, -1, -1);
      if (f.byLevel[b.weatherIndex] === -1) f.byLevel[b.weatherIndex] = i;
      families.set(b.name, f);
    });
    read++;
    const falls = rainByLevel(families.values(), sky.blocks, 5);
    if (falls.map((v) => v > 1e-3).join() !== rainsOn(id.split('_')[0]).join()) wrong.push(`${id}: ${falls.join(' ')}`);
  }
  if (read > 0) ok(wrong.length === 0, `and the converted rows of ${read} worlds rain where the tests say they do${wrong.length ? ` (not ${wrong.join('; ')})` : ''}`);
  else console.log('skip the converted rows: this machine holds none');

  const said: string[] = [];
  const off: string[] = [];
  const none: string[] = [];
  for (const id of WORLDS) {
    const r = ruleOf(id);
    const hours = bigStormHours(r);
    if (!r.rains.includes(true)) {
      none.push(id);
      if (hours !== 0 || bigStormsBetween(r, NOW, NOW + 2000 * H).length > 0) off.push(id);
      continue;
    }
    const n = bigStormsBetween(r, NOW, NOW + YEAR * H).length;
    const many = YEAR / hours;
    if (Math.abs(n - many) > 4 * Math.sqrt(many) || hours < 2.5 || hours > 5) off.push(id);
    said.push(`${id} ${hours.toFixed(1)}`);
  }
  ok(BIG_CHANCE === 1 && off.length === 0 && none.sort().join() === 'hoth,lok,mustafar,tatooine', `at the start every rain brings one, one in so many hours of world time: ${said.join(', ')}; the year after tells the same within its chance; and none on ${none.join(', ')}, where it never rains, by that alone${off.length ? ` (off: ${off.join(', ')})` : ''}`);
  // A layer for one to stand in: wherever it rains, on a world this game knows no climate for and on one of the owner's own as well, and never an idle one where it does not.
  const holds = (id: string, rains: boolean, borrow: string | null = null): boolean => cloudStartFor(id, id, borrow, rains).layers.some((l) => l.types.includes('cumulonimbus'));
  const without = WORLDS.filter((id) => holds(id, rainsOn(id).includes(true)) !== (rainsOn(id).includes(true) || CLOUD_CLIMATES[id].low.types.includes('cumulonimbus')));
  ok(without.length === 0 && holds('nowhere', true) && !holds('nowhere', false) && holds('granyon', true, 'lok') && !holds('granyon', false, 'lok'), `and wherever it rains a layer holds storms, on a world with no climate of its own too, and none stands idle where it does not${without.length ? ` (not on ${without.join(', ')})` : ''}`);
}

// ------------------------------------------------------------------------------------------------ 3
{
  const FROM_STEP = Math.floor(Date.UTC(2026, 11, 1) / 1000 / STEP_SECONDS);
  const STEPS = (YEAR * H) / STEP_SECONDS;
  const said: string[] = [];
  const bad: string[] = [];
  let longest = 0;
  for (const id of WORLDS) {
    const r = ruleOf(id, 1);
    if (!r.rains.includes(true)) continue;
    // (Two days more at each end, so no storm and no rain is cut.)
    const all = bigStormsBetween(r, (FROM_STEP - 576) * STEP_SECONDS, (FROM_STEP + STEPS + 576) * STEP_SECONDS);
    let at = 0;
    let dryRain = 0;
    let rains = 0;
    let begun = 0;
    let stands = 0;
    let shared = 0;
    let was = false;
    for (let step = FROM_STEP; step < FROM_STEP + STEPS; step++) {
      const from = step * STEP_SECONDS;
      while (at < all.length && all[at].gone <= from) at++;
      const s = all[at];
      const here = s !== undefined && s.born <= from;
      if (here) stands++;
      const rain = r.rains[levelAtStep(r.seed, r.weights, step)];
      if (rain) {
        rains++;
        if (!was) begun++;
        // (Grown by the first drop, and not fading before the last.)
        if (!here || s.grown > from || s.rainsOut < from + STEP_SECONDS) dryRain++;
      }
      was = rain;
    }
    let twice = 0;
    let late = 0;
    all.forEach((s, i) => {
      longest = Math.max(longest, (s.rainsOut - s.grown) / H);
      if (i > 0 && s.born < all[i - 1].gone) twice++;
      if (s.grown - s.born !== BIG_GROWS || s.gone - s.rainsOut !== BIG_FADES || s.shape !== 1) late++;
      // (Its moments are its rain's first and last: it does not rain the step before the one, nor the step after the other.)
      const rainsAt = (t: number): boolean => r.rains[levelAtStep(r.seed, r.weights, Math.round(t / STEP_SECONDS))];
      if (!rainsAt(s.grown) || rainsAt(s.grown - STEP_SECONDS) || !rainsAt(s.rainsOut - STEP_SECONDS) || rainsAt(s.rainsOut)) late++;
    });
    const mine = all.filter((s) => s.grown >= FROM_STEP * STEP_SECONDS && s.grown < (FROM_STEP + STEPS) * STEP_SECONDS).length;
    shared = begun - mine;
    if (dryRain || twice || late || Math.abs(YEAR / mine - bigStormHours(r)) > 0.5) bad.push(`${id}: ${dryRain} steps of rain without theirs, ${twice} two at once, ${late} at the wrong moment`);
    said.push(`${id} ${mine} storms for ${begun} rains (${shared} shared one), there ${((100 * stands) / STEPS).toFixed(0)} hours in a hundred, raining ${((100 * rains) / STEPS).toFixed(0)}`);
  }
  ok(bad.length === 0 && longest < (BIG_RAIN_MOST * STEP_SECONDS) / H / 2, `through a year of every world where it rains no rain is without its storm, grown as the rain begins and standing to its end; none is born late, and never two are alive at once: ${said.join('; ')}; the longest stands ${longest.toFixed(1)} hours${bad.length ? ` (but ${bad.join('; ')})` : ''}`);
}

// ------------------------------------------------------------------------------------------------ 4
{
  let storms = 0;
  let near = 0;
  let farthest = 0;
  for (const id of WORLDS) {
    for (const s of bigStormsBetween(ruleOf(id, 1), NOW, NOW + 4000 * H)) {
      storms++;
      const far = Math.hypot(s.x, s.z);
      farthest = Math.max(farthest, far);
      if (far < 10_000) near++;
    }
  }
  ok(storms > 3000 && farthest <= 60_000 && farthest > 0.99 * 60_000 && near / storms > 0.015 && near / storms < 0.045, `in the middle of its rain each of ${storms} stands within 60 km of its world's middle (the farthest ${(farthest / 1000).toFixed(1)}), and one in ${(storms / near).toFixed(0)} within 10 km of it`);
  // Under haze: by the clear day alone, evenly between the two ends, and nothing of the storm but its distance.
  const far = [1, 20, 40, 50, 75, 100, 240, 1000].map((km) => bigStormFar(km) / 1000);
  let moved = 0;
  let over = 0;
  let count = 0;
  for (const id of ['naboo', 'corellia', 'talus', 'rori', 'endor']) {
    const clear = bigStormsBetween(ruleOf(id, 1), NOW, NOW + 4000 * H);
    const hazy = bigStormsBetween(ruleOf(id, 1, 40), NOW, NOW + 4000 * H);
    if (clear.length !== hazy.length) moved++;
    hazy.forEach((s, i) => {
      const c = clear[i];
      count++;
      if (Math.hypot(s.x, s.z) < 10_000) over++;
      if (s.born !== c.born || s.draw !== c.draw || s.gone !== c.gone || Math.hypot(c.x - 2 * s.x, c.z - 2 * s.z) > 1e-6) moved++;
    });
  }
  ok(far.join() === '30,30,30,30,45,60,60,60' && BIG_FAR.most === 60_000 && moved === 0 && over / count > 0.08 && over / count < 0.14, `under a clear day of 50 km or less it stands within 30 km, of 100 km or more within 60, and between them evenly (75 km: 45); ${count} storms of five hazy worlds are the same ones at the same hours, half as far off on the same side, one in ${(count / over).toFixed(0)} within 10 km of the middle`);
}

// ------------------------------------------------------------------------------------------------ 5
{
  let kept = 0;
  let lost = 0;
  for (const id of WORLDS) {
    const many = new Set(bits(bigStormsBetween(ruleOf(id, 0.6), NOW, NOW + 4000 * H)));
    for (const s of bits(bigStormsBetween(ruleOf(id, 0.2), NOW, NOW + 4000 * H))) {
      if (many.has(s)) kept++;
      else lost++;
    }
  }
  ok(lost === 0 && kept > 1000, `a chance raised from 0.2 to 0.6 keeps every storm there was, as it was (${kept})`);
  const r = ruleOf('dantooine', 0);
  ok(bigStormsBetween(r, NOW, NOW + 4000 * H).length === 0 && bigStormBefore(r, NOW) === null && bigStormAfter(r, NOW) === null, 'a chance of nought brings none, and there is no last one and no next');
}

// ------------------------------------------------------------------------------------------------ 6
{
  const always: BigStormRule = { seed: seedOf('dantooine'), weights: [0, 0, 0, 0, 1], rains: [false, true, true, true, true], chance: 1, far: BIG_FAR.most };
  ok(bigStormsBetween(always, NOW, NOW + 200 * H).length === 0 && bigStormHours(always) === 0, 'a world whose rain never ends has no beginning to grow a storm for, and brings none');
  // A world that rains nearly all the time: rows of rains longer than the rule looks along, and shorter ones, asked for from inside and from outside of them.
  const often: BigStormRule = { seed: 7, weights: [1, 3, 3, 3, 3], rains: [false, true, true, true, true], chance: 1, far: BIG_FAR.most };
  const PARTS_AT = (BIG_GROWS + BIG_FADES) / STEP_SECONDS;
  let longest = 0;
  let first = Number.NaN;
  let last = -1e9;
  for (let step = Math.floor(NOW / STEP_SECONDS); step < Math.floor(NOW / STEP_SECONDS) + 48_000; step++) {
    if (!often.rains[levelAtStep(often.seed, often.weights, step)]) continue;
    if (step - last > PARTS_AT) first = step;
    last = step;
    longest = Math.max(longest, last - first + 1);
  }
  const whole = bigStormsBetween(often, NOW, NOW + 4000 * H);
  const parts: string[] = [];
  for (let k = 0; k < 4000; k += 5) parts.push(...bits(bigStormsBetween(often, NOW + k * H, NOW + (k + 5) * H)));
  ok(longest > BIG_RAIN_MOST && whole.length > 20 && bits(whole).join('|') === parts.join('|'), `and one whose rains outlast the two days the rule looks along (the longest row of them ${((longest * STEP_SECONDS) / H).toFixed(0)} hours) tells the same ${whole.length} storms asked for whole or five hours at a time`);
}
console.log(`cloudHeroBorn: ${checks} checks passed`);
