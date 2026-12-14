// The flight flip (4 December: his answer to the empty-air jump's numbers, "skip on when in flight, more steps on ground. Flip it when you
// fly or get out?", and his go: "on foot more steps, in flight the three-way choice starting at the skip"). Every check runs the game's own
// code; the comparisons with the builds before load their modules out of git: d448e4a (before the jump) and 76d15d8 (the jump everywhere).
//   1. the rule: `writeWayInto` writes the steps into both lanes that carry them and the jump's lane by the way flight mode takes, for
//      every way on foot and in flight; the map gathers the jump's bound exactly where a way could take the skip now (`jumpGathers`);
//   2. on foot, at the start (the raised budget), every uniform the march's dials, reach and way write is d448e4a's with its budget raised
//      to 256 and 256, to the bit; at today's budget, d448e4a's as it stood;
//   3. in flight, at the start (the skip) with the map's slots valid, every uniform is 76d15d8's (the jump on) to the bit; at the raised
//      budget d448e4a's at 256, at today's budget d448e4a's;
//   4. the pass's own frame (the game's `GpuCloudPass` over a stand-in renderer, as the march's allocation suite drives it): a ship's
//      camera climbing into a band and coming back out, the steps and the jump's lane flip on the very frame flight mode does, and the
//      frame draws the program with the jump only on those frames; the call stands straight after flight mode is decided;
//   5. the dials: the two ways a row of three buttons each on the march's shelf beside the raised budget's two, where the jump's switch
//      stood; the copied line read back by the console's own setter; the old switch refused.
// (The lean clouds experiment, round 1, this branch only: the skip is out with the empty-air jump, critique 8.1's, and flight starts on the
// raised budget. The flip stands between today's budget and the raised budget; the jump's lane, its gathering and its program are held
// gone, and every comparison with the builds before is by name less the lanes the patches out on this branch wrote, `leanLanes.ts`. The
// jump's map half, its gathering, its bound and the state that said whether its slots held the rings, `JUMP_STATE`, went after it, so
// the checks that set those slots valid are gone with them.)
// (Its `lean/1b`: flight mode is out, and with it the flip itself: one way, `footWay`, on foot and flying alike. 1 holds the rule for
// the one way; 3, flight's uniforms, is gone; 4 climbs into the band and back with no flight mode, the raised budget throughout; 5 holds
// the one row, `flightWay` refused by name. The fixes after the round's check named the suite for what it holds now, the way; it was
// `cloudFlightFlip.test.ts`.)
// (The empty-air jump carried back onto 2b, 13 December: flight mode is back to pick the way alone, the skip in flight, and the flip
// with it in `cloudFlightFlip.test.ts`, the jump itself in `cloudJump.test.ts`, both 4240701's suites mended for 2b. This suite holds
// what stands on foot, 2b's own to the bit: 1 the rule on foot (the jump's lane 2b's 0.5 at every way and whatever the map's slots, the
// map gathering nothing with no ship flown), 2 the uniforms on foot, 4 the climb with no ship flown (no flight mode, the raised budget
// and 2b's programs throughout), 5 the foot's row of two beside flight's own way.)
// (Clouds step A, P2 on foot, 14 December, a throwaway version: the skip taken on foot and its start. Widened here: 1 the skip's number
// on foot marches the raised budget and its lane comes on where the slots are valid, the map gathering for it with no ship; 2 the start
// is the skip, its slots not yet valid, so its numbers are those of the raised budget; 5 the foot's row of three, the skip taken. The
// climb of 4 runs with the slots not valid, so its frames are still 2b's programs.)
//
// Run: node tools/swg/tests/cloudWay.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { extractOldSrc, REPO } from './airTrees.ts';
import { leanAligned } from './leanLanes.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const root = fileURLToPath(new URL('../../../', import.meta.url));
const src = (p: string): string => readFileSync(root + p, 'utf8').replace(/\r\n/g, '\n');

