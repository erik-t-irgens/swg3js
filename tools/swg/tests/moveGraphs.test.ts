// The movement tools' graphs (src/ui/moveGraphs.ts), over the game's own look at a frame (src/player/moveSight.ts):
//  1. a jump of a single frame is drawn, whole, at every length of the window, every width and every frame rate, up and down;
//  2. the trace is what each column of pixels holds, checked against the frames themselves by another way, with the ring filled,
//     wrapped and read at any place in it; it moves by whole columns as play goes on; held, it stands;
//  3. the foot's slip and the hips' height against the measure the walk's own test uses (tools/swg/tests/locoSlip.test.ts), on
//     the human male walking and jogging at 30, 60, 144 and 240 frames a second, his feet locked and made to slip;
//  4. the frame's time, off the frame report's own ring, frame for frame, in a frame and after it, across a hold;
//  5. the scale: out at once, in when a finer one has fitted for a second; its words; a place far out in a world to the millimetre;
//  6. four at once, where they stand, and the ring let go of when they are turned off.
//
// Run: node tools/swg/tests/moveGraphs.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { REPO } from './oldModules.ts';
import { FIGURE_CLIPS, HAVE_BODY, figure } from './climbFigure.ts';

const { COL } = await import('../../../src/core/palette.ts');
const { FRAMES, FRAME_TIME, GRAPHS, GRAPH_LEFT, GRAPH_MOST, GRAPH_NAMES, GRAPH_TUNE, GRAPH_WORDS, MoveGraphs, SLOTS } = await import('../../../src/ui/moveGraphs.ts');
const { MoveSight } = await import('../../../src/player/moveSight.ts');
const { MoveWords } = await import('../../../src/ui/moveWords.ts');
const { CAMERA_READ } = await import('../../../src/core/camera.ts');
const { PLAYER_READ } = await import('../../../src/player/topOutTap.ts');
const { FEET_READ } = await import('../../../src/player/footIk.ts');
const { PERF, perf } = await import('../../../src/core/perf.ts');
const { CLIP_HEADING, locoPick } = await import('../../../src/anim/locoTable.ts');
const { decodeMxa, readPackIndex } = await import('../../../src/anim/mxaFile.ts');
// @ts-expect-error the importer's own measure, plain JavaScript
const { analyzeClip } = await import('../../anim/analyze.mjs');
type Graphs = InstanceType<typeof MoveGraphs>;

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string) => console.log(`note ${what}`);
const NO_FRAMES = { inFrame: true, interval: 0, ringInterval: new Float32Array(8), head: 0, filled: 0, cap: 8 };
const DIST = CAMERA_READ.indexOf('cam.distance');
const SCREEN = 1200;

/** One graph of one number fed by hand (the camera's distance), and what it draws. */
interface Trace {
  pts: number[];
  colour: number;
}
class Bench {
  readonly G: Graphs = new MoveGraphs();
  readonly s = new MoveSight();
  constructor(name = 'camera distance') {
    this.G.set(true);
    for (let i = 0; i < SLOTS; i++) this.G.show(i, i === 0 ? name : 'nothing');
  }
  keep(v: number, dt: number): void {
    this.s.cam[DIST] = v;
    this.G.dt = dt;
    this.G.keep(this.s);
  }
  draw(frames: Parameters<Graphs['draw']>[2] = NO_FRAMES): { traces: Trace[]; plates: number } {
    const traces: Trace[] = [];
    let plates = 0;
    this.G.draw({ poly: (p, n, _w, colour, _a, close, fill) => void (fill ? plates++ : traces.push({ pts: Array.from({ length: n * 2 }, (_, i) => p[i]), colour }), assert.equal(close, !!fill)) }, SCREEN, frames);
    return { traces, plates };
  }
  /** A drawn point's value, off the graph's own scale. */
  value(slot: number, y: number): number {
    return this.G.top[slot] - ((y - this.G.y[slot]) / GRAPH_TUNE.height) * (this.G.top[slot] - this.G.bottom[slot]);
  }
}
const most = (t: Trace[], b: Bench) => Math.max(...t.flatMap((x) => x.pts.filter((_, i) => i % 2 === 1).map((y) => b.value(0, y))));
const least = (t: Trace[], b: Bench) => Math.min(...t.flatMap((x) => x.pts.filter((_, i) => i % 2 === 1).map((y) => b.value(0, y))));
const SHIPPED = { ...GRAPH_TUNE };

