// Movement wave 0, part 0b1, item 3: the rope first. The jump mend moves the body at the frame's average speed: the step's
// velocity, which is the frame's end speed, and on top of it a lift of half the gravity the step took, over the frame
// (`JkaMovement.moveLift`). That is a free flight's move. On a rope that holds the body it is wrong twice over:
//  - the rope's constraint caps the outward speed of the velocity; a hang moved by the velocity and the lift would rise by
//    the lift every frame and sit that far inside the rope's length, half gravity times the frame squared, 2.5 cm at 20
//    frames a second and 2.8 mm at 60: a hang whose height hangs on the rate;
//  - shown the lift too (the constraint holding the whole move), the hang comes right, but the swing does not: the lift's
//    share of gravity is taken where the frame began, the velocity's whole step too, and the swing's step is no longer the
//    one that keeps its energy (x' = x + dt (v + v')/2 with v' = v + a(x) dt grows a pendulum's phase area by 1 + ω²dt²/2 a
//    frame): a 20 m pendulum from 60 degrees gained 6 % of its energy in 20 s at 144 fps, 15 % at 60, 32 % at 30, 51 % at 20.
// So a body the rope holds up (`RopeConstraint.held`, and the hull's own constraint in `beforeMoveOnHull`: a catch with the
// hand under the pivot) moves by its velocity alone, the swing's own step as it always was. Anywhere else the move keeps
// its lift, less the share of it out along the rope past what the rope allows (taken off in the constraint's correction):
// a frame the rope leaves slack is a free flight, and a jump beside the wall a taut line is in, the hand at or over the
// pivot, is the plain jump (a first rule, the lift dropped wherever the rope was taut, held that jump to the code before
// and its rate: 0.743, 0.778 and 0.831 m at 30, 60 and 144 fps against the plain 0.802, 0.804 and 0.843, `grapple.test.ts`).
//
// Here, through the harness on the real Rapier at 20, 30, 60 and 144 frames a second:
//  - a body hung still under the pivot, read every frame for its slack (the free length less the hand's distance to the
//    pivot) and the constraint's catch (`caught`, the outward speed it took that frame): the code before (59f8acc, out of
//    git), today's, and the cause (today's with the lines that drop the lift on a held move taken out);
//  - the same under a ship flown at 100 m/s, whose constraint is the hook's own on a hull;
//  - the 20 m pendulum, today's against the code before frame for frame, and the alternative (the constraint shown the
//    lift, the lift kept) for its energy;
//  - a jump made with the line in (`grapple.test.ts`'s stand scene, hooked at the hand's height), against the plain jump
//    and against the first rule (the lift dropped wherever the rope was taut); and, the hand there over the pivot where the
//    rope's cut writes the correction, today's harness with the mend taken out (`unmendedTexts`) against the code before.
//
// Run: node tools/swg/tests/ropeHang.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as today from './grappleBody.ts';
import { loadInexact, loadOldMany, loadTexts, loadUnmended } from './oldModules.ts';
import { Vehicle, specFor, type DriveInput } from '../../../src/vehicles/vehicle.ts';
import { JKA, UNIT } from '../../../src/player/jkaMove.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (s: string) => console.log(`note ${s}`);
const mm = (m: number) => (m * 1000).toFixed(3);

const BEFORE = '59f8acc';
const G = JKA.gravity * UNIT;
const RATES = [20, 30, 60, 144];
type Harness = typeof today;
const HARNESS = 'tools/swg/tests/grappleBody.ts';

// The code before, the four files the mend touches beside the harness.
const olds = await loadOldMany([HARNESS, 'src/player/jkaMove.ts', 'src/player/grapple.ts', 'src/player/grappleRope.ts'], [HARNESS], BEFORE);
const before = olds ? (olds[0] as unknown as Harness) : null;
if (!before) note(`git cannot hand over the code at ${BEFORE}: its runs are skipped`);

