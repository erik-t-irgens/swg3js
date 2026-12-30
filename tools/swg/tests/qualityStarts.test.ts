// Every number that starts from the quality (`src/ui/qualityTiers.ts`' one table, `src/ui/qualityStarts.ts`), and who wins where a
// player's own setting, a number set by hand and the quality all name one:
//   1. the table: each start old and new at every quality, side by side, and only the ones named in `MOVED` differ; one reader of it;
//   2. who wins: the quality's start, then the player's own setting, then the number set by hand, through every order of moving, pinning,
//      letting go and changing the quality (each four steps long, run through), on a helper of the test's own; then the game's own setters
//      and sliders the same, the clouds', the give-way's and the land's;
//   3. the settings: their ranges, nothing of them saved while they follow the quality, a number out of range read held to it, the frame
//      rate never past the display's;
//   4. the landmarks: one word of the table turns them on, and what was switched by hand is remembered;
//   5. the page: the rows under Quality as they are drawn and pressed, and the word beside one the debug menu holds;
//   6. the display's rate, read from the frame stamps, and nothing made doing it.
// Each way it could go wrong is shown failing on the code with that line taken out (`withFault`, `loadMenu`'s own).
//
// Run: node tools/swg/tests/qualityStarts.test.ts     (LIST=1 prints every start, old and new)
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import v8 from 'node:v8';
import type { Settings } from '../../../src/core/settings.ts';
import { DISPLAY_HITS, DISPLAY_RATE, displayFrame } from '../../../src/core/displayRate.ts';
import { TIER_KEYS, TIER_NAMES, TIER_TABLE, tierStart, type StartKey, type TierName } from '../../../src/ui/qualityTiers.ts';
import * as QS from '../../../src/ui/qualityStarts.ts';
import type { OwnKey, OwnNumbers } from '../../../src/ui/qualityStarts.ts';
import type { ChoiceDial, Dial, DialSet, NumberDial } from '../../../src/ui/dials.ts';
import { StandInPage, storage, type Element0 } from './standInPage.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const REPO = fileURLToPath(new URL('../../../', import.meta.url));

// ------------------------------------------------------------------------------------------------ 6's child: the display's rate, its frames
if (process.argv[2] === 'alloc') {
  const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')!.space_used_size;
  const gc = (globalThis as unknown as { gc: (o?: { type: string }) => void }).gc;
  const leak: number[][] = [];
  // Stamps as a browser hands them: a display of 60 with a waver, and a slow frame now and then. Read out of a kept array.
  const stamps = new Float64Array(4096);
  let t = 1000.25;
  for (let i = 0; i < stamps.length; i++) stamps[i] = t += (i % 97 === 5 ? 2 : 1) * 16.6667 + ((i * 7919) % 13) * 0.01;
  const span = t;
  let at = 0;
  const frames = (n: number): void => {
    for (let i = 0; i < n; i++) {
      const k = at & 4095;
      if (displayFrame(stamps[k] + (at >>> 12) * span) && process.argv[3] === 'leak') leak.push([at]);
      if (process.argv[3] === 'leak' && (at & 255) === 0) leak[0] = [at];
      at++;
    }
  };
  frames(60_000);
  let least = Infinity;
  for (let k = 0; k < 4; k++) {
    gc({ type: 'minor' });
    const from = young();
    frames(60_000);
    least = Math.min(least, young() - from);
  }
  console.log(JSON.stringify({ least, hz: DISPLAY_RATE.hz }));
  process.exit(0);
}

const { atBase, withFault } = await import('./atBase.ts');
const { CLOUD_STARTS, CLOUD_TIER_KEYS, CLOUD_TUNE, REACH_READ, tuneMarch } = await import('../../../src/sky/clouds/cloudTune.ts');
const { DYN_TUNE, tuneDyn } = await import('../../../src/sky/clouds/cloudDyn.ts');
const { cloudDialGroups } = await import('../../../src/sky/clouds/cloudDials.ts');
const { HORIZON_TUNE, REACH_SLIDER_TOP } = await import('../../../src/world/horizon/horizonMath.ts');
const { horizonDialsFor, tuneHorizon } = await import('../../../src/world/horizon/horizonDials.ts');
const LM = await import('../../../src/world/landmarkMath.ts');
const { LANDMARK_SWITCH, landmarkDialsFor } = await import('../../../src/world/landmarkDials.ts');
const { MENU_REACH_TOP, emptyHold, reachInForce } = await import('../../../src/world/reachHold.ts');
const { DEFAULT_SETTINGS, loadSettings, saveSettings } = await import('../../../src/core/settings.ts');
const { dialMoved, dialStart, movedLine, putDialState, dialState, readDials, resetDial } = await import('../../../src/ui/dials.ts');
const { findDials, noteWords, shelvesOf } = await import('../../../src/ui/dialShelves.ts');
const { CLOUD_SHELVES } = await import('../../../src/sky/clouds/cloudShelves.ts');

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const read = (p: string): string => readFileSync(join(REPO, p), 'utf8').replace(/\r\n/g, '\n');
/** The rows that follow the quality and stood somewhere before the table held them; the light shafts' and the far clouds' pictures' began in it (`airShafts.test.ts` and `cloudKeptSets.test.ts` hold those). */
const FOLLOW = (Object.keys(TIER_TABLE).slice(TIER_KEYS.length) as StartKey[]).filter((k) => !k.startsWith('shafts.') && !k.startsWith('kept.'));
/** The rows a setting stands in for. */
const rowsOf = (k: OwnKey): readonly StartKey[] => {
  const o = QS.OWN_SETTINGS[k];
  return 'rows' in o ? o.rows : [o.row];
};
/** Fine clouds' three, by the clouds' own names for them. */
const FINE = ['raisedSteps', 'raisedStepsHorizon', 'evenReach'] as const;
const fineRow = (k: (typeof FINE)[number]): StartKey => `clouds.${k}`;

