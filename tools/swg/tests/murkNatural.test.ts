// The haze of a world's places laid as haze (`src/sky/air/murkNatural.ts`, a trial on this branch): its map, its rule and its record. The
// steps one sees in it from the air are `murkNaturalViews.test.ts`', and that a frame of it makes nothing is `murkAlloc.test.ts`'.
//   1. the edge: wide, with no corner left in it, and torn: a straight side of SWG's wanders by over 150 m and stands where it stood;
//   2. the land outside: a lone square of its coarse map is gone, and the playable land keeps its own;
//   3. the limit: a place with more than another still has more, none has more than the limit, and none at all asks for the way it was;
//   4. the banks: their picture joins at its edges, the wind may carry them round it for years, and a slider moved leaves them where they stand;
//   5. the card's own lines and the numbers' twin say the same;
//   6. settled: level land keeps its haze within 10 parts of 100, and a hill's side is climbed no longer;
//   7. what it was: with every part left out, with the way it was asked for, and with it off, the map and the haze are the last code's own to the bit;
//   8. the programs: no way, no part and no number builds one;
//   9. the maker's two maps: the one asked for first, the other after it, and the picture changes when its map is there and not before.
// Every check of a rule is shown to catch the fault it is for.
//   node tools/swg/tests/murkNatural.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { stoodAt, withFault, atBase } from './atBase.ts';
import { HazeRun, type InTheWay, type Look } from './hazeShadeCases.ts';
import { FLOOR, country, landMap, makeMurk, murkKit } from './murkCases.ts';
import { numbersHash } from './smallFixes1Cases.ts';
import { TslV } from './tslRun.ts';
import { computeOf } from './wgslBuild.ts';
import { AIR } from '../../../src/sky/air/airApi.ts';
import { F, KOSCHMIEDER, newAirRecord, worldRecord } from '../../../src/sky/air/airParams.ts';
import { makeAirTables } from '../../../src/sky/air/airTables.ts';
import { MURK, MURK_LEVELS, MURK_METRES, MURK_POINTS, type Murk } from '../../../src/sky/air/murkApi.ts';
import { AreaMap, MurkMaker, murkTable, softMurk, type MurkAsk, type MurkReply } from '../../../src/sky/air/murkMap.ts';
import { HAZE_BEFORE, HAZE_NATURAL, HAZE_OFF, NATURAL, NATURAL_NO_LIMIT_KM, NATURAL_PARTS, NATURAL_RANGE, NATURAL_START, type Natural } from '../../../src/sky/air/murkNatural.ts';
import * as CARD from '../../../src/sky/air/murkNaturalCard.ts';
import * as GROWN from '../../../src/sky/air/murkNaturalMap.ts';
import { MurkHeld, murkAt, murkHeight, murkMean, murkOnCard, murkUnder } from '../../../src/sky/air/murkNodes.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
/** The branch as it stood before the trial. */
const BEFORE = '51e0a8e2';
const N = MURK_POINTS;
const MID = (N - 1) / 2;
const from = THREE.DataUtils.fromHalfFloat;
let seed = 11;
const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const trial = (over: Partial<Natural> = {}): Natural => ({ ...NATURAL, way: HAZE_NATURAL, laid: true, ...over });
const NO_PARTS = Object.fromEntries(NATURAL_PARTS.map((p) => [p, false])) as Partial<Natural>;
const S = NATURAL_START;

{
  const want: Record<keyof typeof NATURAL_START, [number, number, number]> = { edgeM: [800, 100, 1500], tornM: [400, 0, 800], settleM: [1000, 0, 3000], heightM: [450, 100, 1000], sightKm: [2, 0.5, NATURAL_NO_LIMIT_KM], patches: [0.5, 0, 1], sizeKm: [1.5, 0.5, 4], drift: [1, 0, 3] };
  ok(NATURAL.way === HAZE_NATURAL && Object.entries(want).every(([k, [start, least, most]]) => NATURAL[k as keyof typeof want] === start && NATURAL_RANGE[k as keyof typeof want].join() === [least, most].join()) && NATURAL_PARTS.every((p) => NATURAL[p]), 'it starts as the trial, every part on, each number at its design\'s start and between its ends');
}

