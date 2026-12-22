// The movement tools that draw, their own frames measured with no collection between (`moveViewAlloc.test.ts` runs it in twelve
// fresh processes): the game's own look, lines, graphs and words (src/ui/moveView.ts) over a game figure and a body of the
// harness, drawn on the game's own overlay canvas (src/ui/hudCanvas.ts) over a stand-in for the browser's 2D context, every
// number they read moving each frame:
//  - `off`: the loop's two questions with nothing on;
//  - `feet`, `climb`, `camera`: a channel by itself, all of it; `graphs`: four graphs, the frame's time among them;
//  - `all`: every one of them, and the top-out record's tap with them;
//  - `body` and `bodyOld`: a whole frame of the harness's body in a hang, by the code as it is with every tool on, and by the code
//    as it stood before the tools, out of git, with none;
//  - `control`: a number handed back from a call kept out of the optimizer, which the measure must see.
// The part named first on the command line is the first turned on, after a long warm-up with everything off, as it is in play; the
// others follow it. Prints one line of JSON, bytes a frame each (null where no window was free of a collection).
//
// The numbers come round every 500 frames, sooner than the graphs' window, so no scale changes: a graph's two numbers are written,
// and made, when its scale does, which is not in a frame's cost.
import v8 from 'node:v8';
import { PerformanceObserver } from 'node:perf_hooks';
import { figure } from './climbFigure.ts';
import { ToolBody } from './moveToolsBody.ts';
import { TestBody, ground, makePhysics } from './grappleBody.ts';
import { bodyAt, runUntil, standPiece, tap as press } from './climbCourseBody.ts';
import { climbCourse } from '../../../src/anim/climbCourse.ts';
import { ThirdPersonCamera } from '../../../src/core/camera.ts';
import { LEDGE_HANG } from '../../../src/player/ledge.ts';
import { TOP_OUT_NAMES, TopOutTap } from '../../../src/player/topOutTap.ts';
import { TopOutRecorder } from '../../../src/player/topOutRecord.ts';
import { CHANNELS, PEN } from '../../../src/ui/moveLines.ts';
import { MoveView } from '../../../src/ui/moveView.ts';
import { MoveWords } from '../../../src/ui/moveWords.ts';
import { loadOld } from './oldModules.ts';

// (After the figure's own hook, which gives a name with no extension one.)
const { HudCanvas } = await import('../../../src/ui/hudCanvas.ts');

/** Before the tools. */
const BASE = 'a0811a4';
const first = process.argv[2] ?? 'feet';
let scavenges = 0;
new PerformanceObserver((l) => {
  scavenges += l.getEntries().length;
}).observe({ entryTypes: ['gc'] });
const turn = () => new Promise<void>((r) => setImmediate(r));
const young = () => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;

// ---- the stand-in for the page
const ctx = { lineCap: '', lineJoin: '', globalAlpha: 0.5, strokeStyle: '', fillStyle: '', lineWidth: 0.5, points: 0, setTransform() {}, clearRect() {}, beginPath() {}, moveTo() { ctx.points++; }, lineTo() { ctx.points++; }, closePath() {}, stroke() {}, fill() {}, arc() {}, strokeRect() {} };
ctx.lineWidth = 0;
class El {
  id = '';
  className = '';
  textContent = '';
  hidden = false;
  width = 0;
  height = 0;
  kids: El[] = [];
  style = { left: '', top: '' };
  get children(): El[] {
    return this.kids;
  }
  get firstChild(): El | null {
    return this.kids[0] ?? null;
  }
  appendChild(e: El): El {
    this.kids.push(e);
    return e;
  }
  insertBefore(e: El, b: El | null): El {
    this.kids.splice(b ? this.kids.indexOf(b) : this.kids.length, 0, e);
    return e;
  }
  getContext(): typeof ctx {
    return ctx;
  }
}
const p = await makePhysics();
ground(p, 0);
p.stepOnce();
const b = new TestBody(p);
b.place(0, 0, 0);
const g = globalThis as unknown as Record<string, unknown>;
g.window = { innerWidth: 1920, innerHeight: 1200, addEventListener() {}, removeEventListener() {} };
g.document = { head: new El(), documentElement: new El(), createElement: () => new El() };
g.getComputedStyle = () => ({ getPropertyValue: () => '' });
const ui = new El();
const overlay = new HudCanvas(ui as never);
const view = new MoveView();
view.words = new MoveWords(ui as never);
overlay.begin();

