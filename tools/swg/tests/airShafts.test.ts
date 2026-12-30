// The light shafts near you (`src/sky/air/airShafts.ts`, and what the haze makes of them: `airTables.ts`), the game's own code under node:
//   1. the sum: the shafts' finer columns lay the haze's cells over shorter slices, so they come out as the haze's own sum does wherever
//      nothing stands in the sun, in clear air and over a ladder of the places' murk, against the haze summed sixteen times as finely;
//   2. with no murk the murk's lines leave the numbers as they are, to the bit;
//   3. a stretch all in shade by the sun's maps has lost the sun's own beam and nothing else, and the strength puts nothing on it, nor on
//      an open field; the thicker the murk the less the strength puts on, and none in air one sees less far through than it asks for;
//   4. the maps: what a cell is told of a wall's shade, past the maps' end nothing, and the shade round about stands in the world: another
//      place to stand, and so a turn of the head, moves no number of it;
//   5. the reading: every slice's end is read where it was laid, by both rules, and between two slices and nearer than the first the light
//      goes by the distance;
//   6. the frame: which computes it sends, by the page's switch, the quality, a sun, a moon, Shadows off, no haze pass; the volume laid by
//      either rule; and one text of every program through all of it, so that nothing of it builds one; the thin rays' and the long ones' with
//      them, the long ones over a land, once built, for either sun, and their pictures kept only while they stand;
//   7. the numbers by quality, the console's line, and the page's rows;
//   8. the farthest clear day: the hazier worlds to the bit, the clean air of all of them to the bit, and the far haze of the clearest.
// Checks are shown to catch the faults they are for.
//   node tools/swg/tests/airShafts.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { NodeMaterial, StorageBufferAttribute } from 'three/webgpu';
import { HazeRun, type InTheWay, type Look, type NearCells } from './hazeShadeCases.ts';
import { FLOOR, country, makeMurk } from './murkCases.ts';
import { ROOT } from './landShadowStand.ts';
import { computeOf, fragmentOf } from './wgslBuild.ts';
import { AIR, HAZE_PASS, HAZE_REACH_M, HAZE_SIZES, setHazeTier } from '../../../src/sky/air/airApi.ts';
import { AirRun } from '../../../src/sky/air/airRun.ts';
import { makeAirTables } from '../../../src/sky/air/airTables.ts';
import { mapShade } from '../../../src/sky/air/mapShade.ts';
import { withFault } from './atBase.ts';
import { AIR_FARTHEST, F, setSight, setVisibility, tuneAirDials, visibilityOf, worldRecord } from '../../../src/sky/air/airParams.ts';
import { MurkHeld, murkOnCard } from '../../../src/sky/air/murkNodes.ts';
import { LAW_NUM, SHAFTS, SHAFTS_NOW, SHAFT_FROM_M, SHAFT_ROUND, SHAFT_SIGHT_KM, SHAFT_SUN, farSliceEnd, nearSliceEnd, shaftsCounted, tuneShafts } from '../../../src/sky/air/airShafts.ts';
import { FAN } from '../../../src/sky/air/thinRays.ts';
import { LONG } from '../../../src/sky/air/longRays.ts';
import { LAND_U } from '../../../src/world/landShadow/landRules.ts';
import { GPU } from '../../../src/core/gpuSwitch.ts';
import { FX_KNOBS, FX_PASSES } from '../../../src/core/fxRegistry.ts';
import { DEFAULT_SETTINGS } from '../../../src/core/settings.ts';
import { standAtQuality } from '../../../src/ui/qualityStarts.ts';
import { TIER_NAMES, tierStart } from '../../../src/ui/qualityTiers.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const text = (p: string): string => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const SRC = text('src/sky/air/airTables.ts');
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
const NEAR: NearCells = { cols: S.width, rows: S.height, slices: SHAFTS.slices, farSlices: SHAFTS.far, endM: 320 };
/** Metres to the end of a slice, of the shafts' sum and of a haze of `deep` slices. */
const nearEnd = (i: number): number => (i < NEAR.slices ? nearSliceEnd(LAW_NUM, i, NEAR.slices, Math.log(NEAR.endM / SHAFT_FROM_M)) : farSliceEnd(LAW_NUM, (i - NEAR.slices + 1) / NEAR.farSlices, NEAR.endM, HAZE_REACH_M - NEAR.endM));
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

// ---------------------------------------------------------------- 1. as the haze's own sum, finely summed
const LADDER = [0, 0.1, 0.5, 1, 2] as const;
const truths = new Map<string, number[][]>();
/** The most the shafts' green is off the fine sum, a share, over the distances and the ladder. */
const off = (src: string, murks: readonly number[]): number => {
  let most = 0;
  for (const [what, look] of LOOKS)
    for (const m of murks) {
      const v = { ...look, ...(m > 0 ? { murk: murkOf(m) } : {}) };
      const key = `${what} ${m}`;
      let fine = truths.get(key);
      if (!fine) truths.set(key, (fine = new HazeRun(SRC, v, [S.width, S.height, DEEP]).column(...COLUMN, clear).slices));
      const got = new HazeRun(src, v, SIZE, false, NEAR).shaftColumn(...COLUMN, clear).slices;
      for (const far of METRES) most = Math.max(most, Math.abs(at(got, nearEnd, far, 1) / at(fine, farEnd(DEEP), far, 1) - 1));
    }
  return most;
};
{
  const a = off(SRC, [0]);
  const b = off(SRC, LADDER);
  // (Read straight between the ends of High's far slices, some 1.2 km long at 6 km.)
  ok(a < 0.005 && b < 0.015, `with nothing in the sun the shafts' sum is the haze's own, finely summed, within ${(a * 100).toFixed(1)} parts of 100 in clear air and ${(b * 100).toFixed(1)} in murk of any thickness, from 20 m to 6 km`);
  let old = fault(SRC, 'given.assign(outOf(depth.div(share).add(held)));', '');
  old = fault(old, 'left.assign(outOf(depth.add(own)));', '');
  const bad = off(old, [0.5, 2]);
  ok(bad > 0.04, `the check catches a cell's light taken as if it were not already dimmed by its own murk (${(bad * 100).toFixed(0)} parts of 100 too dark)`);

  // -------------------------------------------------------------- 2. nothing moved where there is no murk
  const run = (src: string): string => JSON.stringify(LOOKS.map(([, v]) => new HazeRun(src, v, SIZE, false, { ...NEAR, haze: 0.6, lit: 0.6, round: 0.7 }).shaftColumn(...COLUMN, clear)));
  ok(run(SRC) === run(old), 'and with no murk its lines leave every number as it was, to the bit, the shade and the strength with it');
}