// ---------------------------------------------------------------- 1. the edge
/** A box of 4 km in the middle of level land, thick in it and nothing outside; the map's own frame. */
const BOX = 31;
const box = (over: Partial<MurkAsk> = {}): MurkAsk => {
  const ids = new Uint16Array(N * N);
  for (let j = -BOX; j <= BOX; j++) ids.fill(1, (MID + j) * N + MID - BOX, (MID + j) * N + MID + BOX + 1);
  const murk = new Float64Array(2 * MURK_LEVELS);
  for (let l = 0; l < MURK_LEVELS; l++) murk[MURK_LEVELS + l] = 8 * (l + 1);
  return { id: 1, ids, surface: new Float32Array(N * N), murk, metres: MURK_METRES, edgeM: 200, ...over };
};
const grownOf = (n: Natural): MurkAsk['grown'] => ({ land: 256, twice: n.edge, tornM: n.torn ? n.tornM : 0, settleM: n.settled ? n.settleM : 0, outside: n.outside });
const mapOf = (n: Natural, G: typeof GROWN = GROWN): MurkReply => G.workMurk(box({ edgeM: n.edge ? n.edgeM : 200, grown: grownOf(n) }));
/** Where the box's four sides are crossed at half its thickness, metres off where they stood, every point but the last ten by each corner. */
const sides = (r: MurkReply, level = 0): number[][] => {
  const at = (i: number, j: number): number => from(r.low[(j * N + i) * 4 + level]);
  const most = 8 * (level + 1);
  return ([(q, k) => at(MID + k, MID + q), (q, k) => at(MID - k, MID + q), (q, k) => at(MID + q, MID + k), (q, k) => at(MID + q, MID - k)] as ((q: number, k: number) => number)[]).map((f) => {
    const out: number[] = [];
    for (let q = -BOX + 10; q <= BOX - 10; q++) {
      for (let k = BOX - 14; k < BOX + 18; k++) {
        const [a, b] = [f(q, k), f(q, k + 1)];
        if (a < most / 2 || b >= most / 2) continue;
        out.push((k + (a - most / 2) / (a - b) - BOX - 0.5) * MURK_METRES);
        break;
      }
    }
    return out;
  });
};
{
  const span = (v: number[]): number => Math.max(...v) - Math.min(...v);
  const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
  const was = sides(softMurk(box()));
  const now = sides(mapOf(trial()));
  const wander = now.map(span);
  ok(was.every((v) => v.length === 43 && span(v) < 1) && now.every((v) => v.length === 43) && Math.min(...wander) > 150, `each side of a box 4 km across, a straight line as it was, wanders by ${wander.map((x) => x.toFixed(0)).join(', ')} m`);
  ok(now.every((v) => Math.abs(mean(v)) < 200), `and stands where it stood: ${now.map((v) => mean(v).toFixed(0)).join(', ')} m off in the mean`);
  ok(Math.max(...sides(mapOf(trial({ torn: false }))).map(span)) < 5, 'the check tells a side that is not torn');
  // How far the edge reaches: from nine tenths of the haze to one, across a side that is not torn.
  const reach = (n: Natural): number => {
    const r = mapOf(n);
    const at = (k: number): number => from(r.low[(MID * N + MID + k) * 4]) / 8;
    const cross = (v: number): number => {
      let k = 0;
      while (at(k + 1) > v) k++;
      return k + (at(k) - v) / (at(k) - at(k + 1));
    };
    return (cross(0.1) - cross(0.9)) * MURK_METRES;
  };
  const [wide, once] = [reach(trial({ torn: false })), reach(trial({ torn: false, edge: false }))];
  ok(wide > 700 && wide < 900 && once < 200, `the edge passes from nine tenths to one over ${wide.toFixed(0)} m, and over ${once.toFixed(0)} as it was`);
  // A corner: how far the line of an eighth of the haze lies from where a round corner of the edge's own width would leave it, by the bend of that line.
  const corner = (twice: boolean): number => {
    const r = GROWN.workMurk(box({ edgeM: S.edgeM, grown: { land: 256, twice, tornM: 0, settleM: 0, outside: false } }));
    const at = (i: number, j: number): number => from(r.low[((MID + j) * N + MID + i) * 4]);
    // The steepest bend from one point to the next along the box's own diagonal, against the thickness.
    let most = 0;
    for (let k = BOX - 12; k < BOX + 14; k++) most = Math.max(most, Math.abs(at(k, k) * 2 - at(k - 1, k - 1) - at(k + 1, k + 1)) / 8);
    return most;
  };
  ok(corner(true) < 0.6 * corner(false), `averaged twice no corner of the square it is averaged over is left: the sharpest bend at the box's corner is ${(corner(true) / corner(false)).toFixed(2)} of what once leaves`);
  // Every level alike: worse weather is nowhere clearer.
  const r = mapOf(trial());
  let clearer = 0;
  for (let k = 0; k < N * N * 4; k += 4) for (let l = 0; l < 4; l++) if ((l < 3 ? from(r.low[k + l + 1]) : from(r.high[k])) < from(r.low[k + l])) clearer++;
  ok(clearer === 0, 'and no point is clearer at any level of the weather than at the one before');
}
{
  const land = await landMap('naboo');
  if (!land) console.log("--   no converted Naboo here: its swamp's straight side is not looked at");
  else {
    // The great swamp's northern border runs straight for 6 km along one row of the map.
    const { map, table } = land;
    const side = (grown: boolean): { wander: number; kept: number; many: number } => {
      const n = trial();
      const r = GROWN.workMurk({ id: 1, ids: map.ids, surface: map.surface, murk: table, metres: map.metres, edgeM: grown ? n.edgeM : 200, ...(grown ? { grown: { ...grownOf(n)!, land: map.land } } : {}) });
      const at = (i: number, j: number): number => from(r.low[(j * N + i) * 4]);
      const inside = (i: number, j: number): number => table[map.ids[j * N + i] * MURK_LEVELS];
      const got: number[] = [];
      for (let i = 425; i <= 495; i += 1) {
        const most = inside(i, 280);
        assert.ok(most > 1 && inside(i, 274) < most / 2, 'the border stands where it is looked for');
        for (let j = 268; j < 290; j++) {
          const [a, b] = [at(i, j), at(i, j + 1)];
          if (a >= most / 2 || b < most / 2) continue;
          got.push((j + (most / 2 - a) / (b - a)) * map.metres);
          break;
        }
      }
      return { wander: Math.max(...got) - Math.min(...got), kept: got.reduce((a, b) => a + b, 0) / got.length, many: got.length };
    };
    const [was, now] = [side(false), side(true)];
    ok(was.wander < 5 && was.many === 71 && now.many === 71 && now.wander > 150 && Math.abs(now.kept - was.kept) < 200, `Naboo's great swamp: 4.5 km of its straight northern side (${was.wander.toFixed(0)} m of play as it was) wander by ${now.wander.toFixed(0)} m, ${Math.abs(now.kept - was.kept).toFixed(0)} m off where it stood in the mean`);
  }
}

