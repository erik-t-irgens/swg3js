// The storm slice (pass 3's shape rebuild, step 3, part 3; the brief `A:\swg3js\port\pass3-design\shape-rebuild\storm-life.md`): what
// the storm table (`cloudStormTable.ts`) lays on the far ring, per texel of each storm layer, read by the march once a view sample in a
// storm layer (`CloudMapFace.stormAt`, one bilinear tap beside `cutPair`) and handed to the light steps with the place. A 16-bit float
// array picture (the map's 8-bit pictures would step a rising top some 150 m at a time), two pages a layer, the second kept for part 6.
// Page one, per texel:
//   x  the anvil's shape (nought until part 5);
//   y  the age of the storm that gives the texel (a share of its life): the storm whose core weight here is largest, or where none's is
//      over nought the nearest storm (so the age a sampler blends at a core's rim is that storm's own);
//   z  the storm's core weight k: a soft spot of "Storm width" about its core (one over the inner half of its radius, eased to nought at
//      its rim), eased in over "Storm takes hold" from its birth and out over its raining out;
//   w  k times how far the storm's top now stands under the layer's storm top (the stack's top lane in a storm layer, the world's
//      ceiling): premultiplied, so the sampler's blend of two texels is the blend of their columns, and nought where k is.
// The brief named the overshoot's lift for the fourth lane; the card cannot work a storm's top from its age alone (a storm's rise is its
// strength's), so the top rides there now and part 5 raises the lid within it.
// Part 4 (the storm's life on the card): a third page a layer, the LIFE page (`STORM_LIFE_PAGE0 + l`, appended after the two above so
// they keep their places), per texel, each premultiplied by its storm's k as the fourth lane above is (so the sampler's blend of two
// texels is the blend of their storms' own), and each the largest over the storms whose core reaches the texel (where two cores meet,
// the storm that gives the texel changes, and its own strengths would jump there; the largest of each moves smoothly):
//   x  k times Growing (one at birth, falling to nought as the storm's top meets the ceiling: linear, as the top climbs);
//   y  k times Dying (nought through maturity, rising through raining out by the core's own fade's ease, one while lingering);
//   z  k times the rain phase (nought while growing, rising over "Rain comes in" from the ceiling moment, falling over raining out);
//   w  k itself (page one's z, the same number), so the map's rings read the core's allowance and its rain in one tap of this page.
// Growing and the rain both start at the moment the storm's top meets its ceiling, which is each storm's own (its strength sets its
// rise): the card cannot know it from the age alone, so the slice's compute, which reads the storm's table, works the three strengths
// (`stormLifeOf`) for each storm whose core reaches the texel, and the card and the rain's twins read them here.
//
// Written by the map's compute over the far ring's parts (`cloudMapGpu.ts`, whole where the ring is written whole) and by its twin here
// over numbers, line for line (as `evalTexel`); both only in a storm layer (part 1's flag, `STORM_LAYERS`), so a fair sky pays nothing.
// Each texel reads the slots of the cells within the longest egg the dials allow, in every direction (each storm keeps its own axis):
// the cells whose span meets that reach about the texel, held to `STORM_REACH_CELLS` either side and to the table's window, a uniform
// worked from the dials (`stormSliceFrameInto`), so moving a dial builds no program.
//
// Pure: no three, no DOM. The frame's path (`stormSliceFrameInto`, the twin's read) allocates nothing.
import { CLOUD_LAYER_MAX, CLOUD_LAYER_VEC4, CLOUD_MAP_RINGS } from './cloudLayers.ts';
import { RING_FLOATS } from './cloudMap.ts';
import { CLOUD_SCALE } from './cloudScale.ts';
import type { ShapeOps } from './cloudShape.ts';
import { STORM_LAYERS, STORM_LAYER_FLOATS, STORM_TUNE } from './cloudStorm.ts';
import { STORM_CELLS_MOST, STORM_FRAME_IN, STORM_IN, STORM_IN_FLOATS, STORM_REACH_CELLS, STORM_SLOTS, STORM_SLOT_FLOATS, STORM_STATE, STORM_TABLE } from './cloudStormTable.ts';

/**
 * The slice's pages: two a layer (page 2l the storm's numbers above, 2l + 1 part 6's), then part 4's life page of each layer after them
 * all (`STORM_LIFE_PAGE0 + l`), so the first two keep their places.
 */
