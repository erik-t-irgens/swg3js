// Each cloud type's own sliders, by situation (pass 3's shape rebuild, step 2, part B; the owner's word of 2 December, his tab "Cloud
// sliders by situation"). Pure: no three, no DOM; the node tests read it as it stands.
//
// A SHEET is one page of sliders. The six low types (stratus, stratocumulus, cumulus, towering cumulus, cumulonimbus, nimbostratus)
// each have a copy of the cut's shape dials; the two alto types read stratocumulus's (`SHEET_OF_TYPE`), as they read its curve. The high
// clouds' page (cirrus, cirrocumulus, cirrostratus) holds none of the cut's: they are drawn as one flat sheet of ice, and the page is that
// sheet's look (`CIRRUS_KEYS`), read from `CIRRUS_NOW`. Which dials a page holds is its own list (`SHEET_PAGE_KEYS`) over the one store.
// Its BASE is fair air, midday, a mature cloud, calm: every dial of it reads its start (the cut's shared one, `RECIPE_TUNE`, the curve's
// own per page; the high clouds' in `SHEET_LOOK`) until he moves it for that page. A SITUATION (Morning, Afternoon,
// Evening; Humid, Dry, Windy, After rain; Raining, Growing, Dying) holds only the dials he moved, each a CHANGE from the base, added
// like an animation's additive layer: value = base + the sum over situations of (strength x change). A windy evening is the base
// plus Evening plus Windy, with nothing more to tune.
//
// What follows what (the brief's cost rule, B4):
//   - the time of day and the air are one set of strengths a frame (`timeStrengthsInto`, `airStrengthsInto`), blended here into kept
//     records and handed to the card as numbers: free on the card;
//   - per PLACE, on the card, by the place's own type weights: Carving, Wispy edges and Solidity (the only dials Raining, Growing
//     and Dying change; Raining's strength is the place's wetness, `rainingStrengthOf`) and each type's curve (Full to, Top at);
//   - per LAYER, by the layer's MEAN mix on the CPU (its shares over the levels, so the weather level never moves them): the sizes
//     (Cloud size, Billow size, Swirl size, Swirl strength), Lean with the wind and Stretch along the layer's axis, each following
//     the SLOW strengths (`slowStrengthsInto`: the time of day's bells, and the air's read from the schedule's level averaged over
//     the last `sizeEase` game minutes in closed form), so a size comes in slowly and every player has the same at the same moment;
//     and Updraft (base sheets only: see `SITUATION_REFUSED`);
//   - per LAYER, by the layer's mix at the level NOW: Soft base, Thin below, Wet thickens and Wet firms (no read's coordinate: a
//     change moves no cloud sideways, and a deck turning to its rain type takes that type's);
//   - the anvil's three (spread, depth, reach downwind) are cumulonimbus's alone (only a type past towering carries an anvil), so
//     one value a frame for the sky;
//   - the high clouds' look is one value a frame for the sky too (one sheet of ice), so Raining, Growing and Dying, which differ from
//     place to place, change none of it; its size follows the slow strengths, as every size does.
// Cover (whether a type shows and how much) is never in a sheet; nor Fluffy to billowy (baked once a world).
// No sheet number is a history: each is a function of the sheets, the shared clock, the world's hour and the schedule, so two
// players in one world see the same clouds whenever they came.
//
// Every frame's function writes kept typed arrays and reads kept records (a number handed across a call is a number made).

import { SHEET_LOOK, SHEET_LOOK_RANGE, layerTurnIn, type SheetLookKey } from './cirrusSheet.ts';
import { RECIPE_RANGE, RECIPE_TUNE, type RecipeDial } from './cloudRecipe.ts';
import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_TYPES, ICE_FIRST } from './cloudLayers.ts';

// ------------------------------------------------------------------------------------------------ the high clouds' page

/**
 * The cirrus page's sliders, the drawn sheet's look (`cirrusSheet.ts`' `SHEET_LOOK`, every one of them), in the order the page shows them
 * and `CIRRUS_NOW` holds them.
 */
export const CIRRUS_KEYS = [
  'thickness',
  'deepest',
  'size',
  'oftenPlain',
  'oftenFibres',
  'oftenHooks',
  'oftenKnots',
  'oftenRipples',
  'fullSky',
  'fullFrom',
  'fullTo',
  'veilDepth',
  'iceSharp',
  'iceBroad',
  'iceEven',
  'bounce',
  'skyLight',
  'passFade',
] as const satisfies readonly SheetLookKey[];
/** Each one's place in `CIRRUS_KEYS` and `CIRRUS_NOW`. */
export const CIRRUS_AT: Readonly<Record<SheetLookKey, number>> = Object.freeze(Object.fromEntries(CIRRUS_KEYS.map((k, i) => [k, i])) as Record<SheetLookKey, number>);
/**
 * The page's numbers now, after the weather and the time of day, in `CIRRUS_KEYS`' order: what the drawn sheet reads. Filled in place once a
 * frame (`valuesStep`), the starts until then. The size is by the slow strengths, as every size is.
 */
export const CIRRUS_NOW: Float64Array = Float64Array.from(CIRRUS_KEYS, (k) => SHEET_LOOK[k]);

// ------------------------------------------------------------------------------------------------ the sheets' shape

/** The types that each have a sheet, in `CLOUD_TYPES` order: a new one goes at the end, so each before it keeps its index (`SHEET_STORM`). */
export const SHEET_TYPES = ['stratus', 'stratocumulus', 'cumulus', 'towering', 'cumulonimbus', 'nimbostratus', 'cirrus'] as const;
export type SheetType = (typeof SHEET_TYPES)[number];
export const SHEET_TYPE_COUNT = SHEET_TYPES.length;

/** The high clouds' page. */
const CIRRUS_SHEET = SHEET_TYPES.indexOf('cirrus');
/** The page whose sliders are a type's (its index in `SHEET_TYPES`), by its index in `CLOUD_TYPES`: what the lab and the menu open for it. */
export const PAGE_OF_TYPE: Int32Array = new Int32Array(CLOUD_TYPES.map((t, i) => {
  if (i >= ICE_FIRST) return CIRRUS_SHEET;
  const own = (SHEET_TYPES as readonly string[]).indexOf(t);
  return own >= 0 ? own : SHEET_TYPES.indexOf('stratocumulus');
}));
/**
 * The sheet the CUT reads for a type, by its index in `CLOUD_TYPES`: its own page, and stratocumulus's for the alto types and for an ice type.
 * The cut meets an ice type only where one is mixed by hand into a layer of lower cloud, a thin roll there; a layer of ice alone is the drawn
 * sheet's, whose numbers are `CIRRUS_NOW`.
 */
export const SHEET_OF_TYPE: Int32Array = PAGE_OF_TYPE.map((s) => (s === CIRRUS_SHEET ? SHEET_TYPES.indexOf('stratocumulus') : s));

/** The cumulonimbus sheet's index: the anvil's three are read from it alone. */
export const SHEET_STORM = 4;

/** The cut's dials, in the row's order (appended to, never reordered): cumulonimbus's page whole, since it alone carries an anvil. */
const CUT_KEYS = [
  'shapeTile',
  'detailTile',
  'curlTile',
  'curlReach',
  'erodeLow',
  'erodeHigh',
  'density',
  'flatBase',
  'denseFrom',
  'from',
  'to',
  'wetThickens',
  'wetFirms',
  'rise',
  'lean',
  'stretch',
  'anvil',
  'anvilDepth',
  'anvilLean',
  // Step 3's part 5 (the anvil of a storm, Storms on) and part 6 (its skin): cumulonimbus's sheet alone, appended so every key before keeps
  // its place in a sheet's row.
  'anvilFill',
  'stormAnvilDepth',
  'anvilFlare',
  'anvilFlareSoft',
  'anvilLid',
  'overshoot',
  'overshootWidth',
  'anvilErodeLow',
  'anvilErodeHigh',
  'anvilStreaks',
] as const;
/** Every dial a sheet's row keeps: the cut's, then the high clouds'. Which of them a page shows and reads is its own list, `SHEET_PAGE_KEYS`. */
export const SHEET_KEYS = [...CUT_KEYS, ...CIRRUS_KEYS] as const;
/** Where the high clouds' dials begin in a row. */
const LOOK_AT = CUT_KEYS.length;
function isLookKey(k: string): k is SheetLookKey {
  return k in SHEET_LOOK;
}
export type SheetKey = (typeof SHEET_KEYS)[number];
export const SHEET_KEY_COUNT = SHEET_KEYS.length;
/** Each dial's index in a sheet's row. */
export const SK: Readonly<Record<SheetKey, number>> = Object.freeze(Object.fromEntries(SHEET_KEYS.map((k, i) => [k, i])) as Record<SheetKey, number>);

/** The dials of a page of the cut's with no anvil (only cumulonimbus carries one). */
const CUT_PAGE: readonly SheetKey[] = ['shapeTile', 'detailTile', 'curlTile', 'curlReach', 'erodeLow', 'erodeHigh', 'density', 'flatBase', 'denseFrom', 'from', 'to', 'wetThickens', 'wetFirms', 'rise', 'lean', 'stretch'];

/**
 * Each page's own list of sliders, in the order the lab and the menu draw them: what a page holds is this list alone, over the one store
 * (every page has a row of every key; a key off a page's list has no slider there and nothing reads it).
 */
