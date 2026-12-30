// The kept pictures of the far clouds over time (`src/sky/clouds/cloudKept.ts`): which set stands, which is made, and how one gives way to the next. Every check steps the game's
// own frame with no card, handing it the clocks, the eye and the winds, and drawing each strip it asks for:
//
//   1. the sheet: every patch of the rings stands in it, none on another, its dots square; the rings' distances meet with no gap and nothing twice, the first beginning where the
//      change does; how many dots a degree a sky has by how high its clouds stand
//   2. the eye at rest, on foot, in a speeder, in ships and at the fastest: a set never stands farther from where it was made for, in place or in time, than it may; none is shown
//      before it is whole; what is shown adds to one; no frame is asked for more than the most dots; and one is made at a time
//   3. the eye that starts, stops and turns hard: the same holds within a bound, and what was made for a place the eye will not come to is put aside
//   4. nothing kept where nothing can be: every cloud walked, no cloud at all, another sky, a jump, another hour, a clock too fast, a gap in which no frame was drawn; and all of it
//      walked until the first set is whole, which has all of it from that frame on
//   5. a sky that stands still, seen from where it was seen: one set, and no more made
//   6. storms over the other clouds: the patches they stand in reach up to their tops, wherever round the eye, their rings of heaps and their bases too, however young they are; so
//      many that they do not fit are kept with fewer dots, never left out
//   7. a cloud of a set seen from beside, over or under the place the set was made for is laid where it stands, with no second outline
//   8. a frame allocates nothing
//
// Run: node --expose-gc tools/swg/tests/cloudKeptSets.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import v8 from 'node:v8';
import { TslV, tslMakers, tslRun } from './tslRun.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
register(pathToFileURL(join(ROOT, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [join(ROOT, 'src')], packageBase: join(ROOT, 'package.json') } });
const load = async (p: string): Promise<Any> => await import(pathToFileURL(join(ROOT, 'src', p)).href);
let checks = 0;
const ok = (cond: unknown, msg: string): void => {
  assert.ok(cond, msg);
  checks++;
  console.log(`ok   ${msg}`);
};
const K = await load('sky/clouds/cloudKept.ts');
const B = await load('sky/clouds/cloudBorder.ts');
const T = await load('sky/clouds/cloudStormTable.ts');
const Q = await load('ui/qualityStarts.ts');
const { STORM_TUNE } = await load('sky/clouds/cloudStorm.ts');
// (The storms' ring and base as the table's step works them each frame.)
const STORM_START = { ...STORM_TUNE };
T.stormWideInto();
const { KEPT_IN, KEPT_TUNE, KEPT_SAYS, KEPT_VIEW, KEPT_PIECE, KEPT_LAID, KEPT_LAY, KEPT_SHEET, KEPT_STATE: S } = K;
const { BORDER_IN, BORDER_NOW } = B;
const seat = (s: number, lane: number): number => S.SEATS[s * S.SEAT + lane];

/** The sky and the eye a run steps: 60 frames a second where it does not say another length, a low layer in 9 m/s of wind and a middle one in 21 across it. */
const DT = 1 / 60;
interface Run {
  dt: number;
  now: number;
  tau: number;
  rate: number;
  x: number;
  y: number;
  z: number;
  day: number;
  dayRate: number;
  version: number;
  /** Where the rule asks the next set's border, metres (`cloudHowFar.ts`); the slider's own place where a run says none. */
  border?: number;
}
const run = (): Run => ({ dt: DT, now: 100, tau: 5000, rate: 1, x: 0, y: 2, z: 0, day: 0.4, dayRate: 1 / 7200, version: 3 });
const START = { ...KEPT_TUNE };
ok(START.from === 0 && K.KEPT_TUNE.from === 0 && K.KEPT_VIEW.every((v: number) => v === 0), 'the game starts with every cloud walked and nothing kept');
const fresh = (from = 15): void => {
  K.keptForget();
  Object.assign(KEPT_TUNE, START, { from });
  K.keptDialsTake();
  KEPT_VIEW.fill(0);
  KEPT_SAYS.fill(0);
  KEPT_SAYS[0] = 1;
  T.STORM_LIST_N[0] = 0;
};
const feed = (r: Run): void => {
  KEPT_IN[K.IN_TAU] = r.tau;
  KEPT_IN[K.IN_NOW] = r.now;
  KEPT_IN[K.IN_X] = r.x;
  KEPT_IN[K.IN_Y] = r.y;
  KEPT_IN[K.IN_Z] = r.z;
  KEPT_IN[K.IN_DAY] = r.day - Math.floor(r.day);
  KEPT_IN[K.IN_ANY] = 1;
  KEPT_IN[K.IN_FOOT] = 900;
  KEPT_IN[K.IN_TOP] = 4200;
  KEPT_IN[K.IN_HEAPS] = 5000;
  KEPT_IN[K.IN_VERSION] = r.version;
  KEPT_IN[K.IN_MIDDLE] = 1;
  KEPT_IN[K.IN_BORDER] = r.border ?? KEPT_TUNE.from * 1000;
  const wind = [9, 0, 6, 20];
  KEPT_IN[K.IN_LOW] = wind[0] * r.tau;
  KEPT_IN[K.IN_LOW + 1] = wind[1] * r.tau;
  KEPT_IN[K.IN_LOW + 2] = wind[0];
  KEPT_IN[K.IN_LOW + 3] = wind[1];
  KEPT_IN[K.IN_MID] = wind[2] * r.tau;
  KEPT_IN[K.IN_MID + 1] = wind[3] * r.tau;
  KEPT_IN[K.IN_MID + 2] = wind[2];
  KEPT_IN[K.IN_MID + 3] = wind[3];
};
interface Seen {
  /** The worst any shown set stood off its place, as a share of what it may, and off its moment, seconds. */
  off: number;
  time: number;
  /** The least the shares shown add to once a set was whole, and the most. */
  least: number;
  most: number;
  dots: number;
  begun: number;
  lets: number;
  early: number;
  both: number;
}
const seen = (): Seen => ({ off: 0, time: 0, least: 9, most: 0, dots: 0, begun: 0, lets: S.NOW[S.N_LETS], early: 0, both: 0 });
/** One frame of the game: the inputs, the step, the strip drawn. */
const frame = (r: Run, o: Seen, draw = true): void => {
  feed(r);
  const was = S.NOW[S.N_SETS];
  K.keptStep();
  const got = S.NOW[S.N_SETS] - was;
  if (got > 1) o.both++;
  o.begun += got;
  let sum = 0;
  for (let s = 0; s < 2; s++) {
    const share = seat(s, S.S_SHARE);
    sum += share;
    if (!(share > 0)) continue;
    if (!(seat(s, S.S_WHOLE) > 0.5)) o.early++;
    const by = KEPT_TUNE.from / 15;
    const aside = Math.hypot(r.x - seat(s, S.S_X), r.z - seat(s, S.S_Z)) / (1000 * by);
    const up = Math.abs(r.y - seat(s, S.S_Y)) / (500 * by);
    // (Weighed by its share: a set all but gone may be far off.)
    o.off = Math.max(o.off, share * Math.max(aside, up));
    o.time = Math.max(o.time, share * Math.abs(r.tau - seat(s, S.S_TAU)));
  }
  if (sum > 0) {
    o.least = Math.min(o.least, sum);
    o.most = Math.max(o.most, sum);
  }
  let dots = 0;
  while (KEPT_PIECE[0] > 0.5) {
    dots += KEPT_PIECE[5] * KEPT_PIECE[6];
    if (!draw) break;
    K.keptPieceDrawn();
  }
  o.dots = Math.max(o.dots, dots);
  r.now += r.dt;
  r.tau += r.dt * r.rate;
  r.day += r.dt * r.dayRate;
};