// ---- 1. a jump of one frame --------------------------------------------------------------------------------------------------------
{
  let shown = 0;
  let asked = 0;
  for (const width of [GRAPH_TUNE.width, 160, GRAPH_MOST.width]) {
    GRAPH_TUNE.width = width;
    for (let seconds = 1; seconds <= GRAPH_MOST.seconds; seconds += 0.5) {
      GRAPH_TUNE.seconds = seconds;
      for (const fps of [30, 60, 144, 240]) {
        for (const back of [1, 7, Math.floor(seconds * fps * 0.6)]) {
          const b = new Bench();
          const n = Math.floor(seconds * fps) + 20;
          for (let i = 0; i < n; i++) b.keep(i === n - 1 - back ? 3.07 : i === n - 2 - back && back === 7 ? 2.95 : 3 + (i % 2) * 0.001, 1 / fps);
          const { traces } = b.draw();
          asked++;
          if (traces.length === 1 && Math.abs(most(traces, b) - 3.07) < 1e-9 && Math.abs(least(traces, b) - (back === 7 ? 2.95 : 3)) < 1e-9) shown++;
        }
      }
    }
  }
  Object.assign(GRAPH_TUNE, SHIPPED);
  ok(shown === asked && asked > 600, `a jump of one frame, up and down, is drawn to its whole height at every length of the window from 1 to ${GRAPH_MOST.seconds} s, at 160, 320 and ${GRAPH_MOST.width} px across, at 30, 60, 144 and 240 frames a second (${asked} windows)`);
}

// ---- 2. the columns, the ring, the scroll, a hold ----------------------------------------------------------------------------------
{
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const b = new Bench();
  const t: number[] = [];
  const v: number[] = [];
  let clock = 0;
  let compared = 0;
  let wrong = 0;
  let columnsMost = 0;
  /** What each column holds, worked out from the frames themselves: its frames by the clock, its least and its most. */
  const check = () => {
    const { traces } = b.draw();
    const wide = GRAPH_TUNE.seconds / GRAPH_TUNE.width;
    const last = Math.floor(t.at(-1)! / wide);
    const kept = Math.min(FRAMES, t.length);
    const want = new Map<number, [number, number]>();
    for (let i = t.length - kept; i < t.length; i++) {
      const c = Math.floor(t[i] / wide) - last + GRAPH_TUNE.width - 1;
      if (c < 0 || Number.isNaN(v[i])) continue;
      const w = want.get(c);
      want.set(c, w ? [Math.min(w[0], v[i]), Math.max(w[1], v[i])] : [v[i], v[i]]);
    }
    const got = new Map<number, [number, number]>();
    for (const x of traces) for (let i = 0; i < x.pts.length; i += 2) {
      const c = x.pts[i] - GRAPH_LEFT - 0.5;
      const y = b.value(0, x.pts[i + 1]);
      const w = got.get(c);
      got.set(c, w ? [Math.min(w[0], y), Math.max(w[1], y)] : [y, y]);
    }
    columnsMost = Math.max(columnsMost, want.size);
    for (const [c, [lo, hi]] of want) {
      compared++;
      const g = got.get(c);
      if (!g || Math.abs(g[0] - lo) > 1e-9 || Math.abs(g[1] - hi) > 1e-9) wrong++;
    }
    // (A frame by itself between two of none is drawn a pixel long, into a column that has none of its own.)
    for (const c of got.keys()) if (!want.has(c) && !want.has(c - 1)) wrong++;
  };
  for (let i = 0; i < 6100; i++) {
    const dt = 1 / (i < 3000 ? 240 : 37);
    clock += dt;
    const x = i % 97 < 6 ? Number.NaN : 3 + Math.sin(i * 0.013) + rnd() * 0.3;
    t.push(clock);
    v.push(x);
    b.keep(x, dt);
    if (i % 173 === 0 || i === FRAMES - 1 || i === FRAMES || i === FRAMES + 1) {
      for (const seconds of [1, 4, 10]) {
        GRAPH_TUNE.seconds = seconds;
        check();
      }
    }
  }
  ok(wrong === 0 && compared > 20000 && columnsMost === GRAPH_TUNE.width - 0 && t.length > FRAMES * 2.5, `each column draws the least and the most of its own frames, against the frames themselves (${compared} columns), the ring wrapped twice over and read at any place in it`);
  GRAPH_TUNE.seconds = 4;
  // As play goes on the trace moves by whole columns, and no column but the one now being filled is drawn otherwise.
  const c = new Bench();
  for (let i = 0; i < 800; i++) c.keep(3 + Math.sin(i * 0.05), 1 / 144);
  c.keep(5, 1 / 144);
  c.keep(1, 1 / 144);
  let before = c.draw().traces[0].pts;
  let steps = 0;
  let same = true;
  for (let i = 0; i < 60; i++) {
    c.keep(3 + Math.sin(i * 0.05), 1 / 144);
    const now = c.draw().traces[0].pts;
    const at = (p: number[]) => {
      const m = new Map<number, string>();
      for (let k = 0; k < p.length; k += 2) m.set(p[k], `${m.get(p[k]) ?? ''} ${p[k + 1]}`);
      return m;
    };
    const [a, d] = [at(before), at(now)];
    const cols = [...a.keys()];
    const shift = [0, 1].find((s) => cols.slice(1, -1).every((x) => x - s < GRAPH_LEFT + 0.5 || d.get(x - s) === a.get(x)));
    if (shift === undefined) same = false;
    else steps += shift;
    before = now;
  }
  ok(same && steps >= 32 && steps <= 34, `as play goes on the trace moves over by whole columns and is not drawn otherwise: 60 frames at 144 a second are ${steps} columns of 4 s in 320`);
  const held = c.draw().traces[0].pts.join();
  for (let i = 0; i < 100; i++) assert.equal(c.draw().traces[0].pts.join(), held);
  ok(c.G.filled === 862, 'with play held nothing is kept, and a hundred drawings more are the same drawing');
  const lone = new Bench();
  for (const x of [Number.NaN, 3, Number.NaN]) lone.keep(x, 1 / 20);
  ok(lone.draw().traces.length === 1 && lone.draw().traces[0].pts.length === 4, 'one frame with a number between two with none is still a mark');
  const none = new Bench();
  ok(none.draw().traces.length === 0 && none.draw().plates === 1, 'with nothing kept yet there is the plate and no line');
}

