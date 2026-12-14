// The cloud bench off Windows (4 December, the owner's "tests and benchmarks on my Mac without a claude agent"): every choice that
// differs by machine (`tools/swg/bench/clouds/platform.mjs`) held with the platform stood in, so a Mac's and a Linux machine's are
// proved on this one: where Chrome is (and CHROME over it), how a process the bench started is stopped, how free memory is read,
// which tar unpacks a base, which ports are free, where a run's folder goes. Then the machine's own bench's report
// (`hereReport.mjs`) held to a made-up run, and its sources held to naming no Windows path or command of their own.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeCandidates, chromeFlags, defaultOutDir, findChrome, freeMemory, meminfoAvailableBytes, ownDescendants, pickPort, spawnOptions, stopProcess, tarExe, vmStatFreeBytes, windowsStopListed, FORBIDDEN_PORT } from '../bench/clouds/platform.mjs';
import { pageOf, readingOf, summarize, tierMedians, tierRows, wayMedians } from '../bench/clouds/hereReport.mjs';

let n = 0;
function ok(c, m) {
  if (!c) throw new Error(`FAIL: ${m}`);
  n++;
  console.log(`ok   ${m}`);
}
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BENCH = path.resolve(HERE, '../bench/clouds');

// ---- 1. Chrome's place
{
  const mac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const win = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const there = (set) => (p) => set.includes(p);
  ok(findChrome({ platform: 'darwin', env: { HOME: '/Users/x' }, exists: there([mac]) }) === mac, "macOS: Chrome is found in /Applications");
  ok(findChrome({ platform: 'darwin', env: { HOME: '/Users/x' }, exists: there(['/Users/x/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']) }) === '/Users/x/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', "macOS: or in the user's own Applications");
  ok(findChrome({ platform: 'win32', env: { ProgramFiles: 'C:\\Program Files' }, exists: there([win]) }) === win, "Windows: under Program Files");
  const local = 'C:\\Users\\x\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe';
  ok(findChrome({ platform: 'win32', env: { LOCALAPPDATA: 'C:\\Users\\x\\AppData\\Local' }, exists: there([local]) }) === local, 'Windows: or installed for the user alone');
  ok(findChrome({ platform: 'linux', env: {}, exists: there(['/usr/bin/chromium']) }) === '/usr/bin/chromium', 'Linux: google-chrome first, Chromium when that is what there is');
  ok(chromeCandidates('linux', {})[0] === '/usr/bin/google-chrome', "Linux's first place is google-chrome");
  ok(findChrome({ platform: 'darwin', env: { CHROME: '/opt/canary' }, exists: there(['/opt/canary', mac]) }) === '/opt/canary', 'CHROME overrides every platform place');
  let said = '';
  try { findChrome({ platform: 'darwin', env: { CHROME: '/nowhere' }, exists: there([mac]) }); } catch (e) { said = e.message; }
  ok(/CHROME is set to \/nowhere/.test(said), 'a CHROME that names nothing is refused in words, not passed over');
  said = '';
  try { findChrome({ platform: 'darwin', env: {}, exists: () => false }); } catch (e) { said = e.message; }
  ok(/no Chrome found/.test(said) && said.includes(mac) && /set CHROME/.test(said), 'no Chrome anywhere says where it looked and how to point at one');
  ok(chromeFlags('darwin').includes('--use-mock-keychain') && chromeFlags('linux').includes('--password-store=basic') && chromeFlags('win32').length === 0, "a fresh profile asks no keychain on macOS or Linux, and Windows' flags are the bench's own");
}

