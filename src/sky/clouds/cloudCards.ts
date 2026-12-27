// The far storms' cards. A storm past the march's reach stands as a picture of itself, a card: one direction of the sky a texel, marched once
// by the clouds' own march over some frames, then laid on every frame's rays at the cloud's own distance. This file is their sums:
//
//   - the rule by which a storm passes from the march to its card (`cardShareOf` to `cardThroughOf`): over the last fifth of the march's
//     reach what is SEEN of each is shared out by its own distance, never their densities, so both stay whole storms and their sum is one;
//   - the window a card looks through (`cardWindowInto`), its place in the cards' picture (`cardPlaceInto`), and the ways between a
//     direction and a texel (`cardWayOf`, `cardAnglesOf`);
//   - the cards' own frame (`cardsStep`, `cardsInto`): which storm has one, the one being made and how far it is, and the numbers the
//     card's program and the laying read.
//
// Written over operations where the card runs the same sums (`CardOps`: plain numbers here, `cloudCardsGpu.ts`' nodes there). One card
// stands at a time; the records hold `CARD_MOST`. Off to start, and then nothing here is read by anything.
//
// Pure: no three, no DOM. The frame's part makes nothing (kept arrays, no number handed to or back from a call).
import { BAND_UNDER, CLOUD_LAYER_VEC4 } from './cloudLayers.ts';
import { CLOUD_SCALE } from './cloudScale.ts';
import { CLOUD_LOOK, SHAPE_NUM, type ShapeOps } from './cloudShape.ts';
import { STORM_ANVIL, STORM_LAYERS, STORM_LAYER_FLOATS, STORM_ONLY, STORM_TUNE } from './cloudStorm.ts';
import { LIST_REACH, MARCH_REACH, STOOD_BY_HAND, STORM_FRAME_IN, STORM_IN, STORM_IN_FLOATS, STORM_LIST, STORM_LIST_FLOATS, STORM_LIST_N, STORM_STAND } from './cloudStormTable.ts';
import { CLOUD_TUNE } from './cloudTune.ts';

/** How many cards the records and the laying hold. */
export const CARD_MOST = 24;
/** How many times a card's ray is walked, each at other places in its steps, and the mean kept: sixteen, as many as the march's fill-in takes to come round. */
export const CARD_WALKS = 16;
/** The empty texels round a card in its picture, so a filtered read at its edge meets no other card. */
export const CARD_RIM = 2;
/** The picture's squares, a card taking 1 to 4 across and 1 to 3 up. */
export const CARD_SQUARE: readonly [number, number] = [256, 128];
export const CARD_SQUARES_MOST: readonly [number, number] = [4, 3];
/** The share of the march's reach at which a storm begins to pass to its card; it ends at the reach itself. */
export const CARD_BAND_FROM = 0.8;

/**
 * The cards' numbers. `on`: 1 while they stand (0 to start). `from`: how far a storm is marched, metres, 0 the march's own storm reach at
 * this quality. `reach`: how far a storm is known of, metres: 110 km, the farthest the storms' slice (128 km each way) holds whole with
 * its anvil.
 */
export const CARD_TUNE = { on: 0, from: 0, reach: 110_000 };
/** The ray's end while a card is laid, metres: the cards' reach and the widest storm past it. */
export const CARD_END = 140_000;
/** The length a storm deck's marched cloud thins over at its reach while a card is laid, metres: none to the eye, and the mark its share of a step is known by. */
export const CARD_FADE = 0.5;
/**
 * By quality: the cards' picture, texels; the texels a degree of sky; the texels marched a frame while one is made (each some thousand steps: sixteen walks
 * of sixty over a storm at 80 km), so a card of 175,000 texels takes some 700 frames at High.
 */
export const CARD_QUALITY = {
  low: { width: 1024, height: 1024, sharp: 14, texels: 140 },
  medium: { width: 1536, height: 1024, sharp: 16, texels: 190 },
  high: { width: 2048, height: 1024, sharp: 20, texels: 240 },
  ultra: { width: 2048, height: 1024, sharp: 20, texels: 240 },
} as const;

// ------------------------------------------------------------------------------------------------ the rule

/** The operations the rule and the window's ways are written over: the shape's, and a few more (`pick`: the second where the first is over a half, as the jump's). */
export interface CardOps<N> extends ShapeOps<N> {
  exp(a: N): N;
  sqrt(a: N): N;
  sin(a: N): N;
  cos(a: N): N;
  atan2(y: N, x: N): N;
  gt(a: N, b: N): N;
  pick(c: N, a: N, b: N): N;
}
export const CARD_NUM: CardOps<number> = {
  ...SHAPE_NUM,
  exp: Math.exp,
  sqrt: Math.sqrt,
  sin: Math.sin,
  cos: Math.cos,
  atan2: Math.atan2,
  gt: (a, b) => (a > b ? 1 : 0),
  pick: (c, a, b) => (c > 0.5 ? b : a),
};

