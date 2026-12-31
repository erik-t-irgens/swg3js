// How far off the clouds are walked, of the sky as it stands (`src/sky/clouds/cloudHowFar.ts`): whether the kept pictures of the far sky pay, and how near they begin. Every check
// runs the game's own code:
//
//   1. five looks as they were read on a card (what each sky holds of far cloud, where the eye stood, what a frame cost with every cloud walked and with the pictures from 10, 15
//      and 25 km on): what it answers is never dearer than the better of all walked and 15 km by more than 0.15 ms
//   2. ten minutes of flight from each of the five to the next, the sky and the eye never still: a change a minute at the most, never there and back within two; the same at every
//      frame rate; and nothing changes back and forth where a sky stands at the very margin
//   3. the player's word: every cloud walked is every cloud walked, the switch off is the slider's own place, and either, moved, is answered at once; and the rain's word before it
//   4. how much far cloud there is, off the map's own twin: a closed deck, none, a half, two layers over one another, whichever way the eye looks; a storm's row counts for nothing;
//      another sky is looked at afresh and nothing is said of it till then; and the run hands the answer on to the sets
//   5. a frame allocates nothing
//
// Run: node --expose-gc tools/swg/tests/cloudHowFar.test.ts
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import {
  FAR_CLOCK,
  FAR_CLOUD,
  FAR_EYE,
  FAR_FOOT,
  FAR_IN,
  FAR_ITSELF,
  FAR_LEAST,
  FAR_LEVEL,
  FAR_MOST,
  FAR_NOW,
  FAR_RAIN,
  FAR_RAIN_AT,
  FAR_RULE,
  FAR_SPEED,
  FAR_TO,
  FAR_WET,
  farCloudForget,
  farCloudStep,
  howFarAsk,
  howFarFrame,
  howFarReport,
  howFarStep,
} from '../../../src/sky/clouds/cloudHowFar.ts';
import { BORDER_NEVER } from '../../../src/sky/clouds/cloudBorder.ts';
import { IN_BORDER, IN_FOOT, IN_LEVEL, IN_NEAR, IN_NOW, IN_TAU, IN_VERSION, IN_WET, IN_X, IN_Y, KEPT_GREY, KEPT_IN, KEPT_STATE, KEPT_TUNE, KEPT_USED, keptAsked, keptDialsTake, tuneKept } from '../../../src/sky/clouds/cloudKept.ts';
import { CLOUD_LAYER_VEC4, STACK_MARK, cleanLayer } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_MAP_TUNE } from '../../../src/sky/clouds/cloudMap.ts';
import { CLOUD_CLOCK, CLOUD_IN, CLOUD_RUN } from '../../../src/sky/clouds/cloudRun.ts';
import { STEP_SECONDS, climateFor, levelAtStep } from '../../../src/world/weatherSchedule.ts';

let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};
const START_NOW = [...FAR_NOW];
const START_IN = [...FAR_IN];
/** The rule as a world just come to finds it, the slider at `most` km. */
const fresh = (most = 15, itself = 1): void => {
  FAR_NOW.set(START_NOW);
  FAR_IN.set(START_IN);
  FAR_IN[FAR_MOST] = most * 1000;
  FAR_IN[FAR_LEAST] = KEPT_TUNE.nearest * 1000;
  FAR_IN[FAR_ITSELF] = itself;
};
/** One frame of it: the clock, the eye's height, the lowest cloud's and how much cloud stands far off. */
const step = (t: number, eye: number, foot: number, cloud: number): number => {
  FAR_IN[FAR_CLOCK] = t;
  FAR_IN[FAR_EYE] = eye;
  FAR_IN[FAR_FOOT] = foot;
  FAR_IN[FAR_CLOUD] = cloud;
  howFarStep();
  return FAR_NOW[0];
};

// ---------------------------------------------------------------- 1. the five looks
/**
 * As read, High at 3840 by 1600, the frame's whole card time in ms, the middle of every take, the states in turns: the share of the sky past 10 km that holds cloud (the map's own,
 * all the way round), the eye's height and the lowest cloud's foot, and the price with every cloud walked and with the pictures from 10, 15 and 25 km on.
 */
