// The night sky makes nothing a frame (the GPU port's pass 2, wave 3, maker A): `nightAllocOwn.ts` (a real night's frame, the
// sun round the day and the camera walking past towns, half its frames under an applied system's turn, and the flare's sources
// from the air) run in twelve processes, two waves of six,
// each the least of three clean windows of 60,000 frames, every process asserted under 0.05 bytes a frame with no collection in
// its window (`testing.md`). One copy of this suite at a time: it starts its own dozen.
//
// Run: node tools/swg/tests/nightAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./nightAllocOwn.ts', import.meta.url));
interface Answer {
  frames: number;
  made: number;
  scavenges: number;
  drawn: boolean;
  towns: number;
  stars: number;
  appliedFrames: number;
  bodyFrames: number;
  domeFrames: number;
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
// (the fixer of pass 2, wave 6) two waves of six, so the suite keeps to six node processes at once on the owner's machine
const all: Answer[] = [];
for (let wave = 0; wave < 2; wave++) all.push(...(await Promise.all(Array.from({ length: 6 }, () => run()))));
ok(all.every((a) => a.towns === 3 && a.stars === 8000), "each child stood a real night: three towns and the default tier's 8,000 stars");
// (the fixer of pass 2, wave 6) and half its frames under an applied system, the stars turned about the world's own axis
ok(all.every((a) => a.appliedFrames > 0), "each child turned the stars about an applied system's own axis in some of its frames (the Tatoo draft's celestial frame turning about its pole)");
// (small fixes 1, items 2 and 3) and some under the night slot from the brightest body and the towns' dome
ok(all.every((a) => a.bodyFrames > 0 && a.domeFrames > 0), "each child flared the night slot from the brightest body (its own size and share, a giant's veil among them) and shaped the towns' dome in some of its frames");
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  const per = Math.max(0, a.made) / a.frames;
  ok(a.scavenges === 0 && per < 0.05, `process ${i + 1} of 12: the night's frame (SWG's turn and an applied system's) and the flare's sources make ${Math.max(0, a.made)} bytes over ${a.frames} frames (${per.toFixed(3)} a frame)${a.scavenges ? `, ${a.scavenges} collections in the cleanest window` : ''}`);
}
console.log(`\nnightAlloc: ${checks} checks passed`);
