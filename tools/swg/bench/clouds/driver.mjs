// The cloud bench's driver, shared by the bench (`bench.mjs`) and the machine's own bench (`here.mjs`): a Vite for a build, one
// visible Chrome driven through the DevTools protocol (a hidden tab freezes the game loop), the game booted into Mos Eisley at a
// quality tier, and a picture let settle by measurement. Whatever differs by machine (Chrome's place, how a process is stopped)
// is `platform.mjs`'s; nothing here names a path of one machine.
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setPriority, constants } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng } from '../../png.mjs';
import { frameChange, maskOf, settleStep } from './measure.mjs';
import { alive, chromeFlags, findChrome, portBusy, spawnOptions, stopProcess } from './platform.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const P = (p) => p.replace(/\\/g, '/');
const J = JSON.stringify;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Date.now();

/** The quality slider's tiers, left to right (`src/ui/qualityTiers.ts`' `TIER_NAMES`). */
export const TIERS = ['low', 'medium', 'high', 'ultra'];

/** The command line (`--name value` or `--name=value`; a bare `--name` is true). */
export function parseArgs(a) {
  const o = { _: [] };
  for (let i = 0; i < a.length; i++) {
    const k = a[i];
    if (!k.startsWith('--')) { o._.push(k); continue; }
    const eq = k.indexOf('=');
    if (eq > 2) { o[k.slice(2, eq)] = k.slice(eq + 1); continue; }
    const name = k.slice(2);
    const next = a[i + 1];
    if (next === undefined || next.startsWith('--')) o[name] = true;
    else { o[name] = next; i++; }
  }
  return o;
}

/** A promise, or an error in words when it takes longer than `ms` (its timer cleared either way). */
export function capped(p, ms, msg) {
  let timer;
  return Promise.race([p, new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(msg)), ms); })]).finally(() => clearTimeout(timer));
}

export async function waitHttp(url, capMs) {
  const t0 = now();
  while (now() - t0 < capMs) {
    try { const r = await fetch(url); if (r.ok) return now() - t0; } catch { /* not yet */ }
    await sleep(300);
  }
  throw new Error(`${url} did not answer in ${capMs / 1000} s`);
}

/** Every process a bench starts, stopped when it ends (each by its platform's way, `platform.mjs`' `stopProcess`). */
export class Children {
  constructor(platform = process.platform) { this.list = []; this.platform = platform; }
  add(c) { this.list.push(c); return c; }
  forget(c) { const i = this.list.indexOf(c); if (i >= 0) this.list.splice(i, 1); }
  /** One stopped now (and forgotten). */
  stop(c) { this.forget(c); return stopProcess(c, { platform: this.platform }); }
  /** Every one stopped now: synchronous, so it runs in an `exit` handler too. */
  stopAll() { for (const c of this.list.splice(0)) stopProcess(c, { platform: this.platform }); }
}

// ---- Vite
function writeViteConfig({ name, root, port, tree, cache }) {
  const file = path.join(cache, `vite-${name}.config.mjs`);
  const copy = P(root) !== P(tree);
  const fromTree = `
// A copy's bare imports and every relative import that leaves it resolve from the tree (read only).
const fromTree = {
  name: 'from-tree',
  enforce: 'pre',
  async resolveId(source, importer, opts) {
    if (!importer || source.startsWith('\\0') || source.startsWith('virtual:')) return null;
    const imp = importer.replace(/\\\\/g, '/').split('?')[0];
    if (!imp.startsWith(COPY)) return null;
    if (/^[a-zA-Z@]/.test(source) && !/^[a-zA-Z]:/.test(source)) return this.resolve(source, TREE + '/index.html', { ...opts, skipSelf: true });
    if (source.startsWith('.')) {
      const abs = path.resolve(path.dirname(imp), source.split('?')[0]).replace(/\\\\/g, '/');
      if (!abs.startsWith(COPY + '/src') && !fs.existsSync(abs)) return this.resolve(TREE + abs.slice(COPY.length), TREE + '/index.html', { ...opts, skipSelf: true });
    }
    return null;
  },
};
`;
  const text = `// Written by the cloud bench (tools/swg/bench/clouds/driver.mjs) for one run; never committed.
import fs from 'node:fs';
import path from 'node:path';
import base from ${J(P(path.join(tree, 'vite.config.ts')))};
const TREE = ${J(P(tree))};
const COPY = ${J(P(root))};
${copy ? fromTree : ''}
export default {
  ...base,
  root: COPY,
  publicDir: TREE + '/public',
  cacheDir: ${J(P(path.join(cache, `vite-${name}`)))},
  clearScreen: false,
  plugins: [${copy ? 'fromTree, ' : ''}...(base.plugins ?? [])],
  server: { ...(base.server ?? {}), host: '127.0.0.1', port: ${port}, strictPort: true, hmr: false, fs: { strict: false }, watch: { ignored: ['**/assets-private/**', '**/imports-private/**', '**/bakes-private/**', '**/node_modules/**', '**/public/**', '**/story-private/**', '**/.git/**'] } },
};
`;
  writeFileSync(file, text);
  return file;
}

