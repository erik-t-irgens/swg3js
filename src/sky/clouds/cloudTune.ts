// The clouds' march's dials and its switch (the GPU port's pass 3, wave 1, maker V; the design's 2.2 and 2.6): pure, so the
// console, the debug menu, the world and the tests read them on either renderer without loading anything of three's WebGPU
// build. The march itself (`cloudMarch.ts`) is WebGPU's alone and reads these by reference once a frame.
//
// The switch starts OFF (the brief: `__debug.clouds({ on: true })`; the Clouds row is wave 5's). Off, nothing of the clouds
// is made or drawn and the frame is the base's: the sheets, the flare's sheets and the storm fades as they were.

import { CLOUD_LAYER_VEC4 } from './cloudLayers.ts';
import { SHAPE_NUM, type ShapeOps } from './cloudShape.ts';
import type { JumpOps } from './cloudJump.ts';

/**
 * The march's numbers: `CLOUD_TUNE` (the design's "ray budget, trace, update share, steps, reach 50 km, history, resets";
 * the update share, the history and the resets are wave 2's). Each a dial with its start and reason; a frame reads them.
 */
export const CLOUD_TUNE = {
  /**
   * The trace's share of the display each way: 1 (the 2016 version, `c2016/2a`: his picture is the display's own size, one pixel of each
   * four by four marched a frame, so a sixteenth of the display's pixels are rays, what the half-size trace's quarter marched before).
   */
  trace: 1,
  /**
   * The most rays marched a frame (the 2016 version: the rays, a sixteenth of the trace's pixels under the fill-in, never the trace's
   * pixels): 1,100,000, so no display short of some 4,000 by 4,000 CSS pixels is held down; with the fill-in off every trace pixel is a ray.
   */
  rayBudget: 1_100_000,
  /**
   * The most primary steps a ray looking straight up takes: 64, the design's High (2.6; Ultra's 96 set by the tier,
   * `setCloudTier`). A ray between takes a share between this and `stepsHorizon` by how high it looks (wave 2, maker T).
   */
  steps: 64,
  /** The most a ray along the horizon takes, where rays are longest: 128, the design's High (Ultra's 192 set by the tier). */
  stepsHorizon: 128,
  /**
   * One more light step in the cone toward the light (1) or not (0): the design's Ultra takes eight light steps, High its six
   * and the far one. Set by the tier; a dial so either look can be seen on any tier.
   */
  lightExtra: 0,
  /** The march's reach, metres (the design's 50 km): past it the sky stays clear. */
  reach: 50_000,
  /** The light march's reach toward the light, metres (its six cone steps within the first 38%, the far one to the whole): 1800. */
  lightReach: 1800,
  /** A ray ends when this little of what is behind it gets through: 0.001, his (the 2016 version; the design's 1% before it). */
  minTransmittance: 0.001,
  /**
   * The 2016 version: the start offset on (1): every sample of a ray sits `startShare` times the frame's place's Bayer value (a
   * sixteenth of the four by four table) of the way into its own step, the sixteen values walked over the sixteen frames of a
   * rebuild; 0 samples every step at its start.
   */
  jitter: 1,
  /**
   * The 2016 version (his march, part 2): the most in-band length a ray marches in even steps, metres times the clouds' scale: 12 km,
   * his. A ray's 256 steps are spread evenly over the lesser of this and its bands' own lengths within today's reach. Version 2b: past
   * it the same ray goes on to the reach in the lean march's far steps (`grow`, `nearStep`, `farStep`, `farSteps`), his fade
   * (`fadeElev`, `fadeBase`) over it all.
   */
  evenReach: 12_000,
  /**
   * The 2016 version 2b, past the even part (the lean march's own, `lean/1b`): a far step is this share of its distance from the lens
   * (the screen's detail falls off as distance grows): 0.025, the lean march's. Smaller is finer and takes more steps; where they
   * would run out before the ray's end (`farSteps`), the far steps grow just enough to reach it (`farStepOf`).
   */
  grow: 0.025,
  /** ...never shorter than this, metres times the clouds' scale: 30, the lean march's near step (past 12 km of band 2.5% is 300 m already). */
  nearStep: 30,
  /** ...nor longer than this, metres times the clouds' scale: 900, the lean march's (a step past a layer's thickness would step over its clouds on most jitters). */
  farStep: 900,
  /**
   * ...and at most this many of them past the even part: 128, all the loop is built for (`FAR_STEPS_MOST`); at the starts a ray takes
   * some 60 from 12 km to the 50 km reach and some 93 to a storm's 80 km (72 and 105 with `stepGrowth` easing the join). Where
   * the rule above would spend them before the ray's end (a smaller cloud scale, fewer far steps, a smaller share), the far steps
   * grow just enough to reach it (`farStepOf`), so the clouds are never cut short of the reach; fewer is cheaper and coarser far off.
   */
  farSteps: 128,
  /**
   * ...and no far step more than this share longer than the step before it: 0.1, so the step, its noise's read floor and its jitter
   * ease in from the even step at the join (12 km of band over 256 steps is 47 m; the far rule's first step is 300 m at least, and
   * from the ground at a low angle some 725 m, a contour of changed detail across the deck) over some twenty steps instead of one. A
   * share, unscaled. Larger eases faster (10, eleven times the step before, is near the join as it stood); smaller eases slower and
   * spends more far steps (at 0.01 they may run out before the reach). The even part's Bayer share gives way to the far part's blue
   * noise at the join all the same.
   */
  stepGrowth: 0.1,
  /**
   * The versions 2b and 2c's base (in place of his 5 m, `startOffset`): how far into its own step each sample may sit, a share of
   * the step, times the place's Bayer value over sixteen: 1 to start, a whole step, so the sixteen places of a four by four sample
   * sixteen even places through every step and the even steps' slices ("sheets of paper" inside a cloud, his 5 m against steps of
   * up to 47 m) become a fine four by four dither. Held: each pixel's own ray keeps its place's share. Under the fill-in, though, the
   * neighbours' rays a pixel leans toward between its own marched frames change share each frame (each frame's rays are marched at
   * that frame's place), so at rest an unmarched pixel drifts toward their mean and snaps back on its own frame: a sixteen-frame
   * ripple on the held dither, larger as the share spans more of a step (the trunk's cure, the held keep at rest, is not on this
   * branch). 0 samples every step at its start (the slices back whole).
   */
  startShare: 1,
  /**
   * The 2016 version (past 12 km): his fade's strength, k in the clouds' opacity times (1 - exp(-k (s + 0.1)))^3. More fades
   * less. His s was the ray's elevation's sine; ours is `fadeBase` over the cloud's distance (`fadeSineOf`), the sine he read from the
   * ground under clouds that high. Version 2b: 64 to start (his 8 in 2a), since the far steps now march the clouds past 12 km and the
   * fade was his stand-in for them; at 64 (with `fadeBase` 1,500 m) a cloud 5 km off keeps all of its opacity (1 - 2e-11), one 12 km
   * off 1 - 2e-6, one 40 km off 0.9995, and none at any distance less than 0.995 (where his 8 left 0.88, 0.58 and 0.30): the fade
   * is in effect off, a dial to bring back by lowering it.
   */
  fadeElev: 64,
  /**
   * The 2016 version (past 12 km, after the round's check): the height his fade was made for, metres times the clouds' scale: 1,500, the
   * base of his cloud shell. His camera stood on the ground under it, so a ray's elevation told how far off its cloud was; ours flies
   * and stands over decks, where the elevation took every cloud under the eye whole. The fade reads `fadeBase` over the cloud's own
   * distance in its place: under a deck this high it is his to the number; a deck under the eye is faded by how far off it is.
   */
  fadeBase: 1_500,
  /** The 2016 version (part 9): the new ray's share in a marched pixel at full wind (calm air takes it whole): 0.75, his. */
  freshWind: 0.75,
  /** The 2016 version (part 10): an unmarched pixel's lean toward this frame's rays a frame in calm air, and its least: 1/64, his. */
  staleCalm: 0.015625,
  /** ...at full wind: 0.5, his. */
  staleWind: 0.5,
  /** ...and its most, the turn's share added: 0.75, his. */
  staleMost: 0.75,
  /** The 2016 version: the turn's share added to that lean at a full turn: 0.5, his. */
  turnShare: 0.5,
  /** ...the turn a frame, radians, at which that share is whole: 0.01, his (100 times the turn, held to one). */
  turnFull: 0.01,
  /** ...the wind, metres a second, the share by wind is whole at (the share the root of the wind over this): 500, his. */
  windFull: 500,
  /** How far apart (a share of a pixel's distance) two depths still count as one surface when the trace is laid on the picture: 0.08. */
  depthMatch: 0.08,
  /**
   * The lean experiment's versions 2b and 2c, their shared base (C3's history test, carried into his history): a pixel's history is
   * used only where its ray ended at the surface this pixel's ray ends at now, within this share of the pixel's own ray end: 0.12,
   * C3's (the open game's), so his character, a hull or a roof standing where the history held sky, or gone from where it held them,
   * takes this frame's rays and not the ghost or the hole. Tighter refuses more history at a slope's edge; looser keeps a ghost
   * over a solid nearly as far off as the sky behind it.
   */
  surfaceMatch: 0.12,
  /** ...plus this many metres, and the camera's own move that frame: 4, C3's, so a surface a few metres off still matches itself. */
  surfaceMatchM: 4,
  // ---- wave 2 (maker T): the fill-in, flight, the storm reach and the fade (the design's 2.2; the plan's ranks 3 and 5)
  /**
   * The fill-in (1): the 2016 version's, one pixel of each four by four of the trace marched a frame in the Bayer order, the rest from
   * the history leaning toward this frame's rays; 0 marches every trace pixel every frame (for a side by side, and the bench's own
   * "every pixel" line).
   */
  reuse: 1,
  /**
   * How hard a cloud tells the edge smoothing to trust the new frame where it covers the picture (the motion buffer's reactive
   * mark, times what the cloud covers), only where the trace is marched whole with no history of its own (the fill-in off; flight
   * mode too before the lean round's `lean/1b` took it out, so the mark is not flight's alone): 0.05,
   * which with the smoothing's own reactive share (0.8) takes its new frame from 5% to 9%, so a deck flown through follows the
   * hull within a few frames more; at 0.25 the smoothing averaged only seven frames and flight mode's grain stood out whole.
   * Under the fill-in no mark is laid (a mark there stopped the smoothing gathering what the fill-in left).
   */
  reactive: 0.05,
  // (The lean round, `lean/1b`: flight mode's own trace, `flightTrace`, and its history, `flightHistory`, are out on this branch,
  // flying drawn as on foot. The empty-air jump carried back onto 2b, 13 December: flight mode is back to pick the jump's way alone,
  // `flightWay`, by its rule's three dials below.)
  /** Flight mode within this many metres of a deck's band while climbing or falling fast (the design's 300): 300. */
  flightNear: 300,
  /** ...faster than this many metres a second up or down (the design's 30): 30. */
  flightClimb: 30,
  /** Seconds flight mode holds after its reason has gone, so a climb that pauses at a band's edge does not flip the trace back and forth: 1. */
  flightHold: 1,
  /**
   * The reach of a layer holding storm towers (towering cumulus or cumulonimbus at the level now), metres: 80 km, the owner's
   * start (24 November), since storms are mostly seen from far away; every other layer reaches `reach`.
   */
  stormReach: 80_000,
  /**
   * Pass 3, W2b part D (part B's checker, item 4): whether a layer of heaps the map's tower factor raises into towers (a plain
   * cumulus deck's few towers, `towerGain` and `towerShare`) reaches `stormReach` too: 1, so a tower 60 km off stands where a real
   * one would be seen (a 3 km tower clears the horizon's dip, some 280 m at 60 km); 0 is part B's (storm types alone). Its cost
   * is the march's to those layers' further reach (the part's report says it).
   */
  towerReach: 1,
  /**
   * The share of each layer's reach over which its clouds fade out before it (the plan's rank 5): 0.2, ten kilometres at 50 km,
   * so the march's end is no hard line across the sky.
   */
  fade: 0.2,
  /** A cut (the history reset) where the camera moved more than this many metres in a frame: 400 (the open game's; Mach 2 at one frame a second). */
  cutMove: 400,
  /** ...or turned more than this many degrees in a frame: 25 (its own; 750 degrees a second at 30 fps). 180: never. */
  cutTurn: 25,
  /** ...or zoomed by more than this ratio in a frame: 1.33 (its own). */
  cutZoom: 1.33,
  // ---- the static wave, part 3: mips on both noise volumes, read by the pixel's footprint (`cloudNoise.ts`' levels)
  /**
   * The lit samples' noise level against the trace pixel's footprint, in levels: 0, the level whose texel is the footprint
   * (the 2023 reading's correction: by the pixel, never by the step, which would blur far heaps into blobs); -1 a level
   * sharper; -8 level 0 everywhere, as before this wave. At 10 km a trace pixel spans some 29 m (half of 1584 by 805 at 60
   * degrees), so the shape (16 m texels at its 2048 m tile) is read about a level down and the noise composite (2.3 m at its
   * 300 m tile) three.
   */
  noiseMip: 0,
  /**
   * The light march's noise level against each light step's own length (never under the lit sample's footprint), in levels:
   * -8 to start, level 0 everywhere, as before this wave. Read at its own length (0), a step stands for its stretch's mean
   * noise, but the shape is no mean of its noise (the cut is not straight), so the far steps' shadow moved: measured against
   * the truth render (the wave's run 17, mean |dL*| over cloud), V3 1.73 at 0 against 1.12 at -8, V2 0.97 against 0.90, V7
   * alike, for 0.03 ms at the open view at dusk. The owner's to try in motion.
   */
  lightMip: -8,
  /**
   * The flight flip (4 December, his answer to the empty-air jump's numbers: "skip on when in flight, more steps on ground. Flip it when
   * you fly or get out?"): how the march spends its rays (on foot until the lean round's `lean/1b` took flight mode out; now flying
   * too), one of `MARCH_WAYS`: 0 today's budget (`steps`, `stepsHorizon`, the march exactly
   * as before the jump), 2 the raised budget (`raisedSteps`, `raisedStepsHorizon`, with no skip). (1, the skip, the empty-air jump of 3
   * December, is out on foot on this branch and refused here: carried back onto 2b on 13 December, it is flight's alone, `flightWay`;
   * P2 on foot takes it here too, below.) 2 to start, his "more steps on
   * ground": the jump's check (4 December, both orders, against the build before it) found the raised budget the cheaper of the two on
   * the ground for the same picture everywhere (the street +0.01 ms against the skip's +0.11, the open view at dusk +0.48 against +0.76,
   * Kashyyyk's storms 45 and 65 km off from 4 km +0.23 and +0.26 against +0.89 and +0.84, both drawing them to their tops), and with no
   * skip the march draws the build before the jump's own program. (The lean round, `lean/1b`: with flight mode out, this way was the
   * march's flying too; with flight mode back for the jump, flying takes `flightWay`.)
   * (Clouds step A, P2 on foot, 14 December, his "Does it help when on foot, too? ... time it on foot": a throwaway version that lifts
   * the flight-only rule. The skip is taken on foot too and starts here, 1: it marches 2b's raised budget, as the raised budget's 2 does,
   * crossing the air the map proves empty with no density read, so every ray takes 2b's steps and the picture is 2b's; what it costs on
   * foot is the timing's to say.)
   */
  footWay: 1,
  /**
   * The same in flight mode (a ship flown or boarded, the camera inside a drawn band): 1, the skip, to start (his answer of 4 December).
   * The three are here so he can compare them in play; the check found the skip the cheaper in flight (+0.30 to +0.43 ms against the
   * raised budget's +1.06 to +1.18) but drawing only part of what the raised budget draws, or none of it: flying at 3 km over Dantooine
   * the budget leaves 37% of the frame undrawn and the skip recovers none, every cell there holding cover. Which stays is his to decide,
   * once he and a Mac bench have compared. (The empty-air jump carried back onto 2b, 13 December: 2b flies at the raised budget, so the
   * skip here crosses the proven air within the raised budget's steps, `writeWayInto`, and draws 2b's picture to the byte; the skip
   * stays flight's alone, `footWay` refusing it, so on foot the march is 2b's own program. P2 on foot, 14 December: `footWay` takes it too.)
   */
  flightWay: 1,
  /**
   * The raised budget's steps for a ray looking straight up: 256, the jump's build's own measured option (from 4 km over Kashyyyk at
   * level 3 a storm 45 and 65 km off stood to within a kilometre of the 13 km ceiling at 256 and 256, cut to a stub or not drawn at
   * High's 64 and 128). Read only where a way is the raised budget; the march's loop is built to `CLOUD_STEPS_MOST`, so it builds nothing.
   */
  raisedSteps: 256,
  /** And along the horizon, where rays are longest: 256, the same measured option. */
  raisedStepsHorizon: 256,
  /**
   * The clouds' own clock run faster than real time (4 December, his go: "the cloud clock speed slider"), so he can watch the clouds
   * drift, the weather change and storms be born, grow, rain and die in play: 1, real time, the shared clock itself to the bit. Past 1
   * the clouds' clock runs this many times real time from where it stood when the speed left 1 (`cloudClockStep`); back at 1 it is the
   * shared moment again at once. This machine's alone: what the clouds draw is worked on each machine from the clock, and nothing of it
   * is sent to another player. The day's fast-forward key (T) runs the day's hour alone, never the clouds' clock.
   */
  clockSpeed: 1,
  /**
   * Step 6 (the clouds cost less, 4 December, his "frames are pretty rough on my mac"): the light march's cone reads at each lit sample,
   * 3 to 6: 6, every one, today's (Nubis's six and the far one). Fewer, the cone's own span is read in fewer, longer steps (`lightPicksOf`)
   * and the far step is as it was. The quality tiers' "light reads" (`CLOUD_TIER_STEPS`).
   * Each count is a program of its own (`lightReadsOf`; a count chosen in the program cost High a seventh of the clouds with all six
   * read), built behind the tier's curtain when it moves and drawn once it has landed, the program before drawn until then.
   */
  lightCone: 6,
  /**
   * Step 6b (his Mac at Ultra, 4 December: Metal's watchdog ended a frame's work that ran too long, "Impacting Interactivity", and the
   * device was lost with it): the march drawn in this many bands of rows, each its own submission to the card (`GpuCloudPass.render`,
   * each band scissored, the target cleared once), so no single submission holds the whole march; 1, the march in one, as it was. The
   * picture is the same to the bit at any count (each pixel's ray is its own). The quality tiers' (`CLOUD_TIER_STEPS`): 4 at Ultra, the
   * one tier the Mac lost the device at, where the PC's march was 2.3 to 3.9 ms of a 2 device-pixel frame; 1 elsewhere, since every band
   * past the first costs a pass's own setting up. Drawn only while a frame is stuck past the give-way's mark (`DYN_TUNE.bandFrom`, 150 ms
   * since the clouds' consolidation's C1.3), so Ultra's four are the guard's ceiling and the Mac draws the march whole in play.
   */
  marchBands: 1,
  /**
   * Row 24a's item 3 (the light bake, `cloudBake.ts`): 1, on, the light march's steps past the third (180 m of its 1.8 km reach) read
   * from two grids baked on the card a little at a time, one read for every layer at once; 0, off, today's light march to the byte. On
   * to start, his choice of 7 December having compared the two ("the bake is pretty perfect", the long shadows off: as dramatic as before
   * and far cheaper on the PC). Its look differs from today's wherever one deck stands over another or a storm deck is in view (the open
   * dusk's six-layer stack 2.20 mean |dL*| against a floor of 0.31), and row 24a's third run found why: there today's few far steps are
   * the larger error and the bake stands nearer a fine march's truth (at far storms its 500 m far grid is the coarser; the row's account
   * in `docs/STATUS.md`). A card that cannot bind the bake's picture and its sampler beside the march's (`bakeFits`; since
   * 8 December every WebGPU grant can, the default 16 textures a stage included) keeps it off whatever this says. Each setting is a
   * program of its own, built a moment later off the frame (today's drawn meanwhile, and until the grids are whole after an arrival or a
   * jump).
   */
  lightBake: 1,
  /**
   * Row 24a's item 4: with the bake, the light steps each lit sample takes live before its one read, 1 to 3 (the cone's first three,
   * to 180 m: the rims' and the glow's depth). 3 to start, High's (his answer: High three); the quality tier sets it (Medium 2, Low 1:
   * the cone reads those tiers take today below the third's end). A program each.
   */
  liveSteps: 3,
  /**
   * Row 24a's item 3: the bake whole every this many seconds by the clock, a frame's share of it from the frame's own interval (so its
   * staleness never follows the frame rate): 2 to start, the brief's (10 m/s of wind moves a cloud a sixth of a near cell in it).
   */
  bakePeriod: 2,
  /**
   * The clouds' consolidation, C1.4 (his choice B's third part, B(c)): 1, the bake's share of rows a frame from the frame's real interval
   * (`BAKE_IN[16]`), so it stays whole every `bakePeriod` of the wall clock whatever the frame rate, as the cadence promises; 0, the game's
   * step, which the app caps at 50 ms a frame (today's: under 20 frames a second the bake runs slower than its period, 4 s at 10 a
   * second). Off to start (the skeptic's correction 1: on, it changes the Mac's steady picture, not only the seconds after a cut). On, a
   * frame's real interval counts at most an eighth of the period (`BAKE_REAL_CAP`), so a hitch or a stall bakes at most an eighth of a
   * sweep. Not a program: a number the bake's cadence reads.
   */
  bakeRealClock: 0,
  /**
   * C1.6(a), his choice B: 1, the bake keeps its grids through a resize alone (a cut that is not a reset, `FxFrameContext.cutJump`) and
   * through a gap of frames it did not run on shorter than its period (the gap one frame of the bake's, at most an eighth of the period,
   * its edges handed over by the cadence), unless the clouds stood down on a frame of it; every reset the grids' data needs stays (the
   * layers changed, a true cut, the light handed over, the floor, the scale, a jump). 0, today's: any cut or missed frame starts the grids
   * again, and the far ground's cloud shadow drops to the client's tile until two sweeps are whole (about 4 s, the dial's note: 3.98 s
   * read on the PC after a resize in C1; 85b8ff2's check saw the far hills' shadow gone about 3.5 s of it). Off to start. Not a program.
   */
  bakeKeep: 0,
  /**
   * C1.6(b), his choice B: the bake's share of rows a frame while its grids are not yet whole (the two sweeps after any reset), times
   * this: 1 to start (today's); 2 halves the seconds to the bake's light and shadow after a cut, at twice the bake's rows a frame for
   * them. The two sweeps and the eight lines a dispatch stay. Not a program.
   */
  bakeFirstSweeps: 1,
  /**
   * Row 24a's item 5: long cloud shadows, 1 on: past the light's reach the bake's far grid adds the cloud from there to the top (an anvil
   * darkens the deck below, high decks shade low ones, a low sun lays dark lanes). 0 to start, his answer (behind a switch, off). A
   * program of its own. On the shelf as "On lower clouds" in the clouds' shadows' group, its reach "On lower clouds: reach".
   */
  longShadows: 0,
  /**
   * Row 24a's item 5: the long shadows' reach toward the light, metres (the reach to here is the far grid's G; nothing past 64 km is
   * baked). 150 km to start, "the top": a light 5 degrees up leaves the 13 km grid there.
   */
  longReach: 150_000,
  /**
   * Row 24a's item 6: the sky's openness, with the bake: the cloud over a sample's own layer's top counted with its own column for the
   * sky's light on it, times this. 1 to start, the depth as it is (a deck under another deck takes less of the sky's light, as its own
   * column above would); 0 the build before's sky light. On the shelf as "Sky light under higher clouds" in the clouds' shadows' group
   * (more is more shade: the row's check read "Sky openness" as backwards, more of it less open); the key stays the console's.
   */
  openness: 1,
};