/** What is seen of a storm at distance `d` in the march: all of it to `s0`, none from `s1`, smoothly between. The rest is its card's. */
export function cardShareOf<N>(o: CardOps<N>, d: N, s0: N, s1: N): N {
  const u = o.clamp01(o.div(o.sub(s1, d), o.sub(s1, s0)));
  return o.mul(o.mul(u, u), o.sub(o.k(3), o.mul(o.k(2), u)));
}
/** What is seen of a march's step whose cloud is storm by the share `q`, the storm's own share there `s`. */
export function cardSeenOf<N>(o: CardOps<N>, q: N, s: N): N {
  return o.sub(o.k(1), o.mul(q, o.sub(o.k(1), s)));
}
/**
 * What a step at distance `t`, of optical depth `depth` and storm by the share `q`, leaves of what gets through to the nearest card
 * (`dn`): the whole of the step up to the band's start `s0`, all but its storms past it (the band's storms are the card's own cloud), and
 * nothing from the card on.
 */
export function cardClearOf<N>(o: CardOps<N>, t: N, dn: N, s0: N, q: N, depth: N): N {
  const own = o.pick(o.gt(t, s0), depth, o.mul(depth, o.sub(o.k(1), q)));
  return o.pick(o.gt(dn, t), o.k(1), o.exp(o.sub(o.k(0), own)));
}
/** The cards along one ray, near to far: their light `C`, their cover `W`, their distance by cover `D`, what they let through whole `P`, the nearest one's distance `dn`. */
export interface CardSums<N> {
  C: N;
  W: N;
  D: N;
  P: N;
  dn: N;
}
/** A card's cover under this counts for no distance: a thousandth, under what a picture of 255 steps shows. */
export const CARD_LEAST = 1e-3;
/**
 * The next card along a ray added to `S`: its light `l` (already times its cover), its cover `a`, its distance `d` on this ray, the march's
 * own share there `s`. It counts by what the march leaves, and hides those behind it by its whole cover.
 */
export function cardOnto<N>(o: CardOps<N>, S: CardSums<N>, l: N, a: N, d: N, s: N): CardSums<N> {
  const q = o.mul(S.P, o.sub(o.k(1), s));
  const w = o.mul(q, a);
  const near = o.mul(o.gt(w, o.k(CARD_LEAST)), o.gt(S.dn, d));
  return { C: o.add(S.C, o.mul(l, q)), W: o.add(S.W, w), D: o.add(S.D, o.mul(w, d)), P: o.mul(S.P, o.sub(o.k(1), a)), dn: o.pick(near, S.dn, d) };
}
/** What gets through a ray: `G` what the march's steps hid, `Tn` what gets through to the nearest card, `W` the cards' cover. */
export function cardThroughOf<N>(o: CardOps<N>, G: N, Tn: N, W: N): N {
  return o.max(o.k(0), o.sub(o.sub(o.k(1), G), o.mul(Tn, W)));
}

// ------------------------------------------------------------------------------------------------ the window

/**
 * A card's frame: `f` toward the middle of its storm, `r` level and to the right, `u` up from both. A direction's place in it is two
 * angles: `a` round from `f` toward `r`, and `e` up toward `u`; texels lie evenly by them.
 */
export interface CardFrame<N> {
  f: readonly [N, N, N];
  r: readonly [N, N, N];
  u: readonly [N, N, N];
}
/** The frame of a card whose storm lies level toward (`hx`, `hz`), its middle `c`, `s` the cosine and sine of its height over level. */
export function cardFrameOf<N>(o: CardOps<N>, hx: N, hz: N, c: N, s: N): CardFrame<N> {
  const zero = o.k(0);
  const m = o.sub(zero, s);
  return { f: [o.mul(hx, c), s, o.mul(hz, c)], r: [o.sub(zero, hz), zero, hx], u: [o.mul(hx, m), c, o.mul(hz, m)] };
}
const dot3 = <N>(o: CardOps<N>, a: readonly [N, N, N], x: N, y: N, z: N): N => o.add(o.add(o.mul(a[0], x), o.mul(a[1], y)), o.mul(a[2], z));
/** The direction at the angles (`a`, `e`) of a frame. */
export function cardWayOf<N>(o: CardOps<N>, B: CardFrame<N>, a: N, e: N): [N, N, N] {
  const ce = o.cos(e);
  const x = o.mul(o.cos(a), ce);
  const y = o.mul(o.sin(a), ce);
  const z = o.sin(e);
  const at = (i: 0 | 1 | 2): N => o.add(o.add(o.mul(B.f[i], x), o.mul(B.r[i], y)), o.mul(B.u[i], z));
  return [at(0), at(1), at(2)];
}
/** The angles of a place (`x`, `y`, `z`) seen from the frame's eye: `cardWayOf` the other way. */
export function cardAnglesOf<N>(o: CardOps<N>, B: CardFrame<N>, x: N, y: N, z: N): [N, N] {
  const vf = dot3(o, B.f, x, y, z);
  const vr = dot3(o, B.r, x, y, z);
  return [o.atan2(vr, vf), o.atan2(dot3(o, B.u, x, y, z), o.sqrt(o.add(o.mul(vf, vf), o.mul(vr, vr))))];
}

