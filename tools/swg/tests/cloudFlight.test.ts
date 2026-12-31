// The kept pictures of the clouds in flight and on a slow frame (`src/sky/clouds/cloudKept.ts`, `cloudHowFar.ts`): a set is made a strip a frame, so a fast eye or a slow frame may leave
// its place before it is whole. Every check steps the game's own code as the run does (`cloudRun.ts`), with no card:
//
//   1. straight on from standing to three times a ship's speed at fifteen to a hundred and forty-four frames a second, the slider near, in the middle and far, and a sky of rain: pictures
//      are there, or nothing is made; never a strip drawn while every cloud is walked, and never a set put aside
//   2. an eye that turns, speeds up and stops: few frames pay for both
//   3. the border goes out for the speed as far as the slider's own place and comes back once the eye is slower
//   4. the dial for it: twice the way, half as often
//   5. the first set on a slow frame: half the dots, more than one strip a frame but no more dots than one may have, a fine one after it; and at a fast one all the dots at once
//   6. a slider dragged is taken up once it stands; the sets that stand are let go of once
//   7. nothing shown past the border hides nothing where no set stands, and at every place of the slider sets do stand
//   8. at the edge of what sets keep up with, on frames as uneven as a screen gives them: sets are begun once and go on, or none is, and hardly one is put aside
//
// Run: node tools/swg/tests/cloudFlight.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
const H = await load('sky/clouds/cloudHowFar.ts');
const B = await load('sky/clouds/cloudBorder.ts');
const { KEPT_IN, KEPT_PIECE, KEPT_SAYS, KEPT_STATE: S, KEPT_TUNE, KEPT_VIEW } = K;
const { FAR_IN, FAR_NOW } = H;
const START = { ...KEPT_TUNE };
const START_NOW = [...FAR_NOW];
const NEAR = S.NEAR;
const shareOf = (seats: Float64Array): number => seats[S.S_SHARE] + seats[S.SEAT + S.S_SHARE];

