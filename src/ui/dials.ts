// Dials: the numbers of feel -- how high a jump goes, how hard a pull, how sudden is too sudden -- as sliders
// in the debug menu. The owner decides those by hand (his words, 2026-10-17: "the 'feel' of driving over
// things, or what is 'too sudden' of a hill steepness change should be something I decide"), so each one is
// a live knob with a range, a step and a line of words, set through the very function its console helper
// sets it through, so a slider and a typed line can never mean two different things.
//
// A set of dials belongs to one helper (`race`, `engines`, `npcShips`) and is shown when that helper is picked. Nothing a
// dial sets is kept by itself, as with every knob: what has moved can be copied out as that helper's own
// console line, or pinned to run at start, which is the menu's one way of keeping a knob across a reload.
//
// Pure: no DOM and nothing of the game's, so a node test runs every piece of it as the menu does.

/** What any dial may carry beside its name, note and range. */
interface DialMarks {
  /** Where it stands on its set's shelves: a section's id (`DialSet.shelves`, arranged by `dialShelves.ts`). */
  place?: string;
  /** Also a setting for players: its name on the Graphics page (`qualityStarts.ts` says it as the slider joins; no slider's row does). */
  players?: string;
  /**
   * Its start now, where that is no constant of the set's (a cloud type's reads a start all types share, a world's layer its world's own):
   * in place of the set's shipped value (`dialStart`). Undefined where it has none to say.
   */
  start?(): number | string | undefined;
  /** Where that start comes from, said after it ("by the Quality setting, High now"); absent where it is the game's own. */
  startFrom?(): string;
  /** Why it moves nothing just now, in a few words ("needs Storms on"), or null while it does something. */
  idle?(): string | null;
}

/** A number moved by a slider. */
export interface NumberDial extends DialMarks {
  kind: 'number';
  /**
   * Where it is written in the helper's own argument, as a path: `tune.looseFall` is
   * `race({ tune: { looseFall } })`, `base.podracer.maxTurn` is `race({ base: { podracer: { maxTurn } } })`.
   */
  key: string;
  /** Its name on the slider, in words. */
  label: string;
  /** What moving it does, in a line (the slider's tooltip, and the row under it). */
  note: string;
  min: number;
  max: number;
  step: number;
  /** The unit shown after the value: 'm/s²', 's', 'km/h', '' for a share. */
  unit: string;
  /** Its value now. */
  get(): number;
  /** Set it, as its helper would; words for anything held or refused. */
  set(v: number): string[];
  /** The value said another way, after its unit (a speed in m/s said in km/h as well). */
  text?(v: number): string;
  /**
   * A dial whose slider shows a number worked from what it keeps (a cloud type's sheet: a situation's slider shows the base plus
   * the change and keeps the change): what it keeps, whether it stands off its start and how it goes back there, in place of its
   * shown value and the set's shipped one. Absent, the dial keeps what it shows and its start is where it shipped.
   */
  hold?: DialHold;
  /** Its choice of each of its group's facets (`DialGroup.facets`), in their order: the page it is drawn on. */
  page?: readonly string[];
  /** `false`: never written into the copied line (a mark of what stands, not a number to set again). */
  line?: false;
}

/** What a dial keeps where it shows something else (`NumberDial.hold`). */
export interface DialHold {
  /** The number it keeps: the line writes it and the undo history steps through it. */
  value(): number;
  /** Keep that number again (the history's undo and redo); words for anything held or refused. */
  put(v: number): string[];
  /** Whether it stands off its start. */
  moved(): boolean;
  /** Back to its start (its ↺, Reset all). */
  clear(): string[];
}

/** One of a few words, chosen from a row of buttons. */
export interface ChoiceDial extends DialMarks {
  kind: 'choice';
  key: string;
  label: string;
  note: string;
  choices: readonly string[];
  get(): string;
  set(v: string): string[];
  page?: readonly string[];
  line?: false;
  /** Whether it stands off a start of its own and how it goes back there, in place of the set's shipped word (a cloud layer's type). */
  hold?: ChoiceHold;
}

/** What a choice keeps where its word is only a mark (`ChoiceDial.hold`). */
export interface ChoiceHold {
  moved(): boolean;
  clear(): string[];
  /**
   * What it keeps, where the word it shows cannot be set back by itself (the clouds' "The sky": a kept or changed stack, which only
   * the lab or a layer's own sliders make): the undo history steps through this (`dialState`) and puts it back with `put`, so Ctrl+Z
   * after Reset all lays the very stack again. Absent, the history keeps the word and sets it back through `set`.
   */
  value?(): string;
  /** Keep that again (an undo, a redo); words for anything held or refused. */
  put?(v: string): string[];
}

export type Dial = NumberDial | ChoiceDial;

/**
 * A way a group is shown a page at a time (a cloud type's sheets: which type, which situation): its choices as a row of buttons.
 * Every dial of the group stays in it (moved, reset, copied and undone as any other); only what is drawn is the page picked.
 */