// ---------------------------------------------------------------- 2. the land outside
{
  const lone = (outside: boolean): { spot: number; most: number; inland: number } => {
    const ids = new Uint16Array(N * N);
    const put = (i0: number, j0: number, wide: number): void => {
      for (let j = j0; j < j0 + wide; j++) ids.fill(1, j * N + i0, j * N + i0 + wide);
    };
    // A square of the coarse map, 256 m, far out over the sea; and a place 2 km across in the playable land.
    put(700, 700, 4);
    put(MID, MID, 32);
    const r = GROWN.workMurk(box({ ids, edgeM: S.edgeM, grown: { land: 256, twice: true, tornM: 0, settleM: 0, outside } }));
    let most = 0;
    for (let j = 690; j < 715; j++) for (let i = 690; i < 715; i++) most = Math.max(most, from(r.low[(j * N + i) * 4]));
    return { spot: from(r.low[(701 * N + 701) * 4]), most, inland: from(r.low[((MID + 16) * N + MID + 16) * 4]) };
  };
  const [even, plain] = [lone(true), lone(false)];
  ok(even.most < 0.4 * plain.most && even.inland === plain.inland && even.inland > 7, `a lone square of the coarse map out at sea is left at ${even.most.toFixed(2)} a km of the 8 it was told (${plain.most.toFixed(2)} with that part off), and a place of the playable land is as it was`);
}

// ---------------------------------------------------------------- 3. the limit
const EYE = [-700, FLOOR + 90, 420] as const;
const clearAir = newAirRecord();
clearAir.fill(0);
clearAir[F.rayG] = KOSCHMIEDER / 50;
const WIND = [123456.7, -98765.4];
/** What the haze is handed for an eye at a place, the trial's numbers in it. */
const heldFor = (m: Murk, wind: readonly number[] | null = WIND, x: number = EYE[0], z: number = EYE[2]): MurkHeld => {
  const h = new MurkHeld(m);
  h.write([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1], clearAir, wind);
  return h;
};
{
  const at = (C: typeof CARD, n: Natural, extra: number): number => {
    const o = { extra, surface: 0.5 };
    C.naturalAt(n, 0.5, 0.5, 64, o);
    return o.extra;
  };
  const told = (over: Partial<Natural>): Natural => {
    const n = trial({ patchy: false, ...over });
    heldFor({ ...makeEmpty(), natural: n });
    return n;
  };
  const list = Array.from({ length: 400 }, (_, i) => (i * i) / 800);
  const order = (C: typeof CARD, km: number): { rises: boolean; most: number; thin: number } => {
    const v = list.map((e) => at(C, told({ sightKm: km }), e));
    return { rises: v.every((x, i) => i === 0 || x > v[i - 1]), most: v.at(-1)!, thin: v[8] / list[8] };
  };
  const rows = [0.5, 2, 8].map((km) => ({ km, ...order(CARD, km) }));
  ok(rows.every((q) => q.rises && Math.abs(q.most + KOSCHMIEDER / 50 - KOSCHMIEDER / q.km) / (KOSCHMIEDER / q.km) < 0.02 && q.most + KOSCHMIEDER / 50 < KOSCHMIEDER / q.km), `whatever a place had more than another it still has more, and the thickest there is leaves ${rows.map((q) => `${(KOSCHMIEDER / (q.most + KOSCHMIEDER / 50)).toFixed(2)} km of ${q.km} asked for`).join(', ')} with the clear air's own share in it`);
  ok(rows[1].thin > 0.995, 'the thin haze is what it was');
  const cut = await withFault<typeof CARD>('src/sky/air/murkNaturalCard.ts', '(out.extra * n.most) / Math.sqrt(out.extra * out.extra + n.most * n.most)', 'Math.min(out.extra, n.most)');
  ok(!order(cut, 2).rises, 'the check catches a limit that cuts: every thick place the same');
  const none = told({ sightKm: NATURAL_NO_LIMIT_KM });
  const off = told({ limited: false });
  const less = told({ sightKm: 60 });
  ok(at(CARD, none, 7.3) === 7.3 && at(CARD, off, 7.3) === 7.3 && at(CARD, { ...told({}), most: 0 }, 7.3) === 0 && at(CARD, less, 7.3) === 7.3, 'no limit, or that part left out, leaves the haze as it was; and a limit the clear air has used up already leaves none');
}
function makeEmpty(): Murk {
  return { on: true, underWater: false, strength: 1, edgeM: 200, heightM: 300, levels: new Float64Array([1, 0, 0, 0, 0]), midX: 0, midZ: 0, metres: MURK_METRES, low: new Uint16Array(4), high: new Uint16Array(4), version: 1 };
}

