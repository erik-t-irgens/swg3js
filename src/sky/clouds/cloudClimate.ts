// Each world's starting stack of cloud layers (pass 3, wave 1). Pure: no three, no DOM.
//
// The owner's late word of 24 November: "the decks can still be a good starting point for realism that I can adjust after with
// layers or more decks". So every world STARTS from the design's 2.1 realistic decks, one layer each, named for its deck: the
// Low deck (base 0.3 to 3 km over the world's ground, by its moisture: a wet world's low, a dry world's high; its storm towers
// rising to about 10 km) and the High deck (7 to 10 km), the Middle deck (3 to 6 km) his to add. Each deck holds the real types its
// world's climate and lore give it, as a mix of up to three whose shares may move with the weather level (a fair cumulus deck
// giving way to nimbostratus as the rain comes, `levelShares`), and a cover at each level; a deck the world rarely shows starts
// with little or no cover at most levels but stands there for him to adjust. He adds layers or more decks from the same starts
// (`__debug.clouds({ layer: { add: 'low' | 'middle' | 'high' | 'blank' } })`, `cloudDeckFor`), and nothing here is a limit.
//
// What chose the types (his word of 24 November): the real cloud types a world takes, from the lore gathered for each world
// (`src/sky/look/lore.js`), its terrain and its weather rows (which levels rain, which blow dust, which hang fog), and SWG's own
// sheets studied only for WHICH types a world shows. Never a number, colour or shape of theirs: every height, cover and density
// here is ours, from the types' real heights and each world's character. Shapes no real sky makes (Corellia's spiral sheets)
// are left out. Rain gives nimbostratus or cumulonimbus by the world's character, snow nimbostratus, dust a bare low deck, fog a
// low stratus. A world of his own takes the stack of the world whose ground rules or sky it borrows.
//
// Heights are metres over the world's ground (its median height, worked out at the arrival). A deck's thickness reaches its
// tallest type's top; each type's own clouds stand its thickness of that (`CLOUD_TYPE_TUNE`, the shape's `reach`), so the low
// deck's fair heaps stay 1.5 km tall while its storm towers rise through the whole deck. Cover is per weather level 0 (the
// clearest) to 4 (the stormiest).
//
// Pass 3, W2b fix 2 (the realism checker's defect 3): every cover was set again when the map changed what a cover means. Until
// W2b the map laid about 0.6 of a heap deck's cover and less of a thin sheet's (wave 1's one cell a square, and a sheet cut that
// lost about its edge's width of cover), and these lines were written and judged against what it laid; since part B a deck lays
// its cover (the brief: a layer at 0.35 is about 35% cloud), so the same lines read much cloudier at every level (Naboo's whole
// sky 0.52 to 0.70 at level 1 over 200 km). Each line is now the cover at which today's map lays, at each whole level, what
// fec3aca's laid for the line of then (both maps' own twins over 4,000 km, three seeds, the diurnal swing at nought; fitted to
// within about 0.01: `A:\swg3js\port\scratch\w2b-fix2\fit.json`), so every level reads as it did; except at levels 3 and 4,
// where a deck holding a type that rains as a sheet (stratus, stratocumulus, nimbostratus, altostratus) keeps the larger of that
// and what the old line lays now, so a rain deck never opens against either (the brief's rule for steady rain and drizzle). The
// numbers are his to move as before; a line of the old meaning is the new times about 1.6 for heaps.
import { CLOUD_LEVELS, CLOUD_TYPE_TUNE, MIX_SCALE_START, cleanLayer, copyStack, newCloudLayer, type CloudLayer, type CloudTypeId } from './cloudLayers.ts';

/** The three decks of the design's 2.1, in the order a stack starts with them. */
export const CLOUD_DECKS = ['low', 'middle', 'high'] as const;
export type CloudDeckId = (typeof CLOUD_DECKS)[number];

/** Each deck's layer name (the start's, and how a saved layer of that name finds its start). */
export const DECK_NAMES: Readonly<Record<CloudDeckId, string>> = { low: 'Low deck', middle: 'Middle deck', high: 'High deck' };

/** Five numbers, one a weather level. */
type Levels = [number, number, number, number, number];

/** A deck written short: its type or mix (each share one number, or five by level), its covers by level, what differs from its type's starts. */
interface Deck {
  types: CloudTypeId[];
  shares?: (number | Levels)[];
  cover: Levels;
  base: number;
  thickness?: number;
  density?: number;
  /** The heaps' cell, metres: its first type's own where it is left out, so putting another type first would move every clear and cloudy region. */
  cellSize?: number;
  drift?: number;
  turn?: number;
  diurnal?: number;
  edge?: number;
  mixScale?: number;
}

