// The rules of a kept ride or ship, each as one plain question: whether it is a wreck, whether it can be called from where one stands,
// where it is repaired and for how long, what is left of a ship that was blown up, and what its droid has mended meanwhile.
//
// What a player has is never lost. A ride that is destroyed is a wreck in the datapad: it cannot be called, and a garage makes it
// whole. So that nobody is left standing in a desert, a wreck can be got going once where it is, and then limps until a garage has had
// it. A ship is never a wreck at all: it comes back with parts broken and flies with what is left.
//
// Pure. Rule for this folder (node runs it with type stripping): every value import with its `.ts`.

import type { OwnState, ShipHurt } from './record.ts';
import type { KeptTune } from './ownTune.ts';

/** What the rules tell apart: what is ridden (a machine or an animal) and what is flown. */
export type CallKind = 'ride' | 'animal' | 'ship';

/** How whole a thing is, 0 to 1. */
export const wholeness = (s: OwnState | undefined): number => Math.max(0, Math.min(1, (s?.hp ?? 100) / 100));
/** A ride with nothing left of it. A ship is never one. */
export const isWreck = (kind: CallKind, s: OwnState | undefined): boolean => kind !== 'ship' && (s?.hp ?? 100) <= 0;
/** Got going where it lay, and not at a garage since. */
export const limps = (kind: CallKind, s: OwnState | undefined): boolean => kind !== 'ship' && s?.field === 1 && !isWreck(kind, s);
/** Whether a wreck can be got going where one stands: once, until a garage has had it. */
export const canPatch = (kind: CallKind, s: OwnState | undefined, t: KeptTune): boolean => t.field && isWreck(kind, s) && s?.field !== 1;
/** Whether anything about it wants repairing. */
export const isHurt = (s: OwnState | undefined): boolean => wholeness(s) < 1 || s?.field === 1 || !!s?.hurt;

/** Where the one who calls is, and what they are doing. */
export interface CallSpot {
  /** Falling dead, on a journey, in a jump: no time for it. */
  away: boolean;
  space: boolean;
  indoors: boolean;
  /** In the rooms of a ship. */
  aboard: boolean;
  /** At the controls of something, or on its back. */
  riding: boolean;
  rope: boolean;
  /** On a ledge, a wall, a bar or a ladder. */
  hanging: boolean;
  water: boolean;
}

/**
 * Why a thing cannot be called just now, in words, or '' when it can. Whether there is room for it is asked where it is stood, once it
 * is known how big it is (`NO_ROOM`).
 */
export function whyNotCall(kind: CallKind, s: OwnState | undefined, at: CallSpot): string {
  if (at.away) return "That can't be called just now.";
  if (isWreck(kind, s)) return kind === 'animal' ? 'It is badly hurt: a garage can see to it.' : "It's a wreck: a garage can repair it.";
  if (at.riding) return "Get off what you're on first.";
  if (at.aboard) return 'Not in here: leave the ship first.';
  if (at.rope) return 'Not on the rope.';
  if (at.hanging) return 'Not while you hang on.';
  if (kind !== 'ship') {
    if (at.space) return "There's nothing to ride on out here.";
    if (at.indoors) return 'Not indoors: call it outside.';
    if (at.water) return 'Not in the water.';
  }
  return '';
}
export const NO_ROOM = "There's no room for it here.";

/** What holds for every ride wherever it is: what a held key says before a ring is shown, so nobody chooses for nothing. */
export const whyNoRing = (at: CallSpot): string => whyNotCall('ride', undefined, at);

// --- repairs ---------------------------------------------------------------------------------------------------------

/** A place that repairs: a garage, for rides; a starport, for ships, and for rides where no garage is near it. */
export interface MendPlace {
  kind: 'garage' | 'starport';
  name: string;
  x: number;
  z: number;
}

/**
 * The places of a world that repair, from what its pack lists (the services of its map and its ports, both in one frame). The same
 * house listed twice is one.
 */
