// The race drive's dials (src/ui/dials.ts): the numbers of how a pod and a racing bike feel, on sliders in the debug
// menu when `race` is picked, and the engines' when `engines` is. Each is set through `tuneRace`, `tuneBase` or
// `tuneEngines`, exactly as `__debug.race({ tune })`, `race({ base })` and `engines({ tune })` set it, so the clamps,
// the words and the drives building their handling again are the console's own; so are those of what a hull does at a
// wall and of a shoved ship, under `hullParts`, through `tuneHull`. A slider's range is ours, chosen wide enough to try
// anything sensible; a number typed into its box may go past it, as far as the helper allows.
//
// Pure: it imports the tune tables and nothing of the page, so a node test moves every dial through the real tables.
import type { ChoiceDial, DialGroup, DialSet, NumberDial } from '../ui/dials.ts';
import { readDials } from '../ui/dials.ts';
import { ENGINE_TUNE, tuneEngines, type EngineTune } from './drivetrain.ts';
import { COCKPIT_DIALS } from './cockpitDials.ts';
import { ENGINE_LOOK_DIALS } from './engineDials.ts';
import { HULL_RULE, tuneHull } from './hullRule.ts';
import { tuneGrip } from './gripDrive.ts';
import { FLIGHT_TUNE, PARTS_TUNE, POD_RISE } from './podPieces.ts';
import type { RaceNumber } from './raceMath.ts';
import { CLOSE_VIEW } from './raceView.ts';
import { CEILING_LEAST, CEILING_MOST, RACE_BASE, RACE_TUNE, tuneBase, tuneRace, type RaceTune } from './raceTune.ts';
import { TRACK_DIALS } from '../race/trackDials.ts';
import { MOTION_DIALS } from '../core/fx/motionDials.ts';

const kmh = (v: number) => `${Math.round(v * 3.6)} km/h`;

/** A number of `RACE_TUNE`, set through `tuneRace`. */
function rule(k: keyof RaceTune, label: string, min: number, max: number, step: number, unit: string, note: string, text?: (v: number) => string): NumberDial {
  const t = RACE_TUNE as unknown as Record<string, number>;
  return { kind: 'number', key: `tune.${k}`, label, note, min, max, step, unit, get: () => t[k], set: (v) => tuneRace({ [k]: v }), text };
}

/** A switch of `RACE_TUNE`, set through `tuneRace`. */
function choice(k: keyof RaceTune, label: string, choices: readonly string[], note: string): ChoiceDial {
  const t = RACE_TUNE as unknown as Record<string, string>;
  return { kind: 'choice', key: `tune.${k}`, label, note, choices, get: () => String(t[k]), set: (v) => tuneRace({ [k]: v }) };
}

/** A number of the pod's handling, set through `tuneBase`; the racing bike is made from the pod again, so it follows. */
function pod(k: RaceNumber, label: string, min: number, max: number, step: number, unit: string, note: string, text?: (v: number) => string): NumberDial {
  const b = RACE_BASE.podracer as unknown as Record<string, number>;
  return { kind: 'number', key: `base.podracer.${k}`, label, note, min, max, step, unit, get: () => b[k], set: (v) => tuneBase({ podracer: { [k]: v } }), text };
}

/** A number of a pod's pieces or of the close view behind them, set through `tuneGrip` as `race({ numbers })` sets it. */
const PIECES = { parts: PARTS_TUNE, flight: FLIGHT_TUNE, rise: POD_RISE, view: CLOSE_VIEW.pod, rideView: CLOSE_VIEW.bike };
function piece(of: keyof typeof PIECES, k: string, label: string, min: number, max: number, step: number, unit: string, note: string, text?: (v: number) => string): NumberDial {
  const t = PIECES[of] as Record<string, number>;
  return { kind: 'number', key: `numbers.${of}.${k}`, label, note, min, max, step, unit, get: () => t[k], set: (v) => tuneGrip({ [of]: { [k]: v } }), text };
}

/** A number of the engines, set through `tuneEngines`. */
function engine(k: keyof EngineTune, label: string, min: number, max: number, step: number, unit: string, note: string): NumberDial {
  const t = ENGINE_TUNE as unknown as Record<string, number>;
  return { kind: 'number', key: `tune.${k}`, label, note, min, max, step, unit, get: () => t[k], set: (v) => tuneEngines({ [k]: v }) };
}