export const SHEET_PAGE_KEYS: Readonly<Record<SheetType, readonly SheetKey[]>> = {
  stratus: CUT_PAGE,
  stratocumulus: CUT_PAGE,
  cumulus: CUT_PAGE,
  towering: CUT_PAGE,
  cumulonimbus: CUT_KEYS,
  nimbostratus: CUT_PAGE,
  cirrus: CIRRUS_KEYS,
};

/**
 * Step 3's parts 5 and 6: the storm anvil's keys, cumulonimbus's sheet's alone (no shared start in His recipe: no other type has an anvil),
 * each with its start, its reason and its range (feel is the owner's: these are starts). Read only with Storms on (`cloudRecipeGpu.ts`'
 * storm block); with Storms off the older anvil reads its own (`OLD_ANVIL_KEYS`).
 */
export const STORM_ANVIL_KEYS = {
  /** Anvil fill: the share of the shape's red the anvil lets through where it stands whole (its calibrated cut, `recipeCutOf`); 0.9, the brief's (study 6.3: a thick, nearly solid sheet). */
  anvilFill: { start: 0.9, range: [0, 1] },
  /** Anvil depth (m): how far under the ceiling the anvil's band starts (its neck); 4,000, the brief's (study 6.3: the deep anvils of his reference shots). */
  stormAnvilDepth: { start: 4_000, range: [0, 9_000] },
  /** Flare toward the top: how sharply the anvil widens toward the ceiling (the egg met at a height share h of the band where egg is over 1 - h^p); 2.5, the brief's (a narrow neck under a broad top). */
  anvilFlare: { start: 2.5, range: [0.3, 6] },
  /** Flare softness: the share of the band the flare's edge is eased over; 0.05, the brief's (a crisp underside). */
  anvilFlareSoft: { start: 0.05, range: [0.01, 0.3] },
  /** Soft lid (m): metres under the lid over which the anvil closes; 300, the brief's (the flat top of his reference shots). */
  anvilLid: { start: 300, range: [0, 2_000] },
  /** Overshoot (m): how high a mature core's top domes over the ceiling (times its strength); 800, the brief's. */
  overshoot: { start: 800, range: [0, 3_000] },
  /** Overshoot width (km): the dome's width over the core; 4, the brief's. */
  overshootWidth: { start: 4, range: [0.5, 15] },
  /** Anvil carving: the low erosions' strength inside the anvil, in place of the tower's; 0.1, the brief's (part 6: a smooth sheet). */
  anvilErodeLow: { start: 0.1, range: [0, 2] },
  /** Anvil wispy edges: the detail erosions' strength inside the anvil; 0.5, the brief's (part 6: fibrous edges). */
  anvilErodeHigh: { start: 0.5, range: [0, 2] },
  /** Anvil streaks: how many times longer the billows are drawn along the storm's axis inside the anvil; 3, the brief's (part 6). */
  anvilStreaks: { start: 3, range: [1, 8] },
} as const satisfies Record<string, { start: number; range: readonly [number, number] }>;
type StormAnvilKey = keyof typeof STORM_ANVIL_KEYS;
export function isStormAnvilKey(k: string): k is StormAnvilKey {
  return k in STORM_ANVIL_KEYS;
}

/**
 * The older anvil's keys, cumulonimbus's sheet's alone too, each with its start and range: `anvil` and `anvilDepth` are read only with Storms
 * off, `anvilLean` by both anvils.
 */
export const OLD_ANVIL_KEYS = {
  /**
   * The share of the room the cut leaves (1 less the place's own cut) taken off the threshold near a column's top as its type passes
   * towering (at 1 the top is cut at the place's own cut, a flat head as wide as the cloud under it): 0.9. A share of the room, so a clear
   * place stays clear and more cover is more anvil.
   */
  anvil: { start: 0.9, range: [0, 1] },
  /** Metres under a column's top from which the spread rises, and how near the layer's top a column must come to spread one: 1,050, 0.3 of the recipe's 3.5 km layer. */
  anvilDepth: { start: 1_050, range: [0, 9_000] },
  /** Metres the anvil's read leans downwind at its top, growing with the height's square so the base stays put: 2,000, where the billows seen from above are clearly drawn out along the wind. */
  anvilLean: { start: 2_000, range: [0, 20_000] },
} as const satisfies Record<string, { start: number; range: readonly [number, number] }>;
type OldAnvilKey = keyof typeof OLD_ANVIL_KEYS;
function isOldAnvilKey(k: string): k is OldAnvilKey {
  return k in OLD_ANVIL_KEYS;
}

/**
 * Each type's height curve's start (`from`, `to`): the share of its column it stands whole to before its top thins, and the share by which
 * its top is gone. "His" is the plugin's own number.
 */
const CURVE_START: Readonly<Record<Exclude<SheetType, 'cirrus'>, readonly [number, number]>> = {
  /** Ours: a sheet fills its layer and only its top fifth feathers out. */
  stratus: [0.8, 1],
  /** His, shares of his 3.5 km slab: in a 700 m layer a roll some 200 m thick (a deck that fills its layer wants `to` near 1). The alto types read them too. */
  stratocumulus: [0.1, 0.3],
  /** His: a dome. */
  cumulus: [0.2, 1],
  /** His blend at his type 0.75, between his cumulus and his cumulonimbus. */
  towering: [0.475, 1],
  /** His: a straight tower up to the anvil. */
  cumulonimbus: [0.75, 1],
  /** Ours: a deep rain deck fills its layer, its top two fifths uneven. */
  nimbostratus: [0.6, 1],
};
/**
 * The dials read per layer that follow the SLOW strengths (a read's scale or shape: a change scales the noise's read about the world's
 * middle, so it must come in slowly or the far clouds sweep sideways; `slowStrengthsInto`), blended by the layer's mean mix.
 */
export const SHEET_SLOW_KEYS: readonly SheetKey[] = ['shapeTile', 'detailTile', 'curlTile', 'curlReach', 'lean', 'stretch'];

/** The ten situations, in the lab's order. */
export const SITUATIONS = ['morning', 'afternoon', 'evening', 'humid', 'dry', 'windy', 'afterRain', 'raining', 'growing', 'dying'] as const;
export type Situation = (typeof SITUATIONS)[number];
export const SITUATION_COUNT = SITUATIONS.length;
export const SITUATION_WORDS: Readonly<Record<Situation, string>> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  humid: 'Humid',
  dry: 'Dry',
  windy: 'Windy',
  afterRain: 'After rain',
  raining: 'Raining',
  growing: 'Growing',
  dying: 'Dying',
};
/** After rain's index: it may not move a slow dial (`AFTER_RAIN_SLOW`). */
export const SIT_AFTER_RAIN = 6;
/** The situations that vary from place to place (their strength is the place's own on the card), by index. */
export const SIT_RAINING = 7;
export const SIT_GROWING = 8;
export const SIT_DYING = 9;
/** The only dials a per-place situation may change (the brief: they are read once a sample, so a place may vary them). */
export const PLACE_KEYS: readonly SheetKey[] = ['erodeLow', 'erodeHigh', 'density'];
/** Why a per-place situation may change nothing of the high clouds' look. */
export const PLACE_NO_LOOK = 'one sheet of ice stands over the whole sky, and this differs from place to place under it';

/**
 * The dials no situation may change, and why. Updraft is a speed, and the noise's vertical offset is the updraft times the shared
 * seconds since 1 January 2026 (some 10^9 s), so a change of a tenth of a metre a second would move every cloud's read by some
 * 100,000 km at once; a changing updraft needs the rise summed through time from the epoch, as the drift is. The stretch takes in
 * the read along the layer's axis while the drift is read along it unstretched (the drift since the epoch is some 10^8 m, so it
 * cannot be stretched by a share that changes), so a stretch a situation set would make the clouds race along the axis at 1 + 2
 * stretch times the wind (three times at 1) for as long as it held; it needs the drift summed through time in stretched units first.
 * Each is a sheet's base (blended per layer by the layer's mean shares over the levels, so it never moves with the weather).
 */
export const SITUATION_REFUSED: Readonly<Partial<Record<SheetKey, string>>> = {
  rise: 'an updraft that changed with the weather would throw every cloud across the sky at once, so it is set in Base alone',
  stretch: 'a stretch that changed with the weather would make the clouds race along their line, so it is set in Base alone',
};

/**
 * Why After rain may not move a slow dial (a size, the swirl or the lean): it starts the moment the schedule's rain ends, far faster
 * than a size may change without the far clouds sweeping sideways, and the slow strengths are the weather's level averaged in closed
 * form, which After rain is not.
 */
export const AFTER_RAIN_SLOW = 'it starts the moment the rain ends, and a size, swirl or lean that changed so fast would sweep the far clouds sideways';