// ---------------------------------------------------------------- 3. shade and strength
// A trunk keeps the sun's own beam out and not what the murk gave back of it higher up, which a cloud keeps out too (`murk.lit`): so what is
// left behind a trunk is what a cloud leaves and that light back, told by a run whose murk gives none.
const noneBack = ((held: Parameters<typeof murkOnCard>[0], K: Parameters<typeof murkOnCard>[1]) => {
  const m = murkOnCard(held, K);
  return { ...m, lit: (...a: Parameters<typeof m.lit>) => ({ ...m.lit(...a), back: K.float(0) }) };
}) as typeof murkOnCard;
{
  const put: number[] = [];
  for (const [what, look] of LOOKS)
    for (const m of [0, 0.03, 0.5]) {
      const v: Look = { ...look, ...(m > 0 ? { murk: murkOf(m) } : {}) };
      const of = (near: Partial<NearCells>, by: InTheWay = clear, murkLines?: typeof murkOnCard): number => at(new HazeRun(SRC, { ...v, ...(murkLines ? { murkOnCard: murkLines } : {}) }, SIZE, false, { ...NEAR, ...near }).shaftColumn(...COLUMN, by).slices, nearEnd, 200, 1);
      const open = of({});
      const maps = of({ lit: 0, round: 0 });
      const want = of({}, () => ({ cloud: 0, land: 1, land2: 1 })) + open - of({}, clear, noneBack);
      const strong = of({ haze: 0.6 });
      const strongShade = of({ haze: 0.6, lit: 0, round: 0 });
      const shaft = of({ haze: 0.6, lit: 1, round: 0.3 });
      const where = `${what}, ${m === 0 ? 'in clear air' : `in murk (${m})`}`;
      ok(Math.abs(maps - want) < 0.01 * open && maps < open, `${where}: 200 m all in shade by the sun's maps hold ${((maps / open) * 100).toFixed(1)} parts of 100 of the open air's light, and by the far cells' own sums ${((want / open) * 100).toFixed(1)}`);
      ok(strong === open && strongShade === maps && shaft >= open, `${where}: the strength puts nothing on an open field and nothing in the shade, and a lit gap among trunks shows ${(shaft / open).toFixed(2)} times the open air's light`);
      if (look === NOON) put.push(shaft - open);
      // No sun's shade asked for (night, or a moon's maps): the maps and the strength leave every number alone.
      ok(of({ haze: 0.6, lit: 0.3, round: 0.2, sun: 0 }) === open, `${where}: with no sun to throw a shade nothing is taken out and nothing put on`);
    }
  ok(put[0] > 0 && put[1] > 0 && put[1] < put[0] && put[2] === 0, `of what the strength puts on, the murk's own thickness is taken off first (${put.map((x) => (x / put[0]).toFixed(2)).join(', ')} of the clear air's): nothing is put on where one already sees less far`);

  // What the sum writes down for the thin rays (`thinFan.ts`): what each near slice sends for a km of way with all of the sun, and the share
  // it was given. The shade taken out and the light put on are both by that share, so the one times the other's lack is what a shaft is short
  // of a whole one: the fan then puts right what the cells laid, and nothing else.
  for (const [what, look] of LOOKS)
    for (const m of [0, 0.03]) {
      const v: Look = { ...look, ...(m > 0 ? { murk: murkOf(m) } : {}) };
      const sent: NonNullable<NearCells['sent']> = [];
      const of = (lit: number): number[] => new HazeRun(SRC, v, SIZE, false, { ...NEAR, haze: 0.6, lit, round: 0.3, sent }).shaftColumn(...COLUMN, clear).slices[NEAR.slices - 1];
      const whole = of(1);
      const open = sent.splice(0);
      const half = of(0.4);
      const short = [0, 1, 2].map((c) => sent.reduce((sum, s) => sum + s.all[c] * s.long * (1 - s.given), 0) / 1024);
      const gone = [0, 1, 2].map((c) => whole[c] - half[c]);
      const worst = Math.max(...short.map((x, c) => Math.abs(x / gone[c] - 1)));
      ok(sent.length === NEAR.slices && sent.every((s, i) => s.slice === i && s.given === 0.4 && open[i].given === 1 && s.all.every((x, c) => Math.abs(x / open[i].all[c] - 1) < 1e-9)) && worst < 0.01, `${what}, ${m === 0 ? 'in clear air' : `in murk (${m})`}: what the thin rays are told of the near slices is what the cells laid in them, within ${(worst * 100).toFixed(2)} parts of 100`);
    }

  // What is put on is haze's light and not more of the clean air's: looked at aside, in air one sees 300 km through, which is all blue.
  const FAR: Look = { world: 'naboo', km: 300, up: FLOOR + 2, sun: [50, 40], look: [0, 130] };
  const rgb = (near: Partial<NearCells>): number[] => {
    const s = new HazeRun(SRC, FAR, SIZE, false, { ...NEAR, ...near }).shaftColumn(...COLUMN, clear).slices;
    return [0, 1, 2].map((c) => at(s, nearEnd, 200, c));
  };
  const bare = rgb({});
  const laid = rgb({ haze: 0.75, lit: 1, round: 0.3 }).map((x, c) => x - bare[c]);
  ok(bare[2] / bare[0] > 2 && laid.every((x) => x > 0) && laid[2] / laid[0] < 1.05, `the light put on a clear world's air is haze's, ${(laid[2] / laid[0]).toFixed(2)} times as blue as it is red where that air's own is ${(bare[2] / bare[0]).toFixed(1)}: no shade is filled with blue`);

  // Where the maps end (`HAZE_RAYS.far`): over their last quarter their word is let go, and air that lies wholly in shade is called half lit there
  // while the light is still put on, which makes a veil out of nothing. At nought all is as it was before the slider, to the bit; at 1 the light
  // put on goes out with their word, so shade is given none at any distance.
  let before = fault(SRC, 'hazy.mul(laid(n, max(n.sub(1).add(keep), 0)))', 'hazy.mul(putOn(n, o, own.div(dt)))');
  before = fault(before, 'hazy.mul(laid(float(1), float(1)))', 'hazy.mul(putOn(float(1), o, own.div(dt)))');
  // A crown over everything, or none, the sun straight overhead: what each near slice is given on top of the air's own light.
  const laidOn = (src: string, crown: boolean, raysFar?: number): number[] => {
    const of = (haze: number): number[] => {
      const r = new HazeRun(src, { ...NOON, sun: [89, 0] }, SIZE, false, { ...NEAR, eye: [0, 1.7, 0], ground: { top: () => (crown ? 400 : -400), reachM: [24, 80, 320] }, haze, raysFar });
      return r.shaftColumn(...COLUMN, clear).slices.slice(0, NEAR.slices).map((s) => s[1]);
    };
    const [lit, bare] = [of(0.6), of(0)];
    return lit.map((v, i) => v - bare[i] - (i > 0 ? lit[i - 1] - bare[i - 1] : 0));
  };
  const [was, none, all] = [laidOn(before, true), laidOn(SRC, true, 0), laidOn(SRC, true, 1)];
  const beyond = was.map((_, i) => i).filter((i) => nearEnd(i) > NEAR.endM * 0.75);
  ok(JSON.stringify(none) === JSON.stringify(was) && beyond.some((i) => was[i] > 1e-6), 'under crowns everywhere the last quarter before the maps\' end is given light that comes from nowhere, and with the slider at nought it is what it was, to the bit');
  const share = Math.max(...all) / Math.max(...was);
  // (Not quite nought: a cell is told the maps' word over its whole depth, and the fade is worked at its middle.)
  ok(share >= 0 && share < 0.1, `at 1 air in shade is given next to none of it (${(share * 100).toFixed(0)} parts of 100)`);
  const half = laidOn(SRC, true, 0.5);
  ok(half.every((v, i) => Math.abs(v - (was[i] + all[i]) / 2) < 1e-6), 'and half way along the slider it is given half of it: the slider goes evenly');
  ok(laidOn(SRC, false, 1).every((v) => Math.abs(v) < 1e-9), 'and an open field gets nothing put on there either');
}

