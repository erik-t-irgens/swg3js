// The empty-air jump (pass 3, the brief "Rays skip empty air", 3 December): one
// mechanism of the march for every layer and every type. A ray's budget of steps ran out in the empty air between the camera and a far
// tower, so the tower's top was drawn as sky and its frames were spent on nothing. Here the march learns, from a small picture the map's
// computes keep beside the map, where in each layer no cloud can be, and moves a ray across that air with no density read, landing on
// the very step its march would have reached.
//
// The picture: per layer, a coarse grid over each ring's STORED texels (the wrapped rings' own storage space, so whatever the
// sampler reads, a strip not yet rewritten after a snap included, is what the grid holds), each cell the range of the channels its
// texels hold over the cell and a border (the reads' reach: the far ring's B-spline two texels, the near ring's bilinear one, the
// map read's warp up to `JUMP_WARP_MOST`), one slot per part of the rings' rows, so a slot is reset just before its rows are
// written again and always holds exactly what they hold now. From those ranges, each frame, a cell's lowest and highest height at
// which its layer's shape can be over nought (`jumpBoundOf`, from the cut's own column rules: the base, the types' column, a
// tower's raise, a storm's core to the ceiling; every layer the cut's). The march walks a ray's read place from
// cell to cell (`jumpCellOf`), proves the stretch empty layer by layer (`jumpLayerOf`), and lands on the last of its own steps
// before the proven end by taking them dry. Those are its even steps within `evenReach` and the far steps past them
// (`farStepOf`, sized by the steps left), so a dry step is counted as a step: a step not counted would change every later far step's
// length, and the picture is the march's without the jump to the bit only if each step is the one that march takes.
//
// Pure: the card's graphs (`cloudMapGpu.ts`' computes, `cloudMarch.ts`' march and its bake reads, `cloudBake.ts`' `bakePartOf`) and the
// node tests call these same functions.
import type { ShapeOps } from './cloudShape.ts';

/** The shape's operations and the few more the jump needs (a floor, a ceiling, logs, a choice). */
export interface JumpOps<N> extends ShapeOps<N> {
  floor(a: N): N;
  ceil(a: N): N;
  abs(a: N): N;
  log2(a: N): N;
  exp2(a: N): N;
  /** `b` where `c` stands over a half, else `a`. */
  pick(c: N, a: N, b: N): N;
  /** 1 where `a` stands over `b`, else 0. */
  gt(a: N, b: N): N;
  /**
   * A value kept as worked (the card's variable, so a value read many times is worked once: the landing's five pieces each read the
   * last's point, and written in line their text grew past a megabyte); itself over numbers.
   */
  keep(a: N): N;
}

/** The jump's operations over plain numbers (the node tests'). */
export const JUMP_NUM: JumpOps<number> = {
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
  floor: Math.floor,
  ceil: Math.ceil,
  abs: Math.abs,
  log2: Math.log2,
  exp2: (a) => 2 ** a,
  pick: (c, a, b) => (c > 0.5 ? b : a),
  gt: (a, b) => (a > b ? 1 : 0),
  keep: (a) => a,
};

/**
 * The grid over each ring's stored texels: a cell of `cell` texels each way (`cells` of them, the ring's size over it), its border
 * `border` texels (what a read from a place in the cell can reach: the far ring's B-spline two texels and the warp's kilometre, the
 * near ring's bilinear one and the warp's eight), a slot per part of the ring's rows (`CLOUD_MAP_PARTS`: near 4, far 8). A far cell
 * is 8 km, a near one 8 km (64 texels of 125 m). Not dials: the picture's layout.
 */
export const JUMP_GRID = {
  near: { size: 512, cell: 64, cells: 8, border: 9, parts: 4 },
  far: { size: 256, cell: 8, cells: 32, border: 3, parts: 8 },
} as const;
export const JUMP_FAR_CELLS = JUMP_GRID.far.cells * JUMP_GRID.far.cells;
export const JUMP_NEAR_CELLS = JUMP_GRID.near.cells * JUMP_GRID.near.cells;
/** A layer's cells in the bound picture (the far ring's first, then the near ring's). */
export const JUMP_LAYER_CELLS = JUMP_FAR_CELLS + JUMP_NEAR_CELLS;
export const JUMP_FAR_SLOTS = JUMP_FAR_CELLS * JUMP_GRID.far.parts;
export const JUMP_NEAR_SLOTS = JUMP_NEAR_CELLS * JUMP_GRID.near.parts;
/** A layer's slots in the gathering picture (the far ring's, then the near ring's). */
export const JUMP_LAYER_SLOTS = JUMP_FAR_SLOTS + JUMP_NEAR_SLOTS;

