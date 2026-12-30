// The clouds give way under load (`src/sky/clouds/cloudDyn.ts`), down one ladder of rungs. Every check runs the game's own controller and
// the march's own writers, and each way it could fail is shown failing: the same check on the controller with one fault planted in it
// (`withFault`).
//   1. off, and at the ladder's top, the picture's size is its own dial's to the bit;
//   2. under load with the main thread free it goes down a rung at a time to the ladder's end, the picture's three sizes, and says plainly
//      there that the clouds have no more to give; the sizes are the build's before the ladder was cut to them (out of git) to the bit, the
//      first of them two rungs sooner; with the main thread holding the frame it does nothing; held (a journey, a loading screen) or on a
//      cut it samples nothing, and its windows are emptied, so the first decision after the quiet holds no frame from before it (step 6b's
//      check);
//   3. after a long calm it comes up a rung at a time, back to the top to the bit; a lowering soon after a raise doubles the calm;
//   4. the panic: three frames in a row past twice the target go to the ladder's end at once, and a screen's ordinary misses do not;
//   5. with the card's clock, clouds that take too little of the overrun to matter are not spoiled, by a lowering or by the panic, and come
//      back up; the clouds' card is timed one frame in `cardEvery`, and never held, on a cut, off or with no clock trusted (step 6b's
//      check: three's timer on every frame made 2.8 KB of records a frame); the march begins its span on that word alone (its text);
//   5b. and 5c. the bands' guard and the hidden page;
//   5d. at the ladder's top every number of the march's uniforms is the build before the ladder's (out of git) to the bit, at every tier,
//      and no rung moves any of them;
//   6. a live frame, its time following the controller's own last answer: no pumping (at the edge of two rungs, on a screen whose own rate
//      is the aim, and at the edge of the clouds' share of the overrun), a coarse signal, a bad moment past;
//   7. the frame makes nothing: the controller and the march's writers over 240,000 frames of a load that comes and goes, in twelve fresh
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
import * as NOW from '../../../src/sky/clouds/cloudDyn.ts';
import { DYN_BANDS, DYN_CLOCK, DYN_END, DYN_IN, DYN_LADDER, DYN_SETTLE, DYN_STALL_MS, DYN_STATE, DYN_TUNE, DYN_WHY, DYN_WINDOW, DynState, dynBands, dynCard, dynReport, dynReset, dynRungInto, dynStep, dynWatchPage, tuneDyn } from '../../../src/sky/clouds/cloudDyn.ts';
import { atBase, withFault as planted } from './atBase.ts';
import { register } from 'node:module';
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { extractOldSrc, REPO } from './airTrees.ts';
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
import * as THREE from 'three';
import * as MARCH from '../../../src/sky/clouds/cloudMarch.ts';
import { CLOUD_U, GpuCloudPass, giveWayActs, writeReachInto, writeWayInto } from '../../../src/sky/clouds/cloudMarch.ts';
import { CLOUD_TUNE } from '../../../src/sky/clouds/cloudTune.ts';
import { tierStart } from '../../../src/ui/qualityTiers.ts';
import { QUALITY_NOW, standAtQuality } from '../../../src/ui/qualityStarts.ts';
import { DEFAULT_SETTINGS } from '../../../src/core/settings.ts';

type Dyn = typeof NOW;
const DYN_FILE = 'src/sky/clouds/cloudDyn.ts';
const T = CLOUD_TUNE;
/** What ships, and what the loads below are written against: aiming at 60 frames a second, set as a slider sets it, whatever ships. */
const SHIPS = { ...DYN_TUNE };
tuneDyn({ fps: 60 });
const START = { ...DYN_TUNE };
const TIERS = ['low', 'medium', 'high', 'ultra'] as const;
/** A module with a fault planted in it (`atBase.ts`); a controller of its own aims where the loads below do. */
const withFault = async <M>(file: string, from: string, to: string): Promise<M> => {
  const made = await planted<M>(file, from, to);
  (made as { tuneDyn?: typeof tuneDyn }).tuneDyn?.({ fps: START.fps });
  return made;
};

/** One frame of the controller as the march's frame runs it (`acting` false is a cut). */
function frame(s: DynState, interval: number, main: number, acting = true): void {
  DYN_IN.interval = interval;
  DYN_IN.main = main;
  dynStep(s, acting);
}
/** One frame of a controller, today's or one out of git, which took the most steps and their floor (High's here) before the ladder. */
function stepOf(M: Dyn, s: DynState): void {
  (M.dynStep as (...a: unknown[]) => void)(s, true, 256, 256, 64, 128);
}
/** The rung's numbers: the picture's share of the display, and how many times wider the top draws it. */
const asked = (s: DynState): number[] => [s.trace, s.toTop];

/** A packed stack by a build's own modules: a heap deck (its towers reach as a storm's do), a cirrus and a sheet deck. */
const stackOf = (ly: Any): { stack: Float32Array; count: number } => {
  const stack = new Float32Array(ly.CLOUD_STACK_FLOATS);
  const count = ly.packStack([ly.newCloudLayer('cumulus'), ly.newCloudLayer('cirrus'), ly.newCloudLayer('stratocumulus')], ly.newStackFrame(), stack);
  return { stack, count };
};