// ---------------------------------------------------------------- 4. the maps
{
  // A wall 30 m high from 40 m to 60 m east and a mass 90 m high from 200 m on, the sun straight overhead: under either's top no sun comes down.
  // The flat land is in no map, as in the game: what faces the sun is left out of them, and only what faces away from it is drawn.
  const top = (x: number, _z: number): number => (x >= 40 && x < 60 ? 30 : x >= 200 ? 90 : -400);
  const reachM = [24, 80, 320] as const;
  const look: Look = { world: 'naboo', km: 40, up: 1.7, sun: [89, 0], look: [0, 0] };
  const eyeAt = (x: number, y: number, z: number, yaw = 0): HazeRun => new HazeRun(SRC, { ...look, up: y, look: [4, yaw] }, SIZE, false, { ...NEAR, cols: 32, rows: 18, eye: [x, y, z], ground: { top, reachM } });
  // The cells along the way toward the wall (east is a look of 90 degrees), by where they stand.
  const run = eyeAt(0, 1.7, 0, 90);
  const told = Array.from({ length: NEAR.slices }, (_, i) => [nearEnd(i), run.shade(16, 9, i)] as const);
  const inOpen = told.filter(([e]) => e < 34).every(([, s]) => s === 1);
  const inWall = told.filter(([e]) => e > 46 && e < 58);
  ok(inOpen && inWall.length > 0 && inWall.every(([, s]) => s < 0.35), `a cell before a wall is all in the sun, and one within it holds ${inWall.map(([, s]) => s.toFixed(2)).join(', ')} of it`);
  const last = told.filter(([e]) => e > 235).map(([, s]) => s);
  ok(last[0] < 0.1 && last.every((s, i) => i === 0 || s >= last[i - 1]) && last.at(-1)! > 0.5, `toward the maps' end their say goes out: ${last.map((s) => s.toFixed(2)).join(', ')} in the great mass, slice by slice`);
  const over = eyeAt(0, 120, 0, 90);
  ok(Array.from({ length: NEAR.slices }, (_, i) => over.shade(16, 9, i)).every((s) => s === 1), 'over the wall nothing is in shade');
  // The great mass is higher than the finer maps begin, as a tall tree's crown is by a low sun: only the widest has it, and its shade stands
  // in what the finer ones answer for as it did, in the cells and round about; the wall, which they have, is as it was too.
  const low = { ...NEAR, cols: 32, rows: 18, ground: { top, reachM: [24, 300, 320] as const, fromM: [40, 60, 500] as const } };
  const crown = (asked: typeof mapShade): { cells: number[]; about: number } => {
    const r = new HazeRun(SRC, { ...look, look: [4, 90], mapShade: asked }, SIZE, false, { ...low, eye: [0, 1.7, 0] });
    const g = new HazeRun(SRC, { ...look, mapShade: asked }, SIZE, false, { ...low, eye: [200, 1.7, 0] });
    return { cells: told.map((_, i) => r.shade(16, 9, i)), about: g.roundCell('looks', 14, 6, 12)[0] };
  };
  const alone = await withFault<{ mapShade: typeof mapShade }>('src/sky/air/mapShade.ts', 'texel.sub(i === 0 ? begins.x : begins.y).mul(light.w).greaterThan(0)', 'float(0).greaterThan(1)');
  const [whole, blind] = [crown(mapShade), crown(alone.mapShade)];
  const under = told.map(([e], i) => [e, i] as const).filter(([e]) => e > 235 && e < 300).map(([, i]) => i);
  ok(whole.cells.every((s, i) => Math.abs(s - told[i][1]) < 0.12) && under.length > 0 && under.every((i) => whole.cells[i] < 0.2) && whole.about < 0.01, `what stands higher than the finer maps begin throws its shade in them too: ${under.map((i) => whole.cells[i].toFixed(2)).join(', ')} of the sun under the great mass`);
  ok(under.every((i) => blind.cells[i] > 0.9) && blind.about > 0.99, 'the check catches a finer map asked by itself, which says there is sun there');

  // The shade round about by the places of the world, asked from two places to stand 30 m apart each way: a turn is the same grid again.
  const E = SHAFT_ROUND.cells;
  const middles = (r: HazeRun, eye: readonly number[], g: number, what: 'looks' | 'round'): Map<string, number[]> => {
    const out = new Map<string, number[]>();
    for (let x = 7; x < 17; x++)
      for (let z = 11; z < 13; z++)
        for (let y = 5; y < 8; y++) {
          const world = [x + 0.5 - SHAFT_ROUND.across / 2, y + 0.5 - SHAFT_ROUND.high / 2, z + 0.5 - SHAFT_ROUND.across / 2].map((c, i) => (c + Math.round(eye[i] / E[g])) * E[g]);
          out.set(world.join(), r.roundCell(what, x, y, z + g * SHAFT_ROUND.across));
        }
    return out;
  };
  let alike = 0;
  let apart = 0;
  let shaded = 0;
  for (const g of [0, 1])
    for (const what of ['looks', 'round'] as const) {
      const a = middles(eyeAt(0, 1.7, 0), [0, 1.7, 0], g, what);
      const b = middles(eyeAt(13.3, 4.2, -7.9, 71), [13.3, 4.2, -7.9], g, what);
      for (const [k, v] of a) {
        const w = b.get(k);
        if (!w) continue;
        if (Math.abs(v[0] - w[0]) < 1e-9 && Math.abs(v[1] - w[1]) < 1e-9) alike++;
        else apart++;
        if (v[0] < 0.9) shaded++;
      }
    }
  ok(apart === 0 && alike > 100 && shaded > 10, `the shade round about stands in the world: ${alike} cells asked again from another place, turned another way, say the very same (${shaded} of them with shade about)`);
  const near2 = eyeAt(0, 1.7, 0);
  const cell = (x: number, g: number): number => near2.roundCell('round', x, 6, 12 + g * SHAFT_ROUND.across)[0];
  ok(cell(17, 0) < 0.45 && cell(8, 0) > 0.99, `by the wall ${cell(17, 0).toFixed(2)} of the sun comes to what is round about, and 28 m the other way all of it`);
  // Places no map holds have no say: past the wide map the grid's own edge is as the known places beside it are.
  const reach = new HazeRun(SRC, look, SIZE, false, { ...NEAR, eye: [0, 1.7, 0], ground: { top, reachM: [8, 16, 30] } });
  ok(reach.roundCell('looks', 0, 6, 12)[1] === 0 && reach.roundCell('round', 0, 6, 12)[0] === 1, 'what no map holds is told apart from what they say is in the sun, and takes no part');
}

