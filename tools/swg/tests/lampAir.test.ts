// The light a lamp sends into the air before you (`src/sky/air/lampAir.ts`), its sum from one small picture against the slow truth: the light
// each short stretch of the way sends to the eye, two hundred thousand of them a line, added one by one. Held here: that the two agree near and
// far, before a wall, straight at the lamp, with the lamp behind the eye, and from clear air to a fog one sees thirty metres through; that the card's
// own words give the same numbers; that the light ends at what stands behind the lamp, falls away on every side and is endless nowhere; and that past
// the reach a line is told no light worth telling. The check is shown to catch the faults it is for.
//   node tools/swg/tests/lampAir.test.ts
import assert from 'node:assert/strict';
import { miePhase } from '../../../src/sky/air/airTwin.ts';
import { LAMP_AIR_TABLE, lampAirLight, lampAirPlace, lampAirPlaceNode, lampAirReach, lampAirRow, lampAirTable, lampAirUv, readLampAir } from '../../../src/sky/air/lampAir.ts';
import { tslMakers } from './tslRun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

/** What one sees through, kilometres, as the share a metre of air takes. */
const sight = (km: number): number => 3.912 / (km * 1000);
const GLASS = 0.15;

/**
 * The light of a line of sight added up stretch by stretch: what reaches a place of the line from the lamp (its square, and what the air took on the
 * way), what a metre of the haze there turns toward the eye, and what the air takes from there to the eye. Its stretches are short by the lamp and
 * long far from it.
 */
function slow(to: number, past: number, end: number, scatters: number, takes: number, g: number, squared = 2): number {
  const n = 200_000;
  const h = Math.sqrt(past * past + GLASS * GLASS);
  const a = Math.asinh(-to / h);
  const b = Math.asinh((end - to) / h);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const s = a + ((b - a) * (i + 0.5)) / n;
    const along = h * Math.sinh(s);
    const far = Math.sqrt(along * along + h * h);
    sum += ((scatters * miePhase(-along / far, g)) / far ** squared) * Math.exp(-takes * (to + along + far)) * h * Math.cosh(s) * ((b - a) / n);
  }
  return sum;
}

/** Metres to the place of the line nearest the lamp, metres it passes the lamp by, metres to what it ends on. */
const LINES: readonly (readonly [string, number, number, number])[] = [
  ['straight at a lamp by you, the sky behind', 4, 0, 1e5],
  ['a hand beside it', 4, 0.3, 1e5],
  ['a metre beside it, a wall a metre behind', 4, 1, 5],
  ['a metre beside it, a post half a metre before', 4, 1, 3.5],
  ['a street lamp across the square', 30, 2, 1e5],
  ['straight at it, a wall half a metre behind', 30, 0, 30.5],
  ['five metres beside it, something a metre before', 30, 5, 29],
  ['one down the street', 300, 1, 1e5],
  ['one of a town two kilometres off', 2000, 3, 1e5],
  ['a lamp behind you', -2, 2, 50],
  ['your face at the glass', 0.5, 0.1, 9],
];
const AIRS: readonly (readonly [string, number])[] = [['25 km', sight(25)], ['5 km', sight(5)], ['500 m', sight(0.5)], ['80 m', sight(0.08)], ['30 m', sight(0.03)]];

/** How far forward the worlds' hazes throw light: most of them well forward, Kashyyyk's alike to every side. */
const THROWS = [0, 0.7, 0.8];

/** The most the picture's sum is off the slow one over every line and air, as a share of it (or of a light no eye can tell, where it is under that), and where. */
function worst(sum: (to: number, past: number, end: number, scatters: number, takes: number, g: number) => number): { off: number; where: string } {
  let off = 0;
  let where = '';
  for (const g of THROWS) {
    for (const [line, to, past, end] of LINES) {
      for (const [air, takes] of AIRS) {
        const truth = slow(to, past, end, 1, takes, g);
        const e = Math.abs(sum(to, past, end, 1, takes, g) - truth) / Math.max(truth, 1e-4);
        if (e > off) {
          off = e;
          where = `${line}, air of ${air}`;
        }
      }
    }
  }
  return { off, where };
}

const TABLES = new Map(THROWS.map((g) => [g, lampAirTable(g)]));
{
  const w = worst((to, past, end, scatters, takes, g) => lampAirLight(TABLES.get(g)!, to, past, GLASS, end, scatters, takes));
  ok(w.off < 0.01, `the sum from the picture is the slow one's over ${LINES.length} lines in ${AIRS.length} airs, however far forward the haze throws light: ${(w.off * 100).toFixed(2)}% off at the worst (${w.where})`);
  // The faults it is for: a lamp's light that falls by the distance and not by its square, a sum begun at the lamp and not at the eye, a picture too coarse.
  const flat = Math.abs(slow(30, 2, 1e5, 1, sight(5), 0.8, 1) / slow(30, 2, 1e5, 1, sight(5), 0.8) - 1);
  const half = worst((to, past, end, s, k, g) => lampAirLight(TABLES.get(g)!, to, past, GLASS, end, s, k) - lampAirLight(TABLES.get(g)!, to, past, GLASS, Math.min(to, end), s, k));
  const thin = lampAirTable(0.8, 24, 8);
  const coarse = worst((to, past, end, s, k) => {
    const h = Math.sqrt(past * past + GLASS * GLASS);
    const at = (x: number): number => readLampAir(thin, k * h, lampAirPlace(x, h), 24, 8);
    return (s * Math.exp(-k * to) * 2 * Math.max(at(end - to) - at(-to), 0)) / h;
  });
  ok(flat > 0.3 && half.off > 0.3 && coarse.off > 0.01, `and it tells a wrong law (${(flat * 100).toFixed(0)}% off), half a line left out (${(half.off * 100).toFixed(0)}%) and too coarse a picture (${(coarse.off * 100).toFixed(1)}%)`);
}

