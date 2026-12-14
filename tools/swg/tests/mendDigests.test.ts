// Movement wave 0, part 0b1: the jump mend's proof for the digests it moves. The mend moves the body over a frame the step
// took gravity in at the frame's average speed (`JkaMovement.moveLift`, half the frame's gravity over the frame, added to the
// move), and reads a landing at the touch: nothing else. So every family of runs the climbing's suites hash (the course, the
// bars and ledges, the poles, the vaults, the rope chains) must be the code before the mend's (59f8acc's harness, movement,
// grapple and rope out of git, `loadOldMany`) frame for frame until a frame the step lifted, and nothing else may move:
//  - each body of each run, at 30, 60, 144 and 240 frames a second, is 59f8acc's to the bit (its place, velocity, footing,
//    health and the landing its step read, by Object.is) up to its first frame apart, and that frame is one the mend lifted,
//    or the frame after it (whose landing the mend reads at the touch), or later after one (a lift the controller took whole,
//    whose hair grows), never before the body's first lifted frame; a body never lifted is 59f8acc's throughout;
//  - and today's harness with the mend taken out (`unmendedTexts`: the lift read as nought on the line after the step writes
//    it, so neither the move nor the rope's cut sees one) is 59f8acc's to the bit over every body of these runs, which is
//    what the day ones of `playerStepUp`, `stairsTwo`, `wallDayOne`, `wave4DayOne`, `slopeCrease`, `slopeLimit` and
//    `bodyShapeToday` compare their own older commits with (a rope's hand over its pivot, which these runs do not reach,
//    is held so by `ropeHang.test.ts` on the jump with the line in).
// Each family at the round's shipped settings and at its own round's 'before'. These are the climbing's families only: the
// other suites whose digests the mend moved (the grapple's, the stairs', the slopes', the day ones') were held to 59f8acc's
// bodies the same way once, by the part's whole-suite proof with 59f8acc's modules served in place of today's, which is a
// proof and not a test. The suites' digests are recorded again from today's runs, one batch, on these proofs.
//
// Run: node tools/swg/tests/mendDigests.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { COURSE_TWO_IDS } from '../../../src/anim/climbCourse.ts';
import { climbFb2Before, climbPolesBefore, climbRopeLookBefore, climbTwoBefore, climbVaultsBefore, resetClimbTune } from '../../../src/anim/climbTune.ts';
import { resetMoveTune } from '../../../src/anim/moveTune.ts';
import * as todayJka from '../../../src/player/jkaMove.ts';
import * as todayHarness from './grappleBody.ts';
import * as todayCourse from './climbCourseBody.ts';
import * as todayFb2 from './climbFb2Body.ts';
import * as todayPoles from './climbPolesBody.ts';
import * as todayChain from './climbRopeChainBody.ts';
import * as todayVaults from './climbVaultsBody.ts';
import { REPO, loadOldMany, loadTexts, unmendedTexts } from './oldModules.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string) => console.log(`note ${what}`);

/** The commit before the mend. */
const BEFORE = '59f8acc';
/** Every file the mend changed that these runs load (the player's own update is not the harness's). */
const MENDED = ['tools/swg/tests/grappleBody.ts', 'src/player/jkaMove.ts', 'src/player/grapple.ts', 'src/player/grappleRope.ts'];
/** The families, which import the harness, so their copies run on the copy they are loaded with. */
const FAMILIES = ['tools/swg/tests/climbCourseBody.ts', 'tools/swg/tests/climbFb2Body.ts', 'tools/swg/tests/climbPolesBody.ts', 'tools/swg/tests/climbRopeChainBody.ts', 'tools/swg/tests/climbVaultsBody.ts'];

interface Mods {
  harness: typeof todayHarness;
  jka: typeof todayJka;
  course: typeof todayCourse;
  fb2: typeof todayFb2;
  poles: typeof todayPoles;
  chain: typeof todayChain;
  vaults: typeof todayVaults;
}
const today: Mods = { harness: todayHarness, jka: todayJka, course: todayCourse, fb2: todayFb2, poles: todayPoles, chain: todayChain, vaults: todayVaults };
const asSet = (m: Record<string, unknown>[], jka: typeof todayJka): Mods => {
  const [harness, course, fb2, poles, chain, vaults] = m as unknown as [Mods['harness'], Mods['course'], Mods['fb2'], Mods['poles'], Mods['chain'], Mods['vaults']];
  return { harness, jka, course, fb2, poles, chain, vaults };
};
const ENTRIES = ['tools/swg/tests/grappleBody.ts', ...FAMILIES];
const oldMods = await loadOldMany([...MENDED, ...FAMILIES], [...ENTRIES, 'src/player/jkaMove.ts'], BEFORE);
const old: Mods | null = oldMods ? asSet(oldMods.slice(0, ENTRIES.length), oldMods[ENTRIES.length] as unknown as typeof todayJka) : null;
const unmended = asSet(await loadTexts(unmendedTexts(new Map(FAMILIES.map((f) => [f, readFileSync(join(REPO, f), 'utf8').replace(/\r\n/g, '\n')]))), ENTRIES), todayJka);