// ---------------------------------------------------------------- 5. the reading
{
  const near: NearCells = { ...NEAR };
  const r = new HazeRun(SRC, NOON, SIZE, false, near);
  const got = r.shaftColumn(...COLUMN, clear).slices;
  let worst = 0;
  for (let i = 0; i < got.length; i++) {
    const s = r.readColumn(nearEnd(i));
    worst = Math.max(worst, Math.abs(s[1] / got[i][1] - 1), Math.abs(s[3] - got[i][3]));
  }
  ok(worst < 1e-6, `every slice's end is read where it was laid (within ${worst.toExponential(1)})`);
  const fine = new HazeRun(SRC, NOON, [S.width, S.height, DEEP]).column(...COLUMN, clear).slices;
  const short = [0.1, 0.25, 0.4, 0.7, 1, 1.5, 3, 7, 15, 40, 111, 222, 500, 3000, 9000].map((d) => [d, r.readColumn(d)[1] / at(fine, farEnd(DEEP), d, 1)] as const);
  ok(short.every(([, s]) => Math.abs(s - 1) < 0.02), `and at any distance between: ${short.map(([d, s]) => `${d} m ${s.toFixed(3)}`).join(', ')} of the light a fine sum finds`);
  // With no shafts the slices are the haze's own, by the square of their place; `hazeFloor.test.ts` reads the whole of that volume.
  const law = SRC.slice(SRC.indexOf('  const deepAt = ('), SRC.indexOf('\n  };', SRC.indexOf('  const deepAt = (')));
  const deep = (d: number): number => {
    const q = Math.max(Math.sqrt(Math.min(d / HAZE_REACH_M, 1)) * S.depth - 0.5, 0);
    const i = Math.floor(q);
    const f = q - i;
    return i + (f * (i * 2 + 1 + f)) / (i * 2 + 2);
  };
  const end = farEnd(S.depth);
  let bent = 0;
  for (let i = 0; i < S.depth - 1; i++) for (const f of [0, 0.25, 0.5, 0.75]) bent = Math.max(bent, Math.abs(deep(end(i) + (end(i + 1) - end(i)) * f) - i - f));
  ok(bent < 1e-9 && law.includes('return i.add(f.mul(i.mul(2).add(1).add(f)).div(i.mul(2).add(2)));'), 'and by the haze\'s own slices, with no shafts, just as straight by the distance');
  // A program built for one of the two alone (`AirAsk.shafts`) holds that one's reading and none of the other's.
  const t = makeAirTables({ shadowMap: { enabled: true }, getRenderTarget: () => null, setRenderTarget() {}, render() {}, compute() {}, compileComputeAsync: () => Promise.resolve() } as never, worldRecord('naboo')) as Any;
  const read = (shafts?: boolean): string => {
    const m = new NodeMaterial();
    m.fragmentNode = TSL.Fn(() => t.hazeAt(TSL.vec2(TSL.uv()), TSL.uv().x.mul(9000), shafts).add(t.skyShade(TSL.vec2(TSL.uv()), shafts)))() as never;
    return fragmentOf(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m));
  };
  const [both, shaftsOnly, stillOnly] = [read(), read(true), read(false)];
  const looks = (s: string): number => (s.match(/textureSampleLevel\(/g) ?? []).length;
  ok(looks(shaftsOnly) === 8 && looks(stillOnly) === 2 && looks(both) === 10 && both.length > shaftsOnly.length && shaftsOnly.length > stillOnly.length, `a program built for one of the two reads alone holds no other: smoothly ${looks(shaftsOnly)} looks at the two pictures, straight ${looks(stillOnly)}, either as it falls ${looks(both)}`);
}

