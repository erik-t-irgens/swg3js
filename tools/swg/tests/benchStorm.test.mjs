// The big storm's bench (`npm run bench:storm`) without a browser: the rules that say what its numbers point to, held to made-up runs of
// computers slowed in a known way (a cost that goes with the pixels, one that does not, one that passes after ten seconds, one that is
// the shafts', and the rest); the steps, their time and that each puts back what the last one moved; what a stretch of frames comes to,
// with the card's clock there, coarse or missing; the summary's length and words; and what of it differs by platform, with the platform
// stood in.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Cdp } from '../bench/clouds/driver.mjs';
import { keepAwake, openBrowsers, powerState } from '../bench/clouds/platform.mjs';
import { FOOTING, STEPS, STORM_KM, allBack, busyOf, clockOf, drawingsOf, exact, minuteOf, movesFrom, packagesOf, passSums, pointsTo, readingOf, readyRun, shaky, standOf, startWasOff, stateOf, steadier, stepFits, stepOf, stepsSecs, stormOf, summaryOf } from '../bench/clouds/stormRules.mjs';

let n = 0;
function ok(c, m) {
  if (!c) throw new Error(`FAIL: ${m}`);
  n++;
  console.log(`ok   ${m}`);
}
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BENCH = path.resolve(HERE, '../bench/clouds');

// ---- a computer made up: what a frame costs it, by how things stand in a step
const REST = 6;
const plain = (s) => (s.clouds ? 1.5 * (s.view === 'ground' ? 0.2 : 1) * (s.tune.march?.trace ?? 1) ** 2 : 0);
/** A step's frame, `storm(state)` the storm's cost, `shafts(state)` the light shafts' and `own` what the storm's own drawing takes over the ordinary one with no storm there; `screen` the shortest frame the screen shows. */
const costOf = (step, { storm = () => 0, shafts = () => 0, own = 0, screen = 0 }) => {
  const s = stateOf(step);
  return Math.max(screen, REST + plain(s) + (s.storm ? storm(s) : 0) + (s.shafts ? shafts(s) : 0) + (s.drawing === 'storms' ? own : 0));
};
const points = (s) => (s.tune.march?.trace ?? 1) ** 2;
const seen = (s) => (s.view === 'ahead' && s.clouds ? 1 : 0);
/** A whole run of that computer: every step read, the first minute's rows by `minute(second, frame)`. */
function runOf(computer, { minute = (s, ms) => ms, over = () => ({}), only = null, ...rest } = {}) {
  const readings = [];
  for (const step of STEPS) {
    if (step.minute || (only && !only(step))) continue;
    const frame = costOf(step, computer);
    readings.push({ id: step.id, frame, halves: [frame, frame], strays: false, worst: frame, frames: 100, busy: frame - 1, main: 3, card: frame - 1, coarse: null, why: null, passes: { 'world pass': 4, 'chain: clouds.march': frame - 5 }, computes: { 'compute: fx.gpu.clouds': 0.2 }, heapMb: 900, built: 0, errors: 0, state: { rain: 0 }, waits: [], ...over(step, frame) });
  }
  const late = costOf(STEPS.find((s) => s.id === 'storm'), computer);
  return {
    started: '2026-12-27 17:00', took: 480000, machine: { cpu: 'Apple M2 Max', memGb: 64, platform: 'darwin', release: '25.1.0' }, build: { head: '0123456789abcdef', dirty: 0 }, browser: 'Chrome/143.0',
    card: { vendor: 'apple', architecture: 'metal-3' }, screen: { css: [1728, 1117], dpr: 2, canvas: [2592, 1676], ms: 8.33 }, power: { battery: false, saving: false, hot: false }, browsers: [], packages: { missing: [], other: [] }, freeGb: 30, tier: 'High',
    shaftsHere: true, shape: { drawn: true }, give: { picture: 0.35, still: true }, skipped: [], failed: [], lost: null,
    minute: { rows: Array.from({ length: 60 }, (_, k) => { const ms = minute(k + 1, late); return { s: k + 1, frames: 20, ms, worst: ms * 1.2, programs: 'made', drawn: true, light: true }; }), said: [] },
    readings, ...rest,
  };
}
const rules = (run) => pointsTo(run).map((s) => s.rule).join(',');
const words = (run) => pointsTo(run).map((s) => s.words).join(' ');

