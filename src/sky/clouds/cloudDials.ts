// The march's and the look's sliders for the debug menu's `clouds` (the GPU port's pass 3, wave 1, maker V): every number of
// `CLOUD_TUNE` (`cloudTune.ts`) and `CLOUD_LOOK` (`cloudShape.ts`) as a dial, each set through the helper's own setter
// (`tuneMarch`, `tuneLook`), its key the helper's argument path (`clouds({ tune: { march: { steps } } })`), so a slider moved
// copies out as the line that keeps it. Feel is the owner's: these are his to move. Pure.

//
// The lab and the debug menu draw ONE list (`cloudDialGroups`, the lab-and-menu build of 3 December): the same groups, labels, notes,
// order and ranges in both, the scale, the type curves and each low type's sheets by situation included, so the two can never drift.
// Every label is plain words (the key stays the console's). The menu adds one group at the end, Advanced, for what the game reads and
// the lab does not show (the stack and its layers, the map's tune, the ships' ceiling: `cloudRun.ts`' `cloudDialSet`).

import type { Dial, DialGroup, NumberDial } from '../../ui/dials.ts';
import { BAKE_SWITCH, CLOUD_TUNE, CLOUD_TUNE_RANGE, MARCH_WAYS, tuneMarch } from './cloudTune.ts';
// Row 24a's item 8: the clouds' shadow's dials.
import { CLOUD_SHADOW_RANGE, CLOUD_SHADOW_TUNE, tuneShadow } from './cloudSun.ts';
import { DYN_TUNE, DYN_TUNE_RANGE, tuneDyn } from './cloudDyn.ts';
import { CLOUD_LOOK, CLOUD_LOOK_RANGE, tuneLook } from './cloudShape.ts';
import { CLOUD_HIGH_TYPES, CLOUD_TYPES, CLOUD_TYPE_WORDS, type CloudTypeId } from './cloudLayers.ts';
import { PROFILE_CURVE_RANGE, PROFILE_LOOK, PROFILE_LOOK_RANGE, PROFILE_TYPE_TUNE, tuneProfile, tuneProfileType, type ProfileCurves } from './cloudProfile.ts';
import { RECIPE_RANGE, RECIPE_TUNE, type RecipeDial } from './cloudRecipe.ts';
// Step 2's part B: the situations' strength dials, and each low type's sheets by situation.
import {
  SHEET_ANVIL_KEYS,
  SHEET_KEYS,
  SHEET_KEY_NOTES,
  SHEET_KEY_WORDS,
  SHEET_TUNE,
  SHEET_TUNE_RANGE,
  SHEET_TYPES,
  SHEETS,
  SITUATIONS,
  SITUATION_NOTES,
  SITUATION_WORDS,
  baseOf,
  changeHeld,
  changeOf,
  clearSheetBase,
  clearSheetChange,
  setSheetBase,
  setSheetChange,
  sheetRangeOf,
  situationTakes,
  type SheetTuneKey,
} from './cloudSheets.ts';
import { CLOUD_SCALE, CLOUD_SCALE_RANGE } from './cloudScale.ts';
// Step 3: the Storms tab's dials.
import { STORM_CEILING_RANGE, STORM_RANGE, STORM_TUNE, STORM_WORLD, stormPartMinutes, type StormDial } from './cloudStorm.ts';

/** A slider's step from its range: whole numbers over a hundred, halves over ten, hundredths below, thousandths under one. */
function stepOf(min: number, max: number): number {
  const span = max - min;
  return span > 10000 ? 100 : span > 100 ? 1 : span > 10 ? 0.5 : span > 1 ? 0.01 : 0.001;
}

