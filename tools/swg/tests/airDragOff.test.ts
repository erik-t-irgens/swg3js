// Movement wave 0, part 0b2: the air's drag ships off, and off it is nothing. Every body of every run below, every frame, is
// commit 1's (723eb4c, the jump mend, out of git: the harness, the movement, the grapple, the rope and the ledges, with the
// climbing's families of runs loaded on that copy, `loadOldMany`) to the bit by Object.is: its place, velocity, footing,
// health, the landing its step read and the lift its step wrote; and today's step left the move's level parts nought (+0)
// on every step. The runs: every family the climbing's suites hash (as `mendDigests.test.ts` runs them, at the shipped
// settings and at each round's own 'before'), and the grapple's and the air's own scenes at 20, 30, 60, 144 and 240 frames a
// second: a plain jump standing and running, falls of 16 m onto a slab and 300 m onto the ground, the hook's hang under a
// still anchor and under a hull flown at 100 m/s, the 20 m pendulum (its drag off and at the shipped), a swing let go and
// flown down, and a jump with the line in. Today's runs are made after the dial was turned on and off again (55, then 0),
// so a drag turned off leaves nothing behind. Since part 0c today's harness, hook and swim run with that part's exact eases
// put back (`inexactTexts`), which off a sixtieth of a second move the hook's swing and the lying crawl's turn.
//
// Run: node tools/swg/tests/airDragOff.test.ts
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { COURSE_TWO_IDS } from '../../../src/anim/climbCourse.ts';
import { climbFb2Before, climbPolesBefore, climbRopeLookBefore, climbTwoBefore, climbVaultsBefore, resetClimbTune } from '../../../src/anim/climbTune.ts';
import { resetMoveTune } from '../../../src/anim/moveTune.ts';
import { AIR_DRAG, AIR_DRAG_INV, resetAirDrag, tuneAirDrag } from '../../../src/player/airDrag.ts';
import * as todayJka from '../../../src/player/jkaMove.ts';
import { Vehicle, specFor, type DriveInput } from '../../../src/vehicles/vehicle.ts';
import * as todayHarness from './grappleBody.ts';
import * as todayCourse from './climbCourseBody.ts';
import * as todayFb2 from './climbFb2Body.ts';
import * as todayPoles from './climbPolesBody.ts';
import * as todayChain from './climbRopeChainBody.ts';
import * as todayVaults from './climbVaultsBody.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO, inexactTexts, loadOldMany, loadTexts } from './oldModules.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string) => console.log(`note ${what}`);

/** Commit 1 of part 0b (the jump mend), the code this part builds on. */
const BEFORE = '723eb4c';
/** Every file this part changed that these runs load (the player's own update is not the harness's; its lines are pinned in `grappleWiring.test.ts`). */
const CHANGED = ['tools/swg/tests/grappleBody.ts', 'src/player/jkaMove.ts', 'src/player/grapple.ts', 'src/player/grappleRope.ts', 'src/player/ledge.ts'];
/** The families, which import the harness, so their copies run on the copy they are loaded with. */
const FAMILIES = ['tools/swg/tests/climbCourseBody.ts', 'tools/swg/tests/climbFb2Body.ts', 'tools/swg/tests/climbPolesBody.ts', 'tools/swg/tests/climbRopeChainBody.ts', 'tools/swg/tests/climbVaultsBody.ts'];
const SCENE_RATES = [20, 30, 60, 144, 240];

