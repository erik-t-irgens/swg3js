// The clouds' second density model (the GPU port's pass 3, the shape proof's preparation; `A:\swg3js\port\SHAPE-PROOF-W.md`):
// a cloud's body designed from the map and then eroded, beside today's model (`cloudShape.ts`' `shapeOf`, which cuts a noise
// at the map's cover). The owner switches between the two live (`PROFILE_LOOK.model`, 0 today's, 1 this): the march is built
// as a program of each (`cloudMarch.ts`' `marchP`, the shape proof's wiring, `A:\swg3js\port\scratch\shape-prep\WIRING.md`).
//
// What it does, from the published method (Schneider's "Nubis, Evolved", 2022, and "Nubis Cubed", 2023, as two readers took
// them from their pictures: `A:\swg3js\port\pass3-design\nubis-close\`), in our own words:
//   1. the profile at the point: each type's bottom curve times its top curve, by the point's height share of its own cloud's
//      column (the map's base to its top), blended over the layer's types by the map's weights before the function runs. The
//      bottom curve's first step is shared by every type (flat bases); the top curve is each type's own (a dome, a cauliflower,
//      an anvil's flat top, a slab);
//   2. times the map's graded cover: edge to heart, never "whole inside, a soft rim" (`cloudMap.ts`' third slice), spread near
//      an anvil's top by a power under one;
//   3. value erosion by one noise composite: wispy below each type's own band and billowy above it, finer toward the heart;
//      where the noise stands over the profile the cloud is eaten whole (an edge into wisps and fractus), where the profile is
//      near one nothing is taken (a heart stays solid);
//   4. a sharpening power after the erosion (1 keeps the linear softness of a ramp);
//   5. the density: times the type's own factor, the layer's, the cloud's own (the map's per-cloud scale) and the extinction
//      per metre;
//   6. the light by the body's depth, on top of today's light: the ambient falling with depth into the profile (creases and a
//      heart go dark in shade), and a glow of multiple scattering weighted by the profile, its extinction relaxed toward the
//      sun and deeper in.
// Opacity is extinction times path (Beer's law): a thin part (an edge, a wisp, a young small heap, a thin type) holds little
// density per metre, and a path deeper in crosses more and turns opaque, as a real cloud does. A thin type is see-through only
// along a short path: a 1.5 km cirrus deck straight up lets some half through, but seen from the ground at 25 degrees its path
// is 3.5 km and it lets 8 to 23% through where its grade is whole (24 to 43% at half), before each cloud's own scale (the
// shape proof's checker, summed by `profileAt`).
//
// Written over operations (`ShapeOps`, `cloudShape.ts`): plain numbers for the node tests and the map's twin (`SHAPE_NUM`), and
// three's shading language for the card (the march's `SHAPE_NODE`, the map's own node operations), so the card's graph is these
// functions themselves. Pure: no three here. Every number of look is a dial with its start and reason, the owner's to move.
// None is SWG's and none is Guerrilla's code: only their published methods, in our words.

import { CLOUD_TYPES, CLOUD_TYPE_COUNT, CLOUD_TYPE_VEC4, type CloudTypeId } from './cloudLayers.ts';
import type { ShapeOps } from './cloudShape.ts';

// ------------------------------------------------------------------------------------------------ the types' curves

/**
 * A type's vertical profile in this model, over the height share `hc` of its own cloud's column (0 at the cloud's base, 1 at
 * its top): the bottom curve is nought under the shared base step (`PROFILE_LOOK.baseStep`), `baseFloor` just over it, rising
 * to one by `baseRamp`; the top curve is one up to `topFrom`, easing to `topMid` by the column's top, where it is cut over the
 * last `topCut`. `wispyAt` is where in the column the erosion turns from wispy to billowy (over `PROFILE_LOOK.wispyBand` either
 * way); over one, never (a type that wisps throughout). The type's billowiness, erosion, anvil, density and thickness are its
 * row of `CLOUD_TYPE_TUNE` (`cloudLayers.ts`), shared with today's model.
 */
export interface ProfileCurves {
  baseFloor: number;
  baseRamp: number;
  topFrom: number;
  topMid: number;
  topCut: number;
  wispyAt: number;
  /**
   * The type's own cover lift, added to `PROFILE_LOOK.coverLift` (the same rule, `liftGradeOf`): over nought the graded cover is
   * lifted, under it lowered, the cloud's footprint drawn further in. For the fair comparison of the two models' amounts of
   * cloud at the same covers, type by type, since one lift for every type cannot match them all; its starts are measured (the
   * reasons at `PROFILE_TYPE_TUNE`), not his feel.
   */
  coverLift: number;
}

/**
 * Each type's curves, live (a dial moves a row in place; the card's copy is packed by `packProfileTypes`). The tables in the
 * 2022 talk's pictures (its top-type and bottom-type tables, E1-018 and E1-022) were read as: one hard step at every type's
 * base, then a long ramp up; each type's top its own, low for stratus, near the column's top for cumulus, middle types holding
 * grey bands. The starts below are ours, set so each type reads as itself with a graded cover under it.
 *
 * Each type's own `coverLift` is for the fair comparison of the two models' amounts of cloud at the same covers, measured on the
 * bench at one held moment, the cloud's share of the frame, today's against this model's (the shape proof's fixer, runs L1 and
 * L2 in `A:\swg3js\port\scratch\shape-proof-fix\`): one lift for every type cannot match them (`PROFILE_LOOK.coverLift`), since
 * this model draws its cumulus a quarter fuller than today's and its cirrus nearly twice as full. So:
 *  - cumulus −0.35: V2 (the close cumulus deck) 32.0% against today's 31.1 (39.6 at 0, 34.9 at −0.2); V1, the cumulus and
 *    stratocumulus bank, 48.9 and 51.7 against 46.4 and 49.6; IMG_1192 (the same bank) 49.0 against 46.4;
 *  - cirrus −0.6: his two cirrus stands move apart, IMG_1154 32.2 against 27.4 and IMG_1145 32.8 against 39.9 (49.2 and 66.9 at
 *    0, 37.0 and 51.9 at −0.4), so no one lift brings both within a tenth: at −0.6 each is some 18% off, one over and one under,
 *    the least of the two misses;
 *  - with these V5 (six decks) draws 94.8 against 91.2 and IMG_1187 (the stratocumulus deck) 55.5 against 53.5. The other
 *    types stay at 0, though the bench did measure some of them fuller than today's (the second check, run C1): V8, the
 *    altocumulus deck, 49.3 against 37.6; each type alone from the ground, altocumulus 66.3 against 52.6, cirrocumulus 34.0
 *    against 18.3, cirrostratus 62.0 against 50.0. They were left at 0 because the brief's fair comparison names only V1, V2,
 *    V5 and his four stands; a lift for them is the owner's to choose (these sliders) or the shape rebuild's.
 * The fixer's final run (`runs\F`, the march's thin-cloud floor in, `fStep`): V2 32.0 against 31.1, V1 48.9 and 51.7 against
 * 46.5 and 49.5, V5 94.8 against 91.2, IMG_1187 54.4 against 53.2, IMG_1192 48.9 against 46.4 (all within a tenth); IMG_1154
 * 33.1 against 27.4 (21% over) and IMG_1145 34.2 against 39.9 (14% under).
 */