/** One world's three decks (its start lays the low and the high), its one line of why and its clouds' scale. */
interface WorldStart {
  /**
   * Step 2's part A (2 December): the world's clouds' scale (`cloudScale.ts`), every cloud and its weather taken about the ground
   * and multiplied by it (0.5 a 10 km ceiling at 5 km, every cloud half as wide and tall, the same look), its proportion against
   * SWG's small worlds judged by his eye. Every world starts at 1, the look the decks were set at; the lab's "Cloud scale" moves it
   * live and the line he copies keeps it.
   */
  scale: number;
  /**
   * Step 2's part B (2 December): the world's air, -1 a desert's to 1 a jungle's, from its lore and its rows (as the types were
   * chosen): what the situations Humid and Dry read at the world's fair level, the weather's level moving it (`cloudSheets.ts`'
   * `airStrengthsInto`). Tatooine -1 (dry air eats its clouds), Lok -0.8, Mustafar -0.6 (volcanic, ash-dry), Hoth -0.4 (cold air
   * holds little water), Dantooine -0.2 (grassland), Taanab and the default 0, Naboo 0.2, Corellia 0.3 (a coast), Endor 0.4, Talus 0.5,
   * Dathomir and Rori 0.6 (swamps and fog), Kashyyyk 0.8, Yavin 4 0.9 (a hot jungle). His to move; nothing else reads it.
   */
  moist: number;
  /**
   * Step 3's part 1 (storms): the world's storm ceiling, metres over the ground in cloud space (the clouds' scale times it in the
   * world), what a storm's column reaches and its anvil spreads at (`cloudStorm.ts`). SWG's worlds have no latitude and no season, so
   * each takes one by its climate's character, from the real tropopause (9 to 16.6 km, [S4] of the storm study): a hot jungle 14 km (the
   * tropical 16.6 less the 2 km the equilibrium level stands under it), humid forest and swamp 13, plains storms, deserts and fire 12,
   * the temperate worlds 11 (the midlatitudes' 10 to 12), ice 8 (polar 8 to 9). His to move (the Storms tab's "Storm ceiling (km)").
   */
  ceiling: number;
  /**
   * Step 3's part 1, SWG's thunder (his answer 7, "sure let's follow SWG"): the share of the low deck's mix laid as cumulonimbus at each
   * weather level, where SWG's rows thunder (each world's converted weather rows play light thunder, heavy thunder or the big lightning
   * storm by level: 0.05 at a light-thunder level, 0.1 at heavy thunder, 0.2 at the lightning storm's; estimates, his to move). Taken from
   * the deck's fair heap types first and only then from its rain type (`thunderDecks`), so rain still falls between the storms. Absent
   * where SWG's rows never thunder (Tatooine, Lok, Taanab, Hoth).
   */
  thunder?: Levels;
  /**
   * The world's "Big storm chance": how many of its stormy spells long enough to grow one bring a big storm (`cloudHeroBorn.ts`). Dantooine's plains, the real home
   * of them, a quarter: one in some 44 hours of world time. The mild worlds half as many of theirs, the jungles and the swamps few. Absent, none: where SWG's
   * rows never thunder, and on Mustafar, whose fire storms are its own. The owner's to move ("Big storm chance").
   */
  bigStorms?: number;
  why: string;
  low: Deck;
  middle: Deck;
  high: Deck;
}

/**
 * The drift of a deck by its height, the starts: the one wind aloft (`wind.ts`'s `aloft.low`) at the low deck, more and turned
 * with height above (winds aloft are stronger and veer), as `aloft.bottom` / `aloft.low` and `aloft.top` / `aloft.low` have
 * the WebGL sheets. Each layer's own `drift` and `turn` are his.
 */
const MID_DRIFT = 1.6;
const MID_TURN = 12;
const HIGH_DRIFT = 2.3;
const HIGH_TURN = 25;

/** The top of a storm tower over the ground, metres (2.1: storm towers to 10 km): a low deck holding cumulonimbus reaches it. */
const TOWER_TOP = 10000;

/** A middle deck of the world's usual middle cloud. */
const mid = (types: CloudTypeId[], cover: Levels, base: number, more: Partial<Deck> = {}): Deck => ({ types, cover, base, drift: MID_DRIFT, turn: MID_TURN, ...more });
/** A high deck of the world's usual high cloud. */
const high = (types: CloudTypeId[], cover: Levels, base: number, more: Partial<Deck> = {}): Deck => ({ types, cover, base, drift: HIGH_DRIFT, turn: HIGH_TURN, ...more });

