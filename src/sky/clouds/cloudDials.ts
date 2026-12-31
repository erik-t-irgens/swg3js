// The clouds' sliders: every number of `CLOUD_TUNE` (`cloudTune.ts`), `CLOUD_LOOK` (`cloudShape.ts`) and the clouds' other tunes as a dial,
// each set through the helper's own setter (`tuneMarch`, `tuneLook`), its key the helper's argument path (`clouds({ tune: { march: { trace }
// } })`), so a slider moved copies out as the line that keeps it. Feel is the owner's: these are theirs to move. Pure.
//
// The lab and the debug menu draw ONE list (`cloudDialGroups`): the same names, notes, ranges and shelves in both, the scale and each
// type's sheets by situation included, so the two can never drift. The menu adds one group at the end, Advanced, for what the game reads and
// the lab does not show (the stack and its layers, the map's tune, the ships' ceiling: `cloudRun.ts`' `cloudDialSet`).
//
// **A slider's row** holds its name, its note and its heading (`CloudPlace`), in the one table of its family. The name is plain words (the
// key stays the console's). The note is what one SEES when the slider goes up, in one to three short sentences, and nothing else: its start
// is added where the note is shown (`dialShelves.ts`' `noteWords`), and why it starts there is a comment beside the number itself. The heading
// says where it is shown (`cloudShelves.ts`); the order on the screen is that file's too, never the order here.

import type { Dial, DialGroup, NumberDial } from '../../ui/dials.ts';
import type { CloudPlace } from './cloudShelves.ts';
import { joinChoice, joinNumber } from '../../ui/qualityStarts.ts';
import { CLOUD_STARTS, CLOUD_TUNE, CLOUD_TUNE_RANGE, ON_OFF, REACH_READ, SWITCH_KEYS, horizonFadeOf, tuneMarch } from './cloudTune.ts';
import { CLOUD_MAP_TUNE } from './cloudMap.ts';
import { CLOUD_SHADOW_RANGE, CLOUD_SHADOW_TUNE, tuneShadow } from './cloudSun.ts';
import { DYN_TUNE, DYN_TUNE_RANGE, GIVE_STARTS, tuneDyn } from './cloudDyn.ts';
import { CLOUD_LOOK, CLOUD_LOOK_RANGE, SHAPE_NUM, tuneLook } from './cloudShape.ts';
import { CLOUD_TYPES, CLOUD_TYPE_WORDS, type CloudTypeId } from './cloudLayers.ts';
import { PROFILE_LOOK, PROFILE_LOOK_RANGE, tuneProfile } from './cloudProfile.ts';
import { GLOW_RANGE, GLOW_TUNE, tuneGlow, type GlowDial } from './cloudGlow.ts';
import { FLASH_RANGE, FLASH_TUNE, type FlashDial } from './cloudFlash.ts';
import { RECIPE_RANGE, RECIPE_START, RECIPE_TUNE, type RecipeDial } from './cloudRecipe.ts';
// The situations' strength dials, and each type's sheets by situation.
import {
  SHEET_KEYS,
  SHEET_KEY_NOTES,
  SHEET_KEY_WORDS,
  PAGE_OF_TYPE,
  SHEET_PAGE_KEYS,
  SHEET_SLOW_KEYS,
  SHEET_STORM,
  SHEET_STRENGTH,
  SHEET_TUNE,
  SHEET_TUNE_RANGE,
  SHEET_TYPES,
  SHEETS,
  SITUATIONS,
  SITUATION_NOTES,
  SITUATION_WORDS,
  SIT_RAINING,
  SK,
  baseOf,
  changeHeld,
  changeOf,
  clearSheetBase,
  clearSheetChange,
  isStormAnvilKey,
  setSheetBase,
  setSheetChange,
  sharedOf,
  sheetRangeOf,
  situationTakes,
  type SheetKey,
  type SheetTuneKey,
  type SheetType,
  type Situation,
} from './cloudSheets.ts';
import { CLOUD_SCALE, CLOUD_SCALE_RANGE } from './cloudScale.ts';
import { STORM_STAND, STORM_WORN } from './cloudStormTable.ts';
import { STORM_CEILING_RANGE, STORM_RANGE, STORM_TUNE, STORM_WORLD, stormPartMinutes, type StormDial } from './cloudStorm.ts';
import { HERO_RANGE, HERO_SKIN, HERO_TUNE, PIECE_WORDS, type HeroDial } from './cloudHero.ts';
import { BIG_WORLD } from './cloudHeroWeather.ts';
import { KEPT_NEAR_SHEET, KEPT_RANGE, KEPT_SHOWS, KEPT_STARTS, KEPT_TUNE, KEPT_VIEW, type KeptDial } from './cloudKept.ts';

/** A slider's step from its range: whole numbers over a hundred, halves over ten, hundredths below, thousandths under one. */
function stepOf(min: number, max: number): number {
  const span = max - min;
  return span > 10000 ? 100 : span > 100 ? 1 : span > 10 ? 0.5 : span > 1 ? 0.01 : 0.001;
}

/** A slider's row: its name, its note and its heading. */
type DialRow = readonly [label: string, note: string, place: CloudPlace];

const needsBake = (): string | null => (CLOUD_TUNE.lightBake > 0.5 ? null : 'needs Light bake on');
const needsNoBake = (): string | null => (CLOUD_TUNE.lightBake > 0.5 ? 'does nothing while Light bake is on' : null);
const needsHistory = (): string | null => (CLOUD_TUNE.reuse > 0 ? null : 'needs Fill-in over frames above 0');
/** (The start offset is a switch to the march: on past one half.) */
const needsStartOffset = (): string | null => (CLOUD_TUNE.jitter > 0.5 ? null : 'needs Start offset by the frame above 0.5');
const needsOffset = (): string | null => needsStartOffset() ?? (CLOUD_TUNE.startShare > 0 ? null : 'needs Sample offset into its step above 0');
const needsGiving = (): string | null => (DYN_TUNE.on > 0.5 ? null : 'needs Clouds give way under load on');
const needsHeaps = (): string | null => (RECIPE_TUNE.heapsDraw > 0 ? null : 'needs Heaps draw the edge above 0');
export const needsStorms = (): string | null => (STORM_TUNE.on > 0.5 ? null : 'needs Storms on');
const needsNoStorms = (): string | null => (STORM_TUNE.on > 0.5 ? 'does nothing while Storms is on' : null);
const needsGlow = (): string | null => (PROFILE_LOOK.glow > 0 ? null : 'needs Glow by depth above 0');
const needsWhite = (): string | null => (CLOUD_LOOK.sunNeutral > 0 ? null : 'needs Sunlight toward white above 0');
const needsSkyFall = (): string | null => (PROFILE_LOOK.ambientDepth > 0 ? null : 'needs Sky light falls with depth above 0');
const needsWeather = (): string | null => (CLOUD_MAP_TUNE.weatherAmp > 0 ? null : 'needs Weather field reach above 0');
/** (The bends of the layout: their size, their height and each type's own stretch of them.) */
export const needsWarp = (): string | null => (CLOUD_LOOK.warp > 0 ? null : "needs Map read's warp above 0");
const needsFlow = (): string | null => (RECIPE_TUNE.warp > 0 ? null : 'needs Outline flow above 0');
/** An hour's or a weather's sliders: no type holds a change for any of these situations (with `slow`, none of a size, a swirl or the lean). */
const needsChange = (sits: readonly Situation[], slow = false) => (): string | null => {
  for (let t = 0; t < SHEET_TYPES.length; t++) for (const key of SHEET_KEYS) if (!slow || SHEET_SLOW_KEYS.includes(key)) for (const x of sits) if (changeHeld(t, SITUATIONS.indexOf(x), SK[key])) return null;
  return slow ? 'needs a size, a swirl or a lean changed on a Humid, Dry or Windy page' : `needs a change on a type's ${sits.map((x) => SITUATION_WORDS[x]).join(' or ')} page`;
};
/** What a page for an hour or a weather waits for, while it is not here. */
const SITUATION_WAITS: Readonly<Record<Situation, string>> = {
  morning: 'needs the morning',
  afternoon: 'needs the afternoon',
  evening: 'needs the evening',
  humid: 'needs damper air',
  dry: 'needs drier air',
  windy: 'needs a stronger wind up high',
  afterRain: 'needs rain that has just gone',
  raining: "needs rain in the lab's preview",
  growing: "needs a growing cloud in the lab's preview",
  dying: "needs a dying cloud in the lab's preview",
};
/**
 * Why a page for an hour or a weather moves nothing just now: its strength is nought (`SHEET_STRENGTH`, the slow one for the sizes, the
 * swirl and the lean, as the drawing reads them). In play rain, growing and dying are a place's own, which no one number tells: rain says
 * nothing here, and only a storm has an age, so no other type's Growing and Dying are ever drawn.
 */
const needsSituation = (t: number, s: number, slow: boolean) => (): string | null => {
  const S = SHEET_STRENGTH;
  const live = S.live[0] > 0.5;
  if (live && s === SIT_RAINING) return null;
  if (live && s > SIT_RAINING) return t === SHEET_STORM ? needsStorms() : "needs the cloud lab: in play only a storm grows and dies";
  const now = !live ? S.preview : slow ? S.liveSlow : S.liveNow;
  return now[s] > 0 ? null : SITUATION_WAITS[SITUATIONS[s]];
};
/** The sharpest the light round the sun gets at a droplet size (`dropletFitInto`'s spike before it is held to `spikeMost`). */
const spikeOf = (um: number): number => Math.exp(-0.0990567 / (um - 1.67154));
/** The most of a cloud the far fade takes at any distance, a share (`horizonFadeOf` at the horizon itself). */
const fadeMost = (): number => 1 - horizonFadeOf(SHAPE_NUM, 0, CLOUD_TUNE.fadeElev);

/**
 * Why a slider moves nothing just now, by its key: a few words, or null while it does something. Read when its row is drawn, never in a
 * frame. A slider that is nought is no reason to hide it: it stays in its row and says this.
 */
