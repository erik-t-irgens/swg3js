// Movement wave 0, part 0f: what the creatures' slope tilt makes a frame (`slopeTiltAllocOwn.ts`), one body's frame as
// `Mobile.animate` runs it at the mid and far tiers out of doors, measured in twelve fresh processes a ground, six at a
// time, every process's every window asserted.
//
// What it holds. As shipped (the share and the most at nought) the tilt makes nothing a frame, and with the dials turned
// up a body standing still makes nothing either (its ground is read once). A walking body reads its ground about once each
// eighth of its length, and a read makes what the game's own ground read makes: on the game's own procedural terrain each
// read makes exactly what `groundUnder` alone makes at the same points (its answer and its two places handed to the terrain,
// and whatever the terrain's `heightAt` makes inside), which `Mobile.checkGround` already pays every fourth frame at these
// tiers; on a ground the compiler can build in, where the read alone makes nothing, the tilt's own call of it is cold (a
// read once in several runs), is not built in, and hands its two places and its answer across: 48 bytes a read, which on
// the terrain are the terrain's own call's. Node cannot load `mobile.ts` (its imports carry no extension), so the frame is
// the tilt's own, driven as `animate` drives it; `slopeTilt.test.ts` pins that wiring as text.
//
// Run: node tools/swg/tests/slopeTiltAlloc.test.ts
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
type Answer = Record<string, number | boolean | string>;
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
const n = (a: Answer, k: string) => a[k] as number;
const f = (x: number) => x.toFixed(2);
const NAMES = ['off', 'still', 'mid', 'far', 'read'];
/** The measure's own floor over a 60,000-frame window (`getHeapSpaceStatistics`' own read), a frame. */
const FLOOR = 0.05;
/** A read handed across a call it is not built into: its two places and its answer, 16 bytes each. */
const CALL = 48;

for (const mode of ['wave', 'terrain'] as const) {
  const all: Answer[] = [];
  for (let wave = 0; wave < 2; wave++) all.push(...(await Promise.all(Array.from({ length: 6 }, () => run('./slopeTiltAllocOwn.ts', FLAGS, [mode])))));
  for (let i = 0; i < all.length; i++) {
    const a = all[i];
    const tag = `${mode}, process ${i + 1} of 12`;
    ok(a.mode === mode && NAMES.every((k) => a[`${k}Clean`] === true), `${tag}: every measure had a window with no collection in it`);
    ok(n(a, 'off') < FLOOR && n(a, 'still') < FLOOR && n(a, 'stillReads') === 0, `${tag}: as shipped the tilt makes ${f(n(a, 'off'))} bytes a frame, and turned up a body standing still ${f(n(a, 'still'))}, reading nothing in the window`);
    ok(n(a, 'midReads') > 0 && n(a, 'farReads') > 0, `${tag}: a walking body read its ground in the window (${n(a, 'midReads')} reads at the mid tier, ${n(a, 'farReads')} at the far)`);
    if (mode === 'terrain') {
      const own = n(a, 'readPerRead');
      ok(
        Math.abs(n(a, 'midPerRead') - own) < 1 && Math.abs(n(a, 'farPerRead') - own) < 1,
        `${tag}: on the game's procedural terrain a read of the tilt's makes what the read alone makes (${f(n(a, 'midPerRead'))} and ${f(n(a, 'farPerRead'))} bytes a read at the mid and far tiers, the read alone ${f(own)}): ${f(n(a, 'mid'))} and ${f(n(a, 'far'))} bytes a frame walking`,
      );
    } else {
      ok(
        n(a, 'readPerRead') < FLOOR && n(a, 'midPerRead') <= CALL + 1 && n(a, 'farPerRead') <= CALL + 1,
        `${tag}: on a ground the compiler builds in the read alone makes ${f(n(a, 'readPerRead'))} bytes, and the tilt's cold call of it no more than its two places and its answer (${f(n(a, 'midPerRead'))} and ${f(n(a, 'farPerRead'))} bytes a read; ${f(n(a, 'mid'))} and ${f(n(a, 'far'))} a frame walking)`,
      );
    }
  }
  const least = (k: string) => Math.min(...all.map((a) => n(a, k)));
  const most = (k: string) => Math.max(...all.map((a) => n(a, k)));
  note(`${mode}, every process, bytes a frame: ${NAMES.map((k) => `${k} ${f(least(k))}..${f(most(k))}`).join('; ')}; bytes a read: mid ${f(least('midPerRead'))}..${f(most('midPerRead'))}, far ${f(least('farPerRead'))}..${f(most('farPerRead'))}, the read alone ${f(least('readPerRead'))}..${f(most('readPerRead'))}`);
}
console.log(`slopeTiltAlloc: ${checks} checks passed`);