// ---- the recorder: every frame of every body, by `TestBody.frame` in the set's own harness ---------------------------------------
/** Per body (numbered in the order the run first frames them), its rows (`ROW` numbers a frame) and which frames the mend lifted. */
interface Trace {
  rows: number[][];
  lifted: number[][];
}
/** A frame's row: place, velocity, footing, health, and the landing its step read (NaN for none). */
const ROW = 9;
type Body = InstanceType<typeof todayHarness.TestBody>;
/**
 * The movement's step, watched by the module the step is: how many steps so far (a frame that steps no movement lifts
 * nothing), the lift the last one wrote, read as the step left it (a climb taken on the frame after the move resets the
 * movement, its lift with it), and the landing it read.
 */
interface Watched { n: number; lift: number; landed: number }
const steps = new Map<object, Watched>();
function watchSteps(jka: typeof todayJka): Watched {
  let c = steps.get(jka);
  if (c) return c;
  const w: Watched = { n: 0, lift: 0, landed: Number.NaN };
  const proto = jka.JkaMovement.prototype as unknown as { step: (...a: unknown[]) => { landed: number | null } };
  const step = proto.step;
  proto.step = function (this: { moveLift?: number }, ...a: unknown[]) {
    w.n++;
    const ev = step.apply(this, a);
    w.lift = this.moveLift ?? 0;
    // (No landing: null before the mend, below nought since its record holds numbers alone.)
    w.landed = ev.landed === null || ev.landed < 0 ? Number.NaN : ev.landed;
    return ev;
  };
  steps.set(jka, w);
  return w;
}
async function traced<T>(s: Mods, run: (s: Mods) => Promise<T>): Promise<{ trace: Trace; out: T }> {
  const w = watchSteps(s.jka);
  const proto = s.harness.TestBody.prototype as unknown as { frame: (dt: number) => void };
  const frame = proto.frame;
  const ids = new WeakMap<object, number>();
  const trace: Trace = { rows: [], lifted: [] };
  proto.frame = function (this: Body, dt: number) {
    const n0 = w.n;
    w.lift = 0;
    w.landed = Number.NaN;
    frame.call(this, dt);
    let id = ids.get(this);
    if (id === undefined) {
      id = trace.rows.length;
      ids.set(this, id);
      trace.rows.push([]);
      trace.lifted.push([]);
    }
    trace.rows[id].push(this.pos.x, this.pos.y, this.pos.z, this.vel.x, this.vel.y, this.vel.z, this.grounded ? 1 : 0, this.hp, w.landed);
    trace.lifted[id].push(w.n !== n0 && w.lift !== 0 && !this.swimming ? 1 : 0);
  };
  try {
    const out = await run(s);
    return { trace, out };
  } finally {
    proto.frame = frame;
  }
}

/** The first row two bodies' rows part at (-1: none, the same length), and how many rows each has. */
function partAt(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (!Object.is(a[i], b[i])) return Math.floor(i / ROW);
  return a.length === b.length ? -1 : n / ROW;
}

/**
 * Today against the code before: each body the same until a frame the mend lifted. Its first frame apart is a lifted one,
 * or the one after (a landing read at the touch), or later still after one (a lift the controller took in whole, a hair
 * that grows); never before the body's first lifted frame. A body only one side has comes after every body both have (a
 * search whose next probe turns on an answer the mend moved, as `climbToday`'s reach): said, and every body both have held.
 */
function heldToLift(what: string, now: Trace, then: Trace): void {
  let same = 0, onLift = 0, afterLift = 0, later = 0, lifted = 0;
  const bad: string[] = [];
  const firsts: number[] = [];
  const both = Math.min(now.rows.length, then.rows.length);
  for (let id = 0; id < both; id++) {
    const a = now.rows[id];
    const b = then.rows[id];
    const l = now.lifted[id];
    const first = l.indexOf(1);
    if (first >= 0) lifted++;
    const k = partAt(a, b);
    if (k < 0) {
      same++;
      continue;
    }
    firsts.push(k);
    if (l[k] === 1) onLift++;
    else if (k > 0 && l[k - 1] === 1) afterLift++;
    else if (first >= 0 && first < k) later++;
    else {
      const r = (t: number[]) => t.slice(k * ROW, k * ROW + ROW).map((v) => +v.toFixed(5)).join(' ');
      bad.push(`body ${id} frame ${k} (lifted ${l.slice(Math.max(0, k - 2), k + 1).join('')}, first lifted ${first}): ${r(a)} against ${r(b)}`);
    }
  }
  const frames = now.rows.reduce((n, r) => n + r.length / ROW, 0);
  const extra = now.rows.length - both + then.rows.length - both;
  ok(bad.length === 0 && same + onLift + afterLift + later === both, `${what}: each of the ${both} bodies both have (${frames} frames today) is ${BEFORE}'s frame for frame up to its first frame apart, a frame the mend lifted (${onLift}), the one after it (${afterLift}) or one later after a lift (${later}), never before its first; ${same} are ${BEFORE}'s throughout (${lifted} were ever lifted)${extra ? `; ${extra} more ${now.rows.length > both ? 'today' : `in ${BEFORE}'s`}, after them all` : ''}${bad.length ? `: ${bad.slice(0, 3).join('; ')}` : ''}`);
  if (firsts.length) note(`${what}: the first frames apart run from ${Math.min(...firsts)} to ${Math.max(...firsts)}`);
}

