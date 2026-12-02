// The march's and the look's sliders for the debug menu's `clouds` (the GPU port's pass 3, wave 1, maker V): every number of
// `CLOUD_TUNE` (`cloudTune.ts`) and `CLOUD_LOOK` (`cloudShape.ts`) as a dial, each set through the helper's own setter
// (`tuneMarch`, `tuneLook`), its key the helper's argument path (`clouds({ tune: { march: { steps } } })`), so a slider moved
// copies out as the line that keeps it. Feel is the owner's: these are his to move. Pure.

import type { Dial, DialGroup, NumberDial } from '../../ui/dials.ts';
import { CLOUD_TUNE, CLOUD_TUNE_RANGE, tuneMarch } from './cloudTune.ts';
import { CLOUD_LOOK, CLOUD_LOOK_RANGE, tuneLook } from './cloudShape.ts';
import { CLOUD_TYPES } from './cloudLayers.ts';
import { PROFILE_CURVE_RANGE, PROFILE_LOOK, PROFILE_LOOK_RANGE, PROFILE_TYPE_TUNE, tuneProfile, tuneProfileType, type ProfileCurves } from './cloudProfile.ts';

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
  nearReach: 'metres from the lens stepped finely',
  grow: "past that, a step is its distance's share",
  farStep: 'the longest step, metres',
  reach: 'metres the march reaches; past it the sky is clear',
  lightReach: 'metres the light march looks toward the light',
  minTransmittance: 'a ray ends when this little gets through',
  clearGrow: 'how fast steps grow over clear map',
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
  surfaceMatchM: '...plus these metres',
  cutMove: 'metres a frame the camera moves past which the history resets',
  cutTurn: 'degrees a frame it turns past which the history resets',
  cutZoom: 'the zoom ratio a frame past which the history resets',
  // Pass 3, W2b: the bands go.
  searchReach: "metres from the lens within which a cloud's edge is searched for (no light) where a sample first meets it",
  searchFlight: '...the same in flight mode',
  straddle: "past the walk's reach, the step across a cloud's surface lit in its cloud stretch alone (1) or anywhere in it (0, wave 1 to W2a's)",
  straddleDepth: "a step's optical depth by which that is whole (a thin step keeps its one sample, which is right on average)",
  growMost: "the most a step grows over clear map, a multiple of its distance's own (8 since wave 1)",
  // Pass 3, W2b fix 2.
  growOverTops: "how much the air over a heap's top or under its base counts as clear map for that growth (0: only clear map)",
  growSearch: "a grown step that meets cloud has its edge searched past the search's reach, flight mode's included (1), or not (0)",
  // The static wave, part 2: fine steps inside cloud, big strides over empty air.
  cloudStepK: "the step inside cloud, times the root of its distance (0.25: 25 m at 10 km; 0 off, the distance step everywhere)",
  cloudStepMin: 'the shortest step inside cloud, metres',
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
};

