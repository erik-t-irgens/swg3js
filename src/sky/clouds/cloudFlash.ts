// Lightning's light: which storm flashes, when, where in it and how bright, worked each frame from the shared clock and nothing kept. The bolt is not drawn: a flash is
// a ball of light inside a storm, written into the clouds' own record of lights (`CLOUD_GLOW`, `cloudGlow.ts`), and what is left of it at the camera (`FLASH_LAND`), by
// which the land is lit for that moment (`src/world/landFlash.ts`).
//
//   - Time goes in slots of `FLASH_FIXED.slot` seconds of the shared real time (never the clouds' own clock, which a slider runs faster). In each slot a hash of a storm's
//     own number and the slot's says whether that storm would flash; one alone does, over the whole sky: the big storm before any other, then the lowest hash. Every player
//     near the same storms sees the same flash at the same moment, whatever the frame they are at. (Two who stand so far apart that a storm at the edge of one's reach is
//     past the other's may differ, where that storm and another ask for the same slot.)
//   - A storm that grows does not flash, a grown one the most, one raining out less, a lingering anvil never; a common storm by its strength, and less than the big one.
//   - **Safe for eyes that flashes harm.** The published limit for pictures is no more than three flashes in any one second (WCAG 2.2, success criterion 2.3.1). A flash here
//     has one to three strokes, all begun within half a second of its beginning, which falls in the first half second of its slot: so no second holds more than three rises,
//     whatever storms stand and wherever the sliders are. Its colour is a cool white, never red.
//   - A flash that begins and ends between two frames is missed, and a long frame shows no double one: a frame asks only what stands at its own moment.
//
// Pure: no three, no DOM, nothing made in a frame.
import { CLOUD_GLOW } from './cloudGlow.ts';
import { CLOUD_LAYER_VEC4 } from './cloudLayers.ts';
import { CLOUD_SCALE } from './cloudScale.ts';
import { STORM_TUNE } from './cloudStorm.ts';
import { STORM_LIST, STORM_LIST_FLOATS, STORM_LIST_N } from './cloudStormTable.ts';

/**
 * The three sliders: how bright, how often and how large. Matters of taste. How large is against `reachLeast` and `reachMost`, at which a flash fills its whole storm; it starts at a
 * little over half of that, by which one lights a part of the storm and is still seen from every side of it. Its strength at its middle is the same at any size. (The least is where the
 * tower round a flash hides it from three sides in ten; at half as large as it starts it is hidden from seven, and one would look for the light in vain.)
 */
export const FLASH_TUNE = { bright: 1, often: 1, large: 0.6 };
export type FlashDial = keyof typeof FLASH_TUNE;
export const FLASH_RANGE: Readonly<Record<FlashDial, readonly [number, number]>> = { bright: [0, 3], often: [0, 4], large: [0.4, 1.5] };

/** What a flash is made by. */
export const FLASH_FIXED = {
  /** A slot of time, seconds: one flash at most in each. */
  slot: 2,
  /** How late in its slot it may begin, and how long it lives from there, seconds: a second and more lies between the last rise of one flash and the first of the next. */
  late: 0.5,
  lives: 0.95,
  /**
   * How a stroke comes and goes, seconds, and how long the next one waits. Real strokes follow each other by some 60 ms, three to five of them in a flash (CIGRE's technical
   * brochure 549, 2013, edited by V. A. Rakov: 3 to 5 strokes, a geometric mean of 60 ms between them); three is the most here, for the limit above, so they stand a little
   * wider apart.
   */
  rise: 0.025,
  fade: 0.09,
  gapLeast: 0.06,
  gapMore: 0.13,
  /**
   * Flashes a minute at a storm's strongest: the big one, and a common one of strength one. Small storms, the most there are, peak at 1 to 10 a minute, and one that breaks
   * things at 60 and more (Williams and others, 1999, counted round the Kennedy Space Center); so the big one keeps to the upper end of the small ones, and a common one far
   * under it, since some ten of those stand in one sky and "now and then" is what is wanted of them all together.
   */
  big: 8,
  common: 0.5,
  /** What is left of that as a storm rains out. */
  rainingOut: 0.4,
  /**
   * How bright a thick cloud is at the very middle of a strong flash, where one is white. That middle is never seen: it stands deep in the storm, and what comes out through some
   * kilometres of cloud is a tenth of it and less, so this is far over white.
   */
  strength: 24,
  /**
   * Where in the tower: how far from its middle, as shares of its half-width, and how high, as shares of the way from its base to its top. Deep in it, so a flash shows from every
   * side and through the storm's own shape (one near the skin is a small white ball on one side, and nothing from the other), and low enough to light the underside the land lies
   * under.
   */
  outLeast: 0,
  outMost: 0.5,
  lowest: 0.12,
  highest: 0.55,
  /** How far its light reaches in the cloud at a size of one (`FLASH_TUNE.large`), as shares of that same height: one lights a part of the tower, another the whole of it and half the anvil, as droplets pass light on. */
  reachLeast: 0.8,
  reachMost: 1.6,
  /** Its light, linear: a cool white. */
  r: 0.78,
  g: 0.87,
  b: 1,
  /** How near it must be to light the land whole at a size of one, metres: about as far as the underside it lights is wide, so a smaller one's is as much shorter. From there it falls by the square of the distance, and by the distance once more, since the lit storm sinks toward the horizon and lies ever flatter on the ground. */
  landWhole: 8000,
} as const;