// Mutations of today's code (each line must be found exactly once, or the mutation is of nothing and the test says so).
const read = (rel: string) => readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
function swap(text: string, line: string, put: string, what: string): string {
  const n = text.split(line).length - 1;
  if (n !== 1) throw new Error(`the ${what} line is found ${n} times, not once: the mutation is of nothing`);
  return text.replace(line, put);
}
const grappleToday = read('src/player/grapple.ts');
const ropeToday = read('src/player/grappleRope.ts');
// (Since part 0b2 the held move drops the move's whole offset in one call, its lift and the air's drag's level parts: with
// the drag off, as these runs are, the level parts are nought and the call is the lift's drop.)
const DROP = '    if (this.con.held) b.jka.clearOffset();\n';
const DROP_HULL = '    if (con.held) b.jka.clearOffset();\n';
const grappleKeeps = swap(swap(grappleToday, DROP, '', "held move's drop"), DROP_HULL, '', "hull's held move's drop");
// The cause: the lift kept on a move the rope holds, the constraint shown the velocity alone.
const blind = (await loadTexts(new Map([[HARNESS, read(HARNESS)], ['src/player/grapple.ts', grappleKeeps]]), [HARNESS]))[0] as unknown as Harness;
// The alternative: the lift kept, and the constraint shown it (the velocity's outward speed with the lift over the frame).
const VR = '    const vr = pv ? (vel.x - pv.x) * rx + (vel.y - pv.y) * ry + (vel.z - pv.z) * rz : vel.x * rx + vel.y * ry + vel.z * rz;\n';
const ropeSees = swap(ropeToday, VR, VR.replace('const vr', 'let vr') + '    if (this.lift !== 0) vr += (this.lift / dt) * ry;\n', "constraint's outward speed");
const sees = (await loadTexts(new Map([[HARNESS, read(HARNESS)], ['src/player/grapple.ts', grappleKeeps], ['src/player/grappleRope.ts', ropeSees]]), [HARNESS]))[0] as unknown as Harness;
// The first rule: the lift dropped wherever the rope came out taut.
const HELD = '    this.held = this.caught > 0 && ry < 0;\n';
const ropeTaut = swap(ropeToday, HELD, '    this.held = this.taut;\n', "constraint's held");
const taut = (await loadTexts(new Map([[HARNESS, read(HARNESS)], ['src/player/grapple.ts', grappleToday], ['src/player/grappleRope.ts', ropeTaut]]), [HARNESS]))[0] as unknown as Harness;
// Today's harness with the mend taken out (the lift read as nought after the step), for the identity with the code before.
const [unmended] = await loadUnmended<Harness>();
// Today's with movement wave 0 part 0c's exact eases put back (`inexactTexts`), the mend in: what the comparisons with the
// code before hold today's to frame for frame, since the hook's swing drag on a hull is exact off a sixtieth of a second.
const [inexactH] = await loadInexact<Harness>();

interface Hang {
  /** Every frame's slack, metres (positive: inside the length), and its catch, metres a second. */
  slack: number[];
  caught: number[];
  attached: boolean;
  /** The velocity's up part at the end, metres a second. */
  vy: number;
}
/** The last second of a list. */
const lastSecond = (xs: number[], fps: number) => xs.slice(xs.length - fps);
const range = (xs: number[]) => ({ lo: Math.min(...xs), hi: Math.max(...xs), mean: xs.reduce((s, x) => s + x, 0) / xs.length });
const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

/** A body hung still 10 m under an anchor on a box's underside, for three seconds. */
async function hangStill(H: Harness, fps: number): Promise<Hang> {
  const physics = await H.makePhysics();
  const AY = 20;
  const L = 10;
  const top = H.box(physics, [-0.5, AY, -0.5], [0.5, AY + 1, 0.5], false);
  physics.stepOnce();
  const b = new H.TestBody(physics);
  b.jka.forceLevel = 0;
  const T = H.GRAPPLE_TUNE;
  // The anchor stands off the face it struck by `anchorOff`; where it is is asked of the hook once fastened, and the body
  // put exactly the free length under it before the first frame.
  b.place(0, AY - L - T.ropeY, 0);
  physics.stepOnce();
  b.hook(0, AY, 0, 0, -1, 0, top as never, L);
  const piv = new H.THREE.Vector3();
  b.pivot(piv);
  b.place(piv.x, piv.y - b.grapple.rope.free() - T.ropeY, piv.z);
  b.hook(0, AY, 0, 0, -1, 0, top as never, L);
  const dt = 1 / fps;
  const slack: number[] = [];
  const caught: number[] = [];
  for (let i = 0; i < 3 * fps; i++) {
    b.frame(dt);
    b.pivot(piv);
    const dx = b.pos.x - piv.x;
    const dy = b.pos.y + T.ropeY - piv.y;
    const dz = b.pos.z - piv.z;
    slack.push(b.grapple.rope.free() - Math.sqrt(dx * dx + dy * dy + dz * dz));
    caught.push(b.grapple.con.caught);
  }
  const out = { slack, caught, attached: b.grapple.attached, vy: b.vel.y };
  physics.world.free();
  return out;
}

