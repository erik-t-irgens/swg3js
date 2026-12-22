// The movement tools' graphs: up to four numbers of how the body moved, drawn over the last few seconds of play at the bottom
// left of the screen, on the interface's own overlay canvas (src/ui/hudCanvas.ts).
//
// Every number is kept every frame while the graphs are on, shown or not, so a graph picked later has the seconds before it. The
// ring is their own (doubles, so a place far out in a world is held to the millimetre) but for the frame's time, which the frame
// report keeps already (src/core/perf.ts) and is read from there. A frame while play is held keeps nothing: the graphs stand.
//
// A graph has fewer columns of pixels than it has frames, so each column draws the least and the most of its frames, in the order
// they came: a number that jumps for one frame shows as a line up and down, whatever the seconds shown. A column is a fixed
// piece of play's own time, not a count back from now, so a frame never wanders between two as the picture runs on. A number
// that is none (a foot's slip while it swings) breaks the line.
//
// The scale follows what is shown: out at once, and in only when a finer one has fitted for a second, so its two numbers, which
// are page elements, are seldom written.
//
// Pure arithmetic and an overlay handed in; nothing is made in a frame.
import { COL } from '../core/palette.ts';
import { FEET_SOLES } from '../player/footIk.ts';
import { LEDGE_LINES, LEDGE_NONE, LEDGE_READ } from '../player/ledge.ts';
import { PLAYER_READ } from '../player/topOutTap.ts';
import { B_X, C_DISTANCE, F_CLIP, F_SIDE, F_WEIGHT, J_ANKLE, J_PELVIS, J_SIDE, J_TOE, L_GRIP, L_PHASE, S_HEEL, S_SIDE, placeIn, type MoveSight } from '../player/moveSight.ts';
import { PEN, type PathOverlay } from './moveLines.ts';

/** What the frame report's ring is read as (`PERF`). */
export interface FrameTimes {
  /** Whether a frame is running: its own time is not in the ring yet. */
  readonly inFrame: boolean;
  /** The running frame's time, milliseconds from the frame before to it; the frames before it are in the ring. */
  readonly interval: number;
  readonly ringInterval: ArrayLike<number>;
  readonly head: number;
  readonly filled: number;
  readonly cap: number;
}

export interface GraphKind {
  readonly name: string;
  readonly unit: string;
  /** Which of a frame's numbers it draws: one line, or the left's and the right's; none for the frame's time, which is not of ours. */
  readonly lines: readonly number[];
  /** The least it spreads over, in its own unit, so a number that hardly moves is not blown up into a jagged one [ours]. */
  readonly least: number;
  /** Whether nought is always in it. */
  readonly nought: boolean;
}

// A frame's numbers, in the ring's order.
const HIPS = 0;
const SLIP = 1;
const CAMERA = 3;
const STRETCH = 4;
const KNEE = 6;
const PITCH = 8;
const GAP = 10;
const DRAWN = 11;
const HAND = 12;
const NUMBERS = 14;

/** The graphs there are; the first is none. */
export const GRAPHS: readonly GraphKind[] = [
  { name: 'nothing', unit: '', lines: [], least: 1, nought: false },
  { name: 'hip height', unit: 'cm', lines: [HIPS], least: 4, nought: false },
  { name: 'foot slip', unit: 'm/s', lines: [SLIP, SLIP + 1], least: 0.4, nought: true },
  { name: 'camera distance', unit: 'm', lines: [CAMERA], least: 0.4, nought: false },
  { name: 'leg stretch', unit: '%', lines: [STRETCH, STRETCH + 1], least: 4, nought: false },
  { name: 'knee angle', unit: 'deg', lines: [KNEE, KNEE + 1], least: 20, nought: false },
  { name: 'ankle pitch', unit: 'deg', lines: [PITCH, PITCH + 1], least: 20, nought: false },
  { name: 'capsule to hips', unit: 'cm', lines: [GAP], least: 4, nought: false },
  { name: 'drawn height', unit: 'm', lines: [DRAWN], least: 0.2, nought: false },
  { name: 'hand to lip', unit: 'cm', lines: [HAND, HAND + 1], least: 4, nought: true },
  { name: 'frame time', unit: 'ms', lines: [], least: 10, nought: true },
];
export const GRAPH_NAMES: readonly string[] = GRAPHS.map((g) => g.name);
export const FRAME_TIME = GRAPHS.findIndex((g) => g.name === 'frame time');

