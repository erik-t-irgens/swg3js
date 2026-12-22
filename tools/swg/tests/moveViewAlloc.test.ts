// The movement tools that draw make nothing in a frame: `moveViewAllocOwn.ts` in twelve fresh processes, four at a time, every one
// asserted. With nothing on, the loop's two questions make nothing and none of the pools, the ring or the page is there; each
// channel of lines, the graphs, and all of them with the top-out record make nothing, drawn on the game's own overlay canvas,
// each of the four in turn the first turned on after a long warm-up without any; and a number handed back from a call kept out of
// the optimizer shows in every process, so the measure sees one made. And a whole frame of a body in a hang with all of it on
// makes no more than one by the code before the tools, out of git (least of the twelve against least, or middle against middle,
// the engine's own answers being most of it and never nothing).
//
// Run: node tools/swg/tests/moveViewAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string) => console.log(`note ${what}`);
type Said = Record<string, number | boolean | null>;
const file = fileURLToPath(new URL('./moveViewAllocOwn.ts', import.meta.url));
const run = (...args: string[]) =>
  new Promise<Said>((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', '--min-semi-space-size=64', '--max-semi-space-size=64', file, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(`the allocation child exited ${code}: ${err.trim().split('\n').find((l) => /Error/.test(l)) ?? err.slice(-300)}`));
      else resolve(JSON.parse(out.trim().split('\n').pop() ?? '{}') as Said);
    });
  });
const KINDS = ['feet', 'climb', 'camera', 'graphs'] as const;
const all: Said[] = [];
for (let wave = 0; wave < 3; wave++) all.push(...(await Promise.all(KINDS.map((k, i) => run(k, (i + wave) % 2 ? 'old' : 'now')))));
const f = (v: number) => v.toFixed(3);
/** Under this, bytes a frame, nothing is made: the measure's own few objects over a window of 25,000 frames. */
const NOTHING = 0.15;
const PARTS = ['off', ...KINDS, 'all'] as const;
all.forEach((a, i) => {
  const tag = `process ${i + 1} of 12, ${KINDS[i % 4]} first`;
  const n = (k: string) => a[k] as number;
  ok(PARTS.every((k) => a[k] !== null && n(k) < NOTHING), `${tag}: ${PARTS.map((k) => `${k} ${f(n(k))}`).join(', ')} bytes a frame`);
  ok(a.none === true && KINDS.every((k) => n(`${k}Drew`) > 1e6) && a.dropped === 0, `${tag}: nothing made before the first was turned on, each then drawn on the canvas, no shape left out`);
  ok(n('control') >= n('all') + 8, `${tag}: and the measure sees a number made (${f(n('control'))} bytes a frame)`);
});
const olds = all.filter((a) => a.bodyOld !== null && a.body !== null);
if (olds.length < 6) note('no git history here: the body was not measured against the code before the tools');
else {
  const of = (k: string) => olds.map((a) => a[k] as number).sort((x, y) => x - y);
  const [now, old] = [of('body'), of('bodyOld')];
  const mid = (v: number[]) => v[v.length >> 1];
  ok(now[0] <= old[0] + 8 || mid(now) <= mid(old) + 8, `a whole frame of a body in a hang with every tool on makes ${f(now[0])} bytes at least and ${f(mid(now))} in the middle of the twelve, against ${f(old[0])} and ${f(mid(old))} by the code before the tools with none`);
  note(`every process, today with everything on then before: ${olds.map((a) => `${Math.round(a.body as number)}/${Math.round(a.bodyOld as number)}`).join(' ')}`);
}
console.log(`moveViewAlloc: ${checks} checks passed`);
