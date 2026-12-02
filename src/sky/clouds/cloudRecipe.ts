// His recipe (pass 3's shape rebuild, the overnight experiment of 2 December): a second density the console and the lab can
// switch to beside ours, off in the game, built after the method of the 2016 Stingray clouds plugin and post, from the maths
// restated in `A:\swg3js\port\pass3-design\shape-rebuild\jpgrenier.md` (its "Exact addenda"); none of its code, comments or
// textures. Whole clouds and groups of clouds are drawn by a large tiling 3D noise cut by a threshold that the coverage and a
// height curve set, where ours draws each heap from a 2D layout map and erodes it with small noise.
//
// Pure: no three here. Everything is written once over operations: the noise (`NoiseOps`, `NoiseKit`: plain numbers for the node
// tests, three's shading language for the bake's computes, `cloudRecipeGpu.ts`) and the cloud (`ShapeOps`, `cloudShape.ts`: the
// march's own node operations), so the card's graphs are these functions and the tests run the very same with numbers.
//
//   1. **His noise set** (baked once by our compute when the recipe is first switched on): the shape volume, 256 cubed, red a
//      seven-octave Perlin dilated by a three-octave Worley at 6 cells a tile, green one minus that very Worley, blue and alpha
//      one minus it at 12 and 24 (`shapeTexelOf`); the detail volume, 64 cubed, the three-octave Worley at 10, 15, 20 and 10
//      (`detailTexelOf`); the curl picture, 128 square (`curlTexelOf`).
//   2. **His weather map**: four signals of a five-octave Perlin over a world square and the storm's mix (`weatherTexelOf`),
//      each channel sliding at its own speed, recomputed by compute on the card while his weather is on.
//   3. **His cloud** (`recipeFrameOf`, `recipeLowOf`, `recipeDetailOf`, `recipeRiseOf`): the type's height gradient, the
//      threshold, the three erosions by the shape's Worley channels, the detail's three with its wispy-to-billowy flip, the
//      density rising with altitude; handed to OUR light as the extinction our light already takes.
// Every number of look or pace is a dial (`RECIPE_TUNE`, with its start, his wherever the notes give one; its reason in
// `cloudDials.ts`' notes). Alto and cirro layers are drawn by the recipe too while it is on, and look wrong: they get their own
// models later.

import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_TYPES, CLOUD_TYPE_TUNE, type CloudTypeId } from './cloudLayers.ts';
import { SHAPE_NUM, type ShapeOps } from './cloudShape.ts';

// ------------------------------------------------------------------------------------------------ the dials

/**
 * His recipe's dials (feel is the owner's: each start is his number wherever the notes give one, else a start said so in its
 * note in `cloudDials.ts`). Read by the march's frame (`cloudRecipeGpu.ts`' `writeRecipeFrame`) and the bake.
 */
export const RECIPE_TUNE = {
  /** The switch: 0 ours, 1 his recipe. Off in the game; on, the noise bakes and the program builds behind the loading screen. */
  on: 0,
  /** The shape volume's red: Perlin dilated by Worley, 0 all Perlin to 1 all Worley: his 0.3 (fluffy against billowy). Re-bakes. */
  dilate: 0.3,
  /**
   * His weather map on (1) or the three dials below in its place (0): 0, his (his plugin has this mode: with no weather picture it
   * reads one coverage, type and wetness for the whole sky, and its starts are off, 0.35, 0.5 and 0; checked 2 December).
   */
  weather: 0,
  /** The coverage while the weather is off: his 0.35 (inside his map's own spread of 0.1 to 0.5). */
  coverage: 0.35,
  /** The type while the weather is off: his is 0.5 for the whole sky; ours -1 takes each layer's types (`RECIPE_TYPE_VALUE`, cumulus his 0.5); 0 to 1 overrides every layer. */
  type: -1,
  /** The wetness while the weather is off: his 0 (no shape term reads it; his picks look terms, which come with the light later). */
  wetness: 0,
  /** The weather map's world square, metres: his some 50 km. */
  weatherSquare: 50_000,
  /** The weather's base speed, m/s across the world for a channel of slide 1 at a wind aloft of 10 m/s (it follows our wind). */
  weatherSpeed: 4,
  /** The coverage channel's slide, a multiple of `weatherSpeed`: his 2. */
  coverSlide: 2,
  /** The type channel's slide (the wetness and storm signals slide with it, his): his 2. */
  typeSlide: 2,
  /** The wetness channel's slide: his 1 (his procedural map slides the wetness with the type, so nothing reads it yet). */
  wetSlide: 1,
  /** Metres the shape volume repeats over (read at world height, isotropic): his some 16,667. */
  shapeTile: 16_667,
  /** Metres the detail volume repeats over: his some 2,778 (a sixth of the shape's). */
  detailTile: 2_778,
  /** Metres the curl picture repeats over (2D, at the horizontal place): his some 1,667 (a tenth of the shape's). */
  curlTile: 1_667,
  /** Metres the curl moves the detail's read at a layer's base, less toward the top by (1 - altitude / 2): his 0.025 of a detail tile. */
  curlReach: 69.4,
  /** Metres from the camera at which the coverage starts to fade: his 5,000. */
  fadeFrom: 5_000,
  /** Metres over which it fades to none: his 20,000. */
  fadeSpan: 20_000,
  /** Metres at which the far clouds' extra bottom coverage is whole: his 12,000. */
  farReach: 12_000,
  /** The three low erosions' strength by the shape's Worley channels: his 0.3. */
  erodeLow: 0.3,
  /** The three detail erosions' strength: his 0.25. */
  erodeHigh: 0.25,
  /** A factor on our extinction (our sigma, each type's and each layer's density): 1. */
  density: 1,
  /** How the whole noise (shape and detail together) slides, a multiple of our wind's drift: 1. */
  slide: 1,
  /** How fast the noise rises through the cloud, m/s: his 3.5. */
  rise: 3.5,
  /** The curl's own slide on top of the noise's, a multiple of our drift: his 0. */
  curlSlide: 0,
  /** The light march's samples read the detail only while the view ray lets more than this through: his 0.3 (1 never). */
  lightDetail: 0.3,
  // ---- Ours, not his (the owner's morph and two extras of our own, 2 December night): each starts where his recipe stands as his.
  /** Our storm, 0 to 1, on top of his weather map or the dials: the coverage moves toward `stormCover`, the type rises by the storm's square toward 1, the wetness by the storm: 0. */
  storm: 0,
  /**
   * The coverage the storm moves toward: 0.1, the floor of his map's own coverage, under his cumulus's 0.35, so a storm thickens the
   * field as his own storm signal does (it lowers his coverage by half the storm: in his formula a lower coverage is more cloud).
   */
  stormCover: 0.1,
  /** Our anvil (his recipe has none): how far the cut falls near the layer's top as the type passes 0.75 (a share of his threshold taken away at type 1): 0.9. */
  anvil: 0.9,
  /** The share of the layer from which the anvil's spread rises to whole at the top: 0.7. */
  anvilFrom: 0.7,
  /** Metres the anvil's read leans downwind over the layer at type 1 (the top's lean, growing with the height's square): 2,000. */
  anvilLean: 2_000,
  /** The shape read's own slide on top of the whole noise's, a multiple of our drift: 0 (his: the shape and the detail slide together). */
  shapeSlide: 0,
  /** The shape read's own rise on top of the whole noise's, m/s: 0. */
  shapeRise: 0,
  /** The detail read's own slide on top of the whole noise's, a multiple of our drift: 0. */
  detailSlide: 0,
  /** The detail read's own rise on top of the whole noise's, m/s: 0. */
  detailRise: 0,
  /** Metres a second read of the curl moves the shape's read sideways (our slow warp of the outlines): 0, off. */
  warp: 0,
  /** Metres that warp's curl repeats over: 16,667 (the shape's own tile). */
  warpTile: 16_667,
  /** The warp's own slide, a multiple of our drift: 0.5 (half the clouds' own). */
  warpSlide: 0.5,
};

