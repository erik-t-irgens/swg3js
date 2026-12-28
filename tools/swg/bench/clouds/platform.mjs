// The cloud bench's choices that differ by machine (4 December, the owner's "tests and benchmarks on my Mac without a claude
// agent"): where Chrome is, how a process the bench started is stopped, how much memory is free, which tar unpacks a base, which
// ports are free and where a run's folder goes. Every one takes its platform, its environment and its system calls as arguments
// (each defaulting to this machine's own), so `tools/swg/tests/benchPlatform.test.mjs` holds each choice with the platform stood
// in. The bench (`bench.mjs`), its driver (`driver.mjs`) and the machine's own bench (`here.mjs`) name no Windows path and no
// Windows command of their own: whatever is a platform's lives here.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { freemem } from 'node:os';
import net from 'node:net';
import path from 'node:path';

/** Ports that belong to the owner or to other sessions on his PC: never bound, never driven (the bench refuses them anywhere). */
export const FORBIDDEN_PORT = (p) => p === 5173 || p === 5194 || p === 5195 || p === 8787 || (p >= 5180 && p <= 5187) || p === 5190 || p === 5191 || (p >= 9970 && p <= 9981);

/** Where Chrome is looked for, in order, on `platform` (`CHROME` overrides them all; `findChrome`). */
export function chromeCandidates(platform = process.platform, env = process.env) {
  if (platform === 'win32') {
    // Windows' own environment names (any case on a real machine, as written here in a stood-in one).
    const pf = env.ProgramFiles ?? env.PROGRAMFILES ?? 'C:\\Program Files';
    const pf86 = env['ProgramFiles(x86)'] ?? env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)';
    const local = env.LOCALAPPDATA ?? env.LocalAppData ?? null;
    return [pf, pf86, local].filter(Boolean).map((root) => path.win32.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
  }
  if (platform === 'darwin') {
    const app = 'Google Chrome.app/Contents/MacOS/Google Chrome';
    return [`/Applications/${app}`, ...(env.HOME ? [path.posix.join(env.HOME, 'Applications', app)] : [])];
  }
  return ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/opt/google/chrome/chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'];
}

/**
 * The Chrome to start: `CHROME` when it is set (and there), else the first of the platform's places that is there. Throws in words
 * that name what was tried and how to point at another.
 */
export function findChrome({ platform = process.platform, env = process.env, exists = existsSync } = {}) {
  if (env.CHROME) {
    if (!exists(env.CHROME)) throw new Error(`CHROME is set to ${env.CHROME}, and nothing is there`);
    return env.CHROME;
  }
  const tried = chromeCandidates(platform, env);
  const hit = tried.find((p) => exists(p));
  if (!hit) throw new Error(`no Chrome found (tried ${tried.join(', ')}): set CHROME to its program's path`);
  return hit;
}

/**
 * Chrome's flags a platform wants besides the bench's own: on macOS the stand-in keychain (a fresh profile otherwise asks for the
 * keychain's "Chrome Safe Storage" in a window nobody is there to answer), on Linux the plain password store (the same with the
 * desktop's keyring); none on Windows.
 */
export function chromeFlags(platform = process.platform) {
  return platform === 'darwin' ? ['--use-mock-keychain'] : platform === 'linux' ? ['--password-store=basic'] : [];
}

/**
 * How a process the bench starts is spawned: on macOS and Linux in a process group of its own (`detached`), so that stopping it
 * stops its children too (Vite's builders, Chrome's helpers); on Windows plainly, its own children found by `ownDescendants`.
 */
export function spawnOptions(platform = process.platform) {
  return { detached: platform !== 'win32' };
}

/** What a process the bench starts may start in turn on Windows: Vite's node and esbuild, Chrome's helpers, a console's host. */
export const OWN_CHILD_NAMES = ['node.exe', 'chrome.exe', 'esbuild.exe', 'conhost.exe'];

/**
 * The processes under `root` that are its own, from rows of `{ pid, ppid, name, created }` (`created` in ms): every process whose
 * parent is `root` or one already taken, created no earlier than that parent, and named in `names`. Windows reuses process ids and
 * a process keeps its dead parent's id, so a walk by parent ids alone reaches processes nobody here started (13 December: a
 * runner's walk from a bench's id stopped 43 of the owner's, his shell, iCloud and Phone Link among them); a child is taken only
 * when it was created after the parent it names, so nothing older than the root, and nothing the root never could have started,
 * is ever reached. Nothing when the root is not among the rows.
 */
