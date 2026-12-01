// The clouds' light (the GPU port's pass 3, wave 1, maker V; the design's 2.2): what a sample of cloud sends toward the eye,
// lit only through pass 2's air, so a cloud reddens at dusk and greys under a storm of its own accord and no colour of SWG's
// is in it.
//
//   - **the sun at the sample**: each body's top-of-air light (`AIR.frame`'s sun, second sun and moon, an eclipse already
//     taken out of it) times the air's transmittance from the sample's own height toward it (pass 2's transmittance table,
//     `AirTables.transmittanceAt`), times what gets through the cloud toward the light (the march's six light steps in a cone
//     and one far, along `AIR.frame.lightDir`: the sun by day, the moon by night; Tatooine's second sun takes the first's
//     steps, standing 1.5 degrees from it);
//   - **the phase**: two Henyey-Greenstein lobes (a forward one for the silver lining and the glow round the sun, a back one
//     for a sunlit face seen with the sun behind), mixed by a share;
//   - **multiple scattering**: three octaves (Wrenninge 2013), each with the light's extinction, its share and the phase's
//     eccentricity times its own power of a factor, so a thick cloud is not black inside;
//   - **powder**: the thin edges facing away from the light darkened (Schneider 2015), less toward the sun;
//   - **the ambient**: the air's sky view's light about the sky (its zenith and its horizon both ways from the sun), carried to
//     each sample's height by the multiple-scattering table's ratio, darker at a layer's belly than its top.
//
// Written over operations (`LightOps`: plain numbers for the node tests, three's shading language for the card), so the
// march's graph is these functions themselves. The air's readers (`transmittanceAt`, `multiScatterAt`, `skyRadiance`) are
// the card's alone. Pure: no three here; the march hands its node operations in.

import { CLOUD_LOOK } from './cloudShape.ts';

/** The operations the light is written over: numbers or nodes. */
export interface LightOps<N> {
  k(v: number): N;
  add(a: N, b: N): N;
  sub(a: N, b: N): N;
  mul(a: N, b: N): N;
  div(a: N, b: N): N;
  max(a: N, b: N): N;
  exp(a: N): N;
  sqrt(a: N): N;
  mix(a: N, b: N, t: N): N;
}

export const LIGHT_NUM: LightOps<number> = {
  k: (v) => v,
  add: (a, b) => a + b,
  sub: (a, b) => a - b,
  mul: (a, b) => a * b,
  div: (a, b) => a / b,
  max: Math.max,
  exp: Math.exp,
  sqrt: Math.sqrt,
  mix: (a, b, t) => a + (b - a) * t,
};

/** The look's light numbers as the light reads them (numbers, or a graph's uniforms). */
export interface LightLook<N> {
  forward: N;
  back: N;
  forwardShare: N;
  octaveExtinction: N;
  octaveLight: N;
  octavePhase: N;
  powder: N;
  powderDepth: N;
  /** The look wave, round 3: multiple scattering's strength, a factor on its two octaves' light (`CLOUD_LOOK.octaveGain`). */
  octaveGain: N;
  /** The colour wave (pass 3, W1): the third octave's share (`CLOUD_LOOK.octaveThird`; 0 two octaves, as round 3). */
  octaveThird: N;
  /** The colour wave: the rim lobe added (1) or mixed in (0) (`CLOUD_LOOK.rimAdd`). */
  rimAdd: N;
}

/** The look's light dials as numbers (the twin's). */
export function lightLookNumbers(out?: LightLook<number>): LightLook<number> {
  const o = out ?? { forward: 0, back: 0, forwardShare: 0, octaveExtinction: 0, octaveLight: 0, octavePhase: 0, powder: 0, powderDepth: 0, octaveGain: 1, octaveThird: 0, rimAdd: 0 };
  const L = CLOUD_LOOK;
  o.octaveGain = L.octaveGain;
  o.octaveThird = L.octaveThird;
  o.rimAdd = L.rimAdd;
  o.forward = L.forward;
  o.back = L.back;
  o.forwardShare = L.forwardShare;
  o.octaveExtinction = L.octaveExtinction;
  o.octaveLight = L.octaveLight;
  o.octavePhase = L.octavePhase;
  o.powder = L.powder;
  o.powderDepth = L.powderDepth;
  return o;
}

const FOUR_PI = 4 * Math.PI;

