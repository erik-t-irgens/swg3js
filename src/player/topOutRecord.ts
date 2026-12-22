// The record of a climb up from a hang (the owner's "jittery looks when getting up the side of something when the
// animation to climb up from hanging plays"): a row of numbers a drawn frame, from half a second before the climb begins
// to well after the body has its feet back, kept for the last three climbs and written to a file only when he says of one
// that it jittered or that it was smooth. It is for finding the frame a joint or the camera steps or turns back, and which
// number moved on that same row. It changes nothing and mends nothing.
//
// Pure: it knows its columns by name, is handed a row already filled (`row`, by src/player/topOutTap.ts) and knows no
// player, page or engine, so it can be carried to an older build with the tap alone. The buffers are made once, when it is
// first turned on; a frame copies one row and makes nothing. Words are made when a climb has been kept and when a file is
// asked for, never while one is being recorded.

/** The record's own columns, before the tap's: what the frame was. `mark` is the moments that fell on it (`MOMENTS`), added together. */
export const TIME_READ: readonly string[] = ['mark', 'frame', 't', 'dt', 'rawDt', 'speed', 'stepped'];

/** Rows a climb keeps: ten seconds at 240 frames a second. A climb that fills it stops there, keeps its start and says it is cut. */
export const TOP_OUT_ROWS = 2400;
/** Climbs kept, their buffers taken in turn. */
export const TOP_OUT_KEPT = 3;
/** Seconds of play kept from before a climb begins: the hang it starts from. */
export const TOP_OUT_LEAD = 0.5;
/** Rows the seconds before are kept in, round and round: that half second at 2,000 frames of play a second (144 at a tenth is 1,440). */
const LEAD_ROWS = 1024;

/** The moments a climb is marked at, each a bit of the `mark` column. */
const M_BEGIN = 1;
const M_FADE = 2;
const M_BACK = 4;
const M_FOOT = 8;
const M_OFFSET = 16;
const M_CAUGHT = 32;
const M_FEET = 64;
export const MOMENTS: readonly { bit: number; name: string }[] = [
  { bit: M_BEGIN, name: 'the climb begins' },
  { bit: M_FADE, name: 'its clip begins to fade' },
  { bit: M_BACK, name: 'the body is handed back' },
  { bit: M_FOOT, name: 'the first frame on foot' },
  { bit: M_OFFSET, name: "the climb's offset is gone" },
  { bit: M_CAUGHT, name: 'the camera has caught the body' },
  { bit: M_FEET, name: "the feet's weight is whole" },
];
/** The feet's weight counts as whole from here: it eases toward one and never quite stands at it. */
const FEET_WHOLE = 0.999;
/** Rising faster than this (m/s) the body has jumped, whatever it says of its feet. */
const JUMPING = 2;

const IDLE = 0;
const CLIMBING = 1;
const AFTER = 2;

/** One climb as it is kept. */
export class TopOut {
  readonly data: Float64Array;
  rows = 0;
  /** The page's clock (ms) as it began, and its number among this session's, from 1. */
  at = 0.5;
  number = 0;
  /** It ran out of rows: it stops short of its end. */
  cut = false;
  /** How it ended, in words. */
  ended = '';
  /** The height the body last stood at before it, metres (NaN: it had not stood since the record was turned on). */
  floor = 0.5;
  /** What the game wrote of it as it was kept: each line a name and its words (the tune, the place, the body). */
  head: string[][] = [];
  /** What he said of it when it was last saved ('' not yet). */
  word = '';
  /** Whether it holds a climb that is over. */
  done = false;

  constructor(width: number) {
    this.data = new Float64Array(TOP_OUT_ROWS * width);
  }
}

/** The columns the record itself reads, looked up by name once. */
interface Known {
  mark: number;
  frame: number;
  t: number;
  dt: number;
  phase: number;
  climb: number;
  climbedUp: number;
  blending: number;
  offX: number;
  offY: number;
  offZ: number;
  grounded: number;
  y: number;
  vy: number;
  follow: number;
  feet: number;
}