export const PROFILE_TYPE_TUNE: Record<CloudTypeId, ProfileCurves> = {
  // A grey even sheet: a soft base firming over its lower third, held near whole to a flat top cut over its last tenth (a slab),
  // wispy through most of its depth.
  stratus: { baseFloor: 0.35, baseRamp: 0.3, topFrom: 0.6, topMid: 0.85, topCut: 0.1, wispyAt: 0.6, coverLift: 0 },
  // Rolls in a deck: a firm base, tops falling to half (flattened domes), billowy above its lower third.
  stratocumulus: { baseFloor: 0.5, baseRamp: 0.2, topFrom: 0.45, topMid: 0.45, topCut: 0.06, wispyAt: 0.3, coverLift: 0 },
  // A fair heap: a dark flat base dense within its lowest sixth, its top falling from three tenths of the column to a sixth by
  // its end (with the graded cover under it, a dome) and cut hard; wispy under 0.15, billowy above (the 2022 envelope's torn
  // wisps below, round lobes above).
  cumulus: { baseFloor: 0.6, baseRamp: 0.15, topFrom: 0.3, topMid: 0.15, topCut: 0.04, wispyAt: 0.15, coverLift: -0.35 },
  // The same heap grown tall: its density held higher further up (it stands straighter), a cauliflower cap.
  towering: { baseFloor: 0.65, baseRamp: 0.1, topFrom: 0.55, topMid: 0.35, topCut: 0.03, wispyAt: 0.12, coverLift: 0 },
  // The storm tower: dense to its anvil's flat top (the anvil's spread is the cover's, `PROFILE_LOOK.anvilPower`).
  cumulonimbus: { baseFloor: 0.7, baseRamp: 0.08, topFrom: 0.8, topMid: 0.8, topCut: 0.03, wispyAt: 0.1, coverLift: 0 },
  // The rain deck: a low floor under its base, which the noise eats into a ragged base and fractus, a soft deck top.
  nimbostratus: { baseFloor: 0.35, baseRamp: 0.25, topFrom: 0.6, topMid: 0.6, topCut: 0.12, wispyAt: 0.45, coverLift: 0 },
  // A thin, even middle sheet.
  altostratus: { baseFloor: 0.3, baseRamp: 0.35, topFrom: 0.5, topMid: 0.7, topCut: 0.1, wispyAt: 0.6, coverLift: 0 },
  // Small middle heaps: domed as cumulus, a little softer.
  altocumulus: { baseFloor: 0.5, baseRamp: 0.2, topFrom: 0.35, topMid: 0.25, topCut: 0.05, wispyAt: 0.25, coverLift: 0 },
  // Fibres of ice: thin, soft at both ends (fall streaks under them), wispy throughout.
  cirrus: { baseFloor: 0.15, baseRamp: 0.5, topFrom: 0.3, topMid: 0.35, topCut: 0.35, wispyAt: 2, coverLift: -0.6 },
  // High ripples of tiny cells.
  cirrocumulus: { baseFloor: 0.4, baseRamp: 0.3, topFrom: 0.35, topMid: 0.3, topCut: 0.15, wispyAt: 0.35, coverLift: 0 },
  // A high milky veil, wispy throughout.
  cirrostratus: { baseFloor: 0.2, baseRamp: 0.5, topFrom: 0.5, topMid: 0.6, topCut: 0.3, wispyAt: 2, coverLift: 0 },
};

/** Each curve's range (the console's clamps and a menu's sliders). */
export const PROFILE_CURVE_RANGE: Readonly<Record<keyof ProfileCurves, readonly [number, number]>> = {
  baseFloor: [0, 1],
  baseRamp: [0.001, 1],
  topFrom: [0, 1],
  topMid: [0, 1],
  topCut: [0.001, 1],
  wispyAt: [0, 2],
  coverLift: [-0.95, 8],
};

/**
 * The curves' uniform, `PROFILE_TYPE_VEC4` vec4 a type in `CLOUD_TYPES` order (the march's own array beside the types' table,
 * which it already blends by the map's weights):
 *
 *  c0 = (baseFloor, baseRamp, topFrom, topMid)
 *  c1 = (topCut, wispyAt, coverLift, 0)
 */
export const PROFILE_TYPE_VEC4 = 2;
export const PROFILE_TYPE_FLOATS = CLOUD_TYPE_COUNT * PROFILE_TYPE_VEC4 * 4;

/** The curves into the card's layout (`PROFILE_TYPE_FLOATS` numbers). Allocates nothing. */
export function packProfileTypes(out: Float32Array): void {
  for (let i = 0; i < CLOUD_TYPE_COUNT; i++) {
    const p = PROFILE_TYPE_TUNE[CLOUD_TYPES[i]];
    const o = i * PROFILE_TYPE_VEC4 * 4;
    out[o] = p.baseFloor;
    out[o + 1] = p.baseRamp;
    out[o + 2] = p.topFrom;
    out[o + 3] = p.topMid;
    out[o + 4] = p.topCut;
    out[o + 5] = p.wispyAt;
    out[o + 6] = p.coverLift;
    out[o + 7] = 0;
  }
}

/** Set a type's curves from the console (each held to its range): answers what was held or refused, in words. */
export function tuneProfileType(type: string, o: Record<string, unknown>): string[] {
  const said: string[] = [];
  if (!(type in PROFILE_TYPE_TUNE)) return [`${type} is not a type (${CLOUD_TYPES.join(', ')})`];
  const row = PROFILE_TYPE_TUNE[type as CloudTypeId] as unknown as Record<string, number>;
  for (const [k, v] of Object.entries(o)) {
    if (!(k in PROFILE_CURVE_RANGE)) {
      said.push(`${k} is not a profile curve (${Object.keys(PROFILE_CURVE_RANGE).join(', ')})`);
      continue;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      said.push(`${k} wants a number`);
      continue;
    }
    const [lo, hi] = PROFILE_CURVE_RANGE[k as keyof ProfileCurves];
    const c = v < lo ? lo : v > hi ? hi : v;
    if (c !== v) said.push(`${type}.${k} held to ${c} (its range ${lo} to ${hi})`);
    row[k] = c;
  }
  return said;
}

// ------------------------------------------------------------------------------------------------ the look's dials

/** The density models the switch chooses between: `PROFILE_LOOK.model` is the index. */
export const PROFILE_MODELS = ['today', 'profile'] as const;

/**
 * This model's dials (each with its start and reason; feel is the owner's). The look's own dials of today's model
 * (`CLOUD_LOOK`) are left as they are: switching models never moves today's look.
 */