/** The dials' ranges (the menu's sliders and the console's clamps). */
export const CLOUD_TUNE_RANGE: Readonly<Record<keyof typeof CLOUD_TUNE, readonly [number, number]>> = {
  trace: [0.2, 1],
  rayBudget: [50_000, 4_000_000],
  steps: [8, 256],
  reach: [2000, 120_000],
  lightReach: [100, 8000],
  minTransmittance: [0.0005, 0.2],
  jitter: [0, 1],
  evenReach: [1000, 60_000],
  grow: [0.002, 0.2],
  nearStep: [2, 400],
  farStep: [50, 5000],
  farSteps: [0, 128],
  stepGrowth: [0.01, 10],
  startShare: [0, 1],
  fadeElev: [0.5, 64],
  fadeBase: [250, 12_000],
  freshWind: [0, 1],
  staleCalm: [0, 0.5],
  staleWind: [0, 1],
  staleMost: [0, 1],
  turnShare: [0, 1],
  turnFull: [0.001, 0.1],
  windFull: [10, 5000],
  depthMatch: [0.005, 1],
  surfaceMatch: [0.005, 1],
  surfaceMatchM: [0, 100],
  stepsHorizon: [8, 256],
  lightExtra: [0, 1],
  reuse: [0, 1],
  reactive: [0, 1],
  // (The empty-air jump's far-clouds measure, 3 December: to 150 km, where past the far ring's 128 km along an axis nothing is laid.)
  stormReach: [2000, 150_000],
  towerReach: [0, 1],
  fade: [0, 0.9],
  cutMove: [1, 1_000_000],
  cutTurn: [1, 180],
  cutZoom: [1.01, 10],
  noiseMip: [-8, 4],
  lightMip: [-8, 4],
  flightNear: [0, 3000],
  flightClimb: [0, 400],
  flightHold: [0, 10],
  footWay: [0, 2],
  flightWay: [0, 2],
  raisedSteps: [8, 256],
  raisedStepsHorizon: [8, 256],
  clockSpeed: [1, 60],
  lightCone: [3, 6],
  marchBands: [1, 8],
  lightBake: [0, 1],
  liveSteps: [1, 3],
  bakePeriod: [0.5, 10],
  bakeRealClock: [0, 1],
  bakeKeep: [0, 1],
  bakeFirstSweeps: [1, 8],
  longShadows: [0, 1],
  longReach: [1800, 150_000],
  openness: [0, 4],
};

