// A frame with a hero storm makes no numbers: `cloudHeroAllocOwn.ts` in twelve processes, two waves of six (`--at-once=N` for a busy PC), each under 0.05
// bytes a frame over 60,000 with no collection in its window (`testing.md`: which calls the compiler builds in changes from run to run).
//
// Run: node tools/swg/tests/cloudHeroAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./cloudHeroAllocOwn.ts', import.meta.url));
interface Answer {
  frames: number;
  made: number;
  scavenges: number;
  said: boolean;
}
const run = (what = file, ...words: string[]) =>
  new Promise<Answer>((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', what, ...words], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      const line = out.trim().split('\n').pop() ?? '';
      if (code !== 0 || !line.startsWith('{')) reject(new Error(`the allocation child exited ${code}: ${err.trim().split('\n').find((l) => /Error/.test(l))?.trim() ?? line}`));
      else resolve(JSON.parse(line) as Answer);
    });
  });
const AT_ONCE = Math.max(1, Number(process.argv.find((a) => a.startsWith('--at-once='))?.slice(10) ?? 6));
const all: Answer[] = [];
while (all.length < 12) all.push(...(await Promise.all(Array.from({ length: Math.min(AT_ONCE, 12 - all.length) }, () => run()))));
all.forEach((a, i) => {
  const per = a.made / a.frames;
  ok(a.scavenges === 0 && a.made >= 0 && per < 0.05 && a.said, `process ${i + 1} of 12: a hero storm's numbers make ${a.made} bytes over ${a.frames} frames (${per.toFixed(3)} a frame), its life and its wind moving`);
});
// And the clouds' whole frame with one standing in it (`cloudAllocOwn.ts` with its word `hero`): the table's answer, the slot our own storm steps aside in, the
// band, the map's upload with the skip's bound of it, the storm near and then past the reach.
interface Whole {
  frames: number;
  made: number;
  scavenges: number;
  drew: number;
}
const whole = fileURLToPath(new URL('./cloudAllocOwn.ts', import.meta.url));
const frames: Whole[] = [];
while (frames.length < 3) frames.push(...((await Promise.all(Array.from({ length: Math.min(AT_ONCE, 3 - frames.length) }, () => run(whole, 'hero')))) as unknown as Whole[]));
frames.forEach((a, i) => {
  const per = a.made / a.frames;
  ok(a.scavenges === 0 && a.made >= 0 && per < 0.05 && a.drew > 20_000, `process ${i + 1} of 3: the clouds' whole frame with a hero storm in it makes ${a.made} bytes over ${a.frames} frames (${per.toFixed(3)} a frame), the storm drawn in ${a.drew} of all its frames`);
});
console.log(`\ncloudHeroAlloc: ${checks} checks passed`);
