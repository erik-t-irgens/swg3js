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
   * The trace's share of the display each way: 1 (his picture is the display's own size, one pixel of each four by four marched a
   * frame, so a sixteenth of the display's pixels are rays, what the half-size trace's quarter marched before). The targets are made at
   * it, so moving it makes them again and begins the history again; the give-way's smaller pictures (`cloudDyn.ts`) are parts of them.
   */
  trace: 1,
  /**
   * The most rays marched a frame (the rays, a sixteenth of the trace's pixels under the fill-in, never the trace's pixels):
   * 1,100,000, so no display short of some 4,000 by 4,000 CSS pixels is held down; with the fill-in off every trace pixel is a ray.
   */
  rayBudget: 1_100_000,
  /**
   * One more light step in the cone toward the light (1) or not (0): the design's Ultra takes eight light steps, High its six
   * and the far one. Set by the tier; a dial so either look can be seen on any tier.
   */
  lightExtra: 0,
  /** The march's reach, metres (the design's 50 km): past it the sky stays clear. */
  reach: 50_000,
  /** The light march's reach toward the light, metres (its six cone steps within the first 38%, the far one to the whole): 1800. */
  lightReach: 1800,
  /**
   * A ray ends when this little of what is behind it gets through: 0.001, his (the design's 1% before it). Since the clouds' rebuild's
   * wave 6 the same number also eases what a ray hands on as getting through (`handedOnOf`): max(T - this, 0) / (1 - this), so a
   * stopped ray hides what is behind it whole, and any cloudy ray lets through up to this / (1 - this) less of what is behind (0.001 at
   * 0.001, 0.25 at the range's 0.2); a ray that met no cloud hands on all of it.
   */
  minTransmittance: 0.001,
  /**
   * His start offset on (1): every sample of a ray sits `startShare` times the frame's place's Bayer value (a sixteenth of the four
   * by four table), turned round by its tile's own sixteenths (`tileShift`, `tileShareOf`) and faded to nought for a step that starts
   * within `steadyNear` (`steadyShareOf`), of the way into its own step, the sixteen values walked over the sixteen frames of a
   * rebuild, and past the even part every far sample at its far fraction (the blue-noise value plus the far phase, `writeFarPhase`); 0
   * samples every even step at its start and every far step at its middle, with no phase.
   */
  jitter: 1,
  /**
   * His march, part 2: the most in-band length a ray marches in even steps, metres times the clouds' scale: 12 km, his. A ray's 256
   * steps are spread evenly over the lesser of this and its bands' own lengths within the reach. Past it the same ray goes on to the
   * reach in far steps (`grow`, `nearStep`, `farStep`, `farSteps`), his fade (`fadeElev`, `fadeBase`) over it all.
   */
  evenReach: 12_000,
  /**
   * Past the even part: a far step is this share of its distance from the lens (the screen's detail falls off as distance grows):
   * 0.016, his eye's (13 December: beside 0.025, the start before it, the far clouds "got better ... more detailed"): steps of some
   * 320 m at 20 km, 560 m at 35 km and 790 m at 50 km where 0.025 took 490, 860 and 900; some 97 far steps to the 50 km reach (72 at
   * 0.025, 105 to 80 km) and all 128 to a storm's 80 km, its last ones raised to some 1,170 m to reach it. Smaller is finer and takes
   * more steps; where they would run out before the ray's end (`farSteps`), the far steps grow just enough to reach it (`farStepOf`).
   */
  grow: 0.016,
  /** ...never shorter than this, metres times the clouds' scale: 30 (past 12 km of band 1.6% is 192 m already). */
  nearStep: 30,
  /** ...nor longer than this, metres times the clouds' scale: 900 (a step past a layer's thickness would step over its clouds on most jitters). */
  farStep: 900,
  /**
   * ...and at most this many of them past the even part: 128, all the loop is built for (`FAR_STEPS_MOST`); at the starts a ray takes
   * some 97 from 12 km to the 50 km reach and all 128 to a storm's 80 km, the last raised to reach it (`stepGrowth` easing the join).
   * Where the rule above would spend them before the ray's end (a smaller cloud scale, fewer far steps, a smaller share), the far
   * steps grow just enough to reach it (`farStepOf`), so the clouds are never cut short of the reach; fewer is cheaper and coarser
   * far off. Under 46 of them at High (38 at Medium, 30 at Low; some six more to a storm's reach) the far part can no longer ease in
   * from the even steps (`farStepOf`'s third rule) and its first step is 8 times the last even one and more (5 at Medium, 3.6 at Low), a
   * contour across the deck at 12 km; at nought a ray stops at the even part's end.
   */
  farSteps: 128,
  /**
   * ...and no far step more than this share longer than the step before it: 0.1, so the step, its noise's read floor and its jitter
   * ease in from the even step at the join (12 km of band over 256 steps is 47 m; the far rule's first step is 192 m at least at the
   * starts, and from the ground at a low angle some 460 m, a contour of changed detail across the deck) over some fifteen to
   * twenty-five steps instead of one. A share, unscaled. Larger eases faster (10, eleven times the step before, is near the join as
   * it stood); smaller eases slower and spends more far steps (at 0.01 they may run out before the reach). The even part's Bayer
   * share gives way to the far part's blue noise at the join all the same.
   */
  stepGrowth: 0.1,
  /**
   * In place of his 5 m start offset (`startOffset`): how far into its own step each sample may sit, a share of the step, times the
   * place's Bayer value over sixteen turned round by its tile's whole sixteenths (`tileShift`, `tileShareOf`), faded to nought for a
   * step that starts within `steadyNear` (`steadyShareOf`): 1 to start, a whole step, so the sixteen places of a four by four sample
   * sixteen even places through every step and the even steps' slices ("sheets of paper" inside a cloud, his 5 m against steps of up
   * to 47 m) become a fine four by four dither. Held: each pixel's own ray keeps its place's share. Under the fill-in, though, the
   * neighbours' rays a pixel leans toward between its own marched frames change share each frame (each frame's rays are marched at
   * that frame's place, each tile's turned round by its own), so at rest an unmarched pixel drifts toward their mean and snaps back on
   * its own frame: a sixteen-frame ripple on the held dither, larger as the share spans more of a step. 0 samples every step at its
   * start (the slices back whole).
   */
  startShare: 1,
  /**
   * How far each four by four tile's start shares are turned round from the others' (`pass3-design/clouds-rebuild/OFFSET.md`): a
   * tile's sixteen places keep the Bayer order, the sixteen even shares of the step over its sixteen frames (`startShare` the size),
   * all moved on by whole sixteenths, floor(16 times this times the tile's own value in the blue-noise mask the far steps read), wrapped
   * to one and held: neither the frame nor the march moves it (`tileShareOf`). 1 to start (his rule: a new slider lands on): the tiles
   * stand at all sixteen turns, a sixteenth of them at each, so the rays marched in one frame do not share one offset, and what takes in
   * those rays (the unmarched pixels, the turn's lean, a reset, the near fog's fresh share) does not take one offset walking over the
   * whole picture together, the sixteen-frame beat inside fog; each tile still walks its own sixteen shares, neighbours at other places
   * in them. It moves in sixteenths (under 1/16 no tile moves) and does nothing while `startShare` is 0 or `jitter` is off. 0: every
   * tile takes the frame's one share, to the bit. With the steady samples (`steadyNear`, next) the two make one share: this turn picks
   * each ray's share, and the steady samples fade that share by where each step starts, nought within their reach (so this turns
   * nothing there), whole from twice it (so past it this alone sets the share); `steadyNear` 0 leaves this alone.
   */
  tileShift: 1,
  /**
   * Steady samples near you, metres times the clouds' scale (`pass3-design/clouds-rebuild/OFFSET.md`; both together `OFFSET-AB.md`):
   * an even step that starts within this of the camera samples at its start on every frame, whatever its share; past it the share
   * (`startShare` times the place's Bayer share turned round by its tile, `tileShift`) fades in, straight, whole at twice this
   * (`steadyShareOf`). Under the fill-in every ray marched in a frame took that frame's one share, so the fog round the camera walked
   * a sixteen-frame sawtooth with every pixel in step (his flashing in fog, which `startShare` 0 stopped everywhere at the price of
   * terraces on every near cloud); held still near the camera, the fog round you and the ship does not beat, and a cloud from twice
   * this out keeps the whole dither, each tile at its own turn. 300 to start, the slider's most (his word of 20 December: the tiles'
   * turn for the clouds past the steady samples, these at their most). The samples within the near cut are the same at every share
   * while this is at least the near fog's reach (`nearFogReach`; where that reach is the larger, samples between the two still move
   * with the share). Only the sample moves inside its step: each step keeps its own start and length, so the steps tile the ray. More
   * holds more of the near clouds still (their terraces within it, as at `startShare` 0); 0 is the tiles' share for every step, to
   * the bit. It does nothing while `startShare` is 0 or `jitter` is off.
   */
  steadyNear: 300,
  /**
   * His fade's strength (past 12 km): k in the clouds' opacity times (1 - exp(-k (s + 0.1)))^3. More fades less. His s was the ray's
   * elevation's sine; ours is `fadeBase` over the cloud's distance (`fadeSineOf`), the sine he read from the ground under clouds that
   * high. 64 to start (his 8), since the far steps march the clouds past 12 km and the fade was his stand-in for them; at 64 (with
   * `fadeBase` 1,500 m) a cloud 5 km off keeps all of its opacity (1 - 2e-11), one 12 km off 1 - 2e-6, one 40 km off 0.9995, and
   * none at any distance less than 0.995 (where his 8 left 0.88, 0.58 and 0.30): the fade is in effect off, a dial to bring back by
   * lowering it.
   */
  fadeElev: 64,
  /**
   * The height his fade was made for (past 12 km), metres times the clouds' scale: 1,500, the base of his cloud shell. His camera
   * stood on the ground under it, so a ray's elevation told how far off its cloud was; ours flies and stands over decks, where the
   * elevation took every cloud under the eye whole. The fade reads `fadeBase` over the cloud's own distance in its place: under a deck
   * this high it is his to the number; a deck under the eye is faded by how far off it is.
   */
  fadeBase: 1_500,
  /**
   * The see-through band (the see-through wave, 20 December; his answer: a live dial, 250 m to start), metres times the clouds' scale:
   * the composite splits a pixel's cloud at its mean distance against the nearest see-through thing there (a fall, mist, smoke, glass,
   * rain, a bolt, a trail, an engine's flame, a glow; `seeFrontOf`), and over this many metres either side of that mean the thing goes
   * from lying over the cloud and covering it by its own opacity to being covered by it. Thick cumulus takes most of its light within
   * its first few tens of metres, so a narrow band is near exact there; a little more keeps a bolt from popping as it enters a cloud.
   * Narrower is sharper; wider leaves a thing behind a thin cloud some of its light and dims a thing standing just in front of a cloud.
   * Never more than the cloud's own mean distance, so it never reaches behind the eye (in a cloud, your own bolts are in front of it).
   * 0 is a step at the mean.
   */
  seeBand: 250,
  /**
   * His part 9: the new ray's share in a marched pixel at full wind (calm air takes it whole, nearer than the even reach; farther off,
   * at most `freshFar`): 0.75, his.
   */
  freshWind: 0.75,
  /**
   * The most of its new ray a marched pixel takes where its cloud stands farther off than the even reach (its reprojection point past
   * `evenReach` times the scale, eased in from half that; the share above where that is less): 0.25 to start (his choice of 14
   * December). The far steps' fraction moves on each time a pixel is marched (`writeFarPhase`), so the far clouds are right only as a
   * blend of marches; his calm air takes the new ray whole, which would show each march's fraction whole, the grit renewed every
   * sixteen frames. At a quarter, with the fifteen unmarched frames' lean (`staleCalm`), the history keeps 0.75 times 0.79, some 0.59,
   * of itself a march: a change is within a tenth in five of the pixel's marches (80 frames, some 1.3 s at 60 a second) and within a
   * hundredth in nine, each march's fraction the golden ratio on from the last so those few spread through the step. It goes by
   * distance, so it takes every far step and also a cloud that far off drawn wholly in even steps (from the ground a high deck nearly
   * everywhere, a low deck on a high base over a band some 20 to 40 degrees wide), whose sample does not move and whose history it
   * only slows (`farFreshOf`). Less is smoother at rest and slower to follow what changes far off; at 1 a far pixel takes its new ray
   * as a near one does (the far steps' sample still moves on each march). A pixel uncovered since its last march (sky out from behind
   * something that moved) takes its next one as a near pixel does whatever this says, while `nextRay` is on.
   */
  freshFar: 0.25,
  /**
   * The least of this frame's rays a pixel takes where fog stands round the camera (the rays its new value is taken from met cloud
   * within the near cut, `nearCutOf`: their first step, at least `nearFogReach`, below; and reach past it; a share of them, that share
   * of this): 0.5 to start (the in-cloud diagnosis of 16 December, `pass3-design/clouds-rebuild/incloud-ghosts.md`, its "half fresh",
   * which the owner's eye passed). Such a pixel's history is placed past the near fog (`historyPointOf`), which has no outline a history
   * could keep, so the fog's own change as the camera moves through it (thinning toward a cloud's far edge) is followed only by the
   * fresh share; at 0.5 the diagnosis's flight out through a heap's edge stayed within 6% of the truth's light. More follows the fog
   * faster and shows more of each march's grain; 0 leaves such a pixel to the weights above (and the history lags the fog as it thins).
   */
  nearFogFresh: 0.5,
  /**
   * How far round the camera the fog counts as near, metres times the clouds' scale (the clouds' rebuild, wave 6b,
   * `pass3-design/clouds-rebuild/W6b.md`): the near cut (`nearCutOf`) stands at least this far out on a ray that enters cloud within
   * it, so the history's point leaves out the fog within it and a ray that met fog there and ends past it is marked
   * (`historyPointOf`, `nearFogFresh`). 60 to start, the cut of the try his eye passed: wave 6 cut at the ray's first step alone, only
   * 6 to 17 m looking up through a deck, so in fog a quarter of the rays placed their history within 60 m, the sun's lobe streaked
   * inside a cloud (63 frames of 200 over the limit against the try's 5) and the flight pitched up 60 degrees trailed the try (913
   * blocks apart against 718); held at 60 m both came back to the try's (8 and 718, the separating run of 17 December). Where the
   * first step is longer the step wins (a level ray's 47 m at the starts does not). More leaves out more of the near fog and marks
   * more rays beside a cloud's flank or under a deck's base; 0 is wave 6's cut, the first step alone.
   */
  nearFogReach: 60,
  /** His part 10: an unmarched pixel's lean toward this frame's rays a frame in calm air, and its least: 1/64, his. */
  staleCalm: 0.015625,
  /** ...at full wind: 0.5, his. */
  staleWind: 0.5,
  /** ...and its most, the turn's share added: 0.75, his. */
  staleMost: 0.75,
  /** The turn's share added to that lean at a full turn: 0.5, his. */
  turnShare: 0.5,
  /** ...the turn a frame, radians, at which that share is whole: 0.01, his (100 times the turn, held to one). */
  turnFull: 0.01,
  /** ...the wind, metres a second, the share by wind is whole at (the share the root of the wind over this): 500, his. */
  windFull: 500,
  /** How far apart (a share of a pixel's distance) two depths still count as one surface when the trace is laid on the picture: 0.08. */
  depthMatch: 0.08,
  /**
   * Our history test, carried into his history: a pixel's history is used only where its ray ended at the surface this pixel's ray
   * ends at now, within this share of the pixel's own ray end: 0.12 (the open game's), so his character, a hull or a roof standing
   * where the history held sky, or gone from where it held them, takes this frame's rays and not the ghost or the hole. Tighter
   * refuses more history at a slope's edge; looser keeps a ghost over a solid nearly as far off as the sky behind it.
   */
  surfaceMatch: 0.12,
  /** ...plus this many metres, and the camera's own move that frame: 4, so a surface a few metres off still matches itself. */
  surfaceMatchM: 4,
  /**
   * The ghost wave (21 December, his "the two small fixes for the ghosting you mentioned sound good to me to try"; the brief
   * `pass3-design/clouds-rebuild/GHOSTFIX.md`'s L): 1, each of the history fetch's sixteen texels counts only where its ray ended at
   * this pixel's surface (the test above, the nearest texel's), and a pixel any of whose texels stood on another surface reads the
   * bilinear two by two of its own surface's round its place, so a moving thing's edge takes none of the cloud behind it, and a still
   * body with the cloud sliding past it leaves no darkened wake. 0, the cubic over all sixteen as before, to the bit. On to start; a
   * switch, his to compare.
   */
  ownSurface: 1,
  /**
   * The ghost wave's Y: 1, a pixel whose history holds none of its own marches since it was uncovered (refused, copied whole by the
   * same-surface rule, or filled past `CUT_YOUNG_LEAST` by the switch above) takes its next own ray as a near pixel does, whatever
   * `freshFar` says, so the soft band behind a tree, a ship or a body that moved against far cloud comes back within 16 frames instead
   * of some 80, showing that one march's far grain whole there until the next; the mark rides in the sign of the history's mean
   * distance, which every reader reads by its size. 0, `freshFar` everywhere as before, to the bit. On to start; a switch, his to
   * compare.
   */
  nextRay: 1,
  /**
   * The ghost dots' study (21 December, his "weird ghosting/bright dots appearing behind trees while I move"; the study
   * `pass3-design/clouds-rebuild/ghostdots-study.md`): 1, where none of the four rays this frame marched round a pixel ended at its
   * surface and it sees past what they met (sky through a gap in leaves narrower than the rays' four-pixel lattice), the twelve rays
   * round those four are read too, by a tent on their distance and the same match, so the pixel takes the sky's cloud from them in place
   * of the nearest leaf ray's, which held only the air before the leaf: an empty ray, the bright sky behind the cloud shown as a white
   * dot that stayed until the pixel's own march. 0, the nearest of the four whole, as before, to the bit. On to start, the value that
   * takes the dots away (in the study's three scenes 47 to 59% of the lone bright dots and half to two thirds of the holes, every gate
   * of the ghost wave held); a switch, his to compare.
   */
  gapRays: 1,
  // ---- wave 2 (maker T): the fill-in, flight, the storm reach and the fade (the design's 2.2; the plan's ranks 3 and 5)
  /**
   * The fill-in (1): his, one pixel of each four by four of the trace marched a frame in the Bayer order, the rest from the history
   * leaning toward this frame's rays; 0 marches every trace pixel every frame (for a side by side, and the bench's own "every pixel"
   * line).
   */
  reuse: 1,
  /**
   * How hard a cloud tells the edge smoothing to trust the new frame where it covers the picture (the motion buffer's reactive
   * mark, times what the cloud covers), only where the trace is marched whole with no history of its own (the fill-in off): 0.05,
   * which with the smoothing's own reactive share (0.8) takes its new frame from 5% to 9%, so a deck flown through follows the
   * hull within a few frames more; at 0.25 the smoothing averaged only seven frames and the grain stood out whole.
   * Under the fill-in no mark is laid (a mark there stopped the smoothing gathering what the fill-in left).
   */
  reactive: 0.05,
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
  // The march spends its rays one way, on foot and in flight: the empty-air jump always on, on the steps below (`writeWayInto`).
  /**
   * The most steps for a ray looking straight up: 256, the jump's build's own measured option (from 4 km over Kashyyyk at level 3 a
   * storm 45 and 65 km off stood to within a kilometre of the 13 km ceiling at 256 and 256, cut to a stub or not drawn at 64 and 128).
   * The steps the march takes, a ray between taking a share between this and `raisedStepsHorizon` by how high it looks, the empty-air
   * skip crossing what the map proves empty within them; the march's loop is built to `CLOUD_STEPS_MOST`, so it builds nothing. The steps
   * never give way under load (`cloudDyn.ts`): fewer, longer ones made near clouds pulse.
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
   * past the first costs a pass's own setting up. Drawn only while a frame is stuck past the guard's mark (`DYN_TUNE.bandFrom`, 150 ms
   * since the clouds' consolidation's C1.3), so Ultra's four are the guard's ceiling and the Mac draws the march whole in play.
   */
  marchBands: 1,
  /**
   * Row 24a's item 3 (the light bake, `cloudBake.ts`): 1, on, the light march's steps past the third (180 m of its 1.8 km reach) read
   * from two grids baked on the card a little at a time, one read for every layer at once; 0, off, today's light march to the byte. On
   * to start, his choice of 7 December having compared the two ("the bake is pretty perfect", the long shadows off: as dramatic as before
   * and far cheaper on the PC; since wave 7 the long shadows are the light's far part, a lane of every bake program, on at 1 to start, his
   * answer of 19 December). Its look differs from today's wherever one deck stands over another or a storm deck is in view (the open
   * dusk's six-layer stack 2.20 mean |dL*| against a floor of 0.31), and row 24a's third run found why: there today's few far steps are
   * the larger error and the bake stands nearer a fine march's truth (at far storms its 500 m far grid is the coarser; the row's account
   * in `docs/STATUS.md`). A card that cannot bind the bake's two pictures and their samplers beside the march's (`bakeFits`; since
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
   * staleness never follows the frame rate): 2 to start, the brief's. The grids ride the lowest drawn deck's wind, so what a longer period
   * leaves behind is the sun's own move, the clouds' own change and a higher deck's wind past that one (the high deck's start: 29 m in
   * 2 s at 10 m/s aloft).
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
   * layers changed, another the lowest drawn, a true cut, the light handed over, the floor, the scale, a jump). 0, today's: any cut or
   * missed frame starts the grids again, and the far ground's cloud shadow drops to the client's tile until two sweeps are whole (about
   * 4 s, the dial's note: 3.98 s read on the PC after a resize in C1; 85b8ff2's check saw the far hills' shadow gone about 3.5 s of it).
   * Off to start. Not a program.
   */
  bakeKeep: 0,
  /**
   * C1.6(b), his choice B: the bake's share of rows a frame while its grids are not yet whole (the two sweeps after any reset), times
   * this: 1 to start (today's); 2 halves the seconds to the bake's light and shadow after a cut, at twice the bake's rows a frame for
   * them. The two sweeps and the eight lines a dispatch stay. Not a program.
   */
  bakeFirstSweeps: 1,
  /**
   * The light's far part's strength with the light overhead, 0 to 1 (row 24a's item 5's switch made a strength by wave 7, his answer of
   * 19 December): past the light's reach the bake's far grid holds the cloud from there to the top (G), and this times the light's height
   * (held to a tenth or more, `farLightInto`) is the share of it that takes the sun's direct beam, e^(−share·G) (an anvil darkens the deck
   * below, high decks shade low ones, a low sun lays soft lanes), its light coming through scattered as the light under decks
   * (`longDiffuse`). The height is in it by his eye of 22 December: 1 better at noon, 0.04 to 0.125 natural with the sun low (a noon keeps
   * the sine of its sun's height: 0.71 to 1 by world, 0.36 on Hoth). 1 to start (his answer: every new dial lands on, so he compares the
   * wave with the build before directly); 0 the build before's light with "On lower clouds" off, to the bit. No program of its own (a lane).
   * The bake works that light in each far cell and blends it with its neighbours' (soft edges, never the cells' squares), so a move shows
   * over its next sweep. On the shelf as "On lower clouds" in the clouds' shadows' group, its reach "On lower clouds: reach".
   */
  longShadows: 1,
  /**
   * Row 24a's item 5: the long shadows' reach toward the light, metres (the reach to here is the far grid's G). 150 km to start, which
   * ends almost no line: each ends where it leaves the grids' top or the far grid's square, 64 km each way from the camera. Shorter, the
   * cloud past it shades nothing, and a low sun's bake costs less.
   */
  longReach: 150_000,
  /**
   * Row 24a's item 6: the sky's openness, with the bake: the cloud over a sample's own layer's top counted with its own column for the
   * sky's light on it, times this. 1 to start, the depth as it is (a deck under another deck takes less of the sky's light, as its own
   * column above would); 0 the build before's sky light. On the shelf as "Sky light under higher clouds" in the clouds' shadows' group
   * (more is more shade: the row's check read "Sky openness" as backwards, more of it less open); the key stays the console's.
   */
  openness: 1,
  /**
   * Wave 7: the light under decks, 0 to 1: the sun's light that came through the far cloud scattered (what the beam lost there, on the
   * two-stream's curve, `farDiffuseOf`), beside the sky's light on a lower cloud, so the clouds behind a storm or under a deck go dim grey
   * with their shape and not black. 1 to start (his answer: every new dial lands on); 0 the light under decks gone (the far part's direct beam alone).
   * It reads the far depth as the beam does, at the far part's strength, so it is a slab's own answer only with the light overhead. Moves
   * nothing while "On lower clouds" is at nought. Its constant is 1/π (units, his answer), its asymmetry the droplet dial's.
   */
  longDiffuse: 1,
  /**
   * Wave 7: a deck's underside as a lower cloud's sky light, 0 to 1: where a deck over the sample's layer covers the sky ("Sky light
   * under higher clouds"' depth), the sky's own light it lets through lights the cloud below from above (`deckSkyOf`), so a low layer
   * under an overcast goes flat grey from above. 1 to start (his answer); 0 the sky's light as before, to the bit.
   */
  deckSky: 1,
  /**
   * Wave 7c, "Deep light", 0 to 1: the light deep in a cloud on the two-stream curve the far part uses (`deepLightOf`), so a heart or a
   * shaded side keeps the light that diffuses in from the cloud toward the sun (falling as one over the depth, as the photon count does)
   * instead of the octaves' exponential fall to black; the larger of the two is drawn, so the octaves keep the lit skin, the silver
   * lining and the glow round the sun, and with the far part more cloud toward the sun only dims a sample deep in (failure 17's cure,
   * his question 11). 1 to start (his rule: a new slider lands on, so he compares it with 7a and the build before directly); 0 today's
   * octaves, to the bit; between, the curve's light at that share. Every march program (the plain ones too, so nothing pops when the
   * light bake starts again). Shown in "The look" beside the octaves' dials; its key the march's.
   */
  deepLight: 1,
};