// ---- the hang under a still anchor -------------------------------------------------------------------------------------
{
  const todays: { fps: number; hi: number; lo: number; per: number }[] = [];
  for (const fps of RATES) {
    const dt = 1 / fps;
    const half = 0.5 * G * dt * dt;
    const n = await hangStill(today, fps);
    const s = range(lastSecond(n.slack, fps));
    const c = range(lastSecond(n.caught, fps));
    const per = c.mean / dt;
    todays.push({ fps, hi: s.hi, lo: s.lo, per });
    ok(n.attached && Math.abs(s.lo) < 1e-4 && Math.abs(s.hi) < 1e-4, `${fps} fps, today: the hang sits at its length, its slack over the last second ${mm(s.lo)} to ${mm(s.hi)} mm`);
    ok(Math.abs(per / G - 1) < 2e-3, `${fps} fps, today: the catch is ${c.mean.toFixed(5)} m/s a frame, ${per.toFixed(3)} m/s² (gravity ${G.toFixed(3)}), the stored velocity's up part ${n.vy.toFixed(4)} m/s`);
    const w = await hangStill(blind, fps);
    const ws = range(lastSecond(w.slack, fps));
    const wc = range(lastSecond(w.caught, fps));
    ok(w.attached && Math.abs(ws.mean / half - 1) < 0.05, `${fps} fps, the cause: with the lift kept on a move the rope holds, the hang sits ${mm(ws.mean)} mm inside its length, half the frame's gravity over the frame (${mm(half)} mm), and the catch is ${(wc.mean / dt).toFixed(3)} m/s² (half gravity): a hang by the frame rate`);
    if (before) {
      const o = await hangStill(before, fps);
      ok(o.attached && same(o.slack, n.slack) && same(o.caught, n.caught), `${fps} fps, before (${BEFORE}): every frame's slack and catch is today's by Object.is (${n.slack.length} frames): a still hang is the code's before`);
    }
  }
  const his = todays.map((t) => t.hi);
  const los = todays.map((t) => t.lo);
  ok(Math.max(...his) - Math.min(...los) < 2e-4, `the hang is the same at every rate: its slack within ${mm(Math.max(...his) - Math.min(...los))} mm over ${RATES.join(', ')} fps`);
}

