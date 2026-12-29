// The murk of a world's places in the haze (`src/sky/air/murkNodes.ts`, and what the haze makes of it: `airTables.ts`, `airHaze.ts`). The
// game's own code under node, over a made-up country with a swamp, a ridge and a lake (`murkCases.ts`):
//   1. the rule: how much murk lies on a stretch, in numbers and by the card's own lines, against the layer summed finely, and what lies
//      above it;
//   2. its light: what comes back from all round for what the beam lost, against photons let into a layer; nothing under nought, dark in no
//      thick murk, the haze's own light where the murk goes to nought;
//   3. the haze's cells with murk in them, read as a pixel reads them, against the fine sum along the pixel's own way: walking in the swamp
//      and looking at it from the ridge; and a sun low over a hill, whose shade the murk takes as the clear air does;
//   4. the sky behind: what the murk and the shade leave of it, so that the skyline and the sky just over it meet;
//   5. what stands past the haze's reach: nothing left in thick murk is nought and a number, and along the ground it only falls;
//   6. no murk, none in force or an eye under water: the haze's very numbers as they were before there was any, to a hash;
//   7. the pictures and the numbers of a frame: laid when the map was written again and never at another time, at one size;
//   8. the sliders;
//   9. by night, a moon and none: numbers a half float holds.
// Every check of a rule is shown to catch the fault it is for, the fault put in the source's own text.
//   node tools/swg/tests/murk.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { HazeRun, type Column, type InTheWay, type Look } from './hazeShadeCases.ts';
import { CLEAR_AIR, FLOOR, SWAMP, country, fine, landMurk, makeMurk, murkKit, readMap } from './murkCases.ts';
import { ROOT } from './landShadowStand.ts';
import { withFault } from './atBase.ts';
import { TslV, tslMakers, tslRun } from './tslRun.ts';
import { numbersHash } from './smallFixes1Cases.ts';
import { computeOf } from './wgslBuild.ts';
import { AIR, HAZE_REACH_M, HAZE_SIZES } from '../../../src/sky/air/airApi.ts';
import { AIR_DIAL_STATE, worldRecord } from '../../../src/sky/air/airParams.ts';
import { registerAirDials, skyAirArgument } from '../../../src/sky/air/airDials.ts';
import { makeAirTables } from '../../../src/sky/air/airTables.ts';
import { MURK, MURK_POINTS, MURK_RANGE, MURK_START, type Murk } from '../../../src/sky/air/murkApi.ts';
import * as NODES from '../../../src/sky/air/murkNodes.ts';
import { skyDialSet } from '../../../src/sky/skyDials.ts';
import { noteWords } from '../../../src/ui/dialShelves.ts';
import { dialText, dialUnit } from '../../../src/ui/dials.ts';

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
const SRC = text('src/sky/air/airTables.ts');
const HAZE = text('src/sky/air/airHaze.ts');
const RULE = 'src/sky/air/murkNodes.ts';