const IDLE: Readonly<Record<string, () => string | null>> = {
  'tune.march.nearStep': () => {
    const at = CLOUD_TUNE.grow * CLOUD_TUNE.evenReach;
    return CLOUD_TUNE.nearStep > at ? null : `needs to stand over ${Math.round(at)} m, the step taken there already`;
  },
  // (Which of the two distances the clouds of this sky go by is the march's own word, `REACH_READ`.)
  'tune.march.reach': () => (REACH_READ.plain ? null : 'needs a flat layer with no heaps or storms in it, and this sky has none'),
  'tune.march.stormReach': () => (REACH_READ.storm ? null : 'needs a layer with heaps or storms in it, and this sky has none'),
  'tune.march.towerReach': () => (CLOUD_MAP_TUNE.towerGain > 0 && CLOUD_MAP_TUNE.towerShare > 0 ? null : 'needs Towers stand taller and Cloud under tower spots above 0'),
  // (Less than a hundredth of a cloud, at the horizon itself, is a fade nobody sees.)
  'tune.march.fadeBase': () => (fadeMost() < 0.01 ? 'needs Far fade strength lower: as it stands no cloud fades' : null),
  'tune.march.startShare': needsStartOffset,
  'tune.march.tileShift': needsOffset,
  'tune.march.steadyNear': needsOffset,
  // (Every other slider of the history's heading needs the history: `dialMarks`.)
  'tune.march.reuse': () => null,
  'tune.march.reactive': () => (CLOUD_TUNE.reuse > 0 ? 'does nothing while Fill-in over frames is above 0' : null),
  'tune.march.lightCone': needsNoBake,
  'tune.march.lightExtra': needsNoBake,
  ...Object.fromEntries(['liveSteps', 'bakePeriod', 'bakeFirstSweeps', 'longShadows', 'longReach', 'openness'].map((k) => [`tune.march.${k}`, needsBake])),
  'tune.march.longDiffuse': () => needsBake() ?? (CLOUD_TUNE.longShadows > 0 ? null : 'needs On lower clouds above 0'),
  'tune.march.deckSky': () => needsBake() ?? (CLOUD_TUNE.openness > 0 ? null : 'needs Sky light under higher clouds above 0'),
  'tune.shadow.strength': needsBake,
  'tune.look.spikeMost': () => {
    const at = spikeOf(CLOUD_LOOK.droplet);
    return CLOUD_LOOK.spikeMost < at ? null : `needs to stand under ${at.toFixed(3)}, as sharp as drops of this size get`;
  },
  'tune.look.shapeTile': needsWarp,
  'tune.look.tallness': needsWarp,
  'tune.look.neutralFrom': needsWhite,
  'tune.look.neutralTo': needsWhite,
  'tune.look.rimSharp': () => (CLOUD_LOOK.rim > 0 || CLOUD_LOOK.rimLow > 0 ? null : 'needs Silver rim share above 0'),
  'tune.profile.ambientPower': needsSkyFall,
  'tune.profile.ambientLeast': needsSkyFall,
  'tune.profile.glowPower': needsGlow,
  'tune.profile.glowBase': needsGlow,
  'tune.profile.relaxAway': needsGlow,
  'tune.profile.relaxToward': needsGlow,
  'tune.recipe.warpTile': needsFlow,
  'tune.recipe.warpSlide': needsFlow,
  ...Object.fromEntries((Object.keys(DYN_TUNE) as (keyof typeof DYN_TUNE)[]).filter((k) => k !== 'on' && !k.startsWith('band')).map((k) => [`tune.give.${k}`, needsGiving])),
  // (Heaps between storms are laid with Storms off too.)
  ...Object.fromEntries(['ceiling', ...Object.keys(STORM_TUNE).filter((k) => k !== 'on' && k !== 'heaps')].map((k) => [`tune.storms.${k}`, needsStorms])),
  // (Whether the weather brings a big storm, and how often, count with none in the sky.)
  'tune.hero.weather': needsStorms,
  'tune.hero.chance': () => needsStorms() ?? (HERO_TUNE.weather > 0.5 ? null : 'needs Big storms on'),
  'tune.storms.ringOut': () => needsStorms() ?? (STORM_TUNE.ring > 0 ? null : 'needs Cumulus round a storm above 0'),
  ...Object.fromEntries(['cellLife', 'heapCells', 'peakJitter', 'peakFall', 'heapRough', 'heapEdge', 'edgeMin', 'edgeSpan', 'rainCore', 'rainTower'].map((k) => [`tune.map.${k}`, needsHeaps])),
  'tune.map.groupK': () => (RECIPE_TUNE.heapsDraw > 0 || RECIPE_TUNE.groupsGather > 0 ? null : 'needs Groups gather the cover above 0'),
  ...Object.fromEntries(['weatherScale', 'wetNarrow', 'weatherTower', 'holdMean'].map((k) => [`tune.map.${k}`, needsWeather])),
  ...Object.fromEntries((['morning', 'afternoon', 'evening'] as const).flatMap((x) => [`${x}At`, `${x}Width`].map((k) => [`tune.situations.${k}`, needsChange([x])]))),
  'tune.situations.moistPerLevel': needsChange(['humid', 'dry']),
  'tune.situations.moistAt': needsChange(['humid', 'dry']),
  'tune.situations.windFloor': needsChange(['windy']),
  'tune.situations.windFull': needsChange(['windy']),
  'tune.situations.afterSpan': needsChange(['afterRain']),
  'tune.situations.rainFrom': needsChange(['raining']),
  'tune.situations.rainFull': needsChange(['raining']),
  'tune.situations.sizeEase': needsChange(['humid', 'dry', 'windy'], true),
  'tune.map.holdEnds': () => needsWeather() ?? (CLOUD_MAP_TUNE.holdMean > 0 ? null : "needs Hold each deck's mean cover above 0"),
};

/** The big storm's sliders: none stands in the sky (worn by a storm the weather brought, or stood by hand). */
const needsBigStorm = (): string | null => (STORM_WORN[0] > 0.5 || (STORM_STAND[0] > 0.5 && STORM_STAND[7] > 0.5) ? null : 'needs a storm of this kind in the sky');

/** What a whole heading needs before any slider of it moves anything, but for the ones with a reason of their own above. */
const PLACE_IDLE: Readonly<Partial<Record<CloudPlace, () => string | null>>> = { history: needsHistory, bigStorm: needsBigStorm };

/** What a slider's row carries beside its name and note: its heading, and why it may move nothing just now. */
export function dialMarks(key: string, place: CloudPlace): { place: CloudPlace; idle?: () => string | null } {
  const idle = Object.hasOwn(IDLE, key) ? IDLE[key] : PLACE_IDLE[place];
  return { place, ...(idle ? { idle } : {}) };
}

/** The march's sliders (`clouds({ tune: { march: { trace } } })`). */
const MARCH_WORDS: Record<keyof typeof CLOUD_TUNE, DialRow> = {
  trace: ['Trace size', 'How sharp the clouds are drawn. Lower is softer and cheaper; 1 is as sharp as the screen.', 'sharp'],
  rayBudget: ['Most rays a frame', 'The most cloud that is drawn in a frame. On a very large screen a lower number makes the clouds softer.', 'steps'],
  reach: ['Flat and high clouds reach', 'How far off a flat layer is still drawn, one with no heaps or storms in it. Heaps and storms go by Heaps and storms reach, and the high ice cloud has no end.', 'far'],
  lightReach: ['Light march reach', 'How far toward the sun a cloud looks for what shades it. Higher darkens the backs of big clouds more.', 'depth'],
  minTransmittance: ['A ray ends at this little light', 'How soon a thick cloud counts as solid. Higher is cheaper, and hides the sky behind thin cloud.', 'sharp'],
  jitter: ['Start offset by the frame', "Breaks the clouds' even slices into fine grain. Any number above 0.5 is on; from there down it is off, and the slices show as lines.", 'steps'],
  evenReach: ['Even steps over', 'How far off clouds are cut into even steps. Higher carries them farther out and spreads them thinner near you.', 'sharp'],
  grow: ['Far step, share of distance', 'How coarse clouds get with distance. Higher is cheaper, and far clouds lose detail.', 'sharp'],
  nearStep: ['Shortest far step', 'The finest step far clouds are cut into. Higher is coarser where the even steps end.', 'steps'],
  farStep: ['Longest far step', 'The coarsest step far clouds are cut into. Higher is cheaper, and thin far layers may be stepped over.', 'sharp'],
  farSteps: ['Most far steps', 'How many steps far clouds may take. Higher is finer far off; lower is cheaper.', 'sharp'],
  stepGrowth: ['Far step grows at most', 'How quickly the steps lengthen where the even ones end. Higher is cheaper; too high shows a seam.', 'steps'],
  startShare: ['Sample offset into its step', 'How far each pixel is shifted within its step. 1 is fine grain; 0 shows the steps as lines.', 'steps'],
  tileShift: ['Offset differs per tile', 'How differently each small block of pixels is shifted. 1 spreads the grain evenly; 0 lets the whole picture beat together.', 'steps'],
  steadyNear: ['Steady samples within', 'How far round you cloud stands still with no grain. Higher keeps more of it steady, its step lines showing.', 'steps'],
  fadeElev: ['Far fade strength', 'How solid far, low clouds stay. Higher keeps them solid toward the horizon; lower lets them fade into the sky.', 'far'],
  fadeBase: ['Far fade as for clouds this high', 'How far off low clouds begin to fade into the sky toward the horizon. Higher keeps them whole for longer.', 'steps'],
  seeBand: ['See-through band', 'How gently smoke, glass, bolts and waterfalls pass into a cloud. Higher is a slow fade; lower is a sharp edge.', 'sharp'],
  freshWind: ['New ray kept at full wind', 'How much of each new picture a cloud takes in a strong wind. Higher keeps up with it better and shows more grain.', 'history'],
  freshFar: ['New ray kept far off, at most', 'How much of each new picture far clouds take. Higher keeps up with change better and shows more grain.', 'history'],
  nearFogFresh: ['New ray kept in fog round you, at least', 'How much of each new picture the cloud you fly through takes. Higher keeps up with it better and shows more grain.', 'history'],
  nearFogReach: ['Near fog reach', 'How far round you cloud counts as fog. Higher stops streaks as you move inside a cloud, and shows more grain beside one.', 'history'],
  staleCalm: ['Unmarched pixel leans, calm', 'How fast the picture keeps up with change in calm air. Higher smears less and shimmers more.', 'history'],
  staleWind: ['Unmarched pixel leans, full wind', 'How fast the picture keeps up with change in a strong wind. Higher smears less and shimmers more.', 'history'],
  staleMost: ['Unmarched pixel leans at most', 'The fastest the picture may keep up with change, wind and turning together. Higher smears less and shimmers more.', 'history'],
  turnShare: ['Lean added turning', 'How much faster the picture keeps up while you turn. Higher smears less and shimmers more.', 'history'],
  turnFull: ['Turn for the whole lean', 'How fast you must turn before the picture keeps up as fast as it can. Lower makes slow turns count too.', 'history'],
  windFull: ['Wind for the whole share', 'How strong a wind counts as full wind. Lower makes a light wind count in full.', 'history'],
  depthMatch: ['Depth match', 'How loosely clouds are fitted behind hills, trees and ships. Higher lets cloud bleed over their edges.', 'history'],
  surfaceMatch: ['History kept on the same surface within', 'How loosely a cloud remembers what stood in front of it. Higher leaves more of a ghost behind a moving person or ship.', 'history'],
  surfaceMatchM: ['History kept on the same surface, plus', 'How loosely a cloud remembers what stood in front of it, in metres, which counts most close to you. Higher leaves more of a ghost behind a moving person or ship.', 'history'],
  ownSurface: ['History keeps to its surface', 'Keeps cloud from smearing round trees, people and ships that move. Off brings back a dark trail behind them.', 'history'],
  nextRay: ['Uncovered sky takes its next ray', 'Fills in at once the sky uncovered behind something moving. Off leaves a soft patch there for a second or so.', 'history'],
  gapRays: ['Sky through gaps looks further for its rays', 'Fills the small gaps between leaves with cloud. Off shows white dots there.', 'history'],
  lightExtra: ['Extra light step', 'One more look toward the sun for the deepest shade. 1 is a little smoother and dearer; 0 leaves it out.', 'steps'],
  reuse: ['Fill-in over frames', 'Draws a sixteenth of the clouds each frame and keeps the rest from the frames before. 0 draws all of them every frame: no trails, and many times dearer.', 'history'],
  reactive: ['Edge smoothing trusts the new frame', 'How much the smoothing of edges trusts the newest clouds. Higher trails less and shimmers more.', 'history'],
  stormReach: ['Heaps and storms reach', 'How far off heaps, towers and storms are still drawn, with the whole layer they stand in. Past it they are gone.', 'far'],
  towerReach: ['Towers reach as far as storms', 'Whether heaps are drawn as far off as storms. Any number above 0 is as far; 0 ends them where flat clouds end.', 'far'],
  fade: ['Fade at the reach', 'How gradually clouds fade out at the end of their reach. Higher begins the fade nearer to you.', 'far'],
  cutMove: ['History resets past a move of', 'How far you must jump in one frame before the clouds are drawn afresh. Lower does it more often, with a moment of grain.', 'history'],
  cutTurn: ['History resets past a turn of', 'How far you must turn in one frame before the clouds are drawn afresh. Lower does it more often, with a moment of grain.', 'history'],
  cutZoom: ['History resets past a zoom of', 'How far you must zoom in one frame before the clouds are drawn afresh. Lower does it more often, with a moment of grain.', 'history'],
  raisedSteps: ['Most steps looking up', 'How finely clouds overhead are cut into steps. Higher is smoother and dearer; lower makes near clouds pulse.', 'sharp'],
  raisedStepsHorizon: ['Most steps along the horizon', 'How finely clouds toward the horizon are cut into steps. Higher is smoother and dearer.', 'sharp'],
  clockSpeed: ['Cloud clock speed', "How fast the clouds live: their drift, the weather and the storms. 1 is as everyone sees them; more is this computer's alone.", 'hours'],
  lightCone: ['Light reads a lit sample', 'How many looks toward the sun shade each bit of cloud. Higher is finer shade and dearer.', 'steps'],
  marchBands: ['March bands a frame', 'How many pieces a stuck frame is drawn in, so a slow card does not give up. The picture is the same.', 'steps'],
  lightBake: ['Light bake', "Works the light deep in the clouds out a little at a time. On is cheaper; off is the older light and a plain grey shadow, and no engine, bolt or lightning lights a cloud.", 'older'],
  liveSteps: ['Live light steps', "How much of a cloud's own shade is worked anew every frame. Higher is crisper bright edges, and dearer.", 'often'],
  bakePeriod: ['Light bake whole every', "How long until the clouds' light and shadows are worked anew. Higher is cheaper, and they lag behind the sun and the wind.", 'often'],
  bakeFirstSweeps: ['Light bake pace after a cut', "How fast the clouds' shadows come back after a jump. Higher is sooner, and dearer for that moment.", 'steps'],
  longShadows: ['On lower clouds', 'How dark the shadow is that a cloud throws on the clouds below it. 0 is none.', 'shadows'],
  longReach: ['On lower clouds: reach', 'How far off a cloud may stand and still throw its shadow on another. Lower is cheaper.', 'shadows'],
  openness: ['Sky light under higher clouds', 'How much high clouds darken the daylight on the clouds beneath them. 0 is not at all.', 'shadows'],
  longDiffuse: ['Light under decks', 'How much light still comes through the clouds above. Higher makes the shade on lower clouds a soft grey; 0 leaves it black.', 'shadows'],
  deckSky: ["A deck's underside lights the cloud below", 'How much a grey sky of cloud lights the clouds under it from above. 0 is not at all.', 'shadows'],
  // (Shown beside the light inside a cloud; its key stays the march's.)
  deepLight: ['Deep light', 'How bright the deep inside of a cloud stays. Higher keeps thick clouds grey; 0 lets them go dark.', 'depth'],
};

