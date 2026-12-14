// The clouds' light by a cloud's depth and the extinction they share (the GPU port's pass 3: the shape proof's preparation,
// `A:\swg3js\port\SHAPE-PROOF-W.md`, and the shape rebuild's step 2). Until the clouds' layers experiment (14 December) this file
// was ours' profile, the older density model that drew a layer whose every type was alto or cirro (a cloud's body built from the
// map's graded cover and the shape volume, eroded by the noise composite, its type curves and the map's third slice as it read
// them); that experiment took it out of every program, with its own dials, and the cut on our map (`cloudRecipe.ts`) draws every
// layer. What stays is what the cut's light and extinction read beside it, as they read it before:
//   - the extinction per metre at a density of one (`sigma`), the cut's extinction its layer's density times it;
//   - the light by the body's depth, on top of the clouds' light (`cloudLight.ts`): the ambient falling with depth into the cloud
//     (creases and a heart go dark in shade), and a glow of multiple scattering weighted by that depth, its extinction relaxed
//     toward the sun and deeper in; the depth is the cut's own (its low cloud's value, `cutLayerOf`), packed into the density's
//     answer beside the height share (`packDimHwOf`);
//   - the light's inner glow's share beside it (`todayGlow`).
// From the published method ("Nubis, Evolved", 2022, and "Nubis Cubed", 2023, for the light, as two readers took them from their
// pictures: `A:\swg3js\port\pass3-design\nubis-close\`), in our own words.
//
// Written over operations (`ShapeOps`, `cloudShape.ts`): plain numbers for the node tests, and three's shading language for the card
// (the march's `SHAPE_NODE`), so the card's graph is these functions themselves. Pure: no three here. Every number of look is a dial
// with its start and reason, the owner's to move. None is SWG's and none is Guerrilla's code: only their published methods, in our
// words.
//
// (Some reasons below compare this model's numbers with "today's", the older model measured beside it until step 2: they are
// the record of why a start is where it is, kept as measured.)

import type { ShapeOps } from './cloudShape.ts';

// (The layers experiment: the types' curves, `PROFILE_TYPE_TUNE`, their ranges, their card's layout and their console setter are out on
// this branch with ours' profile, which alone read them; a type's curve is the cut's, his sheets'.)

// ------------------------------------------------------------------------------------------------ the look's dials

/**
 * The extinction's and the light by depth's dials (each with its start and reason; feel is the owner's). The light's and the map
 * read's own dials are `CLOUD_LOOK` (`cloudShape.ts`). (The layers experiment: ours' profile's own, `baseStep`, `erosion`, `wispyBand`,
 * `billowFine`, `sharpen`, `anvilFrom`, `anvilTo`, `anvilPower`, `noiseTile`, `coverLift` and `stepMip`, are out on this branch with it.)
 */
export const PROFILE_LOOK = {
  /**
   * Extinction per metre at a density of one: 0.06, a fair cumulus heart's (a visibility of some 65 m), so a path 50 to 100 m
   * into a heap's heart is opaque (the brief's figure for real fair-weather cumulus) while its graded edges, its wisps and the
   * thin types stay see-through. Today's model reached the same at its heart (0.04 at the rim times its heart's lift of 1.5).
   */
  sigma: 0.06,
  // ---- the light by the body's depth (on top of the clouds' light, `cloudLight.ts`: the march multiplies its ambient by
  //      `ambientDepthOf` and adds `depthGlowOf` to its octaves)
  /**
   * How much the ambient falls with depth into the profile: 1, the method's whole (the 2022 talk's ambient alone, E1-050 to
   * E1-052: billow tops stay sky-lit while creases between lobes and the heart go dark, so a shaded side reads in lobes). 0: the
   * ambient by height alone (`cloudLight.ts`' `ambientShareOf`), as the light took it before the shape proof.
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
  /**
   * Today's inner glow (`CLOUD_LOOK.glow`) as a share in this model, beside the glow by depth (`glow`): both brighten a heart
   * toward the sun, so it starts at a half (WIRING section 4) and he judges both. 1 is today's whole.
   */
  todayGlow: 0.5,
};