export const PROFILE_LOOK = {
  /** Which density model the march draws: 0 today's (the start: nothing changes until he asks), 1 this one. */
  model: 0,
  /**
   * Extinction per metre at a density of one: 0.06, a fair cumulus heart's (a visibility of some 65 m), so a path 50 to 100 m
   * into a heap's heart is opaque (the brief's figure for real fair-weather cumulus) while its graded edges, its wisps and the
   * thin types stay see-through. Today's model reaches the same at its heart (0.04 at the rim times `coreLift` 1.5).
   */
  sigma: 0.06,
  /**
   * The base step every type shares, a share of its cloud's column: 0.02, so a 600 m heap's base firms within 12 m: flat
   * bases (the bottom table's one hard step for every type, and the hard lower edge of the 2023 profile's cross-section).
   */
  baseStep: 0.02,
  /**
   * A factor on each type's own `erosion` (`CLOUD_TYPE_TUNE`, shared with today's model): 1 as the types are set. With it whole
   * a cumulus's noise may take up to 0.55 of the profile, so any edge thinner than that is eaten through (today's caps at about
   * a third of its cut, `bite`).
   */
  erosion: 1,
  /** The half width of the turn from wispy to billowy about each type's `wispyAt`, a share of the column: 0.1, the 2022 envelope model's. */
  wispyBand: 0.1,
  /**
   * How soon the billows hand over to their finer channel as the profile rises, a power of the profile: 0.25 (the 2023 method's
   * quarter power), so just inside the skin the finer billows already carry the edge while the outermost fringe takes the
   * coarse ones. Wisps hand over linearly (finer toward the heart).
   */
  billowFine: 0.25,
  /**
   * The power the eroded density is raised to: 0.5, inside the 2023 talk's 0.3 to 0.6, so an edge firms within a few metres of
   * where the noise crosses (crisp billows) but less hard than the 2022 envelope's 0.27, which our coarser far steps would alias.
   * 1 keeps the linear ramp, today's softness (his "keep the soft edges" stays a choice).
   */
  sharpen: 0.5,
  /**
   * The anvil's window in a cloud's column and its power (a power under one lifts a low graded cover toward one, so the top
   * spreads past the tower's own footprint), as today's model starts them (the published method's: the coverage's power eased
   * from one to a half between seven and eight tenths of the height at a full anvil): 0.7, 0.8, 0.5. This model's own, so
   * moving them never moves today's look.
   */
  anvilFrom: 0.7,
  anvilTo: 0.8,
  anvilPower: 0.5,
  /**
   * The body the noise erodes (2 December, the owner's go after the inventory: one shape, Guerrilla's order). 0: the map's
   * graded cover times the type's height curve, the shape proof's body, whose footprint is as wide at every height as the map's
   * (a drum standing on a glass table). 1: Nubis 2015's order, as today's model cuts it: today's 3D base shape (the shape
   * volume's Perlin-Worley, dilated by its Worley octaves for a billowy type) times the type's height curve, and the graded
   * cover cut AFTER it (`(shaped − (1 − grade)) / grade`, times the grade), so a cloud narrows wherever its curve falls (toward
   * its base and its top: domes rather than drums) and its outline carries the base shape's 128 to 512 m lobes. Between, a blend.
   * Starts at 0 so nothing moves until he picks it in the lab ('guerrilla' on its density row).
   */
  body: 0,
  // ---- the light by the body's depth (on top of today's light: the march multiplies its ambient by `ambientDepthOf` and adds
  //      `depthGlowOf` to its octaves)
  /**
   * How much the ambient falls with depth into the profile: 1, the method's whole (the 2022 talk's ambient alone, E1-050 to
   * E1-052: billow tops stay sky-lit while creases between lobes and the heart go dark, so a shaded side reads in lobes). 0: the
   * ambient as today's model takes it.
   */
  ambientDepth: 1,
  /** The ambient as (1 − profile) to this power: 0.5, the method's square root. */
  ambientPower: 0.5,
  /**
   * The least of the ambient kept at a heart: 0.15, light from the sides and the ground our map's graded profile does not know
   * (Guerrilla's profile is a distance from the surface, ours a share of a heap's rank over its cut), so a deep heart in shade is
   * dark grey, not black. 0 is the method's.
   */
  ambientLeast: 0.15,
  /**
   * The glow of multiple scattering weighted by the profile, a share of the sun's light at the sample per unit of the first
   * octave's phase: 1, about one of today's octaves at a heart (the 2022 talk's E1-044 against E1-045: with the term a heap's
   * heart is lit cloud, without it a grey hole). 0: none, today's light alone.
   */
  glow: 1,
  /** The glow by the profile to this power: 1, linear in the depth into the profile (the method's "the deeper inside, the more"). */
  glowPower: 1,
  /** The glow at a layer's base against its top (eased up the layer): 0.6, the octaves' own ramp (`CLOUD_LOOK.octaveBase`), for the same reason. */
  glowBase: 0.6,
  /**
   * The glow's extinction toward the light, a share of the light march's optical depth: a quarter looking away from the sun, and
   * toward it from a quarter at the edge to a twentieth deep inside (the 2023 talk's relaxed curve, "a flashlight behind a thick
   * sheet of cotton"): 0.25 and 0.05.
   */
  relaxAway: 0.25,
  relaxToward: 0.05,
  // ---- the shape proof's wiring (the march reads these; `profileAt` and the light terms do not)
  /**
   * Metres the noise composite repeats over (`cloudNoise.ts`' composite volume, 128 texels a side): 300, so its coarse billows
   * (three cells a tile) are some 100 m, their octaves 50 and 25 m, and its finer billows 75 m: the readers' 2022 sky (billows
   * of 25 to 100 m on heaps of 1 to 2 km, E1-019) and 2023's 100 m tile (C-081) against today's billows of 130 to 500 m. His eye
   * picks the value; the read's level follows the pixel's footprint whatever it is.
   */
  noiseTile: 300,
  /**
   * The graded cover lifted (over nought) or lowered (under it), in this model alone and every type at once, added to each type's
   * own (`ProfileCurves.coverLift`; the rule is `liftGradeOf`'s: under nought the outer share of every grade is taken, the
   * cloud's footprint drawn further in, as a lower cover draws it). Meant for a fair comparison of the two models' amounts of
   * cloud at the same covers (the climates were fitted to today's map), not his feel. Measured on the bench at one held moment,
   * the cloud's share of the frame, today's against this model's: this model draws more cloud than today's at every view, the
   * opposite of the preparation's caution. With no lift: V1 50.3 and 52.6% against today's 46.4 and 49.6, V5 95.1 against 91.2,
   * his stands IMG_1187 55.0 against 53.8 and IMG_1192 50.3 against 46.4 (within a tenth); V2 39.6 against 31.1 and the cirrus
   * stands IMG_1154 49.2 against 27.4 and IMG_1145 66.9 against 39.9 (not). One lift for every type cannot close both: the
   * first rule of this side (the grade to a power, which only thinned the rim) moved V2 to 35.6 at −0.8 and the cirrus to 49.4
   * and 68.2 (the shape proof's notes, step 7), and the map's `gradeReach` at 3 to 35.7, 44.4 and 63.1 (its checker's run). So
   * the start is 0 and the two types that differ have their own lifts (`PROFILE_TYPE_TUNE`'s reasons).
   */
  coverLift: 0,
  /**
   * How near an empty point stands to where the eroded density begins, for the march's approach (the static wave's walk again
   * in approach steps near a cloud): the profile less the noise's bite over this band, the margin `cloudNear` counts in (today's
   * model counts widths of its cover cut's band). 0.3: some 200 m at an ordinary heap's edge, where the grade climbs from its
   * rim to its heart over a heap's radius; wider walks more, narrower lets a far step graze an edge and leave the held dots.
   * Measured on the bench (the shape proof's notes): the grain's 99th at 0.15 / 0.3 / 0.6, V2 7.12 / 6.55 / 6.36, rain-clear
   * 9.44 / 8.97 / 8.85, the cumulus alone from the ground 9.16 / 9.20 / 10.50, the cirrocumulus 6.25 / 6.10 / 6.11, against the
   * profile's own render of fine steps 5.46, 7.68, 8.02 and 4.93; 0.6 buys little more and walked a flicker of 29 once.
   * The march's sampling, not a look.
   */
  nearBand: 0.3,
  /**
   * Today's inner glow (`CLOUD_LOOK.glow`) as a share in this model, beside the glow by depth (`glow`): both brighten a heart
   * toward the sun, so it starts at a half (WIRING section 4) and he judges both. 1 is today's whole.
   */
  todayGlow: 0.5,
  /**
   * Metres from the lens past which this model's program holds each pixel's jitter still (today's `CLOUD_TUNE.jitterHoldFrom`,
   * 250, Nubis Cubed's: nearer, the jitter walks each frame and the history averages it). This model's near cloud carries the
   * composite's finer billows, and in flight mode (every pixel marched each frame, a short history) the walked jitter on it
   * flickered past the static wave's gate inside a deck: 2.85 and 2.61 levels at the 99th at the bench's altocumulus and
   * stratocumulus flight stills, held everywhere 0.84 and 0.72 (the shape proof's notes, the flight flicker's experiments; the
   * finer noise, the sharpening and the noise's level each moved it little). Held everywhere the flown passes in this model
   * ghost as they do walked (over 6 L*: V6 0.05 against 0.04, the gap 1.07 against 1.07, the pod 0.48 against 0.49, Kachirho
   * 0.34 against 0.30), so it starts at 0, held at every distance. The march's sampling, not a look. Measured again by the shape
   * proof's fixer with the noise floored by the step (`stepMip`): walked within 250 m those two stills still flicker 2.59 and
   * 2.17 (1.74 and 1.90 with `stepMip` 0), and the near heaps' frozen dots in flight do not change (the cumulus flight still
   * 8.40 L* from its fine-stepped render held, 8.38 walked): those dots are the shared stride over clear map (`clearMostFlight`
   * 900 m), which steps over parts of a heap at the same pixels every frame once the jitter is held; with the fine render's
   * strides alone (`clearMost` and `clearMostFlight` 60) the same still stands 1.07 L* from it. The brief keeps the strides
   * shared, so the dots are reported, not mended here; and those strides cost the profile 2.38 to 2.42 ms in flight on High
   * (today's 2.56 to 2.63), over its 2.0, so they are no trade either. The owner's pick after the flight stride was measured:
   * `clearMostFlight` 150, which takes that still to 2.83 L* (its reason in `cloudTune.ts`).
   */
  holdFrom: 0,
  /**
   * How much finer than the march's own step the composite may be read at a lit sample, in levels: its level is the larger of
   * the pixel's footprint's (the static wave's rule) and the step's length's less this many (the 2023 readers' correction,
   * `cubed.md` S2: by the pixel, the step only as a floor, its bias starting at 2). Near the lens the pixel's footprint is under
   * a metre while a step is metres to tens of metres, so read at the footprint alone the composite's metre-scale billows are
   * sampled once a step: a speckle on near cloud that moves with the camera. The march's sampling, not a look; 12 reads by the
   * footprint alone. Within the fine walk the step is the walk's own before a thin cloud lengthens it (the march's `fStep`).
   * The shape proof's fixer measured the trade at the stills whose grain stood over its fine render's plus one (V2, V3,
   * rain-clear, the cumulus, altocumulus and cirrocumulus alone, the showers strip): at 2 four of fourteen over, at 1 five of
   * eighteen, at 0 one of fourteen, but at 0 the composite is read at the step's own scale and the picture moves 2.4 to 3.2 L*
   * from the fine render (V2, V3, the cumulus) against 0.9 to 1.1 at 2. Those misses are the shared stride over clear map with
   * the held jitter (with the fine render's strides, `clearMost` 60 and `grow` 0.003, the cumulus and altocumulus alone stand
   * 0.2 L* from it, grain within it), so the start stays the readers' 2, the detail kept, and the misses are reported. Those
   * strides are no trade on High: with them the profile costs 2.38 to 2.42 ms in flight and today's 2.56 to 2.63 (the gate
   * 2.0). The final run against its own fine render: within it at 44 of 53 stills and frames, over by 0.13 to 0.63 at eight
   * (V2, IMG_1145, rain-clear, the altocumulus and cirrocumulus alone, three showers frames) and 1.29 at the cumulus in flight.
   */
  stepMip: 2,
};

