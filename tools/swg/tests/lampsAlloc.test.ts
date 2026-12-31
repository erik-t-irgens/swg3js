// The lamps' frames make nothing: `lampsAllocOwn.ts`'s three, the record's step over 1,600 lamps, the look over a room's things for the lamps
// that have shadows with the round that draws their windows, and the pass that draws the lamps, each run in twelve processes at once, each
// process asserted under 0.05 bytes a frame with no collection.
//
// Run: node tools/swg/tests/lampsAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./lampsAllocOwn.ts', import.meta.url));
interface Answer {
  frames: number;
  made: number;
  scavenges: number;
  of: number;
  did: number;
  over?: number;
  ms: number;
}
const run = (path: string) =>
  new Promise<Answer>((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', file, path], { stdio: ['ignore', 'pipe', 'pipe'] });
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
for (const [path, says, fair] of [
  ['record', (a: Answer) => `the record's frame over ${a.of} lamps, ${a.did} of them in the picture, more in reach than there are places on ${a.over} frames`, (a: Answer) => a.of === 1600 && a.did > 50 && a.over! > 1000],
  ['shadows', (a: Answer) => `the look over ${a.of} things for four lamps' windows and a spot's, ${a.did} windows drawn in a hundred frames`, (a: Answer) => a.of > 900 && a.did > 100 && a.did < 1000],
  ['glow', (a: Answer) => `the pass that draws them, ${a.of} lamps in the picture, ${a.did} frames of a hundred`, (a: Answer) => a.of > 300 && a.did === 100],
] as const) {
  const all = await Promise.all(Array.from({ length: 12 }, () => run(path)));
  for (let i = 0; i < all.length; i++) {
    const a = all[i];
    ok(fair(a) && a.scavenges === 0 && a.made < 0.05 * a.frames, `${says(a)}: process ${i + 1} of 12 makes ${a.made} bytes over ${a.frames} frames (${(a.made / a.frames).toFixed(3)} a frame; ${a.ms.toFixed(3)} ms a frame, twelve at once)`);
  }
}
console.log(`\nlampsAlloc: ${checks} checks passed`);