/** The look's sliders (`clouds({ tune: { look: { droplet } } })`). */
const LOOK_WORDS: Record<keyof typeof CLOUD_LOOK, DialRow> = {
  shapeTile: ["Map read's warp tile", "How wide the bends are in the clouds' layout. Higher is broader bends.", 'allTypes'],
  tallness: ["Map read's warp tile, height to width", "How slowly the bends in the clouds' layout change on the way up. Higher keeps a cloud's sides straighter.", 'allTypes'],
  droplet: ['Droplet size', 'How big the water drops in a cloud are. Higher gives a tighter, brighter silver lining toward the sun and darker lit sides.', 'sunlight'],
  spikeMost: ["Droplets' forward spike at most", 'How sharp the glow of cloud close round the sun may get. Lower it if the clouds there sparkle.', 'steps'],
  albedo: ['Light a droplet scatters', 'How much light the drops pass on and do not soak up. Higher is cleaner and brighter cloud; lower is dirtier.', 'sunlight'],
  octaveExtinction: ['Multiple scattering: extinction an octave', 'How fast bounced light fades on its way into a cloud. Higher is darker hearts.', 'sunlight'],
  octaveLight: ['Multiple scattering: light an octave', 'How bright each bounce of light inside a cloud is. Higher is brighter all through.', 'sunlight'],
  octavePhase: ["Multiple scattering: droplets' phase kept an octave", 'How much bounced light keeps the way it was going. Higher is brighter toward the sun and dimmer away from it; 0 is even all round.', 'sunlight'],
  powder: ['Dark thin edges (powder)', 'How dark thin edges are with the sun behind you. Higher draws the outlines more sharply.', 'sunlight'],
  ambient: ["The sky's light on the clouds", "How much of the sky's light reaches the clouds. Higher brightens their shaded sides.", 'skylight'],
  belly: ["A base's sky light against its top's", "How much of the sky's light reaches a cloud's underside. Lower is darker bellies.", 'skylight'],
  cone: ["Light march's cone", 'How wide a cloud looks toward the sun for what shades it. Higher is softer shade.', 'steps'],
  nightDrama: ["Night: share of the land's light", 'How much of the light that shows the land at night falls on the clouds too. 0 is a real night, the clouds only hiding stars.', 'colour'],
  // The light that knows its depth in the cloud.
  rim: ['Silver rim share', 'How bright the silver edge is on a cloud in front of the sun. 0 leaves only what the drops give by themselves.', 'edges'],
  rimSharp: ['Silver rim thinness', 'How thin the silver edge is on a cloud in front of the sun. Higher is thinner and closer to the sun.', 'edges'],
  rimLow: ["Low sun's brighter rim", 'How much brighter the silver edge gets at sunrise and sunset. 0 is the same all day.', 'colour'],
  innerGlow: ['Inner glow, sun ahead', 'How much a cloud glows from inside when the sun is behind it. 0 is not at all.', 'edges'],
  skyAbove: ['Cloud above darkens the sky light', "How much the cloud overhead takes away the sky's light. Higher is darker bellies and storm bases.", 'skylight'],
  skyFill: ['Column above counted as cloud', 'How much of the gaps overhead count as cloud too. Higher is darker under broken cloud.', 'skylight'],
  skyLeast: ['Least sky light under thick cloud', 'How light it stays under the thickest cloud. Higher is paler storm bases.', 'skylight'],
  skyBorrow: ['Shaded side loses the sunward sky', "How much a shaded side loses the light of the sky near the sun. Higher shows two colours at dusk, one warm and one blue.", 'skylight'],
  // The lean and the changing edges, the lit colours, the moon.
  lean: ['Lean downwind', 'How far every cloud leans with the wind on the way up. 0 stands upright.', 'allTypes'],
  warp: ["Map read's warp", "How far the clouds' layout bends sideways on the way up. Higher breaks up straight edges and gaps; 0 is straight.", 'allTypes'],
  rainBelly: ['Darker bellies under tall clouds', 'How dark the lowest part of a tall cloud is. 0 is no darker than the rest.', 'skylight'],
  sunNeutral: ['Sunlight toward white', "How white the sunlight on the clouds is by day. 1 is white; 0 is the sun's own colour.", 'colour'],
  neutralFrom: ['White balance whole down to', 'How high the sun still is when the white begins to give way to its colour. Higher is colour earlier in the evening.', 'colour'],
  neutralTo: ['White balance gone by', 'How high the sun still is when the white has gone. Higher is full colour earlier in the evening.', 'colour'],
  duskAmbient: ['Sky light at a low sun', "How much of the sky's light the clouds get at sunrise and sunset. Lower is darker shaded sides.", 'colour'],
  moonLight: ['Moonlight on the clouds', "How bright the moon's light is on the clouds. Higher silvers their edges; 0 is none.", 'colour'],
  // A lit face as bright as a cloud's.
  octaveGain: ["Multiple scattering's strength", 'How strong all the light bouncing inside a cloud is. Higher is brighter, whiter lit faces.', 'sunlight'],
  airFront: ['Air between the eye and a cloud', "How much of the air's haze lies over a cloud. Higher is bluer by day and pinker at dusk; 0 is none.", 'colour'],
  // The shade.
  octaveBase: ["Octaves' light at a base", 'How much of the bounced light reaches the bottom of a layer. Higher is brighter bases; 1 is as bright as the top.', 'sunlight'],
  groundBounce: ['Sunlit ground lights the base', "How much the sunlit ground lights a cloud's base from below. 0 is not at all.", 'skylight'],
};

/** The extinction's and the light by depth's sliders (`clouds({ tune: { profile: { sigma } } })`); each start and its reason are in `cloudProfile.ts`. */
const PROFILE_WORDS: Record<keyof typeof PROFILE_LOOK, DialRow> = {
  sigma: ['Extinction', 'How little light gets through a cloud. Higher is more solid, with harder edges; lower is thin and see-through.', 'sunlight'],
  ambientDepth: ['Sky light falls with depth', "How much the sky's light fades on its way into a cloud. Higher is darker creases and hearts; 0 is not at all.", 'skylight'],
  ambientPower: ["Sky light's fall power", "How soon the sky's light begins to fade on its way into a cloud. Higher is dark closer to the edge.", 'skylight'],
  ambientLeast: ['Least sky light at a heart', "How much of the sky's light is left at the heart of a cloud. Higher is paler hearts.", 'skylight'],
  glow: ['Glow by depth', 'How much light fills a cloud from inside. Higher is brighter hearts with dark edges; 0 is none.', 'edges'],
  glowPower: ["Glow's power", 'How deep inside a cloud the glow by depth begins. Higher keeps it to the heart; lower brings it out toward the edge.', 'edges'],
  glowBase: ['Glow at the base', 'How much of the glow by depth reaches the bottom of a layer. Higher is brighter bases.', 'edges'],
  relaxAway: ['Glow fades with depth', 'How fast the glow by depth dims through thick cloud with the sun behind you. Higher is a darker heart.', 'edges'],
  relaxToward: ['Glow near the sun fades with depth', 'How fast the glow by depth dims through thick cloud in front of the sun. Higher is a darker cloud against the light.', 'edges'],
};

/**
 * The extinction's and the light by depth's group: every one of its dials, each through its own setter (`tuneProfile`), so a moved
 * slider copies out as the line that keeps it (`clouds({ tune: { profile: { ... } } })`). These are read by every cloud, the cut's.
 */
export function profileDialGroups(): DialGroup[] {
  const look: Dial[] = [];
  for (const k of Object.keys(PROFILE_LOOK) as (keyof typeof PROFILE_LOOK)[]) {
    const [min, max] = PROFILE_LOOK_RANGE[k];
    const [label, note, place] = PROFILE_WORDS[k];
    const key = `tune.profile.${k}`;
    look.push({ kind: 'number', key, label, note, ...dialMarks(key, place), min, max, step: stepOf(min, max), unit: '', get: () => PROFILE_LOOK[k], set: (v: number) => tuneProfile({ [k]: v }) });
  }
  return [{ title: 'The light by depth', dials: look }];
}

/** The ships' light and shade on the clouds (`clouds({ tune: { glow: { light } } })`); each start and its reason are in `cloudGlow.ts`. */
const GLOW_WORDS: Record<GlowDial, DialRow> = {
  light: ["Engines' and bolts' light on clouds", 'How brightly engines and bolts light the clouds they pass. Higher is brighter and reaches further; 0 is none.', 'shipLight'],
  reach: ["Engines' light on clouds: how far", "The farthest a great ship's engines light the clouds round them. Lower is a smaller and a gentler glow; a small ship's light never reaches this far and stays as it is.", 'shipLight'],
  shade: ["Ships' shadows on clouds: how dark", 'How dark the shadow of a ship is on the clouds under it. 1 is as dark as in life; 0 is none.', 'shipLight'],
  shadeSoft: ["Ships' shadows on clouds: how soft", "How soft the edge of a ship's shadow on the clouds gets as the ship climbs away from them. 1 is as soft as in life; 0 stays sharp.", 'shipLight'],
  shadeLeast: ["Ships' shadows on clouds: smallest ship", 'How long a ship must be to lay a shadow on the clouds.', 'shipLight'],
  shadeFrom: ["Ships' shadows on clouds: whole from", 'How far behind the ship its shadow is whole. Nearer it fades, so none is seen inside a cloud. 0 keeps it there too.', 'shipLight'],
};
export function glowDialGroup(): DialGroup {
  const dials = (Object.keys(GLOW_TUNE) as GlowDial[]).map((k): NumberDial => {
    const [min, max] = GLOW_RANGE[k];
    const [label, note, place] = GLOW_WORDS[k];
    const key = `tune.glow.${k}`;
    return { kind: 'number', key, label, note, ...dialMarks(key, place), min, max, step: stepOf(min, max), unit: k === 'shadeLeast' || k === 'shadeFrom' ? 'm' : k === 'reach' ? 'km' : '', get: () => GLOW_TUNE[k], set: (v: number) => tuneGlow({ [k]: v }) };
  });
  return { title: 'Ships and bolts on the clouds', dials };
}

/**
 * The cut's sliders (after the method of the 2016 Stingray clouds plugin and post; `cloudRecipe.ts`), every dial of `RECIPE_TUNE`: each
 * start and its reason are there. More is more of its name. The dials each type's page holds too are the shared start every page reads until
 * it is moved, and the page shows these very names and notes.
 */
