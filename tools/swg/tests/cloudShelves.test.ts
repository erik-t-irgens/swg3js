// The clouds' sliders on their shelves (`src/ui/dialShelves.ts`, `src/sky/clouds/cloudShelves.ts`, and each slider's own row in
// `cloudDials.ts` and `cloudRun.ts`), and what every key a pin or a pasted line may use still does:
//   1. nothing lost: every row of the owner's review stands on the shelf they gave it, once, or is named here as merged or gone; every
//      slider the review never listed stands on the shelf named here;
//   2. what is seen first: the 28 daily sliders in the order one tunes them, everything else folded, a type's page its Base alone;
//   3. finding: a word of a name or a note finds the slider wherever it stands, and "Changed only" lists what stands away from its start;
//   4. a slider that does nothing now says why, in its own row, on its own shelf;
//   5. the words: a name in plain words, a note of three short sentences at most with nothing in it but what one sees, and its start read
//      from where the reset reads it;
//   6. every start as it stood, of every table a slider of the clouds' starts from and on every world (the ones by quality are
//      `qualityStarts.test.ts`' to hold);
//   7. the owner's eight pins, and a pasted line of every slider that merged or went.
// Each is run once more on the code with its line taken out (`withFault`), and fails there.
//
// Run: node tools/swg/tests/cloudShelves.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAP_NO_SLIDER, cloudDialGroups } from '../../../src/sky/clouds/cloudDials.ts';
import { CLOUD_IN, CLOUD_RUN, cloudDialSet, cloudsDebug } from '../../../src/sky/clouds/cloudRun.ts';
import { CLOUD_TIER_KEYS, CLOUD_TUNE } from '../../../src/sky/clouds/cloudTune.ts';
import { DYN_TUNE } from '../../../src/sky/clouds/cloudDyn.ts';
import { CLOUD_LOOK } from '../../../src/sky/clouds/cloudShape.ts';
import { PROFILE_LOOK } from '../../../src/sky/clouds/cloudProfile.ts';
import { RECIPE_TUNE } from '../../../src/sky/clouds/cloudRecipe.ts';
import { CLOUD_MAP_TUNE } from '../../../src/sky/clouds/cloudMap.ts';
import { SHEET_PAGE_KEYS, SHEET_TUNE, SHEET_TYPES, SK, baseOf, clearSheets } from '../../../src/sky/clouds/cloudSheets.ts';
import { SHEET_LOOK } from '../../../src/sky/clouds/cirrusSheet.ts';
import { STORM_TUNE } from '../../../src/sky/clouds/cloudStorm.ts';
import { HERO_TUNE } from '../../../src/sky/clouds/cloudHero.ts';
import { CLOUD_TYPE_TUNE } from '../../../src/sky/clouds/cloudLayers.ts';
import { CLOUD_SHADOW_TUNE } from '../../../src/sky/clouds/cloudSun.ts';
import { climateWorlds, cloudStartFor } from '../../../src/sky/clouds/cloudClimate.ts';
import { climateFor } from '../../../src/world/weatherSchedule.ts';
import { SHADOW_DIALS } from '../../../src/world/shadowDials.ts';
import { landmarkDialsFor } from '../../../src/world/landmarkDials.ts';
import { horizonDialsFor } from '../../../src/world/horizon/horizonDials.ts';
import { starsDialsFor } from '../../../src/sky/night/nightTune.ts';
import { choiceShown, findDials, idleWords, noteWords, placedDials, shelfFaults, shelvesOf } from '../../../src/ui/dialShelves.ts';
import { dialMoved, dialStart, resetDials, type Dial, type DialGroup, type DialSet, type NumberDial } from '../../../src/ui/dials.ts';
import { standAtQuality } from '../../../src/ui/qualityStarts.ts';
import { startRowsOf } from '../../../src/ui/qualityTiers.ts';
import { atBase, withFault } from './atBase.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  if (process.env.VERBOSE) console.log(`ok   ${what}`);
};
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const attach = (id: string) => CLOUD_RUN.attach({ planetId: id, packId: id, weights: climateFor(id, 5), groundY: 12.5, renderer: null });
CLOUD_IN.tau = 1_796_000_000.5;
attach('naboo');
const set = cloudDialSet();
const dials = set.groups.flatMap((g) => g.dials);
const at = (k: string): Dial => dials.find((d) => d.key === k)!;
const num = (k: string): NumberDial => at(k) as NumberDial;
const said = (o: Record<string, unknown>): string[] => ((cloudsDebug(o) as Any).said ?? []).map(String);

