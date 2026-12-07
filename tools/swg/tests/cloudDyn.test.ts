// Step 6b: the clouds give way under load (`src/sky/clouds/cloudDyn.ts`, its first lever: the on-foot step budget). Every check runs
// the game's own controller and the march's own `writeWayInto`:
//   1. off, and on at nought, the march's steps are the raised budget to the bit (the build before's: `cloudFlightFlip.test.ts` holds
//      `writeWayInto` to it out of git);
//   2. under load with the main thread free, it lowers a step at a time toward the tier's row and never under it, and says "at the floor";
//      with the main thread holding the frame it does nothing; held (a journey, flight, another way on foot) it samples nothing, and its
//      windows are emptied, so the first decision after the quiet holds no frame from before it (step 6b's check);
//   3. after a long calm it raises a step at a time, back to the raised budget to the bit; a lowering soon after a raise doubles the calm;
//   4. the panic: three frames in a row at twice the target drop to the tier's row at once;
//   5. with the card's clock, the clouds give way only while they take at least `cardLeast` of the card; the clouds' card is timed one
//      frame in `cardEvery`, and never held, in flight, off or with no clock trusted (step 6b's check: three's timer on every frame made
//      2.8 KB of records a frame); the march begins its span on that word alone (its text);
//   6. the frame makes nothing: the controller and the march's way over 240,000 frames of a load that comes and goes, in twelve fresh
//      processes (two waves of six), each the least of three clean windows, under 0.05 bytes a frame with no collection in its window
//      (the heap's read itself makes about 2.3 KB, `testing.md`: over 60,000 frames that was 0.04, and twice it once in eight runs).
//
// Run: node tools/swg/tests/cloudDyn.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as v8 from 'node:v8';
import { PerformanceObserver, constants as perfConstants } from 'node:perf_hooks';
import { DYN_BANDS, DYN_CLOCK, DYN_IN, DYN_SETTLE, DYN_STATE, DYN_TUNE, DYN_WINDOW, DynState, dynBands, dynCard, dynReset, dynStep, dynStepsOf } from '../../../src/sky/clouds/cloudDyn.ts';
import { CLOUD_U, writeWayInto } from '../../../src/sky/clouds/cloudMarch.ts';
import { CLOUD_TIER_STEPS, CLOUD_TUNE, setCloudTier } from '../../../src/sky/clouds/cloudTune.ts';

const T = CLOUD_TUNE;
const START = { ...DYN_TUNE };

/** One frame of the controller as the march's frame runs it (on foot, the raised budget), then the march's way. */
function frame(s: DynState, interval: number, main: number, acting = true): void {
  DYN_IN.interval = interval;
  DYN_IN.main = main;
  dynStep(s, acting, T.raisedSteps, T.raisedStepsHorizon, T.steps, T.stepsHorizon);
  writeWayInto(CLOUD_U, false);
}