/** Row 24a: the bake's switches' words (`lightBake`, `longShadows`, C1.4's `bakeRealClock`, C1.6's `bakeKeep`): the console takes the number or the word. */
export const BAKE_SWITCH = ['off', 'on'] as const;
const SWITCH_KEYS: ReadonlySet<string> = new Set(['lightBake', 'longShadows', 'bakeRealClock', 'bakeKeep']);

/** Step 6: every cone read (the build before's program). */
export const LIGHT_READS_ALL = 6;

/**
 * Step 6: which of the cone's six steps' ends a program with fewer reads ends its steps at (`LIGHT_STEPS.ends`' indices), so the fewer,
 * longer steps cover the cone's own span to the sixth's end and the far step is the one before: always the third's end (the rims' and the
 * glow's depth is kept over the first three, `DEPTH_STEPS`) and the sixth's. Six, every one.
 */
const LIGHT_PICKS: readonly (readonly number[])[] = [[2, 4, 5], [1, 2, 4, 5], [0, 1, 2, 4, 5], [0, 1, 2, 3, 4, 5]];

/** ...for a count of reads (held to 3..6 by `lightReadsOf`). */
export function lightPicksOf(reads: number): readonly number[] {
  return LIGHT_PICKS[lightReadsOf(reads) - 3];
}

