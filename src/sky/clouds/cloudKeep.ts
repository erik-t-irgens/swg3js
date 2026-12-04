// A sky kept from the cloud lab for play (the lab-and-menu build of 3 December, the owner's "I wish I could set changes to then play
// in"): what it holds, the console call it is, and its pin in the debug menu's own store, so the menu and the lab never disagree
// about what is pinned. Pure: no DOM, nothing of the run's; the node test reads it as it stands.
//
// A kept sky HOLDS the lab's stack of layers (the type it laid, or a preset's mix, at its base, thickness and cover), every cloud dial
// of the lab's tabs as it stands off its start (the scale, the type curves, the situations' strengths, the high clouds' density, his
// recipe, the look, the march) and every type's sheet and situations. It NEVER carries the lab's held clock (the weather held at none,
// its clock stopped, the level held, the day stopped on the hour), its sun (the hour and the dusk sun's height), the camera, god mode,
// the eye's hold, best possible's march dials or the flight ask, nor the situations' preview: in play the level follows the world's
// weather and the strengths are the game's own. It is laid as the world's stack until a travel, the world's start put back, or the
// debug menu's Reset all, which gives the world's sky back and takes its pin off (one step: Ctrl+Z pins it again); pinned, it is laid
// again once the first world is up after a reload.

import { sameCall, setAtStart, type CallRecord } from '../../ui/debugModel.ts';
import type { HistoryChange, HistoryState } from '../../ui/dialHistory.ts';

/** What a kept sky is: the lab's layers (in `__debug.clouds({ layers })`'s form) and its dials (in `clouds({ tune })`'s). */
export interface KeptSky {
  layers: Record<string, unknown>[];
  tune: Record<string, unknown>;
}

/** The most a pin's arguments may run to: the debug menu's store keeps no more of a call (`debugModel.ts`' `recordOf`). */
export const KEPT_ARGS_MOST = 4000;

/**
 * A kept sky as the inside of the clouds helper's call: `{ keep: { layers: [...], tune: {...} } }`, plain JavaScript the debug
 * menu's box reads back (`evaluateArgs`), so the pin sets exactly this again. Its sheets replace whatever sheets stand
 * (`replaceSheets`), so a kept sky stands alone.
 */
export function keptSkyArgs(k: KeptSky): string {
  const tune = { ...k.tune };
  if (tune.sheets && typeof tune.sheets === 'object') tune.replaceSheets = true;
  return `{ keep: ${JSON.stringify({ layers: k.layers, tune })} }`;
}

/** Whether a pin is a kept sky: the clouds helper's, its argument a `keep`. */
export function isKeptPin(r: CallRecord): boolean {
  return r.helper === 'clouds' && r.on === 'debug' && /^\{\s*keep\s*:/.test(r.args.trim());
}

/** The kept sky pinned now, if any (the last, should there be more than one). */
export function keptPinOf(pinned: readonly CallRecord[]): CallRecord | null {
  let out: CallRecord | null = null;
  for (const p of pinned) if (isKeptPin(p)) out = p;
  return out;
}

/**
 * The pins with a kept sky pinned and ticked to run at start in place of any kept sky pinned before it, or with none at all (`args`
 * null): one kept sky at a time, so the lab's Pin and the menu's list of pins are one thing. Any other pin, a dial line of the clouds
 * helper's among them, stays as it was. Answers the new list and words for what happened.
 */
export function pinKeptSky(pinned: readonly CallRecord[], args: string | null): { list: CallRecord[]; words: string } {
  const rest = pinned.filter((p) => !isKeptPin(p));
  const had = rest.length !== pinned.length;
  if (args === null) return { list: rest, words: had ? 'the kept sky is no longer pinned' : 'no kept sky was pinned' };
  const text = args.trim();
  if (text.length > KEPT_ARGS_MOST) return { list: pinned.slice(), words: `the kept sky is ${text.length} characters, past the ${KEPT_ARGS_MOST} a pin keeps: not pinned (fewer moved dials or sheets would fit)` };
  const rec: CallRecord = { helper: 'clouds', on: 'debug', args: text };
  const list = setAtStart([...rest.filter((p) => !sameCall(p, rec)), rec], rec, true);
  return { list, words: had ? 'the kept sky pinned in place of the one pinned before: it is laid again once the first world is up after a reload' : 'the kept sky pinned: it is laid again once the first world is up after a reload' };
}

// ---- Reset all unpins it (his answer of 3 December: "yes, Reset all should unpin it too")

/**
 * The key the debug menu's slider history keeps the kept sky's pin under. No dial has it: a Reset all of the clouds' sliders takes the
 * pin off in the same step as the sliders, so one Ctrl+Z pins it again beside them, and Ctrl+Y takes it off again.
 */
export const KEPT_PIN_KEY = 'keptSkyPin';

/** The pin as the history keeps it: its arguments while a kept sky is pinned (on), nothing when none is. */
export function keptPinState(pinned: readonly CallRecord[]): HistoryState {
  const p = keptPinOf(pinned);
  return p ? { v: p.args, on: true } : { v: '', on: false };
}

/**
 * A Reset all of `helper`'s sliders: the clouds helper's takes the kept sky's pin off too, and answers the history's change for it;
 * any other helper's, or one with no kept sky pinned, leaves the pins as they are (change null).
 */
export function unpinOnResetAll(pinned: readonly CallRecord[], helper: string): { list: CallRecord[]; change: HistoryChange | null } {
  const from = keptPinState(pinned);
  if (helper !== 'clouds' || !from.on) return { list: pinned.slice(), change: null };
  return { list: pinKeptSky(pinned, null).list, change: { key: KEPT_PIN_KEY, from, to: { v: '', on: false } } };
}

/** A step of the history put back on the pin: pinned again (ticked to run at start) when its state is on, taken off when not. */
export function putKeptPinState(pinned: readonly CallRecord[], s: HistoryState): { list: CallRecord[]; words: string } {
  return pinKeptSky(pinned, s.on ? String(s.v) : null);
}