const BEFORE = 'd448e4a';
const SKIP = '76d15d8';
const OLD = extractOldSrc(BEFORE);
const PREV = extractOldSrc(SKIP);
const NEW = join(REPO, 'src');
process.on('exit', () => {
  for (const d of [OLD, PREV]) {
    try {
      rmSync(dirname(d), { recursive: true, force: true });
    } catch {
      /* a temporary folder the system clears in its own time */
    }
  }
});
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [OLD, PREV, NEW], packageBase: join(REPO, 'package.json') } });
const load = async (base: string, path: string): Promise<Any> => await import(pathToFileURL(join(base, path)).href);

const TU = await load(NEW, 'sky/clouds/cloudTune.ts');
const MA = await load(NEW, 'sky/clouds/cloudMarch.ts');
const LY = await load(NEW, 'sky/clouds/cloudLayers.ts');
const SH = await load(NEW, 'sky/clouds/cloudShape.ts');
const JU = await load(NEW, 'sky/clouds/cloudJump.ts');
const T = TU.CLOUD_TUNE;
const U = MA.CLOUD_U;
const START = { footWay: T.footWay, flightWay: T.flightWay, raisedSteps: T.raisedSteps, raisedStepsHorizon: T.raisedStepsHorizon };

/** Every number of a set of the march's uniforms by name, in key order (vectors, matrices and arrays of them). */
const numbersOf = (u: Any): [string, number][] => {
  const out: [string, number][] = [];
  for (const k of Object.keys(u).sort()) {
    const v = u[k];
    const add = (x: Any, p: string): void => {
      if (x && typeof x.x === 'number') out.push([`${p}.x`, x.x], [`${p}.y`, x.y], [`${p}.z`, x.z], [`${p}.w`, x.w]);
      else if (x && x.elements) x.elements.forEach((e: number, i: number) => out.push([`${p}[${i}]`, e]));
    };
    if (Array.isArray(v)) v.forEach((x, i) => add(x, `u.${k}[${i}]`));
    else add(v, `u.${k}`);
  }
  return out;
};
/** How many numbers differ, by name, the lean round's dropped lanes left out of both (`leanLanes.ts`). */
const differ = (a0: [string, number][], b0: [string, number][]): number => {
  const [a, b] = leanAligned(a0, b0);
  let n = a.length === b.length ? 0 : 1;
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i][0] !== b[i][0] || !Object.is(a[i][1], b[i][1])) n++;
  return n;
};
/** How many numbers of two plain lists differ. */
const differN = (a: number[], b: number[]): number => {
  let n = 0;
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (!Object.is(a[i], b[i])) n++;
  return n;
};
/** A packed stack of three layers (a heap deck, a cirrus and a mix), by a build's own modules. */
const stackOf = (ly: Any): { stack: Float32Array; count: number } => {
  const layers = [ly.newCloudLayer('cumulus'), ly.newCloudLayer('cirrus'), ly.newCloudLayer('stratocumulus')];
  layers[2].types = ['stratocumulus', 'cumulus'];
  layers[2].shares = [0.5, 0.5];
  const stack = new Float32Array(ly.CLOUD_STACK_FLOATS);
  const count = ly.packStack(layers, ly.newStackFrame(), stack);
  return { stack, count };
};

