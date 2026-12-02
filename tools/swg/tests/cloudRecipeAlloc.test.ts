// His recipe's frame makes nothing (the overnight experiment of 2 December): `cloudRecipeAllocOwn.ts` (the pass's frame as the
// chain runs it with his recipe switched on and drawn, its numbers written each frame, his weather map rewritten each frame while
// it is on and switched on and off every thousand frames) run in twelve processes, two waves of six, each the least of three
// clean windows of 60,000 frames, every process asserted under 0.05 bytes a frame with no collection in its window
// (`testing.md`). Run one copy at a time: it is its own dozen. (With the recipe off the pass's frame is ours, held by
// `cloudMarchAlloc.test.ts`.)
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
  recipeDrawn: number;
  weather: number;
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
  ok(a.ready && a.recipeDrawn > 0 && a.weather > 0, `process ${i + 1} of 12: his recipe came to draw (its march landed, his noise baked) and his weather map was dispatched (${a.recipeDrawn} marches of his, ${a.weather} weather maps)`);
  ok(a.onScavenges === 0 && Math.max(0, a.onMade) / a.frames < 0.05, `process ${i + 1} of 12: with his recipe drawn, his numbers written and his weather on and off, the pass's frame makes ${word(a.onMade, a.onScavenges, a.frames)}`);
}
console.log(`\ncloudRecipeAlloc: ${checks} checks passed`);