// ---- the review's rows, each on the shelf the owner gave it. A sheet's row stood there once for every type (`sheet.`), and a layer's once
// for every layer (`set.`).
const REVIEW: Readonly<Record<string, string>> = {
  Front: `tune.give: traceLeast
    tune.march: trace reach lightReach minTransmittance evenReach grow farStep farSteps fadeElev seeBand stormReach towerReach fade raisedSteps raisedStepsHorizon liveSteps bakePeriod longShadows longReach longDiffuse openness deckSky deepLight
    tune.recipe: shadeDetail
    tune.shadow: strength`,
  Players: 'tune.give: on fps',
  Artistic: `: keep reset layer.add
    set: on type0 type1 type2 base thickness cover0 cover1 cover2 cover3 cover4 share0 share1 share2 mixScale density cellSize drift turn diurnal
    sheet: shapeTile detailTile curlTile curlReach erodeLow erodeHigh density flatBase denseFrom from to wetThickens wetFirms rise lean stretch anvilLean anvilFill stormAnvilDepth anvilFlare anvilFlareSoft anvilLid overshoot overshootWidth anvilErodeLow anvilErodeHigh anvilStreaks
    tune: scale mixSoft
    tune.look: shapeTile tallness droplet albedo octaveExtinction octaveLight octavePhase powder ambient belly nightDrama rim rimSharp rimLow glow skyAbove skyFill skyLeast skyBorrow lean warp rainBelly sunNeutral neutralFrom neutralTo duskAmbient moonLight octaveGain airFront octaveBase groundBounce
    tune.map: regionCells regionClear regionK fieldCells fieldK groupCells gapFade gapShowers baseSpread towerGain towerShare towerCluster towerCells towerStorm weatherScale weatherAmp weatherTower wetFrom wetFull rainDepth rainFull rainFade orogHigh orogWind orogLee orogTower baseTerrain
    tune.march: clockSpeed
    tune.profile: sigma ambientDepth ambientLeast glow ambientPower glowPower glowBase relaxAway relaxToward
    tune.recipe: dilate shapeTile detailTile curlTile curlReach erodeLow erodeHigh density groupsGather towersRaise baseFromMap flatBase denseFrom wetThickens wetFirms rise
    tune.situations: morningAt morningWidth afternoonAt afternoonWidth eveningAt eveningWidth moistPerLevel moistAt windFloor windFull afterSpan rainFrom rainFull
    tune.storms: on ceiling most differ width fill life hold grow rise rainIn rainOut linger spread stream upwind anvilIn anvilFade baseWidth baseHeight ring ringOut ringRain heaps`,
  Debugging: `tune.give: over mainShare cardShare calm calmMost panic cardEvery bandFrom bandSafe bandRetry
    tune.look: spikeMost cone
    tune.map: groupLife baseGroup cellLife groupK heapCells peakJitter peakFall heapRough heapEdge
    tune.march: rayBudget lightExtra jitter nearStep stepGrowth startShare tileShift steadyNear fadeBase freshWind freshFar nearFogFresh nearFogReach staleCalm staleWind staleMost turnShare turnFull windFull depthMatch surfaceMatch surfaceMatchM ownSurface nextRay gapRays reuse reactive cutMove cutTurn cutZoom lightCone marchBands bakeFirstSweeps lightBake
    tune.recipe: slide curlSlide shapeSlide shapeRise detailSlide detailRise warp warpTile warpSlide heapsDraw
    tune.situations: sizeEase
    set: edge
    sheet: anvil anvilDepth`,
  // The rows they said yes to losing.
  '': `tune.profile: todayGlow
    tune.map: restShare topLow heapCrease creaseWidth
    tune.recipe: anvil anvilDepth anvilLean stratusFrom stratocumulusFrom cumulusFrom toweringFrom cumulonimbusFrom nimbostratusFrom stratusTo stratocumulusTo cumulusTo toweringTo cumulonimbusTo nimbostratusTo
    tune.march: bakeRealClock bakeKeep
    tune.give: farLeast`,
};
/** A slider of the review that is another's now: the key it is read into. (`look.glow` and its share are one number between them.) */
const MERGED: Record<string, string> = { 'tune.look.glow': 'tune.look.innerGlow', 'tune.profile.todayGlow': 'tune.look.innerGlow' };
for (const t of ['stratus', 'stratocumulus', 'cumulus', 'towering', 'cumulonimbus', 'nimbostratus']) for (const [end, k] of [['From', 'from'], ['To', 'to']]) MERGED[`tune.recipe.${t}${end}`] = `tune.sheets.${t}.base.${k}`;
for (const k of ['anvil', 'anvilDepth', 'anvilLean']) MERGED[`tune.recipe.${k}`] = `tune.sheets.cumulonimbus.base.${k}`;
/** Gone, with what they did at their start kept. (`give.farLeast` went with the review itself; a big storm's life is its rain's now, with what it grows and fades for; its shape is drawn from its field, whose points are where they are.) */
const GONE = ['tune.march.bakeRealClock', 'tune.march.bakeKeep', 'tune.give.farLeast', 'tune.hero.life', 'tune.hero.grown', 'tune.hero.fullShape'];
/** Gone as sliders on the owner's word of 27 December, their numbers standing: no cloud reads them, only the rain under older heaps. */
const SLIDER_GONE = MAP_NO_SLIDER.map((k) => `tune.map.${k}`);

/** What the review never listed, by the heading each stands under (`CloudPlace`); the ice's rows are cirrus's page's. */
const UNLISTED: Readonly<Record<string, string>> = {
  edges: 'tune.look: innerGlow',
  bigStorm: 'tune.hero: weather chance grows fades rainAside turns banding tower anvil base size anvilWidth baseWidth skinOut skinIn fill carving wispy density turn leanDownwind',
  shipLight: 'tune.glow: light reach shade shadeSoft shadeLeast shadeFrom',
  storms: 'tune.flash: bright often large',
  steps: 'tune.storms: nearing',
  high: 'ice: thickness deepest size oftenPlain oftenFibres oftenHooks oftenKnots oftenRipples fullSky fullFrom fullTo veilDepth iceSharp iceBroad iceEven bounce skyLight passFade',
  kinds: 'types: cells stretch density wet base thickness cellSize',
  mapWorkings: 'tune.map: wetNarrow holdMean holdEnds sheetScale mixContrast regionEdge regionCover regionWet regionDustClear regionDustBelow slopeReach leeReach hScale slopeRef groundSmooth orogRoom',
  rainWorkings: 'tune.map: rainFollowsCloud rainEvery rainRing wetFromRows rainEmbed',
  ships: 'ship: above least',
  older: 'tune.map: edgeMin edgeSpan rainCore rainTower',
};
const keysOf = (text: string): string[] => text.split('\n').flatMap((l) => {
  const [head, rest] = [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()];
  return rest.split(/\s+/).map((k) => (head ? `${head}.${k}` : k));
});
/** A key as the review names it: a sheet's row once for all its types and situations, a layer's once for all the layers. */
const rowOf = (k: string): string =>
  k
    .replace(/^tune\.sheets\.([a-z]+)\.\w+\.(\w+)$/, (_, t, d) => (t === 'cirrus' ? `ice.${d}` : `sheet.${d}`))
    .replace(/^set\.\d+\./, 'set.')
    .replace(/^tune\.types\.\w+\./, 'types.');