/**
 * What a window is worked from, metres, places from the eye that makes the card: the storm's core, its foot and top, how far its body
 * reaches (the broad base and the ring of heaps round it), its anvil (its underside, its half-width and its lengths along `ax`, `az`,
 * nought where none stands), and how far its cloud leans with each metre of height over `base`.
 */
export class CardWindowIn {
  x = 0.5;
  z = 0.5;
  foot = 0.5;
  top = 0.5;
  body = 0.5;
  under = 0.5;
  half = 0.5;
  down = 0.5;
  up = 0.5;
  ax = 0.5;
  az = 0.5;
  leanX = 0.5;
  leanZ = 0.5;
  base = 0.5;
}
/** A card's window: its frame, the angles it starts at (left, top), its size in angles, and the level circle round all of it (from the eye). */
export class CardWindow {
  hx = 0.5;
  hz = 0.5;
  c = 0.5;
  s = 0.5;
  a0 = 0.5;
  e1 = 0.5;
  da = 0.5;
  de = 0.5;
  cx = 0.5;
  cz = 0.5;
  r = 0.5;
}
/** The places the window is worked from: 48 round each of the storm's rims. */
const RIM = 48;
/** What the window leaves round those places: 4% of a rim's own reach (the rims are soft, and warped by some hundreds of metres). */
const RIM_OUT = 1.04;
/** ...and as much sky, radians: half a degree. */
const SKY_OUT = Math.PI / 360;
const PTS = new Float64Array(5 * RIM * 3);
/** The window of a storm (`I`) seen from the eye, into `W`: every place of its body and its anvil lies inside, wherever the eye stands but within them. */
export function cardWindowInto(I: Readonly<CardWindowIn>, W: CardWindow): void {
  let n = 0;
  const put = (x: number, y: number, z: number): void => {
    // (A cloud over the base stands downwind of where the map holds it.)
    const h = Math.max(0, y - I.base);
    PTS[n * 3] = I.x + x + I.leanX * h;
    PTS[n * 3 + 1] = y;
    PTS[n * 3 + 2] = I.z + z + I.leanZ * h;
    n++;
  };
  const anvil = I.down > 0;
  for (let k = 0; k < RIM; k++) {
    const t = (2 * Math.PI * k) / RIM;
    const c = Math.cos(t);
    const s = Math.sin(t);
    for (const y of [I.foot, I.top]) put(I.body * RIM_OUT * c, y, I.body * RIM_OUT * s);
    if (anvil) {
      // (Its lengths along the axis and across it.)
      const l = (c > 0 ? I.down : I.up) * c * RIM_OUT;
      const w = I.half * s * RIM_OUT;
      for (const y of [I.under, I.top]) put(l * I.ax - w * I.az, y, l * I.az + w * I.ax);
    }
  }
  // The level circle round all of it: about the middle of its rims' box.
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (let i = 0; i < n; i++) {
    x0 = Math.min(x0, PTS[i * 3]);
    x1 = Math.max(x1, PTS[i * 3]);
    z0 = Math.min(z0, PTS[i * 3 + 2]);
    z1 = Math.max(z1, PTS[i * 3 + 2]);
  }
  W.cx = (x0 + x1) / 2;
  W.cz = (z0 + z1) / 2;
  let r2 = 0;
  for (let i = 0; i < n; i++) r2 = Math.max(r2, (PTS[i * 3] - W.cx) ** 2 + (PTS[i * 3 + 2] - W.cz) ** 2);
  W.r = Math.sqrt(r2);
  // The frame: turned to the middle of the circle, and raised to the middle of the heights its places stand at in that upright plane
  // (past straight up where an anvil reaches over the eye, so its far rim is still in front of the frame).
  const hl = Math.sqrt(W.cx * W.cx + W.cz * W.cz);
  W.hx = hl > 1 ? W.cx / hl : 1;
  W.hz = hl > 1 ? W.cz / hl : 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) {
    const v = Math.atan2(PTS[i * 3 + 1], PTS[i * 3] * W.hx + PTS[i * 3 + 2] * W.hz);
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const mid = (lo + hi) / 2;
  W.c = Math.cos(mid);
  W.s = Math.sin(mid);
  const B = cardFrameOf(CARD_NUM, W.hx, W.hz, W.c, W.s);
  let a0 = Infinity;
  let a1 = -Infinity;
  let e0 = Infinity;
  let e1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const [a, e] = cardAnglesOf(CARD_NUM, B, PTS[i * 3], PTS[i * 3 + 1], PTS[i * 3 + 2]);
    a0 = Math.min(a0, a);
    a1 = Math.max(a1, a);
    e0 = Math.min(e0, e);
    e1 = Math.max(e1, e);
  }
  W.a0 = Math.max(-Math.PI, a0 - SKY_OUT);
  W.da = Math.min(Math.PI, a1 + SKY_OUT) - W.a0;
  W.e1 = Math.min(Math.PI / 2, e1 + SKY_OUT);
  W.de = W.e1 - Math.max(-Math.PI / 2, e0 - SKY_OUT);
}

// ------------------------------------------------------------------------------------------------ the places in the picture

