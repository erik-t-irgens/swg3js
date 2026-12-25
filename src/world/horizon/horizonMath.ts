// The far ground's arithmetic (the horizon pass, DESIGN.md §2.4, §2.6): the knobs, the reach rules, the mirrors of the
// ring program's morph, edge level, drop and reach clamp (each the very formula `horizonRings.ts`'s GLSL runs, which
// `horizonShaders.test.ts` holds to these), the hole's byte grid of standing chunks, the leaves' min/max pyramid, and the
// CDLOD selection: a quadtree over the bake's extent, every node one instance of one 8 by 8 patch, culled whole against
// the camera's frustum and split by range, by meeting the hole's square and by the edge's level, from kept stacks into
// two kept instance arrays, allocating nothing a frame.
//
// Pure: three's maths alone (a frustum and a box), so node runs it.
import * as THREE from 'three';
import { SHAPE_BLOCK, SHAPE_SIDE, shapeReachMostOf } from './shapeWindow.ts';
import { SKY_SHARE as FLARE_SKY_SHARE } from '../../core/fx/flareMath.ts';
import { START_TIER, startRowsOf, tierStart } from '../../ui/qualityTiers.ts';
import { QualityStarts } from '../../ui/qualityStarts.ts';

export type HorizonGround = 'tiles' | 'both' | 'rings';

/** A shape window block's width in metres at its 2 m step (`shapeWindowReach`'s, written out in `shapeRanges`). */
const SHAPE_BW = SHAPE_BLOCK * 2;

/**
 * Every number of the far ground [ours unless a line says so], live through `__debug.horizon({ tune })`; the look ones are
 * sliders under `horizon` in the debug menu (`horizonDials.ts`). The wave each is used from is DESIGN.md §2.14's.
 */
export const HORIZON_TUNE = {
  /** 'tiles' today's far tiles; 'both' the rings drawn and the far tiles built and hidden; 'rings' the rings and no far tile or far grid. */
  ground: 'tiles' as HorizonGround,
  /** In 'both', which of the two is drawn (the frame report's A/B, `perf({ ab: { key: 'horizon' } })`). */
  drawn: 'rings' as 'rings' | 'tiles',
  /** How far the rings go, metres: the quality's, or the Graphics page's Terrain distance once it is moved (`HORIZON_STARTS`). */
  reach: tierStart('horizon.reach', START_TIER),
  /** The reach in force stops where the planet's fog leaves less than `fogCapAt` of the ground (§12 Q12): below High alone. */
  fogCap: tierStart('horizon.fogCap', START_TIER),
  fogCapAt: 1 / 255,
  /** Past this fog factor a fragment is the fog's colour with no taps (the critique's M1). */
  fogCheap: 0.996,
  /** Level 0's range, before the floors of §2.4 (the standing chunks' farthest corner over 1 - morph). */
  lod0: tierStart('horizon.lod0', START_TIER),
  /** The share of each range, and of each edge band, the morph runs over. */
  morph: 0.3,
  /** The first band of the edge's level, doubling outward (the critique's M7). */
  edgeBand: 64,
  /** How far a leaf's skirt hangs toward the hole, metres. */
  ringSkirt: 16,
  /** How far under the bake the rings stand at the hole's edge (the far tiles' own `FAR_TILE_DROP`), fading over `dropFade`. */
  drop: 2.5,
  dropFade: 256,
  dropAt: 'seam' as 'seam' | 'everywhere',
  /** Drawn after the chunks, so their depth rejects hidden ring pixels early. */
  renderOrder: 1,
  /**
   * W5 (§1b Q10): metres of reach a metre of the eye's height over the ground under it buys, so a ship high up sees further
   * (4 [ours]: a ship 2 km up sees the slider's reach and 8 km more); held under the slider's top (`REACH_SLIDER_TOP`, or
   * the console's reach where that is more) and the bake's own extent. Nought is the slider's reach at any height.
   */
  heightReach: 4,
  /**
   * W5: the far plane and the sky's radius follow the reach (grown by height) in steps of this many metres [ours], so a
   * climbing ship moves the far plane, the projection and the cascades' fit only as it crosses a step, never a frame.
   */
  farStep: 500,
  /** W5 (§12 Q3): the far ridges stop the god rays and the flare (depth past the reach in force less half the fade is sky). */
  raysBlock: true,
  /** W5 (§2.7): how far the reach in force moves before the far sea's outer row follows it, metres [ours]. */
  seaStep: 250,
  /**
   * The third wave: inside `detailReach` (metres from the eye, the Graphics page's Ground detail distance) the rings draw
   * the near ground's own composition (the tile program's pictures, alternates, masks, tint, bump and gloss) from the
   * composition window; it fades into the bake's per-tile mean over the last `detailFadeShare` of that distance, so no
   * line shows where it ends. 'off' draws the mean everywhere.
   */
  detail: 'tile' as 'tile' | 'off',
  detailReach: 2500,
  detailFadeShare: 0.5,
  /** The horizon fade: the last `fade` share of the reach in force dissolves into `fadeTo` (§1b Q4: a switch of three). */
  fade: 0.15,
  fadeOn: true,
  fadeTo: 'sky' as 'sky' | 'fog' | 'none',
  /** The sky's radius over the reach (grown by height, never the fog's) and the far plane over the sky's radius (W5). */
  skyMargin: 1.1,
  farMargin: 1.7,
  /** What the program draws: the lit ground, or one of its parts for the console (a uniform). */
  view: 'shaded' as 'shaded' | 'lod' | 'albedo' | 'normals' | 'edge' | 'detail' | 'window',
  /**
   * W2: with the rings in place of the far tiles, far grids are still made this many 512 m tiles each way of the eye, for
   * the far tree cards' families and the race's look-ahead (§2.9; at least a kilometre, so a pod's half second is inside).
   */
  farGridRadius: 2,
  /** W2: how long an arrival waits behind its screen for the overlays the terrain worker makes again (paint, a dropped building, Life Day), ms; the rest lands in play. */
  regenWaitMs: 4000,
  /**
   * Wave 3b, the rings' shape up close: finer levels than the bake's 8 m from the hole outward, standing on the live
   * generator's own 2 m heights round the eye (the shape window, `shapeWindow.ts`), so the shape does not change just past
   * the near ground. `shapeReach` is how far the finest (`shapeFinest` metres, 2 or 4) holds before it gives way (the
   * Graphics page's Terrain shape detail): it morphs over the range's last `morph` share onto 4 m, which the ranges hand on to
   * the 8 m level, never coarser than the rings were without it. Nought, or the switch off, is the rings of before.
   */
  shape: true,
  shapeFinest: 2,
  shapeReach: 700,
  /** The finer levels' own morph share (their ranges are short: a share of 0.3 would want more room before the next). */
  shapeMorph: 0.15,
  /** How many of the coarser level's node sizes past a finer range the coarser one's morph begins (keeps the T-junctions closed). */
  shapeGap: 2.5,
  /** How far the selection's frustum box is grown up and down for the 2 m heights, which stand off the bake's 8 m samples (metres). */
  shapePad: 12,
  /** The shape window's share fades to nought over its last this many samples, so its edge is never a step. */
  shapeFade: 16,
  /**
   * Wave h6a: where the bake's own heights are 4 m (`horizon --step=4`), the 4 m level reads them past the shape window and
   * runs to twice the 2 m level's range, level 0 to twice its, so each level hands over where its triangles reach the size
   * the finer one's had at its own handover. Off, the ranges of an 8 m bake (the shape window's alone). No 8 m bake moves.
   */
  shapeBake: true,
  /**
   * W4, the edits followed live (DESIGN.md §6, §2.13): a region put on the card makes no mips; the fine normals' and the
   * albedos' mips are made again by one flagged 1-texel copy at most every `mipsEvery` ms while an edit is held, and once at
   * its end. `liveMs` is a frame's share for a course's change laid over the bake (the race drawer's own 2 ms), nearest the
   * eye first; a stroke's stamp is laid whole at once (a 200 m brush is 25 by 25 samples).
   */
  mipsEvery: 250,
  liveMs: 2,
  /**
   * The GPU port's pass 1, wave 8, cut 2: an arrival begins the bake (its fetch, its sections, heights, normals and pyramid)
   * as soon as the pack's list is in, rather than once the ground's pictures are, which only its colours need
   * (`HorizonField.begin`); false begins it as before. Read at an arrival; every array is the one-word decode's
   * (`horizonEarly.test.ts`, and in the browser on Tatooine, Naboo and a world made in the browser). On since the wave's
   * proof: with the threads, Tatooine's wait for the bake went from 2.9 s to 1.4 s.
   */
  early: true,
  /**
   * Cut 2: how many threads compose the bake's fine albedo, the decode worker and helpers of its own module (1 to 4 [ours]:
   * Tatooine's colours were 2.15 s of a 3.3 s decode on one), every byte the one thread's; 1 is one thread, as before. Held
   * under the machine's cores less one (`albedoThreadsHeld`). Read as a bake's worker is made; 4 since the wave's proof.
   */
  albedoThreads: 4,
};
export type HorizonTune = typeof HORIZON_TUNE;
/** The three that start from the quality, the reach from the player's own Terrain distance once moved; one set by hand stands over both. */
export const HORIZON_STARTS = new QualityStarts(HORIZON_TUNE, startRowsOf('horizon'));
/** The most threads the bake's albedo is composed over (cut 2: the decode worker and three helpers) [ours]. */
export const ALBEDO_THREADS_MOST = 4;

