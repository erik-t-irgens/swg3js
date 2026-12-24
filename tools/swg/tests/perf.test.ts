// The frame report (src/core/perf.ts, src/core/perfMath.ts): percentiles of known samples; the A/B
// schedule alternating exactly and throwing away the first block after each flip, and a whole run
// against a switch whose frames are timed by hand; the report's shape; the milliseconds of every
// section and pass on a clock of the test's own; a section left open failing loudly; the timing off
// touching nothing; a report covering only the timed frames at the head of the ring, and a gauge its
// newest value; frames of play only, a paused frame going into nothing and being counted; a wait
// always for a fresh window, and a ring made long enough at once; the GPU timer (on a stand-in context)
// never nesting inside another timer's query, never stalling on a query that was never begun, and
// summing nothing of a paused frame; the skeleton and bone-upload counts; the flight's trace; the
// census; the marks' storage surviving a browser that keeps nothing; and nothing allocated on a frame
// (run with node --expose-gc for that one), measured as young-generation bytes, which is what catches
// garbage made and dropped inside a frame, beside a check that nothing is kept.
//
// Everything here is synthetic: numbers chosen for this test, nothing read from the game's files.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import v8 from 'node:v8';
import { PerformanceObserver } from 'node:perf_hooks';
import * as THREE from 'three';
import { abKeep, abLength, abSide, formatAb, formatReport, percentileSorted, spreadOf } from '../../../src/core/perfMath.ts';
import { censusOf, CNT, PASS, PERF, perf, PERF_SWITCHES, PERF_TUNE, readMarks, registerPerfSwitch, SEC, writeMark } from '../../../src/core/perf.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;
const tick = () => new Promise<void>((r) => setImmediate(r));

// A clock of our own, so every frame's time and every section's is chosen rather than measured: the
// recording's `performance.now()` reads it, and a body moves it on to spend time inside a section.
// It stays a small integer, so reading it makes no garbage of its own. The real clock is kept for the
// one check that measures what the calls themselves cost.
const realNow = performance.now.bind(performance);
let clock = 1000;
Object.defineProperty(performance, 'now', { value: () => clock, configurable: true, writable: true });
const spend = (ms: number) => {
  clock += ms;
};
const frame = (ms: number, calls = 100, body?: () => void) => {
  perf.frameStart(clock);
  body?.();
  clock += ms;
  perf.frameEnd(clock, calls);
};
/** A frame the game did not simulate (the Escape menu up): drawn, and handed to the report as not played. */
const pausedFrame = (ms: number, calls = 999, body?: () => void) => {
  perf.frameStart(clock);
  body?.();
  clock += ms;
  perf.frameEnd(clock, calls, false);
};

// ---------------------------------------------------------------------------------------------
// Percentiles.
{
  const xs = new Float64Array(100);
  for (let i = 0; i < 100; i++) xs[99 - i] = i + 1; // 100 down to 1: the spread must not care about order
  const s = spreadOf(xs, 100);
  ok(s.n === 100 && s.p50 === 50 && s.p95 === 95 && s.max === 100 && near(s.mean, 50.5), 'the samples 1..100: p50 50, p95 95, max 100, mean 50.5 (nearest rank)');
  ok(xs[0] === 100 && xs[99] === 1, 'the samples are left in the order they were taken');
  const one = spreadOf([7], 1);
  ok(one.p50 === 7 && one.p95 === 7 && one.max === 7 && one.mean === 7, 'one sample is every percentile');
  const none = spreadOf([], 0);
  ok(none.n === 0 && none.p50 === 0 && none.max === 0, 'no samples is all nought, not NaN');
  ok(percentileSorted([1, 2, 3, 4], 4, 0.5) === 2 && percentileSorted([1, 2, 3, 4], 4, 0.95) === 4 && percentileSorted([1, 2, 3, 4], 4, 0) === 1, 'nearest rank on four samples');
  const scratch = new Float64Array(200);
  const s2 = spreadOf([3, 1, 2], 3, scratch);
  ok(s2.p50 === 2 && s2.max === 3, 'a scratch buffer longer than the samples sorts only the samples');
}

// ---------------------------------------------------------------------------------------------
// The A/B schedule.
{
  const block = 12;
  const n = 480;
  let flips = 0;
  let keptA = 0;
  let keptB = 0;
  let sinceFlip = 0;
  let ok1 = true;
  for (let i = 0; i < n; i++) {
    const side = abSide(i, block);
    if (i > 0 && side !== abSide(i - 1, block)) {
      flips++;
      sinceFlip = 0;
    }
    // The first block after each flip (and at the start, which is a flip from whatever was there) is thrown away.
    if (sinceFlip < block && abKeep(i, block)) ok1 = false;
    if (sinceFlip >= block && sinceFlip < 2 * block && !abKeep(i, block)) ok1 = false;
    if (abKeep(i, block)) {
      if (side === 0) keptA++;
      else keptB++;
    }
    sinceFlip++;
  }
  ok(ok1, 'the first block after each flip is thrown away and the second kept');
  ok(flips === n / (2 * block) - 1, `the sides alternate exactly every two blocks (${flips} flips in ${n} frames)`);
  ok(keptA === keptB && keptA === n / 4, `each side keeps the same number of frames (${keptA} and ${keptB})`);
  ok(abSide(0, block) === 0 && abSide(23, block) === 0 && abSide(24, block) === 1 && abSide(47, block) === 1 && abSide(48, block) === 0, 'a for 24 frames, then b for 24, then a again');
  ok(abLength(240, 12) === 240 && abLength(241, 12) === 288 && abLength(1, 12) === 48 && abLength(0, 12) === 48, 'a run is whole cycles of four blocks');
  ok(abSide(5, 0) === abSide(5, 1) && abKeep(5, 0) === abKeep(5, 1), 'a block of nought is taken as one');
}

// ---------------------------------------------------------------------------------------------
// Off: the ring still holds the frame's own time and the draw count, and nothing else.
{
  PERF.on = false;
  for (let i = 0; i < 20; i++) frame(10, 50, () => perf.begin(SEC.world)); // begin with the timing off is nothing at all, so this is not left open
  const r = perf.report(20);
  ok(!r.timed && r.frames === 20 && near(r.frame.p50, 10, 1e-3) && r.calls === 50, 'timing off: the frame time and the draw calls are still recorded');
  ok(r.sections.length === 0 && r.passes.length === 0 && r.notes.some((x) => /timing is off/.test(x)), 'timing off: no sections, no passes, and a note saying so');
  // Every call returns at its first line: nothing is opened, timed, counted or drawn against a pass.
  perf.frameStart(clock);
  perf.begin(SEC.world);
  const opened = PERF.open[SEC.world];
  spend(5);
  perf.end(SEC.world);
  perf.count(CNT.syncBlocks, 3);
  perf.gauge(CNT.mobiles, 9);
  perf.passBegin(PASS.world);
  const pass = PERF.pass;
  perf.draw(new THREE.Object3D(), null);
  perf.passEnd(PASS.world, 100);
  ok(opened === 0 && PERF.t[SEC.world] === 0 && PERF.c.every((v) => v === 0) && pass === PASS.other, 'timing off: a begin opens nothing, an end times nothing, and counts, gauges, passes and draws write nothing');
  perf.frameEnd(clock, 1);
}

