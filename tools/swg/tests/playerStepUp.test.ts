// Stairs II, item A: the step-up at every frame rate (`src/player/stepUp.ts`), on the real Rapier through the player's own
// movement (the grapple harness, `grappleBody.ts`, which runs the player's frame in the player's order):
//  - the step's height is the controller's own: both are the owner's step-up dial (movement wave 0, part 0d,
//    `src/player/stepUpTune.ts`), read by `enableAutostep` in the player and the harness and by the step's casts;
//  - with the dial raised to 0.6 and 0.7 m, risers up to it are climbed at every rate and pace and risers over it are walls;
//  - risers of 0.21, 0.32, 0.42 and 0.48 m are climbed at a walk, a jog and a run at 30, 60, 144 and 240
//    frames a second, none stalling past a tenth of a second, each costing about the same over the floor at every rate; and down;
//  - a riser of 0.52 or 0.6 m (over the step's 0.5) is a wall at every pace and rate;
//  - mutations of the whole mend (33d3e67's step: the faults there to be seen, the walk stalling on 0.32 m risers at 144
//    frames a second and the jog climbing 0.52 m at 30) and of each part of it (the sync, the cast step, the wall's undoing,
//    the floor looked for), each failing.
//
// Run: node tools/swg/tests/playerStepUp.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as Today from './grappleBody.ts';
import { JKA_RUN, flight } from './stairsWaveBody.ts';
import { STEP_UP, resetStepUp, tuneStepUp } from '../../../src/player/stepUpTune.ts';
import { REPO, loadStepUpOff, loadTexts } from './oldModules.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string) => console.log(`note ${what}`);

type Harness = typeof import('./grappleBody.ts');
const FPS = [30, 60, 144, 240] as const;
/** Walking, jogging and running up stairs, metres a second (the stair clips' own paces, about). */
const PACES = [['walk', 0.65], ['jog', 2], ['run', 3.5]] as const;

// ---- the step's height is the controller's own ---------------------------------------------------------------------------
// (Movement wave 0, part 0d: both are the step-up dial's register, `STEP_UP_REG`, which ships at 0.5 m and a 0.2 m tread;
// the step's casts keep no number of their own.)
ok(STEP_UP.height === 0.5 && STEP_UP.tread === 0.2, `the step-up dials ship at the game's own 0.5 m with a 0.2 m tread (${STEP_UP.height}, ${STEP_UP.tread})`);
for (const f of ['src/player/player.ts', 'tools/swg/tests/grappleBody.ts']) {
  const text = readFileSync(join(REPO, f), 'utf8');
  const calls = [...text.matchAll(/(?<!\.)\bcontroller\.enableAutostep\(([^)]*)\)/g)].map((m) => m[1]);
  ok(calls.length > 0 && calls.every((a) => a === 'STEP_UP_REG[0], STEP_UP_REG[1], true'), `${f}: every controller's enableAutostep reads the dials (${calls.join(' | ')})`);
}
{
  const step = readFileSync(join(REPO, 'src/player/stepUp.ts'), 'utf8');
  const reads = (step.match(/STEP_UP_REG\[0\]/g) ?? []).length;
  ok(!/STEP_HEIGHT|const STEP_\w* = 0\.5/.test(step) && reads >= 7, `and the step's casts read the same dial and no height of their own (${reads} reads)`);
}

/** A flight of `count` risers along +x from x 2, climbed (or gone down) with W held at `speed`: whether it got across, its longest stall, how long it took, and the step-up's counts. */
interface Climb { through: boolean; stall: number; time: number; at: number; steps: number; walls: number; trace: number[] }
async function climb(H: Harness, fps: number, riser: number, tread: number, speed: number, way = 1, count = 6, keep = false, x0 = 0.8): Promise<Climb> {
  const p = await H.makePhysics();
  // (A riser of nought: the floor alone, the movement's own pace at the rate.)
  if (riser > 0) flight(p as never, { tread, riser, count, x0: 2, way });
  p.stepOnce();
  const b = new H.TestBody(p);
  b.jka.forceLevel = 0;
  b.forward.set(1, 0, 0);
  b.right.set(0, 0, 1);
  b.place(x0, way > 0 ? 0.02 : count * riser + 0.02, 0);
  b.speedScale = speed / JKA_RUN;
  b.key('KeyW', true);
  const dt = 1 / fps;
  const end = 2 + count * tread + 1;
  let stall = 0;
  let worst = 0;
  let last = b.pos.x;
  let t = 0;
  let through = false;
  const trace: number[] = [];
  const most = Math.ceil(((end - x0) / speed) * 4 + 3) * fps;
  for (let i = 0; i < most; i++) {
    b.frame(dt);
    t += dt;
    if (keep) trace.push(b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z, b.grounded ? 1 : 0);
    if (b.pos.x - last < 0.05 * speed * dt) {
      stall += dt;
      if (stall > worst) worst = stall;
    } else stall = 0;
    last = b.pos.x;
    if (b.pos.x >= end) {
      through = true;
      break;
    }
  }
  const su = (b as unknown as { stepUp?: { steps: number; walls: number } }).stepUp;
  p.world.free();
  return { through, stall: worst, time: t, at: b.pos.x, steps: su ? su.steps : 0, walls: su ? su.walls : 0, trace };
}
const n2 = (v: number) => v.toFixed(2);

