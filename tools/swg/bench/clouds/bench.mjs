#!/usr/bin/env node
// The cloud bench (the GPU port's pass 3: one comparison tool for every later cloud wave and every checker). It serves a base
// taken out of git and a tree with their own Vites, stands the fixed views in one visible Chrome driven through the DevTools
// protocol (a hidden tab freezes the game loop), settles each by measurement, measures every frame with `measure.mjs`, times
// on request under the GPU lock, and writes a local page and `results.json`. The README's "The cloud bench" says how to run it.
//
//   node tools/swg/bench/clouds/bench.mjs --base <commit> --tree <path> --views V1,V2,strips --out <folder>
//        --ports <vite>[,<vite2>],<chrome> [--dials "@dials.json" | <json>] [--time [frames]] [--captures 5]
//        [--exposure auto|own|shared] [--cache <dir>] [--owner <name>] [--photos <file>] [--lock <file>] [--chrome-lock <file>] [--mem-floor 6]
//        [--settle 0.3,0.5] [--settle-cap 15] [--clock <s>] [--keep-png] [--keep-profile] [--only base|tree]
//        [--time-dials]   (with --time and --dials: each cost view on the tree timed again at once with the dials moved)
//        [--costs standard|storms|fair|both|far|jump|reach|flip]   (with --time: which cost views; the standard five, or step 3's stormy
//                     worlds at level 3, or Naboo's fair level 0 beside its storm deck, or the standard and the stormy; the empty-air jump's
//                     far storms (`far`, `reach`), or the standard, the stormy and the far together (`jump`), or those and the far storms
//                     again from a ship in flight mode (`flip`, the flight flip of 4 December))
//        [--wave <commit>]   (the wave side out of git too, in the tree's place: a snapshot handed to a checker)
//        [--base-from <an earlier run's folder>]   (with --base: the base's stills, strips and passes lent by an earlier run of
//                     the same base commit, clock, size, captures, exposure rule, bench code and view, its pictures copied in;
//                     the base is booted only to be timed (--time), since costs are fair only within one run)
//        [--check]   (with --time: the map held to its twin at each cost view, both slices where the build has two; without\n//                     --time, at every still, with the rain at the camera where the build reads it)
//   node tools/swg/bench/clouds/bench.mjs --remeasure --out <a finished run's folder>
import { spawn, execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, appendFileSync } from 'node:fs';
import { setPriority, constants, freemem, hostname } from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { decodePng } from '../../png.mjs';
import { frameChange, maskOf, settleStep } from './measure.mjs';
import { takeLock } from './gpuLock.mjs';
import { writePage, evaluateTargets } from './page.mjs';
import { measuresFor } from './measureJob.mjs';
import { baseFromMismatch, benchHashOf, takeBaseViews } from './baseFrom.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../../..');
const P = (p) => p.replace(/\\/g, '/');
const J = JSON.stringify;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Date.now();
/** A promise, or an error in words when it takes longer than `ms` (its timer cleared either way). */
function capped(p, ms, msg) {
  let timer;
  return Promise.race([p, new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(msg)), ms); })]).finally(() => clearTimeout(timer));
}