// ------------------------------------------------------------------------------------------------ 1. every start, old and new
/** The commit the starts are held beside, and those moved since, by the owner's word: `[row, quality, the new start]`. */
const CUT_FROM = '4166634';
const MOVED: readonly (readonly [StartKey, TierName, unknown])[] = [
  ['clouds.bakePeriod', 'high', 1],
  ['clouds.bakePeriod', 'ultra', 0.5],
  ['clouds.raisedSteps', 'high', 192],
  ['clouds.raisedStepsHorizon', 'high', 192],
  ...(['high', 'ultra'] as const).flatMap((t) => [['horizon.reach', t, 16_000], ['horizon.lod0', t, 4000], ['horizon.fogCap', t, false], ['landmarks.on', t, true]] as const),
];
{
  const T = await atBase<{ CLOUD_TIER_STEPS: Record<TierName, Any>; CLOUD_TUNE: Any }>('src/sky/clouds/cloudTune.ts', CUT_FROM);
  const D = await atBase<{ DYN_TUNE: Any }>('src/sky/clouds/cloudDyn.ts', CUT_FROM);
  const H = await atBase<{ HORIZON_TUNE: Any }>('src/world/horizon/horizonMath.ts', CUT_FROM);
  const L = await atBase<{ LANDMARK_DEFAULTS: Any }>('src/world/landmarkMath.ts', CUT_FROM);
  const B = await atBase<{ BODY_TIERS: Any[] }>('src/sky/bodies/bodyTier.ts', CUT_FROM);
  const K = await atBase<{ LOOK_BODY_TUNE: Any; tierMost(w: string, t: number): number; everyFor(t: number): number; lookAirChoiceFor(t: number): Any }>('src/sky/bodies/lookBodyMath.ts', CUT_FROM);
  const N = await atBase<{ nebulaFormOf(s: number, t: number): string; volumeTierOf(t: number): string }>('src/space/nebulaForm.ts', CUT_FROM);
  const S = await atBase<{ DEFAULT_SETTINGS: Settings }>('src/core/settings.ts', CUT_FROM);
  const Q = await atBase<{ TIER_TABLE: Record<string, readonly unknown[]> }>('src/ui/qualityTiers.ts', CUT_FROM);
  if (!T || !D || !H || !L || !B || !K || !N || !S || !Q) console.log(`note git cannot hand over ${CUT_FROM}: the starts are not held beside it`);
  else {
    /** Where a row stood at a quality before: each out of the module that held it. */
    const was = (row: StartKey, t: TierName): unknown => {
      const i = TIER_NAMES.indexOf(t);
      const [helper, k] = row.split('.');
      // (The light's beat and the even steps' metres were one number at every quality.)
      if (helper === 'clouds') return row === 'clouds.bakePeriod' || row === 'clouds.evenReach' ? T.CLOUD_TUNE[k] : T.CLOUD_TIER_STEPS[t][k];
      if (helper === 'give') return D.DYN_TUNE[k];
      // (The reach was the setting's, written over the module's at every start.)
      if (row === 'horizon.reach') return (S.DEFAULT_SETTINGS as Any).terrainDistance * 1000;
      if (helper === 'horizon') return H.HORIZON_TUNE[k];
      if (helper === 'landmarks') return L.LANDMARK_DEFAULTS[k];
      if (helper === 'bodies') return B.BODY_TIERS[i][{ air: 'form', airSteps: 'steps', airShareMost: 'shareMost' }[k]!];
      if (row === 'looks.share') return K.tierMost('sky', i) / K.LOOK_BODY_TUNE.skyMost;
      if (row === 'looks.every') return K.everyFor(i);
      if (row === 'looks.air') return K.lookAirChoiceFor(i).all;
      if (row === 'looks.airSteps') return K.lookAirChoiceFor(i).quality;
      // (The gas's steps were a line of the drawing's own: `setVolumeQuality(tier <= 1 ? 'low' : 'medium')`.)
      if (row === 'looks.gas') return i <= 1 ? 'low' : 'medium';
      if (row === 'nebula.form') return N.nebulaFormOf(-1, i);
      if (row === 'nebula.steps') return N.volumeTierOf(i);
      throw new Error(`${row}: nothing says where it stood`);
    };
    const wordOf = (row: StartKey, t: TierName): unknown => {
      const told = MOVED.find(([r, q]) => r === row && q === t);
      return told ? told[2] : was(row, t);
    };
    const wrong = (at: (row: StartKey, t: TierName) => unknown): string[] => FOLLOW.flatMap((row) => TIER_NAMES.filter((t) => !Object.is(at(row, t), wordOf(row, t))).map((t) => `${row} at ${t}: ${String(at(row, t))}, not ${String(wordOf(row, t))}`));
    const off = wrong(tierStart);
    ok(off.length === 0 && FOLLOW.length === 27, `every start at every quality stands where it stood but for the ${MOVED.length} told of (${FOLLOW.length} rows; ${off.slice(0, 4).join('; ')})`);
    ok(MOVED.every(([row, t, v]) => !Object.is(was(row, t), v)), 'and each of those told of is new');
    ok(JSON.stringify(TIER_KEYS.map((k) => TIER_TABLE[k])) === JSON.stringify(TIER_KEYS.map((k) => Q.TIER_TABLE[k])), 'the ten settings a tier writes stand as they stood');
    ok(wrong((row, t) => (row === 'clouds.trace' && t === 'low' ? 0.7 : tierStart(row, t))).join() === 'clouds.trace at low: 0.7, not 0.72', '(planted: one start moved with nobody told is told)');
    // The old rows of the clouds are all of them here: none was left where it stood.
    const nine = Object.keys(T.CLOUD_TIER_STEPS.high);
    ok(nine.length === 9 && [...nine, 'bakePeriod', 'evenReach'].sort().join() === [...CLOUD_TIER_KEYS].sort().join(), "every number of the clouds' own old table is in the one, and the light's beat and the even steps' metres with them");
    // Fine clouds' three, Ultra's, are what High had; and no quality cuts a cloud coarser than the one below it, at any length of ray.
    const step = (t: TierName, up: 'raisedSteps' | 'raisedStepsHorizon', m: number): number => Math.min(m, tierStart('clouds.evenReach', t) as number) / (tierStart(`clouds.${up}`, t) as number);
    const lengths = (['raisedSteps', 'raisedStepsHorizon'] as const).map((k) => [3000, 6000, 12_000].map((m) => TIER_NAMES.map((t) => step(t, k, m))));
    ok(FINE.every((k) => tierStart(fineRow(k), 'ultra') === was(fineRow(k), 'high')) && lengths.flat().every((l) => l.every((x, i) => i === 0 || x <= l[i - 1])) && FINE.every((k) => k !== 'evenReach' || TIER_NAMES.every((t) => tierStart(fineRow(k), t) === 12_000)), `Ultra's three are High's of before, and an even step is never longer than the quality below has it, over the same metres at all four (${lengths.map((l) => l[2].map((x) => x.toFixed(0)).join(', ')).join('; ')} m at the longest, Low to Ultra)`);
    if (process.env.LIST) {
      const s = (v: unknown): string => String(v);
      for (const k of TIER_KEYS) console.log(`LIST ${k.padEnd(28)} ${TIER_NAMES.map((t, i) => `${t} ${s(Q.TIER_TABLE[k][i])}${Object.is(Q.TIER_TABLE[k][i], TIER_TABLE[k][i]) ? '' : ` -> ${s(TIER_TABLE[k][i])}`}`).join(' | ')}`);
      for (const row of FOLLOW) console.log(`LIST ${row.padEnd(28)} ${TIER_NAMES.map((t) => `${t} ${s(was(row, t))}${Object.is(was(row, t), tierStart(row, t)) ? '' : ` -> ${s(tierStart(row, t))}`}`).join(' | ')}`);
    }
  }
  // One table and one reader: nobody else indexes it, and nobody keeps a row of its own by the tiers' names.
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.ts$/.test(e.name) ? [join(dir, e.name)] : []));
  const src = files(join(REPO, 'src')).map((f) => ({ f: relative(REPO, f).replace(/\\/g, '/'), text: readFileSync(f, 'utf8') }));
  const readers = src.filter(({ text }) => /\bTIER_TABLE\b/.test(text)).map(({ f }) => f);
  // (The Volumetrics row's own sets carry the same four names, and are a choice of their own, not the quality's.)
  const second = src.filter(({ f, text }) => f !== 'src/ui/qualityTiers.ts' && f !== 'src/world/volumetrics/volSettings.ts' &&/\blow: *[^,\n]+, *medium: *[^,\n]+, *high: *[^,\n]+, *ultra:/.test(text)).map(({ f }) => f);
  ok(readers.join() === 'src/ui/qualityTiers.ts' && second.length === 0, `the table is read by its own function alone, and no file keeps a second one by the qualities' names (${readers.join(', ')}; ${second.join(', ')})`);
  // The README tells players some of these numbers in sentences: each sentence as the table would have it written.
  const book = read('README.md');
  const said = (at: (row: StartKey, t: TierName) => unknown): string[] => {
    const km = (t: TierName): number => (at('horizon.reach', t) as number) / 1000;
    const fog = (t: TierName): string => (at('horizon.fogCap', t) ? 'on' : 'off');
    return [
      `The distance starts from the Quality slider, ${km('high')} km at High and Ultra and ${km('low')} km below,`,
      `**Level 0 range** (${at('horizon.lod0', 'high')} m, and ${at('horizon.lod0', 'low')} below)`,
      `**Stop where the fog hides it** (${fog('high')}, and ${fog('low')} below)`,
      `(**Frame aimed at**, ${at('give.fps', 'high')} a second at every quality;`,
      `(**Light bake whole every**: ${at('clouds.bakePeriod', 'low')} at Low and Medium, ${at('clouds.bakePeriod', 'high')} at High, ${at('clouds.bakePeriod', 'ultra')} at Ultra)`,
      `(High ${at('clouds.liveSteps', 'high')}, Medium ${at('clouds.liveSteps', 'medium')}, Low ${at('clouds.liveSteps', 'low')}, the tier's)`,
      `(\`raisedSteps\`, \`raisedStepsHorizon\`: ${(['high', 'ultra'] as const).map((t) => `${at('clouds.raisedSteps', t)} and ${at('clouds.raisedStepsHorizon', t)} at ${t === 'high' ? 'High' : 'Ultra'}`).join(', ')}, over \`evenReach\`, ${Number(at('clouds.evenReach', 'high')) / 1000} km at every quality, so a step is at most ${(['high', 'ultra'] as const).map((t) => Math.round(Number(at('clouds.evenReach', t)) / Math.min(...(['clouds.raisedSteps', 'clouds.raisedStepsHorizon'] as const).map((r) => Number(at(r, t)))))).join(' and ')} m long)`,
      `the most steps ${at('clouds.raisedSteps', 'medium')} and ${at('clouds.raisedStepsHorizon', 'medium')},`,
      `Low 0.72, ${at('clouds.raisedSteps', 'low')} and ${at('clouds.raisedStepsHorizon', 'low')},`,
      `(the quality tier's: ${at('clouds.marchBands', 'ultra')} at Ultra, ${at('clouds.marchBands', 'high')} elsewhere)`,
    ].filter((s) => !book.includes(s));
  };
  // (A sentence that puts two qualities under one number needs them to be one.)
  const pairs: readonly (readonly [StartKey, TierName, TierName])[] = [
    ...(['horizon.reach', 'horizon.lod0', 'horizon.fogCap'] as const).flatMap((r) => [[r, 'high', 'ultra'], [r, 'low', 'medium']] as const),
    ...(['low', 'medium', 'ultra'] as const).map((t) => ['give.fps', 'high', t] as const),
    ['clouds.bakePeriod', 'low', 'medium'],
    ...(['low', 'medium', 'ultra'] as const).map((t) => ['clouds.evenReach', 'high', t] as const),
    ['clouds.liveSteps', 'high', 'ultra'],
    ...(['low', 'medium'] as const).map((t) => ['clouds.marchBands', 'high', t] as const),
  ];
  const apart = pairs.filter(([r, a, b]) => !Object.is(tierStart(r, a), tierStart(r, b))).map(([r, a, b]) => `${r}: ${a}, ${b}`);
  ok(said(tierStart).length === 0 && apart.length === 0, `the README's numbers by quality are the table's (${[...said(tierStart), ...apart].join(' | ')})`);
  ok(said((row, t) => (row === 'clouds.bakePeriod' && t === 'ultra' ? 1 : tierStart(row, t))).length === 1, '(planted: a start moved with the README left behind is told)');
}

