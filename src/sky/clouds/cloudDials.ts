// The march's and the look's sliders for the debug menu's `clouds` (the GPU port's pass 3, wave 1, maker V): every number of
// `CLOUD_TUNE` (`cloudTune.ts`) and `CLOUD_LOOK` (`cloudShape.ts`) as a dial, each set through the helper's own setter
// (`tuneMarch`, `tuneLook`), its key the helper's argument path (`clouds({ tune: { march: { trace } } })`), so a slider moved
// copies out as the line that keeps it. Feel is the owner's: these are his to move. Pure.

//
// The lab and the debug menu draw ONE list (`cloudDialGroups`, the lab-and-menu build of 3 December): the same groups, labels, notes,
// order and ranges in both, the scale, the type curves and each type's sheets by situation included, so the two can never drift.
// Every label is plain words (the key stays the console's). The menu adds one group at the end, Advanced, for what the game reads and
// the lab does not show (the stack and its layers, the map's tune, the ships' ceiling: `cloudRun.ts`' `cloudDialSet`).

import type { Dial, DialGroup, NumberDial } from '../../ui/dials.ts';
import { CLOUD_TUNE, CLOUD_TUNE_RANGE, ON_OFF, tuneMarch } from './cloudTune.ts';
// Row 24a's item 8: the clouds' shadow's dials.
import { CLOUD_SHADOW_RANGE, CLOUD_SHADOW_TUNE, tuneShadow } from './cloudSun.ts';
import { DYN_TUNE, DYN_TUNE_RANGE, tuneDyn } from './cloudDyn.ts';
import { CLOUD_LOOK, CLOUD_LOOK_RANGE, tuneLook } from './cloudShape.ts';
import { CLOUD_TYPES, CLOUD_TYPE_WORDS, type CloudTypeId } from './cloudLayers.ts';
import { PROFILE_LOOK, PROFILE_LOOK_RANGE, tuneProfile } from './cloudProfile.ts';
import { RECIPE_RANGE, RECIPE_TUNE, type RecipeDial } from './cloudRecipe.ts';
// The situations' strength dials, and each type's sheets by situation.
import {
  SHEET_KEYS,
  SHEET_KEY_NOTES,
  SHEET_KEY_WORDS,
  PAGE_OF_TYPE,
  SHEET_PAGE_KEYS,
  SHEET_TUNE,
  SHEET_TUNE_RANGE,
  SHEET_TYPES,
  SHEETS,
  SITUATIONS,
  SITUATION_NOTES,
  SITUATION_WORDS,
  SK,
  baseOf,
  changeHeld,
  changeOf,
  clearSheetBase,
  clearSheetChange,
  setSheetBase,
  setSheetChange,
  sheetRangeOf,
  situationTakes,
  type SheetKey,
  type SheetTuneKey,
  type SheetType,
} from './cloudSheets.ts';
import { CLOUD_SCALE, CLOUD_SCALE_RANGE } from './cloudScale.ts';
// Step 3: the Storms tab's dials.
import { STORM_CEILING_RANGE, STORM_RANGE, STORM_TUNE, STORM_WORLD, stormPartMinutes, type StormDial } from './cloudStorm.ts';
import { HERO_RANGE, HERO_SKIN, HERO_TUNE, PIECE_WORDS, type HeroDial } from './cloudHero.ts';
import { BIG_WORLD } from './cloudHeroWeather.ts';

/** A slider's step from its range: whole numbers over a hundred, halves over ten, hundredths below, thousandths under one. */
function stepOf(min: number, max: number): number {
  const span = max - min;
  return span > 10000 ? 100 : span > 100 ? 1 : span > 10 ? 0.5 : span > 1 ? 0.01 : 0.001;
}

/** What each dial does, in a line (the slider's note): the start and its reason are in the dial's own comment. */
const MARCH_NOTES: Record<keyof typeof CLOUD_TUNE, string> = {
  trace: "the trace's share of the display each way (1: the display's own size, one pixel of each four by four marched a frame)",
  rayBudget: 'the most rays marched a frame; a larger display shrinks its trace to it',
  reach: 'metres the march reaches; past it the sky is clear',
  lightReach: 'metres the light march looks toward the light',
  minTransmittance: "a ray ends when this little gets through, and what gets through any cloudy ray is eased to nothing as it nears this (a stopped ray hides what is behind it whole): more dims every cloudy ray by up to this over one less this of what is behind (0.25 at 0.2)",
  jitter: "on (1): every even sample sits into its own step by its pixel's place, its Bayer value turned round by its tile ('Offset differs per tile') and sized by 'Sample offset into its step', none near you ('Steady samples within'); every far sample by its blue-noise value plus the far phase. Off (0): every even sample at its step's start, every far one at its middle",
  evenReach: "the most of its bands a ray marches in even steps, metres times the clouds' scale; its steps spread evenly over it (12 km, his); past it the far steps go on to the reach",
  grow: "past the even steps, a far step is this share of its distance from the lens (1.6%, his eye's); smaller is finer and takes more steps (where they would run out the far steps grow just enough to reach the end)",
  nearStep: "past the even steps, the shortest far step, metres times the clouds' scale (30). It acts only where it is more than the share's step at the join, the share times the even reach (192 m at the starts): below that it changes nothing unless the share or the even reach is lowered",
  farStep: "past the even steps, the longest far step, metres times the clouds' scale (900: a longer one steps over a layer's clouds)",
  farSteps: 'past the even steps, the most far steps a ray takes (128, all the loop has room for); fewer is cheaper, and where they would run out the far steps grow coarser to reach the end',
  stepGrowth: "past the even steps, the most a far step may grow over the one before, a share (0.1): the far steps, their noise's read floor and their jitter ease in from the even step over some fifteen to twenty-five steps; larger eases faster (10 is near the join as it stood), smaller spends more far steps. The even part's Bayer share still gives way to the far part's blue noise at the join",
  startShare: 'how far into its own step a sample may sit, a share of the step times its place\'s Bayer value over sixteen, turned round by its tile\'s (\'Offset differs per tile\') and faded to nought near you (\'Steady samples within\') (1: anywhere in the step, a fine dither in place of the even steps\' slices; 0 every step\'s start)',
  tileShift: "how far each four by four tile's offsets are turned round from the others', in whole sixteenths of a step by the tile's own blue-noise value, held still (1: the tiles at all sixteen turns, so the rays drawn in one frame do not share one offset; each tile still covers the sixteen even places of a step. It moves in sixteenths, nothing under 1/16. 0: every tile takes the frame's one offset). 'Steady samples within' (next) fades the offset this sets by distance: none within it, this whole from twice it. Nothing while 'Sample offset into its step' is 0 or 'Start offset by the frame' is off",
  steadyNear: "within this of you the even samples sit at their steps' starts on every frame, so the fog round you and the ship is sampled the same way on every frame; past it the offset fades in, whole at twice this (300 m to start, the most, times the clouds' scale). The offset it fades is the one 'Offset differs per tile' (above) sets, which alone sets it past twice this. Keep it at or above 'Near fog reach', or the fog between the two moves with the offset again (a beat over the whole picture with 'Offset differs per tile' at 0, a fine flicker with it on). More holds more of the near clouds still, with their step lines (as at an offset of 0); 0 gives every sample its tile's offset. Nothing while 'Sample offset into its step' is 0 or 'Start offset by the frame' is off",
  fadeElev: "his fade's strength: the clouds' opacity times (1 - exp(-this (s + 0.1)))^3, s the next dial over the cloud's distance; more fades less",
  fadeBase: "the height his fade was made for, metres times the clouds' scale (1,500, his): from the ground under a deck this high, s is the ray's elevation's sine, his",
  seeBand: "where a cloud meets a see-through thing (a fall, mist, smoke, glass, rain, a bolt, a trail, a glow), metres either side of the cloud's mean distance over which the thing goes from lying over the cloud, covering it by its own opacity, to being covered by it (250 to start, times the clouds' scale): narrower is sharper and a bolt may pop entering a cloud, wider leaves a thing behind a thin cloud some of its light and dims a thing standing just in front of a cloud; never more than the cloud's own distance, so in a cloud your own bolts stay in front of it; 0 a step at the mean",
  freshWind: 'the new ray a marched pixel takes at full wind (calm air takes it whole nearer than the even reach; farther off, at most the next dial)',
  freshFar: "the most of its new ray a marched pixel takes where its cloud stands farther off than the even reach (0.25): the far steps' sample moves on each time a pixel is marched, so the far clouds are a blend of marches. By distance, so a far deck drawn in even steps takes it too (a high deck seen from the ground), where it only slows the history. Less is smoother at rest and slower to follow what changes far off; at 1 a far pixel takes its new ray as a near one does (the far sample still moves on). Sky just uncovered takes its next ray as a near pixel whatever this says while \"Uncovered sky takes its next ray\" is on",
  nearFogFresh: "the least of its new rays a pixel takes where fog stands round the camera (the rays it takes met cloud within the near fog's reach, below, or their first step where that is longer, and reach past it; where only some of them did, that share of this): 0.5. Its history is placed past that fog, which has no outline a history could keep, so the fog's own change as you fly through it (thinning toward a cloud's edge) is followed by this share; more follows it faster and shows more of each frame's grain, 0 leaves such a pixel to the shares above",
  nearFogReach: "how far round you the fog counts as near (60 m, times the clouds' scale): a ray that enters cloud within this leaves the fog within it out of the place its history is read from, and is marked as in fog where it reaches past it (the share above). Looking up through a deck a ray's first step is only 6 to 17 m, and a cut there let the sun's glow streak as you moved inside a cloud; 60 m is the try your eye passed. More leaves out more fog and marks more rays beside a cloud's flank or under a deck; 0 is the first step alone",
  staleCalm: "an unmarched pixel's lean toward this frame's rays a frame in calm air, and its least",
  staleWind: '...at full wind',
  staleMost: '...its most, with the turn',
  turnShare: 'the lean added at a full turn',
  turnFull: 'the turn a frame, radians, at which that is whole',
  windFull: 'the wind, metres a second, at which the wind share is whole (the share the root of the wind over this)',
  depthMatch: "how near a trace texel's depth must be a pixel's, a share of its distance",
  surfaceMatch: "how near the surface a pixel's history was marched against must be the one its ray meets now, a share of its distance (else the history is not used there: no ghost over a character or a hull, no hole where one stood)",
  surfaceMatchM: '...plus this many metres (and the camera\'s own move that frame)',
  ownSurface:
    "on: each of the sixteen texels a pixel's history is read from counts only where it was marched against this pixel's surface, and a pixel any of whose texels stood on another surface reads the four round it of its own surface, so a tree, a ship or a body moving past cloud takes none of the cloud behind it at its edge and a still one leaves no dark wake as the cloud slides past (off: all sixteen, as before)",
  nextRay:
    "on: a pixel whose history holds none of its own marches since it was uncovered (sky coming out from behind a tree, a ship or a body) takes its next own ray as a near pixel does, so the soft patch behind them against far cloud comes back within 16 frames instead of some 80, showing that march's far grain there until the next (off: far pixels take at most the new ray kept far off, as before)",
  gapRays:
    "on: where none of the four rays marched round a pixel this frame met its surface and it sees past what they met (sky through a gap in leaves narrower than the rays' four-pixel lattice), the twelve rays round them are read too, so the gap takes the sky's cloud and not a leaf ray's empty air, which showed the bright sky behind the cloud as a white dot until the pixel's own march (off: the nearest of the four whole, as before)",
  // Pass 3, wave 2 (maker T): the tier's steps, the fill-in, the storm reach and the fade.
  lightExtra: "Ultra's eighth light step on (1) or off (0) (the tier sets it)",
  reuse: 'the fill-in: one pixel of each four by four marched a frame, the rest from history (1), or every pixel every frame (0)',
  reactive: 'how hard a cloud tells the edge smoothing to trust the new frame',
  stormReach: 'metres a layer holding towers or storms reaches',
  towerReach: "1: a heap deck whose towers the map's tower factor raises reaches as far as a storm's; 0: storm types alone",
  fade: "the share of each layer's reach over which its clouds fade out",
  // Pass 3, W2a ("no fur"): the sampling and the history over frames.
  cutMove: 'metres a frame the camera moves past which the history resets',
  cutTurn: 'degrees a frame it turns past which the history resets',
  cutZoom: 'the zoom ratio a frame past which the history resets',
  // The most steps a ray takes, and the clouds' clock.
  raisedSteps: 'the most steps a ray looking straight up takes (the tier sets it; they never give way under load: fewer, longer steps make near clouds pulse)',
  raisedStepsHorizon: 'the most steps a ray along the horizon takes (the tier sets it; they never give way under load either)',
  clockSpeed: "the clouds' own clock, times real time, so you can watch them drift, the weather change and storms be born, grow, rain and die (1: the shared clock itself; this machine's alone)",
  // Step 6 (the clouds cost less): the light's reads; the quality tier sets them (High's and Ultra's are every read).
  lightCone: "how many of the light march's six cone reads each lit sample takes, 3 to 6 (fewer is cheaper and its light coarser: the cone read in fewer, longer steps; the quality tier sets it; each count is a program of its own, drawn once it has been built a moment later)",
  // Step 6b (the Mac lost its device at Ultra): the march's submissions.
  marchBands: "the march drawn in this many bands of rows, each its own submission to the card, so no one submission holds the whole march (a system's watchdog ends work that runs too long and the device goes with it); the picture is the same to the bit at any count; the quality tier sets it (4 at Ultra, else 1), and they are drawn only while a frame is stuck past the mark in 'A stuck frame' (150 ms)",
  // Row 24a (the light bake): its switch, its live steps and cadence; and its close's "Cloud shadows" (the shadows on lower clouds and
  // the sky light under higher clouds, drawn in their own group beside the clouds' shadow on the ground: `marchDialGroups`).
  lightBake: "on: the light march's steps past 180 m read from two grids baked on the card a little at a time, one read for every layer at once (cheaper, and what casts the clouds' shadow on the ground and lets the shadows on lower clouds and the sky light under higher clouds be); off: today's light march and the client's grey tile on the ground; a program each, built a moment later",
  liveSteps: "with the light bake, the light steps each lit sample takes itself before its one read, 1 to 3 (the cone's first three, to 180 m: the rims and the glow); the quality tier sets it (High 3, Medium 2, Low 1); a program each",
  bakePeriod: 'the light bake made whole again every this many seconds by the clock (a share of it each frame); longer is cheaper, and what it bakes (which rides the lowest deck\'s wind) follows the sun\'s move, the clouds\' own change and the higher decks\' faster wind later (2)',
  bakeRealClock: "on: the light bake keeps its period by the wall clock at any frame rate; off: the game's own clock, which stops counting past a twentieth of a second a frame, so under 20 frames a second the bake runs slower (off to start). On, under 20 fps the bake's light trails the sun's move and the higher decks by half as much, at about twice the bake's rows a frame there; a frame counts at most an eighth of the period, so a stall bakes no more than that",
  bakeKeep: "on: the light bake keeps what it has baked through a change of the window's size, and through a gap shorter than its period when the clouds were not drawn (the gap one long frame, what came into its grids handed over), so the far ground's cloud shadow no longer drops to the client's grey tile for 4 s after them (a resize read on the PC: none on, 4 s off); a teleport, a new world, a change of the layers or of which deck is the lowest drawn, the light handed over at dusk or the clouds stood down still start it again; off to start, as before",
  bakeFirstSweeps: "how much faster the light bake works while it starts again after a cut (a teleport, a resize, a ship room, a change of the layers or of which deck is the lowest drawn, the light handed over at dusk), times its usual pace: 1 to start, 4 s of the client's grey tile on the far ground before the clouds' shadow comes back (read on the PC after a resize); 2 makes it 2 s, 4 makes it 1 s, each at that many times the bake's rows a frame for those seconds",
  longShadows: "how much of the cloud past the light march's reach (\"Light march reach\", 1.8 km to start) toward the sun shades the clouds below and behind it: a high deck or an anvil casts the sun's shadow on the clouds below, their light coming through grey by \"Light under decks\"; 1 (to start) is full strength with the sun straight overhead, less as it sinks (most worlds' noon keeps 0.7 or more of it, Hoth's 0.36), a tenth near the horizon, where the whole depth would be black (by night, the moon's height), 0 none, the clouds lit as before; a move shows over the light bake's next round (2 s); needs the light bake",
  longReach: "how far toward the sun the bake gathers the cloud that shades lower clouds, and the ground's shadow with it; more is farther, as far as the clouds' top or the edge of the baked square, 128 km across (150 km, to start, stops almost nothing short of there); less makes the bake cheaper under a low sun; needs the light bake",
  openness: "not the sun's shadow: how much higher clouds dim the sky's own light on the clouds beneath them; more is more shade, 0 none (1, the cloud above as deep as it is); needs the light bake",
  longDiffuse: "the sun's light that comes through the clouds shading a lower cloud scattered (as under an overcast or behind a storm), so a cloud there is dim grey with its shape and not black; 1 (to start) as much as a slab of cloud lets through, the slab as deep as 'On lower clouds' counts it (its whole depth only with the sun overhead), 0 none, the shadow black; nothing while 'On lower clouds' is at nought; needs the light bake",
  deckSky: "where a higher deck covers the sky over a cloud, the sky's own light the deck lets through lights the cloud from above (a low layer under an overcast goes flat grey from above); 1 as the deck lets it through (to start), 0 none, the sky light as before; nothing while 'Sky light under higher clouds' is at nought (the deck is that dial's); needs the light bake",
  deepLight: "the light deep inside a cloud (a heart, a shaded side) as light really soaks through cloud, falling slowly with the depth, where multiple scattering's octaves fall to dark; the brighter of the two is drawn, so lit edges, the silver lining and the glow round the sun stay the octaves' (at the octaves' starts: turned down, it takes over nearer the skin), and with 'On lower clouds' more cloud toward the sun only dims a deep cloud; 1 the whole (to start), 0 the octaves alone, as before; between, the curve's light at that share, and below 1 more cloud toward the sun can brighten a deep cloud again",
};