/** What each dial does, in a line (the slider's note): the start and its reason are in the dial's own comment. */
const MARCH_NOTES: Record<keyof typeof CLOUD_TUNE, string> = {
  trace: "the trace's share of the display each way (a half: a quarter of the pixels marched)",
  rayBudget: 'the most rays a frame; a larger display shrinks its trace to it',
  steps: 'the most steps a ray looking straight up takes (the tier sets it)',
  nearStep: 'metres a step over the first stretch from the lens',
  nearReach: 'metres from the lens stepped at the near step',
  grow: "past that, a step is its distance's share",
  farStep: 'the longest a step grows with distance, metres',
  reach: 'metres the march reaches; past it the sky is clear',
  lightReach: 'metres the light march looks toward the light',
  minTransmittance: 'a ray ends when this little gets through',
  clearGrow: 'how fast steps grow where the map holds no cloud',
  jitter: "the first step's jitter moves each frame (1) or holds (0)",
  jitterHoldFrom: "metres from the lens past which each pixel's jitter holds still (no flicker); nearer it walks each frame (0 held everywhere)",
  heldSmooth: "how much held far cloud is read through a smooth 4 by 4 filter of the trace's cells (its fixed dither read as a gradient; 0 none)",
  heldBlur: "that filter's cell, trace texels, 1 to 2 (1 the trace's own; 2 its two by two means, about two and a half screen pixels of blur)",
  heldStale: "how wholly a pixel not marched this frame keeps its history where its cloud is held, at rest (1: no neighbours' rays mixed in, no ripple)",
  heldStill: "trace pixels a frame of motion over which that whole keep eases out (in motion a held history smears)",
  depthMatch: "how near a trace texel's depth must be a pixel's, a share of its distance",
  // Pass 3, wave 2 (maker T): the tier's steps, the fill-in, flight mode, the storm reach and the fade.
  stepsHorizon: 'the most steps a ray along the horizon takes (the tier sets it)',
  lightExtra: "Ultra's eighth light step on (1) or off (0) (the tier sets it)",
  reuse: 'the fill-in: a quarter of the trace marched a frame, the rest from history (1), or every pixel every frame (0)',
  history: 'how much of its history a freshly marched pixel keeps',
  clampWiden: "how far past the new rays' spread a history may stand, a share of that spread",
  motionFrom: 'trace pixels a frame a point moves before its history counts for less',
  motionTo: '...and by which it counts for only the keep below',
  motionKeep: "the history's weight left for a fast-moving point",
  distChange: 'a history whose cloud distance changed by more than this share is dropped',
  reactive: 'how hard a cloud tells the edge smoothing to trust the new frame',
  flightTrace: "flight mode's trace, a share of the display each way (the whole of it marched each frame)",
  flightHistory: 'how much of its history each pixel keeps in flight mode (0: nothing reused)',
  flightNear: 'metres from a deck within which a fast climb enters flight mode',
  flightClimb: 'metres a second up or down that counts as a fast climb',
  flightHold: 'seconds flight mode holds after its reason has gone',
  stormReach: 'metres a layer holding towers or storms reaches',
  towerReach: "1: a heap deck whose towers the map's tower factor raises reaches as far as a storm's; 0: storm types alone",
  fade: "the share of each layer's reach over which its clouds fade out",
  // The look wave, round 1: sampling.
  jitterHashFrom: "metres past which the steps' jitter is hashed grain, not the far honeycomb (120000: never)",
  // The colour wave (pass 3, W1): the fine surface step.
  surfaceSteps: "short steps a cloud's surface is walked again in where a sample first meets it (fur at the edges; 0 off)",
  surfaceStep: 'the longest of those short steps, metres',
  surfaceReach: 'metres from the lens within which the surface is walked again',
  surfaceDepth: 'the optical depth walked on into a cloud in short steps once met (its lit skin; 0 stops at the edge)',
  surfaceFlight: 'metres from the lens within which the surface is walked again in flight mode (0: not in flight)',
  // Pass 3, W2a ("no fur"): the sampling and the history over frames.
  lensStep: 'metres a step at the lens (fogs a hull close by in flight by degrees)',
  lensGrow: "that step's growth, metres a metre out, until it meets the near step",
  edgeSearch: "halvings of the stretch before a cloud's first sample that find its edge without lighting it (0: W1's walk)",
  surfaceFrom: 'the shortest distance step, metres, the edge search is for (nearer, the lens steps are skin steps)',
  surfaceSeen: 'the least a ray must still let through for the edge search and skin walk to run (0: at every surface)',
  glowStep: "how much shorter the steps are in the sun's glow, a share",
  glowDeg: "the sun's glow's reach, degrees from the sun",
  blueNoise: "the rays' jitter from the blue-noise mask (1) or the interleaved noise and hash (0)",
  jitterStart: "the share of each ray's jitter laid once at its start rather than within each step",
  historyNear: 'how much of its history a freshly marched pixel of near cloud keeps',
  historyNearTo: 'metres within which the near keep holds whole',
  historyFar: 'metres past which the far keep (history) holds',
  historyStale: 'how much of its history a pixel not marched this frame keeps (the rest its neighbours\' new rays)',
  historySharp: 'the history fetched by Catmull-Rom (1) or bilinear (0)',
  sharpRing: 'the sharp fetch held to the four texels the bilinear reads (1), no ringing',
  sharpMove: 'trace pixels a frame of motion by which the sharp fetch has given way to the bilinear (0 never)',
  clampMove: "the history's clamp widening in motion, a share of the new rays' box (clampWiden's at rest)",
  sameSurface: "the same-surface rule: a history that stopped elsewhere looks for a neighbour that stopped at this pixel's surface (1)",
  youngMost: 'samples a young history averages evenly before the keeps take over (0 off)',
  surfaceMatch: "two ray ends (the scene's surface under a pixel) are one surface within this share",
  surfaceMatchM: 'two ray ends are one surface within the share above plus these metres',
  cutMove: 'metres a frame the camera moves past which the history resets',
  cutTurn: 'degrees a frame it turns past which the history resets',
  cutZoom: 'the zoom ratio a frame past which the history resets',
  // Pass 3, W2b: the bands go.
  searchReach: "metres from the lens within which a cloud's edge is searched for (no light) where a sample first meets it",
  searchFlight: "metres from the lens within which a cloud's edge is searched for, in flight mode",
  straddle: "past the walk's reach, the step across a cloud's surface lit in its cloud stretch alone (1) or anywhere in it (0, wave 1 to W2a's)",
  straddleDepth: "a step's optical depth by which that is whole (a thin step keeps its one sample, which is right on average)",
  growMost: "the most a step grows over clear map, a multiple of its distance's own (8 since wave 1)",
  // Pass 3, W2b fix 2.
  growOverTops: "how much the air over a heap's top or under its base counts as clear map for that growth (0: only clear map)",
  growSearch: "a grown step that meets cloud has its edge searched past the search's reach, flight mode's included (1), or not (0)",
  // The static wave, part 2: fine steps inside cloud, big strides over empty air.
  cloudStepK: "the step inside cloud, times the root of its distance (0.25: 25 m at 10 km; 0 off, the distance step everywhere)",
  cloudStepMin: 'the shortest the step inside cloud may be, metres',
  cloudStepEmpty: "empty samples in a row past a cloud's edge before the long steps take over again",
  cloudStepTau: 'the optical depth a fine step should hold, under which it lengthens toward the distance step (thin cloud; 0 never)',
  cloudStepDepth: "the optical depth walked into a cloud in fine steps from its edge, then the long steps again (its lit skin)",
  cloudNear: "how near a cloud's cut (widths of its edge band) an empty sample counts, so the stretch is walked again in approach steps (0 off)",
  cloudApproach: 'the approach step near a cloud, in fine steps',
  cloudApproachMost: 'the most steps the fine walk and the approach together add to one ray, every entry, sample and approach counted (a cost dial; 0 no approach, 256 unbounded)',
  cloudApproachEase: "how far the approach step eases toward the distance step in the near band's outer part (0 never)",
  cloudNearFrom: 'metres from the lens from which the approach runs (nearer, the distance step is already short)',
  cloudStepFlight: 'metres from the lens within which the fine walk runs in flight mode (0: not in flight)',
  clearMost: "on foot, metres a step may grow to over clear map and over a heap's top (longer is cheaper and steps over small heaps, leaving fixed holes)",
  clearMostFlight: "the same in flight mode, where every ray is marched each frame (longer is cheaper and loses small far heaps)",
  // The static wave, part 3: the noise's mips.
  noiseMip: "the noise's level against the trace pixel's footprint, in levels (0 the footprint's; -8 the finest everywhere)",
  lightMip: "the light march's noise level against each light step's length, in levels (-8 the finest everywhere)",
  // The flight flip (4 December): the empty-air jump and the raised budget by flight mode, and the clouds' clock.
  footWay: "how the march spends its rays out of flight mode: today's budget (the march as before the jump), the skip (empty air crossed with no step spent) or the raised budget (more steps, no skip); flips the frame flight mode changes",
  flightWay: "the same in flight mode (a ship's camera inside a band): today's budget, the skip, or the raised budget; the skip is the cheaper in flight but draws less of a thick deck than the raised budget, or none of it",
  raisedSteps: 'the raised budget: the most steps a ray looking straight up takes (where a way is the raised budget)',
  raisedStepsHorizon: 'the raised budget: the most steps a ray along the horizon takes',
  clockSpeed: "the clouds' own clock, times real time, so you can watch them drift, the weather change and storms be born, grow, rain and die (1: the shared clock itself; this machine's alone)",
  // Step 6 (the clouds cost less): the light's reads; the quality tier sets them (High's and Ultra's are every read).
  lightCone: "how many of the light march's six cone reads each lit sample takes, 3 to 6 (fewer is cheaper and its light coarser: the cone read in fewer, longer steps; the quality tier sets it; each count is a program of its own, drawn once it has been built a moment later)",
  // Step 6b (the Mac lost its device at Ultra): the march's submissions.
  marchBands: "the march drawn in this many bands of rows, each its own submission to the card, so no one submission holds the whole march (a system's watchdog ends work that runs too long and the device goes with it); the picture is the same to the bit at any count; the quality tier sets it (4 at Ultra, else 1), and they are drawn only while a frame is stuck past the give-way's bands mark (150 ms)",
  // Row 24a (the light bake): its switch, its live steps and cadence; and its close's "Cloud shadows" (the shadows on lower clouds and
  // the sky light under higher clouds, drawn in their own group beside the clouds' shadow on the ground: `marchDialGroups`).
  lightBake: "on: the light march's steps past 180 m read from two grids baked on the card a little at a time, one read for every layer at once (cheaper, and what casts the clouds' shadow on the ground and lets the shadows on lower clouds and the sky light under higher clouds be); off: today's light march and the client's grey tile on the ground; a program each, built a moment later",
  liveSteps: "with the light bake, the light steps each lit sample takes itself before its one read, 1 to 3 (the cone's first three, to 180 m: the rims and the glow); the quality tier sets it (High 3, Medium 2, Low 1); a program each",
  bakePeriod: 'the light bake made whole again every this many seconds by the clock (a share of it each frame); longer is cheaper and its shadows lag the clouds more (2)',
  bakeRealClock: "on: the light bake keeps its period by the wall clock at any frame rate; off: the game's own clock, which stops counting past a twentieth of a second a frame, so under 20 frames a second the bake runs slower (off to start). On, under 20 fps the bake's light trails the drifting clouds by half as much, at about twice the bake's rows a frame there; a frame counts at most an eighth of the period, so a stall bakes no more than that",
  bakeKeep: "on: the light bake keeps what it has baked through a change of the window's size, and through a gap shorter than its period when the clouds were not drawn (the gap one long frame, what came into its grids handed over), so the far ground's cloud shadow no longer drops to the client's grey tile for 4 s after them (a resize read on the PC: none on, 4 s off); a teleport, a new world, a change of the layers, the light handed over at dusk or the clouds stood down still start it again; off to start, as before",
  bakeFirstSweeps: "how much faster the light bake works while it starts again after a cut (a teleport, a resize, a ship room, a change of the layers, the light handed over at dusk), times its usual pace: 1 to start, 4 s of the client's grey tile on the far ground before the clouds' shadow comes back (read on the PC after a resize); 2 makes it 2 s, 4 makes it 1 s, each at that many times the bake's rows a frame for those seconds",
  longShadows: 'on: a high deck or an anvil casts the sun\'s shadow on the clouds below it, and a low sun lays dark lanes across them; needs the light bake; a program of its own (off to start)',
  longReach: "how far toward the sun the bake gathers the cloud that shades lower clouds, and the ground's shadow with it; more is farther (nothing past 64 km is baked; 150 km, the stack's top, to start); needs the light bake",
  openness: "not the sun's shadow: how much higher clouds dim the sky's own light on the clouds beneath them; more is more shade, 0 none (1, the cloud above as deep as it is); needs the light bake",
};

