// The step-up (movement wave 0, part 0d, `stepUpTune.ts`) as two dials (src/ui/dials.ts): the tallest riser climbed and
// the least tread on top of one, on sliders in the debug menu when `stepUp` is picked, each set through `tuneStepUp`,
// exactly as `__debug.stepUp({ tune })` sets it, so the line the menu copies out is that helper's own argument
// (`stepUp({ tune: { height: 0.6 } })`). How high a step the feet take is feel, and the owner's to judge by hand; both ship
// at the game's own numbers.
//
// Pure: it imports the table and the dials' own types and nothing of the page, so a node test moves the dials through the
// real table.
import type { DialGroup, DialSet, NumberDial } from '../ui/dials.ts';
import { readDials } from '../ui/dials.ts';
import { STEP_UP, STEP_UP_RANGE, tuneStepUp } from './stepUpTune.ts';

const height: NumberDial = {
  kind: 'number',
  key: 'tune.height',
  label: 'Highest step',
  note: "Ships at 0.5 m, the game's own. The tallest riser the feet climb without a jump, for you and the fighters alike (the creatures keep 0.5). Some bazaar squares have a floor step higher than 0.5: the range is a guess until they are measured. Past about 0.8 a step would climb more than the plain jump.",
  min: STEP_UP_RANGE.height.min,
  max: STEP_UP_RANGE.height.max,
  step: 0.01,
  unit: 'm',
  get: () => STEP_UP.height,
  set: (v) => tuneStepUp({ height: v }),
};

const tread: NumberDial = {
  kind: 'number',
  key: 'tune.tread',
  label: 'Least tread on a step',
  note: "Ships at 0.2 m, the game's own. How deep the top of a riser must be before the engine's own step-up lifts the body onto it; a riser with less on top is climbed by the game's own step (up to the highest step) or not at all.",
  min: STEP_UP_RANGE.tread.min,
  max: STEP_UP_RANGE.tread.max,
  step: 0.01,
  unit: 'm',
  get: () => STEP_UP.tread,
  set: (v) => tuneStepUp({ tread: v }),
};

export const STEP_UP_GROUPS: DialGroup[] = [
  {
    title: 'Step-up (movement wave 0)',
    note: 'What a body on its feet climbs without a jump: yours and the fighters\'. A vault never starts under the highest step. Creatures and the navigation grid keep 0.5 m.',
    dials: [height, tread],
  },
];

export const STEP_UP_DIALS: DialSet = { helper: 'stepUp', groups: STEP_UP_GROUPS, shipped: readDials(STEP_UP_GROUPS) };

/** The dials `__debug.stepUp` has, or null: what the debug menu asks as a helper is picked. */
export function stepUpDialsFor(helper: string): DialSet | null {
  return helper === 'stepUp' ? STEP_UP_DIALS : null;
}