/** The layer alone, no limit on it and no patches (`murkPatches.test.ts` looks at those); a converted world's has both. */
const LAND = makeMurk(country);
const WIND = [123456.7, -98765.4];
/** The murk as the haze is handed it for an eye at a place. */
const heldAt = (m: Murk, x: number, z: number, N: typeof NODES = NODES): Any => {
  const h = new N.MurkHeld(m);
  h.write([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1], CLEAR_AIR, WIND);
  return h;
};
let seed = 11;
const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// ---------------------------------------------------------------- 1. the rule
{
  /** The layer's share between two heights, summed finely by its own words: whole up to the surface, falling as a square to nought at the top. */
  const slow = (za: number, zb: number, H: number): number => {
    let s = 0;
    for (let i = 0; i < 4000; i++) {
      const z = za + ((i + 0.5) / 4000) * (zb - za);
      s += z <= 0 ? 1 : z >= H ? 0 : (1 - z / H) ** 2;
    }
    return s / 4000;
  };
  const ENDS = [[-80, 500], [0, 300], [300, 0], [-40, -10], [10, 12], [140, 141], [290, 310], [350, 900], [-500, 40], [2, 2]] as const;
  const off = (N: typeof NODES): number => Math.max(...[100, 300, 1000].flatMap((H) => ENDS.map(([a, b]) => Math.abs(N.murkMean(a, b, H) - slow(a, b, H)))));
  ok(off(NODES) < 1e-4, `the mean of the layer on a stretch is the layer summed finely along it, under the surface, through the top and all but level (within ${off(NODES).toExponential(1)})`);
  ok(Math.abs(NODES.murkUnder(1e4, 300) - 100) < 1e-12, 'from the ground straight up the whole layer weighs a third of its height of its thickest air');
  ok(off(await withFault<typeof NODES>(RULE, 'if (z <= 0) return z;', 'if (z <= 0) return 0;')) > 0.05, 'the check catches a layer that ends at the surface (a line of clear air beside a ridge)');

  // The card's lines, in doubles and in single floats, over the same map.
  const eye = [-700, FLOOR + 90, 420];
  const cardOff = (N: typeof NODES, single: boolean): number => {
    seed = 5;
    const K = murkKit(single);
    const murk = N.murkOnCard(heldAt(LAND, eye[0], eye[2], N), K);
    const f = (x: number): TslV => new TslV([x], single);
    let most = 0;
    for (let i = 0; i < 400; i++) {
      const up = i % 5 === 0 ? 0 : (rnd() - 0.5) * 0.6;
      const round = rnd() * 2 * Math.PI;
      const flat = Math.sqrt(1 - up * up);
      const way = [flat * Math.cos(round), up, flat * Math.sin(round)];
      const at = rnd() ** 2 * 3000;
      const long = 5 + rnd() * 200;
      const height = eye[1] + up * at;
      const q = murk.stretch(new TslV(way, single), f(at), f(height), f(long));
      const here = readMap(LAND, eye[0] + way[0] * at, eye[2] + way[2] * at);
      const z = height - here.surface;
      const mean = here.extra * slow(z - (up * long) / 2, z + (up * long) / 2, LAND.heightM);
      most = Math.max(most, Math.abs((q.thick as TslV).n[0] - mean) / SWAMP[0]);
      const over = (here.extra * (LAND.heightM / 3 - Math.max(0, NODES.murkUnder(z, LAND.heightM)))) / 1000;
      if (Math.abs(up * long) < 20) most = Math.max(most, Math.abs((q.above as TslV).n[0] - over) / 10);
    }
    return most;
  };
  const doubles = cardOff(NODES, false);
  const singles = cardOff(NODES, true);
  ok(doubles < 2e-3 && singles < 2e-3, `the card's own lines say the same of 400 stretches over the made-up country, in doubles and in single floats, and what of the layer lies above them (within ${doubles.toExponential(1)} and ${singles.toExponential(1)} of the thickest)`);
  ok(cardOff(await withFault<typeof NODES>(RULE, 'p.z = each;', 'p.z = -each;'), false) > 0.1, 'the check catches a map read the wrong way round');
}

// ---------------------------------------------------------------- 2. its light
{
  /**
   * Photons let into a flat layer that loses none of them (180,000 a row, each thrown forward by g 0.8): the light that was scattered at
   * least once, a steradian, for a light of 1 square to its way, at five depths (a fortieth, 11, 21, 31 and 39 fortieths of the layer).
   */
  const PHOTONS: [sine: number, depth: number, light: number[]][] = [
    [0.8, 0.5, [0.012, 0.026, 0.036, 0.043, 0.045]], [0.8, 1.1, [0.023, 0.052, 0.067, 0.074, 0.071]], [0.8, 3, [0.05, 0.107, 0.116, 0.104, 0.082]], [0.8, 8, [0.096, 0.166, 0.138, 0.098, 0.062]],
    [0.3, 0.5, [0.027, 0.047, 0.051, 0.049, 0.043]], [0.3, 1.1, [0.039, 0.063, 0.058, 0.047, 0.036]], [0.3, 3, [0.056, 0.062, 0.043, 0.031, 0.022]], [0.3, 8, [0.074, 0.048, 0.033, 0.023, 0.014]],
  ];
  const K = murkKit();
  const lit = (N: typeof NODES, above: number, whole: number, sine: number, g = 0.8): { beam: number; back: number; round: number } => {
    const q = N.murkOnCard(heldAt(LAND, 0, 0, N), K).lit({ thick: null, above: K.float(above), whole: K.float(whole) }, K.float(sine), K.float(g));
    return { beam: (q.beam as TslV).n[0], back: (q.back as TslV).n[0], round: (q.round as TslV).n[0] };
  };
  const against = (N: typeof NODES): { least: number; most: number; top: number } => {
    const deep: number[] = [];
    const top: number[] = [];
    for (const [sine, depth, light] of PHOTONS) [1, 11, 21, 31, 39].forEach((k, i) => (i === 0 ? top : deep).push(lit(N, (k / 40) * depth, depth, sine).back / light[i]));
    return { least: Math.min(...deep), most: Math.max(...deep), top: Math.min(...top) };
  };
  const now = against(NODES);
  ok(now.least > 0.58 && now.most < 1.25 && now.top > 0.4, `what comes back from all round in a layer is ${now.least.toFixed(2)} to ${now.most.toFixed(2)} of what photons give from a quarter of the way down, and ${now.top.toFixed(2)} of it at least at the very top (depths 0.5 to 8, the sun 17 and 53 degrees up)`);
  const plain = against(await withFault<typeof NODES>(RULE, 'const back = lost.mul(2)', 'const back = lost.mul(0)'));
  ok(plain.least < 0.3, `the check catches a murk that gives back too little: black from inside (${plain.least.toFixed(2)})`);
  let under = 1;
  let round = 1;
  for (const g of [0, 0.5, 0.8, 0.95]) for (const sine of [-0.3, 0, 0.03, 0.05, 0.3, 1]) for (const whole of [0, 1e-4, 0.5, 4, 40]) for (const k of [0, 0.2, 1]) {
    const q = lit(NODES, whole * k, whole, sine, g);
    under = Math.min(under, q.back, q.beam, q.round);
    if (whole === 0 && (q.beam !== 1 || Math.abs(q.back) > 1e-12 || q.round !== 1)) round = 0;
  }
  ok(under >= 0 && round === 1, 'no part of it is ever under nought, by any glow, sun or depth, and with no murk the light is the haze\'s own: the beam whole, nothing back, the round light as it is');
}

