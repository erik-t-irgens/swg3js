// The shade in the air: what the clouds and the land keep out of the haze, and what of it the sky behind is told. The game's own code
// under node:
//   1. a cell's light and the sum down its column (`hazeShadeCases.ts`: the two computes' own lines, run): a clear way is as it was at
//      every strength, the light left and the light kept out are together the clear air's, each of the three lights is dimmed by what
//      stands in its own way and no other, all in shade leaves what comes from all round, and no strength takes more than there is;
//   2. the flat picture: what a column's shade takes out as far as the volume goes, so the sky just over a ridge at that distance and
//      the haze before the ridge have lost the same light; nought where no haze pass stands to take it off; and what is left of a sky
//      that holds less light than the volume sums (a way that meets the ground short of the reach; close by the sun, where the sky's few
//      steps tell a little less than there is): never less than the share of it the shaded air keeps, so nothing runs to black;
//   3. who takes it off the sky: the haze pass once, before the layer of see-through things is laid on, and what is worked past the
//      volume's reach; the clouds and the high ice through the one rule for the air before a thing;
//   4. the land's answer for a cell of the air (its program's text, run over a made-up land): an edge as wide as the cell, the mean of
//      the answers over the cell's height, a sample under the ground told what the ground over it is, and nothing changed for the rest;
//   5. where the shade is asked and whose light it is kept out of, by the tables' own frame: this frame's camera whether the clouds are
//      drawn or not, the body the land is walked for whatever the air thinks the brighter, and no step as a body goes under;
//   6. the one slider: its range, its start, its reset, and no work of the air's made again when it moves.
// Every check of a rule is shown to catch the fault it is for, the fault put in the source's own text.
//   node tools/swg/tests/hazeShade.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import * as THREE from 'three';
import * as TSL from 'three/tsl';
import { HazeRun, type Column, type InTheWay, type Look } from './hazeShadeCases.ts';
import { CARD, LandFrame, LandShadow, LazyCard, ROOT, RULES, keptAt, madeLand } from './landShadowStand.ts';
import { withFault } from './atBase.ts';
import { fragmentOf } from './wgslBuild.ts';
import { programOf } from './wgslRun.ts';
import { tslMakers, type TslV } from './tslRun.ts';
import { AIR, HAZE_PASS, HAZE_REACH_M } from '../../../src/sky/air/airApi.ts';
import { AIR_DIAL_STATE, F, HAZE_RAYS, setVisibility, worldRecord } from '../../../src/sky/air/airParams.ts';
import { makeAirTables } from '../../../src/sky/air/airTables.ts';
import { SUN_CAM, SUN_IN, SUN_STATE, SUN_U, cloudSunHold, cloudSunReset } from '../../../src/sky/clouds/cloudSun.ts';
import * as TWIN from '../../../src/sky/air/airTwin.ts';
import { registerAirDials, skyAirArgument } from '../../../src/sky/air/airDials.ts';
import { skyDialSet } from '../../../src/sky/skyDials.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const text = (p: string): string => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
/** `src` with `from`, which stands in it once, written `to`. */
const fault = (src: string, from: string, to: string): string => {
  const n = src.split(from).length - 1;
  if (n !== 1) throw new Error(`the fault's place stands ${n} times: ${from}`);
  return src.replace(from, () => to);
};

const RAD = Math.PI / 180;

const SRC = text('src/sky/air/airTables.ts');
const SIZE = [16, 9, 24] as const;
const clear: InTheWay = () => ({ cloud: 1, land: 1, land2: 1 });
const shut: InTheWay = () => ({ cloud: 0, land: 0, land2: 0 });
/** Broken cloud over hills: shares that change with the place, for each light its own. */
const broken: InTheWay = (x, y, z) => ({ cloud: 0.5 + 0.5 * Math.sin((x - y) / 900) * Math.cos(z / 1300), land: Math.min(1, Math.max(0, (y - 60 - 40 * Math.sin(x / 700)) / 90 + 0.5)), land2: Math.min(1, Math.max(0, (y - 90 - 60 * Math.cos(z / 800)) / 60 + 0.5)) });
const COLUMNS = [[2, 1], [7, 4], [8, 5], [13, 7]] as const;
const DUSK: Look = { world: 'naboo', km: 40, up: 22, sun: [8, 200], look: [0, 190] };
const NOON: Look = { world: 'naboo', km: 40, up: 22, sun: [62, 40], look: [0, 190] };
const TWO: Look = { world: 'tatooine', up: 12, sun: [10, 180], sun2: [4, 160], look: [0, 150] };
const NIGHT: Look = { world: 'naboo', km: 40, up: 22, moon: [35, 20], look: [0, 190] };
const LOOKS: [string, Look][] = [['Naboo at noon', NOON], ['Naboo, the sun 8 degrees up', DUSK], ['Tatooine, two suns low', TWO], ['Naboo by night, a moon', NIGHT]];
/** Two lists of numbers apart: the most, as a share of the biggest there. */
const apart = (a: number[], b: number[]): number => {
  let most = 0;
  let big = 1e-30;
  for (let i = 0; i < a.length; i++) {
    most = Math.max(most, Math.abs(a[i] - b[i]));
    big = Math.max(big, Math.abs(a[i]), Math.abs(b[i]));
  }
  return most / big;
};
const lit = (c: Column): number[] => c.slices.flatMap((s) => s.slice(0, 3));
const plus = (a: number[], b: number[]): number[] => a.map((x, i) => x + b[i]);

