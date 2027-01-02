// The edge every window has in the glass look: a long shallow arc either side, leaning out furthest at its middle, and the one
// lit stroke that lies on the left one. Where both stand, and the made-up ground shown in the glass before there is a world to
// show.
//
// Everything that follows the edge asks `rimOf` and nothing else, so the glass, its line and the light can never disagree.
//
// Pure: no page. Rule for this file (node runs it with type stripping): every value import with its `.ts`.

/** Every number the edge and its light run on, in pixels and seconds. Ours, set by eye with the owner (1 January 2027). */
export const RIM_TUNE = {
  /** How far out the edge leans at its middle: this share of the window's height, and never more than `sagMost`. */
  sag: 0.05,
  sagMost: 30,
  /** How long the light is: this share of the height, and never more than `lightMost`. */
  light: 0.28,
  lightMost: 150,
  /** How wide the light is at its middle, and the gap between the marks of the scale it uncovers as it passes. */
  lightWide: 1.6,
  scaleStep: 6,
  /** The spring that carries it (per second squared); it is damped so that it never runs past where it is going. */
  spring: 190,
  /** Seconds it waits over a thing before it sets off, and before it goes back once you are over nothing. */
  dwell: 0.07,
  leave: 0.26,
  /** It follows what stands within this far of the window's left side, as pixels and as a share of the width. */
  reach: 430,
  reachShare: 0.42,
};

export interface Rim {
  /** How far out it stands at its middle, and the radius of the arc it is cut from. */
  readonly sag: number;
  readonly radius: number;
  /** How far out it stands `y` down from the window's top. */
  out(y: number): number;
  /** Its lean there, in radians: nought at the middle, where it runs straight down. */
  lean(y: number): number;
}

/** The edge a window of this height has. */
export function rimOf(height: number): Rim {
  const h = Math.max(1, height);
  const sag = Math.min(RIM_TUNE.sagMost, h * RIM_TUNE.sag);
  const radius = (h * h) / 4 / (2 * sag) + sag / 2;
  return {
    sag,
    radius,
    out: (y) => {
      const d = y - h / 2;
      return sag - (radius - Math.sqrt(Math.max(0, radius * radius - d * d)));
    },
    lean: (y) => Math.asin(Math.max(-1, Math.min(1, (y - h / 2) / radius))),
  };
}

/** How long the light is in a window of this height. */
export function lightLength(height: number): number {
  return Math.min(RIM_TUNE.lightMost, height * RIM_TUNE.light);
}

/** The nearest the light's middle may come to `y` and still lie wholly on the edge. */
export function onRim(y: number, height: number): number {
  const m = lightLength(height) * 0.56;
  return Math.max(m, Math.min(height - m, y));
}

/** Where the light is, where it is going and how fast it runs, all of them down the edge. */
export interface Glide {
  at: number;
  to: number;
  speed: number;
}

/** Carry it on by `dt` seconds. Answers whether it has further to go. */
export function glide(g: Glide, dt: number): boolean {
  const k = RIM_TUNE.spring;
  const step = Math.min(0.034, Math.max(0, dt));
  g.speed += ((g.to - g.at) * k - g.speed * 2 * Math.sqrt(k)) * step;
  g.at += g.speed * step;
  if (Math.abs(g.to - g.at) >= 0.3 || Math.abs(g.speed) >= 4) return true;
  g.at = g.to;
  g.speed = 0;
  return false;
}

/** The gap between two height lines that puts about a dozen in `range` metres: one, two or five of something, as on any map. */
export function lineStep(range: number): number {
  const want = Math.max(0.5, range / 12);
  const ten = 10 ** Math.floor(Math.log10(want));
  const of = want / ten;
  return (of < 1.5 ? 1 : of < 3.5 ? 2 : of < 7.5 ? 5 : 10) * ten;
}

/** Ground of our own making, for a window opened before there is any under you: low rolling hills, the same each time. */
export function madeGround(x: number, z: number): number {
  const at = (i: number, j: number): number => {
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  let height = 0;
  let share = 90;
  let u = x / 620;
  let v = z / 620;
  for (let octave = 0; octave < 4; octave++) {
    const i = Math.floor(u);
    const j = Math.floor(v);
    const f = u - i;
    const g = v - j;
    const a = f * f * (3 - 2 * f);
    const b = g * g * (3 - 2 * g);
    height += share * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
    share *= 0.46;
    u = u * 2.1 + 17;
    v = v * 2.1 + 31;
  }
  return height;
}
