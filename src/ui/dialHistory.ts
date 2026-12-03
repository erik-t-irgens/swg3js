// The undo and redo of a panel's sliders (the cloud lab's and the debug menu's), as the planet viewer keeps its own (`viewer/app.js`'s
// `hist`): every change becomes one step a moment after it stops moving (a slider's drag, a run of arrow keys, a number typed), so
// Ctrl+Z undoes what he moved in the order he moved it and Ctrl+Y does it again; and beside each slider ↶ steps that slider alone back
// through its own earlier values. A reset is a step of its own at once, and a reset of everything (Defaults, Reset all) one step.
//
// The history is the panel's and lives in memory: nothing here is saved, so a reload starts clean. It keeps states, never applies
// them: the panel reads a setting's state before and after a change (`dialState` for a dial) and puts a step's state back itself
// (`putDialState`), so a dial that shows one number and keeps another (a cloud type's sheet: a situation's slider shows the base
// plus the change and keeps the change) is stepped through what it keeps.
//
// Pure: no DOM, no clock of its own (every call is handed `now` in milliseconds), so a node test drives it as the panels do.

/** A setting's state as the history keeps it: its number or word, and whether it stands off its start. */
export interface HistoryState {
  v: number | string;
  on: boolean;
}

/** One setting changed: from what to what. */
export interface HistoryChange {
  key: string;
  from: HistoryState;
  to: HistoryState;
}

/** A step: the settings it changed (one, or many for a reset of everything), each once. */
export type HistoryStep = HistoryChange[];

export const DIAL_HISTORY_TUNE = {
  /** Milliseconds a change must stand still before it is a step: the planet viewer's 350, a drag's end or a pause in the keys. */
  settleMs: 350,
  /** Steps kept; the oldest go first (the viewer keeps 100; a slider's steps are small). */
  most: 200,
};

export function sameState(a: HistoryState, b: HistoryState): boolean {
  return a.v === b.v && a.on === b.on;
}

function copyState(s: HistoryState): HistoryState {
  return { v: s.v, on: s.on };
}

export class DialHistory {
  /** Oldest first; the last is what Ctrl+Z takes back. */
  readonly undone: HistoryStep[] = [];
  /** What was taken back, the last the next Ctrl+Y does again. */
  readonly redone: HistoryStep[] = [];
  /** The change still moving: its first `from`, its latest `to`, and when it last moved. */
  private open: { change: HistoryChange; last: number } | null = null;

  /**
   * One setting changed at `now`: `from` its state before this change, `to` after it. A run of changes to one setting with no pause
   * of `settleMs` between them is one step, from the run's first state to its last; a change to another setting settles the one still
   * moving first, so the steps stand in the order he moved them.
   */
  changed(key: string, from: HistoryState, to: HistoryState, now: number): void {
    const o = this.open;
    if (o && (o.change.key !== key || now - o.last >= DIAL_HISTORY_TUNE.settleMs)) this.settle(now, true);
    if (this.open) {
      this.open.change.to = copyState(to);
      this.open.last = now;
      return;
    }
    this.open = { change: { key, from: copyState(from), to: copyState(to) }, last: now };
  }

  /** Several settings changed at once (a reset of everything, a preset): one step of every one that moved. */
  changedTogether(changes: readonly HistoryChange[], now: number): boolean {
    this.settle(now, true);
    const step = changes.filter((c) => !sameState(c.from, c.to)).map((c) => ({ key: c.key, from: copyState(c.from), to: copyState(c.to) }));
    if (!step.length) return false;
    this.push(step);
    return true;
  }

  /** A change of one setting that is a step at once (its ↺). */
  changedNow(key: string, from: HistoryState, to: HistoryState, now: number): boolean {
    this.settle(now, true);
    if (sameState(from, to)) return false;
    this.push([{ key, from: copyState(from), to: copyState(to) }]);
    return true;
  }

  /**
   * The change still moving made a step once it has stood still `settleMs` (or at once, `force`): a change that came back to where
   * it started is no step. Answers whether a step was made.
   */
  settle(now: number, force = false): boolean {
    const o = this.open;
    if (!o) return false;
    if (!force && now - o.last < DIAL_HISTORY_TUNE.settleMs) return false;
    this.open = null;
    if (sameState(o.change.from, o.change.to)) return false;
    this.push([o.change]);
    return true;
  }

  /** Whether a change is still moving (its step not yet made). */
  get moving(): boolean {
    return this.open !== null;
  }

  private push(step: HistoryStep): void {
    this.undone.push(step);
    if (this.undone.length > DIAL_HISTORY_TUNE.most) this.undone.shift();
    this.redone.length = 0;
  }

  /** Ctrl+Z: the last step taken back (the panel puts each of its settings to `from`); null with nothing to undo. */
  back(now: number): HistoryStep | null {
    this.settle(now, true);
    const s = this.undone.pop();
    if (!s) return null;
    this.redone.push(s);
    return s;
  }

  /** Ctrl+Y: the last step taken back done again (the panel puts each of its settings to `to`); null with nothing to redo. */
  forward(now: number): HistoryStep | null {
    this.settle(now, true);
    const s = this.redone.pop();
    if (!s) return null;
    this.undone.push(s);
    return s;
  }

  /**
   * ↶ beside one setting: its own last change taken back, wherever it stands among the others' (out of a step of several, that
   * setting's part alone), and kept for Ctrl+Y. Each setting's changes run one into the next, so taking a setting's last one out
   * leaves every step before it true. Null when that setting has nothing to undo.
   */
  backKey(key: string, now: number): HistoryChange | null {
    this.settle(now, true);
    for (let i = this.undone.length - 1; i >= 0; i--) {
      const step = this.undone[i];
      const j = step.findIndex((c) => c.key === key);
      if (j < 0) continue;
      const c = step[j];
      if (step.length === 1) this.undone.splice(i, 1);
      else this.undone[i] = step.filter((_, k) => k !== j);
      this.redone.push([c]);
      return c;
    }
    return null;
  }

  /** Whether Ctrl+Z (no key) or that setting's ↶ (a key) has anything to take back, a change still moving included. */
  canBack(key?: string): boolean {
    if (this.open && (key === undefined || this.open.change.key === key) && !sameState(this.open.change.from, this.open.change.to)) return true;
    if (key === undefined) return this.undone.length > 0;
    return this.undone.some((s) => s.some((c) => c.key === key));
  }

  /** Whether Ctrl+Y has anything to do again (nothing while a change is still moving: it would clear it). */
  canForward(): boolean {
    return this.redone.length > 0 && this.open === null;
  }

  /** Everything forgotten (a panel made afresh). */
  clear(): void {
    this.undone.length = 0;
    this.redone.length = 0;
    this.open = null;
  }
}