// ---- 3. the slip and the hips, by the walk's own measure ----------------------------------------------------------------------------
if (!HAVE_BODY) note('no converted human male here: the slip of his feet is not measured');
else {
  const packDir = join(REPO, 'public', 'anims', 'mixamo');
  const index = readPackIndex(JSON.parse(readFileSync(join(packDir, 'index.json'), 'utf8')));
  if (typeof index === 'string') throw new Error(index);
  for (const cls of [1, 2]) {
    const id = locoPick(0, cls)!.id;
    const row = index.clips.find((c) => c.id === id)!;
    const clip = (FIGURE_CLIPS as THREE.AnimationClip[]).find((c) => c.name === `mx_${id}`)!;
    const T = clip.duration;
    const key = T / (row.frames - 1);
    const a = analyzeClip(decodeMxa(readFileSync(join(packDir, row.file))), index.bones) as { middle: Record<'L' | 'R', [number, number, number][]> };
    const h = ((CLIP_HEADING[id] ?? row.heading) * Math.PI) / 180;
    const F = figure();
    const mixer = new THREE.AnimationMixer(F.root);
    mixer.clipAction(clip).play();
    const points = ['lAnkle', 'lToe', 'rAnkle', 'rToe'].map((n) => F.bones.find((b) => b.name === n)!);
    const v = new THREE.Vector3();
    const pose = (t: number) => mixer.setTime(Math.min(((t % T) + T) % T, T * (1 - 1e-9)));
    /** The walk's own measure (`locoSlip.test.ts`): how fast the middle of the ankle and the toe goes along the clip's way over the settled middles, metres a second of the clip. */
    F.group.position.set(0, 0, 0);
    const at = (t: number): number[] => {
      mixer.setTime(Math.min(Math.max(0, t), T * (1 - 1e-9)));
      F.group.updateMatrixWorld(true);
      return points.flatMap((b) => b.getWorldPosition(v).toArray());
    };
    const along = (side: 'L' | 'R'): number => {
      const o = side === 'L' ? 0 : 6;
      let d = 0;
      let time = 0;
      for (const [f, from, to] of a.middle[side]) {
        const [p0, p1] = [at((f + from) * key), at((f + to) * key)];
        d += ((p1[o] - p0[o] + p1[o + 3] - p0[o + 3]) / 2) * Math.sin(h) + ((p1[o + 2] - p0[o + 2] + p1[o + 5] - p0[o + 5]) / 2) * Math.cos(h);
        time += (to - from) * key;
      }
      return d / time;
    };
    const speeds = { L: along('L'), R: along('R') };
    /** The settled middles, each a part of the span between two keys, joined where they meet. */
    const joined = { L: [] as [number, number][], R: [] as [number, number][] };
    for (const side of ['L', 'R'] as const) for (const [f, from, to] of a.middle[side]) {
      const last = joined[side].at(-1);
      if (last && Math.abs(last[1] - (f + from) * key) < 1e-9) last[1] = (f + to) * key;
      else joined[side].push([(f + from) * key, (f + to) * key]);
    }
    const settled = (side: 'L' | 'R', t0: number, t1: number) => joined[side].some(([from, to]) => t0 >= from - 1e-9 && t1 <= to + 1e-9);
    const locked = -(speeds.L + speeds.R) / 2;
    for (const [how, off] of [['locked', 1], ['a quarter too fast', 1.25]] as const) {
      const ground = locked;
      const rate = off;
      const said: string[] = [];
      let hipsOff = 0;
      let slipOff = 0;
      let frames = 0;
      for (const fps of [30, 60, 144, 240]) {
        const G = new MoveGraphs();
        G.set(true);
        const s = new MoveSight();
        const feet = new Float64Array(FEET_READ.length);
        feet[FEET_READ.indexOf('feet.weight')] = 1;
        const down = [0, 0];
        const body = {
          readInto: (o: Float64Array) => {
            o.fill(0);
            o[PLAYER_READ.indexOf('body.x')] = F.group.position.x;
            o[PLAYER_READ.indexOf('body.y')] = F.group.position.y;
            o[PLAYER_READ.indexOf('body.z')] = F.group.position.z;
          },
          ledge: { readInto: (o: Float64Array) => o.fill(0) },
          feet: {
            readInto: (o: Float64Array) => {
              feet[FEET_READ.indexOf('lFoot.clip')] = down[0];
              feet[FEET_READ.indexOf('rFoot.clip')] = down[1];
              o.set(feet);
            },
            solesInto: (o: Float64Array) => o.fill(Number.NaN),
          },
          limbs: { readInto: (o: Float64Array) => o.fill(0) },
          wall: { holding: false, holds: { at: new Float64Array(12), on: new Uint8Array(4) } },
          spheres: { cx: new Float64Array(16), cy: new Float64Array(16), cz: new Float64Array(16), r: new Float64Array(16), on: new Uint8Array(16), after: new Float64Array(16), push: { x: 0, y: 0, z: 0 } },
          rig: { mixer, boneNamed: (n: string) => F.bones.find((b) => b.name === n) ?? null } as never,
          aboard: null,
        };
        const sum = [0, 0];
        const n = [0, 0];
        const V = (G as unknown as { v: Float64Array; head: number }).v;
        let t = 0;
        let was: number[] | null = null;
        const N = Math.ceil((T / rate) * fps * 6);
        for (let i = 0; i < N; i++) {
          const t0 = t % T;
          t += rate / fps;
          pose(t);
          // (The body on a floor of its own height, going the clip's way at the ground's speed.)
          F.group.position.x += (Math.sin(h) * ground) / fps;
          F.group.position.z += (Math.cos(h) * ground) / fps;
          F.group.position.y = 12.5;
          F.group.updateMatrixWorld(true);
          const t1 = t % T;
          down[0] = i > 0 && t1 > t0 && settled('L', t0, t1) ? 1 : 0;
          down[1] = i > 0 && t1 > t0 && settled('R', t0, t1) ? 1 : 0;
          const p = points.flatMap((b) => b.getWorldPosition(v).toArray());
          const row = (G as unknown as { head: number }).head * 14;
          s.read(body, { readInto: () => {} });
          G.dt = 1 / fps;
          G.keep(s);
          frames++;
          hipsOff = Math.max(hipsOff, Math.abs(V[row] - (F.bones[0].getWorldPosition(v).y - 12.5) * 100));
          for (let side = 0; side < 2; side++) {
            const got = V[row + 1 + side];
            if (!down[side]) {
              assert.ok(Number.isNaN(got));
              continue;
            }
            const o = side * 6;
            const x = (p[o] + p[o + 3] - was![o] - was![o + 3]) / 2;
            const z = (p[o + 2] + p[o + 5] - was![o + 2] - was![o + 5]) / 2;
            slipOff = Math.max(slipOff, Math.abs(got - Math.hypot(x, z) * fps));
            // Along the way, with its sign, as the walk's test has it.
            sum[side] += (x * Math.sin(h) + z * Math.cos(h)) * fps;
            n[side]++;
          }
          was = p;
        }
        const want = [ground + rate * speeds.L, ground + rate * speeds.R];
        for (let side = 0; side < 2; side++) {
          assert.ok(n[side] > 0, `${id} at ${fps}: a foot's settled middle has frames`);
          const got = sum[side] / n[side];
          assert.ok(Math.abs(got - want[side]) < ground * 0.06, `${id} at ${fps}: ${got} against ${want[side]}`);
          if (fps === 240) said.push(`${side ? 'right' : 'left'} ${got.toFixed(3)} m/s against ${want[side].toFixed(3)}`);
        }
      }
      ok(slipOff < 1e-9 && hipsOff < 1e-9, `${id}, ${how}, at 30, 60, 144 and 240 frames a second: every frame's slip is how fast the middle of the ankle and the toe went over the floor, none while the foot is up, and the hips' height is the pelvis over the floor (${frames} frames)`);
      ok(true, `and over the settled middles it is the walk's own test's slip, within 6% of the body's speed at every rate (${said.join(', ')})`);
    }
  }
}

