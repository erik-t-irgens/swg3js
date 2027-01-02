import { KeptGround } from '../../core/keptRecords.ts';
// The ground round you as a small square of heights, for the map that stands up.
//
// It is read from what the world already holds (`World.groundIfCached`, which never makes a block on the spot), a few
// hundred points a frame into a second square, and the two change places when it is whole, so no frame reads it all and
// the picture never shows half of one. Buildings are stamped on top from the streamer's own footprints, once a square.
//
// It is kept in the game's own frame and covers more than the map shows, so it is read again only when you have gone some
// way, when the map's reach is changed, or while part of it was not there to read.
//
// Pure: no page, no three. Rule for this file (node runs it with type stripping): every value import with its `.ts`.

export const LAND_TUNE = {
  /** Points along each side. Ours: at a reach of 200 m it is one every 3.9 m. */
  side: 160,
  /** How much of the map's reach the square covers from its middle: the rest is room to move in before it is read again. */
  cover: 1.56,
  /** Points read in a second, so a square is whole in about one whatever the frame rate, and at most in one frame. */
  perSecond: 25600,
  perFrame: 2400,
  /** Read again after going this share of the reach. */
  again: 0.16,
  /** And at least this often (seconds) while some of it was not there to read, or things are still being streamed in. */
  missingAfter: 2.5,
  wholeAfter: 14,
};

/** Something standing on the land: a turned box, its middle, half sizes, which way its own X points, and its top over its foot. */
export interface LandBox {
  x: number;
  z: number;
  hx: number;
  hz: number;
  cos: number;
  sin: number;
  top: number;
}

/** A place to read the ground at, and its height: NaN where it is not there to read. One kept record, since a height handed back is a number made, and a square of land is some twenty-five thousand of them. */
export interface GroundAsk {
  x: number;
  z: number;
  y: number;
}
export type GroundRead = (at: GroundAsk) => void;
/** Walk what stands in a square; `visit` is handed a box at a time and answers whether to go on. */
export type BoxesRead = (x0: number, z0: number, x1: number, z1: number, visit: (b: LandBox) => boolean) => void;

export class HoloLand {
  /** The square being shown: heights in metres, `n` a side, from (x0, z0) and `span` across. */
  readonly n: number;
  data: Float32Array;
  x0 = 0;
  z0 = 0;
  span = 1;
  /** Counts up each time a new square is shown: nought is none yet. */
  version = 0;
  /** The share of it that was there to read, and the map's reach it was read for. */
  whole = 0;
  reach = 0;

  private next: Float32Array;
  private at = -1;
  private readonly ask: GroundAsk = new KeptGround();
  // (Each of these holds a fraction, and begins as one: begun as a whole number it is made anew at every write.)
  private nx0 = 0.5;
  private nz0 = 0.5;
  private nspan = 1.5;
  private nreach = 1.5;
  private had = 0;
  private carried = 0.5;
  private cx = 0.5;
  private cz = 0.5;
  private age = 0.5;
  private readonly stampBox = (b: LandBox): boolean => {
    this.stamp(b);
    return true;
  };

  constructor() {
    this.n = LAND_TUNE.side;
    this.data = new Float32Array(this.n * this.n);
    this.next = new Float32Array(this.n * this.n);
    this.nx0 = this.nz0 = this.cx = this.cz = this.age = this.carried = 0;
    this.nspan = this.nreach = 1;
  }

  /** Another world, or a jump across this one: what is shown belongs to somewhere else. */
  clear(): void {
    this.version = 0;
    this.at = -1;
    this.reach = 0;
  }

  /** Read again at the next frame that has nothing under way, wherever you are: what stands on it is to be shown another way. */
  soon(): void {
    this.age = 1e6;
  }

  /** What the next frame goes by: where you are, how far the map is to reach and the frame's own seconds. Written first, as the display's all are. */
  from(x: number, z: number, reach: number): this {
    this.askX = x;
    this.askZ = z;
    this.want = reach;
    return this;
  }
  dt = 0.5;
  private want = 0.5;

