// The big storm's bench, its thinking half (`storm.mjs` drives the game, `stormPage.js` times it): which readings are taken, in what
// order and how long each may last; what has to be moved between one and the next; what a stretch of frames comes to; the rules by
// which the numbers are said to point at something; and the words of the summary somebody pastes back. Pure (no browser, no files, no
// clock of its own), so `tools/swg/tests/benchStorm.test.mjs` holds all of it to made-up readings.
//
// Two words used throughout: a reading's `frame` is the time from one frame to the next, averaged over the whole stretch (never one
// frame's own, which a screen that refreshes in steps rounds to its steps); its `busy` is the time the card worked for a frame, seen from
// outside: from the moment a frame's first work was handed over, or the one before it was done, to the moment its last was done.

const num = (x) => typeof x === 'number' && Number.isFinite(x);
const mean = (xs) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null);
const middle = (xs) => { const v = [...xs].sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; };

// ---- what is read, and when

/** The storm's place in the bench: this far ahead of the camera, near enough to fill most of the view and far enough to bring no rain. */
export const STORM_KM = 20;
/** Its age, a share of its life: full grown, its top spread. */
export const STORM_AGE = 0.35;
/** The whole of the made shape's name in the game. */
export const STORM_SHAPE = 'large-storm';

/**
 * How things stand where a step says nothing else. `shafts` the light shafts and smooth rays, which High draws. `drawing` by which of the
 * clouds' drawings the sky is drawn: as the game picks it (`plays`); or, for a sky without the storm, held to the ordinary one that every
 * sky with small storms has (`plain`), or to the storm's own, which holds the reading of its shape and finds no storm to read (`storms`).
 */
export const FOOTING = { storm: null, view: 'ahead', tune: {}, clouds: true, shafts: false, flash: null, rain: true, wet: 0, suns: true, give: false, drawing: 'plays' };
const SKY = { km: STORM_KM, shape: true };
const OURS = { km: STORM_KM, shape: false };
const march = (m) => ({ march: m });
const PIECES = { hero: { tower: 'our own', anvil: 'our own', base: 'our own' } };

/**
 * The steps in order. `is` is what differs from the footing (every step says the whole of it, so none leans on the one before);
 * `rank` 1 is always read, 2 and 3 go, 3 first, when a slow machine would take the run past its time; `secs` is what a step takes at an
 * ordinary pace, its waits in it. `ref` marks the storm as it stands with nothing changed, read again every few steps so each other
 * reading has one close by on both sides (a machine that grows hot does not then pass for the thing that was changed).
 */
export const STEPS = [
  { id: 'before', say: 'no storm', is: {}, rank: 1, secs: 6 },
  { id: 'before-small', say: 'no storm, a small clouds\' picture', is: { tune: march({ trace: 0.35 }) }, rank: 1, secs: 6 },
  { id: 'before-off', say: 'no storm, the clouds switched off', is: { clouds: false }, rank: 1, secs: 6 },
  { id: 'before-away', say: 'no storm, turned round', is: { view: 'away' }, rank: 1, secs: 8 },
  { id: 'before-ground', say: 'no storm, looking at the ground', is: { view: 'ground' }, rank: 2, secs: 8 },
  { id: 'minute', say: 'the storm put there, its first minute', is: { storm: SKY }, rank: 1, secs: 62, minute: true },
  { id: 'storm', say: 'the storm', is: { storm: SKY }, rank: 1, secs: 6, ref: true },
  { id: 'size-35', say: 'the clouds\' picture at 0.35 of its size', is: { storm: SKY, tune: march({ trace: 0.35 }) }, rank: 1, secs: 6 },
  { id: 'size-50', say: 'the clouds\' picture at 0.5', is: { storm: SKY, tune: march({ trace: 0.5 }) }, rank: 2, secs: 6 },
  { id: 'size-70', say: 'the clouds\' picture at 0.7', is: { storm: SKY, tune: march({ trace: 0.7 }) }, rank: 2, secs: 6 },
  { id: 'off', say: 'the clouds switched off, the storm still there', is: { storm: SKY, clouds: false }, rank: 1, secs: 6 },
  { id: 'storm-2', say: 'the storm again', is: { storm: SKY }, rank: 1, secs: 8, ref: true },
  { id: 'away', say: 'turned away from the storm', is: { storm: SKY, view: 'away' }, rank: 1, secs: 8 },
  { id: 'ground', say: 'looking at the ground', is: { storm: SKY, view: 'ground' }, rank: 2, secs: 8 },
  { id: 'ours', say: 'our own storm in the same place', is: { storm: OURS }, rank: 1, secs: 9 },
  { id: 'pieces', say: 'the new storm\'s drawing with our own storm\'s shape in it', is: { storm: SKY, tune: PIECES }, rank: 2, secs: 9 },
  { id: 'storm-3', say: 'the storm again', is: { storm: SKY }, rank: 1, secs: 8, ref: true },
  { id: 'km-40', say: 'the storm 40 km off', is: { storm: { km: 40, shape: true } }, rank: 2, secs: 9 },
  { id: 'km-70', say: 'the storm 70 km off', is: { storm: { km: 70, shape: true } }, rank: 2, secs: 9 },
  { id: 'steps-128', say: 'half the steps from the eye into the clouds', is: { storm: SKY, tune: march({ raisedSteps: 128, raisedStepsHorizon: 128, farSteps: 64 }) }, rank: 2, secs: 7 },
  { id: 'steps-64', say: 'a sixth of the steps', is: { storm: SKY, tune: march({ raisedSteps: 64, raisedStepsHorizon: 64, farSteps: 0 }) }, rank: 2, secs: 6 },
  { id: 'reach-40', say: 'storms drawn to 40 km only', is: { storm: SKY, tune: march({ stormReach: 40000 }) }, rank: 3, secs: 7 },
  { id: 'light-slow', say: 'the clouds\' light worked out ten times more slowly', is: { storm: SKY, tune: march({ bakePeriod: 10 }) }, rank: 3, secs: 7 },
  { id: 'map-whole', say: 'the clouds\' map written whole in every frame', is: { storm: SKY }, rank: 3, secs: 6, whole: true },
  { id: 'shade-off', say: 'no cloud shadow on the land', is: { storm: SKY, tune: { shadow: { strength: 0 } } }, rank: 3, secs: 7 },
  { id: 'flash', say: 'a lightning flash held', is: { storm: SKY, flash: 'hold' }, rank: 2, secs: 6 },
  { id: 'storm-4', say: 'the storm again', is: { storm: SKY }, rank: 2, secs: 6, ref: true },
  { id: 'over', say: 'the storm overhead', is: { storm: { km: 0, shape: true } }, rank: 2, secs: 9 },
  { id: 'rain', say: 'on the ground under it, its rain falling', is: { storm: { km: 0, shape: true }, view: 'street' }, rank: 2, secs: 9 },
  { id: 'rain-dry', say: 'on the ground under it, the rain not drawn', is: { storm: { km: 0, shape: true }, view: 'street', rain: false }, rank: 2, secs: 6 },
  { id: 'rain-wet', say: 'on the ground under it, the ground wet', is: { storm: { km: 0, shape: true }, view: 'street', wet: 1 }, rank: 3, secs: 6 },
  { id: 'suns', say: 'the sun\'s shadows kept close', is: { storm: SKY, suns: false }, rank: 3, secs: 9 },
  { id: 'live-1', say: 'the light near a point looked up once in place of three times', is: { storm: SKY, tune: march({ liveSteps: 1 }) }, rank: 3, secs: 14 },
  { id: 'light-off', say: 'the clouds\' light worked out at every point', is: { storm: SKY, tune: march({ lightBake: 0 }) }, rank: 2, secs: 14 },
  { id: 'storm-5', say: 'the storm again', is: { storm: SKY }, rank: 1, secs: 12, ref: true },
  { id: 'shafts', say: 'the light shafts and smooth rays as they start', is: { storm: SKY, shafts: true }, rank: 2, secs: 6, shafts: true },
  { id: 'give', say: 'the clouds giving way under load', is: { storm: SKY, give: true }, rank: 2, secs: 15, give: true },
  { id: 'after', say: 'the storm taken away again', is: {}, rank: 1, secs: 8, last: true },
  // (The sky without the storm by two of the clouds' drawings, in turns, so that a computer that slows or quickens meanwhile does it to both.)
  { id: 'plain', say: 'no storm, by the ordinary drawing', is: { drawing: 'plain' }, rank: 1, secs: 6 },
  { id: 'storms', say: 'no storm, by the storm\'s own drawing', is: { drawing: 'storms' }, rank: 1, secs: 6, storms: true },
  { id: 'plain-2', say: 'no storm, by the ordinary drawing again', is: { drawing: 'plain' }, rank: 1, secs: 6 },
  { id: 'storms-2', say: 'no storm, by the storm\'s own drawing again', is: { drawing: 'storms' }, rank: 1, secs: 6, storms: true },
  { id: 'after-shafts', say: 'no storm, the light shafts and smooth rays on', is: { shafts: true }, rank: 2, secs: 6, shafts: true },
  // (The sky without the big storm keeps small ones of its own, and is drawn as a sky with storms in it: only this look has a calm sky's plainer drawing.)
  { id: 'after-none', say: 'no storm, and no small ones either', is: { tune: { storms: { on: 0 } } }, rank: 1, secs: 6 },
  // (What is left to pay where only the clouds close by are real: their distance cut, and the steps with it, or the same steps would only lie closer.)
  { id: 'near-only', say: 'no storm, clouds to 2 km only, in 32 slices', is: { tune: march({ reach: 2000, stormReach: 2000, raisedSteps: 32, raisedStepsHorizon: 32 }) }, rank: 1, secs: 6 },
];

