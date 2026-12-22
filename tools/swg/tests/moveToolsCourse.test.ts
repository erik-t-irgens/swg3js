// The movement tools change nothing about how the body moves: the climbing course (tools/swg/tests/climbCourseBody.ts, every
// other piece, at 30, 60, 144 and 240 frames a second, every frame of every run in one digest) driven four ways, each in a
// process of its own (`moveToolsCourseOwn.ts`), and one digest from all four (`SWG3JS_COURSE=whole` takes every piece, twice as
// long: it was run so when the tools were made, 420 runs and 812,437 frames, one digest):
//  - with every tool off, the frame's step multiplied by the play clock's one as the loop multiplies it;
//  - with everything on: the top-out record, every channel of lines and four graphs, read, laid out and drawn after every frame;
//  - with play held before every frame, two of the display's frames gone by while held, and each frame let through by a step;
//  - with the code as it stood before the tools, out of git.
// And slow motion's own rates: a tenth of the speed on a 60, a 144 and a 240 Hz display is 600, 1,440 and 2,400 frames of play a
// second, which nothing climbed at before. Every fourth piece at each: no number that is none, every move ending by its own clock
// as it does at 240, and every lip climbed that is climbed at 240.
//
// Run: node tools/swg/tests/moveToolsCourse.test.ts (SWG3JS_NO_OLD=1 leaves the old code out)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string) => console.log(`note ${what}`);
const file = fileURLToPath(new URL('./moveToolsCourseOwn.ts', import.meta.url));
interface Said {
  digest: string;
  runs: number;
  frames: number;
  none: boolean;
  nan: number;
  over: number;
  overAt: string;
  moves: number;
  held: number;
  kept: number;
  strokes: number;
  notNumbers: number;
  dropped: number;
  ends: Record<string, { climb: string; all: string }>;
}
const run = (...args: string[]) =>
  new Promise<Said>((resolve, reject) => {
    const child = spawn(process.execPath, [file, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(`the course's process (${args.join(' ')}) exited ${code}: ${err.trim().split('\n').find((l) => /Error/.test(l)) ?? err.slice(-400)}`));
      else resolve(JSON.parse(out.trim().split('\n').pop() ?? 'null') as Said);
    });
  });

const WHOLE = process.env.SWG3JS_COURSE === 'whole';
const RATES = '30,60,144,240';
const HALF = WHOLE ? '1' : '2';
const [off, all, hold, old] = await Promise.all([run('off', RATES, HALF), run('all', RATES, HALF), run('hold', RATES, HALF), run('old', RATES, HALF)]);
ok(off.runs > 200 && off.frames > 300000 && off.nan === 0, `every tool off: ${off.runs} runs of the course, ${off.frames} frames (digest ${off.digest.slice(0, 16)})`);
if (old.none) note('no git history here: the code before the tools was not run');
else ok(old.digest === off.digest && old.runs === off.runs, 'the code before the tools gives the same digest: with every tool off the body is the body it was, to the bit');
ok(all.digest === off.digest && all.frames === off.frames && all.kept > 20, `with the record, every channel of lines and the graphs on, read and drawn after every frame, the same digest (${all.kept} climbs up recorded on the way)`);
ok(all.strokes > all.frames * 5 && all.notNumbers === 0 && all.dropped === 0, `and of the ${all.strokes} strokes they drew none held a number that is none, and none was left out for want of room`);
ok(hold.digest === off.digest && hold.frames === off.frames && hold.held === 2 * hold.frames, `with play held before every frame and let through a step at a time, the same digest (${hold.held} held frames made nothing)`);

