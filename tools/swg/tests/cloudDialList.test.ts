// The lab and the ` menu's clouds (the lab-and-menu build of 3 December, `src/sky/clouds/cloudDials.ts`' `cloudDialGroups`,
// `cloudRun.ts`' `cloudDialSet`, `src/lab/cloudLab.ts`, `labMath.ts`, `src/sky/clouds/cloudKeep.ts`):
//   1. ONE list feeds both: the lab's tabs are the menu's groups in order (the same objects: groups, labels, notes, ranges, pages),
//      the menu's one more group Advanced at the end; a list made again is the set's dial for dial, so the two can never drift;
//   2. every label is plain words (no code name) and every note says what the dial does;
//   3. every key the game reads is reachable from a slider (the march, the look, the light by depth, his recipe, the situations,
//      the scale, the map's tune, the ships' ceiling, the type curves, every sheet's base and situation, every layer's own), and what
//      was taken out is what nothing reads (the profile's density and its type curves are out of every program);
//   4. the place list is the game's own: the map window's worlds and its sections of each world's named places, handed by the app
//      from the galaxy tab's own reader; Here is the default and the quiet stage is kept by name;
//   5. the kept sky: what it holds, its pin in the debug menu's own store (one at a time, the menu's other pins left), a reload
//      (the store written and read back, the pin run at start through the clouds' own console), and the menu's Reset all giving the
//      world's sky back;
//   6. cirrus's page: the drawn sheet's sliders, each undone and put back; and saves from before it held them, with sliders that are gone,
//      none, and a newer build's: no error, and no slider moved that he did not move.
//
// Run: node tools/swg/tests/cloudDialList.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLOUD_ADVANCED, cloudDialGroups } from '../../../src/sky/clouds/cloudDials.ts';
import { CLOUD_RUN, CLOUD_IN, cloudDialSet, cloudsDebug } from '../../../src/sky/clouds/cloudRun.ts';
import { CLOUD_TUNE } from '../../../src/sky/clouds/cloudTune.ts';
import { DYN_TUNE } from '../../../src/sky/clouds/cloudDyn.ts';
import { withFault } from './atBase.ts';
import { CLOUD_LOOK } from '../../../src/sky/clouds/cloudShape.ts';
import { PROFILE_LOOK } from '../../../src/sky/clouds/cloudProfile.ts';
import { RECIPE_START, RECIPE_TUNE } from '../../../src/sky/clouds/cloudRecipe.ts';
import { CLOUD_MAP_TUNE } from '../../../src/sky/clouds/cloudMap.ts';
import { CLOUD_TYPES, CLOUD_TYPE_TUNE, CLOUD_LAYER_MAX } from '../../../src/sky/clouds/cloudLayers.ts';
import { SHEET_KEYS, SHEET_PAGE_KEYS, SHEET_TUNE, SHEET_TYPES, SITUATIONS, changeOf, clearSheets, sheetsAtStart, sheetsMoved, situationTakes, type SheetType } from '../../../src/sky/clouds/cloudSheets.ts';
import { SHEET_LOOK, SHEET_LOOK_RANGE } from '../../../src/sky/clouds/cirrusSheet.ts';
import { KEPT_PIN_KEY, isKeptPin, keptPinOf, keptPinState, keptSkyArgs, pinKeptSky, putKeptPinState, unpinOnResetAll } from '../../../src/sky/clouds/cloudKeep.ts';
import { STORM_TUNE } from '../../../src/sky/clouds/cloudStorm.ts';
import { CLOUD_SCALE } from '../../../src/sky/clouds/cloudScale.ts';
import { HERO_SKIN, HERO_TUNE } from '../../../src/sky/clouds/cloudHero.ts';
import { CLOUD_CLIMATES, cloudStartFor } from '../../../src/sky/clouds/cloudClimate.ts';
import { dialMoved, dialState, dialText, movedArgs, putDialState, resetDials, snapDial, type ChoiceDial, type Dial, type NumberDial } from '../../../src/ui/dials.ts';
import { ARGS_MOST, evaluateArgs, readStore, startCalls, togglePin, writeStore, type CallRecord } from '../../../src/ui/debugModel.ts';
import { LAB_DEFAULTS, LAB_QUIET, labLayer, labPlacesOf, labStageWorld, labTypeOf, labWorlds, readLabState } from '../../../src/lab/labMath.ts';
import { CloudLab, LAB_DIAL_GROUPS, labGroupsOf } from '../../../src/lab/cloudLab.ts';
import { PLANETS } from '../../../src/data/planets.ts';
import { climateFor } from '../../../src/world/weatherSchedule.ts';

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

// The run on a world, as an arrival stands it (its start laid), before anything asks for the dials.
CLOUD_IN.tau = 1_796_000_000.5;
CLOUD_RUN.attach({ planetId: 'naboo', packId: 'naboo', weights: climateFor('naboo', 5), groundY: 12.5, renderer: null });
const startNames = CLOUD_RUN.layers.map((l) => l.name);
const set = cloudDialSet();
const plain = (d: Dial) => ({ key: d.key, kind: d.kind, label: d.label, note: d.note, page: d.page ?? null, ...(d.kind === 'number' ? { min: d.min, max: d.max, step: d.step, unit: d.unit } : { choices: [...d.choices] }) });

// ---- 1. one list feeds both
{
  const titles = set.groups.map((g) => g.title);
  ok(titles[titles.length - 1] === CLOUD_ADVANCED, `the menu's last group is ${CLOUD_ADVANCED}`);
  const lab = labGroupsOf(set);
  ok(lab.length === set.groups.length - 1 && lab.every((g, i) => g === set.groups[i]), "the lab's tabs are the menu's groups, the very objects, in its order, all but Advanced");
  ok(JSON.stringify(lab.map((g) => g.title)) === JSON.stringify(LAB_DIAL_GROUPS), `the lab's tab names: ${lab.map((g) => g.title).join(', ')}`);
  // A list made again (what the lab and the menu would each make) is the set's, dial for dial: keys, labels, notes, ranges, pages, order.
  const again = cloudDialGroups();
  ok(again.length === lab.length && again.every((g, i) => g.title === lab[i].title && g.note === lab[i].note && JSON.stringify(g.dials.map(plain)) === JSON.stringify(lab[i].dials.map(plain)) && JSON.stringify(g.facets ?? null) === JSON.stringify(lab[i].facets ?? null)), 'the one list made again is the set dial for dial (key, label, note, range, step, unit, page, order)');
  const keys = set.groups.flatMap((g) => g.dials.map((d) => d.key));
  ok(new Set(keys).size === keys.length, `every key once across the menu's clouds (${keys.length} sliders)`);
  // The lab draws what the list holds: each tab's dials (the type curves' tab the pages of the types laid; a sheet's page its group's).
  const L = new CloudLab({ camera: () => ({}) as Any, playerAt: () => [0, 0, 0], cloudDials: () => set, heightAt: () => 0, swgToWorld: (x, z) => [x, z], planetId: () => 'naboo', inWorld: () => false }) as unknown as Record<string, Any>;
  const tabs = L.dialGroups() as { id: string; title: string; group: { dials: Dial[] } }[];
  ok(tabs.map((t) => t.id).join('|') === LAB_DIAL_GROUPS.join('|'), "the lab's tabs, in the list's order");
  ok(tabs.slice(1).every((t, i) => t.group === lab[i + 1]), 'every tab but the curves the group itself');
  for (const type of CLOUD_TYPES) {
    L.state.type = type;
    L.state.mix = '';
    const shown = (L.dialGroups()[0].group.dials as Dial[]).map((d) => d.key);
    const page = lab[0].dials.filter((d) => d.page?.[0] === type).map((d) => d.key);
    ok(JSON.stringify(shown) === JSON.stringify(page), `the curves' tab with ${type} laid shows its page of the list (${shown.length})`);
  }
  L.state.type = 'cumulus';
}