export const HORIZON_VIEWS = ['shaded', 'lod', 'albedo', 'normals', 'edge', 'detail', 'window'] as const;

/** The reach without reversed depth: today's slider top (ordinary depth's 24 bits were already living there). */
export const REACH_NO_REVZ = 4900;
/** The Graphics page's Terrain distance top (`qualityStarts.ts`' `OWN_SETTINGS`), which the height's growth is held under (§1b Q10). */
export const REACH_SLIDER_TOP = 16000;
/**
 * Today's numbers, each what every reader holds with the rings not drawn (`'tiles'`, no bake, a space zone), by `Object.is`:
 * the sky's bodies' radius (`sky.ts`'s SKY_RADIUS), the camera's far plane (`camera.ts`), the god rays' ground sky
 * (`context.ts`'s GROUND_SKY, once `passes.ts`'s GROUND_SKY_DISTANCE) and the far sea's outer edge (`createGlobalWater`).
 */
export const SKY_BASE = 3500;
export const FAR_BASE = 9000;
export const RAYS_GROUND_SKY = 2500;
export const SEA_BASE = 9000;
/** Every sky element's radius as a multiple of `SKY_BASE` (`sky.ts`: the bodies 1, the stars 1.2, the skybox 1.5, the dome 1.6). */
export const SKY_SHELLS = [1, 1.2, 1.5, 1.6] as const;
/** The most levels the quadtree has (a root at level 7 is 8 km across). */
export const LEVELS_MOST = 7;
/** A leaf is one 64 m chunk; a patch is 8 by 8 quads. */
export const LEAF = 64;
export const PATCH = 8;

/** The fog's density at which ground at `d` keeps `at` of itself (FogExp2: exp(-(k d)^2)), solved for d. */
export function fogReachOf(density: number, at: number): number {
  if (!(density > 0)) return Infinity;
  return Math.sqrt(-Math.log(at)) / density;
}

/** The answers every reader of the reach takes, from one function (§2.6). */
export interface ReachRules {
  /** The fog's density in force, the caller's to write before asking (a kept record: a number handed across a call is a number made). */
  fogDensity: number;
  /** W5: the eye's height over the bake's ground under it (never under nought) and how far the bake reaches from the eye, the caller's to write. */
  eyeOver: number;
  bakeMost: number;
  /** The slider's reach, held to 4.9 km without reversed depth. */
  reach: number;
  /** W5 (§1b Q10): the slider's reach grown by the eye's height (`heightReach`), held under the slider's top and the bake's extent. */
  grown: number;
  /** Where the fog leaves less than `fogCapAt` of the ground. */
  fogReach: number;
  /** The reach the rings stop at: the lesser of the grown reach and the fog's with `fogCap`, else the grown reach. */
  inForce: number;
  /** The sky's radius and the far plane, on the grown reach in steps of `farStep` (the fog never moves the cascades). */
  skyRadius: number;
  far: number;
  /** The grown reach on `farStep`'s steps, held a step and a quarter below its step as it falls (no flip back and forth on a step's line). */
  farReach: number;
  /** W5 (§2.6): depth past this is sky to the god rays and the flare: the reach in force less half the fade with `raysBlock`, else 2,500 m. */
  groundSky: number;
  /** The flare's `skyDistance`: so that `skyDistance x SKY_SHARE` is `groundSky` with `raysBlock`, else the sky's radius. */
  flareSky: number;
  /** Level 0's range in force, and how many levels reach the reach in force. */
  lod0: number;
  levels: number;
  /** Wave 3b: the finest level (nought, minus one or minus two), the 4 m level's range and the 2 m level's (nought where none). */
  finest: number;
  r1: number;
  r2: number;
  /** The finer levels' morph share in force (`shapeMorph` held to [0.01, 0.9]): the ranges are placed with it and the ring morphs by it. */
  mf: number;
  /**
   * Wave h6a, the caller's to write once a field is made (a kept record): the shape window's side in samples (1,024 or
   * 2,048), whose whole share holds the finer ranges, and the bake's own fine step in metres (4 where baked at 4 m, which
   * carries the 4 m level past the window with `shapeBake`).
   */
  side: number;
  bakeStep: number;
}

/**
 * The finer levels' ranges (wave 3b) round level 0's of before (`lodT`): the finest level's range is the shape's reach;
 * the 4 m level's is twice it where that fits under level 0's range of before (so no coarser level moves), else as short as
 * the morph allows; level 0's is held at least far enough for the 4 m level to morph onto it. Every finer range is held
 * inside the shape window's whole share (`shapeWindowReach`), past which its 2 m shape would be the bake's 8 m. Written into `out`.
 */
export function shapeRanges(t: HorizonTune, lodT: number, shapeOk: boolean, out: ReachRules): void {
  let finest = shapeOk && t.shape && t.shapeReach > 0 ? (t.shapeFinest <= 2 ? -2 : t.shapeFinest <= 4 ? -1 : 0) : 0;
  const mf = Math.min(Math.max(t.shapeMorph, 0.01), 0.9);
  out.mf = mf;
  out.lod0 = lodT;
  out.r1 = 0;
  out.r2 = 0;
  if (finest === 0) {
    out.finest = 0;
    return;
  }
  // Each level's morph must not have begun where it meets the finer one's nodes, or a finer node's edge vertex and its
  // coarser neighbour's would morph by two fractions and part (the T-junction a doubling range's 40% keeps closed): so a
  // range's morph begins `shapeGap` of its coarser level's node sizes past the finer range, the finer levels morphing over
  // their own outer `shapeMorph` share.
  const S = Math.max(t.shapeReach, 1);
  const gap = Math.max(t.shapeGap, 0);
  // A finer vertex asks its level at d < r1 and its morph moves it at most a 4 m step, so r1 stands that step inside the
  // window's whole share (`shapeWindowReach`, written out: a frame's, and a number handed back from a call is a number made).
  const f = Math.max(t.shapeFade, 1);
  // The window's side in force (wave h6a: 1,024 or 2,048 samples), its half in blocks a whole number.
  const side = out.side;
  const half = (side / SHAPE_BLOCK) >> 1;
  const most = Math.min((side - 1 - f) * 2 - (half + 1) * SHAPE_BW, half * SHAPE_BW - f * 2) - LEAF / PATCH / 2;
  // Wave h6a: a bake of 4 m carries the 4 m level past the window, to twice the 2 m level's range, and level 0 to twice
  // its (each level handing over where its triangles reach the size the finer one's had at its own); an 8 m bake's ranges
  // are wave 3b's to the bit.
  const bake4 = t.shapeBake && out.bakeStep <= 4;
  if (finest === -2) {
    const s2 = Math.min(S, most * (1 - mf) - gap * (LEAF / 2));
    if (s2 >= 1) {
      out.r2 = s2;
      out.r1 = (s2 + gap * (LEAF / 2)) / (1 - mf);
      if (bake4) out.r1 = Math.max(out.r1, 2 * s2);
    } else finest = -1;
  }
  if (finest === -1) out.r1 = bake4 ? S : Math.min(S, most);
  out.finest = finest;
  out.lod0 = Math.max(lodT, (out.r1 + gap * LEAF) / (1 - t.morph));
  if (bake4) out.lod0 = Math.max(out.lod0, 2 * out.r1);
}

