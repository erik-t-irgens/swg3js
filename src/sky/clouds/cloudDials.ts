// The march's and the look's sliders for the debug menu's `clouds` (the GPU port's pass 3, wave 1, maker V): every number of
// `CLOUD_TUNE` (`cloudTune.ts`) and `CLOUD_LOOK` (`cloudShape.ts`) as a dial, each set through the helper's own setter
// (`tuneMarch`, `tuneLook`), its key the helper's argument path (`clouds({ tune: { march: { steps } } })`), so a slider moved
// copies out as the line that keeps it. Feel is the owner's: these are his to move. Pure.

import type { Dial, DialGroup, NumberDial } from '../../ui/dials.ts';
import { CLOUD_TUNE, CLOUD_TUNE_RANGE, tuneMarch } from './cloudTune.ts';
import { CLOUD_LOOK, CLOUD_LOOK_RANGE, tuneLook } from './cloudShape.ts';
import { CLOUD_TYPES } from './cloudLayers.ts';
import { PROFILE_CURVE_RANGE, PROFILE_LOOK, PROFILE_LOOK_RANGE, PROFILE_TYPE_TUNE, tuneProfile, tuneProfileType, type ProfileCurves } from './cloudProfile.ts';
import { RECIPE_RANGE, RECIPE_TUNE, type RecipeDial } from './cloudRecipe.ts';
// Step 2's part B: the situations' strength dials.
import { SHEET_TUNE, SHEET_TUNE_RANGE, type SheetTuneKey } from './cloudSheets.ts';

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
      note: "The high clouds' density (since the one model of 3 December it draws only a layer whose every type is alto or cirro; every other layer is His recipe's cut): the profile on Guerrilla's body, the 3D base shape times each type's height curve, the map's graded cover cut after it, eroded by the noise composite. One type alone: clouds({ layers: [{ name: 'alone', types: ['cumulus'], cover: [0.35, 0.35, 0.35, 0.35, 0.35] }] }), any of the eleven by name; clouds({ reset: true }) puts the world's own back. Density by type: tune.types.<type>.density; by layer: a layer's Density; by cloud: the map's smallScale, cloudSpread, tallRef. README, 'The shape proof in the game'.",
      dials: look,
    },
    { title: 'The type curves', note: "Each type's vertical profile (PROFILE_TYPE_TUNE): its base, where its top falls and is cut, where its wisps turn to billows.", dials: curves },
  ];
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
    "Anvil spread (ours; his recipe has none): how far the cut falls near a column's top as its type passes towering (his type 0.75) toward cumulonimbus, a share of the room the cut leaves at the place (so a clear place stays clear and more cover is more anvil), and only where the column's top comes within the anvil's depth of the layer's top (the updraft meets the ceiling: the layer's top stands for the tropopause until step 2; a column a blend of types stops short of it spreads nothing, where it drew a smooth sheet with a hard rim). 0, no anvil (his narrowing top); 1, the top cut no harder than the place's own cut at the column's middle, a flat head as wide as the cloud under it. 0.9; nothing at all below towering (a cumulus stays his). Its spread wider than the base and the tropopause come later (step 2)",
  anvilDepth: "Anvil depth (m): metres under a column's top from which the anvil's spread rises, and how near the layer's top a column must reach to spread one: small, a thin head on the tallest columns alone; large, a deep one on columns a little short of the top too. 1,050 m, 0.3 of his 3.5 km layer (the 0.7 share it started at)",
  anvilLean: "Anvil reach downwind (m): metres the anvil's read leans downwind at a column's top at cumulonimbus (growing with the height's square, so the base stays put), only where an anvil stands (a column at the layer's top): 0, upright, a storm's top seen from above in round billows; more, sheared downwind, its billows drawn out into smears along the wind (at 2,000 m clearly so from above). 2,000",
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
  anvil: 'Anvil spread',
  anvilDepth: 'Anvil depth (m)',
  anvilLean: 'Anvil reach downwind (m)',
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

/**
 * The cut's group for the debug menu and the lab: every dial of `RECIPE_TUNE` in its order, each through its own setter
 * (`clouds({ tune: { recipe: { ... } } })`), so a moved slider copies out as the line that keeps it.
 */
