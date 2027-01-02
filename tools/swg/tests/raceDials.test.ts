// The racing dials (src/vehicles/raceDials.ts) and the dials' own arithmetic (src/ui/dials.ts): every slider the
// debug menu shows for `race` and `engines` moves the very number its console helper moves, through the helper's own
// setter, across the whole of its range; the console line the menu copies out sets exactly what was moved, read back
// through the same setters `__debug.race` and `__debug.engines` call; and Reset puts back the shipped numbers.
//
// Everything is run through the real tune tables. The checks that could pass by construction are avoided: a dial is
// read back through the table it names (never through its own `get`), and its range is held to what the helper's
// own clamps accept, so a slider can never show a value the game would not hold.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateArgs, TUNING_HELPERS } from '../../../src/ui/debugModel.ts';
import { allDials, dialMoved, dialText, movedArgs, movedLine, onPage, readDials, resetDials, snapDial, stepDecimals, type Dial, type DialSet } from '../../../src/ui/dials.ts';
import { ENGINE_TUNE, tuneEngines } from '../../../src/vehicles/drivetrain.ts';
import { ENGINE_LOOK_DIALS } from '../../../src/vehicles/engineDials.ts';
import { ENGINE_LOOK, FAMILY_COLOURS, MOST_PLACES, tuneEngineLook } from '../../../src/vehicles/engineTune.ts';
import { FAMILIES } from '../../../src/vehicles/nozzles.ts';
import { HULL_RULE } from '../../../src/vehicles/hullRule.ts';
import { ENGINE_DIALS, HULL_DIALS, RACE_DIALS, vehicleDialsFor } from '../../../src/vehicles/raceDials.ts';
import { tuneGrip } from '../../../src/vehicles/gripDrive.ts';
import { FLIGHT_TUNE, PARTS_TUNE, POD_RISE } from '../../../src/vehicles/podPieces.ts';
import { CLOSE_VIEW } from '../../../src/vehicles/raceView.ts';
import { RACE_BASE, RACE_GEN, RACE_TUNE, tuneBase, tuneRace } from '../../../src/vehicles/raceTune.ts';
import { TRACK_DIALS } from '../../../src/race/trackDials.ts';
import { TRACK_TUNE, tuneTrack } from '../../../src/race/trackTune.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

// --- 1. the dials' own arithmetic ---------------------------------------------------------------------------------

ok(stepDecimals(0.05) === 2 && stepDecimals(5) === 0 && stepDecimals(0.001) === 3 && stepDecimals(1e-7) === 7, 'a step is kept to its own decimals');
ok(snapDial(0.15000000000000002, 0, 1, 0.05) === 0.15, 'a slider at 0.15 writes 0.15, never a float\'s tail');
ok(snapDial(7.26, 2, 60, 0.5) === 7.5 && snapDial(-4, 2, 60, 0.5) === 2 && snapDial(99, 2, 60, 0.5) === 60, 'held to its range and on its step, counted from its least');
ok(snapDial(Number.NaN, 2, 60, 0.5) === 2, 'what is not a number is the least');
ok(snapDial(205, 200, 1368, 10) === 210 && snapDial(1368, 200, 1368, 10) === 1368, 'a range whose top is off the step still reaches its top');