const LOOK_NOTES: Record<keyof typeof CLOUD_LOOK, string> = {
  shapeTile: "metres the shape noise repeats over: its billows' size",
  tallness: "the shape noise's height against its width",
  curl: 'metres the curl turns the noise composite at a base',
  anvilFrom: "where an anvil's reach downwind begins (less 0.15), a share of a tower's column",
  anvilTo: "where an anvil's reach downwind is whole, a share of a tower's column",
  forward: "the forward lobe's eccentricity (the silver lining)",
  back: "the back lobe's (a sunlit face with the sun behind)",
  forwardShare: "the forward lobe's share of the light scattered once (the rest the back lobe's)",
  albedo: 'how much of the light a droplet scatters rather than takes',
  octaveExtinction: "each octave of multiple scattering's light extinction",
  octaveLight: "each octave of multiple scattering's share of the light",
  octavePhase: "each octave of multiple scattering's phase eccentricity",
  powder: 'how dark thin edges facing away from the light are',
  ambient: "the share of the sky's light that reaches the clouds (their shaded sides)",
  belly: "a layer's base's ambient against its top's",
  cone: "the light march's cone, a share of the distance",
  nightDrama: "the share of the night's floor (the land's light from the whole sky) the clouds take: 0 a real night (clouds only as stars missing), 1 lit as the land is",
  // The look wave, round 1: light that knows its depth in the cloud.
  rim: "the sharp forward lobe's share of single scattering: the silver rim before the sun",
  rimSharp: "the rim lobe's eccentricity: how thin the rim is",
  rimLow: "the rim's extra share at a low sun: the brighter sunset rim",
  glow: "the inner glow of a cloud's deep heart with the sun ahead",
  skyAbove: "how strongly the cloud above a sample takes the sky's light away (dark bellies and storm bases)",
  skyFill: "the share of a cell's column above counted as cloud for the sky's light",
  skyLeast: "the least of the sky's light left under the thickest cloud",
  skyBorrow: "how the light march's depth takes the sunward sky away from a shaded side (two colours at dusk)",
  // The look wave, round 2: lean and changing edges, the lit colours, the moon.
  lean: 'metres a cloud leans downwind per metre up, at a 10 m/s wind',
  anvilReach: "metres an anvil spreads downwind past its tower's cell",
  warp: "metres the map's read is warped sideways up each column (lobed towers, no straight-edged gaps)",
  evolve: 'm/s the noise composite churns against the shape (edges that change over minutes)',
  rainBelly: "optical depth added under a tall column's lowest third (darker rain bellies)",
  sunNeutral: "by day, the share the clouds' sunlight is taken toward neutral white",
  neutralFrom: 'degrees of sun down to which that white balance holds whole',
  neutralTo: "degrees of sun by which it has eased out to the sun's own colour",
  duskAmbient: "the clouds' ambient at a low sun, a share (measured: it does not turn the pink lit sides orange)",
  moonLight: "the moon's light on the clouds, a factor (silver moonlit edges)",
  // The look wave, round 3: a lit face as bright as a cloud's.
  octaveGain: "multiple scattering's strength, a factor on its octaves (bright lit faces; 1 round 2's)",
  airFront: 'the air between the eye and a cloud, a share (its violet at dusk is what turns lit sides pink; 1 as the air makes it)',
  // The colour wave (pass 3, W1): the shade.
  octaveBase: "the octaves' light at a layer's base against its top (the demo's ramp; 1 none)",
  groundBounce: "the sunlit ground's light thrown up into a cloud's base, a share of its radiance (0 none)",
};