// ---------------------------------------------------------------- 4. the banks
{
  const sizes = GROWN.banksPicture();
  const { n, data } = sizes[0];
  /** The steepest step from a point to the next in the whole picture, and across its own edges alone. */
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
  ok(least === 0 && most === 1 && mean > 0.3 && mean < 0.7, `with whole haze and whole gaps in it (${(mean * 100).toFixed(0)} parts of 100 of a gap in the mean)`);
  const small = sizes.at(-1)!;
  ok(sizes.length === 9 && small.n === 1 && Math.abs(small.data[0] - mean) < 1e-4, 'its smaller sizes go down to one point, the mean of it all');

  // The wind may go on for ever: the banks the same a whole picture on, and at the length the clouds' own noise comes round (65,536 m, eight pictures).
  const at = (wind: readonly number[], x: number, z: number, over: Partial<Natural> = {}): [number, number] => {
    const t = trial(over);
    heldFor({ ...makeEmpty(), natural: t }, wind);
    const o = { extra: 8, surface: 0.5 };
    CARD.naturalAt(t, x, z, 64, o);
    return [o.extra, o.surface];
  };
  let round = 0;
  let moved = 0;
  for (let i = 0; i < 200; i++) {
    const [x, z] = [(rnd() - 0.5) * 16000, (rnd() - 0.5) * 16000];
    const [w, v] = [rnd() * 65536, rnd() * 65536];
    const here = at([w, v], x, z);
    for (const there of [at([w + 65536, v], x, z), at([w, v - 65536], x, z), at([w, v], x + GROWN.BANK_M, z), at([w, v], x, z - GROWN.BANK_M)]) round = Math.max(round, Math.abs(there[0] - here[0]), Math.abs(there[1] - here[1]) / 30);
    // Carried by the wind: what stood here stands as much further.
    const on = at([w + 700, v - 400], x + 700, z - 400);
    moved = Math.max(moved, Math.abs(on[0] - here[0]), Math.abs(on[1] - here[1]) / 30);
  }
  ok(round < 1e-6 && moved < 1e-6, `at 200 places the banks are the same a whole picture on and 65,536 m of wind on, and go with the wind by as much as it goes (within ${Math.max(round, moved).toExponential(0)})`);
  // A wind of three years at 12 m/s: a frame moves the card's own place on the picture by what a frame's wind is, whole numbers falling out of it.
  const far = 12 * 86400 * 365 * 3;
  const t = trial();
  const held = new MurkHeld({ ...makeEmpty(), natural: t });
  const slide = held.natural.slide;
  let worst = 0;
  let out = 0;
  for (let i = 0, last = 0; i < 400; i++) {
    held.write([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 4000, 0, -9000, 1], clearAir, [far + i / 12, far / 3]);
    if (slide.x < 0 || slide.x >= 1 || slide.y < 0 || slide.y >= 1) out++;
    if (i > 0) worst = Math.max(worst, Math.abs((((last - slide.x) % 1) + 1) % 1 - 1 / 12 / GROWN.BANK_M));
    last = slide.x;
  }
  ok(out === 0 && worst < 1e-9, `after three years of a wind of 12 m a second a frame still carries them by a frame's wind (within ${(worst * GROWN.BANK_M).toExponential(0)} m)`);
  ok(at([700, 0], 0, 0, { drift: 0 }).join() === at([0, 0], 0, 0).join() && at([700, 0], 0, 0, { drifts: false }).join() === at([0, 0], 0, 0).join() && at([700, 0], 0, 0, { drift: 3 }).join() === at([2100, 0], 0, 0).join(), 'at a drift of nought or with that part left out they stand, and at 3 they go three times as fast');
  // Where no clouds tell of a wind they stay where the last one put them.
  const quiet = trial();
  const h = new MurkHeld({ ...makeEmpty(), natural: quiet });
  const eye = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 40, 0, -90, 1];
  h.write(eye, clearAir, [5000, 6000]);
  const stood = h.natural.slide.toArray().join();
  h.write(eye, clearAir, null);
  ok(h.natural.slide.toArray().join() === stood && quiet.goneX === 5000, 'and with no word of the wind they stay where it left them');

  // A slider moved, with the wind as far as it has gone in play (10,300 km): what lies at the camera's own place stays there, and goes on from there.
  const long = [8.1e6, -6.4e6];
  const slid = (C: typeof CARD): { size: number; drift: number; back: number; on: number; seen: number } => {
    const n = trial();
    const card = new C.NaturalHeld();
    const here = [4000.25, -9000.75];
    const frame = (wind: readonly number[]): void => card.write(n, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, here[0], 0, here[1], 1], clearAir, wind);
    /** How far the camera's place on the picture is from `was`, in metres of the banks as they stand. */
    const off = (was: readonly number[]): number => Math.max(...[card.slide.x - was[0], card.slide.y - was[1]].map((d) => Math.abs(d - Math.round(d)) / n.each));
    const gap = (): number => {
      const o = { extra: 1, surface: 0.5 };
      C.naturalAt(n, here[0], here[1], 1, o);
      return o.extra;
    };
    const out = { size: 0, drift: 0, back: 0, on: 0, seen: 0 };
    frame(long);
    const start = [card.slide.x, card.slide.y];
    const [first, lay] = [gap(), [n.goneX, n.goneZ]];
    for (const km of [1.6, 1.7, 2.4, 4, 0.5, 1.4, S.sizeKm]) {
      n.sizeKm = km;
      frame(long);
      out.size = Math.max(out.size, off(start));
      out.seen = Math.max(out.seen, Math.abs(gap() - first));
    }
    out.back = Math.max(Math.abs(n.goneX - lay[0]), Math.abs(n.goneZ - lay[1]));
    for (const [drift, drifts] of [[1.1, true], [3, true], [3, false], [3, true], [0, true], [2, true]] as const) {
      Object.assign(n, { drift, drifts });
      frame(long);
      out.drift = Math.max(out.drift, off(start));
    }
    const [x, z] = [n.goneX, n.goneZ];
    frame([long[0] + 30, long[1] - 10]);
    out.on = Math.max(Math.abs(n.goneX - x - 60), Math.abs(n.goneZ - z + 20));
    // Another world: they lie where the wind has them again.
    n.went = Number.NaN;
    frame(long);
    assert.ok(n.goneX === 2 * long[0] && n.goneZ === 2 * long[1], 'a world that comes has its banks where the wind alone has them');
    return out;
  };
  const kept = slid(CARD);
  ok(kept.size < 0.01 && kept.seen < 1e-5 && kept.back < 0.01, `the size moved from end to end: the banks grow and shrink about the camera's own place (within ${(kept.size * 1000).toFixed(1)} mm), and moved back they are where they were`);
  ok(kept.drift < 0.01 && kept.on < 1e-6, 'the drift moved, put off and on: they stay where they stand, and go on from there as fast as it says');
  const [thrown, flung] = [await withFault<typeof CARD>('src/sky/air/murkNaturalCard.ts', '!first && each !== n.each', 'false'), await withFault<typeof CARD>('src/sky/air/murkNaturalCard.ts', '!first && by !== n.went', 'false')].map(slid);
  ok(thrown.size > 100 && flung.drift > 100, `the check catches a slider that throws them elsewhere (by up to ${thrown.size.toFixed(0)} and ${flung.drift.toFixed(0)} m)`);
}