// ---------------------------------------------------------------- 3. the cells
const clear: InTheWay = () => ({ cloud: 1, land: 1, land2: 1 });
/** The haze worked over a volume and read as a pixel reads it, each column worked when it is asked for. */
class Read {
  private readonly run: HazeRun;
  private readonly size: readonly [number, number, number];
  private readonly by: InTheWay;
  private readonly had = new Map<number, Column>();
  constructor(run: HazeRun, size: readonly [number, number, number], by: InTheWay = clear) {
    this.run = run;
    this.size = size;
    this.by = by;
  }
  column(ix: number, iy: number): Column {
    const k = iy * this.size[0] + ix;
    let c = this.had.get(k);
    if (!c) this.had.set(k, (c = this.run.column(ix, iy, this.by)));
    return c;
  }
  /** The light and the share through at a place on the screen, `far` metres off; or of the flat picture, its four numbers. */
  at(nx: number, ny: number, far: number | 'flat'): number[] {
    const [w, h, d] = this.size;
    const lin = (t: number, n: number): [number, number, number] => {
      const x = Math.min(Math.max(t * n - 0.5, 0), n - 1);
      return [Math.floor(x), Math.min(Math.floor(x) + 1, n - 1), x - Math.floor(x)];
    };
    const [x0, x1, fx] = lin(nx * 0.5 + 0.5, w);
    const [y0, y1, fy] = lin(ny * 0.5 + 0.5, h);
    const of = (ix: number, iy: number): number[] => {
      const c = this.column(ix, iy);
      if (far === 'flat') return [...c.flat, c.through];
      const [z0, z1, fz] = lin(Math.sqrt(Math.min(1, far / HAZE_REACH_M)), d);
      return c.slices[z0].map((a, i) => a + (c.slices[z1][i] - a) * fz);
    };
    const q = [of(x0, y0), of(x1, y0), of(x0, y1), of(x1, y1)];
    return q[0].map((_, i) => (q[0][i] * (1 - fx) + q[1][i] * fx) * (1 - fy) + (q[2][i] * (1 - fx) + q[3][i] * fx) * fy);
  }
}
const PLACE = readMap(LAND, -1800, 0).surface;
/** Where one stands: in the swamp's middle facing east, and on the ridge's top looking down at the swamp. */
const EYES: [what: string, eye: number[], pitch: number, within: number][] = [
  ['walking in the swamp', [0, FLOOR + 2, 0], 0, 2],
  ['from the ridge 1.8 km off', [-1800, PLACE + 2, 0], -3, 2],
];
const NOON: Look = { world: 'naboo', km: 40, up: FLOOR + 2, sun: [50, 40], look: [0, 90] };
{
  const h = HAZE_SIZES.high;
  const size = [h.width, h.height, h.depth] as const;
  /** The parts of 100 a pixel's murk is off, the 95th of a hundred pixels: the haze read there, over the clear air's own there. `tall` is the part of the picture's height looked at. */
  const off = (N: typeof NODES, eye: number[], pitch: number, many: number, strength = 1, over: Murk = LAND, tall = 0.4, yaw = 90, ground: true | ((x: number, z: number) => number) = true): { at95: number; thin: number } => {
    const land = { ...over, strength };
    seed = 7;
    const look: Look = { ...NOON, up: eye[1], look: [pitch, yaw] };
    const run = new HazeRun(SRC, { ...look, murk: heldAt(land, eye[0], eye[2], N), murkOnCard: N.murkOnCard }, size);
    const with_ = new Read(run, size);
    const none = new Read(new HazeRun(SRC, look, size), size);
    const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 40000);
    cam.rotation.set((pitch * Math.PI) / 180, (-yaw * Math.PI) / 180, 0, 'YXZ');
    cam.updateMatrixWorld(true);
    const e: number[] = [];
    let thin = 1;
    for (let i = 0; i < many; i++) {
      const nx = rnd() * 2 - 1;
      const ny = (rnd() * 2 - 1) * tall;
      const way = new THREE.Vector3(nx, ny, 0.5).unproject(cam).normalize().toArray();
      const t = fine(land, eye, way, HAZE_REACH_M, ground);
      const got = with_.at(nx, ny, t.far)[3] / none.at(nx, ny, t.far)[3];
      thin = Math.min(thin, Math.exp(-t.depth));
      e.push(Math.abs(got - Math.exp(-t.depth)) * 100);
    }
    e.sort((a, b) => a - b);
    return { at95: e[Math.floor(0.95 * (e.length - 1))], thin };
  };
  for (const [what, eye, pitch, within] of EYES) {
    const q = off(NODES, eye, pitch, 40);
    const thin = off(NODES, eye, pitch, 40, 0.1);
    ok(q.at95 < within && thin.at95 < within && thin.thin < 0.6, `${what}: what gets through the murk to a pixel's own distance is the fine sum's within ${q.at95.toFixed(1)} parts of 100 for 95 of 100 pixels of those that look where it lies, and within ${thin.at95.toFixed(1)} at a tenth of the murk, where the thickest lets ${(thin.thin * 100).toFixed(0)} through`);
  }
  const bad = off(await withFault<typeof NODES>(RULE, 'const z = height.sub(high.y.add(layer.w.mul(patch.y)))', 'const z = height'), EYES[1][1], EYES[1][2], 20, 0.1);
  ok(bad.at95 > 3, `the check catches a layer that does not follow the ground (${bad.at95.toFixed(0)} parts of 100 off)`);
  // The same over a world's own land as the game has it, its limit and its patches in it, the whole picture looked at: Naboo's great swamp, from inside and from a ridge of its own.
  const naboo = await landMurk('naboo');
  if (!naboo) console.log('--   no converted Naboo here: its great swamp is not looked at');
  else for (const [what, east, south, pitch, within] of [['walking in the great swamp', 6656, -6272, 0, 2], ['looking at it from a ridge 1.8 km off', 7816, -4936, -3, 1]] as const) {
    const { murk, ground } = naboo;
    const [x, z] = [murk.midX + east, murk.midZ + south];
    const up = ground(x, z);
    const q = off(NODES, [x, up + 2, z], pitch, 80, 1, murk, 1, -41, ground);
    ok(q.at95 < within && q.thin < 0.3, `Naboo, ${what} (${readMap(murk, x, z).extra.toFixed(1)} a km where one stands, ${up.toFixed(0)} m up): within ${q.at95.toFixed(1)} parts of 100 of the fine sum for 95 of 100 pixels (the thickest lets ${(q.thin * 100).toFixed(0)} through)`);
  }
}
{
  // The light, in a smaller volume. The murk's own is the whole of what is added, its shade a share of the sun's own.
  const size = [16, 9, 24] as const;
  const held = heldAt(LAND, 0, 0);
  const look = (v: Partial<Look>): Look => ({ ...NOON, murk: held, ...v });
  const run = new HazeRun(SRC, look({}), size);
  const none = new HazeRun(SRC, NOON, size);
  const shut: InTheWay = () => ({ cloud: 0, land: 1, land2: 1 });
  const a = run.column(8, 5, clear);
  const s = run.column(8, 5, shut);
  const half = run.column(8, 5, () => ({ cloud: 0.5, land: 1, land2: 1 }));
  const c = none.column(8, 5, clear);
  const last = (q: Column): number[] => q.slices.at(-1)!;
  ok(last(a)[3] < 0.05 * last(c)[3] && last(a)[0] > 0 && last(s).every((x, i) => x < last(a)[i] || i === 3) && last(s)[1] > 0, `a pixel in the swamp sees the murk's own light, less of it under a cloud and never none (${last(a)[1].toFixed(3)} in the sun, ${last(s)[1].toFixed(3)} in the shade, ${last(c)[1].toFixed(3)} in clear air)`);
  ok(half.slices.every((q, i) => q.slice(0, 3).every((x, k) => Math.abs(x - (a.slices[i][k] + s.slices[i][k]) / 2) < 1e-9)), 'half in the way takes half');
  ok(run.column(8, 5, shut, 0).slices.flat().every((x, i) => x === a.slices.flat()[i]), 'and at a strength of the rays of nought nothing in the way takes any');
  const twice = run.column(8, 5, shut, 2);
  ok(twice.cells.flat().every((x) => x >= 0), 'nor is a cell under nought at twice the strength');
  // In thick murk the picture is even: a wall of it as bright as the light that falls on it can make it, no black and no glare.
  const levels = [[1, 0, 0, 0, 0], [0, 0, 1, 0, 0], [0, 0, 0, 0, 1]];
  const bright = levels.map((l) => {
    const m = { ...LAND, levels: new Float64Array(l) };
    return new HazeRun(SRC, { ...NOON, murk: heldAt(m, 0, 0) }, size).column(8, 5, clear).slices.at(-1)!;
  });
  ok(bright.every((q) => q[1] > 0.3 * last(c)[1] && q[1] < 3 * last(c)[1]) && bright[2][3] < 1e-6, `at the clear day, the middle weather and the worst the murk ahead stands at ${bright.map((q) => q[1].toFixed(3)).join(', ')}, neither black nor a glare beside the clear air's ${last(c)[1].toFixed(3)}, and at the worst ${bright[2][3].toExponential(0)} comes through`);
}

