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
//        [--time-dials [tree|base]]   (with --time and --dials: each cost view on the tree timed again at once with the dials moved;
//                     `base`, on the base instead, so a lower count of steps can be timed first in either order)
//        [--dial-sets <file>]   (with --time: a JSON object of named dial sets; at each cost view on the tree every set is timed in
//                     turn and again in the turned order, two readings each, then the view as it stands again: step 6's cost split;
//                     row 24a: a set's `clouds` asks the clouds' debugging switches, `{ "clouds": { "ceiling": true } }`, put back after,
//                     the stand waiting for the programs a switch or a moved `lightCone` builds to land)
//        [--costs standard|storms|fair|both|far|jump|reach|flip|split|storms2|step6b|water|consolidation|flight|gate|stood|hero|ideas|probe|
//                 layers|layers-low|layers-cirrus]   (with --time: which cost views (`water`, row 16e's: the standard five and Naboo's
//                     fair day; `split`, step 6's ten; `consolidation`, the clouds' consolidation's four: street, open dusk, flight
//                     1795988000, Kashyyyk's storm from the ground; `storms2`, step 6b's storms at 20 and 70 km each beside its ground
//                     twin; `step6b`, the standard five and those); the standard five, or step 3's stormy worlds at level 3, or Naboo's
//                     fair level 0 beside its storm deck, or the standard and the stormy; the empty-air jump's far storms (`far`,
//                     `reach`), or the standard, the stormy and the far together (`jump`), or those and the far storms again from a
//                     ship (`flip`, the flight
//                     flip of 4 December: a build with flight mode draws them in it); `flight`, the views in a ship; the two test skies'
//                     `layers` (`both` and the four three-layer views' twins in `six`), `layers-low` (those fifteen with every alto and
//                     cirro layer off) and `layers-cirrus` (those fifteen with the cirro layers off alone); `hero`, one storm 40 km off,
//                     overhead and flown through, each in our own shape and then in the large storm's)
//        [--off-on both|base|tree]   (with --time: the side a cost view's `off`, the layers it switches off once stood, is taken on;
//                     both by default, the view as it stands on the other)
//        [--wave <commit>]   (the wave side out of git too, in the tree's place: a snapshot handed to a checker)
//        [--tier-base high] [--tier-tree high]   (the quality tier each side is set to once it arrives, as a player sets it; High by
//                     default: step 6's Medium and Low beside High, one commit on both sides)
//        [--base-from <an earlier run's folder>]   (with --base: the base's stills, strips and passes lent by an earlier run of
//                     the same base commit, clock, size, captures, exposure rule, bench code and view, its pictures copied in;
//                     the base is booted only to be timed (--time), since costs are fair only within one run)
//        [--check]   (with --time: the map held to its twin at each cost view, both slices where the build has two; without
//                     --time, at every still, with the rain at the camera where the build reads it; the map's rings hold no start share)
//        [--probe]   (with --time: at each cost view, after its readings; without --time, at every still: the skip against the march
//                     without it, the game's programs probe held to each of the sixteen place shares in turn, `__bench.probe()`; a
//                     share where the skip was not drawn or the share not held is said as not proved; a build with no skip says so)
//   node tools/swg/bench/clouds/bench.mjs --remeasure --out <a finished run's folder>
// (The machine's own bench, every tier at the cost views on any machine with no agent, is `here.mjs`, `npm run bench:here`.)
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, appendFileSync } from 'node:fs';
import { setPriority, constants, hostname } from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { takeLock } from './gpuLock.mjs';
import { writePage, evaluateTargets } from './page.mjs';
import { measuresFor } from './measureJob.mjs';
import { baseFromMismatch, benchHashOf, takeBaseViews } from './baseFrom.mjs';
import { costsFor } from './costViews.mjs';
import { Children, boot as bootGame, closeChrome as closeChromeNow, parseArgs, settlePixels as settleBy, sleep, startChrome as startChromeAt, startVite as startViteAt } from './driver.mjs';
import { FORBIDDEN_PORT, freeMemory, tarExe } from './platform.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../../..');
const P = (p) => p.replace(/\\/g, '/');
const J = JSON.stringify;
const now = () => Date.now();