/** The dials' ranges (the menu's sliders and the console's clamps). */
export const CLOUD_TUNE_RANGE: Readonly<Record<keyof typeof CLOUD_TUNE, readonly [number, number]>> = {
  trace: [0.2, 1],
  rayBudget: [50_000, 4_000_000],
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
  tileShift: [0, 1],
  steadyNear: [0, 300],
  fadeElev: [0.5, 64],
  fadeBase: [250, 12_000],
  seeBand: [0, 2000],
  freshWind: [0, 1],
  freshFar: [0.02, 1],
  nearFogFresh: [0, 1],
  nearFogReach: [0, 300],
  staleCalm: [0, 0.5],
  staleWind: [0, 1],
  staleMost: [0, 1],
  turnShare: [0, 1],
  turnFull: [0.001, 0.1],
  windFull: [10, 5000],
  depthMatch: [0.005, 1],
  surfaceMatch: [0.005, 1],
  surfaceMatchM: [0, 100],
  ownSurface: [0, 1],
  nextRay: [0, 1],
  gapRays: [0, 1],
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
  longDiffuse: [0, 1],
  deckSky: [0, 1],
  deepLight: [0, 1],
};

/**
 * The march's switches' words: the light bake's (row 24a's `lightBake`, C1.4's `bakeRealClock`, C1.6's `bakeKeep`) and the history's
 * (the ghost wave's `ownSurface`, `nextRay`, the ghost dots' `gapRays`): the console takes the number or the word.
 */
