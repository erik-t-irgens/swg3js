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
// Part 5 (the anvil) and part 6 (its skin), with his notes of 4 December (the broad base, the ring of cumulus, the rain under them), make
// the pages (where the code and the brief differ the code's word stands, and the report says so):
//   page one (2l):     x the anvil's egg (the largest over the storms that have met their ceiling: 1 - the distance in the storm's egg, its
//                        presence grown in over "Anvil grows in" and faded over lingering by "Anvil fades as it lingers"), y the broad
//                        base's weight kb (the largest: the march reads page two only where it or the egg is over nought), z k, w kd with the overshoot's dome
//                        (k times how far under the layer's storm top the core's top stands, the dome raising it over the ceiling: so the
//                        core's own column carries the dome and the anvil's lid is the larger of the ceiling and the column's top). The age
//                        is no longer stored (nothing on the card read it); the twin keeps it for the console (`TEXEL_AGE`).
//   page two (2l + 1): x kb (a soft spot of "Base width" times the storm's radius, living as the core lives) times how far under the
//                        layer's storm top the base's top stands (a share "Base height" of the storm's height over the layer's base), y the
//                        body under a lingering anvil (the largest of egg times Dying: part 6's softening), zw part 6's stretch: the winning anvil's axis times the texel's distance along it from the
//                        core (metres), times the margin of the winning egg over the next (so the stretch fades where two eggs meet):
//                        linear inside one storm, so the sampler's blend is exact there.
//   the life page:     x, y, z as part 4 made them, z now also the ring's and the base's lighter rain ("Rain under the base and ring"
//                        times the rain phase times their weight), w the least allowance itself: "Storm core fill" times the largest of
//                        k, kb and the ring's weight (part 4 kept k there and the rings multiplied by the fill; the fill is applied here
//                        now, so the ring of cumulus and the base are laid by the same one tap).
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
import { STORM_ANVIL, STORM_LAYERS, STORM_LAYER_FLOATS, STORM_ONLY, STORM_SPEED_LIFE, STORM_STRETCH_KM, STORM_TUNE } from './cloudStorm.ts';
import { STORM_CELLS_MOST, STORM_FRAME_IN, STORM_IN, STORM_IN_FLOATS, STORM_REACH_CELLS, STORM_SLOTS, STORM_SLOT_FLOATS, STORM_STATE, STORM_TABLE } from './cloudStormTable.ts';

/**
 * The slice's pages: two a layer (page 2l the storm's numbers above, 2l + 1 part 6's), then part 4's life page of each layer after them
 * all (`STORM_LIFE_PAGE0 + l`), so the first two keep their places.
 */
export const STORM_LIFE_PAGE0 = 2 * CLOUD_LAYER_MAX;
/**
 * Row 24a's item 7, the storm light gate: a fourth page a layer after the life pages (`STORM_GATE_PAGE0 + l`; the second is full since part 6),
 * per texel x one where some storm's cloud (its core, broad base, ring of cumulus or anvil) stands within the gate's reach of the texel's
 * middle, else nought, and y one where the layer is a deck of its own (nought a storm deck, `STORM_ONLY`), the same in every texel. The march
 * reads it once a lit sample in a storm layer, at the sample's own map place: where it reads nought, no light step of that layer can meet
 * the storm's cloud, so a storm deck's steps are skipped and a deck of its own is met by its own top (`cloudMarch.ts`' light steps).
 */
export const STORM_GATE_PAGE0 = 3 * CLOUD_LAYER_MAX;
export const STORM_SLICE_PAGES = 4 * CLOUD_LAYER_MAX;
/**
 * The gate's numbers: [0] its reach (metres: how far a light step's map read can stand from the lit sample's, through the cover's filters,
 * `stormGateReachKept`'s), [1] metres taken off it and [2] the anvil's term (1; nought leaves the anvil out): the proof's two mutations
 * (`__debug.clouds({ gate })`), nought and one in play.
 */
