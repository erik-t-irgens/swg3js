// The cut's frame makes nothing (the one model of 3 December): `cloudRecipeAllocOwn.ts` (the pass's frame as the chain runs it
// over a low layer, a high one and a mixed low one, the cut's numbers written each frame, its dials moved every thousand frames and
// the dilation every four thousand, the shared seconds a fraction and moving as the game's are) run in twelve processes, two waves
// of six, each the least of three clean windows of 60,000 frames, every process asserted under 0.05 bytes a frame with no
// collection in its window (`testing.md`). Run one copy at a time: it is its own dozen.
//
// Run: node tools/swg/tests/cloudRecipeAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./cloudRecipeAllocOwn.ts', import.meta.url));
interface Answer {
  frames: number;
  onMade: number;
  onScavenges: number;
  ready: boolean;
  drawn: number;
  rebakes: number;
}
const run = () =>
  new Promise<Answer>((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', file], { stdio: ['ignore', 'pipe', 'pipe'] });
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
for (let wave = 0; wave < 2; wave++) all.push(...(await Promise.all(Array.from({ length: 6 }, () => run()))));
const word = (made: number, sc: number, frames: number): string => (sc ? `no clean window (${sc} collections in the cleanest)` : `${Math.max(0, made)} bytes over ${frames} frames (${(Math.max(0, made) / frames).toFixed(3)} a frame)`);
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  ok(a.ready && a.drawn > 0 && a.rebakes > 0, `process ${i + 1} of 12: the one march came to draw (both noises baked) and drew (${a.drawn} frames), and the moved dilation baked his noise again (${a.rebakes} times)`);
  ok(a.onScavenges === 0 && Math.max(0, a.onMade) / a.frames < 0.05, `process ${i + 1} of 12: with the cut drawn, its numbers written, its dials and dilation moved and the shared seconds a moving fraction, the pass's frame makes ${word(a.onMade, a.onScavenges, a.frames)}`);
}
console.log(`\ncloudRecipeAlloc: ${checks} checks passed`);
