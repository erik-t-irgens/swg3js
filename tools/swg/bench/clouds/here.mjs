#!/usr/bin/env node
// The machine's own bench (4 December, the owner's "tests and benchmarks on my Mac without a claude agent"): `npm run bench:here`
// on any machine, from its own checkout, with nobody watching. It serves the checkout with its own Vite, opens one visible Chrome,
// and at each of the bench's cost views (the standard five, the stormy worlds, the far storms on foot and from a ship in flight,
// `costViews.mjs`) times the frame and the clouds' own passes at each quality tier, the clouds as they ship and with them off, and
// at one tier (High) each way the march can spend its rays in the mode the view stands in. Each tier is a fresh page (one move of
// the quality slider a page: a second move to Ultra in one page once left the shadows refusing frames). Every view stands at its
// own held moment, so every setting sees the same sky. Then `npm run test:par`. One folder of results outside the repo: results.json,
// a page anyone opens from disk, and a short summary to paste back.
//
//   npm run bench:here [-- options]       (or node tools/swg/bench/clouds/here.mjs [options])
//     --out <folder>          the results' folder (default <home>/swg3js-bench/<date>-<time>-<machine>)
//     --tiers low,medium,high,ultra       which tiers, in the order timed (default high,medium,low,ultra)
//     --ways-tier high        the tier the rays' three ways are timed at (default high; "none" for no ways)
//     --views standard,storms,far,flight,twins  groups or view ids (default all five groups: 27 views; twins: the storms 20 and
//                             70 km off from the ground and from 4 km, each beside its twin looking at the ground in the same place)
//     --quick                 one of each near twin (one flight moment of three, the 45 km and 20 km storms alone): 17 views
//     --frames 60             frames a reading (GPU timing and frame times; the map half that)
//     --size 1584x805         the page's size in CSS pixels;   --dpr native|<n>   device pixels a CSS pixel (default native: the screen's own)
//     --no-tests              skip `npm run test:par`;   --skip-tests a,b   suites it skips;   --test-jobs <n>   suites at once
//     --ports <vite>,<chrome> (default the first free from 5196 and 9986)
//     --lock <file> --chrome-lock <file>   the GPU and Chrome locks (default SWG3JS_GPU_LOCK, SWG3JS_CHROME_LOCK, else in the temp folder)
//     --cache <dir>           Vite's prebundle and Chrome's profile (default in the temp folder; the profile is deleted at the end)
//     --mem-floor 6           GB free before Chrome opens (waits up to --mem-wait 3 minutes, then goes on and says so)
//     --settle-cap 8          seconds a view's picture may take to settle before it is timed
//     --keep-profile          keep Chrome's profile (its shader caches) for the next run
import { spawn, execFileSync } from 'node:child_process';
import { appendFileSync, copyFileSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, homedir, hostname, release, arch, tmpdir, totalmem, setPriority, constants } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { takeLock } from './gpuLock.mjs';
import { COSTS_FAR, COSTS_FAR_FLIGHT, COSTS_STANDARD, COSTS_STORMS, COSTS_STORM_TWINS } from './costViews.mjs';
import { Children, boot, closeChrome, parseArgs, settlePixels, sleep, startChrome, startVite, TIERS } from './driver.mjs';
import { FORBIDDEN_PORT, defaultOutDir, freeMemory, pickPort } from './platform.mjs';
import { pageOf, summarize, readingOf, TIER_LABEL, WAY_NAMES } from './hereReport.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../../..');
const J = JSON.stringify;
const now = () => Date.now();