/** What is wrong with a set beside the review: every row lost, on another shelf than the owner's, or shown twice. */
function wrongPlaces(s: DialSet): string[] {
  const out = [...shelfFaults(s)];
  const placed = placedDials(shelvesOf(s));
  const shelfAt = new Map<string, Set<string>>();
  const headAt = new Map<string, Set<string>>();
  const seen = new Set<string>();
  for (const f of placed) {
    if (seen.has(f.dial.key)) out.push(`${f.dial.key} is shown twice`);
    seen.add(f.dial.key);
    const row = rowOf(f.dial.key);
    (shelfAt.get(row) ?? shelfAt.set(row, new Set()).get(row)!).add(f.shelf.title);
    (headAt.get(row) ?? headAt.set(row, new Set()).get(row)!).add(f.section.id);
  }
  for (const [shelf, text] of Object.entries(REVIEW)) {
    for (const k of keysOf(text)) {
      if (k in MERGED || GONE.includes(k) || SLIDER_GONE.includes(k)) {
        if (shelfAt.has(k)) out.push(`${k} should be gone`);
        if (k in MERGED && !seen.has(MERGED[k])) out.push(`${k} went to ${MERGED[k]}, which is not there`);
        continue;
      }
      const on = [...(shelfAt.get(k) ?? [])].join(' and ');
      if (on !== shelf) out.push(`${k}: ${on || 'nowhere'}, not ${shelf}`);
    }
  }
  for (const [head, text] of Object.entries(UNLISTED)) for (const k of keysOf(text)) if ([...(headAt.get(k) ?? [])].join() !== head) out.push(`${k}: under ${[...(headAt.get(k) ?? [])].join() || 'nothing'}, not ${head}`);
  return out;
}

/** The menu's set with the clouds' groups of another `cloudDials.ts` in place of today's: Advanced, which the run makes, stays. */
const setOf = (groups: DialGroup[]): DialSet => ({ ...set, groups: [...groups, set.groups[set.groups.length - 1]] });
/** A row of a table of `cloudDials.ts`, as it stands. */
const DIALS_TEXT = read('src/sky/clouds/cloudDials.ts');
function rowText(k: string, words: string): string {
  const line = DIALS_TEXT.split('\n').find((l) => l.trim().startsWith(`${k}: ['${words}'`));
  if (!line) throw new Error(`no row ${k} called ${words}`);
  return line;
}
/** What `cloudDials.ts` makes with one row written another way. */
async function dialsWith(row: string, to: string): Promise<DialSet> {
  const F = await withFault<{ cloudDialGroups: typeof cloudDialGroups }>('src/sky/clouds/cloudDials.ts', row, to);
  return setOf(F.cloudDialGroups());
}

// ---- 1. nothing lost
{
  const rows = Object.values(REVIEW).flatMap(keysOf);
  ok(rows.length === 293 && new Set(rows).size === 293, `the review's 293 rows, each once (${rows.length})`);
  const wrong = wrongPlaces(set);
  ok(wrong.length === 0, `every row of the review on its shelf, or merged or gone by name, and every other slider where it is named (${wrong.slice(0, 6).join('; ')})`);
  const known = new Set([...rows, ...Object.values(UNLISTED).flatMap(keysOf)]);
  const more = [...new Set(dials.map((d) => rowOf(d.key)))].filter((k) => !known.has(k));
  // (A slider made since needs a place of its own, which `shelfFaults` asks, and nothing here.)
  if (more.length) console.log(`     on a shelf, and in no list here: ${more.join(', ')}`);
  ok(dials.filter((d) => d.players).map((d) => d.key).sort().join() === 'tune.give.fps,tune.give.on,tune.march.evenReach,tune.march.raisedSteps,tune.march.raisedStepsHorizon,tune.march.reach,tune.march.trace', 'the four numbers the owner gave to players carry the mark, and the three "Fine clouds" moves together');
  // Its place taken out of a row, another shelf's given, a row lost: each is told.
  const trace = rowText('trace', 'Trace size');
  const noPlace = wrongPlaces(await dialsWith(trace, trace.replace(/, 'sharp'\],$/, ", undefined as never],")));
  ok(noPlace.some((w) => w === 'tune.march.trace has no place') && noPlace.some((w) => /^tune\.march\.trace: Debugging, not Front$/.test(w)), `a row with no place is told (${noPlace.join('; ')})`);
  const moved = wrongPlaces(await dialsWith(trace, trace.replace("'sharp']", "'steps']")));
  ok(moved.length === 1 && moved[0] === 'tune.march.trace: Debugging, not Front', `and one on another shelf (${moved.join('; ')})`);
  const lost = wrongPlaces({ ...set, groups: set.groups.map((g) => ({ ...g, dials: g.dials.filter((d) => d.key !== 'tune.look.albedo') })) });
  ok(lost.some((w) => /^tune\.look\.albedo: nowhere/.test(w)), 'and one that is lost');
  // The shadow tool's shelves the same way.
  ok(SHADOW_DIALS.shelves !== undefined && shelfFaults(SHADOW_DIALS).length === 0 && placedDials(shelvesOf(SHADOW_DIALS)).length === SHADOW_DIALS.groups.reduce((n, g) => n + g.dials.length, 0), `the shadow maps' sliders each on a shelf too (${shelfFaults(SHADOW_DIALS).join('; ')})`);
}

