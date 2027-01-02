// What the datapad says: which rows stand in its list, where each thing is in words, what is known of the one that is picked and which
// buttons it has, the one somebody came for first. Every sentence of the window is made here, so a test reads them all.
//
// The list is the player's own: he puts a thing in it and takes it out again. It says "kept", never "bought" or "yours", until a thing
// costs something. What cannot be done just now says why under its button; what there is no such thing for has no button.
//
// Pure: no page. Rule for this folder (node runs it with type stripping): every value import with its `.ts`.

import { KEPT_TUNE } from './ownTune.ts';
import { canPatch, isHurt, isWreck, limps, mendWork, partWord, partsOf, whyNotCall, wholeness, type CallKind, type CallSpot, type MendPlace } from './rules.ts';
import { WHEEL_PLACES, type OwnRecord, type OwnThing } from './record.ts';
import type { MendJob } from './ownPlay.ts';

/** What a button does, as the window hands it to the game. */
export type PadDo = 'keep' | 'call' | 'lend' | 'away' | 'map' | 'garage' | 'mend' | 'field' | 'fit' | 'build' | 'house' | 'drop' | 'fav';

export interface PadAct {
  do: PadDo;
  label: string;
  /** Why it cannot be pressed now, said on the button's own line; absent, it can. */
  why?: string;
  /** The one this window is opened for. */
  main?: true;
  /** Asked twice: a second press does it. */
  sure?: string;
}

/** One line of the list. `key` is the thing's name, or `beside`, `house:<id>`, `lend:ship`, `lend:ride` for what is not a thing of the record. */
export interface PadRow {
  key: string;
  name: string;
  where: string;
  tone: '' | 'bad' | 'dim';
  fav: boolean;
  fresh: boolean;
}
export interface PadGroup {
  title: string;
  rows: PadRow[];
}
export interface PadFacts {
  key: string;
  name: string;
  /** What it is, in a line. */
  line: string;
  /** How whole it is, 0 to 1; null for what does not wear. */
  whole: number | null;
  facts: [string, string][];
  acts: PadAct[];
  /** A sentence under the buttons. */
  note: string;
  /** A repair of this one under way: how far, 0 to 1, and its words. */
  work: { share: number; words: string } | null;
}
export interface PadModel {
  groups: PadGroup[];
  picked: PadFacts | null;
  /** The six of the ring, by name; null for an empty place. */
  ring: ({ name: string; here: boolean } | null)[] | null;
  foot: string;
}

/** A house standing on this world, as the game lists the player's own. */
export interface PadHouse {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Kept by a server, for this character; else by this browser, for all who play here. */
  shared: boolean;
}

/** What the window is made from, besides the record: asked as it is drawn. */
export interface PadWorld {
  rec: OwnRecord;
  /** The world's edit key, and a world's name by it. */
  world: string;
  worldName(key: string): string;
  me: { x: number; z: number };
  spot: CallSpot;
  about(t: OwnThing): { name: string; kind: CallKind; line: string; facts: [string, string][]; fits: boolean } | null;
  /** Where a thing stands while it is out. */
  out(thing: string): { x: number; z: number; ridden: boolean } | null;
  houses: readonly PadHouse[];
  deed(id: string): { name: string; line: string; why: string } | null;
  mend(t: OwnThing): { place: MendPlace; metres: number; here: boolean } | null;
  job: MendJob | null;
  calling: string;
  /** What the player rides or stands beside and has not kept. */
  beside: { name: string; line: string } | null;
  /** Whether the developer's tools are here, whose garage gives anything. */
  tools: boolean;
  /** The key of the datapad and of those tools, as a cap; '' for none. */
  key: string;
  toolsKey: string;
}

const EIGHT = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