const SECTOR = (2 * Math.PI) / K.KEPT_SECTORS;
/** The row the laying reads for the patch of ring `r` and sector `k` of the set in seat `s`. */
const patchAt = (s: number, r: number, k: number): number => (s * K.KEPT_LAY_ROWS + K.KEPT_LAY_PATCHES + r * K.KEPT_SECTORS + k) * 4;

// ---------------------------------------------------------------- 1. the sheet
{
  fresh();
  let apart = true;
  let within = true;
  let meets = true;
  for (const [near, far, from, width] of [[17, 12, 15, 0.2], [12, 12, 10, 0.1], [18, 17, 30, 0.4], [6, 4, 20, 0.2]]) {
    Object.assign(KEPT_TUNE, { dots: near, dotsFar: far, from, width });
    K.keptSheetLay();
    within &&= KEPT_SHEET[0] <= 8192;
    // Storms at every distance, so every kind of tile is there.
    T.STORM_LIST_N[0] = 0;
    for (let i = 0; i < 5; i++) storm(16000 + 12000 * i, 0.3 + 1.1 * i, 11000);
    const r = run();
    const o = seen();
    K.keptForget();
    KEPT_SAYS[0] = 1;
    const strips: number[][] = [];
    for (let i = 0; i < 2000 && strips.length < 100000; i++) {
      feed(r);
      K.keptStep();
      while (KEPT_PIECE[0] > 0.5) {
        if (KEPT_PIECE[1] === 0) strips.push([...KEPT_PIECE]);
        K.keptPieceDrawn();
      }
      r.now += DT;
      r.tau += DT;
      if (seat(0, S.S_WHOLE) > 0.5) break;
    }
    const owner = new Uint8Array(KEPT_SHEET[0] * KEPT_SHEET[1]);
    for (const p of strips) {
      for (let y = p[4]; y < p[4] + p[6]; y++) {
        for (let x = p[3]; x < p[3] + p[5]; x++) {
          const at = y * KEPT_SHEET[0] + x;
          if (x < 0 || y < 0 || x >= KEPT_SHEET[0] || y >= KEPT_SHEET[1]) within = false;
          else if (++owner[at] > 1) apart = false;
        }
      }
    }
    const ends = [0, 1, 2].map((q) => strips.find((p) => p[10] === q)!);
    meets &&= ends[0][14] === from * 1000 * (1 - width) && ends[0][18] === ends[0][14] && ends[0][19] === from * 1000 && ends[0][15] === ends[1][14] && ends[1][15] === ends[2][14] && ends[2][15] === 80000 && ends[1][18] < 0 && ends[2][19] < 0;
    // All the way round each ring, once: every strip begins at the bearing the last left off at, and a patch's guards stand on the dots of the patches beside it.
    for (let q = 0; q < 3; q++) {
      const own = strips.filter((p) => p[10] === q);
      const a = own[0][9];
      let at = -Math.PI - a;
      let in24 = 0;
      for (const p of own) {
        if (Math.abs(p[7] - at) > 1e-9) meets = false;
        at = p[7] + p[5] * a;
        in24 += p[5];
        if (Math.abs(in24 * a - SECTOR - 2 * a) < 1e-9) {
          at -= 2 * a;
          in24 = 0;
        }
        // (Each row of a ring at one height whichever patch it is in, as far from the next as its columns are.)
        if (p[9] !== a || Math.abs((((p[8] - own[0][8]) / a) % 1 + 1.5) % 1 - 0.5) > 1e-6) meets = false;
      }
      if (Math.abs(at + a - Math.PI) > 1e-9 || in24 !== 0) meets = false;
    }
    void o;
  }
  T.STORM_LIST_N[0] = 0;
  ok(within && apart, 'every strip of a set stands in the sheet and on no other, at four settings of the dots and the border, storms standing over the rings');
  ok(meets, 'the three rings\' distances meet with nothing between them and nothing twice, the first takes the clouds over where the walk lets them go, the last ends at 80 km; each is whole all the way round, its dots square and its rows at one height');
  // The dots a sky is kept by: all that are asked for where its clouds stand low, fewer where they stand to 10 km all round, in the same sheet.
  const dotsAt = (top: number, storms = 0): number => {
    fresh();
    K.keptSheetLay();
    for (let i = 0; i < storms; i++) storm(14000 + 2000 * i, -3 + 1.1 * i, 13000);
    const r = run();
    for (let i = 0; i < 6; i++) {
      feed(r);
      KEPT_IN[K.IN_TOP] = top;
      K.keptStep();
      r.now += DT;
    }
    // (A first set that would take long has half of them.)
    return seat(0, S.S_SHARP) * (seat(0, S.S_HALF) > 0.5 ? 2 : 1);
  };
  const got = [dotsAt(3300), dotsAt(3300, 4), dotsAt(10000), dotsAt(14000)];
  ok(got[0] === 17 && got[1] > 12 && got[2] >= 13.6 && got[2] < 17 && got[3] > 11, `clouds up to 3.3 km are kept at ${got[0]} dots a degree, with four storms of 13 km among them at ${got[1].toFixed(1)}, up to 10 km at ${got[2].toFixed(1)} and up to 14 km at ${got[3].toFixed(1)}`);
  // What the two sheets take of the card's memory by the quality: half at Low. A number set by hand stands through a change of quality.
  fresh();
  const by = ['low', 'medium', 'high', 'ultra'].map((name) => {
    Q.standAtQuality(name);
    K.keptSheetLay();
    return Math.round((KEPT_SHEET[2] * 32) / 1e6);
  });
  Q.standAtQuality('high');
  const start = KEPT_TUNE.dots;
  K.tuneKept({ dots: 14 });
  Q.standAtQuality('low');
  const held = KEPT_TUNE.dots;
  K.KEPT_STARTS.free('dots');
  const freed = KEPT_TUNE.dots;
  Q.standAtQuality('high');
  K.keptSheetLay();
  ok(by.join() === '101,202,202,202' && start === 17 && held === 14 && freed === 12 && KEPT_TUNE.dots === 17, `the two sheets are ${by.join(', ')} MB at Low, Medium, High and Ultra (12 dots a degree and 17); set by hand the dots stand whatever the quality, and let go of they are the quality's again`);
}