/** Every dial's start (his recipe's and ours'), kept as the module loads: the lab's presets put these back. */
export const RECIPE_START: Readonly<typeof RECIPE_TUNE> = Object.freeze({ ...RECIPE_TUNE });

export type RecipeDial = keyof typeof RECIPE_TUNE;

/** The dials' ranges (the console's clamps and a menu's sliders). */
export const RECIPE_RANGE: Readonly<Record<RecipeDial, readonly [number, number]>> = {
  on: [0, 1],
  dilate: [0, 1],
  weather: [0, 1],
  coverage: [0, 1],
  type: [-1, 1],
  wetness: [0, 1],
  weatherSquare: [5_000, 400_000],
  weatherSpeed: [0, 40],
  coverSlide: [0, 10],
  typeSlide: [0, 10],
  wetSlide: [0, 10],
  shapeTile: [2_000, 100_000],
  detailTile: [200, 20_000],
  curlTile: [200, 20_000],
  curlReach: [0, 1_000],
  fadeFrom: [0, 100_000],
  fadeSpan: [100, 100_000],
  farReach: [100, 100_000],
  erodeLow: [0, 2],
  erodeHigh: [0, 2],
  density: [0, 8],
  slide: [0, 4],
  rise: [-20, 20],
  curlSlide: [-4, 4],
  lightDetail: [0, 1],
  storm: [0, 1],
  stormCover: [0, 1],
  anvil: [0, 1],
  anvilFrom: [0, 0.95],
  anvilLean: [0, 20_000],
  shapeSlide: [-4, 4],
  shapeRise: [-20, 20],
  detailSlide: [-4, 4],
  detailRise: [-20, 20],
  warp: [0, 4_000],
  warpTile: [1_000, 100_000],
  warpSlide: [-4, 4],
};

/** Dials that are a switch (held to 0 or 1). */
const SWITCHES: ReadonlySet<string> = new Set(['on', 'weather']);

/**
 * What a change of the dials asks of the card (`tuneRecipe`'s answer beside its words): `ask` the recipe's preparation (switched
 * on, or its noise to bake again for a moved `dilate`), which the march's side runs behind the loading screen.
 */
export const RECIPE_ASK = { ask: false };

/** Set his recipe's dials from the console (each held to its range): answers what was held or refused, in words. */
export function tuneRecipe(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (!(k in RECIPE_TUNE)) {
      said.push(`${k} is not one of his recipe's dials (${Object.keys(RECIPE_TUNE).join(', ')})`);
      continue;
    }
    const n = typeof v === 'boolean' ? (v ? 1 : 0) : v;
    if (typeof n !== 'number' || !Number.isFinite(n)) {
      said.push(`${k} wants a number`);
      continue;
    }
    const [lo, hi] = RECIPE_RANGE[k as RecipeDial];
    let c = n < lo ? lo : n > hi ? hi : n;
    if (SWITCHES.has(k)) c = c >= 0.5 ? 1 : 0;
    if (c !== n) said.push(`${k} held to ${c} (its range ${lo} to ${hi}${SWITCHES.has(k) ? ', a switch' : ''})`);
    const was = RECIPE_TUNE[k as RecipeDial];
    RECIPE_TUNE[k as RecipeDial] = c;
    if ((k === 'on' && c === 1) || (k === 'dilate' && c !== was)) RECIPE_ASK.ask = true;
  }
  return said;
}

/**
 * The curtain the app hands the clouds (`main.ts`): the work run behind a loading screen (the game held, the screen shown, the
 * work, the sweep, the screen hidden). Null where no app stands (the node tests): the work then runs off the frame with ours
 * drawn until it lands.
 */
export const RECIPE_CURTAIN: { run: ((what: string, work: () => Promise<void>) => Promise<unknown>) | null } = { run: null };

// ------------------------------------------------------------------------------------------------ the sizes and the noise's rules

/** The pictures' sizes, texels a side (not dials: his, and the bake's memory: the shape 64 MiB). */
export const RECIPE_SIZES = { shape: 256, detail: 64, curl: 128, weather: 256 } as const;

/**
 * His noise's rules (not dials: a rule changed is another noise). Periods and cells are whole numbers across a tile, so every
 * picture tiles; `slabs` is how many slices of its depth the shape volume is baked in (8 of 256 deep a dispatch, well under
 * the browser's GPU watchdog).
 */
export const RECIPE_SPEC = {
  shape: { perlinBase: 4, perlinOctaves: 7, worley: [6, 12, 24] as readonly number[] },
  /** His three-octave Worley: (1 - F1 at s) less this times F1 at 2s and at 4s (subtractive). */
  worleyOctave: 0.3,
  detail: { worley: [10, 15, 20, 10] as readonly number[] },
  /** The ranges each value is carried from onto 0 to 1 (his): Perlin, the red's Worley, the other Worleys, the detail's. */
  remap: { perlin: [0.3, 1.4] as readonly number[], worleyRed: [-0.3, 1.3] as readonly number[], worley: [-0.4, 1.0] as readonly number[], detail: [-0.2, 1.0] as readonly number[] },
  /** The curl's Perlin: five octaves from 3 periods, central differences of 0.05 of its tile. */
  curl: { base: 3, octaves: 5, eps: 0.05 },
  /** His frequency steps between the curl's and the weather's octaves (off two, so their lattices never line up). */
  offTwo: [2.02, 2.03, 2.01, 2.01] as readonly number[],
  /** The weather's four signals: periods across the square at the first octave and their slice (his). */
  weather: { coverage: { base: 2, z: 0 }, type: { base: 4, z: 500 }, wetness: { base: 5.5, z: 100 }, storm: { base: 2, z: 200 }, from: [0.5, 1.3] as readonly number[] },
  slabs: 32,
} as const;

/** Each noise's own salt (a new noise everywhere if changed; not dials). */
export const RECIPE_SALT = { perlin: 0x51a7e001, worley: 0x2c9b4d17, detail: 0x7e3f0a95, curl: 0x13c6b8e3, cover: 0x6d2e5f41, type: 0x0b8a7c63, wet: 0x48f1d2a9, storm: 0x35e7c0bd } as const;

/** The z lattice's period for the 2D noises (the curl's and the weather's): never reached, so their slices stay apart. */
export const RECIPE_Z_PERIOD = 65536;

/**
 * The curl's scale into about [-1, 1] (his decode to ±1): one over its first octave's steepest slope, 2π times its 3 periods
 * times the octave's 0.75, so the field stands within ±1, clamped there.
 */
export const RECIPE_CURL_NORM = 1 / (2 * Math.PI * 3 * 0.75);

/**
 * Whole periods nearest his off-two products (`base` times 2.02, times 2.03, ...): his map's steps do not tile; ours must, so
 * each octave's period is rounded to a whole number and each octave is shifted by its own fraction of a cell
 * (`octaveShiftOf`): a grid breaker that tiles. 3 gives 3, 6, 12, 25, 50; 2 gives 2, 4, 8, 16, 33; 5.5 gives 6, 11, 23, 45, 91.
 */
export function offTwoPeriods(base: number, octaves: number): number[] {
  const out: number[] = [];
  let f = base;
  for (let o = 0; o < octaves; o++) {
    out.push(Math.max(1, Math.round(f)));
    f *= RECIPE_SPEC.offTwo[Math.min(o, RECIPE_SPEC.offTwo.length - 1)];
  }
  return out;
}