/**
 * A slot's channels: the most cover (a high layer's first slice, a low layer's third: its local cover with a storm core's least),
 * the least and most mix code, the least and most base code, the most top (a high layer's top share, a low layer's towers' soft
 * spot), and from the storm slice the least of how far a storm's top stands under the layer's storm top (where its core weight is
 * over nought) and the most core weight. Each a float's bits in a u32 (every one is nought or more, so the bits order as the
 * numbers do and the card's atomic min and max of u32 take them).
 */
export const JC = { cover: 0, mixLo: 1, mixHi: 2, baseLo: 3, baseHi: 4, top: 5, stormD: 6, stormK: 7 } as const;
export const JUMP_CH = 8;
/** Which channels gather the least (reset to the largest finite float); the rest gather the most (reset to nought). */
export const JUMP_MIN_CH: readonly boolean[] = [false, true, false, true, false, false, true, false];
/** The largest finite float's bits: a least-gathering channel's start. */
export const JUMP_MIN_START = 0x7f7fffff;

/**
 * The furthest the map read's warp may move a read along either axis (metres, `CLOUD_LOOK.warp` at the scale) for the borders to hold
 * it, a texel's tenth of the far ring and eight-tenths of the near ring's spare (900 m and the far B-spline's two texels under the far
 * border's three; 900 m and the near bilinear's one under the near border's nine): past it no ray jumps.
 */
export const JUMP_WARP_MOST = 900;
/** The most cells the march proves in one step's jump (a loop's bound on the card). */
export const JUMP_CELLS_MOST = 6;
/**
 * The march tests the air ahead only on every `JUMP_EVERY`-th step of its loop, the same step for every ray, so a workgroup's lanes test
 * together: a test one lane takes costs every lane its time, and an empty sample costs the card little. Not a dial: where the test pays
 * for itself, from a probe of the card in one session (the far storm from 4 km over Kashyyyk at level 3; the street; the open view at
 * dusk): a test on every step of every ray cost the street 0.13 ms over none and the open view 0.56, on every fourth 0.07 and 0.42, on
 * every sixteenth 0.05 and 0.33; held besides to the second half of a ray's budget, every sixteenth step lost the storm 65 km off (a ray
 * blocked at one test waited sixteen steps for the next), which every fourth step drew as every step did.
 */
export const JUMP_EVERY = 4;
/** Far off and nothing, in metres. */
export const JUMP_BIG = 1e9;
/** Metres every height bound is widened by (the card's own rounding of the same arithmetic in another order). */
export const JUMP_PAD = 2;
/**
 * How far from a point's own ring a read in the next cell can stand, metres: a cell's eight kilometres and the warp's one, so a
 * test that reads one ring's cell never misses a read the other ring answers (`jumpZoneOf`).
 */
export const JUMP_ZONE = 9100;

/**
 * What the map and the march share of the jump this session: whether the gathering picture holds the rings as they stand (set by
 * the map's first dispatch, which writes them whole), so the march jumps only from then on; and counts for the console.
 */
export const JUMP_STATE = { valid: false, dispatches: 0, wholes: 0 };
// The map gathers from its first dispatch, which writes the rings whole, so no whole write is spread over the parts.

/** The map's own record of its gathering across dispatches (`CloudMapGpu.compute`, `jumpGatherBefore`). */
export interface JumpGather {
  /** Whether a dispatch has gathered yet (the map's first has not). */
  was: boolean;
}

/**
 * Before a dispatch: whether it writes the rings whole: where the map asks for it, and always at the map's first, so every slot holds
 * its rows from that dispatch on. Allocates nothing.
 */
export function jumpGatherBefore(g: JumpGather, fullAsked: boolean): boolean {
  const first = !g.was;
  g.was = true;
  return fullAsked || first;
}

// ------------------------------------------------------------------------------------------------ the gathering