// ---------------------------------------------------------------- 2. at every speed
{
  const rows: string[] = [];
  for (const from of [15, 10, 30]) {
    for (const v of [0, 6, 30, 140, 300, 399]) {
      fresh(from);
      K.keptSheetLay();
      const r = run();
      // (Through the first set and the one after it: an eye that was still a moment ago.)
      const warm = seen();
      while (S.NOW[S.N_SETS] - S.NOW[S.N_ASIDE] < 3 && r.now < 300) {
        frame(r, warm);
        r.x += v * DT * 0.8;
        r.z += v * DT * 0.6;
      }
      assert.equal(warm.early, 0);
      const o = seen();
      let rates = 0;
      const from0 = S.NOW[S.N_SETS];
      const t0 = r.now;
      for (let i = 0; i < 60 * 120; i++) {
        frame(r, o);
        r.x += v * DT * 0.8;
        r.z += v * DT * 0.6;
      }
      rates = (S.NOW[S.N_SETS] - from0) / (r.now - t0);
      // (Where a strip a frame takes longer than the set's own time for its making, the set stands that much longer and is off by that much more: the most dots a frame come first.)
      const late = Math.max(1, (seat(0, S.S_STRIPS) * DT) / S.NOW[S.N_MAKE]);
      rows.push(`${from} km ${v} m/s: a set every ${(1 / rates).toFixed(1)} s${late > 1 ? `, its making ${late.toFixed(2)} times as long as asked` : ''}, off by ${o.off.toFixed(2)} and ${o.time.toFixed(1)} s, ${o.dots} dots at most`);
      assert.ok(o.early === 0 && o.both === 0 && S.NOW[S.N_LETS] === o.lets, `${from} km ${v} m/s`);
      assert.ok(Math.abs(o.least - 1) < 1e-12 && Math.abs(o.most - 1) < 1e-12, `${from} km ${v} m/s adds to ${o.least} to ${o.most}`);
      assert.ok(o.off < 1.05 * late, `${from} km ${v} m/s off by ${o.off}`);
      assert.ok(o.time < 8.8 * (from / 15) * 1.05, `${from} km ${v} m/s off its moment by ${o.time}`);
      assert.ok(o.dots <= KEPT_TUNE.cap, `${from} km ${v} m/s: ${o.dots} dots in a frame`);
      checks++;
    }
  }
  console.log(rows.map((x) => `     ${x}`).join('\n'));
  ok(true, 'at 0, 6, 30, 140, 300 and 399 m/s, the border at 10, 15 and 30 km: each set is whole before it is shown, what is shown adds to one, one is made at a time, none is off by more than it may be');
  // Slow frames, whose sets take longer to make and stand longer: none is ever let go of for its age, at any speed, nor where the clouds' clock runs three times as fast, nor when frames of two seconds fall among them.
  const slow: string[] = [];
  for (const [fps, v, rate, gap] of [[25, 0, 1, 0], [20, 6, 1, 0], [20, 300, 1, 0], [10, 0, 1, 0], [25, 0, 3, 0], [10, 0, 2, 0], [60, 0, 1, 2], [20, 140, 1, 2]]) {
    fresh();
    K.keptSheetLay();
    const r = run();
    r.dt = 1 / fps;
    r.rate = rate;
    const o = seen();
    for (let i = 0; i < fps * 120; i++) {
      const was = r.dt;
      if (gap > 0 && i % 407 === 200) r.dt = gap;
      frame(r, o);
      r.x += v * r.dt;
      r.dt = was;
    }
    slow.push(`${fps} a second, ${v} m/s${rate > 1 ? `, the clock ${rate} times as fast` : ''}${gap > 0 ? `, some of ${gap} s` : ''}: ${o.begun > 0 ? `off its moment by ${o.time.toFixed(1)} s` : 'none made, every cloud walked'}`);
    // (At 300 m/s the eye would have left a set's place before it is whole.)
    assert.ok(S.NOW[S.N_LETS] === 0 && o.early === 0 && o.least > 1 - 1e-12 && (o.begun > 5 || (v === 300 && o.begun === 0)), `${slow[slow.length - 1]}, begun ${o.begun}, let go ${S.NOW[S.N_LETS]} times`);
  }
  console.log(slow.map((x) => `     ${x}`).join('\n'));
  ok(true, 'and in slow frames, down to ten a second, with a clock three times as fast and with frames of two seconds among them: no set is let go of for its age');
}

// ---------------------------------------------------------------- 3. starts, stops and turns
{
  const legs: [string, (t: number) => [number, number, number]][] = [
    ['starts at 300 m/s and stops dead, every ten seconds', (t) => (Math.floor(t / 10) % 2 === 0 ? [300, 0, 0] : [0, 0, 0])],
    ['turns about at 220 m/s every seven seconds', (t) => (Math.floor(t / 7) % 2 === 0 ? [220, 0, 0] : [-220, 0, 0])],
    ['turns a quarter at 399 m/s every five seconds', (t) => [[399, 0, 0], [0, 0, 399], [-399, 0, 0], [0, 0, -399]][Math.floor(t / 5) % 4] as [number, number, number]],
    ['climbs and dives at 100 m/s', (t) => [120, Math.floor(t / 12) % 2 === 0 ? 100 : -100, 0]],
  ];
  for (const [what, way] of legs) {
    fresh();
    const r = run();
    r.y = 900;
    const o = seen();
    for (let i = 0; i < 60 * 180; i++) {
      frame(r, o);
      const v = way(r.now);
      r.x += v[0] * DT;
      r.y += v[1] * DT;
      r.z += v[2] * DT;
    }
    console.log(`     ${what}: off by ${o.off.toFixed(2)} at the worst, ${S.NOW[S.N_ASIDE]} of ${S.NOW[S.N_SETS]} sets put aside, let go ${S.NOW[S.N_LETS]} times`);
    assert.ok(o.early === 0 && o.both === 0 && o.most < 1 + 1e-12, what);
    assert.ok(o.off < 2.25 && S.NOW[S.N_LETS] === 0, `${what}: off by ${o.off}`);
    checks++;
  }
  ok(true, 'an eye that starts, stops, turns about, turns a quarter or climbs and dives hard never sees a set more than some twice as far off as it may be, none before it is whole, and the walk never has to step in');
}

