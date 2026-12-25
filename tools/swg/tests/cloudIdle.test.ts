// A slider of the clouds' that says it does nothing now does nothing, and one that says nothing moves something (`src/sky/clouds/
// cloudDials.ts`' reasons, `cloudRun.ts`' layers'):
//   1. by effect: every slider of the map, the cut, the layers, the storms, the hours and every type's page that says so, at both its ends,
//      leaves the map's own picture, the rain at sixty places and every type's numbers as they stood, at two hours of the day;
//   2. the two distances a player and the owner set: over every world and weather, a slider says nothing exactly where a cloud goes by it;
//   3. a layer of storm cloud alone: its one type's share is live, and brought through nought and let go it is the world's own row again;
//   4. a type's page for an hour or a weather waits for it, in play and in the lab's preview;
//   5. the history's sliders wait for the history, all of them, by their heading.
// Each is run once more on the code with its line taken out (`withFault`), and fails there.
//
// Run: node tools/swg/tests/cloudIdle.test.ts
import assert from 'node:assert/strict';
import { cloudDialGroups } from '../../../src/sky/clouds/cloudDials.ts';
import * as RUN from '../../../src/sky/clouds/cloudRun.ts';
import * as MARCH from '../../../src/sky/clouds/cloudMarch.ts';
import { climateWorlds } from '../../../src/sky/clouds/cloudClimate.ts';
import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_MAP_RINGS } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_MAP_TUNE, TexelOut, cutTexelInto, evalTexel, texelLeastInto } from '../../../src/sky/clouds/cloudMap.ts';
import { RainPlace, RainState, rainAtCamera } from '../../../src/sky/clouds/cloudRain.ts';
import { SHEET_LAYER, SHEET_SLOW, SHEET_VALUE, SITUATIONS, setSituationPreview } from '../../../src/sky/clouds/cloudSheets.ts';
import { CLOUD_TUNE, REACH_READ } from '../../../src/sky/clouds/cloudTune.ts';
import { climateFor } from '../../../src/world/weatherSchedule.ts';
import { idleWords } from '../../../src/ui/dialShelves.ts';
import { dialMoved, resetDial, type Dial, type DialGroup } from '../../../src/ui/dials.ts';
import { withFault } from './atBase.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  if (process.env.VERBOSE) console.log(`ok   ${what}`);
};

const { CLOUD_IN, CLOUD_RUN, cloudDialSet, cloudsDebug } = RUN;
const TAU = 1_796_000_000.5;
const attach = (id: string, R: typeof RUN = RUN): void => {
  Object.assign(R.CLOUD_IN, { tau: TAU, camX: 1500, camZ: -700 });
  R.CLOUD_RUN.attach({ planetId: id, packId: id, weights: climateFor(id, 5), groundY: 12.5, renderer: null });
};
attach('naboo');
const set = cloudDialSet();
const dials = set.groups.flatMap((g) => g.dials);
const at = (k: string): Dial => dials.find((d) => d.key === k)!;
/** The day's clock at an hour of it (the clouds take it as a share of the day). */
const hour = (h: number): void => {
  CLOUD_IN.dayTime = h / 24;
};

// ---- what a sky is made of, as numbers
const place = new RainPlace();
const spot = new RainState();
const texel = new TexelOut();
interface Sky { map: number[][]; rain: number[]; types: Float64Array[] }
/**
 * The sky as it stands: each drawn layer's own map at 1,024 places of the near ring, how hard it rains at sixty places round the camera,
 * and every type's numbers. Of a place of the map, what the clouds read there: the mix, the base, and the cut's cover, wetness and tower
 * spot. (Its cover, its top and the heaps' rank are the rain's alone while no heap is drawn, and the rain says them.)
 */
