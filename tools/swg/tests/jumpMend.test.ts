// The movement pass, wave 0b: the jump's mend (his Q19). Jedi Academy's rules took gravity off the vertical speed first and the
// body was moved the whole step at that end speed, so a jump's top fell short by about half the jump's speed times the frame's
// time: 9.2 cm at 30 fps, 4.7 cm at 60. OpenJK's slide move goes at the step's average speed, which is exact under constant
// gravity; the movement now hands the move half of what its air took (`JkaMovement.lead`) and the player's update moves at the
// end speed plus it. Held here, through the grapple harness (the player's on-foot order on the real engine, `grappleBody.ts`):
//  1. the plain jump tops out at Jedi Academy's own height, v^2 / 2g = 0.8036 m, at 20, 30, 60, 144 and 240 frames a second,
//     within the sampling of a parabola at the frame's time (g dt^2 / 8: 6 mm at 20 fps), so the rates agree;
//  2. the code before the mend (`dbe428c`, loaded out of git) is run beside it at the same rates, and what the mend changed is
//     said and held: the most at the slowest rate, at 60 fps about 4.7 cm;
//  3. the movement's own velocity is what it was to the bit (only the move changed): a jump, a fall, a roll in the air and a
//     strafe in the air through `JkaMovement.step` alone, today's against the old, every frame.
//
// Run: node tools/swg/tests/jumpMend.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import * as H from './grappleBody.ts';
import { JKA, JkaMovement, UNIT, type MoveCommand } from '../../../src/player/jkaMove.ts';
import { OLD, loadOld, mendJump, oldTexts } from './oldModules.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

/** The commit before the mend. */
const BEFORE = 'dbe428c';
const RATES = [20, 30, 60, 144, 240] as const;
/** Jedi Academy's plain jump's top, metres: v^2 / 2g in its own units. */
const APEX = ((JKA.jumpVelocity * JKA.jumpVelocity) / (2 * JKA.gravity)) * UNIT;

type Harness = typeof H;
/**
 * The harness and the modules of the body's shape, climbing and walk it reads, all as they stood at a commit: since the movement
 * pass's wave 0e took the 'before' switches out of the modules, an older harness reads names today's no longer have.
 */
const HARNESS_AS_IT_STOOD = ['tools/swg/tests/grappleBody.ts', 'src/anim/bodyLoco.ts', 'src/anim/climbTune.ts', 'src/anim/drawnHeight.ts', 'src/anim/locoTune.ts', 'src/anim/moveTune.ts', 'src/anim/peerLoco.ts', 'src/player/barSwing.ts', 'src/player/bodyShape.ts', 'src/player/duckPace.ts', 'src/player/footIk.ts', 'src/player/hangClips.ts', 'src/player/hangingRope.ts', 'src/player/ledge.ts', 'src/player/poleClimb.ts', 'src/player/ropeChain.ts', 'src/player/ropeSwing.ts', 'src/player/slopeRule.ts', 'src/player/stairSense.ts', 'src/player/stepUp.ts', 'src/player/vault.ts', 'src/player/wallClimb.ts'];

/** The plain jump through a harness at one rate: the rise from where the last jump began (the frame the movement said so) to the top. */
async function peak(h: Harness, fps: number): Promise<number> {
  const p = await h.makePhysics();
  h.ground(p);
  p.stepOnce();
  const b = new h.TestBody(p);
  b.jka.forceLevel = 0;
  b.place(0, 0.02, 0);
  // The frame's time held at 0.05 s below 20 fps, as the game's loop holds it.
  const dt = Math.min(1 / fps, 0.05);
  for (let i = 0; i < fps; i++) b.frame(dt);
  // Jump held until the body has truly left the ground (at 144 and 240 the controller still calls the first frames grounded,
  // and the held key jumps again from there, as it does in play), then let go so the landing does not jump again.
  b.key('Space', true);
  let base = Number.NaN;
  let top = -Infinity;
  let air = 0;
  for (let i = 0; i < 2 * fps; i++) {
    const was = b.jumped;
    const y = b.pos.y;
    b.frame(dt);
    if (b.jumped > was) {
      base = y;
      top = -Infinity;
    }
    air = b.grounded ? 0 : air + 1;
    if (air >= 2) b.key('Space', false);
    if (b.pos.y > top) top = b.pos.y;
    if (air === 0 && Number.isFinite(base) && top > base + 0.1) break;
  }
  p.world.free();
  return top - base;
}

