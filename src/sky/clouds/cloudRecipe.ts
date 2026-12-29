// His cut on our map (pass 3's shape rebuild, the one model of 3 December; after the method of the 2016 Stingray clouds plugin and
// post): the density of every low layer, from the maths restated in `A:\swg3js\port\pass3-design\shape-rebuild\jpgrenier.md` (its
// "Exact addenda"); none of its code, comments or textures. Whole clouds and groups of clouds are drawn by a large tiling 3D noise
// cut by a threshold. His plugin set that threshold from one coverage for the whole sky (or a weather picture of its own); ours sets
// it at each place from the map (`cloudMap.ts`). Since the role swap (3 December) the noise draws every cloud and the map does only
// the slow work: the local cover of the cascade's regions and fields (the groups by a dial), the types' mix, the place's column
// (its types' own, raised by a tower's soft spot), its base and its wetness. Every layer the march walks is this cut's, the alto types' too;
// a layer of the high ice types alone is no part of it (`cirrusSheet.ts`' one flat sheet).
//
// Pure: no three here. Everything is written once over operations: the noise (`NoiseOps`, `NoiseKit`: plain numbers for the node
// tests, three's shading language for the bake's computes, `cloudRecipeGpu.ts`) and the cloud (`ShapeOps`, `cloudShape.ts`: the
// march's own node operations), so the card's graphs are these functions and the tests run the very same with numbers.
//
//   1. **His noise set** (baked once by our compute behind the loading screen at start): the shape volume, 256 cubed, red a
//      seven-octave Perlin dilated by a three-octave Worley at 6 cells a tile, green one minus that very Worley, blue and alpha
//      one minus it at 12 and 24 (`shapeTexelOf`); the detail volume, 64 cubed, the three-octave Worley at 10, 15, 20 and 10
//      (`detailTexelOf`); the curl picture, 128 square (`curlTexelOf`).
//   2. **The cut on our map**: the allowance (how much of the noise may pass here: the local cover itself at "Heaps draw the edge"
//      nought, its start; from the heap's rank above it, `recipeAllowanceOf`), the calibrated cut that lets about that share of the
//      red through (`recipeCutOf`, its table `cloudRecipeTables.ts`), the place's own column (`recipeColumnOf`, `recipeColumnAt`)
//      and his threshold, erosions and our anvil measured against it (`recipeCutFrameOf`).
//   3. **His cloud** (`recipeLowOf`, `recipeDetailOf`, `recipeRiseOf`): the three erosions by the shape's Worley channels, the
//      detail's three with its wispy-to-billowy flip, the density rising with height; handed to OUR light as the extinction our
//      light already takes, the types' extra density and the place's wetness laid on its core (`recipeCoreOf`).
//   4. **The card's wiring** (`recipePlaceWiredOf`, `recipeCutWiredOf`, `recipeDensityWiredOf`): the march's vectors, lane by lane,
//      into these functions, one composition the march builds and the tests run with the very vectors the game's writers write; the
//      place apart from the point, so a lit sample's place is handed whole to its light steps.
// Every number of look or pace is a dial (`RECIPE_TUNE`, each with its start, his wherever the notes give one, and its reason). Each
// type's height curve and the older anvil's three are its own sheet's (`cloudSheets.ts`).

import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_TYPES, type CloudTypeId } from './cloudLayers.ts';
import { SHAPE_NUM, type ShapeOps } from './cloudShape.ts';
import { heroThresholdOf, type HeroCut } from './cloudHero.ts';
import { SHIPPED_CUTS } from './cloudRecipeTables.ts';
// Step 2's part A: the clouds' one scale, folded into the frame's offsets (`recipeFrameInto`).
import { CLOUD_SCALE } from './cloudScale.ts';
// Each type's sheet by situation, blended per layer for the frame's offsets (`recipeFrameInto`); the dials that are a sheet's own.
import { LAYER_FLOATS, SHEET_IN, SHEET_KEY_COUNT, SHEET_LAYER, SHEET_STORM, SHEET_VALUE, SK, baseOf, oldRecipeInto, stepSheets } from './cloudSheets.ts';

// ------------------------------------------------------------------------------------------------ the dials

/**
 * The cut's dials (feel is the owner's: each start is his number, the plugin's own, wherever the notes give one, else ours, said so here).
 * Every dial reads "more is more of its label". Read by the march's frame (`cloudRecipeGpu.ts`' `writeRecipeFrame`) and the bake (`dilate`).
 */
export const RECIPE_TUNE = {
  /**
   * Fluffy to billowy: the shape volume's red, its Perlin dilated by its Worley, 0 all Perlin to 1 all Worley: his 0.3, the number he calls
   * the most important. Moved, the shape bakes again and the cover's calibration follows it (its table has a row every tenth).
   */
  dilate: 0.3,
  /** Cloud size (m): metres the shape volume repeats over (read at world height, isotropic): his some 16,667. */
  shapeTile: 16_667,
  /** Billow size (m): metres the detail volume repeats over: his some 2,778 (a sixth of the shape's). */
  detailTile: 2_778,
  /** Swirl size (m): metres the curl picture repeats over (2D, at the horizontal place): his some 1,667. */
  curlTile: 1_667,
  /** Swirl strength (m): metres the curl moves the detail's read at a column's base, less toward the top by (1 - altitude / 2): his 69.4. */
  curlReach: 69.4,
  /** Carving (low erode): the three low erosions' strength by the shape's Worley channels: his 0.3. */
  erodeLow: 0.3,
  /** Wispy edges (high erode): the three detail erosions' strength: his 0.25. */
  erodeHigh: 0.25,
  /** Solidity: a factor on our extinction (our sigma, each type's and each layer's density): 1. */
  density: 1,
  /**
   * Heaps draw the edge: 0 the map's heaps ignored (the noise draws every cloud: the role swap), 1 cloud only inside heaps laid at the cut's
   * cover (ours' own at groupsGather 1): 0, for our heaps sit some 2 km apart, the very size at which the noise should be in charge, and
   * wherever they set an edge they override it; at 0 nothing of their rims is worked or read.
   */
  heapsDraw: 0,
  /** Groups gather the cover: 0 the cascade's region and field alone lay the cover (his noise gathers its own groups, his look), 1 the group as the map lays it, a cloudier patch every few km: 0. */
  groupsGather: 0,
  /** Towers raise: 0 every column its types' own, 1 a tower's spot raises it by the map's tower factor in full (never over the layer's top), the real tallest tops being 2 to 3 times the median: 1. */
  towersRaise: 1,
  /** Bases from the map: 0 every column on the layer's own base (his), 1 on the map's slow base field: 1. */
  baseFromMap: 1,
  /** Soft base (m): metres over a column's base through which the cut opens (his bottom tenth of his 3,500 m layer), never over a tenth of the types' whole column there: 350. */
  flatBase: 350,
  /** Thin below (m): metres over a column's base by which the density has risen to whole (his half of his layer), never over half the types' whole column there: 1,750. */
  denseFrom: 1_750,
  /**
   * Wet thickens: our extinction times (1 + this times the place's wetness times the cloud's depth inside, nought at its skin, one in its
   * core): 0.5 (ours), a fully wet core half again as dense. To the core alone, never the whole cloud evenly: a storm would read like rock.
   */
  wetThickens: 0.5,
  /** Wet firms: both erosions times (1 - this times the place's wetness): 0.3 (ours), a raining cloud holding more water and its edges a little firmer. */
  wetFirms: 0.3,
  /** Drift with the wind: how the whole noise (shape and detail together) slides, a multiple of our wind's drift: 1 (his slide is quadratic in his own wind number, a quirk not copied). */
  slide: 1,
  /** Updraft (m/s): how fast the noise rises through the cloud: his 3.5. */
  rise: 3.5,
  /** Swirl drift: the curl's own slide on top of the noise's, a multiple of our drift: his 0. */
  curlSlide: 0,
  // ---- Ours, the outlines' slow change (2 December night): each starts where his recipe stands as his.
  /** Shape drift: the shape read's own slide on top of the whole noise's, a multiple of our drift: 0. */
  shapeSlide: 0,
  /** Shape rise: the shape read's own rise on top of the whole noise's, m/s: 0. */
  shapeRise: 0,
  /** Billow drift: the detail read's own slide on top of the whole noise's, a multiple of our drift: 0. */
  detailSlide: 0,
  /** Billow rise: the detail read's own rise on top of the whole noise's, m/s: 0. */
  detailRise: 0,
  /** Outline flow: metres a second read of the curl moves the shape's read sideways: 0, off. (Well under its own size: a warp that changes faster than its size across a cloud tears the walls into streaks.) */
  warp: 0,
  /** Outline flow size: metres that warp's curl repeats over: 16,667 (the shape's own tile, so it bends whole clouds rather than their lumps). */
  warpTile: 16_667,
  /** Outline flow drift: the warp's own slide, a multiple of our drift: 0.5, so the warp lags the clouds and the outlines change over some ten minutes at a 10 m/s wind (at 1 it rides with them and changes nothing). */
  warpSlide: 0.5,
  /** Detail in shading: how much of the light march reads the detail, 0 never, 1 always (it reads it while the view ray lets more than 1 - this through): his 0.7. */
  shadeDetail: 0.7,
};

/** Every dial's start, kept as the module loads: the lab's Defaults and presets put these back. */
export const RECIPE_START: Readonly<typeof RECIPE_TUNE> = Object.freeze({ ...RECIPE_TUNE });

export type RecipeDial = keyof typeof RECIPE_TUNE;

/** The dials' ranges (the console's clamps and a menu's sliders). */
export const RECIPE_RANGE: Readonly<Record<RecipeDial, readonly [number, number]>> = {
  dilate: [0, 1],
  shapeTile: [2_000, 100_000],
  detailTile: [200, 20_000],
  curlTile: [200, 20_000],
  curlReach: [0, 1_000],
  erodeLow: [0, 2],
  erodeHigh: [0, 2],
  density: [0, 8],
  heapsDraw: [0, 1],
  groupsGather: [0, 1],
  towersRaise: [0, 1],
  baseFromMap: [0, 1],
  flatBase: [0, 3_000],
  denseFrom: [100, 10_000],
  wetThickens: [0, 4],
  wetFirms: [0, 1],
  slide: [0, 4],
  rise: [-20, 20],
  curlSlide: [-4, 4],
  shapeSlide: [-4, 4],
  shapeRise: [-20, 20],
  detailSlide: [-4, 4],
  detailRise: [-20, 20],
  warp: [0, 4_000],
  warpTile: [1_000, 100_000],
  warpSlide: [-4, 4],
  shadeDetail: [0, 1],
};

/**
 * What a change of the dials asks of the card (`tuneRecipe`'s answer beside its words): `ask` the noise baked again for a moved
 * `dilate`, which the march's side runs behind the loading screen.
 */
export const RECIPE_ASK = { ask: false };

/** The high clouds' own curve, gone since they are drawn as a sheet: a line kept from before still names it, and it is passed over without a word. */
const RECIPE_GONE: ReadonlySet<string> = new Set(['cirrusFrom', 'cirrusTo']);

/** Set the cut's dials from the console (each held to its range): answers what was held or refused, in words. */
export function tuneRecipe(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (RECIPE_GONE.has(k)) continue;
    // (A type's curve or the older anvil's three: its own sheet's now, set there.)
    const moved = oldRecipeInto(k, v);
    if (moved !== null) {
      said.push(moved);
      continue;
    }
    if (!(k in RECIPE_TUNE)) {
      said.push(`${k} is not one of the cut's dials (${Object.keys(RECIPE_TUNE).join(', ')})`);
      continue;
    }
    const n = typeof v === 'boolean' ? (v ? 1 : 0) : v;
    if (typeof n !== 'number' || !Number.isFinite(n)) {
      said.push(`${k} wants a number`);
      continue;
    }
    const [lo, hi] = RECIPE_RANGE[k as RecipeDial];
    const c = n < lo ? lo : n > hi ? hi : n;
    if (c !== n) said.push(`${k} held to ${c} (its range ${lo} to ${hi})`);
    const was = RECIPE_TUNE[k as RecipeDial];
    RECIPE_TUNE[k as RecipeDial] = c;
    if (k === 'dilate' && c !== was) RECIPE_ASK.ask = true;
  }
  return said;
}