  /** One frame: begin a square if one is owed and read a few hundred points of it. */
  step(ground: GroundRead, boxes: BoxesRead | null): void {
    const { askX: x, askZ: z, want: reach, dt } = this;
    this.age += dt;
    if (this.at < 0) {
      const far = Math.sqrt((x - this.cx) * (x - this.cx) + (z - this.cz) * (z - this.cz));
      const old = this.age > (this.whole < 0.995 ? LAND_TUNE.missingAfter : LAND_TUNE.wholeAfter);
      if (this.version > 0 && reach === this.reach && far < reach * LAND_TUNE.again && !old) return;
      this.at = 0;
      this.nreach = reach;
      this.nspan = reach * LAND_TUNE.cover * 2;
      this.nx0 = x - this.nspan / 2;
      this.nz0 = z - this.nspan / 2;
      this.had = 0;
      this.carried = Number.NaN;
    }
    const n = this.n;
    const all = n * n;
    const s = this.nspan / n;
    const to = Math.min(all, this.at + Math.max(64, Math.min(LAND_TUNE.perFrame, Math.ceil(LAND_TUNE.perSecond * dt))));
    const out = this.next;
    const q = this.ask;
    for (let i = this.at; i < to; i++) {
      const c = i % n;
      q.x = this.nx0 + (c + 0.5) * s;
      q.z = this.nz0 + ((i - c) / n + 0.5) * s;
      ground(q);
      const h = q.y;
      if (h === h) {
        this.had++;
        this.carried = h;
        out[i] = h;
      } else out[i] = Number.NaN;
    }
    this.at = to;
    if (to < all) return;
    this.fill();
    this.soften();
    if (boxes) boxes(this.nx0, this.nz0, this.nx0 + this.nspan, this.nz0 + this.nspan, this.stampBox);
    const was = this.data;
    this.data = this.next;
    this.next = was;
    this.x0 = this.nx0;
    this.z0 = this.nz0;
    this.span = this.nspan;
    this.reach = this.nreach;
    this.cx = this.nx0 + this.nspan / 2;
    this.cz = this.nz0 + this.nspan / 2;
    this.whole = this.had / all;
    this.version++;
    this.at = -1;
    this.age = 0;
  }

  /** The ground at a point of what is shown, or the nearest of it; 0 with nothing shown. */
  tallAt(x: number, z: number): number {
    this.askX = x;
    this.askZ = z;
    return this.version ? this.data[this.nearest()] : 0;
  }
  /** Which of `data` lies nearest a place (`askX`, `askZ`). */
  nearest(): number {
    const n = this.n;
    const s = this.span / n;
    let i = Math.round((this.askX - this.x0) / s - 0.5);
    let j = Math.round((this.askZ - this.z0) / s - 0.5);
    i = i < 0 ? 0 : i >= n ? n - 1 : i;
    j = j < 0 ? 0 : j >= n ? n - 1 : j;
    return j * n + i;
  }
  askX = 0.5;
  askZ = 0.5;

  /** What was not there to read takes the nearest height beside it, along its row and then from the rows round it. */
  private fill(): void {
    const n = this.n;
    const d = this.next;
    if (this.had === n * n) return;
    const any = Number.isNaN(this.carried) ? 0 : this.carried;
    let lastRow = -1;
    for (let j = 0; j < n; j++) {
      const o = j * n;
      let seen = Number.NaN;
      for (let i = 0; i < n; i++) {
        const v = d[o + i];
        if (v === v) seen = v;
        else if (seen === seen) d[o + i] = seen;
      }
      if (seen !== seen) {
        // Nothing at all in this row: the last whole one again, and the first of them is filled from below afterwards.
        if (lastRow >= 0) for (let i = 0; i < n; i++) d[o + i] = d[lastRow + i];
        continue;
      }
      seen = Number.NaN;
      for (let i = n - 1; i >= 0; i--) {
        const v = d[o + i];
        if (v === v) seen = v;
        else d[o + i] = seen;
      }
      if (lastRow < 0) for (let q = 0; q < o; q++) d[q] = d[o + (q % n)];
      lastRow = o;
    }
    if (lastRow < 0) d.fill(any);
  }

  /** Two passes of a small blur, so the lines of equal height run smooth. */
  private soften(): void {
    const n = this.n;
    const d = this.next;
    for (let p = 0; p < 2; p++) {
      for (let j = 0; j < n; j++) {
        const o = j * n;
        let was = d[o];
        for (let i = 1; i < n - 1; i++) {
          const v = d[o + i];
          d[o + i] = (was + 2 * v + d[o + i + 1]) / 4;
          was = v;
        }
      }
      for (let i = 0; i < n; i++) {
        let was = d[i];
        for (let j = 1; j < n - 1; j++) {
          const k = j * n + i;
          const v = d[k];
          d[k] = (was + 2 * v + d[k + n]) / 4;
          was = v;
        }
      }
    }
  }