// ---- 2. plain labels and notes
{
  const code = /^(?:[a-z]+[A-Z]\w*|[a-z]+)$/;
  const bad: string[] = [];
  for (const g of set.groups) {
    for (const d of g.dials) {
      const last = d.key.split('.').pop() ?? '';
      if (d.label === last || code.test(d.label) || /[a-z][A-Z]/.test(d.label.replace(/\(.*?\)/g, ''))) bad.push(`${d.key}: label "${d.label}"`);
      if (/\b(?:CLOUD_TUNE|CLOUD_LOOK|PROFILE_LOOK|PROFILE_TYPE_TUNE|RECIPE_TUNE|SHEET_TUNE|CLOUD_MAP_TUNE)\./.test(d.note)) bad.push(`${d.key}: its note names the code record`);
      if (d.note.trim().length < 8) bad.push(`${d.key}: no note`);
    }
    if (!g.note || g.note.length < 40) bad.push(`${g.title}: no group note`);
  }
  ok(bad.length === 0, `every label plain words and every dial a note (${bad.slice(0, 6).join('; ')})`);
  // The tabs the brief names: the Situations, the March and the Look by their plain words.
  const label = (k: string) => set.groups.flatMap((g) => g.dials).find((d) => d.key === k)?.label;
  ok(label('tune.situations.morningAt') === 'Morning: whole at' && label('tune.situations.sizeEase') === 'Sizes follow the weather over' && label('tune.march.raisedSteps') === 'Most steps looking up' && label('tune.look.powder') === 'Dark thin edges (powder)' && label('tune.give.traceLeast') === 'Smallest cloud picture', "morningAt, sizeEase, raisedSteps, powder and the give-way's end read as words");
  // The give-way's ladder in one tab, the stuck frame's guard (its three dials' keys the console's still) in a tab of its own after it.
  const tab = (title: string) => (set.groups.find((g) => g.title === title)?.dials ?? []).map((d) => d.key.replace('tune.give.', ''));
  ok(tab('The clouds give way').join() === 'on,fps,traceLeast,over,mainShare,cardShare,calm,calmMost,panic,cardEvery' && tab('A stuck frame').join() === 'bandFrom,bandSafe,bandRetry', `the give-way's tab holds the ladder's dials (${tab('The clouds give way').length}), the stuck frame's guard its own three`);
}