/**
 * Whether the step at `i` is taken `elapsed` seconds into the run, its end held to `cap`: a step goes when what is left at its rank and
 * under would not fit any more, so the ones that matter less go first and only as many as must. `pace` is how much longer steps have
 * been taking than they say. Rank 1 goes only half a minute past the cap, and the last look without a storm never.
 */
export function stepFits(i, elapsed, cap, pace = 1, steps = STEPS) {
  const s = steps[i];
  if (s.last) return true;
  if (s.rank === 1) return elapsed + s.secs * pace <= cap + 30;
  let left = 0;
  for (let k = i; k < steps.length; k++) if (steps[k].rank <= s.rank) left += steps[k].secs * (steps[k].minute ? 1 : pace);
  return elapsed + left <= cap;
}

/** How long the steps take at an ordinary pace, seconds. */
export const stepsSecs = (steps = STEPS) => steps.reduce((a, s) => a + s.secs, 0);

/** A step's whole state: what it says over the footing; with no made shape to be had, our own storm in its place. */
export function stateOf(step, { shape = true } = {}) {
  const s = { ...FOOTING, ...step.is };
  if (s.storm && !shape) s.storm = { ...s.storm, shape: false };
  return s;
}

/**
 * What to move to go from how things stand (`now`) to how a step wants them, in an order that never draws what nobody asked for: the
 * clouds giving way let go first and begun last, the clouds switched on before anything is waited for and off after all else. A number a
 * step moved goes back to what it started at (`starts`) in the very next step that does not ask for it. How wet the ground is is set in
 * every step, since the weather goes on wetting and drying it by itself. Each move is `[what, value]`.
 */
export function movesFrom(now, want, starts) {
  const out = [];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (now.give && !want.give) out.push(['give', false]);
  if (now.shafts !== want.shafts) out.push(['shafts', want.shafts]);
  if (now.drawing !== want.drawing) out.push(['drawing', want.drawing]);
  if (!now.clouds && want.clouds) out.push(['clouds', true]);
  const tune = {};
  const groups = new Set([...Object.keys(now.tune), ...Object.keys(want.tune)]);
  for (const g of groups) for (const k of new Set([...Object.keys(now.tune[g] ?? {}), ...Object.keys(want.tune[g] ?? {})])) {
    const start = starts[g]?.[k];
    const was = now.tune[g]?.[k] ?? start;
    const is = want.tune[g]?.[k] ?? start;
    if (is !== undefined && is !== was) (tune[g] ??= {})[k] = is;
  }
  if (Object.keys(tune).length) out.push(['tune', tune]);
  if (now.flash !== want.flash && want.flash === null) out.push(['flash', null]);
  if (!same(now.storm, want.storm) || now.view !== want.view) out.push(['stand', { storm: want.storm, view: want.view }]);
  if (now.flash !== want.flash && want.flash !== null) out.push(['flash', want.flash]);
  if (now.rain !== want.rain) out.push(['rain', want.rain]);
  out.push(['wet', want.wet]);
  if (now.suns !== want.suns) out.push(['suns', want.suns]);
  if (now.clouds && !want.clouds) out.push(['clouds', false]);
  if (!now.give && want.give) out.push(['give', true]);
  return out;
}

/** Everything put back to the footing whatever was moved, for after a step that failed half way (the camera and the storm are stood again by the next step). */
export const allBack = (starts) => [['give', false], ['shafts', false], ['drawing', 'plays'], ['clouds', true], ['tune', starts], ['flash', null], ['rain', true], ['wet', 0], ['suns', true]];

/**
 * The camera of a view over the arrival, and the storm by it, as `stand.js` takes them: noon, no weather, the clock held at `clock`. It
 * stands `VIEW_UP_M` over the ground, clear of the walls and of the ships that land there, which would hide half the storm and come and go;
 * only `street`, for the rain and the wet ground, stands at eye height. `ahead` is away from the sun, so what is looked at is lit; the
 * storm stands along `toward`, the way `ahead` was found to look (east and south, a length of one).
 */
export const VIEW_UP_M = 120;
export function standOf({ storm, view }, clock, toward) {
  const camera = view === 'away' ? { face: 'sun', up: 8 } : view === 'ground' ? { face: 'away', up: -35 } : { face: 'away', up: 8 };
  return {
    world: 'dantooine', at: null, stack: 'start', level: 0, levelNow: true, hour: 'noon', lowDeg: 3, clock,
    ...(storm ? { storm: stormOf(storm, toward) } : {}),
    camera: { ...camera, fov: 60, raise: view === 'street' ? 2 : VIEW_UP_M },
  };
}
export const stormOf = (storm, toward) => ({ at: [toward[0] * storm.km * 1000, toward[1] * storm.km * 1000], age: STORM_AGE, ...(storm.shape ? { shape: STORM_SHAPE } : {}) });

// ---- what a stretch of frames comes to

/** Two halves further apart than this share of the whole, and a reading would not hold still: it is taken once more, and marked. */
export const STRAY = 0.1;

/** The time the card worked for each frame, seen from outside (above): null for a frame whose moments are not all there. */
export function busyOf(sent, done) {
  const out = [];
  let free = -Infinity;
  for (let i = 0; i < sent.length; i++) {
    if (num(sent[i]) && num(done[i])) out.push(Math.max(0, done[i] - Math.max(sent[i], free)));
    if (num(done[i])) free = Math.max(free, done[i]);
  }
  return out;
}

/** A page's answer (`__storm.read`) as a reading: the frame's length, its two halves, whether it strayed, the card's time by its own clock and from outside. */
export function readingOf(raw) {
  const came = raw.came ?? [];
  const n = came.length - 1;
  if (n < 2) return null;
  const h = n >> 1;
  const halves = [(came[h] - came[0]) / h, (came[n] - came[h]) / (n - h)];
  const frame = (came[n] - came[0]) / n;
  const gaps = [];
  for (let i = 1; i <= n; i++) gaps.push(came[i] - came[i - 1]);
  gaps.sort((a, b) => a - b);
  const busy = busyOf(raw.sent ?? [], raw.done ?? []);
  const c = raw.card ?? {};
  const card = num(c.drawn) ? c.drawn + (num(c.computed) ? c.computed : 0) : null;
  return {
    frame, halves, strays: Math.abs(halves[0] - halves[1]) > STRAY * frame, worst: gaps[gaps.length - 1], frames: n, secs: (came[n] - came[0]) / 1000,
    busy: busy.length >= n / 2 ? mean(busy) : null,
    main: num(raw.main) ? raw.main : null,
    card, coarse: c.coarse ?? null, why: c.why ?? null, passes: c.passes ?? null, computes: c.computes ?? null,
    ...(raw.map ? { map: raw.map } : {}),
    heapMb: raw.heapMb ?? null, built: raw.built ?? null, errors: raw.errors ?? 0, state: raw.state ?? null,
  };
}