/** The labels he sees, with the sheet's curve named for its type. */
export const SHEET_KEY_WORDS: Readonly<Record<SheetKey, string>> = {
  shapeTile: 'Cloud size (m)',
  detailTile: 'Billow size (m)',
  curlTile: 'Swirl size (m)',
  curlReach: 'Swirl strength (m)',
  erodeLow: 'Carving (low erode)',
  erodeHigh: 'Wispy edges (high erode)',
  density: 'Solidity',
  flatBase: 'Soft base (m)',
  denseFrom: 'Thin below (m)',
  from: 'Full to (share)',
  to: 'Top at (share)',
  wetThickens: 'Wet thickens',
  wetFirms: 'Wet firms',
  rise: 'Updraft (m/s)',
  lean: 'Lean with the wind',
  stretch: "Stretch along the layer's axis",
  anvil: 'Storms off: anvil spread',
  anvilDepth: 'Storms off: anvil depth (m)',
  anvilLean: 'Anvil lean downwind (m)',
  anvilFill: 'Anvil fill',
  stormAnvilDepth: 'Anvil depth (m)',
  anvilFlare: 'Flare toward the top',
  anvilFlareSoft: 'Flare softness',
  anvilLid: 'Soft lid (m)',
  overshoot: 'Overshoot (m)',
  overshootWidth: 'Overshoot width (km)',
  anvilErodeLow: 'Anvil carving',
  anvilErodeHigh: 'Anvil wispy edges',
  anvilStreaks: 'Anvil streaks',
  thickness: 'Thickness',
  deepest: 'Thickest a wisp gets',
  size: 'Size',
  oftenPlain: 'How often: plain wisps',
  oftenFibres: 'How often: straight fibres',
  oftenHooks: 'How often: hooks',
  oftenKnots: 'How often: dense knots',
  oftenRipples: 'How often: ripples',
  fullSky: 'Full sky: packed wisps to veil',
  fullFrom: 'Full sky begins at (cover)',
  fullTo: 'Full sky complete at (cover)',
  veilDepth: 'Veil thickness',
  iceSharp: 'Glow close round the sun',
  iceBroad: 'Glow wide round the sun',
  iceEven: 'Light sent every way',
  bounce: 'Light bounced in the ice',
  skyLight: 'Sky light on the ice',
  passFade: 'Haze as you fly through (m)',
};

/**
 * What one sees when each of the sheets' own dials goes up, in one to three short sentences (the start is added where the note is shown).
 * The dials the sheets share with the cut say what the cut's own rows say (`cloudDials.ts`' `RECIPE_WORDS`), so they have none here.
 */
export const SHEET_KEY_NOTES: Readonly<Partial<Record<SheetKey, string>>> = {
  from: 'How high up the cloud stays full before its top narrows. Higher gives straight, full sides; lower gives a dome.',
  to: 'How high up the top of the cloud ends. Higher is a taller cloud.',
  lean: 'How far the cloud leans downwind as it rises. 0 stands upright; 1 leans at 45 degrees.',
  stretch: 'Draws the clouds out into long rolls. 0 is round; 1 is three times as long as wide.',
  anvil: 'How far a storm\'s flat top spreads while Storms is off. 0 is no flat top; 1 is one as wide as the cloud under it.',
  anvilDepth: 'How deep a storm\'s flat top is while Storms is off. Higher also spreads the tops of towers that stop a little short of the ceiling.',
  anvilLean: "How far a storm's flat top is blown downwind. Higher draws it out into long smears; 0 leaves it upright.",
  anvilFill: "How solid a storm's anvil is. Higher is a thick sheet with few gaps; 0 is no anvil.",
  stormAnvilDepth: "How far below a storm's top the anvil begins. Higher is a deeper anvil.",
  anvilFlare: 'Where the anvil widens. 1 is an even cone; higher keeps a narrow neck and spreads only near the top.',
  anvilFlareSoft: "How soft the anvil's underside is. Higher is a blurrier edge.",
  anvilLid: "How soft the anvil's flat top is. Higher fades out gently; 0 is cut off flat.",
  overshoot: "How high the dome of a strong storm stands over its anvil. 0 is no dome.",
  overshootWidth: 'How wide the dome over the anvil is.',
  anvilErodeLow: 'How deeply hollows are cut into the anvil. Higher is lumpier; 0 is a smooth sheet.',
  anvilErodeHigh: "How ragged the anvil's edges are. Higher is wispier.",
  anvilStreaks: "How far the anvil's lumps are drawn out along the wind. 1 is round; higher is longer streaks.",
  thickness: 'How deep the ice is. Higher is whiter and hides more of the blue; 0 is no high cloud to see.',
  deepest: 'The thickest any one wisp gets. Higher makes solid white tails that go grey under a low sun; lower keeps every wisp see-through.',
  size: 'How large the wisps are drawn. At 1 a wisp is 10 to 60 km long, as real ones are.',
  oftenPlain: 'How often soft single wisps turn up, mostly in a nearly clear sky. Higher makes the other four shapes rarer.',
  oftenFibres: 'How often long straight threads turn up, mostly where there is little high cloud. Higher makes the other four shapes rarer.',
  oftenHooks: 'How often threads with a hooked head turn up, mostly where a fifth of the sky is covered. Higher makes the other four shapes rarer.',
  oftenKnots: 'How often thick soft patches turn up, mostly where half the sky is covered. Higher makes the other four shapes rarer.',
  oftenRipples: 'How often rows of small ripples turn up. Higher makes the other four shapes rarer. Cirrocumulus is always ripples.',
  fullSky: 'What high cloud turns into where the sky fills up. 0 is packed wisps, streaks all through; 1 is one smooth veil.',
  fullFrom: 'How covered the sky is when high cloud begins to fill up into that look. Higher keeps single wisps for longer.',
  fullTo: 'How covered the sky is when high cloud has filled up into that look whole. Higher makes the change slower.',
  veilDepth: 'How thick the smooth veil is. Higher is a whiter sky that hides the blue; lower is thin and milky.',
  iceSharp: 'How bright the ring of high cloud close to the sun is.',
  iceBroad: 'How bright high cloud is on the whole side of the sky toward the sun.',
  iceEven: 'How bright high cloud is with the sun behind you. Higher also shades the land and the lower clouds more.',
  bounce: 'How white thick wisps are inside. 0 leaves them darker.',
  skyLight: "How much of the blue sky's light high cloud takes. Higher is bluer and brighter; 0 lets its shaded side go dark.",
  passFade: 'How deep the thin haze is as you fly up through high cloud. Higher is a longer climb inside it.',
};

/**
 * The cut's own key behind each sheet dial; null where a dial's start is the sheets' own (the curve, Lean, Stretch, both anvils', the high
 * clouds'), and for the cut's dials on the high clouds' page, which holds none.
 */
function recipeKeyOf(type: SheetType, k: SheetKey): RecipeDial | null {
  if (type === 'cirrus' || k === 'from' || k === 'to' || k === 'lean' || k === 'stretch' || isStormAnvilKey(k) || isOldAnvilKey(k) || isLookKey(k)) return null;
  return k as RecipeDial;
}

/** Each dial's range (a sheet's base and a situation's result are held to it). */
export function sheetRangeOf(k: SheetKey): readonly [number, number] {
  if (k === 'lean') return LEAN_RANGE;
  if (k === 'stretch') return [0, 1];
  if (isStormAnvilKey(k)) return STORM_ANVIL_KEYS[k].range;
  if (isOldAnvilKey(k)) return OLD_ANVIL_KEYS[k].range;
  if (isLookKey(k)) return SHEET_LOOK_RANGE[k];
  if (k === 'from' || k === 'to') return [0, 1];
  return RECIPE_RANGE[k as RecipeDial];
}
/**
 * Lean with the wind: metres downwind the cloud's read is moved per metre over its layer's base (0 upright, today's; 1 a cloud
 * leaning at 45 degrees): up to 1.5, steeper than any sheared cloud stands.
 */
export const LEAN_RANGE: readonly [number, number] = [0, 1.5];

/** Each (type, dial)'s cut key, worked once (no string is made on the frame's path); null where its start is its own. */
const SHARED_KEY: (RecipeDial | null)[] = [];
for (let t = 0; t < SHEET_TYPES.length; t++) for (let k = 0; k < SHEET_KEYS.length; k++) SHARED_KEY.push(recipeKeyOf(SHEET_TYPES[t], SHEET_KEYS[k]));
/**
 * Each (type, dial)'s own start where it has no shared one: the type's curve, both anvils', the high clouds'; else nought (Lean, Stretch; the
 * curve and the anvils on the high clouds' row, which nothing reads).
 */
const OWN_START = new Float64Array(SHEET_TYPES.length * SHEET_KEYS.length);
for (let t = 0; t < SHEET_TYPES.length; t++) {
  const type = SHEET_TYPES[t];
  for (let k = 0; k < SHEET_KEYS.length; k++) {
    const key = SHEET_KEYS[k];
    const i = t * SHEET_KEYS.length + k;
    if (isLookKey(key)) OWN_START[i] = SHEET_LOOK[key];
    else if (isStormAnvilKey(key)) OWN_START[i] = STORM_ANVIL_KEYS[key].start;
    else if (type !== 'cirrus' && isOldAnvilKey(key)) OWN_START[i] = OLD_ANVIL_KEYS[key].start;
    else if (type !== 'cirrus' && key === 'from') OWN_START[i] = CURVE_START[type][0];
    else if (type !== 'cirrus' && key === 'to') OWN_START[i] = CURVE_START[type][1];
  }
}
/**
 * Each dial's range (the frame's clamps read these), filled at the first step: `cloudRecipe.ts` and this module import each other,
 * so nothing of its is read while the modules load (a module cycle through a constant is a TDZ in node: the lesson).
 */
const KEY_LO = new Float64Array(SHEET_KEYS.length);
const KEY_HI = new Float64Array(SHEET_KEYS.length);
const KEY_READY = new Uint8Array(1);
function rangesReady(): void {
  if (KEY_READY[0] === 1) return;
  for (let k = 0; k < SHEET_KEYS.length; k++) {
    const r = sheetRangeOf(SHEET_KEYS[k]);
    KEY_LO[k] = r[0];
    KEY_HI[k] = r[1];
  }
  KEY_READY[0] = 1;
}

