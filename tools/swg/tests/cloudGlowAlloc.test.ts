// The frame of the ships' and bolts' light and shade on the clouds makes nothing. `cloudGlowAllocOwn.ts` (a fight of a dozen ships and thirty
// bolts through a deck, wings opening, lights and shades coming and going, a flash every other second, the card's numbers written) run in
// twelve processes, two waves of six, each the least of three clean windows of 20,000 frames, every process under 0.15 bytes a frame (the reading itself makes some 2,300 bytes; one number a frame would be 12 a frame) with no
// collection in its window (`testing.md`).
//
// Run: node tools/swg/tests/cloudGlowAlloc.test.ts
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
  lights: number;
  shapes: number;
  flashes: number;
  us: number;
}
const run = () =>
  new Promise<Answer>((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', fileURLToPath(new URL('./cloudGlowAllocOwn.ts', import.meta.url))], { stdio: ['ignore', 'pipe', 'pipe'] });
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
// (Six at once; `GLOW_ALLOC_AT_ONCE` for a machine that is lent for less.)
const at = Math.max(1, Math.min(6, Number(process.env.GLOW_ALLOC_AT_ONCE) || 6));
while (all.length < 12) all.push(...(await Promise.all(Array.from({ length: Math.min(at, 12 - all.length) }, () => run()))));
const word = (made: number, sc: number, frames: number): string => (sc ? `no clean window (${sc} collections in the cleanest)` : `${Math.max(0, made)} bytes over ${frames} frames (${(Math.max(0, made) / frames).toFixed(3)} a frame)`);
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  ok(a.lights > 1 && a.shapes > 1 && a.flashes > 0.1, `process ${i + 1} of 12: ${a.lights.toFixed(1)} lights, ${a.shapes.toFixed(1)} shapes and ${a.flashes.toFixed(2)} flashes a frame, and more`);
  ok(a.onScavenges === 0 && Math.max(0, a.onMade) / a.frames < 0.15, `process ${i + 1} of 12: they make ${word(a.onMade, a.onScavenges, a.frames)}`);
}
const us = all.map((a) => a.us).sort((a, b) => a - b)[6];
console.log(`     (the step and the card's numbers together take ${us.toFixed(1)} microseconds a frame here, the middle of twelve)`);
console.log(`\ncloudGlowAlloc: ${checks} checks passed`);
