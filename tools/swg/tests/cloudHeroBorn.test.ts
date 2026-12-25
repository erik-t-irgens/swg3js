// Which big storms the weather brings (`cloudHeroBorn.ts`): the rule alone, over the game's own schedules.
//   1. Two fresh processes that come to a world at different hours find the same storms to the bit, over 500 hours of every world that has them.
//   2. How often: the hours the slider says, against those counted over 2,000 hours that follow; none on a world that never thunders.
//   3. Each storm is born in a stormy spell and grown before it ends; within 60 km of the world's middle, seldom near it; never two alive at once. Where the world's
//      clear day is hazy it is the same storm at the same hour and on the same side, up to half as far off, and never nearer than that.
//   4. A higher chance keeps every storm a lower one brought, but where another now stands in its way.
//   5. A spell without an end brings none, wherever it is looked at from.
//
// Run: node tools/swg/tests/cloudHeroBorn.test.ts
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { climateFor, levelAtStep, seedOf, STEP_SECONDS } from '../../../src/world/weatherSchedule.ts';
import { BIG_FAR, BIG_GROWS, BIG_LIFE, BIG_SPELL_MOST, bigStormAfter, bigStormBefore, bigStormFar, bigStormHours, bigStormsBetween, stormyLevels, type BigStormRule } from '../../../src/sky/clouds/cloudHeroBorn.ts';
import { CLOUD_CLIMATES, cloudStartFor } from '../../../src/sky/clouds/cloudClimate.ts';
import { HERO_TUNE } from '../../../src/sky/clouds/cloudHero.ts';

const H = 3600;
const NOW = Date.UTC(2026, 11, 24, 12) / 1000;
const WORLDS = Object.keys(CLOUD_CLIMATES);
const ruleOf = (id: string, chance?: number, clearKm = 240): BigStormRule => {
  const s = cloudStartFor(id, id);
  return { seed: seedOf(id), weights: climateFor(id, 5), stormy: stormyLevels(s.thunder, 5), chance: chance ?? s.bigStorms, far: bigStormFar(clearKm) };
};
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
  HERO_TUNE.life = Number(process.argv[5]);
  const told: Record<string, string[]> = {};
  for (const id of WORLDS) for (const c of [undefined, 1]) told[`${id} ${c ?? 'its own'}`] = stay(ruleOf(id, c), joined, NOW + 500 * H, stretch);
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
  const first = come(0, 36, 180);
  const later = come(211.37, 7.3, 45);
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
  ok(off.length === 0 && same > 100 && own > 20, `two browsers in fresh processes, one there for 500 hours and one that came 211 hours later, asked in other stretches and with a "Big storm life" of their own, find the same storms to the bit on all ${WORLDS.length} worlds (${same} of them compared, at each world's own chance and at a chance of 1; ${own} at their own in the 500 hours)${off.length ? ` (not on ${off.join(', ')})` : ''}`);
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
  const said: string[] = [];
  const off: string[] = [];
  const none: string[] = [];
  for (const id of WORLDS) {
    const r = ruleOf(id);
    const hours = bigStormHours(r);
    if (!(r.chance > 0)) {
      none.push(id);
      if (hours !== 0 || bigStormsBetween(r, NOW, NOW + 2000 * H).length > 0) off.push(id);
      continue;
    }
    const n = bigStormsBetween(r, NOW, NOW + 2000 * H).length;
    const many = 2000 / hours;
    if (Math.abs(n - many) > 3 * Math.sqrt(many)) off.push(id);
    said.push(`${id} ${r.chance}: every ${hours.toFixed(0)} hours by the slider, ${n} in 2,000 hours, every ${(2000 / n).toFixed(0)}`);
  }
  ok(off.length === 0, `how often a big storm comes, as the slider says it and as it is counted over the 2,000 hours from 24 December 2026: ${said.join('; ')}${off.length ? ` (off: ${off.join(', ')})` : ''}`);
  ok(none.sort().join() === 'hoth,lok,mustafar,taanab,tatooine' && none.filter((id) => id !== 'mustafar').every((id) => !CLOUD_CLIMATES[id].thunder) && bigStormHours(ruleOf('tatooine', 1)) === 0, `none come to ${none.join(', ')}, nor to a world that never thunders however high its chance is set`);
  const dantooine = bigStormHours(ruleOf('dantooine'));
  ok(dantooine > 38 && dantooine < 50, `Dantooine's quarter is one in ${dantooine.toFixed(1)} hours of world time, as agreed (about 44)`);
  ok(bigStormHours(ruleOf('mustafar', 0.3)) > 0, "Mustafar's chance, raised by hand, brings some: its clearest level is no stormy spell, though it thunders there");
  const borrowed = cloudStartFor('granyon', 'granyon', 'dantooine');
  ok(borrowed.bigStorms === 0.25 && borrowed.thunder === CLOUD_CLIMATES.dantooine.thunder && cloudStartFor('nowhere', 'nowhere').bigStorms === 0, 'a world of the owner\'s own takes the chance of the world whose climate it borrows, and one that borrows none has none');
}

