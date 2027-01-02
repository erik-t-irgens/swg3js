// What a character keeps besides what is in the backpack: its rides and animals, its ships and its deeds, as things, each with how it
// is (worn, fitted, painted, on which engines, left standing where) and the marks the player put on it.
//
// **Nothing is refused for not being in here.** The record says what the player wants to find again; the garage of the developer's
// tools, a race, a shuttle and a way back out of a dungeon stand a vehicle whether it is kept or not.
//
// Everything that changes it is a word (`OwnWord`) laid on it by `applyOwn`, which either does the whole of it or says why not. Alone,
// the browser lays them on its own copy (`belongings.ts`); a server that keeps these things one day takes the very same words.
//
// What this build does not know is kept as it came: a kind, a field of a row or of a state written by a later build is carried through
// the cleaner and written back, so playing an older build for an evening loses nothing. What is not the shape of a thing at all is
// dropped, and the store sets the whole text aside before it writes over it (`ownStore.ts`).
//
// Pure: no page, no three, no garage. Rule for this folder (node runs it with type stripping): every value import with its `.ts`.

import { FIT_LIMITS, type ShipFit } from '../vehicles/shipFit.ts';

/** The shape this build writes. */
export const OWN_VERSION = 1;

/** The kinds this build knows what to do with. `part` and `prop` have their place here and no window yet. */
export const OWN_KINDS = ['ride', 'ship', 'deed', 'part', 'prop'] as const;
export type OwnKind = (typeof OWN_KINDS)[number];

/** How many things a character keeps here: three times what the garage offers of ships would not fill it, and a runaway list stays small. */
export const OWN_MOST = 400;
/** The places on the ring a held key brings up. */
export const WHEEL_PLACES = 6;

/** One thing kept: what it is (`id`: the garage's, or the deed's), and which one it is (`thing`, never used again). */
export interface OwnThing {
  thing: string;
  kind: string;
  id: string;
  /** When it was kept (ms). */
  got: number;
}

/** Where a thing was left standing: the world by its edit key, the place in it as the game lays that world out (the frame houses are kept in), and the way it faces (radians). */
export interface OwnPlace {
  world: string;
  p: [number, number, number];
  h: number;
}

/** What is wrong with a ship beyond its hull: the armour's two shares, and each part that is not whole by its slot (0: broken). */
export interface ShipHurt {
  armour: [number, number];
  parts: Record<string, number>;
}

/** How a thing is. Whatever is absent is as new: whole, stock, on its own engines, put away, on no wheel. */
export interface OwnState {
  /** How whole it is, 0 to 100. A ride at nought is a wreck; a ship's is its hull and is never nought. */
  hp?: number;
  /** Got going again where it lay: it limps until a garage has had it, and that chance is spent. */
  field?: 1;
  /** What is broken on a ship. */
  hurt?: ShipHurt;
  /** When that was written (ms), which a droid's work is counted from. */
  since?: number;
  /** Its parts, paint and race upgrades, in the shape the character's `ships` keep them. */
  fit?: ShipFit;
  /** The pod whose engines it is on, by the garage's id. */
  engines?: string;
  /** The kind it handles as, where that is not its own. */
  as?: string;
  /** Where it stands while it is out. */
  at?: OwnPlace;
  /** Its place on the ring, 0 to 5. */
  wheel?: number;
  /** The fastest it was seen set up to go (km/h), for the datapad. */
  top?: number;
  /** A deed's: the building it made, by that building's own id, while it stands (`at` says where). */
  house?: string;
}

/** What the player marked a thing with. */
export interface OwnMarks {
  fav?: 1;
  sell?: 1;
  /** Not looked at yet. */
  fresh?: 1;
}
export type OwnMark = keyof OwnMarks;

export interface OwnRecord {
  v: number;
  char: string;
  /** 1 once what an older character had fitted, painted and built was brought in (`older.ts`): never done twice. */
  older?: 1;
  things: OwnThing[];
  state: Record<string, OwnState>;
  marks: Record<string, OwnMarks>;
  /** The ship flown last, by its thing: what an arrival in space comes in. */
  flown?: string;
}