/**
 * A sheet dial's start for a type: the cut's shared one as it stands now (`RECIPE_TUNE`), or its own (`OWN_START`: the type's curve, the
 * anvils', the high clouds' `SHEET_LOOK`, nought for Lean and Stretch).
 */
export function sharedOf(t: number, k: number): number {
  const i = t * SHEET_KEYS.length + k;
  const rk = SHARED_KEY[i];
  return rk === null ? OWN_START[i] : RECIPE_TUNE[rk];
}

// ------------------------------------------------------------------------------------------------ the sheets' store

/**
 * The sheets as he set them, kept records (the console's and the lab's setters write them; the frame reads them):
 *   - `own`: each type's base where he moved it (`ownSet` 1), else the shared start reads through;
 *   - `change`: each type's change for each situation, with `changeSet` 1 for the dials the situation holds ("moved" in the lab);
 *   - `version`: moved by every edit (what a panel or a writer reads to know a sheet moved; nothing is eased, so his slider shows at once).
 */
export const SHEETS = {
  own: new Float64Array(SHEET_TYPE_COUNT * SHEET_KEY_COUNT),
  ownSet: new Uint8Array(SHEET_TYPE_COUNT * SHEET_KEY_COUNT),
  change: new Float64Array(SHEET_TYPE_COUNT * SITUATION_COUNT * SHEET_KEY_COUNT),
  changeSet: new Uint8Array(SHEET_TYPE_COUNT * SITUATION_COUNT * SHEET_KEY_COUNT),
  version: new Float64Array([0]),
};

const at2 = (t: number, k: number): number => t * SHEET_KEY_COUNT + k;
const at3 = (t: number, s: number, k: number): number => (t * SITUATION_COUNT + s) * SHEET_KEY_COUNT + k;

/** A type's base value of a dial: its own where he moved it, else the shared start. */
export function baseOf(t: number, k: number): number {
  const i = at2(t, k);
  return SHEETS.ownSet[i] === 1 ? SHEETS.own[i] : sharedOf(t, k);
}

/** A situation's change of a dial for a type (nought where the situation does not hold it). */
export function changeOf(t: number, s: number, k: number): number {
  const i = at3(t, s, k);
  return SHEETS.changeSet[i] === 1 ? SHEETS.change[i] : 0;
}

/** Whether a situation holds a dial for a type (the lab's "moved" mark). */
export function changeHeld(t: number, s: number, k: number): boolean {
  return SHEETS.changeSet[at3(t, s, k)] === 1;
}

/**
 * Whether a dial may be in a situation at all (null where it may, else why not): a per-place situation's are the three place dials, and
 * none of the high clouds'; none holds Updraft or the stretch; After rain holds no slow dial.
 */
export function situationTakes(s: number, k: SheetKey): string | null {
  const why = SITUATION_REFUSED[k];
  if (why) return why;
  if (isLookKey(k)) return s >= SIT_RAINING ? PLACE_NO_LOOK : s === SIT_AFTER_RAIN && k === 'size' ? AFTER_RAIN_SLOW : null;
  if (s >= SIT_RAINING && !PLACE_KEYS.includes(k)) return `${SITUATION_WORDS[SITUATIONS[s]]} varies from place to place, so it changes only Carving, Wispy edges and Solidity`;
  if (s === SIT_AFTER_RAIN && SHEET_SLOW_KEYS.includes(k)) return AFTER_RAIN_SLOW;
  return null;
}

function held(k: number, v: number): number {
  const [lo, hi] = sheetRangeOf(SHEET_KEYS[k]);
  return v < lo ? lo : v > hi ? hi : v;
}

/** Set a type's base dial (held to its range): answers what was held, in words. */
export function setSheetBase(t: number, k: number, v: number): string[] {
  const h = held(k, v);
  SHEETS.own[at2(t, k)] = h;
  SHEETS.ownSet[at2(t, k)] = 1;
  FROM_OLD_LINE[at2(t, k)] = 0;
  SHEETS.version[0]++;
  return h !== v ? [`${SHEET_TYPES[t]} ${SHEET_KEYS[k]} held to ${h}`] : [];
}

/** A type's base dial back to its start. */
export function clearSheetBase(t: number, k: number): void {
  SHEETS.ownSet[at2(t, k)] = 0;
  SHEETS.own[at2(t, k)] = 0;
  FROM_OLD_LINE[at2(t, k)] = 0;
  SHEETS.version[0]++;
}

/**
 * The cut's dials that are a type's own page's now, each type's curve and the older anvil's three, which a pin or a pasted line may still
 * name (`tune.recipe.stratusFrom`, `tune.recipe.anvil`): the page each stands on and its dial there.
 */
const OLD_RECIPE: ReadonlyMap<string, readonly [number, SheetKey]> = new Map<string, readonly [number, SheetKey]>([
  ...SHEET_TYPES.flatMap((type, t): [string, readonly [number, SheetKey]][] => (type === 'cirrus' ? [] : [[`${type}From`, [t, 'from']], [`${type}To`, [t, 'to']]])),
  ...(Object.keys(OLD_ANVIL_KEYS) as OldAnvilKey[]).map((k): [string, readonly [number, SheetKey]] => [k, [SHEET_STORM, k]]),
]);
/** Whether a page's own number came from such an old line (1), so a later old line may move it and the page's own setting never is. */
const FROM_OLD_LINE = new Uint8Array(SHEET_TYPE_COUNT * SHEET_KEY_COUNT);

/**
 * An old dial of the cut's (`OLD_RECIPE`) into its type's own page: answers what it did, in words, or null where `name` is not one of them.
 * The number the page was given by its own name stands, whichever line came first, as it stood over the shared number the old dial was.
 */
export function oldRecipeInto(name: string, v: unknown): string | null {
  const at = OLD_RECIPE.get(name);
  if (!at) return null;
  const [t, key] = at;
  const k = SK[key];
  const to = `tune.sheets.${SHEET_TYPES[t]}.base.${key}`;
  if (typeof v !== 'number' || !Number.isFinite(v)) return `${name} wants a number`;
  if (SHEETS.ownSet[at2(t, k)] === 1 && FROM_OLD_LINE[at2(t, k)] === 0) return `${name} is ${to} now, which has a number of its own: nothing moved`;
  if (held(k, v) === sharedOf(t, k)) clearSheetBase(t, k);
  else {
    setSheetBase(t, k, v);
    FROM_OLD_LINE[at2(t, k)] = 1;
  }
  return `${name} is read into ${to}: ${baseOf(t, k)}`;
}

/** Set a situation's change of a dial for a type (`refused` words where the situation may not hold the dial). */
export function setSheetChange(t: number, s: number, k: number, change: number): string[] {
  const why = situationTakes(s, SHEET_KEYS[k]);
  if (why) return [why];
  SHEETS.change[at3(t, s, k)] = Number.isFinite(change) ? change : 0;
  SHEETS.changeSet[at3(t, s, k)] = 1;
  SHEETS.version[0]++;
  return [];
}

/** A situation's change of a dial back to none (its "clear"). */
export function clearSheetChange(t: number, s: number, k: number): void {
  SHEETS.changeSet[at3(t, s, k)] = 0;
  SHEETS.change[at3(t, s, k)] = 0;
  SHEETS.version[0]++;
}

/** One sheet back to its start: its base the shared start, every situation empty (the lab's Defaults of a sheet). */
export function clearSheet(t: number): void {
  for (let k = 0; k < SHEET_KEY_COUNT; k++) {
    SHEETS.ownSet[at2(t, k)] = 0;
    SHEETS.own[at2(t, k)] = 0;
    FROM_OLD_LINE[at2(t, k)] = 0;
    for (let s = 0; s < SITUATION_COUNT; s++) {
      SHEETS.changeSet[at3(t, s, k)] = 0;
      SHEETS.change[at3(t, s, k)] = 0;
    }
  }
  SHEETS.version[0]++;
}

/** Every sheet back to its start (the lab's Defaults). */
export function clearSheets(): void {
  for (let t = 0; t < SHEET_TYPE_COUNT; t++) clearSheet(t);
}

/** Whether every sheet stands at its start (every base the shared one, every situation empty). */
export function sheetsAtStart(): boolean {
  for (let i = 0; i < SHEETS.ownSet.length; i++) if (SHEETS.ownSet[i] === 1) return false;
  for (let i = 0; i < SHEETS.changeSet.length; i++) if (SHEETS.changeSet[i] === 1) return false;
  return true;
}

/**
 * Every sheet's moved values, compact (the paste-back line's part and the console's form): `{ cumulus: { base: { erodeLow: 0.35 },
 * evening: { erodeLow: 0.2 } } }`, only what was moved.
 */
export function sheetsMoved(): Record<string, Record<string, Record<string, number>>> {
  const out: Record<string, Record<string, Record<string, number>>> = {};
  const r = (v: number): number => Math.round(v * 1e6) / 1e6;
  for (let t = 0; t < SHEET_TYPE_COUNT; t++) {
    const one: Record<string, Record<string, number>> = {};
    for (let k = 0; k < SHEET_KEY_COUNT; k++) {
      if (SHEETS.ownSet[at2(t, k)] !== 1) continue;
      (one.base ??= {})[SHEET_KEYS[k]] = r(SHEETS.own[at2(t, k)]);
    }
    for (let s = 0; s < SITUATION_COUNT; s++) {
      for (let k = 0; k < SHEET_KEY_COUNT; k++) {
        if (SHEETS.changeSet[at3(t, s, k)] !== 1) continue;
        (one[SITUATIONS[s]] ??= {})[SHEET_KEYS[k]] = r(SHEETS.change[at3(t, s, k)]);
      }
    }
    if (Object.keys(one).length) out[SHEET_TYPES[t]] = one;
  }
  return out;
}