// ------------------------------------------------------------------------------------------------ 2. who wins
const NONE: OwnNumbers = { cloudFps: -1, cloudGiveWay: -1, cloudSharpness: -1, cloudFine: -1, cloudReach: -1, terrainDistance: -1 };
const setOf = (dials: Dial[]): DialSet => {
  const groups = [{ title: 'test', dials }];
  return { helper: 'test', groups, shipped: readDials(groups) };
};
{
  // Each name of the page's is the row's, and its slider's too (Fine clouds' three sliders): the slider says it, is found by it, and is
  // named on the page while it holds a number. Before the walks below, which make sliders of their own for the same settings.
  const clouds: DialSet = { ...setOf(cloudDialGroups().flatMap((g) => g.dials)), shelves: CLOUD_SHELVES };
  const lands = { ...setOf(horizonDialsFor('horizon')!.groups.flatMap((g) => g.dials)) };
  const names = QS.OWN_KEYS.map((k) => {
    const label = QS.OWN_SETTINGS[k].label;
    const set = k === 'terrainDistance' ? lands : clouds;
    const found = findDials(set, shelvesOf(set), label, false).map((f) => f.dial).filter((d) => d.players === label);
    const told = found.map((d) => {
      const hold = (d as Any).hold;
      hold.put(d.kind === 'choice' ? 'off' : (d as NumberDial).min);
      const on = QS.ownHeld(k).map((h) => h.slider).join();
      hold.clear();
      return on;
    });
    return found.length === rowsOf(k).length && told.join() === found.map((d) => d.label).join() ? `${label} / ${told.join(', ')}` : `NOT ${label}: ${told.join(', ')}`;
  });
  ok(names.every((n) => !n.startsWith('NOT')) && [...clouds.groups, ...lands.groups].flatMap((g) => g.dials).filter((d) => d.players).length === QS.OWN_KEYS.flatMap(rowsOf).length, `every setting's slider says and is found by the page's name for it, and no other slider says it is a player's (${names.join('; ')})`);
}
/** The numbers walked: the setting, its row, two values a player may give it and two a pin may. */
const WALKED: readonly { own: OwnKey; k: string; row: StartKey; per: number; mine: readonly number[]; pins: readonly number[] }[] = [
  { own: 'cloudSharpness', k: 'trace', row: 'clouds.trace', per: 1, mine: [0.5, 0.9], pins: [0.3, 0.66] },
  { own: 'cloudReach', k: 'reach', row: 'clouds.reach', per: 1000, mine: [20, 70], pins: [90_000, 33_000] },
  { own: 'cloudFps', k: 'fps', row: 'give.fps', per: 1, mine: [30, 45], pins: [75, 24] },
  { own: 'cloudGiveWay', k: 'on', row: 'give.on', per: 1, mine: [0, 1], pins: [0, 1] },
  { own: 'terrainDistance', k: 'far', row: 'horizon.reach', per: 1000, mine: [3, 12], pins: [5000, 9000] },
];
/**
 * Every order of four acts on one number (its setting moved to either value or given back, a pin of either value, let go, each quality
 * taken), what stands held beside the rule after each: the pin while it is held, else the setting, else the quality's own.
 */