// ---------------------------------------------------------------- 4. nothing kept where nothing can be
{
  const settled = (): Run => {
    fresh();
    const r = run();
    const o = seen();
    for (let i = 0; i < 60 * 30; i++) frame(r, o);
    assert.ok(KEPT_LAID[0] === 1 && BORDER_IN[4] + BORDER_IN[7] > 0.999);
    return r;
  };
  const all = (): boolean => KEPT_LAID[0] === 0 && BORDER_IN[4] === 0 && BORDER_IN[7] === 0;
  const one = seen();
  let good = true;
  const tries: [string, (r: Run) => void][] = [
    ['all of them walked', () => ((KEPT_TUNE.from = 0), K.keptDialsTake())],
    ['another sky', (r) => void (r.version += 1)],
    ['a jump of four kilometres', (r) => void (r.x += 4000)],
    ['another hour', (r) => void (r.day += 0.1)],
    ['a clock ten times as fast', (r) => void (r.rate = 10)],
    ['pictures that cannot be drawn', () => void (KEPT_SAYS[0] = 0)],
  ];
  const says: string[] = [];
  for (const [what, make] of tries) {
    const r = settled();
    make(r);
    let after = -1;
    for (let i = 0; i < 90; i++) {
      frame(r, one, false);
      if (all()) {
        after = i;
        break;
      }
    }
    good &&= after >= 0 && after <= (what.startsWith('a clock') ? 60 : 0);
    says.push(`${what} (${K.keptReport().letGo?.last ?? K.keptReport().sets})`);
  }
  ok(good, `every cloud is walked again at once at ${says.join(', ')}`);
  // A sky with no cloud to keep.
  const r = settled();
  feed(r);
  KEPT_IN[K.IN_ANY] = 0;
  K.keptStep();
  ok(all() && KEPT_PIECE[0] === 0, 'and in a sky with no cloud nothing is kept and nothing is made');
  // A whole storm put there by hand, or taken away: walked at once, and the next set begun once the light has been over it, not before; in a sky that stands still as in one that moves.
  for (const rate of [1, 0]) {
    const w = settled();
    w.rate = rate;
    if (rate === 0) w.dayRate = 0;
    const sets = S.NOW[S.N_SETS];
    K.keptStormJumped(4);
    let before = true;
    let begun = -1;
    for (let i = 0; i < 60 * 5 && begun < 0; i++) {
      frame(w, one, false);
      if (S.NOW[S.N_SETS] > sets) begun = i;
      before &&= all();
    }
    ok(before && begun >= 60 * 4 - 2 && begun <= 60 * 4 + 2 && K.keptReport().letGo.last === 'a storm was put there or taken away', `a storm put there by hand${rate === 0 ? ', the clock held' : ''}: every cloud is walked at once, and the next set is begun after the light's ${(begun / 60).toFixed(1)} s`);
    w.rate = 1;
  }
  // The first set: every cloud walked until it is whole, and all of the far sky its own from the frame after, so no frame has a share of the pictures and a share of the walk.
  const first = (q: Run): { made: number; parts: number; off: number; next: number } => {
    const o = { made: -1, parts: 0, off: 0, next: -1 };
    for (let i = 0; i < 60 * 20 && o.next < 0; i++) {
      const whole = seat(0, S.S_WHOLE) > 0.5 || seat(1, S.S_WHOLE) > 0.5;
      const at = q.tau;
      frame(q, one);
      const laid = BORDER_IN[4] + BORDER_IN[7];
      if (whole ? laid !== 1 : laid !== 0) o.parts++;
      if (laid === 1 && o.made < 0) {
        o.made = i;
        o.off = at - seat(S.NOW[S.N_SEAT] === 0 ? 1 : 0, S.S_TAU);
      }
      if (S.NOW[S.N_PHASE] === S.PHASE.EASING) o.next = at - seat(S.NOW[S.N_SEAT] === 0 ? 1 : 0, S.S_TAU);
    }
    return o;
  };
  fresh();
  K.keptSheetLay();
  const q = first(run());
  ok(q.parts === 0 && q.made > 20 && q.made < 200 && Math.abs(q.off + q.next) < 0.1, `every cloud is walked until the first set is whole (${(q.made / 60).toFixed(1)} s), and from the next frame on it has all of the far sky, never a share of it; it is right in the middle of the time it stands alone (${(-q.off).toFixed(1)} s before its moment as it comes, ${q.next.toFixed(1)} after as the next begins to take over)`);
  // No frame drawn for a while (a tab put behind, a menu that holds the game), the clouds' clock and the day going on: what was kept is of another sky by then. In whichever part of
  // its life a set was, every cloud is walked at once, and the first set of the new sky is as right as the first of all. A stop of a second or two is nothing.
  let worst = 0;
  let late = 0;
  let tried = 0;
  for (const gap of [60, 600])
    for (let part = 0; part < 12; part++) {
      const w = settled();
      for (let i = 0; i < part * 44; i++) frame(w, one);
      w.now += gap;
      w.tau += gap;
      w.day += gap / 7200;
      const lets = S.NOW[S.N_LETS];
      frame(w, one);
      assert.ok(all() && S.NOW[S.N_LETS] === lets + 1, `after ${gap} s with no frame (${part}): ${K.keptReport().letGo.last}`);
      const f = first(w);
      worst = Math.max(worst, f.parts, Math.abs(f.off), f.next);
      late = Math.max(late, f.made / 60);
      tried++;
    }
  ok(worst < 2 && tried === 24, `after one minute and ten with no frame drawn, twelve moments of the sets' lives tried: every cloud is walked at once ("${K.keptReport().letGo.last}"), and the new sky's first set has it all ${late.toFixed(1)} s later, never more than ${worst.toFixed(1)} s off its moment while it stands alone`);
  // The clock alone put forward, the hour as it was; and a set that is held stays, however old.
  const w = settled();
  w.tau += 30;
  frame(w, one);
  const alone = all() && K.keptReport().letGo.last === "the clouds' clock went on without it";
  const h = settled();
  KEPT_VIEW[1] = 1;
  h.tau += 30;
  for (let i = 0; i < 60; i++) frame(h, one);
  ok(alone && KEPT_LAID[0] === 1, "the clouds' clock alone half a minute on, the hour the same: walked at once too; and a set that is held is not let go of for its age");
  KEPT_VIEW[1] = 0;
}