// ---- 2. what is seen first
{
  const shelves = shelvesOf(set);
  ok(shelves.map((s) => s.title).join() === 'Front,Players,Artistic,Debugging', 'the shelves in the order they are needed');
  const open = shelves.filter((s) => !s.shut).flatMap((s) => s.parts.filter((p) => !p.shut));
  const first = open.flatMap((p) => p.sections.flatMap((x) => x.dials.map((d) => d.key)));
  ok(first.length === 28, `28 sliders at first sight (${first.length})`);
  ok(first.join() === [...['trace', 'raisedSteps', 'raisedStepsHorizon', 'evenReach', 'grow', 'farStep', 'farSteps', 'minTransmittance', 'seeBand', 'reach', 'stormReach', 'towerReach', 'fade', 'fadeElev'].map((k) => `tune.march.${k}`), 'tune.shadow.strength', ...['longShadows', 'longReach', 'longDiffuse', 'openness', 'deckSky', 'lightReach', 'deepLight'].map((k) => `tune.march.${k}`), 'tune.recipe.shadeDetail', 'tune.march.bakePeriod', 'tune.march.liveSteps', 'tune.give.traceLeast', 'tune.give.on', 'tune.give.fps'].join(), 'how sharp, how far, how soft, how often, in the order one tunes them');
  ok(open.slice(0, 4).map((p) => p.title).join() === 'How sharp,How far,How soft: light and shadow,How often', 'under those headings');
  const last = shelves[3];
  ok(last.shut && last.parts.every((p) => p.shut) && /^Comparisons: these go after the artistic pass$/.test(last.parts.at(-1)!.title), 'Debugging is folded shut, its comparison switches together under a heading that says when they go');
  ok(shelves[2].parts.map((p) => p.title).join() === "Shape,Light,Colour and dusk,Storms,High clouds,This world's layers,By hour and weather" && shelves[2].parts.every((p) => p.shut), 'Artistic by what one sees, each part folded');
  // A type's page shows its Base alone; a situation is brought up by its button, or by standing away from the start.
  const types = shelves[2].parts[0].sections.find((x) => x.id === 'types')!;
  const row = types.pages[1];
  const page = ['cumulus', 'base'];
  const shown = (): string[] => row.choices.filter((c) => choiceShown(set, types, row, page, c.id)).map((c) => c.id);
  ok(row.add !== undefined && row.choices.length === 11 && shown().join() === 'base', `a type's page is Base alone, the ${row.choices.length - 1} others behind a button`);
  num('tune.sheets.cumulus.evening.erodeLow').set(num('tune.sheets.cumulus.base.erodeLow').get() + 0.1);
  ok(shown().join() === 'base,evening', 'one that holds a change is shown');
  resetDials(set);
  ok(shown().join() === 'base', 'and is put away with it');
}

// ---- 3. finding, and what stands away from its start
{
  const shelves = shelvesOf(set);
  const find = (typed: string, moved = false): string[] => findDials(set, shelves, typed, moved).map((f) => f.dial.key);
  // The three tasks, by hand of the box and the button.
  ok(find('cheaper')[0] === 'tune.march.trace', `"cheaper" brings up Trace size first (${find('cheaper').slice(0, 4).join(', ')})`);
  for (const words of ['ground shadow', 'softer shadow', 'shadow on the ground']) ok(find(words)[0] === 'tune.shadow.strength', `"${words}" brings up the clouds' shadow on the ground first (${find(words).slice(0, 4).join(', ')})`);
  ok(findDials(SHADOW_DIALS, shelvesOf(SHADOW_DIALS), 'shadow soft', false).length > 0, 'and the shadow maps have a softness of their own to find');
  ok(find('trace SIZE').includes('tune.march.trace') && find('tune.march.trace')[0] === 'tune.march.trace' && find('no such words here').length === 0, 'a name in any case, a key as a line writes it, and nothing for nothing');
  ok(find('thin below').length === 7, `a slider every type has comes up once a type and once for all, not once a situation too (${find('thin below').length})`);
  ok(find('thin below evening').every((k) => k.includes('.evening.')) && find('thin below evening').length > 0, 'and on the page whose name is typed');
  ok(find('', true).length === 0, 'nothing stands away from its start');
  num('tune.shadow.strength').set(0.5);
  num('tune.look.albedo').set(0.9);
  num('tune.sheets.cumulus.evening.erodeLow').set(num('tune.sheets.cumulus.base.erodeLow').get() + 0.1);
  num('tune.map.cellLife').set(num('tune.map.cellLife').get() * 2);
  ok(find('', true).join() === 'tune.shadow.strength,tune.sheets.cumulus.evening.erodeLow,tune.look.albedo,tune.map.cellLife', `"Changed only" lists the four moved, from every shelf (${find('', true).join(', ')})`);
  ok(find('evening', true).join() === 'tune.sheets.cumulus.evening.erodeLow', 'and the box looks among them');
  resetDials(set);
  ok(find('', true).length === 0, 'Reset all puts every one back');
  // The button that only does something is no change: "Add a layer" pressed or not stands in no list.
  ok(!dialMoved(set, at('layer.add')) && !dialMoved(set, at('reset')), 'a button that only does something never counts as moved');
}