const LOOKS: { name: string; cloud: number; eye: number; foot: number; all: number; at: [number, number][] }[] = [
  { name: 'Theed at noon under a cloudy sky', cloud: 0.87, eye: 11, foot: 604, all: 8.4, at: [[10, 5.63], [15, 6.02], [25, 6.32]] },
  { name: 'Theed at noon under a fair one', cloud: 0.29, eye: 11, foot: 604, all: 6.12, at: [[10, 5.51], [15, 5.81], [25, 6.09]] },
  { name: 'Naboo at dusk, 3 km up', cloud: 0.45, eye: 3000, foot: 604, all: 6.95, at: [[10, 6.69], [15, 6.87], [25, 6.96]] },
  { name: 'Naboo, 3 km up among storms', cloud: 1, eye: 3000, foot: 604, all: 7.95, at: [[10, 8.39], [15, 8.61], [25, 8.77]] },
  { name: 'Dantooine at noon', cloud: 0.62, eye: 19, foot: 1008, all: 9.55, at: [[10, 6.18], [15, 7.08], [25, 8.28]] },
];
/** What a look costs with the pictures from `m` metres on, between two readings the line between them. */
const priceAt = (look: (typeof LOOKS)[number], m: number): number => {
  if (!(m > 0)) return look.all;
  const at = look.at;
  let i = 0;
  while (i < at.length - 2 && at[i + 1][0] * 1000 < m) i++;
  const [a, b] = [at[i], at[i + 1]];
  return a[1] + ((b[1] - a[1]) * (m / 1000 - a[0])) / (b[0] - a[0]);
};
{
  for (const most of [15, 25]) {
    const says: string[] = [];
    let worst = -9;
    for (const look of LOOKS) {
      fresh(most);
      const m = step(10, look.eye, look.foot, look.cloud);
      const got = priceAt(look, m);
      const best = Math.min(look.all, priceAt(look, most * 1000));
      worst = Math.max(worst, got - best);
      says.push(`${look.name}: ${m > 0 ? `from ${m / 1000} km` : 'all walked'}, ${(look.all - got).toFixed(2)} ms saved`);
    }
    ok(worst <= 0.15, `the slider at ${most} km: at none of the five looks dearer than the better of all walked and the slider's own place by more than 0.15 ms (the worst ${worst.toFixed(2)}): ${says.join('; ')}`);
  }
  fresh();
  const near = LOOKS.map((l) => (fresh(), step(10, l.eye, l.foot, l.cloud)));
  ok(near[0] === 10000 && near[4] === 10000 && near[1] > 10000 && near[1] < 15000 && near[2] === 0 && near[3] === 0, 'much cloud far off, seen from under it, brings the pictures as near as they may; a fair sky part of the way; an eye among the clouds or over them has every cloud walked');
}

// ---------------------------------------------------------------- 2. a flight from each to the next
{
  let seed = 7;
  const rnd = (): number => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  /** Ten minutes over the five looks, two minutes from each to the next, the eye bobbing and the far cloud wandering as a map that drifts does; when it changed its mind and to what. */
  const fly = (fps: number, phase: number): { t: number; m: number }[] => {
    fresh();
    const out: { t: number; m: number }[] = [];
    let was = -1;
    for (let i = 0; i <= 600 * fps; i++) {
      const t = i / fps;
      const leg = Math.min(4, Math.floor(t / 120));
      const a = LOOKS[leg];
      const b = LOOKS[(leg + 1) % 5];
      const k = (t - leg * 120) / 120;
      const eye = a.eye + (b.eye - a.eye) * k + 40 * Math.sin(t * 0.7 + phase);
      const foot = a.foot + (b.foot - a.foot) * k;
      const cloud = a.cloud + (b.cloud - a.cloud) * k + 0.03 * Math.sin(t * 0.31 + phase) + 0.02 * Math.sin(t * 1.7);
      const m = step(1000 + t, eye, foot, Math.min(1, Math.max(0, cloud)));
      if (m !== was) out.push({ t, m });
      was = m;
    }
    return out;
  };
  let most = 0;
  let least = 1e9;
  let back = 0;
  let flights = 0;
  let said = '';
  for (let p = 0; p < 24; p++) {
    const got = fly(60, rnd() * 6.283);
    flights++;
    most = Math.max(most, got.length - 1);
    for (let i = 1; i < got.length; i++) {
      if (i > 1) least = Math.min(least, got[i].t - got[i - 1].t);
      if (i > 1 && got[i].m === got[i - 2].m && got[i].t - got[i - 2].t < 120) back++;
    }
    if (p === 0) said = got.map((g) => `${g.t.toFixed(0)} s ${g.m > 0 ? `${g.m / 1000} km` : 'all walked'}`).join(', ');
  }
  ok(most <= 10 && least >= FAR_RULE.rest - 0.02 && back === 0, `${flights} flights of ten minutes: ${most} changes at the most, none within ${least.toFixed(0)} s of the last, none there and back within two minutes (one of them: ${said})`);
  const at = [30, 60, 144].map((fps) => fly(fps, 1.3).map((g) => `${Math.round(g.t)}:${g.m}`).join());
  ok(at[0].split(',').length === at[1].split(',').length && at[1].split(',').every((x, i) => x.split(':')[1] === at[0].split(',')[i].split(':')[1] && x.split(':')[1] === at[2].split(',')[i].split(':')[1]), 'the same answers in the same order at 30, 60 and 144 frames a second: it goes by the clock and the sky, never by how long a frame took');
  // At the very margin, the sky wandering over it for half an hour.
  const wander = (mid: number, eye: number): number => {
    fresh();
    let was = -1;
    let n = -1;
    for (let i = 0; i < 1800 * 30; i++) {
      const t = i / 30;
      const m = step(100 + t, eye + 20 * Math.sin(t * 0.9), 604, mid + 0.02 * Math.sin(t * 0.23));
      if (m !== was) n++;
      was = m;
    }
    return n;
  };
  const n = [wander(FAR_RULE.more, 11), wander(FAR_RULE.less, 11), wander(0.45, 604 - FAR_RULE.under), wander(0.45, 604 - 60), wander(0.35, 11)];
  ok(n.every((x) => x <= 1), `where a sky stands at the very margin for half an hour, at ${FAR_RULE.more} and at ${FAR_RULE.less} of it cloud, or the eye just under the lowest, it changes its mind ${Math.max(...n)} time at the most`);
}