/** The squares taken, 1 each, eight a row; `CARD_AT` the place found, in squares (minus one: none). */
export const CARD_TAKEN = new Uint8Array(64);
export const CARD_AT = new Int32Array(2);
/** The first place `nx` by `ny` squares lie free in a picture of `sx` by `sy`, into `CARD_AT`, and taken. */
export function cardPlaceInto(nx: number, ny: number, sx: number, sy: number): void {
  CARD_AT[0] = -1;
  CARD_AT[1] = -1;
  for (let y = 0; y + ny <= sy; y++) {
    for (let x = 0; x + nx <= sx; x++) {
      let free = true;
      for (let j = 0; j < ny && free; j++) for (let i = 0; i < nx && free; i++) if (CARD_TAKEN[(y + j) * 8 + x + i] > 0) free = false;
      if (!free) continue;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) CARD_TAKEN[(y + j) * 8 + x + i] = 1;
      CARD_AT[0] = x;
      CARD_AT[1] = y;
      return;
    }
  }
}
/** The order cards are laid in, near to far: the numbers of the `n` cards whose distances stand in `d`, into `out`. */
export function cardOrderInto(d: Float64Array, n: number, out: Int32Array): void {
  for (let i = 0; i < n; i++) {
    let j = i;
    while (j > 0 && d[out[j - 1]] > d[i]) {
      out[j] = out[j - 1];
      j--;
    }
    out[j] = i;
  }
}

// ------------------------------------------------------------------------------------------------ the cards themselves

/** One card's numbers in `CARDS`. */
export const CARD_FLOATS = 32;
/** 0 none, 1 being made, 2 whole. */
export const K_STATE = 0;
export const K_LAYER = 1;
/** Its storm's core in its layer's own drifting frame, x and z: it stands there for all its life. */
export const K_CORE = 2;
/** The eye it was made from: x and z from the core, and y in the world. */
export const K_EYE = 4;
/** The window's frame: the level way to its middle, x and z, and the cosine and sine of its height. */
export const K_WAY = 7;
/** Its left and top angles, and the texels a radian. */
export const K_A0 = 11;
export const K_E1 = 12;
export const K_SHARP = 13;
/** Its texels across and up, and where the first of them lies in the picture. */
export const K_W = 14;
export const K_H = 15;
export const K_X = 16;
export const K_Y = 17;
/** Its squares: the first, and how many. */
export const K_SQ = 18;
/** How far its storm's core stood from the eye that made it. */
export const K_FAR = 22;
/** The level circle round its storm: its middle from the core, and its radius; its foot and top (world y). */
export const K_RING = 23;
export const K_R = 25;
export const K_FOOT = 26;
export const K_TOP = 27;
/** How many of its rows are drawn whole (its rims' among them), its storm's age when it was begun, how far its core stands now, and how far along its next rows are. */
export const K_ROWS = 28;
export const K_AGE = 29;
export const K_NOW = 30;
export const K_COLS = 31;
/** The cards laid (one, in this build), and after them the one being made: drawn into a place of its own, and put in the other's stead at once when whole. */
export const CARDS = new Float64Array((CARD_MOST + 1) * CARD_FLOATS);
export const CARD_MAKING = CARD_MOST * CARD_FLOATS;
/**
 * `can`: whether a card can be made (the pass's: its program has landed). `lay`: whether one can be laid (every march's program that may be drawn reads
 * them). `again`: a new picture of the storm that has a card is asked for (the console's). `made`: how many have been made whole. `why`: what
 * kept the last one from being begun, in words.
 */
export const CARD_ASK = { can: false, lay: false, again: false, made: 0, why: '' };
/** [0] whether a card is laid this frame; [1] where a storm begins to pass to it, metres, [2] where it has passed; [3] its layer; [4] the eye's height, world y (the run's). */
export const CARD_NOW = new Float64Array(5);
/** What the quality gives the cards now (`CARD_QUALITY`), whole numbers; the pass writes it. */
export const CARD_SIZE = { width: 2048, height: 1024, sharp: 20, texels: 240 };

/** How far a storm is marched and how far one is known of this frame (`MARCH_REACH`, `LIST_REACH`): one number, the storm reach, without the cards. */
export function cardReaches(): void {
  MARCH_REACH[0] = CLOUD_TUNE.stormReach;
  LIST_REACH[0] = CLOUD_TUNE.stormReach;
  if (CARD_TUNE.on < 0.5) return;
  if (CARD_TUNE.from > 0) MARCH_REACH[0] = CARD_TUNE.from;
  LIST_REACH[0] = MARCH_REACH[0];
  if (CARD_TUNE.reach > LIST_REACH[0]) LIST_REACH[0] = CARD_TUNE.reach;
}

