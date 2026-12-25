// A frame of the engines makes nothing, with thirty machines in sight: `engineLookAllocOwn.ts` in twelve fresh processes, since which
// calls the compiler builds in changes from run to run.
//
// Run: node tools/swg/tests/engineLookAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./engineLookAllocOwn.ts', import.meta.url));
interface Answer {
  frames: number;
  made: number;
  scavenges: number;
  most: number;
  hot: number;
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
        reject(new Error(`the allocation child exited ${code}: ${err.trim().split('\n').find((l) => /Error/.test(l))?.trim() ?? line}`));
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
// Two at a time: twelve at once would each be measured on a machine that is full.
for (let i = 0; i < 6; i++) all.push(...(await Promise.all([run(), run()])));
all.forEach((a, i) => {
  const tag = `process ${i + 1} of 12`;
  ok(a.most > 60 && a.hot > 20, `${tag}: many nozzles alight at once, and hot air behind the near ones (${a.most}, ${a.hot})`);
  ok(a.scavenges === 0 && a.made < 0.2 * a.frames, `${tag}: a frame makes ${(Math.max(0, a.made) / a.frames).toFixed(3)} bytes over ${a.frames} frames`);
});
console.log(`\nengineLookAlloc: ${checks} checks passed`);
