// Every body of a sky, as a list (the space body viewer's left column, `viewer/app.js`): which rows there are, one id for one
// body whichever way the sky is drawn, when a body next comes over the horizon or goes under it, when it is best seen, and where
// a belt stands. Pure: the clockwork (`system.js`) and the belts' numbers (`beltSky.ts`), nothing of three's and nothing of the
// page's. The sky on show is handed in and never taken to be a ground: a space zone has rows and ids by the same functions, with
// no model and nothing that rises.
//
// The ids. A body that stands in one of SWG's places is that place, so every choice kept by place still finds it. A body with no
// place is `system:<system>:<body>`, a pair's or a group's member with `#1`, `#2`, counted within its body: never by an index of
// the model, which moves when another body is added. A belt is its body the same way, and a body held still in a sky is
// `held:<world>:<id>`. In a space zone a body of the zone's star system goes by the same id, and the zone's sun is `sun:<zone>`.

import { DIALS, dayOf, dayShare, hoursOf, localHour, makeSkyState, skyAt, timeAtHour } from '../system/system.js';
import { BELT_STRIDE, beltNumbersInto } from '../system/beltSky.ts';
import { ownKeyOf } from '../system/zoneWays.js';

/** A compiled system (`compileSystem`), as far as the list reads it. */
export interface ListModel {
  version?: number;
  sys: { bodies: readonly ListBody[] };
  m: number;
  worldI: number;
  sunI: number;
  parent: Int16Array;
  locked?: boolean;
  dayDays?: number;
  casterJ?: number;
  items: readonly ListItem[];
  itemOf: Map<string, number>;
  itemDrawn: Uint8Array;
  itemStar: Uint8Array;
  itemSize?: Float64Array;
  hidden: Set<string>;
  hiddenFrom?: Map<string, string>;
}
export interface ListBody {
  id: string;
  kind: string;
  name?: string;
  drawn?: boolean;
  look?: string | null;
  /** A belt's own, where it is not the start every belt has. */
  width?: number;
  members?: readonly { name?: string }[];
}
export interface ListItem {
  body: number;
  place: string | null;
  look?: string | null;
  name?: string;
  drawn?: boolean;
}
/** Where `skyAt` writes (`makeSkyState`). */
export interface ListState {
  T: number;
  dir: Float64Array;
  day?: { sun: { x: number; y: number; z: number } };
}
type Loose = Record<string, unknown>;

// ---------------------------------------------------------------------------------------------
// one id for one body

export const isBodyKey = (id: unknown): boolean => typeof id === 'string' && id.startsWith('system:');
export const isHeldKey = (id: unknown): boolean => typeof id === 'string' && id.startsWith('held:');
export const heldKey = (world: string, id: string): string => `held:${world}:${id}`;
/** A space zone's sun, which every body of the zone is lit by. */
export const zoneSunKey = (zone: string): string => `sun:${zone}`;
export const isZoneSunKey = (id: unknown): boolean => typeof id === 'string' && id.startsWith('sun:space_');
/** A system body's id where no place of SWG's stands for it: `nth` 1, 2, ... for a pair's or a group's member, 0 for a body that is one. */
export const bodyKey = (system: string, body: string, nth = 0): string => `system:${system}:${ownKeyOf(body, nth)}`;

/** Which member of its own body the item `j` is (1, 2, ...), or 0 where the body is one. `kind` is that body's. */
export function memberOf(items: readonly { body: number | string }[], j: number, kind: string): number {
  if (kind !== 'group' && kind !== 'pair') return 0;
  let n = 1;
  for (let k = 0; k < j; k++) if (items[k].body === items[j].body) n++;
  return n;
}
/** The id of the model's item `j`: its place, else its body. */
function itemKey(M: ListModel, system: string, j: number): string {
  const it = M.items[j];
  return it.place ?? ownKey(M, system, j);
}
/** The item's own id, its place left aside. */
function ownKey(M: ListModel, system: string, j: number): string {
  const b = M.sys.bodies[M.items[j].body];
  return bodyKey(system, b.id, memberOf(M.items, j, b.kind));
}