/**
 * The furthest the 2 m shape may hold under the tune's fade, morph and gap (wave 3b's review): the reach `shapeRanges` keeps
 * whole, which the Graphics page's Terrain shape detail and the dial stop at (`SHAPE_REACH_MOST`, at the shipped numbers),
 * for a window of `side` samples (wave h6a; today's 1,024 by default).
 */
export function shapeReachMost(t: HorizonTune, side = SHAPE_SIDE): number {
  return shapeReachMostOf(side, t.shapeFade, t.shapeMorph, t.shapeGap);
}

export function reachRules(t: HorizonTune, viewRadius: number, reversed: boolean, out: ReachRules, shapeOk = true): ReachRules {
  const fogDensity = out.fogDensity;
  const reach = reversed ? t.reach : Math.min(t.reach, REACH_NO_REVZ);
  out.reach = reach;
  // W5 (§1b Q10): the reach grown by the eye's height over the ground, held under the slider's top (or the console's own
  // reach past it) and the bake's extent; without reversed depth today's 4.9 km holds it whatever the height.
  // (The ternary picks between two whole constants: a worked number in one arm and a constant in the other is a number made.)
  const top = Math.max(reversed ? REACH_SLIDER_TOP : REACH_NO_REVZ, reach);
  const up = reach + Math.max(0, t.heightReach) * Math.max(0, out.eyeOver);
  out.grown = Math.max(reach, Math.min(Math.min(up, top), out.bakeMost));
  // `fogReachOf`, written out (a frame's: a number handed back from a call is a number made).
  // No ternary with Infinity in it: a constant and a worked number met in one branch are a number made each call (no
  // density divides to Infinity by itself).
  out.fogReach = Math.sqrt(-Math.log(t.fogCapAt)) / Math.max(fogDensity, 0);
  out.inForce = t.fogCap ? Math.min(out.grown, out.fogReach) : out.grown;
  // The far plane and the sky on the grown reach in steps (`farStep`), never the fog's: the projection and the cascades'
  // fit move only as a step is crossed, and a reach falling back keeps its step until a quarter step past it.
  const step = Math.max(1, t.farStep);
  const want = Math.ceil(out.grown / step) * step;
  if (!(out.farReach >= want && out.farReach - out.grown < step * 1.25)) out.farReach = want;
  out.skyRadius = Math.max(SKY_BASE, out.farReach * t.skyMargin);
  out.far = Math.max(FAR_BASE, out.skyRadius * t.farMargin);
  // The god rays' and the flare's sky (§2.6, §12 Q3): past the reach in force less half the fade (none with the fade off,
  // when the ridge at the reach is drawn whole) a ridge is sky; with `raysBlock` off, today's 2,500 m and the sky's radius.
  // Written by branch into the record's fields, never through a ternary of a worked number and a constant (a number made).
  const fade = Math.min(Math.max(t.fade, 0), 1) * (t.fadeOn && t.fadeTo !== 'none' ? 1 : 0);
  if (t.raysBlock) {
    out.groundSky = out.inForce * (1 - fade / 2);
    out.flareSky = out.groundSky / FLARE_SKY_SHARE;
  } else {
    out.groundSky = RAYS_GROUND_SKY;
    out.flareSky = out.skyRadius;
  }
  shapeRanges(t, Math.max(t.lod0, ((viewRadius + 2) * LEAF * Math.SQRT2) / (1 - t.morph)), shapeOk, out);
  // A whole number kept a whole number (| 0): a float64 stored into a small-integer field is a number made.
  out.levels = (Math.min(LEVELS_MOST, Math.max(0, Math.ceil(Math.log2(Math.max(1, out.inForce) / out.lod0)))) | 0) + 1;
  return out;
}

/**
 * The horizon fade's share at a distance (§2.5, §1b Q4; the mirror of the ring program's `gF`): nought inside the last
 * `share` of the reach in force, one at the reach, GLSL's smoothstep between.
 */
export function ringFadeOf(d: number, reach: number, share: number): number {
  const e0 = reach * (1 - share);
  const t = Math.min(Math.max((d - e0) / (reach - e0), 0), 1);
  return t * t * (3 - 2 * t);
}

export function newReachRules(): ReachRules {
  // Every field that will hold a fraction starts as one: a field begun as a small integer boxes every fraction written after.
  const r = { fogDensity: 0.5, eyeOver: 0.5, bakeMost: 0.5, reach: 0.5, grown: 0.5, fogReach: 0.5, inForce: 0.5, skyRadius: 0.5, far: 0.5, farReach: 0.5, groundSky: 0.5, flareSky: 0.5, lod0: 0.5, levels: 1, finest: 0, r1: 0.5, r2: 0.5, mf: 0.5, side: SHAPE_SIDE, bakeStep: 8 };
  r.mf = 0.15;
  r.r1 = 0;
  r.r2 = 0;
  r.fogDensity = 0;
  r.eyeOver = 0;
  r.bakeMost = Infinity;
  r.reach = 0;
  r.grown = 0;
  r.fogReach = Infinity;
  r.inForce = 0;
  r.skyRadius = SKY_BASE;
  r.far = FAR_BASE;
  r.farReach = 0;
  r.groundSky = RAYS_GROUND_SKY;
  r.flareSky = SKY_BASE;
  r.lod0 = 1400;
  return r;
}

// ---------------------------------------------------------------- the morph's mirrors (the GLSL's, line for line)

/** The distance's level: k the range the distance stands in, with the next level's morph fraction on top (`ringDistLevel`). */
export function ringDistLevel(d: number, lod0: number, morph: number): number {
  const k = d < lod0 ? 0 : Math.floor(Math.log2(d / lod0)) + 1;
  const r = lod0 * Math.pow(2, k);
  const f = Math.min(Math.max((d - r * (1 - morph)) / (r * morph), 0), 1);
  return k + f;
}

/**
 * The level a distance asks with the finer levels (wave 3b, `ringLevelOf`): r2 the 2 m level's range, r1 the 4 m level's,
 * `finest` the finest level, `mf` the finer levels' own morph share.
 */
export function ringLevelOf(d: number, lod0: number, morph: number, r2: number, r1: number, finest: number, mf: number): number {
  if (finest > -0.5 || d >= r1) return ringDistLevel(d, lod0, morph);
  if (finest > -1.5 || d >= r2) return -1 + Math.min(Math.max((d - r1 * (1 - mf)) / (r1 * mf), 0), 1);
  return -2 + Math.min(Math.max((d - r2 * (1 - mf)) / (r2 * mf), 0), 1);
}

/** The edge's level: bands doubling from `band`, each with a morph of its own over its outer share (`ringEdgeLevel`). */
export function ringEdgeLevel(e: number, band: number, morph: number): number {
  const x = Math.max(e, 0);
  const k = Math.floor(Math.log2(x / band + 1));
  const w = band * Math.pow(2, k);
  const start = band * (Math.pow(2, k) - 1);
  const f = Math.min(Math.max((x - start - w * (1 - morph)) / (w * morph), 0), 1);
  return k + f;
}

/** One axis snapped to a level's lattice from `origin`, toward the lower corner (`ringSnap`). */
export function ringSnap(v: number, origin: number, spacing: number): number {
  return origin + Math.floor((v - origin) / spacing) * spacing;
}

/** One axis of a vertex morphed: the level wanted `w` (held at the node's own), snapped there and moved toward the next by its fraction. */
export function ringMorphAxis(v: number, origin: number, w: number, node: number): number {
  const lw = Math.max(w, node);
  const k = Math.floor(lw);
  const f = lw - k;
  const s = LEAF / PATCH * Math.pow(2, k);
  const a = ringSnap(v, origin, s);
  const b = ringSnap(v, origin, s * 2);
  return a + (b - a) * f;
}