/**
 * The console's and the paste-back line's form (`clouds({ tune: { sheets: { cumulus: { base: { erodeLow: 0.35 }, evening: {
 * erodeLow: 0.2 } } } } })`): each named sheet's base and situations set (a situation's values are changes; null clears one). With
 * `replace` every sheet starts from its start first (a pasted line stands alone). Answers what was held or refused, in words.
 *
 * The cirrus page held the cut's dials for a while, before the high clouds were drawn as a sheet: a line kept from then still names them, and
 * they are passed over without a word, moving nothing.
 */
export function tuneSheets(o: Record<string, unknown>, replace = false): string[] {
  const said: string[] = [];
  if (replace) clearSheets();
  for (const [name, body] of Object.entries(o)) {
    const t = (SHEET_TYPES as readonly string[]).indexOf(name);
    if (t < 0) {
      said.push(`${name} has no sheet (${SHEET_TYPES.join(', ')})`);
      continue;
    }
    if (!body || typeof body !== 'object') continue;
    for (const [part, dials] of Object.entries(body as Record<string, unknown>)) {
      const s = part === 'base' ? -1 : (SITUATIONS as readonly string[]).indexOf(part);
      if (part !== 'base' && s < 0) {
        said.push(`${name}: ${part} is not base or a situation (${SITUATIONS.join(', ')})`);
        continue;
      }
      if (!dials || typeof dials !== 'object') continue;
      for (const [key, v] of Object.entries(dials as Record<string, unknown>)) {
        const k = (SHEET_KEYS as readonly string[]).indexOf(key);
        if (t === CIRRUS_SHEET && k >= 0 && k < LOOK_AT) continue;
        if (k < 0 || (k >= LOOK_AT && t !== CIRRUS_SHEET)) {
          said.push(`${name} ${part}: ${key} is not a dial of this sheet (${SHEET_PAGE_KEYS[SHEET_TYPES[t]].join(', ')})`);
          continue;
        }
        if (s < 0) {
          if (v === null) clearSheetBase(t, k);
          else if (typeof v === 'number' && Number.isFinite(v)) said.push(...setSheetBase(t, k, v));
          else said.push(`${name} base ${key} wants a number`);
        } else if (v === null) clearSheetChange(t, s, k);
        else if (typeof v === 'number' && Number.isFinite(v)) said.push(...setSheetChange(t, s, k, v).map((w) => `${name} ${part} ${key}: ${w}`));
        else said.push(`${name} ${part} ${key} wants a number`);
      }
    }
  }
  return said;
}

// ------------------------------------------------------------------------------------------------ how strongly each applies

/**
 * The strength functions' dials (feel is the owner's: each start has its reason; each moved live by the lab's Situations tab or
 * `clouds({ tune: { situations: { ... } } })`).
 */
export const SHEET_TUNE = {
  /** Morning's bell: its middle, hours of the world's day (fair cumulus are born mid-morning as the ground warms): 9. */
  morningAt: 9,
  /** Its half width, hours: 3, so it rises from 6 and is gone by noon (the base is midday, so noon is the base alone). */
  morningWidth: 3,
  /** Afternoon's bell: its middle, hours (peak heating, about 2 to 4 pm): 15. */
  afternoonAt: 15,
  /** Its half width, hours: 3, from noon to 6 pm. */
  afternoonWidth: 3,
  /** Evening's bell: its middle, hours (heating stops and the heaps spread and fray toward sunset): 19. */
  eveningAt: 19,
  /** Its half width, hours: 2.5, from 4:30 to 9:30 pm. */
  eveningWidth: 2.5,
  /**
   * How much each weather level over `moistAt` moistens the air (Humid's strength up, Dry's down), per level: 0.3, so a fair world
   * (character 0) is fully humid at its stormiest level 4 and a desert (-1) never quite turns humid.
   */
  moistPerLevel: 0.3,
  /** The weather level a world's character is read at (its fair level): 1. */
  moistAt: 1,
  /** Windy's floor, m/s of the one wind aloft: under it no wind tears or lines the clouds: 8 (a fresh breeze aloft). */
  windFloor: 8,
  /** Windy's full, m/s: 16 (a strong wind aloft, near the most the aloft rule makes). */
  windFull: 16,
  /** After rain's span, seconds of the shared clock since the schedule's rain last ended, over which it fades: 1,800 (six of the schedule's five-minute steps, a quarter of the game's day: the clean cold air behind a front lasts some hours of a real day). */
  afterSpan: 1800,
  /** Raining's floor: the place's wetness under which nothing rains (a hundredth of a rate is no rain, and a tenth of wetness rains little): 0.1. */
  rainFrom: 0.1,
  /** Raining's full: the place's wetness at which it applies whole (most raining places of a storm deck stand over it): 0.6. */
  rainFull: 0.6,
  /**
   * The span the sizes and the lean follow the weather over (minutes of the world's own day, about 5.4 s each at the game's 7,716 s
   * day): Humid, Dry and Windy read for them from the schedule's level averaged over this span behind the moment (in closed form,
   * so every player has the same), so a size a level step brings comes in evenly over the span. A size is read about the world's
   * middle (the drift since the epoch cannot be rescaled), so while it changes the clouds away from the middle move sideways: a
   * change of a fifth moves them at a 16 km world's edge (8 km out) by a fifth of 8 km over the span, some 2.5 m/s at the start,
   * about what the time of day's own bells give (Evening's at its steepest, 2.6 m/s), and 10 m/s at 30. Start: 120 (two game hours),
   * from his tab ("sizes change only slowly, over in-game hours, or the clouds would swell in place"). At 0 they follow the level as
   * it is (its own 40 s ease). The span is held to 48 of the schedule's steps (4 hours of the shared clock).
   */
  sizeEase: 120,
};
export type SheetTuneKey = keyof typeof SHEET_TUNE;
export const SHEET_TUNE_START: Readonly<typeof SHEET_TUNE> = Object.freeze({ ...SHEET_TUNE });
export const SHEET_TUNE_RANGE: Readonly<Record<SheetTuneKey, readonly [number, number]>> = {
  morningAt: [0, 24],
  morningWidth: [0.5, 12],
  afternoonAt: [0, 24],
  afternoonWidth: [0.5, 12],
  eveningAt: [0, 24],
  eveningWidth: [0.5, 12],
  moistPerLevel: [0, 2],
  moistAt: [0, 4],
  windFloor: [0, 40],
  windFull: [0.5, 60],
  afterSpan: [60, 36_000],
  rainFrom: [0, 1],
  rainFull: [0.01, 1],
  sizeEase: [0, 600],
};

/** Set the strength functions' dials (each held to its range): answers what was held or refused, in words. */
export function tuneSituations(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (!(k in SHEET_TUNE)) {
      said.push(`${k} is not one of the situations' dials (${Object.keys(SHEET_TUNE).join(', ')})`);
      continue;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      said.push(`${k} wants a number`);
      continue;
    }
    const [lo, hi] = SHEET_TUNE_RANGE[k as SheetTuneKey];
    const c = v < lo ? lo : v > hi ? hi : v;
    if (c !== v) said.push(`${k} held to ${c} (its range ${lo} to ${hi})`);
    SHEET_TUNE[k as SheetTuneKey] = c;
  }
  SHEETS.version[0]++;
  return said;
}

/**
 * What the game hands the strengths each frame (the run writes the fields; a number handed across a call is a number made), every
 * field a fraction from its first write:
 *   - `hour` the world's own hour (0 to 24, its day's time as the sky reads it);
 *   - `level` the weather's continuous level now, `moist` the world's climate character (-1 a desert to 1 a jungle, `cloudClimate.ts`);
 *   - `wind` the one wind aloft's speed now, m/s (the clouds' drift, `wind.ts`' aloft rule through `windMath.ts`' pattern);
 *   - `levelSlow` the schedule's level averaged over the last `sizeEase` game minutes (a level held or forced on this machine as it
 *     stands), `windSlow` the wind aloft at it, m/s: what the slow strengths read (`slowStrengthsInto`);
 *   - `sinceRain` seconds since the schedule's rain last ended (negative: none within reach; while it rains again, still the last
 *     end's), `wetNow` how wet the level is now by the very rule that decides the rain (the schedule's whole levels' rain, eased
 *     between them as the level is: 1 while it rains, 0 dry);
 *   - `tau` the shared seconds, `daySeconds` the world's own day's length in seconds (`DayCycle.lengthNow`).
 */
export class SheetIn {
  hour = 12.5;
  level = 0.5;
  moist = 0.5;
  wind = 0.5;
  levelSlow = 0.5;
  windSlow = 0.5;
  sinceRain = -1.5;
  wetNow = 0.5;
  tau = 0.5;
  daySeconds = 7716.5;
}
export const SHEET_IN = new SheetIn();

/**
 * The strengths now, one per situation (`SITUATIONS` order), and what the lab asks: `live` 1 takes them from the game's own inputs
 * (the frame's functions; the per-place situations' strength then the place's own on the card), 0 from the lab's preview sliders
 * (`preview`, the per-place ones then the same everywhere, the card's own term off). In play `live` is 1 and nothing is previewed.
 * `liveNow` holds what the game's inputs give whatever the switch (the lab's read-only numbers).
 */