const F = figure();
F.rig.prefer('crouch', /crouched_walking$/);
F.rig.setState('climbUpBraced' as never, 0, null, { rate: 1, fade: 0.15 });
F.rig.update(0.1);
F.group.updateMatrixWorld(true);
const T = new ToolBody(b, F);
// The feet placed for a moment on the floor, so there are legs with rays to read.
for (let i = 0; i < 60; i++) {
  const fi = T.feet.in;
  fi.dt = 1 / 60;
  fi.on = true;
  fi.px = b.pos.x;
  fi.py = b.pos.y;
  fi.pz = b.pos.z;
  fi.heading = 0;
  fi.filter = b.filter;
  T.feet.step(F.rig as never, b.physics.world, null);
  F.group.updateMatrixWorld(true);
}
interface Probe {
  x: number;
  z: number;
  start: number;
  hit: boolean;
  y: number;
}
interface Leg {
  probes: Probe[];
  clip: number;
  planted: number;
  app: Float64Array;
}
const legs = (T.feet as unknown as { legs: Leg[] }).legs;

/** The frames' state: fields, so nothing crosses a call but what the game itself hands. */
class St {
  readonly input = b.input;
  readonly cam = new ThirdPersonCamera(1.6);
  readonly tap = new TopOutTap();
  readonly rec = new TopOutRecorder(TOP_OUT_NAMES);
  readonly pelvis = F.bones[0].matrixWorld.elements;
  readonly joints = ['lAnkle', 'lToe', 'rAnkle', 'rToe', 'lWrist', 'rWrist'].map((n) => (F.rig.boneNamed(n) as { matrixWorld: { elements: number[] } }).matrixWorld.elements);
  readonly frames = { inFrame: true, interval: 7.5, ringInterval: new Float32Array(2400).fill(7), head: 0, filled: 2400, cap: 2400 };
  at = 0;
  n = 0;
  v = 0.5;
}
const st = new St();
const base = st.joints.map((e) => [e[12], e[13], e[14]]);
const L = b.ledge;
const M = L.move;

