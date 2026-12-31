// What a bench needs to run by itself on anyone's machine, one copy for the machine's own bench (`here.mjs`) and the big storm's
// (`storm.mjs`): its folder and its log, the two locks, the processes it starts and how they end, what the machine and the build are,
// the wait for free memory, the browser's folder taken away again, and the page's own code that asks the card what it is and times a
// frame (`PAGE_TIME`, evaluated after `stand.js`). Nothing here names one machine: what differs by platform is `platform.mjs`'s.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { arch, constants, cpus, hostname, release, setPriority, tmpdir, totalmem } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { takeLock } from './gpuLock.mjs';
import { Children, sleep } from './driver.mjs';
import { FORBIDDEN_PORT, freeMemory, pickPort } from './platform.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The checkout the bench stands in. */
export const REPO = path.resolve(HERE, '../../../..');
/** The benches' own folder in the system's temporary one. */
export const SCRATCH = path.join(tmpdir(), 'swg3js-bench');

// ---- the page's own timing (installed after `stand.js`, `__bench`)
export const PAGE_TIME = `(() => {
  const D = window.__debug, B = window.__bench;
  const frames = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const q = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : null);
  // What the page and its card are: the adapter, the device pixels a CSS pixel, the canvas, the clouds' tier, the timer's caveat.
  // And the card's limits, every one: the adapter's, asked afresh (what this card could grant) as the game and three ask theirs (the
  // compatibility level), and beside them the game's own word on what its device was asked and granted (\`gpu().limits\`).
  B.limits = async () => { try { const a = await navigator.gpu?.requestAdapter({ featureLevel: 'compatibility' }); if (!a) return null; const o = {}; for (const k in a.limits) { const v = a.limits[k]; if (typeof v === 'number') o[k] = v; } return o; } catch { return null; } };
  B.machine = async () => { const g = D.gpu(); const c = document.querySelector('canvas'); const r = D.clouds().march?.pass?.reuse ?? {}; return { adapter: g.adapter ?? null, dpr: window.devicePixelRatio, css: [innerWidth, innerHeight], canvas: c ? [c.width, c.height] : null, cloudTier: r.tier ?? null, ua: navigator.userAgent, limits: await B.limits(), device: g.limits ?? null }; };
  // A lost device (macOS takes one away whose work for a frame runs too long): the game's own screen for it (\`deviceLost.ts\`) stands on the page.
  B.lost = () => { const e = document.querySelector('.device-lost'); return e ? (e.textContent || 'lost').slice(0, 400) : null; };
  // One reading: the frames' own spacing (animation frames, the display's refresh capping it), the main thread's frame, the
  // card's whole frame and each pass (\`gpu({ perf: { gpu } })\`, the clouds' passes summed frame by frame), and the clouds' map.
  B.time = async (n = 60, withMap = true) => {
    const e0 = D.gpu().gpuErrors?.count ?? 0;
    const stamps = [];
    let on = true;
    const tick = (t) => { stamps.push(t); if (on && stamps.length <= n) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    const g = await D.gpu({ perf: { frames: n, noCount: true, gpu: true, gpuFrames: n, sums: { clouds: ['chain: clouds.'] } } });
    on = false;
    const iv = [];
    for (let i = 1; i < stamps.length; i++) iv.push(stamps[i] - stamps[i - 1]);
    iv.sort((a, b) => a - b);
    let map = null;
    // (The light bake's own dispatches beside the map's: compute passes, which the card's frame of render passes never counts.)
    let bake = null;
    if (withMap) { try { const m = await D.clouds({ time: { frames: Math.max(8, n >> 1) } }); map = typeof m?.map?.medianMs === 'number' ? m.map.medianMs : null; bake = typeof m?.bake?.meanMs === 'number' ? m.bake.meanMs : null; } catch {} }
    const gp = g.gpu ?? {};
    const s = gp.sections ?? {};
    const sum = gp.sums?.clouds ?? null;
    const own = Object.entries(s).filter(([k]) => k.startsWith('chain: clouds.'));
    const c = D.clouds();
    const r = c.march?.pass?.reuse ?? {};
    const mt = g.mainThread ?? {};
    const p50 = q(iv, 0.5);
    return {
      card: gp.renderMs?.p50 ?? null, cardP95: gp.renderMs?.p95 ?? null, cardFrames: gp.renderMs?.n ?? 0,
      clouds: sum ? sum.p50 : own.length ? own.reduce((a, [, v]) => a + v, 0) : null, cloudsP95: sum?.p95 ?? null,
      // (The march by the program drawn: a hero storm's is named its own.)
      parts: { march: s['chain: clouds.march'] ?? s['chain: clouds.march-hero'] ?? s['chain: clouds.kept-march'] ?? s['chain: clouds.kept-march-hero'] ?? null, resolve: s['chain: clouds.resolve'] ?? null, motion: s['chain: clouds.motion'] ?? null, composite: s['chain: clouds.composite'] ?? null },
      map, bake, sections: s,
      interval: { p50, p95: q(iv, 0.95), n: iv.length }, fps: p50 > 0 ? Math.round(10000 / p50) / 10 : null,
      main: { p50: mt.frame?.p50 ?? null, p95: mt.frame?.p95 ?? null },
      coarse: gp.coarse ?? null, lost: gp.lost ?? null, why: gp.why ?? null,
      on: c.on, drew: c.march?.pass?.drewLast ?? null, mode: r.mode ?? null,
      // Where the clouds' giving way under load stood at the reading's end (its rung, the share of the display it draws the picture at, its last word).
      give: c.march?.give ? { on: c.march.give.on, level: c.march.give.level, rungs: c.march.give.rungs, picture: c.march.give.picture, last: c.march.give.last } : null,
      errors: (D.gpu().gpuErrors?.count ?? 0) - e0,
    };
  };
  return 'machine bench in';
})()`;