export const SHEET_STRENGTH = {
  now: new Float64Array(SITUATION_COUNT),
  liveNow: new Float64Array(SITUATION_COUNT),
  /** The slow strengths the sizes, the swirl and the lean follow (`slowStrengthsInto`): in use, and the game's whatever the switch. */
  slow: new Float64Array(SITUATION_COUNT),
  liveSlow: new Float64Array(SITUATION_COUNT),
  preview: new Float64Array(SITUATION_COUNT),
  live: new Float64Array([1]),
};

/** Set the lab's preview (`{ evening: 1 }`; the rest nought unless `keep`) and whether the strengths are live. */
export function setSituationPreview(o: Record<string, number>, live: boolean, keep = false): void {
  if (!keep) SHEET_STRENGTH.preview.fill(0);
  for (const [k, v] of Object.entries(o)) {
    const s = (SITUATIONS as readonly string[]).indexOf(k);
    if (s >= 0 && Number.isFinite(v)) SHEET_STRENGTH.preview[s] = v < 0 ? 0 : v > 1 ? 1 : v;
  }
  SHEET_STRENGTH.live[0] = live ? 1 : 0;
  SHEETS.version[0]++;
}

/**
 * A smooth bell over the day (a raised cosine, whole at its middle, nought a half width either side and beyond), the hours' gap
 * taken round the day's 24. Written in line by the frame's own (`timeStrengthsInto`); this one the tests' and the lab's.
 */
export function bellOf(hour: number, at: number, width: number): number {
  const d0 = hour - at;
  const d = d0 - 24 * Math.floor((d0 + 12) / 24);
  const u = d / Math.max(width, 1e-3);
  return u <= -1 || u >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * u);
}

/** Morning, Afternoon and Evening now (bells over the world's own day, `SHEET_TUNE`'s middles and widths), into `out[0..2]`. */
export function timeStrengthsInto(inp: SheetIn, out: Float64Array): void {
  const T = SHEET_TUNE;
  // `bellOf` three times, written in line (a number handed to a call the compiler leaves out is a number made); the tests hold the
  // two to the bit.
  BELL[0] = inp.hour - T.morningAt;
  BELL[1] = inp.hour - T.afternoonAt;
  BELL[2] = inp.hour - T.eveningAt;
  BELL[3] = T.morningWidth;
  BELL[4] = T.afternoonWidth;
  BELL[5] = T.eveningWidth;
  for (let j = 0; j < 3; j++) {
    const d = BELL[j] - 24 * Math.floor((BELL[j] + 12) / 24);
    const u = d / Math.max(BELL[3 + j], 1e-3);
    // (Written by a plain branch: a choice between a whole nought and a fraction makes the fraction a number: the lesson.)
    out[j] = 0;
    if (u > -1 && u < 1) out[j] = 0.5 + 0.5 * Math.cos(Math.PI * u);
  }
}
const BELL = new Float64Array(6);

/**
 * The air's four strengths now, into `out[3..6]` (Humid, Dry, Windy, After rain), the one place the air's strengths are worked (step
 * 4's fronts plug in here):
 *   - the moisture is the world's character plus `moistPerLevel` per level over `moistAt`: Humid is how far over nought it stands,
 *     Dry how far under, each held to one;
 *   - Windy rises from `windFloor` to whole at `windFull` (m/s of the one wind aloft);
 *   - After rain fades out over `afterSpan` seconds (a smoothstep) from the moment the schedule's rain ends, times one less how wet
 *     the level is now by the rule that decides the rain (`wetNow`): so it comes in over the level's own 40 s ease as the rain goes,
 *     is nought while the level rains, goes out the same way if rain comes back, and is nought where no rain ended within reach.
 *     Never a jump: at the rain's end the level is still wholly wet.
 */
export function airStrengthsInto(inp: SheetIn, out: Float64Array): void {
  const T = SHEET_TUNE;
  const m = inp.moist + T.moistPerLevel * (inp.level - T.moistAt);
  out[3] = Math.min(1, Math.max(0, m));
  out[4] = Math.min(1, Math.max(0, -m));
  const span = Math.max(T.windFull - T.windFloor, 1e-3);
  out[5] = Math.min(1, Math.max(0, (inp.wind - T.windFloor) / span));
  const a = Math.min(1, Math.max(0, inp.sinceRain / Math.max(T.afterSpan, 1)));
  const fade = 1 - a * a * (3 - 2 * a);
  const dry = 1 - Math.min(1, Math.max(0, inp.wetNow));
  out[6] = 0;
  if (inp.sinceRain >= 0) out[6] = fade * dry;
}

/**
 * The SLOW strengths into `out` (`SITUATIONS` order): what the sizes, the swirl and the lean follow, each a function of the shared
 * clock with no history, slow enough that a size changing with them moves no cloud visibly. The time of day's bells as they stand
 * (`fast[0..2]`, already moving over hours); Humid and Dry by `airStrengthsInto`'s rule at `levelSlow` and Windy at `windSlow` (the
 * schedule's level averaged over the last `sizeEase` game minutes, and the wind aloft at it: the run's `slowLevelStep`); After rain
 * and the per-place three nought (none may move a slow dial: `situationTakes`).
 */
export function slowStrengthsInto(inp: SheetIn, fast: Float64Array, out: Float64Array): void {
  const T = SHEET_TUNE;
  out[0] = fast[0];
  out[1] = fast[1];
  out[2] = fast[2];
  const m = inp.moist + T.moistPerLevel * (inp.levelSlow - T.moistAt);
  out[3] = Math.min(1, Math.max(0, m));
  out[4] = Math.min(1, Math.max(0, -m));
  const span = Math.max(T.windFull - T.windFloor, 1e-3);
  out[5] = Math.min(1, Math.max(0, (inp.windSlow - T.windFloor) / span));
  out[6] = 0;
  out[7] = 0;
  out[8] = 0;
  out[9] = 0;
}

/** Raining's strength at a place from its wetness (the card's own rule, `rainFrom` to `rainFull`); the twins' and the tests'. */
export function rainingStrengthOf(wet: number): number {
  const T = SHEET_TUNE;
  return Math.min(1, Math.max(0, (wet - T.rainFrom) / Math.max(T.rainFull - T.rainFrom, 1e-3)));
}

/** Growing's and Dying's strength from the game (step 3's storm life gives each storm an age; until then nought everywhere). */
export function lifeStrengthsInto(out: Float64Array): void {
  out[SIT_GROWING] = 0;
  out[SIT_DYING] = 0;
}

// ------------------------------------------------------------------------------------------------ the blend

/** Each page's values now (`SHEET_TYPE_COUNT` x `SHEET_KEY_COUNT`): its base plus every situation's change by its strength, held to range. */
export const SHEET_VALUE = new Float64Array(SHEET_TYPE_COUNT * SHEET_KEY_COUNT);
/** The same by the slow strengths (`SHEET_STRENGTH.slow`): what the slow dials (`SHEET_SLOW_KEYS`) read. */
export const SHEET_SLOW = new Float64Array(SHEET_TYPE_COUNT * SHEET_KEY_COUNT);

/**
 * The per-layer numbers (`LAYER_FLOATS` a layer), the card's and the twins' (each in cloud space, as the dials are: the writers
 * multiply by the scale):
 *   0 to 3: the shape's, the billows' and the swirl's tiles and the swirl's reach now (the slow values, by the mean mix);
 *   4 to 6: the three tiles at the layer's base sheets (its mean shares over the levels): the reference the drift and the rise are
 *           read over, so a size changing in time never moves the read under the drift (see `recipeFrameInto`);
 *   7: the updraft (base sheets alone); 8 to 11: the soft base, thin below, wet thickens, wet firms (by the mix now);
 *   12: the lean (slow, by the mean mix); 13: the stretch's share f = 1 - 1 / (1 + 2 stretch) (0 round; a base's alone, so f is 18's);
 *   14, 15: the stretch's axis (cos, sin: the layer's own fixed axis, its seed and turn, never the wandering wind's heading);
 *   16, 17: the lean's direction (the layer's wind now, or its drift's heading where calm);
 *   18: the stretch's share at the base sheets (the reference the drift is read over, as the tiles' are).
 */
export const LAYER_FLOATS = 19;
export const SHEET_LAYER = new Float64Array(CLOUD_LAYER_MAX * LAYER_FLOATS);
/** Each slow dial's key and its slot in a layer's numbers (`SHEET_SLOW_KEYS` order). */
const SLOW_K = new Int32Array(SHEET_SLOW_KEYS.map((k) => SK[k]));
const SLOW_SLOT = new Int32Array(SHEET_SLOW_KEYS.map((k) => (k === 'lean' ? 12 : k === 'stretch' ? 13 : SK[k])));
/** The layer's mean shares (now and over the levels) and the sheets they read, a layer's scratch. */
const SHARE_NOW = new Float64Array(3);
const SHARE_MEAN = new Float64Array(3);
const SHEET_AT = new Int32Array(3);
/** A layer's axis angle, its wind and its drift (x, z each), the per-layer step's scratch. */
const AXIS = new Float64Array(5);

/** What the per-layer blend reads of a layer's record (the run's `CloudLayer`, by reference). */
export interface SheetLayer {
  readonly types: readonly string[];
  readonly shares: readonly number[];
  readonly levelShares?: readonly (readonly number[])[] | null;
  readonly seed: number;
  readonly turn: number;
}