/** The shape proof: what each of the density's dials does, in a line (its start and reason are in `cloudProfile.ts`). */
const PROFILE_NOTES: Record<keyof typeof PROFILE_LOOK, string> = {
  sigma: 'extinction a metre at a density of one: how quickly a path into a heart turns opaque (thin edges stay see-through)',
  baseStep: "the share of a cloud's column over which every type's base firms (flat bases)",
  erosion: "how hard the noise eats the body, times each type's own erosion (0: the smooth body alone)",
  wispyBand: "the half width of the turn from wisps (below each type's own height) to billows (above it), a share of the column",
  billowFine: 'how soon the billows hand over to their finer channel going in from the edge (a power of the depth)',
  sharpen: "the power the eroded density is raised to: under one crisper skins, 1 a soft linear ramp",
  anvilFrom: "where an anvil's spread begins, a share of a tower's column",
  anvilTo: "where an anvil's spread is whole, a share of a tower's column",
  anvilPower: "the grade's power at a full anvil (under one spreads the top past the tower)",
  ambientDepth: "how much the sky's light falls with depth into a cloud (creases and a heart dark in shade; 0 none)",
  ambientPower: 'that fall as one less the depth to this power',
  ambientLeast: "the least of the sky's light kept at a heart",
  glow: "the glow of light scattered many times, by depth into a cloud (a lit heart, dark rims; 0 none)",
  glowPower: 'the glow by depth is the depth into the cloud to this power',
  glowBase: "the glow at a layer's base against its top",
  relaxAway: "the glow's extinction looking away from the sun, a share of the light march's depth",
  relaxToward: "...and looking toward it deep inside (the light behind a sheet of cotton)",
  noiseTile: "metres the noise composite repeats over: the billows' and the wisps' size",
  coverLift: "the graded cover lifted (over 0) or lowered (under 0: each cloud's footprint drawn further in), every type at once, set to compare the profile's amount of cloud with the older model's (0: the map's grade; each type's own lift is in the type curves)",
  nearBand: "how near a cloud's eroded edge an empty sample counts, so the march walks it again in short steps (sampling, not a look)",
  todayGlow: "the light's inner glow's share (the look's glow), beside the glow by depth (1 its whole)",
  holdFrom: "metres from the lens past which the march holds each pixel's jitter still (nearer it walks each frame; sampling, not a look)",
  stepMip: "how much finer than a step its noise may be read, in levels (near cloud's speckle against its sharpness; 12 by the pixel alone; sampling, not a look)",
};

/** The shape proof: what each type's curve does (`ProfileCurves`). */
const CURVE_NOTES: Record<keyof ProfileCurves, string> = {
  baseFloor: 'the density just over the shared base step (a hard flat base near 1, a soft one low)',
  baseRamp: "the share of the column over which the base rises to whole",
  topFrom: 'where in the column the top starts to fall',
  topMid: "what is left of it by the column's top (a dome low, a slab or an anvil near 1)",
  topCut: "the share of the column over which the top is cut to nothing (a hard top small)",
  wispyAt: 'where in the column the erosion turns from wisps to billows (over 1: wisps throughout)',
  coverLift: "this type's own cover lift, added to the density's: under 0 its clouds' footprints drawn further in, over 0 out",
};

/** The density's dials in words (the key stays the console's: `clouds({ tune: { profile: { sigma } } })`). */
const PROFILE_LABELS: Record<keyof typeof PROFILE_LOOK, string> = {
  sigma: 'Extinction',
  baseStep: 'Flat base share',
  erosion: 'Erosion',
  wispyBand: 'Wisps to billows band',
  billowFine: 'Billows to their finer channel',
  sharpen: 'Skin sharpness',
  anvilFrom: 'Anvil spread begins',
  anvilTo: 'Anvil spread whole at',
  anvilPower: 'Anvil grade power',
  ambientDepth: 'Sky light falls with depth',
  ambientPower: "Sky light's fall power",
  ambientLeast: 'Least sky light at a heart',
  glow: 'Glow by depth',
  glowPower: "Glow's power",
  glowBase: 'Glow at the base',
  relaxAway: 'Glow away from the sun',
  relaxToward: 'Glow toward the sun',
  noiseTile: 'Noise size',
  coverLift: 'Cover lift',
  nearBand: 'Walk again near the edge',
  todayGlow: 'Inner glow share',
  holdFrom: 'Jitter held from',
  stepMip: 'Noise finer than the step',
};

/** Each type's curve in words. */
const CURVE_LABELS: Record<keyof ProfileCurves, string> = {
  baseFloor: 'base floor',
  baseRamp: 'base ramp',
  topFrom: 'top falls from',
  topMid: 'top left at the top',
  topCut: 'top cut over',
  wispyAt: 'wisps turn to billows at',
  coverLift: 'cover lift',
};

/**
 * The density's group: every one of its dials, each through its own setter (`tuneProfile`), so a moved slider copies out as the line
 * that keeps it (`clouds({ tune: { profile: { ... } } })`).
 */
export function profileDialGroups(): DialGroup[] {
  const look: Dial[] = [];
  for (const k of Object.keys(PROFILE_LOOK) as (keyof typeof PROFILE_LOOK)[]) {
    const [min, max] = PROFILE_LOOK_RANGE[k];
    look.push({ kind: 'number', key: `tune.profile.${k}`, label: PROFILE_LABELS[k], note: PROFILE_NOTES[k], min, max, step: stepOf(min, max), unit: k === 'noiseTile' || k === 'holdFrom' ? 'm' : '', get: () => PROFILE_LOOK[k], set: (v: number) => tuneProfile({ [k]: v }) });
  }
  return [
    {
      title: 'The density (alto, cirro)',
      note: "The high clouds' density: it draws only a layer whose every type is alto or cirro (every other layer is His recipe's cut, since the one model of 3 December): the profile on Guerrilla's body, the 3D base shape times each type's height curve, the map's graded cover cut after it, eroded by the noise composite. One type alone: clouds({ layers: [{ name: 'alone', types: ['cirrus'], cover: [0.4, 0.4, 0.4, 0.4, 0.4] }] }), any of the eleven by name; clouds({ reset: true }) puts the world's own back. Density by type: the ` menu's Advanced, the type's own page; by layer: a layer's Density. README, 'The shape proof in the game'.",
      dials: look,
    },
  ];
}

/**
 * The dials taken out of the list, and why (the lab-and-menu build: "remove what is stale"): the game reads none of them, so a slider
 * would move nothing. Their console keys still take a number, so a line or a bench that sets one keeps working.
 */
export const CLOUD_STALE_DIALS: readonly { keys: string; why: string }[] = [
  {
    keys: 'tune.profileTypes.<stratus, stratocumulus, cumulus, towering, cumulonimbus, nimbostratus>.<every curve>',
    why: "the low types' curves of ours' profile: since the one model ours draws only a layer whose every type is alto or cirro (`cloudLayerHigh`), and a low type's place is the cut's, whose curves are His recipe's (the type curves' Full to and Top at)",
  },
];

/**
 * Each type's height curve, as what draws it reads it: a low type's are the cut's (`tune.recipe.<type>From` and `To`, His recipe's
 * shared start that each type's sheet reads until he moves it there), an alto or cirro type's ours' profile's
 * (`tune.profileTypes.<type>.<curve>`). One page a type; the lab shows the pages of the types it laid.
 */