/** How far from where it stood a storm's core may be found and be the same storm, metres. */
const SAME = 1000;
/** The storm list's row of a card's storm, or minus one. */
const ROW = new Int32Array(1);
function rowInto(o: number): void {
  ROW[0] = -1;
  const l = CARDS[o + K_LAYER];
  const io = l * STORM_IN_FLOATS;
  const n = STORM_LIST_N[0];
  for (let i = 0; i < n; i++) {
    const r = i * STORM_LIST_FLOATS;
    if (STORM_LIST[r] !== l) continue;
    const x = STORM_LIST[r + 1] + STORM_FRAME_IN.camX - STORM_IN[io + 1] - CARDS[o + K_CORE];
    const z = STORM_LIST[r + 2] + STORM_FRAME_IN.camZ - STORM_IN[io + 2] - CARDS[o + K_CORE + 1];
    if (x * x + z * z < SAME * SAME) ROW[0] = i;
  }
}
/** The storm a card is for: the one stood by hand, or else the nearest listed whose core stands past the band's start; its row, or minus one. Only a storm deck's. */
function pickInto(): void {
  ROW[0] = -1;
  const hand = STORM_STAND[0] === STOOD_BY_HAND;
  let best = Infinity;
  const n = STORM_LIST_N[0];
  for (let i = 0; i < n; i++) {
    const r = i * STORM_LIST_FLOATS;
    const l = STORM_LIST[r];
    if (!(STORM_ONLY[l] > 0.5) || !(STORM_LAYERS[l * STORM_LAYER_FLOATS] > 0.5)) continue;
    const x = STORM_LIST[r + 1];
    const z = STORM_LIST[r + 2];
    let d = Math.sqrt(x * x + z * z);
    if (hand) {
      if (l !== STORM_STAND[1]) continue;
      const io = l * STORM_IN_FLOATS;
      const dx = x + STORM_FRAME_IN.camX - STORM_IN[io + 1] - STORM_STAND[2];
      const dz = z + STORM_FRAME_IN.camZ - STORM_IN[io + 2] - STORM_STAND[3];
      d = dx * dx + dz * dz;
      if (d > SAME * SAME) continue;
    } else if (d < CARD_NOW[1]) continue;
    if (d < best) {
      best = d;
      ROW[0] = i;
    }
  }
}
/** Whether a storm stands by hand and the card at `o` is another's: the one stood by hand has the card whoever had it before. */
function othersCard(o: number): boolean {
  if (STORM_STAND[0] !== STOOD_BY_HAND) return false;
  if (CARDS[o + K_LAYER] !== STORM_STAND[1]) return true;
  const x = CARDS[o + K_CORE] - STORM_STAND[2];
  const z = CARDS[o + K_CORE + 1] - STORM_STAND[3];
  return x * x + z * z > SAME * SAME;
}
const WIN_IN = new CardWindowIn();
const WIN = new CardWindow();
/** What a listed storm's window is worked from (its row, and its layer in the packed stack), into `WIN_IN`. */
export function cardStormInto(row: number, stack: Float32Array, I: CardWindowIn): void {
  const r = row * STORM_LIST_FLOATS;
  const l = STORM_LIST[r];
  const v = l * CLOUD_LAYER_VEC4 * 4;
  const T = STORM_TUNE;
  const sc = CLOUD_SCALE[0];
  const eye = CARD_NOW[4];
  I.x = STORM_LIST[r + 1];
  I.z = STORM_LIST[r + 2];
  I.base = stack[v] - eye;
  I.foot = stack[v] - Math.max(0, BAND_UNDER[0]) - eye;
  // (Its own top now and the dome that may stand over it, never past the storm layer's.)
  I.top = Math.min(STORM_LIST[r + 6] + sc * STORM_ANVIL[0] * (1 + T.differ), STORM_LAYERS[l * STORM_LAYER_FLOATS + 3]) - eye;
  I.half = STORM_LIST[r + 7];
  I.down = STORM_LIST[r + 8];
  I.up = STORM_LIST[r + 9];
  I.ax = STORM_LIST[r + 10];
  I.az = STORM_LIST[r + 11];
  if (I.down > 0) I.top = STORM_LAYERS[l * STORM_LAYER_FLOATS + 3] - eye;
  // The broad base, or the ring of heaps past it with a heap's own radius (`cloudStormSlice.ts`' feeders), whichever is the wider; and the map's warp.
  const rs = 500 * T.width * sc;
  I.body = Math.max(rs * Math.max(1, T.baseWidth), T.ring > 0 ? 2 * rs * T.ringOut + 0.5 * rs : 0) + sc * CLOUD_LOOK.warp;
  // (An anvil hangs from the ceiling to no lower than half the storm's height.)
  I.under = I.base + 0.5 * (I.top - I.base);
  // The map read's lean (`cloudMarch.ts`' `cutReadAt`): downwind by the height over the base.
  const wx = stack[v + 14];
  const wz = stack[v + 15];
  const wl = Math.hypot(wx, wz);
  const lean = wl > 1e-3 ? (CLOUD_LOOK.lean * Math.min(wl * 0.1, 2)) / wl : 0;
  I.leanX = wx * lean;
  I.leanZ = wz * lean;
}
/** A card begun for the storm of a list's row: its window, its place in the picture, nothing drawn yet. Where the picture has no room for it, none. */
function begin(row: number, stack: Float32Array): void {
  cardStormInto(row, stack, WIN_IN);
  cardWindowInto(WIN_IN, WIN);
  const [qw, qh] = CARD_SQUARE;
  const sx = Math.floor(CARD_SIZE.width / qw);
  const sy = Math.floor(CARD_SIZE.height / qh);
  const mostW = Math.min(CARD_SQUARES_MOST[0], sx) * qw - 2 * CARD_RIM;
  const mostH = Math.min(CARD_SQUARES_MOST[1], sy) * qh - 2 * CARD_RIM;
  const k = Math.min((CARD_SIZE.sharp * 180) / Math.PI, (mostW - 1) / WIN.da, (mostH - 1) / WIN.de);
  const w = Math.min(mostW, Math.ceil(WIN.da * k) + 1);
  const h = Math.min(mostH, Math.ceil(WIN.de * k) + 1);
  const nx = Math.ceil((w + 2 * CARD_RIM) / qw);
  const ny = Math.ceil((h + 2 * CARD_RIM) / qh);
  CARD_TAKEN.fill(0);
  if (CARDS[K_STATE] > 1.5) for (let j = 0; j < CARDS[K_SQ + 3]; j++) for (let i = 0; i < CARDS[K_SQ + 2]; i++) CARD_TAKEN[(CARDS[K_SQ + 1] + j) * 8 + CARDS[K_SQ] + i] = 1;
  cardPlaceInto(nx, ny, sx, sy);
  if (CARD_AT[0] < 0) {
    CARD_ASK.why = `no ${nx} by ${ny} squares free for it in the picture`;
    return;
  }
  const C = CARDS;
  const o = CARD_MAKING;
  const r = row * STORM_LIST_FLOATS;
  const l = STORM_LIST[r];
  const io = l * STORM_IN_FLOATS;
  C[o + K_STATE] = 1;
  C[o + K_LAYER] = l;
  C[o + K_CORE] = WIN_IN.x + STORM_FRAME_IN.camX - STORM_IN[io + 1];
  C[o + K_CORE + 1] = WIN_IN.z + STORM_FRAME_IN.camZ - STORM_IN[io + 2];
  C[o + K_EYE] = -WIN_IN.x;
  C[o + K_EYE + 1] = CARD_NOW[4];
  C[o + K_EYE + 2] = -WIN_IN.z;
  C[o + K_WAY] = WIN.hx;
  C[o + K_WAY + 1] = WIN.hz;
  C[o + K_WAY + 2] = WIN.c;
  C[o + K_WAY + 3] = WIN.s;
  C[o + K_A0] = WIN.a0;
  C[o + K_E1] = WIN.e1;
  C[o + K_SHARP] = k;
  C[o + K_W] = w;
  C[o + K_H] = h;
  C[o + K_X] = CARD_AT[0] * qw + CARD_RIM;
  C[o + K_Y] = CARD_AT[1] * qh + CARD_RIM;
  C[o + K_SQ] = CARD_AT[0];
  C[o + K_SQ + 1] = CARD_AT[1];
  C[o + K_SQ + 2] = nx;
  C[o + K_SQ + 3] = ny;
  C[o + K_FAR] = Math.hypot(WIN_IN.x, WIN_IN.z);
  C[o + K_RING] = WIN.cx - WIN_IN.x;
  C[o + K_RING + 1] = WIN.cz - WIN_IN.z;
  C[o + K_R] = WIN.r;
  C[o + K_FOOT] = WIN_IN.foot + CARD_NOW[4];
  C[o + K_TOP] = WIN_IN.top + CARD_NOW[4];
  C[o + K_ROWS] = 0;
  C[o + K_COLS] = 0;
  C[o + K_AGE] = STORM_LIST[r + 3];
  CARD_ASK.why = '';
}
/** Every card let go, the one being made with them. */
export function cardsDrop(): void {
  CARDS[K_STATE] = 0;
  CARDS[CARD_MAKING + K_STATE] = 0;
  CARD_NOW[0] = 0;
}