export interface DialFacet {
  label: string;
  choices: readonly { id: string; label: string; note?: string }[];
  /**
   * Its first choice stands alone (a cloud type's Base): the others are shown only while they hold a change, and the rest are brought up
   * by a button with these words ("add for an hour or a weather").
   */
  add?: string;
}

export interface DialGroup {
  title: string;
  /** A line under the group's title: what the group is for, or what moves with it. */
  note?: string;
  dials: Dial[];
  /** Shown a page at a time: one choice of each facet picks the page (each dial's `page`). */
  facets?: readonly DialFacet[];
  /** Lines drawn over a page's dials (what a situation does, and why a dial is not in it). */
  pageNotes?(page: readonly string[]): string[];
}

/** Whether a dial is on a page of its group (a dial with no page is on every page; no page asked, every dial). */
export function onPage(d: Dial, page: readonly string[] | null): boolean {
  if (!page || !d.page) return true;
  for (let i = 0; i < page.length && i < d.page.length; i++) if (d.page[i] !== page[i]) return false;
  return true;
}

/** Every dial of one helper, in its groups, with the shipped value of each (what Reset puts back). */
export interface DialSet {
  /** The helper they belong to (`race`), on `__debug`. */
  helper: string;
  groups: DialGroup[];
  /** The value each dial had when the game started, by key: what a reset puts back and what "moved" is measured from. */
  shipped: ReadonlyMap<string, number | string>;
  /**
   * The shelves its dials are shown on, in the order they are read (`dialShelves.ts` arranges the dials by each one's `place`). The groups
   * above stay the set's own: every key, reset, line and undo goes by them. Absent, the groups are shown as they are.
   */
  shelves?: readonly DialShelf[];
}

/** One heading's sliders on a shelf's part: the dials whose `place` is its id. */
export interface DialSection {
  id: string;
  /** Its heading, where the part has more than one. */
  title?: string;
  note?: string;
  /** The keys that stand first, in the order a person tunes them; the rest follow in the set's own order. */
  order?: readonly string[];
}

/** A part of a shelf: a heading that folds, or a tab. */
export interface DialPart {
  id: string;
  title: string;
  note?: string;
  /** Folded shut until it is opened. */
  shut?: true;
  sections: readonly DialSection[];
}

/** A shelf: how near at hand its sliders stand. */
export interface DialShelf {
  id: string;
  title: string;
  note: string;
  shut?: true;
  parts: readonly DialPart[];
}

/** The decimals a step is shown and kept to: 0.05 has two, 5 has none. */
export function stepDecimals(step: number): number {
  if (!(step > 0) || !Number.isFinite(step)) return 0;
  const s = String(step);
  const e = /e-(\d+)$/.exec(s);
  if (e) return Number(e[1]);
  const dot = s.indexOf('.');
  return dot < 0 ? 0 : s.length - dot - 1;
}

/**
 * A slider's value held to its range and on its step, counted from its least, and cut to the step's own
 * decimals so a slider at 0.15 never writes 0.15000000000000002.
 */
export function snapDial(v: number, min: number, max: number, step: number): number {
  if (!Number.isFinite(v)) return min;
  const held = Math.min(max, Math.max(min, v));
  if (!(step > 0)) return held;
  const n = Math.round((held - min) / step);
  const snapped = Math.min(max, min + n * step);
  return Number(snapped.toFixed(stepDecimals(step)));
}

/**
 * A number dial's value as its box shows it: to its step's decimals, or as it is when a value typed into the box
 * has more of them, so the box never shows a number other than the one that was set.
 */
export function dialNumber(d: NumberDial, v: number): string {
  const s = v.toFixed(stepDecimals(d.step));
  return Number(s) === v ? s : String(Number(v.toFixed(6)));
}

/** What stands after a number dial's box: its unit, and the value said another way where it has one. */
export function dialUnit(d: NumberDial, v: number): string {
  const said = d.text ? d.text(v) : '';
  return d.unit && said ? `${d.unit} · ${said}` : said || d.unit;
}

/** A dial's value now as one line: `20 m/s²`, `45 m/s · 162 km/h`, `loose`. */
export function dialText(d: Dial): string {
  if (d.kind === 'choice') return d.get();
  const v = d.get();
  const u = dialUnit(d, v);
  return u ? `${dialNumber(d, v)} ${u}` : dialNumber(d, v);
}

/** Every dial of a set, in order. */
export function allDials(set: DialSet): Dial[] {
  return set.groups.flatMap((g) => g.dials);
}

/** Where a dial starts: its own say where its start is no constant, else what the set shipped. Every reader of a start asks here. */
export function dialStart(set: DialSet, d: Dial): number | string | undefined {
  return d.start ? d.start() : set.shipped.get(d.key);
}

