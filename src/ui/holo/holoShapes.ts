// The hologram display's shapes: outlines worked out as plain numbers and handed to the overlay to fill.
//
// Nothing in that display is a line of one width. Every stroke is a shape that swells and runs out to nothing, so a mark
// reads as light and not as an outline. All of them are made here, into one kept array (`PTS`, x and y pairs), and each
// maker answers how many points it wrote; the caller draws them before it asks for the next. Sizes are in CSS pixels.
//
// What a shape is made from is written on one kept pen (`PEN`) and never handed over: a fraction handed to a call the engine
// does not build into its caller is a number made, and the display asks for some hundreds of shapes a frame. Each of the pen's
// own calls is short enough to be built in wherever it stands, so `blade(PEN.from(x, y).to(x1, y1).wide(a, b, c))` makes nothing.
//
// Pure: no page, no three. Rule for this file (node runs it with type stripping): every value import with its `.ts`.

/** What the last maker wrote: x, y pairs. Long enough for the longest stroke, which is a gauge's. */
export const PTS = new Float64Array(256);
/** A stroke's spine before it is given its width: x, y and half its width there. */
const SPINE = new Float64Array(3 * 64);

const TAU = Math.PI * 2;

/** What the next shape is made from. Its calls stay as short as they are: a longer one is no longer sure to be built in. */
export class Pen {
  x = 0.5;
  y = 0.5;
  x1 = 0.5;
  y1 = 0.5;
  /** How large it is, about (x, y). */
  r = 0.5;
  a0 = 0.5;
  a1 = 0.5;
  w0 = 0.5;
  w1 = 0.5;
  belly = 0.5;

  /** Where it begins, and where it ends. */
  from(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }
  to(x: number, y: number): this {
    this.x1 = x;
    this.y1 = y;
    return this;
  }
  /** How wide it is at its start and its end, and how much wider than those in its middle. */
  wide(start: number, end: number, belly: number): this {
    this.w0 = start;
    this.w1 = end;
    this.belly = belly;
    return this;
  }
  /** Its middle, and how large it is about it. */
  at(x: number, y: number, r: number): this {
    this.x = x;
    this.y = y;
    this.r = r;
    return this;
  }
  /** From one angle to another (radians, clockwise from three o'clock). */
  turn(from: number, to: number): this {
    this.a0 = from;
    this.a1 = to;
    return this;
  }
  /** The one way it points, and the one number more some of them take. */
  face(a: number): this {
    this.a0 = a;
    return this;
  }
  swell(w: number, more: number): this {
    this.w0 = w;
    this.w1 = more;
    return this;
  }
}
export const PEN = new Pen();

/** One point of a stroke's spine, for `strokeEnd`: where the pen is, `r` being half the stroke's width there. */
export function strokePoint(p: Pen, i: number): void {
  const k = i * 3;
  SPINE[k] = p.x;
  SPINE[k + 1] = p.y;
  SPINE[k + 2] = p.r;
}

/** The outline of a stroke whose `n` spine points have been given: down one side and back up the other. */
export function strokeEnd(n: number): number {
  for (let i = 0; i < n; i++) {
    const a = (i > 0 ? i - 1 : 0) * 3;
    const b = (i < n - 1 ? i + 1 : n - 1) * 3;
    const dx = SPINE[b] - SPINE[a];
    const dy = SPINE[b + 1] - SPINE[a + 1];
    const l = Math.sqrt(dx * dx + dy * dy) || 1;
    const k = i * 3;
    const w = SPINE[k + 2] / l;
    PTS[i * 2] = SPINE[k] - dy * w;
    PTS[i * 2 + 1] = SPINE[k + 1] + dx * w;
    const r = (2 * n - 1 - i) * 2;
    PTS[r] = SPINE[k] + dy * w;
    PTS[r + 1] = SPINE[k + 1] - dx * w;
  }
  return n * 2;
}

/** A blade from one point to another (`from`, `to`), as wide as `wide` says. */
export function blade(p: Pen): number {
  for (let i = 0; i < 5; i++) {
    const q = i / 4;
    const k = i * 3;
    SPINE[k] = p.x + (p.x1 - p.x) * q;
    SPINE[k + 1] = p.y + (p.y1 - p.y) * q;
    SPINE[k + 2] = (p.w0 + (p.w1 - p.w0) * q + p.belly * Math.sin(q * Math.PI)) / 2;
  }
  return strokeEnd(5);
}

/** A crescent about a middle (`at`) from one angle to another (`turn`), so wide at its widest and running out so bluntly (`swell`). */
export function crescent(p: Pen): number {
  const n = 15;
  for (let i = 0; i < n; i++) {
    const q = i / (n - 1);
    const a = p.a0 + (p.a1 - p.a0) * q;
    const s = Math.sin(q * Math.PI);
    const k = i * 3;
    SPINE[k] = p.x + Math.cos(a) * p.r;
    SPINE[k + 1] = p.y + Math.sin(a) * p.r;
    SPINE[k + 2] = (p.w0 * Math.pow(s > 0.06 ? s : 0.06, p.w1)) / 2;
  }
  return strokeEnd(n);
}

/** One arm of a sight's bracket, `at` its middle: so tall from there to each end, bowed out so deep and so wide (`wide`); `side` is 1 or -1. */
export function jaw(p: Pen, side: number): number {
  const n = 11;
  const w = p.belly;
  for (let i = 0; i < n; i++) {
    const q = (i / (n - 1)) * 2 - 1;
    const t = q < 0 ? -q : q;
    const k = i * 3;
    SPINE[k] = p.x + side * (p.r + p.w1 * (1 - q * q));
    SPINE[k + 1] = p.y + q * p.w0;
    SPINE[k + 2] = (w * (1 - Math.pow(t, 1.5)) + w * 0.1) / 2;
  }
  return strokeEnd(n);
}