// ---- the command line (`--name value` or `--name=value`)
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
for (const p of portsList) if (FORBIDDEN_PORT(p)) fail(`port ${p} is not the bench's to take (the owner's and other sessions' ports are refused)`);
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
// Step 6: `--dial-sets <file>`, a JSON object of named dial sets ({ "name": { "march": { ... } }, ... }), each timed at every cost view.
const DIAL_SETS = A['dial-sets'] ? readDials(A['dial-sets'].startsWith('@') ? A['dial-sets'] : `@${A['dial-sets']}`, fail) : null;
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

// The cost views `--time` stands (`costViews.mjs`, shared with the machine's own bench): `--costs` names the set.
const COSTS = costsFor(A.costs);
// `--off-on`, the side a cost view's `off` is taken on (both, the base alone or the tree alone).
const OFF_ON = A['off-on'] === undefined || A['off-on'] === true ? 'both' : String(A['off-on']);
if (!['both', 'base', 'tree'].includes(OFF_ON)) fail(`--off-on wants both, base or tree, not ${OFF_ON}`);
// `--time-dials`, the side its dials are timed on (bare, the tree's, as it stood).
const DIALS_ON = A['time-dials'] === undefined ? null : A['time-dials'] === true ? 'tree' : String(A['time-dials']);
if (DIALS_ON !== null && !['base', 'tree'].includes(DIALS_ON)) fail(`--time-dials wants base or tree, not ${DIALS_ON}`);

// ---- the local config: his photos and the reference library by view (never committed)
let PHOTO_CFG = { views: {}, boxes: 'A:/swg3js/port/scratch/voxel-photos/boxes.json' };
if (existsSync(PHOTOS)) PHOTO_CFG = { ...PHOTO_CFG, ...JSON.parse(readFileSync(PHOTOS, 'utf8')) };
else log(`no local photos config at ${PHOTOS}: the page shows no photos`);

// ---- children: every process the bench starts is stopped when it ends (each by its platform's way, `platform.mjs`)
const children = new Children();
const stopAll = () => children.stopAll();
process.on('exit', stopAll);
process.on('SIGINT', () => { log('interrupted'); stopAll(); process.exit(130); });

/** Free memory in GB, read the way this machine means it (`platform.mjs`' `freeMemory`: Windows' commit left, macOS' vm_stat). */
const freeGb = () => freeMemory().gb;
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
    execFileSync(tarExe(), ['-xf', tar, '-C', dir]);
    rmSync(tar, { force: true });
  }
  return { sha, dir };
}
// The driver's Vite, Chrome and boot (`driver.mjs`, shared with the machine's own bench), at this run's folders, ports and size.
const startVite = (name, root, port) => startViteAt({ name, root, port, tree: TREE, cache: CACHE, out: OUT, log, children });
const startChrome = () => startChromeAt({ port: CHROME_PORT, profile: path.join(CACHE, `profile-${CHROME_PORT}`), size: [W, H], dpr: 1, log, children });
/**
 * A build loaded in the tab: navigated, played, the stand code in, High (or the side's own tier: `--tier-base`, `--tier-tree`, step 6's
 * tiers beside High), the clouds on.
 */