/** The signed Chebyshev distance from a point to the hole's square's edge (negative inside). */
export function ringEdgeDistance(x: number, z: number, sx0: number, sz0: number, sx1: number, sz1: number): number {
  return Math.max(Math.max(sx0 - x, x - sx1), Math.max(sz0 - z, z - sz1));
}

/** How far under the bake a ring vertex stands (`ringDrop`): the full drop at the hole's edge, fading over `fade` metres. */
export function ringDrop(e: number, drop: number, fade: number, everywhere: number): number {
  if (everywhere > 0.5) return drop;
  return drop * Math.min(Math.max(1 - e / fade, 0), 1);
}

/** A point moved in onto the reach, horizontally toward the eye: one axis's factor (`ringReach`), 1 within it. */
export function ringReach(dx: number, dz: number, reach: number): number {
  const r = Math.sqrt(dx * dx + dz * dz);
  return r > reach ? reach / r : 1;
}

/** A heights lattice as the program reads it: its raw-frame origin and step, its samples a side, its samples. */
export interface BakeGrid {
  x0: number;
  z0: number;
  step: number;
  nx: number;
  nz: number;
  h: ArrayLike<number>;
}

/** One lattice's bilinear at fractional sample (fx, fz), clamped to its extent (`bakeLerp`). */
export function bakeLerp(g: BakeGrid, fx: number, fz: number): number {
  const cx = Math.min(Math.max(fx, 0), g.nx - 1);
  const cz = Math.min(Math.max(fz, 0), g.nz - 1);
  const ix = Math.min(Math.floor(cx), g.nx - 2);
  const iz = Math.min(Math.floor(cz), g.nz - 2);
  const ax = cx - ix;
  const az = cz - iz;
  const at = (i: number, j: number) => g.h[j * g.nx + i];
  const h0 = at(ix, iz) * (1 - ax) + at(ix + 1, iz) * ax;
  const h1 = at(ix, iz + 1) * (1 - ax) + at(ix + 1, iz + 1) * ax;
  return h0 * (1 - az) + h1 * az;
}

/** The bake's height at a raw place: the fine lattice's bilinear inside its extent, the coarse past it (`bakeHeight`). */
export function bakeHeightAt(fine: BakeGrid, coarse: BakeGrid, rx: number, rz: number): number {
  const fx = (rx - fine.x0) / fine.step;
  const fz = (rz - fine.z0) / fine.step;
  if (fx >= 0 && fz >= 0 && fx <= fine.nx - 1 && fz <= fine.nz - 1) return bakeLerp(fine, fx, fz);
  return bakeLerp(coarse, (rx - coarse.x0) / coarse.step, (rz - coarse.z0) / coarse.step);
}

/**
 * What `ringSurfaceAt` reads (a kept record the field fills): the two lattices, the raw frame's centre and the ground's
 * shift, the hole's square in the game's frame (`uHorizonSquare`'s four numbers) and the drop's three.
 */
export interface RingSurface {
  fine: BakeGrid | null;
  coarse: BakeGrid | null;
  cx: number;
  cz: number;
  sx: number;
  sz: number;
  sq0: number;
  sq1: number;
  sq2: number;
  sq3: number;
  drop: number;
  fade: number;
  everywhere: number;
  /**
   * Wave 3b's review: the shape window the vertex stage reads where it holds the ground (null where it does not: the
   * window off, not placed, or no finer level), and its edge fade in force; a vertex's height is then the window's mixed
   * into the bake's by its share (`ringHeightAt`).
   */
  shape: { ringHeight(rx: number, rz: number, bake: number, fade: number): number } | null;
  shapeFade: number;
}

export function newRingSurface(): RingSurface {
  return { fine: null, coarse: null, cx: 0.5, cz: 0.5, sx: 0.5, sz: 0.5, sq0: 0.5, sq1: 0.5, sq2: 0.5, sq3: 0.5, drop: 0.5, fade: 0.5, everywhere: 0.5, shape: null, shapeFade: 16.5 };
}

/** One vertex as the vertex stage stands it unmorphed: the bake there (with the shape window's share, `ringHeightAt`) less the drop at its edge distance. */
function ringVertexHeight(s: RingSurface, vx: number, vz: number): number {
  const rx = s.cx - vx;
  const rz = vz + s.cz;
  const b = bakeHeightAt(s.fine!, s.coarse!, rx, rz);
  const h = s.shape !== null ? s.shape.ringHeight(rx, rz, b, s.shapeFade) : b;
  return h - ringDrop(ringEdgeDistance(vx, vz, s.sq0, s.sq1, s.sq2, s.sq3), s.drop, s.fade, s.everywhere);
}

/**
 * The drawn ring's surface at a game-frame point (§2.9, the far cards' height): the triangle of a level's lattice under it
 * (`q` metres, level 0's 8 by default; the finer levels' 4 and 2 where the far cards stand on them, wave 3b's review), its
 * three vertices each the vertex stage's own unmorphed height (`ringVertexHeight`), split as the patch is (the raw
 * south-west to north-east diagonal, which in the game's frame is the quad's (x + q, z) to (x, z + q)), never the
 * bilinear. NaN with no bake.
 */
export function ringSurfaceAt(s: RingSurface, gx: number, gz: number, q: number = LEAF / PATCH): number {
  if (!s.fine || !s.coarse) return Number.NaN;
  const i = Math.floor((gx - s.sx) / q);
  const j = Math.floor((gz - s.sz) / q);
  const x0 = s.sx + i * q;
  const z0 = s.sz + j * q;
  const u = (gx - x0) / q;
  const v = (gz - z0) / q;
  const h10 = ringVertexHeight(s, x0 + q, z0);
  const h01 = ringVertexHeight(s, x0, z0 + q);
  if (u + v <= 1) {
    const h00 = ringVertexHeight(s, x0, z0);
    return h00 + u * (h10 - h00) + v * (h01 - h00);
  }
  const h11 = ringVertexHeight(s, x0 + q, z0 + q);
  return h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11);
}

/**
 * The rings' hole as the far cards stand on it (W2's review): the stream's chunk and view radius the selection squares the
 * hole round, and the drop's three numbers, kept by the world and written by `ringHoleMoved` as the stream moves. NaN
 * before the stream has run (a card then squares the hole round its own tile, as the first cut did).
 */
export class RingHole {
  // A class, its fields doubles from the start: the stream writes it on every frame (an object literal's fields box).
  pcx = Number.NaN;
  pcz = Number.NaN;
  r = Number.NaN;
  drop = 0.5;
  fade = 0.5;
  everywhere = 0.5;
}

export function newRingHole(): RingHole {
  return new RingHole();
}

/**
 * The hole written for the stream's chunk and radius and the drop in force; answers whether any of it moved, which is when
 * the far cards standing on the ring must be stood again (`FarCards.restand`): one chunk's step moves a card in the drop's
 * band by `drop * 64 / dropFade` (0.63 m at the defaults), and a card over a chunk whose trees are hidden is lifted by the
 * whole drop on the hole's edge. Numbers compared, nothing made.
 */
export function ringHoleMoved(h: RingHole, pcx: number, pcz: number, r: number, t: { drop: number; dropFade: number; dropAt: string }): boolean {
  const everywhere = t.dropAt === 'everywhere' ? 1 : 0;
  if (h.pcx === pcx && h.pcz === pcz && h.r === r && h.drop === t.drop && h.fade === t.dropFade && h.everywhere === everywhere) return false;
  h.pcx = pcx;
  h.pcz = pcz;
  h.r = r;
  h.drop = t.drop;
  h.fade = t.dropFade;
  h.everywhere = everywhere;
  return true;
}

/**
 * A far card's height on the ring (`FarSamples.surfaceAt`): the field's drawn surface round the hole as it stands when the
 * card is placed or stood again, never as it stood when its tile's samples were taken (W2's review: the closure once held
 * the hole of that moment, and a tile built later, or a card after the stream moved, stood up to the whole drop off the
 * drawn ring). The hole read at each call; before the stream has run, squared round the tile's own chunk.
 */