/** Henyey-Greenstein's phase at eccentricity `g` and the cosine `c` of the angle between the light's way and the view's (per steradian). */
export function hgOf<N>(o: LightOps<N>, g: N, c: N): N {
  const g2 = o.mul(g, g);
  const den = o.max(o.sub(o.add(o.k(1), g2), o.mul(o.mul(o.k(2), g), c)), o.k(1e-6));
  return o.div(o.sub(o.k(1), g2), o.mul(o.k(FOUR_PI), o.mul(den, o.sqrt(den))));
}

/** The two lobes at an eccentricity factor `s` (an octave's power of `octavePhase`), mixed by the forward share. */
export function phaseOf<N>(o: LightOps<N>, look: LightLook<N>, s: N, c: N): N {
  return o.mix(hgOf(o, o.mul(look.back, s), c), hgOf(o, o.mul(look.forward, s), c), look.forwardShare);
}

/**
 * The light a unit of the body's light at the sample sends toward the eye, per unit scattering, with multiple scattering's
 * octaves: `tau` the cloud's optical depth toward the light (the light march's), `c` the cosine between the light's
 * way (from the sample toward the light) and the way to the eye's opposite (the view's way). Octave i takes `exp(−a^i τ)`,
 * `b^i` of the light and the phase at `c^i` of each lobe's eccentricity. The colour wave (pass 3, W1): a third octave of
 * multiple scattering (i = 3) at `octaveThird` of itself, the owner's demo's three.
 */
export function octavesOf<N>(o: LightOps<N>, look: LightLook<N>, tau: N, c: N): N {
  const a1 = look.octaveExtinction;
  // The look wave, round 3: both multiple-scattering octaves' light times `octaveGain`.
  const b1 = o.mul(look.octaveLight, look.octaveGain);
  const c1 = look.octavePhase;
  const a2 = o.mul(a1, a1);
  const b2 = o.mul(o.mul(look.octaveLight, look.octaveLight), look.octaveGain);
  const c2 = o.mul(c1, c1);
  const a3 = o.mul(a2, a1);
  const b3 = o.mul(o.mul(o.mul(look.octaveLight, look.octaveLight), look.octaveLight), o.mul(look.octaveGain, look.octaveThird));
  const c3 = o.mul(c2, c1);
  const l0 = o.mul(o.exp(o.mul(tau, o.k(-1))), phaseOf(o, look, o.k(1), c));
  const l1 = o.mul(o.mul(b1, o.exp(o.mul(o.mul(tau, a1), o.k(-1)))), phaseOf(o, look, c1, c));
  const l2 = o.mul(o.mul(b2, o.exp(o.mul(o.mul(tau, a2), o.k(-1)))), phaseOf(o, look, c2, c));
  const l3 = o.mul(o.mul(b3, o.exp(o.mul(o.mul(tau, a3), o.k(-1)))), phaseOf(o, look, c3, c));
  return o.add(o.add(o.add(l0, l1), l2), l3);
}

/**
 * Powder (Schneider 2015): a sample of extinction `sigma` (per metre) keeps `1 − exp(−2σ·depth)` of its light where the dial is
 * whole, so a thin edge seen with the light behind it is darker than the heart; nothing toward the light itself (`c` 1), where
 * the silver lining belongs.
 */
export function powderOf<N>(o: LightOps<N>, look: LightLook<N>, sigma: N, c: N): N {
  const p = o.sub(o.k(1), o.exp(o.mul(o.mul(sigma, look.powderDepth), o.k(-2))));
  const away = o.mul(o.sub(o.k(1), c), o.k(0.5));
  return o.mix(o.k(1), p, o.mul(look.powder, away));
}

/**
 * One step's light toward the eye and what gets through it (Hillaire 2016's integration, exact for a step of one medium): the
 * source `S` (light per unit length per unit extinction already times the albedo) over a step of extinction `sigma` and length
 * `ds`, into what the step adds at transmittance one: `S · (1 − exp(−σ ds))`. The march multiplies by the transmittance so far.
 */
export function stepLightOf<N>(o: LightOps<N>, S: N, sigma: N, ds: N): N {
  return o.mul(S, o.sub(o.k(1), o.exp(o.mul(o.mul(sigma, ds), o.k(-1)))));
}

/**
 * The light march's steps (the design's "six light steps in a cone plus one far"): each step's distance from the sample
 * toward the light (metres, the middle of its stretch) and its length; the cone's offsets, a fixed kernel of unit directions
 * scaled by the distance times `CLOUD_LOOK.cone`. Not dials: the steps' layout, which `CLOUD_TUNE.lightReach` scales.
 */