/**
 * The cards' part of the run's frame, after the storm table's step: a card whose storm is gone let go, and one begun where a storm may have one and
 * has none, or where a new picture of it is asked for. `stack` the packed stack. Allocates nothing but where a card is begun.
 */
export function cardsStep(stack: Float32Array): void {
  if (CARD_TUNE.on < 0.5) {
    if (CARDS[K_STATE] > 0 || CARDS[CARD_MAKING + K_STATE] > 0) cardsDrop();
    CARD_NOW[0] = 0;
    return;
  }
  CARD_NOW[1] = CARD_BAND_FROM * MARCH_REACH[0];
  CARD_NOW[2] = MARCH_REACH[0];
  if (!CARD_ASK.can) return;
  if (CARDS[K_STATE] > 0) {
    rowInto(0);
    if (ROW[0] < 0) CARDS[K_STATE] = 0;
  }
  if (CARDS[CARD_MAKING + K_STATE] > 0) {
    rowInto(CARD_MAKING);
    if (ROW[0] < 0 || othersCard(CARD_MAKING)) CARDS[CARD_MAKING + K_STATE] = 0;
    return;
  }
  // (Another storm's card stays laid while the one stood by hand has its own made.)
  if (CARDS[K_STATE] > 0 && !othersCard(0)) {
    // (The very same storm's again: `rowInto`'s row, found above.)
    if (!CARD_ASK.again) return;
  } else pickInto();
  CARD_ASK.again = false;
  if (ROW[0] >= 0) begin(ROW[0], stack);
}