/** The rule for what the shade leaves of the sky (`airHaze.ts`' `skyLeft`), its own lines run over numbers; and the same with no share kept. */
const HAZE = text('src/sky/air/airHaze.ts');
const T = tslMakers(false) as Any;
const leftOf = (src: string): Any => {
  const a = src.indexOf('export function skyLeft(');
  if (a < 0) throw new Error('no skyLeft in the haze pass');
  return new Function('max', 'float', `${stripTypeScriptTypes(src.slice(a, src.indexOf('\n}\n', a) + 2).replace('export ', ''))}\nreturn skyLeft;`)(T.max, T.float);
};
const over3 = (f: Any) => (sky: number[], gone: number[], near: number[]): number[] => (f(T.vec3(...sky), T.vec4(...gone, 1), T.vec3(...near)) as TslV).n;
const skyLeft = over3(leftOf(HAZE));
const noShare = over3(leftOf(fault(HAZE, 'through.mul(near.div(max(near.add(max(gone.rgb, 0)), 1e-12)))', '0')));
const near4 = (x: number[], y: number[]): boolean => apart(x, y) < 1e-12;

// ---------------------------------------------------------------- 1. a cell's light
{
  const runs = new Map(LOOKS.map(([k, v]) => [k, new HazeRun(SRC, v, SIZE)]));
  for (const [what, v] of LOOKS) {
    const run = runs.get(what)!;
    const dark = new HazeRun(SRC, v, SIZE, true);
    let same = true;
    let split = 0;
    let round = 0;
    let half = 0;
    let least = Infinity;
    let over = 0;
    let taken = 0;
    for (const [ix, iy] of COLUMNS) {
      const c0 = run.column(ix, iy, clear, 0);
      const c1 = run.column(ix, iy, clear, 1);
      const c2 = run.column(ix, iy, clear, 2);
      const none = run.column(ix, iy, broken, 0);
      // To the bit: the light in every cell, what is kept out of it and the flat picture.
      for (const c of [c1, c2, none]) if (JSON.stringify([c0.slices, c0.cells, c0.kept, c0.flat]) !== JSON.stringify([c.slices, c.cells, c.kept, c.flat]) || c.kept.flat().some((x) => x !== 0) || c.flat.some((x) => x !== 0)) same = false;
      const b = run.column(ix, iy, broken, 1);
      split = Math.max(split, apart(plus(b.cells.flat(), b.kept.flat()), c0.cells.flat()));
      taken = Math.max(taken, b.flat[1] / (b.flat[1] + b.slices.at(-1)![1]));
      const s = run.column(ix, iy, shut, 1);
      round = Math.max(round, apart(s.cells.flat(), dark.column(ix, iy, clear, 1).cells.flat()));
      const h = run.column(ix, iy, () => ({ cloud: 0.5, land: 1, land2: 0.5 }), 1);
      half = Math.max(half, apart(plus(c0.cells.flat(), s.cells.flat()).map((x) => x / 2), h.cells.flat()));
      const twice = run.column(ix, iy, shut, 2);
      least = Math.min(least, ...twice.cells.flat());
      over = Math.max(over, ...twice.kept.flat().map((x, i) => x - c0.cells.flat()[i]));
    }
    ok(same, `${what}: with nothing in the way the air's light is the same number at every strength, and at nought whatever stands in the way`);
    ok(split < 1e-12 && taken > 0.01, `${what}: the light left in a cell and the light kept out of it are together the clear air's (within ${split.toExponential(1)}; up to ${(taken * 100).toFixed(0)}% of a column's taken here)`);
    ok(round < 1e-12, `${what}: a cell in full shade holds the light that comes from all round and no other (within ${round.toExponential(1)} of the air with none coming straight)`);
    ok(half < 1e-12, `${what}: half in the way takes half (within ${half.toExponential(1)})`);
    ok(least >= 0 && over <= 1e-15, `${what}: at twice the strength no cell is under nought and none loses more than it had`);
  }
  // Each light by what stands in its own way.
  const cell = (run: HazeRun, by: InTheWay): number => run.column(7, 4, by).cells.flat().reduce((s, x) => s + x, 0);
  const only = (cloud: number, land: number, land2: number): InTheWay => () => ({ cloud, land, land2 });
  const two = runs.get('Tatooine, two suns low')!;
  const all = cell(two, clear);
  const first = all - cell(two, only(1, 0, 1));
  const second = all - cell(two, only(1, 1, 0));
  ok(first > 0 && second > 0 && Math.abs(all - cell(two, only(0, 1, 1)) - first) / all < 1e-12 && Math.abs(all - cell(two, shut) - first - second) / all < 1e-12, 'two suns: a cloud and a hill each dim the first alike, a hill in the second\'s way dims the second alone, and the two losses add up');
  ok(Math.abs(cell(two, only(0.5, 0.5, 1)) - (all - first * 0.75)) / all < 1e-12, "a cloud's share and a hill's are multiplied on the first sun: half and half leave a quarter");
  const night = runs.get('Naboo by night, a moon')!;
  const moonlit = cell(night, clear);
  ok(cell(night, only(1, 0, 1)) < moonlit * 0.8 && cell(night, only(0, 1, 1)) < moonlit * 0.8 && cell(night, only(1, 1, 0)) === moonlit, 'by night the moon is shaded by the cloud and the hill, and nothing else changes');
  // The faults these are for.
  const wrong = (from: string, to: string, v: Look): HazeRun => new HazeRun(fault(SRC, from, to), v, SIZE);
  const noSecond = wrong('straight(top2, by2.mul(float(1).sub(lit2))', 'straight(top2, by2.mul(float(1).sub(1))', TWO);
  ok(cell(noSecond, only(1, 1, 0)) === cell(noSecond, clear), 'the check catches a second sun left whole behind a hill');
  const sunOnly = wrong('kept(ls, whose.y)', 'float(1)', NIGHT);
  ok(cell(sunOnly, only(1, 0, 1)) === moonlit, 'and a moon that shines through hills');
  const noStop = wrong('const less = min(took.mul(rays.x), S)', 'const less = took.mul(rays.x)', DUSK);
  ok(Math.min(...COLUMNS.flatMap(([ix, iy]) => noStop.column(ix, iy, shut, 2).cells.flat())) < 0, 'and light under nought at twice the strength');
  const all0 = wrong('const share = exp(depth.negate())', 'S.mulAssign(lit1); const share = exp(depth.negate())', NOON);
  ok(apart(all0.column(7, 4, shut).cells.flat(), new HazeRun(SRC, NOON, SIZE, true).column(7, 4, clear).cells.flat()) > 0.5, 'and a shade laid on the light from all round');
}