// ---- 2. stopping a process
{
  const calls = [];
  const kill = (pid, sig) => { calls.push(['kill', pid, sig]); };
  // A stand-in for node's ChildProcess: its id, whether node has seen it exit, and its own handle's kill.
  const childOf = (pid, { exitCode = null, signalCode = null, sends = true } = {}) => ({ pid, exitCode, signalCode, kill: (sig) => { calls.push(['handle', pid, sig]); return sends; } });
  // The owner's session as it stood on 13 December, much shortened: wininit (an old process), his shell and its helpers keep the
  // id of a parent long dead, and that id (4321) was given to the bench's Chrome. A walk by parent ids from 4321 reaches them all.
  const T = 1_765_600_000_000;
  const rows = [
    { pid: 4321, ppid: 900, name: 'chrome.exe', created: T },
    { pid: 5001, ppid: 4321, name: 'chrome.exe', created: T + 120 },
    { pid: 5002, ppid: 4321, name: 'chrome.exe', created: T + 130 },
    { pid: 5003, ppid: 5001, name: 'chrome.exe', created: T + 400 },
    { pid: 5004, ppid: 4321, name: 'conhost.exe', created: T + 5 },
    { pid: 7001, ppid: 4321, name: 'explorer.exe', created: T - 3_600_000 },
    { pid: 7002, ppid: 4321, name: 'iCloudDrive.exe', created: T - 3_500_000 },
    { pid: 7003, ppid: 7001, name: 'PhoneExperienceHost.exe', created: T - 3_400_000 },
    { pid: 7004, ppid: 4321, name: 'chrome.exe', created: T - 10 },
    { pid: 7005, ppid: 4321, name: 'SettingsApp.exe', created: T + 900 },
    { pid: 7006, ppid: 7005, name: 'node.exe', created: T + 950 },
  ];
  const mine = ownDescendants(4321, rows).map((r) => r.pid).sort().join(',');
  ok(mine === '5001,5002,5003,5004', `the bench's own children are those created after the process they name as parent, by a name it starts (${mine})`);
  ok(!ownDescendants(4321, rows).some((r) => r.pid >= 7000), 'never one older than its named parent (a reused id), nor one named otherwise, nor anything under those');
  ok(ownDescendants(4321, rows.filter((r) => r.pid !== 4321)).length === 0, 'and nothing at all when the root itself is not among the rows');
  let listed = null;
  const stopListed = (l) => { listed = l.map((r) => r.pid).sort().join(','); calls.push(['listed']); return l.length; };
  calls.length = 0;
  ok(stopProcess(childOf(4321), { platform: 'win32', kill, rows: () => rows, stopListed }) === 'handle', 'Windows stops the process through its own handle');
  ok(calls[0][0] === 'handle' && calls[0][1] === 4321 && !calls.some((c) => c[0] === 'kill'), 'sending no signal to its id');
  ok(listed === '5001,5002,5003,5004' && calls[1][0] === 'listed', 'then its own children listed before it was stopped, each by the check against reuse');
  calls.length = 0;
  listed = null;
  ok(stopProcess(childOf(4321, { exitCode: 1 }), { platform: 'win32', kill, rows: () => rows, stopListed }) === 'gone' && calls.length === 0 && listed === null, 'a process whose exit node has seen is gone: nothing is sent to its id, which may be another\'s, and nothing under it is walked');
  ok(stopProcess(childOf(4321, { signalCode: 'SIGTERM' }), { platform: 'darwin', kill }) === 'gone' && calls.length === 0, 'on every platform');
  ok(stopProcess(4321, { platform: 'win32', kill, rows: () => rows, stopListed }) === 'refused' && calls.length === 0, 'a bare id is refused: on Windows nothing tells it from another process\'s');
  ok(stopProcess(childOf(4321), { platform: 'win32', kill, rows: () => { throw new Error('no powershell'); }, stopListed }) === 'handle' && listed === null, 'with the rows unread, the process itself is still stopped by its handle, and nothing else');
  let ps = '';
  windowsStopListed([{ pid: 5001, created: T + 120 }, { pid: 0, created: T }, { pid: 5009, created: 0 }], (cmd, args) => { ps = `${cmd} ${args.join(' ')}`; return '1'; });
  ok(/Get-Process -Id \$x\[0\]/.test(ps) && /StartTime/.test(ps) && /-lt 2/.test(ps) && ps.includes(`@(5001,${T + 120})`) && !ps.includes('5009') && !/taskkill|\/T\b/.test(ps), 'the listed are stopped by id only after their start time is read again and matches, never by taskkill /T, and one with no creation time is not stopped');
  calls.length = 0;
  ok(stopProcess(childOf(4321), { platform: 'darwin', kill }) === 'group' && calls.length === 1 && calls[0][1] === -4321 && calls[0][2] === 'SIGTERM', 'macOS stops its process group (spawned detached) with SIGTERM');
  calls.length = 0;
  const noGroup = (pid, sig) => { calls.push(['kill', pid, sig]); if (pid < 0) { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; } };
  ok(stopProcess(childOf(4321), { platform: 'linux', kill: noGroup }) === 'process' && calls.map((c) => c[1]).join(',') === '-4321,4321', 'a process that leads no group is stopped alone');
  const gone = () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; };
  ok(stopProcess(childOf(4321), { platform: 'darwin', kill: gone }) === 'gone', 'one already gone is no error');
  ok(stopProcess(childOf(4321, { sends: false }), { platform: 'win32', kill, rows: () => [], stopListed }) === 'gone', 'nor on Windows');
  calls.length = 0;
  stopProcess(childOf(4321), { platform: 'darwin', kill, signal: 'SIGKILL' });
  ok(calls[0][2] === 'SIGKILL', 'and one that did not go is killed outright when asked');
  ok(stopProcess(childOf(0), { platform: 'darwin', kill }) === 'gone' && stopProcess(undefined, { platform: 'win32', kill }) === 'gone', 'a process never started is not stopped');
  ok(spawnOptions('darwin').detached === true && spawnOptions('linux').detached === true && spawnOptions('win32').detached === false, 'macOS and Linux start each process in a group of its own; Windows finds its own children by their creation times');
  const src = readFileSync(path.join(BENCH, 'platform.mjs'), 'utf8');
  ok(!/['"]\/T['"]/.test(src) && !/taskkill/.test(src.replace(/\/\/.*$|\/\*[\s\S]*?\*\/|^\s*\*.*$/gm, '')), 'platform.mjs runs no taskkill, with /T or without');
}

// ---- 3. free memory
{
  const vm = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                               20000.
Pages active:                            900000.
Pages inactive:                          380000.
Pages speculative:                        30000.
Pages throttled:                              0.
Pages wired down:                        250000.
Pages purgeable:                          10000.
`;
  const want = ((20000 + 380000 + 30000) * 16384) / 1073741824;
  ok(near(vmStatFreeBytes(vm), (20000 + 380000 + 30000) * 16384), "vm_stat's free, inactive and speculative pages at its own page size");
  const mac = freeMemory({ platform: 'darwin', run: (cmd) => { if (cmd !== 'vm_stat') throw new Error(cmd); return vm; }, free: () => 20000 * 16384 });
  ok(near(mac.gb, want) && /vm_stat/.test(mac.how), `macOS reads ${mac.gb.toFixed(2)} GB free by vm_stat`);
  ok(mac.gb > 6 && (20000 * 16384) / 1073741824 < 0.5, "where Node's own reading (the free pages alone) says under half a gigabyte, which once held the memory floor for good");
  const win = freeMemory({ platform: 'win32', run: (cmd, args) => { if (cmd !== 'powershell' || !args.join(' ').includes('FreeVirtualMemory')) throw new Error(cmd); return '16777216\r\n'; }, free: () => 0 });
  ok(near(win.gb, 16) && /virtual/.test(win.how), "Windows reads the commit left (FreeVirtualMemory's kilobytes)");
  const lin = freeMemory({ platform: 'linux', readFile: (f) => { if (f !== '/proc/meminfo') throw new Error(f); return 'MemTotal:       32000000 kB\nMemFree:         1000000 kB\nMemAvailable:    8388608 kB\n'; }, free: () => 0 });
  ok(near(lin.gb, 8) && /MemAvailable/.test(lin.how), "Linux reads /proc/meminfo's MemAvailable");
  ok(meminfoAvailableBytes('MemFree: 1 kB') === null && vmStatFreeBytes('not vm_stat') === null, 'text that is not theirs reads as nothing');
  const fallback = freeMemory({ platform: 'darwin', run: () => { throw new Error('no vm_stat'); }, free: () => 2 * 1073741824 });
  ok(near(fallback.gb, 2) && /freemem/.test(fallback.how), "and Node's own reading stands in where the platform's cannot be had, said so");
}

// ---- 4. tar, ports, the run's folder
{
  ok(tarExe('win32', { SystemRoot: 'C:\\Windows' }) === 'C:\\Windows\\System32\\tar.exe', "Windows unpacks with its own tar (Git's reads A: as a host)");
  ok(tarExe('win32', { SystemRoot: 'D:\\WIN' }) === 'D:\\WIN\\System32\\tar.exe', "found where that Windows keeps it");
  ok(tarExe('darwin', {}) === 'tar' && tarExe('linux', {}) === 'tar', "macOS and Linux use the system's tar");
  const busy = new Set([5196, 5197]);
  ok(await pickPort(5196, { busy: async (p) => busy.has(p) }) === 5198, 'the first free port past those taken');
  ok(await pickPort(5193, { busy: async () => false }) === 5193 && await pickPort(5194, { busy: async () => false }) === 5196, "never the owner's or another session's (5194, 5195 passed over)");
  ok(await pickPort(9970, { busy: async () => false }) === 9982 && FORBIDDEN_PORT(9981) && !FORBIDDEN_PORT(9986), 'nor the other sessions\' Chromes, 9970 to 9981');
  ok(await pickPort(9986, { busy: async () => false, skip: [9986] }) === 9987, 'nor a port already handed out');
  const at = new Date(2026, 11, 4, 15, 7);
  const mac = defaultOutDir({ home: '/Users/him', now: at, host: "Erik's MacBook-Pro.local" });
  ok(mac.replace(/\\/g, '/') === '/Users/him/swg3js-bench/2026-12-04-1507-Erik-s-MacBook-Pro', `the run's folder is in the home, named by date, time and machine (${mac})`);
  ok(path.basename(defaultOutDir({ home: 'C:\\Users\\x', now: at, host: '' })) === '2026-12-04-1507-machine', 'a machine with no name is still named');
}

// ---- 5. the report, from a made-up run
{
  const reading = (card, clouds, map, fps, extra = {}) => ({ card, cardP95: card * 1.1, clouds, map, fps, interval: { p50: 1000 / fps, p95: 1200 / fps }, main: { p50: 4 }, errors: 0, sections: { 'world': card - clouds - 1, 'chain: clouds.march': clouds * 0.8, 'chain: clouds.composite': clouds * 0.2, 'cascade 0': 1 }, ...extra });
  const results = {
    run: { started: '2026-12-04T15:07:00.000Z', host: 'mac', machine: { platform: 'darwin', release: '24.1', arch: 'arm64', cpu: 'Apple M2 Max', cores: 12, memGb: 32 }, build: { head: '0123456789abcdef', branch: 'claude/three-187', dirty: 0 }, size: [1584, 805], frames: 60, tiers: ['high', 'low'], waysTier: 'high', viewsTimed: 2, page: { dpr: 2, adapter: { vendor: 'apple', architecture: 'metal-3' }, coarse: "Apple's GPUs are coarse" }, timingMs: 600000, out: '/Users/him/swg3js-bench/x' },
    sessions: { high: {}, low: {} },
    views: {
      street: { world: 'tatooine', tiers: {
        high: { mode: 'foot', on: reading(10, 1, 0.2, 50), off: reading(8.5, null, null, 60), wayStart: 2, ways: { 0: reading(10, 0.8, 0.2, 52), 1: reading(10.4, 1.4, 0.2, 49), 2: reading(10, 1, 0.2, 50) } },
        low: { mode: 'foot', on: reading(6, 1, 0.2, 60), off: reading(4.6, null, null, 60) },
      } },
      'storm flight': { world: 'kashyyyk', tiers: {
        high: { mode: 'flight', on: reading(14, 3, 0.2, 40), off: reading(10.5, null, null, 55), wayStart: 1, ways: { 0: reading(13.5, 2.5, 0.2, 42), 1: reading(14, 3, 0.2, 40), 2: reading(15, 4, 0.2, 36) } },
      }, errors: { low: 'the page went' } },
    },
    tests: { ran: true, passed: true, suites: 915, ms: 1500000, failed: [], flaky: [], skipped: [] },
  };
  const r = readingOf(results.views.street.tiers.high.on);
  ok(near(r.gpu, 10.2) && near(r.cloudsAll, 1.2) && near(r.share, 1.2 / 10.2), "a reading's card takes the clouds' map beside the render passes, and the clouds' share is of both");
  const rows = tierRows(results, 'high');
  ok(rows.length === 2 && near(rows[0].saved, 10.2 - 8.5), 'each view a row at its tier, with what the clouds off saved');
  const low = tierRows(results, 'low');
  ok(low.length === 2 && low[1].error === 'the page went' && !low[1].on, 'a view that failed at a tier keeps its row and its words');
  const m = tierMedians(rows);
  ok(m.views === 2 && near(m.card, (10.2 + 14.2) / 2) && near(m.fps, 45), "a tier's medians over the views that stood");
  const w = wayMedians(results);
  ok(w.foot.views === 1 && w.flight.views === 1 && w.foot.start === 2 && w.flight.start === 1 && near(w.flight.ways[2].clouds, 4.2), 'the ways by the mode each view stands in, the way the game starts on marked');
  const text = summarize(results);
  ok(/Apple M2 Max/.test(text) && /metal-3/.test(text) && /coarse here/.test(text), 'the summary names the machine and its card, and says where the timer is coarse');
  ok(/High 1\.5, Ultra 2/.test(text), "and the render scale each tier draws at on this screen (a Retina's 2 lets High draw 1.5 of it)");
  ok(/^High\s+45/m.test(text) && /^Low\s+60/m.test(text), "a line a tier, the frames a second first");
  ok(/Rays on foot/.test(text) && /the raised budget\* 1\.20/.test(text) && /Rays in flight/.test(text) && /the skip\* 3\.20/.test(text), 'the ways on foot and in flight, the starting one starred');
  ok(near(m.leastFps, 40) && /^High\s+45.*\s40$/m.test(text), "beside each tier's medians the least frames a second of any view, which the median hides");
  ok(/Under 60 fps .*storm flight at High 40 fps \(main 4\.0, card 14\.2; off 55 fps\); street at High 50 fps/.test(text), 'and every view under 60, slowest first, with its main thread, its card and the clouds off');
  ok(/Missed: storm flight at Low: the page went/.test(text), 'what did not stand is said');
  ok(/Tests: 915 suites in 25\.0 min, all passed/.test(text), "and the tests' outcome");
  ok(text.split('\n').length < 30, `short enough to paste (${text.split('\n').length} lines)`);
  const html = pageOf(results);
  ok(html.startsWith('<!DOCTYPE html>') && html.includes('<h2>High</h2>') && html.includes('<h2>Low</h2>') && /chain: clouds\.march/.test(html), 'the page holds a table a tier, the ways, and each view\'s dearest passes');
  ok(!/<script|https?:\/\//.test(html), 'and opens from disk with no script and nothing fetched');
  const empty = summarize({ run: { tiers: ['high'] }, views: {} });
  ok(/no view stood/.test(empty) && /Tests: not run yet/.test(empty), 'a run that timed nothing still reads');
}

// ---- 6. the sources: no Windows path or command outside platform.mjs
{
  for (const f of ['here.mjs', 'driver.mjs', 'hereReport.mjs', 'costViews.mjs']) {
    const src = readFileSync(path.join(BENCH, f), 'utf8');
    ok(!/[A-Z]:[\\/]{1,2}[A-Za-z]/.test(src) && !/taskkill|powershell|\.exe\b|Program Files/.test(src), `${f} names no Windows path and runs no Windows command of its own`);
  }
  const bench = readFileSync(path.join(BENCH, 'bench.mjs'), 'utf8');
  ok(!/taskkill|powershell|chrome\.exe|System32/.test(bench), "the bench's own stopping, Chrome and tar go through platform.mjs too (its PC defaults for the locks and photos stay, as options)");
}

console.log(`\nbenchPlatform: ${n} checks passed`);
