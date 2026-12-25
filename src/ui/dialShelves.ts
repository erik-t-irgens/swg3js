// A set's sliders as they are shown: on shelves, by how near at hand each should stand, and in parts of a shelf, by what one sees. Each
// dial says its own place (`Dial.place`, a section's id) beside its name, its note and its range; the set says the shelves, their parts
// and the order (`DialSet.shelves`). This file puts the two together, finds sliders by a word, and lists the ones that stand away from
// their start. It moves nothing: the dials are the set's own, so a slider found here, on its shelf or through the console is one slider.
//
// The debug menu and the cloud lab both draw from here. Pure: no DOM and nothing of the game's.

import { dialMoved, dialStart, type Dial, type DialFacet, type DialGroup, type DialSection, type DialSet } from './dials.ts';

/** A row of page buttons as a section shows it: where it stands in a dial's `page`, and only the choices the section's dials stand on. */
export interface PageRow {
  at: number;
  label: string;
  choices: DialFacet['choices'];
  /** The words of the button that brings up the choices holding nothing, where the first stands alone. */
  add?: string;
}

/** One heading's sliders, ready to draw. */
export interface ShelfSection {
  id: string;
  title: string;
  note: string;
  dials: Dial[];
  pages: PageRow[];
  /** The page it opens on: the first choice of every row, a row with one choice too. */
  first: string[];
  pageNotes?(page: readonly string[]): string[];
}

export interface ShelfPart {
  id: string;
  title: string;
  note: string;
  shut: boolean;
  sections: ShelfSection[];
}

export interface Shelf {
  id: string;
  title: string;
  note: string;
  shut: boolean;
  parts: ShelfPart[];
}

/** What stands with no place, or a place no shelf has: a part of its own at the very end, so no slider is ever lost. */
export const NO_PLACE = 'unplaced';

function sectionOf(id: string, title: string, note: string, dials: Dial[], from: DialGroup | undefined): ShelfSection {
  const facets = from?.facets ?? [];
  const pages = facets.map((f, at): PageRow => ({ at, label: f.label, add: f.add, choices: f.choices.filter((c) => dials.some((d) => d.page?.[at] === c.id)) }));
  return {
    id,
    title,
    note,
    dials,
    pages,
    first: pages.map((p) => p.choices[0]?.id ?? ''),
    ...(from?.pageNotes ? { pageNotes: (page: readonly string[]) => from.pageNotes?.(page) ?? [] } : {}),
  };
}

function inOrder(dials: Dial[], order: readonly string[] | undefined): Dial[] {
  if (!order?.length) return dials;
  const at = new Map(order.map((k, i) => [k, i]));
  // (A sort keeps the set's own order among those the list does not name.)
  return [...dials].sort((a, b) => (at.get(a.key) ?? order.length) - (at.get(b.key) ?? order.length));
}

/** A set's sliders on its shelves; a set with none is one shelf with no heading, its groups the parts. */
export function shelvesOf(set: DialSet): Shelf[] {
  if (!set.shelves) {
    return [{ id: '', title: '', note: '', shut: false, parts: set.groups.map((g) => ({ id: g.title, title: g.title, note: g.note ?? '', shut: false, sections: [sectionOf(g.title, '', '', g.dials, g)] })) }];
  }
  const at = new Map<string, { dials: Dial[]; from?: DialGroup }>();
  for (const s of set.shelves) for (const p of s.parts) for (const x of p.sections) at.set(x.id, { dials: [] });
  const lost: Dial[] = [];
  for (const g of set.groups) {
    for (const d of g.dials) {
      const here = d.place === undefined ? undefined : at.get(d.place);
      if (!here) {
        lost.push(d);
        continue;
      }
      here.dials.push(d);
      if (d.page && !here.from) here.from = g;
    }
  }
  const section = (x: DialSection): ShelfSection => {
    const here = at.get(x.id)!;
    return sectionOf(x.id, x.title ?? '', x.note ?? '', inOrder(here.dials, x.order), here.from);
  };
  const shelves = set.shelves.map((s): Shelf => ({
    id: s.id,
    title: s.title,
    note: s.note,
    shut: s.shut === true,
    parts: s.parts
      .map((p): ShelfPart => ({ id: p.id, title: p.title, note: p.note ?? '', shut: p.shut === true, sections: p.sections.map(section).filter((x) => x.dials.length > 0) }))
      .filter((p) => p.sections.length > 0),
  }));
  if (lost.length) shelves.at(-1)?.parts.push({ id: NO_PLACE, title: 'On no shelf yet', note: '', shut: true, sections: [sectionOf(NO_PLACE, '', '', lost, undefined)] });
  return shelves.filter((s) => s.parts.length > 0);
}

/** Whether a page's choice is shown as a button without being asked for: the first, one that holds a change, or the one stood on. */
export function choiceShown(set: DialSet, x: ShelfSection, row: PageRow, page: readonly string[], id: string): boolean {
  return !row.add || id === row.choices[0]?.id || id === page[row.at] || pageHeld(set, x, row, page, id);
}