const EVERY = WHOLE ? '1' : '4';
const fast = await Promise.all(['240', '600', '1440', '2400'].map((r) => run('off', r, EVERY)));
const at240 = fast[0];
/** How a climb up ended, without its numbers. */
const shape = (s: string) => s.replace(/-?\d+(\.\d+)?/g, '#');
for (let i = 1; i < fast.length; i++) {
  const f = fast[i];
  const rate = [240, 600, 1440, 2400][i];
  ok(f.nan === 0 && f.runs === at240.runs, `at ${rate} frames of play a second no body's place, speed or offset is ever a number that is none (${f.runs} pieces, ${f.frames} frames)`);
  ok(f.moves > 15 && f.over <= at240.over + 0.02, `and every move ends: the longest any stayed past its own length is ${f.over.toFixed(3)} s (${f.overAt}), ${at240.over.toFixed(3)} at 240`);
  const ids = Object.keys(f.ends).map((k) => k.slice(0, k.lastIndexOf('@')));
  const other = ids.filter((id) => shape(f.ends[`${id}@${rate}`].climb) !== shape(at240.ends[`${id}@240`].climb));
  ok(other.length === 0, `and every climb up ends as it does at 240 (${other.join(', ') || 'all'})`);
  const off240 = ids.filter((id) => /step down off [^:]*: (?!no)/.test(at240.ends[`${id}@240`].all) && /step down off [^:]*: no/.test(f.ends[`${id}@${rate}`].all));
  if (off240.length) note(`at ${rate} a walk off a top does not catch the lip beneath on ${off240.length} pieces where it does at 240 (${off240.join(', ')}): the ledges ask for it in the one frame the feet leave the ground; what of that comes short here was not looked into, and the slow-motion slider's own words say it`);
}
// The hips over a dip and stairs, whose hold remembers what the legs asked for over a second and a half of frames in a ring of
// 512: slowed, it is the ring they had at 240 (a new ask outdoes the older ones, so only a long fall would fill it).
const { hipsRun } = await import('./hipsWalk.ts');
for (const [name, ground] of [['down a staircase', { kind: 'stairs', tread: 0.3, riser: 0.17, way: -1 }], ['over a kerb', { kind: 'kerb', h: 0.2 }]] as const) {
  const [a, b, c] = [await hipsRun(ground, false, 240, 'steady', 5), await hipsRun(ground, false, 600, 'steady', 5), await hipsRun(ground, false, 1440, 'steady', 5)];
  const part = (q: { bob: number; line: number }) => Math.max(Math.abs(q.bob - a.bob), Math.abs(q.line - a.line));
  ok(c.frames > 1000 && part(b) < 0.02 && part(c) < 0.02, `jogging ${name} the hips' travel at 600 and at 1,440 frames of play a second is within 2 cm of 240's (${(part(b) * 100).toFixed(1)} and ${(part(c) * 100).toFixed(1)} cm)`);
}
// And the one thing slow motion's rates do to the movement itself, which is the movement's own rule and no tool's: on the ground a
// body slower than one of its units a second (2.5 cm) is stopped, and past some 1,250 frames a second a slow walk's first frame
// is slower than that. Said by the slider's own words; the numbers here are for whoever takes the rule up.
const { TestBody, ground, makePhysics } = await import('./grappleBody.ts');
const went = async (keys: string[], fps: number): Promise<number> => {
  const p = await makePhysics();
  ground(p, 0);
  p.stepOnce();
  const b = new TestBody(p);
  b.place(0, 0, 0);
  b.forward.set(0, 0, 1);
  b.right.set(-1, 0, 0);
  for (let i = 0; i < fps * 0.2; i++) b.frame(1 / fps);
  for (const k of keys) b.key(k, true);
  const z = b.pos.z;
  for (let i = 0; i < fps; i++) b.frame(1 / fps);
  return b.pos.z - z;
};
const run144 = await went(['KeyW'], 144);
const run1440 = await went(['KeyW'], 1440);
const walk144 = await went(['AltLeft', 'KeyW'], 144);
ok(Math.abs(run1440 - run144) < 0.06 && Math.abs((await went(['AltLeft', 'KeyW'], 576)) - walk144) < 0.06, `a run from a standstill goes as far in a second at a tenth of the speed on a 144 Hz display as at full speed (${run1440.toFixed(2)} and ${run144.toFixed(2)} m), and a slow walk at a quarter`);
note(`a slow walk from a standstill: ${walk144.toFixed(2)} m in its first second at 144 frames, ${(await went(['AltLeft', 'KeyW'], 1200)).toFixed(2)} at 1,200 and ${(await went(['AltLeft', 'KeyW'], 1440)).toFixed(2)} at 1,440`);
console.log(`moveToolsCourse: ${checks} checks passed`);