/** An octave's own shift, a fraction of a cell each way (the golden ratio's and the plastic number's multiples). */
export function octaveShiftOf(octave: number): [number, number] {
  const a = (octave + 1) * 0.6180339887498949;
  const b = (octave + 1) * 0.7548776662466927;
  return [a - Math.floor(a), b - Math.floor(b)];
}

// ------------------------------------------------------------------------------------------------ the hash

/**
 * PCG's three-wide step (Jarzynski and Olano 2020, "pcg3d") over plain numbers: three unsigned whole numbers in, three fractions
 * in [0, 1) into `out` (the card's twin is `cloudNoise.ts`' `pcg3Node`, the same bits on every card).
 */
export function pcg3Number(ax: number, ay: number, az: number, out: Float64Array | number[]): void {
  let x = (Math.imul(ax >>> 0, 1664525) + 1013904223) >>> 0;
  let y = (Math.imul(ay >>> 0, 1664525) + 1013904223) >>> 0;
  let z = (Math.imul(az >>> 0, 1664525) + 1013904223) >>> 0;
  x = (x + Math.imul(y, z)) >>> 0;
  y = (y + Math.imul(z, x)) >>> 0;
  z = (z + Math.imul(x, y)) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  y = (y ^ (y >>> 16)) >>> 0;
  z = (z ^ (z >>> 16)) >>> 0;
  x = (x + Math.imul(y, z)) >>> 0;
  y = (y + Math.imul(z, x)) >>> 0;
  z = (z + Math.imul(x, y)) >>> 0;
  out[0] = x / 4294967296;
  out[1] = y / 4294967296;
  out[2] = z / 4294967296;
}

// ------------------------------------------------------------------------------------------------ the noise's operations

/** The operations the noise is written over: the shape's (`ShapeOps`) and a floor, a kept value, a salt, a hash and a 27-cell least. */
export interface NoiseOps<N> extends ShapeOps<N> {
  floor(a: N): N;
  /** A value kept in a variable (the card's `toVar`, so a value a loop reads is worked once, before it); itself for numbers. */
  keep(a: N): N;
  /** A salt (an unsigned whole number) as the hash takes it. */
  salt(v: number): N;
  /** PCG3D of three whole lattice coordinates (already wrapped into their periods), the first salted: three fractions in [0, 1). */
  hash3(x: N, y: N, z: N, salt: N): readonly [N, N, N];
  /** The least of `f` over the 27 cells round a cell (each offset -1, 0 or 1), in the card's own loop. */
  least27(f: (ox: N, oy: N, oz: N) => N): N;
}

/** The noise's two primitives as the bake calls them (the card's: functions of the program, each call one call). */
export interface NoiseKit<N> {
  o: NoiseOps<N>;
  /** Worley's F1 (squared, clamped) at `cells` a tile, the place in tiles. */
  worley(x: N, y: N, z: N, cells: N, salt: N): N;
  /** Perlin's gradient noise at a place in lattice cells, tiling at `pxy` across and `pz` up. */
  gradient(x: N, y: N, z: N, pxy: N, pz: N, salt: N): N;
}

const HASH_OUT = new Float64Array(3);

/** The noise's operations over plain numbers (the node tests' twin). */
export const NOISE_NUM: NoiseOps<number> = {
  ...SHAPE_NUM,
  floor: Math.floor,
  keep: (a) => a,
  salt: (v) => v >>> 0,
  hash3: (x, y, z, s) => {
    pcg3Number(x + s, y, z, HASH_OUT);
    return [HASH_OUT[0], HASH_OUT[1], HASH_OUT[2]];
  },
  least27: (f) => {
    let b = 8;
    for (let i = 0; i < 27; i++) {
      const v = f((i % 3) - 1, (Math.floor(i / 3) % 3) - 1, Math.floor(i / 9) - 1);
      if (v < b) b = v;
    }
    return b;
  },
};

/** The kit over plain numbers. */
export const NOISE_KIT_NUM: NoiseKit<number> = {
  o: NOISE_NUM,
  worley: (x, y, z, cells, salt) => worleyF1Of(NOISE_NUM, x, y, z, cells, salt),
  gradient: (x, y, z, pxy, pz, salt) => gradientOf(NOISE_NUM, x, y, z, pxy, pz, salt),
};

/**
 * A whole lattice coordinate wrapped into [0, p): `c - p floor((c + 0.5) / p)`. The half keeps the quotient half a period's
 * share away from a whole number, so the card's division (a few units in the last place) never floors it the wrong way.
 */
export function wrapOf<N>(o: NoiseOps<N>, c: N, p: N): N {
  return o.sub(c, o.mul(p, o.floor(o.div(o.add(c, o.k(0.5)), p))));
}

/**
 * Worley's F1 at `cells` a tile (his octave): one feature point a cell from a hash that repeats every `cells` cells (so it tiles),
 * the lattice shifted by half a cell, the 27 cells round searched, the SQUARED distance (no root: rounder cells, sharper creases),
 * clamped to [0, 1]. The place `x, y, z` in tiles.
 */
export function worleyF1Of<N>(o: NoiseOps<N>, x: N, y: N, z: N, cells: N, salt: N): N {
  const half = o.k(0.5);
  const gx = o.add(o.mul(x, cells), half);
  const gy = o.add(o.mul(y, cells), half);
  const gz = o.add(o.mul(z, cells), half);
  const ix = o.keep(o.floor(gx));
  const iy = o.keep(o.floor(gy));
  const iz = o.keep(o.floor(gz));
  const fx = o.keep(o.sub(gx, ix));
  const fy = o.keep(o.sub(gy, iy));
  const fz = o.keep(o.sub(gz, iz));
  const d2 = o.least27((ox, oy, oz) => {
    const h = o.hash3(wrapOf(o, o.add(ix, ox), cells), wrapOf(o, o.add(iy, oy), cells), wrapOf(o, o.add(iz, oz), cells), salt);
    const dx = o.sub(o.add(ox, h[0]), fx);
    const dy = o.sub(o.add(oy, h[1]), fy);
    const dz = o.sub(o.add(oz, h[2]), fz);
    return o.add(o.add(o.mul(dx, dx), o.mul(dy, dy)), o.mul(dz, dz));
  });
  return o.clamp01(d2);
}

/**
 * The gradient's dot product with a corner's offset, the gradient one of the twelve edge directions of Perlin's 2002 noise,
 * chosen by a hash fraction `h`: (0, ±1, ±1), (±1, 0, ±1) or (±1, ±1, 0). Written by arithmetic (no branch).
 */
export function gradDotOf<N>(o: NoiseOps<N>, h: N, dx: N, dy: N, dz: N): N {
  const one = o.k(1);
  const two = o.k(2);
  const i = o.floor(o.mul(h, o.k(12)));
  const a = o.floor(o.mul(i, o.k(0.25)));
  const s = o.sub(i, o.mul(a, o.k(4)));
  const sh = o.floor(o.mul(s, o.k(0.5)));
  const s1 = o.sub(one, o.mul(two, o.sub(s, o.mul(sh, two))));
  const s2 = o.sub(one, o.mul(two, sh));
  const e0 = o.clamp01(o.sub(one, a));
  const e2 = o.clamp01(o.sub(a, one));
  const e1 = o.sub(o.sub(one, e0), e2);
  const u = o.add(o.mul(e0, dy), o.mul(o.add(e1, e2), dx));
  const v = o.add(o.mul(o.add(e0, e1), dz), o.mul(e2, dy));
  return o.add(o.mul(s1, u), o.mul(s2, v));
}