/** How many graphs at once. */
export const SLOTS = 4;
/** The numbers of taste, moved by the panel's dials. */
export const GRAPH_TUNE = {
  /** Seconds of play across a graph. */
  seconds: 4,
  /** A graph's size, CSS pixels. */
  width: 320,
  height: 80,
};
export const GRAPH_MOST = { seconds: 10, width: 800, height: 240 };
/** Frames kept: ten seconds at 240 a second. */
export const FRAMES = 2400;
/** Where the lowest graph stands: in from the left and up from the bottom, clear of the message line; and the room over each for its words. */
export const GRAPH_LEFT = 14;
const GRAPH_FOOT = 130;
export const GRAPH_WORDS = 16;
/** How long a finer scale must have fitted before it is taken, seconds of play [ours]. */
const FINER_AFTER = 1;

const B_FIGURE_Y = placeIn(PLAYER_READ, 'figure.y');
const B_ROOT_Y = placeIn(PLAYER_READ, 'root.y');
const S_BALL = placeIn(FEET_SOLES, 'lFoot.ball.x');
const L_ALONG = LEDGE_READ.length + placeIn(LEDGE_LINES, 'grip.alongX');
const DEG = 180 / Math.PI;

export class MoveGraphs {
  on = false;
  /** Which graph each slot shows (its place in `GRAPHS`, nought for none). */
  readonly slots = new Int32Array([1, 2, 3, 0]);
  /** Each slot's scale as it is drawn, what one step of it is, and where its top left corner stands. */
  readonly top = new Float64Array(SLOTS);
  readonly bottom = new Float64Array(SLOTS);
  readonly step = new Float64Array(SLOTS);
  readonly y = new Float64Array(SLOTS);
  /** Moved on whenever a scale, a graph or its place has changed: what its words are written by. */
  version = 0;
  /** Frames kept. */
  filled = 0;
  /** The step of play the frame kept next has, seconds. */
  dt = 0.5;
  private head = 0;
  private clock = 0.5;
  private t = new Float64Array(0);
  private v = new Float64Array(0);
  /** The window's frames, oldest first: one line's number of each, and the column each stands in. */
  private run = new Float64Array(0);
  private cols = new Int32Array(0);
  private xy = new Float64Array(0);
  private readonly plate = new Float64Array(8);
  /** Seconds a finer scale has fitted each slot. */
  private readonly finer = new Float64Array(SLOTS);
  private readonly soleWas = new Float64Array(4).fill(Number.NaN);
  /** The size and the screen the places were last worked out for; nought for the screen once what is shown has changed. */
  private readonly was = new Float64Array(3);
  private lo = 0.5;
  private hi = 0.5;

  constructor() {
    this.clock = 0;
    this.dt = 0;
  }

  /** Turned on (the ring is made the first time) or off (what it kept is let go of: a gap in it would be drawn as no gap). */
  set(on: boolean): void {
    this.on = on;
    if (on && this.t.length === 0) {
      this.t = new Float64Array(FRAMES);
      this.v = new Float64Array(FRAMES * NUMBERS);
      this.run = new Float64Array(FRAMES);
      this.cols = new Int32Array(FRAMES);
      this.xy = new Float64Array((GRAPH_MOST.width * 2 + 4) * 2);
    }
    this.filled = 0;
    this.head = 0;
    this.soleWas.fill(Number.NaN);
    this.finer.fill(0);
    this.top.fill(0);
    this.bottom.fill(0);
    this.was[0] = 0;
    this.version++;
  }

  /** A slot given another graph. */
  show(slot: number, name: string): void {
    this.slots[slot] = Math.max(0, GRAPH_NAMES.indexOf(name));
    this.top[slot] = this.bottom[slot] = 0;
    this.finer[slot] = 0;
    this.was[0] = 0;
    this.version++;
  }