function gitSay(...a) { try { return execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } }

/** The machine the bench runs on, and the build it serves. */
export function machineSay() {
  return { host: hostname(), platform: process.platform, release: release(), arch: arch(), cpu: cpus()[0]?.model?.trim() ?? null, cores: cpus().length, memGb: Math.round(totalmem() / 1073741824), node: process.version };
}
export function buildSay() {
  return { head: gitSay('rev-parse', 'HEAD'), branch: gitSay('rev-parse', '--abbrev-ref', 'HEAD'), subject: gitSay('log', '-1', '--format=%s')?.slice(0, 160) ?? null, dirty: (gitSay('status', '--short', '--untracked-files=no') ?? '').split('\n').filter(Boolean).length };
}

/** The two ports a bench serves and drives on: those asked for by `--ports <vite>,<chrome>`, else the first free from 5196 and 9986. `fail` is told in words what is wrong with those asked for. */
export async function benchPorts(asked, fail) {
  const ports = asked ? String(asked).split(',').map(Number) : null;
  if (ports && (ports.length !== 2 || ports.some((p) => !Number.isInteger(p) || p < 1024))) fail('--ports wants <vite>,<chrome>');
  if (ports) for (const p of ports) if (FORBIDDEN_PORT(p)) fail(`port ${p} is not the bench's to take (the owner's and other sessions' ports are refused)`);
  const vite = ports ? ports[0] : await pickPort(5196);
  return [vite, ports ? ports[1] : await pickPort(9986, { skip: [vite] })];
}

/** A folder of the bench's own deleted, tried again for ten seconds (the browser holds its profile a moment after it has gone). Whether it is gone. */
export async function dropFolder(dir) {
  for (let i = 0; i < 10 && existsSync(dir); i++) { try { rmSync(dir, { recursive: true, force: true }); } catch { await sleep(1000); } }
  return !existsSync(dir);
}