export const RECIPE_WORDS: Record<RecipeDial, DialRow> = {
  dilate: ['Fluffy to billowy', '0 is soft, fluffy masses; 1 is round, billowy lumps. Moving it brings up the loading screen for a few seconds.', 'allTypes'],
  shapeTile: ['Cloud size (m)', 'How big whole clouds are. Higher is fewer and bigger ones.', 'allTypes'],
  detailTile: ['Billow size (m)', "How big the lumps on a cloud's edges are. Higher is coarse lumps; lower is fine ones.", 'allTypes'],
  curlTile: ['Swirl size (m)', 'How big the swirls in the edges are. Higher is broad sweeps; lower is tight curls.', 'allTypes'],
  curlReach: ['Swirl strength (m)', 'How strongly the edges are swirled. Higher curls and streaks them; 0 is not at all.', 'allTypes'],
  erodeLow: ['Carving (low erode)', 'How deeply hollows are cut into a cloud. Higher is lumpier, with less cloud left; 0 is smooth.', 'allTypes'],
  erodeHigh: ['Wispy edges (high erode)', "How ragged a cloud's edges are. Higher is wispier; 0 is clean.", 'allTypes'],
  density: ['Solidity', 'How solid clouds are. Higher is darker and harder to see through; 0 is no cloud to see.', 'allTypes'],
  heapsDraw: ['Heaps draw the edge', "Where clouds may grow. 0 lets them gather by themselves; 1 keeps them inside the map's own round heaps.", 'older'],
  groupsGather: ['Groups gather the cover', 'How much clouds bunch into groups a few kilometres across. 0 leaves only the wide clear and cloudy stretches.', 'gather'],
  towersRaise: ['Towers raise', "How much taller clouds may grow in a tower's spot. Higher is taller towers; 0 is none.", 'gather'],
  baseFromMap: ['Bases from the map', "How much the clouds' undersides differ in height from place to place. 0 is one height for the whole sky.", 'gather'],
  flatBase: ['Soft base (m)', "How soft a cloud's underside is. Higher is softer and rounder; 0 is cut off flat.", 'allTypes'],
  denseFrom: ['Thin below (m)', 'How far up a cloud stays thin before it is solid. Higher is a thin lower body; lower is solid right from its underside.', 'allTypes'],
  wetThickens: ['Wet thickens', 'How much darker and denser rain clouds are at the heart. 0 is as fair ones are.', 'rain'],
  wetFirms: ['Wet firms', "How much firmer rain clouds' edges are. 0 is as wispy as fair ones.", 'rain'],
  slide: ['Drift with the wind', 'How much the clouds ride the wind. 1 is with it; 0 leaves them changing shape where they stand.', 'drift'],
  rise: ['Updraft (m/s)', 'How fast the clouds seem to boil upward. 0 is not at all.', 'allTypes'],
  curlSlide: ['Swirl drift', 'How fast the swirls move through the edges. At 0 they ride along with the cloud.', 'drift'],
  shapeSlide: ['Shape drift', 'How fast the big shapes slip downwind past the small lumps. Higher changes the outlines sooner; 0 keeps them together.', 'drift'],
  shapeRise: ['Shape rise', 'How fast the big shapes rise past the small lumps. 0 keeps them together.', 'drift'],
  detailSlide: ['Billow drift', 'How fast the small lumps slip downwind past the big shapes. 0 keeps them together.', 'drift'],
  detailRise: ['Billow rise', 'How fast the small lumps rise through the cloud. A few make its edges boil; 0 keeps them with the big shapes.', 'drift'],
  warp: ['Outline flow', 'How far the outlines bend and flow over time. Past a few hundred metres they tear into streaks; 0 is not at all.', 'drift'],
  warpTile: ['Outline flow size', 'How big the bends of the outline flow are. Higher bends whole clouds; lower bends their lumps.', 'drift'],
  warpSlide: ['Outline flow drift', 'How fast the outline flow travels. Near 1 it rides with the clouds and hardly changes them; further from 1 they change sooner.', 'drift'],
  shadeDetail: ['Detail in shading', 'How much of the fine lumps show in the shade. Higher is crisper and dearer; 0 is smooth.', 'depth'],
};

/** The cut's dials in metres and in metres a second (a slider's unit). */
const RECIPE_METRES: ReadonlySet<RecipeDial> = new Set<RecipeDial>(['shapeTile', 'detailTile', 'curlTile', 'curlReach', 'flatBase', 'denseFrom', 'warp', 'warpTile']);
const RECIPE_SPEEDS: ReadonlySet<RecipeDial> = new Set<RecipeDial>(['rise', 'shapeRise', 'detailRise']);

/**
 * The cut's group for the debug menu and the lab: every dial of `RECIPE_TUNE`, each through its own setter (`clouds({ tune: { recipe: {
 * ... } } })`), so a moved slider copies out as the line that keeps it.
 */
export function recipeDialGroups(): DialGroup[] {
  const dials = (Object.keys(RECIPE_TUNE) as RecipeDial[]).map((k): NumberDial => {
    const [min, max] = RECIPE_RANGE[k];
    const [label, note, place] = RECIPE_WORDS[k];
    const key = `tune.recipe.${k}`;
    return { kind: 'number', key, label, note, ...dialMarks(key, place), start: () => RECIPE_START[k], min, max, step: stepOf(min, max), unit: RECIPE_METRES.has(k) ? 'm' : RECIPE_SPEEDS.has(k) ? 'm/s' : '', get: () => RECIPE_TUNE[k], set: (v: number) => CLOUDS_TUNE_HOOK.tune({ recipe: { [k]: v } }) };
  });
  return [{ title: 'His recipe', dials }];
}

/** The other types that read a page, in words ('' where it is its own type's alone): moving a page moves these too. */
function sheetReaders(t: number): string {
  return CLOUD_TYPES.filter((c, i) => PAGE_OF_TYPE[i] === t && c !== SHEET_TYPES[t])
    .map((c) => CLOUD_TYPE_WORDS[c].toLowerCase())
    .join(' and ');
}

/** The sheets' sliders with a unit. */
const SHEET_UNITS: Readonly<Partial<Record<SheetKey, string>>> = {
  shapeTile: 'm',
  detailTile: 'm',
  curlTile: 'm',
  curlReach: 'm',
  flatBase: 'm',
  denseFrom: 'm',
  anvilDepth: 'm',
  anvilLean: 'm',
  stormAnvilDepth: 'm',
  anvilLid: 'm',
  overshoot: 'm',
  overshootWidth: 'km',
  rise: 'm/s',
  thickness: '×',
  size: '×',
  bounce: '×',
  skyLight: '×',
  passFade: 'm',
};

/**
 * Each type's sheet by situation, as sliders (the lab's and the menu's, one group): a page for each sheet and situation (Base and the ten),
 * a slider for every dial of the page's own list (`SHEET_PAGE_KEYS`) that the situation may hold. A Base slider shows and keeps the type's
 * base (its start until moved for that type: the one all types share, `cloudRecipe.ts`', for the cut's dials; its own for the curve, the
 * anvils and the high clouds); a situation's shows the RESULT (base plus its change) and keeps the change, so what it holds, what is copied
 * and what the history steps through is the change (`hold`), and its ↺ clears it. A dial a situation may not hold is no slider on that page:
 * the page's notes say why. Keys `tune.sheets.<type>.<base|situation>.<dial>`, the console's own form, so a moved slider copies out as the
 * line that keeps it.
 */
export function sheetDialGroup(): DialGroup {
  const dials: NumberDial[] = [];
  for (let t = 0; t < SHEET_TYPES.length; t++) {
    const type = SHEET_TYPES[t];
    for (let s = -1; s < SITUATIONS.length; s++) {
      const part = s < 0 ? 'base' : SITUATIONS[s];
      for (const key of SHEET_PAGE_KEYS[type]) {
        const k = SK[key];
        if (s >= 0 && situationTakes(s, key)) continue;
        const [min, max] = sheetRangeOf(key);
        const older = key === 'anvil' || key === 'anvilDepth';
        const place: CloudPlace = type === 'cirrus' ? 'high' : older ? 'olderTops' : 'types';
        // Why it moves nothing just now: the anvil it is about is the other one's, or the page's hour or weather is not here.
        const anvil = older ? needsNoStorms : isStormAnvilKey(key) ? needsStorms : null;
        const when = s < 0 ? null : needsSituation(t, s, key === 'size' || SHEET_SLOW_KEYS.includes(key));
        const idle = anvil || when ? { idle: () => anvil?.() ?? when?.() ?? null } : {};
        const note = SHEET_KEY_NOTES[key] ?? RECIPE_WORDS[key as RecipeDial][1];
        const common = { kind: 'number' as const, key: `tune.sheets.${type}.${part}.${key}`, label: SHEET_KEY_WORDS[key], note, place, ...idle, min, max, step: stepOf(min, max), unit: SHEET_UNITS[key] ?? '', page: [type, part] as const };
        if (s < 0) {
          dials.push({
            ...common,
            // (A type's start is the one all types share until its own page is moved.)
            start: () => sharedOf(t, k),
            get: () => baseOf(t, k),
            set: (v: number) => setSheetBase(t, k, v),
            hold: { value: () => baseOf(t, k), put: (v: number) => setSheetBase(t, k, v), moved: () => SHEETS.ownSet[t * SHEET_KEYS.length + k] === 1, clear: () => (clearSheetBase(t, k), []) },
          });
          continue;
        }
        dials.push({
          ...common,
          start: () => baseOf(t, k),
          get: () => {
            const v = baseOf(t, k) + changeOf(t, s, k);
            return v < min ? min : v > max ? max : v;
          },
          set: (v: number) => setSheetChange(t, s, k, v - baseOf(t, k)),
          hold: { value: () => changeOf(t, s, k), put: (v: number) => setSheetChange(t, s, k, v), moved: () => changeHeld(t, s, k), clear: () => (clearSheetChange(t, s, k), []) },
        });
      }
    }
  }
  return {
    title: 'Type sheets',
    facets: [
      { label: 'Type', choices: SHEET_TYPES.map((x, t) => ({ id: x, label: CLOUD_TYPE_WORDS[x], note: `${CLOUD_TYPE_WORDS[x]}'s own page${sheetReaders(t) ? `, which ${sheetReaders(t)} read too` : ''}` })) },
      { label: 'When', choices: [{ id: 'base', label: 'Base', note: 'fair air at midday' }, ...SITUATIONS.map((x) => ({ id: x, label: SITUATION_WORDS[x] }))], add: 'add for an hour or a weather' },
    ],
    pageNotes: (page) => {
      const type = page[0] as SheetType;
      const part = page[1] ?? 'base';
      const notes = SITUATION_NOTES[type] ?? SITUATION_NOTES.cumulus;
      const out: string[] = [];
      const said = notes[part as keyof typeof notes];
      if (said) out.push(said);
      const s = (SITUATIONS as readonly string[]).indexOf(part);
      if (s >= 0) {
        out.push(`The sliders show the cloud with ${SITUATION_WORDS[SITUATIONS[s]]} at its strongest. Only the change from Base is kept, and a slider's reset clears it.`);
        // What this situation may not hold says why (Updraft and the stretch are a base's alone; After rain moves no size, swirl or
        // lean; Raining, Growing and Dying only Carving, Wispy edges and Solidity, and nothing of the high clouds').
        const refused = new Map<string, string[]>();
        for (const key of SHEET_PAGE_KEYS[type] ?? SHEET_PAGE_KEYS.cumulus) {
          const why = situationTakes(s, key);
          if (!why) continue;
          const list = refused.get(why) ?? [];
          list.push(SHEET_KEY_WORDS[key]);
          refused.set(why, list);
        }
        for (const [why, words] of refused) out.push(`Not in ${SITUATION_WORDS[SITUATIONS[s]]}: ${words.join(', ')} (${why})`);
      }
      return out;
    },
    dials,
  };
}

/** Step 2's part A: the clouds' one scale, a group of one dial (the console's own setter, `clouds({ tune: { scale } })`). */
export function scaleDialGroup(): DialGroup {
  return {
    title: 'The scale',
    dials: [{ kind: 'number', key: 'tune.scale', label: 'Cloud scale', note: SCALE_NOTE, ...dialMarks('tune.scale', 'scale'), min: CLOUD_SCALE_RANGE[0], max: CLOUD_SCALE_RANGE[1], step: 0.01, unit: '×', get: () => CLOUD_SCALE[0], set: (v: number) => CLOUDS_TUNE_HOOK.tune({ scale: v }) }],
  };
}

/**
 * The storms' sliders, their names and their notes (each start and its reason are in `cloudStorm.ts`' `STORM_TUNE`; the keys are the
 * console's: `clouds({ tune: { storms: { most: 20 } } })`). Lives are the shared clock's minutes (the game's day is about 129 of them) and
 * never go through the scale; lengths and speeds do. Every speed is given at a 130-minute life and multiplied by 130 over the lifetime, so a
 * storm passes through the same stages, as tall and as wide, at any lifetime.
 */