// ---- 3. every key the game reads reachable; what was taken out is read by nothing
{
  const keys = new Set(set.groups.flatMap((g) => g.dials.map((d) => d.key)));
  const want: string[] = [
    ...Object.keys(CLOUD_TUNE).map((k) => `tune.march.${k}`),
    ...Object.keys(DYN_TUNE).map((k) => `tune.give.${k}`),
    ...Object.keys(CLOUD_LOOK).map((k) => `tune.look.${k}`),
    ...Object.keys(PROFILE_LOOK).map((k) => `tune.profile.${k}`),
    ...Object.keys(RECIPE_TUNE).map((k) => `tune.recipe.${k}`),
    ...Object.keys(SHEET_TUNE).map((k) => `tune.situations.${k}`),
    ...Object.keys(CLOUD_MAP_TUNE).map((k) => `tune.map.${k}`),
    'tune.scale',
    // Step 3 (storms): the Storms tab, the switch and this world's ceiling among it.
    ...Object.keys(STORM_TUNE).map((k) => `tune.storms.${k}`),
    'tune.storms.ceiling',
    // The hero storm's, and this world's "Big storm chance" among them.
    ...Object.keys(HERO_TUNE).map((k) => `tune.hero.${k}`),
    'tune.hero.chance',
    // The fixer's of 3 December: each type's own row and the mix's soft borders, which the game reads (packed for the card, read by the
    // map, the mixes and a new layer) and no slider reached.
    ...CLOUD_TYPES.flatMap((t) => Object.keys(CLOUD_TYPE_TUNE[t]).map((k) => `tune.types.${t}.${k}`)),
    'tune.mixSoft',
    'ship.above',
    'ship.least',
    'layer.add',
    'reset',
    'keep',
  ];
  for (const type of SHEET_TYPES) {
    for (let s = -1; s < SITUATIONS.length; s++) {
      for (const k of SHEET_PAGE_KEYS[type]) {
        if (s >= 0 && situationTakes(s, k)) continue;
        want.push(`tune.sheets.${type}.${s < 0 ? 'base' : SITUATIONS[s]}.${k}`);
      }
    }
  }
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) for (const k of ['on', 'type0', 'type1', 'type2', 'base', 'thickness', 'cover0', 'cover4', 'share0', 'mixScale', 'density', 'cellSize', 'drift', 'turn', 'diurnal', 'edge']) want.push(`set.${i}.${k}`);
  const missing = want.filter((k) => !keys.has(k));
  ok(missing.length === 0, `every key the game reads has its slider (${want.length}; missing: ${missing.slice(0, 8).join(', ')})`);
  // Each type's row and the mix's borders: every start inside its slider's range and on its step (no start moved by being shown), and a
  // slider reaching the row through the console's own setter.
  const rowDials = set.groups.flatMap((g) => g.dials).filter((x): x is NumberDial => x.kind === 'number' && (x.key.startsWith('tune.types.') || x.key === 'tune.mixSoft'));
  const off = rowDials.filter((x) => snapDial(x.get(), x.min, x.max, x.step) !== x.get()).map((x) => `${x.key} ${x.get()}`);
  ok(rowDials.length === CLOUD_TYPES.length * Object.keys(CLOUD_TYPE_TUNE.cumulus).length + 1 && off.length === 0 && rowDials.every((x) => !dialMoved(set, x)), `each type's row and the soft borders: ${rowDials.length} sliders, every start in range on its step (${off.slice(0, 4).join(', ')})`);
  const stretch = rowDials.find((x) => x.key === 'tune.types.cirrus.stretch')!;
  const stretchWas = stretch.get();
  stretch.set(3.5);
  ok(CLOUD_TYPE_TUNE.cirrus.stretch === 3.5 && dialMoved(set, stretch) && movedArgs(set).includes('types: { cirrus: { stretch: 3.5 } }'), `a type's slider sets its row and copies out as the console's line (${movedArgs(set)})`);
  stretch.set(stretchWas);
  ok(CLOUD_TYPE_TUNE.cirrus.stretch === stretchWas && !dialMoved(set, stretch), 'and back');
  // No slider or key of the profile's type curves, `tune.profileTypes`, is left, and each type's row holds only what the game reads:
  // the slots the older density models alone read (anvil spread, billows, erosion) are out of the row and refused in words.
  const goneRow = CLOUD_TYPES.flatMap((t) => ['anvil', 'billow', 'erosion'].map((k) => `tune.types.${t}.${k}`));
  ok(![...keys].some((k) => k.startsWith('tune.profileTypes.')) && goneRow.every((k) => !keys.has(k)) && CLOUD_TYPES.every((t) => !('anvil' in CLOUD_TYPE_TUNE[t]) && !('billow' in CLOUD_TYPE_TUNE[t]) && !('erosion' in CLOUD_TYPE_TUNE[t])), "the profile's type curves are out, and no type's row holds an anvil spread, billows or erosion");
  const saidRow = cloudsDebug({ tune: { types: { cumulus: { billow: 0.5 } } } }) as Any;
  ok(!('billow' in CLOUD_TYPE_TUNE.cumulus) && (saidRow.said ?? []).some((w: string) => /"billow" is not a slot/.test(w)), `a gone slot of a type's row set from the console is refused in words (${(saidRow.said ?? []).join('; ')})`);
  const layers = read('src/sky/clouds/cloudLayers.ts');
  ok(!/cloudLayerHigh|CLOUD_HIGH_TYPES/.test(layers.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')) && /out\[o \+ STACK_MARK\] = i === sheet \? SHEET_MARK : 0;/.test(layers), "no layer is high in the cut: the flag's function and set are out, and s6.w is packed nought but for the one layer the ice sheet draws");
  // A line that sets them is told so, in words (a bench or a kept line that sets one keeps running).
  const said = cloudsDebug({ tune: { profileTypes: { cumulus: { topFrom: 0.41 } } } }) as Any;
  ok((said.said ?? []).some((w: string) => /profileTypes/.test(w) && /\bout\b/.test(w)), 'a curve of the profile set from the console is refused in words');
  // A slider reaches its record through the console's own setter.
  const d = set.groups.flatMap((g) => g.dials).find((x) => x.key === 'tune.recipe.cumulusFrom') as NumberDial;
  d.set(0.33);
  ok(RECIPE_TUNE.cumulusFrom === 0.33, "a type curve's slider sets his recipe's own number");
  d.set(RECIPE_START.cumulusFrom);
}

// ---- 3b. the hero storm's tab
{
  const HERO = HERO_TUNE as unknown as Record<string, number>;
  const tab = set.groups.find((g) => g.title === 'The hero storm')!;
  const was = { ...HERO_TUNE };
  const at = (k: string) => tab.dials.find((d) => d.key === `tune.hero.${k}`)!;
  ok(set.groups[set.groups.indexOf(tab) - 1].title === 'Storms' && tab.dials.length === Object.keys(HERO_TUNE).length + 1 && tab.dials[0].label === 'Big storms' && tab.dials[1].label === 'Big storm chance' && ['Big storm life (min)', 'Stays grown', 'Rain falls downwind (km)', 'Turns an hour', 'Hero bands (degrees)'].every((w) => tab.dials.some((d) => d.label === w)), `the hero storm's tab stands after the Storms', a dial for each of its ${tab.dials.length} numbers: whether the weather brings one and how often first, its life, its rain and its turning among them`);
  const bad: string[] = [];
  const chance = at('chance') as NumberDial;
  for (const d of tab.dials) {
    if (d === chance) continue;
    if (dialMoved(set, d)) bad.push(`${d.key} moved before anything did`);
    if (!/[Ss]tarts? (?:on|at)/.test(d.note)) bad.push(`${d.key} does not say its start`);
    // The number its words give is the number it starts at (a start moved without its words would have him read the old one).
    const told = d.kind === 'number' ? Number((/Starts at ([\d.,]*\d)/.exec(d.note)?.[1] ?? 'none').replace(/,/g, '')) : NaN;
    if (d.kind === 'number' && told !== d.get()) bad.push(`${d.key} says it starts at ${told} and starts at ${d.get()}`);
    if (d.kind === 'number' && (!/More, /.test(d.note) || snapDial(d.get(), d.min, d.max, d.step) !== d.get())) bad.push(`${d.key} does not say what more does, or starts off its step`);
  }
  ok(bad.length === 0, `each says its start, and each number what more of it does, standing on its slider's step (${bad.join('; ')})`);
  // This world's chance: the worlds' own are the words' numbers; moved, it says the hours it makes and stands apart from the world's own, and goes back to it; between
  // worlds it says there is none to set.
  {
    const told = new Map<string, number>();
    for (const m of chance.note.slice(chance.note.indexOf('Starts by world:')).matchAll(/([A-Z][A-Za-z4, ]*?(?: and [A-Z][a-z]+)?) (0\.\d+)/g)) for (const w of m[1].split(/, | and /)) told.set(w.toLowerCase().replace('yavin 4', 'yavin4').trim(), Number(m[2]));
    const own = new Map(Object.keys(CLOUD_CLIMATES).map((id) => [id, cloudStartFor(id, id).bigStorms] as const).filter(([, c]) => c > 0));
    ok(told.size === own.size && [...own].every(([id, c]) => told.get(id) === c), `"Big storm chance" says every world's own (${[...own].map(([id, c]) => `${id} ${c}`).join(', ')})`);
    const text = dialText(chance);
    const own0 = chance.get();
    chance.set(0.5);
    const more = dialText(chance);
    const copied = movedArgs(set);
    chance.hold!.clear();
    ok(own0 === CLOUD_CLIMATES.naboo.bigStorms && /^0\.12 one in about \d+ hours here$/.test(text) && /^0\.50? one in about \d+ hours here$/.test(more) && copied.includes('hero: { chance: 0.5 }') && chance.get() === own0 && !dialMoved(set, chance) && /More, /.test(chance.note), `it says the hours it makes on this world (${text}; ${more}), copies out as the console's line, and goes back to the world's own`);
    CLOUD_RUN.detach();
    const none = chance.set(0.5);
    ok(chance.get() === 0 && !dialMoved(set, chance) && /^0(?:\.00)?$/.test(dialText(chance).trim()) && /no world stands/.test(none.join()), `and with no world there is none to set (${none.join()})`);
    CLOUD_RUN.attach({ planetId: 'naboo', packId: 'naboo', weights: climateFor('naboo', 5), groundY: 12.5, renderer: null });
  }
  // Moved by its own slider or button, it copies out as one console line, and that line puts the same numbers back.
  (at('carving') as NumberDial).set(0.3);
  (at('base') as ChoiceDial).set('our own');
  (at('anvil') as ChoiceDial).set('none');
  (at('leanDownwind') as ChoiceDial).set('off');
  const line = movedArgs(set);
  ok(HERO.carving === 0.3 && HERO.base === 0 && HERO.anvil === 2 && HERO.leanDownwind === 0 && line.includes("hero: { anvil: 'none', base: 'our own', carving: 0.3, leanDownwind: 'off' }"), `moved, they copy out as the console's line (${line})`);
  Object.assign(HERO_TUNE, was);
  const said = (cloudsDebug((evaluateArgs(line) as { args: unknown[] }).args[0]) as Any).said ?? [];
  ok(HERO.carving === 0.3 && HERO.base === 0 && HERO.anvil === 2 && HERO.leanDownwind === 0 && !said.some((w: string) => /hero/.test(w)), 'and the line pasted back sets the same');
  const refused = ((cloudsDebug({ tune: { hero: { carving: 7, tower: 'mine', wispy: 'much', height: 2, base: 1.5 } } }) as Any).said ?? []) as string[];
  ok(HERO.carving === 1 && HERO.tower === 1 && HERO.wispy === was.wispy && HERO.base === 0 && ['hero.carving held to 1', `hero.tower: "mine" is not 'our own', 'made shape', 'none'`, 'hero.wispy: "much" is not a number', 'hero: "height" is not one of', 'hero.base: 1.5 is not'].every((w) => refused.some((s) => s.includes(w))), `past its range a number is held, and what it does not know is refused in words (${refused.join('; ').slice(0, 200)})`);
  resetDials(set);
  ok(Object.entries(was).every(([k, v]) => HERO[k] === v), "Reset all puts every one back");
  // The two skins say so where the slider asks for more than the shape holds; before any shape is loaded they say nothing.
  const skin = at('skinIn') as NumberDial;
  HERO_SKIN.fill(0);
  const quiet = dialText(skin);
  HERO_SKIN.set([400, 700, 500, 900.4].map((v) => v * CLOUD_SCALE[0]));
  const held = [dialText(skin), dialText(at('skinOut'))];
  HERO_SKIN.set([800, 1100, 1000, 1200]);
  ok(quiet === '1100 m' && held[0] === '1100 m · held to 900, the most the shape holds here' && held[1] === '800 m · held to 500, the most the shape holds here' && dialText(skin) === '1100 m', `the skins say when the shape holds less than they ask for (${held.join(' | ')})`);
  HERO_SKIN.fill(0);
}

// ---- 4. the place list: the game's own
{
  const worlds = labWorlds(PLANETS);
  ok(worlds.length > 10 && worlds.every((w) => !PLANETS.find((p) => p.id === w.id)?.instances && !PLANETS.find((p) => p.id === w.id)?.space), `every world of the game's own list but the instances zone and space (${worlds.length})`);
  ok(JSON.stringify(worlds.map((w) => w.id)) === JSON.stringify(PLANETS.filter((p) => !p.instances && !p.space).map((p) => p.id)), "in the list's own order, names as the list has them");
  const map = read('src/ui/galaxyMap.ts');
  ok(/for \(const p of PLANETS\) \{\n\s*\/\/ The instances zone is reached only through a dungeon's own way in, never travelled to\.\n\s*if \(p\.instances\) continue;/.test(map), "the map window's cards skip the instances zone, as the lab's worlds do");
  for (const s of ["section('Cities', cities", "section('Travel', travel", "section('Places', places", "section('Landmarks', landmarks", "section('Regions', areas", "pois.filter((x) => x.kind === 'starport' || x.kind === 'shuttleport')", "pois.filter((x) => x.kind === 'landmark' || x.kind === 'region')", "pois.filter((x) => x.kind === 'area')"]) ok(map.includes(s), `the map window's places list: ${s}`);
  const pois = [
    { name: 'A port', x: 1, z: 2, kind: 'starport' },
    { name: 'A city', x: 3, z: 4, kind: 'city' },
    { name: 'A ruin', x: 5, z: 6, kind: 'landmark' },
    { name: 'A spot', x: 7, z: 8, kind: 'place' },
    { name: 'A shuttle', x: 9, z: 10, kind: 'shuttleport' },
    { name: 'An area', x: 11, z: 12, kind: 'area' },
    { name: 'A region', x: 13, z: 14, kind: 'region' },
  ];
  const sec = labPlacesOf(pois);
  ok(JSON.stringify(sec.map((s) => `${s.section}:${s.places.map((p) => p.name).join('+')}`)) === JSON.stringify(['Cities:A city', 'Travel:A port+A shuttle', 'Places:A spot', 'Landmarks:A ruin+A region', 'Regions:An area']), `the map's sections in its order: ${sec.map((s) => s.section).join(', ')}`);
  ok(sec.flatMap((s) => s.places).every((p) => pois.includes(p)), 'each place as the map has it (nothing added or renamed)');
  const main = read('src/main.ts');
  ok(/placesOf: async \(world\) => \{\n\s*const p = PLANETS\.find\(\(x\) => x\.id === world\);\n\s*if \(!p \|\| p\.space \|\| p\.instances\) return \[\];\n\s*return \(await this\.poisFileOf\(packIdOf\(p\)\)\)\.pois;/.test(main) && main.includes('this.poisFileOf = (id) => galaxy.loadPoisFile(id);'), "the app hands the lab the galaxy tab's own reader of a world's places");
  // The stage: Here by default (opening moves him nowhere), the quiet stage by name, a chosen place kept.
  ok(LAB_DEFAULTS.place === 'here' && readLabState(null).place === 'here' && readLabState({ place: 'nowhere' }).place === 'here', 'Here is the default, and anything else unread is Here');
  ok(labStageWorld(readLabState({ place: 'here', world: 'tatooine' }), 'naboo') === 'naboo' && labStageWorld(readLabState({ place: 'quiet' }), 'naboo') === LAB_QUIET.world && labStageWorld(readLabState({ place: 'place', world: 'corellia' }), 'naboo') === 'corellia', "the stage's world: where he stood, the quiet stage's, the chosen place's");
  const kept = readLabState({ place: 'place', world: 'corellia', stageX: -12000, stageZ: 3200.5, placeName: 'Coronet' });
  ok(kept.place === 'place' && kept.world === 'corellia' && kept.stageX === -12000 && kept.stageZ === 3200.5 && kept.placeName === 'Coronet', 'a chosen place kept as the lab keeps its other state');
  ok(LAB_QUIET.world === 'tatooine' && LAB_QUIET.stageX === 7000 && LAB_QUIET.stageZ === -1000, "the quiet stage is today's Tatooine east");
  const lab = read('src/lab/cloudLab.ts');
  ok(lab.includes("const want = new URLSearchParams(location.search).get('stage');") && lab.includes("if (want === 'quiet' || want === 'here')"), 'the address names the quiet stage (?lab=clouds&stage=quiet), as the console does');
}

// ---- 5. the kept sky: what it holds, its pin, a reload, Reset all
{
  clearSheets();
  // A sky as the lab would keep it: Single clouds' layer, a dial of his recipe and the scale moved, a type's sheet moved.
  const all = set.groups.flatMap((g) => g.dials);
  const dial = (k: string) => all.find((d) => d.key === k) as NumberDial;
  const single = labLayer(labTypeOf('cumulus'), { cover: 0.15, base: 1000, thickness: 1500 });
  const tune = { recipe: { erodeLow: 0.42 }, scale: 0.8, sheets: { cumulus: { evening: { erodeHigh: 0.2 } } } };
  const args = keptSkyArgs({ layers: [single as unknown as Record<string, unknown>], tune });
  const parsed = evaluateArgs(args);
  ok(parsed.ok && (parsed.args[0] as Any).keep.layers[0].cover[0] === 0.15 && (parsed.args[0] as Any).keep.tune.replaceSheets === true, `the kept sky is the clouds helper's own call, read back by the menu's box: ${args.slice(0, 90)}…`);
  // Its pin: one kept sky at a time, ticked to run at start, the menu's other pins left as they were.
  const other: CallRecord = { helper: 'clouds', on: 'debug', args: '{ tune: { march: { steps: 90 } } }', atStart: true };
  const god: CallRecord = { helper: 'god', on: 'debug', args: 'true' };
  let pins = togglePin([other, god], { helper: 'clouds', on: 'debug', args: '{ keep: { layers: [], tune: {} } }' }).list;
  const p1 = pinKeptSky(pins, args);
  ok(p1.list.length === 3 && keptPinOf(p1.list)?.args === args && keptPinOf(p1.list)?.atStart === true && p1.list.includes(other) && p1.list.includes(god), `pinned and ticked in place of the kept sky before it, the other pins left (${p1.words})`);
  ok(p1.list.filter(isKeptPin).length === 1, 'one kept sky pinned at a time');
  pins = p1.list;
  ok(pinKeptSky(pins, null).list.length === 2 && keptPinOf(pinKeptSky(pins, null).list) === null, 'Unpin takes the kept sky off, nothing else');
  const long = pinKeptSky(pins, `{ keep: ${'x'.repeat(ARGS_MOST)} }`);
  ok(long.list === pins || JSON.stringify(long.list) === JSON.stringify(pins), 'a kept sky longer than a pin keeps is refused, in words');
  ok(/not pinned/.test(long.words), long.words);
  // His answer of 3 December ("yes, Reset all should unpin it too"): the clouds' Reset all takes the pin off in the same history step.
  ok(keptPinState(pins).on && keptPinState(pins).v === args && !keptPinState([other, god]).on, 'the pin as the history keeps it: its arguments while pinned, nothing when not');
  const ra = unpinOnResetAll(pins, 'clouds');
  ok(keptPinOf(ra.list) === null && ra.list.length === pins.length - 1 && ra.list.includes(other) && ra.list.includes(god), "the clouds' Reset all takes the kept sky's pin off, and no other pin");
  ok(ra.change?.key === KEPT_PIN_KEY && ra.change.from.on && ra.change.from.v === args && !ra.change.to.on, 'and answers its step for the history');
  const raOther = unpinOnResetAll(pins, 'race');
  ok(raOther.change === null && keptPinOf(raOther.list)?.args === args, "another helper's Reset all leaves it pinned");
  ok(unpinOnResetAll(ra.list, 'clouds').change === null, 'with none pinned there is no step for it');
  const undone = putKeptPinState(ra.list, ra.change!.from);
  ok(keptPinOf(undone.list)?.args === args && keptPinOf(undone.list)?.atStart === true, `Ctrl+Z pins it again, ticked to run at start (${undone.words})`);
  ok(keptPinOf(putKeptPinState(undone.list, ra.change!.to).list) === null, 'and Ctrl+Y takes it off again');
  // A reload: the store written and read back, the kept sky ticked among the calls run at start.
  const back = readStore(writeStore({ history: [], pinned: pins, last: null }));
  const atStart = startCalls(back.pinned);
  ok(atStart.some((r) => r.args === args && isKeptPin(r)) && atStart.includes(atStart.find((r) => r.args === other.args)!), 'read back after a reload, the kept sky is a call run at start');
  // The pin run at start, through the clouds' own console (as the menu runs it): the lab's layer laid as the world's, the dials and sheets set.
  const run = evaluateArgs(keptPinOf(back.pinned)!.args);
  const said = cloudsDebug((run as { args: unknown[] }).args[0]) as Any;
  ok(CLOUD_RUN.kept && CLOUD_RUN.layers.length === 1 && CLOUD_RUN.layers[0].name === 'lab' && CLOUD_RUN.layers[0].cover[2] === 0.15 && /kept from the cloud lab/.test(String(said.sky)), `the kept sky laid in play: its layer the stack, the report says so (${said.sky})`);
  ok(RECIPE_TUNE.erodeLow === 0.42 && Math.abs(changeOf(SHEET_TYPES.indexOf('cumulus'), SITUATIONS.indexOf('evening'), SHEET_KEYS.indexOf('erodeHigh')) - 0.2) < 1e-12 && (said.scale?.now ?? 0) === 0.8, 'its dials, its scale and its sheet set as kept');
  ok(said.level?.from?.includes?.('schedule') ?? true, 'its level follows the weather');
  // The ` menu's clouds show it as moved dials.
  const moved = all.filter((d) => dialMoved(set, d)).map((d) => d.key);
  ok(['keep', 'tune.recipe.erodeLow', 'tune.scale', 'tune.sheets.cumulus.evening.erodeHigh'].every((k) => moved.includes(k)), `the menu shows it as moved dials: ${moved.slice(0, 8).join(', ')}`);
  ok(!/keep:/.test(movedArgs(set)) && movedArgs(set).includes('erodeHigh: 0.2'), "the sky's mark is never written into the menu's line, its sheet is");
  // Reset all in the menu: the world's sky back.
  resetDials(set);
  ok(!CLOUD_RUN.kept && JSON.stringify(CLOUD_RUN.layers.map((l) => l.name)) === JSON.stringify(startNames), `Reset all gives the world's own layers back (${CLOUD_RUN.layers.map((l) => l.name).join(', ')})`);
  ok(RECIPE_TUNE.erodeLow === RECIPE_START.erodeLow && sheetsAtStart() && all.filter((d) => dialMoved(set, d)).length === 0 && movedArgs(set) === '', 'and every dial and sheet at its start: nothing moved');
  ok(dial('tune.scale').get() === 1, 'the scale at its start');
  // `keep: null` from the console is the world's sky too.
  cloudsDebug({ keep: { layers: [single], tune: {} } });
  ok(CLOUD_RUN.kept, 'kept again');
  cloudsDebug({ keep: null });
  ok(!CLOUD_RUN.kept && JSON.stringify(CLOUD_RUN.layers.map((l) => l.name)) === JSON.stringify(startNames), 'keep: null gives the world its own layers');
  // A kept sky from before the droplets' light (15 December), naming the two lobes' three gone dials, as a pin made then holds them:
  // it still loads, laid as kept, each gone key ignored with a word and nothing of the look moved.
  const lookBefore = JSON.stringify(CLOUD_LOOK);
  const oldKept = cloudsDebug({ keep: { layers: [single], tune: { look: { forward: 0.72, back: -0.3, forwardShare: 0.55 } } } }) as Any;
  const goneWords = ((oldKept?.said ?? []) as string[]).filter((w) => / is gone with the two lobes/.test(w));
  ok(CLOUD_RUN.kept && goneWords.length === 3 && ['forward', 'back', 'forwardShare'].every((k) => goneWords.some((w) => w.startsWith(`${k} is gone`))) && JSON.stringify(CLOUD_LOOK) === lookBefore, `a kept sky naming the two lobes' gone dials still loads, each ignored with a word (${goneWords.length}: ${goneWords[0] ?? 'none'})`);
  cloudsDebug({ keep: null });
  // His pins naming the give-way's gone keys (the ones of the steps it once gave way to, and the far steps' `farLeast`): each pin is run at
  // start as the menu runs it (the store read back, `startCalls`, the box's own reader, the clouds' console), the gone keys passed over with
  // a word and every other key of the same pin set, before and after them; nor do they stop the pin after them, or a kept sky that holds them.
  {
    const march = { ...CLOUD_TUNE };
    const give = { ...DYN_TUNE };
    const olds: CallRecord[] = [
      { helper: 'clouds', on: 'debug', args: '{ tune: { march: { reach: 45000, steps: 96, stepsHorizon: 192, lightExtra: 1 }, give: { fps: 50, floor: 0.5, cardLeast: 0.3, down: 0.5, up: 0.25, farLeast: 48, calm: 6 } } }', atStart: true },
      { helper: 'clouds', on: 'debug', args: '{ tune: { march: { trace: 0.8 } } }', atStart: true },
    ];
    /** The pins run as a start runs them: each call's words, none of them let past a throw. */
    const start = (pinned: CallRecord[]): { runs: CallRecord[]; words: string[] } => {
      const runs = startCalls(readStore(writeStore({ history: [], pinned, last: null })).pinned);
      const words = runs.flatMap((r) => {
        const a = evaluateArgs(r.args);
        return a.ok ? ((cloudsDebug(a.args[0] as Any) as Any)?.said ?? []) as string[] : [`not read: ${r.args}`];
      });
      return { runs, words };
    };
    // A pin of the far steps' dial alone: it is run, throws nothing, sets no dial of the march's or the give-way's, and prints nothing.
    const printed: string[] = [];
    const say = { log: console.log, info: console.info, warn: console.warn, error: console.error };
    for (const k of Object.keys(say) as (keyof typeof say)[]) console[k] = (...a: unknown[]) => void printed.push(a.join(' '));
    let alone: ReturnType<typeof start>;
    try {
      alone = start([{ helper: 'clouds', on: 'debug', args: '{ tune: { give: { farLeast: 48 } } }', atStart: true }]);
    } finally {
      Object.assign(console, say);
    }
    ok(alone.runs.length === 1 && alone.words.join() === 'give way: no dial farLeast' && printed.length === 0 && JSON.stringify(CLOUD_TUNE) === JSON.stringify(march) && JSON.stringify(DYN_TUNE) === JSON.stringify(give) && !('farLeast' in DYN_TUNE), `a pin of the far steps' gone dial alone runs at start and does nothing: no throw, no dial moved or made, nothing printed (${printed.length}), its answer only that there is no such dial`);
    const { runs, words } = start(olds);
    const gone = ['steps', 'stepsHorizon', 'floor', 'cardLeast', 'down', 'up', 'farLeast'];
    const told = gone.filter((k) => words.some((w) => w.startsWith(`${k} is not a march dial`) || w === `give way: no dial ${k}`));
    ok(runs.length === 2 && told.length === gone.length && CLOUD_TUNE.reach === 45000 && CLOUD_TUNE.lightExtra === 1 && CLOUD_TUNE.trace === 0.8 && DYN_TUNE.fps === 50 && DYN_TUNE.calm === 6 && gone.every((k) => !(k in CLOUD_TUNE) && !(k in DYN_TUNE)), `a pin naming the give-way's gone keys (${gone.join(', ')}) still runs at start, each passed over with a word, its other keys set, and the pin after it runs`);
    Object.assign(CLOUD_TUNE, march);
    Object.assign(DYN_TUNE, give);
    cloudsDebug({ keep: { layers: [single], tune: { march: { steps: 96, reach: 45000 }, give: { floor: 0.5, farLeast: 48, fps: 50 } } } });
    ok(CLOUD_RUN.kept && CLOUD_TUNE.reach === 45000 && DYN_TUNE.fps === 50, 'and a kept sky naming them is laid whole, its other dials set');
    cloudsDebug({ keep: null });
    Object.assign(CLOUD_TUNE, march);
    Object.assign(DYN_TUNE, give);
    // The planted fault: setters that stop at the first key they do not know lose the keys after it, and the check above fails.
    const FT = await withFault<typeof import('../../../src/sky/clouds/cloudTune.ts')>('src/sky/clouds/cloudTune.ts', ` is not a march dial (\${Object.keys(CLOUD_TUNE).join(', ')})\`);\n      continue;`, ` is not a march dial\`);\n      break;`);
    const FD = await withFault<typeof import('../../../src/sky/clouds/cloudDyn.ts')>('src/sky/clouds/cloudDyn.ts', `said.push(\`give way: no dial \${String(k)}\`);\n      continue;`, `break;`);
    FT.tuneMarch({ reach: 45000, steps: 96, lightExtra: 1 });
    FD.tuneDyn({ fps: 50, farLeast: 48, calm: 6 } as Any);
    ok(FT.CLOUD_TUNE.reach === 45000 && FT.CLOUD_TUNE.lightExtra === 0 && FD.DYN_TUNE.fps === 50 && FD.DYN_TUNE.calm === 4, 'the planted fault: a setter that stops at a key it does not know drops the light step and the calm written after it');
  }
  // The fixer's of 3 December: Ctrl+Z after Reset all lays the kept sky again whole. The menu reads each dial's state before and after
  // a change (`dialState`) and puts a step back through `putDialState`; "The sky" keeps the stack itself (its `set` refuses the word
  // "kept from the lab", so the undo once brought the kept sky's dials back over the world's decks).
  const keepDial = all.find((d) => d.key === 'keep')!;
  cloudsDebug({ keep: { layers: [single], tune: { recipe: { erodeLow: 0.42 } } } });
  const keptLayers = JSON.stringify(CLOUD_RUN.layers);
  const keptState = dialState(set, keepDial);
  resetDials(set);
  const worldState = dialState(set, keepDial);
  ok(!CLOUD_RUN.kept && !worldState.on && keptState.on, 'Reset all: the world\'s sky, the mark\'s state before and after read');
  const putWords = putDialState(keepDial, keptState);
  ok(CLOUD_RUN.kept && JSON.stringify(CLOUD_RUN.layers) === keptLayers && keepDial.get() === 'kept from the lab' && putWords.length === 0, `undone, the kept sky is laid again whole, its layer to the bit (${putWords.join('; ')})`);
  putDialState(keepDial, worldState);
  ok(!CLOUD_RUN.kept && JSON.stringify(CLOUD_RUN.layers.map((l) => l.name)) === JSON.stringify(startNames), "done again, the world's own layers");
  cloudsDebug({ layer: { add: 'cumulus' } });
  const changedLayers = JSON.stringify(CLOUD_RUN.layers);
  const changedState = dialState(set, keepDial);
  resetDials(set);
  putDialState(keepDial, changedState);
  ok(!CLOUD_RUN.kept && JSON.stringify(CLOUD_RUN.layers) === changedLayers && keepDial.get() === 'changed here', 'a stack changed here is laid again the same, and not called kept');
  resetDials(set);
  // On another world than the one the menu first read its dials on: each layer's slider is judged against THIS world's own layers, so
  // nothing reads moved at its arrival and Reset all gives this world's sky back (never the first world's numbers).
  CLOUD_RUN.attach({ planetId: 'dathomir', packId: 'dathomir', weights: climateFor('dathomir', 5), groundY: 40, renderer: null });
  const dath = CLOUD_RUN.layers.map((l) => `${l.name} ${l.types.join('+')} ${l.base} ${l.cover.join(',')}`);
  ok(all.filter((d) => dialMoved(set, d)).length === 0, `arrived on another world, no slider reads moved (${all.filter((d) => dialMoved(set, d)).map((d) => d.key).slice(0, 5).join(', ')})`);
  // A kept stack holds until a travel: undoing the first world's Reset all here lays nothing, in words.
  const farWords = putDialState(keepDial, keptState);
  ok(!CLOUD_RUN.kept && JSON.stringify(CLOUD_RUN.layers.map((l) => `${l.name} ${l.types.join('+')} ${l.base} ${l.cover.join(',')}`)) === JSON.stringify(dath) && /stood on naboo/.test(farWords.join(' ')), `another world's kept sky is refused, in words (${farWords.join('; ')})`);
  cloudsDebug({ keep: { layers: [single], tune: {} } });
  cloudsDebug({ layer: { add: 'cumulus' } });
  resetDials(set);
  ok(!CLOUD_RUN.kept && JSON.stringify(CLOUD_RUN.layers.map((l) => `${l.name} ${l.types.join('+')} ${l.base} ${l.cover.join(',')}`)) === JSON.stringify(dath), `Reset all there gives that world's own layers back, its numbers its own (${dath.length} layers)`);
  // A layer's own slider moved and its ↺ (or Reset all) puts back this world's number.
  const base0 = all.find((d) => d.key === 'set.0.base') as NumberDial;
  const was0 = base0.get();
  base0.set(was0 + 350);
  ok(dialMoved(set, base0) && CLOUD_RUN.layers[0].base === was0 + 350, "a layer's slider moved reads moved against this world's own layer");
  resetDials(set);
  ok(!dialMoved(set, base0) && CLOUD_RUN.layers[0].base === was0, "and goes back to this world's own number");
  CLOUD_RUN.detach();
}

// ---- 6. cirrus's page: the drawn sheet's sliders, each undone and put back; and every save there may be, of an older build or a newer
{
  clearSheets();
  CLOUD_RUN.attach({ planetId: 'naboo', packId: 'naboo', weights: climateFor('naboo', 5), groundY: 12.5, renderer: null });
  const all = set.groups.flatMap((g) => g.dials);
  const pageOf = (type: SheetType): NumberDial[] => all.filter((d): d is NumberDial => d.kind === 'number' && d.key.startsWith(`tune.sheets.${type}.`));
  // The page is the drawn sheet's look: every number the sheet reads has one slider on its Base, at its start and in its range, and one on
  // each situation that may hold it; none of the cut's sliders is left there (they moved nothing once the cut let the high clouds go).
  const mine = pageOf('cirrus');
  const base = mine.filter((d) => d.key.startsWith('tune.sheets.cirrus.base.'));
  const lookOf = (d: NumberDial) => d.key.split('.').pop() as keyof typeof SHEET_LOOK;
  ok(base.length === Object.keys(SHEET_LOOK).length && base.every((d) => d.get() === SHEET_LOOK[lookOf(d)] && d.min === SHEET_LOOK_RANGE[lookOf(d)][0] && d.max === SHEET_LOOK_RANGE[lookOf(d)][1] && snapDial(d.get(), d.min, d.max, d.step) === d.get()), `its Base holds every number of the drawn sheet's look once, each at its start, in its range and on its step (${base.length})`);
  ok(mine.length === base.length + 7 * base.length - 1 && mine.every((d) => lookOf(d) in SHEET_LOOK) && !mine.some((d) => /\.(?:raining|growing|dying)\./.test(d.key) || d.key === 'tune.sheets.cirrus.afterRain.size'), `with the three times of day, the three airs and After rain (all but the size) it is ${mine.length} sliders, and none of the cut's`);
  const words = base.map((d) => `${d.label}: ${d.note}`);
  ok(new Set(base.map((d) => d.label)).size === base.length && base.every((d) => d.note.startsWith(`${d.label}: `) && d.note.length > d.label.length + 40) && !words.some((w) => /\b(?:opacity|optical|phase|octave|lobe|uniform|tau|scatter\w*|extinction)\b/i.test(w)), 'each has a label of its own and a note that says in plain words what it does');
  const group = set.groups.find((g) => g.dials.includes(mine[0]))!;
  const choice = group.facets?.[0].choices.find((c) => c.id === 'cirrus');
  ok(!!choice && /cirrocumulus and cirrostratus/.test(choice.note ?? ''), `the page's button says who reads it (${choice?.note})`);
  ok(['raining', 'growing', 'dying'].every((s) => group.pageNotes!(['cirrus', s]).join(' ').includes('one sheet of ice stands over the whole sky')) && group.pageNotes!(['cirrus', 'afterRain']).join(' ').includes('faster than a size may change'), 'and the pages of the situations that may not hold them say why');
  // Every slider of it moved, undone, done again and put back to its start, as the menu's own undo and reset do it.
  const bad: string[] = [];
  for (const d of mine) {
    const from = dialState(set, d);
    const was = d.get();
    const to = snapDial(was + (d.max - was > was - d.min ? 1 : -1) * Math.max(d.step, (d.max - d.min) / 20), d.min, d.max, d.step);
    d.set(to);
    const now = d.get();
    const at = dialState(set, d);
    if (now === was || !dialMoved(set, d)) bad.push(`${d.key} did not move`);
    putDialState(d, from);
    if (d.get() !== was || dialMoved(set, d)) bad.push(`${d.key} not undone`);
    putDialState(d, at);
    if (Math.abs(d.get() - now) > 1e-9 || !dialMoved(set, d)) bad.push(`${d.key} not done again`);
    d.hold!.clear();
    if (d.get() !== was || dialMoved(set, d)) bad.push(`${d.key} not put back`);
  }
  ok(bad.length === 0 && sheetsAtStart(), `every one of its ${mine.length} sliders moves, is undone, is done again and goes back to its start (${bad.slice(0, 3).join('; ')})`);
  ok(!all.some((d) => /^tune\.recipe\.cirrus/.test(d.key) || (d.key.startsWith('tune.recipe.') && d.page?.[0] === 'cirrus')), 'and the type curves have no page of cirrus left: the drawn sheet has no height curve');

  // The saves. Each is run as a start runs it: the store's text read, its pins ticked to start run in turn through the box's own reader and
  // the clouds' console, and what stands after it read back.
  const pin = (args: string, helper = 'clouds'): CallRecord => ({ helper, on: 'debug', args, atStart: true });
  const standing = (text: string): { sheets: Record<string, Any>; recipe: string; words: string[]; kept: boolean; pins: string[] } => {
    clearSheets();
    Object.assign(RECIPE_TUNE, RECIPE_START);
    const store = readStore(text);
    const words: string[] = [];
    // (The cut answers every change of it with "the cut: set"; what is kept here is a word of anything else.)
    for (const c of startCalls(store.pinned)) if (c.helper === 'clouds') words.push(...(((cloudsDebug((evaluateArgs(c.args) as Any).args[0]) as Any)?.said ?? []) as string[]).filter((w) => !w.startsWith('the cut: set')));
    const moved = Object.keys(RECIPE_START).filter((k) => RECIPE_TUNE[k as keyof typeof RECIPE_START] !== RECIPE_START[k as keyof typeof RECIPE_START]);
    const out = { sheets: sheetsMoved() as Record<string, Any>, recipe: moved.join(), words, kept: CLOUD_RUN.kept, pins: readStore(writeStore(store)).pinned.map((p) => p.args) };
    clearSheets();
    Object.assign(RECIPE_TUNE, RECIPE_START);
    if (CLOUD_RUN.kept) cloudsDebug({ keep: null });
    return out;
  };
  // 1. A save of the build before, whose cirrus page held the cut's sliders: he moved some himself, and the store's own copy of the rolls'
  // (its mark `once` with it) moved others, the curve's two ends among them. A line of dials and a kept sky alike.
  const carved = { base: { density: 1.7, shapeTile: 9000, from: 0.2, anvil: 2 }, evening: { erodeHigh: 0.17 }, windy: { lean: 0.25 }, raining: { density: 0.3 } };
  const rolls = { base: { density: 1.7 }, evening: { erodeHigh: 0.17 } };
  const tuneThen = { sheets: { stratocumulus: rolls, cirrus: carved }, recipe: { stratocumulusTo: 0.44, cirrusTo: 0.44, cirrusFrom: 0.2, erodeLow: 0.4 } };
  const keptThen = keptSkyArgs({ layers: [labLayer(labTypeOf('cirrus'), { cover: 0.3, base: 8000, thickness: 1500 }) as unknown as Record<string, unknown>], tune: tuneThen });
  for (const [what, args] of [['a line of dials', JSON.stringify({ tune: tuneThen })], ['a kept sky', keptThen]] as const) {
    const was = standing(JSON.stringify({ history: [{ helper: 'clouds', on: 'debug', args, at: 3 }], pinned: [pin('true', 'god'), pin(args)], last: null, once: ['cirrus page'] }));
    ok(was.words.length === 0 && was.sheets.cirrus === undefined, `${what} of the build before, with the cut's sliders moved on cirrus's page: read with no error and no word, and not one slider of the high clouds moved (${was.words.join('; ')})`);
    ok(JSON.stringify(was.sheets) === JSON.stringify({ stratocumulus: rolls }) && was.recipe === 'erodeLow,stratocumulusTo', `and all else in it stands as he had it, the gone curve passed over (${was.recipe})`);
    ok(was.pins.length === 2 && was.pins[1] === args && was.kept === (what === 'a kept sky'), 'and the pin itself stays to the letter');
  }
  // 2. One from before cirrus had a page at all: the rolls he moved move the rolls, and the high clouds stand at their start.
  const before = standing(JSON.stringify({ pinned: [pin(JSON.stringify({ tune: { sheets: { stratocumulus: rolls }, recipe: { stratocumulusTo: 0.44 } } }))] }));
  ok(before.words.length === 0 && JSON.stringify(before.sheets) === JSON.stringify({ stratocumulus: rolls }) && before.recipe === 'stratocumulusTo', "a save from before cirrus had a page moves the rolls it moved, and nothing of the high clouds'");
  // 3. None at all, and one that is not a store.
  for (const text of ['', 'null', '{ "pinned": 7 }']) {
    const none = standing(text);
    ok(none.words.length === 0 && Object.keys(none.sheets).length === 0 && none.recipe === '', `no save (${text || 'nothing'}) moves nothing`);
  }
  // 4. One of a newer build: a slider of cirrus's this build does not know is told in words, every one it knows before and after it is set,
  // and the pin after it still runs.
  const newer = standing(JSON.stringify({ history: [], pinned: [pin('{ tune: { sheets: { cirrus: { base: { thickness: 1.4, sunDogs: 0.6, size: 0.8 }, evening: { veilDepth: -0.1, sunDogs: 0.2 }, midnight: { size: 1 } } } } }'), pin('{ tune: { sheets: { cumulus: { base: { density: 0.8 } } } } }')], last: null, someNewThing: { a: 1 } }));
  ok(newer.sheets.cirrus.base.thickness === 1.4 && newer.sheets.cirrus.base.size === 0.8 && Math.abs(newer.sheets.cirrus.evening.veilDepth + 0.1) < 1e-12 && Object.keys(newer.sheets.cirrus.base).length === 2 && Object.keys(newer.sheets.cirrus).length === 2 && newer.sheets.cumulus.base.density === 0.8, "a newer build's save sets every slider this one has, and the pin after it runs");
  ok(newer.words.length === 3 && newer.words.filter((w) => /sunDogs is not a dial of this sheet/.test(w)).length === 2 && newer.words.some((w) => /midnight is not base or a situation/.test(w)), `and what this one lacks is told, not thrown (${newer.words.map((w) => w.slice(0, 60)).join('; ')})`);
  // The high clouds' sliders are no other page's.
  const strayed = cloudsDebug({ tune: { sheets: { cumulus: { base: { skyLight: 2 } } } } }) as Any;
  ok(sheetsAtStart() && (strayed.said ?? []).some((w: string) => /skyLight is not a dial of this sheet/.test(w)), "a slider of the high clouds' set on another page is refused in words, and nothing moves");
  // His own way of keeping them: sliders moved are copied out as a line, and the line read back stands them again.
  const thick = base.find((d) => d.key.endsWith('.thickness'))!;
  const eve = mine.find((d) => d.key === 'tune.sheets.cirrus.evening.skyLight')!;
  thick.set(1.5);
  eve.set(1.2);
  const copied = movedArgs(set);
  const stood = JSON.stringify(sheetsMoved());
  clearSheets();
  ok(copied.length > 0 && sheetsAtStart(), `the moved sliders copy out as a line (${copied})`);
  cloudsDebug((evaluateArgs(copied) as Any).args[0]);
  ok(JSON.stringify(sheetsMoved()) === stood && thick.get() === 1.5 && Math.abs(eve.get() - 1.2) < 1e-9, 'which stands them again when it is run');
  // The longest line there could be, every slider of every page and situation moved, still fits a pin.
  const everything = Object.fromEntries(SHEET_TYPES.filter((t) => t === 'cirrus' || t === 'stratocumulus').map((t) => [t, Object.fromEntries(['base', ...SITUATIONS].map((s, i) => [s, Object.fromEntries(SHEET_PAGE_KEYS[t].filter((k) => i === 0 || !situationTakes(i - 1, k)).map((k) => [k, k.endsWith('Tile') ? 12345 : 0.123]))]))]));
  const longPin = `{ tune: { sheets: ${JSON.stringify(everything)} } }`;
  ok(readStore(writeStore(readStore(JSON.stringify({ pinned: [pin(longPin)] })))).pinned[0]?.args === longPin, `the rolls' and the high clouds' every slider of every situation still fit one pin (${longPin.length} characters of ${ARGS_MOST})`);
  // The planted faults: a console that takes the gone sliders for this page's puts his old numbers somewhere he never moved.
  const Taken = await withFault<typeof import('../../../src/sky/clouds/cloudSheets.ts')>('src/sky/clouds/cloudSheets.ts', 'if (t === CIRRUS_SHEET && k >= 0 && k < LOOK_AT) continue;', '');
  Taken.tuneSheets({ cirrus: carved });
  ok(!Taken.sheetsAtStart(), 'the planted fault: with the gone sliders not passed over, an old save leaves the page moved');
  resetDials(set);
  CLOUD_RUN.detach();
}

console.log(`cloudDialList: ${checks} checks passed`);
