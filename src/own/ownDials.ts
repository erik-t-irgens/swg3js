// The numbers of kept rides and ships as sliders in the debug menu, when `kept` is picked: each set through `tuneKept`, exactly as
// `__debug.kept({ tune })` sets it, so the limits and the words are the console's own.
//
// Pure: it imports the numbers and nothing of the page, so a node test moves every dial through the real table.
import type { ChoiceDial, DialGroup, DialSet, NumberDial } from '../ui/dials.ts';
import { readDials } from '../ui/dials.ts';
import { KEPT_TUNE, tuneKept, type KeptTune } from './ownTune.ts';

type Numbers = { [K in keyof KeptTune]: KeptTune[K] extends number ? K : never }[keyof KeptTune];

const dial = (k: Numbers, label: string, min: number, max: number, step: number, unit: string, note: string): NumberDial => ({ kind: 'number', key: `tune.${k}`, label, note, min, max, step, unit, get: () => KEPT_TUNE[k], set: (v) => tuneKept({ [k]: v }) });

const FIELD: ChoiceDial = {
  kind: 'choice',
  key: 'tune.field',
  label: 'A wreck can be got going once',
  note: 'on: a wreck is brought to limp where you stand, once, until a garage has had it. off: only a garage helps.',
  choices: ['on', 'off'],
  get: () => (KEPT_TUNE.field ? 'on' : 'off'),
  set: (v) => tuneKept({ field: v }),
};

const GROUPS: DialGroup[] = [
  {
    title: 'Calling a ride',
    dials: [
      dial('hold', 'Hold the key for', 0.05, 0.6, 0.01, 's', "How long the datapad's key is held before the ring comes up. Shorter is quicker; too short and a tap brings up the ring."),
      dial('standReach', 'Stands where you left it', 10, 400, 5, 'm', 'How near you have to be before a ride you left standing is stood there again.'),
    ],
  },
  {
    title: 'A wreck',
    note: 'A ride that is destroyed stays yours and is repaired at a garage, or at a starport where no garage is near it.',
    dials: [
      dial('garageSeconds', 'A garage takes', 0, 60, 0.5, 's', 'Seconds over a whole wreck; less for less.'),
      dial('garagePrice', 'And asks for', 0, 5000, 50, 'credits', 'For a whole wreck; less for less. Nought until credits can be earned.'),
      FIELD,
      dial('fieldSeconds', 'Getting it going takes', 0, 60, 0.5, 's', 'Seconds, where you stand.'),
      dial('limpSpeed', 'Then it goes at', 0.1, 1, 0.05, '', 'The share of its speed it limps at.'),
      dial('limpHp', 'And is as whole as', 1, 100, 1, '%', 'Under 34 % it smokes and drives as battered as any hull does, besides going slower.'),
      dial('garageReach', 'At a garage within', 5, 150, 1, 'm', 'How near its middle you have to stand.'),
      dial('portReach', 'At a starport within', 10, 300, 5, 'm', 'How near its middle you have to stand.'),
      dial('garageNear', 'A starport mends rides where no garage is within', 0, 5000, 50, 'm', 'Nearer than this, the garage has the rides and the starport only the ships.'),
    ],
  },
  {
    title: 'A ship',
    note: 'A ship is never lost: blown up, it comes back with parts broken and flies with what is left.',
    dials: [
      dial('shipHull', 'Comes back with', 0.05, 1, 0.01, '', 'The share of its hull it has then.'),
      dial('shipBroken', 'Parts broken, at least', 0, 9, 1, '', 'Shield, gun and booster go first, the engine last.'),
      dial('partSeconds', 'A starport takes, a part', 0, 30, 0.5, 's', 'Seconds for each broken part; its hull and armour count as one.'),
      dial('partPrice', 'And asks for, a part', 0, 2000, 10, 'credits', 'Nought until credits can be earned.'),
      dial('droidSeconds', 'Its droid takes, a part', 5, 600, 5, 's', 'Seconds for each broken part, flying or put away, where an astromech sits in the socket.'),
      dial('droidShare', 'And gets it back to', 0.05, 1, 0.05, '', 'The share of the part it can mend; the rest is a starport’s work.'),
      dial('droidQuiet', 'Once nobody has shot for', 0, 60, 1, 's', 'Under fire it mends nothing.'),
      dial('spaceSeconds', 'Adrift, a ship comes after', 0, 60, 0.5, 's', 'In space with no ship of yours about, one comes and takes you aboard: the one you flew last, or one to borrow.'),
    ],
  },
];

export const KEPT_DIALS: DialSet = { helper: 'kept', groups: GROUPS, shipped: readDials(GROUPS) };

export const keptDialsFor = (helper: string): DialSet | null => (helper === KEPT_DIALS.helper ? KEPT_DIALS : null);