/** A set of two made-up dials over a plain table, to try the arithmetic on. */
const table = { a: 1, b: 'x' as string, c: 0.5 };
const fake: DialSet = (() => {
  const groups = [
    {
      title: 'made up',
      dials: [
        { kind: 'number' as const, key: 'tune.a', label: 'a', note: '', min: 0, max: 10, step: 0.5, unit: 'm', get: () => table.a, set: (v: number) => ((table.a = v), []) },
        { kind: 'choice' as const, key: 'b', label: 'b', note: '', choices: ['x', 'y'], get: () => table.b, set: (v: string) => ((table.b = v), []) },
        { kind: 'number' as const, key: 'base.pod.c', label: 'c', note: '', min: 0, max: 1, step: 0.05, unit: '', get: () => table.c, set: (v: number) => ((table.c = v), []) },
      ] as Dial[],
    },
  ];
  return { helper: 'fake', groups, shipped: readDials(groups) };
})();
ok(movedArgs(fake) === '' && movedLine(fake) === '', 'nothing moved: no console line');
table.a = 3.5;
table.b = 'y';
ok(dialMoved(fake, allDials(fake)[0]) && dialMoved(fake, allDials(fake)[1]) && !dialMoved(fake, allDials(fake)[2]), 'a moved dial is told from one that stands where it shipped');
const args = movedArgs(fake);
ok(args === "{ tune: { a: 3.5 }, b: 'y' }", `the moved dials are the helper's own argument, nested by their keys (${args})`);
ok(movedLine(fake) === `__debug.fake(${args})`, 'and the whole console line names the helper');
const back = evaluateArgs(args);
ok(back.ok && JSON.stringify(back.args[0]) === JSON.stringify({ tune: { a: 3.5 }, b: 'y' }), 'the menu\'s own argument box reads it back as the same object');
ok(dialText(allDials(fake)[0]) === '3.5 m' && dialText(allDials(fake)[1]) === 'y', 'a value is shown with its unit, a choice as its word');
table.a = 3.25;
ok(dialText(allDials(fake)[0]) === '3.25 m', 'a value typed past its step\'s decimals is shown as it is, never rounded to a number that was not set');
table.a = 3.5;
{
  const crash = allDials(RACE_DIALS).find((d) => d.key === 'base.podracer.crashImpact');
  ok(!!crash && dialText(crash) === `${RACE_BASE.podracer.crashImpact} m/s · ${Math.round(RACE_BASE.podracer.crashImpact * 3.6)} km/h`, 'a speed is said in km/h as well');
}
resetDials(fake);
ok(table.a === 1 && table.b === 'x' && !allDials(fake).some((d) => dialMoved(fake, d)), 'Reset all puts every dial back where it shipped');
table.c = 0.5 + 1e-12;
ok(!dialMoved(fake, allDials(fake)[2]), 'a float\'s tail far under the step is not a move');
table.c = 0.5;

// --- 2. every racing dial moves the number its helper moves -------------------------------------------------------

const sets = [RACE_DIALS, ENGINE_DIALS, TRACK_DIALS, HULL_DIALS, ENGINE_LOOK_DIALS];
ok(vehicleDialsFor('race') === RACE_DIALS && vehicleDialsFor('engines') === ENGINE_DIALS && vehicleDialsFor('track') === TRACK_DIALS && vehicleDialsFor('hullParts') === HULL_DIALS && vehicleDialsFor('engineLook') === ENGINE_LOOK_DIALS && vehicleDialsFor('perf') === null, 'race, engines, how engines look, track and a hull at a wall have dials, and nothing else does');
{
  // Walls, scrapes and crashes: the start each has is the reason written beside it.
  const at = (key: string) => HULL_DIALS.shipped.get(key);
  ok(at('wallHold') === RACE_TUNE.wallFriction && at('scrapeHull') === RACE_TUNE.scrapeHull, `a hull starts at the race's own two: a wall that holds nothing back and what a scrape costs (${at('wallHold')}, ${at('scrapeHull')})`);
  ok(at('crashAngle') === 35 && at('crashHull') === 4, 'and at a crash from 35 degrees, which costs what a hit always did');
  ok(at('outSpeed') === 3, 'and one that walls hold is let out at 3 m/s');
}

/** The field a dial's key names, read straight off the table its helper writes, never through the dial. */
function fieldOf(set: DialSet, key: string): unknown {
  const p = key.split('.');
  if (set === ENGINE_LOOK_DIALS) return p.reduce<unknown>((at, k) => (at as Record<string, unknown>)[k], ENGINE_LOOK);
  if (set === HULL_DIALS) return (HULL_RULE as unknown as Record<string, unknown>)[key];
  if (set === ENGINE_DIALS) {
    assert.equal(p[0], 'tune');
    return (ENGINE_TUNE as unknown as Record<string, unknown>)[p[1]];
  }
  if (set === TRACK_DIALS) {
    assert.equal(p[0], 'tune');
    return (TRACK_TUNE as unknown as Record<string, unknown>)[p[1]];
  }
  if (p[0] === 'tune') return (RACE_TUNE as unknown as Record<string, unknown>)[p[1]];
  if (p[0] === 'numbers') return ({ parts: PARTS_TUNE, flight: FLIGHT_TUNE, rise: POD_RISE, view: CLOSE_VIEW.pod, rideView: CLOSE_VIEW.bike } as Record<string, Record<string, unknown>>)[p[1]][p[2]];
  assert.equal(p[0], 'base');
  return ((RACE_BASE as unknown as Record<string, Record<string, unknown>>)[p[1]] ?? {})[p[2]];
}