const RACE_GROUPS: DialGroup[] = [
  {
    title: 'Holding to the ground',
    note: 'Loose is the new hold: crests are jumps and dips are carried over. Firm is the first ride\'s, held hard to its line, kept to compare. The pod\'s numbers move the racing bike with them.',
    dials: [
      choice('hold', 'Hold', ['loose', 'firm'], 'Loose: crests jumped, dips carried over. Firm: the first ride\'s, held hard to its line.'),
      rule('looseFall', 'Fall (loose)', 2, 60, 0.5, 'm/s²', 'How hard it comes down once it is over its band, off a crest or a lip. Lower floats longer; 20 is the world\'s own gravity.'),
      rule('looseGrip', 'Grip (loose)', 0, 100, 1, 'm/s²', 'The hardest the cushion pulls it down onto its ride within its band. Higher follows more of the ground\'s dips; lower carries over more of them.'),
      rule('looseFeed', 'Lift from slopes (loose)', 0, 400, 5, 'm/s²', 'How fast it takes up the ground\'s rise under it. Higher keeps more of a slope\'s lift, so crests throw it higher; lower makes a kerb a nudge.'),
      pod('ride', 'Ride height', 0.3, 4, 0.05, 'm', 'How high it rides over the ground (a racing bike rides at its own, lower).'),
      pod('band', 'Band', 0.5, 10, 0.1, 'm', 'How far over its ride it may be before it counts as in the air.'),
      pod('riseRate', 'Rise', 1, 30, 0.5, '/s', 'How quickly it climbs back to its ride when it is under it (both holds).'),
      pod('fall', 'Fall (firm)', 20, 600, 10, 'm/s²', 'Firm hold only: how hard it is pulled down to its line.'),
      rule('lookAhead', 'Look ahead', 0, 1.5, 0.05, 's', 'How far ahead, in seconds of travel, it starts raising its line for a rise coming.'),
      rule('lookShare', 'Look ahead share', 0, 1, 0.05, '', 'How much of the way toward that rise the line is raised.'),
      rule('aheadSteepCap', 'Look ahead ignores steeper than', 5, 90, 1, '°', 'Any rise or fall ahead steeper than this is left out of the walk of the line ahead, anywhere (90: off). The walk only: the bridge, the rise feed and the climbing judge still see it, so a face you are about to meet still lifts the hull for it. Your other idea beside the race walls.'),
      choice('bridge', 'Glide over pits', ['on', 'off'], 'On: a pit crossed quickly enough is glided over. Off: the ground is followed into every pit.'),
      rule('bridgeTime', 'Glide time', 0, 1.5, 0.05, 's', 'A pit crossed in less than this is glided over: longer glides over wider pits.'),
    ],
  },
  {
    title: 'Speed',
    note: 'The ceiling is a full pod\'s top with its boost; a racing bike\'s is 350/600 of it.',
    dials: [
      rule('ceiling', 'Ceiling', CEILING_LEAST, CEILING_MOST, 10, 'km/h', 'A full pod\'s top with its boost. With "cap" only the top moves; with "all" every speed of both kinds scales with it.'),
      choice('ceilingMoves', 'Ceiling moves', ['cap', 'all'], 'cap: only the ceiling moves. all: every speed of both kinds scales with it.'),
      pod('stockTop', 'Stock top', 0.3, 1, 0.01, '', 'A stock pod\'s top as a share of a fully upgraded one\'s.'),
      pod('t75', 'Pick-up', 0.5, 8, 0.1, 's', 'Seconds a stock pod takes to reach three-quarters of its top. Lower is punchier.'),
      pod('coast', 'Coast', 0.5, 15, 0.1, '', 'How long it carries its speed off the throttle. Higher coasts further.'),
      pod('brake', 'Air brake', 0.2, 5, 0.1, '', 'How hard the air brake (S) bites. Higher stops sooner.'),
      pod('boostSeconds', 'Boost', 1, 20, 0.5, 's', 'Seconds of boost from cold before the engines overheat.'),
      pod('coolSeconds', 'Cool down', 2, 40, 0.5, 's', 'Seconds a stock pod takes to cool from hot.'),
    ],
  },
  {
    title: 'Steering',
    dials: [
      pod('maxTurn', 'Fastest turn', 20, 200, 1, '°/s', 'The fastest it can turn, whatever the mouse does.'),
      pod('turnResponse', 'Turn pick-up', 50, 800, 10, '°/s²', 'How quickly it comes into a turn. Higher is snappier.'),
      pod('tau', 'Drift', 0.05, 1.5, 0.01, 's', 'How long its travel lags its nose. Higher slides wider through a bend.'),
      rule('slide', 'Slide (Space)', 1, 10, 0.1, '×', 'How much more it drifts while Space is held.'),
      pod('bankMax', 'Bank', 0, 80, 1, '°', 'How far it rolls into a turn.'),
      pod('leanMax', 'Lean (Z, V)', 0, 85, 1, '°', 'How far Z and V lean it onto its side.'),
    ],
  },
  {
    title: 'The view behind you',
    note: 'Seen from behind (chase: close). The wheel moves it nearer and further in play; these are where it stands by itself.',
    dials: [
      piece('rideView', 'behind', 'Bikes and speeders: how far behind', 2, 20, 0.1, 'm', 'A longer speeder adds its own length to it.'),
      piece('rideView', 'over', 'Bikes and speeders: how high', 0.3, 10, 0.1, 'm', 'How high the view stands over the underside of the one you ride.'),
      piece('view', 'behind', 'Pods: how far behind', 6, 40, 0.5, 'm', 'From the pod\'s middle, for a pod as long as Anakin\'s; one with a longer tail is seen from as far behind its tail.'),
      piece('view', 'over', 'Pods: how high', 0.5, 16, 0.1, 'm', 'Over its underside, before it goes up with a high cockpit.'),
    ],
  },
  {
    title: 'A pod in its pieces',
    note: 'With the grip handling (handling: grip). The engines and the cockpit hang on springs of their own, for the eye alone: how the pod drives is the same with them or without.',
    dials: [
      choice('pieces', 'Pieces', ['on', 'off'], 'On: the engines and the cockpit move by themselves. Off: the pod is drawn in one piece, as it was.'),
      piece('flight', 'rise', 'Rise in a bend', 0, 5, 0.05, '×', 'How far the outer engine rises in a bend and the inner one sinks. 1 is the film as you measured it by eye.'),
      piece('flight', 'wander', 'Drift', 0, 6, 0.1, '×', 'How much each engine drifts up and down by itself, standing and on the straight.'),
      piece('flight', 'close', 'Draw together', 0, 3, 0.05, '×', 'How much closer the two engines come in a bend.'),
      piece('flight', 'roll', 'Engines roll', 0, 3, 0.05, '×', 'How far both engines roll into a bend over the pod\'s own bank.'),
      piece('parts', 'hold', 'Hold', 0.2, 3, 0.05, '×', 'How stiffly the engines and the cockpit are held. Lower is looser: the cockpit swings out further and comes back later.'),
      piece('parts', 'play', 'Furthest', 0.2, 3, 0.05, '×', 'How far a piece may ever go from its place.'),
      piece('parts', 'strain', 'Tremble', 0, 10, 0.1, '×', 'How much the engines strain and tremble under power.'),
      piece('parts', 'ground', 'Own bumps', 0, 2, 0.05, '×', 'How much each engine follows the ground under it alone.'),
      piece('parts', 'level', 'Cockpit over its engines', 0, 1, 0.05, '', 'While the pod banks: 1 keeps the cockpit above and behind its engines, tilting where it hangs; 0 takes it with the bank, which throws a high one into the bend.'),
      piece('rise', 'to', 'Cockpit up by', 2, 120, 1, 'm/s', 'On the pods whose cockpit hangs low standing and high racing: the speed by which it is all the way up.', kmh),
      piece('rise', 'ease', 'Cockpit trails', 0.05, 2, 0.05, 's', 'How long the cockpit takes to follow the speed up and down.'),
      piece('view', 'raise', 'View up with the cockpit', 0, 1.5, 0.05, '×', 'From outside (chase: close): a pod whose cockpit flies high is seen from as much higher as its pilot sits over Anakin\'s. 0 keeps the view low behind the engines, with a high cockpit out of the picture in bends.'),
      piece('view', 'slack', 'View lets the cockpit go', 0, 6, 0.1, 'm', 'How far the cockpit may rise or sink from its place, in a bend or on a steep hill, before that view goes along. Lower and the eye goes up and down with it.'),
      rule('fpCabin', 'View swings with the cockpit', 0, 1, 0.05, '', 'From inside: how much of the cockpit\'s own turning the view takes. 1 turns it all with it, 0 leaves the view on the pod.'),
    ],
  },
  {
    title: 'Slopes',
    dials: [
      rule('slopeDown', 'Downhill', 0, 10, 0.1, '', 'How hard a descent speeds it up.'),
      rule('slopeUp', 'Uphill', 0, 5, 0.1, '', 'How much a climb slows it.'),
      rule('slopeFloor', 'Flat below', 0, 15, 0.5, '°', 'Slopes gentler than this do nothing either way.'),
    ],
  },
  {
    title: 'Walls and landings',
    dials: [
      choice('offCourse', 'A terrain face', ['crash', 'stop'], 'crash: a face met hard enough destroys it. stop: it is a hard scrape that stops it instead.'),
      pod('crashImpact', 'Crash speed', 10, 150, 1, 'm/s', 'Hit a wall head on faster than this and it is destroyed.', kmh),
      rule('hitLoss', 'Hit at', 0.5, 20, 0.5, 'm/s', 'Speed a step may lose to a wall before it counts as a hit at all.'),
      rule('scrapeHull', 'Scrape cost', 0, 2, 0.05, '', 'How much hull a scrape costs, for each m/s of it.'),
      pod('strikeHurt', 'Landing hurts at', 2, 60, 0.5, 'm/s', 'Landing harder than this hurts the hull.', kmh),
    ],
  },
  {
    title: 'Racing together',
    note: 'Another player\'s pod drawn near yours nudges your turn away from it; it never collides, since theirs is a picture here and passes through yours.',
    dials: [
      choice('nudge', 'Nudge', ['on', 'off'], 'On: a ride drawn near leans your turn away from it. Off: the turn is only what you steer.'),
      rule('nudgeReach', 'Nudge reach', 0, 60, 1, 'm', 'How near another ride must be drawn before your turn is nudged away from it.'),
      rule('nudgeStick', 'Nudge strength', 0, 1, 0.01, '', 'The most of the stick a ride right beside yours takes, falling to nothing at the reach.'),
    ],
  },
  {
    title: 'Camera',
    dials: [
      rule('camPull', 'Pull back', 0, 1, 0.05, '', 'How much further out the camera stands at the ceiling (0.3 is thirty per cent).'),
      rule('fovAdd', 'Widen', 0, 40, 1, '°', 'How much the view widens at the ceiling.'),
      rule('camLag', 'Trail', 0, 0.6, 0.01, 's', 'How far the camera trails behind a turn.'),
      rule('steerLead', 'Mouse lead', 0.1, 1.5, 0.05, 'rad', 'How far ahead of the nose a flick of the mouse may set the heading.'),
    ],
  },
];

