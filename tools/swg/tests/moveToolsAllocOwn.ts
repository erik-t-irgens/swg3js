// The movement tools' own frames, measured with no collection between (`moveToolsAlloc.test.ts` runs it in twelve fresh
// processes). The game's own code over a game figure (tools/swg/tests/climbFigure.ts), its own input and the real Rapier:
//  - `loop`: the loop's line and its two questions with every tool off, and the loop's old line beside it;
//  - `slow`: the same with slow motion on;
//  - `held`: frames of play held (`PlayClock.through`), `tapped`, held with a tapped key waiting, and `step`, held with a step
//    every tenth frame;
//  - `off`: the record's question with it off, over the climb below;
//  - `climb`: the record on through whole climbs, one after another: the hang, the climb, its fade, the hand-back and the seconds
//    after, every number the tap reads moving each frame, the whole tap and the recorder run on it. It is first turned on after a
//    long warm-up of frames with it off, as it is in play;
//  - `lines`: the readers' longer answers (the ledges' lines, the feet's rays), for the panel's other tools;
//  - `body` and `bodyOld`: a whole frame of the harness's body in a hang (the ledges step, ask the engine and place it) by the
//    code as it is and as it stood before the tools, out of git: the methods the ledges were given make its frame no dearer;
//  - `control`: a number handed back from a call kept out of the optimizer, which the measure must see.
// Prints one line of JSON, bytes a frame each (null where no window was free of a collection).
//
// Frames are functions of their own reading kept fields, called from loops kept out of the optimizer.
import v8 from 'node:v8';
import { PerformanceObserver } from 'node:perf_hooks';
import { figure } from './climbFigure.ts';
import { ToolBody } from './moveToolsBody.ts';
import { TestBody, ground, makePhysics } from './grappleBody.ts';
import { bodyAt, runUntil, standPiece, tap as press } from './climbCourseBody.ts';
import { climbCourse } from '../../../src/anim/climbCourse.ts';
import { ThirdPersonCamera } from '../../../src/core/camera.ts';
import { PLAY_SIXTIETH, PlayClock } from '../../../src/core/playClock.ts';
import { LEDGE_HANG, LEDGE_LINES, LEDGE_READ } from '../../../src/player/ledge.ts';
import { FEET_RAYS, FEET_RAY_NUMBERS, FEET_READ } from '../../../src/player/footIk.ts';
import { TOP_OUT_NAMES, TopOutTap } from '../../../src/player/topOutTap.ts';
import { TopOutRecorder } from '../../../src/player/topOutRecord.ts';
import { loadOld } from './oldModules.ts';

/** Before the tools. */
const BASE = 'a0811a4';
let scavenges = 0;
new PerformanceObserver((l) => {
  scavenges += l.getEntries().length;
}).observe({ entryTypes: ['gc'] });
const turn = () => new Promise<void>((r) => setImmediate(r));
const young = () => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;

const p = await makePhysics();
ground(p, 0);
p.stepOnce();
const b = new TestBody(p);
b.place(0, 0, 0);
const F = figure();
F.rig.prefer('crouch', /crouched_walking$/);
F.rig.setState('climbUpBraced' as never, 0, null, { rate: 1, fade: 0.15 });
F.rig.update(0.1);
F.rig.setState('crouch', 0, null, { rate: 1, fade: 0.25 });
F.rig.update(0.05);
F.group.updateMatrixWorld(true);

/** The frames' state: fields, so nothing crosses a call but what the game itself hands. */
class St {
  readonly clock = new PlayClock();
  readonly input = b.input;
  readonly T = new ToolBody(b, F);
  readonly cam = new ThirdPersonCamera(1.6);
  readonly tap = new TopOutTap();
  readonly rec = new TopOutRecorder(TOP_OUT_NAMES);
  readonly acts = (F.rig.mixer as unknown as { _actions: { _effectiveWeight: number; time: number }[] })._actions;
  readonly pelvis = F.bones[0].matrixWorld.elements;
  readonly lines = new Float64Array(LEDGE_READ.length + LEDGE_LINES.length);
  readonly rays = new Float64Array(FEET_READ.length + FEET_RAYS * FEET_RAY_NUMBERS);
  raw = 1.5;
  dt = 0.5;
  lastDt = 0.5;
  guarded = 0;
  n = 0;
  frames = 0;
  climbs = 0;
  /** Where the climb of `climb` is: which frame of its 700. */
  at = 0;
  v = 0.5;
}
const st = new St();
st.dt = 0;
st.lastDt = 0;
st.v = 0;
st.rec.onKept = () => void st.climbs++;
/** The other hand of the guard (`App.guardPlay`), which finds nothing against it. */
function guard(): void {
  st.guarded++;
}

