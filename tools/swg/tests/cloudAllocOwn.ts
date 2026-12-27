// What the clouds' model makes a frame (pass 3, wave 1, maker M): the run's own frame (`CloudRun.frame`: the level in closed
// form, the drift summed on at each step's turn, six layers packed with mixes, the bands, the rings' plan, the regions, the
// map's tune) and the map's upload of those numbers into its uniforms (`CloudMapGpu.write`), each frame as the game makes
// them, the shared clock walking a second a frame so the schedule's steps turn and the drift's steps are summed inside the
// window, the camera moving, the level followed, held and let go. Over a window with no collection, the least of three clean
// windows kept. Not a test itself: `cloudAlloc.test.ts` runs it in twelve processes (`node --expose-gc --allow-natives-syntax`).
import { tuneSheets } from '../../../src/sky/clouds/cloudSheets.ts';
import v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import { Vector3, Vector4 } from 'three';
import { CLOUD_CLOCK, CLOUD_IN, CLOUD_RUN, cloudClockStep, cloudsDebug } from '../../../src/sky/clouds/cloudRun.ts';
import { CLOUD_TUNE } from '../../../src/sky/clouds/cloudTune.ts';
import { CloudMapGpu } from '../../../src/sky/clouds/cloudMapGpu.ts';
import { climateFor } from '../../../src/world/weatherSchedule.ts';
import { BAND_REACH, cleanLayer } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_GROUND, setGround } from '../../../src/sky/clouds/cloudGround.ts';
import { RAIN_ROWS } from '../../../src/world/rainHere.ts';
import { HERO_AGE, HERO_TUNE, type HeroHead } from '../../../src/sky/clouds/cloudHero.ts';
import { heroTableInto } from '../../../src/sky/clouds/cloudHeroGpu.ts';
import { HERO_NOW, HERO_RUN, heroStandAge } from '../../../src/sky/clouds/cloudHeroRun.ts';
import { STORM_STAND } from '../../../src/sky/clouds/cloudStormTable.ts';
import { bigStormsBetween } from '../../../src/sky/clouds/cloudHeroBorn.ts';
import { CARDS, CARD_ASK, CARD_LAY, CARD_MAKE, CARD_MAKING, CARD_MOST, CARD_PIECE, CARD_TUNE, K_ROWS, cardPieceDrawn, cardPieceInto, cardsInto } from '../../../src/sky/clouds/cloudCards.ts';
import { madeStorm } from './heroShapeMade.ts';
import { rainOn } from './worldRains.ts';

let scavenges = 0;
const watch = new PerformanceObserver((list) => {
  for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
});
watch.observe({ entryTypes: ['gc'] });
const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
const tick = () => new Promise((r) => setImmediate(r));