// ---------------------------------------------------------------------------------------------
// A section left open fails loudly, and the next frame is fine.
{
  PERF.on = true;
  let threw = '';
  try {
    frame(5, 1, () => perf.begin(SEC.world));
  } catch (err) {
    threw = String((err as Error).message);
  }
  ok(/world/.test(threw) && /never ended/.test(threw), `a section begun and never ended throws at the frame's end, naming it ("${threw}")`);
  threw = '';
  try {
    frame(5, 1, () => perf.end(SEC.stream));
  } catch (err) {
    threw = String((err as Error).message);
  }
  ok(/stream/.test(threw) && /without being begun/.test(threw), 'a section ended without being begun throws, naming it');
  perf.abandon();
  threw = '';
  try {
    frame(5, 1, () => {
      perf.begin(SEC.draw);
      perf.begin(SEC.draw);
    });
  } catch (err) {
    threw = String((err as Error).message);
  }
  ok(/begun twice/.test(threw), 'a section begun twice throws');
  perf.abandon();
  // A frame that threw half way: the loop's catch abandons it, and nothing of it is left open.
  perf.frameStart(clock);
  perf.begin(SEC.living);
  perf.abandon();
  let fine = true;
  try {
    frame(5);
  } catch {
    fine = false;
  }
  ok(fine, 'an abandoned frame leaves nothing open for the next one');
}

// ---------------------------------------------------------------------------------------------
// The report's shape, over frames that draw, count and time.
{
  PERF.on = true;
  perf.installSkeletonHook();
  const bone = new THREE.Bone();
  const skeleton = new THREE.Skeleton([bone, new THREE.Bone()]);
  skeleton.computeBoneTexture();
  const skinned = { isSkinnedMesh: true } as unknown as THREE.Object3D;
  const instanced = { isInstancedMesh: true, count: 7 } as unknown as THREE.Object3D;
  const plain = new THREE.Object3D();
  const cascade0 = {};
  const cascade1 = {};
  const cascade2 = {};
  const body = () => {
    perf.begin(SEC.world);
    perf.begin(SEC.stream);
    spend(1);
    perf.end(SEC.stream);
    perf.end(SEC.world);
    perf.begin(SEC.draw);
    perf.begin(SEC.portals);
    perf.passBegin(PASS.shadows);
    for (let i = 0; i < 3; i++) perf.draw(skinned, cascade0);
    for (let i = 0; i < 2; i++) perf.draw(plain, cascade1);
    perf.draw(instanced, cascade2);
    spend(1);
    perf.passEnd(PASS.shadows, 600);
    perf.passBegin(PASS.world);
    perf.draw(plain, null);
    perf.draw(skinned, null);
    perf.draw(instanced, null);
    spend(1);
    perf.passEnd(PASS.world, 1000);
    for (let b = 0; b < 2; b++) {
      perf.passBegin(PASS.interior);
      perf.draw(skinned, null);
      spend(1);
      perf.passEnd(PASS.interior, 10);
    }
    perf.end(SEC.portals);
    perf.end(SEC.draw);
    // Two updates of one skeleton in a frame: two updates, one skeleton live, one upload.
    skeleton.update();
    skeleton.update();
    skeleton.boneTexture!.onUpdate!(skeleton.boneTexture!);
    perf.count(CNT.strays, 4);
    perf.gauge(CNT.portalMaterials, 321);
    perf.gauge(CNT.mobiles, 12);
  };
  // Each frame spends 5 ms in its sections and 15 or 35 more after them.
  for (let i = 0; i < PERF_TUNE.frames + 10; i++) frame(i % 10 === 0 ? 35 : 15, 1234, body);
  const r = perf.report();
  ok(r.frames === PERF_TUNE.frames && r.timed && r.paused === 0, `the report covers the last ${PERF_TUNE.frames} timed frames`);
  ok(r.frame.p50 === 20 && r.frame.max === 40 && r.frame.p95 === 40 && r.calls === 1234, 'the frame spread and the draw calls come out as the frames were made');
  ok(near(r.interval.p50, 20, 1e-6) && r.fps === 50, 'the interval is start to start, and the rate is taken from its middle');
  const names = r.sections.map((s) => s.name);
  ok(['world', 'stream', 'draw', 'portals', 'shadows', 'worldPass', 'interiors'].every((k) => names.includes(k)), `every section that took time is there (${names.join(', ')})`);
  ok(r.sections.find((s) => s.name === 'stream')?.depth === 1 && r.sections.find((s) => s.name === 'shadows')?.depth === 2, 'a section sits under its parent');
  const shadows = r.passes.find((p) => p.name === 'shadows');
  const world = r.passes.find((p) => p.name === 'world');
  const interior = r.passes.find((p) => p.name === 'interior');
  ok(!!shadows && shadows.draws === 6 && shadows.skinned === 3 && shadows.instanced === 1 && shadows.instances === 7 && shadows.triangles === 600 && shadows.calls === 1, 'the shadow pass: six draws, three skinned, one instanced holding seven');
  ok(!!world && world.draws === 3 && world.skinned === 1 && world.instanced === 1 && world.triangles === 1000, 'the world pass counted apart');
  ok(!!interior && interior.calls === 2 && interior.draws === 2 && interior.skinned === 2, 'two interior passes a frame are two calls of one kind');
  ok(r.shadow.casters.join(',') === '3,2,1' && r.shadow.strays === 4, 'casters per cascade, told apart by the camera, in the order met; strays');
  ok(r.groups.skeletons?.updated === 2 && r.groups.skeletons?.live === 1 && r.groups.skeletons?.uploads === 1, 'skeletons: two updates of one skeleton, one upload');
  const newest = (PERF.head - 1 + PERF.cap) % PERF.cap;
  const bytes = (skeleton.boneTexture!.image as { data: Float32Array }).data.byteLength;
  ok(bytes > 0 && PERF.ringC[CNT.skelBytes * PERF.cap + newest] === bytes, `the upload is counted at the bone texture's own size (${bytes} bytes)`);
  ok(r.groups.scene?.['portal materials'] === 321 && r.groups.scene?.mobiles === 12, 'a gauge reports its last value');
  ok(r.groups.streaming?.['chunk frames'] === 0, 'no chunk was made, so no chunk frames');
  ok('perf' in r.switches && r.switches.perf === true, 'the report lists the switches with their values');
  const text = formatReport(r);
  ok(/frame cpu/.test(text) && /interiors/.test(text) && /skeletons: /.test(text) && /casters per cascade 3 \/ 2 \/ 1/.test(text), 'the table prints the frame, the sections, the passes and the groups');
  ok(text.split('\n').every((line) => line.length <= 110), 'no line of the table is wider than a console');
  // On WebGPU nobody hands the report its draws (the portal renderer has no hook there and says so): the pass rows keep their
  // times and what they hold of the draws is absent, never a table of noughts; the note says where they are counted.
  PERF.drawsCounted = false;
  try {
    const g = perf.report();
    const row = g.passes.find((p) => p.name === 'world');
    ok(g.passes.length === r.passes.length && !!row && row.ms === world?.ms && row.calls === 1 && row.triangles === 1000, 'with the draws uncounted the pass rows still stand, with their times');
    ok(g.passes.every((p) => p.draws === null && p.skinned === null && p.instanced === null && p.instances === null) && g.shadow === null, 'and say they hold no draws, no casters and no strays');
    const said = formatReport(g);
    ok(!/draws +skinned|casters per cascade/.test(said) && /pass \(per frame\).* n +tris/.test(said) && /note: what each pass drew is not counted on WebGPU here.*gpu\(\{ perf: true \}\)/.test(said), 'the table leaves those columns out and names the report that counts them');
  } finally {
    PERF.drawsCounted = true;
  }
  const portals = readFileSync(new URL('../../../src/world/portalRender.ts', import.meta.url), 'utf8');
  ok(/if \(!GPU\.webgpu\) this\.hookDraws\(\);[^;]*\n\s*PERF\.drawsCounted = !GPU\.webgpu;/.test(portals), 'the portal renderer says whether it hands the draws over where it hangs the hook');
}