/**
 * The cells a stored texel's row or column index `i` belongs to, along one axis of a ring's grid (`g`): its own, and the one before
 * or after where it stands within the border of that cell. Into `out` as [first, count] (count 1 or 2; a cell index may be −1 or
 * `cells`, which the caller wraps). The card's rule written out in the ring's compute.
 */
export function jumpAxisCellsOf(i: number, g: { readonly cell: number; readonly border: number }, out: Int32Array): void {
  const own = Math.floor(i / g.cell);
  const at = i - own * g.cell;
  let first = own;
  let count = 1;
  if (at < g.border) {
    first = own - 1;
    count = 2;
  }
  if (g.cell - 1 - at < g.border) count++;
  out[0] = first;
  out[1] = count;
}

/** A cell index wrapped into the grid (the rings are kept wrapped). */
export function jumpWrapOf(k: number, cells: number): number {
  return ((k % cells) + cells) % cells;
}

/** A slot's index within a layer: a far cell's part, or a near cell's part after every far slot. */
export function jumpSlotOf(ring: 0 | 1, cell: number, part: number): number {
  return ring === 1 ? cell * JUMP_GRID.far.parts + part : JUMP_FAR_SLOTS + cell * JUMP_GRID.near.parts + part;
}

/**
 * An RGBA8 channel's stored value bounded from above and below: the card rounds a stored float to the nearest 255th, so a value
 * gathered as computed could stand half a step under what the sampler then reads. Up: the next 255th past its floor (nought kept
 * nought, so a texel with no cover gathers none); down: the 255th before its ceiling.
 */
export function jumpUpOf<N>(o: JumpOps<N>, v: N): N {
  const c = o.clamp01(v);
  return o.min(o.min(o.div(o.add(o.floor(o.mul(c, o.k(255))), o.k(1)), o.k(255)), o.k(1)), o.mul(c, o.k(1e30)));
}
export function jumpDownOf<N>(o: JumpOps<N>, v: N): N {
  return o.max(o.div(o.sub(o.ceil(o.mul(o.clamp01(v), o.k(255))), o.k(1)), o.k(255)), o.k(0));
}

/** A texel's gathered numbers (`jumpTexelOf`'s; the storm's are `jumpStormOf`'s). */
export interface JumpTexel<N> {
  cover: N;
  mixLo: N;
  mixHi: N;
  baseLo: N;
  baseHi: N;
  top: N;
}

/**
 * What one stored texel of a layer adds to its cells: from the first slice's mix and base (`my`, `mz`) and the third slice's local
 * cover and towers' soft spot (`gx`, `gw`: the cut's, `cutTexelInto`), as the ring's compute writes them (before the card stores them,
 * hence the bounds of `jumpUpOf`).
 */
export function jumpTexelOf<N>(o: JumpOps<N>, my: N, mz: N, gx: N, gw: N, out: JumpTexel<N>): JumpTexel<N> {
  out.cover = jumpUpOf(o, gx);
  out.mixLo = jumpDownOf(o, my);
  out.mixHi = jumpUpOf(o, my);
  out.baseLo = jumpDownOf(o, mz);
  out.baseHi = jumpUpOf(o, mz);
  out.top = jumpUpOf(o, gw);
  return out;
}

/**
 * What one storm slice texel adds (`k` its core weight, `kd` k times how far the storm's top stands under the layer's storm top, as
 * the storm compute writes them before the card stores them as half floats): how far under the top at the least, held below what any
 * half-float rounding of the two can make of their ratio (each moved by the larger of a 1024th of itself and the smallest half step
 * against the ratio), and a metre and more besides. Nought where k is nought (the caller gathers only where it is over nought).
 */
export function jumpStormOf<N>(o: JumpOps<N>, k: N, kd: N): N {
  const kHi = o.add(k, o.max(o.mul(k, o.k(1 / 1024)), o.k(6e-8)));
  const kdLo = o.max(o.sub(kd, o.max(o.mul(o.max(kd, o.k(0)), o.k(1 / 1024)), o.k(6e-8))), o.k(0));
  return o.max(o.sub(o.div(kdLo, kHi), o.k(JUMP_PAD)), o.k(0));
}

// ------------------------------------------------------------------------------------------------ the bound