/** The dials' ranges (the console's clamps and a menu's sliders). */
export const PROFILE_LOOK_RANGE: Readonly<Record<keyof typeof PROFILE_LOOK, readonly [number, number]>> = {
  sigma: [0.002, 0.4],
  ambientDepth: [0, 1],
  ambientPower: [0.05, 4],
  ambientLeast: [0, 1],
  glow: [0, 8],
  glowPower: [0.1, 4],
  glowBase: [0, 1],
  relaxAway: [0.01, 1],
  relaxToward: [0.005, 1],
  todayGlow: [0, 2],
};

/** Set the dials from the console (each held to its range): answers what was held or refused, in words. */
export function tuneProfile(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (!(k in PROFILE_LOOK)) {
      said.push(`${k} is not a profile dial (${Object.keys(PROFILE_LOOK).join(', ')})`);
      continue;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      said.push(`${k} wants a number`);
      continue;
    }
    const [lo, hi] = PROFILE_LOOK_RANGE[k as keyof typeof PROFILE_LOOK];
    const c = v < lo ? lo : v > hi ? hi : v;
    if (c !== v) said.push(`${k} held to ${c} (its range ${lo} to ${hi})`);
    (PROFILE_LOOK as Record<string, number>)[k] = c;
  }
  return said;
}

/** The light by depth's numbers as its functions read them, numbers or a graph's uniforms. */
export interface ProfileLook<N> {
  ambientDepth: N;
  ambientPower: N;
  ambientLeast: N;
  glow: N;
  glowPower: N;
  glowBase: N;
  relaxAway: N;
  relaxToward: N;
}

/** The look's dials as numbers (the tests' and every pure twin's). */
export function profileLookNumbers(out?: ProfileLook<number>): ProfileLook<number> {
  const L = PROFILE_LOOK;
  const o = out ?? { ambientDepth: 0, ambientPower: 0, ambientLeast: 0, glow: 0, glowPower: 1, glowBase: 0, relaxAway: 0, relaxToward: 0 };
  o.ambientDepth = L.ambientDepth;
  o.ambientPower = L.ambientPower;
  o.ambientLeast = L.ambientLeast;
  o.glow = L.glow;
  o.glowPower = L.glowPower;
  o.glowBase = L.glowBase;
  o.relaxAway = L.relaxAway;
  o.relaxToward = L.relaxToward;
  return o;
}

// (The layers experiment: the profile at a point, `profileAt`, and its parts, `baseShapeOf`, `bottomOf`, `topOf`, `verticalOf`,
// `columnShareOf`, `biteOf`, `valueErodeOf`, `sharpenOf`, the blended type, its records and its call count, are out on this branch.)

/** One where `x` is over nought, nought at nought (and under): a gate that keeps an answer exactly nought where its input is. */
export function gateOf<N>(o: ShapeOps<N>, x: N): N {
  return o.clamp01(o.mul(x, o.k(1e8)));
}

// ------------------------------------------------------------------------------------------------ the march's own reads of it

// (The layers experiment: the graded cover's lift, `liftGradeOf`, ours' alone, is out on this branch.)

/**
 * The full density's answer carries the light's depth into the cloud beside the height share (the lesson "a density that must say
 * more packs it into the answer it has"): `floor(dim · 1023) + min(hw, 0.9999)`, the extinction-weighted mean depth in its whole
 * part (1/1023 steps) and the height share in its fraction; read back by the march (`floor` and `fract`).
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
 * eased in by `ambientDepth` (0: one, the ambient by height alone). The march multiplies its ambient by this, on top of the
 * light's own terms (the belly, the column above, the sun-side borrow).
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

// (The layers experiment: the map's two channels of ours' third slice, the graded cover and the per-cloud density scale, `mapGradeOf`
// and `mapScaleOf`, their inputs and dials, `PROFILE_SCALE_ENC` and `PROFILE_SPREAD_SALT`, are out on this branch with ours.)