const LOOK_NOTES: Record<keyof typeof CLOUD_LOOK, string> = {
  shapeTile: "metres the map read's warp is framed by, for a layer of cumulus cells (its swirl repeats over four of these, more for larger cells): the warp's swirl size",
  tallness: "the map read's warp tile's height against its width: more, the warp turns more slowly up a column",
  droplet: "the clouds' water droplets' size in micrometres, which sets the light they scatter once: bigger, a sharper forward spike (a tighter silver lining toward the sun) and darker lit sides; deep in, the deep light a little brighter (the fit holds 5 to 50)",
  spikeMost: "the droplets' forward spike's sharpness at most: it acts only below the spike their size gives (0.971 at 5 micrometres, 0.998 at 50), so above that the slider moves nothing; lower it if the sun's surround ever sparkles",
  albedo: 'how much of the light a droplet scatters rather than takes',
  octaveExtinction: "each octave of multiple scattering's light extinction",
  octaveLight: "each octave of multiple scattering's share of the light",
  octavePhase: "the share of the droplets' phase each octave of multiple scattering keeps (its power by the octave), the rest scattered evenly: 0 every octave even, 1 each keeps the whole phase",
  powder: 'how dark thin edges facing away from the light are',
  ambient: "the share of the sky's light that reaches the clouds (their shaded sides)",
  belly: "a layer's base's ambient against its top's",
  cone: "the light march's cone, a share of the distance",
  nightDrama: "the share of the night's floor (the land's light from the whole sky) the clouds take: 0 a real night (clouds only as stars missing), 1 lit as the land is",
  // The look wave, round 1: light that knows its depth in the cloud.
  rim: "a sharp forward lobe's share, added on top of the droplets' own spike: a brighter silver rim before the sun (0 the droplets' lining alone)",
  rimSharp: "the rim lobe's eccentricity: how thin the rim is",
  rimLow: "the rim's extra share at a low sun: the brighter sunset rim",
  glow: "the inner glow of a cloud's deep heart with the sun ahead",
  skyAbove: "how strongly the cloud above a sample takes the sky's light away (dark bellies and storm bases)",
  skyFill: "the share of a cell's column above counted as cloud for the sky's light",
  skyLeast: "the least of the sky's light left under the thickest cloud",
  skyBorrow: "how the light march's depth takes the sunward sky away from a shaded side (two colours at dusk)",
  // The look wave, round 2: lean and changing edges, the lit colours, the moon.
  lean: 'metres a cloud leans downwind per metre up, at a 10 m/s wind',
  warp: "metres the map's read is warped sideways up each column (lobed towers, no straight-edged gaps)",
  rainBelly: "optical depth added under a tall column's lowest third (darker rain bellies)",
  sunNeutral: "by day, the share the clouds' sunlight is taken toward neutral white",
  neutralFrom: 'degrees of sun down to which that white balance holds whole',
  neutralTo: "degrees of sun by which it has eased out to the sun's own colour",
  duskAmbient: "the clouds' ambient at a low sun, a share (measured: it does not turn the pink lit sides orange)",
  moonLight: "the moon's light on the clouds, a factor (silver moonlit edges)",
  // The look wave, round 3: a lit face as bright as a cloud's.
  octaveGain: "multiple scattering's strength, a factor on its octaves (bright lit faces; 1 round 2's, with 'Deep light' at 0)",
  airFront: 'the air between the eye and a cloud, a share (its violet at dusk is what turns lit sides pink; 1 as the air makes it)',
  // The colour wave (pass 3, W1): the shade.
  octaveBase: "the octaves' light at a layer's base against its top (the demo's ramp; 1 none)",
  groundBounce: "the sunlit ground's light thrown up into a cloud's base, a share of its radiance (0 none)",
};

/** The shape proof: what each of the extinction's and the light by depth's dials does, in a line (its start and reason are in `cloudProfile.ts`). */
const PROFILE_NOTES: Record<keyof typeof PROFILE_LOOK, string> = {
  sigma: 'extinction a metre at a density of one: how quickly a path into a heart turns opaque (thin edges stay see-through)',
  ambientDepth: "how much the sky's light falls with depth into a cloud (creases and a heart dark in shade; 0 none)",
  ambientPower: 'that fall as one less the depth to this power',
  ambientLeast: "the least of the sky's light kept at a heart",
  glow: "the glow of light scattered many times, by depth into a cloud (a lit heart, dark rims; 0 none)",
  glowPower: 'the glow by depth is the depth into the cloud to this power',
  glowBase: "the glow at a layer's base against its top",
  relaxAway: "the glow's extinction looking away from the sun, a share of the light march's depth",
  relaxToward: "...and looking toward it deep inside (the light behind a sheet of cotton)",
  todayGlow: "the light's inner glow's share (the look's glow), beside the glow by depth (1 its whole)",
};

/** The extinction's and the light by depth's dials in words (the key stays the console's: `clouds({ tune: { profile: { sigma } } })`). */
const PROFILE_LABELS: Record<keyof typeof PROFILE_LOOK, string> = {
  sigma: 'Extinction',
  ambientDepth: 'Sky light falls with depth',
  ambientPower: "Sky light's fall power",
  ambientLeast: 'Least sky light at a heart',
  glow: 'Glow by depth',
  glowPower: "Glow's power",
  glowBase: 'Glow at the base',
  relaxAway: 'Glow away from the sun',
  relaxToward: 'Glow toward the sun',
  todayGlow: 'Inner glow share',
};

/**
 * The extinction's and the light by depth's group: every one of its dials, each through its own setter (`tuneProfile`), so a moved
 * slider copies out as the line that keeps it (`clouds({ tune: { profile: { ... } } })`). These are read by every cloud, the cut's.
 */
export function profileDialGroups(): DialGroup[] {
  const look: Dial[] = [];
  for (const k of Object.keys(PROFILE_LOOK) as (keyof typeof PROFILE_LOOK)[]) {
    const [min, max] = PROFILE_LOOK_RANGE[k];
    look.push({ kind: 'number', key: `tune.profile.${k}`, label: PROFILE_LABELS[k], note: PROFILE_NOTES[k], min, max, step: stepOf(min, max), unit: '', get: () => PROFILE_LOOK[k], set: (v: number) => tuneProfile({ [k]: v }) });
  }
  return [
    {
      title: 'The light by depth',
      note: "Every cloud's extinction and its light by its depth inside (the ambient falling into a heart, the glow of light scattered many times), read by the cut on our map, which draws every layer but the high ice (its light is on the Cirrus page of Type sheets). The glow adds to the octaves' light, so deep in, wherever 'Deep light' (The look) gives more, it no longer reaches the picture. One type alone: clouds({ layers: [{ name: 'alone', types: ['cumulus'], cover: [0.4, 0.4, 0.4, 0.4, 0.4] }] }), any of the eleven by name; clouds({ reset: true }) puts the world's own back.",
      dials: look,
    },
  ];
}

/**
 * Each type's height curve, as the cut reads it (`tune.recipe.<type>From` and `To`, His recipe's shared start that each type's sheet
 * reads until he moves it there). One page a sheet, for the types with a curve of their own; the lab shows the pages of the types it
 * laid. The alto types take stratocumulus's (`cloudRecipe.ts`' record of each type's curve dials), whose page holds it, and the high ice
 * types have no height to curve (a flat sheet), so neither has a page.
 */