export const STORM_LIFE_PAGE0 = 2 * CLOUD_LAYER_MAX;
export const STORM_SLICE_PAGES = 3 * CLOUD_LAYER_MAX;
/** The far ring's size and texel (the slice is laid on its texels, wrapped as it is). */
export const STORM_SLICE_SIZE = CLOUD_MAP_RINGS.far.size;
export const STORM_SLICE_TEXEL = CLOUD_MAP_RINGS.far.span / CLOUD_MAP_RINGS.far.size;

/**
 * The slice compute's numbers (`STORM_SLICE_VEC4` vec4, the map's uniform array, the twin's own): two a layer, then two for the sky:
 *   a[l] = (the camera's place in its cell of the layer's lattice x, z (metres, in [0, side)), one over the cell's side, the window's
 *           half-width in cells);
 *   b[l] = (the window's middle cell modulo the table's size x, z (the table's layout), 1 where the layer is a storm layer with a table
 *           window, the layer's storm top (world y, its stack slot's top lane as packed));
 *   g0   = (the reach in cells (the longest egg over the cell's side, held to `STORM_REACH_CELLS`), one over the spot's radius (half
 *           "Storm width" at the scale), one over "Storm takes hold" (a share of the life), the growing-and-mature part's share);
 *   g1   = (one over the raining-out part's share, the reach in metres (part 5's fade), the reach the fade starts at (its last tenth of the
 *           held reach), "Storm core fill");
 *   g2   = part 4's: (one over "Rain comes in" (a share of the life), 0, 0, 0).
 */
export const STORM_SLICE_VEC4 = 2 * CLOUD_LAYER_MAX + 3;
export const STORM_SLICE_U = new Float64Array(STORM_SLICE_VEC4 * 4);
const G0 = 2 * CLOUD_LAYER_MAX * 4;
const G1 = G0 + 4;
const G2 = G1 + 4;

/** Each layer's storm-layer flag last frame (the run asks the whole slice written where it moved: a page new to a layer is stale). */
export const STORM_SLICE_WAS = new Float64Array(CLOUD_LAYER_MAX);

/**
 * The slice's numbers for this frame from the storm table's state (`STORM_STATE`: each layer's window and cell, the reach), the frame's
 * camera, part 1's storm layers and the packed stack, into `STORM_SLICE_U`. Answers through `STORM_SLICE_MOVED[0]` 1 where a layer's flag
 * moved since the last frame (the run then writes the slice whole). Allocates nothing.
 */
export const STORM_SLICE_MOVED = new Float64Array(1);
export function stormSliceFrameInto(stack: Float32Array, count: number): void {
  const U = STORM_SLICE_U;
  const S = STORM_STATE;
  const F = STORM_FRAME_IN;
  const T = STORM_TUNE;
  const N = STORM_CELLS_MOST;
  const V = CLOUD_LAYER_VEC4 * 4;
  STORM_SLICE_MOVED[0] = 0;
  // The cell's side (every layer's: the table's one lattice), the reach in cells held, the spot's radius.
  let side = 1;
  for (let l = 0; l < CLOUD_LAYER_MAX; l++) if (S.side[l] > 0) side = S.side[l];
  const rho = Math.min(STORM_REACH_CELLS, S.reachM / side);
  U[G0] = rho;
  U[G0 + 1] = 1 / Math.max(1, 0.5 * T.width * 1000 * CLOUD_SCALE[0]);
  U[G0 + 2] = 1 / Math.max(1e-6, T.hold);
  const sum = T.grow + T.rainOut + T.linger;
  const s = sum > 0 ? sum : 1;
  U[G0 + 3] = T.grow / s;
  U[G1] = 1 / Math.max(1e-6, T.rainOut / s);
  U[G1 + 1] = rho * side;
  U[G1 + 2] = 0.9 * rho * side;
  // "Storm core fill": the least the map's cut cover takes in a storm's core, times k (`stormLeastKept`, the rings' compute's).
  U[G1 + 3] = T.fill;
  // Part 4: one over "Rain comes in" (the rain phase's ease from the ceiling moment, `stormLifeOf`).
  U[G2] = 1 / Math.max(1e-6, T.rainIn);
  U[G2 + 1] = 0;
  U[G2 + 2] = 0;
  U[G2 + 3] = 0;
  for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
    const a = l * 8;
    const io = l * STORM_IN_FLOATS;
    // A storm layer with a table window (`stormTableStep` gave it one this frame): its numbers; else every lane nought.
    let on = 0;
    if (l < count && STORM_LAYERS[l * STORM_LAYER_FLOATS] > 0.5 && S.midX[l] === S.midX[l] && S.side[l] > 0) on = 1;
    if (on !== STORM_SLICE_WAS[l]) STORM_SLICE_MOVED[0] = 1;
    STORM_SLICE_WAS[l] = on;
    U[a] = 0;
    U[a + 1] = 0;
    U[a + 2] = 0;
    U[a + 3] = 0;
    U[a + 4] = 0;
    U[a + 5] = 0;
    U[a + 6] = 0;
    U[a + 7] = 0;
    if (on < 0.5) continue;
    const sd = S.side[l];
    const mx = S.midX[l];
    const mz = S.midZ[l];
    // The camera in the layer's frame, then its place in the window's middle cell (doubles: the drift is hundreds of thousands of km).
    U[a] = F.camX - STORM_IN[io + 1] - mx * sd;
    U[a + 1] = F.camZ - STORM_IN[io + 2] - mz * sd;
    U[a + 2] = 1 / sd;
    U[a + 3] = S.half[l];
    U[a + 4] = ((mx % N) + N) % N;
    U[a + 5] = ((mz % N) + N) % N;
    U[a + 6] = 1;
    U[a + 7] = stack[l * V + 1];
  }
}

