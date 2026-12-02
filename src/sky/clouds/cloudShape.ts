// The clouds' operations and the look's dials of the light and the map's read (the GPU port's pass 3, wave 1, maker V; the
// design's 2.2). The density itself is `cloudProfile.ts`' `profileAt` (the one model the march draws since the shape rebuild's
// step 2, 2 December): this file keeps what every part of the clouds is written over (`ShapeOps`: plain numbers for the node
// tests, `SHAPE_NUM`, and three's shading language for the card, which `cloudMarch.ts` hands its own) and `CLOUD_LOOK`, the
// owner's dials of the light (`cloudLight.ts`), the shape volume's frame and the map read (its lean, warp and anvil's reach).
//
// Until step 2 this file also held the older density model (`shapeOf`: a noise cut at the map's cover, with a detail volume's
// erosion, carve, lobes, tower billows, streets, edge bands and a heart's extinction lift added on) and that model's dials; the
// owner chose the profile model on Guerrilla's body and they were removed with everything only they read.
//
// Every number of look is a dial with its start and reason (`CLOUD_LOOK`, the owner's to move); none is SWG's.

/** The operations the shape is written over: numbers or nodes. */
export interface ShapeOps<N> {
  k(v: number): N;
  add(a: N, b: N): N;
  sub(a: N, b: N): N;
  mul(a: N, b: N): N;
  div(a: N, b: N): N;
  min(a: N, b: N): N;
  max(a: N, b: N): N;
  pow(a: N, b: N): N;
  clamp01(a: N): N;
  smoothstep(e0: N, e1: N, x: N): N;
  mix(a: N, b: N, t: N): N;
}

/** The operations over plain numbers (the node tests' and every pure twin's). */
export const SHAPE_NUM: ShapeOps<number> = {
  k: (v) => v,
  add: (a, b) => a + b,
  sub: (a, b) => a - b,
  mul: (a, b) => a * b,
  div: (a, b) => a / b,
  min: Math.min,
  max: Math.max,
  pow: Math.pow,
  clamp01: (a) => (a < 0 ? 0 : a > 1 ? 1 : a),
  smoothstep: (e0, e1, x) => {
    const t0 = (x - e0) / (e1 - e0);
    const t = t0 < 0 ? 0 : t0 > 1 ? 1 : t0;
    return t * t * (3 - 2 * t);
  },
  mix: (a, b, t) => a + (b - a) * t,
};

/**
 * The look of every layer: the owner's dials (each with its start and reason; `__debug.clouds({ tune: { look } })` and the
 * debug menu's `clouds` sliders move them, read by the card once a render). The density's own dials are `PROFILE_LOOK`
 * (`cloudProfile.ts`).
 */
