// The flight flip (4 December: his answer to the empty-air jump's numbers, "skip on when in flight, more steps on ground. Flip it when you
// fly or get out?", and his go: "on foot more steps, in flight the three-way choice starting at the skip"). Every check runs the game's own
// code; the comparison with the build before loads its modules out of git: c2016/2b (the 2016 version 2b, which the jump is carried back
// onto, 13 December).
//   1. the rule: `writeWayInto` writes the steps into both lanes that carry them and the jump's lane by the way flight mode takes, for
//      every way on foot and in flight; the map gathers the jump's bound exactly where a way could take the skip now (`jumpGathers`);
//   2. on foot, at the start (the skip, P2 on foot) with the map's slots not yet valid, every uniform the march's dials, reach and way
//      write is 2b's on its raised budget, to the bit; with them valid, 2b's but the jump's lane alone; at today's budget and the raised
//      budget, 2b's at that way, the slots valid or not;
//   3. in flight, at the start (the skip) with the map's slots valid, every uniform is 2b's on its raised budget (2b flies on the raised
//      budget) to the bit but the jump's lane alone; with the slots not yet valid, 2b's whole; at the raised budget and today's budget, 2b's;
//   4. the pass's own frame (the game's `GpuCloudPass` over a stand-in renderer, as the march's allocation suite drives it): a ship's
//      camera climbing into a band and coming back out, the jump's lane flips on the very frame flight mode does, the steps 2b's raised
//      budget throughout, and the frame draws the program with the jump only on those frames; the call stands straight after flight mode
//      is decided;
//   5. the dials: the two ways on the march's shelf beside the raised budget's two, where the jump's switch stood, three buttons each
//      (P2 on foot); the copied line read back by the console's own setter; the old switch refused.
// (Carried back onto 2b, 13 December, from 4240701's suite of the same name, which the lean round renamed `cloudWay.test.ts` with flight
// mode out. What 2b changed: 4240701's skip marched today's budget and its comparisons were with d448e4a and 76d15d8; on 2b the skip
// marches the raised budget, flight's own on 2b, so the picture is 2b's to the byte, and the one comparison is with 2b itself; the skip
// was refused on foot.)
// (Clouds step A, P2 on foot, 14 December, a throwaway version: the flight-only rule lifted. The skip is taken on foot and starts there,
// marching 2b's raised budget with its lane on where the slots are valid, and the map gathers on foot while it is asked. Each pin of the
// flight-only rule is widened to the foot's way, with its reason where it stands.)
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

const BASE = 'c2016/2b';
const OLD = extractOldSrc(BASE);
const NEW = join(REPO, 'src');
process.on('exit', () => {
  try {
    rmSync(dirname(OLD), { recursive: true, force: true });
  } catch {
    /* a temporary folder the system clears in its own time */
  }
});
register(pathToFileURL(join(REPO, 'tools', 'swg', 'tests', 'airLoader.mjs')).href, import.meta.url, { data: { roots: [OLD, NEW], packageBase: join(REPO, 'package.json') } });
const load = async (base: string, path: string): Promise<Any> => await import(pathToFileURL(join(base, path)).href);