// ---------------------------------------------------------------- 5. the card's lines and the numbers' twin
const LAND = makeMurk(country);
{
  const apart = (C: typeof CARD, n: Natural, single: boolean): number => {
    seed = 5;
    const m: Murk = { ...LAND, natural: n };
    const held = heldFor(m);
    const K = murkKit(single);
    // (The rule's own lines out of `C`, over what the map says as `murkOnCard` has it.)
    const rule = C.naturalOnCard(held.natural, K);
    const whole = murkOnCard(held, K);
    const f = (x: number): TslV => new TslV([x], single);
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
      murkAt(m, EYE[0] + way[0] * off, EYE[2] + way[2] * off, here, long);
      // The whole stretch, and the two numbers by themselves.
      const H = murkHeight(m);
      const z = height - here.surface;
      if (C === CARD) {
        const q = whole.stretch(new TslV(way, single), f(off), f(height), f(long));
        most = Math.max(most, Math.abs((q.thick as TslV).n[0] - here.extra * murkMean(z - (up * long) / 2, z + (up * long) / 2, H)) / 8);
        if (Math.abs(up * long) < 20) most = Math.max(most, Math.abs((q.above as TslV).n[0] - (here.extra * (H / 3 - Math.max(0, murkUnder(z, H)))) / 1000) / 3);
      } else {
        const bare = { extra: 0.5, surface: 0.5 };
        murkAt({ ...m, natural: null }, EYE[0] + way[0] * off, EYE[2] + way[2] * off, bare, long);
        const [a, b] = [f(bare.extra), f(bare.surface)];
        rule(new TslV(way, single), f(off), f(long), a, b);
        most = Math.max(most, Math.abs(a.n[0] - here.extra) / 8, Math.abs(b.n[0] - here.surface) / 30);
      }
    }
    return most;
  };
  const sets: [string, Partial<Natural>][] = [['as it starts', {}], ['the banks at their strongest and smallest', { patches: 1, sizeKm: 0.5, drift: 3 }], ['no limit', { sightKm: NATURAL_NO_LIMIT_KM, sizeKm: 4 }], ['the limit alone', { patchy: false, sightKm: 0.5 }]];
  const [d, s] = [false, true].map((single) => Math.max(...sets.map(([, o]) => apart(CARD, trial(o), single))));
  ok(d < 2e-3 && s < 2e-3, `${sets.length} settings of it over 400 stretches of the made-up country: the card's own lines and the numbers' twin are within ${d.toExponential(0)} of the thickest of each other in doubles and ${s.toExponential(0)} in single floats, the top raised and lowered alike`);
  const bad = await withFault<typeof CARD>('src/sky/air/murkNaturalCard.ts', 'vec2(way.x, way.z).mul(off).mul(tells.z)', 'vec2(way.x, way.z).mul(off)');
  ok(apart(bad, trial(), false) > 0.05, 'the check catches banks read at another place than the twin\'s');
}

