// The land's own long shadows, their rules: the two sheets of cells the answer is kept in, what a cell keeps, when a new answer is
// worked and how it takes the old one's place. Pure (no renderer, no DOM): the card's half is `src/core/gpu/landShadowGpu.ts`, the
// world's `landShadow.ts`.
//
// **What a cell keeps.** Standing over a cell and looking toward the sun, some ridge or tower is the last thing in the way. A line
// from its top down the sun's slope passes over the cell at a height: whatever is above that line is in the sun, whatever is under
// it is in the shade. So one height a cell answers for the ground, a roof, a ship and a leaf alike. Beside it stands how far off
// that ridge is, which says how soft the shade's edge is (the sun is a disc, not a point) and how fast the line climbs as the sun
// sinks, so the answer stays right between two rounds.
//
// **Two lines a cell.** What stands within `NEAR_BLOCKER` of a cell is told apart from what stands beyond it. The near shadow maps
// look that far toward the sun and no farther, so where they are drawn they know every close blocker, far more finely than a cell
// does, and the land leaves those to them and adds the far ones alone.
//
// **The sheets lie still.** They are fixed to the world and never follow the eye, so no edge moves and nothing crawls.
import * as THREE from 'three';
import type { LandSheet } from './landBlockers.ts';

/** Metres of air a mark in a height's two low bits stands for, squared times (`landBlockers.ts`): the card's walk has it from here with the rest of what a height is. */
export { AIR_UNDER } from './landBlockers.ts';

// ---------------------------------------------------------------------------------------------------------------------
// The dials.

/**
 * The owner's numbers (the debug menu's shadow page) and ours. `soft` starts at 1: the edge the real sun's disc would draw.
 * `least` at 20 m: a house of two floors shades its own street and no more, and the near maps have it.
 */
export const LAND_SHADOW_TUNE = {
  /** The land's shadows drawn. */
  on: true,
  /** The edge's softness, times the real sun's. */
  soft: 1,
  /** Landmarks (a tower, a palace, a great rock) cast onto the land. */
  landmarks: true,
  /** Metres above its own foot: a landmark lower than this casts nothing. */
  least: 20,
};
/** Each number's range: a value past it is held at its edge and said. */
export const LAND_SHADOW_RANGES = { soft: [0.25, 3], least: [5, 200] } as const;

/** Bumped by a change of what the heights are laid with (the landmarks and the least of them), for whoever must lay them again; the other two dials are read every frame. */
let version = 0;
export const landShadowVersion = (): number => version;

/**
 * Move the table in memory, as `__debug.shadowPass({ land })` and the debug menu's dials do (a switch true or false, or the dials' own
 * 'on' or 'off'); answers words for whatever was held or refused.
 */
export function tuneLandShadow(patch: Record<string, unknown>): string[] {
  const t = LAND_SHADOW_TUNE as unknown as Record<string, unknown>;
  const words: string[] = [];
  for (const k of Object.keys(patch)) {
    const v = patch[k];
    if (k === 'on' || k === 'landmarks') {
      const want = v === 'on' ? true : v === 'off' ? false : v;
      if (typeof want !== 'boolean') words.push(`${k} is on or off`);
      else if (t[k] !== want) {
        t[k] = want;
        if (k === 'landmarks') version++;
      }
      continue;
    }
    const range = (LAND_SHADOW_RANGES as Record<string, readonly [number, number]>)[k];
    if (!range) {
      words.push(`the land's shadow has no number named ${k}`);
      continue;
    }
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      words.push(`${k} must be a number`);
      continue;
    }
    const held = Math.min(range[1], Math.max(range[0], v));
    if (held !== v) words.push(`${k} held at ${held} (${range[0]} to ${range[1]})`);
    if (t[k] !== held) {
      t[k] = held;
      if (k === 'least') version++;
    }
  }
  return words;
}

// ---------------------------------------------------------------------------------------------------------------------
// The sheets.

/** The playable land's cells a side, and on Low. */
export const FINE_CELLS = 2048;
export const FINE_CELLS_LOW = 1024;
/** The land beyond: the pack's own lattice, a cell a sample. */
export const COARSE_CELLS = 768;
/** The least cell: finer than the packs' heights are, a cell would keep nothing more. */
export const CELL_LEAST = 8;