/** The dials' ranges (the console's clamps and a menu's sliders). */
export const PROFILE_LOOK_RANGE: Readonly<Record<keyof typeof PROFILE_LOOK, readonly [number, number]>> = {
  model: [0, 1],
  sigma: [0.002, 0.4],
  baseStep: [0.001, 0.3],
  erosion: [0, 3],
  wispyBand: [0.01, 0.5],
  billowFine: [0.05, 4],
  sharpen: [0.1, 1],
  anvilFrom: [0, 0.99],
  anvilTo: [0.01, 1],
  anvilPower: [0.05, 1],
  body: [0, 1],
  ambientDepth: [0, 1],
  ambientPower: [0.05, 4],
  ambientLeast: [0, 1],
  glow: [0, 8],
  glowPower: [0.1, 4],
  glowBase: [0, 1],
  relaxAway: [0.01, 1],
  relaxToward: [0.005, 1],
  noiseTile: [25, 4000],
  coverLift: [-0.95, 8],
  nearBand: [0.01, 1],
  todayGlow: [0, 2],
  holdFrom: [0, 20000],
  stepMip: [0, 12],
};

/** Set this model's dials from the console (each held to its range; `model` taken whole): answers what was held or refused, in words. */
export function tuneProfile(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (!(k in PROFILE_LOOK)) {
      said.push(`${k} is not a profile dial (${Object.keys(PROFILE_LOOK).join(', ')})`);
      continue;
    }
    // The switch also takes its words: 'today' or 'profile'.
    const n = k === 'model' && typeof v === 'string' ? PROFILE_MODELS.indexOf(v as (typeof PROFILE_MODELS)[number]) : v;
    if (typeof n !== 'number' || !Number.isFinite(n) || (k === 'model' && n < 0)) {
      said.push(k === 'model' ? `model wants ${PROFILE_MODELS.map((m, i) => `${i} or '${m}'`).join(', ')}` : `${k} wants a number`);
      continue;
    }
    const [lo, hi] = PROFILE_LOOK_RANGE[k as keyof typeof PROFILE_LOOK];
    let c = n < lo ? lo : n > hi ? hi : n;
    if (k === 'model') c = Math.round(c);
    if (c !== n) said.push(`${k} held to ${c} (its range ${lo} to ${hi})`);
    (PROFILE_LOOK as Record<string, number>)[k] = c;
  }
  return said;
}