const STORM_WORDS: Record<StormDial | 'ceiling', readonly [label: string, note: string]> = {
  on: ['Storms', 'Lets storms be born, grow, rain and die. Off leaves plain tall towers with an older flat top.'],
  ceiling: ['Storm ceiling (km)', "How high storms reach over this world's ground. Higher is taller storms, their anvils higher up."],
  most: ['Storms at most (per 10,000 km²)', 'How many storms there may be at once. 0 is none. How many of them come is up to the weather.'],
  differ: ['Storms differ', 'How unlike each other storms are in height, reach and strength. 0 is all alike.'],
  width: ['Storm width (km)', "How wide a storm's tower is."],
  life: ['Storm lifetime (min)', 'How long a storm lasts, from its first cloud until its anvil is gone. Lower runs the same life faster.'],
  grow: ['Growing and mature (part)', 'How much of its life a storm stands as a tower. Too little, and it rains out before it has an anvil.'],
  rise: ['Tower rise (m/s at a 130-minute life)', "How fast a storm's top climbs. Too slow, and it rains out before it has an anvil."],
  rainOut: ['Raining out (part)', 'How much of its life a storm spends raining itself away. 0 is none.'],
  linger: ['Lingering (part)', 'How long the anvil drifts on after the storm under it has gone. 0 is not at all.'],
  spread: ['Anvil spread speed (m/s at a 130-minute life)', 'How fast the anvil widens. Higher is a broad anvil sooner, and dearer; 0 is no wider than the storm.'],
  stream: ['Anvil streams downwind (m/s at a 130-minute life)', 'How fast the anvil is drawn out downwind. Higher is a long plume, and dearer; 0 is a round one.'],
  upwind: ['Anvil upwind (share)', 'How far the anvil reaches against the wind. 0 is not at all.'],
  anvilIn: ['Anvil grows in (share of the life)', 'How slowly the anvil appears once the tower has reached the top. 0 is at once.'],
  anvilFade: ['Anvil fades as it lingers', "How much the anvil thins away toward the end of a storm's life. At 0 it stays whole and then goes all at once."],
  baseWidth: ['Base width (× storm width)', "How wide the broad, flat bottom of a storm is. 1 is as wide as its tower."],
  baseHeight: ['Base height (share)', 'How far up the storm its broad bottom reaches. Lower is a thin shelf; higher is a thick foot.'],
  ring: ['Cumulus round a storm', 'How many tall heaps stand round each storm. 0 leaves it alone in the open sky.'],
  ringOut: ['Ring distance (× storm width)', 'How far out the ring of heaps round a storm stands. Lower crowds them against it.'],
  ringRain: ['Rain under the base and ring (share)', "How hard it rains under a storm's edges. 1 is as hard as under its middle; 0 is dry."],
  heaps: ['Heaps between storms', 'How much of the open sky between storms fills with tall heaps on a stormy day. 0 is none. It may cost more on stormy days.'],
  nearing: ['Storms come in over (km)', 'How far past Heaps and storms reach a storm is made ready before any of it shows, so the sky never stirs as one draws near. Lower is cheaper with storms far off.'],
  fill: ['Storm core fill', "How solid a storm's tower is. 1 is one solid tower; 0 is a few separate ones."],
  hold: ['Storm takes hold (share of the life)', 'How slowly a new storm takes over from the cloud that stood there. 0 is at once.'],
  rainIn: ['Rain comes in (share of the life)', 'How slowly the rain begins once a storm is full grown. 0 is at once.'],
};
/** The lightning's three (`clouds({ tune: { flash: { bright: 2 } } })`), beside the storms that flash; whether it shows at all is the player's own setting, "Lightning flashes". */
const FLASH_WORDS: Record<FlashDial, DialRow> = {
  bright: ['Lightning: how bright', 'How bright a flash is, in its cloud and on the land under it. 1 is as it starts; 0 is none.', 'storms'],
  often: ['Lightning: how often', 'How often the storms flash. Higher is more often, and never more than three flashes in any one second; 0 is never.', 'storms'],
  large: ['Lightning: how large', 'How much of its storm a flash lights, and how far over the land. Higher is larger: at 1 most fill the whole storm. Its middle is as bright at any size.', 'storms'],
};
const STORM_UNITS: Partial<Record<StormDial, string>> = { width: 'km', life: 'min', rise: 'm/s', spread: 'm/s', stream: 'm/s', baseWidth: '×', ringOut: '×', nearing: 'km' };
/** The dials in the storms' own order: the life, the anvil, the broad base and the ring, the heaps between storms, how far off one is made ready. */
const STORM_DIAL_ORDER: readonly StormDial[] = ['most', 'differ', 'width', 'fill', 'life', 'hold', 'grow', 'rise', 'rainIn', 'rainOut', 'linger', 'spread', 'stream', 'upwind', 'anvilIn', 'anvilFade', 'baseWidth', 'baseHeight', 'ring', 'ringOut', 'ringRain', 'heaps', 'nearing'];
const STORM_PARTS: ReadonlySet<StormDial> = new Set<StormDial>(['grow', 'rainOut', 'linger']);

/**
 * The storms' group (the lab's and the debug menu's, one group): the switch, this world's ceiling and the storms' life. The lab adds its
 * own beside them, Shape, Stand it and Storm age (`clouds({ storm })`: one storm stood at a place and held at an age, the lab's own).
 */
export function stormDialGroup(): DialGroup {
  const rowOf = (k: StormDial | 'ceiling') => ({ key: `tune.storms.${k}`, label: STORM_WORDS[k][0], note: STORM_WORDS[k][1], ...dialMarks(`tune.storms.${k}`, 'storms') });
  const dials: Dial[] = [
    {
      kind: 'choice',
      ...rowOf('on'),
      choices: ['on', 'off'],
      get: () => (STORM_TUNE.on > 0.5 ? 'on' : 'off'),
      set: (v: string) => CLOUDS_TUNE_HOOK.tune({ storms: { on: v === 'on' ? 1 : 0 } }),
    },
    {
      kind: 'number',
      ...rowOf('ceiling'),
      start: () => STORM_WORLD[1] / 1000,
      min: STORM_CEILING_RANGE[0],
      max: STORM_CEILING_RANGE[1],
      step: 0.1,
      unit: 'km',
      get: () => STORM_WORLD[0] / 1000,
      set: (v: number) => CLOUDS_TUNE_HOOK.tune({ storms: { ceiling: v } }),
      // This world's own: moved from the world's climate's (never another world's, after a travel), and back to it.
      hold: {
        value: () => STORM_WORLD[0] / 1000,
        put: (v: number) => CLOUDS_TUNE_HOOK.tune({ storms: { ceiling: v } }),
        moved: () => STORM_WORLD[0] !== STORM_WORLD[1],
        clear: () => CLOUDS_TUNE_HOOK.tune({ storms: { ceiling: STORM_WORLD[1] / 1000 } }),
      },
    },
    ...STORM_DIAL_ORDER.map((k): NumberDial => {
      const [min, max] = STORM_RANGE[k];
      return {
        kind: 'number',
        ...rowOf(k),
        // (No look: it stands with the steps.)
        ...(k === 'nearing' ? dialMarks('tune.storms.nearing', 'steps') : {}),
        min,
        max,
        step: k === 'life' || k === 'ring' ? 1 : k === 'most' ? 0.5 : stepOf(min, max),
        unit: STORM_UNITS[k] ?? '',
        get: () => STORM_TUNE[k],
        set: (v: number) => CLOUDS_TUNE_HOOK.tune({ storms: { [k]: v } }),
        ...(STORM_PARTS.has(k) ? { text: (v: number) => `${Math.round(stormPartMinutes(v))} min at ${Math.round(STORM_TUNE.life)}` } : {}),
        // ("Storm takes hold", "Rain comes in" and "Anvil grows in" are shares of the life itself, not weighed parts: their minutes at the
        // lifetime now.)
        ...(k === 'hold' || k === 'rainIn' || k === 'anvilIn' ? { text: (v: number) => `${Math.round(v * STORM_TUNE.life * 10) / 10} min at ${Math.round(STORM_TUNE.life)}` } : {}),
      };
    }),
    ...(Object.keys(FLASH_TUNE) as FlashDial[]).map((k): NumberDial => {
      const [min, max] = FLASH_RANGE[k];
      const [label, note, place] = FLASH_WORDS[k];
      return { kind: 'number', key: `tune.flash.${k}`, label, note, ...dialMarks(`tune.flash.${k}`, place), min, max, step: stepOf(min, max), unit: '', get: () => FLASH_TUNE[k], set: (v: number) => CLOUDS_TUNE_HOOK.tune({ flash: { [k]: v } }) };
    }),
  ];
  return {
    title: 'Storms',
    dials,
  };
}