export function typeCurveGroup(): DialGroup {
  const dials: NumberDial[] = [];
  for (const t of CLOUD_TYPES) {
    if (CLOUD_HIGH_TYPES.has(t)) {
      for (const k of Object.keys(PROFILE_CURVE_RANGE) as (keyof ProfileCurves)[]) {
        const [min, max] = PROFILE_CURVE_RANGE[k];
        dials.push({ kind: 'number', key: `tune.profileTypes.${t}.${k}`, label: `${CLOUD_TYPE_WORDS[t]}: ${CURVE_LABELS[k]}`, note: CURVE_NOTES[k], min, max, step: stepOf(min, max), unit: '', page: [t], get: () => PROFILE_TYPE_TUNE[t][k], set: (v: number) => tuneProfileType(t, { [k]: v }) });
      }
      continue;
    }
    for (const end of ['From', 'To'] as const) {
      const k = `${t}${end}` as RecipeDial;
      const [min, max] = RECIPE_RANGE[k];
      dials.push({ kind: 'number', key: `tune.recipe.${k}`, label: RECIPE_LABELS[k], note: RECIPE_NOTES[k], min, max, step: stepOf(min, max), unit: '', page: [t], get: () => RECIPE_TUNE[k], set: (v: number) => CLOUDS_TUNE_HOOK.tune({ recipe: { [k]: v } }) });
    }
  }
  return {
    title: 'The type curves',
    note: "Each type's height curve, shares of its column: a low type's are the cut's (where its top starts to thin and where it is gone; each type's sheet reads them until moved there), an alto or cirro type's ours' profile's (its base, where its top falls and is cut, where its wisps turn to billows).",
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
  stratocumulusFrom: "stratocumulus: the share of its column it stands whole to (more, fuller rolls). His 0.1 (his shares of his 3.5 km slab: in our own 700 m stratocumulus layer his start draws a roll some 200 m thick; raise the end toward 1 for a deck filling its layer). The alto and cirro types in a low layer take these too",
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

/** The cut's type curves (each low type's Full to and Top at): their sliders are the type curves' group's, never His recipe's too. */
export const RECIPE_CURVE_KEYS: ReadonlySet<RecipeDial> = new Set<RecipeDial>(
  (['stratus', 'stratocumulus', 'cumulus', 'towering', 'cumulonimbus', 'nimbostratus'] as const).flatMap((t) => [`${t}From`, `${t}To`] as RecipeDial[]),
);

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
      note: "The low clouds (every layer but alto and cirro alone): his whole shape generation (after the method of the 2016 Stingray clouds plugin and post, our code), its cut set at each place by our map. In order: the noise (Fluffy to billowy to Swirl strength), the carving (Carving, Wispy edges, Thickness), where the cloud grows and how tall (Heaps draw the edge, Groups gather the cover, Towers raise, Bases from the map, Flat base, Dense from; each type's curve is the type curves' group), the wetness, the anvil, the motion, the outlines' slow change and the shading. Cover is the layer's own (0 clear to 1 overcast). The dials each low type's sheet holds (the sizes, Carving, Wispy edges, Thickness, Flat base, Dense from, the curves, the wetness pair, Updraft, the anvil's three) are here the SHARED START every sheet reads until its sheet moves them for that type (Type sheets; clouds({ tune: { sheets } })). From the console: clouds({ tune: { recipe: { heapsDraw: 0.5 } } }).",
      dials,
    },
  ];
}

/**
 * Step 2's part B: each low type's sheet by situation, as sliders (the lab's Type sheets and the menu's, one group): a page for each
 * sheet and situation (Base and the ten), a slider for every dial the situation may hold. A Base slider shows and keeps the type's
 * base (the shared start, His recipe's, until moved for that type); a situation's shows the RESULT (base plus its change) and keeps
 * the change, so what it holds, what is copied and what the history steps through is the change (`hold`), and its ↺ clears it. A
 * dial a situation may not hold is no slider on that page: the page's notes say why. Keys `tune.sheets.<type>.<base|situation>.<dial>`,
 * the console's own form, so a moved slider copies out as the line that keeps it.
 */