/** One slot's storm at a texel (`stormSlotOf`'s answer): the core weight, it times how far the top stands under the layer's, the distance over the spot's radius. */
export interface StormSlot<N> {
  k: N;
  kd: N;
  r: N;
}

/**
 * One storm's numbers at a texel, over the shape's operations (the card's compute calls it with nodes; `stormSlotNum` is its twin written
 * in line, and the node tests hold the two together): `dx`, `dz` the storm's core less the texel's middle (metres), `age` its share of its
 * life, `top` its top now and `topL` the layer's storm top (world y), `invRs` one over the spot's radius, `invHold` one over "Storm takes
 * hold", `g` the growing-and-mature part's share, `invR` one over the raining-out part's. The spot: one over the inner half of its radius,
 * eased to nought at its rim (`smoothstep` of 2 (1 - r)), so a mature core has a middle where k is one and the cut draws cumulonimbus's
 * own numbers there; the life: eased in from birth over "Storm takes hold", out over raining out (nought while lingering). Into `out`.
 */
export function stormSlotOf<N>(o: ShapeOps<N>, dx: N, dz: N, age: N, top: N, topL: N, invRs: N, invHold: N, g: N, invR: N, out: StormSlot<N>): StormSlot<N> {
  const one = o.k(1);
  const r = o.mul(o.pow(o.add(o.mul(dx, dx), o.mul(dz, dz)), o.k(0.5)), invRs);
  const spot = o.smoothstep(o.k(0), one, o.mul(o.k(2), o.sub(one, r)));
  const kin = o.smoothstep(o.k(0), one, o.mul(age, invHold));
  const kout = o.sub(one, o.smoothstep(o.k(0), one, o.mul(o.sub(age, g), invR)));
  const k = o.mul(spot, o.mul(kin, kout));
  out.k = k;
  out.kd = o.mul(k, o.max(o.sub(topL, top), o.k(0)));
  out.r = r;
  return out;
}