// ---- 4. a slider that does nothing now
{
  const stood = (k: string): string => placedDials(shelvesOf(set)).find((f) => f.dial.key === k)?.section.id ?? '';
  const cases: [key: string, by: string, off: number | string, on: number | string][] = [
    ['tune.march.bakePeriod', 'tune.march.lightBake', 'off', 'on'],
    ['tune.march.longShadows', 'tune.march.lightBake', 'off', 'on'],
    ['tune.give.traceLeast', 'tune.give.on', 'off', 'on'],
    ['tune.map.heapCells', 'tune.recipe.heapsDraw', 0, 1],
    ['tune.storms.life', 'tune.storms.on', 'off', 'on'],
    ['tune.sheets.cumulonimbus.base.anvil', 'tune.storms.on', 'on', 'off'],
  ];
  for (const [k, by, off, on] of cases) {
    const was = at(by).get();
    const here = stood(k);
    (at(by) as Any).set(off);
    const idle = idleWords(at(k));
    const still = stood(k);
    (at(by) as Any).set(on);
    ok(/^Does nothing (?:now|while)\b/.test(idle) && idle.includes(at(by).label) && still === here && here !== '' && idleWords(at(k)) === '', `${at(k).label} with ${at(by).label} at ${off}: "${idle}", its row where it was; at ${on} it says nothing`);
    (at(by) as Any).set(was);
  }
  resetDials(set);
  const F = await withFault<{ cloudDialGroups: typeof cloudDialGroups }>('src/sky/clouds/cloudDials.ts', "const needsStorms = (): string | null => (STORM_TUNE.on > 0.5 ? null : 'needs Storms on');", 'const needsStorms = (): string | null => null;');
  (at('tune.storms.on') as Any).set('off');
  const quiet = F.cloudDialGroups().flatMap((g) => g.dials).find((d) => d.key === 'tune.storms.life')!;
  ok(idleWords(quiet) === '' && idleWords(at('tune.storms.life')) !== '', 'with its reason taken out it says nothing, and this is told');
  resetDials(set);
}

// ---- 5. the words
/** What a note may not hold: history, the code, a formula, or somebody's name for a piece of work. */
const NOT_SEEN = /\b(?:wave|commit|step \d|part [A-D]\b|brief|review|fixer|formerly|used to|was (?:once|then)|since (?:the )?\d|(?:January|February|March|April|May|June|July|August|September|October|November|December) \d|\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December)|20\d\d|owner|uniform|shader|lane|\.ts\b|e\^|exp\()|`|[A-Z]{3,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b/;
function wrongWords(s: DialSet): string[] {
  const out: string[] = [];
  const told = new Set<string>();
  for (const g of s.groups) for (const d of g.dials) {
    const row = `${rowOf(d.key)}|${d.note}`;
    if (told.has(row)) continue;
    told.add(row);
    const words = noteWords(s, d);
    const sentences = d.note.replace(/(?:It starts|Starts) (?:at|on|off)[^.]*(?:\.\d+[^.]*)*\.(?= |$)/g, '').split(/(?<=[.!?:])\s+(?=[A-Z0-9])/).filter((x) => x.trim() && /[.!?]$/.test(x));
    if (sentences.length > 3) out.push(`${d.key}: ${sentences.length} sentences`);
    const bad = NOT_SEEN.exec(d.note) ?? NOT_SEEN.exec(d.label);
    if (bad) out.push(`${d.key}: "${bad[0]}"`);
    if ((words.match(/\b(?:It starts|Starts) (?:at|on|off)\b/g) ?? []).length > 1) out.push(`${d.key} says its start twice`);
    const start = dialStart(s, d);
    const said = /\bStarts at (-?[\d,]*\.?\d+)/.exec(words)?.[1];
    // (A sheet's own number says its start on its page; one that starts from the quality says it as any other does.)
    if (d.kind === 'number' && typeof start === 'number' && (!d.hold || d.startFrom) && (said === undefined || Math.abs(Number(said.replace(/,/g, '')) - start) > 1e-6 * Math.max(1, Math.abs(start)))) out.push(`${d.key} says it starts at ${said}, and starts at ${start}`);
  }
  return out;
}
{
  const wrong = wrongWords(set);
  ok(wrong.length === 0, `every note three sentences at most, nothing in it but what one sees, and the start the reset has (${wrong.length}: ${wrong.slice(0, 12).join('; ')})`);
  ok(wrongWords(SHADOW_DIALS).length === 0, `the shadow maps' the same (${wrongWords(SHADOW_DIALS).slice(0, 6).join('; ')})`);
  const trace = rowText('trace', 'Trace size');
  const told = async (note: string) => wrongWords(await dialsWith(trace, `  trace: ['Trace size', '${note}', 'sharp'],`)).filter((w) => w.startsWith('tune.march.trace'));
  ok((await told('Lower is softer. It was 0.5 in wave 3 (3 December).')).length === 1, 'a note with its history in it is told');
  ok((await told('One. Two. Three. Four.')).join() === 'tune.march.trace: 4 sentences', 'and one of four sentences');
  ok((await told('Lower is softer. Starts at 0.25.')).some((w) => /says it starts at 0\.25/.test(w)), 'and one that gives a start the reset does not have');
  // Every name put right: the old one is nowhere.
  const labels = new Set(dials.map((d) => d.label.replace(/ \([^)]*\)$/, '')));
  const old = ['Thickness', 'Flat base', 'Dense from', 'Glow away from the sun', 'Glow toward the sun', 'Darker rain bellies', 'How far it reaches', 'Storm layer reach', 'Cell size', 'Rate that falls whole'].filter((l) => labels.has(l));
  ok(old.join() === '' || old.join() === 'Thickness', `the names that said the wrong thing are gone (${old.join(', ')})`);
  ok(at('tune.recipe.density').label === 'Solidity' && at('tune.recipe.flatBase').label.startsWith('Soft base') && at('tune.recipe.denseFrom').label.startsWith('Thin below'), 'and what they are called now');
}

