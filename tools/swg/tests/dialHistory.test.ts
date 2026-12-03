// The sliders' undo history (the lab-and-menu build of 3 December, `src/ui/dialHistory.ts`, the planet viewer's way): a change is one
// step a moment after it stops moving (a drag's many inputs one step), Ctrl+Z and Ctrl+Y over every slider in the order moved, ↶ beside
// one slider through its own earlier values (out of a step of several, its part alone), a reset a step of its own at once and a reset
// of everything one step; and a cloud type's sheet stepped through what it KEEPS (a situation's change), its ↺ the clear, through the
// dials' own `dialState` and `putDialState` on the very sliders the lab and the menu draw.
//
// Run: node tools/swg/tests/dialHistory.test.ts
import assert from 'node:assert/strict';
import { DIAL_HISTORY_TUNE, DialHistory, sameState, type HistoryState } from '../../../src/ui/dialHistory.ts';
import { dialMoved, dialState, movedArgs, putDialState, readDials, resetDial, type DialSet, type NumberDial } from '../../../src/ui/dials.ts';
import { sheetDialGroup } from '../../../src/sky/clouds/cloudDials.ts';
import { RECIPE_TUNE } from '../../../src/sky/clouds/cloudRecipe.ts';
import { SHEET_KEYS, SHEET_TYPES, SITUATIONS, baseOf, changeHeld, changeOf, clearSheets } from '../../../src/sky/clouds/cloudSheets.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  if (process.env.VERBOSE) console.log(`ok   ${what}`);
};
const st = (v: number): HistoryState => ({ v, on: true });
const S = DIAL_HISTORY_TUNE.settleMs;

// ---- 1. a step per settled change, undo, redo
{
  const h = new DialHistory();
  let t = 1000;
  // A drag: twenty inputs 16 ms apart, one step from the first value to the last.
  let v = 0;
  for (let i = 1; i <= 20; i++) {
    h.changed('a', st(v), st(i / 20), (t += 16));
    v = i / 20;
  }
  ok(h.undone.length === 0 && h.moving && h.canBack('a'), 'a drag still moving is no step yet, but its ↶ is there');
  ok(!h.settle(t + S - 1), 'nor a moment later');
  ok(h.settle(t + S) && h.undone.length === 1 && sameState(h.undone[0][0].from, st(0)) && sameState(h.undone[0][0].to, st(1)), 'once it stands still the drag is one step, from its first value to its last');
  // Another slider moved: its own step, after the first.
  h.changed('b', st(5), st(6), (t += 1000));
  h.settle((t += S));
  // A change to a third slider settles the one still moving at once, so the steps stand in the order moved.
  h.changed('a', st(1), st(0.5), (t += 1000));
  h.changed('c', st(0), st(9), (t += 10));
  ok(h.undone.length === 3 && h.undone[2][0].key === 'a' && h.moving, 'a change to another slider settles the one moving first');
  h.settle((t += S));
  ok(h.undone.map((s) => s[0].key).join('') === 'abac', 'four steps in the order moved');
  // A change that comes back to where it began is no step.
  h.changed('d', st(3), st(4), (t += 1000));
  h.changed('d', st(4), st(3), (t += 10));
  ok(!h.settle((t += S)) && h.undone.length === 4, 'a change that came back to its start is no step');
  // Ctrl+Z twice, Ctrl+Y once.
  const z1 = h.back((t += 100));
  const z2 = h.back((t += 100));
  ok(z1?.[0].key === 'c' && sameState(z1[0].from, st(0)) && z2?.[0].key === 'a' && sameState(z2[0].from, st(1)), 'Ctrl+Z takes the last steps back, last first, each to its `from`');
  const y1 = h.forward((t += 100));
  ok(y1?.[0].key === 'a' && sameState(y1[0].to, st(0.5)) && h.redone.length === 1, 'Ctrl+Y does the last taken back again, to its `to`');
  // A new change clears what may be done again.
  h.changed('b', st(6), st(7), (t += 100));
  h.settle((t += S));
  ok(h.redone.length === 0 && !h.canForward(), 'a new change clears the redo');
  ok(h.back(t) !== null && h.forward(t) !== null, 'and its own step can be undone and redone');
  // The history keeps its most and drops the oldest.
  const many = new DialHistory();
  for (let i = 0; i < DIAL_HISTORY_TUNE.most + 25; i++) many.changedNow(`k${i}`, st(0), st(1), i);
  ok(many.undone.length === DIAL_HISTORY_TUNE.most && many.undone[0][0].key === 'k25', `at most ${DIAL_HISTORY_TUNE.most} steps, the oldest dropped`);
}

