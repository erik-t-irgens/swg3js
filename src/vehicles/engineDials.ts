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
/** What lies on a burning plate, by its number. */
const laid = (v: number): string => ['nothing', 'streaks', 'a wheel of petals'][Math.round(v)] ?? '';
const deep = (v: number): string => (v < 0.15 ? 'nearly white' : v < 0.5 ? 'pale' : v < 0.85 ? 'full' : 'deep');

/** Each family's page, and where its colour is from: a picture the owner gathered, or a guess. */
const FAMILY_NAMES: readonly { id: EngineFamily; label: string; note: string }[] = [
  { id: 'xwing', label: 'X-wing', note: 'Hot pink round a white middle, after the X-wings of the 1977 film, Rogue One and Battlefront 2. The Z-95, the T-wing and the B-wing burn in it too, and that is a guess: there is no picture of them.' },
  { id: 'ywing', label: 'Y-wing', note: 'Red round a small white middle, after the pictures of the Y-wing.' },
  { id: 'awing', label: 'A-wing', note: 'Gold, its middle pale gold and not white, after the pictures of the A-wing.' },
  { id: 'corvette', label: 'Rebel ships', note: 'Deep amber round a warm white middle, after the Tantive IV: the corvette. Its plume turns coral red on boost, as the Hammerhead\'s does. The nebulon, the Rebel gunships and shuttles and the snowspeeder burn in it too, and that is a guess.' },
  { id: 'republic', label: 'Naboo and Republic', note: 'Deep blue round a thin white-blue ring, after the N-1 in The Mandalorian. The ARC-170, the V-wing, the Jedi starfighters and the other ships of their time burn in it too, and so do the Havoc and the SoroSuub yacht; that is a guess.' },
  { id: 'destroyer', label: 'Star Destroyer', note: 'Blue, its middle pale blue and not white, after the pictures of the Star Destroyer. The Lambda shuttle and the Imperial gunships burn in it too, and that is a guess.' },
  { id: 'falcon', label: "Falcon's kin", note: 'Cyan round a white middle, after the pictures of the Millennium Falcon: the YT-1300. The other light freighters and the firespray burn in it too, and that is a guess.' },
  { id: 'imperial', label: 'Imperial', note: 'The TIEs and the decimator, a small hard red round a pale middle: a start of ours, from no picture.' },
  { id: 'amber', label: 'Everyone else', note: 'Black Sun, the Hutts, the civil freighters, every ship no other family names: amber, a start of ours, from no picture.' },
  { id: 'pod', label: 'Podracers', note: 'A torn orange fire: a start of ours, from no picture.' },
  { id: 'speeder', label: 'Speeders', note: 'Every speeder, swoop and hover car, a short stub of blue-white light: a start of ours, from no picture.' },
];