/** The cells a side of the walk's smallest node, and how many sizes of node there are, each twice the last. */
export const NODE = 8;
export const NODE_LEVELS = 5;

/** The two sheets of a world, and what the walk's list of heights holds where: each sheet's cells, then its nodes, level by level. */
export interface LandSheets {
  readonly fine: LandSheet;
  readonly coarse: LandSheet;
  /** For each sheet [cells, level 0 .. level 4]: where it starts in the list and how many stand in a row. */
  readonly at: readonly (readonly { from: number; row: number }[])[];
  /** Numbers in the list. */
  readonly count: number;
}

/** What the layout reads of a far pack's header: its two lattices, in the game's own data's frame. */
export interface PackGrids {
  fine: { x0: number; z0: number; step: number; nx: number; nz: number };
  coarse: { x0: number; z0: number; step: number; nx: number; nz: number };
}

/** A world's sheets, laid over its far pack's two lattices in the game's frame (which turns the data's x about). */
export function landSheets(h: PackGrids, centre: { x: number; z: number }, cells: number): LandSheets {
  const f = h.fine;
  const wide = Math.max(f.nx - 1, f.nz - 1) * f.step;
  const cell = Math.max(CELL_LEAST, wide / cells);
  const fine: LandSheet = { x0: centre.x - (f.x0 + (f.nx - 1) * f.step), z0: f.z0 - centre.z, n: cells, cell };
  // A cell of the land beyond stands about its own sample, so its sheet begins half a cell before the first.
  const c = h.coarse;
  const coarse: LandSheet = { x0: centre.x - (c.x0 + (c.nx - 1) * c.step) - c.step / 2, z0: c.z0 - centre.z - c.step / 2, n: COARSE_CELLS, cell: c.step };
  const at: { from: number; row: number }[][] = [];
  let count = 0;
  for (const s of [fine, coarse]) {
    const rows: { from: number; row: number }[] = [{ from: count, row: s.n }];
    count += s.n * s.n;
    for (let l = 0; l < NODE_LEVELS; l++) {
      const n = s.n / (NODE << l);
      rows.push({ from: count, row: n });
      count += n * n;
    }
    at.push(rows);
  }
  return { fine, coarse, at, count };
}

/** The heights the walk crosses, 16 bits each: the height in the upper 14, and in the two lowest how much air there is under it (`AIR_UNDER`). */
export const CODE_MOST = 65535;
export const HEIGHT_BITS = 65532;

// ---------------------------------------------------------------------------------------------------------------------
// What a cell keeps, in 32 bits: the far line's height, how far off its ridge is, and how much higher the line stands when the
// close blockers count too. The heights are cut down, never up, so what is lit is never said to be in the shade.

/** Metres toward the sun: what the near shadow maps look over, and so what is theirs to tell. */
export const NEAR_BLOCKER = 150;
export const FAR_BITS = 14;
export const DIST_BITS = 8;
export const EXTRA_BITS = 10;
export const FAR_MOST = 2 ** FAR_BITS - 1;
export const DIST_MOST = 2 ** DIST_BITS - 1;
export const EXTRA_MOST = 2 ** EXTRA_BITS - 1;
/** The ridge's distance is kept as doublings of this, over `DIST_DOUBLINGS` of them: 128 m to 32.8 km, 2.2 per cent a step. */
export const DIST_LEAST = 128;
export const DIST_DOUBLINGS = 8;
/** The most the close blockers can raise the line, metres; kept as its square root, so it is finest where it is small. */
export const EXTRA_TOP = 512;

/** A cell's 32 bits taken apart, as the card's reader takes them: for the tests and the console. */
export function unpackCell(word: number, low: number, range: number): { far: number; dist: number; all: number } {
  const far = low + ((word & FAR_MOST) / FAR_MOST) * range;
  const dist = DIST_LEAST * 2 ** ((((word >>> FAR_BITS) & DIST_MOST) / DIST_MOST) * DIST_DOUBLINGS);
  const e = (word >>> (FAR_BITS + DIST_BITS)) / EXTRA_MOST;
  return { far, dist, all: far + e * e * EXTRA_TOP };
}