/**
 * The id a body goes by now, from its place in the model: its item's, or its own where another body took its place, and one for
 * a whole belt or a whole group that is not drawn. What a pick is put back to when the body is given a place, or loses one.
 */
export function rowKey(M: ListModel, system: string, i: number, j: number): string {
  const b = M.sys.bodies[i];
  if (j < 0 || b.kind === 'belt' || (b.kind === 'group' && b.drawn === false)) return bodyKey(system, b.id);
  const it = M.items[j];
  if (it.place && !M.hidden.has(it.place) && it.drawn !== false && M.itemOf.get(it.place) !== j) return ownKey(M, system, j);
  return itemKey(M, system, j);
}

/** A picked id in a model: its body's index and its item's, or null where the model has no such body any more. */
export function findBody(M: ListModel, system: string, id: string): { i: number; j: number } | null {
  if (!isBodyKey(id)) {
    const j = M.itemOf.get(id);
    return j === undefined ? null : { i: M.items[j].body, j };
  }
  const pre = `system:${system}:`;
  if (!id.startsWith(pre)) return null;
  const rest = id.slice(pre.length);
  // the body's own id may hold a `#` itself, so the whole is tried first and the member's number after
  let i = M.sys.bodies.findIndex((b) => b.id === rest);
  let nth = 1;
  if (i < 0) {
    const cut = rest.lastIndexOf('#');
    nth = cut > 0 ? Number(rest.slice(cut + 1)) : NaN;
    if (!(nth >= 1)) return null;
    i = M.sys.bodies.findIndex((b) => b.id === rest.slice(0, cut));
    if (i < 0) return null;
  }
  if (i === M.worldI) return null;
  let n = 0;
  for (let j = 0; j < M.items.length; j++) if (M.items[j].body === i && ++n === nth) return { i, j };
  // a member too many is none; a body the model gives no item is itself
  return n > 0 ? null : { i, j: -1 };
}

// ---------------------------------------------------------------------------------------------
// the rows

export type Section = 'sky' | 'held' | 'swg' | 'system' | 'added' | 'off';
export interface SkyRow {
  id: string;
  section: Section;
  /** The kind in the list's words. */
  kind: string;
  name: string;
  /** Its body and item in the model, -1 for none. */
  i: number;
  j: number;
  place: string | null;
  /** The held body's own id. */
  held: string | null;
  belt: boolean;
  star: boolean;
  /** Why it is not in the sky: its Drawn tick is off, its place is hidden, another body takes its place, a group has no moon in it, SWG's own placements are put away; '' where it is. */
  why: '' | 'notDrawn' | 'hidden' | 'taken' | 'empty' | 'swgAway';
  /** The world whose sky this one copies, where the hide comes from: it is taken back there. */
  hiddenOn: string | null;
}
export interface ListPlace {
  id: string;
  kind: string;
  label?: string;
  shortLabel?: string;
  /** Not SWG's: a place of the owner's own. */
  invented?: boolean;
  /** No pack here holds it, so it has no direction of its own. */
  unplaced?: boolean;
  /** A world's own page, not a body. */
  stand?: boolean;
}

const KIND_WORD: Record<string, string> = { star: 'sun', pair: 'sun', group: 'moon', sun: 'sun', sun2: 'sun', moon2: 'moon', celestial: 'body', sheet: 'night picture' };
export const kindWord = (kind: string): string => KIND_WORD[kind] ?? kind;

/**
 * A sky's rows in the list's order: the system's drawn bodies in the system's own order (never by height, so no row jumps), its
 * belts after them, what is held still, SWG's own places the system does not name, the owner's own places, and last what is
 * hidden or not drawn. With no system SWG's places are the sky. A group that is not drawn is one row: one tick draws it whole.
 * `away` the places of SWG's put away with all its own.
 */