/** The eight corners of a lattice cell (the trilinear blend's order). */
const CORNERS: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];

/** Perlin's quintic fade. */
function fadeOf<N>(o: NoiseOps<N>, t: N): N {
  return o.mul(o.mul(o.mul(t, t), t), o.add(o.mul(t, o.sub(o.mul(t, o.k(6)), o.k(15))), o.k(10)));
}

/**
 * Perlin's gradient noise at a place in lattice cells (quintic fade, a gradient from a hash at each corner), tiling at `pxy`
 * cells across and `pz` up: about -1 to 1 (his "normalised to about ±1").
 */
export function gradientOf<N>(o: NoiseOps<N>, x: N, y: N, z: N, pxy: N, pz: N, salt: N): N {
  const ix = o.keep(o.floor(x));
  const iy = o.keep(o.floor(y));
  const iz = o.keep(o.floor(z));
  const fx = o.keep(o.sub(x, ix));
  const fy = o.keep(o.sub(y, iy));
  const fz = o.keep(o.sub(z, iz));
  const n: N[] = [];
  for (const c of CORNERS) {
    const h = o.hash3(wrapOf(o, o.add(ix, o.k(c[0])), pxy), wrapOf(o, o.add(iy, o.k(c[1])), pxy), wrapOf(o, o.add(iz, o.k(c[2])), pz), salt);
    n.push(o.keep(gradDotOf(o, h[0], o.sub(fx, o.k(c[0])), o.sub(fy, o.k(c[1])), o.sub(fz, o.k(c[2])))));
  }
  const ux = fadeOf(o, fx);
  const uy = fadeOf(o, fy);
  const uz = fadeOf(o, fz);
  const x00 = o.mix(n[0], n[1], ux);
  const x10 = o.mix(n[2], n[3], ux);
  const x01 = o.mix(n[4], n[5], ux);
  const x11 = o.mix(n[6], n[7], ux);
  return o.mix(o.mix(x00, x10, uy), o.mix(x01, x11, uy), uz);
}

/** One of his Perlin octaves: 0.5 + 0.75 times the gradient noise (about -0.25 to 1.25). */
export function perlinOctaveOf<N>(o: NoiseOps<N>, n: N): N {
  return o.add(o.k(0.5), o.mul(o.k(0.75), n));
}

/** His three-octave Worley from its three F1s (coarse to fine): (1 - F1 at s) - 0.3 F1 at 2s - 0.3 F1 at 4s (subtractive). */
export function worley3Of<N>(o: NoiseOps<N>, f1: N, f2: N, f4: N): N {
  const w = o.k(RECIPE_SPEC.worleyOctave);
  return o.sub(o.sub(o.sub(o.k(1), f1), o.mul(w, f2)), o.mul(w, f4));
}

/** A value carried from [lo, hi] onto [0, 1] (not clamped). */
export function rangeOf<N>(o: NoiseOps<N> | ShapeOps<N>, v: N, lo: number, hi: number): N {
  return o.div(o.sub(v, o.k(lo)), o.k(hi - lo));
}

/**
 * His dilation of Perlin `p` by Worley `w` with ratio `x` (0 all Perlin to 1 all Worley): below a half, with u = x / 0.5,
 * (p + u w) mix(1, 0.5, u^0.75); from a half up, with u = (x - 0.5) / 0.5, (w + (1 - u) p) mix(0.5, 1, u^(1/0.75)). Both are
 * worked and one taken by a step at a half (where they agree), so the card takes no branch. At 0.3: (p + 0.6 w) 0.659.
 */
export function dilateOf<N>(o: ShapeOps<N>, p: N, w: N, x: N): N {
  const one = o.k(1);
  const half = o.k(0.5);
  const u1 = o.clamp01(o.div(x, half));
  const lo = o.mul(o.add(p, o.mul(u1, w)), o.mix(one, half, o.pow(u1, o.k(0.75))));
  const u2 = o.clamp01(o.div(o.sub(x, half), half));
  const hi = o.mul(o.add(w, o.mul(o.sub(one, u2), p)), o.mix(half, one, o.pow(u2, o.k(1 / 0.75))));
  const up = o.clamp01(o.mul(o.sub(x, half), o.k(1e8)));
  return o.mix(lo, hi, up);
}

/** The shape volume's F1 cells: his Worleys at 6, 12 and 24 each reach two octaves finer, so these five fields serve all three. */
export const SHAPE_CELLS: readonly number[] = [6, 12, 24, 48, 96];
/** The detail volume's F1 cells: his Worleys at 10, 15 and 20 and their octaves. */
export const DETAIL_CELLS: readonly number[] = [10, 15, 20, 30, 40, 60, 80];

/**
 * One texel of the shape volume at a place in tiles (`x, y, z`, each 0 to 1), into `out` (r, g, b, a), with the dilation `dil`:
 *   - red: the seven-octave Perlin (a PLAIN sum of his octaves, base 4 periods a tile, each twice the frequency at half the
 *     amplitude, not divided by the amplitudes' total, so it centres near 1) carried from [0.3, 1.4], dilated by the Worley at 6
 *     carried from [-0.3, 1.3], both held to [0, 1] before the dilation;
 *   - green: one minus that very Worley at 6 carried from [-0.4, 1]; blue and alpha: one minus the Worley at 12 and 24 so.
 * Each clamped to [0, 1] (the eight bits). One set of F1 fields at each cell count serves every Worley that reads it.
 */
export function shapeTexelOf<N>(k: NoiseKit<N>, x: N, y: N, z: N, dil: N, out: N[]): N[] {
  const o = k.o;
  const S = RECIPE_SPEC;
  let p = o.k(0);
  for (let oc = 0; oc < S.shape.perlinOctaves; oc++) {
    const per = S.shape.perlinBase * 2 ** oc;
    const pk = o.k(per);
    const n = k.gradient(o.mul(x, pk), o.mul(y, pk), o.mul(z, pk), pk, pk, o.salt(RECIPE_SALT.perlin + oc));
    p = o.add(p, o.mul(o.k(0.5 ** oc), perlinOctaveOf(o, n)));
  }
  const pk = o.keep(p);
  const f: N[] = SHAPE_CELLS.map((c) => o.keep(k.worley(x, y, z, o.k(c), o.salt(RECIPE_SALT.worley + c * 101))));
  const w6 = o.keep(worley3Of(o, f[0], f[1], f[2]));
  const w12 = worley3Of(o, f[1], f[2], f[3]);
  const w24 = worley3Of(o, f[2], f[3], f[4]);
  const R = S.remap;
  // Both held to [0, 1] BEFORE the dilation, as his remap is (checked against his maths 2 December): unheld, the Perlin's
  // valleys went below nought and its crests over one, cutting deeper gaps and harder crowns than his volume has.
  const pr = o.clamp01(rangeOf(o, pk, R.perlin[0], R.perlin[1]));
  const wr = o.clamp01(rangeOf(o, w6, R.worleyRed[0], R.worleyRed[1]));
  const one = o.k(1);
  out[0] = o.clamp01(dilateOf(o, pr, wr, dil));
  out[1] = o.sub(one, o.clamp01(rangeOf(o, w6, R.worley[0], R.worley[1])));
  out[2] = o.sub(one, o.clamp01(rangeOf(o, w12, R.worley[0], R.worley[1])));
  out[3] = o.sub(one, o.clamp01(rangeOf(o, w24, R.worley[0], R.worley[1])));
  return out;
}