/** A cell's gathered ranges (the parts' slots taken together). */
export interface JumpChannels<N> {
  cover: N;
  mixLo: N;
  mixHi: N;
  baseLo: N;
  baseHi: N;
  top: N;
  stormD: N;
  stormK: N;
}

/** A layer's numbers the bound reads (its stack slots, its types' and the frame's). */
export interface JumpLayerIn<N> {
  /** The stack's s0.x and s0.y: the layer's base and its top (a storm layer's: the ceiling). */
  s0x: N;
  s0y: N;
  /** The stack's s1.w: its count (nought: nothing reads it). */
  count: N;
  // (The stack's s6.w is not read here: it is the storms' mark alone, which the march's walk reads.)
  /** The layer's storm rise (the ceiling less its deck's own top; nought but in a storm layer with Storms on). */
  rise: N;
  /** The most cumulonimbus mark of its three types (the cut's curve's w: 1 cumulonimbus with Storms off, else nought). */
  cbMark: N;
  /** Each of its three types' column in the layer: its thickness less the stand-in lane, over the tallest of the three's thickness. */
  rA: N;
  rB: N;
  rC: N;
  /**
   * 1 where a low layer's column may have no top: one of its types' curves (or cumulonimbus's own, a storm core's) falls from at or
   * past `1 − 1e-4` of the column or ends past it, so its altitude cover is over nought at the column's top and the cut's share
   * (held to one) keeps it so above; 0 where every curve falls to nought by the top (their dials' ranges).
   */
  open: N;
}

/** The frame's numbers the bound reads. */
export interface JumpGlobal<N> {
  /** "Bases from the map" (`RECIPE_TUNE.baseFromMap`), "Towers raise" (`towersRaise`), the map's `towerGain`. */
  bfm: N;
  towersRaise: N;
  towerGain: N;
  /** The base channel's scale, metres (`CLOUD_FEED.baseScale`, the march's t11.x). */
  scale: N;
}

/**
 * The lowest and highest world height at which a layer's shape can be over nought (and the cover the march counts toward the step's
 * growth, `d.w`'s fraction, over nought) for any read whose stored texels lie in a cell's bordered region, from the cell's gathered
 * ranges `C`: `lo` over `hi` where nothing can be (no cover, or the layer off), the whole of the air where the bound cannot say.
 *
 * A low layer (the cut, `cloudRecipe.ts`' `recipePlaceWiredOf` and `recipeStormAdjustOf`): nothing where its local cover is nought (the
 * allowance nought, the calibrated cut one, the threshold one: cover met nought); else from its base (the mix of its own base and the map's
 * heap base by "Bases from the map", at the least base code) to its column's top: the types' column (the most of the three types' shares
 * the mix code range allows) raised by a tower (at the most soft spot) over the deck from the most base, a metre at least, plus the
 * cumulonimbus rise, and where a storm's core stands the storm's own top (the layer's storm top less the least of how far under it the
 * storms stand), never past the layer's top. Every layer is such a layer: the cut draws them all, each type by its page's curve
 * (its sheet's `from` and `to`) through the same column rules.
 *
 * The cross-fade (the check of 4 December): from 28.8 to 32 km the face blends the near ring's channels with the far's before the
 * column is worked out, and the march takes the union of the two cells' bounds there (`jumpZoneOf` reads both). That holds the blend
 * only because both rings are written from one field by one texel function (`cloudMapGpu.ts`' `texelN`, the twin's `evalTexel`), so a
 * place's near and far reads are the same cloud at two resolutions (the check of 4 December found no case by rays nor in the card's
 * read-backs). Written from two fields (a term on one ring alone) it opens two ways: a cell
 * with no cover still hands its mix, base and top to the blend (the check's case: a near cell with no cover at mix 0.05 beside a far one
 * at cover 0.6 and mix 0.95 blends at 30 km to mix 0.335 and a column to 5,305 m, where the bounds were nothing and 998 to 2,002 m),
 * and one cell's high bases with the other's tall types make a column past both cells' own (the column grows with the base and the
 * types' share together). The cure then is the bound of the union of both cells' CHANNELS, not of their bounds: `cloudJump.test.ts`
 * pins the one texel function and the channels' blend.
 */