// ------------------------------------------------------------------------------------------------ 6's child: the allocation window
if (process.argv[2] === 'alloc') {
  let scavenges = 0;
  const watch = new PerformanceObserver((list) => {
    for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
  });
  watch.observe({ entryTypes: ['gc'] });
  const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
  const tick = () => new Promise((r) => setImmediate(r));
  setCloudTier('high');
  DYN_CLOCK.trusted = true;
  const s = DYN_STATE;
  dynReset(s);
  // A load that comes and goes: a stretch over the target (lowerings), a panic, a calm (raises), the main thread's own stretch; the card
  // answering beside it. Every number a kept record's: the frame's loop reads them from typed arrays.
  const IV = new Float64Array([10.5, 10.5, 10.5, 10.5, 40.5, 10.5, 25.5, 25.5]);
  const MN = new Float64Array([3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 22.5]);
  let k = 0;
  const frames = (n: number): void => {
    for (let i = 0; i < n; i++) {
      const at = (k >> 9) & 7;
      DYN_IN.interval = IV[at];
      DYN_IN.main = MN[at];
      DYN_IN.held = (k & 4095) === 7;
      dynCard(s, IV[at] * 0.25);
      dynStep(s, true, T.raisedSteps, T.raisedStepsHorizon, T.steps, T.stepsHorizon);
      writeWayInto(CLOUD_U, (k & 1023) === 5);
      // Step 6b: the bands' guard, its marks crossed both ways by the same load.
      dynBands(4);
      k++;
    }
  };
  const N = 240_000;
  frames(20_000);
  let best = { made: Infinity, scavenges: Infinity };
  for (let attempt = 0; attempt < 3; attempt++) {
    frames(2000);
    for (let i = 0; i < 10; i++) await tick();
    (globalThis as unknown as { gc: (o?: { type: string }) => void }).gc({ type: 'minor' });
    await tick();
    await tick();
    await tick();
    scavenges = 0;
    const before = young();
    frames(N);
    const made = young() - before;
    await tick();
    if (scavenges < best.scavenges || (scavenges === best.scavenges && made < best.made)) best = { made, scavenges };
    if (best.scavenges === 0 && best.made <= 0) break;
  }
  console.log(JSON.stringify({ frames: N, made: best.made, scavenges: best.scavenges, lowered: s.lowered, raised: s.raised, panics: s.panics }));
  process.exit(0);
}

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

// ------------------------------------------------------------------------------------------------ 1. off, and on at nought
{
  setCloudTier('high');
  const s = new DynState();
  DYN_TUNE.on = 0;
  for (let i = 0; i < 200; i++) frame(s, 40, 2);
  ok(s.level === 0 && s.steps === T.raisedSteps && s.horizon === T.raisedStepsHorizon && CLOUD_U.st.x === T.raisedSteps && CLOUD_U.st.y === T.raisedStepsHorizon && CLOUD_U.t0.x === T.raisedSteps, `off, under any load the march's steps are the raised budget (${T.raisedSteps} and ${T.raisedStepsHorizon}) to the bit`);
  DYN_TUNE.on = 1;
  ok(dynStepsOf(256, 64, 0) === 256 && dynStepsOf(256, 64, 1) === 64 && dynStepsOf(256, 64, 0.5) === 160 && dynStepsOf(100, 128, 0.7) === 100, 'the steps at a level: nought the raised budget, one the tier\'s row, between whole; a raised budget set under the row is taken as it stands');
  ok(DYN_TUNE.on === START.on && START.on === 1 && START.fps === 60, 'it starts on, aiming at 60 frames a second (his answer)');
}

