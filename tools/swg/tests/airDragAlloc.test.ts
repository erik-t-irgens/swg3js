// Movement wave 0, part 0b2: the air's drag makes nothing a frame. Jedi Academy's step with the dial on at 55 m/s in the
// air, on the ground and landing every other frame, with the dial off and the air dragging, and the split alone in a kept
// record, each measured in twelve fresh processes, six at a time (`airDragAllocOwn.ts`), every process's every window
// asserted; and the hook's frame with the hand over its pivot handed the move's level parts besides its lift (the rope's
// cut weighing all three, `grappleAllocOwn.ts above drag`), held as `grapple.test.ts` holds it without them.
//
// Run: node tools/swg/tests/airDragAlloc.test.ts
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
type Answer = Record<string, number | boolean>;
const run = (file: string, flags: string[], args: string[] = []) =>
  new Promise<Answer>((resolve, reject) => {
    const child = spawn(process.execPath, [...flags, fileURLToPath(new URL(file, import.meta.url)), ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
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
const FLAGS = ['--expose-gc', '--allow-natives-syntax', '--min-semi-space-size=64', '--max-semi-space-size=64'];
const all: Answer[] = [];
for (let wave = 0; wave < 2; wave++) all.push(...(await Promise.all(Array.from({ length: 6 }, () => run('./airDragAllocOwn.ts', FLAGS)))));
const n = (a: Answer, k: string) => a[k] as number;
const f = (x: number) => x.toFixed(2);
const NAMES = ['dragAir', 'dragGround', 'dragLand', 'offAir', 'split'];
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  const tag = `process ${i + 1} of 12`;
  ok(NAMES.every((k) => a[`${k}Clean`] === true) && a.airSplit === true, `${tag}: every measure had a window with no collection in it, and the air's frames took the split`);
  ok(NAMES.every((k) => n(a, k) < 0.05), `${tag}: with the drag on the step makes ${f(n(a, 'dragAir'))} bytes a frame in the air, ${f(n(a, 'dragGround'))} on the ground and ${f(n(a, 'dragLand'))} landing every other frame; with it off ${f(n(a, 'offAir'))} in the air; the split alone ${f(n(a, 'split'))}`);
}
const least = (k: string) => Math.min(...all.map((a) => n(a, k)));
const most = (k: string) => Math.max(...all.map((a) => n(a, k)));
note(`every process, bytes a frame: ${NAMES.map((k) => `${k} ${f(least(k))}..${f(most(k))}`).join('; ')}`);

// The hook's frame with the hand over its pivot, the move's level parts handed it besides the lift (three runs, one at a time).
for (let i = 0; i < 3; i++) {
  const over = (await run('./grappleAllocOwn.ts', ['--expose-gc', '--allow-natives-syntax'], ['above', 'drag'])) as unknown as { frames: number; made: number; scavenges: number; seen: { cut: number; held: number; slack: number }; attached: boolean };
  ok(
    over.attached && over.seen.cut > 0 && over.seen.held === 0 && over.seen.slack > 0 && over.scavenges === 0 && over.made < 0.2 * over.frames,
    `run ${i + 1} of 3: the hook's frame with the hand over its pivot and the move's level parts weighed with its lift (caught ${over.seen.cut}, slack ${over.seen.slack}, held up ${over.seen.held}): ${Math.max(0, over.made)} bytes over ${over.frames} frames (under 0.2 B a frame, ${over.scavenges} collections)`,
  );
}
console.log(`airDragAlloc: ${checks} checks passed`);