/** The look's numbers as the profile reads them, numbers or a graph's uniforms. */
export interface ProfileLook<N> {
  sigma: N;
  baseStep: N;
  erosion: N;
  wispyBand: N;
  billowFine: N;
  sharpen: N;
  anvilFrom: N;
  anvilTo: N;
  anvilPower: N;
  ambientDepth: N;
  ambientPower: N;
  ambientLeast: N;
  glow: N;
  glowPower: N;
  glowBase: N;
  relaxAway: N;
  relaxToward: N;
  /** `PROFILE_LOOK.body`: 0 the footprint's body, 1 Guerrilla's order (the base shape times the curve, the cover cut after). */
  body?: N;
}

/** The look's dials as numbers (the tests' and every pure twin's). */
export function profileLookNumbers(out?: ProfileLook<number>): ProfileLook<number> {
  const L = PROFILE_LOOK;
  const o = out ?? { sigma: 0, baseStep: 0, erosion: 0, wispyBand: 0, billowFine: 0, sharpen: 1, anvilFrom: 0, anvilTo: 0, anvilPower: 1, ambientDepth: 0, ambientPower: 0, ambientLeast: 0, glow: 0, glowPower: 1, glowBase: 0, relaxAway: 0, relaxToward: 0 };
  o.sigma = L.sigma;
  o.baseStep = L.baseStep;
  o.erosion = L.erosion;
  o.wispyBand = L.wispyBand;
  o.billowFine = L.billowFine;
  o.sharpen = L.sharpen;
  o.anvilFrom = L.anvilFrom;
  o.anvilTo = L.anvilTo;
  o.anvilPower = L.anvilPower;
  o.ambientDepth = L.ambientDepth;
  o.ambientPower = L.ambientPower;
  o.ambientLeast = L.ambientLeast;
  o.glow = L.glow;
  o.glowPower = L.glowPower;
  o.glowBase = L.glowBase;
  o.relaxAway = L.relaxAway;
  o.relaxToward = L.relaxToward;
  o.body = L.body;
  return o;
}

// ------------------------------------------------------------------------------------------------ the profile at a point

/**
 * A type's profile blended over a layer's types by their weights at a point: its curves (`PROFILE_TYPE_TUNE`, the card's
 * `c0`, `c1`) and its slots of the types' table (`CLOUD_TYPE_TUNE`: the march's blended `q0` to `q2` already hold them).
 */
export interface ProfileType<N> {
  baseFloor: N;
  baseRamp: N;
  topFrom: N;
  topMid: N;
  topCut: N;
  wispyAt: N;
  /** 0 wispy to 1 billowy: the most the erosion turns billowy above `wispyAt` (the types' `billow`). */
  billow: N;
  /** How far the noise may eat the profile (the types' `erosion`, times `PROFILE_LOOK.erosion`). */
  erosion: N;
  /** The anvil's spread (the types' `anvil`). */
  anvil: N;
  /** The types' density factor (`density`: cirrus and altostratus thin, nimbostratus and cumulonimbus dense). */
  density: N;
  /** The cloud's column as a share of the layer (the types' thickness over the tallest of the layer's, `ShapeProfile.reach`). */
  reach: N;
}

/** A fresh blended record (numbers). */
export function newProfileType(): ProfileType<number> {
  return { baseFloor: 0, baseRamp: 1, topFrom: 0, topMid: 1, topCut: 0.1, wispyAt: 0.5, billow: 0, erosion: 0, anvil: 0, density: 1, reach: 1 };
}

/**
 * A blended record of numbers from the two packed tables (`packProfileTypes`' and `packTypes`', `cloudLayers.ts`) at type
 * slots `t0` to `t2` and weights `w0` to `w2` (the march's blend, on the card `vec4`s of the same slots).
 */
export function blendProfileType(curves: Float32Array, types: Float32Array, t0: number, t1: number, t2: number, w0: number, w1: number, w2: number, out: ProfileType<number>): ProfileType<number> {
  const C = PROFILE_TYPE_VEC4 * 4;
  const V = CLOUD_TYPE_VEC4 * 4;
  const c = (k: number): number => curves[t0 * C + k] * w0 + curves[t1 * C + k] * w1 + curves[t2 * C + k] * w2;
  const v = (k: number): number => types[t0 * V + k] * w0 + types[t1 * V + k] * w1 + types[t2 * V + k] * w2;
  out.baseFloor = c(0);
  out.baseRamp = c(1);
  out.topFrom = c(2);
  out.topMid = c(3);
  out.topCut = c(4);
  out.wispyAt = c(5);
  out.anvil = v(3);
  out.billow = v(5);
  out.erosion = v(6);
  out.density = v(8);
  out.reach = v(11) / Math.max(Math.max(types[t0 * V + 11], types[t1 * V + 11]), Math.max(types[t2 * V + 11], 1));
  return out;
}

/** Everything the profile reads at one point of one layer. */
export interface ProfileIn<N> {
  /** The point's height share from its cloud's own base (the map's base) to the layer's top, as the march's `h` (`heapShareOf`). */
  h: N;
  /** The map's cell top (the first slice's a): the cloud's column as a share of the types' (`reach`). */
  top: N;
  /** The map's graded cover, edge to heart, 0 to 1 (the third slice's r). */
  grade: N;
  /** The map's per-cloud density scale, decoded (the third slice's g times `PROFILE_SCALE_ENC`). */
  cloudScale: N;
  /** The layer's own density factor (s0.z). */
  layerDensity: N;
  /**
   * The noise composite's four channels, each 0 to 1 and HIGH WHERE THE NOISE TAKES CLOUD AWAY: a coarse and a finer wispy
   * channel, a coarse and a finer billowy one (for a billowy Worley, its inverse: high between the billows). Until the
   * composite volume is baked, the march may hand today's detail octaves (their sum as is for the wisps, one less it for the
   * billows, as `shapeOf` turns them).
   */
  wispy: N;
  wispyFine: N;
  billowy: N;
  billowyFine: N;
  /**
   * Today's 3D base shape at the point, 0 to 1, HIGH WHERE THERE IS CLOUD (the shape volume read in the layer's own frame: its
   * Perlin-Worley dilated by the Worley octaves for a billowy type, their octaves alone for a wispy one, as `shapeOf` makes
   * `low`). Read only where the look's `body` asks for Guerrilla's order; absent, the body is the footprint's whatever `body` says.
   */
  base?: N;
}