for (const set of sets) {
  const keys = new Set<string>();
  for (const d of allDials(set)) {
    ok(!keys.has(d.key), `${set.helper}: ${d.key} is one dial, not two`);
    keys.add(d.key);
    const shipped = set.shipped.get(d.key);
    ok(shipped !== undefined && fieldOf(set, d.key) === shipped, `${set.helper}: ${d.key} names a real field, and its shipped value is that field's`);
    ok(d.label.length > 0 && d.note.length > 20, `${set.helper}: ${d.key} says what it does`);
    if (d.kind === 'number') {
      ok(d.min < d.max && d.step > 0 && (shipped as number) >= d.min && (shipped as number) <= d.max, `${set.helper}: ${d.key}'s shipped ${shipped} lies inside its slider's ${d.min} to ${d.max}`);
      const gen = RACE_GEN.n;
      for (const v of [d.min, d.max, snapDial((d.min + d.max) / 2, d.min, d.max, d.step)]) {
        d.set(v);
        ok(fieldOf(set, d.key) === v, `${set.helper}: ${d.key} set to ${v} reads ${v} in the table (the helper holds the whole of the slider's range)`);
      }
      if (set === RACE_DIALS) ok(RACE_GEN.n > gen, `race: ${d.key} moved has every drive build its handling again`);
    } else {
      for (const c of d.choices) {
        d.set(c);
        ok(fieldOf(set, d.key) === c, `${set.helper}: ${d.key} set to ${c} reads ${c}`);
      }
    }
  }
  resetDials(set);
  ok(allDials(set).every((d) => fieldOf(set, d.key) === set.shipped.get(d.key)), `${set.helper}: Reset all leaves every field where it shipped`);
}

// The control: a dial whose slider reaches past what the helper accepts is caught by the check above.
{
  const d = allDials(RACE_DIALS).find((x) => x.key === 'tune.looseFall');
  assert.ok(d && d.kind === 'number');
  d.set(400);
  ok(RACE_TUNE.looseFall !== 400, 'control: past its own clamp the helper holds a number back, so a slider reaching there would be caught');
  resetDials(RACE_DIALS);
}

// --- 3. the console line sets exactly what was moved --------------------------------------------------------------

{
  const move = (set: DialSet, key: string, v: number | string) => {
    const d = allDials(set).find((x) => x.key === key);
    assert.ok(d, key);
    if (d.kind === 'number') d.set(v as number);
    else d.set(v as string);
  };
  move(RACE_DIALS, 'tune.hold', 'firm');
  move(RACE_DIALS, 'tune.looseFall', 12.5);
  move(RACE_DIALS, 'base.podracer.maxTurn', 80);
  move(RACE_DIALS, 'tune.ceiling', 750);
  move(RACE_DIALS, 'numbers.flight.rise', 1.5);
  move(ENGINE_DIALS, 'tune.fireRate', 0.3);
  const raceArgs = movedArgs(RACE_DIALS);
  const engineArgs = movedArgs(ENGINE_DIALS);
  ok(movedLine(RACE_DIALS).startsWith('__debug.race({') && movedLine(ENGINE_DIALS) === '__debug.engines({ tune: { fireRate: 0.3 } })', `the lines name their helpers (${movedLine(RACE_DIALS)})`);
  const wantRace = new Map(allDials(RACE_DIALS).filter((d) => dialMoved(RACE_DIALS, d)).map((d) => [d.key, d.get()]));
  ok(wantRace.size === 5, 'five racing dials moved');
  resetDials(RACE_DIALS);
  resetDials(ENGINE_DIALS);
  // Read back as `__debug.race` reads its argument: its `tune` through `tuneRace`, its `base` through `tuneBase`.
  const r = evaluateArgs(raceArgs);
  const e = evaluateArgs(engineArgs);
  assert.ok(r.ok && e.ok);
  const ro = r.args[0] as { tune?: Record<string, unknown>; base?: Parameters<typeof tuneBase>[0]; numbers?: Record<string, unknown> };
  if (ro.tune) tuneRace(ro.tune);
  if (ro.base) tuneBase(ro.base);
  if (ro.numbers) tuneGrip(ro.numbers);
  tuneEngines((e.args[0] as { tune: Record<string, unknown> }).tune);
  ok([...wantRace].every(([k, v]) => fieldOf(RACE_DIALS, k) === v), 'the race line, read back through the helper\'s own setters, sets every moved dial again');
  ok(ENGINE_TUNE.fireRate === 0.3, 'and the engines line, the engines\' number');
  ok(allDials(RACE_DIALS).filter((d) => dialMoved(RACE_DIALS, d)).length === 5, 'and nothing else');
  resetDials(RACE_DIALS);
  resetDials(ENGINE_DIALS);
}