interface Flight {
  fps: number;
  set: Record<string, number>;
  /** Metres a second along the ground, east and north, at a moment. */
  way: (t: number) => [number, number];
  secs: number;
  /** From when on it is counted. */
  from?: number;
  each?: (t: number, drawn: number, strips: number) => void;
  /** How high the lowest cloud's foot stands (none said: 1,100 m in rain, 900 else). */
  foot?: number;
  /** How long the next frame takes, seconds (none said: all alike), and how far before or behind its place the eye stands in it, seconds of its way. */
  frame?: () => number;
  late?: () => number;
}
interface Told {
  frames: number;
  /** Frames with the far sets there, with the near ones, with a strip drawn, and with a strip drawn while every cloud is walked. */
  far: number;
  near: number;
  strips: number;
  both: number;
  begun: number;
  aside: number;
  /** The nearest and the farthest border that was asked for, and the farthest any far set stood off its place, metres. */
  least: number;
  most: number;
  off: number;
}
const sets = (): number => S.NOW[S.N_SETS] + NEAR.now[S.N_SETS];
const asides = (): number => S.NOW[S.N_ASIDE] + NEAR.now[S.N_ASIDE];
/** One flight, the clouds and the rain as they stand all the while. */
const fly = (o: Flight): Told => {
  const wet = o.set.rain === 1;
  Object.assign(KEPT_TUNE, START, o.set);
  K.keptForget();
  KEPT_VIEW.fill(0);
  KEPT_SAYS.fill(0);
  KEPT_SAYS[0] = 1;
  K.KEPT_GREY[0] = 1;
  K.keptSheetLay();
  FAR_NOW.set(START_NOW);
  let dt = 1 / o.fps;
  let late = 0;
  const told: Told = { frames: 0, far: 0, near: 0, strips: 0, both: 0, begun: 0, aside: 0, least: Infinity, most: 0, off: 0 };
  let [now, tau, x, z] = [100, 5000, 0, 0];
  let [began, put] = [0, 0];
  for (let t = dt; t < o.secs; dt = o.frame?.() ?? dt, t += dt) {
    const [vx, vz] = o.way(t);
    now += dt;
    tau += dt;
    const was = late;
    late = o.late?.() ?? 0;
    x += vx * (dt + late - was);
    z += vz * (dt + late - was);
    const foot = o.foot ?? (wet ? 1100 : 900);
    KEPT_IN.fill(0);
    KEPT_IN[K.IN_TAU] = tau;
    KEPT_IN[K.IN_NOW] = now;
    KEPT_IN[K.IN_X] = x;
    KEPT_IN[K.IN_Y] = 60;
    KEPT_IN[K.IN_Z] = z;
    KEPT_IN[K.IN_DAY] = 0.4;
    KEPT_IN[K.IN_ANY] = 1;
    KEPT_IN[K.IN_FOOT] = foot;
    KEPT_IN[K.IN_TOP] = 4200;
    KEPT_IN[K.IN_HEAPS] = 5000;
    KEPT_IN[K.IN_VERSION] = 3;
    KEPT_IN[K.IN_MIDDLE] = 1;
    KEPT_IN[K.IN_LOW] = 9 * tau;
    KEPT_IN[K.IN_LOW + 2] = 9;
    KEPT_IN[K.IN_MID] = 9 * tau;
    KEPT_IN[K.IN_MID + 2] = 9;
    KEPT_IN[K.IN_LEVEL] = wet ? 4 : 2;
    K.KEPT_CLOCK[0] = now;
    K.keptDialsStep();
    FAR_IN[H.FAR_CLOUD] = 0.8;
    FAR_IN[H.FAR_RAIN] = wet ? 0.9 : 0;
    FAR_IN[H.FAR_TO] = wet ? 4 : 2;
    H.howFarFrame();
    K.keptStep();
    let drawn = 0;
    let strips = 0;
    while (KEPT_PIECE[0] > 0.5) {
      drawn += KEPT_PIECE[5] * KEPT_PIECE[6];
      strips++;
      K.keptPieceDrawn();
    }
    o.each?.(t, drawn, strips);
    if (t < (o.from ?? 0)) {
      began = sets();
      put = asides();
      continue;
    }
    const [f, n] = [shareOf(S.SEATS), shareOf(NEAR.seats)];
    told.frames++;
    if (f > 0.5) told.far++;
    if (n > 0.5) told.near++;
    if (strips > 0) told.strips++;
    if (strips > 0 && f < 0.5) told.both++;
    if (FAR_NOW[0] > 0) told.least = Math.min(told.least, FAR_NOW[0]);
    told.most = Math.max(told.most, FAR_NOW[0]);
    for (let s = 0; s < 2; s++) if (S.SEATS[s * S.SEAT + S.S_SHARE] > 0) told.off = Math.max(told.off, Math.hypot(x - S.SEATS[s * S.SEAT + S.S_X], z - S.SEATS[s * S.SEAT + S.S_Z]));
  }
  told.begun = sets() - began;
  told.aside = asides() - put;
  return told;
};
const PLACES: Record<string, number>[] = [{ from: 5 }, { from: 10 }, { from: 15 }, { from: 15, nearest: 6 }, { from: 20, itself: 0 }, { from: 0, rain: 1 }];

// ---------------------------------------------------------------- 1. straight on
{
  let flights = 0;
  let there = 0;
  let none = 0;
  let nears = 0;
  const wrong: string[] = [];
  for (const fps of [15, 20, 30, 40, 60, 144])
    for (const v of [0, 30, 60, 100, 200, 300, 450, 600, 900])
      for (const set of PLACES) {
        const r = fly({ fps, set, secs: 60, from: 25, way: (t) => [t < 5 ? 0 : v, 0] });
        flights++;
        if (r.far === r.frames) there++;
        if (r.far === 0 && r.begun === 0 && r.strips === 0) none++;
        if (r.near === r.frames) nears++;
        // (Under a closed deck the far pictures alone save nothing: both shelves, or neither.)
        if (r.both > 0 || r.aside > 0 || (r.far !== r.frames && r.far !== 0) || (set.rain === 1 && r.near !== r.far)) wrong.push(`${fps} a second, ${v} m/s, ${JSON.stringify(set)}: ${JSON.stringify(r)}`);
      }
  ok(wrong.length === 0 && there + none === flights && there > 0.7 * flights && none > 10 && nears > 60, `${flights} flights, 15 to 144 frames a second and up to 900 m/s: in ${there} the far pictures are there all the while (in ${nears} the near ones too), in ${none} nothing is made at all; in rain both kinds are there or neither; none draws a strip while every cloud is walked, and none throws a set away${wrong.length ? `: ${wrong[0]}` : ''}`);
}

