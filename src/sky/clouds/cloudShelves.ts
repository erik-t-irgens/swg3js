// The clouds' shelves: which headings the clouds' sliders stand under, and in what order, in the debug menu and in the lab (`dialShelves.ts`
// arranges them). Each slider names its own heading (`CloudPlace`) in the row that holds its name and its note; which shelf that is, is
// read here. A new slider needs a heading in its own row and nothing in this file. Pure.

import type { DialPart, DialSection, DialShelf } from '../../ui/dials.ts';

/** The headings a clouds' slider may stand under. */
export type CloudPlace =
  // Front.
  | 'sharp'
  | 'far'
  | 'shadows'
  | 'depth'
  | 'often'
  // Players.
  | 'players'
  // Artistic.
  | 'scale'
  | 'types'
  | 'allTypes'
  | 'gather'
  | 'sunlight'
  | 'edges'
  | 'skylight'
  | 'shipLight'
  | 'colour'
  | 'storms'
  | 'bigStorm'
  | 'high'
  | 'stack'
  | 'layer'
  | 'hills'
  | 'kinds'
  | 'hours'
  | 'rain'
  | 'weather'
  // Debugging.
  | 'farPictures'
  | 'steps'
  | 'history'
  | 'giving'
  | 'drift'
  | 'mapWorkings'
  | 'rainWorkings'
  | 'ships'
  | 'older'
  | 'olderTops'
  | 'olderEdges';

type CloudShelf = Omit<DialShelf, 'parts'> & { parts: readonly (Omit<DialPart, 'sections'> & { sections: readonly (DialSection & { id: CloudPlace })[] })[] };

const march = (...keys: string[]): string[] => keys.map((k) => `tune.march.${k}`);