/**
 * One texel of the detail volume at a place in tiles, into `out`: his three-octave Worley at 10, 15, 20 and 10 cells a tile
 * (ratios 1 : 1.5 : 2, the red and alpha identical), carried from [-0.2, 1], NOT inverted (the march flips them above 40%).
 */
export function detailTexelOf<N>(k: NoiseKit<N>, x: N, y: N, z: N, out: N[]): N[] {
  const o = k.o;
  const f = new Map<number, N>();
  for (const c of DETAIL_CELLS) f.set(c, o.keep(k.worley(x, y, z, o.k(c), o.salt(RECIPE_SALT.detail + c * 101))));
  const R = RECIPE_SPEC.remap.detail;
  const at = (s: number): N => o.clamp01(rangeOf(o, worley3Of(o, f.get(s)!, f.get(2 * s)!, f.get(4 * s)!), R[0], R[1]));
  const D = RECIPE_SPEC.detail.worley;
  const r = o.keep(at(D[0]));
  out[0] = r;
  out[1] = at(D[1]);
  out[2] = at(D[2]);
  out[3] = r;
  return out;
}

/**
 * His five-octave Perlin over a 2D place `u, v` in tiles (the curl's and the weather's): the plain sum of his octaves, each at a
 * whole period nearest his off-two step (`offTwoPeriods`) and shifted by its own fraction of a cell (`octaveShiftOf`), its
 * slice `z` (his) times its period; tiling across, never up.
 */
export function fbm2Of<N>(k: NoiseKit<N>, u: N, v: N, z: number, base: number, salt: number): N {
  const o = k.o;
  const per = offTwoPeriods(base, 5);
  let s = o.k(0);
  for (let oc = 0; oc < per.length; oc++) {
    const P = o.k(per[oc]);
    const [sx, sy] = octaveShiftOf(oc);
    const n = k.gradient(o.add(o.mul(u, P), o.k(sx)), o.add(o.mul(v, P), o.k(sy)), o.k(z * per[oc]), P, o.k(RECIPE_Z_PERIOD), o.salt(salt + oc));
    s = o.add(s, o.mul(o.k(0.5 ** oc), perlinOctaveOf(o, n)));
  }
  return s;
}

/**
 * One texel of the curl picture at a place in tiles (`u, v`), into `out` (x, z): the curl of his five-octave Perlin at 3 periods
 * by central differences of 0.05 of the tile, (dN/dv, -dN/du), scaled into about ±1 (`RECIPE_CURL_NORM`) and clamped there.
 */
export function curlTexelOf<N>(k: NoiseKit<N>, u: N, v: N, out: N[]): N[] {
  const o = k.o;
  const C = RECIPE_SPEC.curl;
  const e = o.k(C.eps);
  const at = (du: N, dv: N): N => o.keep(fbm2Of(k, o.add(u, du), o.add(v, dv), 0, C.base, RECIPE_SALT.curl));
  const z0 = o.k(0);
  const ne = o.sub(z0, e);
  const dndu = o.mul(o.sub(at(e, z0), at(ne, z0)), o.k(1 / (2 * C.eps)));
  const dndv = o.mul(o.sub(at(z0, e), at(z0, ne)), o.k(1 / (2 * C.eps)));
  const k1 = o.k(1);
  const m1 = o.k(-1);
  out[0] = o.max(o.min(o.mul(dndv, o.k(RECIPE_CURL_NORM)), k1), m1);
  out[1] = o.max(o.min(o.mul(dndu, o.k(-RECIPE_CURL_NORM)), k1), m1);
  return out;
}

/**
 * One texel of his weather map at a place `u, v` in the square (0 to 1 each way), into `out` (coverage, type, wetness, storm):
 * four signals of his five-octave Perlin, the coverage at (u, v) less its own slide (`cx`, `cz`, shares of the square), the
 * type, the wetness and the storm at (u, v) less the type's slide (`tx`, `tz`, his: the three slide together); each carried
 * from [0.5, 1.3] and held to [0, 1], then coverage = clamp(1.2 p^0.75) 0.4 + 0.1, type = p 0.5, wetness = p 0.5, storm =
 * clamp(1 - 2 p^0.5) (high where its noise is low), and the storm's mix: coverage less half the storm, type plus its square,
 * wetness plus it.
 */
export function weatherTexelOf<N>(k: NoiseKit<N>, u: N, v: N, cx: N, cz: N, tx: N, tz: N, out: N[]): N[] {
  const o = k.o;
  const W = RECIPE_SPEC.weather;
  const sig = (du: N, dv: N, s: { base: number; z: number }, salt: number): N => o.keep(o.clamp01(rangeOf(o, fbm2Of(k, o.sub(u, du), o.sub(v, dv), s.z, s.base, salt), W.from[0], W.from[1])));
  const pc = sig(cx, cz, W.coverage, RECIPE_SALT.cover);
  const pt = sig(tx, tz, W.type, RECIPE_SALT.type);
  const pw = sig(tx, tz, W.wetness, RECIPE_SALT.wet);
  const ps = sig(tx, tz, W.storm, RECIPE_SALT.storm);
  const storm = o.keep(o.clamp01(o.sub(o.k(1), o.mul(o.k(2), o.pow(ps, o.k(0.5))))));
  const cover = o.add(o.mul(o.clamp01(o.mul(o.k(1.2), o.pow(pc, o.k(0.75)))), o.k(0.4)), o.k(0.1));
  out[0] = o.sub(cover, o.mul(storm, o.k(0.5)));
  out[1] = o.add(o.mul(pt, o.k(0.5)), o.mul(storm, storm));
  out[2] = o.add(o.mul(pw, o.k(0.5)), storm);
  out[3] = storm;
  return out;
}

// ------------------------------------------------------------------------------------------------ the cloud at a point

/** The dials the cloud reads (numbers, or the march's uniforms). */
export interface RecipeLook<N> {
  fadeFrom: N;
  fadeSpan: N;
  farReach: N;
  erodeLow: N;
  erodeHigh: N;
  /** Ours (the owner's morph): the storm and the coverage it moves toward, the anvil's spread and the share it rises from. */
  storm: N;
  stormCover: N;
  anvil: N;
  anvilFrom: N;
}

/** What `recipeFrameOf` works at a point before any noise is read. */
export interface RecipeFrame<N> {
  /** The type's gradient: the share of the layer from which the cloud's top falls off, and by which it is gone. */
  gs: N;
  ge: N;
  /** The altitude coverage: a rise over the layer's bottom tenth times the fall from `gs` to `ge`. */
  altCov: N;
  /** The coverage used: the coverage held to [0, 1] less the distance fade (`min(c, 1 - fade)`). */
  cover: N;
  /** The low and the detail erosions' strengths: (erodeLow, erodeHigh) times clamp(c / 0.2 + (0, 0.5)). */
  eLow: N;
  eHigh: N;
  /** The far clouds' extra bottom coverage. */
  extra: N;
  /** The threshold the shape's red is cut at: mix(1, 1.2 c - 0.3 - extra, altCov), clamped (and our anvil's fall, `recipeAnvilOf`). */
  threshold: N;
  /** Ours: the share of the threshold our anvil took away here (0 below type 0.75 and under `anvilFrom`). */
  anvilW: N;
}

/** A fresh frame record (numbers). */
export function newRecipeFrame(): RecipeFrame<number> {
  return { gs: 0, ge: 0, altCov: 0, cover: 0, eLow: 0, eHigh: 0, extra: 0, threshold: 1, anvilW: 0 };
}

/** What our storm hands on: the coverage, the type and the wetness it moved. */
export interface RecipeStorm<N> {
  cover: N;
  type: N;
  wet: N;
}

export function newRecipeStorm(): RecipeStorm<number> {
  return { cover: 0, type: 0, wet: 0 };
}