/** The hero storm's tab (the lab's and the debug menu's), named here because the lab stands a storm from it and leaves its dials out of a kept sky. */
export const HERO_GROUP = 'The hero storm';
/** The numbers on the tab, in its order: the storm's life, its rain and its turning first, then its shape and its cloud. */
const HERO_DIAL_ORDER = ['grows', 'fades', 'rainAside', 'turns', 'banding', 'size', 'anvilWidth', 'baseWidth', 'skinOut', 'skinIn', 'fill', 'carving', 'wispy', 'density', 'turn'] as const;
/** Each dial's name, its note and its unit; why each starts where it does is beside the number (`cloudHero.ts`). The console's keys are `clouds({ tune: { hero: { carving: 0.3 } } })`. */
const HERO_WORDS: Record<'weather' | 'chance' | 'tower' | 'anvil' | 'base' | 'leanDownwind' | (typeof HERO_DIAL_ORDER)[number], readonly [label: string, note: string, unit?: string]> = {
  weather: ['Big storms', 'Whether the weather brings a big storm with its rain, on the worlds where it rains. Off, only the small storms come.'],
  chance: ['Big storm chance', "How many of this world's rains bring a big storm, and beside it about how many hours lie between two. 1 is every rain; 0 is never."],
  rainAside: ['Rain falls downwind (km)', "How far down the wind from its tower the storm's rain comes down. Higher is farther off, with the foot of the tower dry; 0 is straight under it.", 'km'],
  tower: ['Whose tower', "Which tower the storm shows: the made shape's, our own storm's in the same place, or none."],
  anvil: ['Whose anvil', "Which anvil the storm shows: the made shape's, our own storm's, or none."],
  base: ['Whose base', "Which low skirt the storm shows under its tower: the made shape's, our own storm's, or none."],
  grows: ['Big storm grows for (min)', 'How long before its rain a big storm begins to build. Higher is an earlier start and a slower climb. It is grown as the rain begins, and stands for as long as it rains.', 'min'],
  fades: ['Big storm fades for (min)', 'How long after its rain the last of a big storm is gone. Higher is a slower end.', 'min'],
  turns: ['Turns an hour', "How fast the tower's heads and folds go round it. Higher is quicker and lighter to look at; 0 stands still. The anvil never turns.", 'an hour'],
  banding: ['Hero bands (degrees)', "How far the tower's folds lean round it, like the stripes on a barber's pole. Higher is more slanted, and past 10 the heads are drawn out into streaks.", '°'],
  size: ['Hero size', 'How wide the whole storm is. Its height stays the same.', '×'],
  anvilWidth: ['Hero anvil width', "How wide the big storm's anvil is, on the same tower.", '×'],
  baseWidth: ['Hero base width', 'How wide the low skirt under its tower is. Higher is a wider foot; near 1 the storm looks like a mushroom from far off.', '×'],
  skinOut: ['Hero skin out (m)', 'How far out from its tower heads of cloud may grow. Higher is bigger, looser heads; lower is a tighter tower.', 'm'],
  skinIn: ['Hero skin in (m)', 'How deep the folds cut into its tower. Higher is deep folds between big heads; lower is small knobs on a smooth tower.', 'm'],
  fill: ['Hero fill', "How solid the storm's heart is. Lower opens holes in it."],
  carving: ['Hero carving', "How sharply the storm's heads are cut apart. Higher is deeper cuts; 0 is the bare shape, like packed sand."],
  wispy: ['Hero wispy edges', "How ragged the storm's edges are. Higher is thinner and more torn; 0 is clean."],
  density: ['Hero density', 'How solid the storm is to the light. Higher is darker inside with crisper edges; lower is lighter and softer.'],
  turn: ['Hero turn (degrees)', 'Turns the tower and the skirt round, to see another side of the shape. The anvil stays along the wind.', '°'],
  leanDownwind: ['Tower leans with the wind', 'Leans the tower the way the wind blows. Off turns each storm its own way.'],
};
const heroSet = (k: HeroDial, v: number | string): string[] => CLOUDS_TUNE_HOOK.tune({ hero: { [k]: v } });
function heroChoice(k: 'weather' | 'tower' | 'anvil' | 'base' | 'leanDownwind', choices: readonly string[], get: () => string): Dial {
  const [label, note] = HERO_WORDS[k];
  return { kind: 'choice', key: `tune.hero.${k}`, label, note, ...dialMarks(`tune.hero.${k}`, 'bigStorm'), choices, get, set: (v: string) => heroSet(k, v) };
}
const pieceDial = (k: 'tower' | 'anvil' | 'base'): Dial => heroChoice(k, PIECE_WORDS, () => PIECE_WORDS[HERO_TUNE[k]]);
/** What a skin's slider asks for past what the shape's bytes hold, said beside it (nothing is known before a shape is loaded). */
function skinWords(v: number, most: number): string {
  const holds = HERO_SKIN[most] / CLOUD_SCALE[0];
  return holds > 0 && v > holds + 0.5 ? `held to ${Math.round(holds)}, the most the shape holds here` : '';
}
/** This world's "Big storm chance", kept as its storm ceiling is: moved from the world's own (never another world's, after a travel), and back to it; the hours it makes here said beside it. */
function chanceDial(): NumberDial {
  const [label, note] = HERO_WORDS.chance;
  const set = (v: number): string[] => CLOUDS_TUNE_HOOK.tune({ hero: { chance: v } });
  return {
    kind: 'number',
    key: 'tune.hero.chance',
    label,
    note,
    ...dialMarks('tune.hero.chance', 'bigStorm'),
    start: () => BIG_WORLD[1],
    min: 0,
    max: 1,
    step: 0.01,
    unit: '',
    get: () => BIG_WORLD[0],
    set,
    text: (v: number) => CLOUDS_TUNE_HOOK.bigHours(v),
    hold: { value: () => BIG_WORLD[0], put: set, moved: () => BIG_WORLD[0] !== BIG_WORLD[1], clear: () => set(BIG_WORLD[1]) },
  };
}
/** The hero storm's tab: whether the weather brings one and how often, whose each piece is, then its numbers. A storm that wears a made shape is stood by the lab's Shape and Stand it, or on the console (`clouds({ storm: { shape: 'large-storm', km: 40 } })`). */
export function heroDialGroup(): DialGroup {
  const numbers = HERO_DIAL_ORDER.map((k): NumberDial => {
    const [label, note, unit] = HERO_WORDS[k];
    const [min, max, step] = HERO_RANGE[k];
    const text = k === 'skinOut' ? (v: number) => skinWords(v, 2) : k === 'skinIn' ? (v: number) => skinWords(v, 3) : undefined;
    return { kind: 'number', key: `tune.hero.${k}`, label, note, ...dialMarks(`tune.hero.${k}`, 'bigStorm'), min, max, step, unit: unit ?? '', get: () => HERO_TUNE[k], set: (v: number) => heroSet(k, v), ...(text ? { text } : {}) };
  });
  const lean = heroChoice('leanDownwind', ['on', 'off'], () => (HERO_TUNE.leanDownwind > 0.5 ? 'on' : 'off'));
  const weather = heroChoice('weather', ['on', 'off'], () => (HERO_TUNE.weather > 0.5 ? 'on' : 'off'));
  return {
    title: HERO_GROUP,
    note: "A great storm whose shape was made outside the game. The weather brings one with each rain: clouds({ storm: 'next' }) on the console shows this world's next at once, and the lab's Shape and Stand it stands one by hand.",
    dials: [weather, chanceDial(), pieceDial('tower'), pieceDial('anvil'), pieceDial('base'), ...numbers, lean],
  };
}

const KEPT_WORDS: Record<Exclude<KeptDial, 'itself' | 'rain'>, readonly [label: string, note: string, unit: string]> = {
  from: ['Clouds are walked as far as', 'Past this distance the clouds are kept pictures; at 0 none is. Nearer is faster, but at 30 frames a second nothing more is gained under 6, and under 10 takes more memory. High up among the clouds or over them pictures save nothing.', 'km'],
  nearest: ['By itself no nearer than', 'How near that distance may come by itself. Nearer is faster, but not in fast flight at few frames a second; too near and the clouds there look coarse.', 'km'],
  width: ['Width of the change', 'Over how much of that distance the clouds turn into pictures. Higher is a softer change; lower is faster.', ''],
  dots: ['Dots a degree, near rings', 'How fine the nearer pictures are. Higher is sharper and slower.', ''],
  dotsFar: ['Dots a degree, far ring', 'How fine the farthest pictures are. Higher is sharper and slower.', ''],
  life: ['How long a picture set lasts', 'At a standstill, past 15 km. Longer is faster, but the clouds then change in steps.', 's'],
  flight: ['Way before a new set, in flight', 'How far you fly from one set to the next: 1 is 1,000 m at 15 km. Higher makes them less often, and they are more wrong by then. Lower is truer and slower.', ''],
  ease: ['Part spent easing, slow', 'How gently one set gives way to the next on foot. Higher is gentler and slower.', ''],
  easeFast: ['Part spent easing, fast', 'The same in fast flight.', ''],
  cap: ['Most dots a frame', 'How much of a set is made in one frame. Lower is steadier; too low and the sets grow old.', ''],
  rise: ["How far pictures follow the clouds' climb", 'How much a set moves up as its clouds boil. At the wrong number the clouds twitch each time a set changes.', ''],
  rainAt: ['In rain, walked as far as', 'Under a closed sky of rain the clouds past this distance are pictures. Nearer is faster.', 'km'],
  near: ['Dots a degree, near pictures', 'How fine the pictures of clouds under 15 km are. Rain takes two thirds of it. Higher is sharper, slower and takes more memory.', ''],
  nearLife: ['How long a near set lasts', 'At a standstill, in a fair sky. Longer is faster, but the clouds then change in steps.', 's'],
  rainLife: ['How long a near set lasts in rain', 'The same under a sky of rain.', 's'],
  nearWay: ['Way before a new near set', 'How far you may go before the near clouds are made anew. Lower is truer; higher is faster.', 'm'],
  nearSooner: ['Sooner near a cloud', 'And no more metres of way than this for each 100 m to the nearest cloud that is a picture. Lower is truer; higher is faster.', 'm'],
};
/** Those of them that are the near pictures' own, and those that count only in a sky of rain. */
const KEPT_NEAR_DIALS: ReadonlySet<string> = new Set(['rainAt', 'near', 'nearLife', 'rainLife', 'nearWay', 'nearSooner']);
const KEPT_RAIN_DIALS: ReadonlySet<string> = new Set(['rainAt', 'rainLife']);
/** What may be shown past the distance, in the menu's words, in the order of `KEPT_SHOWS`. */
const KEPT_SHOW_WORDS = ['pictures', 'real clouds', 'nothing'] as const;
/** The kept pictures' sliders (the debug menu's alone: a page of its Advanced group). `blind` the key that shows one or the other without saying which (`cloudRun.ts`). */
export function keptDials(blind: { get(): boolean; set(on: boolean): string[] }): Dial[] {
  const page = ['far'];
  const place: CloudPlace = 'farPictures';
  const set = (o: Record<string, unknown>): string[] => CLOUDS_TUNE_HOOK.tune({ kept: o });
  const idle = (): string | null => (KEPT_TUNE.from > 0 || KEPT_TUNE.rain > 0.5 ? null : 'needs Clouds are walked as far as above 0, or Rain skies are pictures on');
  const idleRain = (): string | null => (KEPT_TUNE.rain > 0.5 ? null : 'needs Rain skies are pictures on');
  const idleNear = (): string | null => (KEPT_NEAR_SHEET[2] > 0 ? null : 'needs Rain skies are pictures on, or Clouds are walked as far as under 10');
  const choice = (key: string, label: string, note: string, choices: readonly string[], get: () => string, put: (v: string) => string[], always = false): Dial => ({ kind: 'choice', key: `tune.kept.${key}`, label, note, place, ...(always ? {} : { idle }), choices: [...choices], page, get, set: put });
  const [from, ...numbers] = (Object.keys(KEPT_WORDS) as (keyof typeof KEPT_WORDS)[]).map((k): NumberDial => {
    const [label, note, unit] = KEPT_WORDS[k];
    const [min, max, step] = KEPT_RANGE[k];
    return joinNumber({ kind: 'number', key: `tune.kept.${k}`, label, note, place, ...(k === 'from' ? {} : { idle: KEPT_RAIN_DIALS.has(k) ? idleRain : KEPT_NEAR_DIALS.has(k) ? idleNear : idle }), min, max, step, unit, page, get: () => KEPT_TUNE[k], set: (v: number) => set({ [k]: v }) }, KEPT_STARTS, k);
  });
  return [
    from,
    choice('itself', 'Lets itself nearer or farther', 'Where much cloud stands far off, that distance comes nearer by itself. Where pictures would save nothing, no cloud is one. Off keeps it where the slider says.', ['off', 'on'], () => (KEPT_TUNE.itself > 0.5 ? 'on' : 'off'), (v) => set({ itself: v })),
    // (The one way in beside the slider: it waits for nothing.)
    choice('rain', 'Rain skies are pictures', 'Under a closed sky of rain all but the nearest clouds are kept pictures, whatever the distance above says. Not on the worlds whose rain keeps its gaps, nor while a rain comes or goes.', ['off', 'on'], () => (KEPT_TUNE.rain > 0.5 ? 'on' : 'off'), (v) => set({ rain: v }), true),
    ...numbers,
    choice('show', 'Past that distance show', 'The kept pictures, the clouds themselves, or no cloud at all, to look at one against the other.', KEPT_SHOW_WORDS, () => KEPT_SHOW_WORDS[KEPT_VIEW[0]], (v) => set({ show: KEPT_SHOWS[KEPT_SHOW_WORDS.indexOf(v as never)] })),
    choice('hold', 'Hold this set', 'The set that stands now stays, and no new one is made.', ['off', 'on'], () => (KEPT_VIEW[1] > 0.5 ? 'on' : 'off'), (v) => set({ hold: v })),
    { kind: 'number', key: 'tune.kept.tint', label: 'Colour the rings', note: 'Each ring of pictures and each set gets a colour of its own. Higher is stronger; 0 is none.', place, idle, min: 0, max: 1, step: 0.05, unit: '', page, get: () => KEPT_VIEW[2], set: (v: number) => set({ tint: v }) },
    { ...choice('blind', 'Blind test with the F9 key', 'Each press shows pictures or real clouds, whichever it happens to pick, and does not say which. The console tells the answers: clouds({ kept: true }).', ['off', 'on'], () => (blind.get() ? 'on' : 'off'), (v) => blind.set(v === 'on')), line: false } as Dial,
  ];
}

/** The group the debug menu adds after the shared list: what the game reads and the lab does not show (`cloudRun.ts`). */
export const CLOUD_ADVANCED = 'Advanced';

/**
 * THE one list of the clouds' dials, in groups by whose numbers they are: each type's sheets, the scale, the situations' strengths, the
 * storms, the hero storm, the light by depth, the cut's, the look, the give-way, the stuck frame's guard, the march and "Cloud shadows". The
 * lab and the debug menu (with Advanced after them) both show these on the shelves (`cloudShelves.ts`), each dial under its own heading,
 * whatever group it is in, so names, notes, order and ranges are one (`cloudDialList.test.ts` holds them equal). Made once a page by the run
 * (`cloudDialSet`), which reads what each shipped.
 */
export function cloudDialGroups(): DialGroup[] {
  const [march, give, look, shadows, stuck] = marchDialGroups();
  return [sheetDialGroup(), scaleDialGroup(), ...situationDialGroups(), stormDialGroup(), heroDialGroup(), ...profileDialGroups(), glowDialGroup(), ...recipeDialGroups(), look, give, stuck, march, shadows];
}

/**
 * The map's dials that are counted in a layer's cells, labelled in km at a cumulus (its cells 1,600 m) as he reads them; their
 * values and keys stay in cells (the twin's rank tables and the plan are built on them).
 */