export const ON_OFF = ['off', 'on'] as const;
const SWITCH_KEYS: ReadonlySet<string> = new Set(['lightBake', 'bakeRealClock', 'bakeKeep', 'ownSurface', 'nextRay', 'gapRays']);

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
 * `storm`: whether a big storm's programs leave the loading screen nothing to wait for (`GpuCloudPass.heroSettled`): made and in the picture, or none wanted on
 * this world. `stormMs`: how long the last screen that waited for them held for it, ms (nought where none did).
 */
export const CLOUD_READS: { ready: (() => Promise<void>) | null; storm: (() => boolean) | null; stormMs: number } = { ready: null, storm: null, stormMs: 0 };

/** Step 6: the cone reads a program is built with for a `lightCone` of `v`: whole, 3 to 6 (6 for anything not a number). */
export function lightReadsOf(v: number): number {
  if (!(v === v)) return LIGHT_READS_ALL;
  const n = Math.round(v);
  return n < 3 ? 3 : n > LIGHT_READS_ALL ? LIGHT_READS_ALL : n;
}

/** The loop bound the card's march is built with: the steps it walks (`CLOUD_TUNE.raisedSteps`) move under it with nothing built. */
export const CLOUD_STEPS_MOST = 256;
/**
 * The most far steps past the even part the march's loop is built for, on top of `CLOUD_STEPS_MOST` (`farSteps` moves under it
 * with nothing built): 128, the far steps from 12 km to the storm reach (at the starts all 128 go there, the last raised past 900 m
 * to reach it, `farSteps`).
 */