/**
 * Our storm (the owner's morph, "a cumulus grows into a storm cloud without a different shape"; his recipe has no such dial), on
 * top of his weather map's channels or the dials: the coverage moves toward `stormCover` by the storm (as Horizon's precipitation
 * takes whatever is there to a coverage of its own; in his sense of coverage a storm's is low, as his storm signal lowers his), the
 * type rises by the storm's square toward 1 (as his storm signal raises it by its square), the wetness rises by the storm (as his
 * storm signal's). At a storm of nought each is handed on as it came, to the bit. Into `out`.
 */
export function recipeStormOf<N>(o: ShapeOps<N>, storm: N, stormCover: N, cover: N, type: N, wet: N, out: RecipeStorm<N>): RecipeStorm<N> {
  out.cover = o.mix(cover, stormCover, storm);
  out.type = o.mix(type, o.k(1), o.mul(storm, storm));
  out.wet = o.add(wet, storm);
  return out;
}

/**
 * Our anvil (his recipe has none): as the type passes 0.75 (towering) toward 1 (cumulonimbus), near the layer's top the cut falls
 * so the top spreads out where his height curve would narrow it, and the read leans downwind with height. `aw` = clamp((type -
 * 0.75) 4) is nought at or below 0.75, so his recipe there is his to the bit (the threshold times one, the lean nought); the spread
 * rises over the layer from `anvilFrom` to its top (a smoothstep) and takes `anvil` times it of the threshold away (a share, so the
 * cut never goes under nought and the top never becomes a blanket of every value). Writes the threshold and `anvilW` into `out`
 * (after `recipeFrameOf`) and answers the lean's share at this height: `aw` times the height's square (1 at the top at type 1),
 * which the march multiplies by `anvilLean`'s metres along the layer's downwind.
 */
export function recipeAnvilOf<N>(o: ShapeOps<N>, type: N, alt: N, anvil: N, anvilFrom: N, out: RecipeFrame<N>): N {
  const aw = o.clamp01(o.mul(o.sub(o.clamp01(type), o.k(0.75)), o.k(4)));
  const s = o.mul(o.mul(anvil, aw), o.smoothstep(anvilFrom, o.k(1), alt));
  out.anvilW = s;
  out.threshold = o.mul(out.threshold, o.sub(o.k(1), s));
  return o.mul(aw, o.mul(alt, alt));
}

/** |x| over the shape's operations (which hold none). */
function absOf<N>(o: ShapeOps<N>, x: N): N {
  return o.max(x, o.sub(o.k(0), x));
}

/**
 * His type's gradient blend: weights (1 - clamp(t / 0.5)), (1 - |t - 0.5| 2), clamp(t - 0.5) / 0.5 on stratocumulus (0.1,
 * 0.3), cumulus (0.2, 1.0) and cumulonimbus (0.75, 1.0), the type held to [0, 1] first (the storm's mix lifts it past one, where
 * his weights would turn negative); the weights sum to one over [0, 1]. Into `out` as `gs`, `ge`.
 */
export function typeGradientOf<N>(o: ShapeOps<N>, type: N, out: RecipeFrame<N>): RecipeFrame<N> {
  const one = o.k(1);
  const t = o.clamp01(type);
  const ws = o.sub(one, o.clamp01(o.div(t, o.k(0.5))));
  const wc = o.sub(one, o.mul(absOf(o, o.sub(t, o.k(0.5))), o.k(2)));
  const wb = o.div(o.clamp01(o.sub(t, o.k(0.5))), o.k(0.5));
  out.gs = o.add(o.add(o.mul(ws, o.k(0.1)), o.mul(wc, o.k(0.2))), o.mul(wb, o.k(0.75)));
  out.ge = o.add(o.add(o.mul(ws, o.k(0.3)), o.mul(wc, o.k(1))), o.mul(wb, o.k(1)));
  return out;
}

/**
 * His frame at a point, before any noise is read: `alt` the point's height share of its layer (0 base, 1 top), `cover` the
 * coverage (his weather map's or the dial), `type` 0 to 1, `hd` the horizontal distance from the camera (metres). Into `out`.
 */
export function recipeFrameOf<N>(o: ShapeOps<N>, alt: N, cover: N, type: N, hd: N, look: RecipeLook<N>, out: RecipeFrame<N>): RecipeFrame<N> {
  const one = o.k(1);
  typeGradientOf(o, type, out);
  const t = o.clamp01(type);
  const altCov = o.mul(o.clamp01(o.div(alt, o.k(0.1))), o.sub(one, o.clamp01(o.div(o.sub(alt, out.gs), o.max(o.sub(out.ge, out.gs), o.k(1e-4))))));
  const fade = o.clamp01(o.div(o.sub(hd, look.fadeFrom), o.max(look.fadeSpan, o.k(1))));
  const c = o.min(o.clamp01(cover), o.sub(one, fade));
  const c5 = o.div(c, o.k(0.2));
  const v = o.clamp01(o.div(hd, o.max(look.farReach, o.k(1))));
  const extra = o.mul(o.mul(o.k(0.5), o.sub(one, o.clamp01(o.mul(alt, o.mix(o.k(8), o.k(2), t))))), o.mul(v, v));
  out.altCov = altCov;
  out.cover = c;
  out.eLow = o.mul(look.erodeLow, o.clamp01(c5));
  out.eHigh = o.mul(look.erodeHigh, o.clamp01(o.add(c5, o.k(0.5))));
  out.extra = extra;
  out.threshold = o.clamp01(o.mix(one, o.sub(o.sub(o.mul(o.k(1.2), c), o.k(0.3)), extra), altCov));
  return out;
}

/** What the march counts as cloud under his recipe (`recipeCoverOf`). */
export interface RecipeCover<N> {
  /** The cover met at the point: the march grows its step only where every layer's is nought. */
  met: N;
  /** The share of the type's column counted as cloud over the point, for the sky's light. */
  fill: N;
}

export function newRecipeCover(): RecipeCover<number> {
  return { met: 0, fill: 0 };
}

/**
 * What the march counts as cloud under his recipe, worked from his cut and never from his coverage number: in his formula a LOWER
 * coverage is MORE cloud (the threshold 1.2 c - 0.3 falls with it), so where his far fade or his storm takes the coverage to nought
 * his clouds are at their thickest, and a coverage read as cloud would grow the march's step through them and light them with the
 * open sky. `met`, the cover met: 1 less the threshold at the point (after our anvil), so nought over the type's column and at its
 * base, where nothing can pass, and rising as the cut falls. `fill`, the share counted as cloud over the point for the sky's light:
 * 1 less his cut where the height curve is whole (clamp(1.2 c - 0.3), before the far bottoms' extra), the column's own share and
 * the same at every height of it, as ours counts the map's cover up a heap's column, so a base is shaded by the column over it.
 * `threshold` is `recipeFrameOf`'s after `recipeAnvilOf`, `cover` its coverage used (`RecipeFrame.cover`). Into `out`.
 */
export function recipeCoverOf<N>(o: ShapeOps<N>, threshold: N, cover: N, out: RecipeCover<N>): RecipeCover<N> {
  const one = o.k(1);
  out.met = o.sub(one, threshold);
  out.fill = o.sub(one, o.clamp01(o.sub(o.mul(o.k(1.2), cover), o.k(0.3))));
  return out;
}

/** What `recipeLowOf` hands back: the red's cut before its clamp (signed: the margin's), and the low cloud after each erosion. */
export interface RecipeLow<N> {
  pre: N;
  l0: N;
  l1: N;
  l2: N;
  l3: N;
}

