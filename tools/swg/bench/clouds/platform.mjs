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
 * stops its children too (Vite's builders, Chrome's helpers); Windows stops a tree by its own command instead.
 */
export function spawnOptions(platform = process.platform) {
  return { detached: platform !== 'win32' };
}

/**
 * Stop a process the bench started, and everything it started: Windows' `taskkill /T /F` on its tree; elsewhere SIGTERM to its
 * process group (spawned `detached`), else to the process alone. `signal` SIGKILL for a process that did not go. Answers what it
 * did: 'taskkill', 'group', 'process', or 'gone' when there was nothing left to stop.
 */
export function stopProcess(pid, { platform = process.platform, exec = execFileSync, kill = (p, s) => process.kill(p, s), signal = 'SIGTERM' } = {}) {
  if (!(pid > 0)) return 'gone';
  if (platform === 'win32') {
    try { exec('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); return 'taskkill'; } catch { return 'gone'; }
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