// ---------------------------------------------------------------- 4. the sky behind
const T = tslMakers(false) as Any;
const airLines = (src: string, name: string): string => src.slice(src.indexOf('{\n', src.indexOf(`export function ${name}(`)) + 2, src.indexOf('\n}\n', src.indexOf(`export function ${name}(`)));
const leftOf = (src: string) => (sky: number[], gone: number[], near: number[]): number[] => (tslRun(airLines(src, 'skyLeft'), { ...T, sky: new TslV(sky, false), gone: new TslV(gone, false), near: new TslV(near, false), stored: T.float(1) }) as TslV).n;
{
  const size = [16, 9, 24] as const;
  const hill: InTheWay = (_x, y) => ({ cloud: 1, land: Math.min(1, Math.max(0, (y - FLOOR - 40) / 60)), land2: 1 });
  const left = leftOf(HAZE);
  const eyes: [string, number[], number, InTheWay][] = [['in the swamp', [0, FLOOR + 2, 0], 6, clear], ['on the ridge', [-1800, PLACE + 2, 0], 0, clear], ['on the ridge, a hill\'s shade in the swamp', [-1800, PLACE + 2, 0], 0, hill], ['in the swamp, a cloud over it', [0, FLOOR + 2, 0], 6, () => ({ cloud: 0, land: 1, land2: 1 })]];
  let worst = 0;
  let under = 0;
  let over = 0;
  for (const [, eye, pitch, by] of eyes) {
    const look: Look = { ...NOON, up: eye[1], look: [pitch, 90], sun: [20, 60] };
    const run = new HazeRun(SRC, { ...look, murk: heldAt(LAND, eye[0], eye[2]) }, size);
    const none = new HazeRun(SRC, look, size);
    for (const [ix, iy] of [[7, 3], [8, 4], [8, 5], [3, 5], [12, 6]] as const) {
      const now = run.column(ix, iy, by);
      const was = none.column(ix, iy, clear).slices.at(-1)!.slice(0, 3);
      // The sky there: the clear air's light as far as the volume goes, and some more past it, which comes through the murk.
      const past = [0.02, 0.03, 0.05];
      const got = left(was.map((x, i) => x + past[i]), [...now.flat, now.through], now.slices.at(-1)!.slice(0, 3));
      const want = now.slices.at(-1)!.slice(0, 3).map((x, i) => x + past[i] * now.through);
      worst = Math.max(worst, ...got.map((x, i) => Math.abs(x - want[i]) / want[i]));
      if (now.flat[2] < 0) under++;
      if (now.flat[2] > 0) over++;
    }
  }
  ok(worst < 0.02, `the sky behind the murk is what the murk gives off and what comes through it from past the reach, in and over the swamp, in a hill's shade and a cloud's (within ${(worst * 100).toFixed(1)}%): the skyline and the sky over it meet`);
  ok(under > 0 && over === 0, `where the murk gives light the flat picture stands under nought, light put into the sky and not taken out (${under} ways; nought in the others, which look past it)`);
  ok(JSON.stringify(left([0.1, 0.2, 0.3], [0, 0, 0, 1], [0.05, 0.06, 0.07])) === '[0.1,0.2,0.3]', 'with neither in the way the sky is the same number');
  const held = heldAt(LAND, 0, 0);
  const kept = new HazeRun(SRC, { ...NOON, murk: held }, size).column(8, 6, clear);
  const cut = new HazeRun(fault(SRC, 'clamp(gone.mul(gain).mul(store.y), -AIR_STORE_MOST, AIR_STORE_MOST)', 'clamp(gone.mul(gain).mul(store.y), 0, AIR_STORE_MOST)'), { ...NOON, murk: held }, size).column(8, 6, clear);
  ok(JSON.stringify(kept.flat) !== JSON.stringify(cut.flat), 'the check catches a flat picture held at nought from below');
  const run = new HazeRun(SRC, { ...NOON, murk: held }, size);
  const no = run.column(8, 5, hill, 1, false);
  ok(no.flat.every((x) => x === 0) && no.through === 1, 'with no haze pass standing to put the sky right by it the flat picture is nought and lets all through');
}

