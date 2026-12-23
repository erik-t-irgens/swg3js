// The clouds' light (the GPU port's pass 3, wave 1, maker V; the design's 2.2): what a sample of cloud sends toward the eye,
// lit only through pass 2's air, so a cloud reddens at dusk and greys under a storm of its own accord and no colour of SWG's
// is in it.
//
//   - **the sun at the sample**: each body's top-of-air light (`AIR.frame`'s sun, second sun and moon, an eclipse already
//     taken out of it) times the air's transmittance from the sample's own height toward it (pass 2's transmittance table,
//     `AirTables.transmittanceAt`), times what gets through the cloud toward the light (the march's six light steps in a cone
//     and one far, along `AIR.frame.lightDir`: the sun by day, the moon by night; Tatooine's second sun takes the first's
//     steps, standing 1.5 degrees from it);
//   - **the phase**: the light water droplets scatter once, from their size (Jendersie and d'Eon's 2023 fit to the droplets'
//     Mie phase: a sharp forward Henyey-Greenstein spike and a Draine lobe, mixed by the fit's share), so a cloud seen side-on
//     or with the sun behind gets little light bounced once and a thin silver lining toward the sun;
//   - **multiple scattering**: three octaves (Wrenninge 2013), each with the light's extinction and its share times its own
//     power of a factor, so a thick cloud is not black inside, and the droplets' phase blended toward even scattering by
//     another (light scattered many times forgets its way);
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
  /** The droplets' forward spike's eccentricity, held to `CLOUD_LOOK.spikeMost` (`dropletFitInto`'s, at `CLOUD_LOOK.droplet`). */
  spikeG: N;
  /** The droplets' Draine lobe's eccentricity, its alpha and its share of the light scattered once (the spike takes the rest). */
  draineG: N;
  draineAlpha: N;
  draineShare: N;
  octaveExtinction: N;
  octaveLight: N;
  octavePhase: N;
  powder: N;
  /** The look wave, round 3: multiple scattering's strength, a factor on its octaves' light (`CLOUD_LOOK.octaveGain`). */
  octaveGain: N;
}

/** The look's light dials as numbers (the tests'). */
export function lightLookNumbers(out?: LightLook<number>): LightLook<number> {
  const o = out ?? { spikeG: 0.5, draineG: 0.5, draineAlpha: 0.5, draineShare: 0.5, octaveExtinction: 0, octaveLight: 0, octavePhase: 0, powder: 0, octaveGain: 1 };
  const L = CLOUD_LOOK;
  o.octaveGain = L.octaveGain;
  dropletFitInto(L, o);
  o.octaveExtinction = L.octaveExtinction;
  o.octaveLight = L.octaveLight;
  o.octavePhase = L.octavePhase;
  o.powder = L.powder;
  return o;
}

const FOUR_PI = 4 * Math.PI;

/** Henyey-Greenstein's phase at eccentricity `g` and the cosine `c` of the angle between the light's way and the view's (per steradian). */
export function hgOf<N>(o: LightOps<N>, g: N, c: N): N {
  const g2 = o.mul(g, g);
  const den = o.max(o.sub(o.add(o.k(1), g2), o.mul(o.mul(o.k(2), g), c)), o.k(1e-6));
  return o.div(o.sub(o.k(1), g2), o.mul(o.k(FOUR_PI), o.mul(den, o.sqrt(den))));
}

/** The droplets' fit's four numbers as the light reads them (`LightLook`'s; a kept record of them, `DROPLET_FIT`). */
export type DropletFit = Pick<LightLook<number>, 'spikeG' | 'draineG' | 'draineAlpha' | 'draineShare'>;

/**
 * The smallest and largest droplets, micrometres across, the fit was made over (`dropletFitInto` holds its size to them). The droplet
 * dial's range in `cloudShape.ts` is the same pair (that file cannot import this one, which imports its look), and `cloudMarch.test.ts`
 * holds the fit's ends to the dial's range.
 */
const DROPLET_LEAST = 5;
const DROPLET_MOST = 50;