function walk(Q: typeof QS): string {
  const tune: Record<string, unknown> = { trace: 0, reach: 0, fps: 0, on: 0, far: 0 };
  const starts = new Q.QualityStarts(tune, Object.fromEntries(WALKED.map((w) => [w.k, w.row])));
  const s: OwnNumbers = { ...NONE };
  for (const w of WALKED) {
    const pin = (v: number): string[] => {
      tune[w.k] = v;
      starts.hold(w.k);
      return [];
    };
    const plain = w.own === 'cloudGiveWay'
      ? ({ kind: 'choice', key: w.k, label: w.k, note: '', choices: ['off', 'on'], get: () => (tune[w.k] ? 'on' : 'off'), set: (v: string) => pin(v === 'on' ? 1 : 0) } as ChoiceDial)
      : ({ kind: 'number', key: w.k, label: w.k, note: '', min: 0, max: 100_000, step: 0.01, unit: `${w.k}s`, get: () => tune[w.k] as number, set: pin } as NumberDial);
    const d: Dial = plain.kind === 'choice' ? Q.joinChoice(plain, starts, w.k, ['off', 'on']) : Q.joinNumber(plain, starts, w.k);
    const set = setOf([d]);
    const acts = [...w.mine.map((v) => ({ mine: v })), { mine: -1 }, ...w.pins.map((v) => ({ pin: v })), { pin: null }, ...TIER_NAMES.map((tier) => ({ tier }))] as { mine?: number; pin?: number | null; tier?: TierName }[];
    const n = acts.length;
    for (let order = 0; order < n ** 4; order++) {
      Object.assign(s, NONE);
      starts.free(w.k);
      Q.standAtQuality('high', s);
      let held: number | null = null;
      let tier: TierName = 'high';
      const said: string[] = [];
      for (let i = 0, rest = order; i < 4; i++, rest = Math.floor(rest / n)) {
        const a = acts[rest % n];
        said.push(JSON.stringify(a));
        if (a.mine !== undefined) {
          s[w.own] = a.mine;
          Q.layStarts();
        } else if (a.tier) Q.standAtQuality((tier = a.tier));
        else if (a.pin !== null) pin((held = a.pin!));
        else {
          resetDial(set, d);
          held = null;
        }
        const start = s[w.own] >= 0 ? s[w.own] * w.per : tierStart(w.row, tier);
        const word = (v: number): number | string => (d.kind === 'choice' ? (v ? 'on' : 'off') : v);
        const why = tune[w.k] !== (held ?? start) ? `it stands at ${String(tune[w.k])}, not ${held ?? start}` : dialStart(set, d) !== word(start) ? `it starts at ${String(dialStart(set, d))}, not ${start}` : dialMoved(set, d) !== (held !== null) ? 'its mark is wrong' : JSON.stringify(Q.ownHeld(w.own)) !== JSON.stringify(held === null ? [] : [{ slider: w.k, unit: plain.kind === 'number' ? plain.unit : '', value: held / w.per }]) ? `the page is told ${JSON.stringify(Q.ownHeld(w.own))}` : Q.ownNow(s, w.own) !== start / w.per ? `the row shows ${Q.ownNow(s, w.own)}` : '';
        if (why) return `${w.own} after ${said.join(', ')}: ${why}`;
      }
    }
    starts.free(w.k);
  }
  return '';
}
/** The acts on Fine clouds: the switch on, off or given back, two of its three numbers pinned and let go, each quality taken. */
const FINE_ACTS: readonly { fine?: number; pin?: (typeof FINE)[number]; to?: number | null; tier?: TierName }[] = [
  { fine: 1 }, { fine: 0 }, { fine: -1 },
  { pin: 'raisedSteps', to: 200 }, { pin: 'raisedSteps', to: null }, { pin: 'evenReach', to: 9000 }, { pin: 'evenReach', to: null },
  ...TIER_NAMES.map((tier) => ({ tier })),
];
/** Whose column of the table the three are read from: on, Ultra's; off, the quality's own, and High's at Ultra; never moved, the quality's own. */
const columnOf = (fine: number, tier: TierName): TierName => (fine === 1 ? 'ultra' : fine === 0 && tier === 'ultra' ? 'high' : tier);
/** Every order of four of them, what the three numbers, their sliders and the page's row say after each held beside that rule. */
function walkFine(Q: typeof QS): string {
  const tune: Record<string, unknown> = {};
  const starts = new Q.QualityStarts(tune, Object.fromEntries(FINE.map((k) => [k, fineRow(k)])));
  const s: OwnNumbers = { ...NONE };
  const dials = FINE.map((k) => Q.joinNumber({ kind: 'number', key: k, label: `the ${k}`, note: '', min: 0, max: 100_000, step: 1, unit: '', get: () => tune[k] as number, set: (v: number) => ((tune[k] = v), starts.hold(k), []) } as NumberDial, starts, k));
  const set = setOf(dials);
  const n = FINE_ACTS.length;
  for (let order = 0; order < n ** 4; order++) {
    Object.assign(s, NONE);
    for (const k of FINE) starts.free(k);
    Q.standAtQuality('high', s);
    const held: Partial<Record<(typeof FINE)[number], number>> = {};
    let tier: TierName = 'high';
    const said: string[] = [];
    for (let i = 0, rest = order; i < 4; i++, rest = Math.floor(rest / n)) {
      const a = FINE_ACTS[rest % n];
      said.push(JSON.stringify(a));
      if (a.fine !== undefined) {
        s.cloudFine = a.fine;
        Q.layStarts();
      } else if (a.tier) Q.standAtQuality((tier = a.tier));
      else {
        const d = dials[FINE.indexOf(a.pin!)];
        if (typeof a.to === 'number') d.hold!.put((held[a.pin!] = a.to));
        else {
          resetDial(set, d);
          delete held[a.pin!];
        }
      }
      const col = columnOf(s.cloudFine, tier);
      for (const [j, k] of FINE.entries()) {
        const start = tierStart(fineRow(k), col);
        const why = tune[k] !== (held[k] ?? start) ? `${k} stands at ${String(tune[k])}, not ${held[k] ?? start}` : dialStart(set, dials[j]) !== start ? `its slider starts at ${String(dialStart(set, dials[j]))}, not ${start}` : dialMoved(set, dials[j]) !== (held[k] !== undefined) ? 'its mark is wrong' : (starts.from(k) === 'set on the Graphics page') !== (s.cloudFine >= 0) ? `its note says "${starts.from(k)}"` : '';
        if (why) return `after ${said.join(', ')}: ${why}`;
      }
      const row = Q.ownNow(s, 'cloudFine');
      if (row !== (s.cloudFine >= 0 ? s.cloudFine : Number(tier === 'ultra'))) return `after ${said.join(', ')}: the switch shows ${row}`;
      const page = JSON.stringify(Q.ownHeld('cloudFine'));
      if (page !== JSON.stringify(FINE.filter((k) => held[k] !== undefined).map((k) => ({ slider: `the ${k}`, unit: '', value: held[k] })))) return `after ${said.join(', ')}: the page is told ${page}`;
    }
  }
  for (const k of FINE) starts.free(k);
  return '';
}
{
  // (The walk's own record joins beside the game's: its settings and quality are put back after it, and nothing of its stays held.)
  const orders = WALKED.reduce((n, w) => n + (w.mine.length + 1 + w.pins.length + 1 + 4) ** 4, 0);
  const wrong = walk(QS);
  ok(wrong === '', `a setting, a pin, letting go and the quality in every order of four (${orders} orders): the pin stands while it is held, then the setting, then the quality's, and the slider's start, its mark and the page's word say the same${wrong ? `: ${wrong}` : ''}`);
  const FILE = 'src/ui/qualityStarts.ts';
  const planted = async (from: string, to: string): Promise<string> => walk(await withFault<typeof QS>(FILE, from, to));
  const faults: [string, string][] = [
    ['a pin moved with the quality', await planted('if (!this.held.has(k)) this.tune[k] = this.start(k);', 'this.tune[k] = this.start(k);')],
    ["the player's setting not read", await planted('if (own !== undefined && s && ownMoved(s, own)) return ownStart(s, own, row);', '')],
    ['let go and still held', await planted('    this.held.delete(k);\n', '')],
    ['let go and left where it stood', await planted('    this.tune[k] = this.start(k);\n  }\n\n  /** Every', '  }\n\n  /** Every')],
    ['the page told of nothing', await planted("if (v !== null) out.push({ ...(SLIDER_OF.get(row) ?? { slider: '', unit: '' }), value: Number(v) / per });", '')],
    ['the pin not held', await planted('if (this.has(k)) this.held.add(k);', '')],
    ['the quality not taken', await planted('  layStarts();\n  return QUALITY_NOW.name;', '  return QUALITY_NOW.name;')],
    ["the slider's own start the quality's alone", await planted('start: () => starts.start(k) as number,', 'start: () => tierStart(starts[\'rows\'][k], QUALITY_NOW.name) as number,')],
  ];
  const quiet = faults.filter(([, w]) => w === '');
  ok(quiet.length === 0, `(planted, each told: ${faults.map(([what, w]) => `${what} (${w.split(': ').pop()})`).join('; ')})${quiet.length ? ` NOT TOLD: ${quiet.map(([w]) => w).join(', ')}` : ''}`);
  // Fine clouds, the switch over three numbers at once.
  const fine = walkFine(QS);
  ok(fine === '', `Fine clouds on, off and given back, its numbers pinned and let go and the quality taken in every order of four (${FINE_ACTS.length ** 4} orders): on, all three are Ultra's; off, the quality's own, and High's at Ultra; never moved, the quality's own; and a pinned one stands over them all, alone${fine ? `: ${fine}` : ''}`);
  const cells = TIER_NAMES.map((t) => `${t} ${[-1, 1, 0].map((v) => FINE.map((k) => (QS.standAtQuality(t, { ...NONE, cloudFine: v }), CLOUD_TUNE[k])).join(' ')).join(' | ')}`);
  const [h, u] = ['192 192 12000', '256 256 12000'];
  ok(cells.join('; ') === `low 112 128 12000 | ${u} | 112 128 12000; medium 160 192 12000 | ${u} | 160 192 12000; high ${h} | ${u} | ${h}; ultra ${u} | ${u} | ${h}`, `the clouds' own numbers by quality, the switch untouched, on and off (${cells.join('; ')})`);
  const plantedFine = async (from: string, to: string): Promise<string> => walkFine(await withFault<typeof QS>(FILE, from, to));
  const fineFaults: [string, string][] = [
    ['off at Ultra left at Ultra\'s', await plantedFine('picksOn(o) ? o.under : QUALITY_NOW.name', 'QUALITY_NOW.name')],
    ["on left at the quality's", await plantedFine('ownNow(s, key) ? o.on : ', '')],
    ['one of the three forgotten', await plantedFine("'clouds.raisedStepsHorizon', 'clouds.evenReach'], on:", "'clouds.raisedStepsHorizon'], on:")],
    ['a pin moved with the switch', await plantedFine('if (!this.held.has(k)) this.tune[k] = this.start(k);', 'this.tune[k] = this.start(k);')],
    ['untouched at Ultra shown off', await plantedFine('v > 0.5 : picksOn(o)', 'v > 0.5 : false')],
  ];
  ok(fineFaults.every(([, w]) => w !== ''), `(planted, each told: ${fineFaults.map(([what, w]) => `${what} (${w ? w.split(': ').pop() : 'NOT TOLD'})`).join('; ')})`);
  QS.standAtQuality('high', { ...NONE });
}
{
  // The game's own setters and sliders: a line pasted or pinned holds, the sliders let go, a quality moves only the rest.
  const cloud = cloudDialGroups().flatMap((g) => g.dials);
  const land = horizonDialsFor('horizon')!.groups.flatMap((g) => g.dials);
  const dial = (list: Dial[], k: string): Dial => list.find((d) => d.key === k)!;
  const s: OwnNumbers = { ...NONE };
  QS.standAtQuality('high', s);
  const pins: { k: string; d: Dial; set: () => unknown; at: () => unknown; v: unknown; own: OwnKey | null }[] = [
    { k: 'the trace', d: dial(cloud, 'tune.march.trace'), set: () => tuneMarch({ trace: 0.6 }), at: () => CLOUD_TUNE.trace, v: 0.6, own: 'cloudSharpness' },
    { k: 'the reach', d: dial(cloud, 'tune.march.reach'), set: () => tuneMarch({ reach: 60_000 }), at: () => CLOUD_TUNE.reach, v: 60_000, own: 'cloudReach' },
    { k: 'the steps looking up', d: dial(cloud, 'tune.march.raisedSteps'), set: () => tuneMarch({ raisedSteps: 200 }), at: () => CLOUD_TUNE.raisedSteps, v: 200, own: 'cloudFine' },
    { k: 'the steps along the horizon', d: dial(cloud, 'tune.march.raisedStepsHorizon'), set: () => tuneMarch({ raisedStepsHorizon: 220 }), at: () => CLOUD_TUNE.raisedStepsHorizon, v: 220, own: 'cloudFine' },
    { k: 'the even steps\' metres', d: dial(cloud, 'tune.march.evenReach'), set: () => tuneMarch({ evenReach: 9000 }), at: () => CLOUD_TUNE.evenReach, v: 9000, own: 'cloudFine' },
    { k: "the light's beat", d: dial(cloud, 'tune.march.bakePeriod'), set: () => tuneMarch({ bakePeriod: 3 }), at: () => CLOUD_TUNE.bakePeriod, v: 3, own: null },
    { k: 'the frame aimed at', d: dial(cloud, 'tune.give.fps'), set: () => tuneDyn({ fps: 75 }), at: () => DYN_TUNE.fps, v: 75, own: 'cloudFps' },
    { k: 'the give-way', d: dial(cloud, 'tune.give.on'), set: () => tuneDyn({ on: 0 }), at: () => DYN_TUNE.on, v: 0, own: 'cloudGiveWay' },
    { k: "the land's reach", d: dial(land, 'tune.reach'), set: () => tuneHorizon({ reach: 5000 }), at: () => HORIZON_TUNE.reach, v: 5000, own: 'terrainDistance' },
    { k: 'the first ring', d: dial(land, 'tune.lod0'), set: () => tuneHorizon({ lod0: 2000 }), at: () => HORIZON_TUNE.lod0, v: 2000, own: null },
    { k: 'the fog cap', d: dial(land, 'tune.fogCap'), set: () => tuneHorizon({ fogCap: 'on' }), at: () => HORIZON_TUNE.fogCap, v: true, own: null },
  ];
  const bad: string[] = [];
  for (const p of pins) {
    const set = setOf([p.d]);
    const start = p.at();
    p.set();
    for (const t of ['low', 'ultra', 'medium', 'high']) {
      QS.standAtQuality(t);
      if (p.at() !== p.v) bad.push(`${p.k} at ${t}: ${String(p.at())}`);
    }
    if (!dialMoved(set, p.d) || !movedLine(set).includes(p.d.key.split('.').pop()!)) bad.push(`${p.k}: neither marked nor in the line`);
    if (p.own) {
      s[p.own] = p.own === 'cloudGiveWay' || p.own === 'cloudFine' ? 1 : p.own === 'cloudSharpness' ? 0.5 : 16;
      if (p.own === 'cloudFps' || p.own === 'cloudReach') s[p.own] = 40;
      QS.layStarts();
      if (p.at() !== p.v || QS.ownHeld(p.own).length !== 1) bad.push(`${p.k}: a setting moved under the pin took its place`);
      s[p.own] = -1;
    }
    // Undone to the held number and back, and let go by its ↺.
    const state = dialState(set, p.d);
    resetDial(set, p.d);
    if (p.at() !== start || dialMoved(set, p.d)) bad.push(`${p.k} let go stands at ${String(p.at())}, not ${String(start)}`);
    putDialState(p.d, state);
    if (p.at() !== p.v || !dialMoved(set, p.d)) bad.push(`${p.k}: the undo put back ${String(p.at())}`);
    // Dragged back to its start it is let go as well.
    (p.d as Any).set(dialStart(set, p.d));
    QS.standAtQuality('low');
    const low = p.at();
    QS.standAtQuality('high');
    if (dialMoved(set, p.d) || p.at() !== start || !Object.is(low, lowOf(p.d.key))) bad.push(`${p.k} dragged to its start still held, or ${String(low)} at Low`);
  }
  ok(bad.length === 0, `the game's own setters and sliders the same: a number set by hand stands through every quality and over the player's setting, is marked, is in the copied line, is undone and is let go (${pins.map((p) => p.k).join(', ')}; ${bad.join('; ')})`);
  const words = noteWords(horizonDialsFor('horizon')!, dial(land, 'tune.reach'));
  s.terrainDistance = 12;
  QS.layStarts();
  const mine = noteWords(horizonDialsFor('horizon')!, dial(land, 'tune.reach'));
  s.terrainDistance = -1;
  QS.layStarts();
  ok(/Starts at 16000 m, by the Quality setting, High now\.$/.test(words) && /Starts at 12000 m, set on the Graphics page\.$/.test(mine), `a slider's note says where its start comes from ("${words.slice(-60)}", "${mine.slice(-50)}")`);
  // Each setter with its hold taken out loses the pin at the next quality.
  const T = await withFault<Any>('src/sky/clouds/cloudTune.ts', 'CLOUD_STARTS.hold(k);', '');
  T.tuneMarch({ trace: 0.6 });
  const D = await withFault<Any>('src/sky/clouds/cloudDyn.ts', 'GIVE_STARTS.hold(k);', '');
  D.tuneDyn({ fps: 75 });
  QS.standAtQuality('low');
  ok(T.CLOUD_TUNE.trace === 0.72 && D.DYN_TUNE.fps === 60, '(planted: the setters with nothing held, the pin is gone at the next quality)');
  QS.standAtQuality('high');
  // The console's own hold of the reach (`reach({ horizon })`), and the settings' (the page in kilometres).
  const h = emptyHold();
  const settings = { objectReach: 1, terrainRadius: 5, farRadius: 6, terrainDistance: -1 };
  const asked = [reachInForce(h, settings).horizon, (QS.standAtQuality('low'), reachInForce(h, settings).horizon), reachInForce(h, { ...settings, terrainDistance: 11 }).horizon];
  QS.standAtQuality('high');
  ok(asked.join() === '16000,8000,11000', `the reach the settings ask for is the quality's until it is moved (${asked.join(', ')})`);
}
/** What the table holds at Low, by a slider's key. */
function lowOf(key: string): unknown {
  const k = key.replace('tune.march.', 'clouds.').replace('tune.give.', 'give.').replace(/^tune\./, 'horizon.') as StartKey;
  return tierStart(k, 'low');
}

