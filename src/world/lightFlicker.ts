// How a light of the owner's flickers (Map-maker II's wave of the rooms' lights): a pure function of the shared clock and the
// light's own key, so every browser in a room sees the same candle gutter at the same instant with nothing sent between
// them, as the weather is shared (`weatherSchedule.ts`). A light's key is hashed once, when the pool plans it (`flickerSeed`);
// a frame asks `flickerIn` through a kept record, so no number crosses a call the compiler may leave out (the aim's lesson)
// and nothing is made.
//
// The shapes (every number of them ours, the owner's to move live through `__debug.roomLights({ tune: { flicker } })` and the
// debug menu's sliders): **candle** a smooth wander of value noise at the rate, two octaves; **pulse** a cosine breathing
// once a cycle; **strobe** full and dark for a share of each cycle each; **broken** a tube that holds, then on a share of
// its cycles drops out for part of one and stutters back. Each answers a multiplier from `1 - depth` to 1.
//
// The game's own fires and lamps have shapes of their own, by what burns (`burnIn`).
//
// Pure, no imports. Rule for this file (node runs it with type stripping): no enum, no namespace, no constructor parameter
// properties.

/** A shape's number, as a planned light keeps it (a string compared in a frame is a compare of its own). */
export const FLICKER_CODE: Readonly<Record<string, number>> = { none: 0, candle: 1, pulse: 2, strobe: 3, broken: 4 };

/**
 * The shapes' own numbers (ours, feel): the candle's second octave's share and how much faster it runs, the strobe's share of
 * a cycle lit, and the broken tube's share of cycles that drop out, how long a drop lasts as a share of its cycle and how
 * many times it stutters back.
 */
export const FLICKER_TUNE = {
  /** The candle's second octave: half again as fast and a third as strong, a guttering over the wander. */
  candleFine: 0.35,
  candleFineRate: 2.7,
  /** A strobe is lit half of each cycle. */
  strobeLit: 0.5,
  /** A broken tube: one cycle in four drops out, for a third of the cycle, stuttering three times on the way back. */
  brokenShare: 0.25,
  brokenDrop: 0.35,
  brokenStutter: 3,
};

