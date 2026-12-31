// The quality slider's tiers (the GPU port's pass 1, wave 6; the design's section 9): one slider on the Graphics page's Picture
// and effects sub-tab that sets the costliest settings together, Low, Medium, High or Ultra, and reads Custom the moment any of
// them is moved on its own. Nothing is stored for the slider itself: which tier the settings hold is worked out from them each
// time it is asked (`tierOf`), as the volumetrics' preset is. Every row below is an existing setting, written through the page's
// own setter and applied as its own row applies it, behind the Effects switch's notice (`App.applyQualityTier`).
//
// **The table is the owner's to change** (the design's "starting values, yours to change"): one row a setting, one column a tier,
// each row with its reason. Each tier is held when the four views (Mos Eisley's street, Bestine's square, Kachirho, a Naboo forest)
// stay under both budgets (`TIER_BUDGET`) at p95: the owner's answer to the design's question 3. WebGPU's alone: the slider has no
// row on WebGL, where the game is the base commit's.
//
// **Everything that differs by quality stands in this one table and is read by the one function** (`tierStart`). Its first rows
// (`TIER_KEYS`) are settings of the Graphics page: they are written into the settings, and the slider's reading is worked out from them.
// The rest (`StartRows`) are where a slider of the debug menu, a player's own setting or a drawing's rule starts at each quality: nothing
// of them is written into the settings, and moving one never makes the quality read Custom. What a helper does with its rows, and what
// stands when a person has moved one by hand, is `qualityStarts.ts`.
//
// Pure: no three and no page, so a node test reads the very table the menu and the game read.

import type { Settings } from '../core/settings.ts';
import type { Knob } from './hudPage.ts';

/** The tiers, cheapest first, as the slider stands them left to right. */
export const TIER_NAMES = ['low', 'medium', 'high', 'ultra'] as const;
export type TierName = (typeof TIER_NAMES)[number];

/** The words the slider says for each tier, and for settings that are none of them. */
export const TIER_LABELS: Readonly<Record<TierName | 'custom', string>> = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra', custom: 'Custom' };

/** The tier a new player starts on: High (the owner's answer to the design's question 3). */
export const START_TIER: TierName = 'high';

/**
 * What every tier must hold, on the main thread and on the card alike: 60 frames a second at the 95th percentile (the owner's
 * answer to question 3), so a frame of 16.7 ms on each.
 */
export const TIER_BUDGET = { fps: 60, percentile: 95, mainMs: 1000 / 60, cardMs: 1000 / 60 } as const;

/** The settings the tiers set, in the table's order. */
export const TIER_KEYS = ['renderScale', 'smoothing', 'smoothingShare', 'shadowMapSize', 'shadowDistance', 'ssao', 'mobileCap', 'grassReach', 'floraTreeReach', 'hazeResolution'] as const;
export type TierKey = (typeof TIER_KEYS)[number];

/** One row: a value for each tier, Low to Ultra; `null` where a tier leaves the setting as it stands. */
type Row<T> = readonly [T | null, T | null, T | null, T | null];

/** What the rows past the settings' hold, by row: the helper it belongs to, then the number's own name there. */
export interface StartRows {
  'clouds.trace': number;
  'clouds.reach': number;
  'clouds.stormReach': number;
  'clouds.bakePeriod': number;
  'clouds.raisedSteps': number;
  'clouds.raisedStepsHorizon': number;
  'clouds.evenReach': number;
  'clouds.lightCone': number;
  'clouds.lightExtra': number;
  'clouds.liveSteps': number;
  'clouds.marchBands': number;
  'kept.dots': number;
  'kept.near': number;
  'give.on': number;
  'give.fps': number;
  'shafts.cols': number;
  'shafts.rows': number;
  'shafts.slices': number;
  'shafts.far': number;
  'shafts.looks': number;
  'shafts.thin': number;
  'shafts.long': number;
  'horizon.reach': number;
  'horizon.lod0': number;
  'horizon.fogCap': boolean;
  'landmarks.on': boolean;
  'bodies.air': 'scattered' | 'painted';
  'bodies.airSteps': number;
  'bodies.airShareMost': number;
  'looks.share': number;
  'looks.every': number;
  'looks.air': 'own' | 'painted';
  'looks.airSteps': 'low' | 'medium' | 'high';
  'looks.gas': 'low' | 'medium';
  'nebula.form': 'sheets' | 'volumes';
  'nebula.steps': 'low' | 'medium';
}
export type StartKey = keyof StartRows;