// ------------------------------------------------------------------------------------------------ 3. the settings
{
  ok(QS.OWN_KEYS.every((k) => DEFAULT_SETTINGS[k] === QS.FROM_QUALITY), "every one of them starts on the quality's number");
  const inside = QS.OWN_KEYS.every((k) => TIER_NAMES.every((t) => {
    const o = QS.OWN_SETTINGS[k];
    // (Fine clouds holds no number: whose numbers it picks is the walk's, above.)
    if ('rows' in o) return true;
    const v = Number(tierStart(o.row, t)) / o.per;
    return v >= o.min && v <= o.max;
  }));
  ok(inside, 'and at every quality that number is one a player could have picked');
  // Numbers of the ranges that something else in the game goes by as well.
  ok(QS.OWN_SETTINGS.cloudSharpness.min === DYN_TUNE.traceLeast, `the least sharpness a player may pick is the smallest picture the clouds give way to (${DYN_TUNE.traceLeast})`);
  const land = horizonDialsFor('horizon')!.groups.flatMap((g) => g.dials).find((d) => d.key === 'tune.reach') as NumberDial;
  const top = QS.OWN_SETTINGS.terrainDistance.max * 1000;
  ok(MENU_REACH_TOP.horizon === top && REACH_SLIDER_TOP === top && land.max === top, `the farthest land a player may pick is where the slider ends, where a ship's height stops adding to it and where the console begins to warn (${top} m)`);
  const s: OwnNumbers = { ...NONE, cloudSharpness: 9, cloudReach: 3, terrainDistance: 400, cloudFps: 5000 };
  const was = { ...DISPLAY_RATE };
  DISPLAY_RATE.hz = 144;
  const held = [QS.ownNow(s, 'cloudSharpness'), QS.ownNow(s, 'cloudReach'), QS.ownNow(s, 'terrainDistance'), QS.ownNow(s, 'cloudFps')];
  DISPLAY_RATE.hz = 48;
  held.push(QS.ownNow(s, 'cloudFps'), QS.ownMost('cloudFps'));
  Object.assign(DISPLAY_RATE, was);
  ok(held.join() === '1,15,16,144,60,60', `a number saved out of its range is read held to it, the frame rate to the display's own, 60 at the least (${held.join(', ')})`);
  ok(QS.ownNow({ ...NONE, cloudSharpness: NaN } as OwnNumbers, 'cloudSharpness') === tierStart('clouds.trace', 'high'), 'and one that is no number is the quality\'s');
  // Fine clouds kept in this browser: read back as it was left, gone from the save once it is given back, and a save made before it had one.
  const box = new Map<string, string>();
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, String(v)), removeItem: (k: string) => void box.delete(k) } });
  try {
    const kept: string[] = [];
    for (const v of [1, 0, -1]) {
      saveSettings({ ...DEFAULT_SETTINGS, cloudSharpness: 0.8, cloudFine: v });
      kept.push(`${v}: ${JSON.stringify((JSON.parse(box.get('swg.settings')!) as Any).cloudFine) ?? 'not written'}, read ${loadSettings().cloudFine}`);
    }
    box.set('swg.settings', JSON.stringify({ cloudSharpness: 0.8, cloudReach: 40 }));
    const old = loadSettings();
    kept.push(`an old save: ${old.cloudFine}, ${old.cloudSharpness}, ${old.cloudReach}`);
    ok(kept.join('; ') === '1: 1, read 1; 0: 0, read 0; -1: not written, read -1; an old save: -1, 0.8, 40', `Fine clouds is kept as it was left, is not written while it follows the quality, and a save that has never heard of it follows the quality (${kept.join('; ')})`);
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete (globalThis as Any).localStorage;
  }
}