// ---- 4. the frame's time ------------------------------------------------------------------------------------------------------------
{
  const b = new Bench('frame time');
  ok(b.G.wantsFrames && !new MoveGraphs().wantsFrames, "the frame report's ring is asked to be longer only while its graph shows");
  PERF.keep = FRAMES;
  let now = 1000;
  const times: number[] = [];
  const play = (ms: number, played = true): string => {
    now += ms;
    perf.frameStart(now);
    let drawn = '';
    if (played) {
      times.push(times.length ? ms : 0);
      b.keep(0, Math.min(0.05, ms / 1000));
      drawn = JSON.stringify(b.draw(PERF).traces);
    }
    perf.frameEnd(now + 3, 0, played);
    return drawn;
  };
  for (let i = 0; i < 500; i++) play(i === 480 ? 41 : 7 + (i % 3) * 0.1);
  ok(PERF.cap === FRAMES && PERF.filled === 500, 'and the ring is that long from the next frame');
  let t = b.draw(PERF).traces;
  ok(Math.abs(most(t, b) - 41) < 1e-6 && b.G.bottom[0] === 0, `a frame of 41 ms among sevens stands in it, over nought (its scale to ${b.G.top[0]} ms)`);
  // The same picture in the frame and after it: the running frame's own time is not in the ring until it ends.
  now += 9;
  perf.frameStart(now);
  b.keep(0, 0.009);
  const inFrame = JSON.stringify(b.draw(PERF).traces);
  perf.frameEnd(now + 2, 0, true);
  ok(JSON.stringify(b.draw(PERF).traces) === inFrame, 'drawn again after its frame has ended (play held, a dial moved) it is the same line');
  const last = (x: Trace[]) => b.value(0, x.at(-1)!.pts.at(-1)!);
  ok(Math.abs(last(JSON.parse(inFrame) as Trace[]) - 9) < 1e-6, "its last column ends at the last frame's own time");
  // A panel up: frames not played are in neither; a hold: the next frame is measured from it.
  for (let i = 0; i < 40; i++) play(16, false);
  play(7.5);
  t = b.draw(PERF).traces;
  ok(Math.abs(last(t) - 7.5) < 1e-6 && b.G.filled === 502, 'frames that were not played are in neither');
  for (let i = 0; i < 40; i++) perf.heldFrame((now += 7));
  play(8);
  ok(Math.abs(last(b.draw(PERF).traces) - 8) < 1e-6, 'and a hold is not one long frame');
  PERF.keep = 0;
  play(7);
  ok(PERF.cap === 120, 'the graph gone, the ring is as long as the report asks');
}