/** One change. */
export type OwnWord =
  | { do: 'add'; thing: OwnThing; state?: OwnState }
  | { do: 'drop'; thing: string }
  /** Fields set; a field named in `clear` goes. */
  | { do: 'state'; thing: string; set?: OwnState; clear?: readonly (keyof OwnState)[] }
  | { do: 'mark'; thing: string; mark: OwnMark; on: boolean }
  /** On the ring at `at` (who was there takes its old place), or off it. */
  | { do: 'wheel'; thing: string; at: number | null }
  | { do: 'flown'; thing: string }
  | { do: 'older' };

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);
const NAME = /^[\x21-\x7e]{1,120}$/;
const KIND = /^[a-z_]{1,24}$/;
const SLOT = /^[a-z0-9_]{1,40}$/;

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const share = (v: unknown): number => (isNumber(v) ? Math.min(1, Math.max(0, v)) : 1);
const round = (v: number, by: number): number => Math.round(v * by) / by;
const table = <T>(): Record<string, T> => Object.create(null) as Record<string, T>;

/** The fields of `raw` a build before this one does not know, carried as they came: small, and never a name of the language's own. */
function unknownOf(raw: Record<string, unknown>, known: ReadonlySet<string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  let n = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (known.has(k) || FORBIDDEN.has(k) || k.length > 40 || v === undefined) continue;
    if (++n > 12 || (JSON.stringify(v)?.length ?? 0) > 4000) continue;
    out[k] = v;
  }
  return out;
}

const THING_KEYS = new Set(['thing', 'kind', 'id', 'got']);
const STATE_KEYS = new Set(['hp', 'field', 'hurt', 'since', 'fit', 'engines', 'as', 'at', 'wheel', 'top', 'house']);
const MARK_KEYS = new Set(['fav', 'sell', 'fresh']);
const RECORD_KEYS = new Set(['v', 'char', 'older', 'things', 'state', 'marks', 'flown']);

/** A name a thing may be filed under. */
export function isThingName(v: unknown): v is string {
  return typeof v === 'string' && NAME.test(v) && !FORBIDDEN.has(v);
}

export function cleanThing(raw: unknown): OwnThing | null {
  if (!isRecord(raw) || !isThingName(raw.thing) || !isThingName(raw.id)) return null;
  if (typeof raw.kind !== 'string' || !KIND.test(raw.kind)) return null;
  return { ...unknownOf(raw, THING_KEYS), thing: raw.thing, kind: raw.kind, id: raw.id, got: isNumber(raw.got) && raw.got > 0 ? Math.round(raw.got) : 0 };
}

/** A fit in the shape the character's own are kept in; anything else in it is dropped, and one with nothing in it is no fit. */
export function cleanFit(raw: unknown): ShipFit | null {
  if (!isRecord(raw)) return null;
  const fit: ShipFit = { components: {}, paint: {} };
  let n = 0;
  if (isRecord(raw.components)) {
    for (const [k, v] of Object.entries(raw.components)) {
      if (!SLOT.test(k) || FORBIDDEN.has(k) || typeof v !== 'string' || v.length > FIT_LIMITS.name || n >= 160) continue;
      fit.components[k] = v;
      n++;
    }
  }
  if (isRecord(raw.paint)) {
    for (const [k, v] of Object.entries(raw.paint)) {
      if (k.length > 60 || FORBIDDEN.has(k) || !isNumber(v)) continue;
      fit.paint[k] = Math.round(v);
      n++;
    }
  }
  if (typeof raw.droid === 'string' && raw.droid.length <= 64) {
    fit.droid = raw.droid;
    n++;
  }
  return n ? fit : null;
}