function skyNow(maps: boolean): Sky {
  const r = CLOUD_RUN as Any;
  r.frame();
  r.frame();
  const types = [SHEET_VALUE, SHEET_SLOW, SHEET_LAYER].map((x) => Float64Array.from(x));
  if (!maps) return { map: [], rain: [], types };
  const map: number[][] = [];
  const h = CLOUD_MAP_RINGS.near.size / 2;
  for (let l = 0; l < r.count; l++) {
    if (!(r.stackF[l * CLOUD_LAYER_VEC4 * 4 + 7] > 0)) continue;
    const out: number[] = [];
    for (let j = 3 - h; j < h; j += 16) for (let i = 5 - h; i < h; i += 16) {
      evalTexel(r.stackF, r.typesF, r.planF, r.mf, CLOUD_MAP_TUNE, l, 0, i, j, texel);
      texelLeastInto(r.stackF, r.planF, l, 0, i, j, texel);
      cutTexelInto(texel, CLOUD_MAP_TUNE);
      out.push(texel.mix, texel.base, texel.localCover, Math.max(texel.wetPlace, texel.stormWet), texel.towerCut);
    }
    map.push(out);
  }
  const rain: number[] = [];
  for (let i = 0; i < 60; i++) {
    Object.assign(spot, { tau: CLOUD_IN.tau, camX: 1500 + (i % 10) * 3100, camZ: -700 + Math.floor(i / 10) * 3700, drift: r.fullDrift });
    rainAtCamera(r.stackF, r.typesF, r.planF, r.mf, CLOUD_MAP_TUNE, r.count, spot, place);
    rain.push(place.rate);
  }
  return { map, rain, types };
}
/** What differs between two skies, in words; '' where nothing does. */
function moved(a: Sky, b: Sky): string {
  if (a.map.length !== b.map.length) return 'a layer came or went';
  const layer = a.map.findIndex((t, l) => t.some((x, i) => Math.abs(x - b.map[l][i]) > 1e-9));
  if (layer >= 0) return `layer ${layer}'s map`;
  const wet = a.rain.findIndex((x, i) => Math.abs(x - b.rain[i]) > 1e-9);
  if (wet >= 0) return `the rain at place ${wet}`;
  return a.types.some((t, n) => t.some((x, i) => !Object.is(x, b.types[n][i]))) ? "a type's numbers" : '';
}

/** Every slider of `list` that says it does nothing now and moves something at one of its ends, with what. */
function lies(list: Dial[], maps: boolean, tried: { n: number }): string[] {
  const out: string[] = [];
  const was = skyNow(maps);
  for (const d of list) {
    if (!idleWords(d)) continue;
    tried.n++;
    for (const v of d.kind === 'number' ? [d.min, d.max] : d.choices) {
      (d as Any).set(v);
      // (Moved so far that it is no longer idle, it is not one of these.)
      const told = idleWords(d) ? moved(was, skyNow(maps)) : '';
      if (told) out.push(`${d.key} at ${v}: ${told}`);
    }
    resetDial(set, d);
  }
  const after = moved(was, skyNow(maps));
  if (after) out.push(`put back, the sky is not what it was: ${after}`);
  return out;
}

// ---- 1. by effect
const ofMap = (d: Dial): boolean => /^(?:tune\.(?:map|recipe|storms|situations)|set\.\d)\./.test(d.key);
// (The older storm top's three stay a type's numbers while Storms is on, and the storms' own shape passes them over on the card.)
const ofTypes = (d: Dial): boolean => d.key.startsWith('tune.sheets.') && !/while Storms is on/.test(idleWords(d));
{
  cloudsDebug({ level: 3, now: true });
  const tried = { n: 0 };
  hour(12.5);
  const wrong = lies(dials.filter(ofMap), true, tried);
  ok(wrong.length === 0 && tried.n > 40, `every slider of the map, the cut, the layers, the storms and the hours that says it does nothing (${tried.n} on Naboo in its rain) moves no cloud and no rain (${wrong.slice(0, 4).join('; ')})`);
  const pages = { n: 0 };
  const said: string[] = [];
  for (const h of [12.5, 9]) {
    hour(h);
    said.push(...lies(dials.filter(ofTypes), false, pages).map((w) => `at ${h}: ${w}`));
  }
  ok(said.length === 0 && pages.n > 400, `and every slider of a type's page the same, at midday and in the morning (${pages.n}; ${said.slice(0, 4).join('; ')})`);
  // One that does something, given such a reason, is told.
  const F = await withFault<{ cloudDialGroups(): DialGroup[] }>('src/sky/clouds/cloudDials.ts', "  'tune.recipe.warpTile': needsFlow,\n", "  'tune.recipe.warpTile': needsFlow,\n  'tune.recipe.density': needsHeaps,\n");
  hour(12.5);
  // (Its reason alone: what a slider sets goes through the run, which the copy of the list has not got.)
  const waits = F.cloudDialGroups().flatMap((g) => g.dials).find((d) => d.key === 'tune.recipe.density')!.idle!;
  const planted: Dial[] = ['tune.recipe.density', 'tune.map.fieldK', 'set.0.cover3'].map((k) => ({ ...at(k), idle: waits }) as Dial);
  const told = planted.map((d) => lies([d], true, { n: 0 })[0] ?? `${d.key} NOT TOLD`);
  ok(planted.length === 3 && told.every((w) => / at .*: (?:layer 0's map|a type's numbers)$/.test(w)), `a reason given to one that does something is told (${told.join('; ')})`);
}

