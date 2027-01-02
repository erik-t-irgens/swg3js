// What an older character gets the day this record comes: a ride or a ship for everything it ever fitted or painted, with that fit, and
// a deed for every house that stands. Nothing of its own is touched: its `ships` stay as they are, which the garage of the developer's
// tools goes on reading, and the houses stand as they stood. Nothing brought in is marked as new, and it is done once: the mark that it
// was is laid on the record with it, and is written in the same save.
//
// With no server a house belongs to this browser and not to a character, and everybody played here sees it. So the first character to
// come by has the deed, and one whose deed another character holds already is left with them (`held`).
//
// Pure. Rule for this folder (node runs it with type stripping): every value import with its `.ts`.

import { applyOwn, cleanFit, freeSeat, type OwnRecord, type OwnWord } from './record.ts';
import { homesKey, readHome } from '../world/myBuildings.ts';
import type { OwnKeep } from './ownStore.ts';

/** A house as it stands somewhere. */
export interface StandingHouse {
  /** What it is filed under: what tells it from every other. */
  id: string;
  world: string;
  model: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** Every house this browser keeps, on every world. */
export function housesKept(keep: OwnKeep): StandingHouse[] {
  const out: StandingHouse[] = [];
  const before = homesKey('');
  for (const key of keep.keys()) {
    if (!key.startsWith(before)) continue;
    let rows: unknown;
    try {
      rows = JSON.parse(keep.get(key) ?? '[]');
    } catch {
      continue;
    }
    for (const r of Array.isArray(rows) ? rows : []) {
      const h = readHome(r);
      if (h) out.push({ id: h.key, world: key.slice(before.length), model: h.model, x: h.x, y: h.y, z: h.z, yaw: h.yaw });
    }
  }
  return out;
}

/** What is asked while bringing an older character over. */
export interface OlderAsks {
  now: number;
  mint(kind: string, id: string): string;
  /** Whether the garage knows an id as a ship or as a ride; null for one it has not got. */
  kindOf(id: string): 'ship' | 'ride' | null;
  /** The engines this browser kept for a pod, by its garage id; '' for its own. */
  enginesOf(id: string): string;
  /** The deed whose building a model is, by its id; '' for a house no deed makes. */
  deedOf(model: string, world: string): string;
  /** The houses whose deeds other characters hold. */
  held: ReadonlySet<string>;
}

/** The words that bring an older character over; none once it was done. Lay them on with `applyOwn`, all of them. */
export function olderWords(rec: OwnRecord, ships: unknown, houses: readonly StandingHouse[], ask: OlderAsks): OwnWord[] {
  if (rec.older === 1) return [];
  const words: OwnWord[] = [];
  let seat = freeSeat(rec);
  for (const [id, raw] of Object.entries(ships && typeof ships === 'object' ? (ships as Record<string, unknown>) : {})) {
    const fit = cleanFit(raw);
    if (!fit) continue;
    // One the garage has not got (a pack that is not here) is told by its parts: a ride has none but its race upgrades.
    const kind = ask.kindOf(id) ?? (fit.droid || Object.keys(fit.components).some((k) => !k.startsWith('race_')) ? 'ship' : 'ride');
    const engines = kind === 'ride' ? ask.enginesOf(id) : '';
    words.push({ do: 'add', thing: { thing: ask.mint(kind, id), kind, id, got: ask.now }, state: { fit, ...(engines ? { engines } : {}), ...(kind === 'ride' && seat !== null && seat < 6 ? { wheel: seat++ } : {}) } });
  }
  words.push(...houseWords(rec, houses, null, ask));
  words.push({ do: 'older' });
  return words;
}

/**
 * The words that make the deeds agree with the houses that stand: one for a house nobody holds the deed of, its place where it was
 * moved, and a deed back in hand for one that is down. `gone` says whether a house that is not in the list would be in it if it still
 * stood (its world is the one seen now, and whoever keeps it is the one asked); null reads nothing as gone.
 */
export function houseWords(rec: OwnRecord, houses: readonly StandingHouse[], gone: ((house: string, world: string) => boolean) | null, ask: Pick<OlderAsks, 'now' | 'mint' | 'deedOf' | 'held'>): OwnWord[] {
  const words: OwnWord[] = [];
  const seen = new Set<string>();
  for (const h of houses) {
    seen.add(h.id);
    const mine = rec.things.find((t) => rec.state[t.thing]?.house === h.id);
    const at = { world: h.world, p: [h.x, h.y, h.z] as [number, number, number], h: h.yaw };
    if (mine) {
      const was = rec.state[mine.thing]?.at;
      if (!was || was.world !== h.world || Math.abs(was.p[0] - h.x) > 0.05 || Math.abs(was.p[2] - h.z) > 0.05) words.push({ do: 'state', thing: mine.thing, set: { at } });
      continue;
    }
    if (ask.held.has(h.id)) continue;
    const deed = ask.deedOf(h.model, h.world);
    if (!deed) continue;
    // A deed in hand for that very house is the one it was made with.
    const free = rec.things.find((t) => t.kind === 'deed' && t.id === deed && !rec.state[t.thing]?.house && !words.some((w) => w.do === 'state' && w.thing === t.thing));
    if (free) words.push({ do: 'state', thing: free.thing, set: { house: h.id, at } });
    else words.push({ do: 'add', thing: { thing: ask.mint('deed', deed), kind: 'deed', id: deed, got: ask.now }, state: { house: h.id, at } });
  }
  for (const t of rec.things) {
    const s = rec.state[t.thing];
    if (s?.house && !seen.has(s.house) && gone?.(s.house, s.at?.world ?? '')) words.push({ do: 'state', thing: t.thing, clear: ['house', 'at'] });
  }
  return words;
}

/** Lay words on a record, all of them; answers how many were refused, which only a full datapad does here. */
export function layOn(rec: OwnRecord, words: readonly OwnWord[]): number {
  let refused = 0;
  for (const w of words) if (applyOwn(rec, w) !== null) refused++;
  return refused;
}

/** The houses whose deeds a record holds. */
export function heldBy(rec: OwnRecord | null): string[] {
  return rec ? rec.things.flatMap((t) => rec.state[t.thing]?.house ?? []) : [];
}