// ------------------------------------------------------------------------------------------------ 2. under load
{
  setCloudTier('high');
  DYN_CLOCK.trusted = false;
  const s = new DynState();
  const seen: number[] = [];
  let least = Infinity;
  for (let i = 0; i < 400; i++) {
    frame(s, 25, 4);
    if (seen[seen.length - 1] !== s.steps) seen.push(s.steps);
    least = Math.min(least, s.steps, CLOUD_U.st.x);
  }
  ok(s.lowered === 4 && s.level === 1 && s.steps === T.steps && s.horizon === T.stepsHorizon && least === T.steps && s.why === 7, `at 40 frames a second with the main thread free it lowers a quarter at a time, each after the window settles (${seen.join(' > ')}), down to High's row and never under it ("at the floor")`);
  ok(seen.length === 5 && seen[1] === dynStepsOf(T.raisedSteps, T.steps, 0.25), 'each lowering a step of its own, the window settled between');
  const lowStart = s.lowered;
  const first = new DynState();
  for (let i = 0; i < DYN_WINDOW - 1; i++) frame(first, 25, 4);
  ok(first.lowered === 0, `no decision before the window holds ${DYN_WINDOW} frames`);
  ok(lowStart === 4, 'four lowerings from the top to the floor');
  setCloudTier('low');
  const lo = new DynState();
  for (let i = 0; i < 400; i++) frame(lo, 25, 4);
  ok(lo.steps === CLOUD_TIER_STEPS.low.steps && lo.horizon === CLOUD_TIER_STEPS.low.stepsHorizon, `at Low the floor is Low's own row (${lo.steps}, ${lo.horizon}) and the start Low's raised budget`);
  setCloudTier('high');
  const busy = new DynState();
  for (let i = 0; i < 400; i++) frame(busy, 25, 22);
  ok(busy.lowered === 0 && busy.level === 0 && busy.why === 5, 'with the main thread holding the frame (22 ms of 25), the clouds keep their steps');
  const held = new DynState();
  DYN_IN.held = true;
  for (let i = 0; i < 400; i++) frame(held, 25, 4);
  DYN_IN.held = false;
  const flying = new DynState();
  for (let i = 0; i < 400; i++) frame(flying, 25, 4, false);
  ok(held.ivN === 0 && held.level === 0 && flying.ivN === 0 && flying.level === 0, 'held (a journey, a loading screen) or not acting (flight, another way on foot), nothing is sampled and nothing moves');
  // Step 6b's check: a load that ended as a journey began (a window of heavy frames, then 1,000 held, then only light ones) moves
  // nothing after it; before the windows were emptied at a held frame, the first decision after the quiet lowered on the frames before.
  const st = new DynState();
  for (let i = 0; i < 400; i++) frame(st, 30, 5);
  for (let i = 0; i < 20_000 && st.level > 0; i++) frame(st, 8, 5);
  const l0 = st.lowered;
  for (let i = 0; i < DYN_WINDOW; i++) frame(st, 30, 5);
  const full = st.ivN;
  DYN_IN.held = true;
  for (let i = 0; i < 1000; i++) frame(st, 8, 5);
  DYN_IN.held = false;
  const emptied = st.ivN === 0 && st.cdN === 0;
  for (let i = 0; i < 200; i++) frame(st, 8, 5);
  ok(st.level === 0 && full === DYN_WINDOW && emptied && st.lowered === l0 && st.why === 1, `a held stretch empties the windows (${full} frames to none), so after its quiet only light frames are read and nothing is lowered (${st.lowered - l0} lowerings; "${['', 'within the target'][st.why] ?? st.why}")`);
}

// ------------------------------------------------------------------------------------------------ 3. the calm
{
  setCloudTier('high');
  DYN_CLOCK.trusted = false;
  const s = new DynState();
  for (let i = 0; i < 400; i++) frame(s, 25, 4);
  let frames = 0;
  while (s.level > 0 && frames < 20_000) {
    frame(s, 12, 4);
    frames++;
  }
  ok(s.level === 0 && s.raised === 8 && s.steps === T.raisedSteps && s.horizon === T.raisedStepsHorizon && CLOUD_U.st.x === T.raisedSteps, `after a calm it raises an eighth at a time (each after ${DYN_TUNE.calm} s within the target), back to the raised budget to the bit (${frames} frames at 12 ms)`);
  ok(frames * 12 >= 8 * DYN_TUNE.calm * 1000 - 1e-6, 'never sooner than a whole calm a raise');
  // A raise a lowering soon follows: the next calm doubles.
  const b = new DynState();
  for (let i = 0; i < 400; i++) frame(b, 25, 4);
  let n = 0;
  while (b.raised === 0 && n < 5000) {
    frame(b, 12, 4);
    n++;
  }
  const need0 = b.calmNeed;
  for (let i = 0; i < 2 * DYN_SETTLE + DYN_WINDOW; i++) frame(b, 25, 4);
  ok(b.raised === 1 && b.lowered === 5 && b.calmNeed === 2 * need0, `a lowering soon after a raise doubles the next calm (${need0} s to ${b.calmNeed} s): a screen at its edge tries less often`);
}