/** What the per-layer blend reads of the run (the march's feed: its stack and layers by reference, the level now). */
export interface SheetFeed {
  stack: Float32Array | null;
  count: number;
  drift: Float64Array | null;
  /** The layers' records (the run's, by reference); absent, every slot reads the shared start. */
  layers?: readonly SheetLayer[];
}
const NO_LAYERS: readonly SheetLayer[] = [];

/**
 * The strengths now (`SHEET_STRENGTH.now`): the time of day's, the air's and the per-place situations' (the lab's preview where
 * `live` is 0; in play the per-place ones are nought here and the card's own per place), and the slow ones (`slow`: the lab's same
 * preview where `live` is 0, a slow dial's change then shown at once). `liveNow` and `liveSlow` keep the game's whatever.
 */
export function strengthsStep(): void {
  const L = SHEET_STRENGTH.liveNow;
  timeStrengthsInto(SHEET_IN, L);
  airStrengthsInto(SHEET_IN, L);
  L[SIT_RAINING] = 0;
  lifeStrengthsInto(L);
  slowStrengthsInto(SHEET_IN, L, SHEET_STRENGTH.liveSlow);
  const N = SHEET_STRENGTH.now;
  const W = SHEET_STRENGTH.slow;
  if (SHEET_STRENGTH.live[0] > 0.5) {
    N.set(L);
    W.set(SHEET_STRENGTH.liveSlow);
  } else {
    N.set(SHEET_STRENGTH.preview);
    W.set(SHEET_STRENGTH.preview);
  }
}

/** Each type's base now (`SHEET_TYPE_COUNT` x `SHEET_KEY_COUNT`): its own where he moved it, else the shared start. */
export const SHEET_BASE = new Float64Array(SHEET_TYPE_COUNT * SHEET_KEY_COUNT);

/** Where the high clouds' own row of the look begins in `SHEET_VALUE`, and the size's place in it. */
const CIRRUS_ROW = CIRRUS_SHEET * SHEET_KEY_COUNT + LOOK_AT;
const CIRRUS_SIZE = CIRRUS_AT.size;

/**
 * Each page's base and values now from its base and the strengths (`SHEET_BASE`, `SHEET_VALUE`, and by the slow strengths
 * `SHEET_SLOW`), and the high clouds' look out of them (`CIRRUS_NOW`), every number read and written in place (the shared start read by its
 * kept key, no call answering a number). A page's row is worked where its page can hold a dial: the cut's part for a low type, the look for
 * the high clouds. Allocates nothing.
 */
export function valuesStep(): void {
  rangesReady();
  const N = SHEET_STRENGTH.now;
  const W = SHEET_STRENGTH.slow;
  const own = SHEETS.own;
  const ownSet = SHEETS.ownSet;
  const ch = SHEETS.change;
  const chSet = SHEETS.changeSet;
  for (let t = 0; t < SHEET_TYPE_COUNT; t++) {
    const from = t === CIRRUS_SHEET ? LOOK_AT : 0;
    const to = t === CIRRUS_SHEET ? SHEET_KEY_COUNT : LOOK_AT;
    for (let k = from; k < to; k++) {
      const i2 = t * SHEET_KEY_COUNT + k;
      const rk = SHARED_KEY[i2];
      // (A key with no shared number starts at its own: the type's curve, the anvils', the high clouds'; nought for Lean and Stretch.)
      SHEET_BASE[i2] = OWN_START[i2];
      if (ownSet[i2] === 1) SHEET_BASE[i2] = own[i2];
      else if (rk !== null) SHEET_BASE[i2] = RECIPE_TUNE[rk];
      // The changes summed only where a situation holds the dial (so an empty sheet is its base to the bit).
      SHEET_VALUE[i2] = SHEET_BASE[i2];
      SHEET_SLOW[i2] = SHEET_BASE[i2];
      let moved = 0;
      for (let s = 0; s < SITUATION_COUNT; s++) {
        const i = (t * SITUATION_COUNT + s) * SHEET_KEY_COUNT + k;
        if (chSet[i] === 1) {
          SHEET_VALUE[i2] = SHEET_VALUE[i2] + N[s] * ch[i];
          SHEET_SLOW[i2] = SHEET_SLOW[i2] + W[s] * ch[i];
          moved = 1;
        }
      }
      if (moved === 1) {
        SHEET_VALUE[i2] = Math.min(KEY_HI[k], Math.max(KEY_LO[k], SHEET_VALUE[i2]));
        SHEET_SLOW[i2] = Math.min(KEY_HI[k], Math.max(KEY_LO[k], SHEET_SLOW[i2]));
      }
    }
  }
  for (let j = 0; j < CIRRUS_KEYS.length; j++) CIRRUS_NOW[j] = SHEET_VALUE[CIRRUS_ROW + j];
  CIRRUS_NOW[CIRRUS_SIZE] = SHEET_SLOW[CIRRUS_ROW + CIRRUS_SIZE];
}

/**
 * One layer's types and their shares into the scratch: the sheet each reads (`SHEET_AT`), its share at the level now (`SHARE_NOW`)
 * and over the levels (`SHARE_MEAN`, the layer's `shares`: what a reader with no level weighs), each normalised; a layer whose
 * record is not at hand reads the stack's first type (`s1.x`) whole. Answers how many types.
 */
function layerSharesOf(feed: SheetFeed, layers: readonly SheetLayer[], i: number): number {
  const L = layers[i];
  SHARE_NOW[0] = SHARE_NOW[1] = SHARE_NOW[2] = 0;
  SHARE_MEAN[0] = SHARE_MEAN[1] = SHARE_MEAN[2] = 0;
  if (!L || L.types.length === 0) {
    const st = feed.stack;
    const ti = st ? st[i * CLOUD_LAYER_VEC4 * 4 + 4] : 2;
    SHEET_AT[0] = SHEET_OF_TYPE[Math.min(CLOUD_TYPES.length - 1, Math.max(0, Math.round(ti)))];
    SHARE_NOW[0] = 1;
    SHARE_MEAN[0] = 1;
    return 1;
  }
  const n = Math.min(3, L.types.length);
  SUMS[2] = Math.min(4, Math.max(0, SHEET_IN.level));
  const lo = Math.floor(SUMS[2]);
  const hi = lo + 1 < 5 ? lo + 1 : lo;
  // (Every fraction kept in a typed slot and written by plain branches: a sum carried from a whole nought, or a choice between a whole
  // number and a fraction, makes the fraction a number: the lesson on call-free code.)
  SUMS[0] = 0;
  SUMS[1] = 0;
  for (let j = 0; j < n; j++) {
    const c = (CLOUD_TYPES as readonly string[]).indexOf(L.types[j]);
    SHEET_AT[j] = SHEET_OF_TYPE[c < 0 ? 2 : c];
    const row = L.levelShares ? L.levelShares[j] : null;
    SHARE_MEAN[j] = Math.max(0, L.shares[j]);
    SHARE_NOW[j] = SHARE_MEAN[j];
    if (row) SHARE_NOW[j] = Math.max(0, row[lo] + (SUMS[2] - lo) * (row[hi] - row[lo]));
    SUMS[0] = SUMS[0] + SHARE_NOW[j];
    SUMS[1] = SUMS[1] + SHARE_MEAN[j];
  }
  for (let j = 0; j < n; j++) {
    if (SUMS[0] > 0) SHARE_NOW[j] = SHARE_NOW[j] / SUMS[0];
    else SHARE_NOW[j] = j === 0 ? 1 : 0;
    if (SUMS[1] > 0) SHARE_MEAN[j] = SHARE_MEAN[j] / SUMS[1];
    else SHARE_MEAN[j] = j === 0 ? 1 : 0;
  }
  return n;
}
const SUMS = new Float64Array(3);

/**
 * A dial blended over a layer's types (`n` of them, weights `w`, from `rows`): the first type's value plus each other's difference
 * by its weight, so where every type holds the same value it is that value to the bit (the lesson: a mix between equal ends is that
 * number exactly).
 */
function blendInto(rows: Float64Array, k: number, n: number, w: Float64Array, out: Float64Array, at: number): void {
  const a = rows[SHEET_AT[0] * SHEET_KEY_COUNT + k];
  out[at] = a;
  for (let j = 1; j < n; j++) out[at] = out[at] + (rows[SHEET_AT[j] * SHEET_KEY_COUNT + k] - a) * w[j];
}

/**
 * The per-layer numbers (`SHEET_LAYER`) from the values now and the feed: the slow dials (the sizes, the swirl, the lean and the
 * stretch) from their slow values by the layer's MEAN shares over the levels, so the weather level never moves a size and only the
 * situations do, slowly (`slowStrengthsInto`), with no history kept: every player at one moment has the same; the base tiles and
 * the updraft by the same mean shares at the base sheets; the wet and base dials by the mix now; the stretch's axis and the lean's
 * direction. Every slot past the stack's count reads the shared start (a twin with no run reads today's numbers). Allocates nothing.
 */