const TU = await load(NEW, 'sky/clouds/cloudTune.ts');
const MA = await load(NEW, 'sky/clouds/cloudMarch.ts');
const J = await load(NEW, 'sky/clouds/cloudJump.ts');
const LY = await load(NEW, 'sky/clouds/cloudLayers.ts');
const SH = await load(NEW, 'sky/clouds/cloudShape.ts');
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
/** The names of the numbers that differ (a name in one list alone counts too). */
const differing = (a: [string, number][], b: [string, number][]): string[] => {
  const out: string[] = [];
  if (a.length !== b.length) out.push(`lengths ${a.length} and ${b.length}`);
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i][0] !== b[i][0] || !Object.is(a[i][1], b[i][1])) out.push(a[i][0]);
  return out;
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
  J.JUMP_STATE.valid = true;
  const warp0 = SH.CLOUD_LOOK.warp;
  let rows = 0;
  let bad = '';
  for (const flying of [false, true]) {
    // (P2 on foot: the foot's way 1, the skip, taken on foot as in flight: its raised budget, its lane on where the slots are valid.)
    for (let foot = 0; foot < 3; foot++) {
      for (let flight = 0; flight < 3; flight++) {
        for (const valid of [false, true]) {
          T.footWay = foot;
          T.flightWay = flight;
          J.JUMP_STATE.valid = valid;
          U.t0.x = -1;
          U.st.x = -1;
          U.st.y = -1;
          U.l12.x = -1;
          MA.writeWayInto(U, flying);
          const way = flying ? flight : foot;
          // (2b: the skip marches the raised budget in flight, as 2b flies. P2 on foot: on foot too, where it read as today's budget
          // while the dials refused it there, and its lane on foot as in flight.)
          const raised = way === 2 || way === 1;
          const wantUp = raised ? 240 : 64;
          const wantH = raised ? 250 : 128;
          const wantLane = way === 1 && valid ? 2 : 0.5;
          rows++;
          if (U.t0.x !== wantUp || U.st.x !== wantUp || U.st.y !== wantH || U.l12.x !== wantLane) bad ||= `flying ${flying}, foot ${foot}, flight ${flight}, valid ${valid}: ${U.t0.x} ${U.st.x} ${U.st.y} ${U.l12.x}`;
        }
      }
    }
  }
  ok(rows === 36 && bad === '', `the way flight mode takes writes the steps into both lanes and the jump's lane, in each of ${rows} cases (today's budget the tier's steps, the raised budget its own and so the skip, on foot and in flight, the lane on for the skip with its slots valid, on foot as in flight)${bad ? `: ${bad}` : ''}`);
  T.flightWay = 1;
  SH.CLOUD_LOOK.warp = J.JUMP_WARP_MOST + 1;
  MA.writeWayInto(U, true);
  ok(U.l12.x === 0.5, `the skip with the map read's warp past ${J.JUMP_WARP_MOST} m does not jump (the jump's own rule, kept)`);
  SH.CLOUD_LOOK.warp = warp0;
  // The map gathers where a way could take the skip now: on foot where the foot's way is the skip (P2 on foot, 4240701's line), and in
  // flight mode, by a ship flown or boarded.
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
  ok(gat === '', `the map gathers the jump's bound exactly where a way could take the skip now: the foot's, ship or none, and flight's, by a ship flown or boarded${gat ? `: not at ${gat}` : ''}`);
  const g = src('src/sky/clouds/cloudMapGpu.ts');
  ok(/const jump = jumpGathers\(\);[\s\S]{0,300}const full = jumpGatherBefore\(this\.gather, jump, fullAsked, CLOUD_MAP_PARTS\.far\);/.test(g) && /JUMP_STATE\.valid = jumpGatherAfter\(this\.gather, jump, full\);/.test(g), "the map's dispatch gathers by that rule, and the march jumps only once the slots hold the rings (`cloudJump.test.ts` runs the two)");
  ok(/export function jumpGathers\(\): boolean \{\s*const T = CLOUD_TUNE;\s*if \(T\.footWay > WAY_SKIP - 0\.5 && T\.footWay < WAY_SKIP \+ 0\.5\) return true;\s*return T\.flightWay > WAY_SKIP - 0\.5 && T\.flightWay < WAY_SKIP \+ 0\.5 && CLOUD_FLIGHT\.ship;\s*\}/.test(src('src/sky/clouds/cloudTune.ts')), "and the rule reads the foot's way, then flight's way and the ship (4240701's two lines)");
  Object.assign(T, START);
  J.JUMP_STATE.valid = false;
}

