// Where a character's record of what it keeps lies: a place of its own, `swg.belongings.<character>`, apart from the character list, the
// story and the skills, so a write that fails takes nothing else with it, and a build from before it never opens it.
//
// The storage is handed in, as the progress record's is: this browser's own behind guards, a map in a test, and one day a file the
// launcher keeps beside it. Before a text that cannot be read whole is written over (damaged, or by a later build), it is set aside under
// `swg.belongings.<character>.aside.<n>`, the last three kept, so nothing is ever lost for having been opened.
//
// Pure. Rule for this folder (node runs it with type stripping): every value import with its `.ts`.

import { OWN_VERSION, cleanRecord, recordText, type OwnRecord } from './record.ts';

/** Where the strings go. `keys` names everything there, for what an older character built on every world (`older.ts`). */
export interface OwnKeep {
  get(key: string): string | null;
  /** False when it could not be written. */
  set(key: string, value: string): boolean;
  remove(key: string): void;
  keys(): string[];
}

/** How many texts are kept aside for a character. */
export const ASIDE_KEPT = 3;
const KEY = 'swg.belongings.';
const aside = (char: string, n: number): string => `${KEY}${char}.aside.${n}`;
const list = (char: string): string => `${KEY}${char}.asides`;

/** The numbers of the texts set aside, oldest first. */
export function asides(keep: OwnKeep, char: string): number[] {
  try {
    const a: unknown = JSON.parse(keep.get(list(char)) ?? '[]');
    return Array.isArray(a) ? a.filter((n): n is number => Number.isInteger(n) && n > 0) : [];
  } catch {
    return [];
  }
}

export function asideText(keep: OwnKeep, char: string, n: number): string | null {
  return keep.get(aside(char, n));
}

/** Set a text aside and let the oldest past three go. Answers its number, or 0 when it could not be kept. */
export function setAside(keep: OwnKeep, char: string, text: string): number {
  const had = asides(keep, char);
  // Opened again and again without ever being written over, one text is set aside once.
  if (had.length && keep.get(aside(char, had[had.length - 1])) === text) return had[had.length - 1];
  const n = (had.length ? Math.max(...had) : 0) + 1;
  if (!keep.set(aside(char, n), text)) return 0;
  had.push(n);
  while (had.length > ASIDE_KEPT) keep.remove(aside(char, had.shift()!));
  keep.set(list(char), JSON.stringify(had));
  return n;
}

/**
 * The record kept for a character, or null when there is none to read. A text that is no record, that lost something on its way through
 * the cleaner, that is somebody else's or that a later build wrote is set aside first: `set` says so.
 */
export function loadOwn(keep: OwnKeep, char: string): { rec: OwnRecord | null; lost: number; set: number } {
  const text = keep.get(KEY + char);
  if (!text) return { rec: null, lost: 0, set: 0 };
  let got: ReturnType<typeof cleanRecord> = null;
  try {
    got = cleanRecord(JSON.parse(text));
  } catch {
    got = null;
  }
  if (!got || got.rec.char !== char) return { rec: null, lost: 0, set: setAside(keep, char, text) };
  return { ...got, set: got.lost || got.rec.v > OWN_VERSION ? setAside(keep, char, text) : 0 };
}

/** Write it. False when it could not be: the record still stands for the session. */
export function saveOwn(keep: OwnKeep, rec: OwnRecord): boolean {
  return keep.set(KEY + rec.char, recordText(rec));
}

/** Everything kept for a character that was deleted. */
export function forgetOwn(keep: OwnKeep, char: string): void {
  for (const n of asides(keep, char)) keep.remove(aside(char, n));
  keep.remove(list(char));
  keep.remove(KEY + char);
}

/** The characters who have a record here. */
export function ownersOf(keep: OwnKeep): string[] {
  return keep.keys().filter((k) => k.startsWith(KEY) && !/\.asides?(\.\d+)?$/.test(k)).map((k) => k.slice(KEY.length));
}
