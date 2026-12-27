// The numbers that start from the quality, and who has moved them. A number of a helper (the clouds' picture, the land's reach) has one
// start at each quality (`qualityTiers.ts`' table), and one of three things says what it stands at, the later winning:
//
//   1. the quality's own start;
//   2. the player's own setting on the Graphics page (`OWN_SETTINGS`), kept with the settings, −1 until they move it;
//   3. the number set by hand: a slider of the debug menu, a line in the console, a pin run at start. It is HELD: neither the quality
//      nor the setting moves it, until it is let go (the slider's ↺, or dragged back to its start).
//
// So a pin always wins, whatever was moved first, and the page says so beside its setting (`ownHeld`). Nothing here holds a number of its
// own: the starts are the table's, the settings the player's, the held number the helper's.
//
// A helper joins by making a `QualityStarts` over its own record beside it; its setter tells it what was set by hand (`hold`), and its
// sliders take their start, their ↺ and their "moved" from it (`joinNumber`, `joinChoice`). Pure, and none of it runs in a frame.

import type { Settings } from '../core/settings.ts';
import { DISPLAY_RATE } from '../core/displayRate.ts';
import type { ChoiceDial, NumberDial } from './dials.ts';
import { START_TIER, TIER_LABELS, TIER_NAMES, tierStart, type StartKey, type TierName } from './qualityTiers.ts';

/** The settings that stand in the quality's place once a player moves them. */
export type OwnKey = 'cloudFps' | 'cloudGiveWay' | 'cloudSharpness' | 'cloudFine' | 'cloudReach' | 'terrainDistance';
export type OwnNumbers = Pick<Settings, OwnKey>;

/** A setting's value while it follows the quality. */
export const FROM_QUALITY = -1;

/**
 * A setting that is one number of the table: the row it stands in for, how many of the row's units one of its own is, the range a player
 * may move it in, and what more holds it down. The ranges are inside what the game is known to run at; the debug menu's sliders go further.
 */
interface OwnNumber {
  label: string;
  row: StartKey;
  per: number;
  min: number;
  max: number;
  most?: () => number;
}
/**
 * A switch that says which quality's numbers some rows are read at, and holds none itself: on, `on`'s; off, those of the quality stood at,
 * or `under`'s where that quality's are `on`'s own.
 */
interface OwnPick {
  label: string;
  rows: readonly StartKey[];
  on: TierName;
  under: TierName;
}

/** Each such setting, under its name on the Graphics page (which the sliders of its numbers carry too, so either is found by the other's). */
export const OWN_SETTINGS: { readonly [K in OwnKey]: K extends 'cloudFine' ? OwnPick : OwnNumber } = {
  // Never past the display's own rate: the clouds would give way for frames nobody can see. 60 always, since a computer too slow to keep
  // its display's beat never shows it.
  cloudFps: { label: 'Frame rate to aim for', row: 'give.fps', per: 1, min: 20, max: 240, most: () => Math.max(60, DISPLAY_RATE.hz) },
  cloudGiveWay: { label: 'Clouds give way under load', row: 'give.on', per: 1, min: 0, max: 1 },
  // Not under the smallest picture the clouds give way to by themselves (`DYN_TUNE.traceLeast`, a number `qualityStarts.test.ts` holds this
  // one to), and never over the display's own.
  cloudSharpness: { label: 'Cloud sharpness', row: 'clouds.trace', per: 1, min: 0.35, max: 1 },
  // The three that say how finely a cloud is cut along a look belong together: the steps are spread over the metres.
  cloudFine: { label: 'Fine clouds', rows: ['clouds.raisedSteps', 'clouds.raisedStepsHorizon', 'clouds.evenReach'], on: 'ultra', under: 'high' },
  // In kilometres: nearer than 15 the clouds end inside the view of the land, and past 80 they would be drawn farther off than any storm.
  cloudReach: { label: 'Flat and high clouds reach', row: 'clouds.reach', per: 1000, min: 15, max: 80 },
  terrainDistance: { label: 'Terrain distance', row: 'horizon.reach', per: 1000, min: 1, max: 16 },
};
export const OWN_KEYS = Object.keys(OWN_SETTINGS) as OwnKey[];
/** The rows of the table a setting stands in for. */
function rowsOf(key: OwnKey): readonly StartKey[] {
  const o = OWN_SETTINGS[key];
  return 'rows' in o ? o.rows : [o.row];
}
/** The setting that stands in for a row, by the row. */
const OWN_OF: ReadonlyMap<StartKey, OwnKey> = new Map(OWN_KEYS.flatMap((k) => rowsOf(k).map((row) => [row, k] as const)));
/** The slider of a setting's number, by the row: its name in the debug menu and its unit there, told as the slider joins. */
const SLIDER_OF = new Map<StartKey, { slider: string; unit: string }>();

