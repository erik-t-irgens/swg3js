// The high ice cloud as one flat sheet: cirrus is a few hundred metres of thin falling ice at eight to ten kilometres, so a ray that
// meets it is worked once where it crosses the layer's own height, never walked through. Seven pictures of ice depth seen from straight
// above (`SHEET_SHAPES`, packed by `tools/clouds/packHigh.mjs` into `public/clouds/high/`, each 163,840 m of sky that joins itself on
// every side) are the shapes; the clouds' own weather map says how much of the sky they fill.
//
//   - **where**: `sheetHitOf` meets a ray with a shell round the planet at the layer's height, from under it and from over it, in a
//     form single precision holds at a planet's size;
//   - **what**: `sheetPlanOf`, the FULLNESS LINE. The cover round the place alone says which shapes stand there and how strongly each is read,
//     in the order real high cloud thickens before weather: single wisps and straight fibres, hooks, dense knots, then the gaps between
//     them filling with packed wisps, then an unbroken veil (cirrus, then cirrostratus, before the altostratus and the rain: the
//     sequence in our study, `cirrus-study.md` 2.2 and 3.6 of the owner's design folder, from the National Weather Service's cloud
//     charts and the University of Washington's notes). Each picture is read at the strength that makes it cover the share of sky the
//     map asks for, so whatever mixture of shapes stands in a place, the weather's cover is the sheet's;
//   - **the light**: `sheetLightOf`, the sun's or the moon's light summed over the sheet's own depth, scattered by ice (`ICE`: a sharp
//     forward lobe, a broad one and an even one); its bounced light by what the sheet takes out of the beam, so thin ice has next to
//     none; and the sky's by `skyLightOf`. Never the clouds' octaves: they are for cloud a hundred times deeper.
//
// Written over operations (`SheetOps`, as `cloudLight.ts` and `cloudJump.ts` are), so the card's graph and the node tests are these
// functions themselves. No randomness and no history: a frame's sheet is worked from that frame alone, so nothing can smear or crawl.
// Every length here is a length of the clouds, the one scale (`CLOUD_SCALE`) folded in on the CPU by `writeSheetFrame` and by the
// caller's layer height. The haze in front is the caller's, taken as the clouds take it (`airTerms`). Pure: no three here.
//
// The wisps, the knots and the veil are baked from "Sky" by Wolf (the credit stands beside the pictures); the fibres, the hooks and the
// ripples are drawn by our own scripts.

import { CLOUD_AIR_RADIUS_KM, hgOf, LIGHT_NUM, skyLightOf, type LightOps } from './cloudLight.ts';
import { JUMP_NUM, type JumpOps } from './cloudJump.ts';
import { CLOUD_SCALE } from './cloudScale.ts';

/** The operations the sheet is written over: the light's and the march's skip's (over nodes: `{ ...JUMP_NODE, ...LIGHT_NODE }`). */
export type SheetOps<N> = JumpOps<N> & LightOps<N>;

/** Over plain numbers (the node tests' and the desk's). */
export const SHEET_NUM: SheetOps<number> = { ...JUMP_NUM, ...LIGHT_NUM };

// ---------------------------------------------------------------- the pictures

/** The pictures, in the packed file's order. The first five are the shapes a place can hold, in the line's order; the last two fill the sky. */
export const SHEET_SHAPES = ['plain', 'fibres', 'hooks', 'knots', 'ripples', 'packed', 'veil'] as const;
export const SHEET_COUNT = SHEET_SHAPES.length;
/** How many of them are shapes a place can hold (the rest fill the sky). */
export const SHEET_CORES = 5;
const PACKED = 5;
const VEIL = 6;

/** The sky one picture covers, metres each way, before the scale and the size slider. */
export const SHEET_TILE = 163840;

/**
 * Each picture's largest ice depth: a picture stores the square root of its depth over this, so each uses the whole of its range (the
 * veil's deepest is a thirteenth of the knots'). `sheetDepthOfStored` is the way back. The packing tool writes the same numbers into
 * the file's head, and the test holds the two together.
 */
export const SHEET_PEAK: readonly number[] = [0.77, 1.25, 1.9, 2, 0.7, 1.26, 0.15];

/** A picture's ice depth (an optical depth straight down) from what is stored: its square times its peak. */
export function sheetDepthOfStored<N>(o: SheetOps<N>, stored: N, peak: N): N {
  return o.mul(o.mul(stored, stored), peak);
}

/** The ice depth over which a place counts as covered: what the eye first finds as cloud against a clear sky, and the cover test's line. */
export const SHEET_SEEN = 0.02;

/**
 * Each picture's own strength by the cover asked of it: log2 of the strength is a + b ln(c + 0.01) + d c + e c² + f c³, fitted to the
 * share of the packed picture deeper than `SHEET_SEEN` at each strength (within a sixteenth of the cover asked for from a two hundred and
 * fiftieth of the sky up, but for the knots, the ripples and the packed wisps under a fiftieth of it). Not looks: what makes a picture
 * cover a share of the sky, so a picture made again is fitted again. The veil has none (it covers everything at any strength).
 */
const GAIN: readonly (readonly number[])[] = [
  [14.1872, 4.0666, -94.1786, 1013.0567, -4202.8083],
  [3.3217, 1.9398, -7.2471, 78.2006, -128.3802],
  [-0.4279, 1.3201, 5.7931, 20.8888, -10.31],
  [-4.4709, 0.4869, 13.8637, -18.9336, 41.6416],
  [-9.6002, -1.083, 93.5996, -557.1213, 1692.1369],
  [-5.7253, 0.0809, 11.3122, -17.761, 16.8633],
];

/**
 * The most cover each picture is asked for: what it covers as it was made (0.05, 0.15, 0.23, 0.39, 0.16 and 0.77) or a little over,
 * past which its strength would only thicken its thin edges into slabs (the ripples have no thin edges to spare: over 0.16 the gaps
 * between their grains close). What the shapes leave, the packed wisps between them take.
 */
export const SHEET_MOST: readonly number[] = [0.08, 0.18, 0.3, 0.42, 0.16, 0.88];

