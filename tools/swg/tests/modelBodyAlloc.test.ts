// The Death Star model's frame makes nothing (the Death Star wave): `modelBodyAllocOwn.ts` (a real `ModelBodies` over a stand-in
// model and renderer, the star wheeling so its picture falls due and is drawn again nearly every frame, the station rising and
// setting, a dial moved now and then) run in twelve fresh processes, three at a time, each the least of three clean windows of
// 60,000 frames less the harness's own floor (an empty window's count), every process asserted under 0.05 bytes a frame with no
// collection in its window (`testing.md`). One copy of this suite at a time: it starts its own dozen.
//
// Run: node tools/swg/tests/modelBodyAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./modelBodyAllocOwn.ts', import.meta.url));
interface Answer {
  frames: number;
  made: number;
  raw: number;
  floor: number;
  scavenges: number;
  bodies: number;
  drawn: number[];
  shadeLeast: number;
}
const run = () =>
  new Promise<Answer>((resolve, reject) => {
    const env = { ...process.env };
    for (const k of ['MB_NOFRAME', 'MB_NODRAW']) delete env[k];
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', file], { stdio: ['ignore', 'pipe', 'pipe'], env });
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
const PROCESSES = 12;
const AT_ONCE = Math.max(1, Math.min(6, Number(process.env.SWG_ALLOC_AT_ONCE) || 3));
const all: Answer[] = [];
while (all.length < PROCESSES) all.push(...(await Promise.all(Array.from({ length: Math.min(AT_ONCE, PROCESSES - all.length) }, () => run()))));
ok(all.every((a) => a.bodies === 1), 'each child made the station over its stand-in model (its stand-in renderer drawing nothing)');
ok(all.every((a) => a.drawn.every((n) => n > 100_000)), 'its picture drawn again through the windows as the star moved in its axes and the dials moved');
ok(all.every((a) => a.shadeLeast < 0.01), `(the Death Star in Endor's eclipses) Endor's system applied and its clock moving, the station's frame worked its share of the star's light through the giant's eclipses (least ${Math.max(...all.map((a) => a.shadeLeast)).toExponential(1)} at the most of the twelve)`);
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  const per = Math.max(0, a.made) / a.frames;
  ok(a.scavenges === 0 && per < 0.05, `process ${i + 1} of 12: the station's frame and draws make ${Math.max(0, a.made)} bytes over ${a.frames} frames past the harness's ${a.floor} (${per.toFixed(3)} a frame)${a.scavenges ? `, ${a.scavenges} collections in the cleanest window` : ''}`);
}
console.log(`\nmodelBodyAlloc: ${checks} checks passed`);
