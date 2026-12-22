// The movement tools make nothing in a frame: `moveToolsAllocOwn.ts` in twelve fresh processes, four at a time, every one
// asserted. With every tool off the loop's line is the old line's cost, nothing; slow motion, a held frame and a step make
// nothing; the top-out record makes nothing off, and nothing on through whole climbs (the hang, the climb, its fade, the
// hand-back and the seconds after), first turned on after a long warm-up without it, as in play; nor do the readers' longer
// answers. A number handed back from a call kept out of the optimizer shows in every process, so the measure sees one made. And
// a whole frame of a body in a hang makes no more than by the code before the tools, out of git (least of the twelve against
// least, and middle against middle, the engine's own answers being most of it and never nothing).
//
// Run: node tools/swg/tests/moveToolsAlloc.test.ts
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
const file = fileURLToPath(new URL('./moveToolsAllocOwn.ts', import.meta.url));
const run = (order: string) =>
  new Promise<Said>((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', '--min-semi-space-size=64', '--max-semi-space-size=64', file, order], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(`the allocation child exited ${code}: ${err.trim().split('\n').find((l) => /Error/.test(l)) ?? err.slice(-300)}`));
      else resolve(JSON.parse(out.trim().split('\n').pop() ?? '{}') as Said);
    });
  });
const all: Said[] = [];
for (let wave = 0; wave < 3; wave++) all.push(...(await Promise.all([0, 1, 2, 3].map((i) => run(i % 2 ? 'old' : 'now')))));
const f = (v: number) => v.toFixed(3);
/** Under this, bytes a frame, nothing is made: the measure's own few objects over a window of 42,000 frames and more. */
const NOTHING = 0.15;
const PARTS = ['loop', 'loopOld', 'slow', 'held', 'tapped', 'step', 'off', 'climb', 'lines'] as const;
all.forEach((a, i) => {
  const tag = `process ${i + 1} of 12`;
  const n = (k: string) => a[k] as number;
  ok(PARTS.every((k) => a[k] !== null && n(k) < NOTHING), `${tag}: ${PARTS.map((k) => `${k} ${f(n(k))}`).join(', ')} bytes a frame`);
  ok(a.guarded === true && a.stepped === true && a.none === true && n('climbs') > 100 && n('rows') > 600 && a.moments === 7, `${tag}: the question asked while slowed, the steps taken, nothing made before the record was turned on, and ${n('climbs')} climbs then kept, the last ${n('rows')} rows with its seven moments`);
  ok(n('control') >= 8, `${tag}: and the measure sees a number made (${f(n('control'))} bytes a frame)`);
});
const olds = all.filter((a) => a.bodyOld !== null && a.body !== null);
if (olds.length < 6) note('no git history here: the body was not measured against the code before the tools');
else {
  const of = (k: string) => olds.map((a) => a[k] as number).sort((x, y) => x - y);
  const [now, old] = [of('body'), of('bodyOld')];
  const mid = (v: number[]) => v[v.length >> 1];
  ok(now[0] <= old[0] + 8 || mid(now) <= mid(old) + 8, `a whole frame of a body in a hang makes ${f(now[0])} bytes at least and ${f(mid(now))} in the middle of the twelve, against ${f(old[0])} and ${f(mid(old))} by the code before the tools`);
  note(`every process, today then before: ${olds.map((a) => `${Math.round(a.body as number)}/${Math.round(a.bodyOld as number)}`).join(' ')}`);
}
console.log(`moveToolsAlloc: ${checks} checks passed`);