/** The strength at which picture `k` covers the share `c` of the sky. */
export function sheetGainOf<N>(o: SheetOps<N>, k: number, c: N): N {
  const g = GAIN[k];
  const poly = o.add(o.k(g[0]), o.mul(c, o.add(o.k(g[2]), o.mul(c, o.add(o.k(g[3]), o.mul(c, o.k(g[4])))))));
  // The natural logarithm by the base-two one the operations have.
  const ln = o.mul(o.log2(o.add(c, o.k(0.01))), o.k(Math.LN2 * g[1]));
  return o.exp2(o.add(poly, ln));
}

// ---------------------------------------------------------------- the sliders

/**
 * The sheet's look, every number a slider's start with its reason. The eye's to move: none is measured into place.
 */
export const SHEET_LOOK = {
  /**
   * How deep the ice is, a factor on every shape and on the veil. At 1, over a sky a quarter to a half covered, half of the ice is under
   * 0.08 deep, the thickest tenth of it over 0.4 to 0.5, and its hearts run up to `deepest`; real cirrus is measured from 0.03 to 3.
   */
  thickness: 1,
  /**
   * The most the ice of the shapes comes to, however strongly they are read (`sheetIceOf`). At 1 a thick tail hides two thirds of the sky
   * behind it and is white through; from 2 a low sun lights only its thin edges, and it stands there as a grey patch with a bright outline.
   * (With the sun under five degrees a little of that is left at 1, and none at 0.5, where the tails are paler by day.)
   */
  deepest: 1,
  /** How large the shapes are, a factor on the pictures' 164 km of sky (1 as made: a wisp 10 to 60 km long, as real ones are). */
  size: 1,
  /**
   * How often each shape comes, against the others': only how they stand to each other counts, and one of them alone over nought is that shape
   * everywhere. The fibres and the hooks lead, for theirs are the drawn threads real high cloud is made of; the plain wisps are fainter and
   * smoother, and a little less of them leaves the thin skies their fibres.
   */
  oftenPlain: 0.7,
  oftenFibres: 1,
  oftenHooks: 1,
  /**
   * The knots are the fewest: broad slabs, soft all through, that read as blots out of focus among threads, and as wide as the patches
   * themselves, so turned well up, a patch's side can still be seen to end one.
   */
  oftenKnots: 0.05,
  /**
   * Ripples (a mackerel sky) are the rare one in a sky of wisps, now and then a patch. A layer of cirrocumulus is all ripples whatever this
   * says, as far as they reach (`SHEET_MOST`), and packed wisps past that.
   */
  oftenRipples: 0.1,
  /**
   * The full sky's look: 0 packed wisps, 1 an unbroken veil. The owner's word is the veil, "but I'd like to be able to change my mind":
   * nothing else reads which of the two it is.
   */
  fullSky: 1,
  /** The cover from which a place begins to turn to the full sky's look, and by which it is wholly so. */
  fullFrom: 0.5,
  fullTo: 0.92,
  /** The veil's own ice depth. Twice its picture's 0.15, so an overcast of ice reads as cloud; cirrostratus is measured from 0.1 to 3. */
  veilDepth: 0.3,
  /** The ice's light by angle: the share in the sharp lobe round the sun, in the broad forward one and evenly every way. */
  iceSharp: 0.4,
  iceBroad: 0.42,
  iceEven: 0.18,
  /**
   * The light bounced more than once in the ice, a factor on an even share of what the sheet takes out of the beam (`sheetLightOf`): 1.2 is
   * light followed bounce by bounce, 0 none of it.
   */
  bounce: 1.2,
  /** The sky's light on the ice, a factor. */
  skyLight: 1,
  /**
   * How deep the haze is that a ship flies through at the sheet, this many metres under it and over it: inside it part of the ice stands over
   * the eye and the rest under it, so no plane is ever met. 300, since the ice it stands for is itself some hundreds of metres deep: a
   * climbing ship is through in a few seconds.
   */
  passFade: 300,
};
export type SheetLookKey = keyof typeof SHEET_LOOK;

/** Each slider's range. */
export const SHEET_LOOK_RANGE: Readonly<Record<SheetLookKey, readonly [number, number]>> = {
  thickness: [0, 4],
  deepest: [0.5, 6],
  size: [0.25, 4],
  oftenPlain: [0, 4],
  oftenFibres: [0, 4],
  oftenHooks: [0, 4],
  oftenKnots: [0, 4],
  oftenRipples: [0, 4],
  fullSky: [0, 1],
  fullFrom: [0, 1],
  fullTo: [0, 1],
  veilDepth: [0.02, 3],
  iceSharp: [0, 1],
  iceBroad: [0, 1],
  iceEven: [0, 1],
  bounce: [0, 4],
  skyLight: [0, 4],
  passFade: [10, 2000],
};

/** The look as the functions read it: numbers, or a graph's uniforms. */
export type SheetLook<N> = { readonly [K in SheetLookKey]: N };

// ---------------------------------------------------------------- where a ray meets the sheet

/** What `sheetHitOf` finds. */
export interface SheetHit<N> {
  /** 1 where the ray meets the sheet ahead of it, else 0 (the rest is then finite and means nothing). */
  met: N;
  /** Metres along the ray to it. */
  t: N;
  /** The sine of the angle the ray crosses the sheet at (1 straight through it, about 0.05 at the horizon seen from the ground). */
  sinE: N;
}

/** The planet's radius the air is worked on (metres), the sheet's own planet. */
export const SHEET_PLANET = CLOUD_AIR_RADIUS_KM * 1000;
/**
 * The most a slanted look's path through the sheet is lengthened: 20 times, the lower limit of a sheet some hundreds of metres thick on a
 * curved planet (a sheet at 9 km seen from the ground meets the horizon at 19).
 */
export const SHEET_SLANT_MOST = 20;
/**
 * And a sunbeam's: 60 times, the sun a degree over the sheet's own level, or under it. As far as that the beam has the length it has: held at a
 * look's 20 (three degrees), a setting sun would light the ice half as bright again as it does. Nearer the level the sun's own width, half a
 * degree, and the sheet's never being flat to a degree leave no one slope to take.
 */
const BEAM_SLANT_MOST = 60;