// ---- 5. the scale --------------------------------------------------------------------------------------------------------------------
{
  const b = new Bench();
  for (let i = 0; i < 1000; i++) b.keep(3 + 0.02 * Math.sin(i * 0.1), 1 / 144);
  b.draw();
  ok(b.G.top[0] - b.G.bottom[0] > GRAPHS[3].least - 1e-9 && b.G.top[0] >= 3.02 && b.G.bottom[0] <= 2.98, `a number that hardly moves is not blown up (${b.G.bottom[0].toFixed(2)} to ${b.G.top[0].toFixed(2)} m)`);
  const v0 = b.G.version;
  for (let i = 0; i < 500; i++) {
    b.keep(3 + 0.02 * Math.sin(i * 0.1), 1 / 144);
    b.draw();
  }
  ok(b.G.version === v0, 'and its scale stands still, so its words are not written');
  b.keep(6, 1 / 144);
  b.draw();
  const wide = b.G.top[0];
  ok(wide >= 6 && b.G.version > v0, 'a number out of it widens it in the same frame');
  let frames = 0;
  while (b.G.top[0] === wide && frames < 2000) {
    b.keep(3, 1 / 144);
    b.draw();
    frames++;
  }
  ok(frames / 144 > 4.9 && frames / 144 < 5.2, `and it narrows a second after the jump has left the window (${(frames / 144).toFixed(2)} s for a window of 4)`);
  for (const [lo, hi] of [[0.001, 0.0013], [-3, 900], [16384.2, 16384.9], [7, 7]]) {
    const c = new Bench();
    c.keep(lo, 0.01);
    c.keep(hi, 0.01);
    c.draw();
    const steps = (c.G.top[0] - c.G.bottom[0]) / c.G.step[0];
    assert.ok(c.G.bottom[0] <= lo && c.G.top[0] >= hi && steps <= 6.001 && Math.abs(steps - Math.round(steps)) < 1e-6, `${lo} to ${hi}: ${c.G.bottom[0]} to ${c.G.top[0]} by ${c.G.step[0]}`);
  }
  ok(true, 'every scale is a few whole steps of 1, 2 or 5 round what it shows');
  // Far out in a world.
  const far = new Bench('drawn height');
  const Y = PLAYER_READ.indexOf('figure.y');
  far.s.body[Y] = 16384.5;
  for (let i = 0; i < 100; i++) far.keep(0, 1 / 60);
  far.s.body[Y] = 16384.501;
  far.keep(0, 1 / 60);
  far.s.body[Y] = 16384.5;
  far.keep(0, 1 / 60);
  const t = far.draw().traces;
  ok(Math.abs(most(t, far) - 16384.501) < 1e-6 && Math.abs(least(t, far) - 16384.5) < 1e-6, 'a millimetre at sixteen kilometres is a millimetre');
}