/**
 * Jendersie and d'Eon's 2023 fit to the Mie phase of water droplets `drops.droplet` micrometres across (held to 5 to 50, the sizes it
 * was made over), into `out`: the forward spike's eccentricity (held to `drops.spikeMost`), the Draine lobe's eccentricity, its alpha
 * and its share of the light scattered once. Worked on the CPU once a frame (`writeDials`) and handed to the march as uniforms; at 30
 * micrometres about 0.9965, 0.610, 29.7 and 0.503. Allocates nothing: it is handed the record its two dials stand in (`CLOUD_LOOK`, or
 * a test's) and reads them itself, and holds the size and the spike by `Math.min` and `Math.max`, never by a choice between two
 * fractions (`a < b ? a : b`), which inside the frame's writer made a number every frame (`volumetrics.md`).
 */
export function dropletFitInto(drops: Pick<typeof CLOUD_LOOK, 'droplet' | 'spikeMost'>, out: DropletFit): DropletFit {
  const dd = Math.min(DROPLET_MOST, Math.max(DROPLET_LEAST, drops.droplet));
  out.spikeG = Math.min(Math.exp(-0.0990567 / (dd - 1.67154)), drops.spikeMost);
  out.draineG = Math.exp(-2.20679 / (dd + 3.91029) - 0.428934);
  out.draineAlpha = Math.exp(3.62489 - 8.29288 / (dd + 5.52825));
  out.draineShare = Math.exp(-0.599085 / (dd - 0.641583) - 0.665888);
  return out;
}

/** The droplets' fit as the frame writes it (`writeDials`), kept so a frame makes nothing; every field starts as a fraction. */
export const DROPLET_FIT: DropletFit = { spikeG: 0.5, draineG: 0.5, draineAlpha: 0.5, draineShare: 0.5 };

/**
 * Draine's phase at eccentricity `g`, alpha `a` and the cosine `c` (per steradian): Henyey-Greenstein's times `1 + a·c²`, over
 * `1 + a·(1 + 2g²)/3` so it still integrates to one over the sphere.
 */
export function draineOf<N>(o: LightOps<N>, g: N, a: N, c: N): N {
  const norm = o.add(o.k(1), o.div(o.mul(a, o.add(o.k(1), o.mul(o.k(2), o.mul(g, g)))), o.k(3)));
  return o.div(o.mul(hgOf(o, g, c), o.add(o.k(1), o.mul(a, o.mul(c, c)))), norm);
}

/** The light the droplets scatter once at the cosine `c`: their forward spike and their Draine lobe, mixed by the lobe's share. */
export function phaseOf<N>(o: LightOps<N>, look: LightLook<N>, c: N): N {
  return o.mix(hgOf(o, look.spikeG, c), draineOf(o, look.draineG, look.draineAlpha, c), look.draineShare);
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
 * The four octaves' phases (single scattering and multiple scattering's three) for one body along one ray: the cosine `c`
 * between the light's way and the view's is the ray's own (its direction and the body's are the same at every sample), so the
 * phases are worked once a ray, not at every lit sample, and both march programs (with the skip over empty air and without)
 * read them from this one function. Octave 0 (single scattering) is the droplets' phase with a sharp forward lobe at
 * eccentricity `rimSharp` at `rimNow` added (`phase + rimNow · hg`, the owner's demo's way, so the silver rim round a cloud
 * before a low sun takes nothing from the body light). Multiple scattering's octave k keeps `octavePhase`^k of the droplets'
 * phase and scatters the rest evenly (1/4π): light scattered many times forgets its way, and a spike as sharp as a droplet's
 * cannot be softened by scaling its eccentricity down an octave, as two smooth lobes could. At `octavePhase` 0 the three scatter
 * evenly, at 1 they keep the whole phase; every one still integrates to one over the sphere.
 */
export function rayPhasesOf<N>(o: LightOps<N>, look: LightLook<N>, c: N, rimNow: N, rimSharp: N, out: N[]): N[] {
  const c1 = look.octavePhase;
  const p0 = phaseOf(o, look, c);
  const iso = o.k(1 / FOUR_PI);
  out[0] = o.add(p0, o.mul(rimNow, hgOf(o, rimSharp, c)));
  out[1] = o.mix(iso, p0, c1);
  const c2 = o.mul(c1, c1);
  out[2] = o.mix(iso, p0, c2);
  out[3] = o.mix(iso, p0, o.mul(c2, c1));
  return out;
}

