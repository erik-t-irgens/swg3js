// The textures' brightness, measured (small fixes 1, item 5; the cloud-light handoff's doc 09, part A, step 1): the arithmetic
// of `__debug.albedo()` and its false-colour view. A surface's base colour is its material's colour times its picture's mean,
// each texel taken from its sRGB bytes to linear light before the mean (a mean of the bytes, then decoded, reads darker: the
// curve is not straight), and its albedo is that colour's luminance. Beside it the real-world range for what it is, so the
// owner can see which kinds stand over the range before anything about the day's look moves (his answer: the textures are
// lowered only after the measurement, and toward reality by his eye).
//
// Pure: no three, no DOM; the node test runs it.
import { LUMA, srgbDecode } from './groundMath.ts';

/** One sRGB byte (0 to 255) as linear light (0 to 1): the sRGB curve's own two pieces (the ground's `srgbDecode`). */
export function srgbByteToLinear(b: number): number {
  return srgbDecode((b < 0 ? 0 : b > 255 ? 255 : b) / 255);
}

/** A table of the 256 bytes' linear values, made once. */
const BYTE_LINEAR = new Float64Array(256);
for (let i = 0; i < 256; i++) BYTE_LINEAR[i] = srgbByteToLinear(i);

/**
 * The mean linear colour of RGBA bytes (`data` from `start`, `count` bytes, every `step`-th texel; `srgb` false for bytes
 * already linear), into `out`; null where no texel was read. Texels of nought alpha are left out (a cut-out leaf's gaps are not
 * its colour).
 */
export function meanLinearInto(data: ArrayLike<number>, start: number, count: number, step: number, srgb: boolean, out: [number, number, number]): [number, number, number] | null {
  const s = step >= 1 ? Math.floor(step) : 1;
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  const end = Math.min(data.length, start + count);
  for (let i = start; i + 3 < end; i += 4 * s) {
    if (data[i + 3] === 0) continue;
    r += srgb ? BYTE_LINEAR[data[i] | 0] : data[i] / 255;
    g += srgb ? BYTE_LINEAR[data[i + 1] | 0] : data[i + 1] / 255;
    b += srgb ? BYTE_LINEAR[data[i + 2] | 0] : data[i + 2] / 255;
    n++;
  }
  if (n === 0) return null;
  out[0] = r / n;
  out[1] = g / n;
  out[2] = b / n;
  return out;
}

/** A linear colour's albedo: its luminance (Rec. 709's weights, the ground's `LUMA`). */
export function albedoOf(rgb: ArrayLike<number>): number {
  return LUMA[0] * rgb[0] + LUMA[1] * rgb[1] + LUMA[2] * rgb[2];
}

/** The base colour: the material's own colour (linear) times its picture's mean (linear), channel by channel, into `out`. */
export function baseColourInto(colour: ArrayLike<number>, picture: ArrayLike<number> | null, out: [number, number, number]): [number, number, number] {
  out[0] = colour[0] * (picture ? picture[0] : 1);
  out[1] = colour[1] * (picture ? picture[1] : 1);
  out[2] = colour[2] * (picture ? picture[2] : 1);
  return out;
}

/**
 * Real surfaces' albedo (linear, approximate: the handoff's doc 09, A4), by kind, each with the words of a family's, a
 * material's or a picture's name that say it.
 */
const ALBEDO_KINDS: readonly { kind: string; low: number; high: number; words: readonly string[] }[] = [
  { kind: 'fresh snow', low: 0.8, high: 0.9, words: ['snow', 'ice', 'frost'] },
  { kind: 'desert sand', low: 0.3, high: 0.45, words: ['sand', 'dune', 'desert', 'beach'] },
  { kind: 'dry grass', low: 0.2, high: 0.3, words: ['dry', 'straw', 'savanna', 'hay'] },
  { kind: 'green grass', low: 0.15, high: 0.25, words: ['grass', 'lawn', 'meadow', 'moss', 'field'] },
  { kind: 'asphalt', low: 0.05, high: 0.12, words: ['asphalt', 'tarmac', 'road'] },
  { kind: 'concrete', low: 0.25, high: 0.4, words: ['concrete', 'plaster', 'stucco', 'wall', 'stone', 'cement', 'pavement', 'street'] },
  { kind: 'white paint', low: 0.7, high: 0.85, words: ['white', 'paint'] },
  { kind: 'skin', low: 0.1, high: 0.5, words: ['skin', 'face', 'head', 'body', 'hand'] },
];

/** The kind a name says (the first of `ALBEDO_KINDS` whose word it holds, lower case compared), or null. */
export function albedoKindOf(name: string | null | undefined): (typeof ALBEDO_KINDS)[number] | null {
  if (!name) return null;
  const n = name.toLowerCase();
  for (const k of ALBEDO_KINDS) for (const w of k.words) if (n.includes(w)) return k;
  return null;
}

/** Where an albedo stands against a kind's range: 'under', 'within' or 'over' (or 'no kind'). */
export function albedoVerdict(a: number, kind: { low: number; high: number } | null): 'under' | 'within' | 'over' | 'no kind' {
  if (!kind) return 'no kind';
  return a < kind.low ? 'under' : a > kind.high ? 'over' : 'within';
}

/**
 * The false-colour view's bands (the handoff's): under 0.05, 0.05 to 0.5, 0.5 to 0.8, over 0.8, and the palette's entry each is
 * drawn in (blue, green, yellow, red: `src/core/palette.ts`).
 */
export const ALBEDO_BANDS: readonly { below: number; colour: 'pool' | 'good' | 'component' | 'bad'; words: string }[] = [
  { below: 0.05, colour: 'pool', words: 'under 0.05' },
  { below: 0.5, colour: 'good', words: '0.05 to 0.5' },
  { below: 0.8, colour: 'component', words: '0.5 to 0.8' },
  { below: Infinity, colour: 'bad', words: 'over 0.8' },
];

/** An albedo's band (`ALBEDO_BANDS`' index). */
export function albedoBand(a: number): number {
  for (let i = 0; i < ALBEDO_BANDS.length; i++) if (a < ALBEDO_BANDS[i].below) return i;
  return ALBEDO_BANDS.length - 1;
}
