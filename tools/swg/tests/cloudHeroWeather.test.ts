// The big storms the weather brings, in the running clouds (`cloudHeroWeather.ts`, the storm table, the run, the march's programs): on a made-up shape, no private
// file needed. Which ones come is `cloudHeroBorn.test.ts`'.
//   1. "Big storms" off, or a world with no chance of one: every number a frame hands the card and the rain is the build before's to the bit (cc13660).
//   2. On: every storm in the sky is that build's to the bit but inside the clear ring and in the one slot the big storm takes; through its whole life no storm is seen
//      to vanish or to appear grown, and nothing starts over as it is born or gone.
//   3. A player who was there and one who has just come see it at the same place, age and axis to the bit, and in the middle of its rain it stands where the rule says;
//      a rain of five minutes, one of hours, two that share one storm, longer sliders, a clock moved by hand and one that runs through its birth and its end: no step.
//   4. The hand's stand wins, gives way again and stays behind on a travel; a held level, the switches and the chance bring none, and the words say why; `storm: 'next'`
//      moves the clock to one, under the clearest sky it can.
//   5. With no shape file it is our own storm, at the same place and time, and rains in the same place; with one it wears it.
//   6. The shape is asked for as such a world loads, once, and never on another; its programs are made with the clouds' others behind the screen, which waits for them;
//      the light keeps room for one only once it is near in time; and grown it is what the rule takes it for, on every world that brings one.
//   7. The wiring as text where only the page holds it.
//
// Run: node tools/swg/tests/cloudHeroWeather.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { extractOldSrc, REPO } from './airTrees.ts';
import { heroFile, packHero } from '../../clouds/heroPack.mjs';
import { madeStorm } from './heroShapeMade.ts';
import { rainOn, rainsOn } from './worldRains.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const src = (p: string): string => readFileSync(join(REPO, p), 'utf8').replace(/\r\n/g, '\n');

const BASE = 'cc13660';
const OLD = extractOldSrc(BASE);
const NEW = join(REPO, 'src');
process.on('exit', () => {
  try {
    rmSync(dirname(OLD), { recursive: true, force: true });
  } catch {
    /* a temporary folder the system clears in its own time */
  }
});
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [OLD, NEW], packageBase: join(REPO, 'package.json') } });
const load = async (base: string, path: string): Promise<Any> => await import(pathToFileURL(join(base, path)).href);
const tree = async (base: string): Promise<Any> => ({
  SC: await load(base, 'sky/clouds/cloudScale.ts'),
  LY: await load(base, 'sky/clouds/cloudLayers.ts'),
  MP: await load(base, 'sky/clouds/cloudMap.ts'),
  ST: await load(base, 'sky/clouds/cloudStorm.ts'),
  TB: await load(base, 'sky/clouds/cloudStormTable.ts'),
  SL: await load(base, 'sky/clouds/cloudStormSlice.ts'),
  RN: await load(base, 'sky/clouds/cloudRain.ts'),
  TU: await load(base, 'sky/clouds/cloudTune.ts'),
  RUN: await load(base, 'sky/clouds/cloudRun.ts'),
  WS: await load(base, 'world/weatherSchedule.ts'),
});
const N = await tree(NEW);
const O = await tree(OLD);
const HR = await load(NEW, 'sky/clouds/cloudHeroRun.ts');
const { HERO_TUNE, HERO_AGE } = await load(NEW, 'sky/clouds/cloudHero.ts');
const HB = await load(NEW, 'sky/clouds/cloudHeroBorn.ts');
const { BIG_WORLD } = await load(NEW, 'sky/clouds/cloudHeroWeather.ts');
const AIR = await load(NEW, 'sky/air/airParams.ts');
const H = 3600;
const NOW = Date.UTC(2026, 11, 24, 12) / 1000 + 0.5;
const CAM = [100.5, 2000, -300.25];
const later = (ms = 5): Promise<void> => new Promise((done) => setTimeout(done, ms));