/** The sun's width across the sky, radians. */
export const SUN_WIDE = 0.0093;
/** The slope of the lowest light a shadow is worked for (0.7 degrees): under it the walk would run the world's whole width for light that is all but gone. */
export const SLOPE_LEAST = 0.012;
/**
 * Cells toward the sun the reader stands before it asks. A blocker fills its whole cells, so a wall in the sun stands a cell deep in
 * its own tower; asked from a cell and a half nearer the sun, and as much higher as the light climbs over that way, it is told of
 * everything beyond and nothing of itself.
 */
export const STAND_OFF = 1.5;
/**
 * The far rings lie this much of their distance off the true ground (about a pixel). The reader lifts the place it asks for by it, or
 * their hollows would darken: every asker's, a ship's and a tower's as well, so that they stand in the same shade as the ground at
 * their foot. Its price is low shade lost far off: a dune's from a kilometre or two on. (Beside it the rings hand down how far they are
 * lowered under the near ground's edge, which is theirs alone: `landUnder`.)
 */
export const RING_ERROR = 0.0015;

// ---------------------------------------------------------------------------------------------------------------------
// The frame's numbers, as the card reads them.

/** One sun's: (the way toward it across the land x and z, its slope now, how much of its shade is drawn). */
export interface LandSunNow {
  a: THREE.Vector4;
  /** (its slope when the older answer was worked, when the newer was, 0, 0). */
  b: THREE.Vector4;
}
/** The uniforms every reader shares, written in place each frame. */
export const LAND_U = {
  /** The eye's place on the playable land's sheet, in cells from its first cell's middle (x, z); one over the cell; the cells a side. */
  fine: new THREE.Vector4(0, 0, 0, 0),
  /** The same on the land beyond. */
  coarse: new THREE.Vector4(0, 0, 0, 0),
  /** (the eye's height; 0; 0; the softness times the sun's width). */
  eye: new THREE.Vector4(0, 0, 0, SUN_WIDE),
  /** (the lowest height the older answer keeps and the range over it; the newer's two). */
  base: new THREE.Vector4(0, 1, 0, 1),
  /** (the page the older answer stands on; the newer's; how far the newer has taken over, 0 to 1; 0). */
  turn: new THREE.Vector4(0, 0, 1, 0),
  /** Metres into the view: where the close blockers begin to count, and where they count whole. */
  join: new THREE.Vector4(0, 1, 0, 0),
  suns: [
    { a: new THREE.Vector4(1, 0, 1, 0), b: new THREE.Vector4(1, 1, 0, 0) },
    { a: new THREE.Vector4(1, 0, 1, 0), b: new THREE.Vector4(1, 1, 0, 0) },
  ] as readonly [LandSunNow, LandSunNow],
};

/** Shares of the shadow distance: the near maps fade over its last quarter, so the close blockers are all in before they begin to. */
export const JOIN_FROM = 0.5;
export const JOIN_WHOLE = 0.74;

// ---------------------------------------------------------------------------------------------------------------------
// The rounds.

/**
 * How the answer is kept fresh. By time and never by frames, so 30 and 144 frames a second see the same shadows. Technical, all
 * of it: the owner's dials are above.
 */
export const LAND_ROUND = {
  /** A round is due when the tip of a hill this high has moved its shadow by a cell since the last. Metres. */
  hill: 100,
  /** No tip is taken to be farther off than this: beyond it the edge is so soft that a cell is nothing. */
  tipMost: 6000,
  /** Seconds a round takes, and the seconds the new answer is eased in over. */
  walk: 0.5,
  ease: 0.5,
  /** The same after a jump: the clock dragged by hand, the sun giving way to the moon, the first answer. */
  easeQuick: 0.12,
  /** A direction this far from the last round's is a jump, degrees. */
  jump: 0.6,
  /** The most of the whole map worked in one frame. */
  mostShare: 1 / 8,
};

/** The lights as the rounds are asked about them, written in place by the world: up to two directions toward a light, unit. */
export class LandLights {
  count = 1;
  readonly x = new Float64Array(2);
  readonly y = new Float64Array(2);
  readonly z = new Float64Array(2);
}

