// Movement wave 0, part 0b1: what Jedi Academy's step makes a frame, measured with no collection between. The step as it
// stands, the step as it stood before the mend (59f8acc, out of git), and today's step with its two lengths put back to
// the builtin `Math.hypot` (a mutation of today's text, so the builtin's share is told apart from the report's), each in
// the air and on the ground under a diagonal stick's analog command; and the step handed the player's Force pool as the
// player handed it before (the record and the closure its update made every frame, built from the player's own text as it
// stood) or as it hands it now (one record kept, its value written each frame); and a landing every other frame, today's
// step against today's with the report's landing put back to null for none (the field that boxed a number a landing). Run
// twelve times over by `jumpAlloc.test.ts`, each in a fresh process; prints one line of JSON.
//
// The frames are functions of their own reading kept fields, called from a loop kept out of the optimizer, and every number
// the step is handed is a constant or a field it reads itself, so nothing of the measure's own is boxed into the count.
import v8 from 'node:v8';
import { PerformanceObserver } from 'node:perf_hooks';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { JkaMovement, type MoveCommand } from '../../../src/player/jkaMove.ts';
import { loadOld, loadTexts, oldTexts } from './oldModules.ts';

const BEFORE = '59f8acc';
let scavenges = 0;
new PerformanceObserver((l) => {
  scavenges += l.getEntries().length;
}).observe({ entryTypes: ['gc'] });
const turn = () => new Promise<void>((r) => setImmediate(r));
const young = () => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;

type Jka = typeof JkaMovement;
type Step = InstanceType<Jka>;
const old = await loadOld<{ JkaMovement: Jka }>(['src/player/jkaMove.ts'], 'src/player/jkaMove.ts', BEFORE);
if (!old) throw new Error(`git cannot hand over the step at ${BEFORE}`);