export class TopOutRecorder {
  readonly names: readonly string[];
  readonly width: number;
  /** On: the tap fills `row` each frame and calls `frame`. */
  on = false;
  /** This frame's row, filled by the tap. */
  readonly row: Float64Array;
  /** Seconds of play kept after the body is handed back, written by the tap from the hips' own clocks. */
  tail = 0.5;
  /** The page's clock this frame (ms), the tap's: when a climb was. */
  now = 0.5;
  /** Clips' and states' names by the number a row keeps for each (0 is none). */
  readonly words: string[] = [''];
  /** A climb has just been kept, or the record was turned on or off (events, never a frame's). */
  onKept: (r: TopOut) => void = () => {};
  onChange: () => void = () => {};

  private readonly at: Known;
  private lead: Float64Array | null = null;
  private leadHead = 0;
  private leadLen = 0;
  private readonly kept: TopOut[] = [];
  private next = 0;
  private cur: TopOut | null = null;
  private state = IDLE;
  private made = 0;
  private frames = 0;
  private clock = 0.5;
  private began = 0.5;
  private left = 0.5;
  private wasPhase = 0;
  private wasClimb = false;
  private floorNow = 0.5;
  private followed = false;
  private seen = 0;

  constructor(names: readonly string[]) {
    this.names = names;
    this.width = names.length;
    this.row = new Float64Array(this.width);
    const k = (name: string): number => {
      const i = names.indexOf(name);
      if (i < 0) throw new Error(`the top-out record has no column named ${name}`);
      return i;
    };
    this.at = {
      mark: k('mark'), frame: k('frame'), t: k('t'), dt: k('dt'),
      phase: k('ledge.phase'), climb: k('ledge.climb'), climbedUp: k('ledge.climbedUp'), blending: k('ledge.blending'),
      offX: k('ledge.offX'), offY: k('ledge.offY'), offZ: k('ledge.offZ'),
      grounded: k('body.grounded'), y: k('body.y'), vy: k('body.vy'), follow: k('follow.on'), feet: k('feet.weight'),
    };
    this.tail = 0;
    this.now = 0;
    this.clock = 0;
    this.began = 0;
    this.left = 0;
    this.floorNow = Number.NaN;
  }

  /** Turn it on or off. The buffers are made the first time it is turned on; turned off in a climb, that climb ends there. */
  set(on: boolean): void {
    if (on === this.on) return;
    if (on) {
      if (!this.lead) {
        this.lead = new Float64Array(LEAD_ROWS * this.width);
        for (let i = 0; i < TOP_OUT_KEPT; i++) this.kept.push(new TopOut(this.width));
      }
      this.leadHead = 0;
      this.leadLen = 0;
      this.state = IDLE;
      this.wasPhase = 0;
      this.wasClimb = false;
      this.floorNow = Number.NaN;
    } else if (this.cur) this.finish('the record was turned off');
    this.on = on;
    this.onChange();
  }

  /** Whether a climb is being recorded now. */
  get recording(): boolean {
    return this.state !== IDLE;
  }

  /** What the buffers take once made, bytes; and whether they have been (the first time it is turned on). */
  get bytes(): number {
    return (LEAD_ROWS + TOP_OUT_KEPT * TOP_OUT_ROWS) * this.width * 8;
  }
  get ready(): boolean {
    return this.lead !== null;
  }

  /** The climbs kept, the newest first. */
  list(): TopOut[] {
    return this.kept.filter((r) => r.done).sort((a, b) => b.number - a.number);
  }

  /** The number a row keeps for a name: the same one every time, given out the first time it is met. */
  wordOf(name: string): number {
    const w = this.words;
    for (let i = 0; i < w.length; i++) if (w[i] === name) return i;
    w.push(name);
    return w.length - 1;
  }