// ---------------------------------------------------------------- 5. past the reach
{
  const beyond = (src: string) => (h: number[], sky: number[], far: number, murk: number): number[] => {
    const q = tslRun(airLines(src, 'airBeyond'), { ...T, clamp: (a: TslV, lo: number, hi: number) => a.max(lo).min(hi), pow: (a: TslV, b: TslV) => a.op(b, Math.pow), HAZE_NUMBERS: { tFloor: 1e-6 }, HAZE_REACH_M, name: 'a', h: new TslV(h, false), skyL: new TslV(sky, false), dist: new TslV([far], false), murk: T.float(murk) }) as { t: TslV; l: TslV };
    return [...q.l.n, q.t.n[0]];
  };
  const now = beyond(HAZE);
  const near = [0.31, 0.36, 0.4];
  const sky = [0.33, 0.4, 0.5];
  const thick = [HAZE_REACH_M * 1.0001, 30000, 48000, 100000].map((d) => now([...near, 0], sky, d, 0));
  ok(thick.every((q) => q.every(Number.isFinite) && q[3] === 0), 'nothing left at the reach is nothing past it, and never "not a number"');
  const some = [24001, 30000, 40000, 60000, 100000].map((d) => now([...near, 0.45 * 0.3], sky, d, 0.3));
  const none = [24001, 30000, 40000, 60000, 100000].map((d) => now([...near, 0.45], sky, d, 1));
  ok(some.every((q, i) => Math.abs(q[3] / 0.3 - none[i][3]) < 1e-12 && (i === 0 || q[3] < some[i - 1][3])), 'past it a swamp near by takes nothing more: what comes through goes on falling as the clear air alone does, to 100 km');
  // (That these lines are `hazeBeyondIn`'s, murk and all, is `skyDraw.test.ts`'s to say.)
  const before = beyond(fault(HAZE, 'const clear = clamp(h.a.div(max(murk, HAZE_NUMBERS.tFloor)), HAZE_NUMBERS.tFloor, 1);', 'const clear = h.a.div(murk);'));
  ok(before([...near, 0], sky, 40000, 0).some((x) => Number.isNaN(x)), 'the check catches nought over nought: a mountain behind a swamp drawn as if there were no air at all');
}