/** The frame's piece of the card being made drawn (`CARD_PIECE`): at its last it takes the other's stead at once. */
export function cardPieceDrawn(): void {
  const o = CARD_MAKING;
  CARDS[o + K_COLS] += CARD_PIECE[2];
  if (CARDS[o + K_COLS] < CARDS[o + K_W] + 2 * CARD_RIM) return;
  CARDS[o + K_COLS] = 0;
  CARDS[o + K_ROWS] += CARD_PIECE[3];
  if (CARDS[o + K_ROWS] < CARDS[o + K_H] + 2 * CARD_RIM) return;
  CARDS[o + K_STATE] = 2;
  for (let i = 0; i < CARD_FLOATS; i++) CARDS[i] = CARDS[o + i];
  CARDS[o + K_STATE] = 0;
  CARD_ASK.made++;
}
/**
 * The piece of the card being made that the frame draws, from its rims' first texel: how far along and how far down it begins, how wide and how high (none: no
 * height). `CARD_SIZE.texels` of them, in pairs of rows and of columns (the card shades two by two): a part of one pair of rows, or as many whole pairs as fit.
 */
export const CARD_PIECE = new Int32Array(4);
export function cardPieceInto(): void {
  const o = CARD_MAKING;
  CARD_PIECE[3] = 0;
  if (!(CARDS[o + K_STATE] > 0)) return;
  const wide = (CARDS[o + K_W] + 2 * CARD_RIM) | 0;
  const high = (CARDS[o + K_H] + 2 * CARD_RIM) | 0;
  const x = CARDS[o + K_COLS] | 0;
  const y = CARDS[o + K_ROWS] | 0;
  const quads = (CARD_SIZE.texels / 4) | 0;
  let w = quads > 1 ? quads * 2 : 2;
  let h = 2;
  if (x === 0 && w >= wide) h = 2 * ((w / wide) | 0);
  if (x + w > wide) w = wide - x;
  if (y + h > high) h = high - y;
  CARD_PIECE[0] = x;
  CARD_PIECE[1] = y;
  CARD_PIECE[2] = w;
  CARD_PIECE[3] = h;
}

/** The cards as the console tells them (`__debug.clouds()`' `cards`). On asking, never in a frame. */
export function cardsReport(): Record<string, unknown> {
  const km = (m: number): number => Math.round(m / 100) / 10;
  if (CARD_TUNE.on < 0.5) return { on: false, note: 'clouds({ cards: true }) puts them on: a storm past the march\'s reach stands as a card, to 110 km' };
  const C = CARDS;
  const told = (o: number): Record<string, unknown> => ({ layer: C[o + K_LAYER], madeFromKm: km(C[o + K_FAR]), age: Math.round(C[o + K_AGE] * 100) / 100, texels: [C[o + K_W], C[o + K_H]], perDegree: Math.round((C[o + K_SHARP] * Math.PI) / 18) / 10, at: [C[o + K_X], C[o + K_Y]] });
  return {
    on: true,
    marchedToKm: km(MARCH_REACH[0]),
    passesFromKm: km(CARD_BAND_FROM * MARCH_REACH[0]),
    knownToKm: km(LIST_REACH[0]),
    laid: CARD_NOW[0] > 0.5 ? { ...told(0), nowKm: km(C[K_NOW]) } : null,
    making: C[CARD_MAKING + K_STATE] > 0 ? { ...told(CARD_MAKING), rows: `${C[CARD_MAKING + K_ROWS]} of ${C[CARD_MAKING + K_H] + 2 * CARD_RIM}` } : null,
    made: CARD_ASK.made,
    waiting: CARD_ASK.can ? CARD_ASK.why || null : 'for its programs (made off the frame), or for the clouds\' fill-in, whose rays the cards are laid on',
    picture: { ...CARD_SIZE },
  };
}
/**
 * The cards set from the console: `true` or `false`, or `{ on, from, again }`: `from` how far a storm is marched, kilometres (null: the march's own storm
 * reach at this quality), `again: true` a new picture of the storm that has a card, from where the eye stands now. Words for anything refused.
 */
export function cardsSet(spec: unknown): string[] {
  if (spec === true || spec === false) {
    CARD_TUNE.on = spec ? 1 : 0;
    return [];
  }
  if (!spec || typeof spec !== 'object') return ['cards: true, false, or { on, from (km, or null for the march\'s own), again: true }'];
  const o = spec as { on?: unknown; from?: unknown; again?: unknown };
  const said: string[] = [];
  if (typeof o.on === 'boolean') CARD_TUNE.on = o.on ? 1 : 0;
  if (o.from === null) CARD_TUNE.from = 0;
  else if (typeof o.from === 'number' && o.from >= 5 && o.from <= CARD_TUNE.reach / 1000) CARD_TUNE.from = o.from * 1000;
  else if (o.from !== undefined) said.push(`cards: from ${JSON.stringify(o.from)} is no distance (5 to ${CARD_TUNE.reach / 1000} km, or null)`);
  if (o.again === true) CARD_ASK.again = true;
  return said;
}