// --- 1 and 2: the jump's top, today and before ------------------------------------------------------------------------------
const today: number[] = [];
for (const fps of RATES) today.push(await peak(H, fps));
// (The harness as it stood, not handed the mend as every other day-one check's is: `OLD`.)
OLD.mendJump = false;
const old = await loadOld<Harness>([...HARNESS_AS_IT_STOOD, 'src/player/jkaMove.ts'], 'tools/swg/tests/grappleBody.ts', BEFORE);
OLD.mendJump = true;
const before: number[] = [];
if (old) for (const fps of RATES) before.push(await peak(old, fps));

RATES.forEach((fps, i) => {
  const dt = Math.min(1 / fps, 0.05);
  const sampling = (JKA.gravity * UNIT * dt * dt) / 8;
  ok(Math.abs(today[i] - APEX) <= sampling + 0.001, `1: ${fps} fps: the plain jump tops out at ${today[i].toFixed(4)} m, Jedi Academy's ${APEX.toFixed(4)} m within the frame's sampling (${(sampling * 100).toFixed(2)} cm)${before.length ? `; before the mend ${before[i].toFixed(4)} m` : ''}`);
});
ok(Math.max(...today) - Math.min(...today) < 0.005, `1: and the rates agree within half a centimetre (${((Math.max(...today) - Math.min(...today)) * 100).toFixed(2)} cm from 20 to 240 fps)`);
if (before.length) {
  const at60 = today[RATES.indexOf(60)] - before[RATES.indexOf(60)];
  ok(at60 > 0.04 && at60 < 0.055, `2: at 60 fps the mend raised the jump's top by ${(at60 * 100).toFixed(1)} cm (${before[RATES.indexOf(60)].toFixed(4)} to ${today[RATES.indexOf(60)].toFixed(4)} m), about half the jump's speed times the frame's time`);
  const gaps = RATES.map((_, i) => today[i] - before[i]);
  ok(gaps.every((g, i) => i === 0 || g <= gaps[i - 1] + 1e-4), `2: and the slower the rate the more it moved: ${RATES.map((f, i) => `${f} fps +${(gaps[i] * 100).toFixed(1)} cm`).join(', ')}`);
} else console.log('note 2: no git history here, so the code before the mend was not run beside it');

// --- 2b: the mend handed to an old harness is today's own -------------------------------------------------------------------
// Every day-one check that holds today's climbing to an earlier commit's runs that commit's harness with the mend's lines put in
// (`mendJump`, oldModules.ts), so the jump is the one difference left out of them. Here the commit before the mend, so handed,
// with today's movement, jumps frame for frame as today's harness does at every rate.
{
  const texts = oldTexts(['tools/swg/tests/grappleBody.ts'], BEFORE);
  if (texts) {
    ok(texts.get('tools/swg/tests/grappleBody.ts')!.includes('mendLead') && mendJump(texts.get('tools/swg/tests/grappleBody.ts')!) === texts.get('tools/swg/tests/grappleBody.ts'), "2b: an old harness read out of git comes with the mend in it, once");
    const mended = await loadOld<Harness>(HARNESS_AS_IT_STOOD, 'tools/swg/tests/grappleBody.ts', BEFORE);
    const again: number[] = [];
    for (const fps of RATES) again.push(await peak(mended!, fps));
    ok(again.every((v, i) => Object.is(v, today[i])), `2b: and ${BEFORE}'s harness so handed jumps as today's does, to the bit at every rate (${again.map((v) => v.toFixed(4)).join(', ')} m)`);
  } else console.log('note 2b: no git history here');
}