export function ownDescendants(root, rows, { names = OWN_CHILD_NAMES } = {}) {
  const top = rows.find((r) => r.pid === root);
  if (!top || !(top.created > 0)) return [];
  const taken = [];
  const seen = new Set([root]);
  const queue = [top];
  while (queue.length) {
    const p = queue.shift();
    for (const r of rows) {
      if (r.ppid !== p.pid || seen.has(r.pid)) continue;
      if (!(r.created >= p.created)) continue;
      if (!names.includes(String(r.name).toLowerCase())) continue;
      seen.add(r.pid);
      taken.push(r);
      queue.push(r);
    }
  }
  return taken;
}

/** Windows' process rows for `ownDescendants`: every process's id, parent's id, name and creation time in ms (0 where unread). */
export function windowsProcessRows(run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) {
  const ps = "$e=[datetime]'1970-01-01'; @(Get-CimInstance Win32_Process | ForEach-Object { $c = 0; if ($_.CreationDate) { $c = [int64](($_.CreationDate.ToUniversalTime() - $e).TotalMilliseconds) }; [pscustomobject]@{ pid = [int]$_.ProcessId; ppid = [int]$_.ParentProcessId; name = [string]$_.Name; created = $c } }) | ConvertTo-Json -Compress";
  const rows = JSON.parse(String(run('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps])).trim() || '[]');
  return Array.isArray(rows) ? rows : [rows];
}

/**
 * Stop processes by id on Windows only where each is still the one that was listed: its start time read again just before, and
 * stopped only when it matches the listed creation time to 2 ms, so an id that exited and was given to another process meanwhile
 * is left alone. No `taskkill /T`, no id stopped unchecked.
 */
export function windowsStopListed(list, run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) {
  const pairs = list.filter((r) => r.pid > 0 && r.created > 0).map((r) => `@(${r.pid | 0},${Math.round(r.created)})`);
  if (!pairs.length) return 0;
  const ps = `$e=[datetime]'1970-01-01'; $n = 0; foreach ($x in @(${pairs.join(',')})) { $p = Get-Process -Id $x[0] -ErrorAction SilentlyContinue; if ($p) { $t = ($p.StartTime.ToUniversalTime() - $e).TotalMilliseconds; if ([math]::Abs($t - $x[1]) -lt 2) { try { $p.Kill(); $n++ } catch {} } } }; $n`;
  try { return Number(String(run('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps])).trim()) || 0; } catch { return 0; }
}

/**
 * Stop a process the bench started (its `ChildProcess`), and what it started. A process whose exit node has already seen is gone,
 * and nothing is sent to its id, which may be another's by now. On Windows: its own children listed first (`ownDescendants` over
 * `rows()`), the process itself stopped through node's own handle to it (`child.kill`, never by its id), then the children listed,
 * each by `windowsStopListed`'s check. Elsewhere `signal` (SIGTERM, or SIGKILL for one that did not go) to its process group
 * (spawned `detached`), else to the process alone. Answers what it did: 'handle', 'group', 'process', or 'gone' when there was
 * nothing left to stop; and 'refused' for a bare id, which on Windows cannot be told from another process's.
 */
export function stopProcess(child, { platform = process.platform, kill = (p, s) => process.kill(p, s), signal = 'SIGTERM', rows = windowsProcessRows, stopListed = windowsStopListed } = {}) {
  if (!child || typeof child !== 'object') return child > 0 ? 'refused' : 'gone';
  const pid = child.pid;
  if (!(pid > 0)) return 'gone';
  if ((child.exitCode !== null && child.exitCode !== undefined) || (child.signalCode !== null && child.signalCode !== undefined)) return 'gone';
  if (platform === 'win32') {
    let own = [];
    try { own = ownDescendants(pid, rows()); } catch { /* unread: its children go when their pipes close */ }
    let sent = false;
    try { sent = child.kill(signal) !== false; } catch { /* gone */ }
    if (own.length) stopListed(own);
    return sent ? 'handle' : 'gone';
  }
  try { kill(-pid, signal); return 'group'; } catch { /* not a group of its own, or gone */ }
  try { kill(pid, signal); return 'process'; } catch { return 'gone'; }
}

/** Whether a process lives (`kill(pid, 0)`; a process another user owns answers EPERM and lives). */
export function alive(pid, kill = (p, s) => process.kill(p, s)) {
  try { kill(pid, 0); return true; } catch (e) { return !!e && e.code === 'EPERM'; }
}

/**
 * `vm_stat`'s free memory in bytes (macOS): the pages free, inactive and speculative, at the page size its first line gives. Node's
 * `os.freemem()` there counts the free pages alone, and macOS keeps most of what is not in use as inactive cache, so it reads a few
 * hundred megabytes on a machine with gigabytes to give. Null when the text is not `vm_stat`'s.
 */
export function vmStatFreeBytes(text) {
  const page = /page size of (\d+) bytes/.exec(text);
  if (!page) return null;
  const pages = (name) => { const m = new RegExp(`^Pages ${name}:\\s+(\\d+)`, 'm').exec(text); return m ? Number(m[1]) : 0; };
  const n = pages('free') + pages('inactive') + pages('speculative');
  return n > 0 ? n * Number(page[1]) : null;
}

/** `/proc/meminfo`'s MemAvailable in bytes (Linux), or null. */
export function meminfoAvailableBytes(text) {
  const m = /^MemAvailable:\s+(\d+)\s*kB/m.exec(text);
  return m ? Number(m[1]) * 1024 : null;
}

/**
 * Free memory in GB, read the way each platform means it, and how it was read: Windows' free virtual memory (the commit left, which
 * two game tabs once ran out of), macOS' free, inactive and speculative pages, Linux's MemAvailable; Node's own reading where those
 * cannot be had.
 */
export function freeMemory({ platform = process.platform, run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' }), readFile = (f) => readFileSync(f, 'utf8'), free = freemem } = {}) {
  const GB = 1073741824;
  try {
    if (platform === 'win32') {
      const kb = Number(String(run('powershell', ['-NoProfile', '-Command', '(Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory'])).trim());
      if (kb > 0) return { gb: (kb * 1024) / GB, how: 'free virtual memory (the commit left)' };
    } else if (platform === 'darwin') {
      const b = vmStatFreeBytes(String(run('vm_stat', [])));
      if (b) return { gb: b / GB, how: "vm_stat's free, inactive and speculative pages" };
    } else if (platform === 'linux') {
      const b = meminfoAvailableBytes(String(readFile('/proc/meminfo')));
      if (b) return { gb: b / GB, how: "/proc/meminfo's MemAvailable" };
    }
  } catch { /* fall through to Node's own */ }
  return { gb: free() / GB, how: "Node's os.freemem()" };
}

/**
 * What of the machine's power a timing leans on, each true, false or null where the platform does not say: running on its battery,
 * saving power, held back by its own heat. macOS says all three (`pmset`: its power source, `lowpowermode` or `powermode` 1, a CPU speed
 * limit under 100 or a thermal warning level), Windows whether it stands on a battery; elsewhere nothing is asked.
 */
export function powerState({ platform = process.platform, run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) } = {}) {
  const ask = (cmd, args) => { try { return String(run(cmd, args)); } catch { return ''; } };
  const out = { battery: null, saving: null, hot: null };
  if (platform === 'darwin') {
    const from = ask('pmset', ['-g', 'batt']);
    if (/'Battery Power'/.test(from)) out.battery = true;
    else if (/'AC Power'/.test(from)) out.battery = false;
    // (Only the settings in force are listed by `-g`; a Mac with three power modes says `powermode`, 1 the low one.)
    const mode = /^\s*(?:lowpowermode|powermode)\s+(\d+)/m.exec(ask('pmset', ['-g']));
    if (mode) out.saving = mode[1] === '1';
    const heat = ask('pmset', ['-g', 'therm']);
    const limit = /CPU_Speed_Limit\s*=\s*(\d+)/.exec(heat);
    const level = /thermal warning level\D*(\d+)/i.exec(heat);
    if (limit || level) out.hot = (limit !== null && Number(limit[1]) < 100) || (level !== null && Number(level[1]) > 0);
    else if (/no thermal warning level/i.test(heat)) out.hot = false;
  } else if (platform === 'win32') {
    const said = ask('powershell', ['-NoProfile', '-NonInteractive', '-Command', "$b = Get-CimInstance Win32_Battery; if ($b) { 'battery ' + [string](@($b)[0].BatteryStatus) } else { 'no battery' }"]);
    if (/no battery/.test(said)) out.battery = false;
    else { const m = /battery (\d+)/.exec(said); if (m) out.battery = m[1] === '1'; }
  }
  return out;
}

/** The browsers looked for by `openBrowsers`: the name a person knows, macOS' app and program, Windows' and Linux's program. */
const BROWSERS = [
  ['Chrome', /\/Google Chrome\.app\/Contents\/MacOS\/Google Chrome(?:\s|$)/, 'chrome.exe', /(?:^|\/)(?:google-chrome(?:-stable)?|chrome|chromium|chromium-browser)(?:\s|$)/],
  ['Edge', /\/Microsoft Edge\.app\/Contents\/MacOS\/Microsoft Edge(?:\s|$)/, 'msedge.exe', /(?:^|\/)(?:microsoft-edge|msedge)(?:\s|$)/],
  ['Brave', /\/Brave Browser\.app\/Contents\/MacOS\/Brave Browser(?:\s|$)/, 'brave.exe', /(?:^|\/)brave(?:\s|$)/],
  ['Safari', /\/Safari\.app\/Contents\/MacOS\/Safari(?:\s|$)/, null, null],
  ['Firefox', /\/Firefox\.app\/Contents\/MacOS\/firefox(?:\s|$)/, 'firefox.exe', /(?:^|\/)firefox(?:\s|$)/],
];
/**
 * The browsers open now, by the names a person knows: the game, or anything else a page draws, may be running in one while a bench
 * times the card. Only a browser's own program counts, never its helpers (`--type=`), nor one the system started ahead of its first
 * window. Null where the processes cannot be listed. Asked before the bench opens its own.
 */
export function openBrowsers({ platform = process.platform, run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }) } = {}) {
  let lines;
  try {
    lines = platform === 'win32'
      ? String(run('powershell', ['-NoProfile', '-NonInteractive', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe' OR Name='msedge.exe' OR Name='brave.exe' OR Name='firefox.exe'\" | ForEach-Object { $_.Name + ' ' + $_.CommandLine }"])).split(/\r?\n/)
      : String(run('ps', ['-axo', 'args='])).split('\n');
  } catch { return null; }
  const own = lines.filter((l) => l.trim() && !/--type=|-contentproc|--no-startup-window/.test(l));
  return BROWSERS.filter(([, mac, win, linux]) => own.some((l) => (platform === 'win32' ? win !== null && l.toLowerCase().startsWith(win) : platform === 'darwin' ? mac.test(l) : linux !== null && linux.test(l)))).map(([name]) => name);
}

/** What keeps the screen from going to sleep while process `pid` lives, as a program and its arguments: macOS' own `caffeinate`, which ends with that process; nothing elsewhere. */
export function keepAwake(platform = process.platform, pid = process.pid) {
  return platform === 'darwin' ? { cmd: 'caffeinate', args: ['-d', '-i', '-w', String(pid)] } : null;
}

/** The tar that unpacks a base taken out of git: Windows' own (Git's reads `A:` as a host, the testing lessons), else the system's. */
export function tarExe(platform = process.platform, env = process.env) {
  if (platform !== 'win32') return 'tar';
  return path.win32.join(env.SystemRoot ?? env.SYSTEMROOT ?? env.windir ?? 'C:\\Windows', 'System32', 'tar.exe');
}

/** Whether something listens on `port` on this machine's loopback. */
export function portBusy(port, host = '127.0.0.1') {
  return new Promise((res) => {
    const s = net.connect({ port, host });
    s.once('connect', () => { s.destroy(); res(true); });
    s.once('error', () => res(false));
  });
}

/** The first port from `start` that is neither the owner's nor another session's (`FORBIDDEN_PORT`) nor taken, nor in `skip`. */
export async function pickPort(start, { busy = portBusy, skip = [], tries = 400 } = {}) {
  for (let p = start, k = 0; k < tries && p < 65536; p++, k++) {
    if (FORBIDDEN_PORT(p) || skip.includes(p)) continue;
    if (!(await busy(p))) return p;
  }
  throw new Error(`no free port in the ${tries} from ${start}`);
}

/** A run's folder by default: `<home>/swg3js-bench/<date>-<hour><minute>-<machine>`, the machine's name made safe for a path. */
export function defaultOutDir({ home, now = new Date(), host = 'machine' }) {
  const z = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${z(now.getMonth() + 1)}-${z(now.getDate())}-${z(now.getHours())}${z(now.getMinutes())}`;
  const name = String(host).replace(/\.local$/i, '').replace(/[^A-Za-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '') || 'machine';
  return path.join(home, 'swg3js-bench', `${stamp}-${name}`);
}