/**
 * One riser of `h` across the whole way (40 m either side), met with W held at `speed` from `deg` off square (the review of
 * Stairs II: risers taller than the step were climbed at an angle): whether the body got onto its top, and how high it got.
 */
async function wallAt(H: Harness, fps: number, h: number, speed: number, deg: number): Promise<{ top: boolean; most: number }> {
  const p = await H.makePhysics();
  // (A floor of triangles, as the game's own ground and buildings are: the harness's solid block ground lets the
  // controller's snap sink the capsule a third of a metre at 30 frames a second walking 45 degrees off its axes, under
  // either rule, which is the block's and not the step's.)
  H.box(p as never, [-60, -1, -60], [60, 0, 60]);
  H.box(p as never, [2, 0, -40], [12, h, 40]);
  p.stepOnce();
  const b = new H.TestBody(p);
  b.jka.forceLevel = 0;
  const a = (deg * Math.PI) / 180;
  b.forward.set(Math.cos(a), 0, Math.sin(a));
  b.right.set(-Math.sin(a), 0, Math.cos(a));
  b.place(0.8, 0.02, 0);
  b.speedScale = speed / JKA_RUN;
  b.key('KeyW', true);
  const dt = 1 / fps;
  let most = 0;
  const frames = Math.ceil((1.2 / (speed * Math.cos(a)) + 2) * fps);
  for (let i = 0; i < frames; i++) {
    b.frame(dt);
    if (b.pos.y > most) most = b.pos.y;
  }
  const top = b.pos.x > 2.1 && b.pos.y > h - 0.1;
  p.world.free();
  return { top, most };
}

// ---- climbed at every rate, and alike --------------------------------------------------------------------------------------
const RISERS = [0.21, 0.32, 0.42, 0.48];
for (const riser of RISERS) {
  for (const [pace, speed] of PACES) {
    const runs: Climb[] = [];
    for (const fps of FPS) runs.push(await climb(Today, fps, riser, 0.315, speed));
    ok(runs.every((r) => r.through && r.stall < 0.1), `riser ${riser} m, ${pace} up: climbed at 30, 60, 144 and 240 frames a second, the longest stall ${runs.map((r) => n2(r.stall)).join(', ')} s`);
    // What the stairs cost over the floor alone at each rate (the movement's own pace parts by rate a little at 30).
    const flat: Climb[] = [];
    for (const fps of FPS) flat.push(await climb(Today, fps, 0, 0.315, speed));
    const cost = runs.map((r, i) => r.time - flat[i].time);
    ok(Math.max(...cost) - Math.min(...cost) <= Math.max(0.15, 0.03 * runs[1].time), `  and they cost about the same over the floor alone at every rate, to 0.15 s or 3% of the time across (${cost.map(n2).join(', ')} s; across in ${runs.map((r) => n2(r.time)).join(', ')} s)`);
    if (riser >= 0.42) note(`riser ${riser} m, ${pace}: the mend's own steps taken ${runs.map((r) => r.steps).join(', ')} at 30, 60, 144 and 240`);
  }
  const down = await Promise.all(FPS.map((fps) => climb(Today, fps, riser, 0.315, 0.65, -1)));
  ok(down.every((r) => r.through && r.stall < 0.1), `riser ${riser} m, walking down: across at every rate (${down.map((r) => n2(r.time)).join(', ')} s)`);
}
for (const riser of [0.52, 0.6]) {
  for (const [pace, speed] of PACES) {
    const runs: Climb[] = [];
    for (const fps of FPS) runs.push(await climb(Today, fps, riser, 0.315, speed));
    ok(runs.every((r) => !r.through && r.at < 2), `riser ${riser} m (over the step's ${STEP_UP.height}), ${pace}: a wall at 30, 60, 144 and 240 frames a second (stopped at x ${runs.map((r) => n2(r.at)).join(', ')}; the controller's own lift onto it undone ${runs.map((r) => r.walls).join(', ')} times)`);
  }
}
// The review of Stairs II: a riser over the step's height met at an angle was climbed (the floor read from feet perched up
// the face, the controller's own lift and its slope over the top edge left as they were). Met 30 and 60 degrees off square it
// is a wall too, and one within the step is still climbed there.
for (const h of [0.51, 0.6]) {
  for (const deg of [30, 60]) {
    for (const [pace, speed] of PACES) {
      const runs: { top: boolean; most: number }[] = [];
      for (const fps of FPS) runs.push(await wallAt(Today, fps, h, speed, deg));
      ok(runs.every((r) => !r.top && r.most < 0.15), `a ${h} m riser met ${deg} degrees off square, ${pace}: a wall at 30, 60, 144 and 240 frames a second (the body at most ${runs.map((r) => n2(r.most)).join(', ')} m up)`);
    }
  }
}
for (const deg of [30, 60]) {
  const runs: { top: boolean; most: number }[] = [];
  for (const fps of FPS) runs.push(await wallAt(Today, fps, 0.49, 0.65, deg));
  ok(runs.every((r) => r.top), `  and a 0.49 m riser met ${deg} degrees off square is walked up at every rate`);
}

