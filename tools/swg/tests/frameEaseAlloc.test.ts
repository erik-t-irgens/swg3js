// Movement wave 0, part 0c: the exact eases make nothing a frame. The form alone (bare, guarded, and the spacewalk's halving)
// and the swim's tow, each measured in twelve fresh processes, six at a time (`frameEaseAllocOwn.ts`), every process's every
// window asserted. The camera (its orbit with the aim and the eye moving, its first person, a ship's chase and a cockpit
// seat) makes numbers a frame in three's calls before the part as after it, so it is measured beside 6546562's in the same
// processes at a sixtieth, where the two take one path to the bit, and today's least or its middle over the twelve may
// stand no higher than the old's.
// `Math.expm1`, `Math.log1p` and `Math.pow` hand back numbers: a call the compiler does not build in would make one each,
// and a control (a number handed back from a call kept out of the optimizer) shows the measure sees one made.
//
// Run: node tools/swg/tests/frameEaseAlloc.test.ts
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
// Every other process measures 6546562's camera first, so neither copy always meets the optimizer first.
for (let wave = 0; wave < 2; wave++) all.push(...(await Promise.all(Array.from({ length: 6 }, (_, i) => run('./frameEaseAllocOwn.ts', FLAGS, [(wave * 6 + i) % 2 === 1 ? 'old' : 'now'])))));
const n = (a: Answer, k: string) => a[k] as number;
const f = (x: number) => x.toFixed(2);
const OURS = ['swim', 'form'];
const CAM = ['orbit', 'first', 'chase', 'cockpit'];
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  const tag = `process ${i + 1} of 12`;
  ok(
    [...OURS, ...CAM].every((k) => a[`${k}Clean`] === true && a[`${k}Moved`] === true) && (a.old !== true || CAM.every((k) => a[`now60_${k}Clean`] === true && a[`old60_${k}Clean`] === true)),
    `${tag}: every measure had a window with no collection in it, and every frame did its work (the aim and the eye eased, the view at the eyes, the tow and the form written)`,
  );
  ok(OURS.every((k) => n(a, k) < 0.05), `${tag}: the exact form makes nothing: ${f(n(a, 'form'))} bytes a frame alone (bare, guarded and the spacewalk's halving), the swim's tow ${f(n(a, 'swim'))}`);
  ok(a.controlClean === true && n(a, 'control') >= 8, `${tag}: and the measure sees a number made: one handed back from a call kept out of the optimizer makes ${f(n(a, 'control'))} bytes a frame`);
  note(
    `${tag}: the camera at two rates, bytes a frame: ${CAM.map((k) => `${k} ${f(n(a, k))}`).join(', ')}${a.old === true ? ` (6546562's ${CAM.map((k) => f(n(a, `old_${k}`))).join(', ')}); at a sixtieth, today's ${CAM.map((k) => f(n(a, `now60_${k}`))).join(', ')} and 6546562's ${CAM.map((k) => f(n(a, `old60_${k}`))).join(', ')}` : ''}`,
  );
}
const least = (k: string) => Math.min(...all.map((a) => n(a, k)));
const most = (k: string) => Math.max(...all.map((a) => n(a, k)));
const median = (k: string) => {
  const v = all.map((a) => n(a, k)).sort((x, y) => x - y);
  return (v[5] + v[6]) / 2;
};
// The camera makes numbers a frame before the part and after it alike (three's calls it makes, whatever the optimizer
// inlines in a given process: a cockpit seat's one, an orbit's two to five). At a sixtieth today's camera takes the path
// 6546562's does to the bit (`frameEase.test.ts`), so a line of the part that made a number would raise both today's least
// and its middle by a number (16 bytes) over the old's: the check fails only where both stand above the old's (either at or
// under it passes). Which copy makes more changes from process to process, so this is a weak hold that can miss one number
// made; the form's own measure above, at the floor beside a control that shows 48, is the part's proof that it makes none.
if (all.every((a) => a.old === true)) {
  for (const k of CAM) {
    const nl = least(`now60_${k}`);
    const ol = least(`old60_${k}`);
    const nm = median(`now60_${k}`);
    const om = median(`old60_${k}`);
    ok(nl <= ol + 0.05 || nm <= om + 0.05, `the camera's ${k} at a sixtieth makes no more than 6546562's: least ${f(nl)} against ${f(ol)}, middle ${f(nm)} against ${f(om)} bytes a frame over the twelve`);
  }
  note(`6546562's camera at two rates, every process: ${CAM.map((k) => `${k} ${f(least(`old_${k}`))}..${f(most(`old_${k}`))}`).join('; ')}`);
} else note("6546562's camera could not be loaded out of git: today's camera is measured alone");
note(`every process, bytes a frame: ${[...OURS, ...CAM, 'control'].map((k) => `${k} ${f(least(k))}..${f(most(k))}`).join('; ')}`);
console.log(`frameEaseAlloc: ${checks} checks passed`);
