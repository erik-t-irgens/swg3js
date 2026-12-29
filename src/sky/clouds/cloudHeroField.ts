// A made storm's field: the whole of `heroPointOf`'s storm written ahead into one 3D picture in the storm's own frame, so that whoever draws a cloud reads it once at a
// point in place of working the rule there. This is its pure part, without a card: where its points lie (`fieldBoxInto`, `fieldPlaceOf`), what one holds
// (`fieldPointOf`: the rule itself, so the two cannot part), when it is written and how much of it in a frame (`FieldClock`), and how it is read (`fieldReadOf`,
// `fieldTurnOf`). The picture, its compute's numbers and its dispatches are `cloudHeroFieldGpu.ts`'.
//
//   - **Its frame**: the storm's core in the middle, its first side along the storm's wind, its second across it, its third up. It neither turns nor drifts: the storm
//     moves, and only its core, handed to the reader, changes. The tower's heads go round because the place our noise is read at is turned (`fieldTurnOf`).
//   - **Its points** lie close together where the tower and its low base stand (some 125 m). Outside, where only the anvil hangs, they lie on the grown anvil's own, and
//     halfway between two of those down the wind, along which it is drawn out: between its own points the anvil runs straight, so points laid on them lose nothing of it
//     there, and points laid beside them, however near, round off the thin horns of its rim. Its first row of height lies exactly where everything has closed under the
//     storm's flat base and its second exactly at the base, so that closing, thinner than a cell, is in the picture whole; the rest go evenly up to the top. The box is
//     the grown storm's, so nothing in it slides as the storm grows. Its outermost points are nought: a sampler held at its sides reads "no storm" outside, and nobody
//     tests a box.
//   - **What a point holds**: R the tower's share, finished; G and B how thick the anvil and the base are there, by the shape's own bytes, which the reader finishes; and
//     A the storm's own cloud over the point as a share of the way from there to the lid. The first three stand apart because the largest of three smooth things has
//     creases, which points this far apart would round off. The two thin sheets are left for the reader to finish because finishing closes them at one, and between a
//     closed point and an open one the picture would read under one all the way: a quarter of the anvil's wholly closed places would let the sky through.
//
// Nothing here makes anything in a frame: kept typed arrays, written in place.
import { HERO_AT, HERO_GROWN, HERO_SPAN, HERO_TUNE, HERO_VECS, heroPointOf, heroSpan, type HeroCut, type HeroHead, type HeroOps, type HeroPoint, type HeroRead, type HeroStand } from './cloudHero.ts';
import type { Lanes } from './cloudRecipe.ts';

/** The field's points: along the wind, across it, up. (Each of the first two whole groups of eight, the compute's.) */
export const FIELD_N = Object.freeze({ along: 296, across: 224, up: 112 });
/** Its card memory, megabytes: four one-byte channels a point. */
export const FIELD_MEGABYTES = (FIELD_N.along * FIELD_N.across * FIELD_N.up * 4) / 1e6;
/**
 * How many of the field's points to one of the anvil's down the wind, outside the tower: two. Grown the anvil is drawn out there to nearly twice its length (`HERO_GROWN`),
 * and on its way out its own points stand between the field's: at one to one its spreading end would be blunter than its sides.
 */
const DOWNWIND = 2;

/** The vectors the compute is handed after the storm's own (`HERO_VECS`): where the field's points lie. */
export const FIELD_BOX_VECS = 4;
/**
 * The numbers a round is written from, and the field's key: the storm's vectors as `writeHero` lays them, carried into the field's frame, then the box. What does not
 * move what is written stands at nought in them (the core, the cut, the carving, the density, the bands, the slow turn, the layer).
 *   box 0: along the wind: the first point's place, the metres between two behind the close ones, the metres between two of the close ones, the number those begin at
 *   box 1: the same across it
 *   box 2: the numbers the close ones end at, along and across; the first row a dispatch writes (never part of the key: the clock's); the metres between two before the
 *          close ones, along
 *   box 3: the foot, the base, the metres between two rows over the base; the metres between two before the close ones, across
 */