// ---- the command line (`--name value` or `--name=value`)
function parseArgs(a) {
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
const A = parseArgs(process.argv.slice(2));
if (A.help || !A.out || (!A.ports && !A.remeasure)) {
  const lines = readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1);
  console.log(lines.slice(0, lines.findIndex((l) => !l.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(A.help ? 0 : 2);
}

/**
 * The dials of `--dials`: `@file` (a JSON file, the form every shell hands on whole: Windows PowerShell 5.1 strips the double
 * quotes out of inline JSON given to a program, and reads a bare `@` as its splatting, so the README writes `--dials
 * "@dials.json"`) or the JSON itself where the shell passes it whole. A pair of single quotes round the value (cmd.exe hands
 * them on as typed) is taken off, and a file's byte-order mark (PowerShell's `Out-File`) too.
 */
function readDials(raw, fail) {
  let s = String(raw).trim();
  if (s.length > 1 && s.startsWith("'") && s.endsWith("'")) s = s.slice(1, -1);
  const file = s.startsWith('@') ? path.resolve(s.slice(1)) : null;
  if (file && !existsSync(file)) return fail(`--dials: no file ${file}`);
  const text = file ? readFileSync(file, 'utf8').replace(/^﻿/, '') : s;
  let v;
  try { v = JSON.parse(text); } catch (e) {
    return fail(`--dials: ${file ? `the file ${file}` : 'the inline dials'} did not read as JSON (${e.message}); the bench was handed ${J(text.slice(0, 160))}. ` +
      'Windows PowerShell 5.1 strips the double quotes out of inline JSON given to a program: write the dials to a file and pass it as --dials "@dials.json" (quoted, since a bare @ is PowerShell\'s splatting).');
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return fail(`--dials: wants an object of groups ({ "march": { ... }, "look": { ... } }), was handed ${J(v)}`);
  return v;
}
const OUT = path.resolve(A.out);
const CACHE = path.resolve(A.cache ?? path.join(OUT, 'cache'));
const TREE = path.resolve(A.tree ?? REPO);
const portsList = A.remeasure ? [0, 0] : String(A.ports).split(',').map(Number);
if (!A.remeasure && (portsList.length < 2 || portsList.some((p) => !Number.isInteger(p) || p < 1024))) fail('--ports wants <vite>[,<vite2>],<chrome>');
const CHROME_PORT = portsList[portsList.length - 1];
const VITE_PORTS = portsList.slice(0, -1);
// Ports that belong to the owner or to other sessions: never bound, never driven.
const FORBIDDEN = (p) => p === 5173 || p === 5194 || p === 5195 || p === 8787 || (p >= 5180 && p <= 5187) || p === 5190 || p === 5191 || (p >= 9970 && p <= 9981);
for (const p of portsList) if (FORBIDDEN(p)) fail(`port ${p} is not the bench's to take (the owner's and other sessions' ports are refused)`);
const MEM_FLOOR = Number(A['mem-floor'] ?? 6);
const [SETTLE_MEAN, SETTLE_OVER2] = String(A.settle ?? '0.3,0.5').split(',').map(Number);
const SETTLE_CAP = Number(A['settle-cap'] ?? 15) * 1000;
const PHOTOS = path.resolve(A.photos ?? process.env.SWG3JS_BENCH_PHOTOS ?? 'A:/swg3js/port/bench/photos.local.json');
const LOCK = path.resolve(A.lock ?? process.env.SWG3JS_GPU_LOCK ?? 'A:/swg3js/port/scratch/gpu.lock');
// The Chrome lock (30 Nov): one game Chrome from any bench at a time. A game page holds some 13 GB of commit and this machine's
// headroom was under two pages' worth, while the memory floor is read before a page grows: two benches opening together both
// passed it, then ran out and lost their graphics devices mid-run. Taken before the floor is read, held while the Chrome is
// open (renewed each view), let go when it closes; broken at once when its bench's process is gone (gpuLock.mjs). Always taken
// before the GPU lock, never while holding it, so two benches cannot wait on each other.
const CHROME_LOCK = path.resolve(A['chrome-lock'] ?? process.env.SWG3JS_CHROME_LOCK ?? 'A:/swg3js/port/scratch/chrome.lock');
const TIME_FRAMES = A.time === undefined ? 0 : A.time === true ? 120 : Number(A.time);
const DIALS = A.dials ? readDials(A.dials, fail) : null;
// Captures of each settled still (and strip frame) measured, each measure their median: 5 by default, 1 to 9. The fur's own
// flicker moves the wave's specks at V2's right mid heap from 0 to 14.5 per 1,000 boundary px from one capture to the next
// (20 captures over four runs, median 5.8, a third of them under the line of 4): a single capture read either side of the line.
const CAPTURES = Math.max(1, Math.min(9, Math.round(Number(A.captures ?? 5)) || 5));
// Between captures: with the capture's own time, some 15 to 20 frames apart, so the clouds' own jitter through the history is
// sampled afresh.
const CAPTURE_GAP = 100;
// One exposure for both builds: 'auto' (the passes and a view whose `exposure` says 'shared'), 'own' (none), 'shared' (all).
const EXPOSURE = A.exposure === undefined || A.exposure === true ? 'auto' : String(A.exposure);
if (!['auto', 'own', 'shared'].includes(EXPOSURE)) fail(`--exposure wants auto, own or shared, not ${EXPOSURE}`);
const VIEWS_DOC = JSON.parse(readFileSync(path.join(HERE, 'views.json'), 'utf8'));
const CLOCK = Number(A.clock ?? VIEWS_DOC.clock ?? 1795988000);
const W = 1584, H = 805;

function fail(msg) { console.error(`bench: ${msg}`); process.exit(2); }
mkdirSync(OUT, { recursive: true });
mkdirSync(CACHE, { recursive: true });
const LOG = path.join(OUT, 'bench.log');
function log(...m) {
  const line = `${new Date().toISOString().slice(11, 19)} ${m.join(' ')}`;
  console.log(line);
  try { appendFileSync(LOG, line + '\n'); } catch { /* the folder went */ }
}
try { setPriority(process.pid, constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not allowed */ }

// ---- the views asked for (ids or groups), in world order so each world is travelled to once
const WORLD_ORDER = ['tatooine', 'naboo', 'endor', 'kashyyyk', 'lok'];
function selectViews(list) {
  const want = String(list).split(',').map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const w of want) {
    const hit = VIEWS_DOC.views.filter((v) => v.id === w || (v.groups ?? []).includes(w));
    if (!hit.length) fail(`no view or group "${w}" in views.json`);
    for (const v of hit) if (!out.includes(v)) out.push(v);
  }
  const rank = (v) => { const i = WORLD_ORDER.indexOf(v.world); return i < 0 ? 99 : i; };
  return out.map((v, i) => [v, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([v]) => v);
}
const VIEWS = A.views ? selectViews(A.views) : TIME_FRAMES ? [] : selectViews('V');

// The cost views (W2a's: the street, the open view at dusk, flight inside six layers at three held moments).
const COSTS_STANDARD = [
  { id: 'street', world: 'tatooine', at: { swg: [3351, -5001] }, stack: 'start', level: 2, hour: 'noon', lowDeg: 3, camera: { look: [1.2, -0.42] } },
  { id: 'open dusk', world: 'tatooine', at: { swg: [3351, -5001] }, stack: 'six', level: 0, hour: 'dusk', lowDeg: 3, camera: { face: 'sun', up: 6.88, fov: 60, raise: 60 } },
  ...[1795988000, 1795988600, 1795990000].map((t) => ({ id: `flight ${t}`, world: 'tatooine', at: { swg: [3351, -5001] }, stack: 'six', level: 0, hour: 'noon', lowDeg: 3, ship: true, clock: t, camera: { face: 'away', up: 2.86, fov: 60, raise: 3000 } })),
];
// Pass 3's step 3 (storms): stormy cost views (`--costs storms`, or `both` after the standard ones): each world's own start at a
// level SWG thunders at, reached at once, from the ground looking up into the sky and in flight at 3 km. Kashyyyk's low deck holds
// three types (its storms a deck of their own since step 3), Dantooine's lays cumulonimbus in its own deck, Naboo has a free slot.
const COSTS_STORMS = [
  ...['kashyyyk', 'dantooine', 'naboo'].flatMap((w) => [
    { id: `${w} storm ground`, world: w, at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, camera: { face: 'away', up: 12, fov: 60, raise: 2 } },
    { id: `${w} storm flight`, world: w, at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, ship: true, camera: { face: 'away', up: 2.86, fov: 60, raise: 3000 } },
  ]),
];
// Pass 3's step 3: a world's fair level beside a storm deck that lays nothing there (Naboo at level 0), `--costs fair`.
const COSTS_FAIR = [
  { id: 'naboo fair ground', world: 'naboo', at: null, stack: 'start', level: 0, levelNow: true, hour: 'noon', lowDeg: 3, camera: { face: 'away', up: 12, fov: 60, raise: 2 } },
  { id: 'naboo fair flight', world: 'naboo', at: null, stack: 'start', level: 0, levelNow: true, hour: 'noon', lowDeg: 3, ship: true, camera: { face: 'away', up: 2.86, fov: 60, raise: 3000 } },
];
// Pass 3's step 3, part 2: one storm stood by the stand's `storm` key (a build before it ignores the key, so the base's same views stand
// no storm): 40 km off on the horizon from the ground, and overhead, mature, in the Towers stack (cumulus and cumulonimbus, `--costs stood`).
const COSTS_STOOD = [
  { id: 'storm 40 km', world: 'tatooine', at: { swg: [3351, -5001] }, stack: 'towers', level: 0, hour: 'noon', lowDeg: 3, storm: { at: [0, 40000], age: 0.35 }, camera: { face: 'away', up: 3, fov: 60, raise: 2 } },
  { id: 'storm overhead', world: 'tatooine', at: { swg: [3351, -5001] }, stack: 'towers', level: 0, hour: 'noon', lowDeg: 3, storm: { at: [0, 0], age: 0.35 }, camera: { face: 'away', up: 45, fov: 60, raise: 2 } },
];
// The empty-air jump (3 December): far storms, one stood by the stand's `storm` key 45 and 65 km ahead (the view faces away from the sun,
// north at the bench's clock on both worlds), mature, from 4 km over Kashyyyk at level 3 (inside its low deck's band, where the march's
// 64 and 128 steps ended before them) and from 120 m over Dantooine's arrival at level 3 (`--costs far`); `--costs jump` the standard
// five, the stormy worlds and these; `--costs reach` the far storms alone (timed at another storm reach by a snapshot's own start).
const COSTS_FAR = [
  ...[45000, 65000].flatMap((d) => [
    { id: `kashyyyk storm ${d / 1000} km from 4 km`, world: 'kashyyyk', at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, storm: { at: [0, d], age: 0.35 }, camera: { face: 'away', up: 4, fov: 60, raise: 4000 } },
    { id: `dantooine storm ${d / 1000} km ground`, world: 'dantooine', at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, storm: { at: [0, d], age: 0.35 }, camera: { face: 'away', up: 8, fov: 60, raise: 120 } },
  ]),
];
// The flight flip (4 December): the same far storms from a ship, in flight mode (from 4 km inside Kashyyyk's deck, from 6 km inside
// Dantooine's), where a build since the flip takes its flight way (the skip, to start) and on foot its raised budget; `--costs flip` the
// standard five, the stormy worlds, the far storms on foot and these.
const COSTS_FAR_FLIGHT = [
  ...[45000, 65000].flatMap((d) => [
    { id: `kashyyyk storm ${d / 1000} km from 4 km in flight`, world: 'kashyyyk', at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, ship: true, mode: 'flight', storm: { at: [0, d], age: 0.35 }, camera: { face: 'away', up: 4, fov: 60, raise: 4000 } },
    { id: `dantooine storm ${d / 1000} km from 6 km in flight`, world: 'dantooine', at: null, stack: 'start', level: 3, levelNow: true, hour: 'noon', lowDeg: 3, ship: true, mode: 'flight', storm: { at: [0, d], age: 0.35 }, camera: { face: 'away', up: 3, fov: 60, raise: 6000 } },
  ]),
];
const COSTS = A.costs === 'storms' ? COSTS_STORMS : A.costs === 'fair' ? COSTS_FAIR : A.costs === 'stood' ? COSTS_STOOD : A.costs === 'both' ? [...COSTS_STANDARD, ...COSTS_STORMS] : A.costs === 'far' || A.costs === 'reach' ? COSTS_FAR : A.costs === 'jump' ? [...COSTS_STANDARD, ...COSTS_STORMS, ...COSTS_FAR] : A.costs === 'flip' ? [...COSTS_STANDARD, ...COSTS_STORMS, ...COSTS_FAR, ...COSTS_FAR_FLIGHT] : COSTS_STANDARD;

// ---- the local config: his photos and the reference library by view (never committed)
let PHOTO_CFG = { views: {}, boxes: 'A:/swg3js/port/scratch/voxel-photos/boxes.json' };
if (existsSync(PHOTOS)) PHOTO_CFG = { ...PHOTO_CFG, ...JSON.parse(readFileSync(PHOTOS, 'utf8')) };
else log(`no local photos config at ${PHOTOS}: the page shows no photos`);

// ---- children: every process the bench starts is stopped when it ends
const children = [];
function stopAll() {
  for (const c of children.splice(0)) {
    try { if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { stdio: 'ignore' }); else c.kill('SIGTERM'); } catch { /* gone */ }
  }
}
process.on('exit', stopAll);
process.on('SIGINT', () => { log('interrupted'); stopAll(); process.exit(130); });

function portBusy(port) {
  return new Promise((res) => {
    const s = net.connect({ port, host: '127.0.0.1' });
    s.once('connect', () => { s.destroy(); res(true); });
    s.once('error', () => res(false));
  });
}
async function waitHttp(url, capMs) {
  const t0 = now();
  while (now() - t0 < capMs) {
    try { const r = await fetch(url); if (r.ok) return now() - t0; } catch { /* not yet */ }
    await sleep(300);
  }
  throw new Error(`${url} did not answer in ${capMs / 1000} s`);
}

/** Free memory in GB: Windows' free virtual memory (the commit left, which two game tabs once ran out of), else free RAM. */
function freeGb() {
  if (process.platform === 'win32') {
    try {
      const kb = Number(execFileSync('powershell', ['-NoProfile', '-Command', '(Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory'], { encoding: 'utf8' }).trim());
      if (kb > 0) return kb / 1048576;
    } catch { /* fall through */ }
  }
  return freemem() / 1073741824;
}
async function memoryGate(why) {
  const t0 = now();
  let gb = freeGb();
  if (gb < MEM_FLOOR) log(`memory before ${why}: ${gb.toFixed(1)} GB free, under the floor of ${MEM_FLOOR}: waiting`);
  while (gb < MEM_FLOOR) {
    if (now() - t0 > 30 * 60000) throw new Error(`free memory stayed under ${MEM_FLOOR} GB for 30 min`);
    await sleep(10000);
    gb = freeGb();
  }
  const waited = now() - t0;
  log(`memory before ${why}: ${gb.toFixed(1)} GB free (floor ${MEM_FLOOR}), waited ${(waited / 1000).toFixed(0)} s`);
  return { freeGb: +gb.toFixed(1), waitedMs: waited };
}

// ---- the builds: the base taken out of git (never a checkout), the tree as it stands
function git(...a) { return execFileSync('git', ['-C', TREE, ...a], { encoding: 'utf8' }).trim(); }
function prepareBase(commit) {
  const sha = git('rev-parse', `${commit}^{commit}`);
  const dir = path.join(CACHE, `base-${sha.slice(0, 10)}`);
  if (!existsSync(path.join(dir, 'index.html'))) {
    mkdirSync(dir, { recursive: true });
    const tar = path.join(CACHE, `base-${sha.slice(0, 10)}.tar`);
    git('archive', '--format=tar', '-o', tar, sha, 'src', 'index.html', 'package.json');
    // Windows' own tar: Git's reads `A:` as a host (the testing lessons).
    const tarExe = process.platform === 'win32' ? 'C:\\Windows\\System32\\tar.exe' : 'tar';
    execFileSync(tarExe, ['-xf', tar, '-C', dir]);
    rmSync(tar, { force: true });
  }
  return { sha, dir };
}
function writeViteConfig(name, root, port) {
  const file = path.join(CACHE, `vite-${name}.config.mjs`);
  const copy = P(root) !== P(TREE);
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
  const text = `// Written by the cloud bench (tools/swg/bench/clouds/bench.mjs) for one run; never committed.
import fs from 'node:fs';
import path from 'node:path';
import base from ${J(P(path.join(TREE, 'vite.config.ts')))};
const TREE = ${J(P(TREE))};
const COPY = ${J(P(root))};
${copy ? fromTree : ''}
export default {
  ...base,
  root: COPY,
  publicDir: TREE + '/public',
  cacheDir: ${J(P(path.join(CACHE, `vite-${name}`)))},
  clearScreen: false,
  plugins: [${copy ? 'fromTree, ' : ''}...(base.plugins ?? [])],
  server: { ...(base.server ?? {}), host: '127.0.0.1', port: ${port}, strictPort: true, hmr: false, fs: { strict: false }, watch: { ignored: ['**/assets-private/**', '**/imports-private/**', '**/node_modules/**', '**/public/**', '**/story-private/**', '**/.git/**'] } },
};
`;
  writeFileSync(file, text);
  return file;
}
async function startVite(name, root, port) {
  if (await portBusy(port)) throw new Error(`port ${port} is already taken: refusing to start a Vite there`);
  const cfg = writeViteConfig(name, root, port);
  const out = path.join(OUT, `vite-${name}.log`);
  const child = spawn(process.execPath, [path.join(TREE, 'node_modules', 'vite', 'bin', 'vite.js'), '--config', cfg], { cwd: TREE, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, BROWSER: 'none' } });
  children.push(child);
  try { setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not allowed */ }
  child.stdout.on('data', (d) => appendFileSync(out, d));
  child.stderr.on('data', (d) => appendFileSync(out, d));
  const ms = await waitHttp(`http://127.0.0.1:${port}/`, 180000);
  log(`vite ${name} on ${port} (process ${child.pid}) answered in ${(ms / 1000).toFixed(1)} s`);
  return { child, port, url: `http://127.0.0.1:${port}/`, readyMs: ms };
}

// ---- Chrome, visible, one tab, through the DevTools protocol
class Cdp {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.sid = null; this.logs = [];
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); if (m.error) p.reject(new Error(`${m.error.message} ${m.error.data ?? ''}`)); else p.resolve(m.result); return; }
      if (m.method === 'Runtime.consoleAPICalled') this.note(`[${m.params.type}] ${m.params.args.map((a) => (a.value !== undefined ? String(a.value) : a.description ?? a.type)).join(' ').slice(0, 600)}`);
      else if (m.method === 'Runtime.exceptionThrown') this.note(`[exception] ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`.slice(0, 800));
      else if (m.method === 'Log.entryAdded') this.note(`[log:${m.params.entry.level}] ${m.params.entry.text.slice(0, 600)}`);
      // A leave prompt (the game asks before its page is left) would hold the navigation and every evaluation behind it: accept it.
      else if (m.method === 'Page.javascriptDialogOpening') { this.note(`[dialog ${m.params.type}] ${String(m.params.message).slice(0, 200)}: accepted`); this.send('Page.handleJavaScriptDialog', { accept: true }, m.sessionId ?? this.sid).catch(() => {}); }
    };
  }
  note(s) { this.logs.push(`${new Date().toISOString().slice(11, 19)} ${s}`); if (this.logs.length > 4000) this.logs.splice(0, 1000); }
  send(method, params = {}, sid = this.sid) {
    return new Promise((resolve, reject) => {
      const n = ++this.id;
      this.pending.set(n, { resolve, reject });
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
    const params = scale === 1 ? { format: 'png', optimizeForSpeed: true } : { format: 'png', optimizeForSpeed: true, clip: { x: 0, y: 0, width: W, height: H, scale } };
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

async function startChrome() {
  if (await portBusy(CHROME_PORT)) throw new Error(`a browser already listens on ${CHROME_PORT}: refusing to drive it`);
  const exe = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const profile = path.join(CACHE, `profile-${CHROME_PORT}`);
  mkdirSync(profile, { recursive: true });
  const flags = [`--remote-debugging-port=${CHROME_PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--window-size=1600,900', '--window-position=40,40', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--enable-unsafe-webgpu', '--enable-webgpu-developer-features', '--disable-dawn-features=timestamp_quantization', 'about:blank'];
  const child = spawn(exe, flags, { stdio: 'ignore' });
  children.push(child);
  let version = null;
  for (let i = 0; i < 150 && !version; i++) { try { version = await (await fetch(`http://127.0.0.1:${CHROME_PORT}/json/version`)).json(); } catch { await sleep(200); } }
  if (!version) throw new Error(`no Chrome answered on ${CHROME_PORT}`);
  // The listener on the port must be this Chrome (the testing lessons: a driver once evaluated in another session's tab).
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  const cdp = new Cdp(ws);
  const info = await cdp.send('SystemInfo.getProcessInfo', {}, null).catch(() => null);
  const t = await cdp.send('Target.getTargets', {}, null);
  const page = t.targetInfos.find((x) => x.type === 'page');
  const att = await cdp.send('Target.attachToTarget', { targetId: page.targetId, flatten: true }, null);
  cdp.sid = att.sessionId;
  for (const m of ['Page.enable', 'Runtime.enable', 'Log.enable']) await cdp.send(m);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: EARLY });
  await cdp.send('Page.bringToFront');
  log(`chrome on ${CHROME_PORT} (process ${child.pid}, ${version.Browser}${info ? '' : ''}), profile ${profile}`);
  return { cdp, child, profile };
}

// Before the game boots: the pointer lock never answered, Vite's sockets stood in for, one character seeded at Mos Eisley
// (W2a's driver's early script), every document.
const EARLY = `(() => {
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
    localStorage.setItem('swg.characters', JSON.stringify([{ id: 'bench-clouds', name: 'Bench', species: 'human_male', class: 'jedi', appearance: { morphs: {}, values: {}, height: 1 }, outfit: [], planet: 'tatooine', pos: [-4795.79, 5.1, -1371.7], heading: 6.458, created: t, played: t }]));
  } catch {}
})();`;

const STAND_JS = readFileSync(path.join(HERE, 'stand.js'), 'utf8');

/** A build loaded in the tab: navigated, played, the stand code in, High, the clouds on. */
async function boot(cdp, url, name) {
  const t0 = now();
  await capped(cdp.send('Page.navigate', { url }), 60000, `${name}: the navigation to ${url} did not answer in a minute`);
  let clicked = false;
  for (;;) {
    if (now() - t0 > 600000) throw new Error(`${name}: the game did not arrive in 10 min`);
    let st = null;
    try {
      st = await cdp.ev(`(() => { const s = document.querySelector('#start'); const p = document.querySelector('.cs-go .cs-play[data-act="play"]'); return { start: !!s && !s.classList.contains('hidden'), play: !!p && !!s && !s.classList.contains('hidden') && !s.classList.contains('is-busy'), loading: !!document.querySelector('#loading.on'), debug: typeof window.__debug === 'object' && typeof window.__debug.clouds === 'function', hidden: document.hidden }; })()`, 10000);
    } catch { /* the page is between documents */ }
    if (st && st.play && !clicked) { await cdp.ev(`document.querySelector('.cs-go .cs-play[data-act="play"]').click(), 'clicked'`); clicked = true; }
    if (st && clicked && !st.start && !st.loading && st.debug) { if (st.hidden) log(`${name}: WARNING the tab says it is hidden`); break; }
    await sleep(250);
  }
  const arrived = now() - t0;
  await cdp.ev(STAND_JS);
  // Quality High, set as a player sets it (the Graphics page's Quality slider, its input and change events: `cw.tier`).
  const tier = await cdp.ev(`(async () => {
    const nav = document.querySelector('.menu-nav button[data-page="graphics"]');
    if (!nav) return { error: 'no menu nav' };
    nav.click(); document.querySelector('.gfx-tabs button[data-gfx-tab="picture"]')?.click();
    const el = document.querySelector('input[data-tier]');
    if (!el) { document.querySelector('.menu-nav button[data-page="main"]')?.click(); return { error: 'no tier slider' }; }
    const before = el.parentElement.querySelector('.value')?.textContent ?? el.value;
    if (el.value === '2') { document.querySelector('.menu-nav button[data-page="main"]')?.click(); return { before, after: before, changed: false }; }
    el.value = '2'; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change'));
    document.querySelector('.menu-nav button[data-page="main"]')?.click();
    const t0 = performance.now(); let up = false;
    while (performance.now() - t0 < 300000) { const n = document.querySelector('.fx-notice')?.textContent ?? ''; if (n) up = true; if (!n && (up || performance.now() - t0 > 1500)) break; await new Promise((r) => setTimeout(r, 50)); }
    return { before, after: document.querySelector('input[data-tier]')?.parentElement?.querySelector('.value')?.textContent ?? null, changed: true, curtainMs: Math.round(performance.now() - t0) };
  })()`);
  const on = await cdp.ev(`(async () => { __debug.god(true); __debug.weather(0); return __bench.clouds(true, 240000); })()`);
  const st = await cdp.ev('__bench.state()');
  log(`${name}: arrived in ${(arrived / 1000).toFixed(1)} s on ${st.planet}, quality ${J(tier)}, clouds on in ${on.ms} ms`);
  return { arrivedMs: arrived, tier, cloudsMs: on.ms, bootMs: now() - t0 };
}

// ---- settling by measurement
/** The eye let settle at its fastest ease until it stands on its target, then held there (its metered mean clamped). */
async function settleEye(cdp) {
  const t0 = now();
  await cdp.ev('__bench.eyeFast()');
  let prev = null, ok = 0, e = null;
  while (now() - t0 < SETTLE_CAP) {
    e = await cdp.ev('__bench.eyeNow()');
    if (typeof e.target !== 'number') break;
    const conv = Math.abs(e.eased - e.target) < 0.01 && prev !== null && Math.abs(e.target - prev) < 0.02;
    ok = conv ? ok + 1 : 0;
    prev = e.target;
    if (ok >= 2) break;
    await sleep(120);
  }
  const held = await cdp.ev('__bench.eyeHold()');
  return { ms: now() - t0, capped: ok < 2, mean: held.mean, exposure: held.exposure, stops: held.eased, hook: held.hook };
}
/**
 * Small captures (a quarter size) about 150 ms apart, over the cloud's pixels (the twin's mask, else the frame), until the
 * picture stands, by `measure.mjs`'s `settleStep`: two captures running whose change against the capture three back is no
 * more than 1.3 times the change against the last (a converging history or a drift reads larger the longer the gap; a
 * stationary flicker does not), and whose change is either under the thresholds (`--settle`, mean |ΔL*| and the share over
 * 2 L*) or at its floor, the clouds' own jitter, which a held history leaves at some 0.3 to 2 L* a pixel (the median of the
 * last three changes at least 0.85 of the three before); never before the fifth capture. Capped at `--settle-cap`.
 */
async function settlePixels(cdp, offSmall = null) {
  const t0 = now();
  const back = [await cdp.small()];
  const state = {};
  let last = null;
  while (now() - t0 < SETTLE_CAP) {
    await sleep(150);
    const cur = await cdp.small();
    const mask0 = offSmall ? maskOf(cur, offSmall, 8) : null;
    const mask = mask0 && mask0.reduce((a, v) => a + v, 0) > 50 ? mask0 : null;
    last = frameChange(back[back.length - 1], cur, mask);
    const far = back.length >= 3 ? frameChange(back[back.length - 3], cur, mask) : null;
    settleStep(state, last, far, { mean: SETTLE_MEAN, over2: SETTLE_OVER2 });
    back.push(cur);
    if (back.length > 4) back.shift();
    if (state.done) break;
  }
  const ratio = state.ratio ?? null;
  return { ms: now() - t0, captures: state.n ?? 0, capped: !state.done, why: state.done ? state.why : null, meanAbs: last ? +last.meanAbs.toFixed(3) : null, over2: last ? +last.over2.toFixed(3) : null, ratio: ratio === null ? null : +ratio.toFixed(3) };
}

// ---- measuring, in a worker
const worker = new Worker(path.join(HERE, 'measureJob.mjs'));
const waiting = new Map();
let jobId = 0;
worker.on('message', (r) => { const w = waiting.get(r.id); if (w) { waiting.delete(r.id); w(r); } });
function measureLater(job) { const id = ++jobId; return new Promise((res) => { waiting.set(id, res); worker.postMessage({ ...job, id, boxesFile: PHOTO_CFG.boxes }); }); }

// ---- standing the views
const results = { run: {}, views: {}, costs: {}, speed: { views: {}, dials: [] }, log: [] };
const pending = [];
const viewFov = (s) => s.camera?.fov ?? 60;

/** Which exposure a view stands at: `--exposure` own or shared for every view, or auto: shared for the passes (their grain
 * and ghost shares compare pixels) and any view whose `exposure` says so, each build's own eye for the rest (a photo stand's
 * own eye is the look being judged). */
function exposureFor(v) {
  if (EXPOSURE !== 'auto') return EXPOSURE;
  return v.exposure ?? ((v.kind ?? 'still') === 'pass' ? 'shared' : 'own');
}

/**
 * The eye for a shot, and what it stood at. Its own: let settle at its fastest ease and held. Shared: the base (run first) is
 * the reference, its own eye held; the wave is held at the base's exposure for the same view and shot, through the wave's own
 * curve (`__bench.eyeAtStops`: W2a's partial metering takes the base's metered mean to another exposure, `sameMeanExposure`),
 * or at its own eye, said, where the run has no base shot to share.
 */
async function eyeFor(cdp, s, build) {
  const want = exposureFor(s);
  if (want === 'shared' && build === 'tree') {
    const be = results.views[s.id]?.shots?.[s.shotName]?.base?.eye;
    if (be && typeof be.stops === 'number') {
      const t0 = now();
      const e = await cdp.ev(`__bench.eyeAtStops(${be.stops})`);
      const same = typeof be.mean === 'number' ? await cdp.ev(`__bench.stopsAtMean(${be.mean})`) : null;
      const eye = { ms: now() - t0, capped: !(Math.abs(e.eased - be.stops) < 0.005), mean: e.mean, exposure: e.exposure, stops: e.eased, hook: e.hook, heldMean: e.heldMean };
      return { eye, exposure: { used: 'shared', exposure: e.exposure, stops: e.eased, base: { exposure: be.exposure, stops: be.stops, mean: be.mean }, heldMean: e.heldMean, sameMeanExposure: typeof same === 'number' ? +(2 ** same).toFixed(4) : null } };
    }
    const eye = await settleEye(cdp);
    return { eye, exposure: { used: 'own', exposure: eye.exposure, stops: eye.stops, note: 'no base shot in this run to share' } };
  }
  const eye = await settleEye(cdp);
  return { eye, exposure: want === 'shared' ? { used: 'shared', role: 'reference', exposure: eye.exposure, stops: eye.stops } : { used: 'own', exposure: eye.exposure, stops: eye.stops } };
}

/**
 * What the clouds draw at a shot, held to what the view asks: a view whose `mode` is 'flight' must be in flight mode at every
 * reading (and 'ground' in none), or it fails here, loudly, and is not measured.
 */
function modeCheck(s, stood, readings, when) {
  const on = readings.map((r) => r?.flight?.on ?? null);
  const said = { asked: s.mode ?? null, flight: on, march: readings[readings.length - 1]?.mode ?? null, heightAsked: stood?.flightAt?.asked ?? null, heightUsed: stood?.flightAt?.used ?? null, band: stood?.flightAt?.band ?? null };
  const bad = s.mode === 'flight' ? !on.every((x) => x === true) : s.mode === 'ground' ? on.some((x) => x === true) : false;
  if (bad) throw new Error(`${s.id} "${s.shotName}" asks for ${s.mode} mode, but ${when} the clouds draw "${said.march}" (flight ${J(on)}, a ship flown: ${stood?.flown}, camera at ${J(stood?.pos)}): not measured`);
  return said;
}

/** `n` captures of the settled picture, `gap` ms apart: the first is `<base>.png`, the rest `<base>-c2.png` and on. */
async function capturesOf(cdp, dir, base, n) {
  const files = [];
  for (let k = 0; k < n; k++) {
    if (k) await sleep(CAPTURE_GAP);
    const f = path.join(dir, k ? `${base}-c${k + 1}.png` : `${base}.png`);
    await cdp.png(f);
    files.push(f);
  }
  return files;
}
const rel = (f) => path.relative(OUT, f).replace(/\\/g, '/');

/**
 * One still shot: stood, settled, the eye held (its own, or the base's exposure), the clouds-off twin, settled again, the mode
 * read, `--captures` shots of the settled picture (each measure their median, with its spread), the mode read again; then the
 * dial's A/B on the tree, the same way.
 */
async function shootStill(cdp, s, build, dir, base, keepPng) {
  const rec = {};
  const t = [now()];
  const lap = () => { t.push(now()); return t[t.length - 1] - t[t.length - 2]; };
  rec.ms = {};
  rec.stood = await cdp.ev(`__bench.stand(${J(s)})`, 180000);
  rec.ms.stand = lap();
  // The picture let stand before the eye is let settle, where the place, the ship or the stack changed (the ground streaming
  // in, the map building a new stack); a strip's next frame only turns the camera, and the settle after the twin covers that.
  if (rec.stood.moved || rec.stood.board || rec.stood.leave || rec.stood.stack) rec.settle0 = await settlePixels(cdp);
  rec.ms.settle0 = lap();
  const ef = await eyeFor(cdp, s, build);
  rec.eye = ef.eye;
  rec.exposure = ef.exposure;
  rec.ms.eye = lap();
  const off = path.join(dir, `${base}-off.png`);
  await cdp.ev('__bench.clouds(false)');
  await cdp.ev('__bench.frames(4)');
  await cdp.png(off);
  const offSmall = await cdp.small();
  rec.on = await cdp.ev('__bench.clouds(true)');
  rec.ms.twin = lap();
  rec.settle = await settlePixels(cdp, offSmall);
  rec.ms.settle = lap();
  const before = await cdp.ev('__bench.report()');
  modeCheck(s, rec.stood, [before], 'before the shot');
  const ons = await capturesOf(cdp, dir, base, CAPTURES);
  const after = await cdp.ev('__bench.report()');
  rec.mode = modeCheck(s, rec.stood, [before, after], 'at the shot');
  // Pass 3, W2b part C: `--check` without `--time` holds the map to its twin at each still too (both slices, and the rain at the
  // camera where the build reads it), so a raining view proves the rate's channel where the cost views (Mos Eisley) lay none.
  if (A.check && !A.time) rec.check = await cdp.ev('__bench.check()', 300000);
  rec.captures = ons.length;
  rec.file = rel(keepPng ? ons[0] : ons[0].replace(/\.png$/, '.jpg'));
  if (!keepPng) await cdp.jpeg(ons[0].replace(/\.png$/, '.jpg'));
  rec.ms.shot = lap();
  // A still keeps its twin and every capture beside it (`--remeasure` reads them again); a strip frame keeps only its JPEG.
  rec.twin = keepPng ? rel(off) : null;
  rec.png = keepPng ? rel(ons[0]) : null;
  rec.pngs = keepPng ? ons.map(rel) : null;
  // The static wave: a still's flicker over its captures (the owner's `flicker.py`), its map kept beside the shot.
  rec.flickerMap = keepPng && ons.length > 1 ? rel(path.join(dir, `${base}-flicker.png`)) : null;
  rec.measuresP = measureLater({ kind: 'still', files: { on: ons, off }, crop: s.crop ?? null, fov: viewFov(s), measures: measuresFor(s.measures, build), shot: s.shotName, flickerMap: rec.flickerMap ? path.join(dir, `${base}-flicker.png`) : null, drop: keepPng ? [] : [off, ...ons] });
  if (DIALS && build === 'tree') {
    const t0 = now();
    const said = await cdp.ev(`__bench.dials(${J(DIALS)})`);
    const st = await settlePixels(cdp, offSmall);
    const dfiles = await capturesOf(cdp, dir, `${base}-dials`, CAPTURES);
    await cdp.ev('__bench.undials()');
    const back = await settlePixels(cdp, offSmall);
    const ms = now() - t0;
    rec.dials = { said: said.said, settle: st, back, ms, file: rel(dfiles[0]), pngs: dfiles.map(rel), captures: dfiles.length };
    results.speed.dials.push({ shot: base, ms });
    // The dial's measures, against the same twin (shot again: a strip frame's first was let go after measuring).
    await cdp.ev('__bench.clouds(false)'); await cdp.ev('__bench.frames(4)');
    const off2 = path.join(dir, `${base}-dials-off.png`);
    await cdp.png(off2);
    await cdp.ev('__bench.clouds(true)');
    rec.dials.twin = rel(off2);
    rec.dials.measuresP = measureLater({ kind: 'still', files: { on: dfiles, off: off2 }, crop: s.crop ?? null, fov: viewFov(s), measures: measuresFor(s.measures, 'tree'), shot: s.shotName, drop: [] });
  }
  await cdp.ev('__bench.eyeFree()');
  rec.ms.total = now() - t[0];
  return rec;
}

/**
 * A pass: stood at its start, settled, the eye held after the move (its own, or the base's exposure: the passes share one by
 * default), flown with its frames frozen and shot, then each pose stood still; the mode read at every frame and still.
 */
async function shootPass(cdp, s, build, dir, base) {
  const rec = {};
  rec.stood = await cdp.ev(`__bench.stand(${J(s)})`, 180000);
  rec.settle0 = await settlePixels(cdp);
  const ef = await eyeFor(cdp, s, build);
  rec.eye = ef.eye;
  rec.exposure = ef.exposure;
  rec.settle = await settlePixels(cdp);
  modeCheck(s, rec.stood, [await cdp.ev('__bench.report()')], 'before the pass');
  const p = { ...(s.pass ?? {}), pitchDeg: s.camera?.up ?? 0 };
  await cdp.ev(`(window.__bPassOut = 'running', __bench.pass(${J(p)}).then((v) => { window.__bPassOut = JSON.stringify(v); }, (e) => { window.__bPassOut = 'error ' + e; }), 'go')`);
  const moving = [];
  const readings = [];
  const t0 = now();
  for (;;) {
    if (now() - t0 > 120000) throw new Error('the pass did not end in 2 min');
    const f = await cdp.ev('window.__bFrozen || 0');
    if (f) {
      const file = path.join(dir, `${base}-move${f}.png`);
      await cdp.png(file);
      readings.push(await cdp.ev('__bench.report()'));
      moving.push(file);
      await cdp.ev('__bench.thaw()');
    }
    const out = await cdp.ev('window.__bPassOut');
    if (out !== 'running') { rec.pass = String(out).startsWith('error') ? out : JSON.parse(out); break; }
    await sleep(30);
  }
  const still = [];
  rec.stills = [];
  for (let k = 0; k < moving.length; k++) {
    await cdp.ev(`__bench.still(${k})`);
    const st = await settlePixels(cdp);
    const file = path.join(dir, `${base}-still${k + 1}.png`);
    await cdp.png(file);
    readings.push(await cdp.ev('__bench.report()'));
    still.push(file);
    rec.stills.push(st);
  }
  rec.mode = modeCheck(s, rec.stood, readings, 'in the pass');
  rec.files = { moving: moving.map(rel), still: still.map(rel) };
  rec.file = rec.files.moving[0] ?? null;
  rec.measuresP = measureLater({ kind: 'pass', files: { moving, still }, measures: s.measures ?? [] });
  await cdp.ev('__bench.eyeFree()');
  return rec;
}

/** Every shot of one view on one build (a strip's frames, a still's variants, a pass). */
async function runView(cdp, v, build, built) {
  const t0 = now();
  const dir = path.join(OUT, 'shots', build);
  mkdirSync(dir, { recursive: true });
  const travel = await cdp.ev(`__bench.travel(${J(v.world)})`);
  if (travel.travelled) { log(`${build}: travelled to ${v.world} in ${(travel.ms / 1000).toFixed(1)} s`); built.pinned = null; }
  const clock = v.clock ?? CLOCK;
  if (built.pinned !== clock) { const pin = await cdp.ev(`__bench.pin(${clock})`); built.pinned = clock; if (pin.off !== 0 || !pin.still) log(`${build}: clock pin ${J(pin)}`); }
  const out = results.views[v.id] ??= { title: v.title, kind: v.kind ?? 'still', world: v.world, photo: v.photo ?? null, refs: v.refs ?? v.id, note: v.note ?? null, judges: v.judges ?? null, shots: {} };
  const kind = v.kind ?? 'still';
  const shots = kind === 'strip'
    ? Array.from({ length: v.frames ?? 6 }, (_, k) => ({ name: `frame ${k + 1}`, camera: { ...(v.camera ?? {}), rot: k * (360 / (v.frames ?? 6)) } }))
    : v.shots ?? [{ name: 'main' }];
  for (const sh of shots) {
    // The W2b fixer: the view's clock handed to the stand, which reaches the view's level under it (`stand.js`).
    const s = { ...v, ...sh, clock, camera: { ...(v.camera ?? {}), ...(sh.camera ?? {}) }, shotName: sh.name };
    if (sh.stack) s.stack = sh.stack;
    const tag = `${v.id}-${sh.name}`.replace(/[^a-zA-Z0-9.-]+/g, '_');
    const rec = kind === 'pass' ? await shootPass(cdp, s, build, dir, tag) : await shootStill(cdp, s, build, dir, tag, A['keep-png'] === true || kind !== 'strip');
    (out.shots[sh.name] ??= {})[build] = rec;
    pending.push(rec);
  }
  await cdp.ev('__bench.unstand()');
  const ms = now() - t0;
  (results.speed.views[v.id] ??= {})[build] = ms;
  log(`${build}: ${v.id} in ${(ms / 1000).toFixed(1)} s`);
  // What is known so far, for an agent reading a long run (the measures follow at the end).
  try { writeFileSync(path.join(OUT, 'results.partial.json'), JSON.stringify(results, (k, x) => (k === 'measuresP' ? undefined : x), 1)); } catch { /* next time */ }
}

/** The cost views under the GPU lock: each view's whole cloud cost, three readings, and the pipelines built in play around them. */
async function runCosts(cdp, build, built) {
  const lock = await takeLock(LOCK, { owner: `cloud bench ${A.owner ?? hostname()} (${build})`, ttlMs: 30 * 60000, log });
  results.costs[build] = { lockWaitedMs: lock.waitedMs, views: {} };
  const t0 = now();
  try {
    const before = await cdp.ev('__bench.pipes()');
    for (const c of COSTS) {
      await cdp.ev(`__bench.travel(${J(c.world)})`);
      const clock = c.clock ?? CLOCK;
      if (built.pinned !== clock) { await cdp.ev(`__bench.pin(${clock})`); built.pinned = clock; }
      if (c.camera.look) {
        await cdp.ev(`(async () => { await __bench.unstand(); await __bench.stand(${J({ ...c, clock, camera: { raise: 2 } })}); await __bench.unhold(); __bench.look(${c.camera.look[0]}, ${c.camera.look[1]}); return 'looked'; })()`);
      } else await cdp.ev(`__bench.stand(${J({ ...c, clock })})`);
      const settle = await settlePixels(cdp);
      const rows = [];
      for (let i = 0; i < 3; i++) rows.push(await cdp.ev(`__bench.cost(${TIME_FRAMES})`, 300000));
      // Pass 3, W2b part D: `--time-dials` with `--dials`: on the tree, the same view timed again at once with the dials moved
      // (settled again, three readings), then put back: a dial's cost at one moment, back to back (volumetrics.md's lesson).
      let rowsDials;
      if (DIALS && A['time-dials'] === true && build === 'tree') {
        await cdp.ev(`__bench.dials(${J(DIALS)})`);
        await settlePixels(cdp);
        rowsDials = [];
        for (let i = 0; i < 3; i++) rowsDials.push(await cdp.ev(`__bench.cost(${TIME_FRAMES})`, 300000));
        await cdp.ev('__bench.undials()');
        await settlePixels(cdp);
      }
      // `--check`: the map held to its twin at this view (both slices where the build has two).
      const check = A.check ? await cdp.ev('__bench.check()', 300000) : undefined;
      results.costs[build].views[c.id] = { settle, rows, ...(rowsDials ? { rowsDials, dials: DIALS } : {}), report: await cdp.ev('__bench.report()'), ...(check ? { check } : {}) };
      log(`${build}: cost ${c.id} ${rows.map((r) => `${r.whole}${r.wholeP95 !== null ? `/${r.wholeP95}` : ''}`).join(' ')} ms (p50/p95); map whole ${rows.map((r) => r.mapFull).join(' ')} ms${rowsDials ? `; with the dials ${rowsDials.map((r) => r.whole).join(' ')} ms` : ''}${check ? `; the map against its twin: worst ${check.worst255}/255` : ''}`);
      await lock.renew(30 * 60000);
    }
    await cdp.ev('__bench.unstand()');
    const after = await cdp.ev('__bench.pipes()');
    results.costs[build].pipes = { before, after, builtInPlay: (after.byDraw ?? 0) - (before.byDraw ?? 0) };
  } finally {
    await lock.release();
  }
  results.costs[build].ms = now() - t0;
  (results.speed.timing ??= {})[build] = now() - t0;
}

// ---- the run
async function main() {
  const started = now();
  const builds = [];
  if (A.base && A.only !== 'tree') { const b = prepareBase(A.base); builds.push({ name: 'base', root: b.dir, commit: A.base, sha: b.sha }); }
  if (A.only !== 'base' && typeof A.wave === 'string') {
    // `--wave <commit>`: the wave side taken out of git as the base is (a snapshot a builder made on no branch, so a checker
    // measures what was handed over while the tree moves on), in the tree's place and under its name.
    const w = prepareBase(A.wave);
    builds.push({ name: 'tree', root: w.dir, commit: A.wave, sha: w.sha });
  } else if (A.only !== 'base') {
    let head = null, dirty = null;
    try { head = git('rev-parse', 'HEAD'); dirty = git('status', '--short').split('\n').filter(Boolean).length; } catch { /* not a checkout */ }
    builds.push({ name: 'tree', root: TREE, head, dirty });
  }
  if (!builds.length) fail('nothing to run: give --base and/or --tree');
  const BENCH = benchHashOf(HERE);
  results.run = { started: new Date(started).toISOString(), args: process.argv.slice(2), clock: CLOCK, size: [W, H], settle: { mean: SETTLE_MEAN, over2: SETTLE_OVER2, capS: SETTLE_CAP / 1000, ratioMost: 1.3, least: 5 }, captures: CAPTURES, captureGapMs: CAPTURE_GAP, exposure: EXPOSURE, builds: builds.map(({ name, commit, sha, head, dirty, root }) => ({ name, commit, sha, head, dirty, root: P(root) })), views: VIEWS.map((v) => v.id), dials: DIALS, timeFrames: TIME_FRAMES, bench: BENCH, viewDefs: Object.fromEntries(VIEWS.map((v) => [v.id, J(v)])) };
  // `--base-from`: the base's views an earlier run of the same base can lend, their pictures copied in (a run that lent them
  // can lend them again, its own folder holding them and its results the same records).
  let lent = new Set();
  if (typeof A['base-from'] === 'string') {
    const b = builds.find((x) => x.name === 'base');
    if (!b) fail('--base-from wants --base <commit>: it lends that base only');
    const from = path.resolve(A['base-from']);
    if (!existsSync(path.join(from, 'results.json'))) fail(`--base-from: no results.json in ${from}`);
    const prev = JSON.parse(readFileSync(path.join(from, 'results.json'), 'utf8'));
    const why = baseFromMismatch(prev.run, { sha: b.sha, clock: CLOCK, size: [W, H], captures: CAPTURES, exposure: EXPOSURE, bench: BENCH });
    if (why) fail(`--base-from ${from}: ${why}; shoot the base again (leave --base-from off)`);
    lent = new Set(takeBaseViews(prev, VIEWS, results));
    if (lent.size && from !== OUT) cpSync(path.join(from, 'shots', 'base'), path.join(OUT, 'shots', 'base'), { recursive: true });
    const missed = VIEWS.filter((v) => !lent.has(v.id)).map((v) => v.id);
    results.run.baseFrom = { from: P(from), lent: [...lent], shot: missed };
    log(`base: ${lent.size} of ${VIEWS.length} views lent by ${from}${missed.length ? `; shot here: ${missed.join(', ')}` : ''}`);
  }
  // A base every view of which is lent is booted only to be timed, and not at all without --time.
  const running = builds.filter((b) => !(b.name === 'base' && lent.size === VIEWS.length && !TIME_FRAMES));
  // Each build's Vite: on its own port when two are given (the second warms while the first is measured), else one after the other.
  const vites = {};
  const startFor = async (b, i) => (vites[b.name] = await startVite(b.name, b.root, VITE_PORTS[Math.min(i, VITE_PORTS.length - 1)]));
  if (VITE_PORTS.length > 1) await Promise.all(running.map((b, i) => startFor(b, i)));
  results.speed.boot = {};
  let chromeNow = null, chromeLockNow = null;
  const letChromeLockGo = async () => {
    const l = chromeLockNow;
    chromeLockNow = null;
    if (l) { try { await l.release(); } catch { /* broken already */ } }
  };
  // Chrome closed between builds: a game page holds some 13 GB of commit, which neither a blank page nor a new tab gives back
  // at once, so each build opens Chrome afresh on the same profile (its caches warm) after the memory floor is read.
  const closeChrome = async () => {
    if (!chromeNow) return letChromeLockGo();
    const { cdp: c, child } = chromeNow;
    chromeNow = null;
    const gone = new Promise((r) => child.once('exit', r));
    try { await capped(c.send('Browser.close', {}, null), 10000, 'Browser.close'); } catch { /* gone */ }
    try { await capped(gone, 15000, 'chrome exit'); } catch { try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* gone */ } }
    children.splice(children.indexOf(child), 1);
    await sleep(1500);
    await letChromeLockGo();
  };
  try {
    for (let i = 0; i < running.length; i++) {
      const b = running[i];
      if (!vites[b.name]) {
        if (i > 0 && VITE_PORTS.length === 1) { const prev = vites[running[i - 1].name]; try { execFileSync('taskkill', ['/PID', String(prev.child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {} children.splice(children.indexOf(prev.child), 1); await sleep(500); }
        await startFor(b, i);
      }
      chromeLockNow = await takeLock(CHROME_LOCK, { owner: `cloud bench ${A.owner ?? hostname()} (${b.name})`, ttlMs: 3 * 3600000, waitMs: 6 * 3600000, pollMs: 5000, log: (s) => log(s.replace(/^gpu lock/, 'chrome lock')) });
      results.run[`chrome lock ${b.name}`] = { waitedMs: chromeLockNow.waitedMs };
      results.run[`memory ${b.name}`] = await memoryGate(`opening Chrome for ${b.name}`);
      chromeNow = await startChrome();
      const cdp = chromeNow.cdp;
      const bt = await boot(cdp, vites[b.name].url, b.name);
      results.speed.boot[b.name] = { viteMs: vites[b.name].readyMs, ...bt };
      const built = { pinned: null };
      for (const v of VIEWS) {
        if (b.name === 'base' && lent.has(v.id)) continue;
        try { await runView(cdp, v, b.name, built); } catch (e) {
          log(`${b.name}: ${v.id} FAILED ${e.message}`);
          ((results.views[v.id] ??= { title: v.title, shots: {} }).errors ??= {})[b.name] = String(e.message).slice(0, 600);
          try { await cdp.ev('__bench.unstand()', 30000); } catch { /* the page may be gone */ }
        }
        if (chromeLockNow) { try { await chromeLockNow.renew(3 * 3600000); } catch { /* the breaker was busy: the next view renews */ } }
      }
      if (TIME_FRAMES) await runCosts(cdp, b.name, built);
      try { await cdp.ev('__bench.eyeRestore()', 30000); } catch { /* gone */ }
      results.run[`pipes ${b.name}`] = await cdp.ev('__bench.pipes()').catch(() => null);
      results.run[`log ${b.name}`] = cdp.logs.filter((l) => /frame failed|exception|lost|Invalid|Shader Error|OutOfMemory|dialog/i.test(l)).slice(-30);
      await closeChrome();
    }
  } finally {
    await closeChrome();
    stopAll();
    const profile = path.join(CACHE, `profile-${CHROME_PORT}`);
    if (A['keep-profile'] !== true) { for (let i = 0; i < 10 && existsSync(profile); i++) { try { rmSync(profile, { recursive: true, force: true }); } catch { await sleep(1000); } } }
  }
  // Every measure in.
  for (const rec of pending) {
    if (rec.measuresP) { const r = await rec.measuresP; rec.measures = r.measures; rec.spread = r.spread; rec.captures = r.captures ?? rec.captures; rec.measureMs = r.ms; delete rec.measuresP; }
    if (rec.dials?.measuresP) { const r = await rec.dials.measuresP; rec.dials.measures = r.measures; rec.dials.spread = r.spread; rec.dials.captures = r.captures; delete rec.dials.measuresP; }
  }
  await worker.terminate();
  results.targets = evaluateTargets(results, VIEWS_DOC.views);
  results.run.ended = new Date().toISOString();
  results.speed.totalMs = now() - started;
  writeFileSync(path.join(OUT, 'results.json'), J(results, null, 1));
  writePage(OUT, results, VIEWS_DOC.views, PHOTO_CFG);
  log(`done in ${((now() - started) / 60000).toFixed(1)} min: ${path.join(OUT, 'index.html')}`);
}

/**
 * `--remeasure`: a finished run's kept stills (every capture of each, and their twins) read again with views.json as it stands
 * now, no browser: a wave that moves a measure's box or adds a measure reads its last run again, each measure the median of
 * the kept captures. A shot whose twin is gone keeps its twin's measures.
 */
async function remeasure() {
  const { runMeasures } = await import('./measureJob.mjs');
  const res = JSON.parse(readFileSync(path.join(OUT, 'results.json'), 'utf8'));
  const defs = Object.fromEntries(VIEWS_DOC.views.map((v) => [v.id, v]));
  const TWIN_NEEDED = new Set(['share', 'colour', 'grain', 'speck']);
  let n = 0;
  for (const [id, r] of Object.entries(res.views)) {
    const def = defs[id];
    if (!def || (def.kind ?? 'still') !== 'still') continue;
    for (const [shot, by] of Object.entries(r.shots ?? {})) {
      for (const [rec, build] of [[by.base, 'base'], [by.tree, 'tree'], [by.tree?.dials, 'tree']].filter(([x]) => x)) {
        const png = rec.png ?? (rec.file && rec.file.endsWith('.png') ? rec.file : null);
        if (!png || !existsSync(path.join(OUT, png))) continue;
        const pngs = (rec.pngs ?? [png]).filter((f) => existsSync(path.join(OUT, f)));
        const twin = rec.twin ?? png.replace(/\.png$/, '-off.png');
        const hasTwin = existsSync(path.join(OUT, twin));
        const s = { ...def, ...((def.shots ?? []).find((x) => x.name === shot) ?? {}) };
        const measures = measuresFor(def.measures, build).filter((m) => hasTwin || !TWIN_NEEDED.has(m.m));
        const out = runMeasures({ id: 0, kind: 'still', files: { on: pngs.map((f) => path.join(OUT, f)), off: hasTwin ? path.join(OUT, twin) : null }, crop: def.crop ?? null, fov: s.camera?.fov ?? 60, measures, shot, boxesFile: PHOTO_CFG.boxes });
        rec.measures = { ...(rec.measures ?? {}), ...out.measures };
        if (out.spread) rec.spread = { ...(rec.spread ?? {}), ...out.spread };
        rec.captures = out.captures;
        n++;
      }
    }
  }
  res.targets = evaluateTargets(res, VIEWS_DOC.views);
  res.run.remeasured = new Date().toISOString();
  writeFileSync(path.join(OUT, 'results.json'), J(res, null, 1));
  writePage(OUT, res, VIEWS_DOC.views, PHOTO_CFG);
  log(`remeasured ${n} shots: ${path.join(OUT, 'index.html')}`);
}

if (A.remeasure) remeasure().then(() => worker.terminate(), (e) => { log(`remeasure failed: ${e.stack ?? e}`); worker.terminate(); process.exit(1); });
else main().catch((e) => { log(`bench failed: ${e.stack ?? e}`); stopAll(); process.exit(1); });