const LOOK_NOTES: Record<keyof typeof CLOUD_LOOK, string> = {
  shapeTile: "metres the shape noise repeats over: its billows' size",
  tallness: "the shape noise's height against its width",
  curl: 'metres the curl turns the noise composite at a base',
  anvilFrom: "where an anvil's reach downwind begins (less 0.15), a share of a tower's column",
  anvilTo: 'where it is whole',
  forward: "the forward lobe's eccentricity (the silver lining)",
  back: "the back lobe's (a sunlit face with the sun behind)",
  forwardShare: "the forward lobe's share",
  albedo: 'how much of the light a droplet scatters rather than takes',
  octaveExtinction: "each octave of multiple scattering's light extinction",
  octaveLight: "each octave's share of the light",
  octavePhase: "each octave's phase eccentricity",
  powder: 'how dark thin edges facing away from the light are',
  ambient: "the sky's light on the clouds",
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
  anvilTo: 'where it is whole',
  anvilPower: "the grade's power at a full anvil (under one spreads the top past the tower)",
  ambientDepth: "how much the sky's light falls with depth into a cloud (creases and a heart dark in shade; 0 none)",
  ambientPower: 'that fall as one less the depth to this power',
  ambientLeast: "the least of the sky's light kept at a heart",
  glow: "the glow of light scattered many times, by depth into a cloud (a lit heart, dark rims; 0 none)",
  glowPower: 'that glow by the depth to this power',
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

/**
 * The shape proof: the density's groups for the debug menu: every one of its dials, and each of the eleven types' curves, each
 * through its own setter (`tuneProfile`, `tuneProfileType`), so a moved slider copies out as the line that keeps it
 * (`clouds({ tune: { profile: { ... } } })`, `clouds({ tune: { profileTypes: { cumulus: { ... } } } })`).
 */
export function profileDialGroups(): DialGroup[] {
  const look: Dial[] = [];
  for (const k of Object.keys(PROFILE_LOOK) as (keyof typeof PROFILE_LOOK)[]) {
    const [min, max] = PROFILE_LOOK_RANGE[k];
    look.push({ kind: 'number', key: `tune.profile.${k}`, label: k, note: `PROFILE_LOOK.${k}: ${PROFILE_NOTES[k]}`, min, max, step: stepOf(min, max), unit: k === 'noiseTile' ? 'm' : '', get: () => PROFILE_LOOK[k], set: (v: number) => tuneProfile({ [k]: v }) });
  }
  const curves: NumberDial[] = [];
  for (const t of CLOUD_TYPES) {
    for (const k of Object.keys(PROFILE_CURVE_RANGE) as (keyof ProfileCurves)[]) {
      const [min, max] = PROFILE_CURVE_RANGE[k];
      curves.push({ kind: 'number', key: `tune.profileTypes.${t}.${k}`, label: `${t} ${k}`, note: `PROFILE_TYPE_TUNE.${t}.${k}: ${CURVE_NOTES[k]}`, min, max, step: stepOf(min, max), unit: '', get: () => PROFILE_TYPE_TUNE[t][k], set: (v: number) => tuneProfileType(t, { [k]: v }) });
    }
  }
  return [
    {
      title: 'The density',
      note: "The clouds' one density model (the profile on Guerrilla's body: the 3D base shape times each type's height curve, the map's graded cover cut after it, eroded by the noise composite). One type alone: clouds({ layers: [{ name: 'alone', types: ['cumulus'], cover: [0.35, 0.35, 0.35, 0.35, 0.35] }] }), any of the eleven by name; clouds({ reset: true }) puts the world's own back. Density by type: tune.types.<type>.density; by layer: a layer's Density; by cloud: the map's smallScale, cloudSpread, tallRef. README, 'The shape proof in the game'.",
      dials: look,
    },
    { title: 'The type curves', note: "Each type's vertical profile (PROFILE_TYPE_TUNE): its base, where its top falls and is cut, where its wisps turn to billows.", dials: curves },
  ];
}

/** The march's and the look's groups (made once a call; the menu asks once). */
export function marchDialGroups(): DialGroup[] {
  const march: NumberDial[] = (Object.keys(CLOUD_TUNE) as (keyof typeof CLOUD_TUNE)[]).map((k) => {
    const [min, max] = CLOUD_TUNE_RANGE[k];
    return { kind: 'number', key: `tune.march.${k}`, label: k, note: `CLOUD_TUNE.${k}: ${MARCH_NOTES[k]}`, min, max, step: stepOf(min, max), unit: '', get: () => CLOUD_TUNE[k], set: (v: number) => tuneMarch({ [k]: v }) };
  });
  const look: NumberDial[] = (Object.keys(CLOUD_LOOK) as (keyof typeof CLOUD_LOOK)[]).map((k) => {
    const [min, max] = CLOUD_LOOK_RANGE[k];
    return { kind: 'number', key: `tune.look.${k}`, label: k, note: `CLOUD_LOOK.${k}: ${LOOK_NOTES[k]}`, min, max, step: stepOf(min, max), unit: '', get: () => CLOUD_LOOK[k], set: (v: number) => tuneLook({ [k]: v }) };
  });
  return [
    { title: 'The march', note: "How the clouds are marched (CLOUD_TUNE): the trace, the steps, the reach. Every world's.", dials: march },
    { title: 'The look', note: "How every layer is read from the map and lit (CLOUD_LOOK): the shape noise's frame, lean, warp, phase, powder, octaves, ambient. Every world's.", dials: look },
  ];
}
