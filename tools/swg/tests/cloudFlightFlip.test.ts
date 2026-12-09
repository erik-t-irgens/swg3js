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
//
// Run: node tools/swg/tests/cloudFlightFlip.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { extractOldSrc, REPO } from './airTrees.ts';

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
const J = await load(NEW, 'sky/clouds/cloudJump.ts');
const LY = await load(NEW, 'sky/clouds/cloudLayers.ts');
const SH = await load(NEW, 'sky/clouds/cloudShape.ts');
const T = TU.CLOUD_TUNE;
const U = MA.CLOUD_U;
const START = { footWay: T.footWay, flightWay: T.flightWay, raisedSteps: T.raisedSteps, raisedStepsHorizon: T.raisedStepsHorizon };

/** Every number of a set of the march's uniforms, in key order (vectors, matrices and arrays of them). */
const numbersOf = (u: Any): number[] => {
  const out: number[] = [];
  for (const k of Object.keys(u).sort()) {
    const v = u[k];
    const add = (x: Any): void => {
      if (x && typeof x.x === 'number') out.push(x.x, x.y, x.z, x.w);
      else if (x && x.elements) out.push(...x.elements);
    };
    if (Array.isArray(v)) v.forEach(add);
    else add(v);
  }
  return out;
};
const differ = (a: number[], b: number[]): number => {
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
  J.JUMP_STATE.valid = true;
  const warp0 = SH.CLOUD_LOOK.warp;
  let rows = 0;
  let bad = '';
  for (const flying of [false, true]) {
    for (let foot = 0; foot < 3; foot++) {
      for (let flight = 0; flight < 3; flight++) {
        for (const valid of [false, true]) {
          T.footWay = foot;
          T.flightWay = flight;
          J.JUMP_STATE.valid = valid;
          U.t0.x = -1;
          U.st.x = -1;
          U.st.y = -1;
          U.t10.x = -1;
          MA.writeWayInto(U, flying);
          const way = flying ? flight : foot;
          const wantUp = way === 2 ? 240 : 64;
          const wantH = way === 2 ? 250 : 128;
          const wantLane = way === 1 && valid ? 2 : 0.5;
          rows++;
          if (U.t0.x !== wantUp || U.st.x !== wantUp || U.st.y !== wantH || U.t10.x !== wantLane) bad ||= `flying ${flying}, foot ${foot}, flight ${flight}, valid ${valid}: ${U.t0.x} ${U.st.x} ${U.st.y} ${U.t10.x}`;
        }
      }
    }
  }
  ok(rows === 36 && bad === '', `the way flight mode takes writes the steps into both lanes and the jump's lane, in each of ${rows} cases (today's budget and the skip the tier's steps, the raised budget its own, the lane on only for the skip with its slots valid)${bad ? `: ${bad}` : ''}`);
  T.footWay = 1;
  SH.CLOUD_LOOK.warp = J.JUMP_WARP_MOST + 1;
  MA.writeWayInto(U, false);
  ok(U.t10.x === 0.5, `the skip with the map read's warp past ${J.JUMP_WARP_MOST} m does not jump (the jump's own rule, kept)`);
  SH.CLOUD_LOOK.warp = warp0;
  // The map gathers where a way could take the skip now: on foot by the foot's way, in flight mode's by a ship flown or boarded.
  const F = TU.CLOUD_FLIGHT;
  let gat = '';
  for (let foot = 0; foot < 3; foot++) {
    for (let flight = 0; flight < 3; flight++) {
      for (const ship of [false, true]) {
        T.footWay = foot;
        T.flightWay = flight;
        F.ship = ship;
        const want = foot === 1 || (flight === 1 && ship);
        if (TU.jumpGathers() !== want) gat ||= `foot ${foot}, flight ${flight}, ship ${ship}`;
      }
    }
  }
  F.ship = false;
  ok(gat === '', `the map gathers the jump's bound exactly where a way could take the skip now: on foot by the foot's way, in flight's by a ship flown or boarded${gat ? `: not at ${gat}` : ''}`);
  const g = src('src/sky/clouds/cloudMapGpu.ts');
  ok(/const jump = jumpGathers\(\);[\s\S]{0,300}const full = jumpGatherBefore\(this\.gather, jump, fullAsked, CLOUD_MAP_PARTS\.far\);/.test(g) && /JUMP_STATE\.valid = jumpGatherAfter\(this\.gather, jump, full\);/.test(g), "the map's dispatch gathers by that rule, and the march jumps only once the slots hold the rings (`cloudJump.test.ts` runs the two)");
  ok(/if \(T\.footWay > WAY_SKIP - 0\.5 && T\.footWay < WAY_SKIP \+ 0\.5\) return true;\s*return T\.flightWay > WAY_SKIP - 0\.5 && T\.flightWay < WAY_SKIP \+ 0\.5 && CLOUD_FLIGHT\.ship;/.test(src('src/sky/clouds/cloudTune.ts')), 'and the rule reads the ways and the ship alone');
  Object.assign(T, START);
  J.JUMP_STATE.valid = false;
}