// ---------------------------------------------------------------------------------------------
// The parts that had no name: each is opened and shut in the same stretch of the frame, no other of its own
// name inside it and no way out between, so its milliseconds are its own and no section is left open.
{
  const src = (p: string): string => readFileSync(new URL(`../../../src/${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const main = src('main.ts');
  const world = src('world/world.ts');
  /** Every stretch of code between a section's opening and its shutting, in order; a second opening before the shutting is a fault. */
  const inside = (text: string, name: string): string[] => {
    const out: string[] = [];
    let at = 0;
    for (;;) {
      const from = text.indexOf(`perf.begin(SEC.${name});`, at);
      if (from < 0) break;
      const to = text.indexOf(`perf.end(SEC.${name});`, from);
      assert.ok(to > from, `${name} is shut after it is opened`);
      out.push(text.slice(from + `perf.begin(SEC.${name});`.length, to));
      at = to;
    }
    assert.equal(text.split(`perf.end(SEC.${name});`).length - 1, out.length, `${name} is shut as often as it is opened`);
    return out;
  };
  const prepare = inside(main, 'prepare');
  const fit = [...inside(main, 'shadowFit'), ...inside(world, 'shadowFit')];
  const compiles = inside(world, 'compiles');
  ok(prepare.length === 3 && fit.length === 2 && compiles.length === 1, `the three new names stand where the work is (${prepare.length}, ${fit.length}, ${compiles.length} stretches)`);
  ok([...prepare, ...fit, ...compiles].every((s) => !/\breturn\b|\bawait\b|perf\.(begin|end|passBegin|passEnd)\(/.test(s.replace(/\/\/[^\n]*/g, ''))), 'none of them holds another section or a way out');
  ok(['eye.begin()', 'beginWaterFrame(', 'feedClouds()', 'airFrame(cam)', 'taa.begin(cam, postfx)', 'postfx?.begin()'].every((s) => prepare[0].includes(s)) && prepare[1].includes('collectBlades(') && prepare[2].includes('eye.frame()'), "`prepare` is the eye's exposure, the water, the clouds' feed, the air and the smoothing's start, and what the effects are told");
  ok(fit[0].includes('vehicleMovers(m)') && fit[1].includes('csm.update()') && fit[1].includes('gpuSun.sync(') && compiles[0].trim() === 'this.drainCompiles();', "`shadowFit` is the movers' list and the cascades' fit, `compiles` the program queue's share");
  const r = ((): { name: string; depth: number }[] => {
    PERF.on = true;
    for (let i = 0; i < PERF_TUNE.frames; i++)
      frame(5, 1, () => {
        for (const [a, b] of [[SEC.shadowFit, -1], [SEC.compiles, -1], [SEC.draw, SEC.prepare]]) {
          perf.begin(a);
          if (b >= 0) perf.begin(b);
          spend(1);
          if (b >= 0) perf.end(b);
          perf.end(a);
        }
      });
    return perf.report().sections;
  })();
  ok(r.map((s) => `${s.name} ${s.depth}`).join() === 'shadowFit 0,compiles 0,draw 0,prepare 1', `the report prints them in the frame's order, each under its parent (${r.map((s) => `${s.name} ${s.depth}`).join()})`);
}

// ---------------------------------------------------------------------------------------------
// The milliseconds themselves, spent inside the sections on the test's clock: what every later step's
// "after" is proven with.
{
  PERF.on = true;
  const living = new Float64Array(100);
  for (let i = 0; i < 100; i++) {
    perf.frameStart(clock);
    perf.begin(SEC.world);
    perf.begin(SEC.stream);
    spend(2);
    perf.begin(SEC.farRefresh);
    spend(5);
    perf.end(SEC.farRefresh);
    perf.end(SEC.stream);
    perf.begin(SEC.living);
    spend(100 - i); // 100 down to 1: the spread must come from the samples, not their order
    living[i] = 100 - i;
    perf.end(SEC.living);
    spend(1);
    perf.end(SEC.world);
    perf.begin(SEC.draw);
    perf.begin(SEC.portals);
    perf.passBegin(PASS.interior);
    spend(3);
    perf.passEnd(PASS.interior, 0);
    perf.passBegin(PASS.interior);
    spend(4);
    perf.passEnd(PASS.interior, 0);
    perf.end(SEC.portals);
    perf.end(SEC.draw);
    perf.frameEnd(clock, 10);
  }
  const r = perf.report(100);
  const sec = (name: string) => r.sections.find((s) => s.name === name);
  const lv = sec('living');
  ok(!!lv && lv.mean === 50.5 && lv.p50 === 50 && lv.p95 === 95 && lv.max === 100, 'a section of 1..100 ms: mean 50.5, p50 50, p95 95, max 100');
  ok(sec('farRefresh')?.mean === 5 && sec('stream')?.mean === 7 && sec('stream')?.max === 7, 'a section holds what was spent in it, its inner sections included (the stream 7 ms with its far refresh 5)');
  ok(sec('world')?.mean === 58.5 && sec('world')?.p50 === 58, 'the world is the stream, the living and the millisecond between them');
  const interior = r.passes.find((p) => p.name === 'interior');
  ok(!!interior && interior.ms === 7 && interior.calls === 2 && sec('interiors')?.mean === 7, 'two interior passes of 3 and 4 ms are one row of 7 ms and two calls, and the section says the same');
  ok(sec('portals')?.mean === 7 && sec('draw')?.mean === 7, 'the portals and the draw hold the passes under them');
  ok(r.frame.p50 === 65 && r.frame.max === 115, 'the frame is everything spent in it (15 ms plus the living)');
  ok(spreadOf(living, 100).p95 === lv!.p95, 'the report and the arithmetic agree on the same samples');
}

// ---------------------------------------------------------------------------------------------
// A report covers only the timed frames at the head of the ring, and a gauge is its newest value.
{
  PERF.on = true;
  for (let i = 0; i < 30; i++) frame(20);
  PERF.on = false;
  for (let i = 0; i < 10; i++) frame(50);
  PERF.on = true;
  for (let k = 1; k <= 5; k++) frame(10, 100, () => perf.gauge(CNT.portalMaterials, k * 100));
  const r = perf.report(120);
  ok(r.timed && r.frames === 5 && r.frame.max === 10 && r.notes.some((x) => /only 5 of 120/.test(x)), 'after timed, untimed and timed frames, a report covers the timed ones since the last untimed one and says how few');
  ok(r.groups.scene?.['portal materials'] === 500, 'a gauge that moves every frame reports the newest frame, not the oldest');
}

// ---------------------------------------------------------------------------------------------
// A wait is always for a fresh window: never answered from frames before it was asked for, however
// many there are. And a window longer than the ring makes the ring long enough at once.
{
  PERF.on = true;
  for (let i = 0; i < 200; i++) frame(10);
  let got = -1;
  void perf.whenTimed(5).then((n) => (got = n));
  await tick();
  ok(got === -1, 'with two hundred timed frames in hand, a wait for five still waits');
  for (let i = 0; i < 4; i++) frame(10);
  await tick();
  ok(got === -1, 'four frames later it is still waiting');
  frame(10);
  await tick();
  ok(got === 5, 'and the fifth answers it');

  perf.ensureFrames(240);
  ok(PERF.cap === 240 && PERF_TUNE.frames === 240, 'a window of 240 frames makes the ring 240 long at once, not on the next frame');
  let got2 = -1;
  void perf.whenTimed(240).then((n) => (got2 = n));
  for (let i = 0; i < 239; i++) frame(12);
  await tick();
  ok(got2 === -1, 'and its wait is for 240 fresh frames');
  frame(12);
  await tick();
  const r = perf.report(240);
  ok(got2 === 240 && r.frames === 240 && r.frame.max === 12 && !r.notes.some((x) => /only/.test(x)), 'which the report then covers whole');
  PERF_TUNE.frames = 120;
  perf.ensureFrames(120);
  ok(PERF.cap === 120, 'and back to 120');
}

// ---------------------------------------------------------------------------------------------
// Frames of play only: a paused frame goes into nothing (the ring, a wait, an A/B run, a trace) and
// is counted.
{
  PERF.on = true;
  let got = -1;
  void perf.whenTimed(10).then((n) => (got = n));
  for (let i = 0; i < 30; i++) pausedFrame(5);
  await tick();
  ok(got === -1 && !PERF.played, 'thirty paused frames do not count toward a wait for ten');
  for (let i = 0; i < 10; i++) frame(20, 10);
  await tick();
  let r = perf.report(10);
  ok(got === 10 && r.frames === 10 && r.frame.max === 20 && r.calls === 10 && r.paused === 0, 'ten frames of play answer it, and the report is theirs alone (the pause before them is not in its window)');
  for (let i = 0; i < 5; i++) frame(20, 10);
  for (let i = 0; i < 3; i++) pausedFrame(5);
  for (let i = 0; i < 5; i++) frame(20, 10);
  r = perf.report(10);
  ok(r.frames === 10 && r.paused === 3 && r.frame.max === 20 && r.notes.some((x) => /3 frames in between went by paused/.test(x)), 'a pause in the middle of the window is left out and counted');
  ok(/10 frames of play \(3 paused left out\)/.test(formatReport(r)), 'and the table says so at the top');

  // An A/B run does not move on while the game is paused.
  let value = 0;
  registerPerfSwitch('pauseTest', { get: () => value, set: (v) => (value = v as number), values: [0, 1] });
  const done = perf.ab('pauseTest', 0, 1, 48, 12);
  let played = 0;
  let seen = 0;
  while (PERF.run && seen < 1000) {
    seen++;
    if (seen % 3 === 0) pausedFrame(5, 999);
    else {
      frame(value === 0 ? 10 : 5, value === 0 ? 300 : 200);
      played++;
    }
  }
  const ab = await done;
  ok(played === 48 && ab.ran === 48 && ab.a.frames === 12 && ab.b.frames === 12, 'an A/B run counts only frames of play (48 of them among the paused)');
  ok(ab.a.frame.max === 10 && ab.b.frame.max === 5 && ab.a.calls === 300 && ab.b.calls === 200 && ab.notes.some((x) => /went by paused/.test(x)), 'no paused frame is in either side, and the run says how many went by');
  PERF_SWITCHES.delete('pauseTest');

  // A flight's trace does not record them either.
  perf.traceStart(100);
  for (let i = 0; i < 10; i++) {
    frame(20);
    pausedFrame(5);
  }
  const t = perf.traceEnd();
  ok(!!t && t.frames === 10 && t.paused === 10 && t.frame.max === 20, 'a trace keeps the frames of play and counts the paused');
}

// ---------------------------------------------------------------------------------------------
// A whole A/B run against a switch whose frames are timed by hand: a costs 10 ms, b costs 5, and the
// first frame after every flip costs 100 (the transient the thrown block is there for).
{
  PERF.on = true;
  let value = 0;
  let last = -1;
  const seen: number[] = [];
  registerPerfSwitch('test', { get: () => value, set: (v) => (value = v as number), values: [0, 1] });
  value = 7; // whatever it was before is put back at the end
  const done = perf.ab('test', 0, 1, 96, 12);
  let frames = 0;
  while (PERF.run && frames < 1000) {
    perf.frameStart(clock);
    seen.push(value);
    const flip = value !== last;
    last = value;
    clock += flip ? 100 : value === 0 ? 10 : 5;
    perf.draw(new THREE.Object3D(), null);
    perf.frameEnd(clock, value === 0 ? 300 : 200);
    frames++;
  }
  const r = await done;
  ok(frames === 96 && r.ran === 96, `the run took exactly its 96 frames (${frames})`);
  ok(seen.slice(0, 24).every((v) => v === 0) && seen.slice(24, 48).every((v) => v === 1) && seen.slice(48, 72).every((v) => v === 0), 'the switch held a, then b, then a, a block pair each');
  ok(r.a.frames === 24 && r.b.frames === 24, 'each side kept a quarter of the run');
  ok(r.a.frame.max === 10 && r.b.frame.max === 5, 'the transient after each flip fell in the thrown blocks and nowhere else');
  ok(r.a.calls === 300 && r.b.calls === 200 && r.delta.p50 === -5, 'each side reports its own draw calls, and b - a');
  ok(r.a.draws.other === 1 && r.b.draws.other === 1, 'with the timing on each side has its draws by pass');
  ok(value === 7, 'the switch is put back as it was');
  ok(/b - a: p50 -5/.test(formatAb(r)), 'the run prints as a table');
  let refused = '';
  await perf.ab('nothing', 0, 1, 48).catch((e: Error) => (refused = e.message));
  ok(/no switch named 'nothing'/.test(refused), 'an unknown switch is refused by name');
  PERF_SWITCHES.delete('test');
}

// The timing's own switch: an A/B of `perf` itself turns the recording on and off by the block.
{
  PERF.on = true;
  const done = perf.ab('perf', false, true, 48, 12);
  const timed: boolean[] = [];
  while (PERF.run) {
    perf.frameStart(clock);
    timed.push(PERF.timing);
    clock += 10;
    perf.frameEnd(clock, 10);
  }
  const r = await done;
  ok(timed.slice(0, 24).every((t) => !t) && timed.slice(24).every((t) => t), 'an A/B of the timing itself latches it per frame, off then on');
  ok(r.a.frames === 12 && r.b.frames === 12 && PERF.on === true, 'and puts it back on afterwards');
}

// ---------------------------------------------------------------------------------------------
// The trace (the flight): chunk frames told from the rest, and what the far tiles cost on them.
{
  PERF.on = true;
  perf.traceStart(100);
  for (let i = 0; i < 50; i++) {
    const chunk = i % 10 === 0;
    frame(chunk ? 120 : 20, 10, () => {
      if (chunk) {
        perf.count(CNT.chunksMade, 2);
        perf.begin(SEC.stream);
        perf.begin(SEC.farRefresh);
        spend(30);
        perf.end(SEC.farRefresh);
        perf.end(SEC.stream);
      }
      perf.count(CNT.syncBlocks, i === 3 ? 4 : 0);
      perf.count(CNT.programsPlay, i === 7 ? 1 : 0);
      perf.count(CNT.programsAgain, i === 7 || i === 8 ? 3 : 0);
      // Solid shapes in lumps: the largest in a frame of 150 ms, a small one in a plain frame.
      perf.count(CNT.solidsMade, i === 20 ? 300 : i === 33 ? 8 : 0);
    });
  }
  const t = perf.traceEnd();
  ok(!!t && t.frames === 50 && t.chunkFrames === 5 && t.paused === 0, 'the trace keeps every frame and counts the five chunk frames');
  ok(!!t && t.chunkFrame.p50 === 150 && t.otherFrame.max === 20, 'chunk frames are reported apart from the rest');
  ok(!!t && t.farRefresh.p50 === 30 && t.farRefresh.max === 30, 'the far tiles\' refresh on the chunk frames is the time spent in it');
  ok(!!t && t.syncBlocks === 4 && t.programsBuilt === 1, 'terrain blocks made on the main thread and programs built are summed');
  ok(!!t && t.programsAgain === 6 && t.solidShapes === 308 && t.mostSolidShapes === 300 && t.solidFrame.n === 2 && t.solidFrame.max === 150, 'so are the programs built again and the solid shapes, with the most of those in one frame and what their frames cost');
  ok(perf.traceEnd() === null, 'a trace ended twice gives nothing the second time');
  const r = perf.report(50);
  ok(r.groups['solid shapes']?.built === 308 && r.groups['solid shapes']['most in a frame'] === 300 && r.groups['solid shapes']['that frame ms'] === 150 && r.groups.programs?.['built again'] === 6, 'and the report says the same: the lump is not hidden in the sum');
  ok(r.groups.streaming?.['chunk frames'] === 5 && r.groups.streaming?.['chunk max ms'] === 150 && r.groups.streaming?.['far refresh max ms'] === 30 && r.groups.streaming?.['chunks made'] === 10, 'the report counts the chunk frames, what they cost and the far refresh in them');
  ok(formatReport(r).split('\n').every((line) => line.length <= 110), 'with the streaming line full, no line of the table is wider than a console');
}

// ---------------------------------------------------------------------------------------------
// The GPU timer, on a stand-in context that behaves as WebGL2 does: one timer query open at a time
// (a second begin is an error), a query answers when the stand-in says so, and a query that was never
// begun answers null.
{
  const TIME = 0x88bf;
  const AVAILABLE = 0x8867;
  const st = { current: null as object | null, errors: 0, available: true, ns: 2e6 };
  const begun = new Set<object>();
  const result = new Map<object, number>();
  const gl = {
    CURRENT_QUERY: 0x8865,
    QUERY_RESULT: 0x8866,
    QUERY_RESULT_AVAILABLE: AVAILABLE,
    getExtension: (name: string) => (name === 'EXT_disjoint_timer_query_webgl2' ? { TIME_ELAPSED_EXT: TIME, GPU_DISJOINT_EXT: 0x8fbb } : null),
    getParameter: () => false,
    createQuery: () => ({}),
    beginQuery: (_target: number, q: object) => {
      if (st.current) {
        st.errors++;
        return;
      }
      st.current = q;
      begun.add(q);
    },
    endQuery: () => {
      if (!st.current) {
        st.errors++;
        return;
      }
      result.set(st.current, st.ns);
      st.current = null;
    },
    getQuery: () => st.current,
    getQueryParameter: (q: object, what: number) => {
      if (!begun.has(q)) {
        st.errors++;
        return null;
      }
      return what === AVAILABLE ? st.available : (result.get(q) ?? 0);
    },
  };
  perf.attach(gl as unknown as WebGL2RenderingContext);
  PERF_TUNE.gpu = true;
  PERF.on = true;
  const g = PERF.gpu;
  const passes = () => {
    perf.passBegin(PASS.shadows);
    perf.passEnd(PASS.shadows);
    perf.passBegin(PASS.world);
    perf.passEnd(PASS.world);
  };
  const gpuOf = (name: string) => perf.report(10).passes.find((p) => p.name === name)?.gpuMs ?? null;

  perf.resetGpu();
  for (let i = 0; i < 5; i++) frame(10, 1, passes);
  frame(10, 1); // the next frame's start reads the answers
  ok(gpuOf('shadows') === 2 && gpuOf('world') === 2 && g.frames === 5 && st.errors === 0, 'each pass is timed on the GPU, a query each, read off a frame later');

  // Another timer (the effects chain's own) holds a query across the passes: they go untimed, and its query is left alone.
  perf.resetGpu();
  const other = {};
  let untouched = true;
  for (let i = 0; i < 5; i++)
    frame(10, 1, () => {
      st.current = other;
      passes();
      if (st.current !== other) untouched = false;
      st.current = null;
    });
  frame(10, 1);
  ok(untouched && st.errors === 0 && g.held === 10 && g.pendLen === 0, 'inside another timer\'s query no pass begins one of its own, nor ends that one');
  ok(perf.report(10).notes.some((x) => /not timed on the GPU because another timer/.test(x)), 'and the report says why those passes have no GPU time');

  // A query the driver never began answers null: it is dropped, not waited on for ever.
  perf.resetGpu();
  const at = (g.pendHead + g.pendLen) % g.pendQ.length;
  g.pendQ[at] = {} as WebGLQuery;
  g.pendKind[at] = PASS.world;
  g.pendLast[at] = 1;
  g.pendLen++;
  for (let i = 0; i < 5; i++) frame(10, 1, passes);
  frame(10, 1);
  ok(g.dropped === 1 && g.pendLen === 0 && gpuOf('world') === 2, 'a query that was never begun is dropped and the ones after it are still read');

  // A paused frame's passes are drawn and timed, and summed into nothing.
  perf.resetGpu();
  st.errors = 0;
  for (let i = 0; i < 5; i++) {
    st.ns = 2e6;
    frame(10, 1, passes);
    st.ns = 50e6;
    pausedFrame(10, 1, passes);
  }
  frame(10, 1);
  ok(gpuOf('world') === 2 && g.frames === 5 && g.pendLen === 0 && st.errors === 0, 'the GPU sums hold the frames of play and none of the paused ones');

  // Start afresh while answers are still owed: those are read off into nothing.
  perf.resetGpu();
  st.available = false;
  st.ns = 50e6;
  for (let i = 0; i < 5; i++) frame(10, 1, passes);
  perf.resetGpu();
  st.available = true;
  st.ns = 7e6;
  for (let i = 0; i < 5; i++) frame(10, 1, passes);
  frame(10, 1);
  ok(gpuOf('world') === 7 && g.frames === 5 && g.dropped === 0, 'a reset throws away what was still owed from before it');
  ok(g.made <= 12, `the queries are made once and used again (${g.made} made for over sixty passes timed)`);

  PERF_TUNE.gpu = false;
  perf.attach(null);
  perf.resetGpu();
}

// ---------------------------------------------------------------------------------------------
// The census.
{
  const scene = new THREE.Scene();
  const mat = new THREE.MeshBasicMaterial();
  const geo = new THREE.BoxGeometry();
  const a = new THREE.Mesh(geo, mat);
  a.castShadow = true;
  a.layers.enable(31);
  const hiddenGroup = new THREE.Group();
  hiddenGroup.visible = false;
  hiddenGroup.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial()));
  const inst = new THREE.InstancedMesh(geo, mat, 9);
  inst.count = 5;
  scene.add(a, hiddenGroup, inst, new THREE.PointLight());
  const c = censusOf(scene);
  ok(c.nodes === 6 && c.visibleMeshes === 2 && c.instancedMeshes === 1 && c.instances === 5, 'the census counts what can be drawn and not what hides under a hidden parent');
  ok(c.casters === 1 && c.lights === 1 && c.materials === 1 && c.onActorLayer === 1, 'casters, lights, materials (once each) and the actor layer');
}