/**
 * Where a ray from `h` metres over the ground, its direction's upward part `up`, meets the shell `H` metres over it. From under the
 * sheet the far crossing, from over it the near one; from over it and looking away, or past the planet's edge, none.
 *
 * The planet's middle is 6,360 km down, so the plain root (−b ± √(b² − c)) takes one number of millions of metres from another and
 * single precision leaves tens of metres of the answer; the sheet would then swim by that much from pixel to pixel. Each root is
 * worked here by the form that only ever adds: one crossing is c over the other.
 */
export function sheetHitOf<N>(o: SheetOps<N>, h: N, up: N, H: N, out: SheetHit<N>): SheetHit<N> {
  const R = o.k(SHEET_PLANET);
  const b = o.keep(o.mul(o.add(R, h), up));
  const c = o.keep(o.mul(o.sub(h, H), o.add(o.add(o.k(2 * SHEET_PLANET), h), H)));
  const disc = o.keep(o.sub(o.mul(b, b), c));
  const s = o.keep(o.sqrt(o.max(disc, o.k(0))));
  const m = o.keep(o.max(o.add(o.abs(b), s), o.k(1)));
  const over = o.gt(c, o.k(0));
  const down = o.gt(o.k(0), b);
  // Under the sheet: looking up, |c| / (b + s); looking down (past the ground's edge from a height), |b| + s. Over it, looking down: c / (|b| + s).
  const near = o.div(o.abs(c), m);
  out.t = o.keep(o.pick(o.mul(down, o.sub(o.k(1), over)), near, m));
  out.met = o.sub(o.k(1), o.mul(over, o.sub(o.k(1), o.mul(down, o.gt(disc, o.k(0))))));
  // The ray's slope there: at a crossing b + t is the root itself.
  out.sinE = o.keep(o.max(o.div(s, o.add(R, H)), o.k(1e-3)));
  return out;
}

/** How many times longer than straight down a ray crossing at the sine `sinE` runs through the sheet, `most` at the most (a look's, or a beam's). */
export function sheetSlantOf<N>(o: SheetOps<N>, sinE: N, most: number = SHEET_SLANT_MOST): N {
  return o.min(o.div(o.k(1), o.max(sinE, o.k(1e-3))), o.k(most));
}

/** The sine of the light's height over the horizon where the ray meets the sheet: the ground's own turned with the planet, `along` the cosine between the ray and the light. */
export function sheetSunOf<N>(o: SheetOps<N>, h: N, H: N, t: N, sunUp: N, along: N): N {
  const R = o.k(SHEET_PLANET);
  return o.div(o.add(o.mul(o.add(R, h), sunUp), o.mul(t, along)), o.add(R, H));
}

// ---------------------------------------------------------------- where the pictures lie

/**
 * Where each picture lies this frame, four numbers a picture (the way round and over its size: cos, sin; the camera's place in it, 0
 * to 1) and four for the shapes' own patches: what the card reads. Written in place, once a frame, off the draw.
 */
export const SHEET_FRAME_FLOATS = (SHEET_COUNT + 1) * 4;

/** What `writeSheetFrame` reads: the camera (x, z), how far the layer has drifted since the world began (x, z, never wrapped), its seed, its turn in degrees, the size slider. */
export const SHEET_PLACE = new Float64Array(7);

/**
 * Each picture's own turn (degrees) and size against the sheet's. A little apart, so no two of the seven repeat over the same 164 km
 * and a long view never shows one sky twice; the turns are small, since all the wisps of a sky are combed by one wind.
 */
const LIE: readonly (readonly [number, number])[] = [
  [0, 1],
  [8, 0.91],
  [-13, 1.12],
  [11, 1.21],
  [-6, 0.83],
  [17, 1.07],
  [-9, 1.31],
  // The patches' own (`SHEET_PATCH`): were it any picture's, that picture would always be chosen at the same places of itself.
  [31, 1.93],
];

/**
 * A layer's own turn, in place: its seed at `v[at]` and its hand turn in degrees after it, which becomes the whole turn in radians, the
 * seed's and the hand's. One number for the clouds' streaks, their stretch and this sheet, so all of a layer lies one way. (Handed in slots:
 * a turn of a fraction of a degree handed as a number is a number made.)
 */
export function layerTurnIn(v: Float64Array, at: number): void {
  v[at + 1] = ((v[at] % 3600) / 3600) * Math.PI + (v[at + 1] * Math.PI) / 180;
}
const OWN = new Float64Array(2);

/**
 * The sheet's place this frame into `out` (`SHEET_FRAME_FLOATS` numbers from `at`), from `SHEET_PLACE`. The drift is taken whole, turned
 * into each picture's own frame and only then brought into that picture's one tile, in double precision: a drift brought into some
 * other length first (the clouds' noise wraps at 65,536 m) would jump the sheet across the sky every time it wrapped. The frame is the
 * layer's own fixed one (its seed's and its turn), never the wind's heading, which wanders and would swing the far sky round the
 * camera.
 *
 * The size slider and the clouds' one scale grow the sky about the world's middle and leave it where it stands. The drift since the world
 * began is thousands of times the camera's own distance from there, so worked at the grown size a slider's smallest step would be
 * hundreds of kilometres of it, another sky. So how far the pictures have run is worked in their own lengths as made, which no slider
 * changes, and the size divides only the camera's place: nothing is remembered, and two players at one moment have one sky. What follows
 * from it is that a sheet at twice the size runs at twice the wind, as every cloud does by the one scale. Allocates nothing.
 */