/** Whether any slider on a page's choice stands away from its start (with the choices of the rows before it as they stand). */
export function pageHeld(set: DialSet, x: ShelfSection, row: PageRow, page: readonly string[], id: string): boolean {
  for (const d of x.dials) {
    if (!d.page || d.page[row.at] !== id) continue;
    let here = true;
    for (let i = 0; i < row.at; i++) if (d.page[i] !== page[i]) here = false;
    if (here && dialMoved(set, d)) return true;
  }
  return false;
}

/** A slider found, and where it lives. */
export interface FoundDial {
  dial: Dial;
  shelf: Shelf;
  part: ShelfPart;
  section: ShelfSection;
  /** Its page in words ("Cumulus, Evening"), '' where it is on none. */
  page: string;
}

/** Every slider of a set with where it lives, in the order the shelves show them. */
export function placedDials(shelves: readonly Shelf[]): FoundDial[] {
  const out: FoundDial[] = [];
  for (const shelf of shelves) for (const part of shelf.parts) for (const section of part.sections) for (const dial of section.dials) out.push({ dial, shelf, part, section, page: pageWords(section, dial) });
  return out;
}

/** A dial's page in words, a row with one choice left out (it says nothing). */
function pageWords(x: ShelfSection, d: Dial): string {
  return x.pages
    .filter((p) => p.choices.length > 1)
    .map((p) => p.choices.find((c) => c.id === d.page?.[p.at])?.label ?? '')
    .filter(Boolean)
    .join(', ');
}

/** Where a slider lives, in words: its shelf, its part and heading, and its page. */
export function whereWords(f: FoundDial): string {
  const head = [f.shelf.title, f.part.title, f.section.title].filter(Boolean).join(', ');
  return f.page ? `${head}: ${f.page}` : head;
}

const wordsOf = (s: string): string[] => s.toLowerCase().split(/[^\p{L}\p{N}.]+/u).filter(Boolean);

/**
 * The sliders whose name (the Graphics page's for it too), note, key, heading or page hold every word typed, and with `moved` only those
 * that stand away from their start.
 * A page that waits to be asked for (a cloud type's Evening) is left out until it holds a change or its own name is typed whole, or one
 * slider's name would come up ten times over.
 */
export function findDials(set: DialSet, shelves: readonly Shelf[], typed: string, moved: boolean): FoundDial[] {
  const words = wordsOf(typed);
  return placedDials(shelves).filter((f) => {
    const d = f.dial;
    const off = dialMoved(set, d);
    if (moved && !off) return false;
    if (!words.length) return moved;
    for (const p of f.section.pages) {
      if (!p.add || off || d.page?.[p.at] === p.choices[0]?.id) continue;
      const name = wordsOf(p.choices.find((c) => c.id === d.page?.[p.at])?.label ?? '');
      if (!name.every((w) => words.includes(w))) return false;
    }
    const hay = `${d.label} ${d.players ?? ''} ${d.note} ${d.key} ${f.part.title} ${f.section.title} ${f.page}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/**
 * A dial's note with its start after it, the start read from where the reset reads it, so the two never differ. A note that says its start
 * itself is left as it stands.
 */
export function noteWords(set: DialSet, d: Dial): string {
  const v = dialStart(set, d);
  if (v === undefined || v === '—' || /(?:^|[.!?] )(?:It starts|Starts) (?:at|on|off)\b/.test(d.note)) return d.note;
  const note = d.note ? `${d.note} ` : '';
  const from = d.startFrom ? `, ${d.startFrom()}` : '';
  if (d.kind === 'choice') return `${note}Starts ${v === 'on' || v === 'off' ? v : `at ${v}`}${from}.`;
  if (typeof v !== 'number') return d.note;
  return `${note}Starts at ${Number(v.toFixed(6))}${d.unit ? (/^[×°%]/.test(d.unit) ? d.unit : ` ${d.unit}`) : ''}${from}.`;
}

/** Why a dial does nothing now, as a sentence for its row; '' while it does something. */
export function idleWords(d: Dial): string {
  const why = d.idle?.() ?? null;
  if (!why) return '';
  return why.startsWith('does nothing') ? `D${why.slice(1)}.` : `Does nothing now: ${why}.`;
}

/** What is wrong with a set's places, in words: what the test asks, and nobody else. */
export function shelfFaults(set: DialSet): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const s of set.shelves ?? []) for (const p of s.parts) for (const x of p.sections) {
    if (ids.has(x.id)) out.push(`two headings are called ${x.id}`);
    ids.add(x.id);
  }
  const from = new Map<string, DialGroup>();
  const keys = new Set<string>();
  for (const g of set.groups) for (const d of g.dials) {
    if (keys.has(d.key)) out.push(`${d.key} is in the list twice`);
    keys.add(d.key);
    if (d.place === undefined) out.push(`${d.key} has no place`);
    else if (!ids.has(d.place)) out.push(`${d.key}'s place, ${d.place}, is on no shelf`);
    else if (d.page) {
      const was = from.get(d.place);
      if (was && was !== g) out.push(`${d.place} takes pages from both ${was.title} and ${g.title}`);
      from.set(d.place, g);
    }
  }
  for (const s of set.shelves ?? []) for (const p of s.parts) for (const x of p.sections) for (const k of x.order ?? []) if (!keys.has(k)) out.push(`${x.id} puts ${k} in order, and there is no such slider`);
  return out;
}