/** What the run hands it each frame (fields: no number crosses a call). */
export const FLASH_IN = {
  /** The shared real time, seconds. */
  t: 0.5,
  /** Whether flashes show at all: "Lightning flashes" on the Graphics page (1 on, 0 off). */
  on: 1,
  /** The camera the storm list is measured from, world metres. */
  camX: 0.5,
  camY: 0.5,
  camZ: 0.5,
};
/** What is left of the flash at the camera: [0] how strong, nought to `bright`; [1] to [3] the way to it, a unit way (y up); [4] how far it is, metres. */
export const FLASH_LAND = new Float64Array(5);
/** A flash thrown or held from the console: nought none, 1 thrown at the moment `at`, 2 held `since` seconds after it began; `n` the number it is worked from, as a slot's. */
export const FLASH_HAND = { how: 0, at: 0.5, since: 0.5, n: 0 };

/** The frame's workings, kept: which row of the storm list, how high its strokes stand, the seconds since it began. */
const W = new Float64Array(6);
const W_ROW = 0;
const W_NOW = 1;
const W_SINCE = 2;
const W_BEST = 3;
/** A flash's own draws, nought to one: how late, how many strokes, two gaps, two later strokes' heights, its strength, its way round, how far out, how high, how large, its number. */
const DRAWS = 12;
const D = new Float64Array(DRAWS);
const HU = new Uint32Array(2);
/** The map's PCG on a kept word (no hash crosses a call). */
function pcg(): void {
  const v = HU[0];
  const state = (Math.imul(v | 0, 747796405) + 2891336453) >>> 0;
  const word = Math.imul(((state >>> ((state >>> 28) + 4)) ^ state) | 0, 277803737) >>> 0;
  HU[0] = (word >>> 22) ^ word;
}
/** The hash of the storm in row `W[W_ROW]` and the slot in `SLOT_AT[0]`, into `HU[0]`. */
const SLOT_AT = new Float64Array(1);
function hashOf(): void {
  HU[0] = STORM_LIST[W[W_ROW] * STORM_LIST_FLOATS + 12] >>> 0;
  pcg();
  HU[0] = (HU[0] ^ Math.imul(SLOT_AT[0] | 0, 0x9e3779b1)) >>> 0;
  pcg();
}