// ---------------------------------------------------------------- 6. no murk
{
  const size = [16, 9, 24] as const;
  const broken: InTheWay = (x, y, z) => ({ cloud: 0.5 + 0.5 * Math.sin((x - y) / 900) * Math.cos(z / 1300), land: Math.min(1, Math.max(0, (y - FLOOR - 60 - 40 * Math.sin(x / 700)) / 90 + 0.5)), land2: 0.7 });
  const LOOKS: Look[] = [NOON, { world: 'naboo', km: 40, up: FLOOR + 22, sun: [8, 200], look: [0, 190] }, { world: 'tatooine', up: 12, sun: [10, 180], sun2: [4, 160], look: [0, 150] }, { world: 'naboo', km: 40, up: FLOOR + 22, moon: [35, 20], look: [0, 190] }];
  const all = (src: string, murk?: Any): number[] => LOOKS.flatMap((v) => {
    const run = new HazeRun(src, murk ? { ...v, murk } : v, size);
    return ([[2, 1], [7, 4], [13, 7]] as const).flatMap(([x, y]) => [clear, broken].flatMap((by) => {
      const c = run.column(x, y, by);
      return [...c.slices.flat(), ...c.flat];
    }));
  });
  /** The haze and its flat picture over those looks, from the file as it stood before there was murk (`ebfa1632`). */
  const BEFORE = '11905efc2c2085e0a57168778e737e5068ae8a0a92d5df52e571363d6adfeb5c';
  const now = await numbersHash(all(SRC));
  ok(now === BEFORE, `with no murk the haze and the flat picture are the very numbers they were before there was any, to a hash of them (${now.slice(0, 12)})`);
  const none = { ...LAND, strength: 0 };
  const off = { ...LAND, on: false };
  const wet = { ...LAND, underWater: true };
  for (const [what, m] of [['a strength of nought', none], ['no map of the world', off], ['an eye under water', wet]] as const) ok((await numbersHash(all(SRC, heldAt(m, 0, 0)))) === BEFORE, `and the same with ${what}`);
  ok((await numbersHash(all(SRC, heldAt({ ...LAND, strength: 0.02 }, 0, 0)))) !== BEFORE, 'and other numbers with the least murk');
}

