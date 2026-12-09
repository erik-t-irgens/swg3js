// The clouds' march's dials and its switch (the GPU port's pass 3, wave 1, maker V; the design's 2.2 and 2.6): pure, so the
// console, the debug menu, the world and the tests read them on either renderer without loading anything of three's WebGPU
// build. The march itself (`cloudMarch.ts`) is WebGPU's alone and reads these by reference once a frame.
//
// The switch starts OFF (the brief: `__debug.clouds({ on: true })`; the Clouds row is wave 5's). Off, nothing of the clouds
// is made or drawn and the frame is the base's: the sheets, the flare's sheets and the storm fades as they were.

import { CLOUD_LAYER_VEC4 } from './cloudLayers.ts';
import { SHAPE_NUM, type ShapeOps } from './cloudShape.ts';

/**
 * The march's numbers: `CLOUD_TUNE` (the design's "ray budget, trace, update share, steps, reach 50 km, history, resets";
 * the update share, the history and the resets are wave 2's). Each a dial with its start and reason; a frame reads them.
 */
export const CLOUD_TUNE = {
  /** The trace's share of the display each way (the design's half): 0.5, a quarter of the display's pixels marched. */
  trace: 0.5,
  /**
   * The most trace pixels (rays) a frame: 1,100,000, a 1600 by 900 display's half (360,000) three times over, so only a 4K
   * display's half (2.07 million) is held down to it, its trace shrunk evenly both ways.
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
  /** The step over the first kilometre from the lens, metres (the design's "finely stepped for the first kilometre"): 30. */
  nearStep: 30,
  nearReach: 1000,
  /** Past it, a step is this share of its distance from the lens (the screen's detail falls off as distance grows): 0.025. */
  grow: 0.025,
  /** The longest step, metres: 900 (a step past a layer's thickness would step over its clouds on most jitters). */
  farStep: 900,
  /** The march's reach, metres (the design's 50 km): past it the sky stays clear. */
  reach: 50_000,
  /** The light march's reach toward the light, metres (its six cone steps within the first 38%, the far one to the whole): 1800. */
  lightReach: 1800,
  /** A ray ends when this little of what is behind it gets through (the design's 1%). */
  minTransmittance: 0.01,
  /** Over clear map a step grows by this factor until cloud is met again (the design's "skips clear map"): 2. */
  clearGrow: 2,
  /**
   * Each step's sample jittered within its stretch by a pixel's own fraction that moves every frame, far clouds included (the
   * fill-in's history gathers it, wave 2): 1 on; 0 samples each step's middle (steady, and sliced into bands).
   */
  jitter: 1,
  /**
   * The static wave, part 1 (30 November, the owner's "the flicker/static needs to go"): the distance from the lens, metres, past
   * which a sample's jitter holds still, each trace pixel keeping its own blue-noise fraction frame after frame; nearer, the
   * fraction walks each frame by the golden ratio as before, so near cloud in flight still averages over frames. 250, Nubis
   * Cubed's (animated within 250 m, static beyond). The flicker was the jitter moved every frame: the history (0.88) averaged
   * only about three quarters of it away, and held at every distance the flicker's 99th fell from 9 to 13 levels to 0.84 to
   * 1.77 at V2, V3 and V7 (the wave's notes). Held, what a long step gets wrong is a fixed grain, not a flicker; part 2's fine
   * steps in cloud make that grain small. 0: held everywhere; 120000: walked everywhere (the march before this wave).
   */
  jitterHoldFrom: 250,
  /**
   * The static wave: how much held cloud (its mean distance past `jitterHoldFrom`, its texels on this pixel's surface) is read
   * through a cubic B-spline over 4 by 4 cells of the trace (`heldBlur`) rather than its four nearest, a share: 1. Held, a far step that hits
   * or misses an edge leaves a fixed dither of blue-noise dots (the first bench run of the wave: V2's left heap a dotted band
   * some 20 to 40 pixels wide, its grain 99th 21 against today's 6), and the fine steps inside cloud do not touch it (it is the
   * entry, hit or missed, not the cloud's inside: V2's band was the same with them on and off). Blue noise is made to be read
   * through such a low-pass as the gradient it stands for. 0: the four nearest texels as before.
   */
  heldSmooth: 1,
  /**
   * The width of that filter's cell, trace texels, 1 to 2: 2 to start, the spline over cells of two by two texels, each cell
   * read as one filtered tap at its middle (the corner its four texels share, so their mean exactly), sixteen taps; about 2.5
   * screen pixels of blur. Over the trace's own texels (1) the spline left the dots of a far edge's dither readable (it keeps a
   * fifth of a texel-sized pattern); the truth render's far edges are soft over some ten screen pixels, so two texels take
   * nothing it shows. Past 2 a tap at a cell's middle no longer stands for the whole cell. (The wave's first form placed four
   * folded taps on the cell grid but read each between texels, not cells: its kernel had gaps, and a held dither came out as a
   * regular lattice, the checker's V8.) The owner's to judge by eye.
   */
  heldBlur: 2,
  /**
   * The static wave: how wholly a pixel not marched this frame under the fill-in keeps its history where its cloud is held (past
   * `jitterHoldFrom`), a share: 1, all of it, the young mean's guess and `historyStale`'s two per cent of the neighbours' new
   * rays left out there. Held, a pixel's own ray gives the same answer every fourth frame, while its neighbours' new rays are
   * another set each frame of the four: mixed in, they laid a four-frame ripple of the held dither over the picture (the second
   * bench run: V7's sun behind thin cloud flickered 33 levels at its 99th, against 9 before this wave). At rest only: it eases
   * out as the history moves (`heldStill`), since in motion a held pixel's reprojected history is no longer its own ray's
   * answer, and kept whole and unclamped it smeared. 0: as `historyStale`.
   */
  heldStale: 1,
  /**
   * The motion, trace pixels a frame, over which `heldStale`'s whole keep eases out (none kept whole at this or more): 0.05 to
   * start. A view standing still moves none, so the ripple it cures stays cured; a ship at 250 m/s moves cloud 5 km to its side
   * about a third of a trace pixel a frame (a trace pixel some 2.6 milliradians on High). Measured (the fixer's runs, the gap
   * pass at 250 m/s, the share of pixels over 6 L* off the settled frame): today 3.5, the keep whole at every motion 3.9, the
   * keep off 2.5, eased over 0.25 pixels 3.65, over 0.05 3.38; over the history's own motion window (1 to 8 pixels) 3.9, since
   * that cloud moves under a pixel a frame. Not yet seen: a still camera under drifting cloud (a 10 m/s wind moves cloud 5 km
   * off about a hundredth of a pixel a frame, so at 0.05 some three quarters of the keep is left there; the bench holds the
   * clock, so it cannot show whether the ripple comes back). Larger keeps more of the keep in slow motion.
   */
  heldStill: 0.05,
  /** How far apart (a share of a pixel's distance) two depths still count as one surface when the trace is laid on the picture: 0.08. */
  depthMatch: 0.08,
  // ---- wave 2 (maker T): the fill-in, flight, the storm reach and the fade (the design's 2.2; the plan's ranks 3 and 5)
  /**
   * The fill-in (1): a quarter of the trace marched a frame, one pixel of each two by two, the rest reprojected from the history
   * and held to the new rays round it (Red Dead Redemption 2's way); 0 marches every trace pixel every frame, as wave 1 did (for
   * a side by side, and the bench's own "every pixel" line).
   */
  reuse: 1,
  /**
   * How much of its history a freshly marched pixel keeps, the rest its new ray, for cloud past `historyFar`: 0.88 (pass 3 W2a,
   * the open game's 0.12 floor), about sixteen of its rays (each pixel marched every fourth frame: about a second at 60 fps),
   * so the grain of the jitter through a cloud's rim is gathered where 0.8 (wave 2 to W1's, about nine rays) left the fur;
   * nearer cloud keeps `historyNear`, which moves fast on the screen.
   */
  history: 0.88,
  /**
   * How far past the spread of the new rays round a pixel its history may stand, a share of that spread each side: 0.75 (pass 3
   * W2a, the open game's pad), since a tight box pulls each pixel toward its newest noisy sample and kept the fur (0.25, wave 2
   * to W1's); the box now stops only gross ghosts, and the cuts, the same-surface rule and the motion's keep let go of the rest.
   */
  clampWiden: 0.75,
  /** The history's weight starts to fall once its point moves this many trace pixels a frame (the design's "over a trace pixel"): 1. */
  motionFrom: 1,
  /** ...and is down to `motionKeep` by this many: 8, a fast turn, where a reprojected history is blurred by its own resampling. */
  motionTo: 8,
  /** The history's weight left at `motionTo` and past it: 0.35, so a turning view keeps some of its averaging rather than its grain. */
  motionKeep: 0.35,
  /**
   * A history whose cloud distance lies past the new rays' round it by more than this share is thrown away: 1 (pass 3 W2a), so
   * it is held only where it is wildly off. The design's 0.1 (wave 2 to W1) threw the history away wherever a far heap's
   * eroded fringe was sampled, since one ray's mean cloud distance there jumps by kilometres between a hit on the fringe and a
   * pass through it to the heap behind; those pixels took each frame's raw sample, the speckle round 3's crops called fur (the
   * W2a maker's A/B at Mos Eisley's noon fur stand: the dots gone at 1, most at 0.4). The open game tests only the scene's
   * surface (`surfaceMatch`); the loose clamp and the motion's keep let go of a cloud gone from under a pixel.
   */
  distChange: 1,
  /**
   * How hard a cloud tells the edge smoothing to trust the new frame where it covers the picture (the motion buffer's reactive
   * mark, times what the cloud covers), only where the trace is marched whole with no history of its own (flight mode): 0.05,
   * which with the smoothing's own reactive share (0.8) takes its new frame from 5% to 9%, so a deck flown through follows the
   * hull within a few frames more; at 0.25 the smoothing averaged only seven frames and flight mode's grain stood out whole.
   * Under the fill-in no mark is laid (a mark there stopped the smoothing gathering what the fill-in left).
   */
  reactive: 0.05,
  /**
   * The trace's share of the display each way in flight mode, where the whole trace is marched each frame: 0.3, so a climb
   * through a deck marches about 1.4 times the fill-in's rays (0.3 squared against a quarter of 0.5 squared), the soft inside
   * of a cloud needing no finer trace and the frame keeping near the fill-in's cost.
   */
  flightTrace: 0.3,
  /**
   * How much of its history each pixel keeps in flight mode, where the whole trace is marched new each frame: 0.5, about three
   * frames, so a climb at speed lets go of where the cloud was within a few frames (no smear) while the smaller trace's grain,
   * which the edge smoothing cannot gather once a trace texel spans three screen pixels, is halved. 0 is the design's flight
   * mode with nothing reused at all.
   */
  flightHistory: 0.5,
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
  // ---- the look wave, round 1: sampling (the plan's ranks 5 and 8). Its cheap first pass (`probe`, off since it was measured
  // dearer than the full density at every step) and its curved decks (`curveRadius`, off: nothing shows within the reach) were
  // removed in the shape rebuild's step 2, with the detail noise's fade (`detailNear`, `detailFar`) and the finer detail near
  // the lens (`fineNear`), which only the older density model read.
  /**
   * The look wave, round 2's finisher: the distance, metres from the lens, past which each step's jitter is a pixel's own hashed
   * fraction rather than the interleaved gradient noise (both with the same phase moving each frame): 3000, past the close heaps
   * and the first fine steps, where steps of a hundred metres and more leave a residue the history cannot average, and the
   * interleaved noise's residue is a diagonal honeycomb on thin far cloud while the hash's is grain. 0: the hash everywhere;
   * 120000: the interleaved noise everywhere (round 2's march). The owner's to move.
   */
  jitterHashFrom: 3000,
  // ---- the colour wave (pass 3, W1 of the voxel study's corrected plan): the fine surface step (round 3's chunk B item 1)
  /**
   * The fine surface step's count: where a sample meets cloud just after an empty one at the distance step, the march steps
   * back over the stretch since that empty sample and walks it again in this many short steps, then goes on at the distance
   * step: 3, round 3's list's (the open game walks four quarter steps), so near the eye a 30 m step is walked again in 10 m
   * steps (the voxel skeptic: heaps under a kilometre kept their fur at the 30 m step). 0: off, round 3's march. The static
   * wave: with `cloudStepK` on, its fine walk takes every surface first, so this walk (and `straddle`) runs only where that is
   * off: in flight mode past `cloudStepFlight`. Left at its start for that.
   */
  surfaceSteps: 3,
  /**
   * The longest a fine surface step may be, metres: 25, under the 30 m near step everywhere and about one and a half times the
   * lit skin's depth (some 17 m at `sigma` 0.06), so a far heap's skin is met within 25 m of its edge rather than anywhere in a
   * step of 50 to 900 m. The stretch walked again is at most this times `surfaceSteps`.
   */
  surfaceStep: 25,
  /**
   * The fine surface step's reach, metres from the lens: 6000, the heaps whose fur the voxel skeptic saw thin with finer steps
   * (2 to 6 km). A cost dial as much as a look one, measured in flight first (High, one moment, on the owner's PC): inside six
   * layers at 3 km the clouds' whole cost was 1.17 to 1.21 ms with the step off, 1.45 with it to 6 km, 1.56 to 8 km and 1.67
   * to 1.74 (once 1.91) to 12 km; the open view at dusk 0.74 off, 0.93 to 6 km, 1.09 to 12 km. 6 km leaves flight half a
   * millisecond under High's 2.0.
   */
  surfaceReach: 6000,
  /**
   * How far into a cloud the fine surface step goes on in short steps once it has met it, an optical depth (at most
   * `SURFACE_INNER_MOST`, 8, steps past the walked stretch): 0 to start, the walk ending at the sample that met the cloud, as
   * round 3's list has it. Measured in flight inside six layers over Mos Eisley (High, one moment): 1.22 to 1.27 ms with the
   * step off, 1.70 at 0, 1.95 at 1 and 2.01 to 2.02 at 2 (the skin the eye's light comes from: 86 percent of it), over High's
   * 2.0; and round 3's far heaps kept their fur at 2 as at 0 (the fur there is the long steps' jitter through the eroded
   * fringe past the skin, which only finer steps everywhere took away). His to try where flight is not the question.
   */
  surfaceDepth: 0,
  /**
   * The fine surface step's reach in flight mode, metres from the lens (`surfaceReach` holds everywhere else): 0 to start,
   * off in flight. The colour wave's skeptic measured flight inside six layers over Mos Eisley (High, three held moments,
   * against 12fefcb): base 1.48 to 1.72 ms, the wave with the step off 1.63 to 1.87, with it to 6 km 1.89 to 2.32, over
   * High's 2.0 (Naboo's same view stayed under, at 1.33). In flight, the fill-in is off and every ray is marched each
   * frame, which is why the walk costs most there. W2a replaces the walk with a cheaper search for the edge, and this goes
   * back to the reach. His to raise where his card has room.
   */
  surfaceFlight: 0,
  // ---- pass 3, W2a ("no fur"): the sampling and the history over frames (the voxel study's oss-clouds.md, 1.4, 1.5 and 5)
  /**
   * The step at the lens, metres: 3, the open game's, growing by `lensGrow` a metre out until it meets `nearStep` (some 90 m
   * out at the starts), so a hull 15 m off in flight mode or a chase camera is fogged by degrees by the cloud between, where
   * the 30 m first step fogged it only through the jitter's average. 30 (the near step) is round 1 to W1's march.
   */
  lensStep: 3,
  /** ...and its growth, metres a metre out: 0.3, the open game's (20 m at some 57 m out, the near step's 30 at 90 m). */
  lensGrow: 0.3,
  /**
   * The edge search's halvings: where a sample meets cloud just after an empty one, the stretch between is halved this many
   * times with the full shape alone (no light march) to find the cloud's edge, and the skin's lit short steps start there: 4,
   * a 125 m stretch at 5 km bracketed to 8 m, under the skin's 25 m step. 0: W1's walk (the stretch's last short steps).
   */
  edgeSearch: 4,
  /**
   * The least the ray must still let through for the edge search and the skin walk to run at a surface it meets, a share: 0, at
   * every surface, as W1's walk was. A cost dial: the edge search at every surface cost 0.45 ms more than W1's walk in the fill-in
   * inside six layers at 3 km over Mos Eisley (2.25 ms), and 0.5 here saved nothing measurable there; what took it back was the
   * search left to the stretches longer than the walk reaches (1.69 to 1.86 ms against W1's 1.72 to 1.87). His to raise where a
   * sky of many heaps costs his card too much (a surface behind a mostly opaque cloud shows little).
   */
  surfaceSeen: 0,
  /**
   * The shortest distance step the edge search is for, metres: 20, since under it the lens's metre steps are already skin
   * steps (the search and the walk would be the same job done twice).
   */
  surfaceFrom: 20,
  /**
   * How much shorter the steps are in the sun's glow, a share: 0.35, the open game's (its rays within 25 degrees of the sun),
   * where a thin bright rim is the brightest thing in the frame and shows its sampling first. 0: no cut.
   */
  glowStep: 0.35,
  /** The glow's reach, degrees from the sun: 25, the open game's (full within some 5.7 degrees, the march's cosine 0.995; none past 25). */
  glowDeg: 25,
  /**
   * The rays' jitter from the 64 by 64 blue-noise mask (1) or the interleaved noise near and the hashed grain far (0, round 2 to
   * W1's), a share between: 1, the open game's, whose blue noise puts neighbouring rays' fractions far apart so the history
   * averages the grain away within a few frames (the measured grain at rest and in flight: README).
   */
  blueNoise: 1,
  /**
   * The share of each ray's jitter laid once at its start (and at each band it enters) rather than within every step: 0, each
   * step's sample still jittered within its own stretch (wave 1's lesson: one start jitter alone sliced an opaque tower into
   * discs a step apart, and flight mode keeps three frames of history to average them); 1 the open game's ray-start offset.
   */
  jitterStart: 0,
  // (W2a's far rim widened by the step, `rimStep`, `rimReach`, `rimFrom`, `rimSpan` and `rimErode`, was the older density
  // model's alone: the profile floors its noise's level by the step instead, `PROFILE_LOOK.stepMip`. Removed in step 2.)
  /**
   * How much of its history a freshly marched pixel keeps for cloud nearer than `historyNear`'s reach: 0.6 (the open game's 0.4
   * floor), since a near cloud moves fast across the screen and its fresh samples must come in sooner.
   */
  historyNear: 0.6,
  /** The cloud distance, metres, within which `historyNear` holds whole: 1500 (the open game's 1.5 km)... */
  historyNearTo: 1500,
  /** ...and past which `history` holds: 7000 (its 7 km). */
  historyFar: 7000,
  /**
   * How much of its history a pixel not marched this frame keeps under the fill-in (the rest the new rays round it): 0.98, the
   * open game's (its 0.02 floor), so the three pixels of a two by two not marched take a little of their neighbours' new rays
   * each frame; 1 keeps the history whole, as wave 2 to W1 did.
   */
  historyStale: 0.98,
  /**
   * The history fetched by Catmull-Rom (five bilinear taps) rather than bilinear, a share: 1, the open game's, since a bilinear
   * fetch blurs the reprojected history a little more every frame (its own post-mortem: most of why close clouds looked out of
   * focus). 0: bilinear, as wave 2 to W1.
   */
  historySharp: 1,
  /**
   * Pass 3, W2a's fixer: the Catmull-Rom fetch held to the range of the four texels the bilinear reads, a share: 1, so its
   * lobes never overshoot them. Resampled again every frame in motion, the overshoot sharpened the jitter's grain back up: in
   * the gap at 4.1 km over Mos Eisley at 250 m/s the moving frames' grain was 0.66 to 0.70 against 0.51 to 0.53 still (the
   * bilinear's 0.50 to 0.51), and held it is 0.53 to 0.54. The loose clamp, the stale keep, the young mean and the motion
   * falloff each moved it by 0.01 or less. 0: the cubic as the wave drew it.
   */
  sharpRing: 1,
  /**
   * ...and the history's motion, trace pixels a frame, by which the sharp fetch has given way to the bilinear: 1, so a cloud
   * drifting in the wind at rest keeps most of its focus (a heap 300 m off in a 10 m/s wind moves some 0.4 of a pixel a
   * frame) while fast flight past heaps reads as the bilinear (held and faded, the gap pass's moving grain 0.53 against
   * 0.51 to 0.53 still; at 0.3, 0.51 to 0.52, the focus of a close drifting cloud given up for 0.01). 0: never faded.
   */
  sharpMove: 1,
  /**
   * The clamp's widening in motion, a share of the new rays' box, eased in from `clampWiden` over the keep's own motion window
   * (`motionFrom` to `motionTo`): 0.75, `clampWiden`'s own, since the gap pass's moving grain did not move with the clamp
   * (0.25 read as 0.75 did). His to tighten if a fast pass ever trails.
   */
  clampMove: 0.75,
  /**
   * The same-surface rule (1 on): where the reprojected history stopped at another surface (a roof's edge, a hull, the sky
   * beside them under the edge smoothing's sub-pixel jitter), the nearest of the four history texels round it that stopped at
   * this pixel's surface is taken rather than the history thrown away (the open game's: its horizon flicker fell 6 to 8 times).
   */
  sameSurface: 1,
  /**
   * The young history's mean: a pixel with few frames behind it averages them evenly (a new ray counts one, a neighbour's guess
   * a quarter) until it holds this many, after which the keeps above take over: 16, the open game's, so sky uncovered by a hull,
   * a cut and a turn no longer stay noisy for a second. 0: off (the keeps from the first frame).
   */
  youngMost: 16,
  /**
   * Two ray ends (the scene's surface under a pixel: a roof, a hull, the reach for the sky) count as one surface within this
   * share of the pixel's own: 0.12, the open game's (`SURFACE_REL`), beside `surfaceMatchM`; a history whose ray ended
   * elsewhere is dropped (or, by `sameSurface`, a neighbour's taken). Wave 2 to W1 tested it at `distChange` (0.1).
   */
  surfaceMatch: 0.12,
  /** ...plus this many metres: 4, the open game's (`SURFACE_ABS_KM`). */
  surfaceMatchM: 4,
  /** A cut (the history reset) where the camera moved more than this many metres in a frame: 400 (the open game's; Mach 2 at one frame a second). */
  cutMove: 400,
  /** ...or turned more than this many degrees in a frame: 25 (its own; 750 degrees a second at 30 fps). 180: never. */
  cutTurn: 25,
  /** ...or zoomed by more than this ratio in a frame: 1.33 (its own). */
  cutZoom: 1.33,
  // ---- pass 3, W2b: the bands go (W2c's item 1, built here). The shape study measured the cause: a camera under a layer starts
  // every ray at the layer's base plane and steps a share of the distance, grown over clear map, so step k of every ray in a row
  // ends at nearly the same height and the march's samples are shared horizontal slabs. A slab straddling a heap's surface was
  // drawn by one jittered sample (a linear ramp of its in-cloud share ending in a seam), and the sky light above it was read at
  // the step's unjittered middle (a staircase on the same planes that no history averages). Past W1's walk (6 km) nothing
  // re-walked such a step, so the left heap and the far row of V2 and V7's towers were stacks of saucers. The column above a
  // sample (the sky's light it takes away, and the rain belly) is read at the sample's own jittered height: at the step's
  // unjittered middle (round 2 to W2a's) it was constant within a slab and jumped at each of the shared planes, the staircase the
  // study measured (V2's seams at rows 337, 357 and 377 against 337, 359 and 375 predicted). Its switch (`skyAtSample`, its other
  // side never used) was removed in step 2.
  /**
   * How far from the lens, metres, W2a's edge search runs (with the full shape alone, no light march) where a sample first meets
   * cloud after an empty one: 50,000, the march's own reach (the brief's start), so no far heap keeps a slab. W1's lit skin walk
   * stays within `surfaceReach`; past it the edge found serves `straddle`. Its cost is four density reads a far heap entry
   * (`edgeSearch`), none where nothing is entered or the step is thin. Part A measured +0.5 ms at the open view at dusk on its
   * own march (1.13 to 1.67 to 1.71); with the wave's layout and the W2b fix 2's growth over the tops it is about 0.20 ms there
   * and 0.02 on the street (High, the same page with `straddle` 0 against 1: 1.05 to 1.06 against 1.25 to 1.26 ms; in flight,
   * where the search runs only on grown steps, `growSearch`, 0.21 to 0.24; `A:\swg3js\port\shots\w2b-fix2\cost-straddle0`).
   * His to lower: the saucers the study blamed on the slabs were the layout's (`docs/lessons/volumetrics.md`), and the
   * straddle's pixels stand within a capture's noise of the old march's at V2 and V4.
   */
  searchReach: 50_000,
  /**
   * The same reach in flight mode, metres (where every ray is marched each frame and the walk is off, `surfaceFlight` 0): 0, off
   * in flight, as the walk is. The brief's start was `searchReach`'s, lowered only if flight went over; it did. High inside six
   * layers at 3 km over Mos Eisley at the three held moments (base 1.65 to 1.84 ms): 2.13 to 2.37 at 50 km, 1.94 to 2.19 at
   * 10 km (most entries in flight are within a few km, so no reach both helps and fits). Off, part A's first code shape still
   * cost flight 0.06 to 0.10 ms net of a base-against-base control with nothing new running (its checker's runs: 2.00 to 2.05
   * at 1,795,988,000), so part C moved the straddle's own search into the lit branch and kept the colour wave's chain as it was
   * (`cloudMarch.ts`; the flight numbers now are part C's notes'). His to raise where his card has room.
   */
  searchFlight: 0,
  /**
   * Past the walk's reach (and wherever the walk is off), the step that straddles a cloud's surface takes its one lit sample in
   * the stretch that is cloud alone, from the edge the search found to the step's end, and that stretch is its length (1); the
   * sample is the step's own, which always lies in that stretch. The ray then meets the surface where the surface is, whatever
   * the jitter: a sample landing short of the edge leaves its step empty and the next step's sample takes the stretch from the
   * edge on, so both draws hold the same cloud. 0: today's one sample anywhere in the step with the whole step's length (its
   * mean over frames a ramp of the in-cloud share), and no search past `surfaceReach`.
   */
  straddle: 1,
  /**
   * The step's optical depth (its sample's extinction times its length) by which the straddle is whole, eased in from nought
   * (a smoothstep): 2, a step that lets 14% through. The ramp the straddle cures is an opaque step's (one sample's mean opacity
   * is the in-cloud share where the truth is whole within metres); over a thin step the one sample is already right on
   * average (it hits a wisp as often as the wisp is long), while the stretch from an edge to the step's end would halve a wisp
   * thinner than a step. Measured with it whole at every depth: his 1154 dusk cirrus lost 2.1% of its cloud share (21.13 to
   * 20.69% of the crop, the checker's run; the builder's 21.05 to 20.61) and 1145 0.8% (51.94 to 51.51%). Where the share is
   * under a hundredth (`STRADDLE_FROM`, a cost cut-off and not a look, so no dial) no search is run.
   */
  straddleDepth: 2,
  /**
   * The most the clear map's growth multiplies a step (times `clearGrow` an empty sample, never past `farStep`): 8, the march's
   * constant since wave 1, exposed and left where it was. Lower it only if the bands survive the sky's read at each sample's height and `straddle`: a
   * smaller most means more steps over clear map before the reach (a dearer open view) and a shorter stretch for the edge
   * search to bracket. 1: no growth.
   */
  growMost: 8,
  /**
   * Pass 3, W2b fix 2 (the realism checker's defect 1): how much the air over a heap's own top or under its own base counts as
   * clear for the step's growth (`clearGrow`, `growMost`): 1, wholly, as over clear map, since the shape there is nought whatever
   * the map's cover. Part B's heaps stand 18 to 40% of a band as tall as the deck's tallest type (a cumulus deck holding
   * nimbostratus or towers is 3 to 9 km thick), so with the growth over clear map alone a ray walked that empty air at the
   * distance's own step: from 3 km over Naboo at level 2 (its low deck closed, 0.88 cover round the camera by the twin) the
   * steps ran out before the tops and the deck vanished, all but the towers that rose to the camera (the checker's slabs); in
   * flight inside six layers over Mos Eisley the rays also ran out before the altocumulus deck above (V6). With it, High reads
   * 1.24, 1.41 and 1.34 ms at the three held flight moments against 1.66, 1.73 and 1.90 at 0, and the open view at dusk 1.27
   * against 1.35 (the same page, `A:\swg3js\port\shots\w2b-fix2\cost-grow0`); V6's ghost share rose 0.13 to 1.40% because the
   * deck above is drawn now. The test is the cover's alone, so only 0 and 1 mean anything. 0 is the growth over clear map
   * alone, as before.
   */
  growOverTops: 1,
  /**
   * Pass 3, W2b fix 2: whether a step grown over clear air (`clearGrow` to `growMost`, over clear map or a heap's top) that meets
   * cloud has its edge searched and is lit in its cloud stretch alone (the straddle's search, `edgeSearch` halvings) wherever
   * `searchReach` is past, flight mode's `searchFlight` 0 included: 1. Flight walks no surface and searched no edge, so a grown
   * step's one sample in cloud stood for the whole grown step (V6's flight pass, its ghost share 1.64 against 1.40 with it).
   * Only grown entries pay it, four reads each: 0.20 to 0.23 ms in flight inside six layers, nothing on foot, where the search
   * already ran (`A:\swg3js\port\shots\w2b-fix2\cost2`); the growth over the tops saves flight 0.32 to 0.56 ms. 0: the search
   * within its reach alone, as before.
   */
  growSearch: 1,
  // ---- the static wave, part 2 (30 November): fine steps inside cloud, big strides over empty air. What a held jitter leaves
  // is a fixed dither at cloud edges from one sample per 40 to 900 m step (hit or miss at an edge, and a lit sample anywhere
  // in the step's depth); erosion, the noise's scale, the rim widening, the edge search and the trace's size did not change it,
  // only shorter steps did. So the step is short where there is cloud and long where there is none.
  /**
   * The step inside cloud, as this times the root of its distance (metres, from the edge the entry search found, while the
   * samples hold cloud): 0.25, so 20 m (`cloudStepMin`) out to 6.4 km, 25 m at 10 km, 50 m at 40 km, never longer than the
   * distance step. Nubis Cubed steps 0.08 times the root (8 m at 10 km), their 2022 sky about 40 m at 10 km; the render of
   * 30 to 60 m steps everywhere had no flicker or dither (0.77 levels). An opaque heap ends a ray within some 100 m of its
   * edge, so the fine steps cost a few lit samples a heap. 0: off, the distance step everywhere (the march before this wave).
   */
  cloudStepK: 0.25,
  /**
   * ...never shorter than this many metres: 20, about the lit skin's depth (some 17 to 25 m), so a near heap is not walked in
   * metre steps: within some 1.6 km, where the distance step is the near step's 30 m or under, the fine walk then runs only
   * where it is much shorter. Measured against 10 (the wave's cost runs): the open view at dusk 2.00 against 1.90 ms (its
   * stratus 400 m overhead walked in 10 m steps), V2, V3 and V7's flicker and grain the same.
   */
  cloudStepMin: 20,
  /**
   * Empty samples past a cloud's edge, in a row, after which the fine steps give way to the distance step again: 3, so a hole
   * in a heap or a gap between two lobes keeps the fine step, while the clear air beyond a heap goes back to long strides.
   */
  cloudStepEmpty: 3,
  /**
   * The optical depth a fine step should hold, under which it lengthens toward the distance step (a thin cloud, a cirrus or a
   * thin deck, whose one sample a long step is already right on average and whose fine steps would be many): 0.5, so a step
   * through a heap's skin (0.04 a metre and more) stays fine while one through a thin deck grows to hold half an optical
   * depth. A cost dial first, measured (High, the wave's cost runs): with 0 the fine steps walked the thin decks whole, 3.7 ms
   * at the open view at dusk and 4.4 to 5.2 in flight inside six layers; at 0.25 1.87 and 2.24 to 2.61; at 0.5 (with
   * `cloudStepDepth` 2) 1.54 and 1.91 to 2.30; at 1 no cheaper. 0: the fine step whatever the cloud's thickness.
   */
  cloudStepTau: 0.5,
  /**
   * The optical depth the fine steps walk into a cloud from its edge before the distance step takes over again: 2, where 86
   * percent of the light the eye gets from it has been gathered (the lit skin; the colour wave's `surfaceDepth` measured the
   * same skin); past it a heap's heart or a thick deck is walked at the distance step. A cost dial with `cloudStepTau`: with no
   * end and no lengthening, the first cost run of the wave went from 1.3 to 4.6 to 5.3 ms in flight inside six layers.
   */
  cloudStepDepth: 2,
  /**
   * How near a cloud's cut an empty sample counts as near, in widths of the cut's band (the margin the shape finds before its
   * erosion): 1. An empty sample at the distance step that near a cloud steps back to the last empty sample and walks that
   * stretch again in approach steps, so a far edge that one long step would graze is met within an approach step: the dotted
   * dither the held jitter left at V2's left heap and V7's far deck was that graze, hit or missed by one long step per pixel
   * (the fine steps inside cloud and every smoothing left it standing). A cost dial with `cloudApproach`. 0: off.
   */
  cloudNear: 1,
  /** The approach step near a cloud, in fine steps (`cloudStepK`), never past the distance step: 2. */
  cloudApproach: 2,
  /**
   * The most steps the fine walk and the approach together add to one ray (its entries, every sample within the walk, each
   * approach started): 24 to start, a cost dial. Unbounded, a ray skimming a deck within a band's width of its cut walked it
   * whole in approach and fine steps, every one added to the ray's own budget, up to the march's 256: the open view at dusk
   * under six layers cost 3.37 ms on High against 1.55 with the approach off (the wave's checker). Once spent, no walk or
   * approach starts on that ray and one under way ends at its next sample: its later clouds are met at the distance step, as
   * before the wave. Measured with `cloudApproachEase` 1 (the fixer's runs, mean |dL*| against the render of 60 m steps): 24,
   * the open view at dusk 1.87 ms, V2 1.35, V3 2.09, V7 0.60; 32, 1.97 ms (at High's 2.0), V2 1.08, V3 1.92, V7 0.50; 48,
   * 2.12 ms (over), V2 0.95, V3 1.47, V7 0.43. More is nearer the truth at V2 and V3 and dearer under decks. A bound that
   * counted only the empty samples let the walk be entered again at every hole of a deck past it, each entry searched afresh:
   * the street cost 1.15 ms. 0: neither runs; 256: unbounded.
   */
  cloudApproachMost: 24,
  /**
   * How far the approach step eases toward the distance step in the near band's outer part, a share: 1 to start. The step is
   * the approach step at a cloud's cut and lengthens by the square of how far the last empty sample stood across the near band
   * (`cloudNear` widths), to the distance step at its outer edge, so a ray crosses the band's outer part in few steps and meets
   * the cut in short ones (a step as long as the cut is far, as an empty-space skip). Measured at a bound of 24 (the fixer's
   * runs): at 1 the open view at dusk 1.87 ms against 1.97 at 0, the street 0.52 against 0.61, and the look nearer the render
   * of 60 m steps at V2 (1.35 against 1.56) and V3 (2.09 against 2.28), V7 alike (0.60 against 0.56). 0: the approach step
   * all through the band, as the wave was built.
   */
  cloudApproachEase: 1,
  /**
   * The distance from the lens, metres, from which the approach runs: 0, everywhere. Measured at 2000 (the wave's runs 22 and
   * 23): the open view at dusk cost the same (its cost is the far decks', not the stratus overhead) and V2's grain rose from 4.8
   * to 8.4 (its heaps within 2 km dithered again). A cost dial for him to try on other skies.
   */
  cloudNearFrom: 0,
  /**
   * The fine walk's (and the approach's) reach in flight mode, metres from the lens: 0 to start, off in flight, where every
   * trace pixel is marched each frame and the fill-in's averaging is off (flight inside six layers at 3 km went from 1.3 ms
   * to 2.05 to 2.46 with it at every distance, over High's 2.0). On foot it runs at every distance.
   */
  cloudStepFlight: 0,
  // ---- the static wave, part 4: paying for it. Its far fill-in (`farFill`: a far tile marched one frame in four, each pixel
  // once in sixteen) shipped off, since its far heaps settled in single steps of up to 45 levels within the bench's captures
  // (V4 6 to 8 at the 99th against 0.7 to 0.9 off), a cause not found; it was removed in step 2.
  /**
   * On foot, the longest a step grows to over clear map and over a heap's top (`clearGrow`, `growMost`), metres: 150. The map's
   * cover is read at the sample alone, so a stride over clear map can step over a heap narrower than itself; with the jitter
   * held that hit or miss is fixed per pixel, a heap's body holed right through with dark dots that never move. Measured by the
   * wave's second check (dial A/B on the same tree, grain 99th at V4 / rain-clear): 900 (the strides before this wave) left
   * 9.6 / 9.3 against today's 7.9 / 8.0 and holed rain-clear's small heaps overhead; 150 gave 8.6 / 5.9 with the heaps solid
   * as in the render of 60 m steps (its own grain 6.5 at rain-clear), the street 0.53 to 0.55 ms and the open view at dusk
   * 1.89 to 1.80 (cheaper: fewer approaches started). Neither the fine walk, the approach, the thin step's lengthening nor the
   * mips moved it. The wave first started this at 2000: V4's far tufts a sprayed dot dither (13.5). Longer is cheaper over
   * open sky and loses small heaps; a render with steps capped at 60 m everywhere needs this at 60 too, or its strides outrun
   * its steps. Flight mode has its own (`clearMostFlight`).
   */
  clearMost: 150,
  /**
   * The same in flight mode, metres: 150, the owner's pick (1 December 2026) once the flight stride was measured with both density
   * models (dials only, the bench's four heap types alone, V5 and the Tatooine flight strip; `A:\swg3js\port\scratch\flight-stride\`).
   * The static wave had left it at 900, the strides before that wave, for cost; with the jitter held, 900 steps over part of a
   * near heap at the same pixels every frame, so a heap close by in flight is covered in frozen dots (the profile's cumulus
   * flight still 9.33 L* from its fine-stepped render, today's model dotted the same way). Flight cost on High at the three
   * flight moments, today's model then the profile: 900 1.41-1.57 / 1.35-1.43 ms; 150 2.01-2.14 / 1.80-1.93, the nearest heap
   * clean and soft with faint dots left in the heaps behind it (cumulus 2.83 L*, altocumulus 2.86 to 1.34, stratocumulus 2.92
   * to 0.66); the fine walk and approach in flight to 3 km (`cloudStepFlight` 3000) as dear (1.89-2.20) and clearing only the
   * nearest heap; 60 nearest the fine render close by but losing every cloud overhead in the high flight strip (its share 13%
   * to none, both models; why was not taken apart, likely the ray's step budget spent before the layer). At 2000 the strip's horizon heaps broke into dots
   * (cloud pixels 3,902 against 6,460 at 900). Today's model sits about 0.1 ms over High's 2.0 in flight at 150; his choice.
   */
  clearMostFlight: 150,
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
   * you fly or get out?"): how the march spends its rays while the clouds' own flight mode is off (`CLOUD_FLIGHT.on`: on foot, a ship
   * under every band, the lab's ground views), one of three (`MARCH_WAYS`): 0 today's budget (`steps`, `stepsHorizon`, the march exactly
   * as before the jump), 1 the skip (today's budget, crossing the air the map proves empty with no step spent: the empty-air jump of
   * 3 December, `cloudJump.ts`), 2 the raised budget (`raisedSteps`, `raisedStepsHorizon`, with no skip). 2 to start, his "more steps on
   * ground": the jump's check (4 December, both orders, against the build before it) found the raised budget the cheaper of the two on
   * the ground for the same picture everywhere (the street +0.01 ms against the skip's +0.11, the open view at dusk +0.48 against +0.76,
   * Kashyyyk's storms 45 and 65 km off from 4 km +0.23 and +0.26 against +0.89 and +0.84, both drawing them to their tops), and with no
   * skip the march draws the build before the jump's own program. Either flips at the very frame flight mode changes (`writeWayInto`).
   */
  footWay: 2,
  /**
   * The same in flight mode (a ship flown or boarded, the camera inside a drawn band): 1, the skip, to start (his answer of 4 December).
   * The three are here so he can compare them in play; the check found the skip the cheaper in flight (+0.30 to +0.43 ms against the
   * raised budget's +1.06 to +1.18) but drawing only part of what the raised budget draws, or none of it: flying at 3 km over Dantooine
   * the budget leaves 37% of the frame undrawn and the skip recovers none, every cell there holding cover. Which stays is his to decide,
   * once he and a Mac bench have compared.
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
  nearStep: [2, 400],
  nearReach: [0, 8000],
  grow: [0.002, 0.2],
  farStep: [50, 5000],
  reach: [2000, 120_000],
  lightReach: [100, 8000],
  minTransmittance: [0.0005, 0.2],
  clearGrow: [1, 8],
  jitter: [0, 1],
  jitterHoldFrom: [0, 120_000],
  heldSmooth: [0, 1],
  heldBlur: [1, 2],
  heldStale: [0, 1],
  heldStill: [0.01, 8],
  depthMatch: [0.005, 1],
  stepsHorizon: [8, 256],
  lightExtra: [0, 1],
  reuse: [0, 1],
  history: [0, 0.97],
  clampWiden: [0, 2],
  motionFrom: [0, 16],
  motionTo: [0.5, 64],
  motionKeep: [0, 1],
  distChange: [0.01, 1],
  reactive: [0, 1],
  flightTrace: [0.15, 1],
  flightHistory: [0, 0.97],
  flightNear: [0, 3000],
  flightClimb: [0, 400],
  flightHold: [0, 10],
  // (The empty-air jump's far-clouds measure, 3 December: to 150 km, where past the far ring's 128 km along an axis nothing is laid.)
  stormReach: [2000, 150_000],
  towerReach: [0, 1],
  fade: [0, 0.9],
  jitterHashFrom: [0, 120_000],
  surfaceSteps: [0, 8],
  surfaceStep: [1, 400],
  surfaceReach: [0, 120_000],
  surfaceDepth: [0, 8],
  surfaceFlight: [0, 120_000],
  lensStep: [0.5, 400],
  lensGrow: [0, 2],
  edgeSearch: [0, 6],
  surfaceFrom: [0, 400],
  surfaceSeen: [0, 1],
  glowStep: [0, 0.8],
  glowDeg: [1, 60],
  blueNoise: [0, 1],
  jitterStart: [0, 1],
  historyNear: [0, 0.97],
  historyNearTo: [0, 50_000],
  historyFar: [0, 120_000],
  historyStale: [0, 1],
  historySharp: [0, 1],
  sharpRing: [0, 1],
  sharpMove: [0, 16],
  clampMove: [0, 2],
  sameSurface: [0, 1],
  youngMost: [0, 64],
  surfaceMatch: [0.005, 1],
  surfaceMatchM: [0, 100],
  cutMove: [1, 1_000_000],
  cutTurn: [1, 180],
  cutZoom: [1.01, 10],
  searchReach: [0, 120_000],
  searchFlight: [0, 120_000],
  straddle: [0, 1],
  straddleDepth: [0.01, 20],
  growMost: [1, 32],
  growOverTops: [0, 1],
  growSearch: [0, 1],
  cloudStepK: [0, 4],
  cloudStepMin: [0.5, 400],
  cloudStepEmpty: [1, 16],
  cloudStepTau: [0, 4],
  cloudStepDepth: [0.1, 20],
  cloudNear: [0, 8],
  cloudApproach: [1, 16],
  cloudApproachMost: [0, 256],
  cloudApproachEase: [0, 1],
  cloudNearFrom: [0, 120_000],
  cloudStepFlight: [0, 120_000],
  clearMost: [50, 20_000],
  clearMostFlight: [50, 20_000],
  noiseMip: [-8, 4],
  lightMip: [-8, 4],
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
 * number or the words; the menu's and the lab's buttons show the words.
 */
export const MARCH_WAYS = ["today's budget", 'the skip', 'the raised budget'] as const;
/** The way that skips empty air (`MARCH_WAYS`' index). */
export const WAY_SKIP = 1;
/** The way that raises the budget. */
export const WAY_RAISED = 2;
const WAY_KEYS: ReadonlySet<string> = new Set(['footWay', 'flightWay']);

/**
 * Whether the map gathers what the empty-air jump reads (its slots and its bound, `cloudMapGpu.ts`' `compute`): wherever a way could take
 * the skip now, so the march finds the bound ready the frame its flight mode flips. On foot that is "the skip" chosen for foot; in flight
 * mode for flight, which needs a ship flown or boarded (`CLOUD_FLIGHT.ship`, the lab's "game, in a ship" too), so with no ship nothing is
 * gathered and the map's computes are the build before the jump's. A ship boarded is long before its camera stands in a band: the first
 * dispatch that gathers writes the rings whole and the slots are valid from the next frame.
 */
export function jumpGathers(): boolean {
  const T = CLOUD_TUNE;
  if (T.footWay > WAY_SKIP - 0.5 && T.footWay < WAY_SKIP + 0.5) return true;
  return T.flightWay > WAY_SKIP - 0.5 && T.flightWay < WAY_SKIP + 0.5 && CLOUD_FLIGHT.ship;
}

/** The loop bound the card's march is built with: `CLOUD_TUNE.steps` moves under it with nothing built. */
export const CLOUD_STEPS_MOST = 256;

/** The march's numbers a quality tier sets (`CLOUD_TIER_STEPS`' rows), every one a dial of `CLOUD_TUNE`. */
export const CLOUD_TIER_KEYS = ['steps', 'stepsHorizon', 'lightExtra', 'trace', 'flightTrace', 'raisedSteps', 'raisedStepsHorizon', 'reach', 'stormReach', 'lightCone', 'marchBands', 'liveSteps'] as const;
export type CloudTierRow = Record<(typeof CLOUD_TIER_KEYS)[number], number>;

/** High's row: every dial at its start (today's march, to the bit; row 24a's bake its three live steps). */
const TIER_HIGH: CloudTierRow = { steps: 64, stepsHorizon: 128, lightExtra: 0, trace: 0.5, flightTrace: 0.3, raisedSteps: 256, raisedStepsHorizon: 256, reach: 50_000, stormReach: 80_000, lightCone: 6, marchBands: 1, liveSteps: 3 };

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
  low: { steps: 40, stepsHorizon: 80, lightExtra: 0, trace: 0.36, flightTrace: 0.22, raisedSteps: 112, raisedStepsHorizon: 128, reach: 30_000, stormReach: 50_000, lightCone: 3, marchBands: 1, liveSteps: 1 },
  medium: { steps: 48, stepsHorizon: 96, lightExtra: 0, trace: 0.42, flightTrace: 0.26, raisedSteps: 160, raisedStepsHorizon: 192, reach: 40_000, stormReach: 64_000, lightCone: 4, marchBands: 1, liveSteps: 2 },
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
 * The trace's size for a display of `cssW` by `cssH` CSS pixels (the design: "half the display's width and height, capped by a
 * ray budget, so neither a Retina pixel ratio nor Ultra's render scale multiplies it"), into `out` as [width, height].
 */
export function traceSizeOf(cssW: number, cssH: number, out: Int32Array | number[]): void {
  traceSizeAt(cssW, cssH, CLOUD_TUNE.trace, out);
}

/** The trace's size at a share `s` of the display each way (flight mode's smaller trace), capped by the same ray budget. */
export function traceSizeAt(cssW: number, cssH: number, s: number, out: Int32Array | number[]): void {
  let w = Math.max(1, Math.ceil(cssW * s));
  let h = Math.max(1, Math.ceil(cssH * s));
  const budget = CLOUD_TUNE.rayBudget;
  if (w * h > budget) {
    const k = Math.sqrt(budget / (w * h));
    w = Math.max(1, Math.floor(w * k));
    h = Math.max(1, Math.floor(h * k));
  }
  out[0] = w;
  out[1] = h;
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

/**
 * The march's step at a distance `t` (metres) from the lens (the card's rule, written once here for the node tests): the near
 * step over the first kilometre, past it the distance's share, never past the longest.
 */
export function stepAt(t: number): number {
  const T = CLOUD_TUNE;
  // Pass 3, W2a: the lens's metre steps under the near step, within the near reach (the sun's glow is the graph's alone: it
  // needs the ray's way). A `lensStep` at or past `nearStep` is the near step as before.
  if (t < T.nearReach) {
    const lens = T.lensStep + T.lensGrow * t;
    return lens < T.nearStep ? lens : T.nearStep;
  }
  const g = t * T.grow;
  return g < T.nearStep ? T.nearStep : g > T.farStep ? T.farStep : g;
}

/**
 * The static wave, part 2: the step inside cloud at `t` metres (the card's rule, `cloudMarch.ts`' `cloudStepOf`, run over
 * numbers): `cloudStepK` times the root of the distance, never under `cloudStepMin`, never over the distance step; with the dial
 * at 0, the distance step (no fine walk). The sun's glow is the graph's alone (it needs the ray's way).
 */
export function cloudStepAt(t: number): number {
  const T = CLOUD_TUNE;
  const d = stepAt(t);
  if (!(T.cloudStepK > 0)) return d;
  return cloudStepOf(SHAPE_NUM, t, d, T.cloudStepK, T.cloudStepMin);
}

/**
 * The static wave, part 2: the fine step inside cloud at `t` metres from the lens, one rule for the card (`SHAPE_NODE`) and the
 * node tests (`SHAPE_NUM`): `k` times the root of the distance, never under `least`, never over the distance step `d` there.
 */
export function cloudStepOf<N>(o: ShapeOps<N>, t: N, d: N, k: N, least: N): N {
  return o.min(o.max(o.mul(k, o.pow(o.max(t, o.k(0)), o.k(0.5))), least), d);
}

/**
 * The static wave, part 2: the stride over clear map from a distance step `d` grown by `grow`, one rule for the card
 * (`SHAPE_NODE`) and the node tests (`SHAPE_NUM`): never past `most` (`clearMost`), never under the distance step itself.
 */
export function clearStrideOf<N>(o: ShapeOps<N>, d: N, grow: N, most: N): N {
  return o.min(o.mul(d, grow), o.max(most, d));
}

/** ...over numbers at `t` metres (no sun's glow, which is the card's alone). */
export function clearStrideAt(t: number, grow: number): number {
  return clearStrideOf(SHAPE_NUM, stepAt(t), grow, CLOUD_TUNE.clearMost);
}