/** The one of two takes of a reading to keep: the one whose halves stand closer. It is `twice`, and still `strays` where neither held. */
export function steadier(a, b) {
  if (!a || !b) return a ?? b ?? null;
  const off = (r) => Math.abs(r.halves[0] - r.halves[1]) / r.frame;
  const k = off(b) <= off(a) ? b : a;
  return { ...k, twice: true };
}

/**
 * Whether the first look without a storm was slowed by something that had gone by the end (the game still settling, another program): the
 * same look at the end is a fifth quicker. A computer that grows hot is the other way round.
 */
export function startWasOff(readings) {
  const a = readings.find((r) => r.id === 'before');
  const b = readings.find((r) => r.id === 'after');
  return !!a && !!b && a.frame > 1.2 * b.frame && a.frame - b.frame > 1;
}

// ---- which clock the run is read by

/**
 * The screen's own step, ms: the quickest of what an empty page saw while the browser was still starting and of every reading since, for
 * no frame comes sooner than the screen shows it. Null where it was not read.
 */
export function stepOf(run) {
  if (!num(run.screen?.ms)) return null;
  return Math.min(run.screen.ms, ...(run.readings ?? []).map((r) => r.frame).filter((x) => num(x) && x > 0));
}
/** Whether a frame lasts a whole number of the screen's steps (a twentieth of one to either side): the screen may have set it then, and the work in it ended somewhere in the last of them. */
export const onStep = (ms, step) => num(ms) && num(step) && Math.round(ms / step) >= 1 && Math.abs(ms / step - Math.round(ms / step)) < 0.05;

const sum = (passes) => Object.values(passes ?? {}).filter(num).reduce((a, x) => a + x, 0);
/**
 * Whether a reading's card clock can be believed. Apple's cards say of themselves that theirs is rough (`coarse`); and no card works
 * longer for a frame than the frame lasts, where a Mac's passes once added up to nineteen frames.
 */
export const exact = (r) => num(r?.card) && !r.coarse && r.card <= 1.1 * r.frame && sum(r.passes) <= 1.1 * r.frame;

/**
 * Which of a run's clocks its comparisons go by, one for all of it: the frame's own length where the storm makes frames a quarter longer
 * and so long that the screen no longer sets their pace (what a player sees, and right on every card); else, the frames being too close
 * to one another and to the screen's own step to tell anything apart, the card's clock where it can be believed, else the card's time seen
 * from outside. Where frames last whole steps of the screen both with the storm and without, the screen hides what lies between them: the
 * card's clock then answers whatever they came to, and from outside where they lie no more than one step apart. `screenMs` is the step.
 */
export function clockOf(readings, screenMs) {
  const all = (k) => ['before', 'storm'].every((id) => num(readings[id]?.[k]));
  if (!all('frame')) return 'frame';
  const b = readings.before.frame;
  const s = readings.storm.frame;
  const far = s > 1.3 * (num(screenMs) ? screenMs : b) && s - b > Math.max(1, 0.25 * b);
  const steps = onStep(b, screenMs) && onStep(s, screenMs);
  if (far && !steps) return 'frame';
  if (exact(readings.before) && exact(readings.storm)) return 'card';
  if (far && s - b > 1.1 * screenMs) return 'frame';
  // (Some browsers tell a page that work is done only as the next frame begins: then this says the frame's length over again, and nothing of the card.)
  return all('busy') && readings.before.busy < 0.9 * b ? 'busy' : 'frame';
}
/** What the numbers below are, and why they are those. */
function clockSays({ clock, steps, step }) {
  const why = steps ? `Frames come to this screen only at its own steps of ${f1(step)} ms, which hides what lies between them` : 'Frames came nearly as often with the storm as without';
  if (clock === 'card') return `${why}, so the numbers are the graphics card's own time for a frame in thousandths of a second (ms), by its own clock.`;
  if (clock === 'busy') return `${why}, and this card keeps no exact clock, so the numbers are how long it worked for a frame seen from outside, in thousandths of a second (ms).`;
  return `All numbers are thousandths of a second (ms) a frame, from one frame to the next as they came to the screen: 8.3 ms is 120 frames a second, 16.7 is 60, 50 is 20.${steps ? ` They come only at the screen's own steps of ${f1(step)} ms, so less than one step cannot be told apart.` : ''}`;
}

// ---- what the numbers point to

/**
 * The run's readings made ready to compare: `T(id)` a reading's time by the run's clock; `S` the storm's own, all its looks together;
 * `S0` without one; `extra` the storm's cost; `like(id)` a reading as it would stand beside `S`, moved by what the storm's own looks
 * just before and after it had moved (so what the machine did meanwhile is not taken for the step's); `noise` how far two readings of one
 * thing lie apart here: what is under twice that is told as nothing. `F` and `F0` are the frame's length with the storm and without,
 * whatever the clock; `step` the screen's own, and `steps` whether both last whole numbers of it, `jumped` of them apart. Where nothing but
 * such frames is there to go by, a difference of one step may be anything from next to nothing up to two, so `noise` is over half of one.
 */
export function readyRun(run) {
  const R = {};
  const order = [];
  for (const r of run.readings ?? []) { R[r.id] = r; order.push(r.id); }
  // (Looks slowed by something else and never taken again say nothing: the one at the end stands for the sky without a storm.)
  if (startWasOff(run.readings ?? [])) { for (const id of Object.keys(R)) if (id.startsWith('before-')) delete R[id]; R.before = R.after; }
  // (The look just before the storm came unread, the same look at the end stands for it.)
  if (R.after) R.before ??= R.after;
  // (Where the first look at the storm could not be read, the next one stands for it; where none was, the run having ended in the storm's
  // first minute, the last seconds of that, which hold the frames' length and nothing of the card.)
  const first = STEPS.find((s) => s.ref && R[s.id]);
  if (first) R.storm ??= R[first.id];
  const seconds = (run.minute?.rows ?? []).filter((r) => num(r.ms)).map((r) => r.ms);
  if (!R.storm && seconds.length) R.storm = { id: 'storm', frame: lastOf(seconds), ofTheMinute: true };
  const looks = STEPS.filter((s) => s.ref && order.includes(s.id)).map((s) => s.id);
  const F = looks.length ? mean(looks.map((id) => R[id].frame)) : R.storm?.frame ?? null;
  const F0 = R.before?.frame ?? null;
  const step = stepOf(run);
  const steps = onStep(F, step) && onStep(F0, step);
  const jumped = steps ? Math.round(F / step) - Math.round(F0 / step) : null;
  const clock = clockOf({ before: R.before, storm: R.storm && { ...R.storm, frame: F } }, step);
  const T = (id) => (num(R[id]?.[clock]) ? R[id][clock] : null);
  const refs = looks.filter((id) => T(id) !== null);
  const S = refs.length ? mean(refs.map(T)) : T('storm');
  const S0 = T('before');
  const near = (id) => {
    const i = order.indexOf(id);
    const back = refs.filter((r) => order.indexOf(r) < i).at(-1);
    const on = refs.find((r) => order.indexOf(r) > i);
    return mean([back, on].filter(Boolean).map(T));
  };
  const like = (id) => { const t = T(id); const n = near(id); return t === null || n === null ? null : S + (t - n); };
  const spread = refs.length > 1 ? (Math.max(...refs.map(T)) - Math.min(...refs.map(T))) / 2 : 0;
  return { R, clock, T, S, S0, like, near, refs, F, F0, step, steps, jumped, extra: S === null || S0 === null ? null : S - S0, noise: Math.max(0.1, 0.02 * (S ?? 0), spread, steps && clock === 'frame' ? 0.55 * step : 0) };
}
/** What a stretch of seconds came to in the end: the middle of its last third. */
const lastOf = (xs) => middle(xs.slice(-Math.max(3, Math.floor(xs.length / 3))));

