// A frame with a far storm's card makes no numbers: the clouds' whole frame with one card laid and another being made (`cloudAllocOwn.ts` with its word
// `cards`: the run, the cards' step, their numbers for the card and their pieces), and the pass's (`cloudMarchAllocOwn.ts` with the same word: a piece
// drawn, the laying dispatched, the reaches), six processes of each, some at a time (`--at-once=N` for a busy PC), each under 0.05 bytes a frame over
// 60,000 with no collection in its window (`testing.md`: which calls the compiler builds in changes from run to run).
//
// Run: node tools/swg/tests/cloudCardsAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
interface Answer {
  frames: number;
  made: number;
  scavenges: number;
  drew?: number;
  cards?: number;
  seen?: boolean;
  rows?: number;
}
const run = (file: string): Promise<Answer> =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', fileURLToPath(new URL(file, import.meta.url)), 'cards'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      const line = out.trim().split('\n').pop() ?? '';
      if (code !== 0 || !line.startsWith('{')) reject(new Error(`the allocation child exited ${code}: ${err.trim().split('\n').find((l) => /Error/.test(l))?.trim() ?? line}`));
      else resolve(JSON.parse(line) as Answer);
    });
  });
const AT_ONCE = Math.max(1, Number(process.argv.find((a) => a.startsWith('--at-once='))?.slice(10) ?? 6));
const six = async (file: string): Promise<Answer[]> => {
  const all: Answer[] = [];
  while (all.length < 6) all.push(...(await Promise.all(Array.from({ length: Math.min(AT_ONCE, 6 - all.length) }, () => run(file)))));
  return all;
};
(await six('./cloudAllocOwn.ts')).forEach((a, i) => {
  const per = a.made / a.frames;
  ok(a.scavenges === 0 && a.made >= 0 && per < 0.05 && a.cards! >= 1 && a.drew! > 60_000, `process ${i + 1} of 6: the clouds' whole frame with a card laid and one being made makes ${a.made} bytes over ${a.frames} frames (${per.toFixed(3)} a frame), both in ${a.drew} of all its frames`);
});
(await six('./cloudMarchAllocOwn.ts')).forEach((a, i) => {
  const per = Math.max(0, a.made) / a.frames;
  ok(a.scavenges === 0 && per < 0.05 && a.seen === true && a.rows! > 20_000, `process ${i + 1} of 6: and the pass's, a piece drawn and the cards laid in every frame, ${Math.max(0, a.made)} bytes over ${a.frames} (${per.toFixed(3)} a frame)`);
});
console.log(`\ncloudCardsAlloc: ${checks} checks passed`);