// ---------------------------------------------------------------- 6. settled
{
  // A swamp's floor, level for 900 m about its middle, hills round it; and a hill's foot.
  const surface = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) surface[j * N + i] = country((i - MID) * MURK_METRES, (j - MID) * MURK_METRES).surface;
  const made = (n: Natural): MurkReply => GROWN.workMurk(box({ surface, edgeM: n.edgeM, grown: grownOf(n) }));
  const now = made(trial());
  /** The haze that lies over the ground at a place, against what lay there. */
  const left = (r: MurkReply, land: ArrayLike<number>, k: number): number => {
    const H = S.heightM;
    return (H / 3 - murkUnder(land[k] - from(r.high[k * 4 + 1]), H)) / (H / 3);
  };
  const here = (x: number, z: number): number => (MID + Math.round(z / MURK_METRES)) * N + MID + Math.round(x / MURK_METRES);
  const floor = [[0, 0], [300, 0], [-250, 200], [0, -400]].map(([x, z]) => left(now, surface, here(x, z)));
  ok(floor.every((q) => q > 0.9 && q < 1.1), `the made-up swamp's level floor keeps ${floor.map((q) => (q * 100).toFixed(0)).join(', ')} parts of 100 of its haze`);
  const crest = left(now, surface, here(-1800, 0));
  ok(crest < 0.55 && Math.abs(left(made(trial({ settled: false })), surface, here(-1800, 0)) - 1) < 0.01, `and the ridge beside it, 330 m tall, has ${(crest * 100).toFixed(0)} left on its crest, where all of it climbed the ridge before`);
  const land = await landMap('naboo');
  if (!land) console.log('--   no converted Naboo here: its level land is not looked at');
  else {
    const { map, table } = land;
    const n = trial();
    const r = GROWN.workMurk({ id: 1, ids: map.ids, surface: map.surface, murk: table, metres: map.metres, edgeM: n.edgeM, grown: { ...grownOf(n)!, land: map.land } });
    const by: number[] = [];
    for (let j = MID - map.land + 10; j < MID + map.land - 10; j += 3)
      for (let i = MID - map.land + 10; i < MID + map.land - 10; i += 3) {
        const k = j * N + i;
        if (table[map.ids[k] * MURK_LEVELS] < 1) continue;
        // Level: the ground within half a km all round lies within 10 m of it.
        let level = true;
        for (let q = -8; q <= 8 && level; q += 2) for (let p = -8; p <= 8; p += 2) if (Math.abs(map.surface[k + q * N + p] - map.surface[k]) > 10) level = false;
        if (level) by.push(left(r, map.surface, k));
      }
    by.sort((a, b) => a - b);
    const [a, m, b] = [0.025, 0.5, 0.975].map((s) => by[Math.floor(s * (by.length - 1))]);
    ok(by.length > 200 && a > 0.9 && b < 1.1 && Math.abs(m - 1) < 0.03, `Naboo's level land with haze on it, ${by.length} places: they keep ${(m * 100).toFixed(0)} parts of 100 of it in the middle, and 95 of 100 places between ${(a * 100).toFixed(0)} and ${(b * 100).toFixed(0)}`);
  }
}