export const CLOUD_CLIMATES: Readonly<Record<string, WorldStart>> = {
  // Dry: high thin cirrus thickening to a veil as the dust rises, rare fair cumulus on a high base, a middle deck it hardly shows.
  tatooine: {
    scale: 1,
    moist: -1,
    ceiling: 12000,
    why: 'Desert world (lore: dune seas, water drawn from the dry air; every stormier level of its rows blows dust): a dry high base near 3 km with rare fair cumulus, bare at the dust levels; high thin cirrus giving way to a cirrostratus veil as the dust rises.',
    low: { types: ['cumulus'], cover: [0.05, 0, 0.01, 0, 0], base: 3000, diurnal: 0.08 },
    middle: mid(['altocumulus'], [0.01, 0.01, 0, 0, 0], 5000),
    high: high(['cirrus', 'cirrostratus'], [0.15, 0.21, 0.27, 0.4, 0.55], 9000, { shares: [[1, 1, 0.7, 0.4, 0.3], [0, 0.25, 0.5, 0.8, 1]] }),
  },
  // Mild and green: fair cumulus building through the afternoon with flat rolls of stratocumulus among it, the rain deck coming in at
  // the stormier levels; high cloud. The heaps lead on a fair day, here, on Taanab and on Dantooine.
  naboo: {
    scale: 1,
    moist: 0.2,
    ceiling: 11000,
    // SWG's rows thunder here: light thunder at level 2, heavy at 3, the big lightning storm at 4.
    thunder: [0, 0, 0.05, 0.1, 0.2],
    bigStorms: 0.12,
    why: 'Mild green world of plains, swamps and lakes (lore); rain at its stormier levels: a low deck near 1.1 km of fair cumulus building through the afternoon with flat rolls of stratocumulus among it, giving way to nimbostratus as the rain comes; cirrus.',
    low: { types: ['cumulus', 'stratocumulus', 'nimbostratus'], shares: [[0.85, 0.75, 0.5, 0.2, 0.05], [0.15, 0.25, 0.3, 0.25, 0.15], [0, 0, 0.2, 0.55, 0.8]], cover: [0.16, 0.28, 0.41, 0.75, 0.95], base: 1100, cellSize: 1600, diurnal: 0.2 },
    middle: mid(['altocumulus', 'altostratus'], [0, 0.13, 0.29, 0.5, 0.5], 3800, { shares: [[1, 0.8, 0.6, 0.3, 0.2], [0, 0.2, 0.4, 0.7, 0.8]] }),
    high: high(['cirrus'], [0.15, 0.21, 0.29, 0.22, 0.16], 8500),
  },
  // An old Core world's coast: stratocumulus and cumulus off the sea, nimbostratus for the rain, a middle sheet, cirrus.
  corellia: {
    scale: 1,
    moist: 0.3,
    ceiling: 11000,
    // SWG's rows thunder here: light thunder at level 2, heavy at 3 and 4.
    thunder: [0, 0, 0.05, 0.1, 0.1],
    bigStorms: 0.12,
    why: 'Temperate coastal Core world (lore: Coronet on the coast); rain at its stormier levels: a low deck near 0.9 km part stratocumulus, part cumulus off the sea, nimbostratus as the rain comes; cirrus (its spiral sheets are no real sky and are left out).',
    low: { types: ['stratocumulus', 'cumulus', 'nimbostratus'], shares: [[0.55, 0.55, 0.5, 0.3, 0.1], [0.45, 0.45, 0.3, 0.1, 0], [0, 0, 0.2, 0.6, 0.9]], cover: [0.18, 0.33, 0.5, 0.81, 0.95], base: 900, diurnal: 0.1 },
    middle: mid(['altostratus'], [0, 0, 0.28, 0.5, 0.45], 3800),
    high: high(['cirrus'], [0.15, 0.21, 0.21, 0.16, 0.11], 8500),
  },
  // Corellia's sister: rain at every level past the first, so a grey temperate sky.
  talus: {
    scale: 1,
    moist: 0.5,
    ceiling: 11000,
    // SWG's rows thunder here: light thunder at level 2, heavy at 3, the big lightning storm at 4.
    thunder: [0, 0, 0.05, 0.1, 0.2],
    bigStorms: 0.12,
    why: 'Temperate world of the Corellian system (lore); its rows rain from the first level up: a low deck near 0.9 km of stratocumulus most days with cumulus in it, nimbostratus soon after; a high cirrostratus veil.',
    low: { types: ['stratocumulus', 'cumulus', 'nimbostratus'], shares: [[0.7, 0.6, 0.4, 0.2, 0.1], [0.3, 0.2, 0.1, 0, 0], [0, 0.2, 0.5, 0.8, 0.9]], cover: [0.23, 0.47, 0.67, 0.87, 0.95], base: 900 },
    middle: mid(['altostratus'], [0, 0.1, 0.28, 0.45, 0.45], 3500),
    high: high(['cirrostratus'], [0.1, 0.21, 0.35, 0.36, 0.28], 8000),
  },
  // Rolling grassland: fair cumulus over the plains by day, a few rolls where the heaps spread out, plains storms rising from them when it
  // rains, cirrus. The storm type's shares are how many storms are born, so the rolls take theirs from the heaps alone.
  dantooine: {
    scale: 1,
    moist: -0.2,
    ceiling: 12000,
    // SWG's rows thunder here: light thunder at level 2, heavy at 3, the big lightning storm at 4 (its own storm share is larger at each).
    thunder: [0, 0, 0.05, 0.1, 0.2],
    bigStorms: 0.25,
    why: 'Grassland and plains world (lore: savannas, steppes); rain from its first level: a low deck near 1.3 km of fair cumulus building by day over the plains and spreading here and there into flat stratocumulus, cumulonimbus rising from it as a plains storm when it rains; cirrus.',
    low: { types: ['cumulus', 'stratocumulus', 'cumulonimbus'], shares: [[0.85, 0.7, 0.55, 0.4, 0.3], [0.15, 0.2, 0.2, 0.2, 0.2], [0, 0.1, 0.25, 0.4, 0.5]], cover: [0.12, 0.24, 0.28, 0.32, 0.35], base: 1300, thickness: TOWER_TOP - 1300, cellSize: 1600, diurnal: 0.25 },
    middle: mid(['altocumulus'], [0.03, 0.1, 0.18, 0.17, 0.14], 4000),
    high: high(['cirrus'], [0.1, 0.15, 0.28, 0.35, 0.35], 9000),
  },
  // Barren, dusty, volcanic: a dry high base that hardly shows, a sparse middle sky thickening to haze with the dust, cirrus.
  lok: {
    scale: 1,
    moist: -0.8,
    ceiling: 11000,
    why: 'Barren dusty world of hardened desert, plateaus and volcanoes (lore); its stormier levels blow dust: a dry low deck near 3 km it hardly shows; cirrus.',
    low: { types: ['cumulus'], cover: [0.02, 0.01, 0, 0, 0], base: 3000 },
    middle: mid(['altocumulus', 'altostratus'], [0.05, 0.05, 0.13, 0.4, 0.5], 4200, { shares: [[1, 0.8, 0.5, 0.3, 0.1], [0, 0.2, 0.5, 0.7, 0.9]], density: 0.8 }),
    high: high(['cirrus'], [0.1, 0.15, 0.15, 0.1, 0.1], 9000),
  },
  // The forest moon: fair cumulus over the canopy, a low grey deck thickening into the rain deck as it rains, cirrus.
  endor: {
    scale: 1,
    moist: 0.4,
    ceiling: 11000,
    // SWG's rows thunder here: light thunder at level 2, heavy at 3 and 4.
    thunder: [0, 0, 0.05, 0.1, 0.1],
    bigStorms: 0.12,
    why: 'Forest moon of towering forest, savanna and mountains (lore); rain at its stormier levels: a low deck near 1 km of cumulus over the canopy by day, stratocumulus thickening into nimbostratus as it rains; cirrus.',
    low: { types: ['cumulus', 'stratocumulus', 'nimbostratus'], shares: [[0.8, 0.6, 0.4, 0.15, 0.05], [0.2, 0.4, 0.4, 0.35, 0.15], [0, 0, 0.2, 0.5, 0.8]], cover: [0.17, 0.31, 0.44, 0.76, 0.9], base: 1000, diurnal: 0.2 },
    middle: mid(['altocumulus'], [0, 0.06, 0.13, 0.18, 0.14], 3800),
    high: high(['cirrus'], [0.1, 0.15, 0.21, 0.22, 0.16], 8500),
  },
  // Hot jungle: cumulus building hard through the afternoon into towers and storms, the storms' cirrus and its veil.
  yavin4: {
    scale: 1,
    moist: 0.9,
    ceiling: 14000,
    // SWG's rows thunder here: light thunder at level 2, heavy at 3 and 4 (its own storm share is larger at each).
    thunder: [0, 0, 0.05, 0.1, 0.1],
    bigStorms: 0.05,
    why: 'Hot jungle moon of marsh and fast rivers (lore); rain at its stormier levels: a low deck near 0.9 km of cumulus building hard through the afternoon, towering cumulus in it, cumulonimbus rising to 10 km as a tropical storm; high cirrus off the anvils thickening to a veil.',
    low: { types: ['cumulus', 'towering', 'cumulonimbus'], shares: [[0.8, 0.6, 0.4, 0.25, 0.15], [0.2, 0.35, 0.35, 0.3, 0.25], [0, 0.05, 0.25, 0.45, 0.6]], cover: [0.16, 0.28, 0.32, 0.4, 0.43], base: 900, thickness: TOWER_TOP - 900, diurnal: 0.3 },
    middle: mid(['altocumulus'], [0.01, 0.04, 0.06, 0.09, 0.09], 4000),
    high: high(['cirrus', 'cirrostratus'], [0.1, 0.21, 0.35, 0.41, 0.49], 9500, { shares: [[1, 1, 0.8, 0.6, 0.5], [0, 0, 0.2, 0.4, 0.5]] }),
  },
  // Twisted forest, swamp and mountain, a fog effect hung at every level in 2 of its 23 areas, rain from the first level: low stratus, dark
  // rolls, storm towers.
  dathomir: {
    scale: 1,
    moist: 0.6,
    ceiling: 11000,
    // SWG's rows thunder here: light thunder at level 1, heavy at 2 and 3, the big lightning storm at 4 (its own storm share is larger at each).
    thunder: [0, 0.05, 0.1, 0.1, 0.2],
    bigStorms: 0.05,
    why: 'World of twisted forest, swamp and mountain (lore); its rows rain from the first level and hang fog in two of its areas, its sheets show storm: a wet low deck near 0.4 km of stratus and dark stratocumulus, cumulonimbus rising from it as it rains; high cloud it hardly shows.',
    low: { types: ['stratus', 'stratocumulus', 'cumulonimbus'], shares: [[0.4, 0.35, 0.3, 0.25, 0.2], [0.6, 0.5, 0.45, 0.35, 0.3], [0, 0.15, 0.25, 0.4, 0.5]], cover: [0.31, 0.42, 0.51, 0.66, 0.7], base: 400, thickness: TOWER_TOP - 400, density: 1.2 },
    middle: mid(['altostratus'], [0, 0.14, 0.35, 0.56, 0.63], 4000),
    high: high(['cirrus'], [0.02, 0.04, 0, 0.01, 0.01], 8500),
  },
  // Wetter and swampier than Naboo: a low base, broken stratocumulus and cumulus, the rain deck more often.
  rori: {
    scale: 1,
    moist: 0.6,
    ceiling: 13000,
    // SWG's rows thunder here: light thunder at level 2, heavy at 3 and 4.
    thunder: [0, 0, 0.05, 0.1, 0.1],
    bigStorms: 0.05,
    why: "Naboo's moon, wetter and swampier than Naboo with rain more often (lore); rain at its stormier levels: a low deck near 0.8 km part stratocumulus, part cumulus, giving way to nimbostratus sooner than Naboo's; a little cirrus.",
    low: { types: ['stratocumulus', 'cumulus', 'nimbostratus'], shares: [[0.6, 0.5, 0.35, 0.15, 0.05], [0.4, 0.4, 0.25, 0.1, 0], [0, 0.1, 0.4, 0.75, 0.95]], cover: [0.23, 0.38, 0.58, 0.85, 0.95], base: 800, diurnal: 0.15 },
    middle: mid(['altostratus'], [0, 0.15, 0.35, 0.5, 0.5], 3500),
    high: high(['cirrus'], [0.06, 0.11, 0.11, 0.07, 0.04], 8000),
  },
  // Immense forest, ocean and swamp: humid heaps and towers building by day, the rain deck, cirrus.
  kashyyyk: {
    scale: 1,
    moist: 0.8,
    ceiling: 13000,
    // SWG's rows thunder here: light thunder at level 2, heavy at 3 and 4.
    thunder: [0, 0, 0.05, 0.1, 0.1],
    bigStorms: 0.05,
    why: 'Wookiee world of immense forest, ocean and swamp (lore); rain at its stormier levels: a low deck near 0.9 km of humid cumulus building by day with towering cumulus among it, nimbostratus as the rain comes; cirrus.',
    low: { types: ['cumulus', 'towering', 'nimbostratus'], shares: [[0.8, 0.7, 0.45, 0.2, 0.1], [0.2, 0.3, 0.3, 0.2, 0.1], [0, 0, 0.25, 0.6, 0.8]], cover: [0.16, 0.28, 0.4, 0.75, 0.9], base: 900, diurnal: 0.25 },
    middle: mid(['altocumulus'], [0.01, 0.01, 0.1, 0.14, 0.1], 4000),
    high: high(['cirrus'], [0.1, 0.15, 0.28, 0.29, 0.22], 9500),
  },
  // Volcanic: storm towers over the flows rising from heaps of their own heat, an ash-grey middle lid, a high veil.
  mustafar: {
    scale: 1,
    moist: -0.6,
    ceiling: 12000,
    // SWG's rows thunder here: heavy thunder at levels 0 to 2 (its own storm share is larger at each; only Mustafar draws lightning).
    thunder: [0.1, 0.1, 0.1, 0, 0],
    why: 'Volcanic world (lore: kneaded by two gas giants into fire); its rows are smoke, ash and lightning: a low deck near 1.2 km of heaps over the flows with cumulonimbus rising from them as fire storms; a high cirrostratus veil.',
    low: { types: ['cumulus', 'cumulonimbus'], shares: [[0.6, 0.5, 0.4, 0.4, 0.4], [0.4, 0.5, 0.6, 0.6, 0.6]], cover: [0.05, 0.09, 0.17, 0.16, 0.16], base: 1200, thickness: TOWER_TOP - 1200, density: 1.4 },
    middle: mid(['altostratus'], [0.42, 0.63, 0.85, 0.84, 0.84], 3000, { density: 1.3 }),
    high: high(['cirrostratus'], [0.21, 0.28, 0.35, 0.35, 0.35], 9000),
  },
  // A farming world of meadows: fair weather heaps and flat rolls over the fields, the rain deck at the stormier levels, cirrus. Its base
  // stands as over dry inland plains, where summer heaps' bases lie about 1.5 km up.
  taanab: {
    scale: 1,
    moist: 0,
    ceiling: 11000,
    why: 'Farming world of reddish-brown meadows and fields (lore); rain at its stormier levels: a low deck near 1.4 km of fair cumulus and flat rolls of stratocumulus over the fields by day, giving way to nimbostratus as the rain comes; cirrus.',
    low: { types: ['cumulus', 'stratocumulus', 'nimbostratus'], shares: [[0.7, 0.55, 0.4, 0.2, 0.05], [0.3, 0.45, 0.4, 0.25, 0.15], [0, 0, 0.2, 0.55, 0.8]], cover: [0.12, 0.24, 0.36, 0.75, 0.9], base: 1400, cellSize: 1600, diurnal: 0.2 },
    middle: mid(['altocumulus'], [0.03, 0.09, 0.22, 0.22, 0.18], 3800),
    high: high(['cirrus'], [0.1, 0.15, 0.21, 0.22, 0.16], 8500),
  },
  // An ice world: a low grey stratus giving way to nimbostratus as the snow comes, altostratus, a thin high veil.
  hoth: {
    scale: 1,
    moist: -0.4,
    ceiling: 8000,
    why: 'Ice world (lore: a frozen sixth planet whose ice its moons crack): a low deck near 0.4 km of grey stratus most days, giving way to nimbostratus for the snow; a thin cirrostratus veil.',
    low: { types: ['stratus', 'nimbostratus'], shares: [[1, 0.8, 0.5, 0.25, 0.1], [0, 0.2, 0.5, 0.75, 0.9]], cover: [0.2, 0.49, 0.63, 0.83, 0.99], base: 400 },
    middle: mid(['altostratus'], [0.04, 0.21, 0.42, 0.56, 0.56], 3200),
    high: high(['cirrostratus'], [0.03, 0.03, 0.03, 0.03, 0.03], 8000),
  },
};