/**
 * The curtain the app hands the clouds (`main.ts`): the work run behind a loading screen (the game held, the screen shown, the
 * work, the sweep, the screen hidden). Null where no app stands (the node tests): the work then runs off the frame, the clouds
 * drawn once it lands.
 */
export const RECIPE_CURTAIN: { run: ((what: string, work: () => Promise<void>) => Promise<unknown>) | null } = { run: null };

// ------------------------------------------------------------------------------------------------ the sizes and the noise's rules

/** The pictures' sizes, texels a side (not dials: his, and the bake's memory: the shape 64 MiB). */
export const RECIPE_SIZES = { shape: 256, detail: 64, curl: 128 } as const;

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
  /** His frequency steps between the curl's octaves (off two, so their lattices never line up). */
  offTwo: [2.02, 2.03, 2.01, 2.01] as readonly number[],
  slabs: 32,
} as const;

/** Each noise's own salt (a new noise everywhere if changed; not dials). */
export const RECIPE_SALT = { perlin: 0x51a7e001, worley: 0x2c9b4d17, detail: 0x7e3f0a95, curl: 0x13c6b8e3 } as const;

/** The z lattice's period for the 2D noise (the curl's): never reached, so its slice stays apart. */
export const RECIPE_Z_PERIOD = 65536;

/**
 * The curl's scale into about [-1, 1] (his decode to ±1): one over its first octave's steepest slope, 2π times its 3 periods
 * times the octave's 0.75, so the field stands within ±1, clamped there.
 */
export const RECIPE_CURL_NORM = 1 / (2 * Math.PI * 3 * 0.75);

/**
 * Whole periods nearest his off-two products (`base` times 2.02, times 2.03, ...): his steps do not tile; ours must, so each
 * octave's period is rounded to a whole number and each octave is shifted by its own fraction of a cell (`octaveShiftOf`): a
 * grid breaker that tiles. 3 gives 3, 6, 12, 25, 50.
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
 * The shape volume's red before its dilation, at a place in tiles: his seven-octave Perlin (a PLAIN sum of his octaves, base 4
 * periods a tile, each twice the frequency at half the amplitude, not divided by the amplitudes' total, so it centres near 1)
 * carried from [0.3, 1.4], and the Worley at 6 carried from [-0.3, 1.3], each held to [0, 1] (his remap holds them), into
 * `out` (p, w); the Worley three-octave sum itself, before its carry, into `out[2]` (the green's). What `shapeTexelOf` dilates,
 * and what the cut's table samples.
 */
export function shapeRedPartsOf<N>(k: NoiseKit<N>, x: N, y: N, z: N, out: N[]): N[] {
  const o = k.o;
  const p = perlinSumOf(k, x, y, z);
  const f0 = o.keep(k.worley(x, y, z, o.k(SHAPE_CELLS[0]), o.salt(RECIPE_SALT.worley + SHAPE_CELLS[0] * 101)));
  const f1 = o.keep(k.worley(x, y, z, o.k(SHAPE_CELLS[1]), o.salt(RECIPE_SALT.worley + SHAPE_CELLS[1] * 101)));
  const f2 = o.keep(k.worley(x, y, z, o.k(SHAPE_CELLS[2]), o.salt(RECIPE_SALT.worley + SHAPE_CELLS[2] * 101)));
  return redPartsFrom(o, p, o.keep(worley3Of(o, f0, f1, f2)), out);
}

/** His seven-octave Perlin's plain sum at a place in tiles (the red's first part, before its carry). */
function perlinSumOf<N>(k: NoiseKit<N>, x: N, y: N, z: N): N {
  const o = k.o;
  const S = RECIPE_SPEC;
  let p = o.k(0);
  for (let oc = 0; oc < S.shape.perlinOctaves; oc++) {
    const per = S.shape.perlinBase * 2 ** oc;
    const pk = o.k(per);
    const n = k.gradient(o.mul(x, pk), o.mul(y, pk), o.mul(z, pk), pk, pk, o.salt(RECIPE_SALT.perlin + oc));
    p = o.add(p, o.mul(o.k(0.5 ** oc), perlinOctaveOf(o, n)));
  }
  return o.keep(p);
}

/** The red's two parts from the Perlin's sum and the Worley at 6 (`shapeRedPartsOf`'s, shared with the bake's texel), into `out`. */
function redPartsFrom<N>(o: NoiseOps<N>, p: N, w6: N, out: N[]): N[] {
  const R = RECIPE_SPEC.remap;
  // Both held to [0, 1] BEFORE the dilation, as his remap is (checked against his maths 2 December): unheld, the Perlin's
  // valleys went below nought and its crests over one, cutting deeper gaps and harder crowns than his volume has.
  out[0] = o.clamp01(rangeOf(o, p, R.perlin[0], R.perlin[1]));
  out[1] = o.clamp01(rangeOf(o, w6, R.worleyRed[0], R.worleyRed[1]));
  out[2] = w6;
  return out;
}

/**
 * One texel of the shape volume at a place in tiles (`x, y, z`, each 0 to 1), into `out` (r, g, b, a), with the dilation `dil`:
 *   - red: the seven-octave Perlin dilated by the Worley at 6 (`shapeRedPartsOf`'s parts);
 *   - green: one minus that very Worley at 6 carried from [-0.4, 1]; blue and alpha: one minus the Worley at 12 and 24 so.
 * Each clamped to [0, 1] (the eight bits). One set of F1 fields at each cell count serves every Worley that reads it.
 */
export function shapeTexelOf<N>(k: NoiseKit<N>, x: N, y: N, z: N, dil: N, out: N[]): N[] {
  const o = k.o;
  const p = perlinSumOf(k, x, y, z);
  const f: N[] = SHAPE_CELLS.map((c) => o.keep(k.worley(x, y, z, o.k(c), o.salt(RECIPE_SALT.worley + c * 101))));
  const parts = redPartsFrom(o, p, o.keep(worley3Of(o, f[0], f[1], f[2])), [] as N[]);
  const w12 = worley3Of(o, f[1], f[2], f[3]);
  const w24 = worley3Of(o, f[2], f[3], f[4]);
  const R = RECIPE_SPEC.remap;
  const one = o.k(1);
  out[0] = o.clamp01(dilateOf(o, parts[0], parts[1], dil));
  out[1] = o.sub(one, o.clamp01(rangeOf(o, parts[2], R.worley[0], R.worley[1])));
  out[2] = o.sub(one, o.clamp01(rangeOf(o, w12, R.worley[0], R.worley[1])));
  out[3] = o.sub(one, o.clamp01(rangeOf(o, w24, R.worley[0], R.worley[1])));
  return out;
}

/**
 * One texel of the shape volume at a place in tiles (`io[0]`, `io[1]`, `io[2]`, each 0 to 1) and the dilation `io[3]`, into `io[4]`
 * to `io[7]` (red, green, blue, alpha): the very sums `shapeTexelOf` works (`perlinSumOf`, the Worleys at 6 to 96, `worley3Of`,
 * `redPartsFrom`, `dilateOf`) written with no call but `Math`'s and the hash in line (`pcg3Number`'s), for the frame's path (the
 * role swap's fixer: the player's rain asks whether the cut draws cloud over a place, a few times a second, `cloudRain.ts`). Nothing
 * crosses a call, so nothing is made; `cloudRain.test.ts` holds it to `shapeTexelOf` to the bit.
 */