/** Four lanes the frame writes (a vector of the card's uniforms, or a test's plain record). */
export interface CardLanes {
  x: number;
  y: number;
  z: number;
  w: number;
}
/** The vectors a card's program reads (`CARD_MAKE`), and those a card takes in the laying (`CARD_LAY`). */
export const CARD_MAKE = 6;
export const CARD_LAY = 5;
/**
 * The frame's numbers from the camera at `cam`, field by field: for the program that makes a card, `make`:
 *   [0] the level way to the window's middle (x, z), the cosine and sine of its height;
 *   [1] the eye it is made from, metres from the camera now (x, y, z), so rows drawn while the camera moves are one eye's; its layer;
 *   [2] its left and top angles, the radians a texel, how far its storm's core stands;
 *   [3] its first texel in the picture (x, y), its texels (across, up);
 *   [4] the level circle round its storm, from the camera now (x, z), its radius; the texels across the picture;
 *   [5] its foot and top, world y; the texels up the picture.
 * and for the laying, `lay`, five a card, near to far:
 *   [0] as [0] above; [1] the camera from the eye it was made from (x, y, z), its layer;
 *   [2] its left and top angles, the texels a radian, how far its storm's core stood; [3] as [3] above;
 *   [4] its layer's wind (x, z; the drift the history is moved by).
 * `now`: where a storm begins to pass to its card and where it has passed, metres; whether a card is laid; how many.
 * Answers through `CARD_NOW[0]` whether one is. Allocates nothing.
 */
export function cardsInto(cam: { readonly x: number; readonly y: number; readonly z: number }, stack: Float32Array | null, make: readonly CardLanes[], lay: readonly CardLanes[], now: CardLanes): void {
  const C = CARDS;
  now.x = CARD_NOW[1];
  now.y = CARD_NOW[2];
  now.z = 0;
  now.w = 0;
  CARD_NOW[0] = 0;
  if (CARD_TUNE.on < 0.5 || stack === null) return;
  const m = CARD_MAKING;
  if (C[m + K_STATE] > 0) {
    const io = C[m + K_LAYER] * STORM_IN_FLOATS;
    // (The core from the camera now, worked in doubles.)
    const cx = C[m + K_CORE] + STORM_IN[io + 1] - cam.x;
    const cz = C[m + K_CORE + 1] + STORM_IN[io + 2] - cam.z;
    const v0 = make[0];
    v0.x = C[m + K_WAY];
    v0.y = C[m + K_WAY + 1];
    v0.z = C[m + K_WAY + 2];
    v0.w = C[m + K_WAY + 3];
    const v1 = make[1];
    v1.x = cx + C[m + K_EYE];
    v1.y = C[m + K_EYE + 1] - cam.y;
    v1.z = cz + C[m + K_EYE + 2];
    v1.w = C[m + K_LAYER];
    const v2 = make[2];
    v2.x = C[m + K_A0];
    v2.y = C[m + K_E1];
    v2.z = 1 / C[m + K_SHARP];
    v2.w = C[m + K_FAR];
    const v3 = make[3];
    v3.x = C[m + K_X];
    v3.y = C[m + K_Y];
    v3.z = C[m + K_W];
    v3.w = C[m + K_H];
    const v4 = make[4];
    v4.x = cx + C[m + K_RING];
    v4.y = cz + C[m + K_RING + 1];
    v4.z = C[m + K_R];
    v4.w = CARD_SIZE.width;
    const v5 = make[5];
    v5.x = C[m + K_FOOT];
    v5.y = C[m + K_TOP];
    v5.z = CARD_SIZE.height;
  }
  if (!(C[K_STATE] > 1.5) || !CARD_ASK.lay) return;
  const io = C[K_LAYER] * STORM_IN_FLOATS;
  const cx = C[K_CORE] + STORM_IN[io + 1] - cam.x;
  const cz = C[K_CORE + 1] + STORM_IN[io + 2] - cam.z;
  C[K_NOW] = Math.sqrt(cx * cx + cz * cz);
  const l0 = lay[0];
  l0.x = C[K_WAY];
  l0.y = C[K_WAY + 1];
  l0.z = C[K_WAY + 2];
  l0.w = C[K_WAY + 3];
  const l1 = lay[1];
  l1.x = -cx - C[K_EYE];
  l1.y = cam.y - C[K_EYE + 1];
  l1.z = -cz - C[K_EYE + 2];
  l1.w = C[K_LAYER];
  const l2 = lay[2];
  l2.x = C[K_A0];
  l2.y = C[K_E1];
  l2.z = C[K_SHARP];
  l2.w = C[K_FAR];
  const l3 = lay[3];
  l3.x = C[K_X];
  l3.y = C[K_Y];
  l3.z = C[K_W];
  l3.w = C[K_H];
  const v = C[K_LAYER] * CLOUD_LAYER_VEC4 * 4;
  const l4 = lay[4];
  l4.x = stack[v + 14];
  l4.y = stack[v + 15];
  now.z = 1;
  now.w = 1;
  CARD_NOW[0] = 1;
  CARD_NOW[3] = C[K_LAYER];
}
