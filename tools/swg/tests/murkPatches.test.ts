// What is laid over the map of the places' murk as the haze is drawn (`src/sky/air/murkNodes.ts`, `murkNoise.ts`), the game's own code under node:
//   1. the limit: a place with more than another still has more, none has more than leaves the sight asked for, thin murk is what it was, and
//      the slider's end holds nothing;
//   2. the patches' picture: it joins at its edges, has whole murk and whole gaps in it, and its smaller sizes are its means;
//   3. the wind: it may carry them round their picture for years, and a frame still moves them by a frame's wind; with none told they stand,
//      and a sky with no layer of cloud has its wind all the same;
//   4. a slider moved leaves them where they stand, and a world that comes has them where the wind alone has them;
//   5. the card's own lines and the numbers' twin say the same of all of it.
// Every check of a rule is shown to catch the fault it is for, the fault put in the source's own text. How the map itself is made is
// `murkMap.test.ts`', and what the haze's cells make of it `murk.test.ts`'.
//   node tools/swg/tests/murkPatches.test.ts
import assert from 'node:assert/strict';
import { withFault } from './atBase.ts';
import { CLEAR_AIR, FLOOR, country, makeMurk, murkKit, newMurk } from './murkCases.ts';
import { TslV } from './tslRun.ts';
import { F, KOSCHMIEDER } from '../../../src/sky/air/airParams.ts';
import { MURK_NO_LIMIT_KM, MURK_START, newDrawn, type Murk } from '../../../src/sky/air/murkApi.ts';
import * as NODES from '../../../src/sky/air/murkNodes.ts';
import { PATCH_M, patchesPicture } from '../../../src/sky/air/murkNoise.ts';
import { CLOUD_IN, CloudRun } from '../../../src/sky/clouds/cloudRun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const RULE = 'src/sky/air/murkNodes.ts';
let seed = 11;
const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const WIND = [123456.7, -98765.4];
const eyeAt = (x: number, z: number): number[] => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1];
/** A land with `extra` per km of air told of it everywhere, the ground at nought. */
const even = (extra: number): Murk => makeMurk(() => ({ surface: 0, extra: [extra, extra, extra, extra, extra] }));
const EIGHT = even(8);
/** `m` with the sliders at their starts but for what `over` says, nothing drawn of it yet. */
const withSliders = (m: Murk, over: Partial<Murk> = {}): Murk => ({ ...m, ...MURK_START, strength: 1, drawn: newDrawn(), ...over });
/** What lies at a place once a frame was written for it. */
const at = (N: typeof NODES, m: Murk, x: number, z: number, wind: readonly number[] | null = WIND, long = 64): { extra: number; surface: number } => {
  new N.MurkHeld(m).write(eyeAt(x, z), CLEAR_AIR, wind);
  const o = { extra: 0.5, surface: 0.5 };
  N.murkAt(m, x, z, o, long);
  return o;
};

// ---------------------------------------------------------------- 1. the limit
{
  const list = Array.from({ length: 60 }, (_, i) => (i * i) / 18);
  /** What is left of each of `list`, by the strength that makes a land of 8 a km that. */
  const left = (N: typeof NODES, sightKm: number): number[] => list.map((e) => at(N, withSliders(EIGHT, { patches: 0, sightKm, strength: e / 8 }), 0.5, 0.5).extra);
  const rises = (v: number[]): boolean => v.every((x, i) => i === 0 || x > v[i - 1]);
  const rows = [0.5, 2, 8].map((km) => ({ km, v: left(NODES, km) }));
  const sight = (extra: number): number => KOSCHMIEDER / (extra + KOSCHMIEDER / 50);
  ok(rows.every((q) => rises(q.v) && sight(q.v.at(-1)!) > q.km && sight(q.v.at(-1)!) < 1.02 * q.km), `whatever a place was told more than another it still has more, and the thickest there is leaves ${rows.map((q) => `${sight(q.v.at(-1)!).toFixed(2)} km of ${q.km} asked for`).join(', ')}, the clear air's own share in it`);
  ok(Math.abs(rows[1].v[1] / list[1] - 1) < 0.001, 'thin murk is what it was');
  const cut = await withFault<typeof NODES>(RULE, '(out.extra * d.most) / Math.sqrt(out.extra * out.extra + d.most * d.most)', 'Math.min(out.extra, d.most)');
  ok(!rises(left(cut, 2)), 'the check catches a limit that cuts: every thick place the same');
  const whole = left(NODES, MURK_NO_LIMIT_KM);
  ok(whole.every((x, i) => Math.abs(x - list[i]) <= 1e-6 * list[i]), "at the slider's end nothing is held: every place has what it was told");
  const thick = CLEAR_AIR.slice();
  thick[F.mieS] = KOSCHMIEDER;
  const m = withSliders(EIGHT, { sightKm: 5 });
  new NODES.MurkHeld(m).write(eyeAt(0, 0), thick, WIND);
  const o = { extra: 0.5, surface: 0.5 };
  NODES.murkAt(m, 0.5, 0.5, o);
  ok(o.extra === 0, 'and where the clear air itself already leaves less than the sight asked for, no murk is added');
}

