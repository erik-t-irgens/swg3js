// The shadow pass's dials (src/ui/dials.ts): the numbers of the cascades' holds that change what the owner sees, on
// sliders in the debug menu when `shadowPass` is picked. Each is set through `tuneShadowPass`, exactly as
// `__debug.shadowPass({ tune })` sets it, so the clamps and the words are the console's own, and the line the menu copies
// out is that helper's own argument (`shadowPass({ tune: { maxAgeMs: { 2: 100 } } })`). The ages and `fastMover` are
// how far a moving thing's shadow may trail it in the middle and far maps, and `coverDeep` how far a held far map's depth
// may fall short while the view turns (0 since the far map reaches its whole band, Q8; it shows only with the old depth
// put back): the owner's to judge by eye (CLAUDE.md, "Feel is the owner's"); a slider's range
// is ours, wide enough to try anything sensible. Every other number of the table is technical and has no slider. The land's own long
// shadows (`landShadow/landRules.ts`) stand first: whether they are drawn, how soft, and what stands on the land that throws them.
//
// Pure: it imports the tune table and the dials' own types and nothing of the page, so a node test moves every dial
// through the real table.
import type { ChoiceDial, DialGroup, DialSet, DialShelf, NumberDial } from '../ui/dials.ts';
import { readDials } from '../ui/dials.ts';
import { LAND_SHADOW_RANGES, LAND_SHADOW_TUNE, tuneLandShadow } from './landShadow/landRules.ts';
import { SHADOW_PASS_TUNE, tuneShadowPass } from './shadowCadence.ts';
import { SHADOW_SPLIT_TUNE, softShare, tuneShadowSplits } from './shadowSplits.ts';

/** Where a map ends or how soft it is, set through `tuneShadowSplits` as the console's line writes it (`{ splits: { nearReach: 16 } }`). */
function splitDial(k: 'nearReach' | 'nearReachRiding' | 'nearReachSeat' | 'midReach', label: string, min: number, max: number, step: number, note: string, text?: (v: number) => string): NumberDial {
  return { kind: 'number', key: `splits.${k}`, label, note, place: 'far', min, max, step, unit: 'm', get: () => SHADOW_SPLIT_TUNE[k], set: (v) => tuneShadowSplits({ [k]: v }), text };
}

/** One map's share of the page's softness. */
function softDial(i: number, label: string, note: string): NumberDial {
  return { kind: 'number', key: `splits.soft.${i}`, label, note, place: 'soft', min: 0.25, max: 4, step: 0.05, unit: '', get: () => softShare(i), set: (v) => tuneShadowSplits({ soft: { [i]: v } }) };
}

/** The frames a cascade aged this many ms is drawn on, at the owner's 144 Hz and at 60. */
const framesAt = (ms: number) => (ms > 0 ? `every ${Math.max(1, Math.ceil((ms * 144) / 1000 - 1e-9))} frames at 144 Hz, every ${Math.max(1, Math.ceil((ms * 60) / 1000 - 1e-9))} at 60` : 'every frame');

/** One cascade's age, set through `tuneShadowPass` as the console's line writes it (`{ maxAgeMs: { 1: 13 } }`). */
function ageDial(i: number, label: string, note: string): NumberDial {
  return {
    kind: 'number',
    key: `tune.maxAgeMs.${i}`,
    label,
    note,
    place: 'ages',
    min: 0,
    max: 200,
    step: 1,
    unit: 'ms',
    get: () => SHADOW_PASS_TUNE.maxAgeMs[i] ?? 0,
    set: (v) => tuneShadowPass({ maxAgeMs: { [i]: v } }),
    text: framesAt,
  };
}

/** A number of `SHADOW_PASS_TUNE`, set through `tuneShadowPass`. */
function dial(k: 'fastMover' | 'coverDeep', label: string, min: number, max: number, step: number, unit: string, note: string, text?: (v: number) => string): NumberDial {
  return { kind: 'number', key: `tune.${k}`, label, note, place: 'sooner', min, max, step, unit, get: () => SHADOW_PASS_TUNE[k], set: (v) => tuneShadowPass({ [k]: v }), text };
}

/** One of the land's own long shadows' numbers, set through `tuneLandShadow` as the console's line writes it (`{ land: { soft: 1.5 } }`). */
function landDial(k: 'soft' | 'least', label: string, note: string, step: number, unit: string, text?: (v: number) => string): NumberDial {
  const [min, max] = LAND_SHADOW_RANGES[k];
  return { kind: 'number', key: `land.${k}`, label, note, place: 'land', min, max, step, unit, get: () => LAND_SHADOW_TUNE[k], set: (v) => tuneLandShadow({ [k]: v }), text };
}

/** And one of its switches. */
function landSwitch(k: 'on' | 'landmarks', label: string, note: string): ChoiceDial {
  return { kind: 'choice', key: `land.${k}`, label, note, place: 'land', choices: ['on', 'off'], get: () => (LAND_SHADOW_TUNE[k] ? 'on' : 'off'), set: (v) => tuneLandShadow({ [k]: v }) };
}