export const FAR_STEPS_MOST = 128;

/** The march's numbers a quality tier sets (`CLOUD_TIER_STEPS`' rows), every one a dial of `CLOUD_TUNE`. */
export const CLOUD_TIER_KEYS = ['lightExtra', 'trace', 'raisedSteps', 'raisedStepsHorizon', 'reach', 'stormReach', 'lightCone', 'marchBands', 'liveSteps'] as const;
export type CloudTierRow = Record<(typeof CLOUD_TIER_KEYS)[number], number>;

/** High's row: every dial at its start, to the bit (row 24a's bake its three live steps). */
const TIER_HIGH: CloudTierRow = { lightExtra: 0, trace: 1, raisedSteps: 256, raisedStepsHorizon: 256, reach: 50_000, stormReach: 80_000, lightCone: 6, marchBands: 1, liveSteps: 3 };

/**
 * The tiers' march (the design's 2.6, "within Volumetric"; step 6 of the shape rebuild, 4 December: "the tiers really cut cost"): Ultra
 * and High march the most steps, 256 (256 toward the horizon), Ultra with eight light steps, High with six and the far one. Medium and
 * Low, which marched as High until step 6 (so a Mac at Medium paid High's clouds), take their own numbers: a smaller trace (fewer rays, on
 * foot and in flight), fewer steps (his look of 22 December: no pulsing near clouds at either), a shorter reach (the far fade sooner,
 * storms included) and fewer light reads (the cone's, a program each: `lightReadsOf`). Under load every tier gives way down the one ladder
 * (`cloudDyn.ts`), from its own trace, never its steps or its reaches. Their pictures are his to judge beside High's
 * (`A:\swg3js\port\scratch\step6\`). Written into `CLOUD_TUNE` by `setCloudTier` when the quality tier is applied, so the dials then move
 * from the tier's start.
 */
