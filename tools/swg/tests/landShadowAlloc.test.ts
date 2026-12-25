// The land's own shadow makes nothing a frame: `landShadowAllocOwn.ts` (a world of two suns, its rounds worked at the game's own pace,
// at the clock's fastest, standing and dragged, and the card's walks sent) run in twelve processes, two at a time, each the least of
// three clean windows of 60,000 frames, every process asserted under 0.05 bytes a frame with no collection in its window
// (`testing.md`).
//
// Run: node tools/swg/tests/landShadowAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./landShadowAllocOwn.ts', import.meta.url));
interface Answer {
  frames: number;
  made: number;
  scavenges: number;
  rounds: number;
  sent: number;
  working: number;
  easing: number;
  nothing: number;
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
for (let wave = 0; wave < 6; wave++) all.push(...(await Promise.all([run(), run()])));
ok(all.every((a) => a.rounds > 100 && a.sent > a.rounds && a.working > 20 && a.easing > 20 && a.nothing > 20), `each child worked, eased and stood still (${all[0].rounds} rounds and ${all[0].sent} walks sent in the first)`);
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  const per = Math.max(0, a.made) / a.frames;
  ok(a.scavenges === 0 && per < 0.05, `process ${i + 1} of 12: the land's shadow makes ${Math.max(0, a.made)} bytes over ${a.frames} frames (${per.toFixed(3)} a frame)${a.scavenges ? `, ${a.scavenges} collections in the cleanest window` : ''}`);
}
console.log(`\nlandShadowAlloc: ${checks} checks passed`);