export function cleanPlace(raw: unknown): OwnPlace | null {
  if (!isRecord(raw) || typeof raw.world !== 'string' || !raw.world || raw.world.length > 80) return null;
  const p = raw.p;
  if (!Array.isArray(p) || p.length !== 3 || !p.every(isNumber)) return null;
  return { world: raw.world, p: [round(p[0], 100), round(p[1], 100), round(p[2], 100)], h: isNumber(raw.h) ? round(raw.h, 1000) : 0 };
}

export function cleanHurt(raw: unknown): ShipHurt | null {
  if (!isRecord(raw)) return null;
  const a = Array.isArray(raw.armour) ? raw.armour : [];
  const hurt: ShipHurt = { armour: [round(share(a[0]), 1000), round(share(a[1]), 1000)], parts: {} };
  if (isRecord(raw.parts)) for (const [k, v] of Object.entries(raw.parts)) if (SLOT.test(k) && !FORBIDDEN.has(k) && isNumber(v) && v < 1) hurt.parts[k] = round(share(v), 1000);
  return hurt.armour[0] >= 1 && hurt.armour[1] >= 1 && !Object.keys(hurt.parts).length ? null : hurt;
}

/** How a thing is, with everything that is as new left out, or null when all of it is. */
export function cleanState(raw: unknown): OwnState | null {
  if (!isRecord(raw)) return null;
  const s: OwnState = unknownOf(raw, STATE_KEYS) as OwnState;
  if (isNumber(raw.hp) && raw.hp < 100) s.hp = round(Math.max(0, raw.hp), 10);
  if (raw.field === 1) s.field = 1;
  const hurt = cleanHurt(raw.hurt);
  if (hurt) s.hurt = hurt;
  if (isNumber(raw.since) && raw.since > 0) s.since = Math.round(raw.since);
  const fit = cleanFit(raw.fit);
  if (fit) s.fit = fit;
  if (isThingName(raw.engines)) s.engines = raw.engines;
  if (typeof raw.as === 'string' && KIND.test(raw.as)) s.as = raw.as;
  const at = cleanPlace(raw.at);
  if (at) s.at = at;
  if (Number.isInteger(raw.wheel) && (raw.wheel as number) >= 0 && (raw.wheel as number) < WHEEL_PLACES) s.wheel = raw.wheel as number;
  if (isNumber(raw.top) && raw.top > 0) s.top = Math.round(raw.top);
  if (typeof raw.house === 'string' && raw.house && raw.house.length <= 120) s.house = raw.house;
  return Object.keys(s).length ? s : null;
}

export function newRecord(char: string): OwnRecord {
  return { v: OWN_VERSION, char, things: [], state: table(), marks: table() };
}

/**
 * A record read back from wherever it was kept, or null when it is not one. `lost` counts what had to be dropped: rows that are no
 * thing, two claiming one name, and whatever is past the most.
 */
export function cleanRecord(raw: unknown): { rec: OwnRecord; lost: number } | null {
  if (!isRecord(raw) || typeof raw.char !== 'string' || !raw.char || !isNumber(raw.v)) return null;
  const rec: OwnRecord = { ...unknownOf(raw, RECORD_KEYS), ...newRecord(raw.char), v: Math.max(OWN_VERSION, Math.round(raw.v)) };
  let lost = 0;
  const names = new Set<string>();
  for (const r of Array.isArray(raw.things) ? raw.things : []) {
    const t = cleanThing(r);
    if (!t || names.has(t.thing) || rec.things.length >= OWN_MOST) {
      lost++;
      continue;
    }
    names.add(t.thing);
    rec.things.push(t);
  }
  const seats = new Set<number>();
  for (const t of rec.things) {
    const s = isRecord(raw.state) && Object.hasOwn(raw.state, t.thing) ? cleanState(raw.state[t.thing]) : null;
    if (s) {
      // Two on one place of the ring: the first has it.
      if (s.wheel !== undefined && seats.has(s.wheel)) delete s.wheel;
      if (s.wheel !== undefined) seats.add(s.wheel);
      if (Object.keys(s).length) rec.state[t.thing] = s;
    }
    const m = isRecord(raw.marks) && Object.hasOwn(raw.marks, t.thing) ? raw.marks[t.thing] : null;
    if (isRecord(m)) {
      const marks: OwnMarks = unknownOf(m, MARK_KEYS) as OwnMarks;
      for (const k of ['fav', 'sell', 'fresh'] as const) if (m[k] === 1) marks[k] = 1;
      if (Object.keys(marks).length) rec.marks[t.thing] = marks;
    }
  }
  if (raw.older === 1) rec.older = 1;
  if (isThingName(raw.flown) && names.has(raw.flown)) rec.flown = raw.flown;
  return { rec, lost };
}