export function rowsFor(o: { model: ListModel | null; system?: string | null; places?: readonly ListPlace[]; held?: readonly { id: string; world: string; name: string }[]; away?: ReadonlySet<string> | null }): SkyRow[] {
  const M = o.model;
  const system = o.system ?? '';
  const sky: SkyRow[] = [];
  const belts: SkyRow[] = [];
  const off: SkyRow[] = [];
  const row = (id: string, section: Section, kind: string, name: string, more: Partial<SkyRow> = {}): SkyRow =>
    ({ id, section, kind: kindWord(kind), name, i: -1, j: -1, place: null, held: null, belt: false, star: false, why: '', hiddenOn: null, ...more });
  const named = new Set<string>();
  if (M) {
    for (const it of M.items) if (it.place) named.add(it.place);
    const B = M.sys.bodies;
    for (let i = 0; i < B.length; i++) {
      if (i === M.worldI) continue;
      const b = B[i];
      if (b.kind === 'belt') {
        const drawn = b.drawn !== false;
        const j = M.items.findIndex((it) => it.body === i);
        (drawn ? belts : off).push(row(rowKey(M, system, i, j), drawn ? 'sky' : 'off', 'belt', b.name || b.id, { i, j, belt: true, why: drawn ? '' : 'notDrawn' }));
        continue;
      }
      if (b.kind === 'group' && b.drawn === false) {
        const j = M.items.findIndex((it) => it.body === i);
        off.push(row(rowKey(M, system, i, j), 'off', 'moons', b.name || b.id, { i, j, why: 'notDrawn' }));
        continue;
      }
      // (a body the model gives no item, a group with no moon in it, is still a body to pick and fill)
      if (!M.items.some((it) => it.body === i)) { off.push(row(rowKey(M, system, i, -1), 'off', b.kind === 'group' ? 'moons' : b.kind, b.name || b.id, { i, why: 'empty' })); continue; }
      for (let j = 0; j < M.items.length; j++) {
        const it = M.items[j];
        if (it.body !== i) continue;
        const name = it.name || b.name || b.id;
        const more = { i, j, place: it.place, star: M.itemStar[j] === 1 };
        const id = rowKey(M, system, i, j);
        if (it.place && M.hidden.has(it.place)) off.push(row(id, 'off', b.kind, name, { ...more, why: 'hidden', hiddenOn: M.hiddenFrom?.get(it.place) ?? null }));
        else if (M.itemDrawn[j]) sky.push(row(id, 'sky', b.kind, name, more));
        // (the place is the other body's then, so this one goes by its own id)
        else off.push(row(id, 'off', b.kind, name, { ...more, why: it.place && it.drawn !== false && M.itemOf.get(it.place) !== j ? 'taken' : 'notDrawn' }));
      }
    }
  }
  const held = (o.held ?? []).map((h) => row(heldKey(h.world, h.id), 'held', 'held still', h.name, { held: h.id }));
  const swg: SkyRow[] = [];
  const added: SkyRow[] = [];
  for (const p of o.places ?? []) {
    if (p.stand || named.has(p.id) || p.unplaced) continue;
    // (the short words of SWG's places, "second moon", stand as a name in the list; a name of its files, or the owner's, is left as it is)
    const words = p.shortLabel || p.label || p.id;
    const name = !p.invented && /^[a-z][a-z ]*$/.test(words) ? words[0].toUpperCase() + words.slice(1) : words;
    const star = p.kind === 'sun' || p.kind === 'sun2';
    if (M?.hidden.has(p.id)) off.push(row(p.id, 'off', p.kind, name, { place: p.id, star, why: 'hidden', hiddenOn: M.hiddenFrom?.get(p.id) ?? null }));
    else if (p.invented) added.push(row(p.id, 'added', p.kind, name, { place: p.id, star }));
    else if (o.away?.has(p.id)) off.push(row(p.id, 'off', p.kind, name, { place: p.id, star, why: 'swgAway' }));
    else (M ? swg : sky).push(row(p.id, M ? 'swg' : 'sky', p.kind, name, { place: p.id, star }));
  }
  return [...sky, ...belts, ...held, ...swg, ...added, ...off];
}