const IDLE = 0;
const WALK = 1;
const EASE = 2;

/**
 * When a round is worked, how much of it this frame, and how far the newest answer has taken over. Two answers are kept: while one
 * is being worked the other is the one that shows, so a half-made round is never seen; once whole it is eased in over the old, and
 * only then may the old one's room be worked over again. With the light standing still nothing is worked at all.
 *
 * Every field a frame writes a fraction into starts as one, and is put to its start in the constructor: nothing is made in a frame.
 */
export class LandRounds {
  /** What the rows are counted over: every sheet's rows, once for each light. */
  rows = 0;
  /** The playable land's cell, metres. */
  cell = 9.5;
  /** The answer that shows (or is being eased in): 0 or 1. The other is the older, or the one being worked. */
  shown = 0;
  /** Whether any answer is whole. */
  valid = false;
  /** How far the newest answer has taken over. */
  taken = 0.5;
  /** This frame's work: the rows from `from` on, `todo` of them, of the answer `into`; none at 0. */
  from = 0;
  todo = 0;
  into = 1;
  /** Rounds begun and finished, for the console. */
  begun = 0;
  finished = 0;
  /** Each answer's lights: the way across the land and the slope, per answer and light. */
  readonly ax = new Float64Array(4);
  readonly az = new Float64Array(4);
  readonly slope = new Float64Array(4);
  private phase = IDLE;
  private stale = true;
  private quick = true;
  private done = 0.5;
  private easeOver = 0.5;
  private readonly tune = LAND_ROUND;
  private readonly jumpCos: number;
  private lightCount = 0;
  /** The seconds the next step counts for, written before it is asked (a fraction handed across a call would be a number made). */
  dt = 0.5;

  constructor() {
    this.jumpCos = Math.cos((LAND_ROUND.jump * Math.PI) / 180);
    this.taken = 1;
    this.done = 0;
    this.dt = 0;
    this.easeOver = LAND_ROUND.ease;
  }

  /** A world's sheets stand, `cell` metres a cell, or have gone (`rows` 0): nothing worked before is worth anything. */
  reset(rows: number, cell: number): void {
    this.rows = rows;
    this.cell = cell;
    this.valid = false;
    this.phase = IDLE;
    this.todo = 0;
    this.taken = 1;
    this.done = 0;
    this.stale = true;
    this.quick = true;
  }

  /**
   * The heights under the walk have moved: a round is due whatever the light does. One half made runs on to its end, or a hill being
   * drawn up by hand would keep beginning it again and never show its shade; but where the whole list was laid over a new range
   * (`again`) what was worked is told in other numbers and is begun again.
   */
  landMoved(again: boolean): void {
    this.stale = true;
    if (again && this.phase === WALK) this.phase = IDLE;
  }

  private write(k: number, l: LandLights, i: number): void {
    const x = l.x[i];
    const z = l.z[i];
    const flat = Math.sqrt(x * x + z * z);
    const at = k * 2 + i;
    // Straight overhead there is no way across the land to speak of: any will do.
    this.ax[at] = flat > 1e-6 ? x / flat : 1;
    this.az[at] = flat > 1e-6 ? z / flat : 0;
    const s = flat > 1e-6 ? l.y[i] / flat : 1e6;
    this.slope[at] = Math.max(s, SLOPE_LEAST);
  }

  /** What `wayOf` answers: the way across the land (x, z) and the slope. */
  readonly way = new Float64Array(3);
  /** A light's way and slope as it stands this frame, by the same rule, into `way`. */
  wayOf(l: LandLights, i: number): void {
    const x = l.x[i];
    const z = l.z[i];
    const flat = Math.sqrt(x * x + z * z);
    const out = this.way;
    out[0] = flat > 1e-6 ? x / flat : 1;
    out[1] = flat > 1e-6 ? z / flat : 0;
    const s = flat > 1e-6 ? l.y[i] / flat : 1e6;
    // `Math.max`, for a choice between a number worked here and one kept in the module makes the first a number of its own.
    out[2] = Math.max(s, SLOPE_LEAST);
  }