export function ringCardSurface(field: { surfaceAt(gx: number, gz: number, pcx: number, pcz: number, viewRadius: number): number }, hole: RingHole, gx0: number, gz0: number, viewRadius: () => number): (gx: number, gz: number) => number {
  const fx = Math.floor(gx0 / LEAF);
  const fz = Math.floor(gz0 / LEAF);
  return (gx, gz) => field.surfaceAt(gx, gz, hole.pcx === hole.pcx ? hole.pcx : fx, hole.pcz === hole.pcz ? hole.pcz : fz, hole.r === hole.r ? hole.r : viewRadius());
}

// ---------------------------------------------------------------- the hole: which chunks stand

/**
 * The chunks standing round the camera as a toroidal byte grid `2 (radius + 2) + 1` a side, each cell holding the chunk
 * it was written for so a chunk made before an old one is let go never reads as gone: made again only when the radius
 * moves, written by `World.noteChunk`, never a string key.
 */
export class HoleGrid {
  size = 0;
  private cx = new Int32Array(0);
  private cz = new Int32Array(0);
  private on = new Uint8Array(0);
  count = 0;
  /**
   * Goes up at every real change and at nothing else: what the kept choice reads (`RingChoice`). The count alone misses a
   * chunk come and another gone in one frame.
   */
  moved = 0;
  resize(radius: number): boolean {
    const n = 2 * (radius + 2) + 1;
    if (n === this.size) return false;
    this.size = n;
    this.cx = new Int32Array(n * n);
    this.cz = new Int32Array(n * n);
    this.on = new Uint8Array(n * n);
    this.count = 0;
    this.moved++;
    return true;
  }
  clear(): void {
    if (this.count) this.moved++;
    this.on.fill(0);
    this.count = 0;
  }
  private cell(cx: number, cz: number): number {
    const n = this.size;
    return (((cz % n) + n) % n) * n + (((cx % n) + n) % n);
  }
  set(cx: number, cz: number, standing: boolean): void {
    if (!this.size) return;
    const k = this.cell(cx, cz);
    if (standing) {
      if (!this.on[k] || this.cx[k] !== cx || this.cz[k] !== cz) {
        if (!this.on[k]) this.count++;
        this.on[k] = 1;
        this.cx[k] = cx;
        this.cz[k] = cz;
        this.moved++;
      }
    } else if (this.on[k] && this.cx[k] === cx && this.cz[k] === cz) {
      this.on[k] = 0;
      this.count--;
      this.moved++;
    }
  }
  standing(cx: number, cz: number): boolean {
    if (!this.size) return false;
    const k = this.cell(cx, cz);
    return this.on[k] === 1 && this.cx[k] === cx && this.cz[k] === cz;
  }
}

// ---------------------------------------------------------------- the leaves' min/max pyramid

/**
 * The heights a node's vertices can take, by level: base cells one leaf (64 m) on the leaves' lattice from game
 * (`x0`, `z0`), `n` a side, each the least and most bake sample within it and a step round it (`horizonDecode.ts` makes
 * it), and each level above a cell's four. NaN where no bake stands: such a node is not drawn.
 */
export interface MinMaxPyramid {
  /** The base cells' game corner (on the leaves' lattice: a multiple of 64·2^levels from the shift). */
  x0: number;
  z0: number;
  n: number;
  levels: number;
  lo: Float32Array[];
  hi: Float32Array[];
  /** Goes up whenever an edit makes cells of it again in place (`pyramidRelay`): what the kept choice reads (`RingChoice`). */
  moved: number;
}

// ---------------------------------------------------------------- the selection

/** What the selection reads beside the frustum: the eye, the reach, the hole and the knobs in force. */
export interface RingAsk {
  ex: number;
  ey: number;
  ez: number;
  reach: number;
  lod0: number;
  levels: number;
  morph: number;
  edgeBand: number;
  drop: number;
  /** The leaves' lattice origin (the ground's shift). */
  shiftX: number;
  shiftZ: number;
  /** The hole's square in chunk indices, inclusive, and in the game frame. */
  cx0: number;
  cz0: number;
  cx1: number;
  cz1: number;
  /** Wave 3b: the finest level (nought, minus one or minus two), the 4 m and 2 m levels' ranges, and the frustum box's growth for the 2 m heights. */
  finest: number;
  r1: number;
  r2: number;
  pad: number;
}

/** Per level, how many patches the last selection drew. */
export const LEVEL_COUNT = LEVELS_MOST + 1;

/**
 * The shares of the reach squared a selection bins its patches by (`RingSelector.select`'s cut when the room runs out):
 * 1,024 puts the cut within a bin of the distance that fits, a bin being the reach squared over 2,048 times the distance (at
 * a 16 km reach, 8 m at its edge, 31 m at 4 km, 125 m at 1 km). A kept array of 4 KB, emptied at every walk.
 */
export const REACH_BINS = 1024;

/**
 * The most nodes a walk can have waiting: one root, and three more at each split from the topmost level down to the 2 m one
 * (a node taken off, its four put on). Known, so the walk's arrays never grow.
 */
const WALK_STACK = 1 + 3 * (LEVELS_MOST + 2);

/**
 * The CDLOD selection over kept stacks: `select` writes the patches (node corner x, z, level, 0) and the skirts (leaf
 * corner x, z, 0, side + 1: 1 south, 2 east, 3 north, 4 west, the side toward a standing chunk) into the kept arrays and
 * answers how many patches. Pure of the scene: a frustum, a hole, an eye and a reach, so Light and shadow can run it
 * again against the sun's box with a hole of its own (§2.8).
 */
export class RingSelector {
  patches: Float32Array;
  skirts: Float32Array;
  patchCount = 0;
  skirtCount = 0;
  /**
   * Patches and skirts the full reach selects that the arrays had no room for (never at the settings the game offers: the
   * room holds every patch they select from any view; a console tune past them can). What is left out is the farthest
   * ground, cut at one distance all round (`select`). The report's, and the console's once (`HorizonField.update`).
   */
  overflow = 0;
  /** Patches and skirts a walk refused for want of room. */
  private refused = 0;
  private skirtsRefused = 0;
  /**
   * The patches a walk emitted or refused, by their node's nearest point's distance squared in `REACH_BINS` shares of the
   * reach squared (`binScale`); a second walk leaves out every node from `cutBin` on (`REACH_BINS`: none).
   */
  private readonly reachBins = new Int32Array(REACH_BINS);
  private binScale = 0.5;
  private cutBin = REACH_BINS;
  readonly perLevel = new Int32Array(LEVEL_COUNT);
  /** Wave 3b: patches of the finer levels, the 4 m level's then the 2 m level's. */
  readonly perFine = new Int32Array(2);
  /** Leaves left out because their chunk stands. */
  holeLeaves = 0;
  /** The walk's nodes still to look at (`WALK_STACK`): each its place, its level and the sides of the view it may still cross. */
  private readonly stackI = new Int32Array(WALK_STACK);
  private readonly stackJ = new Int32Array(WALK_STACK);
  private readonly stackL = new Int32Array(WALK_STACK);
  private readonly stackM = new Int32Array(WALK_STACK);
  /** The view's six sides, four numbers each, and by level (+ 2) the range inside which a node splits, squared: one walk's. */
  private readonly sides = new Float64Array(24);
  private readonly splitAt = new Float64Array(LEVELS_MOST + 3);
  // Room for every patch the settings the game offers can select all round the eye, with nothing culled: the window of 2,048
  // at its 1.55 km, a 4 m bake, the Terrain distance at 16 km and the horizon dials' Morph share at its top of 0.6 select
  // 133,466 at the most, a kept choice's margin among them (`horizonDirections.test.ts`), so no field of view, screen or height
  // runs it out. Wave h6a's 32,768 held its ground view at 60 degrees, 8 km and the shipped morph (about 21,000); the owner's
  // own view of 21 November (45 degrees on a 3,840 by 1,431 screen, 16 km, the morph at 0.6) selected 34,274, and the
  // patches the walk came to last were dropped. The instance buffer 2.6 MB, nothing of it uploaded past the patches drawn.
  constructor(patchCap = 163840, skirtCap = 8192) {
    this.patches = new Float32Array(patchCap * 4);
    this.skirts = new Float32Array(skirtCap * 4);
  }
  get patchCap(): number {
    return this.patches.length >> 2;
  }
  get skirtCap(): number {
    return this.skirts.length >> 2;
  }