export function shapeTexelInto(io: Float64Array): void {
  const x = io[0];
  const y = io[1];
  const z = io[2];
  // His seven-octave Perlin, a plain sum (`perlinSumOf` over `gradientOf` and `gradDotOf`), carried in a kept slot (a sum carried
  // round a loop from a whole nought is a number made: the lesson on call-free code).
  RED_S[0] = 0;
  for (let oc = 0; oc < RECIPE_SPEC.shape.perlinOctaves; oc++) {
    const per = RECIPE_SPEC.shape.perlinBase * 2 ** oc;
    const salt = (RECIPE_SALT.perlin + oc) >>> 0;
    const gx = x * per;
    const gy = y * per;
    const gz = z * per;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fy = gy - iy;
    const fz = gz - iz;
    for (let c = 0; c < 8; c++) {
      const cx = c & 1;
      const cy = (c >> 1) & 1;
      const cz = (c >> 2) & 1;
      const wxx = ix + cx;
      const wyy = iy + cy;
      const wzz = iz + cz;
      const hx = wxx - per * Math.floor((wxx + 0.5) / per) + salt;
      const hy = wyy - per * Math.floor((wyy + 0.5) / per);
      const hz = wzz - per * Math.floor((wzz + 0.5) / per);
      let a1 = (Math.imul(hx >>> 0, 1664525) + 1013904223) >>> 0;
      let b1 = (Math.imul(hy >>> 0, 1664525) + 1013904223) >>> 0;
      let c1 = (Math.imul(hz >>> 0, 1664525) + 1013904223) >>> 0;
      a1 = (a1 + Math.imul(b1, c1)) >>> 0;
      b1 = (b1 + Math.imul(c1, a1)) >>> 0;
      c1 = (c1 + Math.imul(a1, b1)) >>> 0;
      a1 = (a1 ^ (a1 >>> 16)) >>> 0;
      b1 = (b1 ^ (b1 >>> 16)) >>> 0;
      c1 = (c1 ^ (c1 >>> 16)) >>> 0;
      a1 = (a1 + Math.imul(b1, c1)) >>> 0;
      const h = a1 / 4294967296;
      const dx = fx - cx;
      const dy = fy - cy;
      const dz = fz - cz;
      const gi = Math.floor(h * 12);
      const ga = Math.floor(gi * 0.25);
      const gs = gi - ga * 4;
      const gh = Math.floor(gs * 0.5);
      const s1 = 1 - 2 * (gs - gh * 2);
      const s2 = 1 - 2 * gh;
      const e0t = 1 - ga;
      const e0 = Math.min(1, Math.max(0, e0t));
      const e2t = ga - 1;
      const e2 = Math.min(1, Math.max(0, e2t));
      const e1 = 1 - e0 - e2;
      const u = e0 * dy + (e1 + e2) * dx;
      const v = (e0 + e1) * dz + e2 * dy;
      RED_N[c] = s1 * u + s2 * v;
    }
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const x00 = RED_N[0] + (RED_N[1] - RED_N[0]) * ux;
    const x10 = RED_N[2] + (RED_N[3] - RED_N[2]) * ux;
    const x01 = RED_N[4] + (RED_N[5] - RED_N[4]) * ux;
    const x11 = RED_N[6] + (RED_N[7] - RED_N[6]) * ux;
    const y0 = x00 + (x10 - x00) * uy;
    const y1 = x01 + (x11 - x01) * uy;
    const n = y0 + (y1 - y0) * uz;
    RED_S[0] = RED_S[0] + 0.5 ** oc * (0.5 + 0.75 * n);
  }
  const p = RED_S[0];
  // The Worleys at 6, 12, 24, 48 and 96 cells (`worleyF1Of`: the squared distance to the nearest of 27 feature points, clamped).
  for (let k = 0; k < SHAPE_CELLS.length; k++) {
    const cells = SHAPE_CELLS[k];
    const salt = (RECIPE_SALT.worley + cells * 101) >>> 0;
    const gx = x * cells + 0.5;
    const gy = y * cells + 0.5;
    const gz = z * cells + 0.5;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fy = gy - iy;
    const fz = gz - iz;
    RED_S[1] = 8;
    for (let i = 0; i < 27; i++) {
      const ox = (i % 3) - 1;
      const oy = (Math.floor(i / 3) % 3) - 1;
      const oz = Math.floor(i / 9) - 1;
      const wxx = ix + ox;
      const wyy = iy + oy;
      const wzz = iz + oz;
      const hx = wxx - cells * Math.floor((wxx + 0.5) / cells) + salt;
      const hy = wyy - cells * Math.floor((wyy + 0.5) / cells);
      const hz = wzz - cells * Math.floor((wzz + 0.5) / cells);
      let a1 = (Math.imul(hx >>> 0, 1664525) + 1013904223) >>> 0;
      let b1 = (Math.imul(hy >>> 0, 1664525) + 1013904223) >>> 0;
      let c1 = (Math.imul(hz >>> 0, 1664525) + 1013904223) >>> 0;
      a1 = (a1 + Math.imul(b1, c1)) >>> 0;
      b1 = (b1 + Math.imul(c1, a1)) >>> 0;
      c1 = (c1 + Math.imul(a1, b1)) >>> 0;
      a1 = (a1 ^ (a1 >>> 16)) >>> 0;
      b1 = (b1 ^ (b1 >>> 16)) >>> 0;
      c1 = (c1 ^ (c1 >>> 16)) >>> 0;
      a1 = (a1 + Math.imul(b1, c1)) >>> 0;
      b1 = (b1 + Math.imul(c1, a1)) >>> 0;
      c1 = (c1 + Math.imul(a1, b1)) >>> 0;
      const dx = ox + a1 / 4294967296 - fx;
      const dy = oy + b1 / 4294967296 - fy;
      const dz = oz + c1 / 4294967296 - fz;
      const d = dx * dx + dy * dy + dz * dz;
      RED_S[1] = Math.min(RED_S[1], d);
    }
    RED_N[k] = Math.min(1, Math.max(0, RED_S[1]));
  }
  const W = RECIPE_SPEC.worleyOctave;
  const w6 = 1 - RED_N[0] - W * RED_N[1] - W * RED_N[2];
  const R = RECIPE_SPEC.remap;
  const prT = (p - R.perlin[0]) / (R.perlin[1] - R.perlin[0]);
  const pr = Math.min(1, Math.max(0, prT));
  const wrT = (w6 - R.worleyRed[0]) / (R.worleyRed[1] - R.worleyRed[0]);
  const wr = Math.min(1, Math.max(0, wrT));
  // His dilation (`dilateOf`): both forms worked and one taken by a step at a half, as the card does.
  const dil = io[3];
  const u1T = dil / 0.5;
  const u1 = Math.min(1, Math.max(0, u1T));
  const lo = (pr + u1 * wr) * (1 + (0.5 - 1) * Math.pow(u1, 0.75));
  const u2T = (dil - 0.5) / 0.5;
  const u2 = Math.min(1, Math.max(0, u2T));
  const hi = (wr + (1 - u2) * pr) * (0.5 + (1 - 0.5) * Math.pow(u2, 1 / 0.75));
  const upT = (dil - 0.5) * 1e8;
  const up = Math.min(1, Math.max(0, upT));
  const red = lo + (hi - lo) * up;
  io[4] = Math.min(1, Math.max(0, red));
  // Green, blue and alpha: one minus the Worleys at 6, 12 and 24 (each with its two finer octaves) carried from his range.
  const w12 = 1 - RED_N[1] - W * RED_N[2] - W * RED_N[3];
  const w24 = 1 - RED_N[2] - W * RED_N[3] - W * RED_N[4];
  io[5] = 1 - Math.min(1, Math.max(0, (w6 - R.worley[0]) / (R.worley[1] - R.worley[0])));
  io[6] = 1 - Math.min(1, Math.max(0, (w12 - R.worley[0]) / (R.worley[1] - R.worley[0])));
  io[7] = 1 - Math.min(1, Math.max(0, (w24 - R.worley[0]) / (R.worley[1] - R.worley[0])));
}
/** `shapeTexelInto`'s scratch: the Perlin corners' dot products, then the five Worleys; the Perlin's sum and the Worley's least. */
const RED_N = new Float64Array(8);
const RED_S = new Float64Array(2);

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
 * His five-octave Perlin over a 2D place `u, v` in tiles (the curl's): the plain sum of his octaves, each at a whole period
 * nearest his off-two step (`offTwoPeriods`) and shifted by its own fraction of a cell (`octaveShiftOf`), its slice `z` (his)
 * times its period; tiling across, never up.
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

// ------------------------------------------------------------------------------------------------ the calibrated cut

/**
 * The cut's table: `RECIPE_CUT_N` covers evenly from nought to one, each the cut of the shape's red that lets about that share of
 * the red through at a column's middle, before the erosions (a cover of x leaves about x of the red over its cut), so the one
 * Cover reads as cover: more is more cloud, 0 clear, 1 overcast. One row a dilation (`RECIPE_CUT_DILATES` rows, at 0, 0.1, ... 1),
 * eased between rows by the dilation now. Built from the noise's own distribution (`recipeCutRowOf` over the sample
 * `recipeRedSampleOf` takes), shipped as constants (`cloudRecipeTables.ts`, as `cloudMapTables.ts` is) and built again by
 * `cloudRecipe.test.ts`. Not dials: the noise's own.
 */
export const RECIPE_CUT_N = 65;
export const RECIPE_CUT_DILATES = 11;
/** The sample's size: 65,536 places of the shape volume on a Halton walk (bases 2, 3 and 5), half a second in node. */
export const RECIPE_CUT_SAMPLES = 65_536;
/**
 * A whole cover's cut: his own at his weather-off coverage (1.2 × 0.35 − 0.3 = 0.12), under the red's least at his dilation (some
 * 0.2), so a cover of one passes everything at a column's middle and stands as his own sky does (the anchor: "His sky"). Where a
 * dilation's least red stands under it, that least.
 */
export const RECIPE_CUT_WHOLE = 0.12;

/** The radical inverse of `i` in base `b` (the Halton walk's). */
function haltonOf(i: number, b: number): number {
  let f = 1;
  let r = 0;
  let n = i;
  while (n > 0) {
    f /= b;
    r += f * (n % b);
    n = Math.floor(n / b);
  }
  return r;
}

/**
 * The red's two parts at `count` places of the shape volume (a Halton walk in bases 2, 3 and 5 from its first point), each held
 * to [0, 1] as the bake holds them (`shapeRedPartsOf` over numbers): the sample every row of the cut's table is built from.
 */
export function recipeRedSampleOf(count: number): { p: Float64Array; w: Float64Array } {
  const p = new Float64Array(count);
  const w = new Float64Array(count);
  const parts: number[] = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    shapeRedPartsOf(NOISE_KIT_NUM, haltonOf(i + 1, 2), haltonOf(i + 1, 3), haltonOf(i + 1, 5), parts);
    p[i] = parts[0];
    w[i] = parts[1];
  }
  return { p, w };
}

/**
 * One row of the cut's table at a dilation from the sample's parts, into `out` (`RECIPE_CUT_N`): the red at every place
 * (`dilateOf`, held as the bake holds it) sorted, then cut j at cover x = j / (N - 1) its (1 - x) quantile (eased between the two
 * nearest places), the first whole (nothing passes) and the last `RECIPE_CUT_WHOLE` or the least red if that is lower.
 */
export function recipeCutRowOf(p: Float64Array, w: Float64Array, dilate: number, out: Float64Array): Float64Array {
  const M = p.length;
  const red = new Float64Array(M);
  for (let i = 0; i < M; i++) red[i] = SHAPE_NUM.clamp01(dilateOf(SHAPE_NUM, p[i], w[i], dilate));
  red.sort();
  const N = RECIPE_CUT_N;
  for (let j = 0; j < N; j++) {
    const q = 1 - j / (N - 1);
    const t = q * (M - 1);
    const i = Math.min(M - 2, Math.floor(t));
    out[j] = red[i] + (red[i + 1] - red[i]) * (t - i);
  }
  out[0] = 1;
  out[N - 1] = Math.min(RECIPE_CUT_WHOLE, red[0]);
  return out;
}

/** The whole table (`RECIPE_CUT_DILATES` rows of `RECIPE_CUT_N`, at dilations 0, 0.1, ... 1) from a sample of `count` places. */
export function recipeCutTableOf(count = RECIPE_CUT_SAMPLES): Float64Array {
  const { p, w } = recipeRedSampleOf(count);
  const out = new Float64Array(RECIPE_CUT_DILATES * RECIPE_CUT_N);
  const row = new Float64Array(RECIPE_CUT_N);
  for (let d = 0; d < RECIPE_CUT_DILATES; d++) {
    recipeCutRowOf(p, w, d / (RECIPE_CUT_DILATES - 1), row);
    out.set(row, d * RECIPE_CUT_N);
  }
  return out;
}

/**
 * The cut's row at a dilation, eased between the shipped table's two nearest rows, into `out` (`RECIPE_CUT_N`). Allocates
 * nothing (the frame writes it when the dilation moves).
 */
export function recipeCutRowInto(dilate: number, out: Float64Array): void {
  const t = Math.min(1, Math.max(0, dilate)) * (RECIPE_CUT_DILATES - 1);
  const a = Math.min(RECIPE_CUT_DILATES - 2, Math.floor(t));
  const f = t - a;
  const N = RECIPE_CUT_N;
  for (let j = 0; j < N; j++) {
    const x = SHIPPED_CUTS[a * N + j];
    out[j] = x + (SHIPPED_CUTS[(a + 1) * N + j] - x) * f;
  }
}

/**
 * The cover whose calibrated cut at a dilation is `cut`: the shipped table's row read backwards, eased between the two covers round
 * it (the row falls as the cover rises). His own sky stands at his cut 0.12 (his coverage 0.35): some 0.999 at his dilation, the
 * lab's His sky. Not the frame's path.
 */
export function recipeCoverOfCut(cut: number, dilate: number): number {
  const N = RECIPE_CUT_N;
  const row = new Float64Array(N);
  recipeCutRowInto(dilate, row);
  for (let j = 0; j < N - 1; j++) {
    if (row[j + 1] <= cut) {
      const a = row[j];
      const b = row[j + 1];
      const f = a > b ? Math.min(1, Math.max(0, (a - cut) / (a - b))) : 1;
      return (j + f) / (N - 1);
    }
  }
  return 1;
}

/**
 * The calibrated cut at a cover `x` (0 to 1): the row's two cuts round it (`pairAt(i)` hands cut i and cut i + 1, the card's one
 * read of its table) eased between. `floorOf` the operations' floor.
 */
export function recipeCutOf<N>(o: ShapeOps<N>, x: N, floorOf: (v: N) => N, pairAt: (i: N) => readonly [N, N]): N {
  const t = o.mul(o.clamp01(x), o.k(RECIPE_CUT_N - 1));
  const i = o.min(floorOf(t), o.k(RECIPE_CUT_N - 2));
  const ab = pairAt(i);
  return o.mix(ab[0], ab[1], o.sub(t, i));
}

// ------------------------------------------------------------------------------------------------ the allowance

/**
 * A hard step over the shape's operations (which hold no select): 1 where `v` is over nought, 0 at or under it. Used only where
 * the two sides it chooses between meet, so the sliver where it is neither changes nothing.
 */
function stepOf<N>(o: ShapeOps<N>, v: N): N {
  return o.clamp01(o.mul(v, o.k(1e30)));
}

/**
 * How far past the map's own soft band a heap's allowance reaches at "Heaps draw the edge" one half, in rank either way: 0.25, a
 * quarter of the rank. The dial maps to a ramp's slope through it (`recipeSlopeOf`): at 1 the map's own band, at 0 no slope at all
 * (the local cover everywhere). Not a dial: the dial's own scale.
 */
export const RECIPE_EDGE_REACH = 0.25;