export function newRecipeLow(): RecipeLow<number> {
  return { pre: 0, l0: 0, l1: 0, l2: 0, l3: 0 };
}

/** `x` carried from [lo, 1] onto [0, 1], clamped (his erosion: a threshold eating the last result). */
export function erodeOf<N>(o: ShapeOps<N>, x: N, lo: N): N {
  return o.clamp01(o.div(o.sub(x, lo), o.max(o.sub(o.k(1), lo), o.k(1e-4))));
}

/**
 * His low-frequency cloud from the shape volume's four channels: the red carried from [threshold, 1] onto [0, 1], then eroded
 * three times in turn, by green, blue and alpha times `eLow`. Into `out`.
 */
export function recipeLowOf<N>(o: ShapeOps<N>, r: N, g: N, b: N, a: N, threshold: N, eLow: N, out: RecipeLow<N>): RecipeLow<N> {
  const pre = o.div(o.sub(r, threshold), o.max(o.sub(o.k(1), threshold), o.k(1e-4)));
  const l0 = o.clamp01(pre);
  const l1 = erodeOf(o, l0, o.mul(g, eLow));
  const l2 = erodeOf(o, l1, o.mul(b, eLow));
  out.pre = pre;
  out.l0 = l0;
  out.l1 = l1;
  out.l2 = l2;
  out.l3 = erodeOf(o, l2, o.mul(a, eLow));
  return out;
}

/**
 * His detail stage: the detail volume's red, green and blue each turned toward its inverse by clamp((alt - 0.4) 5) (wispy below
 * 40% of the layer, billowy above 60%), then the low cloud eroded in turn by red times `eHigh`, green times 0.8 `eHigh` and blue
 * times 0.6 `eHigh`.
 */
export function recipeDetailOf<N>(o: ShapeOps<N>, low: N, dr: N, dg: N, db: N, alt: N, eHigh: N): N {
  const one = o.k(1);
  const f = o.clamp01(o.mul(o.sub(alt, o.k(0.4)), o.k(5)));
  const r = o.mix(dr, o.sub(one, dr), f);
  const g = o.mix(dg, o.sub(one, dg), f);
  const b = o.mix(db, o.sub(one, db), f);
  const e1 = erodeOf(o, low, o.mul(r, eHigh));
  const e2 = erodeOf(o, e1, o.mul(g, o.mul(o.k(0.8), eHigh)));
  return erodeOf(o, e2, o.mul(b, o.mul(o.k(0.6), eHigh)));
}

/** His density rising with altitude: clamp(alt / 0.5 + 0.1). */
export function recipeRiseOf<N>(o: ShapeOps<N>, alt: N): N {
  return o.clamp01(o.add(o.div(alt, o.k(0.5)), o.k(0.1)));
}

/** Everything the whole cloud reads at a point (the tests' and the twins' form of what the march reads in turn). */
export interface RecipeIn {
  alt: number;
  cover: number;
  type: number;
  hd: number;
  shape: readonly number[];
  detail: readonly number[] | null;
}

const STORM_AT = newRecipeStorm();

/**
 * The whole cloud at a point over numbers: our storm on the coverage and the type, the frame, our anvil, the low cloud, the detail
 * (where it is handed and the low cloud stands), and the density rising with altitude (the march's order). Answers the value his
 * density scale takes (0 to 1); `out` the frame, `low` the low cloud. (The shape and the detail are handed as read: where our
 * anvil leans or our warp moves the read, the caller reads them there.)
 */
export function recipeAt(s: RecipeIn, look: RecipeLook<number>, out: RecipeFrame<number>, low: RecipeLow<number>): number {
  const o = SHAPE_NUM;
  const st = recipeStormOf(o, look.storm, look.stormCover, s.cover, s.type, 0, STORM_AT);
  recipeFrameOf(o, s.alt, st.cover, st.type, s.hd, look, out);
  recipeAnvilOf(o, st.type, s.alt, look.anvil, look.anvilFrom, out);
  recipeLowOf(o, s.shape[0], s.shape[1], s.shape[2], s.shape[3], out.threshold, out.eLow, low);
  const v = s.detail && low.l3 > 0 ? recipeDetailOf(o, low.l3, s.detail[0], s.detail[1], s.detail[2], s.alt, out.eHigh) : low.l3;
  return v * recipeRiseOf(o, s.alt);
}

/** The dials as the cloud reads them (numbers). */
export function recipeLookNumbers(out?: RecipeLook<number>): RecipeLook<number> {
  const T = RECIPE_TUNE;
  const o = out ?? { fadeFrom: 0, fadeSpan: 0, farReach: 0, erodeLow: 0, erodeHigh: 0, storm: 0, stormCover: 0, anvil: 0, anvilFrom: 0 };
  o.fadeFrom = T.fadeFrom;
  o.fadeSpan = T.fadeSpan;
  o.farReach = T.farReach;
  o.erodeLow = T.erodeLow;
  o.erodeHigh = T.erodeHigh;
  o.storm = T.storm;
  o.stormCover = T.stormCover;
  o.anvil = T.anvil;
  o.anvilFrom = T.anvilFrom;
  return o;
}

// ------------------------------------------------------------------------------------------------ the type from a layer

/**
 * His type value for each of our types when a layer's types say it (the dial `type` at -1): the sheets and low rolls 0
 * (stratocumulus's gradient), cumulus 0.5, towering cumulus 0.75, cumulonimbus 1, the alto and cirro types 0 (they get models of
 * their own later). In `CLOUD_TYPES` order.
 */
export const RECIPE_TYPE_VALUE: Readonly<Record<CloudTypeId, number>> = {
  stratus: 0,
  stratocumulus: 0,
  cumulus: 0.5,
  towering: 0.75,
  cumulonimbus: 1,
  nimbostratus: 0,
  altostratus: 0,
  altocumulus: 0,
  cirrus: 0,
  cirrocumulus: 0,
  cirrostratus: 0,
};

/** The type values by index, and each type's row by index (read by reference: a dial moved reaches the next frame). */
const TYPE_VALUE_BY_INDEX = new Float64Array(CLOUD_TYPES.map((t) => RECIPE_TYPE_VALUE[t]));
const TYPE_ROWS = CLOUD_TYPES.map((t) => CLOUD_TYPE_TUNE[t]);

// ------------------------------------------------------------------------------------------------ the frame's numbers

/** What the frame's writer reads of the march's feed (`CLOUD_FEED` is one). */
export interface RecipeFeed {
  stack: Float32Array | null;
  count: number;
  drift: Float64Array | null;
  seconds: number;
  /** The one wind aloft's full drift (metres, x and z, from the shared clock's first moment): the weather follows it. */
  aloft: Float64Array;
}

/**
 * The frame's numbers' layout (`recipeFrameInto`'s `out`): per layer `RECIPE_LAYER_FLOATS` numbers, the shape's offsets (x, up,
 * z), the curl's x, the detail's offsets (x, up, z), the curl's z, then the layer's type value and its types' density, then ours:
 * the warp's offsets (x, z: its own read of the curl at its own tile) and the anvil's lean along the layer's downwind at the top
 * (`anvilLean`'s metres over the shape's tile, x and z, and over the detail's, x and z: bounded moves, never wrapped offsets);
 * after the layers, `RECIPE_GLOBAL_FLOATS`: the weather read's offset (x, z), the coverage's slide (x, z), the type's slide (x, z).
 * Every offset a share of its own tile, worked in doubles and wrapped at that tile (the wrap rule: a read at any other scale
 * gets its own offset, or it jumps when the drift wraps).
 */