// In a rain, at every speed by tens and from the first frame on (somebody comes to it in flight), under a deck that hangs low and one that hangs high: pictures up to a speed, and none past
// it. The rule that says where the border is and the sum a set is begun by are one, so there is no slower speed at which none are.
{
  const rows: string[] = [];
  for (const foot of [604, 1100])
    for (const fps of [24, 30, 40, 60]) {
      const none: number[] = [];
      let last = 0;
      for (let v = 20; v <= 300; v += 10) {
        const r = fly({ fps, foot, set: { from: 0, rain: 1 }, secs: 45, from: 25, way: () => [v, 0] });
        assert.ok(r.both === 0 && (r.near === r.frames || (r.near === 0 && r.strips === 0)), `${foot} m, ${fps} a second, ${v} m/s: ${JSON.stringify(r)}`);
        if (r.near > 0) last = v;
        else none.push(v);
      }
      rows.push(`${foot} m up, ${fps} a second: to ${last} m/s`);
      assert.ok(none.every((v) => v > last) && last > 4 * fps, `${rows[rows.length - 1]}, none at ${none.join(', ')}`);
    }
  // And past a quarter turn in three seconds: they are there again soon after.
  let least = 1;
  for (const [fps, top] of [[30, 120], [60, 240]])
    for (let v = 40; v <= top; v += 10) {
      const turned = (t: number): number => (Math.PI / 2) * Math.min(1, Math.max(0, (t - 40) / 3));
      const r = fly({ fps, foot: 604, set: { from: 0, rain: 1 }, secs: 100, from: 40, way: (t) => [v * Math.cos(turned(t)), v * Math.sin(turned(t))] });
      least = Math.min(least, r.near / r.frames);
    }
  ok(least > 0.85, `in a rain pictures up to a speed and none past it, no gap below (${rows.join('; ')}); and with a quarter turn in three seconds, up to 120 m/s at 30 frames a second and 240 at 60, near pictures in ${Math.floor(100 * least)} of a hundred frames of the minute from the turn on at the least`);
}

// At the edge of what sets can keep up with, on frames as a screen gives them: held to a rate by whole beats of 144 a second, one in a hundred twice as long, the eye three thousandths of a
// second of its way before or behind its place. The speed is read now over the limit and now under it there, and still no set is begun and put aside by turns, at any speed by tens.
{
  let worst = 0;
  let asides = 0;
  let whose = '';
  let flights = 0;
  let there = 0;
  const tops: string[] = [];
  for (const [fps, from, to] of [[27.7, 100, 220], [55.4, 200, 420], [100, 400, 560]])
    for (const foot of [604, 1100]) {
      let last = 0;
      for (let v = from; v <= to; v += 10) {
        let seed = 11;
        let owed = 0;
        const chance = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
        const frame = (): number => {
          owed += 1 / fps;
          const beats = Math.max(1, Math.round(owed * 144 + 0.6 * (chance() - 0.5)));
          owed -= beats / 144;
          return beats / 144 + (chance() < 0.01 ? 1 / fps : 0);
        };
        const r = fly({ fps, foot, set: { from: 0, rain: 1 }, secs: 72, from: 12, way: () => [v, 0], frame, late: () => 0.003 * (2 * chance() - 1) });
        flights++;
        if (r.near > 0.95 * r.frames) [there, last] = [there + 1, v];
        if (r.both / r.frames > worst) [worst, whose] = [r.both / r.frames, `${fps} a second, ${v} m/s, ${foot} m`];
        asides = Math.max(asides, r.aside);
      }
      tops.push(`${foot} m up, ${fps} a second: to ${last} m/s`);
    }
  ok(worst < 0.02 && asides <= 4 && there > 0.25 * flights && there < 0.75 * flights, `${flights} flights in rain about the edge of what sets keep up with, on uneven frames: at the most ${(100 * worst).toFixed(1)} frames in the hundred draw a strip while every cloud is walked (${whose || 'none does'}), and at the most ${asides} sets a minute are put aside (${tops.join('; ')})`);
}