export function typeCurveGroup(): DialGroup {
  const dials: NumberDial[] = [];
  for (const t of CLOUD_TYPES) {
    if (!RECIPE_CURVE_KEYS.has(`${t}From` as RecipeDial)) continue;
    for (const end of ['From', 'To'] as const) {
      const k = `${t}${end}` as RecipeDial;
      const [min, max] = RECIPE_RANGE[k];
      dials.push({ kind: 'number', key: `tune.recipe.${k}`, label: RECIPE_LABELS[k], note: RECIPE_NOTES[k], min, max, step: stepOf(min, max), unit: '', page: [t], get: () => RECIPE_TUNE[k], set: (v: number) => CLOUDS_TUNE_HOOK.tune({ recipe: { [k]: v } }) });
    }
  }
  return {
    title: 'The type curves',
    note: "Each type's height curve in the cut, shares of its column: where its top starts to thin and where it is gone (each type's sheet reads them until moved there). Altocumulus and altostratus take stratocumulus's; cirrus, cirrocumulus and cirrostratus have none, being a flat sheet of ice (their sliders are the Cirrus page of Type sheets).",
    facets: [{ label: 'Type', choices: CLOUD_TYPES.map((t) => ({ id: t, label: CLOUD_TYPE_WORDS[t] })) }],
    dials,
  };
}

/**
 * The cut's dials (the one model of 3 December, after the method of the 2016 Stingray clouds plugin and post; `cloudRecipe.ts`):
 * what each does, what he sees at each end, its start and its reason. "His" is the plugin's own number, from the notes' "Exact
 * addenda"; feel is the owner's. Every dial reads more = more of its label.
 */
export const RECIPE_NOTES: Record<RecipeDial, string> = {
  dilate:
    "the shape volume's red: its Perlin dilated by its Worley. 0: all Perlin, soft fluffy masses; 1: all Worley, round billowy cells. His 0.3, the number he calls the most important. Moved, the shape volume bakes again behind the loading screen (a few seconds), and the cover's calibration follows it (its table has a row every tenth)",
  shapeTile: "metres the shape volume repeats over (isotropic, read at world height, so a cloud's walls and height come from it): small, many small clouds; large, few big masses. His some 16,667 (its Perlin's features some 4 km, its Worley's cells 2.8 km, 1.4 km and 700 m)",
  detailTile: "metres the detail volume repeats over: small, fine billows on the edges; large, coarse lumps. His some 2,778 (a sixth of the shape's; its cells some 280, 185 and 140 m)",
  curlTile: "metres the swirl picture repeats over (2D, read at the horizontal place): small, tight curls in the edges; large, broad sweeps. His some 1,667 (a tenth of the shape's)",
  curlReach: "metres the swirl moves the billows' read at a column's base, less toward its top: 0, the billows as they come; more, the edges curl and streak. His 0.025 of a billow tile, some 69 m",
  erodeLow:
    "Carving (low erode): how hard the shape's own Worley channels carve the cloud's body (three cuts in turn). 0: smooth masses, the red's cut alone; more, deeper hollows and lumpier outlines, and less cloud. His 0.3",
  erodeHigh:
    "Wispy edges (high erode): how hard the billows carve the cloud's edges (the detail's three cuts: wisps low in a column, billows high). 0: clean edges; more, wispier, more eaten edges. His 0.25",
  density: "a factor on our extinction for the cut's clouds (our sigma, each type's and each layer's density stay): 0, invisible; 1, as the types give it; more, darker, more solid clouds. 1 to start",
  heapsDraw:
    "Heaps draw the edge: how much the map's heaps decide where cloud may grow. 0: the heaps are ignored and the noise draws every cloud at the local cover (the cascade's regions and fields, by Groups gather the cover its groups: his look on our layout, its clear stretches kept); 1: cloud only inside the map's heaps (each heap's footprint whole, the noise only shaping it), laid at the cover the cut reads: ours' own heaps as the map draws them at Groups gather the cover 1; at its start, nought, the heaps of the regions' and fields' cover alone, which stand a little apart from ours' wherever the groups moved the cover; between, each heap's rim becomes a soft wide allowance and the noise draws its edge inside it. The share of cloud over a wide patch stays the layer's cover at every setting. 0 to start (the role swap): our heaps sit some 2 km apart, the very size at which the noise should be in charge, and wherever they set an edge they override it; at 0 nothing of their rims is worked or read. Single clouds come from a low Cover, as in his",
  groupsGather:
    "Groups gather the cover: how much the map's living groups (some 5.6 km across at a cumulus, near a cloud's own size) move the local cover the cut reads. 0: the cover is the cascade's regions and fields alone (tens of km: whole clear regions and cloudier fields), and his noise gathers its own clouds into groups; 1: the groups as the map lays them, a cloudier patch every few km. The mean cover holds at every setting (each group's say is a share of a uniform rank either way). 0 to start, his look",
  towersRaise:
    "Towers raise: how much a tower's spot on the map raises the column a cloud may fill. Every place's column is its types' own (in a layer that mixes types a cumulus stands its own thickness and a cumulonimbus the layer's; a layer of one type its whole thickness, his), never less; 0, no tower rises past it; 1, the map's tower factor in full (towerGain, 1.5: a spot's heart stands 2.5 times its types' column, the real tallest tops over the median, 2 to 3), never over the layer's top. The raise is eased over the spot's edge (no wall), so the noise decides whether a tall cloud fills it. 1 to start, the map's own factor (the reason it carries)",
  baseFromMap:
    "Bases from the map: 0, every column stands on the layer's own base (his: one flat base for the whole sky); 1, on the map's slow base field (bases a few hundred metres apart between air masses, close within a group, a little higher over high ground). 1 to start, the map's slow work; the lab's His sky sets 0, his",
  flatBase:
    "metres over a column's base through which the cut opens: 0, a knife-flat base; more, a softer, rounded base. His bottom tenth of his 3.5 km layer, 350 m; never more than a tenth of the place's column (its types', raised by a tower's spot), so a shallow type keeps his share and a tall tower keeps a hard flat base",
  denseFrom:
    "metres over a column's base by which the density has risen to whole: small, dense right from the base; large, a thin lower body thickening upward. His half of his 3.5 km layer, 1,750 m; never more than half the place's column, so a tall type keeps a dense body and a shallow one his shape",
  stratusFrom: "stratus: the share of its column it stands whole to before its top starts to thin (more, a fuller, flatter-topped sheet). OURS, 0.8: a sheet fills its layer and only its top fifth feathers out (his recipe has no stratus)",
  stratusTo: 'stratus: the share of its column by which its top is gone (more, taller). 1, its whole layer',
  stratocumulusFrom: "stratocumulus: the share of its column it stands whole to (more, fuller rolls). His 0.1 (his shares of his 3.5 km slab: in our own 700 m stratocumulus layer his start draws a roll some 200 m thick; raise the end toward 1 for a deck filling its layer). Altocumulus and altostratus take these too",
  stratocumulusTo: "stratocumulus: the share of its column by which its top is gone (more, taller rolls). His 0.3",
  cumulusFrom: 'cumulus: the share of its column it stands whole to before its top narrows (more, a straighter, fuller tower; less, a dome). His 0.2',
  cumulusTo: "cumulus: the share of its column by which its top is gone (more, taller). His 1",
  toweringFrom: 'towering cumulus: the share of its column it stands whole to (more, straighter walls). 0.475, his blend at his type 0.75 (between his cumulus and his cumulonimbus)',
  toweringTo: 'towering cumulus: the share of its column by which its top is gone. 1, his blend at 0.75',
  cumulonimbusFrom: "cumulonimbus: the share of its column it stands whole to (more, a straighter tower to the anvil). His 0.75",
  cumulonimbusTo: 'cumulonimbus: the share of its column by which its top is gone. His 1',
  nimbostratusFrom: "nimbostratus: the share of its column it stands whole to (more, a flatter top). OURS, 0.6: a deep rain deck fills its layer, its top two fifths uneven (his recipe has none)",
  nimbostratusTo: 'nimbostratus: the share of its column by which its top is gone. 1, its whole layer',
  wetThickens:
    "Wet thickens: our extinction times (1 + this times the place's wetness times the cloud's depth inside it), the wetness the map's (the types' readiness to rain at the place's level, the term that decides where rain falls) and the depth his own cloud's value after its carving (nought at the skin, one in the core). 0: a rain cloud as thick as a fair one; more, a storm's core reads denser and darker than a fair cumulus beside it while its skin stays soft (the owner's caution: density to the core, never the whole cloud evenly, or a storm reads like rock). Each type's own density over a cumulus (cumulonimbus 1.6, nimbostratus 1.3, towering 1.15) goes in the same way. OURS, 0.5: a fully wet core half again as dense",
  wetFirms:
    "Wet firms: both erosions times (1 - this times the place's wetness). 0: rain clouds as wispy as fair ones; 1, a fully wet cloud's edges uncarved. OURS, 0.3: a raining cloud holds more water and has firmer, less wispy edges, a little",
  anvil:
    "Storms off: anvil spread (ours; his recipe has none; read only with Storms off, the storm anvil of step 3 standing in its place with Storms on, cumulonimbus's sheet's Anvil keys): how far the cut falls near a column's top as its type passes towering (his type 0.75) toward cumulonimbus, a share of the room the cut leaves at the place (so a clear place stays clear and more cover is more anvil), and only where the column's top comes within the anvil's depth of the layer's top (the updraft meets the ceiling: the layer's top stands for the tropopause until step 2; a column a blend of types stops short of it spreads nothing, where it drew a smooth sheet with a hard rim). 0, no anvil (his narrowing top); 1, the top cut no harder than the place's own cut at the column's middle, a flat head as wide as the cloud under it. 0.9; nothing at all below towering (a cumulus stays his). Its spread wider than the base and the tropopause come later (step 2)",
  anvilDepth: "Storms off: anvil depth (m) (read only with Storms off; the storm anvil's own is cumulonimbus's sheet's Anvil depth): metres under a column's top from which the anvil's spread rises, and how near the layer's top a column must reach to spread one: small, a thin head on the tallest columns alone; large, a deep one on columns a little short of the top too. 1,050 m, 0.3 of his 3.5 km layer (the 0.7 share it started at)",
  anvilLean: "Anvil lean downwind (m): metres the anvil's read leans downwind at its top (with Storms on, the storm anvil's, by its share times its band's height squared; with Storms off today's, at a column's top at cumulonimbus, growing with the height's square, so the base stays put, only where an anvil stands, a column at the layer's top): 0, upright, a storm's top seen from above in round billows; more, sheared downwind, its billows drawn out into smears along the wind (at 2,000 m clearly so from above). 2,000",
  slide: "Drift with the wind: how the whole noise (shape and billows together) slides, a multiple of our wind's drift: 0, the noise held still while the map drifts (the clouds morph in place); 1, the clouds ride the wind. 1 (his slide is quadratic in his own wind number, a quirk not copied)",
  rise: 'Updraft (m/s): how fast the noise rises through the clouds (the height curve and the cut stay put, so the shapes seem to boil up): 0, still; more, faster. His 3.5',
  curlSlide: "Swirl drift: the swirl's own slide on top of the noise's, a multiple of our drift: 0, the swirls ride with the billows; more, they move through them. His 0",
  shapeSlide:
    "Shape drift (ours): the shape read's own slide on top of the whole noise's, a multiple of our drift: 0 (his: shape and billows slide together); moved, the shape and the billows drift apart, so their combination morphs rather than translates",
  shapeRise: "Shape rise (ours): the shape read's own rise on top of the whole noise's, m/s: 0 (his: they rise together)",
  detailSlide: 'Billow drift (ours): the billows\' own slide on top of the whole noise\'s, a multiple of our drift: 0 (his: they slide together)',
  detailRise: "Billow rise (ours): the billows' own rise on top of the whole noise's, m/s: 0 (his: they rise together); a few m/s makes the billows boil through the body",
  warp:
    "Outline flow (ours): metres a second read of the swirl moves the shape's read sideways, a slow warp that makes the outlines flow over time: 0, off (nothing more read). Keep it well under its own size (a few hundred metres): a warp that changes faster than its own size across a cloud tears the walls into streaks",
  warpTile: "Outline flow size (ours): metres the warp's swirl repeats over: 16,667, the shape's own tile, so the warp bends whole clouds rather than their lumps",
  warpSlide:
    "Outline flow drift (ours): the warp's own slide, a multiple of our drift: 0.5, half the clouds' own, so the warp's pattern lags the clouds and the outlines change over some ten minutes at a 10 m/s wind (at 1 it rides with the clouds and changes nothing over time)",
  shadeDetail:
    "Detail in shading: how much of the light march reads the billows (it reads them while the view ray still lets more than 1 - this through). 0, never (smoother, cheaper shading); 1, always. His 0.7 (his rule reads them while more than 0.3 gets through)",
};

/**
 * The labels he sees, more = more of each (the keys stay the console's), as the brief's section 6 writes them; the unit (m, m/s)
 * stands after each slider's number field besides.
 */