/**
 * The table, a row a thing that differs by quality, Low, Medium, High and Ultra across (the design's starting values; the owner's to
 * change).
 */
export const TIER_TABLE: { readonly [K in TierKey]: Row<Settings[K]> } & { readonly [K in StartKey]: readonly [StartRows[K], StartRows[K], StartRows[K], StartRows[K]] } = {
  // The resolution over the screen's, the biggest lever there is: never above the screen's own (`renderScaleFor`), so on a screen
  // of one pixel a point every tier draws at 1 and the tiers differ by the rest; 2 is the M2 Max's today.
  renderScale: [1, 1, 1.5, 2],
  // The edge smoothing (WebGPU's, `src/core/gpu/taa/`): Upscaled (2) for the two cheaper tiers, drawing the scene at a share of the
  // screen and filling it out over frames; Full (1) for the two dearer, drawing at the screen's own size.
  smoothing: [2, 2, 1, 1],
  // Upscaled's share of the screen's width and height: 0.6 for Low (36% of the pixels drawn), 0.7 for Medium (the design's "about
  // 70%", 49%). Full draws at the screen's size, so the two dearer tiers leave the share as it stands.
  smoothingShare: [0.6, 0.7, null, null],
  // Each sun cascade's map edge: 1024 is cheap, 4096 crisp at four times 2048's memory.
  shadowMapSize: [1024, 2048, 2048, 4096],
  // How far the sun's shadows reach, metres: 320 is the game's default and High's.
  shadowDistance: [120, 200, 320, 400],
  // The ambient occlusion, off for Low alone: its pass is the chain's dearest at full resolution.
  ssao: [false, true, true, true],
  // How many creatures and NPCs the spawner may have out at once (the people cap): 40 is the game's default and High's.
  mobileCap: [24, 32, 40, 60],
  // The grass's reach over the world's own (0.6x, 0.8x, 1x, 1.25x): the design's "grass and trees reach".
  grassReach: [0.6, 0.8, 1, 1.25],
  // The trees' reach, as the Tree distance row takes it, in metres, 0 as far as the ground goes (the default and High's): the trees
  // stand as far as the ground's detailed window, six chunks of 64 m a side of the chunk you stand on (about 416 m to its edge),
  // so the design's 0.6x and 0.8x of that are the row's own 256 m and 320 m; past it the far tree cards stand in. No reach is
  // further than the ground, so Ultra's 1.25x is the ground's own as High's is (the grass's 1.25x is Ultra's own).
  floraTreeReach: [256, 320, 0, 0],
  // Our sky's haze (the GPU port's pass 2, wave 1, `src/sky/air/airHaze.ts`): its terms at half size for Low, a pixel from Medium
  // (the design's 2.2). WebGPU's alone, as the smoothing is.
  hazeResolution: [0.5, 1, 1, 1],

  // ---- The clouds (`cloudTune.ts`' `CLOUD_TUNE`, by the same names): fewer rays, fewer steps and a shorter reach below High.
  // The clouds' picture as a share of the display each way, a sixteenth of it drawn a frame.
  'clouds.trace': [0.72, 0.84, 1, 1],
  // How far the flat and high clouds are drawn, metres, and how far the storms are: the far fade comes sooner below High.
  'clouds.reach': [30_000, 40_000, 50_000, 50_000],
  'clouds.stormReach': [50_000, 64_000, 80_000, 80_000],
  // The light inside the clouds is worked out whole every this many seconds: the later the longer a shade lags behind its cloud.
  'clouds.bakePeriod': [2, 2, 1, 0.5],
  // The most steps along a ray, overhead and toward the horizon, and the metres of cloud they are spread evenly over: past those the steps
  // grow with distance. Fewer steps are longer ones, whose grain shows at a near cloud's soft edges; fewer metres let the growing steps in
  // nearer, whose grain moves, so the metres are one number for all. Ultra's three are the fine clouds', which the player's "Fine clouds"
  // gives at any quality (`qualityStarts.ts`).
  'clouds.raisedSteps': [112, 160, 192, 256],
  'clouds.raisedStepsHorizon': [128, 192, 192, 256],
  'clouds.evenReach': [12_000, 12_000, 12_000, 12_000],
  // The light's reads at a lit sample (a program each count), Ultra's one more, and the steps still taken live beside the baked light.
  'clouds.lightCone': [3, 4, 6, 6],
  'clouds.lightExtra': [0, 0, 0, 1],
  'clouds.liveSteps': [1, 2, 3, 3],
  // The pieces a very slow frame's clouds are drawn in, so that the card does not give up: Ultra's alone.
  'clouds.marchBands': [1, 1, 1, 4],

  // ---- The pictures kept of the far clouds (`cloudKept.ts`' `KEPT_TUNE`), where a distance is set to walk the clouds to: their dots a degree,
  // which are the card's memory they take while they stand, 202 MB at 17 and half of that at Low's 12, whose clouds are drawn softer already.
  'kept.dots': [12, 17, 17, 17],
  // And of the near ones, which are made only where they can be asked for: 150 MB for a fair sky's at 12, 60 for a rain's, and under half of either at Low's 8.
  'kept.near': [8, 12, 12, 12],

  // ---- The clouds giving way (`cloudDyn.ts`' `DYN_TUNE`): on everywhere, 1 on and 0 off; and the frames a second they make room for,
  // 60 for everyone, the owner's aim for every computer. 30, which keeps the clouds sharp until the game is truly behind, is one press
  // away on the Graphics page.
  'give.on': [1, 1, 1, 1],
  'give.fps': [60, 60, 60, 60],

  // ---- The light shafts near you (`airShafts.ts`' `SHAFTS`): the haze's near cells, none at Low. Columns and rows over the screen, slices as
  // far as the sun's shadow maps reach and slices from there on, and the looks a cell takes at the maps: with fewer looks the
  // shafts move about as the head turns under leaves, sooner than with fewer cells. The thin rays put both right, for they look at every dot
  // of the maps: with them 16 looks hold three times as still as 24 do without, and cells a quarter wider look the same and hold as still, so
  // High, which has them, takes few more than Medium. And behind hills 40 far slices with the long rays over them look as 64 do.
  'shafts.cols': [0, 128, 128, 160],
  'shafts.rows': [0, 72, 72, 90],
  'shafts.slices': [0, 24, 28, 40],
  'shafts.far': [0, 32, 40, 64],
  'shafts.looks': [0, 16, 16, 32],
  // The thin rays between leaves (`thinRays.ts`), in ways along each of the 512 lines round the sun, and the long ones of hills and cliffs
  // (`longRays.ts`), in lines round it: none, none of them. With fewer ways a thin ray's edge is wider, with fewer lines a crest's is.
  'shafts.thin': [0, 0, 96, 128],
  'shafts.long': [0, 384, 512, 768],

  // ---- The land to the horizon (`horizonMath.ts`' `HORIZON_TUNE`): twice as far from High, with a wider finest ring, and not stopped
  // where the planet's fog would hide it, so far hills stay in a thin haze.
  'horizon.reach': [8000, 8000, 16_000, 16_000],
  'horizon.lod0': [1400, 1400, 4000, 4000],
  'horizon.fogCap': [true, true, false, false],

  // ---- Big buildings kept far off by their size (`landmarkMath.ts`): on at High and at Ultra by the owner's word (2026-12-27), who was
  // told their price: over Naboo they hold 250 to 1,080 MB more of the card's memory. Low and Medium leave them out for it.
  'landmarks.on': [false, false, true, true],

  // ---- The moons and planets in the sky (`bodyTier.ts`): the form their air is drawn in, the steps through it, and the largest share of
  // the screen a body's air is still marched at (past it, painted).
  'bodies.air': ['painted', 'scattered', 'scattered', 'scattered'],
  'bodies.airSteps': [8, 8, 12, 16],
  'bodies.airShareMost': [Infinity, 0.25, Infinity, Infinity],
  // Those wearing a look of ours (`lookBodyMath.ts`): the share of the largest picture they may take, how often a moving one is drawn
  // again (every so many frames), whether its own air or a painted one is drawn, that air's steps, and the steps through a look's gas (never
  // over Medium: at High its steps take 13 to 47 ms of a frame).
  'looks.share': [0.25, 0.5, 1, 1],
  'looks.every': [4, 2, 1, 1],
  'looks.air': ['painted', 'own', 'own', 'own'],
  'looks.airSteps': ['low', 'low', 'medium', 'high'],
  'looks.gas': ['low', 'low', 'medium', 'medium'],
  // The nebulae (`nebulaForm.ts`), where the Nebulae row says "by quality": flat sheets, or true volumes, and a volume's steps.
  'nebula.form': ['sheets', 'sheets', 'volumes', 'volumes'],
  'nebula.steps': ['low', 'low', 'medium', 'medium'],
};