/** Which storm flashes in the slot, its row into `W[W_ROW]`, or -1. */
function askAll(): void {
  const L = STORM_LIST;
  const n = STORM_LIST_N[0];
  const F = FLASH_FIXED;
  let row = -1;
  W[W_BEST] = 2;
  for (let i = 0; i < n; i++) {
    const o = i * STORM_LIST_FLOATS;
    const stage = L[o + 4];
    const big = L[o + 13] > 0.5;
    W[W_ROW] = i;
    hashOf();
    // (How many a minute, by plain branches into a kept slot.)
    W[W_NOW] = 0;
    if (stage === 2) W[W_NOW] = F.common * L[o + 5];
    if (stage === 3) W[W_NOW] = F.common * L[o + 5] * F.rainingOut;
    if (big && stage === 2) W[W_NOW] = F.big;
    if (big && stage === 3) W[W_NOW] = F.big * F.rainingOut;
    const drawn = (HU[0] >>> 8) / 16777216;
    if (!(drawn < (W[W_NOW] * FLASH_TUNE.often * F.slot) / 60)) continue;
    if (big) {
      row = i;
      break;
    }
    if (drawn < W[W_BEST]) {
      W[W_BEST] = drawn;
      row = i;
    }
  }
  W[W_ROW] = row;
}
/** Which storm a flash from the console goes to: the big one, or the nearest that is grown, or the nearest; its row into `W[W_ROW]`, or -1 with none in reach. */
function handAll(): void {
  const L = STORM_LIST;
  const n = STORM_LIST_N[0];
  let row = -1;
  W[W_BEST] = Infinity;
  for (let i = 0; i < n; i++) {
    const o = i * STORM_LIST_FLOATS;
    W[W_NOW] = L[o + 1] * L[o + 1] + L[o + 2] * L[o + 2];
    // (A grown one before any that is not, the big one before any at all, by lengths no storm list holds.)
    if (L[o + 4] !== 2) W[W_NOW] += 1e12;
    if (L[o + 13] > 0.5) W[W_NOW] -= 1e13;
    if (W[W_NOW] < W[W_BEST]) {
      W[W_BEST] = W[W_NOW];
      row = i;
    }
  }
  W[W_ROW] = row;
}
/** The flash's own draws from the hash of its storm and slot. */
function draw(): void {
  hashOf();
  for (let i = 0; i < DRAWS; i++) {
    HU[0] = (HU[0] + 0x68bc21eb) >>> 0;
    pcg();
    D[i] = (HU[0] >>> 8) / 16777216;
  }
}
/** How high the strokes stand `W[W_SINCE]` seconds after the first began, nought to one, into `W[W_NOW]`. */
function strokes(): void {
  const F = FLASH_FIXED;
  W[W_NOW] = 0;
  let from = 0;
  for (let k = 0; k < 3; k++) {
    // (A third have one stroke, a third two, a third three.)
    if (k > D[1] * 3) break;
    if (k > 0) from += F.gapLeast + F.gapMore * D[1 + k];
    const s = W[W_SINCE] - from;
    if (!(s > 0)) break;
    let high = Math.min(1, s / F.rise) * Math.exp(-Math.max(0, s - F.rise) / F.fade);
    if (k > 0) high *= 0.45 + 0.5 * D[3 + k];
    if (high > W[W_NOW]) W[W_NOW] = high;
  }
  // (Gone whole at the end of its life.)
  W[W_NOW] *= Math.min(1, Math.max(0, (F.lives - W[W_SINCE]) / 0.15));
}

/** No flash stands: a world left, the clouds put out. */
export function flashNone(): void {
  CLOUD_GLOW.flashes = 0;
  FLASH_LAND.fill(0);
}
/**
 * The frame's flash, if one stands, into the clouds' record of lights and `FLASH_LAND`: after the storm table's step and the hero storm's, whose list it reads; `stack` the
 * layers as packed (their bases).
 */
export function flashStep(stack: Float32Array): void {
  const G = CLOUD_GLOW;
  const I = FLASH_IN;
  const F = FLASH_FIXED;
  const L = STORM_LIST;
  const A = FLASH_LAND;
  G.flashes = 0;
  A[0] = 0;
  G.flashEye[0] = I.camX;
  G.flashEye[1] = I.camY;
  G.flashEye[2] = I.camZ;
  if (I.on < 0.5) return;
  const H = FLASH_HAND;
  if (H.how === 1 && !(I.t - H.at < F.lives && I.t >= H.at)) H.how = 0;
  SLOT_AT[0] = Math.floor(I.t / F.slot);
  if (H.how > 0) {
    SLOT_AT[0] = H.n;
    handAll();
  } else askAll();
  if (W[W_ROW] < 0) return;
  draw();
  W[W_SINCE] = I.t - SLOT_AT[0] * F.slot - F.late * D[0];
  if (H.how === 1) W[W_SINCE] = I.t - H.at;
  if (H.how === 2) W[W_SINCE] = H.since;
  strokes();
  if (!(W[W_NOW] > 0)) return;
  const o = W[W_ROW] * STORM_LIST_FLOATS;
  const sc = CLOUD_SCALE[0];
  // (The base its layer's own, the storm's top its own now; the half-width of a tower the storms' slider's.)
  const base = stack[L[o] * CLOUD_LAYER_VEC4 * 4];
  const high = L[o + 6] - base;
  // (A smaller one stands as much nearer the middle, or its light would not reach the skin of the side away from it.)
  const out = 500 * STORM_TUNE.width * sc * (F.outLeast + (F.outMost - F.outLeast) * D[8]) * Math.min(1, FLASH_TUNE.large);
  const round = 2 * Math.PI * D[7];
  const g = G.flash;
  g[0] = L[o + 1] + out * Math.cos(round);
  g[1] = base + high * (F.lowest + (F.highest - F.lowest) * D[9]) - I.camY;
  g[2] = L[o + 2] + out * Math.sin(round);
  g[3] = high * (F.reachLeast + (F.reachMost - F.reachLeast) * D[10]) * FLASH_TUNE.large;
  g[4] = F.r;
  g[5] = F.g;
  g[6] = F.b;
  // (Few are the strongest: most stand between a half and that.)
  const strong = (0.5 + 0.5 * D[6]) * W[W_NOW] * FLASH_TUNE.bright;
  g[7] = F.strength * strong;
  g[8] = D[11];
  g[9] = base - I.camY;
  g[10] = L[o + 6] - I.camY;
  if (!(g[7] > 0)) return;
  G.flashes = 1;
  // (It comes to the land out of the cloud's underside below the flash: the height from the camera up to the storm's base, and none between that and the flash itself.)
  let up = 0;
  if (g[9] > 0) up = g[9];
  else if (g[1] < 0) up = g[1];
  const far = Math.sqrt(g[0] * g[0] + up * up + g[2] * g[2]);
  const whole = F.landWhole * FLASH_TUNE.large;
  const near = whole / Math.max(far, whole);
  A[0] = strong * near * near * near;
  A[4] = Math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]);
  A[1] = g[0] / Math.max(A[4], 1);
  A[2] = g[1] / Math.max(A[4], 1);
  A[3] = g[2] / Math.max(A[4], 1);
}