export const RECIPE_LABELS: Record<RecipeDial, string> = {
  dilate: 'Fluffy to billowy',
  shapeTile: 'Cloud size (m)',
  detailTile: 'Billow size (m)',
  curlTile: 'Swirl size (m)',
  curlReach: 'Swirl strength (m)',
  erodeLow: 'Carving (low erode)',
  erodeHigh: 'Wispy edges (high erode)',
  density: 'Thickness',
  heapsDraw: 'Heaps draw the edge',
  groupsGather: 'Groups gather the cover',
  towersRaise: 'Towers raise',
  baseFromMap: 'Bases from the map',
  flatBase: 'Flat base (m)',
  denseFrom: 'Dense from (m)',
  stratusFrom: 'Stratus full to (share)',
  stratusTo: 'Stratus top at (share)',
  stratocumulusFrom: 'Stratocumulus full to (share)',
  stratocumulusTo: 'Stratocumulus top at (share)',
  cumulusFrom: 'Cumulus full to (share)',
  cumulusTo: 'Cumulus top at (share)',
  toweringFrom: 'Towering full to (share)',
  toweringTo: 'Towering top at (share)',
  cumulonimbusFrom: 'Cumulonimbus full to (share)',
  cumulonimbusTo: 'Cumulonimbus top at (share)',
  nimbostratusFrom: 'Nimbostratus full to (share)',
  nimbostratusTo: 'Nimbostratus top at (share)',
  wetThickens: 'Wet thickens',
  wetFirms: 'Wet firms',
  anvil: 'Storms off: anvil spread',
  anvilDepth: 'Storms off: anvil depth (m)',
  anvilLean: 'Anvil lean downwind (m)',
  slide: 'Drift with the wind',
  rise: 'Updraft (m/s)',
  curlSlide: 'Swirl drift',
  shapeSlide: 'Shape drift',
  shapeRise: 'Shape rise',
  detailSlide: 'Billow drift',
  detailRise: 'Billow rise',
  warp: 'Outline flow',
  warpTile: 'Outline flow size',
  warpSlide: 'Outline flow drift',
  shadeDetail: 'Detail in shading',
};

/**
 * The cut's dials in the order a person thinks of them (the brief's section 6): the noise's sizes, the carving, where the cloud
 * grows and how tall, the wetness, the anvil, the motion, ours' outlines' slow change, the shading. Every dial of `RECIPE_TUNE` once
 * (held by `cloudRecipe.test.ts`).
 */
export const RECIPE_DIAL_ORDER: readonly { part: string; keys: readonly RecipeDial[] }[] = [
  { part: 'the noise', keys: ['dilate', 'shapeTile', 'detailTile', 'curlTile', 'curlReach'] },
  { part: 'the carving', keys: ['erodeLow', 'erodeHigh', 'density'] },
  {
    part: 'where and how tall',
    keys: ['heapsDraw', 'groupsGather', 'towersRaise', 'baseFromMap', 'flatBase', 'denseFrom', 'stratusFrom', 'stratusTo', 'stratocumulusFrom', 'stratocumulusTo', 'cumulusFrom', 'cumulusTo', 'toweringFrom', 'toweringTo', 'cumulonimbusFrom', 'cumulonimbusTo', 'nimbostratusFrom', 'nimbostratusTo'],
  },
  { part: 'the wetness', keys: ['wetThickens', 'wetFirms'] },
  { part: 'the anvil', keys: ['anvil', 'anvilDepth', 'anvilLean'] },
  { part: 'the motion', keys: ['slide', 'rise', 'curlSlide'] },
  { part: "the outlines' slow change", keys: ['shapeSlide', 'shapeRise', 'detailSlide', 'detailRise', 'warp', 'warpTile', 'warpSlide'] },
  { part: 'the shading', keys: ['shadeDetail'] },
];

/** The cut's dials in metres and in metres a second (a slider's unit). */
const RECIPE_METRES: ReadonlySet<RecipeDial> = new Set<RecipeDial>(['shapeTile', 'detailTile', 'curlTile', 'curlReach', 'flatBase', 'denseFrom', 'anvilDepth', 'anvilLean', 'warp', 'warpTile']);
const RECIPE_SPEEDS: ReadonlySet<RecipeDial> = new Set<RecipeDial>(['rise', 'shapeRise', 'detailRise']);

/** The cut's type curves (each sheet's Full to and Top at): their sliders are the type curves' group's, never His recipe's too. */
export const RECIPE_CURVE_KEYS: ReadonlySet<RecipeDial> = new Set<RecipeDial>(SHEET_TYPES.flatMap((t): RecipeDial[] => (t === 'cirrus' ? [] : [`${t}From`, `${t}To`])));

/**
 * The cut's group for the debug menu and the lab: every dial of `RECIPE_TUNE` in its order but the type curves (the type curves'
 * group), each through its own setter (`clouds({ tune: { recipe: { ... } } })`), so a moved slider copies out as the line that keeps it.
 */