export function writeSheetFrame(out: Float32Array, at: number): void {
  const S = SHEET_PLACE;
  const seed = S[4];
  OWN[0] = seed;
  OWN[1] = S[5];
  layerTurnIn(OWN, 0);
  for (let k = 0; k <= SHEET_COUNT; k++) {
    const lie = LIE[k];
    const a = OWN[1] + (lie[0] * Math.PI) / 180;
    // (The feed's drift already carries the scale, so over the scale it is the pictures' own.)
    const run = SHEET_TILE * lie[1] * CLOUD_SCALE[0];
    const rc = Math.cos(a) / run;
    const rs = Math.sin(a) / run;
    const c = rc / S[6];
    const s = rs / S[6];
    // Each picture from its own corner, by the seed, so two layers of one world are two skies.
    const u = S[0] * c - S[1] * s - (S[2] * rc - S[3] * rs) + ((seed * 0.61803398875 + k * 0.7548776662) % 1);
    const v = S[0] * s + S[1] * c - (S[2] * rs + S[3] * rc) + ((seed * 0.32471795724 + k * 0.569840291) % 1);
    const o = at + k * 4;
    out[o] = c;
    out[o + 1] = s;
    out[o + 2] = u - Math.floor(u);
    out[o + 3] = v - Math.floor(v);
  }
}

/** A place `rx`, `rz` metres from the camera in the picture whose frame is (`c`, `s`, `u0`, `v0`): the picture's u and v into `out`. */
export function sheetUvOf<N>(o: SheetOps<N>, rx: N, rz: N, c: N, s: N, u0: N, v0: N, out: N[]): N[] {
  out[0] = o.add(o.sub(o.mul(rx, c), o.mul(rz, s)), u0);
  out[1] = o.add(o.add(o.mul(rx, s), o.mul(rz, c)), v0);
  return out;
}

/**
 * One pixel's footprint on the sheet, as the two steps the card's sampler filters over (metres: along the ray's way over the ground x,
 * z, then across it x, z), from the ray alone and never from its neighbours: a pixel `pixel` radians wide at `t` metres is that wide
 * across, and stretched along by the ray's slope. (`dx`, `dz`) is the ray's direction over the ground, not of unit length.
 */
export function sheetFootprintOf<N>(o: SheetOps<N>, t: N, sinE: N, pixel: N, dx: N, dz: N, out: N[]): N[] {
  const w = o.mul(t, pixel);
  const n = o.div(w, o.max(o.sqrt(o.add(o.mul(dx, dx), o.mul(dz, dz))), o.k(1e-6)));
  const ax = o.keep(o.mul(dx, n));
  const az = o.keep(o.mul(dz, n));
  const long = sheetSlantOf(o, sinE);
  out[0] = o.mul(ax, long);
  out[1] = o.mul(az, long);
  out[2] = o.mul(az, o.k(-1));
  out[3] = ax;
  return out;
}

// ---------------------------------------------------------------- the fullness line

/**
 * Where on the line each shape comes most (a share of cover), and how far either side it is still met, as a ratio (the natural
 * logarithm's: 0.8 is about half to twice): a wisp and straight fibres in a sky with next to nothing, hooks as it fills, knots from a
 * third. By ratio, since a sky goes from a fiftieth to a tenth covered as it goes from a tenth to a half: a dense knot in an all but
 * clear sky would stand there as a grey smudge. Broad, so at any cover a neighbour's shape stands somewhere near.
 */
const LINE: readonly (readonly [number, number])[] = [
  [0.03, 0.9],
  [0.1, 0.75],
  [0.21, 0.65],
  [0.46, 0.6],
  [0.14, 0.6],
];

/**
 * How far round a place its cover is read: the mean of four places this many metres off it each way (`sheetCoverRoundOf`), 5 km across, half the
 * length of the shortest wisps. The weather map lays this layer's cover as it lays the heaps', in cells of 16 km with the rises and lees of the
 * land under it added, so at one place it can fall from a half to nothing in 3 km. The shapes are chosen by it, so a whole patch of threads
 * ended there inside two hundred metres, all on one line, and a gap in the cover was an oval hole with a cut rim. A mean over a place leaves
 * the cover of the sky what it was.
 */
export const SHEET_ROUND = 2250;
/** The four places. */
const ROUND: readonly (readonly [number, number])[] = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];
/** The cover round a place: `at(x, z)` the map's own cover `x`, `z` metres off it, `reach` `SHEET_ROUND` at the clouds' one scale. */
export function sheetCoverRoundOf<N>(o: SheetOps<N>, reach: N, at: (x: N, z: N) => N): N {
  let sum = o.k(0);
  for (const [x, z] of ROUND) sum = o.add(sum, at(o.mul(reach, o.k(x)), o.mul(reach, o.k(z))));
  return o.mul(sum, o.k(1 / ROUND.length));
}

/**
 * How far either side of a border, in the patches' rank, one shape gives way to its neighbour: a quarter, so each thread runs out over some
 * kilometres and not across a line (at a third of this, with the cover read round a place as well, the ends still stood in rows).
 */
const PATCH_SOFT = 0.25;
/**
 * What the shapes cover together over what one alone would, each being asked for the root of its part (`sheetPlanOf`): so much for every shape
 * beyond the first, in full from a share of `PATCH_WHOLE` up (a rarer one has less of a place anywhere, and lays less over the others). Measured
 * on the pictures at one cover everywhere: the sheet covers what is asked within a twentieth or so from a hundredth of the sky to nine tenths.
 */
const PATCH_WHOLE = 0.2;
const PATCH_OVER = 0.12;

/**
 * Where a border stands in the patches' rank for the shapes under it to have `part` of the patches between them, nought and all of them
 * wholly so at every rank. Its two halves give and take alike, so between the ends it stands at that part. Nearer an end than half its own
 * width some of it runs out past the last rank and is lost, so there it stands further in: with `u` of its width inside, a smooth step
 * leaves u³ − u⁴/2 of that width, whose turning round is the root and the small power below (within six thousandths of the patches).
 * Stretched evenly over the ranks instead, a shape asked for a twentieth of the patches has a five hundredth.
 */
function borderAt<N>(o: SheetOps<N>, part: N): N {
  const one = o.k(1), wide = 2 * PATCH_SOFT;
  const e = o.keep(o.max(o.min(part, o.sub(one, part)), o.k(0)));
  const x = o.keep(o.mul(e, o.k(1 / wide)));
  const u = o.mul(o.pow(x, o.k(1 / 3)), o.add(one, o.mul(o.k(0.394), o.pow(x, o.k(0.6)))));
  const at = o.keep(o.pick(o.gt(x, o.k(0.5)), o.sub(o.mul(u, o.k(wide)), o.k(PATCH_SOFT)), e));
  return o.pick(o.gt(part, o.k(0.5)), at, o.sub(one, at));
}