// ---------------------------------------------------------------- 6. the frame
{
  const sent: Any[][] = [];
  const shadowMap = { enabled: true };
  const quiet = { shadowMap, getRenderTarget: () => null, setRenderTarget() {}, render() {}, compileComputeAsync: () => Promise.resolve(), compute: (n: Any[]) => void sent.push([...n]) };
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 40000);
  camera.position.set(1200, 20, -800);
  camera.updateMatrixWorld(true);
  setHazeTier('high');
  AIR.tables = null;
  const here = worldRecord('naboo');
  setVisibility(here, 40);
  const t = makeAirTables(quiet as never, here) as Any;
  AIR.tables = t;
  const names = new Map<Any, string>([[t.hazeLight, 'light'], [t.hazeSum, 'sum'], [t.shaftShade, 'shade'], [t.shaftLooks, 'looks'], [t.shaftRound, 'round'], [t.shaftSum, 'shafts'], [t.thinFan, 'thin']]);
  const frame = (): string => {
    t.frame(camera);
    return sent.at(-1)!.map((n) => names.get(n)).join(' ');
  };
  const threads = (): string => sent.at(-1)!.map((n) => n.count).join(' ');
  const all = [...names.keys()];
  const texts = (): string[] => all.map(computeOf);
  const before = texts();
  const same = (): boolean => texts().every((x, i) => x === before[i]);
  let held = true;
  const holds = (): void => void (held &&= same());
  AIR.frame.sunDir.set(0.6, 0.64, 0.48);
  // A sun and its three maps as the world hands them over (`sun.ts`): three's cascade node, its lights' shadows and the light itself.
  const map = () => ({ depthTexture: new THREE.DepthTexture(8, 8, THREE.FloatType) });
  const maps = [map(), map(), map()];
  const lights = maps.map((m) => ({ position: new THREE.Vector3(240, 256, 192), target: { position: new THREE.Vector3() }, shadow: { map: m as Any, mapSize: new THREE.Vector2(2048, 2048), matrix: new THREE.Matrix4(), intensity: 1 } }));
  const light = { visible: true, position: new THREE.Vector3(0.6, 0.64, 0.48), target: { position: new THREE.Vector3() } };
  const node = { lights: lights as Any[], maxFar: 320, camera: { reversedDepth: true } };

  HAZE_PASS.stands = false;
  SHAFTS.on = true;
  ok(frame() === 'light sum' && t.volumeNow.image.width === S.width && t.volumeNow.image.depth === S.depth, 'where no haze pass stands there are none: the haze as it is, at its own size');
  holds();
  HAZE_PASS.stands = true;
  ok(frame() === 'light shafts' && SHAFTS_NOW.sun === 0 && t.volumeNow.image.width === SHAFTS.cols && t.volumeNow.image.height === SHAFTS.rows && t.volumeNow.image.depth === SHAFTS.slices + SHAFTS.far, 'with no sun handed over the volume is laid by the shafts\' rule and no map is asked');
  holds();
  SHAFT_SUN.node = node;
  SHAFT_SUN.light = light;
  ok(frame() === 'light shade looks round shafts thin' && SHAFTS_NOW.sun === 1 && threads() === [S.width * S.height * S.depth, SHAFTS.cols * SHAFTS.rows * SHAFTS.slices, SHAFT_ROUND.across ** 2 * SHAFT_ROUND.high * 2, SHAFT_ROUND.across ** 2 * SHAFT_ROUND.high * 2, SHAFTS.cols * SHAFTS.rows, FAN.lines * FAN.ways].join(' '), `with one the cells' shade, the shade round about, the sum and the thin rays are worked, a thread a cell, a thread a column and one to each way of a line (${threads()})`);
  holds();
  // The two grids of the shade round about stand in the world and are worked a half of one at a time; the whole of both as one moves on by a cell.
  const { across, high } = SHAFT_ROUND;
  const worked = (): string => {
    frame();
    if (t.shaftLooks.count !== t.shaftRound.count) return 'the two parted';
    const layers = t.shaftLooks.count / (across * high);
    return `${t.u.pages.y} to ${t.u.pages.y + layers}`;
  };
  const still = Array.from({ length: 5 }, worked).join(', ');
  const to = (metres: number): string => {
    camera.position.x += metres;
    camera.updateMatrixWorld(true);
    return worked();
  };
  // (1200 m is a whole number of the fine grid's cells, 8 m each: 3 m on none has moved, 8.5 m on that one has.)
  const walked = [to(3), to(5.5), to(0)].join(', ');
  shadowMap.enabled = false;
  frame();
  shadowMap.enabled = true;
  const back = [worked(), worked()].join(', ');
  ok(still === '0 to 12, 12 to 24, 24 to 36, 36 to 48, 0 to 12', `standing still the layers of the two grids are worked in four turns (${still})`);
  ok(walked === '12 to 24, 0 to 48, 0 to 12' && back === '0 to 48, 0 to 12', `all of them as one grid moves on by a cell (${walked}), and when nothing was worked the frame before (${back})`);
  camera.position.x = 1200;
  camera.updateMatrixWorld(true);
  frame();
  // The haze a sight of so many km has more of than this world's air, by the very rule that gives a world its haze.
  const lacks = (km: number): number => {
    const r = worldRecord('naboo');
    setVisibility(r, km);
    return r[F.mieS] - here[F.mieS];
  };
  ok(Math.abs(SHAFTS_NOW.haze - lacks(SHAFT_SIGHT_KM)) < 1e-12, `the strength is the sight's: air one sees ${visibilityOf(here).toFixed(0)} km through lacks ${SHAFTS_NOW.haze.toFixed(2)} a km of the haze of ${SHAFT_SIGHT_KM} km's`);
  SHAFTS.strength = 2;
  frame();
  ok(Math.abs(SHAFTS_NOW.haze - lacks(SHAFT_SIGHT_KM / 2)) < 1e-12, "and at 200% of 2.5 km's");
  SHAFTS.strength = 0;
  frame();
  ok(SHAFTS_NOW.haze === 0, 'and at none only the shade is left, never less light than the air has');
  SHAFTS.strength = 1;
  // The moon's maps by night, a sun just gone, Shadows off, a map not drawn yet.
  AIR.frame.sunDir.set(-0.6, -0.2, -0.77).normalize();
  ok(frame() === 'light shafts' && SHAFTS_NOW.sun === 0, "by night the maps are the moon's, and nothing asks them");
  AIR.frame.sunDir.set(0.6, 0.64, 0.48);
  shadowMap.enabled = false;
  ok(frame() === 'light sum' && !t.shaftsStand && t.volumeNow.image.depth === S.depth, "with Shadows off nothing throws a shade in the air: the haze's own two computes at its own size");
  shadowMap.enabled = true;
  frame();
  ok(t.shaftsStand, 'and on again they stand');
  const kept = lights[1].shadow.map;
  lights[1].shadow.map = null;
  ok(frame() === 'light shafts' && SHAFTS_NOW.sun === 0, 'nor before all three are drawn');
  lights[1].shadow.map = kept;
  AIR.frame.sunDir.set(0.9999, 0.001, 0);
  light.position.set(0.9999, 0.001, 0);
  frame();
  ok(SHAFTS_NOW.sun > 0 && SHAFTS_NOW.sun < 1, `a disc half gone behind the horizon throws ${SHAFTS_NOW.sun.toFixed(2)} of its shade: the shafts go out with it`);
  AIR.frame.sunDir.set(0.6, 0.64, 0.48);
  light.position.set(0.6, 0.64, 0.48);
  frame();
  holds();
  // Where the finer maps begin, told as a depth of the widest: a place on each one's first plane has that depth there, either way the depth runs.
  let begun = 0;
  for (const reversed of [true, false]) {
    node.camera.reversedDepth = reversed;
    const toSun = light.position.clone().normalize();
    lights.forEach((l, i) => {
      // As three makes them: a camera that looks along the light over a box of its own, farther off and deeper for the wider maps.
      const deep = [470, 470, 904.5][i];
      const c = new THREE.OrthographicCamera(-20 * 4 ** i, 20 * 4 ** i, 20 * 4 ** i, -20 * 4 ** i, 1, deep);
      c.position.copy(camera.position).addScaledVector(toSun, [160, 210, 590][i]).add(new THREE.Vector3(3 * i, 0, -5 * i));
      c.lookAt(c.position.clone().sub(toSun));
      c.updateMatrixWorld(true);
      const z = new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, reversed ? 1 / (deep - 1) : -1 / (deep - 1), reversed ? deep / (deep - 1) : -1 / (deep - 1), 0, 0, 0, 1);
      l.shadow.matrix.multiplyMatrices(z, c.matrixWorldInverse);
      (l as Any).first = c.position.clone().addScaledVector(toSun, -1);
    });
    frame();
    const wide = lights[2].shadow.matrix;
    for (const i of [0, 1]) begun = Math.max(begun, Math.abs((lights[i] as Any).first.clone().applyMatrix4(wide).z - (i === 0 ? t.u.nearFrom.x : t.u.nearFrom.y)), Math.abs((lights[i] as Any).first.clone().applyMatrix4(lights[i].shadow.matrix).z - (reversed ? 1 : 0)));
  }
  node.camera.reversedDepth = true;
  ok(begun < 1e-9 && SHAFTS_NOW.sun === 1, `where a finer map begins toward the sun is told as the widest map's own depth there (within ${begun.toExponential(1)})`);
  // Every quality, the switch, and a map made again.
  const laid: string[] = [];
  for (const q of ['ultra', 'low', 'medium', 'high'] as const) {
    setHazeTier(q);
    for (const k of ['cols', 'rows', 'slices', 'far', 'looks', 'thin', 'long'] as const) SHAFTS[k] = tierStart(`shafts.${k}`, q);
    const what = frame();
    laid.push(`${q} ${t.volumeNow.image.width} by ${t.volumeNow.image.height} by ${t.volumeNow.image.depth}`);
    holds();
    ok(what === (q === 'low' ? 'light sum' : `light shade looks round shafts${q === 'medium' ? '' : ' thin'}`), `${q}: ${q === 'low' ? 'none' : 'they stand'} (${laid.at(-1)})`);
  }
  SHAFTS.on = false;
  ok(frame() === 'light sum' && t.volumeNow.image.depth === S.depth, 'the page\'s switch off: the haze\'s own two computes at its own size, and nothing else');
  holds();
  SHAFTS.on = true;
  lights[0].shadow.map = map();
  frame();
  holds();
  ok(held, 'and through all of it each program is the one text it was made with: no switch, no quality, no sun and no map builds one');
  const bound = (n: Any): number => [...computeOf(n).matchAll(/var \w+ : texture_(?!storage)\w+(?:<[^>]*>)?;/g)].length;
  ok(bound(t.shaftSum) <= 16 && bound(t.shaftShade) === 3 && bound(t.shaftLooks) === 3 && bound(t.hazeSum) === 1, `the sum reads ${bound(t.shaftSum)} pictures of the 16 a stage may hold, the two that ask the sun its three maps, and the haze's own sum its cells alone, as ever`);

  // The long rays: over a land that throws a shade, once their program is built for it, for either sun while the land is walked for it. Their
  // picture, and the thin rays', takes the card's memory only while they stand.
  const flat = Math.sqrt(0.6 * 0.6 + 0.48 * 0.48);
  const builds: (() => void)[] = [];
  (quiet as Any).compileComputeAsync = () => new Promise<void>((landed) => builds.push(landed));
  const card: { words: Any } = { words: { list: new StorageBufferAttribute(new Uint32Array(4), 1), count: 4, beyond: 4 } };
  let relit = 0;
  const rt = GPU.rt;
  (GPU as { rt: unknown }).rt = { land: () => card, bundles: { relight: () => void relit++ } };
  const walkedFor = (first: number, second: number): void => {
    LAND_U.suns[0].a.set(0.6 / flat, 0.48 / flat, 0.64 / flat, first);
    LAND_U.suns[1].a.set(1, 0, 0.75, second);
  };
  walkedFor(1, 0);
  const NEAR_ONES = 'light shade looks round shafts thin';
  ok(frame() === NEAR_ONES && builds.length === 1 && t.long.lines === 0 && t.long.mb < 0.001, 'a land come to stand asks for their program, and until it is built none are sent and none laid');
  const building = t.standLand();
  frame();
  builds[0]();
  await building;
  names.set(t.longFan, 'long');
  const longText = computeOf(t.longFan);
  const lines = SHAFTS.long;
  ok(frame() === `${NEAR_ONES} long` && builds.length === 1 && t.long.lines === lines && t.longFan.count === lines * LONG.ways && t.cellsNow.image.depth === S.depth * 2, `built, they are worked for the one sun, ${lines} lines of ${LONG.ways} ways (${t.long.mb.toFixed(1)} MB)`);
  const drawn = lights[1].shadow.map;
  lights[1].shadow.map = null;
  ok(frame() === 'light shafts long', "before all three maps are drawn they are worked by themselves: the land's shade needs none of them");
  lights[1].shadow.map = drawn;
  shadowMap.enabled = false;
  ok(frame() === 'light sum' && t.long.mb < 0.001, 'with Shadows off the world throws no shade of the land either, and they are let go');
  shadowMap.enabled = true;
  walkedFor(0, 0);
  ok(frame() === NEAR_ONES && t.long.on.x === 0, 'and rest while the land throws none');
  // A second sun: a half of the picture of its own and a page of the cells, and worked while it is up.
  walkedFor(1, 1);
  AIR.frame.sun2 = true;
  AIR.frame.sun2Dir.set(0.8, 0.6, 0);
  const oneSun = t.long.mb;
  ok(frame() === `${NEAR_ONES} long` && t.longFan.count === lines * LONG.ways * 2 && t.cellsNow.image.depth === S.depth * 3 && Math.abs(t.long.mb / oneSun - 2) < 1e-9, `under two suns either has lines of its own (${t.long.mb.toFixed(1)} MB)`);
  AIR.frame.sun2Dir.set(0.8, -0.6, 0);
  ok(frame() === `${NEAR_ONES} long` && t.longFan.count === lines * LONG.ways && t.long.on.x === 1 && t.long.on.y === 0, 'and the second none once it is down');
  AIR.frame.sun2 = false;
  frame();
  const bounds = [bound(t.thinFan), bound(t.longFan)];
  ok(computeOf(t.longFan) === longText && t.cellsNow.image.depth === S.depth * 2 && bounds.every((n) => n <= 16), `one sun again, and their program is the text it was made with; the thin rays' reads ${bounds[0]} pictures and theirs ${bounds[1]}`);
  const words = card.words;
  const remade = relit;
  card.words = null;
  ok(frame() === NEAR_ONES && t.long.lines === 0 && t.long.mb < 0.001 && relit === remade + 1, 'the world left, their picture is let go');
  card.words = words;
  ok(frame() === `${NEAR_ONES} long` && builds.length === 1, 'and the same list of heights standing again builds nothing');
  // In space the air has no frame at all, so nothing there would see that the world is gone: the run that ends lets go itself.
  const took = t.thin.mb + t.long.mb;
  const away = sent.length;
  const run = new AirRun('naboo', { blocks: [] } as never, () => '', 'naboo') as Any;
  run.tables = t;
  const wasOn = AIR.frame.on;
  run.dispose();
  AIR.frame.on = wasOn;
  const left = t.report();
  ok(took > 20 && t.thin.mb + t.long.mb < 0.001 && t.volumeNow.image.depth === S.depth && t.shaftPictures.shade.image.width === 1 && !left.thinRays.worked && !left.longRays.worked.some(Boolean) && sent.length === away, `the world's air at its end gives all of it back, ${took.toFixed(1)} MB of rays and the shafts' own, with no frame after it`);
  const again = relit;
  run.dispose();
  AIR.frame.on = wasOn;
  ok(relit === again, 'and an air that rests already has nothing remade');
  ok(frame() === `${NEAR_ONES} long` && Math.abs(t.thin.mb + t.long.mb - took) < 1e-9 && builds.length === 1, 'the next world\'s first frame lays them again and builds nothing');
  holds();
  SHAFTS.on = false;
  ok(frame() === 'light sum' && t.thin.mb < 0.001 && t.long.mb < 0.001, 'the switch off: both are let go and nothing of them is worked');
  SHAFTS.on = true;
  frame();
  card.words = { ...words };
  ok(frame() === NEAR_ONES && builds.length === 2 && t.long.lines === 0, 'another land asks for its own program and has none laid until it is built');
  builds[1]();
  await t.standLand();
  holds();
  ok(held, 'and of the haze\'s other programs none is another');
  (GPU as { rt: unknown }).rt = rt;
  walkedFor(0, 0);
  SHAFT_SUN.node = null;
  SHAFT_SUN.light = null;
  HAZE_PASS.stands = false;
  AIR.tables = null;
}