/** The decks for a world none of the above names: an ordinary temperate sky. */
const DEFAULT_START: WorldStart = {
  scale: 1,
  moist: 0,
  ceiling: 11000,
  why: 'A world with no lore of its own here: a temperate sky, a low deck near 1.1 km of fair cumulus giving way to nimbostratus at the stormier levels, and cirrus.',
  low: { types: ['cumulus', 'nimbostratus'], shares: [[1, 1, 0.7, 0.3, 0.1], [0, 0, 0.3, 0.7, 0.9]], cover: [0.12, 0.24, 0.36, 0.75, 0.9], base: 1100, diurnal: 0.15 },
  middle: mid(['altocumulus'], [0.03, 0.09, 0.22, 0.22, 0.18], 3800),
  high: high(['cirrus'], [0.1, 0.15, 0.21, 0.22, 0.16], 8500),
};

/** The climate key a world or pack id matches (equal, or it and an underscore, as the weather's `CLIMATES` keys match), or null. */
export function climateKey(id: string | null | undefined): string | null {
  if (!id) return null;
  const s = id.toLowerCase();
  for (const key of Object.keys(CLOUD_CLIMATES)) if (s === key || s.startsWith(`${key}_`)) return key;
  return null;
}

/** The thickness a deck needs to hold its tallest type's clouds (`CLOUD_TYPE_TUNE`'s thickness). */
function tallestOf(types: readonly CloudTypeId[]): number {
  let t = 0;
  for (const id of types) t = Math.max(t, CLOUD_TYPE_TUNE[id].thickness);
  return t;
}