// ---------------------------------------------------------------- 3. the player's word
{
  fresh(0);
  const all = LOOKS.map((l, i) => step(i, l.eye, l.foot, l.cloud));
  ok(KEPT_TUNE.from === 0 && KEPT_TUNE.itself === 1 && KEPT_TUNE.nearest === 10 && all.every((m) => m === 0), 'the game starts with every cloud walked and the switch on, and with the slider there nothing is asked for in any sky');
  fresh(25, 0);
  const own = LOOKS.map((l, i) => step(i, l.eye, l.foot, l.cloud));
  ok(own.every((m) => m === 25000), "the switch off: the slider's own place in every sky");
  // The slider moved, the switch thrown: answered in the same frame, however short the last change was ago.
  const s = LOOKS[4];
  fresh(15);
  const a = step(50, s.eye, s.foot, s.cloud);
  FAR_IN[FAR_MOST] = 8000;
  const b = step(50.1, s.eye, s.foot, s.cloud);
  FAR_IN[FAR_MOST] = 30000;
  const c = step(50.2, s.eye, s.foot, 0.3);
  FAR_IN[FAR_ITSELF] = 0;
  const d = step(50.3, s.eye, s.foot, 0.3);
  FAR_IN[FAR_ITSELF] = 1;
  const e = step(50.4, s.eye, s.foot, 0.3);
  FAR_IN[FAR_MOST] = 0;
  const f = step(50.5, s.eye, s.foot, 0.3);
  ok(a === 10000 && b === 8000 && c === 25000 && d === 30000 && e === 25000 && f === 0, 'the slider moved and the switch thrown are answered in the same frame; a slider nearer than the nearest is the player\'s, and kept');
  // The rain's word stands before the slider's, which goes on being worked beside it: where it is asked for, how closed the sky has to be, how fast the eye goes.
  fresh(0);
  const rain = (t: number, closed: number, eye = 2, speed = 0, wet = 1, at = 600, level = 4, to = level): string => {
    FAR_IN[FAR_WET] = wet;
    FAR_IN[FAR_RAIN] = closed;
    FAR_IN[FAR_RAIN_AT] = at;
    FAR_IN[FAR_SPEED] = speed;
    FAR_IN[FAR_LEVEL] = level;
    FAR_IN[FAR_TO] = to;
    step(t, eye, 600, 0.9);
    howFarAsk();
    return `${KEPT_IN[IN_NEAR]}/${KEPT_IN[IN_BORDER]}/${KEPT_IN[IN_WET]}`;
  };
  const ON = '600/15000/1';
  const OFF = '0/0/0';
  ok([rain(0, 1, 2, 0, 0), rain(1, -1), rain(2, 0.59), rain(3, 0.61), rain(4, 0.3), rain(62, 0.36), rain(64, 0.34), rain(65, 1), rain(123, 1), rain(125, 1)].join() === [OFF, OFF, OFF, ON, ON, ON, OFF, OFF, OFF, ON].join(), 'a closed sky of rain has its border 600 m along the look with the slider at every cloud walked, the far pictures from 15 km behind it: on past six tenths closed, off under three and a half, a minute at the least between, never with the switch off nor before the sky was looked at');
  ok([rain(200, 1, 550), rain(201, 1, 601), rain(202, 1, 500), rain(212, 1, 550), rain(213, 1, 499)].join() === [ON, OFF, OFF, OFF, ON].join(), 'an eye at the deck’s foot has it walked at once, and its pictures again only from a hundred metres under it');
  const at = (...speeds: number[]): string => speeds.map((v, i) => rain(300 + i, 1, 2, v).split('/')[0]).join();
  const fast = [150, 170, 330, 270, 130, 60, 5000, 0];
  const unseen = at(...fast);
  // (With a near set seen, as the sets' own state says it.)
  KEPT_STATE.NEAR.seats[KEPT_STATE.S_SHARE] = 1;
  const shown = at(...fast);
  const moved = rain(310, 1, 2, 0, 1, 1000).split('/')[0];
  KEPT_STATE.NEAR.seats[KEPT_STATE.S_SHARE] = 0;
  ok(unseen === '600,1200,2400,2400,1200,600,9600,600' && shown === unseen && moved === '1000', `its border is ahead of the eye by its seconds, twice as far and twice again, and back past a margin alone, whether a set is seen yet or not (${shown}); the dial moved is answered at once`);
  const on = (t: number, closed: number, level: number, to: number): string => rain(t, closed, 2, 0, 1, 600, level, to);
  ok([on(500, 0.2, 2, 2), on(601, 0.7, 2.75, 3), on(602, 0.89, 2.985, 3), on(603, 0.9, 2.995, 3), on(604, 0.93, 3.3, 4), on(605, 1, 3.99, 3), on(606, 0.9, 3, 2), on(660, 0.9, 3, 3), on(667, 0.9, 3, 3)].join() === [OFF, OFF, OFF, ON, ON, ON, OFF, OFF, ON].join(), 'its pictures come only as the weather has all but come to its level, stay on its way between two that rain steadily, and go as it sets out for one that does not');
  // The slider's own pictures and the weather: none while it goes from one level to another, whichever, and at once again as it has all but come to it; nothing of that is a change of mind.
  for (const itself of [0, 1]) {
    fresh(15, itself);
    FAR_IN[FAR_WET] = 0;
    const by = (t: number, level: number, to: number): number => {
      FAR_IN[FAR_LEVEL] = level;
      FAR_IN[FAR_TO] = to;
      return step(t, 11, 604, 0.87);
    };
    const place = itself > 0 ? 10000 : 15000;
    const said = [by(1, 1, 1), by(2, 1, 2), by(3, 1.02, 2), by(20, 1.5, 2), by(41, 1.985, 2), by(41.3, 1.992, 2), by(42, 2, 2), by(300, 2, 1), by(300.1, 1.998, 1), by(341, 1, 1), by(342, 1, 1.005)];
    ok(said.join() === [place, 0, 0, 0, 0, place, place, 0, 0, place, place].join(), `with "Lets itself" ${itself > 0 ? 'on' : 'off'}: every cloud walked from the frame the weather sets out for another level till it is within a hundredth of it, and the slider's pictures at once again (${said.join(', ')})`);
  }
  // A slider nearer than the far pictures begin is a border of the near ones'.
  const asked = (most: number, itself: number, cloud = 0.9): string => {
    fresh(most, itself);
    FAR_IN[FAR_WET] = 0;
    step(1, 2, 600, cloud);
    howFarAsk();
    return `${KEPT_IN[IN_NEAR]}/${KEPT_IN[IN_BORDER]}/${KEPT_IN[IN_WET]}`;
  };
  ok([asked(3, 0), asked(6, 1), asked(15, 0), asked(10, 0), asked(6, 1, 0.1)].join() === '3000/15000/0,6000/15000/0,0/15000/0,0/10000/0,0/0/0', 'the slider under ten kilometres asks for near pictures, with the far ones from 15 km behind them; from ten on for the far ones alone');
  // The dials' own words.
  const start = { ...KEPT_TUNE };
  const said = [tuneKept({ itself: 'off' }), KEPT_TUNE.itself, tuneKept({ itself: 'on' }), KEPT_TUNE.itself, tuneKept({ nearest: 2 }), KEPT_TUNE.nearest];
  ok(said[1] === 0 && said[3] === 1 && said[5] === 6, 'the console turns it off and on by those words, and the nearest it may be asked to come is 6 km');
  Object.assign(KEPT_TUNE, start);
}