// ---------------------------------------------------------------- 7. what it was
{
  const size = [16, 9, 24] as const;
  const clear: InTheWay = () => ({ cloud: 1, land: 1, land2: 1 });
  const broken: InTheWay = (x, y, z) => ({ cloud: 0.5 + 0.5 * Math.sin((x - y) / 900) * Math.cos(z / 1300), land: Math.min(1, Math.max(0, (y - FLOOR - 60) / 90 + 0.5)), land2: 0.7 });
  const LOOKS: Look[] = [{ world: 'naboo', km: 40, up: FLOOR + 2, sun: [50, 40], look: [0, 90] }, { world: 'naboo', km: 40, up: FLOOR + 90, sun: [8, 200], look: [-12, 190] }, { world: 'naboo', km: 40, up: FLOOR + 22, moon: [35, 20], look: [0, 190] }];
  /** The haze and its flat picture over those looks, out of a file's text, with the murk as a record has it. */
  const numbers = (src: string, m: Murk, C: { MurkHeld: Any; murkOnCard: Any }): number[] =>
    LOOKS.flatMap((v) => {
      const held = new C.MurkHeld(m);
      held.write([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, EYE[0], 0, EYE[2], 1], clearAir, WIND);
      const run = new HazeRun(src, { ...v, murk: held, murkOnCard: C.murkOnCard }, size);
      return ([[2, 1], [7, 4], [13, 7]] as const).flatMap(([x, y]) => [clear, broken].flatMap((by) => {
        const c = run.column(x, y, by);
        return [...c.slices.flat(), ...c.flat, c.through];
      }));
    });
  const SRC = readFileSync(new URL('../../../src/sky/air/airTables.ts', import.meta.url), 'utf8');
  const NOW = { MurkHeld, murkOnCard };
  /** The same out of the last code's own files, for a folder git cannot answer in. */
  const KEPT = 'c4dd8985cd9bed8ee8f6504ee6af3e646c90b87ec5deeb64e7ba718b259edcb4';
  const rec = { ...LAND, levels: new Float64Array([0.3, 0.2, 0, 0.1, 0.4]), strength: 0.5 };
  const old = await atBase<typeof NOW>('src/sky/air/murkNodes.ts', BEFORE);
  const oldSrc = stoodAt('src/sky/air/airTables.ts', BEFORE);
  const was = old && oldSrc ? await numbersHash(numbers(oldSrc, rec, old)) : KEPT;
  ok(was === KEPT, `the haze as it was, out of the last code's own files, is what is held to here (${was.slice(0, 12)})`);
  for (const [what, natural] of [['no record of the trial', null], ['the way it was', trial({ way: HAZE_BEFORE, laid: false })], ['every part of the trial left out', trial(NO_PARTS)]] as [string, Natural | null][]) ok((await numbersHash(numbers(SRC, { ...rec, natural }, NOW))) === was, `with ${what} the haze and the flat picture are those very numbers`);
  const off = await numbersHash(numbers(SRC, { ...rec, natural: trial({ way: HAZE_OFF }) }, NOW));
  ok(off === (await numbersHash(numbers(SRC, { ...rec, on: false }, NOW))) && off !== was, 'off, they are the numbers of a world whose places have none');
  ok((await numbersHash(numbers(SRC, { ...rec, natural: trial() }, NOW))) !== was, 'and with the trial they are others');
  // Each part by itself changes something, so that a button that did nothing would be told. (The four that are worked into the map are looked at above.)
  const each = await Promise.all((['tall', 'limited', 'patchy'] as const).map(async (p) => numbersHash(numbers(SRC, { ...rec, natural: trial({ ...NO_PARTS, [p]: true }) }, NOW))));
  ok(new Set([...each, was]).size === 4, 'and its own height, the limit and the patches each change them by themselves');
}

// ---------------------------------------------------------------- 8. the programs
{
  const quiet = { getRenderTarget: () => null, setRenderTarget() {}, render() {}, compute() {} };
  AIR.tables = null;
  const tables = makeAirTables(quiet as never, worldRecord('naboo')) as Any;
  const texts = (): string => computeOf(tables.hazeLight) + computeOf(tables.hazeSum);
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 40000);
  camera.position.set(100, 20, 300);
  camera.updateMatrixWorld(true);
  tables.frame(camera);
  const first = texts();
  const had = { ...NATURAL };
  const banks = tables.murk.natural.banks;
  const picture = banks.version;
  let other = 0;
  const look = (over: Partial<Natural>): void => {
    Object.assign(NATURAL, had, { laid: true }, over);
    tables.frame(camera);
    if (texts() !== first) other++;
  };
  MURK.on = true;
  for (const way of [HAZE_OFF, HAZE_BEFORE, HAZE_NATURAL]) look({ way, laid: way !== HAZE_BEFORE });
  for (const p of NATURAL_PARTS) look({ [p]: false });
  for (const [k, ends] of Object.entries(NATURAL_RANGE)) for (const v of ends) look({ [k]: v });
  look({});
  ok(other === 0 && tables.murk.natural.slide.w === 1 && tables.murk.natural.banks === banks && banks.version === picture, `${3 + NATURAL_PARTS.length + 2 * Object.keys(NATURAL_RANGE).length} ways, parts and numbers of it: the haze's programs are the same text at each, and the banks' picture is laid once`);
  Object.assign(NATURAL, had);
  MURK.on = false;
  AIR.tables = null;
}

