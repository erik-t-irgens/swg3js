// The developer's tools: who has them, what a press of a window's key does to the strip that is up, which key shuts a window, and
// what is said to somebody whose window was left without a key.
//
// Pure: no page. Rule for this file (node runs it with type stripping): every value import with its `.ts`.

import type { Action } from '../core/input.ts';
import type { OwnTab, StripName, ToolTab } from './tabs.ts';

type Keys = Readonly<Partial<Record<Action, readonly string[]>>>;

/** Whom a server lets have the tools (`server/tools.mjs`): everybody, which a server that says nothing of them means too, or its admin alone. */
export type ToolsFor = 'everyone' | 'admin';

/** Whether the tools are here for this player: `yes`, `off` by their own switch, or `kept` by the server to its admin. */
export type ToolsHere = 'yes' | 'off' | 'kept';

export function toolsHere(on: boolean, server: ToolsFor, admin: boolean): ToolsHere {
  if (server === 'admin' && !admin) return 'kept';
  return on ? 'yes' : 'off';
}

/** The most letters of anything said here: a line of the message line is one row, and what does not fit in it is cut off (`hud.css`). */
export const SAID_MOST = 56;
/** Said to somebody who asks for the tools, or takes up something new, where the server keeps that to its admin. */
export const TOOLS_KEPT = 'On this server only its admin has the developer tools.';
export const NEW_KEPT = 'On this server only its admin can put up something new.';
/** Said to a click on their button while the player is down, or a jump or a shuttle has them. */
export const TOOLS_WAIT = "The developer tools can't open just now.";
/** Said to whoever swaps the class while they fly: the body is held there, and another kit would give it its hands back. */
export const CONTROLS_WORDS = 'Not at the controls: let go of them first.';

/** What opened the tools: their own key (or the Escape menu's button), or the garage's. */
export type ToolsKey = 'spawner' | 'datapad';

/**
 * The key that shuts a window of a strip, as a code, '' for none. The tools are shut by the key that opened them and always by
 * their own; the garage's own key shuts it too; Skills has a key beside the inventory's. With the world editor on (`editor`) the
 * inventory's is the only one of them that is read.
 */
export function shutKey(window: string, strip: StripName, openedBy: ToolsKey, keys: Keys, editor = false): string {
  const garage = window === 'garage' || window === 'shipedit';
  const by: readonly Action[] =
    strip === 'own' ? (window === 'force' ? ['skills', 'inventory'] : ['inventory']) : strip === 'garage' ? ['datapad'] : openedBy === 'datapad' ? ['datapad', 'spawner'] : garage ? ['spawner', 'datapad'] : ['spawner'];
  for (const a of by) {
    if (editor && a !== 'inventory') continue;
    const code = keys[a]?.[0];
    if (code) return code;
  }
  return '';
}

/** What a press or a click comes to: a window of a strip opened from nothing, gone to from another, or what is up shut. */
export interface Turn {
  readonly strip: StripName;
  readonly tab: OwnTab | ToolTab;
  readonly how: 'open' | 'tab' | 'shut';
}

/**
 * Which strip is up and what the keys do to it. Housing, Props and Appearance hang on both strips, so which window is open does not
 * say whose it is: this does. `up` is the tab of the strip's window on the screen now ('shipedit' for a ship's edit page), or null.
 */
export class Strips {
  /** The strip the window up now hangs on, or the last one did. */
  at: StripName = 'own';
  /** What opened the tools, or the garage by itself. */
  by: ToolsKey = 'spawner';
  private own: OwnTab = 'backpack';
  private tool: ToolTab = 'garage';

  private turn(strip: StripName, tab: OwnTab | ToolTab, how: Turn['how']): Turn {
    if (how !== 'shut') this.at = strip;
    return { strip, tab, how };
  }

  /** I: the player's own menu on the tab used last; again, whichever tab is up, it shuts. */
  inventory(up: string | null): Turn {
    return this.turn('own', this.own, up !== null && this.at === 'own' ? 'shut' : 'open');
  }

  /** C: Skills, and again shut. It is no tab I comes back to for having been opened so. */
  skills(up: string | null): Turn {
    return this.turn('own', 'force', up === 'force' ? 'shut' : up !== null ? 'tab' : 'open');
  }

  /** F8, or the Escape menu's button: the tools on the tab used last; again, whichever tab is up, they shut. */
  tools(up: string | null): Turn {
    const here = up !== null && this.at === 'tools';
    if (!here) this.by = 'spawner';
    return this.turn('tools', this.tool, here ? 'shut' : 'open');
  }

