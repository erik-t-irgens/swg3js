// The debug menu: every helper on `window.__debug` (and the window's own knobs, `__sharedDay` and
// the rest) in one window, with the README's words for each, an arguments box, and the answer shown
// folded under it with whatever the console said while it ran. The owner asked for all of the
// console's commands with a UI; the README's Debugging table is the one place a helper is described,
// so it is read here as data (`debugReadme.ts`) and never written a second time.
//
// The knobs are a group of their own at the top (`TUNING_HELPERS`), and a pinned call can be ticked to
// run again once the first world is up after a reload (`runAtStart`), which is the one way a knob's
// setting outlives the page: nothing a knob sets is saved by itself, and every call run that way is
// said on the message line, so nothing -- god mode, a server's day -- comes back silently.
//
// It keeps the display's habits. Nothing here runs in a frame, open or shut: the list is read off
// `__debug` when the window opens, the page is written when something is picked, typed or run, and
// the only timer is the one that writes the console lines and the clock while a call is being waited
// on, which stops when the call does. The README is fetched the first time the window opens, as a
// chunk of its own, so the game's own bundle does not carry it.
//
// It does not pause the game. Like the trade window it frees the mouse without joining
// `anyPanelOpen`, so the world goes on simulating and `__debug.perf()` measures with it open; a click
// on the world takes the pointer back and the window stands down. While one of its boxes has the
// keyboard the game's `Input` stands aside, as it does for every field, and nothing pressed inside the
// window is let through to the game's other listeners at all. That holds only while the keyboard stays
// in the window, and a clicked button is the thing with the keyboard: every redraw that could take the
// focused button out of the page (a Recent line run again, a line taken off, the list drawn again)
// goes through `keepFocus`, which puts the keyboard back on the window rather than leaving it on the
// page's body, where the game would take every key while the window was still up.
//
// A helper whose numbers are a matter of feel -- the race drive's, the engines' -- has dials (`dials.ts`,
// handed in by the game through `DebugMenuDeps.dials`), and picked it shows them as sliders in place of the
// arguments box, with Console beside them for the box. A slider sets its number through the helper's own
// setter as it moves; nothing it sets is kept by itself, as with every knob, so the bar above them shows the
// console line that sets every dial moved again, copies it, and pins it to run at start. A set may say its own
// shelves (`dialShelves.ts`: the clouds'), which fold, and a folded part makes no row until it is opened; the
// box under the bar finds a slider by any word of its name or its note, whatever shelf it stands on, and
// "Changed only" lists the ones that stand away from their start.
//
// A helper may have a list as well (`DebugMenuDeps.list`: the track editor's gates, a row each with its buttons, on
// the dev server alone), shown as a third mode beside the sliders and the box and drawn by the game's own code; the
// window only gives it a place, a status line and a way to be drawn again.

import { allDials, dialMoved, dialNumber, dialState, dialText, dialUnit, movedArgs, movedLine, onPage, putDialState, resetDial, snapDial, type Dial, type DialSet } from './dials.ts';
import { choiceShown, findDials, idleWords, noteWords, pageHeld, placedDials, shelvesOf, whereWords, type FoundDial, type Shelf, type ShelfPart, type ShelfSection } from './dialShelves.ts';
// Every slider's undo (its own ↶, and Ctrl+Z and Ctrl+Y over all of them), as the planet viewer's.
import { DIAL_HISTORY_TUNE, DialHistory, type HistoryState } from './dialHistory.ts';
// A sky kept from the cloud lab is a pin of this menu's own store: one at a time, the lab's Pin and the list here the same thing.
import { KEPT_PIN_KEY, keptPinOf, pinKeptSky, putKeptPinState, unpinOnResetAll } from '../sky/clouds/cloudKeep.ts';
import { DEBUG_MENU_TUNE, OTHER_GROUP, bestMatch, callText, captureConsole, describeValue, evaluateArgs, filterGroups, groupHelpers, isThenable, keepsColumns, pushHistory, readStore, sameCall, setAtStart, startCalls, togglePin, toJsonText, writeStore, type CallRecord, type ConsoleLike, type ConsoleLine, type DebugStore, type HelperEntry, type ViewNode } from './debugModel.ts';
import { docKey, docsByHelper, firstArgs, inlineMarkdown, parseDebugTable, type DebugDoc, type DebugRow } from './debugReadme.ts';
import { keyLabel } from './hud.ts';
import { onBindingsChanged } from './hudPage.ts';

/** What the menu needs of the game. Everything is a function, so nothing here holds a stale copy. */
export interface DebugMenuDeps {
  /** The keys bound to the menu now (the Controls page's **Debug menu**). */
  keys: () => readonly string[];
  /** Whether the key may open it here: in the world, not travelling; over a panel or the map as well. */
  canOpen: () => boolean;
  /**
   * The menu wants the mouse, or gives it back. Giving it back is the game's to decide, not the
   * menu's: the menu may stand over a tab panel or the map (it is a tool for looking at them), and
   * shutting it there must leave the cursor with them rather than lock the pointer under them.
   */
  freeMouse: (free: boolean) => void;
  /** After Escape has shut it from a typed line: keep the game's keys standing aside this long. */
  holdKeys: (ms: number) => void;
  /** The dials a helper on `__debug` has (its numbers of feel, as sliders), or null for one with none. */
  dials?: (helper: string) => DialSet | null;
  /** A list a helper on `__debug` shows in the window (the track editor's gates, on the dev server), or null for one with none. */
  list?: (helper: string) => DebugListSource | null;
  /** Things turned on and off with one press, at the head of the window's side: each opens its own helper's page as well. */
  switches?: readonly DebugSwitch[];
}

/** One such switch: its words, the helper on `__debug` whose page explains it, and what it does. */
export interface DebugSwitch {
  label: string;
  helper: string;
  on(): boolean;
  set(on: boolean): void;
}

/**
 * A list a helper shows in the window in place of its arguments box: rows of its own with buttons and fields, drawn by
 * the game (the track editor's gates, `src/ui/trackList.ts`). The window draws it when it is shown and whenever the
 * list asks (`redraw`, after an edit), and never in a frame.
 */
export interface DebugListSource {
  /** The mode button's word. */
  label: string;
  /** Draw every row into `into` afresh; `say` writes the window's status line, `redraw` asks for the rows again. */
  draw(into: HTMLElement, say: (text: string, tone: '' | 'ok' | 'bad' | 'warn') => void, redraw: () => void): void;
}

/** What the picked helper is shown as: its sliders, its list, or its arguments box. */
type ViewMode = 'sliders' | 'list' | 'console';

/** One dial's row as the window holds it, so a slider moved writes its own row and nothing else. */
interface DialRow {
  dial: Dial;
  row: HTMLElement;
  range: HTMLInputElement | null;
  box: HTMLInputElement | null;
  unit: HTMLElement | null;
  choices: HTMLButtonElement[];
  reset: HTMLButtonElement;
  /** Its ↶: this slider back through its own earlier values. */
  back: HTMLButtonElement;
  /** Why it does nothing now, under its note; hidden while it does something. */
  why: HTMLElement;
}

/** The most sliders a search draws: past it, another word. */
const FOUND_MOST = 60;
const foldKey = (set: DialSet, s: Shelf, p?: ShelfPart): string => `${set.helper}:${s.id}${p ? `/${p.id}` : ''}`;
const pageKey = (set: DialSet, x: ShelfSection): string => `${set.helper}:${x.id}`;

/** One helper the list shows: where it hangs, and what the README says of it (undefined: nothing). */
interface Helper extends HelperEntry {
  doc: DebugDoc | undefined;
}

/** What the last call came to, for the console report. */
interface LastCall {
  call: string;
  ms: number;
  outcome: 'ok' | 'threw' | 'stopped' | 'refused';
}

const STORAGE_KEY = 'swg3js.debugMenu';
const STOPPED = Symbol('stopped');
const FIELD_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function isField(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return !!el && (FIELD_TAGS.has(el.tagName) || el.isContentEditable);
}

function loadStore(): DebugStore {
  try {
    return readStore(localStorage.getItem(STORAGE_KEY));
  } catch {
    return readStore(null);
  }
}