/**
 * The allowance's ramp's slope in rank (how fast the share allowed rises with the heap's rank), from "Heaps draw the edge" `h` and
 * the map's own band `band` (half its width in rank): h / (2 (h band + `RECIPE_EDGE_REACH` (1 - h))), so its half width is the band
 * at 1, the band and a quarter at a half, a twelfth more at 0.75, and none at all (a slope of nought) at 0.
 */
export function recipeSlopeOf<N>(o: ShapeOps<N>, h: N, band: N): N {
  const hh = o.clamp01(h);
  const d = o.mul(o.k(2), o.add(o.mul(hh, band), o.mul(o.k(RECIPE_EDGE_REACH), o.sub(o.k(1), hh))));
  return o.div(hh, o.max(d, o.k(1e-6)));
}

/**
 * The ALLOWANCE at a place: the share of the noise allowed through here (0 to 1), from the local cover `cover` (the cascade's,
 * the places that force their weather counted), the place's rank among the layer's heaps `rank` (uniform over the layer: the
 * map's heap rank, or its sheet's, ranked together by how cellular the types are, `rankBlendOf`), the map's own soft band `band`
 * and "Heaps draw the edge" `h`. A ramp in the rank whose mean over the layer is the cover exactly at every setting:
 *   - at h 0 the cover itself everywhere (his look on our layout: the cascade's regions, fields and groups, no heaps);
 *   - at h 1 the map's own heaps as ours laid them: nothing where the rank stands under the cut less the band, whole over the cut
 *     and the band, a straight ramp across the band;
 *   - between, a wider ramp about the cut (`recipeSlopeOf`), so a heap's rim becomes a soft wide allowance inside which the noise
 *     draws the cloud's edge.
 * The ramp is the one line of its slope through the rank whose mean is the cover, clamped to [0, 1]: three closed forms as it is
 * clamped at both ends (the band's), at one, or at none, written for a cover up to a half and mirrored above (the rank and the
 * share turned over). More cover is more allowance at every rank (monotonic); a cover of nought or one is itself.
 */
export function recipeAllowanceOf<N>(o: ShapeOps<N>, cover: N, rank: N, band: N, h: N): N {
  const one = o.k(1);
  const half = o.k(0.5);
  const c0 = o.clamp01(cover);
  const r0 = o.clamp01(rank);
  const k = recipeSlopeOf(o, h, band);
  // Over a half, turned over: the gaps take the heaps' place.
  const up = stepOf(o, o.sub(c0, half));
  const c = o.mix(c0, o.sub(one, c0), up);
  const r = o.mix(r0, o.sub(one, r0), up);
  // No clamp (k under 2c): the line itself. One end clamped (k from 2c to 1 / 2c): nought under its foot, its mean the cover.
  // Both (k from 1 / 2c): the band's ramp about the cut.
  const kc2 = o.mul(o.mul(o.k(2), c), k);
  const none = o.add(c, o.mul(k, o.sub(r, half)));
  const oneEnd = o.max(o.k(0), o.add(o.mul(k, o.sub(r, one)), o.pow(o.max(kc2, o.k(0)), half)));
  const both = o.clamp01(o.add(half, o.mul(k, o.sub(o.add(r, c), one))));
  const clamped = o.mix(oneEnd, both, stepOf(o, o.sub(kc2, one)));
  const x = o.mix(none, clamped, stepOf(o, o.sub(k, o.mul(o.k(2), c))));
  return o.mix(x, o.sub(one, x), up);
}

/**
 * The map's own soft band at a place, half its width in rank: the heaps' (`heapEdge`) and the sheet's (`sheetEdge`: `edgeMin` +
 * `edgeSpan` times the layer's edge) mixed by how cellular the types are here, held under the cover and its room to one (the map's
 * rule, so its mean stays the cover).
 */
export function recipeBandOf<N>(o: ShapeOps<N>, cover: N, cells: N, heapEdge: N, sheetEdge: N): N {
  const c = o.clamp01(cover);
  return o.max(o.min(o.min(o.mix(sheetEdge, heapEdge, o.clamp01(cells)), c), o.sub(o.k(1), c)), o.k(0));
}

/**
 * A place's rank among the layer's heaps when its types are part sheet and part heap: the sheet's rank and the heap's (each
 * uniform over the layer) mixed by how cellular the types are, `cells`, and that mixture ranked again through its own closed-form
 * share (two uniforms' weighted sum: a ramp, a flat and a ramp), so the rank is uniform at any mix and the allowance's mean stays
 * the cover. A wholly cellular place's rank is its heap's, a sheet's its sheet's, to the bit. The map writes it (`cloudMap.ts`).
 */
export function rankBlendOf<N>(o: ShapeOps<N>, sheetRank: N, heapRank: N, cells: N): N {
  const one = o.k(1);
  const a = o.clamp01(cells);
  const z = o.mix(sheetRank, heapRank, a);
  const p = o.min(a, o.sub(one, a));
  const q = o.sub(one, p);
  const pq2 = o.max(o.mul(o.mul(o.k(2), p), q), o.k(1e-9));
  const lo = o.div(o.mul(z, z), pq2);
  const mid = o.div(o.sub(o.mul(o.k(2), z), p), o.mul(o.k(2), q));
  const zz = o.sub(one, z);
  const hi = o.sub(one, o.div(o.mul(zz, zz), pq2));
  return o.clamp01(o.mix(o.mix(mid, hi, stepOf(o, o.sub(z, q))), lo, stepOf(o, o.sub(p, z))));
}

// ------------------------------------------------------------------------------------------------ the column and the cut

/** A place's own column (`recipeColumnOf`, `recipeColumnAt`). */
export interface RecipeColumn<N> {
  /** The column's base and height, metres (world y). */
  base: N;
  height: N;
  /** The point's share of the column, held to [0, 1]. */
  alt: N;
  /** 1 at or under the column's top, 0 over it (what keeps our anvil to the column). */
  below: N;
}

export function newRecipeColumn(): RecipeColumn<number> {
  return { base: 0, height: 1, alt: 0, below: 1 };
}

/**
 * A place's own column (the role swap, 3 December: heaps raise, never cap): its TYPES' column, from its base to the share `reach`
 * of the layer from that base (the types' thickness blended by the map's weights over the tallest of the layer's types', ours'
 * `reach`: in a mixed layer a cumulus stands its own thickness and a cumulonimbus the layer's; a layer of one type stands its whole
 * thickness, his), never less; a tower's spot RAISES it by the map's own tower factor (one and `towerGain` times the spot's eased
 * value `tower`, by "Towers raise" `towersRaise`), never over the layer's top. The base is the map's slow base field (`heapBase`)
 * by "Bases from the map" `baseFromMap` (0 the layer's own base everywhere, his). A function of the place alone, never of its
 * cover, so more cover can only lower the cut. Into `out`'s `base` and `height` (`recipeColumnAt` puts a point in it).
 */
export function recipeColumnOf<N>(o: ShapeOps<N>, layerBase: N, layerTop: N, heapBase: N, reach: N, tower: N, baseFromMap: N, towersRaise: N, towerGain: N, out: RecipeColumn<N>): RecipeColumn<N> {
  const one = o.k(1);
  const base = o.mix(layerBase, heapBase, o.clamp01(baseFromMap));
  const raise = o.add(one, o.mul(o.mul(o.clamp01(towersRaise), towerGain), o.clamp01(tower)));
  const share = o.min(o.mul(reach, raise), one);
  out.base = base;
  out.height = o.max(o.mul(share, o.sub(layerTop, base)), one);
  return out;
}

/**
 * Step 3's part 1 (storms): a place's column with the storm's rise, one rule for the card and the twins: its height (`recipeColumnOf`'s)
 * plus the place's cumulonimbus weight `cbW` times the layer's rise `rise` (the world's ceiling less the deck's top, `cloudStorm.ts`'
 * `STORM_LAYERS`: nought with Storms off or in a layer that is no storm layer now), never under a metre. So pure cumulonimbus stands from
 * its base to the ceiling, and at a weight or a rise of nought the height is its own to the bit (its own is a metre or more already).
 */
export function recipeStormColumnOf<N>(o: ShapeOps<N>, height: N, cbW: N, rise: N): N {
  return o.max(o.add(height, o.mul(cbW, rise)), o.k(1));
}

/**
 * How near a place's column reaches the layer's top (the role swap's fixer): 1 where its top stands at the layer's top, nought an
 * anvil's depth (`anvilDepth` metres) under it or lower, smoothed between. An anvil spreads where the updraft meets the ceiling (the
 * layer's top stands for the tropopause until step 2): at "Towers raise" nought the mix's blend over a storm patch's edge sets every
 * column there to some share of the layer, and the anvil, laid at each such top, drew a smooth sheet with a hard rim sloping across
 * the edge, no cloud's form. Of the place alone (never of its cover), so more cover is still more cloud.
 */
export function recipeCeilingOf<N>(o: ShapeOps<N>, col: RecipeColumn<N>, layerTop: N, anvilDepth: N): N {
  const gap = o.sub(layerTop, o.add(col.base, col.height));
  return o.smoothstep(o.k(0), o.k(1), o.sub(o.k(1), o.div(gap, o.max(anvilDepth, o.k(1)))));
}

/**
 * His type value as the anvil reads it (its weight and its lean): the part over 0.75 (towering, where the anvil begins) scaled by
 * `ceil` (`recipeCeilingOf`); a value at or under 0.75 is itself, to the bit, and so is any at `ceil` one.
 */
export function recipeAnvilTypeOf<N>(o: ShapeOps<N>, typeV: N, ceil: N): N {
  return o.sub(typeV, o.mul(o.max(o.sub(typeV, o.k(0.75)), o.k(0)), o.sub(o.k(1), ceil)));
}

/** A point at world height `y` in a place's column (`col`'s base and height): its share `alt` and whether it stands under the top. */
export function recipeColumnAt<N>(o: ShapeOps<N>, y: N, col: RecipeColumn<N>): RecipeColumn<N> {
  const one = o.k(1);
  const a = o.div(o.sub(y, col.base), col.height);
  col.alt = o.clamp01(a);
  col.below = o.clamp01(o.add(o.mul(o.sub(one, a), o.k(1e20)), one));
  return col;
}

/** The dials the cut reads (numbers, or the march's uniforms). */
export interface RecipeLook<N> {
  erodeLow: N;
  erodeHigh: N;
  flatBase: N;
  anvil: N;
  anvilDepth: N;
  wetFirms: N;
}

/** What `recipeCutFrameOf` works at a point before any noise is read. */
export interface RecipeFrame<N> {
  /** The altitude coverage: the flat base's opening times the type's fall from its curve's start to its end. */
  altCov: N;
  /** His coverage number the cut stands for, c = (W + 0.3) / 1.2 (his erosions' strength reads it). */
  cover: N;
  /** The low and the detail erosions' strengths: (erodeLow, erodeHigh) times clamp(c / 0.2 + (0, 0.5)), less by the wetness. */
  eLow: N;
  eHigh: N;
  /** The threshold the shape's red is cut at: mix(1, W, altCov), clamped, less our anvil's share. */
  threshold: N;
  /** Ours: the share of the threshold our anvil took away here (0 below type 0.75, under its depth and over the column). */
  anvilW: N;
  /** Ours: the anvil's lean's share here, its weight times the height's square (1 at the top at type 1). */
  lean: N;
}

export function newRecipeFrame(): RecipeFrame<number> {
  return { altCov: 0, cover: 0, eLow: 0, eHigh: 0, threshold: 1, anvilW: 0, lean: 0 };
}