export const STORM_GATE = new Float64Array([0, 0, 1]);
/** The reach and the anvil's term the slice was last written with (a change writes it whole: every texel's lane at once). */
const GATE_WAS = new Float64Array(2);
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
 *   g2   = part 4's: (one over "Rain comes in" (a share of the life); part 5's: the egg's half-width at the ceiling moment (half "Storm
 *           width"), the spread and the streaming in metres per share of the life since it (each speed times 7,800 s, its 130 minutes, at
 *           the scale: a storm's egg is the same at any lifetime));
 *   g3   = part 5's: ("Anvil upwind", one over "Anvil grows in", "Anvil fades as it lingers", the share of the life lingering starts at);
 *   g4   = (one over the lingering part's share, the overshoot at the scale (m), one over the dome's radius (half "Overshoot width"), one
 *           over the broad base's radius ("Base width" times half "Storm width"));
 *   g5   = his notes of 4 December: ("Base height", "Cumulus round a storm" (a whole number), the ring's distance from the core (m), one
 *           over a feeder's radius);
 *   g6   = ("Rain under the base and ring", the cosine and sine of a turn between two feeders, row 24a's item 7: the gate's reach of a storm's round
 *           parts (its spot, broad base and ring) plus the gate's reach);
 *   c[l] = (the layer's base, world y: the base's top is worked from it; item 7's: 1 a deck of its own (nought a storm deck), the gate's reach
 *           (metres), the anvil's term in the gate (1)).
 */
export const STORM_SLICE_VEC4 = 3 * CLOUD_LAYER_MAX + 7;
export const STORM_SLICE_U = new Float64Array(STORM_SLICE_VEC4 * 4);
/** A layer's floats in the slice's numbers (its a[l] and b[l]), and the lane that says it has a table window (b[l].z: 1 or nought). */
export const STORM_SLICE_LAYER_FLOATS = 8;
export const STORM_SLICE_ON = 6;
const G0 = 2 * CLOUD_LAYER_MAX * 4;
const G1 = G0 + 4;
const G2 = G1 + 4;
const G3 = G2 + 4;
const G4 = G3 + 4;
const G5 = G4 + 4;
const G6 = G5 + 4;
/** Where each layer's c[l] stands (its vec4's index): after the globals. */
export const STORM_SLICE_C0 = 2 * CLOUD_LAYER_MAX + 7;
const C0 = STORM_SLICE_C0 * 4;
/** A feeder's radius, a share of the storm's spot's radius (half "Storm width"): 0.35, a towering cumulus some 3.5 km across at the starts. Not a dial: the ring's count and distance are. */
export const STORM_FEEDER_SHARE = 0.35;
/** The margin of the winning egg over the next at which the stretch is whole (part 6: it fades to nought where two eggs meet). */
export const STORM_STRETCH_MARGIN = 0.1;
/** The stretch is kept in km on page two (cloudStorm.ts' STORM_STRETCH_KM, the march's read too). */
export { STORM_STRETCH_KM };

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
  // Part 5: the egg (`cloudStormTable.ts`' `eggInto`, in shares of the life: a speed times 130/life times the life's seconds is the speed
  // times 7,800 s whatever the life), its presence, the overshoot's dome.
  const sc = CLOUD_SCALE[0];
  const rs = 500 * T.width * sc;
  U[G2 + 1] = rs;
  U[G2 + 2] = sc * T.spread * 60 * STORM_SPEED_LIFE;
  U[G2 + 3] = sc * T.stream * 60 * STORM_SPEED_LIFE;
  U[G3] = T.upwind;
  U[G3 + 1] = 1 / Math.max(1e-6, T.anvilIn);
  U[G3 + 2] = T.anvilFade;
  U[G3 + 3] = (T.grow + T.rainOut) / s;
  U[G4] = 1 / Math.max(1e-6, T.linger / s);
  U[G4 + 1] = sc * STORM_ANVIL[0];
  U[G4 + 2] = 1 / Math.max(1, 500 * STORM_ANVIL[1] * sc);
  U[G4 + 3] = 1 / Math.max(1, rs * T.baseWidth);
  // His notes of 4 December: the broad base's height, the ring of cumulus (count, distance, a feeder's radius), its rain, a turn between feeders.
  U[G5] = T.baseHeight;
  U[G5 + 1] = Math.round(T.ring);
  U[G5 + 2] = 2 * rs * T.ringOut;
  U[G5 + 3] = 1 / Math.max(1, STORM_FEEDER_SHARE * rs);
  U[G6] = T.ringRain;
  const turn = U[G5 + 1] > 0 ? (2 * Math.PI) / U[G5 + 1] : 0;
  U[G6 + 1] = Math.cos(turn);
  U[G6 + 2] = Math.sin(turn);
  // Row 24a's item 7, the storm light gate: its reach (less debugging's mutation), and in g6.w the reach of a storm's round parts (the core's
  // spot, the broad base, the ring of cumulus's outer bound, each nought past its own) plus it; a changed reach or anvil's term writes the
  // slice whole, so no texel's lane is another frame's.
  const gr = STORM_GATE[0] - STORM_GATE[1] > 0 ? STORM_GATE[0] - STORM_GATE[1] : 0;
  let round = 1 / U[G0 + 1];
  if (1 / U[G4 + 3] > round) round = 1 / U[G4 + 3];
  if (U[G5 + 1] > 0.5 && 1.3 * U[G5 + 2] + 2 / U[G5 + 3] > round) round = 1.3 * U[G5 + 2] + 2 / U[G5 + 3];
  U[G6 + 3] = round + gr;
  if (gr !== GATE_WAS[0] || STORM_GATE[2] !== GATE_WAS[1]) STORM_SLICE_MOVED[0] = 1;
  GATE_WAS[0] = gr;
  GATE_WAS[1] = STORM_GATE[2];
  for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
    U[C0 + l * 4] = l < count ? stack[l * V] : 0;
    // (Item 7: the layer a deck of its own, the gate's reach, the anvil's term.)
    U[C0 + l * 4 + 1] = l < count && !(STORM_ONLY[l] > 0.5) ? 1 : 0;
    U[C0 + l * 4 + 2] = gr;
    U[C0 + l * 4 + 3] = STORM_GATE[2];
  }
  for (let l = 0; l < CLOUD_LAYER_MAX; l++) {
    const a = l * STORM_SLICE_LAYER_FLOATS;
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
    U[a + STORM_SLICE_ON] = 0;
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
    U[a + STORM_SLICE_ON] = 1;
    U[a + 7] = stack[l * V + 1];
  }
}

/** One slot's storm at a texel (`stormSlotOf`'s answer): the core weight, it times how far the top stands under the layer's, the distance over the spot's radius. */
export interface StormSlot<N> {
  k: N;
  kd: N;
  r: N;
  /** Part 5's broad base and ring: the core's life alone (eased in over "Storm takes hold", out over raining out), the spot left out. */
  life?: N;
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
  const life = o.mul(kin, kout);
  const k = o.mul(spot, life);
  out.k = k;
  out.kd = o.mul(k, o.max(o.sub(topL, top), o.k(0)));
  out.r = r;
  out.life = life;
  return out;
}

/** What the anvil's part of one slot at a texel is (`stormAnvilOf`'s answer). */
export interface StormAnvil<N> {
  /** The egg: 1 less the distance in the storm's egg (across over its half-width, along over its downwind or upwind length), clamped, times its presence. */
  egg: N;
  /** The overshoot's dome over the core here (metres over the storm's top, the core's column carries it). */
  lift: N;
  /** Part 6: the egg times Dying (one while lingering): how far a body under the anvil softens. */
  under: N;
  /** Part 6: the storm's axis times the texel's distance along it from the core (metres): the stretch's vector before its margin. */
  sx: N;
  sz: N;
}
/** The anvil's numbers of the frame (`STORM_SLICE_U`'s g2 to g4), by name. */
export interface StormAnvilC<N> {
  r0: N;
  spread: N;
  stream: N;
  upwind: N;
  invIn: N;
  fade: N;
  lingerFrom: N;
  invLinger: N;
  over: N;
  invDome: N;
}

/**
 * Part 5 (the anvil, study 6.2) and part 6's two: one storm's anvil at a texel, over the shape's operations (the card's compute with nodes,
 * `stormAnvilNum` its twin in line; the node tests hold the two together). `dx`, `dz` the core less the texel (metres), `age` its share of
 * its life, `cs` the share at which its top meets the ceiling (2 a failed storm: no anvil), `strength`, `ax`, `az` its axis (frozen at the
 * ceiling moment, the table's), `g`, `invR` as `stormSlotOf`'s. The egg from the ceiling moment: across, half "Storm width" plus the spread
 * times the time since; downwind that plus the streaming; upwind "Anvil upwind" times the strength times the downwind length; its value one
 * less the scaled distance, times its presence (grown in over "Anvil grows in", faded over lingering by "Anvil fades as it lingers"). The
 * dome: the overshoot times the strength times a half-sphere of half "Overshoot width" about the core, grown in with the anvil and gone as
 * the core rains out. Into `out`.
 */
export function stormAnvilOf<N>(o: ShapeOps<N>, dx: N, dz: N, age: N, cs: N, strength: N, ax: N, az: N, g: N, invR: N, c: StormAnvilC<N>, out: StormAnvil<N>): StormAnvil<N> {
  const one = o.k(1);
  const zero = o.k(0);
  const ta = o.sub(age, cs);
  const tp = o.max(ta, zero);
  const pin = o.smoothstep(zero, one, o.mul(ta, c.invIn));
  const lin = o.smoothstep(zero, one, o.mul(o.sub(age, c.lingerFrom), c.invLinger));
  const pres = o.mul(pin, o.sub(one, o.mul(c.fade, lin)));
  const R = o.add(c.r0, o.mul(c.spread, tp));
  const down = o.add(R, o.mul(c.stream, tp));
  const up = o.max(o.mul(o.mul(c.upwind, strength), down), one);
  // The texel from the core, along the axis (downwind positive) and across it.
  const al = o.sub(o.mul(o.sub(zero, dx), ax), o.mul(dz, az));
  const ac = o.add(o.mul(o.sub(zero, dz), ax), o.mul(dx, az));
  const side = o.clamp01(o.mul(al, o.k(1e20)));
  const len = o.add(up, o.mul(o.sub(down, up), side));
  const qa = o.div(ac, R);
  const qb = o.div(al, len);
  const d = o.pow(o.add(o.mul(qa, qa), o.mul(qb, qb)), o.k(0.5));
  out.egg = o.mul(o.clamp01(o.sub(one, d)), pres);
  const qd = o.mul(o.pow(o.add(o.mul(dx, dx), o.mul(dz, dz)), o.k(0.5)), c.invDome);
  const dome = o.pow(o.max(o.sub(one, o.mul(qd, qd)), zero), o.k(0.5));
  const dying = o.smoothstep(zero, one, o.mul(o.sub(age, g), invR));
  out.lift = o.mul(o.mul(o.mul(c.over, strength), dome), o.mul(pin, o.sub(one, dying)));
  out.under = o.mul(out.egg, dying);
  out.sx = o.mul(ax, al);
  out.sz = o.mul(az, al);
  return out;
}

/** `stormAnvilOf` over numbers written in line (the twin's frame path), from `ANV_IN` (dx, dz, age, cs, strength, ax, az, g, invR) and the frame's `STORM_SLICE_U`, into `ANV_OUT` (egg, lift, under, sx, sz). */
const ANV_IN = new Float64Array(9);
const ANV_OUT = new Float64Array(5);
function stormAnvilNum(): void {
  const U = STORM_SLICE_U;
  const dx = ANV_IN[0];
  const dz = ANV_IN[1];
  const age = ANV_IN[2];
  const strength = ANV_IN[4];
  const ax = ANV_IN[5];
  const az = ANV_IN[6];
  const ta = age - ANV_IN[3];
  const tp = ta > 0 ? ta : 0;
  let t = ta * U[G3 + 1];
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const pin = t * t * (3 - 2 * t);
  t = (age - U[G3 + 3]) * U[G4];
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const lin = t * t * (3 - 2 * t);
  const pres = pin * (1 - U[G3 + 2] * lin);
  const R = U[G2 + 1] + U[G2 + 2] * tp;
  const down = R + U[G2 + 3] * tp;
  const up = Math.max(U[G3] * strength * down, 1);
  const al = -dx * ax - dz * az;
  const ac = -dz * ax + dx * az;
  let side = al * 1e20;
  side = side < 0 ? 0 : side > 1 ? 1 : side;
  const len = up + (down - up) * side;
  const qa = ac / R;
  const qb = al / len;
  const d = Math.pow(qa * qa + qb * qb, 0.5);
  let e = 1 - d;
  e = e < 0 ? 0 : e > 1 ? 1 : e;
  ANV_OUT[0] = e * pres;
  const qd = Math.pow(dx * dx + dz * dz, 0.5) * U[G4 + 2];
  const dome = Math.pow(Math.max(1 - qd * qd, 0), 0.5);
  t = (age - ANV_IN[7]) * ANV_IN[8];
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dying = t * t * (3 - 2 * t);
  ANV_OUT[1] = U[G4 + 1] * strength * dome * (pin * (1 - dying));
  ANV_OUT[2] = ANV_OUT[0] * dying;
  ANV_OUT[3] = ax * al;
  ANV_OUT[4] = az * al;
}
/** The tests' handle on the twin's in-line anvil (`stormAnvilOf`'s inputs in its order, the frame's numbers read): allocates its answer. */
export function stormAnvilNumOf(dx: number, dz: number, age: number, cs: number, strength: number, ax: number, az: number, g: number, invR: number): StormAnvil<number> {
  ANV_IN[0] = dx;
  ANV_IN[1] = dz;
  ANV_IN[2] = age;
  ANV_IN[3] = cs;
  ANV_IN[4] = strength;
  ANV_IN[5] = ax;
  ANV_IN[6] = az;
  ANV_IN[7] = g;
  ANV_IN[8] = invR;
  stormAnvilNum();
  return { egg: ANV_OUT[0], lift: ANV_OUT[1], under: ANV_OUT[2], sx: ANV_OUT[3], sz: ANV_OUT[4] };
}
/** The frame's anvil numbers by name, over numbers (the tests' form of what the card's compute reads from the uniform). */
export function stormAnvilFrame(): StormAnvilC<number> {
  const U = STORM_SLICE_U;
  return { r0: U[G2 + 1], spread: U[G2 + 2], stream: U[G2 + 3], upwind: U[G3], invIn: U[G3 + 1], fade: U[G3 + 2], lingerFrom: U[G3 + 3], invLinger: U[G4], over: U[G4 + 1], invDome: U[G4 + 2] };
}

/** `stormSlotOf` over numbers written in line (the twin's frame path: a number handed to or back from a call is one made), into `SLOT_OUT`. */
const SLOT_IN = new Float64Array(10);
const SLOT_OUT = new Float64Array(4);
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
  const life = kin * kout;
  const k = spot * life;
  SLOT_OUT[0] = k;
  SLOT_OUT[1] = k * Math.max(SLOT_IN[4] - SLOT_IN[3], 0);
  SLOT_OUT[2] = r;
  SLOT_OUT[3] = life;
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
  return { k: SLOT_OUT[0], kd: SLOT_OUT[1], r: SLOT_OUT[2], life: SLOT_OUT[3] };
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
/** Parts 5 and 6, his notes of 4 December: page two (kb, kbd, the stretch x, z); the giving storm's age (the console's: no page holds it). */
export const TEXEL_TWO = new Float64Array(4);
export const TEXEL_AGE = new Float64Array(1);
/** Row 24a's item 7: the gate's page (the lane, the deck of its own's flag, 0, 0). */
export const TEXEL_GATE = new Float64Array(4);
/** The texel's runners-up (the anvil's best and next egg, its stretch; the base's best kb). */
const TX = new Float64Array(6);
export function stormTexelKept(): void {
  const U = STORM_SLICE_U;
  const l = TEXEL_IN[0] | 0;
  const px = TEXEL_IN[1];
  const pz = TEXEL_IN[2];
  const a = l * STORM_SLICE_LAYER_FLOATS;
  TEXEL_GATE[0] = 0;
  TEXEL_GATE[1] = 0;
  TEXEL_OUT[0] = 0;
  TEXEL_OUT[1] = 0;
  TEXEL_OUT[2] = 0;
  TEXEL_OUT[3] = 0;
  TEXEL_LIFE[0] = 0;
  TEXEL_LIFE[1] = 0;
  TEXEL_LIFE[2] = 0;
  TEXEL_LIFE[3] = 0;
  TEXEL_TWO[0] = 0;
  TEXEL_TWO[1] = 0;
  TEXEL_TWO[2] = 0;
  TEXEL_TWO[3] = 0;
  TEXEL_AGE[0] = 0;
  TX[0] = 0;
  TX[1] = 0;
  TX[2] = 0;
  TX[3] = 0;
  if (!(U[a + STORM_SLICE_ON] > 0.5)) return;
  const N = STORM_CELLS_MOST;
  const rho = U[G0];
  const half = U[a + 3];
  const u = (U[a] + px) * U[a + 2];
  const v = (U[a + 1] + pz) * U[a + 2];
  const lox = Math.max(Math.floor(u - rho), -half);
  const hix = Math.min(Math.floor(u + rho), half);
  const loz = Math.max(Math.floor(v - rho), -half);
  const hiz = Math.min(Math.floor(v + rho), half);
  // Row 24a's item 7: the gate's lane reads the cells the pages read about every texel within its reach, so the loop runs that much wider
  // and the pages' own numbers are worked only within their own cells (a storm past them gives them nought; the pages stay to the bit).
  const rm = U[C0 + l * 4 + 2];
  const rhoG = rho + rm * U[a + 2];
  const loxG = Math.max(Math.floor(u - rhoG), -half);
  const hixG = Math.min(Math.floor(u + rhoG), half);
  const lozG = Math.max(Math.floor(v - rhoG), -half);
  const hizG = Math.min(Math.floor(v + rhoG), half);
  TEXEL_GATE[1] = U[C0 + l * 4 + 1];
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
        const dx = STORM_TABLE[g] - px;
        const dz = STORM_TABLE[g + 1] - pz;
        const top = STORM_TABLE[g + 7];
        const strength = STORM_TABLE[g + 3];
        SLOT_IN[0] = dx;
        SLOT_IN[1] = dz;
        SLOT_IN[2] = age;
        SLOT_IN[3] = top;
        stormSlotNum();
        // Part 5: the storm's anvil here, and its core's top raised by the overshoot's dome (kd taken again with the lift).
        ANV_IN[0] = dx;
        ANV_IN[1] = dz;
        ANV_IN[2] = age;
        ANV_IN[3] = STORM_TABLE[g + 4];
        ANV_IN[4] = strength;
        ANV_IN[5] = STORM_TABLE[g + 5];
        ANV_IN[6] = STORM_TABLE[g + 6];
        ANV_IN[7] = U[G0 + 3];
        ANV_IN[8] = U[G1];
        stormAnvilNum();
        const k = SLOT_OUT[0];
        const kd = k * Math.max(U[a + 7] - top - ANV_OUT[1], 0);
        const score = k > 0 ? k : -1 - SLOT_OUT[2];
        if (score > best) {
          best = score;
          TEXEL_AGE[0] = age;
          TEXEL_OUT[2] = k;
          TEXEL_OUT[3] = kd;
        }
        // The anvil's egg and the body under it, the largest of each; the stretch the best egg's, its margin over the next.
        const egg = ANV_OUT[0];
        if (egg > TX[0]) {
          TX[1] = TX[0];
          TX[0] = egg;
          TX[2] = ANV_OUT[3];
          TX[3] = ANV_OUT[4];
        } else if (egg > TX[1]) TX[1] = egg;
        TEXEL_TWO[1] = Math.max(TEXEL_TWO[1], ANV_OUT[2]);
        // His notes of 4 December: the broad base (a soft spot of "Base width" times the storm's radius, living as the core lives, its top a
        // share "Base height" of the storm's height over the layer's base), the largest kb giving page two's pair.
        const dist = Math.pow(dx * dx + dz * dz, 0.5);
        let tb = 2 * (1 - dist * U[G4 + 3]);
        tb = tb < 0 ? 0 : tb > 1 ? 1 : tb;
        const kb = tb * tb * (3 - 2 * tb) * SLOT_OUT[3];
        if (kb > TEXEL_OUT[1]) {
          const lb = U[C0 + l * 4];
          TEXEL_OUT[1] = kb;
          TEXEL_TWO[0] = kb * Math.max(U[a + 7] - (lb + U[G5] * (top - lb)), 0);
        }
        // The ring of cumulus: "Cumulus round a storm" feeders about the core at the ring's distance, the first upwind, each turned from
        // the last by a whole turn over their count, each a little nearer or farther and to one side, coming in at its own time over the
        // storm's growth and going as the storm rains out (its own soft spot, the core's rule; the map's compute's loop line for line).
        let kr = 0;
        const nF = U[G5 + 1];
        if (nF > 0.5 && dist < 1.3 * U[G5 + 2] + 2 / U[G5 + 3]) {
          let tf = (age - U[G0 + 3]) * U[G1];
          tf = tf < 0 ? 0 : tf > 1 ? 1 : tf;
          const kout = 1 - tf * tf * (3 - 2 * tf);
          let seed = sx * 0.7548776662 + sz * 0.569840291 + s * 0.5 + strength * 0.137;
          seed -= Math.floor(seed);
          let ux = -STORM_TABLE[g + 5];
          let uz = -STORM_TABLE[g + 6];
          for (let j = 0; j < nF; j++) {
            let h1 = seed + j * 0.618034;
            h1 -= Math.floor(h1);
            let h2 = seed * 1.7 + j * 0.414214;
            h2 -= Math.floor(h2);
            const dj = U[G5 + 2] * (0.85 + 0.3 * h1);
            const sj = U[G5 + 2] * 0.3 * (h2 - 0.5);
            const fx = STORM_TABLE[g] + ux * dj - uz * sj - px;
            const fz = STORM_TABLE[g + 1] + uz * dj + ux * sj - pz;
            let ti = (age - 0.5 * U[G0 + 3] * h2) * U[G0 + 2];
            ti = ti < 0 ? 0 : ti > 1 ? 1 : ti;
            const kin = ti * ti * (3 - 2 * ti);
            const rf = Math.pow(fx * fx + fz * fz, 0.5) * (U[G5 + 3] / (0.7 + 0.6 * h1));
            let tr = 2 * (1 - rf);
            tr = tr < 0 ? 0 : tr > 1 ? 1 : tr;
            const kj = tr * tr * (3 - 2 * tr) * (kin * kout);
            if (kj > kr) kr = kj;
            const nx = ux * U[G6 + 1] - uz * U[G6 + 2];
            uz = ux * U[G6 + 2] + uz * U[G6 + 1];
            ux = nx;
          }
        }
        // Part 4: the life page, the largest over the storms whose core reaches the texel of each of k times Growing, Dying and the
        // rain phase (each storm's own life by its own ceiling share: the map's compute's, line for line), the ring's and the base's lighter
        // rain beside it, and the least allowance ("Storm core fill" times the largest of k, kb and the ring's weight). The largest of each,
        // never the giving storm's alone: where two storms' cores meet the winner changes, and its strengths would jump there.
        const kc = Math.max(k, Math.max(kb, kr));
        if (kc > 0) {
          LIFE_IN[0] = age;
          LIFE_IN[1] = STORM_TABLE[g + 4];
          LIFE_IN[2] = U[G0 + 3];
          LIFE_IN[3] = U[G1];
          LIFE_IN[4] = U[G2];
          stormLifeNum();
          TEXEL_LIFE[0] = Math.max(TEXEL_LIFE[0], k * LIFE_OUT[0]);
          TEXEL_LIFE[1] = Math.max(TEXEL_LIFE[1], k * LIFE_OUT[1]);
          TEXEL_LIFE[2] = Math.max(TEXEL_LIFE[2], Math.max(k * LIFE_OUT[2], U[G6] * LIFE_OUT[2] * Math.max(kb, kr)));
          TEXEL_LIFE[3] = Math.max(TEXEL_LIFE[3], U[G1 + 3] * kc);
        }
      }
    }
  }
  // Item 7, the gate, in a loop of its own after the pages' (the card's compute line for line): over the cells the pages read about every
  // texel within the gate's reach, one where the storm's round parts reach within the gate's reach of the texel (g6.w: their own reach
  // plus it, each nought past its own whatever the storm's life), or, once it has met its ceiling, its anvil's egg does: the egg's box
  // (along its axis from its upwind to its downwind length, across its half-width) with each side moved out by the gate's reach.
  for (let cz = lozG; cz <= hizG; cz++) {
    const sz = (mzN + cz + N) % N;
    for (let cx = loxG; cx <= hixG; cx++) {
      const sx = (mxN + cx + N) % N;
      for (let s = 0; s < STORM_SLOTS; s++) {
        const g = ((page + sz * N + sx) * STORM_SLOTS + s) * STORM_SLOT_FLOATS;
        const age = STORM_TABLE[g + 2];
        if (!(age >= 0)) continue;
        const dx = STORM_TABLE[g] - px;
        const dz = STORM_TABLE[g + 1] - pz;
        if (Math.pow(dx * dx + dz * dz, 0.5) < U[G6 + 3]) TEXEL_GATE[0] = 1;
        const gta = age - STORM_TABLE[g + 4];
        if (gta > 0 && U[C0 + l * 4 + 3] > 0.5) {
          const gR = U[G2 + 1] + U[G2 + 2] * gta;
          const gDown = gR + U[G2 + 3] * gta;
          const gUp = Math.max(U[G3] * STORM_TABLE[g + 3] * gDown, 1);
          const gAl = -dx * STORM_TABLE[g + 5] - dz * STORM_TABLE[g + 6];
          const gAc = -dz * STORM_TABLE[g + 5] + dx * STORM_TABLE[g + 6];
          if (gAl > -gUp - rm && gAl < gDown + rm && Math.abs(gAc) < gR + rm) TEXEL_GATE[0] = 1;
        }
      }
    }
  }
  TEXEL_OUT[0] = TX[0];
  let mw = (TX[0] - TX[1]) * (1 / STORM_STRETCH_MARGIN);
  mw = mw < 0 ? 0 : mw > 1 ? 1 : mw;
  TEXEL_TWO[2] = TX[2] * mw * STORM_STRETCH_KM;
  TEXEL_TWO[3] = TX[3] * mw * STORM_STRETCH_KM;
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
/** Page two as read (kb, kbd, the stretch x, z), and the giving storms' age blended as the sampler would (the console's). */
export const READ_TWO = new Float64Array(4);
export const READ_AGE = new Float64Array(1);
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
  READ_TWO[0] = 0;
  READ_TWO[1] = 0;
  READ_TWO[2] = 0;
  READ_TWO[3] = 0;
  READ_AGE[0] = 0;
  if (!(STORM_SLICE_U[l * STORM_SLICE_LAYER_FLOATS + STORM_SLICE_ON] > 0.5)) return;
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
  READ_TWO[0] += TEXEL_TWO[0] * w;
  READ_TWO[1] += TEXEL_TWO[1] * w;
  READ_TWO[2] += TEXEL_TWO[2] * w;
  READ_TWO[3] += TEXEL_TWO[3] * w;
  READ_AGE[0] += TEXEL_AGE[0] * w;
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
  if (!(STORM_SLICE_U[l * STORM_SLICE_LAYER_FLOATS + STORM_SLICE_ON] > 0.5)) return;
  stormReadKept(plan);
  // (Parts 5 and 6: the life page's w is the least allowance itself, the fill applied by the slice: the ring and the base in it too.)
  LEAST_OUT[0] = READ_LIFE[3];
  LEAST_OUT[1] = READ_LIFE[2];
}

/**
 * The slice's twin over one layer's whole page, as the card keeps it wrapped in the layer's frame (texel (i, j) of storage, its canonical
 * place the far ring's `relOfStore`), four numbers a texel: the tests' and the check's (off the frame's path; allocates its answer). Part
 * 4: `life` true answers the layer's life page instead.
 */
export function stormSliceTwin(plan: Float64Array, layer: number, life: boolean | 'two' | 'gate' = false): Float64Array {
  // (Row 24a's item 7: 'gate' the gate's page.)
  const src = life === 'gate' ? TEXEL_GATE : life === 'two' ? TEXEL_TWO : life ? TEXEL_LIFE : TEXEL_OUT;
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