export const FIELD_NUMBERS = (HERO_VECS + FIELD_BOX_VECS) * 4;
const BOX = HERO_VECS * 4;
/** The vector whose z is the first row a dispatch writes. */
export const FIELD_FROM_AT = HERO_VECS + 2;
/** The field's numbers of the frame (`fieldNumbersInto`): what a round begun now would be written from. */
export const FIELD_NOW = new Float32Array(FIELD_NUMBERS);

/**
 * How far each number may move between what was written last and now before the whole field is written at once, by its place among the numbers: for those the storm's
 * life moves some 200 m or a tenth of it, seconds of its growing; and for the rest (sizes, widths, heights, skins, whose each piece is, the box) a metre or two, or
 * `SLIGHT` of themselves, which every slider's least step is over, and which a sky whose storms' height eases with its weather is under: that goes into the rounds, as
 * life's own moving does. So one rule covers a slider, a storm stood by hand, another storm come nearest, a page hidden for a while and a life run fast.
 */
const STEPS = new Float32Array(FIELD_NUMBERS).fill(1e-6);
const SLIGHT = 5e-4;
const METRES = 200;
const AT = HERO_AT;
for (const at of [AT.lid, AT.dome, AT.round, AT.under]) STEPS[at] = METRES;
for (const at of [AT.down, AT.upwind]) STEPS[at] = 0.02; // (one over a length)
for (const at of [AT.anvilBy, AT.baseBy, AT.anvil]) STEPS[at] = 0.1; // (shares of the whole)
STEPS[AT.wear] = 0.02; // (a share of the distance's bytes)
STEPS[AT.reveal] = 0.02; // (a share of the anvil's half-width)
for (const at of [AT.towerUp, AT.anvilUp, AT.baseUp, AT.closed, BOX + 12, BOX + 13]) STEPS[at] = 2; // (heights, metres that may lie near nought)

/** How long a round takes that is written in parts, seconds. Half a one: at the anvil's fastest its rim goes some 24 m in that, a fiftieth of its soft edge, which nobody sees as a step. */
export const FIELD_ROUND = 0.5;
/** The most rows a frame writes of a round in parts, however long the frame was: a quarter of them. */
const MOST = FIELD_N.up / 4;

/**
 * One side of the box as it is laid out (kept, so that no number crosses a call; metres): [0] how far its first point stands behind the core and [1] its last before it;
 * [2] how far to either side the close ones run; the metres between two [3] behind those and [4] before them.
 */
const SIDE = new Float64Array(5);
/** That side's points into the box from `at`, where its close ones end at `last` and the metres between two past them at `past`. What the points outside leave over stands evenly among the close ones. */
function sideInto(out: Float32Array, at: number, last: number, past: number, points: number): void {
  const behind = (SIDE[0] - SIDE[2]) / SIDE[3];
  const close = points - 1 - behind - (SIDE[1] - SIDE[2]) / SIDE[4];
  out[at] = -SIDE[0];
  out[at + 1] = SIDE[3];
  out[at + 2] = (2 * SIDE[2]) / close;
  out[at + 3] = behind;
  out[last] = behind + close;
  out[past] = SIDE[4];
}
/**
 * The box the grown storm stands in, by its sizes as the sliders have them: the anvil's own ends along and across the wind, or the tower's skin and the base's rim
 * where those reach farther. The close points hold the tower and the base; from the anvil's ends in to them the points are the anvil's own.
 */