/**
 * A run opened: its folder made, its log (`bench.log` and the terminal), its priority set under everything else's, and every way it can
 * end (its end, Ctrl+C, the terminal closed) stopping what it started and letting its locks go. `args` is the command line as
 * `parseArgs` answers it (`--lock`, `--chrome-lock`, `--cache`, `--mem-floor`, `--mem-wait`); `stopped` is awaited before a stopped run
 * leaves, for whatever else the bench must take away. (Opened once all that was asked for is known to be right: a refused command leaves
 * no folder behind.)
 */
export function openRun({ args, out, stopped = null }) {
  const cache = path.resolve(args.cache ? String(args.cache) : path.join(SCRATCH, 'cache'));
  const cardFile = path.resolve(args.lock ? String(args.lock) : process.env.SWG3JS_GPU_LOCK ?? path.join(SCRATCH, 'gpu.lock'));
  const chromeFile = path.resolve(args['chrome-lock'] ? String(args['chrome-lock']) : process.env.SWG3JS_CHROME_LOCK ?? path.join(SCRATCH, 'chrome.lock'));
  const memFloor = Number(args['mem-floor'] ?? 6);
  const memWait = Number(args['mem-wait'] ?? 3) * 60000;
  mkdirSync(out, { recursive: true });
  mkdirSync(path.dirname(cardFile), { recursive: true });
  mkdirSync(path.dirname(chromeFile), { recursive: true });
  const file = path.join(out, 'bench.log');
  /** The time of day by this computer's own clock. */
  const clock = () => new Date().toTimeString().slice(0, 8);
  /** A line on the terminal and in the log. */
  const log = (...m) => {
    const line = `${clock()} ${m.join(' ')}`;
    console.log(line);
    try { appendFileSync(file, line + '\n'); } catch { /* the folder went */ }
  };
  /** A line for the log alone. */
  const note = (...m) => { try { appendFileSync(file, `${clock()} ${m.join(' ')}\n`); } catch { /* the folder went */ } };
  try { setPriority(process.pid, constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not allowed */ }

  const children = new Children();
  let held = [];
  const letLocksGo = async () => { for (const l of held.splice(0)) { try { await l.release(); } catch { /* broken already */ } } };
  process.on('exit', () => children.stopAll());
  let leaving = false;
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => {
    // (One Ctrl+C can come twice, from the terminal and from npm: the second is the same one.)
    if (leaving) return;
    leaving = true;
    setTimeout(() => process.exit(130), 40000).unref();
    log(`stopped (${sig})`);
    children.stopAll();
    letLocksGo().then(() => stopped?.()).catch(() => {}).finally(() => process.exit(130));
  });
  const take = async (lockFile, opts) => { const l = await takeLock(lockFile, opts); held.push(l); return l; };

  return {
    out, cache, log, note, children, letLocksGo,
    /** The one lock every bench opens a browser under, and the one it times the card under; each held until `letGo`. */
    takeChrome: (owner) => take(chromeFile, { owner, ttlMs: 3 * 3600000, waitMs: 2 * 3600000, pollMs: 5000, log: (s) => log(s.replace(/^gpu lock/, 'chrome lock')) }),
    takeCard: (owner) => take(cardFile, { owner, ttlMs: 30 * 60000, waitMs: 2 * 3600000, log }),
    async letGo(lock) { await lock.release().catch(() => {}); held = held.filter((l) => l !== lock); },
    /** The wait for free memory before a browser opens; it goes on in the end, and says so. */
    async memoryGate(why) {
      const t0 = Date.now();
      let m = freeMemory();
      if (m.gb < memFloor) log(`memory before ${why}: ${m.gb.toFixed(1)} GB free (${m.how}), under the floor of ${memFloor}: waiting up to ${memWait / 60000} min`);
      while (m.gb < memFloor && Date.now() - t0 < memWait) { await sleep(10000); m = freeMemory(); }
      const under = m.gb < memFloor;
      log(`memory before ${why}: ${m.gb.toFixed(1)} GB free (${m.how}, floor ${memFloor})${under ? ': still under it, going on' : ''}`);
      return { freeGb: +m.gb.toFixed(1), how: m.how, waitedMs: Date.now() - t0, under };
    },
  };
}
