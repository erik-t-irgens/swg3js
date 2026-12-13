// Climbing II's feedback round, the whole course (every piece but the extra rows, the round's own "climbs up short" row
// included) at the round's shipped settings, at 30, 60, 144 and 240 frames a second: the digest of its whole trace and of its
// one-line summaries, so the phases after it can hold their switches at their other setting to it. And the same course with
// the round's body switches (prone lying down, the duck: `MOVE_BEFORE`) at their other setting, which is maker A's climbing
// alone (items 1 and 2: the grab let go sooner, the climb up said and climbed short).
//
// What the body's switches moved: only lip-free-1.2 at 30, 60 and 240 (its slab's underside 1.2 m over the floor is ducked
// under, where today's capsule ran into it): 30 fps ends on the floor under the slab (y 0.04, where it ended on top at 1.197),
// 60 and 240 a few centimetres off where they ended (1.074 for 1.117, 0.943 for 0.936); 7 frames more in all. The 30 fps
// difference is today's own knife-edge, not the duck's fault (the review's fixing round, measured): today's running jump there
// lands on the top by the character controller's autostep at the jump's apex, and today's code alone, its place nudged 0.13 mm
// down at the jump frame, falls back under the plate the same way; the duck's shorter capsule on the jump frame moves the place
// by those 0.13 mm. Today's own ends there differ by frame rate as well (on the top at 30, perched on its edge at the rest).
//
// Run: node tools/swg/tests/climbFeedbackAfter.test.ts
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { climbCourse } from '../../../src/anim/climbCourse.ts';
import { climbSmoothBefore, resetClimbTune } from '../../../src/anim/climbTune.ts';
import { moveBefore, resetMoveTune } from '../../../src/anim/moveTune.ts';
import { RATES, runCourse, summarize } from './climbCourseBody.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

// Both recorded again at the movement pass's jump mend (wave 0b; they were '0bd3af6f8e1e42d4…' / '4170715a5e7c3678…' / 748417
// and 'b5b508068c701bb9…' / 'ca0b950d832a2bbb…' / 748410): in the air the body moves at each frame's average speed, and 30
// and 60 now jump alike. In both, the 1.3 m obstacles are jumped over at 30 and 60 as at 144 and 240; the standing reach lip
// is taken at 60 by the wall climb in the air, the running one at 30 straight from the jump; S at gap-behind-2.0 at 30 no
// longer reaches B (the look and Space still do); every other run moved in its numbers alone.
/** The round's shipped settings (both makers' items). */
const SHIPPED = {
  digest: '366d8c1ff46e4c2e7dd37e2e39bd03236020993210fc359bdd162695579b1e16',
  summaries: 'bf136cc12611ac9c166ca27776682128734d8474d1b358b486257bf3d568eb87',
  frames: 748149,
};
/** The body's switches at their other setting: maker A's climbing alone. */
const BODY_OFF = {
  digest: '3e01b5845661aebec1e1341dd3857a0a90bc42d7c50323b899c8f3de92b346e8',
  summaries: '26b229162549bc176889bd4ce632d48de3ac316af786a403acb8b155003a10c1',
  frames: 748150,
};

const pieces = climbCourse().pieces;
for (const [what, want, off] of [['at the round\'s shipped settings', SHIPPED, false], ['with prone and the duck at their other setting (maker A\'s climbing alone)', BODY_OFF, true]] as const) {
  resetClimbTune();
  resetMoveTune();
  // The smoothness round's switches at their other setting: the round's shipped settings as it left them (`d2d5bc4`).
  climbSmoothBefore();
  if (off) moveBefore();
  const t0 = performance.now();
  const { runs, digest } = await runCourse();
  const ms = performance.now() - t0;
  const frames = runs.reduce((n, r) => n + r.frames, 0);
  ok(runs.length === pieces.length * RATES.length && frames === want.frames, `${what}: the harness ran every piece (${pieces.length}) at every rate: ${runs.length} runs, ${frames} frames in ${(ms / 1000).toFixed(1)} s`);
  const sum = createHash('sha256').update(runs.map(summarize).join('\n')).digest('hex');
  ok(sum === want.summaries, `... the runs say what they said (their summaries' digest ${sum.slice(0, 16)})`);
  ok(digest === want.digest, `... and every frame of them is as it was to the bit (the trace's digest ${digest.slice(0, 16)})`);
}
resetMoveTune();
resetClimbTune();
console.log(`climbFeedbackAfter: ${checks} checks passed`);