// ---- 6. every start as it stood
/**
 * The commit the shelves were cut from. A number that starts from the quality is `qualityStarts.test.ts`' to hold, with the ones the owner
 * moved; every other of the clouds' stands where it stood there.
 */
const CUT_FROM = '4166634';
/** The big storm's numbers, and how often each world has one, were still being made there: they stand as they did once the weather brought the first. */
const BIG_FROM = '86138ed';
const BIG = ['cloudHero', 'cloudClimate'];
const BY_QUALITY = new Set([...CLOUD_TIER_KEYS.map((k) => `tune.march.${k}`), ...Object.keys(startRowsOf('give')).map((k) => `tune.give.${k}`)]);
/** Every number of `was` beside `now`'s, by key: the ones that differ. */
function offStart(head: string, was: Record<string, unknown>, now: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(was)) {
    const key = `${head}.${k}`;
    if (key in MERGED || GONE.includes(key) || BY_QUALITY.has(key)) continue;
    if (JSON.stringify(now[k]) !== JSON.stringify(v)) out.push(`${key}: ${JSON.stringify(now[k])}, not ${JSON.stringify(v)}`);
  }
  return out;
}
/** Every table a slider of the clouds' starts from: the word its sliders begin with, the file and the name it stands under, and today's. */
const TABLES: readonly (readonly [head: string, file: string, name: string, now: object])[] = [
  ['tune.march', 'cloudTune', 'CLOUD_TUNE', CLOUD_TUNE],
  ['tune.give', 'cloudDyn', 'DYN_TUNE', DYN_TUNE],
  ['tune.look', 'cloudShape', 'CLOUD_LOOK', CLOUD_LOOK],
  ['tune.profile', 'cloudProfile', 'PROFILE_LOOK', PROFILE_LOOK],
  ['tune.recipe', 'cloudRecipe', 'RECIPE_TUNE', RECIPE_TUNE],
  ['tune.map', 'cloudMap', 'CLOUD_MAP_TUNE', CLOUD_MAP_TUNE],
  ['tune.storms', 'cloudStorm', 'STORM_TUNE', STORM_TUNE],
  ['tune.hero', 'cloudHero', 'HERO_TUNE', HERO_TUNE],
  ['tune.situations', 'cloudSheets', 'SHEET_TUNE', SHEET_TUNE],
  ['tune.types', 'cloudLayers', 'CLOUD_TYPE_TUNE', CLOUD_TYPE_TUNE],
  ['tune.shadow', 'cloudSun', 'CLOUD_SHADOW_TUNE', CLOUD_SHADOW_TUNE],
  ['the high clouds', 'cirrusSheet', 'SHEET_LOOK', SHEET_LOOK],
];
/** The files of the clouds' that import each other: one of them as it stood brings the others as they stood. */
const TOGETHER = ['cloudRecipe', 'cloudSheets', 'cirrusSheet'];
{
  clearSheets();
  const file = (n: string) => `src/sky/clouds/${n}.ts`;
  const stood = (n: string): Promise<Any> => atBase<Any>(file(n), BIG.includes(n) ? BIG_FROM : CUT_FROM, TOGETHER.includes(n) ? TOGETHER.filter((x) => x !== n).map(file) : []);
  const olds = new Map<string, Any>();
  for (const [, f] of TABLES) olds.set(f, await stood(f));
  const C = await stood('cloudClimate') as { cloudStartFor: typeof cloudStartFor; climateWorlds(): string[] } | null;
  if (!C || [...olds.values()].some((m) => !m)) {
    console.log(`     (git cannot hand over ${CUT_FROM}: the starts are not compared)`);
  } else {
    const [T, L, P, S] = [olds.get('cloudTune').CLOUD_TUNE, olds.get('cloudShape').CLOUD_LOOK, olds.get('cloudProfile').PROFILE_LOOK, olds.get('cloudSheets')];
    const G = olds.get('cloudRecipe').RECIPE_TUNE as Record<string, number>;
    standAtQuality('high');
    const off = TABLES.flatMap(([head, f, name, now]) => offStart(head, olds.get(f)[name], now as Any));
    ok(off.length === 0, `every start of the clouds' ${TABLES.length} tables as it stood, but for the ones by quality (${off.slice(0, 5).join('; ')})`);
    // Every slider of the clouds' starts from one of them, or from a page, a layer or a world, which are held below.
    // (The storms' ceiling and the big storms' chance are each world's own, held with its layers; the ships' light and shade on the clouds and
    // the lightning stood in no table there: `cloudGlow.test.ts` and `cloudFlash.test.ts` hold their starts; nor did the far clouds' kept pictures, which start with every cloud
    // walked: `cloudKeptSets.test.ts`.)
    const heads = [...new Set(dials.flatMap((d) => {
      const m = /^(tune\.\w+)\.(\w+)/.exec(d.key);
      const table = m && TABLES.find(([x]) => x === m[1]);
      return !m ? [d.key.replace(/\..*/, '')] : !table ? [m[1]] : m[2] in table[3] ? [] : [`${m[1]}.${m[2]}`];
    }))].filter((h) => h !== 'layer');
    ok(heads.sort().join() === 'keep,reset,set,ship,tune,tune.flash,tune.glow,tune.hero.chance,tune.kept,tune.sheets,tune.storms.ceiling', `and no slider of theirs starts from a table that is not here (${heads.join(', ')})`);
    const pagesOff: string[] = [];
    let onPages = 0;
    for (const [t, type] of SHEET_TYPES.entries()) for (const [k, key] of (S.SHEET_KEYS as string[]).entries()) {
      if (!SHEET_PAGE_KEYS[type].includes(key as Any)) continue;
      onPages++;
      const [was, now] = [S.baseOf(t, k), baseOf(t, SK[key as keyof typeof SK])];
      if (!Object.is(was, now)) pagesOff.push(`${type} ${key}: ${now}, not ${was}`);
    }
    ok(pagesOff.length === 0 && S.SHEET_TYPES.join() === SHEET_TYPES.join(), `each type's page starts at the numbers it had (${onPages}; ${pagesOff.slice(0, 5).join('; ')})`);
    // What merged starts where the picture had it.
    ok(L.glow * P.todayGlow === CLOUD_LOOK.innerGlow, `the inner glow starts at the product of the two it was (${CLOUD_LOOK.innerGlow})`);
    const pages = Object.entries(MERGED).filter(([k]) => k.startsWith('tune.recipe.')).filter(([k, to]) => num(to).get() !== G[k.replace('tune.recipe.', '')]).map(([k, to]) => `${k} ${G[k.replace('tune.recipe.', '')]}, ${to} ${num(to).get()}`);
    ok(pages.length === 0 && Object.values(MERGED).every((to) => !dialMoved(set, at(to))), `each type's curve and the older anvil start on their own pages where they started for all (${pages.join('; ')})`);
    const worlds = [...climateWorlds(), 'nowhere'];
    // (But for what that build told its big storms by, which is no cloud.)
    const plain = (s: Any): string => JSON.stringify({ ...s, thunder: undefined, bigStorms: undefined });
    const other = worlds.filter((w) => plain(C.cloudStartFor(w, w)) !== plain(cloudStartFor(w, w)));
    ok(worlds.length === C.climateWorlds().length + 1 && other.length === 0, `every world's layers and scale as they stood (${worlds.length} worlds; ${other.join(', ')})`);
    // A start moved is caught, whichever table it stands in.
    const F = await withFault<{ CLOUD_LOOK: Record<string, number> }>(file('cloudShape'), '\n  albedo: 0.99,', '\n  albedo: 0.98,');
    ok(offStart('tune.look', L, F.CLOUD_LOOK).join().startsWith('tune.look.albedo: 0.98'), 'a start moved is caught');
    const F2 = await withFault<{ STORM_TUNE: Record<string, number> }>(file('cloudStorm'), '\n  life: 130,', '\n  life: 131,');
    ok(offStart('tune.storms', olds.get('cloudStorm').STORM_TUNE, F2.STORM_TUNE).join().startsWith('tune.storms.life: 131'), "and one of the storms'");
    const wasFade = CLOUD_TUNE.fade;
    CLOUD_TUNE.fade = wasFade + 0.01;
    ok(offStart('tune.march', T, CLOUD_TUNE).join().startsWith('tune.march.fade: '), "and one of the march's");
    CLOUD_TUNE.fade = wasFade;
  }
}