// ---------------------------------------------------------------- 7. the pictures and the frame's numbers
{
  const m = { ...LAND, levels: new Float64Array([0.2, 0.3, 0.1, 0, 0.4]), strength: 0.5, midX: 128, midZ: -64 };
  const h = new NODES.MurkHeld(m);
  const eye = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 128 + 64 * 10, 33, -64 - 64 * 4, 1];
  const start = h.low.version;
  const laid = h.patches.version;
  const write = (): void => h.write(eye, CLEAR_AIR, WIND);
  write();
  ok(h.low.version === start + 1 && h.high.version === start + 1, 'a map written since is laid whole at the next frame');
  write();
  m.levels[0] = 0.4;
  Object.assign(m, { strength: 1, heightM: 200, sightKm: 5, patches: 1, sizeKm: 3, drift: 2 });
  write();
  ok(h.low.version === start + 1 && h.patches.version === laid && h.layer.x === 200 && h.layer.z < 1 && h.over.w === 1 && h.levels.x === 0.4 && h.place.w === 0.4, 'and never again for a frame, the weather or a slider that is not worked into it, which are numbers beside it; nor is the patches\' picture');
  ok(Math.abs(h.place.x - (384.5 + 10) / 769) < 1e-12 && Math.abs(h.place.y - (384.5 - 4) / 769) < 1e-12, "the camera's own place on the map, its middle anywhere");
  m.version++;
  write();
  ok(h.low.version === start + 2 && h.low.image.data === m.low && h.low.image.width === MURK_POINTS && h.low.type === THREE.HalfFloatType && h.low.flipY === false, 'laid again as it is written again, the same two pictures at the same size');
  // The programs: what the haze's light binds beside what it did, and that it is one program with murk and with none.
  const quiet = { getRenderTarget: () => null, setRenderTarget() {}, render() {}, compute() {} };
  AIR.tables = null;
  const tables = makeAirTables(quiet as never, worldRecord('naboo')) as Any;
  const both = (): string => computeOf(tables.hazeLight) + computeOf(tables.hazeSum);
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 40000);
  camera.position.set(100, 20, 300);
  camera.updateMatrixWorld(true);
  tables.frame(camera);
  const without = both();
  MURK.on = true;
  tables.frame(camera);
  ok(tables.u.murk.layer.y === 1 && both() === without, 'the first murk of a session builds no program: the haze\'s two are the same text with it and with none');
  let other = 0;
  let looked = 0;
  for (const [key, ends] of Object.entries(MURK_RANGE))
    for (const v of ends) {
      Object.assign(MURK, MURK_START, { [key]: v });
      tables.frame(camera);
      looked++;
      if (both() !== without) other++;
    }
  Object.assign(MURK, MURK_START);
  ok(other === 0 && looked === 18, `nor does any of the ${looked / 2} sliders at either of its ends`);
  MURK.on = false;
  tables.frame(camera);
  ok(tables.u.murk.layer.y === 0, 'and off again the next frame');
  const bound = (n: Any): number => [...computeOf(n).matchAll(/var \w+ : texture_(?!storage)\w+<[^>]*>;/g)].length;
  ok(bound(tables.hazeLight) === 7 && bound(tables.hazeSum) === 1, "the haze's light reads the murk's two pictures and the patches' one beside its four, and the sum reads none of them");
  AIR.tables = null;
}