// ---------------------------------------------------------------- 9. the maker's two maps
{
  const posted: MurkAsk[] = [];
  let worker: { onmessage: ((e: { data: MurkReply }) => void) | null; onerror: (() => void) | null } | null = null;
  const G = globalThis as Record<string, unknown>;
  const had = G.Worker;
  G.Worker = class {
    onmessage = null;
    onerror = null;
    constructor() {
      worker = this;
    }
    postMessage(m: MurkAsk): void {
      posted.push(structuredClone(m));
    }
    terminate(): void {}
  };
  const answer = (): void => worker!.onmessage!({ data: GROWN.workMurk(posted.at(-1)!) });
  const settle = async (p: Promise<void>): Promise<() => boolean> => {
    let is = false;
    void p.then(() => (is = true));
    await new Promise((r) => setImmediate(r));
    return () => is;
  };
  const turn = (): Promise<unknown> => new Promise((r) => setImmediate(r));
  // A made-up world of plains with a wood to the east of its middle.
  const ground = (): Any => ({
    centerX: 0, centerZ: 0, template: { mapWidthInMeters: 8192 }, environmentFamilies: new Map([[0, { name: 'plains' }], [1, { name: 'wood' }]]), heights: null, waterAt: () => -1e4,
    generatePoles: async (startX: number, _z: number, n: number, step: number) => ({ heights: new Float32Array(n * n), seasonal: new Uint8Array(n * n), environments: Uint8Array.from({ length: n * n }, (_, k) => +(startX + (k % n) * step < -500 && startX + (k % n) * step > -2500)) }),
  });
  const map = new AreaMap();
  map.begin(ground());
  map.lay((await map.askLand())!, null);
  map.name(null, false, null);
  map.step(true);
  const table = murkTable(map.areas.length, map.common, (a) => (map.areas[a].name === 'wood' ? [0.01, 0.01, 0.01, 0.01, 0.01] : [0.002, 0.002, 0.002, 0.002, 0.002]));
  const start = { ...NATURAL };
  const maker = new MurkMaker();
  maker.make(map, table);
  const arrival = await settle(maker.settled());
  ok(posted.length === 1 && posted[0].edgeM === S.edgeM && posted[0].grown?.tornM === S.tornM && posted[0].grown.land === map.land && !MURK.on && !arrival(), 'a world comes: the map of the way in force is asked for first, with its own numbers, and the arrival waits on it');
  answer();
  await turn();
  const v = MURK.version;
  const natural = MURK.low.slice();
  ok(arrival() && MURK.on && NATURAL.laid && posted.length === 2 && posted[1].grown === undefined && posted[1].edgeM === MURK.edgeM, 'it lies in the record and the arrival goes on; the way it was is asked for behind it, with no part of the trial in it');
  // The way changed before its map is there: the picture stays until it is.
  NATURAL.way = HAZE_BEFORE;
  maker.step();
  ok(NATURAL.laid && MURK.version === v && posted.length === 2, 'asked for before it is there, nothing changes on the screen');
  answer();
  ok(!NATURAL.laid && MURK.version === v + 1 && Buffer.from(MURK.low.buffer).equals(Buffer.from(softMurk(posted[1]).low.buffer)) && Buffer.from(MURK.high.buffer).equals(Buffer.from(softMurk(posted[1]).high.buffer)), 'and when it is, it lies there, the very map of `softMurk`');
  for (let i = 0; i < 20; i++) {
    NATURAL.way = i % 2 ? HAZE_BEFORE : HAZE_NATURAL;
    maker.step();
    maker.step();
  }
  ok(posted.length === 2 && MURK.version === v + 21 && !NATURAL.laid, 'to and fro twenty times: each lies there by the next frame, and nothing is worked out again');
  NATURAL.way = HAZE_OFF;
  maker.step();
  ok(posted.length === 2 && NATURAL.laid && Buffer.from(MURK.low.buffer).equals(Buffer.from(natural.buffer)), "off, the trial's map lies ready");
  NATURAL.way = HAZE_NATURAL;
  // A slider dragged, a part put off and on.
  NATURAL.tornM = 100;
  maker.step();
  const slid = await settle(maker.settled());
  NATURAL.tornM = 700;
  maker.step();
  answer();
  await turn();
  ok(posted.length === 4 && !slid() && posted[2].grown?.tornM === 100 && posted[3].grown?.tornM === 700, 'a slider dragged while it is worked asks once more at the answer, and the arrival would wait for that');
  answer();
  await turn();
  ok(slid() && NATURAL.laid, 'and then lies there');
  Object.assign(NATURAL, start, { laid: true });
  NATURAL.sightKm = 5;
  NATURAL.patches = 1;
  NATURAL.heightM = 600;
  NATURAL.drift = 3;
  maker.step();
  answer();
  const count = posted.length;
  maker.step();
  ok(count === 5 && posted.length === 5, 'the limit, the patches, the height and the drift ask for no map');
  Object.assign(NATURAL, start, { laid: true }, NO_PARTS);
  maker.step();
  ok(posted.length === 6 && posted[5].grown === undefined && posted[5].edgeM === MURK.edgeM, 'with every part left out the trial asks for the map as it was, and for nothing of its own');
  answer();
  // Another world while a map is on its way.
  Object.assign(NATURAL, start, { laid: true, went: 1 });
  maker.step();
  maker.stop();
  const w = MURK.version;
  answer();
  ok(!MURK.on && !NATURAL.laid && Number.isNaN(NATURAL.went) && MURK.version === w, "an answer for a world that went is dropped, no map of the trial is said to lie there, and nothing is kept of where a slider left the banks");
  // A page without a worker: the map asked for alone, and the other when it is asked for.
  maker.make(map, table);
  worker!.onerror!();
  const laid = maker.laid;
  ok(MURK.on && NATURAL.laid && maker.laid === laid, 'a worker that fails leaves the page to make the one that is asked for');
  NATURAL.way = HAZE_BEFORE;
  maker.step();
  ok(!NATURAL.laid && maker.laid === laid + 1, 'and the other when it is asked for, not before');
  maker.dispose();
  Object.assign(NATURAL, start);
  G.Worker = had;
}

console.log(`\nmurkNatural: ${checks} checks passed`);