// ------------------------------------------------------------------------------------------------ 4. the landmarks
{
  const T = LM.LANDMARK_TUNE;
  const row = TIER_TABLE['landmarks.on'] as unknown as boolean[];
  ok(row.join() === 'false,false,true,true', 'on at High and at Ultra, by the owner\'s word, and off below for the card\'s memory they hold');
  const at = (keep: string | null, tier: string): boolean => {
    LM.LANDMARK_STARTS.free('on');
    LM.landmarksKept(keep);
    QS.standAtQuality(tier);
    return T.on;
  };
  try {
    const free = TIER_NAMES.map((t) => at(null, t));
    const off = TIER_NAMES.map((t) => at('0', t));
    const on = TIER_NAMES.map((t) => at('1', t));
    ok(free.join() === 'false,false,true,true', `and the game goes by the table (${free.join(', ')})`);
    ok(off.every((v) => !v) && on.every((v) => v), 'and what was switched by hand, off or on, stands at every quality');
    ok(at('nonsense', 'high') === true, 'a kept word that is neither is none');
    // The slider: off chosen where the quality has it on is kept off, on chosen where it starts on is kept on, and only its ↺ lets go.
    const set = landmarkDialsFor('landmarks')!;
    const d = set.groups.flatMap((g) => g.dials).find((x) => x.key === 'on') as ChoiceDial;
    at(null, 'high');
    d.set('off');
    const kept = [T.on, dialMoved(set, d)];
    resetDial(set, d);
    kept.push(T.on, dialMoved(set, d));
    d.set('on');
    QS.standAtQuality('low');
    kept.push(T.on, dialMoved(set, d));
    resetDial(set, d);
    kept.push(T.on);
    ok(kept.join() === 'false,true,true,false,true,true,false', `the switch in the debug menu: off at High stays off, its ↺ gives it back to the quality, on chosen where it starts on is held (${kept.join(', ')})`);
    // With the game's own two handed in (`main.ts`), the switch and its ↺ go through them.
    const told: string[] = [];
    LANDMARK_SWITCH.set = (v) => void told.push(v ? 'on' : 'off');
    LANDMARK_SWITCH.free = () => void told.push('free');
    d.set('on');
    resetDial(set, d);
    LANDMARK_SWITCH.set = LANDMARK_SWITCH.free = null;
    ok(told.join() === 'on,free', `the game's own switch and its letting go are what the slider calls (${told.join(', ')})`);
    const F = await withFault<Any>('src/world/landmarkMath.ts', "  LANDMARK_STARTS.hold('on');\n}", '}');
    F.landmarksKept('0');
    QS.standAtQuality('high');
    ok(F.LANDMARK_TUNE.on === true, '(planted: the kept word not held, High turns them on over it)');
  } finally {
    LM.LANDMARK_STARTS.free('on');
    QS.standAtQuality('high');
  }
  const main = read('src/main.ts');
  ok(/localStorage\.setItem\(LANDMARK_KEEP, on \? '1' : '0'\);/.test(main) && /localStorage\.removeItem\(LANDMARK_KEEP\);/.test(main) && /landmarksKept\(localStorage\.getItem\(LANDMARK_KEEP\)\)/.test(main), 'the game keeps the word either way, forgets it when it is let go, and reads it before any world');
}