/**
 * Step 6: the march's programs at the light reads the dials now ask for, built and landed (`GpuCloudPass.readsReady`, handed in by the
 * march's module): what the quality tier's curtain waits out after its own compiles. Null with no clouds' pass.
 */
export const CLOUD_READS: { ready: (() => Promise<void>) | null } = { ready: null };

/** Step 6: the cone reads a program is built with for a `lightCone` of `v`: whole, 3 to 6 (6 for anything not a number). */
export function lightReadsOf(v: number): number {
  if (!(v === v)) return LIGHT_READS_ALL;
  const n = Math.round(v);
  return n < 3 ? 3 : n > LIGHT_READS_ALL ? LIGHT_READS_ALL : n;
}

/**
 * The flight flip's ways by number (`footWay`, `flightWay`): what the march does while flight mode is off and on. The console takes the
 * number or the words; the menu's and the lab's buttons show the words. (The empty-air jump carried back onto 2b, 13 December: the skip is
 * flight's alone, `footWay` refuses it. P2 on foot, 14 December: the skip is taken on foot too, three ways each.)
 */
export const MARCH_WAYS = ["today's budget", 'the skip', 'the raised budget'] as const;
/** The way that skips empty air (`MARCH_WAYS`' index). */
export const WAY_SKIP = 1;
/** The way that raises the budget. */
export const WAY_RAISED = 2;
const WAY_KEYS: ReadonlySet<string> = new Set(['footWay', 'flightWay']);

