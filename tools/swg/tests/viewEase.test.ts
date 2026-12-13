// The movement pass, wave 0c: the view's eases made exact in time. The aim's blend to the shoulder (a share of the way a frame,
// `gun.aimRate`, 0.15 until something is earned) and back, and the eye's height after a posture change (`min(1, dt * 8)` a
// frame), each took a share a frame, so at 30 fps the view came round half as fast as at 60 and at 144 more than twice as fast.
// Each now takes 1 - (1 - share)^(60 dt), which is the very share at 60 fps (the earned rates keep their meaning) and the same
// way over the same time at every rate. Held through the game's own camera (`easeAim`, `easeEye`): one frame at 60 takes the
// share; after a third of a second the blend and the eye stand at the same place at 30, 60, 144 and 240 fps, to rounding;
// and at 30 and 144 they would have parted under the old share a frame (the check is not blind).
//
// Run: node tools/swg/tests/viewEase.test.ts
import assert from 'node:assert/strict';
import { ThirdPersonCamera } from '../../../src/core/camera.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

type Cam = { easeDt: number; eyeWant: number; eyeHeight: number; aimBlend: number; aimRate: number; easeAim(toAim: boolean): void; easeEye(): void };
const make = (): Cam => new ThirdPersonCamera(16 / 9) as unknown as Cam;
const RATES = [30, 60, 144, 240];

// One frame at 60 fps takes today's share.
{
  const c = make();
  c.aimBlend = 0;
  c.aimRate = 0.15;
  c.easeDt = 1 / 60;
  c.easeAim(true);
  ok(Math.abs(c.aimBlend - 0.15) < 1e-12, `a frame at 60 fps blends the aim ${c.aimBlend} of the way, today's 0.15`);
  c.aimRate = 0.2775;
  c.aimBlend = 0;
  c.easeAim(true);
  ok(Math.abs(c.aimBlend - 0.2775) < 1e-12, "and an earned rate (Snap aim's 0.2775) keeps its meaning at 60 fps");
  c.eyeHeight = 1.6;
  c.eyeWant = 1.0;
  c.easeEye();
  ok(Math.abs(c.eyeHeight - (1.6 - 0.6 * (8 / 60))) < 1e-12, `and a frame at 60 fps moves the eye 8/60 of the way to a new posture's height, today's (${c.eyeHeight.toFixed(6)} m)`);
}

// The same way over the same time at every rate.
const after = (fps: number, seconds: number) => {
  const c = make();
  c.aimRate = 0.15;
  c.aimBlend = 0;
  c.eyeHeight = 1.6;
  c.eyeWant = 1.0;
  c.easeDt = 1 / fps;
  const n = Math.round(seconds * fps);
  for (let i = 0; i < n; i++) {
    c.easeAim(true);
    c.easeEye();
  }
  return { aim: c.aimBlend, eye: c.eyeHeight };
};
const third = RATES.map((f) => after(f, 1 / 3));
const aims = third.map((t) => t.aim);
const eyes = third.map((t) => t.eye);
ok(Math.max(...aims) - Math.min(...aims) < 1e-9, `after a third of a second the aim's blend stands at ${aims[0].toFixed(6)} at 30, 60, 144 and 240 fps alike (within 1e-9)`);
ok(Math.max(...eyes) - Math.min(...eyes) < 1e-9, `and the eye at ${eyes[0].toFixed(6)} m alike`);
// Under the old share a frame they would have parted.
const old = (fps: number) => {
  let aim = 0;
  let eye = 1.6;
  for (let i = 0; i < Math.round(fps / 3); i++) {
    aim += (1 - aim) * 0.15;
    eye += (1.0 - eye) * Math.min(1, (1 / fps) * 8);
  }
  return { aim, eye };
};
ok(old(144).aim - old(30).aim > 0.15 &&Math.abs(old(144).eye - old(30).eye) > 1e-3, `under the old share a frame they part: the aim ${old(30).aim.toFixed(3)} at 30 against ${old(144).aim.toFixed(3)} at 144 after a third of a second (so the check is not blind)`);
// The release blends back down the same way.
{
  const c = make();
  c.aimRate = 0.15;
  c.aimBlend = 1;
  c.easeDt = 1 / 144;
  for (let i = 0; i < 48; i++) c.easeAim(false);
  const d = make();
  d.aimRate = 0.15;
  d.aimBlend = 1;
  d.easeDt = 1 / 30;
  for (let i = 0; i < 10; i++) d.easeAim(false);
  ok(Math.abs(c.aimBlend - d.aimBlend) < 1e-9, `letting go of the aim, the blend falls alike at 144 and 30 fps (${c.aimBlend.toFixed(6)} after a third of a second)`);
}
console.log(`viewEase: ${checks} checks passed`);