function fieldBoxInto(s: HeroStand, shape: HeroHead, out: Float32Array): void {
  const T = HERO_TUNE;
  const { tower, anvil, base } = shape.pieces;
  heroSpan(s, HERO_GROWN, shape);
  const size = T.size * s.scale;
  const long = size * Math.max(T.anvilWidth, 0.05);
  const near = size * Math.max(tower.reach + HERO_SPAN[3] * 2 * (tower.clamp as number), base.reach * HERO_SPAN[8]);
  SIDE[2] = near;
  SIDE[0] = Math.max(near, -anvil.lo[0] * HERO_GROWN.up * long);
  SIDE[1] = Math.max(near, (anvil.lo[0] + (anvil.points[0] - 1) * anvil.step) * HERO_GROWN.down * long);
  SIDE[3] = anvil.step * HERO_GROWN.up * long;
  SIDE[4] = (anvil.step * HERO_GROWN.down * long) / DOWNWIND;
  sideInto(out, BOX, BOX + 8, BOX + 11, FIELD_N.along);
  SIDE[0] = Math.max(near, -anvil.lo[1] * long);
  SIDE[1] = Math.max(near, (anvil.lo[1] + (anvil.points[1] - 1) * anvil.step) * long);
  SIDE[3] = anvil.step * long;
  SIDE[4] = SIDE[3];
  sideInto(out, BOX + 4, BOX + 9, BOX + 15, FIELD_N.across);
  out[BOX + 12] = HERO_SPAN[5];
  out[BOX + 13] = s.base;
  out[BOX + 14] = (HERO_SPAN[6] - s.base) / (FIELD_N.up - 2);
}

/** Vectors of what a reader is handed (`FIELD_READ`). */
export const FIELD_READ_VECS = 7;
/**
 * What a reader of the field is handed, every frame:
 *   0: the core's x and z (as `writeHero`'s: from the camera in the game) and the downwind, x and z
 *   1: the texture coordinate along the wind: at the core, for a metre down it, and what the close points add for a metre; how far to either side of the core they run
 *   2: the same three across it, and the lid's top (world y)
 *   3: the texture coordinate up: for a metre over the base; the base; the foot and one over the way from there to the base
 *   4: Hero fill's cut, Hero carving, Hero wispy edges, Hero density
 *   5: half the turn at world y nought and what a metre up adds (radians); the storm's layer, its place in the stack (`FIELD_NO_LAYER` while none is drawn); what the
 *      points up the wind of the close ones add for a metre
 *   6: the storm's lowest cloud and its top (world y), for the heights the march and the light look for cloud in; one over the thickness from which the anvil is whole,
 *      and over the base's
 */
export const FIELD_READ = new Float32Array(FIELD_READ_VECS * 4);
/** The reader's vector whose z is the storm's layer, and what stands there while no storm is drawn: the number of no layer, so a reader asks the field nothing. */
export const FIELD_LAYER_AT = 5;
export const FIELD_NO_LAYER = 99;

/** One side's reading from its points in the box, into the reader's vector at `to`. */
function sideReadInto(out: Float32Array, box: number, to: number, last: number, past: number, points: number): void {
  const N = FIELD_NOW;
  // (A point's number at a place runs straight between the close ones' ends and past either: so much for a metre as past them down the wind, and what each of the other
  // two stretches has more. Across the wind both are the same.)
  const wide = 1 / N[past];
  const close = 1 / N[box + 2];
  const near = (N[last] - N[box + 3]) / (2 * close);
  out[to] = (N[box + 3] + near * close + 0.5) / points;
  out[to + 1] = wide / points;
  out[to + 2] = (close - wide) / points;
  if (to === 4) {
    out[7] = near;
    out[23] = (1 / N[box + 1] - wide) / points;
  }
}

/**
 * The field's numbers of the frame (`FIELD_NOW`) and its reader's (`FIELD_READ`), from the storm's own as `writeHero` just wrote them (`n`): the storm carried into the
 * field's frame, its core at nought and its wind along the first side. Writes over `HERO_SPAN`. Makes nothing.
 */
