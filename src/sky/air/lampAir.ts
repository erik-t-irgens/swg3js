// The light a lamp sends into the air before you: what the haze between the eye and whatever stands behind a lamp scatters of it toward the
// eye. A lamp in haze has a glow for the same reason a street lamp in fog has one, and this is that light worked out, not a picture of it.
//
// It is the known answer for a small lamp in even air seen once scattered (Sun, Ramamoorthi, Narasimhan and Nayar 2005, "A practical analytic
// single scattering model for real time rendering"; with a haze that throws light forward, Pegoraro and Parker 2009, "An analytical solution to
// single scattering in homogeneous participating media"). Along a line of sight that passes `h` metres from the lamp, the light one metre of air
// sends on falls with the square of its distance to the lamp. Written by the angle at which that metre is seen from the lamp and not by metres,
// the square goes out of it, and what is left is a sum of the haze's own scattering over a stretch of angles:
//
//   light = strength · haze · (what gets through to the lamp) · 2/h · (F(u, end) - F(u, start)),   F(u, m) = ∫ p(2ξ) · e^(-u · tan ξ) dξ
//
// with `u` the haze met over `h` metres, `p` the haze's scattering by angle, and ξ half the angle the light is turned by, nought where it goes
// straight on. F hangs on two numbers and no lamp, so it is worked out once into a small picture (`lampAirTable`) and read three times a lamp and
// pixel: at the eye, and at the nearest and the farthest thing the pixel stands for.
//
// Everything a pixel needs of ξ is `m = tan ξ / (1 + tan ξ)`, 0 to 1, which comes of the way along the line without an angle ever being
// taken (`lampAirPlace`).
//
// A lamp is as big as its glass: `h` is never taken under it (`h² + r²`), which is what a round lamp's light does near it, so the light is highest
// over the glass and endless nowhere.
//
// Pure: no three here, so the test works the very numbers the card is handed.
import { miePhase } from './airTwin.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The picture's columns, by `m`, and its rows, by `u / (1 + u)`: so many that the light told from it is within a five-hundredth of the sum it stands for. */
export const LAMP_AIR_TABLE = { width: 128, height: 64 } as const;

/** `m` for a place `along` metres past the point of a line nearest the lamp, `h` the line's distance from it. */
export function lampAirPlace(along: number, h: number): number {
  const x = along / h;
  const a = Math.sqrt(1 + x * x) + Math.abs(x);
  return x < 0 ? 1 / (1 + a) : a / (1 + a);
}

/** Steps the sum takes from one column to the next. */
const FINE = 12;

/** F over the whole picture, row by row, for a haze that throws light forward by `g`. The first column is nought. */
export function lampAirTable(g: number, width: number = LAMP_AIR_TABLE.width, height: number = LAMP_AIR_TABLE.height): Float32Array {
  const out = new Float32Array(width * height);
  for (let j = 0; j < height; j++) {
    const a = j / (height - 1);
    // (The last row stands for air no light gets a step through.)
    const u = a < 1 ? a / (1 - a) : 1e6;
    let sum = 0;
    for (let i = 1; i < width; i++) {
      for (let k = 0; k < FINE; k++) {
        const m = (i - 1 + (k + 0.5) / FINE) / (width - 1);
        const t = m / (1 - m);
        // dξ for a step of `m`: ξ = atan(t), t = m / (1 - m).
        const dm = 1 / (FINE * (width - 1));
        const dxi = dm / ((1 - m) * (1 - m) * (1 + t * t));
        const c = (1 - t * t) / (1 + t * t);
        sum += miePhase(c, g) * Math.exp(-u * t) * dxi;
      }
      out[j * width + i] = sum;
    }
  }
  return out;
}