// ------------------------------------------------------------------------------------------------ 4. the panic
{
  setCloudTier('high');
  const s = new DynState();
  for (let i = 0; i < DYN_WINDOW + 4; i++) frame(s, 15, 3);
  for (let i = 0; i < DYN_TUNE.panic - 1; i++) frame(s, 40, 3);
  const one = s.level;
  frame(s, 40, 3);
  ok(DYN_TUNE.panic === 3 && one === 0 && s.level === 1 && s.panics === 1 && s.steps === T.steps, `three frames in a row at twice the target (40 ms against ${(2000 / 60).toFixed(1)}) drop the steps to the tier's row at once; two do not`);
  const m = new DynState();
  for (let i = 0; i < DYN_WINDOW + 4; i++) frame(m, 15, 3);
  for (let i = 0; i < DYN_TUNE.panic; i++) frame(m, 40, 35);
  ok(m.level === 0 && m.panics === 0, "the main thread's own long frames (a hitch, a load) are no panic of the clouds'");
  // A frame that built a program (or a cut of the camera, a journey's last): it and the frames straight after it are its own hitches.
  const q = new DynState();
  for (let i = 0; i < DYN_WINDOW + 4; i++) frame(q, 15, 3);
  DYN_IN.built = true;
  frame(q, 60, 3);
  DYN_IN.built = false;
  const n0 = q.ivN;
  for (let i = 0; i < DYN_SETTLE; i++) frame(q, 40, 3);
  ok(q.level === 0 && q.panics === 0 && q.ivN === n0, `a frame that built a program and the ${DYN_SETTLE} after it are neither sampled nor a panic, however long`);
  for (let i = 0; i < DYN_TUNE.panic; i++) frame(q, 40, 3);
  ok(q.level === 1 && q.panics === 1, 'after them the panic stands as before');
}