// ------------------------------------------------------------------------------------------------ 1. the rule
{
  T.steps = 64;
  T.stepsHorizon = 128;
  T.raisedSteps = 240;
  T.raisedStepsHorizon = 250;
  const warp0 = SH.CLOUD_LOOK.warp;
  let rows = 0;
  let bad = '';
  for (let foot = 0; foot < 3; foot++) {
    for (const valid of [false, true]) {
      T.footWay = foot;
      JU.JUMP_STATE.valid = valid;
      U.t0.x = -1;
      U.st.x = -1;
      U.st.y = -1;
      U.l12.x = -1;
      MA.writeWayInto(U);
      // (P2 on foot: the skip's number marches the raised budget on foot, and its lane comes on where the slots are valid.)
      const wantUp = foot >= 1 ? 240 : 64;
      const wantH = foot >= 1 ? 250 : 128;
      const wantLane = foot === 1 && valid ? 2 : 0.5;
      rows++;
      if (U.t0.x !== wantUp || U.st.x !== wantUp || U.st.y !== wantH || U.l12.x !== wantLane) bad ||= `foot ${foot}, slots valid ${valid}: ${U.t0.x} ${U.st.x} ${U.st.y}, lane ${U.l12.x}`;
    }
  }
  JU.JUMP_STATE.valid = false;
  ok(rows === 6 && bad === '' && !('t10' in U), `on foot the way writes the steps into both lanes, in each of ${rows} cases (today's budget the tier's steps, the raised budget its own; P2 on foot: the skip the raised budget's too, its lane on with the map's slots valid and 2b's 0.5 at every other way)${bad ? `: ${bad}` : ''}`);
  SH.CLOUD_LOOK.warp = warp0;
  // (The lean round: the map gathered the jump's bound nowhere, its rule `jumpGathers` out with the skip. Carried back onto 2b on
  // 13 December, it gathers in flight alone, in a ship with flight's way the skip, `cloudFlightFlip.test.ts`: with no ship flown, at
  // every way, nothing.)
  let gathers = false;
  for (const foot of [0, 2]) {
    for (const flight of [0, 1, 2]) {
      T.footWay = foot;
      T.flightWay = flight;
      TU.CLOUD_FLIGHT.ship = false;
      if (TU.jumpGathers()) gathers = true;
    }
  }
  ok(!gathers, "with no ship flown the map gathers nothing of the jump's bound at today's budget or the raised budget on foot, whatever flight's way (so on foot it dispatches nothing of it there)");
  // (P2 on foot: with the foot's way the skip the map gathers on foot, ship or none, 4240701's foot line.)
  let footGathers = true;
  for (const flight of [0, 1, 2]) {
    T.footWay = 1;
    T.flightWay = flight;
    TU.CLOUD_FLIGHT.ship = false;
    if (!TU.jumpGathers()) footGathers = false;
  }
  ok(footGathers, "with the foot's way the skip the map gathers the jump's bound on foot with no ship flown, whatever flight's way (P2 on foot)");
  Object.assign(T, START);
}

// ------------------------------------------------------------------------------------------------ 2 and 3. the uniforms against the builds before
{
  const OT = await load(OLD, 'sky/clouds/cloudTune.ts');
  const OM = await load(OLD, 'sky/clouds/cloudMarch.ts');
  const OLY = await load(OLD, 'sky/clouds/cloudLayers.ts');
  const PLY = await load(PREV, 'sky/clouds/cloudLayers.ts');
  const mine = stackOf(LY);
  const old = stackOf(OLY);
  const prev = stackOf(PLY);
  ok(differN(Array.from(mine.stack), Array.from(old.stack)) === 0 && differN(Array.from(mine.stack), Array.from(prev.stack)) === 0 && mine.count === old.count, `the three builds pack the same stack (${mine.count} layers), so their frames are written from one`);
  /** A build's march's uniforms as its frame writes them (its dials, its reach and, in the tree, its way). */
  const tree = (): [string, number][] => {
    MA.writeDials(U);
    MA.writeReachInto(U, mine.stack, mine.count);
    MA.writeWayInto(U);
    return numbersOf(U);
  };
  const before = (steps: number, horizon: number): [string, number][] => {
    OT.CLOUD_TUNE.steps = steps;
    OT.CLOUD_TUNE.stepsHorizon = horizon;
    OM.writeDials(OM.CLOUD_U);
    OM.writeReachInto(OM.CLOUD_U, old.stack, old.count);
    OT.CLOUD_TUNE.steps = 64;
    OT.CLOUD_TUNE.stepsHorizon = 128;
    return numbersOf(OM.CLOUD_U);
  };
  // 2. On foot.
  const footStart = tree();
  const b256 = before(256, 256);
  // (P2 on foot: the start is the skip, its slots not yet valid here, which writes the raised budget's numbers to the bit.)
  ok(T.footWay === 1 && JU.JUMP_STATE.valid === false && T.raisedSteps === 256 && T.raisedStepsHorizon === 256 && differ(footStart, b256) === 0, `on foot at the start (the skip on the raised budget, 256 and 256, its slots not yet valid) every uniform the march's dials, reach and way write is ${BEFORE}'s with its budget raised to 256 and 256, to the bit by name (${footStart.length} numbers)`);
  ok(differ(footStart, before(64, 128)) === 3, `and differs from ${BEFORE}'s own frame in the three lanes that carry the budget alone`);
  T.footWay = 0;
  ok(differ(tree(), before(64, 128)) === 0, `on foot at today's budget every uniform is ${BEFORE}'s to the bit`);
  T.footWay = START.footWay;
  // 3. (`lean/1b`: in flight, the way flight mode took, is out with flight mode: flying writes what on foot writes, above.)
  Object.assign(T, START);
}

