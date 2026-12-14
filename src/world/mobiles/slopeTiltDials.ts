// The creatures' slope tilt (movement wave 0, part 0f, `slopeTilt.ts`) as four dials (src/ui/dials.ts), on sliders in the
// debug menu when `slopeTilt` is picked, each set through `tuneSlopeTilt`, exactly as `__debug.slopeTilt({ tune })` sets it,
// so the line the menu copies out is that helper's own argument (`slopeTilt({ tune: { share: 0.7, most: 35 } })`). How
// far a creature leans to its hill is a look, and the owner's to judge by eye; the share and the most ship at nought, so
// nothing tilts until he turns them up.
//
// Pure: it imports the table and the dials' own types and nothing of the page, so a node test moves the dials through the
// real table.
import type { DialGroup, DialSet, NumberDial } from '../../ui/dials.ts';
import { readDials } from '../../ui/dials.ts';
import { SLOPE_TILT, SLOPE_TILT_RANGE, tuneSlopeTilt } from './slopeTilt.ts';

/** A number of `SLOPE_TILT`, set through `tuneSlopeTilt`. */
function dial(k: keyof typeof SLOPE_TILT, label: string, step: number, unit: string, note: string): NumberDial {
  return { kind: 'number', key: `tune.${k}`, label, note, min: SLOPE_TILT_RANGE[k].min, max: SLOPE_TILT_RANGE[k].max, step, unit, get: () => SLOPE_TILT[k], set: (v) => tuneSlopeTilt({ [k]: v }) };
}

const SLOPE_TILT_GROUPS: DialGroup[] = [
  {
    title: 'Creatures lean to their hill (movement wave 0)',
    note: 'Beyond the near tier (35 m) a creature that is not on the humanoid skeleton and does not fly is pitched toward the ground under its length; nearer ones stay upright until creature IK. Off at nought, as shipped: try a share of 0.7 and a most of 35.',
    dials: [
      dial('share', 'Share of the slope', 0.05, '', 'Ships at 0 (nothing tilts). How much of the slope under its length the body takes: 1 lies along the ground, 0.7 is the proposal (legs take up the rest; a hover takes 0.85).'),
      dial('most', 'Most tilt', 1, '°', 'Ships at 0 (nothing tilts). The steepest it is ever pitched either way. 35 is the proposal, the feet\'s own most and the hover\'s clamp.'),
      dial('ease', 'Settles over', 0.01, 's', 'Ships at 0.25 s, how fast your own hips settle onto their ground. How long a new slope takes to show in the body (about two thirds of it in this time); 0 is at once.'),
      dial('band', 'Fades in over', 0.5, 'm', 'Ships at 5 m. The metres past 35 m over which the lean grows from nothing to whole, so a body walking out of the near tier never tips in a frame; 0 starts it whole at the line.'),
    ],
  },
];

export const SLOPE_TILT_DIALS: DialSet = { helper: 'slopeTilt', groups: SLOPE_TILT_GROUPS, shipped: readDials(SLOPE_TILT_GROUPS) };

/** The dials `__debug.slopeTilt` has, or null: what the debug menu asks as a helper is picked. */
export function slopeTiltDialsFor(helper: string): DialSet | null {
  return helper === 'slopeTilt' ? SLOPE_TILT_DIALS : null;
}