/**
 * How a picture comes in from nothing. Asked for next to no sky it still has a hundredth or more of its strength (its formula holds what the
 * eye counts as cloud, `SHEET_SEEN`, and that much ice covers next to nothing), so there lies a haze a hundredth of ice deep, which laid down
 * within a few hundred metres is a clean line across the sky, plain to see round a low sun. So that haze comes in over a good way: a shape's
 * over the first `PATCH_IN` of its part of a place, on a patch's border; the packed wisps' while the shapes fill, from `FILL_FROM` of the most
 * those give, so it is all there where the wisps themselves begin; all of it over the first `THIN_IN` of the sky covered.
 */
const PATCH_IN = 0.4;
const FILL_FROM = 0.5;
const THIN_IN = 0.004;

/**
 * What the patches are read off: one of the pictures themselves, the packed wisps, in a frame of its own twice the size
 * (`writeSheetFrame`'s last), at two of its smaller sizes (how many times halved). Blurred to `big` (5 km a texel) it says whose patch a
 * place is in, and at `fine` (600 m) it frays the patch's edge into streaks. Not the map's own mix: it changes over five kilometres, which
 * would cut wisps ten times that long into pieces, and a layer of one kind keeps no mix at all.
 */
export const SHEET_PATCH = { picture: PACKED, big: 6, fine: 3 } as const;

/** How much of the fine size is laid over the blurred one, and the two numbers of the curve that spreads their values evenly (fitted). */
const PATCH_FRAY = 0.5;
const PATCH_WIDE = 0.38;
const PATCH_BEND = 1.4;

/**
 * Which patch of the sheet a place is in, 0 to 1 and near evenly spread, from the packed wisps' stored values there at `SHEET_PATCH`'s two
 * sizes (read at those sizes, or a coarser one where the pixel is).
 */
export function sheetPatchOf<N>(o: SheetOps<N>, big: N, fine: N): N {
  const s = o.max(o.mix(big, fine, o.k(PATCH_FRAY)), o.k(0));
  return o.sub(o.k(1), o.exp(o.mul(o.pow(o.div(s, o.k(PATCH_WIDE)), o.k(PATCH_BEND)), o.k(-1))));
}

/** What a place's cover asks of the pictures (`sheetPlanOf`). */
export interface SheetPlan<N> {
  /** Each picture's strength there (nought: it need not be read), the veil's what it adds to the packed wisps' last holes. */
  weight: N[];
  /** How far the place is toward the veil: the full sky's look where the sky fills, and a layer of cirrostratus everywhere. */
  veil: N;
  /** The ice depth added under the veil as the sky closes, so its last holes close with it. */
  close: N;
  /** The share of the sky between the shapes that the packed wisps are asked to cover. */
  fill: N;
}

export function newSheetPlan(): SheetPlan<number> {
  return { weight: new Array<number>(SHEET_COUNT).fill(0.5), veil: 0.5, close: 0.5, fill: 0.5 };
}

/**
 * The fullness line: at a place whose cover is `cover` (`sheetCoverRoundOf`), in the patch `patch` (0 to 1), in a layer that is `ripple` cirrocumulus and
 * `stratus` cirrostratus there (the map's type weights, nought in a layer of plain cirrus), how strongly each picture is read.
 *
 * The shapes: each has its place on the line (`LINE`) and its slider, which together say what share of the patches it takes at this
 * cover; the patch's rank says whose this one is. A shape is asked for its share of the place's cover, up to the most it can give
 * without thickening into slabs (`SHEET_MOST`), and the packed wisps fill what is left. Unlike pictures of covers a and b together
 * cover 1 − (1 − a)(1 − b), so what is left is (cover − a) / (1 − a). That is the whole rule that holds the sheet to the weather,
 * whatever the sliders say: with every "how often" at nought no shape takes a place, and the packed wisps are the sky.
 */
