// The hologram display's shapes: outlines worked out as plain numbers and handed to the overlay to fill.
//
// Nothing in that display is a line of one width. Every stroke is a shape that swells and runs out to nothing, so a mark
// reads as light and not as an outline. All of them are made here, into one kept array (`PTS`, x and y pairs), and each
// maker answers how many points it wrote; the caller draws them before it asks for the next. Sizes are in CSS pixels.
//
// Pure: no page, no three. Rule for this file (node runs it with type stripping): every value import with its `.ts`.

/** What the last maker wrote: x, y pairs. Long enough for the longest stroke, which is a gauge's. */
export const PTS = new Float64Array(256);
/** A stroke's spine before it is given its width: x, y and half its width there. */
const SPINE = new Float64Array(3 * 64);

const TAU = Math.PI * 2;

/** One point of a stroke's spine, for `strokeEnd`. `half` is half the stroke's width there. */
export function strokePoint(i: number, x: number, y: number, half: number): void {
  const k = i * 3;
  SPINE[k] = x;
  SPINE[k + 1] = y;
  SPINE[k + 2] = half;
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

/** A blade from one point to another, `w0` wide at its start, `w1` at its end and `belly` wider in its middle. */
export function blade(x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, belly: number): number {
  for (let i = 0; i < 5; i++) {
    const q = i / 4;
    strokePoint(i, x0 + (x1 - x0) * q, y0 + (y1 - y0) * q, (w0 + (w1 - w0) * q + belly * Math.sin(q * Math.PI)) / 2);
  }
  return strokeEnd(5);
}

/** A crescent about a middle from one angle to another (radians, clockwise from three o'clock), `w` at its widest. */
export function crescent(x: number, y: number, r: number, a0: number, a1: number, w: number, blunt: number): number {
  const n = 15;
  for (let i = 0; i < n; i++) {
    const q = i / (n - 1);
    const a = a0 + (a1 - a0) * q;
    const s = Math.sin(q * Math.PI);
    strokePoint(i, x + Math.cos(a) * r, y + Math.sin(a) * r, (w * Math.pow(s > 0.06 ? s : 0.06, blunt)) / 2);
  }
  return strokeEnd(n);
}

/** One arm of a sight's bracket: bowed out by `deep` at its middle, `tall` from there to each end; `side` is 1 or -1. */
export function jaw(x: number, y: number, side: number, r: number, tall: number, deep: number, w: number): number {
  const n = 11;
  for (let i = 0; i < n; i++) {
    const q = (i / (n - 1)) * 2 - 1;
    const t = q < 0 ? -q : q;
    strokePoint(i, x + side * (r + deep * (1 - q * q)), y + q * tall, (w * (1 - Math.pow(t, 1.5)) + w * 0.1) / 2);
  }
  return strokeEnd(n);
}

/** You, from above: a notched dart, pointing `turn` radians clockwise from up. */
export function dart(x: number, y: number, r: number, turn: number): number {
  const c = Math.cos(turn) * r;
  const s = Math.sin(turn) * r;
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
export function barb(x: number, y: number, r: number): number {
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
export function star(x: number, y: number, r: number): number {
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
export function square(x: number, y: number, r: number): number {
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

export function triangle(x: number, y: number, r: number, up: number): number {
  PTS[0] = x;
  PTS[1] = y - r * 1.1 * up;
  PTS[2] = x + r;
  PTS[3] = y + r * 0.8 * up;
  PTS[4] = x - r;
  PTS[5] = y + r * 0.8 * up;
  return 3;
}

/** One half of an arrow's head at the edge of the screen; `side` is 1 or -1, `a` the way it points (radians, from right). */
export function barbOf(x: number, y: number, a: number, r: number, side: number, w: number): number {
  const c = Math.cos(a);
  const s = Math.sin(a);
  for (let i = 0; i < 3; i++) {
    const along = i === 0 ? -r : i === 1 ? -r * 0.42 : 0;
    const out = side * (i === 0 ? r * 0.86 : i === 1 ? r * 0.38 : 0);
    strokePoint(i, x + along * c - out * s, y + along * s + out * c, (i === 0 ? 0.12 : i === 1 ? 0.56 : 1) * w);
  }
  return strokeEnd(3);
}

/** One of the three claws shut on the grapple's anchor, `i` of three, `turn` radians round. */
export function claw(x: number, y: number, r: number, u: number, turn: number, i: number): number {
  const a = turn + (i * TAU) / 3;
  const c = Math.cos(a);
  const s = Math.sin(a);
  for (let k = 0; k < 4; k++) {
    const px = (k === 0 ? 0 : k === 1 ? 1.9 : k === 2 ? 1.3 : -0.3) * u;
    const py = -r + (k === 0 ? -4.6 : k === 1 ? -2.6 : k === 2 ? -0.4 : 0.9) * u;
    strokePoint(k, x + px * c - py * s, y + px * s + py * c, (k === 0 ? 0.5 : k === 1 ? 0.9 : k === 2 ? 0.8 : 0.2) * u);
  }
  return strokeEnd(4);
}

/** A shallow arch over somebody's head, filled from the left to `to` of its length, `w` at its widest. */
export function arch(x: number, y: number, wide: number, to: number, w: number, thread: boolean): number {
  const n = 15;
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const q = s * to;
    const half = thread ? w * Math.sqrt(Math.sin((s < 0.03 ? 0.03 : s > 0.97 ? 0.97 : s) * Math.PI)) : w * (s * 8 * to < 0.1 ? 0.1 : s * 8 * to > 1 ? 1 : s * 8 * to);
    strokePoint(i, x - wide / 2 + q * wide, y - wide * 0.345 * q * (1 - q), half);
  }
  return strokeEnd(n);
}
