// How ships' engines look, on sliders: the debug menu's when `engineLook` is picked. Each moves one number of `engineTune.ts` through
// `tuneEngineLook`, as `__debug.engineLook({ … })` does, and shows at once on every engine in sight; its ↶ takes a step back and its ↺
// puts it where the game has it. The race's engine parts are another helper's (`engines`, `raceDials.ts`).
//
// Pure: it imports the table and nothing of the page, so a node test moves every one through the real table.
import { readDials, type DialGroup, type DialSet, type NumberDial } from '../ui/dials.ts';
import { ENGINE_LOOK, tuneEngineLook } from './engineTune.ts';
import type { EngineFamily } from './nozzles.ts';

type Table = { [k: string]: number | Table };

/** One number, by its path in the table. */
function look(key: string, label: string, min: number, max: number, step: number, unit: string, note: string, text?: (v: number) => string): NumberDial {
  const path = key.split('.');
  const last = path.pop()!;
  let at = ENGINE_LOOK as unknown as Table;
  for (const p of path) at = at[p] as Table;
  return {
    kind: 'number', key, label, note, min, max, step, unit, text,
    get: () => at[last] as number,
    set: (v) => tuneEngineLook(path.reduceRight<Record<string, unknown>>((inner, p) => ({ [p]: inner }), { [last]: v })),
  };
}

/** What a hue is called, by its degrees round the wheel. */
const HUES: readonly [number, string][] = [[8, 'red'], [20, 'red-orange'], [40, 'orange'], [52, 'amber'], [70, 'yellow'], [160, 'green'], [195, 'cyan'], [225, 'blue-white to blue'], [255, 'deep blue'], [290, 'violet'], [345, 'pink'], [361, 'red']];
const named = (v: number): string => HUES.find(([to]) => v < to)?.[1] ?? 'red';
const deep = (v: number): string => (v < 0.15 ? 'nearly white' : v < 0.5 ? 'pale' : v < 0.85 ? 'full' : 'deep');

const FAMILY_NAMES: readonly { id: EngineFamily; label: string; note: string }[] = [
  { id: 'rebel', label: 'Rebel', note: 'The X, Y, A and B-wing, the Z-95 and the T-wing, the snowspeeder, the corvettes.' },
  { id: 'imperial', label: 'Imperial', note: 'The TIEs and the decimator.' },
  { id: 'falcon', label: "Falcon's kin", note: 'The big light freighters, the firespray, the Star Destroyer, the Lambda and the Imperial gunships.' },
  { id: 'republic', label: 'Naboo and Republic', note: 'The N-1, the ARC-170, the V-wing, the Jedi starfighters and the ships of their time.' },
  { id: 'amber', label: 'Everyone else', note: 'Black Sun, the Hutts, the civil freighters: every ship no other family names.' },
  { id: 'pod', label: 'Podracers', note: 'A torn orange fire.' },
  { id: 'speeder', label: 'Speeders', note: 'Every speeder, swoop and hover car: a short stub of light.' },
];

function family(id: EngineFamily): NumberDial[] {
  const at = (k: string, ...rest: [string, number, number, number, string, string, ((v: number) => string)?]) => ({ ...look(`families.${id}.${k}`, ...rest), page: [id] });
  return [
    at('hue', 'Flame colour', 0, 360, 1, '°', 'The colour of the plume and of the edge of the nozzle, round the colour wheel: 0 red, 30 orange, 60 yellow, 210 blue.', named),
    at('depth', 'Flame depth', 0, 1, 0.01, '', 'How deep that colour is: 0 is white, 1 has no white in it.', deep),
    at('rim', 'Rim deeper by', 0, 1, 0.01, '', 'How much deeper the edge of the nozzle is coloured than the plume behind it.'),
    at('middleHue', 'Middle colour', 0, 360, 1, '°', 'The tint of the hot middle of the nozzle, round the same wheel.', named),
    at('middleDepth', 'Middle depth', 0, 1, 0.01, '', 'How much of that tint the hot middle has: 0 is a white middle.', deep),
    at('long', 'Plume against the others', 0, 4, 0.05, '×', 'How long this family burns against the rest, on top of the length for everybody.'),
    at('tear', 'Torn into licks', 0, 1, 0.01, '', 'How torn the plume is: 0 a smooth cone of light, 1 licks of fire.'),
  ];
}

