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
//   - per PLACE, on the card, by the place's own type weights: Carving, Wispy edges and Thickness (the only dials Raining, Growing
//     and Dying change; Raining's strength is the place's wetness, `rainingStrengthOf`) and each type's curve (Full to, Top at);
//   - per LAYER, by the layer's MEAN mix on the CPU (its shares over the levels, so the weather level never moves them): the sizes
//     (Cloud size, Billow size, Swirl size, Swirl strength), Lean with the wind and Stretch along the layer's axis, each following
//     the SLOW strengths (`slowStrengthsInto`: the time of day's bells, and the air's read from the schedule's level averaged over
//     the last `sizeEase` game minutes in closed form), so a size comes in slowly and every player has the same at the same moment;
//     and Updraft (base sheets only: see `SITUATION_REFUSED`);
//   - per LAYER, by the layer's mix at the level NOW: Flat base, Dense from, Wet thickens and Wet firms (no read's coordinate: a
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
 * storm block); with Storms off today's anvil reads "Storms off: anvil spread" and "Storms off: anvil depth (m)".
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
function isStormAnvilKey(k: string): k is StormAnvilKey {
  return k in STORM_ANVIL_KEYS;
}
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
  rise: "Updraft is a speed: the noise's rise is it times the shared seconds since the epoch (some 10^9 s), so any change in time would throw every cloud's read across the sky at once. It is the type's base alone (step 3's storm life may sum it through time, as the drift is summed)",
  stretch: "the stretch takes in the noise along the layer's axis while the drift since the epoch is read along it unstretched, so a stretch that changed with a situation would make the clouds race along the axis (three times the wind at 1) for as long as it held. It is the type's base alone, where the clouds ride the wind (a later step may sum the drift in stretched units)",
};

/**
 * Why After rain may not move a slow dial (a size, the swirl or the lean): it starts the moment the schedule's rain ends, far faster
 * than a size may change without the far clouds sweeping sideways, and the slow strengths are the weather's level averaged in closed
 * form, which After rain is not.
 */
export const AFTER_RAIN_SLOW =
  'After rain starts the moment the rain ends, faster than a size may change without the far clouds sweeping sideways, so it moves no size, swirl or lean';