// ---- the hang under a flown hull (the hook's own constraint on a hull) ------------------------------------------------
const SHIP = { w: 10, h: 3, l: 12 };
async function hangUnderShip(H: Harness, fps: number): Promise<{ slack: number[]; lifted: boolean[]; attached: boolean; why: string }> {
  const physics = await H.makePhysics();
  for (let ox = -128; ox < 128; ox += 64) for (let oz = -192; oz < 1536; oz += 64) H.heightChunk(physics, ox, oz, () => 0);
  const spec = specFor('ship', 'test-ship', 'ship box', { min: [-SHIP.w / 2, 0, -SHIP.l / 2], max: [SHIP.w / 2, SHIP.h, SHIP.l / 2] }, {});
  const model = new H.THREE.Group();
  const m = new H.THREE.Mesh(new H.THREE.BoxGeometry(SHIP.w, SHIP.h, SHIP.l));
  m.position.y = SHIP.h / 2;
  model.add(m);
  const log = console.info;
  console.info = () => {};
  const v = new Vehicle(spec, model, physics, new H.THREE.Scene(), 0, 40, 0, 0);
  console.info = log;
  physics.stepOnce();
  const speed = 100;
  v.launch(speed);
  const drive: DriveInput = { throttle: 0, steer: 0, boost: false, hop: false, up: false, down: false, stickX: 0, stickY: 0, cruise: speed };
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
  b.place(t0.x, t0.y - L - H.GRAPPLE_TUNE.ropeY, t0.z);
  b.vel.set(lv.x, lv.y, lv.z);
  b.grounded = false;
  const g = b.grapple;
  g.attachHull(b, v, t0.x, t0.y, t0.z, 0, -1, 0, null, L);
  // The hull's pose at the frame's time (its body led by what is left in the engine's accumulator), and the anchor on it.
  const Q = new H.THREE.Quaternion();
  const P = new H.THREE.Vector3();
  const piv = new H.THREE.Vector3();
  const slack: number[] = [];
  // Whether each frame's move took the lift: the rope left it slack (none before the mend, which had no lift).
  const lifted: boolean[] = [];
  for (let i = 0; i < 4 * fps && g.attached; i++) {
    b.frame(dt);
    lifted.push(((b.jka as unknown as { moveLift?: number }).moveLift ?? 0) !== 0);
    const acc = physics.behind;
    const t = v.body.translation();
    const r = v.body.rotation();
    const l = v.body.linvel();
    P.set(t.x + l.x * acc, t.y + l.y * acc, t.z + l.z * acc);
    Q.set(r.x, r.y, r.z, r.w);
    piv.set(g.rope.pts[0], g.rope.pts[1], g.rope.pts[2]).applyQuaternion(Q).add(P);
    const dx = b.pos.x - piv.x;
    const dy = b.pos.y + H.GRAPPLE_TUNE.ropeY - piv.y;
    const dz = b.pos.z - piv.z;
    slack.push(g.rope.length - g.rope.spent - Math.sqrt(dx * dx + dy * dy + dz * dz));
  }
  const out = { slack, lifted, attached: g.attached, why: g.lastLetGo };
  physics.world.free();
  return out;
}
{
  const rows: string[] = [];
  for (const fps of RATES) {
    const dt = 1 / fps;
    const half = 0.5 * G * dt * dt;
    const n = await hangUnderShip(today, fps);
    const s = range(lastSecond(n.slack, fps));
    const w = await hangUnderShip(blind, fps);
    const ws = range(lastSecond(w.slack, fps));
    let line = `${fps}: today ${mm(s.lo)} to ${mm(s.hi)} mm; the lift kept ${mm(ws.mean)} mm (half the frame's gravity ${mm(half)})`;
    ok(n.attached && Math.abs(s.mean) < 2e-3, `${fps} fps, under a ship flown at 100 m/s: the hang sits ${mm(s.mean)} mm from its length at the hull's true place (${mm(s.lo)} to ${mm(s.hi)} over the last second)`);
    // (Where the lift is under a millimetre, at 144, the flown hull's own wander is of its size: said, not held.)
    if (fps <= 60) ok(w.attached && ws.mean - s.mean > 0.5 * half, `${fps} fps, the cause on a hull: with the lift kept on a move the rope holds, the hang sits ${mm(ws.mean - s.mean)} mm further inside its length (the lift, ${mm(half)} mm)`);
    else note(`${fps} fps, the cause on a hull: with the lift kept on a move the rope holds, the hang sits ${mm(ws.mean - s.mean)} mm further inside its length (the lift, ${mm(half)} mm)`);
    const lifts = n.lifted.filter((x) => x).length;
    line += `; ${lifts} of ${n.lifted.length} frames left slack and lifted`;
    if (before) {
      const o = await hangUnderShip(before, fps);
      const os = range(lastSecond(o.slack, fps));
      line += `; before ${mm(os.mean)} mm`;
      // The hull's own wander leaves the rope a hair slack on some frames, each of them a free flight with its lift: the
      // first frame that differs from the code's before is one of those, and the hang stands where it did. Held on today's
      // with part 0c's exact eases put back (the swing drag on a hull is exact off a sixtieth), which at 60 is today's.
      const x = await hangUnderShip(inexactH, fps);
      let first = -1;
      for (let i = 0; i < Math.min(o.slack.length, x.slack.length) && first < 0; i++) if (!Object.is(o.slack[i], x.slack[i])) first = i;
      ok(o.attached && (first < 0 ? o.slack.length === x.slack.length : x.lifted.slice(0, first + 1).some((y) => y)) && Math.abs(s.mean - os.mean) < 1e-3, `${fps} fps: and today's hang under the hull (part 0c's eases put back) is the code's before, frame for frame by Object.is ${first < 0 ? 'to the end' : `until frame ${first}, on or after a frame the rope left slack and the move lifted`}, today's last second's mean ${mm(s.mean)} against ${mm(os.mean)} mm`);
      if (fps === 60) ok(same(x.slack, n.slack), `${fps} fps: (and with them put back the hang is today's by Object.is, every frame)`);
    }
    rows.push(line);
  }
  note(`the hang under a flown hull, its slack by rate: ${rows.join('; ')}`);
}