{
  // The card's words, run as numbers rounded as the card rounds them: the place of a stretch's end, the picture's row, and where the two stand in it.
  const k = tslMakers(true);
  const K = { ...k, sqrt: (a: Any) => k.float(Math.sqrt(a.n[0])) } as Any;
  // (`tslRun`'s numbers know no size of their own.)
  const sized = (v: Any): Any => Object.assign(v, { abs: () => k.abs(v) });
  const words = { ...K, float: (v: Any) => sized(k.float(v)) };
  let off = 0;
  let apart = 0;
  const { width, height } = LAMP_AIR_TABLE;
  for (const along of [-8000, -30, -1, -0.02, 0, 0.02, 1, 30, 60_000]) {
    for (const h of [0.02, 0.15, 1, 40]) {
      const is = (lampAirPlaceNode({ div: (b: Any) => ({ toVar: () => sized(k.float(along).div(b)) }) }, k.float(h), words) as Any).n[0];
      const m = lampAirPlace(along, h);
      off = Math.max(off, Math.abs(is - m));
      const at = lampAirUv(lampAirRow(k.float(0.02).mul(h)), k.float(is), words).n as number[];
      apart = Math.max(apart, Math.abs(at[0] * width - 0.5 - m * (width - 1)), Math.abs(at[1] * height - 0.5 - ((0.02 * h) / (1 + 0.02 * h)) * (height - 1)));
    }
  }
  ok(off < 1e-6 && apart < 2e-3, `the card's own words find the same place in the picture (${off.toExponential(1)} off, ${apart.toExponential(1)} of a column)`);
}

{
  const T = TABLES.get(0.8)!;
  const at = (past: number, end = 1e5, km = 5): number => lampAirLight(T, 20, past, GLASS, end, sight(km), sight(km));
  const falls = [0, 0.1, 0.2, 0.5, 1, 2, 4, 8, 20].map((h) => at(h));
  ok(falls.every((v, i) => Number.isFinite(v) && v > 0 && (i === 0 || v < falls[i - 1])), 'the light is highest over the glass, falls away on every side and is endless nowhere');
  const ends = [5, 15, 19, 20, 20.5, 21, 25, 60, 1e5].map((end) => at(0.5, end));
  ok(ends.every((v, i) => i === 0 || v > ends[i - 1]), 'and the farther off what stands behind it, the more of it there is');
  // (A haze throws light forward, so what comes to the eye was turned by little: nearly all of it on this side of the lamp.)
  const share = (end: number): number => at(0.5, end) / at(0.5);
  ok(share(10) < 0.75 && share(19) > 0.85 && share(21) > 0.99, `it comes from this side of the lamp: ${(100 * share(10)).toFixed(0)}% of it by half the way there, ${(100 * share(19)).toFixed(0)}% by a metre before it, and what stands behind it takes hardly any`);
  ok(at(0.5, 1e5, 1) > 3 * at(0.5) && at(0.5, 1e5, 0.1) > at(0.5, 1e5, 1), 'the thicker the air the brighter it is, as in a fog');

  // The reach: a line past it is told less than the least worth telling, whatever stands behind the lamp.
  const whole = readLampAir(T, 0, 1);
  for (const [strength, km] of [[30, 5], [30, 0.3], [3, 5]] as const) {
    const s = strength * sight(km);
    const reach = lampAirReach(s, whole, 0.0012, 1e6);
    // From far off, where most of a line's light is met. (In thick air some of it is taken on the way to its edge, so there the reach is more than it need be.)
    const far = (past: number): number => s * lampAirLight(T, 500, past, GLASS, 1e5, 1, sight(km)) * Math.exp(500 * sight(km));
    const within = km < 1 || far(reach * 0.8) > 0.0012;
    ok(far(reach) <= 0.0012 && strength * at(reach, 1e5, km) <= 0.0012 && within,`strength ${strength} in air of ${km} km reaches ${reach.toFixed(1)} m: past it there is nothing to see${km < 1 ? '' : ', and well within it there is'}`);
  }
  ok(lampAirReach(3, whole, 0.0012, 60) === 60, 'and never past the most it is given');
}

console.log(`\nlampAir: ${checks} checks passed`);
