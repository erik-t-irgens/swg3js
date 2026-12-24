// The high clouds' sheet makes nothing a frame. `cloudBakeAllocOwn.ts` with its word `sheet` (the clouds' whole frame with the light bake on,
// the pictures here, so the stack's cirrus layer is the sheet: its frame's numbers written, its twins of the composite and the motion
// drawn and the bake's light with its shade, the camera climbing and sinking through it, its sliders moving, a second sun and a moon now
// and then) in twelve processes, two waves of six, each the least of three clean windows of 60,000 frames, every process under 0.05
// bytes a frame with no collection in its window (`testing.md`).
//
// Run: node tools/swg/tests/cirrusAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
interface Answer {
  frames: number;
  onMade: number;
  onScavenges: number;
  drawn: number;
  sheet?: { on: number; inside: number; twins: boolean };
}
const run = () =>
  new Promise<Answer>((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', fileURLToPath(new URL('./cloudBakeAllocOwn.ts', import.meta.url)), 'sheet'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      const line = out.trim().split('\n').pop() ?? '';
      if (code !== 0) {
        const lines = err.trim().split('\n');
        reject(new Error(`the allocation child exited ${code}: ${lines.find((l) => /Error/.test(l))?.trim() ?? lines.pop() ?? line}`));
        return;
      }
      try {
        resolve(JSON.parse(line));
      } catch {
        reject(new Error(`the allocation child printed nothing that reads: ${line || '(nothing)'}`));
      }
    });
  });
const all: Answer[] = [];
for (let wave = 0; wave < 2; wave++) all.push(...(await Promise.all(Array.from({ length: 6 }, run))));
all.forEach((a, i) => {
  const s = a.sheet;
  ok(a.drawn > 0 && !!s && s.on > a.frames && s.inside > a.frames / 10 && s.twins, `process ${i + 1} of 12: the sheet stood on ${s?.on} frames, the eye inside its depth on ${s?.inside}, its twins built`);
  const made = Math.max(0, a.onMade);
  ok(a.onScavenges === 0 && made / a.frames < 0.05, `process ${i + 1} of 12: the frame with the sheet makes ${a.onScavenges ? `no clean window (${a.onScavenges} collections in the cleanest)` : `${made} bytes over ${a.frames} frames (${(made / a.frames).toFixed(3)} a frame)`}`);
});
console.log(`\ncirrusAlloc: ${checks} checks passed`);