const ruleOf = (id: string, chance = HB.BIG_CHANCE): Any => ({ seed: N.WS.seedOf(id), weights: N.WS.climateFor(id, 5), rains: rainsOn(id), chance, far: HB.bigStormFar(AIR.clearDayOf(id)) });
/** A world come to at a moment, the weather on its schedule, its rains as `weather.ts` tells them. */
const attach = (T: Any, id: string, tau: number): void => {
  const I = T.RUN.CLOUD_IN;
  T.RUN.CLOUD_RUN.detach();
  I.tau = tau;
  I.dayTime = 0.55;
  I.camX = CAM[0];
  I.camY = CAM[1];
  I.camZ = CAM[2];
  I.wFollow = 1;
  T.RUN.CLOUD_RUN.attach({ planetId: id, packId: id, weights: T.WS.climateFor(id, 5), rain: rainOn(id), groundY: 12.5, renderer: null });
};
const REACH_KM = N.TU.CLOUD_TUNE.stormReach / 1000;
/** The storm reach put out in every build given till each living storm stands within it, or put back: how far past the reach one is still counted is not what it was, and is `cloudStorms.test.ts`'. */
const reachOf = (km: number, ...builds: Any[]): void => {
  for (const T of builds) T.TU.CLOUD_TUNE.stormReach = km * 1000;
};
/** The frame at a moment (twice: the second is a still frame's). */
const at = (T: Any, tau: number): void => {
  T.RUN.CLOUD_IN.tau = tau;
  T.RUN.CLOUD_RUN.frame();
  T.RUN.CLOUD_RUN.frame();
};
const rained = (T: Any): number[] => {
  const r = T.RUN.CLOUD_RUN;
  const p = new T.RN.RainPlace();
  T.RN.rainAtCamera(r.stackF, r.typesF, r.planF, r.mf, T.MP.CLOUD_MAP_TUNE, r.count, r.rain, p);
  return [p.rate, p.shower, p.steady, p.drizzle, p.kind];
};
/** The slice's twin at 240 places round one (metres from the camera), every page of it. */
const twin = (T: Any, l: number, x: number, z: number, far: number): number[] => {
  const S = T.SL;
  const out: number[] = [];
  for (let i = 0; i < 240; i++) {
    S.READ_IN[0] = l;
    S.READ_IN[1] = x + far * Math.sin(i * 2.4) * Math.sqrt(i / 240);
    S.READ_IN[2] = z + far * Math.cos(i * 2.4) * Math.sqrt(i / 240);
    S.stormReadKept(T.RUN.CLOUD_RUN.planF);
    out.push(...S.READ_OUT, ...S.READ_TWO, ...S.READ_LIFE);
  }
  return out;
};
const framed = (T: Any): number[] => {
  const r = T.RUN.CLOUD_RUN;
  const out: number[] = [...r.stackF, ...r.typesF, ...r.bandsF, ...r.frameF, ...r.tuneF, ...r.planF, ...T.TB.STORM_TABLE.subarray(0, r.count * T.TB.STORM_PAGE_FLOATS), ...T.SL.STORM_SLICE_U, ...T.ST.STORM_LAYERS, ...T.ST.STORM_BAND, ...T.ST.STORM_NEAR, T.SL.STORM_SLICE_MOVED[0], T.ST.STORM_COUNT[0], T.ST.MARCH_COUNT[0]];
  for (let l = 0; l < r.count; l++) out.push(...twin(T, l, 0, 0, 60_000));
  out.push(...rained(T));
  return out;
};
const differ = (a: ArrayLike<number>, b: ArrayLike<number>): number => {
  if (a.length !== b.length) return -1;
  let n = 0;
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) n++;
  return n;
};
const debug = (spec: Record<string, unknown>): string[] => (N.RUN.cloudsDebug(spec) as Any).said ?? [];
const big = (): Any => (N.RUN.cloudsDebug() as Any).storms.bigStorms;
const STAND = N.TB.STORM_STAND;
/** Every slot of the layer's window, as numbers but the level a storm was judged at, which is told and never drawn (past the window the table keeps what stood there last, which nothing reads). */
const slots = (l: number): number[] => {
  const S = N.TB.STORM_STATE;
  const out: number[] = [];
  for (let dz = -S.half[l]; dz <= S.half[l]; dz++) for (let dx = -S.half[l]; dx <= S.half[l]; dx++) for (let s = 0; s < 2; s++) out.push(...(Object.values({ ...N.TB.stormSlotRecord(l, S.midX[l] + dx, S.midZ[l] + dz, s), level: 0 }) as number[]));
  return out;
};
/** The weather's storm as the frame has it: its world place, its age, its axis, its shape. */
const stood = (): number[] => [STAND[0], STAND[1], STAND[2] + N.TB.STORM_IN[STAND[1] * N.TB.STORM_IN_FLOATS + 1], STAND[3] + N.TB.STORM_IN[STAND[1] * N.TB.STORM_IN_FLOATS + 2], STAND[4], STAND[5], STAND[6], STAND[7], HERO_AGE[4]];

// ------------------------------------------------------------------------------------------------ 1
const DANT = HB.bigStormsBetween(ruleOf('dantooine'), NOW, NOW + 5000 * H) as Any[];
/** How long its rain lasts, minutes. */
const rainOf = (s: Any): number => (s.rainsOut - s.grown) / 60;
/** One of an hour and more, long past the last one and long before the next. */
const ALONE = DANT.findIndex((s, i) => i > 1 && s.born - DANT[i - 1].gone > 7 * H && DANT[i + 1].born - s.gone > H && rainOf(s) >= 60);
{
  let off = 0;
  let numbers = 0;
  let storms = 0;
  reachOf(1000, N, O);
  const cases: [string, string, number, number][] = [
    ['dantooine', 'off', DANT[0].born, DANT[0].gone],
    ['endor', 'off', ...(([s]) => [s.born, s.gone])(HB.bigStormsBetween(ruleOf('endor'), NOW, NOW + 2000 * H)) as [number, number]],
    ['tatooine', 'on', NOW, NOW + 3 * H],
    ['mustafar', 'on', NOW + 40 * H, NOW + 43 * H],
  ];
  for (const [id, word, from, to] of cases) {
    N.RUN.cloudsDebug({ tune: { hero: { weather: word } } });
    for (const T of [N, O]) attach(T, id, from - 2 * H);
    for (const tau of [from - 2 * H, from - 10, from + 60, from + 0.3 * (to - from), from + 0.7 * (to - from), to + 60]) {
      for (const T of [N, O]) at(T, tau);
      const all = framed(N);
      const d = differ(all, framed(O));
      off += d < 0 ? 1e9 : d;
      numbers += all.length;
      storms += N.ST.STORM_COUNT[0];
      if (STAND[0] !== 0) off++;
    }
  }
  ok(off === 0 && storms > 0, `"Big storms" off, and on a world that can have none, every number a frame hands the card and the rain is ${BASE}'s to the bit before, through and after the hours one would have lived: the stack, the bands, the plan, the whole storm table, the slice's numbers and its twin, the rain (four worlds, six moments each, over ${(numbers / 1e6).toFixed(1)} million numbers; ${off} differ)`);
  N.RUN.cloudsDebug({ tune: { hero: { weather: 'on' } } });
  reachOf(REACH_KM, N, O);
}

