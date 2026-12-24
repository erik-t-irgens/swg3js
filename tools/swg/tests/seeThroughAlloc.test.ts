// The see-through light's frame makes nothing: `seeThroughAllocOwn.ts` (its inputs written as the world writes them over a day
// and a night, with and without lighting fields, the floor and the overcast moving) run in twelve processes, two waves of six,
// each the least of three clean windows of 60,000 frames, every process asserted under 0.05 bytes a frame with no collection
// in its window (`testing.md`). Then the particles' own fill with the light (`seeThroughFillOwn.ts`, the game's own
// `ParticleEffects` playing effects of our own): each kind of batch takes what the rule says, to the bit, the console's list says
// the same, and in six fresh processes the additive batches' fill (no sort: the weather's lit by the rule, the world's not)
// makes no more with the light on than off, within 8 bytes a frame, where one number made a lit batch would be 16 and one a lit
// quad 128 here (the fill makes bytes of its own either way under node, the light's off as on: booked in the sky's ledger). One
// copy of this suite at a time: it starts its own processes.
//
// Run: node tools/swg/tests/seeThroughAlloc.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const file = fileURLToPath(new URL('./seeThroughAllocOwn.ts', import.meta.url));
const fillFile = fileURLToPath(new URL('./seeThroughFillOwn.ts', import.meta.url));
interface Answer {
  frames: number;
  made: number;
  scavenges: number;
  onFrames: number;
  alpha: number;
}
interface FillAnswer {
  cases: Record<string, { takes: string; quads: number; asTheRule: boolean }>;
  listed: { set: string; picture: string; takes: string }[];
  frames: number;
  batches: number;
  quads: number;
  unlit: { made: number; scavenges: number };
  lit: { made: number; scavenges: number };
}
const run = <T = Answer>(script = file) =>
  new Promise<T>((resolve, reject) => {
    const child = spawn(process.execPath, ['--expose-gc', '--allow-natives-syntax', script], { stdio: ['ignore', 'pipe', 'pipe'] });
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
const all: Answer[] = [];
for (let wave = 0; wave < 2; wave++) all.push(...(await Promise.all(Array.from({ length: 6 }, () => run()))));
ok(all.every((a) => a.onFrames > 0 && Number.isFinite(a.alpha)), 'each child worked the light in most of its frames (and with no lighting fields in the rest)');
for (let i = 0; i < all.length; i++) {
  const a = all[i];
  const per = Math.max(0, a.made) / a.frames;
  ok(a.scavenges === 0 && per < 0.05, `process ${i + 1} of 12: the see-through light's frame makes ${Math.max(0, a.made)} bytes over ${a.frames} frames (${per.toFixed(3)} a frame)${a.scavenges ? `, ${a.scavenges} collections in the cleanest window` : ''}`);
}

// ---- the particles' own fill with the light
const fills = await Promise.all(Array.from({ length: 6 }, () => run<FillAnswer>(fillFile)));
const f0 = fills[0];
const label: Record<string, string> = { smoke: 'alpha', room: 'as painted (in a room or a hull)', hull: 'as painted (in a room or a hull)', glow: 'as painted (named a glow)', spark: 'as painted (adds: the glow rule)', mod: 'as painted (modulates)', rain: 'weather', rainAdd: 'weather' };
for (const [id, c] of Object.entries(f0.cases)) ok(c.quads > 0 && c.asTheRule, `the fill: ${id}'s ${c.quads} quads take ${c.takes === 'painted' ? 'their painted colour as it stands' : `the ${c.takes} answer`}, to the bit`);
ok(Object.keys(label).every((id) => f0.listed.some((x) => x.picture === `particles/t_${id}.png` && x.takes === label[id])) && f0.listed.length === Object.keys(label).length, `the console's list says what the fill did, by the same rule (${f0.listed.map((x) => `${x.picture.slice(12, -4)}: ${x.takes}`).join('; ')})`);
for (let i = 0; i < fills.length; i++) {
  const a = fills[i];
  const more = (a.lit.made - a.unlit.made) / a.frames;
  ok(a.batches === 2 && a.lit.scavenges === 0 && a.unlit.scavenges === 0 && a.lit.made >= 0 && a.unlit.made >= 0 && more < 8, `process ${i + 1} of 6: the additive batches' fill (${a.quads} quads) ${a.frames} times makes ${a.lit.made} bytes with the light on and ${a.unlit.made} off (${more.toFixed(3)} a frame more: the light's own path makes no number a batch or a quad)`);
}
console.log(`\nseeThroughAlloc: ${checks} checks passed`);