  /** Whether some light's shadow tips have moved a cell since the answer `k` (0 or 1) was worked, on land as flat as the sea; and whether that is a jump. */
  private moved = false;
  private jumped = false;
  private look(l: LandLights, k: number): void {
    const o = this.way;
    const t = this.tune;
    this.moved = false;
    this.jumped = false;
    for (let i = 0; i < l.count; i++) {
      this.wayOf(l, i);
      const at = k * 2 + i;
      const sa = this.slope[at];
      const sb = o[2];
      const la = t.hill / sa < t.tipMost ? t.hill / sa : t.tipMost;
      const lb = t.hill / sb < t.tipMost ? t.hill / sb : t.tipMost;
      const dx = this.ax[at] * la - o[0] * lb;
      const dz = this.az[at] * la - o[1] * lb;
      if (dx * dx + dz * dz >= this.cell * this.cell) this.moved = true;
      // The angle between the two directions, by their own unit vectors.
      const dot = (this.ax[at] * o[0] + this.az[at] * o[1] + sa * sb) / Math.sqrt((1 + sa * sa) * (1 + sb * sb));
      if (dot < this.jumpCos) this.jumped = true;
    }
  }

  /**
   * One frame of `dt` seconds under the lights `l`: writes `from`, `todo`, `into`, `shown` and `taken`. `ready` false (no light worth
   * a shadow, the walk not yet built) works nothing and changes nothing.
   */
  step(l: LandLights, ready: boolean): void {
    const dt = this.dt;
    this.todo = 0;
    if (!ready || this.rows === 0) return;
    if (l.count !== this.lightCount) {
      this.lightCount = l.count;
      this.stale = true;
    }
    if (this.phase === EASE) {
      const t = this.taken + dt / this.easeOver;
      this.taken = t < 1 ? t : 1;
      if (t < 1) return;
      this.phase = IDLE;
    }
    if (this.phase === IDLE) {
      this.moved = false;
      this.jumped = false;
      if (this.valid) this.look(l, this.shown);
      if (!this.stale && !this.moved) return;
      this.quick = !this.valid || this.jumped;
      this.stale = false;
      this.phase = WALK;
      this.done = 0;
      this.begun++;
      this.into = this.valid ? 1 - this.shown : this.shown;
      for (let i = 0; i < l.count; i++) this.write(this.into, l, i);
    } else if (!this.quick) {
      // The light has run a jump ahead of the very round being worked: the rest of it is hurried, or a clock run fast would be waited for.
      this.look(l, this.into);
      this.quick = this.jumped;
    }
    // The share of the map this frame's time is worth, never more than the most a frame may take; a jump takes the most.
    const share = this.quick ? this.tune.mostShare : dt / this.tune.walk;
    const upTo = this.done + (share < this.tune.mostShare ? share : this.tune.mostShare) * this.rows;
    // Whole blocks of rows, as the walk's groups take them.
    const from = Math.floor(this.done / NODE) * NODE;
    let to = Math.floor(upTo / NODE) * NODE;
    if (upTo >= this.rows - 1e-6) to = this.rows;
    this.done = upTo;
    this.from = from;
    this.todo = to - from;
    if (to < this.rows) return;
    // Whole: it shows from here on, eased in over the older one.
    this.finished++;
    this.shown = this.into;
    if (!this.valid) {
      this.valid = true;
      this.taken = 1;
      this.phase = IDLE;
      return;
    }
    this.phase = EASE;
    this.taken = 0;
    this.easeOver = this.quick ? this.tune.easeQuick : this.tune.ease;
  }

  /** The whole answer in one go, behind a screen: the rows are all this frame's, and it shows at once. */
  whole(l: LandLights): void {
    this.lightCount = l.count;
    this.stale = false;
    this.phase = IDLE;
    this.into = this.shown;
    for (let i = 0; i < l.count; i++) this.write(this.into, l, i);
    this.from = 0;
    this.todo = this.rows;
    this.valid = true;
    this.taken = 1;
    this.begun++;
    this.finished++;
  }

  /** What it is about, for the console. */
  get doing(): 'nothing' | 'working' | 'easing' {
    return this.phase === WALK ? 'working' : this.phase === EASE ? 'easing' : 'nothing';
  }
}