// --- 4. the helpers read the lines as the dials write them --------------------------------------------------------

{
  const main = readFileSync(new URL('../../../src/main.ts', import.meta.url), 'utf8');
  ok(/if \(opts\.tune\) words\.push\(\.\.\.tuneRace\(opts\.tune\)\);\s*if \(opts\.base\) words\.push\(\.\.\.tuneBase\(opts\.base\)\);/.test(main), '__debug.race takes `tune` through tuneRace and `base` through tuneBase, as the line is written');
  ok(/if \(opts\.numbers\) words\.push\(\.\.\.tuneGrip\(opts\.numbers\)\);/.test(main), "and `numbers`, a pod's pieces among them, through tuneGrip");
  ok(/if \(opts\.tune\) words\.push\(\.\.\.tuneEngines\(opts\.tune\)\);/.test(main), '__debug.engines takes `tune` through tuneEngines');
  ok(/dials: \(helper\) => vehicleDialsFor\(helper\)/.test(main), 'the game hands the debug menu these dials');
  ok(/if \(opts\.tune\) words\.push\(\.\.\.tuneTrack\(opts\.tune\)\);/.test(main), '__debug.track takes `tune` through tuneTrack');
}

// --- 4b. the track's line sets exactly what was moved ----------------------------------------------------------------

{
  const d = allDials(TRACK_DIALS).find((x) => x.key === 'tune.countdown');
  assert.ok(d && d.kind === 'number');
  d.set(5);
  const line = movedLine(TRACK_DIALS);
  ok(line === '__debug.track({ tune: { countdown: 5 } })', `the track's line names its helper and the one dial moved (${line})`);
  resetDials(TRACK_DIALS);
  const back = evaluateArgs(movedArgs(TRACK_DIALS) || '{ tune: { countdown: 5 } }');
  assert.ok(back.ok);
  tuneTrack((back.args[0] as { tune: Record<string, unknown> }).tune);
  ok(TRACK_TUNE.countdown === 5, 'and read back through tuneTrack, it sets the countdown again');
  resetDials(TRACK_DIALS);
  ok(TRACK_TUNE.countdown === 3, 'Reset all puts the countdown back at three');
}

// --- 5. the pod's numbers move the racing bike with them ----------------------------------------------------------

{
  const turn = allDials(RACE_DIALS).find((d) => d.key === 'base.podracer.maxTurn');
  assert.ok(turn && turn.kind === 'number');
  turn.set(70);
  ok(RACE_BASE.speederbike.maxTurn === 70, 'the racing bike is made from the pod again, so a pod dial moves it too, as the group says');
  resetDials(RACE_DIALS);
}

// --- 6. how engines look: every family's colours, and what the console may set ------------------------------------------