export const CLOUD_LOOK = {
  /**
   * The shape volume's tile, metres, for a layer of 1,600 m cells (a cumulus's): 2048, its billows about 500 m, so a heap of a
   * kilometre is several. Each layer's own is this times its cell size over 1,600 m, taken to the nearest power of two (so the
   * drift's wrap never jumps it): an altocumulus of 700 m cells takes 1,024 m.
   */
  shapeTile: 2048,
  /**
   * The shape noise's vertical tile against its horizontal one: 2, its billows twice as tall as wide (a heap's towers stand up)
   * and a 9 km tower meeting its noise's repeat only twice. A whole number keeps a layer's base on the same noise as it drifts.
   */
  tallness: 2,
  /** How far the curl turns the noise composite's samples, metres at the base, falling to none at the top: 120, a ragged base. */
  curl: 120,
  /**
   * The anvil's window in a cloud's own column as the map read sees it: the anvil's reach downwind (`anvilReach`) eases in from
   * `anvilFrom` less 0.15 to `anvilTo`. The published method's window (Schneider, "Real-Time Volumetric Cloudscapes", GPU Pro 7,
   * 2016: the coverage's power eased from one to a half between seven and eight tenths of the height at a full anvil bias):
   * 0.7 and 0.8. The density's own anvil window and power are `PROFILE_LOOK`'s. The owner's to move.
   */
  anvilFrom: 0.7,
  anvilTo: 0.8,
  // ---- the light (`cloudLight.ts` reads these)
  /** The forward lobe's eccentricity (the silver lining round a cloud before the sun): 0.65, a water cloud's forward peak. */
  forward: 0.65,
  /** The back lobe's (the glow on a cloud's sunlit face seen with the sun behind you): −0.25. */
  back: -0.25,
  /** The forward lobe's share of the two: 0.6. */
  forwardShare: 0.6,
  /** The scattering albedo: 0.99, water droplets absorb almost nothing (a lower number greys every cloud). */
  albedo: 0.99,
  /**
   * Multiple scattering's three octaves (Wrenninge 2013, the owner's demo's three): each octave's extinction, light and
   * eccentricity times these, its index'th power: 0.5, 0.55, 0.6.
   */
  octaveExtinction: 0.5,
  octaveLight: 0.55,
  octavePhase: 0.6,
  /** "Powder": how much the thin edges facing away from the light darken, by depth toward the light (0 none, 1 Schneider's whole): 0.5. */
  powder: 0.5,
  /** The sky's light on the clouds, a factor on what the air's sky view gives: 1 as the air makes it. */
  ambient: 1,
  /** The ambient light at a layer's base against its top (a cloud's belly sees the ground, its top the sky): 0.45. */
  belly: 0.45,
  /** The light march's cone, its widest share of the distance stepped: 0.35 (the light reads a soft cone, not a line). */
  cone: 0.35,
  /**
   * Pass 3, wave 2 (maker B): the night's drama, the owner's option ("real nights, drama an option: a night-floor dial he
   * sets"): the share of the sky round's night floor (`SHADE_TUNE.floor`'s light from the whole sky, which lights the land) the
   * clouds take in their ambient, eased in as the sun goes 0 to 6 degrees down. 0 to start, a real night: the clouds are lit by
   * the moons and the sky they hide alone, so on a moonless night in the wild a cloud shows only as stars missing, and under a
   * moon its edges silver. 1: the clouds lit by the floor as the land is (a readable night, the two agreeing); above it, drama.
   * Where no star system is applied there is no floor, and the clouds keep SWG's moon.
   */
  nightDrama: 0,
  // ---- the look wave, round 1: light that knows its depth in the cloud (`cloudLight.ts`; the plan's ranks 2 and 4)
  /**
   * The sharp forward lobe's share of single scattering (the silver rim round a cloud before the sun), added to the two lobes
   * (the owner's demo's way, so the rim takes nothing from a lit face's body light): 0.15, a rim that reads against the sky
   * without whitening the whole lit face. 0 is the two lobes alone, as wave 2 drew.
   */
  rim: 0.15,
  /** The rim lobe's eccentricity: 0.9, near the forward peak droplets really have, so the rim is a thin line, not a halo. */
  rimSharp: 0.9,
  /**
   * The rim's extra share at a low sun (eased in from 15 degrees up to the horizon): 0.35, the brighter sunset rim of the
   * cinematic dials (Guerrilla's and Rockstar's both; openly not physical). 0: the same rim all day.
   */
  rimLow: 0.35,
  /**
   * The inner glow with the sun ahead: the deep heart's light raised by this share as the depth toward the light fills in
   * (Guerrilla's 2023 talk's "inner glow", its relaxed curve): 0.4, a glow that shows inside a cloud before the sun without washing out its dark
   * heart. 0 none. (The density's own glow by depth beside it takes this at `PROFILE_LOOK.todayGlow` of itself.)
   */
  glow: 0.4,
  /**
   * How strongly the cloud above a sample takes the sky's light away (the 2023 talk's sky light = (1 − profile) ×
   * e^(−density above), the profile being `belly`; the (1 − profile) by depth is the 2022 talk's, which the profile model's
   * `ambientDepthOf` adds): 1, as the density above says, so storm bases and hearts go dark.
   * 0: the sky's light unoccluded, as wave 2 drew.
   */
  skyAbove: 1,
  /**
   * The share of a cell's column above a sample counted as cloud for the sky's light (the map's grade and cell top give the
   * column; the shape's cut and erosion leave gaps in it): 0.35, set as about what the older model's carve left of a heap's
   * middle and kept so.
   */
  skyFill: 0.35,
  /**
   * The least of the sky's light left under the thickest cloud above: 0.08, light from the sides and the ground a real storm
   * base keeps, so it is near black but still shows its folds.
   */
  skyLeast: 0.08,
  /**
   * How the light march's depth takes away the sky's light from the sun's side (Red Dead Redemption 2's borrowing): the
   * sunward third of the ambient is taken by `exp(−τ × this)`, so a cloud's shaded side takes the sky's blue-grey from the
   * zenith and the far side while its lit side keeps the sun's colour (two colours at dusk, §1 item 8): 0.5. 0: the whole
   * sky on every side, as wave 2 drew.
   */
  skyBorrow: 0.5,
  // ---- the look wave, round 2: lean and changing edges, the lit colours, the moon
  /**
   * How far a cloud leans downwind, metres across per metre up at a wind aloft of 10 m/s (more in a stronger wind, held under
   * twice): 0.25, so a 9 km tower's top stands some 2 km downwind of its foot (the shear aloft). 0: upright.
   */
  lean: 0.25,
  /**
   * How far an anvil spreads downwind of its tower's cell at its full anvil, metres: 6000, so a cumulonimbus's top fans out
   * past its own cell as a flat, wind-blown plume (the talks' supercell renders, his far anvil photos). 0: in its cell alone.
   */
  anvilReach: 6000,
  /**
   * How far the map's read is warped sideways by the curl picture walked up each column, metres either way: 400, so a tower's
   * wall bulges in lobes of about a kilometre up its height (his building cumulus, the talks' towers) instead of standing as its
   * cell's cylinder, a heap's outline is no disc, and a sheet's gaps lose the straight edges of the map's axis lattice
   * (Mustafar's ash lid). 0: the map read where the point stands.
   */
  warp: 400,
  /**
   * How fast the noise composite churns against the shape, m/s (rising through the cloud on its own clock, the curl turning on
   * another): 0.8, so an edge's frays change over a minute or two and a heap's billows climb (the 2023 talk's time-lapse
   * frames). 0: the composite rides the shape unchanged.
   */
  evolve: 0.8,
  /**
   * Darker rain bellies: optical depth added to the cloud above a sample in the lowest third of a column some 8 km tall (eased
   * in from 2.5 km), so a storm's or a nimbostratus's base takes less of the sky's light: 1.5. 0: the column alone.
   */
  rainBelly: 1.5,
  /**
   * Toward a neutral white, by day, the share the clouds' sunlight is taken at the same luminance (the eye's balance under sun
   * and sky together: his noon photo's tops are white, not cream), held whole down to `neutralFrom` and eased out to the sun's
   * own colour by `neutralTo`. The colour wave (pass 3, W1; his answer of 29 November): 1, full strength, since his 20 degree
   * photos' tops are white (L* 92, warmth -0.03) where round 2's 0.6, eased out from 35 degrees, kept only a tenth of itself at
   * his 20 degree stands (the voxel skeptic: the tops' warmth +0.19 against his -0.03). 0: the sun's colour through the air as
   * it is. Round 2's look: 0.6 with the window at 35 and 15.
   */
  sunNeutral: 1,
  /**
   * The colour wave (pass 3, W1; his answer): the sun's height, degrees, down to which the white balance holds whole: 10, since
   * golden light shows in his photos only below about 10 degrees (his 20 degree afternoon is white). Round 2's window began at 35.
   */
  neutralFrom: 10,
  /**
   * ...and the height, degrees, by which it has eased out to the sun's own colour: 3, so his 3.6 degree cirrus is still cream to
   * gold through the fade (warmth 0.10 to 0.31, never orange) and a sunset keeps the sun's colour whole. Round 2's ended at 15.
   */
  neutralTo: 3,
  /**
   * The clouds' ambient once the sun is low, a share of itself eased in from 12 degrees up to the horizon: 0.55, meant to let a
   * lit side take the sun's orange rather than orange with the sky's blue over it. It does not: the skeptic measured Naboo's
   * dusk lit warmth at 0.247, 0.238 and 0.240 with 0.55, 0.2 and 0, so the pink is not the ambient's and its cause is still to
   * trace (the sun's colour through the air at the cloud's height, the air between eye and cloud). Kept at its start until
   * then. 1: the ambient all day.
   */
  duskAmbient: 0.55,
  /**
   * The moon's light on the clouds, a factor (the long exposure his moonlit photo has, as the night floor lifts the land): 3,
   * so a moonlit night silvers the edges round the moon through the rim and the glow. 1: the moon as the air gives it. Round 2
   * started it at 8; since round 3's `octaveGain` 3 multiplies the moon's light as it does the sun's, 8 overshot (round 3's
   * skeptic: moonlit p95 75 against his photo's 69, the clouds' darkest tenth 3.5 times the night sky), so 3 keeps round 2's
   * moonlit look, about 8 over the gain.
   */
  moonLight: 3,
  // ---- the look wave, round 3 (chunk A): a lit face as bright as a cloud's
  /**
   * Multiple scattering's strength, a factor on its octaves' light (`octaveLight`, its square and its cube): 3, so a cloud's lit
   * face sends about a fifth of the sun's light toward the eye, as a white wall does (the owner's demo weights the octaves 2.0,
   * 1.0 and 0.5, some 3.6 and 3.3 times our first two; his noon photo's tops are L* 93 where ours were 64 to 69; and at dusk a
   * lit side this dim was outshone by the violet air in front of it, which turned its orange pink). 1: round 2's light.
   */
  octaveGain: 3,
  /**
   * The air between the eye and a cloud, a share: what it takes from the cloud's light and what it lays over it (the haze pass's
   * rule at the cloud's mean distance) eased from none (0) to the whole (1). 1 to start, as the air makes it. Round 3's trace of
   * the pink dusk, measured switch by switch: this air at 0 changes nothing (lit warmth 0.255 against 0.250), nor the ambient,
   * the octaves or the lobes; the cause is the sun's own light at the cloud's height through Naboo's live air, magenta at a
   * 3 degree sun because the fit holds its ozone at the four-times-Earth ceiling (with that world's `ozoneMax` at 1 the lit
   * sides turn toward orange: warmth 0.29 to 0.31, colour 1 / 0.65 / 0.41, against 0.12 at the start and his photo's 0.68, as
   * round 3's skeptic measured with clouds-off twins at the same ozone; the maker's 0.54 was against a twin at the old ozone).
   * Under 1 is a cinematic choice; the ozone ceiling is the owner's.
   */
  airFront: 1,
  // ---- the colour wave (pass 3, W1 of the voxel study's corrected plan): the shade at his photo stands
  /**
   * The multiple-scattering octaves' light at a layer's base against its top, eased up the layer (`mix(this, 1, h)`): 0.6, the
   * owner's demo's ramp (its octaves times 0.6 at the box's foot), since less light has been scattered round into a cloud's
   * foot from above than into its top. 1: no ramp, as round 3 drew.
   */
  octaveBase: 0.6,
  /**
   * The light the ground throws up into a cloud's base, a share of the ground's own radiance under the sun (its albedo, the
   * world's air record's, times the sun's light at the ground over pi), fading to none at the layer's top: 0.5, since the lower
   * half of the sphere a cloud's base sees is the ground (a sunlit field or desert warms a heap's belly, the demo's ground
   * bounce, round 3's lessons item 5). 0: none, as round 3 drew.
   */
  groundBounce: 0.5,
};