// --- 3: the movement's velocity is the old one's to the bit ------------------------------------------------------------------
const oldMove = await loadOld<{ JkaMovement: typeof JkaMovement }>(['src/player/jkaMove.ts'], 'src/player/jkaMove.ts', BEFORE);
if (oldMove) {
  const runs: [string, (i: number, c: MoveCommand) => boolean][] = [
    // (what the command is on frame i, and whether the body is on the ground going in)
    ['a jump held to its top and down again', (i, c) => ((c.jump = i < 40), (c.jumpPressed = i === 0), i === 0)],
    ['a fall from rest, strafing', (_i, c) => ((c.smove = 1), false)],
    ['a roll begun on the ground and carried off an edge', (i, c) => ((c.fmove = 1), (c.roll = i === 0), i === 0)],
    ['a running jump with air control', (i, c) => ((c.fmove = 1), (c.smove = i > 10 ? -1 : 0), (c.jump = i < 3), (c.jumpPressed = i === 0), i < 2)],
  ];
  for (const [what, script] of runs) {
    for (const fps of [30, 144]) {
      const dt = 1 / fps;
      const make = (M: typeof JkaMovement) => {
        const m = new M();
        m.forceLevel = 3;
        return { m, vel: new THREE.Vector3(), pos: new THREE.Vector3(0, 5, 0) };
      };
      const a = make(JkaMovement);
      const b = make(oldMove.JkaMovement);
      const force = { value: 100, spend: () => undefined };
      let same = true;
      for (let i = 0; i < 90 && same; i++) {
        const cmd = (): MoveCommand => ({ forward: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0), fmove: 0, smove: 0, walk: false, crouch: false, roll: false, jump: false, jumpPressed: false, attack: false, speedScale: 1 });
        const ca = cmd();
        const cb = cmd();
        const ground = script(i, ca);
        script(i, cb);
        a.m.step(dt, a.vel, a.pos, ground, ca, force);
        b.m.step(dt, b.vel, b.pos, ground, cb, force);
        same = a.vel.x === b.vel.x && a.vel.y === b.vel.y && a.vel.z === b.vel.z;
        a.pos.addScaledVector(a.vel, dt);
        b.pos.addScaledVector(b.vel, dt);
      }
      ok(same, `3: ${what}, ${fps} fps: the movement's velocity is the old movement's to the bit, every frame (only the move's lead is new)`);
    }
  }
} else console.log('note 3: no git history here, so the old movement was not run beside it');

// --- 4: the player's own lines, held as text beside the harness's ----------------------------------------------------------
// The harness above walks the player's on-foot order, but the move itself is the player's update's, which no node test can run:
// its lines that take the lead and move by it are pinned here, the same lines as the harness's, so the two cannot drift apart.
{
  const read = (p: string) => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const player = read('src/player/player.ts');
  const harness = read('tools/swg/tests/grappleBody.ts');
  const move = '    let moveX = this.vel.x * dt;\n    let moveY = this.vel.y * dt;\n    let moveZ = this.vel.z * dt;\n    if (lead.y !== 0) moveY = (this.vel.y + lead.y) * dt;\n    if (lead.x !== 0 || lead.z !== 0) {\n      moveX = (this.vel.x + lead.x) * dt;\n      moveZ = (this.vel.z + lead.z) * dt;\n    }\n';
  ok(player.includes(`    if (this.grapple.attached) lead.set(0, 0, 0);\n${move}`) && harness.includes(`    if (this.hooks && g.attached) lead.set(0, 0, 0);\n${move}`), "4: the player's update moves the body by the harness's own lines, at the end speed plus the lead, none on the rope");
  const step = player.indexOf('const ev = this.jka.step(');
  const copy = player.indexOf('    } else if (!this.swimming) lead.copy(this.jka.lead);');
  const moved = player.indexOf(move);
  ok(step > 0 && copy > step && moved > copy && (player.match(/lead\.copy\(this\.jka\.lead\)/g) ?? []).length === 1, "4: ... taking Jedi Academy's lead once, after the movement's step and before the move");
}

console.log(`\n${checks} checks passed`);