export function sheetPlanOf<N>(o: SheetOps<N>, look: SheetLook<N>, cover: N, patch: N, ripple: N, stratus: N, out: SheetPlan<N>): SheetPlan<N> {
  const one = o.k(1);
  const c = o.keep(o.clamp01(cover));
  const often = [look.oftenPlain, look.oftenFibres, look.oftenHooks, look.oftenKnots, look.oftenRipples];
  const share: N[] = [];
  let all = o.k(1e-9);
  const at2 = o.keep(o.log2(o.add(c, o.k(1e-3))));
  for (let k = 0; k < SHEET_CORES; k++) {
    const d = o.mul(o.sub(at2, o.k(Math.log2(LINE[k][0]))), o.k(Math.LN2 / LINE[k][1]));
    // (Never quite nought but by its slider, so with every other slider at nought one shape stands at every cover.)
    const s = o.keep(o.mul(often[k], o.add(o.exp(o.mul(o.mul(d, d), o.k(-0.5))), o.k(1e-3))));
    share.push(s);
    all = o.add(all, s);
  }
  all = o.keep(all);
  // What the shapes would cover together, asked for the whole each: one, and what the borders add (`PATCH_OVER`; less in a fuller sky, where the
  // two that meet there lie over each other). The place asks all its pictures for that much less.
  let over: N = o.k(-1);
  for (let k = 0; k < SHEET_CORES; k++) over = o.add(over, o.smoothstep(o.k(0), o.k(PATCH_WHOLE), o.div(share[k], all)));
  over = o.add(one, o.mul(o.mul(o.max(over, o.k(0)), o.k(PATCH_OVER)), o.mul(o.sub(one, ripple), o.sub(one, c))));
  const ask = o.keep(o.div(c, over));
  // (A picture's strength is not nought where nothing is asked of it: `PATCH_IN`.)
  const thin = o.keep(o.clamp01(o.mul(ask, o.k(1 / THIN_IN))));
  let past: N = o.k(0);
  let on: N = one;
  let fill: N = o.k(0);
  // How near the shapes here are to the most they give, one and over where they leave some of the place to the packed wisps.
  let near: N = o.k(0);
  for (let k = 0; k < SHEET_CORES; k++) {
    past = o.keep(o.add(past, o.div(share[k], all)));
    // The rank under which this shape and those before it stand.
    const at = o.keep(borderAt(o, past));
    const next = o.keep(o.smoothstep(o.sub(at, o.k(PATCH_SOFT)), o.add(at, o.k(PATCH_SOFT)), patch));
    let w = o.mul(o.sub(on, next), o.sub(one, ripple));
    if (k === 4) w = o.add(w, ripple);
    w = o.keep(o.clamp01(w));
    // Where two shapes meet, each is asked for the root of its part of what it gives alone: a picture read for half its cover is a good
    // deal less than half as deep, so plain halves would leave a thin dark line round every patch, and the whole of each would cover too
    // much. The root is taken of the part AFTER the most the shape can give: before it, a fuller sky would have both still at their most
    // on the border and nothing left there for the packed wisps, and the line would be theirs.
    const held = o.keep(o.min(ask, o.k(SHEET_MOST[k])));
    const a = o.keep(o.mul(held, o.sqrt(w)));
    out.weight[k] = o.keep(o.mul(o.mul(sheetGainOf(o, k, a), thin), o.smoothstep(o.k(0), o.k(PATCH_IN), w)));
    // What the shape would leave open with the place to itself, by its part of it: on a border the packed wisps run from one side's to the
    // other's, never under both.
    fill = o.add(fill, o.mul(w, o.div(o.sub(ask, held), o.sub(one, held))));
    near = o.add(near, o.mul(w, o.mul(ask, o.k(1 / SHEET_MOST[k]))));
    on = next;
  }
  // What no shape takes, every slider at nought, is theirs whole.
  const left = o.keep(o.mul(on, o.sub(one, ripple)));
  out.fill = o.keep(o.clamp01(o.add(fill, o.mul(left, ask))));
  out.weight[PACKED] = o.keep(o.mul(o.mul(sheetGainOf(o, PACKED, o.min(out.fill, o.k(SHEET_MOST[PACKED]))), thin), o.smoothstep(o.k(FILL_FROM), one, o.add(near, left))));
  // The last holes between packed wisps close with thin ice, at either end of the full sky's slider.
  const shut = o.keep(o.smoothstep(o.k(0.9), o.k(1), c));
  out.weight[VEIL] = o.keep(shut);
  const full = o.mul(look.fullSky, o.smoothstep(look.fullFrom, o.max(look.fullTo, o.add(look.fullFrom, o.k(1e-3))), c));
  out.veil = o.keep(o.sub(one, o.mul(o.sub(one, stratus), o.sub(one, full))));
  out.close = o.keep(o.mul(shut, o.mul(look.veilDepth, o.k(4))));
  return out;
}

/**
 * How deep the veil's own rents go (1 as they were made: nine tenths of the ice gone, which over a whole sky is one torn blue hole in a
 * flat sheet, where the owner's word is an unbroken veil), and how much of the wisps under it still shows as streaks: real veils are
 * faintly combed.
 */
const VEIL_RENTS = 0.5;
const VEIL_STREAKS = 0.12;

/** A depth pressed toward a most: itself where it is thin, never over `most` however deep (`d` becomes M (1 − e^(−d/M))). */
function pressedTo<N>(o: SheetOps<N>, d: N, most: N): N {
  return o.mul(most, o.sub(o.k(1), o.exp(o.div(d, o.mul(most, o.k(-1))))));
}

/**
 * The ice depth straight down at a place, from its plan and the pictures' depths there (`depth`, one a picture; a picture of no
 * strength may be given as nought). The packed end is the pictures' sum, pressed toward the look's `deepest`: to cover the sky it is
 * asked to, a picture is read up to four times as strong as it was made, so its few deep hearts would stand five or six deep, and ice so
 * deep is dark from below, a grey blot with a smooth edge in the middle of a white cloud. The veil end is that same depth pressed toward
 * the veil's one depth with the veil's own picture of rents over it: a sheet of one thickness with the wisps' torn edges, that covers
 * exactly where they did and closes as they close, never a flat grey plate laid over the sky. The thickness slider goes in before
 * either, so more of it makes thin ice whiter and never brings the blots back.
 */
export function sheetIceOf<N>(o: SheetOps<N>, look: SheetLook<N>, plan: SheetPlan<N>, depth: readonly N[]): N {
  let sum: N = o.mul(plan.weight[0], depth[0]);
  for (let k = 1; k <= PACKED; k++) sum = o.add(sum, o.mul(plan.weight[k], depth[k]));
  sum = o.keep(pressedTo(o, o.mul(sum, look.thickness), o.max(look.deepest, o.k(1e-3))));
  const V = o.max(o.mul(look.veilDepth, look.thickness), o.k(1e-3));
  const rents = o.mix(o.k(1), o.div(depth[VEIL], o.k(SHEET_PEAK[VEIL])), o.k(VEIL_RENTS));
  const flat = o.add(o.mul(rents, pressedTo(o, o.add(sum, o.mul(plan.close, look.thickness)), V)), o.mul(sum, o.k(VEIL_STREAKS)));
  const wisps = o.add(sum, o.mul(o.mul(plan.weight[VEIL], depth[VEIL]), look.thickness));
  return o.mix(wisps, flat, plan.veil);
}

/**
 * The cover the sheet takes `dist` metres from the camera: the map's own (`near`) as far as its far ring reaches, and past it (a ray
 * under about four degrees from the ground) the level's mean, eased over the ring's last 30 km so the ring's edge is never a line.
 */
export function sheetCoverOf<N>(o: SheetOps<N>, near: N, mean: N, dist: N, ringHalf: N): N {
  return o.mix(near, mean, o.smoothstep(o.sub(ringHalf, o.k(32000)), o.sub(ringHalf, o.k(4000)), dist));
}

// ---------------------------------------------------------------- the light