/**
 * Whether the map gathers what the empty-air jump reads (its slots and its bound, `cloudMapGpu.ts`' `compute`): wherever a way could take
 * the skip now, so the march finds the bound ready the frame its flight mode flips: in flight mode, which needs a ship flown or boarded
 * (`CLOUD_FLIGHT.ship`, the lab's "game, in a ship" too), so with no ship nothing is gathered and the map's computes are 2b's own. A ship
 * boarded is long before its camera stands in a band: the first dispatch that gathers writes the rings whole and the slots are valid from
 * the next frame. (4240701 gathered for "the skip" chosen on foot too; on 2b the skip was flight's alone. P2 on foot, 14 December:
 * 4240701's foot line back as it stood, so on foot the map gathers while the skip is asked there, ship or none.)
 */
export function jumpGathers(): boolean {
  const T = CLOUD_TUNE;
  if (T.footWay > WAY_SKIP - 0.5 && T.footWay < WAY_SKIP + 0.5) return true;
  return T.flightWay > WAY_SKIP - 0.5 && T.flightWay < WAY_SKIP + 0.5 && CLOUD_FLIGHT.ship;
}

/** The loop bound the card's march is built with: `CLOUD_TUNE.steps` moves under it with nothing built. */
export const CLOUD_STEPS_MOST = 256;
/**
 * The 2016 version 2b: the most far steps past the even part the march's loop is built for, on top of `CLOUD_STEPS_MOST`
 * (`farSteps` moves under it with nothing built): 128, room for the lean march's steps from 12 km to the storm reach (some 93 at the
 * starts: 2.5% of the distance from 12 km to 36 km, 900 m from there to 80 km).
 */
export const FAR_STEPS_MOST = 128;

/** The march's numbers a quality tier sets (`CLOUD_TIER_STEPS`' rows), every one a dial of `CLOUD_TUNE`. */
export const CLOUD_TIER_KEYS = ['steps', 'stepsHorizon', 'lightExtra', 'trace', 'raisedSteps', 'raisedStepsHorizon', 'reach', 'stormReach', 'lightCone', 'marchBands', 'liveSteps'] as const;
export type CloudTierRow = Record<(typeof CLOUD_TIER_KEYS)[number], number>;

/** High's row: every dial at its start (today's march, to the bit; row 24a's bake its three live steps). */
const TIER_HIGH: CloudTierRow = { steps: 64, stepsHorizon: 128, lightExtra: 0, trace: 1, raisedSteps: 256, raisedStepsHorizon: 256, reach: 50_000, stormReach: 80_000, lightCone: 6, marchBands: 1, liveSteps: 3 };

/**
 * The tiers' march (the design's 2.6, "within Volumetric"; step 6 of the shape rebuild, 4 December: "the tiers really cut cost"): Ultra
 * 96 steps (192 toward the horizon) and eight light steps, High 64 (128) and six plus the far one, both as before. Medium and Low, which
 * marched as High until step 6 (so a Mac at Medium paid High's clouds), now take their own numbers: a smaller trace (fewer rays, on foot
 * and in flight), fewer steps (the raised budget on foot too), a shorter reach (the far fade sooner, storms included) and fewer light
 * reads (the cone's, a program each: `lightReadsOf`). Their pictures are his to judge beside High's (`A:\swg3js\port\scratch\step6\`).
 * Written into `CLOUD_TUNE` by `setCloudTier` when the quality tier is applied, so the dials then move from the tier's start.
 */