  select(frustum: THREE.Frustum, a: RingAsk, pyr: MinMaxPyramid | null, hole: HoleGrid): number {
    this.overflow = 0;
    this.cutBin = REACH_BINS;
    this.binScale = REACH_BINS / Math.max(a.reach * a.reach, 1);
    if (!pyr) {
      this.clearWalk();
      return 0;
    }
    this.walk(frustum, a, pyr, hole);
    if (this.refused === 0) {
      this.overflow = this.skirtsRefused;
      return this.patchCount;
    }
    // The room ran out (the owner's report of 21 November: walked by rows from the south and cut wherever the room ended, it
    // lost the nearest ground looking south and the farthest looking north). Walked again, cut at the distance all round
    // whose patches fit (the first walk's patches binned by their nodes' nearest points, which is what the walk culls by), so
    // what is left out is the farthest ground, alike in every direction to a bin's width (`REACH_BINS`: 8 m at a 16 km
    // reach's edge) and a patch's. Never at the settings the game offers; a second walk only on a frame that ran out.
    const patches = this.patchCount + this.refused;
    const skirts = this.skirtCount + this.skirtsRefused;
    const cap = this.patchCap;
    let kept = 0;
    let b = 0;
    while (b < REACH_BINS && kept + this.reachBins[b] <= cap) kept += this.reachBins[b++];
    this.cutBin = b;
    this.walk(frustum, a, pyr, hole);
    this.overflow = patches - this.patchCount + (skirts - this.skirtCount);
    return this.patchCount;
  }

  private clearWalk(): void {
    this.patchCount = 0;
    this.skirtCount = 0;
    this.holeLeaves = 0;
    this.refused = 0;
    this.skirtsRefused = 0;
    this.perLevel.fill(0);
    this.perFine.fill(0);
    this.reachBins.fill(0);
  }

  /**
   * One walk of the roots and their nodes, every node from `cutBin` on left out. A node wholly inside a side of the view
   * hands that on to its four, which are never held to that side again; a node's cell of the pyramid is its own index less
   * the base's; and what is the same for every node is worked out once, above the loop.
   */
  private walk(frustum: THREE.Frustum, a: RingAsk, pyr: MinMaxPyramid, hole: HoleGrid): void {
    this.clearWalk();
    const sides = this.sides;
    for (let p = 0; p < 6; p++) {
      const plane = frustum.planes[p];
      sides[p * 4] = plane.normal.x;
      sides[p * 4 + 1] = plane.normal.y;
      sides[p * 4 + 2] = plane.normal.z;
      sides[p * 4 + 3] = plane.constant;
    }
    const stackI = this.stackI;
    const stackJ = this.stackJ;
    const stackL = this.stackL;
    const stackM = this.stackM;
    const patches = this.patches;
    const skirts = this.skirts;
    const bins = this.reachBins;
    const cap = this.patchCap;
    const skirtCap = this.skirtCap;
    const scale = this.binScale;
    const cut = this.cutBin;
    const top = Math.min(a.levels - 1, pyr.levels - 1, LEVELS_MOST) | 0;
    const S = LEAF * (1 << top);
    const R = a.reach;
    const R2 = R * R;
    const ex = a.ex;
    const ey = a.ey;
    const ez = a.ez;
    const pad = a.pad;
    const drop = a.drop;
    const sx = a.shiftX;
    const sz = a.shiftZ;
    const finest = a.finest;
    const band = a.edgeBand;
    const cx0 = a.cx0;
    const cx1 = a.cx1;
    const cz0 = a.cz0;
    const cz1 = a.cz1;
    // The hole's square in the game's frame.
    const qx0 = cx0 * LEAF + sx;
    const qx1 = (cx1 + 1) * LEAF + sx;
    const qz0 = cz0 * LEAF + sz;
    const qz1 = (cz1 + 1) * LEAF + sz;
    // The finer levels' ranges (wave 3b) where they are drawn, then a doubling range a level.
    const splitAt = this.splitAt;
    splitAt[0] = 0;
    splitAt[1] = a.r2 * a.r2;
    splitAt[2] = a.r1 * a.r1;
    for (let L = 1; L <= top; L++) splitAt[L + 2] = a.lod0 * (1 << (L - 1)) * (a.lod0 * (1 << (L - 1)));
    // The pyramid's base stands on the leaves' own lattice, a whole number of the topmost nodes from its origin.
    const bi = Math.round((sx - pyr.x0) / LEAF) | 0;
    const bj = Math.round((sz - pyr.z0) / LEAF) | 0;
    let count = 0;
    let refused = 0;
    let skirtCount = 0;
    let skirtsRefused = 0;
    let holeLeaves = 0;
    const i0 = Math.floor((ex - R - sx) / S);
    const i1 = Math.floor((ex + R - sx) / S);
    const j0 = Math.floor((ez - R - sz) / S);
    const j1 = Math.floor((ez + R - sz) / S);
    // The roots are walked nearest first, in square rings round the eye's own root (the owner's report of 21 November), so
    // the instances go to the card near to far in every direction; walked by rows from the south they went far to near
    // looking south.
    const ie = Math.floor((ex - sx) / S);
    const je = Math.floor((ez - sz) / S);
    const rings = Math.max(ie - i0, i1 - ie, je - j0, j1 - je);
    for (let k = 0; k <= rings; k++) {
      // A ring of 8k roots (one at k = 0): its row at the least j, its column at the most i, its row at the most j, its
      // column at the least i.
      const cells = k === 0 ? 1 : 8 * k;
      for (let t = 0; t < cells; t++) {
        let i = ie;
        let j = je;
        if (k > 0) {
          const side = (t / (2 * k)) | 0;
          const o = t - side * 2 * k;
          if (side === 0) {
            i = ie - k + o;
            j = je - k;
          } else if (side === 1) {
            i = ie + k;
            j = je - k + o;
          } else if (side === 2) {
            i = ie + k - o;
            j = je + k;
          } else {
            i = ie - k;
            j = je + k - o;
          }
        }
        if (i < i0 || i > i1 || j < j0 || j > j1) continue;
        stackI[0] = i;
        stackJ[0] = j;
        stackL[0] = top;
        stackM[0] = 63;
        let sp = 1;
        while (sp > 0) {
          sp--;
          const ni = stackI[sp];
          const nj = stackJ[sp];
          const L = stackL[sp];
          let mask = stackM[sp];
          // A node finer than a leaf (wave 3b) is a power-of-two share of one: never a shift by a negative.
          const size = L >= 0 ? LEAF << L : LEAF >> -L;
          const x0 = sx + ni * size;
          const z0 = sz + nj * size;
          const x1 = x0 + size;
          const z1 = z0 + size;
          // Wholly past the reach: nothing of it stands.
          const hx = x0 > ex ? x0 - ex : ex > x1 ? ex - x1 : 0;
          const hz = z0 > ez ? z0 - ez : ez > z1 ? ez - z1 : 0;
          const h2 = hx * hx + hz * hz;
          if (h2 > R2) continue;
          // Its nearest point's bin (`select`'s cut): past the cut, it and every node under it (none nearer) left out.
          const bin = (h2 * scale) | 0;
          if (bin >= cut) continue;
          // The heights its vertices take (a node finer than a leaf: its leaf's); none baked there, none drawn.
          const pl = L > 0 ? L : 0;
          const n = pyr.n >> pl;
          const pi = (L >= 0 ? ni : ni >> -L) + (bi >> pl);
          const pj = (L >= 0 ? nj : nj >> -L) + (bj >> pl);
          if (pi < 0 || pj < 0 || pi >= n || pj >= n) continue;
          const lo = pyr.lo[pl][pj * n + pi];
          const hi = pyr.hi[pl][pj * n + pi];
          if (!(lo <= hi)) continue;
          const yl = lo - drop;
          if (mask !== 0) {
            // The 2 m heights stand off the bake's samples: the box held to the view is grown for them (never the range's).
            const y0 = yl - pad;
            const y1 = hi + pad;
            let out = false;
            for (let p = 0; p < 6; p++) {
              if ((mask & (1 << p)) === 0) continue;
              const px = sides[p * 4];
              const py = sides[p * 4 + 1];
              const pz = sides[p * 4 + 2];
              const pw = sides[p * 4 + 3];
              // The corner farthest in along the side's normal (three's own test): behind the side, the whole box is.
              if (px * (px > 0 ? x1 : x0) + py * (py > 0 ? y1 : y0) + pz * (pz > 0 ? z1 : z0) + pw < 0) {
                out = true;
                break;
              }
              // The corner farthest out: in front of it, so is the whole box, and so is every node under this one, whose
              // heights are within these.
              if (px * (px > 0 ? x0 : x1) + py * (py > 0 ? y0 : y1) + pz * (pz > 0 ? z0 : z1) + pw >= 0) mask &= ~(1 << p);
            }
            if (out) continue;
          }
          // A leaf whose chunk stands is left out; one finer than a leaf is inside a leaf already found standing nowhere.
          if (L === 0 && ni >= cx0 && ni <= cx1 && nj >= cz0 && nj <= cz1 && hole.standing(ni, nj)) {
            holeLeaves++;
            continue;
          }
          const meets = qx0 <= x1 && qx1 >= x0 && qz0 <= z1 && qz1 >= z0;
          let split = L > 0 && meets;
          if (!split && L > finest) {
            // By range: a level past the finer one's (level 0 at the 4 m level's, the 4 m level at the 2 m level's).
            const dy = yl > ey ? yl - ey : ey > hi ? ey - hi : 0;
            split = h2 + dy * dy < splitAt[L + 2];
          }
          if (!split && L > 0) {
            // By the edge: level L wants its nearest point to the square past the bands of the finer levels, each twice the
            // one before it from `edgeBand` (`ringEdgeLevel`'s whole level).
            const gx = qx0 - x1 > x0 - qx1 ? qx0 - x1 : x0 - qx1;
            const gz = qz0 - z1 > z0 - qz1 ? qz0 - z1 : z0 - qz1;
            split = (gx > gz ? gx : gz) < band * ((1 << L) - 1);
          }
          if (split) {
            for (let q = 0; q < 4; q++) {
              stackI[sp] = ni * 2 + (q & 1);
              stackJ[sp] = nj * 2 + (q >> 1);
              stackL[sp] = L - 1;
              stackM[sp] = mask;
              sp++;
            }
            continue;
          }
          // Binned whether it fits or not: the cut a second walk makes counts what the full reach selects.
          bins[bin < REACH_BINS ? bin : REACH_BINS - 1]++;
          if (count < cap) {
            const o = count * 4;
            patches[o] = x0;
            patches[o + 1] = z0;
            patches[o + 2] = L;
            patches[o + 3] = 0;
            count++;
            if (L >= 0) this.perLevel[L]++;
            else this.perFine[-L - 1]++;
          } else refused++;
          if (L > 0 || !meets) continue;
          // A side on its leaf's own edge, with a standing chunk across it, takes a skirt (a leaf's every side).
          const li = ni >> -L;
          const lj = nj >> -L;
          const last = (1 << -L) - 1;
          const mi = ni - (li << -L);
          const mj = nj - (lj << -L);
          for (let side = 1; side <= 4; side++) {
            let stands = false;
            if (side === 1) stands = mj === 0 && hole.standing(li, lj - 1);
            else if (side === 2) stands = mi === last && hole.standing(li + 1, lj);
            else if (side === 3) stands = mj === last && hole.standing(li, lj + 1);
            else stands = mi === 0 && hole.standing(li - 1, lj);
            if (!stands) continue;
            if (skirtCount < skirtCap) {
              const o = skirtCount * 4;
              skirts[o] = x0;
              skirts[o + 1] = z0;
              skirts[o + 2] = L;
              skirts[o + 3] = side;
              skirtCount++;
            } else skirtsRefused++;
          }
        }
      }
    }
    this.patchCount = count;
    this.refused = refused;
    this.skirtCount = skirtCount;
    this.skirtsRefused = skirtsRefused;
    this.holeLeaves = holeLeaves;
  }
}