/**
 * The ice's phase (per steradian) at the cosine `c` between the light's way and the view's: a sharp lobe round the sun, a broad
 * forward one and an even share. The blend is the owner's demo's, set there by eye to their photos of cirrus near the sun. At the starts
 * the three come to a mean cosine of 0.6 (0.40 at 0.97 and 0.42 at 0.5); measured ice has 0.75 to 0.8, the rest of it light turned by so
 * little that it is the sun's own disc and glare. `turns` is how many times the sharp lobe has turned the light on its way (`sheetLightOf`;
 * 1 is one meeting with the ice): the lobe widens by each, and its share is the one light's however many turns it took.
 */
export function icePhaseOf<N>(o: SheetOps<N>, look: SheetLook<N>, c: N, turns: N): N {
  const sharp = o.div(hgOf(o, o.keep(o.exp(o.mul(turns, o.k(Math.log(ICE.sharp))))), c), turns);
  return o.add(o.add(o.mul(look.iceSharp, sharp), o.mul(look.iceBroad, hgOf(o, o.k(ICE.broad), c))), o.mul(look.iceEven, o.k(EVEN)));
}
/** The two forward lobes' eccentricities (the demo's own). */
export const ICE = { sharp: 0.97, broad: 0.5 } as const;
/** Light sent evenly every way, per steradian. */
const EVEN = 1 / (4 * Math.PI);

/** The share of a light, or of a look, that meets the ice on its way through `depth` of it. */
function takenBy<N>(o: SheetOps<N>, depth: N): N {
  return o.sub(o.k(1), o.exp(o.mul(depth, o.k(-1))));
}

/** What the sheet sends the eye (`sheetLightOf`), each to be multiplied by its own colour. */
export interface SheetLight<N> {
  /** The sun's (or moon's) light scattered to the eye, a factor on its light after the air at the sheet's height. */
  sun: N;
  /** The sky's light scattered to the eye, a factor on the sky's mean light at the sheet's height. */
  sky: N;
}

/** The sine either side of the sheet's own level over which a light goes from one side of it to the other (`sheetSideOf`). */
const SIDE_SOFT = 0.05;

/**
 * How far the eye, `h` metres up, and the light, at the sine `sunSin` of its height at the sheet `H` metres up, stand on one side of it: 1
 * where they do, 0 with the sheet between them. Eased over the three degrees either side of the sheet's level where the light runs along it
 * (`SIDE_SOFT`): there it comes in at the wisps' sides as much as at either face, and as the sun goes down that place moves over the
 * sky, where a plain choice would draw a line through every deep cloud.
 */
export function sheetSideOf<N>(o: SheetOps<N>, h: N, H: N, sunSin: N): N {
  const up = o.keep(o.smoothstep(o.k(-SIDE_SOFT), o.k(SIDE_SOFT), sunSin));
  return o.pick(o.gt(h, H), o.sub(o.k(1), up), up);
}

/** The least two slants through the sheet are taken to differ by: where the eye looks along the light's own slope the sum below is nought over nought. */
const SLANT_APART = 0.02;

/**
 * The light of a sheet `ice` deep straight down, crossed by the eye's ray `slant` times over and by the light at the sine `sunSin` of
 * its height there, `along` the cosine between the light's way and the view's and `same` how far the two stand on one side of the sheet
 * (`sheetSideOf`: 1 there, 0 with the sheet between them). Never the shadow of a neighbour: a sheet this thin has none a pixel wide.
 *
 *   - **what the ice sends once** is summed over the whole depth of the sheet, not taken at its middle: the light left at each depth
 *     times what the ice between there and the eye lets through, e^(−b d) e^(−s d) on the eye's side of the light and
 *     e^(−b (D − d)) e^(−s d) through the sheet, which both sum in closed form. With a low sun only a thin skin of the sheet is lit: at its
 *     middle there is next to no light left, and the lit side seen from a ship would be black;
 *   - **the depth the light falls by** is the ice's less the sharp lobe's share. Light turned by a degree or two is as good as not turned:
 *     it goes on down the beam and is scattered again, so the beam that feeds the sheet falls only by what the other lobes take
 *     (what the sheet hides of the disc is of the whole depth, `sheetVeilsBehind`). The glow round the sun is that
 *     light: where the sharp lobe has met it m times on the mean, a share e^(−m) of it was never turned and is the disc's, and the rest
 *     was turned m / (1 − e^(−m)) times, so in deep ice the glow is wider and no brighter than the beam it came from;
 *   - **what it bounces more than once** is a share of the light the sheet takes out of the beam, (1 − e^(−b D)) / b on each square metre,
 *     sent evenly every way and seen through the ice it stands in. So it grows with the depth from nothing, faster than the first bounce in
 *     thin ice, and never comes to more than the sun put in. The clouds' octaves pour out one light however thin the cloud is: they
 *     would make this sheet up to fourteen times too bright.
 *
 * Held against light followed bounce by bounce through the same ice (as the test follows it): within a third from 0.05 to 2 deep, a
 * sun 2 to 85 degrees up, from under and over, but within a degree of the sun in deep ice (within three of a setting one), and in deep ice
 * low over the horizon with a low sun, which is all but dark either way.
 */
export function sheetLightOf<N>(o: SheetOps<N>, look: SheetLook<N>, ice: N, slant: N, sunSin: N, same: N, along: N, skyLeast: N, skyAbove: N, out: SheetLight<N>): SheetLight<N> {
  const one = o.k(1);
  const beam = o.keep(sheetSlantOf(o, o.abs(sunSin), BEAM_SLANT_MOST));
  const wide = o.keep(o.max(o.sub(one, look.iceSharp), o.k(0.05)));
  const D = o.keep(o.mul(ice, wide));
  const meets = o.keep(takenBy(o, o.mul(ice, slant)));
  // Both sums are s e^(−a D) (1 − e^(−r D)) / r: on one side a = 0 and r = b + s; through the sheet a is the lesser slant and r how far they
  // differ. (The two are mixed between the sides, not the light: one sum serves both, and it never steps.)
  const a = o.keep(o.mix(o.min(beam, slant), o.k(0), same));
  const m = o.keep(o.max(o.mul(o.mul(look.iceSharp, ice), a), o.k(1e-3)));
  const phase = icePhaseOf(o, look, along, o.keep(o.div(m, takenBy(o, m))));
  const r = o.keep(o.mix(o.max(o.abs(o.sub(beam, slant)), o.k(SLANT_APART)), o.add(beam, slant), same));
  const once = o.div(o.mul(o.mul(slant, o.exp(o.mul(o.mul(a, D), o.k(-1)))), takenBy(o, o.mul(r, D))), o.mul(r, wide));
  const taken = o.div(takenBy(o, o.mul(beam, D)), beam);
  out.sun = o.add(o.mul(once, phase), o.mul(o.mul(meets, taken), o.mul(look.bounce, o.k(EVEN))));
  out.sky = o.mul(o.mul(meets, look.skyLight), skyLightOf(o, o.mul(ice, o.k(0.5)), skyAbove, skyLeast));
  return out;
}