// ---- 2. one slider's ↶ through its own earlier values, wherever its steps stand among the others'
{
  const h = new DialHistory();
  let t = 0;
  const value: Record<string, number> = { a: 0, b: 0 };
  const move = (k: string, v: number) => {
    const from = st(value[k]);
    value[k] = v;
    h.changed(k, from, st(v), (t += 1));
    h.settle((t += S));
  };
  // The proof's own: a slider moved three times (with another moved between), then ↶ twice, then ↺.
  move('a', 1);
  move('b', 10);
  move('a', 2);
  move('a', 3);
  const back = () => {
    const c = h.backKey('a', (t += 10));
    if (c) value[c.key] = c.from.v as number;
    return c;
  };
  back();
  ok(value.a === 2, `↶ once: the slider at its value before its last change (${value.a})`);
  back();
  ok(value.a === 1 && value.b === 10, `↶ twice: at its first change's value, the other slider untouched (${value.a}, ${value.b})`);
  ok(h.canBack('a') && h.redone.length === 2, 'its earlier change still to step back to, and both kept to redo');
  // ↺: back to its start, a step of its own at once (Ctrl+Z takes the reset back).
  const from = st(value.a);
  value.a = 0;
  ok(h.changedNow('a', from, st(0), (t += 10)) && h.redone.length === 0, '↺ is a step of its own at once, and clears the redo');
  const z = h.back((t += 10));
  ok(z?.[0].key === 'a' && z[0].from.v === 1, 'Ctrl+Z takes the reset back to the value it stood at');
  // Out of a step of several (a reset of everything), one slider's part alone.
  const g = new DialHistory();
  g.changedTogether([{ key: 'a', from: st(5), to: st(0) }, { key: 'b', from: st(6), to: st(0) }, { key: 'c', from: st(0), to: st(0) }], 0);
  ok(g.undone.length === 1 && g.undone[0].length === 2, 'a reset of everything is one step of every slider it moved');
  const c = g.backKey('b', 1);
  ok(c?.key === 'b' && c.from.v === 6 && g.undone.length === 1 && g.undone[0].length === 1 && g.undone[0][0].key === 'a', "one slider's ↶ takes its part of that step alone");
  ok(g.backKey('zz', 2) === null && !g.canBack('zz'), 'a slider with no change has nothing to step back to');
}

// ---- 3. a cloud type's sheet: stepped through what it keeps; its ↺ the clear
{
  clearSheets();
  const group = sheetDialGroup();
  const set: DialSet = { helper: 'clouds', groups: [group], shipped: readDials([group]) };
  const t = SHEET_TYPES.indexOf('cumulus');
  const s = SITUATIONS.indexOf('evening');
  const k = SHEET_KEYS.indexOf('erodeHigh');
  const d = group.dials.find((x) => x.key === 'tune.sheets.cumulus.evening.erodeHigh') as NumberDial;
  ok(!!d && !!d.hold && d.page?.join() === 'cumulus,evening', 'the evening slider of cumulus Wispy edges is a held dial on its page');
  ok(!dialMoved(set, d) && dialState(set, d).on === false && d.get() === RECIPE_TUNE.erodeHigh, 'empty: not moved, and its slider shows the base');
  const h = new DialHistory();
  let now = 0;
  const drag = (v: number) => {
    const from = dialState(set, d);
    d.set(v);
    h.changed(d.key, from, dialState(set, d), (now += 1));
    h.settle((now += S));
  };
  const base = baseOf(t, k);
  drag(base + 0.1);
  drag(base + 0.2);
  drag(base + 0.3);
  ok(changeHeld(t, s, k) && Math.abs(changeOf(t, s, k) - 0.3) < 1e-12 && Math.abs(d.get() - (base + 0.3)) < 1e-12, 'moved three times: it keeps the change (+0.3) and shows the result');
  ok(movedArgs(set) === '{ tune: { sheets: { cumulus: { evening: { erodeHigh: 0.30000000000000004 } } } } }' || /evening: \{ erodeHigh: 0\.3/.test(movedArgs(set)), `the copied line writes the change it keeps: ${movedArgs(set)}`);
  // The base moved meanwhile does not move the change: the history steps through what is kept.
  const step = (c: { from: HistoryState }) => putDialState(d, c.from);
  step(h.backKey(d.key, (now += 10))!);
  ok(Math.abs(changeOf(t, s, k) - 0.2) < 1e-12, '↶ once: the change back to +0.2');
  step(h.backKey(d.key, (now += 10))!);
  ok(Math.abs(changeOf(t, s, k) - 0.1) < 1e-12, '↶ twice: back to +0.1');
  // ↺ clears the change (back to the base), a step Ctrl+Z takes back.
  const from = dialState(set, d);
  resetDial(set, d);
  h.changedNow(d.key, from, dialState(set, d), (now += 10));
  ok(!changeHeld(t, s, k) && d.get() === baseOf(t, k) && !dialMoved(set, d), "↺ clears the situation's change: back to the base, nothing held");
  const z = h.back((now += 10))!;
  putDialState(d, z[0].from);
  ok(changeHeld(t, s, k) && Math.abs(changeOf(t, s, k) - 0.1) < 1e-12, 'Ctrl+Z puts the change back as it was held');
  // Ctrl+Y: cleared again; Ctrl+Y with nothing left: nothing.
  const y = h.forward((now += 10))!;
  putDialState(d, y[0].to);
  ok(!changeHeld(t, s, k) && h.forward(now) === null, 'Ctrl+Y clears it again, then there is nothing to redo');
  // A type's own base: held where moved, its ↺ back to the shared start.
  const b = group.dials.find((x) => x.key === 'tune.sheets.cumulus.base.erodeLow') as NumberDial;
  const was = RECIPE_TUNE.erodeLow;
  b.set(0.55);
  ok(dialMoved(set, b) && b.get() === 0.55 && RECIPE_TUNE.erodeLow === was, "a base slider keeps the type's own value, the shared start untouched");
  resetDial(set, b);
  ok(!dialMoved(set, b) && b.get() === was, '↺ puts the base back on the shared start');
  clearSheets();
}

console.log(`dialHistory: ${checks} checks passed`);
