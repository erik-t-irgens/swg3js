// Which big storms the weather brings, where each stands and when: a pure rule on the world's seed, its schedule's levels, the levels rain falls at there and its
// "Big storm chance". Nothing of it is kept or sent: two browsers that come to a world at different hours work out the same storms to the bit.
//
//   - A storm belongs to its rain. It is born `BIG_GROWS` before a rain of the schedule begins, stands grown as the first drop falls and for as long as it rains,
//     then rains out itself and is gone `BIG_FADES` after. So how long one lives is its rain's own length, and no number of anybody's.
//   - Rains too close for that share one: where the dry between two is shorter than a fading and a growing together, the second's storm would be born in the first
//     one's life, so one storm stands through both and what is dry between them. So no two of a world's are ever alive at once, and none has to give way.
//   - Each such rain, or row of rains, gets one draw against the chance, by the hash of its first step; a higher chance holds every storm a lower one does.
//   - The same hash gives the place it stands at in the middle of its rain: anywhere within 60 km of the world's middle, and nearer where the world's own haze would
//     hide it (`bigStormFar`), so seldom near the middle and now and then right over it. (It drifts there and on from there with its layer, which is its keeper's
//     work; by its middle, so that the storm of a long rain is no farther off at the end of it than at the start.)
//
// How long it grows and fades are the two starts of those sliders, never where a player's stand: those are one player's look, and this is everybody's.
//
// Pure: no three, no DOM. Not a frame's work: it makes a list.
import { levelAtStep, rand3, STEP_SECONDS } from '../../world/weatherSchedule.ts';
import { HERO_START } from './cloudHero.ts';

/** How long before its rain a big storm is born, and how long after it the last of it is gone, seconds. */
export const BIG_GROWS = HERO_START.grows * 60;
export const BIG_FADES = HERO_START.fades * 60;
/** The least dry steps that part two rains' storms: a fading and a growing, one after the other. */
const PARTS_AT = Math.ceil((BIG_GROWS + BIG_FADES) / STEP_SECONDS);
/**
 * The farthest from the world's middle it stands at the middle of its rain, metres: `most` in clear air; on a hazy world 600 m for each km its clear day reaches
 * (seen in the game: from 40 km Naboo's haze, 50 km on a clear day, left only a scrap of the flat top), and never less than `least`, as wide as the storm itself:
 * nearer, it would always stand overhead and its shape never be seen.
 */
export const BIG_FAR = { most: 60_000, least: 30_000, perClearKm: 600 };
/** That distance on a world whose clear day reaches `clearKm` (`airParams.ts`' `clearDayOf`: the saved one, the same for everybody, never the live slider). */
export function bigStormFar(clearKm: number): number {
  return Math.min(BIG_FAR.most, Math.max(BIG_FAR.least, BIG_FAR.perClearKm * clearKm));
}
/** How many of its rains bring one, on any world, as "Big storm chance" starts: one, every rain of every world it rains on. */
export const BIG_CHANCE = 1;
/** The longest row of rains the rule looks along, in the schedule's steps (two days): one without an end has no beginning anybody could find, and brings none. */
export const BIG_RAIN_MOST = 576;
/** The shape it wears, a number of `cloudHeroRun.ts`' list. */
export const BIG_SHAPE = 1;

/** The hash's salts for a rain's draw, and how far off and which way its storm stands. */
const DRAW = 8701;
const HOW_FAR = 8703;
const WHICH_WAY = 8704;

/** What a world hands the rule: its schedule's seed and weights, whether rain falls at each of its levels, the chance, and how far off one may stand, metres. */
export interface BigStormRule {
  seed: number;
  weights: readonly number[];
  rains: readonly boolean[];
  chance: number;
  far: number;
}
/**
 * One big storm: its rain's first step, its draw, its own moments (shared seconds: born; grown, as its rain begins; `rainsOut`, as that ends; gone), the world place
 * it stands at midway between the second and the third, and its shape.
 */
export interface BigStorm {
  rain: number;
  draw: number;
  born: number;
  grown: number;
  rainsOut: number;
  gone: number;
  x: number;
  z: number;
  shape: number;
}