/** A Vite serving `root` (the tree, or a copy taken out of git served with the tree's plugins and public folder) on `port`. */
export async function startVite({ name, root, port, tree, cache, out, log, children }) {
  if (await portBusy(port)) throw new Error(`port ${port} is already taken: refusing to start a Vite there`);
  mkdirSync(cache, { recursive: true });
  const cfg = writeViteConfig({ name, root, port, tree, cache });
  const logFile = path.join(out, `vite-${name}.log`);
  const child = spawn(process.execPath, [path.join(tree, 'node_modules', 'vite', 'bin', 'vite.js'), '--config', cfg], { cwd: tree, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, BROWSER: 'none' }, ...spawnOptions() });
  children.add(child);
  try { setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not allowed */ }
  child.stdout.on('data', (d) => appendFileSync(logFile, d));
  child.stderr.on('data', (d) => appendFileSync(logFile, d));
  const ms = await waitHttp(`http://127.0.0.1:${port}/`, 180000);
  log(`vite ${name} on ${port} (process ${child.pid}) answered in ${(ms / 1000).toFixed(1)} s`);
  return { child, port, url: `http://127.0.0.1:${port}/`, readyMs: ms };
}

// ---- Chrome, visible, one tab, through the DevTools protocol
export class Cdp {
  constructor(ws, size = [1584, 805]) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.sid = null; this.logs = []; this.W = size[0]; this.H = size[1];
    /** Why the page can answer nothing any more, in words (its window closed, its page broken down, the browser ended), or null while it can. */
    this.gone = null;
    ws.onclose = () => { this.gone ??= 'the browser has ended'; this.drop(() => true); };
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); if (m.error) p.reject(new Error(`${m.error.message} ${m.error.data ?? ''}`)); else p.resolve(m.result); return; }
      // (On macOS a browser outlives its last window, so its going is told by the page's own end and not by the browser's.)
      if (this.sid !== null && ((m.method === 'Target.detachedFromTarget' && m.params.sessionId === this.sid) || (m.method === 'Inspector.targetCrashed' && m.sessionId === this.sid))) {
        this.gone ??= m.method === 'Inspector.targetCrashed' ? 'its page broke down' : 'its window was closed';
        this.drop((p) => p.sid === this.sid);
        return;
      }
      if (m.method === 'Runtime.consoleAPICalled') this.note(`[${m.params.type}] ${m.params.args.map((a) => (a.value !== undefined ? String(a.value) : a.description ?? a.type)).join(' ').slice(0, 600)}`);
      else if (m.method === 'Runtime.exceptionThrown') this.note(`[exception] ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`.slice(0, 800));
      else if (m.method === 'Log.entryAdded') this.note(`[log:${m.params.entry.level}] ${m.params.entry.text.slice(0, 600)}`);
      // A leave prompt (the game asks before its page is left) would hold the navigation and every evaluation behind it: accept it.
      else if (m.method === 'Page.javascriptDialogOpening') { this.note(`[dialog ${m.params.type}] ${String(m.params.message).slice(0, 200)}: accepted`); this.send('Page.handleJavaScriptDialog', { accept: true }, m.sessionId ?? this.sid).catch(() => {}); }
    };
  }
  note(s) { this.logs.push(`${new Date().toTimeString().slice(0, 8)} ${s}`); if (this.logs.length > 4000) this.logs.splice(0, 1000); }
  /** Every question that waits and can have no answer any more, refused with why. */
  drop(which) { for (const [n, p] of [...this.pending]) if (which(p)) { this.pending.delete(n); p.reject(new Error(this.gone)); } }
  send(method, params = {}, sid = this.sid) {
    // (Asked of the page once it has gone, or of a browser that has ended: refused at once. A browser whose page alone has gone still answers for itself.)
    if (this.gone !== null && (sid || this.ws.readyState > 1)) return Promise.reject(new Error(this.gone));
    return new Promise((resolve, reject) => {
      const n = ++this.id;
      this.pending.set(n, { resolve, reject, sid });
      this.ws.send(J({ id: n, method, params, ...(sid ? { sessionId: sid } : {}) }));
    });
  }
  async ev(expr, capMs = 900000) {
    let timer;
    const cap = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`evaluate took over ${capMs / 1000} s: ${expr.slice(0, 80)}`)), capMs); });
    try {
      const r = await Promise.race([this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true }), cap]);
      if (r.exceptionDetails) throw new Error(`page: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`.slice(0, 1500));
      return r.result?.value;
    } finally { clearTimeout(timer); }
  }
  async png(file, scale = 1) {
    // Encoded for speed (still lossless): a full frame took some 0.3 s, five of them a still's every capture.
    const params = scale === 1 ? { format: 'png', optimizeForSpeed: true } : { format: 'png', optimizeForSpeed: true, clip: { x: 0, y: 0, width: this.W, height: this.H, scale } };
    const r = await this.send('Page.captureScreenshot', params);
    const buf = Buffer.from(r.data, 'base64');
    if (file) writeFileSync(file, buf);
    return buf;
  }
  async jpeg(file) {
    const r = await this.send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
    writeFileSync(file, Buffer.from(r.data, 'base64'));
  }
  async small() {
    const p = decodePng(await this.png(null, 0.25));
    return { w: p.width, h: p.height, d: p.rgba };
  }
}