/** A body of a zone's star system as the list reads it (`zoneWays.js`' `zoneBodies`). */
export interface ZoneListBody {
  id: string;
  i: number;
  j: number;
  name: string;
  kind: string;
  belt: boolean;
  /** SWG's place that stands for it, or ''. */
  pair: string;
  shown: boolean;
}
/**
 * A space zone's rows: its sun and SWG's own bodies, its star system's where they hang in it (`bodies`; none for a zone hung as
 * SWG has it), the owner's own, and last what was put out of its sky. One of the system's that a body of SWG's or of the owner's
 * stands for is that body's row and has none of its own. `away` SWG's own that do not hang in it: put away by the switch, or left
 * out of a zone in true orbit. `called` gives a place's name and kind in the list's words.
 */
export function zoneRowsFor(o: {
  zone: string;
  places: readonly ListPlace[];
  bodies?: readonly ZoneListBody[] | null;
  hide?: readonly string[] | null;
  away?: ReadonlySet<string> | null;
  called?: (p: ListPlace) => { name: string; kind: string };
}): SkyRow[] {
  const row = (id: string, section: Section, kind: string, name: string, more: Partial<SkyRow> = {}): SkyRow =>
    ({ id, section, kind: kindWord(kind), name, i: -1, j: -1, place: null, held: null, belt: false, star: false, why: '', hiddenOn: null, ...more });
  const swg: SkyRow[] = [row(zoneSunKey(o.zone), 'swg', 'star', 'The sun', { star: true })];
  const system: SkyRow[] = [];
  const belts: SkyRow[] = [];
  const added: SkyRow[] = [];
  const off: SkyRow[] = [];
  const hidden = new Set(o.hide ?? []);
  for (const p of o.places) {
    if (p.unplaced) continue;
    const { name, kind } = o.called ? o.called(p) : { name: p.shortLabel || p.label || p.id, kind: p.kind };
    if (hidden.has(p.id)) off.push(row(p.id, 'off', kind, name, { place: p.id, why: 'hidden' }));
    else if (o.away?.has(p.id)) off.push(row(p.id, 'off', kind, name, { place: p.id, why: 'swgAway' }));
    else (p.invented ? added : swg).push(row(p.id, p.invented ? 'added' : 'swg', kind, name, { place: p.id }));
  }
  for (const b of o.bodies ?? []) {
    if (b.pair) continue;
    const more = { i: b.i, j: b.j, belt: b.belt };
    if (b.shown) (b.belt ? belts : system).push(row(b.id, 'system', b.kind, b.name, more));
    else off.push(row(b.id, 'off', b.kind, b.name, { ...more, why: 'notDrawn' }));
  }
  return [...swg, ...system, ...belts, ...added, ...off];
}

// ---------------------------------------------------------------------------------------------
// a belt

/** Where a world stands to a belt: inside it, its dust on every side; within its ring; or outside it. */
export type Stand = 'inside' | 'within' | 'outside';
/**
 * The one judgement of it: the world `away` from the belt's middle, the belt at `radius`, reaching `width` of that to each side
 * (its own, or what every belt starts at). The list, the head and the belt's page all say what follows from this.
 */
export function beltStand(away: number, radius: number, width: number | undefined): Stand {
  if (Math.abs(away - radius) < (width ?? (DIALS.beltWidth.start as number)) * radius) return 'inside';
  return away < radius ? 'within' : 'outside';
}
/** A belt seen from where we stand: the stretch of it to look for (a direction in the sky), and how we stand to it. */
export interface Stretch { x: number; y: number; z: number; stand: Stand }
const NUM = new Float64Array(BELT_STRIDE);
/**
 * The stretch of belt body `i` to look for at the state's moment; a belt has no one direction. From inside it or within its ring it
 * goes all round the sky, and that is its nearest stretch away from its middle, laid in its own plane, where its rocks face us lit.
 * From outside it is an arc about its middle: the point of it that stands highest, which is the end that is up after dusk. (Its
 * item's direction is a point on its orbit where nothing stands.)
 */