{
  const group = ENGINE_LOOK_DIALS.groups.find((g) => g.facets);
  assert.ok(group?.facets);
  const families = Object.keys(ENGINE_LOOK.families);
  const pages = group.facets[0].choices.map((c) => c.id);
  ok(families.every((f) => pages.includes(f)) && pages.length === families.length, `every family of engines has a page of its own (${pages.join(', ')})`);
  ok(FAMILIES.every((f) => families.includes(f[1])), 'and every ship is of a family that has one');
  const first = group.dials.filter((d) => onPage(d, [pages[0]]));
  ok(first.length === Object.keys(ENGINE_LOOK.families.xwing).length && first.every((d) => d.key.startsWith('families.xwing.')), 'a page holds its own family\'s sliders, one for every number the family has');
  ok(group.facets[0].choices.every((c) => /, after (the|its) |guess|from no picture/.test(c.note ?? '')), 'and says which picture its colour is from, or that it is from none');

  const own = allDials(ENGINE_LOOK_DIALS).find((d) => d.key === 'surface');
  ok(own?.label === 'Light on the engine itself' && ENGINE_LOOK_DIALS.groups[0].dials.includes(own), 'the light on the nozzle has a slider of its own, among the first');

  const by = (got: readonly number[], want: readonly number[]) => got.every((v, i) => Math.abs(v - want[i]) < 1e-9);
  const set = (key: string, v: number) => {
    const d = allDials(ENGINE_LOOK_DIALS).find((x) => x.key === key);
    assert.ok(d && d.kind === 'number', key);
    d.set(v);
  };
  const colours = FAMILY_COLOURS.pod;
  const all = () => [...colours.plume, ...colours.edge, ...colours.core, ...colours.pushed];
  const was = all();
  set('families.pod.hue', 120);
  set('families.pod.depth', 0.75);
  set('families.pod.rim', 0.5);
  ok(by(colours.plume, [0.25, 1, 0.25]) && by(colours.edge, [0, 1, 0]), 'a flame at 120 degrees and three quarters deep is green over a quarter of white, and its rim, deeper, green alone');
  set('families.pod.middleHue', 240);
  set('families.pod.middleDepth', 0);
  ok(by(colours.core, [1, 1, 1]), 'a middle with no depth is white whatever its colour');
  set('families.pod.middle', 0.5);
  ok(by(colours.pushed, colours.plume), 'the plume keeps the flame\'s colour on boost wherever that is moved, unless its family says otherwise');
  set('families.pod.pushed', 120);
  ok(by(colours.core, [0.5, 0.5, 0.5]) && by(colours.pushed, [0.25, 0.25, 1]) && by(colours.plume, [0.25, 1, 0.25]), "a middle's own light dims it alone, and a boost turns the plume so far round from the flame, as deep as it");
  set('families.pod.paler', 0.25);
  ok(by(colours.pushed, [0.5, 0.5, 1]) && by(colours.plume, [0.25, 1, 0.25]), 'and as much paler as its row says, with the flame left as it is');
  set('families.pod.hue', 5);
  set('families.pod.pushed', -10);
  set('families.pod.paler', 0);
  ok(by(colours.pushed, [1, 0.25, 0.25 + 0.75 / 12]), 'back past red it goes on into pink');
  set('families.pod.hue', 0);
  set('families.pod.pushed', -90);
  ok(by(colours.pushed, [0.625, 0.25, 1]), 'as far as the slider goes');
  set('families.pod.hue', 0);
  const red = [...colours.plume];
  set('families.pod.hue', 360);
  ok(by(colours.plume, red) && by(red, [1, 0.25, 0.25]), 'the wheel meets itself: 360 is 0');
  resetDials(ENGINE_LOOK_DIALS);
  ok(by(all(), was), 'Reset all brings the colours back with the numbers');
  ok(Object.entries(FAMILY_COLOURS).every(([f, c]) => [c.edge, c.plume, c.pushed, c.core].every((rgb, i) => Math.max(...rgb) === (i === 3 ? ENGINE_LOOK.families[f as keyof typeof FAMILY_COLOURS].middle : 1) && Math.min(...rgb) >= 0)), 'and every colour has its strongest channel at one, the middle\'s at its share: how bright it is is the brightness\'s');

  set('plume', 1.5);
  set('bright.core', 9);
  set('families.pod.hue', 30);
  const line = movedArgs(ENGINE_LOOK_DIALS);
  resetDials(ENGINE_LOOK_DIALS);
  const read = evaluateArgs(line);
  assert.ok(read.ok);
  ok(tuneEngineLook(read.args[0] as Record<string, unknown>).length === 0 && ENGINE_LOOK.plume === 1.5 && ENGINE_LOOK.bright.core === 9 && ENGINE_LOOK.families.pod.hue === 30, `the line the menu copies sets them again (${line})`);
  resetDials(ENGINE_LOOK_DIALS);

  const before = JSON.stringify(ENGINE_LOOK);
  const words = tuneEngineLook({ plum: 2, families: { pod: { hew: 3, hue: 'red' }, gungan: { hue: 3 } }, bright: 4, toString: 1, up: Number.NaN });
  ok(words.length === 7 && JSON.stringify(ENGINE_LOOK) === before, `a name it does not know, a word for a number and a number for a set of them are refused in words (${words.join('; ')})`);
  ok(tuneEngineLook({ up: 0, places: 9999 }).length === 2 && ENGINE_LOOK.up > 0 && ENGINE_LOOK.places === MOST_PLACES, 'a time is never nought, and there are never more places than there is room for');
  resetDials(ENGINE_LOOK_DIALS);
  ok(JSON.stringify(ENGINE_LOOK) === before, 'and Reset all undoes that too');

  const main = readFileSync(new URL('../../../src/main.ts', import.meta.url), 'utf8');
  ok(/engineLook: \(o: Record<string, unknown> = \{\}\) => \{\s*const words = tuneEngineLook\(o\);/.test(main), '__debug.engineLook takes the numbers as the line is written');
  ok(TUNING_HELPERS.includes('engineLook'), 'and it is listed among the knobs');
}

console.log(`\nraceDials: ${checks} checks passed`);
