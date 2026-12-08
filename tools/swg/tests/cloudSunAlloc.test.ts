// Row 24a's item 8 and its close: the clouds' shadow's frame makes nothing. `cloudSunAllocOwn.ts` (the light bake's harness with the
// shadow from the bake, the client's tile after each cut, the quick first sweep behind a loading screen now and then, the sun's own
// frame before each, the clouds undrawn a frame now and then, the twin asked four times a frame) run in twelve processes, two waves of
// six, each the least of three clean windows of 60,000 frames, every process under 0.05 bytes a frame with no collection in its window,
// the bake drawn, the tile shown, the quick sweep made, the hold met (`testing.md`).
//
// Run: node tools/swg/tests/cloudSunAlloc.test.ts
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
  bake?: { frames: number; dispatches: number; lines: number; valid: number; landed: number; quick: number };
  shadow?: { bake: number; client: number; held: number };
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
for (let wave = 0; wave < 2; wave++) all.push(...(await Promise.all(Array.from({ length: 6 }, () => run('./cloudSunAllocOwn.ts')))));
const word = (made: number, sc: number, frames: number): string => (sc ? `no clean window (${sc} collections in the cleanest)` : `${Math.max(0, made)} bytes over ${frames} frames (${(Math.max(0, made) / frames).toFixed(3)} a frame)`);
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  const s = a.shadow!;
  ok(a.ready && a.drawn > 0 && s.bake > 0 && s.client > 0 && s.held > 0 && (a.bake?.quick ?? 0) > 0, `process ${i + 1} of 12: the shadow drawn from the bake on ${s.bake} frames, the client's tile on ${s.client} after cuts, ${a.bake?.quick} quick first sweeps behind the screen, held to nought ${s.held} times`);
  ok(a.onScavenges === 0 && Math.max(0, a.onMade) / a.frames < 0.05, `process ${i + 1} of 12: with the clouds' shadow drawn, given way, swept whole and held, the pass's and the sun's frames and the twin make ${word(a.onMade, a.onScavenges, a.frames)}`);
}
const [base] = await Promise.all([run('./cloudBakeAllocOwn.ts')]);
ok(base.onScavenges === 0 && all.every((a) => a.onMade <= base.onMade), `every shadow process's bytes are no more than the bake's own harness's (${base.onMade} over ${base.frames} frames): the clouds' shadow adds none`);
console.log(`\ncloudSunAlloc: ${checks} checks passed`);