/** What the profile hands back at a point (a record the caller keeps). */
export interface ProfileAt<N> {
  /** The height share of the cloud's own column, 0 at its base to 1 at its top. */
  hc: N;
  /** The type's vertical profile there (bottom curve times top curve). */
  vertical: N;
  /** The dimensional profile: the vertical profile times the graded cover (spread near an anvil). What the light reads. */
  dim: N;
  /** How much the noise takes there (its composite times the type's erosion). */
  bite: N;
  /** The profile value-eroded by the noise: nought where the noise stands over it, one at a whole heart. */
  eroded: N;
  /** After the sharpening power, 0 to 1. */
  density: N;
  /** The extinction per metre: the density times the type's, the layer's and the cloud's own factors and `sigma`. */
  sigma: N;
}

/** A fresh answer record (numbers). */
export function newProfileAt(): ProfileAt<number> {
  return { hc: 0, vertical: 0, dim: 0, bite: 0, eroded: 0, density: 0, sigma: 0 };
}

/** Counted at each call of `profileAt`, `mapGradeOf` and `mapScaleOf`, so a node test can see both paths go through them. */
export const PROFILE_CALLS = { numbers: 0, graph: 0, mapNumbers: 0, mapGraph: 0 };

/** One where `x` is over nought, nought at nought (and under): a gate that keeps an answer exactly nought where its input is. */
export function gateOf<N>(o: ShapeOps<N>, x: N): N {
  return o.clamp01(o.mul(x, o.k(1e8)));
}

/** The bottom curve at `hc`: nought under the shared base step, `baseFloor` over it, rising to one by `baseRamp`. */
export function bottomOf<N>(o: ShapeOps<N>, look: ProfileLook<N>, t: ProfileType<N>, hc: N): N {
  const step = o.smoothstep(o.k(0), o.max(look.baseStep, o.k(1e-4)), hc);
  const ramp = o.mix(t.baseFloor, o.k(1), o.smoothstep(o.k(0), o.max(t.baseRamp, o.k(1e-3)), hc));
  return o.mul(step, ramp);
}

/** The top curve at `hc`: one up to `topFrom`, easing to `topMid` by the column's top, cut over its last `topCut`; nought at and past one. */
export function topOf<N>(o: ShapeOps<N>, t: ProfileType<N>, hc: N): N {
  const one = o.k(1);
  const fall = o.sub(one, o.mul(o.sub(one, t.topMid), o.smoothstep(t.topFrom, o.max(one, o.add(t.topFrom, o.k(1e-3))), hc)));
  const cut = o.sub(one, o.smoothstep(o.sub(one, o.max(t.topCut, o.k(1e-3))), one, hc));
  return o.mul(fall, cut);
}

/** The type's vertical profile at `hc`: bottom curve times top curve. */
export function verticalOf<N>(o: ShapeOps<N>, look: ProfileLook<N>, t: ProfileType<N>, hc: N): N {
  return o.mul(bottomOf(o, look, t, hc), topOf(o, t, hc));
}

/** The height share of the cloud's own column: the point's share of the layer over the map's top times the types' reach (as `shapeOf`'s). */
export function columnShareOf<N>(o: ShapeOps<N>, h: N, top: N, reach: N): N {
  return o.clamp01(o.div(h, o.max(o.mul(top, reach), o.k(0.02))));
}

/**
 * How much the noise takes at a point: the composite turned from wispy to billowy about the type's own band (by `billow` at
 * most: a type that never billows wisps throughout), each finer toward the heart (the wisps linearly in the profile, the
 * billows by its `billowFine` power), times the type's erosion and the look's factor.
 */
export function biteOf<N>(o: ShapeOps<N>, look: ProfileLook<N>, t: ProfileType<N>, s: ProfileIn<N>, hc: N, dim: N): N {
  const band = o.max(look.wispyBand, o.k(1e-3));
  const billowW = o.mul(o.smoothstep(o.sub(t.wispyAt, band), o.add(t.wispyAt, band), hc), t.billow);
  const d = o.clamp01(dim);
  const wisp = o.mix(s.wispy, s.wispyFine, d);
  const billo = o.mix(s.billowy, s.billowyFine, o.pow(o.max(d, o.k(1e-6)), look.billowFine));
  return o.clamp01(o.mul(o.mul(o.mix(wisp, billo, billowW), t.erosion), look.erosion));
}

/** Value erosion: the profile carried from [bite, 1] to [0, 1], nought (eaten whole) where the noise's bite stands over it. */
export function valueErodeOf<N>(o: ShapeOps<N>, dim: N, bite: N): N {
  return o.clamp01(o.div(o.sub(dim, bite), o.max(o.sub(o.k(1), bite), o.k(1e-4))));
}

/** The sharpening power on an eroded density, exactly nought where it is nought (a power of one gives it back to the bit). */
export function sharpenOf<N>(o: ShapeOps<N>, x: N, power: N): N {
  return o.mul(o.pow(o.max(x, o.k(1e-8)), power), gateOf(o, x));
}

/**
 * The cloud at a point of a layer in this model, into `out`: `s` the point's inputs, `t` the layer's types blended at the point's
 * weights, `look` the dials. Its `sigma` is the extinction per metre the march sums (nought outside the column and wherever the
 * noise eats the profile whole), its `dim` what the light by depth reads.
 */
export function profileAt<N>(o: ShapeOps<N>, s: ProfileIn<N>, t: ProfileType<N>, look: ProfileLook<N>, out: ProfileAt<N>): ProfileAt<N> {
  if ((o as unknown as { k(v: number): unknown }).k(1) === 1) PROFILE_CALLS.numbers++;
  else PROFILE_CALLS.graph++;
  const one = o.k(1);
  // 1. The height share of the cloud's own column, and the type's vertical profile there.
  const hc = columnShareOf(o, s.h, s.top, t.reach);
  const vertical = verticalOf(o, look, t, hc);
  // 2. Times the graded cover, spread near an anvil's top by a power under one (a low grade lifted toward one), kept exactly
  //    nought where the map lays nothing.
  const spread = o.mul(t.anvil, o.smoothstep(look.anvilFrom, o.max(look.anvilTo, o.add(look.anvilFrom, o.k(1e-3))), hc));
  const grade = o.mul(o.pow(o.max(s.grade, o.k(1e-4)), o.mix(one, look.anvilPower, spread)), gateOf(o, s.grade));
  //    Or Guerrilla's order (`body`): the base shape times the curve, then the cover cut after it (Nubis 2015's remap of the
  //    shaped noise from [1 − cover, 1] to [0, 1], times the cover), so the cloud narrows wherever its curve falls rather than
  //    standing the map's footprint at every height. Nought where the map lays nothing (the cut over a nought grade is nought).
  const flat = o.mul(vertical, grade);
  const dim = s.base === undefined || look.body === undefined ? flat : o.mix(flat, o.mul(o.clamp01(o.div(o.sub(o.mul(s.base, vertical), o.sub(one, grade)), o.max(grade, o.k(1e-3)))), grade), look.body);
  // 3. Value erosion by the noise composite (wispy below the type's band, billowy above, finer toward the heart).
  const bite = biteOf(o, look, t, s, hc, dim);
  const eroded = valueErodeOf(o, dim, bite);
  // 4. The sharpening power.
  const density = sharpenOf(o, eroded, look.sharpen);
  // 5. The extinction per metre: the type's, the layer's and the cloud's own factors.
  const sigma = o.mul(o.mul(o.mul(o.mul(density, t.density), s.layerDensity), s.cloudScale), look.sigma);
  out.hc = hc;
  out.vertical = vertical;
  out.dim = dim;
  out.bite = bite;
  out.eroded = eroded;
  out.density = density;
  out.sigma = sigma;
  return out;
}