// ---------------------------------------------------------------- 2. turns, speeding up, stopping
{
  let most = 0;
  let whose = '';
  let flights = 0;
  const heard = (what: string, r: Told): void => {
    flights++;
    if (r.both / r.frames > most) [most, whose] = [r.both / r.frames, what];
  };
  for (const fps of [30, 60])
    for (const set of PLACES) {
      for (const [v, w] of [[100, 20], [100, 60], [300, 10], [300, 30], [300, 60]]) {
        let a = 0;
        // Six seconds of every twelve it turns, now one way and now the other.
        heard(`${fps} a second, ${v} m/s turning ${w} degrees a second, ${JSON.stringify(set)}`, fly({ fps, set, secs: 90, from: 20, way: (t) => {
          if (t % 12 < 6) a += ((Math.floor(t / 12) % 2 ? -1 : 1) * w * Math.PI) / 180 / fps;
          return [v * Math.cos(a), v * Math.sin(a)];
        } }));
      }
      heard(`${fps} a second, 0 to 300 m/s and back, ${JSON.stringify(set)}`, fly({ fps, set, secs: 80, from: 12, way: (t) => [t < 15 ? 0 : t < 25 ? 30 * (t - 15) : t < 45 ? 300 : t < 55 ? 300 - 30 * (t - 45) : 0, 0] }));
    }
  ok(most < 0.15, `${flights} flights that turn, speed up and stop: at the most ${(100 * most).toFixed(0)} frames in the hundred draw a strip while every cloud is walked (${whose})`);
}

// ---------------------------------------------------------------- 3. the border and the speed
{
  const at: [number, number][] = [];
  let was = -1;
  fly({ fps: 30, set: { from: 20, nearest: 10 }, secs: 100, way: (t) => [t < 20 ? 0 : t < 60 ? 600 : 0, 0], each: (t) => {
    if (FAR_NOW[0] === was) return;
    was = FAR_NOW[0];
    at.push([+t.toFixed(1), was / 1000]);
  } });
  const out = at.find((x) => x[0] > 20)!;
  const last = at[at.length - 1];
  ok(at[0][1] < 14 && out[0] < 22 && Math.max(...at.map((x) => x[1])) <= 20 && Math.max(...at.map((x) => x[1])) > at[0][1] + 4 && last[1] === at[0][1] && last[0] > 65 && last[0] < 75, `at 30 frames a second the border goes out from ${at[0][1]} km as the eye goes off at 600 m/s, never past the slider's 20, and is back 5 to 15 seconds after it stopped (${at.map((x) => `${x[0]} s: ${x[1]}`).join(', ')})`);
  const fixed = fly({ fps: 30, set: { from: 10, itself: 0 }, secs: 60, from: 25, way: (t) => [t < 5 ? 0 : 600, 0] });
  const free = fly({ fps: 30, set: { from: 10 }, secs: 60, from: 25, way: (t) => [t < 5 ? 0 : 600, 0] });
  ok(fixed.most === 10000 && fixed.strips === 0 && free.most === 0 && free.strips === 0, 'where the slider’s own place is too near for that speed every cloud is walked and nothing is made, whether the border moves by itself or not');
  // The rain's border the same: out with the speed, off where no near set can keep up, and back.
  const wet: [number, number][] = [];
  let alone = 0;
  was = -1;
  fly({ fps: 30, set: { from: 0, rain: 1 }, secs: 80, way: (t) => [t < 15 ? 0 : t < 30 ? Math.min(120, 40 * (t - 15)) : t < 45 ? 300 : 0, 0], each: (t) => {
    if (t > 33 && t < 45 && (shareOf(S.SEATS) > 0 || shareOf(NEAR.seats) > 0)) alone++;
    if (FAR_NOW[4] === was) return;
    was = FAR_NOW[4];
    wet.push([+t.toFixed(1), was / 1000]);
  } });
  const off = wet.findIndex((x) => x[0] > 30 && x[1] === 0);
  ok(wet[0][1] === 0.6 && wet.some((x) => x[0] > 15 && x[0] < 20 && x[1] > 1) && off > 0 && wet[off][0] < 32 && wet[off + 1][0] > 45 && wet[off + 1][0] < 48 && wet[wet.length - 1][1] === 0.6 && alone === 0 && shareOf(NEAR.seats) > 0.999, `the border of a rain’s sky goes out with the speed too, is off where no near set can keep up, the far ones with it, and is back once the eye has stopped (${wet.map((x) => `${x[0]} s: ${x[1]}`).join(', ')})`);
}