  /**
   * B: the garage, a tab of the tools, or by itself where this player has not got them (`tools` false), since nothing else gives a
   * ride yet. Again it shuts, whichever of the tools' tabs was gone to from there; over tools their own key opened, B goes to the
   * garage first.
   */
  garage(up: string | null, tools: boolean): Turn {
    const here = this.at === 'own' ? null : up;
    const shut = here !== null && (this.by === 'datapad' || here === 'garage' || here === 'shipedit');
    if (!shut) {
      this.by = 'datapad';
      this.tool = 'garage';
    }
    return this.turn(tools ? 'tools' : 'garage', 'garage', shut ? 'shut' : here !== null ? 'tab' : 'open');
  }

  /** A tab of the strip that is up clicked. */
  pick(tab: string): Turn {
    if (this.at === 'own') return this.openOwn(tab as OwnTab);
    if (this.at === 'tools') this.tool = tab as ToolTab;
    return this.turn(this.at, tab as ToolTab, 'tab');
  }

  /** A tab of the player's own menu opened by something other than its key: a trainer's Skills, the deeds at your door. */
  openOwn(tab: OwnTab): Turn {
    this.own = tab;
    return this.turn('own', tab, 'tab');
  }

  /** The tools have gone from under the window `up`: whether it may stay, which the garage's may, by itself. */
  lost(up: string): boolean {
    if (up !== 'garage' && up !== 'shipedit') return false;
    this.at = 'garage';
    this.by = 'datapad';
    return true;
  }

  /** The next I opens the backpack. */
  reset(): void {
    this.own = 'backpack';
  }
}

/** The windows with a key of their own, and what is said when one has none (it may still be a tab of another). The map's other tabs are a click away from the map. */
const WINDOWS: readonly (readonly [Action, string])[] = [
  ['map', 'The map has no key now.'],
  ['inventory', 'The inventory has no key now.'],
  ['skills', 'Skills has no key now.'],
  ['datapad', 'The garage has no key now.'],
  ['journal', 'The journal has no key now.'],
  ['spawner', 'The developer tools have no key now.'],
];
const SET_ONE = 'Set one under Escape, Controls.';

/**
 * The windows no key opens because one the player chose for something else took it, and the lines that say so, a window each and
 * then where to set one; none when every one of them has been told before (`told`). An action emptied on purpose is the player's own
 * doing and is never told; one that has a key again leaves the list, so it is told again should it lose that one too.
 */
export function keylessWindows(keys: Keys, chose: (a: Action) => boolean, told: readonly string[], tools: boolean): { lines: string[]; told: Action[] } {
  const without = WINDOWS.filter(([a]) => !keys[a]?.length && !chose(a));
  // The tools are not missed by somebody who has not got them, and are told of when they come.
  const wanted = (a: Action): boolean => a !== 'spawner' || tools;
  const lines = without.filter(([a]) => wanted(a) && !told.includes(a)).map(([, says]) => says);
  if (lines.length) lines.push(SET_ONE);
  return { lines, told: without.map(([a]) => a).filter((a) => wanted(a) || told.includes(a)) };
}

/**
 * The first screen's line of keys, as markup, by the player's own bindings. `cap` spells a key as the display does; an action with no
 * key is left out, and so are the tools where they are not to be had.
 */
export function firstKeys(keys: Keys, cap: (code: string) => string, tools: boolean): string {
  const caps = (...actions: Action[]): string[] => actions.map((a) => keys[a]?.[0]).filter((c) => c !== undefined).map(cap);
  const move = caps('forward', 'left', 'back', 'right');
  const row = (a: Action, does: string): [string, string] => [caps(a).join(''), does];
  const rows: [string, string][] = [
    [move.join(move.every((k) => k.length === 1) ? '' : ' '), 'move'],
    ['Mouse', 'look'],
    ['Wheel', 'zoom (all the way in: first person)'],
    row('jump', 'jump'),
    row('crouch', 'crouch'),
    row('speedUp', 'run'),
    row('walk', 'walk'),
    row('attack', 'attack'),
    row('block', 'block or rapid fire'),
    row('inventory', 'inventory'),
    row('skills', 'skills'),
    row('datapad', 'garage'),
    row('map', 'map'),
    row('hideHud', 'hide the interface'),
    ...(tools ? [row('spawner', 'developer tools')] : []),
    ['Esc', 'menu'],
  ];
  const safe = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return rows.filter(([k]) => k).map(([k, does]) => `<b>${safe(k)}</b> ${does}`).join(' · ');
}