/** A way and how far, from a difference in the game's frame, whose x runs to the west: '60 m west'. */
export function wayWords(dx: number, dz: number): string {
  const d = Math.hypot(dx, dz);
  const far = d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.max(1, Math.round(d))} m`;
  return `${far} ${EIGHT[(Math.round(Math.atan2(-dx, dz) / (Math.PI / 4)) + 8) % 8]}`;
}

const broken = (n: number): string => `${n} part${n === 1 ? '' : 's'} broken`;

/** Where a ride or a ship is, in one line. */
function whereOf(w: PadWorld, t: OwnThing, kind: CallKind): { where: string; tone: PadRow['tone'] } {
  const s = w.rec.state[t.thing];
  if (w.calling === t.thing) return { where: 'On its way', tone: '' };
  const bad = partsOf(s).broken.length;
  const after = limps(kind, s) ? ', limping' : bad ? `, ${broken(bad)}` : '';
  const out = w.out(t.thing);
  if (out) return { where: `${out.ridden ? "You're on it" : `${kind === 'ship' ? 'Landed' : 'Parked'}, ${wayWords(out.x - w.me.x, out.z - w.me.z)}`}${after}`, tone: after ? 'bad' : '' };
  if (isWreck(kind, s)) return { where: kind === 'animal' ? 'Badly hurt' : 'A wreck', tone: 'bad' };
  if (s?.at) return { where: `${s.at.world === w.world ? `Left ${wayWords(s.at.p[0] - w.me.x, s.at.p[2] - w.me.z)}` : `Left on ${w.worldName(s.at.world)}`}${after}`, tone: after ? 'bad' : '' };
  return { where: `Put away${after}`, tone: after ? 'bad' : 'dim' };
}

/** The list, in the order it is read: what stands beside you and is not kept, then the rides, the ships, the buildings and deeds. */
export function padGroups(w: PadWorld): PadGroup[] {
  const groups: PadGroup[] = [];
  if (w.beside) groups.push({ title: 'Beside you', rows: [{ key: 'beside', name: w.beside.name, where: 'Not in your datapad', tone: '', fav: false, fresh: false }] });
  const rows = (kind: string): PadRow[] => {
    const list = w.rec.things.filter((t) => t.kind === kind).map((t) => {
      const a = w.about(t);
      const m = w.rec.marks[t.thing];
      return { key: t.thing, name: a?.name ?? t.id.replace(/_/g, ' '), ...(a ? whereOf(w, t, a.kind) : { where: "This install hasn't got it", tone: 'dim' as const }), fav: m?.fav === 1, fresh: m?.fresh === 1, got: t.got };
    });
    // The starred first, then in the order they were kept: a list that sorts itself by where things are would move under the hand.
    return list.sort((a, b) => Number(b.fav) - Number(a.fav) || a.got - b.got).map(({ got: _, ...row }) => row);
  };
  const rides = rows('ride');
  // Without the garage of the tools and with nothing kept, one is lent: nobody is without a ride or a ship.
  if (!rides.length && !w.tools) rides.push({ key: 'lend:ride', name: 'A speeder to borrow', where: 'Until you keep one', tone: 'dim', fav: false, fresh: false });
  const ships = rows('ship');
  if (!ships.length && (!w.tools || w.spot.space)) ships.push({ key: 'lend:ship', name: 'A ship to borrow', where: 'Until you keep one', tone: 'dim', fav: false, fresh: false });
  if (rides.length) groups.push({ title: 'Rides and animals', rows: rides });
  if (ships.length) groups.push({ title: 'Ships', rows: ships });
  const homes: PadRow[] = w.houses.map((h) => ({ key: `house:${h.id}`, name: h.name, where: `Standing, ${wayWords(h.x - w.me.x, h.z - w.me.z)}`, tone: '', fav: false, fresh: false }));
  const here = new Set(w.houses.map((h) => h.id));
  for (const t of w.rec.things) {
    if (t.kind !== 'deed') continue;
    const s = w.rec.state[t.thing];
    if (s?.house && here.has(s.house)) continue;
    const name = w.deed(t.id)?.name ?? t.id.replace(/_/g, ' ');
    homes.push({ key: t.thing, name, where: s?.house ? `Standing on ${w.worldName(s.at?.world ?? '')}` : 'A deed, not put down yet', tone: s?.house ? '' : 'dim', fav: w.rec.marks[t.thing]?.fav === 1, fresh: w.rec.marks[t.thing]?.fresh === 1 });
  }
  if (homes.length) groups.push({ title: 'Buildings and deeds', rows: homes });
  return groups;
}

const credits = (n: number): string => (n > 0 ? `, ${n.toLocaleString('en-US')} credits` : '');
const act = (d: PadDo, label: string, why = '', main = false): PadAct => ({ do: d, label, ...(why ? { why } : {}), ...(main ? { main: true as const } : {}) });
const DROP: PadAct = { do: 'drop', label: 'Take it off the list', sure: 'Press again to take it off' };

/** What is known of the one that is picked, and what can be done with it. */
export function padFacts(w: PadWorld, key: string): PadFacts | null {
  const base = { key, whole: null, facts: [], note: '', work: null };
  if (key === 'beside') return w.beside ? { ...base, name: w.beside.name, line: w.beside.line, acts: [act('keep', 'Keep in my datapad', '', true)], note: 'It stays as it is and where it is. From here you find it again and call it.' } : null;
  if (key === 'lend:ride' || key === 'lend:ship') {
    const ship = key === 'lend:ship';
    return { ...base, name: ship ? 'A ship to borrow' : 'A speeder to borrow', line: ship ? 'Nobody is left without one.' : 'Nothing special, and it goes.', acts: [act('lend', 'Call it here', whyNotCall(ship ? 'ship' : 'ride', undefined, w.spot), true)], note: 'Keep it once it stands here and it is on your list.' };
  }
  if (key.startsWith('house:')) {
    const h = w.houses.find((o) => `house:${o.id}` === key);
    if (!h) return null;
    return { ...base, name: h.name, line: `Standing, ${wayWords(h.x - w.me.x, h.z - w.me.z)}`, acts: [act('map', 'Show it on the map', '', true), act('house', 'Move it or take it down')], note: h.shared ? 'The server keeps it for you.' : 'With no server a building is kept on this PC, for every character played on it.' };
  }
  const t = w.rec.things.find((o) => o.thing === key);
  if (!t) return null;
  const s = w.rec.state[key];
  const star = act('fav', w.rec.marks[key]?.fav ? 'Take its star off' : 'Give it a star');
  if (t.kind === 'deed') {
    const d = w.deed(t.id);
    const name = d?.name ?? t.id.replace(/_/g, ' ');
    if (s?.house) return { ...base, name, line: `Standing on ${w.worldName(s.at?.world ?? '')}`, acts: [star, DROP], note: 'Go there to move it or to take it down.' };
    return { ...base, name, line: 'A deed, not put down yet', facts: d?.line ? [['Ground', d.line]] : [], acts: [act('build', 'Put it down', d ? d.why : "This install hasn't got it", true), star, DROP], note: "You see it standing there before you decide." };
  }
  const a = w.about(t);
  if (!a) return { ...base, name: t.id.replace(/_/g, ' '), line: "This install hasn't got it. It stays on your list.", acts: [DROP] };
  const wreck = isWreck(a.kind, s);
  const out = w.out(key);
  const { where } = whereOf(w, t, a.kind);
  const near = w.mend(t);
  const work = mendWork(a.kind, s, KEPT_TUNE);
  const job = w.job?.thing === key ? w.job : null;
  const busy = w.job ? 'One repair at a time.' : '';
  const acts: PadAct[] = [];
  const mendLabel = `${a.kind === 'ship' ? 'Repair its parts' : a.kind === 'animal' ? 'Have it seen to' : 'Repair it'}${credits(work.credits)}`;
  // One that stands somewhere else is no nearer the garage for the player's being there.
  const away = !!out && !out.ridden && Math.hypot(out.x - w.me.x, out.z - w.me.z) > KEPT_TUNE.portReach;
  if (near?.here && isHurt(s)) acts.push(act('mend', mendLabel, job ? 'Under way.' : busy || (away ? 'It has to be here: call it first.' : ''), wreck));
  if (canPatch(a.kind, s, KEPT_TUNE)) acts.push(act('field', 'Get it going again, once', job ? 'Under way.' : busy, wreck && !near?.here));
  if (!wreck) acts.push(act('call', 'Call it here', out?.ridden ? "You're on it." : w.calling ? 'One is on its way already.' : job ? "It's being repaired." : whyNotCall(a.kind, s, w.spot), true));
  if (isHurt(s) && !near?.here && near) acts.push(act('garage', `Show the nearest ${near.place.kind} on the map`, '', wreck && !canPatch(a.kind, s, KEPT_TUNE)));
  if (out && !out.ridden) acts.push(act('away', 'Put it away'));
  if ((out && !out.ridden) || (!out && s?.at?.world === w.world)) acts.push(act('map', 'Show it on the map'));
  if (a.fits) acts.push(act('fit', a.kind === 'ship' ? 'Change its guns, shield and paint' : 'Change its paint'));
  acts.push(star, DROP);
  const facts: [string, string][] = [];
  const parts = partsOf(s);
  if (parts.broken.length) facts.push(['Broken', parts.broken.map(partWord).join(', ')]);
  if (s?.top) facts.push(['Flat out', `${Math.round(limps(a.kind, s) ? s.top * KEPT_TUNE.limpSpeed : s.top)} km/h`]);
  facts.push(...a.facts);
  let note = '';
  if (wreck) note = near ? (near.here ? '' : `The nearest ${near.place.kind} is ${near.metres >= 1000 ? `${(near.metres / 1000).toFixed(1)} km` : `${Math.round(near.metres)} m`} from here.`) : 'No garage and no starport on this world: another one repairs it.';
  else if (limps(a.kind, s)) note = 'It limps until a garage has had it.';
  else if (parts.broken.length) note = 'It flies with what is left. A starport repairs it, and so, slowly, does its droid.';
  return {
    key,
    name: a.name,
    line: `${a.line ? `${a.line}. ` : ''}${where}`,
    whole: wholeness(s),
    facts,
    acts: acts.sort((x, y) => Number(!!y.main) - Number(!!x.main)),
    note,
    work: job ? { share: job.seconds > 0 ? Math.min(1, 1 - job.left / job.seconds) : 1, words: job.how === 'field' ? 'Getting it going' : 'Being repaired' } : null,
  };
}

/** The whole window for what is picked; one that is gone gives way to the first row. */
export function padModel(w: PadWorld, pick: string): PadModel {
  const groups = padGroups(w);
  const rows = groups.flatMap((g) => g.rows);
  const key = rows.some((r) => r.key === pick) ? pick : (rows[0]?.key ?? '');
  const picked = key ? padFacts(w, key) : null;
  const t = w.rec.things.find((o) => o.thing === key);
  const held = w.key ? `Hold ${w.key}` : "With a key set under Escape, Controls, held down, you";
  const ring = t?.kind === 'ride' ? Array.from({ length: WHEEL_PLACES }, (_, i) => {
    const at = w.rec.things.find((o) => w.rec.state[o.thing]?.wheel === i);
    return at ? { name: w.about(at)?.name ?? at.id.replace(/_/g, ' '), here: at === t } : null;
  }) : null;
  const garage = w.tools ? ` Or look in the garage${w.toolsKey ? ` on ${w.toolsKey}` : ', under Escape'}: each thing there can be kept.` : '';
  const foot = ring
    ? `${held}${w.key ? ' out in the world to' : ''} call one of these six. Press a number to put this one there.`
    : t?.kind === 'ship'
      ? 'A ship is never lost: blown up, it comes back here with parts broken.'
      : rows.length
        ? ''
        : `Nothing kept yet. Ride anything, or stand beside it, and it is offered here.${garage}`;
  return { groups, picked, ring, foot };
}