/** The record as it is written down. */
export function recordText(rec: OwnRecord): string {
  return JSON.stringify(rec);
}

export function findThing(rec: OwnRecord, thing: string): OwnThing | null {
  return rec.things.find((t) => t.thing === thing) ?? null;
}

/** Who sits at a place of the ring, or null. */
export function onWheel(rec: OwnRecord, at: number): OwnThing | null {
  return rec.things.find((t) => rec.state[t.thing]?.wheel === at) ?? null;
}

/** The first free place of the ring, or null when all six are taken. */
export function freeSeat(rec: OwnRecord): number | null {
  for (let i = 0; i < WHEEL_PLACES; i++) if (!onWheel(rec, i)) return i;
  return null;
}

/** A state laid on the record, or taken off it where it says nothing. */
function put(rec: OwnRecord, thing: string, s: OwnState | null): void {
  if (s) rec.state[thing] = s;
  else delete rec.state[thing];
}

/**
 * One change laid on a record, in place: null when it was done, or why not, and then nothing of it was. A word that changes nothing is
 * done.
 */
export function applyOwn(rec: OwnRecord, word: OwnWord): string | null {
  if (word.do === 'older') {
    rec.older = 1;
    return null;
  }
  if (word.do === 'add') {
    const t = cleanThing(word.thing);
    if (!t) return 'that is no thing to keep';
    if (findThing(rec, t.thing)) return 'that one is kept already';
    if (rec.things.length >= OWN_MOST) return `${OWN_MOST} things are all a datapad keeps`;
    const s = word.state ? cleanState(word.state) : null;
    if (s?.wheel !== undefined && onWheel(rec, s.wheel)) delete s.wheel;
    rec.things.push(t);
    put(rec, t.thing, s && Object.keys(s).length ? s : null);
    return null;
  }
  const t = findThing(rec, word.thing);
  if (!t) return 'that one is not kept';
  if (word.do === 'drop') {
    rec.things.splice(rec.things.indexOf(t), 1);
    delete rec.state[t.thing];
    delete rec.marks[t.thing];
    if (rec.flown === t.thing) delete rec.flown;
    return null;
  }
  if (word.do === 'flown') {
    rec.flown = t.thing;
    return null;
  }
  if (word.do === 'mark') {
    const m = { ...(rec.marks[t.thing] ?? {}) };
    if (word.on) m[word.mark] = 1;
    else delete m[word.mark];
    if (Object.keys(m).length) rec.marks[t.thing] = m;
    else delete rec.marks[t.thing];
    return null;
  }
  if (word.do === 'wheel') {
    const mine: OwnState = { ...(rec.state[t.thing] ?? {}) };
    const from = mine.wheel;
    if (word.at === null) delete mine.wheel;
    else {
      if (!Number.isInteger(word.at) || word.at < 0 || word.at >= WHEEL_PLACES) return 'there is no such place on the ring';
      const there = onWheel(rec, word.at);
      if (there && there !== t) {
        const other: OwnState = { ...rec.state[there.thing] };
        if (from === undefined) delete other.wheel;
        else other.wheel = from;
        put(rec, there.thing, cleanState(other));
      }
      mine.wheel = word.at;
    }
    put(rec, t.thing, cleanState(mine));
    return null;
  }
  const next: OwnState = { ...(rec.state[t.thing] ?? {}), ...(word.set ?? {}) };
  for (const k of word.clear ?? []) delete next[k];
  put(rec, t.thing, cleanState(next));
  return null;
}