/** A deck written short, made a whole layer of that name (its first type's starts under what it sets). */
function layerOf(d: Deck, name: string): CloudLayer {
  const t = CLOUD_TYPE_TUNE[d.types[0]];
  return cleanLayer(
    {
      name,
      types: d.types,
      shares: d.shares ?? d.types.map(() => 1),
      cover: d.cover,
      base: d.base,
      thickness: d.thickness ?? tallestOf(d.types),
      density: d.density ?? 1,
      cellSize: d.cellSize ?? t.cellSize,
      drift: d.drift ?? 1,
      turn: d.turn ?? 0,
      diurnal: d.diurnal ?? 0,
      edge: d.edge ?? 0.5,
      // Pass 3, W2b part B: types change over tens of km (MIX_SCALE_START's reason), where wave 1 started at 6 km.
      mixScale: d.mixScale ?? MIX_SCALE_START,
    },
    newCloudLayer(d.types[0], name),
  );
}

/** The second low deck's name (a world whose low deck holds no cumulonimbus: `thunderDecks`). */
export const STORM_DECK_NAME = 'Storm deck';

/**
 * Step 3's part 1, SWG's thunder: a world's low deck and, where its storms need one, its storm deck, so storms are born where and when
 * SWG thunders (`WorldStart.thunder`). At each thundering level the share of the low deck's sky laid as cumulonimbus is at least the
 * thunder's: a deck that lays cumulonimbus already keeps its own where it is the larger (Dantooine, Yavin 4, Dathomir and Mustafar at
 * every thundering level), and what is still asked is borne by the storm deck, a second low layer of cumulonimbus alone at the low
 * deck's base, its share by level what is asked (what part 2 reads as its storms' potential: a layer of one type has no mix for a share
 * to divide). The low deck itself is left as it stands at every level, its rows, its covers and so its rain: steady rain and drizzle
 * still fall from the flat decks between the storms, and towering cumulus still showers.
 *
 * The storm deck lays no cloud of its own: its cover is nought at every level, so it is drawn only by its storms, and only while one of
 * them stands near enough to be seen (`cloudStorm.ts`' storm layers, `stormLayersInto`; a storm deck idle is no slot the march walks).
 * Step 3's check found the first form's cover (the low deck's times what is asked) reached fair days: the weather field lifts places a
 * level and more above the level now, so at Naboo's level 0 the deck laid a few thousandths of cloud where the field passed level 1, and
 * its band to its 10 km top merged the decks' bands, so the march spent its steps in the gap and the high deck's far clouds were lost.
 * With Storms off it is never drawn; a sky where none of its storms can be seen is the build before's, and between the storms of a
 * stormy level these worlds' skies are their own decks' as before. Raising its covers by hand lays it as any deck of cumulonimbus is laid
 * (towering cumulus between its storms, part 3's stand-in).
 *
 * Why nothing is taken from the low deck, and why a second layer rather than a fourth type in it (the brief's three-type limit): a cover
 * moved at a thundering level moves the mean the field holds the deck to (`meanShiftInto`) at the levels the field reaches from it, levels
 * 0 and 1 among them; and a deck that took cumulonimbus in would stand as thick as cumulonimbus's column, so the towers "Towers raise"
 * holds under its top would stand taller on a fair day (Naboo's fair cumulus towers 3.0 km to 3.75, Kashyyyk's towering 4.5 km to 9). A
 * storm deck beside it moves none of that. Fresh records.
 *
 * What a share moved in a low deck does: the clouds' noise (while the types' sheets give it one size and stretch, as at the starts) and
 * the map of where cloud stands keep their places. What moves, at every level, is the outlines: the bend of the map's read
 * (`CLOUD_LOOK.warp`, up to 400 m either way) is read in a frame the deck's streak divides (`streakInto`, its types' stretch weighed by
 * the means of their rows by level), about the camera less a drift summed since 2026 (some 10^8 m), so a thousandth moved in a mean
 * reads that bend somewhere else. And with it the kind at a place, and at the wetter levels a little of the local cover (the deck's mean
 * held). A first type changed moves the regions too, unless `cellSize` is written out.
 */
