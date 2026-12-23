// The march's steps and its empty-air skip, as the trunk keeps them (the skip always on, on foot and in flight, at the most steps).
// Every check runs the game's own code; the comparisons with the builds before load their modules out of git: d448e4a (before the jump)
// and 76d15d8 (the jump everywhere), every comparison by name less the lanes dropped since, `leanLanes.ts`.
//   1. the rule: `writeWayInto` writes the most steps into the two lanes the march reads them from (st.xy; t0.x, which no program read,
//      and t11.z are written by neither the way nor the reach: the dials write the tile's shift, `tileShift`, and the steady samples'
//      reach, `steadyNear`, there), the far steps as many as the give-way leaves (t1.x; part 4 walks it down the ladder), and the jump's
//      lane on where the map's slots are valid and the warp within its borders;
//   2. the uniforms at the start: every uniform the march's dials, reach and steps write is d448e4a's with its budget raised to 256 and
//      256, to the bit;
//   4. the pass's own frame (the game's `GpuCloudPass` over a stand-in renderer, as the march's allocation suite drives it): a ship's
//      camera climbing into a band and coming back out, the most steps and the programs without the jump throughout while the map's slots
//      are not valid, the steps written straight after the give-way's step; and under load each rung of the give-way in the march's lanes
//      on the frame it moves;
//   5. the dials: the most steps' two on the march's shelf, where the jump's switch stood; the copied line read back by the console's own
//      setter; the old switch and the ways refused.
// (It was `cloudFlightFlip.test.ts`, then the way's suite; what only the ways, flight mode and the map's gathering by way reached is
// out with them, and its checks here.)
//
// Run: node tools/swg/tests/cloudWay.test.ts
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { extractOldSrc, REPO } from './airTrees.ts';
import { withFault } from './atBase.ts';
import { leanAligned, leanStartsHeld } from './leanLanes.ts';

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
const SC = await load(NEW, 'sky/clouds/cloudScale.ts');
const T = TU.CLOUD_TUNE;
const U = MA.CLOUD_U;
const START = { raisedSteps: T.raisedSteps, raisedStepsHorizon: T.raisedStepsHorizon };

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
/** How many numbers differ, by name, the dropped lanes left out of both (`leanLanes.ts`; this tree's frame runs its way, so st.xy stay). */
const differ = (a0: [string, number][], b0: [string, number][]): number => {
  const [a, b] = leanAligned(a0, b0, { way: true });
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
  T.raisedSteps = 240;
  T.raisedStepsHorizon = 250;
  const warp0 = SH.CLOUD_LOOK.warp;
  let rows = 0;
  let bad = '';
  // (The skip always on, at the most steps, its lane on where the slots are valid and the warp within; past the warp's borders 0.5.)
  for (const warp of [warp0, JU.JUMP_WARP_MOST + 1]) {
    for (const valid of [false, true]) {
      SH.CLOUD_LOOK.warp = warp;
      JU.JUMP_STATE.valid = valid;
      U.t0.x = -1;
      U.t11.z = -1;
      U.st.x = -1;
      U.st.y = -1;
      U.l12.x = -1;
      MA.writeWayInto(U);
      // (t0.x carries the tile's shift, `tileShift`, and t11.z the steady samples' reach times the scale, `steadyNear`, the dials' own
      // lanes: the way leaves them as they stood, the dials write them, and the reach leaves that.)
      const afterWay = [U.t0.x, U.t11.z].join();
      MA.writeDials(U);
      const afterDials = [U.t0.x, U.t11.z].join();
      MA.writeReachInto(U, null, 0);
      const wantLane = valid && warp <= JU.JUMP_WARP_MOST ? 2 : 0.5;
      const dials = [T.tileShift, T.steadyNear * SC.CLOUD_SCALE[0]].join();
      rows++;
      if (afterWay !== '-1,-1' || afterDials !== dials || [U.t0.x, U.t11.z].join() !== dials || U.st.x !== 240 || U.st.y !== 250 || U.l12.x !== wantLane) bad ||= `warp ${warp}, slots valid ${valid}: ${afterWay} ${afterDials} ${U.t0.x} ${U.t11.z} ${U.st.x} ${U.st.y}, lane ${U.l12.x}`;
    }
  }
  JU.JUMP_STATE.valid = false;
  SH.CLOUD_LOOK.warp = warp0;
  ok(rows === 4 && bad === '' && !('t10' in U), `the march writes the most steps into the two lanes it reads them from, st.x and st.y, in each of ${rows} cases, and neither the dials nor the reach writes over them; t0.x, the steps' lane once, and t11.z are the dials' alone (the tile's shift, the steady samples' reach times the scale), neither the way nor the reach writing them; the jump's lane on with the map's slots valid and the warp within its borders, 0.5 else${bad ? `: ${bad}` : ''}`);
  // (The map always gathers the jump's bound: no rule decides it.)
  ok(!('jumpGathers' in TU) && !('CLOUD_FLIGHT' in TU) && !('MARCH_WAYS' in TU) && !('footWay' in T) && !('flightWay' in T), 'no way and no flight word is left to choose whether the map gathers: it always does');
  Object.assign(T, START);
}