/**
 * His cut at a point measured against its own column (`col`): `W` the calibrated cut for the place's allowance (`recipeCutOf`),
 * `gs`, `ge` the types' height curve blended by their weights here, `typeV` his type value blended so (the anvil's weight), `wet`
 * the place's wetness. The flat base opens over `flatBase` metres (never over a tenth of the column, his tenth of his layer: the
 * column is the place's own, never its cover's), the type's curve falls from `gs` to `ge` of the column; the threshold is mix(1, W, altitude coverage),
 * his; the erosions keep their dependence on his coverage through the cut, c = (W + 0.3) / 1.2, and are firmer by "Wet firms"; our
 * anvil takes `anvil` times its weight of the threshold away over `anvilDepth` metres under the column's top, scaled by the room the
 * cut leaves (1 - W, so a clear place stays clear: the role swap's), nought at or under type 0.75 (his to the bit). Into `out`.
 */
export function recipeCutFrameOf<N>(o: ShapeOps<N>, col: RecipeColumn<N>, W: N, gs: N, ge: N, typeV: N, wet: N, look: RecipeLook<N>, out: RecipeFrame<N>): RecipeFrame<N> {
  const one = o.k(1);
  const rampM = o.max(o.min(look.flatBase, o.mul(col.height, o.k(0.1))), o.k(1e-3));
  const ramp = o.clamp01(o.div(o.mul(col.alt, col.height), rampM));
  const fall = o.sub(one, o.clamp01(o.div(o.sub(col.alt, gs), o.max(o.sub(ge, gs), o.k(1e-4)))));
  const altCov = o.mul(ramp, fall);
  const c = o.div(o.add(W, o.k(0.3)), o.k(1.2));
  const c5 = o.div(c, o.k(0.2));
  const firm = o.sub(one, o.mul(look.wetFirms, o.clamp01(wet)));
  out.altCov = altCov;
  out.cover = c;
  out.eLow = o.mul(o.mul(look.erodeLow, o.clamp01(c5)), firm);
  out.eHigh = o.mul(o.mul(look.erodeHigh, o.clamp01(o.add(c5, o.k(0.5)))), firm);
  const thr = o.clamp01(o.mix(one, W, altCov));
  // Ours: the anvil, its spread rising over `anvilDepth` metres under the column's top as the type passes 0.75.
  const aw = o.clamp01(o.mul(o.sub(o.clamp01(typeV), o.k(0.75)), o.k(4)));
  const from = o.min(o.clamp01(o.sub(one, o.div(look.anvilDepth, col.height))), o.k(0.999));
  const s = o.mul(o.mul(o.mul(look.anvil, aw), o.smoothstep(from, one, col.alt)), col.below);
  out.anvilW = s;
  // The role swap: the anvil spreads only what the cut allows, its share of the threshold taken away scaled by the room the cut
  // leaves (1 - W): a place whose cover is nought (W 1) stays clear under it, where it had drawn flat plates over every clear region
  // and every cumulonimbus patch once the heaps no longer confined it. More cover is still more anvil (W falls as the cover rises).
  out.threshold = o.mul(thr, o.sub(one, o.mul(s, o.sub(one, W))));
  out.lean = o.mul(aw, o.mul(col.alt, col.alt));
  return out;
}

/** What the march counts as cloud under the cut (`recipeCoverOf`). */
export interface RecipeCover<N> {
  /** The cover met at the point: the march grows its step only where every layer's is nought. */
  met: N;
  /** The share of the column counted as cloud over the point, for the sky's light. */
  fill: N;
}

/**
 * What the march counts as cloud, worked from the cut and never from his coverage number (in his formula a LOWER coverage is MORE
 * cloud): `met`, 1 less the threshold at the point (after our anvil), nought over and under the column and at its base, rising as
 * the cut falls; `fill`, the share counted as cloud over the point for the sky's light: the allowance itself, the share of the red
 * the calibrated cut lets through at the column's heart. Into `out`.
 */
export function recipeCoverOf<N>(o: ShapeOps<N>, threshold: N, allowance: N, out: RecipeCover<N>): RecipeCover<N> {
  out.met = o.sub(o.k(1), threshold);
  out.fill = o.clamp01(allowance);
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
 * 40% of the column, billowy above 60%), then the low cloud eroded in turn by red times `eHigh`, green times 0.8 `eHigh` and blue
 * times 0.6 `eHigh`.
 */
export function recipeDetailOf<N>(o: ShapeOps<N>, low: N, dr: N, dg: N, db: N, alt: N, eHigh: N, hold?: N): N {
  const one = o.k(1);
  // (Step 3's part 6: `hold` the storm anvil's share at the point, which holds the turn off, so an anvil keeps the wispy channels; at
  // nought, or not handed, his turn to the bit.)
  const f0 = o.clamp01(o.mul(o.sub(alt, o.k(0.4)), o.k(5)));
  const f = hold === undefined ? f0 : o.mul(f0, o.sub(one, hold));
  const r = o.mix(dr, o.sub(one, dr), f);
  const g = o.mix(dg, o.sub(one, dg), f);
  const b = o.mix(db, o.sub(one, db), f);
  const e1 = erodeOf(o, low, o.mul(r, eHigh));
  const e2 = erodeOf(o, e1, o.mul(g, o.mul(o.k(0.8), eHigh)));
  return erodeOf(o, e2, o.mul(b, o.mul(o.k(0.6), eHigh)));
}

/**
 * His density rising with height, measured against the column: clamp(the metres over its base over `denseFrom` (never over half
 * the column: his half of his layer) + 0.1), so a tall type keeps a dense body and a shallow one his shape.
 */
export function recipeRiseOf<N>(o: ShapeOps<N>, col: RecipeColumn<N>, denseFrom: N): N {
  const riseM = o.max(o.min(denseFrom, o.mul(col.height, o.k(0.5))), o.k(1e-3));
  return o.clamp01(o.add(o.div(o.mul(col.alt, col.height), riseM), o.k(0.1)));
}

/**
 * Where the extra density goes (the owner's caution of 3 December: ours' towers and nimbostratus read "very thick and almost like
 * rocks"): to the CORE, never the whole cloud evenly. `v` the cloud's own value at the point after the low erosions (his low cloud,
 * nought at the skin and one deep in the core, where the noise stands well over the water), `density` the types' own density by
 * the map's weights here (cumulus 1, towering 1.15, cumulonimbus 1.6, nimbostratus 1.3), `wetThickens` the dial, `wet` the place's
 * wetness. The factor on the extinction: a type's density over a cumulus as (1 + (d - 1) v), a type under one thinning evenly as
 * before (d), and the wetness as (1 + wetThickens wet v); so a storm is heavy inside and keeps his soft skin. A cumulus with no
 * wetness is one at every point (the anchor's); at v = 1 it is the even factor the build before this took everywhere.
 */
export function recipeCoreOf<N>(o: ShapeOps<N>, v: N, density: N, wetThickens: N, wet: N): N {
  const one = o.k(1);
  const vv = o.clamp01(v);
  const types = o.mul(o.min(density, one), o.add(one, o.mul(o.max(o.sub(density, one), o.k(0)), vv)));
  return o.mul(types, o.add(one, o.mul(o.mul(wetThickens, o.clamp01(wet)), vv)));
}

// ------------------------------------------------------------------------------------------------ the card's wiring

/** A vector's four lanes: a three `Vector4` over numbers, a node's swizzles on the card. */
export interface Lanes<N> {
  readonly x: N;
  readonly y: N;
  readonly z: N;
  readonly w: N;
}

/**
 * The cut's dials as the march reads them, by lane (`cloudRecipeGpu.ts`' `RECIPE_U`, written by `writeRecipeFrame`): re (erodeLow,
 * erodeHigh, density, 1 - shadeDetail), rh (heapsDraw, towersRaise, flatBase, denseFrom), rk (anvil, anvilDepth, wetThickens, wetFirms), rm
 * (the map's heapEdge, edgeMin, edgeSpan, baseFromMap), rv (ours' warp's two, free, the map's towerGain).
 */
export interface RecipeLanes<N> {
  readonly re: Lanes<N>;
  readonly rh: Lanes<N>;
  readonly rk: Lanes<N>;
  readonly rm: Lanes<N>;
  readonly rv: Lanes<N>;
  /**
   * Step 3's part 5 (the storm anvil; `cloudRecipeGpu.ts`' storm block cb[6], cb[7]): ra (the ceiling, world y; "Anvil depth" at the
   * scale; "Flare toward the top"; "Flare softness"), rb ("Soft lid" at the scale; the calibrated cut of "Anvil fill"; part 6's "Anvil
   * carving" and "Anvil wispy edges"). Handed where the anvil may stand (the march's every low layer, the twins'); absent, no anvil.
   */
  readonly ra?: Lanes<N>;
  readonly rb?: Lanes<N>;
}

/** What the anvil makes of a point (`recipeAnvilOf`'s answer). */
export interface RecipeAnvil<N> {
  /** The anvil's share at the point: its flare (the egg met by the height in the band) times its lid, nought outside every egg. */
  A: N;
  /** The point's height share of the anvil's band (neck nought, ceiling one), clamped. */
  h: N;
  /** The lid: the larger of the ceiling and the place's own column's top (a mature core's carries the overshoot's dome). */
  lidTop: N;
  /** Where the anvil's band starts over the point (the neck raised by the egg's flare: `neck + he depth`), for the cloud above. */
  under: N;
}

/**
 * Step 3's part 5 (the anvil's cut, study 6.3): at a point of world height `y` of a place (its base, its column's height, its egg), from
 * the storm lanes `ra`, `rb`. The band from the neck (the ceiling less "Anvil depth") to the ceiling, the point's share `h` of it; the flare,
 * the egg thresholded by height (the anvil stands where the egg is over 1 - h^p, "Flare toward the top" p), eased over "Flare softness" of
 * the band; the lid closing over "Soft lid" metres under the larger of the ceiling and the place's own column's top (a mature core's
 * column carries the overshoot's dome: the storm slice's kd); the share A their product, nought where the egg is (to the bit). Into `out`.
 */
export function recipeAnvilOf<N>(o: ShapeOps<N>, y: N, base: N, height: N, egg: N, ra: Lanes<N>, rb: Lanes<N>, out: RecipeAnvil<N>): RecipeAnvil<N> {
  const one = o.k(1);
  const depth = o.max(ra.y, one);
  const neck = o.sub(ra.x, depth);
  const h = o.div(o.sub(y, neck), depth);
  // (The flare's power and its softness each held off nought, under both dials' least (0.3 and 0.01): with Storms off the storm block is
  // nought, and 1 / 0 or a smoothstep over no width is NaN over numbers and undefined on the card, which a share of nought cannot cancel.)
  const he = o.pow(o.max(o.sub(one, egg), o.k(1e-6)), o.div(one, o.max(ra.z, o.k(0.01))));
  const flare = o.smoothstep(he, o.add(he, o.max(ra.w, o.k(1e-3))), h);
  const lidTop = o.max(ra.x, o.add(base, height));
  const lid = o.clamp01(o.div(o.sub(lidTop, y), o.max(rb.x, one)));
  const gate = o.clamp01(o.mul(egg, o.k(1e20)));
  out.A = o.mul(o.mul(flare, lid), gate);
  out.h = o.clamp01(h);
  out.lidTop = lidTop;
  out.under = o.add(neck, o.mul(he, depth));
  return out;
}
const ANVIL_AT: RecipeAnvil<unknown> = { A: 0, h: 0, lidTop: 0, under: 0 };

/**
 * What the cut reads at every point of a place's column, worked once where the place is read (the role swap: the map does only the
 * slow work, so a view-ray sample's place is handed whole to its light steps a few hundred metres toward the sun, where a field of
 * tens of km does not change): the column's base and height, the allowance and the calibrated cut for it, the wetness, the types'
 * curve, his type value and their density. On the card two vectors, `(base, height, W, wet)` and `(gs, ge, typeV, density)`
 * (`recipePlaceVecs`).
 */