/**
 * What each octave keeps through an optical depth `tau` toward the light (Wrenninge 2013's octaves: octave i takes
 * `exp(−a^i τ)` and `b^i` of the light), its share of the light in it: `exp(−τ)`, `b·exp(−aτ)`, `b²·exp(−a²τ)` and (the
 * colour wave's third, the owner's demo's three) `b³·exp(−a³τ)`, the multiple-scattering octaves times `octaveGain`. The same
 * for every body at a sample (they share the light march), so worked once a sample. `ramp`, where handed, multiplies the
 * multiple-scattering octaves (the colour wave's base-to-top ramp, `mix(octaveBase, 1, h)` at the sample); absent, none.
 */
export function octaveFallsOf<N>(o: LightOps<N>, look: LightLook<N>, tau: N, out: N[], ramp?: N): N[] {
  const a1 = look.octaveExtinction;
  const b1 = look.octaveLight;
  // The look wave, round 3: the multiple-scattering octaves' light times `octaveGain` (1 is round 2's).
  const g = look.octaveGain;
  const a2 = o.mul(a1, a1);
  const b2 = o.mul(b1, b1);
  out[0] = o.exp(o.mul(tau, o.k(-1)));
  out[1] = o.mul(o.mul(b1, g), o.exp(o.mul(o.mul(tau, a1), o.k(-1))));
  out[2] = o.mul(o.mul(b2, g), o.exp(o.mul(o.mul(tau, a2), o.k(-1))));
  out[3] = o.mul(o.mul(o.mul(b2, b1), g), o.exp(o.mul(o.mul(tau, o.mul(a2, a1)), o.k(-1))));
  if (ramp !== undefined) {
    out[1] = o.mul(out[1], ramp);
    out[2] = o.mul(out[2], ramp);
    out[3] = o.mul(out[3], ramp);
  }
  return out;
}

/** One body's octaves from a sample's falls and its ray's phases: each octave's fall times its phase, summed. */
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

// ------------------------------------------------------------------------------------------------ the light's far part
// The light march looks `lightReach` (1,800 m) toward the light; the light bake keeps the cloud past it to the stack's top as G (its far
// grid). Past the cone the light is split as everyone who ships long cloud shadows splits it: a sharp direct beam through the far cloud,
// e^(−sG) on that depth (never delta-scaled: his answer, the real sunbeam) times the far part's strength s (the slider times the light's
// height, his eye's for low suns: `farLightInto`), and the light that came through it scattered, which falls like one over the depth,
// never exponentially. That part is the two-stream answer for a slab that absorbs nothing (Meador and Weaver 1980's conservative solution
// with Eddington's closure, delta-scaled after Joseph, Wiscombe and Weinman 1976, f = g²): a photon count of the same slab with the
// droplets' own phase agrees with it to 1 to 5% at depth for a sun over 30 degrees, and in the bake's own densities `farDiffuseOf` below is
// the count's within its 1 to 7% at every point of the reference's scenes (wave 7's reference). That is the curve at the depth it is
// handed: the bake hands it sG as the beam's, so the light drawn is a slab's own only with the light overhead.

/**
 * The droplets' whole phase's mean cosine (its asymmetry g): the spike's eccentricity and Draine's lobe's mean cosine,
 * `g_D (1 + α(3 + 2g_D²)/5) / (1 + α(1 + 2g_D²)/3)`, mixed by the lobe's share (0.843 at his 5 micrometres, 0.891 at 50). The rim's
 * lobe is added on top of the phase and stays out of it.
 */
function dropletMeanCosOf(fit: DropletFit): number {
  const g = fit.draineG;
  const a = fit.draineAlpha;
  const dm = (g * (1 + (a * (3 + 2 * g * g)) / 5)) / (1 + (a * (1 + 2 * g * g)) / 3);
  return (1 - fit.draineShare) * fit.spikeG + fit.draineShare * dm;
}

/**
 * The light's far part's numbers a frame (`farLightInto`, written into the march's lanes by `writeDials`): the far part's strength
 * ("On lower clouds", 0 to 1, times μ0), the curve's A, C and D (below), the light under decks' gain (`longDiffuse` times μ0 over π),
 * the deck's sky light's gain (`deckSky` times the diffuse stand-in's A) and its C, the deep light's gain
 * (wave 7c's "Deep light" times μ0 over π, the light under decks' own constant), the droplets' g and μ0 itself.
 */