const GROUPS: DialGroup[] = [
  {
    title: 'Engines: light and plume',
    note: 'Every ship, speeder and pod in sight, your own and everybody else\'s. The colours are a family at a time, below.',
    dials: [
      look('plume', 'Plume length', 0, 4, 0.05, '×', 'How long the light behind every engine is: 1 is the start, 0 leaves the nozzles alone.'),
      look('spill', 'Plume width', 0, 3, 0.05, '', 'How far the plume\'s soft edge reaches past the nozzle, in half heights of the nozzle: 0 keeps it as wide as the nozzle.'),
      look('boosted', 'Boost adds', 0, 3, 0.05, '×', 'How much longer the plume burns while boosting: 0.25 is a quarter more.'),
      look('leap', 'Boost leap', 0, 4, 0.05, '×', 'How much longer still at the moment the boost is lit; it settles in a second or two.'),
      look('glow', 'Brightness', 0, 4, 0.05, '×', 'All the light of the engines together, the nozzle and the plume.'),
      look('flicker', 'Flicker', 0, 0.5, 0.01, '', 'How much a healthy engine\'s light wavers: 0 burns still. A damaged or overheated one gasps on top of it.'),
      look('up', 'Run-up', 0.05, 3, 0.05, 's', 'How long the light takes to come up when the throttle opens.'),
      look('down', 'Run-down', 0.05, 5, 0.05, 's', 'How long it takes to fall when the throttle shuts.'),
      look('cool', 'Cooling', 0.1, 15, 0.1, 's', 'How long the nozzle glows dull red after the engine is off.'),
      look('spark', 'Smallest size far away', 0.5, 6, 0.1, 'pixels', 'Half the width a far nozzle is never drawn smaller than, so a ship on the horizon keeps its lights. Below about 1 they twinkle as it moves.'),
      look('places', 'How many at once', 0, 256, 4, 'nozzles', 'The most nozzles lit at one time, the nearest ships\' first; the last of a full list fade out.'),
    ],
  },
  {
    title: 'Engines: shimmer',
    note: 'The hot air behind an engine bending what is seen through it. The Graphics page\'s Heat haze row switches it, and its strength moves the lava\'s and the flame thrower\'s with it.',
    dials: [
      look('shimmer', 'Shimmer', 0, 8, 0.1, '×', 'How strong it is behind engines alone: 1 is what the game gave its lava, 0 none.'),
      look('shimmerLong', 'Shimmer length', 0.5, 8, 0.1, '×', 'How far back the hot air reaches, in plume lengths: it goes on past the end of the light.'),
      look('shimmerWide', 'Shimmer width', 1, 6, 0.1, '×', 'How wide it has spread at its end, against the height of the nozzle.'),
    ],
  },
  {
    title: 'Engines: colours by family',
    note: 'Which ship is in which family is by its class and name (`FAMILIES` in src/vehicles/nozzles.ts).',
    facets: [{ label: 'Family', choices: FAMILY_NAMES }],
    dials: FAMILY_NAMES.flatMap((f) => family(f.id)),
  },
  {
    title: 'Engines: finer',
    note: 'What the starts above are made of.',
    dials: [
      look('short', 'Length idling', 0, 6, 0.1, 'widths', 'The plume\'s length with the throttle shut, in widths of its nozzle.'),
      look('full', 'Length flat out', 0, 12, 0.1, 'widths', 'The same with the throttle wide open and no boost.'),
      look('idle', 'Least light', 0, 1, 0.01, '', 'How hard an engine burns while it runs and does nothing: 1 is as hard as flat out.'),
      look('taper', 'Tail width', 0, 1.5, 0.05, '×', 'How wide the plume is at its end against its start: under 1 it narrows, over 1 it spreads.'),
      look('endOn', 'Seen from straight behind', 0, 1, 0.05, '', 'How much of the plume\'s light is left when you look straight up it: more hides the nozzle.'),
      look('bright.core', 'Nozzle\'s middle', 0, 30, 0.1, '×', 'How bright the hot middle of a round nozzle is, against white paper in sunlight.'),
      look('bright.band', 'Long band\'s middle', 0, 30, 0.1, '×', 'The same for a wide engine lit as one long band.'),
      look('bright.edge', 'Nozzle\'s edge', 0, 15, 0.1, '×', 'How bright the coloured edge round the middle is.'),
      look('bright.plume', 'Plume\'s light', 0, 8, 0.05, '×', 'How bright the plume is, apart from the nozzle.'),
      look('bright.ember', 'Cooling metal', 0, 5, 0.05, '×', 'How bright the dull red of a cooling nozzle is.'),
      look('cooling.hue', 'Cooling metal\'s colour', 0, 360, 1, '°', 'Its colour just after the engine is off, round the colour wheel; as it cools only the red in it is left.', named),
      look('cooling.depth', 'Cooling metal\'s depth', 0, 1, 0.01, '', 'How deep that colour is: 0 is white, 1 has no white in it.', deep),
      look('climbs', 'Light against throttle', 0.1, 4, 0.05, '', 'How steeply the light climbs as the throttle opens: 1 in step with it, more keeps an idling engine darker.'),
      look('boostLight', 'Boost brightens', 0, 2, 0.05, '×', 'How much brighter an engine burns while boosting: 0.2 is a fifth more.'),
      look('leapLight', 'Boost flash', 0, 3, 0.05, '×', 'How much brighter still at the moment the boost is lit.'),
      look('dims', 'Dims with distance', 0, 1, 0.05, '', 'How quickly a far light dims once it is at its smallest size: 1 as real light does, 0 never.'),
      look('ill', 'Gasps when hurt', 0, 1, 0.05, '', 'How far an overheated or badly damaged engine drops out: 0 it never does, 1 it goes dark for a moment.'),
    ],
  },
];

/** The engines' look's dials, with the values the game shipped (read once, as this module loads, before anything can move them). */
export const ENGINE_LOOK_DIALS: DialSet = { helper: 'engineLook', groups: GROUPS, shipped: readDials(GROUPS) };