export function layersStep(feed: SheetFeed): void {
  const E = SHEET_SLOW_KEYS.length;
  const V = CLOUD_LAYER_VEC4 * 4;
  const st = feed.stack;
  const layers = feed.layers ?? NO_LAYERS;
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    const o = i * LAYER_FLOATS;
    const on = i < feed.count && i < layers.length;
    const n = on ? layerSharesOf(feed, layers, i) : sharedLayer();
    for (let e = 0; e < E; e++) blendInto(SHEET_SLOW, SLOW_K[e], n, SHARE_MEAN, SHEET_LAYER, o + SLOW_SLOT[e]);
    // The stretch as its share f = 1 - 1 / (1 + 2 stretch) (written in place: a stretch of nought is nought to the bit; a base's
    // alone, so to the bit the reference's below).
    SHEET_LAYER[o + 13] = 1 - 1 / (1 + 2 * SHEET_LAYER[o + 13]);
    blendInto(SHEET_BASE, SK.shapeTile, n, SHARE_MEAN, SHEET_LAYER, o + 4);
    blendInto(SHEET_BASE, SK.detailTile, n, SHARE_MEAN, SHEET_LAYER, o + 5);
    blendInto(SHEET_BASE, SK.curlTile, n, SHARE_MEAN, SHEET_LAYER, o + 6);
    blendInto(SHEET_BASE, SK.rise, n, SHARE_MEAN, SHEET_LAYER, o + 7);
    blendInto(SHEET_BASE, SK.stretch, n, SHARE_MEAN, SHEET_LAYER, o + 18);
    SHEET_LAYER[o + 18] = 1 - 1 / (1 + 2 * SHEET_LAYER[o + 18]);
    blendInto(SHEET_VALUE, SK.flatBase, n, SHARE_NOW, SHEET_LAYER, o + 8);
    blendInto(SHEET_VALUE, SK.denseFrom, n, SHARE_NOW, SHEET_LAYER, o + 9);
    blendInto(SHEET_VALUE, SK.wetThickens, n, SHARE_NOW, SHEET_LAYER, o + 10);
    blendInto(SHEET_VALUE, SK.wetFirms, n, SHARE_NOW, SHEET_LAYER, o + 11);
    // The stretch's axis: the layer's own fixed angle (`cloudMarch.ts`' `streakInto`'s: its seed and its turn), never the wind's.
    // (Each choice written by a plain branch into a typed slot: the lesson on a whole number met by a fraction.)
    AXIS[0] = 0;
    AXIS[1] = 0;
    if (on) {
      AXIS[0] = layers[i].seed;
      AXIS[1] = layers[i].turn;
    }
    layerTurnIn(AXIS, 0);
    SHEET_LAYER[o + 14] = Math.cos(AXIS[1]);
    SHEET_LAYER[o + 15] = Math.sin(AXIS[1]);
    // The lean's direction: the layer's wind now (the stack's s3.zw), or its drift's heading where the wind is under half a metre a
    // second (blended, as the anvil's lean is), nought where neither has one.
    AXIS[1] = 0;
    AXIS[2] = 0;
    AXIS[3] = 0;
    AXIS[4] = 0;
    if (on && st) {
      AXIS[1] = st[i * V + 14];
      AXIS[2] = st[i * V + 15];
    }
    if (on && feed.drift) {
      AXIS[3] = feed.drift[i * 4];
      AXIS[4] = feed.drift[i * 4 + 1];
    }
    const wl = Math.sqrt(AXIS[1] * AXIS[1] + AXIS[2] * AXIS[2]);
    const gl = Math.sqrt(AXIS[3] * AXIS[3] + AXIS[4] * AXIS[4]);
    const wk = Math.min(1, wl * 2);
    const hx = (wk * AXIS[1]) / Math.max(wl, 1e-9) + ((1 - wk) * AXIS[3]) / Math.max(gl, 1e-9);
    const hz = (wk * AXIS[2]) / Math.max(wl, 1e-9) + ((1 - wk) * AXIS[4]) / Math.max(gl, 1e-9);
    const hl = Math.sqrt(hx * hx + hz * hz);
    SHEET_LAYER[o + 16] = hx / Math.max(hl, 1e-9);
    SHEET_LAYER[o + 17] = hz / Math.max(hl, 1e-9);
  }
}

/** A slot with no layer: the cumulus sheet whole (its base is the shared start until he moves it), into the scratch. */
function sharedLayer(): number {
  SHEET_AT[0] = 2;
  SHARE_NOW[0] = 1;
  SHARE_MEAN[0] = 1;
  return 1;
}

/** The whole frame's step: the strengths, the types' values, the layers' numbers (the run's frame calls it; so does the card's writer). */
export function stepSheets(feed: SheetFeed): void {
  strengthsStep();
  valuesStep();
  layersStep(feed);
}

// ------------------------------------------------------------------------------------------------ the notes

/**
 * What real clouds of a type do on its Base and in an hour or a weather, and the sliders of that page to try, by their names on it. An hour
 * or a weather that leaves a type's shape alone has no line: its page says only what its sliders show and what it may not hold.
 */
export const SITUATION_NOTES: Readonly<Record<SheetType, Partial<Record<Situation | 'base', string>>>> = {
  cumulus: {
    base: 'Fair at midday: flat grey bases at one height, bright domed tops like cauliflower, about as tall as wide.',
    morning: 'The first clouds as the ground warms: small, flat, wider than tall and crisp. Try Top at lower and Cloud size smaller.',
    afternoon: 'The warmest hours: the tallest clouds, with the most lumps and hard bright tops. Try Carving more.',
    evening: 'The warm air dies down: tops sink and flatten, edges fray and soften. Try Top at lower, Wispy edges more, Carving less and Solidity less.',
    humid: 'Damp air holds more water: taller, harder tops and darker undersides. Try Solidity more.',
    dry: 'Dry air eats the clouds as they form: small and ragged. Try Wispy edges more and Solidity less.',
    windy: "Torn, ragged pieces leaning downwind, in rows along the wind. Try Lean with the wind more, Wispy edges more and Cloud size smaller. The rows are Stretch along the layer's axis, on Base.",
    afterRain: 'Behind a cold front: very crisp, bright heaps with sharp outlines. Try Wispy edges less and Carving more.',
    growing: 'Fresh warm air pushing up: a hard, bright, sharply outlined top. Try Wispy edges less.',
    dying: 'The warm air is gone and dry air eats the edges: soft, see-through and full of holes. Try Wispy edges more and Solidity less.',
  },
  towering: {
    base: 'A tower going up: two to three times taller than wide, lump on lump, with hard bright sides and a dark flat base.',
    windy: 'A stronger wind up high tilts the tower: crisp on the upwind side, ragged downwind. Try Lean with the wind more and Wispy edges more.',
    growing: 'Its lumps still rising fast: narrow and bulging, with hard edges and bright sunlit sides. Try Wispy edges less and Carving more.',
    dying: 'The tower sinks into flattened lumps, its top soft and stringy. Try Wispy edges more and Solidity less.',
  },
  cumulonimbus: {
    base: 'A grown storm: a huge tower on a dark flat base, its anvil flat and smooth on top with stringy edges.',
    windy: 'A long anvil streaming one way, a leaning tower, a crisp upwind face. Try Anvil lean downwind more and Lean with the wind more.',
    raining: 'Rain from the core: dark and heavy, its base lower and ragged. Try Solidity more. Wet thickens, on Base, already darkens a raining core.',
    growing: "Still rising: a rounded, hard top like cauliflower and no anvil yet. Try Wispy edges less and Carving more. In play it is each storm's own, strongest at its birth. In the lab, tick Live to see it on a storm.",
    dying: "The storm fails: a soft, ragged, shrinking body. Try Wispy edges more and Solidity less. In play it is each storm's own, and at most about a fifth of the change shows. In the lab, tick Live to see it on a storm.",
  },
  stratocumulus: {
    base: 'A lumpy layer: grey lumps with darker middles, brighter edges and flattish tops.',
    morning: 'The tops cool through the night, so the layer thickens and closes by dawn. Try Solidity more and Carving less.',
    afternoon: 'The sun stirs the layer: it thins and breaks into lumps. Try Carving more and Solidity less.',
    evening: 'Fair-weather heaps spread out into a layer: flattened, soft-topped lumps running together. Try Top at lower and Wispy edges more.',
    windy: "A steady wind lines the lumps up into long rolls. The rolls are Stretch along the layer's axis, on Base. Here, try Wispy edges or Carving.",
    raining: 'Drizzle from a thick layer: darker and thicker, its base smoother. Try Solidity more.',
  },
  stratus: {
    base: 'A low, even grey sheet, often lifted fog, with the sun a pale disc through its thin parts.',
    morning: 'Fog lifts off the warming ground into a soft, plain, very low sheet. Try Soft base more and Carving less.',
    afternoon: 'Warmth thins the sheet until it breaks into lumps. Try Solidity less and Carving more.',
    windy: "The wind tears the sheet into ragged grey shreds. Try Wispy edges more. To draw the shreds out, use Stretch along the layer's axis, on Base.",
    raining: 'A thick sheet drizzles: thicker, darker and very even. Try Solidity more.',
  },
  nimbostratus: {
    base: 'Steady rain: a thick dark grey layer over everything, its base blurred by the falling rain.',
    afterRain: 'The rain moves on: a thinner layer, its base lifting and sharpening. Try Solidity less and Soft base less.',
    raining: 'Raining hard: a lower, darker, more ragged base. Try Solidity more and Wispy edges more.',
  },
  cirrus: {
    base: 'High ice cloud, one flat sheet of wisps, straight fibres, hooks, knots and ripples, which fills to packed wisps or a smooth veil. How much of the sky it covers is the weather\'s. Cirrocumulus and cirrostratus read this page too, and moving it moves no lower cloud. In the lab, under Presets, one button shows each shape by itself.',
  },
};

