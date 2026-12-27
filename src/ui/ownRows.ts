// The Graphics page's settings that follow the quality until a player moves them (`qualityStarts.ts`, `OWN_SETTINGS`): the clouds' five,
// just under the Quality slider, and what every such row says and carries beside its slider or its switch -- the number the quality gives
// it while nobody has moved it, one press back to it once somebody has, and a word where the debug menu holds another number over it.
//
// The rows' ranges and numbers are `OWN_SETTINGS`' and the quality's table's: none is written here. Pure, so a node test reads the very
// rows the menu draws.

import type { Settings } from '../core/settings.ts';
import type { Knob } from './hudPage.ts';
import { REACH_READ } from '../sky/clouds/cloudTune.ts';
import { OWN_SETTINGS, ownHeld, ownMost, ownMoved, ownNow, type OwnKey } from './qualityStarts.ts';

const percent = (v: number): string => `${Math.round(v * 100)}%`;
const km = (v: number): string => `${Math.round(v)} km`;

/** The clouds' settings for players, in the order they stand under the Quality slider. */
export const CLOUD_KNOBS: readonly Knob[] = [
  {
    key: 'cloudFps',
    own: true,
    label: OWN_SETTINGS.cloudFps.label,
    hint: 'When the game runs slower than this, the clouds grow softer to make room, and sharpen again once there is some. 30 keeps them sharp longer. 60 plays smoother and softens them sooner.',
    kind: 'range',
    min: OWN_SETTINGS.cloudFps.min,
    max: OWN_SETTINGS.cloudFps.max,
    maxOf: () => ownMost('cloudFps'),
    step: 1,
    quick: [30, 60],
    format: (v) => `${Math.round(v)} a second`,
    requires: ['skyClouds', 'cloudGiveWay'],
  },
  {
    key: 'cloudGiveWay',
    own: true,
    label: OWN_SETTINGS.cloudGiveWay.label,
    hint: 'On, the clouds grow softer when the game cannot keep the frame rate above. Off, they stay as sharp as they are set, and a slow moment stays slow.',
    kind: 'toggle',
    requires: ['skyClouds'],
  },
  {
    key: 'cloudSharpness',
    own: true,
    label: OWN_SETTINGS.cloudSharpness.label,
    hint: "How fine the clouds' picture is, as a share of your screen's. Higher is crisper and slower; lower is softer and quicker.",
    kind: 'range',
    min: OWN_SETTINGS.cloudSharpness.min,
    max: OWN_SETTINGS.cloudSharpness.max,
    step: 0.01,
    format: percent,
    requires: ['skyClouds'],
  },
  {
    key: 'cloudFine',
    own: true,
    label: OWN_SETTINGS.cloudFine.label,
    hint: 'On, clouds are cut into slices as thin as at Ultra, whatever the quality. Off, the slices are thicker: the graphics card gets time back in every frame, and the soft edges of near clouds may show a faint grain as you move.',
    kind: 'toggle',
    requires: ['skyClouds'],
  },
  {
    key: 'cloudReach',
    own: true,
    label: OWN_SETTINGS.cloudReach.label,
    hint: 'How far off a flat layer of cloud is drawn, one with no heaps or storms in it. Higher fills the sky down to the horizon and costs more. Heaps and storms keep a distance of their own, and the high ice cloud has no end.',
    kind: 'range',
    min: OWN_SETTINGS.cloudReach.min,
    max: OWN_SETTINGS.cloudReach.max,
    step: 1,
    format: km,
    requires: ['skyClouds'],
  },
];

/** The clouds' rows of the page, their switch with them: WebGPU's and our sky's alone (`App.volKnobState`). */
export const CLOUD_ROWS: ReadonlySet<string> = new Set(['skyClouds', ...CLOUD_KNOBS.map((k) => k.key)]);

/** A row's number in words: a switch's, or its own `format`'s. */
function said(k: Knob, v: number): string {
  return k.kind === 'toggle' ? (v > 0.5 ? 'on' : 'off') : k.format ? k.format(v) : String(v);
}

/** The words on a row's button: where its number comes from, or what one press gives back. */
export function ownWords(k: Knob, s: Settings): string {
  return ownMoved(s, k.key as OwnKey) ? "back to Quality's" : 'from Quality';
}

/** What stands beside a row's slider or switch: its numbers a press away, and the button back to the quality's. */
export function ownControls(k: Knob, s: Settings): string {
  const key = k.key as OwnKey;
  const now = ownNow(s, key);
  const quick = (k.quick ?? []).map((v) => `<button class="knob-quick${ownMoved(s, key) && now === v ? ' on' : ''}" data-quick="${key}" data-to="${v}">${v}</button>`).join('');
  return `${quick && `<span class="knob-quicks">${quick}</span>`}<button class="knob-own" data-own="${key}"${ownMoved(s, key) ? '' : ' disabled'}>${ownWords(k, s)}</button>`;
}

/**
 * The word under a row whose number the debug menu, the console or a pin holds: that one is drawn, whatever the row says, and whose ↺ lets it
 * go. A switch that stands for several numbers names each one held.
 */
export function ownHeldNote(k: Knob): string {
  const key = k.key as OwnKey;
  const held = ownHeld(key);
  if (!held.length) return '';
  if ('rows' in OWN_SETTINGS[key]) return `The debug menu holds ${held.map((h) => `${h.slider ? `"${h.slider}"` : 'a slider of this'} at ${h.value}${h.unit && ` ${h.unit}`}`).join(' and ')}, and that wins until ${held.length > 1 ? 'the ↺ of each' : 'its ↺'} is pressed there.`;
  const { slider, value } = held[0];
  return `The debug menu's ${slider ? `"${slider}"` : 'slider of this'} holds this at ${said(k, value)}, and that wins until its ↺ is pressed there.`;
}

/** The word under a row whose number nothing in this sky is drawn by just now; '' while something is. */
export function ownIdleNote(k: Knob): string {
  return k.key === 'cloudReach' && !REACH_READ.plain ? 'This sky has no such layer, so moving it changes nothing here.' : '';
}