export const MAP_CELL_LABELS: Readonly<Record<string, string>> = {
  regionCells: 'Region size (cells; 45 = 72 km at a cumulus)',
  fieldCells: 'Field size (cells; 8 = 12.8 km at a cumulus)',
  groupCells: 'Group size (cells; 3.5 = 5.6 km at a cumulus)',
  heapCells: 'Heaps apart (cells; 1.2 = 1.9 km at a cumulus)',
  towerCells: 'Tower spot size (cells; 2 = 3.2 km at a cumulus)',
  sheetScale: 'Sheet features (cells; 2.5 = 4 km at a cumulus)',
};

/**
 * The map's sliders (`CLOUD_MAP_TUNE`, the debug menu's Advanced group): each one's row; its start and its reason are in `cloudMap.ts`. The
 * keys stay the console's (`clouds({ tune: { map: { regionK } } })`).
 */
export const MAP_WORDS: Readonly<Record<string, DialRow>> = {
  cellLife: ["A heap's life (s)", 'How long one heap lasts before another takes its place. 0 is for ever.', 'older'],
  regionCells: [MAP_CELL_LABELS.regionCells, 'How wide the big clear stretches and cloudy stretches are.', 'gather'],
  regionClear: ['Regions left clear', 'How much of a fair sky is left wholly clear. Higher is more open sky, the cloud packed closer elsewhere.', 'gather'],
  regionK: ['Regions split the cover', 'How strongly the sky splits into clear stretches and cloudy ones. 0 spreads the cloud evenly.', 'gather'],
  fieldCells: [MAP_CELL_LABELS.fieldCells, 'How wide the thicker and thinner fields inside a cloudy stretch are.', 'gather'],
  fieldK: ['Fields move the cover', 'How different the thicker and thinner fields of a cloudy stretch are from each other. 0 makes them all alike.', 'gather'],
  groupCells: [MAP_CELL_LABELS.groupCells, 'How wide a group of clouds is.', 'gather'],
  groupK: ['Groups gather the cover (map)', 'How strongly the map itself gathers clouds into groups. 0 leaves them even.', 'older'],
  groupLife: ["A group's life (s)", 'How long a group of clouds lasts before another forms. 0 is for ever.', 'drift'],
  gapFade: ['Gap fade when wet', 'How much the wide clear stretches between two fields of cloud fill when it rains. Higher is evener. The small gaps within a field are the slider How closed a rainy sky is.', 'gather'],
  gapShowers: ['Gap fade for showers', 'How much the gaps close on a showery day too. 0 keeps the sun between showers.', 'gather'],
  rainClosed: ['How closed a rainy sky is', 'How much of the open sky between the clouds closes in steady rain and in a downpour. Showers keep their gaps, and so do the worlds of single towering storms. On a server it stays as it starts.', 'rain'],
  heapCells: [MAP_CELL_LABELS.heapCells, 'How far apart the map lays its heaps.', 'older'],
  peakJitter: ['Heap placing jitter', 'How unevenly heaps are placed. 0 stands them in rows.', 'older'],
  peakFall: ["Heap's cone fall", 'How narrow a heap is. Higher is smaller, steeper heaps.', 'older'],
  heapRough: ['Ragged heap rims', "How ragged the heaps' outlines are. 0 is smooth.", 'older'],
  heapEdge: ["Heap rim's soft band", "How soft the heaps' edges are.", 'older'],
  baseSpread: ['Bases spread (m)', "How much the clouds' undersides differ in height over a wide sky.", 'gather'],
  baseGroup: ["Group's share of the bases' spread", "How much the clouds' undersides differ in height between groups close to each other. 0 leaves the difference to the wide stretches alone.", 'mapWorkings'],
  towerGain: ['Towers stand taller', 'How much taller a tower stands than the clouds round it. 0 is no taller.', 'gather'],
  towerShare: ['Cloud under tower spots', 'How much of the cloud grows into towers. 0 is none.', 'gather'],
  towerCluster: ['Towers follow dense groups', 'How much towers keep to the thickest groups. 0 spreads them everywhere.', 'gather'],
  towerCells: [MAP_CELL_LABELS.towerCells, "How wide a tower's spot is. Higher is wider towers, farther apart.", 'gather'],
  towerStorm: ['Storm types widen tower spots', 'How many more towers there are where the weather is stormy.', 'gather'],
  weatherScale: ['Weather field size (m)', 'How far it is from fair weather to showers in one sky.', 'weather'],
  weatherAmp: ['Weather field reach (levels)', 'How different the weather is from place to place at one moment. 0 is the same everywhere.', 'weather'],
  wetNarrow: ['Wet days narrow the field', 'How much alike the weather becomes everywhere on a wet day. 0 leaves it as varied as on a fair one.', 'mapWorkings'],
  weatherTower: ['The field widens tower spots', 'How many more towers stand where the weather is worse.', 'weather'],
  holdMean: ["Hold each deck's mean cover", 'How closely the amount of cloud is held to what the weather says. 0 lets it wander as the weather differs from place to place.', 'mapWorkings'],
  holdEnds: ["Hold eases in at a deck's ends", 'How gently the hold on the amount of cloud lets go where a sky is nearly clear or nearly full. Higher lets go sooner.', 'mapWorkings'],
  sheetScale: [MAP_CELL_LABELS.sheetScale, 'How wide the holes and thick places in a flat layer are.', 'mapWorkings'],
  mixContrast: ['Mix patches stretched even', 'How evenly the types in a layer share the sky. Lower gives the one in the middle most of it.', 'mapWorkings'],
  edgeMin: ['Edge band at a layer edge', 'How soft the edge is where a heap meets clear sky.', 'older'],
  edgeSpan: ["Edge band's widening", "How much softer a heap's edge gets as its layer's Edge softness goes up.", 'older'],
  wetFrom: ['Rain begins at level', 'How bad the weather must be before clouds begin to rain. Higher is fewer rainy days.', 'rain'],
  wetFull: ['Rain whole at level', 'How bad the weather must be before clouds rain their hardest. Higher is lighter rain on most days.', 'rain'],
  rainCore: ["A shower falls from its heap's core", 'How much of the edge of a showery heap stays dry underneath. 0 rains right out to its edge.', 'older'],
  rainTower: ['Towers rain harder', 'How much harder it rains under a tower than under a plain heap. 0 is the same.', 'older'],
  rainDepth: ['Depth that rains its whole rate (m)', 'How thick a cloud must be to rain its hardest. Higher leaves thin clouds with only a drizzle.', 'rain'],
  rainFollowsCloud: ['Rain follows the cloud overhead', 'How much rain keeps to the clouds. 1 rains only under a rain cloud; 0 rains everywhere at once.', 'rainWorkings'],
  rainFull: ['Rain needed for the heaviest look', 'How hard a cloud must rain before the rain looks its heaviest. Higher makes most rain look lighter.', 'rain'],
  rainFade: ['Rain eases over (s)', 'How slowly rain comes and goes as clouds pass over you. 0 is at once.', 'rain'],
  rainEvery: ['Rain read every (s)', 'How long between looks at the cloud over you. Higher follows a passing shower later.', 'rainWorkings'],
  rainRing: ['Rain coming read within (m)', 'How far round you the game looks for rain on its way.', 'rainWorkings'],
  wetFromRows: ["The world's rows say which levels rain", "How much a world's own weather list decides when it rains. 0 rains by one rule on every world.", 'rainWorkings'],
  rainEmbed: ['A rain deck rains through its heaps', 'How much a rainy grey sky rains under its lumps too. 0 leaves dry patches under them.', 'rainWorkings'],
  regionEdge: ["A place's region: edge (m)", 'How gradually the weather changes at the edge of a place that has its own.', 'mapWorkings'],
  regionCover: ["A place's region: cover", 'How cloudy a place with its own rain or snow is.', 'mapWorkings'],
  regionWet: ["A place's region: least wetness", 'How wet the clouds over a place with its own rain or snow are at least.', 'mapWorkings'],
  regionDustClear: ["A place's region: dust clears the low layers", 'How much of the low cloud a dust storm clears away over its place. 0 is none.', 'mapWorkings'],
  regionDustBelow: ["A place's region: dust clears under (m)", 'How high up a dust storm clears the low cloud away over its place.', 'mapWorkings'],
  orogHigh: ['More cloud over high ground', 'How much more cloud gathers over mountains. 0 is no more than elsewhere.', 'hills'],
  orogWind: ['More on windward slopes', 'How much more cloud gathers on the side of a hill the wind blows against. 0 is no more.', 'hills'],
  orogLee: ['Clearer in the lee', 'How clear the sky is on the sheltered side of a mountain. 0 is no clearer.', 'hills'],
  orogTower: ["The ground's lift widens tower spots", 'How many more towers grow where wind climbs a mountain. 0 is no more.', 'hills'],
  slopeReach: ['Slope read upwind (cloud m)', 'How long a slope must be to gather cloud. Higher lets only broad hills count.', 'mapWorkings'],
  leeReach: ['Lee read upwind (cloud m)', 'How far behind a mountain the clear sky reaches.', 'mapWorkings'],
  hScale: ['Height that counts as high (cloud m)', 'How high ground must be to count as a mountain. Lower lets hills gather cloud too.', 'mapWorkings'],
  slopeRef: ['Slope that counts as steep', 'How steep a slope must be to count in full. Lower lets gentle slopes gather cloud too.', 'mapWorkings'],
  baseTerrain: ['Bases follow the ground', "How much the clouds' undersides rise over high ground. 0 keeps them level.", 'hills'],
  groundSmooth: ['Ground read smoothed over (cloud m)', 'How broadly the land is felt by the clouds. Higher moves whole groups of cloud; 0 lets every small hill show in them.', 'mapWorkings'],
  orogRoom: ["Ground's rise takes its room here", 'Whether mountains only move cloud about or add to it. 1 moves it; 0 adds to it.', 'mapWorkings'],
};

/**
 * The map's numbers with no slider (the owner's word of 27 December): the heaps' own tops, which no cloud reads any more. Only the rain at the
 * camera does, and only with "Heaps draw the edge" above 0. They stand as they started, and the console and the tests still set them.
 */
export const MAP_NO_SLIDER: readonly string[] = ['restShare', 'topLow', 'heapCrease', 'creaseWidth', 'cellTurrets'];

/** The ships' ceiling's sliders (`src/vehicles/shipCeiling.ts`, the debug menu's Advanced group); each start and its reason are there. */
export const SHIP_CEILING_WORDS: Readonly<Record<'above' | 'least', readonly [string, string]>> = {
  above: ['Ships climb over the low deck', 'How far over the low clouds a ship may climb.'],
  least: ['Least ceiling', 'The lowest a ship may be stopped at, where the clouds are low or there are none.'],
};

/**
 * "Cloud scale"'s note (`cloudScale.ts`; `clouds({ tune: { scale } })`). Its start, 1, is every world's (the look the decks were set at); its
 * value is proportion against SWG's small worlds. The ground's say follows it too: `cloudMap.ts`' ground dials are cloud metres.
 */
export const SCALE_NOTE = 'How big this world\'s clouds and their weather are, all together. At 0.5 every cloud is half as wide, half as tall and half as high up, and smaller hills already gather cloud. The land, the haze and the wind on the ground stay as they are.';

/** The situations' sliders (`cloudSheets.ts`' `SHEET_TUNE`; each start and its reason are there): when each hour and each weather counts. */
const SITUATION_TUNE_WORDS: Record<SheetTuneKey, DialRow> = {
  morningAt: ['Morning: whole at', "The hour at which a type's Morning changes show in full.", 'hours'],
  morningWidth: ['Morning: hours either side', 'How long before and after that hour they still show.', 'hours'],
  afternoonAt: ['Afternoon: whole at', "The hour at which a type's Afternoon changes show in full.", 'hours'],
  afternoonWidth: ['Afternoon: hours either side', 'How long before and after that hour they still show.', 'hours'],
  eveningAt: ['Evening: whole at', "The hour at which a type's Evening changes show in full.", 'hours'],
  eveningWidth: ['Evening: hours either side', 'How long before and after that hour they still show.', 'hours'],
  moistPerLevel: ['Humid and Dry: moisture a level', 'How much damper worse weather makes the air. Higher turns the clouds humid sooner.', 'hours'],
  moistAt: ["Humid and Dry: the world's fair level", 'The weather at which a world is as damp or as dry as it is by nature. Higher makes the air drier.', 'hours'],
  windFloor: ['Windy: from', "How strong the wind up high must be before a type's Windy changes begin to show.", 'hours'],
  windFull: ['Windy: whole at', "How strong the wind up high must be before a type's Windy changes show in full.", 'hours'],
  afterSpan: ['After rain: fades over', "How long a type's After rain changes last once the rain has gone.", 'hours'],
  rainFrom: ['Raining: from a wetness of', "How wet a cloud must be before a type's Raining changes begin to show.", 'hours'],
  rainFull: ['Raining: whole at a wetness of', "How wet a cloud must be before a type's Raining changes show in full.", 'hours'],
  sizeEase: ['Sizes follow the weather over', 'How slowly the size and the lean of the clouds follow the weather. Lower is quicker, and the far clouds slide sideways while they change.', 'drift'],
};