function saveStore(s: DebugStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, writeStore(s));
  } catch {
    // No storage: the history and the pins last this session.
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

// Every colour is one of the palette's eighteen names (`src/style.css`, `src/core/palette.ts`), as a
// name or as that name at an alpha, and never a value typed here: `hudPage.test.ts` reads this string
// out of the file and holds it to the same rule as the stylesheet. The window is sized in pixels and
// fills whatever it is dragged to (`src/ui/drag.ts` writes its width and height inline); the answer
// and the console lines take whatever height is left.
const DEBUG_MENU_CSS = `
.dbg-panel {
  position: absolute;
  right: 14px;
  top: 64px;
  width: min(880px, calc(100vw - 28px));
  height: min(640px, calc(100vh - 88px));
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  background: color-mix(in srgb, var(--void) 90%, transparent);
  border: 1px solid var(--edge);
  border-radius: 8px;
  font: 500 12px/1.4 system-ui, sans-serif;
  color: var(--ink);
  pointer-events: auto;
  overflow: hidden;
}
.dbg-panel:focus { outline: none; }
.dbg-head { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-bottom: 1px solid var(--rule); flex: none; }
.dbg-head h3 { margin: 0; font-size: 14px; letter-spacing: 0.08em; color: var(--accent); }
.dbg-cap { font: 600 11px/1 ui-monospace, Menlo, Consolas, monospace; color: var(--muted); border: 1px solid var(--edge); border-radius: 3px; padding: 2px 5px; }
.dbg-find { flex: 1 1 auto; min-width: 80px; }
.dbg-panel input, .dbg-panel textarea {
  background: color-mix(in srgb, var(--void) 60%, transparent);
  color: var(--ink);
  border: 1px solid var(--edge);
  border-radius: 4px;
  padding: 4px 6px;
  font: 12px/1.4 ui-monospace, Menlo, Consolas, monospace;
  box-sizing: border-box;
}
.dbg-panel input:focus, .dbg-panel textarea:focus { outline: none; border-color: var(--accent); }
.dbg-panel button {
  background: var(--plate);
  color: var(--ink);
  border: 1px solid var(--edge);
  border-radius: 3px;
  padding: 3px 8px;
  font: inherit;
  cursor: pointer;
}
.dbg-panel button:hover { border-color: var(--accent); }
.dbg-panel button:disabled { color: var(--muted); cursor: default; border-color: var(--rule); }
.dbg-body { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: minmax(160px, 28%) minmax(0, 1fr); }
.dbg-side { overflow-y: auto; border-right: 1px solid var(--rule); padding: 6px 4px 10px 8px; min-height: 0; }
.dbg-side h4 { margin: 8px 0 3px; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; color: var(--muted); text-transform: uppercase; }
.dbg-side h4:first-child { margin-top: 2px; }
.dbg-group > summary { cursor: pointer; list-style: none; margin: 6px 0 2px; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; color: var(--muted); text-transform: uppercase; }
.dbg-group > summary::-webkit-details-marker { display: none; }
.dbg-group > summary::before { content: '▸ '; }
.dbg-group[open] > summary::before { content: '▾ '; }
.dbg-group > summary span { font-weight: 400; }
.dbg-panel button.dbg-item {
  display: block;
  width: 100%;
  text-align: left;
  background: transparent;
  border: 1px solid transparent;
  padding: 1px 6px;
  font: 12px/1.5 ui-monospace, Menlo, Consolas, monospace;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dbg-panel button.dbg-item:hover { border-color: var(--rule); }
.dbg-panel button.dbg-item.on { background: color-mix(in srgb, var(--pool) 35%, transparent); border-color: var(--edge); }
.dbg-panel button.dbg-item.nodoc { color: var(--muted); font-style: italic; }
.dbg-saved { display: flex; gap: 2px; align-items: stretch; }
.dbg-saved .dbg-item { flex: 1 1 auto; min-width: 0; }
.dbg-panel button.dbg-x { flex: none; background: transparent; border-color: transparent; color: var(--muted); padding: 0 5px; }
.dbg-panel button.dbg-x:hover { color: var(--bad); border-color: transparent; }
.dbg-panel button.dbg-start { flex: none; background: transparent; border-color: transparent; color: var(--muted); padding: 0 4px; }
.dbg-panel button.dbg-start:hover { color: var(--accent); border-color: transparent; }
.dbg-panel button.dbg-start.on { color: var(--good); }
.dbg-none { color: var(--muted); font-size: 11px; margin: 2px 6px; }
.dbg-main { display: flex; flex-direction: column; gap: 6px; min-width: 0; min-height: 0; padding: 8px 10px; overflow: hidden; }
.dbg-title { display: flex; align-items: baseline; gap: 8px; flex: none; }
.dbg-title b { font: 600 14px/1.3 ui-monospace, Menlo, Consolas, monospace; color: var(--accent); }
.dbg-title span { color: var(--muted); font-size: 11px; }
.dbg-doc { flex: 0 1 auto; max-height: 32%; min-height: 0; overflow-y: auto; padding-right: 4px; }
.dbg-doc p { margin: 0 0 6px; }
.dbg-doc p + p { border-top: 1px solid var(--rule); padding-top: 6px; }
.dbg-doc .dbg-usage { color: var(--muted); font-size: 11px; }
.dbg-doc code, .dbg-doc .dbg-usage code { font: 11px/1.4 ui-monospace, Menlo, Consolas, monospace; color: var(--shield); background: color-mix(in srgb, var(--plate) 60%, transparent); border-radius: 3px; padding: 0 3px; }
.dbg-ex { display: flex; flex-wrap: wrap; gap: 4px; flex: none; max-height: 5.2em; overflow-y: auto; }
.dbg-panel button.dbg-chip { font: 11px/1.35 ui-monospace, Menlo, Consolas, monospace; padding: 1px 6px; color: var(--shield); background: color-mix(in srgb, var(--plate) 60%, transparent); }
.dbg-callrow { display: flex; align-items: flex-start; gap: 5px; flex: none; }
.dbg-callrow .dbg-fn { font: 600 12px/26px ui-monospace, Menlo, Consolas, monospace; color: var(--accent); white-space: nowrap; }
.dbg-callrow .dbg-paren { font: 12px/26px ui-monospace, Menlo, Consolas, monospace; color: var(--muted); }
.dbg-args { flex: 1 1 auto; min-width: 60px; min-height: 26px; height: 26px; max-height: 160px; resize: vertical; }
.dbg-panel button.dbg-run { color: var(--accent); border-color: var(--accent); }
.dbg-panel button.dbg-pin.on { color: var(--component); border-color: var(--component); }
.dbg-status { flex: none; color: var(--muted); font-size: 11px; min-height: 1.4em; white-space: pre-wrap; }
.dbg-status.ok { color: var(--good); }
.dbg-status.bad { color: var(--bad); }
.dbg-status.warn { color: var(--warn); }
.dbg-out, .dbg-lines {
  font: 12px/1.45 ui-monospace, Menlo, Consolas, monospace;
  background: color-mix(in srgb, var(--void) 55%, transparent);
  border: 1px solid var(--rule);
  border-radius: 4px;
  padding: 6px 8px;
  overflow: auto;
  min-height: 0;
}
.dbg-out { flex: 3 1 60px; }
.dbg-lines { flex: 1 1 40px; max-height: 38%; }
.dbg-lines-head { flex: none; font-size: 11px; color: var(--muted); }
.dbg-out pre, .dbg-lines pre { margin: 0; font: inherit; white-space: pre-wrap; word-break: break-word; }
.dbg-row { white-space: pre-wrap; word-break: break-word; padding-left: 14px; }
.dbg-br > summary { cursor: pointer; list-style: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dbg-br > summary::-webkit-details-marker { display: none; }
.dbg-br > summary::before { content: '▸ '; color: var(--muted); }
.dbg-br[open] > summary::before { content: '▾ '; }
.dbg-br[open] > summary .dbg-p { display: none; }
.dbg-kids { padding-left: 14px; border-left: 1px solid var(--rule); margin-left: 4px; }
.dbg-k { color: var(--muted); }
.dbg-l { color: var(--accent); }
.dbg-p { color: var(--muted); }
.t-string { color: var(--good); }
.t-number { color: var(--component); }
.t-boolean { color: var(--accent); }
.t-nil { color: var(--muted); }
.t-fn { color: var(--hot); }
.t-special { color: var(--shield); }
.t-error { color: var(--bad); }
.dbg-line { white-space: pre-wrap; word-break: break-word; border-bottom: 1px solid color-mix(in srgb, var(--rule) 50%, transparent); padding: 1px 0; }
.dbg-line.l-fixed, .dbg-out pre.dbg-fixed { white-space: pre; word-break: normal; }
.dbg-line.l-warn { color: var(--warn); }
.dbg-line.l-error { color: var(--bad); }
.dbg-line.l-debug { color: var(--muted); }
.dbg-line.l-table { color: var(--shield); }
.dbg-empty { color: var(--muted); margin: auto; text-align: center; padding: 20px; }
.dbg-mode { margin-left: auto; display: flex; gap: 3px; }
.dbg-panel button.dbg-mode-b { padding: 1px 8px; font-size: 11px; }
.dbg-panel button.dbg-mode-b.on { color: var(--accent); border-color: var(--accent); }
.dbg-dialbar { display: flex; align-items: center; gap: 5px; flex: none; flex-wrap: wrap; }
.dbg-dcount { color: var(--muted); font-size: 11px; white-space: nowrap; }
.dbg-panel input.dbg-dline { flex: 1 1 220px; min-width: 120px; color: var(--shield); }
.dbg-dialtools { display: flex; align-items: center; gap: 5px; flex: none; }
.dbg-panel input.dbg-dfind { flex: 1 1 auto; min-width: 120px; font-family: system-ui, sans-serif; }
.dbg-panel button.dbg-donly.on { color: var(--component); border-color: var(--component); }
.dbg-dials { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding-right: 4px; }
.dbg-shelf { margin: 0 0 8px; }
.dbg-shelf > summary { cursor: pointer; list-style: none; padding: 3px 0; border-bottom: 1px solid var(--rule); font-size: 13px; font-weight: 700; letter-spacing: 0.06em; color: var(--accent); }
.dbg-shelf > summary::-webkit-details-marker { display: none; }
.dbg-shelf > summary::before { content: '▸ '; }
.dbg-shelf[open] > summary::before { content: '▾ '; }
.dbg-shelf > summary span { margin-left: 8px; font-size: 11px; font-weight: 400; letter-spacing: 0; color: var(--muted); }
.dbg-shelf > .dbg-group { margin-left: 8px; }
.dbg-shelf > .dbg-group > summary { font-size: 12px; color: var(--ink); text-transform: none; letter-spacing: 0; }
.dbg-sect { margin: 10px 0 2px 12px; font-size: 11px; font-weight: 600; letter-spacing: 0.04em; color: var(--shield); }
.dbg-panel button.dbg-where { display: block; margin: 8px 0 1px; padding: 0 6px; font-size: 11px; color: var(--shield); background: transparent; border-color: transparent; text-align: left; }
.dbg-panel button.dbg-where:hover { border-color: var(--rule); }
.dbg-panel button.dbg-add { color: var(--muted); border-style: dashed; }
.dbg-dp { margin-left: 6px; padding: 0 4px; border: 1px solid var(--edge); border-radius: 3px; font-size: 10px; color: var(--muted); }
.dbg-dial.idle .dbg-dl, .dbg-dial.idle .dbg-dv { color: var(--muted); }
.dbg-di { grid-column: 1 / -1; color: var(--warn); font-size: 11px; line-height: 1.3; margin: -2px 0 9px; }
.dbg-gnote { color: var(--muted); font-size: 11px; margin: 0 0 4px 12px; }
.dbg-dial { display: grid; grid-template-columns: minmax(96px, 26%) minmax(80px, 1fr) 64px minmax(36px, 128px) 22px 22px; align-items: center; gap: 2px 6px; padding: 1px 0 1px 12px; }
.dbg-facet { display: flex; flex-wrap: wrap; align-items: center; gap: 3px; margin: 2px 0 4px 12px; }
.dbg-facet > span { color: var(--muted); font-size: 11px; margin-right: 4px; }
.dbg-panel button.dbg-page { padding: 1px 7px; font-size: 11px; }
.dbg-panel button.dbg-page.on { color: var(--accent); border-color: var(--accent); }
.dbg-panel button.dbg-page.held { color: var(--component); }
.dbg-pnote { color: var(--muted); font-size: 11px; margin: 0 0 4px 12px; }
.dbg-dl { overflow-wrap: anywhere; line-height: 1.25; }
.dbg-dial.moved .dbg-dl { color: var(--component); }
.dbg-panel input.dbg-range { width: 100%; margin: 0; padding: 0; border: none; background: transparent; accent-color: var(--accent); }
.dbg-panel input.dbg-dv { width: 100%; padding: 1px 4px; text-align: right; }
.dbg-du { color: var(--muted); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dbg-choices { grid-column: 2 / 5; display: flex; gap: 3px; flex-wrap: wrap; }
.dbg-panel button.dbg-choice { padding: 1px 8px; }
.dbg-panel button.dbg-choice.on { color: var(--accent); border-color: var(--accent); }
.dbg-panel button.dbg-dreset.off, .dbg-panel button.dbg-dback.off { visibility: hidden; }
.dbg-dn { grid-column: 1 / -1; color: var(--muted); font-size: 11px; line-height: 1.3; margin: 0 0 3px; }
.dbg-listview { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding-right: 4px; }
.dbg-panel button.dbg-switch { display: flex; justify-content: space-between; gap: 8px; width: 100%; margin: 2px 0 4px; padding: 4px 8px; text-align: left; }
.dbg-switch b { color: var(--muted); }
.dbg-switch.on b { color: var(--good); }
.bump-key { position: absolute; left: 14px; top: 34%; width: 262px; box-sizing: border-box; padding: 8px 10px; background: color-mix(in srgb, var(--void) 78%, transparent); border: 1px solid var(--edge); border-radius: 6px; font: 500 12px/1.35 system-ui, sans-serif; color: var(--ink); pointer-events: none; }
.bump-title { font-weight: 600; color: var(--accent); margin-bottom: 5px; }
.bump-row { display: flex; gap: 8px; margin: 0 0 6px; }
.bump-line { flex: none; width: 20px; height: 0; margin-top: 8px; border-top: 3px solid var(--ink); }
.bump-words b { display: block; font-weight: 600; }
.bump-words span, .bump-foot { color: var(--muted); font-size: 11px; }
.bump-bar { display: flex; flex-wrap: wrap; gap: 4px; margin: 2px 0 10px; }
.bump-page { max-width: 460px; }
`;

export class DebugMenu {
  readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly capEl: HTMLElement;
  private readonly findEl: HTMLInputElement;
  private readonly switchesEl: HTMLElement;
  private readonly pinsEl: HTMLElement;
  private readonly recentEl: HTMLElement;
  private readonly listEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly docEl: HTMLElement;
  private readonly exEl: HTMLElement;
  private readonly fnEl: HTMLElement;
  private readonly argsEl: HTMLTextAreaElement;
  private readonly runBtn: HTMLButtonElement;
  private readonly stopBtn: HTMLButtonElement;
  private readonly pinBtn: HTMLButtonElement;
  private readonly copyBtn: HTMLButtonElement;
  private readonly statusEl: HTMLElement;
  private readonly outEl: HTMLElement;
  private readonly linesHead: HTMLElement;
  private readonly linesEl: HTMLElement;
  private readonly callRow: HTMLElement;
  private readonly dialsEl: HTMLElement;
  private readonly dialBar: HTMLElement;
  private readonly dialCount: HTMLElement;
  private readonly dialLine: HTMLInputElement;
  private readonly dialResetAll: HTMLButtonElement;
  private readonly dialCopy: HTMLButtonElement;
  private readonly dialPin: HTMLButtonElement;
  private readonly dialUndo: HTMLButtonElement;
  private readonly dialRedo: HTMLButtonElement;
  /** Each helper's sliders' undo history (in memory, the window's: a reload starts clean). */
  private readonly histories = new Map<string, DialHistory>();
  /** The timer that makes a change still moving a step once it stands still; 0 when none is out. */
  private settleTimer = 0;
  /** Under the bar: the box that finds a slider, and the button that shows the moved ones alone. */
  private readonly dialTools: HTMLElement;
  private readonly dialFind: HTMLInputElement;
  private readonly dialOnly: HTMLButtonElement;
  private onlyMoved = false;
  /** How many sliders the box or "Changed only" found last; null while the shelves are shown. */
  private found: number | null = null;
  /** Each set's sliders on their shelves, arranged once. */
  private readonly shelved = new WeakMap<DialSet, Shelf[]>();
  /** Which headings stand open, by helper, shelf and part, where one was folded or opened by hand. */
  private readonly folds = new Map<string, boolean>();
  /** The page each heading shown a page at a time stands on, by helper and heading. */
  private readonly pages = new Map<string, string[]>();
  /** The row of page buttons whose every choice was asked for ("+ add for an hour or a weather"); '' for none. */
  private asked = '';
  /** The picked helper's dials, or null when it has none. */
  private dialSet: DialSet | null = null;
  /** The picked helper's list, or null when it has none. */
  private listSource: DebugListSource | null = null;
  /** The list's rows, drawn by the list itself. */
  private readonly listView: HTMLElement;
  /**
   * What a helper with sliders or a list is shown as, chosen last: its sliders until another is chosen, and a helper
   * that does not offer the one chosen is shown as the first it does.
   */
  private viewMode: ViewMode = 'sliders';
  private readonly dialRows = new Map<string, DialRow>();
  /** The README's table, once it has been read; null until the first opening has fetched it. */
  private rows: DebugRow[] | null = null;
  private docs: Map<string, DebugDoc> = new Map();
  private docsError = '';
  private docsLoading: Promise<void> | null = null;
  private helpers: Helper[] = [];
  private selected: Helper | null = null;
  private store: DebugStore;
  private busy = false;
  private stopWaiting: (() => void) | null = null;
  private flushTimer = 0;
  private startedAt = 0;
  /** The call being waited on, as the status line names it; '' when none is. */
  private runningCall = '';
  /** Said on the waiting line after a second run was asked for while one is waited on; '' otherwise. */
  private waitNote = '';
  /** Console lines heard during the call now running and not yet written, and how many were written or dropped. */
  private pending: ConsoleLine[] = [];
  private written = 0;
  private dropped = 0;
  private value: unknown = undefined;
  private hasValue = false;
  private last: LastCall | null = null;
  private runs = 0;
  private readonly onKey: (e: KeyboardEvent) => void;
  private readonly onPanelKey: (e: KeyboardEvent) => void;
  private readonly onLock: () => void;
  private readonly stopHearingKeys: () => void;
  /**
   * What the menu needs of the game. It is assigned in the body rather than written as a parameter
   * property, in keeping with the other panels, whose node tests run their files as they stand.
   */
  private readonly deps: DebugMenuDeps;

  constructor(parent: HTMLElement, deps: DebugMenuDeps) {
    this.deps = deps;
    this.store = loadStore();
    if (!document.getElementById('debug-menu-style')) {
      const style = document.createElement('style');
      style.id = 'debug-menu-style';
      style.textContent = DEBUG_MENU_CSS;
      document.head.appendChild(style);
    }
    this.root = el('div', 'dbg-root');
    parent.appendChild(this.root);
    this.panel = el('div', 'dbg-panel hidden');
    // Focusable, so a click on the window's own background keeps the keyboard inside it and Escape
    // there is the window's rather than the game's.
    this.panel.tabIndex = -1;
    this.root.appendChild(this.panel);

    const head = el('div', 'dbg-head');
    head.append(el('h3', '', 'Debug'));
    this.capEl = el('span', 'dbg-cap');
    this.capEl.title = 'the key that opens and shuts this window (the Controls page: Debug menu)';
    this.findEl = el('input', 'dbg-find');
    this.findEl.type = 'search';
    this.findEl.placeholder = 'find a helper by its name or by what it does';
    this.findEl.spellcheck = false;
    const close = el('button', 'dbg-close', '×');
    close.type = 'button';
    close.title = 'shut the window (Esc)';
    head.append(this.capEl, this.findEl, close);
    this.panel.append(head);

    const body = el('div', 'dbg-body');
    const side = el('div', 'dbg-side');
    this.switchesEl = el('div', 'dbg-switches');
    side.append(this.switchesEl, el('h4', '', 'Pinned'));
    this.pinsEl = el('div', 'dbg-pins');
    side.append(this.pinsEl, el('h4', '', 'Recent'));
    this.recentEl = el('div', 'dbg-recent');
    side.append(this.recentEl);
    this.listEl = el('div', 'dbg-list');
    side.append(this.listEl);

    const main = el('div', 'dbg-main');
    this.titleEl = el('div', 'dbg-title');
    this.docEl = el('div', 'dbg-doc');
    this.exEl = el('div', 'dbg-ex');
    this.callRow = el('div', 'dbg-callrow');
    this.fnEl = el('span', 'dbg-fn');
    this.argsEl = el('textarea', 'dbg-args');
    this.argsEl.spellcheck = false;
    this.argsEl.rows = 1;
    this.argsEl.placeholder = 'arguments, as inside the brackets';
    this.argsEl.title = 'Enter runs it; Shift+Enter starts a new line';
    this.runBtn = el('button', 'dbg-run', 'Run');
    this.stopBtn = el('button', 'dbg-stop hidden', 'Stop waiting');
    this.stopBtn.title = 'stop waiting for the answer; the call itself runs on';
    this.pinBtn = el('button', 'dbg-pin', '☆');
    this.pinBtn.title = 'pin this call';
    this.copyBtn = el('button', 'dbg-copy', 'Copy');
    this.copyBtn.title = 'the answer as JSON, on the clipboard';
    for (const b of [this.runBtn, this.stopBtn, this.pinBtn, this.copyBtn, close]) b.type = 'button';
    this.callRow.append(this.fnEl, el('span', 'dbg-paren', '('), this.argsEl, el('span', 'dbg-paren', ')'), this.runBtn, this.stopBtn, this.pinBtn, this.copyBtn);
    this.statusEl = el('div', 'dbg-status');
    this.outEl = el('div', 'dbg-out');
    this.linesHead = el('div', 'dbg-lines-head hidden');
    this.linesEl = el('div', 'dbg-lines hidden');
    // A helper with dials: its sliders, and the bar over them saying how many have moved, the console line that
    // sets them again, and the bar's three buttons.
    this.dialBar = el('div', 'dbg-dialbar hidden');
    this.dialCount = el('span', 'dbg-dcount');
    this.dialLine = el('input', 'dbg-dline');
    this.dialLine.readOnly = true;
    this.dialLine.spellcheck = false;
    this.dialLine.title = 'the console line that sets every dial moved again';
    this.dialResetAll = el('button', 'dbg-dresetall', 'Reset all');
    this.dialResetAll.title = "every dial back where the game shipped it (the clouds': a kept sky's pin taken off too)";
    this.dialCopy = el('button', 'dbg-dcopy', 'Copy');
    this.dialCopy.title = 'the console line, on the clipboard';
    this.dialPin = el('button', 'dbg-dpin', 'Pin at start');
    this.dialPin.title = 'pin the console line and tick it to run at start, so the dials are set again after a reload';
    this.dialUndo = el('button', 'dbg-dundo', '↶ Undo');
    this.dialUndo.title = 'the last change of these sliders taken back (Ctrl+Z)';
    this.dialRedo = el('button', 'dbg-dredo', '↷ Redo');
    this.dialRedo.title = 'the last change taken back done again (Ctrl+Y or Ctrl+Shift+Z)';
    for (const b of [this.dialResetAll, this.dialCopy, this.dialPin, this.dialUndo, this.dialRedo]) b.type = 'button';
    this.dialBar.append(this.dialCount, this.dialLine, this.dialUndo, this.dialRedo, this.dialResetAll, this.dialCopy, this.dialPin);
    // Under the bar, a box that finds a slider by any word of its name or its note, and the ones moved alone.
    this.dialTools = el('div', 'dbg-dialtools hidden');
    this.dialFind = el('input', 'dbg-dfind');
    this.dialFind.type = 'search';
    this.dialFind.placeholder = 'find a slider by any word of its name or what it does';
    this.dialFind.spellcheck = false;
    this.dialOnly = el('button', 'dbg-donly', 'Changed only');
    this.dialOnly.type = 'button';
    this.dialOnly.title = 'only the sliders that stand away from their start, from every shelf';
    this.dialTools.append(this.dialFind, this.dialOnly);
    this.dialsEl = el('div', 'dbg-dials hidden');
    this.listView = el('div', 'dbg-listview hidden');
    main.append(this.titleEl, this.docEl, this.exEl, this.callRow, this.dialBar, this.dialTools, this.statusEl, this.outEl, this.dialsEl, this.listView, this.linesHead, this.linesEl);
    body.append(side, main);
    this.panel.append(body);

    close.addEventListener('click', () => this.hide());
    this.findEl.addEventListener('input', () => this.drawList());
    this.runBtn.addEventListener('click', () => void this.run());
    this.stopBtn.addEventListener('click', () => this.stopWaiting?.());
    this.pinBtn.addEventListener('click', () => this.pin());
    this.copyBtn.addEventListener('click', () => void this.copy());
    this.argsEl.addEventListener('input', () => this.drawPin());
    this.dialResetAll.addEventListener('click', () => this.resetAllDials());
    this.dialCopy.addEventListener('click', () => void this.copyDials());
    this.dialPin.addEventListener('click', () => this.pinDials());
    this.dialUndo.addEventListener('click', () => this.undoDials(false));
    this.dialRedo.addEventListener('click', () => this.undoDials(true));
    this.dialFind.addEventListener('input', () => this.drawDials());
    this.dialOnly.addEventListener('click', () => {
      this.onlyMoved = !this.onlyMoved;
      this.drawDials();
    });

    // Keys pressed inside the window are the window's: Escape shuts it, the menu's own key shuts it
    // (from a typed line only when it types nothing), and nothing else is let through to the game's
    // other listeners -- the chat line's Enter, the game's own bindings, the Escape that would open the menu.
    this.onPanelKey = (e) => this.panelKey(e);
    this.panel.addEventListener('keydown', this.onPanelKey);
    // Escape with the keyboard nowhere in particular (the page itself has it) still shuts this
    // window first. It is put on before the game's own Escape listener, so it is asked first.
    this.onKey = (e) => {
      if (e.code !== 'Escape' || e.repeat || !this.open) return;
      if (this.panel.contains(e.target as Node)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.close(true);
    };
    window.addEventListener('keydown', this.onKey);
    // A click on the world asks for the pointer back: that means "I want to play", so the window
    // stands down and gives the keys back.
    this.onLock = () => {
      if (this.open && document.pointerLockElement) this.hide();
    };
    document.addEventListener('pointerlockchange', this.onLock);
    this.stopHearingKeys = onBindingsChanged(() => this.drawCap());
    this.drawCap();
    this.drawSaved();
    this.drawEmpty();
  }

  get open(): boolean {
    return !this.panel.classList.contains('hidden');
  }

  /** The key, pressed in the world: open when the game allows it, shut when open. */
  toggle(): void {
    if (this.open) this.hide();
    else if (this.deps.canOpen()) this.show();
  }

  show(): void {
    if (this.open) return;
    this.panel.classList.remove('hidden');
    this.deps.freeMouse(true);
    this.readHelpers();
    this.drawList();
    this.drawSaved();
    this.drawSwitches();
    // The console may have moved a number while the window was shut: the sliders read them all again, and a list
    // (a track edited from the console meanwhile) is drawn again.
    this.refreshDials();
    if (this.modeNow === 'list') this.drawHelperList();
    void this.loadDocs();
    if (!this.selected && this.store.last) {
      const h = this.find(this.store.last.helper, this.store.last.on);
      if (h) this.pick(h, false);
    }
    this.findEl.focus();
    this.findEl.select();
  }

  hide(): void {
    this.shut(true);
  }

  /** Shut, leaving the mouse to whatever is taking the screen (the select screen, on the way out). */
  standDown(): void {
    this.shut(false);
  }

  /** Shut by Escape: the mouse goes back, and the game's keys stand aside a moment longer. */
  private close(byEscape: boolean): void {
    if (!this.open) return;
    this.shut(true);
    if (byEscape) this.deps.holdKeys(DEBUG_MENU_TUNE.escapeHoldMs);
  }

  private shut(giveBackMouse: boolean): void {
    if (!this.open) return;
    if (this.panel.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.panel.classList.add('hidden');
    if (giveBackMouse) this.deps.freeMouse(false);
  }

  // ---- the README ----------------------------------------------------------------------------------

  /** Read the README's table, once, the first time the window opens. */
  private loadDocs(): Promise<void> {
    if (this.docsLoading) return this.docsLoading;
    this.docsLoading = import('../../README.md?raw')
      .then((m) => {
        this.rows = parseDebugTable(m.default);
        this.docs = docsByHelper(this.rows);
      })
      .catch((err) => {
        this.rows = [];
        this.docsError = err instanceof Error ? err.message : String(err);
      })
      .then(() => {
        // What each helper says is searchable now, and whatever is picked has its words -- and, if
        // nothing has been typed in its box yet, its first example.
        for (const h of this.helpers) this.attachDoc(h);
        this.drawList();
        if (this.selected) {
          if (!this.argsEl.value.trim()) this.argsEl.value = firstArgs(this.selected.doc);
          this.drawSelected();
        }
      });
    return this.docsLoading;
  }

  private attachDoc(h: Helper): void {
    h.doc = this.docs.get(docKey(h.name, h.on));
    h.haystack = h.doc ? h.doc.rows.map((r) => `${r.usage} ${r.description}`).join(' ').toLowerCase() : '';
  }

  // ---- the helpers ---------------------------------------------------------------------------------

  /** Every helper there is now, read off `__debug` and the window themselves. */
  private readHelpers(): void {
    const w = window as unknown as Record<string, unknown>;
    const dbg = (w.__debug ?? {}) as Record<string, unknown>;
    const out: Helper[] = [];
    for (const name of Object.keys(dbg)) if (typeof dbg[name] === 'function') out.push({ name, on: 'debug', haystack: '', doc: undefined });
    for (const name of Object.keys(w)) {
      if (!/^__[a-z][A-Za-z0-9]*$/.test(name) || name === '__debug') continue;
      if (typeof w[name] === 'function') out.push({ name, on: 'window', haystack: '', doc: undefined });
    }
    for (const h of out) this.attachDoc(h);
    this.helpers = out;
    // What was picked keeps its place when it is still there.
    if (this.selected) this.selected = this.find(this.selected.name, this.selected.on);
  }

  private find(name: string, on: 'debug' | 'window'): Helper | null {
    return this.helpers.find((h) => h.name === name && h.on === on) ?? null;
  }

  private lookup(h: Helper): { fn: unknown; self: unknown } {
    const w = window as unknown as Record<string, unknown>;
    if (h.on === 'window') return { fn: w[h.name], self: w };
    const dbg = w.__debug as Record<string, unknown> | undefined;
    return { fn: dbg?.[h.name], self: dbg };
  }

  /**
   * Redraw part of the window without losing the keyboard. A button that is clicked has the focus, and
   * drawing its list again takes that button out of the page, which leaves the focus on the page's
   * body: every key after it would reach the game while the window was still up, a digit firing a
   * slot and Enter opening the chat line. So when the keyboard was in the window before a redraw and
   * is not after it, it is put back on the window itself, whose own keys are the window's.
   */
  private keepFocus(redraw: () => void): void {
    const had = this.open && this.panel.contains(document.activeElement);
    redraw();
    if (had && !this.panel.contains(document.activeElement)) this.panel.focus({ preventScroll: true });
  }

  private drawList(): void {
    this.keepFocus(() => {
      const groups = filterGroups(groupHelpers(this.helpers), this.findEl.value) as { title: string; entries: Helper[] }[];
      const searching = !!this.findEl.value.trim();
      this.listEl.replaceChildren();
      if (!groups.length) {
        this.listEl.append(el('div', 'dbg-none', searching ? 'nothing answers that' : 'no helpers: __debug is not up yet'));
        return;
      }
      for (const g of groups) {
        const d = el('details', 'dbg-group');
        d.open = true;
        const s = el('summary', '', `${g.title} `);
        s.append(el('span', '', `${g.entries.length}`));
        d.append(s);
        for (const h of g.entries) d.append(this.itemButton(h));
        this.listEl.append(d);
      }
    });
  }

  private itemButton(h: Helper): HTMLButtonElement {
    const b = el('button', 'dbg-item', h.name);
    b.type = 'button';
    if (h === this.selected) b.classList.add('on');
    // Only once the README has been read is "no row" something to say.
    if (this.rows && !h.doc) {
      b.classList.add('nodoc');
      b.title = 'the README has no row for this one';
    } else if (h.doc) b.title = h.doc.rows[0]?.usage.replace(/`/g, '') ?? '';
    b.addEventListener('click', () => this.pick(h, true));
    return b;
  }

  /** Pick a helper: its words, its examples, and the box filled from the first of them. `finding`: with the words in the find box kept. */
  private pick(h: Helper, focus: boolean, args?: string, finding = false): void {
    if (!finding && h !== this.selected) {
      this.dialFind.value = '';
      this.onlyMoved = false;
    }
    this.selected = h;
    this.store.last = { helper: h.name, on: h.on, args: '' };
    saveStore(this.store);
    for (const b of this.listEl.querySelectorAll<HTMLButtonElement>('.dbg-item')) b.classList.toggle('on', b.textContent === h.name);
    this.argsEl.value = args ?? firstArgs(h.doc);
    this.drawSelected();
    if (focus) {
      this.argsEl.focus();
      this.argsEl.setSelectionRange(this.argsEl.value.length, this.argsEl.value.length);
    }
  }

  private drawSelected(): void {
    // The example chips are drawn again here, and one of them may be what was clicked last.
    this.keepFocus(() => this.drawSelectedNow());
  }

  private drawSelectedNow(): void {
    const h = this.selected;
    if (!h) {
      this.drawEmpty();
      return;
    }
    this.callRow.classList.remove('hidden');
    this.titleEl.replaceChildren(el('b', '', h.name), el('span', '', h.on === 'window' ? 'on the window' : 'on __debug'));
    this.dialSet = h.on === 'debug' ? (this.deps.dials?.(h.name) ?? null) : null;
    this.listSource = h.on === 'debug' ? (this.deps.list?.(h.name) ?? null) : null;
    if (this.dialSet || this.listSource) {
      const sw = el('span', 'dbg-mode');
      const now = this.modeNow;
      const offered: [string, ViewMode, string][] = [];
      if (this.dialSet) offered.push(['Sliders', 'sliders', 'its numbers as sliders']);
      if (this.listSource) offered.push([this.listSource.label, 'list', 'its list, with a button for each thing it does']);
      offered.push(['Console', 'console', 'its arguments box, as for any helper']);
      for (const [label, mode, title] of offered) {
        const b = el('button', `dbg-mode-b${now === mode ? ' on' : ''}`, label);
        b.type = 'button';
        b.title = title;
        b.addEventListener('click', () => {
          if (this.modeNow === mode) return;
          this.viewMode = mode;
          this.drawSelected();
        });
        sw.append(b);
      }
      this.titleEl.append(sw);
    }
    this.fnEl.textContent = h.on === 'window' ? h.name : `__debug.${h.name}`;
    this.docEl.replaceChildren();
    if (!this.rows) this.docEl.append(el('p', 'dbg-usage', 'reading the README…'));
    else if (!h.doc) this.docEl.append(el('p', 'dbg-usage', this.docsError ? `the README could not be read (${this.docsError})` : 'the README has no row for this one yet'));
    else {
      for (const row of h.doc.rows) {
        const p = el('p');
        // The README's own words, escaped by `inlineMarkdown` before anything is made markup.
        p.innerHTML = inlineMarkdown(row.description);
        this.docEl.append(p);
      }
    }
    this.exEl.replaceChildren();
    for (const ex of h.doc?.examples ?? []) {
      const chip = el('button', 'dbg-chip', ex.code);
      chip.type = 'button';
      chip.title = ex.args === null ? 'named, not called, in the README' : 'put these arguments in the box';
      chip.addEventListener('click', () => {
        this.argsEl.value = ex.args ?? '';
        this.drawPin();
        this.argsEl.focus();
      });
      this.exEl.append(chip);
    }
    this.drawPin();
    this.drawMode();
  }

  private drawEmpty(): void {
    this.titleEl.replaceChildren(el('span', '', 'Pick a helper on the left, or type to find one. Enter in the box runs it.'));
    this.docEl.replaceChildren();
    this.exEl.replaceChildren();
    this.callRow.classList.add('hidden');
    this.dialSet = null;
    this.listSource = null;
    this.drawMode();
  }

  // ---- the dials -----------------------------------------------------------------------------------

  /** What the picked helper is shown as now: the mode chosen where it offers it, else the first it offers. */
  private get modeNow(): ViewMode {
    const m = this.viewMode;
    if (m === 'sliders' && this.dialSet) return 'sliders';
    if (m === 'list' && this.listSource) return 'list';
    if (m === 'console') return 'console';
    return this.dialSet ? 'sliders' : this.listSource ? 'list' : 'console';
  }

  /** Whether the picked helper is shown as its sliders: it has dials and nothing else is chosen. */
  private get showingDials(): boolean {
    return this.modeNow === 'sliders';
  }

  /** The sliders, the list or the arguments box, whichever is shown, and everything that goes with each. */
  private drawMode(): void {
    const mode = this.modeNow;
    const dials = mode === 'sliders';
    const list = mode === 'list';
    const own = dials || list;
    for (const e of [this.docEl, this.exEl, this.outEl]) e.classList.toggle('hidden', own);
    if (this.selected) this.callRow.classList.toggle('hidden', own);
    this.dialBar.classList.toggle('hidden', !dials);
    this.dialTools.classList.toggle('hidden', !dials);
    this.dialsEl.classList.toggle('hidden', !dials);
    this.listView.classList.toggle('hidden', !list);
    const lines = !own && this.written > 0;
    this.linesHead.classList.toggle('hidden', !lines);
    this.linesEl.classList.toggle('hidden', !lines);
    if (dials) this.drawDials();
    else {
      this.dialRows.clear();
      this.dialsEl.replaceChildren();
    }
    if (list) this.drawHelperList();
    else this.listView.replaceChildren();
  }

  /** The picked helper's list drawn again, when the window is open on it: what the game calls when the list's model changed. */
  refreshList(): void {
    if (this.open && this.modeNow === 'list') this.drawHelperList();
  }

  /** The switches at the head of the side, as they stand now. */
  private drawSwitches(): void {
    this.switchesEl.replaceChildren();
    for (const s of this.deps.switches ?? []) {
      const b = el('button', `dbg-switch${s.on() ? ' on' : ''}`);
      b.type = 'button';
      b.append(el('span', '', s.label), el('b', '', s.on() ? 'on' : 'off'));
      b.addEventListener('click', () => {
        s.set(!s.on());
        const h = this.find(s.helper, 'debug');
        if (h) {
          this.viewMode = 'list';
          this.pick(h, false);
        }
        this.drawSwitches();
      });
      this.switchesEl.append(b);
    }
  }

  /** The picked helper's list, drawn afresh by the list itself, keeping the keyboard in the window. */
  private drawHelperList(): void {
    const src = this.listSource;
    this.drawSwitches();
    this.keepFocus(() => {
      this.listView.replaceChildren();
      if (!src) return;
      try {
        src.draw(
          this.listView,
          (text, tone) => this.status(text, tone),
          () => {
            if (this.listSource === src && this.modeNow === 'list') this.drawHelperList();
          },
        );
      } catch (err) {
        this.status(`the list could not be drawn: ${err instanceof Error ? err.message : String(err)}`, 'bad');
      }
    });
  }

  /**
   * The sliders on their shelves (`dialShelves.ts`), or the ones found where something is typed in the find box or "Changed only" is on:
   * drawn on a pick, on a change of mode, on a page picked and on a letter typed. A part folded shut makes no row until it is opened.
   */
  private drawDials(): void {
    const set = this.dialSet;
    this.dialRows.clear();
    this.found = null;
    this.keepFocus(() => {
      this.dialsEl.replaceChildren();
      if (!set) return;
      const shelves = this.shelvesOf(set);
      if (this.dialFind.value.trim() || this.onlyMoved) {
        this.drawFound(set, shelves);
        return;
      }
      for (const s of shelves) {
        const parts = (into: HTMLElement): void => {
          for (const p of s.parts) {
            into.append(
              this.fold('dbg-group', p.title, '', foldKey(set, s, p), p.shut, (box) => {
                if (p.note) box.append(el('div', 'dbg-gnote', p.note));
                for (const x of p.sections) this.drawSection(set, x, box);
              }),
            );
          }
        };
        // (A set with no shelves of its own is one with no name: its groups stand by themselves.)
        if (s.title) this.dialsEl.append(this.fold('dbg-shelf', s.title, s.note, foldKey(set, s), s.shut, parts));
        else parts(this.dialsEl);
      }
    });
    this.drawDialBar();
  }

  private shelvesOf(set: DialSet): Shelf[] {
    let s = this.shelved.get(set);
    if (!s) {
      s = shelvesOf(set);
      this.shelved.set(set, s);
    }
    return s;
  }

  /** A heading that folds, what it holds made when it is first open, and whether it is open kept while the window is drawn again. */
  private fold(cls: string, title: string, note: string, key: string, shut: boolean, fill: (into: HTMLElement) => void): HTMLElement {
    const d = el('details', cls);
    d.open = this.folds.get(key) ?? !shut;
    const s = el('summary', '', title);
    if (note) s.append(el('span', '', note));
    d.append(s);
    let filled = false;
    const show = (): void => {
      if (filled || !d.open) return;
      filled = true;
      fill(d);
    };
    show();
    d.addEventListener('toggle', () => {
      this.folds.set(key, d.open);
      show();
    });
    return d;
  }

  /**
   * One heading's sliders. Where they are shown a page at a time (a cloud type's: which type, which hour or weather) a row of buttons for
   * each choice stands over them, then the page's own notes. A row of one choice says nothing and is not drawn, and one whose first choice
   * stands alone shows the others only where they hold a change, with a button that brings them all up.
   */
  private drawSection(set: DialSet, x: ShelfSection, into: HTMLElement): void {
    if (x.title) into.append(el('h5', 'dbg-sect', x.title));
    if (x.note) into.append(el('div', 'dbg-gnote', x.note));
    const page = x.pages.length ? this.pageOf(set, x) : null;
    if (page) {
      for (const f of x.pages) {
        if (f.choices.length < 2) continue;
        const row = el('div', 'dbg-facet');
        row.append(el('span', '', f.label));
        const asked = `${pageKey(set, x)}:${f.at}`;
        let hidden = 0;
        for (const c of f.choices) {
          if (this.asked !== asked && !choiceShown(set, x, f, page, c.id)) {
            hidden++;
            continue;
          }
          const held = pageHeld(set, x, f, page, c.id);
          const b = el('button', `dbg-page${page[f.at] === c.id ? ' on' : ''}${held ? ' held' : ''}`, c.label);
          b.type = 'button';
          b.title = `${c.note ?? c.label}${held ? ' (something here stands off its start)' : ''}`;
          b.addEventListener('click', () => {
            const want = page.slice();
            want[f.at] = c.id;
            this.asked = '';
            this.pages.set(pageKey(set, x), want);
            this.drawDials();
          });
          row.append(b);
        }
        if (hidden) {
          const b = el('button', 'dbg-page dbg-add', `+ ${f.add}`);
          b.type = 'button';
          b.addEventListener('click', () => {
            this.asked = asked;
            this.drawDials();
          });
          row.append(b);
        }
        into.append(row);
      }
      for (const line of x.pageNotes?.(page) ?? []) into.append(el('div', 'dbg-pnote', line));
    }
    for (const dial of x.dials) if (onPage(dial, page)) into.append(this.dialRow(dial));
  }

  /** The page a heading's sliders stand on (its first until another is picked). */
  private pageOf(set: DialSet, x: ShelfSection): string[] {
    const k = pageKey(set, x);
    let p = this.pages.get(k);
    if (!p || p.length !== x.pages.length || x.pages.some((f, i) => !f.choices.some((c) => c.id === p![i]))) {
      p = x.first.slice();
      this.pages.set(k, p);
    }
    return p;
  }

  /**
   * The sliders found, each under where it lives (pressed, that shelf is opened at it), and under them the other helpers whose sliders
   * answer the same words, since what one looks for may be another tool's (the sun's own shadows are `shadowPass`').
   */
  private drawFound(set: DialSet, shelves: readonly Shelf[]): void {
    const typed = this.dialFind.value;
    const found = findDials(set, shelves, typed, this.onlyMoved);
    this.found = found.length;
    const none = this.onlyMoved ? (typed.trim() ? 'nothing with those words stands away from its start' : 'nothing stands away from its start') : 'no slider here has all of those words';
    if (!found.length) this.dialsEl.append(el('div', 'dbg-none', none));
    let where = '';
    for (const f of found.slice(0, FOUND_MOST)) {
      const w = whereWords(f);
      if (w !== where) {
        where = w;
        const b = el('button', 'dbg-where', w);
        b.type = 'button';
        b.title = 'show it on its shelf';
        b.addEventListener('click', () => this.showDial(set, f));
        this.dialsEl.append(b);
      }
      this.dialsEl.append(this.dialRow(f.dial));
    }
    if (found.length > FOUND_MOST) this.dialsEl.append(el('div', 'dbg-none', `and ${found.length - FOUND_MOST} more: type another word`));
    for (const h of this.helpers) {
      if (h.on !== 'debug' || h.name === set.helper) continue;
      const other = this.deps.dials?.(h.name) ?? null;
      const n = other ? findDials(other, this.shelvesOf(other), typed, this.onlyMoved).length : 0;
      if (!n) continue;
      const b = el('button', 'dbg-where', `also in ${h.name}: ${n} slider${n === 1 ? '' : 's'}`);
      b.type = 'button';
      b.addEventListener('click', () => this.pick(h, false, undefined, true));
      this.dialsEl.append(b);
    }
  }

  /** A slider found, shown where it lives: its shelf and its part opened, its page turned to, and its row in view. */
  private showDial(set: DialSet, f: FoundDial): void {
    this.dialFind.value = '';
    this.onlyMoved = false;
    this.folds.set(foldKey(set, f.shelf), true);
    this.folds.set(foldKey(set, f.shelf, f.part), true);
    if (f.dial.page && f.section.pages.length) this.pages.set(pageKey(set, f.section), [...f.dial.page]);
    this.drawDials();
    this.dialRows.get(f.dial.key)?.row.scrollIntoView?.({ block: 'center' });
  }

  /**
   * Turned to a page by a heading's id, or by the title of the group its sliders are kept in (every heading that has sliders of that group on
   * that page), and the first of them opened. False where there is none.
   */
  private turnTo(set: DialSet, name: string, page: readonly string[]): boolean {
    const g = set.groups.find((x) => x.title === name && x.facets?.length);
    let any = false;
    for (const s of this.shelvesOf(set)) {
      for (const p of s.parts) {
        for (const x of p.sections) {
          if (!x.pages.length || !(x.id === name || (g && x.dials.some((d) => d.page && g.dials.includes(d) && onPage(d, page))))) continue;
          this.pages.set(pageKey(set, x), x.first.map((v, i) => page[i] ?? v));
          if (any) continue;
          any = true;
          this.folds.set(foldKey(set, s), true);
          this.folds.set(foldKey(set, s, p), true);
        }
      }
    }
    return any;
  }

  /** The picked helper's undo history (each helper its own; the window's, in memory). */
  private history(): DialHistory | null {
    const set = this.dialSet;
    if (!set) return null;
    let h = this.histories.get(set.helper);
    if (!h) {
      h = new DialHistory();
      this.histories.set(set.helper, h);
    }
    return h;
  }

  /** A change still moving becomes a step once it has stood still a moment (the planet viewer's 350 ms). */
  private settleSoon(): void {
    if (this.settleTimer) window.clearTimeout(this.settleTimer);
    this.settleTimer = window.setTimeout(() => {
      this.settleTimer = 0;
      this.history()?.settle(performance.now());
      this.drawUndoState();
    }, DIAL_HISTORY_TUNE.settleMs + 20);
  }

  /** The bar's Undo and Redo and every row's ↶, as the history stands. */
  private drawUndoState(): void {
    const h = this.history();
    this.dialUndo.disabled = !h?.canBack();
    this.dialRedo.disabled = !h?.canForward();
    for (const r of this.dialRows.values()) r.back.classList.toggle('off', !h?.canBack(r.dial.key));
  }

  /** Every dial of the picked helper by its key (a step's dial may stand on a page not drawn). */
  private dialByKey(key: string): Dial | null {
    const set = this.dialSet;
    if (!set) return null;
    for (const g of set.groups) for (const d of g.dials) if (d.key === key) return d;
    return null;
  }

  /** A step's settings put back as `to` or `from` had them, every row drawn again, what the helpers said said. */
  private putStep(changes: readonly { key: string; from: HistoryState; to: HistoryState }[], forward: boolean, what: string): void {
    const words: string[] = [];
    let pinWords = '';
    const list = forward ? changes : [...changes].reverse();
    for (const c of list) {
      // A Reset all of the clouds' sliders took the kept sky's pin off in the same step (`cloudKeep.ts`): put the pin as the step had it.
      if (c.key === KEPT_PIN_KEY) {
        const r = putKeptPinState(this.store.pinned, forward ? c.to : c.from);
        this.store.pinned = r.list;
        saveStore(this.store);
        this.drawSaved();
        this.drawPin();
        pinWords = r.words;
        continue;
      }
      const d = this.dialByKey(c.key);
      if (d) words.push(...putDialState(d, forward ? c.to : c.from));
    }
    this.refreshDials();
    const dialChanges = changes.filter((c) => c.key !== KEPT_PIN_KEY);
    const first = dialChanges[0] ? this.dialByKey(dialChanges[0].key) : null;
    const named = dialChanges.length === 1 && first ? `${first.label}: ${dialText(first)}` : `${dialChanges.length} sliders`;
    this.status(`${what} ${named}${words.length ? ` (${words.join('; ')})` : ''}${pinWords ? `; ${pinWords}` : ''}`, words.length ? 'warn' : 'ok');
  }

  /** Ctrl+Z (or the bar's Undo), Ctrl+Y (or Redo): the last step of these sliders taken back or done again. */
  private undoDials(forward: boolean): void {
    const h = this.history();
    if (!h || !this.showingDials) return;
    const step = forward ? h.forward(performance.now()) : h.back(performance.now());
    if (!step) {
      this.status(forward ? 'nothing to redo' : 'nothing to undo', '');
      this.drawUndoState();
      return;
    }
    this.putStep(step, forward, forward ? 'done again:' : 'undone:');
  }

  /** A row's ↶: that slider alone back to the value it stood at before its last change. */
  private backDial(key: string): void {
    const h = this.history();
    const c = h?.backKey(key, performance.now());
    if (!c) return;
    this.putStep([c], false, 'back:');
  }

  private dialRow(d: Dial): HTMLElement {
    const set = this.dialSet;
    const row = el('div', 'dbg-dial');
    const label = el('span', 'dbg-dl', d.label);
    label.title = d.key;
    if (d.players) {
      const p = el('span', 'dbg-dp', 'players');
      p.title = `a setting for anyone who plays, too: ${d.players} on the Graphics page`;
      label.append(p);
    }
    const reset = el('button', 'dbg-x dbg-dreset', '↺');
    reset.type = 'button';
    reset.title = 'back to its start';
    const back = el('button', 'dbg-x dbg-dback', '↶');
    back.type = 'button';
    back.title = 'this slider back through its own earlier values (Ctrl+Z steps back through every slider in the order moved)';
    const why = el('div', 'dbg-di hidden');
    const r: DialRow = { dial: d, row, range: null, box: null, unit: null, choices: [], reset, back, why };
    if (d.kind === 'number') {
      const range = el('input', 'dbg-range');
      range.type = 'range';
      range.min = String(d.min);
      range.max = String(d.max);
      range.step = String(d.step);
      range.title = d.note;
      const box = el('input', 'dbg-dv');
      box.type = 'text';
      box.spellcheck = false;
      box.title = 'type a number and press Enter: it may go past the slider, as far as the helper allows';
      const unit = el('span', 'dbg-du');
      range.addEventListener('input', () => this.setDial(d, snapDial(Number(range.value), d.min, d.max, d.step)));
      box.addEventListener('change', () => {
        const v = Number(box.value.trim());
        if (box.value.trim() && Number.isFinite(v)) this.setDial(d, v);
        else this.drawDialRow(r);
      });
      Object.assign(r, { range, box, unit });
      row.append(label, range, box, unit, back, reset);
    } else {
      const wrap = el('span', 'dbg-choices');
      for (const c of d.choices) {
        const b = el('button', 'dbg-choice', c);
        b.type = 'button';
        b.title = d.note;
        b.addEventListener('click', () => this.setDial(d, c));
        r.choices.push(b);
        wrap.append(b);
      }
      row.append(label, wrap, back, reset);
    }
    reset.addEventListener('click', () => this.resetRow(d));
    back.addEventListener('click', () => this.backDial(d.key));
    row.append(el('div', 'dbg-dn', set ? noteWords(set, d) : d.note), why);
    this.dialRows.set(d.key, r);
    this.drawDialRow(r);
    return r.row;
  }

  /** A slider's ↺: back to its start (a held dial to its own: a situation's change cleared), a step of its own at once. */
  private resetRow(d: Dial): void {
    const set = this.dialSet;
    if (!set) return;
    const from = dialState(set, d);
    const words = resetDial(set, d);
    this.history()?.changedNow(d.key, from, dialState(set, d), performance.now());
    this.drawAfter(d);
    this.status(words.length ? `${d.label}: ${words.join('; ')}` : `${d.label}: back at its start, ${dialText(d)}`, words.length ? 'warn' : 'ok');
  }

  /** What a slider moved changes on the page: its own row where it is drawn, why others do nothing now, and the bar. */
  private drawAfter(d: Dial): void {
    const r = this.dialRows.get(d.key);
    if (r) this.drawDialRow(r);
    for (const x of this.dialRows.values()) if (x.dial.idle) this.drawIdle(x);
    this.drawDialBar();
  }

  /** Why a slider does nothing now, under its note ("needs Storms on"): it stays in its row and says so. */
  private drawIdle(r: DialRow): void {
    const why = idleWords(r.dial);
    r.why.textContent = why;
    r.why.classList.toggle('hidden', !why);
    r.row.classList.toggle('idle', !!why);
  }

  /** One dial set through its helper's own setter, its row (where it is drawn) and the bar written again, and what the helper said. */
  private setDial(d: Dial, v: number | string): void {
    const set = this.dialSet;
    const from = dialState(set, d);
    let words: string[];
    if (d.kind === 'number') words = typeof v === 'number' ? d.set(v) : [];
    else words = typeof v === 'string' ? d.set(v) : [];
    // A step of the history a moment after it stops moving (a drag's every input is one change).
    this.history()?.changed(d.key, from, dialState(set, d), performance.now());
    this.settleSoon();
    this.drawAfter(d);
    this.status(words.length ? `${d.label}: ${words.join('; ')}` : `${d.label}: ${dialText(d)}`, words.length ? 'warn' : 'ok');
  }

  /** A row as its dial stands now: the slider, the box, the unit, the choice lit, and the ↺ only once it has moved. */
  private drawDialRow(r: DialRow): void {
    const set = this.dialSet;
    const d = r.dial;
    if (d.kind === 'number') {
      const v = d.get();
      if (r.range) r.range.value = String(v);
      if (r.box) r.box.value = dialNumber(d, v);
      if (r.unit) r.unit.textContent = dialUnit(d, v);
    } else {
      const v = d.get();
      for (const b of r.choices) b.classList.toggle('on', b.textContent === v);
    }
    const moved = !!set && dialMoved(set, d);
    r.row.classList.toggle('moved', moved);
    r.reset.classList.toggle('off', !moved);
    r.back.classList.toggle('off', !this.history()?.canBack(d.key));
    this.drawIdle(r);
  }

  /** Every row read again (the console, or the bar's Reset all, may have moved any of them), and "Changed only" listed afresh. */
  private refreshDials(): void {
    if (!this.showingDials) return;
    if (this.onlyMoved) {
      this.drawDials();
      return;
    }
    for (const r of this.dialRows.values()) this.drawDialRow(r);
    this.drawDialBar();
  }

  /** How many dials have moved, and the console line that sets them again. */
  private drawDialBar(): void {
    const set = this.dialSet;
    const moved = set ? allDials(set).filter((d) => dialMoved(set, d)).length : 0;
    this.dialCount.textContent = moved ? `${moved} moved` : 'as shipped';
    this.dialOnly.textContent = moved ? `Changed only (${moved})` : 'Changed only';
    this.dialOnly.classList.toggle('on', this.onlyMoved);
    this.dialLine.value = set ? movedLine(set) : '';
    this.dialLine.placeholder = 'move a slider: the line that sets it again is written here';
    // The clouds' Reset all also takes a kept sky's pin off, so it stands ready while one is pinned, even with nothing moved.
    this.dialResetAll.disabled = !moved && !(set?.helper === 'clouds' && this.keptSkyPin() !== null);
    this.dialCopy.disabled = !moved;
    this.dialPin.disabled = !moved;
    this.dialUndo.disabled = !this.history()?.canBack();
    this.dialRedo.disabled = !this.history()?.canForward();
  }

  private resetAllDials(): void {
    const set = this.dialSet;
    if (!set) return;
    // Its own button is disabled under the pointer by the redraw, and a browser takes the keyboard off it.
    this.panel.focus({ preventScroll: true });
    // One step of every dial it moved, so Ctrl+Z puts them all back as they stood.
    const words: string[] = [];
    const changes: { key: string; from: HistoryState; to: HistoryState }[] = [];
    for (const d of allDials(set)) {
      if (!dialMoved(set, d)) continue;
      const from = dialState(set, d);
      words.push(...resetDial(set, d));
      changes.push({ key: d.key, from, to: dialState(set, d) });
    }
    // The clouds' Reset all takes a kept sky's pin off too, in the same step (his answer of 3 December), so a reload no longer lays it.
    const pin = unpinOnResetAll(this.store.pinned, set.helper);
    if (pin.change) {
      this.store.pinned = pin.list;
      saveStore(this.store);
      this.drawSaved();
      this.drawPin();
      changes.push(pin.change);
    }
    this.history()?.changedTogether(changes, performance.now());
    this.refreshDials();
    const unpinned = pin.change ? '; the kept sky is no longer pinned (Ctrl+Z pins it again)' : '';
    this.status(words.length ? `back as shipped: ${words.join('; ')}${unpinned}` : `every dial back where the game shipped it${unpinned}`, words.length ? 'warn' : 'ok');
  }

  private async copyDials(): Promise<void> {
    const line = this.dialSet ? movedLine(this.dialSet) : '';
    if (!line) return;
    try {
      await navigator.clipboard.writeText(line);
      this.status('copied: paste it to keep these numbers, or into the console to set them again', 'ok');
    } catch {
      this.dialLine.focus();
      this.dialLine.select();
      this.status('the clipboard said no: the line is selected above for Ctrl+C', 'warn');
    }
  }

  /** The console line pinned and ticked to run at start, so the dials are set again after a reload. */
  private pinDials(): void {
    const set = this.dialSet;
    const args = set ? movedArgs(set) : '';
    if (!set || !args) return;
    const rec = { helper: set.helper, on: 'debug' as const, args };
    if (!this.store.pinned.some((p) => sameCall(p, rec))) this.store.pinned = togglePin(this.store.pinned, rec).list;
    this.store.pinned = setAtStart(this.store.pinned, rec, true);
    saveStore(this.store);
    this.drawSaved();
    this.drawPin();
    const others = startCalls(this.store.pinned).filter((p) => p.helper === set.helper && !sameCall(p, rec)).length;
    this.status(`pinned and ticked: it runs once the first world is up after a reload${others ? `; ${others} other ticked pin${others === 1 ? '' : 's'} of ${set.helper} run${others === 1 ? 's' : ''} as well, in the order pinned (▶ beside a pin unticks it)` : ''}`, 'ok');
  }

  private drawCap(): void {
    const code = this.deps.keys()[0] ?? '';
    const cap = keyLabel(code);
    if (this.capEl.textContent !== cap) this.capEl.textContent = cap;
  }

  // ---- the keys ------------------------------------------------------------------------------------

  private panelKey(e: KeyboardEvent): void {
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) this.close(true);
      return;
    }
    // A slider types nothing, so the menu's own key shuts the window from one as from a button.
    const typing = isField(e.target) && (e.target as HTMLInputElement).type !== 'range';
    // Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z) over the sliders, as the planet viewer's; a box being typed in keeps its own undo.
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.code === 'KeyZ' || e.code === 'KeyY') && this.showingDials && !typing) {
      e.preventDefault();
      e.stopPropagation();
      this.undoDials(e.code === 'KeyY' || e.shiftKey === true);
      return;
    }
    // The menu's own key shuts it, except where it would type a character into a box.
    if (!e.repeat && this.deps.keys().includes(e.code) && (!typing || e.key.length !== 1)) {
      e.preventDefault();
      e.stopPropagation();
      this.hide();
      return;
    }
    if (e.target === this.argsEl && (e.code === 'Enter' || e.code === 'NumpadEnter') && !e.shiftKey) {
      e.preventDefault();
      void this.run();
    } else if (e.target === this.findEl && (e.code === 'Enter' || e.code === 'NumpadEnter')) {
      e.preventDefault();
      const best = bestMatch(groupHelpers(this.helpers) as { title: string; entries: Helper[] }[], this.findEl.value);
      if (best) this.pick(best, true);
    } else if (e.target === this.findEl && e.code === 'ArrowDown') {
      e.preventDefault();
      this.listEl.querySelector<HTMLButtonElement>('.dbg-item')?.focus();
    }
    // Nothing pressed in here is the game's.
    e.stopPropagation();
  }

  // ---- the history and the pins --------------------------------------------------------------------

  private current(): CallRecord | null {
    const h = this.selected;
    return h ? { helper: h.name, on: h.on, args: this.argsEl.value } : null;
  }

  private drawPin(): void {
    const rec = this.current();
    const on = !!rec && this.store.pinned.some((p) => sameCall(p, rec));
    this.pinBtn.classList.toggle('on', on);
    this.pinBtn.textContent = on ? '★' : '☆';
    this.pinBtn.title = on ? 'unpin this call' : 'pin this call';
  }

  private pin(): void {
    const rec = this.current();
    if (!rec) return;
    this.store.pinned = togglePin(this.store.pinned, rec).list;
    saveStore(this.store);
    this.drawPin();
    this.drawSaved();
  }

  private drawSaved(): void {
    // A Recent or Pinned line, and its ×, are drawn again by their own click.
    this.keepFocus(() => this.drawSavedNow());
  }

  private drawSavedNow(): void {
    const line = (rec: CallRecord, remove: () => void, list: HTMLElement, tick?: () => void) => {
      const row = el('div', 'dbg-saved');
      const b = el('button', 'dbg-item', callText(rec));
      b.type = 'button';
      b.title = `${rec.on === 'window' ? '' : '__debug.'}${callText(rec)}: click to run it again`;
      b.addEventListener('click', () => this.rerun(rec));
      const x = el('button', 'dbg-x', '×');
      x.type = 'button';
      x.title = 'take it off the list';
      x.addEventListener('click', remove);
      // A pin's own tick: run it again at start, once the first world is up after a reload.
      if (tick) {
        const t = el('button', `dbg-start${rec.atStart ? ' on' : ''}`, rec.atStart ? '▶' : '▷');
        t.type = 'button';
        t.title = rec.atStart ? 'runs at start, once the first world is up after a reload: click to stop' : 'run this at start, once the first world is up after a reload (said on the message line as it runs)';
        t.addEventListener('click', tick);
        row.append(t);
      }
      row.append(b, x);
      list.append(row);
    };
    this.pinsEl.replaceChildren();
    if (!this.store.pinned.length) this.pinsEl.append(el('div', 'dbg-none', '☆ beside Run pins a call; ▷ beside a pin runs it at start'));
    for (const p of this.store.pinned) {
      line(
        p,
        () => {
          this.store.pinned = togglePin(this.store.pinned, p).list;
          saveStore(this.store);
          this.drawSaved();
          this.drawPin();
        },
        this.pinsEl,
        () => {
          this.store.pinned = setAtStart(this.store.pinned, p, !p.atStart);
          saveStore(this.store);
          this.drawSaved();
        },
      );
    }
    this.recentEl.replaceChildren();
    if (!this.store.history.length) this.recentEl.append(el('div', 'dbg-none', 'nothing run yet'));
    for (const h of this.store.history.slice(0, 12)) {
      line(h, () => {
        this.store.history = this.store.history.filter((x) => x !== h);
        saveStore(this.store);
        this.drawSaved();
      }, this.recentEl);
    }
  }

  /**
   * A kept call again, in one click: picked, filled and run. Not while another is being waited on:
   * picking it would put its name and arguments over a call that then never runs, and the answer of
   * the one still waited on would land under them.
   */
  private rerun(rec: CallRecord): void {
    if (this.busy) {
      this.refuseWhileBusy();
      return;
    }
    const h = this.find(rec.helper, rec.on);
    if (!h) {
      this.status(`${callText(rec)}: there is no ${rec.helper} on ${rec.on === 'window' ? 'the window' : '__debug'} now`, 'bad');
      return;
    }
    this.pick(h, false, rec.args);
    void this.run();
  }

  // ---- running a call ------------------------------------------------------------------------------

  private status(text: string, tone: '' | 'ok' | 'bad' | 'warn'): void {
    this.statusEl.textContent = text;
    this.statusEl.className = `dbg-status${tone ? ` ${tone}` : ''}`;
  }

  /** The line while a call is waited on: what, for how long, and anything asked of it meanwhile. */
  private writeWaiting(): void {
    const s = (performance.now() - this.startedAt) / 1000;
    this.status(`${this.runningCall} … waiting ${s.toFixed(0)} s; ${this.waitNote || 'the game runs on meanwhile'}`, this.waitNote ? 'warn' : '');
  }

  /** A second run asked for while one is waited on: said on the waiting line, which keeps saying it. */
  private refuseWhileBusy(): void {
    this.waitNote = 'it is still being waited on: let it finish, or Stop waiting, before running another';
    this.writeWaiting();
  }

  private setBusy(on: boolean): void {
    // The Run button is disabled, and the Stop button hidden, under the pointer that pressed it, and
    // a browser takes the keyboard off a control that can no longer be pressed and onto the page's
    // body: it is moved to the window first.
    const a = document.activeElement;
    if ((on && a === this.runBtn) || (!on && a === this.stopBtn)) this.panel.focus({ preventScroll: true });
    this.busy = on;
    this.runBtn.disabled = on;
    this.runBtn.textContent = on ? 'Running…' : 'Run';
    this.stopBtn.classList.add('hidden');
  }

  /**
   * Call the picked helper with what is in the box. The arguments are read first and a mistake in
   * them is said in words; a promise is waited on with a way to stop waiting, the console is listened
   * to for exactly as long as that takes and put back in a `finally`, and the answer is drawn once.
   */
  async run(): Promise<void> {
    const h = this.selected;
    if (!h) return;
    if (this.busy) {
      this.refuseWhileBusy();
      return;
    }
    const text = this.argsEl.value;
    const call = `${h.on === 'window' ? '' : '__debug.'}${h.name}(${text.trim()})`;
    const parsed = evaluateArgs(text);
    if (!parsed.ok) {
      this.last = { call, ms: 0, outcome: 'refused' };
      this.status(`${call}: ${parsed.error}`, 'bad');
      return;
    }
    const { fn, self } = this.lookup(h);
    if (typeof fn !== 'function') {
      this.last = { call, ms: 0, outcome: 'refused' };
      this.status(`${call}: there is no ${h.name} there now`, 'bad');
      return;
    }
    this.store.history = pushHistory(this.store.history, { helper: h.name, on: h.on, args: text }, Date.now());
    saveStore(this.store);
    this.drawSaved();
    this.runs++;
    this.setBusy(true);
    this.runningCall = call;
    this.waitNote = '';
    // The last answer's tree may hold the keyboard (a fold that was clicked open).
    this.keepFocus(() => {
      this.outEl.replaceChildren();
      this.linesEl.replaceChildren();
    });
    this.pending = [];
    this.written = 0;
    this.dropped = 0;
    this.hasValue = false;
    this.value = undefined;
    this.status(`${call} …`, '');
    let heard = 0;
    const stopListening = captureConsole(console as unknown as ConsoleLike, (line) => {
      if (heard++ < DEBUG_MENU_TUNE.consoleMax) this.pending.push(line);
      else this.dropped++;
    });
    this.startedAt = performance.now();
    let outcome: LastCall['outcome'] = 'ok';
    let value: unknown;
    try {
      const out = (fn as (...a: unknown[]) => unknown).apply(self, parsed.args);
      if (isThenable(out)) {
        // Waited on with a way out: the button settles the wait, never the call. Both ends are
        // handled, so a call that fails after nobody is waiting any more is not an unhandled one.
        this.stopBtn.classList.remove('hidden');
        this.flushSoon();
        const settled = Promise.resolve(out).then(
          (v) => ({ v }),
          (err: unknown) => ({ err }),
        );
        const stopped = new Promise<typeof STOPPED>((resolve) => {
          this.stopWaiting = () => resolve(STOPPED);
        });
        const r = await Promise.race([settled, stopped]);
        if (r === STOPPED) outcome = 'stopped';
        else if ('err' in r) {
          outcome = 'threw';
          value = r.err;
        } else value = r.v;
      } else value = out;
    } catch (err) {
      outcome = 'threw';
      value = err;
    } finally {
      stopListening();
      this.stopWaiting = null;
      if (this.flushTimer) window.clearTimeout(this.flushTimer);
      this.flushTimer = 0;
      this.runningCall = '';
      this.waitNote = '';
      this.setBusy(false);
    }
    const ms = performance.now() - this.startedAt;
    this.last = { call, ms: Math.round(ms), outcome };
    this.flushLines();
    const took = ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
    if (outcome === 'stopped') {
      this.status(`${call}: stopped waiting after ${took}; the call itself runs on`, 'warn');
      return;
    }
    this.value = value;
    this.hasValue = true;
    this.status(`${call} · ${took}${outcome === 'threw' ? ' · threw' : ''}`, outcome === 'threw' ? 'bad' : 'ok');
    this.keepFocus(() => this.drawValue(value));
  }

  /** While a call is waited on: the clock and the lines, written a couple of times a second and no more. */
  private flushSoon(): void {
    this.flushTimer = window.setTimeout(() => {
      this.flushTimer = 0;
      if (!this.busy) return;
      this.writeWaiting();
      this.flushLines();
      this.flushSoon();
    }, DEBUG_MENU_TUNE.flushMs);
  }

  private flushLines(): void {
    if (this.pending.length) {
      const frag = document.createDocumentFragment();
      // A table, or a report of several lines, keeps its columns and scrolls sideways; a line of prose wraps.
      for (const line of this.pending) frag.append(el('div', `dbg-line l-${line.level}${keepsColumns(line.level, line.text) ? ' l-fixed' : ''}`, line.text));
      this.linesEl.append(frag);
      this.written += this.pending.length;
      this.pending = [];
    }
    const any = this.written > 0;
    this.linesHead.classList.toggle('hidden', !any);
    this.linesEl.classList.toggle('hidden', !any);
    if (any) this.linesHead.textContent = `printed while it ran: ${this.written} line${this.written === 1 ? '' : 's'}${this.dropped ? `, and ${this.dropped} more not kept` : ''}`;
  }

  /** The answer: a string as the text it is, anything else as a tree folded where it is large. */
  private drawValue(v: unknown): void {
    this.outEl.replaceChildren();
    if (typeof v === 'string') {
      this.outEl.append(el('pre', keepsColumns('log', v) ? 'dbg-fixed' : '', v.length > 200000 ? `${v.slice(0, 200000)}\n… (${v.length.toLocaleString('en')} characters)` : v));
      return;
    }
    if (v === undefined) {
      this.outEl.append(el('div', 'dbg-row t-nil', 'undefined (it answers nothing)'));
      return;
    }
    this.drawNode(describeValue(v), null, this.outEl);
  }

  private drawNode(node: ViewNode, key: string | null, into: HTMLElement): void {
    if (node.kind === 'leaf') {
      const row = el('div', 'dbg-row');
      if (key !== null) row.append(el('span', 'dbg-k', key), document.createTextNode(': '));
      row.append(el('span', `t-${node.tone}`, node.text));
      into.append(row);
      return;
    }
    const d = el('details', 'dbg-br');
    const s = el('summary');
    if (key !== null) s.append(el('span', 'dbg-k', key), document.createTextNode(': '));
    s.append(el('span', node.error ? 'dbg-l t-error' : 'dbg-l', node.label));
    if (node.preview) s.append(document.createTextNode(' '), el('span', 'dbg-p', node.preview));
    const kids = el('div', 'dbg-kids');
    d.append(s, kids);
    // A branch is written out only when it is first opened: a folded one costs nothing.
    let filled = false;
    const fill = () => {
      if (filled) return;
      filled = true;
      for (const e of node.entries()) this.drawNode(e.node, e.key, kids);
      if (!node.count) kids.append(el('div', 'dbg-row t-nil', 'empty'));
    };
    if (node.open) {
      d.open = true;
      fill();
    }
    d.addEventListener('toggle', () => {
      if (d.open) fill();
    });
    into.append(d);
  }

  private async copy(): Promise<void> {
    if (!this.hasValue) {
      this.status('nothing to copy yet: run something first', 'warn');
      return;
    }
    const text = typeof this.value === 'string' ? this.value : toJsonText(this.value);
    try {
      await navigator.clipboard.writeText(text);
      this.status(`copied, ${text.length.toLocaleString('en')} characters of JSON`, 'ok');
    } catch {
      // No clipboard (a page that is not focused, or a browser that says no): the text is put in
      // the answer's place, selected, for a Ctrl+C.
      this.keepFocus(() => this.outEl.replaceChildren(el('pre', keepsColumns('log', text) ? 'dbg-fixed' : '', text)));
      const range = document.createRange();
      range.selectNodeContents(this.outEl);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      this.status('the clipboard said no: the JSON is selected below for Ctrl+C', 'warn');
    }
  }

  // ---- the pins run at start -----------------------------------------------------------------------

  /** What the last run at start came to, call by call, for the console report; null before one has run. */
  private startRan: string[] | null = null;

  /**
   * Every pin ticked to run at start (`startCalls`), in the order pinned, once the first world is up after
   * a reload: each waited on before the next, for at most `DEBUG_MENU_TUNE.startWaitMs`, a call that throws
   * or names a helper that is no longer there said in words and stepped over, and the whole said on the
   * message line by `say` -- so a knob put back at start, god mode or a server's day among them, is never
   * put back silently. Nothing here runs in a frame; the menu need not be open. Answers what ran.
   */
  async runAtStart(say: (line: string) => void): Promise<string[]> {
    const calls = startCalls(this.store.pinned);
    if (!calls.length) {
      this.startRan = [];
      return [];
    }
    const done: string[] = [];
    for (const rec of calls) {
      const text = `${rec.on === 'window' ? '' : '__debug.'}${callText(rec)}`;
      const { fn, self } = this.lookup({ name: rec.helper, on: rec.on, haystack: '', doc: undefined });
      if (typeof fn !== 'function') {
        done.push(`${text}: there is no ${rec.helper} now`);
        continue;
      }
      const parsed = evaluateArgs(rec.args);
      if (!parsed.ok) {
        done.push(`${text}: ${parsed.error}`);
        continue;
      }
      try {
        const out = (fn as (...a: unknown[]) => unknown).apply(self, parsed.args);
        if (isThenable(out)) {
          let timer = 0;
          const late = new Promise<void>((resolve) => {
            timer = window.setTimeout(resolve, DEBUG_MENU_TUNE.startWaitMs);
          });
          // Both ends handled, so a call that fails after nobody is waiting is not an unhandled one.
          await Promise.race([Promise.resolve(out).then(() => undefined, () => undefined), late]);
          window.clearTimeout(timer);
        }
        done.push(text);
      } catch (err) {
        done.push(`${text} threw: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    this.startRan = done;
    say(`the debug menu ran at start: ${done.join('; ')}`);
    return done;
  }

  // ---- the console's own handle --------------------------------------------------------------------

  /**
   * `__debug.debugMenu({ … })`: open or shut it, pick a helper, fill the box, and run it, which is how
   * a tab with no keyboard works the menu. A run is waited on before the answer comes back. `pin` pins
   * the call in the box (or unpins it with false), `atStart` ticks that pin to run at start (or clears
   * the tick), and `start` runs every ticked pin now, as a reload would once its first world is up.
   */
  async drive(o: { open?: boolean; pick?: string; args?: string; run?: boolean; pin?: boolean; atStart?: boolean; start?: boolean; mode?: 'sliders' | 'console' | 'list'; dial?: { key: string; value: number | string }; resetDials?: boolean; pinDials?: boolean; page?: { group: string; page: string[] }; undo?: boolean; redo?: boolean; back?: string; reset?: string; find?: string; changed?: boolean; show?: string } = {}, say: (line: string) => void = () => {}): Promise<void> {
    // The list and the README as they stand, so the report that follows is the whole of it.
    this.readHelpers();
    await this.loadDocs();
    if (this.open) this.drawList();
    if (o.open === true) this.show();
    if (o.open === false) this.hide();
    if (typeof o.pick === 'string') {
      const want = o.pick.replace(/^window\./, '');
      const h = this.find(want, want.startsWith('__') ? 'window' : 'debug');
      if (h) this.pick(h, false, o.args);
      else this.status(`there is no ${o.pick} to pick`, 'bad');
    } else if (typeof o.args === 'string') {
      this.argsEl.value = o.args;
      this.drawPin();
    }
    const rec = this.current();
    if (typeof o.pin === 'boolean' && rec) {
      const pinned = this.store.pinned.some((p) => sameCall(p, rec));
      if (pinned !== o.pin) this.store.pinned = togglePin(this.store.pinned, rec).list;
    }
    if (typeof o.atStart === 'boolean' && rec) this.store.pinned = setAtStart(this.store.pinned, rec, o.atStart);
    if (typeof o.pin === 'boolean' || typeof o.atStart === 'boolean') {
      saveStore(this.store);
      this.drawPin();
      this.drawSaved();
    }
    if (o.mode === 'sliders' || o.mode === 'console' || o.mode === 'list') {
      this.viewMode = o.mode;
      if (this.selected) this.drawSelected();
    }
    // Something typed in the find box, and "Changed only" pressed or let go.
    if (typeof o.find === 'string' || typeof o.changed === 'boolean') {
      if (typeof o.find === 'string') this.dialFind.value = o.find;
      if (typeof o.changed === 'boolean') this.onlyMoved = o.changed;
      if (this.showingDials) this.drawDials();
    }
    // A slider shown on its shelf, as pressing where a found one lives does.
    if (o.show && this.dialSet && this.showingDials) {
      const f = placedDials(this.shelvesOf(this.dialSet)).find((x) => x.dial.key === o.show);
      if (f) this.showDial(this.dialSet, f);
      else this.status(`no slider called ${o.show} here`, 'bad');
    }
    // A dial moved as its slider or its box would move it, whichever shelf and page it stands on.
    if (o.dial) {
      const d = this.showingDials ? this.dialByKey(o.dial.key) : null;
      if (d) this.setDial(d, d.kind === 'number' ? snapDial(Number(o.dial.value), d.min, d.max, d.step) : String(o.dial.value));
      else this.status(this.showingDials ? `no dial called ${o.dial.key} here` : 'pick a helper with dials, with its sliders shown, first', 'bad');
    }
    // A page picked as its buttons would pick it; a slider's ↶ and ↺; Ctrl+Z and Ctrl+Y.
    if (o.page && this.dialSet) {
      if (this.turnTo(this.dialSet, o.page.group, o.page.page)) {
        if (this.showingDials) this.drawDials();
      } else this.status(`nothing called ${o.page.group} shown a page at a time`, 'bad');
    }
    if (o.back) this.backDial(o.back);
    if (o.reset) {
      const d = this.showingDials ? this.dialByKey(o.reset) : null;
      if (d) this.resetRow(d);
      else this.status(`no slider called ${o.reset} here`, 'bad');
    }
    if (o.undo) this.undoDials(false);
    if (o.redo) this.undoDials(true);
    if (o.resetDials) this.resetAllDials();
    if (o.pinDials) this.pinDials();
    if (o.run) await this.run();
    if (o.start) await this.runAtStart(say);
  }

  /** What the menu holds, for `__debug.debugMenu()`. */
  report(): Record<string, unknown> {
    const groups = groupHelpers(this.helpers);
    const debugNames = new Set(this.helpers.filter((h) => h.on === 'debug').map((h) => h.name));
    const stale = this.rows ? [...this.docs.values()].filter((d) => d.on === 'debug' && !debugNames.has(d.helper)).map((d) => d.helper) : null;
    const ds = this.dialSet;
    return {
      open: this.open,
      readme: this.rows ? { rows: this.rows.length, helpers: this.docs.size, error: this.docsError || null } : 'not read yet: it is read the first time the window opens',
      helpers: this.helpers.length,
      groups: groups.map((g) => `${g.title} (${g.entries.length})`),
      other: groups.find((g) => g.title === OTHER_GROUP)?.entries.map((h) => h.name) ?? [],
      undocumented: this.rows ? this.helpers.filter((h) => !h.doc).map((h) => h.name) : null,
      stale,
      picked: this.selected ? this.selected.name : null,
      args: this.argsEl.value,
      busy: this.busy,
      runs: this.runs,
      last: this.last,
      shown: this.hasValue ? (typeof this.value === 'object' && this.value !== null ? 'an object, drawn as a tree' : typeof this.value) : null,
      lines: this.written,
      pinned: this.store.pinned.map(callText),
      atStart: startCalls(this.store.pinned).map(callText),
      ranAtStart: this.startRan,
      dials: ds
        ? {
            helper: ds.helper,
            shown: this.modeNow,
            count: allDials(ds).length,
            moved: allDials(ds)
              .filter((d) => dialMoved(ds, d))
              .map((d) => `${d.key} ${dialText(d)}`),
            line: movedLine(ds) || null,
            // The history of these sliders (the window's, in memory): steps to undo and to redo.
            undo: this.histories.get(ds.helper)?.undone.length ?? 0,
            redo: this.histories.get(ds.helper)?.redone.length ?? 0,
            pages: Object.fromEntries(this.shelvesOf(ds).flatMap((s) => s.parts.flatMap((p) => p.sections.filter((x) => x.pages.some((f) => f.choices.length > 1)).map((x) => [x.id, this.pageOf(ds, x)])))),
            // The keys drawn now, and how many the find box or "Changed only" found (null: the shelves are shown).
            drawn: [...this.dialRows.keys()],
            found: this.found,
          }
        : null,
      keptSky: this.keptSkyPin() !== null,
      list: this.listSource ? { label: this.listSource.label, shown: this.modeNow === 'list', rows: this.listView.childElementCount } : null,
      recent: this.store.history.slice(0, 10).map(callText),
      key: keyLabel(this.deps.keys()[0] ?? ''),
    };
  }

  // ---- a sky kept from the cloud lab ---------------------------------------------------------------

  /**
   * The kept sky pinned now, as this window's own store has it (`cloudKeep.ts`): the cloud lab reads this, so its Pin and the
   * Pinned list here are one thing. Null when none is.
   */
  keptSkyPin(): string | null {
    return keptPinOf(this.store.pinned)?.args ?? null;
  }

  /**
   * The cloud lab's Pin: its kept sky pinned and ticked to run at start in place of any kept sky pinned before (`args`), or none
   * pinned (null). Saved and drawn at once; answers what happened, in words.
   */
  pinKeptSky(args: string | null): string {
    const r = pinKeptSky(this.store.pinned, args);
    this.store.pinned = r.list;
    saveStore(this.store);
    this.drawSaved();
    this.drawPin();
    return r.words;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    document.removeEventListener('pointerlockchange', this.onLock);
    this.panel.removeEventListener('keydown', this.onPanelKey);
    this.stopHearingKeys();
    this.stopWaiting?.();
    this.root.remove();
  }
}
