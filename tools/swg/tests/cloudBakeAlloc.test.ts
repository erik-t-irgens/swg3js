// Row 24a's item 3: the light bake's frame makes nothing. `cloudBakeAllocOwn.ts` (the pass's frame with the bake on and its computes
// landed: its record, floor, uniforms, cadence, both grids' edges and dispatches, beside everything the cut's suite moves) run in twelve
// processes, two waves of six, each the least of three clean windows of 60,000 frames, every process under 0.05 bytes a frame with no
// collection in its window, the bake drawn on a share of them and its edges handed over (`testing.md`). Its bytes are the very harness's
// of `cloudRecipeAllocOwn.ts` (the same window's own, the bake off there): the suite holds them equal in one process of each.
//
// Run: node tools/swg/tests/cloudBakeAlloc.test.ts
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
  ready: boolean;
  drawn: number;
  bake?: { frames: number; dispatches: number; lines: number; valid: number; landed: number };
}
const run = (name: string) =>
  new Promise<Answer>((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', fileURLToPath(new URL(name, import.meta.url))], { stdio: ['ignore', 'pipe', 'pipe'] });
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
for (let wave = 0; wave < 2; wave++) all.push(...(await Promise.all(Array.from({ length: 6 }, () => run('./cloudBakeAllocOwn.ts')))));
const word = (made: number, sc: number, frames: number): string => (sc ? `no clean window (${sc} collections in the cleanest)` : `${Math.max(0, made)} bytes over ${frames} frames (${(Math.max(0, made) / frames).toFixed(3)} a frame)`);
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  const b = a.bake!;
  ok(a.ready && a.drawn > 0 && b.landed > 0 && b.valid > 0 && b.valid < b.frames && b.dispatches > b.frames && b.lines > b.frames, `process ${i + 1} of 12: the bake's computes landed, its program drawn on ${b.valid} of ${b.frames} frames (whole again after each cut), ${b.lines} lines in ${b.dispatches} dispatches`);
  ok(a.onScavenges === 0 && Math.max(0, a.onMade) / a.frames < 0.05, `process ${i + 1} of 12: with the light bake baking and drawn, the pass's frame makes ${word(a.onMade, a.onScavenges, a.frames)}`);
}
const [base] = await Promise.all([run('./cloudRecipeAllocOwn.ts')]);
ok(base.onScavenges === 0 && all.every((a) => a.onMade <= base.onMade), `every bake process's bytes are no more than the same harness's with the bake off (${base.onMade} over ${base.frames} frames): the bake adds none`);
console.log(`\ncloudBakeAlloc: ${checks} checks passed`);