export function recipeDialGroups(): DialGroup[] {
  const dials: NumberDial[] = RECIPE_DIAL_ORDER.flatMap((p) => p.keys).map((k) => {
    const [min, max] = RECIPE_RANGE[k];
    return { kind: 'number', key: `tune.recipe.${k}`, label: RECIPE_LABELS[k], note: `RECIPE_TUNE.${k}: ${RECIPE_NOTES[k]}`, min, max, step: stepOf(min, max), unit: RECIPE_METRES.has(k) ? 'm' : RECIPE_SPEEDS.has(k) ? 'm/s' : '', get: () => RECIPE_TUNE[k], set: (v: number) => CLOUDS_TUNE_HOOK.tune({ recipe: { [k]: v } }) };
  });
  return [
    {
      title: 'His recipe',
      note: "The low clouds (every layer but alto and cirro alone): his whole shape generation (after the method of the 2016 Stingray clouds plugin and post, our code), its cut set at each place by our map. In order: the noise (Fluffy to billowy to Swirl strength), the carving (Carving, Wispy edges, Thickness), where the cloud grows and how tall (Heaps draw the edge, Groups gather the cover, Towers raise, Bases from the map, Flat base, Dense from, each type's curve), the wetness, the anvil, the motion, the outlines' slow change and the shading. Cover is the layer's own (0 clear to 1 overcast). Step 2's part B: the dials each low type's sheet holds (the sizes, Carving, Wispy edges, Thickness, Flat base, Dense from, the curves, the wetness pair, Updraft, the anvil's three) are here the SHARED START every sheet reads until his sheet moves them for that type (the lab's Type sheets tab; clouds({ tune: { sheets } })). From the console: clouds({ tune: { recipe: { heapsDraw: 0.5 } } }).",
      dials,
    },
  ];
}

/**
 * The map's dials that are counted in a layer's cells, labelled in km at a cumulus (its cells 1,600 m) as he reads them; their
 * values and keys stay in cells (the twin's rank tables and the plan are built on them).
 */
export const MAP_CELL_LABELS: Readonly<Record<string, string>> = {
  regionCells: 'regionCells: regions (cells; 1 = 1.6 km at a cumulus, 45 = 72 km)',
  fieldCells: 'fieldCells: fields (cells; 1 = 1.6 km at a cumulus, 8 = 12.8 km)',
  groupCells: 'groupCells: groups (cells; 1 = 1.6 km at a cumulus, 3.5 = 5.6 km)',
  heapCells: 'heapCells: heaps apart (cells; 1 = 1.6 km at a cumulus, 1.2 = 1.9 km)',
  towerCells: 'towerCells: tower spots (cells; 1 = 1.6 km at a cumulus, 2 = 3.2 km)',
  sheetScale: 'sheetScale: sheet features (cells; 1 = 1.6 km at a cumulus, 2.5 = 4 km)',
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
  windFull: 'Windy: m/s at which it is whole (16)',
  afterSpan: "After rain: seconds of the shared clock since the schedule's rain ended over which it fades out (1,800: a quarter of the game's day); it comes in over the level's own 40 s as the rain goes, and is nought while it rains",
  rainFrom: "Raining: the place's wetness under which it is nought (0.1)",
  rainFull: "Raining: the place's wetness at which it is whole (0.6)",
  sizeEase:
    "Game minutes the sizes, the swirl and the lean follow the weather over: Humid, Dry and Windy read for them from the weather level averaged over this span, so a change comes in evenly across it (the same for every player). A size is read about the world's middle, so while it changes the clouds away from the middle drift sideways: a change of a fifth moves them at a 16 km world's edge by about 2.5 m/s at 120 (about what the time of day's own bells do) and 10 m/s at 30. 0 follows the level as it is (its 40 s ease). Start 120, two game hours, from your tab (sizes change only slowly, over in-game hours)",
};

/** The situations' strength dials for the debug menu and the lab (`clouds({ tune: { situations: { ... } } })`). */
export function situationDialGroups(): DialGroup[] {
  const dials: NumberDial[] = (Object.keys(SHEET_TUNE) as SheetTuneKey[]).map((k) => {
    const [min, max] = SHEET_TUNE_RANGE[k];
    return { kind: 'number', key: `tune.situations.${k}`, label: k, note: `SHEET_TUNE.${k}: ${SITUATION_NOTES_TUNE[k]}`, min, max, step: stepOf(min, max), unit: k.endsWith('At') || k.endsWith('Width') ? 'h' : k.startsWith('wind') ? 'm/s' : k === 'afterSpan' ? 's' : k === 'sizeEase' ? 'min' : '', get: () => SHEET_TUNE[k], set: (v: number) => CLOUDS_TUNE_HOOK.tune({ situations: { [k]: v } }) };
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