export function recipeDialGroups(): DialGroup[] {
  const dials: NumberDial[] = RECIPE_DIAL_ORDER.flatMap((p) => p.keys).filter((k) => !RECIPE_CURVE_KEYS.has(k)).map((k) => {
    const [min, max] = RECIPE_RANGE[k];
    return { kind: 'number', key: `tune.recipe.${k}`, label: RECIPE_LABELS[k], note: RECIPE_NOTES[k], min, max, step: stepOf(min, max), unit: RECIPE_METRES.has(k) ? 'm' : RECIPE_SPEEDS.has(k) ? 'm/s' : '', get: () => RECIPE_TUNE[k], set: (v: number) => CLOUDS_TUNE_HOOK.tune({ recipe: { [k]: v } }) };
  });
  return [
    {
      title: 'His recipe',
      note: "Every layer's clouds but the high ice (cirrus, cirrocumulus and cirrostratus are a flat sheet with a page of its own under Type sheets): his whole shape generation (after the method of the 2016 Stingray clouds plugin and post, our code), its cut set at each place by our map. In order: the noise (Fluffy to billowy to Swirl strength), the carving (Carving, Wispy edges, Thickness), where the cloud grows and how tall (Heaps draw the edge, Groups gather the cover, Towers raise, Bases from the map, Flat base, Dense from; each type's curve is the type curves' group), the wetness, the anvil, the motion, the outlines' slow change and the shading. Cover is the layer's own (0 clear to 1 overcast). The dials each type's sheet holds (the sizes, Carving, Wispy edges, Thickness, Flat base, Dense from, the curves, the wetness pair, Updraft, the anvil's three) are here the SHARED START every sheet reads until its sheet moves them for that type (Type sheets; clouds({ tune: { sheets } })). From the console: clouds({ tune: { recipe: { heapsDraw: 0.5 } } }).",
      dials,
    },
  ];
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
 * Each type's sheet by situation, as sliders (the lab's Type sheets and the menu's, one group): a page for each
 * sheet and situation (Base and the ten), a slider for every dial of the page's own list (`SHEET_PAGE_KEYS`) that the situation may
 * hold. A Base slider shows and keeps the type's base (its start until moved for that type: the shared one, His recipe's, for the cut's
 * dials, its own for the high clouds'); a situation's shows the RESULT (base plus its change) and keeps the change, so what it holds, what
 * is copied and what the history steps through is the change (`hold`), and its ↺ clears it. A dial a situation may not hold is no slider
 * on that page: the page's notes say why. Keys `tune.sheets.<type>.<base|situation>.<dial>`, the console's own form, so a moved slider
 * copies out as the line that keeps it.
 */
export function sheetDialGroup(): DialGroup {
  const dials: NumberDial[] = [];
  for (let t = 0; t < SHEET_TYPES.length; t++) {
    const type = SHEET_TYPES[t];
    const tw = CLOUD_TYPE_WORDS[type];
    for (let s = -1; s < SITUATIONS.length; s++) {
      const part = s < 0 ? 'base' : SITUATIONS[s];
      for (const key of SHEET_PAGE_KEYS[type]) {
        const k = SK[key];
        if (s >= 0 && situationTakes(s, key)) continue;
        const [min, max] = sheetRangeOf(key);
        const more = SHEET_KEY_NOTES[key] ? ` (${SHEET_KEY_NOTES[key]})` : '';
        const common = { kind: 'number' as const, key: `tune.sheets.${type}.${part}.${key}`, label: SHEET_KEY_WORDS[key], min, max, step: stepOf(min, max), unit: SHEET_UNITS[key] ?? '', page: [type, part] as const };
        if (s < 0) {
          dials.push({
            ...common,
            // (The high clouds' sliders are their page's alone, so each note is what the slider does; the cut's say whose start they share.)
            note: type === 'cirrus' ? `${SHEET_KEY_WORDS[key]}: ${SHEET_KEY_NOTES[key]}` : `${SHEET_KEY_WORDS[key]}, ${tw}'s base: fair air, midday, a mature cloud, calm (the shared start, His recipe's, until moved here)${more}`,
            get: () => baseOf(t, k),
            set: (v: number) => setSheetBase(t, k, v),
            hold: { value: () => baseOf(t, k), put: (v: number) => setSheetBase(t, k, v), moved: () => SHEETS.ownSet[t * SHEET_KEYS.length + k] === 1, clear: () => (clearSheetBase(t, k), []) },
          });
          continue;
        }
        const sw = SITUATION_WORDS[SITUATIONS[s]];
        dials.push({
          ...common,
          note: `${SHEET_KEY_WORDS[key]} at ${sw} whole, ${tw}: the slider shows the result (the base plus this change); what is kept is the change from the base, added by how strongly ${sw} applies${more}`,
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
    note: "Each type's own sliders (altocumulus and altostratus take stratocumulus's; every high cloud, a flat sheet of ice, is on the Cirrus page): its Base (fair air, midday, a mature cloud, calm) and the ten situations, each holding only the dials moved as a change from the base, added by how strongly each applies now (The situations). Pick the sheet and the situation; a situation's slider shows the result and keeps the change, and its ↺ clears it. Cover is never in a sheet. From the console: clouds({ tune: { sheets: { cumulus: { evening: { erodeHigh: 0.2 } } } } }).",
    facets: [
      { label: 'Sheet', choices: SHEET_TYPES.map((x, t) => ({ id: x, label: CLOUD_TYPE_WORDS[x], note: `${CLOUD_TYPE_WORDS[x]}'s own sheet${sheetReaders(t) ? `, which ${sheetReaders(t)} read too` : ''}` })) },
      { label: 'Situation', choices: [{ id: 'base', label: 'Base', note: 'fair air, midday, a mature cloud, calm' }, ...SITUATIONS.map((x) => ({ id: x, label: SITUATION_WORDS[x] }))] },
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
        // What this situation may not hold says why (Updraft and the stretch are a base's alone; After rain moves no size, swirl or
        // lean; Raining, Growing and Dying only Carving, Wispy edges and Thickness, and nothing of the high clouds').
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
    note: "One scale for every cloud and its weather, this world's (its climate's start, 1 everywhere). Numbers only: the map lays itself again once, nothing is built or baked.",
    dials: [{ kind: 'number', key: 'tune.scale', label: 'Cloud scale', note: SCALE_NOTE, min: CLOUD_SCALE_RANGE[0], max: CLOUD_SCALE_RANGE[1], step: 0.01, unit: '×', get: () => CLOUD_SCALE[0], set: (v: number) => CLOUDS_TUNE_HOOK.tune({ scale: v }) }],
  };
}

/**
 * Step 3 (storm life and the anvil; the brief's "The new dials"): what each of the Storms tab's dials does, what he sees at each end
 * (each start and its reason are in `cloudStorm.ts`' `STORM_TUNE`). Lives are the shared clock's minutes (the game's day is about 129
 * of them) and never go through the scale; lengths and speeds do. Every speed is given at a 130-minute life and multiplied by 130 over
 * the lifetime, so a storm passes through the same stages, as tall and as wide, at any lifetime (his answer 2).
 */
export const STORM_NOTES: Record<StormDial | 'ceiling', string> = {
  on: "Storms: on, the deck's cumulonimbus share is born, grows and dies as storms, their columns reaching the world's ceiling; off, step 2's sky exactly (today's towers, today's anvil at the deck's top), your side by side. Numbers only: moving it builds nothing.",
  ceiling: "This world's storm ceiling, km over the ground (its climate's: Yavin 4 14, Kashyyyk and Rori 13, Dantooine, Tatooine and Mustafar 12, the temperate worlds 11, Hoth 8; the real tropopause stands 9 to 16.6 km). More, taller storms and their anvils higher; less, squatter storms. A world of your own takes its borrowed world's.",
  most: 'Every storm alive at once, lingering anvils included, per 10,000 km². 0, none at all; 12.5, two in each 40 km square at most; 50, one every 14 km. How many of those places hold a storm is the deck\'s cumulonimbus share at the weather (the potential): this is the most there can be.',
  differ: 'How much storms differ: each is one plus or minus this strong (its rise, how high it overshoots, how far its anvil reaches upwind). 0, every storm alike; 1, some twice as strong, some hardly any.',
  width: "How wide a storm's rising column is, km. Less, a narrow tower; more, a broad storm core (supercells to 16 km).",
  life: 'One storm\'s whole life, birth to its anvil gone, minutes of the shared clock. Every stage and every speed scales with it: at 20 a storm grows as tall and spreads as wide an anvil as at 130, six and a half times faster.',
  grow: 'Growing and mature, a part of the life weighed with the other two (its minutes at the lifetime now after the number). More, a longer life as a tower; a storm still climbing when it ends never meets the ceiling and spreads no anvil (it rains out from where its top stands).',
  rise: 'How fast a storm\'s top climbs, m/s at a 130-minute life. More, it meets the ceiling sooner; too slow and it rains out before it gets there (16 to 24 minutes to the ceilings at the starts).',
  rainOut: 'Raining out, a part of the life (its minutes after the number): the body rains and falls apart under its anvil. 0, it goes straight to lingering.',
  linger: 'Lingering, a part of the life (its minutes after the number): the anvil drifting on after the body has gone. 0, the storm is gone as it rains out.',
  spread: "How fast the anvil widens once the top meets the ceiling, m/s at a 130-minute life. 0, an anvil no wider than the storm; more, a broad anvil sooner. It also sets how far each place looks for storms that may reach it, and so what the storms cost.",
  stream: "How fast the anvil stretches downwind, m/s at a 130-minute life. 0, a round anvil (a calm day's); more, a long plume downwind. It also sets how far each place looks for storms, and so what they cost.",
  upwind: "How far the anvil reaches against the wind, a share of its downwind length (times the storm's strength). 0, none upwind; 0.5, half as far upwind as down.",
  anvilIn: "How slowly the anvil (and the overshoot's dome over the core) comes in once the storm's top meets the ceiling, a share of the life (its minutes after the number). 0, at once; 0.25, over a quarter of the life.",
  anvilFade: "How much of the anvil is gone by the end of the storm's life, eased over lingering. 0, the anvil stays whole to the end and goes at once with its storm; 1, it thins away as it lingers.",
  baseWidth: "How wide the storm's broad, flat-bottomed base is under its neck, times the storm's width. 1, no wider than the rising column; more, a base reaching out toward the anvil's breadth (2.5: some 25 km under a 10 km storm).",
  baseHeight: "How far up the storm its broad base stands, a share of the storm's height over its layer's base. Less, a thin shelf; more, a thick base that reaches toward the neck (the ceiling less the anvil's depth).",
  ring: "How many towering cumulus stand in a ring round each storm, born as it grows and gone as it rains out (each its own time). 0, none: the storm alone in the open sky.",
  ringOut: "How far out the ring of cumulus stands from the storm's core, times the storm's width. Less, crowding the storm's base; more, a wide ring in the open sky.",
  ringRain: "How hard it rains under the broad base and the ring, a share of the core's own rain (it follows the storm's age as the core's does, and the player's rain with it). 0, dry; 1, as hard as under the core.",
  heaps: "Tall heaps of cumulus in the open sky between the storms on the storm-deck worlds (Naboo, Corellia, Talus, Rori, Endor, Kashyyyk): a share of the low deck's own cover, weighed by how hard each level thunders, drawn as towering cumulus. 0, today's open sky; 1, the most thundering level's heaps as thick as its low deck, the other thundering levels in proportion, fair levels none. Moving it lays the stack again (nothing is built); it may make the storm-deck worlds cost more on stormy days.",
  fill: "How much of a storm's core the noise may fill: in a storm's core the cut allows at least this much (times how far in the core you are). 0, a storm in a thin field is a few separate towers; 1, one solid tower. The tower's shape is the same noise either way: the fill only lets more of its middle be cloud.",
  hold: "How slowly a new storm's core takes over its place, a share of the life (its minutes at the lifetime now after the number). 0, the storm's core stands at once at birth; 0.15, it comes in over a sixth of the life. Before it holds, the place draws as it did (towering cumulus where the deck lays cumulonimbus).",
  rainIn: "How slowly the rain under a storm comes on once its top meets the ceiling, a share of the life (its minutes at the lifetime now after the number). 0, the storm rains hard the moment it is mature; 0.25, its rain builds over a quarter of the life. It falls away as the storm rains out either way, and under a storm that never reaches the ceiling it starts as that storm begins to rain out.",
};

/** The Storms tab's labels (the keys stay the console's: `clouds({ tune: { storms: { most: 20 } } })`), and units. */
const STORM_LABELS: Record<StormDial | 'ceiling', string> = {
  on: 'Storms',
  ceiling: 'Storm ceiling (km)',
  most: 'Storms at most (per 10,000 km²)',
  differ: 'Storms differ',
  width: 'Storm width (km)',
  life: 'Storm lifetime (min)',
  grow: 'Growing and mature (part)',
  rise: 'Tower rise (m/s at a 130-minute life)',
  rainOut: 'Raining out (part)',
  linger: 'Lingering (part)',
  spread: 'Anvil spread speed (m/s at a 130-minute life)',
  stream: 'Anvil streams downwind (m/s at a 130-minute life)',
  upwind: 'Anvil upwind (share)',
  fill: 'Storm core fill',
  hold: 'Storm takes hold (share of the life)',
  rainIn: 'Rain comes in (share of the life)',
  anvilIn: 'Anvil grows in (share of the life)',
  anvilFade: 'Anvil fades as it lingers',
  baseWidth: 'Base width (× storm width)',
  baseHeight: 'Base height (share)',
  ring: 'Cumulus round a storm',
  ringOut: 'Ring distance (× storm width)',
  ringRain: 'Rain under the base and ring (share)',
  heaps: 'Heaps between storms',
};
const STORM_UNITS: Partial<Record<StormDial, string>> = { width: 'km', life: 'min', rise: 'm/s', spread: 'm/s', stream: 'm/s', baseWidth: '×', ringOut: '×' };
/** The dials in the tab's order: the life (parts 1 to 4), the anvil (part 5), the broad base and the ring (his notes of 4 December), the heaps between storms (5 December). */
export const STORM_DIAL_ORDER: readonly StormDial[] = ['most', 'differ', 'width', 'fill', 'life', 'hold', 'grow', 'rise', 'rainIn', 'rainOut', 'linger', 'spread', 'stream', 'upwind', 'anvilIn', 'anvilFade', 'baseWidth', 'baseHeight', 'ring', 'ringOut', 'ringRain', 'heaps'];
const STORM_PARTS: ReadonlySet<StormDial> = new Set<StormDial>(['grow', 'rainOut', 'linger']);

/**
 * Step 3: the Storms tab (the lab's and the debug menu's, one group): the switch, this world's ceiling and the storms' life. The lab adds
 * its own beside them, Shape, Stand it and Storm age (`clouds({ storm })`: one storm stood at a place and held at an age, the lab's own).
 */
export function stormDialGroup(): DialGroup {
  const dials: Dial[] = [
    {
      kind: 'choice',
      key: 'tune.storms.on',
      label: STORM_LABELS.on,
      note: STORM_NOTES.on,
      choices: ['on', 'off'],
      get: () => (STORM_TUNE.on > 0.5 ? 'on' : 'off'),
      set: (v: string) => CLOUDS_TUNE_HOOK.tune({ storms: { on: v === 'on' ? 1 : 0 } }),
    },
    {
      kind: 'number',
      key: 'tune.storms.ceiling',
      label: STORM_LABELS.ceiling,
      note: STORM_NOTES.ceiling,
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
        key: `tune.storms.${k}`,
        label: STORM_LABELS[k],
        note: STORM_NOTES[k],
        min,
        max,
        step: k === 'life' || k === 'ring' ? 1 : k === 'most' ? 0.5 : stepOf(min, max),
        unit: STORM_UNITS[k] ?? '',
        get: () => STORM_TUNE[k],
        set: (v: number) => CLOUDS_TUNE_HOOK.tune({ storms: { [k]: v } }),
        ...(STORM_PARTS.has(k) ? { text: (v: number) => `${Math.round(stormPartMinutes(v))} min at ${Math.round(STORM_TUNE.life)}` } : {}),
        // Part 3: "Storm takes hold" a share of the life itself (not a weighed part): its minutes at the lifetime now; part 4's "Rain comes
        // in" so too.
        ...(k === 'hold' || k === 'rainIn' || k === 'anvilIn' ? { text: (v: number) => `${Math.round(v * STORM_TUNE.life * 10) / 10} min at ${Math.round(STORM_TUNE.life)}` } : {}),
      };
    }),
  ];
  return {
    title: 'Storms',
    note: "A storm is the deck's cumulonimbus born, grown and dying on its own clock: every player sees the same storm at the same age. The lifetime is the one length of a life; the parts are weights normalised to one, and every speed is given at a 130-minute life. Its anvil spreads from the moment its top meets the ceiling and lingers after it rains out (its shape: cumulonimbus's sheet's Anvil rows in Type sheets); a broad base and a ring of towering cumulus stand round it, raining lighter than its core. Numbers only: nothing is built.",
    dials,
  };
}

/** The hero storm's tab (the lab's and the debug menu's), named here because the lab stands a storm from it and leaves its dials out of a kept sky. */
export const HERO_GROUP = 'The hero storm';
/** The numbers on the tab, in its order: the storm's life, its rain and its turning first, then its shape and its cloud. */
const HERO_DIAL_ORDER = ['life', 'grown', 'rainAside', 'turns', 'banding', 'size', 'anvilWidth', 'baseWidth', 'skinOut', 'skinIn', 'fill', 'carving', 'wispy', 'density', 'turn', 'fullShape'] as const;
/** Each dial's label, what it does with its start and why, and its unit. The console's keys are `clouds({ tune: { hero: { carving: 0.3 } } })`. */
const HERO_WORDS: Record<'weather' | 'chance' | 'tower' | 'anvil' | 'base' | 'leanDownwind' | (typeof HERO_DIAL_ORDER)[number], readonly [label: string, note: string, unit?: string]> = {
  weather: ['Big storms', "Whether the weather brings a big storm by itself now and then, on the worlds that can have one. It grows out of a stormy spell, stands for some two hours, rains itself out and wears away, and no small storm is born close to it. Off, the weather is just what it was without them. Starts on. Moving it builds nothing on a world that loaded with it on; turned on later, the storm's drawing is made in play that once."],
  chance: ['Big storm chance', "This world's own: how many of its stormy spells bring one, and beside it about how many hours lie between two here, counted over the coming year of its own weather, so it moves a little with the day. More, oftener (at 1 every spell long enough); 0, never. Starts by world: Dantooine 0.25, Naboo, Corellia, Talus and Endor 0.12, Yavin 4, Dathomir, Rori and Kashyyyk 0.05, the rest none. Moved here it is this PC's alone."],
  rainAside: ['Rain falls downwind (km)', "How far down the wind from the tower the big storm's rain comes down, for whoever stands under it. More, farther off, and the flat base under the tower dry; 0, it rains straight under the tower. Starts at 6: a great storm's rain falls beside its rising air, not through it. Where the whole sky rains, it rains there too.", 'km'],
  tower: ['Whose tower', "The storm's tower: the made shape's, our own storm's in the same place, or none (left out, so the anvil and the base can be looked at alone). It starts on the made shape. Moving it builds nothing."],
  anvil: ['Whose anvil', "The storm's anvil: the made shape's, our own storm's, or none. It starts on the made shape. Moving it builds nothing."],
  base: ['Whose base', "The low, broad skirt under the tower: the made shape's, our own storm's, or none. It starts on the made shape. Moving it builds nothing."],
  life: ['Big storm life (min)', "How long a big storm lives, from its first heap to the last of its anvil. More, a longer life with every part of it slower. Starts at 180, three hours: real storms of this kind live for two to four, and our own small ones for 130 minutes.", 'min'],
  grown: ['Stays grown', "How much of its life a big storm stands with its anvil out. More, a longer stand and a quicker growing and dying; less, more of its life spent coming and going. The rest is shared between them as in our own storms. Starts at 0.6, 108 minutes of 180."],
  turns: ['Turns an hour', "How many times an hour the tower's heads and folds go round it, as a great storm slowly turns. The shape and the anvil stand still, so nothing swings like a toy. More, quicker; 0, it does not turn. Starts at 1.5, a turn in 40 minutes, about twenty metres a second at the tower's rim: half a real one's pace, since the slower turn looks the heavier.", 'an hour'],
  banding: ['Hero bands (degrees)', "How far each kilometre of the tower is wound past the one under it, so its folds lean round it like the stripes on a barber's pole. More, more slanted, and from 10 the heads are drawn out into streaks; 0, none. Starts at 5, where the folds lean and the heads are still round.", '°'],
  size: ['Hero size', "How wide the whole storm is, times the shape as it was made. More, a wider storm; its height stays the world's (from the deck's base to the storm ceiling). Starts at 1, as it was made.", '×'],
  anvilWidth: ['Hero anvil width', 'How wide the anvil is, times the shape as it was made. More, a broader anvil on the same tower. Starts at 1, as it was made.', '×'],
  baseWidth: ['Hero base width', 'How wide the low skirt under the tower is, times the shape as it was made. More, a wider foot. Starts at 0.65: at 1 the skirt is as wide as the anvil, and from 40 km the storm stands like a mushroom.', '×'],
  skinOut: ['Hero skin out (m)', "How far outside the tower's own skin our noise may still raise cloud. More, bigger and looser heads round it; less, a tighter tower. Starts at 800, with the skin in at 1,100: together they are deep enough for heads as big and round as our own heaps'.", 'm'],
  skinIn: ['Hero skin in (m)', "How far inside its skin the tower is solid, so how deep our noise may bite into it. More, deeper folds between big heads; less, a smooth tower with small knobs and pits. Starts at 1,100: at 400 the tower was covered in small knobs.", 'm'],
  fill: ['Hero fill', "How solid the storm's heart is. More, solid through; less, the noise opens holes in it. Starts at 1, whole."],
  carving: ['Hero carving', "The storm's own Carving. More, deeper and sharper cuts between the heads; 0, the bare shape, which reads as packed sand. Starts at 0.15, half our own storms' (0.3), where the heads stood crisp and round."],
  wispy: ['Hero wispy edges', "The storm's own Wispy edges. More, thinner and more torn edges; 0, none. Starts at 0.125, half our own storms' (0.25), judged in the same pictures as the carving."],
  density: ['Hero density', "How thick the storm's cloud is to the light. More, darker inside and under it, with crisper edges; less, a lighter, softer storm. Starts at 1.6, our own storms'."],
  turn: ['Hero turn (degrees)', 'The tower and the base turned from the way they stand; the anvil stays along the wind. More, turned further, to see another side of the shape. Starts at 0.', '°'],
  leanDownwind: ['Tower leans with the wind', "On, the tower's own lean lies downwind, as a real tower's does; off, each storm stands turned its own way. Starts on."],
  fullShape: ['Hero full shape', 'How far off the shape is still read in full before a coarser copy takes over. More, the small heads stay from farther off, at a higher cost. Starts at 2: the tower goes to its half copy about 25 km off, and at 1 its heads were gone by there.', '×'],
};
const heroSet = (k: HeroDial, v: number | string): string[] => CLOUDS_TUNE_HOOK.tune({ hero: { [k]: v } });
function heroChoice(k: 'weather' | 'tower' | 'anvil' | 'base' | 'leanDownwind', choices: readonly string[], get: () => string): Dial {
  const [label, note] = HERO_WORDS[k];
  return { kind: 'choice', key: `tune.hero.${k}`, label, note, choices, get, set: (v: string) => heroSet(k, v) };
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
    return { kind: 'number', key: `tune.hero.${k}`, label, note, min, max, step, unit: unit ?? '', get: () => HERO_TUNE[k], set: (v: number) => heroSet(k, v), ...(text ? { text } : {}) };
  });
  const lean = heroChoice('leanDownwind', ['on', 'off'], () => (HERO_TUNE.leanDownwind > 0.5 ? 'on' : 'off'));
  const weather = heroChoice('weather', ['on', 'off'], () => (HERO_TUNE.weather > 0.5 ? 'on' : 'off'));
  return {
    title: HERO_GROUP,
    note: "A great storm drawn by a shape made outside the game, in our own light, haze, shadow and wind. The weather brings one now and then; to see one now, clouds({ storm: 'next' }) on the console moves this PC's weather on to its next, at the clearest of its grown hours, and the lab's Shape and Stand it stands one by hand. The rest shows only while one stands. More is more.",
    dials: [weather, chanceDial(), pieceDial('tower'), pieceDial('anvil'), pieceDial('base'), ...numbers, lean],
  };
}

/** The group the debug menu adds after the shared list: what the game reads and the lab does not show (`cloudRun.ts`). */
export const CLOUD_ADVANCED = 'Advanced';

/**
 * THE one list of the clouds' dial groups, in the lab's order: the type curves, each type's sheets, the scale, the situations'
 * strengths, the storms, the hero storm, the light by depth, his recipe, the look, the give-way, the stuck frame's guard, the march and "Cloud shadows"
 * (right after the march, whose last dials are the light bake's). The lab draws these as its tabs and the debug menu as its groups (with
 * Advanced after them), so labels, notes, order and ranges are one (`cloudDialList.test.ts` holds them equal). Made once a page by the
 * run (`cloudDialSet`), which reads what each shipped.
 */
export function cloudDialGroups(): DialGroup[] {
  const [march, give, look, shadows, stuck] = marchDialGroups();
  return [typeCurveGroup(), sheetDialGroup(), scaleDialGroup(), ...situationDialGroups(), stormDialGroup(), heroDialGroup(), ...profileDialGroups(), ...recipeDialGroups(), look, give, stuck, march, shadows];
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
 * The map's tune in words (`CLOUD_MAP_TUNE`, the debug menu's Advanced group, "The map" page): each dial's label and what it does, from
 * its own comment in `cloudMap.ts` (its start's reason is there). The keys stay the console's (`clouds({ tune: { map: { regionK } } })`).
 */
export const MAP_WORDS: Readonly<Record<string, readonly [string, string]>> = {
  cellLife: ["A heap's life (s)", "A heap's life, seconds (0 lives for ever): half an hour, a real cumulus's, so heaps grow and fade while they drift."],
  regionCells: [MAP_CELL_LABELS.regionCells, 'The region lattice (two octaves): whole clear regions and wide fields of 30 to 100 km come and go (a lake, a lee, the back of a front).'],
  regionClear: ['Regions left clear', "The share of regions left wholly clear on a fair day: 0.3, the real frames' 19 to 33% of 25 km squares nearly clear; it gives way as the cover passes a half."],
  regionK: ['Regions split the cover', 'How hard the region splits the cover (0 even, 1 full); Gap fade takes it down in the wet.'],
  fieldCells: [MAP_CELL_LABELS.fieldCells, 'The field lattice: fields and clear stretches of 10 to 30 km at their own densities.'],
  fieldK: ['Fields move the cover', 'How hard the field moves the cover up or down, a share of the room to the nearer end (1 full).'],
  groupCells: [MAP_CELL_LABELS.groupCells, 'The group lattice: groups of heaps a few km across.'],
  groupK: ['Groups gather the cover (map)', 'How hard the group gathers the cover on the map (the cut takes it in by Groups gather the cover).'],
  groupLife: ["A group's life (s)", "A group's life, seconds (0 for ever): two hours, so groups outlive their heaps and a field reshapes slowly as it drifts."],
  gapFade: ['Gap fade when wet', "At full wetness, the share of the region's and the field's contrast taken away: a rain deck closes and showers keep the group's gaps."],
  gapShowers: ['Gap fade for showers', 'How much of that fade a deck takes where it is heaps (cumulus, towering, cumulonimbus, which rain as showers): 0, so a showery day keeps its gaps.'],
  heapCells: [MAP_CELL_LABELS.heapCells, 'The candidate heaps lattice: heaps 1 to 10 km across.'],
  peakJitter: ['Heap placing jitter', "How far a candidate heap may sit from its square's middle, a share of the square (the heap table is built again)."],
  peakFall: ["Heap's cone fall", "How fast a heap's cone falls a lattice unit: 1.5, a lone heap up to 0.8 of a square across (the heap table is built again)."],
  heapRough: ['Ragged heap rims', "The rough octave's share: ragged rims (the heap table is built again)."],
  heapEdge: ["Heap rim's soft band", "The heaps' cut's soft band, half its width in rank: a rim a few hundred metres soft; the mean cover stays exact."],
  baseSpread: ['Bases spread (m)', "Bases, metres either way about the layer's: the condensation level moves about 125 m a degree of dew-point spread; neighbours sit within tens of metres."],
  baseGroup: ["Group's share of the bases' spread", "The group's share of that spread (the rest the region's)."],
  restShare: ["An ordinary heap's top", "An ordinary heap's top, a share of its column: heaps 18 to 40% of the layer, domed by their core."],
  topLow: ["A heap's rim top", "The least share of that top at a heap's rim."],
  towerGain: ['Towers stand taller', 'How much taller a tower stands: 1.5, 2.5 times an ordinary heap (the real tallest tops over the median, 2 to 3).'],
  towerShare: ['Cloud under tower spots', "The share of the cloud under a tower's spot: few towers among many heaps."],
  towerCluster: ['Towers follow dense groups', "How much the towers' spots follow dense groups: more of them where the heaps crowd."],
  towerCells: [MAP_CELL_LABELS.towerCells, "The towers' spot lattice: one or two heaps a spot."],
  towerStorm: ['Storm types widen tower spots', "How much a storm type's weight widens the towers' spots: where the mix lays towering or cumulonimbus whole, about half its cloud stands under a tower."],
  heapCrease: ['Heaps in a mass keep their tops', 'A top for each heap of a merged mass: where neighbours join, each keeps its own dome rather than one low dome over the whole.'],
  creaseWidth: ["Crease's width", "The crease's width in the peak field's own height: a shoulder of about a third of a heap's spacing."],
  weatherScale: ['Weather field size (m)', 'The weather field lattice, metres (two octaves): fair to showery across one view (towers 40 km off while the sky overhead is fair).'],
  weatherAmp: ['Weather field reach (levels)', "The field's reach, weather levels either way about the schedule's: 0 is one level everywhere."],
  wetNarrow: ['Wet days narrow the field', "How much a wet day narrows the field (at full wetness, this share of its reach taken away; it only adds weather there)."],
  weatherTower: ["The field widens tower spots", "How much the field's rise widens the towers' spots, a share a level: a showery place holds more towers."],
  holdMean: ["Hold each deck's mean cover", "How much a deck's cover is held to its cover at the schedule's level on average while the weather field moves the level by place."],
  holdEnds: ["Hold eases in at a deck's ends", "The cover at either end of a deck over which the hold eases in: held whole from a tenth of cover to nine tenths."],
  sheetScale: [MAP_CELL_LABELS.sheetScale, "The continuous noise's largest feature: a sheet's holes and thickenings are several km."],
  mixContrast: ['Mix patches stretched even', "How hard the mix's noise is stretched toward even (1 as it comes): about 2.4 gives each type its share of the ground."],
  edgeMin: ['Edge band at a layer edge', 'The edge band where cover meets clear sky, in the noise units, at a layer edge 0.'],
  edgeSpan: ["Edge band's widening", "How much the edge band where cover meets clear sky widens at a layer's edge of 1."],
  wetFrom: ['Rain begins at level', 'The weather level at which the wet types begin to rain (the schedule 0 to 4), read at the level the field gives each place.'],
  wetFull: ['Rain whole at level', 'The level at which they rain their most.'],
  rainCore: ["A shower falls from its heap's core", "The share of the way from a heap's rim to its top under which nothing falls: the outer third of a showery heap's radius is dry."],
  rainTower: ['Towers rain harder', "How much harder a whole tower rains than an ordinary heap's core: 1, twice."],
  rainDepth: ['Depth that rains its whole rate (m)', 'The depth of cloud over which a column rains its whole rate: a 500 m stratus drizzles a third, a 3 km nimbostratus rains whole.'],
  rainFollowsCloud: ['Rain follows the cloud overhead', 'How much the falling strength follows the cloud over the camera: 1 rains only under a raining cloud, scaled by its rate; 0 rains by the level alone.'],
  rainFull: ['Rate that falls whole', "The rate at the camera at which the falling strength falls whole: a full nimbostratus deck, a shower's core and a tower rain it whole."],
  rainFade: ['Rain eases over (s)', "Seconds the rain takes to ease to what the cloud now overhead rains: a shower arrives and leaves instead of switching."],
  rainEvery: ['Rain read every (s)', 'Seconds of the shared clock between reads of the twin at the camera and its ring.'],
  rainRing: ['Rain coming read within (m)', 'The ring round the camera read for rain coming: a few minutes of drift away.'],
  wetFromRows: ["The world's rows say which levels rain", "How much the world's own weather rows say which levels are wet for the rain (1: the larger of the ramp and the rows)."],
  rainEmbed: ["A rain deck rains through its heaps", "How much a raining deck's sheet rain falls through the heaps the mix lays inside it."],
  regionEdge: ["A place's region: edge (m)", "A place that forces its weather: its edge's width, metres."],
  regionCover: ["A place's region: cover", 'The cover its rain or snow lays at its heart.'],
  regionWet: ["A place's region: least wetness", "The least wetness at the heart of a place that forces its rain or snow."],
  regionDustClear: ["A place's region: dust clears the low layers", 'How much clear a dust storm makes of the low layers.'],
  regionDustBelow: ["A place's region: dust clears under (m)", 'The height over the ground under which the dust clears them.'],
  cellTurrets: ["Turrets on a heap's top", "How much the turrets on a heap's top differ, a share of its top (the cauliflower's); 0 none."],
  orogHigh: ['More cloud over high ground', "The share of the room to full cover a place takes at the high ground's height: a range a kilometre up lays about a third more."],
  orogWind: ['More on windward slopes', 'More cloud on the slopes facing the wind aloft, less on those turned from it (forced ascent).'],
  orogLee: ['Clearer in the lee', "The share of a layer's cover taken away in the lee of high ground: the lee of a high range is almost clear (the föhn gap)."],
  orogTower: ["The ground's lift widens tower spots", "How much the ground's lift widens the towers' spots: the windward high ground holds more towers."],
  slopeReach: ['Slope read upwind (cloud m)', 'How far upwind the slope is read, cloud metres (the scale times it): the scale on which a slope forces the air up.'],
  leeReach: ['Lee read upwind (cloud m)', 'How far upwind the lee is read, cloud metres (the scale times it): a lee of about 8 km behind a range.'],
  hScale: ['Height that counts as high (cloud m)', "The height that counts as high, cloud metres over the world's ground (the scale times it): a range of about a kilometre."],
  slopeRef: ['Slope that counts as steep', "The slope that counts as steep for the windward and lee terms: 8%, a rise of 48 m over the slope's reach."],
  baseTerrain: ['Bases follow the ground', "The share of the ground's rise under a heap that its base follows: a heap over a ridge 600 m up stands 180 m higher."],
  groundSmooth: ['Ground read smoothed over (cloud m)', "The scale the ground's say on the cover is read at (a Gaussian over the grid, the clouds' scale times it): whole heaps move, not specks."],
  orogRoom: ["Ground's rise takes its room here", "Where the ground's rise takes its room: 1, the cover here, as its fall does, so the ground moves a deck's cloud about rather than adding to it."],
};

/** The ships' ceiling's dials in words (`src/vehicles/shipCeiling.ts`, the debug menu's Advanced group). */
export const SHIP_CEILING_WORDS: Readonly<Record<'above' | 'least', readonly [string, string]>> = {
  above: ['Ships climb over the low deck', "Metres a ship may climb over the low deck's fair-weather top (1,000 to start)."],
  least: ['Least ceiling', 'The least ceiling, metres over the ground (1,500 to start, the old fixed one).'],
};

/**
 * Step 2's part A: the note of "Cloud scale" (`cloudScale.ts`; the lab's first tab, `clouds({ tune: { scale } })`). Its start, 1,
 * is every world's (the look the decks were set at); its value is proportion against SWG's small worlds, his eye's. The ground's
 * say follows it too (the owner's word of 2 December, after part A): `cloudMap.ts`' ground dials are cloud metres.
 */
export const SCALE_NOTE =
  "Cloud scale: every cloud and its weather, never one piece. More is bigger clouds. At 1 the clouds as they were. At 0.5 a 10 km ceiling stands 5 km over the ground and every cloud is half as wide and tall, the same look in proportion to a small world; at 0.25 a fair cumulus deck sits a few hundred metres up with heaps a few hundred metres across. At 2 everything is twice as big and as high. Its patches of weather, rain under a cloud, the drift and the rise go with it, and so does the ground's say on the clouds: how far upwind a slope and a lee are felt, the height that counts as high ground and the smoothing of the ground the cover reads are the scale times their own, so smaller clouds feel the land as clouds of their size would (a 600 m hill counts as a high range at 0.5). The terrain itself stays the world's, as do what can be seen (the march's reach), the air's haze, the sun and the ground wind. Each world starts at its own (1 everywhere for now).";

/**
 * Step 2's part B: what each of the situations' strength dials does (`cloudSheets.ts`' `SHEET_TUNE`; its start and reason are in the
 * dial's own comment there). The sheets themselves (each type's base and its ten situations) are the lab's Type sheets tab and the
 * console's `clouds({ tune: { sheets } })`, too many to be sliders here.
 */
export const SITUATION_NOTES_TUNE: Record<SheetTuneKey, string> = {
  morningAt: 'Morning: the hour of the world\'s day its bell is whole at (9; noon is the base alone)',
  morningWidth: 'Morning: hours either side of its middle by which it has gone (3: from 6 to noon)',
  afternoonAt: 'Afternoon: the hour its bell is whole at (15, peak heating)',
  afternoonWidth: 'Afternoon: hours either side by which it has gone (3: noon to 6 pm)',
  eveningAt: 'Evening: the hour its bell is whole at (19, as heating stops)',
  eveningWidth: 'Evening: hours either side by which it has gone (2.5)',
  moistPerLevel: "Humid and Dry: how much each weather level over the fair one moistens the air beside the world's character (-1 a desert to 1 a jungle, its climate's): more, wetter weather turns Humid sooner",
  moistAt: "Humid and Dry: the weather level a world's character is read at (1, its fair level)",
  windFloor: 'Windy: m/s of the wind aloft under which it is nought (8)',
  windFull: 'Windy: m/s of the wind aloft at which it is whole (16)',
  afterSpan: "After rain: seconds of the shared clock since the schedule's rain ended over which it fades out (1,800: a quarter of the game's day); it comes in over the level's own 40 s as the rain goes, and is nought while it rains",
  rainFrom: "Raining: the place's wetness under which it is nought (0.1)",
  rainFull: "Raining: the place's wetness at which it is whole (0.6)",
  sizeEase:
    "Game minutes the sizes, the swirl and the lean follow the weather over: Humid, Dry and Windy read for them from the weather level averaged over this span, so a change comes in evenly across it (the same for every player). A size is read about the world's middle, so while it changes the clouds away from the middle drift sideways: a change of a fifth moves them at a 16 km world's edge by about 2.5 m/s at 120 (about what the time of day's own bells do) and 10 m/s at 30. 0 follows the level as it is (its 40 s ease). Start 120, two game hours, from your tab (sizes change only slowly, over in-game hours)",
};

/** The situations' strength dials in words (the keys stay the console's). */
const SITUATION_LABELS: Record<SheetTuneKey, string> = {
  morningAt: 'Morning: whole at',
  morningWidth: 'Morning: hours either side',
  afternoonAt: 'Afternoon: whole at',
  afternoonWidth: 'Afternoon: hours either side',
  eveningAt: 'Evening: whole at',
  eveningWidth: 'Evening: hours either side',
  moistPerLevel: 'Humid and Dry: moisture a level',
  moistAt: "Humid and Dry: the world's fair level",
  windFloor: 'Windy: from',
  windFull: 'Windy: whole at',
  afterSpan: 'After rain: fades over',
  rainFrom: 'Raining: from a wetness of',
  rainFull: 'Raining: whole at a wetness of',
  sizeEase: 'Sizes follow the weather over',
};

/** The situations' strength dials for the debug menu and the lab (`clouds({ tune: { situations: { ... } } })`). */
export function situationDialGroups(): DialGroup[] {
  const dials: NumberDial[] = (Object.keys(SHEET_TUNE) as SheetTuneKey[]).map((k) => {
    const [min, max] = SHEET_TUNE_RANGE[k];
    return { kind: 'number', key: `tune.situations.${k}`, label: SITUATION_LABELS[k], note: SITUATION_NOTES_TUNE[k], min, max, step: stepOf(min, max), unit: k.endsWith('At') || k.endsWith('Width') ? 'h' : k.startsWith('wind') ? 'm/s' : k === 'afterSpan' ? 's' : k === 'sizeEase' ? 'min' : '', get: () => SHEET_TUNE[k], set: (v: number) => CLOUDS_TUNE_HOOK.tune({ situations: { [k]: v } }) };
  });
  return [
    {
      title: 'The situations',
      note: "How strongly each of the ten situations applies now (step 2's part B): the time of day's bells over the world's own day, the air's moisture by the world's character and the weather level, the wind aloft, the time since the rain ended, a place's wetness, and the span the sizes and the lean follow the weather over. Each type's own changes for each situation are the lab's Type sheets tab (or clouds({ tune: { sheets: { cumulus: { evening: { erodeHigh: 0.2 } } } } })).",
      dials,
    },
  ];
}

/**
 * How a recipe slider reaches the clouds' own setter (`cloudRun.ts`' `tuneClouds`, which also asks for the preparation behind the
 * loading screen): handed in by the run as it loads, so this file stays free of the run. `bigHours`: what a "Big storm chance" makes on this world, in words, handed in the same way.
 */
export const CLOUDS_TUNE_HOOK: { tune: (o: Record<string, unknown>) => string[]; bigHours: (chance: number) => string } = { tune: () => ['the clouds are not loaded'], bigHours: () => '' };

/** The march's dials in words (the keys stay the console's: `clouds({ tune: { march: { trace } } })`), and their units. */
const MARCH_LABELS: Record<keyof typeof CLOUD_TUNE, string> = {
  trace: 'Trace size',
  rayBudget: 'Most rays a frame',
  reach: 'How far it reaches',
  lightReach: 'Light march reach',
  minTransmittance: 'A ray ends at this little light',
  jitter: 'Start offset by the frame',
  evenReach: 'Even steps over',
  grow: 'Far step, share of distance',
  nearStep: 'Shortest far step',
  farStep: 'Longest far step',
  farSteps: 'Most far steps',
  stepGrowth: 'Far step grows at most',
  startShare: 'Sample offset into its step',
  tileShift: 'Offset differs per tile',
  steadyNear: 'Steady samples within',
  fadeElev: 'Far fade strength',
  fadeBase: 'Far fade as for clouds this high',
  seeBand: 'See-through band',
  freshWind: 'New ray kept at full wind',
  freshFar: 'New ray kept far off, at most',
  nearFogFresh: 'New ray kept in fog round you, at least',
  nearFogReach: 'Near fog reach',
  staleCalm: 'Unmarched pixel leans, calm',
  staleWind: 'Unmarched pixel leans, full wind',
  staleMost: 'Unmarched pixel leans at most',
  turnShare: 'Lean added turning',
  turnFull: 'Turn for the whole lean',
  windFull: 'Wind for the whole share',
  depthMatch: 'Depth match',
  surfaceMatch: 'History kept on the same surface within',
  surfaceMatchM: 'History kept on the same surface, plus',
  ownSurface: 'History keeps to its surface',
  nextRay: 'Uncovered sky takes its next ray',
  gapRays: 'Sky through gaps looks further for its rays',
  lightExtra: 'Extra light step',
  reuse: 'Fill-in over frames',
  reactive: 'Edge smoothing trusts the new frame',
  stormReach: 'Storm layer reach',
  towerReach: 'Towers reach as far as storms',
  fade: 'Fade at the reach',
  cutMove: 'History resets past a move of',
  cutTurn: 'History resets past a turn of',
  cutZoom: 'History resets past a zoom of',
  raisedSteps: 'Most steps looking up',
  raisedStepsHorizon: 'Most steps along the horizon',
  clockSpeed: 'Cloud clock speed',
  lightCone: 'Light reads a lit sample',
  marchBands: 'March bands a frame',
  lightBake: 'Light bake',
  liveSteps: 'Live light steps',
  bakePeriod: 'Light bake whole every',
  bakeRealClock: 'Light bake on the wall clock',
  bakeKeep: 'Light bake kept through a resize or a short gap',
  bakeFirstSweeps: 'Light bake pace after a cut',
  // (Row 24a's close: these three stand in "Cloud shadows", beside the shadow on the ground; their keys stay the console's.)
  longShadows: 'On lower clouds',
  longReach: 'On lower clouds: reach',
  openness: 'Sky light under higher clouds',
  longDiffuse: 'Light under decks',
  deckSky: "A deck's underside lights the cloud below",
  // (Wave 7c: shown in "The look" beside the octaves' dials; its key stays the march's.)
  deepLight: 'Deep light',
};
const MARCH_METRES: ReadonlySet<string> = new Set(['reach', 'lightReach', 'stormReach', 'cutMove', 'evenReach', 'fadeBase', 'seeBand', 'surfaceMatchM', 'nearStep', 'farStep', 'nearFogReach', 'steadyNear']);
const MARCH_UNITS: Readonly<Record<string, string>> = { cutTurn: '°', turnFull: 'rad', windFull: 'm/s', clockSpeed: '×', bakePeriod: 's', bakeFirstSweeps: '×', longReach: 'm' };
/** The march's switches, off and on: the light bake's (row 24a's, C1.4's clock among them), the ghost wave's two on the history and the ghost dots' on the new rays. */
const MARCH_SWITCHES: ReadonlySet<string> = new Set(['lightBake', 'bakeRealClock', 'bakeKeep', 'ownSurface', 'nextRay', 'gapRays']);

/** The look's dials in words, and their units. */
const LOOK_LABELS: Record<keyof typeof CLOUD_LOOK, string> = {
  shapeTile: "Map read's warp tile",
  tallness: "Map read's warp tile, height to width",
  droplet: 'Droplet size',
  spikeMost: "Droplets' forward spike at most",
  albedo: 'Light a droplet scatters',
  octaveExtinction: 'Multiple scattering: extinction an octave',
  octaveLight: 'Multiple scattering: light an octave',
  octavePhase: "Multiple scattering: droplets' phase kept an octave",
  powder: 'Dark thin edges (powder)',
  ambient: "The sky's light on the clouds",
  belly: "A base's sky light against its top's",
  cone: "Light march's cone",
  nightDrama: "Night: share of the land's light",
  rim: 'Silver rim share',
  rimSharp: 'Silver rim thinness',
  rimLow: "Low sun's brighter rim",
  glow: 'Inner glow, sun ahead',
  skyAbove: 'Cloud above darkens the sky light',
  skyFill: 'Column above counted as cloud',
  skyLeast: 'Least sky light under thick cloud',
  skyBorrow: 'Shaded side loses the sunward sky',
  lean: 'Lean downwind',
  warp: "Map read's warp",
  rainBelly: 'Darker rain bellies',
  sunNeutral: 'Sunlight toward white',
  neutralFrom: 'White balance whole down to',
  neutralTo: 'White balance gone by',
  duskAmbient: 'Sky light at a low sun',
  moonLight: 'Moonlight on the clouds',
  octaveGain: "Multiple scattering's strength",
  airFront: 'Air between the eye and a cloud',
  octaveBase: "Octaves' light at a base",
  groundBounce: 'Sunlit ground lights the base',
};
const LOOK_UNITS: Readonly<Record<string, string>> = { shapeTile: 'm', warp: 'm', neutralFrom: '°', neutralTo: '°', droplet: 'µm' };

/** Step 6b: the controller's switch's two words, and its dials in words, their reasons and their units. */
const GIVE_SWITCH = ['off', 'on'] as const;
const GIVE_LABELS: Record<keyof typeof DYN_TUNE, string> = {
  on: 'Clouds give way under load',
  fps: 'Frame aimed at',
  traceLeast: 'Smallest cloud picture',
  over: 'Over the frame before giving way',
  mainShare: "Main thread's share that holds them",
  cardShare: "Clouds' share of the overrun that lets them",
  calm: 'Calm before a raise',
  calmMost: 'Longest calm',
  panic: 'Frames at twice the frame for a panic',
  cardEvery: "Clouds' card time taken every",
  bandFrom: 'March in bands from a frame of',
  bandSafe: 'Try the march whole under a banded frame of',
  bandRetry: 'Bands before a try of the march whole',
};
const GIVE_NOTES: Record<keyof typeof DYN_TUNE, string> = {
  on: "on: while the frame stands over its aim, the main thread is not what holds it and the clouds take enough of it to matter, the clouds go down one rung at a time (their picture drawn smaller, in three sizes) and come back up one after a long calm, on foot and in flight alike; off: nothing gives way",
  fps: 'the frame the game aims at, frames a second (60 to start on every machine: his answer); only the clouds give way to keep it',
  traceLeast: "the clouds' picture's share of the display each way at the ladder's end ('Trace size' at its top, the two sizes between even in ratio); smaller is cheaper and softer (0.35 to start: his)",
  over: 'how far over the aim the frame stands (its median of 16) before the clouds give way, a share (0.1: a frame that wavers by the screen\'s pacing moves nothing). A screen hands its frames over in whole steps: on a 120 Hz screen they read 16.7 or 25 ms and nothing between, so at an aim of 60 the clouds give way under some 48 frames a second whatever this says up to a quarter',
  mainShare: 'past this share of the frame taken by the main thread, the frame is the main thread\'s and the clouds do not give way (0.75)',
  cardShare: "where the card's clock is trusted, the clouds give way only while they take at least this share of what the frame stands over its aim, and come back to their quality while they take clearly less (under four fifths of it), since giving way could not matter (0.3: a city at 30 ms keeps clouds that take 2); 0 never asks",
  calm: 'seconds within the aim before a raise (4)',
  calmMost: 'a raise that a lowering soon follows doubles the next calm, up to this (64 s)',
  panic: "this many frames in a row past twice the aim's time go to the ladder's last rung at once (3); past it by the share above, so a frame that missed one refresh of the screen does not count",
  cardEvery: 'where the card\'s clock is trusted, the clouds\' card time is taken one frame in this many (8): the card\'s timer makes its records on every frame it times (2.8 KB a frame timed every frame, 0.44 KB at 8), and the card time only says whether the clouds take enough of the card to give way at all',
  bandFrom: 'the march is drawn in its tier\'s bands (Ultra\'s 4, each its own submission, the same picture) only while the frame runs past this with the main thread free (150 ms: only a stuck frame; nought always): on a Mac each band past the first costs 12 to 15 ms and four halved its frame rate, while the whole march at Ultra ran six minutes with frames up to 92 ms and no lost device',
  bandSafe: 'the bands\' own cost must never hold them on (his Mac at Ultra: 30 a second banded, 50 whole): while they are on and the banded frame runs under this, the march is tried whole for 24 frames, and the bands go if it then runs under the mark above (150 ms, the mark itself: a whole march is never slower than in bands, so a try never runs a frame past it; nought never tries)',
  bandRetry: 'seconds of bands before the first try of the march whole (4); each try that finds them needed doubles the wait, to sixteen times this',
};
/** The controller's dials drawn in "A stuck frame": the bands' guard's, which acts whatever the give-way's switch says. */
const STUCK_KEYS: readonly (keyof typeof DYN_TUNE)[] = ['bandFrom', 'bandSafe', 'bandRetry'];
const GIVE_UNITS: Readonly<Record<string, string>> = { fps: '/s', calm: 's', calmMost: 's', bandFrom: 'ms', bandSafe: 'ms', bandRetry: 's', cardEvery: 'frames' };

/**
 * The march's dials drawn in "Cloud shadows" (row 24a's close), in its order after the shadow on the ground: the shadow on lower clouds,
 * its reach and the light it lets through (wave 7's `longDiffuse`), then the sky's light under higher clouds and a deck's underside as
 * that light (wave 7's `deckSky`).
 */
const SHADOW_MARCH_KEYS: readonly (keyof typeof CLOUD_TUNE)[] = ['longShadows', 'longReach', 'longDiffuse', 'openness', 'deckSky'];
/**
 * Wave 7c: the march's dial drawn in "The look", right after the octaves' last (`octaveBase`), since it is the octaves' deep light: "Deep
 * light" (`deepLight`), its key the march's (the brief's).
 */
const LOOK_MARCH_KEYS: readonly (keyof typeof CLOUD_TUNE)[] = ['deepLight'];
const LOOK_MARCH_AFTER: keyof typeof CLOUD_LOOK = 'octaveBase';

/** "Cloud shadows"' note, and its first dial's (the shadow on the ground and everything lit). */
const SHADOWS_NOTE = "The clouds' shadows, all needing the light bake (its switch is the march's, just before): on the ground and everything the sun lights, on lower clouds with the light that comes through them grey, and the sky's own light under higher clouds with a deck's underside lighting the cloud below. Where the bake has nothing (switched off, its grids not yet whole, past its 64 km) the ground keeps the client's grey tile and the clouds their light march alone.";
const SHADOW_STRENGTH_NOTE = "how dark the clouds' shadow is on the ground, the far rings, buildings, people, leaves and the haze's sunlit air (the god rays): the cloud's depth toward the sun times this; more is darker, 0 none (1, the clouds' own depth); a move shows over the light bake's next round (2 s); needs the light bake";

/** The march's and the look's groups (made once a call; the menu asks once). */
export function marchDialGroups(): DialGroup[] {
  const dialOf = (k: keyof typeof CLOUD_TUNE): Dial => {
    if (MARCH_SWITCHES.has(k)) return { kind: 'choice', key: `tune.march.${k}`, label: MARCH_LABELS[k], note: MARCH_NOTES[k], choices: ON_OFF, get: () => ON_OFF[CLOUD_TUNE[k] > 0.5 ? 1 : 0], set: (v: string) => tuneMarch({ [k]: v }) };
    const [min, max] = CLOUD_TUNE_RANGE[k];
    // The most steps are whole (the march's loop counts them); every other dial takes its range's step.
    const step = k === 'raisedSteps' || k === 'raisedStepsHorizon' || k === 'lightCone' || k === 'marchBands' || k === 'liveSteps' ? 1 : stepOf(min, max);
    const d: NumberDial = { kind: 'number', key: `tune.march.${k}`, label: MARCH_LABELS[k], note: MARCH_NOTES[k], min, max, step, unit: MARCH_METRES.has(k) ? 'm' : (MARCH_UNITS[k] ?? ''), get: () => CLOUD_TUNE[k], set: (v: number) => tuneMarch({ [k]: v }) };
    // (The shadow on lower clouds' reach, kept in metres as its key, said in km beside them.)
    if (k === 'longReach') d.text = (v: number) => `${Math.round(v / 100) / 10} km`;
    return d;
  };
  const march: Dial[] = (Object.keys(CLOUD_TUNE) as (keyof typeof CLOUD_TUNE)[]).filter((k) => !SHADOW_MARCH_KEYS.includes(k) && !LOOK_MARCH_KEYS.includes(k)).map(dialOf);
  const look: Dial[] = (Object.keys(CLOUD_LOOK) as (keyof typeof CLOUD_LOOK)[]).flatMap((k): Dial[] => {
    const [min, max] = CLOUD_LOOK_RANGE[k];
    const d: NumberDial = { kind: 'number', key: `tune.look.${k}`, label: LOOK_LABELS[k], note: LOOK_NOTES[k], min, max, step: stepOf(min, max), unit: LOOK_UNITS[k] ?? '', get: () => CLOUD_LOOK[k], set: (v: number) => tuneLook({ [k]: v }) };
    // (Wave 7c: "Deep light" right after the octaves' last dial.)
    return k === LOOK_MARCH_AFTER ? [d, ...LOOK_MARCH_KEYS.map(dialOf)] : [d];
  });
  // Step 6b: the clouds give way under load (`cloudDyn.ts`): its switch as two buttons, its numbers as sliders.
  const giveOf = (k: keyof typeof DYN_TUNE): Dial => {
    if (k === 'on') return { kind: 'choice', key: `tune.give.${k}`, label: GIVE_LABELS[k], note: GIVE_NOTES[k], choices: GIVE_SWITCH, get: () => GIVE_SWITCH[DYN_TUNE[k] > 0.5 ? 1 : 0], set: (v: string) => tuneDyn({ [k]: v === GIVE_SWITCH[1] ? 1 : 0 }) };
    const [min, max] = DYN_TUNE_RANGE[k];
    const step = k === 'panic' || k === 'fps' || k === 'bandFrom' || k === 'bandSafe' || k === 'cardEvery' ? 1 : stepOf(min, max);
    return { kind: 'number', key: `tune.give.${k}`, label: GIVE_LABELS[k], note: GIVE_NOTES[k], min, max, step, unit: GIVE_UNITS[k] ?? '', get: () => DYN_TUNE[k], set: (v: number) => tuneDyn({ [k]: v }) };
  };
  const give: Dial[] = (Object.keys(DYN_TUNE) as (keyof typeof DYN_TUNE)[]).filter((k) => !STUCK_KEYS.includes(k)).map(giveOf);
  // Row 24a's close: "Cloud shadows", every shadow the clouds cast, together (his of 7 December: "these should be organized together and
  // should also be clearer to distinguish"): on the ground and everything lit (`cloudSun.ts`), on lower clouds, its reach and the light
  // under decks, and the sky light under higher clouds with a deck's underside lighting the cloud below (the march's keys, kept:
  // `tune.march.longShadows` and kin; wave 7's `longDiffuse` and `deckSky`).
  const shadows: Dial[] = [
    { kind: 'number', key: 'tune.shadow.strength', label: 'On the ground and everything lit', note: SHADOW_STRENGTH_NOTE, min: CLOUD_SHADOW_RANGE.strength[0], max: CLOUD_SHADOW_RANGE.strength[1], step: stepOf(CLOUD_SHADOW_RANGE.strength[0], CLOUD_SHADOW_RANGE.strength[1]), unit: '×', get: () => CLOUD_SHADOW_TUNE.strength, set: (v: number) => tuneShadow({ strength: v }) },
    ...SHADOW_MARCH_KEYS.map(dialOf),
  ];
  // The march's group stays first (the console's and the suites' place for it); the one list has its own order (`cloudDialGroups`), the
  // march with the light bake's switch at its end and "Cloud shadows" right after it.
  return [
    { title: 'The march', note: "How the clouds are marched (CLOUD_TUNE): the trace, the steps, the reach, the light bake. Every world's.", dials: march },
    { title: 'The clouds give way', note: "Under load the clouds alone give way (his answer of 4 December): their picture is drawn smaller, three sizes down one ladder, never with fewer steps nor a shorter reach, and back up after a long calm (DYN_TUNE, `cloudDyn.ts`; `__debug.clouds()` says where it stands).", dials: give },
    { title: 'The look', note: "How every layer but the high ice is read from the map and lit (CLOUD_LOOK): the warp's tile, lean, warp, phase, powder, octaves and the deep light, ambient. Every world's. The high ice's own light is on the Cirrus page of Type sheets. Deep in a cloud, wherever 'Deep light' gives more light than the octaves and the glows on them, its light is drawn instead, so those dials set the light only down to where it takes over (turned down, it takes over nearer the skin).", dials: look },
    { title: CLOUD_SHADOWS_GROUP, note: SHADOWS_NOTE, dials: shadows },
    { title: 'A stuck frame', note: "A guard, not a look: while a frame is stuck the march is drawn in its tier's bands, each its own submission to the card, so a system's watchdog does not end it and take the card with it. The picture is the same; it acts whether or not the clouds give way.", dials: STUCK_KEYS.map(giveOf) },
  ];
}

/** "Cloud shadows"' title (the one list's last group, after the march and its light bake switch). */
export const CLOUD_SHADOWS_GROUP = 'Cloud shadows';