const A = parseArgs(process.argv.slice(2));
if (A.help || A.h) {
  const lines = readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1);
  console.log(lines.slice(0, lines.findIndex((l) => !l.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}
function fail(msg) { console.error(`bench:here: ${msg}`); process.exit(2); }

// ---- what is asked
const VIEWS_DOC = JSON.parse(readFileSync(path.join(HERE, 'views.json'), 'utf8'));
const CLOCK = Number(A.clock ?? VIEWS_DOC.clock ?? 1795988000);
// Step 6b: `twins`, the storms 20 and 70 km off, each beside its twin looking at the ground in the same place.
const GROUPS = { standard: COSTS_STANDARD, storms: COSTS_STORMS, far: COSTS_FAR, flight: COSTS_FAR_FLIGHT, twins: COSTS_STORM_TWINS };
const ALL = [...COSTS_STANDARD, ...COSTS_STORMS, ...COSTS_FAR, ...COSTS_FAR_FLIGHT, ...COSTS_STORM_TWINS];
// `--quick`: the near twins left out (the flight inside six layers at two more moments; the far storms at 65 km beside 45).
const QUICK_LEAVES = new Set(['flight 1795988600', 'flight 1795990000', 'kashyyyk storm 65 km from 4 km', 'dantooine storm 65 km ground', 'kashyyyk storm 65 km from 4 km in flight', 'dantooine storm 65 km from 6 km in flight', ...COSTS_STORM_TWINS.filter((v) => v.id.includes(' 70 km ')).map((v) => v.id)]);
function pickViews() {
  const want = String(A.views ?? 'standard,storms,far,flight,twins').split(',').map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const w of want) {
    const hit = GROUPS[w] ?? ALL.filter((v) => v.id === w);
    if (!hit.length) fail(`no view or group "${w}" (groups: ${Object.keys(GROUPS).join(', ')}; or a view's id)`);
    for (const v of hit) if (!out.includes(v)) out.push(v);
  }
  const kept = A.quick ? out.filter((v) => !QUICK_LEAVES.has(v.id)) : out;
  // World by world (each travelled to once a tier), and in each world the views on foot before those in a ship (one boarding).
  const WORLD = ['tatooine', 'kashyyyk', 'dantooine', 'naboo'];
  const rank = (v) => { const i = WORLD.indexOf(v.world); return (i < 0 ? 99 : i) * 2 + (v.ship ? 1 : 0); };
  return kept.map((v, i) => [v, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([v]) => v);
}
const VIEWS = pickViews();
const TIER_LIST = String(A.tiers ?? 'high,medium,low,ultra').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
for (const t of TIER_LIST) if (!TIERS.includes(t)) fail(`no tier "${t}" (${TIERS.join(', ')})`);
const WAYS_TIER = A['ways-tier'] === undefined ? 'high' : String(A['ways-tier']).toLowerCase();
if (WAYS_TIER !== 'none' && !TIERS.includes(WAYS_TIER)) fail(`--ways-tier wants a tier or none, not ${WAYS_TIER}`);
const FRAMES = Math.max(16, Math.min(600, Math.round(Number(A.frames ?? 60)) || 60));
const sizeM = /^(\d+)x(\d+)$/.exec(String(A.size ?? '1584x805'));
if (!sizeM) fail('--size wants <width>x<height>, as 1584x805');
const SIZE = [Number(sizeM[1]), Number(sizeM[2])];
const DPR = A.dpr === undefined || A.dpr === 'native' ? 0 : Number(A.dpr);
if (!(DPR >= 0 && DPR <= 4)) fail('--dpr wants native or a number from 0.5 to 4');
const SETTLE_CAP = Number(A['settle-cap'] ?? 8) * 1000;
const MEM_FLOOR = Number(A['mem-floor'] ?? 6);
const MEM_WAIT = Number(A['mem-wait'] ?? 3) * 60000;
const HOST = hostname();
const OUT = path.resolve(A.out ? String(A.out) : defaultOutDir({ home: homedir(), host: HOST }));
const SCRATCH = path.join(tmpdir(), 'swg3js-bench');
const CACHE = path.resolve(A.cache ? String(A.cache) : path.join(SCRATCH, 'cache'));
const LOCK = path.resolve(A.lock ? String(A.lock) : process.env.SWG3JS_GPU_LOCK ?? path.join(SCRATCH, 'gpu.lock'));
const CHROME_LOCK = path.resolve(A['chrome-lock'] ? String(A['chrome-lock']) : process.env.SWG3JS_CHROME_LOCK ?? path.join(SCRATCH, 'chrome.lock'));
// No suite is known to need Windows (read 4 December: every path a suite reads off this machine it skips when missing, and every
// process it starts is git or node); `--skip-tests` names any that turns out to.
const TEST_SKIPS = String(A['skip-tests'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);

mkdirSync(OUT, { recursive: true });
mkdirSync(path.dirname(LOCK), { recursive: true });
mkdirSync(path.dirname(CHROME_LOCK), { recursive: true });
const LOG = path.join(OUT, 'bench.log');
function log(...m) {
  const line = `${new Date().toISOString().slice(11, 19)} ${m.join(' ')}`;
  console.log(line);
  try { appendFileSync(LOG, line + '\n'); } catch { /* the folder went */ }
}
try { setPriority(process.pid, constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not allowed */ }

const children = new Children();
let locksHeld = [];
async function letLocksGo() { for (const l of locksHeld.splice(0)) { try { await l.release(); } catch { /* broken already */ } } }
process.on('exit', () => children.stopAll());
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { log(`stopped (${sig})`); children.stopAll(); letLocksGo().finally(() => process.exit(130)); });

// ---- the page's own timing (installed after `stand.js`, `__bench`)
const EXTRA = `(() => {
  const D = window.__debug, B = window.__bench;
  const frames = (n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const q = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : null);
  // What the page and its card are: the adapter, the device pixels a CSS pixel, the canvas, the clouds' tier, the timer's caveat.
  // Step 6b: and the card's limits (the research verdict's bench item): the adapter's, asked afresh (what this card could grant), every one.
  // Row 24a: asked as the game and three ask theirs (the compatibility level), and beside them the game's own word on what its device
  // was asked and granted (\`gpu().limits\`, \`gpuLimits.ts\`): the light bake needs 17 sampled textures granted (its program binds 16 and 14 samplers since the clouds' consolidation's C2.4, but a device held to the default 16 is kept from it).
  B.limits = async () => { try { const a = await navigator.gpu?.requestAdapter({ featureLevel: 'compatibility' }); if (!a) return null; const o = {}; for (const k in a.limits) { const v = a.limits[k]; if (typeof v === 'number') o[k] = v; } return o; } catch { return null; } };
  B.machine = async () => { const g = D.gpu(); const c = document.querySelector('canvas'); const r = D.clouds().march?.pass?.reuse ?? {}; return { adapter: g.adapter ?? null, dpr: window.devicePixelRatio, css: [innerWidth, innerHeight], canvas: c ? [c.width, c.height] : null, cloudTier: r.tier ?? null, way: D.clouds().march?.way ?? null, ua: navigator.userAgent, limits: await B.limits(), device: g.limits ?? null }; };
  // Step 6b: a lost device (Metal's watchdog on his Mac at Ultra): the game's own screen for it (\`deviceLost.ts\`) stands on the page.
  B.lost = () => { const e = document.querySelector('.device-lost'); return e ? (e.textContent || 'lost').slice(0, 400) : null; };
  // The ways the march spends its rays, by number, as the game holds them now (\`cloudTune.ts\`' CLOUD_TUNE), and one set.
  B.waysNow = async () => { const T = (await import('/src/sky/clouds/cloudTune.ts')).CLOUD_TUNE; return { foot: T.footWay, flight: T.flightWay }; };
  B.setWay = async (key, k) => { D.clouds({ tune: { march: { [key]: k } } }); await frames(30); return D.clouds().march?.way ?? null; };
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
    // (Row 24a: the light bake's own dispatches beside the map's, compute passes the card's frame of render passes never counts. The
    // clouds' shadow's own map is gone with row 24a's close, the bake drawing the shadow.)
    let bake = null;
    if (withMap) { try { const m = await D.clouds({ time: { frames: Math.max(8, n >> 1) } }); map = typeof m?.map?.medianMs === 'number' ? m.map.medianMs : null; bake = typeof m?.bake?.meanMs === 'number' ? m.bake.meanMs : null; } catch {} }
    const gp = g.gpu ?? {};
    const s = gp.sections ?? {};
    const sum = gp.sums?.clouds ?? null;
    const own = Object.entries(s).filter(([k]) => k.startsWith('chain: clouds.'));
    const c = D.clouds();
    const r = c.march?.pass?.reuse ?? {};
    const way = c.march?.way ?? {};
    const mt = g.mainThread ?? {};
    const p50 = q(iv, 0.5);
    return {
      card: gp.renderMs?.p50 ?? null, cardP95: gp.renderMs?.p95 ?? null, cardFrames: gp.renderMs?.n ?? 0,
      clouds: sum ? sum.p50 : own.length ? own.reduce((a, [, v]) => a + v, 0) : null, cloudsP95: sum?.p95 ?? null,
      parts: { march: s['chain: clouds.march'] ?? null, resolve: s['chain: clouds.resolve'] ?? null, motion: s['chain: clouds.motion'] ?? null, composite: s['chain: clouds.composite'] ?? null },
      map, bake, sections: s,
      interval: { p50, p95: q(iv, 0.95), n: iv.length }, fps: p50 > 0 ? Math.round(10000 / p50) / 10 : null,
      main: { p50: mt.frame?.p50 ?? null, p95: mt.frame?.p95 ?? null },
      coarse: gp.coarse ?? null, lost: gp.lost ?? null, why: gp.why ?? null,
      on: c.on, drew: c.march?.pass?.drewLast ?? null, mode: r.mode ?? null, flight: r.flight?.on ?? null, way: way.now ?? null, steps: way.steps ?? null,
      // Step 6b: where the clouds' giving way under load stood at the reading's end (its level, the steps on foot, its last word).
      give: c.march?.give ? { on: c.march.give.on, level: c.march.give.level, steps: c.march.give.steps, last: c.march.give.last } : null,
      errors: (D.gpu().gpuErrors?.count ?? 0) - e0,
    };
  };
  return 'machine bench in';
})()`;

// ---- the machine and the build
function gitSay(...a) { try { return execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } }
const machine = { host: HOST, platform: process.platform, release: release(), arch: arch(), cpu: cpus()[0]?.model?.trim() ?? null, cores: cpus().length, memGb: Math.round(totalmem() / 1073741824), node: process.version };
const build = { head: gitSay('rev-parse', 'HEAD'), branch: gitSay('rev-parse', '--abbrev-ref', 'HEAD'), subject: gitSay('log', '-1', '--format=%s')?.slice(0, 160) ?? null, dirty: (gitSay('status', '--short', '--untracked-files=no') ?? '').split('\n').filter(Boolean).length };
const results = {
  run: { started: new Date().toISOString(), host: HOST, machine, build, out: OUT, args: process.argv.slice(2), clock: CLOCK, size: SIZE, dprAsked: DPR || 'native', frames: FRAMES, tiers: TIER_LIST, waysTier: WAYS_TIER, views: VIEWS.map((v) => v.id), viewsTimed: VIEWS.length },
  sessions: {},
  views: {},
  tests: null,
};
const save = () => {
  results.summary = summarize(results);
  writeFileSync(path.join(OUT, 'results.json'), J(results, null, 1));
  writeFileSync(path.join(OUT, 'summary.txt'), results.summary + '\n');
  writeFileSync(path.join(OUT, 'index.html'), pageOf(results));
};

async function memoryGate(why) {
  const t0 = now();
  let m = freeMemory();
  if (m.gb < MEM_FLOOR) log(`memory before ${why}: ${m.gb.toFixed(1)} GB free (${m.how}), under the floor of ${MEM_FLOOR}: waiting up to ${MEM_WAIT / 60000} min`);
  while (m.gb < MEM_FLOOR && now() - t0 < MEM_WAIT) { await sleep(10000); m = freeMemory(); }
  const under = m.gb < MEM_FLOOR;
  log(`memory before ${why}: ${m.gb.toFixed(1)} GB free (${m.how}, floor ${MEM_FLOOR})${under ? ': still under it, going on' : ''}`);
  return { freeGb: +m.gb.toFixed(1), how: m.how, waitedMs: now() - t0, under };
}

// ---- one view at one tier
const fmt = (x, d = 2) => (typeof x === 'number' && Number.isFinite(x) ? x.toFixed(d) : '-');
async function timeView(cdp, v, tier, st) {
  const travel = await cdp.ev(`__bench.travel(${J(v.world)})`);
  if (travel.travelled) { log(`${tier}: travelled to ${v.world} in ${(travel.ms / 1000).toFixed(1)} s`); st.pinned = null; }
  const clock = v.clock ?? CLOCK;
  if (st.pinned !== clock) { await cdp.ev(`__bench.pin(${clock})`); st.pinned = clock; }
  const s = { ...v, clock };
  let stood;
  if (v.camera.look) stood = await cdp.ev(`(async () => { await __bench.unstand(); const s = await __bench.stand(${J({ ...s, camera: { raise: 2 } })}); await __bench.unhold(); __bench.look(${v.camera.look[0]}, ${v.camera.look[1]}); return s; })()`, 180000);
  else stood = await cdp.ev(`__bench.stand(${J(s)})`, 180000);
  const settle = await settlePixels(cdp, null, { capMs: SETTLE_CAP });
  const rec = { stood: { pos: stood?.pos ?? null, flown: stood?.flown ?? null, flightAt: stood?.flightAt ?? null, storm: stood?.storm ?? null }, settle: { ms: settle.ms, capped: settle.capped } };
  rec.on = await cdp.ev(`__bench.time(${FRAMES}, true)`, 300000);
  rec.mode = rec.on.flight ? 'flight' : 'foot';
  // The rays' three ways, in the mode the view stands in, at the ways' tier: the way the game starts on is the reading just taken.
  if (tier === WAYS_TIER) {
    const key = rec.mode === 'flight' ? 'flightWay' : 'footWay';
    const start = st.ways[rec.mode === 'flight' ? 'flight' : 'foot'];
    rec.wayKey = key;
    rec.wayStart = start;
    rec.ways = {};
    for (let k = 0; k < WAY_NAMES.length; k++) {
      if (k === start) { rec.ways[k] = rec.on; continue; }
      await cdp.ev(`__bench.setWay(${J(key)}, ${k})`);
      rec.ways[k] = await cdp.ev(`__bench.time(${FRAMES}, true)`, 300000);
    }
    await cdp.ev(`__bench.setWay(${J(key)}, ${start})`);
    // Step 6b: on foot, the clouds giving way under load (held off for every other reading, `driver.mjs`' boot): on, given 150 frames to
    // find their level (four lowerings take some 80), timed, and off again; its level and steps in the reading.
    if (rec.mode === 'foot') {
      await cdp.ev('__debug.clouds({ tune: { give: { on: 1 } } })');
      await cdp.ev('__bench.frames(150)');
      rec.give = await cdp.ev(`__bench.time(${FRAMES}, true)`, 300000);
      await cdp.ev('__debug.clouds({ tune: { give: { on: 0 } } })');
    }
  }
  // The clouds off at the same moment: what the rest of the frame costs here.
  await cdp.ev('__bench.clouds(false)');
  await cdp.ev('__bench.frames(10)');
  rec.off = await cdp.ev(`__bench.time(${FRAMES}, false)`, 300000);
  await cdp.ev('__bench.clouds(true, 60000)');
  const on = readingOf(rec.on);
  const off = readingOf(rec.off);
  const ways = rec.ways ? ` | ${WAY_NAMES.map((n, k) => `${n} ${fmt(readingOf(rec.ways[k])?.cloudsAll)}`).join(', ')}` : '';
  const give = rec.give ? ` | giving way: ${fmt(readingOf(rec.give)?.fps, 0)} fps at steps ${J(rec.give.give?.steps ?? null)}` : '';
  log(`${tier}: ${v.id} (${rec.mode}) ${fmt(on.fps, 0)} fps, card ${fmt(on.gpu)} ms, clouds ${fmt(on.cloudsAll)} (${on.share === null ? '-' : Math.round(on.share * 100)}%)${ways}${give} | off: card ${fmt(off.card)}, ${fmt(off.fps, 0)} fps${(on.errors || off.errors) ? ' | SPOILED: GPU errors while timing' : ''}`);
  return rec;
}

// ---- one tier: a fresh page, every view
async function runTier(tier, vite, chromePort, first) {
  const sess = (results.sessions[tier] = {});
  const chromeLock = await takeLock(CHROME_LOCK, { owner: `machine bench ${HOST} (${tier})`, ttlMs: 3 * 3600000, waitMs: 2 * 3600000, pollMs: 5000, log: (s) => log(s.replace(/^gpu lock/, 'chrome lock')) });
  locksHeld.push(chromeLock);
  let chrome = null;
  try {
    sess.memory = await memoryGate(`opening Chrome for ${TIER_LABEL[tier]}`);
    chrome = await startChrome({ port: chromePort, profile: path.join(CACHE, `profile-${chromePort}`), size: SIZE, dpr: DPR, log, children });
    const cdp = chrome.cdp;
    results.run.chrome = chrome.version;
    results.run.chromeProgram = chrome.program;
    sess.boot = await boot(cdp, vite.url, TIER_LABEL[tier], { log, tier, extra: EXTRA });
    const page = await cdp.ev('__bench.machine()');
    sess.page = page;
    if (first || !results.run.page) {
      const g = await cdp.ev('(async () => { const g = await __debug.gpu({ perf: { frames: 8, noCount: true, gpu: true, gpuFrames: 8 } }); return { coarse: g.gpu?.coarse ?? null, why: g.gpu?.why ?? null }; })()', 120000);
      results.run.page = { ...page, coarse: g.coarse, timerWhy: g.why };
      log(`page: ${J(page.adapter)} at ${page.dpr} device px a CSS px, canvas ${J(page.canvas)}${g.coarse ? `; the GPU timer is coarse here: ${g.coarse}` : ''}${g.why ? `; ${g.why}` : ''}`);
      // Step 6b: the card's limits, the ones the clouds lean on first, every one in results.json.
      const L = page.limits ?? {};
      const LIM = ['maxTextureDimension2D', 'maxTextureDimension3D', 'maxBufferSize', 'maxStorageBufferBindingSize', 'maxSampledTexturesPerShaderStage', 'maxSamplersPerShaderStage', 'maxUniformBuffersPerShaderStage', 'maxStorageBuffersPerShaderStage', 'maxStorageTexturesPerShaderStage', 'maxColorAttachments', 'maxComputeWorkgroupStorageSize', 'maxComputeInvocationsPerWorkgroup'];
      log(`limits: ${page.limits ? LIM.filter((k) => k in L).map((k) => `${k} ${L[k]}`).join(', ') : 'none read (no adapter answered)'}`);
      // Row 24a: what the game's device was asked and granted of them (the light bake stands off under 17 sampled textures granted).
      log(`the game's device: ${page.device ? `asked ${J(page.device.asked)}, granted ${J(page.device.granted)}` : 'no word (a build before row 24a)'}`);
    }
    const st = { pinned: null, ways: await cdp.ev('__bench.waysNow()') };
    sess.waysAtStart = st.ways;
    const gpuLock = await takeLock(LOCK, { owner: `machine bench ${HOST} (${tier})`, ttlMs: 30 * 60000, waitMs: 2 * 3600000, log });
    locksHeld.push(gpuLock);
    try {
      sess.pipesBefore = await cdp.ev('__bench.pipes()');
      for (const v of VIEWS) {
        const out = (results.views[v.id] ??= { world: v.world, ship: !!v.ship, tiers: {} });
        try {
          out.tiers[tier] = await timeView(cdp, v, tier, st);
        } catch (e) {
          log(`${tier}: ${v.id} FAILED ${e.message}`);
          (out.errors ??= {})[tier] = String(e.message).slice(0, 600);
          try { await cdp.ev('__bench.unstand()', 30000); } catch { /* the page may be gone */ }
          try { await cdp.ev(`(async () => { __debug.clouds({ on: true }); const w = ${J(st.ways)}; __debug.clouds({ tune: { march: w.flight === undefined || w.flight === null ? { footWay: w.foot } : { footWay: w.foot, flightWay: w.flight } } }); return 1; })()`, 30000); } catch { /* gone */ }
          // (A build with no flight mode, the lean branch's `lean/1b`, holds no `flightWay`: only the foot's way is set back there.)
        }
        try { await gpuLock.renew(30 * 60000); await chromeLock.renew(3 * 3600000); } catch { /* the next view renews */ }
        // Step 6b: a lost device ends the tier (every view after it would time an empty page), said and kept in the results.
        const lost = await cdp.ev('__bench.lost()').catch(() => null);
        if (lost) {
          sess.lost = { after: v.id, words: lost };
          (out.lost ??= {})[tier] = lost;
          log(`${tier}: THE GRAPHICS DEVICE WAS LOST during or after ${v.id}; the rest of ${TIER_LABEL[tier]} is not timed (the page said: ${lost.slice(0, 200)})`);
          save();
          break;
        }
        save();
      }
      await cdp.ev('__bench.unstand()', 30000).catch(() => null);
      sess.pipesAfter = await cdp.ev('__bench.pipes()').catch(() => null);
    } finally {
      await gpuLock.release().catch(() => {});
      locksHeld = locksHeld.filter((l) => l !== gpuLock);
    }
    sess.log = cdp.logs.filter((l) => /frame failed|exception|lost|Invalid|Shader Error|OutOfMemory|dialog/i.test(l)).slice(-30);
  } finally {
    if (chrome) await closeChrome(chrome, children);
    await chromeLock.release().catch(() => {});
    locksHeld = locksHeld.filter((l) => l !== chromeLock);
  }
}

/**
 * Step 6b: the runner's kept logs (each failing suite's output, under load and alone; `runAll.mjs` names its folder on its first line,
 * "logs in <folder>") copied into `<out>/test-logs/`. Answers the folder (relative to the results) and how many, or null with none.
 */
function copyTestLogs(all) {
  const from = /logs in (.+)$/m.exec(all)?.[1]?.trim();
  if (!from || !existsSync(from)) return null;
  const to = path.join(OUT, 'test-logs');
  let n = 0;
  try {
    for (const f of readdirSync(from)) {
      if (!f.endsWith('.log')) continue;
      mkdirSync(to, { recursive: true });
      copyFileSync(path.join(from, f), path.join(to, f));
      n++;
    }
  } catch (e) {
    log(`tests: the suites' logs could not all be copied from ${from}: ${e.message}`);
  }
  if (n) log(`tests: ${n} suite log${n === 1 ? '' : 's'} copied into test-logs (from ${from})`);
  return n ? { folder: 'test-logs', count: n, from } : null;
}

// ---- the tests, after the timing (`npm run test:par`'s own runner, its output kept beside the results)
function runTests() {
  if (A['no-tests'] === true || A.tests === 'no') { results.tests = { ran: false, why: '--no-tests' }; return Promise.resolve(); }
  const args = [path.join(REPO, 'tools', 'swg', 'tests', 'runAll.mjs')];
  if (TEST_SKIPS.length) args.push('--skip', TEST_SKIPS.join(','));
  if (A['test-jobs']) args.push('--jobs', String(A['test-jobs']));
  log(`tests: npm run test:par${TEST_SKIPS.length ? ` skipping ${TEST_SKIPS.join(', ')}` : ''} (it runs for some minutes; its output is test-par.log)`);
  const file = path.join(OUT, 'test-par.log');
  const stream = createWriteStream(file);
  const t0 = now();
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
    children.add(child);
    const lines = [];
    let rest = '';
    const take = (d) => {
      stream.write(d);
      rest += d.toString('utf8');
      const parts = rest.split(/\r?\n/);
      rest = parts.pop();
      for (const l of parts) { lines.push(l); if (/^\[|failed|again alone|passed alone|FAILED|all passed|suites in|skipped|^test:par/.test(l)) console.log(`  ${l}`); }
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('close', (code) => {
      children.forget(child);
      if (rest) lines.push(rest);
      stream.end();
      const all = lines.join('\n');
      const suites = Number(/^test:par: (\d+) suites/m.exec(all)?.[1] ?? NaN);
      const failed = /^FAILED \(\d+\): (.*)$/m.exec(all)?.[1]?.split(', ') ?? [];
      const flaky = /^failed under load, passed alone \(\d+\): (.*)$/m.exec(all)?.[1]?.split(', ') ?? [];
      // Step 6b (his Mac's 65 failures, whose own logs stayed in its temp folder): every log the runner kept, each failing suite's
      // own output, copied into the results' folder beside test-par.log.
      const kept = copyTestLogs(all);
      results.tests = { ran: true, exit: code, passed: code === 0, suites: Number.isFinite(suites) ? suites : null, ms: now() - t0, failed, flaky, skipped: TEST_SKIPS, log: 'test-par.log', logs: kept, tail: lines.filter((l) => l.trim()).slice(-12) };
      log(`tests: ${code === 0 ? 'all passed' : `FAILED (exit ${code})`} in ${((now() - t0) / 60000).toFixed(1)} min`);
      resolve();
    });
  });
}

// ---- the run
async function main() {
  const t0 = now();
  const portsAsked = A.ports ? String(A.ports).split(',').map(Number) : null;
  if (portsAsked && (portsAsked.length !== 2 || portsAsked.some((p) => !Number.isInteger(p) || p < 1024))) fail('--ports wants <vite>,<chrome>');
  if (portsAsked) for (const p of portsAsked) if (FORBIDDEN_PORT(p)) fail(`port ${p} is not the bench's to take (the owner's and other sessions' ports are refused)`);
  const vitePort = portsAsked ? portsAsked[0] : await pickPort(5196);
  const chromePort = portsAsked ? portsAsked[1] : await pickPort(9986, { skip: [vitePort] });
  results.run.ports = [vitePort, chromePort];
  // The PC's own pace (4 December): a tier's page about 2.5 min to open, arrive and travel; a view some 7 s a tier and 5 s more
  // where its ways are timed.
  const minutes = Math.round(TIER_LIST.length * 2.5 + VIEWS.length * TIER_LIST.length * 0.12 + (TIER_LIST.includes(WAYS_TIER) ? VIEWS.length * 0.08 : 0));
  log(`machine bench on ${HOST} (${machine.platform} ${machine.arch}, ${machine.cpu}, ${machine.cores} threads, ${machine.memGb} GB), build ${build.head?.slice(0, 7) ?? '?'}${build.dirty ? ` with ${build.dirty} files changed` : ''}`);
  log(`${VIEWS.length} views at ${TIER_LIST.map((t) => TIER_LABEL[t]).join(', ')}${WAYS_TIER !== 'none' ? `, the rays' three ways at ${TIER_LABEL[WAYS_TIER]}` : ''}; results in ${OUT}`);
  log(`leave the Chrome window that opens alone until it closes for good (about ${minutes} min on the PC that wrote this; a slower card takes longer)${A['no-tests'] ? '' : ', then the tests run in this window'}`);
  save();
  let vite = null;
  try {
    vite = await startVite({ name: 'here', root: REPO, port: vitePort, tree: REPO, cache: CACHE, out: OUT, log, children });
    let first = true;
    for (const tier of TIER_LIST) {
      try { await runTier(tier, vite, chromePort, first); } catch (e) {
        log(`${TIER_LABEL[tier]}: FAILED ${e.stack ?? e.message}`);
        (results.sessions[tier] ??= {}).error = String(e.message).slice(0, 600);
      }
      first = false;
      save();
    }
  } finally {
    if (vite) children.stop(vite.child);
    await letLocksGo();
    const profile = path.join(CACHE, `profile-${chromePort}`);
    if (A['keep-profile'] !== true) { for (let i = 0; i < 10 && existsSync(profile); i++) { try { rmSync(profile, { recursive: true, force: true }); } catch { await sleep(1000); } } }
  }
  results.run.timingMs = now() - t0;
  save();
  await runTests();
  results.run.ended = new Date().toISOString();
  results.run.totalMs = now() - t0;
  save();
  console.log('\n' + results.summary + '\n');
  log(`done in ${((now() - t0) / 60000).toFixed(1)} min. Send back ${path.join(OUT, 'summary.txt')} (the text above); ${path.join(OUT, 'index.html')} is the page, results.json everything.`);
}

main().catch(async (e) => { log(`bench:here failed: ${e.stack ?? e}`); children.stopAll(); await letLocksGo(); try { save(); } catch { /* nothing to save */ } process.exit(1); });