/** `stormSlotOf` over numbers written in line (the twin's frame path: a number handed to or back from a call is one made), into `SLOT_OUT`. */
const SLOT_IN = new Float64Array(10);
const SLOT_OUT = new Float64Array(3);
function stormSlotNum(): void {
  const dx = SLOT_IN[0];
  const dz = SLOT_IN[1];
  const age = SLOT_IN[2];
  const r = Math.pow(dx * dx + dz * dz, 0.5) * SLOT_IN[5];
  let t = 2 * (1 - r);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const spot = t * t * (3 - 2 * t);
  let ti = age * SLOT_IN[6];
  ti = ti < 0 ? 0 : ti > 1 ? 1 : ti;
  const kin = ti * ti * (3 - 2 * ti);
  let to = (age - SLOT_IN[7]) * SLOT_IN[8];
  to = to < 0 ? 0 : to > 1 ? 1 : to;
  const kout = 1 - to * to * (3 - 2 * to);
  const k = spot * (kin * kout);
  SLOT_OUT[0] = k;
  SLOT_OUT[1] = k * Math.max(SLOT_IN[4] - SLOT_IN[3], 0);
  SLOT_OUT[2] = r;
}
/** The tests' handle on the twin's in-line slot (`stormSlotOf`'s inputs in its order): allocates its answer. */
export function stormSlotNumOf(dx: number, dz: number, age: number, top: number, topL: number, invRs: number, invHold: number, g: number, invR: number): StormSlot<number> {
  SLOT_IN[0] = dx;
  SLOT_IN[1] = dz;
  SLOT_IN[2] = age;
  SLOT_IN[3] = top;
  SLOT_IN[4] = topL;
  SLOT_IN[5] = invRs;
  SLOT_IN[6] = invHold;
  SLOT_IN[7] = g;
  SLOT_IN[8] = invR;
  stormSlotNum();
  return { k: SLOT_OUT[0], kd: SLOT_OUT[1], r: SLOT_OUT[2] };
}

/** A storm's three life strengths at its age (`stormLifeOf`'s answer): Growing, Dying and the rain phase, each 0 to 1. */
export interface StormLife<N> {
  grow: N;
  dying: N;
  rain: N;
}

/**
 * Part 4 (the storm's life on the card and in the twins; the brief's part 4): a storm's three strengths at its age `age` (a share of its
 * life), over the shape's operations (the slice's compute calls it with nodes for the storm that gives each texel; `stormLifeNum` is its
 * twin written in line, and the node tests hold the two together), from `ceil` the share of its life at which its top meets the ceiling
 * (the table's; 2 where it never does, a failed storm), `g` the growing-and-mature part's share, `invR` one over the raining-out part's,
 * `invRain` one over "Rain comes in":
 *   - Growing: one at birth, falling to nought as the top meets the ceiling, linear as the top climbs (a failed storm's at the end of its
 *     growing-and-mature part, where its climb ends);
 *   - Dying: nought through maturity, rising through raining out by the core's own fade's ease (the core weight k is one less it there),
 *     one while lingering;
 *   - the rain phase: nought while growing, rising over "Rain comes in" from the ceiling moment (a failed storm's from the end of its
 *     growing-and-mature part), falling over raining out as Dying rises, nought while lingering.
 * Into `out`.
 */
export function stormLifeOf<N>(o: ShapeOps<N>, age: N, ceil: N, g: N, invR: N, invRain: N, out: StormLife<N>): StormLife<N> {
  const one = o.k(1);
  const end = o.min(ceil, g);
  out.grow = o.clamp01(o.sub(one, o.div(age, o.max(end, o.k(1e-6)))));
  out.dying = o.smoothstep(o.k(0), one, o.mul(o.sub(age, g), invR));
  out.rain = o.mul(o.smoothstep(o.k(0), one, o.mul(o.sub(age, end), invRain)), o.sub(one, out.dying));
  return out;
}

/** `stormLifeOf` over numbers written in line (the twin's frame path), from `LIFE_IN` (age, ceil, g, invR, invRain) into `LIFE_OUT`. */
const LIFE_IN = new Float64Array(5);
const LIFE_OUT = new Float64Array(3);
function stormLifeNum(): void {
  const age = LIFE_IN[0];
  const g = LIFE_IN[2];
  const end = Math.min(LIFE_IN[1], g);
  let gr = 1 - age / Math.max(end, 1e-6);
  gr = gr < 0 ? 0 : gr > 1 ? 1 : gr;
  let td = (age - g) * LIFE_IN[3];
  td = td < 0 ? 0 : td > 1 ? 1 : td;
  const dy = td * td * (3 - 2 * td);
  let tr = (age - end) * LIFE_IN[4];
  tr = tr < 0 ? 0 : tr > 1 ? 1 : tr;
  LIFE_OUT[0] = gr;
  LIFE_OUT[1] = dy;
  LIFE_OUT[2] = tr * tr * (3 - 2 * tr) * (1 - dy);
}
/** The tests' handle on the twin's in-line life (`stormLifeOf`'s inputs in its order): allocates its answer. */
export function stormLifeNumOf(age: number, ceil: number, g: number, invR: number, invRain: number): StormLife<number> {
  LIFE_IN[0] = age;
  LIFE_IN[1] = ceil;
  LIFE_IN[2] = g;
  LIFE_IN[3] = invR;
  LIFE_IN[4] = invRain;
  stormLifeNum();
  return { grow: LIFE_OUT[0], dying: LIFE_OUT[1], rain: LIFE_OUT[2] };
}