// ---------------------------------------------------------------- 2. the flat picture and the ridge
{
  for (const [what, v] of LOOKS) {
    const run = new HazeRun(SRC, v, SIZE);
    let meet = 0;
    let off = 0;
    for (const [ix, iy] of COLUMNS) {
      const was = run.column(ix, iy, clear);
      const now = run.column(ix, iy, broken);
      // Just over a ridge as far off as the volume goes the sky has lost what the haze before the ridge has.
      const ridge = was.slices.at(-1)!.slice(0, 3).map((x, i) => x - now.slices.at(-1)![i]);
      meet = Math.max(meet, apart(ridge, now.flat));
      if (JSON.stringify(now.slices.map((s) => s[3])) !== JSON.stringify(was.slices.map((s) => s[3]))) off = 1;
      const none = run.column(ix, iy, broken, 1, false);
      if (none.flat.some((x) => x !== 0) || JSON.stringify(none.slices) !== JSON.stringify(now.slices)) off = 2;
    }
    ok(meet < 1e-10, `${what}: the sky's own light loses what the haze before a ridge at the volume's end has lost, in every colour (within ${meet.toExponential(1)}): no line where they meet`);
    ok(off === 0, `${what}: what gets through is as it was, and with no haze pass standing the flat picture is nought while the haze on the land is the same`);
  }
  // Under its own horizon the sky's ray ends on the planet's one sphere: it holds the air that far, and loses the shade that far.
  // Where the land and the sea stop short of the horizon that sky shows, from a tower, a hill or a ship.
  const rec = worldRecord('naboo') as unknown as Float64Array;
  const down = (left: typeof skyLeft, up: number, tilt: number, by: InTheWay): { off: number; seen: number; least: number } => {
    const run = new HazeRun(SRC, { ...DUSK, up, look: [tilt, 190] }, SIZE);
    const out = { off: 0, seen: 0, least: Infinity };
    for (let iy = 0; iy < SIZE[1]; iy++) {
      const km = (TWIN as Any).rayLength(rec[F.bottom] + up / 1000, run.way(7, iy).y, rec[F.bottom], rec[F.top]);
      if (km >= HAZE_REACH_M / 1000) continue;
      const was = run.column(7, iy, clear);
      const now = run.column(7, iy, by);
      // What stands before the ground of a sum kept by slice, between the slices' own ends.
      const s = Math.min(Math.max(Math.sqrt(km / (HAZE_REACH_M / 1000)) * SIZE[2] - 0.5, 0), SIZE[2] - 1);
      const i = Math.floor(s);
      const before = (c: Column): number[] => [0, 1, 2].map((q) => c.slices[i][q] + (c.slices[Math.min(i + 1, SIZE[2] - 1)][q] - c.slices[i][q]) * (s - i));
      // The sky there is the clear air's light as far as the ground; what the shade leaves of it is what the shaded air there holds.
      const sky = before(was);
      const got = left(sky, now.flat, now.slices.at(-1)!.slice(0, 3));
      out.seen++;
      out.off = Math.max(out.off, apart(got, before(now)) * Math.max(...before(now)) / Math.max(...sky));
      out.least = Math.min(out.least, ...got.map((x, q) => x / sky[q]));
    }
    return out;
  };
  for (const [up, tilt] of [[70, -14], [900, -14], [70, 0]] as const) {
    const q = down(skyLeft, up, tilt, shut);
    ok(q.seen >= 2 && q.off < 0.1 && q.least > 0.4, `${up} m up, ${tilt ? 'looking down' : 'level'}, all in shade: under the horizon the sky keeps the light the shaded air before its ground holds (${q.seen} rows, within ${(q.off * 100).toFixed(0)}% of the clear light; ${(q.least * 100).toFixed(0)}% kept at least)`);
  }
  const strip = down(noShare, 70, -14, shut);
  ok(strip.least <= 0, `the check catches the whole column's shade taken off that sky: nothing of it left, a black strip`);
  // Close by the sun, the eye all but on it through a gap beside the cloud that hides it. The sky is as its picture tells it, the twin's
  // march in the card's own steps, and the truth beside it is the same march worked finely: what the shaded air this side of the
  // volume's end holds, and the clear air past it. (A look's way round is counted a quarter turn on from its lights': this one faces the sun.)
  {
    const v: Look = { world: 'naboo', km: 25, up: 60, sun: [25, 200], look: [25, 290] };
    const hazy = worldRecord('naboo');
    setVisibility(hazy, 25);
    const M = TWIN as Any;
    const depth = new Float64Array(M.DEPTH_FLOATS);
    M.buildDepthTable(hazy, depth);
    const psi = new Float64Array(M.PSI_FLOATS);
    M.buildPsiTable(hazy, depth, psi);
    const run = new HazeRun(SRC, v, [16, 9, 64]);
    const d = run.way(8, 4);
    const sunWay = [Math.cos(25 * RAD) * Math.cos(200 * RAD), Math.sin(25 * RAD), Math.cos(25 * RAD) * Math.sin(200 * RAD)];
    const off = Math.acos(d.x * sunWay[0] + d.y * sunWay[1] + d.z * sunWay[2]) / RAD;
    const lights = new M.AirLights();
    lights.count = 1;
    lights.dir.set(sunWay);
    lights.top.set([1.4, 1.35, 1.3]);
    lights.live[0] = 1;
    const skyIn = (steps: number): number[] => {
      const o = new Float64Array(3);
      M.viewRadiance(hazy, depth, psi, hazy[F.bottom] + 0.06, d.x, d.y, d.z, lights, steps, Infinity, o, 0, null);
      return [...o];
    };
    const steps = Number(/skyView: (\d+),\n\} as const;/.exec(SRC)![1]);
    const drawn = skyIn(steps);
    const fine = skyIn(3000);
    const was = run.column(8, 4, clear).slices.at(-1)!.slice(0, 3);
    const now = run.column(8, 4, shut);
    const near = now.slices.at(-1)!.slice(0, 3);
    const truth = near.map((x, q) => x + Math.max(fine[q] - was[q], 0));
    const got = skyLeft(drawn, now.flat, near);
    const bare = noShare(drawn, now.flat, near);
    ok(off < 4 && steps === 30 && was[0] > drawn[0] && drawn[0] / fine[0] > 0.97 && drawn[0] / fine[0] < 0.995 && bare[0] < 0.2 * truth[0] && bare[2] > 0.7 * truth[2], `close by the sun (${off.toFixed(1)} degrees off it) the sky told in ${steps} steps holds ${((1 - drawn[0] / fine[0]) * 100).toFixed(1)}% less than there is, a little under what the air before it holds, so the whole shade taken off it would leave ${((bare[0] / truth[0]) * 100).toFixed(0)}% of the red there is and ${((bare[2] / truth[2]) * 100).toFixed(0)}% of the blue: a dark blue hole`);
    ok(got.every((x, q) => x > 0.6 * truth[q] && x < 1.05 * truth[q]), `and it keeps the shaded air's share instead: ${got.map((x) => x.toFixed(4)).join(' ')} where ${truth.map((x) => x.toFixed(4)).join(' ')} is there`);
    const more = was.map((x) => x * 1.3);
    ok(near4(skyLeft(more, now.flat, near), more.map((x, q) => x - now.flat[q])), 'where the sky holds that air and more behind it, it loses what the haze before a ridge loses and no less');
  }
  ok(JSON.stringify(skyLeft([0.1, 0.2, 0.3], [0, 0, 0], [0.05, 0.06, 0.07])) === '[0.1,0.2,0.3]' && JSON.stringify(skyLeft([0.1, 0.2, 0.3], [0, 0, 0], [0, 0, 0])) === '[0.1,0.2,0.3]', 'with nothing in the way, or no haze at all, the sky is the same number');
  const late = new HazeRun(fault(SRC, 'gone.addAssign(Tr.mul(less).mul(depth));', 'gone.addAssign(less.mul(depth));'), DUSK, SIZE);
  const a = late.column(7, 4, clear).slices.at(-1)!;
  const b = late.column(7, 4, broken);
  ok(apart(a.slice(0, 3).map((x, i) => x - b.slices.at(-1)![i]), b.flat) > 0.02, 'the check catches a flat picture that forgets the air in front (a line along the skyline)');
}

