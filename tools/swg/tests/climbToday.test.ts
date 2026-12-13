// Climbing II, phase 1: today's climbing on the test course, held. The harness (tools/swg/tests/climbCourseBody.ts) drives a
// body through every piece of the one layout (src/anim/climbCourse.ts) at 30, 60, 144 and 240 frames a second through the
// player's own movement, ledges and wall climb on the real Rapier, and every frame of every run goes into one digest, which
// is recorded here as it stood at `c88f890`: phase 2's switches at their 'before' settings must give it again to the bit.
// The digests come first, so a run that changes the climbing's files (phase 2's) is still held to them:
//  - every piece at every rate, and the digest of all of it, and of their one-line summaries;
//  - today's jump reaches, each rate's, on the layout's own braced lip on its floor slab (they differ by frame rate today:
//    held as they are; on the terrain with no slab under the body each running reach at 30 and 144 is a centimetre higher;
//    since the movement pass's jump mend, wave 0b, 30 and 60 agree and 144 and 240 are 8 cm over them);
//  - day one, last: which files of the climbing, the movement or their harnesses have changed since `c88f890`, a note now.
//    Phase 1 held them unchanged; phase 2 must change them, and holds today's climbing instead by the digests above with
//    every one of its switches at its 'before' setting (`climbTwoBefore`), set here before anything runs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { climbCourse, COURSE_TWO_IDS, TODAY_REACH } from '../../../src/anim/climbCourse.ts';
import { climbTwoBefore } from '../../../src/anim/climbTune.ts';
import { RATES, reachAt, runCourse, summarize } from './climbCourseBody.ts';
import { createHash } from 'node:crypto';
import { REPO } from './oldModules.ts';

// Climbing II, phase 2: every switch it adds at its 'before' setting, so the course is today's climbing.
climbTwoBefore();

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string) => console.log(`note ${what}`);

/**
 * The commit today's numbers were taken at, and what they were. Recorded again at the movement pass's jump mend (wave 0b): in the
 * air the body moves at each frame's average speed. The reaches were 3.1, 3.24, 3.25, 3.25 standing and 3.1, 3.15, 3.25, 3.26
 * running: a body under about 9 cm off the floor just after its take-off is still called grounded, and 60's take-off frame,
 * moving at its end speed, ended under it (8.96 cm), which gave the jump a frame with no gravity. Now 30 and 60 agree (3.19);
 * 144 and 240 still have two and three such frames (3.27), which the movement pass's tick (wave 2) takes away. On the course,
 * at these settings, the 1.3 m obstacles are jumped over at 30
 * and 60 as at 144 and 240, the running reach lip is grabbed at 30 without the wall climb, the standing one at 60 only by it,
 * and three hops a phase 1 control makes (gap-updown-1.0 at 144, gap-behind-1.5 at 240, gap-behind-2.0 at 30) miss their lip
 * (the digests were '76f8ccb2d791a956…' and summaries '7f372e35fd9dcf56…').
 */
const BASE = 'c88f890';
const TODAY = {
  reach: { stand: [3.19, 3.19, 3.27, 3.26], run: [3.19, 3.19, 3.27, 3.27] },
  digest: '8c7a4522b9c018d782225abf758aa8d3fb072847749d1ca50ebaf0aa7e357847',
  summaries: '2f2fc7d7614b50b9968b4b932d92df9e4cb2a8b87b7945450ac0ad96a376bb33',
};

// ---- 1. the whole course at every rate ---------------------------------------------------------------------------------------
{
  const t0 = performance.now();
  // The course's pieces as phase 1 laid them (the feedback round adds a row after them, which `COURSE_TWO_IDS` leaves out:
  // the rows before it stand where they stood).
  const { runs, digest } = await runCourse(COURSE_TWO_IDS);
  const ms = performance.now() - t0;
  const pieces = climbCourse({ pieces: COURSE_TWO_IDS }).pieces;
  ok(runs.length === pieces.length * RATES.length && pieces.every((p) => RATES.every((fps) => runs.some((r) => r.id === p.id && r.fps === fps && r.frames > 0))), `the harness ran every piece (${pieces.length}) at every rate (${RATES.join(', ')}): ${runs.length} runs, ${runs.reduce((n, r) => n + r.frames, 0)} frames in ${(ms / 1000).toFixed(1)} s`);
  const lines = runs.map(summarize);
  const sumDigest = createHash('sha256').update(lines.join('\n')).digest('hex');
  // What changed, said where it did: every run's own line when the summaries moved.
  if (sumDigest !== TODAY.summaries || digest !== TODAY.digest) {
    for (const l of lines) console.log(`run  ${l}`);
    console.log(`now  digest ${digest} summaries ${sumDigest}`);
  }
  ok(sumDigest === TODAY.summaries, `today's runs say what they said at ${BASE} (their one-line summaries' digest ${sumDigest.slice(0, 16)})`);
  ok(digest === TODAY.digest, `and every frame of them is today's to the bit (the trace's digest ${digest.slice(0, 16)})`);
}

