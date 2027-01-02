// The dials of a ship's guns (src/ui/dials.ts), as sliders in the debug menu when `shipGuns` is picked: when they turn, how fast
// they fire and how hard, how many computers work them at once and how well, and how your own feels under your hand. Each is set
// through `tuneShipGuns`, as `__debug.shipGuns` sets it, so the line the menu copies out is that helper's own argument. Every
// number is the owner's to move.
//
// Pure: it imports the numbers and the dials' own types and nothing of the page.
import type { ChoiceDial, DialGroup, DialSet, NumberDial } from '../ui/dials.ts';
import { readDials } from '../ui/dials.ts';
import { SHIP_GUNS, gunsTurn, tuneShipGuns, type ShipGunsTune } from './gunSeats.ts';

const asleep = (): string | null => (gunsTurn() ? null : 'needs the guns that turn');
type Numbers = { [K in keyof ShipGunsTune]: ShipGunsTune[K] extends number ? K : never }[keyof ShipGunsTune];
function dial(key: Numbers, label: string, note: string, min: number, max: number, step: number, unit = ''): NumberDial {
  return {
    kind: 'number', key, label, note, min, max, step, unit, idle: asleep,
    get: () => SHIP_GUNS[key],
    set: (v) => {
      tuneShipGuns({ [key]: v });
      return SHIP_GUNS[key] === v ? [] : [`held at ${SHIP_GUNS[key]}`];
    },
  };
}
const TURN: ChoiceDial = {
  kind: 'choice',
  key: 'guns',
  label: "The ship's guns turn",
  note: 'mine: with the flight by pointing (__debug.shipFlight), and not without it. on, off: whatever you fly by. Off, the ship fires them straight ahead as it always did.',
  choices: ['mine', 'on', 'off'],
  get: () => SHIP_GUNS.guns,
  set: (v) => {
    tuneShipGuns({ guns: v });
    return [];
  },
};
const HOLD: ChoiceDial = {
  kind: 'choice',
  key: 'hold',
  label: 'Your aim is held',
  note: 'world: it stays where you point while the ship turns under you. ship: it turns with the ship.',
  choices: ['world', 'ship'],
  get: () => SHIP_GUNS.hold,
  idle: asleep,
  set: (v) => {
    tuneShipGuns({ hold: v });
    return [];
  },
};
const GROUPS: DialGroup[] = [
  {
    title: 'The guns',
    note: 'A gun with you or a computer at it. With nobody there your trigger at the controls fires the ship\'s own way, as much in all as it always did.',
    dials: [
      TURN,
      dial('every', 'Between two shots', 'How long each gun takes from one shot to the next. Each has a clock of its own; a better capacitor makes it quicker.', 0.08, 1.2, 0.01, 's'),
      dial('damage', 'What a shot does', 'As a share of what the gun fitted there does: 1 is all of it, about 31 for a stock one.', 0.1, 3, 0.05),
      dial('slewDeg', 'How fast a gun turns', 'It changes how it looks and how heavy it feels. Much under 60 and it comes late to where you aim.', 20, 400, 5, 'deg/s'),
    ],
  },
  {
    title: 'Computers at the guns',
    note: 'They need a flight computer fitted, or an astromech on a ship with a socket for one (the ship menu, Edit). With none nobody shoots by himself.',
    dials: [
      dial('most', 'Fighting at once', 'How many of them fight at the same time, whatever the number of guns. The others look about.', 0, 8, 1),
      dial('skill', 'How good the plainest is', '0 is a rookie, 1 a good gunner, 2 an ace, 3 a machine. Against fighters as they fly about 8 shots in a hundred hit at 0, 14 at 1, 15 at 2, 23 at 3.', 0, 3, 0.05),
      dial('better', 'How much better the best is', 'Added to that for the best computer there is (the sixth), and a part of it for those between. 0: every computer is as good as the plainest.', 0, 3, 0.05),
    ],
  },
  {
    title: 'At a gun yourself',
    dials: [
      HOLD,
      dial('mouse', 'Mouse speed', "Over the camera's own.", 0.2, 3, 0.05),
      dial('snapDeg', 'Helped onto the ring', 'Within so many degrees of the ring ahead of an enemy your shots go to it exactly. 0: never.', 0, 8, 0.1, 'deg'),
      dial('back', 'View from behind: back', 'How far back along your aim the view stands. The wheel makes it from two thirds of this to twice as much, and it comes in by itself where the hull or a steep aim wants it nearer.', 4, 40, 0.5, 'm'),
      dial('over', 'View from behind: out', 'How far out over the gun it stands, by the same share as it is back.', 0, 15, 0.1, 'm'),
    ],
  },
];
export const GUN_DIALS: DialSet = { helper: 'shipGuns', groups: GROUPS, shipped: readDials(GROUPS) };