// ---------------------------------------------------------------- 7. the numbers, the console and the page
{
  const row = (k: 'cols' | 'rows' | 'slices' | 'far' | 'looks' | 'thin' | 'long'): number[] => TIER_NAMES.map((q) => tierStart(`shafts.${k}`, q));
  ok(TIER_NAMES.every((_, i) => (row('cols')[i] * row('rows')[i]) % 64 === 0) && row('cols')[0] === 0 && row('slices')[0] === 0, 'Low has none, and every other quality a whole number of 64 columns');
  ok((['cols', 'rows', 'slices', 'far', 'looks', 'thin', 'long'] as const).every((k) => row(k).every((v, i, a) => i === 0 || v >= a[i - 1])), 'none coarser than the quality below it');
  ok(row('thin').slice(0, 2).every((v) => v === 0) && row('thin').every((v) => v <= FAN.ways) && row('long')[0] === 0 && row('long')[1] > 0 && row('far').every((v) => v <= 64), `thin rays from High up (${row('thin').join(', ')} ways), long ones from Medium (${row('long').join(', ')} lines), and no more of either than their count is laid for`);
  const was = { ...SHAFTS };
  const said = tuneShafts({ cols: 5000, looks: 7.6, wrong: 1, slices: 'x' });
  ok(SHAFTS.cols === 320 && SHAFTS.looks === 8 && SHAFTS.slices === was.slices && said.length === 4 && said.some((s) => s.includes("'wrong'")), `the console's line holds each number to its range and says so (${said.length} words)`);
  standAtQuality('ultra');
  ok(SHAFTS.cols === 320 && SHAFTS.far === tierStart('shafts.far', 'ultra'), 'one set by hand stands through a move of the quality, the others follow it');
  standAtQuality('high');
  tuneShafts({ cols: null, looks: null });
  ok(SHAFTS.cols === tierStart('shafts.cols', 'high') && SHAFTS.looks === tierStart('shafts.looks', 'high'), 'and let go follows it again');
  standAtQuality('low');
  const alone = tuneShafts({ cols: 128, rows: 72, slices: 24 });
  const none = shaftsCounted();
  const together = tuneShafts({ far: 32, looks: 16 });
  ok(!none && alone.length === 1 && alone[0].includes('far, looks') && shaftsCounted() && together.length === 0, `at Low a few of the counts by themselves lay nothing, and the console says which are missing ("${alone[0]}")`);
  tuneShafts({ cols: null, rows: null, slices: null, far: null, looks: null });
  ok(!shaftsCounted(), 'and let go there are none again');
  standAtQuality('high');
  const knobs = (FX_KNOBS as Any[]).filter((k) => k.key === 'godRays' || k.key === 'rayStrength');
  ok(knobs.length === 2 && knobs.every((k) => k.pass === 'haze') && !(FX_PASSES as Any[]).some((p) => p.id === 'godRays'), 'the page has one switch and one strength for them, the haze\'s own, and no pass of god rays stands beside it');
  ok(DEFAULT_SETTINGS.godRays === true && DEFAULT_SETTINGS.rayStrength === 1 && !('godRayStrength' in DEFAULT_SETTINGS), 'on for everyone, at 100%');
  const haze = text('src/sky/air/airHaze.ts');
  ok(haze.includes('SHAFTS.on = ctx.settings.godRays;') && haze.includes('SHAFTS.strength = ctx.settings.rayStrength;'), 'and the haze pass hands both to the tables each frame');
}