// ---- the swing: grapple.test's 20 m pendulum from 60 degrees, 20 s, its drag off --------------------------------------
async function pendulum(H: Harness, fps: number): Promise<{ kept: number; trace: number[] }> {
  const T = H.GRAPPLE_TUNE as unknown as Record<string, number>;
  const was = T.swingDrag;
  const physics = await H.makePhysics();
  const L = 20;
  const AY = 60;
  const top = H.box(physics, [-0.5, AY, -0.5], [0.5, AY + 1, 0.5], false);
  physics.stepOnce();
  const b = new H.TestBody(physics);
  T.swingDrag = 0;
  const th = (60 * Math.PI) / 180;
  const ay = AY - 0.05;
  b.place(L * Math.sin(th), ay - L * Math.cos(th) - T.ropeY, 0);
  physics.stepOnce();
  b.hook(0, AY, 0, 0, -1, 0, top as never, L);
  const energy = () => 0.5 * b.vel.lengthSq() + G * (b.pos.y + T.ropeY);
  const e0 = energy();
  const trace: number[] = [];
  b.run(fps, 20, () => trace.push(b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z));
  const kept = (100 * (energy() - G * (ay - L))) / (e0 - G * (ay - L));
  T.swingDrag = was;
  physics.world.free();
  return { kept, trace };
}
{
  const rows: string[] = [];
  for (const fps of RATES) {
    const n = await pendulum(today, fps);
    const a = await pendulum(sees, fps);
    ok(n.kept > 99.5 && n.kept < 100.5, `${fps} fps: today's pendulum keeps ${n.kept.toFixed(2)} % of its energy over 20 s`);
    ok(a.kept > 101, `${fps} fps: the constraint shown the lift and the lift kept, the pendulum gains: ${a.kept.toFixed(2)} % (the swing's step no longer the one that keeps its energy)`);
    if (before) {
      const o = await pendulum(before, fps);
      ok(same(o.trace, n.trace), `${fps} fps: every frame's place and velocity of today's pendulum is the code's before by Object.is (${n.trace.length / 6} frames): a swing the rope holds moves as it did`);
    }
    rows.push(`${fps}: today ${n.kept.toFixed(2)} %, the constraint shown the lift ${a.kept.toFixed(2)} %`);
  }
  note(`the pendulum's energy kept over 20 s: ${rows.join('; ')}`);
}

// ---- a jump with the line in: grapple.test's own scene, the hook fired from the ground at a wall 20 m off ---------------
/**
 * The rise of a jump with Space held half a second, plain or with the line in taut to the wall (the hand at the anchor), and
 * every frame of it from the press: place, velocity and the rope's correction.
 */
async function jumpRise(H: Harness, fps: number, hooked: boolean): Promise<{ rise: number; attached: boolean; trace: number[] }> {
  const T = H.GRAPPLE_TUNE as unknown as Record<string, number>;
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
  const y0 = b.pos.y;
  let high = y0;
  const trace: number[] = [];
  const c = b.grapple.corr;
  b.key('Space', true);
  for (let i = 0; i < 4 * fps; i++) {
    b.frame(dt);
    trace.push(b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z, c.x, c.y, c.z);
    if (i + 1 >= 0.5 * fps) b.key('Space', false);
    high = Math.max(high, b.pos.y);
    if (i > 5 && b.grounded) break;
  }
  b.key('Space', false);
  const out = { rise: high - y0, attached: b.grapple.attached, trace };
  physics.world.free();
  return out;
}
{
  const rows: string[] = [];
  for (const fps of RATES) {
    const plain = await jumpRise(today, fps, false);
    const roped = await jumpRise(today, fps, true);
    const first = await jumpRise(taut, fps, true);
    ok(roped.attached && Math.abs(roped.rise - plain.rise) <= 0.01, `${fps} fps: a jump with the line in rises ${(roped.rise * 100).toFixed(2)} cm against the plain ${(plain.rise * 100).toFixed(2)} cm (within 1 cm), still attached`);
    rows.push(`${fps}: plain ${(plain.rise * 100).toFixed(2)}, the line in ${(roped.rise * 100).toFixed(2)}, the lift dropped wherever taut ${(first.rise * 100).toFixed(2)} cm`);
    if (fps <= 60) ok(plain.rise - first.rise > 0.01, `${fps} fps, the first rule: with the lift dropped wherever the rope is taut the jump with the line in falls ${((plain.rise - first.rise) * 100).toFixed(2)} cm short of the plain, the rate's fault back`);
    // The hand over the pivot is where the rope's cut takes a share of the lift off the correction: today's harness with the
    // mend taken out (`unmendedTexts`, the lift read as nought after the step) must be the code's before there too, every
    // frame of the hooked jump by Object.is, its correction included (the day ones and `mendDigests` lean on it).
    if (before) {
      const un = await jumpRise(unmended, fps, true);
      const was = await jumpRise(before, fps, true);
      let at = -1;
      for (let i = 0; i < Math.min(un.trace.length, was.trace.length) && at < 0; i++) if (!Object.is(un.trace[i], was.trace[i])) at = Math.floor(i / 9);
      ok(un.trace.length === was.trace.length && at < 0, `${fps} fps: with the mend taken out, the jump with the line in is the code's before (${BEFORE}) frame for frame by Object.is, place, velocity and the rope's correction (${un.trace.length / 9} frames)${at >= 0 ? `: frame ${at} parts` : ''}`);
    }
  }
  note(`a jump with the line in, Space held half a second: ${rows.join('; ')}`);
}

console.log(`ropeHang: ${checks} checks passed`);