  /** The frame's row is filled: a climb begun, gone on with or ended by it, or the row kept as one of the seconds before. */
  frame(): void {
    const r = this.row;
    const k = this.at;
    this.clock += r[k.dt];
    r[k.frame] = this.frames++;
    r[k.mark] = 0;
    const phase = r[k.phase];
    const climb = phase === 2 && r[k.climb] === 1;
    // A climb up from a hang: the ledge had the body the frame before (one begun from a pole's top or off the ground had not).
    if (climb && !this.wasClimb && this.wasPhase !== 0) {
      if (this.cur) this.finish('another climb began');
      this.begin();
    }
    this.wasPhase = phase;
    this.wasClimb = climb;
    // (A jump's first frames still count as standing: they rise faster than any walk.)
    if (r[k.grounded] === 1 && phase === 0 && r[k.vy] < JUMPING) this.floorNow = r[k.y];
    // (Every row, a recorded one too: a climb begun soon after another has its own seconds before.)
    this.keepLead();
    if (this.state === IDLE) return;
    r[k.t] = this.clock - this.began;
    if (this.state === CLIMBING) {
      if (climb) {
        if (r[k.blending] === 1) this.mark(M_FADE);
      } else if (phase === 0 && r[k.climbedUp] === 1) {
        this.state = AFTER;
        this.left = this.tail;
        this.mark(M_BACK);
      } else {
        this.keep();
        if (this.cur) this.finish(phase === 0 ? 'the climb was let go of' : 'the climb went back to a hang');
        return;
      }
    } else {
      this.mark(M_FOOT);
      this.left -= r[k.dt];
    }
    if (r[k.follow] === 1) this.followed = true;
    if (this.state === AFTER) {
      if (r[k.offX] === 0 && r[k.offY] === 0 && r[k.offZ] === 0) this.mark(M_OFFSET);
      if (this.followed && r[k.follow] === 0) this.mark(M_CAUGHT);
      if (r[k.feet] >= FEET_WHOLE) this.mark(M_FEET);
    }
    this.keep();
    // (A buffer just filled has ended the record already.)
    if (this.state === AFTER && this.left <= 0) this.finish('it ran to its end');
  }

  /** A moment marked on this row, the first time it is met in this climb. */
  private mark(bit: number): void {
    if (this.seen & bit) return;
    this.seen |= bit;
    this.row[this.at.mark] += bit;
  }

  /** The row kept as one of the seconds before the next climb, on the record's own clock and with no moment on it. */
  private keepLead(): void {
    const l = this.lead!;
    const o = this.leadHead * this.width;
    this.row[this.at.t] = this.clock;
    l.set(this.row, o);
    l[o + this.at.mark] = 0;
    this.leadHead = this.leadHead + 1 === LEAD_ROWS ? 0 : this.leadHead + 1;
    if (this.leadLen < LEAD_ROWS) this.leadLen++;
  }

  /** A climb begins on this row: the oldest buffer taken, the seconds before copied into it. */
  private begin(): void {
    const c = this.kept[this.next];
    this.next = this.next + 1 === TOP_OUT_KEPT ? 0 : this.next + 1;
    this.cur = c;
    this.state = CLIMBING;
    this.began = this.clock;
    this.seen = 0;
    this.followed = false;
    c.rows = 0;
    c.at = this.now;
    c.number = ++this.made;
    c.cut = false;
    c.ended = '';
    c.floor = this.floorNow;
    c.word = '';
    c.done = false;
    const W = this.width;
    const l = this.lead!;
    const tAt = this.at.t;
    const from = this.clock - TOP_OUT_LEAD;
    // The rows within the half second before, the oldest first.
    let n = 0;
    let q = this.leadHead;
    while (n < this.leadLen) {
      const before = q === 0 ? LEAD_ROWS - 1 : q - 1;
      if (l[before * W + tAt] < from) break;
      q = before;
      n++;
    }
    const d = c.data;
    let o = 0;
    for (let i = 0; i < n; i++) {
      const s = q * W;
      for (let j = 0; j < W; j++) d[o + j] = l[s + j];
      d[o + tAt] -= this.clock;
      o += W;
      q = q + 1 === LEAD_ROWS ? 0 : q + 1;
    }
    c.rows = n;
    this.mark(M_BEGIN);
  }