export function beltStretch(M: ListModel, st: ListState, i: number, into: Stretch = { x: 0, y: 1, z: 0, stand: 'within' }): Stretch {
  beltNumbersInto(M as never, st as never, i, NUM, 0);
  const nx = NUM[0], ny = NUM[1], nz = NUM[2];
  into.stand = beltStand(NUM[6], NUM[7], M.sys.bodies[i].width);
  if (into.stand === 'outside') return highestOfRing(into);
  let x = -NUM[3], y = -NUM[4], z = -NUM[5];
  const d = x * nx + y * ny + z * nz;
  x -= d * nx; y -= d * ny; z -= d * nz;
  const l = Math.sqrt(x * x + y * y + z * z);
  // straight over the plane from its middle every stretch is as near: away from the middle then
  if (l < 1e-9) { into.x = -NUM[3]; into.y = -NUM[4]; into.z = -NUM[5]; return into; }
  into.x = x / l; into.y = y / l; into.z = z / l;
  return into;
}
/** The way to the point of the ring in `NUM` that stands highest in the sky: a walk round it, and the best step halved. */
function highestOfRing(into: Stretch): Stretch {
  const nx = NUM[0], ny = NUM[1], nz = NUM[2], cx = NUM[3] * NUM[6], cy = NUM[4] * NUM[6], cz = NUM[5] * NUM[6], r = NUM[7];
  // two units square to the plane's normal and to each other
  const ax = Math.abs(ny) < 0.9 ? 0 : 1, ay = 1 - ax;
  let ux = ay * nz, uy = -ax * nz, uz = ax * ny - ay * nx;
  const ul = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
  ux /= ul; uy /= ul; uz /= ul;
  const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
  const look = (a: number): number => {
    const c = r * Math.cos(a), s = r * Math.sin(a);
    into.x = cx + c * ux + s * vx; into.y = cy + c * uy + s * vy; into.z = cz + c * uz + s * vz;
    const l = Math.sqrt(into.x * into.x + into.y * into.y + into.z * into.z) || 1;
    into.x /= l; into.y /= l; into.z /= l;
    return into.y;
  };
  let step = (2 * Math.PI) / 36, best = 0, top = -2;
  for (let k = 0; k < 36; k++) { const h = look(k * step); if (h > top) { top = h; best = k * step; } }
  while (step > 1e-4) {
    step /= 2;
    for (const a of [best - step, best + step]) { const h = look(a); if (h > top) { top = h; best = a; } }
  }
  look(best);
  return into;
}
/** The belt's plane as the sky shows it: its normal (a unit, in the sky). Every direction square to it is on the plane's line. */
export function beltNormal(M: ListModel, st: ListState, i: number): { x: number; y: number; z: number } {
  beltNumbersInto(M as never, st as never, i, NUM, 0);
  return { x: NUM[0], y: NUM[1], z: NUM[2] };
}

// ---------------------------------------------------------------------------------------------
// over the horizon, and under it

/** The world's whole day in the model's own time, its hour at a time, and the first time from `T` on at which it is `hour`. */
const dayLength = (M: ListModel): number => (M.version === 2 ? M.dayDays ?? 1 : 1);
export const hourOf = (M: ListModel, T: number): number => (M.version === 2 ? localHour(M as never, T) : hoursOf(T));
function nextAtHour(M: ListModel, T: number, hour: number): number {
  const at = M.version === 2 ? timeAtHour(M as never, T, hour) : dayOf(T) + dayShare(hour);
  return at < T - 1e-9 ? at + dayLength(M) : at;
}