// ---------------------------------------------------------------------------------------------
// The marks: no storage at all, storage that throws, and a round trip.
{
  const mark = { planet: 'tatooine', zone: '', x: 1, y: 2, z: 3, yaw: 0.5, pitch: 0.1, zoom: 7, cell: 3, saved: 'now' };
  const g = globalThis as { localStorage?: unknown };
  delete g.localStorage;
  ok(Object.keys(readMarks()).length === 0 && writeMark('a', mark) === false, 'with no storage the marks read empty and a save says it was not kept');
  g.localStorage = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  ok(Object.keys(readMarks()).length === 0 && writeMark('a', mark) === false, 'storage that throws is survived');
  const store = new Map<string, string>();
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  ok(writeMark('me-street', mark) && writeMark('theed', { ...mark, planet: 'naboo' }), 'two marks saved');
  const back = readMarks();
  ok(back['me-street']?.x === 1 && back['me-street']?.zoom === 7 && back['me-street']?.cell === 3 && back.theed?.planet === 'naboo', 'and read back as they were, the room with them');
  const { cell: _dropped, ...older } = mark;
  store.set('swg.perfMarks', JSON.stringify({ bad: { planet: 'x', x: 'no' }, badRoom: { ...mark, cell: -1 }, good: mark, older }));
  const read = readMarks();
  ok(!('bad' in read) && !('badRoom' in read) && 'good' in read && 'older' in read && read.older.cell === undefined, 'a mark that is not whole is dropped rather than trusted, and one saved before marks kept their room still reads');
  store.set('swg.perfMarks', '{not json');
  ok(Object.keys(readMarks()).length === 0, 'storage that is not JSON reads as no marks');
  delete g.localStorage;
}

