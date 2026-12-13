// The movement pass, wave 0: its own frames make nothing. `wave0AllocOwn.ts`, twelve processes at once and every one asserted,
// measures the view's eases made exact in time (0c), the air's drag steps (0b) and the creatures' slope tilt (0f: weighed,
// its ground's heights written in when due, stepped and the drawn group pitched), each at the harness's own constant. And the
// two frame paths node cannot run are read: the space drift's blocked slowing (exact decay, no new number but the built-in power)
// and the fallback arm's swing (its far direction a kept vector, never one made a frame).
//
// Run: node tools/swg/tests/wave0Alloc.test.ts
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
const file = fileURLToPath(new URL('./wave0AllocOwn.ts', import.meta.url));
/** What a frame may make, bytes (the harness's own constant, as the wave 4 suites allow). */
const PER_FRAME = 0.05;
interface Part {
  bytes: number;
  frames: number;
  clean: boolean;
}
interface Answer {
  cam: Part;
  drag: Part;
  tilt: Part;
  pitched: number;
}
const one = () =>
  new Promise<Answer>((resolve, reject) => {
    const c = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', '--min-semi-space-size=64', '--max-semi-space-size=64', file], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    c.stdout.on('data', (d) => (out += d));
    c.on('close', (code) => {
      const line = out.trim().split(/\r?\n/).pop() ?? '';
      if (code !== 0 || !line.startsWith('{')) reject(new Error(`wave0AllocOwn.ts exited ${code}: ${out}`));
      else resolve(JSON.parse(line) as Answer);
    });
  });
const PROCESSES = 12;
const answers = await Promise.all(Array.from({ length: PROCESSES }, () => one()));
const per = (p: Part) => p.bytes / p.frames;
ok(answers.every((a) => a.cam.clean && a.drag.clean && a.tilt.clean), `in all ${PROCESSES} processes each window was measured with no collection inside it`);
ok(answers.every((a) => per(a.cam) <= PER_FRAME), `the view's eases, exact in time, make nothing a frame at 30 to 240 fps (worst ${Math.max(...answers.map((a) => per(a.cam))).toFixed(3)} bytes)`);
ok(answers.every((a) => per(a.drag) <= PER_FRAME), `the air's drag steps make nothing a step (worst ${Math.max(...answers.map((a) => per(a.drag))).toFixed(3)} bytes)`);
ok(answers.every((a) => per(a.tilt) <= PER_FRAME && a.pitched > 0.05), `a far beast's slope tilt makes nothing a frame, near, in the band and far, pitching up to ${(Math.min(...answers.map((a) => a.pitched)) / (Math.PI / 180)).toFixed(1)} degrees (worst ${Math.max(...answers.map((a) => per(a.tilt))).toFixed(3)} bytes)`);

const player = readFileSync(fileURLToPath(new URL('../../../src/player/player.ts', import.meta.url)), 'utf8');
ok(/if \(wanted > 1e-8 && got < wanted \* 0\.9\) this\.vel\.set\(mv\.x, mv\.y, mv\.z\)\.divideScalar\(dt\)\.multiplyScalar\(Math\.pow\(0\.5, 60 \* dt\)\);/.test(player), 'the space drift blocked by a hull slows by half a sixtieth of a second, exact in time (the built-in power, no number made)');
const swing = player.slice(player.indexOf('} else if (this.swing >= 0) {'), player.indexOf('} else if (this.saberOn) {'));
ok(swing.length > 0 && !/new THREE\./.test(swing) && /armDir\.lerp\(SWING_END, eased\)/.test(swing), "the fallback arm's swing chops toward a kept direction, making no vector a frame");
console.log(`wave0Alloc: ${checks} checks passed`);