export function mendPlaces(services: readonly { kind: string; x: number; z: number }[], ports: readonly { kind: string; name?: string; x: number; z: number }[]): MendPlace[] {
  const out: MendPlace[] = [];
  for (const s of services) if (s.kind === 'garage' && !out.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < 5)) out.push({ kind: 'garage', name: 'the garage', x: s.x, z: s.z });
  for (const p of ports) if (p.kind === 'starport') out.push({ kind: 'starport', name: p.name || 'the starport', x: p.x, z: p.z });
  return out;
}

/** Whether a place repairs a kind: a starport has the ships, and the rides where no garage stands near it. */
export function mends(place: MendPlace, kind: CallKind, places: readonly MendPlace[], t: KeptTune): boolean {
  if (kind === 'ship') return place.kind === 'starport';
  return place.kind === 'garage' || !places.some((g) => g.kind === 'garage' && Math.hypot(g.x - place.x, g.z - place.z) <= t.garageNear);
}

/** The nearest place that repairs a kind, how far off it is and whether one stands at it; null where the world has none. */
export function nearestMend(places: readonly MendPlace[], kind: CallKind, x: number, z: number, t: KeptTune): { place: MendPlace; metres: number; here: boolean } | null {
  let best: { place: MendPlace; metres: number; here: boolean } | null = null;
  for (const place of places) {
    if (!mends(place, kind, places, t)) continue;
    const metres = Math.hypot(place.x - x, place.z - z);
    const here = metres <= (place.kind === 'garage' ? t.garageReach : t.portReach);
    // One that is stood at wins over one whose middle is nearer.
    if (!best || (here && !best.here) || (here === best.here && metres < best.metres)) best = { place, metres, here };
  }
  return best;
}

/** How many parts of a ship are broken, and how many are hurt. */
export function partsOf(s: OwnState | undefined): { broken: string[]; hurt: string[] } {
  const broken: string[] = [];
  const hurt: string[] = [];
  for (const [slot, left] of Object.entries(s?.hurt?.parts ?? {})) (left <= 0 ? broken : hurt).push(slot);
  return { broken, hurt };
}

/** What making a thing whole takes: seconds, and credits. A scratch takes a moment; a limping ride is as much work as a wreck. */
export function mendWork(kind: CallKind, s: OwnState | undefined, t: KeptTune): { seconds: number; credits: number } {
  if (kind === 'ship') {
    const { broken, hurt } = partsOf(s);
    const parts = broken.length + hurt.length * 0.5 + (wholeness(s) < 1 || (s?.hurt && Math.min(...s.hurt.armour) < 1) ? 1 : 0);
    return { seconds: parts * t.partSeconds, credits: Math.round(parts * t.partPrice) };
  }
  const share = s?.field === 1 ? 1 : 1 - wholeness(s);
  return { seconds: share * t.garageSeconds, credits: Math.round(share * t.garagePrice) };
}

// --- ships -----------------------------------------------------------------------------------------------------------

/** A ship's fight as it is carried from one hull to another, as shares (`ShipCombat.shares`, whose record this is a part of). */
export interface ShipShares {
  shield: [number, number];
  armour: [number, number];
  chassis: number;
  parts: { slot: string; share: number; down: boolean }[];
  sinceHit: number;
  boost: number;
}

/** What of a ship's fight is worth keeping: its hull, and its armour and parts where they are not whole. Shields and boost come back by themselves. */
export function keptOf(c: ShipShares): { hp: number; hurt: ShipHurt | null } {
  const parts: Record<string, number> = {};
  for (const p of c.parts) if (p.down || p.share < 1) parts[p.slot] = p.down ? 0 : Math.max(0.01, p.share);
  const hurt = { armour: [c.armour[0], c.armour[1]] as [number, number], parts };
  return { hp: Math.max(1, c.chassis * 100), hurt: c.armour[0] < 1 || c.armour[1] < 1 || Object.keys(parts).length ? hurt : null };
}