// ------------------------------------------------------------------------------------------------ 5. the page
interface MenuLike {
  root: Element0;
  onSetting: (k: string, v: unknown) => void;
  onUiSound: (a: string) => void;
  onTier: ((t: string) => void) | null;
  show(page?: string): void;
}
/** `menu.ts`'s text made a module node can load, one line of it changed where a fault is asked. */
async function loadMenu(from = '', to = ''): Promise<{ Menu: new (parent: unknown, input: unknown, settings: unknown) => MenuLike }> {
  let text = read('src/ui/menu.ts');
  if (from) {
    assert.equal(text.split(from).length, 2, `the fault's place stands once in menu.ts: ${from}`);
    text = text.replace(from, () => to);
  }
  const at = join(REPO, 'src', 'ui');
  const out = text
    .replace(/import\.meta\.env\b/g, '({ DEV: true, BASE_URL: "/" })')
    .replace('constructor(parent: HTMLElement, private readonly input: Input, private readonly settings: Settings) {', 'constructor(parent: HTMLElement, input: Input, settings: Settings) {\n    this.input = input;\n    this.settings = settings;')
    .replace(/from '(\.\.?\/[^']+)'/g, (_m, p: string) => `from '${pathToFileURL(resolve(at, /\.[a-z]+$/.test(p) ? p : `${p}.ts`)).href}'`);
  const dir = mkdtempSync(join(tmpdir(), 'ui-starts-'));
  try {
    const file = join(dir, 'menu-starts.ts');
    writeFileSync(file, out);
    return (await import(pathToFileURL(file).href)) as never;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
{
  const page = new StandInPage();
  page.install(storage());
  const input = { bindings: new Proxy({}, { get: () => ['Backquote'] }), resetBindings() {}, assignKey() {} };
  /** The page pressed through as a player would, everything it says and writes on the way. */
  const through = (M: Awaited<ReturnType<typeof loadMenu>>): string[] => {
    const settings = structuredClone(DEFAULT_SETTINGS) as Settings;
    QS.standAtQuality('high', settings);
    const parent = page.createElement('div');
    page.body.append(parent);
    const menu = new M.Menu(parent, input, settings);
    const calls: string[] = [];
    menu.onSetting = (k, v) => {
      calls.push(`${k}=${JSON.stringify(v)}`);
      QS.layStarts();
    };
    menu.onUiSound = () => {};
    menu.show('graphics');
    const body = menu.root.querySelector('.menu-body')!;
    const el = (k: string): Element0 => body.querySelector(`input[data-key="${k}"]`)!;
    const row = (k: string): Element0 => el(k).closest('.knob')!;
    const says = (k: string): string => {
      const own = row(k).querySelector('.knob-own')!;
      const quick = row(k).querySelectorAll('.knob-quick').map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' ');
      return `${k} ${el(k).type === 'checkbox' ? (el(k).checked ? 'on' : 'off') : row(k).querySelector('.value')!.textContent}${quick ? ` [${quick}]` : ''} (${own.textContent}${own.disabled ? '' : ', to press'})`;
    };
    const note = (k: string): string => row(k).querySelector('small')?.textContent ?? '';
    const out: string[] = [];
    out.push(['cloudFps', 'cloudGiveWay', 'cloudSharpness', 'cloudFine', 'cloudReach', 'terrainDistance'].map(says).join('; '));
    // 30, one press away; then back.
    page.click(row('cloudFps').querySelector('.knob-quick[data-to="30"]')!);
    out.push(`30 pressed: ${says('cloudFps')}, the clouds aim at ${DYN_TUNE.fps}, ${calls.splice(0).join(' ')}`);
    page.click(row('cloudFps').querySelector('.knob-own')!);
    out.push(`back pressed: ${says('cloudFps')}, the clouds aim at ${DYN_TUNE.fps}, ${calls.splice(0).join(' ')}`);
    // A slider dragged: the readout and the button say so as it moves, nothing drawn again under the thumb.
    const drag = el('cloudSharpness');
    page.enter(drag, '0.5', ['input']);
    out.push(`dragged: ${says('cloudSharpness')}, ${el('cloudSharpness') === drag ? 'the same slider' : 'another slider'}, the picture ${CLOUD_TUNE.trace}, ${calls.splice(0).join(' ')}`);
    page.click(row('cloudSharpness').querySelector('.knob-own')!);
    out.push(`back pressed: ${says('cloudSharpness')}, the picture ${CLOUD_TUNE.trace}, ${calls.splice(0).join(' ')}`);
    page.enter(el('cloudGiveWay'), 'false', ['change']);
    out.push(`switched: ${says('cloudGiveWay')}, the clouds' own ${DYN_TUNE.on}, ${calls.splice(0).join(' ')}, the rate ${row('cloudFps').classList.contains('disabled') ? 'greyed' : 'not greyed'}`);
    page.click(row('cloudGiveWay').querySelector('.knob-own')!);
    calls.length = 0;
    // A pin wins, and the row says so; let go, the row is the number drawn again.
    tuneMarch({ trace: 0.6 });
    page.enter(el('cloudSharpness'), '0.9', ['input']);
    menu.show('graphics');
    out.push(`pinned at 0.6 and set to 0.9: ${says('cloudSharpness')}, the picture ${CLOUD_TUNE.trace}, "${/The debug menu.*$/.exec(note('cloudSharpness'))?.[0] ?? ''}"`);
    CLOUD_STARTS.free('trace');
    menu.show('graphics');
    out.push(`let go: the picture ${CLOUD_TUNE.trace}, "${/The debug menu.*$/.exec(note('cloudSharpness'))?.[0] ?? ''}"`);
    page.click(row('cloudSharpness').querySelector('.knob-own')!);
    // A sky with no flat layer in it: the row says it moves nothing here, and says nothing of it where there is one.
    const quiet = /This sky has no such layer.*$/;
    REACH_READ.plain = false;
    menu.show('graphics');
    const told = quiet.exec(note('cloudReach'))?.[0] ?? '';
    REACH_READ.plain = true;
    menu.show('graphics');
    out.push(`no flat layer: "${told}"; one: "${quiet.exec(note('cloudReach'))?.[0] ?? ''}"`);
    // Fine clouds: three numbers by one switch, the word under it naming each one pinned, the page's reset, and Ultra, where it is on by itself.
    const three = (): string => FINE.map((k) => CLOUD_TUNE[k]).join(' ');
    calls.length = 0;
    page.enter(el('cloudFine'), 'true', ['change']);
    out.push(`fine: ${says('cloudFine')}, ${three()}, ${calls.splice(0).join(' ')}`);
    tuneMarch({ raisedSteps: 200, evenReach: 9000 });
    menu.show('graphics');
    out.push(`two of them pinned: ${says('cloudFine')}, ${three()}, "${/The debug menu.*$/.exec(note('cloudFine'))?.[0] ?? ''}"`);
    CLOUD_STARTS.free('raisedSteps');
    CLOUD_STARTS.free('evenReach');
    calls.length = 0;
    page.click(body.querySelector('.reset-gfx')!);
    out.push(`the page reset: ${says('cloudFine')}, ${three()}, ${calls.filter((c) => c.startsWith('cloudFine')).join(' ')}`);
    QS.standAtQuality('ultra');
    menu.show('graphics');
    const own = says('cloudFine');
    page.enter(el('cloudFine'), 'false', ['change']);
    out.push(`at Ultra: ${own}; switched: ${says('cloudFine')}, ${three()}`);
    page.click(row('cloudFine').querySelector('.knob-own')!);
    // Another quality: what is not moved shows the new number.
    QS.standAtQuality('low');
    menu.show('graphics');
    out.push(`at Low: ${['cloudSharpness', 'cloudReach', 'terrainDistance'].map(says).join('; ')}`);
    QS.standAtQuality('high', { ...NONE });
    parent.remove();
    return out;
  };
  const WANT = [
    "cloudFps 60 a second [30 60] (from Quality); cloudGiveWay on (from Quality); cloudSharpness 100% (from Quality); cloudFine off (from Quality); cloudReach 50 km (from Quality); terrainDistance 16.0 km (from Quality)",
    "30 pressed: cloudFps 30 a second [30* 60] (back to Quality's, to press), the clouds aim at 30, cloudFps=30",
    'back pressed: cloudFps 60 a second [30 60] (from Quality), the clouds aim at 60, cloudFps=-1',
    "dragged: cloudSharpness 50% (back to Quality's, to press), the same slider, the picture 0.5, cloudSharpness=0.5",
    'back pressed: cloudSharpness 100% (from Quality), the picture 1, cloudSharpness=-1',
    "switched: cloudGiveWay off (back to Quality's, to press), the clouds' own 0, cloudGiveWay=0, the rate greyed",
    `pinned at 0.6 and set to 0.9: cloudSharpness 90% (back to Quality's, to press), the picture 0.6, "The debug menu's "Trace size" holds this at 60%, and that wins until its ↺ is pressed there."`,
    'let go: the picture 0.9, ""',
    'no flat layer: "This sky has no such layer, so moving it changes nothing here."; one: ""',
    "fine: cloudFine on (back to Quality's, to press), 256 256 12000, cloudFine=1",
    `two of them pinned: cloudFine on (back to Quality's, to press), 200 256 9000, "The debug menu holds "Most steps looking up" at 200 and "Even steps over" at 9000 m, and that wins until the ↺ of each is pressed there."`,
    'the page reset: cloudFine off (from Quality), 192 192 12000, cloudFine=-1',
    "at Ultra: cloudFine on (from Quality); switched: cloudFine off (back to Quality's, to press), 192 192 12000",
    'at Low: cloudSharpness 72% (from Quality); cloudReach 30 km (from Quality); terrainDistance 8.0 km (from Quality)',
  ];
  const got = through(await loadMenu());
  got.forEach((line, i) => ok(line === WANT[i], line === WANT[i] ? line : `\n  ${line}\n  not\n  ${WANT[i]}`));
  ok(got.length === WANT.length, `${got.length} looks at the page`);
  const planted = async (from: string, to: string): Promise<number> => through(await loadMenu(from, to)).findIndex((line, i) => line !== WANT[i]) + 1;
  const faults = [await planted('k.own ? [ownIdleNote(k), ownHeldNote(k)] : []', 'k.own ? [ownIdleNote(k)] : []'), await planted('k.own ? [ownIdleNote(k), ownHeldNote(k)] : []', 'k.own ? [ownHeldNote(k)] : []'), await planted('const v = k.own ? ownNow(this.settings, k.key as OwnKey) : this.settings[k.key];', 'const v = this.settings[k.key];')];
  ok(faults.join() === '7,9,1', `(planted: the pin's word not written is told at look ${faults[0]}, the reach's word at ${faults[1]}, the row showing its own number and not the quality's at ${faults[2]})`);
  const main = read('src/main.ts');
  const cases = /case 'cloudFps':\n\s*case 'cloudGiveWay':\n\s*case 'cloudSharpness':\n\s*case 'cloudFine':\n\s*case 'cloudReach':\n[\s\S]{0,300}?layStarts\(\);/.test(main);
  ok(cases && /if \(displayFrame\(stamp\)\) layStarts\(\);/.test(main), "the game lays the starts again when one of them is moved, and when the display's rate is read");
}