/** A light's key hashed (FNV-1a over its characters, 32 bits): its own seed, the same in every browser. */
export function flickerSeed(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A whole number and a seed to a fraction from 0 to 1 (a hash of the two, 32 bits): lickerIn writes these lines out; the tests hold it to them. */
export function hash01(n: number, seed: number): number {
  let h = (Math.imul(n | 0, 0x9e3779b1) ^ seed) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

/** Smooth value noise at `x` (cells of one), 0 to 1 (written out in `flickerIn`; the tests hold it to this). */
export function valueNoise(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const a = hash01(i, seed);
  const b = hash01(i + 1, seed);
  const s = f * f * (3 - 2 * f);
  return a + (b - a) * s;
}

/** What a frame asks of a flicker, one kept record: the shape's code, its rate, its depth, the light's seed, the clock in seconds; `out` its answer. */
export interface FlickerAsk {
  code: number;
  rate: number;
  depth: number;
  seed: number;
  t: number;
  out: number;
}

/** A record with nothing in it, its numbers fractions from the start (a field that starts whole boxes every fraction written into it). */
export function flickerAsk(): FlickerAsk {
  return { code: 0, rate: 0.5, depth: 0.5, seed: 0, t: 0.5, out: 1.5 };
}

/**
 * The flicker's multiplier at the ask's moment, into `ask.out`: 1 for none, from `1 - depth` to 1 for a shape. Nothing is
 * made; every number stays in here or in the record.
 */
export function flickerIn(ask: FlickerAsk): void {
  const code = ask.code;
  const depth = ask.depth;
  if (code === 0 || !(depth > 0)) {
    ask.out = 1;
    return;
  }
  const T = FLICKER_TUNE;
  const x = ask.t * ask.rate;
  const seed = ask.seed;
  let v = 1;
  if (code === 1) {
    // A candle: a slow wander and a quicker guttering over it, both at the light's own seed. Value noise written out here
    // (`valueNoise`, `hash01` below are the same lines): a helper's answer handed back across a call the compiler leaves out
    // is boxed, a frame, a light.
    let slow = 0;
    let fine = 0;
    for (let o = 0; o < 2; o++) {
      const xx = o === 0 ? x : x * T.candleFineRate;
      const sd = o === 0 ? seed : (seed ^ 0x5bd1e995) >>> 0;
      const i = Math.floor(xx);
      const f = xx - i;
      let h = (Math.imul(i | 0, 0x9e3779b1) ^ sd) >>> 0;
      h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
      h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
      const a = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
      let g = (Math.imul((i + 1) | 0, 0x9e3779b1) ^ sd) >>> 0;
      g = Math.imul(g ^ (g >>> 16), 0x85ebca6b) >>> 0;
      g = Math.imul(g ^ (g >>> 13), 0xc2b2ae35) >>> 0;
      const b = ((g ^ (g >>> 16)) >>> 0) / 4294967296;
      const s = f * f * (3 - 2 * f);
      if (o === 0) slow = a + (b - a) * s;
      else fine = a + (b - a) * s;
    }
    v = (1 - T.candleFine) * slow + T.candleFine * fine;
  } else if (code === 2) {
    // A pulse: a cosine once a cycle, its phase the light's own.
    const ph = (seed & 0xffff) / 65536;
    v = 0.5 + 0.5 * Math.cos((x + ph) * Math.PI * 2);
  } else if (code === 3) {
    // A strobe: lit for a share of each cycle, its phase the light's own.
    const ph = (seed & 0xffff) / 65536;
    const f = x + ph - Math.floor(x + ph);
    v = f < T.strobeLit ? 1 : 0;
  } else {
    // A broken tube: whole cycles, a share of them dropping out for part of the cycle and stuttering back.
    const n = Math.floor(x);
    const f = x - n;
    let h = (Math.imul(n | 0, 0x9e3779b1) ^ seed) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    if (((h ^ (h >>> 16)) >>> 0) / 4294967296 < T.brokenShare && f < T.brokenDrop) {
      const k = Math.floor((f / T.brokenDrop) * (T.brokenStutter * 2 + 1));
      v = k % 2 === 0 ? 0 : 1;
    } else v = 1;
  }
  ask.out = 1 - depth * (1 - v);
}

// ---- What burns ------------------------------------------------------------------------------------------------------------------
//
// The game's own lamps and fires (`lamps/lampEffects.ts`) waver by what they are, not by a rate and a depth of the owner's: a fire swells
// slowly with quick licks over it and its light wanders a few centimetres, a torch does the same quicker and smaller, a small flame stands
// nearly still and dips now and then, coals breathe. Electric light is steady; only a broken lamp drops out and stutters, by the shape
// above. Unlike the shapes above these swing both ways about 1, so that a fire is as bright on the whole however much it flickers.

/** What burns, by number: 0 is anything steady. */
export const BURNS = { steady: 0, fire: 1, torch: 2, small: 3, coals: 4, broken: 5 } as const;

/** One kind's numbers, all of them ours by feel: how often it swells and licks a second and how far its light goes with each, how often it may dip and how deep, how far the light wanders, metres, and how often. */
export interface BurnShape {
  swell: number;
  swells: number;
  lick: number;
  licks: number;
  dip: number;
  dips: number;
  wander: number;
  sway: number;
}
export const BURN_TUNE: { fire: BurnShape; torch: BurnShape; small: BurnShape; coals: BurnShape; broken: { rate: number; depth: number } } = {
  fire: { swell: 0.7, swells: 0.2, lick: 6.3, licks: 0.16, dip: 0, dips: 0, wander: 0.07, sway: 1.3 },
  torch: { swell: 1.3, swells: 0.13, lick: 9.1, licks: 0.13, dip: 0, dips: 0, wander: 0.03, sway: 2.3 },
  // A candle's flame is four centimetres wide: its light moves by a tenth of that.
  small: { swell: 0.4, swells: 0.03, lick: 3.7, licks: 0.02, dip: 1.1, dips: 0.3, wander: 0.004, sway: 0.9 },
  coals: { swell: 0.23, swells: 0.22, lick: 0, licks: 0, dip: 0, dips: 0, wander: 0, sway: 0 },
  broken: { rate: 1.1, depth: 0.95 },
};
const SHAPE_OF: readonly (BurnShape | null)[] = [null, BURN_TUNE.fire, BURN_TUNE.torch, BURN_TUNE.small, BURN_TUNE.coals, null];
/** A dip comes where its own wander stands over this, a fifth of the time. */
const DIP_FROM = 0.7;

/** What a frame asks of something that burns, one kept record: what it is (`BURNS`), its own number (`placeSeed`), the clock in seconds and how much of the wavering is wanted (1 the shape's own, 0 none); then its light, about 1, and how far that has wandered, metres. */
export interface BurnAsk {
  kind: number;
  seed: number;
  t: number;
  much: number;
  light: number;
  x: number;
  y: number;
  z: number;
}

/** A record with nothing in it, its numbers fractions from the start. */
export function burnAsk(): BurnAsk {
  return { kind: 0, seed: 0.5, t: 0.5, much: 0.5, light: 1.5, x: 0.5, y: 0.5, z: 0.5 };
}

const wave = new Float64Array(5);
const TUBE = flickerAsk();

/**
 * How something burns at the ask's moment, into the ask. The light in the air and the flame that is drawn both ask it with the same number of
 * their own, so they waver as one. Nothing is made.
 */
export function burnIn(ask: BurnAsk): void {
  const kind = ask.kind;
  const much = ask.much;
  ask.light = 1;
  ask.x = 0;
  ask.y = 0;
  ask.z = 0;
  if (kind === 0 || !(much > 0)) return;
  // A whole number out of the fraction, told apart for each wave below.
  const seed = Math.floor(ask.seed * 65536);
  if (kind === BURNS.broken) {
    TUBE.code = 4;
    TUBE.rate = BURN_TUNE.broken.rate;
    TUBE.depth = BURN_TUNE.broken.depth * (much < 1 ? much : 1);
    TUBE.seed = seed;
    TUBE.t = ask.t;
    flickerIn(TUBE);
    ask.light = TUBE.out;
    return;
  }
  const S = SHAPE_OF[kind]!;
  // Five wanders of value noise, written out here as in `flickerIn`: the swell, the licks, the dips, and the light's place both ways.
  for (let k = 0; k < 5; k++) {
    const rate = k === 0 ? S.swell : k === 1 ? S.lick : k === 2 ? S.dip : S.sway;
    if (rate === 0) {
      wave[k] = 0.5;
      continue;
    }
    const x = ask.t * rate;
    const i = Math.floor(x);
    const f = x - i;
    const sd = Math.imul(seed + 1, 0x5bd1e995 + k * 0x3c6ef372) >>> 0;
    let h = (Math.imul(i | 0, 0x9e3779b1) ^ sd) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    const a = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    let g = (Math.imul((i + 1) | 0, 0x9e3779b1) ^ sd) >>> 0;
    g = Math.imul(g ^ (g >>> 16), 0x85ebca6b) >>> 0;
    g = Math.imul(g ^ (g >>> 13), 0xc2b2ae35) >>> 0;
    const b = ((g ^ (g >>> 16)) >>> 0) / 4294967296;
    wave[k] = a + (b - a) * (f * f * (3 - 2 * f));
  }
  let dip = (wave[2] - DIP_FROM) / (1 - DIP_FROM);
  dip = dip > 0 ? dip * (2 - dip) : 0;
  const light = 1 + much * (S.swells * (2 * wave[0] - 1) + S.licks * (2 * wave[1] - 1) - S.dips * dip);
  ask.light = light > 0.1 ? light : 0.1;
  // A flame that swells stands higher.
  const w = much * S.wander;
  ask.x = w * (2 * wave[3] - 1);
  ask.y = w * (2 * wave[0] - 1);
  ask.z = w * (2 * wave[4] - 1);
}

/** A number of its own for a place, 0 to 1, by its decimetres: a whole share of 65,536, so it is the same whatever it was kept in. */
export function placeSeed(x: number, y: number, z: number): number {
  let h = Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(y * 10), 19349663) ^ Math.imul(Math.round(z * 10), 83492791);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 16) / 65536;
}

/** The multiplier as a plain answer (the tests' and the console's): `flickerIn` through a record of its own. */
const PLAIN = flickerAsk();
export function flickerAt(code: number, rate: number, depth: number, seed: number, t: number): number {
  PLAIN.code = code;
  PLAIN.rate = rate;
  PLAIN.depth = depth;
  PLAIN.seed = seed;
  PLAIN.t = t;
  flickerIn(PLAIN);
  return PLAIN.out;
}