export const CLOUD_TIER_STEPS: Record<'low' | 'medium' | 'high' | 'ultra', CloudTierRow> = {
  // (Row 24a's item 4: with the bake, Low takes one live light step and Medium two, the cone's steps each takes today below the third's
  // end, `lightPicksOf`; their strips beside High's are his to judge on the bake's page.) Each tier's trace is the display's share,
  // a sixteenth of it marched a frame.
  low: { lightExtra: 0, trace: 0.72, raisedSteps: 112, raisedStepsHorizon: 128, reach: 30_000, stormReach: 50_000, lightCone: 3, marchBands: 1, liveSteps: 1 },
  medium: { lightExtra: 0, trace: 0.84, raisedSteps: 160, raisedStepsHorizon: 192, reach: 40_000, stormReach: 64_000, lightCone: 4, marchBands: 1, liveSteps: 2 },
  high: TIER_HIGH,
  ultra: { ...TIER_HIGH, lightExtra: 1, marchBands: 4 },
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
  /** The march's own view over the picture: 0 the clouds, 1 their mean distance (white at the reach), 2 what gets through them, 3 what the high clouds' sheet hides. */
  view: 0,
};

/** The march's views by name (the console's `{ view: 'distance' }`; the map's own views are the map's maker's). */
export const MARCH_VIEWS = { off: 0, distance: 1, transmittance: 2, ice: 3 } as const;