/**
 * The camera's frustum, built the reversed-aware way (`docs/REVERSED-DEPTH.md`), into a kept frustum and matrix: three's
 * `setFromProjectionMatrix` planes in three's own order and arithmetic (row 3 plus or less a row, or the depth row alone
 * for a reversed far plane, made unit as `Plane.normalize` makes it), written out here because its six `setComponents`
 * calls hand their numbers across a call (the portal flood measured 320 bytes a frame through it). Only integers cross
 * `lookPlane`.
 */
export function cameraFrustum(camera: THREE.PerspectiveCamera, m: THREE.Matrix4, out: THREE.Frustum): THREE.Frustum {
  m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const e = m.elements;
  const p = out.planes;
  lookPlane(p[0], e, 1, 0, -1);
  lookPlane(p[1], e, 1, 0, 1);
  lookPlane(p[2], e, 1, 1, 1);
  lookPlane(p[3], e, 1, 1, -1);
  if (camera.reversedDepth) {
    lookPlane(p[4], e, 0, 2, 1);
    lookPlane(p[5], e, 1, 2, -1);
  } else {
    lookPlane(p[4], e, 1, 2, -1);
    lookPlane(p[5], e, 1, 2, 1);
  }
  return out;
}

/** A plane of a column-major matrix: `base` times row 3 plus `sign` times row `row`, made unit. */
function lookPlane(plane: THREE.Plane, e: ArrayLike<number>, base: number, row: number, sign: number): void {
  const x = base * e[3] + sign * e[row];
  const y = base * e[7] + sign * e[4 + row];
  const z = base * e[11] + sign * e[8 + row];
  const w = base * e[15] + sign * e[12 + row];
  const inv = 1.0 / Math.sqrt(x * x + y * y + z * z);
  const n = plane.normal;
  n.x = x * inv;
  n.y = y * inv;
  n.z = z * inv;
  plane.constant = w * inv;
}

// ---------------------------------------------------------------- the choice kept over frames

/**
 * How far past the picture a kept choice looks (degrees at each side), and how far the eye may go from where it was made
 * (metres): together they say how long a choice lasts, and how many more pieces than the picture's own are drawn (about a
 * fifth over the game's worlds). Not feel, so no dial: were the card to charge over a tenth of a millisecond for those,
 * the two are narrowed together.
 *
 * Five degrees at the sides is worth 3.2 of any turn at the corners of a picture 2.4 to 1 and 60 degrees high (`take` works
 * it out): a look round at 60 degrees a second for a twentieth of a second. Four metres is small beside the shortest range, which is
 * longer by as much.
 */
export const KEEP_PAD = 5;
export const KEEP_SLACK = 4;
/** How far short of the reach a choice was made for the live one may fall before the pieces past it are worth a new one: a twentieth. */
export const KEEP_SHORT = 0.05;
/** The projection and the view together, for a choice's one read of them (`RingChoice.take`). */
const VIEW_PROJ = new THREE.Matrix4();

/**
 * The selection kept over frames: a choice made a little wider than the picture needs, held until the eye, the look or
 * anything it was made from leaves the margin. A kept piece finer than this frame would pick draws the same ground (the
 * vertex stage moves its vertices to the level their own distance wants, off this frame's eye); a coarser one would crack,
 * so every range is longer by the slack.
 *
 * What a choice holds past the picture: each side turned out by `KEEP_PAD` and moved out by `KEEP_SLACK`, the near and
 * far sides left out; `lod0`, `r1` and `r2` longer by the slack; and the reach by the slack and by what the slack's climb
 * lets it grow (`HORIZON_TUNE.heightReach`). `holds` asks a frame whether the choice stands; `take` sets `frustum` and
 * `ask`, which the selector is then run on. Pure of the scene, as the selector is.
 */