/** The look's dials' ranges (the debug menu's sliders and the console's clamps). */
export const CLOUD_LOOK_RANGE: Readonly<Record<keyof typeof CLOUD_LOOK, readonly [number, number]>> = {
  shapeTile: [1024, 16384],
  tallness: [1, 8],
  curl: [0, 600],
  anvilFrom: [0, 0.99],
  anvilTo: [0.01, 1],
  forward: [0, 0.95],
  back: [-0.9, 0],
  forwardShare: [0, 1],
  albedo: [0.5, 1],
  octaveExtinction: [0.05, 1],
  octaveLight: [0, 1],
  octavePhase: [0, 1],
  powder: [0, 1],
  ambient: [0, 4],
  belly: [0, 1.5],
  cone: [0, 1.5],
  nightDrama: [0, 4],
  rim: [0, 0.9],
  rimSharp: [0, 0.98],
  rimLow: [0, 0.9],
  glow: [0, 4],
  skyAbove: [0, 4],
  skyFill: [0, 1],
  skyLeast: [0, 1],
  skyBorrow: [0, 4],
  lean: [0, 1.5],
  anvilReach: [0, 20_000],
  warp: [0, 3000],
  evolve: [0, 8],
  rainBelly: [0, 6],
  sunNeutral: [0, 1],
  neutralFrom: [0, 90],
  neutralTo: [-6, 89],
  duskAmbient: [0, 1],
  moonLight: [0, 40],
  octaveGain: [0, 8],
  airFront: [0, 1],
  octaveBase: [0, 1],
  groundBounce: [0, 4],
};

/** Set the look's dials from the console (each held to its range): answers what was held or refused, in words. */
export function tuneLook(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (!(k in CLOUD_LOOK)) {
      said.push(`${k} is not a look dial (${Object.keys(CLOUD_LOOK).join(', ')})`);
      continue;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      said.push(`${k} wants a number`);
      continue;
    }
    const [lo, hi] = CLOUD_LOOK_RANGE[k as keyof typeof CLOUD_LOOK];
    const c = v < lo ? lo : v > hi ? hi : v;
    if (c !== v) said.push(`${k} held to ${c} (its range ${lo} to ${hi})`);
    (CLOUD_LOOK as Record<string, number>)[k] = c;
  }
  return said;
}
