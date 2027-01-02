// Who has the mouse (src/core/mouseRule.ts), and the three that act on the answer: the lock itself (src/core/input.ts), the chat
// line with its log (src/ui/chatUi.ts, src/ui/chatLog.ts), and the game's own half of it in src/main.ts.
//
// The rule is walked through every state there is. Then the whole of it is played: the real Input, the real line and log on the
// stand-in page, main.ts' own methods and listeners run from its text, and a pointer lock that answers the way Chrome's does -- a
// while after it is asked, with a change and nothing locked to a second ask, and not at all to a page out of focus. What it
// plays is what went wrong by hand: dying while you type, a short click with the line open, Alt+Tab out of it, a journey, a key
// held too long.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { StandInEvent, StandInPage, type Element0 } from './standInPage.ts';
import * as rule from '../../../src/core/mouseRule.ts';
import type { MouseOwner, OnScreen } from '../../../src/core/mouseRule.ts';

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

// ------------------------------------------------------------------------------------------ the rule, every state of it
{
  const facts = ['world', 'away', 'panel', 'dying', 'talk', 'typing', 'trade', 'window', 'point'] as const;
  const { mouseOwner, keysAreLive, givenBack, clickTakes, lineMayStand, asksHearKeys, mouseIsLoose, lockLoss } = rule;
  const seen = new Map<MouseOwner, number>();
  const wrong: string[] = [];
  const say = (bad: boolean, what: string, s: OnScreen) => void (bad && wrong.push(`${what}: ${facts.filter((f) => s[f]).join('+') || 'nothing'}`));
  for (let bits = 0; bits < 1 << facts.length; bits++) {
    const s = Object.fromEntries(facts.map((f, i) => [f, !!(bits & (1 << i))])) as unknown as OnScreen;
    const who = mouseOwner(s);
    seen.set(who, (seen.get(who) ?? 0) + 1);
    const playing = s.world && !s.away;
    const covered = s.panel || s.dying || s.talk;
    say((who === 'nobody') !== !playing, 'nobody has it with no world to play in, and only then', s);
    say((who === 'game') !== (playing && !covered && !s.typing && !s.trade && !s.window && !s.point), 'the game has it when nothing else stands, and only then', s);
    for (const [fact, name, over] of [['panel', 'panel', []], ['dying', 'death', ['panel']], ['talk', 'talk', ['panel', 'dying']], ['typing', 'chat', ['panel', 'dying', 'talk']], ['trade', 'trade', ['panel', 'dying', 'talk', 'typing']], ['window', 'window', ['panel', 'dying', 'talk', 'typing', 'trade']], ['point', 'editor', ['panel', 'dying', 'talk', 'typing', 'trade', 'window']]] as const) {
      say((who === name) !== (playing && s[fact] && !over.some((o) => s[o])), `${name} has it over what may stand under it`, s);
    }
    for (const focused of [true, false]) {
      const back = givenBack(who, focused);
      say((back === 'both') !== (who === 'game' && focused), 'the lock is asked for when the game has the mouse and the page is in focus, and only then', s);
      say((back === 'nothing') !== ['panel', 'death', 'talk', 'chat', 'trade', 'window'].includes(who), 'whoever needs the cursor keeps the keyboard with it', s);
    }
    say(keysAreLive(who) !== (who === 'game' || who === 'editor'), "the editor's cursor is out and its keys are live", s);
    say(playing && covered && clickTakes(who), 'no click on the world takes the mouse from a panel, the death card or a conversation', s);
    say(clickTakes(who) !== (playing && !covered && who !== 'editor' && who !== 'trade'), 'and it does from a line or the debug menu, but not from a trade, which would be back a moment later', s);
    say(lineMayStand(who) !== (playing && !covered), 'the chat line opens over the world and nowhere else, and is shut by whatever covers it', s);
    say(asksHearKeys(who) !== (playing && (s.panel || s.dying || (!s.talk && !s.typing))), 'a question hears its keys over every window there is, but not in a conversation, which hides it, nor while you type', s);
    say(mouseIsLoose(who, true) || (mouseIsLoose(who, false) && (covered || !playing || s.typing || s.trade)), 'the mouse is never called loose while the game has it or it is on its way, nor under anything that wants it', s);
    for (const hand of [true, false]) for (const focused of [true, false]) for (const gaveUp of [true, false]) {
      const means = lockLoss(who, hand, focused, gaveUp);
      const want = who !== 'game' && who !== 'editor' ? 'nothing' : hand ? (focused ? 'giveUpHand' : 'nothing') : gaveUp ? 'askAgain' : 'menu';
      say(means !== want, `a lost lock means ${want}`, s);
    }
  }
  ok(wrong.length === 0, `every one of the ${1 << facts.length} states has one owner, and the eight answers that hang on it agree${wrong.length ? `; ${wrong.length} do not, the first: ${wrong[0]}` : ''}`);
  ok(seen.size === 9, `and each of the nine owners has the mouse in some of them (${[...seen].map(([w, n]) => `${w} ${n}`).join(', ')})`);
}