export interface RecipePlace<N> {
  base: N;
  height: N;
  x: N;
  W: N;
  wet: N;
  gs: N;
  ge: N;
  typeV: N;
  density: N;
  /**
   * Step 3's part 3 (a storm's core, `recipePlaceWiredOf`'s `storm`): how cellular the place's types are, blended toward cumulonimbus's
   * own by the core weight (the light steps' own covers read it). Written only where a storm is handed.
   */
  cells?: N;
  /**
   * Step 3's part 5: the storm anvil's egg at the place (the storm slice's page one x; nought in every layer that is no storm layer and
   * outside every egg), which `recipeCutWiredOf` lays the anvil by where the cut's storm lanes (`RecipeLanes.ra`, `rb`) are handed.
   */
  egg?: N;
}

export function newRecipePlace(): RecipePlace<number> {
  return { base: 0, height: 1, x: 0, W: 1, wet: 0, gs: 0, ge: 1, typeV: 0, density: 1, cells: 1 };
}

/**
 * Step 3's part 3 (the storm's core; the brief `storm-life.md`'s part 3): what a storm hands the cut at a place, from the storm slice's one
 * tap there (`cloudStormSlice.ts`): the core weight `k` (a soft spot of "Storm width" about the storm's core, eased in over "Storm takes
 * hold" from its birth and out over raining out; nought outside every storm's core and in every layer that is no storm layer), `kd` (k
 * times how far the storm's top now stands under the layer's storm top, the stack's top lane in a storm layer: premultiplied, so the
 * sampler's blend of two texels is the blend of their columns), "Storm core fill" (`fill`: the map's rings apply it, writing the larger
 * of their cut cover and it times k as the cover the cut reads; the tests' twin of that reads it here), and cumulonimbus's own numbers (the type's
 * row packed with towering's stands in for it where no storm stands, the brief's answer 3): how cellular, how dense, its curve and his
 * type value.
 */
export interface StormCore<N> {
  k: N;
  kd: N;
  fill: N;
  cells: N;
  density: N;
  gs: N;
  ge: N;
  typeV: N;
  /**
   * His notes of 4 December (the broad base): the base's weight kb and kb times how far under the layer's storm top its top stands (the
   * storm slice's page one y and page two x; nought outside every base). Absent, no base: part 4's numbers to the bit.
   */
  kb?: N;
  kbd?: N;
}

/**
 * `a (1 - k) + b k`: a blend exact at both ends (`mix(a, b, 1)` is `a + (b - a)`, not b to the bit: the one model's lesson), so at a
 * mature core every number is cumulonimbus's own to the bit and outside every core the stand-in's.
 */
export function coreMixOf<N>(o: ShapeOps<N>, a: N, b: N, k: N): N {
  return o.add(o.mul(a, o.sub(o.k(1), k)), o.mul(b, k));
}

/**
 * Step 3's part 4 (the storm's life; the brief's part 4): a place's own Carving, Wispy edges or Solidity in a storm's core, one rule for
 * the card (`cutPlaceNodes`' storm branch, over a vector of the three) and the rain gate's twin (`cloudRain.ts`' `cutGate`, Carving, in
 * line): the place's own `own` toward cumulonimbus's own sheet `cb` (its base and Raining's change by the place's wetness, as the card's
 * sheet block works every type's) by the core weight k, with Growing's and Dying's changes of cumulonimbus's sheet (`grow`, `dying`) by
 * the storm's own strengths, each already times k (`kGrow`, `kDying`: the storm slice's life page, premultiplied); never under nought:
 *   own (1 - k) + max(cb k + grow kGrow + dying kDying, 0).
 * So the life touches the body alone and only in a storm's core (Growing and Dying are a storm's: the other types' Growing and Dying have
 * no age in play, as before, and show in the lab's preview), and with no life change it is part 3's blend to the bit
 * (own (1 - k) + max(cb, 0) k: a product with k over nought keeps its sign, and nought added is exact).
 */
export function stormSheetOf<N>(o: ShapeOps<N>, own: N, cb: N, k: N, grow: N, kGrow: N, dying: N, kDying: N): N {
  return o.add(o.mul(own, o.sub(o.k(1), k)), o.max(o.add(o.add(o.mul(cb, k), o.mul(grow, kGrow)), o.mul(dying, kDying)), o.k(0)));
}

/**
 * The place WIRED as the march wires it (`cloudMarch.ts`' `cutPlaceNodes` calls this over its nodes), from the vectors it reads, by
 * lane: the layer's stack vector `s0` (base, top, density, edge), the map's third slice for a low layer `g3` (the local cover, the
 * rank, the wetness, the tower's soft spot: `cloudMap.ts`' `slicesInto` and the card's store), the types' curve blended by the map's
 * weights `cur` (from, to, his type value: `RECIPE_U.rc`), the cut's dials `U`, and beside them the map's base at the place, the
 * types' reach, how cellular and how dense they are; the calibrated cut's row read a pair at a time (`pairAt`). `rims` takes the
 * allowance only where "Heaps draw the edge" stands over nought (`rims(h, heaps, plain)`: the card's branch on the dial, so at
 * nought nothing of the heaps' rims is worked; over numbers the same choice). One composition for the card and the tests, which hand
 * it the very vectors the game's writers write (with numbers) and hold it to the composition by name (`recipeAt`'s); `keep` names a
 * value on the card (a variable) and is the value itself over numbers. Into `out`.
 */
export function recipePlaceWiredOf<N>(
  o: ShapeOps<N>,
  keep: (name: string, v: N) => N,
  s0: Lanes<N>,
  g3: Lanes<N>,
  cur: Lanes<N>,
  heapBase: N,
  reach: N,
  cells: N,
  typeDensity: N,
  rise: N,
  U: RecipeLanes<N>,
  rims: (h: N, heaps: () => N, plain: N) => N,
  floorOf: (v: N) => N,
  pairAt: (i: N) => readonly [N, N],
  out: RecipePlace<N>,
  storm?: StormCore<N>,
): RecipePlace<N> {
  // Step 3's part 1: in a storm layer the stack's top is the storm's (the world's ceiling: every gate and walk of the layer takes it as
  // it stands), and the deck's own top, every column's measure, is that less the layer's rise (`cloudStorm.ts`' `STORM_LAYERS`, exact:
  // the writer keeps the difference a float the card subtracts back to the bit); in every other layer the rise is nought and the top
  // the deck's own to the bit.
  const col = recipeColumnOf(o, s0.x, o.sub(s0.y, rise), heapBase, reach, g3.w, U.rm.w, U.rh.y, U.rv.w, PLACE_COL as unknown as RecipeColumn<N>);
  // Part 1's rule: a cumulonimbus weight's column to the ceiling (`recipeStormColumnOf`: the place's cumulonimbus weight, `cur.w`, times
  // the rise; both nought outside a storm layer and with Storms off, and the weight nought under part 3's stand-in, whose curve vector's
  // mark is towering's: its column comes through a storm's core alone, `recipeStormAdjustOf`).
  col.height = recipeStormColumnOf(o, col.height, cur.w, rise);
  out.base = keep('Base', col.base);
  out.height = keep('Height', col.height);
  recipeCoverWiredOf(o, keep, s0, g3, cells, U, rims, floorOf, pairAt, out);
  out.gs = keep('Gs', cur.x);
  out.ge = keep('Ge', cur.y);
  out.typeV = keep('TypeV', recipeAnvilTypeOf(o, cur.z, recipeCeilingOf(o, col, s0.y, U.rk.y)));
  out.density = keep('Dens', typeDensity);
  // Step 3's part 3: over numbers (the twins' and the tests' form), a storm handed whose core weight is over nought moves the place as
  // the card's storm branch does (`recipeStormAdjustOf`, only where a storm layer's tap finds k over nought); at nought nothing moves.
  if (storm && ((storm.k as unknown as number) > 0 || ((storm.kb as unknown as number | undefined) ?? 0) > 0)) {
    const a = recipeStormAdjustOf(o, out, cur, cells, s0, U, storm, STORM_ADJ as unknown as StormAdjust<N>);
    out.height = a.height;
    out.gs = a.gs;
    out.ge = a.ge;
    out.typeV = a.typeV;
    out.density = a.density;
    out.cells = a.cells;
  } else if (storm) out.cells = cells;
  return out;
}

/** What a storm's core makes of a place (`recipeStormAdjustOf`'s answer). */
export interface StormAdjust<N> {
  height: N;
  gs: N;
  ge: N;
  typeV: N;
  density: N;
  cells: N;
}
const STORM_ADJ: StormAdjust<unknown> = { height: 1, gs: 0, ge: 1, typeV: 0, density: 1, cells: 1 };

/**
 * Step 3's part 3 (the storm's core; the brief `storm-life.md`'s part 3): a place as `recipePlaceWiredOf` wired it (its own: with Storms
 * on a cumulonimbus weight is drawn by the stand-in, towering's numbers, its own column towering's thickness over the deck's tallest), moved
 * by a storm's core weight k: the column from the place's own to the storm's (the place's base to the storm's top, the layer's storm top
 * less how far under it the top stands now: `kd`, k times that, premultiplied); every number worked from the type weights from the
 * place's own toward cumulonimbus's own, each a (1 - k) + b k (`coreMixOf`), so at a mature core they are cumulonimbus's to the bit; the
 * anvil gated on the storm's column. (The allowance, the larger of the place's own and "Storm core fill" times k, is the map's: its rings
 * write it into the cut's cover they lay, `cloudStormSlice.ts`' `stormLeastKept`, so the view samples and every light step read it in
 * the cover they read already, the light steps' code untouched.) The card calls this only in a storm layer where its slice's tap finds
 * k over nought (a branch), so every other place is the build before's numbers; the twins and the tests call it so too. `place` the
 * place's own (its base and height), `cur` the types' curve as the map's weights blend it (its z his type value before the anvil's
 * gate). Into `out`.
 */
export function recipeStormAdjustOf<N>(o: ShapeOps<N>, place: RecipePlace<N>, cur: Lanes<N>, cells: N, s0: Lanes<N>, U: RecipeLanes<N>, storm: StormCore<N>, out: StormAdjust<N>): StormAdjust<N> {
  const k0 = storm.k;
  const col = STORM_COL as unknown as RecipeColumn<N>;
  col.base = place.base;
  col.height = o.max(o.sub(o.add(o.mul(place.height, o.sub(o.k(1), k0)), o.mul(o.sub(s0.y, place.base), k0)), storm.kd), o.k(1));
  // His notes of 4 December: the broad base, its column from the place's own toward the base's by kb (as the core's by k), the taller of the
  // two standing; and the type numbers toward cumulonimbus's by the larger weight. Where kb is nought (or not handed) the base's column is
  // nought and the weight k: part 4's numbers to the bit.
  let k = k0;
  if (storm.kb !== undefined && storm.kbd !== undefined) {
    const kb = storm.kb;
    const hb = o.sub(o.add(o.mul(place.height, o.sub(o.k(1), kb)), o.mul(o.sub(s0.y, place.base), kb)), storm.kbd);
    col.height = o.max(col.height, o.mul(hb, o.clamp01(o.mul(kb, o.k(1e20)))));
    k = o.max(k0, kb);
  }
  out.height = col.height;
  out.gs = coreMixOf(o, cur.x, storm.gs, k);
  out.ge = coreMixOf(o, cur.y, storm.ge, k);
  out.typeV = recipeAnvilTypeOf(o, coreMixOf(o, cur.z, storm.typeV, k), recipeCeilingOf(o, col, s0.y, U.rk.y));
  out.density = coreMixOf(o, place.density, storm.density, k);
  out.cells = coreMixOf(o, cells, storm.cells, k);
  return out;
}
const STORM_COL: RecipeColumn<unknown> = { base: 0, height: 1, alt: 0, below: 1 };
const PLACE_COL: RecipeColumn<unknown> = { base: 0, height: 1, alt: 0, below: 1 };