const I = CLOUD_IN;
I.tau = 1_796_000_000.5;
// The clouds' clock (4 December): the clock they read and real time, as the world writes them, the clouds' own worked from them.
const K = CLOUD_CLOCK;
K[0] = I.tau;
K[1] = I.tau + 12.25;
I.dayTime = 0.3;
I.camX = 120.5;
I.camZ = -340.5;
const run = CLOUD_RUN;
run.attach({ planetId: 'naboo', packId: 'naboo', weights: climateFor('naboo', 5), rain: rainOn('naboo'), groundY: 12.5, renderer: null });
run.setRegions([
  { x: 900, z: -400, r: 1500, kind: 'rain' },
  { x: -3000, z: 2000, r: 2500, kind: 'dust' },
]);
// The fixer's: a deck whose shares move with the level (its cuts and its band top worked each frame) and a layer clear at the
// lower levels (its count nought there, packed by arithmetic), as the starting decks have them.
const six = [
  { name: 'mix3', types: ['stratocumulus', 'cumulus', 'cumulonimbus'], shares: [[1, 1, 0.6, 0.3, 0.1], [1, 0.8, 0.6, 0.4, 0.2], [0, 0.1, 0.4, 0.6, 0.8]], cover: [0.6, 0.6, 0.6, 0.6, 0.6], base: 900, thickness: 9000 },
  { name: 'sheet', types: ['nimbostratus'], cover: [0, 0, 0.3, 0.7, 0.9], base: 500 },
  { name: 'mix2', types: ['cirrus', 'cirrocumulus'], shares: [2, 1], cover: [0.5, 0.5, 0.5, 0.5, 0.5], base: 8000, drift: 2.3, turn: 25 },
  { name: 'towers', types: ['cumulonimbus'], cover: [0.4, 0.4, 0.4, 0.4, 0.4], diurnal: 0.2 },
  { name: 'high heaps', types: ['cumulus'], base: 8000, cover: [0.5, 0.5, 0.5, 0.5, 0.5] },
  { name: 'veil', types: ['cirrostratus'], cover: [0.6, 0.6, 0.6, 0.6, 0.6] },
];
// With the word `cards` (`cloudCardsAlloc.test.ts`'s): the towers a storm deck, the one storm in it past where a storm is marched and its card laid, a new
// one of it being made in every frame, the eye walking a circle round where it was made from.
const CARDED = process.argv.includes('cards');
if (CARDED) six[3] = { name: 'Storm deck', types: ['cumulonimbus'], cover: [0, 0, 0, 0, 0] };
// Made whole as the console makes them (`cleanLayer`), then handed to the run.
run.setLayers(six.map((l) => cleanLayer(l, null)));
// Step 2's part A: the clouds' one scale at a fraction (the drifts, the stack, the map's metre dials and the rain's reads all fold
// it in): a whole scale could hide a number made where a fraction is written, as whole seconds once hid one.
run.setScale(0.73);
// Step 2's part B: sheets moved (situations' changes on cumulus and stratocumulus: a size, a lean, a stretch in the base, Raining's,
// the air's), so the frame's blend, the slow strengths and the rain's per-place Carving run their moved branches with the strengths
// live (its fix: the stretch a base's alone, a windy size and lean through the slow level the run averages each frame).
// Step 3's part 4: and cumulonimbus's Growing and Dying (each storm's own life by place: the card's storm block and the rain gate's
// Carving run their moved branches).
tuneSheets({ cumulus: { base: { erodeLow: 0.33, stretch: 0.4 }, evening: { erodeLow: 0.2, erodeHigh: 0.15, shapeTile: -2000 }, afternoon: { to: -0.1 }, windy: { lean: 0.3, shapeTile: -1500 }, raining: { density: 0.3 } }, stratocumulus: { humid: { density: 0.2, detailTile: 300 }, afterRain: { erodeHigh: -0.1 }, morning: { curlReach: 20 } }, cumulonimbus: { growing: { erodeLow: 0.1 }, dying: { erodeLow: 0.05, erodeHigh: 0.3, density: -0.3 } } });
// Pass 3, W2b part D: a ground under the clouds (a converted world has one), so the frame's plan and the rain's read at the camera
// run the ground's branch: a ridge and rolling hills round the camera's walk.
{
  const n = 129;
  const h = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = 12.5 + 700 * Math.exp(-(((-16384 + 256 * i - 3000) / 2500) ** 2) / 2) + 150 * Math.sin((-16384 + 256 * j) / 4000);
  // The W2b fixer: smoothed at the dial's start, as the game makes it, so the frame's check of the spread finds it made.
  setGround(CLOUD_GROUND, h, n, -16384, -16384, 256, 12.5, 'the allocation suite', 1500);
}
// The W2b fixer: the weather's rows in force (rain from the first level), so the frame reads them into the map's wet levels.
RAIN_ROWS.on = 1;
for (let k = 0; k < 5; k++) RAIN_ROWS.fall[k] = [0, 0.35, 0.6, 1, 1][k];
// The map's card side made as the game makes it (its pictures and graphs are three's objects; nothing is drawn here).
const map = new CloudMapGpu();
// Pass 3, wave 2 (maker B): the run's own dispatch measured (the upload, its whole-or-part choice by the rings' jump and the
// parts' turn), the card's compute a stand-in renderer that takes the list and draws nothing.
(map as unknown as { warmed: boolean }).warmed = true;
// The clouds' consolidation, C2.3: the upload works each band's reach from the layers' reaches the march's writer keeps (handed over as
// the march loads; here six of its kind, their ends fractions, so the upload's reach runs every frame).
if (!BAND_REACH.rch) BAND_REACH.rch = Array.from({ length: 6 }, (_, l) => ({ x: l % 2 === 0 ? 80000 : 50000, y: 44999.5, z: 400.25 + 900.5 * l, w: 3200.75 + 1500.25 * l }));
run.map = map;
run.renderer = { compute(_list: unknown): void {} };
const st = new Float64Array(2);
// Step 3's part 2: the storm table's frame runs in every one (its layers holding cumulonimbus at a moving clock, epochs turning, the
// window walked and moving with the camera), with one storm stood by hand in the towers layer (its forced slot's path) and a level held
// and let go between the windows below.
run.frame();
cloudsDebug({ storm: { at: 'here', age: 0.35, layer: 3 } });
// With the word `hero` (`cloudHeroAlloc.test.ts`'s): that storm wears a made shape and is drawn in it (the shape here, its programs landed), so the table's answer,
// the hero's numbers, its band, the slot our own storm steps aside in and the skip's bound of it are written every frame, the storm living life after life (one in 6000
// frames, its age told by its minutes) and coming and going past the reach.
const HERO = process.argv.includes('hero');
if (HERO) {
  const { packHero } = (await import('../../clouds/heroPack.mjs')) as unknown as { packHero: (name: string, s: unknown) => { head: HeroHead } };
  const { head } = packHero('A made-up storm', madeStorm());
  HERO_RUN.shape = { head, picture: null as never };
  HERO_RUN.number = 1;
  HERO_RUN.landed = 1;
  heroTableInto(head);
  cloudsDebug({ storm: { at: 'here', age: 0.35, layer: 3, shape: 'large-storm' } });
}
// (The vectors the card's uniforms are, and a camera's place: a plain record's fields may be boxed by any other record of its shape in the program.)
const AT = new Vector3(0.5, 0.5, 0.5);
const vecs = (n: number): Vector4[] => Array.from({ length: n }, () => new Vector4(0.5, 0.5, 0.5, 0.5));
const MAKE = vecs(CARD_MAKE);
const LAY = vecs(CARD_MOST * CARD_LAY);
const NOW = vecs(1)[0];
/** The frames with a card laid and one being made at once. */
const carded = new Float64Array(1);
if (CARDED) {
  CARD_TUNE.on = 1;
  CARD_TUNE.from = 30_000;
  CARD_ASK.can = CARD_ASK.lay = true;
  cloudsDebug({ storm: { at: 'here', km: 60, bearing: 40, age: 0.35, layer: 3 } });
}
// With the word `weather`: it is the weather's own storm instead, none stood by hand, at an eighth of a second a frame: born in the frames before the first window and
// alive through all of that one, gone in the second (the clock put before its birth, one of a rain that makes its life a little longer than a window).
const WEATHER = process.argv.includes('weather');
const TICK = new Float64Array([WEATHER ? 0.125 : 1]);
// (Without it the weather's big storms are out: at a second a frame each window is seventeen hours of the clock, and their keeper lays its storms ahead again once in
// eighteen, in a timer of its own, which would be the one thing a window made.)
if (!WEATHER) run.big.detach();
const drew = new Float64Array(1);
/** The hero's minutes since its birth. */
const old = new Float64Array(1);

