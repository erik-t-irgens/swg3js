// The near cells' sum (`airTables.ts`' `nearSum`, the light shafts near by): the game's own lines under node (`hazeShadeCases.ts`), a column
// at a time. It lays the far cells' light over shorter slices, so it has to come out as the far sum does wherever nothing stands in the sun:
//   1. in clear air and over a ladder of the places' murk, at every distance, against the haze summed sixteen times as finely;
//   2. with no murk the murk's lines leave the numbers as they are, to the bit;
//   3. a near stretch all in shade by the sun's maps has lost the sun's own beam and nothing else, in clear air and in murk, and the strength
//      puts nothing on it, nor on an open field;
//   4. the smooth reading of the cells changes nothing where the light runs evenly.
// The check of the murk is shown to catch the fault it is for.
//   node tools/swg/tests/nearSum.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HazeRun, type InTheWay, type Look, type NearCells } from './hazeShadeCases.ts';
import { FLOOR, country, makeMurk } from './murkCases.ts';
import { ROOT } from './landShadowStand.ts';
import { HAZE_REACH_M, HAZE_SIZES } from '../../../src/sky/air/airApi.ts';
import { MurkHeld, murkOnCard } from '../../../src/sky/air/murkNodes.ts';
import { NEAR_FROM_M, NEAR_RAYS } from '../../../src/sky/air/nearRays.ts';

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const SRC = readFileSync(join(ROOT, 'src/sky/air/airTables.ts'), 'utf8').replace(/\r\n/g, '\n');
/** `src` with `from`, which stands in it once, written `to`. */
const fault = (src: string, from: string, to: string): string => {
  const n = src.split(from).length - 1;
  if (n !== 1) throw new Error(`the fault's place stands ${n} times: ${from}`);
  return src.replace(from, () => to);
};