/**
 * The slice's twin at one texel: layer `TEXEL_IN[0]`, the texel's middle `TEXEL_IN[1]`, `TEXEL_IN[2]` (metres from the camera), into
 * `TEXEL_OUT` (shape, age, k, kd), line for line with the map's compute (`cloudMapGpu.ts`' storm graph): the cells about the texel
 * within the reach, held to the window, each cell's two slots, the storm whose core weight here is largest (where none is over nought the
 * nearest: its score less one and its distance over the spot's radius). Part 4: and its life page into `TEXEL_LIFE` (the largest over
 * the storms whose core reaches it of k times Growing, Dying and the rain phase, and k). Fields read; allocates nothing.
 */
export const TEXEL_IN = new Float64Array(3);
export const TEXEL_OUT = new Float64Array(4);
export const TEXEL_LIFE = new Float64Array(4);
export function stormTexelKept(): void {
  const U = STORM_SLICE_U;
  const l = TEXEL_IN[0] | 0;
  const px = TEXEL_IN[1];
  const pz = TEXEL_IN[2];
  const a = l * 8;
  TEXEL_OUT[0] = 0;
  TEXEL_OUT[1] = 0;
  TEXEL_OUT[2] = 0;
  TEXEL_OUT[3] = 0;
  TEXEL_LIFE[0] = 0;
  TEXEL_LIFE[1] = 0;
  TEXEL_LIFE[2] = 0;
  TEXEL_LIFE[3] = 0;
  if (!(U[a + 6] > 0.5)) return;
  const N = STORM_CELLS_MOST;
  const rho = U[G0];
  const half = U[a + 3];
  const u = (U[a] + px) * U[a + 2];
  const v = (U[a + 1] + pz) * U[a + 2];
  const lox = Math.max(Math.floor(u - rho), -half);
  const hix = Math.min(Math.floor(u + rho), half);
  const loz = Math.max(Math.floor(v - rho), -half);
  const hiz = Math.min(Math.floor(v + rho), half);
  const mxN = U[a + 4];
  const mzN = U[a + 5];
  SLOT_IN[4] = U[a + 7];
  SLOT_IN[5] = U[G0 + 1];
  SLOT_IN[6] = U[G0 + 2];
  SLOT_IN[7] = U[G0 + 3];
  SLOT_IN[8] = U[G1];
  let best = -1e30;
  const page = l * N * N;
  for (let cz = loz; cz <= hiz; cz++) {
    const sz = (mzN + cz + N) % N;
    for (let cx = lox; cx <= hix; cx++) {
      const sx = (mxN + cx + N) % N;
      for (let s = 0; s < STORM_SLOTS; s++) {
        const g = ((page + sz * N + sx) * STORM_SLOTS + s) * STORM_SLOT_FLOATS;
        const age = STORM_TABLE[g + 2];
        if (!(age >= 0)) continue;
        SLOT_IN[0] = STORM_TABLE[g] - px;
        SLOT_IN[1] = STORM_TABLE[g + 1] - pz;
        SLOT_IN[2] = age;
        SLOT_IN[3] = STORM_TABLE[g + 7];
        stormSlotNum();
        const score = SLOT_OUT[0] > 0 ? SLOT_OUT[0] : -1 - SLOT_OUT[2];
        if (score > best) {
          best = score;
          TEXEL_OUT[1] = age;
          TEXEL_OUT[2] = SLOT_OUT[0];
          TEXEL_OUT[3] = SLOT_OUT[1];
        }
        // Part 4: the life page, the largest over the storms whose core reaches the texel of each of k times Growing, Dying and the
        // rain phase, and k (each storm's own life by its own ceiling share: the map's compute's, line for line). The largest of each,
        // never the giving storm's alone: where two storms' cores meet the winner changes, and its strengths would jump there.
        if (SLOT_OUT[0] > 0) {
          const k = SLOT_OUT[0];
          LIFE_IN[0] = age;
          LIFE_IN[1] = STORM_TABLE[g + 4];
          LIFE_IN[2] = U[G0 + 3];
          LIFE_IN[3] = U[G1];
          LIFE_IN[4] = U[G2];
          stormLifeNum();
          TEXEL_LIFE[0] = Math.max(TEXEL_LIFE[0], k * LIFE_OUT[0]);
          TEXEL_LIFE[1] = Math.max(TEXEL_LIFE[1], k * LIFE_OUT[1]);
          TEXEL_LIFE[2] = Math.max(TEXEL_LIFE[2], k * LIFE_OUT[2]);
          TEXEL_LIFE[3] = Math.max(TEXEL_LIFE[3], k);
        }
      }
    }
  }
}

