// The numbers of the sun's rays in space, as sliders in the debug menu (`spaceRays` picked): how much dust hangs round the stations, among the rocks and in
// the nebulae, how far out each goes, how far forward it throws the light, and how far the sun's shadows reach there. The switch and the strength
// are the Graphics page's (`fxRegistry.ts`).
//
// Pure: no three, no DOM.
import { readDials, type DialGroup, type DialSet } from '../ui/dials.ts';
import { DUSTS, spaceRaysAt, spaceRaysRange, tuneSpaceRays, type DustKind } from './spaceDust.ts';

const CALLED: Readonly<Record<DustKind, string>> = { nebulae: 'In nebulae', stations: 'Round stations', fields: 'Among asteroids' };

/** One number of `SPACE_RAYS` by its path, through the setter the console uses. */
function dial(path: string, label: string, note: string, step: number, unit = ''): DialGroup['dials'][number] {
  const [min, max] = spaceRaysRange(path)!;
  const [head, kind] = path.split('.');
  return { kind: 'number', key: path, label, note, min, max, step, unit, get: () => spaceRaysAt(path), set: (v: number) => tuneSpaceRays(kind === undefined ? { [head]: v } : { [head]: { [kind]: v } }) };
}

const GROUPS: DialGroup[] = [
  {
    title: 'How much dust',
    note: 'Each on top of Space ray strength on the Graphics page. At 0 there is none there.',
    dials: [
      ...DUSTS.map((k) => dial(`much.${k}`, CALLED[k], k === 'nebulae' ? 'The rays inside a nebula, in its own colour.' : k === 'stations' ? 'The rays by a station, a wreck or anything else that is built.' : 'The rays between the rocks of a field.', 0.05, '×')),
      dial('everywhere', 'Everywhere', 'A little dust in all of space, as a share of what a station has. It shows only where something big throws its shade; with nothing near you, space stays black at any setting. At 0, the start, there is none.', 0.05, '×'),
    ],
  },
  {
    title: 'How far it goes',
    note: 'In shares of the size of the thing itself, from its middle. The dust thins out toward there, and the rays with it as you fly.',
    dials: DUSTS.map((k) => dial(`ends.${k}`, CALLED[k], k === 'nebulae' ? '1 is where the nebula itself ends.' : 'Farther, and the rays begin sooner as you come near.', 0.05, '×')),
  },
  {
    title: 'How it looks',
    dials: [
      dial('forward', 'Thrown forward', 'Near 0.95 the rays show only close to the sun and brightly; nearer 0 they show every way you look, paler, and the black about them turns grey.', 0.01),
      dial('pale', 'Whiteness', "By a station and among asteroids. At 0 the rays have the sun's own colour, and the black sky by them can turn brown; at 1 they are white. As bright either way. A nebula's rays keep its colour.", 0.05),
      dial('open', 'Glow inside a nebula', 'How much a nebula shines by itself in the sun, where nothing throws a shade. At 0 only the rays past things are seen.', 0.05),
    ],
  },
  {
    title: 'Shadows in space',
    note: "How far the sun's shadows go in space, while the rays are on. The rays end where the shadows do. On the ground nothing of this counts.",
    dials: [
      dial('reach', 'Reach', 'How far from you. Never less than the Shadow distance on the Graphics page. Farther, and shadows more than about 100 m off grow coarser.', 20, 'm'),
      dial('toward', 'Toward the sun', 'How far toward the sun a thing may stand and still throw its shade on what is near you. A big station wants 1500 m.', 50, 'm'),
    ],
  },
];

const SHIPPED = readDials(GROUPS);

/** The debug menu's sliders for `spaceRays`, or null for another helper. */
export function spaceRaysDialsFor(helper: string): DialSet | null {
  return helper === 'spaceRays' ? { helper, groups: GROUPS, shipped: SHIPPED } : null;
}