  /** The row put into the climb's buffer; a buffer it fills stops the record there. */
  private keep(): void {
    const c = this.cur!;
    c.data.set(this.row, c.rows * this.width);
    c.rows++;
    if (c.rows < TOP_OUT_ROWS) return;
    c.cut = true;
    this.finish('it ran out of rows');
  }

  /** The climb is over: kept, and the game told, which writes its head then (words, made after the last row and before the next climb). */
  private finish(ended: string): void {
    const c = this.cur!;
    this.cur = null;
    this.state = IDLE;
    c.ended = ended;
    c.done = true;
    this.onKept(c);
  }

  /** The row (from 0) each moment fell on, those that did. */
  moments(r: TopOut): { name: string; row: number; t: number }[] {
    const out: { name: string; row: number; t: number }[] = [];
    for (const m of MOMENTS) {
      for (let i = 0; i < r.rows; i++) {
        if (!(r.data[i * this.width + this.at.mark] & m.bit)) continue;
        out.push({ name: m.name, row: i, t: r.data[i * this.width + this.at.t] });
        break;
      }
    }
    return out;
  }

  /** A kept climb's own number: its row and its column's name. */
  value(r: TopOut, row: number, name: string): number {
    return r.data[row * this.width + this.names.indexOf(name)];
  }

  /** How long a kept climb runs, seconds of play from its first row to its last. */
  seconds(r: TopOut): number {
    return r.rows ? r.data[(r.rows - 1) * this.width + this.at.t] - r.data[this.at.t] : 0;
  }

  /**
   * A kept climb as a tab-separated text file: lines that begin with # and hold a name and its words, then the columns' names,
   * then a line a row. Every number is written so that reading it gives the very number back.
   */
  text(r: TopOut, word: string): string {
    r.word = word;
    const line = (cells: readonly string[]) => cells.join('\t');
    const out: string[] = [
      line(['# top-out record', '1']),
      line(['# he said', word]),
      line(['# rows', String(r.rows), `${this.seconds(r).toFixed(2)} s`, r.ended]),
      line(['# cut', r.cut ? 'yes: it ran out of rows and stops short of its end' : 'no']),
    ];
    for (const h of r.head) out.push(line([`# ${h[0]}`, ...h.slice(1)]));
    for (const m of this.moments(r)) out.push(line(['# moment', m.name, `row ${m.row}`, `${m.t.toFixed(4)} s`]));
    this.words.forEach((w, i) => {
      if (i > 0) out.push(line(['# word', String(i), w]));
    });
    out.push(line(this.names));
    const cells: string[] = new Array(this.width);
    for (let i = 0; i < r.rows; i++) {
      for (let j = 0; j < this.width; j++) cells[j] = numberText(r.data[i * this.width + j]);
      out.push(line(cells));
    }
    return `${out.join('\n')}\n`;
  }
}

/** A number as text that reads back as the same number, a minus nought among them. */
export function numberText(v: number): string {
  return v === 0 && 1 / v < 0 ? '-0' : String(v);
}

/**
 * The numbers and switches of a tune that stand off where the game shipped them, and those asked for whether they do or not
 * (`always`), a line each: `climb.camEase`, its value, and what it shipped at where it was moved.
 */
export function tuneLines(name: string, now: unknown, shipped: unknown, always: readonly string[] = []): string[][] {
  const out: string[][] = [];
  const walk = (path: string, a: unknown, b: unknown): void => {
    if (a !== null && typeof a === 'object' && !Array.isArray(a)) {
      const bo = (b ?? {}) as Record<string, unknown>;
      for (const key of Object.keys(a)) walk(path ? `${path}.${key}` : key, (a as Record<string, unknown>)[key], bo[key]);
      return;
    }
    const said = JSON.stringify(a);
    const was = JSON.stringify(b);
    if (said !== was) out.push([`${name}.${path}`, String(said), `shipped ${String(was)}`]);
    else if (always.includes(path)) out.push([`${name}.${path}`, String(said)]);
  };
  walk('', now, shipped);
  return out;
}
