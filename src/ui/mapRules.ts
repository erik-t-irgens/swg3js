// The map window's rules: what its search box finds, what the card of a thing says and offers, and when a guide to somewhere
// has done its work. The window (`mapUi.ts`, `mapSide.ts`) draws these answers and the game carries them out.
//
// Everything the map can name is one record, a `MapThing`: a town, a port, a service, a waypoint, somebody in the group, a
// ride of your own, a station. Places are in the map's own frame: on a planet the snapshot's, x to the east and z to the
// north, in metres; in space the zone's own, where there is no north and a height counts.
//
// Pure: no page, no three. Rule for this file (node runs it with type stripping): every value import with its `.ts`.

import { inPlaceShape, type LocationShape } from '../story/cities.ts';
import { serviceLabel } from './serviceMarks.ts';
import { waypointWords } from './waypointHud.ts';

export type ThingKind = 'town' | 'port' | 'place' | 'area' | 'service' | 'trainer' | 'waypoint' | 'job' | 'mate' | 'ride' | 'ship' | 'house' | 'station' | 'point' | 'launch' | 'cloud';

/** One thing the map can name, find, open a card of and guide somebody to. */
export interface MapThing {
  /** The same thing has the same key every time it is asked for. */
  key: string;
  kind: ThingKind;
  /** What it is called, and what it is, in words. */
  name: string;
  what: string;
  /** More about it: the client's own words for a place, a waypoint's room. */
  about: string;
  /** Its two numbers and whatever else is measured, in small letters. */
  facts: string;
  x: number;
  /** Its height, or NaN where the ground says it. */
  y: number;
  z: number;
  /** How far it reaches, in metres, and its own outline where it has one. */
  r: number;
  shape: LocationShape | null;
  /** The town it stands in, or ''. */
  town: string;
  /** The palette's name for the colour of its mark. */
  colour: string;
  /** Why it has no place on this map ("on another world"), or ''. */
  elsewhere: string;
  /** What a jump calls it (`<zone>:<id>`), or ''. */
  jump: string;
  /** Not drawn on the map until it is picked: a waypoint that is switched off. */
  quiet: boolean;
  /** The words it is found by: its own, those of its whole name, and those of the town it is in. */
  own: string[];
  title: string[];
  via: string[];
}

/** Where you are, in the map's frame, and whether that is a space zone. */
export interface MapYou {
  x: number;
  y: number;
  z: number;
  space: boolean;
}

/** The numbers of the map's rules. All ours; the guide's are live through `__debug.guide({ tune })`. */
export const MAP_RULES = {
  /** The most a search answers with. */
  found: 12,
  /** How far past its own reach a town still counts as where a thing is, as a share of that reach. */
  townSlack: 0.25,
  /** How near a place a service outside every town must be to be called by it, in metres past the place's reach. */
  nearPlace: 500,
  /** The most a card lists of who and what of yours is there. */
  listed: 8,
  /** And of what else lay under the same click: further out more heap up, and drawing nearer parts them. */
  also: 5,
};

/** When somebody is there: how near is near enough. */
export const GUIDE_TUNE = {
  /** A thing you walk up to (a terminal, somebody, a ride): metres across the ground. */
  near: 12,
  /** A ship is large, and a house is walked round to its door. */
  nearBig: 25,
  /**
   * A place or a port is a point in the files and a building of tens of metres on the ground, whose middle nobody can stand
   * in: at least this near, and at most `placeMost` however wide its row says it is.
   */
  place: 40,
  placeMost: 120,
  /** Metres over the ground above which you are flying over it and not there. */
  over: 120,
  /** In space: metres past a thing's own skin. */
  space: 400,
  /** Further than this between two looks is no way gone but a jump, which passes over nothing. */
  jump: 60,
};

/** Move any of the guide's numbers; the answer is the table as it stands. */
export function tuneGuide(o: Partial<Record<keyof typeof GUIDE_TUNE, number>>): typeof GUIDE_TUNE {
  for (const k of Object.keys(GUIDE_TUNE) as (keyof typeof GUIDE_TUNE)[]) {
    const v = o[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) GUIDE_TUNE[k] = v;
  }
  return GUIDE_TUNE;
}