export const RECIPE_LAYER_FLOATS = 16;
/** Where each layer's numbers stand in its `RECIPE_LAYER_FLOATS` (the tests' and the uniforms' reading of the layout). */
export const RECIPE_SLOT = { shape: 0, curlX: 3, detail: 4, curlZ: 7, type: 8, density: 9, warp: 10, lean: 12 } as const;
export const RECIPE_GLOBAL_FLOATS = 6;
export const RECIPE_FRAME_FLOATS = CLOUD_LAYER_MAX * RECIPE_LAYER_FLOATS + RECIPE_GLOBAL_FLOATS;

/**
 * The frame's numbers into `out` (`RECIPE_FRAME_FLOATS`): each layer's offsets from the camera less its own drift times `slide`
 * (the curl's also less its `curlSlide`; ours: the shape's and the detail's each less their own `shapeSlide` and `detailSlide` on
 * top), the vertical less the rise (`rise` m/s by the shared seconds; ours: the shape's and the detail's own `shapeRise` and
 * `detailRise` on top), each wrapped at its own tile; each layer's type value and density by its types' shares at the level now
 * (the stack's cuts); ours, the warp's offsets (the camera less the drift times `warpSlide`, over `warpTile`, wrapped there) and
 * the anvil's lean (`anvilLean` along the layer's wind now, or its drift's heading where the wind is calm, over each tile); the
 * weather read's offset and the channels' slides (the wind aloft's drift times each channel's slide times `weatherSpeed` over
 * 10 m/s), wrapped at the square. With ours at their starts every offset of his is what it was to the bit (a sum with nought).
 * Fields read, written in place, nothing handed across a call: allocates nothing.
 */
export function recipeFrameInto(feed: RecipeFeed, cam: { readonly x: number; readonly y: number; readonly z: number }, out: Float64Array): void {
  const stack = feed.stack;
  if (stack === null) return;
  const T = RECIPE_TUNE;
  const camX = cam.x;
  const camY = cam.y;
  const camZ = cam.z;
  // (Every clamp by `Math.max` and `Math.min`, no local begun at a whole number: either boxes a fraction written after it.)
  const st = Math.max(T.shapeTile, 1);
  const dt = Math.max(T.detailTile, 1);
  const ct = Math.max(T.curlTile, 1);
  const wt = Math.max(T.warpTile, 1);
  const upS = camY - (T.rise + T.shapeRise) * feed.seconds;
  const upD = camY - (T.rise + T.detailRise) * feed.seconds;
  const sSlide = T.slide + T.shapeSlide;
  const dSlide = T.slide + T.detailSlide;
  const V = CLOUD_LAYER_VEC4 * 4;
  const drift = feed.drift;
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    // The full drift where the map's maker hands it (every slot, read or not); the contract's wrapped one otherwise.
    const dx = drift !== null ? drift[i * 4] : stack[i * V + 12];
    const dz = drift !== null ? drift[i * 4 + 1] : stack[i * V + 13];
    const nx = camX - T.slide * dx;
    const nz = camZ - T.slide * dz;
    const sx = camX - sSlide * dx;
    const sz = camZ - sSlide * dz;
    const ex = camX - dSlide * dx;
    const ez = camZ - dSlide * dz;
    const cx = nx - T.curlSlide * dx;
    const cz = nz - T.curlSlide * dz;
    const o = i * RECIPE_LAYER_FLOATS;
    const a0 = sx / st;
    const a1 = upS / st;
    const a2 = sz / st;
    const a3 = cx / ct;
    const a4 = ex / dt;
    const a5 = upD / dt;
    const a6 = ez / dt;
    const a7 = cz / ct;
    out[o] = a0 - Math.floor(a0);
    out[o + 1] = a1 - Math.floor(a1);
    out[o + 2] = a2 - Math.floor(a2);
    out[o + 3] = a3 - Math.floor(a3);
    out[o + 4] = a4 - Math.floor(a4);
    out[o + 5] = a5 - Math.floor(a5);
    out[o + 6] = a6 - Math.floor(a6);
    out[o + 7] = a7 - Math.floor(a7);
    // Ours: the warp's own read of the curl, at its own tile and its own slide (the wrap rule: its own offset).
    const w0 = (camX - T.warpSlide * dx) / wt;
    const w1 = (camZ - T.warpSlide * dz) / wt;
    out[o + 10] = w0 - Math.floor(w0);
    out[o + 11] = w1 - Math.floor(w1);
    // Ours: the anvil's lean along the layer's wind now (`s3.zw`), or the heading of its whole drift where the wind is under half
    // a metre a second (blended, no branch), nought where neither has a heading; over each tile it moves the read in.
    const b3 = i * V;
    const wx = stack[b3 + 14];
    const wz = stack[b3 + 15];
    const wl = Math.sqrt(wx * wx + wz * wz);
    const gl = Math.sqrt(dx * dx + dz * dz);
    const wk = Math.min(1, wl * 2);
    const hx = (wk * wx) / Math.max(wl, 1e-9) + ((1 - wk) * dx) / Math.max(gl, 1e-9);
    const hz = (wk * wz) / Math.max(wl, 1e-9) + ((1 - wk) * dz) / Math.max(gl, 1e-9);
    const hk = T.anvilLean / Math.max(Math.sqrt(hx * hx + hz * hz), 1e-9);
    out[o + 12] = (hx * hk) / st;
    out[o + 13] = (hz * hk) / st;
    out[o + 14] = (hx * hk) / dt;
    out[o + 15] = (hz * hk) / dt;
    // The layer's type value and its types' density, by their shares at the level now (cut0, cut1 - cut0, 1 - cut1), written
    // straight into the record (a local begun at a whole number and given a fraction is a number made).
    out[o + 8] = 0;
    out[o + 9] = 1;
    if (i < feed.count) {
      const b = i * V;
      const c0 = stack[b + 8];
      const c1 = stack[b + 9];
      const w0 = Math.min(1, Math.max(0, c0));
      const w1 = Math.min(1, Math.max(0, c1 - c0));
      const w2 = Math.min(1, Math.max(0, 1 - c1));
      const ws = Math.max(w0 + w1 + w2, 1e-6);
      const k0 = stack[b + 4] | 0;
      const k1 = stack[b + 5] | 0;
      const k2 = stack[b + 6] | 0;
      out[o + 8] = (w0 * TYPE_VALUE_BY_INDEX[k0] + w1 * TYPE_VALUE_BY_INDEX[k1] + w2 * TYPE_VALUE_BY_INDEX[k2]) / ws;
      out[o + 9] = (w0 * TYPE_ROWS[k0].density + w1 * TYPE_ROWS[k1].density + w2 * TYPE_ROWS[k2].density) / ws;
    }
  }
  const g = CLOUD_LAYER_MAX * RECIPE_LAYER_FLOATS;
  const sq = Math.max(T.weatherSquare, 1);
  const wx = camX / sq;
  const wz = camZ / sq;
  out[g] = wx - Math.floor(wx);
  out[g + 1] = wz - Math.floor(wz);
  // The weather follows the wind aloft: a channel of slide 1 moves `weatherSpeed` m/s at a wind of 10 m/s.
  const k = T.weatherSpeed * 0.1;
  const ax = feed.aloft[0];
  const az = feed.aloft[1];
  const v0 = (ax * k * T.coverSlide) / sq;
  const v1 = (az * k * T.coverSlide) / sq;
  const v2 = (ax * k * T.typeSlide) / sq;
  const v3 = (az * k * T.typeSlide) / sq;
  out[g + 2] = v0 - Math.floor(v0);
  out[g + 3] = v1 - Math.floor(v1);
  out[g + 4] = v2 - Math.floor(v2);
  out[g + 5] = v3 - Math.floor(v3);
}