/**
 * What runs before the game boots, in every document: the pointer lock never answered, Vite's sockets stood in for, one character
 * seeded on `planet`, at `pos` facing `heading` (with no place given, at the world's own arrival).
 */
export const earlyAt = (place) => `(() => {
  try { performance.setResourceTimingBufferSize(200000); } catch {}
  Element.prototype.requestPointerLock = function () { return new Promise(() => {}); };
  const Real = window.WebSocket;
  const Stand = function (url, protocols) {
    const p = Array.isArray(protocols) ? protocols : [protocols];
    if (p.includes('vite-hmr') || p.includes('vite-ping')) return { readyState: 0, send() {}, close() {}, addEventListener() {}, removeEventListener() {} };
    return protocols === undefined ? new Real(url) : new Real(url, protocols);
  };
  Stand.prototype = Real.prototype;
  Object.assign(Stand, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });
  window.WebSocket = Stand;
  try {
    const t = 1763500000000;
    localStorage.setItem('swg.characters', JSON.stringify([{ id: 'bench-clouds', name: 'Bench', species: 'human_male', class: 'jedi', appearance: { morphs: {}, values: {}, height: 1 }, outfit: [], ...${J(place)}, created: t, played: t }]));
  } catch {}
})();`;
/** The bench's own start: Mos Eisley. */
export const EARLY = earlyAt({ planet: 'tatooine', pos: [-4795.79, 5.1, -1371.7], heading: 6.458 });

/**
 * Chrome started on `port` with its own profile, one tab attached, the page held at `size` CSS pixels. `dpr` is the device pixels a
 * CSS pixel (1, the bench's, so two machines' pictures match), or 0 for the screen's own (a Mac's Retina 2, which every quality
 * tier's render scale is held under). A `size` of null holds the page at the whole screen Chrome stands on, asked of the browser itself,
 * in a smaller window: the page is drawn whole at that size whatever the window shows of it, and the terminal beside it stays in
 * sight. `early` is what runs before the game (`earlyAt`: which world the character starts on).
 */