/** The labels he sees, with the sheet's curve named for its type. */
export const SHEET_KEY_WORDS: Readonly<Record<SheetKey, string>> = {
  shapeTile: 'Cloud size (m)',
  detailTile: 'Billow size (m)',
  curlTile: 'Swirl size (m)',
  curlReach: 'Swirl strength (m)',
  erodeLow: 'Carving (low erode)',
  erodeHigh: 'Wispy edges (high erode)',
  density: 'Thickness',
  flatBase: 'Flat base (m)',
  denseFrom: 'Dense from (m)',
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

/** What a sheet dial does beyond its label, where the label cannot say it (the lab adds it to the slider's note). */
export const SHEET_KEY_NOTES: Readonly<Partial<Record<SheetKey, string>>> = {
  shapeTile: "a situation's change comes in slowly (the weather averaged over sizeEase game minutes), since a size is read about the world's middle and moves the far clouds sideways while it changes",
  detailTile: "a situation's change comes in slowly, as Cloud size's does",
  curlTile: "a situation's change comes in slowly, as Cloud size's does",
  curlReach: "a situation's change comes in slowly, as Cloud size's does",
  lean: "metres downwind a metre up (0 upright, 1 at 45 degrees), along the layer's wind now; a situation's change comes in slowly, as a size's does",
  stretch:
    "rolls and streets: the noise drawn out along the layer's own fixed axis (its seed, turned by the layer's turn; 0 round as today, 1 three times as long), never along the wind's heading, which wanders and would sweep the whole field round. A type's base alone: no situation may change it (the clouds would race along the axis)",
  anvil: 'read only with Storms off (the anvil before the storms); with Storms on each storm grows its own anvil from its own life',
  anvilDepth: 'read only with Storms off; with Storms on the anvil hangs from the ceiling by Anvil depth',
  anvilFill: "with Storms on: the share of the shape the anvil keeps where it stands whole (0 none, 1 solid); a point's threshold is the lower of the tower's and the anvil's",
  stormAnvilDepth: "with Storms on: the anvil's band runs from this far under the storm's ceiling up to it (its neck)",
  anvilFlare: 'with Storms on: 1 a straight cone from the neck to the lid, more the widening kept for the top (a narrow neck under a broad top)',
  anvilFlareSoft: "with Storms on: the share of the band the flare's edge is eased over (more a softer underside)",
  anvilLid: 'with Storms on: the anvil closes over this many metres under its lid (more a softer top)',
  overshoot: "with Storms on: a mature core's dome over the ceiling, times its strength; the storm layer's top rises by it times one plus Storms differ",
  overshootWidth: "with Storms on: the dome's width over the core",
  anvilErodeLow: "with Storms on: the anvil's own Carving, mixed in by the anvil's presence (at the tower's own value the anvil carves as the tower)",
  anvilErodeHigh: "with Storms on: the anvil's own Wispy edges, mixed in by the anvil's presence",
  anvilStreaks: "with Storms on: the billows drawn out along the storm's axis inside the anvil (1 none, 3 three times as long), the wispy channels kept",
  thickness: 'how deep the ice is, wisps and veil alike: more is whiter and hides more of the blue, less is fainter, 0 is no high cloud to see (how much of the sky it covers is the weather\'s, never this)',
  deepest: 'the most the ice of any one wisp comes to: less keeps every wisp pale and see-through, more makes solid white tails that turn grey with a bright edge under a low sun',
  size: "how large every shape is drawn: 1, a wisp 10 to 60 km long, as real ones are; 0.5, half as large; a situation's change comes in slowly, as a size moves the far clouds sideways while it changes",
  oftenPlain: 'soft single wisps, the faintest. The five "how often" are weighed against each other: one of them alone over 0 is that shape everywhere, and all at 0 leaves packed wisps. Which shape a place gets also follows how full its sky is: this one in the emptiest',
  oftenFibres: 'long straight threads, most in a sky with little high cloud; weighed against the other four',
  oftenHooks: "threads with a hooked head (mare's tails), most where about a fifth of the sky is covered; weighed against the other four",
  oftenKnots: 'thick soft patches, most where half the sky is covered; weighed against the other four. Turned well up, the sides of its patches begin to show',
  oftenRipples: 'rows of small ripples (a mackerel sky); weighed against the other four. A layer of cirrocumulus is ripples whatever this says',
  fullSky: 'what the high cloud becomes where the sky fills: 0, wisps packed close, streaks all through; 1, one smooth veil. A layer of cirrostratus is a veil whatever this says',
  fullFrom: 'the cover from which a place begins to turn to the full sky\'s look (0 clear, 1 overcast)',
  fullTo: "the cover by which a place has wholly the full sky's look (0 clear, 1 overcast); at or under the one above, it turns at once",
  veilDepth: 'how deep the ice of the smooth veil is: less, a thin milky sky; more, a white one that hides the blue',
  iceSharp: 'the share of the sunlight the ice sends almost straight on: the bright ring of cloud close to the sun. It, the next and the one after are shares of one light, about 1 together; past that the ice sends out more than it is given',
  iceBroad: 'the share sent forward in a wide cone: the bright side of the sky toward the sun',
  iceEven: 'the share sent evenly every way: what lights the high cloud with the sun behind you, how much it shades the land and the lower clouds, and how much of them it hides seen from above',
  bounce: 'light that has bounced more than once inside the ice, which fills in thick wisps: 0 none, 1.2 what a count of the bounces gives, more is whiter',
  skyLight: 'how much of the blue sky\'s own light the ice takes: 0 none (its shaded side goes dark), 1 as the sky gives it, more is bluer and brighter',
  passFade: 'how deep the haze is that a ship flies through at the high cloud, this many metres under it and over it: less, it is behind you in a moment; more, a longer climb with thin ice all round. From further off it only softens the edge where a storm\'s top meets the high cloud',
};

/**
 * The cut's own key behind each sheet dial (the curve's is the type's own pair); null where a dial's start is its own (Lean, Stretch, the
 * storm anvil's, the high clouds'), and for the cut's dials on the high clouds' page, which holds none.
 */
function recipeKeyOf(type: SheetType, k: SheetKey): RecipeDial | null {
  if (type === 'cirrus' || k === 'lean' || k === 'stretch' || isStormAnvilKey(k) || isLookKey(k)) return null;
  if (k === 'from') return `${type}From` as RecipeDial;
  if (k === 'to') return `${type}To` as RecipeDial;
  return k as RecipeDial;
}

/** Each dial's range (a sheet's base and a situation's result are held to it). */
export function sheetRangeOf(k: SheetKey): readonly [number, number] {
  if (k === 'lean') return LEAN_RANGE;
  if (k === 'stretch') return [0, 1];
  if (isStormAnvilKey(k)) return STORM_ANVIL_KEYS[k].range;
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
/** Each key's own start where it has no shared one (the storm anvil's, the high clouds'), else nought (Lean, Stretch). */
const OWN_START = new Float64Array(SHEET_KEYS.length);
for (let k = 0; k < SHEET_KEYS.length; k++) {
  const key = SHEET_KEYS[k];
  if (isStormAnvilKey(key)) OWN_START[k] = STORM_ANVIL_KEYS[key].start;
  else if (isLookKey(key)) OWN_START[k] = SHEET_LOOK[key];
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
 * A sheet dial's start for a type: the cut's shared one (`RECIPE_TUNE`; the curve the type's own pair), or its own (the storm anvil's, the
 * high clouds' `SHEET_LOOK`), or nought (Lean with the wind, Stretch along the layer's axis).
 */
export function sharedOf(t: number, k: number): number {
  const rk = SHARED_KEY[t * SHEET_KEYS.length + k];
  return rk === null ? OWN_START[k] : RECIPE_TUNE[rk];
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
  if (s >= SIT_RAINING && !PLACE_KEYS.includes(k)) return `${SITUATION_WORDS[SITUATIONS[s]]} varies from place to place, so it changes only Carving, Wispy edges and Thickness (a dial read once a sample; anything else would warp the noise or need more reads)`;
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
  SHEETS.version[0]++;
  return h !== v ? [`${SHEET_TYPES[t]} ${SHEET_KEYS[k]} held to ${h}`] : [];
}

/** A type's base dial back to the shared start. */
export function clearSheetBase(t: number, k: number): void {
  SHEETS.ownSet[at2(t, k)] = 0;
  SHEETS.own[at2(t, k)] = 0;
  SHEETS.version[0]++;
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
 *   7: the updraft (base sheets alone); 8 to 11: flat base, dense from, wet thickens, wet firms (by the mix now);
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
      // (A key with no shared number starts at its own: the storm anvil's, the high clouds'; nought for Lean and Stretch.)
      SHEET_BASE[i2] = OWN_START[k];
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
 * What real clouds do in each situation and the sliders to try (from his tab "Cloud sliders by situation, 2 December", one or two
 * lines a type and situation, in plain words); a situation the tab gives no row for says why (Raining, Growing and Dying have none for the
 * high clouds: the page says they may change nothing there).
 */
export const SITUATION_NOTES: Readonly<Record<SheetType, Partial<Record<Situation | 'base', string>>>> = {
  cumulus: {
    base: 'Midday, fair: flat grey bases at one height, bright domed tops with cauliflower turrets, about as tall as wide. Today\'s look.',
    morning: 'First clouds as the ground warms, capped low: small, flat, wider than tall, crisp. Try Top at lower, Cloud size smaller (Column height and Base height are the types\' own, not in a sheet yet).',
    afternoon: 'Peak heating: the tallest, most turreted, hard bright tops. Try Carving more (Column height and Base height higher are the types\' own; Updraft is base-only).',
    evening: 'Thermals die; tops sink and flatten, edges fray and soften. Try Top at lower, Wispy edges more, Carving less, Thickness less.',
    humid: 'Moist air holds more water: taller, harder tops, darker undersides. Try Thickness more.',
    dry: 'Dry air eats the clouds as they form: small ragged clouds. Try Wispy edges more, Thickness less.',
    windy: "Torn ragged pieces leaning downwind, rows along the wind. Try Lean with the wind, Wispy edges more, Cloud size smaller (rows: Stretch along the layer's axis, set in the Base; no situation may change it).",
    afterRain: 'Behind a cold front: very crisp bright heaps with sharp outlines. Try Wispy edges less, Carving more.',
    raining: 'Not in the tab for cumulus (a raining heap is a storm cloud\'s row).',
    growing: 'A fresh thermal pushing up: a hard, bright, sharply outlined top. Try Wispy edges less (preview only: in play only a storm has an age, and a storm is cumulonimbus).',
    dying: 'The thermal gone, dry air eats the edges: soft, fibrous, see-through, holes. Try Wispy edges more, Thickness less (preview only: in play only a storm has an age).',
  },
  towering: {
    base: 'A building tower: two to three times taller than wide, stacked turrets, hard bright sides, a dark flat base. Today\'s look.',
    morning: 'Not in the tab: the time of day decides whether towers appear (Cover), not their shape.',
    afternoon: 'Not in the tab: the time of day decides whether towers appear (Cover), not their shape.',
    evening: 'Not in the tab: the time of day decides whether towers appear (Cover), not their shape.',
    humid: 'Not in the tab for towering cumulus.',
    dry: 'Not in the tab for towering cumulus.',
    windy: 'Wind stronger aloft tilts the tower: crisp upwind side, ragged downwind side, a sheared top. Try Lean with the wind, Wispy edges more.',
    afterRain: 'Not in the tab for towering cumulus.',
    raining: 'Not in the tab for towering cumulus.',
    growing: 'Turrets still rising fast: narrow, hard-edged, bulging, bright sunlit sides. Try Wispy edges less, Carving more (preview only: in play only a storm has an age, and a storm is cumulonimbus).',
    dying: 'The tower collapses into flattened lumps, its top softening and fibrous. Try Wispy edges more, Thickness less (preview only: in play only a storm has an age).',
  },
  cumulonimbus: {
    base: 'Mature, with anvil: a huge tower, dark flat base, the anvil flat and smooth on top with fibrous edges. Today\'s look.',
    morning: 'Not in the tab: a storm\'s life drives its look more than the clock.',
    afternoon: 'Not in the tab: a storm\'s life drives its look more than the clock.',
    evening: 'Not in the tab: a storm\'s life drives its look more than the clock.',
    humid: 'Not in the tab for cumulonimbus.',
    dry: 'Not in the tab for cumulonimbus.',
    windy: 'A long anvil streaming one way, a leaning tower, a crisp upwind face. Try Anvil reach downwind more, Lean with the wind.',
    afterRain: 'Not in the tab for cumulonimbus.',
    raining: 'Rain from the core: a dark heavy core, a lowered ragged base. Try Thickness more (Wet thickens already darkens a raining core).',
    growing: "Still rising, its top still water: a rounded hard cauliflower top, no anvil yet. Try Wispy edges less, Carving more (in play each storm's own: strongest at birth, gone as its top meets the ceiling, times its core; in the lab tick Live to see it on a storm).",
    dying: "The updraft fails: a soft, ragged, shrinking body. Try Wispy edges more, Thickness less (in play each storm's own: rising as it rains out, times its core, which fades over the same time, so at most about a fifth of the change shows; in the lab tick Live to see it on a storm).",
  },
  stratocumulus: {
    base: 'A lumpy deck: grey lumps with darker centres and brighter edges, flattish tops. Today\'s look.',
    morning: 'Tops cool through the night, so the deck thickens and closes by dawn. Try Thickness more, Carving less (Base height lower is the type\'s own).',
    afternoon: 'The sun stirs the deck: it thins and breaks into cells. Try Carving more, Thickness less.',
    evening: 'Fair cumulus spread out under the lid into a deck: flattened, soft-topped lumps merging. Try Top at lower, Wispy edges more.',
    humid: 'Not in the tab for stratocumulus.',
    dry: 'Not in the tab for stratocumulus.',
    windy: "Steady wind lines the cells up into long parallel rolls. Try Stretch along the layer's axis in the Base (no situation may change it: the rolls would race along the axis); here, Wispy edges or Carving.",
    afterRain: 'Not in the tab for stratocumulus.',
    raining: 'Drizzle from a thick deck: darker, thicker, a smoother base. Try Thickness more.',
    growing: 'Not in the tab for stratocumulus.',
    dying: 'Not in the tab for stratocumulus.',
  },
  stratus: {
    base: 'A low grey sheet, often lifted fog: one even sheet, the sun a pale disc through thin parts. Today\'s look.',
    morning: 'Fog lifts off the warming ground into a soft, featureless, very low sheet. Try Flat base more, Carving less (Base height lower is the type\'s own).',
    afternoon: 'Warming thins the sheet until it breaks into lumps. Try Thickness less, Carving more.',
    evening: 'Not in the tab for stratus.',
    humid: 'Not in the tab for stratus.',
    dry: 'Not in the tab for stratus.',
    windy: "Wind tears the sheet into ragged grey shreds. Try Wispy edges more (shreds drawn out: Stretch along the layer's axis, in the Base).",
    afterRain: 'Not in the tab for stratus.',
    raining: 'A thick sheet drizzles: thicker, darker, very even. Try Thickness more.',
    growing: 'Not in the tab for stratus.',
    dying: 'Not in the tab for stratus.',
  },
  nimbostratus: {
    base: 'Steady rain: a thick dark grey layer over everything, its base blurred by falling rain. Today\'s look.',
    morning: 'Not in the tab: rain and the front drive it, not the clock.',
    afternoon: 'Not in the tab: rain and the front drive it, not the clock.',
    evening: 'Not in the tab: rain and the front drive it, not the clock.',
    humid: 'Not in the tab for nimbostratus.',
    dry: 'Not in the tab for nimbostratus.',
    windy: 'Not in the tab for nimbostratus.',
    afterRain: 'The front moves on: a thinner deck, its base lifting and sharpening. Try Thickness less, Flat base less (Base height higher is the type\'s own).',
    raining: 'Raining hard: lower, darker, more ragged base, more scud. Try Thickness more, Wispy edges more.',
    growing: 'Not in the tab for nimbostratus.',
    dying: 'Not in the tab for nimbostratus.',
  },
  cirrus: {
    base: 'High ice cloud, drawn as one flat sheet of ice from seven pictures: wisps, straight fibres, hooks, knots and ripples while the sky is part clear, then packed wisps or a smooth veil as it fills. How much of the sky it covers is the weather\'s. Cirrocumulus and cirrostratus read this page too, and moving it moves no lower cloud. In the lab, under Presets, one button shows each shape by itself.',
    morning: 'No change for high cloud.',
    afternoon: 'No change for high cloud.',
    evening: 'No change for high cloud.',
    humid: 'No change for high cloud.',
    dry: 'No change for high cloud.',
    windy: 'No change for high cloud.',
    afterRain: 'No change for high cloud.',
  },
};