  /** Whether the frame's time is shown: what the frame report's ring is then kept longer for. */
  get wantsFrames(): boolean {
    return this.on && this.slots.includes(FRAME_TIME);
  }

  /** Bytes the ring and what it is drawn from take. */
  get bytes(): number {
    return this.t.byteLength + this.v.byteLength + this.run.byteLength + this.cols.byteLength + this.xy.byteLength;
  }

  /** One frame's numbers kept, off what was looked at. */
  keep(s: MoveSight): void {
    const v = this.v;
    const at = this.head * NUMBERS;
    const b = s.body;
    this.clock += this.dt;
    this.t[this.head] = this.clock;
    v[at + HIPS] = s.lost ? Number.NaN : (s.here[J_PELVIS * 3 + 1] - b[B_X + 1]) * 100;
    v[at + CAMERA] = s.cam[C_DISTANCE];
    v[at + GAP] = s.lost ? Number.NaN : s.gap[0] * 100;
    v[at + DRAWN] = b[B_FIGURE_Y] + b[B_ROOT_Y];
    for (let side = 0; side < 2; side++) {
      this.leg(s, at, side);
      this.foot(s, at, side);
      this.hand(s, at, side);
    }
    this.head = this.head + 1 === FRAMES ? 0 : this.head + 1;
    if (this.filled < FRAMES) this.filled++;
  }

  /** How far a leg is stretched (its hip to its ankle over its two bones), and how far its knee is bent (180 is straight). */
  private leg(s: MoveSight, at: number, side: number): void {
    const long = s.legs[side * 3];
    const thigh = s.legs[side * 3 + 1];
    const shin = s.legs[side * 3 + 2];
    this.v[at + STRETCH + side] = (long / (thigh + shin)) * 100;
    // (A triangle's angle by its three sides.)
    const c = (thigh * thigh + shin * shin - long * long) / (2 * thigh * shin);
    this.v[at + KNEE + side] = Math.acos(Math.max(-1, Math.min(1, c))) * DEG;
  }

  /**
   * How fast a foot goes over the floor while its clip has it down (the middle of its ankle and its toe's joint, as the walk's own
   * test measures it: tools/swg/tests/locoSlip.test.ts), none while it swings; and how far its sole is tipped, heel to ball.
   */
  private foot(s: MoveSight, at: number, side: number): void {
    const h = s.here;
    const A = (J_ANKLE + side * J_SIDE) * 3;
    const T = (J_TOE + side * J_SIDE) * 3;
    const was = this.soleWas;
    const x = (h[A] + h[T]) * 0.5;
    const z = (h[A + 2] + h[T + 2]) * 0.5;
    const dx = x - was[side * 2];
    const dz = z - was[side * 2 + 1];
    was[side * 2] = x;
    was[side * 2 + 1] = z;
    const down = !s.lost && s.feet[F_WEIGHT] > 0 && s.feet[F_CLIP + side * F_SIDE] > 0.5 && this.dt > 0;
    this.v[at + SLIP + side] = down ? Math.sqrt(dx * dx + dz * dz) / this.dt : Number.NaN;
    const S = s.soles;
    const e = S_HEEL + side * S_SIDE;
    const l = S_BALL + side * S_SIDE;
    const fx = S[l] - S[e];
    const fy = S[l + 1] - S[e + 1];
    const fz = S[l + 2] - S[e + 2];
    this.v[at + PITCH + side] = Math.atan2(fy, Math.sqrt(fx * fx + fz * fz)) * DEG;
  }