const ENGINE_GROUPS: DialGroup[] = [
  {
    title: 'Engine parts',
    note: 'A pod has two engines of three parts, a racing bike one engine. R held while racing mends the worst part.',
    dials: [
      engine('scrapePart', 'Scrape damage', 0, 0.1, 0.001, '', 'How much a scrape damages a part on the side it struck, for each m/s of it.'),
      engine('strikePart', 'Landing damage', 0, 0.05, 0.001, '', 'How much a hard landing damages a part, for each m/s past the landing\'s hurt.'),
      engine('fireRate', 'Burn', 0.02, 1, 0.01, '/s', 'How fast a burning part burns out: 0.12 takes about eight seconds from whole.'),
      engine('pullAt', 'Pulls from', 0, 1, 0.05, '', 'How damaged a part must be before it pulls the pod toward its side.'),
      engine('pullPart', 'Pull', 0, 1, 0.01, '', 'How hard each such part pulls the stick toward its side.'),
      engine('limp', 'Limp', 0.2, 1, 0.05, '', 'The share of its top a pod is held under with a side out, or while it is repaired.'),
    ],
  },
];

/** The race drive's dials, with the values the game shipped (read once, as this module loads, before anything can move them). */
export const RACE_DIALS: DialSet = { helper: 'race', groups: RACE_GROUPS, shipped: readDials(RACE_GROUPS) };