/** One frame: the clock a second on, the camera along, the day on, the weather's own level now and then, the run, the upload. */
function frame(): void {
  st[0] += 1;
  K[0] += TICK[0];
  K[1] += TICK[0];
  cloudClockStep();
  I.dayTime = (I.dayTime + 0.00013) % 1;
  I.camX += 1.7 * TICK[0];
  I.camZ -= 0.9 * TICK[0];
  I.wLevel = 1.5 + Math.sin(st[0] * 0.001);
  I.wFollow = (st[0] & 1023) < 900 ? 1 : 0;
  if (WEATHER) I.wFollow = 1;
  else if (HERO) {
    old[0] += 0.0301;
    HERO_AGE[4] = old[0];
    heroStandAge();
    if (!(STORM_STAND[4] < 1)) {
      old[0] = 0;
      STORM_STAND[4] = 0;
    }
  }
  if (CARDED) {
    I.camX = 120.5 + 4000.25 * Math.sin(st[0] * 0.0031);
    I.camZ = -340.5 + 4000.25 * Math.cos(st[0] * 0.0031);
    // (The clouds drift the storm on: a window of these is some minutes of theirs, never the seventeen hours that would take it past the reach.)
    K[0] -= 0.99;
    K[1] -= 0.99;
  }
  run.frame();
  if (CARDED) {
    // The pass's own part of the numbers, and one card made whole; then a new one of it for ever half made.
    AT.x = I.camX;
    AT.y = I.camY;
    AT.z = I.camZ;
    cardsInto(AT, run.stackF, MAKE, LAY, NOW);
    cardPieceInto();
    if (CARD_PIECE[3] > 0) {
      if (NOW.z > 0.5) carded[0] += 1;
      if (CARD_ASK.made < 1 || CARDS[CARD_MAKING + K_ROWS] < 60) cardPieceDrawn();
      else CARDS[CARD_MAKING + K_ROWS] = 0;
    } else CARD_ASK.again = true;
  }
  // The upload and the dispatch's choice (pass 3, wave 2, maker B: `dispatch` writes the map's numbers, as `map.write` did here).
  run.dispatch();
  drew[0] += HERO_NOW[0];
}
function frames(n: number): void {
  for (let i = 0; i < n; i++) frame();
}
try {
  new Function('f', '%NeverOptimizeFunction(f)')(frames);
} catch {
  // Without the flag the loop is left to the compiler.
}
const N = 60_000;
interface Window {
  made: number;
  scavenges: number;
}
/** What one window of `N` frames makes, taken after the young space has been emptied. */
async function windowOf(): Promise<Window> {
  for (let i = 0; i < 10; i++) await tick();
  (globalThis as unknown as { gc: (o?: { type: string }) => void }).gc({ type: 'minor' });
  await tick();
  await tick();
  await tick();
  scavenges = 0;
  const before = young();
  frames(N);
  const made = young() - before;
  await tick();
  return { made, scavenges };
}
const better = (a: Window, b: Window): boolean => a.made >= 0 && (a.scavenges < b.scavenges || (a.scavenges === b.scavenges && a.made < b.made));
async function measure(warm: number): Promise<Window> {
  frames(warm);
  let best = { made: Infinity, scavenges: Infinity };
  // (The least of three clean windows. One that ends with less in the young space than it began with held a full collection, which would hide a number made: it
  // is no window, and another is taken, seven at the most.)
  for (let attempt = 0; attempt < 7; attempt++) {
    frames(2000);
    const got = await windowOf();
    if (better(got, best)) best = got;
    if (best.scavenges === 0 && (best.made === 0 || attempt > 1)) break;
  }
  return best;
}
if (WEATHER) {
  // The two windows again from the same birth, four times at the most, the least of each kept: the world come to anew each time, before it.
  // Its life is 130 minutes, begun 100 seconds before the first window (7500 of them) and over 50 before the second, with none after it until that is done.
  HERO_TUNE.grows = 60;
  const rains = bigStormsBetween(run.big.rule!, 1_796_000_000, 1_796_000_000 + 9000 * 3600);
  const next = rains.find((s, i) => i > 0 && s.rainsOut - s.grown === 55 * 60 && s.grown - rains[i - 1].rainsOut > 2 * 3600 && rains[i + 1].grown - s.rainsOut > 4 * 3600)!;
  let alive: Window = { made: Infinity, scavenges: Infinity };
  let end = alive;
  let lived = 0;
  let after = 0;
  const clean = (w: Window): boolean => w.scavenges === 0 && w.made < 0.05 * N;
  for (let attempt = 0; attempt < 4 && !(clean(alive) && clean(end)); attempt++) {
    K[0] = next.grown - 60 * 60 - 2400;
    cloudClockStep();
    I.camX = next.x;
    I.camZ = next.z;
    run.attach({ planetId: 'naboo', packId: 'naboo', weights: climateFor('naboo', 5), rain: rainOn('naboo'), groundY: 12.5, renderer: { compute(_list: unknown): void {} } });
    run.setLayers(six.map((l) => cleanLayer(l, null)));
    cloudsDebug({ storm: null });
    HERO_RUN.landed = 1;
    frames(20_000);
    drew[0] = 0;
    const a = await windowOf();
    lived = drew[0];
    if (better(a, alive)) alive = a;
    frames(2000);
    const b = await windowOf();
    after = drew[0] - lived;
    if (better(b, end)) end = b;
  }
  console.log(JSON.stringify({ frames: N, made: alive.made, scavenges: alive.scavenges, drew: lived, endMade: end.made, endScavenges: end.scavenges, endDrew: after, stands: STORM_STAND[0] }));
  process.exit(0);
}
const best = await measure(20_000);
if (CARDED) {
  console.log(JSON.stringify({ frames: N, made: best.made, scavenges: best.scavenges, drew: carded[0], cards: CARD_ASK.made }));
  process.exit(0);
}
if (HERO) {
  console.log(JSON.stringify({ frames: N, made: best.made, scavenges: best.scavenges, drew: drew[0] }));
  process.exit(0);
}
// A level held on this machine and let go between the windows, as the console does; measured again.
run.holdLevel(3);
const held = await measure(5_000);
run.holdLevel(null);
// The clouds' clock run faster (4 December's "Cloud clock speed", at a fraction): the drift's and the storms' steps turning many times
// a window, the clock worked from real time each frame.
CLOUD_TUNE.clockSpeed = 23.5;
const fast = await measure(5_000);
const fastTau = I.tau - K[0];
CLOUD_TUNE.clockSpeed = 1;
console.log(JSON.stringify({ frames: N, made: best.made, scavenges: best.scavenges, heldMade: held.made, heldScavenges: held.scavenges, fastMade: fast.made, fastScavenges: fast.scavenges, fastAhead: Math.round(fastTau), steps: run.drift.steps, level: Number(run.level.toFixed(3)), count: run.count }));
process.exit(0);