// ------------------------------------------------------------------------------------------------ the march's own reads of it

/**
 * The graded cover lifted or lowered (`PROFILE_LOOK.coverLift` plus the type's own, `ProfileCurves.coverLift`), a lift of
 * nought giving the grade back, nought kept nought (nothing passes the cover's footprint), one kept one, never falling:
 *   - over nought, `1 − (1 − g)^(1 + lift)`: near the rim the grade times `1 + lift`, so the eroded edge stands further out;
 *   - under nought, the cover lowered: `(g + lift) / (1 + lift)`, held to nought, so the outer `−lift` of every grade is taken
 *     and the cloud's footprint is drawn further in, as a lower cover draws it (a lift of −0.3 starts each grade where it stood
 *     at 0.3). The first shape of this side (the grade to a power, as over nought) only thinned the rim, which the erosion then
 *     ate into a speckle, and moved the cloud's share of the frame by a few points (the shape proof's notes, step 7).
 * Both are worked every time (the lift's two sides each the grade itself at the other's), so the card takes no branch.
 */
export function liftGradeOf<N>(o: ShapeOps<N>, grade: N, lift: N): N {
  const g = o.clamp01(grade);
  const one = o.k(1);
  const up = o.max(lift, o.k(0));
  const down = o.max(o.min(lift, o.k(0)), o.k(-0.95));
  const lifted = o.sub(one, o.pow(o.max(o.sub(one, g), o.k(0)), o.add(one, up)));
  const lowered = o.clamp01(o.div(o.add(lifted, down), o.add(one, down)));
  return o.mul(lowered, gateOf(o, g));
}

/**
 * The profile's margin for the march's approach (the static wave's `ShapeExtra.margin` in today's model): how far a point stands
 * from where its eroded density begins, the profile `dim` less the noise's `bite` over `band` (under nought outside, nought at
 * the eroded edge, over nought inside); far (−8, today's start for "no cloud near") where the point is outside its cloud's own
 * column or the map lays no grade, so clear sky and the air over a heap's top are never "near" however low the noise stands.
 */
export function profileMarginOf<N>(o: ShapeOps<N>, dim: N, bite: N, inside: N, band: N): N {
  const m = o.div(o.sub(dim, bite), o.max(band, o.k(1e-3)));
  return o.add(o.k(-8), o.mul(o.add(m, o.k(8)), inside));
}

/**
 * The full density's answer carries the light's depth into the profile beside the height share (the lesson "a density that
 * must say more packs it into the answer it has"): `floor(dim · 1023) + min(hw, 0.9999)`, the profile's extinction-weighted
 * mean depth in its whole part (1/1023 steps) and the height share in its fraction; read back by `dimOfPacked` and `hwOfPacked`.
 */
export const PROFILE_DIM_STEPS = 1023;
export function packDimHwOf<N>(o: ShapeOps<N>, floor: (x: N) => N, dim: N, hw: N): N {
  return o.add(floor(o.mul(o.clamp01(dim), o.k(PROFILE_DIM_STEPS))), o.min(o.max(hw, o.k(0)), o.k(0.9999)));
}

// ------------------------------------------------------------------------------------------------ the light by depth

/** e to a power, over the shape's operations (which hold `pow` and no `exp`). */
function expOf<N>(o: ShapeOps<N>, x: N): N {
  return o.pow(o.k(Math.E), x);
}

/**
 * The ambient's share at a sample by its depth into the profile (`dim`): `(1 − dim)^ambientPower`, kept over `ambientLeast`,
 * eased in by `ambientDepth` (0: one, the ambient as today's light takes it). The march multiplies its ambient by this, on top
 * of today's terms (the belly, the column above, the sun-side borrow).
 */
export function ambientDepthOf<N>(o: ShapeOps<N>, look: ProfileLook<N>, dim: N): N {
  const open = o.pow(o.max(o.sub(o.k(1), o.clamp01(dim)), o.k(1e-8)), look.ambientPower);
  return o.mix(o.k(1), o.mix(look.ambientLeast, o.k(1), open), look.ambientDepth);
}

/**
 * The glow of multiple scattering weighted by the profile at a sample: `glow · dim^glowPower · e^(−τ · relax) · mix(glowBase, 1,
 * h)`, its extinction relaxed to `relaxAway` of the light march's optical depth `tau` looking away from the light and, looking
 * toward it (`c` the cosine between the light's way and the view's), from that at the edge to `relaxToward` deep inside. A share
 * of the light at the sample, like an octave's fall: the march adds it times the first multiple-scattering octave's phase.
 * Nought at the rim (where the profile is nought), so the dark edges stay dark.
 */
export function depthGlowOf<N>(o: ShapeOps<N>, look: ProfileLook<N>, dim: N, h: N, tau: N, c: N): N {
  const d = o.clamp01(dim);
  const ahead = o.mul(o.add(c, o.k(1)), o.k(0.5));
  const relax = o.mix(look.relaxAway, o.mix(look.relaxAway, look.relaxToward, d), ahead);
  const depth = o.mul(o.pow(o.max(d, o.k(1e-8)), look.glowPower), gateOf(o, d));
  return o.mul(o.mul(o.mul(look.glow, depth), expOf(o, o.mul(o.mul(tau, relax), o.k(-1)))), o.mix(look.glowBase, o.k(1), o.clamp01(h)));
}

// ------------------------------------------------------------------------------------------------ the map's two channels

/**
 * The third slice's encoding of the per-cloud density scale: the scale over this, 0 to 1 in RGBA8 (a step of about 0.016).
 * 4: the most the scale's starts make is about 3.9 (a tall tower, at the top of its spread, raining). Not a dial: the slice's.
 */
export const PROFILE_SCALE_ENC = 4;