// ------------------------------------------------------------------------------------------------ 5. the card's clock
{
  setCloudTier('high');
  DYN_CLOCK.trusted = true;
  const s = new DynState();
  for (let i = 0; i < 400; i++) {
    dynCard(s, 0.2);
    frame(s, 25, 4);
  }
  ok(s.lowered === 0 && s.why === 6, `with the card's clock, clouds taking 0.2 ms of the card (under ${DYN_TUNE.cardLeast}) do not give way: fewer steps would give the frame nothing`);
  const c = new DynState();
  for (let i = 0; i < 400; i++) {
    dynCard(c, 6);
    frame(c, 25, 4);
  }
  ok(c.lowered === 4 && c.cdMed === 6, 'clouds taking 6 ms of it do');
  // Step 6b's check: the card's time taken one frame in `cardEvery` (three's timer on every frame made 2.8 KB of records a frame on
  // Dantooine's storm view from the ground), and none while held, in flight, off, or with no clock trusted.
  const t = new DynState();
  const at: number[] = [];
  for (let i = 0; i < 800; i++) {
    frame(t, 12, 4);
    if (t.timeCard) at.push(i);
  }
  const even = at.every((v, i) => i === 0 || v - at[i - 1] === DYN_TUNE.cardEvery);
  ok(DYN_TUNE.cardEvery === 8 && at.length === 800 / 8 && even, `on foot with the clock trusted the clouds' card is timed one frame in ${DYN_TUNE.cardEvery} (${at.length} of 800, evenly)`);
  const none = (what: () => void, undo: () => void, acting = true): number => {
    const q = new DynState();
    what();
    let n = 0;
    for (let i = 0; i < 400; i++) {
      frame(q, 12, 4, acting);
      if (q.timeCard) n++;
    }
    undo();
    return n;
  };
  const heldN = none(() => (DYN_IN.held = true), () => (DYN_IN.held = false));
  const flyN = none(() => {}, () => {}, false);
  const offN = none(() => (DYN_TUNE.on = 0), () => (DYN_TUNE.on = 1));
  const blindN = none(() => (DYN_CLOCK.trusted = false), () => (DYN_CLOCK.trusted = true));
  ok(heldN === 0 && flyN === 0 && offN === 0 && blindN === 0, `never while held (${heldN}), in flight (${flyN}), off (${offN}) or with no clock trusted (${blindN})`);
  DYN_TUNE.cardEvery = 1;
  const every = none(() => {}, () => {});
  DYN_TUNE.cardEvery = START.cardEvery;
  ok(every === 400, `at 1, every frame (${every} of 400)`);
  const march = readFileSync(fileURLToPath(new URL('../../../src/sky/clouds/cloudMarch.ts', import.meta.url)), 'utf8');
  const begins = march.match(/this\.cardTimer\.begin\(\)/g) ?? [];
  ok(begins.length === 1 && /\n\s+if \(DYN_STATE\.timeCard\) \{\r?\n\s+this\.cardTimer \?\?= new GPU_TIMER\(r\);\r?\n\s+this\.cardTimer\.begin\(\);/.test(march), "the march begins the clouds' span only on the controller's word for the frame (`DYN_STATE.timeCard`), and nowhere else");
  DYN_CLOCK.trusted = false;
}

// ------------------------------------------------------------------------------------------------ 5b. the bands' guard (the watchdog's)
{
  const B = DYN_BANDS;
  const band = (iv: number, mn: number, n: number, max = 4): number => {
    let last = 0;
    for (let i = 0; i < n; i++) {
      DYN_IN.interval = iv;
      DYN_IN.main = mn;
      last = dynBands(max);
    }
    return last;
  };
  B.iv = 16.5;
  B.mn = 0.5;
  B.on = false;
  DYN_IN.held = false;
  DYN_IN.built = false;
  ok(DYN_TUNE.bandFrom === 25 && band(8, 5, 600) === 1 && !B.on, `at 125 frames a second (8 ms) the march is drawn whole: each band past the first costs the slowest rays' wait again (from ${DYN_TUNE.bandFrom} ms)`);
  ok(band(52, 6, 12) === 4 && B.on, "at the Mac's Ultra (52 ms a frame, the main thread free) its tier's four bands within a dozen frames");
  ok(band(52, 6, 1, 1) === 1, 'a tier of one band draws one whatever the frame');
  ok(band(21, 6, 150) === 4, 'once on, it holds above three quarters of the mark (hysteresis: no flapping at its edge)');
  ok(band(15, 6, 400) === 1 && !B.on, 'and lets go under it, slowly');
  // His Mac, 6 December: the bands' own cost held them on. A frame that reads its interval from the frame before's bands: whole it runs
  // `u` ms, banded `u + c`.
  const live = (u: number, c: number, seconds: number): { banded: number; whole: number; wholeAfterOn: number; worstWhole: number } => {
    let drawn = dynBands(4);
    let banded = 0;
    let whole = 0;
    let wholeAfterOn = 0;
    let worstWhole = 0;
    let seen = false;
    for (let t = 0; t < seconds * 1000; ) {
      const iv = drawn > 1 ? u + c : u;
      t += iv;
      DYN_IN.interval = iv;
      DYN_IN.main = 6;
      if (drawn > 1) {
        banded++;
        seen = true;
      } else {
        whole++;
        if (seen) wholeAfterOn++;
        if (iv > worstWhole) worstWhole = iv;
      }
      drawn = dynBands(4);
    }
    return { banded, whole, wholeAfterOn, worstWhole };
  };
  const hitch = (): void => {
    band(8, 5, 600);
    B.on = false;
    band(40, 6, 12);
  };
  ok(DYN_TUNE.bandSafe === 45 && DYN_TUNE.bandRetry === 4, `a try of the march whole under a banded frame of ${DYN_TUNE.bandSafe} ms, after ${DYN_TUNE.bandRetry} s of bands`);
  hitch();
  const trap = live(20, 13, 30);
  ok(B.on === false && B.freed >= 1 && trap.banded < 0.25 * (trap.banded + trap.whole), `the trap: whole 20 ms, banded 33 (his Mac), the bands let go after a try and stay gone (banded ${trap.banded} of ${trap.banded + trap.whole} frames over 30 s, tries ${B.tries}, freed ${B.freed})`);
  const kept = { ...B };
  const settled = live(20, 13, 30);
  ok(settled.banded === 0 && B.tries === kept.tries, `and once gone they stay gone with the frame under the mark (${settled.banded} banded frames in 30 s more)`);
  const triesBefore = B.tries;
  hitch();
  const slow = live(30, 13, 60);
  ok(B.on && slow.banded > 0.9 * (slow.banded + slow.whole) && B.tries - triesBefore >= 2 && B.tries - triesBefore <= 5, `a march whole past the mark (30 ms, banded 43): the bands come back after each try, and the tries wait longer and longer (banded ${slow.banded} of ${slow.banded + slow.whole}, tries ${B.tries - triesBefore} in 60 s)`);
  hitch();
  const danger = live(50, 13, 60);
  ok(danger.wholeAfterOn === 0, `a banded frame past ${DYN_TUNE.bandSafe} ms (whole 50, banded 63: the Mac's watchdog) is never tried whole (${danger.wholeAfterOn} whole frames after the bands came on)`);
  hitch();
  const near = live(40, 4, 60);
  ok(near.worstWhole <= 45, `no try ever runs a whole frame past ${DYN_TUNE.bandSafe} ms (worst whole frame ${near.worstWhole} ms)`);
  const safeWas = DYN_TUNE.bandSafe;
  DYN_TUNE.bandSafe = 0;
  hitch();
  const never = live(20, 13, 30);
  ok(never.wholeAfterOn === 0 && B.on, `with the try at nought the guard is the build before's: on for good (${never.banded} banded)`);
  DYN_TUNE.bandSafe = safeWas;
  band(8, 5, 600);
  B.on = false;
  B.trying = 0;
  ok(band(52, 48, 200) === 1, 'a frame the main thread holds (48 ms of 52) is no long march: one band');
  B.on = false;
  band(8, 5, 400);
  DYN_IN.built = true;
  ok(band(400, 5, 30) === 1, 'frames that built a program, however long, move nothing');
  DYN_IN.built = false;
  DYN_IN.held = true;
  ok(band(400, 5, 30) === 1, 'nor do a journey\'s');
  DYN_IN.held = false;
  const was = DYN_TUNE.bandFrom;
  DYN_TUNE.bandFrom = 0;
  ok(band(8, 5, 1) === 4, 'with the mark at nought, always its bands');
  DYN_TUNE.bandFrom = was;
  band(8, 5, 600);
}

// ------------------------------------------------------------------------------------------------ 6. the frame makes nothing
{
  const file = fileURLToPath(import.meta.url);
  const run = () =>
    new Promise<{ frames: number; made: number; scavenges: number; lowered: number; raised: number; panics: number }>((resolve, reject) => {
      const child = spawn(process.execPath, ['--expose-gc', file, 'alloc'], { stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      let err = '';
      child.stdout.on('data', (d) => (out += d));
      child.stderr.on('data', (d) => (err += d));
      child.on('close', (code) => {
        const line = out.trim().split('\n').pop() ?? '';
        if (code !== 0) return reject(new Error(`the allocation child exited ${code}: ${err.trim().split('\n').find((l) => /Error/.test(l)) ?? line}`));
        try {
          resolve(JSON.parse(line));
        } catch {
          reject(new Error(`the allocation child printed nothing that reads: ${line || '(nothing)'}`));
        }
      });
    });
  const all: Awaited<ReturnType<typeof run>>[] = [];
  for (let wave = 0; wave < 2; wave++) all.push(...(await Promise.all(Array.from({ length: 6 }, () => run()))));
  const worst = Math.max(...all.map((a) => Math.max(0, a.made) / a.frames));
  const dirty = all.filter((a) => a.scavenges > 0).length;
  const moved = all.every((a) => a.lowered > 0 && a.raised > 0 && a.panics > 0);
  ok(worst < 0.05 && dirty === 0 && moved, `the controller and the march's way make nothing a frame: twelve fresh processes, worst ${worst.toFixed(4)} bytes a frame over ${all[0].frames.toLocaleString('en')} frames of a load that came and went (lowerings, raises and panics in every one), no collection in any window${dirty ? `: ${dirty} windows with one` : ''}${moved ? '' : `: ${JSON.stringify(all[0])}`}`);
}

Object.assign(DYN_TUNE, START);
console.log(`\ncloudDyn: ${checks} checks passed`);