// ---- 2. today's reaches -----------------------------------------------------------------------------------------------------
{
  const stand: number[] = [];
  const run: number[] = [];
  for (const fps of RATES) {
    stand.push(await reachAt('stand', fps));
    run.push(await reachAt('run', fps));
  }
  ok(JSON.stringify(stand) === JSON.stringify(TODAY.reach.stand) && JSON.stringify(run) === JSON.stringify(TODAY.reach.run), `today's jump reaches on the layout's braced lip on its floor slab, at ${RATES.join(', ')} fps: standing ${stand.join(', ')} m, running ${run.join(', ')} m (they differ by frame rate today)`);
  // (The course's two reach lips stand where c88f890's 60 fps reaches put them, and stay there since the jump's mend: the pieces
  // are the owner's test bed, and the lips at 3.15 and 3.24 m still straddle the reaches of 3.19 and 3.27.)
  ok(TODAY_REACH.standing === 3.24 && TODAY_REACH.running === 3.15 && Math.min(...stand, ...run) < TODAY_REACH.standing && Math.max(...stand, ...run) < TODAY_REACH.standing + 0.25, `the course's two reach lips are c88f890's 60 fps reaches (${TODAY_REACH.standing}, ${TODAY_REACH.running}), and the lip 0.25 m over the standing one is past every reach`);
}

// ---- 3. day one ---------------------------------------------------------------------------------------------------------------
{
  const files = [
    'src/player/ledge.ts', 'src/player/wallClimb.ts', 'src/player/brace.ts', 'src/player/player.ts', 'src/player/limbPlace.ts', 'src/player/stairSense.ts',
    'src/player/stepUp.ts', 'src/player/slopeRule.ts', 'src/player/jkaMove.ts', 'src/player/swimStep.ts', 'src/player/grapple.ts',
    'src/anim/climbTune.ts', 'src/anim/climbDials.ts', 'src/anim/ledgeClips.ts', 'src/anim/wallClips.ts', 'src/anim/locoTune.ts', 'src/anim/stairsRule.ts', 'src/anim/locoClass.ts',
    'src/core/physics.ts', 'src/core/input.ts',
    'tools/swg/tests/grappleBody.ts', 'tools/swg/tests/stairsWaveBody.ts', 'tools/swg/tests/wallScenes.ts', 'tools/swg/tests/wave4DayOne.test.ts',
  ];
  let changed: string[] | null = null;
  try {
    const out = execFileSync('git', ['diff', '--name-only', BASE, '--', ...files], { cwd: REPO, encoding: 'utf8' });
    changed = out.split(/\r?\n/).filter((l) => l.trim());
    const suites = execFileSync('git', ['diff', '--name-only', BASE, '--', 'tools/swg/tests'], { cwd: REPO, encoding: 'utf8' })
      .split(/\r?\n/)
      .filter((l) => /\/(ledge|wall|stairs|stair|brace|wave4|grapple|slope|playerStepUp)[^/]*\.test\.ts$/.test(l));
    changed.push(...suites);
  } catch (e) {
    note(`git could not say what changed since ${BASE} (${(e as Error).message.split('\n')[0]}): day one not asked`);
  }
  // Phase 2 changes these files on purpose: what changed is said, and today's climbing is held by the digests above.
  if (changed) note(`day one: ${changed.length ? `changed since ${BASE}: ${changed.join(', ')}` : `nothing changed since ${BASE}`} (phase 2 holds today's climbing by the digests above, every switch at 'before')`);
}

console.log(`climbToday: ${checks} checks passed`);