/**
 * The place's cover as the cut takes it, WIRED (`recipePlaceWiredOf`'s, and each light step's own, `cloudMarch.ts`): from the map's
 * third slice `g3` the allowance (the local cover itself at "Heaps draw the edge" nought, `rims` the card's branch on the dial), the
 * calibrated cut for it and the wetness, into `out`'s `x`, `W` and `wet`. The role swap's fixer: the calibrated cut is steep near a
 * whole cover (a thousandth of cover moves it about a hundredth: His sky's), so a light step reads these at its own place, while the
 * column, the types and the base, fields of several to tens of km, are the lit sample's.
 */
export function recipeCoverWiredOf<N>(
  o: ShapeOps<N>,
  keep: (name: string, v: N) => N,
  s0: Lanes<N>,
  g3: Lanes<N>,
  cells: N,
  U: RecipeLanes<N>,
  rims: (h: N, heaps: () => N, plain: N) => N,
  floorOf: (v: N) => N,
  pairAt: (i: N) => readonly [N, N],
  out: { x: N; W: N; wet: N },
): { x: N; W: N; wet: N } {
  // (Step 3's part 3: in a storm's core the map's cover `g3.x` is the larger of its own and "Storm core fill" times the core weight.)
  out.x = keep('X', rims(U.rh.x, () => recipeAllowanceOf(o, g3.x, g3.y, recipeBandOf(o, g3.x, cells, U.rm.x, o.add(U.rm.y, o.mul(U.rm.z, s0.w))), U.rh.x), g3.x));
  out.W = keep('Cut', recipeCutOf(o, out.x, floorOf, pairAt));
  out.wet = g3.z;
  return out;
}

/** What the card's wiring of the cut works at a point of a place's column before any noise is read (`recipeCutWiredOf`). */
export interface RecipeWired<N> {
  col: RecipeColumn<N>;
  frame: RecipeFrame<N>;
  /** Step 3's part 5: the anvil at the point where the storm lanes were handed (`recipeAnvilOf`'s answer, written into this record). */
  anvil?: RecipeAnvil<N>;
}

export function newRecipeWired(): RecipeWired<number> {
  return { col: newRecipeColumn(), frame: newRecipeFrame(), anvil: { A: 0, h: 0, lidTop: 0, under: 0 } };
}

/**
 * The cut at a point of world height `y` in a place's column, WIRED as the march wires it (the view-ray sample's own density and its
 * light steps alike, `cloudMarch.ts`' `cutCloudNodes`): the point's share of the column, then his threshold, erosions and our anvil
 * against it (`recipeCutFrameOf`), from the place (`recipePlaceWiredOf`'s, or the two vectors it was handed in) and the cut's dials
 * `U`. `hero` a hero storm at the point (`cloudHero.ts`), worked by the caller at the point's own place, in its storm layer alone; with none
 * handed, or its H nought, every number is the cut's without it, to the bit. Into `out`.
 */
export function recipeCutWiredOf<N>(o: ShapeOps<N>, keep: (name: string, v: N) => N, y: N, place: RecipePlace<N>, U: RecipeLanes<N>, out: RecipeWired<N>, hero?: HeroCut<N>): RecipeWired<N> {
  const col = out.col;
  col.base = place.base;
  col.height = place.height;
  // Step 3's part 5: where the storm lanes and an egg are handed, the anvil's share at the point (`recipeAnvilOf`), and inside its band the
  // point measured against the storm's column (the place's base to the lid) blended with its own by that share, a (1 - A) + b A: at A
  // nought the place's own column to the bit. Part 6: its own Carving and Wispy edges in place of the tower's by the same share.
  let eL = U.re.x;
  let eH = U.re.y;
  let an: RecipeAnvil<N> | null = null;
  let storm: StormMix<N> | null = null;
  if (U.ra && U.rb && place.egg !== undefined) {
    an = recipeAnvilOf(o, y, place.base, place.height, place.egg, U.ra, U.rb, (out.anvil ?? (ANVIL_AT as unknown as RecipeAnvil<N>)) as RecipeAnvil<N>);
    an.A = keep('AnvA', an.A);
    // The anvil's threshold, mixed from one toward the calibrated cut of "Anvil fill" by its share.
    storm = { by: an.A, lid: an.lidTop, low: U.rb.z, high: U.rb.w, threshold: o.add(o.sub(o.k(1), an.A), o.mul(U.rb.y, an.A)) };
  }
  // A hero storm comes in the same way by its own share, H: the column from the base to its lid, its own Carving and Wispy edges, its own threshold.
  if (hero) storm = stormMixOf(o, keep, storm, hero);
  if (storm !== null) {
    col.height = keep(hero ? 'HeroC' : 'AnvH', coreMixOf(o, place.height, o.sub(storm.lid, place.base), storm.by));
    // (a + (b - a) A, so a skin dial at the tower's own number is the tower's to the bit at any share.)
    eL = o.add(eL, o.mul(o.sub(storm.low, eL), storm.by));
    eH = o.add(eH, o.mul(o.sub(storm.high, eH), storm.by));
  }
  recipeColumnAt(o, y, col);
  col.alt = keep('Alt', col.alt);
  col.below = keep('Below', col.below);
  const look: RecipeLook<N> = { erodeLow: eL, erodeHigh: eH, flatBase: U.rh.z, anvil: U.rk.x, anvilDepth: U.rk.y, wetFirms: U.rk.w };
  recipeCutFrameOf(o, col, place.W, place.gs, place.ge, place.typeV, place.wet, look, out.frame);
  const f = out.frame;
  // The point's threshold is the lower of the tower's and the storm's (more cover is still more cloud: the tower's falls with the cover, the storm's stands); at a
  // share of nought the storm's is one, and the tower's (never over one) stands to the bit.
  if (storm !== null) f.threshold = o.min(f.threshold, storm.threshold);
  if (an !== null) {
    // The lean: the anvil's share times the band's height squared (today's lean is nought with Storms on: no type value passes towering's,
    // `cloudRecipeGpu.ts`' storm block), the anvil's weight its share.
    f.lean = o.add(f.lean, o.mul(an.A, o.mul(an.h, an.h)));
    f.anvilW = o.max(f.anvilW, an.A);
  }
  return out;
}

/** What a storm mixes into the cut at a point: how much of it, and toward what: the lid its column runs to (world y), its Carving and Wispy edges; and the threshold it asks for. */
interface StormMix<N> {
  by: N;
  lid: N;
  low: N;
  high: N;
  threshold: N;
}
/**
 * A hero storm's mix, and with it our own storm anvil's (`own`, null where none is worked), so the cut mixes once for the two and comes out as with the hero's numbers
 * mixed in over ours: with shares A and H what is left of the tower is (1 - A)(1 - H), of our anvil A (1 - H), and the hero has H. So where both stand whole the
 * hero's numbers do, and no line runs where they meet. The threshold is the lower of the two, never a mean of them: where one storm's anvil reaches into another's the
 * fuller stands, and no sky opens between them. With either share nought it is the other's alone, to the bit.
 */
function stormMixOf<N>(o: ShapeOps<N>, keep: (name: string, v: N) => N, own: StormMix<N> | null, hero: HeroCut<N>): StormMix<N> {
  const asks = heroThresholdOf(o, hero);
  if (own === null) return { by: hero.H, lid: hero.lid, low: hero.carve, high: hero.wispy, threshold: asks };
  const by = keep('StormBy', o.add(own.by, o.mul(o.sub(o.k(1), own.by), hero.H)));
  const its = keep('StormIts', o.div(hero.H, o.max(by, o.k(1e-20))));
  const of = (a: N, b: N): N => coreMixOf(o, a, b, its);
  return { by, lid: of(own.lid, hero.lid), low: of(own.low, hero.carve), high: of(own.high, hero.wispy), threshold: o.min(own.threshold, asks) };
}

/**
 * The cut's density at a point WIRED as the march wires it, from the cloud's own value `val` (after the detail where it is read),
 * its value after the low erosions `l3`, the column, the place (its types' density and its wetness) and the cut's dials `U`: his
 * rise against the column, "Solidity", and the core's weight (`recipeCoreOf`: the types' density and the wetness by the depth
 * inside the cloud). The march multiplies it by our sigma, the layer's density and the reach's fade.
 */
export function recipeDensityWiredOf<N>(o: ShapeOps<N>, val: N, l3: N, col: RecipeColumn<N>, place: RecipePlace<N>, U: RecipeLanes<N>): N {
  return o.mul(o.mul(o.mul(val, recipeRiseOf(o, col, U.rh.w)), U.re.z), recipeCoreOf(o, l3, place.density, U.rk.z, place.wet));
}

// ------------------------------------------------------------------------------------------------ the whole cloud over numbers

/** Everything the whole cloud reads at a point (the tests' and the twins' form of what the march reads in turn). */
export interface RecipeIn {
  /** The point's world height, the layer's base and top, the map's base at the place, the types' reach, the tower's soft spot. */
  y: number;
  layerBase: number;
  layerTop: number;
  heapBase: number;
  reach: number;
  tower: number;
  /** The map's numbers at the place: the local cover, the rank, the band, the wetness. */
  cover: number;
  rank: number;
  band: number;
  wet: number;
  /** The types' curve and his type value, blended by their weights here. */
  gs: number;
  ge: number;
  typeV: number;
  /** The shape's four channels and the detail's three as read (null: no detail). */
  shape: readonly number[];
  detail: readonly number[] | null;
}

/** The dials the whole cloud reads beside the cut's look (numbers), and the map's tower factor (`towerGain`, the map's dial). */
export interface RecipeNumbers extends RecipeLook<number> {
  heapsDraw: number;
  towersRaise: number;
  baseFromMap: number;
  towerGain: number;
  denseFrom: number;
}

const COL_AT = newRecipeColumn();
const CUT_PAIR: [number, number] = [0, 0];

/**
 * The whole cloud at a point over numbers, in the march's order: the allowance (the local cover itself where "Heaps draw the edge"
 * is nought), the calibrated cut from `cutRow` (a row of `RECIPE_CUT_N`, `recipeCutRowInto`), the column, the frame, the low cloud,
 * the detail (where it is handed and the low cloud stands), and the density rising with height. Answers the value the march's
 * extinction takes (0 to 1); `out` the frame, `low` the low cloud. (The shape and the detail are handed as read: where our anvil
 * leans or our warp moves the read, the caller reads them there.) The composition by name, which the tests hold the card's wiring
 * to (`recipePlaceWiredOf`, `recipeCutWiredOf`); "Solidity" and the core's weight (`recipeCoreOf` of `low.l3`: the types' density
 * and our wetness) are the march's factors, after this.
 */
export function recipeAt(s: RecipeIn, d: RecipeNumbers, cutRow: Float64Array, out: RecipeFrame<number>, low: RecipeLow<number>): number {
  const o = SHAPE_NUM;
  const x = d.heapsDraw > 0 ? recipeAllowanceOf(o, s.cover, s.rank, s.band, d.heapsDraw) : s.cover;
  const W = recipeCutOf(o, x, Math.floor, (i) => {
    CUT_PAIR[0] = cutRow[i];
    CUT_PAIR[1] = cutRow[i + 1];
    return CUT_PAIR;
  });
  const col = recipeColumnOf(o, s.layerBase, s.layerTop, s.heapBase, s.reach, s.tower, d.baseFromMap, d.towersRaise, d.towerGain, COL_AT);
  const typeV = recipeAnvilTypeOf(o, s.typeV, recipeCeilingOf(o, col, s.layerTop, d.anvilDepth));
  recipeColumnAt(o, s.y, col);
  recipeCutFrameOf(o, col, W, s.gs, s.ge, typeV, s.wet, d, out);
  recipeLowOf(o, s.shape[0], s.shape[1], s.shape[2], s.shape[3], out.threshold, out.eLow, low);
  const v = s.detail && low.l3 > 0 ? recipeDetailOf(o, low.l3, s.detail[0], s.detail[1], s.detail[2], col.alt, out.eHigh) : low.l3;
  return v * recipeRiseOf(o, col, d.denseFrom);
}