// ---------------------------------------------------------------- 4b. a border that moves by itself (`cloudHowFar.ts` says where to)
{
  // A set has the border it was made for as long as it lives: another place asked for comes with the next set, which has all of the far sky at once, so between two borders the walk never has a share.
  fresh();
  const r = run();
  const o = seen();
  for (let i = 0; i < 60 * 30; i++) frame(r, o);
  const lets = S.NOW[S.N_LETS];
  const made = S.NOW[S.N_SETS];
  r.border = 10000;
  const own = new Map<number, Set<number>>();
  let least = 9;
  let after = -1;
  let two = 0;
  let eased = 0;
  for (let i = 0; i < 60 * 40; i++) {
    frame(r, o);
    B.borderStep();
    let sum = 0;
    for (let s = 0; s < 2; s++) {
      if (!(seat(s, S.S_SHARE) > 0)) continue;
      sum += seat(s, S.S_SHARE);
      const id = seat(s, S.S_TAU);
      // (Its own end as the walk is handed it, nought standing for the one asked of both.)
      own.set(id, (own.get(id) ?? new Set()).add(BORDER_IN[8 + s] > 0 ? BORDER_IN[8 + s] : BORDER_IN[0]).add(seat(s, S.S_FROM)));
    }
    least = Math.min(least, sum);
    if (seat(0, S.S_SHARE) > 0 && seat(1, S.S_SHARE) > 0) {
      eased++;
      if (seat(0, S.S_FROM) !== seat(1, S.S_FROM)) two++;
    }
    if (after < 0 && seat(0, S.S_SHARE) + seat(1, S.S_SHARE) > 0 && [0, 1].every((s) => !(seat(s, S.S_SHARE) > 0) || seat(s, S.S_FROM) === 10000)) after = i / 60;
  }
  const ends = [...own.values()].map((e) => [...e]);
  ok(Math.abs(least - 1) < 1e-9 && S.NOW[S.N_LETS] === lets && ends.every((e) => e.length === 1) && ends.some((e) => e[0] === 15000) && ends.some((e) => e[0] === 10000) && after > 1 && after < 20, `the border asked nearer, 10 km for 15: no set is let go of, ${ends.length} sets come and go, each with the one border it was made for, and all of the far sky is at the new one ${after.toFixed(1)} s on`);
  ok(two === 0 && eased > 60, `two sets with two borders never share the far sky (${two} frames; two with the same one do, ${eased} frames)`);
  ok(S.NOW[S.N_SETS] - made >= 3 && o.both === 0 && o.early === 0, 'sets come at the pace they came at before, one made at a time, none shown before it is whole');
  // Pictures that no longer pay: what is made is used up and no other begun; and none is begun where none stands.
  // (Asked while the one that stands is not yet at its moment, more than half a second of it.)
  for (let i = 0; i < 60 * 60 && ![0, 1].some((s) => seat(s, S.S_SHARE) > 0.9999 && seat(s, S.S_TAU) > KEPT_IN[K.IN_TAU] + 0.5); i++) frame(r, o);
  const sets = S.NOW[S.N_SETS];
  r.border = 0;
  let gone = -1;
  let begun = 0;
  let turned = 0;
  let share = 1;
  for (let i = 0; i < 60 * 60; i++) {
    const was = S.NOW[S.N_SETS];
    frame(r, o);
    begun += S.NOW[S.N_SETS] - was;
    const sum = seat(0, S.S_SHARE) + seat(1, S.S_SHARE);
    if (gone < 0 && KEPT_LAID[0] === 0) gone = i / 60;
    if (Math.abs(sum - share) > 1e-9) turned++;
    share = sum;
  }
  ok(begun === 0 && S.NOW[S.N_SETS] === sets && gone > 0.4 && gone < 20 && turned === 1 && K.keptReport().letGo.last.startsWith('pictures would cost more'), `and where they no longer pay no set is begun, the one that stands is used up (${gone.toFixed(1)} s) and gives the far sky back to the walk in one frame, at the moment it was made for ("${K.keptReport().letGo.last}")`);
  const strips = KEPT_SAYS[1];
  for (let i = 0; i < 60 * 30; i++) frame(r, o);
  ok(KEPT_SAYS[1] === strips && KEPT_LAID[0] === 0 && KEPT_PIECE[0] === 0, 'after which nothing is made at all');
  r.border = 12000;
  let back = -1;
  for (let i = 0; i < 60 * 10 && back < 0; i++) {
    frame(r, o);
    if (KEPT_LAID[0] === 1) back = i / 60;
  }
  ok(back > 0 && back < 4 && [0, 1].some((s) => seat(s, S.S_SHARE) > 0.5 && seat(s, S.S_FROM) === 12000), `and where they pay again the first set is whole ${back.toFixed(1)} s later, at the place asked for`);
}

// ---------------------------------------------------------------- 5. a sky that stands still
{
  fresh();
  const r = run();
  r.rate = 0;
  r.dayRate = 0;
  const o = seen();
  // (The first is made for a clock that runs, before it is seen that this one stands; the next is right.)
  for (let i = 0; i < 60 * 60; i++) frame(r, o);
  const sets = S.NOW[S.N_SETS];
  const strips = KEPT_SAYS[1];
  for (let i = 0; i < 60 * 120; i++) frame(r, o);
  ok(sets <= 2 && S.NOW[S.N_SETS] === sets && KEPT_SAYS[1] === strips && KEPT_LAID[0] === 1 && Math.abs(o.most - 1) < 1e-12, `the clouds' clock and the day held, seen from one place: ${sets} sets are made, the last stands, and no dot is made after it`);
  for (let i = 0; i < 60 * 10; i++) {
    r.x += 30 * DT;
    frame(r, o);
  }
  ok(S.NOW[S.N_SETS] > 1, 'and the next is made as soon as the eye moves');
  // Held: the set that stands stays, however long.
  fresh();
  const h = run();
  for (let i = 0; i < 60 * 12; i++) frame(h, o);
  KEPT_VIEW[1] = 1;
  for (let i = 0; i < 60 * 12; i++) frame(h, o);
  const held = S.NOW[S.N_SETS];
  for (let i = 0; i < 60 * 40; i++) frame(h, o);
  ok(S.NOW[S.N_SETS] === held && KEPT_LAID[0] === 1, 'a set that is held stands as long as it is held');
}