// ------------------------------------------------------------------------------------------ the page, and a lock like Chrome's
const page = new StandInPage();
page.install();
const g = globalThis as unknown as Record<string, unknown>;
g.performance = { now: () => page.nowMs };
g.requestAnimationFrame = () => 0;
g.cancelAnimationFrame = () => {};
let focused = true;
page.doc.hasFocus = () => focused;
page.win.setInterval = () => 1;
page.win.clearInterval = () => {};
const ui = page.createElement('div');
ui.id = 'ui';
const canvas = page.createElement('canvas');
page.body.appendChild(canvas);
page.body.appendChild(ui);

/** Chrome's pointer lock, as its source has it: an answer a few milliseconds off, and one ask at a time. */
const LAG = 6;
const lock = { on: false, out: false, asks: 0, empty: 0, back: 0 };
const later = page.win.setTimeout as (fn: () => void, ms?: number) => number;
const change = () => later(() => {
  const e = new StandInEvent('pointerlockchange');
  page.doc.hear(e, null);
});
page.doc.exitPointerLock = () => {
  if (!lock.on && !lock.out) return;
  lock.on = false;
  lock.out = false;
  lock.back++;
  page.doc.pointerLockElement = null;
  change();
};
(canvas as unknown as Record<string, unknown>).requestPointerLock = () => {
  lock.asks++;
  return new Promise<void>((yes, no) => {
    if (lock.on || lock.out) {
      // A second ask while one is out: a change, and nothing locked by it.
      lock.empty++;
      change();
      yes();
      return;
    }
    lock.out = true;
    later(() => {
      if (!focused) {
        lock.out = false;
        no(new Error('not in focus'));
        return;
      }
      yes();
      if (!lock.out) return;
      lock.out = false;
      lock.on = true;
      page.doc.pointerLockElement = canvas;
      change();
    }, LAG);
  });
};
/** The player's own Escape while the game has the mouse: the browser takes the press, and the page sees only the change. */
const browserEscape = () => {
  lock.on = false;
  page.doc.pointerLockElement = null;
  change();
};

// ------------------------------------------------------------------------------------------ the game's own half, run from its text
const { Input, typesInto } = await import('../../../src/core/input.ts');
const { ChatUi } = await import('../../../src/ui/chatUi.ts');
const { ChatLog, LOG_TUNE } = await import('../../../src/ui/chatLog.ts');
const { Groups, GROUP_TUNE } = await import('../../../src/net/groups.ts');
const { GroupUi } = await import('../../../src/ui/groupUi.ts');
const { AskKeys } = await import('../../../src/ui/askKeys.ts');