/**
 * The share of what lies behind the sheet that it takes from the eye, `over` 1 where the eye stands over the sheet and 0 under it. From
 * under it, all the ice counts: the sun's disc, the moon and the stars stand behind it, and the sky's own light is given back beside it
 * (`sheetLightOf`). From over it what lies behind is land, sea and cloud, lit far and wide, and the light they send up through the ice is
 * turned a little and comes out beside where it went in, so only the share sent every way is lost, as with the light going down
 * (`sheetBeamOf`). Counting all of it there too would make the wisps under a ship dark streaks over white cloud.
 */
export function sheetVeilsBehind<N>(o: SheetOps<N>, look: SheetLook<N>, ice: N, slant: N, over: N): N {
  return takenBy(o, o.mul(o.mul(ice, slant), o.mix(o.k(1), look.iceEven, over)));
}

/**
 * The depth of ice that takes light from the ground and the clouds under the sheet, the light at the sine `sunSin` of its height there: what
 * the light bake adds to the clouds' own depth. Of the ice the beam crosses only the share that sends its light every way: what the ice sends
 * on forward, close round the sun or in the wide cone, still comes down on the land, a little way off, and the bake holds the light that
 * lands and not the sun's disc. Real high cloud's shadow is hardly seen; the whole depth would draw coal-black wisps under a low sun.
 */
export function sheetBeamOf<N>(o: SheetOps<N>, look: SheetLook<N>, ice: N, sunSin: N): N {
  return o.mul(o.mul(ice, look.iceEven), sheetSlantOf(o, o.abs(sunSin), BEAM_SLANT_MOST));
}

// ---------------------------------------------------------------- the packed file

/** The packed pictures' size a side, their sizes from the whole one down to 4 texels, and the head's bytes. */
export const HIGH_SIZE = 4096;
export const HIGH_MIPS = 11;
export const HIGH_HEAD = 20 + SHEET_COUNT * 12;

/** The bytes one size of one picture takes on the card: eight a block of 4 x 4. */
export function highLevelBytes(level: number): number {
  const w = Math.max(1, HIGH_SIZE >> (level + 2));
  return w * w * 8;
}

/** The bytes one picture takes on the card, every size of it. */
export function highPictureBytes(): number {
  let n = 0;
  for (let l = 0; l < HIGH_MIPS; l++) n += highLevelBytes(l);
  return n;
}

/** Where each picture stands in the file: `at` and `bytes`, raw deflate of its sizes from the largest down, spread (`spreadHighBlocks`). */
export interface HighHead {
  pictures: { at: number; bytes: number }[];
}

/** The file's head (`tools/clouds/packHigh.mjs` writes it): throws where the file is not one this module reads by. */
export function readHighHead(file: Uint8Array): HighHead {
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let mark = '';
  for (let i = 0; i < 8; i++) mark += String.fromCharCode(file[i]);
  if (mark !== 'SWGHIGH1' || v.getUint32(8, true) !== HIGH_SIZE || v.getUint32(12, true) !== SHEET_COUNT || v.getUint32(16, true) !== HIGH_MIPS) throw new Error('the high clouds\' pictures are of another make: pack them again (tools/clouds/packHigh.mjs)');
  const pictures: HighHead['pictures'] = [];
  for (let k = 0; k < SHEET_COUNT; k++) {
    if (Math.abs(v.getFloat32(20 + k * 12, true) - SHEET_PEAK[k]) > 1e-5) throw new Error(`the high clouds' ${SHEET_SHAPES[k]} was packed for another depth: pack them again`);
    pictures.push({ at: v.getUint32(24 + k * 12, true), bytes: v.getUint32(28 + k * 12, true) });
  }
  return { pictures };
}

/**
 * A picture's blocks with like bytes laid together, which deflates a third smaller, or `back` as the card takes them: every block's first
 * end as its step from the block before, then how far its second end stands under its first, then the places.
 */
export function spreadHighBlocks(src: Uint8Array, back: boolean): Uint8Array {
  const n = src.length / 8;
  const out = new Uint8Array(src.length);
  let was = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 8;
    const q = 2 * n + i * 6;
    if (back) {
      was = (was + src[i]) & 255;
      out[o] = was;
      out[o + 1] = was - src[n + i];
      for (let b = 0; b < 6; b++) out[o + 2 + b] = src[q + b];
    } else {
      out[i] = src[o] - was;
      was = src[o];
      out[n + i] = src[o] - src[o + 1];
      for (let b = 0; b < 6; b++) out[q + b] = src[o + 2 + b];
    }
  }
  return out;
}

/**
 * One BC4 block's sixteen texels, 0 to 255, into `out`, as the card reads it: for a card with no BC4 (its pictures are then one byte a
 * texel, twice the memory), and for the tests.
 */
export function bc4BlockInto(blocks: Uint8Array, at: number, out: Float64Array | Uint8Array): void {
  const e0 = blocks[at];
  const e1 = blocks[at + 1];
  for (let p = 0; p < 16; p++) {
    const bit = p * 3;
    const i = ((blocks[at + 2 + (bit >> 3)] | ((bit >> 3) < 5 ? blocks[at + 3 + (bit >> 3)] << 8 : 0)) >> (bit & 7)) & 7;
    out[p] = i === 0 ? e0 : i === 1 ? e1 : e0 > e1 ? ((8 - i) * e0 + (i - 1) * e1) / 7 : i === 6 ? 0 : i === 7 ? 255 : ((6 - i) * e0 + (i - 1) * e1) / 5;
  }
}