// ---------------------------------------------------------------- 4. how much far cloud there is
const I = CLOUD_IN;
const R = CLOUD_RUN;
const T = CLOUD_MAP_TUNE;
{
  I.tau = 1_795_988_000.5;
  I.dayTime = 0.55;
  I.camX = 1200.5;
  I.camY = 14;
  I.camZ = -3400.5;
  I.wFollow = 1;
  R.attach({ planetId: 'naboo', packId: 'naboo', weights: climateFor('naboo', 5), groundY: 12.5, renderer: null });
  const deck = (types: string[], cover: number, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ name: types.join('+'), types, cover: [cover, cover, cover, cover, cover], ...extra });
  const stand = (layers: Record<string, unknown>[]): void => {
    R.setLayers(layers.map((l) => cleanLayer(l as never, null)));
    R.holdLevel(2);
    I.tau += 1000;
    R.frame();
  };
  /** What a whole round of looking says, asked for by itself. */
  const look = (): number => {
    farCloudForget();
    FAR_IN[FAR_LEAST] = 10000;
    KEPT_IN[IN_TAU] = I.tau;
    let n = 0;
    while (FAR_IN[FAR_CLOUD] < 0 && n < 400) {
      farCloudStep(R.stackF, R.typesF, R.planF, R.mf, T, R.count);
      n++;
    }
    assert.ok(n === 96, `${n} frames`);
    return FAR_IN[FAR_CLOUD];
  };
  // Where the weather is on its way to, as the run says it: the schedule's own step, which its level goes to in the first forty seconds; a level held here.
  {
    const kept = [KEPT_TUNE.from, I.tau];
    KEPT_TUNE.from = 15;
    keptDialsTake();
    stand([deck(['stratocumulus'], 0.8, { base: 900, thickness: 1200 })]);
    const held = FAR_IN[FAR_TO] === 2;
    R.holdLevel(null);
    const [seed, weights] = [R.seed, climateFor('naboo', 5)];
    let turns = 0;
    let right = 0;
    for (let s = Math.ceil(I.tau / STEP_SECONDS) + 2; turns < 12; s++) {
      const [a, b] = [levelAtStep(seed, weights, s - 1), levelAtStep(seed, weights, s)];
      if (a === b) continue;
      turns++;
      I.tau = s * STEP_SECONDS + 10;
      R.frame();
      const going = FAR_IN[FAR_TO] === b && Math.abs(FAR_IN[FAR_LEVEL] - (a + (b - a) / 4)) < 1e-6;
      I.tau += 40;
      R.frame();
      if (going && FAR_IN[FAR_TO] === b && FAR_IN[FAR_LEVEL] === b) right++;
    }
    // Forced on this machine (its weather no longer the schedule's): the level it is forced to, where the world says one.
    I.wFollow = 0;
    I.wLevel = 1.25;
    I.wTo = 3;
    R.frame();
    const forced = FAR_IN[FAR_TO] === 3 && FAR_IN[FAR_LEVEL] === 1.25 && FAR_NOW[0] === 0;
    I.wTo = -0.5;
    R.frame();
    const nobody = FAR_IN[FAR_TO] === 1.25;
    I.wFollow = 1;
    [KEPT_TUNE.from, I.tau] = kept;
    keptDialsTake();
    ok(held && right === turns && forced && nobody, `where the weather goes: a level held is its own; over ${turns} changes of the schedule's, ten seconds in it says the level it goes to and a quarter of the way there, and forty on that it stands; and forced on this machine, the level it is forced to`);
  }
  const amp = T.weatherAmp;
  T.weatherAmp = 0;
  /** The mean of a sky's far cloud over two dozen eyes a hundred and fifty kilometres apart (a deck's regions make one place's own sky clearer or fuller than the next's). */
  const mean = (layers: Record<string, unknown>[]): number => {
    let sum = 0;
    for (let e = 0; e < 24; e++) {
      I.camX = 1200.5 + 150000 * e;
      stand(layers);
      sum += look();
    }
    I.camX = 1200.5;
    return sum / 24;
  };
  const cover = [0, 0.3, 0.5, 0.7, 1].map((c) => mean([deck(['stratocumulus'], c, { base: 900, thickness: 1200 })]));
  const two = mean([deck(['stratocumulus'], 0.5, { base: 900, thickness: 1200 }), deck(['stratocumulus'], 0.5, { base: 2600, thickness: 900 })]);
  T.weatherAmp = amp;
  ok(cover[0] === 0 && cover[4] > 0.999 && [0.3, 0.5, 0.7].every((c, i) => Math.abs(cover[i + 1] - c) < 0.07) && two > cover[2] + 0.05 && two < 0.85, `off the map's twin, ninety-six places round the eye: a deck of cover 0, 0.3, 0.5, 0.7 and 1 is ${cover.map((c) => c.toFixed(2)).join(', ')} of the far sky, the mean of two dozen eyes; two of a half over one another ${two.toFixed(2)}`);
  stand([deck(['stratocumulus'], 0.8, { base: 900, thickness: 1200 })]);
  // A storm's own row stands for the storms by the table, not for a deck.
  const V = CLOUD_LAYER_VEC4 * 4;
  const marked = new Float32Array(R.stackF);
  for (let l = 0; l < R.count; l++) marked[l * V + STACK_MARK] = 1;
  farCloudForget();
  for (let i = 0; i < 96; i++) farCloudStep(marked, R.typesF, R.planF, R.mf, T, R.count);
  ok(FAR_IN[FAR_CLOUD] === 0, "a storm layer's row of the map is no deck, and counts for nothing");
  // Another sky.
  look();
  const known = FAR_IN[FAR_CLOUD] >= 0;
  const forgets: string[] = [];
  for (const [what, make] of [
    ['its layers laid again', () => void (KEPT_IN[IN_VERSION] += 1)],
    ['the eye put four kilometres off', () => void (KEPT_IN[IN_X] += 4000)],
    ['the clock put on by ten minutes', () => void (KEPT_IN[IN_TAU] += 600)],
  ] as [string, () => void][]) {
    for (let i = 0; i < 100; i++) farCloudStep(R.stackF, R.typesF, R.planF, R.mf, T, R.count);
    const before = FAR_IN[FAR_CLOUD] >= 0;
    make();
    farCloudStep(R.stackF, R.typesF, R.planF, R.mf, T, R.count);
    if (before && FAR_IN[FAR_CLOUD] < 0) forgets.push(what);
  }
  fresh();
  ok(known && forgets.length === 3 && step(5, 14, 900, -1) === 0 && step(5.1, 14, 900, 0.9) === 10000, `${forgets.join(', ')}: the sky is looked at afresh, every cloud walked until it has been, and what is said first waits for nothing`);
  // The run: the answer reaches the sets, and with every cloud walked none of it is asked.
  const from = KEPT_TUNE.from;
  T.weatherAmp = 0;
  stand([deck(['stratocumulus'], 0.95, { base: 900, thickness: 1200 })]);
  KEPT_IN[IN_BORDER] = 777;
  farCloudForget();
  for (let i = 0; i < 200; i++) {
    I.tau += 1 / 60;
    R.frame();
  }
  const idle = KEPT_IN[IN_BORDER] === 777 && FAR_IN[FAR_CLOUD] === -1;
  KEPT_TUNE.from = 15;
  keptDialsTake();
  for (let i = 0; i < 200; i++) {
    I.tau += 1 / 60;
    R.frame();
  }
  const near = KEPT_IN[IN_BORDER];
  const says = howFarReport();
  I.camY = 6000;
  for (let i = 0; i < 60; i++) {
    I.tau += 1 / 60;
    R.frame();
  }
  const held = KEPT_IN[IN_BORDER];
  KEPT_TUNE.itself = 0;
  keptDialsTake();
  R.frame();
  const off = KEPT_IN[IN_BORDER];
  ok(idle && near === 10000 && (says as { walkedTo: number }).walkedTo === 10 && held === 10000 && off === 15000, `the run asks it for the next set's place each frame, 10 km under a closed deck, and holds that through the minute as the eye climbs (${JSON.stringify(says)}); the switch off, the slider's 15 km; with every cloud walked it is not asked at all`);
  KEPT_TUNE.itself = 1;
  KEPT_TUNE.from = from;
  keptDialsTake();
  I.camY = 14;
  T.weatherAmp = amp;
  // And the rain's switch, through the run's own frame, the slider at every cloud walked. A world held at a downpour under a deck that rain closes: it is found to be one, how closed the sky
  // stands over the eye is what the rain says, and both kinds of pictures are asked for. One of single towers: nothing is asked for. Asking puts the frame's own level back.
  const wet = (layers: Record<string, unknown>[]): { grey: number; level: number } => {
    R.setLayers(layers.map((l) => cleanLayer(l as never, null)));
    R.holdLevel(4);
    I.tau += 1000;
    for (let i = 0; i < 240; i++) {
      // (The first frame of a stack still goes by what the last one was found to be; what is asked is told apart from there on.)
      if (i === 2) KEPT_IN[IN_BORDER] = KEPT_IN[IN_NEAR] = 0;
      I.tau += 1 / 60;
      CLOUD_CLOCK[1] += 1 / 60;
      R.frame();
    }
    return { grey: KEPT_GREY[0], level: R.mf.level };
  };
  KEPT_TUNE.rain = 1;
  keptDialsTake();
  const pours = wet([deck(['nimbostratus'], 0.95, { base: 600, thickness: 2500 })]);
  const asks = keptAsked() && KEPT_USED.from === 0 && KEPT_IN[IN_NEAR] === 600 && KEPT_IN[IN_BORDER] === 15000 && KEPT_IN[IN_WET] === 1;
  const over = FAR_IN[FAR_RAIN];
  const single = wet([deck(['cumulonimbus'], 0.4, { base: 900, thickness: 9000 })]);
  ok(pours.grey === 1 && pours.level === 4 && asks && over > FAR_RULE.wet && single.grey === 0 && single.level === 4 && !keptAsked() && KEPT_IN[IN_NEAR] === 0, `with "Rain skies are pictures" on, by the run's own frame: under a rain deck held at a downpour, ${over.toFixed(2)} closed over the eye, near pictures are asked for from 600 m and far ones from 15 km; on a world of single towers nothing is; and the frame's level is its own after the asking`);
  KEPT_TUNE.rain = 0;
  keptDialsTake();
  R.holdLevel(null);
}

