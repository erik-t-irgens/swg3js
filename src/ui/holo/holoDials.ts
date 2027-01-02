// The hologram display's dials: what stands on its map, what is darkened behind it, how far it reaches in a race and how often its
// models are drawn, as sliders in the debug menu beside the display's own (`src/ui/hudDials.ts`, the `hud` helper). Each is a number of
// one of its tables, set as `__debug.hud({ holo: { … } })` and `hud({ houses: { … } })` set them, so the line the menu copies out is that
// helper's own. What they start at, and why, is beside each in its table.
//
// Pure: the tables and the dials' own types. Rule for this file (node runs it with type stripping): every value import with its `.ts`.
import type { DialGroup, NumberDial } from '../dials.ts';
import { HOUSES_TUNE } from './holoHouses.ts';
import { HOLO_TUNE } from './holoHud.ts';
import { LAND_TUNE } from './holoLand.ts';

/** What a moved number of the houses asks of the game: the square of land and what stands on it read again now. Set by the app. */
export const HOLO_DIALS_HOST: { again: (() => void) | null } = { again: null };

/** The table a number of `hud({ holo })` is in, or null; and every name there is. (The land's side is the size of its picture, made once.) */
export function holoTable(k: string): Record<string, number> | null {
  if (Object.hasOwn(HOLO_TUNE, k)) return HOLO_TUNE;
  return k !== 'side' && Object.hasOwn(LAND_TUNE, k) ? LAND_TUNE : null;
}
export function holoNames(): string[] {
  return [...Object.keys(HOLO_TUNE), ...Object.keys(LAND_TUNE).filter((k) => k !== 'side')];
}

/** Numbers of the houses set from the console, and what was refused, in words. */
export function tuneHouses(o: Partial<typeof HOUSES_TUNE>): string[] {
  const said: string[] = [];
  const T = HOUSES_TUNE as Record<string, number>;
  for (const [k, v] of Object.entries(o)) {
    if (!Object.hasOwn(HOUSES_TUNE, k) || typeof v !== 'number' || !(v >= 0) || !Number.isFinite(v)) said.push(`houses takes ${Object.keys(HOUSES_TUNE).join(', ')}, each a number from nought up, not ${k}`);
    else T[k] = v;
  }
  HOLO_DIALS_HOST.again?.();
  return said;
}

function holo(k: keyof typeof HOLO_TUNE, label: string, min: number, max: number, step: number, unit: string, note: string): NumberDial {
  return { kind: 'number', key: `holo.${k}`, label, note, min, max, step, unit, get: () => HOLO_TUNE[k], set: (v) => ((HOLO_TUNE[k] = v), []) };
}
function house(k: keyof typeof HOUSES_TUNE, label: string, min: number, max: number, step: number, unit: string, note: string): NumberDial {
  return { kind: 'number', key: `houses.${k}`, label, note, min, max, step, unit, get: () => HOUSES_TUNE[k], set: (v) => tuneHouses({ [k]: v }) };
}

export const HOLO_GROUPS: DialGroup[] = [
  {
    title: 'The hologram map',
    note: 'How the new display is seen against the world behind it, how far its map reaches in a race, and how often its models are drawn.',
    dials: [
      holo('houses', 'Houses, how strong', 0, 1.5, 0.05, '', 'How solid the houses stand on the map (0.6). At 1 they are as solid as the land lets them be, and hide your own arrow in a town; at 0 only their edges are left.'),
      holo('dark', 'Dark behind the map', 0, 1, 0.02, '', 'The breath of dark behind the map, always there (0.34).'),
      holo('darkDay', 'Dark by day', 0, 1, 0.02, '', 'How much darker it gets behind the map, and behind what you hold, where the ground is bright: all of this on sand at noon, none at night (0.5).'),
      holo('roadSeconds', 'Seconds of road', 2, 20, 0.5, 's', "In a race the map reaches as far as you go in this long (7), never further than the player's own reach at the controls."),
      holo('roadLeast', 'Road, at the least', 100, 1000, 20, 'm', 'And never less than this, standing at the start or in a slow bend (240).'),
      holo('modelRate', 'Models drawn', 0, 144, 5, '/s', 'How many times a second the turning models are drawn (30). Each drawing costs a large screen two to four milliseconds, whatever is on it; 0 draws them in every frame.'),
    ],
  },
  {
    title: 'What is a house on the map',
    note: "What is shown by its own shape and how finely. Moved, the map's piece of land is read again at once.",
    dials: [
      house('least', 'Smallest, half across', 0, 20, 0.25, 'm', 'Anything narrower is not on the map (1.5).'),
      house('tall', 'Lowest', 0, 10, 0.1, 'm', 'Anything lower is the land’s (1.6).'),
      house('share', 'Smallest, of the reach', 0, 0.05, 0.001, '', 'And it must be this share of how far the map reaches (0.008: 1.6 m on foot, 7 m at the controls). Lower shows more small things on a wide map.'),
      house('each', 'Points a house', 100, 6000, 50, '', 'The most points one is shown by, where it has a level that simple (900). Higher is finer, and a town then reaches the limit sooner.'),
      house('most', 'Points in all', 10000, 400000, 5000, '', 'The biggest and nearest first, up to this many (140000). More costs the card at each drawing of the map.'),
      house('perFrame', 'Points taken up a frame', 1000, 40000, 500, '', 'How fast a new piece of the map is put together (9000: a town in a quarter of a second). Higher is sooner, and a longer frame while it lasts.'),
    ],
  },
];