export const LIGHT_STEPS = {
  /** Each step's end as a share of the reach (the far step last): the first five within a third, the far one to the whole. */
  ends: [0.02, 0.05, 0.1, 0.17, 0.26, 0.38, 1] as readonly number[],
  /** The cone's kernel (unit vectors, one a step; the far step on the axis). */
  kernel: [
    [0.38, 0.62, -0.69],
    [-0.81, 0.33, 0.48],
    [0.12, -0.91, 0.39],
    [0.72, 0.21, 0.66],
    [-0.31, -0.42, -0.85],
    [0.05, 0.98, 0.18],
    [0, 0, 0],
  ] as readonly (readonly [number, number, number])[],
} as const;

/**
 * The ambient's height factor: the air's multiple scattering at the sample's height over the camera's (the air thins and its
 * glow with it), held to a quarter and four times, times the belly's share at the sample's height share `h` of its layer.
 */
export function ambientShareOf<N>(o: LightOps<N>, msHere: N, msCamera: N, h: N, belly: N): N {
  const r0 = o.div(msHere, o.max(msCamera, o.k(1e-12)));
  // Pass 3, wave 2 (maker B, the night): where the light's way carries no multiple scattering at the camera (every body under
  // the horizon: the read-back's nought), the ratio says nothing, so it is one, not the quarter it was held to; the ambient
  // is then the sky's own and the night's floor, as the land takes them. The weight is one, and the ratio its old self, for
  // any light over `MS_KNOWN` (every lit hour).
  const known = o.sub(o.k(1), o.max(o.k(0), o.sub(o.k(1), o.mul(msCamera, o.k(1 / MS_KNOWN)))));
  const r = o.mix(o.k(1), r0, known);
  const held = o.max(o.k(0.25), o.mul(o.k(-1), o.max(o.mul(r, o.k(-1)), o.k(-4))));
  return o.mul(held, o.mix(belly, o.k(1), h));
}

/**
 * Pass 3, wave 2 (maker B): the multiple scattering at the camera under which the ambient's height ratio is let go toward one
 * (not a look: a number's floor; the table's lit values are four orders and more over it).
 */
export const MS_KNOWN = 1e-7;

// ------------------------------------------------------------------------------------------------ the look wave, round 1
// Light that knows its depth in the cloud (the plan's rank 2, §1 items 5 to 8), the sharper sunset rim and the angle terms
// worked once a ray (rank 4), and the clouds' own light way at dusk (rank 6). The methods are the published ones (Guerrilla's
// 2023 talk, "Nubis Cubed": sky light taken away by the density above, dark rims with the sun behind and an inner glow with it
// ahead by depth into the cloud, its relaxed curve; the shape proof's credit fix: these were credited to a "2024 talk" that
// does not exist, and the ambient falling with depth into a cloud's profile, which the profile model adds (`cloudProfile.ts`'
// `ambientDepthOf`), is the 2022 talk's, "Nubis, Evolved"; Red Dead Redemption 2's light march borrowed for the ambient), in
// our own words; every strength is a `CLOUD_LOOK` dial.

/**
 * The three octaves' phases for one body along one ray: the cosine `c` between the light's way and the view's is the ray's own
 * (its direction and the body's are the same at every sample), so the six lobes are worked once a ray, not at every lit sample.
 * Octave 0 (single scattering) takes a sharp forward lobe at eccentricity `rimSharp` for `rimNow` of its share: the silver
 * rim round a cloud before a low sun (the cinematic dial over the physics; 0 is the two lobes alone, as wave 1 drew). The
 * colour wave (pass 3, W1): the rim added to the two lobes by `rimAdd` (1: `phase + rimNow · hg`, the owner's demo's, so the
 * rim takes nothing from the body light; 0: mixed in, as round 1 to 3 drew), and the third octave's phase at `c^3`.
 */
export function rayPhasesOf<N>(o: LightOps<N>, look: LightLook<N>, c: N, rimNow: N, rimSharp: N, out: N[]): N[] {
  const c1 = look.octavePhase;
  const p0 = phaseOf(o, look, o.k(1), c);
  out[0] = o.add(o.mix(p0, hgOf(o, rimSharp, c), rimNow), o.mul(o.mul(look.rimAdd, rimNow), p0));
  out[1] = phaseOf(o, look, c1, c);
  const c2 = o.mul(c1, c1);
  out[2] = phaseOf(o, look, c2, c);
  out[3] = phaseOf(o, look, o.mul(c2, c1), c);
  return out;
}