/** A flash thrown now, one held at its height for a still, or neither (the console's `clouds({ flash })`); words come back. */
export function flashByHand(v: unknown): string[] {
  const H = FLASH_HAND;
  if (v === null) {
    H.how = 0;
    return ['flash: let go; the storms flash by themselves again'];
  }
  const since = v === 'hold' ? FLASH_FIXED.rise : Number(v);
  if (v !== 'now' && !(since >= 0 && since <= FLASH_FIXED.lives)) return [`flash takes 'now' (one flash, at once), 'hold' (one held at its height, for a still), the seconds after its beginning to hold it at (0 to ${FLASH_FIXED.lives}), or null (let go)`];
  if (FLASH_IN.on < 0.5) return ['flash: "Lightning flashes" is off on the Graphics page (Water and weather), and none shows until it is on'];
  if (!(STORM_LIST_N[0] > 0)) return ["flash: no storm stands in reach; clouds({ storm: 'next' }) goes to the next big one, clouds({ storm: { at: 'here' } }) stands one here"];
  // (One held already keeps its place and its draws, so its moments can be walked through one still at a time.)
  if (H.how !== 2 || v === 'now') H.n = Math.floor(FLASH_IN.t / FLASH_FIXED.slot);
  H.how = v === 'now' ? 1 : 2;
  H.at = FLASH_IN.t;
  H.since = since;
  const where = 'in the big storm, or the nearest where none stands';
  return [v === 'now' ? `flash: one thrown ${where}` : `flash: one held ${v === 'hold' ? 'at its height' : `${since} s after its beginning`} ${where}; clouds({ flash: null }) lets it go`];
}
/** The sliders set by their names (`clouds({ tune: { flash: { bright: 2 } } })`), each held to its range; words come back for what was refused. */
export function tuneFlash(o: Record<string, unknown>): string[] {
  const said: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    if (!Object.hasOwn(FLASH_TUNE, k)) said.push(`${k} is not a dial of the lightning (${Object.keys(FLASH_TUNE).join(', ')})`);
    else if (typeof v !== 'number' || !Number.isFinite(v)) said.push(`${k} wants a number`);
    else {
      const [lo, hi] = FLASH_RANGE[k as FlashDial];
      FLASH_TUNE[k as FlashDial] = v < lo ? lo : v > hi ? hi : v;
    }
  }
  return said;
}
/** What stands now, for the console. */
export function flashReport(): Record<string, unknown> {
  const g = CLOUD_GLOW.flash;
  const tenth = (v: number): number => Math.round(v * 10) / 10;
  const n = STORM_LIST_N[0];
  let grown = 0;
  let big = 0;
  for (let i = 0; i < n; i++) {
    const o = i * STORM_LIST_FLOATS;
    if (STORM_LIST[o + 4] === 2) grown++;
    if (STORM_LIST[o + 13] > 0.5) big = STORM_LIST[o + 4] === 2 || STORM_LIST[o + 4] === 3 ? 1 : 0;
  }
  return {
    on: FLASH_IN.on > 0.5,
    ...FLASH_TUNE,
    byHand: FLASH_HAND.how === 2 ? 'one held' : FLASH_HAND.how === 1 ? 'one thrown' : null,
    now: CLOUD_GLOW.flashes > 0 ? { km: tenth(FLASH_LAND[4] / 1000), highKm: tenth(g[1] / 1000), radiusKm: tenth(g[3] / 1000), strength: tenth(g[7]), onTheLand: Math.round(FLASH_LAND[0] * 1000) / 1000 } : null,
    stormsThatMay: `${grown} grown in reach${big ? ', the big one among them or raining out' : ''}`,
    note: "clouds({ flash: 'now' }) throws one, clouds({ flash: 'hold' }) holds one for a still, clouds({ flash: null }) lets it go; clouds({ tune: { flash: { bright: 2, often: 2, large: 1 } } })",
  };
}