/** Every rain's storm, those born at or after `from` and before `to` (shared seconds), in their order, whatever the chance. */
export function bigStormRains(r: BigStormRule, from: number, to: number): BigStorm[] {
  const out: BigStorm[] = [];
  if (!r.rains.some((s) => s)) return out;
  const rainsAt = (step: number): boolean => r.rains[levelAtStep(r.seed, r.weights, step)] === true;
  // Back to a dry stretch long enough to part two storms: whatever rains after it begins a storm of its own, from wherever one looks. (With none as far back as a row
  // of rains may last and a parting more at either end of it, this is the middle of one that is too long, and what is left of it is too long as well.)
  let step = Math.floor(from / STEP_SECONDS);
  for (let back = 0, dry = 0; back < BIG_RAIN_MOST + 2 * PARTS_AT && dry < PARTS_AT; back++) {
    step--;
    dry = rainsAt(step) ? 0 : dry + 1;
  }
  const end = Math.ceil((to + BIG_GROWS) / STEP_SECONDS);
  while (step < end) {
    if (!rainsAt(step)) {
      step++;
      continue;
    }
    const first = step;
    let last = step;
    // (Along to the dry that ends it; past `end`, no farther than tells whether it is too long.)
    for (step++; step - last <= PARTS_AT && (step < end || step - first <= BIG_RAIN_MOST + PARTS_AT); step++) if (rainsAt(step)) last = step;
    if (last - first >= BIG_RAIN_MOST) continue;
    const grown = first * STEP_SECONDS;
    const born = grown - BIG_GROWS;
    if (born < from || !(born < to)) continue;
    const rainsOut = (last + 1) * STEP_SECONDS;
    const far = r.far * Math.sqrt(rand3(r.seed, first, HOW_FAR));
    const way = rand3(r.seed, first, WHICH_WAY) * 2 * Math.PI;
    out.push({ rain: first, draw: rand3(r.seed, first, DRAW), born, grown, rainsOut, gone: rainsOut + BIG_FADES, x: far * Math.sin(way), z: far * Math.cos(way), shape: BIG_SHAPE });
  }
  return out;
}

/** Of the rains' storms, those the chance lets come. */
export function bigStormsOf(all: readonly BigStorm[], chance: number): BigStorm[] {
  return all.filter((s) => s.draw < chance);
}
/** The big storms born at or after `from` and before `to` (shared seconds), in their order. */
export function bigStormsBetween(r: BigStormRule, from: number, to: number): BigStorm[] {
  return r.chance > 0 ? bigStormsOf(bigStormRains(r, from, to), r.chance) : [];
}

/** How far the rule looks for the first storm after a moment, and in what strides, seconds: past it a world is said to bring none. */
const LOOKS = 4000 * 3600;
const STRIDE = 100 * 3600;
/** The last big storm born at or before a moment (shared seconds), or null where there is none in 4,000 hours. */
export function bigStormBefore(r: BigStormRule, at: number): BigStorm | null {
  for (let to = at; at - to < LOOKS; to -= STRIDE) {
    const got = bigStormsBetween(r, to - STRIDE, to === at ? at + 1e-3 : to);
    for (let i = got.length - 1; i >= 0; i--) if (got[i].born <= at) return got[i];
  }
  return null;
}
/** The first one born after it, the same way. */
export function bigStormAfter(r: BigStormRule, at: number): BigStorm | null {
  for (let from = at; from - at < LOOKS; from += STRIDE) for (const s of bigStormsBetween(r, from, from + STRIDE)) if (s.born > at) return s;
  return null;
}

/** The stretch of a world's schedule the hours between its storms are counted over: a year from the moment every world's drift is summed from, the same on every machine. */
const COUNT_FROM = Date.UTC(2026, 0, 1) / 1000;
const COUNT_HOURS = 8760;
/** The year's rains of the world last counted, so a slider being moved counts again and walks nothing. */
const counted = { world: '', rains: [] as BigStorm[] };
/** The hours between a world's big storms at a chance, counted over a year of its own schedule; nought where it brings none. */
export function bigStormHours(r: BigStormRule): number {
  if (!(r.chance > 0)) return 0;
  const world = `${r.seed} ${r.weights.join()} ${r.rains.join()}`;
  if (counted.world !== world) {
    counted.world = world;
    counted.rains = bigStormRains(r, COUNT_FROM, COUNT_FROM + COUNT_HOURS * 3600);
  }
  const n = bigStormsOf(counted.rains, r.chance).length;
  return n > 0 ? COUNT_HOURS / n : 0;
}
