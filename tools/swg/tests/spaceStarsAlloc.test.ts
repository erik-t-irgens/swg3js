// A space zone's own stars make nothing a frame (pass 3, row 23c): `spaceStarsAllocOwn.ts` (a real space night's frame and the
// eye in space over nine bodies, a system's belt hung with it, the camera turning through the sun, the bodies and the dark, the switch thrown now and then)
// run in twelve fresh processes, two waves of six, each the least of three clean windows of 60,000 frames, every process
// asserted under 0.05 bytes a frame with no collection in its window (`testing.md`). One copy of this suite at a time.
//
// Run: node tools/swg/tests/spaceStarsAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./spaceStarsAllocOwn.ts', import.meta.url));
interface Answer {
  frames: number;
  made: number;
  scavenges: number;
  stars: number;
  drawnFrames: number;
  dazzledFrames: number;
  frames_: number;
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
ok(all.every((a) => a.stars === 12000 && a.drawnFrames > 0 && a.drawnFrames < a.frames_ && a.dazzledFrames > 0 && a.dazzledFrames < a.frames_), "each child stood a real space night (all 12,000 stars), drawn in some frames and switched to SWG's field in others, the eye never dazzled in half of them (the start) and dazzled as a real one in the rest");
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  const per = Math.max(0, a.made) / a.frames;
  ok(a.scavenges === 0 && per < 0.05, `process ${i + 1} of 12: the eye in space and the space night's frame make ${Math.max(0, a.made)} bytes over ${a.frames} frames (${per.toFixed(3)} a frame)${a.scavenges ? `, ${a.scavenges} collections in the cleanest window` : ''}`);
}
console.log(`\nspaceStarsAlloc: ${checks} checks passed`);