export function fieldNumbersInto(s: HeroStand, shape: HeroHead, n: Float32Array): void {
  const F = FIELD_NOW;
  for (let i = 0; i < BOX; i++) F[i] = n[i];
  F[AT.coreX] = 0;
  F[AT.coreZ] = 0;
  F[AT.cut] = 0;
  // The tower's turn from the wind on, in place of from the world's x.
  F[AT.turnCos] = n[AT.turnCos] * s.ax + n[AT.turnSin] * s.az;
  F[AT.turnSin] = n[AT.turnSin] * s.ax - n[AT.turnCos] * s.az;
  F[AT.band] = 0;
  F[AT.windX] = Math.sqrt(n[AT.windX] * n[AT.windX] + n[AT.windZ] * n[AT.windZ]);
  F[AT.windZ] = 0;
  // (The anvil and the base by their own thickness: the reader finishes them.)
  F[AT.anvilBy] = n[AT.anvilBy] * (shape.pieces.anvil.whole as number);
  F[AT.baseBy] = n[AT.baseBy] * (shape.pieces.base.whole as number);
  F[AT.carving] = 0;
  F[AT.wispy] = 0;
  F[AT.density] = 0;
  F[AT.foot] = 0;
  F[AT.top] = 0;
  F[AT.layer] = 0;
  F[AT.slow] = 0;
  fieldBoxInto(s, shape, F);
  const R = FIELD_READ;
  R[0] = n[AT.coreX];
  R[1] = n[AT.coreZ];
  R[2] = s.ax;
  R[3] = s.az;
  sideReadInto(R, BOX, 4, BOX + 8, BOX + 11, FIELD_N.along);
  sideReadInto(R, BOX + 4, 8, BOX + 9, BOX + 15, FIELD_N.across);
  R[11] = n[AT.lid];
  R[12] = 1 / (F[BOX + 14] * FIELD_N.up);
  R[13] = F[BOX + 13];
  R[14] = n[AT.closed];
  R[15] = n[AT.closing];
  R[16] = n[AT.cut];
  R[17] = n[AT.carving];
  R[18] = n[AT.wispy];
  R[19] = n[AT.density];
  R[20] = n[AT.slow] + n[AT.band] * n[AT.towerUp];
  R[21] = n[AT.band] * n[AT.up];
  R[22] = n[AT.layer];
  R[24] = n[AT.foot];
  R[25] = n[AT.top];
  R[26] = 1 / (shape.pieces.anvil.whole as number);
  R[27] = 1 / (shape.pieces.base.whole as number);
}

/**
 * When the field is written and how much of it in a frame, for one picture: `step` once a frame that has a storm to draw, its seconds in `dt[0]`; then `rows` rows of
 * height from `from` on are to be written (nought: none), from `numbers`, which are held from a round's beginning to its end.
 *   - Never written, or a number moved farther than its step (`STEPS`): all of it at once.
 *   - Moved by less: a round in parts, `FIELD_ROUND` seconds long.
 *   - Not moved: nothing. (A grown storm's numbers stand still to the bit.)
 */
export class FieldClock {
  readonly dt = new Float64Array(1);
  readonly numbers = new Float32Array(FIELD_NUMBERS);
  rows = 0;
  from = 0;
  /** Whether the whole of it has been written since it was made: it may be read. */
  written = false;
  /** Rounds begun in parts, and the times it was written whole at once (the report's). */
  rounds = 0;
  wholes = 0;
  private at: number = FIELD_N.up;
  private readonly due = new Float64Array(1);

  step(): void {
    const N = FIELD_NOW;
    const W = this.numbers;
    let moved = false;
    let far = !this.written;
    for (let i = 0; i < FIELD_NUMBERS; i++) {
      const d = N[i] - W[i];
      if (d === 0) continue;
      moved = true;
      const most = STEPS[i] + SLIGHT * Math.abs(W[i]);
      if (!(d <= most && d >= -most)) far = true;
    }
    this.rows = 0;
    this.from = 0;
    if (far) {
      this.take();
      this.at = FIELD_N.up;
      this.rows = FIELD_N.up;
      this.written = true;
      this.wholes++;
      return;
    }
    if (this.at >= FIELD_N.up) {
      if (!moved) return;
      this.take();
      this.at = 0;
      this.due[0] = 0;
      this.rounds++;
    }
    const D = this.due;
    D[0] += (this.dt[0] * FIELD_N.up) / FIELD_ROUND;
    if (!(D[0] <= MOST)) D[0] = MOST;
    const rows = Math.min(Math.floor(D[0]), FIELD_N.up - this.at) | 0;
    D[0] -= rows;
    this.from = this.at;
    this.rows = rows;
    this.at += rows;
  }
  private take(): void {
    for (let i = 0; i < FIELD_NUMBERS; i++) this.numbers[i] = FIELD_NOW[i];
  }
}