/**
 * The dials as the whole cloud reads them (numbers); `towerGain` the map's (`CLOUD_MAP_TUNE.towerGain`, handed in: this module reads
 * no map). Step 2's part A: the column's metres at the clouds' one scale, as the card's lanes hold them (`writeRecipeFrame`).
 */
export function recipeNumbers(towerGain: number, out?: RecipeNumbers): RecipeNumbers {
  const T = RECIPE_TUNE;
  const sc = CLOUD_SCALE[0];
  const o = out ?? { erodeLow: 0, erodeHigh: 0, flatBase: 0, anvil: 0, anvilDepth: 0, wetFirms: 0, heapsDraw: 0, towersRaise: 0, baseFromMap: 0, towerGain: 0, denseFrom: 0 };
  o.erodeLow = T.erodeLow;
  o.erodeHigh = T.erodeHigh;
  o.flatBase = sc * T.flatBase;
  // (The older anvil's: cumulonimbus's sheet's.)
  o.anvil = baseOf(SHEET_STORM, SK.anvil);
  o.anvilDepth = sc * baseOf(SHEET_STORM, SK.anvilDepth);
  o.wetFirms = T.wetFirms;
  o.heapsDraw = T.heapsDraw;
  o.towersRaise = T.towersRaise;
  o.baseFromMap = T.baseFromMap;
  o.towerGain = towerGain;
  o.denseFrom = sc * T.denseFrom;
  return o;
}

// ------------------------------------------------------------------------------------------------ the types

/**
 * His type value for each of our types (the anvil's weight reads it, blended by the map's weights at a place): the sheets and low
 * rolls 0, cumulus 0.5, towering cumulus 0.75, cumulonimbus 1, the alto and cirro types 0. In `CLOUD_TYPES` order.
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

/** The same in `CLOUD_TYPES` order (each type's height curve beside it is its sheet's, `cloudSheets.ts`' `SHEET_OF_TYPE`: `writeRecipeFrame`). */
export const TYPE_VALUE_BY_INDEX = new Float64Array(CLOUD_TYPES.map((t) => RECIPE_TYPE_VALUE[t]));

// ------------------------------------------------------------------------------------------------ the shape's read at a place

/**
 * Where layer `l` reads the shape volume for a world place (`x`, `y`, `z`), as the card does (the frame's offsets plus the sample's
 * own part: step 2's part B's per-layer tiles, the drift and the rise over the layer's base tile, the lean by the height over the
 * layer's base, the stretch along the layer's axis), each a fraction of the tile, into `out` (u, v, w). The sheets' per-layer numbers
 * as the last step left them (`stepSheets`). The console's and the tests' (the rain's gate writes the same in line on its frame path).
 */
export function recipeShapeAtInto(stack: Float32Array, drift: Float64Array | null, seconds: number, l: number, x: number, y: number, z: number, out: Float64Array): void {
  const T = RECIPE_TUNE;
  const L = SHEET_LAYER;
  const lo = l * LAYER_FLOATS;
  const V = CLOUD_LAYER_VEC4 * 4;
  const sc = CLOUD_SCALE[0];
  const g0 = (1 - sc) * CLOUD_SCALE[1];
  const stC = Math.max(L[lo], 1);
  const st = stC * sc;
  const rS = stC / Math.max(L[lo + 4], 1);
  const slide = T.slide + T.shapeSlide;
  const dx = (drift !== null ? drift[l * 4] : stack[l * V + 12]) * slide;
  const dz = (drift !== null ? drift[l * 4 + 1] : stack[l * V + 13]) * slide;
  const f = L[lo + 13];
  const f0 = L[lo + 18];
  const ax = L[lo + 14];
  const az = L[lo + 15];
  const lean = L[lo + 12] * (y - stack[l * V]);
  const xl = x - L[lo + 16] * lean;
  const zl = z - L[lo + 17] * lean;
  const pp = ax * xl + az * zl;
  const pd = ax * dx + az * dz;
  const u = (xl - ax * f * pp - (dx - ax * f0 * pd) * rS) / st;
  const v = (y - g0 - sc * ((L[lo + 7] + T.shapeRise) * seconds) * rS) / st;
  const w = (zl - az * f * pp - (dz - az * f0 * pd) * rS) / st;
  out[0] = u - Math.floor(u);
  out[1] = v - Math.floor(v);
  out[2] = w - Math.floor(w);
}

// ------------------------------------------------------------------------------------------------ the frame's numbers

/** What the frame's writer reads of the march's feed (`CLOUD_FEED` is one). */
export interface RecipeFeed {
  stack: Float32Array | null;
  count: number;
  drift: Float64Array | null;
  seconds: number;
  /** Step 2's part B: the layers' records (each layer's sheets are blended by its mix); absent, every layer reads the shared start. */
  layers?: readonly import('./cloudSheets.ts').SheetLayer[];
}

/**
 * The frame's numbers' layout (`recipeFrameInto`'s `out`): per layer `RECIPE_LAYER_FLOATS` numbers, the shape's offsets (x, up,
 * z), the curl's x, the detail's offsets (x, up, z), the curl's z, then ours: the warp's offsets (x, z: its own read of the curl
 * at its own tile) and the anvil's lean along the layer's downwind at the top (`anvilLean`'s metres over the shape's tile, x and
 * z, and over the detail's, x and z: bounded moves, never wrapped offsets). Every offset a share of its own tile, worked in doubles
 * and wrapped at that tile (the wrap rule: a read at any other scale gets its own offset, or it jumps when the drift wraps).
 */
export const RECIPE_LAYER_FLOATS = 14;
/** Where each layer's numbers stand in its `RECIPE_LAYER_FLOATS` (the tests' and the uniforms' reading of the layout). */
export const RECIPE_SLOT = { shape: 0, curlX: 3, detail: 4, curlZ: 7, warp: 8, lean: 10 } as const;
export const RECIPE_FRAME_FLOATS = CLOUD_LAYER_MAX * RECIPE_LAYER_FLOATS;

/**
 * The frame's numbers into `out` (`RECIPE_FRAME_FLOATS`): each layer's offsets from the camera less its own drift times `slide`
 * (the curl's also less its `curlSlide`; ours: the shape's and the detail's each less their own `shapeSlide` and `detailSlide` on
 * top), the vertical less the rise (`rise` m/s by the shared seconds; ours: the shape's and the detail's own `shapeRise` and
 * `detailRise` on top), each wrapped at its own tile; ours, the warp's offsets (the camera less the drift times `warpSlide`, over
 * `warpTile`, wrapped there) and the anvil's lean (`anvilLean` along the layer's wind now, or its drift's heading where the wind is
 * calm, over each tile). Fields read, written in place, nothing handed across a call: allocates nothing.
 */
export function recipeFrameInto(feed: RecipeFeed, cam: { readonly x: number; readonly y: number; readonly z: number }, out: Float64Array): void {
  const stack = feed.stack;
  if (stack === null) return;
  const T = RECIPE_TUNE;
  // Step 2's part B: each layer's sheets blended (`cloudSheets.ts`: the types' values by the situations' strengths now, each layer's
  // tiles, rise, stretch and lean), so a reader with no run (the tests) reads the shared start, today's numbers.
  stepSheets(feed);
  const camX = cam.x;
  const camY = cam.y;
  const camZ = cam.z;
  // Step 2's part A: the door (`cloudScale.ts`). Each tile in the world is the clouds' one scale times his (the drift the feed hands
  // is the world's already, at the scale), and the vertical is read about the clouds' ground with the rise at the scale, so a world
  // place at scale s reads his noise where the cloud-space place reads it at 1: (y - (1 - s) g - s rise t) over (s tile). At 1 every
  // number is the one it was, to the bit.
  const sc = CLOUD_SCALE[0];
  const g0 = (1 - sc) * CLOUD_SCALE[1];
  const wt = Math.max(T.warpTile, 1) * sc;
  const sSlide = T.slide + T.shapeSlide;
  const dSlide = T.slide + T.detailSlide;
  const V = CLOUD_LAYER_VEC4 * 4;
  const drift = feed.drift;
  const L = SHEET_LAYER;
  // The anvil's reach downwind: cumulonimbus's sheet's (only a type past towering carries an anvil).
  const anvilLean = SHEET_VALUE[SHEET_STORM * SHEET_KEY_COUNT + SK.anvilLean];
  for (let i = 0; i < CLOUD_LAYER_MAX; i++) {
    // Step 2's part B: the layer's own tiles now (its sheets', eased; cloud space) and at its base sheets (the reference): the drift
    // and the rise are read over the reference tile times the ratio (a share exactly one while the size stands at its base), so a size
    // a situation changes over time scales the read about the world's middle and never sweeps it under the drift, which is some
    // 10^8 m (the ratio's side effects: a changed size rides the wind by the ratio, a tenth smaller a tenth slower, and while it
    // changes the clouds away from the world's middle move sideways, so a size follows only the slow strengths: `cloudSheets.ts`).
    // The stretch likewise: the camera's place turned onto the layer's axis and its along-axis taken in by f now, the drift by f at
    // the base; a stretch is a sheet's base alone (no situation may move it), so the two are one and the clouds ride the wind.
    // (Every clamp by `Math.max` and `Math.min`, no local begun at a whole number: either boxes a fraction written after it.)
    const lo = i * LAYER_FLOATS;
    const stC = Math.max(L[lo], 1);
    const dtC = Math.max(L[lo + 1], 1);
    const ctC = Math.max(L[lo + 2], 1);
    const st = stC * sc;
    const dt = dtC * sc;
    const ct = ctC * sc;
    const rS = stC / Math.max(L[lo + 4], 1);
    const rD = dtC / Math.max(L[lo + 5], 1);
    const rC = ctC / Math.max(L[lo + 6], 1);
    const upS = camY - g0 - sc * ((L[lo + 7] + T.shapeRise) * feed.seconds) * rS;
    const upD = camY - g0 - sc * ((L[lo + 7] + T.detailRise) * feed.seconds) * rD;
    const f = L[lo + 13];
    const f0 = L[lo + 18];
    const ax = L[lo + 14];
    const az = L[lo + 15];
    // The full drift where the map's maker hands it (every slot, read or not); the contract's wrapped one otherwise.
    const dx = drift !== null ? drift[i * 4] : stack[i * V + 12];
    const dz = drift !== null ? drift[i * 4 + 1] : stack[i * V + 13];
    const pc = ax * camX + az * camZ;
    const mx = camX - ax * f * pc;
    const mz = camZ - az * f * pc;
    const sdx = sSlide * dx;
    const sdz = sSlide * dz;
    const pd = ax * sdx + az * sdz;
    const sx = mx - (sdx - ax * f0 * pd) * rS;
    const sz = mz - (sdz - az * f0 * pd) * rS;
    const ex = camX - dSlide * dx * rD;
    const ez = camZ - dSlide * dz * rD;
    const cx = camX - T.slide * dx * rC - T.curlSlide * dx * rC;
    const cz = camZ - T.slide * dz * rC - T.curlSlide * dz * rC;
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
    out[o + 8] = w0 - Math.floor(w0);
    out[o + 9] = w1 - Math.floor(w1);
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
    const hk = anvilLean / Math.max(Math.sqrt(hx * hx + hz * hz), 1e-9);
    // (Over his own tiles: a lean is a share of a tile, the same at every scale. Step 2's part B: the layer's own tiles, and in the
    // shape's read the stretch's along-axis taken in as the read is, nought at no stretch.)
    const lx = hx * hk;
    const lz = hz * hk;
    const lp = ax * lx + az * lz;
    out[o + 10] = (lx - ax * f * lp) / stC;
    out[o + 11] = (lz - az * f * lp) / stC;
    out[o + 12] = lx / dtC;
    out[o + 13] = lz / dtC;
  }
}