// ---------------------------------------------------------------- 8. the sliders
{
  registerAirDials();
  const set = skyDialSet();
  const group = set.groups.find((g) => g.title === 'The haze, all worlds')!;
  // Each slider's name, its start and its two ends, and the word the console and a kept page take it by.
  const want: [label: string, key: keyof typeof MURK_START, word: string, start: number, least: number, most: number][] = [
    ['Area haze', 'strength', 'murk', 0.5, 0, 2], ['Edge of an area', 'edgeM', 'murkEdgeM', 800, 100, 1500], ['How far torn', 'tornM', 'murkTornM', 400, 0, 800], ['How far it settles', 'settleKm', 'murkSettleKm', 1, 0, 3],
    ['Height of the layer', 'heightM', 'murkHeightM', 450, 100, 1000], ['Sight in the thickest', 'sightKm', 'murkSightKm', 2, 0.5, 20.5], ['Patches', 'patches', 'murkPatches', 0.5, 0, 1], ['Size of the patches', 'sizeKm', 'murkSizeKm', 1.5, 0.5, 4], ['Drift', 'drift', 'murkDrift', 1, 0, 3],
  ];
  const dials = want.map(([label]) => group.dials.find((d) => d.label === label) as Any);
  ok(group.dials.length === want.length + 3 && group.dials[0].key === 'air.all.farthestKm' && want.every(([, key, word, start, least, most], i) => dials[i]?.kind === 'number' && dials[i].key === `air.all.${word}` && dials[i].min === least && dials[i].max === most && MURK_START[key] === start && dials[i].get() === start && MURK[key] === start), `${want.length} sliders for the murk beside the farthest clear day's and the two of the rays, each at its start, between its ends and under the word the console takes`);
  ok(set.groups.every((g) => g.dials.every((d) => !/\bto start\b/.test(d.note))) && dials.every((d) => (noteWords(set, d).match(/Starts at/g) ?? []).length === 1), "no slider of the sky says its start in its own words: the menu's line says it, once");
  ok(dialText(dials[5]) === '2.0 km' && dialUnit(dials[5], 20.5) === 'km · no limit', "the sight's slider says its number once, and at its end that nothing holds it");
  const was = AIR_DIAL_STATE.version;
  const far = skyAirArgument({ all: Object.fromEntries(want.map(([, , word, , , most]) => [word, most + 1])) });
  ok(want.every(([, key, , , , most]) => MURK[key] === most) && far.length === want.length, `the console's words move the same ${want.length}, held to their ends with a word (${far.slice(0, 2).join('; ')} ...)`);
  for (const [i, [, , , , least]] of want.entries()) dials[i].set(least);
  ok(want.every(([, key, , , least]) => MURK[key] === least) && AIR_DIAL_STATE.version === was, 'as the sliders do; and no world\'s air is fitted again for them');
  skyAirArgument({ all: Object.fromEntries(want.map(([, , word, start]) => [word, start])) });
  ok(want.every(([, key]) => MURK[key] === MURK_START[key]), 'and put back');
}

// ---------------------------------------------------------------- 9. by night
{
  // As the haze's own numbers are stored: times 1,024 by day, more on a dark night; a half float's least whole step stands at 6.1e-5.
  const held = heldAt({ ...LAND, levels: new Float64Array([0, 0, 0, 0, 1]) }, 0, 0);
  const night = new HazeRun(SRC, { world: 'naboo', km: 40, up: FLOOR + 2, moon: [35, 20], look: [4, 90], murk: held }, [16, 9, 24]);
  const c = night.column(8, 4, clear);
  const kept = c.cells.flat().map((x) => x * 1024);
  ok(Math.min(...kept) > 6.1e-5 && Math.max(...kept) < 65000 && c.slices.flat().every(Number.isFinite), `the thickest murk by moonlight is stored as numbers of their own, each cell between ${Math.min(...kept).toExponential(1)} and ${Math.max(...kept).toExponential(1)}`);
}

console.log(`\nmurk: ${checks} checks passed`);