export interface FarLight {
  strength: number;
  a: number;
  c: number;
  d: number;
  k: number;
  deck: number;
  deckC: number;
  deep: number;
  g: number;
  mu: number;
}
/** ...as the frame writes it, kept so a frame makes nothing; every field starts as a fraction. */
export const FAR_LIGHT: FarLight = { strength: 0.5, a: 0.5, c: 0.5, d: 0.5, k: 0.5, deck: 0.5, deckC: 0.5, deep: 0.5, g: 0.5, mu: 0.5 };
/**
 * The light's height μ0 is held to at least this (a sun under 5.7 degrees): the slab's curve breaks at a grazing light (the foundation's
 * failure 5). So the far part's strength, its slider times μ0, is never under a tenth of the slider.
 */
export const FAR_MU_LEAST = 0.1;
/** The usual stand-in for light arriving from a whole hemisphere (the sky's on a deck): a beam at μ 0.66 (the slab's curve within 4%). */
export const DIFFUSE_MU = 0.66;
const INV_PI = 1 / Math.PI;

/**
 * The light's far part's numbers from the dials (`longShadows`, `longDiffuse`, `deckSky`, `deepLight`), the droplets' fit
 * (`dropletFitInto`'s record, its g worked here once a frame) and the light's way (its height `y`: the sun's by day and into dusk, the
 * moon's by night), into `out`. The two-stream curve at a slant depth s toward the light is
 * `T_diff(s) = (A + B e^(−D s)) / (1 + C s) − e^(−s)` with μ0 = max(y, 0.1), A = 1/2 + 3/4 μ0, B = 1 − A (the march works it: exact in
 * single floats, A standing between a half and two), C = 3/4 (1 − g) μ0 and D = 1 − g².
 *
 * The far part's strength is `longShadows` times μ0 (22 December, his eye: 0.04 to 0.125 looks natural with the sun low, 1 is better at
 * noon): the cloud on the light's slant line counted by the metres the line climbs, not by its length. A low light's line runs through tens
 * of kilometres of cloud, a depth of 10 to 100, and e to the minus that is black; a tenth of it lets light through. A look, not the truth:
 * the direct beam behind such cloud is nought. More far cloud still only dims a deep sample: the bake takes every far cell's depth times
 * this one number (`bakeComputes`' light), so a move of it shows over the bake's next sweep.
 *
 * The light under decks' gain takes μ0 (the light on a level surface under a deck is μ0 F T_diff) and 1/π (that light as the ambient's own
 * radiance: fixed by units, his answer, never a dial). The deep light's gain (wave 7c, `deepLight`) is the same μ0/π times its dial: the
 * near cloud's own light deep in, on the same curve (`deepLightOf`). Reads its inputs from the records handed in (no fraction crosses the
 * call); allocates nothing.
 */
export function farLightInto(dials: { longShadows: number; longDiffuse: number; deckSky: number; deepLight: number }, fit: DropletFit, light: { y: number }, out: FarLight): FarLight {
  const g = dropletMeanCosOf(fit);
  const mu = Math.max(light.y, FAR_MU_LEAST);
  const s = Math.min(1, Math.max(0, dials.longShadows));
  out.g = g;
  out.mu = mu;
  out.strength = s; // (this look folder alone: without the sun-height rule, for the comparison)
  out.a = 0.5 + 0.75 * mu;
  out.c = 0.75 * (1 - g) * mu;
  out.d = 1 - g * g;
  out.k = Math.max(0, dials.longDiffuse) * mu * INV_PI;
  out.deck = Math.max(0, dials.deckSky) * (0.5 + 0.75 * DIFFUSE_MU);
  out.deckC = 0.75 * (1 - g);
  out.deep = Math.max(0, dials.deepLight) * mu * INV_PI;
  return out;
}

/**
 * Wave 7c, the deep light: the light the near cloud itself scatters at a sample `tau` deep toward the light (the live steps and the bake's
 * R), on the two-stream curve the far part uses, `T_diff(tau) = (A + (1 − A) e^(−D tau)) / (1 + C tau) − e^(−tau)` (`eTau` its e^(−tau),
 * the march's own first fall). The octaves fall exponentially (the slowest as e^(−0.125 tau)), while light deep in a cloud diffuses and
 * falls as one over the depth, so past a few optical depths they run tens to millions of times under the photon count (wave 7's
 * reference). The march takes the larger of the octaves' light and this times the body light and its gain, so the octaves keep the lit
 * skin, the silver lining and the glow round the sun where they are the brighter, and the curve takes over deep in. With the far part,
 * where the curve is the larger, the sample's whole sun light is the curve at the total depth, `T_diff(tau + G)` with G at the far part's
 * strength, so more cloud toward the light only dims it past the curve's peak (about 3). Not held at nought: single floats can leave a
 * sliver under it at a trace of depth, which the march never draws, since it takes the larger of this light and the octaves'
 * (`max(deep − octaves, 0)`), so a floor here would be one more operation at every lit sample doing nothing.
 */