export async function startChrome({ port, profile, size = [1584, 805], dpr = 1, log, children, early = EARLY }) {
  if (await portBusy(port)) throw new Error(`a browser already listens on ${port}: refusing to drive it`);
  const exe = findChrome();
  mkdirSync(profile, { recursive: true });
  const flags = [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', `--window-size=${size ? `${size[0] + 16},${size[1] + 95}` : '1100,760'}`, '--window-position=40,40', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--enable-unsafe-webgpu', '--enable-webgpu-developer-features', '--disable-dawn-features=timestamp_quantization', ...chromeFlags(), 'about:blank'];
  const child = spawn(exe, flags, { stdio: 'ignore', ...spawnOptions() });
  children.add(child);
  let version = null;
  for (let i = 0; i < 150 && !version; i++) { try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(200); } }
  if (!version) throw new Error(`no Chrome answered on ${port}`);
  // The listener on the port must be this Chrome (the testing lessons: a driver once evaluated in another session's tab).
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  const cdp = new Cdp(ws, size ?? undefined);
  const t = await cdp.send('Target.getTargets', {}, null);
  const page = t.targetInfos.find((x) => x.type === 'page');
  const att = await cdp.send('Target.attachToTarget', { targetId: page.targetId, flatten: true }, null);
  cdp.sid = att.sessionId;
  for (const m of ['Page.enable', 'Runtime.enable', 'Log.enable']) await cdp.send(m);
  // (Read before the page is held at anything, when it still answers for the real screen.)
  const screen = size ? null : await cdp.ev('({ width: screen.width, height: screen.height, dpr: devicePixelRatio })', 10000);
  if (screen && !(screen.width > 0 && screen.height > 0)) throw new Error("the browser does not say how large its screen is");
  const at = size ?? [screen.width, screen.height];
  cdp.W = at[0]; cdp.H = at[1];
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: at[0], height: at[1], deviceScaleFactor: dpr, mobile: false });
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: early });
  await cdp.send('Page.bringToFront');
  log(`chrome on ${port} (process ${child.pid}, ${version.Browser}), ${exe}, profile ${profile}`);
  return { cdp, child, profile, program: exe, version: version.Browser, size: at, screen };
}

/**
 * Chrome closed: asked to close, waited for, then stopped by its platform's way (and on macOS and Linux killed outright if even
 * that left it), and forgotten. A game page holds some 13 GB of commit, which neither a blank page nor a new tab gives back at once,
 * so each build or tier opens Chrome afresh on the same profile (its caches warm).
 */
export async function closeChrome(chrome, children) {
  if (!chrome) return;
  const { cdp, child } = chrome;
  const gone = child.exitCode !== null ? Promise.resolve() : new Promise((r) => child.once('exit', r));
  try { await capped(cdp.send('Browser.close', {}, null), 10000, 'Browser.close'); } catch { /* gone */ }
  try { await capped(gone, 15000, 'chrome exit'); } catch {
    stopProcess(child);
    try { await capped(gone, 5000, 'chrome stop'); } catch { if (process.platform !== 'win32' && alive(child.pid)) stopProcess(child, { signal: 'SIGKILL' }); }
  }
  children.forget(child);
  await sleep(1500);
}

const STAND_JS = readFileSync(path.join(HERE, 'stand.js'), 'utf8');

/**
 * A build loaded in the tab: navigated, played, the stand code in (`stand.js`, with `extra` after it), the quality tier set as a
 * player sets it (the Graphics page's Quality slider, its input and change events, its curtain waited out), the clouds on. The game
 * has `arriveMs` to stand in its world.
 */