// ---- the step's height raised (movement wave 0, part 0d) --------------------------------------------------------------------
// The step-up's height is a dial (his Q13: some bazaar squares have a floor step over 0.5 m). Raised to 0.6 and 0.7 m, a
// riser up to it is climbed at every rate and pace (the controller's own step-up and Stairs II's step-slide both reading the
// dial), with no stall past a tenth of a second, and one over it is a wall, square on and met at an angle: a plain rise, the
// capsule lifted onto the tread (a mantle at any speed is step 7's). The harness's controller reads the dial when a body is
// made, as `Player.makeBody` does; the game sets a live body's again when it moves (`Player.applyStepUp`).
for (const H of [0.6, 0.7]) {
  tuneStepUp({ height: H });
  for (const riser of [0.52, H - 0.02]) {
    for (const [pace, speed] of PACES) {
      const runs: Climb[] = [];
      for (const fps of FPS) runs.push(await climb(Today, fps, riser, 0.315, speed));
      ok(runs.every((r) => r.through && r.stall < 0.1), `step ${H} m: riser ${n2(riser)} m, ${pace} up: climbed at 30, 60, 144 and 240 frames a second, the longest stall ${runs.map((r) => n2(r.stall)).join(', ')} s (the mend's own steps ${runs.map((r) => r.steps).join(', ')})`);
    }
    const down = await Promise.all(FPS.map((fps) => climb(Today, fps, riser, 0.315, 0.65, -1)));
    ok(down.every((r) => r.through && r.stall < 0.1), `step ${H} m: riser ${n2(riser)} m, walking down: across at every rate (${down.map((r) => n2(r.time)).join(', ')} s)`);
  }
  for (const riser of [H + 0.02, H + 0.1]) {
    for (const [pace, speed] of PACES) {
      const runs: Climb[] = [];
      for (const fps of FPS) runs.push(await climb(Today, fps, riser, 0.315, speed));
      ok(runs.every((r) => !r.through && r.at < 2), `step ${H} m: riser ${n2(riser)} m, ${pace}: a wall at 30, 60, 144 and 240 frames a second (stopped at x ${runs.map((r) => n2(r.at)).join(', ')}; the controller's own lift onto it undone ${runs.map((r) => r.walls).join(', ')} times)`);
    }
  }
  for (const deg of [30, 60]) {
    for (const [pace, speed] of PACES) {
      const over: { top: boolean; most: number }[] = [];
      const under: { top: boolean; most: number }[] = [];
      for (const fps of FPS) {
        over.push(await wallAt(Today, fps, H + 0.01, speed, deg));
        under.push(await wallAt(Today, fps, H - 0.01, speed, deg));
      }
      ok(over.every((r) => !r.top && r.most < 0.15), `step ${H} m: a ${n2(H + 0.01)} m riser met ${deg} degrees off square, ${pace}: a wall at every rate (the body at most ${over.map((r) => n2(r.most)).join(', ')} m up)`);
      ok(under.every((r) => r.top), `  and a ${n2(H - 0.01)} m riser met ${deg} degrees off square, ${pace}, is walked up at every rate`);
    }
  }
}
resetStepUp();
ok(STEP_UP.height === 0.5 && STEP_UP.tread === 0.2, 'the dials put back as shipped');