// ---- 6. four at once, their words, and off -----------------------------------------------------------------------------------------
class El {
  className = '';
  id = '';
  kids: El[] = [];
  textContent = '';
  hidden = false;
  style: Record<string, string> = {};
  get children(): El[] {
    return this.kids;
  }
  appendChild(e: El): El {
    this.kids.push(e);
    return e;
  }
  insertBefore(e: El): El {
    this.kids.push(e);
    return e;
  }
}
{
  const G = new MoveGraphs();
  ok([...G.slots].map((i) => GRAPH_NAMES[i]).join() === 'hip height,foot slip,camera distance,nothing' && G.bytes === 0 && !G.on, 'it starts off with the hips, the feet\'s slip and the camera picked, and nothing made');
  G.set(true);
  ok(G.bytes < 1e6, `turned on it takes ${(G.bytes / 1e6).toFixed(2)} MB`);
  G.show(3, 'knee angle');
  const s = new MoveSight();
  const P = [0, 0.95, 0];
  s.joints.set([...P, -0.1, 0.9, 0, -0.1, 0.5, 0.1, -0.1, 0.1, 0, -0.1, 0.02, 0.1, 0.1, 0.9, 0, 0.1, 0.5, 0, 0.1, 0.1, 0, 0.1, 0.02, 0.1]);
  s.here.set(s.joints);
  s.measure();
  s.feet[FEET_READ.indexOf('feet.weight')] = 1;
  s.feet[FEET_READ.indexOf('lFoot.clip')] = 1;
  G.dt = 1 / 60;
  for (let i = 0; i < 60; i++) {
    s.cam[DIST] = 3;
    G.keep(s);
  }
  const lines: { colour: number; pts: number[] }[] = [];
  let plates = 0;
  const o = { poly: (p: ArrayLike<number>, n: number, _w: number, colour: number, _a: number, _c?: boolean, fill?: boolean) => void (fill ? plates++ : lines.push({ colour, pts: Array.from({ length: n * 2 }, (_, i) => p[i]) })) };
  G.draw(o, SCREEN, NO_FRAMES);
  ok(plates === 4 && lines.length === 5 && lines.map((l) => l.colour).join() === [COL.ink, COL.accent, COL.ink, COL.accent, COL.hot].join(), "four plates; a pair's left and right in their two colours, no line for a foot in the air, the rest in one");
  const ys = [...G.y];
  ok(ys.every((y, i) => i === 0 || y - ys[i - 1] === GRAPH_TUNE.height + GRAPH_WORDS) && ys[3] + GRAPH_TUNE.height < SCREEN - 100, `stacked in their order from the top down, clear of the bottom's message line (${ys.join(', ')} of ${SCREEN})`);
  const [bent, straight] = [(Math.sqrt(0.8 ** 2) / (2 * Math.hypot(0.4, 0.1))) * 100, 100];
  const val = (slot: number, y: number) => G.top[slot] - ((y - G.y[slot]) / GRAPH_TUNE.height) * (G.top[slot] - G.bottom[slot]);
  // (Its thigh goes a tenth of a metre forward in four tenths down, and its shin as far back.)
  const knee = 180 - (2 * Math.atan(0.1 / 0.4) * 180) / Math.PI;
  ok(Math.abs(val(3, lines[3].pts[1]) - knee) < 1e-5 && Math.abs(val(3, lines[4].pts[1]) - 180) < 1e-5, `the bent knee is at ${knee.toFixed(1)} degrees and the straight one at 180`);
  G.show(3, 'capsule to hips');
  lines.length = 0;
  G.draw(o, SCREEN, NO_FRAMES);
  ok(Math.abs(val(3, lines[3].pts[1]) - 95) < 1e-6, 'the hips are 95 cm from a capsule whose middle is at the feet');
  G.show(3, 'leg stretch');
  lines.length = 0;
  G.draw(o, SCREEN, NO_FRAMES);
  ok(Math.abs(val(3, lines[3].pts[1]) - bent) < 1e-6 && Math.abs(val(3, lines[4].pts[1]) - straight) < 1e-6, `the bent leg is ${bent.toFixed(1)}% of its length and the straight one 100%`);

  const head = new El();
  (globalThis as unknown as { document: unknown }).document = { head, createElement: () => new El() };
  const ui = new El();
  const words = new MoveWords(ui as never);
  const L = { wordAt: new Int32Array(8).fill(-1), wordX: new Int32Array(8), wordY: new Int32Array(8) } as never;
  words.make();
  words.show(L, G);
  const root = ui.kids[0];
  const texts = () => root.kids.filter((e) => !e.hidden).map((e) => (e.kids.length ? e.kids[0].textContent + (e.kids[1].hidden ? '' : e.kids[1].kids.map((k) => k.textContent).join('')) : e.textContent));
  ok(texts().join(' | ').startsWith('hip height, cm | ') && texts().includes('foot slip, m/s left right') && texts().slice(4, 6).join() === '0.4,0.0' && texts().length === 12, `each has its name and the two ends of its scale (${texts().join(' | ')})`);
  const w = words.writes;
  for (let i = 0; i < 200; i++) {
    G.keep(s);
    G.draw(o, SCREEN, NO_FRAMES);
    words.show(L, G);
  }
  ok(words.writes === w, 'and two hundred frames more write nothing on the page');
  G.show(0, 'nothing');
  G.draw(o, SCREEN, NO_FRAMES);
  words.show(L, G);
  ok(texts().length === 9 && G.y[1] === ys[1], 'one taken away takes its words with it, and the others stand where they stood');
  G.set(false);
  words.show(L, G);
  ok(texts().length === 0 && G.filled === 0, 'turned off, they are gone, and what was kept is let go of');
  G.set(true);
  G.draw(o, SCREEN, NO_FRAMES);
  ok(G.filled === 0 && FRAME_TIME === GRAPHS.length - 1, 'and turned on again they begin with nothing');
}
console.log(`moveGraphs: ${checks} checks passed`);