// ---------------------------------------------------------------- 8. the farthest clear day
{
  const bits = (a: Float64Array): string => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('hex');
  const km = [20, 40, 50, 100];
  ok(km.every((d) => {
    const a = worldRecord('naboo');
    const b = worldRecord('naboo');
    setVisibility(a, d);
    setSight(b, d, 1, 100);
    return bits(a) === bits(b);
  }), `a clear day of ${km.join(', ')} km is as it was to the bit under a farthest of 100 km`);
  const clean = [F.rayR, F.rayG, F.rayB, F.rayH, F.ozR, F.ozG, F.ozB, F.ozC, F.ozW];
  const open = worldRecord('lok');
  setVisibility(open, 300);
  const told = [150, 100, 60].map((far) => {
    const r = worldRecord('lok');
    setSight(r, 300, 1, far);
    return { far, km: visibilityOf(r), clean: clean.every((k) => Object.is(r[k], open[k])) };
  });
  ok(told.every((x) => Math.abs(x.km - x.far) < 1e-6 * x.far && x.clean), `a day of 300 km is held to ${told.map((x) => x.km.toFixed(0)).join(', ')} km by its haze alone: the clean air that makes the blue is the same to the bit`);
  ok(AIR_FARTHEST.km === 150, "and starts at 150 km, the owner's pick");
  const said = tuneAirDials({ all: { farthestKm: 20 } });
  ok(AIR_FARTHEST.km === 40 && said.length === 1, `the slider and the console move it within 40 to 300 km (${said[0]})`);
  tuneAirDials({ all: { farthestKm: 150 } });
}

console.log(`\nairShafts: ${checks} checks passed`);