// ------------------------------------------------------------------------------------------------ 2 and 3. the uniforms against the builds before
{
  const OT = await load(OLD, 'sky/clouds/cloudTune.ts');
  const OM = await load(OLD, 'sky/clouds/cloudMarch.ts');
  const OLY = await load(OLD, 'sky/clouds/cloudLayers.ts');
  const PT = await load(PREV, 'sky/clouds/cloudTune.ts');
  const PM = await load(PREV, 'sky/clouds/cloudMarch.ts');
  const PJ = await load(PREV, 'sky/clouds/cloudJump.ts');
  const PLY = await load(PREV, 'sky/clouds/cloudLayers.ts');
  const mine = stackOf(LY);
  const old = stackOf(OLY);
  const prev = stackOf(PLY);
  ok(differ(Array.from(mine.stack), Array.from(old.stack)) === 0 && differ(Array.from(mine.stack), Array.from(prev.stack)) === 0 && mine.count === old.count, `the three builds pack the same stack (${mine.count} layers), so their frames are written from one`);
  /** A build's march's uniforms as its frame writes them (its dials, its reach and, in the tree, its way). */
  const tree = (flying: boolean): number[] => {
    MA.writeDials(U);
    MA.writeReachInto(U, mine.stack, mine.count);
    MA.writeWayInto(U, flying);
    return numbersOf(U);
  };
  const before = (steps: number, horizon: number): number[] => {
    OT.CLOUD_TUNE.steps = steps;
    OT.CLOUD_TUNE.stepsHorizon = horizon;
    OM.writeDials(OM.CLOUD_U);
    OM.writeReachInto(OM.CLOUD_U, old.stack, old.count);
    OT.CLOUD_TUNE.steps = 64;
    OT.CLOUD_TUNE.stepsHorizon = 128;
    return numbersOf(OM.CLOUD_U);
  };
  const skip = (): number[] => {
    PT.CLOUD_TUNE.jump = 1;
    PJ.JUMP_STATE.valid = true;
    PM.writeDials(PM.CLOUD_U);
    PM.writeReachInto(PM.CLOUD_U, prev.stack, prev.count);
    PJ.JUMP_STATE.valid = false;
    return numbersOf(PM.CLOUD_U);
  };
  // 2. On foot.
  const footStart = tree(false);
  const b256 = before(256, 256);
  ok(T.footWay === 2 && T.raisedSteps === 256 && T.raisedStepsHorizon === 256 && differ(footStart, b256) === 0, `on foot at the start (the raised budget, 256 and 256) every uniform the march's dials, reach and way write is ${BEFORE}'s with its budget raised to 256 and 256, to the bit (${footStart.length} numbers, the jump's lane its 0.5)`);
  ok(differ(footStart, before(64, 128)) === 3, `and differs from ${BEFORE}'s own frame in the three lanes that carry the budget alone`);
  J.JUMP_STATE.valid = true;
  ok(differ(tree(false), b256) === 0, "the map's slots valid change nothing on foot (no skip there)");
  T.footWay = 0;
  ok(differ(tree(false), before(64, 128)) === 0, `on foot at today's budget every uniform is ${BEFORE}'s to the bit`);
  T.footWay = START.footWay;
  // 3. In flight (the map's slots valid, as a ship boarded long before its camera stands in a band has them).
  ok(T.flightWay === 1 && differ(tree(true), skip()) === 0, `in flight at the start (the skip), the map's slots valid, every uniform is ${SKIP}'s with the jump on to the bit`);
  J.JUMP_STATE.valid = false;
  ok(differ(tree(true), before(64, 128)) === 0, `in flight with the slots not yet valid, ${BEFORE}'s (no jump until the bound is whole)`);
  J.JUMP_STATE.valid = true;
  T.flightWay = 2;
  ok(differ(tree(true), b256) === 0, `in flight at the raised budget, ${BEFORE}'s at 256 and 256`);
  T.flightWay = 0;
  ok(differ(tree(true), before(64, 128)) === 0, `in flight at today's budget, ${BEFORE}'s`);
  Object.assign(T, START);
  J.JUMP_STATE.valid = false;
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
  const step = (y: number): { flying: boolean; up: number; horizon: number; t0: number; lane: number; program: string } => {
    ctx.frame++;
    camera.position.y = y;
    camera.updateMatrixWorld();
    drawn.length = 0;
    let program = 'none';
    if (pass.enabled(ctx)) {
      pass.prepare(ctx);
      pass.render(ctx, input, output);
      // (Row 24a's item 7: either program's calm twin, drawn while no storm layer stands, the jump's choice the same.)
      // (After C3, 8 December: node's device, at WebGPU's default textures, draws the light bake too once its grids are whole,
      // so the bake's march with the jump and without count as the same two programs.)
      program = [P.marchG, P.calmG, P.bakeG, P.bakeCalmG].some((g) => g && drawn.includes(g.mesh)) ? 'jump' : [P.marchOff, P.calmOff, P.bakeOff, P.bakeCalmOff].some((g) => g && drawn.includes(g.mesh)) ? 'off' : 'none';
    }
    return { flying: TU.CLOUD_FLIGHT.on, up: U.st.x, horizon: U.st.y, t0: U.t0.x, lane: U.t10.x, program };
  };
  // The build answered (its stand-in compiles), as the allocation suite waits for it.
  TU.CLOUD_FLIGHT.ship = true;
  // (Row 24a's item 7: the calm twins made from a timer, so a timer's turn between frames.)
  for (let i = 0; i < 120 && !pass.drewLast; i++) {
    step(lo - 600);
    await new Promise((r) => setTimeout(r, 1));
  }
  ok(pass.drewLast === true, 'the stand-in pass comes to draw');
  // The map's slots valid from the dispatch after the ship was boarded (its gathering on: the start's flight way is the skip).
  ok(TU.jumpGathers() === true, 'with a ship boarded and the skip for flight, the map gathers');
  J.JUMP_STATE.valid = true;
  // Take-off: from 600 m under the band's base to its middle, 30 m a frame (a fast climb: flight mode may come a little before the
  // base, within `flightNear`), then a landing: back down to 600 m under, the hold run out (`flightHold`).
  const ys: number[] = [];
  for (let y = lo - 600; y <= (lo + hi) / 2; y += 30) ys.push(y);
  const down: number[] = [];
  for (let y = (lo + hi) / 2; y >= lo - 600; y -= 30) down.push(y);
  for (let i = 0; i < 120; i++) down.push(lo - 600);
  let wrong = '';
  let flips = 0;
  let last: boolean | null = null;
  let flightFrames = 0;
  let footFrames = 0;
  for (const y of [...ys, ...down]) {
    const s = step(y);
    if (last !== null && s.flying !== last) flips++;
    last = s.flying;
    if (s.flying) flightFrames++;
    else footFrames++;
    const want = s.flying ? { up: T.steps, horizon: T.stepsHorizon, lane: 2, program: 'jump' } : { up: T.raisedSteps, horizon: T.raisedStepsHorizon, lane: 0.5, program: 'off' };
    if (s.up !== want.up || s.t0 !== want.up || s.horizon !== want.horizon || s.lane !== want.lane || s.program !== want.program) wrong ||= `at ${y.toFixed(0)} m (flight ${s.flying}): steps ${s.up}/${s.horizon}, t0 ${s.t0}, lane ${s.lane}, program ${s.program}`;
  }
  ok(flips === 2 && flightFrames > 10 && footFrames > 10 && wrong === '', `through a take-off and a landing (${flightFrames} frames in flight mode, ${footFrames} out of it, flight mode entered and left once each) every frame marches by its own flight mode: the raised budget with the program without the jump out of it, today's budget with the jump in it, from the very frame flight mode changes${wrong ? `: ${wrong}` : ''}`);
  // The same climb with the ship gone: no flight mode, the raised budget throughout, nothing gathered.
  TU.CLOUD_FLIGHT.ship = false;
  let foot = '';
  for (const y of ys) {
    const s = step(y);
    if (s.flying || s.up !== T.raisedSteps || s.program !== 'off') foot ||= `at ${y.toFixed(0)} m`;
  }
  ok(foot === '' && TU.jumpGathers() === false, `with no ship the same climb stays out of flight mode at the raised budget, the program without the jump, the map gathering nothing${foot ? `: ${foot}` : ''}`);
  TU.setCloudsOn(false);
  J.JUMP_STATE.valid = false;
  pass.dispose();
  const m = src('src/sky/clouds/cloudMarch.ts');
  ok(/CLOUD_FLIGHT\.on = flying;\s*\/\/[^\n]*\n\s*writeWayInto\(u, flying\);\s*\/\/ Step 2's part A/.test(m) && (m.match(/writeWayInto\(/g) ?? []).length === 2, "the frame writes the way straight after flight mode is decided, before anything else of the frame reads it, and nowhere else");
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
  const order = ['lightMip', 'footWay', 'flightWay', 'raisedSteps', 'raisedStepsHorizon'].map(at);
  ok(order.every((v, i) => v > 0 && (i === 0 || v === order[i - 1] + 1)) && !keys.includes('tune.march.jump'), "on the march's shelf the two ways and the raised budget's two stand together where the jump's switch stood, in that order, the switch gone");
  const foot = march.dials[at('footWay')];
  const flight = march.dials[at('flightWay')];
  ok(foot.kind === 'choice' && flight.kind === 'choice' && foot.choices.join('|') === "today's budget|the skip|the raised budget" && foot.get() === 'the raised budget' && flight.get() === 'the skip', 'each way is a row of three buttons, today\'s budget, the skip and the raised budget, starting at the raised budget on foot and the skip in flight');
  const raised = march.dials[at('raisedSteps')];
  ok(raised.kind === 'number' && raised.min === 8 && raised.max === 256 && raised.step === 1 && raised.get() === 256 && march.dials[at('raisedStepsHorizon')].get() === 256, "the raised budget's steps are whole, 8 to 256, from 256 and 256");
  const set = { helper: 'clouds', groups, shipped: UI.readDials(groups) };
  flight.set('the raised budget');
  raised.set(192);
  ok(T.flightWay === 2 && T.raisedSteps === 192, 'a button and a slider set the dials through the console\'s own setter');
  const line = UI.movedArgs(set);
  ok(line === "{ tune: { march: { flightWay: 'the raised budget', raisedSteps: 192 } } }", `the copied line says what moved in words (${line})`);
  Object.assign(T, START);
  const said = TU.tuneMarch({ flightWay: 'the raised budget', raisedSteps: 192 });
  ok(said.length === 0 && T.flightWay === 2 && T.raisedSteps === 192, 'and the console reads that line back');
  ok(TU.tuneMarch({ footWay: 1 }).length === 0 && T.footWay === 1 && TU.tuneMarch({ footWay: 'the jump' }).length === 1 && TU.tuneMarch({ footWay: 3 }).length === 1 && T.footWay === 1, 'a way takes its number too, and refuses a word or a number it does not know');
  ok(TU.tuneMarch({ jump: 0 }).length === 1, "the jump's old switch is refused by name (no way of it is left)");
  UI.resetDials(set);
  ok(T.footWay === START.footWay && T.flightWay === START.flightWay && T.raisedSteps === START.raisedSteps, 'Reset all puts both ways and the raised budget back');
  Object.assign(T, START);
}

console.log(`\ncloudFlightFlip: ${checks} checks passed`);