/** Whether a dial stands somewhere other than where it starts (to the step's own decimals; a held dial says itself). */
export function dialMoved(set: DialSet, d: Dial): boolean {
  if (d.hold) return d.hold.moved();
  const was = dialStart(set, d);
  // (A button that only does something, as "Add a layer", has no start to stand away from.)
  if (d.kind === 'choice') return was !== undefined && was !== d.get();
  if (typeof was !== 'number') return false;
  const k = 10 ** (stepDecimals(d.step) + 2);
  return Math.round(was * k) !== Math.round(d.get() * k);
}

/** The value each dial of a set has now, by key: taken once at start, it is the set's `shipped`. */
export function readDials(groups: readonly DialGroup[]): Map<string, number | string> {
  const out = new Map<string, number | string>();
  for (const g of groups) for (const d of g.dials) out.set(d.key, d.get());
  return out;
}

/** One dial back where it starts (a held dial clears itself); words for anything its helper said. */
export function resetDial(set: DialSet, d: Dial): string[] {
  if (d.hold) return d.hold.clear();
  const was = dialStart(set, d);
  if (d.kind === 'choice' && typeof was === 'string') return d.set(was);
  if (d.kind === 'number' && typeof was === 'number') return d.set(was);
  return [];
}

/** Put every dial back where the game shipped it; words for anything its helper said. */
export function resetDials(set: DialSet): string[] {
  const words: string[] = [];
  for (const d of allDials(set)) {
    if (!dialMoved(set, d)) continue;
    words.push(...resetDial(set, d));
  }
  return words;
}

/**
 * What a dial stands at, as the undo history keeps it (`dialHistory.ts`): the number or word it keeps (a held dial's own, not its
 * slider's) and whether it stands off its start.
 */
export interface DialState {
  v: number | string;
  on: boolean;
}

export function dialState(set: DialSet | null, d: Dial): DialState {
  const v = d.kind === 'number' && d.hold ? d.hold.value() : d.kind === 'choice' && d.hold?.value ? d.hold.value() : d.get();
  return { v, on: set ? dialMoved(set, d) : true };
}

/**
 * A dial put back as a state had it (an undo, a redo): a held dial kept again or cleared (a choice that keeps more than its word, the
 * same through what it keeps), any other set to its number or word.
 */
export function putDialState(d: Dial, s: DialState): string[] {
  if (d.kind === 'number' && d.hold) return s.on && typeof s.v === 'number' ? d.hold.put(s.v) : d.hold.clear();
  if (d.kind === 'number') return typeof s.v === 'number' ? d.set(s.v) : [];
  if (d.hold?.put) return s.on && typeof s.v === 'string' ? d.hold.put(s.v) : d.hold.clear();
  return typeof s.v === 'string' ? d.set(s.v) : [];
}

/** A key the line may write bare: a name, or a whole number (the NPC ship ladder's tiers, `{ grade: { 8: 4 } }`). */
const WORD = /^(?:[A-Za-z_$][\w$]*|0|[1-9]\d{0,8})$/;
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * The dials that have moved, as the inside of their helper's call: `{ tune: { looseFall: 12 }, base: {
 * podracer: { maxTurn: 80 } } }`, the keys' paths made nested objects, in the dials' own order. Empty
 * when nothing has moved. It is plain JavaScript the menu's own argument box reads back, so a pin of it
 * sets exactly these again.
 */
export function movedArgs(set: DialSet): string {
  const root = movedTree(set);
  return Object.keys(root).length ? literal(root) : '';
}

/** The dials that have moved as the nested object `movedArgs` writes (a kept cloud sky carries it whole); empty when none has. */
export function movedTree(set: DialSet): Record<string, unknown> {
  const root: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const d of allDials(set)) {
    if (d.line === false || !dialMoved(set, d)) continue;
    const path = d.key.split('.');
    if (!path.every((p) => WORD.test(p) && !FORBIDDEN.has(p))) continue;
    let at = root;
    for (let i = 0; i < path.length - 1; i++) {
      const next = at[path[i]];
      if (next && typeof next === 'object') at = next as Record<string, unknown>;
      else {
        const made = Object.create(null) as Record<string, unknown>;
        at[path[i]] = made;
        at = made;
      }
    }
    at[path[path.length - 1]] = d.kind === 'number' && d.hold ? d.hold.value() : d.get();
  }
  return root;
}

function literal(v: unknown): string {
  if (typeof v === 'string') return `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '0';
  if (typeof v === 'boolean') return String(v);
  const o = v as Record<string, unknown>;
  const parts = Object.keys(o).map((k) => `${k}: ${literal(o[k])}`);
  return parts.length ? `{ ${parts.join(', ')} }` : '{}';
}

/** The whole console line for the dials that have moved: `__debug.race({ … })`, or '' when none has. */
export function movedLine(set: DialSet): string {
  const args = movedArgs(set);
  return args ? `__debug.${set.helper}(${args})` : '';
}