/** F read back between the picture's numbers as the card reads it (straight from one to the next, both ways). */
export function readLampAir(table: Float32Array, u: number, m: number, width: number = LAMP_AIR_TABLE.width, height: number = LAMP_AIR_TABLE.height): number {
  const x = Math.min(Math.max(m, 0), 1) * (width - 1);
  const y = (Math.max(u, 0) / (1 + Math.max(u, 0))) * (height - 1);
  const i = Math.min(Math.floor(x), width - 2);
  const j = Math.min(Math.floor(y), height - 2);
  const fx = x - i;
  const fy = y - j;
  const at = (a: number, b: number): number => table[b * width + a];
  return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
}

/**
 * The light of a lamp of strength 1 the air of one line of sight sends to the eye. `to` is the metres along the line to the point nearest the lamp
 * (under nought where that lies behind the eye), `past` how far the line passes from its middle, `glass` its radius, `end` how far the line goes
 * before something stands in it, `scatters` and `takes` what a metre of the haze sends on and takes away. The card works the same sum in its own
 * words (`lampAirGraph` of `gpuLamps.ts`), and `lampGlow.test.ts` holds that to this.
 */
export function lampAirLight(table: Float32Array, to: number, past: number, glass: number, end: number, scatters: number, takes: number): number {
  const h = Math.sqrt(past * past + glass * glass);
  const u = takes * h;
  const from = readLampAir(table, u, lampAirPlace(-to, h));
  const till = readLampAir(table, u, lampAirPlace(end - to, h));
  return (scatters * Math.exp(-takes * to) * 2 * Math.max(till - from, 0)) / h;
}

/**
 * How far from a lamp a line of sight may pass and still be given light: its light there is `least`, or `most` metres where that is nearer. Along a
 * line that passes `h` metres off the sum is never over the whole of F, so nothing past it is over `least`. The card's own line for it is held to this
 * as well.
 */
export function lampAirReach(strength: number, whole: number, least: number, most: number): number {
  const r = (2 * strength * whole) / least;
  return r < most ? r : most;
}

// ---------------------------------------------------------------- what the drawing reads

/** A frame's lamps, as the record lays them (`Lamps.step` of `world/lamps/lamps.ts`) and the drawing reads them. */
export interface LampShow {
  /** How many rows are filled. */
  count: number;
  /** How many of them have a glow to be told: by day the blinking lights, the rooms' and the far fires have none, and the drawing lays none on. */
  glows: number;
  /** The rows (`LAMP_ROW` numbers each), in no order. */
  readonly data: Float32Array;
  /** The place they are told from, in the game's frame. */
  readonly eye: Float64Array;
}

/** The lamps as the drawing reads them (`world/lamps/lamps.ts`' `Lamps`): the frame's rows, how far the hour has them lit, and the air's record they stand in. */
export interface LampFeed {
  readonly show: LampShow;
  burn: number;
  air: ArrayLike<number> | null;
}

/** Where the world puts its lamps for the drawing, which stands in the picture's chain and knows no world; null until there is one. */
export const LAMP_FEED: { lamps: LampFeed | null } = { lamps: null };

// ---------------------------------------------------------------- the same on the card

/** `lampAirPlace` in the shading language `K`, `along` and `h` its nodes. */
export function lampAirPlaceNode(along: Any, h: Any, K: Any): Any {
  const { float, select, sqrt } = K;
  const x = along.div(h).toVar();
  const a = sqrt(x.mul(x).add(1)).add(x.abs()).toVar();
  return select(x.lessThan(0), float(1), a).div(a.add(1));
}

/** Where F stands in its picture for `u` and `m`: the middle of the first number to the middle of the last, both ways. */
export function lampAirUv(row: Any, m: Any, K: Any): Any {
  const { width, height } = LAMP_AIR_TABLE;
  return K.vec2(m.mul((width - 1) / width).add(0.5 / width), row.mul((height - 1) / height).add(0.5 / height));
}

/** The row `u` stands on, 0 to 1. */
export const lampAirRow = (u: Any): Any => u.div(u.add(1));