const main = readFileSync(new URL('../../../src/main.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
/** From `from` to the brace that closes the first one after it. */
function block(from: string): string {
  const at = main.indexOf(from);
  assert.ok(at >= 0 && main.indexOf(from, at + 1) < 0, `main.ts has this once: ${from}`);
  let depth = 0;
  for (let i = main.indexOf('{', at + from.length - 1); i < main.length; i++) {
    if (main[i] === '{') depth++;
    else if (main[i] === '}' && --depth === 0) return main.slice(at, i + 1);
  }
  throw new Error(from);
}
const methods = ['private freeMouse(free: boolean): void {', 'private whoHasMouse(): MouseOwner {', 'private handBackMouse(): void {', 'private stepMouse(): void {', 'private stepAsks(): void {', 'private openMenu(): void {', 'private resume(): void {', 'private giveUpHand(): void {', 'private holdGameKeys(ms: number): void {'].map(block).join('\n');
const onLock = block("document.addEventListener('pointerlockchange', () => {");
const onClick = block("this.canvas.addEventListener('click', () => {");
const typing = block('typing: (on) => {');
const may = /\n\s*canOpen: (\(\) => lineMayStand\(this\.whoHasMouse\(\)\)),/.exec(main)?.[1];
ok(may, "the chat line asks the rule whether it may open");
const source = `class Host { ${methods}
  hear() { ${onLock}); ${onClick}); }
  deps() { return { canOpen: ${may}, ${typing} }; }
}`;
interface Host {
  [k: string]: unknown;
  freeMouse(free: boolean): void;
  handBackMouse(): void;
  stepMouse(): void;
  stepAsks(): void;
  openMenu(): void;
  resume(): void;
  whoHasMouse(): MouseOwner;
  holdGameKeys(ms: number): void;
  hear(): void;
  deps(): { canOpen: () => boolean; typing: (on: boolean) => void };
}
const Host = new Function('typesInto', ...Object.keys(rule), `${stripTypeScriptTypes(source)}; return Host;`)(typesInto, ...Object.values(rule)) as new () => Host;

const input = new Input(canvas as never);
const host = new Host();
const state = { menu: false, panel: false, map: false, hint: false, answered: '' };
Object.assign(host, {
  input,
  canvas,
  started: true,
  inWorld: true,
  traveling: false,
  dying: false,
  talkNow: null,
  commNow: null,
  editor: null,
  chatTyping: false,
  menuClosedAt: -1e9,
  menuOpenedAt: -1e9,
  handGivenUpAt: -1e9,
  isPlacing: false,
  isPlacingProp: false,
  onScreen: {},
  keyHold: 0,
  tradeStands: () => false,
  debugMenu: { open: false },
  ui,
  anyPanelOpen: () => state.menu || state.panel,
  stopPlacing: () => void (host.isPlacing = false),
  stopPlacingProp: () => {},
  map: { get open() { return state.map; } },
  menu: { get open() { return state.menu; }, show: () => void (state.menu = true), hide: () => void (state.menu = false) },
  hud: { setMouseFree: (on: boolean) => void (state.hint = on) },
});
host.hear();

const groups = new Groups(() => page.nowMs / 1000);
let authority: 'me' | 'server' = 'server';
groups.authority = () => authority;
groups.selfId = () => 7;
groups.serverNow = () => page.nowMs;
const sent: Record<string, unknown>[] = [];
groups.send = (m) => void sent.push(m as unknown as Record<string, unknown>);
const log = new ChatLog(ui as never);
// The message line, and what the game hands the log of what goes over it: both halves out of main.ts' own text.
const { MessageLine } = await import('../../../src/ui/messages.ts');
const messages = new MessageLine(ui as never);
const keeping = { messages, chatLog: log, sayShipLine: (_kind: string, _text: string): void => {} };
new Function(`${stripTypeScriptTypes(block('this.messages.onSaid = (kind, text) => {'))}`).call(keeping);
keeping.sayShipLine = new Function(`return ({ ${stripTypeScriptTypes(`class A { ${block('private sayShipLine(kind: ShipMessageKind, text: string, colour?: string): void {')} }`).replace(/^class A \{|\}\s*$/g, '')} }).sayShipLine;`)() as typeof keeping.sayShipLine;
const told: string[] = [];
const chat = new ChatUi(ui as never, { groups, log, say: (who, text) => { told.push(who ? `${who}: ${text}` : text); if (!who) messages.note(text); }, project: () => false, anchor: () => false, meAt: () => false, mood: () => 'you are calm', ...host.deps() });
host.chatUi = chat;
const asks = new AskKeys();
host.asks = asks;
const groupUi = new GroupUi(ui as never, { groups, asks, note: (t) => void told.push(t), project: () => false, anchor: () => false, view: () => false, peersHere: () => 0, canOpen: () => true });
const field = chat.root.querySelector('input') as unknown as Element0;
const rows = (): Element0[] => (log.root as unknown as Element0).querySelectorAll('li');
const words = (): string[] => rows().map((r) => r.textContent.replace(/\d\d:\d\d$/, ''));

// ---- hands
const settle = async (ms = 40) => {
  for (let t = 0; t < ms; t += 4) {
    page.pass(4);
    for (let i = 0; i < 4; i++) await Promise.resolve();
    // A frame now and then, as the game has them.
    if (t % 16 === 0) frame();
  }
};
const frame = () => {
  if (host.started && host.inWorld) {
    host.stepMouse();
    if (asks.asking) host.stepAsks();
  }
  input.endFrame();
};
/** The keyboard goes to an element, or to none: whoever had it hears it go, and nobody round it, as a browser says it. */
const focusOn = (el: Element0 | null) => {
  const had = page.focused;
  if (had === el) return;
  page.focused = el;
  if (had) had.hear(new StandInEvent('blur'), null);
};
/** A press and its click where the cursor is. With the lock on, all of it is the canvas's whatever lies over it. */
const click = async (el: Element0, held = 0) => {
  let at = lock.on ? canvas : el;
  const down = new StandInEvent('mousedown');
  page.fire(at, down);
  if (!down.defaultPrevented) focusOn(null);
  if (held) await settle(held);
  at = lock.on ? canvas : el;
  page.fire(at, new StandInEvent('mouseup'));
  page.fire(at, new StandInEvent('click'));
};
const key = (type: string, code: string, init: { repeat?: boolean } = {}) => {
  const e = new StandInEvent(type, { code, key: /^Key/.test(code) ? code.slice(3).toLowerCase() : code, ...init });
  page.fire((page.focused ?? page.body) as Element0, e);
  return e;
};
/** A key pressed and let go; `down` is the press alone, or a repeat of one still held. */
const down = (code: string, init: { repeat?: boolean } = {}) => key('keydown', code, init);
const press = (code: string, init: { repeat?: boolean } = {}) => {
  const e = down(code, init);
  if (!init.repeat) key('keyup', code);
  return e;
};
const mine = () => input.locked && !input.captured && !state.menu && !chat.open;
const fresh = async () => {
  Object.assign(host, { traveling: false, dying: false, talkNow: null, commNow: null, isPlacing: false, inWorld: true, started: true, menuClosedAt: -1e9 });
  Object.assign(state, { menu: false, panel: false, map: false });
  focused = true;
  chat.close(true);
  host.handBackMouse();
  await settle(1300);
  assert.ok(mine(), 'the game has the mouse to begin with');
};

// ------------------------------------------------------------------------------------------ the line, and the mouse that goes with it
{
  await fresh();
  press('Enter');
  await settle();
  ok(chat.open && !input.locked && input.captured && !state.menu, 'Enter opens the line, frees the mouse and sets the keys aside, and no menu comes of the lock going');
  ok(!state.hint, 'nothing is said of a loose mouse while you type');
  ok(!(log.root as unknown as Element0).hidden && chat.root.contains(log.root), "the log is up with it, and hangs in the line's own root");
  const hung = (chat.root as unknown as Element0).children;
  ok(hung.indexOf(log.root as never) < hung.findIndex((e) => e.classList.contains('chat-line')), 'before the line, whose words its dark ground would else be drawn over');
  field.value = 'hello';
  press('Enter');
  await settle();
  ok(mine() && sent.at(-1)?.text === 'hello', 'Enter sends it, and the game has the mouse and the keys back');
  press('Enter');
  await settle();
  press('Escape');
  ok(!chat.open && !input.captured, 'Escape shuts the line, and the keys are the game\'s on that very press');
  await settle();
  ok(mine(), 'and the mouse a moment later, with no menu');
}
{
  // A tap of the trackpad: the press, the click and the lock all within one answer of the browser.
  await fresh();
  press('Enter');
  await settle();
  const asked = lock.asks;
  await click(canvas);
  await settle();
  ok(mine() && lock.asks === asked + 1 && lock.empty === 0, 'a very short click on the world shuts the line and gives the mouse back, asked for once, and opens no menu');
  press('Enter');
  await settle();
  await click(canvas, 90);
  await settle();
  ok(mine(), 'and so does an ordinary one');
}
{
  // The lock on its way when a window opens: it is given back, and the window neither shuts nor is it taken for an Escape.
  await fresh();
  host.freeMouse(true);
  await settle();
  const back = lock.back;
  let heard = 0;
  page.doc.addEventListener('pointerlockchange', () => void heard++);
  host.freeMouse(false);
  state.panel = true;
  host.freeMouse(true);
  await settle();
  ok(!lock.on && !input.locked && lock.back === back + 1 && !state.menu, 'a lock that arrives after a window has opened is given back at once');
  ok(heard === 1, 'and nobody else hears that it came, only that it went: a window that heard it would shut for it');
  state.panel = false;
  host.handBackMouse();
  await settle();
  ok(mine(), 'and the next one asked for is kept');
}
{
  await fresh();
  browserEscape();
  await settle();
  ok(state.menu && input.captured, "the player's own Escape out of the lock still opens the menu");
  host.resume();
  await settle();
  ok(mine(), 'and leaving the menu gives the mouse back');
  const e = new StandInEvent('pointerlockchange');
  host.handBackMouse();
  lock.on = false;
  page.doc.pointerLockElement = null;
  input.releaseLock();
  page.doc.hear(e, null);
  ok(!state.menu, 'a change that took nothing away is no Escape');
}

// ------------------------------------------------------------------------------------------ dying while you type
{
  for (const [how, act] of [['Enter', () => void press('Enter')], ['Escape', () => void press('Escape')], ['a click beside the card', () => click(canvas)]] as const) {
    await fresh();
    press('Enter');
    await settle();
    field.value = 'look out';
    // The blow lands between two frames, and the very next thing is the press.
    host.dying = true;
    await act();
    await settle(200);
    ok(!chat.open && !input.locked && !lock.on && !state.menu && input.captured, `dead while typing, ${how}: the line is gone, and the cursor stays for the card`);
  }
  await fresh();
  press('Enter');
  await settle();
  host.dying = true;
  await settle();
  ok(!chat.open && !state.hint, 'left alone the line shuts by itself, and nothing says the mouse is loose over a card that wants it');
  press('Enter');
  await settle();
  ok(!chat.open, 'Enter opens no line on the card');
  host.openMenu();
  host.resume();
  await settle();
  ok(!input.locked && !lock.on, 'and out of the menu the cursor is still there to choose with');
  host.dying = false;
  host.freeMouse(false);
  await settle();
  ok(mine(), 'come round, the game has it again');
}

// ------------------------------------------------------------------------------------------ journeys, windows, conversations
{
  await fresh();
  press('Enter');
  await settle();
  field.value = 'on my way to';
  host.traveling = true;
  host.input = input;
  input.captured = false;
  await settle();
  ok(!chat.open && !lock.on && !input.captured, 'a journey shuts the line behind its loading screen, and asks for no mouse there');
  host.traveling = false;
  input.requestLock();
  await settle();
  ok(mine(), 'and the arrival asks for it');
  press('Enter');
  await settle();
  ok(field.value === 'on my way to', 'what was being typed is in the line when it next opens');
  state.panel = true;
  await settle();
  ok(!chat.open && !input.locked && input.captured, 'a panel that comes up by itself shuts the line and has the cursor');
  state.panel = false;
}
{
  await fresh();
  let trade = true;
  host.tradeStands = () => trade;
  host.freeMouse(true);
  press('Enter');
  await settle();
  press('Escape');
  await settle();
  ok(!input.locked && input.captured, 'a line shut beside a trade leaves the trade its cursor and its keys');
  const asked = lock.asks;
  await click(canvas, 90);
  await settle();
  ok(!lock.on && lock.asks === asked && input.captured && !state.hint, 'and a click on the world beside it asks for nothing, so the trade is not shut by a click that missed it, and nothing says that one would take the mouse');
  press('Enter');
  await settle();
  await click(canvas, 90);
  await settle();
  ok(!chat.open && !lock.on && input.captured, 'nor does one that shuts a line over it');
  trade = false;
  host.handBackMouse();
  await settle();
  ok(mine() && !state.hint, 'which has it back as the trade goes');
  host.tradeStands = () => false;
  host.debugMenu = { open: true };
  host.freeMouse(true);
  await settle();
  ok(state.hint, 'beside the debug menu a click does take it, and that is said');
  host.debugMenu = { open: false };
  await click(canvas, 90);
  await settle();
  host.editor = { on: true, point: true, takesLockLoss: () => true, canvasClick: () => {} };
  host.freeMouse(true);
  press('Enter');
  await settle();
  press('Escape');
  await settle();
  ok(!input.locked && !input.captured, "in the world editor's Point the cursor stays out and the keys are live");
  state.menu = true;
  host.freeMouse(true);
  host.resume();
  await settle();
  ok(!input.locked && !input.captured, 'and so they are out of the menu');
  host.freeMouse(true);
  host.holdGameKeys(300);
  await settle(400);
  ok(!input.captured, 'and a moment after the debug menu is shut with Escape');
  host.editor = null;
}

{
  // A call is heard in the conversation's own band, which hides everything else: it has the cursor as a conversation has.
  await fresh();
  host.commNow = {};
  host.freeMouse(true);
  await settle();
  press('Enter');
  await settle();
  ok(!chat.open && !state.hint, 'on a call no line opens unseen behind it, and nothing says that the mouse is loose');
  await click(canvas, 90);
  await settle();
  ok(!lock.on && input.captured, 'and a click beside it takes neither the mouse nor the keys from it');
  host.commNow = null;
  host.handBackMouse();
  await settle();
  ok(mine(), 'which the game has back as it ends');
}

// ------------------------------------------------------------------------------------------ Alt+Tab, and hands quicker than the browser
{
  await fresh();
  press('Enter');
  await settle();
  focused = false;
  page.win.hear(new StandInEvent('blur'), null);
  await settle(3000);
  ok(!chat.open && !input.locked && !input.captured && !state.menu, 'away to another window with the line open: it shuts, and no menu is up when you come back');
  focused = true;
  await settle();
  ok(state.hint, 'and the mouse is said to be loose');
  await click(canvas);
  await settle();
  ok(mine() && !state.hint, 'until a click takes it');
  for (let i = 0; i < 6; i++) {
    press('Enter');
    press('Enter');
    page.pass(2);
  }
  await settle(200);
  ok(mine() && !state.menu, 'the line opened and shut six times quicker than the browser answers: the game has the mouse at the end of it');
  press('Enter');
  press('Enter');
  press('Enter');
  await settle(200);
  ok(chat.open && !lock.on && !state.menu, 'and left open, it has it');
  press('Escape');
}
{
  // Refused (the page has had no press of the player's yet): the note stands while it is asked again now and then.
  await fresh();
  host.freeMouse(true);
  await settle();
  focused = false;
  host.input = input;
  input.captured = false;
  input.requestLock();
  await settle(60);
  ok(state.hint, 'a lock the browser refuses is said to be loose');
  focused = true;
  await settle(1300);
  ok(mine() && !state.hint, 'and is asked for again until it comes');
}

// ------------------------------------------------------------------------------------------ Escape held
{
  // The key repeats, and a browser that has given the lock meanwhile takes the next repeat as the way out of it.
  const hold = async (ms: number) => {
    down('Escape');
    for (let t = 0; t < ms; t += 32) {
      await settle(32);
      if (t <= 450) continue;
      if (lock.on) browserEscape();
      else down('Escape', { repeat: true });
    }
    key('keyup', 'Escape');
    await settle(60);
  };
  await fresh();
  press('Enter');
  await settle();
  await hold(1200);
  ok(!chat.open && !state.menu && mine(), 'Escape held for a second as it shuts the line opens no menu, and the mouse is the game\'s as it comes up');
  press('Enter');
  await settle();
  const asked = lock.asks;
  down('Escape');
  await settle(200);
  ok(lock.asks === asked && !state.hint && !input.captured, 'while it is down no lock is asked for, the keys are live, and nothing says that the mouse is loose');
  await click(canvas, 90);
  await settle();
  ok(mine(), 'and where the page never hears the key come up, a click on the world asks as ever');
  press('Enter');
  await settle();
  down('Escape');
  await settle();
  page.win.hear(new StandInEvent('blur'), null);
  await settle();
  ok(mine(), 'and so does a look at another window, where the key comes up unheard');
  // The player's own way out of the lock in the world editor, whose cursor it leaves out: the key held on, and let go.
  host.editor = { on: true, point: true, takesLockLoss: () => true, canvasClick: () => {} };
  const asks = lock.asks;
  browserEscape();
  await settle();
  for (let i = 0; i < 9; i++) down('Escape', { repeat: true });
  key('keyup', 'Escape');
  await settle();
  ok(!lock.on && lock.asks === asks, 'but a key held past the lock it ended asks for nothing as it comes up');
  host.editor = null;
}

// ------------------------------------------------------------------------------------------ the keys of the line
{
  await fresh();
  press('Enter');
  for (let i = 0; i < 30; i++) {
    press('Enter', { repeat: true });
    page.pass(33);
  }
  await settle();
  ok(chat.open, 'Enter held a whole second opens the line once, and sends nothing');
  const before = sent.length;
  page.pass(2000);
  field.value = 'one line';
  press('Enter');
  for (let i = 0; i < 30; i++) press('Enter', { repeat: true });
  await settle();
  ok(!chat.open && sent.length === before + 1, 'and held as it sends, it does not open again');

  press('Enter');
  field.value = 'to nobody in particular';
  press('Escape');
  press('Enter');
  ok(field.value === '', 'Escape throws away what was typed');
  field.value = 'half a';
  let marked = false;
  (field as unknown as { select(): void }).select = () => void (marked = true);
  await click(canvas);
  await settle();
  press('Enter');
  await settle();
  ok(field.value === 'half a' && marked, 'a click away keeps it, marked, so that the next line takes its place');

  field.value = 'not sent yet';
  press('ArrowUp');
  ok(field.value === 'one line', 'Up brings the last line back');
  press('ArrowDown');
  ok(field.value === 'not sent yet', 'and Down, past the last, what was being typed');
  press('Escape');

  page.pass(3000);
  for (let i = 0; i <= GROUP_TUNE.linesPerSecond; i++) {
    press('Enter');
    field.value = `quick ${i}`;
    press('Enter');
  }
  press('Enter');
  ok(field.value === `quick ${GROUP_TUNE.linesPerSecond}`, 'a line refused for coming too fast is in the line when it next opens');
  press('Escape');
}

// ------------------------------------------------------------------------------------------ the log
{
  await fresh();
  log.forget();
  press('Enter');
  field.value = '/help';
  press('Enter');
  press('Enter');
  ok(words().length === 1 && words()[0] === told.at(-1) && words()[0].endsWith('/race leave.'), 'the answer to a command of yours is in the log, whole');
  press('Escape');
  log.forget();
  for (const on of [true, false]) {
    messages.setEnabled(on);
    const at = on ? '' : ', with the line off';
    messages.system(`the relay is back${at}`);
    messages.note(`aboard: E at the hatch lets you out${at}`);
    messages.say('story', `Job: the old mill${at}`);
    messages.hitYou(`crashed at 90 km/h${at}`);
    keeping.sayShipLine('hit you', `engine down${at}`);
    keeping.sayShipLine('you hit', `TIE fighter: 34${at}`);
    keeping.sayShipLine('spatial', `Black 3: on his wing${at}`);
  }
  messages.setEnabled(true);
  press('Enter');
  const all = ['the relay is back', 'aboard: E at the hatch lets you out', 'Job: the old mill', 'crashed at 90 km/h', 'engine down', 'Black 3 on his wing'];
  ok(words().join('|') === [...all, ...all.map((w) => `${w}, with the line off`)].join('|'), `the log keeps the game's news, its notes, a job's, a crash and a part gone, whether or not the line says them, and leaves out your own blows (${words().length} lines)`);
  ok(rows().filter((r) => r.className === 'say').every((r) => r.querySelector('b')!.textContent === 'Black 3'), "and a pilot's words stand under their name, once");
  press('Escape');
  log.forget();
  for (let i = 0; i < 90; i++) log.news('the engines are warming');
  log.news('another thing');
  for (let i = 0; i < 90; i++) log.news('the engines are warming');
  ok(log.debug().kept === 2, 'news said again and again is one line of it');
  groups.handle({ t: 'chat', id: 7, from: 'Me', scope: 'group', text: 'to the ship' });
  groups.handle({ t: 'chat', id: 9, from: '<b>Han</b>', scope: 'group', text: '<img src=x>' });
  groups.handle({ t: 'chat', id: 7, from: 'Me', scope: 'say', text: 'aloud' });
  press('Enter');
  const [yours, his, aloud] = rows().slice(-3);
  ok(yours.className === 'group mine' && yours.querySelector('b')!.textContent === '[group] You', 'your line to the group is marked as one');
  ok(aloud.className === 'say mine' && aloud.querySelector('b')!.textContent === 'You', 'and one to everybody is not');
  ok(his.textContent.startsWith('[group] <b>Han</b> <img src=x>') && !his.querySelector('img'), "another player's words and name are letters, whatever they hold");
  const css = readFileSync(new URL('../../../src/ui/chatLog.ts', import.meta.url), 'utf8');
  ok(css.indexOf('.chat-log li.group > b') > css.indexOf('.chat-log li.mine > b'), "and the group's own colour is the last word on a line of yours to it");

  log.forget();
  for (let i = 0; i < LOG_TUNE.kept + 25; i++) log.said('Han', `line ${i}`, 'say', false);
  ok(rows().length === LOG_TUNE.kept && words()[0] === 'Han line 25', `the open log shows ${LOG_TUNE.kept} lines and never more, the oldest gone`);
  const s = (log.root as unknown as Element0).querySelector('.chat-log')!;
  s.clientHeight = 100;
  s.scrollTop = 400;
  const tall = rows()[0].offsetHeight;
  log.said('Han', 'one more', 'say', false);
  ok(tall > 0 && s.scrollTop === 400 - tall, 'and reading back, the line you were at stays where it was as the one at the top goes');
  press('Escape');
}
{
  // Words marked with the mouse, to be copied: the line stays, and the next letter goes into it.
  await fresh();
  log.said('Han', 'bay ninety-four', 'say', false);
  press('Enter');
  let taken = '';
  page.win.getSelection = () => ({ toString: () => taken, removeAllRanges: () => void (taken = '') });
  const row = rows().at(-1)!;
  const down = new StandInEvent('mousedown');
  page.fire(row, down);
  ok(!down.defaultPrevented, 'a press on the words is left to the browser, which marks them');
  focusOn(null);
  taken = 'bay ninety-four';
  page.fire(row, new StandInEvent('mouseup'));
  page.fire(row, new StandInEvent('click'));
  await settle();
  ok(chat.open && log.reading && taken !== '', 'with some marked the line is still up');
  const heard: string[] = [];
  const game = (e: StandInEvent) => void heard.push(e.code);
  page.win.addEventListener('keydown', game);
  const copy = new StandInEvent('keydown', { code: 'KeyC', key: 'c', ctrlKey: true });
  page.fire(page.body, copy);
  ok(!copy.defaultPrevented && taken !== '' && log.reading, 'Ctrl+C is the page\'s own');
  press('KeyI');
  ok(page.focused === field && !log.reading && taken === '' && heard.length === 0, 'any other key goes back to the line, and the game hears neither');
  page.win.removeEventListener('keydown', game);
  page.fire(row, new StandInEvent('mousedown'));
  focusOn(null);
  page.fire(row, new StandInEvent('mouseup'));
  ok(page.focused === field && chat.open, 'a press that marks nothing gives the keyboard straight back');
  page.fire(row, new StandInEvent('mousedown'));
  focusOn(null);
  taken = 'ninety';
  page.fire(row, new StandInEvent('mouseup'));
  await click(canvas);
  await settle();
  ok(!chat.open && mine(), 'and with words marked a click on the world shuts the line as ever');
  taken = '';
}

// ------------------------------------------------------------------------------------------ another player's question
{
  await fresh();
  const shown = () => (groupUi.root as unknown as Element0).querySelector('.group-ask')!;
  const caps = () => shown().querySelectorAll('.ask-cap').map((c) => (c.hidden ? '' : c.textContent)).join();
  asks.setKeys('Y', 'N');
  groups.handle({ t: 'group', do: 'invited', from: 9, name: 'Han', until: page.nowMs + 60_000 });
  ok(asks.asking && !shown().classList.contains('hidden') && caps() === 'Y,N', 'asked into a group, the question wears its two keys');
  // The very keys the waypoints and noclip are on: the press is the question's alone.
  press('KeyY');
  host.stepAsks();
  ok(!input.pressedAction('waypoints') && !input.pressedAction('answerYes'), 'Yes is taken out of the frame, so the map does not open on it');
  input.endFrame();
  ok(sent.at(-1)?.t === 'group' && sent.at(-1)?.do === 'accept' && !asks.asking, 'and answers the question, which is gone');
  press('KeyY');
  ok(input.pressedAction('waypoints'), 'with none standing the key is the waypoints\' again');
  input.endFrame();

  groups.handle({ t: 'group', do: 'invited', from: 9, name: 'Han', until: page.nowMs + 60_000 });
  press('Enter');
  await settle();
  const count = sent.length;
  press('KeyN');
  host.stepAsks();
  input.endFrame();
  ok(asks.asking && sent.length === count, 'while you type the keys are letters');
  await settle();
  ok(caps() === ',', 'and the question wears none');
  await click(shown().querySelector('.yes')!, 90);
  await settle();
  ok(chat.open && sent.at(-1)?.do === 'accept', 'and a click on Accept is heard with the line open, which stays');
  press('Escape');
  await settle();
  const over = () => ui.classList.contains('asked-over');
  for (const [what, on, off] of [
    ['a panel', () => void (state.panel = true), () => void (state.panel = false)],
    ['the map', () => void (state.map = true), () => void (state.map = false)],
    ['the Escape menu', () => host.openMenu(), () => host.resume()],
    ['the death card', () => void (host.dying = true), () => void (host.dying = false)],
    ['a trade', () => void (host.tradeStands = () => true), () => void (host.tradeStands = () => false)],
  ] as const) {
    on();
    groups.handle({ t: 'group', do: 'invited', from: 9, name: 'Han', until: page.nowMs + 60_000 });
    await settle();
    const wore = caps();
    const moved = over();
    press('KeyN');
    await settle();
    ok(wore === 'Y,N' && moved && sent.at(-1)?.do === 'decline' && !asks.asking, `over ${what} it wears its keys at the edge of the screen, and they answer it`);
    off();
  }
  host.handBackMouse();
  await settle();
  const find = page.createElement('input');
  ui.appendChild(find);
  state.panel = true;
  focusOn(find as never);
  groups.handle({ t: 'group', do: 'invited', from: 9, name: 'Han', until: page.nowMs + 60_000 });
  await settle();
  const before = sent.length;
  press('KeyN');
  await settle();
  ok(caps() === ',' && asks.asking && sent.length === before, 'but in a find box of that panel the keys are letters, and it wears none');
  focusOn(null);
  state.panel = false;
  await settle();
  ok(caps() === 'Y,N' && !over(), 'the panel shut, it is back in its own place with its keys on');
  press('KeyN');
  await settle();
  host.talkNow = {};
  groups.handle({ t: 'group', do: 'invited', from: 9, name: 'Han', until: page.nowMs + 60_000 });
  await settle();
  press('KeyN');
  host.stepAsks();
  ok(asks.asking, 'and in a conversation, which hides it, no key answers what cannot be seen');
  input.endFrame();
  host.talkNow = null;
  await settle();
  press('KeyN');
  await settle();
}

// ------------------------------------------------------------------------------------------ another character
{
  await fresh();
  press('Enter');
  field.value = 'a secret';
  Object.assign(host, { started: false, inWorld: false });
  chat.clearAll();
  await settle();
  ok(!chat.open && !input.captured && !lock.on && field.value === '' && log.debug().kept === 0, 'on the way to the character list the line goes, with what was typed and the log, and asks for no mouse');
  Object.assign(host, { started: true, inWorld: true });
  press('Enter');
  press('ArrowUp');
  ok(field.value === '', "and the next character finds none of the last one's lines");
  press('Escape');
}

// ------------------------------------------------------------------------------------------ that the game asks the rule everywhere
{
  ok(!/mouseHeldElsewhere|chatHadMouse/.test(main), 'nothing remembers who had the mouse, or asks the question a second way');
  ok(/const active = [^;]*;\s*this\.stepMouse\(\);/.test(main), 'the note that it is loose, and a line covered by something, are seen to once a frame in the world');
  ok(/this\.stepMouse\(\);\s*(?:\/\/[^\n]*\s*)?if \(this\.asks\.asking\) this\.stepAsks\(\);\s*if \(active\)/.test(main) && main.indexOf('this.asks.asking') < main.indexOf("input.pressedAction('map')"), 'and a question has its keys before anything else reads one');
  const select = block('private switchToSelect(): void {');
  ok(select.indexOf('this.chatUi?.clearAll();') > select.indexOf('this.inWorld = false;'), 'the character list empties the line once no world is left to ask the mouse for');
}

console.log(`\n${checks} checks passed`);