function family(id: EngineFamily): NumberDial[] {
  const at = (k: string, ...rest: [string, number, number, number, string, string, ((v: number) => string)?]) => ({ ...look(`families.${id}.${k}`, ...rest), page: [id] });
  return [
    at('hue', 'Flame colour', 0, 360, 1, '°', 'The colour of the plume and of the lit wall inside the nozzle, round the colour wheel: 0 red, 30 orange, 60 yellow, 210 blue. It is the light\'s own; as bright as an engine is, the screen shows an orange a little yellower and a blue a little greener.', named),
    at('depth', 'Flame depth', 0, 1, 0.01, '', 'How deep that colour is: 0 is white, 1 has no white in it.', deep),
    at('rim', 'Wall deeper by', 0, 1, 0.01, '', 'How much deeper the lit wall inside the nozzle is coloured than the plume behind it.'),
    at('pushed', 'Boost turns the plume by', -90, 90, 1, '°', 'How far round the wheel the plume\'s colour goes from the flame\'s while the engine is boosting: less than 0 is toward red from orange, 0 leaves it.'),
    at('paler', 'Boost pales the plume by', 0, 1, 0.01, '', 'How much less deep the plume\'s colour is while the engine is boosting: 0 leaves it.'),
    at('middleHue', 'Middle colour', 0, 360, 1, '°', 'The colour of the hot middle of the nozzle, round the same wheel. The middle is so bright that it shows as white with a breath of this; its glow keeps the colour.', named),
    at('middleDepth', 'Middle depth', 0, 1, 0.01, '', 'How deep the middle\'s own colour is: 0 is a white with nothing in it.', deep),
    at('middle', 'Middle\'s light', 0, 2, 0.01, '×', 'How bright the middle is against the others\': less, and its colour is seen in it instead of white.'),
    at('bell', 'How deep the nozzle is', 0, 4, 0.05, 'widths', 'How far inside the nozzle its fire burns, in widths of the mouth (a long band\'s height): 0 is a flat disc of light, 1 as deep as it is wide. The deeper, the sooner its edge hides the fire as you leave its line. Round a cone, as the N-1\'s, there is none.'),
    at('plate', 'How wide the fire is', 0.05, 1, 0.01, '×', 'How wide the burning plate at the bottom of the nozzle is against its mouth: less, and more of the lit wall is seen round it.'),
    at('face', 'On the fire', 0, 2, 1, '', 'What is seen on that plate close up: 0 nothing, 1 the streaks of a torn fire, running on up the wall, 2 a wheel of petals round a hub, with a ring of lights on the wall round it. Only on a round nozzle.', laid),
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
      look('surface', 'Light on the engine itself', 0, 6, 0.1, '×', 'How bright the nozzle is: the fire in it, the wall that lights and the flare across it. The plume behind it stays as it is, and the wall keeps its colour as this rises.'),
      look('flare', 'Flare', 0, 2, 0.05, '×', 'The soft glow and the thin level streak across an engine you look straight into: 1 is the start, 0 none. It goes as the engine turns away and its edge hides the fire.'),
      look('flareLong', 'Flare\'s streak', 0, 6, 0.1, '×', 'How far that streak runs to each side, against the glow round the engine: 0 leaves the glow alone.'),
      look('glow', 'Brightness', 0, 4, 0.05, '×', 'All the light of the engines together: the nozzle, the plume and the flare.'),
      look('flicker', 'Flicker', 0, 0.5, 0.01, '', 'How much a healthy engine\'s light wavers: 0 burns still. A damaged or overheated one gasps on top of it.'),
      look('apart', 'Engines unlike each other', 0, 0.5, 0.01, '', 'How differently the engines of one ship burn, a little more here and less there, changing slowly: 0 is all alike.'),
      look('up', 'Run-up', 0.05, 3, 0.05, 's', 'How long the light takes to come up when the throttle opens.'),
      look('down', 'Run-down', 0.05, 5, 0.05, 's', 'How long it takes to fall when the throttle shuts.'),
      look('cool', 'Cooling', 0.1, 15, 0.1, 's', 'How long the nozzle glows dull red after the engine is off.'),
      look('spark', 'Smallest size far away', 0.5, 6, 0.1, 'pixels', 'Half the width a far nozzle is never drawn smaller than, so a ship on the horizon keeps its lights. The smaller, the more they twinkle as it moves.'),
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
      look('bright.core', 'Nozzle\'s fire', 0, 30, 0.1, '×', 'How bright the middle of the fire in a round nozzle is, against white paper in sunlight.'),
      look('bright.band', 'Long band\'s middle', 0, 30, 0.1, '×', 'The same for a wide engine lit as one long band.'),
      look('bright.edge', 'Nozzle\'s wall', 0, 15, 0.1, '×', 'How bright the wall inside the nozzle is where it meets the fire, as far as the next slider lets it; from there it darkens toward the edge as the light of the fire falls on it.'),
      look('ringMost', 'Wall\'s most light', 0.5, 10, 0.1, '×', 'What that wall\'s light comes toward and never passes, however bright the rest is: much above this the screen shows any colour as white.'),
      look('whole', 'White begins', 0.01, 1, 0.01, '', 'How far in from the edge of the fire its own colour has gone over into white, a share of the way to its middle: more, and the white is smaller and its edge softer. The thin ring round a cone, as the N-1\'s, stays as it is.'),
      look('fire', 'Fire in the nozzle', 0, 0.5, 0.01, '', 'How deep the slow turning of the fire is, brighter here and darker there: 0 is an even light.'),
      look('cells', 'Brighter cells', 0, 3, 0.05, '×', 'How much brighter one cell in four of a long band burns than the rest, as the Falcon\'s do: 0 is all alike.'),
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