const isBelt = (M: ListModel, j: number): boolean => M.sys.bodies[M.items[j].body]?.kind === 'belt';
const S: Stretch = { x: 0, y: 1, z: 0, stand: 'within' };
/** The sine of an item's height at the state's moment (a belt's by its stretch). */
const sineOf = (M: ListModel, st: ListState, j: number): number => (isBelt(M, j) ? beltStretch(M, st, M.items[j].body, S).y : st.dir[3 * j + 1]);
/** An item's height now, in degrees. */
export function heightOf(M: ListModel, st: ListState, j: number): number {
  const s = sineOf(M, st, j);
  return (Math.asin(s < -1 ? -1 : s > 1 ? 1 : s) * 180) / Math.PI;
}

/** How finely a day is stepped for the crossings: a quarter of an hour of the world's own. */
export const DAY_STEPS = 96;
/** How many of its days ahead a body that does not cross in the first is looked for. */
export const FAR_DAYS = 40;
export interface Crossing {
  /** Over the horizon now (the middle of its disc). */
  up: boolean;
  /** The model's time of its next crossing: it sets then where it is up, rises where it is not; null for none within `FAR_DAYS`. */
  at: number | null;
}
/**
 * Each item's next crossing of the horizon from `T`: the day stepped, and the gap a height changed sign in halved until the
 * moment is known to a tenth of a second. Only what did not cross in the first day is looked for farther on. `st` is a state of
 * the list's own (`makeSkyState`), left at no moment anyone else reads.
 */
export function crossings(M: ListModel, st: ListState, T: number, farDays = FAR_DAYS): Crossing[] {
  const m = M.m;
  const step = dayLength(M) / DAY_STEPS;
  skyAt(M as never, T, st as never);
  const out: Crossing[] = [];
  for (let j = 0; j < m; j++) out.push({ up: sineOf(M, st, j) > 0, at: null });
  let left = m;
  const found: number[] = [];
  for (let k = 1; k <= farDays * DAY_STEPS && left > 0; k++) {
    skyAt(M as never, T + k * step, st as never);
    found.length = 0;
    for (let j = 0; j < m; j++) if (out[j].at === null && sineOf(M, st, j) > 0 !== out[j].up) found.push(j);
    for (const j of found) {
      let lo = T + (k - 1) * step;
      let hi = T + k * step;
      while (hi - lo > 1e-6) {
        const mid = (lo + hi) / 2;
        skyAt(M as never, mid, st as never);
        if (sineOf(M, st, j) > 0 === out[j].up) lo = mid;
        else hi = mid;
      }
      out[j].at = hi;
      left--;
    }
  }
  return out;
}

/** The sun's height (a sine) under which the sky is dark enough for a body to stand out: 12 degrees under the horizon. */
const DARK = -Math.sin((12 * Math.PI) / 180);
/** How high a body must stand (a sine) for a dark hour to be worth more than a high one by day: 5 degrees, clear of the ground's haze. */
const CLEAR = Math.sin((5 * Math.PI) / 180);
const sunSine = (M: ListModel, st: ListState): number => {
  if (st.day) return st.day.sun.y;
  const j = M.items.findIndex((it) => it.body === M.sunI);
  return j < 0 ? -1 : st.dir[3 * j + 1];
};
export interface Best {
  /** The model's time, on a whole quarter of the world's own hour. */
  T: number;
  hour: number;
  /** Its height then, degrees. */
  height: number;
  dark: boolean;
  /** For a belt: a moon is up then, whose light hides it (no night without one was found). */
  moon: boolean;
}

/**
 * A body that hides a belt by its light or its disc: any but a star or a belt, this many degrees across or more, with any of it over
 * the horizon (a large moon half risen stands before a belt as a dark disc, before it lights anything).
 */