/** What the table holds at a tier: the one way it is read. Null where a tier leaves a setting as it stands. */
export function tierStart<K extends StartKey>(key: K, tier: TierName): StartRows[K];
export function tierStart<K extends TierKey>(key: K, tier: TierName): Settings[K] | null;
export function tierStart(key: StartKey | TierKey, tier: TierName): unknown {
  return TIER_TABLE[key][TIER_NAMES.indexOf(tier)];
}

/** One helper's rows of the table, by the helper's own name for each number: what it stands beside its record (`QualityStarts`). */
export type StartRowsOf<H extends string> = { readonly [K in StartKey as K extends `${H}.${infer N}` ? N : never]: K };
export function startRowsOf<H extends string>(helper: H): StartRowsOf<H> {
  const at = `${helper}.`;
  return Object.fromEntries(Object.keys(TIER_TABLE).filter((k) => k.startsWith(at)).map((k) => [k.slice(at.length), k])) as StartRowsOf<H>;
}

/** The screen's own device pixels a CSS pixel, as the render scale's default reads it (1 in node). */
export function screenScale(): number {
  const dpr = typeof window !== 'undefined' ? Number(window.devicePixelRatio) : 1;
  return Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
}

/** A tier's render scale on a screen of `dpr` device pixels a CSS pixel: the tier's, never above the screen's own. */
export function renderScaleFor(tier: TierName, dpr: number): number {
  return Math.min(tierStart('renderScale', tier) as number, dpr > 0 ? dpr : 1);
}

