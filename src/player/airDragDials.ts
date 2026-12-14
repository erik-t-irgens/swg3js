// The air's drag (movement wave 0, part 0b2, `airDrag.ts`) as a dial (src/ui/dials.ts): its one number on a slider in the
// debug menu when `airDrag` is picked, set through `tuneAirDrag`, exactly as `__debug.airDrag({ tune })` sets it, so the line
// the menu copies out is that helper's own argument (`airDrag({ tune: { terminal: 55 } })`). How fast a body may fall is
// feel, and the owner's to judge by hand; it ships off.
//
// Pure: it imports the table and the dials' own types and nothing of the page, so a node test moves the dial through the
// real table.
import type { DialGroup, DialSet, NumberDial } from '../ui/dials.ts';
import { readDials } from '../ui/dials.ts';
import { AIR_DRAG, AIR_DRAG_RANGE, tuneAirDrag } from './airDrag.ts';

const terminal: NumberDial = {
  kind: 'number',
  key: 'tune.terminal',
  label: 'Fastest fall (0 is off)',
  note: "Ships at 0, off: no drag at all. Proposed for when you turn it on: 55, the research's figure for a person falling belly down (real air at the game's doubled gravity would let the same body fall at 79). At 55 a plain jump peaks 4.3 mm lower and a 16 m fall lands at 24.2 m/s where it lands at 25.5.",
  min: AIR_DRAG_RANGE.min,
  max: AIR_DRAG_RANGE.max,
  step: 1,
  unit: 'm/s',
  get: () => AIR_DRAG.terminal,
  set: (v) => tuneAirDrag({ terminal: v }),
  text: (v) => (v > 0 ? `${Math.round(v * 3.6)} km/h` : 'off'),
};

export const AIR_DRAG_GROUPS: DialGroup[] = [
  {
    title: 'Air drag (movement wave 0)',
    note: "The air slows a body in flight by the square of its speed, so a fall never passes the speed set here: a fall, a jump, a hop off a ledge, the grappling hook's flights and swings. Never on the ground, in water or in space; aboard a ship, against the room's own air. The climbing's own flights (bars, poles, ropes) do not take it yet. 0 is off, as shipped.",
    dials: [terminal],
  },
];

export const AIR_DRAG_DIALS: DialSet = { helper: 'airDrag', groups: AIR_DRAG_GROUPS, shipped: readDials(AIR_DRAG_GROUPS) };

/** The dials `__debug.airDrag` has, or null: what the debug menu asks as a helper is picked. */
export function airDragDialsFor(helper: string): DialSet | null {
  return helper === 'airDrag' ? AIR_DRAG_DIALS : null;
}