/** The situations' strength dials for the debug menu and the lab (`clouds({ tune: { situations: { ... } } })`). */
export function situationDialGroups(): DialGroup[] {
  const dials: NumberDial[] = (Object.keys(SHEET_TUNE) as SheetTuneKey[]).map((k) => {
    const [min, max] = SHEET_TUNE_RANGE[k];
    const [label, note, place] = SITUATION_TUNE_WORDS[k];
    return { kind: 'number', key: `tune.situations.${k}`, label, note, ...dialMarks(`tune.situations.${k}`, place), min, max, step: stepOf(min, max), unit: k !== 'moistAt' && (k.endsWith('At') || k.endsWith('Width')) ? 'h' : k.startsWith('wind') ? 'm/s' : k === 'afterSpan' ? 's' : k === 'sizeEase' ? 'min' : '', get: () => SHEET_TUNE[k], set: (v: number) => CLOUDS_TUNE_HOOK.tune({ situations: { [k]: v } }) };
  });
  return [{ title: 'The situations', dials }];
}

/**
 * How a recipe slider reaches the clouds' own setter (`cloudRun.ts`' `tuneClouds`, which also asks for the preparation behind the
 * loading screen): handed in by the run as it loads, so this file stays free of the run. `bigHours`: what a "Big storm chance" makes on this world, in words, handed in the same way.
 */
export const CLOUDS_TUNE_HOOK: { tune: (o: Record<string, unknown>) => string[]; bigHours: (chance: number) => string } = { tune: () => ['the clouds are not loaded'], bigHours: () => '' };

/** The march's sliders' units. */
const MARCH_METRES: ReadonlySet<string> = new Set(['reach', 'lightReach', 'stormReach', 'cutMove', 'evenReach', 'fadeBase', 'seeBand', 'surfaceMatchM', 'nearStep', 'farStep', 'nearFogReach', 'steadyNear']);
const MARCH_UNITS: Readonly<Record<string, string>> = { cutTurn: '°', turnFull: 'rad', windFull: 'm/s', clockSpeed: '×', bakePeriod: 's', bakeFirstSweeps: '×', longReach: 'm' };

/** The look's sliders' units. */
const LOOK_UNITS: Readonly<Record<string, string>> = { shapeTile: 'm', warp: 'm', neutralFrom: '°', neutralTo: '°', droplet: 'µm' };

/** The give-way's sliders (`cloudDyn.ts`' `DYN_TUNE`; each start and its reason are there): its switch's two words, its rows and its units. */
const GIVE_SWITCH = ['off', 'on'] as const;
const GIVE_WORDS: Record<keyof typeof DYN_TUNE, DialRow> = {
  on: ['Clouds give way under load', 'Draws the clouds softer for a while when the computer cannot keep up. Off keeps them as sharp as they are set.', 'players'],
  fps: ['Frame aimed at', 'How many frames a second the clouds make room for. Higher softens them sooner.', 'players'],
  traceLeast: ['Smallest cloud picture', 'How soft the clouds may get when the computer cannot keep up. Lower is softer and helps more.', 'often'],
  over: ['Over the frame before giving way', 'How far behind the computer may fall before the clouds soften. Higher waits longer.', 'giving'],
  mainShare: ["Main thread's share that holds them", 'How much of a slow frame may be other work before the clouds are left alone, since softer clouds would not help. Higher softens them more often.', 'giving'],
  cardShare: ["Clouds' share of the overrun that lets them", 'How much of the delay must be the clouds\' own before they soften. Higher leaves them alone more often; 0 never asks.', 'giving'],
  calm: ['Calm before a raise', 'How long the game must run well before the clouds sharpen again.', 'giving'],
  calmMost: ['Longest calm', 'The longest the clouds may wait before they sharpen again, when they keep going back and forth.', 'giving'],
  panic: ['Frames at twice the frame for a panic', 'How many very slow frames in a row make the clouds go straight to their softest.', 'giving'],
  cardEvery: ["Clouds' card time taken every", "How often the clouds' own cost is measured. Higher is less often.", 'giving'],
  bandFrom: ['March in bands from a frame of', 'How slow one frame must be before the clouds are drawn in pieces, so that the card does not give up. The picture is the same.', 'giving'],
  bandSafe: ['Try the march whole under a banded frame of', 'How quick a frame in pieces must be before the clouds are tried whole again. 0 never tries.', 'giving'],
  bandRetry: ['Bands before a try of the march whole', 'How long the clouds stay in pieces before the first try of drawing them whole.', 'giving'],
};
/** The controller's dials drawn in "A stuck frame": the bands' guard's, which acts whatever the give-way's switch says. */
const STUCK_KEYS: readonly (keyof typeof DYN_TUNE)[] = ['bandFrom', 'bandSafe', 'bandRetry'];
const GIVE_UNITS: Readonly<Record<string, string>> = { fps: '/s', calm: 's', calmMost: 's', bandFrom: 'ms', bandSafe: 'ms', bandRetry: 's', cardEvery: 'frames' };

/**
 * The march's dials kept in "Cloud shadows", in its order after the shadow on the ground: the shadow on lower clouds, its reach and the
 * light it lets through, then the sky's light under higher clouds and a deck's underside as that light.
 */
const SHADOW_MARCH_KEYS: readonly (keyof typeof CLOUD_TUNE)[] = ['longShadows', 'longReach', 'longDiffuse', 'openness', 'deckSky'];
/** The march's dial kept in "The look", right after the octaves' last (`octaveBase`), since it is the octaves' deep light: its key is the march's. */
const LOOK_MARCH_KEYS: readonly (keyof typeof CLOUD_TUNE)[] = ['deepLight'];
const LOOK_MARCH_AFTER: keyof typeof CLOUD_LOOK = 'octaveBase';

/** The clouds' shadow on the ground and everything lit (`cloudSun.ts`). */
const SHADOW_STRENGTH_WORDS: DialRow = ['On the ground and everything lit', "How dark the clouds' shadow is on the ground, buildings and people. Lower is a lighter, softer shadow; 0 is none.", 'shadows'];

/** The march's and the look's groups (made once a call; the menu asks once). */
export function marchDialGroups(): DialGroup[] {
  const dialOf = (k: keyof typeof CLOUD_TUNE): Dial => {
    const [label, note, place] = MARCH_WORDS[k];
    const marks = dialMarks(`tune.march.${k}`, place);
    if (SWITCH_KEYS.has(k)) return { kind: 'choice', key: `tune.march.${k}`, label, note, ...marks, choices: ON_OFF, get: () => ON_OFF[CLOUD_TUNE[k] > 0.5 ? 1 : 0], set: (v: string) => tuneMarch({ [k]: v }) };
    const [min, max] = CLOUD_TUNE_RANGE[k];
    // The most steps are whole (the march's loop counts them); every other dial takes its range's step.
    const step = k === 'raisedSteps' || k === 'raisedStepsHorizon' || k === 'lightCone' || k === 'marchBands' || k === 'liveSteps' ? 1 : stepOf(min, max);
    const d: NumberDial = { kind: 'number', key: `tune.march.${k}`, label, note, ...marks, min, max, step, unit: MARCH_METRES.has(k) ? 'm' : (MARCH_UNITS[k] ?? ''), get: () => CLOUD_TUNE[k], set: (v: number) => tuneMarch({ [k]: v }) };
    // (The shadow on lower clouds' reach, kept in metres as its key, said in km beside them.)
    if (k === 'longReach') d.text = (v: number) => `${Math.round(v / 100) / 10} km`;
    return joinNumber(d, CLOUD_STARTS, k);
  };
  const march: Dial[] = (Object.keys(CLOUD_TUNE) as (keyof typeof CLOUD_TUNE)[]).filter((k) => !SHADOW_MARCH_KEYS.includes(k) && !LOOK_MARCH_KEYS.includes(k)).map(dialOf);
  const look: Dial[] = (Object.keys(CLOUD_LOOK) as (keyof typeof CLOUD_LOOK)[]).flatMap((k): Dial[] => {
    const [min, max] = CLOUD_LOOK_RANGE[k];
    const [label, note, place] = LOOK_WORDS[k];
    const d: NumberDial = { kind: 'number', key: `tune.look.${k}`, label, note, ...dialMarks(`tune.look.${k}`, place), min, max, step: stepOf(min, max), unit: LOOK_UNITS[k] ?? '', get: () => CLOUD_LOOK[k], set: (v: number) => tuneLook({ [k]: v }) };
    // ("Deep light" right after the octaves' last dial.)
    return k === LOOK_MARCH_AFTER ? [d, ...LOOK_MARCH_KEYS.map(dialOf)] : [d];
  });
  // The clouds give way under load (`cloudDyn.ts`): its switch as two buttons, its numbers as sliders.
  const giveOf = (k: keyof typeof DYN_TUNE): Dial => {
    const [label, note, place] = GIVE_WORDS[k];
    const marks = dialMarks(`tune.give.${k}`, place);
    if (k === 'on') return joinChoice({ kind: 'choice', key: `tune.give.${k}`, label, note, ...marks, choices: GIVE_SWITCH, get: () => GIVE_SWITCH[DYN_TUNE[k] > 0.5 ? 1 : 0], set: (v: string) => tuneDyn({ [k]: v === GIVE_SWITCH[1] ? 1 : 0 }) }, GIVE_STARTS, k, GIVE_SWITCH);
    const [min, max] = DYN_TUNE_RANGE[k];
    const step = k === 'panic' || k === 'fps' || k === 'bandFrom' || k === 'bandSafe' || k === 'cardEvery' ? 1 : stepOf(min, max);
    return joinNumber({ kind: 'number', key: `tune.give.${k}`, label, note, ...marks, min, max, step, unit: GIVE_UNITS[k] ?? '', get: () => DYN_TUNE[k], set: (v: number) => tuneDyn({ [k]: v }) }, GIVE_STARTS, k);
  };
  const give: Dial[] = (Object.keys(DYN_TUNE) as (keyof typeof DYN_TUNE)[]).filter((k) => !STUCK_KEYS.includes(k)).map(giveOf);
  // "Cloud shadows", every shadow the clouds cast, together: on the ground and everything lit (`cloudSun.ts`), on lower clouds, its reach and
  // the light under decks, and the sky light under higher clouds with a deck's underside lighting the cloud below (the march's keys).
  const shadows: Dial[] = [
    { kind: 'number', key: 'tune.shadow.strength', label: SHADOW_STRENGTH_WORDS[0], note: SHADOW_STRENGTH_WORDS[1], ...dialMarks('tune.shadow.strength', SHADOW_STRENGTH_WORDS[2]), min: CLOUD_SHADOW_RANGE.strength[0], max: CLOUD_SHADOW_RANGE.strength[1], step: stepOf(CLOUD_SHADOW_RANGE.strength[0], CLOUD_SHADOW_RANGE.strength[1]), unit: '×', get: () => CLOUD_SHADOW_TUNE.strength, set: (v: number) => tuneShadow({ strength: v }) },
    ...SHADOW_MARCH_KEYS.map(dialOf),
  ];
  // The march's group stays first (the console's and the suites' place for it); the one list has its own order (`cloudDialGroups`).
  return [
    { title: 'The march', dials: march },
    { title: 'The clouds give way', dials: give },
    { title: 'The look', dials: look },
    { title: CLOUD_SHADOWS_GROUP, dials: shadows },
    { title: 'A stuck frame', dials: STUCK_KEYS.map(giveOf) },
  ];
}

/** "Cloud shadows"' title. */
export const CLOUD_SHADOWS_GROUP = 'Cloud shadows';