/** Set the march's view (null or 'off' the clouds as drawn): answers what it now shows, in words. Builds nothing (a uniform). */
export function setMarchView(name: string | null): string {
  const v = name && name in MARCH_VIEWS ? MARCH_VIEWS[name as keyof typeof MARCH_VIEWS] : 0;
  CLOUD_DRAW.view = v;
  return v === 1 ? "the march's mean cloud distance over the picture (black at the lens, white at the reach)" : v === 2 ? 'what gets through the clouds over the picture (white clear, black opaque)' : v === 3 ? 'what the high ice clouds hide (black nothing, white all of it; the clouds as drawn where the sky has none)' : 'the clouds as drawn';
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
 * drawing (our sky over a planet: never on SWG's Sky row, where no pass is registered), and the camera is not in a space zone.
 * Indoors they draw, the rays stopped at the walls by the depth, and a ray that ends on a surface marked inside the building, the
 * ship's rooms or the cockpit the camera is in, within its reach, carries no cloud (the march's `inside`). Under water they draw too
 * (small fixes 2, item 4): the water writes no depth, so a ray up through the surface marches the sky it shows, and the composite
 * lays that cloud behind the water's sheet (`cloudLayIn`'s `under`); a ray that ends on the bed below the bands takes no step, and
 * the clouds' shadow, which the pass writes each frame it draws, stays on the bed and everything lit.
 */