export function jumpBoundOf<N>(o: JumpOps<N>, C: JumpChannels<N>, L: JumpLayerIn<N>, G: JumpGlobal<N>, out: { lo: N; hi: N }): { lo: N; hi: N } {
  const one = o.k(1);
  const big = o.k(JUMP_BIG);
  // `heapBaseOf` at a base code (non-decreasing in it).
  const hb = (enc: N): N => o.min(o.add(L.s0x, o.mul(o.sub(o.mul(enc, o.k(2)), one), G.scale)), o.sub(L.s0y, one));
  const hbLo = o.keep(hb(C.baseLo));
  const hbHi = o.keep(hb(C.baseHi));
  // The base `mix(s0x, hb, bfm)`, non-decreasing in the heap base.
  const bfm = o.clamp01(G.bfm);
  const bLo = o.keep(o.mix(L.s0x, hbLo, bfm));
  const bHi = o.keep(o.mix(L.s0x, hbHi, bfm));
  // The types the mix code range can weigh (`mixDecodeN`: the first under a half, the second between nought and one, the third over a half).
  const aOn = o.gt(o.k(0.5), C.mixLo);
  const bOn = o.mul(o.gt(C.mixHi, o.k(0)), o.gt(one, C.mixLo));
  const cOn = o.gt(C.mixHi, o.k(0.5));
  const reach = o.max(o.max(o.pick(aOn, o.k(0), L.rA), o.pick(bOn, o.k(0), L.rB)), o.max(o.pick(cOn, o.k(0), L.rC), o.k(0)));
  const raise = o.add(one, o.mul(o.mul(o.clamp01(G.towersRaise), o.max(G.towerGain, o.k(0))), o.clamp01(C.top)));
  const share = o.min(o.mul(reach, raise), one);
  const deckTop = o.sub(L.s0y, L.rise);
  const own = o.add(o.max(o.add(o.mul(o.sub(one, share), bHi), o.mul(share, deckTop)), o.add(bHi, one)), o.mul(o.max(L.cbMark, o.k(0)), o.max(L.rise, o.k(0))));
  const storm = o.pick(o.gt(C.stormK, o.k(0)), o.k(-JUMP_BIG), o.sub(L.s0y, C.stormD));
  // (A column that may have no top reaches the layer's top.)
  const hiLow = o.pick(o.gt(L.open, o.k(0.5)), o.max(own, storm), L.s0y);
  const hi0 = o.add(o.min(hiLow, L.s0y), o.k(JUMP_PAD));
  const lo0 = o.sub(bLo, o.k(JUMP_PAD));
  // Nothing where no texel holds cover or the layer is off.
  const empty = o.max(o.gt(o.k(1e-9), C.cover), o.gt(o.k(0.5), L.count));
  out.hi = o.pick(empty, hi0, o.k(-JUMP_BIG));
  out.lo = o.pick(empty, lo0, big);
  return out;
}

/**
 * Whether a type's curve (its `from` and `to`, shares of its column: the cut's `rc` lanes) may leave the column with no top
 * (`JumpLayerIn.open`): one that falls from at or past `1 − 1e-4` (the cut's fall then stands over nought at the top) or ends past one.
 */
export function jumpCurveOpen(from: number, to: number): boolean {
  return from >= 1 - 1e-4 || to > 1;
}

/**
 * A hero storm (`cloudHero.ts`) in the bound: it can stand where the map has no cloud at all, so nothing gathered above says where it is. The
 * numbers a frame hands in (`JUMP_HERO_IN`): its core x and z (metres from the camera), its circle, its foot and its top (world y), its layer's base,
 * the layer's wind x and z as the stack holds them, and the look's lean; and what is made of them (`JUMP_HERO`): the middle and the reach of the circle that
 * holds every read of the map made from inside the storm, x, z and metres, then the heights, foot and top. A read of the map stands off its point by
 * the lean, downwind by the height over the layer's base (`cloudMarch.ts`' walk: the lean times a tenth of the wind, two at the most), so the storm's
 * circle is swept from its foot's lean to its top's; the reach is widened by the most the warp may move a read (`JUMP_WARP_MOST`), and the heights by
 * `JUMP_PAD`. Kept records: nothing is made.
 */