// ---------------------------------------------------------------------------------------------------------------------- the two rules, over numbers and nodes

/** Where point (i, j, k) of the field lies in its frame: along the wind and across it (metres from the core), and its world height. `box` its four vectors. */
export function fieldPlaceOf<N>(o: HeroOps<N>, i: N, j: N, k: N, box: readonly Lanes<N>[], out: { along: N; across: N; y: N }): void {
  // (So many steps behind the close points, so many among them, so many past them.)
  const at = (n: N, b: Lanes<N>, last: N, past: N): N => o.add(o.add(b.x, o.mul(o.min(n, b.w), b.y)), o.add(o.mul(o.sub(o.max(o.min(n, last), b.w), b.w), b.z), o.mul(o.max(o.sub(n, last), o.k(0)), past)));
  out.along = at(i, box[0], box[2].x, box[2].w);
  out.across = at(j, box[1], box[2].y, box[3].w);
  const over = o.max(o.sub(k, o.k(1)), o.k(0));
  out.y = o.add(o.add(box[3].x, o.mul(o.sub(box[3].y, box[3].x), o.min(k, o.k(1)))), o.mul(over, box[3].z));
}
/** What the four channels of a point hold: the tower's finished share, and how thick the anvil and the base are there. */
export interface FieldPoint<N> {
  tower: N;
  anvil: N;
  base: N;
  /** The storm's own cloud over the point, a share of the way from it to the lid. */
  over: N;
}
/** What point (i, j, k) holds: the rule at its place, nought in the outermost points. `h` the storm's vectors in the field's frame, then the box; `rows` the shape's table. */
export function fieldPointOf<N>(o: HeroOps<N>, keep: (name: string, v: N) => N, i: N, j: N, k: N, h: readonly Lanes<N>[], rows: readonly Lanes<N>[], read: HeroRead<N>, out: FieldPoint<N>): void {
  const at = {} as { along: N; across: N; y: N };
  fieldPlaceOf(o, i, j, k, h.slice(HERO_VECS), at);
  const y = keep('FieldY', at.y);
  const p = heroPointOf(o, keep, keep('FieldX', at.along), y, keep('FieldZ', at.across), h, rows, read, {} as HeroPoint<N>);
  const edge = (n: N, last: number): N => o.min(n, o.sub(o.k(last), n));
  const held = keep('FieldIn', o.clamp01(o.min(o.min(edge(i, FIELD_N.along - 1), edge(j, FIELD_N.across - 1)), edge(k, FIELD_N.up - 1))));
  out.tower = o.mul(p.tower, held);
  out.anvil = o.mul(p.anvil, held);
  out.base = o.mul(p.base, held);
  out.over = o.mul(o.clamp01(o.div(p.above, o.max(o.sub(h[0].z, y), o.k(1)))), held);
}

/** Half of the least the field's picture can hold two shares apart by. */
const HALF_BYTE = 0.5 / 255;
/** The field's one read: its four channels at a texture coordinate, smoothly between its points and held at its sides (the card's sampler; over numbers `heroFieldTwin.ts`', the tests'). */
export type FieldRead<N> = (u: N, v: N, w: N) => Lanes<N>;
/** What a reader makes of a point: the cut's part (`HeroCut`), and whether the noise turns there (one), or the anvil, which streams and does not turn, is the larger (nought). */
export interface FieldCut<N> extends HeroCut<N> {
  turns: N;
}
/** What the storm hands the cut whole, the same at every point, from the reader's vectors. */
export function fieldGivenInto<N>(r: readonly Lanes<N>[], out: HeroCut<N>): void {
  out.lid = r[2].w;
  out.cut = r[4].x;
  out.carve = r[4].y;
  out.wispy = r[4].z;
  out.density = r[4].w;
}
/**
 * The storm at a place by its field: `x` and `z` from the core (metres; the reader's first vector holds the core), `y` the world height, `r` the reader's vectors. One
 * read. Into `out` how much of the storm is there (`H`), its cloud over the point, and whether the noise turns; the turn itself is `fieldTurnOf`'s, for whoever finds
 * storm there.
 */