// ---------------------------------------------------------------- 4. the dial
{
  const way = (t: number): [number, number] => [t < 5 ? 0 : 200, 0];
  const one = fly({ fps: 144, set: { from: 15, itself: 0 }, secs: 120, from: 20, way });
  const two = fly({ fps: 144, set: { from: 15, itself: 0, flight: 1.5 }, secs: 120, from: 20, way });
  const half = fly({ fps: 144, set: { from: 15, itself: 0, flight: 0.5 }, secs: 120, from: 20, way });
  const words = [K.tuneKept({ flight: 2 }), KEPT_TUNE.flight, K.tuneKept({ flight: 9 }), KEPT_TUNE.flight];
  ok(START.flight === 1 && Math.abs(two.begun / one.begun - 1 / 1.5) < 0.1 && Math.abs(half.begun / one.begun - 2) < 0.2 && two.off > 1.3 * one.off && half.off < 0.7 * one.off && one.off < 1000, `how often a set is made in flight is one number: at 200 m/s past 15 km ${one.begun} sets in 100 s and at the most ${one.off.toFixed(0)} m off, at one and a half ${two.begun} and ${two.off.toFixed(0)}, at a half ${half.begun} and ${half.off.toFixed(0)}`);
  ok((words[0] as string[]).length === 0 && words[1] === 2 && (words[2] as string[]).length === 1 && words[3] === 4, 'and it is set by its name and held to its range in words');
}

// ---------------------------------------------------------------- 5. the first set
{
  const first = (fps: number): { at: number; half: boolean; most: number; many: number; next: boolean; sharp: number[] } => {
    const r = { at: 0, half: false, most: 0, many: 0, next: false, sharp: [0, 0] };
    fly({ fps, set: { from: 10, itself: 0 }, secs: 60, way: () => [0, 0], each: (t, drawn, strips) => {
      r.most = Math.max(r.most, drawn);
      r.many = Math.max(r.many, strips);
      const s = S.SEATS[S.S_SHARE] > 0.5 ? 0 : S.SEATS[S.SEAT + S.S_SHARE] > 0.5 ? 1 : -1;
      if (s < 0) return;
      const sharp = S.SEATS[s * S.SEAT + S.S_SHARP];
      if (r.at === 0) {
        r.at = t;
        r.half = S.SEATS[s * S.SEAT + S.S_HALF] === 1;
        r.sharp[0] = sharp;
      } else if (S.SEATS[s * S.SEAT + S.S_COUNT] > 1 && r.sharp[1] === 0) {
        r.sharp[1] = sharp;
        r.next = S.SEATS[s * S.SEAT + S.S_HALF] === 0;
      }
    } });
    return r;
  };
  const [slow, mid, fast] = [first(12), first(30), first(144)];
  ok(slow.half && mid.half && slow.at < 5 && mid.at < 2.2 && slow.next && slow.sharp[1] > 1.9 * slow.sharp[0] && slow.many > 1 && slow.most <= KEPT_TUNE.cap && mid.most <= KEPT_TUNE.cap, `the first set on a slow frame has ${slow.sharp[0].toFixed(1)} dots a degree and is there after ${slow.at.toFixed(1)} s at 12 frames a second and ${mid.at.toFixed(1)} s at 30, up to ${slow.many} strips of it a frame and never more dots than one strip may have; the one after it has ${slow.sharp[1].toFixed(1)}`);
  ok(!fast.half && fast.many === 1 && fast.at < 1.5 && fast.sharp[0] > 1.9 * slow.sharp[0], `at 144 frames a second it has all of its dots at once (${fast.sharp[0].toFixed(1)}), a strip a frame, and is there after ${fast.at.toFixed(1)} s`);
}