export const JUMP_HERO_IN = new Float64Array(9);
export const JUMP_HERO = new Float64Array(5);
export function jumpHeroKept(): void {
  const I = JUMP_HERO_IN;
  const wl = Math.sqrt(I[6] * I[6] + I[7] * I[7]);
  // The lean in metres for a metre up, over the wind's own length (so the wind as it stands lays it downwind).
  const lean = (I[8] * Math.min(wl * 0.1, 2)) / Math.max(wl, 1e-3);
  const mid = 0.5 * (I[3] + I[4]) - I[5];
  JUMP_HERO[0] = I[0] - I[6] * lean * mid;
  JUMP_HERO[1] = I[1] - I[7] * lean * mid;
  JUMP_HERO[2] = I[2] + JUMP_WARP_MOST + 0.5 * Math.abs(wl * lean) * (I[4] - I[3]);
  JUMP_HERO[3] = I[3] - JUMP_PAD;
  JUMP_HERO[4] = I[4] + JUMP_PAD;
}

/** A hero storm as the bound takes it: `JUMP_HERO`'s five. */
export interface JumpHero<N> {
  x: N;
  z: N;
  reach: N;
  foot: N;
  top: N;
}

/**
 * A cell's bound opened to the hero's heights where the hero's circle comes over the cell: `mx`, `mz` the cell's middle, metres from the camera,
 * whichever of its wrapped places (`span`, the ring's: the nearest of them to the storm is taken), `cell` its side. `on` 1 in the hero's own layer while one
 * stands, else 0, where the bound is left to the bit. Worked in the map's compute, so the march pays nothing for it. Into `b`.
 */
export function jumpHeroOf<N>(o: JumpOps<N>, on: N, H: JumpHero<N>, mx: N, mz: N, cell: N, span: N, b: { lo: N; hi: N }): { lo: N; hi: N } {
  const off = (h: N, m: N): N => {
    const d = o.keep(o.sub(h, m));
    const near = o.sub(d, o.mul(span, o.floor(o.add(o.div(d, span), o.k(0.5)))));
    return o.keep(o.max(o.sub(o.abs(near), o.mul(cell, o.k(0.5))), o.k(0)));
  };
  const ax = off(H.x, mx);
  const az = off(H.z, mz);
  const over = o.keep(o.mul(on, o.gt(o.mul(H.reach, H.reach), o.add(o.mul(ax, ax), o.mul(az, az)))));
  b.lo = o.pick(over, b.lo, o.min(b.lo, H.foot));
  b.hi = o.pick(over, b.hi, o.max(b.hi, H.top));
  return b;
}

// ------------------------------------------------------------------------------------------------ the march's side

/**
 * Which rings a test may read for a layer at a read place `d0` (its larger of |x| and |z| from the camera, metres, the read unwarped):
 * the near ring where a read within the next cell and the warp can stand under the near ring's reach, the far where one can stand
 * past the near ring's fade, and always the far in a storm layer (its storm slice lives on the far ring's texels). Into `out`.
 */
export function jumpZoneOf<N>(o: JumpOps<N>, d0: N, stormLayer: N, out: { near: N; far: N }): { near: N; far: N } {
  out.near = o.gt(o.k(32000 + JUMP_ZONE), d0);
  out.far = o.max(o.gt(d0, o.k(28800 - JUMP_ZONE)), stormLayer);
  return out;
}

/**
 * The cell of a ring's grid a ray's read stands in and the distance along the ray to where it leaves it: `cx`, `cz` the read's place
 * in the ring's texels (unwrapped: the face's coordinate less a half), `vx`, `vz` how far it moves in texels a metre of the ray. A
 * read on a cell's edge stands in the cell it is moving into. Into `out`: the wrapped cell index (x + z · cells) and the exit, metres
 * past the read's place.
 */