// ---------------------------------------------------------------- 5. nothing made a frame
{
  const gc = (globalThis as Record<string, unknown>).gc as ((o?: unknown) => void) | undefined;
  if (gc) {
    fresh();
    KEPT_TUNE.from = 15.5;
    KEPT_TUNE.rain = 1;
    keptDialsTake();
    KEPT_GREY[0] = 1;
    KEPT_IN[IN_TAU] = 5000.5;
    KEPT_IN[IN_Y] = 14.5;
    KEPT_IN[IN_FOOT] = 900.5;
    const run = (n: number): void => {
      for (let i = 0; i < n; i++) {
        KEPT_IN[IN_TAU] += 1 / 60;
        KEPT_IN[IN_NOW] += 1 / 60;
        KEPT_IN[IN_X] += 2.25;
        // (The rain comes and goes, the weather with it: every way through the rule within a window.)
        const k = i % 100;
        FAR_IN[FAR_RAIN] = k < 50 ? 0.95 : 0.15;
        KEPT_IN[IN_LEVEL] = k < 20 ? 2.55 : 2.95;
        FAR_IN[FAR_TO] = 2.95;
        howFarFrame();
        farCloudStep(R.stackF, R.typesF, R.planF, R.mf, T, R.count);
      }
    };
    run(60000);
    const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')!.space_used_size;
    const window = (n: number): number => {
      gc({ type: 'minor' });
      const a = young();
      run(n);
      return young() - a;
    };
    const idle = Math.min(...Array.from({ length: 5 }, () => window(0)));
    const own = Math.min(...Array.from({ length: 30 }, () => window(200))) - idle;
    ok(own < 800, `a frame of it makes nothing (${own} bytes in 200 frames)`);
    KEPT_TUNE.from = 0;
    KEPT_TUNE.rain = 0;
    keptDialsTake();
  } else console.log("     (run with --expose-gc for the frame's own making of things)");
}
ok(BORDER_NEVER > 1e6, 'and a sky with no cloud at all has none near');
console.log(`\ncloudHowFar: ${checks} checks passed`);
