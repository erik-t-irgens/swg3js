// The climbing course under the movement tools, one way a process (`moveToolsCourse.test.ts` runs them and compares): every
// piece driven by the climbing's own harness (tools/swg/tests/climbCourseBody.ts), and round each frame of the body
//  - `off`: the play clock at full speed, as the loop multiplies by it, and nothing else;
//  - `all`: every tool on: the top-out record, and the whole tap run after every frame; then the look the lines and the graphs
//    take (every reading with it), every channel of lines laid out, put on the screen and drawn on an overlay that only counts,
//    and four graphs, the frame's time among them;
//  - `hold`: play held before every frame, two of the display's frames made while held, and one step let through;
//  - `old`: the ledges, the input and the harness as they stood before the tools, out of git, and no tool at all.
// Prints one line of JSON: the digest of every frame of every run, and what the fast runs are asked (no number that is none,
// every move ending by its own clock).
//
// Run: node tools/swg/tests/moveToolsCourseOwn.ts <off|all|hold|old> <rates, by commas> [take every how many of the pieces, 1]
import { createHash } from 'node:crypto';
import { ToolBody } from './moveToolsBody.ts';
import { climbCourse } from '../../../src/anim/climbCourse.ts';
import { ThirdPersonCamera } from '../../../src/core/camera.ts';
import { PlayClock } from '../../../src/core/playClock.ts';
import { CHANNELS } from '../../../src/ui/moveLines.ts';
import { MoveView } from '../../../src/ui/moveView.ts';
import { TOP_OUT_NAMES, TopOutTap } from '../../../src/player/topOutTap.ts';
import { TopOutRecorder } from '../../../src/player/topOutRecord.ts';
import { loadOld } from './oldModules.ts';
import * as today from './climbCourseBody.ts';
import { TestBody as Today } from './grappleBody.ts';

/** Before the tools. */
const BASE = 'a0811a4';
const way = process.argv[2];
const rates = process.argv[3].split(',').map(Number);
const every = Number(process.argv[4] ?? 1);

const T0 = performance.now();
const OLD = ['src/player/ledge.ts', 'src/player/wallClimb.ts', 'src/player/barSwing.ts', 'src/player/ropeSwing.ts', 'src/player/poleClimb.ts', 'src/player/vault.ts', 'src/player/hangClips.ts', 'src/core/input.ts', 'tools/swg/tests/grappleBody.ts', 'tools/swg/tests/climbCourseBody.ts'];
type Course = typeof today;
type BodyClass = typeof Today;
let course: Course = today;
if (way === 'old') {
  const old = await loadOld<Course>(OLD, 'tools/swg/tests/climbCourseBody.ts', BASE);
  if (!old) {
    console.log(JSON.stringify({ none: true }));
    process.exit(0);
  }
  course = old;
}

const said = { digest: '', runs: 0, frames: 0, none: false, nan: 0, over: 0, overAt: '', vault: 0, moves: 0, held: 0, kept: 0, strokes: 0, notNumbers: 0, dropped: 0, seconds: 0, ends: {} as Record<string, { climb: string; all: string }> };

const clock = new PlayClock();
const tap = new TopOutTap();
const rec = new TopOutRecorder(TOP_OUT_NAMES);
rec.onKept = () => void said.kept++;
const cam = new ThirdPersonCamera(1.6);
const view = new MoveView();
const frames = { inFrame: true, interval: 7, ringInterval: new Float32Array(120).fill(7), head: 0, filled: 120, cap: 120 };
/** An overlay that draws nothing and counts, and that no number that is none reaches. */
const overlay = {
  w: 1920,
  h: 1200,
  poly(pts: ArrayLike<number>, n: number): void {
    said.strokes++;
    for (let i = 0; i < n * 2; i++) if (!Number.isFinite(pts[i])) said.notNumbers++;
  },
};
let worn: ToolBody | null = null;
let piece = '';
let moving: Today | null = null;
let clockWas = 0;
let spent = 0;
let vaulting = 0;

if (way !== 'old') {
  if (way === 'all') {
    rec.set(true);
    for (const c of CHANNELS) view.setChannel(c, true);
    ['hip height', 'camera distance', 'hand to lip', 'frame time'].forEach((g, i) => view.graphs.show(i, g));
    view.setGraphs(true);
  }
  const real = Today.prototype.frame;
  Today.prototype.frame = function (this: Today, raw: number): void {
    // The loop's own line (its text is pinned by playClock.test.ts).
    const dt = Math.min(0.05, raw) * clock.rate;
    if (way === 'hold') {
      clock.hold();
      for (let i = 0; i < 2; i++) {
        if (clock.through(this.input, false, raw > 0)) throw new Error('a held frame ran');
        said.held++;
      }
      clock.step();
      if (!clock.through(this.input, false, raw > 0)) throw new Error('a step did not run');
    }
    real.call(this, dt);
    said.frames++;
    if (way === 'all') {
      if (!worn || worn.b !== this) worn = new ToolBody(this, null);
      worn.after(dt);
      tap.dt = dt;
      tap.rawDt = raw;
      tap.speed = clock.rate;
      tap.frame(rec, worn, cam, this.input);
      // (The loop's own lines round the view, their text pinned by moveLines.test.ts.)
      view.dt = dt;
      view.frame(worn, cam);
      cam.camera.position.set(this.pos.x + 2, this.pos.y + 2, this.pos.z - 3);
      cam.camera.lookAt(this.pos.x, this.pos.y + 1, this.pos.z);
      cam.camera.updateMatrixWorld();
      view.draw(overlay, cam.camera, frames);
      said.dropped += view.lines.dropped;
    }
    const L = this.ledge;
    if (!Number.isFinite(this.pos.x + this.pos.y + this.pos.z + this.vel.x + this.vel.y + this.vel.z + this.heading + L.offX + L.offY + L.offZ)) said.nan++;
    // A ledge's move, by the seconds the body has been in it against the move's own length: one that never ended would go on
    // past it to the end of its script. A vault, by the longest one lasted.
    if (L.phase === 2) {
      if (moving !== this || L.move.time < clockWas) {
        spent = 0;
        said.moves++;
      }
      moving = this;
      clockWas = L.move.time;
      spent += dt;
      if (spent - L.move.T > said.over) {
        said.over = spent - L.move.T;
        said.overAt = `${piece} ${L.move.kind}`;
      }
    } else if (moving === this) moving = null;
    vaulting = this.vault.holding ? vaulting + dt : 0;
    said.vault = Math.max(said.vault, vaulting);
  };
}

const all = createHash('sha256');
for (const p of climbCourse({}).pieces.filter((_, i) => i % every === 0)) {
  piece = p.id;
  const { runs, digest } = await course.runCourse([p.id], rates);
  all.update(`${p.id}:${digest};`);
  said.runs += runs.length;
  for (const r of runs) said.ends[`${r.id}@${r.fps}`] = { climb: r.climb, all: course.summarize(r) };
}
said.digest = all.digest('hex');
said.seconds = (performance.now() - T0) / 1000;
console.log(JSON.stringify(said));