// ------------------------------------------------------------------------------------------------ 2 and 3. the uniforms against the builds before
{
  const OT = await load(OLD, 'sky/clouds/cloudTune.ts');
  const OM = await load(OLD, 'sky/clouds/cloudMarch.ts');
  const OLY = await load(OLD, 'sky/clouds/cloudLayers.ts');
  const PLY = await load(PREV, 'sky/clouds/cloudLayers.ts');
  // (The look's starts the droplets' light moved, held at the build before's while both write, `leanLanes.ts`; put back below.)
  const startsBack = leanStartsHeld(SH.CLOUD_LOOK, (await load(OLD, 'sky/clouds/cloudShape.ts')).CLOUD_LOOK);
  const mine = stackOf(LY);
  const old = stackOf(OLY);
  const prev = stackOf(PLY);
  // (The cirrus layer's s6.w, the profile's high flag, one in the builds before, is packed nought here.)
  const unflag = (s: Float32Array): number[] => Array.from(s).map((v, i) => (i % 40 === 27 && v === 1 ? 0 : v));
  ok(differN(Array.from(mine.stack), unflag(old.stack)) === 0 && differN(Array.from(mine.stack), unflag(prev.stack)) === 0 && mine.count === old.count, `the three builds pack the same stack (${mine.count} layers) but ours' high flag, so their frames are written from one`);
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
  // (The start is the skip, its slots not yet valid here, which writes the most steps' numbers to the bit, on foot and in flight.)
  ok(JU.JUMP_STATE.valid === false && T.raisedSteps === 256 && T.raisedStepsHorizon === 256 && differ(footStart, b256) === 0, `at the start (the skip at the most steps, 256 and 256, its slots not yet valid) every uniform the march's dials, reach and way write is ${BEFORE}'s with its budget raised to 256 and 256, to the bit by name (${footStart.length} numbers)`);
  ok(differ(footStart, before(64, 128)) === 2, `and differs from ${BEFORE}'s own frame in the two lanes that carry the budget alone, st.x and st.y (its third, t0.x, which no program read, carries the tile's shift now and is left out by name, \`leanLanes.ts\`)`);
  // 3. (Flying writes what on foot writes, above.)
  Object.assign(T, START);
  startsBack();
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
  // (The face's two reads the jump's walk makes, `ringOff` and `jumpBound`, stand in too.)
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
  const step = (y: number): { up: number; horizon: number; program: string } => {
    ctx.frame++;
    camera.position.y = y;
    camera.updateMatrixWorld();
    drawn.length = 0;
    let program = 'none';
    if (pass.enabled(ctx)) {
      pass.prepare(ctx);
      pass.render(ctx, input, output);
      // (Row 24a's item 7: either program's calm twin, drawn while no storm layer stands. After C3, 8 December: node's device, at WebGPU's
      // default textures, draws the light bake too once its grids are whole.)
      // (The empty-air jump: each program's twin with the jump read as 'jump', so a frame on foot drawing one while the slots are not
      // valid fails.)
      program = [P.marchJump, P.calmJump, P.bakeJump, P.bakeCalmJump].some((g) => g && drawn.includes(g.mesh)) ? 'jump' : [P.marchG, P.calmG, P.bakeG, P.bakeCalmG].some((g) => g && drawn.includes(g.mesh)) ? 'march' : 'none';
    }
    return { up: U.st.x, horizon: U.st.y, program };
  };
  // The build answered (its stand-in compiles), as the allocation suite waits for it. (No ship to say flown: there is no flight mode.)
  // (Row 24a's item 7: the calm twins made from a timer, so a timer's turn between frames.)
  for (let i = 0; i < 120 && !pass.drewLast; i++) {
    step(lo - 600);
    await new Promise((r) => setTimeout(r, 1));
  }
  ok(pass.drewLast === true, 'the stand-in pass comes to draw');
  // Take-off: from 600 m under the band's base to its middle, 30 m a frame (a fast climb), then a landing: back down to 600 m under,
  // held there two seconds.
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
    if (s.up !== T.raisedSteps || s.horizon !== T.raisedStepsHorizon || s.program !== 'march') wrong ||= `at ${y.toFixed(0)} m: steps ${s.up}/${s.horizon}, program ${s.program}`;
  }
  // (No flight mode, the skip always on; the map's slots never valid in this stand-in, so every frame is the programs without the jump
  // at the most steps, flying as on foot.)
  ok(inBand > 10 && wrong === '', `through a take-off and a landing (${frames} frames, ${inBand} inside the band) every frame marches at the most steps with the programs without the jump while the map's slots are not valid${wrong ? `: ${wrong}` : ''}`);
  // Under load the give-way's rung is in the march's lanes on the very frame it moves (a lane written before the controller's step would
  // stand a frame behind): down the ladder and back up, the far steps and the storms' reach as the rung asks on every frame, the steps the
  // dials' throughout.
  const DY = await load(NEW, 'sky/clouds/cloudDyn.ts');
  /** The ladder walked by the pass's frames (200 at 25 ms, the rest at 12), a march's own lanes read after each: the rungs, the first lane behind. */
  const walk = (u: Any, n: number): { rungs: string; behind: string } => {
    DY.dynReset(DY.DYN_STATE);
    let behind = '';
    const rungs: number[] = [];
    for (let i = 0; i < n; i++) {
      DY.DYN_IN.interval = i < 200 ? 25 : 12;
      DY.DYN_IN.main = 4;
      step(lo - 600);
      const S = DY.DYN_STATE;
      if (rungs[rungs.length - 1] !== S.level) rungs.push(S.level);
      const down = S.level > 0;
      if (u.t1.x !== (down ? 64 : 128) || u.rch[0].x !== (S.level > 1 ? T.reach : T.stormReach) || u.t1.y !== u.rch[0].x || u.st.x !== T.raisedSteps || u.st.y !== T.raisedStepsHorizon) behind ||= `frame ${i}, rung ${S.level}: far steps ${u.t1.x}, reach ${u.rch[0].x}, end ${u.t1.y}, steps ${u.st.x} ${u.st.y}`;
    }
    DY.DYN_IN.interval = 16.5;
    return { rungs: rungs.join(' > '), behind };
  };
  const down2up = walk(U, 2500);
  ok(down2up.behind === '' && down2up.rungs === '0 > 1 > 2 > 3 > 4 > 5 > 4 > 3 > 2 > 1 > 0', `under load the pass's own frames carry each rung on the frame it moves (${down2up.rungs})${down2up.behind ? `: ${down2up.behind}` : ''}`);
  {
    // The planted fault: the lanes written before the controller's step, as the reach was before the ladder.
    const FM = await withFault<Any>('src/sky/clouds/cloudMarch.ts', 'dynStep(DYN_STATE, giveWayActs(cut));\n    writeReachInto(u, F.stack, F.count);\n    writeWayInto(u);', 'writeReachInto(u, F.stack, F.count);\n    writeWayInto(u);\n    dynStep(DYN_STATE, giveWayActs(cut));');
    P.prepareReuse = FM.GpuCloudPass.prototype.prepareReuse;
    const late = walk(FM.CLOUD_U, 60);
    delete P.prepareReuse;
    ok(late.rungs.startsWith('0 > 1 > 2') && /rung 1: far steps 128/.test(late.behind), `(planted: written before the controller's step, a rung comes a frame late: ${late.behind})`);
  }
  DY.dynReset(DY.DYN_STATE);
  Object.assign(T, START);
  TU.setCloudsOn(false);
  pass.dispose();
  const m = src('src/sky/clouds/cloudMarch.ts');
  // (The give-way's step, then the reach and the steps its rungs move.)
  ok(/dynStep\(DYN_STATE, giveWayActs\(cut\)\);\n\s*writeReachInto\(u, F\.stack, F\.count\);\n\s*writeWayInto\(u\);\s*\/\/ Step 2's part A/.test(m) && (m.match(/writeWayInto\(/g) ?? []).length === 2 && !/CLOUD_FLIGHT|flightStep/.test(m.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '')), "the frame writes the reach and the way straight after the give-way's step, before anything else of the frame reads them, and nowhere else; no flight mode decides it");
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
  // (The history's last dial, `cutZoom`, stands before the most steps' two.)
  const order = ['cutZoom', 'raisedSteps', 'raisedStepsHorizon'].map(at);
  ok(order.every((v, i) => v > 0 && (i === 0 || v === order[i - 1] + 1)) && !keys.includes('tune.march.jump') && !keys.includes('tune.march.footWay') && !keys.includes('tune.march.flightWay') && !march.dials.some((d: Any) => d.kind === 'choice' && /way/i.test(String(d.key))), "on the march's shelf the most steps' two stand together where the jump's switch and the ways stood, in that order, the switch and the ways gone");
  const raised = march.dials[at('raisedSteps')];
  ok(raised.kind === 'number' && raised.min === 8 && raised.max === 256 && raised.step === 1 && raised.get() === 256 && march.dials[at('raisedStepsHorizon')].get() === 256, "the most steps are whole, 8 to 256, from 256 and 256");
  const set = { helper: 'clouds', groups, shipped: UI.readDials(groups) };
  raised.set(192);
  ok(T.raisedSteps === 192, "a slider sets the dial through the console's own setter");
  const line = UI.movedArgs(set);
  ok(line === '{ tune: { march: { raisedSteps: 192 } } }', `the copied line says what moved (${line})`);
  Object.assign(T, START);
  const said = TU.tuneMarch({ raisedSteps: 192 });
  ok(said.length === 0 && T.raisedSteps === 192, 'and the console reads that line back');
  // (A way on foot or in flight, in number or in words, is refused as no march dial, as the jump's switch is.)
  ok(TU.tuneMarch({ jump: 0 }).length === 1, "the jump's old switch is refused by name (no way of it is left)");
  ok(TU.tuneMarch({ footWay: 1 }).length === 1 && TU.tuneMarch({ footWay: 'the skip' }).length === 1 && TU.tuneMarch({ flightWay: 0 }).length === 1 && !('footWay' in T) && !('flightWay' in T), 'a way on foot or in flight is refused by name (the ways are out, the skip always on)');
  UI.resetDials(set);
  ok(T.raisedSteps === START.raisedSteps, 'Reset all puts the most steps back');
  Object.assign(T, START);
}

console.log(`\ncloudWay: ${checks} checks passed`);
