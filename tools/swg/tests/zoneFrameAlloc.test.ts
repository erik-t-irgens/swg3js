// The frame of a zone in true orbit makes nothing (`src/space/zoneFrame.ts`, `zoneLight.ts`, `src/sky/system/zoneOrbit.ts`, the
// sky's suns and the day): `zoneFrameAllocOwn.ts` run in twelve fresh processes, three at a time, three over each of four worlds
// (Corellia's ten bodies, Yavin 4 in its giant's shadow, Tatooine's two suns, Lok's own night), one of each three with numbers of the
// owner's own on every body, each the least of a few windows of 60,000 frames, every process asserted under 0.05 bytes a frame with no collection in its window (`testing.md`), and its price
// told. One copy of this suite at a time: it starts its own dozen.
//
// Run: node tools/swg/tests/zoneFrameAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./zoneFrameAllocOwn.ts', import.meta.url));
interface Answer {
  world: string;
  frames: number;
  made: number;
  scavenges: number;
  us: number;
  bodies: number;
  suns: number;
  dark: number;
  light: number;
}
const run = (world: string, own: boolean) =>
  new Promise<Answer>((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', file, world, own ? 'own' : 'plain'], { stdio: ['ignore', 'pipe', 'pipe'] });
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
const WORLDS = ['corellia', 'yavin4', 'tatooine', 'lok'];
const PROCESSES = 12;
const AT_ONCE = Math.max(1, Math.min(6, Number(process.env.SWG_ALLOC_AT_ONCE) || 3));
const all: Answer[] = [];
while (all.length < PROCESSES) all.push(...(await Promise.all(Array.from({ length: Math.min(AT_ONCE, PROCESSES - all.length) }, (_, i) => run(WORLDS[(all.length + i) % WORLDS.length], all.length + i >= PROCESSES - WORLDS.length)))));
ok(all.every((a) => a.bodies > 1) && all.some((a) => a.suns === 2) && all.filter((a) => a.world === 'yavin4' || a.world === 'lok').every((a) => a.dark > 0), 'each child flew its zone, two suns among them, and the two with a night went dark');
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  const per = Math.max(0, a.made) / a.frames;
  ok(a.scavenges === 0 && per < 0.05, `process ${i + 1} of 12, over ${a.world} (${a.bodies} bodies): the frame makes ${Math.max(0, a.made)} bytes over ${a.frames} frames (${per.toFixed(3)} a frame)${a.scavenges ? `, ${a.scavenges} collections in the cleanest window` : ''}, ${a.us.toFixed(1)} microseconds each`);
}
console.log(`\nzoneFrameAlloc: ${checks} checks passed`);
