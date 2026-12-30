// The blue of the clear sky, the haze alone, Taanab's air and Echo Base's sun, as the game's own code runs them under node, against
// the code before them (98e5f0e, written out of git and run beside the tree's):
//   - **unmoved, today's to the bit**: the ask the run posts its worker and the worker's answer to it, the record of every row of the
//     world's ordinary ground and the world's columns, on a made-up sky and on converted ones where this machine has them, with a
//     saved air and with none;
//   - **the slider is the fit's own number**: the clear air scatters by it, under every area alike, held to 2 and 6, and the noon
//     sun is as bright as before;
//   - **the haze slider moves the haze alone**: over its whole range the clean air's numbers are the same to the bit, fitted
//     under the world's own clear day (its saved air's visibility, else the start's);
//   - **no frame waits on it**: a dragged slider is one ask at a time, the sky in force standing until the answer, and a worker that
//     fails loses no number chosen while it worked;
//   - **the dial** says the number in force and where the painting put it, resets there, and writes nothing while untouched;
//   - **a world of several zones** (Kashyyyk) has a blue for each, and one zone's moves no other's sky;
//   - **a world seen from space** takes the chosen blue too, and stands at Earth's own law until one is chosen;
//   - **Taanab** is in the air's list, and **Echo Base** is no copy of Tatooine's sky, in the drafts or in a file saved from them.
//   node tools/swg/tests/airBlue.test.ts [--made] [--src=<folder>]
// `--made` reads the made-up sky alone (quick); `--src` tests another `src` in place of this tree's (a copy with a fault planted).
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { extractOldSrc, REPO } from './airTrees.ts';
// @ts-ignore a plain module of the converter's
import { decodePng } from '../png.mjs';

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

/** The commit before the slider. */
const BASE = '98e5f0e';
const OLD = extractOldSrc(BASE);
const NEW = process.argv.find((a) => a.startsWith('--src='))?.slice(6) ?? join(REPO, 'src');
process.on('exit', () => {
  try {
    rmSync(dirname(OLD), { recursive: true, force: true });
  } catch {
    /* a temporary folder the system clears in its own time */
  }
});
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [OLD, NEW], packageBase: join(REPO, 'package.json') } });

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (root: string, path: string): Promise<Any> => await import(pathToFileURL(join(root, path)).href);
interface Tree {
  Fit: Any;
  Par: Any;
  Run: Any;
  File: Any;
  Body: Any;
}
const treeOf = async (root: string): Promise<Tree> => ({
  Fit: await load(root, 'sky/air/airFit.ts'),
  Par: await load(root, 'sky/air/airParams.ts'),
  Run: await load(root, 'sky/air/airRun.ts'),
  File: await load(root, 'sky/look/bodiesFile.ts'),
  Body: await load(root, 'sky/bodies/bodyAir.ts'),
});
const O = await treeOf(OLD);
const N = await treeOf(NEW);
// (Kashyyyk's haze lights up evenly since 29 December, the owner's pick: the old code is told so, and all else of that world still has to be its own.)
O.Par.AIR_WORLDS.kashyyyk.mieG = N.Par.AIR_WORLDS.kashyyyk.mieG;
const F = N.Par.F;

function sameBits(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false;
  return true;
}