/** The loop's own lines, as main.ts has them (their text is pinned by playClock.test.ts). */
function frameLoop(): void {
  const s = st;
  const PLAY = s.clock;
  s.n++;
  s.raw = (s.n & 1) !== 0 ? 1 / 144 : 1 / 60;
  const rawDt = s.raw;
  if (PLAY.on) guard();
  let dt = Math.min(0.05, rawDt) * PLAY.rate;
  s.lastDt = dt;
  if (PLAY.held) {
    if (!PLAY.through(s.input, false, rawDt > 0)) return;
    if (PLAY.stepped && PLAY.sixtieth) dt = s.lastDt = PLAY_SIXTIETH;
  }
  s.dt = dt;
  s.frames++;
}
function frameOldLoop(): void {
  const s = st;
  s.n++;
  s.raw = (s.n & 1) !== 0 ? 1 / 144 : 1 / 60;
  const rawDt = s.raw;
  const dt = Math.min(0.05, rawDt);
  s.lastDt = dt;
  s.dt = dt;
  s.frames++;
}
function frameStep(): void {
  if (st.n % 10 === 0) st.clock.step();
  frameLoop();
}

const L = b.ledge;
const M = L.move;
/** One frame of a climb written into the body, the ledges, the feet, the camera and the figure, every number moving; then the loop's own tap of it. */
function frameClimb(): void {
  const s = st;
  const i = s.at;
  s.at = i + 1 === 700 ? 0 : i + 1;
  s.n++;
  const w = (i + 0.5) / 700;
  // 0 to 79 on foot, to 179 hanging, to 339 the climb (its last 36 in its fade), then on foot again.
  const hang = i >= 80 && i < 180;
  const climb = i >= 180 && i < 340;
  L.phase = hang ? 1 : climb ? 2 : 0;
  M.kind = climb ? 'climb' : 'grab';
  L.lastLetGo = i >= 340 ? 'climbed up' : '';
  M.time = climb ? (i - 180) / 144 : 0.5;
  M.blending = climb && i >= 304;
  L.offX = climb ? w : 0;
  L.offY = climb ? -w * 1.5 : 0;
  L.offZ = climb ? w * 0.25 : 0;
  b.pos.x = w * 2;
  b.pos.y = w * 3;
  b.pos.z = -w;
  b.vel.y = w;
  b.vel.x = -w;
  const T = s.T;
  T.heading = w;
  T.grounded = i < 80 || i >= 340;
  T.camLastX = w * 2.5;
  T.camFollow.on = i >= 80 && i < 400;
  T.camFollow.x = w * 2.25;
  T.camStepped = T.frameNo;
  T.feet.weight = i >= 420 ? 1 : w;
  s.pelvis[12] = w * 7;
  s.pelvis[13] = w * 5;
  const a = s.acts[0];
  a._effectiveWeight = 1 - w;
  a.time = w;
  s.cam.camera.position.x = w * 11;
  if (s.rec.on) {
    s.tap.dt = 1 / 144;
    s.tap.rawDt = 1 / 144;
    s.tap.speed = s.clock.rate;
    s.tap.stepped = s.clock.stepped;
    s.rec.now = w * 1000;
    s.tap.frame(s.rec, T, s.cam, s.input);
  }
}
function frameLines(): void {
  const s = st;
  s.n++;
  L.offX = (s.n & 63) + 0.5;
  L.readInto(s.lines, 0, true);
  s.T.feet.readInto(s.rays, 0, true);
}
/** The control: a number handed back from a call the optimizer is kept out of, which must show as made. */
function handedBack(x: number): number {
  return x * 1.5 + 0.25;
}
function frameControl(): void {
  frameClimb();
  st.v = handedBack(st.raw + st.n);
}

type Frame = () => void;
function looped(name: string, f: Frame): (n: number) => void {
  // (A loop of its own for each, so no call in it is asked for two kinds of frame.)
  const run = new Function('f', `return function run_${name}(n) { for (let k = 0; k < n; k++) f(); };`)(f) as (n: number) => void;
  // eslint-disable-next-line no-eval
  eval('%NeverOptimizeFunction(run)');
  return run;
}
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(handedBack)');