/** You, from above: a notched dart, pointing (`face`) so many radians clockwise from up. */
export function dart(p: Pen): number {
  const { x, y } = p;
  const c = Math.cos(p.a0) * p.r;
  const s = Math.sin(p.a0) * p.r;
  PTS[0] = x + s;
  PTS[1] = y - c;
  PTS[2] = x + c * 0.72 - s * 0.8;
  PTS[3] = y + s * 0.72 + c * 0.8;
  PTS[4] = x - s * 0.42;
  PTS[5] = y + c * 0.42;
  PTS[6] = x - c * 0.72 - s * 0.8;
  PTS[7] = y - s * 0.72 + c * 0.8;
  return 4;
}

/** Somebody who means you harm: a barbed point, so it is told from a friend's disc by more than its colour. */
export function barb(p: Pen): number {
  const { x, y, r } = p;
  PTS[0] = x;
  PTS[1] = y - r;
  PTS[2] = x + r * 0.86;
  PTS[3] = y + r * 0.62;
  PTS[4] = x;
  PTS[5] = y + r * 0.3;
  PTS[6] = x - r * 0.86;
  PTS[7] = y + r * 0.62;
  return 4;
}

/** A place: a star of four points with its sides drawn in. */
export function star(p: Pen): number {
  const { x, y, r } = p;
  let n = 0;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const ax = Math.sin(a) * r;
    const ay = -Math.cos(a) * r;
    const b = a + Math.PI / 2;
    const bx = Math.sin(b) * r;
    const by = -Math.cos(b) * r;
    const mx = (ax + bx) * 0.28;
    const my = (ay + by) * 0.28;
    for (let k = 0; k < 4; k++) {
      const t = k / 4;
      const u = 1 - t;
      PTS[n * 2] = x + u * u * ax + 2 * u * t * mx + t * t * bx;
      PTS[n * 2 + 1] = y + u * u * ay + 2 * u * t * my + t * t * by;
      n++;
    }
  }
  return n;
}

/** The services' three marks: a bank is a square, a port a triangle, and anything else is drawn as a disc by the caller. */
export function square(p: Pen): number {
  const { x, y, r } = p;
  PTS[0] = x - r;
  PTS[1] = y - r;
  PTS[2] = x + r;
  PTS[3] = y - r;
  PTS[4] = x + r;
  PTS[5] = y + r;
  PTS[6] = x - r;
  PTS[7] = y + r;
  return 4;
}

export function triangle(p: Pen, up: number): number {
  const { x, y, r } = p;
  PTS[0] = x;
  PTS[1] = y - r * 1.1 * up;
  PTS[2] = x + r;
  PTS[3] = y + r * 0.8 * up;
  PTS[4] = x - r;
  PTS[5] = y + r * 0.8 * up;
  return 3;
}

/** One half of an arrow's head at the edge of the screen, its point `at` a place; `side` is 1 or -1, `face` the way it points (radians, from right) and `swell` its width. */
export function barbOf(p: Pen, side: number): number {
  const { x, y, r } = p;
  const w = p.w0;
  const c = Math.cos(p.a0);
  const s = Math.sin(p.a0);
  for (let i = 0; i < 3; i++) {
    const along = i === 0 ? -r : i === 1 ? -r * 0.42 : 0;
    const out = side * (i === 0 ? r * 0.86 : i === 1 ? r * 0.38 : 0);
    const k = i * 3;
    SPINE[k] = x + along * c - out * s;
    SPINE[k + 1] = y + along * s + out * c;
    SPINE[k + 2] = (i === 0 ? 0.12 : i === 1 ? 0.56 : 1) * w;
  }
  return strokeEnd(3);
}

/** One of the three claws shut on the grapple's anchor, `i` of three, so many radians round (`face`), one of the display's units being `swell`. */
export function claw(p: Pen, i: number): number {
  const { x, y, r } = p;
  const u = p.w0;
  const a = p.a0 + (i * TAU) / 3;
  const c = Math.cos(a);
  const s = Math.sin(a);
  for (let q = 0; q < 4; q++) {
    const px = (q === 0 ? 0 : q === 1 ? 1.9 : q === 2 ? 1.3 : -0.3) * u;
    const py = -r + (q === 0 ? -4.6 : q === 1 ? -2.6 : q === 2 ? -0.4 : 0.9) * u;
    const k = q * 3;
    SPINE[k] = x + px * c - py * s;
    SPINE[k + 1] = y + px * s + py * c;
    SPINE[k + 2] = (q === 0 ? 0.5 : q === 1 ? 0.9 : q === 2 ? 0.8 : 0.2) * u;
  }
  return strokeEnd(4);
}

/** A shallow arch over somebody's head, its middle and its whole length `at`, filled from the left to a share of it and so wide at its widest (`swell`). */
export function arch(p: Pen, thread: boolean): number {
  const n = 15;
  const wide = p.r;
  const to = p.w0;
  const w = p.w1;
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const q = s * to;
    const k = i * 3;
    SPINE[k] = p.x - wide / 2 + q * wide;
    SPINE[k + 1] = p.y - wide * 0.345 * q * (1 - q);
    SPINE[k + 2] = thread ? w * Math.sqrt(Math.sin((s < 0.03 ? 0.03 : s > 0.97 ? 0.97 : s) * Math.PI)) : w * (s * 8 * to < 0.1 ? 0.1 : s * 8 * to > 1 ? 1 : s * 8 * to);
  }
  return strokeEnd(n);
}