// ------------------------------------------------------------------------------------------------ 7's child: the allocation window
if (process.argv[2] === 'alloc') {
  // ('leak': the controller with a fault planted, a rung's numbers handed over in a list made each frame, which the window must show.)
  const M = process.argv[3] === 'leak' ? await withFault<Dyn>(DYN_FILE, '  s.toTop = C.trace / s.trace;\n', '  s.toTop = C.trace / s.trace;\n  (globalThis as unknown as { rung: number[] }).rung = [s.trace, s.toTop];\n') : NOW;
  let scavenges = 0;
  const watch = new PerformanceObserver((list) => {
    for (const e of list.getEntries()) if ((e as unknown as { detail?: { kind?: number } }).detail?.kind === perfConstants.NODE_PERFORMANCE_GC_MINOR) scavenges++;
  });
  watch.observe({ entryTypes: ['gc'] });
  const young = (): number => v8.getHeapSpaceStatistics().find((x) => x.space_name === 'new_space')?.space_used_size ?? 0;
  const tick = () => new Promise((r) => setImmediate(r));
  standAtQuality('high');
  M.DYN_CLOCK.trusted = true;
  const s = M.DYN_STATE;
  const I = M.DYN_IN;
  M.dynReset(s);
  const { stack, count } = stackOf(await import('../../../src/sky/clouds/cloudLayers.ts'));
  // A load that comes and goes: a calm (raises), a stretch over the target (lowerings), a calm, a panic, the main thread's own stretch; the
  // card answering beside it. Every number a kept record's: the frame's loop reads them from typed arrays.
  const IV = new Float64Array([10.5, 10.5, 10.5, 10.5, 25.5, 10.5, 10.5, 10.5, 10.5, 10.5, 10.5, 40.5, 10.5, 10.5, 25.5, 10.5]);
  const MN = new Float64Array([3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 22.5, 3.5]);
  let k = 0;
  const frames = (n: number): void => {
    for (let i = 0; i < n; i++) {
      const at = (k >> 9) & 15;
      I.interval = IV[at];
      I.main = MN[at];
      I.held = (k & 4095) === 7;
      M.dynCard(s, IV[at] * 0.25);
      M.dynStep(s, true);
      writeReachInto(CLOUD_U, stack, count);
      writeWayInto(CLOUD_U);
      // Step 6b: the bands' guard, its marks crossed both ways by the same load.
      M.dynBands(4);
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
    // (The observer is told of a collection some turns after it: one turn missed a window's, and its bytes read as few.)
    for (let i = 0; i < 10; i++) await tick();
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

// ------------------------------------------------------------------------------------------------ 1. off, and the ladder's top
{
  const wrong: string[] = [];
  for (const tier of TIERS) {
    standAtQuality(tier);
    for (const on of [0, 1]) {
      const s = new DynState();
      DYN_TUNE.on = on;
      for (let i = 0; i < 200; i++) frame(s, on ? 12 : 40, 2);
      if (s.level !== 0 || asked(s).join() !== [T.trace, 1].join()) wrong.push(`${tier} ${on}: ${s.level} ${asked(s)}`);
    }
  }
  standAtQuality('high');
  ok(wrong.length === 0, `off under any load, and on at the ladder's top, the picture's size is the dial's own to the bit at every tier${wrong.length ? `: ${wrong.join('; ')}` : ''}`);
  ok(DYN_TUNE.on === START.on && SHIPS.on === tierStart('give.on', 'high') && SHIPS.fps === tierStart('give.fps', 'high') && TIERS.every((t) => tierStart('give.fps', t) === SHIPS.fps && tierStart('give.on', t) === 1) && SHIPS.traceLeast === 0.35 && START.fps === 60, `it starts on at every quality, aiming at ${SHIPS.fps} frames a second on every machine (their answer), down to 0.35 of the display (theirs); the loads below are read at an aim of 60`);
}

// ------------------------------------------------------------------------------------------------ 2. under load
{
  DYN_CLOCK.trusted = false;
  // Down the ladder at each tier: a rung at a time, each after the window settles, a smaller picture at each.
  const wrong: string[] = [];
  const walks: string[] = [];
  for (const tier of TIERS) {
    standAtQuality(tier);
    const row = { trace: tierStart('clouds.trace', tier) };
    const s = new DynState();
    const seen: number[][] = [asked(s)];
    const at: number[] = [];
    let least = DYN_WINDOW * 2;
    for (let i = 0; i < 400; i++) {
      const was = s.level;
      frame(s, 25, 4);
      if (s.level === was) continue;
      if (s.level !== was + 1) wrong.push(`${tier}: from rung ${was} to ${s.level} at once`);
      if (at.length) least = Math.min(least, i - at[at.length - 1]);
      at.push(i);
      seen.push(asked(s));
    }
    const [top, ...sizes] = seen;
    const ratio = sizes.map((x, i) => x[0] / (i ? sizes[i - 1][0] : top[0]));
    if (seen.length !== 4 || DYN_LADDER.length !== 4 || s.level !== DYN_END || s.lowered !== DYN_END) wrong.push(`${tier}: ${seen.length} rungs seen, at ${s.level}`);
    if (!sizes.every((x, i) => x[0] < (i ? sizes[i - 1][0] : row.trace) && Math.abs(x[1] - row.trace / x[0]) < 1e-12 && Math.abs(ratio[i] - ratio[0]) < 1e-12) || sizes[sizes.length - 1][0] !== 0.35) wrong.push(`${tier}: the sizes ${JSON.stringify(sizes)}`);
    if (least < DYN_SETTLE) wrong.push(`${tier}: two lowerings ${least} frames apart`);
    if (DYN_WHY[s.why] !== "at the ladder's end and still over the target: the clouds have no more to give") wrong.push(`${tier}: it says "${DYN_WHY[s.why]}"`);
    walks.push(`${tier} ${seen.map((x) => x[0].toFixed(2)).join(' > ')}`);
  }
  ok(wrong.length === 0, `at 40 frames a second with the main thread free it goes down a rung at a time, each after the window settles: the picture's size, even in ratio, in three to 0.35, and says there plainly that the clouds have no more to give (${walks.join('; ')})${wrong.length ? `: ${wrong.join('; ')}` : ''}`);
  standAtQuality('high');
  // The ladder never asks for a larger picture than the dial does, its end set over the dial taken as it stands.
  const s = new DynState();
  s.level = DYN_END;
  T.trace = 0.3;
  dynRungInto(s);
  const under = asked(s).join();
  standAtQuality('high');
  tuneDyn({ traceLeast: 0.5 });
  dynRungInto(s);
  const moved = asked(s).join();
  Object.assign(DYN_TUNE, START);
  ok(under === '0.3,1' && moved === '0.5,2', `a dial set by hand under the ladder's end is taken as it stands (${under}), and the ladder's end is a dial (${moved})`);
  // The three sizes are the last three rungs of the build whose ladder gave the far steps and the storms' reach away before them, out of
  // git over today's dials: to the bit, at every tier and with either end moved by hand. The first comes two rungs sooner.
  const LONGER = 'a180211';
  const longer = await atBase<Dyn>(DYN_FILE, LONGER);
  if (longer) {
    const apart: string[] = [];
    let sizesHeld = 0;
    const sizesOf = (M: Dyn, from: number): number[] => {
      M.DYN_TUNE.traceLeast = DYN_TUNE.traceLeast;
      const q = new M.DynState();
      return [0, from, from + 1, from + 2].flatMap((level) => {
        q.level = level;
        M.dynRungInto(q);
        return asked(q);
      });
    };
    for (const tier of TIERS)
      for (const trace of [0, 0.93, 0.61, 0.3])
        for (const end of [START.traceLeast, 0.2, 0.57, 1]) {
          standAtQuality(tier);
          if (trace) T.trace = trace;
          DYN_TUNE.traceLeast = end;
          const mine = sizesOf(NOW, 1);
          const his = sizesOf(longer, 3);
          sizesHeld++;
          if (!mine.every((v, i) => Object.is(v, his[i]))) apart.push(`${tier}, ${trace || 'its own'} to ${end}: ${mine} against ${his}`);
        }
    Object.assign(DYN_TUNE, START);
    longer.DYN_TUNE.traceLeast = START.traceLeast;
    standAtQuality('high');
    ok(apart.length === 0 && longer.DYN_END === 5, `the top and the three sizes are ${LONGER}'s own top and its rungs 3, 4 and 5 to the bit, at every tier, with the dial and the ladder's end moved too (${sizesHeld} ladders)${apart.length ? `: ${apart[0]}` : ''}`);
    /** Frames of a steady load (40 a second, the main thread free) until the picture is smaller than the dial's. */
    const until = (M: Dyn): number => {
      M.DYN_CLOCK.trusted = false;
      const q = new M.DynState();
      let n = 0;
      while (!(q.trace < T.trace) && n < 1000) {
        M.DYN_IN.interval = 25;
        M.DYN_IN.main = 4;
        M.dynStep(q, true);
        n++;
      }
      return n;
    };
    const [soon, late] = [until(NOW), until(longer)];
    ok(soon === DYN_WINDOW && late - soon === 2 * (DYN_SETTLE + 1), `the first smaller picture comes after ${soon} frames of load where it took ${late}: ${late - soon} frames sooner, the two rungs that stood before it (${(((late - soon) * 25) / 1000).toFixed(2)} s at 40 frames a second)`);
  } else console.log(`note: git could not hand over ${LONGER}, so its sizes and its frames are not held beside today's`);
  const first = new DynState();
  for (let i = 0; i < DYN_WINDOW - 1; i++) frame(first, 25, 4);
  ok(first.lowered === 0, `no decision before the window holds ${DYN_WINDOW} frames`);
  // The report's words, on the game's own state.
  dynReset(DYN_STATE);
  for (let i = 0; i < 400; i++) frame(DYN_STATE, 25, 4);
  const said = dynReport() as Any;
  ok(said.level === DYN_END && said.rungs === 3 && /^the ladder's end/.test(said.rung) && said.picture === 0.35 && /no more to give/.test(said.last) && !('steps' in said) && !('farSteps' in said) && !('stormReachM' in said), `the report says the rung, the picture it draws and that the ladder's end still misses the target ("${said.rung}", "${said.last}")`);
  dynReset(DYN_STATE);
  const busy = new DynState();
  for (let i = 0; i < 400; i++) frame(busy, 25, 22);
  ok(busy.lowered === 0 && busy.level === 0 && busy.why === 5, 'with the main thread holding the frame (22 ms of 25), the clouds keep their quality');
  const held = new DynState();
  DYN_IN.held = true;
  for (let i = 0; i < 400; i++) frame(held, 25, 4);
  DYN_IN.held = false;
  const cut = new DynState();
  for (let i = 0; i < 400; i++) frame(cut, 25, 4, false);
  ok(held.ivN === 0 && held.level === 0 && cut.ivN === 0 && cut.level === 0, 'held (a journey, a loading screen) or not acting (a cut of the camera), nothing is sampled and nothing moves');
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
  standAtQuality('high');
  DYN_CLOCK.trusted = false;
  const s = new DynState();
  for (let i = 0; i < 400; i++) frame(s, 25, 4);
  let frames = 0;
  while (s.level > 0 && frames < 20_000) {
    frame(s, 12, 4);
    frames++;
  }
  ok(s.level === 0 && s.raised === DYN_END && asked(s).join() === [T.trace, 1].join(), `after a calm it comes up a rung at a time (each after ${DYN_TUNE.calm} s within the target), back to the top to the bit (${frames} frames at 12 ms)`);
  ok(frames * 12 >= DYN_END * DYN_TUNE.calm * 1000 - 1e-6, 'never sooner than a whole calm a raise');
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
  ok(need0 === DYN_TUNE.calm && b.raised === 1 && b.lowered === DYN_END + 1 && b.calmNeed === 2 * need0, `a lowering soon after a raise doubles the next calm (${need0} s to ${b.calmNeed} s): a screen at its edge tries less often`);
}

// ------------------------------------------------------------------------------------------------ 4. the panic
{
  standAtQuality('high');
  const s = new DynState();
  for (let i = 0; i < DYN_WINDOW + 4; i++) frame(s, 15, 3);
  for (let i = 0; i < DYN_TUNE.panic - 1; i++) frame(s, 40, 3);
  const one = s.level;
  frame(s, 40, 3);
  ok(DYN_TUNE.panic === 3 && one === 0 && s.level === DYN_END && s.panics === 1 && s.trace === 0.35, `three frames in a row past twice the target (40 ms against ${(2000 / 60).toFixed(1)}) go to the ladder's end at once; two do not`);
  // Frames held at twice the target exactly, give or take the clock's waver (a 60 Hz screen's ordinary miss), are over it and no panic.
  const p = new DynState();
  for (let i = 0; i < DYN_WINDOW; i++) frame(p, 1000 / 30 + (i % 2 ? 0.2 : -0.2), 3);
  ok(p.panics === 0 && p.level === 1, 'frames of 33.3 ms, twice the target give or take the waver of the clock, go down a rung and are no panic');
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
  ok(q.level === DYN_END && q.panics === 1, 'after them the panic stands as before');
}

// ------------------------------------------------------------------------------------------------ 5. the card's clock
{
  standAtQuality('high');
  DYN_CLOCK.trusted = true;
  // Clouds spoiled for nothing (a city's streets at 33 ms a frame with the clouds taking 2): they keep their quality, at the panic's mark
  // too; taking 14 of the same frame they give way.
  const at = (M: Dyn, iv: number, clouds: number, trusted = true): DynState => {
    const s = new M.DynState();
    M.DYN_CLOCK.trusted = trusted;
    for (let i = 0; i < 400; i++) {
      M.dynCard(s, clouds / s.toTop);
      M.DYN_IN.interval = iv;
      M.DYN_IN.main = 4;
      M.dynStep(s, true);
    }
    M.DYN_CLOCK.trusted = true;
    return s;
  };
  const kept = at(NOW, 33, 2);
  const slow = at(NOW, 45, 2);
  const gave = at(NOW, 33, 14);
  ok(kept.lowered === 0 && kept.level === 0 && kept.why === 6 && slow.lowered === 0 && slow.panics === 0, `with the card's clock, clouds taking 2 ms of a 33 ms frame keep their quality ("${DYN_WHY[kept.why]}"), and of a 45 ms one, past the panic's mark, too`);
  ok(gave.level === DYN_END && gave.why === 7, 'taking 14 of the same 33 they give way, to the end where it still misses');
  ok(at(NOW, 33, 2, false).level === DYN_END, "with no clock trusted (his Mac) the frame's interval alone decides, as before");
  const noRule = await withFault<Dyn>(DYN_FILE, 'if (over && !little) {', 'if (over) {');
  const noSpare = await withFault<Dyn>(DYN_FILE, 's.level < DYN_END && !spared', 's.level < DYN_END');
  ok(at(noRule, 33, 2).level === DYN_END && at(noSpare, 45, 2).panics > 0, '(planted: without the rule the same 2 ms of clouds go to the end, by the lowering and by the panic)');
  // The rule's own number: the clouds' share of what the frame stands over its target, whatever the rung.
  const edge = 0.3 * (33 - 1000 / 60);
  ok(at(NOW, 33, edge - 0.01).level === 0 && at(NOW, 33, edge + 0.01).level === DYN_END, `the line is ${START.cardShare} of the overrun (${edge.toFixed(2)} ms of clouds at 33 ms)`);
  DYN_TUNE.cardShare = 0;
  const never = at(NOW, 33, 0.01).level;
  Object.assign(DYN_TUNE, START);
  ok(never === DYN_END, 'at nought it never holds them');
  // Step 6b's check: the card's time taken one frame in `cardEvery` (three's timer on every frame made 2.8 KB of records a frame on
  // Dantooine's storm view from the ground), and none while held, on a cut, off, or with no clock trusted.
  const t = new DynState();
  const asks: number[] = [];
  for (let i = 0; i < 800; i++) {
    frame(t, 12, 4);
    if (t.timeCard) asks.push(i);
  }
  const even = asks.every((v, i) => i === 0 || v - asks[i - 1] === DYN_TUNE.cardEvery);
  ok(DYN_TUNE.cardEvery === 8 && asks.length === 800 / 8 && even, `with the clock trusted the clouds' card is timed one frame in ${DYN_TUNE.cardEvery} (${asks.length} of 800, evenly)`);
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
  ok(heldN === 0 && flyN === 0 && offN === 0 && blindN === 0, `never while held (${heldN}), on a cut (${flyN}), off (${offN}) or with no clock trusted (${blindN})`);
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
  // The clouds' consolidation, C1.3 (the Mac's step A): the bands only for a stuck frame. Ultra keeps its four as the guard's ceiling.
  ok(DYN_TUNE.bandFrom === 150 && DYN_TUNE.bandSafe === 150 && START.bandFrom === 150, `the bands' mark and the try's are 150 ms (C1.3): only a stuck frame bands the march`);
  let macBanded = 0;
  for (const ms of [52, 67, 92, 111]) if (band(ms, 6, 600) > 1) macBanded++;
  ok(macBanded === 0 && !B.on, "the Mac's frames at Ultra (52 to 92 ms in his soak, 111 at High in Kashyyyk's storm) draw the march whole: every band past the first cost it 12 to 15 ms");
  ok(band(200, 6, 12) === 4 && B.on, 'a stuck frame (200 ms, the main thread free) puts its tier\'s four bands on within a dozen frames');
  ok(band(120, 6, 20) === 4, 'once on, they hold above three quarters of the mark (112.5 ms: no flapping at its edge) until the retry\'s seconds have passed');
  B.on = false;
  band(8, 5, 600);
  band(200, 6, 12);
  // C1.3's coherence (the skeptic's correction 6): a banded frame in the hold (120 ms, past three quarters of the mark) is tried whole
  // after the retry's seconds, and the bands go when it runs whole under the mark; at the old try's mark of 45 it never could be.
  const hold = (safe: number): { tries: number; on: boolean } => {
    DYN_TUNE.bandSafe = safe;
    B.on = false;
    B.trying = 0;
    band(8, 5, 600);
    band(200, 6, 12);
    const t0 = B.tries;
    let drawn = 4;
    for (let t = 0; t < 30000; ) {
      const iv = drawn > 1 ? 120 : 80;
      t += iv;
      DYN_IN.interval = iv;
      DYN_IN.main = 6;
      drawn = dynBands(4);
    }
    return { tries: B.tries - t0, on: B.on };
  };
  const at150 = hold(150);
  const at45 = hold(45);
  DYN_TUNE.bandSafe = START.bandSafe;
  ok(at150.tries >= 1 && !at150.on && at45.tries === 0 && at45.on, `a frame banded at 120 ms whose march runs whole in 80 is tried and let go at the try's mark of 150 (${at150.tries} tries), never at the old 45 (${at45.tries} tries, the bands on for good)`);
  B.on = false;
  B.trying = 0;
  band(8, 5, 600);
  // The mechanism at step 6b's numbers, set here: the marks 25 and 45 ms, Ultra's four bands.
  DYN_TUNE.bandFrom = 25;
  DYN_TUNE.bandSafe = 45;
  ok(band(8, 5, 600) === 1 && !B.on, `at 125 frames a second (8 ms) the march is drawn whole: each band past the first costs the slowest rays' wait again (from ${DYN_TUNE.bandFrom} ms)`);
  ok(band(52, 6, 12) === 4 && B.on, 'at a mark of 25 ms, a 52 ms frame (the main thread free) puts its tier\'s four bands on within a dozen frames');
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
  ok(DYN_TUNE.bandSafe === 45 && DYN_TUNE.bandRetry === 4, `a try of the march whole under a banded frame of ${DYN_TUNE.bandSafe} ms (set here), after ${DYN_TUNE.bandRetry} s of bands`);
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
  // Back to the guard's own marks (C1.3's 150 and 150) for what follows.
  DYN_TUNE.bandFrom = START.bandFrom;
  DYN_TUNE.bandSafe = START.bandSafe;
  B.on = false;
  B.trying = 0;
}

// ------------------------------------------------------------------------------------------------ 5c. the hidden page (C1.2)
// The clouds' consolidation, C1.2: the first frame back from a hidden tab hands over the whole hidden span as one interval. Today's
// guard and give-way (85b8ff2's, loaded out of git) read it; the mark (`DYN_IN.away`, `dynWatchPage`) and the bound (`DYN_STALL_MS`)
// leave it unread. Every number the guard reads is set here: the mark (`bandFrom`), the try's mark (`bandSafe`) and the tier's bands.
{
  const C1_BASE = '85b8ff2a62fc0712899e2ca3c2dcca8beec7623a';
  const old = await atBase<Dyn>(DYN_FILE, C1_BASE);
  const now = NOW;
  /** Banded frames after one long frame (`gap` ms) in a steady 8 ms frame, the mark set on it or not, at `from` ms with four bands. */
  const afterGap = (M: Dyn, gap: number, mark: boolean, from: number): number => {
    const B = M.DYN_BANDS;
    const I = M.DYN_IN as typeof DYN_IN;
    M.DYN_TUNE.bandFrom = from;
    M.DYN_TUNE.bandSafe = 45;
    M.DYN_TUNE.bandRetry = 4;
    B.iv = 16.5;
    B.mn = 0.5;
    B.on = false;
    B.trying = 0;
    I.held = false;
    I.built = false;
    const step = (iv: number): number => {
      I.interval = iv;
      I.main = 4;
      return M.dynBands(4);
    };
    for (let i = 0; i < 600; i++) step(8);
    if (mark) I.away = true;
    step(gap);
    I.away = false;
    let banded = 0;
    for (let i = 0; i < 2000; i++) if (step(8) > 1) banded++;
    return banded;
  };
  if (old) {
    const was = afterGap(old, 30000, false, 25);
    ok(was > 250 && was < 400, `today's fault, out of git: one 30,000 ms frame (a hidden tab's return) holds four bands on for ${was} frames of a steady 8 ms frame (bandFrom 25)`);
  } else console.log('note: git could not hand over 85b8ff2, so today\'s fault is not shown');
  ok(afterGap(now, 30000, true, 25) === 0 && afterGap(now, 30000, true, 150) === 0, 'with the mark, the frame back from a hidden page moves no band (bandFrom 25 and 150, four bands)');
  ok(afterGap(now, 30000, false, 25) === 0 && afterGap(now, 5000, false, 150) === 0, `nor does any stall past ${DYN_STALL_MS} ms without the mark (a debugger, a collection, the browser's own)`);
  const stuck = afterGap(now, 900, false, 150);
  ok(stuck > 0 && stuck < 100, `a stuck frame of the card's under the bound is still the guard's (900 ms: four bands for ${stuck} frames at bandFrom 150)`);
  // The give-way: a window within the target with the clouds given way; one frame of two minutes hidden. Today's raises at once (two
  // minutes of calm in one frame).
  const raisedBy = (M: Dyn, mark: boolean): number => {
    const I = M.DYN_IN as typeof DYN_IN;
    M.DYN_TUNE.on = 1;
    I.held = false;
    I.built = false;
    const s = new M.DynState();
    const f = (iv: number, mn: number): void => {
      I.interval = iv;
      I.main = mn;
      stepOf(M, s);
    };
    for (let i = 0; i < 400; i++) f(25, 4);
    for (let i = 0; i < 60; i++) f(15, 4);
    const before = s.raised;
    if (mark) I.away = true;
    f(120000, 4);
    I.away = false;
    f(15, 4);
    return s.raised - before;
  };
  standAtQuality('high');
  if (old) ok(raisedBy(old, false) === 1, "today's give-way, out of git: one frame two minutes long within the target raises the lowered steps at once (two minutes of calm in one frame)");
  ok(raisedBy(now, true) === 0 && raisedBy(now, false) === 0, 'with the mark, and past the bound without it, that frame raises nothing: the calm is counted only over frames of play');
  ok(DYN_STALL_MS === 1000, `the bound is ${DYN_STALL_MS} ms, ten times the slowest frame of play read on his Mac`);
  DYN_IN.away = false;
  DYN_TUNE.bandFrom = START.bandFrom;
  DYN_TUNE.bandSafe = START.bandSafe;
  DYN_TUNE.bandRetry = START.bandRetry;
  DYN_BANDS.on = false;
  DYN_BANDS.trying = 0;
}
// The listener is made once, outside the frame; the app spends the mark at the frame's end, after its readers.
{
  let added = 0;
  let fire: (() => void) | null = null;
  const doc = { addEventListener: (_t: 'visibilitychange', fn: () => void) => { added++; fire = fn; } };
  dynWatchPage(doc);
  dynWatchPage(doc);
  dynWatchPage(null);
  DYN_IN.away = false;
  (fire as (() => void) | null)?.();
  ok(added === 1 && DYN_IN.away === true, 'one visibility listener, however often asked; a change of the page marks the next frame away');
  DYN_IN.away = false;
  const main = readFileSync(fileURLToPath(new URL('../../../src/main.ts', import.meta.url)), 'utf8');
  // The bands put the clear and the scissor back whatever a band's render throws (the march's own `marchInBands`, through its prototype).
  const into = { width: 64, height: 40, viewport: new THREE.Vector4(0, 0, 64, 40), scissorTest: false, scissor: new THREE.Vector4(0, 0, 64, 40) };
  let renders = 0;
  const r = {
    autoClear: true,
    render: () => {
      if (++renders === 2) throw new Error('a band failed');
    },
  };
  const bands = (GpuCloudPass.prototype as unknown as { marchInBands: (r: unknown, into: unknown, mesh: unknown, n: number) => void }).marchInBands;
  let threw = false;
  try {
    bands.call({}, r, into, {}, 4);
  } catch {
    threw = true;
  }
  ok(threw && renders === 2 && r.autoClear === true && into.scissorTest === false && into.scissor.x === 0 && into.scissor.y === 0 && into.scissor.z === 64 && into.scissor.w === 40, 'a band whose render throws leaves the clear on and the target unscissored, as they stood');
  const one = { autoClear: true, render: () => {} };
  bands.call({}, one, into, {}, 1);
  ok(one.autoClear === true && into.scissorTest === false, 'one band is the one render, as it was');
  // Below the ladder's top the picture is a part of its target: the bands share out its own rows, every one of them with rays to
  // march, and the scissor goes back to the whole target.
  into.viewport.set(0, 0, 45, 27);
  const rows: number[][] = [];
  bands.call({}, { autoClear: true, render: () => rows.push([into.scissor.y, into.scissor.w, into.scissor.z]) }, into, {}, 4);
  let at = 0;
  const joined = rows.every(([y, n, w]) => {
    const good = y === at && n > 0 && w === 45 && y % 2 === 0;
    at = y + n;
    return good;
  });
  ok(rows.length === 4 && joined && at === 27 && into.scissor.z === 64 && into.scissor.w === 40, `four bands over a part 45 by 27 of a target 64 by 40 walk its rows once each, none of them empty (${rows.map((r) => r[1]).join(', ')}), and leave the whole target unscissored`);
  ok(/dynWatchPage\(typeof document === 'undefined' \? null : document\);/.test(main) && /DYN_IN\.built = made\.made > 0 \|\| phase !== 'play';\r?\n(\s*\/\/[^\n]*\r?\n)*\s*DYN_IN\.away = false;/.test(main) && !/timer\.connect\(/.test(main), "the app watches the page once at its run and spends the mark where it writes `built`; the frame's timer is never connected (every other reader's real interval stays)");
}

// ------------------------------------------------------------------------------------------------ 5d. the ladder in the march's uniforms
{
  // At the ladder's top every number the march's frame writes (its dials, its reach and its way) is the build before the ladder's to the
  // bit, that build's whole tree loaded out of git with its own tune and controller, at every tier, with a storm standing and without.
  const LADDER_BASE = '0bde8a8';
  const OLD = extractOldSrc(LADDER_BASE);
  process.on('exit', () => {
    try {
      rmSync(dirname(OLD), { recursive: true, force: true });
    } catch {
      /* a temporary folder the system clears in its own time */
    }
  });
  register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [OLD, join(REPO, 'src')], packageBase: join(REPO, 'package.json') } });
  const at = async (p: string): Promise<Any> => await import(pathToFileURL(join(OLD, p)).href);
  const old = await at('sky/clouds/cloudMarch.ts');
  const OT = await at('sky/clouds/cloudTune.ts');
  const OD = await at('sky/clouds/cloudDyn.ts');
  const OLY = await at('sky/clouds/cloudLayers.ts');
  const OST = await at('sky/clouds/cloudStorm.ts');
  const LY = await import('../../../src/sky/clouds/cloudLayers.ts');
  const ST = await import('../../../src/sky/clouds/cloudStorm.ts');
  const mine = stackOf(LY);
  const his = stackOf(OLY);
  /** Every number of a build's march uniforms by name. */
  const numbersOf = (u: Any): Map<string, number> => {
    const out = new Map<string, number>();
    const add = (x: Any, p: string): void => {
      if (x && typeof x.x === 'number') for (const k of ['x', 'y', 'z', 'w']) out.set(`${p}.${k}`, x[k]);
      else if (x && x.elements) x.elements.forEach((e: number, i: number) => out.set(`${p}[${i}]`, e));
    };
    for (const k of Object.keys(u)) if (Array.isArray(u[k])) u[k].forEach((x: Any, i: number) => add(x, `${k}[${i}]`));
    else add(u[k], k);
    return out;
  };
  const differ = (a: Map<string, number>, b: Map<string, number>): string[] => [...new Set([...a.keys(), ...b.keys()])].filter((k) => !Object.is(a.get(k), b.get(k)));
  type Writers = Pick<typeof MARCH, 'CLOUD_U' | 'writeDials' | 'writeReachInto' | 'writeWayInto'>;
  /** The march's uniforms as today's frame (or one with a fault planted) writes them with the ladder on rung `level`. */
  const now = (level: number, count = mine.count, M: Writers = MARCH): Map<string, number> => {
    DYN_STATE.level = level;
    dynRungInto(DYN_STATE);
    M.writeDials(M.CLOUD_U);
    M.writeReachInto(M.CLOUD_U, count ? mine.stack : null, count);
    M.writeWayInto(M.CLOUD_U);
    const out = numbersOf(M.CLOUD_U);
    // (The border of the clouds that are walked has numbers of its own, which that build had none of; `cloudBorder.test.ts` holds that none asked leaves the march as it was.)
    for (const k of [...out.keys()]) if (/^bd\[/.test(k)) out.delete(k);
    return out;
  };
  /** What the ladder's rungs move of them, against its top. */
  const movedBy = (M: Writers = MARCH): string[] => {
    const top = now(0, mine.count, M);
    return Array.from({ length: DYN_END }, (_, i) => differ(now(i + 1, mine.count, M), top)).flat();
  };
  const was = (count = his.count): Map<string, number> => {
    OD.DYN_STATE.level = 0;
    old.writeDials(old.CLOUD_U);
    old.writeReachInto(old.CLOUD_U, count ? his.stack : null, count);
    old.writeWayInto(old.CLOUD_U);
    const out = numbersOf(old.CLOUD_U);
    // (Its glow toward the sun stood in two numbers its shader multiplied; today's is their one product, and the second's lane is free.)
    out.set('l7.z', out.get('l7.z')! * out.get('pl4.w')!);
    out.delete('pl4.w');
    return out;
  };
  const wrong: string[] = [];
  const moves: string[] = [];
  let numbers = 0;
  for (const tier of TIERS) {
    // (High's own steps are fewer; with "Fine clouds" on they are the recorded build's.)
    standAtQuality(tier, { ...DEFAULT_SETTINGS, cloudFine: tier === 'high' ? 1 : -1 });
    OT.setCloudTier(tier);
    for (const storm of [0, 1]) {
      // (A storm standing in the sheet deck, which the heap types' towers do not raise.)
      ST.STORM_LAYERS[2 * ST.STORM_LAYER_FLOATS] = storm;
      OST.STORM_LAYERS[2 * OST.STORM_LAYER_FLOATS] = storm;
      const top = now(0);
      numbers = top.size;
      // (The second layer is high cirrus alone: the high clouds' sheet, which nothing walks, so it has no reach and no band here.)
      const d = differ(top, was()).filter((k) => !/^rch\[1\]\.[xzw]$|^pl4\.w$/.test(k));
      if (top.get('rch[1].x') !== 0 || top.get('rch[1].z') !== 1e9 || top.get('rch[1].w') !== -1e9) d.push("the sheet's layer is walked");
      if (d.length) wrong.push(`${tier}${storm ? ' storm' : ''}: ${d.join(' ')}`);
      const seen = movedBy();
      if (seen.length) moves.push(`${tier}${storm ? ' storm' : ''}: ${seen.join(' ')}`);
      if (CLOUD_U.st.x !== T.raisedSteps || CLOUD_U.st.y !== T.raisedStepsHorizon || CLOUD_U.t1.x !== T.farSteps || CLOUD_U.t1.y !== T.stormReach) moves.push(`${tier}: the steps or the reach gave way`);
    }
    if (differ(now(0, 0), was(0)).some((k) => k !== 'pl4.w')) wrong.push(`${tier}, a clear sky`);
  }
  ST.STORM_LAYERS[2 * ST.STORM_LAYER_FLOATS] = 0;
  OST.STORM_LAYERS[2 * OST.STORM_LAYER_FLOATS] = 0;
  standAtQuality('high', { ...DEFAULT_SETTINGS });
  OT.setCloudTier('high');
  const coarser = differ(now(0), was()).filter((k) => !/^rch\[1\]\.[xzw]$|^pl4\.w$/.test(k)).sort().join(' ');
  ok(coarser === 'st.x st.y', `High by itself writes the even steps otherwise, and nothing else (${coarser})`);
  QUALITY_NOW.own = null;
  ok(wrong.length === 0 && numbers > 200, `at the ladder's top every number of the march's uniforms (${numbers}) is ${LADDER_BASE}'s to the bit at every tier, High's with "Fine clouds" on, with a storm standing, with none and in a clear sky, but the high cirrus's reach and band, nought and none since it is a sheet${wrong.length ? `: ${wrong.join('; ')}` : ''}`);
  ok(moves.length === 0, `and no rung moves any of them: the steps, the far steps and every reach are the dials' own down the whole ladder${moves.length ? `: ${moves.join('; ')}` : ''}`);
  const shorter = movedBy(await withFault<typeof MARCH>('src/sky/clouds/cloudMarch.ts', 'const reach = storm ? T.stormReach : T.reach;', 'const reach = storm && DYN_STATE.level < 1 ? T.stormReach : T.reach;'));
  const fewer = movedBy(await withFault<typeof MARCH>('src/sky/clouds/cloudMarch.ts', 'u.t1.x = T.farSteps;', 'u.t1.x = DYN_STATE.level < 1 ? T.farSteps : 64;'));
  ok(shorter.includes('t1.y') && shorter.includes('rch[0].x') && [...new Set(fewer)].join() === 't1.x', `(planted: a rung that shortens the storms' reach moves ${[...new Set(shorter)].join(' ')}, one that takes far steps away ${[...new Set(fewer)].join(' ')})`);
  dynReset(DYN_STATE);
  standAtQuality('high');
  const table = `${giveWayActs(false)}/${giveWayActs(true)}`;
  ok(table === 'true/false', `the ladder reaches the march but on a cut, flying as on foot (${table})`);
}

// ------------------------------------------------------------------------------------------------ 6. a live frame
// The controller fed a frame whose time follows its own last answer: what the frame spends besides the clouds, and the clouds at the
// rung stood on (as their picture's width). The card's answers come three frames late, as three's timer hands them over. The changes are
// read off the level alone.
{
  interface Load {
    /** The rest of the frame and the clouds at the ladder's top, ms, by the seconds run. */
    rest: (t: number) => number;
    clouds: (t: number) => number;
    seconds: number;
    trusted: boolean;
    /** The screen's step the interval is rounded up to, ms (nought: none), and how far a frame wavers, ms either way. */
    step?: number;
    waver?: number;
    /** How far the clock that reads the frames wavers, ms either way (a frame read long, the next is read short by as much). */
    clock?: number;
    /** The power of their picture's width the clouds' time falls by (1; the split study's 1.1 to 1.6), and the aim, frames a second. */
    fall?: number;
    fps?: number;
  }
  interface Run {
    s: DynState;
    /** Each change: when, to which rung. */
    moves: { t: number; level: number }[];
    changesFrom: (t: number) => number;
  }
  const live = (M: Dyn, l: Load): Run => {
    Object.assign(M.DYN_TUNE, M === NOW ? START : {});
    M.DYN_TUNE.fps = l.fps ?? START.fps;
    M.DYN_CLOCK.trusted = l.trusted;
    const I = M.DYN_IN;
    I.held = false;
    I.built = false;
    I.away = false;
    const s = new M.DynState();
    const moves: { t: number; level: number }[] = [];
    const late: { in: number; ms: number }[] = [];
    let seed = 1;
    let level = s.level;
    let read = 0;
    for (let t = 0; t < l.seconds; ) {
      const now = l.clouds(t) * (M === NOW || 'toTop' in s ? 1 / Math.pow(s.toTop, l.fall ?? 1) : 1 - 0.5 * s.level);
      seed = (seed * 16807) % 2147483647;
      let iv = l.rest(t) + now + (l.waver ?? 0) * (2 * (seed / 2147483647) - 1);
      if (l.step) iv = Math.ceil(iv / l.step - 1e-9) * l.step;
      if (l.clock) {
        const off = l.clock * (2 * (seed / 2147483647) - 1);
        iv += off - read;
        read = off;
      }
      t += iv * 0.001;
      I.interval = iv;
      I.main = 4;
      stepOf(M, s);
      if (s.timeCard) late.push({ in: 3, ms: now });
      for (const c of late) c.in--;
      while (late.length && late[0].in <= 0) M.dynCard(s, late.shift()!.ms);
      if (s.level !== level) moves.push({ t, level: s.level });
      level = s.level;
    }
    M.DYN_CLOCK.trusted = false;
    return { s, moves, changesFrom: (from) => moves.filter((m) => m.t >= from).length };
  };
  const at = (v: number) => () => v;
  standAtQuality('high');
  // Pumping: loads whose edge stands between two rungs, the rung above over the line and the one below under it, so every raise is taken
  // back. The calm must double to its most, and the clouds then try once in it. (rest, clouds at the top; ms)
  const EDGES: readonly [number, number][] = [
    [12, 6.5],
    [10, 9],
    [13, 8],
    [16, 6],
    [3.5, 30],
  ];
  const minutes = (r: Run): number => r.changesFrom(300) / 5;
  const pumped = (M: Dyn, trusted: boolean, waver = 0) => EDGES.map(([rest, clouds]) => live(M, { rest: at(rest), clouds: at(clouds), seconds: 600, trusted, waver }));
  const quiet = [...pumped(NOW, false), ...pumped(NOW, true), ...pumped(NOW, false, 1.5), ...pumped(NOW, true, 1.5)];
  const settled = quiet.every((r) => minutes(r) <= 2.2 && r.s.level > 0);
  ok(settled && quiet.filter((r) => r.s.calmNeed === START.calmMost).length >= quiet.length / 2, `no pumping: over ${EDGES.length} loads whose edge stands between two rungs, with a card's clock and none, steady and wavering 1.5 ms, the calm doubles to its ${START.calmMost} s and the clouds go down and up at most once in it (${Math.max(...quiet.map(minutes)).toFixed(1)} changes a minute at most past the fifth minute)`);
  const first = quiet.map((r) => r.moves.filter((m) => m.t < 60).length);
  ok(Math.max(...first) <= DYN_END + 2 * 4, `and in the first minute at most the way down and four tries (${Math.max(...first)} changes)`);
  // The fault of the build before the ladder: a raise already taken back still counted toward "held", so the calm went back to 4 s at every
  // edge and the clouds went down and up every 8 s for as long as the load stood.
  const pumping = await withFault<Dyn>(DYN_FILE, '  s.sinceRaise = -1;\n}', '}');
  const bad = pumped(pumping, false);
  ok(bad.some((r) => minutes(r) > 10 && r.s.calmNeed <= 8), `(planted: a raise taken back still counted as standing, ${Math.max(...bad.map(minutes)).toFixed(1)} changes a minute and the calm never past 8 s)`);
  const before = await atBase<Dyn>(DYN_FILE, '0bde8a8');
  if (before) {
    const r = live(before, { rest: at(12), clouds: at(8), seconds: 600, trusted: false });
    ok(minutes(r) > 10 && r.s.calmNeed <= 8, `(as the build before the ladder did, out of git: ${minutes(r).toFixed(1)} changes a minute)`);
  }
  // The Mac's coarse signal: a 120 Hz screen's frames come in steps of 8.33 ms, so a true 16.9 reads 25. The clouds go to the first rung
  // whose true frame fits two steps, and no further.
  const coarse = (M: Dyn, rest: number, clouds: number): { deepest: number; want: number; r: Run } => {
    const r = live(M, { rest: at(rest), clouds: at(clouds), seconds: 600, trusted: false, step: 1000 / 120 });
    const probe = new DynState();
    let want = DYN_END;
    for (let level = DYN_END; level >= 0; level--) {
      probe.level = level;
      dynRungInto(probe);
      if (rest + clouds / probe.toTop <= 1000 / 60) want = level;
    }
    return { deepest: Math.max(0, ...r.moves.map((m) => m.level)), want, r };
  };
  const LOADS: readonly [number, number][] = [
    [10, 6.8],
    [10, 7],
    [12, 6],
    [9, 13],
    [6, 25],
  ];
  const macs = LOADS.map(([a, b]) => coarse(NOW, a, b));
  ok(macs.every((m) => m.deepest === m.want && minutes(m.r) <= 2.2), `a 120 Hz screen's coarse frames: no rung past the first that brings the true frame under the line (${macs.map((m) => `${m.deepest} of ${m.want}`).join(', ')})`);
  const hasty = await withFault<Dyn>(DYN_FILE, '          s.hold = DYN_SETTLE;\n          raiseTaken(s);', '          s.hold = 0;\n          raiseTaken(s);');
  ok(LOADS.some(([a, b]) => { const m = coarse(hasty, a, b); return m.deepest > m.want; }), '(planted: a decision taken on the frames before the last rung goes past it)');
  // A screen whose own rate is the aim: a frame a little too slow waits for the next refresh and reads twice the aim give or take the
  // clock's waver. It is over, and walks down a rung at a time to the first that fits; it is no panic. (The true frames, ms.)
  const OWN: readonly [number, number, number][] = [
    [60, 11.7, 6],
    [60, 14.2, 6],
    [144, 4.9, 2.5],
  ];
  const own = (M: Dyn): Run[] => OWN.flatMap(([hz, rest, clouds]) => [0.05, 0.2].map((clock) => live(M, { rest: at(rest), clouds: at(clouds), seconds: 600, trusted: false, step: 1000 / hz, clock, fps: hz })));
  const misses = own(NOW);
  ok(misses.every((r) => r.s.panics === 0 && minutes(r) <= 2.2 && r.moves.every((m, i) => i === 0 || Math.abs(m.level - r.moves[i - 1].level) === 1)), `on a screen whose own rate is the aim (60 at 60 Hz, 144 at 144) an ordinary miss is no panic: a rung at a time, ${Math.max(...misses.map(minutes)).toFixed(1)} changes a minute at most past the fifth minute`);
  const bare = await withFault<Dyn>(DYN_FILE, 'iv > 2 * target * (1 + T.over) && free', 'iv > 2 * target && free');
  const jumps = own(bare);
  ok(Math.max(...jumps.map((r) => r.s.panics)) > 5 && Math.max(...jumps.map(minutes)) > 4, `(planted: the panic's mark at twice the aim itself, ${Math.max(...jumps.map((r) => r.s.panics))} panics in ten minutes and ${Math.max(...jumps.map(minutes)).toFixed(1)} changes a minute)`);
  // The edge of the clouds' share of the overrun, with a card's clock: their time falls faster than their picture's width, so a rung climbed
  // reads them dearer at the top. Steady skies over the line of the share and under it, at the fastest fall read.
  const share = (M: Dyn, fps: number, rests: readonly number[], most: number, by: number, step = 0): { over: number; of: number; worst: number } => {
    let over = 0;
    let of = 0;
    let worst = 0;
    for (const rest of rests)
      for (let clouds = by; clouds <= most; clouds += by) {
        const r = live(M, { rest: at(rest), clouds: at(clouds), seconds: 420, trusted: true, waver: 0.2, fall: 1.6, fps, step });
        const a = r.changesFrom(180) / 4;
        of++;
        if (a > 3) over++;
        if (a > worst) worst = a;
      }
    return { over, of, worst };
  };
  const RESTS = [18, 20, 22, 24, 26, 28];
  const FAST = [7, 9, 11, 13, 15, 17];
  const sixty = share(NOW, 60, RESTS, 6, 0.5);
  const fast = share(NOW, 144, FAST, 5, 0.5, 1000 / 144);
  ok(sixty.over === 0 && fast.over === 0, `a steady sky near the clouds' share of the overrun holds its rung: none of ${sixty.of} at an aim of 60 and none of ${fast.of} at 144 on a 144 Hz screen goes up and down over 3 times a minute after three minutes (the most ${sixty.worst.toFixed(1)} and ${fast.worst.toFixed(1)})`);
  const oneLine = await withFault<Dyn>(DYN_FILE, 'const DYN_SPARE = 0.8;', 'const DYN_SPARE = 1;');
  const climbs = share(oneLine, 60, RESTS, 6, 0.5);
  const climbsFast = share(oneLine, 144, FAST, 5, 0.5, 1000 / 144);
  ok(climbs.over > 0 && climbsFast.over > 0 && Math.max(climbs.worst, climbsFast.worst) > 8, `(planted: one line for both ways, ${climbs.over} and ${climbsFast.over} of them do, the most ${Math.max(climbs.worst, climbsFast.worst).toFixed(1)} a minute)`);
  // Stuck low: a bad moment past, how long until the top; and after an hour at an edge, whose calm stands at its most.
  const back = (M: Dyn, bad: number, rest: number, clouds: number): number => {
    const r = live(M, { rest: (t) => (t < bad ? rest : 6), clouds: at(clouds), seconds: bad + 600, trusted: false });
    const up = r.moves.filter((m) => m.t > bad && m.level === 0);
    return r.s.level === 0 && up.length ? up[0].t - bad : Infinity;
  };
  const one = back(NOW, 5, 20, 8);
  const hour = back(NOW, 3600, 12, 6.5);
  const deep = back(NOW, 3600, 16, 6);
  const most = 2 * START.calmMost + DYN_END * (START.calm + 1);
  ok(one > 0 && one < DYN_END * (START.calm + 1) && hour < most && deep < most, `the load gone, the clouds are back at the top in ${one.toFixed(0)} s after one bad moment, and after an hour at an edge in ${hour.toFixed(0)} s from the first rung and ${deep.toFixed(0)} from the last (two of the longest calm and the rungs' own, ${most} s at most)`);
  const endless = await withFault<Dyn>(DYN_FILE, 's.calmNeed = s.calmNeed * 2 < T.calmMost ? s.calmNeed * 2 : T.calmMost;', 's.calmNeed = s.calmNeed * 2;');
  ok(back(endless, 3600, 16, 6) > most, '(planted: a calm that doubles without end is still waiting then)');
  // A slow machine (28 to 30 ms a frame, the clouds 6 of it at the top): it goes to the end and stays. Its clouds, made cheap by giving way,
  // are judged at the top's size; judged as they stand they read as clouds that cost little, and come back up on a frame that still misses
  // the aim, there to hold (24 ms besides the clouds) or to go down again (23.45, where the end's 2.1 ms is little and the 3 of the rung
  // above is not).
  const slow = [22, 23.45, 24].map((rest) => ({ rest: at(rest), clouds: at(6), seconds: 600, trusted: true }));
  const stays = slow.map((l) => live(NOW, l));
  const asIs = await withFault<Dyn>(DYN_FILE, 's.cdLast = ms * s.toTop;', 's.cdLast = ms;');
  const swings = slow.map((l) => live(asIs, l));
  ok(stays.every((r) => r.s.level === DYN_END && r.moves.length === DYN_END && r.s.why === 7), `a machine that cannot reach the target goes to the ladder's end and stays there (${stays.map((r) => r.moves.length).join(', ')} changes in ten minutes)`);
  ok(Math.max(...swings.map((r) => r.moves.length)) > 2 * DYN_END && swings.some((r) => r.s.level < DYN_END && r.s.why === 6), `(planted: the clouds' time judged as it stands on the rung, ${swings.map((r) => `${r.moves.length} changes to rung ${r.s.level}`).join(', ')})`);
  // From open country into a city: the clouds gave way to their own load, then the frame is the city's and they come back to their quality.
  const city = live(NOW, { rest: (t) => (t < 10 ? 8 : 31), clouds: (t) => (t < 10 ? 16 : 2), seconds: 120, trusted: true });
  ok(Math.max(...city.moves.map((m) => m.level)) > 0 && city.s.level === 0 && city.s.why === 6, `out of heavy clouds into a city's 33 ms with the clouds taking 2, they come back to the top (${city.moves.map((m) => m.level).join(' > ')}) and stay`);
  // Heavy clouds all at once: the panic asks the card's newest answer, not its median of two seconds.
  const sudden = (M: Dyn): number => {
    const r = live(M, { rest: at(15), clouds: (t) => (t < 10 ? 0.5 : 25), seconds: 20, trusted: true });
    const m = r.moves.find((x) => x.level === DYN_END);
    return m ? m.t - 10 : Infinity;
  };
  const byMedian = await withFault<Dyn>(DYN_FILE, 's.cdN > 0 && s.cdLast < T.cardShare', 's.cdN > 0 && medianOf(s.cd, s.cdN) < T.cardShare');
  ok(sudden(NOW) < 0.6 && sudden(byMedian) > 1, `heavy clouds all at once (0.5 ms to 25) reach the panic in ${sudden(NOW).toFixed(2)} s (planted, the card's median asked: ${sudden(byMedian).toFixed(2)})`);
  Object.assign(DYN_TUNE, START);
}

// ------------------------------------------------------------------------------------------------ 7. the frame makes nothing
{
  const file = fileURLToPath(import.meta.url);
  const run = (...more: string[]) =>
    new Promise<{ frames: number; made: number; scavenges: number; lowered: number; raised: number; panics: number }>((resolve, reject) => {
      const child = spawn(process.execPath, ['--expose-gc', file, 'alloc', ...more], { stdio: ['ignore', 'pipe', 'pipe'] });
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
  const leak = await run('leak');
  // (Judged by the same bar as the clean windows below: past a collection the bytes left standing can be any number.)
  ok(leak.scavenges > 0 || leak.made / leak.frames > 0.05, `(planted: a rung's numbers handed over in a list, the window shows ${(leak.made / leak.frames).toFixed(1)} bytes a frame and ${leak.scavenges} collections)`);
  ok(worst < 0.05 && dirty === 0 && moved, `the controller and the march's writers make nothing a frame: twelve fresh processes, worst ${worst.toFixed(4)} bytes a frame over ${all[0].frames.toLocaleString('en')} frames of a load that came and went (lowerings, raises and panics in every one), no collection in any window${dirty ? `: ${dirty} windows with one` : ''}${moved ? '' : `: ${JSON.stringify(all[0])}`}`);
}

Object.assign(DYN_TUNE, START);
console.log(`\ncloudDyn: ${checks} checks passed`);