/**
 * The first minute held against how the storm stands later (`after`, its later looks' frame; without one the minute's own last third):
 * its slow seconds wherever they lie, `slow` of them out of `of`, from second `from` to `to`, what a frame took in them (`early`) and
 * takes after (`late`), and until which second something was still being made.
 */
export function minuteOf(rows, after = null) {
  const v = (rows ?? []).filter((r) => num(r.ms));
  if (v.length < 6) return null;
  const late = num(after) ? after : lastOf(v.map((r) => r.ms));
  const slow = v.filter((r) => r.ms > 1.25 * late && r.ms - late > 1);
  const last = (test) => v.filter(test).at(-1)?.s ?? 0;
  return {
    late, slow: slow.length, of: v.at(-1).s, from: slow[0]?.s ?? null, to: slow.at(-1)?.s ?? null, early: mean(slow.map((r) => r.ms)),
    building: last((r) => r.programs === 'being made' || r.drawn === false), lighting: last((r) => r.light === false),
  };
}

const f1 = (x) => (num(x) ? (Math.abs(x) >= 99.95 ? String(Math.round(x)) : x.toFixed(1)) : '?');
const fps = (ms) => (num(ms) && ms > 0 ? `${Math.round(1000 / ms)}` : '?');
/** The clouds' picture smaller, the smallest first: each step, the share of its size it is drawn at, and what is left of its points in words. */
const SMALLER = [['size-35', 0.35, 'an eighth'], ['size-50', 0.5, 'a quarter'], ['size-70', 0.7, 'half']];

/** The computed passes that go with the clouds, by what a reading calls them. */
const passGrew = (a, b, test) => Object.entries(b ?? {}).filter(([k]) => test(k)).reduce((s, [k, v]) => s + v - (a?.[k] ?? 0), 0);

/**
 * The rules: what a run's numbers point to, in one or two plain sentences, each with the readings it leans on. They are asked in this
 * order, and the first that holds gives the first sentence:
 *
 *   lost     the run ended early, in the words of whoever knows: the page says the graphics card was taken away, the browser that its
 *            window was closed; where neither does, only that the page gave no answer.
 *   thin     the storm or the sky without it could not be read: nothing can be said.
 *   shafts   the light shafts and smooth rays add more to a frame than the storm does (and 2 ms at the least), so more than half of what the
 *            storm seems to cost with them on is theirs. Where the storm's own cost is under 0.35 of theirs that is all there is to say;
 *            else the rules go on for the storm.
 *   passes   two or more seconds on end of the storm's first minute, wherever in it, are slow beside how it stands later, and what is left
 *            then is less than half of it. `comes`: a tenth of the minute's seconds or more are, spread over it.
 *   quicker  the looks at the storm are the quicker ones: something else slowed those without it.
 *   waits    frames last longer by whole steps of the screen, and the card's exact clock shows it working too little for that: it is not the card.
 *   tips     so again, and the card's little more work is what took a frame over the step.
 *   little   the storm costs less than 2 ms and less than a fifth of a frame, and looks at one thing lie close enough to tell that.
 *   unsure   it costs less than twice what looks at one thing differ by, or a single step of the screen with no exact clock beside it: no cause is named.
 *   stays    the storm taken away, more than half of its cost is still there.
 *   other    with the clouds switched off, more than half of its cost is still there (the processor's own work, where that grew as much).
 *   once     turned away it costs the same (0.6 of it or more), and a small clouds' picture saves little (0.35 or less of what the points
 *            gone would): worked out once a frame.
 *   program  turned away it costs the same, but a small clouds' picture saves: every point of the clouds pays, wherever one looks.
 *   points   it falls with the number of points (0.6 or more of what the points gone would save): the clouds' drawing itself.
 *   slowest  it goes when one looks away (0.4 of it or less is left), and hardly falls with the points: the slowest few hold the rest up.
 *   partly   it goes when one looks away, and falls with the points between the two.
 *   mixed    it goes with the clouds switched off, and about half of it (0.4 to 0.6) stays when one looks away: more than one thing.
 *   clouds   it goes with the clouds switched off, and too little else was read to say which part of them.
 *   only     nothing but the storm and the sky without it was read.
 *   none     nothing of this holds.
 *
 * The second sentence is the sky's own small storms', where they cost more than the big one does (`calm`: 2 ms at the least, beside a sky
 * with none); else, where it is the clouds, it sets the new storm beside our own in the same place (`both`, `new`).
 */