// ---- 2. the two distances
/** Every world at every weather: where a slider's word and the clouds that go by it are at odds. `M` the march asked. */
function reaches(M: typeof MARCH, read: typeof REACH_READ): { at: number; none: number[]; wrong: string[] } {
  const v = () => ({ x: 0, y: 0, z: 0, w: 0 });
  const u = { st: v(), t1: v(), rch: Array.from({ length: CLOUD_LAYER_MAX }, v) } as Any;
  const out = { at: 0, none: [0, 0], wrong: [] as string[] };
  for (const w of climateWorlds()) {
    attach(w);
    for (let level = 0; level <= 4; level++) {
      cloudsDebug({ level, now: true });
      const r = CLOUD_RUN as Any;
      r.frame();
      r.frame();
      out.at++;
      for (const [n, [key, word]] of ([['reach', 'plain'], ['stormReach', 'storm']] as const).entries()) {
        const was = CLOUD_TUNE[key];
        const far = [15_000, 80_000].map((m) => {
          CLOUD_TUNE[key] = m;
          M.writeReachInto(u, r.stackF, r.count);
          return u.rch.map((x: Any, i: number) => (i < r.count && r.stackF[i * CLOUD_LAYER_VEC4 * 4 + 7] > 0 ? x.x : 0)).join();
        });
        CLOUD_TUNE[key] = was;
        const does = far[0] !== far[1];
        if (!does) out.none[n]++;
        if (read[word] !== does || (idleWords(at(`tune.march.${key}`)) === '') !== does) out.wrong.push(`${w} at ${level}: ${key} ${does ? 'moves a layer' : 'moves none'} and says "${idleWords(at(`tune.march.${key}`))}"`);
      }
    }
  }
  return out;
}
{
  const said = reaches(MARCH, REACH_READ);
  ok(said.wrong.length === 0, `on every world and weather (${said.at}) the two distances say they do nothing exactly where no cloud goes by them: the flat layers' at ${said.none[0]}, the heaps' and storms' at ${said.none[1]} (${said.wrong.slice(0, 3).join('; ')})`);
  ok(said.none[0] > 0 && said.none[0] < said.at, 'and there are skies of both kinds');
  const F = await withFault<typeof MARCH>('src/sky/clouds/cloudMarch.ts', '    REACH_READ.plain = plain;\n', '');
  REACH_READ.plain = true;
  ok(reaches(F, REACH_READ).wrong.length > 0, 'with the sky no longer read, the word is wrong somewhere');
  REACH_READ.plain = REACH_READ.storm = true;
}

// ---- 3. a layer of storm cloud alone
/** The storm deck's one share on Naboo: what it says, its row by level at the start, through nought to a new share, and let go. */
function stormShare(R: typeof RUN): string {
  attach('naboo', R);
  const list = R.cloudDialSet().groups.flatMap((g) => g.dials);
  const deck = R.CLOUD_RUN.layers.findIndex((l) => l.types.join() === 'cumulonimbus');
  const of = (k: string) => list.find((d) => d.key === `set.${deck}.${k}`) as Any;
  // (A layer that has lost its row by level is the same share in every weather.)
  const row = (): number[] => {
    const l = R.CLOUD_RUN.layers[deck];
    return [...(l.levelShares?.[0] ?? [0, 0, 0, 0, 0].fill(l.shares[0]))];
  };
  const start = row();
  const d = of('share0');
  if (idleWords(d) !== '') return `its share says "${idleWords(d)}"`;
  if (!/second type/.test(idleWords(of('share1')))) return "a second type's says nothing";
  d.set(0);
  if (row().some((x) => x !== 0)) return 'nought is not nought';
  d.set(0.14);
  const mean = start.reduce((s, x) => s + x, 0) / start.length;
  const off = row().findIndex((x, i) => Math.abs(x - (start[i] * 0.14) / mean) > 1e-12);
  if (off >= 0) return `through nought its row is ${row().join(', ')}`;
  if (!dialMoved(R.cloudDialSet(), d)) return 'moved, it is not marked';
  resetDial(R.cloudDialSet(), d);
  if (row().some((x, i) => !Object.is(x, start[i])) || dialMoved(R.cloudDialSet(), d)) return `let go its row is ${row().join(', ')}`;
  // A row of another shape, as the console may lay it: the slider's ↺ is the world's own row, never this one scaled.
  R.cloudsDebug({ layer: { index: deck, share0: [0.3, 0.3, 0.3, 0.3, 0.3] } });
  resetDial(R.cloudDialSet(), d);
  if (row().some((x, i) => !Object.is(x, start[i]))) return `let go from another shape its row is ${row().join(', ')}`;
  return '';
}
{
  const wrong = stormShare(RUN);
  ok(wrong === '', `a storm deck's one share is live, keeps its shape by weather through nought, and let go is the world's own row to the bit${wrong ? `: ${wrong}` : ''}`);
  const F = await withFault<typeof RUN>('src/sky/clouds/cloudRun.ts', 'const row = own && !own.some((x) => x > 0) ? S()?.levelShares?.[share] : own;', 'const row = own;');
  const G = await withFault<typeof RUN>('src/sky/clouds/cloudRun.ts', 'const back = (s: CloudLayer): string[] => (share >= 0 && s.levelShares?.[share] ? set({ [f.k]: [...s.levelShares[share]] }) : put(of(s)));', 'const back = (s: CloudLayer): string[] => put(of(s));');
  const told = [stormShare(F), stormShare(G)];
  ok(told[0].startsWith('through nought') && told[1].startsWith('let go'), `with either line as it could be written it is told (${told.join('; ')})`);
  attach('naboo');
}