/**
 * The slice read as the march's one bilinear tap reads it, at a place `READ_IN[1]`, `READ_IN[2]` metres from the camera in layer
 * `READ_IN[0]`, with the frame's ring plan `plan` (the far ring's: the texels' middles about the place, each the twin's, weighed as the
 * sampler weighs them), into `READ_OUT` (shape, age, k, kd), and part 4's life page so into `READ_LIFE` (k times Growing, Dying and the
 * rain phase, and k). The rain's gate and the console's read it so; nought in a layer that is no storm layer. Fields read; allocates
 * nothing.
 */
export const READ_IN = new Float64Array(3);
export const READ_OUT = new Float64Array(4);
export const READ_LIFE = new Float64Array(4);
const READ_W = new Float64Array(3);
export function stormReadKept(plan: Float64Array): void {
  const l = READ_IN[0] | 0;
  READ_OUT[0] = 0;
  READ_OUT[1] = 0;
  READ_OUT[2] = 0;
  READ_OUT[3] = 0;
  READ_LIFE[0] = 0;
  READ_LIFE[1] = 0;
  READ_LIFE[2] = 0;
  READ_LIFE[3] = 0;
  if (!(STORM_SLICE_U[l * 8 + 6] > 0.5)) return;
  const o = (l * 2 + 1) * RING_FLOATS;
  const tex = STORM_SLICE_TEXEL;
  const u = (READ_IN[1] + plan[o]) / tex - 0.5;
  const v = (READ_IN[2] + plan[o + 1]) / tex - 0.5;
  const i0 = Math.floor(u);
  const j0 = Math.floor(v);
  const fu = u - i0;
  const fv = v - j0;
  TEXEL_IN[0] = l;
  // The four texels' middles about the place, each by its own weight (written out: no number across a call, no choice of fractions).
  READ_W[0] = (1 - fu) * (1 - fv);
  TEXEL_IN[1] = (i0 + 0.5) * tex - plan[o];
  TEXEL_IN[2] = (j0 + 0.5) * tex - plan[o + 1];
  stormTexelKept();
  readAdd();
  READ_W[0] = fu * (1 - fv);
  TEXEL_IN[1] = (i0 + 1.5) * tex - plan[o];
  stormTexelKept();
  readAdd();
  READ_W[0] = fu * fv;
  TEXEL_IN[2] = (j0 + 1.5) * tex - plan[o + 1];
  stormTexelKept();
  readAdd();
  READ_W[0] = (1 - fu) * fv;
  TEXEL_IN[1] = (i0 + 0.5) * tex - plan[o];
  stormTexelKept();
  readAdd();
}
function readAdd(): void {
  const w = READ_W[0];
  READ_OUT[0] += TEXEL_OUT[0] * w;
  READ_OUT[1] += TEXEL_OUT[1] * w;
  READ_OUT[2] += TEXEL_OUT[2] * w;
  READ_OUT[3] += TEXEL_OUT[3] * w;
  READ_LIFE[0] += TEXEL_LIFE[0] * w;
  READ_LIFE[1] += TEXEL_LIFE[1] * w;
  READ_LIFE[2] += TEXEL_LIFE[2] * w;
  READ_LIFE[3] += TEXEL_LIFE[3] * w;
}

