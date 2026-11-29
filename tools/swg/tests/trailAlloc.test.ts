// An engine trail's frame makes nothing (it made a vector and a record for every sample until 29 November):
// `trailAllocOwn.ts` flies the game's own `EngineTrail` from a hover to 400 m/s with its engines cutting out and its
// ribbon cleared now and then, laid toward a camera each frame, in twelve processes at once, each asserted under 0.05
// bytes a frame with no collection; and the ring of samples fills to its 40 and empties within its 0.9 s span.
//
// Run: node tools/swg/tests/trailAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./trailAllocOwn.ts', import.meta.url));
interface Answer {
  frames: number;
  made: number;
  scavenges: number;
  peak: number;
  emptied: number;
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
const all = await Promise.all(Array.from({ length: 12 }, () => run()));
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  const tag = `process ${i + 1} of 12`;
  ok(a.peak === 40, `${tag}: at speed the ribbon fills its ring of 40 samples (most held: ${a.peak})`);
  ok(a.emptied >= 0 && a.emptied <= 56, `${tag}: with the engines off it empties within its 0.9 s span (${a.emptied} frames)`);
  ok(a.scavenges === 0 && a.made < 0.05 * a.frames, `${tag}: an engine trail's frame makes ${Math.max(0, a.made)} bytes over ${a.frames} frames (${(Math.max(0, a.made) / a.frames).toFixed(3)} a frame)`);
}
console.log(`\ntrailAlloc: ${checks} checks passed`);
