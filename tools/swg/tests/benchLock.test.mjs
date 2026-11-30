// The cloud bench's GPU lock (tools/swg/bench/clouds/gpuLock.mjs) under contention: two processes each take it three times
// and hold it, and no two holds overlap; a lock left by a process that is gone, and one past its expiry, are broken; a live
// one is waited out; a renewal keeps it and a release by another taker removes nothing. On a lock file of the test's own.
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir, hostname } from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
// BENCH_LOCK names another copy of the lock (a broken one, to prove the test fails when the lock does not hold).
const { takeLock, readLock } = await import(process.env.BENCH_LOCK ? pathToFileURL(process.env.BENCH_LOCK).href : '../bench/clouds/gpuLock.mjs');

const ME = fileURLToPath(import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A child: take the lock `rounds` times, hold it `holdMs`, print each hold's start and end.
if (process.argv[2] === '--child') {
  const [, , , file, tag, holdMs, rounds] = process.argv;
  for (let i = 0; i < Number(rounds); i++) {
    const h = await takeLock(file, { owner: `test ${tag}`, ttlMs: 60000, waitMs: 60000, pollMs: 15 });
    const a = Date.now();
    await sleep(Number(holdMs));
    const b = Date.now();
    await h.release();
    console.log(JSON.stringify({ tag, a, b, waited: h.waitedMs }));
    await sleep(5 + Math.random() * 20);
  }
  process.exit(0);
}

let failed = 0, passed = 0;
const check = (name, ok, said) => { if (ok) passed++; else { failed++; console.log(`FAIL ${name}: ${said}`); } };
const dir = mkdtempSync(path.join(tmpdir(), 'bench-lock-'));
const file = path.join(dir, 'gpu.lock');
const run = (tag, holdMs, rounds) => new Promise((res) => {
  const c = spawn(process.execPath, [ME, '--child', file, tag, String(holdMs), String(rounds)], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = '';
  c.stdout.on('data', (d) => (out += d));
  c.on('exit', (code) => res({ code, holds: out.split('\n').filter(Boolean).map((l) => JSON.parse(l)) }));
});

try {
  // ---- 1. two processes contending, three holds each of 300 ms: six holds, none overlapping
  {
    const [a, b] = await Promise.all([run('a', 300, 3), run('b', 300, 3)]);
    const holds = [...a.holds, ...b.holds].sort((x, y) => x.a - y.a);
    let overlap = 0;
    for (let i = 1; i < holds.length; i++) if (holds[i].a < holds[i - 1].b) overlap++;
    check('two processes: both ended well', a.code === 0 && b.code === 0, `${a.code} ${b.code}`);
    check('two processes: six holds', holds.length === 6, String(holds.length));
    check('two processes: no two holds overlap', overlap === 0, JSON.stringify(holds));
    check('two processes: someone waited', holds.some((h) => h.waited >= 200), JSON.stringify(holds.map((h) => h.waited)));
    check('the lock is gone after', !existsSync(file), 'left behind');
  }
  // ---- 2. a lock whose process is gone is broken at once
  {
    const gone = spawnSync(process.execPath, ['-e', 'process.exit(0)']).pid;
    writeFileSync(file, JSON.stringify({ owner: 'gone', pid: gone, host: hostname(), taken: new Date().toISOString(), expires: Date.now() + 600000 }));
    const said = [];
    const t0 = Date.now();
    const h = await takeLock(file, { owner: 'test stale', waitMs: 5000, pollMs: 20, log: (s) => said.push(s) });
    check('a dead holder: broken and taken at once', Date.now() - t0 < 2000 && said.some((s) => /broke gone's \(its process is gone\)/.test(s)), said.join(' | '));
    await h.release();
  }
  // ---- 3. a live holder past its expiry is broken too
  {
    writeFileSync(file, JSON.stringify({ owner: 'late', pid: process.pid, host: hostname(), taken: new Date().toISOString(), expires: Date.now() - 1000 }));
    const said = [];
    const h = await takeLock(file, { owner: 'test expired', waitMs: 5000, pollMs: 20, log: (s) => said.push(s) });
    check('an expired holder: broken', said.some((s) => /broke late's \(expired\)/.test(s)), said.join(' | '));
    // ---- 4. a renewal pushes the expiry on; a release by someone else's handle removes nothing
    const was = readLock(file).expires;
    await sleep(20);
    // (taken with the default 20 minutes: renewed for an hour)
    const renewed = await h.renew(60 * 60000);
    check('a renewal keeps the lock and pushes its expiry', renewed === true && readLock(file).expires > was && readLock(file).owner === 'test expired', JSON.stringify(readLock(file)));
    const other = { ...h };
    await h.release();
    check('released', !existsSync(file), 'still there');
    writeFileSync(file, JSON.stringify({ owner: 'someone', pid: process.pid, host: hostname(), taken: 'x', expires: Date.now() + 60000 }));
    const again = await other.release();
    check('a spent handle releases nothing of another holder', again === false && existsSync(file) && readLock(file).owner === 'someone', String(again));
    rmSync(file, { force: true });
  }
  // ---- 5. a live holder in another process is waited out, and the wait is said
  {
    const holder = run('holder', 1200, 1);
    await sleep(300);
    const said = [];
    const t0 = Date.now();
    const h = await takeLock(file, { owner: 'test waiter', waitMs: 10000, pollMs: 20, log: (s) => said.push(s) });
    const waited = Date.now() - t0;
    check('a live holder is waited out', waited >= 600 && h.waitedMs >= 600 && said.some((s) => /held by test holder/.test(s)), `${waited} ms: ${said.join(' | ')}`);
    await h.release();
    await holder;
  }
  // ---- 6. a wait that runs out says so
  {
    writeFileSync(file, JSON.stringify({ owner: 'forever', pid: process.pid, host: hostname(), taken: 'y', expires: Date.now() + 600000 }));
    let threw = null;
    try { await takeLock(file, { owner: 'test give up', waitMs: 300, pollMs: 20 }); } catch (e) { threw = e.message; }
    check('a wait past waitMs gives up in words', /still held by forever/.test(threw ?? ''), String(threw));
    rmSync(file, { force: true });
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(`benchLock: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