export function thunderDecks(start: WorldStart, low: CloudLayer): CloudLayer[] {
  const th = start.thunder;
  if (!th || !th.some((t) => t > 0)) return [low];
  const n = low.types.length;
  const cb = low.types.indexOf('cumulonimbus');
  // What each level still asks of a storm deck: the thunder's share less the deck's own cumulonimbus share there (its rows' share).
  const ask: number[] = [];
  for (let k = 0; k < CLOUD_LEVELS; k++) {
    const t = th[k] > 0 ? Math.min(th[k], 1) : 0;
    let total = 0;
    let own = 0;
    for (let i = 0; i < n; i++) {
      const s = Math.max(0, low.levelShares ? low.levelShares[i][k] : low.shares[i]);
      total += s;
      if (i === cb) own = s;
    }
    const o = total > 0 ? own / total : 0;
    ask.push(t > o ? t - o : 0);
  }
  if (!ask.some((a) => a > 0)) return [low];
  const storm = cleanLayer(
    {
      name: STORM_DECK_NAME,
      types: ['cumulonimbus'],
      // Its share by level is what the thunder asks: its storms' potential (a layer of one type has no mix for it to divide).
      shares: [ask],
      // No cloud of its own at any level: its storms alone draw it (above; the check of step 3).
      cover: ask.map(() => 0),
      base: low.base,
      // As the decks that lay cumulonimbus today: its tower to TOWER_TOP (a storm's climb starts at the stand-in's top, towering's share
      // of this: `cloudStormTable.ts`' `stormLayersFrameInto`).
      thickness: TOWER_TOP - low.base,
      density: low.density,
      cellSize: CLOUD_TYPE_TUNE.cumulonimbus.cellSize,
      drift: low.drift,
      turn: low.turn,
      // No swing by the hour: a storm is born by the weather alone (his answer 4), and a swing would lay it at a fair level.
      diurnal: 0,
      edge: low.edge,
      mixScale: low.mixScale,
    },
    newCloudLayer('cumulonimbus', STORM_DECK_NAME),
  );
  return [low, storm];
}
/**
 * His notes of 5 December ("Heaps between storms", `STORM_TUNE.heaps`): the stack with each storm deck's covers raised by `heaps` times
 * the low deck's cover before it, weighed at each level by the thunder's ask there over its most (the deck's share by level over its
 * largest), so the open sky between the storms holds tall heaps of cumulus (cumulonimbus's row drawn by towering's, part 3's stand-in): at
 * one the most thundering level lays the low deck's own cover as heaps, the others in proportion to their thunder, and a level that asks
 * for no storm none. (Its first form, the low deck's cover times the ask itself, laid at most a few hundredths: nothing to see at the
 * dial's top.) At nought the stack itself (the very records: today's open sky). Fresh records for the decks it raises; the run's, where
 * the stack is packed (never a frame's path).
 */