/** Every setting a tier sets, on this screen: the render scale held to the screen's own; a setting the tier leaves out is absent. */
export function tierValues(tier: TierName, dpr: number): Partial<Pick<Settings, TierKey>> {
  const out: Record<string, unknown> = {};
  for (const k of TIER_KEYS) {
    const v = tierStart(k, tier);
    if (v === null) continue;
    out[k] = k === 'renderScale' ? renderScaleFor(tier, dpr) : v;
  }
  return out as Partial<Pick<Settings, TierKey>>;
}

/** Two of a setting's values alike: numbers to a millionth (the render scale is the screen's, worked), anything else exactly. */
function same(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-6;
  return a === b;
}

/** How many of a tier's settings the settings hold as it sets them, and how many it sets. */
function matches(s: Pick<Settings, TierKey>, tier: TierName, dpr: number): { held: number; of: number } {
  const want = tierValues(tier, dpr) as Record<string, unknown>;
  let held = 0;
  let of = 0;
  for (const k of TIER_KEYS) {
    if (!(k in want)) continue;
    of++;
    if (same(s[k], want[k])) held++;
  }
  return { held, of };
}

/** The tier the settings hold on this screen, or 'custom' where they are none of them. */
export function tierOf(s: Pick<Settings, TierKey>, dpr: number): TierName | 'custom' {
  for (const t of TIER_NAMES) {
    const m = matches(s, t, dpr);
    if (m.held === m.of) return t;
  }
  return 'custom';
}

/** The tier the slider's thumb stands at: the one the settings hold, or under Custom the one they hold most of (the cheaper on a tie). */
export function tierNearest(s: Pick<Settings, TierKey>, dpr: number): TierName {
  let best: TierName = START_TIER;
  let most = -1;
  for (const t of TIER_NAMES) {
    const m = matches(s, t, dpr);
    if (m.held > most) {
      most = m.held;
      best = t;
    }
  }
  return best;
}

/**
 * Whether this browser's settings are a fresh profile's: none saved. Wave 6's fixer asked for no character made as well, so a
 * player at two device pixels a point who had made a character and never moved a setting kept the screen's 2; step 6b (his answer of
 * 4 December to the Retina question, "sure") takes the tier's render scale for every profile with no settings saved, characters or
 * none (his Mac, and the bench's profile, which makes a character before the world). A profile that saved a setting keeps every one as
 * it was read, the render scale at its default included: what a player chose stands. "Saved" counts a save that put every setting back
 * to its default (step 6b's check: `settings.ts`' mark, so a Retina player who chose the screen's own 2 keeps it; before the mark such a
 * player, settings and all removed, was started on 1.5 again at every load). `characters` is kept for the call's shape.
 */