// ------------------------------------------------------------------------------------------------ 2
{
  const P = N.TB.STORM_SLOT_FLOATS;
  let compared = 0;
  let alive = 0;
  let wrong = 0;
  let notBorn = 0;
  let vanished = 0;
  let popped = 0;
  let oldOnes = 0;
  let inRing = 0;
  let restarts = 0;
  let lives = 0;
  let sameTwin = 0;
  const RING = 30_000;
  /** Whether that build has a common storm living at `tau` in the very slot a big one takes. */
  const inItsSlot = (storm: Any, tau: number): boolean => {
    attach(N, 'dantooine', storm.grown);
    at(N, storm.grown);
    const [l, side] = [STAND[1], N.TB.STORM_STATE.side[STAND[1]]];
    const [cx, cz] = [Math.floor(STAND[2] / side), Math.floor(STAND[3] / side)];
    attach(O, 'dantooine', tau);
    at(O, tau);
    return O.TB.stormSlotRecord(l, cx, cz, 0).age >= 0;
  };
  // The second (so that the one before it is told of too), one that comes where a common storm lives in its slot, and one that goes where one would.
  const others = DANT.slice(2);
  const comesOnOne = others.find((s) => inItsSlot(s, s.born - 10));
  const goesOnOne = others.find((s) => s !== comesOnOne && inItsSlot(s, s.gone + 10));
  for (const storm of [DANT[1], comesOnOne, goesOnOne]) {
    for (const T of [N, O]) attach(T, 'dantooine', storm.born - 2 * H);
    at(N, storm.born - 2 * H);
    const version = N.TB.STORM_STATE.version;
    /** Each slot's storm last step: its epoch and whether it lived. */
    let was = new Map<number, { epoch: number; age: number }>();
    for (let tau = storm.born - 1.5 * H; tau < storm.gone + 1.5 * H; tau += 300) {
      for (const T of [N, O]) at(T, tau);
      const r = N.RUN.CLOUD_RUN;
      const lives0 = STAND[0] === N.TB.STOOD_BY_WEATHER;
      // (The one before it may live yet as this walk begins.)
      if (lives0 !== DANT.some((s) => tau >= s.born && tau < s.gone)) wrong++;
      if (lives0) lives++;
      const l0 = STAND[1];
      const [bx, bz] = lives0 ? [stood()[2] - CAM[0], stood()[3] - CAM[2]] : [0, 0];
      const now = new Map<number, { epoch: number; age: number }>();
      const S = N.TB.STORM_STATE;
      for (let l = 0; l < r.count; l++) {
        if (!(S.midX[l] === S.midX[l])) continue;
        for (let dz = -S.half[l]; dz <= S.half[l]; dz++)
          for (let dx = -S.half[l]; dx <= S.half[l]; dx++)
            for (let s = 0; s < 2; s++) {
              const a = N.TB.stormSlotRecord(l, S.midX[l] + dx, S.midZ[l] + dz, s);
              const b = O.TB.stormSlotRecord(l, S.midX[l] + dx, S.midZ[l] + dz, s);
              compared++;
              const key = ((l * 4096 + S.midX[l] + dx + 2048) * 4096 + S.midZ[l] + dz + 2048) * 2 + s;
              if (a.age >= 0) alive++;
              if (a.forced < 0.5) now.set(key, { epoch: a.epoch, age: a.age });
              const same = ['age', 'relX', 'relZ', 'top', 'ax', 'az', 'strength', 'ceilShare', 'born', 'epoch'].every((k) => Object.is(a[k], b[k]));
              if (same) {
                if (lives0 && l === l0 && a.age >= 0 && Math.hypot(a.relX - bx, a.relZ - bz) < RING) {
                  inRing++;
                  // (Within the ring, and older than the big storm: it was there when that one was born, and lives out its life.)
                  if (tau - a.age * 130 * 60 >= DANT.find((s) => tau >= s.born && tau < s.gone).born) wrong++;
                }
                continue;
              }
              if (a.forced > 0.5) {
                if (!(lives0 && l === l0 && s === 0 && a.shape === 1)) wrong++;
                if (b.age >= 0) oldOnes++;
                // (The slot has no common storm now: one there the step before was put out, and one of the same birth the step after comes back half grown.)
                now.set(key, { epoch: b.epoch, age: -1 });
                continue;
              }
              // One that is not born where that build had one: within the ring of the big storm's place in the layer, at its own birth; or in the very slot it takes.
              notBorn++;
              const F = N.TB.STORM_CLEAR_FLOATS;
              const row = [...N.TB.STORM_CLEAR.subarray(0, N.TB.STORM_CLEAR_IN[0] * F)];
              const born = tau - b.age * 130 * 60;
              const X = b.relX + CAM[0] - N.TB.STORM_IN[l * N.TB.STORM_IN_FLOATS + 1];
              const Z = b.relZ + CAM[2] - N.TB.STORM_IN[l * N.TB.STORM_IN_FLOATS + 2];
              const rows = Array.from({ length: row.length / F }, (_, k) => k);
              const near = rows.some((k) => born >= row[k * F] - 1 && born < row[k * F + 1] && Math.hypot(row[k * F + 2] - X, row[k * F + 3] - Z) < RING + 1);
              const slot = s === 0 && rows.some((k) => born < row[k * F + 1] && born + 130 * 60 > row[k * F] && Math.floor(row[k * F + 2] / S.side[l]) === S.midX[l] + dx && Math.floor(row[k * F + 3] / S.side[l]) === S.midZ[l] + dz);
              if (!(a.age < 0 && a.born === 0 && b.born === 1 && (near || slot))) wrong++;
            }
      }
      for (const [k, v] of now) {
        const w = was.get(k);
        if (w === undefined || w.epoch !== v.epoch) continue;
        if (w.age >= 0 && v.age < 0) vanished++;
        if (w.age < 0 && v.age >= 0) popped++;
      }
      was = now;
      // Far from it the slice's twin is that build's.
      if (lives0 && Math.round((tau - storm.born) / 300) % 12 === 0) for (const [x, z] of [[bx + 110_000, bz], [bx - 110_000, bz], [bx, bz + 110_000], [bx, bz - 110_000]]) if (Math.hypot(x, z) < 110_000 && differ(twin(N, l0, x, z, 8000), twin(O, l0, x, z, 8000)) === 0) sameTwin++;
    }
    if (N.TB.STORM_STATE.version !== version) restarts++;
  }
  ok(wrong === 0 && lives > 50 && notBorn > 0 && P === 8, `on, one with every rain, through the lives of three of Dantooine's and 90 minutes before and after, every storm in the sky is that build's to the bit but the big one and those not born within 30 km of it or in its own slot (${compared} slots, ${alive} of them holding one, ${notBorn} not born, ${inRing} within the ring from before its birth; ${wrong} otherwise)`);
  ok(vanished === 0 && popped === 0 && oldOnes > 0, `and none was seen to vanish or to appear in the middle of its life (${vanished}, ${popped}), nor any in its own slot, where that build had one living as one of the three came and as another went (${oldOnes} times of those looked at)`);
  ok(restarts === 0 && sameTwin > 0, `its birth and its end start nothing over: the storm table is worked anew at neither (${restarts}), and the slice is that build's ${sameTwin} times of ${sameTwin} read past its reach`);
}