// ---------------------------------------------------------------------------------------------
// Nothing allocated on a frame, timed, drawing, counting and updating a skeleton, and nothing kept.
{
  const gc = (globalThis as { gc?: () => void }).gc;
  if (gc) {
    PERF.on = true;
    const skeleton = new THREE.Skeleton([new THREE.Bone(), new THREE.Bone(), new THREE.Bone()]);
    skeleton.computeBoneTexture();
    const skinned = { isSkinnedMesh: true } as unknown as THREE.Object3D;
    const instanced = { isInstancedMesh: true, count: 3 } as unknown as THREE.Object3D;
    const cam = {};
    const inner = [SEC.stream, SEC.streamFar, SEC.layout, SEC.particles, SEC.sky, SEC.living];
    const body = () => {
      perf.begin(SEC.world);
      for (let k = 0; k < inner.length; k++) {
        perf.begin(inner[k]);
        spend(1);
        perf.end(inner[k]);
      }
      perf.end(SEC.world);
      perf.begin(SEC.draw);
      perf.passBegin(PASS.shadows);
      for (let i = 0; i < 20; i++) perf.draw(skinned, cam);
      perf.passEnd(PASS.shadows, 100);
      perf.passBegin(PASS.world);
      for (let i = 0; i < 50; i++) perf.draw(i % 2 ? instanced : skinned, null);
      perf.passEnd(PASS.world, 100);
      perf.end(SEC.draw);
      skeleton.update();
      perf.count(CNT.chunksMade, 0);
      perf.gauge(CNT.mobiles, 3);
    };
    // Warmed well past the engine's optimising tiers first: what the heap gains while code is being
    // optimised is the engine's, not the frame's.
    for (let i = 0; i < 5000; i++) frame(16, 100, body);
    for (let i = 0; i < 5000; i++) pausedFrame(16, 100, body);

    // What a frame makes and drops is collected before any heap total after a gc could see it, so the
    // allocation check counts the young generation's bytes across the frames, with no collection in
    // between (a collection would empty it and hide what was made; the observer says whether one ran).
    let gcs = 0;
    const obs = new PerformanceObserver((list) => {
      gcs += list.getEntries().length;
    });
    obs.observe({ entryTypes: ['gc'] });
    const youngSpace = () => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')?.space_used_size ?? 0;
    const settle = () => new Promise<void>((r) => setTimeout(r, 20));
    const young = async (frames: number, played: boolean): Promise<{ perFrame: number; gcs: number }> => {
      for (let attempt = 0; ; attempt++) {
        gc();
        await settle();
        gcs = 0;
        const before = youngSpace();
        if (played) for (let i = 0; i < frames; i++) frame(16, 100, body);
        else for (let i = 0; i < frames; i++) pausedFrame(16, 100, body);
        const after = youngSpace();
        await settle();
        if (gcs === 0 || attempt >= 3) return { perFrame: (after - before) / frames, gcs };
      }
    };
    const timedYoung = await young(2000, true);
    ok(timedYoung.gcs === 0 && timedYoung.perFrame < 4, `a timed frame makes no garbage (${timedYoung.perFrame.toFixed(2)} bytes a frame over two thousand, the reading's own few hundred included)`);
    const pausedYoung = await young(2000, false);
    ok(pausedYoung.gcs === 0 && pausedYoung.perFrame < 4, `nor does a paused one (${pausedYoung.perFrame.toFixed(2)} bytes a frame)`);
    PERF.on = false;
    const offYoung = await young(2000, true);
    ok(offYoung.gcs === 0 && offYoung.perFrame < 4, `nor an untimed one (${offYoung.perFrame.toFixed(2)} bytes a frame)`);
    obs.disconnect();

    // And nothing is kept: the heap after a gc is where it was after ten thousand frames either way.
    PERF.on = true;
    gc();
    const start = process.memoryUsage().heapUsed;
    for (let i = 0; i < 10000; i++) frame(16, 100, body);
    gc();
    const grew = process.memoryUsage().heapUsed - start;
    ok(grew < 64 * 1024, `ten thousand timed frames keep nothing: the heap after a gc within 64 KB of where it was (${grew} bytes)`);
    PERF.on = false;
    gc();
    const start2 = process.memoryUsage().heapUsed;
    for (let i = 0; i < 10000; i++) frame(16, 100, body);
    gc();
    const grew2 = process.memoryUsage().heapUsed - start2;
    ok(grew2 < 64 * 1024, `nor do ten thousand untimed frames (${grew2} bytes)`);

    // What the timing costs a frame with it off, at the game's own count of calls: about forty sections,
    // a dozen passes and a few counters (the draws and the skeletons are behind the flag at their call
    // sites, so off they are one test each). Every call returns at its first line. Timed on the real clock.
    const all = Object.values(SEC);
    const offFrame = () => {
      for (let k = 0; k < all.length; k++) {
        perf.begin(all[k]);
        perf.end(all[k]);
      }
      for (let k = 0; k < 12; k++) {
        perf.passBegin(PASS.interior);
        perf.passEnd(PASS.interior, 10);
      }
      perf.count(CNT.syncBlocks, 0);
      perf.gauge(CNT.mobiles, 3);
    };
    const t0 = realNow();
    for (let i = 0; i < 10000; i++) frame(16, 100, offFrame);
    const offUs = ((realNow() - t0) / 10000) * 1000;
    ok(offUs < 50, `a frame's worth of the report's calls costs ${offUs.toFixed(2)} µs with the timing off, under the design's 50`);
  } else console.log('skip nothing allocated on a frame: run with node --expose-gc to measure');
}