// ------------------------------------------------------------------------------------------------ 2 and 3. the uniforms against 2b
{
  const OT = await load(OLD, 'sky/clouds/cloudTune.ts');
  const OM = await load(OLD, 'sky/clouds/cloudMarch.ts');
  const OLY = await load(OLD, 'sky/clouds/cloudLayers.ts');
  const mine = stackOf(LY);
  const old = stackOf(OLY);
  ok(differN(Array.from(mine.stack), Array.from(old.stack)) === 0 && mine.count === old.count, `the two builds pack the same stack (${mine.count} layers), so their frames are written from one`);
  /** A build's march's uniforms as its frame writes them (its dials, its reach and its way). */
  const tree = (flying: boolean): [string, number][] => {
    MA.writeDials(U);
    MA.writeReachInto(U, mine.stack, mine.count);
    MA.writeWayInto(U, flying);
    return numbersOf(U);
  };
  const base = (way: number): [string, number][] => {
    OT.CLOUD_TUNE.footWay = way;
    OM.writeDials(OM.CLOUD_U);
    OM.writeReachInto(OM.CLOUD_U, old.stack, old.count);
    OM.writeWayInto(OM.CLOUD_U);
    OT.CLOUD_TUNE.footWay = 2;
    return numbersOf(OM.CLOUD_U);
  };
  // 2. On foot. (P2 on foot: the start is the skip, on 2b's raised budget, and its slots valid move the jump's lane alone, as in flight;
  // the raised budget and today's budget move nothing, the slots valid or not.)
  const footStart = tree(false);
  const b2 = base(2);
  const footNow = differing(footStart, b2);
  ok(T.footWay === 1 && J.JUMP_STATE.valid === false && T.raisedSteps === 256 && T.raisedStepsHorizon === 256 && footNow.length === 0, `on foot at the start (the skip, P2 on foot), the map's slots not yet valid, every uniform the march's dials, reach and way write is ${BASE}'s on its raised budget (256 and 256), to the bit by name (${footStart.length} numbers, the jump's lane 2b's 0.5)${footNow.length ? `: ${footNow.join(', ')}` : ''}`);
  J.JUMP_STATE.valid = true;
  const footSkip = differing(tree(false), b2);
  ok(footSkip.length === 1 && footSkip[0] === 'u.l12.x' && U.l12.x === 2, `on foot at the start with the map's slots valid, ${BASE}'s on its raised budget to the bit but the jump's lane, l12.x, 2 (${footSkip.join(', ')})`);
  T.footWay = 2;
  ok(differing(tree(false), b2).length === 0, `on foot at the raised budget, the slots valid, ${BASE}'s (no skip there)`);
  T.footWay = 0;
  ok(differing(tree(false), base(0)).length === 0, `on foot at today's budget every uniform is ${BASE}'s at today's budget to the bit`);
  T.footWay = START.footWay;
  // 3. In flight (the map's slots valid, as a ship boarded long before its camera stands in a band has them).
  const skipNow = differing(tree(true), b2);
  ok(T.flightWay === 1 && skipNow.length === 1 && skipNow[0] === 'u.l12.x' && U.l12.x === 2, `in flight at the start (the skip), the map's slots valid, every uniform is ${BASE}'s on its raised budget to the bit but the jump's lane, l12.x, 2 (${skipNow.join(', ')})`);
  J.JUMP_STATE.valid = false;
  ok(differing(tree(true), b2).length === 0, `in flight with the slots not yet valid, ${BASE}'s whole (no jump until the bound is whole)`);
  J.JUMP_STATE.valid = true;
  T.flightWay = 2;
  ok(differing(tree(true), b2).length === 0, `in flight at the raised budget, ${BASE}'s`);
  T.flightWay = 0;
  ok(differing(tree(true), base(0)).length === 0, `in flight at today's budget, ${BASE}'s at today's budget`);
  Object.assign(T, START);
  J.JUMP_STATE.valid = false;
}

