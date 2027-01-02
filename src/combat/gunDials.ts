// The gunner's dials (src/ui/dials.ts): the numbers of how a scope feels at the eye, on sliders in the debug menu when `guns` is
// picked. Each is set through `tuneScope`, exactly as `__debug.guns({ scope: { ... } })` sets it, so the clamps and the words are the
// console's own, and the line the menu copies out is that helper's own argument. Where each starts is the owner's shooting range's or
// said beside it in `SCOPE_TUNE`; how it ought to feel is his.
//
// Pure: it imports the tune table and the dials' own types and nothing of the page, so a node test moves every dial through the real
// table.
import type { DialGroup, DialSet, NumberDial } from '../ui/dials.ts';
import { readDials } from '../ui/dials.ts';
import { SCOPE_TUNE, tuneScope, type ScopeTune } from './gunRules.ts';

/** A number of `SCOPE_TUNE`, set through `tuneScope`. */
function dial(k: keyof ScopeTune, label: string, min: number, max: number, step: number, unit: string, note: string): NumberDial {
  return { kind: 'number', key: `scope.${k}`, label, note, min, max, step, unit, get: () => SCOPE_TUNE[k], set: (v) => tuneScope({ [k]: v }) };
}

const GUN_GROUPS: DialGroup[] = [
  {
    title: 'A scope swaying',
    note: 'Under the new gun rules, with a rifle, a slug rifle or a disruptor aimed. Closer in, the same sway is as much larger on the screen.',
    dials: [
      dial('sway', 'Sway, a rifle', 0, 1, 0.01, '°', "How far a rifle's scope wanders, standing still."),
      dial('swayLong', 'Sway, slug rifle and disruptor', 0, 1, 0.01, '°', 'How far the long scopes wander, standing still.'),
      dial('moving', 'More on the move', 0, 5, 0.1, '×', 'How much is added while you walk: 1 is as much again, 0 is nothing.'),
      dial('low', 'Crouched, kneeling or lying', 0, 1, 0.05, '×', 'What is left of it when you are low.'),
      dial('spent', 'Out of breath', 1, 4, 0.1, '×', 'How many times as far it sways once the breath you held has run out.'),
      dial('ease', 'Comes and goes over', 0.02, 2, 0.02, 's', 'How long the sway takes to grow or settle as you start or stop walking, crouch, or put the scope to your eye.'),
    ],
  },
  {
    title: 'A breath held',
    note: 'The sprint key, held at a scope.',
    dials: [
      dial('held', 'Takes away', 0, 1, 0.01, '', 'How much of the sway a held breath takes: 1 stands dead still.'),
      dial('breath', 'Lasts', 0.1, 15, 0.1, 's', 'How long you can hold it.'),
      dial('rest', 'Comes back in', 0.1, 15, 0.1, 's', 'How long it takes to come back from nothing.'),
    ],
  },
  {
    title: 'Going to the eye',
    dials: [
      dial('at', 'The glass comes at', 0.3, 0.99, 0.01, '', 'How far up the gun has to be for the view to go through its scope: lower is sooner.'),
      dial('before', 'Closer on the way', 1, 2, 0.05, '×', 'How much closer you see while the gun is still coming up.'),
    ],
  },
];

/** The dials, with the values the game shipped (read once, as this module loads, before anything can move them). */
export const GUN_DIALS: DialSet = { helper: 'guns', groups: GUN_GROUPS, shipped: readDials(GUN_GROUPS) };

/** The dials `__debug.guns` has, or null: what the debug menu asks as a helper is picked. */
export function gunDialsFor(helper: string): DialSet | null {
  return helper === 'guns' ? GUN_DIALS : null;
}