// ---------------------------------------------------------------- 2. the picture
{
  const sizes = patchesPicture();
  const { n, data } = sizes[0];
  /** The steepest step from a point to the next inside the picture, and across its edges alone. */
  const steps = (q: number): [number, number] => {
    let all = 0;
    let edge = 0;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = data[(j * n + i) * 2 + q];
        const right = Math.abs(a - data[(j * n + ((i + 1) % n)) * 2 + q]);
        const down = Math.abs(a - data[(((j + 1) % n) * n + i) * 2 + q]);
        if (i === n - 1) edge = Math.max(edge, right);
        else all = Math.max(all, right);
        if (j === n - 1) edge = Math.max(edge, down);
        else all = Math.max(all, down);
      }
    return [all, edge];
  };
  const [gap, top] = [steps(0), steps(1)];
  let least = 1;
  let most = 0;
  let mean = 0;
  for (let k = 0; k < n * n; k++) {
    least = Math.min(least, data[k * 2]);
    most = Math.max(most, data[k * 2]);
    mean += data[k * 2] / (n * n);
  }
  ok(gap[1] <= gap[0] && top[1] <= top[0], `the picture joins at its edges: no step across them (${gap[1].toFixed(3)}, ${top[1].toFixed(3)}) is over the steepest inside it (${gap[0].toFixed(3)}, ${top[0].toFixed(3)})`);
  ok(least === 0 && most === 1 && mean > 0.3 && mean < 0.7, `with whole murk and whole gaps in it (${(mean * 100).toFixed(0)} parts of 100 of a gap in the mean)`);
  const small = sizes.at(-1)!;
  ok(sizes.length === 9 && small.n === 1 && Math.abs(small.data[0] - mean) < 1e-4, 'its smaller sizes go down to one point, the mean of it all');
}