// ------------------------------------------------------------------------------------------------ 4. the pass's own frame
{
  const { AIR } = await load(NEW, 'sky/air/airApi.ts');
  const { markSeeTarget } = await load(NEW, 'sky/air/airSee.ts');
  const { markMotionTarget } = await load(NEW, 'core/gpu/motion.ts');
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
      // (Row 24a's item 7: either program's calm twin, drawn while no storm layer stands, the jump's choice the same. After C3, 8 December:
      // node's device, at WebGPU's default textures, draws the light bake too once its grids are whole, so the bake's march with the jump
      // and without count as the same two programs. On 2b the programs without the jump keep 2b's names, the jump's are their twins.)
      program = [P.marchJump, P.calmJump, P.bakeJump, P.bakeCalmJump].some((g) => g && drawn.includes(g.mesh)) ? 'jump' : [P.marchG, P.calmG, P.bakeG, P.bakeCalmG].some((g) => g && drawn.includes(g.mesh)) ? '2b' : 'none';
    }
    return { flying: TU.CLOUD_FLIGHT.on, up: U.st.x, horizon: U.st.y, t0: U.t0.x, lane: U.l12.x, program };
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
  // (P2 on foot: at the start both ways are the skip, so flight mode flips nothing of the march; the flip itself is held below with the
  // foot's way at the raised budget, 2b's own on foot, and the start's take-off after it.)
  T.footWay = 2;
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
    // (2b: the raised budget in flight and out of it; the jump's lane and its program in flight mode alone.)
    const want = s.flying ? { up: T.raisedSteps, horizon: T.raisedStepsHorizon, lane: 2, program: 'jump' } : { up: T.raisedSteps, horizon: T.raisedStepsHorizon, lane: 0.5, program: '2b' };
    if (s.up !== want.up || s.t0 !== want.up || s.horizon !== want.horizon || s.lane !== want.lane || s.program !== want.program) wrong ||= `at ${y.toFixed(0)} m (flight ${s.flying}): steps ${s.up}/${s.horizon}, t0 ${s.t0}, lane ${s.lane}, program ${s.program}`;
  }
  ok(flips === 2 && flightFrames > 10 && footFrames > 10 && wrong === '', `through a take-off and a landing (${flightFrames} frames in flight mode, ${footFrames} out of it, flight mode entered and left once each) every frame marches by its own flight mode: 2b's program out of it, the program with the jump in it, the raised budget throughout, from the very frame flight mode changes${wrong ? `: ${wrong}` : ''}`);
  // The same climb with the ship gone: no flight mode, the raised budget throughout, nothing gathered.
  TU.CLOUD_FLIGHT.ship = false;
  let foot = '';
  for (const y of ys) {
    const s = step(y);
    if (s.flying || s.up !== T.raisedSteps || s.program !== '2b') foot ||= `at ${y.toFixed(0)} m`;
  }
  ok(foot === '' && TU.jumpGathers() === false, `with no ship the same climb stays out of flight mode at the raised budget, 2b's program, the map gathering nothing${foot ? `: ${foot}` : ''}`);
  // P2 on foot: at the start (both ways the skip) the same take-off and landing in a ship draws the program with the jump at the raised
  // budget on every frame, in flight mode and out of it; with no ship the climb stays out of flight mode and still jumps, the map
  // gathering for the foot's way.
  T.footWay = START.footWay;
  TU.CLOUD_FLIGHT.ship = true;
  for (let i = 0; i < 120; i++) step(lo - 600);
  let start = '';
  let startFlips = 0;
  let startLast: boolean | null = null;
  for (const y of [...ys, ...down]) {
    const s = step(y);
    if (startLast !== null && s.flying !== startLast) startFlips++;
    startLast = s.flying;
    if (s.up !== T.raisedSteps || s.t0 !== T.raisedSteps || s.horizon !== T.raisedStepsHorizon || s.lane !== 2 || s.program !== 'jump') start ||= `at ${y.toFixed(0)} m (flight ${s.flying}): steps ${s.up}/${s.horizon}, t0 ${s.t0}, lane ${s.lane}, program ${s.program}`;
  }
  ok(T.footWay === 1 && T.flightWay === 1 && startFlips === 2 && start === '', `at the start (the skip on foot and in flight) a take-off and a landing draw the program with the jump at the raised budget on every frame, flight mode entered and left once each${start ? `: ${start}` : ''}`);
  TU.CLOUD_FLIGHT.ship = false;
  let footStart = '';
  for (const y of ys) {
    const s = step(y);
    if (s.flying || s.up !== T.raisedSteps || s.lane !== 2 || s.program !== 'jump') footStart ||= `at ${y.toFixed(0)} m`;
  }
  ok(footStart === '' && TU.jumpGathers() === true, `at the start with no ship the climb stays out of flight mode, at the raised budget, with the jump, the map gathering for the foot's way${footStart ? `: ${footStart}` : ''}`);
  TU.setCloudsOn(false);
  J.JUMP_STATE.valid = false;
  pass.dispose();
  const m = src('src/sky/clouds/cloudMarch.ts');
  ok(/CLOUD_FLIGHT\.on = flying;\s*\/\/[^\n]*\n\s*writeWayInto\(u, flying\);\s*\/\/ Step 2's part A/.test(m) && (m.match(/writeWayInto\(/g) ?? []).length === 2, "the frame writes the way straight after flight mode is decided, before anything else of the frame reads it, and nowhere else");
  ok(!/l12\.x = /.test(m.slice(m.indexOf('export function writeDials('), m.indexOf('export function writeReach('))), "the march's dials never write the jump's lane (the way does)");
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
  // (P2 on foot: the foot's row three buttons too, 4240701's, starting at the skip.)
  ok(foot.kind === 'choice' && flight.kind === 'choice' && flight.choices.join('|') === "today's budget|the skip|the raised budget" && foot.choices.join('|') === "today's budget|the skip|the raised budget" && foot.get() === 'the skip' && flight.get() === 'the skip', "on foot and in flight a row of three buttons each, today's budget, the skip and the raised budget, both starting at the skip (P2 on foot)");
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
  ok(TU.tuneMarch({ flightWay: 1 }).length === 0 && T.flightWay === 1 && TU.tuneMarch({ flightWay: 'the jump' }).length === 1 && TU.tuneMarch({ flightWay: 3 }).length === 1 && T.flightWay === 1, 'a way takes its number too, and refuses a word or a number it does not know');
  // (P2 on foot: the skip taken on foot, in number and in words, where the jump carried back onto 2b refused it.)
  ok(TU.tuneMarch({ footWay: 2 }).length === 0 && T.footWay === 2 && TU.tuneMarch({ footWay: 1 }).length === 0 && T.footWay === 1 && TU.tuneMarch({ footWay: 0 }).length === 0 && T.footWay === 0 && TU.tuneMarch({ footWay: 'the skip' }).length === 0 && T.footWay === 1, "on foot the skip is taken, in number and in words, as are the other two (P2 on foot)");
  ok(TU.tuneMarch({ jump: 0 }).length === 1, "the jump's old switch is refused by name (no way of it is left)");
  UI.resetDials(set);
  ok(T.footWay === START.footWay && T.flightWay === START.flightWay && T.raisedSteps === START.raisedSteps, 'Reset all puts both ways and the raised budget back');
  Object.assign(T, START);
}

console.log(`\ncloudFlightFlip: ${checks} checks passed`);
