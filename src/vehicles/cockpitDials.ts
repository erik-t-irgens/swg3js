// The cockpit's own switch in the debug menu (`cockpit` picked): the plain dark inside of a closed speeder, which the owner tries.
// The other things `__debug.cockpit` does are asks about the ship one sits in, and have no slider.
//
// Pure: it imports the table and nothing of the page.
import { readDials, type DialGroup, type DialSet } from '../ui/dials.ts';
import { CABIN, tuneCabin } from './vehicleKinds.ts';

const GROUPS: DialGroup[] = [
  {
    title: 'Inside a closed speeder',
    dials: [
      {
        kind: 'choice',
        key: 'darkCabin',
        label: 'Dark cabin',
        note: 'The T-47 seen from its own seat: a plain dark inside with its windows to look out by. Off, the driver sees no ship at all, as before. Call the speeder up again after moving it; it needs the gallery converted since the windows were cut.',
        choices: ['off', 'on'],
        get: () => (CABIN.dark ? 'on' : 'off'),
        set: (v) => tuneCabin(v),
      },
    ],
  },
];

export const COCKPIT_DIALS: DialSet = { helper: 'cockpit', groups: GROUPS, shipped: readDials(GROUPS) };