export function isNewPlayer(settingsSaved: boolean, _characters: number): boolean {
  return !settingsSaved;
}

/**
 * A new player starts on High (the owner's answer to question 3; the brief's "new players start on High"): at load, on WebGPU,
 * where `fresh` (`isNewPlayer`), every setting of the start tier that stands at the game's default (`defaults`) takes the start
 * tier's value for this screen, and where that moved anything the settings are saved (`save`), so the tier outlasts the first
 * character made, after which the player is no longer new. A player who is not new keeps every setting as it was read (wave 6's
 * review: a player at two device pixels a point with the render scale at its default was dropped to 1.5 unasked). Only the render
 * scale differs today, and only on a screen of more than 1.5 device pixels a point, whose default is the screen's own up to 2 and
 * High's 1.5. Answers the settings it was handed.
 */
export function startOnTier<S extends Pick<Settings, TierKey>>(s: S, defaults: Pick<Settings, TierKey>, dpr: number, fresh: boolean, save: ((s: S) => void) | null): S {
  if (!fresh) return s;
  const want = tierValues(START_TIER, dpr) as Record<string, unknown>;
  let moved = false;
  for (const k of TIER_KEYS) {
    if (!(k in want) || !same(s[k], defaults[k]) || same(s[k], want[k])) continue;
    (s as unknown as Record<string, unknown>)[k] = want[k];
    moved = true;
  }
  if (moved && save !== null) save(s);
  return s;
}

/**
 * How much a value of one of the tiers' settings asks of the machine, to compare two values of the same setting (more asks more): the
 * value itself, but a switch (on asks more), the edge smoothing (Upscaled, 2, the least, then off, 0, then Full, 1) and the trees'
 * reach (0, as far as the ground goes, the most). NaN for a value it cannot place. Pure.
 */
export function tierCostOf(k: TierKey, v: unknown): number {
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v !== 'number' || !(v === v)) return NaN;
  if (k === 'smoothing') return v === 2 ? 0 : v === 0 ? 1 : v === 1 ? 2 : NaN;
  if (k === 'floraTreeReach') return v > 0 ? v : Infinity;
  return v;
}

/**
 * Step 6b's lost device, "Reload at <the tier under it>" (`deviceLost.ts`, `App.keepLostLower`): the tier `lower`'s settings for this
 * screen written into `s` wherever they ask less of the machine than what stands, and nowhere what stands already asks less (step 6b's
 * check: a render scale the player had lowered under High's would have been raised by High's whole row). From a tier's own row it writes
 * the lower tier's whole. Answers the keys it moved. Pure.
 */
export function lowerTierInto(s: Pick<Settings, TierKey>, lower: TierName, dpr: number): TierKey[] {
  const want = tierValues(lower, dpr) as Record<string, unknown>;
  const moved: TierKey[] = [];
  for (const k of TIER_KEYS) {
    if (!(k in want) || same(s[k], want[k])) continue;
    if (tierCostOf(k, s[k]) < tierCostOf(k, want[k])) continue;
    (s as unknown as Record<string, unknown>)[k] = want[k];
    moved.push(k);
  }
  return moved;
}

/**
 * The slider's row on Picture and effects (`menu.ts` draws a preset with `slider` as a slider of its sets): its key is the edge
 * smoothing's, WebGPU's own row, so the game leaves it off the page on WebGL as it leaves that row (`App.volKnobState`'s hide);
 * the sets' values are this screen's, read when they are asked.
 */
export const QUALITY_KNOB: Knob = {
  key: 'smoothing',
  label: 'Quality',
  hint: 'How fine the picture is and how much of the world is drawn, for a weaker machine at Low up to a strong one at Ultra. The clouds and the far land follow it until you set them yourself. Move one of the settings it sets (the render scale, the smoothing, the shadows, the ambient occlusion, the creatures, the grass and the trees) and this reads Custom.',
  kind: 'preset',
  slider: true,
  presets: TIER_NAMES.map((name) => ({
    name,
    label: TIER_LABELS[name],
    get values() {
      return tierValues(name, screenScale());
    },
  })),
  presetOf: (s: Settings) => tierOf(s, screenScale()),
  otherLabel: TIER_LABELS.custom,
};