export function cloudsWouldDraw(space: boolean, airOn: boolean): boolean {
  return cloudsMarching() && airOn && !space;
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
export function cloudsWhyNot(space: boolean, airOn: boolean): string | null {
  if (!CLOUD_DRAW.want) return "off (the menu's Clouds row under Picture, or __debug.clouds({ on: true }) for the session, turns the march on)";
  if (!CLOUD_DRAW.ready) return `waiting: ${CLOUD_DRAW.waiting}`;
  if (!stackDraws(CLOUD_FEED.stack, CLOUD_FEED.count)) return 'no layer would draw (none on, or every one clear or of no density): nothing is marched or laid on';
  if (!airOn) return "the air is not drawing (SWG's Sky row, space, or between worlds): the clouds are our sky's";
  if (space) return 'a space zone: the clouds do not run in space';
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
    // The march's switches (the light bake's and the history's), 0 or 1, or their words.
    if (SWITCH_KEYS.has(k)) {
      const at = typeof v === 'string' ? (ON_OFF as readonly string[]).indexOf(v) : typeof v === 'number' && Number.isFinite(v) ? (v > 0.5 ? 1 : 0) : -1;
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
 * pass `rayBudget` (under the fill-in one of each four by four, `quarterOf` each way; with it off, every pixel).
 */
export function traceSizeOf(cssW: number, cssH: number, out: Int32Array | number[]): void {
  DIAL_SHARE[0] = CLOUD_TUNE.trace;
  traceSizeAt(cssW, cssH, DIAL_SHARE, out);
}
const DIAL_SHARE = new Float64Array(1);

/**
 * The trace's size at a share of the display each way (`share[0]`), capped by the same ray budget: the dial's own above, or a rung of
 * the give-way's (`GpuCloudPass.sizeTrace`). The share comes in a kept list: handed bare, or read here off either record that holds one,
 * it was a number made on every frame below the ladder's top (12 bytes, `cloudMarchAlloc.test.ts`). A rung's size is left as it falls, not
 * brought to whole tiles of four: every pixel of a part-filled last tile still has its own ray once in sixteen frames
 * (`cloudSize.test.ts` part 7), and in a run of the resolve's own lines the last columns of a picture one, two or three over a whole
 * tile moved and strayed no more than those of a whole one.
 */
export function traceSizeAt(cssW: number, cssH: number, share: Float64Array, out: Int32Array | number[]): void {
  const s = share[0];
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

/** The target the march draws into under the fill-in, one texel for each four by four of a trace `n` pixels across. */
export function quarterOf(n: number): number {
  return (n + 3) >> 2;
}

/**
 * His part 8: the sixteen places of a four by four tile in the order the frames march them, the standard Bayer order (rising
 * Bayer value; rows y, columns x of the table 0 8 2 10 / 12 4 14 6 / 3 11 1 9 / 15 7 13 5), as x and y in turn. Every tile
 * marches the same place a frame, whose Bayer value over sixteen is the frame's share; each tile's rays take it turned round by the
 * tile's own sixteenths (`tileShareOf`), so with `tileShift` at nought every ray of a frame shares that one start offset.
 */
export const BAYER_ORDER: readonly number[] = [0, 0, 2, 2, 2, 0, 0, 2, 1, 1, 3, 3, 3, 1, 1, 3, 1, 0, 3, 2, 3, 0, 1, 2, 0, 1, 2, 3, 2, 1, 0, 3];

/**
 * Each place of a four by four tile's start offset share (row by row, `y * 4 + x`), the share the fill-in gives that place on the
 * frame it marches it (`bayerPlaceInto`), made from `BAYER_ORDER` itself. With the fill-in off every pixel is marched each frame
 * and takes its own place's share from this, held, so it starts where the fill-in starts it; the frame's one share would cycle every
 * ray through the sixteen values a frame there (a moving jitter with no history to gather it).
 */
export const BAYER_SHARE: readonly number[] = (() => {
  const s = new Array<number>(16).fill(0);
  for (let k = 0; k < 16; k++) s[BAYER_ORDER[k * 2 + 1] * 4 + BAYER_ORDER[k * 2]] = k / 16;
  return s;
})();

/** The frame `frame`'s place in its tile and its start offset's share, into `out` as [x, y, Bayer value / 16]. */
export function bayerPlaceInto(frame: number, out: Float64Array | number[]): void {
  const k = frame & 15;
  out[0] = BAYER_ORDER[k * 2];
  out[1] = BAYER_ORDER[k * 2 + 1];
  out[2] = k / 16;
}

/**
 * The share of its step a near sample sits at, before `startShare` sizes it (the march's `startAt`): its place's Bayer share `share`
 * (the frame's place's under the fill-in, `bayerPlaceInto`; its own place's with it off, `BAYER_SHARE`) moved on by whole sixteenths,
 * floor(16 `shift` `blue`) of them, `blue` its four by four tile's own value in the far steps' blue-noise mask (read at the tile's
 * place over the mask, held) and `shift` the dial (`tileShift`), wrapped to one. One rule for the card (`JUMP_NODE`) and the node
 * tests. Every share stays one of the sixteen Bayer shares k/16, at most 15/16, which the near cut's first part stands past
 * (`nearCutOf`), and a tile's sixteen places still take all sixteen over its sixteen frames, turned round by the tile's own count of
 * sixteenths, so neighbouring tiles stand at other shares on the same frame. The dial moves in sixteenths: under 1/16 no tile moves.
 * At `shift` nought it is `share` itself to the bit: nought times a mask value is nought, as is its floor, and a share in [0, 15/16]
 * less its floor of nought is the share.
 */
export function tileShareOf<N>(o: JumpOps<N>, share: N, blue: N, shift: N): N {
  const s = o.keep(o.add(share, o.mul(o.floor(o.mul(o.mul(shift, blue), o.k(16))), o.k(1 / 16))));
  return o.sub(s, o.floor(s));
}

/**
 * The share of its step an even sample sits into, by where the step starts (`at`, metres from the lens along the ray: the last sample
 * plus its step's rest): the start share (`share`, the march's `startAt`: `startShare` times the tile's turned share, `tileShareOf`,
 * nought with `jitter` off) times a fade by distance, nought for a step that starts within `steady` (`steadyNear` times the clouds'
 * scale, the march's t11.z), whole from twice it, straight between (`pass3-design/clouds-rebuild/OFFSET.md`, `OFFSET-AB.md`). So
 * every even sample nearer than `steady` stands at its step's start on every frame, whatever its tile and frame, and a step that
 * starts at twice `steady` or past it takes the tile's share itself, to the bit; between, the tile's share times the fade. Only the
 * sample moves inside its step: each step still starts where the last one ended and keeps its own length (the march's `rest` and
 * `len`), so the steps tile the ray and every sample's step is the stretch of ray it stands for. With `steady` at nought the share
 * itself, to the bit (a choice, no arithmetic on it). The far steps never take it (the march's lead chooses their own fraction). One
 * rule for the card (`JUMP_NODE`: the march's step and the skip's dry step, so the skip still lands where the march stands) and the
 * node tests (`JUMP_NUM`). Allocates nothing.
 */
export function steadyShareOf<N>(o: JumpOps<N>, share: N, at: N, steady: N): N {
  const fade = o.clamp01(o.div(o.sub(at, steady), o.max(steady, o.k(1e-6))));
  return o.pick(o.gt(steady, o.k(0)), share, o.mul(share, fade));
}

// (Where his march's samples stand along a ray is the card's loop with the two rules above: `cloud2016.test.ts` pins the loop's own
// text and runs its start share and its leads, section 2c.)

/**
 * His fade (past 12 km), `sinE` the sine he read (ours from `fadeSineOf`), `k` `fadeElev`: (1 - exp(-k clamp(sinE + 0.1)))^3, one
 * rule for the card (`SHAPE_NODE`) and the node tests (`SHAPE_NUM`). The composite takes the cloud's opacity times it.
 */
export function horizonFadeOf<N>(o: ShapeOps<N>, sinE: N, k: N): N {
  const f = o.sub(o.k(1), o.pow(o.k(Math.E), o.mul(o.mul(k, o.clamp01(o.add(sinE, o.k(0.1)))), o.k(-1))));
  return o.mul(f, o.mul(f, f));
}

/**
 * The sine his fade reads, worked from a cloud's distance `d` (metres, the haze's) and the height his fade was made for (`fadeBase`,
 * `base`, times the scale): base / d, d held to a metre at least. From the ground under a flat deck at `base` it is the sine of the
 * ray's elevation, his to the number; a cloud nearer than `base` reads more than one, which his fade's clamp holds whole.
 */
export function fadeSineOf<N>(o: ShapeOps<N>, base: N, d: N): N {
  return o.div(base, o.max(d, o.k(1)));
}

/**
 * The see-through wave: the share of a pixel's cloud in front of the nearest see-through thing there, the composite's split
 * (`airHazeMath.ts`' `cloudLayIn` takes it as `front`). `inv` is the thing's 1/d in kilometres (the world share's alpha: nought where
 * nothing see-through stands for the pixel or only the water, read as a thousand million metres off, past every cloud), `meanD` the
 * cloud's mean distance (metres: the trace's, each step weighed by what of it reaches the eye) and `band` the see-through band
 * (`seeBand` times the scale, metres), held to the cloud's mean distance, so its near end never stands behind the eye (with the camera
 * in a cloud or near one, a thing at the camera is wholly in front of it), and to a millimetre at least. None of the cloud where the
 * thing stands the band or more short of the mean, all of it the band or more past, straight between; exactly 0 and 1 past the band's
 * ends. One rule for the card (`SHAPE_NODE`) and the node tests (`SHAPE_NUM`).
 */
export function seeFrontOf<N>(o: ShapeOps<N>, inv: N, meanD: N, band: N): N {
  const d = o.div(o.k(1000), o.max(inv, o.k(1e-6)));
  return o.clamp01(o.add(o.div(o.sub(d, meanD), o.mul(o.k(2), o.max(o.min(band, meanD), o.k(1e-3)))), o.k(0.5)));
}

/**
 * One far step's length, one rule for the card (`JUMP_NODE`, the march's loop) and the node tests
 * (`JUMP_NUM`). `at` is where the step starts along the ray (metres), `grow`, `near` and `far` the far steps' share of their
 * distance and their shortest and longest (`t0.w`, `t14.y`, `t14.z`), `prev` the step before it (the even step for the first),
 * `growth` the most a step may grow over the one before (`stepGrowth`, `t14.w`), `end` where the ray ends (its last band's end
 * within the reach, or the scene's surface) and `left` the far steps left, this one counted.
 *   1. The share of the distance, held between the shortest and longest.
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
 * Where the near cut's first part stands within the ray's first step, a share of the step: 31/32 (`nearCutOf`, whose cut is the near
 * fog's reach where that is the longer).
 */
export const NEAR_CUT_SHARE = 31 / 32;

/**
 * The near fog's cut along a ray, metres (the clouds' rebuild, waves 6 and 6b; `pass3-design/clouds-rebuild/incloud-ghosts.md`,
 * `W6b.md`): the larger of the ray's first step and the near fog's reach (`fogReach`: `nearFogReach` times the scale, the march's
 * `t14.x`; never the ray's own reach) where the ray enters its first band within it, else the first step alone. `tEnter` is where
 * the ray enters its first band, `ds` its even step.
 *   1. The first step (wave 6): where that step starts within one even step of the lens, 31/32 of a step past the entry, else nought
 *      (no step is near). The first sample sits `startShare` (at most 1) times its share (a Bayer share k/16, at most 15/16, turned
 *      round by its tile's whole sixteenths, `tileShareOf`) of a step into its step, the second at least a whole step on, so the cut
 *      stands between them: the first sample is near and every later one past at every share, with half a sixteenth of a step to
 *      spare either way for the card's rounding.
 *   2. The near fog's reach (wave 6b): a cut tied to the step alone is as short as the step, 6 to 17 m looking up through a deck, so
 *      in fog a quarter of the rays placed their history within 60 m and the sun's lobe streaked as the camera moved. Where the reach
 *      binds, the samples within it are one or two by the ray's share at a level ray's 47 m steps (the try's cut, which his eye
 *      passed), so there the point moves a little with the share, unless the steady samples hold them (`steadyNear` at least the
 *      reach, `steadyShareOf`: then they are the same at every share); where the step is the longer, the step's rule holds at every
 *      share.
 *      A band is a layer's height range, not a cloud, so the reach takes in cloud outside fog too: under a deck's base or beside a
 *      heap in its band, cloud within the reach is left out of the point and marks the ray, on every frame where it lies a step or
 *      more inside the reach and on some frames of sixteen in the last step before it (wave 6 did so within its first step alone). A
 *      ray whose first band starts at or past the reach keeps the first step's cut alone: no cloud can stand within the reach.
 * With `fogReach` at nought the cut is wave 6's to the bit (the first step itself is handed back). One rule for the card (`JUMP_NODE`,
 * the march) and the node tests (`JUMP_NUM`).
 */
export function nearCutOf<N>(o: JumpOps<N>, tEnter: N, ds: N, fogReach: N): N {
  const step = o.keep(o.pick(o.gt(ds, tEnter), o.k(0), o.add(tEnter, o.mul(ds, o.k(NEAR_CUT_SHARE)))));
  return o.pick(o.gt(fogReach, tEnter), step, o.max(step, fogReach));
}

/**
 * The opacity a step adds to the history's point (`historyPointOf`): its own (`a`) where its sample (`tm`, metres) stands at or past
 * the near cut (`cut`, `nearCutOf`), nought nearer. A step past the cut gives `a` itself, so a ray with no cloud within the cut sums
 * the very numbers the point summed before the cut, in the same order. One rule for the card and the node tests.
 */
export function pastShareOf<N>(o: JumpOps<N>, tm: N, cut: N, a: N): N {
  return o.pick(o.gt(cut, tm), a, o.k(0));
}

/** The least opacity within the near cut that marks a ray as standing in fog (`historyPointOf`): a ten-thousandth, the diagnosis's. */
export const NEAR_FOG_MARK = 1e-4;

/**
 * The march's point for the history (the resolve reprojects each pixel by it), metres: the steps past the near cut, each distance
 * weighed by its own opacity (`pastD` the sum of distance times opacity, `pastW` of opacity, both `pastShareOf`'s), or the ray's end
 * (`endD`) where they sum under a thousandth. Signed under nought where the ray met over `NEAR_FOG_MARK` of opacity within the cut
 * (`allW` less `pastW`) and ends past it (`cut`, `nearCutOf`): the resolve reads that sign as fog round the camera, takes the point's
 * size, and leans such a pixel on this frame's rays (`nearFogShareOf`). One distance cannot place two depths: inside fog the
 * opacity-weighted mean was the fog's own few metres while the pixel's sharp outlines were far clouds' (each frame of flight copied
 * them outward a step), and where the start share is nought the first sample stands at the camera, so a whiff there put the point at
 * 0 m (the screen's middle in forward flight: the flash). A ray that ends within the cut (a body beside the camera, a slope or a wall
 * within the near fog's reach; a dashboard or a cabin's wall seen from its own eye carries no cloud at all, the march's `inside`) has
 * nothing past its fog to keep: its point is its own end, which the history follows as its surface's (`followsSurfaceOf`), and it is
 * never marked, since it ends within the cut: every step that starts in front of its surface is sampled on every frame at any share,
 * its last step cut at the surface, so it is fogged by the fog of its own metres on every frame (a mark there once came on one frame
 * in sixteen, and every such pixel pulsed). A ray with no opacity within the cut gets the number it got before (its sums are the old
 * sums, its mark 0). One rule for the card and the node tests.
 */
export function historyPointOf<N>(o: JumpOps<N>, pastD: N, pastW: N, allW: N, endD: N, cut: N): N {
  const point = o.keep(o.pick(o.gt(pastW, o.k(1e-3)), endD, o.div(pastD, o.max(pastW, o.k(1e-9)))));
  return o.pick(o.mul(o.gt(o.sub(allW, pastW), o.k(NEAR_FOG_MARK)), o.gt(endD, cut)), point, o.sub(o.k(0), point));
}

/**
 * What a ray hands on as getting through the cloud (the composite multiplies the picture behind by it): its transmittance `T` eased
 * to nothing as it reaches the march's stop, `minTransmittance` (`minT`): max(T - minT, 0) / (1 - minT), and a ray that met no cloud
 * (T one) kept whole by a choice, with no division. The march stops a ray once under `minT` gets through and handed that on, a
 * thousandth of the sun's disc (some 2,500 times the sky beside it) showed through any cloud thick enough to stop it, about twice the
 * clear sky (`pass3-design/clouds-rebuild/sun-through-cloud.md`); eased, a stopped ray hides what is behind it whole and the disc
 * fades out smoothly as a cloud's depth nears the stop's 6.9, never winking out at it. What gets through anywhere falls by at most
 * `minT / (1 - minT)` of the picture behind. One rule for the card and the node tests.
 */
export function handedOnOf<N>(o: JumpOps<N>, T: N, minT: N): N {
  const t = o.keep(o.clamp01(T));
  return o.pick(o.gt(o.k(1), t), t, o.div(o.max(o.sub(t, minT), o.k(0)), o.sub(o.k(1), minT)));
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
 * product's taps at a quarter and at the whole), and never its texture's, which the give-way's rungs draw a part of.
 */
export function traceTexelOf(st: number, size: number): number {
  return st * size - 0.5;
}

// (Every step of a ray in the even part is its in-band length over its count, the march's graph.)