/** A kept state as the fight a hull is given: the shields up but for a broken generator, the rest as it was. */
export function sharesOf(s: OwnState | undefined): ShipShares {
  const h = s?.hurt;
  const parts = Object.entries(h?.parts ?? {}).map(([slot, share]) => ({ slot, share, down: share <= 0 }));
  const up = parts.some((p) => p.slot === 'shield_0' && p.down) ? 0 : 1;
  return { shield: [up, up], armour: [h?.armour[0] ?? 1, h?.armour[1] ?? 1], chassis: Math.max(0.01, wholeness(s)), parts, sinceHit: 1e9, boost: 1 };
}

/** Which parts go first when a ship is blown up, and which its droid sees to first: what it cannot fly or live without comes last, and first. */
const GOES = ['shield_0', 'weapon_0', 'booster', 'capacitor', 'droid_interface', 'weapon_1', 'reactor', 'weapon_2', 'engine'];
const SEEN_TO = ['engine', 'reactor', 'shield_0', 'weapon_0', 'capacitor', 'booster', 'droid_interface'];
const rank = (order: readonly string[], slot: string): number => (order.includes(slot) ? order.indexOf(slot) : order.length);

/**
 * What a ship that was blown up comes back with: some of its hull, no armour, every part that was broken or badly hurt broken, and a few
 * more until `shipBroken` are, the engine last of all. Never nothing: it flies.
 */
export function blownUp(c: ShipShares, t: KeptTune): { hp: number; hurt: ShipHurt } {
  const parts: Record<string, number> = {};
  const slots = c.parts.map((p) => p.slot);
  let broken = 0;
  for (const p of c.parts) {
    if (p.down || p.share < 0.5) {
      parts[p.slot] = 0;
      broken++;
    } else if (p.share < 1) parts[p.slot] = p.share;
  }
  for (const slot of [...slots].sort((a, b) => rank(GOES, a) - rank(GOES, b))) {
    if (broken >= t.shipBroken) break;
    if (parts[slot] === 0) continue;
    parts[slot] = 0;
    broken++;
  }
  return { hp: t.shipHull * 100, hurt: { armour: [0, 0], parts } };
}

/**
 * What a ship's droid has mended since `since`: a broken part at a time, each got back to a share of itself; its hull, its armour and
 * the rest of each part are a starport's work. Answers the new state of its parts and the moment the next one is counted from, or null
 * while nothing has changed.
 */
export function droidMends(hurt: ShipHurt | undefined, since: number, now: number, t: KeptTune): { hurt: ShipHurt; since: number; mended: string[] } | null {
  const broken = Object.entries(hurt?.parts ?? {}).filter(([, left]) => left <= 0).map(([slot]) => slot);
  const n = Math.min(broken.length, Math.floor((now - since) / (t.droidSeconds * 1000)));
  if (!hurt || !(n > 0)) return null;
  const mended = broken.sort((a, b) => rank(SEEN_TO, a) - rank(SEEN_TO, b)).slice(0, n);
  const parts = { ...hurt.parts };
  for (const slot of mended) parts[slot] = t.droidShare;
  return { hurt: { armour: [hurt.armour[0], hurt.armour[1]], parts }, since: since + n * t.droidSeconds * 1000, mended };
}

const PART_WORDS: Record<string, string> = { engine: 'engine', reactor: 'reactor', capacitor: 'capacitor', booster: 'booster', droid_interface: 'droid socket', bridge: 'bridge', hangar: 'hangar' };

/** A part of a ship in a word a player knows: 'engine', 'shield', 'gun 2', 'front armour'. */
export function partWord(slot: string): string {
  const weapon = /^weapon_(\d+)$/.exec(slot);
  if (weapon) return `gun ${Number(weapon[1]) + 1}`;
  if (/^shield/.test(slot)) return 'shield';
  const armour = /^armor_(\d+)$/.exec(slot);
  if (armour) return armour[1] === '0' ? 'front armour' : 'rear armour';
  return PART_WORDS[slot] ?? slot.replace(/_/g, ' ');
}