// ---------------------------------------------------------------- 3. the wind
{
  const there = (wind: readonly number[], x: number, z: number, over: Partial<Murk> = {}): [number, number] => {
    const o = at(NODES, withSliders(EIGHT, over), x, z, wind);
    return [o.extra, o.surface / 30];
  };
  const apart = (a: readonly number[], b: readonly number[]): number => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
  let round = 0;
  let moved = 0;
  let unlike = 0;
  for (let i = 0; i < 100; i++) {
    const [x, z] = [(rnd() - 0.5) * 16000, (rnd() - 0.5) * 16000];
    const [w, v] = [rnd() * 65536, rnd() * 65536];
    const here = there([w, v], x, z);
    // (65,536 m is the length the clouds' own noise comes round at: eight pictures.)
    for (const q of [there([w + 65536, v], x, z), there([w, v - 65536], x, z), there([w, v], x + PATCH_M, z), there([w, v], x, z - PATCH_M)]) round = Math.max(round, apart(q, here));
    moved = Math.max(moved, apart(there([w + 700, v - 400], x + 700, z - 400), here));
    unlike = Math.max(unlike, apart(there([w + 700, v - 400], x, z), here));
  }
  ok(round < 1e-6 && moved < 1e-6 && unlike > 0.3, `at 100 places the patches are the same a whole picture on and 65,536 m of wind on, and go with the wind by as much as it goes (within ${Math.max(round, moved).toExponential(0)})`);
  ok(apart(there([700, 0], 0, 0, { drift: 0 }), there([0, 0], 0, 0)) < 1e-9 && apart(there([700, 0], 0, 0, { drift: 3 }), there([2100, 0], 0, 0)) < 1e-9, 'at a drift of nought they stand, and at 3 they go three times as fast');
  // A wind of three years at 12 m/s: what is handed to the card is between nought and one, and moves by a frame's wind.
  const far = 12 * 86400 * 365 * 3;
  const held = new NODES.MurkHeld(withSliders(newMurk()));
  let worst = 0;
  let out = 0;
  for (let i = 0, last = 0; i < 400; i++) {
    held.write(eyeAt(4000, -9000), CLEAR_AIR, [far + i / 12, far / 3]);
    if (held.over.x < 0 || held.over.x >= 1 || held.over.y < 0 || held.over.y >= 1) out++;
    if (i > 0) worst = Math.max(worst, Math.abs((((last - held.over.x) % 1) + 1) % 1 - 1 / 12 / PATCH_M));
    last = held.over.x;
  }
  ok(out === 0 && worst < 1e-9, `after three years of a wind of 12 m a second a frame still carries them by a frame's wind (within ${(worst * PATCH_M).toExponential(0)} m)`);
  const quiet = withSliders(newMurk());
  const h = new NODES.MurkHeld(quiet);
  h.write(eyeAt(40, -90), CLEAR_AIR, [5000, 6000]);
  const stood = h.over.toArray().join();
  h.write(eyeAt(40, -90), CLEAR_AIR, null);
  ok(h.over.toArray().join() === stood && quiet.drawn.goneX === 5000, 'and with no word of the wind they stay where it left them');
  // A stack with no layer in it: the drift the patches are carried by goes on with the wind aloft.
  const run = new CloudRun() as Any;
  run.attached = true;
  run.layers = [];
  const tau = CLOUD_IN.tau;
  const gone = [0, 3600].map((s) => {
    CLOUD_IN.tau = 1.8e9 + s;
    run.frame();
    return run.fullDrift[0] as number;
  });
  CLOUD_IN.tau = tau;
  ok(Math.abs(gone[1] - gone[0]) > 1000 && gone.every(Number.isFinite), `a sky with no layer of cloud has its wind all the same: ${(Math.abs(gone[1] - gone[0]) / 1000).toFixed(1)} km of it in an hour`);
}

// ---------------------------------------------------------------- 4. a slider moved
{
  // The wind as far as it has gone in play: 10,300 km.
  const long = [8.1e6, -6.4e6];
  const slid = (N: typeof NODES): { size: number; drift: number; back: number; on: number; seen: number; fresh: boolean } => {
    const m = withSliders(EIGHT);
    const card = new N.MurkHeld(m);
    const here = [4000.25, -9000.75];
    const frame = (wind: readonly number[]): void => card.write(eyeAt(here[0], here[1]), CLEAR_AIR, wind);
    /** How far the camera's place on the picture is from `was`, in metres of the patches as they stand. */
    const off = (was: readonly number[]): number => Math.max(...[card.over.x - was[0], card.over.y - was[1]].map((d) => Math.abs(d - Math.round(d)) / m.drawn.each));
    const has = (): number => {
      const o = { extra: 0.5, surface: 0.5 };
      N.murkAt(m, here[0], here[1], o, 1);
      return o.extra;
    };
    const out = { size: 0, drift: 0, back: 0, on: 0, seen: 0, fresh: false };
    frame(long);
    const start = [card.over.x, card.over.y];
    const [first, lay] = [has(), [m.drawn.goneX, m.drawn.goneZ]];
    for (const km of [1.6, 1.7, 2.4, 4, 0.5, 1.4, MURK_START.sizeKm]) {
      m.sizeKm = km;
      frame(long);
      out.size = Math.max(out.size, off(start));
      out.seen = Math.max(out.seen, Math.abs(has() - first));
    }
    out.back = Math.max(Math.abs(m.drawn.goneX - lay[0]), Math.abs(m.drawn.goneZ - lay[1]));
    for (const drift of [1.1, 3, 0, 2]) {
      m.drift = drift;
      frame(long);
      out.drift = Math.max(out.drift, off(start));
    }
    const [x, z] = [m.drawn.goneX, m.drawn.goneZ];
    frame([long[0] + 30, long[1] - 10]);
    out.on = Math.max(Math.abs(m.drawn.goneX - x - 60), Math.abs(m.drawn.goneZ - z + 20));
    // Another world (`MurkMaker.stop`).
    m.drawn.went = Number.NaN;
    frame(long);
    out.fresh = m.drawn.goneX === 2 * long[0] && m.drawn.goneZ === 2 * long[1];
    return out;
  };
  const kept = slid(NODES);
  ok(kept.size < 0.01 && kept.seen < 1e-5 && kept.back < 0.01, `the size moved from end to end: the patches grow and shrink about the camera's own place (within ${(kept.size * 1000).toFixed(1)} mm), and moved back they are where they were`);
  ok(kept.drift < 0.01 && kept.on < 1e-6, 'the drift moved: they stay where they stand, and go on from there as fast as it says');
  ok(kept.fresh, 'and a world that comes has them where the wind alone has them');
  const [thrown, flung] = [await withFault<typeof NODES>(RULE, '!first && each !== d.each', 'false'), await withFault<typeof NODES>(RULE, '!first && by !== d.went', 'false')].map(slid);
  ok(thrown.size > 100 && flung.drift > 100, `the check catches a slider that throws them elsewhere (by up to ${thrown.size.toFixed(0)} and ${flung.drift.toFixed(0)} m)`);
}