const LAND = makeMurk(country);
const murkOf = (strength: number): MurkHeld => {
  const h = new MurkHeld({ ...LAND, strength });
  h.write([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return h;
};
const clear: InTheWay = () => ({ cloud: 1, land: 1, land2: 1 });
const S = HAZE_SIZES.high;
const SIZE = [S.width, S.height, S.depth] as const;
const COLUMN = [48, 27] as const;
/** As many columns as the far cells have, so each stands at the middle of one of theirs. */
const NEAR: NearCells = { cols: S.width, rows: S.height, slices: NEAR_RAYS.slices, farSlices: NEAR_RAYS.farSlices, endM: 320 };
/** Metres to the end of a slice, of the near sum's and of a far one's of `deep` slices. */
const nearEnd = (i: number): number => (i < NEAR.slices ? NEAR_FROM_M * Math.exp((Math.log(NEAR.endM / NEAR_FROM_M) * i) / (NEAR.slices - 1)) : NEAR.endM + (HAZE_REACH_M - NEAR.endM) * ((i - NEAR.slices + 1) / NEAR.farSlices) ** 2);
const farEnd = (deep: number) => (i: number): number => ((i + 0.5) / deep) ** 2 * HAZE_REACH_M;
/** One of a column's four numbers `far` metres off, laid straight between the slices' ends. */
const at = (slices: number[][], end: (i: number) => number, far: number, c: number): number => {
  let k = 0;
  while (k < slices.length - 1 && end(k) < far) k++;
  const e0 = k ? end(k - 1) : 0;
  const v0 = k ? slices[k - 1][c] : c === 3 ? 1 : 0;
  return v0 + ((slices[k][c] - v0) * (far - e0)) / (end(k) - e0);
};
const METRES = [20, 80, 300, 1200, 6000] as const;
const NOON: Look = { world: 'naboo', km: 40, up: FLOOR + 2, sun: [50, 40], look: [0, 90] };
const LOW: Look = { world: 'naboo', km: 40, up: FLOOR + 2, sun: [12, 90], look: [3, 90] };
const LOOKS: [string, Look][] = [['the sun high', NOON], ['looking toward a low sun', LOW]];
const DEEP = 1024;

// ---------------------------------------------------------------- 1. as the far sum, finely summed
const LADDER = [0, 0.1, 0.5, 1, 2] as const;
const truths = new Map<string, number[][]>();
/** The most the near sum's green is off the fine sum, a share, over the distances and the ladder. */
const off = (src: string, murks: readonly number[]): number => {
  let most = 0;
  for (const [what, look] of LOOKS)
    for (const m of murks) {
      const v = { ...look, ...(m > 0 ? { murk: murkOf(m) } : {}) };
      const key = `${what} ${m}`;
      let fine = truths.get(key);
      if (!fine) truths.set(key, (fine = new HazeRun(SRC, v, [S.width, S.height, DEEP]).column(...COLUMN, clear).slices));
      const got = new HazeRun(src, v, SIZE, false, NEAR).nearColumn(...COLUMN, clear).slices;
      for (const far of METRES) most = Math.max(most, Math.abs(at(got, nearEnd, far, 1) / at(fine, farEnd(DEEP), far, 1) - 1));
    }
  return most;
};
{
  const a = off(SRC, [0]);
  const b = off(SRC, LADDER);
  ok(a < 0.003 && b < 0.006, `with nothing in the sun the near cells' sum is the haze's own, finely summed, within ${(a * 100).toFixed(1)} parts of 100 in clear air and ${(b * 100).toFixed(1)} in murk of any thickness, from 20 m to 6 km`);
  let old = fault(SRC, 'given.assign(outOf(depth.div(share).add(held)));', '');
  old = fault(old, 'left.assign(outOf(depth.add(own)));', '');
  const bad = off(old, [0.5, 2]);
  ok(bad > 0.04, `the check catches a cell's light taken as if it were not already dimmed by its own murk (${(bad * 100).toFixed(0)} parts of 100 too dark)`);

  // -------------------------------------------------------------- 2. nothing moved where there is no murk
  const run = (src: string): string => JSON.stringify(LOOKS.map(([, v]) => new HazeRun(src, v, SIZE, false, { ...NEAR, strength: 8, lit: 0.6, round: 0.7 }).nearColumn(...COLUMN, clear)));
  ok(run(SRC) === run(old), 'and with no murk its lines leave every number as it was, to the bit, the shade and the strength with it');
}

// ---------------------------------------------------------------- 3. shade and strength
// A trunk keeps the sun's own beam out and not what the murk gave back of it higher up, which a cloud keeps out too (`murk.lit`): so what is
// left behind a trunk is what a cloud leaves and that light back, told by a run whose murk gives none.
const noneBack = ((held: Parameters<typeof murkOnCard>[0], K: Parameters<typeof murkOnCard>[1]) => {
  const m = murkOnCard(held, K);
  return { ...m, lit: (...a: Parameters<typeof m.lit>) => ({ ...m.lit(...a), back: K.float(0) }) };
}) as typeof murkOnCard;
for (const [what, look] of LOOKS)
  for (const m of [0, 0.1, 0.5]) {
    const v: Look = { ...look, ...(m > 0 ? { murk: murkOf(m) } : {}) };
    const of = (near: Partial<NearCells>, by: InTheWay = clear, murkLines?: typeof murkOnCard): number => at(new HazeRun(SRC, { ...v, ...(murkLines ? { murkOnCard: murkLines } : {}) }, SIZE, false, { ...NEAR, ...near }).nearColumn(...COLUMN, by).slices, nearEnd, 200, 1);
    const open = of({});
    const maps = of({ lit: 0, round: 0 });
    const want = of({}, () => ({ cloud: 0, land: 1, land2: 1 })) + open - of({}, clear, noneBack);
    const strong = of({ strength: 8 });
    const strongShade = of({ strength: 8, lit: 0, round: 0 });
    const shaft = of({ strength: 8, lit: 1, round: 0.3 });
    const where = `${what}, ${m === 0 ? 'in clear air' : `in murk (${m})`}`;
    ok(Math.abs(maps - want) < 0.01 * open && maps < open, `${where}: 200 m all in shade by the sun's maps hold ${((maps / open) * 100).toFixed(1)} parts of 100 of the open air's light, and by the far cells' own sums ${((want / open) * 100).toFixed(1)}`);
    ok(strong === open && strongShade === maps && shaft >= open, `${where}: the strength puts nothing on an open field and nothing in the shade, and a lit gap among trunks shows ${(shaft / open).toFixed(2)} times the open air's light`);
  }

// ---------------------------------------------------------------- 4. read smoothly
{
  let most = 0;
  for (const [, look] of LOOKS)
    for (const m of [0, 0.5]) {
      const v = { ...look, ...(m > 0 ? { murk: murkOf(m) } : {}) };
      const [a, b] = [false, true].map((smooth) => new HazeRun(SRC, v, SIZE, false, { ...NEAR, smooth }).nearColumn(...COLUMN, clear).slices);
      for (const far of METRES) most = Math.max(most, Math.abs(at(b, nearEnd, far, 1) / at(a, nearEnd, far, 1) - 1));
    }
  ok(most < 0.02, `read smoothly from cell to cell the light of open air is the same within ${(most * 100).toFixed(1)} parts of 100`);
}

console.log(`${checks} checks passed`);
