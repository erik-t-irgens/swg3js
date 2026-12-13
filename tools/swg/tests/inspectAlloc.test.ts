// The movement pass, wave 1: the inspector's own frames make nothing. `inspectAllocOwn.ts`, twelve processes at once and every
// one asserted, measures the lines (the feet's and the climbing's channels and the pen's marks, in the world's frame and a
// room's), the chase camera's update with its block test kept against the same update without it, the graphs' sample and the
// top-out record's frame, each at the harness's own constant. And what node cannot run is read: the frame loop's own part
// (`stepInspect`, the slow motion and the pause) makes no object, hands no number across a call and runs nothing while the
// inspector is all off, and its line object is made once, at boot, in the scene the loading screen's warm-up builds.
//
// Run: node tools/swg/tests/inspectAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./inspectAllocOwn.ts', import.meta.url));
/** What a frame may make, bytes (the harness's own constant, as the wave 4 suites allow). */
const PER_FRAME = 0.05;
interface Part {
  bytes: number;
  frames: number;
  clean: boolean;
}
interface Answer {
  line: Part;
  cam: Part;
  camOff: Part;
  graph: Part;
  rec: Part;
  segments: number;
  dropped: number;
  traced: boolean;
  recorded: number;
  rows: number;
}
const one = () =>
  new Promise<Answer>((resolve, reject) => {
    const c = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', '--min-semi-space-size=64', '--max-semi-space-size=64', file], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    c.stdout.on('data', (d) => (out += d));
    c.on('close', (code) => {
      const line = out.trim().split(/\r?\n/).pop() ?? '';
      if (code !== 0 || !line.startsWith('{')) reject(new Error(`inspectAllocOwn.ts exited ${code}: ${out}`));
      else resolve(JSON.parse(line) as Answer);
    });
  });
const PROCESSES = 12;
const answers = await Promise.all(Array.from({ length: PROCESSES }, () => one()));
const per = (p: Part) => p.bytes / p.frames;
const worst = (f: (a: Answer) => number) => Math.max(...answers.map(f)).toFixed(3);
ok(answers.every((a) => a.line.clean && a.cam.clean && a.camOff.clean && a.graph.clean && a.rec.clean), `in all ${PROCESSES} processes each window was measured with no collection inside it`);
ok(answers.every((a) => a.segments > 20 && a.dropped === 0), `the lines drew the feet's rays and targets, the climb's lip, grips, wall and holds and a mark (${answers[0].segments} segments a frame, none dropped)`);
ok(answers.every((a) => per(a.line) <= PER_FRAME), `the feet's and the climbing's channels and the pen's marks make nothing a frame, in the world's frame and a room's (worst ${worst((a) => per(a.line))} bytes)`);
ok(answers.every((a) => a.traced && (a.cam.bytes - a.camOff.bytes) / a.cam.frames <= PER_FRAME), `the chase's block test kept for the camera channel adds nothing to the update's frame, stopped by a wall and clear by turns (worst ${worst((a) => (a.cam.bytes - a.camOff.bytes) / a.cam.frames)} bytes over the update's own ${worst((a) => per(a.camOff))})`);
ok(answers.every((a) => per(a.graph) <= PER_FRAME), `the graphs' sample makes nothing a frame, four lines picked (worst ${worst((a) => per(a.graph))} bytes)`);
ok(answers.every((a) => per(a.rec) <= PER_FRAME && a.recorded > 100), `the top-out record's frame makes nothing, through a climb up's crossfade, the stand and its tail, over and over (worst ${worst((a) => per(a.rec))} bytes; ${Math.min(...answers.map((a) => a.recorded))} records or more)`);

// ---- what node cannot run: the frame loop's own part, read ---------------------------------------------------------------------
const main = readFileSync(fileURLToPath(new URL('../../../src/main.ts', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const body = (from: string, to: string) => {
  const a = main.indexOf(from);
  const b = main.indexOf(to, a + from.length);
  return a >= 0 && b > a ? main.slice(a, b) : '';
};
const step = body('  private stepInspect(): void {', '\n  }\n');
ok(step.length > 1000, "the frame loop's part of the inspector is found (`stepInspect`)");
ok(!/\bnew\b|`|=>|\.toFixed\(|Math\.hypot|\[\s*\]|\{\s*\}|\.set\(|\.clone\(\)/.test(step), "it makes no object, no string and no closure, and works out no length with a call (`Math.sqrt` written out)");
ok(!/stepInspect\([^)]/.test(main) && /if \(INSPECT\.any \|\| this\.inspWas\) this\.stepInspect\(\);/.test(main), 'it is handed no number (it reads the frame\'s steps off kept fields), and the frame calls it only while something of it is on or the frame after (to hide the lines)');
const draw = main.indexOf('if (INSPECT.any || this.inspWas) this.stepInspect();');
ok(draw > 0 && draw < main.indexOf('this.drawFrame();', draw) && draw > main.indexOf('player.drawRopes(this.cam.camera, window.innerHeight);'), 'it runs after everything is placed and drawn into place, before the draw');
const time = body('      if (INSPECT.paused) {', '      // The frame report');
ok(/if \(INSPECT\.steps <= 0\) \{\n\s+input\.endFrame\(\);\n\s+return;\n\s+\}\n\s+INSPECT\.steps--;/.test(time) && /if \(INSPECT\.scale < 1\) \{\n\s+dt \*= INSPECT\.scale;\n\s+this\.lastDt = dt;/.test(time), 'paused, the frame ends before the simulation unless a step is asked (one frame a step); slowed, the simulated step is the share of the real one');
ok(main.indexOf('if (INSPECT.paused) {') > main.indexOf('if (this.physicsFailed) {') && main.indexOf('if (INSPECT.paused) {') < main.indexOf('perf.frameStart(tFrame);'), "the pause stands where a broken world's frame ends (the last picture held), before the frame report's frame");
const build = body('  private buildDebugLines(): void {', '\n  }\n');
ok(/this\.scene\.add\(lines\);/.test(build) && /lines\.visible = false;/.test(build) && /markActor\(lines\);/.test(build) && /this\.portals\.registerMaterial\(mat\);/.test(build), "the line object is put in the scene hidden, an actor of the world's and the rooms' passes, its material in the stencil's set");
const boot = main.indexOf('this.buildDebugLines();');
ok(boot > 0 && main.indexOf('this.buildDebugLines();', boot + 1) < 0 && boot < main.indexOf('this.roomAir = new RoomAir(this.scene') + 400, "it is made once, at boot beside the room's air, so the first loading screen's warm-up builds its program and nothing builds in play");
console.log(`inspectAlloc: ${checks} checks passed`);