export function heapsLaid(layers: readonly CloudLayer[], heaps: number): readonly CloudLayer[] {
  if (!(heaps > 0)) return layers;
  return layers.map((L, i) => {
    if (L.name !== STORM_DECK_NAME || i === 0) return L;
    // Its low deck: the deck it was made beside, at its base (`thunderDecks`; the high deck stands between them in a start stack),
    // else the stack's first.
    let low = layers[0];
    for (let j = i - 1; j >= 0; j--) {
      if (layers[j].name !== STORM_DECK_NAME && layers[j].base === L.base) {
        low = layers[j];
        break;
      }
    }
    const shareAt = (k: number): number => Math.max(0, (L.levelShares ? L.levelShares[0][k] : L.shares[0]) ?? 0);
    let most = 0;
    for (let k = 0; k < L.cover.length; k++) most = Math.max(most, shareAt(k));
    if (!(most > 0)) return L;
    const cover = L.cover.map((c, k) => Math.min(1, c + heaps * (low.cover[k] ?? 0) * (shareAt(k) / most)));
    return { ...L, cover };
  });
}

/** The world's climate key: the planet's id first, then the pack's, then the world whose ground rules or sky it borrows. */
function keyOf(planetId: string | null | undefined, packId?: string | null, borrowId?: string | null): string | null {
  return climateKey(planetId) ?? climateKey(packId) ?? climateKey(borrowId);
}