// ---------------------------------------------------------------------------------------------
// The performance pass's third wave: nothing allocated by a frame of the crowd's new per-body work -- the tiers with
// the new inputs (`lodTier`'s share, engaged, shared and still), the small parts' band, the mover list's rule, the
// share itself, and the scene's matrix walk stepping over bodies culled and standing still (`BodyGroup`), with the
// counts rolled. The manager itself cannot be loaded by node (its imports are the game's whole), so its per-frame
// additions are these pieces, each a kept field or a pure call; measured as the file measures the report's own.
{
  const gc = (globalThis as { gc?: () => void }).gc;
  if (gc) {
    const { BODY_WALK, BodyGroup, endBodyWalkFrame } = await import('../../../src/world/mobiles/bodyGroup.ts');
    const { CrowdRecord, CrowdView, crowdInput, listsMover, shareScale, smallPartsHidden } = await import('../../../src/world/mobiles/crowd.ts');
    const { LOD_TUNE, lodTier } = await import('../../../src/world/mobiles/lod.ts');
    const scene = new THREE.Scene();
    const container = new THREE.Group();
    scene.add(container);
    const roots: InstanceType<typeof BodyGroup>[] = [];
    for (let b = 0; b < 60; b++) {
      const root = new BodyGroup(true);
      const inner = new THREE.Group();
      root.add(inner);
      let parent: THREE.Object3D = inner;
      for (let k = 0; k < 12; k++) {
        const bone = new THREE.Bone();
        bone.position.y = 0.1;
        parent.add(bone);
        parent = bone;
      }
      root.position.set(b, 0, -b);
      container.add(root);
      roots.push(root);
    }
    const input = { dist: 0, onScreen: true, nearScreen: true, busy: false, sizeClass: 'small' as const, shadows: true, playerDist: 0, animRange: 160, room: -1, inCascades: true as boolean | undefined, share: 0.5, engaged: false, shared: false, still: false };
    const out = { name: 'near' as 'near' | 'mid' | 'far' | 'hidden' | 'frozen', animEvery: 1, visible: true, castShadow: false, think: 0.1, move: true };
    const hidden = new Uint8Array(roots.length);
    let f = 0;
    let listed = 0;
    // The manager's own arithmetic: the share's scale worked out again only when the view's field or zoom moves (aiming),
    // then each body's crowd inputs filled by `crowdInput` (its share, its fight, its keeping, standing still judged over
    // time) from stub bodies of a mobile's shape and the manager's own record of each (`CrowdRecord`) and its view
    // (`CrowdView`), the very classes it keeps, half of the bodies walking. An object literal of the record's shape made
    // a heap number of every `share` written here (16 bytes a body a frame), which is why the record is a class.
    const view = new CrowdView();
    const shared = { zoom: 0 };
    const bodies = roots.map((r, b) => ({ plan: { height: 1.8 }, pos: r.position.clone(), engaged: b % 7 === 0, keptForServer: b % 5 === 0 }));
    const helds = roots.map(() => new CrowdRecord());
    const crowdFrame = () => {
      f++;
      const zoom = f % 500 < 250 ? 1 : 1.6;
      if (zoom !== shared.zoom) {
        shared.zoom = zoom;
        view.shareK = shareScale(60, zoom);
      }
      view.now += 1 / 144;
      // The physics' own step: the walkers move on every frame that carries one, about two in five at 144.
      const stepped = (f * 60) % 144 < 60;
      for (let b = 0; b < roots.length; b++) {
        const root = roots[b];
        // A third culled, a third standing still, a third posed this frame (its mixer ran).
        root.culled = b % 3 === 0;
        if (b % 3 === 2 || f % 4 === b % 4) root.posed();
        if (stepped && b % 2 === 1) bodies[b].pos.x += 1.4 / 60;
        input.dist = 5 + b * 3;
        input.playerDist = input.dist;
        crowdInput(input, bodies[b], helds[b], view);
        lodTier(input, LOD_TUNE, out);
        hidden[b] = smallPartsHidden(hidden[b] === 1, helds[b].share, input.engaged, true) ? 1 : 0;
        if (listsMover(!root.culled, BODY_WALK.culled && root.culled, true)) listed++;
      }
      scene.updateMatrixWorld();
      endBodyWalkFrame();
    };
    for (let i = 0; i < 5000; i++) crowdFrame();
    let gcs = 0;
    const obs = new PerformanceObserver((list) => {
      gcs += list.getEntries().length;
    });
    obs.observe({ entryTypes: ['gc'] });
    const youngSpace = () => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')?.space_used_size ?? 0;
    const settle = () => new Promise<void>((r) => setTimeout(r, 30));
    // The cleanest of four runs, each after a fresh warm and a settle: the first writes of a new input field deoptimise
    // the tiers, and a window caught while the engine is still optimising them again boxes their numbers in the code it
    // falls back on, which is the engine's and not the frame's (the lesson the grapple's measures learned).
    let perFrame = Infinity;
    let cleanGcs = 1;
    for (let attempt = 0; attempt < 4; attempt++) {
      for (let i = 0; i < 3000; i++) crowdFrame();
      gc();
      await settle();
      gcs = 0;
      const before = youngSpace();
      for (let i = 0; i < 2000; i++) crowdFrame();
      const after = youngSpace();
      await settle();
      const now = (after - before) / 2000;
      if (gcs === 0 && now < perFrame) {
        perFrame = now;
        cleanGcs = 0;
      }
    }
    const gcsSeen = cleanGcs;
    obs.disconnect();
    ok(gcsSeen === 0 && perFrame < 4, `a frame of the crowd's work over 60 bodies -- each body's inputs filled (\`crowdInput\`: the share, the fight, the keeping, standing still over time), the tiers, the band, the mover rule, the walk stepping over the culled and the still -- makes no garbage (${perFrame.toFixed(2)} bytes a frame; ${listed > 0 ? 'bodies listed' : 'none listed'})`);
  } else console.log("skip nothing allocated by the crowd's frame: run with node --expose-gc to measure");
}

