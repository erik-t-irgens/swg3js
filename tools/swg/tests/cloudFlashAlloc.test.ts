// The frame of the storms' lightning makes nothing. `cloudFlashAllocOwn.ts` (forty storms through their lives, the flash's row, the land's light lifted and put back) run in
// twelve processes, two waves of six, each the least of three clean windows of 60,000 frames, every process under 0.05 bytes a frame with no collection in its window
// (`testing.md`).
//
// Run: node tools/swg/tests/cloudFlashAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
interface Answer {
  frames: number;
  made: number;
  scavenges: number;
  lit: number;
  land: number;
  us: number;
}
const run = (): Promise<Answer> =>
  new Promise<Answer>((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', fileURLToPath(new URL('./cloudFlashAllocOwn.ts', import.meta.url))], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      const line = out.trim().split('\n').pop() ?? '';
      if (code !== 0) reject(new Error(`the allocation child exited ${code}: ${err.trim().split('\n').find((l) => /Error/.test(l))?.trim() ?? line}`));
      else resolve(JSON.parse(line) as Answer);
    });
  });
const all: Answer[] = [];
// (Six at once; `FLASH_ALLOC_AT_ONCE` for a machine that is lent for less.)
const at = Math.max(1, Math.min(6, Number(process.env.FLASH_ALLOC_AT_ONCE) || 6));
while (all.length < 12) all.push(...(await Promise.all(Array.from({ length: Math.min(at, 12 - all.length) }, () => run()))));
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  const made = Math.max(0, a.made);
  ok(a.lit > 0.05 && a.land > 0 && a.scavenges === 0 && made / a.frames < 0.05, `process ${i + 1} of 12: a flash in ${(100 * a.lit).toFixed(0)}% of the frames, and they make ${a.scavenges ? `no clean window (${a.scavenges} collections in the cleanest)` : `${made} bytes over ${a.frames} frames (${(made / a.frames).toFixed(3)} a frame)`}`);
}
const us = all.map((a) => a.us).sort((a, b) => a - b)[6];
console.log(`     (the whole step takes ${us.toFixed(1)} microseconds a frame here, the middle of twelve)`);
console.log(`cloudFlashAlloc: ${checks} checks passed`);