// ---- 1. what the numbers point to
{
  const pixels = { storm: (s) => 40 * points(s) * seen(s) * (s.storm.shape ? 1 : 0.95) };
  const a = runOf(pixels);
  ok(rules(a) === 'points,both' && /falls with the number of pixels, so it is the drawing of the clouds itself/.test(words(a)), `a cost that goes with the pixels: "${words(a)}"`);
  ok(/costs 40\.0 ms a frame at the full size of the clouds' picture and 4\.9 ms with an eighth of its points, and 0\.0 ms when you look away/.test(words(a)), 'with the numbers it leans on');

  const once = { storm: (s) => (s.clouds ? 30 : 0) };
  const b = runOf(once);
  ok(rules(b).startsWith('once') && /costs the same when you look away .*worked out once a frame/.test(words(b)), `a cost that does not go with the pixels, wherever one looks: "${pointsTo(b)[0].words}"`);

  const held = { storm: (s) => 35 * seen(s) * (s.storm.shape ? 1 : 0.2) * (s.tune.hero ? 0.2 : 1) };
  const c = runOf(held);
  ok(rules(c) === 'slowest,new' && /hardly falls with the number of pixels/.test(words(c)) && /so it is the new storm's shape/.test(words(c)), `one that does not go with the pixels and goes when one looks away, the made shape's alone: "${words(c)}"`);
  const longer = runOf({ storm: (s) => 35 * seen(s) * points(s) * (s.storm.shape ? 1 : 0.2) });
  ok(rules(longer) === 'points,new' && /the longer drawing the new storm needs and not its shape/.test(words(longer)), 'and where the new drawing costs the same with our own shape in it, it is the drawing and not the shape');

  const d = runOf({ storm: () => 0.5 }, { minute: (s, ms) => (s <= 10 ? 55 : ms) });
  ok(rules(d) === 'passes,little' && /passes: for the first 10 seconds .* a frame takes 55\.0 ms, and then 8\.0 ms/.test(words(d)), `one that passes after ten seconds: "${words(d)}"`);
  const built = runOf({ storm: () => 0.5 }, { minute: (s, ms) => (s <= 10 ? 55 : ms) });
  built.minute.rows.forEach((r) => { if (r.s <= 9) r.programs = 'being made'; });
  ok(/still building the storm's drawing then/.test(words(built)), 'and says so where the game was still building the drawing meanwhile');
  const both = runOf(pixels, { minute: (s, ms) => (s <= 8 ? 200 : ms) });
  ok(rules(both) === 'passes,points', 'a slowness of which a part passes and a part stays has a sentence for each');
  ok(!rules(runOf(pixels, { minute: (s, ms) => (s <= 8 ? 60 : ms) })).includes('passes'), 'a slower start that is under half of it is not called passing');
  ok(!rules(runOf({ storm: () => 0.5 }, { minute: (s, ms) => (s <= 1 ? 40 : ms) })).includes('passes'), 'nor is one slow second');

  const e = runOf({ storm: () => 1, shafts: () => 25 });
  ok(rules(e) === 'shafts' && /light shafts and smooth rays, not the storm: they add 25\.0 ms to a frame with the storm there, and 25\.0 ms without it/.test(words(e)), `one that is the shafts': "${words(e)}"`);
  const f = runOf({ storm: (s) => 20 * points(s) * seen(s), shafts: () => 30 });
  ok(rules(f) === 'shafts,points' && /^More than half of it is the light shafts/.test(words(f)) && !/not the storm/.test(pointsTo(f)[0].words), 'where the storm costs much besides, the shafts are not said to be all of it and the storm has its sentence');
  ok(!rules(runOf({ storm: (s) => 20 * points(s) * seen(s), shafts: () => 5 })).includes('shafts'), 'and shafts that cost less than the storm are not blamed');

  const g = runOf({ storm: (s) => 20 * points(s) * (s.clouds ? 1 : 0) });
  ok(rules(g).startsWith('program') && /every point of the clouds pays for it wherever you look/.test(words(g)), 'a cost that stays when one looks away and falls with the pixels is every point\'s, wherever one looks');
  const h = runOf({ storm: () => 25 });
  ok(rules(h) === 'other' && /not the clouds' drawing/.test(words(h)), 'one that stays with the clouds switched off is not their drawing');
  ok(/costs 25\.0 ms a frame with the clouds drawn and 25\.0 with them switched off\.$/.test(words(h)), 'the cost is said with them and without, and no more where the card worked all along');
  const waits = runOf({ storm: () => 25 }, { over: (step) => (step.id === 'off' ? { card: 2.5 } : {}) });
  ok(/the graphics card then works for only 2\.5 of the \d+\.\d ms a frame takes, so the frame waits for something else than the card/.test(words(waits)), 'a card that stands idle for most of so long a frame is not what the frame waits for');
  ok(!/something else than the card/.test(words(runOf({ storm: () => 25 }, { over: (step) => (step.id === 'off' ? { card: 2.5, coarse: 'yes' } : {}) }))), 'and a rough clock is not taken at its word for that');
  const own = runOf({ storm: () => 25 }, { over: (step, frame) => (stateOf(step).storm ? { main: frame - 2 } : {}) });
  ok(rules(own) === 'other' && /the processor's own work for a frame grows from 3\.0 to 30\.5 ms/.test(words(own)), 'and is the processor\'s where its part of the frame grew as much');
  ok(rules(runOf({ storm: () => 0.8 })) === 'little', 'a storm that costs next to nothing is said to');
  const left = runOf(pixels, { over: (step) => (step.id.startsWith('after') ? { frame: 45 } : {}) });
  ok(rules(left) === 'stays', 'a slowness still there with the storm taken away is not laid on the storm alone');
  const half = runOf({ storm: (s) => seen(s) * (17 + 17 * points(s)) });
  ok(rules(half).startsWith('partly'), 'a cost of which half goes with the pixels is said to be partly that');
  const odd = runOf({ storm: (s) => (s.view === 'ahead' ? 1 : 0.5) * (s.clouds ? 30 : 13) * (0.5 + 0.5 * points(s)) });
  ok(rules(odd) === 'none' && /do not point to one thing/.test(words(odd)), `where no rule holds it says so: "${words(odd)}"`);

  const firsts = ['before', 'before-small', 'before-off', 'before-away', 'before-ground', 'storm'];
  const endedBy = (by, said) => runOf(pixels, { only: (s) => firsts.includes(s.id), lost: { during: 'the clouds\' picture at 0.35 of its size', by, words: said } });
  const lost = endedBy('card', 'The graphics device was lost');
  ok(rules(lost) === 'lost,only' && /^The computer took the graphics card away from the browser during "the clouds' picture at 0\.35 of its size"/.test(words(lost)) && /too little else was read to say what it is/.test(words(lost)), 'a card the page says was taken away is said first, and what was read before it after');
  const shut = endedBy('window', 'its window was closed');
  const mute = endedBy('silent', 'evaluate took over 15 s');
  ok(/^The bench stopped during .* because its window was closed; only what was read before/.test(words(shut)) && /^The bench's page gave no answer any more during .*, and why is not known;/.test(words(mute)) && !/graphics card/.test(words(shut) + words(mute)), 'a closed window and a page that falls silent are not laid on the card');
  const cheap = (by) => rules(runOf({ storm: () => 0.5 }, { only: (s) => firsts.includes(s.id), lost: { during: 'the storm', by, words: 'x' } }));
  ok(cheap('card') === 'lost' && cheap('window') === 'lost,little', 'a storm the card was taken away under is not called cheap by the frames before it');
  ok(rules({ readings: [] }) === 'thin' && rules({ readings: [], lost: { during: 'the storm', by: 'card' } }) === 'lost', 'and a run that read nothing claims nothing');
  const noFirst = runOf(pixels, { only: (s) => s.id !== 'storm' });
  ok(rules(noFirst) === 'points,both' && summaryOf(noFirst).length > 0, 'the first look at the storm unread, the next one stands for it');
  // A run that ended in the storm's first minute, which is all it holds of it.
  const cut = runOf(pixels, { only: (s) => firsts.includes(s.id) && s.id !== 'storm', lost: { during: 'the storm put there, its first minute', by: 'window', words: 'its window was closed' } });
  cut.minute.rows.length = 8;
  ok(rules(cut) === 'lost,only' && /storm costs 40\.0 ms a frame \(47\.5 with it and 7\.5 without\)/.test(words(cut)) && /The storm there 47\.5 ms \(21 frames a second\), by its first minute alone/.test(summaryOf(cut)) && !/could not be read/.test(summaryOf(cut)) && !/Our own storm/.test(summaryOf(cut)), 'a run that ended in the first minute keeps what that held, blames no clock and prints no line of question marks');

  // One small reading lost does not lose the sentence.
  const but = (...ids) => rules(runOf(pixels, { only: (s) => !ids.includes(s.id) }));
  ok(['size-35', 'before-small', 'before', 'after', 'off', 'before-off', 'away', 'before-away', 'size-50'].every((id) => but(id) === 'points,both') && but('size-35', 'size-50') === 'points,both', 'any one of the readings missing, the others still name the cause');
  ok(/8\.6 ms with a quarter of its points|10\.0 ms with a quarter of its points/.test(words(runOf(pixels, { only: (s) => s.id !== 'size-35' }))), 'the next smaller picture standing for the smallest, by its own share of the points');
  const offOnly = runOf(pixels, { only: (s) => ['before', 'before-off', 'storm', 'off', 'after'].includes(s.id) });
  ok(rules(offOnly) === 'clouds' && /It is the clouds: the storm costs 40\.0 ms a frame with them drawn and 0\.0 with them switched off; too little else was read/.test(words(offOnly)), 'and with only the clouds switched off to go by, it is the clouds and no more is said');

  // The first minute, wherever it is slow.
  const small = { storm: () => 0.5 };
  const late = runOf(small, { minute: (s, ms) => (s > 2 && s <= 14 ? 55 : ms) });
  ok(rules(late) === 'passes,little' && /for 12 seconds after the storm is put there \(from its second 3 to its second 14\) a frame takes 55\.0 ms, and then 8\.0 ms/.test(words(late)) && /Once it stands, the storm costs little/.test(words(late)), 'a first minute that is slow only from its third second');
  const whole = runOf(small, { minute: () => 55 });
  ok(rules(whole) === 'passes,little' && /all through the storm's first minute a frame takes 55\.0 ms, and later 8\.0 ms/.test(words(whole)), 'one that is slow to its end and quick after it');
  const hitch = runOf(small, { minute: (s, ms) => (s === 5 ? 9 : s <= 13 ? 55 : ms) });
  ok(/for the first 13 seconds after/.test(words(hitch)), 'and one with a quick second in the middle of the slow ones');
  ok(rules(runOf(small, { minute: (s, ms) => (s % 6 === 0 ? 30 : ms) })) === 'comes,little' && rules(runOf(small, { minute: (s, ms) => (s === 20 || s === 50 ? 30 : ms) })) === 'little', 'slow seconds spread over it come and go; two of sixty are left to the row of numbers');

  // The two sentences side by side.
  const every = runOf({ storm: (s) => (s.clouds ? 30 * points(s) : 0) });
  ok(rules(every) === 'program,both' && !/drawing that|longer drawing/.test(words(every)), 'where our own storm costs as much, the new storm\'s longer drawing is not blamed in the same breath');
  const larger = runOf({ storm: (s) => (s.clouds && s.storm.shape ? 30 * points(s) : 0) });
  ok(rules(larger) === 'program,new' && /longer drawing the new storm needs, which all the clouds have while it stands, and not its shape/.test(words(larger)), 'and it is where ours is cheap and the new drawing with our shape in it is dear');

  // What is left when one looks away is weighed before slow points in the storm are.
  const two = runOf({ storm: (s) => (s.clouds ? 20 : 0) + 20 * points(s) * seen(s) });
  ok(rules(two).startsWith('mixed') && /20\.0 ms when you look away, so a part of it is there wherever you look/.test(words(two)) && !/wait for/.test(words(two)), 'half by the points and half once a frame is more than one thing');
  ok(rules(runOf({ storm: (s) => (s.clouds ? (s.view === 'ahead' ? 40 : 20) : 0) })).startsWith('mixed'), 'and so is one of which half stays when one looks away and nothing goes with the points');
  ok(rules(runOf({ storm: (s) => 35 * seen(s) }, { only: (s) => s.id !== 'away' })) === 'clouds,both', 'with no look away there is no word of slow points');

  // Looks at one thing that differ by more than the storm costs.
  const jitter = { storm: 2, 'storm-2': -2, 'storm-3': 1, 'storm-4': -1, 'storm-5': 2 };
  const loose = runOf({ storm: (s) => 3 * points(s) * seen(s) }, { over: (step, frame) => ({ frame: frame + (jitter[step.id] ?? 0) }) });
  ok(rules(loose) === 'unsure' && /too small to tell what it is: a frame takes 10\.9 ms with it and 7\.5 ms without, and looks at the very same thing lie up to 4\.0 ms apart here/.test(words(loose)), `a cost under what looks at one thing differ by names no cause: "${words(loose)}"`);
  const slowed = runOf({ storm: () => 0 }, { over: (step) => ({ frame: step.id.startsWith('before') || step.id.startsWith('after') ? 22 : 12, card: null, coarse: 'edges', busy: null }) });
  ok(rules(slowed) === 'quicker' && !/little/.test(words(slowed)), 'nor does a storm that seems to make frames shorter');

  // The sky's own small storms.
  const calmer = runOf({ storm: () => 0.5 }, { over: (step, frame) => ({ frame: step.id === 'after-none' ? 3 : frame + 20, card: null, coarse: 'edges', busy: null }) });
  ok(rules(calmer) === 'little,calm' && /with those switched off as well a frame takes 3\.0 ms, with them 27\.5/.test(words(calmer)), 'small storms of the sky\'s own that cost more than the big one are said to');

  ok(pointsTo(a).length <= 2 && [a, b, c, d, e, f, g, h, own, left, half, odd, lost, shut, cut, late, every, larger, two, loose, calmer].every((r) => pointsTo(r).length <= 2 && pointsTo(r).length >= 1), 'never more than two sentences, never none');
}

// ---- 1b. a screen that shows frames only at its own steps
{
  const step = 1000 / 120;
  const shown = (work) => Math.max(1, Math.ceil(work / step - 1e-9)) * step;
  /** The same computer on such a screen: `card(work)` what the card's clock says of a frame's work. */
  const stepped = (computer, card, more = {}) => runOf(computer, { over: (s, work) => ({ frame: shown(work), halves: [shown(work), shown(work)], worst: shown(work), busy: null, passes: null, ...card(work) }), ...more });
  const rough = () => ({ card: null, coarse: 'edges' });
  const fine = (work) => ({ card: work, coarse: null });
  const over = { storm: () => 1.2 };
  const tipped = stepped(over, rough);
  ok(rules(tipped) === 'unsure' && /a frame takes 16\.7 ms with it and 8\.3 ms without, but this screen shows frames only every 8\.3 ms, so anything from next to nothing up to 16\.7 ms/.test(words(tipped)) && /no cause can be named/.test(words(tipped)), `one step more and no exact clock: "${words(tipped)}"`);
  ok(/less than one step cannot be told apart/.test(summaryOf(tipped)), 'and the numbers say so of themselves');
  const known = stepped(over, fine);
  ok(rules(known) === 'tips' && /the card works 8\.7 ms with it and 7\.5 ms without, .* a frame then lasts 16\.7 ms in place of 8\.3/.test(words(known)), `with an exact one: "${words(known)}"`);
  const hidden = stepped({ storm: (s) => 6 * points(s) * seen(s) }, rough, {});
  hidden.readings.forEach((r) => { r.frame = 2 * step; });
  ok(rules(hidden) === 'unsure' && /does not make frames longer here/.test(words(hidden)) && !/little/.test(words(hidden)), 'no step more and no exact clock: what is hidden under one is not called little');
  const found = stepped({ storm: (s) => 9 * points(s) * seen(s) }, fine);
  ok(rules(found) === 'points,both' && /it costs 9\.0 ms a frame/.test(words(found)) && /Frames come to this screen only at its own steps of 8\.3 ms/.test(summaryOf(found)), 'the exact clock names the cause by its own numbers, whatever the frames were rounded to');
  const idle = stepped({ storm: () => 0.4 }, fine, {});
  idle.readings.forEach((r) => { if (stateOf(STEPS.find((s) => s.id === r.id)).storm) { r.frame = 3 * step; r.main = 20; } });
  ok(rules(idle) === 'waits' && /It is not the graphics card: a frame takes 25\.0 ms .* the card works for only 7\.9 of them .* the processor's own work for a frame grows from 3\.0 to 20\.0 ms/.test(words(idle)), 'and clears the card where frames wait for the processor');
  ok(rules(stepped({ storm: (s) => 40 * points(s) * seen(s) }, rough)) === 'points,both', 'a storm of many steps is named without it');
  ok(rules(stepped({ storm: () => 0.4, shafts: () => 1 }, rough)).startsWith('unsure'), 'shafts that tip a frame over one step are not blamed either');
  const slowStart = stepped({ storm: () => 0.4 }, rough);
  slowStart.screen.ms = 8.62;
  ok(near(stepOf(slowStart), step) && /120 a second at most/.test(summaryOf(slowStart)), 'the screen\'s step is the quickest that was seen, not what the browser gave while it was starting');
}

// ---- 2. a machine that grows hot, and readings that would not hold still
{
  // Every reading a little slower than the last: the storm's looks round each step carry it.
  let k = 0;
  const hot = runOf({ storm: (s) => 40 * points(s) * seen(s) }, { over: (step, frame) => ({ frame: frame + 0.4 * k++ }) });
  const R = readyRun(hot);
  ok(rules(hot).startsWith('points') && Math.abs(R.like('size-70') - R.S - (runOf({ storm: (s) => 40 * points(s) * seen(s) }).readings.find((r) => r.id === 'size-70').frame - 47.5)) < 1.5, 'a computer slowing all the while: each step stands beside the storm as it was round it');
  // Something else slowing the computer until the storm has stood a while: the first looks, and the storm's first minute, are not the storm's.
  const busyStart = runOf({ storm: (s) => 40 * points(s) * seen(s) }, { over: (step, frame) => (step.id.startsWith('before') ? { frame: frame + 25 } : {}), minute: (s, ms) => (s < 40 ? 70 : ms) });
  ok(startWasOff(busyStart.readings) && !rules(busyStart).includes('stays') && near(readyRun(busyStart).extra, 40), 'first looks slowed by something that had gone by the end are seen, and the look at the end stands for them');
  const again = { ...busyStart, slowStart: busyStart.readings.filter((r) => r.id.startsWith('before')), readings: runOf({ storm: (s) => 40 * points(s) * seen(s) }).readings };
  ok(rules(again) === 'points,both' && /something else slowed the computer at first \(32\.5 ms a frame/.test(summaryOf(again)) && !startWasOff(again.readings), 'and taken again they tell the cause as if nothing had been, the summary saying so');
  const quiet = runOf({ storm: () => 0.5 }, { over: (step, frame) => (step.id.startsWith('before') ? { frame: frame + 18 } : {}), minute: (s, ms) => (s < 40 ? 25 : ms) });
  ok(rules(quiet) === 'little', 'a slow start that was there before the storm came is not said to pass after it');
  const heat = runOf({ storm: () => 5 }, { over: (step, frame) => (step.id.startsWith('after') ? { frame: frame * 1.3 } : {}) });
  ok(!startWasOff(heat.readings), 'and a computer slower at the end than at the start is another matter');
  const shook = runOf({ storm: (s) => 40 * points(s) * seen(s) }, { over: (step) => (step.id === 'size-35' ? { strays: true, twice: true } : {}) });
  ok(shaky(shook, pointsTo(shook)) && /take it as a hint/.test(summaryOf(shook)) && /\* read twice and still not steady: the clouds' picture at 0\.35/.test(summaryOf(shook)), 'a sentence leaning on a reading that strayed says so, and the reading is marked');
  const elsewhere = runOf({ storm: (s) => 40 * points(s) * seen(s) }, { over: (step) => (step.id === 'over' ? { strays: true } : {}) });
  ok(!shaky(elsewhere, pointsTo(elsewhere)), 'one it does not lean on does not');
}

// ---- 3. a stretch of frames
{
  const came = Array.from({ length: 101 }, (_, i) => i * 20);
  const raw = { came, sent: came.map((t) => t + 2), done: came.map((t) => t + 17), main: 4, card: { drawn: 12, computed: 1, coarse: 'steps', passes: { 'world pass': 5 } }, heapMb: 700, built: 0, errors: 0, state: {} };
  const r = readingOf(raw);
  ok(near(r.frame, 20) && r.frames === 100 && !r.strays && near(r.card, 13) && near(r.busy, 15), 'the frame is the whole stretch over its frames, the card\'s time its drawing and its computing, and from outside from the work handed over to the work done');
  ok(near(readingOf({ came: Array.from({ length: 101 }, (_, i) => Math.floor((i * 20) / 8.333) * 8.333) }).frame, 20, 0.1), 'a screen that shows frames only at its own steps does not round it');
  const slow = readingOf({ came: Array.from({ length: 101 }, (_, i) => (i <= 50 ? i * 20 : 1000 + (i - 50) * 30)) });
  ok(slow.strays && near(slow.halves[0], 20) && near(slow.halves[1], 30), 'two halves further apart than a tenth stray');
  ok(slow.card === null && slow.busy === null && slow.main === null, 'with no word of the card or the processor there is none, and the frames still answer');
  ok(steadier(slow, r).frame === 20 && steadier(slow, r).twice === true && steadier(null, r) === r && steadier(slow, { ...slow }).strays, 'of two takes the steadier is kept, marked as read twice, and still straying where neither held');
  // Frames queued behind one another: the second waits for the first, and only its own time is its.
  ok(JSON.stringify(busyOf([0, 5, 10], [30, 60, 90])) === '[30,30,30]' && busyOf([null, 5], [30, null]).length === 0, 'work that waits behind the last frame\'s is not counted twice');
  ok(readingOf({ came: [1] }) === null, 'a single frame is no reading');
}

// ---- 4. which clock: the card's may be coarse or missing
{
  const at = (frame, card, busy, coarse = null) => ({ frame, card, busy, coarse });
  ok(clockOf({ before: at(8.33, 5, 6, 'steps'), storm: at(50, 40, 45, 'steps') }, 8.33) === 'frame', 'a storm that makes frames long is read by the frames, whatever the card\'s clock');
  ok(clockOf({ before: at(8.33, null, null), storm: at(50, null, null) }, 8.33) === 'frame', 'and with no clock at all');
  ok(clockOf({ before: at(8.33, 3, 4), storm: at(8.4, 6, 7) }, 8.33) === 'card', 'where the screen sets the pace the card\'s own clock tells them apart');
  ok(clockOf({ before: at(8.33, 8.1, 8), storm: at(16.67, 8.5, 9) }, 8.33) === 'card' && clockOf({ before: at(8.33, 3, 4), storm: at(36.7, 34, 35) }, 8.33) === 'frame', 'also where a frame went over one of its steps, and not where the storm made frames of a length of their own');
  ok(clockOf({ before: at(8.33, 150, null), storm: at(8.4, 700, null) }, 8.33) === 'frame' && !exact(at(36.7, 699, null)) && !exact({ ...at(36.7, 20, null), passes: { a: 400, b: 299 } }) && exact(at(11.7, 10.9, null)), 'a clock by which the card works longer than the frame lasts is not believed, whatever it says of itself');
  ok(clockOf({ before: at(7.9, 7.4, 7.8), storm: at(9.1, 8.5, 9) }, 6.94) === 'card', 'and where the storm makes frames a little longer than that');
  ok(clockOf({ before: at(8.33, 3, 4, 'steps'), storm: at(8.4, 6, 7, 'steps') }, 8.33) === 'busy', 'a coarse one gives way to the card seen from outside');
  ok(clockOf({ before: at(8.33, 3, 8.3, 'steps'), storm: at(8.4, 6, 8.4, 'steps') }, 8.33) === 'frame', 'but not where the browser says work is done only as the next frame begins');
  ok(clockOf({ before: at(8.33, null, null), storm: at(8.4, null, null) }, 8.33) === 'frame', 'and with neither, the frames are all there is');
  const bare = runOf({ storm: (s) => 40 * points(s) * seen(s), screen: 8.33 }, { over: () => ({ card: null, busy: null, passes: null, computes: null, main: null, coarse: null, why: 'no timer here' }) });
  ok(rules(bare).startsWith('points') && /clock could not be read \(no timer here\)/.test(summaryOf(bare)), 'a card with no clock: the frames alone still name the cause, and the summary says the clock was missing');
  const capped = runOf({ storm: (s) => 2.5 * points(s) * seen(s) }, { over: (step, frame) => ({ frame: 16.7, card: frame, busy: frame }), screen: { css: [1, 1], dpr: 1, canvas: [1, 1], ms: 16.7 } });
  ok(rules(capped).startsWith('points') && /Frames come to this screen only at its own steps of 16\.7 ms, .* the graphics card's own time for a frame/.test(summaryOf(capped)), 'a computer held back by its screen is read by the card\'s clock, and the summary says which numbers these are');
  // What a Mac's card says of itself: the parts of one frame add up to nineteen of them.
  const mac = runOf({ storm: (s) => 29 * points(s) * seen(s) }, { over: (step, frame) => (stateOf(step).storm ? { card: frame * 19, coarse: 'edges', passes: { 'chain: bloom': 410, 'chain: grade': 144, 'chain: clouds.march': 145 } } : { card: 80, coarse: 'edges', passes: { 'chain: bloom': 24.5, 'chain: grade': 12.6 } }) });
  ok(/This card's own clock cannot be used \(the parts of a 36\.5 ms frame add up to 699 by it\), so no single part of the drawing is told apart/.test(summaryOf(mac)) && !/glow round lights/.test(summaryOf(mac)), 'a clock that cannot be believed names no part of the drawing');
  const pairs = summaryOf(runOf({ storm: (s) => points(s) * seen(s) }, { over: (step, frame) => ({ passes: { 'world pass': 4, 'cascade 0': 0.02, 'chain: clouds.march': frame - 5 } }) }));
  ok(/By the card's own clock, without a storm and with it: the clouds' drawing 2\.5 and 3\.5, the land and what stands on it 4\.0 and 4\.0/.test(pairs) && !/0\.0 and 0\.0/.test(pairs), 'and one that can names the parts that cost something');
}

// ---- 5. the steps: everything the bench must answer, each put back after, in time
{
  const has = (id) => STEPS.some((s) => s.id === id);
  ok(['minute', 'ours', 'away', 'ground', 'over', 'km-40', 'km-70', 'off', 'size-70', 'size-50', 'size-35', 'steps-128', 'steps-64', 'reach-40', 'live-1', 'light-slow', 'light-off', 'map-whole', 'shade-off', 'rain', 'rain-dry', 'flash', 'rain-wet', 'suns', 'shafts', 'after-shafts', 'give', 'after', 'near-only', 'plain', 'storms'].every(has), 'every question of the bench has its step');
  ok(new Set(STEPS.map((s) => s.id)).size === STEPS.length, 'no two of one name');
  ok(STEPS.every((s) => (stateOf(s).shafts ? s.shafts === true : true) && (stateOf(s).give ? s.give === true : true)), 'the shafts and the giving way are off in every step but their own');
  const order = STEPS.map((s) => s.id);
  ok(order.indexOf('size-35') < order.indexOf('size-50') && order.indexOf('size-50') < order.indexOf('size-70'), 'the sizes begin at the small end');
  // Each step changes one thing from the storm as it stands (or from the sky without one).
  const differs = (s) => { const st = stateOf(s); const beside = st.view === 'street' ? { ...FOOTING, storm: { km: 0, shape: true }, view: 'street' } : st.storm && st.storm.km === 0 ? { ...FOOTING, storm: { km: 0, shape: true } } : st.storm ? { ...FOOTING, storm: { km: STORM_KM, shape: true } } : FOOTING; return Object.keys(st).filter((k) => JSON.stringify(st[k]) !== JSON.stringify(beside[k])); };
  ok(STEPS.every((s) => differs(s).length <= 1), `one thing changed at a time (${STEPS.filter((s) => differs(s).length > 1).map((s) => s.id).join(', ') || 'every step'})`);
  const refsNear = STEPS.filter((s) => !s.ref && !s.minute && stateOf(s).storm).every((s) => { const i = order.indexOf(s.id); return STEPS.slice(0, i).some((r) => r.ref); });
  ok(refsNear, 'and the storm unchanged is read before every one of them');

  // The page's own state carried through every step by the moves alone: it stands as each step says, and as it began at the end.
  const starts = { march: { trace: 1, raisedSteps: 256, raisedStepsHorizon: 256, farSteps: 128, reach: 50000, stormReach: 80000, liveSteps: 3, lightBake: 1, bakePeriod: 1 }, hero: { tower: 'made shape', anvil: 'made shape', base: 'made shape' }, shadow: { strength: 1 }, storms: { on: 1 } };
  const page = { tune: structuredClone(starts), clouds: true, shafts: false, flash: null, rain: true, wet: 0, suns: true, give: false, drawing: 'plays', storm: null, view: null };
  const move = ([what, v]) => { if (what === 'stand') { page.storm = v.storm; page.view = v.view; } else if (what === 'tune') for (const g of Object.keys(v)) Object.assign(page.tune[g], v[g]); else { if (!(what in page)) throw new Error(what); page[what] = v; } };
  const should = (st) => { const t = structuredClone(starts); for (const g of Object.keys(st.tune)) Object.assign(t[g], st.tune[g]); return { ...st, tune: t }; };
  let now = { ...FOOTING, view: null };
  let wrong = null;
  const walk = (list) => { for (const s of list) { const want = stateOf(s); for (const m of movesFrom(now, want, starts)) move(m); now = want; for (const k of Object.keys(want)) if (JSON.stringify(page[k]) !== JSON.stringify(should(want)[k])) wrong ??= `${s.id}: ${k}`; } };
  walk(STEPS);
  ok(wrong === null, `the moves between two steps bring the page to what the next one says, and put back all else (${wrong ?? 'every step'})`);
  walk(STEPS.filter((s) => s.rank === 1));
  walk([...STEPS].reverse());
  ok(wrong === null, `with steps left out, and in any order (${wrong ?? 'every step'})`);
  for (const s of STEPS) { for (const m of movesFrom(now, stateOf(s), starts)) move(m); now = stateOf(s); }
  page.tune.march.trace = 0.35; page.clouds = false; page.give = true; page.drawing = 'storms';
  for (const m of allBack(starts)) move(m);
  ok(JSON.stringify(page.tune) === JSON.stringify(starts) && page.drawing === 'plays' && page.clouds && !page.give && !page.shafts && page.flash === null && page.rain && page.wet === 0 && page.suns,'and after a step that failed half way all of it is put back');
  ok(movesFrom(stateOf(STEPS.find((s) => s.id === 'off')), stateOf(STEPS.find((s) => s.id === 'away')), starts)[0][0] === 'clouds', 'the clouds are switched on again before the camera is stood');
  ok(stateOf(STEPS.find((s) => s.id === 'over'), { shape: false }).storm.shape === false, 'with no made shape to be had our own storm stands in every step');

  ok(stepsSecs() + 90 <= 9 * 60, `at an ordinary pace the whole of it with the game's start is ${((stepsSecs() + 90) / 60).toFixed(1)} minutes, under nine`);
  // A computer that takes `slow` times as long over every step, from a start of `boot` seconds.
  const time = (slow, boot) => { let t = boot; const gone = []; STEPS.forEach((s, i) => { if (!stepFits(i, t, 540, slow)) { gone.push(s.id); return; } t += s.minute ? s.secs : s.secs * slow; }); return { t, gone }; };
  ok(time(1, 90).gone.length === 0, 'where nothing is slow nothing is left out');
  const mac = time(1.5, 150);
  ok(mac.t < 600 && mac.gone.length > 0 && mac.gone.every((id) => STEPS.find((s) => s.id === id).rank > 1), `on one that takes half as long again it still ends in ${(mac.t / 60).toFixed(1)} minutes, without ${mac.gone.length} steps that matter less`);
  const worst = time(2.2, 240);
  ok(worst.t < 615 && !['after', 'plain', 'storms'].some((id) => worst.gone.includes(id)) && worst.gone.filter((id) => STEPS.find((s) => s.id === id).rank === 1).length <= 4, `on a very slow one in ${(worst.t / 60).toFixed(1)}, the storm taken away again always read`);
  const stand = standOf({ storm: { km: 20, shape: true }, view: 'ahead' }, 5, [0.6, -0.8]);
  ok(near(stand.storm.at[0], 12000) && near(stand.storm.at[1], -16000) && stand.storm.shape === 'large-storm' && stand.level === 0 && stand.clock === 5 && !('shape' in stormOf({ km: 20, shape: false }, [0, 1])), 'the storm is put along the way the camera looks, the clock and the weather held');
}

// ---- 6. the summary
{
  const whole = runOf({ storm: (s) => 40 * points(s) * seen(s), shafts: () => 2 }, { browsers: ['Chrome'], power: { battery: true, saving: true, hot: false }, packages: { missing: [], other: ['three'] }, skipped: ['suns', 'live-1'], failed: [{ id: 'flash', why: 'no answer' }], over: (step) => (step.id === 'size-50' ? { strays: true } : step.id === 'light-off' ? { built: 2 } : step.id === 'over' ? { waits: ["the clouds' light was still being worked out", 'the weather was still changing'], waitedMs: 20013 } : step.id === 'ours' ? { world: true } : {}) });
  const text = summaryOf(whole);
  const lines = text.split('\n');
  ok(lines.length <= 40, `short enough to paste with all there can be in it (${lines.length} lines)`);
  ok(/ON BATTERY/.test(text) && /SAVING POWER/.test(text) && /Chrome was open besides/.test(text) && /npm install brings them/.test(text), 'a Mac on its battery, saving power, another browser open and older packages are all said');
  ok(/left out to end in time \(a \? above\): the sun's shadows kept close; the light near a point looked up once/.test(text) && /could not be read: a lightning flash held \(no answer\)/.test(text) && /drawings were being built during/.test(text), 'and what was left out and what failed');
  ok(/\^ ran out of its waiting time and was read before all was ready: the storm overhead \(after 20 s the clouds' light was still being worked out and the weather was still changing\)/.test(text) && /Overhead 47\.5\^ ms, 20 km off/.test(text) && /still building other things as these were read: our own storm in the same place/.test(text), 'a step whose waiting time ran out is said to have been read so, after how long and with what still unfinished, and its number is marked');
  ok(/Its first minute, each five seconds, from frame to frame: (47\.5 ){11}47\.5 ms/.test(text) && /at its full size 47\.5 ms, at 0\.7 of it 26\.3, at 0\.5 16\.4\*, at 0\.35 11\.1/.test(text) && /the longest single frame 57\.0 ms, against 7\.5 in the few seconds before it came/.test(text), 'the first minute, its longest frame beside the one before it, and the sizes stand in it');
  const wet = summaryOf(runOf({ storm: () => 0.5 }));
  ok(/On the ground under it: with its rain falling \d+\.\d \(\d+\.\d from frame to frame\)/.test(wet), 'under the rain the frame\'s own length stands beside the card\'s');
  ok(/they settle at 0\.35 of their size, and a frame is 47\.5 ms \(21 frames a second\)/.test(text), 'and the size the giving way settled at, with the frame then');
  const none = summaryOf(runOf({ storm: (s) => 40 * points(s) * seen(s) }, { shape: { drawn: false, why: 'the file is not there' } }));
  ok(/^THE BIG STORM'S OWN SHAPE COULD NOT BE DRAWN \(the file is not there\)/.test(none) && !/Our own storm in the same place/.test(none), 'a storm whose own shape could not be drawn is the first line, and nothing is laid on that shape');
  const all = [whole, runOf({ storm: () => 30 }), runOf({ storm: (s) => (s.clouds ? 30 : 0) }), runOf({ storm: () => 0.5 }, { minute: (s, ms) => (s < 10 ? 60 : ms) }), runOf({ storm: () => 1, shafts: () => 20 })].map(summaryOf).join('\n') + none;
  const said = all.match(/\b(march|bake|baked|hero|trace|shader|pipeline|dispatch|raisedSteps|liveSteps|resolve|composite|p50|p95|slice|texel|compute:|chain|rAF|adapter)\b/i);
  ok(said === null, `no name of the program's own in it (${said?.[0] ?? 'none'})`);
  ok(!/undefined|NaN|null|\[object/.test(all), 'and no number left empty');
  ok([{ readings: [] }, { readings: [], lost: { during: 'the storm' } }, runOf({ storm: () => 5 }, { only: (s) => s.id === 'before' })].every((r) => !/undefined|NaN|\[object/.test(summaryOf(r))), 'a run that stopped early still reads');
  // The sky without the storm by the ordinary drawing and by the storm's own: what the storm's own takes, and whether one drawing can serve both.
  const three = (own, more = {}) => { const r = runOf({ storm: (s) => 40 * points(s) * seen(s), own }, more); return [drawingsOf(r)?.answer, summaryOf(r)]; };
  const [few, many, turned] = [three(1), three(3.5), three(1.5, { over: (step, frame) => (step.id === 'plain' ? { frame: frame - 3 } : {}) })];
  ok(few[0] === 'one' && /the storm by its own 47\.5 ms; the sky without it by the ordinary one 7\.5 and 7\.5, by the storm's own 8\.5 and 8\.5, 1\.0 ms more\. That is no more than 2 ms, so on this computer one drawing can serve both\./.test(few[1]), 'the clouds\' drawing three ways: a millisecond more, and one can serve both');
  ok(many[0] === 'two' && /3\.5 ms more\. That is over 2 ms, so on this computer the storm needs a drawing of its own\./.test(many[1]), 'three and a half more, and the storm keeps its own');
  ok(turned[0] === 'again' && /cannot be told from this run \(looks at the very same thing lay up to 3\.0 ms apart\)/.test(turned[1]), 'and looks at one thing that lie further apart than that name neither');
  const late = three(9, { over: (step) => (step.id === 'storms' ? { waits: ["the storm's own drawing did not stand"], waitedMs: 20000 } : {}) });
  ok(late[0] === 'two' && /by the storm's own 16\.5\^ and 16\.5/.test(late[1]), 'one read before its drawing stood does not count in it');
  const cannot = runOf({ storm: () => 30 }, { only: (s) => !s.storms, stormsHere: false });
  ok(drawingsOf(cannot) === null && /cannot draw a sky without the storm by the storm's own drawing/.test(summaryOf(cannot)), 'a build that has no such choice is said to');
  ok(drawingsOf(runOf({ own: 0 }, { over: (step, frame) => ({ frame: 16.7, card: null, busy: null, coarse: 'edges' }), screen: { css: [1, 1], dpr: 1, canvas: [1, 1], ms: 8.33 } })).answer === 'again', 'nor is it told where the screen\'s own steps hide it');
  ok(/Quality High with the clouds cut into 192 slices, .* the light shafts and smooth rays off,/.test(summaryOf(runOf({ storm: () => 30 }, { starts: { march: { raisedSteps: 192 } } }))), 'and the picture\'s line says into how many slices the clouds were cut');
  const sums = passSums({ passes: { 'world pass': 3, 'chain: clouds.march-hero': 5, 'cascade 0': 1, 'cascade 1': 0.5 }, computes: { 'compute: fx.gpu.clouds': 0.2 } });
  ok(near(sums['the clouds\' drawing'], 5) && near(sums['the sun\'s shadows'], 1.5) && near(sums['the clouds\' map and light'], 0.2), 'passes are summed under names anyone reads');
  ok(minuteOf([{ s: 1, ms: 5 }]) === null && minuteOf(whole.minute.rows).slow === 0, 'a minute cut short is not judged, and a steady one has no slow start');
}

// ---- 7. the packages a checkout asks for
{
  const lock = JSON.stringify({ packages: { '': { dependencies: { three: '1', rapier: '1' }, devDependencies: { vite: '1', other: '1' } }, 'node_modules/three': { version: '0.187.0' }, 'node_modules/rapier': { version: '2.0.0' }, 'node_modules/vite': { version: '7.0.0' } } });
  const here = JSON.stringify({ packages: { 'node_modules/three': { version: '0.170.0' }, 'node_modules/rapier': { version: '2.0.0' }, 'node_modules/vite': { version: '7.0.0' } } });
  const r = packagesOf(lock, here, () => true);
  ok(r.missing.length === 0 && r.other.join() === 'three', 'a package older than the checkout asks for is named');
  ok(packagesOf(lock, here, (x) => x !== 'rapier').missing.join() === 'rapier' && packagesOf(lock, '', () => false).missing.join() === 'three,rapier,vite', 'one that is not there is missing, and with nothing installed all are');
  ok(packagesOf(lock, '', () => true).other.length === 0, 'folders npm wrote nothing down about are taken as they are');
}

// ---- 8. what differs by platform, stood in
{
  const pm = (batt, settings, therm) => (cmd, args) => { if (cmd !== 'pmset') throw new Error(cmd); return args[1] === 'batt' ? batt : args[1] === 'therm' ? therm : settings; };
  const batt = "Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t80%; discharging; 4:00 remaining present: true\n";
  const set = (v) => `System-wide power settings:\nCurrently in use:\n standby              1\n lowpowermode         ${v}\n hibernatemode        3\n`;
  const cool = 'Note: No thermal warning level has been recorded\nNote: No performance warning level has been recorded\n';
  const a = powerState({ platform: 'darwin', run: pm(batt, set(1), cool) });
  ok(a.battery === true && a.saving === true && a.hot === false, 'macOS on its battery in Low Power Mode, cool');
  const b = powerState({ platform: 'darwin', run: pm("Now drawing from 'AC Power'\n", set(0).replace('lowpowermode', 'powermode   '), 'CPU_Scheduler_Limit \t= 100\nCPU_Available_CPUs \t= 8\nCPU_Speed_Limit \t= 60\n') });
  ok(b.battery === false && b.saving === false && b.hot === true, 'on its charger, its power mode an ordinary one, held back by heat');
  const c = powerState({ platform: 'darwin', run: () => { throw new Error('no pmset'); } });
  ok(c.battery === null && c.saving === null && c.hot === null && powerState({ platform: 'linux', run: () => { throw new Error('asked'); } }).battery === null, 'where it cannot be read nothing is claimed');
  ok(powerState({ platform: 'win32', run: () => 'no battery\r\n' }).battery === false && powerState({ platform: 'win32', run: () => 'battery 1\r\n' }).battery === true, 'Windows says whether it stands on a battery');
  const ps = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome\n/Applications/Google Chrome.app/Contents/Frameworks/Google Chrome Framework.framework/Versions/1/Helpers/Google Chrome Helper (Renderer).app/Contents/MacOS/Google Chrome Helper (Renderer) --type=renderer\n/System/Cryptexes/App/System/Applications/Safari.app/Contents/MacOS/Safari\n/usr/libexec/SafariLaunchAgent\n';
  ok(openBrowsers({ platform: 'darwin', run: () => ps }).join() === 'Chrome,Safari' && openBrowsers({ platform: 'darwin', run: () => '/sbin/launchd\n' }).length === 0, 'the browsers open on a Mac by name, their helpers not counted');
  ok(openBrowsers({ platform: 'win32', run: () => 'chrome.exe "C:/x/chrome.exe" --type=gpu-process\r\nmsedge.exe "C:/x/msedge.exe" --no-startup-window\r\n' }).length === 0 && openBrowsers({ platform: 'win32', run: () => 'chrome.exe "C:/x/chrome.exe"\r\n' }).join() === 'Chrome', 'and on Windows, one started ahead of its first window not counted');
  ok(openBrowsers({ platform: 'darwin', run: () => { throw new Error('no ps'); } }) === null, 'unread, none is claimed');
  ok(keepAwake('darwin', 7).cmd === 'caffeinate' && keepAwake('darwin', 7).args.join(' ') === '-d -i -w 7' && keepAwake('win32', 7) === null, 'a Mac\'s screen is kept from sleeping while the bench lives, and no longer');
}

// ---- 8b. the page's end, as the browser tells it
{
  const wire = () => { const ws = { readyState: 1, sent: [], send(s) { this.sent.push(JSON.parse(s)); } }; const cdp = new Cdp(ws); cdp.sid = 'page'; return { ws, cdp, says: (m) => ws.onmessage({ data: JSON.stringify(m) }) }; };
  const why = (p) => p.then(() => 'answered', (e) => e.message);
  const a = wire();
  const asked = why(a.cdp.ev('1', 60000));
  const other = why(a.cdp.send('Browser.close', {}, null));
  a.says({ method: 'Target.detachedFromTarget', params: { sessionId: 'another' } });
  ok(a.cdp.gone === null, 'another page\'s end is not this one\'s');
  a.says({ method: 'Target.detachedFromTarget', params: { sessionId: 'page' } });
  ok(await asked === 'its window was closed' && await why(a.cdp.ev('2', 60000)) === 'its window was closed', 'a closed window is known at once, by what was asked and by what is asked after');
  a.says({ id: a.ws.sent.find((m) => m.method === 'Browser.close').id, result: {} });
  ok(await other === 'answered', 'a browser that outlives its window, as on macOS, can still be told to end');
  const b = wire();
  const hung = why(b.cdp.ev('1', 60000));
  b.ws.readyState = 3;
  b.ws.onclose();
  ok(await hung === 'the browser has ended' && await why(b.cdp.send('Browser.close', {}, null)) === 'the browser has ended', 'and so is a browser that has ended');
  const c = wire();
  const broke = why(c.cdp.ev('1', 60000));
  c.says({ method: 'Inspector.targetCrashed', params: {}, sessionId: 'page' });
  ok(await broke === 'its page broke down', 'and a page that broke down');
}

// ---- 9. the sources
{
  for (const f of ['storm.mjs', 'stormRules.mjs', 'stormPage.js', 'benchRun.mjs']) {
    const src = readFileSync(path.join(BENCH, f), 'utf8');
    ok(!/[A-Z]:[\\/]{1,2}[A-Za-z]/.test(src) && !/taskkill|powershell|pmset|caffeinate|\.exe\b|Program Files/.test(src), `${f} names no path and runs no command of one platform`);
  }
  const storm = readFileSync(path.join(BENCH, 'storm.mjs'), 'utf8');
  ok(/from '\.\/benchRun\.mjs'/.test(storm) && /from '\.\/benchRun\.mjs'/.test(readFileSync(path.join(BENCH, 'here.mjs'), 'utf8')), 'the two benches a person runs by hand share one harness');
  const page = readFileSync(path.join(BENCH, 'stormPage.js'), 'utf8');
  ok(/D\.weather\(falls \? \{ kind: 'rain', level: 3, snap: true \} : \{ kind: null, level: 0, snap: true \}\)/.test(page) && /'the weather was still changing'/.test(page), 'the rain is taken away at once, and no reading begins while the weather still changes');
  ok(['storm.mjs', 'here.mjs'].every((f) => { const s = readFileSync(path.join(BENCH, f), 'utf8'); return s.indexOf('await benchPorts(') > 0 && s.indexOf('await benchPorts(') < s.indexOf('= openRun('); }), 'a refused port ends a bench before it makes its folder');
  ok(!/https?:\/\/(?!127\.0\.0\.1)/.test(storm) && !/fetch\(/.test(storm), 'and this one sends nothing anywhere');
  const scripts = JSON.parse(readFileSync(path.resolve(HERE, '../../../package.json'), 'utf8')).scripts;
  ok(scripts['bench:storm'] === 'node tools/swg/bench/clouds/storm.mjs', 'one command with nothing to choose starts it');
}

console.log(`\nbenchStorm: ${n} checks passed`);