// ---- 4. a page for an hour or a weather
{
  const words = (type: string, s: string, k = 'erodeLow'): string => idleWords(at(`tune.sheets.${type}.${s}.${k}`));
  const step = (h: number): void => {
    hour(h);
    CLOUD_RUN.frame();
  };
  cloudsDebug({ level: 3, now: true });
  step(9);
  const nine = [words('cumulus', 'morning'), words('cumulus', 'afternoon'), words('cumulus', 'evening')];
  step(15);
  const three = [words('cumulus', 'morning'), words('cumulus', 'afternoon')];
  ok(nine.join('|') === '|Does nothing now: needs the afternoon.|Does nothing now: needs the evening.' && three.join('|') === 'Does nothing now: needs the morning.|', `a page for an hour is live in it and waits for it out of it (${[...nine, ...three].join('|')})`);
  const life = ['growing', 'dying'].flatMap((s) => [words('cumulus', s), words('cumulonimbus', s)]);
  ok(life[0] === life[2] && /^Does nothing now: needs the cloud lab: in play only a storm grows and dies\.$/.test(life[0]) && life[1] === '' && life[3] === '' && words('cumulus', 'raining') === '', `in play Growing and Dying are a storm's alone, and Raining is each place's own (${life.join('|')})`);
  (at('tune.storms.on') as Any).set('off');
  ok(words('cumulonimbus', 'growing') === 'Does nothing now: needs Storms on.', 'and a storm\'s need Storms on');
  resetDial(set, at('tune.storms.on'));
  setSituationPreview({ growing: 1 }, false);
  CLOUD_RUN.frame();
  const lab = [words('cumulus', 'growing'), words('cumulus', 'dying'), words('cumulus', 'afternoon'), words('cumulus', 'raining')];
  ok(lab[0] === '' && lab.slice(1).every((w) => /^Does nothing now: needs /.test(w)), `in the lab's preview the ones brought up are live and the rest wait (${lab.join('|')})`);
  setSituationPreview({}, true);
  CLOUD_RUN.frame();
  // Every page of every type has a reason or does something: the effect was held above; here, that none says nothing at midday in fair weather
  // but the ones that hold then.
  step(12.5);
  const live = SITUATIONS.filter((s) => words('cumulus', s) === '');
  ok(!live.includes('morning') && !live.includes('evening') && live.includes('raining'), `at midday the pages that are live are the sky's own (${live.join(', ')})`);
}

// ---- 5. the history's
{
  const under = (groups: DialGroup[]): Dial[] => groups.flatMap((g) => g.dials).filter((d) => d.place === 'history' && d.key !== 'tune.march.reuse' && d.key !== 'tune.march.reactive');
  const list = under(cloudDialGroups());
  const was = CLOUD_TUNE.reuse;
  CLOUD_TUNE.reuse = 0;
  const off = list.filter((d) => idleWords(d) !== 'Does nothing now: needs Fill-in over frames above 0.').map((d) => d.key);
  const F = await withFault<{ cloudDialGroups(): DialGroup[] }>('src/sky/clouds/cloudDials.ts', 'IDLE[key] : PLACE_IDLE[place];', 'IDLE[key] : undefined;');
  const quiet = under(F.cloudDialGroups()).filter((d) => idleWords(d) === '').length;
  const reactive = idleWords(at('tune.march.reactive'));
  CLOUD_TUNE.reuse = was;
  const on = list.filter((d) => /Fill-in over frames above 0/.test(idleWords(d))).map((d) => d.key);
  ok(list.length > 10 && off.length === 0 && on.length === 0 && reactive === '' && /while Fill-in over frames/.test(idleWords(at('tune.march.reactive'))), `every slider of the history (${list.length}) waits for the history by its heading, and none while it is on (${[...off, ...on].join(', ')})`);
  ok(quiet > 10, `with the heading no longer asked, ${quiet} say nothing`);
}

console.log(`cloudIdle: ${checks} checks passed`);