export function pointsTo(run) {
  const { R, T, S, S0, F, F0, step, steps, jumped, like, extra, noise, clock } = readyRun(run);
  const said = [];
  const say = (rule, words, leans = []) => said.push({ rule, words, leans });
  const end = () => said.slice(0, 2);
  const share = (x) => (x === null || !(extra > 0) ? null : x / extra);
  const M = minuteOf(run.minute?.rows, R.storm?.ofTheMinute ? null : F);
  const what = clock === 'frame' ? 'a frame takes' : 'the card works';

  if (run.lost) say('lost', `${run.lost.by === 'card' ? `The computer took the graphics card away from the browser during "${run.lost.during}", which it does when the work for one frame runs too long`
    : run.lost.by === 'window' ? `The bench stopped during "${run.lost.during}" because ${run.lost.words}`
    : `The bench's page gave no answer any more during "${run.lost.during}", and why is not known`}; only what was read before that stands below.`);
  if (S === null || S0 === null) { if (!said.length) say('thin', 'Too little could be read to say anything.'); return end(); }

  // The light shafts, before the storm is blamed for what they cost.
  const withShafts = T('shafts');
  const shaftsAlone = T('after-shafts');
  if (withShafts !== null) {
    const beside = run.readings.some((r) => r.id === 'storm-5') ? T('storm-5') : S;
    const cost = withShafts - beside;
    const alone = shaftsAlone !== null && T('after') !== null ? shaftsAlone - T('after') : null;
    if (cost > Math.max(2, 2 * noise) && cost > Math.max(0, extra)) {
      const both = alone !== null && alone > 0.6 * cost;
      const small = extra < 0.35 * cost;
      say('shafts', `${small ? 'It is the light shafts and smooth rays, not the storm' : 'More than half of it is the light shafts and smooth rays'}: they add ${f1(cost)} ms to a frame ${both ? `with the storm there, and ${f1(alone)} ms without it` : 'while the storm is there'}, and the storm alone adds ${f1(Math.max(0, extra))} ms.`, ['shafts', 'after-shafts', 'storm', 'before']);
      if (small) return end();
    }
  }

  // (What the storm's first seconds stand beside is the look just before it came. Where something else slowed that one and then went, its
  // going would pass for the storm's: its share is taken off the storm's first seconds too.)
  const without = (run.slowStart ?? run.readings).find((r) => r.id === 'before')?.frame ?? F0;
  const others = Math.max(0, without - F0);
  // (One slow second alone is a hitch, which the summary's longest frame tells; two and more on end are a slowness somebody sees, and so is
  // a tenth of the minute spread over it.)
  if (M !== null && M.slow >= 2 && M.early - without > 1 && M.early - others - M.late > 0.5 * (M.early - without)) {
    const all = M.from <= 2 && M.to >= M.of;
    const when = all ? 'all through the storm\'s first minute' : M.from <= 2 ? `for the first ${M.to} seconds after the storm is put there` : `for ${M.slow} seconds after the storm is put there (from its second ${M.from} to its second ${M.to})`;
    const cause = M.building >= M.to - 2 && M.building > 1 ? '; the game was still building the storm\'s drawing then' : M.lighting >= M.to - 2 && M.lighting > 1 ? '; the light in the clouds was being worked out anew then' : '';
    if (M.slow >= 0.6 * (M.to - M.from + 1)) say('passes', `The slowness passes: ${when} a frame takes ${f1(M.early)} ms, and ${all ? 'later' : 'then'} ${f1(M.late)} ms (${f1(without)} without a storm), so it is something done once as the storm comes${cause}.`, []);
    else if (M.slow >= 0.1 * M.of) say('comes', `A slowness comes and goes: in ${M.slow} of the storm's first ${M.of} seconds, spread over them, a frame takes ${f1(M.early)} ms, and in the others some ${f1(M.late)} (${f1(without)} without a storm).`, []);
  }

  // (What the sky's own small storms cost, by the two looks that lie side by side at the end.)
  const calm = () => {
    const small = T('after') === null || T('after-none') === null ? null : T('after') - T('after-none');
    if (small !== null && small > Math.max(2, 2 * noise, extra)) say('calm', `The small storms the sky keeps of its own cost more than the big one does: with those switched off as well ${what} ${f1(T('after-none'))} ms, with them ${f1(T('after'))}.`, ['after', 'after-none']);
  };
  const passed = said.some((s) => s.rule === 'passes');
  const The = passed ? 'Once it stands, the' : 'The';

  if (S0 - S > Math.max(2, 2 * noise)) {
    say('quicker', `${passed ? 'Once the storm stands' : 'With the storm there'} ${what} less than without it (${f1(S)} against ${f1(S0)} ms), so something else slowed the looks without it, and what the storm costs cannot be told.`, ['storm', 'before']);
    return end();
  }
  if (clock === 'card' && jumped >= 1) {
    // (What the card's work, or the processor's, must last longer than for the screen to wait that many steps.)
    const needs = (Math.round(F / step) - 1) * step;
    if (S < 0.9 * needs) {
      const own = R.storm.main > 0.9 * needs ? `the processor's own work for a frame grows from ${f1(R.before.main)} to ${f1(R.storm.main)} ms` : 'the frame waits for something else';
      say('waits', `It is not the graphics card: a frame takes ${f1(F)} ms with the storm and ${f1(F0)} without, and the card works for only ${f1(S)} of them (${f1(S0)} without); ${own}.`, ['storm', 'before']);
      return end();
    }
    if (extra < 2 && extra < 0.2 * S0) {
      say('tips', `${The} storm itself costs little, but it takes a frame over one of the screen's steps: the card works ${f1(S)} ms with it and ${f1(S0)} ms without, and as this screen shows frames only every ${f1(step)} ms, a frame then lasts ${f1(F)} ms in place of ${f1(F0)}.`, ['storm', 'before']);
      calm();
      return end();
    }
  }
  if (extra < 2 && extra < 0.2 * S0 && 2 * noise <= Math.max(2, 0.2 * S0) && !(steps && jumped >= 1)) {
    // (Not of a storm the card was taken away under: what stopped it is not in the frames that were still read.)
    if (run.lost?.by !== 'card') say('little', `${The} storm costs little on this computer: ${what} ${f1(S)} ms with it and ${f1(S0)} ms without.`, ['storm', 'before']);
    calm();
    return end();
  }
  if (extra < 2 * noise || (clock === 'busy' && jumped >= 1 && extra < 2)) {
    if (steps && clock !== 'card') say('unsure', jumped >= 1
      ? `What the storm costs cannot be told closely here: a frame takes ${f1(F)} ms with it and ${f1(F0)} ms without, but this screen shows frames only every ${f1(step)} ms, so anything from next to nothing up to ${f1((jumped + 1) * step)} ms of work would do that, and the card keeps no exact clock: no cause can be named from it.`
      : `${The} storm does not make frames longer here: ${f1(F)} ms with it and ${f1(F0)} ms without. This screen shows frames only every ${f1(step)} ms and the card keeps no exact clock, so what it costs under one such step cannot be told.`, ['storm', 'before']);
    else say('unsure', `What the storm costs is too small to tell what it is: ${what} ${f1(S)} ms with it and ${f1(S0)} ms without, and looks at the very same thing lie up to ${f1(2 * noise)} ms apart here.`, ['storm', 'before']);
    calm();
    return end();
  }
  if (!said.length && T('after') !== null && T('after') - S0 > Math.max(0.5 * extra, 2 * noise)) {
    say('stays', `Taking the storm away again did not bring the speed back (${f1(T('after'))} ms against ${f1(S0)} before it came), so it is not only the storm being drawn: the computer grew hot or slowed itself down, or something was left behind.`, ['after', 'before']);
    return end();
  }

  const bare = like('off') !== null && T('before-off') !== null ? like('off') - T('before-off') : null;
  if (bare !== null && share(bare) > 0.5) {
    const own = num(R.storm.main) && num(R.before.main) ? R.storm.main - R.before.main : null;
    if (own !== null && own > 0.5 * extra) say('other', `It is not the graphics card and not the clouds' drawing: the processor's own work for a frame grows from ${f1(R.before.main)} to ${f1(R.storm.main)} ms while the storm is there, and switching the clouds off does not bring that back.`, ['storm', 'before', 'off', 'before-off']);
    else {
      // (A frame longer than the screen's step for which the card works less than half the time is not the card's doing. Said only by an exact clock.)
      const o = R.off;
      const idle = exact(o) && o.card < 0.5 * o.frame && o.frame > 1.3 * (step ?? o.frame);
      say('other', `Most of it is not the clouds' drawing: the storm costs ${f1(extra)} ms a frame with the clouds drawn and ${f1(bare)} with them switched off${idle ? `, and the graphics card then works for only ${f1(o.card)} of the ${f1(o.frame)} ms a frame takes, so the frame waits for something else than the card` : ''}.`, ['off', 'before-off', 'storm', 'before']);
    }
    return end();
  }

  const away = like('away') !== null && T('before-away') !== null ? share(like('away') - T('before-away')) : null;
  // The smallest clouds' picture that was read, and what the sky without the storm is at that size: read at the smallest, else worked out
  // between that (or the clouds switched off) and the whole picture, since a sky without the storm goes by its points.
  const least = T('before-small') !== null ? [T('before-small'), SMALLER[0][1] ** 2] : T('before-off') !== null ? [T('before-off'), 0] : null;
  const plainAt = (w) => least[0] + ((S0 - least[0]) * (w * w - least[1])) / (1 - least[1]);
  const [size, w, left] = SMALLER.find(([id]) => least !== null && like(id) !== null) ?? [null];
  const small = size === null ? null : like(size) - plainAt(w);
  // (How far it falls of how far it would with the points gone: 1 where it goes with their number, 0 where it does not move.)
  const falls = small === null ? null : Math.min(1, Math.max(0, (1 - small / extra) / (1 - w * w)));
  const cloudsAre = bare !== null && share(bare) <= 0.35;
  const sizes = small === null ? '' : `it costs ${f1(extra)} ms a frame at the full size of the clouds' picture and ${f1(Math.max(0, small))} ms with ${left} of its points`;
  const awayMs = away === null ? null : Math.max(0, away * extra);
  const bySize = [size, T('before-small') !== null ? 'before-small' : 'before-off', 'storm', 'before'];
  const byAway = ['away', 'before-away'];
  const byOff = ['off', 'before-off'];
  if (away !== null && away >= 0.6 && falls !== null && falls <= 0.35) {
    const map = passGrew(R.before.computes, R.storm.computes, (k) => /clouds/.test(k));
    const known = exact(R.storm) && map > 0.4 * extra ? ' (the clouds\' map and light, by the card\'s own clock)' : '';
    say('once', `The storm costs the same when you look away (${f1(awayMs)} of ${f1(extra)} ms), and a smaller clouds' picture saves little, so it is something worked out once a frame and not the drawing of what you see${known}.`, [...byAway, ...bySize]);
  } else if (away !== null && away >= 0.6 && falls !== null) {
    say('program', `${cloudsAre ? 'It is' : 'Most of it is'} the drawing of the clouds, the whole sky's and not only the storm's: ${sizes}, and nearly the same when you look away from it (${f1(awayMs)} ms), so every point of the clouds pays for it wherever you look.`, [...byAway, ...bySize, ...byOff]);
  } else if (falls !== null && falls >= 0.6) {
    say('points', `The storm's time falls with the number of pixels, so it is the drawing of the clouds itself: ${sizes}${away === null ? '' : `, and ${f1(awayMs)} ms when you look away`}.`, [...bySize, ...(away === null ? [] : byAway)]);
  } else if (falls !== null && falls <= 0.35 && away !== null && away <= 0.4) {
    say('slowest', `It is the drawing of the clouds where the storm stands, but it hardly falls with the number of pixels: ${sizes}, which fits a few very slow points in the storm that all the others wait for.`, [...bySize, ...byAway]);
  } else if (falls !== null && cloudsAre && away !== null && away <= 0.4) {
    say('partly', `It is the drawing of the clouds, and only a part of it goes with the number of pixels: ${sizes}; the rest fits points in the storm so slow that the others wait for them.`, [...bySize, ...byOff, ...byAway]);
  } else if (falls !== null && cloudsAre && away !== null) {
    say('mixed', `It goes with the clouds switched off, but it is more than one thing: ${sizes}, and ${f1(awayMs)} ms when you look away, so a part of it is there wherever you look and a part only where the storm stands.`, [...bySize, ...byOff, ...byAway]);
  } else if (cloudsAre) {
    say('clouds', `It is the clouds: the storm costs ${f1(extra)} ms a frame with them drawn and ${f1(Math.max(0, bare))} with them switched off${small === null ? '' : `, ${f1(Math.max(0, small))} with ${left} of their points`}${away === null ? '' : `, ${f1(awayMs)} when you look away`}; too little else was read to say which part of them.`, [...byOff, 'storm', 'before']);
  } else if (bare === null && away === null && small === null) {
    say('only', `The storm costs ${f1(extra)} ms a frame (${f1(S)} with it and ${f1(S0)} without); too little else was read to say what it is.`, ['storm', 'before']);
    return end();
  } else {
    say('none', `The numbers do not point to one thing: the storm costs ${f1(extra)} ms a frame${bare === null ? '' : `, ${f1(Math.max(0, bare))} of them with the clouds switched off`}${away === null ? '' : `, ${f1(awayMs)} when you look away`}${small === null ? '' : ` and ${f1(Math.max(0, small))} with ${left} of the clouds' points`}.`, ['storm', 'before']);
    return end();
  }
  calm();

  // The new storm beside our own.
  if (run.shape?.drawn !== false) {
    const ours = like('ours') === null ? null : like('ours') - S0;
    const pieces = like('pieces') === null ? null : like('pieces') - S0;
    if (ours !== null && share(ours) >= 0.75) say('both', `Our own storm in the same place costs ${share(ours) >= 0.9 ? '' : 'nearly '}as much (${f1(ours)} ms against ${f1(extra)}), so it is big storms in general and not the new storm's shape.`, ['ours', 'storm', 'before']);
    else if (ours !== null && share(ours) <= 0.5) {
      const why = pieces === null ? 'so it is the new storm itself' : share(pieces) >= 0.75 ? `and the new storm's drawing with our own storm's shape in it costs ${f1(pieces)}, so it is the longer drawing the new storm needs${said.some((s) => s.rule === 'program') ? ', which all the clouds have while it stands,' : ''} and not its shape` : share(pieces) <= 0.5 ? `and so does the new storm's drawing with our own storm's shape in it (${f1(pieces)}), so it is the new storm's shape` : 'so it is the new storm itself';
      say('new', `Our own storm in the same place costs only ${f1(Math.max(0, ours))} ms against ${f1(extra)}, ${why}.`, ['ours', 'pieces', 'storm', 'before']);
    }
  }
  return end();
}

/** Whether any reading the sentences lean on would not hold still. */
export function shaky(run, said) {
  const bad = new Set((run.readings ?? []).filter((r) => r.strays || (r.waits ?? []).length || r.errors > 0).map((r) => r.id));
  return said.some((s) => s.leans.some((id) => bad.has(id)));
}

/** The most the storm's own drawing may take over the ordinary one in a sky without the storm, ms a frame, for one drawing to serve both. */
export const ONE_DRAWING_MS = 2;
/**
 * The sky without the storm by the ordinary drawing (`plain`) and by the storm's own (`storms`), each looked at twice in turns: their times by the
 * run's clock, how much `more` the storm's own takes, by how much that may be `off` (half of what two looks at one thing lie apart, or a whole
 * step of the screen where nothing but its steps is there to go by), and the answer: `one` drawing can serve both, the storm keeps `two`, or `again`,
 * it cannot be told from this run. Null where either was not read, or only before its drawing stood.
 */
export function drawingsOf(run) {
  const { R, T, clock, step } = readyRun(run);
  const of = (...ids) => ids.filter((id) => T(id) !== null && !(R[id].waits ?? []).length).map(T);
  const plain = of('plain', 'plain-2');
  const storms = of('storms', 'storms-2');
  if (!plain.length || !storms.length) return null;
  const more = mean(storms) - mean(plain);
  const apart = Math.max(...[plain, storms].map((xs) => Math.max(...xs) - Math.min(...xs)));
  const hidden = clock === 'frame' && [...plain, ...storms].every((x) => onStep(x, step));
  const off = hidden ? step : apart / 2;
  return { plain, storms, more, apart, hidden, off, answer: more + off <= ONE_DRAWING_MS ? 'one' : more - off > ONE_DRAWING_MS ? 'two' : 'again' };
}
/** What the answer comes to, in words. */
const DRAWINGS_SAY = {
  one: () => `That is no more than ${ONE_DRAWING_MS} ms, so on this computer one drawing can serve both.`,
  two: () => `That is over ${ONE_DRAWING_MS} ms, so on this computer the storm needs a drawing of its own.`,
  again: ({ hidden, apart, off }) => `Whether that is over ${ONE_DRAWING_MS} ms cannot be told from this run (${hidden ? `the screen shows frames only every ${f1(off)} ms` : `looks at the very same thing lay up to ${f1(apart)} ms apart`}): the bench once more would help.`,
};

// ---- the packages the checkout asks for against those that are here

/**
 * `package-lock.json` against what npm wrote down as it last installed (`node_modules/.package-lock.json`): the packages the game itself
 * needs that are not there at all (`missing`), and those of another version than the checkout asks for (`other`). `has(name)` says whether a package's folder is there, for a folder npm wrote nothing down in.
 */
export function packagesOf(lockText, installedText, has) {
  const lock = JSON.parse(lockText).packages ?? {};
  let here = null;
  try { here = JSON.parse(installedText).packages ?? null; } catch { here = null; }
  const need = [...Object.keys(lock['']?.dependencies ?? {}), ...['vite', 'typescript'].filter((n) => n in (lock['']?.devDependencies ?? {}))];
  const missing = [];
  const other = [];
  for (const n of need) {
    const want = lock[`node_modules/${n}`];
    if (!has(n)) { missing.push(n); continue; }
    const is = here?.[`node_modules/${n}`];
    if (want && is && (want.version !== is.version || want.resolved !== is.resolved)) other.push(n);
  }
  return { missing, other };
}

// ---- the summary

/** A pass by its name in the game, in words anyone reads. */
const PASS_WORDS = [
  [/^chain: clouds\.march/, 'the clouds\' drawing'], [/^chain: clouds\.resolve/, 'the clouds\' smoothing'], [/^chain: clouds\.composite/, 'the clouds laid over the land'], [/^chain: clouds/, 'the clouds\' other steps'],
  [/clouds\.bake/, 'the clouds\' light'], [/clouds\.(map|storm|slice)/, 'the clouds\' map'], [/^compute: fx\.gpu\.clouds/, 'the clouds\' map and light'], [/air\.haze/, 'the haze\'s light'], [/^compute: fx\.gpu\.eye/, 'the eye\'s adjusting'], [/^compute/, 'other computing'],
  [/^cascade|shadows/, 'the sun\'s shadows'], [/^world pass/, 'the land and what stands on it'], [/^weather/, 'the rain'], [/^air/, 'the haze and the sky'], [/ssao/, 'the shade in corners'], [/bloom/, 'the glow round lights'], [/^chain/, 'the picture\'s last steps'],
];
const passWord = (k) => PASS_WORDS.find(([re]) => re.test(k))?.[1] ?? 'the rest';
/** A reading's passes summed by the words above. */
export function passSums(r) {
  const out = {};
  for (const [k, v] of [...Object.entries(r?.passes ?? {}), ...Object.entries(r?.computes ?? {})]) if (num(v)) { const w = passWord(k); out[w] = (out[w] ?? 0) + v; }
  return out;
}

const yes = (x, a, b) => (x === true ? a : x === false ? b : null);
const ms = (x) => (num(x) ? `${f1(x)} ms` : 'not read');

/** The summary: about forty lines at the most, each number with its unit, no name anyone would have to look up. */
export function summaryOf(run) {
  const A = readyRun(run);
  const { R, T, S, S0, F, like, extra, clock, step } = A;
  const L = [];
  const ranOut = (r) => (r?.waits ?? []).length > 0;
  const mark = (id) => `${R[id]?.strays ? '*' : ''}${ranOut(R[id]) ? '^' : ''}`;
  const v = (id) => (T(id) === null ? '?' : `${f1(T(id))}${mark(id)}`);
  const beside = (id) => (like(id) === null ? '?' : `${f1(like(id))}${mark(id)}`);
  /** A line of numbers, left out where a run that ended early read none of them. */
  const line = (ids, words) => { if (ids.some((id) => T(id) !== null)) L.push(`  ${words}`); };

  if (run.shape && run.shape.drawn === false) L.push(`THE BIG STORM'S OWN SHAPE COULD NOT BE DRAWN (${run.shape.why ?? 'the game does not say why'}): everything below is our own storm instead.`);
  const m = run.machine ?? {};
  L.push(`Storm bench ${run.started ?? ''}, build ${run.build?.head?.slice(0, 8) ?? '?'}${run.build?.dirty ? ` with ${run.build.dirty} files changed` : ''}, ${run.took ? `${(run.took / 60000).toFixed(1)} minutes` : 'not finished'}`);
  const card = run.card ? [run.card.description, run.card.vendor, run.card.architecture].filter(Boolean).join(' ') : null;
  L.push(`Computer: ${m.cpu ?? '?'}, ${m.memGb ?? '?'} GB, ${m.platform === 'darwin' ? 'macOS' : m.platform === 'win32' ? 'Windows' : m.platform ?? '?'} (system ${m.release ?? '?'}), ${run.browser ?? 'Chrome'}${card ? `; graphics: ${card}` : ''}`);
  const sc = run.screen;
  const slices = run.starts?.march?.raisedSteps;
  if (sc) L.push(`Picture: ${sc.whole === false ? 'a part of the screen' : 'the whole screen'}, ${sc.css?.join(' x ')} at ${sc.dpr} (drawn at ${sc.canvas?.join(' x ') ?? '?'}), ${step ? `${Math.round(1000 / step)} a second at most` : 'its rate not read'}. Dantooine at noon from ${VIEW_UP_M} m up, Quality High${num(slices) ? ` with the clouds cut into ${slices} slices` : ''}, the storm ${STORM_KM} km ahead, the light shafts and smooth rays ${run.shaftsHere === false ? 'not in this build' : 'off'}, the clouds not giving way.`);
  const P = run.power ?? {};
  const state = [yes(P.battery, 'ON BATTERY', 'on mains power'), yes(P.saving, 'SAVING POWER (Low Power Mode)', 'not saving power'), yes(P.hot, 'HELD BACK BY HEAT', 'not held back by heat')].filter(Boolean);
  const off = [];
  if (P.battery === true || P.saving === true || P.hot === true) off.push('the computer was not at its full speed');
  if (run.browsers?.length) off.push(`${run.browsers.join(' and ')} ${run.browsers.length > 1 ? 'were' : 'was'} open besides (the game in it, if it ran there, takes its share)`);
  if (run.tier && run.tier !== 'High') off.push(`the quality stands at ${run.tier} and not at High`);
  if (run.hidden) off.push('the bench\'s window was hidden for a while');
  if (run.packages?.other?.length) off.push(`the packages in this folder are not those this build asks for (${run.packages.other.join(', ')}; npm install brings them)`);
  L.push(`State: ${state.length ? state.join(', ') : 'power and heat cannot be read here'}${num(run.freeGb) ? `, ${run.freeGb} GB of memory free` : ''}.${off.length ? ` The numbers may be off: ${off.join('; ')}.` : ''}`);
  L.push('');
  const said = pointsTo(run);
  L.push('WHAT IT POINTS TO');
  for (const s of said) L.push(`  ${s.words}`);
  if (shaky(run, said)) L.push('  One of the readings this leans on would not hold still, so take it as a hint.');
  L.push('');
  L.push(`THE NUMBERS. ${clockSays(A)}`);
  const rate = (ms) => (num(ms) ? ` (${fps(ms)} frames a second)` : '');
  L.push(`  No storm ${v('before')} ms${rate(R.before?.frame)}. The storm there ${S === null ? '?' : f1(S)} ms${rate(F)}${R.storm?.ofTheMinute ? ', by its first minute alone' : ''}${extra === null ? '' : `: ${f1(Math.abs(extra))} ms ${extra < 0 ? 'less' : 'more'}`}.${R.before?.state?.storm?.inReach > 0 ? ` (The sky keeps ${R.before.state.storm.inReach} small storm${R.before.state.storm.inReach > 1 ? 's' : ''} of its own either way, the nearest ${f1(R.before.state.storm.nearestKm)} km off.)` : ''}`);
  const rows = (run.minute?.rows ?? []).filter((r) => num(r.ms));
  if (rows.length) {
    const five = [];
    for (let s = 0; s < 60; s += 5) { const part = rows.filter((r) => r.s > s && r.s <= s + 5); five.push(part.length ? f1(mean(part.map((r) => r.ms))) : '-'); }
    while (five.length && five.at(-1) === '-') five.pop();
    const was = (run.slowStart ?? run.readings ?? []).find((r) => r.id === 'before')?.worst;
    const M = minuteOf(run.minute.rows);
    L.push(`  Its first minute, each five seconds, from frame to frame: ${five.join(' ')} ms; the longest single frame ${f1(Math.max(...rows.map((r) => r.worst ?? r.ms)))} ms${num(was) ? `, against ${f1(was)} in the few seconds before it came` : ''}.${M?.building > 1 ? ` The storm's drawing was being built until second ${M.building}.` : ''}`);
  }
  const D = drawingsOf(run);
  if (D !== null) L.push(`  The clouds' drawing three ways, the last two in turns: the storm by its own ${f1(S)} ms; the sky without it by the ordinary one ${['plain', 'plain-2'].map(v).join(' and ')}, by the storm's own ${['storms', 'storms-2'].map(v).join(' and ')}, ${f1(Math.abs(D.more))} ms ${D.more < 0 ? 'less' : 'more'}. ${DRAWINGS_SAY[D.answer](D)}`);
  else if (run.stormsHere === false) L.push('  This build cannot draw a sky without the storm by the storm\'s own drawing, so what that takes was not read.');
  if (run.shape?.drawn !== false) line(['ours', 'pieces'],`Our own storm in the same place ${beside('ours')} ms. The new storm's drawing with our own storm's shape in it ${beside('pieces')} ms.`);
  line(['away', 'ground', 'before-away', 'before-ground'], `Turned away from it ${beside('away')} ms (${v('before-away')} without a storm). Looking at the ground ${beside('ground')} ms (${v('before-ground')} without).`);
  line(['km-40', 'km-70', 'over'], `Overhead ${beside('over')} ms, ${STORM_KM} km off ${f1(S)}, 40 km ${beside('km-40')}, 70 km ${beside('km-70')}.`);
  line(['off', 'before-off'], `The clouds switched off with the storm still there ${beside('off')} ms (${v('before-off')} without a storm).`);
  line(['size-70', 'size-50', 'size-35', 'before-small'], `The clouds' picture at its full size ${f1(S)} ms, at 0.7 of it ${beside('size-70')}, at 0.5 ${beside('size-50')}, at 0.35 ${beside('size-35')} (${v('before-small')} without a storm).`);
  const parts = [['steps-128', 'half the steps from the eye into the clouds'], ['steps-64', 'a sixth of them'], ['reach-40', 'storms drawn to 40 km only'], ['live-1', 'the light near a point looked up once in place of three times']].filter(([id]) => T(id) !== null);
  if (parts.length) L.push(`  Less work in the clouds' drawing: ${parts.map(([id, w]) => `${w} ${beside(id)}`).join(', ')} ms.`);
  const once = [['light-slow', 'the clouds\' light ten times more slowly'], ['light-off', 'that light worked out at every point instead'], ['map-whole', 'the clouds\' map whole in every frame'], ['shade-off', 'no cloud shadow on the land']].filter(([id]) => T(id) !== null);
  if (T('map-whole') === null && num(R['map-whole']?.map?.ms)) once.push(['map-whole', 'the clouds\' map written whole, by itself,', f1(R['map-whole'].map.ms)]);
  if (once.length) L.push(`  What is worked out beside the drawing: ${once.map(([id, w, x]) => `${w} ${x ?? beside(id)}`).join(', ')} ms.`);
  const rest = [['flash', 'a lightning flash held'], ['suns', 'the sun\'s shadows kept close']].filter(([id]) => T(id) !== null).map(([id, w]) => `${w} ${beside(id)}`);
  if (rest.length) L.push(`  Weather and shadows: ${rest.join(', ')} ms.`);
  // (Under the rain it can be the processor that sets the pace, which the card's time says nothing of: the frame's own length stands beside.)
  const under = [['rain', 'with its rain falling'], ['rain-dry', 'the rain not drawn'], ['rain-wet', 'the ground wet']].filter(([id]) => T(id) !== null).map(([id, w]) => `${w} ${v(id)}${clock === 'frame' ? '' : ` (${f1(R[id].frame)} from frame to frame)`}`);
  if (under.length) L.push(`  On the ground under it: ${under.join(', ')} ms${R.rain?.state?.sky?.falls < 0.5 ? '; hardly any rain fell there' : ''}.`);
  if (T('shafts') !== null) L.push(`  The light shafts and smooth rays on: ${v('shafts')} ms with the storm (${v('storm-5')} just before), ${v('after-shafts')} without it (${v('after')} just before).`);
  if (R.give) L.push(`  The clouds giving way under load: they settle at ${!num(run.give?.picture) ? '? of their size' : run.give.picture > 0.99 ? 'their full size' : `${run.give.picture.toFixed(2)} of their size`}${run.give?.still === false ? ' (still moving after twelve seconds)' : ''}, and a frame is ${ms(R.give.frame)}${rate(R.give.frame)}.`);
  // (Without the big storm the sky is drawn as one that has storms, for its small ones: only with those gone too is it a calm sky.)
  line(['after', 'after-none'], `The storm taken away again ${v('after')} ms${rate(R.after?.frame)}${T('after-none') !== null ? `; the sky's own small storms switched off as well, a calm sky, ${v('after-none')}` : ''}.`);
  line(['near-only'], `No storm, and only the clouds within 2 km drawn, in 32 slices: ${v('near-only')} ms${rate(R['near-only']?.frame)}.`);
  const pr = (id) => R[id]?.main;
  L.push(`  The processor's part of a frame: ${ms(pr('before'))} without a storm, ${ms(pr('storm'))} with it. Memory of the page ${R.before?.heapMb ?? '?'} MB without a storm, ${R.storm?.heapMb ?? '?'} with it, ${R.after?.heapMb ?? '?'} at the end.`);
  // (Every number of a clock that cannot be believed stays in results.json: here the largest of them would be taken for the cause.)
  if (exact(R.before) && exact(R.storm)) {
    const a = passSums(R.before);
    const b = passSums(R.storm);
    const rows = [...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, a[k] ?? 0, b[k] ?? 0]).filter(([, x, y]) => x >= 0.05 || y >= 0.05).sort((x, y) => Math.abs(y[2] - y[1]) - Math.abs(x[2] - x[1]) || y[2] - x[2]).slice(0, 5);
    L.push(`  By the card's own clock, without a storm and with it: ${rows.map(([k, x, y]) => `${k} ${f1(x)} and ${f1(y)}`).join(', ')} ms.`);
  } else if (R.before?.passes && (R.storm?.passes || R.storm?.ofTheMinute)) {
    const r = R.storm.passes ? R.storm : R.before;
    const all = sum(r.passes);
    L.push(R.storm.passes || r.coarse ? `  This card's own clock cannot be used${all > 1.1 * r.frame ? ` (the parts of a ${f1(r.frame)} ms frame add up to ${f1(all)} by it)` : ', being too rough'}, so no single part of the drawing is told apart.` : '  No single part of the drawing was read with the storm there.');
  } else L.push(`  The card's own clock could not be read${R.storm?.why ? ` (${R.storm.why})` : ''}, so no single part of the drawing is told apart.`);
  const notes = [];
  const stray = (run.readings ?? []).filter((r) => r.strays).map((r) => STEPS.find((s) => s.id === r.id)?.say ?? r.id);
  if (stray.length) notes.push(`* read twice and still not steady: ${stray.join('; ')}`);
  const built = (run.readings ?? []).filter((r) => r.built > 0).map((r) => STEPS.find((s) => s.id === r.id)?.say ?? r.id);
  if (built.length) notes.push(`drawings were being built during: ${built.join('; ')}`);
  const early = (run.readings ?? []).filter(ranOut).map((r) => `${STEPS.find((s) => s.id === r.id)?.say ?? r.id} (after ${num(r.waitedMs) ? Math.round(r.waitedMs / 1000) : '?'} s ${r.waits.join(' and ')})`);
  if (early.length) notes.push(`^ ran out of its waiting time and was read before all was ready: ${early.join('; ')}`);
  const others = (run.readings ?? []).filter((r) => r.world === true).map((r) => STEPS.find((s) => s.id === r.id)?.say ?? r.id);
  if (others.length) notes.push(`the game was still building other things as these were read: ${others.join('; ')}`);
  if (run.failed?.length) notes.push(`could not be read: ${run.failed.map((f) => `${STEPS.find((s) => s.id === f.id)?.say ?? f.id} (${f.why})`).join('; ')}`);
  if (run.skipped?.length) notes.push(`left out to end in time (a ? above): ${run.skipped.map((id) => STEPS.find((s) => s.id === id)?.say ?? id).join('; ')}`);
  if (run.slowStart || startWasOff(run.readings ?? [])) notes.push(`something else slowed the computer at first (${f1((run.slowStart ?? run.readings).find((r) => r.id === 'before')?.frame)} ms a frame before the storm came), so the first minute above is not the storm's alone; the looks without a storm are from the end`);
  if (run.plant) notes.push(`A SLOWNESS WAS PLANTED ON PURPOSE (${run.plant}): this is a trial of the bench itself`);
  for (const n of notes) L.push(`  ${n}.`);
  L.push('  A page cannot read how hot the card is, how many points it works on at once, or how many steps one point took.');
  return L.join('\n');
}
