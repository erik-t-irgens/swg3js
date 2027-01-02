// How the Escape menu lays out its words: an explanation's first sentence with the rest a click away, a control's name apart
// from what it does in each place, and the keys in groups.
//
// Pure: no page. Rule for this file (node runs it with type stripping): every value import with its `.ts`.

import type { Action } from '../core/input.ts';

/** An explanation is cut at its first sentence's end where that is at least this far in and leaves at least this much. */
const FIRST_LEAST = 24;
const REST_LEAST = 24;

/** Where an explanation's first sentence ends, past its stop: the first one far enough in with no bracket open round it, and nothing (0) once markup comes before one. */
function firstEnd(hint: string): number {
  let open = 0;
  for (let i = 0; i < hint.length - 1; i++) {
    const c = hint[i];
    if (c === '<') return 0;
    if (c === '(') open++;
    else if (c === ')') open--;
    else if (i >= FIRST_LEAST && open <= 0 && /[.;:]/.test(c) && /\s/.test(hint[i + 1])) return i + 1;
  }
  return 0;
}

/**
 * An explanation with what comes after its first sentence folded away behind a "More", which the menu opens on a click
 * (`openMore`). One that is short, or whose first sentence carries markup, is left whole.
 */
export function shortHint(hint: string): string {
  const first = hint.slice(0, firstEnd(hint));
  if (!first || hint.length < first.length + REST_LEAST) return hint;
  const rest = hint.slice(first.length).trim();
  return `${first.replace(/[;:]$/, '.')}<span class="more"> ${rest}</span> <button type="button" class="more-btn" aria-expanded="false">More</button>`;
}

/**
 * A control's name, and what its brackets say it does in each place, which goes under it. Only a name that is followed by one
 * bracket and nothing more is taken apart: one that goes on after it ("Roll left (adrift in space); lean left (racing ...)") says
 * two things, and is left as it is written.
 */
export function labelParts(label: string): { name: string; more: string } {
  const at = label.indexOf(' (');
  let open = 0;
  let close = at;
  for (let i = at + 1; at > 0 && i < label.length; i++) {
    if (label[i] === '(') open++;
    else if (label[i] === ')' && --open === 0) {
      close = i;
      break;
    }
  }
  if (at <= 0 || close !== label.length - 1) return { name: label, more: '' };
  return { name: label.slice(0, at), more: label.slice(at + 2, -1) };
}

/** The Controls page's groups, each action in one of them and in the order shown. */
export const KEY_GROUPS: readonly { title: string; actions: readonly Action[] }[] = [
  { title: 'Moving', actions: ['forward', 'back', 'left', 'right', 'jump', 'crouch', 'prone', 'kneel', 'walk', 'speedUp'] },
  { title: 'Fighting', actions: ['attack', 'altAttack', 'altFire', 'block', 'saberThrow', 'saberToggle', 'saberStyle', 'slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'slot6'] },
  { title: 'The grapple', actions: ['grappleFire', 'reelIn', 'reelOut', 'grappleBoost', 'grappleHaul'] },
  { title: 'Other players', actions: ['answerYes', 'answerNo'] },
  { title: 'Riding and flying', actions: ['mount', 'freeLook', 'raceMode', 'repair', 'ship', 'target', 'gunSeat', 'wings', 'brake', 'rollLeft', 'rollRight'] },
  { title: 'Windows', actions: ['map', 'waypoints', 'group', 'inventory', 'skills', 'datapad', 'journal', 'hideHud', 'emoteWheel', 'emote1', 'emote2', 'emote3', 'emote4', 'flashlight'] },
  { title: 'Building', actions: ['placeTurn', 'placeLift', 'takeProp', 'putAway', 'placeLayer', 'trackGate'] },
  { title: 'Developer', actions: ['spawner', 'switchClass', 'noclip', 'noclipFaster', 'noclipSlower', 'noclipDown', 'fastForward', 'debugMenu'] },
];

/** The actions offered, in those groups: an action no group names is under Other, so none is ever left off the page. */
export function keyGroups(offered: readonly Action[]): { title: string; actions: Action[] }[] {
  const left = new Set(offered);
  const out: { title: string; actions: Action[] }[] = [];
  for (const g of KEY_GROUPS) {
    const actions = g.actions.filter((a) => left.delete(a));
    if (actions.length) out.push({ title: g.title, actions });
  }
  // The world editor's are many and all named for it.
  const editor = [...left].filter((a) => a.startsWith('editor'));
  for (const a of editor) left.delete(a);
  if (editor.length) out.push({ title: 'The world editor', actions: editor });
  if (left.size) out.push({ title: 'Other', actions: [...left] });
  return out;
}