  /** How far a drawn grip is from the line the hands go on, while a ledge has the body. */
  private hand(s: MoveSight, at: number, side: number): void {
    const l = s.ledge;
    if (s.lost || l[L_PHASE] === LEDGE_NONE) {
      this.v[at + HAND + side] = Number.NaN;
      return;
    }
    const g = s.gripsHere;
    const tx = l[L_ALONG];
    const tz = l[L_ALONG + 1];
    const ty = l[L_ALONG + 2];
    const x = g[side * 3] - l[L_GRIP];
    const y = g[side * 3 + 1] - l[L_GRIP + 1];
    const z = g[side * 3 + 2] - l[L_GRIP + 2];
    const t = (x * tx + y * ty + z * tz) / (tx * tx + ty * ty + tz * tz);
    const ox = x - tx * t;
    const oy = y - ty * t;
    const oz = z - tz * t;
    this.v[at + HAND + side] = Math.sqrt(ox * ox + oy * oy + oz * oz) * 100;
  }

  /** The graphs drawn, stacked up from the bottom left, the first slot's at the top. */
  draw(o: PathOverlay, screenH: number, frames: FrameTimes): void {
    const W = GRAPH_TUNE.width;
    const H = GRAPH_TUNE.height;
    this.place(screenH);
    const m = this.window(W);
    for (let slot = 0; slot < SLOTS; slot++) {
      const kind = this.slots[slot];
      if (kind === 0) continue;
      this.board(o, slot, W, H);
      if (m === 0) continue;
      const g = GRAPHS[kind];
      this.lo = g.nought ? 0 : Number.POSITIVE_INFINITY;
      this.hi = g.nought ? 0 : Number.NEGATIVE_INFINITY;
      if (kind === FRAME_TIME) {
        this.takeFrames(m, frames);
        this.scale(slot, g);
        this.line(o, slot, m, H, COL.ink);
        continue;
      }
      // The scale is the lines' together, so it is found over every one before the first is drawn.
      for (let i = 0; i < g.lines.length; i++) this.take(m, g.lines[i]);
      this.scale(slot, g);
      for (let i = 0; i < g.lines.length; i++) {
        this.take(m, g.lines[i]);
        this.line(o, slot, m, H, g.lines.length === 1 ? COL.ink : i === 0 ? COL.accent : COL.hot);
      }
    }
  }

  /** Where each graph stands, worked out again only when a size, the screen or what is shown has changed. */
  private place(screenH: number): void {
    const was = this.was;
    if (was[0] === screenH && was[1] === GRAPH_TUNE.width && was[2] === GRAPH_TUNE.height) return;
    let y = screenH - GRAPH_FOOT;
    for (let slot = SLOTS - 1; slot >= 0; slot--) {
      if (this.slots[slot] === 0) continue;
      y -= GRAPH_TUNE.height;
      this.y[slot] = y;
      y -= GRAPH_WORDS;
    }
    this.version++;
    was[0] = screenH;
    was[1] = GRAPH_TUNE.width;
    was[2] = GRAPH_TUNE.height;
  }

  /** The frames in the seconds shown: the column each stands in, oldest first, into `cols`. Answers how many. */
  private window(W: number): number {
    const n = this.filled;
    if (n === 0) return 0;
    const t = this.t;
    const cols = this.cols;
    const wide = GRAPH_TUNE.seconds / W;
    let i = this.head === 0 ? FRAMES - 1 : this.head - 1;
    const first = Math.floor(t[i] / wide) - W + 1;
    let m = 0;
    while (m < n) {
      const c = Math.floor(t[i] / wide) - first;
      if (c < 0) break;
      m++;
      cols[FRAMES - m] = c;
      i = i === 0 ? FRAMES - 1 : i - 1;
    }
    cols.copyWithin(0, FRAMES - m, FRAMES);
    return m;
  }

  /** One line's numbers of the window into `run`, and what they spread over into `lo` and `hi`. */
  private take(m: number, number: number): void {
    const v = this.v;
    const run = this.run;
    let lo = this.lo;
    let hi = this.hi;
    let i = this.head - m;
    if (i < 0) i += FRAMES;
    for (let k = 0; k < m; k++) {
      const x = v[i * NUMBERS + number];
      run[k] = x;
      if (x < lo) lo = x;
      if (x > hi) hi = x;
      i = i + 1 === FRAMES ? 0 : i + 1;
    }
    this.lo = lo;
    this.hi = hi;
  }