// ---------------------------------------------------------------- 3. who takes it off the sky
{
  const haze = HAZE;
  // The haze pass's own lines for a pixel of sky and a pixel of land, a see-through layer before each.
  const line = (s: string): string => {
    const i = haze.indexOf(s);
    assert.ok(i > 0 && haze.indexOf(s, i + 1) < 0, `one line of ${s}`);
    return haze.slice(haze.lastIndexOf('\n', i) + 1, haze.indexOf('\n', i)).trim();
  };
  const lay = `${line("const seen = storedOf().mul(abs(s.a)).toVar('swgHazeSeen');")}\n${line('out.assign(skyLeft(c.rgb, gone, near, seen).add(vec3(lines).mul(seen)).add(s.rgb));')}`;
  const over = (said: string, sky: number[], cover: number, layer: number[], dark: number[], air: number[] = [0, 0, 0], lines: number[] = [0, 0, 0]): number[] => {
    const behind = 1 - cover;
    const out = T.vec3(0);
    new Function('skyLeft', 'storedOf', 'abs', 'vec3', 'out', 'c', 's', 'gone', 'near', 'lines', said)(leftOf(HAZE), () => T.float(1), T.abs, T.vec3, out, T.vec4(...sky.map((x) => x * behind), 1), T.vec4(...layer, behind), T.vec4(...dark, 1), T.vec3(...air), T.vec3(...lines));
    return (out as TslV).n;
  };
  const near = (x: number[], y: number[]): boolean => apart(x, y) < 1e-12;
  const sky = [0.5, 0.6, 0.9];
  const dark = [0.2, 0.15, 0.1];
  ok(near(over(lay, sky, 0, [0, 0, 0], dark), [0.3, 0.45, 0.8]) && near(over(lay, sky, 0.75, [0.1, 0.1, 0.1], dark), [0.1 + 0.3 / 4, 0.1 + 0.45 / 4, 0.1 + 0.8 / 4]) && near(over(lay, sky, 1, [0.1, 0.2, 0.3], dark), [0.1, 0.2, 0.3]), 'a pixel of sky loses the shade once, by as much of the sky as shows behind what is see-through before it');
  ok(over(lay, [0.1, 0.1, 0.1], 0, [0, 0, 0], dark).every((x) => x >= 0) && near(over(lay, [0.1, 0.1, 0.1], 0.5, [0, 0, 0], dark, dark), [0.025, 0.025, 0.025]), 'and is never under nought, nor under the share of it the shaded air before it keeps, through a pane too');
  ok(near(over(lay, sky, 0.75, [0.1, 0.1, 0.1], [0, 0, 0], [0, 0, 0], [0.04, 0.08, -0.04]), [0.1 + 0.54 / 4, 0.1 + 0.68 / 4, 0.1 + 0.86 / 4]), 'the thin rays and the long ones are laid on it, or taken off, by as much of the sky as shows behind what is see-through before it');
  ok(!near(over(lay.replace('storedOf().mul(abs(s.a))', 'storedOf()'), sky, 0.75, [0.1, 0.1, 0.1], dark), [0.1 + 0.3 / 4, 0.1 + 0.45 / 4, 0.1 + 0.8 / 4]), 'the check catches the whole shade taken through a pane that hides most of the sky');
  // Every reader of the sky's light past the volume's reach reads it with the shade off, and the haze pass is the one place that takes it off a pixel.
  const rule = 'const skyInShade = (tables: NonNullable<typeof AIR.tables>, dirW: Any, gone: Any, near: Any): Any => skyLeft(vec3(tables.skyRadiance(dirW)), gone, near);';
  ok(haze.includes(rule) && (haze.match(/\.skyRadiance\(/g) ?? []).length === 2 && haze.includes('(gone === null ? vec3(tables.skyRadiance(way)) : skyInShade(tables, way, gone, h.rgb))') && (haze.match(/skyInShade\(/g) ?? []).length === 1 && (haze.match(/\.skyShade\(/g) ?? []).length === 2 && (haze.match(/\bairTo\(/g) ?? []).length === 3, "the air before a thing past the volume's reach takes the sky as it stands behind it, with the shade off, by one rule for the solids, the clouds, the high ice and what is see-through; the pass itself takes it off the sky's own pixels");
  const stands = haze.match(/HAZE_PASS\.stands = LIVE_PASSES\.some\(\(p\) => p\.inputs !== null\);/g) ?? [];
  ok(stands.length === 2 && !HAZE_PASS.stands && /this\.uStore\.y = HAZE_PASS\.stands \? 1 : 0;/.test(SRC), 'the shade is taken off nothing where no haze pass stands: said as a pass is made and as one is let go, and read each frame');
}

// ---------------------------------------------------------------- 4. the land's answer for a cell of the air
{
  const { Fn, float, uniform, vec3, vec4 } = TSL as Any;
  const { chainMaterial, chainMesh } = (await import(new URL('../../../src/core/gpu/gpuChain.ts', import.meta.url).href)) as Any;
  // The made land's range of mountains runs across the way (-0.8, 0.6) of the game's axes, 2.6 km off (the data's x is turned about): the way from it back to here.
  const AWAY = [-0.8, 0.6] as const;
  const RANGE = [-0.8 * 2600, 0.6 * 2600] as const;
  const land = madeLand();
  const card = new LazyCard();
  const eye = { x: 0, y: 0, z: 0 };
  const toLight = { x: 0, y: 1, z: 0 };
  const f = new LandFrame(toLight, { x: 0, y: 1, z: 0 });
  f.eye = eye;
  f.strength = 1;
  f.nearReach = 320;
  const shadow = new LandShadow(card);
  await shadow.stand(land, 1, 1024);
  const heights = (shadow as Any).heights;
  // The sun 9 degrees up over the range of mountains, seen from behind it.
  const slope = Math.tan((9 * Math.PI) / 180);
  const l = Math.sqrt(1 + slope * slope);
  toLight.x = AWAY[0] / l;
  toLight.y = slope / l;
  toLight.z = AWAY[1] / l;
  // Its answer stands whole once every round of the walk has been sent and the new answer has taken the old one's place.
  for (let i = 0; i < 400; i++) shadow.frame(f);
  assert.ok(RULES.LAND_U.suns[0].a.w === 1 && RULES.LAND_U.turn.z === 1, 'the land stands');
  const P = uniform(new THREE.Vector4()).setName('askAt');
  const M = uniform(new THREE.Vector4()).setName('askHow');
  /** The land's answer as a cell of the air asks it, and as anything else does: at a depth under nought told of what stands close as well, nearer than the near maps' reach of what stands far alone. */
  const program = (air: boolean, by: Any = CARD): { wgsl: string; at(x: number, y: number, z: number, tall: number, depth?: number): number } => {
    const m = chainMaterial('the air of the land read');
    m.fragmentNode = Fn(() => {
      const answer = float(by.landSunNode(vec3(P.x, P.y, P.z), M.x, M.y, 1, air ? { tall: () => M.z } : null)).toVar('landSaid');
      return vec4(vec3(answer), 1);
    })();
    const wgsl = fragmentOf(chainMesh(m));
    const run = programOf(wgsl, ['landFineNow', 'landCoarseNow', 'landEye', 'landKept', 'landTurn', 'landJoin', 'landSun1', 'landThen1'], { load: (_n, x, y, page) => card.load(x, y, page) }, 'landSaid');
    const U = RULES.LAND_U;
    const u = { landFineNow: U.fine, landCoarseNow: U.coarse, landEye: U.eye, landKept: U.base, landTurn: U.turn, landJoin: U.join, landSun1: U.suns[0].a, landThen1: U.suns[0].b, askAt: P.value, askHow: M.value };
    return {
      wgsl,
      at(x, y, z, tall, depth = -1) {
        eye.x = x;
        eye.y = 60;
        eye.z = z;
        shadow.frame(f);
        P.value.set(0, y - eye.y, 0, 0);
        M.value.set(y, depth, tall, 0);
        return run(u);
      },
    };
  };
  const cell = program(true);
  const plain = program(false);
  const buried = program(true, await withFault('src/core/gpu/landShadowGpu.ts', 'clamp(up.sub(range.div(FAR_MOST)).div(soft), 0, 1)', 'float(0)'));
  // A line of places behind the range, the heights over each from its foot up: where the shade ends, and how.
  let worst = 0;
  let edges = 0;
  let point = 0;
  let same = 0;
  let under = 1;
  const rows: string[] = [];
  for (const back of [600, 900, 1500]) {
    const x = RANGE[0] - AWAY[0] * back;
    const z = RANGE[1] - AWAY[1] * back;
    const at = (y: number, tall: number): number => cell.at(x, y, z, tall);
    // The middle of the edge at a point, by halving.
    let lo = -50;
    let hi = 1500;
    if (at(lo, 0) > 0.5 || at(hi, 0) < 0.5) continue;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (at(mid, 0) < 0.5) lo = mid;
      else hi = mid;
    }
    edges++;
    for (const tall of [60, 240]) {
      for (const off of [-0.7, -0.45, -0.2, 0, 0.2, 0.45, 0.7]) {
        let mean = 0;
        for (let k = 0; k < 64; k++) mean += at(lo + off * tall + ((k + 0.5) / 64 - 0.5) * tall, 0) / 64;
        worst = Math.max(worst, Math.abs(mean - at(lo + off * tall, tall)));
        point = Math.max(point, Math.abs(mean - at(lo + off * tall, 0)));
      }
    }
    for (const y of [lo - 40, lo - 3, lo, lo + 3, lo + 80]) same = Math.max(same, Math.abs(at(y, 0) - plain.at(x, y, z, 0, 1)));
    rows.push(`${back} m behind it the shade reaches ${lo.toFixed(0)} m`);
  }
  ok(edges === 3 && worst < 0.03, `a cell 60 m and 240 m tall across the edge of a range's shade is told the mean of the shade over its height (within ${worst.toFixed(3)} of 64 looks up it; ${rows.join(', ')})`);
  ok(point > 0.2, `where one look at its middle is off that mean by up to ${point.toFixed(2)}, which is what crawls as the cells move`);
  ok(same < 0.02, `a cell of no height is told what the ground there is (within ${same.toFixed(3)})`);
  // Ground in the sun, a cell's middle under it: the ground over it is lit, so the part of the cell that shows is.
  let asked = 0;
  let lost = 1;
  for (const [x, z] of [[3400, 2550], [3900, 1700], [-600, -400], [300, -900]]) {
    const y = keptAt(heights, x, z);
    if (!Number.isFinite(y) || plain.at(x, y, z, 0) < 0.99) continue;
    asked++;
    for (const deep of [20, 60, 150]) {
      under = Math.min(under, cell.at(x, y - deep, z, 40));
      lost = Math.min(lost, buried.at(x, y - deep, z, 40));
    }
  }
  ok(asked >= 1 && under > 0.98, `a cell whose middle lies under sunlit ground is told that ground's light (${asked} places, 20 to 150 m under: ${under.toFixed(3)} at least)`);
  ok(lost < 0.02, 'the check catches the far line taken alone: dark air along the foot of sunlit ground');
  ok(!/Tall/.test(plain.wgsl) && /swgLand1Tall/.test(cell.wgsl), "nothing of the cell's size stands in the program of anything else");
}

// ---------------------------------------------------------------- 5. where it is asked, and whose light it is kept out of
{
  const quiet = { getRenderTarget: () => null, setRenderTarget() {}, render() {}, compute() {} };
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 40000);
  type Made = { u: { sunCam: THREE.Vector4; whose: THREE.Vector4; rays: THREE.Vector4 }; frame(c: THREE.PerspectiveCamera): void };
  /** Tables of their own (the module keeps one set for a session), over a renderer that draws nothing. */
  const tablesOf = (make: Any): Made => {
    AIR.tables = null;
    return make(quiet, worldRecord('naboo')) as Made;
  };
  const tables = tablesOf(makeAirTables);
  /** One frame in the game's own order: the sun's at this camera (`sun.ts`' `sync`), then the air's. `drawn`: the clouds' pass wrote the frame before. */
  const frameAt = (t: Made, x: number, y: number, z: number, drawn: boolean): THREE.Vector4 => {
    camera.position.set(x, y, z);
    camera.updateMatrixWorld(true);
    SUN_CAM[0] = x;
    SUN_CAM[1] = y;
    SUN_CAM[2] = z;
    if (drawn) SUN_STATE[0] = 0;
    cloudSunHold();
    t.frame(camera);
    return t.u.sunCam;
  };
  /** How far off the camera of now the shade is asked for (m), the most of a walk: clouds never drawn, drawn, then left off while the camera goes on. */
  const walk = (t: Made): number => {
    cloudSunReset();
    SUN_STATE[0] = 1;
    SUN_IN.fill(0);
    let most = 0;
    const go = (x: number, y: number, z: number, drawn: boolean): void => {
      const c = frameAt(t, x, y, z, drawn);
      most = Math.max(most, Math.sqrt(c.x * c.x + c.y * c.y + c.z * c.z), Math.abs(c.w - y));
    };
    go(-4856, 10, 4162, false);
    for (let i = 0; i < 5; i++) go(-4856 + 6 * i, 12 + i, 4162 - 3 * i, true);
    for (const m of [300, 1500, 4000]) go(-4856 + m, 40, 4162, false);
    return most;
  };
  const right = walk(tables);
  ok(right === 0, 'the shade is asked for from the camera of now: before the clouds ever draw, while they do, and 300 m, 1.5 km and 4 km on after they stop');
  camera.position.x += 7;
  camera.updateMatrixWorld(true);
  tables.frame(camera);
  ok(Math.abs(tables.u.sunCam.x - 7) < 1e-9 && tables.u.sunCam.z === 0, 'and another camera drawn in the same frame from its own place off that one');
  const old = tablesOf(((await withFault('src/sky/air/airTables.ts', 'import { SUN_CAM, SUN_U }', 'import { SUN_IN as SUN_CAM, SUN_U }')) as Any).makeAirTables);
  const slid = walk(old);
  ok(slid > 3900, `the check catches it asked from the camera the clouds last drew at: ${slid.toFixed(0)} m off`);

  // Whose light. The day hands the land one body and the air thinks one the brighter; the two are set apart here on purpose.
  const f = AIR.frame;
  const rounds = new RULES.LandRounds();
  const lights = new RULES.LandLights();
  const dirOf = (el: number, az: number): THREE.Vector3 => new THREE.Vector3(Math.cos(el * RAD) * Math.cos(az * RAD), Math.sin(el * RAD), Math.cos(el * RAD) * Math.sin(az * RAD));
  const whose = (t: Made, sun: THREE.Vector3, moon: THREE.Vector3, o: { air: THREE.Vector3; land: THREE.Vector3; cloud: THREE.Vector3 }): number[] => {
    f.sunDir.copy(sun);
    f.moonDir.copy(moon);
    f.lightDir.copy(o.air);
    lights.x[0] = o.land.x;
    lights.y[0] = o.land.y;
    lights.z[0] = o.land.z;
    rounds.wayOf(lights, 0);
    RULES.LAND_U.suns[0].a.set(rounds.way[0], rounds.way[1], rounds.way[2], 1);
    SUN_U.cs1.set(o.cloud.x, o.cloud.y, o.cloud.z, 1);
    frameAt(t, 0, 50, 0, true);
    return t.u.whose.toArray();
  };
  const up9 = dirOf(9, 200);
  const down9 = dirOf(-9, 20);
  ok(whose(tables, up9, down9, { air: up9, land: up9, cloud: up9 }).join() === '1,0,1,0', "by day the sun takes the land's shade whole and the clouds', the moon neither");
  ok(whose(tables, dirOf(-30, 20), dirOf(30, 200), { air: dirOf(30, 200), land: dirOf(30, 200), cloud: dirOf(30, 200) }).join() === '0,1,0,1', 'by night the moon does');
  ok(whose(tables, dirOf(89.99, 0), down9, { air: dirOf(89.99, 0), land: dirOf(89.99, 0), cloud: up9 }).join() === '1,0,0,0' && whose(tables, new THREE.Vector3(0, 1, 0), down9, { air: up9, land: new THREE.Vector3(0, 1, 0), cloud: up9 })[0] === 1, 'and a sun straight overhead, which has no way across the land');
  const eclipse = { air: dirOf(51, 90), land: dirOf(34, 200), cloud: dirOf(34, 200) };
  ok(whose(tables, dirOf(34, 200), dirOf(51, 90), eclipse).join() === '1,0,1,0', "in an eclipse, the air's brighter body the moon and the land still walked for the sun, the shade is the sun's");
  // The sun goes under, the day handing the land over to the moon at nought while the air still says the sun; the moon comes up as it sinks.
  const dusk = (t: Made): { step: number; first: number; wrong: number; end: number } => {
    const out = { step: 0, first: -1, wrong: 0, end: 1 };
    let was = -1;
    for (let el = 1.2; el > -1.2; el -= 0.01) {
      const sun = dirOf(el, 200);
      const moon = dirOf(-el, 20);
      const w = whose(t, sun, moon, { air: sun, land: el > 0 ? sun : moon, cloud: sun });
      if (was < 0) out.first = w[0];
      else out.step = Math.max(out.step, Math.abs(w[0] - was));
      if (el <= 0) out.wrong = Math.max(out.wrong, w[0]);
      was = w[0];
      out.end = w[1];
    }
    return out;
  };
  const sinks = dusk(tables);
  ok(sinks.first === 1 && sinks.step < 0.04 && sinks.wrong === 0 && sinks.end === 1, `as the sun goes under its part in the land's shade goes with its disc, by ${sinks.step.toFixed(3)} at most for each hundredth of a degree; the moon's shade is never laid on the sun's light, and takes the moon's as it comes up`);
  const byAir = dusk(tablesOf(((await withFault('src/sky/air/airTables.ts', 'const same = (along + g.z * s) / Math.sqrt((1 + g.z * g.z) * (1 + s * s)) > LIGHT_SAME;', 'const same = b.x * f.lightDir.x + b.y * f.lightDir.y + b.z * f.lightDir.z > LIGHT_SAME;')) as Any).makeAirTables));
  const inOne = dusk(tablesOf(((await withFault('src/sky/air/airTables.ts', 'W.x = same ? up : 0;', 'W.x = same ? 1 : 0;')) as Any).makeAirTables));
  ok(inOne.step === 1 && byAir.end === 0, "the check catches a shade that ends in one frame, and one told by the air's own word for the brighter body");
  f.sun2Dir.copy(dirOf(12, 160));
  whose(tables, up9, down9, { air: up9, land: up9, cloud: up9 });
  const high = tables.u.rays.w;
  f.sun2Dir.copy(dirOf(0.27, 160));
  whose(tables, up9, down9, { air: up9, land: up9, cloud: up9 });
  const half = tables.u.rays.w;
  f.sun2Dir.copy(dirOf(-0.1, 160));
  whose(tables, up9, down9, { air: up9, land: up9, cloud: up9 });
  ok(high === 1 && Math.abs(half - 0.5) < 0.05 && tables.u.rays.w === 0, 'a second sun lends its own the same way, by its own height');
  AIR.tables = null;
  cloudSunReset();
}
// ---------------------------------------------------------------- 6. the slider
{
  registerAirDials();
  const group = skyDialSet().groups.find((g) => g.title === 'The haze, all worlds')!;
  const d = group.dials.find((q) => q.key === 'air.all.rays') as Any;
  ok(d.kind === 'number' && d.min === 0 && d.max === 2 && d.get() === 1 && HAZE_RAYS.strength === 1, 'one slider of it for all worlds, "Rays in the haze", 0 to 2 and at 1 to start');
  const was = AIR_DIAL_STATE.version;
  d.set(0.4);
  ok((HAZE_RAYS.strength as number) === 0.4 && d.get() === 0.4 && AIR_DIAL_STATE.version === was, "moved, it is read the next frame and the air's own work is not made again");
  const said = skyAirArgument({ all: { rays: 9 } });
  ok(HAZE_RAYS.strength === 2 && said.length === 1 && /rays/.test(said[0]) && /2/.test(said[0]), `a number past its end is held to it, with a word (${said[0]})`);
  skyAirArgument({ all: { rays: 1 } });
  ok(HAZE_RAYS.strength === 1 && /y\.x = HAZE_RAYS\.strength;/.test(SRC), 'and back at its start; the frame writes the number to the card itself');
  const far = group.dials.find((q) => q.key === 'air.all.raysFar') as Any;
  ok(far.kind === 'number' && far.min === 0 && far.max === 1 && far.get() === 0, '"Far trees out of the light" stands beside it, 0 to 1, and starts at nought: the picture as it was');
  far.set(0.5);
  ok((HAZE_RAYS.far as number) === 0.5 && AIR_DIAL_STATE.version === was && /this\.uNearFrom\.z = HAZE_RAYS\.far;/.test(SRC), 'moved, the next frame reads it and nothing is fitted again');
  skyAirArgument({ all: { raysFar: 0 } });
}

console.log(`\nhazeShade: ${checks} checks passed`);