// Today's step with the builtin put back in both its places (each block found exactly once, or the mutation is of nothing).
const todayText = readFileSync(new URL('../../../src/player/jkaMove.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
function swap(text: string, from: string, to: string): string {
  const n = text.split(from).length - 1;
  if (n !== 1) throw new Error(`a length written out is found ${n} times, not once: the mutation is of nothing`);
  return text.replace(from, to);
}
const cmdLength = [
  '    let scale = 0;',
  '    if (max > 0) {',
  '      const f = Math.abs(cmd.fmove) / max;',
  '      const s = Math.abs(cmd.smove) / max;',
  '      scale = (speed * max) / (Math.sqrt(f * f + s * s) * max);',
  '    }',
].join('\n');
const speedLength = [
  '      const ax = Math.abs(vx);',
  '      const az = Math.abs(vz);',
  '      const top = ax > az ? ax : az;',
  '      let s = 0;',
  '      if (top > 0) {',
  '        const nx = ax / top;',
  '        const nz = az / top;',
  '        s = Math.sqrt(nx * nx + nz * nz) * top;',
  '      }',
].join('\n');
const hypotText = swap(swap(todayText, cmdLength, '    const total = Math.hypot(cmd.fmove, cmd.smove);\n    const scale = max > 0 ? (speed * max) / total : 0;'), speedLength, '      const s = Math.hypot(vx, vz);');
const hypotBack = (await loadTexts(new Map([['src/player/jkaMove.ts', hypotText]]), ['src/player/jkaMove.ts']))[0] as unknown as { JkaMovement: Jka };
// Today's step with the report's landing put back to null for none (begun null, written null on every step): a field that
// holds null and then a fraction makes a fresh number at every landing, the cause of the landing's bytes the mend had.
const nullText = swap(swap(todayText, 'flip: null, rolled: null, landed: -0.5, forceLanded', 'flip: null, rolled: null, landed: null, forceLanded'), '    ev.landed = -1;\n', '    ev.landed = null;\n');
const nullBack = (await loadTexts(new Map([['src/player/jkaMove.ts', nullText]]), ['src/player/jkaMove.ts']))[0] as unknown as { JkaMovement: Jka };

// The player's Force pool as its update handed it before: the literal's own text, out of the player as it stood.
const playerBefore = oldTexts(['src/player/player.ts'], BEFORE)?.get('src/player/player.ts');
if (!playerBefore) throw new Error(`git cannot hand over the player at ${BEFORE}`);
const callAt = playerBefore.indexOf('const ev = this.jka.step(dt, this.vel, this.pos, stepGrounded, c, ');
if (callAt < 0) throw new Error("the player's step call before is not found");
const litFrom = playerBefore.indexOf('{', callAt);
const litTo = playerBefore.indexOf(' });', litFrom);
const literal = playerBefore.slice(litFrom, litTo + 2);
if (!/^\{ value: force\?\.value \?\? 100, spend: \(n\) => \{ if \(force\) force\.value = Math\.max\(0, force\.value - n\); \} \}$/.test(literal)) throw new Error(`the player's literal before reads otherwise: ${literal}`);
// eslint-disable-next-line @typescript-eslint/no-implied-eval
const literalOf = new Function('force', `return ${literal};`) as (force: { value: number } | null) => { value: number; spend: (n: number) => void };

const DT = 1 / 60;
const cmdOf = (): MoveCommand => ({ forward: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0), fmove: 0.7, smove: 0.45, walk: false, crouch: false, roll: false, jump: false, jumpPressed: false, attack: false, speedScale: 1 });

/** The measure's state: which step, which ground, the speed each frame begins with. Fields, so nothing crosses a call. */
class St {
  jka: Step | null = null;
  readonly vel = new THREE.Vector3();
  readonly pos = new THREE.Vector3(0, 1.5, 0);
  readonly cmd = cmdOf();
  grounded = false;
  vx = 0.5;
  vy = 0.5;
  vz = 0.5;
  /** The pool, and the one record today's player hands the step (its `forceStep`). */
  readonly pool = { value: 100.5 };
  readonly kept = { value: 0.5, spend: (n: number): void => void (this.pool.value = Math.max(0, this.pool.value - n)) };
}
const st = new St();
function frameKept(): void {
  const s = st;
  const fs = s.kept;
  fs.value = s.pool.value;
  s.jka!.step(DT, s.vel, s.pos, s.grounded, s.cmd, fs);
  const v = s.vel;
  v.x = s.vx;
  v.y = s.vy;
  v.z = s.vz;
}
function frameLiteral(): void {
  const s = st;
  s.jka!.step(DT, s.vel, s.pos, s.grounded, s.cmd, literalOf(s.pool));
  const v = s.vel;
  v.x = s.vx;
  v.y = s.vy;
  v.z = s.vz;
}
/**
 * A landing every other frame: a step in the air falling at 3.1 m/s, then a step on the ground a hair lower, so every
 * grounded step reads the landing's speed and writes it to the report.
 */
function frameLand(): void {
  const s = st;
  const fs = s.kept;
  fs.value = s.pool.value;
  s.grounded = !s.grounded;
  const v = s.vel;
  v.x = 1.2;
  v.y = -3.1;
  v.z = -0.7;
  s.pos.y = s.grounded ? 1.4 : 1.5;
  s.jka!.step(DT, s.vel, s.pos, s.grounded, s.cmd, fs);
}
function runKept(n: number): void {
  for (let k = 0; k < n; k++) frameKept();
}
function runLiteral(n: number): void {
  for (let k = 0; k < n; k++) frameLiteral();
}
function runLand(n: number): void {
  for (let k = 0; k < n; k++) frameLand();
}
// The loops are kept out of the optimizer so they build nothing of a frame into themselves; each frame is compiled as itself.
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(runKept)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(runLiteral)');
// eslint-disable-next-line no-eval
eval('%NeverOptimizeFunction(runLand)');

const WINDOW = 60000;
/** One step's bytes a frame: warmed, then the least of four windows with no collection in them. */
async function measure(J: Jka, grounded: boolean, literal: boolean, land = false): Promise<{ perFrame: number; clean: boolean }> {
  const j = new J();
  j.forceLevel = 3;
  j.reset();
  st.jka = j;
  st.grounded = grounded;
  st.vx = grounded ? 3.1 : 1.2;
  st.vy = grounded ? 0 : 2.5;
  st.vz = grounded ? 1.7 : -0.7;
  st.vel.set(st.vx, st.vy, st.vz);
  const run = land ? runLand : literal ? runLiteral : runKept;
  run(30000);
  let best = Number.POSITIVE_INFINITY;
  let clean = false;
  for (let tries = 0; tries < 4; tries++) {
    run(1000);
    globalThis.gc!({ type: 'minor' } as never);
    await turn();
    await turn();
    const s0 = scavenges;
    const y0 = young();
    run(WINDOW);
    const y1 = young();
    await turn();
    await turn();
    if (scavenges === s0 && y1 - y0 < best) {
      best = y1 - y0;
      clean = true;
    }
  }
  return { perFrame: best / WINDOW, clean };
}

const out: Record<string, number | boolean> = {};
const cases: [string, Jka, boolean, boolean, boolean][] = [
  ['todayAir', JkaMovement, false, false, false],
  ['todayGround', JkaMovement, true, false, false],
  ['todayLand', JkaMovement, false, false, true],
  ['beforeAir', old.JkaMovement, false, false, false],
  ['beforeGround', old.JkaMovement, true, false, false],
  ['hypotAir', hypotBack.JkaMovement, false, false, false],
  ['hypotGround', hypotBack.JkaMovement, true, false, false],
  ['beforeGroundLiteral', old.JkaMovement, true, true, false],
  ['nullLand', nullBack.JkaMovement, false, false, true],
];
for (const [name, J, grounded, literal, land] of cases) {
  const m = await measure(J, grounded, literal, land);
  out[name] = m.perFrame;
  out[`${name}Clean`] = m.clean;
}
console.log(JSON.stringify(out));
