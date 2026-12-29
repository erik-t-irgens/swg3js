#!/usr/bin/env node
// The big storm's bench: why a storm in the sky makes the game slow on this computer. `npm run bench:storm`, with nothing to choose and
// nobody watching: it serves this checkout, opens one Chrome window of its own, stands on Dantooine at the screen's own size, puts the
// big storm in the sky and changes one thing at a time beside it. In under ten minutes it prints a short text to paste back, whose
// first sentences say what the numbers point to. The steps, the rules and the words are `stormRules.mjs`', the page's half `stormPage.js`.
//
//   npm run bench:storm [-- options]
//     --out <folder>          the results' folder (default <home>/swg3js-bench/<date>-<time>-<machine>-storm)
//     --minutes 9             the time after which no step is begun but the last looks (up to a minute more); on a slower machine the steps that matter less are left out
//     --size 1584x805         another size of the page than the whole screen, in CSS pixels
//     --ports <vite>,<chrome> (default the first free from 5196 and 9986)
//     --lock <file> --chrome-lock <file>   the benches' locks (default SWG3JS_GPU_LOCK, SWG3JS_CHROME_LOCK, else in the temp folder)
//     --mem-floor 6           GB free before Chrome opens (waits up to --mem-wait 0.5 minutes, then goes on and says so)
//     --only a,b              these steps alone, by their names in results.json (for trying the bench)
//     --plant pixels|processor   a slowness planted on purpose while a storm stands, to see that the bench names it
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmdirSync, writeFileSync } from 'node:fs';
import { homedir, hostname } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGE_TIME, REPO, SCRATCH, benchPorts, buildSay, dropFolder, machineSay, openRun } from './benchRun.mjs';
import { boot, closeChrome, earlyAt, parseArgs, sleep, startChrome, startVite } from './driver.mjs';
import { alive, defaultOutDir, freeMemory, keepAwake, openBrowsers, powerState, spawnOptions, stopProcess } from './platform.mjs';
import { FOOTING, STEPS, allBack, exact, movesFrom, packagesOf, readingOf, standOf, startWasOff, stateOf, steadier, stepFits, stepsSecs, stormOf, summaryOf } from './stormRules.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const J = JSON.stringify;
const A = parseArgs(process.argv.slice(2));
if (A.help || A.h) {
  const lines = readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1);
  console.log(lines.slice(0, lines.findIndex((l) => !l.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}
function fail(msg) { console.error(`bench:storm: ${msg}`); process.exit(2); }

const CLOCK = JSON.parse(readFileSync(path.join(HERE, 'views.json'), 'utf8')).clock ?? 1795988000;
const CAP = Math.max(2, Number(A.minutes ?? 9) || 9) * 60;
const sizeM = A.size === undefined ? null : /^(\d+)x(\d+)$/.exec(String(A.size));
if (A.size !== undefined && !sizeM) fail('--size wants <width>x<height>, as 1584x805');
const PLANT = A.plant === undefined ? null : String(A.plant);
if (PLANT !== null && !['pixels', 'processor'].includes(PLANT)) fail('--plant wants pixels or processor');
const ONLY = A.only === undefined ? null : String(A.only).split(',').map((s) => s.trim()).filter(Boolean);
for (const id of ONLY ?? []) if (!STEPS.some((s) => s.id === id)) fail(`no step "${id}" (${STEPS.map((s) => s.id).join(', ')})`);
// (The sky without a storm and the storm itself are what every other step is read beside.)
const TAKEN = STEPS.filter((s) => ONLY === null || ONLY.includes(s.id) || ['before', 'minute', 'storm'].includes(s.id));

// ---- the packages, before anything is opened: a game that cannot start would only be found out minutes later
function packagesHere() {
  const text = (f) => { try { return readFileSync(path.join(REPO, f), 'utf8'); } catch { return ''; } };
  try { return packagesOf(text('package-lock.json'), text('node_modules/.package-lock.json'), (n) => existsSync(path.join(REPO, 'node_modules', n, 'package.json'))); } catch { return { missing: [], other: [] }; }
}
const packages = packagesHere();
if (packages.missing.length) fail(`this folder lacks packages the game needs (${packages.missing.join(', ')}).\nType this, then the same command again:\n\n  npm install\n`);

if (!existsSync(path.join(REPO, 'assets-private'))) fail('this folder holds none of the converted game (no assets-private in it), so the game cannot start here');

const [vitePort, chromePort] = await benchPorts(A.ports, fail);
const OUT = path.resolve(A.out ? String(A.out) : `${defaultOutDir({ home: homedir(), host: hostname() })}-storm`);
/** Everything this run writes besides its results: what Vite keeps and Chrome's whole profile. Taken away at the end, however it ends. */
const OWN = path.join(SCRATCH, `storm-${process.pid}`);
let chrome = null;
async function clearUp() {
  const c = chrome?.child;
  for (let i = 0; i < 20 && c && c.exitCode === null && c.signalCode === null; i++) await sleep(250);
  if (c && c.exitCode === null && c.signalCode === null) stopProcess(c, { signal: 'SIGKILL' });
  const gone = await dropFolder(OWN);
  try { rmdirSync(SCRATCH); } catch { /* another bench's, or its locks, are in it */ }
  return gone;
}
const session = openRun({ args: { 'mem-wait': 0.5, ...A, cache: OWN }, out: OUT, stopped: clearUp });
const { log, note, children } = session;

/** The day and the minute as this computer's own clock has them. */
const clockNow = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace('T', ' '); };
const run = {
  started: clockNow(), args: process.argv.slice(2), clock: CLOCK, plant: PLANT,
  machine: machineSay(), build: buildSay(), packages, readings: [], minute: null, give: null, skipped: [], failed: [], lost: null, shape: null, took: 0,
};
let begun = Date.now();
function save() {
  try {
    writeFileSync(path.join(OUT, 'results.json'), J(run, null, 1));
    writeFileSync(path.join(OUT, 'summary.txt'), summaryOf(run) + '\n');
  } catch (e) { log(`the results could not be written: ${e.message}`); }
}

// ---- one step
const f1 = (x) => (typeof x === 'number' && Number.isFinite(x) ? x.toFixed(1) : '?');
const WINDOW_MS = 3000;
/** The steps a picture is kept of, after they are read. */
const SHOWN = ['before', 'storm', 'away', 'ground', 'ours', 'over', 'rain', 'plain', 'storms'];
let cdp = null;
let starts = null;
let suns = null;
/** The way the camera looks when it looks ahead, told by the first stand (which has no storm): the storm is put along it. */
let toward = [0, 1];
/** Whether the last stand was on the ground under the storm, its rain falling. */
let rained = false;
/** How the page stands now: nothing stood yet, so the first step stands it. */
let now = { ...FOOTING, view: null };

async function move([what, value]) {
  if (what === 'stand') {
    const said = await cdp.ev(`__bench.stand(${J(standOf(value, CLOCK, toward))})`, 90000);
    if (value.view === 'ahead' && said?.dir) { const [x, , z] = said.dir; const n = Math.sqrt(x * x + z * z); if (n > 0) toward = [x / n, z / n]; }
    if (value.storm && said?.storm?.said?.some((s) => /^storm: /.test(s))) throw new Error(`the storm was refused: ${said.storm.said.join('; ').slice(0, 200)}`);
    const under = value.view === 'street';
    const rain = under || rained ? await cdp.ev(`__storm.downpour(${under})`, 60000) : null;
    rained = under;
    return said?.storm || rain ? { ...(said?.storm ?? {}), ...(rain ? { rain } : {}) } : null;
  }
  if (what === 'give') { if (value) run.give = await cdp.ev('__storm.giveWay()', 40000); else await cdp.ev('__storm.tune({ give: { on: 0 } })'); return run.give; }
  if (what === 'clouds') return cdp.ev(`__bench.clouds(${value}, 60000)`, 70000);
  if (what === 'suns') return cdp.ev(value ? `__storm.suns(${suns[0]}, ${suns[1]})` : '__storm.suns(80, 8)', 60000);
  return cdp.ev(`__storm.${what}(${J(value)})`, 60000);
}

/** The storm put there and its first minute read as it goes; answers whether its own shape is drawn, waited for a minute more where it is still being made. */
async function firstMinute(want) {
  await cdp.ev(`__storm.minute(${J(stormOf(want.storm, toward))}, 60)`);
  for (let k = 0; k < 90; k++) {
    await sleep(2000);
    const m = await cdp.ev('__storm.minuteSoFar()', 60000);
    run.minute = { rows: m.rows, said: m.said };
    if (m.hidden) run.hidden = true;
    note(`the first minute: ${m.rows.length} seconds, the last ${f1(m.rows.at(-1)?.ms)} ms a frame`);
    save();
    if (m.lost) throw new Error('lost');
    if (m.done) break;
  }
  const refused = run.minute.said.find((s) => /^storm: /.test(s));
  if (refused) throw new Error(`the storm was refused: ${refused}`);
  let s = await cdp.ev('__storm.state()');
  for (let k = 0; k < 30 && !s.storm.drawn && s.storm.programs === 'being made'; k++) { await sleep(2000); s = await cdp.ev('__storm.state()', 60000); }
  run.shape = { drawn: s.storm.drawn, why: s.storm.drawn ? null : s.storm.why, programs: s.storm.programs, tookMs: s.storm.tookMs };
}

async function readOnce(step, want) {
  const raw = await cdp.ev(`__storm.read(${J({ ms: WINDOW_MS, whole: step.whole === true })})`, 120000);
  const r = readingOf(raw);
  if (!r) throw new Error('too few frames came to read');
  if (r.state?.hidden) run.hidden = true;
  if (want.storm && !r.state?.storm?.stood) throw new Error('no storm stood');
  return r;
}

async function take(step) {
  const want = stateOf(step, { shape: run.shape?.drawn !== false });
  const moves = movesFrom(now, want, starts);
  const answers = [];
  if (step.minute) {
    for (const m of moves.filter(([what]) => what !== 'stand')) await move(m);
    if (now.view !== want.view) await move(['stand', { storm: null, view: want.view }]);
    now = want;
    if (PLANT) await cdp.ev(`__storm.plant(${J(PLANT)}, true, ${starts.march.trace})`);
    await firstMinute(want);
    log(`${step.say}: ${f1(run.minute.rows[0]?.ms)} ms a frame in its first second, ${f1(run.minute.rows.at(-1)?.ms)} in its last${run.shape.drawn ? '' : `. ITS OWN SHAPE IS NOT DRAWN (${run.shape.why}); on with our own storm`}`);
    return;
  }
  for (const m of moves) answers.push([m[0], await move(m)]);
  now = want;
  if (PLANT) await cdp.ev(`__storm.plant(${J(PLANT)}, ${want.storm !== null}, ${want.tune.march?.trace ?? starts.march.trace})`);
  const ready = await cdp.ev(`__storm.ready(${step.secs > 12 ? 40000 : 20000}, ${want.storm?.shape === true})`, 90000);
  await sleep(500);
  let r = await readOnce(step, want);
  if (r.strays) r = steadier(r, await readOnce(step, want));
  // (What was looked at, kept beside the numbers.)
  if (SHOWN.includes(step.id)) { try { await cdp.jpeg(path.join(OUT, `${step.id}.jpg`)); } catch { /* the numbers do without it */ } }
  run.readings.push({ id: step.id, at: Math.round((Date.now() - begun) / 1000), ...r, waits: ready.why, waitedMs: ready.ms, world: ready.world, moves: answers.filter(([, a]) => a !== null).map(([w, a]) => [w, a]) });
  log(`${step.say}: ${f1(r.frame)} ms a frame, ${Math.round(1000 / r.frame)} a second${exact(r) ? `, the card ${f1(r.card)} ms` : r.busy !== null ? `, the card some ${f1(r.busy)} ms` : ''}${r.strays ? ', not steady' : ''}${ready.why.length ? ` (read before all was ready, ${Math.round(ready.ms / 1000)} s of waiting being all it has: ${ready.why.join(' and ')})` : ''}`);
}

/**
 * Whether the run is over because there is nothing left to read, and what became of it: the card taken away, which only the page itself
 * can say (`card`); its window closed, its page broken down or its browser ended, which the browser says (`window`); or no answer at
 * all, of which nothing more is known (`silent`).
 */
async function lostDuring(step) {
  let by = 'card';
  let words = null;
  if (!cdp.gone) { try { words = await cdp.ev('__bench.lost()', 15000); } catch (e) { by = 'silent'; words = String(e.message).split('\n')[0]; } }
  if (cdp.gone) { by = 'window'; words = cdp.gone; }
  if (!words) return false;
  run.lost = { during: step.say, by, words: String(words).slice(0, 300) };
  log(`the run ends here, during "${step.say}": ${by === 'card' ? 'THE COMPUTER TOOK THE GRAPHICS CARD AWAY FROM THE BROWSER, the page says' : by === 'window' ? 'the bench can read nothing more' : 'the page no longer answers'} (${run.lost.words.slice(0, 160)})`);
  save();
  return true;
}

async function steps() {
  let nominal = 0;
  let real = 0;
  for (let i = 0; i < TAKEN.length; i++) {
    const s = TAKEN[i];
    if (s.shafts && run.shaftsHere === false) continue;
    if (s.storms && run.stormsHere === false) continue;
    if ((s.id === 'ours' || s.id === 'pieces' || s.storms) && run.shape?.drawn === false) continue;
    const pace = nominal > 0 ? Math.min(3, Math.max(0.6, real / nominal)) : 1;
    if (!stepFits(i, (Date.now() - begun) / 1000, CAP, pace, TAKEN)) { run.skipped.push(s.id); continue; }
    const t0 = Date.now();
    try { await take(s); } catch (e) {
      if (await lostDuring(s)) return;
      run.failed.push({ id: s.id, why: String(e.message).split('\n')[0].slice(0, 160) });
      log(`${s.say}: could not be read (${String(e.message).split('\n')[0].slice(0, 200)})`);
      // (How the page stands after a step that failed half way is not known: all of it is put back, and the next one stands everything again.)
      for (const m of allBack(starts)) { try { await move(m); } catch { /* the next step says so */ } }
      now = { ...FOOTING, view: null };
    }
    if (await lostDuring(s)) return;
    if (!s.minute) { nominal += s.secs; real += (Date.now() - t0) / 1000; }
    save();
  }
  // The looks without a storm are taken first, when the computer may still have been busy with something else: where the same look at the
  // end is much quicker, they are taken again.
  const first = run.readings.find((r) => r.id === 'before');
  if (!startWasOff(run.readings) || (Date.now() - begun) / 1000 > CAP + 30) return;
  log(`the first looks were slowed by something else (${f1(first.frame)} ms a frame without a storm, ${f1(run.readings.find((r) => r.id === 'after').frame)} at the end): they are taken again`);
  run.slowStart = run.readings.filter((r) => r.id.startsWith('before'));
  for (const s of TAKEN.filter((t) => run.slowStart.some((r) => r.id === t.id))) {
    try { await take(s); } catch (e) { log(`${s.say}: could not be read again (${String(e.message).split('\n')[0].slice(0, 200)})`); await lostDuring(s); return; }
    run.readings.splice(run.readings.findIndex((r) => r.id === s.id), 1);
    save();
  }
}

// ---- the run
async function main() {
  // (A run whose process was killed outright leaves its folder; nobody else will take it away.)
  try { for (const d of readdirSync(SCRATCH)) { const m = /^storm-(\d+)$/.exec(d); if (m && Number(m[1]) !== process.pid && !alive(Number(m[1]))) await dropFolder(path.join(SCRATCH, d)); } } catch { /* no folder yet */ }
  log(`the storm bench: about ${Math.round((stepsSecs(TAKEN) + 90) / 60)} minutes, ${CAP / 60 + 1} at the most. A Chrome window opens by itself; leave it open and in sight until it closes, and use the computer as little as you can.`);
  run.browsers = openBrowsers();
  if (run.browsers?.length) log(`${run.browsers.join(' and ')} ${run.browsers.length > 1 ? 'are' : 'is'} open: if the game runs there, or a video, the numbers will be off. Going on all the same.`);
  if (packages.other.length) log(`the packages in this folder are not those this build asks for (${packages.other.join(', ')}); npm install brings them. Going on all the same.`);
  run.power = powerState();
  if (run.power.battery) log('on battery: plugged in, the numbers would say more. Going on all the same.');
  if (run.power.saving) log('Low Power Mode is on: without it the numbers would say more. Going on all the same.');
  const awake = keepAwake();
  if (awake) { try { const c = spawn(awake.cmd, awake.args, { stdio: 'ignore', ...spawnOptions() }); c.on('error', () => {}); children.add(c); } catch { /* the screen may sleep */ } }

  await session.takeChrome('storm bench');
  begun = Date.now();
  await session.memoryGate('opening Chrome');
  run.freeGb = +freeMemory().gb.toFixed(1);
  const vite = await startVite({ name: 'storm', root: REPO, port: vitePort, tree: REPO, cache: OWN, out: OUT, log: note, children });
  chrome = await startChrome({ port: chromePort, profile: path.join(OWN, 'profile'), size: sizeM ? [Number(sizeM[1]), Number(sizeM[2])] : null, dpr: 0, log: note, children, early: earlyAt({ planet: 'dantooine' }) });
  cdp = chrome.cdp;
  run.browser = chrome.version;
  // The screen's own step, read on an empty page before the game asks anything of the card.
  const step = await cdp.ev('new Promise((res) => { const t = []; const f = (x) => { t.push(x); if (t.length > 60) res((t[60] - t[10]) / 50); else requestAnimationFrame(f); }; requestAnimationFrame(f); })', 30000).catch(() => null);
  log('the game is starting on Dantooine');
  const arrived = await boot(cdp, vite.url, 'the game', { log: note, tier: 'high', extra: PAGE_TIME, arriveMs: 300000 });
  await cdp.ev(readFileSync(path.join(HERE, 'stormPage.js'), 'utf8'));
  const world = await cdp.ev('__bench.world()');
  if (world !== 'dantooine') { const t = await cdp.ev("__bench.travel('dantooine', 240000)", 250000); if (t.planet !== 'dantooine') throw new Error(`the game stands on ${t.planet ?? world}, not on Dantooine: is that world converted here?`); }
  const page = await cdp.ev('__bench.machine()');
  run.card = page.adapter;
  run.limits = { adapter: page.limits, game: page.device };
  run.screen = { css: page.css, dpr: page.dpr, canvas: page.canvas, ms: step, whole: sizeM === null };
  run.quality = page.cloudTier;
  const b = await cdp.ev('__storm.begin()', 60000);
  starts = b.starts;
  suns = b.suns;
  run.starts = starts;
  run.shaftsHere = b.shafts;
  run.stormsHere = b.storms;
  run.boot = arrived;
  run.tier = arrived.tier?.after ?? 'something else';
  log(`there after ${((Date.now() - begun) / 1000).toFixed(0)} s; ${TAKEN.length} steps to go`);
  // (What another bench keeps this one waiting is not this one's time.)
  begun += (await session.takeCard('storm bench')).waitedMs;
  // (Everything the steps ask for but the camera is as the game starts; the camera and the sky are stood once here, so that what comes to rest is what is read.)
  await move(['stand', { storm: null, view: 'ahead' }]);
  run.settled = await cdp.ev('__storm.settle()', 60000);
  note(`at rest after ${(run.settled.ms / 1000).toFixed(0)} s (each second's frame: ${run.settled.rows.join(' ')} ms)`);
  await steps();
  run.power = Object.fromEntries(Object.entries(powerState()).map(([k, v]) => [k, run.power[k] === true || v === true ? true : v]));
  run.pageLog = cdp.logs.filter((l) => /frame failed|exception|lost|Invalid|Shader Error|OutOfMemory/i.test(l)).slice(-30);
}

let failed = null;
try { await main(); } catch (e) {
  failed = e;
  run.stopped = String(e.message).slice(0, 400);
  if (cdp) run.pageLog = cdp.logs.slice(-40);
}
run.took = Date.now() - begun;
save();
try { if (chrome) await closeChrome(chrome, children); } catch { /* gone already */ }
children.stopAll();
await session.letLocksGo();
const gone = await clearUp();
if (failed) log(`the bench could not go on: ${failed.message}. ${run.readings.length ? 'What it read stands below.' : `What the game said is in ${path.join(OUT, 'results.json')} (pageLog).`}`);
if (!gone) log(`its own folder could not be taken away: ${OWN}`);
if (run.readings.length || run.minute) console.log(`\n--------------- copy from here ---------------\n${summaryOf(run)}\n--------------- to here ---------------\n`);
console.log(`Everything read is in ${OUT} (summary.txt is the text above).`);
process.exit(failed || run.lost ? 1 : 0);