const TIER_OF = { base: String(A['tier-base'] ?? 'high').toLowerCase(), tree: String(A['tier-tree'] ?? 'high').toLowerCase() };
const boot = (cdp, url, name) => bootGame(cdp, url, name, { log, tier: TIER_OF[name] ?? 'high' });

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
/** A picture let settle by measurement (`driver.mjs`' `settlePixels`, the README's "Settling by measurement"), at `--settle` and `--settle-cap`. */
const settlePixels = (cdp, offSmall = null) => settleBy(cdp, offSmall, { mean: SETTLE_MEAN, over2: SETTLE_OVER2, capMs: SETTLE_CAP });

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
 * reading (and 'ground' in none), or it fails here, loudly, and is not measured. A build with no flight mode at all (the trunk's since
 * the clouds' rebuild, whose report carries no `reuse.flight`) draws its flight views as it draws every view, its camera stood in the
 * band all the same: said (`noFlightMode`) and measured.
 */
function modeCheck(s, stood, readings, when) {
  const on = readings.map((r) => r?.flight?.on ?? null);
  const noFlightMode = readings.length > 0 && readings.every((r) => r && !r.error && r.flight === null);
  const said = { asked: s.mode ?? null, flight: on, march: readings[readings.length - 1]?.mode ?? null, heightAsked: stood?.flightAt?.asked ?? null, heightUsed: stood?.flightAt?.used ?? null, band: stood?.flightAt?.band ?? null, ...(noFlightMode ? { noFlightMode } : {}) };
  const bad = noFlightMode ? false : s.mode === 'flight' ? !on.every((x) => x === true) : s.mode === 'ground' ? on.some((x) => x === true) : false;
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
  // `--probe` without `--time`: the skip against the march without it at every place share, at each still.
  if (A.probe && !A.time) rec.probe = await cdp.ev('__bench.probe()', 900000);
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
    for (const c0 of COSTS) {
      // A view's `off` taken on the side `--off-on` names (both by default), the view as it stands on the other.
      const c = OFF_ON === 'both' || OFF_ON === build ? c0 : { ...c0, off: undefined };
      await cdp.ev(`__bench.travel(${J(c.world)})`);
      const clock = c.clock ?? CLOCK;
      if (built.pinned !== clock) { await cdp.ev(`__bench.pin(${clock})`); built.pinned = clock; }
      let storm;
      if (c.camera.look) {
        await cdp.ev(`(async () => { await __bench.unstand(); await __bench.stand(${J({ ...c, clock, camera: { raise: 2 } })}); await __bench.unhold(); __bench.look(${c.camera.look[0]}, ${c.camera.look[1]}); return 'looked'; })()`);
      } else {
        // (A storm asked for in a made shape and not drawn in it is our own storm's cost under the other's name: said, and kept with the numbers.)
        storm = (await cdp.ev(`__bench.stand(${J({ ...c, clock })})`))?.storm;
        if (c.storm?.shape && storm?.drawn !== true) log(`${build}: cost ${c.id}: NOT the shape asked for, our own storm stands (${storm?.why ?? 'this build knows none'})`);
      }
      const settle = await settlePixels(cdp);
      const rows = [];
      for (let i = 0; i < 3; i++) rows.push(await cdp.ev(`__bench.cost(${TIME_FRAMES})`, 300000));
      // Pass 3, W2b part D: `--time-dials` with `--dials`: on the tree, the same view timed again at once with the dials moved
      // (settled again, three readings), then put back: a dial's cost at one moment, back to back (volumetrics.md's lesson). (On the
      // side `--time-dials` names, the tree's when it names none.)
      let rowsDials;
      if (DIALS && DIALS_ON === build) {
        await cdp.ev(`__bench.dials(${J(DIALS)})`);
        await settlePixels(cdp);
        rowsDials = [];
        for (let i = 0; i < 3; i++) rowsDials.push(await cdp.ev(`__bench.cost(${TIME_FRAMES})`, 300000));
        await cdp.ev('__bench.undials()');
        await settlePixels(cdp);
      }
      // Step 6 (the clouds cost less): `--dial-sets <file>` with --time: on the tree, each named set of dials timed at this view in turn
      // and again in the turned order (A B C ... C B A, two readings each pass, settled after each move), then the view as it stands
      // again, so every set is read at one moment both ways round against the view's own readings before and after it.
      let sets;
      let rowsEnd;
      if (DIAL_SETS && build === 'tree') {
        sets = {};
        const names = Object.keys(DIAL_SETS);
        for (const pass of [names, [...names].reverse()]) {
          for (const nm of pass) {
            // A set may move the weather level too (`level`, or `levelBy` from the view's own), reached at once and put back after.
            const { level, levelBy, ...tune } = DIAL_SETS[nm];
            const own = typeof c.level === 'number' ? c.level : 2;
            const lv = typeof level === 'number' ? level : typeof levelBy === 'number' ? Math.max(0, own + levelBy) : null;
            if (lv !== null) await cdp.ev(`(() => { __debug.clouds({ level: ${lv}, now: true }); return 'level'; })()`);
            await cdp.ev(`__bench.dials(${J(tune)})`);
            await settlePixels(cdp);
            const into = ((sets[nm] ??= { rowsA: [], rowsB: [] })[pass === names ? 'rowsA' : 'rowsB']);
            for (let i = 0; i < 2; i++) into.push(await cdp.ev(`__bench.cost(${TIME_FRAMES})`, 300000));
            await cdp.ev('__bench.undials()');
            if (lv !== null) await cdp.ev(`(() => { __debug.clouds({ level: ${own}, now: true }); return 'level'; })()`);
          }
        }
        await settlePixels(cdp);
        rowsEnd = [];
        for (let i = 0; i < 2; i++) rowsEnd.push(await cdp.ev(`__bench.cost(${TIME_FRAMES})`, 300000));
        log(`${build}: sets at ${c.id}: ${names.map((nm) => `${nm} ${[...sets[nm].rowsA, ...sets[nm].rowsB].map((r) => r.whole).join('/')}`).join('; ')}; again ${rowsEnd.map((r) => r.whole).join('/')}`);
      }
      // `--check`: the map held to its twin at this view (both slices where the build has two).
      const check = A.check ? await cdp.ev('__bench.check()', 300000) : undefined;
      // `--probe`: the skip against the march without it at this view, each of the sixteen place shares held in turn (stand.js).
      const probe = A.probe ? await cdp.ev('__bench.probe()', 900000) : undefined;
      results.costs[build].views[c.id] = { settle, rows, ...(rowsDials ? { rowsDials, dials: DIALS } : {}), ...(sets ? { sets, rowsEnd } : {}), report: await cdp.ev('__bench.report()'), ...(check ? { check } : {}), ...(probe ? { probe } : {}), ...(Array.isArray(c.off) ? { off: c.off } : {}), ...(c.storm?.shape ? { storm: storm ?? null } : {}) };
      const probeSaid = !probe ? '' : probe.none ? `; the skip's probe: ${probe.none}` : `; ${probe.said}`;
      log(`${build}: cost ${c.id} ${rows.map((r) => `${r.whole}${r.wholeP95 !== null ? `/${r.wholeP95}` : ''}`).join(' ')} ms (p50/p95); map whole ${rows.map((r) => r.mapFull).join(' ')} ms${rowsDials ? `; with the dials ${rowsDials.map((r) => r.whole).join(' ')} ms` : ''}${check ? `; the map against its twin: worst ${check.worst255}/255` : ''}${probeSaid}`);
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
  // The side a cost view's `off` was taken on, and the side `--time-dials` timed its dials on.
  results.run.offOn = OFF_ON;
  results.run.dialsOn = DIALS && DIALS_ON ? DIALS_ON : null;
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
    const c = chromeNow;
    chromeNow = null;
    await closeChromeNow(c, children);
    await letChromeLockGo();
  };
  try {
    for (let i = 0; i < running.length; i++) {
      const b = running[i];
      if (!vites[b.name]) {
        if (i > 0 && VITE_PORTS.length === 1) { const prev = vites[running[i - 1].name]; children.stop(prev.child); await sleep(500); }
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
