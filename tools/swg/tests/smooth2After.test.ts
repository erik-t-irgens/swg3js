// Climbing II, Smoothness II, item 9: the whole course (every piece but the extra rows) driven again at the round's shipped
// settings, every switch of Smoothness II on (both makers' items), at 30, 60, 144 and 240 frames a second through the game's own
// movement and climbing (tools/swg/tests/climbCourseBody.ts on the real Rapier): the digest of its whole trace and of its one-line
// summaries, recorded here so later rounds can hold their switches at their other setting to it. With Smoothness II's switches
// at their other setting the same course is the feedback round's (`climbFeedbackAfter.test.ts`, which `climbSmoothBefore` puts
// back), so what moved the trace is these switches alone.
//
// Run: node tools/swg/tests/smooth2After.test.ts
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { climbCourse } from '../../../src/anim/climbCourse.ts';
import { CLIMB_TUNE, climbSmooth3Before, resetClimbTune } from '../../../src/anim/climbTune.ts';
import { MOVE_TUNE, resetMoveTune as resetMoveShipped, moveSmooth3Before } from '../../../src/anim/moveTune.ts';
// (Smoothness III's body switches at their other setting too: this suite holds the body before it.)
const resetMoveTune = (): void => {
  resetMoveShipped();
  moveSmooth3Before();
};
import { RATES, runCourse, summarize } from './climbCourseBody.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
// Recorded again at the movement pass's jump mend (wave 0b; they were 'cb23818f37df1e47…' / '167f51d98054de31…' / 811554): in
// the air the body moves at each frame's average speed, and 30 and 60 now jump alike. The 1.3 m obstacles are jumped over at 30
// and 60 as at 144 and 240; the standing reach lips are taken at 60 by the wall climb in the air (the free one, with no wall,
// not at all), the running ones at 30 straight from the jump; bend-inner-30 at 144 writes a turn of nought; every other run
// moved in its numbers alone.
const SHIPPED = {
  digest: 'b59bd207ff9768a37b82423faf58852302028dc25051aecdd609aa50434a7570',
  summaries: '883a3feb36ca44ca7c37df8a705e44b3053167907d2458ef57a7128bf71937a0',
  frames: 809394,
};
resetClimbTune();
resetMoveTune();
// (Smoothness III's switches at their other setting: the course as Smoothness II left it.)
climbSmooth3Before();
ok(CLIMB_TUNE.hopFlight === 'timed' && CLIMB_TUNE.transitions === 'blend' && CLIMB_TUNE.camera === 'eased' && CLIMB_TUNE.slopeHands === 'each' && CLIMB_TUNE.bodyClear === 'spheres' && CLIMB_TUNE.wallHands === 'grip' && CLIMB_TUNE.pushOff === 'jka' && MOVE_TUNE.duckHead === 'clear', "every switch of Smoothness II at its shipped setting");
const pieces = climbCourse().pieces;
const t0 = performance.now();
const { runs, digest } = await runCourse();
const ms = performance.now() - t0;
const frames = runs.reduce((n, r) => n + r.frames, 0);
const sum = createHash('sha256').update(runs.map(summarize).join('\n')).digest('hex');
console.log(`digest ${digest} summaries ${sum} frames ${frames}`);
ok(runs.length === pieces.length * RATES.length && frames === SHIPPED.frames, `the harness ran every piece (${pieces.length}) at every rate: ${runs.length} runs, ${frames} frames in ${(ms / 1000).toFixed(1)} s`);
ok(sum === SHIPPED.summaries, `... the runs say what they said (their summaries' digest ${sum.slice(0, 16)})`);
ok(digest === SHIPPED.digest, `... and every frame of them is as recorded to the bit (the trace's digest ${digest.slice(0, 16)})`);
resetMoveTune();
resetClimbTune();
console.log(`smooth2After: ${checks} checks passed`);