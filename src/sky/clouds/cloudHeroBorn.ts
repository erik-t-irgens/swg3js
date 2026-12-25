// Which big storms the weather brings, where each stands and when: a pure rule on the world's seed, its schedule's levels and its "Big storm chance". Nothing of it is
// kept or sent: two browsers that come to a world at different hours work out the same storms to the bit.
//
//   - A stormy spell is a stretch of the schedule at the levels the world thunders at, its clearest level left out. One that lasts `BIG_GROWS` or longer, so that a
//     storm born in it is grown before it ends, gets one draw against the chance; a higher chance holds every spell a lower one does.
//   - The spell's own hash gives the moment of its birth, early enough to be grown while the spell lasts, and the place it stands at once grown: anywhere within
//     60 km of the world's middle, and nearer where the world's own haze would hide it (`bigStormFar`), so seldom near the middle and now and then right over it.
//     (From there it drifts with its layer, which is its keeper's work.)
//   - One at a time: a storm whose life would begin within another's gives way. That is judged by the draws alone, never by whether the other gave way itself, so the
//     answer hangs on a few hours of the schedule and not on where somebody began to look.
//
// Its life is the two starts of "Big storm life" and "Stays grown", never where a player's sliders stand: those are one player's look, and this is everybody's.
//
// Pure: no three, no DOM. Not a frame's work: it makes a list.
import { levelAtStep, rand3, STEP_SECONDS } from '../../world/weatherSchedule.ts';
import { HERO_START } from './cloudHero.ts';

/** A big storm's whole life, seconds, and how long after its birth it counts as grown: its top at the ceiling and its anvil all but spread, at every world's ceiling. */
export const BIG_LIFE = HERO_START.life * 60;
export const BIG_GROWS = 50 * 60;
/**
 * The farthest from the world's middle it stands at that moment, metres: `most` in clear air; on a hazy world 600 m for each km its clear day reaches (seen in the
 * game: from 40 km Naboo's haze, 50 km on a clear day, left only a scrap of the flat top), and never less than `least`, as wide as the storm itself: nearer, it
 * would always stand overhead and its shape never be seen.
 */
export const BIG_FAR = { most: 60_000, least: 30_000, perClearKm: 600 };
/** That distance on a world whose clear day reaches `clearKm` (`airParams.ts`' `clearDayOf`: the saved one, the same for everybody, never the live slider). */
export function bigStormFar(clearKm: number): number {
  return Math.min(BIG_FAR.most, Math.max(BIG_FAR.least, BIG_FAR.perClearKm * clearKm));
}
/** The longest spell the rule looks along, in the schedule's steps (two days): one without an end has no beginning anybody could find, and brings none. */
export const BIG_SPELL_MOST = 576;
/** The shape it wears, a number of `cloudHeroRun.ts`' list. */
export const BIG_SHAPE = 1;

/** The hash's salts for a spell's draw, the moment of its birth, and how far off and which way it stands. */
const DRAW = 8701;
const WHEN = 8702;
const HOW_FAR = 8703;
const WHICH_WAY = 8704;

/** What a world hands the rule: its schedule's seed and weights, whether each level is one of its storm levels, the chance, and how far off one may stand, metres. */
export interface BigStormRule {
  seed: number;
  weights: readonly number[];
  stormy: readonly boolean[];
  chance: number;
  far: number;
}
/** One big storm: its spell's first step, its draw, the moments (shared seconds) it is born, grown and gone, the world place it stands at when grown, and its shape. */
export interface BigStorm {
  spell: number;
  draw: number;
  born: number;
  grown: number;
  gone: number;
  x: number;
  z: number;
  shape: number;
}

/** A world's storm levels, from the share of thunder at each (`cloudClimate.ts`): where it thunders at all, but for its clearest level, which is no spell of anything. */
export function stormyLevels(thunder: readonly number[] | null | undefined, levels: number): boolean[] {
  return Array.from({ length: levels }, (_, k) => k > 0 && ((thunder ?? [])[Math.min(k, (thunder ?? []).length - 1)] ?? 0) > 0);
}

/** Every spell long enough to bring a storm, as the storm it would bring, those born at or after `from` and before `to` (shared seconds), in their order, whatever the chance. */
export function bigStormSpells(r: BigStormRule, from: number, to: number): BigStorm[] {
  const out: BigStorm[] = [];
  if (!r.stormy.some((s) => s)) return out;
  const stormyAt = (step: number): boolean => r.stormy[levelAtStep(r.seed, r.weights, step)] === true;
  const grows = BIG_GROWS / STEP_SECONDS;
  let step = Math.floor(from / STEP_SECONDS);
  // A spell under way there is taken from its own beginning.
  for (let back = 0; back < BIG_SPELL_MOST && stormyAt(step - 1); back++) step--;
  const end = Math.ceil(to / STEP_SECONDS);
  while (step < end) {
    if (!stormyAt(step)) {
      step++;
      continue;
    }
    const first = step;
    while (step - first <= BIG_SPELL_MOST && stormyAt(step)) step++;
    const lasts = step - first;
    if (lasts > BIG_SPELL_MOST) {
      while (step < end && stormyAt(step)) step++;
      continue;
    }
    if (lasts < grows) continue;
    const born = (first + rand3(r.seed, first, WHEN) * (lasts - grows)) * STEP_SECONDS;
    if (born < from || !(born < to)) continue;
    const far = r.far * Math.sqrt(rand3(r.seed, first, HOW_FAR));
    const way = rand3(r.seed, first, WHICH_WAY) * 2 * Math.PI;
    out.push({ spell: first, draw: rand3(r.seed, first, DRAW), born, grown: born + BIG_GROWS, gone: born + BIG_LIFE, x: far * Math.sin(way), z: far * Math.cos(way), shape: BIG_SHAPE });
  }
  return out;
}

/** Of the spells' storms in their order, those the chance lets come and no other's life holds back. (The first of a list may be held back by one before it: a list begins a life early.) */
export function bigStormsOf(all: readonly BigStorm[], chance: number): BigStorm[] {
  const drawn = all.filter((s) => s.draw < chance);
  return drawn.filter((s, i) => !(i > 0 && s.born < drawn[i - 1].gone));
}
/** The big storms born at or after `from` and before `to` (shared seconds), in their order. */
export function bigStormsBetween(r: BigStormRule, from: number, to: number): BigStorm[] {
  if (!(r.chance > 0)) return [];
  return bigStormsOf(bigStormSpells(r, from - BIG_LIFE, to), r.chance).filter((s) => s.born >= from);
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
/** The year's spells of the world last counted, so a slider being moved counts again and walks nothing. */
const counted = { world: '', spells: [] as BigStorm[] };
/** The hours between a world's big storms at a chance, counted over a year of its own schedule; nought where it brings none. */
export function bigStormHours(r: BigStormRule): number {
  if (!(r.chance > 0)) return 0;
  const world = `${r.seed} ${r.weights.join()} ${r.stormy.join()}`;
  if (counted.world !== world) {
    counted.world = world;
    counted.spells = bigStormSpells(r, COUNT_FROM, COUNT_FROM + COUNT_HOURS * 3600);
  }
  const n = bigStormsOf(counted.spells, r.chance).length;
  return n > 0 ? COUNT_HOURS / n : 0;
}