/** One frame written into the body, the ledges, the limbs, the feet, the camera and the figure, every number moving. */
function frameMoves(): void {
  const s = st;
  const i = s.at;
  s.at = i + 1 === 500 ? 0 : i + 1;
  s.n++;
  const w = (i + 0.5) / 500;
  const wave = w < 0.5 ? w : 1 - w;
  const hang = i >= 60 && i < 160;
  const climb = i >= 160 && i < 320;
  L.phase = hang ? 1 : climb ? 2 : 0;
  M.kind = climb ? 'climb' : 'grab';
  M.time = climb ? (i - 160) / 144 : 0.5;
  L.offX = climb ? wave : 0;
  L.offY = climb ? -wave * 1.5 : 0;
  L.offZ = climb ? wave * 0.25 : 0;
  b.pos.x = wave * 2;
  b.pos.y = wave * 3;
  b.pos.z = -wave;
  b.vel.y = w;
  T.heading = w;
  T.grounded = !hang && !climb;
  T.camLastX = wave * 2.5;
  T.camFollow.on = i >= 60 && i < 400;
  T.camFollow.x = wave * 2.25;
  T.camFollow.y = wave * 1.25;
  T.camStepped = T.frameNo;
  T.feet.weight = i >= 340 ? 1 : wave + 0.1;
  for (let side = 0; side < 2; side++) {
    const leg = legs[side];
    leg.clip = w;
    leg.planted = 1 - w;
    leg.app[0] = wave * 0.2;
    for (let k = 0; k < leg.probes.length; k++) {
      const q = leg.probes[k];
      q.x = wave * 2 + side * 0.2;
      q.z = -wave + k * 0.02;
      q.start = wave * 3 + 0.5;
      q.y = wave * 3;
      q.hit = k > 2 || (i & 64) !== 0;
    }
  }
  const lp = F.lp;
  for (let k = 0; k < 6; k++) lp.hand[k] = wave * 3 + k * 0.1;
  lp.handW[0] = hang || climb ? w : 0;
  lp.handW[1] = hang ? 1 - w : 0;
  lp.wallW = w;
  const S = F.spheres;
  for (let k = 0; k < 16; k++) {
    S.on[k] = 1;
    S.cx[k] = wave + k * 0.1;
    S.cy[k] = wave * 2;
    S.cz[k] = -wave;
    S.r[k] = 0.1 + w * 0.1;
    S.after[k] = k === 3 ? w : 0;
  }
  S.push.x = w * 0.1;
  s.pelvis[12] = wave * 2;
  s.pelvis[13] = wave * 3 + 0.9;
  s.pelvis[14] = -wave;
  for (let k = 0; k < 6; k++) {
    const e = s.joints[k];
    e[12] = base[k][0] + wave * 2;
    e[13] = base[k][1] + wave * 3;
    e[14] = base[k][2] - wave;
  }
  const c = s.cam;
  c.camera.position.x = wave * 2 + 0.7;
  c.camera.matrixWorldInverse.elements[12] = -wave * 2 - 0.7;
  c.camera.matrixWorldInverse.elements[13] = -wave * 3 - 1.5;
  c.camera.matrixWorldInverse.elements[14] = -4 - wave;
  c.focus.x = wave * 2;
  c.focus.y = wave * 3 + 1.5;
  c.focus.z = -wave;
  s.frames.interval = 7 + wave;
  s.frames.head = s.at;
}
/** The loop's own lines round the tools, as main.ts has them (their text is pinned by moveLines.test.ts and topOutRecord.test.ts). */
function frameTools(): void {
  const s = st;
  const dt = 1 / 144;
  if (s.rec.on) {
    s.tap.dt = dt;
    s.tap.rawDt = dt;
    s.tap.speed = 1;
    s.rec.now = s.n;
    s.tap.frame(s.rec, T, s.cam, s.input);
  }
  if (view.on) {
    view.dt = dt;
    view.frame(T, s.cam);
  }
  if (view.on) view.draw(overlay, s.cam.camera, s.frames);
}
function frameAll(): void {
  frameMoves();
  frameTools();
}
/** The control: a number handed back from a call the optimizer is kept out of, which must show as made. */
function handedBack(x: number): number {
  return x * 1.5 + 0.25;
}
function frameControl(): void {
  frameAll();
  st.v = handedBack(st.v * 0.5 + st.n);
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
const run = looped('all', frameAll);
const WINDOW = 25000;
said.off = await measure(run, 200000, WINDOW);
said.none = view.graphs.bytes === 0 && !st.rec.ready && ctx.points === 0;
// (The width as he may have set it: a number no constant.)
PEN[0] = 2.5;
const parts: Record<string, () => void> = {
  feet: () => view.setChannel('feet', true),
  climb: () => view.setChannel('climb', true),
  camera: () => view.setChannel('camera', true),
  graphs: () => {
    ['hip height', 'foot slip', 'knee angle', 'frame time'].forEach((n, i) => view.graphs.show(i, n));
    view.setGraphs(true);
  },
};
const off = () => {
  for (const c of CHANNELS) view.setChannel(c, false);
  view.setGraphs(false);
};
const order = Object.keys(parts);
while (order[0] !== first) order.push(order.shift()!);
for (const k of order) {
  parts[k]();
  ctx.points = 0;
  said[k] = await measure(run, 20000, WINDOW);
  said[`${k}Drew`] = ctx.points;
  off();
}
for (const k of order) parts[k]();
st.rec.set(true);
// (A longer window: the record keeps a climb every 500 frames, an event with a small list of its own.)
said.all = await measure(run, 20000, 42000);
said.dropped = view.lines.droppedMost;
said.control = await measure(looped('control', frameControl), 20000, WINDOW);

// (The page is there: the harness's own stand-ins for it go in where there is none.)
delete g.window;
delete g.document;
// The harness's body in a hang, frame by frame: today's code with every tool on, and the code before the tools with none.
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
const bodyFrame = (h: TestBody, tools: boolean): Frame => {
  if (!tools)
    return () => {
      h.stamina.value = 100;
      h.frame(1 / 60);
    };
  return () => {
    h.stamina.value = 100;
    h.frame(1 / 60);
    frameTools();
  };
};
for (const which of process.argv[3] === 'old' ? ['bodyOld', 'body'] : ['body', 'bodyOld']) {
  const c = which === 'body' ? { bodyAt, standPiece, tap: press, runUntil } : await loadOld<Course>(OLD, 'tools/swg/tests/climbCourseBody.ts', BASE);
  said[which] = c ? await measure(looped(which, bodyFrame(await hanging(c), which === 'body')), 6000, 1500) : null;
}
console.log(JSON.stringify(said));