// ---- mutations -------------------------------------------------------------------------------------------------------------
{
  const FILES = ['tools/swg/tests/grappleBody.ts', 'src/player/stepUp.ts'];
  /** Today's harness with today's step changed by `edit`. */
  const mutated = async (edit: (src: string) => string): Promise<Harness> => {
    const t = new Map<string, string>();
    for (const f of FILES) t.set(f, readFileSync(join(REPO, f), 'utf8').replace(/\r\n/g, '\n'));
    t.set('src/player/stepUp.ts', edit(t.get('src/player/stepUp.ts')!));
    return (await loadTexts(t, ['tools/swg/tests/grappleBody.ts']))[0] as unknown as Harness;
  };
  const mutant = (from: string, to: string): Promise<Harness> =>
    mutated((src) => {
      assert.ok(src.includes(from), `a mutation found nothing to change: ${from}`);
      return src.replace(from, to);
    });
  // The whole mend off (the step-up's 'before', 33d3e67's, until movement wave 0's part 0e took its switch out, the lying
  // body's sync with it: `loadStepUpOff`): the faults there to be seen, so the checks above are not blind.
  const [none] = await loadStepUpOff<Harness>();
  const stalled = await climb(none, 144, 0.32, 0.315, 0.65);
  ok(!stalled.through || stalled.stall > 1, `mutation: the whole mend off (33d3e67's step): a walk up 0.32 m risers at 144 frames a second stalls (${stalled.through ? `across in ${n2(stalled.time)} s with a stall of ${n2(stalled.stall)} s` : `stopped at x ${n2(stalled.at)}`}), so the check is not blind`);
  const at60 = await climb(none, 60, 0.32, 0.315, 0.65);
  ok(at60.through && at60.stall < 0.1, `  and at 60, where every frame sees a physics step, it does not (${n2(at60.time)} s)`);
  const jog30 = await climb(none, 30, 0.52, 0.315, 2);
  ok(jog30.through, `  and a jog at 30 frames a second climbs 0.52 m risers (the engine's step reaches its height and its offset, 0.54 m), so the wall's check is not blind`);
  const walk42 = await climb(none, 60, 0.42, 0.315, 0.65);
  ok(!walk42.through || walk42.stall > 1, `  and a walk up 0.42 m risers at 60 frames a second stalls (the engine's step slides back off the nosing: ${walk42.through ? `${n2(walk42.stall)} s` : `stopped at x ${n2(walk42.at)}`})`);
  const noSync = await mutant("if (!a.ruled) return;\n    const p = this.put;", "return;\n    const p = this.put;");
  // (The cast step alone climbs most of it: what the collider a frame or two behind the body still costs is stalls on the
  // tallest risers at 144 and 240 frames a second, and a body stuck for good on a long flight's way down at 240.)
  const s = await climb(noSync, 144, 0.48, 0.315, 0.65);
  // (Movement wave 0, part 0b1: the jog down, once held from the one start, sticks or crosses by a hair: from a start a
  // millimetre on or back, the code before the jump mend (59f8acc) crosses where it stuck and sticks where it crossed, and
  // today's likewise. It is held from five starts a millimetre or so apart, the step as shipped crossing from all of them.)
  const STARTS = [0.799, 0.8, 0.801, 0.803, 0.81];
  const stuck: string[] = [];
  let shippedStuck = 0;
  for (const x0 of STARTS) {
    const m = await climb(noSync, 240, 0.42, 0.79, 2, -1, 6, false, x0);
    if (!m.through || m.stall >= 0.5) stuck.push(`${x0}: ${m.through ? `${n2(m.stall)} s` : `stopped at x ${n2(m.at)}`}`);
    const h = await climb(Today, 240, 0.42, 0.79, 2, -1, 6, false, x0);
    if (!h.through || h.stall >= 0.5) shippedStuck++;
  }
  ok((!s.through || s.stall >= 0.1) && stuck.length > 0 && shippedStuck === 0, `mutation: the collider not put where the body is: a walk up 0.48 m risers at 144 frames a second stalls again (${s.through ? `${n2(s.stall)} s` : `stopped at x ${n2(s.at)}`}), and a jog down 0.42 m risers on 0.79 m treads at 240 sticks from ${stuck.length} of ${STARTS.length} starts a millimetre or so apart (${stuck.join(', ')}), where the step as shipped sticks from ${shippedStuck}`);
  const noStep = await mutant('    mv.x = ux * across;\n    mv.y = up - downHit.time_of_impact;\n    mv.z = uz * across;\n    this.took = true;', '    this.took = false;');
  const k = await climb(noStep, 60, 0.48, 0.315, 0.65);
  ok(!k.through || k.stall > 0.5, `mutation: no step taken: a walk up 0.48 m risers at 60 frames a second stalls (${k.through ? `${n2(k.stall)} s` : `stopped at x ${n2(k.at)}`})`);
  const noWall = await mutant('    if (!collider) return;\n    const mh = controller.autostepMaxHeight();', '    return;\n    const mh = controller.autostepMaxHeight();');
  const w = await climb(noWall, 30, 0.52, 0.315, 2);
  ok(w.through, 'mutation: the controller\'s lift onto a riser taller than the step not undone: a jog at 30 frames a second climbs 0.52 m again');
  // The review of Stairs II: a riser over the step's height met at an angle was climbed. Each part of what mends it, undone.
  // (The rise held down where a lift is undone, `unlift`'s `keep`, is not mutated here: with the lift looked for, no scene of
  // this harness's climbs without it; it was the last of the angle's three holes, measured before the lift was looked for.)
  const noLift = await mutant('      if (lifted && face < 0 && c.witness1.y > liftY) {', '      if (false) {');
  const lw: string[] = [];
  let lifted = false;
  for (const fps of FPS) {
    for (const deg of [30, 60]) {
      for (const [, speed] of PACES) {
        const r = await wallAt(noLift, fps, 0.51, speed, deg);
        if (r.top) {
          lifted = true;
          lw.push(`${fps} fps ${deg} degrees at ${speed} m/s`);
        }
      }
    }
  }
  ok(lifted, `mutation: the controller's own lift not looked for: a 0.51 m riser met at an angle is climbed again (${lw.slice(0, 4).join('; ')})`);
  const noReach = await mutant('if (world.castShape(f, this.rot, d, shape, 0, a.off + STEP_UP_REG[0], false, undefined, a.filter, collider, body, pass) === null) a.ruled = false;', 'a.ruled = false;');
  const rflat = await climb(noReach, 240, 0, 0.315, 0.65);
  const rup = await climb(noReach, 240, 0.48, 0.315, 0.65);
  const rflat60 = await climb(noReach, 60, 0, 0.315, 0.65);
  const rup60 = await climb(noReach, 60, 0.48, 0.315, 0.65);
  ok(Math.abs(rup.time - rflat.time - (rup60.time - rflat60.time)) > 0.15, `mutation: no floor looked for where the slope rule found none: a walk up 0.48 m risers costs other than it does at 60 at 240 frames a second again (${n2(rup.time - rflat.time)} against ${n2(rup60.time - rflat60.time)} s)`);
  // (Movement wave 0, part 0d: the step's casts read the dial. Held at the old 0.5 in every cast while the dial and the
  // controller stand at 0.6, a 0.58 m riser is a wall again: so the climb of the section above is the casts' reading of it.)
  const fixed = await mutated((src) => {
    assert.ok(src.includes('STEP_UP_REG[0]'), 'a mutation found nothing to change: the step\'s reads of the dial');
    return src.replaceAll('STEP_UP_REG[0]', '0.5');
  });
  tuneStepUp({ height: 0.6 });
  const fx = await climb(fixed, 60, 0.58, 0.315, 0.65);
  const ok6 = await climb(Today, 60, 0.58, 0.315, 0.65);
  resetStepUp();
  ok(!fx.through && ok6.through, `mutation: the step's casts held at 0.5 with the dial at 0.6: a walk up 0.58 m risers at 60 frames a second is a wall again (stopped at x ${n2(fx.at)}), where the step as shipped climbs it (${n2(ok6.time)} s)`);
}

console.log(`playerStepUp: ${checks} checks passed`);