/**
 * The storm's least allowance at a place of layer `READ_IN[0]` (`READ_IN[1]`, `READ_IN[2]` metres from the camera), into `LEAST_OUT[0]`:
 * "Storm core fill" times the slice's core weight there as the card's tap reads it (`stormReadKept`), nought in a layer that is no storm
 * layer. The map's rings take the larger of their cut cover and this, the card's (`cloudMapGpu.ts`' texel graph) and the twin's
 * (`cloudMap.ts`' `evalTexel`) alike, so the view samples, every light step and the player's rain read a storm core's allowance in the
 * cover they read already: the storm's core costs a light step nothing. Part 4: and the storm's wetness there into `LEAST_OUT[1]`, k
 * times its rain phase (the life page's z), which the rings write as the place's wetness where it is the larger (so the view samples,
 * every light step, Raining's strength and the player's rain read it in the wetness they read already). Both read off the life page, as
 * the card's rings read them in one tap (its w is page one's k, the same number). Fields read; allocates nothing.
 */
export const LEAST_OUT = new Float64Array(2);
export function stormLeastKept(plan: Float64Array): void {
  LEAST_OUT[0] = 0;
  LEAST_OUT[1] = 0;
  const l = READ_IN[0] | 0;
  if (!(STORM_SLICE_U[l * 8 + 6] > 0.5)) return;
  stormReadKept(plan);
  LEAST_OUT[0] = STORM_SLICE_U[G1 + 3] * READ_LIFE[3];
  LEAST_OUT[1] = READ_LIFE[2];
}

/**
 * The slice's twin over one layer's whole page, as the card keeps it wrapped in the layer's frame (texel (i, j) of storage, its canonical
 * place the far ring's `relOfStore`), four numbers a texel: the tests' and the check's (off the frame's path; allocates its answer). Part
 * 4: `life` true answers the layer's life page instead.
 */
export function stormSliceTwin(plan: Float64Array, layer: number, life = false): Float64Array {
  const src = life ? TEXEL_LIFE : TEXEL_OUT;
  const N = STORM_SLICE_SIZE;
  const out = new Float64Array(N * N * 4);
  const o = (layer * 2 + 1) * RING_FLOATS;
  const bx = plan[o + 20];
  const bz = plan[o + 21];
  for (let j = 0; j < N; j++) {
    const tz = ((((j - bz + N / 2) % N) + N) % N) - N / 2;
    for (let i = 0; i < N; i++) {
      const tx = ((((i - bx + N / 2) % N) + N) % N) - N / 2;
      TEXEL_IN[0] = layer;
      TEXEL_IN[1] = (tx + 0.5) * STORM_SLICE_TEXEL - plan[o];
      TEXEL_IN[2] = (tz + 0.5) * STORM_SLICE_TEXEL - plan[o + 1];
      stormTexelKept();
      const at = (j * N + i) * 4;
      out[at] = src[0];
      out[at + 1] = src[1];
      out[at + 2] = src[2];
      out[at + 3] = src[3];
    }
  }
  return out;
}

/**
 * How many slots a texel at the starts and at the dials' ends reads (the report's): the cells about it within the reach (5 or 6 a side by
 * where it stands in its cell, held to 13), two slots each. `reachM` the reach in metres, `side` a cell's.
 */
export function stormSlotsPerTexel(reachM: number, side: number): { reachCells: number; leastSide: number; mostSide: number; least: number; most: number } {
  const rho = Math.min(STORM_REACH_CELLS, reachM / side);
  let lo = 1e9;
  let hi = 0;
  for (let k = 0; k < 1000; k++) {
    const f = (k + 0.5) / 1000;
    const n = Math.floor(f + rho) - Math.floor(f - rho) + 1;
    lo = Math.min(lo, n);
    hi = Math.max(hi, n);
  }
  return { reachCells: rho, leastSide: lo, mostSide: hi, least: lo * lo * STORM_SLOTS, most: hi * hi * STORM_SLOTS };
}

/**
 * The half-float a texel's channel is kept as on the card (`rgba16float`: 11 bits of mantissa, rounded to the nearest even), the tests'
 * read of a twin as the card stores it. Not the frame's.
 */
export function half(x: number): number {
  if (!Number.isFinite(x) || x === 0) return x;
  const a = Math.abs(x);
  const e = Math.max(Math.floor(Math.log2(a)), -14);
  const step = 2 ** (e - 10);
  let q = Math.round(a / step);
  // (ties to even)
  if (Math.abs(a / step - Math.trunc(a / step) - 0.5) < 1e-12 && q % 2 === 1) q -= 1;
  return Math.sign(x) * q * step;
}