// Three maps of the same size share the shadow distance: the nearer a map ends, the finer its texels. The near map ends at its own reach
// whatever the Graphics page's distance (held to half of it); the middle one, at 0, where the near reach and the distance meet on a log
// scale (about 72 m at 320 m, 113 m at 800); the far map takes the rest. The page's softness is multiplied by each map's share.
//   On foot 16 m is about 2 cm a texel at 2048. Riding, 30 m holds a whole X-wing seen from behind, so its wings shade each other sharply.
// In a pilot's seat 8 m keeps the sun's edges clean on a dashboard half a metre from the eye.
//   The near map is drawn every frame. 13 ms is every second frame at 144 Hz (a walker's shadow trails 8 cm), 83 ms every twelfth (50 cm:
// about one of the far map's texels on High, 47 cm, and nearly two on Ultra, 29), 41 twice as often. `coverDeep` at 0 costs little, since
// the far map reaches all of its own ground; above 0 shows only with the old depth put back (`shadowPass({ farDepth: 'slice' })`).
//   Past the maps the land's own long shadows go on (`landShadow/`). Their softness at 1 is the real sun's: about a metre of edge for every
// hundred to what throws it. The least height that casts, 5 m, is a house of one floor, and at 20 m it is towers of about five. A thing
// that measures under 24 m every way is never asked: it throws none.
const SHADOW_GROUPS: DialGroup[] = [
  {
    title: 'The land\'s long shadows',
    note: 'Hills, ridges and towers shade the land, the towns and the ships behind them, out to the horizon.',
    dials: [
      landSwitch('on', 'Land shadows', 'Whether hills and towers throw long shadows past the shadow distance in Graphics. Off, nothing out there is shaded.'),
      landDial('soft', 'How soft', 'How wide a long shadow\'s edge is. 1 is as wide as the real sun makes it.', 0.05, '×'),
      landSwitch('landmarks', 'Towers cast', 'Whether big buildings and rocks throw long shadows too, as well as the land.'),
      landDial('least', 'Least height that casts', 'How tall a building or a rock must be to throw a long shadow. 5 m is a wide house of one floor, 20 m a tower. Higher leaves the lower ones out.', 5, 'm'),
    ],
  },
  {
    title: 'How far',
    dials: [
      splitDial('nearReach', 'Near map ends at', 2, 60, 1, 'How far from you the sharpest shadows of trees, houses and people reach. Higher keeps more ground in them and makes them a little less sharp.'),
      splitDial('nearReachRiding', 'Near map ends at, riding', 2, 60, 1, 'How far the sharpest shadows reach while you ride a ship or a speeder. Higher holds a longer ship in sharp shadow, and the ground beside it looks softer.'),
      splitDial('nearReachSeat', 'Near map ends at, in the cockpit', 2, 60, 1, 'How far the sharpest shadows reach while you look out from a pilot\'s seat. Higher smears the edges of the sun on the dashboard and sharpens the ground outside.'),
      splitDial('midReach', 'Middle map ends at', 0, 400, 5, 'How far the second sharpest shadows reach. At 0 it is worked out from the shadow distance in Graphics.', (v) => (v > 0 ? `${v} m` : 'automatic')),
    ],
  },
  {
    title: 'How soft',
    note: 'Each is a share of Shadow softness on the Graphics page.',
    dials: [
      softDial(0, 'Near softness share', 'Higher softens the edges of the shadows on the ground near you.'),
      softDial(1, 'Middle softness share', 'Higher softens the edges of the shadows a little way off.'),
      softDial(2, 'Far softness share', 'Higher softens the edges of the far shadows, until they are only a suggestion of shade.'),
    ],
  },
  {
    title: 'How old they may be',
    dials: [
      ageDial(1, 'Middle map, at most', 'Higher lets the shadow of someone walking a little way off trail behind them, and costs less. What stands still looks the same.'),
      ageDial(2, 'Far map, at most', 'Higher lets a far moving shadow trail behind what throws it, and costs less. What stands still looks the same.'),
    ],
  },
  {
    title: 'What has them drawn sooner',
    dials: [
      dial('fastMover', 'Faster than', 0, 200, 1, 'm/s', 'The far shadow of a vehicle, a shuttle or another player going faster than this never trails it. Lower holds more of them to it, and costs more.', (v) => `${Math.round(v * 3.6)} km/h`),
      dial('coverDeep', 'Far cut-off may step', 0, 60, 1, 'm', 'Higher lets the far edge of the shadows jump by up to this much while the view turns, and costs less.'),
    ],
  },
];

/** A heading of the shelves: one of the groups above, by the place its sliders name, in the group's own words. */
const partOf = (id: string): DialShelf['parts'][number] => {
  const g = SHADOW_GROUPS.find((x) => x.dials[0].place === id)!;
  return { id, title: g.title, ...(g.note ? { note: g.note } : {}), sections: [{ id }] };
};

/** What is set for the look stands open; how often a map is drawn again stands folded shut. */
const SHADOW_SHELVES: readonly DialShelf[] = [
  { id: 'front', title: 'Front', note: 'The sun\'s shadows of trees, houses, people and ships.', parts: [partOf('land'), partOf('far'), partOf('soft')] },
  { id: 'debugging', title: 'Debugging', note: 'How often the far shadows are drawn again.', shut: true, parts: [partOf('ages'), partOf('sooner')] },
];

/** The shadow pass's dials, with the values the game shipped (read once, as this module loads, before anything can move them). */
export const SHADOW_DIALS: DialSet = { helper: 'shadowPass', groups: SHADOW_GROUPS, shipped: readDials(SHADOW_GROUPS), shelves: SHADOW_SHELVES };

/** The dials the shadow pass's helper of `__debug` has, or null: what the debug menu asks as a helper is picked. */
export function shadowDialsFor(helper: string): DialSet | null {
  return helper === 'shadowPass' ? SHADOW_DIALS : null;
}