/** The least of the clean windows of `run`, bytes a frame; null with none clean. */
async function measure(run: (n: number) => void, warm: number, window: number): Promise<number | null> {
  run(warm);
  let best = Number.POSITIVE_INFINITY;
  for (let tries = 0; tries < 5; tries++) {
    run(Math.min(window, 4000));
    // Wall time for the optimising compiler, which works on a thread of its own.
    await new Promise<void>((r) => setTimeout(r, 25));
    globalThis.gc!({ type: 'minor' } as never);
    await turn();
    await turn();
    const s0 = scavenges;
    const y0 = young();
    run(window);
    const y1 = young();
    await turn();
    await turn();
    if (scavenges === s0 && y1 - y0 < best) best = y1 - y0;
  }
  return Number.isFinite(best) ? best / window : null;
}
const said: Record<string, number | boolean | null> = {};
const loop = looped('loop', frameLoop);
said.loop = await measure(loop, 60000, 60000);
said.loopOld = await measure(looped('old', frameOldLoop), 60000, 60000);
st.clock.slowMotion(true);
said.slow = await measure(loop, 60000, 60000);
said.guarded = st.guarded > 60000;
st.clock.hold();
said.held = await measure(loop, 60000, 60000);
// Held with a key of play tapped and waiting for the next step: looked at again every held frame.
st.input.force('Space', true);
st.input.force('Space', false);
said.tapped = await measure(loop, 60000, 60000);
st.input.dropPresses();
const f0 = st.frames;
said.step = await measure(looped('step', frameStep), 60000, 60000);
said.stepped = st.frames > f0 + 5000;
st.clock.letGo();
st.clock.slowMotion(false);

const climbs = looped('climb', frameClimb);
said.off = await measure(climbs, 200000, 42000);
said.none = st.rec.ready === false && st.climbs === 0;
// Turned on after all that: the buffers made, and the tap met for the first time by code long since settled.
st.rec.set(true);
said.climb = await measure(climbs, 60000, 42000);
said.climbs = st.climbs;
said.rows = st.rec.list()[0]?.rows ?? 0;
said.moments = st.rec.list()[0] ? st.rec.moments(st.rec.list()[0]).length : 0;
said.lines = await measure(looped('lines', frameLines), 60000, 42000);
said.control = await measure(looped('control', frameControl), 60000, 42000);

// The harness's body in a hang, frame by frame, today's code and the code before the tools.
const OLD = ['src/player/ledge.ts', 'src/player/wallClimb.ts', 'src/player/barSwing.ts', 'src/player/ropeSwing.ts', 'src/player/poleClimb.ts', 'src/player/vault.ts', 'src/player/hangClips.ts', 'src/core/input.ts', 'tools/swg/tests/grappleBody.ts', 'tools/swg/tests/climbCourseBody.ts'];
interface Course {
  bodyAt: typeof bodyAt;
  standPiece: typeof standPiece;
  tap: typeof press;
  runUntil: typeof runUntil;
}
async function hanging(c: Course): Promise<TestBody> {
  const s = await c.standPiece(climbCourse({ pieces: ['lip-braced-2.4'] }).pieces[0]);
  const h = c.bodyAt(s, 'stand', 60).b;
  h.beforeStep = undefined as never;
  h.key('KeyE', true);
  c.tap(h, 'Space', 60);
  c.runUntil(h, 60, 3, () => h.ledge.phase === LEDGE_HANG);
  h.key('KeyE', false);
  if (h.ledge.phase !== LEDGE_HANG) throw new Error('the body did not hang');
  return h;
}
const bodyFrame = (h: TestBody): Frame => () => {
  h.stamina.value = 100;
  h.frame(1 / 60);
};
const order = process.argv[2] === 'old' ? ['bodyOld', 'body'] : ['body', 'bodyOld'];
for (const which of order) {
  const c = which === 'body' ? { bodyAt, standPiece, tap: press, runUntil } : await loadOld<Course>(OLD, 'tools/swg/tests/climbCourseBody.ts', BASE);
  said[which] = c ? await measure(looped(which, bodyFrame(await hanging(c))), 6000, 1500) : null;
}
console.log(JSON.stringify(said));