// ------------------------------------------------------------------------------------------------ 6. the display's rate
{
  const R = DISPLAY_RATE as { hz: number; read: boolean };
  let t = 0;
  const run = (ms: number, n: number, waver = 0, slow = 0): number => {
    let told = 0;
    for (let i = 0; i < n; i++) if (displayFrame((t += ms * (slow && i % slow === 0 ? 2 : 1) + (i % 2 ? waver : -waver)))) told++;
    return told;
  };
  ok(R.hz === 240 && !R.read, 'nothing read yet: the most a player may ever ask for');
  const at60 = [run(1000 / 60, 10, 0.2), R.hz, run(1000 / 60, 400, 0.2, 7), R.hz];
  ok(at60[0] === 0 && at60[1] === 240 && at60[2] === 1 && at60[3] === 60, `a 60 Hz display, its stamps wavering and one frame in seven missed, is read once, as ${at60[3]}`);
  const slower = [run(1000 / 30, 200), R.hz];
  ok(slower.join() === '0,60', 'a game that runs at half the rate does not read it lower');
  const stray = [run(4, 3), run(1000 / 60, 400), R.hz];
  ok(stray.join() === '0,0,60', `a few short frames are no quicker display (${DISPLAY_HITS} of a length are)`);
  const quick = [run(1000 / 144, 400, 0.1), R.hz];
  ok(quick.join() === '1,144', `the game moved to a 144 Hz display reads it (${quick.join(', ')})`);
  ok(run(5000, 3) === 0 && displayFrame(t) === false && R.hz === 144, 'a frame back from a hidden tab, and two alike, are not counted');
  const child = (arg: string): { least: number; hz: number } => {
    const r = spawnSync(process.execPath, ['--expose-gc', '--max-semi-space-size=64', fileURLToPath(import.meta.url), 'alloc', arg], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout.trim().split('\n').pop()!) as { least: number; hz: number };
  };
  const plain = child('plain');
  const leaks = child('leak');
  // (The window's own reading makes a few hundred bytes; a number a frame would be 720,000.)
  ok(plain.least < 4000 && plain.hz === 60 && leaks.least > plain.least + 4000, `60,000 frames make nothing (${plain.least} bytes in all; ${leaks.least} with one small list made every 256 frames)`);
}

console.log(`\nqualityStarts: ${checks} checks passed`);