export const CLOUD_TIER_STEPS: Record<'low' | 'medium' | 'high' | 'ultra', CloudTierRow> = {
  // (Row 24a's item 4: with the bake, Low takes one live light step and Medium two, the cone's steps each takes today below the third's
  // end, `lightPicksOf`; their strips beside High's are his to judge on the bake's page.)
  // (The lean round, `lean/1b`: flight mode's trace, `flightTrace`, is out of every row with flight mode.)
  // (The 2016 version, `c2016/2a`: each tier's trace twice as wide and tall, a sixteenth of it marched a frame where a quarter of the
  // half-size trace was: the same rays a frame as before at every tier.)
  low: { steps: 40, stepsHorizon: 80, lightExtra: 0, trace: 0.72, raisedSteps: 112, raisedStepsHorizon: 128, reach: 30_000, stormReach: 50_000, lightCone: 3, marchBands: 1, liveSteps: 1 },
  medium: { steps: 48, stepsHorizon: 96, lightExtra: 0, trace: 0.84, raisedSteps: 160, raisedStepsHorizon: 192, reach: 40_000, stormReach: 64_000, lightCone: 4, marchBands: 1, liveSteps: 2 },
  high: TIER_HIGH,
  ultra: { ...TIER_HIGH, steps: 96, stepsHorizon: 192, lightExtra: 1, marchBands: 4 },
};

/** The tier the steps were last set for (the report's word). */
export const CLOUD_TIER = { name: 'high' as string };

/** The quality tier's march into the march's dials (`App.applyQualityTier` and the boot): answers the tier taken. */
export function setCloudTier(name: string): string {
  const row = (CLOUD_TIER_STEPS as Record<string, CloudTierRow>)[name] ?? CLOUD_TIER_STEPS.high;
  CLOUD_TIER.name = name in CLOUD_TIER_STEPS ? name : 'high';
  for (const k of CLOUD_TIER_KEYS) CLOUD_TUNE[k] = row[k];
  return CLOUD_TIER.name;
}

/**
 * What the app tells the clouds of the flight each frame (`main.ts`, beside the effects' input): whether the player is flying a
 * ship or aboard one (a pod or a speeder never is: pods never enter flight mode), and what the pass decided (the report's).
 * (Carried back onto 2b with the empty-air jump, 13 December: flight mode picks the way, `flightWay`, and moves nothing else.)
 */
export const CLOUD_FLIGHT = {
  ship: false,
  on: false,
  why: 'not flying' as string,
  /**
   * The cloud lab's "game, in a ship" (pass 3, the shape rebuild's wave 1, `src/lab/cloudLab.ts`): the app counts a ship as flown
   * while this is true, so the march takes flight mode by its own rule (the camera inside a drawn band) with no ship spawned.
   * False everywhere else; nothing but the lab sets it.
   */
  asked: false,
};

/**
 * The switch's draw side: whether the clouds are wanted (the console's `on`), whether everything they need has landed
 * (`ready`: the noise baked, the march's and the composite's pipelines and the map's), and what the last frame did. Written by
 * the console and the march; read by the world (the sheets and the storm fades) and the flare, from the one verdict below.
 */
export const CLOUD_DRAW = {
  want: false,
  /** Everything built and baked (the march's own word). */
  ready: false,
  /** Why not ready, in words (the march's). */
  waiting: 'not asked',
  /** Whether the march drew last frame (the flare reads its trace only then). */
  drew: false,
  /** The frame the march last drew. */
  drewFrame: -1,
  /** Turned on or off how many times this session (the pipeline counter's proof). */
  switched: 0,
  /** The march's own view over the picture: 0 the clouds, 1 their mean distance (white at the reach), 2 what gets through them. */
  view: 0,
};

/** The march's views by name (the console's `{ view: 'distance' }`; the map's own views are the map's maker's). */
export const MARCH_VIEWS = { off: 0, distance: 1, transmittance: 2 } as const;

/** Set the march's view (null or 'off' the clouds as drawn): answers what it now shows, in words. Builds nothing (a uniform). */
export function setMarchView(name: string | null): string {
  const v = name && name in MARCH_VIEWS ? MARCH_VIEWS[name as keyof typeof MARCH_VIEWS] : 0;
  CLOUD_DRAW.view = v;
  return v === 1 ? "the march's mean cloud distance over the picture (black at the lens, white at the reach)" : v === 2 ? 'what gets through the clouds over the picture (white clear, black opaque)' : 'the clouds as drawn';
}

/**
 * What the map's maker hands the march each frame (written in place by `cloudMapGpu.ts`'s frame, read by the march's): the
 * packed stack (the contract's `packStack` out) and how many of its slots are in use, each layer's FULL drift and wind (x, z,
 * vx, vz in metres and m/s, never wrapped, from the closed form: the march takes the camera less the drift modulo each noise's
 * tile in double precision, so a streaked layer never jumps when the contract's 65,536 m wrap turns over), the live layers
 * (their types, shares, seeds and turns make each layer's streak), and a number that moves whenever the layers change.
 */
export interface CloudMarchFeed {
  stack: Float32Array | null;
  count: number;
  drift: Float64Array | null;
  layers: readonly { types: readonly string[]; shares: readonly number[]; seed: number; turn: number }[];
  version: number;
  /** The look wave, round 2: the shared clock's seconds this frame (the noise composite's and the curl's own clocks read it). */
  seconds: number;
  /**
   * The look wave, round 2: each layer's band top now (`StackFrame.bandTop`, the tallest type standing at the level), so the
   * clouds' light way reads the top that stands, never the whole layer's thickness.
   */
  bandTop: Float64Array | null;
  /**
   * Pass 3, W2b part C: the metres the map's base channel spans either way (`baseScaleOf` of the map's tune: its `baseSpread`,
   * at least a metre), so the march reads each heap's own base as the map wrote it.
   */
  baseScale: number;
}

export const CLOUD_FEED: CloudMarchFeed = { stack: null, count: 0, drift: null, layers: [], version: 0, seconds: 0, bandTop: null, baseScale: 300.5 };

/** Set the switch (the console's `on`): answers what it now is. Turning it on asks the march to build; nothing draws until ready. */
export function setCloudsOn(on: boolean): boolean {
  if (on !== CLOUD_DRAW.want) CLOUD_DRAW.switched++;
  CLOUD_DRAW.want = on;
  if (!on) CLOUD_DRAW.drew = false;
  return CLOUD_DRAW.want;
}

/**
 * The one verdict every reader asks (the September march's lesson: a question asked before the scene is drawn must refuse
 * wherever the pass refuses, from the same verdicts): the clouds draw this frame where they are wanted and ready, the air is
 * drawing (our sky over a planet: never on SWG's Sky row, where no pass is registered), and the camera is neither in a space
 * zone nor under water. Indoors they draw, the rays stopped at the walls by the depth.
 */
export function cloudsWouldDraw(space: boolean, underwater: boolean, airOn: boolean): boolean {
  return cloudsMarching() && airOn && !space && !underwater;
}