/** Two traces alike to the bit. */
function alike(what: string, a: Trace, b: Trace): void {
  let at = -1;
  for (let id = 0; id < Math.max(a.rows.length, b.rows.length) && at < 0; id++) if (partAt(a.rows[id] ?? [], b.rows[id] ?? []) >= 0) at = id;
  const frames = a.rows.reduce((n, r) => n + r.length / ROW, 0);
  ok(a.rows.length === b.rows.length && at < 0, `${what}: ${a.rows.length} bodies, ${frames} frames, every number by Object.is${at >= 0 ? `: body ${at} parts at frame ${partAt(a.rows[at] ?? [], b.rows[at] ?? [])}` : ''}`);
}

// ---- the families ------------------------------------------------------------------------------------------------------------------
const sha = () => createHash('sha256');
const families: { what: string; set: () => void; run: (s: Mods) => Promise<unknown> }[] = [
  { what: 'the course, every piece, at the shipped settings', set: () => {}, run: (s) => s.course.runCourse() },
  { what: "the course's phase 1 rows under Climbing II's 'before' (climbToday's)", set: () => climbTwoBefore(), run: (s) => s.course.runCourse(COURSE_TWO_IDS) },
  ...(['shipped', 'before'] as const).flatMap((at) => [
    {
      what: `the bars, ${at === 'shipped' ? 'at the shipped settings' : "under the feedback round's second 'before'"}`,
      set: () => { if (at === 'before') climbFb2Before(); },
      run: async (s: Mods) => { const h = sha(); for (const fps of todayCourse.RATES) await s.fb2.barSession(fps, h); },
    },
    {
      what: `the ledges' four scenes, ${at === 'shipped' ? 'at the shipped settings' : "under the feedback round's second 'before'"}`,
      set: () => { if (at === 'before') climbFb2Before(); },
      run: async (s: Mods) => { const h = sha(); for (const scene of ['freeCue', 'freeLadder', 'bracedLadder', 'freeBehind'] as const) for (const fps of todayCourse.RATES) await s.fb2.ledgeSession(scene, fps, h); },
    },
    {
      what: `the poles' four scenes, ${at === 'shipped' ? 'at the shipped settings' : "under the poles' 'before'"}`,
      set: () => { if (at === 'before') climbPolesBefore(); },
      run: async (s: Mods) => { const h = sha(); for (const scene of ['climb', 'jump', 'top', 'floor'] as const) for (const fps of todayCourse.RATES) await s.poles.poleSession(scene, fps, h); },
    },
    {
      what: `the rope chains' three scenes, ${at === 'shipped' ? 'at the shipped settings' : "under the rope look's 'before'"}`,
      set: () => { if (at === 'before') climbRopeLookBefore(); },
      run: async (s: Mods) => { for (const scene of ['free', 'lying', 'held'] as const) for (const fps of todayCourse.RATES) await s.chain.chainSession(scene, fps, () => {}); },
    },
    {
      what: `the vaults, ${at === 'shipped' ? 'at the shipped settings' : "under the vaults' 'before'"}`,
      set: () => { if (at === 'before') climbVaultsBefore(); },
      run: (s: Mods) => s.vaults.vaultCourse(),
    },
  ]),
];

for (const f of families) {
  const at = (s: Mods) => {
    resetMoveTune();
    resetClimbTune();
    f.set();
    return traced(s, f.run);
  };
  const t0 = performance.now();
  const now = (await at(today)).trace;
  const un = (await at(unmended)).trace;
  if (old) {
    const then = (await at(old)).trace;
    heldToLift(f.what, now, then);
    alike(`  and with the mend taken out it is ${BEFORE}'s to the bit`, un, then);
  } else {
    // No history: the mend taken out stands for the code before it (what the identity above holds where git can answer).
    heldToLift(`${f.what} (the mend taken out standing for ${BEFORE}, which git cannot hand over here)`, now, un);
  }
  note(`${f.what}: ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}
if (!old) note(`git cannot hand over ${BEFORE}'s modules here: each family is held to today's harness with the mend taken out`);
resetMoveTune();
resetClimbTune();

console.log(`mendDigests: ${checks} checks passed`);