/**
 * What each octave keeps through an optical depth `tau` toward the light, its share of the light in it: `exp(−τ)`,
 * `b·exp(−aτ)`, `b²·exp(−a²τ)` and (the colour wave) `third·b³·exp(−a³τ)`. The same for every body at a sample (they share
 * the light march), so worked once a sample. `ramp`, where handed, multiplies the multiple-scattering octaves (the colour
 * wave's base-to-top ramp, `mix(octaveBase, 1, h)` at the sample); absent, none (the twin's `octavesOf`, to the bit).
 */
export function octaveFallsOf<N>(o: LightOps<N>, look: LightLook<N>, tau: N, out: N[], ramp?: N): N[] {
  const a1 = look.octaveExtinction;
  const b1 = look.octaveLight;
  // The look wave, round 3: the two multiple-scattering octaves' light times `octaveGain` (1 is round 2's).
  const g = look.octaveGain;
  const a2 = o.mul(a1, a1);
  const b2 = o.mul(b1, b1);
  out[0] = o.exp(o.mul(tau, o.k(-1)));
  out[1] = o.mul(o.mul(b1, g), o.exp(o.mul(o.mul(tau, a1), o.k(-1))));
  out[2] = o.mul(o.mul(b2, g), o.exp(o.mul(o.mul(tau, a2), o.k(-1))));
  out[3] = o.mul(o.mul(o.mul(b2, b1), o.mul(g, look.octaveThird)), o.exp(o.mul(o.mul(tau, o.mul(a2, a1)), o.k(-1))));
  if (ramp !== undefined) {
    out[1] = o.mul(out[1], ramp);
    out[2] = o.mul(out[2], ramp);
    out[3] = o.mul(out[3], ramp);
  }
  return out;
}

/** One body's octaves from a sample's falls and its ray's phases: `octavesOf` split in two (equal to it at `rimNow` 0). */
export function octavesWith<N>(o: LightOps<N>, falls: readonly N[], phases: readonly N[]): N {
  return o.add(o.add(o.add(o.mul(falls[0], phases[0]), o.mul(falls[1], phases[1])), o.mul(falls[2], phases[2])), o.mul(falls[3], phases[3]));
}

/**
 * The light by a sample's depth into the cloud toward the light (`depth`, an optical depth): with the light behind the eye
 * (`c` −1) a thin rim or the lit skin keeps one less `powder` of its light, filling in as the depth grows (bright crevices,
 * dark rims: Schneider's powder, worked by depth rather than by the sample's own density); with the light ahead (`c` 1) the
 * deep heart glows by `glow` (the inner glow) while a thin edge keeps the silver lining the phase gives it. Between, both by
 * the angle.
 */
export function depthLightOf<N>(o: LightOps<N>, look: LightLook<N>, glow: N, depth: N, c: N): N {
  const filled = o.sub(o.k(1), o.exp(o.mul(depth, o.k(-2))));
  const away = o.mul(o.sub(o.k(1), c), o.k(0.5));
  const ahead = o.sub(o.k(1), away);
  const dark = o.mix(o.k(1), filled, o.mul(look.powder, away));
  return o.mul(dark, o.add(o.k(1), o.mul(o.mul(glow, ahead), filled)));
}

/**
 * The share of the sky's light that reaches a sample through the cloud above it (the 2023 talk's `e^(−density summed above)`):
 * `upTau` the optical depth of the cloud over it (`cloudMarch.ts`' density from its layer's cover and cell top), taken by
 * `above` (1 as the density says), never under `least` (the light from the sides and the ground a real storm base keeps).
 */
export function skyLightOf<N>(o: LightOps<N>, upTau: N, above: N, least: N): N {
  return o.mix(least, o.k(1), o.exp(o.mul(o.mul(upTau, above), o.k(-1))));
}

/**
 * The air's datum radius in km (every world's air record's own, `airParams.ts`' 6,360), for the horizon's dip at a cloud's
 * height. Not a look number.
 */
export const CLOUD_AIR_RADIUS_KM = 6360;

/**
 * Whether the sun still lights a cloud whose top stands `topKm` over the air's datum: the sun over that height's true horizon
 * (its sine over minus the sine of the dip there). Dusk from below (§1 item 13): with the ground in shade, the high clouds
 * are still in the sun, so their light march must look toward the sun, never toward the moon the land's light has turned to.
 */
export function sunLightsClouds(sunY: number, topKm: number): boolean {
  const h = topKm > 0 ? topKm : 0;
  const r = CLOUD_AIR_RADIUS_KM / (CLOUD_AIR_RADIUS_KM + h);
  return sunY > -Math.sqrt(1 - r * r);
}