// ---- words ---------------------------------------------------------------------------------------------

/** A name as the words a search compares: small letters, no accents, no points or apostrophes ("Dee'ja" is "deeja"). */
export function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’`]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 0);
}

/** Other words people type for the game's own: spellings, and what a thing is for. */
const ALSO: Record<string, string> = {
  medicalcenter: 'center doctor medic hospital',
  cloningfacility: 'clone',
  theater: 'theater',
  tavern: 'bar',
  cantina: 'bar',
  terminal_mission: 'missions jobs',
  starport: 'shuttle travel ticket',
  shuttleport: 'shuttle travel ticket',
};

/** And for what is yours, whatever it is called. */
const ALSO_KIND: Partial<Record<ThingKind, string>> = { house: 'house home', ride: 'vehicle', mate: 'friend' };

const WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const;

/** Which way a point lies from you on a planet's map: one of eight winds. */
export function windOf(dx: number, dz: number): string {
  return WINDS[(Math.round(Math.atan2(dx, dz) / (Math.PI / 4)) + 8) % 8];
}

/** One thing made out of what is known of it; everything else stands at nothing. */
export function makeThing(t: Partial<Omit<MapThing, 'own' | 'title' | 'via'>> & Pick<MapThing, 'key' | 'kind' | 'name' | 'x' | 'z'>, called: string = t.name, also = ''): MapThing {
  const what = t.what ?? '';
  const town = t.town ?? '';
  return {
    what,
    about: '',
    facts: '',
    y: Number.NaN,
    r: 0,
    shape: null,
    town,
    colour: 'ink',
    elsewhere: '',
    jump: '',
    quiet: false,
    ...t,
    own: wordsOf(`${called} ${what} ${also} ${ALSO_KIND[t.kind] ?? ''}`),
    title: wordsOf(called),
    via: wordsOf(town),
  };
}

// ---- the world's own places and services ---------------------------------------------------------------

/** A row of a world's places, as `Poi` has it. */
export interface PlaceRow {
  name: string;
  x: number;
  z: number;
  r: number;
  kind: string;
  desc?: string;
  shape?: LocationShape;
}

/** A row of a world's services, as `ServiceRow` has it. */
export interface ServicePlace {
  kind: string;
  x: number;
  z: number;
}

const flat = (x: number, z: number): string => `${Math.round(x)}, ${Math.round(z)}`;

/** A place's key: what it is, its name and its spot, so a list read again names the same place the same. */
export function placeKey(p: PlaceRow): string {
  return `place:${p.kind}:${p.name}:${Math.round(p.x)}:${Math.round(p.z)}`;
}

function inRow(p: PlaceRow, x: number, z: number, grow: number): boolean {
  return p.shape ? inPlaceShape(p.shape, x, z, grow * p.r) : Math.hypot(p.x - x, p.z - z) <= p.r * (1 + grow);
}

/** The town a point is in, or at the edge of: of those that hold it, the one whose middle is nearest. */
export function townAt(towns: readonly PlaceRow[], x: number, z: number): PlaceRow | null {
  let best: PlaceRow | null = null;
  let bestD = Infinity;
  for (const t of towns) {
    const d = Math.hypot(t.x - x, t.z - z);
    if (d < bestD && inRow(t, x, z, MAP_RULES.townSlack)) {
      bestD = d;
      best = t;
    }
  }
  return best;
}

const PLACE_KIND: Record<string, { kind: ThingKind; what: string; about: string; colour: string }> = {
  city: { kind: 'town', what: 'Town', about: '', colour: 'accent' },
  starport: { kind: 'port', what: 'Starport', about: 'Shuttles about this world and to others. The ticket is sold at the terminal inside.', colour: 'component' },
  shuttleport: { kind: 'port', what: 'Shuttleport', about: 'Shuttles about this world. The ticket is sold at the terminal.', colour: 'component' },
  area: { kind: 'area', what: 'Country', about: '', colour: 'muted' },
  region: { kind: 'area', what: 'Country', about: '', colour: 'muted' },
  landmark: { kind: 'place', what: 'Landmark', about: '', colour: 'muted' },
  place: { kind: 'place', what: 'Place', about: '', colour: 'ink' },
};

/** Everything a world's own files name: its towns, ports, places and services. Made when the lists arrive, never in a frame. */
export function worldThings(places: readonly PlaceRow[], services: readonly ServicePlace[]): MapThing[] {
  const towns = places.filter((p) => p.kind === 'city');
  const out: MapThing[] = [];
  for (const p of places) {
    const k = PLACE_KIND[p.kind] ?? PLACE_KIND.place;
    const town = k.kind === 'town' || k.kind === 'area' ? '' : (townAt(towns, p.x, p.z)?.name ?? '');
    out.push(makeThing({ key: placeKey(p), kind: k.kind, name: p.name, what: k.what, about: p.desc || k.about, facts: flat(p.x, p.z), x: p.x, z: p.z, r: p.r || 0, shape: p.shape ?? null, town, colour: k.colour }, p.name, ALSO[p.kind] ?? ''));
  }
  const named = places.filter((p) => p.kind === 'city' || p.kind === 'place' || p.kind === 'landmark');
  for (const s of services) {
    const what = serviceLabel(s.kind);
    const town = townAt(towns, s.x, s.z)?.name ?? '';
    let near = '';
    if (!town) {
      let best = MAP_RULES.nearPlace;
      for (const p of named) {
        const d = Math.hypot(p.x - s.x, p.z - s.z) - (p.r || 0);
        if (d < best) {
          best = d;
          near = p.name;
        }
      }
    }
    // A shrine beside the landmark of the same name is no "Force shrine near Force Shrine".
    if (wordsOf(near).join() === wordsOf(what).join()) near = '';
    const name = town ? `${what}, ${town}` : near ? `${what} near ${near}` : what;
    out.push(makeThing({ key: `service:${s.kind}:${Math.round(s.x)}:${Math.round(s.z)}`, kind: 'service', name, what, facts: flat(s.x, s.z), x: s.x, z: s.z, town: town || near, colour: 'ink' }, what, ALSO[s.kind] ?? ''));
  }
  return out;
}

// ---- how far, and whether you are there ----------------------------------------------------------------

/** How near is there, in metres from a thing's middle. */
export function reachOf(t: MapThing, space = false): number {
  const T = GUIDE_TUNE;
  if (space) return (t.r || 0) + T.space;
  switch (t.kind) {
    case 'town':
    case 'area':
      return Math.max(t.r, T.place);
    case 'port':
    case 'place':
      return Math.min(T.placeMost, Math.max(T.place, t.r));
    case 'service':
      return t.key.startsWith('service:terminal') ? T.near : T.place;
    case 'ship':
    case 'house':
      return T.nearBig;
    default:
      return T.near;
  }
}

/** Metres from you to a thing's middle: across the ground on a planet, straight in space. Infinity where it has no place here. */
export function farOf(t: MapThing, you: MapYou): number {
  if (t.elsewhere) return Infinity;
  const dx = t.x - you.x;
  const dz = t.z - you.z;
  const dy = you.space && Number.isFinite(t.y) ? t.y - you.y : 0;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Whether you are there. In space that is at its very skin: a guide ends well before it (`reachOf`), and half a kilometre is no "here". */
export function atThing(t: MapThing, you: MapYou): boolean {
  if (t.elsewhere) return false;
  if (you.space) return farOf(t, you) <= (t.r || 0) + GUIDE_TUNE.near;
  if (t.shape) return inPlaceShape(t.shape, you.x, you.z, 0);
  return farOf(t, you) <= reachOf(t);
}

/** How far and which way, in words. */
export function whereWords(t: MapThing, you: MapYou): string {
  if (t.elsewhere) return t.elsewhere;
  if (atThing(t, you)) return t.kind === 'mate' || t.kind === 'ride' || t.kind === 'ship' ? 'Beside you' : 'You are here';
  const far = waypointWords(farOf(t, you));
  if (!you.space) return `${far} ${windOf(t.x - you.x, t.z - you.z)}`;
  const up = Number.isFinite(t.y) ? t.y - you.y : 0;
  // A height worth a word is one the way there really climbs: a fifth of it.
  return Math.abs(up) > farOf(t, you) / 5 ? `${far}, ${up > 0 ? 'above' : 'below'} you` : far;
}

// ---- the search ----------------------------------------------------------------------------------------

/** One answer of a search: the thing, and what stands at the end of its row. */
export interface Found {
  thing: MapThing;
  far: string;
}

/** Whether what was typed is how the words from one on begin, run together or not: "mosespa" is "mos espa". */
function begins(words: readonly string[], from: number, typed: string): boolean {
  const w = words[from];
  if (w === undefined) return false;
  return w.startsWith(typed) || (typed.startsWith(w) && begins(words, from + 1, typed.slice(w.length)));
}

const startsAny = (words: readonly string[], typed: string): boolean => words.some((_, i) => begins(words, i, typed));

/**
 * How well a thing answers what was typed: 0 for a town whose name begins so, and for anything whose whole name it is; 1 where every
 * word is its own; 2 where some are only the town's it stands in ("bank mos"); -1 where a word is neither's. Every typed
 * word may be the beginning of one.
 */
export function answers(t: MapThing, typed: readonly string[]): number {
  let own = true;
  for (const w of typed) {
    if (startsAny(t.own, w)) continue;
    if (!startsAny(t.via, w)) return -1;
    own = false;
  }
  if (!own) return 2;
  // A service, a port and a trainer are asked for by what they are, and there the nearest is meant and never the best named.
  if (t.kind === 'service' || t.kind === 'trainer' || t.kind === 'port') return 1;
  return (t.kind === 'town' ? typed.every((w) => startsAny(t.title, w)) : typed.join('') === t.title.join('')) ? 0 : 1;
}

/**
 * What a search finds: the nearest first, a dozen at the most, one service of a kind a town (the nearest to you). Towns
 * called what was typed come before what stands in them, or "Mos Eisley" would answer with its shuttleport whenever you
 * come from that side. Nothing typed finds nothing.
 */
export function findThings(text: string, things: readonly MapThing[], you: MapYou, most = MAP_RULES.found): Found[] {
  const typed = wordsOf(text);
  if (!typed.length) return [];
  const hits: { t: MapThing; tier: number; d: number }[] = [];
  for (const t of things) {
    if (t.kind === 'cloud') continue;
    const tier = answers(t, typed);
    if (tier >= 0) hits.push({ t, tier, d: farOf(t, you) });
  }
  hits.sort((a, b) => a.tier - b.tier || (a.d === b.d ? 0 : a.d - b.d) || (a.t.name < b.t.name ? -1 : a.t.name > b.t.name ? 1 : 0));
  const out: Found[] = [];
  const had = new Set<string>();
  for (const { t, d } of hits) {
    if (t.kind === 'service') {
      const one = `${t.what}|${t.town || t.key}`;
      if (had.has(one)) continue;
      had.add(one);
    }
    out.push({ thing: t, far: t.elsewhere ? t.elsewhere.toLowerCase() : atThing(t, you) ? 'here' : waypointWords(d) });
    if (out.length >= most) break;
  }
  return out;
}

// ---- the card ------------------------------------------------------------------------------------------

export type CardAct = 'guide' | 'stop' | 'mark' | 'travel' | 'list' | 'centre' | 'jump';

export interface CardButton {
  act: CardAct;
  words: string;
  /** Why it cannot be pressed now, or ''. */
  why: string;
}

/** A line of a card that opens the card of another thing. */
export interface CardRow {
  key: string;
  name: string;
  what: string;
  colour: string;
}

/** What the card of a thing says, line by line. An empty line is not shown. */
export interface Card {
  key: string;
  name: string;
  where: string;
  what: string;
  about: string;
  services: string;
  /** Who and what of yours is there. */
  yours: CardRow[];
  /** How many more there are than are listed. */
  more: number;
  /** What else lay under the same click: a waypoint set on a place stands over the place's own mark. */
  also: CardRow[];
  buttons: CardButton[];
  /** A line under the buttons. */
  note: string;
  facts: string;
}

export interface CardAsk {
  you: MapYou;
  /** Everything on this map, for what stands in a town. */
  all: readonly MapThing[];
  /** The key of what you are being guided to, or ''. */
  guiding: string;
  /** Why no waypoint can be set now, or ''. */
  markWhy: string;
  /** Whether the map can take you to this very thing at once. */
  travel: boolean;
  /** In space: why no jump can be asked for now, or ''. */
  jumpWhy: string;
  /** What else lay under the click that opened the card, this very thing among it or not. */
  also: readonly MapThing[];
  /** It was yours and is not there any more: taken away, wrecked, or somebody gone. */
  gone: boolean;
}

/** The services a card names, in the order somebody new to a town asks for them. */
const SERVICE_ORDER = ['Starport', 'Shuttleport', 'Bank', 'Bank terminal', 'Cantina', 'Tavern', 'Medical centre', 'Cloning facility', 'Trainer', 'Mission terminal', 'Bazaar terminal', 'Garage', 'Hotel', 'Salon', 'Theatre', 'Guild hall', 'Capitol'];
/** What is yours: it moves, and can be gone from one look to the next. */
export const MINE: readonly ThingKind[] = ['mate', 'ride', 'ship', 'house', 'job', 'waypoint'];
const rowOf = (t: MapThing): CardRow => ({ key: t.key, name: t.name, what: t.what, colour: t.colour });
/** What the button for going says while it costs nothing and asks nothing. */
export const TRAVEL_WORDS = 'Travel, free and at once';
export const TRAVEL_NOTE = 'For now. Later you will travel for a fare, to places you have been.';

/** Whether a thing stands in a place: inside a town, or close by a smaller place. */
function standsIn(place: MapThing, t: MapThing): boolean {
  if (t.elsewhere || t.key === place.key) return false;
  if (place.shape) return inPlaceShape(place.shape, t.x, t.z, 0);
  const r = place.kind === 'town' || place.kind === 'area' ? place.r : reachOf(place);
  return Math.hypot(t.x - place.x, t.z - place.z) <= r;
}

/** What a card says of a thing, and what it offers to do. */
export function cardOf(t: MapThing, ask: CardAsk): Card {
  const { you, all } = ask;
  const holds = !you.space && (t.kind === 'town' || t.kind === 'port' || t.kind === 'place');
  const yours: Card['yours'] = [];
  let more = 0;
  const kinds = new Set<string>();
  if (holds) {
    for (const o of all) {
      if (MINE.includes(o.kind)) {
        if (!standsIn(t, o)) continue;
        if (yours.length < MAP_RULES.listed) yours.push(rowOf(o));
        else more++;
      } else if (o.kind === 'service' || o.kind === 'port' || o.kind === 'trainer') {
        // What the search says is in a town is what its card says: both go by the town the thing is called by.
        if (o.key !== t.key && (t.kind === 'town' ? o.town === t.name && standsNear(t, o) : standsIn(t, o))) kinds.add(o.what);
      }
    }
  }
  const rank = (w: string): number => (SERVICE_ORDER.indexOf(w) + SERVICE_ORDER.length + 1) % (SERVICE_ORDER.length + 1);
  const services = [...kinds].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1)).join(' · ');
  const there = atThing(t, you);
  const buttons: CardButton[] = [];
  const also = ask.also.filter((o) => o.key !== t.key && !yours.some((y) => y.key === o.key)).slice(0, MAP_RULES.also).map(rowOf);
  // What is gone is still said, for the card was open on it, and there is nothing left to do with it.
  if (ask.gone) return { key: t.key, name: t.name, where: t.kind === 'mate' ? 'Not to be found here any more' : 'Not there any more', what: '', about: '', services: '', yours: [], more: 0, also, buttons, note: '', facts: '' };
  if (ask.guiding === t.key) buttons.push({ act: 'stop', words: 'Stop guiding me', why: '' });
  else buttons.push({ act: 'guide', words: 'Guide me there', why: t.elsewhere ? 'There is no way to show from here.' : there ? 'You are there.' : you.space && farOf(t, you) <= reachOf(t, true) ? 'It is right before you.' : '' });
  if (t.kind === 'waypoint') buttons.push({ act: 'list', words: 'Show it in your waypoints', why: '' });
  else if (t.kind !== 'job' && !t.elsewhere) buttons.push({ act: 'mark', words: 'Set a waypoint', why: ask.markWhy });
  if (ask.travel) buttons.push({ act: 'travel', words: TRAVEL_WORDS, why: '' });
  if (you.space && !t.elsewhere) {
    if (t.jump) buttons.push({ act: 'jump', words: 'Hyperspace…', why: ask.jumpWhy });
    buttons.push({ act: 'centre', words: 'Centre', why: '' });
  }
  // A thing called after its kind needs no second line saying the same.
  const what = wordsOf(t.name).join(' ').includes(wordsOf(t.what).join(' ')) && t.kind !== 'town' ? '' : t.what;
  return { key: t.key, name: t.name, where: whereWords(t, you), what, about: t.about === t.name ? '' : t.about, services, yours, more, also, buttons, note: ask.travel ? TRAVEL_NOTE : '', facts: t.facts };
}

/** Whether a service called by a town's name really stands in that town: two towns of one name would otherwise share theirs. */
function standsNear(town: MapThing, o: MapThing): boolean {
  if (town.shape) return inPlaceShape(town.shape, o.x, o.z, town.r * MAP_RULES.townSlack);
  return Math.hypot(o.x - town.x, o.z - town.z) <= town.r * (1 + MAP_RULES.townSlack);
}

// ---- the guide -----------------------------------------------------------------------------------------

/** How a guide ends: not yet, you are there, or what it led to is gone. */
export type GuideEnd = '' | 'there' | 'gone';

/** What is known as a guide is looked at again, a few times a second. */
export interface GuideNow {
  you: MapYou;
  /** Metres over the ground, or NaN where that says nothing (in space, indoors). */
  up: number;
  /** Metres gone since it was last looked at: somebody fast must not pass over the spot between two looks. */
  step: number;
  /** Whether the world it stands on is the one you are on. */
  here: boolean;
  /** What it leads to is no more: the group left, the ride wrecked, the waypoint taken away, the job's step done. */
  gone: boolean;
  /** The waypoint it leads to, your own or a job's, is reached: its room and its floor too. */
  reached: boolean;
}

/**
 * Whether a guide has done its work. It stands until you are there or until what it leads to is gone, and on another world it
 * waits. Flying over a place is not being there. A waypoint, your own or a job's, ends with the word that it is reached, which
 * knows its room and its floor; in space that word is said within a few metres, which no ship comes to, so there it ends as
 * anything else does.
 */
export function guideEnds(t: MapThing, now: GuideNow): GuideEnd {
  if (now.gone) return 'gone';
  if (!now.here || t.elsewhere) return '';
  if (now.reached) return 'there';
  if ((t.kind === 'waypoint' || t.kind === 'job') && !now.you.space) return '';
  if (now.up > GUIDE_TUNE.over) return '';
  if (atThing(t, now.you)) return 'there';
  if (!now.you.space && t.shape) return '';
  return farOf(t, now.you) <= reachOf(t, now.you.space) + (now.step < GUIDE_TUNE.jump ? now.step / 2 : 0) ? 'there' : '';
}

/** What is said as a guide ends, or '' where something else says it: a waypoint of your own says itself that it is reached. */
export function guideWords(t: MapThing, end: GuideEnd, reached = true): string {
  if (end === 'gone') {
    // Done or failed, the job itself says which.
    if (t.kind === 'job') return 'That step of the job is over: the guide stops.';
    if (t.kind === 'mate') return `${t.name} is not to be found here any more: the guide stops.`;
    return `${t.name} is not there any more: the guide stops.`;
  }
  if (end !== 'there' || (reached && t.kind === 'waypoint')) return '';
  return t.kind === 'town' || t.kind === 'area' ? `You have reached ${t.name}.` : `You are there: ${t.name}.`;
}