/** The engines' dials. */
export const ENGINE_DIALS: DialSet = { helper: 'engines', groups: ENGINE_GROUPS, shipped: readDials(ENGINE_GROUPS) };

/** A number of `HULL_RULE`, set through `tuneHull`. */
function hull(k: 'wallHold' | 'crashAngle' | 'scrapeHull' | 'crashHull' | 'outSpeed' | 'skidDrag' | 'skidEnd' | 'packFeet', label: string, min: number, max: number, step: number, unit: string, note: string): NumberDial {
  return { kind: 'number', key: k, label, note, min, max, step, unit, get: () => HULL_RULE[k], set: (v) => tuneHull({ [k]: v }) };
}

const HULL_GROUPS: DialGroup[] = [
  {
    title: 'Walls, scrapes and crashes',
    note: 'For ships, speeders and pods outside a race: a race keeps its own. They work at once, on what already stands.',
    dials: [
      hull('wallHold', 'How much walls hold a ship', 0, 1, 0.05, '', 'At 0 it slides along a wall, a station or another ship and keeps its speed, like a pod in a race. Higher slows it as it rubs, and catches it more easily between two walls.'),
      hull('crashAngle', 'A crash from', 0, 90, 1, '°', 'How straight into a wall a hit must be to be a crash; anything flatter is a scrape. 90 is head on. At 0 every hit is a crash, at 90 none is.'),
      hull('scrapeHull', 'A scrape costs', 0, 4, 0.1, '', 'How much hull a scrape takes for each m/s that went into the wall, once each time it touches. A race\'s is 0.3.'),
      hull('crashHull', 'A crash costs', 0, 10, 0.5, '', 'How much hull a crash takes for each m/s lost. A fall and a hard landing cost the same.'),
      hull('outSpeed', 'Let out of a tight place at', 0, 10, 0.5, 'm/s', 'When walls hold it and you steer or back away from them for a second, it goes back the way it came, this fast, until it is free. At 0 it stays where it is.'),
    ],
  },
  {
    title: 'A parked ship shoved along the ground',
    note: 'By another ship flown into it, or by the Force. It slides on its landing gear and is down again where it stops.',
    dials: [
      hull('skidDrag', 'Drag', 0.5, 40, 0.5, 'm/s²', 'How hard the ground slows it. Higher stops it sooner; at 6 a ship shoved at 10 m/s slides about 8 m.'),
      hull('skidEnd', 'Down again under', 0.1, 5, 0.1, 'm/s', 'The speed at which it stops sliding and sets down. Higher ends the slide sooner.'),
    ],
  },
  {
    title: 'A jetpack on the back',
    note: 'It lies on the ground until you take it, and works at once on the one you wear.',
    dials: [
      hull('packFeet', 'Feet off the ground', 0, 2, 0.05, 'm', 'How high your feet hang over the ground when you neither climb nor sink. At 0 they brush it.'),
    ],
  },
];

/** The dials of what a hull does at a wall, and of a parked ship shoved. */
export const HULL_DIALS: DialSet = { helper: 'hullParts', groups: HULL_GROUPS, shipped: readDials(HULL_GROUPS) };

/**
 * The dials a helper of `__debug` has, or null: what the debug menu asks as a helper is picked (a run's and the track
 * editor's are `src/race/trackDials.ts`, the motion blur's race view and follow rule `src/core/fx/motionDials.ts`, how
 * every engine looks `engineDials.ts`, a closed speeder's inside `cockpitDials.ts`).
 */
export function vehicleDialsFor(helper: string): DialSet | null {
  return helper === 'race' ? RACE_DIALS : helper === 'engines' ? ENGINE_DIALS : helper === 'engineLook' ? ENGINE_LOOK_DIALS : helper === 'hullParts' ? HULL_DIALS : helper === 'track' ? TRACK_DIALS : helper === 'motionTune' ? MOTION_DIALS : helper === 'cockpit' ? COCKPIT_DIALS : null;
}