/** The quality the game stands at, and the settings its numbers are read with (none in a test that hands none in). */
export const QUALITY_NOW: { name: TierName; own: OwnNumbers | null } = { name: START_TIER, own: null };

/** Whether a player has moved a setting off the quality's number. */
export function ownMoved(s: OwnNumbers, key: OwnKey): boolean {
  return s[key] >= 0;
}

/** Whether the quality stood at has a switch's `on` numbers by itself. */
function picksOn(o: OwnPick): boolean {
  return o.rows.every((row) => tierStart(row, QUALITY_NOW.name) === tierStart(row, o.on));
}

/**
 * What a setting stands at, in its own unit: the player's number held to its range, or the quality's while they have not moved it. A switch
 * that says which quality's numbers are read stands at 1 or 0.
 */
export function ownNow(s: OwnNumbers, key: OwnKey): number {
  const o = OWN_SETTINGS[key];
  const v = s[key];
  if ('rows' in o) return Number(ownMoved(s, key) ? v > 0.5 : picksOn(o));
  if (!(v >= 0)) return Number(tierStart(o.row, QUALITY_NOW.name)) / o.per;
  const top = mostOf(o);
  return v < o.min ? o.min : v > top ? top : v;
}

function mostOf(o: OwnNumber): number {
  return o.most ? Math.min(o.max, o.most()) : o.max;
}

/** The most a setting may stand at now. */
export function ownMost(key: OwnKey): number {
  const o = OWN_SETTINGS[key];
  return 'rows' in o ? 1 : mostOf(o);
}

/** Where a row starts by the setting the player has moved for it. */
function ownStart(s: OwnNumbers, key: OwnKey, row: StartKey): number | boolean {
  const o = OWN_SETTINGS[key];
  if ('rows' in o) return tierStart(row, ownNow(s, key) ? o.on : picksOn(o) ? o.under : QUALITY_NOW.name) as number;
  return ownNow(s, key) * o.per;
}

/** Every helper that has joined, in the order they load. */
const JOINED: QualityStarts[] = [];

/** One helper's numbers that start from the quality: `rows` names each by the record's own key and the table's row it starts from. */
export class QualityStarts {
  private readonly tune: Record<string, unknown>;
  private readonly rows: Readonly<Record<string, StartKey>>;
  private readonly held = new Set<string>();

  constructor(tune: object, rows: Readonly<Record<string, StartKey>>) {
    this.tune = tune as Record<string, unknown>;
    this.rows = rows;
    JOINED.push(this);
  }

  /** Whether this number starts from the quality at all. */
  has(k: string): boolean {
    return Object.hasOwn(this.rows, k);
  }

  /** Where a number starts now: the player's own setting where they moved it, else the table's at the quality stood at. */
  start(k: string): number | boolean {
    const row = this.rows[k];
    const own = OWN_OF.get(row);
    const s = QUALITY_NOW.own;
    if (own !== undefined && s && ownMoved(s, own)) return ownStart(s, own, row);
    return tierStart(row, QUALITY_NOW.name) as number | boolean;
  }

  /** Where that start comes from, in the words a slider's note ends with. */
  from(k: string): string {
    const own = OWN_OF.get(this.rows[k]);
    if (own !== undefined && QUALITY_NOW.own && ownMoved(QUALITY_NOW.own, own)) return 'set on the Graphics page';
    return `by the Quality setting, ${TIER_LABELS[QUALITY_NOW.name]} now`;
  }