// ---------------------------------------------------------------------------------------------
// The sixth wave: nothing allocated by a frame of the town's shadow pass's own work -- the movers listed from vehicles,
// a shuttle in flight and a peer with their ride, the ground their shade ends on read through the far grids found by
// number (`FarGridIndex`), the holds' decision with its guards (three's real `CSM` in node, the view turning,
// with a big step now and then that the guards refuse), and the shadow batches following their sources (a plain tier
// mesh and a level group, repacked now and then) and swapping their casting round the pass -- over windows with a
// repack, a refusal and a mover in them, and over windows without. Two things in such a frame are not the wave's
// and are left out of what is held: `refreshCascadeBoxes`, which is three's own `updateMatrices` and makes numbers in
// node whatever the wave does, and the level group's own sweep, whose repack makes its numbers in the frame it repacks
// (measured with every part of the wave taken out, and only what the wave adds to it held).
{
  const gc = (globalThis as { gc?: (o?: { type?: string }) => void }).gc;
  if (gc) {
    const { CSM } = await import('three/examples/jsm/csm/CSM.js');
    const { ShadowHold, ShadowMovers, listPeerMover, listShuttleMover, listVehicleMovers, shadowCameraFar } = await import('../../../src/world/shadowCadence.ts');
    const { ShadowBatches } = await import('../../../src/world/shadowBatches.ts');
    const { LevelGroup } = await import('../../../src/world/levelGroup.ts');
    const { FarGridIndex } = await import('../../../src/world/farGridIndex.ts');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1600 / 900, 0.05, 9000);
    const csm = new CSM({ camera, parent: scene, cascades: 3, maxFar: 320, mode: 'practical', shadowMapSize: 2048, lightDirection: new THREE.Vector3(0.3, -1, 0.2).normalize(), lightIntensity: 2, lightMargin: 150, lightNear: 1, lightFar: 470 });
    csm.fade = true;
    csm.updateFrustums();
    for (const l of csm.lights) {
      l.shadow.camera.near = 1;
      // The depth the game ships (`farDepth` 'whole', the owner's Q8).
      l.shadow.camera.far = shadowCameraFar('whole', 150, 320, l.shadow.camera.right - l.shadow.camera.left);
      l.shadow.camera.updateProjectionMatrix();
      l.shadow.map = {} as THREE.WebGLRenderTarget;
    }
    csm.lightDirection.copy(new THREE.Vector3(0.83, 0.51, -0.21).normalize()).negate();
    const lights = csm.lights;
    const hold = new ShadowHold();
    // The movers' sources: a vehicle (its body moved by the physics' whole sixtieths, its group copying it before them), a
    // stood shuttle's joint, a peer.
    const vehicle = { group: new THREE.Group(), spec: { bounds: { min: [-1.1, 0, -1.6], max: [1.1, 1.3, 1.5] }, animal: false }, disposed: false, holding: false };
    vehicle.group.position.set(0, 1, -150);
    const vehicles = [vehicle];
    let bodyZ = -150;
    let stepAcc = 0;
    let steps = 0;
    // The ground under the movers as the world reads it: the far grids found by number (`SwgTerrain.heightIfCached`'s way),
    // a cell's grid giving the ground; what the terrain's own read of a height costs is the terrain's, so this answers a
    // whole number.
    const farIndex = new FarGridIndex<{ h: number }>();
    for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) farIndex.set(i * 512 + 1, j * 512 + 1, 512, 32, { h: 0 });
    const groundOf = (x: number, z: number): number | null => (farIndex.get(Math.floor((x - 1) / 512) * 512 + 1, Math.floor((z - 1) / 512) * 512 + 1, 512, 32) ? 0 : null);
    const movers = new ShadowMovers(groundOf);
    const joint = new THREE.Object3D();
    scene.add(joint);
    const shuttle = { shown: true, role: 'land', body: joint, radius: 20 };
    const peer = { group: new THREE.Group(), vehicle: { obj: new THREE.Group(), mount: false, box: { half: [2.1, 1.2, 3.3], mid: [0, 1.2, 0.4] } } };
    peer.group.position.set(10, 2, -60);
    peer.vehicle.obj.position.set(300, 40, -60);
    // The batches' sources: a plain tier mesh of eight copies and a level group of six copies on two levels.
    const mat = new THREE.MeshStandardMaterial();
    const box = new THREE.BoxGeometry(4, 6, 4);
    const plain = new THREE.InstancedMesh(box, mat, 8);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 8; i++) plain.setMatrixAt(i, m4.makeTranslation(i * 12, 3, -40));
    plain.castShadow = true;
    plain.computeBoundingSphere();
    scene.add(plain);
    const copies = Array.from({ length: 6 }, (_, i) => ({ x: i * 20, y: 0, z: -90, q: new THREE.Quaternion() }));
    const prim = (g: THREE.BufferGeometry) => ({ geometry: g, material: mat, cell: -1 });
    const levels = [
      { near: 0, far: 80, level: 0, primitives: [prim(new THREE.BoxGeometry(6, 20, 6)), prim(new THREE.BoxGeometry(3, 3, 3))] },
      { near: 80, far: 1e9, level: 1, primitives: [prim(new THREE.BoxGeometry(6, 18, 6))] },
    ];
    const group = new LevelGroup(copies, levels, new THREE.Vector3(0, 10, 0), 12, (p, n) => {
      const mesh = new THREE.InstancedMesh(p.geometry, p.material, n);
      mesh.castShadow = true;
      scene.add(mesh);
      return mesh;
    }, true);
    const batches = new ShadowBatches(scene);
    batches.take([plain], [group]);
    batches.buildAll();
    let f = 0;
    let events = true;
    // False takes every part of the wave out of the frame and leaves the rest of it (the camera, the CSM, the sweep).
    let wave = true;
    // The view's turn a frame, worked out once: a yaw handed to `rotation.set` from the frame is a number handed across a
    // call, which the test's own frame would box whenever the compiler leaves that call out (the frame's own garbage,
    // not the wave's).
    const TURNS = 3142;
    const turns: THREE.Matrix4[] = [];
    for (let k = 0; k < TURNS; k++) {
      camera.position.set(0, 1.8, 0);
      camera.rotation.set(-0.1, k * 0.002, 0, 'YXZ');
      camera.updateMatrixWorld();
      turns.push(camera.matrixWorld.clone());
    }
    const shadowFrame = () => {
      f++;
      const now = f * 7;
      // The view turning slowly, and with events a 40-degree step every 97 frames (0.7 rad), which the guards refuse.
      camera.matrixWorld.copy(turns[(f + (events && f % 97 === 0 ? 350 : 0)) % TURNS]);
      // With events a fast vehicle 150 m ahead (no speed of its own: its places give it, its body moving 50 m/s on the
      // physics' whole sixtieths), a shuttle descending and a peer swinging; without, all still.
      vehicle.group.position.z = bodyZ;
      if (wave) movers.steps[0] = steps;
      stepAcc += 1 / 144;
      while (stepAcc >= 1 / 60) {
        stepAcc -= 1 / 60;
        steps++;
        if (events) bodyZ = bodyZ < -400 ? -150 : bodyZ - 50 / 60;
      }
      joint.position.set(0, events ? 200 - (f % 300) : 0, -200);
      // Whole metres a frame, so that the test's own frame makes no number either.
      peer.group.position.x = events ? 10 + (f % 40) : 10;
      peer.vehicle.obj.position.z = events ? -60 - (f % 200) : -60;
      csm.update();
      if (wave) {
        movers.dt[0] = 1 / 144;
        movers.begin();
        listVehicleMovers(movers, vehicles);
        listShuttleMover(movers, shuttle);
        listPeerMover(movers, peer);
        hold.decide(lights, csm, camera, now, movers);
      }
      for (let i = 0; i < lights.length; i++) if (lights[i].shadow.autoUpdate) lights[i].shadow.needsUpdate = false;
      // With events a repack every 50 frames (the eye near, then far).
      if (events && f % 50 === 0) group.sweep(0, 2, (f / 50) % 2 === 0 ? -90 : -2000, 1, Number.POSITIVE_INFINITY);
      if (wave) {
        batches.around();
        batches.restore();
        hold.drawn(lights, true, false);
      }
    };
    for (let i = 0; i < 6000; i++) shadowFrame();
    let gcs = 0;
    const obs = new PerformanceObserver((list) => {
      gcs += list.getEntries().length;
    });
    obs.observe({ entryTypes: ['gc'] });
    const youngSpace = () => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')?.space_used_size ?? 0;
    const settle = () => new Promise<void>((r) => setTimeout(r, 30));
    const measure = async (withEvents: boolean, withWave: boolean): Promise<number> => {
      events = withEvents;
      wave = withWave;
      let best = Infinity;
      for (let attempt = 0; attempt < 4; attempt++) {
        for (let i = 0; i < 3000; i++) shadowFrame();
        // A minor collection: a full one throws optimised code away and the window would measure its re-warming.
        gc({ type: 'minor' });
        await settle();
        gcs = 0;
        const before = youngSpace();
        for (let i = 0; i < 2000; i++) shadowFrame();
        const after = youngSpace();
        await settle();
        const per = (after - before) / 2000;
        if (gcs === 0 && per < best) best = per;
      }
      return best;
    };
    // Each held as what the wave adds to the same frame with every part of it taken out, since what three's own code in
    // that frame makes depends on what the rest of this file taught the compiler before it.
    const busy = await measure(true, true);
    const busyBase = await measure(true, false);
    const quiet = await measure(false, true);
    const quietBase = await measure(false, false);
    obs.disconnect();
    const decisions = hold.decisions;
    const added = busy - busyBase;
    const addedQuiet = quiet - quietBase;
    ok(Number.isFinite(busy) && Number.isFinite(busyBase) && added < 4, `a frame of the shadow pass's own work with movers, refused holds and repacks in it makes no garbage of its own (${added.toFixed(2)} bytes a frame: ${busy.toFixed(2)} with it, ${busyBase.toFixed(2)} the frame without it, the sweep's repacks in both; ${decisions} decisions)`);
    ok(Number.isFinite(quiet) && Number.isFinite(quietBase) && addedQuiet < 4, `nor one with nothing moving and nothing repacked (${addedQuiet.toFixed(2)} bytes a frame: ${quiet.toFixed(2)} with it, ${quietBase.toFixed(2)} without)`);
  } else console.log("skip nothing allocated by the shadow pass's frame: run with node --expose-gc to measure");
}

Object.defineProperty(performance, 'now', { value: realNow, configurable: true, writable: true });
console.log(`\n${checks} checks passed`);