// ---------------------------------------------------------------- 5. the card's lines and the numbers' twin
{
  const LAND = makeMurk(country);
  const EYE = [-700, FLOOR + 90, 420];
  /** The most the two are apart over 400 stretches of the made-up country, by the thickest there is: the card's lines out of `N`, the twin the game's own. */
  const apart = (N: typeof NODES, over: Partial<Murk>, single: boolean): number => {
    seed = 5;
    const m = withSliders(LAND, over);
    const held = new N.MurkHeld(m);
    held.write(eyeAt(EYE[0], EYE[2]), CLEAR_AIR, WIND);
    const card = N.murkOnCard(held, murkKit(single));
    const f = (x: number): TslV => new TslV([x], single);
    const H = m.heightM;
    let most = 0;
    for (let i = 0; i < 400; i++) {
      const up = i % 5 === 0 ? 0 : (rnd() - 0.5) * 0.6;
      const round = rnd() * 2 * Math.PI;
      const flat = Math.sqrt(1 - up * up);
      const way = [flat * Math.cos(round), up, flat * Math.sin(round)];
      const off = rnd() ** 2 * 6000;
      const long = i % 7 === 0 ? 300 + rnd() * 900 : 5 + rnd() * 200;
      const height = EYE[1] + up * off;
      const here = { extra: 0.5, surface: 0.5 };
      NODES.murkAt(m, EYE[0] + way[0] * off, EYE[2] + way[2] * off, here, long);
      const z = height - here.surface;
      const q = card.stretch(new TslV(way, single), f(off), f(height), f(long));
      most = Math.max(most, Math.abs((q.thick as TslV).n[0] - here.extra * NODES.murkMean(z - (up * long) / 2, z + (up * long) / 2, H)) / 8);
      if (Math.abs(up * long) < 20) most = Math.max(most, Math.abs((q.above as TslV).n[0] - (here.extra * (H / 3 - Math.max(0, NODES.murkUnder(z, H)))) / 1000) / 3);
    }
    return most;
  };
  const SETS: Partial<Murk>[] = [{}, { patches: 1, sizeKm: 0.5, drift: 3 }, { sightKm: MURK_NO_LIMIT_KM, sizeKm: 4 }, { patches: 0, sightKm: 0.5 }];
  const [d, s] = [false, true].map((single) => Math.max(...SETS.map((o) => apart(NODES, o, single))));
  ok(d < 2e-3 && s < 2e-3, `at ${SETS.length} settings of the sliders over 400 stretches of the made-up country the card's own lines and the numbers' twin are within ${d.toExponential(0)} of the thickest of each other in doubles and ${s.toExponential(0)} in single floats, the top raised and lowered alike`);
  for (const [what, from, to] of [
    ["patches read at another place than the twin's", 'const atPatch = over.xy.add(vec2(way.x, way.z).mul(off).mul(over.z))', 'const atPatch = over.xy.add(vec2(way.x, way.z).mul(off))'],
    ['a top that does not rise and sink with them', 'high.y.add(layer.w.mul(patch.y))', 'high.y'],
    ['a long stretch read as fine as a short one', 'log(max(long.mul(over.z).mul(PATCH_POINTS / STRETCH_POINTS), 1)).mul(Math.LOG2E)', 'float(0)'],
  ] as const) ok(apart(await withFault<typeof NODES>(RULE, from, to), {}, false) > 0.01, `the check catches ${what}`);
}

console.log(`\nmurkPatches: ${checks} checks passed`);