// ---- 7. the owner's pins and the old lines
{
  // Their eight pins, by the sliders their keys move; the pins' other keys (the stars' counts, the flare, the haze's volume and the light on
  // night weather) have no slider and are set by helpers of their own.
  const pins: [set: DialSet | null, key: string, value: number | string][] = [
    [starsDialsFor('stars'), 'tune.stars', 8],
    [starsDialsFor('stars'), 'tune.seeing', 3],
    [starsDialsFor('stars'), 'tune.milkyWay', 9.5],
    [landmarkDialsFor('landmarks'), 'on', 'on'],
    [horizonDialsFor('horizon'), 'tune.reach', 16000],
    [horizonDialsFor('horizon'), 'tune.fogCap', 'off'],
    [horizonDialsFor('horizon'), 'tune.lod0', 4000],
    [starsDialsFor('stars'), 'tune.glowHeightM', 2000],
    [starsDialsFor('stars'), 'tune.glowOverhead', 0.3],
  ];
  const wrong: string[] = [];
  for (const [s, k, v] of pins) {
    const d = s?.groups.flatMap((g) => g.dials).find((x) => x.key === k);
    if (!d) {
      wrong.push(`${k} is nowhere`);
      continue;
    }
    (d as Any).set(v);
    if (d.get() !== v) wrong.push(`${k} is ${d.get()}, not ${v}`);
  }
  ok(wrong.length === 0, `the owner's pins set what they set (${wrong.join('; ')})`);
}
/** An old line's one key: what it is written as, and the number it then stands at, by the slider that holds it now. */
const LINES: [line: Record<string, unknown>[], key: string, value: number][] = [
  [[{ tune: { look: { glow: 0.9 } } }], 'tune.look.innerGlow', 0.9 * 0.5],
  [[{ tune: { profile: { todayGlow: 0.8 } } }], 'tune.look.innerGlow', 0.4 * 0.8],
  [[{ tune: { look: { glow: 0.9 }, profile: { todayGlow: 0.8 } } }], 'tune.look.innerGlow', 0.9 * 0.8],
  [[{ tune: { profile: { todayGlow: 0.8 } } }, { tune: { look: { glow: 0.9 } } }], 'tune.look.innerGlow', 0.9 * 0.8],
  [[{ tune: { profile: { todayGlow: 0 } } }], 'tune.look.innerGlow', 0],
  [[{ tune: { look: { glow: 9 }, profile: { todayGlow: 9 } } }], 'tune.look.innerGlow', 8],
  ...['stratus', 'stratocumulus', 'cumulus', 'towering', 'cumulonimbus', 'nimbostratus'].flatMap((t): [Record<string, unknown>[], string, number][] => [
    [[{ tune: { recipe: { [`${t}From`]: 0.33 } } }], `tune.sheets.${t}.base.from`, 0.33],
    [[{ tune: { recipe: { [`${t}To`]: 0.77 } } }], `tune.sheets.${t}.base.to`, 0.77],
  ]),
  [[{ tune: { recipe: { anvil: 0.4 } } }], 'tune.sheets.cumulonimbus.base.anvil', 0.4],
  [[{ tune: { recipe: { anvilDepth: 2000 } } }], 'tune.sheets.cumulonimbus.base.anvilDepth', 2000],
  [[{ tune: { recipe: { anvilLean: 5000 } } }], 'tune.sheets.cumulonimbus.base.anvilLean', 5000],
];
{
  const clean = () => {
    said({ tune: { look: { glow: 0.4 }, profile: { todayGlow: 0.5 } } });
    clearSheets();
    resetDials(set);
  };
  const wrong: string[] = [];
  for (const [line, key, value] of LINES) {
    clean();
    const words = line.flatMap(said);
    const v = num(key).get();
    if (Math.abs(v - value) > 1e-9) wrong.push(`${JSON.stringify(line)}: ${key} is ${v}, not ${value}`);
    if (!words.some((w) => /is read into/.test(w))) wrong.push(`${JSON.stringify(line)} is not said`);
    const moved = findDials(set, shelvesOf(set), '', true).map((f) => f.dial.key);
    if (moved.join() !== (dialMoved(set, at(key)) ? key : '')) wrong.push(`${JSON.stringify(line)} moved ${moved.join(', ')}`);
  }
  clean();
  ok(wrong.length === 0, `a pasted line of every slider that merged moves the one it is now, and nothing else, and says so (${LINES.length} lines; ${wrong.slice(0, 4).join('; ')})`);
  // The two that are gone: a line that names one moves nothing, says so, and what stands beside it in the line is set.
  for (const k of ['bakeRealClock', 'bakeKeep']) {
    const words = said({ tune: { march: { [k]: 1, reach: 90 } } });
    ok(words.some((w) => w.startsWith(`${k} is gone, nothing moved`)) && !(k in CLOUD_TUNE) && CLOUD_TUNE.reach !== dialStart(set, at('tune.march.reach')), `${k} in a line is said to be gone, and the slider after it is set (${words.join('; ')})`);
    clean();
  }
  // Each reading taken out, its line moves nothing: told.
  const noShare = await withFault<{ tuneProfile(o: Record<string, unknown>): string[] }>('src/sky/clouds/cloudProfile.ts', "if (k === 'todayGlow') {", "if (k === 'none') {");
  noShare.tuneProfile({ todayGlow: 0.8 });
  ok(CLOUD_LOOK.innerGlow === 0.2, "with the glow's share no longer read, its line moves nothing");
  const noGlow = await withFault<{ CLOUD_LOOK: Record<string, number>; tuneLook(o: Record<string, unknown>): string[] }>('src/sky/clouds/cloudShape.ts', "if (k === 'glow') {", "if (k === 'none') {");
  noGlow.tuneLook({ glow: 0.9 });
  ok(noGlow.CLOUD_LOOK.innerGlow === 0.2, 'nor the glow');
  const noCurve = await withFault<{ tuneRecipe(o: Record<string, unknown>): string[] }>('src/sky/clouds/cloudRecipe.ts', 'const moved = oldRecipeInto(k, v);', 'const moved = null as string | null;');
  const refused = noCurve.tuneRecipe({ cumulusFrom: 0.33 });
  ok(!dialMoved(set, at('tune.sheets.cumulus.base.from')) && refused.some((w) => /is not one of the cut's dials/.test(w)), "nor a type's curve");
  const noWord = await withFault<{ tuneMarch(o: Record<string, unknown>): string[] }>('src/sky/clouds/cloudTune.ts', "  bakeKeep: 'the light bake starts again after a resize or a gap',\n", '');
  ok(!noWord.tuneMarch({ bakeKeep: 1 }).some((w) => /is gone, nothing moved/.test(w)), 'and one that is gone is no longer said to be');
}

console.log(`cloudShelves: ${checks} checks, ${dials.length} sliders`);