/**
 * Whether any slot of a packed stack (the contract's `packStack` out, `count` slots) would put cloud in the sky: on, with a
 * cover and a density over nought (`packBands`' own rule). With none, nothing is drawn at all: a march over an empty sky would
 * be the picture copied at the march's full cost (the September march's fourth bug: a strength of nought drew `scene · 1 + 0`
 * and reported that it drew).
 */
export function stackDraws(stack: Float32Array | null, count: number): boolean {
  if (!stack) return false;
  const V = CLOUD_LAYER_VEC4 * 4;
  for (let i = 0; i < count; i++) {
    const o = i * V;
    // Pass 3, W2b part D (part B's checker, item 7): the count alone says the layer lays cloud somewhere (the packing gives a
    // layer clear at the level now a count where the weather field lays it, or a place forces its weather), never the cover now.
    if (stack[o + 7] > 0 && stack[o + 2] > 0) return true;
  }
  return false;
}

/** The march is on, ready and has a layer to draw (the world's and the flare's word, before the frame's place is known). */
export function cloudsMarching(): boolean {
  return CLOUD_DRAW.want && CLOUD_DRAW.ready && stackDraws(CLOUD_FEED.stack, CLOUD_FEED.count);
}

/** Why the clouds would not draw, in words (null when they would), for the report. */
export function cloudsWhyNot(space: boolean, underwater: boolean, airOn: boolean): string | null {
  if (!CLOUD_DRAW.want) return "off (the menu's Clouds row under Picture, or __debug.clouds({ on: true }) for the session, turns the march on)";
  if (!CLOUD_DRAW.ready) return `waiting: ${CLOUD_DRAW.waiting}`;
  if (!stackDraws(CLOUD_FEED.stack, CLOUD_FEED.count)) return 'no layer would draw (none on, or every one clear or of no density): nothing is marched or laid on';
  if (!airOn) return "the air is not drawing (SWG's Sky row, space, or between worlds): the clouds are our sky's";
  if (space) return 'a space zone: the clouds do not run in space';
  if (underwater) return 'under water: the clouds are not marched under water';
  return null;
}

/**
 * The storm fade the discs, the stars, the Milky Way and the bodies take (pass 2's "until pass 3" fades, the design's 2.4):
 * the weather's overcast where the march is not drawing, as it was; where it is, the clouds hide the sky by covering it, so
 * only what the clouds do not draw keeps its fade: a dust storm's (pass 6's) and a fog's (`fog` its sunless share), the larger.
 */
export function stormFadeOf(overcast: number, dust: number, fog: number, marching: boolean): number {
  if (!marching) return overcast;
  return dust > fog ? dust : fog;
}

/** Set the march's dials from the console (each held to its range): answers what was held or refused, in words. */
export function tuneMarch(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (!(k in CLOUD_TUNE)) {
      said.push(`${k} is not a march dial (${Object.keys(CLOUD_TUNE).join(', ')})`);
      continue;
    }
    // The flight flip's ways: a whole number of `MARCH_WAYS`, or its words (the menu's line writes the words).
    if (WAY_KEYS.has(k)) {
      const at = typeof v === 'string' ? (MARCH_WAYS as readonly string[]).indexOf(v) : typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : -1;
      // (The empty-air jump carried back onto 2b refused the skip, way 1, on foot; P2 on foot, 14 December, takes it there too.)
      if (at < 0 || at >= MARCH_WAYS.length) {
        said.push(`${k} wants one of ${MARCH_WAYS.map((w, i) => `${i} or '${w}'`).join(', ')}`);
        continue;
      }
      (CLOUD_TUNE as Record<string, number>)[k] = at;
      continue;
    }
    // Row 24a: the bake's switches, 0 or 1, or their words.
    if (SWITCH_KEYS.has(k)) {
      const at = typeof v === 'string' ? (BAKE_SWITCH as readonly string[]).indexOf(v) : typeof v === 'number' && Number.isFinite(v) ? (v > 0.5 ? 1 : 0) : -1;
      if (at < 0) {
        said.push(`${k} wants 0 or 'off', 1 or 'on'`);
        continue;
      }
      (CLOUD_TUNE as Record<string, number>)[k] = at;
      continue;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      said.push(`${k} wants a number`);
      continue;
    }
    const [lo, hi] = CLOUD_TUNE_RANGE[k as keyof typeof CLOUD_TUNE];
    const c = v < lo ? lo : v > hi ? hi : v;
    if (c !== v) said.push(`${k} held to ${c} (its range ${lo} to ${hi})`);
    (CLOUD_TUNE as Record<string, number>)[k] = c;
  }
  return said;
}

/**
 * The trace's size for a display of `cssW` by `cssH` CSS pixels (its share `trace` each way, so neither a Retina pixel ratio nor
 * Ultra's render scale multiplies it), into `out` as [width, height]: held down evenly both ways only where the rays it marches a frame
 * pass `rayBudget` (the 2016 version: under the fill-in one of each four by four, `quarterOf` each way; with it off, every pixel).
 */
export function traceSizeOf(cssW: number, cssH: number, out: Int32Array | number[]): void {
  traceSizeAt(cssW, cssH, CLOUD_TUNE.trace, out);
}

/** The trace's size at a share `s` of the display each way, capped by the same ray budget. */
export function traceSizeAt(cssW: number, cssH: number, s: number, out: Int32Array | number[]): void {
  let w = Math.max(1, Math.ceil(cssW * s));
  let h = Math.max(1, Math.ceil(cssH * s));
  const budget = CLOUD_TUNE.rayBudget;
  const fill = CLOUD_TUNE.reuse > 0.5;
  const rays = fill ? quarterOf(w) * quarterOf(h) : w * h;
  if (rays > budget) {
    const k = Math.sqrt(budget / rays);
    // (Under the fill-in, whole tiles: a trace held down to fours each way marches no ray past the budget.)
    w = fill ? Math.max(4, Math.floor((w * k) / 4) * 4) : Math.max(1, Math.floor(w * k));
    h = fill ? Math.max(4, Math.floor((h * k) / 4) * 4) : Math.max(1, Math.floor(h * k));
  }
  out[0] = w;
  out[1] = h;
}

/** The 2016 version: the target the march draws into under the fill-in, one texel for each four by four of a trace `n` pixels across. */
export function quarterOf(n: number): number {
  return (n + 3) >> 2;
}

/**
 * The 2016 version (part 8): the sixteen places of a four by four tile in the order the frames march them, the standard Bayer order
 * (rising Bayer value; rows y, columns x of the table 0 8 2 10 / 12 4 14 6 / 3 11 1 9 / 15 7 13 5), as x and y in turn. Every tile
 * marches the same place a frame, so every ray of a frame shares one start offset, the place's Bayer value over sixteen.
 */