// ---------------------------------------------------------------- 6. a slider dragged
{
  let used = 0;
  let took = 0;
  let last = 0;
  let sheets = 0;
  let begun = 0;
  fly({ fps: 60, set: { from: 20, itself: 0 }, secs: 26, way: () => [0, 0], each: (t) => {
    // From 20 km to 12, a step every fifth of a second, from the fifteenth second on.
    if (t >= 15 && KEPT_TUNE.from > 12 && t - last > 0.2) {
      KEPT_TUNE.from -= 1;
      KEPT_TUNE.dots -= 0.5;
      last = t;
    }
    if (t < 15) begun = S.NOW[S.N_LETS];
    if (!K.keptSheetFits()) sheets++;
    if (K.KEPT_USED.from !== used) {
      used = K.KEPT_USED.from;
      took = t;
    }
  } });
  ok(used === 12 && K.KEPT_USED.dots === START.dots - 4 && took - last > 0.49 && took - last < 0.55 && S.NOW[S.N_LETS] - begun === 1 && sheets > 0, `a slider dragged over eight places in ${(last - 15).toFixed(1)} s is taken up ${(took - last).toFixed(2)} s after it stood still, all of it at once, and the sets that stood are let go of once`);
}

// Each of the dials a set is made by waits so: moved in one frame, all of them as they were for half a second, then taken up. The rest are in force at once, and none of them waits.
{
  const moved: Record<string, number> = { from: 12, itself: 0, nearest: 7, width: 0.35, dots: 12, near: 8, rain: 1 };
  const waits: string[] = [];
  for (const [key, to] of Object.entries(moved)) {
    let last = -1;
    let took = -1;
    fly({ fps: 60, set: { from: 20 }, secs: 6, way: () => [0, 0], each: (t) => {
      if (t >= 4 && last < 0) {
        assert.ok(K.KEPT_USED[key] === KEPT_TUNE[key] && KEPT_TUNE[key] !== to, key);
        KEPT_TUNE[key] = to;
        last = t;
      } else if (last > 0 && took < 0 && K.KEPT_USED[key] === to) took = t;
    } });
    if (took - last > 0.49 && took - last < 0.55) waits.push(key);
  }
  ok(waits.length === 7 && Object.keys(K.KEPT_USED).sort().join() === Object.keys(moved).sort().join(), `so does each of the ${waits.length} dials a set is made by, moved alone (${waits.join(', ')})`);
}

// ---------------------------------------------------------------- 7. nothing shown, and every place of the slider
{
  const shown: string[] = [];
  let before = 0;
  let after = 0;
  fly({ fps: 60, set: { from: 15, itself: 0 }, secs: 8, way: () => [0, 0], each: () => {
    KEPT_VIEW[0] = 2;
    const stands = shareOf(S.SEATS) > 0.5;
    const ends = B.BORDER_IN[4] + B.BORDER_IN[7] > 0.5;
    if (stands) after++;
    else before++;
    if (stands !== ends || K.KEPT_LAID[0] !== (stands ? 1 : 0) || K.KEPT_LAY[3] !== 0 || K.KEPT_LAY[K.KEPT_LAY_ROWS * 4 + 3] !== 0) shown.push(`${stands} ${ends}`);
  } });
  KEPT_VIEW[0] = 0;
  ok(shown.length === 0 && before > 30 && after > 100, `with nothing shown past the border the walk goes all the way in the ${before} frames before a set is there, and ends at it from then on with none of the pictures laid`);
  const empty: number[] = [];
  for (const fps of [20, 60]) for (let from = 1; from <= 40; from++) if (fly({ fps, set: { from, itself: 0 }, secs: 26, from: 14, way: () => [0, 0] }).far === 0) empty.push(from);
  ok(empty.length === 0 && K.KEPT_RANGE.from[1] === 40, `at every place of the slider from 1 to 40 km pictures stand, at 20 and at 60 frames a second${empty.length ? `, but at ${empty.join(', ')}` : ''}`);
}
console.log(`\ncloudFlight: ${checks} checks passed`);