export function sheetDialGroup(): DialGroup {
  const dials: NumberDial[] = [];
  for (let t = 0; t < SHEET_TYPES.length; t++) {
    const type = SHEET_TYPES[t];
    const tw = CLOUD_TYPE_WORDS[type];
    for (let s = -1; s < SITUATIONS.length; s++) {
      const part = s < 0 ? 'base' : SITUATIONS[s];
      for (let k = 0; k < SHEET_KEYS.length; k++) {
        const key = SHEET_KEYS[k];
        if (SHEET_ANVIL_KEYS.has(key) && type !== 'cumulonimbus') continue;
        if (s >= 0 && situationTakes(s, key)) continue;
        const [min, max] = sheetRangeOf(key);
        const more = SHEET_KEY_NOTES[key] ? ` (${SHEET_KEY_NOTES[key]})` : '';
        const unit = ['shapeTile', 'detailTile', 'curlTile', 'curlReach', 'flatBase', 'denseFrom', 'anvilDepth', 'anvilLean', 'stormAnvilDepth', 'anvilLid', 'overshoot'].includes(key) ? 'm' : key === 'rise' ? 'm/s' : key === 'overshootWidth' ? 'km' : '';
        const common = { kind: 'number' as const, key: `tune.sheets.${type}.${part}.${key}`, label: SHEET_KEY_WORDS[key], min, max, step: stepOf(min, max), unit, page: [type, part] as const };
        if (s < 0) {
          dials.push({
            ...common,
            note: `${SHEET_KEY_WORDS[key]}, ${tw}'s base: fair air, midday, a mature cloud, calm (the shared start, His recipe's, until moved here)${more}`,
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
    note: "Each low type's own sliders: its Base (fair air, midday, a mature cloud, calm) and the ten situations, each holding only the dials moved as a change from the base, added by how strongly each applies now (The situations). Pick the sheet and the situation; a situation's slider shows the result and keeps the change, and its ↺ clears it. Cover is never in a sheet. From the console: clouds({ tune: { sheets: { cumulus: { evening: { erodeHigh: 0.2 } } } } }).",
    facets: [
      { label: 'Sheet', choices: SHEET_TYPES.map((x) => ({ id: x, label: CLOUD_TYPE_WORDS[x], note: `${CLOUD_TYPE_WORDS[x]}'s own sheet` })) },
      { label: 'Situation', choices: [{ id: 'base', label: 'Base', note: 'fair air, midday, a mature cloud, calm' }, ...SITUATIONS.map((x) => ({ id: x, label: SITUATION_WORDS[x] }))] },
    ],
    pageNotes: (page) => {
      const type = page[0] as (typeof SHEET_TYPES)[number];
      const part = page[1] ?? 'base';
      const notes = SITUATION_NOTES[type] ?? SITUATION_NOTES.cumulus;
      const out: string[] = [];
      const said = notes[part as keyof typeof notes];
      if (said) out.push(said);
      const s = (SITUATIONS as readonly string[]).indexOf(part);
      if (s >= 0) {
        // What this situation may not hold says why (Updraft and the stretch are a base's alone; After rain moves no size, swirl or
        // lean; Raining, Growing and Dying only Carving, Wispy edges and Thickness).
        const refused = new Map<string, string[]>();
        for (const key of SHEET_KEYS) {
          if (SHEET_ANVIL_KEYS.has(key) && type !== 'cumulonimbus') continue;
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
 * its own two beside them, Storm here and Storm age (`clouds({ storm })`: one storm stood at a place and held at an age, the lab's own).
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

/** The group the debug menu adds after the shared list: what the game reads and the lab does not show (`cloudRun.ts`). */
export const CLOUD_ADVANCED = 'Advanced';

/**
 * THE one list of the clouds' dial groups, in the lab's order: the type curves, each low type's sheets, the scale, the situations'
 * strengths, the high clouds' density, his recipe, the look, the give-way, the march and "Cloud shadows" (right after the march, whose
 * last dials are the light bake's). The lab draws these as its tabs and the debug menu as its groups (with Advanced after them), so
 * labels, notes, order and ranges are one (`cloudDialList.test.ts` holds them equal). Made once a page by the run (`cloudDialSet`),
 * which reads what each shipped.
 */
export function cloudDialGroups(): DialGroup[] {
  const [march, give, look, shadows] = marchDialGroups();
  return [typeCurveGroup(), sheetDialGroup(), scaleDialGroup(), ...situationDialGroups(), stormDialGroup(), ...profileDialGroups(), ...recipeDialGroups(), look, give, march, shadows];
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
  gradeReach: ['Graded cover reaches (high clouds)', "How far into a cloud its graded cover reaches whole, a share of the room its cut leaves (ours' profile, the alto and cirro layers)."],
  gradePower: ["Grade's power (high clouds)", "The grade's power: under one, a fuller body."],
  smallScale: ['Small heaps see-through (high clouds)', "The density of a heap whose apex just passes its cut, a share of a full heap's: small heaps are see-through."],
  sizePower: ['Density grows with size (high clouds)', "How soon a heap's density grows to whole with its size."],
  tallRef: ['Column at density one (m, high clouds)', "The column, metres, at which a heap's density is one (its factor the root of its column over this)."],
  tallLeast: ['Least density factor (high clouds)', 'The least of that factor (a flat young heap).'],
  tallMost: ['Most density factor (high clouds)', 'The most of that factor (a tower: storms are dense).'],
  cloudSpread: ["Each heap's own spread (high clouds)", "Each heap's own seeded spread, a share either way: neighbours of one size differ as real heaps do."],
  sheetSpread: ["A sheet's slow spread (high clouds)", "A sheet's slow spread over the living group's patches, a share either way: a deck thicker and thinner in patches."],
  rainDensity: ['Denser where it rains (high clouds)', "How much denser a cloud is where it rains, a share at a full rate: its rain core's water."],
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
 * dial's own comment there). The sheets themselves (each low type's base and its ten situations) are the lab's Type sheets tab and the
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
      note: "How strongly each of the ten situations applies now (step 2's part B): the time of day's bells over the world's own day, the air's moisture by the world's character and the weather level, the wind aloft, the time since the rain ended, a place's wetness, and the span the sizes and the lean follow the weather over. Each low type's own changes for each situation are the lab's Type sheets tab (or clouds({ tune: { sheets: { cumulus: { evening: { erodeHigh: 0.2 } } } } })).",
      dials,
    },
  ];
}

/**
 * How a recipe slider reaches the clouds' own setter (`cloudRun.ts`' `tuneClouds`, which also asks for the preparation behind the
 * loading screen): handed in by the run as it loads, so this file stays free of the run.
 */
export const CLOUDS_TUNE_HOOK: { tune: (o: Record<string, unknown>) => string[] } = { tune: () => ['the clouds are not loaded'] };

/** The march's dials in words (the keys stay the console's: `clouds({ tune: { march: { steps } } })`), and their units. */
const MARCH_LABELS: Record<keyof typeof CLOUD_TUNE, string> = {
  trace: 'Trace size',
  rayBudget: 'Most rays a frame',
  steps: 'Most steps looking up',
  nearStep: 'Step near the lens',
  nearReach: 'Fine steps reach',
  grow: 'Step grows with distance',
  farStep: 'Longest step',
  reach: 'How far it reaches',
  lightReach: 'Light march reach',
  minTransmittance: 'A ray ends at this little light',
  clearGrow: 'Step growth over clear map',
  jitter: 'Jitter moves each frame',
  jitterHoldFrom: 'Jitter held still from',
  heldSmooth: 'Held far cloud smoothed',
  heldBlur: 'Smoothing cell',
  heldStale: 'Unmarched pixel keeps its history',
  heldStill: 'That keep eases out in motion',
  depthMatch: 'Depth match',
  stepsHorizon: 'Most steps along the horizon',
  lightExtra: 'Extra light step',
  reuse: 'Fill-in over frames',
  history: 'History kept',
  clampWiden: "History's clamp widened",
  motionFrom: 'Motion counts from',
  motionTo: 'Motion counts whole at',
  motionKeep: 'History kept in fast motion',
  distChange: 'History dropped past a distance change',
  reactive: 'Edge smoothing trusts the new frame',
  flightTrace: 'Flight mode trace size',
  flightHistory: 'Flight mode history kept',
  flightNear: 'Flight mode near a deck',
  flightClimb: 'Flight mode climb speed',
  flightHold: 'Flight mode holds for',
  stormReach: 'Storm layer reach',
  towerReach: 'Towers reach as far as storms',
  fade: 'Fade at the reach',
  jitterHashFrom: 'Hashed jitter from',
  surfaceSteps: 'Surface walk steps',
  surfaceStep: 'Surface walk step',
  surfaceReach: 'Surface walk reach',
  surfaceDepth: 'Surface walk depth',
  surfaceFlight: 'Surface walk reach in flight',
  lensStep: 'Step at the lens',
  lensGrow: "Lens step's growth",
  edgeSearch: 'Edge search halvings',
  surfaceFrom: 'Edge search from a step of',
  surfaceSeen: 'Edge search needs this much light',
  glowStep: "Shorter steps in the sun's glow",
  glowDeg: "Sun's glow reach",
  blueNoise: 'Blue-noise jitter',
  jitterStart: "Jitter laid at a ray's start",
  historyNear: 'History kept, near cloud',
  historyNearTo: 'Near keep reaches',
  historyFar: 'Far keep from',
  historyStale: 'History kept, unmarched pixel',
  historySharp: 'Sharp history fetch',
  sharpRing: 'Sharp fetch held to four texels',
  sharpMove: 'Sharp fetch gives way in motion',
  clampMove: "History's clamp widened in motion",
  sameSurface: 'Same-surface rule',
  youngMost: 'Young history averaged evenly',
  surfaceMatch: 'One surface within (share)',
  surfaceMatchM: 'One surface within (metres)',
  cutMove: 'History resets past a move of',
  cutTurn: 'History resets past a turn of',
  cutZoom: 'History resets past a zoom of',
  searchReach: 'Edge search reach',
  searchFlight: 'Edge search reach in flight',
  straddle: "Light only a step's cloud stretch",
  straddleDepth: 'Straddle whole at a depth of',
  growMost: 'Most a step grows over clear map',
  growOverTops: 'Air over tops counts as clear',
  growSearch: 'Search a grown step',
  cloudStepK: 'Step inside cloud',
  cloudStepMin: 'Shortest step inside cloud',
  cloudStepEmpty: 'Empty samples before long steps',
  cloudStepTau: "A fine step's depth",
  cloudStepDepth: 'Fine walk into a cloud',
  cloudNear: 'Walk again near a cut',
  cloudApproach: 'Approach step',
  cloudApproachMost: 'Most steps added to a ray',
  cloudApproachEase: "Approach step's ease",
  cloudNearFrom: 'Approach from',
  cloudStepFlight: 'Fine walk reach in flight',
  clearMost: 'Longest stride over clear map',
  clearMostFlight: 'Longest stride in flight',
  noiseMip: "Noise's level against the pixel",
  lightMip: "Light march noise's level",
  footWay: 'Rays on foot',
  flightWay: 'Rays in flight',
  raisedSteps: 'Raised budget looking up',
  raisedStepsHorizon: 'Raised budget along the horizon',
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
};
const MARCH_METRES: ReadonlySet<string> = new Set(['nearStep', 'nearReach', 'farStep', 'reach', 'lightReach', 'jitterHoldFrom', 'flightNear', 'stormReach', 'jitterHashFrom', 'surfaceStep', 'surfaceReach', 'surfaceFlight', 'lensStep', 'surfaceFrom', 'historyNearTo', 'historyFar', 'surfaceMatchM', 'cutMove', 'searchReach', 'searchFlight', 'cloudStepMin', 'cloudNearFrom', 'cloudStepFlight', 'clearMost', 'clearMostFlight']);
const MARCH_UNITS: Readonly<Record<string, string>> = { flightClimb: 'm/s', flightHold: 's', glowDeg: '°', cutTurn: '°', motionFrom: 'px', motionTo: 'px', heldStill: 'px', sharpMove: 'px', clockSpeed: '×', bakePeriod: 's', bakeFirstSweeps: '×', longReach: 'm' };
/** The flight flip's two choices (4 December): a way each, by `MARCH_WAYS`' words. */
const MARCH_CHOICES: ReadonlySet<string> = new Set(['footWay', 'flightWay']);
/** Row 24a: the bake's switches, off and on (C1.4's clock among them). */
const MARCH_SWITCHES: ReadonlySet<string> = new Set(['lightBake', 'longShadows', 'bakeRealClock', 'bakeKeep']);

/** The look's dials in words, and their units. */
const LOOK_LABELS: Record<keyof typeof CLOUD_LOOK, string> = {
  shapeTile: 'Shape noise size',
  tallness: "Shape noise's height to its width",
  curl: 'Curl at a base',
  anvilFrom: "Anvil's reach begins",
  anvilTo: "Anvil's reach whole at",
  forward: 'Forward scattering (silver lining)',
  back: 'Back scattering',
  forwardShare: "Forward scattering's share",
  albedo: 'Light a droplet scatters',
  octaveExtinction: 'Multiple scattering: extinction an octave',
  octaveLight: 'Multiple scattering: light an octave',
  octavePhase: 'Multiple scattering: phase an octave',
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
  anvilReach: 'Anvil spread downwind',
  warp: "Map read's warp",
  evolve: 'Edges churn',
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
const LOOK_UNITS: Readonly<Record<string, string>> = { shapeTile: 'm', curl: 'm', anvilReach: 'm', warp: 'm', evolve: 'm/s', neutralFrom: '°', neutralTo: '°' };

/** Step 6b: the controller's switch's two words, and its dials in words, their reasons and their units. */
const GIVE_SWITCH = ['off', 'on'] as const;
const GIVE_LABELS: Record<keyof typeof DYN_TUNE, string> = {
  on: 'Clouds give way under load',
  fps: 'Frame aimed at',
  over: 'Over the frame before giving way',
  mainShare: "Main thread's share that holds them",
  cardLeast: "Least clouds' card time",
  down: 'A lowering',
  up: 'A raise',
  calm: 'Calm before a raise',
  calmMost: 'Longest calm',
  panic: 'Frames at twice the frame for a panic',
  bandFrom: 'March in bands from a frame of',
  bandSafe: 'Try the march whole under a banded frame of',
  bandRetry: 'Bands before a try of the march whole',
  cardEvery: "Clouds' card time taken every",
  floor: 'Fewest steps when giving way',
  inFlight: 'Clouds give way in flight',
};
const GIVE_NOTES: Record<keyof typeof DYN_TUNE, string> = {
  on: 'on: while the frame stands over its aim and the main thread is not what holds it, the on-foot step budget falls toward the tier\'s own (never under it) and comes back after a long calm; off: the march as it was',
  fps: 'the frame the game aims at, frames a second (60 to start: his answer); only the clouds give way to keep it',
  over: 'how far over the aim the frame stands (its median of 16) before the clouds give way, a share (0.1: a frame that wavers by the screen\'s pacing moves nothing)',
  mainShare: 'past this share of the frame taken by the main thread, the frame is the main thread\'s and the clouds keep their steps (0.75)',
  cardLeast: 'where the card\'s clock is trusted, the clouds give way only while they take at least this much of the card (0.5 ms)',
  down: 'each lowering, a share of the way from the raised budget to the tier\'s row (0.25: four steps)',
  up: 'each raise, the same share (0.125: slow to come back)',
  calm: 'seconds within the aim before a raise (4)',
  calmMost: 'a raise that a lowering soon follows doubles the next calm, up to this (64 s)',
  panic: 'this many frames in a row at twice the aim drop the steps to the tier\'s row at once (3)',
  bandFrom: 'the march is drawn in its tier\'s bands (Ultra\'s 4, each its own submission, the same picture) only while the frame runs past this with the main thread free (150 ms: only a stuck frame; nought always): on a Mac each band past the first costs 12 to 15 ms and four halved its frame rate, while the whole march at Ultra ran six minutes with frames up to 92 ms and no lost device',
  bandSafe: 'the bands\' own cost must never hold them on (his Mac at Ultra: 30 a second banded, 50 whole): while they are on and the banded frame runs under this, the march is tried whole for 24 frames, and the bands go if it then runs under the mark above (150 ms, the mark itself: a whole march is never slower than in bands, so a try never runs a frame past it; nought never tries)',
  bandRetry: 'seconds of bands before the first try of the march whole (4); each try that finds them needed doubles the wait, to sixteen times this',
  cardEvery: 'where the card\'s clock is trusted, the clouds\' card time is taken one frame in this many (8): the card\'s timer makes its records on every frame it times (2.8 KB a frame timed every frame, 0.44 KB at 8), and the card time only says whether the clouds take enough of the card to give way at all',
  floor: "the fewest steps the clouds may give way to under load, a share of the quality tier's own (1 to start: never under the tier's, as before); under 1 they may give way further, also where the rays march at the tier's own steps, but fewer, longer steps bring back some of the fixed dots in the clouds (a hit-or-miss dither wherever a step is long)",
  inFlight: "on: in flight the clouds give way under load too, flight's steps lowered as on foot (flight marches at the tier's own steps with the skip, so this lowers something there only with Rays in flight on the raised budget or the fewest steps under 1); off: never in flight, as before (off to start)",
};
const GIVE_UNITS: Readonly<Record<string, string>> = { fps: '/s', cardLeast: 'ms', calm: 's', calmMost: 's', bandFrom: 'ms', bandSafe: 'ms', bandRetry: 's', cardEvery: 'frames' };

/** The march's dials drawn in "Cloud shadows" (row 24a's close), in its order after the shadow on the ground. */
const SHADOW_MARCH_KEYS: readonly (keyof typeof CLOUD_TUNE)[] = ['longShadows', 'longReach', 'openness'];

/** "Cloud shadows"' note, and its first dial's (the shadow on the ground and everything lit). */
const SHADOWS_NOTE = "The clouds' shadows, all needing the light bake (its switch is the march's, just before): on the ground and everything the sun lights, on lower clouds, and the sky's own light under higher clouds. Where the bake has nothing (switched off, its grids not yet whole, past its 64 km) the ground keeps the client's grey tile.";
const SHADOW_STRENGTH_NOTE = "how dark the clouds' shadow is on the ground, the far rings, buildings, people, leaves and the haze's sunlit air (the god rays): the cloud's depth toward the sun times this; more is darker, 0 none (1, the clouds' own depth); needs the light bake";

/** The march's and the look's groups (made once a call; the menu asks once). */
export function marchDialGroups(): DialGroup[] {
  const dialOf = (k: keyof typeof CLOUD_TUNE): Dial => {
    // The flight flip's ways (4 December): a row of three buttons each, on foot and in flight, the console's words their values.
    if (MARCH_CHOICES.has(k)) return { kind: 'choice', key: `tune.march.${k}`, label: MARCH_LABELS[k], note: MARCH_NOTES[k], choices: MARCH_WAYS, get: () => MARCH_WAYS[CLOUD_TUNE[k]] ?? MARCH_WAYS[0], set: (v: string) => tuneMarch({ [k]: v }) };
    if (MARCH_SWITCHES.has(k)) return { kind: 'choice', key: `tune.march.${k}`, label: MARCH_LABELS[k], note: MARCH_NOTES[k], choices: BAKE_SWITCH, get: () => BAKE_SWITCH[CLOUD_TUNE[k] > 0.5 ? 1 : 0], set: (v: string) => tuneMarch({ [k]: v }) };
    const [min, max] = CLOUD_TUNE_RANGE[k];
    // The raised budget's steps are whole (the march's loop counts them); every other dial takes its range's step.
    const step = k === 'raisedSteps' || k === 'raisedStepsHorizon' || k === 'lightCone' || k === 'marchBands' || k === 'liveSteps' ? 1 : stepOf(min, max);
    const d: NumberDial = { kind: 'number', key: `tune.march.${k}`, label: MARCH_LABELS[k], note: MARCH_NOTES[k], min, max, step, unit: MARCH_METRES.has(k) ? 'm' : (MARCH_UNITS[k] ?? ''), get: () => CLOUD_TUNE[k], set: (v: number) => tuneMarch({ [k]: v }) };
    // (The shadow on lower clouds' reach, kept in metres as its key, said in km beside them.)
    if (k === 'longReach') d.text = (v: number) => `${Math.round(v / 100) / 10} km`;
    return d;
  };
  const march: Dial[] = (Object.keys(CLOUD_TUNE) as (keyof typeof CLOUD_TUNE)[]).filter((k) => !SHADOW_MARCH_KEYS.includes(k)).map(dialOf);
  const look: NumberDial[] = (Object.keys(CLOUD_LOOK) as (keyof typeof CLOUD_LOOK)[]).map((k) => {
    const [min, max] = CLOUD_LOOK_RANGE[k];
    return { kind: 'number', key: `tune.look.${k}`, label: LOOK_LABELS[k], note: LOOK_NOTES[k], min, max, step: stepOf(min, max), unit: LOOK_UNITS[k] ?? '', get: () => CLOUD_LOOK[k], set: (v: number) => tuneLook({ [k]: v }) };
  });
  // Step 6b: the clouds give way under load (`cloudDyn.ts`): its switch as two buttons, its numbers as sliders.
  const give: Dial[] = (Object.keys(DYN_TUNE) as (keyof typeof DYN_TUNE)[]).map((k): Dial => {
    if (k === 'on' || k === 'inFlight') return { kind: 'choice', key: `tune.give.${k}`, label: GIVE_LABELS[k], note: GIVE_NOTES[k], choices: GIVE_SWITCH, get: () => GIVE_SWITCH[DYN_TUNE[k] > 0.5 ? 1 : 0], set: (v: string) => tuneDyn({ [k]: v === GIVE_SWITCH[1] ? 1 : 0 }) };
    const [min, max] = DYN_TUNE_RANGE[k];
    const step = k === 'panic' || k === 'fps' || k === 'bandFrom' || k === 'bandSafe' || k === 'cardEvery' ? 1 : stepOf(min, max);
    return { kind: 'number', key: `tune.give.${k}`, label: GIVE_LABELS[k], note: GIVE_NOTES[k], min, max, step, unit: GIVE_UNITS[k] ?? '', get: () => DYN_TUNE[k], set: (v: number) => tuneDyn({ [k]: v }) };
  });
  // Row 24a's close: "Cloud shadows", every shadow the clouds cast, together (his of 7 December: "these should be organized together and
  // should also be clearer to distinguish"): on the ground and everything lit (`cloudSun.ts`), on lower clouds and its reach, and the sky
  // light under higher clouds (the march's keys, kept: `tune.march.longShadows` and kin).
  const shadows: Dial[] = [
    { kind: 'number', key: 'tune.shadow.strength', label: 'On the ground and everything lit', note: SHADOW_STRENGTH_NOTE, min: CLOUD_SHADOW_RANGE.strength[0], max: CLOUD_SHADOW_RANGE.strength[1], step: stepOf(CLOUD_SHADOW_RANGE.strength[0], CLOUD_SHADOW_RANGE.strength[1]), unit: '×', get: () => CLOUD_SHADOW_TUNE.strength, set: (v: number) => tuneShadow({ strength: v }) },
    ...SHADOW_MARCH_KEYS.map(dialOf),
  ];
  // The march's group stays first (the console's and the suites' place for it); the one list draws the first three reversed, the march
  // last of them with the light bake's switch at its end, and "Cloud shadows" right after it (`cloudDialGroups`).
  return [
    { title: 'The march', note: "How the clouds are marched (CLOUD_TUNE): the trace, the steps, the reach, the light bake. Every world's.", dials: march },
    { title: 'The clouds give way', note: 'Under load the clouds alone give way (his answer of 4 December): the on-foot step budget lowered toward the quality tier\'s own row, never under it, and raised after a long calm (DYN_TUNE, `cloudDyn.ts`; `__debug.clouds()` says where it stands).', dials: give },
    { title: 'The look', note: "How every layer is read from the map and lit (CLOUD_LOOK): the shape noise's frame, lean, warp, phase, powder, octaves, ambient. Every world's.", dials: look },
    { title: CLOUD_SHADOWS_GROUP, note: SHADOWS_NOTE, dials: shadows },
  ];
}

/** "Cloud shadows"' title (the one list's last group, after the march and its light bake switch). */
export const CLOUD_SHADOWS_GROUP = 'Cloud shadows';