// ---------------------------------------------------------------- 6. storms over the rows
/** A storm onto the table's list, as its step leaves it: its place from the eye, its top, a tower 6 km wide and an anvil 30 km downwind. */
function storm(far: number, bearing: number, top: number): void {
  const o = T.STORM_LIST_N[0] * T.STORM_LIST_FLOATS;
  T.STORM_LIST.fill(0, o, o + T.STORM_LIST_FLOATS);
  T.STORM_LIST[o + 1] = Math.sin(bearing) * far;
  T.STORM_LIST[o + 2] = Math.cos(bearing) * far;
  T.STORM_LIST[o + 6] = top;
  T.STORM_LIST[o + 7] = 6000;
  T.STORM_LIST[o + 8] = 30000;
  T.STORM_LIST[o + 9] = 8000;
  T.STORM_LIST[o + 10] = 1;
  T.STORM_LIST[o + 11] = 0;
  T.STORM_LIST_N[0] += 1;
}
{
  /** How high the set in seat `s` reaches at a place `far` off the eye toward `bearing`, in the ring that place stands in. */
  const reaches = (s: number, far: number, bearing: number): number => {
    const ring = far < 18450 ? 0 : far < 24450 ? 1 : 2;
    const turn = ((bearing + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    return KEPT_LAY[patchAt(s, ring, Math.min(23, Math.floor(turn / SECTOR))) + 2];
  };
  let all = true;
  let seenHigh = 0;
  for (let b = 0; b < 24; b++) {
    fresh();
    const far = 17000 + 2600 * b;
    const bearing = -Math.PI + 0.13 + b * 0.27;
    storm(far, bearing, 12500);
    // (The eye must have stood a frame for the list to be from it, and the first set is begun once three frames have said how long one takes.)
    const r = run();
    const o = seen();
    for (let i = 0; i < 5; i++) frame(r, o);
    KEPT_VIEW.fill(0);
    // Its tower's near side, its middle and its anvil's far end.
    for (const along of [-6000, 0, 12000, 29000]) {
      const x = Math.sin(bearing) * far + along;
      const z = Math.cos(bearing) * far;
      const d = Math.hypot(x - seat(0, S.S_X), z - seat(0, S.S_Z));
      if (d < 12000 || d > 80000) continue;
      const up = Math.atan2(12500 - 2, d);
      if (!(reaches(0, d, Math.atan2(x, z)) > up)) all = false;
      seenHigh++;
    }
  }
  ok(all && seenHigh > 60, `a storm 12.5 km tall is held up to its top wherever round the eye it stands, 17 to 77 km off, its anvil too (${seenHigh} places)`);
  // The same where the walk lays it: every place of its tower and its anvil, downwind of its place in the map by its height, moved by the warp, as high as the anvil's lid.
  const BASE = 1200;
  const LID = 13100;
  let places = 0;
  /** How many of them stand over their patches, with the layer's lean and its lid told to the plan and without. */
  const over = [0, 0];
  for (let b = 0; b < 24; b++) {
    for (let w = 0; w < 12; w++) {
      fresh();
      const told = w < 6 ? 0 : 1;
      const lx = 0.5 * Math.sin(w * 1.1);
      const lz = 0.5 * Math.cos(w * 1.1);
      K.KEPT_DECKS.fill(0);
      if (told === 0) K.KEPT_DECKS.set([BASE, lx, lz, LID]);
      KEPT_IN[K.IN_WARP] = told === 0 ? 400 : 0;
      const far = 17000 + 2600 * b;
      const bearing = -Math.PI + 0.13 + b * 0.27;
      storm(far, bearing, 12300);
      const r = run();
      const o = seen();
      for (let i = 0; i < 5; i++) frame(r, o);
      const lies = (mx: number, mz: number, y: number): void => {
        const x = Math.sin(bearing) * far + mx + lx * (y - BASE);
        const z = Math.cos(bearing) * far + mz + lz * (y - BASE);
        const d = Math.hypot(x - seat(0, S.S_X), z - seat(0, S.S_Z));
        if (d < 12000 || d > 80000) return;
        if (told === 0) places++;
        if (!(reaches(0, d, Math.atan2(x, z)) > Math.atan2(y - 2, d))) over[told]++;
      };
      for (let a = 0; a < 16; a++) {
        const c = Math.cos((a * Math.PI) / 8);
        const s = Math.sin((a * Math.PI) / 8);
        // The anvil's edge (its half-width across, its lengths down and up the wind), with the warp's most outward, at its lid and a little under; the tower at five heights.
        for (const y of [LID, LID - 3000]) lies(c * ((c > 0 ? 30000 : 8000) + 400), s * 6400, y);
        for (let h = 0; h <= 4; h++) lies(c * 5400 * 0.7, s * 5400 * 0.7, BASE + ((LID - BASE) * h) / 4);
      }
    }
  }
  K.KEPT_DECKS.fill(0);
  KEPT_IN[K.IN_WARP] = 0;
  ok(over[0] === 0 && over[1] > 500 && places > 5000, `and where a wind lays it over by half its height, up to its anvil's lid 800 m over its ceiling: none of ${places} places in six winds stands over its patch, where ${over[1]} would were that not known`);
  // The low cloud round a core, which stands whatever the tower over it has come to: a storm just born has a ring of heaps as high as its layer's own cloud and a broad base, and no
  // anvil. How far out they come is one rule with the table's own (`STORM_WIDE`): every heap that rule lays is within it, and the farthest all but at it.
  let wide = 0;
  for (const [ring, out] of [[8, 1], [5, 0.6], [16, 1.5]]) {
    Object.assign(STORM_TUNE, { ring, ringOut: out });
    T.stormWideInto();
    const rs = 500 * STORM_TUNE.width;
    T.STORM_RING[1] = 2 * rs * out;
    let far0 = 0;
    for (let n = 0; n < 4000; n++) {
      T.STORM_RING[0] = (n * 0.6180339) % 1;
      for (let j = 0; j < ring; j++) {
        T.stormHeapKept(j);
        far0 = Math.max(far0, Math.hypot(T.STORM_RING[2], T.STORM_RING[3]) + T.STORM_FEEDER_SHARE * rs * T.STORM_RING[4]);
      }
    }
    assert.ok(far0 <= T.STORM_WIDE[1] && far0 > 0.97 * T.STORM_WIDE[1], `${ring} heaps, ${out}: ${far0} of ${T.STORM_WIDE[1]}`);
    wide = Math.max(wide, far0);
  }
  Object.assign(STORM_TUNE, STORM_START);
  T.stormWideInto();
  const low = [0, 0, 0];
  for (const [stage, tower, lid] of [[1, 4200, 9000], [1, 7000, 7000], [2, 12300, LID], [3, 9000, LID]])
    for (let b = 0; b < 24; b++)
      for (let w = 0; w < 3; w++) {
        fresh();
        const lx = 0.5 * Math.sin(w * 2.1);
        const lz = 0.5 * Math.cos(w * 2.1);
        K.KEPT_DECKS.fill(0);
        K.KEPT_DECKS.set([BASE, lx, lz, lid]);
        KEPT_IN[K.IN_WARP] = 400;
        const far = 17000 + 2600 * b;
        const bearing = -Math.PI + 0.13 + b * 0.27;
        storm(far, bearing, tower);
        const o4 = (T.STORM_LIST_N[0] - 1) * T.STORM_LIST_FLOATS;
        T.STORM_LIST[o4 + 4] = stage;
        // (No anvil before its top meets the ceiling.)
        if (stage === 1) T.STORM_LIST.fill(0, o4 + 7, o4 + 10);
        const r = run();
        const o = seen();
        for (let i = 0; i < 5; i++) frame(r, o);
        const lies = (part: number, mx: number, mz: number, y: number): void => {
          const x = Math.sin(bearing) * far + mx + lx * (y - BASE);
          const z = Math.cos(bearing) * far + mz + lz * (y - BASE);
          const d = Math.hypot(x - seat(0, S.S_X), z - seat(0, S.S_Z));
          if (d < 12000 || d > 80000) return;
          low[0]++;
          if (!(reaches(0, d, Math.atan2(x, z)) > Math.atan2(y - 2, d))) low[part]++;
        };
        const heaps = Math.min(5000, Math.max(tower, lid));
        const base = BASE + STORM_TUNE.baseHeight * (tower - BASE);
        for (let a = 0; a < 48; a++) {
          const c = Math.cos((a * Math.PI) / 24);
          const s = Math.sin((a * Math.PI) / 24);
          for (const y of [BASE, 0.5 * (BASE + heaps), heaps]) lies(1, c * (T.STORM_WIDE[1] + 400), s * (T.STORM_WIDE[1] + 400), y);
          for (const y of [BASE, base]) lies(2, c * (T.STORM_WIDE[0] + 400), s * (T.STORM_WIDE[0] + 400), y);
        }
      }
  K.KEPT_DECKS.fill(0);
  KEPT_IN[K.IN_WARP] = 0;
  ok(low[0] > 40000 && low[1] === 0 && low[2] === 0, `the ring of heaps round a storm's core, ${(T.STORM_WIDE[1] / 1000).toFixed(1)} km out at the farthest as the table's own rule lays them, and its base of ${(T.STORM_WIDE[0] / 1000).toFixed(1)} km stand within their patches from its birth to its raining out: none of ${low[0]} places over them`);
  // So many that they cannot stand there at their dots.
  fresh();
  for (let i = 0; i < 24; i++) storm(16000 + 500 * i, -3 + 0.25 * i, 13000);
  const r = run();
  const o = seen();
  for (let i = 0; i < 5; i++) frame(r, o);
  const tall = seat(0, S.S_TALL);
  const sharp = seat(0, S.S_SHARP);
  for (let i = 0; i < 60 * 40 && seat(0, S.S_WHOLE) < 0.5; i++) frame(r, o);
  ok(tall >= 24 && sharp < 17 && sharp > 11 && seat(0, S.S_WHOLE) > 0.5 && o.early === 0, `a ring of twenty-four such storms sixteen kilometres off and more raises ${tall} patches, its set is kept at ${sharp.toFixed(1)} dots a degree, and comes to be whole`);
}

// ---------------------------------------------------------------- 7. read from where it was not made
{
  // The laying's own lines, from where a place is found in the sheet to what a look takes of a ring, run over numbers: a set as it is planned, a round cloud in it, the eye elsewhere.
  const src = readFileSync(join(ROOT, 'src', 'sky/clouds/cloudKeptGpu.ts'), 'utf8').replace(/\r/g, '');
  const from = src.indexOf('            const at = vec3(0).toVar(`swgLayAt${tag}`);');
  const last = 'const h = float(1).sub(c.w).toVar(`swgLayH${tag}`);';
  const to = src.indexOf(last);
  assert.ok(from > 0 && to > from, 'the lines of the laying are where this reads them');
  const lines = `${src.slice(from, to + last.length).replace(/: Any|: void| as Any/g, '')}\nreturn h;`;
  const G = await load('sky/clouds/cloudKeptGpu.ts');
  const M = tslMakers(false);
  const one = (f: (...n: number[]) => number) => (...a: (TslV | number)[]): TslV => new TslV([f(...a.map((x) => (typeof x === 'number' ? x : x.n[0])))], false);
  const ops = { k: (v: number) => M.float(v), add: one((a, b) => a + b), sub: one((a, b) => a - b), mul: one((a, b) => a * b), div: one((a, b) => a / b), min: one(Math.min), max: one(Math.max), sin: one(Math.sin), cos: one(Math.cos), sqrt: one(Math.sqrt), atan2: one(Math.atan2) };
  const If = (c: TslV, then: () => void): { Else(f: () => void): void } => {
    if (c.n[0] !== 0) then();
    return { Else: (f) => void (c.n[0] === 0 && f()) };
  };
  const [wide, high] = [KEPT_SHEET[0], KEPT_SHEET[1]];
  const ringAt = (r: number): number => (K.KEPT_LAY_GUESS + r) * 4;
  const four = (i: number): TslV => M.vec4(KEPT_LAY[i], KEPT_LAY[i + 1], KEPT_LAY[i + 2], KEPT_LAY[i + 3]);
  fresh();
  const r = run();
  const o = seen();
  for (let i = 0; i < 5; i++) frame(r, o);
  /** What a dot of ring `ring` holds of a ball round `c`, `radius` wide, seen from the set's own place: how much it hides, and how far off it stands. */
  const dotOf = (ring: number, x: number, y: number, c: number[], radius: number): [number, number] => {
    for (let k = 0; k < K.KEPT_SECTORS; k++) {
      const q = patchAt(0, ring, k);
      const step = KEPT_LAY[q + 1];
      const y0 = Math.floor(KEPT_LAY[q] / 8192);
      const u = (x - (KEPT_LAY[q] - 8192 * y0)) * step;
      if (u < -1e-9 || u > SECTOR + 1e-9 || y < y0 || y - y0 > KEPT_LAY[q + 3]) continue;
      const w = G.keptRingWayOf(G.KEPT_NUM, k * SECTOR + u - Math.PI, KEPT_LAY[q + 2] - (y - y0) * step, { x: 0, y: 0, z: 0 });
      const away = Math.hypot(...c);
      const mid = w.x * c[0] + w.y * c[1] + w.z * c[2];
      const off = Math.acos(Math.min(1, mid / away));
      const hides = Math.min(1, Math.max(0, (Math.asin(radius / away) - off) / step + 0.5));
      return [hides, mid - 0.4 * Math.sqrt(Math.max(0, radius * radius - away * away + mid * mid))];
    }
    return [0, 0];
  };
  /** Looks from `eye` (from the set's place) up and down across the ball: how many see it well outside of where it stands, and how many miss it well inside. */
  const across = (text: string, reads: number, ring: number, eye: number[], c: number[], radius: number): [number, number, number] => {
    const to3 = c.map((v, i) => v - eye[i]);
    const away = Math.hypot(...to3);
    const size = Math.asin(radius / away);
    const bearing = Math.atan2(to3[0], to3[2]);
    const up = Math.asin(to3[1] / away);
    const picture = (page: number) => ({ sample: (p: TslV) => ({ level: () => {
      const [hides, far] = dotOf(ring, p.n[0] * wide, p.n[1] * high, c, radius);
      return page === 0 ? M.vec4(1 - hides, 1 - hides, 1 - hides, 1 - hides) : M.vec4((far / 1000) * hides, 0, 0, 0);
    } }) });
    let ghosts = 0;
    let misses = 0;
    let looks = 0;
    for (const side of [-0.6, 0, 0.6])
      for (let e = up - size - 0.02; e <= up + size + 0.02; e += 0.001) {
        const w = G.keptRingWayOf(G.KEPT_NUM, bearing + (side * size) / Math.cos(up), e, { x: 0, y: 0, z: 0 });
        const off = Math.acos(Math.min(1, (w.x * to3[0] + w.y * to3[1] + w.z * to3[2]) / away));
        const h = tslRun(text, {
          ...M, If, int: (i: number | TslV) => (typeof i === 'number' ? i : Math.trunc(i.n[0])), floor: one(Math.floor), clamp: one((v, a, b) => Math.min(Math.max(v, a), b)), mix: (a: TslV, b: TslV, t: TslV) => a.mul(M.float(1).sub(t)).add(b.mul(t)),
          O: ops, keptRingDotOf: G.keptRingDotOf, keptMeetOf: G.keptMeetOf, KEPT_SECTORS: K.KEPT_SECTORS, KEPT_LAY_PATCHES: K.KEPT_LAY_PATCHES, KEPT_READS: reads, KEPT_THIN: G.KEPT_THIN, SECTOR, TAU: 2 * Math.PI,
          row: (i: TslV | number) => four((typeof i === 'number' ? i : i.n[0]) * 4), base: 0, r: M.float(ring), tag: 'A', picL: picture(0), picD: picture(1), wide: M.float(wide), high: M.float(high),
          dir: M.vec3(w.x, w.y, w.z), eye: M.vec4(eye[0], eye[1], eye[2], 1), now: M.vec4(0, 0, 0, 0), lag: { xy: M.vec2(0, 0), zw: M.vec2(0, 0) }, guess: four(ringAt(ring)),
        }) as TslV;
        looks++;
        if (h.n[0] > 0.5 && off > size + 0.0026) ghosts++;
        if (h.n[0] < 0.5 && off < size - 0.0026) misses++;
      }
    return [ghosts, misses, looks];
  };
  // (And for what it is good for: the same lines let go on from the last dot asked to a place no dot is asked about, two asked and the third one read.)
  const stop = 'if (k + 1 < KEPT_READS)';
  assert.equal(lines.split(stop).length, 2, 'the laying goes on from no dot but one it asks');
  const unasked = lines.replace(stop, 'if (true)');
  const now = [0, 0, 0];
  const before = [0, 0, 0];
  for (const [ring, far, radius] of [[0, 13500, 900], [0, 15000, 1200], [0, 17200, 700], [1, 19600, 1500], [1, 23000, 900], [2, 28000, 1500], [2, 45000, 2500], [2, 66000, 1900]])
    for (const eye of [[0, 480, 0], [300, -480, -500], [-700, 250, 600], [900, 0, 0]])
      for (const bearing of [0.4, -2.2]) {
        const c = [Math.sin(bearing) * far, 2600, Math.cos(bearing) * far];
        across(lines, G.KEPT_READS, ring, eye, c, radius).forEach((v, i) => void (now[i] += v));
        across(unasked, 2, ring, eye, c, radius).forEach((v, i) => void (before[i] += v));
      }
  ok(now[0] === 0 && now[1] === 0 && before[0] > 100, `seen up to 480 m over or under the place it was made for and 900 m aside, a cloud 13 to 66 km off is laid where it stands: of ${now[2]} looks up and down across it none sees it a sixth of a degree outside of itself or misses it as far within, where ${before[0]} would see a second outline were a place read that no dot has answered for`);
}

// ---------------------------------------------------------------- 8. nothing made a frame
{
  const gc = (globalThis as Any).gc as (() => void) | undefined;
  if (gc) {
    fresh();
    for (let i = 0; i < 6; i++) storm(20000 + 9000 * i, i, 12000);
    const r = run();
    r.now += 0.0001;
    const step = (n: number): void => {
      for (let i = 0; i < n; i++) {
        KEPT_IN[K.IN_TAU] += DT;
        KEPT_IN[K.IN_NOW] += DT;
        KEPT_IN[K.IN_X] += 140.5 * DT;
        KEPT_IN[K.IN_LOW] += 9.5 * DT;
        KEPT_IN[K.IN_MID] += 6.5 * DT;
        K.keptStep();
        B.borderStep();
        while (KEPT_PIECE[0] > 0.5) K.keptPieceDrawn();
      }
    };
    feed(r);
    step(40000);
    // What `n` frames leave in the young space, emptied before them: the least of some windows, those with a new set's plan in them kept apart.
    const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')!.space_used_size;
    const window = (n: number): [number, number] => {
      (gc as Any)({ type: 'minor' });
      const sets = S.NOW[S.N_SETS];
      const a = young();
      step(n);
      const made = young() - a;
      return [made, S.NOW[S.N_SETS] - sets];
    };
    const idle = Math.min(...Array.from({ length: 5 }, () => window(0)[0]));
    const got = Array.from({ length: 60 }, () => window(200));
    const own = Math.min(...got.filter((w) => w[1] === 0).map((w) => w[0])) - idle;
    const plan = Math.min(...got.filter((w) => w[1] === 1).map((w) => w[0])) - idle;
    // (Some hundred bytes of it are the measuring's own.)
    ok(own < 800, `a frame of it, a strip drawn or a change of sets under way, makes nothing (${own} bytes in 200 frames)`);
    // (A set's plan is worked once in some seconds, too seldom for the compiler, which leaves a few numbers made in it.)
    ok(plan - own < 6000, `and a new set's plan, once in some seconds, a few numbers (${plan - own} bytes)`);
  } else console.log('     (run with --expose-gc for the frame\'s own making of things)');
}

ok(BORDER_NOW.length === 9 && BORDER_IN.length === 15,'the border is asked and answered by as many numbers as it says');
console.log(`\ncloudKeptSets: ${checks} checks passed`);