  /** The frame's times of the window, off the frame report's own ring: the running frame's, and those before it. */
  private takeFrames(m: number, p: FrameTimes): void {
    const run = this.run;
    const ring = p.ringInterval;
    const cap = p.cap;
    let hi = this.hi;
    for (let k = 0; k < m; k++) {
      const back = p.inFrame ? k - 1 : k;
      const x = back < 0 ? p.interval : back < p.filled ? ring[(p.head - 1 - back + cap + cap) % cap] : Number.NaN;
      run[m - 1 - k] = x;
      if (x > hi) hi = x;
    }
    this.hi = hi;
  }

  /** A slot's scale: whole steps of 1, 2 or 5 round what is shown, a wider one taken at once, a finer one when it has fitted for a while. */
  private scale(slot: number, g: GraphKind): void {
    const lo = this.lo;
    const hi = this.hi;
    if (!(hi >= lo)) return;
    const span = Math.max(hi - lo, g.least);
    let step = 0.001;
    let n = 0;
    while (step * 4 < span && n < 40) {
      step *= n % 3 === 1 ? 2.5 : 2;
      n++;
    }
    let bottom = Math.floor(lo / step) * step;
    let top = Math.ceil(hi / step) * step;
    // (At least as far as the kind asks, by a step above and a step below in turn; one that begins at nought goes up alone.)
    for (let up = true; top - bottom < g.least * 0.999; up = g.nought || !up) {
      if (up) top += step;
      else bottom -= step;
    }
    const none = this.top[slot] === this.bottom[slot];
    const out = lo < this.bottom[slot] || hi > this.top[slot];
    if (!none && !out) {
      const finer = top - bottom < (this.top[slot] - this.bottom[slot]) * 0.99;
      this.finer[slot] = finer ? this.finer[slot] + this.dt : 0;
      if (this.finer[slot] < FINER_AFTER) return;
    }
    this.finer[slot] = 0;
    this.top[slot] = top;
    this.bottom[slot] = bottom;
    this.step[slot] = step;
    this.version++;
  }

  /** What a graph stands on: a dark plate the picture shows through. */
  private board(o: PathOverlay, slot: number, W: number, H: number): void {
    const q = this.plate;
    const y = this.y[slot];
    q[0] = q[6] = GRAPH_LEFT;
    q[1] = q[3] = y;
    q[2] = q[4] = GRAPH_LEFT + W;
    q[5] = q[7] = y + H;
    o.poly(q, 4, 1, COL.panel, 0.9, true, true);
  }

  /** The line in `run` drawn: each column's least and most in the order they came, broken where there is no number. */
  private line(o: PathOverlay, slot: number, m: number, H: number, colour: number): void {
    const run = this.run;
    const cols = this.cols;
    const xy = this.xy;
    const top = this.top[slot];
    const per = H / (top - this.bottom[slot]);
    const y0 = this.y[slot];
    let n = 0;
    let col = -1;
    let a = 0.5;
    let b = 0.5;
    // Which of the two came last in its column.
    let rising = true;
    for (let k = 0; k <= m; k++) {
      const v = k < m ? run[k] : Number.NaN;
      const c = k < m ? cols[k] : -1;
      const none = v !== v;
      if (col >= 0 && (none || c !== col)) {
        const x = GRAPH_LEFT + col + 0.5;
        xy[n * 2] = x;
        xy[n * 2 + 1] = y0 + (top - (rising ? a : b)) * per;
        n++;
        if (a !== b) {
          xy[n * 2] = x;
          xy[n * 2 + 1] = y0 + (top - (rising ? b : a)) * per;
          n++;
        }
        col = -1;
      }
      if (none) {
        // (One frame by itself between two of none is still a mark.)
        if (n === 1) {
          xy[2] = xy[0] + 1;
          xy[3] = xy[1];
          n = 2;
        }
        if (n > 1) o.poly(xy, n, PEN[0], colour, 0.95, false);
        n = 0;
      } else if (col < 0) {
        col = c;
        a = b = v;
        rising = true;
      } else if (v < a) {
        a = v;
        rising = false;
      } else if (v > b) {
        b = v;
        rising = true;
      }
    }
  }
}