/** A stand-in for the browser's Worker: it keeps what it is posted, and the test answers with the function the worker runs. */
class Kept {
  static posted: Any[] = [];
  static made = 0;
  constructor() {
    Kept.made++;
  }
  onmessage: ((e: { data: Any }) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage(m: Any): void {
    Kept.posted.push(structuredClone(m));
  }
  terminate(): void {}
}
(globalThis as Any).Worker = Kept;

type Pictures = Map<string, { width: number; height: number; data: Uint8Array }>;
interface Sky {
  pack: string;
  planet: string;
  sunElevationDegrees: number;
  blocks: Any[];
  pics: Pictures;
}

/** One row of a made-up sky: a ramp of one clear colour, so its painting asks one power of the wavelength. */
function row(name: string, weatherIndex: number, colour: [number, number, number], fog = 0.0008): Any {
  const b = new Uint8Array(256 * 8 * 4);
  for (let i = 0; i < b.length; i += 4) {
    b[i] = colour[0];
    b[i + 1] = colour[1];
    b[i + 2] = colour[2];
    b[i + 3] = 164;
  }
  return { name, weatherIndex, ramp: { rows: 8, rgba: Buffer.from(b).toString('base64') }, fog: { enabled: true, min: fog / 2, max: fog }, gradientSky: null };
}
const WHITE: [number, number, number] = [200, 200, 180];
const PALE: [number, number, number] = [140, 165, 190];
const BLUE: [number, number, number] = [130, 160, 192];
const DEEP: [number, number, number] = [112, 154, 200];
/** Naboo's shape: the table opens with a swamp painted almost white, and the world's own area comes after it. */
const MADE: Sky = {
  pack: 'made', planet: 'naboo', sunElevationDegrees: 67.5, pics: new Map(),
  blocks: [row('swamp', 0, WHITE), row('swamp', 4, WHITE, 0.02), row('main_base', 0, BLUE), row('main_base', 2, BLUE, 0.004), row('main_base', 4, BLUE, 0.03), row('hills', 0, PALE), row('deep', 0, DEEP), row('grey', 0, [128, 128, 128])],
};

/** A converted sky where this machine has it (read only, nothing of it kept), or null. */
function converted(pack: string, planet: string): Sky | null {
  const dir = join(REPO, 'assets-private', pack);
  if (!existsSync(join(dir, 'sky.json'))) return null;
  const j = JSON.parse(readFileSync(join(dir, 'sky.json'), 'utf8'));
  const pics: Pictures = new Map();
  for (const b of j.blocks) {
    const f = b.weatherIndex === 0 ? b.gradientSky : null;
    if (!f || pics.has(f) || !existsSync(join(dir, f))) continue;
    const d = decodePng(readFileSync(join(dir, f)));
    pics.set(f, { width: d.width, height: d.height, data: d.rgba });
  }
  return { pack, planet, sunElevationDegrees: j.sunElevationDegrees, blocks: j.blocks, pics };
}
const REAL = process.argv.includes('--made') ? [] : ([converted('corellia', 'corellia'), converted('endor', 'endor'), converted('naboo', 'naboo'), converted('kashyyyk_rryatt_trail', 'kashyyyk'), converted('adventure2', 'adventure2')].filter((s) => s !== null) as Sky[]);

/** The ask a world's run posts its worker (its blue kept under `blueId`), and the worker's answer to it. */
function fitted(t: Tree, s: Sky, blueId = s.planet): { ask: Any; reply: Any } {
  const run = new t.Run.AirRun(s.planet, { sunElevationDegrees: s.sunElevationDegrees, blocks: s.blocks }, (f: string) => f, blueId);
  Kept.posted.length = 0;
  run.ask();
  const ask = Kept.posted[0];
  run.dispose();
  return { ask, reply: t.Fit.fitReply(ask, t.Fit.pictureSampler(s.pics)) };
}
const sameFit = (a: Any, b: Any): boolean => !a.error && !b.error && sameBits(a.depth, b.depth) && a.records.length === b.records.length && a.records.every((r: Float64Array, i: number) => sameBits(r, b.records[i]) && sameBits(a.psis[i], b.psis[i]));
/** The power of the wavelength a record's Rayleigh follows, read off its red and its blue: one number, or none where they differ. */
const powerOf = (r: Float64Array): number => {
  const e = N.Par.EARTH.rayleigh;
  const red = (4 * Math.log(r[F.rayR] / r[F.rayG])) / Math.log(e[0] / e[1]);
  const blue = (4 * Math.log(r[F.rayB] / r[F.rayG])) / Math.log(e[2] / e[1]);
  return Math.abs(red - blue) < 1e-9 ? (red + blue) / 2 : Number.NaN;
};
const clean = (r: Float64Array): number[] => [r[F.rayR], r[F.rayG], r[F.rayB], r[F.rayH], r[F.ozR], r[F.ozG], r[F.ozB], r[F.ozC], r[F.ozW]];
const rowOf = (s: Sky, name: string, weather = 0): number => s.blocks.findIndex((b) => b.name === name && b.weatherIndex === weather);

// ---------------------------------------------------------------- 1. unmoved, today's to the bit
{
  const saved = { air: { corellia: {}, endor: { visibilityKm: 20 }, naboo: { visibilityKm: 50 }, kashyyyk_main: { visibilityKm: 590 } } };
  let rows = 0;
  let same = true;
  const said: string[] = [];
  for (const file of [saved, null]) {
    for (const t of [O, N]) t.File.applyFileAir(file, null);
    // (with no saved air the start's clear day is every world's, so the small skies say it)
    for (const s of [MADE, ...REAL].filter((r) => file || r.blocks.length < 40)) {
      const a = fitted(O, s);
      const b = fitted(N, s);
      // (The base fitted every area to its own painting; the other areas wear the ordinary ground's air now, so its rows alone compare.)
      const main = s.blocks[N.Fit.mainClearRow(s.blocks)].name;
      const its = s.blocks.map((r, i) => (r.name === main ? i : -1)).filter((i) => i >= 0);
      if (a.reply.error || b.reply.error || !sameBits(a.reply.depth, b.reply.depth) || !its.every((i) => sameBits(a.reply.records[i], b.reply.records[i]) && sameBits(a.reply.psis[i], b.reply.psis[i]))) {
        same = false;
        said.push(s.pack);
      }
      rows += its.length;
    }
  }
  ok(same, `with the slider unmoved every row of the ordinary ground of ${REAL.length + 1} skies (${[MADE, ...REAL].map((s) => s.pack).join(', ')}) is the base's to the bit, records, columns and scattering tables, with a saved air and with none (${rows} rows${said.length ? `; not ${said.join(', ')}` : ''})`);
  for (const t of [O, N]) t.File.applyFileAir(saved, null);
  let bodies = true;
  for (const w of ['naboo', 'endor', 'corellia', 'talus', 'mustafar']) if (!sameBits(O.Body.bodyRecord({ kind: 'world', world: w }), N.Body.bodyRecord({ kind: 'world', world: w }))) bodies = false;
  ok(bodies, 'and so is the air of a world seen from elsewhere');
  for (const t of [O, N]) t.File.applyFileAir(null, null);
}

// ---------------------------------------------------------------- 2. the slider is the fit's own number
{
  const main = N.Fit.mainClearRow(MADE.blocks);
  ok(MADE.blocks[main].name === 'main_base' && N.Fit.mainClearRow([row('town', 0, BLUE), row('Global', 4, BLUE), row('Global', 0, BLUE), row('main_base', 0, BLUE)]) === 2 && N.Fit.mainClearRow([row('lvl1', 4, BLUE), row('lvl1', 0, BLUE), row('lvl3', 0, BLUE)]) === 1 && N.Fit.mainClearRow([]) === -1, "a world's main clear row is SWG's own `global`, else its `main_base`, never the swamp Naboo's table opens with; a world with neither takes its first clear row");
  const first = fitted(N, MADE);
  const own = first.reply;
  /** The power the painting of one area asks, were that area the world's ordinary ground. */
  const asked = (name: string): number => N.Fit.fitReply({ ...first.ask, clear: N.Fit.clearAirOf(MADE.blocks, name) }, null).painted;
  const each = ['swamp', 'hills', 'main_base', 'deep', 'grey'].map(asked);
  ok(own.painted === each[2] && each[0] < each[1] && each[1] < each[2] && each[2] < each[3] && each[4] === 4, `the paintings' own powers, read off their noons: ${['swamp', 'hills', 'main_base', 'deep', 'grey'].map((n, i) => `${n} ${each[i].toFixed(2)}`).join(', ')} (a grey painting says nothing: real clean air's 4)`);
  ok(own.words.every((w: Any) => w.power === own.painted) && own.records.every((r: Float64Array) => sameBits(clean(r), clean(own.records[main]))), "and every area's rows wear the ordinary ground's, so no walk turns the sky another blue");
  let law = true;
  let kept = true;
  let noon = 0;
  let drawn = 0;
  const el = (67.5 * Math.PI) / 180;
  const world = N.Par.worldRecord('naboo');
  N.Par.setVisibility(world, N.Par.clearDayOf('naboo'));
  const light = N.Fit.noonSunLuminance(world, el);
  for (const blue of [2, 2.5, 3, 4, 5, 6]) {
    N.Par.tuneAirDials({ naboo: { blue } });
    const r = fitted(N, MADE).reply;
    if (r.painted !== own.painted || Math.abs(powerOf(r.records[main]) - blue) > 1e-9) law = false;
    MADE.blocks.forEach((_b, i) => {
      if (Math.abs(powerOf(r.records[i]) - blue) > 1e-9 || Math.abs(r.words[i].power - blue) > 1e-9) kept = false;
    });
    // The noon sun through each clear row's air under the haze the fit held it in (the world's own at its clear day), against its
    // light through the world's own air there: the hold itself, exact.
    MADE.blocks.forEach((b, i) => {
      if (b.weatherIndex !== 0) return;
      const held = r.records[i].slice();
      held[F.mieS] = world[F.mieS];
      held[F.mieA] = world[F.mieA];
      noon = Math.max(noon, Math.abs(N.Fit.noonSunLuminance(held, el) / light - 1));
    });
    drawn = Math.max(drawn, Math.abs(N.Fit.noonSunLuminance(r.records[main], el) / N.Fit.noonSunLuminance(own.records[main], el) - 1));
  }
  ok(law, 'the main clear row scatters by the very number chosen, red and blue by one law, whatever it is, and the painting\'s own answer is still said');
  ok(kept, 'and every other area with it, in every weather: one number, one sky');
  // (As drawn it moves a little more: the haze is then set to the same distance through the green the law left, as it always was.)
  ok(noon < 1e-6 && drawn < 2e-3, `and every clear row's noon sun is held over the whole range (within ${noon.toExponential(1)} of the world's own; as drawn, its haze set after, within ${(100 * drawn).toFixed(3)}%): the hue moves, never the day's strength`);
  // The painting's number chosen by hand is the painting.
  N.Par.tuneAirDials({ naboo: { blue: own.painted } });
  ok(sameFit(own, fitted(N, MADE).reply), "the painting's own number chosen by hand is the unmoved sky to the bit: nothing is laid on top");
  N.Par.tuneAirDials({ naboo: { blue: 0 } });
  ok(sameFit(own, fitted(N, MADE).reply), 'and let go it is the unmoved sky again');
  const said = N.Par.tuneAirDials({ naboo: { blue: 9 } });
  const top = N.Par.airDialsOf('naboo').blue;
  const low = N.Par.tuneAirDials({ naboo: { blue: 1 } });
  ok(top === 6 && said.length === 1 && low.length === 1 && N.Par.airDialsOf('naboo').blue === 2 && N.Par.airDialsOf('corellia').blue === 0, `held to 2 and 6 and it says so ("${said[0]}"), one world alone`);
  N.Par.tuneAirDials({ naboo: { blue: 0 } });
}

// ---------------------------------------------------------------- 3. the haze slider moves the haze alone
{
  let same = true;
  let moved = true;
  for (const file of [null, { air: { naboo: { visibilityKm: 20 }, endor: { visibilityKm: 20 } } }]) {
    N.File.applyFileAir(file, null);
    // (Endor's own converted sky, whose blue the slider used to take with it, under the saved air of a hazy day)
    for (const s of [MADE, ...REAL.filter((r) => file !== null && r.pack === 'endor')]) {
      const start = fitted(N, s).reply;
      const day = N.Par.airDialsOf(s.planet).visibilityKm;
      for (const blue of [0, 5]) {
        N.Par.tuneAirDials({ [s.planet]: { blue, visibilityKm: day } });
        const at = blue ? fitted(N, s).reply : start;
        for (const km of s === MADE ? [0.2, 1, 8, 20, 40, 80, 150, 300] : [1, 80, 300]) {
          N.Par.tuneAirDials({ [s.planet]: { visibilityKm: km } });
          const r = fitted(N, s).reply;
          for (let i = 0; i < r.records.length; i++) if (!sameBits(clean(r.records[i]), clean(at.records[i]))) same = false;
          // (As far as the farthest day there is, which holds the haze alone.)
          const want = Math.min(km * r.words[N.Fit.mainClearRow(s.blocks)].visShare, N.Par.AIR_FARTHEST.km);
          if (Math.abs(N.Par.visibilityOf(r.records[N.Fit.mainClearRow(s.blocks)]) - want) > 1e-6 * want && km < 200) moved = false;
        }
      }
      N.Par.tuneAirDials({ [s.planet]: { blue: 0, visibilityKm: day } });
    }
  }
  ok(same, "over the haze slider's whole range (0.2 to 300 km) every row's clean air, its Rayleigh and its ozone, is the same to the bit, with a saved air and none, the blue unmoved and chosen");
  ok(moved, 'while the haze follows it');
  // What the clear day is: the saved air's visibility, held as the dial is, let go with the file.
  N.File.applyFileAir({ air: { endor: { visibilityKm: 20 }, lok: { visibilityKm: 910 } } }, null);
  const a = [N.Par.clearDayOf('endor'), N.Par.clearDayOf('lok'), N.Par.clearDayOf('corellia')];
  N.Par.tuneAirDials({ endor: { visibilityKm: 90 } });
  const live = N.Par.clearDayOf('endor');
  N.File.applyFileAir(null, null);
  ok(a[0] === 20 && a[1] === 300 && a[2] === N.Par.AIR_DIAL_START.visibilityKm && live === 20 && N.Par.clearDayOf('endor') === N.Par.AIR_DIAL_START.visibilityKm, `a world's own clear day is its saved air's visibility (Endor's ${a[0]} km, a saved 910 held to ${a[1]}), else the start's ${a[2]}; the live slider never moves it, and without the file it is the start's again`);
  N.Par.tuneAirDials({ endor: { visibilityKm: N.Par.AIR_DIAL_START.visibilityKm } });
}

// ---------------------------------------------------------------- 4. no frame waits on it: one ask at a time
{
  const THREE = await import('three');
  const day: Any = { sunDir: new THREE.Vector3(0, 0.9, 0.43).normalize(), moonDir: new THREE.Vector3(0, -0.9, -0.43).normalize(), isDay: true };
  const main = N.Fit.mainClearRow(MADE.blocks);
  const weights = new Float64Array(4);
  weights[0] = 1;
  const mix: Any = { mixLength: 1, mixBlock: () => MADE.blocks[main], mixWeights: weights };
  const L: Any = { main: new THREE.Color(), mainScale: 1, ambient: new THREE.Color(), ambientScale: 1, bounce: new THREE.Color(), bounceScale: 1, fill: new THREE.Color(), fillScale: 1, fog: new THREE.Color(), fogDensity: 0.01, clear: new THREE.Color(), shadow: new THREE.Color() };
  const run = new N.Run.AirRun('naboo', { sunElevationDegrees: 67.5, blocks: MADE.blocks }, (f: string) => f);
  const frame = (): void => {
    run.heightM = 10;
    run.overcast = 0;
    run.frame(day, mix, L);
  };
  const answer = (): void => (run as Any).worker.onmessage({ data: N.Fit.fitReply(Kept.posted[Kept.posted.length - 1], null) });
  Kept.posted.length = 0;
  run.ask();
  answer();
  frame();
  const before = run.twin.record.slice();
  ok(Math.abs(powerOf(before) - N.Par.AIR_PAINTED_BLUE.naboo) < 1e-9 && Kept.posted.length === 1 && Kept.posted[0].blue === 0 && Kept.posted[0].clearDayKm === N.Par.clearDayOf('naboo') && Number(N.Par.AIR_PAINTED_BLUE.naboo.toFixed(2)) === run.report().blue.painted, "a world's first fit is asked for with no blue chosen and its own clear day, and its answer says where the painting put it");
  for (let i = 0; i < 10; i++) {
    N.Par.tuneAirDials({ naboo: { blue: 4.5 + i * 0.1 } });
    frame();
  }
  ok(Kept.posted.length === 2 && Math.abs(Kept.posted[1].blue - 4.5) < 1e-12 && sameBits(run.twin.record, before), 'dragged through ten numbers while the worker works, one ask is posted and the sky in force stands: no frame waits');
  let landed = false;
  void run.ready(60000).then(() => (landed = true));
  answer();
  await new Promise((r) => setImmediate(r));
  frame();
  const mid = powerOf(run.twin.record);
  ok(Kept.posted.length === 3 && Math.abs(Kept.posted[2].blue - 5.4) < 1e-12 && Math.abs(mid - 4.5) < 1e-9 && !landed, `its answer is drawn (${mid.toFixed(2)}) and the number in force by then asked for (${Kept.posted[2].blue.toFixed(2)}); an arrival waiting waits for that one`);
  answer();
  await new Promise((r) => setImmediate(r));
  frame();
  ok(Kept.posted.length === 3 && Math.abs(powerOf(run.twin.record) - 5.4) < 1e-9 && landed, `and the last number is the one it ends on (${powerOf(run.twin.record).toFixed(2)}), nothing more asked`);
  // The haze slider beside it: the ask's clear day stands.
  N.Par.tuneAirDials({ naboo: { visibilityKm: 5 } });
  frame();
  ok(Kept.posted.length === 4 && Kept.posted[3].visibilityKm === 5 && Kept.posted[3].clearDayKm === N.Par.AIR_DIAL_START.visibilityKm && Kept.posted[3].blue === N.Par.airDialsOf('naboo').blue, 'a moved haze slider is asked for with the same clear day and the same blue');
  answer();
  // A saved air laid while it stands (the viewer's "draw as the game does"): fitted again under the new clear day, the haze slider
  // where the owner put it; and again when the file goes, though no dial moves then.
  N.Par.setClearDay('naboo', 25);
  frame();
  const under = Kept.posted.length === 5 && Kept.posted[4].clearDayKm === 25 && Kept.posted[4].visibilityKm === 5;
  answer();
  N.Par.setClearDay('naboo', null);
  frame();
  ok(under && Kept.posted.length === 6 && Kept.posted[5].clearDayKm === N.Par.AIR_DIAL_START.visibilityKm, 'a clear day that moves by itself is fitted again under, the haze slider standing where it was');
  answer();
  frame();
  // A worker that fails in the middle of a drag: the number chosen while it worked is asked for once more, of a new worker, so the
  // slider and the sky never part.
  N.Par.tuneAirDials({ naboo: { blue: 3 } });
  frame();
  N.Par.tuneAirDials({ naboo: { blue: 5.5 } });
  frame();
  const workers = Kept.made;
  const held = Kept.posted.length === 7;
  (run as Any).worker.onerror();
  frame();
  const once = Kept.posted.length === 8 && Math.abs(Kept.posted[7].blue - 5.5) < 1e-12 && Kept.made === workers + 1;
  answer();
  frame();
  ok(held && once && Kept.posted.length === 8 && Math.abs(powerOf(run.twin.record) - 5.5) < 1e-9 && run.report().blue.inForce === 5.5, 'dragged to 3 and on to 5.5, the worker failing on the 3: the 5.5 is asked for once more of a new worker and the sky ends on it');
  // One that fails with nothing waiting asks for nothing by itself (no loop), the report says the sky in force, and the next move asks.
  N.Par.tuneAirDials({ naboo: { blue: 3.2 } });
  frame();
  (run as Any).worker.onerror();
  for (let i = 0; i < 5; i++) frame();
  let over = false;
  void run.ready(60000).then(() => (over = true));
  await new Promise((r) => setImmediate(r));
  const quiet = over && Kept.posted.length === 9 && run.report().blue.inForce === 5.5 && Math.abs(powerOf(run.twin.record) - 5.5) < 1e-9;
  N.Par.tuneAirDials({ naboo: { blue: 3.4 } });
  frame();
  const next = Kept.posted.length === 10 && Math.abs(Kept.posted[9].blue - 3.4) < 1e-12;
  answer();
  frame();
  ok(quiet && next && Math.abs(powerOf(run.twin.record) - 3.4) < 1e-9 && run.report().blue.inForce === 3.4, 'a fit that failed with nothing waiting is not asked for in a loop and holds no arrival up, the report says the sky that stands, and the next move is fitted');
  run.dispose();
  N.Par.tuneAirDials({ naboo: { blue: 0, visibilityKm: N.Par.AIR_DIAL_START.visibilityKm } });
}

// ---------------------------------------------------------------- 5. the dial
{
  const D = await load(NEW, 'sky/air/airDials.ts');
  const U = await load(NEW, 'ui/dials.ts');
  const groups = [D.airDialGroup('naboo', 'Naboo'), D.airDialGroup('talus', 'Talus')];
  const set: Any = { helper: 'sky', title: 'x', groups, shipped: U.readDials(groups) };
  const d = groups[0].dials.find((x: Any) => x.key === 'air.naboo.blue');
  const far = groups[1].dials.find((x: Any) => x.key === 'air.talus.blue');
  const p = N.Par.AIR_PAINTED_BLUE.naboo;
  ok(d && d.min === 2 && d.max === 6 && d.get() === Number(p.toFixed(2)) && U.dialText(d) === `${p.toFixed(2)} SWG's painting` && !U.dialMoved(set, d) && U.movedLine(set) === '', `the slider starts where the painting put it ("${U.dialText(d)}"), 2 to 6, and untouched it is not moved and writes no line`);
  ok(far.get() === 4 && /not read yet: go there/.test(U.dialText(far)), `a world not stood on yet says so ("${U.dialText(far)}")`);
  ok(/2 is the palest, 4 is clean air as on Earth, 6 is bluer than real air gets/.test(d.note) && /Haze and smoke pale it and a red sun tints it/.test(d.note) && /It is one blue over the whole land/.test(d.note) && /Seen from space the planet is drawn at 4 until you move this, then at your number/.test(d.note), 'its words say what 2, 4 and 6 are, that haze and the sun change what one number looks like, that it is one blue over the whole land, and when the planet seen from space changes');
  const s0 = U.dialState(set, d);
  // The menu cuts a slider's side words at some twenty letters: whatever they say fits, the painting's number in it.
  const sides: string[] = [d.text(d.get()), far.text(far.get())];
  d.set(4.35);
  far.set(3);
  sides.push(d.text(d.get()), far.text(far.get()));
  far.set(4);
  U.resetDial(set, far);
  ok(sides.every((t) => t.length <= 22), `what stands beside the slider is short enough to be read whole (${sides.join(' | ')})`);
  const s1 = U.dialState(set, d);
  ok(d.get() === 4.35 && U.dialMoved(set, d) && U.dialText(d) === `4.35 SWG's: ${p.toFixed(2)}` && U.movedLine(set) === '__debug.sky({ air: { naboo: { blue: 4.35 } } })', `moved, it shows the number and where the painting put it ("${U.dialText(d)}"), and the copied line keeps it (${U.movedLine(set)})`);
  U.resetDial(set, d);
  ok(N.Par.airDialsOf('naboo').blue === 0 && d.get() === Number(p.toFixed(2)) && !U.dialMoved(set, d), 'its reset goes back to the painting, no number kept');
  U.putDialState(d, s1);
  const again = N.Par.airDialsOf('naboo').blue;
  U.putDialState(d, s0);
  ok(again === 4.35 && N.Par.airDialsOf('naboo').blue === 0, 'and undo and redo put the choice back and take it away');
  D.skyAirArgument({ naboo: { blue: 4.35 } });
  ok(N.Par.airDialsOf('naboo').blue === 4.35, "the line's own argument sets it (a pin)");
  N.Par.tuneAirDials({ naboo: { blue: 0 } });
  ok(D.AIR_DIAL_WORLDS.some((w: string[]) => w[0] === 'taanab' && w[1] === 'Taanab') && new Set(D.AIR_DIAL_WORLDS.map((w: string[]) => w[0])).size === D.AIR_DIAL_WORLDS.length, 'Taanab has its air in the list, each world once');
}

// ---------------------------------------------------------------- 6. a world seen from elsewhere
{
  N.File.applyFileAir({ air: { naboo: { visibilityKm: 50 } } }, null);
  const own = N.Body.bodyRecord({ kind: 'world', world: 'naboo' });
  N.Par.tuneAirDials({ naboo: { blue: 5 } });
  const r = N.Body.bodyRecord({ kind: 'world', world: 'naboo' });
  N.Par.tuneAirDials({ naboo: { visibilityKm: 5 } });
  const hazy = N.Body.bodyRecord({ kind: 'world', world: 'naboo' });
  ok(powerOf(own) > 3.999999 && powerOf(own) < 4.000001 && Math.abs(powerOf(r) - 5) < 1e-9 && sameBits(clean(hazy), clean(r)) && Math.abs(N.Par.visibilityOf(r) - 50) < 1e-6 && Math.abs(N.Par.visibilityOf(hazy) - 5) < 1e-6, "a world seen from space takes the blue chosen for its ground's sky, its live haze moving the haze alone; with none chosen it is Earth's own law, as before");
  N.Par.tuneAirDials({ naboo: { blue: 0 } });
  // The ground's sky starts at its painting's number and the planet at Earth's 4, so the slider's first step moves the planet by the
  // whole way between them (the dial's words say so); let go, it is the planet it was.
  const corellia: Any = { kind: 'world', world: 'corellia' };
  const start = N.Body.bodyRecord(corellia);
  N.Par.tuneAirDials({ corellia: { blue: 2.05 } });
  const step = N.Body.bodyRecord(corellia);
  N.Par.tuneAirDials({ corellia: { blue: 0 } });
  ok(powerOf(start) > 3.999999 && powerOf(start) < 4.000001 && Math.abs(powerOf(step) - 2.05) < 1e-9 && sameBits(N.Body.bodyRecord(corellia), start), 'untouched it is drawn at 4, one step of the slider draws it at that number (Corellia 2.05), and the reset draws it as it was, to the bit');
  N.File.applyFileAir(null, null);
  N.Par.tuneAirDials({ naboo: { visibilityKm: N.Par.AIR_DIAL_START.visibilityKm } });
}

// ---------------------------------------------------------------- 7. Echo Base stands under Hoth's sun
{
  const Sys = await load(NEW, 'sky/system/system.js');
  const Dr = await load(NEW, 'sky/system/drafts.js');
  const Suns = await load(NEW, 'sky/system/systemSuns.ts');
  const Days = await load(NEW, 'sky/system/worldDays.ts');
  const St = await load(NEW, 'sky/stars.ts');
  const PH = await load(NEW, 'sky/look/placeholders.js');
  const tatoo = Dr.draftSystem('tatoo');
  ok(!Sys.groundWorlds(tatoo).includes('adventure2') && Sys.groundWorlds(tatoo).includes('adventure1') && Dr.draftSystemOf('adventure2') !== 'tatoo', "the Tatoo draft no longer lists Echo Base as a copy of Tatooine's sky, its other copies kept");
  // A file saved from the old draft: its copy is there, and is no copy when it is read.
  const saved = JSON.parse(JSON.stringify(tatoo));
  saved.applied = true;
  const at = saved.grounds.findIndex((g: Any) => g.world === 'adventure1');
  saved.grounds.splice(at + 1, 0, { ...saved.grounds[at], world: 'adventure2' });
  const systems = { tatoo: saved };
  const days = Days.worldDaysOf(systems);
  Suns.useSystemSuns(systems, 'adventure2', 'adventure2', null);
  const sun = St.casterOf('adventure2');
  const second = St.secondOf('adventure2');
  Suns.useSystemSuns(systems, 'tatooine', 'tatooine', null);
  const tat = [St.casterOf('tatooine').name, St.secondOf('tatooine')?.name];
  Suns.clearSystemSuns();
  ok(Days.appliedSystemOf(systems, 'adventure2') === null && !('adventure2' in days) && 'adventure1' in days && St.starsOf('adventure2').system === 'hoth' && sun === St.starsOf('adventure2').suns[0] && sun.kelvin === 9500 && !second, `with a file saved from the old draft Echo Base stands under Hoth's one blue-white sun (${sun.name}, ${sun.kelvin} K), in the game and in the server's table of days`);
  ok(tat[0] && tat[1], `and Tatooine keeps its two (${tat.join(' and ')})`);
  // A system of Hoth's own star may still hold it, and the one table is the stars' own.
  const hoth = JSON.parse(JSON.stringify(Dr.draftSystem('hoth') ?? { ...saved, id: 'hoth' }));
  const main = hoth.grounds.find((g: Any) => !g.copy);
  hoth.grounds.push({ ...main, world: 'adventure2', copy: main.world, body: null });
  const held = Sys.groundWorlds(Sys.cleanSystem(hoth)).includes('adventure2');
  ok(held && Object.keys(Sys.OTHER_STAR).every((w: string) => St.starsOf(w).system === Sys.OTHER_STAR[w]), "Hoth's own system may hold it, and each world the rule names stands under that star in the star table");
  ok(!PH.SYSTEM_NAMES.tatoo.includes('adventure2') && PH.SYSTEM_NAMES.hoth.includes('adventure2'), "the viewer's own names for it say Hoth's too");
}

// ---------------------------------------------------------------- 8. a world of several zones: a blue for each
{
  const D = await load(NEW, 'sky/air/airDials.ts');
  const U = await load(NEW, 'ui/dials.ts');
  const { PLANETS } = await load(NEW, 'data/planets.ts');
  const zones: Any[] = PLANETS.find((p: Any) => p.id === 'kashyyyk').zones;
  const ids = zones.map((z) => D.blueIdOf('kashyyyk', z.pack));
  ok(zones.length === 7 && zones[0].pack === 'kashyyyk_main' && ids[0] === 'kashyyyk' && ids.slice(1).every((id, i) => id === zones[i + 1].pack) && D.blueIdOf('naboo', 'naboo') === 'naboo' && D.blueIdOf('kashyyyk_early', 'kashyyyk') === 'kashyyyk_early' && D.blueIdOf('kashyyyk', 'nosuch') === 'kashyyyk', `Kashyyyk's first zone keeps its blue under the world's id, every other under its own pack's (${ids.join(', ')}); a world of one sky under its own`);
  const group = D.airDialGroup('kashyyyk', 'Kashyyyk');
  const blues = group.dials.filter((x: Any) => x.key.endsWith('.blue'));
  ok(blues.map((x: Any) => x.key).join() === ids.map((id) => `air.${id}.blue`).join() && blues.every((x: Any, i: number) => x.label === `Blue: ${zones[i].name}`) && /each zone has its own/.test(blues[0].note) && /moves this zone alone/.test(blues[1].note) && D.airDialGroup('naboo', 'Naboo').dials.filter((x: Any) => x.key.endsWith('.blue')).length === 1, `"The air of Kashyyyk" has a slider for each (${blues.map((x: Any) => x.label).join('; ')}), every other world one`);
  // A canopy painted deep and hunting grounds painted white, each with a second area of its own, as two zones of the one world.
  const town: Sky = { ...MADE, pack: 'kashyyyk_main', planet: 'kashyyyk', blocks: [row('main_base', 0, DEEP), row('hills', 0, BLUE)] };
  const hunt: Sky = { ...MADE, pack: 'kashyyyk_hunting', planet: 'kashyyyk', blocks: [row('main_base', 0, WHITE), row('hills', 0, PALE)] };
  const real = process.argv.includes('--made') ? [] : (['kashyyyk_main', 'kashyyyk_hunting', 'kashyyyk_dead_forest'].map((p) => converted(p, 'kashyyyk')).filter((s) => s !== null) as Sky[]);
  const pairs: Sky[][] = [[town, hunt]];
  if (real.length > 1) pairs.push(real);
  let own = true;
  let alone = true;
  let whole = true;
  const said: string[] = [];
  for (const skies of pairs) {
    const id = (s: Sky): string => D.blueIdOf('kashyyyk', s.pack);
    const at = (s: Sky): Any => fitted(N, s, id(s)).reply;
    const before = skies.map(at);
    for (let k = 0; k < skies.length; k++) {
      const main = N.Fit.mainClearRow(skies[k].blocks);
      for (const blue of [2.5, 4]) {
        N.Par.tuneAirDials({ [id(skies[k])]: { blue } });
        const r = at(skies[k]);
        if (Math.abs(powerOf(r.records[main]) - blue) > 1e-9) own = false;
        if (!r.words.every((w: Any) => Math.abs(w.power - blue) < 1e-9)) whole = false;
        skies.forEach((s, j) => {
          if (j !== k && !sameFit(before[j], at(s))) alone = false;
        });
      }
      N.Par.tuneAirDials({ [id(skies[k])]: { blue: 0 } });
      if (!sameFit(before[k], at(skies[k]))) own = false;
    }
    said.push(skies.map((s, k) => `${s.pack} ${before[k].words[N.Fit.mainClearRow(s.blocks)].power.toFixed(2)}`).join(', '));
  }
  ok(own && whole, `each zone takes its own number, its other areas with it, and let go it is its painting again (painted: ${said.join('; ')})`);
  ok(alone, "and one zone's number leaves every other zone's sky the same to the bit");
  // In play: a run of a later zone follows its own slider and no other's, and says its painting under its own id.
  const run = new N.Run.AirRun('kashyyyk', { sunElevationDegrees: 67.5, blocks: hunt.blocks }, (f: string) => f, 'kashyyyk_hunting');
  const day: Any = { sunDir: { x: 0, y: 0.9, z: 0.43 }, moonDir: { x: 0, y: -0.9, z: -0.43 }, isDay: true };
  const mix: Any = { mixLength: 1, mixBlock: () => hunt.blocks[0], mixWeights: new Float64Array([1, 0, 0, 0]) };
  const THREE = await import('three');
  const L: Any = { main: new THREE.Color(), mainScale: 1, ambient: new THREE.Color(), ambientScale: 1, bounce: new THREE.Color(), bounceScale: 1, fill: new THREE.Color(), fillScale: 1, fog: new THREE.Color(), fogDensity: 0.01, clear: new THREE.Color(), shadow: new THREE.Color() };
  const frame = (): void => {
    run.heightM = 10;
    run.overcast = 0;
    run.frame(day, mix, L);
  };
  delete N.Par.AIR_PAINTED_BLUE.kashyyyk;
  Kept.posted.length = 0;
  run.ask();
  (run as Any).worker.onmessage({ data: N.Fit.fitReply(Kept.posted[0], null) });
  frame();
  const painted = N.Par.AIR_PAINTED_BLUE.kashyyyk_hunting;
  const named = painted > 0 && N.Par.AIR_PAINTED_BLUE.kashyyyk === undefined && run.report().blue.of === 'kashyyyk_hunting';
  N.Par.tuneAirDials({ kashyyyk: { blue: 5 } });
  frame();
  const deaf = Kept.posted.length === 1;
  N.Par.tuneAirDials({ kashyyyk_hunting: { blue: 3 } });
  frame();
  ok(named && deaf && Kept.posted.length === 2 && Kept.posted[1].blue === 3, `a run of the hunting grounds says its painting's number under its own id (${painted.toFixed(2)}), asks nothing when Kachirho's slider moves and asks for its own number when its own does`);
  run.dispose();
  const line = U.movedLine({ helper: 'sky', title: 'x', groups: [group], shipped: U.readDials([group]) });
  ok(line === '__debug.sky({ air: { kashyyyk: { blue: 5 }, kashyyyk_hunting: { blue: 3 } } })', `the copied line keeps each under its own id (${line})`);
  const seen = powerOf(N.Body.bodyRecord({ kind: 'world', world: 'kashyyyk' }));
  ok(Math.abs(seen - 5) < 1e-9, "and the planet seen from space wears Kachirho's");
  N.Par.tuneAirDials({ kashyyyk: { blue: 0 }, kashyyyk_hunting: { blue: 0 } });
  // The game hands the run the id by the pack stood on; the viewer's names for the zones are the same ids.
  const world = readFileSync(join(NEW, 'world', 'world.ts'), 'utf8');
  ok(world.includes('new AirRun(this.planet.id, sky.data, (file) => pack.url(file), blueIdOf(this.planet.id, this.packId))'), 'the game makes the run with the id of the pack it stands on');
  const { planetOfWorld } = await load(NEW, 'sky/system/zoneWays.js');
  ok(zones.every((z, i) => planetOfWorld(z.pack) === ids[i]), "and the space body viewer's name for each zone is that id, so one number is one zone's in both");
}

console.log(`\nairBlue: ${checks} checks passed`);
process.exit(0);
