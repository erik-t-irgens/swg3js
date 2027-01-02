// The two windows one has with another player, on the stand-in page: the group's roster (src/ui/groupUi.ts) and the trade
// (src/ui/tradeUi.ts). What is held here is what only the page shows: that the first of a row of things made beforehand comes up
// as the second does (each begins hidden, and was once counted as shown), that the trade window says it is done with the mouse
// each time it shuts, whatever shut it, and that its question is told of as it comes and goes.
import assert from 'node:assert/strict';
import { StandInPage, type Element0 } from './standInPage.ts';

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const page = new StandInPage();
page.install();
(globalThis as unknown as Record<string, unknown>).performance = { now: () => page.nowMs };
let step: (() => void) | null = null;
page.win.setInterval = (fn: () => void) => {
  step = fn;
  return 1;
};
page.win.clearInterval = () => void (step = null);
const ui = page.createElement('div');
page.body.appendChild(ui);

const { Groups } = await import('../../../src/net/groups.ts');
const { GroupUi } = await import('../../../src/ui/groupUi.ts');
const { Trade } = await import('../../../src/net/trade.ts');
const { TradeUi } = await import('../../../src/ui/tradeUi.ts');
const { AskKeys } = await import('../../../src/ui/askKeys.ts');
const asks = new AskKeys();
asks.setKeys('Y', 'N');

{
  const groups = new Groups(() => page.nowMs / 1000);
  groups.authority = () => 'server';
  groups.selfId = () => 7;
  groups.serverNow = () => page.nowMs;
  const roster = new GroupUi(ui as never, { groups, asks, note: () => {}, project: () => false, anchor: () => false, view: () => false, peersHere: () => 0, canOpen: () => true });
  ui.appendChild(roster.panel as never);
  const member = (id: number, name: string) => ({ m: `m${id}`, id, name, hp: null, planet: 'tatooine', zone: '', here: 1, leader: id === 7 ? 1 : 0 });
  const shown = () => (roster.panel as unknown as Element0).querySelectorAll('.group-row').filter((r) => !r.classList.contains('hidden')).map((r) => r.querySelector('.who')!.textContent);
  // Never drawn empty first: a row wrongly taken for shown is put right by the first list with nobody in it.
  groups.handle({ t: 'group', do: 'roster', id: 'g1', leader: 'm7', you: 'm7', members: [member(7, 'Me'), member(9, 'Han')] });
  roster.show();
  ok(shown().length === 2 && shown()[0].includes('Me (you)') && shown()[1] === 'Han', `the first member has a row as the second does (${shown().join(', ')})`);
  groups.handle({ t: 'group', do: 'none' });
  ok(shown().length === 0, 'and with nobody in the group no row stands');
}

{
  const trade = new Trade(() => page.nowMs / 1000);
  trade.authority = () => 'server';
  trade.itemsVersion = () => 2;
  trade.selfId = () => 7;
  trade.serverNow = () => page.nowMs;
  trade.owns = () => true;
  const mouse: boolean[] = [];
  let may = true;
  const mine = [{ item: { kind: 'wear' as const, id: 'shirt_s03', got: 1, thing: 'a1' }, use: null }, { item: { kind: 'weapon' as const, id: 'knife_survival', got: 2, thing: 'a2' }, use: null }];
  const win = new TradeUi(ui as never, { trade, asks, note: () => {}, look: (_k, id) => ({ name: id, icon: null }), owned: () => mine, view: () => false, peersHere: () => 0, canOpen: () => may, freeMouse: (on) => void mouse.push(on) });
  const pane = (p: string) => (win.root as unknown as Element0).querySelector(`[data-pane="${p}"]`)!.querySelectorAll('.trade-cell').filter((c) => !c.classList.contains('hidden')).map((c) => c.querySelector('.name')!.textContent);
  const row = (id: string, what: string, thing: string) => ({ id, kind: 'wear', what, got: 1, thing });
  const state = (yours: unknown[], theirs: unknown[]) => trade.handle({ t: 'trade', do: 'state', id: 't1', with: 9, name: 'Han', yours: { rows: yours, ready: 0 }, theirs: { rows: theirs, ready: 0 } });
  const question = () => (win.root as unknown as Element0).querySelector('.trade-ask')!;
  trade.handle({ t: 'trade', do: 'asked', from: 9, name: 'Han', until: page.nowMs + 30_000 });
  ok(asks.asking && !question().classList.contains('hidden') && question().querySelectorAll('.ask-cap').map((c) => c.textContent).join() === 'Y,N', 'asked to trade, the question stands with its two keys on it');
  trade.send = () => {};
  trade.handle({ t: 'items', do: 'list', take: 'server', rows: [row('i1', 'shirt_s03', 'a1'), { ...row('i2', 'knife_survival', 'a2'), kind: 'weapon' }] });
  asks.answer(false);
  ok(!asks.asking && question().classList.contains('hidden'), 'and answered by a key, it is gone');
  state([], [row('i9', 'belt_s02', 'h1')]);
  ok(win.open && mouse.join() === 'true', 'a trade opens its window, which asks for the mouse');
  ok(pane('pack').join() === 'shirt_s03,knife_survival' && pane('theirs').join() === 'belt_s02' && pane('mine').length === 0, 'the first thing in your backpack and the only one they offer are both there to see');
  state([row('i1', 'shirt_s03', 'a1')], [row('i9', 'belt_s02', 'h1')]);
  ok(pane('mine').join() === 'shirt_s03' && pane('pack').join() === 'knife_survival', 'and so is the first you put in');
  // You die, or a journey begins: the window stands aside at its next step, and the game decides whose the mouse is then.
  may = false;
  step!();
  ok(!win.open && mouse.join() === 'true,false', 'where no window may stand it shuts, and says it is done with the mouse');
  may = true;
  step!();
  ok(win.open && mouse.join() === 'true,false,true', 'and is back when one may');
  trade.handle({ t: 'trade', do: 'off', why: 'gone' });
  ok(!win.open && mouse.join() === 'true,false,true,false', 'and the trade over, it is done with it once more, and once only');
}

console.log(`\n${checks} checks passed`);