/** The map's numbers at a texel the two channels are worked from (the twin's `TexelOut` fields; the card's own variables). */
export interface ProfileMapIn<N> {
  /** The heap field's rank here (`US`, held `RANK_END` inside its ends), and the sheet's (`n`); nought where none is laid. */
  heapRank: N;
  sheetRank: N;
  /** The cut (one less the cascade's local cover) and each cut's soft band (the heaps' `ed`, the sheet's `wd`). */
  cut: N;
  heapBand: N;
  sheetBand: N;
  /** How cellular the layer's types are here (their weights' `cells`). */
  cells: N;
  /** The map's cover before the places that force their weather took their say, and after (the first slice's r). */
  coverPre: N;
  cover: N;
  /**
   * The heap's own size rank: the highest cone's apex ranked through the heap table as the heaps' rank is (`US`'s rule), so its
   * size, constant across the heap, is how far its apex stands over the cut.
   */
  rankA: N;
  /** That heap's own seeded draw, 0 to 1 (its lattice point's hash drawn again). */
  unitA: N;
  /**
   * How far the highest cone stands over the next, by the crease's width: 0 on the seam between two heaps, 1 well inside one.
   * The heap's own numbers fade to the place's own toward the seam, where the highest cone changes hands, so nothing jumps there
   * (nor where three heaps meet).
   */
  seam: N;
  /** The living group's rank (`U3`): the sheet's slow spread. */
  group: N;
  /** The cell's top share (the first slice's a), the types' column in the layer (`reach`), and the layer's thickness, metres. */
  top: N;
  reach: N;
  span: N;
  /** The rain rate here (the second slice's r), and the ease to the empty texel's numbers as the cover at the level comes to none. */
  wet: N;
  keep: N;
}

/** The map's dials of these two channels (`CLOUD_MAP_TUNE`'s, `cloudMap.ts`), numbers or a graph's uniforms. */
export interface ProfileMapLook<N> {
  gradeReach: N;
  gradePower: N;
  smallScale: N;
  sizePower: N;
  /** One over `tallRef` (metres), as the card holds it. */
  tallInv: N;
  tallLeast: N;
  tallMost: N;
  cloudSpread: N;
  sheetSpread: N;
  rainDensity: N;
}

/** One cut's grade: the rank's way past the band's outer edge over the band and `gradeReach` of the room the cut leaves (the nearer end's), to a power. */
function cutGradeOf<N>(o: ShapeOps<N>, L: ProfileMapLook<N>, rank: N, cut: N, band: N): N {
  const c3 = o.sub(o.k(1), cut);
  const room = o.min(c3, cut);
  const x = o.clamp01(o.div(o.sub(rank, o.sub(cut, band)), o.max(o.add(band, o.mul(L.gradeReach, room)), o.k(1e-4))));
  return sharpenOf(o, x, L.gradePower);
}

/**
 * The graded cover, edge to heart, at a texel: each cut's rank past its soft band's outer edge (where the first slice's cover
 * starts to rise), over the band and `gradeReach` of the room the cut leaves to the nearer end, to `gradePower`; the heaps' and
 * the sheet's mixed by how cellular the types are; raised or lowered by what the places that force their weather added to the
 * cover or took; never past the cover. So a lone heap is graded from its rim to its own peak (a dome under the profile), a
 * broken deck's merged heaps plateau inside with dips at their seams, and a whole deck is whole (the room is nought).
 */
export function mapGradeOf<N>(o: ShapeOps<N>, s: ProfileMapIn<N>, L: ProfileMapLook<N>): N {
  if ((o as unknown as { k(v: number): unknown }).k(1) === 1) PROFILE_CALLS.mapNumbers++;
  else PROFILE_CALLS.mapGraph++;
  const gh = cutGradeOf(o, L, s.heapRank, s.cut, s.heapBand);
  const gs = cutGradeOf(o, L, s.sheetRank, s.cut, s.sheetBand);
  const g = o.add(gs, o.mul(o.sub(gh, gs), s.cells));
  return o.min(o.clamp01(o.add(g, o.sub(s.cover, s.coverPre))), s.cover);
}

/**
 * The per-cloud density scale at a texel, a factor on the cloud's extinction (one an ordinary cloud's):
 *   - a heap's: its own size (`smallScale` for one whose apex just passes the cut, a young or dying heap or a fractus, to one
 *     for the highest, by `sizePower`), times its column's height (the root of its metres over `tallRef`, held to `tallLeast`
 *     and `tallMost`: a tall tower holds more water), times its own seeded spread (`cloudSpread` either way); its size and its
 *     draw fade toward the seam to the place's own (its rank over the cut, no spread), so the scale never jumps where the
 *     highest cone changes hands;
 *   - a sheet's: the living group's slow spread (`sheetSpread` either way);
 *   - mixed by how cellular the types are, times `1 + rainDensity` at the rain rate (a raining core is denser), and eased to
 *     one as the texel eases to the empty one's.
 */
export function mapScaleOf<N>(o: ShapeOps<N>, s: ProfileMapIn<N>, L: ProfileMapLook<N>): N {
  if ((o as unknown as { k(v: number): unknown }).k(1) === 1) PROFILE_CALLS.mapNumbers++;
  else PROFILE_CALLS.mapGraph++;
  const one = o.k(1);
  const two = o.k(2);
  const room = o.max(o.sub(one, s.cut), o.k(1e-4));
  const sizeA = o.clamp01(o.div(o.sub(s.rankA, s.cut), room));
  const here = o.clamp01(o.div(o.sub(s.heapRank, s.cut), room));
  // The heap's own weight: nought on the seam (where the highest cone changes hands), whole well inside its heap.
  const w = o.smoothstep(o.k(0), one, s.seam);
  const size = o.add(here, o.mul(o.sub(sizeA, here), w));
  const u = o.add(o.k(0.5), o.mul(o.sub(s.unitA, o.k(0.5)), w));
  const sizeF = o.mix(L.smallScale, one, o.pow(o.max(size, o.k(1e-6)), L.sizePower));
  const colM = o.mul(o.mul(s.top, s.reach), s.span);
  const tall = o.min(L.tallMost, o.max(L.tallLeast, o.pow(o.max(o.mul(colM, L.tallInv), o.k(1e-6)), o.k(0.5))));
  const heap = o.mul(o.mul(sizeF, tall), o.add(one, o.mul(L.cloudSpread, o.sub(o.mul(u, two), one))));
  const sheet = o.add(one, o.mul(L.sheetSpread, o.sub(o.mul(s.group, two), one)));
  const both = o.add(sheet, o.mul(o.sub(heap, sheet), s.cells));
  const wet = o.mul(both, o.add(one, o.mul(L.rainDensity, s.wet)));
  return o.add(one, o.mul(o.sub(wet, one), s.keep));
}

/** The salt a heap's own seeded draw is taken with (its lattice point's hash, drawn again): the spread's. Not a dial. */
export const PROFILE_SPREAD_SALT = 0x5bd1e995;