// ------------------------------------------------------------------------------------------------ 3
{
  const storm = DANT[ALONE];
  const middle = 0.5 * (storm.grown + storm.rainsOut);
  const look = [storm.born + 90, storm.grown, middle, storm.gone - 60];
  const seen: number[][] = [];
  // One who came fifty hours before and stayed: the storms laid again on the way, twice, in a timer.
  attach(N, 'dantooine', storm.born - 50 * H);
  let laid = 0;
  const lay = N.RUN.CLOUD_RUN.big.lay;
  N.RUN.CLOUD_RUN.big.lay = function (this: Any, ...a: unknown[]) {
    laid++;
    return lay.apply(this, a);
  };
  for (let tau = storm.born - 50 * H; tau < storm.born; tau += 0.9 * H) {
    at(N, tau);
    await later(1);
  }
  for (const tau of look) {
    at(N, tau);
    seen.push([...stood(), ...slots(STAND[1])]);
  }
  delete N.RUN.CLOUD_RUN.big.lay;
  // And who comes at each of those moments.
  let off = 0;
  look.forEach((tau, i) => {
    attach(N, 'dantooine', tau);
    at(N, tau);
    off += Math.abs(differ([...stood(), ...slots(STAND[1])], seen[i]));
  });
  ok(off === 0 && laid > 1 && seen.every((s) => s[0] === 2), `one who stayed fifty hours, the storms ahead laid again on the way (${laid}), and one who comes at each of four moments of its life, have it at the same place, age and axis, and every common storm round it, to the bit`);
  const [, , x, z, , ax, az, , minutes] = seen[2];
  ok(Math.hypot(x - storm.x, z - storm.z) < 0.5 && Math.abs(minutes - 25 - rainOf(storm) / 2) < 1e-6 && Math.abs(seen[1][8] - 25) < 1e-6 && Math.abs(Math.hypot(ax, az) - 1) < 1e-9, `twenty-five minutes old as its rain begins, in the middle of that rain (${rainOf(storm)} minutes of it) it stands where the rule says, ${(Math.hypot(storm.x, storm.z) / 1000).toFixed(1)} km from the world's middle (${(Math.hypot(x - storm.x, z - storm.z) * 100).toFixed(2)} cm off)`);
  attach(N, 'dantooine', storm.grown - 60);
  at(N, storm.grown - 60);
  const a = stood();
  at(N, storm.grown + 60);
  const b = stood();
  const went = Math.hypot(b[2] - a[2], b[3] - a[3]);
  const down = ((b[2] - a[2]) * ax + (b[3] - a[3]) * az) / went;
  ok(went > 200 && went < 1500 && down > 0.99, `and it drifts with its clouds, ${(went / 120).toFixed(1)} m/s then, the way its anvil streams (${down.toFixed(3)})`);
  // How far off: by the world's saved clear day, or its sky's lender's where it has none; never by a player's slider.
  const far = (id: string, skyId: string | null = null): number => {
    N.RUN.CLOUD_RUN.detach();
    N.RUN.CLOUD_RUN.attach({ planetId: id, packId: id, borrowId: 'dantooine', skyId, weights: N.WS.climateFor('dantooine', 5), rain: rainOn('dantooine'), groundY: 12.5, renderer: null });
    return N.RUN.CLOUD_RUN.big.rule.far / 1000;
  };
  AIR.setClearDay('dantooine', 240);
  AIR.setClearDay('endor', 20);
  AIR.tuneAirDials({ endor: { visibilityKm: 200 }, dantooine: { visibilityKm: 5 } });
  const told = [far('dantooine'), far('endor'), far('nowhere'), far('nowhere', 'dantooine'), far('nowhere', 'endor')];
  AIR.setClearDay('dantooine', null);
  AIR.setClearDay('endor', null);
  AIR.tuneAirDials({ endor: { visibilityKm: 40 }, dantooine: { visibilityKm: 40 } });
  ok(told.join() === '60,30,30,60,30', `a world whose saved clear day reaches 240 km has its storms within ${told[0]} km, one that reaches 20 within ${told[1]}, one that says nothing ${told[2]}, and a world of the owner's own as its sky's lender has them (${told[3]} and ${told[4]}), wherever a player's own visibility slider stands`);
}
{
  // Every rain there is, by the frames of whoever is there: one of five minutes, the longest, one storm through two rains and the dry between them, and the next one.
  const rains = (s: Any, t: number): boolean => rainsOn('dantooine')[N.WS.levelAtStep(N.WS.seedOf('dantooine'), N.WS.climateFor('dantooine', 5), Math.floor(t / 300))] && t >= s.grown && t < s.rainsOut;
  const dryIn = (s: Any): boolean => Array.from({ length: rainOf(s) / 5 }, (_, i) => s.grown + i * 300).some((t) => !rains(s, t));
  const short = DANT.find((s) => rainOf(s) === 5);
  const long = DANT.reduce((a, s) => (rainOf(s) > rainOf(a) ? s : a));
  const shared = DANT.find((s) => rainOf(s) < 120 && dryIn(s));
  const said: string[] = [];
  let bad = 0;
  for (const s of [short, long, shared]) {
    attach(N, 'dantooine', s.born - 3 * H);
    // (Every ten seconds of it but in the middle of a long one, from two minutes before to two after.)
    let was = 0;
    let most = 0;
    let there = 0;
    for (let t = s.born - 120; t < s.gone + 120; t += t > s.grown + 60 && t < s.rainsOut - 60 ? 60 : 10) {
      at(N, t);
      const mine = STAND[0] === N.TB.STOOD_BY_WEATHER && Math.abs(HERO_AGE[4] * 60 - (t - s.born)) < 1e-3;
      if (mine !== (t >= s.born && t < s.gone)) bad++;
      if (!mine) continue;
      there++;
      // (Its age never goes back, nor on by more than those seconds of its quickest part.)
      if (STAND[4] < was) bad++;
      const stage = ['growing', 'full grown', 'fading'][t < s.grown ? 0 : t <= s.rainsOut ? 1 : 2];
      if (stage !== 'full grown') most = Math.max(most, STAND[4] - was);
      was = STAND[4];
      const [, meets, out] = HERO_AGE;
      const rim = meets + 0.4 * (out - meets);
      if (stage === 'full grown' ? !(STAND[4] >= rim - 1e-9 && STAND[4] <= out + 1e-9) : stage === 'growing' ? !(STAND[4] < rim) : !(STAND[4] > out && STAND[4] < 1)) bad++;
    }
    if (most > 0.02) bad++;
    said.push(`${rainOf(s)} minutes of rain, ${((s.gone - s.born) / 60).toFixed(0)} of the storm, ${there} moments of it, the largest step while it grows or fades ${(100 * most).toFixed(1)}% of a life`);
  }
  ok(bad === 0 && rainOf(long) >= 360 && shared !== undefined, `it grows before its rain, stands grown from its first moment to its last and fades after it, whatever that rain is (${said.join('; ')})`);
  // The sliders are the look alone: longer than the dry has room for, the two share it and each keeps its rain; and a moved clock finds the same storm.
  const i = DANT.findIndex((s, k) => k > 0 && s.born === DANT[k - 1].gone);
  const [a, b] = [DANT[i - 1], DANT[i]];
  attach(N, 'dantooine', a.grown);
  debug({ tune: { hero: { grows: 60, fades: 30 } } });
  const at60 = (t: number): number[] => {
    at(N, t);
    return stood();
  };
  const meet = a.rainsOut + 1000;
  const [left, right] = [at60(meet - 1), at60(meet + 1)];
  const startB = at60(b.grown);
  const near = (v: number, w: number): boolean => Math.abs(v - w) < 1e-6;
  ok(b.grown - a.rainsOut === 3000 && left[0] === 2 && right[0] === 2 && left[4] > 0.99 && right[4] < 0.01 && near(startB[8], 100 / 3), `with an hour to grow and half an hour to fade, two rains fifty minutes apart keep a storm each: the first is gone a third of that after its rain and the next grows in the two thirds that are left (${left[4].toFixed(3)} of a life, then ${right[4].toFixed(3)})`);
  debug({ tune: { hero: { grows: 25, fades: 25 } } });
  const back = at60(b.grown);
  at(N, b.grown + 400 * H);
  await later();
  at(N, b.grown - 90 * H);
  await later();
  at(N, b.grown);
  await later();
  ok(differ(at60(b.grown), back) === 0 && near(back[8], 25), 'the clock put four hundred hours on and ninety back by hand, the same storm stands there again at the same age, to the bit');
}

