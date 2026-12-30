// The lamps' sliders (`src/ui/dials.ts`), in the debug menu when `lamps` is picked. Each moves a number of `LAMP_TUNE` through `tuneLamps`,
// exactly as `__debug.lamps({ tune })` does, so a slider and a typed line can never mean two things. How strongly a lamp glows, how bright it is
// and how lively a flame is are the owner's to judge by eye.
//
// Pure: it imports the numbers and the dials' own types and nothing of the page, so a node test moves every one of them.
import type { DialGroup, DialSet, NumberDial } from '../../ui/dials.ts';
import { readDials } from '../../ui/dials.ts';
import { LAMP_RANGE, LAMP_TUNE } from './lampTune.ts';

type LampKey = keyof typeof LAMP_RANGE;

/** Numbers of the lamps set, each held to its range; a line of words for whatever was held or is no number of theirs. */
export function tuneLamps(o: Readonly<Record<string, unknown>>): string[] {
  const words: string[] = [];
  for (const [key, v] of Object.entries(o)) {
    if (!Object.hasOwn(LAMP_RANGE, key) || typeof v !== 'number' || !Number.isFinite(v)) {
      words.push(`${key}: no number of the lamps' (${Object.keys(LAMP_RANGE).join(', ')})`);
      continue;
    }
    const [least, most] = LAMP_RANGE[key as LampKey];
    const held = v < least ? least : v > most ? most : v;
    if (held !== v) words.push(`${key} is held to ${least} to ${most}`);
    LAMP_TUNE[key as LampKey] = held;
  }
  return words;
}

function dial(key: LampKey, label: string, step: number, unit: string, note: string): NumberDial {
  return { kind: 'number', key: `tune.${key}`, label, note, min: LAMP_RANGE[key][0], max: LAMP_RANGE[key][1], step, unit, get: () => LAMP_TUNE[key], set: (v) => tuneLamps({ [key]: v }) };
}

const LAMP_GROUPS: DialGroup[] = [
  {
    title: 'Lamps',
    note: 'Street lamps, the small blinking lights and fires: what they give the air and how they look. What they light on the ground is not theirs yet.',
    dials: [
      dial('glow', 'Glow in the air', 0.05, '×', 'How strongly a lamp glows in the air about it. 1 is what a haze one sees 5 km through gives, as for the light shafts; more in fog by itself; 0 no glow at all.'),
      dial('lamp', 'The lamp itself', 0.05, '×', "How bright the lamp's own glass is, and the light of it seen from afar."),
      dial('sunDeg', 'They burn from a sun at', 0.5, '°', 'How high the sun stands over the horizon when the lamps begin to burn; they burn whole four degrees lower. Under nought is after sunset.'),
      dial('far', 'Seen from', 100, 'm', 'How far off a lamp is still seen. They come in over the last fifth of it, one by one.'),
      dial('most', 'How many at once', 1, '', 'The most lamps drawn, the near and bright ones first. Fewer darkens the far end of a large town and buys no time one can measure.'),
      dial('flames', 'How much flames flicker', 0.05, '×', 'Campfires, torches, braziers and candles, the flame and its light together. 1 is each kind in its own way; 0 burns perfectly still. Electric lamps never flicker.'),
      dial('late', 'Shadows may be late by', 1, 'frames', "How long a lamp's shadow in a room may wait where several want theirs drawn at once. 0: never."),
    ],
  },
];

/** The lamps' dials, with the values the game shipped (read once, as this module loads, before anything can move them). */
export const LAMP_DIALS: DialSet = { helper: 'lamps', groups: LAMP_GROUPS, shipped: readDials(LAMP_GROUPS) };

/** The dials the `lamps` helper of `__debug` has, or null: what the debug menu asks as a helper is picked. */
export function lampDialsFor(helper: string): DialSet | null {
  return helper === 'lamps' ? LAMP_DIALS : null;
}