interface Mods {
  harness: typeof todayHarness;
  jka: typeof todayJka;
  course: typeof todayCourse;
  fb2: typeof todayFb2;
  poles: typeof todayPoles;
  chain: typeof todayChain;
  vaults: typeof todayVaults;
}
const ENTRIES = ['tools/swg/tests/grappleBody.ts', ...FAMILIES];
// Movement wave 0, part 0c made the frame-rate eases exact (`src/core/exactEase.ts`): the hook's swing drag (a hull's too),
// its tows and the lying crawl's turn move off a sixtieth of a second. So today's runs here are made on today's harness, hook
// and swim with that part's eases put back (`inexactTexts`), the families loaded on that copy and every other file today's
// (the movement, the rope, the ledges, the drag): at a sixtieth it is today's to the bit, and `frameEase.test.ts` holds that
// the part changed nothing else.
const read = (f: string) => readFileSync(join(REPO, f), 'utf8').replace(/\r\n/g, '\n');
const [inH, inCourse, inFb2, inPoles, inChain, inVaults] = (await loadTexts(inexactTexts(new Map(FAMILIES.map((f) => [f, read(f)]))), ENTRIES)) as unknown as [Mods['harness'], Mods['course'], Mods['fb2'], Mods['poles'], Mods['chain'], Mods['vaults']];
const today: Mods = { harness: inH, jka: todayJka, course: inCourse, fb2: inFb2, poles: inPoles, chain: inChain, vaults: inVaults };
ok(today.harness.TestBody !== todayHarness.TestBody && [...inexactTexts().values()].every((t) => !/Math\.(expm1|log1p)\(/.test(t)), "today's harness, hook and swim are loaded with part 0c's eases put back (no exact form left in the three), the families on that copy");
const oldMods = await loadOldMany([...CHANGED, ...FAMILIES], [...ENTRIES, 'src/player/jkaMove.ts'], BEFORE);
const old: Mods | null = oldMods
  ? (() => {
      const [harness, course, fb2, poles, chain, vaults, jka] = oldMods as unknown as [Mods['harness'], Mods['course'], Mods['fb2'], Mods['poles'], Mods['chain'], Mods['vaults'], Mods['jka']];
      return { harness, jka, course, fb2, poles, chain, vaults };
    })()
  : null;
if (!old) {
  // No history (a checkout without it): nothing to hold today's to. Said, and the test stands down.
  note(`git cannot hand over ${BEFORE}'s modules here: the identity is not run`);
  console.log('airDragOff: 0 checks (no history)');
  process.exit(0);
}
ok(!('moveAddX' in new old.jka.JkaMovement()) && 'moveAddX' in new todayJka.JkaMovement() && old.harness.TestBody !== todayHarness.TestBody, `${BEFORE}'s harness and movement are loaded beside today's (the old movement has no level parts of the move)`);

// ---- the recorder: every frame of every body, by `TestBody.frame` in the set's own harness ---------------------------------
/** A frame's row: place, velocity, footing, health, the landing its step read (NaN for none) and the lift it wrote. */
const ROW = 10;
interface Trace {
  rows: number[][];
}
interface Watched {
  n: number;
  lift: number;
  landed: number;
  /** Steps that left a level part of the move other than +0 (today's only). */
  adds: number;
}
const watched = new Map<object, Watched>();
function watchSteps(jka: typeof todayJka): Watched {
  let w = watched.get(jka);
  if (w) return w;
  const c: Watched = { n: 0, lift: 0, landed: Number.NaN, adds: 0 };
  const proto = jka.JkaMovement.prototype as unknown as { step: (...a: unknown[]) => { landed: number } };
  const step = proto.step;
  proto.step = function (this: { moveLift: number; moveAddX?: number; moveAddZ?: number }, ...a: unknown[]) {
    c.n++;
    const ev = step.apply(this, a);
    c.lift = this.moveLift;
    c.landed = ev.landed < 0 ? Number.NaN : ev.landed;
    if ('moveAddX' in this && (!Object.is(this.moveAddX, 0) || !Object.is(this.moveAddZ, 0))) c.adds++;
    return ev;
  };
  watched.set(jka, c);
  return c;
}
type Body = InstanceType<typeof todayHarness.TestBody>;
async function traced(s: Mods, run: (s: Mods) => Promise<unknown>): Promise<Trace> {
  const w = watchSteps(s.jka);
  const proto = s.harness.TestBody.prototype as unknown as { frame: (dt: number) => void };
  const frame = proto.frame;
  const ids = new WeakMap<object, number>();
  const trace: Trace = { rows: [] };
  proto.frame = function (this: Body, dt: number) {
    w.lift = 0;
    w.landed = Number.NaN;
    frame.call(this, dt);
    let id = ids.get(this);
    if (id === undefined) {
      id = trace.rows.length;
      ids.set(this, id);
      trace.rows.push([]);
    }
    trace.rows[id].push(this.pos.x, this.pos.y, this.pos.z, this.vel.x, this.vel.y, this.vel.z, this.grounded ? 1 : 0, this.hp, w.landed, w.lift);
  };
  try {
    await run(s);
    return trace;
  } finally {
    proto.frame = frame;
  }
}
function partAt(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (!Object.is(a[i], b[i])) return Math.floor(i / ROW);
  return a.length === b.length ? -1 : n / ROW;
}
function alike(what: string, a: Trace, b: Trace, adds: number): void {
  let at = -1;
  for (let id = 0; id < Math.max(a.rows.length, b.rows.length) && at < 0; id++) if (partAt(a.rows[id] ?? [], b.rows[id] ?? []) >= 0) at = id;
  const frames = a.rows.reduce((n, r) => n + r.length / ROW, 0);
  const show = (t: Trace, k: number) => (t.rows[at] ?? []).slice(k * ROW, k * ROW + ROW).map((v) => +v.toFixed(6)).join(' ');
  const k = at >= 0 ? partAt(a.rows[at] ?? [], b.rows[at] ?? []) : -1;
  ok(a.rows.length === b.rows.length && at < 0 && adds === 0 && frames > 0, `${what}: ${a.rows.length} bodies, ${frames} frames, every number ${BEFORE}'s by Object.is, the move's level parts +0 on every step${at >= 0 ? `: body ${at} parts at frame ${k}: today ${show(a, k)} against ${show(b, k)}` : ''}${adds ? `; ${adds} steps left a level part` : ''}`);
}

// ---- the grapple's and the air's own scenes -------------------------------------------------------------------------------
type Harness = typeof todayHarness;
const tuneOf = (H: Harness) => H.GRAPPLE_TUNE as unknown as Record<string, number>;
async function jumps(H: Harness): Promise<void> {
  for (const fps of SCENE_RATES) {
    const physics = await H.makePhysics();
    H.ground(physics, 0);
    physics.stepOnce();
    const b = new H.TestBody(physics);
    b.jka.forceLevel = 0;
    b.place(0, 0.02, 0);
    physics.stepOnce();
    b.run(fps, 0.3);
    b.key('Space', true);
    b.run(fps, 0.5);
    b.key('Space', false);
    b.run(fps, 1);
    b.key('KeyW', true);
    b.run(fps, 0.8);
    b.key('Space', true);
    b.run(fps, 0.2);
    b.key('Space', false);
    b.run(fps, 1.2);
    b.key('KeyW', false);
    b.run(fps, 0.5);
    physics.world.free();
  }
}
async function falls(H: Harness): Promise<void> {
  for (const fps of SCENE_RATES) {
    for (const [h, slab] of [[16, true], [300, false]] as const) {
      const physics = await H.makePhysics();
      if (slab) H.box(physics, [-10, -0.2, -10], [10, 0, 10], true);
      else H.ground(physics, 0);
      physics.stepOnce();
      const b = new H.TestBody(physics);
      b.jka.forceLevel = 0;
      b.place(0, h, 0);
      b.grounded = false;
      physics.stepOnce();
      b.run(fps, Math.sqrt((2 * h) / 20.32) + 1);
      physics.world.free();
    }
  }
}
async function hangStill(H: Harness): Promise<void> {
  for (const fps of SCENE_RATES) {
    const physics = await H.makePhysics();
    const AY = 20;
    const L = 10;
    const top = H.box(physics, [-0.5, AY, -0.5], [0.5, AY + 1, 0.5], false);
    physics.stepOnce();
    const b = new H.TestBody(physics);
    b.jka.forceLevel = 0;
    b.place(0, AY - L - tuneOf(H).ropeY, 0);
    physics.stepOnce();
    b.hook(0, AY, 0, 0, -1, 0, top as never, L);
    b.run(fps, 3);
    physics.world.free();
  }
}
async function hangUnderShip(H: Harness): Promise<void> {
  for (const fps of SCENE_RATES) {
    const physics = await H.makePhysics();
    for (let ox = -128; ox < 128; ox += 64) for (let oz = -192; oz < 1536; oz += 64) H.heightChunk(physics, ox, oz, () => 0);
    const spec = specFor('ship', 'test-ship', 'ship box', { min: [-5, 0, -6], max: [5, 3, 6] }, {});
    const model = new H.THREE.Group();
    const m = new H.THREE.Mesh(new H.THREE.BoxGeometry(10, 3, 12));
    m.position.y = 1.5;
    model.add(m);
    const log = console.info;
    console.info = () => {};
    const v = new Vehicle(spec, model, physics, new H.THREE.Scene(), 0, 40, 0, 0);
    console.info = log;
    physics.stepOnce();
    v.launch(100);
    const drive: DriveInput = { throttle: 0, steer: 0, boost: false, hop: false, up: false, down: false, stickX: 0, stickY: 0, cruise: 100 };
    const dt = 1 / fps;
    const at = () => 0;
    v.update(dt, physics, drive, at);
    physics.step(dt);
    const b = new H.TestBody(physics);
    b.vehicles = [v];
    b.groundAt = at;
    b.beforeStep = (d) => v.update(d, physics, drive, at);
    const L = 12;
    const t0 = v.body.translation();
    const lv = v.body.linvel();
    b.place(t0.x, t0.y - L - tuneOf(H).ropeY, t0.z);
    b.vel.set(lv.x, lv.y, lv.z);
    b.grounded = false;
    b.grapple.attachHull(b, v, t0.x, t0.y, t0.z, 0, -1, 0, null, L);
    for (let i = 0; i < 4 * fps && b.grapple.attached; i++) b.frame(dt);
    physics.world.free();
  }
}
async function pendulum(H: Harness, swingDrag: number | null, seconds: number, letGo: boolean): Promise<void> {
  const T = tuneOf(H);
  const was = T.swingDrag;
  for (const fps of SCENE_RATES) {
    const physics = await H.makePhysics();
    H.ground(physics, 0);
    const L = 20;
    const AY = 60;
    const top = H.box(physics, [-0.5, AY, -0.5], [0.5, AY + 1, 0.5], false);
    physics.stepOnce();
    const b = new H.TestBody(physics);
    b.jka.forceLevel = 0;
    if (swingDrag !== null) T.swingDrag = swingDrag;
    const th = (60 * Math.PI) / 180;
    b.place(L * Math.sin(th), AY - 0.05 - L * Math.cos(th) - T.ropeY, 0);
    physics.stepOnce();
    b.hook(0, AY, 0, 0, -1, 0, top as never, L);
    const dt = 1 / fps;
    if (letGo) {
      for (let i = 0; i < 4 * fps && !(b.pos.x < 0); i++) b.frame(dt);
      b.grapple.letGo('fire');
      for (let i = 0; i < 6 * fps && !b.grounded; i++) b.frame(dt);
      b.run(fps, 0.5);
    } else b.run(fps, seconds);
    T.swingDrag = was;
    physics.world.free();
  }
}
async function jumpRise(H: Harness, hooked: boolean): Promise<void> {
  const T = tuneOf(H);
  for (const fps of SCENE_RATES) {
    const physics = await H.makePhysics();
    H.ground(physics, 0);
    H.box(physics, [-25, 0, -20], [-20, 30, 20], true);
    physics.stepOnce();
    const b = new H.TestBody(physics);
    const dt = 1 / fps;
    b.forward.set(-1, 0, 0);
    b.right.set(0, 0, -1);
    b.place(0, 0.02, 0);
    physics.stepOnce();
    b.run(fps, 0.3);
    if (hooked) {
      b.fireAt = { x: -20, y: b.pos.y + T.ropeY, z: 0 };
      b.key('Mouse3', true);
      b.frame(dt);
      b.key('Mouse3', false);
      for (let i = 0; i < fps && !b.grapple.attached; i++) b.frame(dt);
    } else for (let i = 0; i < fps; i++) b.frame(dt);
    b.jka.forceLevel = 0;
    b.key('Space', true);
    for (let i = 0; i < 4 * fps; i++) {
      b.frame(dt);
      if (i + 1 >= 0.5 * fps) b.key('Space', false);
      if (i > 5 && b.grounded) break;
    }
    b.key('Space', false);
    physics.world.free();
  }
}

const sha = () => createHash('sha256');
const runs: { what: string; set: () => void; run: (s: Mods) => Promise<unknown> }[] = [
  { what: 'a plain jump standing and running, at 20 to 240 fps', set: () => {}, run: (s) => jumps(s.harness) },
  { what: 'a fall of 16 m onto a slab and of 300 m onto the ground, at 20 to 240 fps', set: () => {}, run: (s) => falls(s.harness) },
  { what: 'the hang under a still anchor, at 20 to 240 fps', set: () => {}, run: (s) => hangStill(s.harness) },
  { what: 'the hang under a hull flown at 100 m/s, at 20 to 240 fps', set: () => {}, run: (s) => hangUnderShip(s.harness) },
  { what: "the 20 m pendulum from 60 degrees, its drag off, 20 s, at 20 to 240 fps", set: () => {}, run: (s) => pendulum(s.harness, 0, 20, false) },
  { what: "the 20 m pendulum at the hook's shipped swing drag, 6 s, at 20 to 240 fps", set: () => {}, run: (s) => pendulum(s.harness, null, 6, false) },
  { what: 'a swing let go at its bottom and flown to the ground, at 20 to 240 fps', set: () => {}, run: (s) => pendulum(s.harness, null, 0, true) },
  { what: 'a jump with the line in, and the same jump without it, at 20 to 240 fps', set: () => {}, run: async (s) => { await jumpRise(s.harness, true); await jumpRise(s.harness, false); } },
  { what: 'the course, every piece, at the shipped settings', set: () => {}, run: (s) => s.course.runCourse() },
  { what: "the course's phase 1 rows under Climbing II's 'before'", set: () => climbTwoBefore(), run: (s) => s.course.runCourse(COURSE_TWO_IDS) },
  ...(['shipped', 'before'] as const).flatMap((at) => [
    {
      what: `the bars, ${at === 'shipped' ? 'at the shipped settings' : "under the feedback round's second 'before'"}`,
      set: () => { if (at === 'before') climbFb2Before(); },
      run: async (s: Mods) => { const h = sha(); for (const fps of todayCourse.RATES) await s.fb2.barSession(fps, h); },
    },
    {
      what: `the ledges' four scenes, ${at === 'shipped' ? 'at the shipped settings' : "under the feedback round's second 'before'"}`,
      set: () => { if (at === 'before') climbFb2Before(); },
      run: async (s: Mods) => { const h = sha(); for (const scene of ['freeCue', 'freeLadder', 'bracedLadder', 'freeBehind'] as const) for (const fps of todayCourse.RATES) await s.fb2.ledgeSession(scene, fps, h); },
    },
    {
      what: `the poles' four scenes, ${at === 'shipped' ? 'at the shipped settings' : "under the poles' 'before'"}`,
      set: () => { if (at === 'before') climbPolesBefore(); },
      run: async (s: Mods) => { const h = sha(); for (const scene of ['climb', 'jump', 'top', 'floor'] as const) for (const fps of todayCourse.RATES) await s.poles.poleSession(scene, fps, h); },
    },
    {
      what: `the rope chains' three scenes, ${at === 'shipped' ? 'at the shipped settings' : "under the rope look's 'before'"}`,
      set: () => { if (at === 'before') climbRopeLookBefore(); },
      run: async (s: Mods) => { for (const scene of ['free', 'lying', 'held'] as const) for (const fps of todayCourse.RATES) await s.chain.chainSession(scene, fps, () => {}); },
    },
    {
      what: `the vaults, ${at === 'shipped' ? 'at the shipped settings' : "under the vaults' 'before'"}`,
      set: () => { if (at === 'before') climbVaultsBefore(); },
      run: (s: Mods) => s.vaults.vaultCourse(),
    },
  ]),
];

const w = watchSteps(todayJka);
for (const r of runs) {
  const t0 = performance.now();
  const at = (s: Mods) => {
    resetMoveTune();
    resetClimbTune();
    r.set();
    return traced(s, r.run);
  };
  // The dial turned on and off again before today's run: off is off, whatever it was before.
  tuneAirDrag({ terminal: 55 });
  tuneAirDrag({ terminal: 0 });
  assert.ok(AIR_DRAG.terminal === 0 && AIR_DRAG_INV[0] === 0);
  const adds0 = w.adds;
  const now = await at(today);
  const adds = w.adds - adds0;
  const then = await at(old);
  alike(r.what, now, then, adds);
  note(`${r.what}: ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}
// The control: with the dial on, the same comparison finds the drag (so it is a comparison that can fail), on the first
// frame in the air of each jump and each fall.
{
  resetMoveTune();
  resetClimbTune();
  tuneAirDrag({ terminal: 55 });
  const now = await traced(today, (s) => jumps(s.harness).then(() => falls(s.harness)));
  resetAirDrag();
  const then = await traced(old, (s) => jumps(s.harness).then(() => falls(s.harness)));
  const parts: number[] = [];
  let firstAir = true;
  for (let id = 0; id < now.rows.length; id++) {
    const k = partAt(now.rows[id], then.rows[id]);
    parts.push(k);
    // (Its first frame apart is one its step lifted: the row's lift, nonzero only in the air.)
    if (k < 0 || now.rows[id][k * ROW + 9] === 0) firstAir = false;
  }
  ok(parts.every((k) => k >= 0) && firstAir, `the control: with the dial at 55 m/s every one of the ${now.rows.length} jumping and falling bodies parts from ${BEFORE}'s, each first on a frame in the air (frames ${parts.join(', ')})`);
}
resetAirDrag();
resetMoveTune();
resetClimbTune();

console.log(`airDragOff: ${checks} checks passed`);