export function deepLightOf<N>(o: LightOps<N>, A: N, C: N, D: N, tau: N, eTau: N): N {
  const B = o.sub(o.k(1), A);
  const eD = o.exp(o.mul(o.mul(D, tau), o.k(-1)));
  const whole = o.div(o.add(A, o.mul(B, eD)), o.add(o.k(1), o.mul(C, tau)));
  return o.sub(whole, eTau);
}

/**
 * The light that came through the far cloud scattered, as it reaches a sample `tauL` deep toward the light (the live steps and the
 * bake's R). `G` is the far part's depth past the reach, its strength in it, and `eG` what of the direct beam it lets through, both
 * blended over the bake's far cells by the same shares. What the beam lost, 1 − eG, comes on through the depth of the cloud that took it:
 * `(1 − eG) F(tauL + G / (1 − eG))`, F the two-stream's whole light, `(A + (1 − A) e^(−D s)) / (1 + C s)` (T_diff + e^(−s)). So it is
 * nought where the beam lost none, never more than the beam lost, and falls with the near depth.
 *
 * Why the depth is over the share lost: at a far shadow's edge the cells blended are unlike, one 100 deep beside empty ones. A sample
 * there is mostly in full sun and a little behind deep cloud, not wholly behind a thin one, and the curve worked at the blended depth
 * itself, near its peak, lit the edge up to twice as bright as no far cloud at all. For cells empty or of one deep kind G over the share
 * is their very depth, so this is the cells' own answers blended; for any others it is that answer to the first order of the curve's
 * bend. Under one even far cloud it stands within a hundredth of the beam over `T_diff(tauL + G) − e^(−G) T_diff(tauL)`, the slab's own
 * answer less what the near cloud scatters of the beam that reached it. More cloud in any far cell only dims a sample past a near depth
 * of about 3 (`cloudFar.test.ts`, 11 and 14).
 */
export function farDiffuseOf<N>(o: LightOps<N>, A: N, C: N, D: N, tauL: N, G: N, eG: N): N {
  const lost = o.sub(o.k(1), eG);
  // (The floor is for a share of nought alone, where the answer is nought: the bake's half floats hold no smaller share than 0.0005.)
  const s = o.add(tauL, o.div(G, o.max(lost, o.k(1e-6))));
  const eD = o.exp(o.mul(o.mul(D, s), o.k(-1)));
  return o.div(o.mul(lost, o.add(A, o.mul(o.sub(o.k(1), A), eD))), o.add(o.k(1), o.mul(C, s)));
}

/**
 * The deck's underside as a lower cloud's sky light (`deckSky`): the sky's own light that a deck over the sample's layer lets through,
 * carried by its underside where it covers the sky. Today's sky light at the sample is `least + (1 − least) u v`, `u` the cloud of its own
 * layer above it taken as `skyLightOf` takes it (e^(−above · its depth)) and `v` the deck's (the far grid's O times the openness); this
 * adds `(1 − least) u (1 − v) T(τD)`, the deck's covered part lit by the light it passes, T the two-stream's total for light from the
 * whole sky (its stand-in beam at μ 0.66: `A' / (1 + C' τD)`, A' = 0.995 and C' = 3/4 (1 − g); the stand-in's exponential, at most half a
 * percent, left out). `(1 − least) u (1 − v)` is worked as `(1 − least) own − (sky − least)` from today's own sky light, so it is nought
 * where no deck stands in exact arithmetic (single floats can leave a last place there, so the march chooses the term away where the
 * deck's depth is nought). `gain` is `deckSky` times A', `cTau` C' times the deck's depth, `own` u. Held at nought or more.
 */
export function deckSkyOf<N>(o: LightOps<N>, gain: N, cTau: N, own: N, least: N, sky: N): N {
  const covered = o.max(o.sub(o.mul(o.sub(o.k(1), least), own), o.sub(sky, least)), o.k(0));
  return o.div(o.mul(gain, covered), o.add(o.k(1), cTau));
}
