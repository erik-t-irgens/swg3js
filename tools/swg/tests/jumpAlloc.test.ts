// Movement wave 0, part 0b1: Jedi Academy's step makes nothing a frame. Before the mend it made its report afresh every step
// and called the builtin `Math.hypot` for two lengths, and the player handed it the Force pool in a record and a closure
// made every frame; each is measured here in its own fresh processes (`jumpAllocOwn.ts`, twelve of them, six at a time),
// the code before read out of git (59f8acc) and the builtin's share told apart by today's step with it put back. Every
// process's every window is asserted: today's step makes nothing in the air, on the ground or landing every other frame,
// under an analog command; and the landing's own fault (its report's field held null, then a number boxed each landing) is
// told apart by today's step with null put back.
//
// Run: node tools/swg/tests/jumpAlloc.test.ts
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
const file = fileURLToPath(new URL('./jumpAllocOwn.ts', import.meta.url));
type Answer = Record<string, number | boolean>;
const run = () =>
  new Promise<Answer>((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', '--min-semi-space-size=64', '--max-semi-space-size=64', file], { stdio: ['ignore', 'pipe', 'pipe'] });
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
// Twelve fresh processes, six at a time (an agent keeps to about six of its own).
const all: Answer[] = [];
for (let wave = 0; wave < 2; wave++) all.push(...(await Promise.all(Array.from({ length: 6 }, () => run()))));
const n = (a: Answer, k: string) => a[k] as number;
const f = (x: number) => x.toFixed(2);
const NAMES = ['todayAir', 'todayGround', 'todayLand', 'beforeAir', 'beforeGround', 'hypotAir', 'hypotGround', 'beforeGroundLiteral', 'nullLand'];
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  const tag = `process ${i + 1} of 12`;
  ok(NAMES.every((k) => a[`${k}Clean`] === true), `${tag}: every measure had a window with no collection in it`);
  ok(n(a, 'todayAir') < 0.05 && n(a, 'todayGround') < 0.05 && n(a, 'todayLand') < 0.05, `${tag}: today's step makes ${f(n(a, 'todayAir'))} bytes a frame in the air, ${f(n(a, 'todayGround'))} on the ground and ${f(n(a, 'todayLand'))} landing every other frame, under an analog command`);
}
const least = (k: string) => Math.min(...all.map((a) => n(a, k)));
const most = (k: string) => Math.max(...all.map((a) => n(a, k)));
// The faults, each as measured (the least of the twelve, so a process's own stray bytes are not counted as the step's).
const hypotGround = least('hypotGround') - most('todayGround');
const hypotAir = least('hypotAir') - most('todayAir');
const report = least('beforeAir') - most('hypotAir');
const literal = least('beforeGroundLiteral') - most('beforeGround');
ok(least('beforeAir') > 40 && least('beforeGround') > least('beforeAir'), `before (59f8acc) the step made ${f(least('beforeAir'))} to ${f(most('beforeAir'))} bytes a frame in the air and ${f(least('beforeGround'))} to ${f(most('beforeGround'))} on the ground: the fault, measured`);
ok(hypotAir > 8 && hypotGround > hypotAir, `of which the builtin's lengths (today's step with \`Math.hypot\` put back): ${f(hypotAir)} bytes a frame in the air (one length) and ${f(hypotGround)} on the ground (two)`);
ok(report > 40, `and the report made afresh every step: ${f(report)} bytes a frame`);
ok(literal > 40, `and the player's Force pool handed in a record and a closure made every frame: ${f(literal)} bytes more a frame (the literal's own text, out of the player as it stood)`);
// The landing (the fixer's find, part 0b1): the report's `landed` held null for none and a fraction on a landing, and a field
// that has held null boxes each fraction written to it. Begun as a fraction and below nought for none, it is written in place.
const nullLand = least('nullLand') - most('todayLand');
ok(nullLand > 6, `and the report's landing held null for none: ${f(nullLand)} bytes more a frame landing every other frame (${f(2 * nullLand)} a landing; today's step with null put back)`);
note(`every process, bytes a frame: ${NAMES.map((k) => `${k} ${f(least(k))}..${f(most(k))}`).join('; ')}`);
console.log(`jumpAlloc: ${checks} checks passed`);