// ------------------------------------------------------------------------------------------------ 4
{
  const storm = DANT[ALONE];
  const mid = storm.born + 40 * 60;
  attach(N, 'dantooine', mid);
  at(N, mid);
  const mine = stood();
  const report = big();
  ok(mine[0] === 2 && report.now.minutesOld === 40 && report.now.grownFrom === 25 && report.now.rainsOutFrom === 25 + rainOf(storm) && report.now.livesMinutes === 50 + rainOf(storm) && report.now.shape === 'large-storm' && report.last.bornHoursAgo > 3 && report.next.bornInHours > 0 && report.next.rainsForMinutes === rainOf(DANT[ALONE + 1]) && report.oneInHours > 4 && report.oneInHours < 5 && Math.abs(report.now.kmFromYou - Math.hypot(mine[2] - CAM[0], mine[3] - CAM[2]) / 1000) < 0.06, `the console tells the one now (${report.now.kmFromYou} km off, ${report.now.minutesOld} minutes old), the last (${report.last.bornHoursAgo} hours ago) and the next (in ${report.next.bornInHours}), and how often: one in ${report.oneInHours} hours`);
  debug({ storm: { at: [5000, 5000], age: 0.4 } });
  at(N, mid + 60);
  const hand = [...STAND];
  const words = big().noneBecause as string;
  at(N, mid + 120);
  const still = STAND[0] === N.TB.STOOD_BY_HAND && differ(hand, STAND) === 0;
  debug({ storm: null });
  at(N, mid);
  ok(hand[0] === 1 && still && /by hand/.test(words) && differ(stood(), mine) === 0, `one stood by hand takes its place and the words say so ("${words}"); let go, the weather's stands again where it would have, to the bit`);
  // And one stood by hand stays behind as its world is left: the next one's weather brings its own.
  debug({ storm: { at: [5000, 5000], age: 0.4, shape: 'large-storm' } });
  at(N, mid + 60);
  const there = STAND[0];
  attach(N, 'dantooine', mid);
  at(N, mid);
  const arrived = differ(stood(), mine);
  debug({ storm: { at: [5000, 5000], age: 0.4 } });
  attach(N, 'tatooine', mid);
  ok(there === 1 && arrived === 0 && STAND[0] === 0, 'one stood by hand is let go as its world is left: the weather of the world come to brings its own, and a world without any has none');
  attach(N, 'dantooine', mid);
  at(N, mid);
  // None while the weather is held, forced, or switched off here; back when it is let go.
  const why: string[] = [];
  /** Whether its shape is still to be fetched and its programs made: while the weather is only held here, never where a slider lets none come. */
  const wanted: boolean[] = [];
  const most = N.ST.STORM_TUNE.most;
  let gone = 0;
  const off = (go: () => void, back: () => void): void => {
    go();
    at(N, mid + 1);
    if (STAND[0] === 0 && N.TB.STORM_CLEAR_IN[0] === 0 && big().now === null) gone++;
    why.push(big().noneBecause as string);
    wanted.push(N.RUN.CLOUD_RUN.big.want(N.RUN.CLOUD_RUN.layers));
    back();
    N.RUN.CLOUD_RUN.freeAt = -1e12;
    at(N, mid);
    if (differ(stood(), mine) === 0) gone++;
  };
  off(() => debug({ level: 3, now: true }), () => debug({ level: 'follow' }));
  off(() => (N.RUN.CLOUD_IN.wFollow = 0), () => (N.RUN.CLOUD_IN.wFollow = 1));
  off(() => debug({ tune: { hero: { weather: 'off' } } }), () => debug({ tune: { hero: { weather: 'on' } } }));
  off(() => debug({ tune: { storms: { on: 0 } } }), () => debug({ tune: { storms: { on: 1 } } }));
  off(() => debug({ tune: { hero: { chance: 0 } } }), () => debug({ tune: { hero: { chance: 1 } } }));
  off(() => debug({ tune: { storms: { most: 0 } } }), () => debug({ tune: { storms: { most } } }));
  ok(gone === 12 && /held or forced/.test(why[0]) && /held or forced/.test(why[1]) && /"Big storms" is off/.test(why[2]) && /"Storms" is off/.test(why[3]) && /chance" is at nought/.test(why[4]) && /"Storms at most" is at nought/.test(why[5]), `none comes while the level is held, the weather forced, "Big storms" or "Storms" off, or the chance or "Storms at most" at nought, each said in words, and each let go brings the same one back to the bit (${why.map((w) => `"${w}"`).join('; ')})`);
  ok(wanted.join() === 'true,true,false,false,false,false', 'and where a slider lets none come its shape is not wanted either, by the same one question; a weather only held on this machine keeps it');
  const set = debug({ tune: { hero: { chance: 0.5 } } });
  const wrongs = [debug({ tune: { hero: { chance: 'often' } } }), debug({ tune: { hero: { chance: 7 } } })].map((w) => w.join(' '));
  ok(/one in about [\d.]+ hours here/.test(set.join()) && BIG_WORLD[1] === 1 && /not a number/.test(wrongs[0]) && BIG_WORLD[0] === 1 && /range is 0 to 1/.test(wrongs[1]), `the chance set says how often that makes it (${set.join()}), and what is no chance is refused`);
  // A look at the next: the weather's own clock is moved, and the clouds with it.
  attach(N, 'dantooine', storm.born - 6 * H);
  at(N, storm.born - 6 * H);
  const none = STAND[0] === 0;
  let moved = 0;
  const R = N.RUN.CLOUD_RUN;
  const noClock = debug({ storm: 'next' }).join();
  R.clockOn = (m: number): void => void (moved += m);
  const tau0 = N.RUN.CLOUD_IN.tau;
  const said = debug({ storm: 'next' }).join();
  const next = stood();
  const past = N.RUN.CLOUD_IN.tau - storm.born;
  ok(none && /no weather clock/.test(noClock) && moved * 60 === N.RUN.CLOUD_IN.tau - tau0 && next[0] === 2 && past >= 23.5 * 60 - 1e-3 && past < (25 + rainOf(storm)) * 60 && Math.abs(next[8] * 60 - past) < 1e-3 && said.includes(`skip: ${-moved}`), `storm: 'next' puts the weather's clock on by ${moved} minutes, to where the next stands grown (${next[8].toFixed(0)} minutes old), and says the line that puts it back`);
  // Asked again from there, and again: the next one each time, never the same one a moment on.
  const steps = [0, 0].map(() => {
    const was = moved;
    debug({ storm: 'next' });
    return moved - was;
  });
  ok(steps.every((m) => m > 35) && STAND[0] === 2, `and asked again it goes to the one after, and again (${steps.join(' and ')} minutes on)`);
  // Where its hours have a clearer sky it goes there; where they have none it says the rain clouds may hide it.
  let clearer = 0;
  let worse = 0;
  let hides = 0;
  let mute = 0;
  for (const id of ['naboo', 'endor', 'rori', 'corellia']) {
    const rule = ruleOf(id, 1);
    attach(N, id, NOW);
    at(N, NOW);
    for (let i = 0; i < 12; i++) {
      const words = debug({ storm: 'next' }).join();
      const tau = N.RUN.CLOUD_IN.tau;
      at(N, tau);
      const born = tau - HERO_AGE[4] * 60;
      const level = (t: number): number => N.WS.levelAtStep(rule.seed, rule.weights, Math.floor(t / 300));
      // (As its rain begins, or as near before it as the look goes, and every five minutes from there to the rain's end.)
      const hours = Array.from({ length: Math.round((HERO_AGE[6] - HERO_AGE[5]) / 5) + 1 }, (_, k) => level(born + 25 * 60 - 90 + k * 300 + (k > 0 ? 90 - 300 : 0)));
      // (The clock moves by whole minutes, so it may stand in the step after the one picked.)
      const mine = Math.min(level(tau), level(tau - 60));
      if (mine > Math.min(...hours)) worse++;
      if (mine < hours[0]) clearer++;
      const hidden = Math.min(...hours) >= 3;
      if (hidden) hides++;
      if (hidden !== /rain clouds may be in front/.test(words)) mute++;
    }
  }
  R.clockOn = null;
  ok(worse === 0 && mute === 0 && hides === 0, `of 48 such looks on four worlds each stood under the clearest sky of the storm's grown hours (${clearer} of them clearer than just before its rain), and none under rain clouds that may hide it (${hides})`);
  attach(N, 'tatooine', NOW);
  ok(/never rains/.test(debug({ storm: 'next' }).join()) && /never rains/.test(big().noneBecause) && big().next === null, 'and on a world where it never rains it says there is none');
}

// ------------------------------------------------------------------------------------------------ 5 and 6
const PACKED = packHero('A ball between two slabs', madeStorm()) as Any;
const FILE: Uint8Array = Uint8Array.from(heroFile(PACKED));
{
  const storm = DANT[ALONE];
  const mid = storm.born + 40 * 60;
  const info = console.info;
  console.info = (): void => {};
  let asked = 0;
  let there = false;
  HR.HERO_IO.bytes = async (): Promise<Uint8Array> => {
    asked++;
    if (!there) throw new Error('the server answers 404');
    return FILE;
  };
  const R = N.RUN.CLOUD_RUN;
  const { CLOUD_DRAW } = await load(NEW, 'sky/clouds/cloudTune.ts');
  /** An arrival with a renderer, but for the card's own part of it: what `attach` asks for as it publishes. */
  const arrive = async (id: string, tau: number): Promise<void> => {
    attach(N, id, tau);
    R.renderer = {};
    await R.bigStormsWanted(true);
    R.renderer = null;
    at(N, tau);
  };
  const want = CLOUD_DRAW.want;
  CLOUD_DRAW.want = true;
  await arrive('tatooine', NOW);
  const never = asked;
  await arrive('dantooine', mid);
  const plain = stood();
  const table = slots(STAND[1]);
  const why = HR.heroReport().why as string;
  /** The rain for whoever stands 6 km up the wind of the tower, under it and 6 km down the wind. */
  const beside = (): number[] => {
    const I = N.RUN.CLOUD_IN;
    const [, , x, z, , ax, az] = stood();
    const out = [-6000, 0, 6000].map((d) => {
      I.camX = x + d * ax;
      I.camZ = z + d * az;
      at(N, mid);
      return rained(N)[0];
    });
    I.camX = CAM[0];
    I.camZ = CAM[2];
    at(N, mid);
    return out;
  };
  const wetOurs = beside();
  ok(never === 0 && asked === 1 && HR.HERO_WANT[0] === 1 && HR.HERO_NOW[0] === 0 && plain[0] === 2 && /our own storm stands/.test(why), `with no shape file the weather's storm comes all the same, as our own ("${why}")`);
  // A slider moved asks nothing again; the switch does.
  R.renderer = {};
  R.touch();
  debug({ tune: { hero: { carving: 0.2 } } });
  await later();
  const quiet = asked;
  there = true;
  debug({ tune: { hero: { carving: 0.15 } } });
  await arrive('dantooine', mid);
  HR.HERO_RUN.landed = 1;
  at(N, mid);
  console.info = info;
  const worn = slots(STAND[1]);
  // (Its minutes, last in the row, are worked back from its age, so they are the same but for the last bits of that sum.)
  const now = stood();
  ok(quiet === 1 && asked === 2 && HR.HERO_NOW[0] === 1 && differ(now.slice(0, 8), plain.slice(0, 8)) === 0 && Math.abs(now[8] - plain[8]) < 1e-9 && differ(worn, table) === 0, 'with one it wears it, at the same place, age and axis to the bit, and every storm round it the same; a file that is not there is asked for once an arrival and at no slider\'s move');
  const wetMade = beside();
  ok(differ(wetMade, wetOurs) === 0 && wetOurs[2] > 0.3 && wetOurs[1] < 0.3 * wetOurs[2] && wetOurs[0] < 0.3 * wetOurs[2], `and its rain comes down 6 km down the wind with the file or without it, to the bit: ${wetOurs.map((v) => v.toFixed(2)).join(', ')} for whoever stands 6 km up the wind, under the tower and 6 km down the wind`);
  // A world with no chance of one: neither wanted nor asked for, the shape kept for the way back; and nothing where the clouds are off.
  await arrive('tatooine', NOW);
  const other = [HR.HERO_WANT[0], asked, HR.HERO_RUN.number];
  CLOUD_DRAW.want = false;
  HR.HERO_RUN.number = 0;
  attach(N, 'dantooine', mid);
  R.renderer = {};
  const offAsk = R.bigStormsWanted(true);
  R.renderer = null;
  HR.HERO_RUN.number = 1;
  CLOUD_DRAW.want = want;
  ok(other.join() === '0,2,1' && offAsk === null && asked === 2, 'a world that can have none asks for nothing and keeps the shape loaded for the way back, and with the clouds off none is asked for');
  // The room the light bake keeps for one: none while none is near in time, though this world may bring one and its shape is loaded; from hours before its birth, and then
  // for good there; and none on a world that brings none.
  const { BAKE_ROOM } = await load(NEW, 'sky/clouds/cloudBake.ts');
  attach(N, 'dantooine', storm.born - 6.5 * H);
  R.bigStormsWanted();
  const hours = [-6.5, -6.1, -5.9, 0.9, 3.5].map((h) => {
    at(N, storm.born + h * H);
    return `${BAKE_ROOM[0]}`;
  });
  ok(hours.join() === '0,0,1,1,1' && HR.HERO_WANT[0] === 1, `the light's own frame is as it is without big storms while none is due within six hours, though the shape is here and its programs are made; from then on it keeps room for one, through its life and after (${hours.join()})`);
  const room: number[] = [];
  attach(N, 'dantooine', storm.born - 5 * H);
  for (const chance of [0, 1, 0]) {
    debug({ tune: { hero: { chance } } });
    at(N, storm.born - 5 * H);
    room.push(BAKE_ROOM[0]);
  }
  attach(N, 'dantooine', storm.born - 5 * H);
  debug({ tune: { hero: { chance: 0 } } });
  at(N, storm.born - 5 * H);
  room.push(BAKE_ROOM[0]);
  ok(room.join() === '0,1,1,0', `five hours before a birth it is the chance that makes the room, which is then kept while the player stays, and none is made for a shape left loaded from another world (${room.join()})`);
  // What the rule and the console's look take for granted of its life, on every world that brings one, whose skies are not equally high.
  {
    const HE = await load(NEW, 'sky/clouds/cloudHero.ts');
    const stand = { layer: 0, x: 0, z: 0, base: 900, ceiling: 11_000, over: 800, ax: 1, az: 0, seed: 0.3, cut: 0.4, scale: 1 };
    const lifeAt = (share?: number): Any => {
      if (share !== undefined) HERO_AGE[0] = share;
      const life = { ...HE.HERO_GROWN };
      HE.heroLifeInto(stand, PACKED.head, life);
      return life;
    };
    const least: string[] = [];
    let bad = 0;
    let common = 0;
    for (const id of Object.keys((await load(NEW, 'sky/clouds/cloudClimate.ts')).CLOUD_CLIMATES)) {
      if (!rainsOn(id).includes(true)) continue;
      const s = HB.bigStormAfter(ruleOf(id), NOW);
      attach(N, id, s.grown - 90);
      at(N, s.grown - 90);
      if (STAND[0] !== 2) bad++;
      if (id === 'taanab') common = N.TB.STORM_LIST_N[0] - (N.TB.STORM_HERO[0] >= 0 || Math.hypot(stood()[2] - CAM[0], stood()[3] - CAM[2]) < N.TB.LIST_REACH[0] ? 1 : 0);
      const life = lifeAt();
      const [, meets, rains] = HERO_AGE;
      // (The anvil at its rim: a hair before the part of its life it spreads in is over.)
      const rim = lifeAt(meets + 0.4 * (rains - meets) - 1e-9).reveal;
      const out = life.reveal / rim;
      if (!(life.lid >= stand.ceiling + stand.over - 1e-6) || !(out >= 0.9)) bad++;
      least.push(`${id} ${(100 * out).toFixed(0)}%`);
      // And from its rain's first moment to its last it is the full-grown storm.
      for (const t of [s.grown + 1, s.rainsOut - 1]) {
        at(N, t);
        const at0 = lifeAt();
        if (!Object.keys(HE.HERO_GROWN).every((k) => k === 'hours' || Object.is(at0[k], HE.HERO_GROWN[k]))) bad++;
      }
    }
    ok(bad === 0 && least.length === 10, `on every world where it rains the next one is there; where the console's look puts the clock, just before its rain, its top stands at the ceiling and its anvil is all but out (${least.join(', ')}), and from the rain's first moment to its last it is full grown on each`);
    ok(common === 0, `and Taanab's stands in a storm deck that brings no storm of our own (${common})`);
  }

  // The pass's half, over stand-ins for the card.
  const MA = await load(NEW, 'sky/clouds/cloudMarch.ts');
  const T = await load(NEW, 'sky/clouds/cloudTune.ts');
  CLOUD_DRAW.want = true;
  attach(N, 'dantooine', storm.born - 5 * H);
  at(N, storm.born - 5 * H);
  R.bigStormsWanted();
  let started = 0;
  let settled = true;
  let built: (() => void) | null = null;
  const pass: Any = Object.create(MA.GpuCloudPass.prototype);
  Object.assign(pass, { renderer: { backend: { device: { limits: {} } } }, heroSet: null, heroNext: null, heroQueued: false, heroLast: false, heroSince: 2, readsNext: null, landed: false, reads: 6, bakeKey: 3, drewLast: true, building: new Promise<void>((done) => (built = done)), build: () => {}, noise: null, rn: null, bakeSettled: () => settled, dropHero: () => {}, startHeroLater: () => { pass.heroQueued = false; pass.startHero(); }, startHero: () => { started++; pass.heroNext = { number: 1, reads: 6, bake: 3, shape: HR.HERO_RUN.shape, landed: false }; } });
  HR.HERO_RUN.landed = 0;
  const behind = pass.heroBehindScreen();
  await later();
  const early = started;
  const waits: boolean[] = [pass.heroSettled()];
  pass.landed = true;
  pass.building = null;
  (built as unknown as () => void)();
  await behind;
  waits.push(pass.heroSettled());
  pass.heroNext.landed = true;
  waits.push(pass.heroSettled());
  pass.followHero();
  waits.push(pass.heroSettled());
  pass.heroSince = 2;
  settled = false;
  waits.push(pass.heroSettled());
  settled = true;
  ok(STAND[0] === 0 && early === 0 && started === 1 && waits.every((w) => !w) && pass.heroSettled() && HR.HERO_RUN.landed === 1, 'with none alive and none stood, its programs are made all the same as the world loads, begun once the clouds\' own are laid out, and the screen waits until they have landed, a frame has taken them and the light is whole');
  // Another quality's, behind its own notice; the Effects switch's new pass; and a world that brings none, where nothing waits and nothing is made.
  pass.reads = 4;
  let up = false;
  const curtain = pass.heroReady().then(() => (up = true));
  pass.followHero();
  await later(45);
  const held = !up;
  pass.heroSet = { number: 1, reads: 4, bake: 3, shape: HR.HERO_RUN.shape, landed: true };
  await curtain;
  pass.heroSet = null;
  pass.heroNext = null;
  HR.HERO_RUN.landed = 0;
  const ready = pass.readyToDraw();
  await later(45);
  const beginsAt = pass.heroNext !== null && HR.HERO_RUN.landed === 0;
  pass.heroNext.landed = true;
  await ready;
  ok(held && up && beginsAt && pass.heroSet !== null && HR.HERO_RUN.landed === 1, "a quality change's notice waits for them too, and the Effects switch's new picture comes in with them made and taken up");
  // The first of them still on its way, and none before it to draw, as the quality moves.
  pass.heroSet = null;
  pass.heroNext = { number: 1, reads: 4, bake: 3, shape: HR.HERO_RUN.shape, landed: false };
  let through = false;
  const first = pass.heroReady().then(() => (through = true));
  await later(45);
  const waited = !through;
  pass.heroNext.landed = true;
  pass.followHero();
  await first;
  ok(waited && through && pass.heroSet !== null, 'and for the first of them, where none stands yet');
  attach(N, 'tatooine', NOW);
  R.bigStormsWanted();
  at(N, NOW);
  pass.reads = 5;
  started = 0;
  pass.followHero();
  await pass.heroBehindScreen();
  await later();
  ok(started === 0 && pass.heroSettled() && pass.heroSet !== null, 'on a world that can have none nothing of it is made or waited for, and what was made is kept');
  CLOUD_DRAW.want = false;
  attach(N, 'dantooine', NOW);
  R.bigStormsWanted();
  const offClouds = pass.heroSettled();
  CLOUD_DRAW.want = want;
  ok(offClouds && T.CLOUD_READS.storm() === true, 'nor where the clouds are off, or no pass stands');
}

// ------------------------------------------------------------------------------------------------ 7
{
  const run = src('src/sky/clouds/cloudRun.ts');
  const world = src('src/world/world.ts');
  const app = src('src/main.ts');
  const march = src('src/sky/clouds/cloudMarch.ts');
  const step = ['this.big.step();', 'heroAsk();', 'stormTableStep(this.drift.sched, this.drift);'].map((s) => run.indexOf(s));
  ok(step.every((v, i) => v > 0 && (i === 0 || v > step[i - 1])), "a frame puts the weather's storm in the stand before it asks for a shape and before the storm table's step");
  ok(/cl\.run\.attach\(\{[^\n]* rain: this\.weather\.worldRain\(\), /.test(world) && /worldRain\(\): number\[\] \{\n\s*return rainByLevel\(this\.rowsByName\.values\(\), this\.sky\?\.data\.blocks \?\? \[\], this\.levels\);/.test(src('src/world/weather.ts')), "the clouds are told which levels rain by the world's whole table, the same for everybody on it");
  ok(/cl\.run\.clockOn = \(minutes\) => this\.weather\.setClock\(\{ skipMinutes: minutes \}\);\n\s*cl\.run\.attach\(/.test(world), "the look at the next one moves the world's own weather clock");
  const settle = app.slice(app.indexOf('while (!BAKE_QUICK.settled()'), app.indexOf('this.checkDriver', app.indexOf('while (!BAKE_QUICK.settled()')));
  ok(/if \(CLOUD_READS\.storm && !CLOUD_READS\.storm\(\)\) \{/.test(settle) && /while \(!CLOUD_READS\.storm\(\) && performance\.now\(\) - tStorm < LOADING_TUNE\.stormWaitMs\) \{\n {8}await new Promise\(\(r\) => setTimeout\(r, 20\)\);\n {8}this\.drawFrame\(\);/.test(settle), 'the loading screen waits for its programs, drawing a frame each time it looks, for no longer than its bound');
  ok(/const shape = this\.bigStormsWanted\(true\);\n\s*if \(this\.warming\) await this\.warming;\n\s*await sheetPicturesSettled\(\);\n\s*if \(shape\) await shape;/.test(run) && /void this\.heroBehindScreen\(\);\n\s*const out: FxWarmItem\[\] = \[\];/.test(march), 'the shape is fetched beside the map as the world loads, and its programs begun where the clouds hand their others to the warm-up');
}

N.RUN.CLOUD_RUN.detach();
console.log(`\ncloudHeroWeather: ${checks} checks passed`);