// ------------------------------------------------------------------------------------------------ 3
{
  let storms = 0;
  let out = 0;
  let near = 0;
  let twice = 0;
  let farthest = 0;
  for (const id of WORLDS) {
    const r = ruleOf(id, 1);
    if (!r.stormy.some((s) => s)) continue;
    const all = bigStormsBetween(r, NOW, NOW + 4000 * H);
    all.forEach((s, i) => {
      storms++;
      for (let step = Math.floor(s.born / STEP_SECONDS); step * STEP_SECONDS < s.grown; step++) if (!r.stormy[levelAtStep(r.seed, r.weights, step)]) out++;
      if (s.grown - s.born !== BIG_GROWS || Math.abs(s.gone - s.born - BIG_LIFE) > 1e-6 || s.shape !== 1) out++;
      const far = Math.hypot(s.x, s.z);
      farthest = Math.max(farthest, far);
      if (far < 10_000) near++;
      if (i > 0 && s.born < all[i - 1].gone) twice++;
    });
  }
  ok(storms > 3000 && out === 0 && twice === 0, `each of ${storms} storms is born in a stormy spell that lasts until it is grown, 50 minutes on, lives its 180 minutes, and no two of a world's are alive at once (${twice})`);
  ok(farthest <= 60_000 && farthest > 0.99 * 60_000 && near / storms > 0.015 && near / storms < 0.045, `grown, each stands within 60 km of its world's middle (the farthest ${(farthest / 1000).toFixed(1)}), and one in ${(storms / near).toFixed(0)} within 10 km of it`);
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

// ------------------------------------------------------------------------------------------------ 4
{
  let kept = 0;
  let gaveWay = 0;
  let lost = 0;
  for (const id of WORLDS) {
    const few = bigStormsBetween(ruleOf(id, 0.2), NOW, NOW + 4000 * H);
    const many = bigStormsBetween(ruleOf(id, 0.6), NOW - 12 * H, NOW + 4000 * H);
    const every = new Set(many.map((s) => s.spell));
    // (One that gives way may give way to one that gave way itself: the first of such a row is there, a life or less before each next.)
    for (const s of few) {
      if (every.has(s.spell)) kept++;
      else if (many.some((d) => d.born < s.born && s.born - d.born < 5 * BIG_LIFE)) gaveWay++;
      else lost++;
    }
  }
  ok(lost === 0 && kept > 300 && gaveWay < kept / 4, `a chance raised from 0.2 to 0.6 keeps the storms there were (${kept}), but for ${gaveWay} that now give way to one before them`);
  const r = ruleOf('dantooine', 0);
  ok(bigStormsBetween(r, NOW, NOW + 4000 * H).length === 0 && bigStormBefore(r, NOW) === null && bigStormAfter(r, NOW) === null, 'a chance of nought brings none, and there is no last one and no next');
}

// ------------------------------------------------------------------------------------------------ 5
{
  const always: BigStormRule = { seed: seedOf('dantooine'), weights: [0, 0, 0, 0, 1], stormy: [false, false, true, true, true], chance: 1, far: BIG_FAR.most };
  ok(bigStormsBetween(always, NOW, NOW + 200 * H).length === 0 && bigStormHours(always) === 0, 'a world whose storm never ends has no spell to draw for, and brings none');
  // A world that storms nearly all the time: spells longer than the rule looks along, and shorter ones, asked for from inside and from outside of them.
  const often: BigStormRule = { seed: 7, weights: [1, 1, 30, 30, 30], stormy: [false, true, true, true, true], chance: 1, far: BIG_FAR.most };
  let longest = 0;
  let run = 0;
  for (let step = Math.floor(NOW / STEP_SECONDS); step < Math.floor(NOW / STEP_SECONDS) + 48_000; step++) {
    run = often.stormy[levelAtStep(often.seed, often.weights, step)] ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  const whole = bigStormsBetween(often, NOW, NOW + 4000 * H);
  const parts: string[] = [];
  for (let k = 0; k < 4000; k += 5) parts.push(...bits(bigStormsBetween(often, NOW + k * H, NOW + (k + 5) * H)));
  ok(longest > BIG_SPELL_MOST && whole.length > 20 && bits(whole).join('|') === parts.join('|'), `and one whose spells outlast the two days the rule looks along (the longest ${((longest * STEP_SECONDS) / H).toFixed(0)} hours) tells the same ${whole.length} storms asked for whole or five hours at a time`);
}
console.log(`cloudHeroBorn: ${checks} checks passed`);