  /** One thing stood on the land. */
  private stamp(b: LandBox): void {
    const n = this.n;
    const s = this.nspan / n;
    // Small things would be one lone point of a height nobody could read.
    if (b.hx < s * 0.4 && b.hz < s * 0.4) return;
    const r = Math.abs(b.hx * b.cos) + Math.abs(b.hz * b.sin);
    const q = Math.abs(b.hx * b.sin) + Math.abs(b.hz * b.cos);
    const i0 = Math.max(0, Math.floor((b.x - r - this.nx0) / s));
    const i1 = Math.min(n - 1, Math.ceil((b.x + r - this.nx0) / s));
    const j0 = Math.max(0, Math.floor((b.z - q - this.nz0) / s));
    const j1 = Math.min(n - 1, Math.ceil((b.z + q - this.nz0) / s));
    const ci = Math.max(0, Math.min(n - 1, Math.round((b.x - this.nx0) / s - 0.5)));
    const cj = Math.max(0, Math.min(n - 1, Math.round((b.z - this.nz0) / s - 0.5)));
    const top = this.next[cj * n + ci] + b.top;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dx = this.nx0 + (i + 0.5) * s - b.x;
        const dz = this.nz0 + (j + 0.5) * s - b.z;
        const a = dx * b.cos + dz * b.sin;
        const c = -dx * b.sin + dz * b.cos;
        if (Math.abs(a) > b.hx || Math.abs(c) > b.hz) continue;
        const k = j * n + i;
        if (top > this.next[k]) this.next[k] = top;
      }
    }
  }
}

/** The step between two lines of equal height, so a map of any reach over any land has a readable few of them. */
export function contourStep(reach: number): number {
  const want = reach / 70;
  const p = Math.pow(10, Math.floor(Math.log10(want)));
  const q = want / p;
  return (q < 1.5 ? 1 : q < 3.5 ? 2.5 : q < 7.5 ? 5 : 10) * p;
}

/** How tall a thing may stand on the plate, in lengths of its half width, whatever it is in the world; and how far up it is as tall as it is. */
export const TALLEST = 0.74;
export const TRUE_TO = 0.42;
/** How far over its middle and under it the land itself is ever drawn. */
export const LAND_MOST = 0.3;

/**
 * How the plate is set in the strip of a picture it is drawn on, so that nothing that stands on it is cut by the strip's edge: `f`, how
 * many of the strip's dots one length of the plate makes at one length off, and `up`, how many of them stand over the plate's middle.
 * The middle is not the strip's: what stands up has the room that would lie idle under the plate.
 */
export class Strip {
  readonly wide: number;
  readonly high: number;
  f = 900.5;
  up = 200.5;
  constructor(wide: number, high: number) {
    this.wide = wide;
    this.high = high;
  }
  /** Seen from so many degrees over flat, and so many of its own half widths off. */
  set(plate: { readonly tip: number; readonly away: number }): this {
    const { away } = plate;
    const a = (plate.tip * Math.PI) / 180;
    const sn = Math.sin(a);
    const cs = Math.cos(a);
    // The tallest thing there can be at the far rim and at the near one; the near rim in a dip, and a deep hollow before it: each as far over the middle or under it as one length off.
    const over = Math.max((cs * TALLEST + sn) / (away - sn * TALLEST + cs), (cs * TALLEST - sn) / (away - sn * TALLEST - cs), sn / (away + cs));
    const under = Math.max((sn + 0.12 * cs) / (away + 0.12 * sn - cs), (sn - cs * TALLEST) / (away - sn * TALLEST - cs), (0.85 * sn + LAND_MOST * cs) / (away + LAND_MOST * sn - 0.85 * cs));
    const side = Math.min(Math.sqrt(away * away - 1), away - TALLEST * sn);
    this.f = 0.97 * Math.min(this.wide * 0.5 * side, this.high / (over + under));
    this.up = (this.high * over) / (over + under);
    return this;
  }
}

/** A beat kept in a game's frames: whether this frame is one of so many a second (`each`; nought is every one). It keeps its own time, or at a hundred and forty-four frames a second thirty would be twenty-nine. */
export class Beat {
  each = 30;
  due = true;
  private was = -1.5;
  /** A frame at this moment, in seconds: written first, as the display's all are. */
  now = 0.5;
  step(): void {
    const { each, now } = this;
    const since = now - this.was;
    let gap = 0;
    if (each > 0) gap = 1 / each;
    // (Two thousandths of a second early is in time.)
    this.due = since < 0 || since >= gap - 0.002;
    if (!this.due) return;
    if (since < 0 || since > gap * 2) this.was = now;
    else this.was += gap;
  }
}

/** How much taller than it is the land is drawn: near maps stand it up, far ones would be all spikes. */
export function landLift(reach: number): number {
  return reach < 300 ? 2 : reach < 800 ? 1.7 : 1.4;
}