export const CLOUD_SHELVES: readonly CloudShelf[] = [
  {
    id: 'front',
    title: 'Front',
    note: 'The ones used every day.',
    parts: [
      {
        id: 'sharp',
        title: 'How sharp',
        note: 'How finely the clouds are drawn. Lower is softer and cheaper.',
        sections: [{ id: 'sharp', order: march('trace', 'raisedSteps', 'raisedStepsHorizon', 'evenReach', 'grow', 'farStep', 'farSteps', 'minTransmittance', 'seeBand') }],
      },
      { id: 'far', title: 'How far', note: 'How far off clouds are still drawn, and how they fade out there.', sections: [{ id: 'far', order: march('reach', 'stormReach', 'towerReach', 'fade', 'fadeElev') }] },
      {
        id: 'soft',
        title: 'How soft: light and shadow',
        sections: [
          { id: 'shadows', title: "The clouds' shadows", note: 'What the clouds throw on the ground and on each other.', order: ['tune.shadow.strength', ...march('longShadows', 'longReach', 'longDiffuse', 'openness', 'deckSky')] },
          { id: 'depth', title: 'Light inside a cloud', order: [...march('lightReach', 'deepLight'), 'tune.recipe.shadeDetail'] },
        ],
      },
      { id: 'often', title: 'How often', note: 'How often the slow part of the light is worked again, and how small the clouds may be drawn when the computer falls behind.', sections: [{ id: 'often', order: [...march('bakePeriod', 'liveSteps'), 'tune.give.traceLeast'] }] },
    ],
  },
  {
    id: 'players',
    title: 'Players',
    note: 'Settings for anyone who plays, on the Graphics page too.',
    parts: [{ id: 'players', title: 'When the computer falls behind', sections: [{ id: 'players', order: ['tune.give.on', 'tune.give.fps'] }] }],
  },
  {
    id: 'artistic',
    title: 'Artistic',
    note: 'What the clouds look like, by what one sees.',
    parts: [
      {
        id: 'shape',
        title: 'Shape',
        shut: true,
        note: 'How big, how lumpy and how solid clouds are, and where they gather.',
        sections: [
          { id: 'scale' },
          { id: 'types', title: 'Each type', note: "A type's own page: what is moved here is that type's alone. Base is fair air at midday." },
          { id: 'allTypes', title: 'All types together', note: "Every type follows these until its own page is moved." },
          { id: 'gather', title: 'Where clouds gather', note: 'Clear stretches, groups and tall towers, on every world.' },
        ],
      },
      {
        id: 'light',
        title: 'Light',
        shut: true,
        note: 'How bright and how dark clouds are, inside and at their edges.',
        sections: [
          { id: 'sunlight', title: 'Sunlight in a cloud' },
          { id: 'edges', title: 'Bright edges and glow' },
          { id: 'skylight', title: "The sky's light in the shade" },
          { id: 'shipLight', title: 'Ships and bolts on the clouds', note: 'The light of engines and bolts on the clouds near them, and the shadow a ship lays on the clouds under it.' },
        ],
      },
      { id: 'colour', title: 'Colour and dusk', shut: true, note: 'White at noon, colour at a low sun, and the night.', sections: [{ id: 'colour' }] },
      {
        id: 'storms',
        title: 'Storms',
        shut: true,
        note: "A storm's life, its anvil and its base. Its fine shape is Cumulonimbus's page, under Shape.",
        sections: [{ id: 'storms' }, { id: 'bigStorm', title: 'The big storm', note: "The great storm the weather brings with each rain. To see this world's next one at once, type clouds({ storm: 'next' }) in the console." }],
      },
      { id: 'high', title: 'High clouds', shut: true, note: 'Cirrus and its kin: one thin sheet of ice over everything.', sections: [{ id: 'high' }] },
      {
        id: 'layers',
        title: "This world's layers",
        shut: true,
        note: 'Which layers of cloud stand over this world, how high and how full.',
        sections: [
          { id: 'stack' },
          { id: 'layer', title: 'One layer' },
          { id: 'hills', title: 'Over hills', note: 'What high ground does to the clouds over it, on every world.' },
          { id: 'kinds', title: "A type's numbers, on every world", note: 'What a layer reads of each type it holds.' },
        ],
      },
      {
        id: 'hours',
        title: 'By hour and weather',
        shut: true,
        note: "When each hour and each weather counts, the rain, and how weather differs across a view. What changes in them is on each type's own page.",
        sections: [{ id: 'hours' }, { id: 'rain', title: 'Rain and wet clouds' }, { id: 'weather', title: 'Weather across a view' }],
      },
    ],
  },
  {
    id: 'debugging',
    title: 'Debugging',
    shut: true,
    note: 'How the clouds are worked out. No look needs these.',
    parts: [
      {
        id: 'farPictures',
        title: 'Far clouds as pictures',
        shut: true,
        note: 'Clouds past a distance are pictures of themselves, kept for a few seconds, instead of being worked out every frame.',
        sections: [{ id: 'farPictures' }],
      },
      { id: 'steps', title: 'Steps and grain', shut: true, sections: [{ id: 'steps' }] },
      { id: 'history', title: 'From frame to frame', shut: true, note: 'How much of the last frames is kept, and when it is thrown away.', sections: [{ id: 'history' }] },
      { id: 'giving', title: 'Giving way', shut: true, note: 'How the clouds decide to be drawn smaller, and what guards a stuck frame.', sections: [{ id: 'giving' }] },
      { id: 'drift', title: 'How shapes drift', shut: true, sections: [{ id: 'drift' }] },
      {
        id: 'workings',
        title: "The map's workings",
        shut: true,
        sections: [{ id: 'mapWorkings' }, { id: 'rainWorkings', title: 'How rain is read' }, { id: 'ships', title: 'How high ships climb' }],
      },
      {
        id: 'older',
        title: 'Comparisons: these go after the artistic pass',
        shut: true,
        note: "The older heaps, storm tops and light, kept to look at beside today's.",
        sections: [{ id: 'older' }, { id: 'olderTops', title: 'The older storm top' }, { id: 'olderEdges', title: "A layer's older edge" }],
      },
    ],
  },
];