export const BAYER_ORDER: readonly number[] = [0, 0, 2, 2, 2, 0, 0, 2, 1, 1, 3, 3, 3, 1, 1, 3, 1, 0, 3, 2, 3, 0, 1, 2, 0, 1, 2, 3, 2, 1, 0, 3];

/**
 * The 2016 version, after the round's check: each place of a four by four tile's start offset share (row by row, `y * 4 + x`), the
 * share the fill-in gives that place on the frame it marches it (`bayerPlaceInto`), made from `BAYER_ORDER` itself. With the fill-in
 * off every pixel is marched each frame and takes its own place's share from this, held, so it starts where the fill-in starts it; the
 * frame's one share would cycle every ray through the sixteen values a frame there (a moving jitter with no history to gather it).
 */
export const BAYER_SHARE: readonly number[] = (() => {
  const s = new Array<number>(16).fill(0);
  for (let k = 0; k < 16; k++) s[BAYER_ORDER[k * 2 + 1] * 4 + BAYER_ORDER[k * 2]] = k / 16;
  return s;
})();

/** The 2016 version: the frame `frame`'s place in its tile and its start offset's share, into `out` as [x, y, Bayer value / 16]. */
export function bayerPlaceInto(frame: number, out: Float64Array | number[]): void {
  const k = frame & 15;
  out[0] = BAYER_ORDER[k * 2];
  out[1] = BAYER_ORDER[k * 2 + 1];
  out[2] = k / 16;
}

// (The 2016 version: his march's samples along a ray, `evenSampleAt`, written once here for the node tests, is out: a copy of the card's
// loop that the game never called, so its checks held the copy and not the march; `cloud2016.test.ts` pins the march's own text.)

/**
 * The 2016 version (past 12 km): his fade, `sinE` the sine he read (ours from `fadeSineOf`), `k` `fadeElev`: (1 - exp(-k clamp(sinE +
 * 0.1)))^3, one rule for the card (`SHAPE_NODE`) and the node tests (`SHAPE_NUM`). The composite takes the cloud's opacity times it.
 */
export function horizonFadeOf<N>(o: ShapeOps<N>, sinE: N, k: N): N {
  const f = o.sub(o.k(1), o.pow(o.k(Math.E), o.mul(o.mul(k, o.clamp01(o.add(sinE, o.k(0.1)))), o.k(-1))));
  return o.mul(f, o.mul(f, f));
}

/**
 * The 2016 version, after the round's check: the sine his fade reads, worked from a cloud's distance `d` (metres, the haze's) and the
 * height his fade was made for (`fadeBase`, `base`, times the scale): base / d, d held to a metre at least. From the ground under a flat
 * deck at `base` it is the sine of the ray's elevation, his to the number; a cloud nearer than `base` reads more than one, which his
 * fade's clamp holds whole.
 */
export function fadeSineOf<N>(o: ShapeOps<N>, base: N, d: N): N {
  return o.div(base, o.max(d, o.k(1)));
}

/**
 * The 2016 version 2b: one far step's length, one rule for the card (`JUMP_NODE`, the march's loop) and the node tests
 * (`JUMP_NUM`). `at` is where the step starts along the ray (metres), `grow`, `near` and `far` the far steps' share of their
 * distance and their shortest and longest (`t0.w`, `t14.y`, `t14.z`), `prev` the step before it (the even step for the first),
 * `growth` the most a step may grow over the one before (`stepGrowth`, `t14.w`), `end` where the ray ends (its last band's end
 * within the reach, or the scene's surface) and `left` the far steps left, this one counted.
 *   1. The lean march's rule: the share of the distance, held between the shortest and longest.
 *   2. Raised, where that would spend the steps left before the ray's end, to the least growth that still reaches it: steps growing
 *      by a share s a step from `at` reach `at` (1 + s)^left, so s = (end / at)^(1 / left) - 1 (the gaps between bands counted as if
 *      marched, so a little long). With every dial at its start this never binds; a smaller cloud scale, fewer far steps or a smaller
 *      share make it, and the clouds then reach the end coarser instead of stopping short of it.
 *   3. Held to `growth` over the step before, so the join with the even steps eases in, unless steps growing by `growth` from here
 *      could not reach the end in the steps left at all (few far steps, a small growth): then reaching it wins.
 * Allocates nothing.
 */
export function farStepOf<N>(o: JumpOps<N>, at: N, grow: N, near: N, far: N, prev: N, growth: N, end: N, left: N): N {
  const n = o.max(left, o.k(1));
  const rule = o.min(o.max(o.mul(at, grow), near), far);
  const toEnd = o.mul(at, o.sub(o.exp2(o.div(o.log2(o.max(o.div(end, at), o.k(1))), n)), o.k(1)));
  const want = o.max(rule, toEnd);
  const g = o.max(growth, o.k(1e-6));
  // Where steps growing by `growth` a step from this one's most reach in the steps left: prev ((1 + g) + ... + (1 + g)^left), the
  // power held under 2^100 so no number overflows.
  const eased = o.add(at, o.mul(prev, o.div(o.mul(o.add(o.k(1), g), o.sub(o.exp2(o.min(o.mul(n, o.log2(o.add(o.k(1), g))), o.k(100))), o.k(1))), g)));
  return o.pick(o.gt(end, eased), o.min(want, o.mul(prev, o.add(o.k(1), g))), want);
}

/**
 * Where a ray ends, metres (the march's rule, written once here for the node tests; the card's `skyDepth` and `viewZ` are its
 * graph): a depth texel that holds the clear (nought under reversed depth, one otherwise) is the SKY and the ray runs to the
 * reach, never a surface at the far plane (the September march's second bug); any other is the solid's view depth along the
 * ray (`viewZ · slope`), held to the reach.
 */
export function rayEndM(depth: number, near: number, far: number, reversed: boolean, slope: number, reach: number): number {
  const sky = reversed ? depth <= 0 : depth >= 1;
  if (sky) return reach;
  const z = reversed ? (near * far) / (near + depth * (far - near)) : (near * far) / (far - depth * (far - near));
  const d = z * slope;
  return d < reach ? d : reach;
}

/**
 * The trace's texel coordinate under a pixel at a share `st` of the screen (the composite's rule): `st · size − 0.5`, the
 * trace's OWN size, whatever share of the display it is marched at (the September march's third bug read a half-size
 * product's taps at a quarter and at the whole).
 */
export function traceTexelOf(st: number, size: number): number {
  return st * size - 0.5;
}

// (The 2016 version, `c2016/2a`: the step rules, `stepAt`, `cloudStepAt`, `cloudStepOf`, `clearStrideOf` and `clearStrideAt`, are out on this
// branch with the steps they ruled: every step of a ray is its in-band length over its count, the march's graph.)