export class RingChoice {
  /** What the selector is run on: the view widened, and the ask with its ranges and its reach longer. */
  readonly frustum = new THREE.Frustum();
  readonly ask: RingAsk = { ex: 0.5, ey: 0.5, ez: 0.5, reach: 0.5, lod0: 0.5, levels: 1, morph: 0.5, edgeBand: 0.5, drop: 0.5, shiftX: 0.5, shiftZ: 0.5, cx0: 0, cz0: 0, cx1: 0, cz1: 0, finest: 0, r1: 0.5, r2: 0.5, pad: 0.5 };
  /** Choices made since the session began: how often it is chosen again, for the console. */
  made = 0;
  /** The camera's shape and its turn as the choice was made: the projection's sixteen numbers and the view matrix's. */
  private readonly shape = new Float64Array(16);
  private readonly look = new Float64Array(16);
  /** The least the two turns' product may come to (`take`), and the longest and shortest live reach the choice is good for. */
  private readonly most = new Float64Array(3);
  private pyr: MinMaxPyramid | null = null;
  private pyrMoved = 0;
  private hole: HoleGrid | null = null;
  private holeMoved = 0;

  /**
   * Whether the choice still holds all this frame's picture can show: each line a reason of its own to choose again, and a
   * number that is none (NaN) one too. The camera's matrices are this frame's (`stepAudio` brings them up to date before
   * the world is asked).
   */
  holds(camera: THREE.PerspectiveCamera, a: RingAsk, pyr: MinMaxPyramid | null, hole: HoleGrid): boolean {
    const k = this.ask;
    // The ground: another world's, or an edit of this one's; the chunks standing.
    if (pyr === null || pyr !== this.pyr || pyr.moved !== this.pyrMoved) return false;
    if (hole !== this.hole || hole.moved !== this.holeMoved) return false;
    // The eye past the slack.
    const dx = a.ex - k.ex;
    const dy = a.ey - k.ey;
    const dz = a.ez - k.ez;
    if (!(dx * dx + dy * dy + dz * dz <= KEEP_SLACK * KEEP_SLACK)) return false;
    // The reach past the one chosen for (the eye climbed over falling ground, the fog thinned), or well short of it.
    const most = this.most;
    if (!(a.reach <= most[1] && a.reach >= most[2])) return false;
    // The square the stream stands in, and every knob the walk reads.
    if (a.cx0 !== k.cx0 || a.cx1 !== k.cx1 || a.cz0 !== k.cz0 || a.cz1 !== k.cz1) return false;
    if (a.shiftX !== k.shiftX || a.shiftZ !== k.shiftZ || a.drop !== k.drop || a.edgeBand !== k.edgeBand) return false;
    if (a.levels !== k.levels || a.finest !== k.finest || a.pad !== k.pad) return false;
    if (a.lod0 + KEEP_SLACK !== k.lod0 || a.r1 + KEEP_SLACK !== k.r1 || a.r2 + KEEP_SLACK !== k.r2) return false;
    // The camera's shape: its zoom, its window, its near or far plane.
    const shape = this.shape;
    const p = camera.projectionMatrix.elements;
    for (let i = 0; i < 16; i++) if (p[i] !== shape[i]) return false;
    // The look turned past the allowance, about any axis: two turns' product sums to 1 + 2 cos of the angle between them.
    const look = this.look;
    const v = camera.matrixWorldInverse.elements;
    const same = v[0] * look[0] + v[1] * look[1] + v[2] * look[2] + v[4] * look[4] + v[5] * look[5] + v[6] * look[6] + v[8] * look[8] + v[9] * look[9] + v[10] * look[10];
    return same >= most[0];
  }

  /** A choice from this frame: `frustum` and `ask` made for the selector, and what `holds` compares kept. */
  take(camera: THREE.PerspectiveCamera, a: RingAsk, pyr: MinMaxPyramid | null, hole: HoleGrid): void {
    this.made++;
    this.pyr = pyr;
    this.pyrMoved = pyr === null ? 0 : pyr.moved;
    this.hole = hole;
    this.holeMoved = hole.moved;
    const k = this.ask;
    k.ex = a.ex;
    k.ey = a.ey;
    k.ez = a.ez;
    k.lod0 = a.lod0 + KEEP_SLACK;
    k.r1 = a.r1 + KEEP_SLACK;
    k.r2 = a.r2 + KEEP_SLACK;
    k.levels = a.levels;
    k.morph = a.morph;
    k.edgeBand = a.edgeBand;
    k.drop = a.drop;
    k.shiftX = a.shiftX;
    k.shiftZ = a.shiftZ;
    k.cx0 = a.cx0;
    k.cz0 = a.cz0;
    k.cx1 = a.cx1;
    k.cz1 = a.cz1;
    k.finest = a.finest;
    k.pad = a.pad;
    // The reach grows `heightReach` metres a metre of the eye's height (`reachRules`): the slack's climb takes it that far.
    const most = this.most;
    most[1] = a.reach + KEEP_SLACK * Math.max(0, HORIZON_TUNE.heightReach);
    most[2] = a.reach * (1 - KEEP_SHORT);
    k.reach = most[1] + KEEP_SLACK;
    const shape = this.shape;
    const look = this.look;
    const p = camera.projectionMatrix.elements;
    const v = camera.matrixWorldInverse.elements;
    for (let i = 0; i < 16; i++) {
      shape[i] = p[i];
      look[i] = v[i];
    }
    // Each side of the view turned out about the eye, toward the look, then moved out by the slack: every ray of a picture
    // whose corners are in front of a turned side is, wherever within the slack its eye stands.
    cameraFrustum(camera, VIEW_PROJ, this.frustum);
    const planes = this.frustum.planes;
    const fx = -v[2];
    const fy = -v[6];
    const fz = -v[10];
    const cosPad = Math.cos((KEEP_PAD * Math.PI) / 180);
    const sinPad = Math.sin((KEEP_PAD * Math.PI) / 180);
    let least = 1.5;
    for (let i = 0; i < 4; i++) {
      const plane = planes[i];
      const n = plane.normal;
      const s = n.x * fx + n.y * fy + n.z * fz;
      const c = Math.sqrt(1 - s * s);
      const x = n.x * cosPad + ((fx - s * n.x) / c) * sinPad;
      const y = n.y * cosPad + ((fy - s * n.y) / c) * sinPad;
      const z = n.z * cosPad + ((fz - s * n.z) / c) * sinPad;
      n.x = x;
      n.y = y;
      n.z = z;
      plane.constant = KEEP_SLACK - (x * a.ex + y * a.ey + z * a.ez);
      // What the turned side is worth at the picture's corners, the least of which is the allowance: the sine of the angle
      // from the corner's ray to the side. At the sides' middles it is the pad's; a corner is nearer.
      for (let q = 0; q < 4; q++) {
        const rx = ((q & 1 ? 1 : -1) + p[8]) / p[0];
        const ry = ((q & 2 ? 1 : -1) + p[9]) / p[5];
        const wx = v[0] * rx + v[1] * ry - v[2];
        const wy = v[4] * rx + v[5] * ry - v[6];
        const wz = v[8] * rx + v[9] * ry - v[10];
        const at = (x * wx + y * wy + z * wz) / Math.sqrt(wx * wx + wy * wy + wz * wz);
        if (at < least) least = at;
      }
    }
    // As the turns' product (`holds`), so a frame works out no angle. A corner past a turned side allows no turn at all.
    most[0] = least > 0 ? 1 + 2 * Math.sqrt(1 - least * least) : 4;
    // The near and far sides hold everything.
    planes[4].normal.set(0, 0, 0);
    planes[4].constant = 1;
    planes[5].normal.set(0, 0, 0);
    planes[5].constant = 1;
  }

  /**
   * The choice let go, and the next frame chooses again: its world is left (`HorizonField.dispose`; the choice lives as long
   * as the session, and a world's pyramid is some eight megabytes), or something else has written over the arrays it filled
   * (`benchSelect`).
   */
  drop(): void {
    this.pyr = null;
    this.hole = null;
  }
}