// ------------------------------------------------------------------------------------------------ 4. the pass's own frame
{
  const { AIR } = await load(NEW, 'sky/air/airApi.ts');
  const { markSeeTarget } = await load(NEW, 'sky/air/airSee.ts');
  const { markMotionTarget } = await load(NEW, 'core/gpu/motion.ts');
  const tick = (): Promise<unknown> => new Promise((r) => setImmediate(r));
  const depth = new THREE.DepthTexture(64, 36, THREE.FloatType);
  const target = new THREE.RenderTarget(64, 36, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: true, samples: 0, depthTexture: depth, count: 3 });
  target.texture.name = 'fx.scene';
  markMotionTarget(target);
  markSeeTarget(target);
  AIR.tables = { nodes: {}, ready: true } as Any;
  AIR.frame.on = true;
  // (The empty-air jump carried back onto 2b: the face's two reads the jump's walk makes, `ringOff` and `jumpBound`, stood in too.)
  MA.CLOUD_FACE.face = { sample() {}, sampleProfile() {}, cutPair() {}, cutCover() {}, weights() {}, slot() {}, typeSlot() {}, frame: null, band() {}, ringOff() {}, jumpBound() {} } as Any;
  MA.CLOUD_FACE.ready = () => true;
  const drawn: Any[] = [];
  const r: Any = { reversedDepthBuffer: true, getRenderTarget: () => null, setRenderTarget() {}, render(o: Any) { drawn.push(o); }, compileAsync: () => Promise.resolve(), compileComputeAsync: () => Promise.resolve(), compute() {}, copyTextureToTexture() {} };
  const pass = new MA.GpuCloudPass(r, target);
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 9000);
  camera.position.set(1200.5, 40.5, -3400.5);
  camera.updateMatrixWorld();
  const ctx: Any = { renderer: r, near: 0.05, far: 9000.5, space: false, cameraUnderwater: false, cameraSubmerged: false, frame: 0, tanHalfFov: new THREE.Vector2(1.1, 0.6), camera, dt: 1 / 60, cameraCut: false };
  const input: Any = { width: 64, height: 36, texture: new THREE.Texture() };
  const output: Any = { width: 64, height: 36, texture: new THREE.Texture() };
  const { stack, count } = stackOf(LY);
  const F = TU.CLOUD_FEED;
  F.stack = stack;
  F.count = count;
  F.drift = new Float64Array(LY.CLOUD_LAYER_MAX * 4);
  F.layers = [LY.newCloudLayer('cumulus')];
  F.version = 1;
  F.seconds = 31_536_000.375;
  const lo = stack[0];
  const hi = stack[1];
  TU.setCloudsOn(true);
  const P = pass as Any;
  const step = (y: number): { up: number; horizon: number; t0: number; program: string } => {
    ctx.frame++;
    camera.position.y = y;
    camera.updateMatrixWorld();
    drawn.length = 0;
    let program = 'none';
    if (pass.enabled(ctx)) {
      pass.prepare(ctx);
      pass.render(ctx, input, output);
      // (Row 24a's item 7: either program's calm twin, drawn while no storm layer stands. After C3, 8 December: node's device, at WebGPU's
      // default textures, draws the light bake too once its grids are whole. The lean round: one march and its bake's, no jump's twin.)
      // (The empty-air jump carried back onto 2b: each program's twin with the jump read as 'jump', so a frame on foot drawing one fails.)
      program = [P.marchJump, P.calmJump, P.bakeJump, P.bakeCalmJump].some((g) => g && drawn.includes(g.mesh)) ? 'jump' : [P.marchG, P.calmG, P.bakeG, P.bakeCalmG].some((g) => g && drawn.includes(g.mesh)) ? 'march' : 'none';
    }
    return { up: U.st.x, horizon: U.st.y, t0: U.t0.x, program };
  };
  // The build answered (its stand-in compiles), as the allocation suite waits for it. (`lean/1b`: no ship to say flown; flight mode is out.)
  // (Row 24a's item 7: the calm twins made from a timer, so a timer's turn between frames.)
  for (let i = 0; i < 120 && !pass.drewLast; i++) {
    step(lo - 600);
    await new Promise((r) => setTimeout(r, 1));
  }
  ok(pass.drewLast === true, 'the stand-in pass comes to draw');
  // Take-off: from 600 m under the band's base to its middle, 30 m a frame (a fast climb, which until `lean/1b` took flight mode out
  // entered flight mode near the base), then a landing: back down to 600 m under, held there two seconds.
  const ys: number[] = [];
  for (let y = lo - 600; y <= (lo + hi) / 2; y += 30) ys.push(y);
  const down: number[] = [];
  for (let y = (lo + hi) / 2; y >= lo - 600; y -= 30) down.push(y);
  for (let i = 0; i < 120; i++) down.push(lo - 600);
  let wrong = '';
  let inBand = 0;
  let frames = 0;
  for (const y of [...ys, ...down]) {
    const s = step(y);
    frames++;
    if (y >= lo && y <= hi) inBand++;
    if (s.up !== T.raisedSteps || s.t0 !== T.raisedSteps || s.horizon !== T.raisedStepsHorizon || s.program !== 'march') wrong ||= `at ${y.toFixed(0)} m: steps ${s.up}/${s.horizon}, t0 ${s.t0}, program ${s.program}`;
  }
  // (The empty-air jump carried back onto 2b brings flight mode back, a ship's alone: with no ship flown the camera's climb never enters
  // it, and every frame is 2b's, `lean/1b`'s flying as on foot.)
  ok(inBand > 10 && wrong === '' && TU.CLOUD_FLIGHT.ship === false && TU.CLOUD_FLIGHT.on === false, `through a take-off and a landing with no ship flown (${frames} frames, ${inBand} inside the band) every frame marches at the raised budget with 2b's programs, out of flight mode${wrong ? `: ${wrong}` : ''}`);
  Object.assign(T, START);
  TU.setCloudsOn(false);
  pass.dispose();
  const m = src('src/sky/clouds/cloudMarch.ts');
  // (`lean/1b` took out the flight mode that decided it; carried back onto 2b with the empty-air jump in 4240701's order, the give-way's
  // step, flight mode, then the way.)
  ok(/dynStep\(DYN_STATE, giveWayActs\(cut, flying\)[^\n]*\n\s*CLOUD_FLIGHT\.on = flying;\s*\/\/[^\n]*\n\s*writeWayInto\(u, flying\);\s*\/\/ Step 2's part A/.test(m) && (m.match(/writeWayInto\(/g) ?? []).length === 2, "the frame writes the way straight after the give-way's step and flight mode, before anything else of the frame reads it, and nowhere else");
  ok(!/t10\.x = /.test(m.slice(m.indexOf('export function writeDials('), m.indexOf('export function writeReach('))), "the march's dials no longer write the jump's lane (the way does)");
}

// ------------------------------------------------------------------------------------------------ 5. the dials
{
  const D = await load(NEW, 'sky/clouds/cloudDials.ts');
  const UI = await load(NEW, 'ui/dials.ts');
  const groups = D.marchDialGroups();
  const march = groups.find((g: Any) => g.title === 'The march');
  const keys = march.dials.map((d: Any) => d.key);
  const at = (k: string): number => keys.indexOf(`tune.march.${k}`);
  // (The empty-air jump carried back onto 2b: flight's way stands beside the foot's again, `cloudFlightFlip.test.ts`.)
  const order = ['lightMip', 'footWay', 'flightWay', 'raisedSteps', 'raisedStepsHorizon'].map(at);
  ok(order.every((v, i) => v > 0 && (i === 0 || v === order[i - 1] + 1)) && !keys.includes('tune.march.jump'), "on the march's shelf the ways and the raised budget's two stand together where the jump's switch stood, in that order, the switch gone");
  // (The lean round: two buttons a row, the skip out on this branch; both start at the raised budget.)
  const foot = march.dials[at('footWay')];
  // (P2 on foot: three buttons, the skip among them, starting at the skip.)
  ok(foot.kind === 'choice' && foot.choices.join('|') === "today's budget|the skip|the raised budget" && foot.get() === 'the skip', 'the way is a row of three buttons, today\'s budget, the skip and the raised budget, starting at the skip (P2 on foot)');
  const raised = march.dials[at('raisedSteps')];
  ok(raised.kind === 'number' && raised.min === 8 && raised.max === 256 && raised.step === 1 && raised.get() === 256 && march.dials[at('raisedStepsHorizon')].get() === 256, "the raised budget's steps are whole, 8 to 256, from 256 and 256");
  const set = { helper: 'clouds', groups, shipped: UI.readDials(groups) };
  foot.set("today's budget");
  raised.set(192);
  ok(T.footWay === 0 && T.raisedSteps === 192, 'a button and a slider set the dials through the console\'s own setter');
  const line = UI.movedArgs(set);
  ok(line === "{ tune: { march: { footWay: 'today\\'s budget', raisedSteps: 192 } } }", `the copied line says what moved in words (${line})`);
  Object.assign(T, START);
  const said = TU.tuneMarch({ footWay: "today's budget", raisedSteps: 192 });
  ok(said.length === 0 && T.footWay === 0 && T.raisedSteps === 192, 'and the console reads that line back');
  // (P2 on foot: the skip taken, in number and in words; the lean round refused it.)
  ok(TU.tuneMarch({ footWay: 1 }).length === 0 && T.footWay === 1 && TU.tuneMarch({ footWay: 0 }).length === 0 && T.footWay === 0 && TU.tuneMarch({ footWay: 'the skip' }).length === 0 && T.footWay === 1 && TU.tuneMarch({ footWay: 0 }).length === 0 && TU.tuneMarch({ footWay: 'the jump' }).length === 1 && TU.tuneMarch({ footWay: 3 }).length === 1 && T.footWay === 0, 'a way takes its number too, the skip among them (P2 on foot), and refuses a word or a number it does not know');
  ok(TU.tuneMarch({ jump: 0 }).length === 1, "the jump's old switch is refused by name (no way of it is left)");
  // (`lean/1b` refused flight's way by name; the empty-air jump carried back onto 2b brings it back, its own dial, which moves nothing on foot.)
  const footNow = (): string => {
    MA.writeWayInto(U);
    return `${U.t0.x},${U.st.x},${U.st.y},${U.l12.x}`;
  };
  const foot0 = footNow();
  ok(TU.tuneMarch({ flightWay: 0 }).length === 0 && T.flightWay === 0 && T.footWay === 0 && footNow() === foot0, "flight's way is a dial of its own, which moves nothing on foot");
  UI.resetDials(set);
  ok(T.footWay === START.footWay && T.raisedSteps === START.raisedSteps, 'Reset all puts the way and the raised budget back');
  Object.assign(T, START);
}

console.log(`\ncloudWay: ${checks} checks passed`);