export function jumpCellOf<N>(o: JumpOps<N>, cx: N, cz: N, vx: N, vz: N, cell: number, cells: number, out: { idx: N; exit: N }): { idx: N; exit: N } {
  const gx = o.div(cx, o.k(cell));
  const gz = o.div(cz, o.k(cell));
  // (A nudge of 2e-5 of a cell the way the read moves: at most a metre and a third of the near ring's, far under the borders' spare.)
  const kx = o.keep(o.floor(o.add(gx, o.pick(o.gt(vx, o.k(0)), o.k(-2e-5), o.k(2e-5)))));
  const kz = o.keep(o.floor(o.add(gz, o.pick(o.gt(vz, o.k(0)), o.k(-2e-5), o.k(2e-5)))));
  const ex = (k: N, c: N, v: N): N => {
    const tiny = o.gt(o.k(1e-12), o.abs(v));
    const edge = o.add(k, o.pick(o.gt(v, o.k(0)), o.k(0), o.k(1)));
    const e = o.div(o.sub(o.mul(edge, o.k(cell)), c), o.pick(tiny, v, o.k(1)));
    return o.pick(tiny, o.max(e, o.k(0)), o.k(JUMP_BIG));
  };
  out.exit = o.min(ex(kx, cx, vx), ex(kz, cz, vz));
  const n = o.k(cells);
  const wx = o.sub(kx, o.mul(n, o.floor(o.div(kx, n))));
  const wz = o.sub(kz, o.mul(n, o.floor(o.div(kz, n))));
  out.idx = o.add(wx, o.mul(wz, n));
  return out;
}

/**
 * Whether a layer can never draw on a ray again from `tA` (1) or may (0): off, past its reach, or the ray above its band and climbing
 * or under it and falling (`jumpLayerOf`'s, and the march's test before it reads any cell of the layer).
 */
export function jumpFreeOf<N>(o: JumpOps<N>, tA: N, camY: N, dy: N, bandLo: N, bandHi: N, reach: N, on: N): N {
  const yA = o.add(camY, o.mul(dy, tA));
  const up = o.gt(dy, o.k(0));
  return o.max(o.max(o.gt(o.k(0.5), on), o.gt(o.add(tA, o.k(1e-3)), reach)), o.max(o.mul(up, o.gt(yA, bandHi)), o.mul(o.sub(o.k(1), up), o.gt(bandLo, yA))));
}

/**
 * One layer's empty stretch of a ray from `tA` (metres along it), its read's cell or cells leaving at `tX`, their bound `lo`, `hi`:
 * `e`, how far the layer is proven empty (`JUMP_BIG` where it can never draw again: off, past its reach, or the ray above its band
 * and climbing or under it and falling); `block`, where a test it fails could next pass (past its cells, or where the ray leaves the
 * bound's heights), a hint only. `camY` the camera's height, `dy` the ray's way up (never nought: the march's), `bandLo`, `bandHi`
 * the layer's band (`s0.x − t11.x`, `s0.y`), `reach` its reach (`rc.x`), `on` its count over a half. Into `out`.
 */
export function jumpLayerOf<N>(o: JumpOps<N>, tA: N, tX: N, camY: N, dy: N, lo: N, hi: N, bandLo: N, bandHi: N, reach: N, on: N, out: { e: N; block: N }): { e: N; block: N } {
  const big = o.k(JUMP_BIG);
  const yA = o.keep(o.add(camY, o.mul(dy, tA)));
  const yX = o.keep(o.add(camY, o.mul(dy, tX)));
  const up = o.keep(o.gt(dy, o.k(0)));
  const free = jumpFreeOf(o, tA, camY, dy, bandLo, bandHi, reach, on);
  const yMin = o.min(yA, yX);
  const yMax = o.max(yA, yX);
  const clear = o.max(o.gt(lo, hi), o.max(o.gt(lo, yMax), o.gt(yMin, hi)));
  const above = o.gt(yA, hi);
  const below = o.gt(lo, yA);
  // Into the heights from above (falling) or below (climbing): the stretch to where it meets them.
  const eIn = o.pick(above, o.pick(below, tA, o.add(tA, o.div(o.sub(lo, yA), dy))), o.add(tA, o.div(o.sub(hi, yA), dy)));
  const e0 = o.pick(clear, o.min(eIn, tX), tX);
  // Past the layer's reach it draws nothing.
  const e1 = o.pick(o.gt(reach, e0), big, e0);
  out.e = o.pick(free, e1, big);
  // Where a ray now inside the heights leaves them: climbing past the top, falling past the base.
  const leave = o.add(tA, o.div(o.sub(o.pick(up, lo, hi), yA), dy));
  out.block = o.min(tX, o.max(leave, tA));
  return out;
}