  /** A slider of this number joins: the Graphics page's name for it where players have it too, and the page learns the slider's. */
  sharedAs(k: string, slider: string, unit = ''): { players?: string } {
    const row = this.rows[k];
    const own = OWN_OF.get(row);
    if (own === undefined) return {};
    SLIDER_OF.set(row, { slider, unit });
    return { players: OWN_SETTINGS[own].label };
  }

  /** A number was set by hand: it stands until it is let go. Any other key is nothing to do with the quality. */
  hold(k: string): void {
    if (this.has(k)) this.held.add(k);
  }

  holds(k: string): boolean {
    return this.held.has(k);
  }

  /** What stands held in place of a row of the table; null while nothing of this helper's is. */
  heldAt(row: StartKey): unknown {
    for (const k of this.held) if (this.rows[k] === row) return this.tune[k];
    return null;
  }

  /** Let a number go: back to its start, and moving with the quality again. */
  free(k: string): void {
    if (!this.has(k)) return;
    this.held.delete(k);
    this.tune[k] = this.start(k);
  }

  /** Every number nobody holds put at its start. */
  lay(): void {
    for (const k of Object.keys(this.rows)) if (!this.held.has(k)) this.tune[k] = this.start(k);
  }
}

/** Every joined number nobody holds put at its start: after a setting moved, and as a quality is taken. */
export function layStarts(): void {
  for (const j of JOINED) j.lay();
}

/** The game stands at this quality (the start tier for a name that is none), read with these settings where they are handed in. */
export function standAtQuality(name: string, own?: OwnNumbers): TierName {
  QUALITY_NOW.name = (TIER_NAMES as readonly string[]).includes(name) ? (name as TierName) : START_TIER;
  if (own) QUALITY_NOW.own = own;
  layStarts();
  return QUALITY_NOW.name;
}

/**
 * What is held by hand in a setting's place, a number at a time: the debug menu's name for its slider and the slider's unit ('' before that
 * slider has been made), and the number, in the setting's own unit (a switch's in their sliders'). Empty while nothing is. The page says it
 * beside the setting.
 */
export function ownHeld(key: OwnKey): { slider: string; unit: string; value: number }[] {
  const o = OWN_SETTINGS[key];
  const per = 'rows' in o ? 1 : o.per;
  const out: { slider: string; unit: string; value: number }[] = [];
  for (const row of rowsOf(key)) {
    for (const j of JOINED) {
      const v = j.heldAt(row);
      if (v !== null) out.push({ ...(SLIDER_OF.get(row) ?? { slider: '', unit: '' }), value: Number(v) / per });
    }
  }
  return out;
}

/**
 * A number slider joined to its helper's starts: its start, its ↺ and whether it stands moved are the starts' own, dragging it back to its
 * start lets it go, and where players have the number too it says under which name. `d.set` is the helper's setter, which holds what it sets.
 */
export function joinNumber(d: NumberDial, starts: QualityStarts, k: string): NumberDial {
  if (!starts.has(k)) return d;
  const put = d.set;
  const clear = (): string[] => {
    starts.free(k);
    return [];
  };
  return {
    ...d,
    ...starts.sharedAs(k, d.label, d.unit),
    start: () => starts.start(k) as number,
    startFrom: () => starts.from(k),
    set: (v) => (Math.abs(v - (starts.start(k) as number)) < 1e-6 ? clear() : put(v)),
    hold: { value: d.get, put, moved: () => starts.holds(k), clear },
  };
}

/**
 * The same for a choice of two words, the first for off. With a `letGo` of its own the choice is one the browser remembers (the landmarks'
 * switch): either word chosen stands, the start's too, so what was switched off by hand stays off when the quality would turn it on, and
 * only its ↺ lets it go.
 */
export function joinChoice(d: ChoiceDial, starts: QualityStarts, k: string, words: readonly [off: string, on: string], letGo?: () => string[]): ChoiceDial {
  if (!starts.has(k)) return d;
  const start = (): string => words[starts.start(k) ? 1 : 0];
  const put = d.set;
  const clear = letGo ?? ((): string[] => {
    starts.free(k);
    return [];
  });
  return {
    ...d,
    ...starts.sharedAs(k, d.label),
    start,
    startFrom: () => starts.from(k),
    set: (v) => (!letGo && v === start() ? clear() : put(v)),
    hold: { moved: () => starts.holds(k), clear, value: d.get, put },
  };
}