export async function boot(cdp, url, name, { log, tier = 'high', extra = '', arriveMs = 600000 } = {}) {
  const t0 = now();
  await capped(cdp.send('Page.navigate', { url }), 60000, `${name}: the navigation to ${url} did not answer in a minute`);
  let clicked = false;
  for (;;) {
    if (now() - t0 > arriveMs) throw new Error(`${name}: the game did not arrive in ${Math.round(arriveMs / 60000)} min`);
    let st = null;
    try {
      st = await cdp.ev(`(() => { const s = document.querySelector('#start'); const p = document.querySelector('.cs-go .cs-play[data-act="play"]'); return { start: !!s && !s.classList.contains('hidden'), play: !!p && !!s && !s.classList.contains('hidden') && !s.classList.contains('is-busy'), loading: !!document.querySelector('#loading.on'), debug: typeof window.__debug === 'object' && typeof window.__debug.clouds === 'function', hidden: document.hidden }; })()`, 10000);
    } catch (e) { if (cdp.gone) throw e; /* else the page is between documents */ }
    if (st && st.play && !clicked) { await cdp.ev(`document.querySelector('.cs-go .cs-play[data-act="play"]').click(), 'clicked'`); clicked = true; }
    if (st && clicked && !st.start && !st.loading && st.debug) { if (st.hidden) log(`${name}: WARNING the tab says it is hidden`); break; }
    await sleep(250);
  }
  const arrived = now() - t0;
  await cdp.ev(STAND_JS);
  if (extra) await cdp.ev(extra);
  const want = TIERS.indexOf(tier);
  if (want < 0) throw new Error(`no quality tier "${tier}" (${TIERS.join(', ')})`);
  const tierSaid = await cdp.ev(`(async () => {
    const want = ${J(String(want))};
    const nav = document.querySelector('.menu-nav button[data-page="graphics"]');
    if (!nav) return { error: 'no menu nav' };
    nav.click(); document.querySelector('.gfx-tabs button[data-gfx-tab="picture"]')?.click();
    const el = document.querySelector('input[data-tier]');
    if (!el) { document.querySelector('.menu-nav button[data-page="main"]')?.click(); return { error: 'no tier slider' }; }
    const before = el.parentElement.querySelector('.value')?.textContent ?? el.value;
    if (el.value === want && before !== 'Custom') { document.querySelector('.menu-nav button[data-page="main"]')?.click(); return { before, after: before, changed: false }; }
    const same = el.value === want;
    el.value = want; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change'));
    // A thumb standing under Custom on the tier asked takes it by a click (a range moved nowhere sends no change).
    if (same) el.dispatchEvent(new Event('click'));
    document.querySelector('.menu-nav button[data-page="main"]')?.click();
    const t0 = performance.now(); let up = false;
    while (performance.now() - t0 < 300000) { const n = document.querySelector('.fx-notice')?.textContent ?? ''; if (n) up = true; if (!n && (up || performance.now() - t0 > 1500)) break; await new Promise((r) => setTimeout(r, 50)); }
    return { before, after: document.querySelector('input[data-tier]')?.parentElement?.querySelector('.value')?.textContent ?? null, changed: true, curtainMs: Math.round(performance.now() - t0) };
  })()`);
  // Step 6b: the clouds giving way under load held off, so every reading times the budgets as set (a hitch of the bench's own, a stand or
  // a settle, once lowered them for half a minute); `here.mjs` times them giving way in a reading of its own. A build before them ignores it.
  const on = await cdp.ev(`(async () => { __debug.god(true); __debug.weather(0); __debug.clouds({ tune: { give: { on: 0 } } }); return __bench.clouds(true, 240000); })()`);
  const st = await cdp.ev('__bench.state()');
  log(`${name}: arrived in ${(arrived / 1000).toFixed(1)} s on ${st.planet}, quality ${J(tierSaid)}, clouds on in ${on.ms} ms`);
  return { arrivedMs: arrived, tier: tierSaid, cloudsMs: on.ms, bootMs: now() - t0 };
}

/**
 * Small captures (a quarter size) about 150 ms apart, over the cloud's pixels (the twin's mask, else the frame), until the
 * picture stands, by `measure.mjs`'s `settleStep`: two captures running whose change against the capture three back is no
 * more than 1.3 times the change against the last (a converging history or a drift reads larger the longer the gap; a
 * stationary flicker does not), and whose change is either under the thresholds (`mean`, mean |ΔL*|, and `over2`, the share over
 * 2 L*) or at its floor, the clouds' own jitter, which a held history leaves at some 0.3 to 2 L* a pixel (the median of the
 * last three changes at least 0.85 of the three before); never before the fifth capture. Capped at `capMs`.
 */
export async function settlePixels(cdp, offSmall = null, { mean = 0.3, over2 = 0.5, capMs = 15000 } = {}) {
  const t0 = now();
  const back = [await cdp.small()];
  const state = {};
  let last = null;
  while (now() - t0 < capMs) {
    await sleep(150);
    const cur = await cdp.small();
    const mask0 = offSmall ? maskOf(cur, offSmall, 8) : null;
    const mask = mask0 && mask0.reduce((a, v) => a + v, 0) > 50 ? mask0 : null;
    last = frameChange(back[back.length - 1], cur, mask);
    const far = back.length >= 3 ? frameChange(back[back.length - 3], cur, mask) : null;
    settleStep(state, last, far, { mean, over2 });
    back.push(cur);
    if (back.length > 4) back.shift();
    if (state.done) break;
  }
  const ratio = state.ratio ?? null;
  return { ms: now() - t0, captures: state.n ?? 0, capped: !state.done, why: state.done ? state.why : null, meanAbs: last ? +last.meanAbs.toFixed(3) : null, over2: last ? +last.over2.toFixed(3) : null, ratio: ratio === null ? null : +ratio.toFixed(3) };
}