const LIGHTS_FROM = 1;
function moonUp(M: ListModel, st: ListState): boolean {
  for (let k = 0; k < M.items.length; k++) {
    const place = M.items[k].place, size = M.itemSize?.[k] ?? 0;
    if (M.itemDrawn[k] && !M.itemStar[k] && !(place && M.hidden.has(place)) && !isBelt(M, k) && size >= LIGHTS_FROM && st.dir[3 * k + 1] > -Math.sin((size * Math.PI) / 360)) return true;
  }
  return false;
}
/** How many days of the world ahead a night with no moon up is looked for (twenty real days at a four hour day: a moon's whole round and more). */
export const MOONLESS_DAYS = 120;
/** A belt with no moon up is worth waiting for once it stands this share as high as on the first night. */
const HIGH_ENOUGH = 0.7;
/**
 * When a belt is best seen. Its light is about the faintest thing in the sky, so only a dark hour counts, and one with no moon up
 * before any other: the highest such hour of the first day on which it stands nearly as high as it can, else the highest of those
 * looked at, else its highest dark hour with the moon that is always there. Null where it is never up in the dark.
 */
function bestOfBelt(M: ListModel, st: ListState, j: number, T: number): Best | null {
  const L = dayLength(M);
  const at = (t: number, hour: number, s: number, moon: boolean): Best => ({ T: t, hour, height: (Math.asin(s > 1 ? 1 : s) * 180) / Math.PI, dark: true, moon });
  let first: Best | null = null, clear: Best | null = null;
  let tall = 0, top = 0, firstDay = -1, clearDay = -1;
  for (let d = 0; d < MOONLESS_DAYS; d++) {
    for (let q = 0; q < DAY_STEPS; q++) {
      const hour = (24 * q) / DAY_STEPS;
      const t = nextAtHour(M, T, hour) + d * L;
      skyAt(M as never, t, st as never);
      if (sunSine(M, st) >= DARK) continue;
      const s = sineOf(M, st, j);
      if (s <= 0) continue;
      if (firstDay < 0) firstDay = d;
      const no = !moonUp(M, st);
      if (d === firstDay && s > tall) { tall = s; first = at(t, hour, s, !no); }
      // (a later day is taken for a real gain in height alone, a degree or so)
      if (no && s > top + (clear !== null && clearDay !== d ? 0.02 : 0)) { top = s; clearDay = d; clear = at(t, hour, s, false); }
    }
    if (firstDay >= 0 && clear !== null && top >= HIGH_ENOUGH * tall) break;
  }
  return clear ?? first;
}

/**
 * When an item is best seen: over the next day of the world, the quarter hour at which it stands highest in a dark sky (a star:
 * highest at all). Where it is never up in the dark, its highest by day; where it is not up in this day at all, the first day
 * within `farDays` in which it is; null where it never is. A belt has a rule of its own (`bestOfBelt`).
 */
export function bestTime(M: ListModel, st: ListState, j: number, T: number, farDays = FAR_DAYS): Best | null {
  if (isBelt(M, j)) return bestOfBelt(M, st, j, T);
  const star = M.itemStar[j] === 1;
  const L = dayLength(M);
  for (let d = 0; d < farDays; d++) {
    let best: Best | null = null;
    let top = -2;
    for (let q = 0; q < DAY_STEPS; q++) {
      const hour = (24 * q) / DAY_STEPS;
      const t = nextAtHour(M, T, hour) + d * L;
      skyAt(M as never, t, st as never);
      const s = sineOf(M, st, j);
      if (s <= 0) continue;
      const sun = sunSine(M, st);
      const dark = sun < DARK;
      // dark and clear of the ground first (3), then night (2), then any hour; the height within each
      const rank = star ? s : (dark && s > CLEAR ? 4 : sun < 0 && s > CLEAR ? 2 : 0) + s;
      if (rank > top) {
        top = rank;
        best = { T: t, hour, height: (Math.asin(s > 1 ? 1 : s) * 180) / Math.PI, dark, moon: false };
      }
    }
    if (best) return best;
  }
  return null;
}

/**
 * Where on its orbit a new body starts: over the horizon at `T` and clear of every body already up, so it is seen as soon as it
 * is added. `modelAt` gives the system's model with the body's start at an angle. Every 15 degrees is looked at; one that is up
 * nowhere on its orbit starts where it stands highest.
 */