/**
 * A world's starting stack and its line of why: its decks, Low and High (and a storm deck after them where SWG's thunder wants one), for the planet's id first, then the
 * pack's (a copy of a world, a sub-pack), then the world whose ground rules or sky it borrows (a world of his own: Granyon's
 * ground is Lok's, Rainier borrows Dantooine's sky), else the temperate default. Fresh records each call.
 */
export function cloudStartFor(planetId: string | null | undefined, packId?: string | null, borrowId?: string | null): { key: string | null; why: string; layers: CloudLayer[]; scale: number; moist: number; ceiling: number; thunder: readonly number[] | null; bigStorms: number } {
  const key = keyOf(planetId, packId, borrowId);
  const start = key ? CLOUD_CLIMATES[key] : DEFAULT_START;
  // Step 3's part 1: SWG's thunder laid in the low deck (or its storm deck, after the low and the high decks, so every deck before
  // keeps its place).
  const [low, ...storm] = thunderDecks(start, layerOf(start.low, DECK_NAMES.low));
  // No world starts with its Middle deck (his word of 14 December, Mustafar and Hoth too); a world that wants a middle layer adds it
  // (`cloudDeckFor`, `add: 'middle'`, drawn by his recipe).
  const layers = [low, layerOf(start.high, DECK_NAMES.high), ...storm];
  return { key, why: start.why, layers: copyStack(layers), scale: start.scale, moist: start.moist, ceiling: start.ceiling, thunder: start.thunder ?? null, bigStorms: start.bigStorms ?? 0 };
}

/**
 * One of a world's decks as a fresh layer at its real height and with its types and covers (`add: 'low' | 'middle' | 'high'`),
 * named for the deck, for a second low deck or another high one he then edits; by the same keys as `cloudStartFor`.
 */
export function cloudDeckFor(deck: CloudDeckId, planetId: string | null | undefined, packId?: string | null, borrowId?: string | null): CloudLayer {
  const key = keyOf(planetId, packId, borrowId);
  const start = key ? CLOUD_CLIMATES[key] : DEFAULT_START;
  return copyStack([layerOf(start[deck], DECK_NAMES[deck])])[0];
}

/** A blank layer (`add: 'blank'`): a cumulus at its type's starts with no cover at any level, for him to make anything of. */
export function blankLayer(name = 'New layer'): CloudLayer {
  const l = newCloudLayer('cumulus', name);
  l.cover = new Array<number>(CLOUD_LEVELS).fill(0);
  return l;
}

/** Every world named, for the proofs' pictures and the report. */
export function climateWorlds(): string[] {
  return Object.keys(CLOUD_CLIMATES);
}