export function fieldReadOf<N>(o: HeroOps<N>, keep: (name: string, v: N) => N, x: N, y: N, z: N, r: readonly Lanes<N>[], read: FieldRead<N>, out: FieldCut<N>): void {
  const zero = o.k(0);
  const along = keep('FieldAl', o.add(o.mul(x, r[0].z), o.mul(z, r[0].w)));
  const across = keep('FieldAc', o.sub(o.mul(z, r[0].z), o.mul(x, r[0].w)));
  const near = r[1].w;
  const within = (a: N): N => o.max(o.min(a, near), o.sub(zero, near));
  const u = o.add(o.add(r[1].x, o.add(o.mul(along, r[1].y), o.mul(within(along), r[1].z))), o.mul(o.min(o.add(along, near), zero), r[5].w));
  const v = o.add(r[2].x, o.add(o.mul(across, r[2].y), o.mul(within(across), r[2].z)));
  // (Up: from the first row's middle to the second's as the storm closes under its base, and evenly over that.)
  const closed = o.clamp01(o.mul(o.sub(y, r[3].z), r[3].w));
  const w = o.add(o.mul(o.add(closed, o.k(0.5)), o.k(1 / FIELD_N.up)), o.mul(o.max(o.sub(y, r[3].y), zero), r[3].x));
  const f = read(u, v, w);
  const one = o.k(1);
  const anvil = keep('FieldAnvil', o.min(one, o.mul(f.y, r[6].z)));
  const heap = keep('FieldHeap', o.max(f.x, o.min(one, o.mul(f.z, r[6].w))));
  out.H = keep('FieldH', o.max(heap, anvil));
  out.above = keep('FieldUp', o.mul(f.w, o.max(o.sub(r[2].w, y), zero)));
  // (Inside the cloud both are whole, and the smoothed read may give a whole share back a rounding short of one: the anvil is the larger by half a byte's step or not at
  // all, or single points in there would read the other noise.)
  out.turns = o.sub(one, o.clamp01(o.mul(o.sub(o.sub(anvil, heap), o.k(HALF_BYTE)), o.k(1e20))));
}
/** How far the place our noise is read at is moved, metres along x and z, for the storm's turn and its bands. */
export interface FieldTurn<N> {
  turnX: N;
  turnZ: N;
}
/**
 * How far off its own place the noise is read at a place of the storm (`x`, `z` from the core, `y` the world height), so that it goes round the storm's middle by twice
 * `phi`, from x toward z. For a place where the storm's noise is what stands and it turns (`FieldCut.turns`): the caller asks both.
 */
export function fieldTurnOf<N>(o: HeroOps<N>, keep: (name: string, v: N) => N, x: N, y: N, z: N, r: readonly Lanes<N>[], out: FieldTurn<N>): void {
  const phi = keep('FieldPhi', o.add(r[5].x, o.mul(r[5].y, y)));
  // (Nought exactly with no turn: a card's sine of nought need not be.)
  const sn = keep('FieldSn', o.mul(o.sin(phi), o.clamp01(o.mul(o.mul(phi, phi), o.k(1e20)))));
  const cn = keep('FieldCn', o.cos(phi));
  const far = o.mul(sn, o.k(2));
  out.turnX = o.mul(far, o.sub(o.mul(cn, z), o.mul(sn, x)));
  out.turnZ = o.mul(far, o.sub(o.mul(o.sub(o.k(0), cn), x), o.mul(sn, z)));
}