export function clearStart(modelAt: (start: number) => ListModel, id: string, T: number): number {
  let best = 0;
  let top = -Infinity;
  // (from -180 up, as its dial goes and the file keeps it)
  for (let start = -180; start < 180; start += 15) {
    const M = modelAt(start);
    const j = M.items.findIndex((it) => M.sys.bodies[it.body].id === id);
    if (j < 0) return 0;
    const st = listState(M);
    skyAt(M as never, T, st as never);
    const d = st.dir;
    let room = 180;
    for (let k = 0; k < M.items.length; k++) {
      if (M.items[k].body === M.items[j].body || !M.itemDrawn[k] || isBelt(M, k)) continue;
      const dot = d[3 * j] * d[3 * k] + d[3 * j + 1] * d[3 * k + 1] + d[3 * j + 2] * d[3 * k + 2];
      room = Math.min(room, (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI - (M.itemSize?.[k] ?? 1) / 2);
    }
    const height = heightOf(M, st, j);
    // up clear of the ground first, then as high and as far from the others as 40 degrees, where more of either is no better seen
    const rank = height < 10 ? height - 100 : Math.min(height, 40) + Math.min(room, 40);
    if (rank > top + 1e-9) { top = rank; best = start; }
  }
  return best;
}

/** The same two answers under SWG's own rule, whose sky goes by the hour alone: `upAt(hour)` whether SWG shows it, `heightAt(hour)` how high. */
export function ruleCrossing(upAt: (hour: number) => boolean, hour: number): Crossing {
  const up = upAt(hour);
  for (let k = 1; k <= DAY_STEPS; k++) {
    if (upAt((hour + (24 * k) / DAY_STEPS) % 24) === up) continue;
    let lo = hour + (24 * (k - 1)) / DAY_STEPS;
    let hi = hour + (24 * k) / DAY_STEPS;
    while (hi - lo > 1e-4) {
      const mid = (lo + hi) / 2;
      if (upAt(mid % 24) === up) lo = mid;
      else hi = mid;
    }
    return { up, at: hi % 24 };
  }
  return { up, at: null };
}
export function ruleBest(upAt: (hour: number) => boolean, heightAt: (hour: number) => number, darkAt: (hour: number) => boolean, star: boolean): number | null {
  let best: number | null = null;
  let top = -Infinity;
  for (let q = 0; q < DAY_STEPS; q++) {
    const hour = (24 * q) / DAY_STEPS;
    if (!upAt(hour)) continue;
    const h = heightAt(hour);
    const rank = h + (!star && darkAt(hour) ? 200 : 0);
    if (rank > top) {
      top = rank;
      best = hour;
    }
  }
  return best;
}

/** A state of the list's own for a model: the page's and the view's stand at the moment on show and are never moved by it. */
export const listState = (M: ListModel): ListState => makeSkyState(M as unknown as Loose) as unknown as ListState;

// ---------------------------------------------------------------------------------------------
// the words

/** A wait in real time: "in 19 min", "in 1 h 44 min", "in 3 days"; `long` in whole words for the body's page. */
export function waitWords(days: number, long = false): string {
  const min = Math.round(days * 1440);
  if (min < 1) return 'in a moment';
  const u = (n: number, one: string, short: string): string => (long ? `${n} ${one}${n === 1 ? '' : 's'}` : `${n} ${short}`);
  if (min < 60) return `in ${u(min, 'minute', 'min')}`;
  const h = Math.floor(min / 60);
  if (h < 48) return `in ${u(h, 'hour', 'h')}${min % 60 ? ' ' + u(min % 60, 'minute', 'min') : ''}`;
  const d = Math.round(min / 1440);
  return `in ${d} days`;
}
/** The chip of a body with a height: "Up 64°", "Below 24°", "Always up", "Never up", "Still 30°". */
export function heightChip(up: boolean, height: number, crosses: boolean, still: boolean): string {
  if (still && up) return `Still ${Math.round(height)}°`;
  if (!crosses) return up ? 'Always up' : 'Never up';
  return up ? `Up ${Math.round(height)}°` : `Below ${Math.round(Math.abs(height))}°`;
}
