// Movement wave 0, part 0c: the frame-rate eases made exact (`src/core/exactEase.ts`). Every ease that took a share of the
// way a frame (`Math.min(1, dt * c)`, the aim's 0.15 and `aimRate`, the hook's `swingDrag` and `towDamp`, the spacewalk's
// halving) now takes `-Math.expm1(Math.log1p(-S) * (dt * 60))`, S its old share at 60 frames a second. The lines are run,
// never copied: each site's lines are taken out of today's file and out of 6546562's (the code before the part, out of
// git), found the number of times the site stands there, and run as functions over the same states.
//
//   1. The arithmetic: dt * 60 is exactly 1 at dt = 1/60, the identity holds for every share in use, a share of 1 snaps at
//      every rate and is nought over no time.
//   2. Every site, today's lines against 6546562's by Object.is at dt = 1/60 over random states (and the shares in use),
//      and apart at 30 and 144 (the change is real).
//   3. At 30, 144 and 240 frames a second each ease reaches the value it reaches at 60 at the same moments (1e-9), where
//      6546562's do not.
//   4. The camera whole: today's against 6546562's over a long trace at 60 by Object.is (orbit, first person, aim, posture,
//      the chase and the cockpit, a blocker); the same at 144 with no ease moving; and the aim's, the eye's and the chase's
//      settles at four rates.
//   5. The swim's tow, the game's own `swimStep` against 6546562's.
//   6. No site of the old form is left in the files the part changed.
//   7. Each of those files with the part's eases put back (`oldModules.ts`' `inexact`, what the comparisons with commits
//      before the part run today's harness through) is 6546562's code line for line, comments aside.
//
// Run: node tools/swg/tests/frameEase.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { SNAP_LOG } from '../../../src/core/exactEase.ts';
import { ThirdPersonCamera } from '../../../src/core/camera.ts';
import { swimStep, type SwimIn, type SwimOut, type SwimProbe } from '../../../src/player/swimStep.ts';
import { BEFORE_0C, EXACT_HARNESS_FILES, REPO, inexact, loadOld, oldTexts } from './oldModules.ts';

/** The code before the part: 0b2's commit. */
const BEFORE = BEFORE_0C;

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string) => console.log(`note ${what}`);

const FILES = ['src/player/player.ts', 'src/core/camera.ts', 'src/player/grapple.ts', 'src/player/swimStep.ts', 'tools/swg/tests/grappleBody.ts'] as const;
const today = new Map<string, string>(FILES.map((f) => [f, readFileSync(join(REPO, f), 'utf8').replace(/\r\n/g, '\n')]));
const before = oldTexts(FILES, BEFORE);
if (!before) note(`6546562's files could not be read out of git: each site's old lines are the ones written here, run as they stood`);

/** A seeded generator, so every run meets the same states. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Every place the lines stand one after another in the text (blank and comment-only lines between them passed over). */
function runsOf(text: string, want: readonly string[]): number[] {
  const lines = text.split('\n').map((l) => l.trim());
  const at: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] !== want[0]) continue;
    let j = i;
    let k = 0;
    while (k < want.length && j < lines.length) {
      const l = lines[j];
      if (l === want[k]) {
        k++;
        j++;
        continue;
      }
      if (k > 0 && (l === '' || l.startsWith('//'))) {
        j++;
        continue;
      }
      break;
    }
    if (k === want.length) at.push(i + 1);
  }
  return at;
}

type Loc = Record<string, unknown>;
type Self = Record<string, unknown>;
interface State {
  self: Self;
  loc: Loc;
}
interface Site {
  name: string;
  file: (typeof FILES)[number];
  /** The lines as 6546562 had them, and as today has them. */
  old: string[];
  now: string[];
  /** How many times the site stands in the file. */
  count: number;
  /** The locals the lines read, handed in by name. */
  params: string[];
  /** The numbers compared, read after the lines ran (over the locals and `this`). */
  outs: string[];
  /** A random state (made twice from one seed, so old and new run on equal copies). */
  state: (r: () => number) => State;
  /** The shares in use, for the state (when the site's share is a stat's or a dial's). */
  inUse?: ((s: State) => void)[];
  /** The ease over time: the start, the caller's own arithmetic each frame, and the number that eases. */
  ease?: { start: () => State; frame?: (s: State) => void; value: (s: State, outs: number[]) => number };
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const v3 = (r: () => number, m = 4) => new THREE.Vector3((r() - 0.5) * m, (r() - 0.5) * m, (r() - 0.5) * m);
const share = (c: number) => `-Math.expm1(Math.log1p(-${c} / 60) * (dt * 60))`;

/** A heading turned by `diff` (the caller wraps it toward a fixed way each frame). */
const headingSite = (name: string, file: Site['file'], c: number, count: number): Site => ({
  name,
  file,
  old: [`this.heading += diff * Math.min(1, dt * ${c});`],
  now: [`this.heading += diff * ${share(c)};`],
  count,
  params: ['diff', 'dt'],
  outs: ['this.heading'],
  state: (r) => ({ self: { heading: (r() - 0.5) * 6 }, loc: { diff: (r() - 0.5) * 6 } }),
  ease: {
    start: () => ({ self: { heading: -1.0 }, loc: { diff: 0 } }),
    frame: (s) => void (s.loc.diff = wrap(2.0 - (s.self.heading as number))),
    value: (s) => s.self.heading as number,
  },
});
/** A field eased toward a target local. */
const fieldSite = (name: string, field: string, target: string, c: number, count: number, targetOf: (r: () => number) => unknown, easeTarget: unknown, from: number): Site => ({
  name,
  file: 'src/player/player.ts',
  old: [`this.${field} += (${target} - this.${field}) * Math.min(1, dt * ${c});`],
  now: [`this.${field} += (${target} - this.${field}) * ${share(c)};`],
  count,
  params: [/^\w+$/.test(target) && target !== '0' ? target : '', 'dt'].filter((p) => p) as string[],
  outs: [`this.${field}`],
  state: (r) => ({ self: { [field]: (r() - 0.5) * 3 }, loc: /^\w+$/.test(target) && target !== '0' ? { [target]: targetOf(r) } : {} }),
  ease: { start: () => ({ self: { [field]: from }, loc: /^\w+$/.test(target) && target !== '0' ? { [target]: easeTarget } : {} }), value: (s) => s.self[field] as number },
});

const SITES: Site[] = [
  // ---- the player ----
  headingSite("the body turned to the view (a fight, a gun up, the air, the rope)", 'src/player/player.ts', 16, 1),
  headingSite('the legs turned by the way moved (a strafe, a diagonal), and to the move itself', 'src/player/player.ts', 14, 2),
  {
    name: 'the legs swinging round once the view is 45 degrees off them, standing',
    file: 'src/player/player.ts',
    old: ['if (over > 0) this.heading += Math.sign(diff) * over * Math.min(1, dt * 12);'],
    now: [`if (over > 0) this.heading += Math.sign(diff) * over * ${share(12)};`],
    count: 1,
    params: ['diff', 'over', 'dt'],
    outs: ['this.heading'],
    state: (r) => {
      const diff = (r() - 0.5) * 6;
      return { self: { heading: (r() - 0.5) * 6 }, loc: { diff, over: Math.abs(diff) - Math.PI / 4 } };
    },
    ease: {
      start: () => ({ self: { heading: 0 }, loc: { diff: 0, over: 0 } }),
      frame: (s) => {
        const diff = wrap(2.5 - (s.self.heading as number));
        s.loc.diff = diff;
        s.loc.over = Math.abs(diff) - Math.PI / 4;
      },
      value: (s) => s.self.heading as number,
    },
  },
  {
    name: "the placeholder figure's stride share",
    file: 'src/player/player.ts',
    old: ['this.moveAmount += ((moving ? Math.min(1, speed / RUN_SPEED) : 0) - this.moveAmount) * Math.min(1, dt * 10);'],
    now: [`this.moveAmount += ((moving ? Math.min(1, speed / RUN_SPEED) : 0) - this.moveAmount) * ${share(10)};`],
    count: 1,
    params: ['moving', 'speed', 'RUN_SPEED', 'dt'],
    outs: ['this.moveAmount'],
    state: (r) => ({ self: { moveAmount: r() }, loc: { moving: r() < 0.7, speed: r() * 9, RUN_SPEED: 5.5 } }),
    ease: { start: () => ({ self: { moveAmount: 0 }, loc: { moving: true, speed: 4.1, RUN_SPEED: 5.5 } }), value: (s) => s.self.moveAmount as number },
  },
  fieldSite('the stride share let go on a rope, a pole, a bar, a hang and a wall climb', 'moveAmount', '0', 10, 5, () => 0, 0, 1),
  fieldSite("the torso's tilt to the crosshair", 'torsoPitch', 'wantedPitch', 10, 1, (r) => (r() - 0.5) * 2, -0.6, 0.2),
  fieldSite("the torso's tuned aim turn", 'aimTwist', 'wantedTwist', 10, 1, (r) => (r() - 0.5) * 2, 0.4, -0.3),
  {
    name: "the hilt's turn in the hand between the two conventions",
    file: 'src/player/player.ts',
    old: ['this.gripBlend += ((jkaArms ? 1 : 0) - this.gripBlend) * Math.min(1, dt * 14);'],
    now: [`this.gripBlend += ((jkaArms ? 1 : 0) - this.gripBlend) * ${share(14)};`],
    count: 1,
    params: ['jkaArms', 'dt'],
    outs: ['this.gripBlend'],
    state: (r) => ({ self: { gripBlend: r() }, loc: { jkaArms: r() < 0.5 } }),
    ease: { start: () => ({ self: { gripBlend: 0 }, loc: { jkaArms: true } }), value: (s) => s.self.gripBlend as number },
  },
  {
    name: "the aim's correction eased away, its yaw and its pitch",
    file: 'src/player/player.ts',
    old: ['fix.yaw += (0 - fix.yaw) * Math.min(1, dt * 8);', 'fix.pitch += (0 - fix.pitch) * Math.min(1, dt * 8);'],
    now: [`fix.yaw += (0 - fix.yaw) * ${share(8)};`, `fix.pitch += (0 - fix.pitch) * ${share(8)};`],
    count: 1,
    params: ['fix', 'dt'],
    outs: ['fix.yaw', 'fix.pitch'],
    state: (r) => ({ self: {}, loc: { fix: { yaw: (r() - 0.5) * 4, pitch: (r() - 0.5) * 1.6 } } }),
    ease: { start: () => ({ self: {}, loc: { fix: { yaw: 1.4, pitch: -0.5 } } }), value: (s) => (s.loc.fix as { yaw: number }).yaw },
  },
  {
    name: "the aim's correction taken from the measured barrel (its gain, and the yaw and pitch it writes)",
    file: 'src/player/player.ts',
    old: ['const gain = Math.min(1, dt * 12);', 'fix.yaw = THREE.MathUtils.clamp(fix.yaw + dYaw * gain, -2.2, 2.2);', 'fix.pitch = THREE.MathUtils.clamp(fix.pitch - dPitch * gain, -0.8, 0.8);'],
    now: [`const gain = ${share(12)};`, 'fix.yaw = THREE.MathUtils.clamp(fix.yaw + dYaw * gain, -2.2, 2.2);', 'fix.pitch = THREE.MathUtils.clamp(fix.pitch - dPitch * gain, -0.8, 0.8);'],
    count: 1,
    params: ['fix', 'dYaw', 'dPitch', 'dt', 'THREE'],
    outs: ['gain', 'fix.yaw', 'fix.pitch'],
    state: (r) => ({ self: {}, loc: { fix: { yaw: (r() - 0.5) * 4, pitch: (r() - 0.5) * 1.6 }, dYaw: (r() - 0.5) * 2, dPitch: (r() - 0.5), THREE } }),
    ease: {
      // A barrel that follows the correction at once: the error the next frame measures is what the correction has left.
      start: () => ({ self: {}, loc: { fix: { yaw: 0, pitch: 0 }, dYaw: 0, dPitch: 0, THREE } }),
      frame: (s) => {
        const f = s.loc.fix as { yaw: number; pitch: number };
        s.loc.dYaw = 1.2 - f.yaw;
        s.loc.dPitch = f.pitch - 0.3;
      },
      value: (s) => (s.loc.fix as { yaw: number }).yaw,
    },
  },
  headingSite('the noclip flight turned to the view', 'src/player/player.ts', 10, 1),
  {
    name: "the placeholder figure's legs tucked in the air",
    file: 'src/player/player.ts',
    old: ['const k = Math.min(1, dt * 8);', 'p.leftLeg.rotation.x += (0.5 - p.leftLeg.rotation.x) * k;', 'p.rightLeg.rotation.x += (-0.35 - p.rightLeg.rotation.x) * k;'],
    now: [`const k = ${share(8)};`, 'p.leftLeg.rotation.x += (0.5 - p.leftLeg.rotation.x) * k;', 'p.rightLeg.rotation.x += (-0.35 - p.rightLeg.rotation.x) * k;'],
    count: 1,
    params: ['p', 'dt'],
    outs: ['k', 'p.leftLeg.rotation.x', 'p.rightLeg.rotation.x'],
    state: (r) => ({ self: {}, loc: { p: { leftLeg: { rotation: { x: r() - 0.5 } }, rightLeg: { rotation: { x: r() - 0.5 } } } } }),
    ease: { start: () => ({ self: {}, loc: { p: { leftLeg: { rotation: { x: -0.4 } }, rightLeg: { rotation: { x: 0.3 } } } } }), value: (s) => (s.loc.p as { leftLeg: { rotation: { x: number } } }).leftLeg.rotation.x },
  },
  {
    name: "the placeholder figure's arms",
    file: 'src/player/player.ts',
    old: [
      'const k = Math.min(1, dt * 10);',
      'const armSwing = this.grounded ? swing * 0.8 : -2.4;',
      'p.leftArm.rotation.x += (-armSwing - p.leftArm.rotation.x) * k;',
      'p.rightArm.rotation.x += ((this.saberOn ? -0.9 : armSwing) - p.rightArm.rotation.x) * k;',
      'p.rightArm.rotation.z += ((this.saberOn ? -0.25 : 0) - p.rightArm.rotation.z) * k;',
      'p.leftArm.rotation.z += (0 - p.leftArm.rotation.z) * k;',
      'p.torso.rotation.y += (0 - p.torso.rotation.y) * k;',
    ],
    now: [
      `const k = ${share(10)};`,
      'const armSwing = this.grounded ? swing * 0.8 : -2.4;',
      'p.leftArm.rotation.x += (-armSwing - p.leftArm.rotation.x) * k;',
      'p.rightArm.rotation.x += ((this.saberOn ? -0.9 : armSwing) - p.rightArm.rotation.x) * k;',
      'p.rightArm.rotation.z += ((this.saberOn ? -0.25 : 0) - p.rightArm.rotation.z) * k;',
      'p.leftArm.rotation.z += (0 - p.leftArm.rotation.z) * k;',
      'p.torso.rotation.y += (0 - p.torso.rotation.y) * k;',
    ],
    count: 1,
    params: ['p', 'swing', 'dt'],
    outs: ['k', 'p.leftArm.rotation.x', 'p.rightArm.rotation.x', 'p.rightArm.rotation.z', 'p.leftArm.rotation.z', 'p.torso.rotation.y'],
    state: (r) => ({
      self: { grounded: r() < 0.5, saberOn: r() < 0.5 },
      loc: { swing: (r() - 0.5) * 1.5, p: { leftArm: { rotation: { x: r() - 0.5, z: r() - 0.5 } }, rightArm: { rotation: { x: r() - 0.5, z: r() - 0.5 } }, torso: { rotation: { y: r() - 0.5 } } } },
    }),
    ease: {
      start: () => ({ self: { grounded: false, saberOn: false }, loc: { swing: 0, p: { leftArm: { rotation: { x: 0.3, z: 0.2 } }, rightArm: { rotation: { x: 0.1, z: -0.4 } }, torso: { rotation: { y: 0.5 } } } } }),
      value: (s) => (s.loc.p as { leftArm: { rotation: { x: number } } }).leftArm.rotation.x,
    },
  },
  {
    name: "the spacewalk's drift cut short by what is in the way, halved",
    file: 'src/player/player.ts',
    old: ['if (wanted > 1e-8 && got < wanted * 0.9) this.vel.set(mv.x, mv.y, mv.z).divideScalar(dt).multiplyScalar(0.5);'],
    now: ['if (wanted > 1e-8 && got < wanted * 0.9) {', 'const inv = 1 / dt;', 'const keep = Math.pow(0.5, dt * 60);', 'this.vel.x = mv.x * inv * keep;', 'this.vel.y = mv.y * inv * keep;', 'this.vel.z = mv.z * inv * keep;', '}'],
    count: 1,
    params: ['wanted', 'got', 'mv', 'dt'],
    outs: ['this.vel.x', 'this.vel.y', 'this.vel.z'],
    state: (r) => {
      const mv = v3(r, 0.5);
      const wanted = r() * 0.3;
      return { self: { vel: v3(r, 20) }, loc: { mv, wanted, got: wanted * r() * 1.2 } };
    },
    ease: {
      // Held against a face the whole time: what got through is the drift itself (the halving alone, apart from the
      // controller's own share, which is the controller's).
      start: () => ({ self: { vel: new THREE.Vector3(3, -1, 2) }, loc: { wanted: 1, got: 0, mv: { x: 0, y: 0, z: 0 } } }),
      frame: (s) => {
        const v = s.self.vel as THREE.Vector3;
        const dt = s.loc.dt as number;
        s.loc.mv = { x: v.x * dt, y: v.y * dt, z: v.z * dt };
      },
      value: (s) => (s.self.vel as THREE.Vector3).x,
    },
  },
  {
    name: "the fallback swing's chop, its end a kept vector",
    file: 'src/player/player.ts',
    old: ['armDir.lerp(new THREE.Vector3(0.55, -0.45, 0.7), eased).normalize();'],
    now: ['armDir.lerp(ARM_CHOP_END, eased).normalize();'],
    count: 1,
    params: ['armDir', 'eased', 'THREE', 'ARM_CHOP_END'],
    outs: ['armDir.x', 'armDir.y', 'armDir.z'],
    state: (r) => ({ self: {}, loc: { armDir: v3(r, 2), eased: r(), THREE, ARM_CHOP_END: null } }),
  },
  // ---- the camera ----
  {
    name: "the chase's and the cockpit's aim settle (the literal 0.15, kept)",
    file: 'src/core/camera.ts',
    old: ['this.aimBlend += (0 - this.aimBlend) * 0.15;'],
    now: ['this.aimBlend += (0 - this.aimBlend) * -Math.expm1(Math.log1p(-0.15) * (dt * 60));'],
    count: 2,
    params: ['dt'],
    outs: ['this.aimBlend'],
    state: (r) => ({ self: { aimBlend: r() }, loc: {} }),
    ease: { start: () => ({ self: { aimBlend: 1 }, loc: {} }), value: (s) => s.self.aimBlend as number },
  },
  {
    name: "the view's centre eased to the posture's eye height",
    file: 'src/core/camera.ts',
    old: ['this.eyeHeight += (eyeHeight - this.eyeHeight) * Math.min(1, dt * 8);'],
    now: [`this.eyeHeight += (eyeHeight - this.eyeHeight) * ${share(8)};`],
    count: 1,
    params: ['eyeHeight', 'dt'],
    outs: ['this.eyeHeight'],
    state: (r) => ({ self: { eyeHeight: 0.3 + r() * 1.4 }, loc: { eyeHeight: 0.3 + r() * 1.4 } }),
    ease: { start: () => ({ self: { eyeHeight: 1.5 }, loc: { eyeHeight: 0.9 } }), value: (s) => s.self.eyeHeight as number },
  },
  {
    name: "the aim over the shoulder at the earned rate (`gun.aimRate`)",
    file: 'src/core/camera.ts',
    old: ['this.aimBlend += ((this.aim ? 1 : 0) - this.aimBlend) * this.aimRate;'],
    now: ['this.aimBlend += ((this.aim ? 1 : 0) - this.aimBlend) * -Math.expm1(Math.max(SNAP_LOG, Math.log1p(-this.aimRate)) * (dt * 60));'],
    count: 1,
    params: ['dt', 'SNAP_LOG'],
    outs: ['this.aimBlend'],
    state: (r) => ({ self: { aimBlend: r(), aim: r() < 0.5, aimRate: 0.15 }, loc: { SNAP_LOG } }),
    inUse: [(s) => void (s.self.aimRate = 0.15), (s) => void (s.self.aimRate = 0.2775), (s) => void (s.self.aimRate = 1)],
    ease: { start: () => ({ self: { aimBlend: 0, aim: true, aimRate: 0.15 }, loc: { SNAP_LOG } }), value: (s) => s.self.aimBlend as number },
  },
  // ---- the hook ----
  {
    name: "the hook's swing drag across the rope (`beforeMove`)",
    file: 'src/player/grapple.ts',
    old: ['const radial = vel.x * rx + vel.y * ry + vel.z * rz;', 'const k = Math.min(1, T.swingDrag * dt);', 'vel.x -= (vel.x - rx * radial) * k;', 'vel.y -= (vel.y - ry * radial) * k;', 'vel.z -= (vel.z - rz * radial) * k;'],
    now: [
      'const radial = vel.x * rx + vel.y * ry + vel.z * rz;',
      'const keepLog = Math.max(SNAP_LOG, Math.log1p(-Math.min(1, T.swingDrag * (1 / 60))));',
      'const k = -Math.expm1(keepLog * (dt * 60));',
      'vel.x -= (vel.x - rx * radial) * k;',
      'vel.y -= (vel.y - ry * radial) * k;',
      'vel.z -= (vel.z - rz * radial) * k;',
    ],
    count: 1,
    params: ['vel', 'rx', 'ry', 'rz', 'T', 'dt', 'SNAP_LOG'],
    outs: ['k', 'vel.x', 'vel.y', 'vel.z'],
    state: (r) => {
      const d = v3(r, 2).normalize();
      return { self: {}, loc: { vel: v3(r, 30), rx: d.x, ry: d.y, rz: d.z, T: { swingDrag: 0.02 }, SNAP_LOG } };
    },
    inUse: [(s) => void ((s.loc.T as { swingDrag: number }).swingDrag = 0.02), (s) => void ((s.loc.T as { swingDrag: number }).swingDrag = 75)],
    ease: {
      // A dial turned up so the settle shows within the test's two seconds (the shipped 0.02 is held at 60 above).
      start: () => ({ self: {}, loc: { vel: new THREE.Vector3(5, 1, -3), rx: 0, ry: -1, rz: 0, T: { swingDrag: 3 }, SNAP_LOG } }),
      value: (s) => (s.loc.vel as THREE.Vector3).x,
    },
  },
  {
    name: "the hook's swing drag across the rope on a hull (`beforeMoveOnHull`)",
    file: 'src/player/grapple.ts',
    old: [
      'const ux = vel.x - pv.x;',
      'const uy = vel.y - pv.y;',
      'const uz = vel.z - pv.z;',
      'const radial = ux * rx + uy * ry + uz * rz;',
      'const k = Math.min(1, T.swingDrag * dt);',
      'vel.x -= (ux - rx * radial) * k;',
      'vel.y -= (uy - ry * radial) * k;',
      'vel.z -= (uz - rz * radial) * k;',
    ],
    now: [
      'const ux = vel.x - pv.x;',
      'const uy = vel.y - pv.y;',
      'const uz = vel.z - pv.z;',
      'const radial = ux * rx + uy * ry + uz * rz;',
      'const keepLog = Math.max(SNAP_LOG, Math.log1p(-Math.min(1, T.swingDrag * (1 / 60))));',
      'const k = -Math.expm1(keepLog * (dt * 60));',
      'vel.x -= (ux - rx * radial) * k;',
      'vel.y -= (uy - ry * radial) * k;',
      'vel.z -= (uz - rz * radial) * k;',
    ],
    count: 1,
    params: ['vel', 'pv', 'rx', 'ry', 'rz', 'T', 'dt', 'SNAP_LOG'],
    outs: ['k', 'vel.x', 'vel.y', 'vel.z'],
    state: (r) => {
      const d = v3(r, 2).normalize();
      return { self: {}, loc: { vel: v3(r, 30), pv: v3(r, 40), rx: d.x, ry: d.y, rz: d.z, T: { swingDrag: 0.02 }, SNAP_LOG } };
    },
    inUse: [(s) => void ((s.loc.T as { swingDrag: number }).swingDrag = 0.02)],
    ease: {
      start: () => ({ self: {}, loc: { vel: new THREE.Vector3(45, 1, -3), pv: new THREE.Vector3(40, 0, 0), rx: 0, ry: -1, rz: 0, T: { swingDrag: 3 }, SNAP_LOG } }),
      value: (s) => (s.loc.vel as THREE.Vector3).x,
    },
  },
  {
    name: "the tow's swing across its rope damped on the ground (`beforeMoveOnHull`)",
    file: 'src/player/grapple.ts',
    old: ['rx /= rl;', 'rz /= rl;', 'const ux = vel.x - pv.x;', 'const uz = vel.z - pv.z;', 'const along = ux * rx + uz * rz;', 'const k = Math.min(1, T.towDamp * dt);', 'vel.x -= (ux - rx * along) * k;', 'vel.z -= (uz - rz * along) * k;'],
    now: [
      'rx /= rl;',
      'rz /= rl;',
      'const ux = vel.x - pv.x;',
      'const uz = vel.z - pv.z;',
      'const along = ux * rx + uz * rz;',
      'const keepLog = Math.max(SNAP_LOG, Math.log1p(-Math.min(1, T.towDamp * (1 / 60))));',
      'const k = -Math.expm1(keepLog * (dt * 60));',
      'vel.x -= (ux - rx * along) * k;',
      'vel.z -= (uz - rz * along) * k;',
    ],
    count: 1,
    params: ['rx', 'rz', 'rl', 'vel', 'pv', 'T', 'dt', 'SNAP_LOG'],
    outs: ['k', 'vel.x', 'vel.z'],
    state: (r) => {
      const rx = (r() - 0.5) * 20;
      const rz = (r() - 0.5) * 20;
      return { self: {}, loc: { rx, rz, rl: Math.sqrt(rx * rx + rz * rz), vel: v3(r, 30), pv: v3(r, 40), T: { towDamp: 2 }, SNAP_LOG } };
    },
    inUse: [(s) => void ((s.loc.T as { towDamp: number }).towDamp = 2), (s) => void ((s.loc.T as { towDamp: number }).towDamp = 90)],
    ease: {
      start: () => ({ self: {}, loc: { rx: 6, rz: 8, rl: 10, vel: new THREE.Vector3(30, 0, 4), pv: new THREE.Vector3(25, 0, 0), T: { towDamp: 2 }, SNAP_LOG } }),
      // The speed across the rope (the rope lies along 0.6, 0.8), relative to the pivot.
      value: (s) => {
        const v = s.loc.vel as THREE.Vector3;
        const pv = s.loc.pv as THREE.Vector3;
        return (v.x - pv.x) * -0.8 + (v.z - pv.z) * 0.6;
      },
    },
  },
  // ---- the harness's copy of the player's turn (the lying crawl's heading) ----
  headingSite("the harness's lying crawl turned toward its way (the player's turn to the move)", 'tools/swg/tests/grappleBody.ts', 14, 1),
];

/** A site's lines as a function of its locals, `this` its record, handing back its numbers. */
function build(lines: readonly string[], params: readonly string[], outs: readonly string[]): (self: Self, loc: Loc) => number[] {
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const fn = new Function(...params, `${lines.join('\n')}\nreturn [${outs.join(', ')}];`) as (...a: unknown[]) => number[];
  return (self, loc) => fn.call(self, ...params.map((p) => loc[p]));
}
const ARM_DECL = 'const ARM_CHOP_END = new THREE.Vector3(0.55, -0.45, 0.7);';

// ---- 1: the arithmetic ---------------------------------------------------------------------------------------------
{
  const dt = 1 / 60;
  ok(Object.is(dt * 60, 1), 'at dt = 1/60, dt * 60 is exactly 1');
  const used: [string, number][] = [
    ...[8, 10, 12, 14, 16].map((c): [string, number] => [`min(1, dt * ${c})`, Math.min(1, dt * c)]),
    ['0.15', 0.15],
    ['0.2775', 0.2775],
    ['swingDrag 0.02', Math.min(1, 0.02 * dt)],
    ['towDamp 2', Math.min(1, 2 * dt)],
  ];
  const off = used.filter(([, S]) => !Object.is(-Math.expm1(Math.log1p(-S) * (dt * 60)), S));
  ok(off.length === 0, `-expm1(log1p(-S) * (dt * 60)) is S itself at 60 frames a second for every share in use (${used.map(([n]) => n).join(', ')})${off.length ? `: not ${off.map(([n]) => n).join(', ')}` : ''}`);
  ok([8, 10, 12, 14, 16].every((c) => Object.is(c / 60, dt * c)), 'and c / 60 as written is dt * c at 1/60, to the bit, for every c in use');
  const perSecond = used.filter(([, S]) => S < 1 && Object.is(1 - Math.exp(60 * Math.log1p(-S) * dt), S)).length;
  note(`a rate a second stored instead (1 - exp(-r dt), r = -60 log1p(-S)) gives S back at 60 for ${perSecond} of the ${used.length} shares`);
  ok(Object.is(Math.pow(0.5, dt * 60), 0.5), "and the spacewalk's halving, 0.5^(dt * 60), is 0.5 itself");
  const snaps = [1 / 20, 1 / 30, 1 / 60, 1 / 144, 1 / 240, 1 / 1000, 0.05].every((t) => Object.is(-Math.expm1(Math.max(SNAP_LOG, Math.log1p(-1)) * (t * 60)), 1));
  ok(snaps && Object.is(-Math.expm1(Math.max(SNAP_LOG, Math.log1p(-1)) * (0 * 60)), 0), 'a share of 1 held at SNAP_LOG snaps at every frame rate and moves nothing over no time');
  ok(Number.isNaN(-Math.expm1(Math.log1p(-1) * (0 * 60))), '(where the bare log of a share of 1 makes NaN over no time)');
  const r = rng(7);
  let same = 0;
  for (let i = 0; i < 2000; i++) {
    const S = 0.01 + r() * 0.98;
    if (Object.is(-Math.expm1(Math.log1p(-S) * (dt * 60)), S)) same++;
  }
  note(`over 2000 random shares between 0.01 and 0.99 the form gives S back at 60 for ${same}: bit for bit is held for the shares in use, not claimed for any number a dial is moved to`);
}

// ---- 2 and 3: every site, by Object.is at 60 and the same value at the same time at every rate ----------------------
const RATES = [30, 60, 144, 240];
const TIMES = [1 / 6, 1 / 3, 1 / 2, 1, 2];
for (const site of SITES) {
  const now = today.get(site.file)!;
  const was = before?.get(site.file) ?? null;
  const nowAt = runsOf(now, site.now);
  ok(nowAt.length === site.count, `${site.name}: today's lines stand ${nowAt.length} time(s) in ${site.file} (${site.count} wanted; line ${nowAt.join(', ')})`);
  ok(runsOf(now, site.old).length === 0, `${site.name}: and the old ones none`);
  if (was) ok(runsOf(was, site.old).length === site.count, `${site.name}: 6546562's lines stand ${site.count} time(s) in its ${site.file}`);
  const fNow = build(site.now, site.params, site.outs);
  const fOld = build(site.old, site.params, site.outs);
  const armEnd = site.params.includes('ARM_CHOP_END') ? (new Function('THREE', `${ARM_DECL}\nreturn ARM_CHOP_END;`)(THREE) as THREE.Vector3) : null;
  if (armEnd) ok(runsOf(now, [ARM_DECL]).length === 1, `${site.name}: the kept vector is declared once, at the module's top`);
  const run = (f: typeof fNow, s: State, dt: number): number[] => {
    s.loc.dt = dt;
    if (armEnd) s.loc.ARM_CHOP_END = armEnd;
    return f(s.self, s.loc);
  };
  // At 60, over random states and the shares in use.
  const r = rng(site.name.length * 977 + 13);
  let parted = '';
  let n60 = 0;
  const variants = site.inUse ?? [() => {}];
  for (let i = 0; i < 1500 && !parted; i++) {
    const seed = Math.floor(r() * 2 ** 31);
    for (const v of variants) {
      const a = site.state(rng(seed));
      const b = site.state(rng(seed));
      v(a);
      v(b);
      const oa = run(fOld, a, 1 / 60);
      const ob = run(fNow, b, 1 / 60);
      n60++;
      if (!oa.every((x, k) => Object.is(x, ob[k]))) {
        parted = `state ${i}: ${site.outs.map((o, k) => `${o} ${oa[k]} against ${ob[k]}`).join(', ')}`;
        break;
      }
    }
  }
  ok(!parted, `${site.name}: today's lines are 6546562's by Object.is at dt = 1/60 over ${n60} states${site.inUse ? ' (each share in use)' : ''}${parted ? ` (parted at ${parted})` : ''}`);
  if (armEnd) ok(armEnd.x === 0.55 && armEnd.y === -0.45 && armEnd.z === 0.7, `${site.name}: and the kept end is never written by the lerp`);
  if (!site.ease) continue;
  // Apart at 30 and 144 (the change is real), from one state.
  for (const fps of [30, 144]) {
    const a = site.ease.start();
    const b = site.ease.start();
    a.loc.dt = 1 / fps;
    b.loc.dt = 1 / fps;
    site.ease.frame?.(a);
    site.ease.frame?.(b);
    const oa = run(fOld, a, 1 / fps);
    const ob = run(fNow, b, 1 / fps);
    ok(!oa.every((x, k) => Object.is(x, ob[k])), `${site.name}: at ${fps} frames a second a frame of today's lines is not 6546562's (${site.outs[0]} ${oa[0]} against ${ob[0]})`);
  }
  // The same value at the same moments at every rate.
  const trace = (f: typeof fNow, fps: number): number[] => {
    const s = site.ease!.start();
    const at: number[] = [];
    let frame = 0;
    for (const t of TIMES) {
      const until = Math.round(t * fps);
      let outs: number[] = [];
      while (frame < until) {
        s.loc.dt = 1 / fps;
        site.ease!.frame?.(s);
        outs = run(f, s, 1 / fps);
        frame++;
      }
      at.push(site.ease!.value(s, outs));
    }
    return at;
  };
  const base = trace(fNow, 60);
  const baseOld = trace(fOld, 60);
  const moved = Math.abs(base[base.length - 1] - site.ease.value(site.ease.start(), []));
  ok(moved > 1e-3, `${site.name}: (the ease moves ${moved.toFixed(4)} over ${TIMES[TIMES.length - 1]} s at 60)`);
  for (const fps of RATES.filter((x) => x !== 60)) {
    const got = trace(fNow, fps);
    const gotOld = trace(fOld, fps);
    const worst = Math.max(...got.map((x, k) => Math.abs(x - base[k])));
    const worstOld = Math.max(...gotOld.map((x, k) => Math.abs(x - baseOld[k])));
    ok(worst <= 1e-9, `${site.name}: at ${fps} frames a second it stands where it stands at 60 at ${TIMES.map((t) => `${+t.toFixed(3)}`).join(', ')} s, within ${worst.toExponential(2)} (6546562's ${worstOld.toExponential(2)} apart)`);
  }
}

// ---- 4: the camera whole ------------------------------------------------------------------------------------------
{
  const Old = before ? ((await loadOld<{ ThirdPersonCamera: typeof ThirdPersonCamera }>(['src/core/camera.ts'], 'src/core/camera.ts', BEFORE))?.ThirdPersonCamera ?? null) : null;
  if (!Old) note("4: 6546562's camera could not be loaded out of git: the camera whole is held by its settles alone");
  type Cam = ThirdPersonCamera;
  const shape = (c: Cam): number[] => {
    const p = c.camera.position;
    const q = c.camera.quaternion;
    const e = (c as unknown as { eyeHeight: number }).eyeHeight;
    return [p.x, p.y, p.z, q.x, q.y, q.z, q.w, c.camera.fov, c.aimAmount, e, c.orbitDistance, c.distance];
  };
  /** One frame of a long drive: the orbit with a blaster raised and lowered, posture changes, first person, a ship's chase and a cockpit, a hull's frame. */
  const drive = (c: Cam, i: number, dt: number, eases: boolean, blocker: ((a: THREE.Vector3, b: THREE.Vector3) => number | null) | null): void => {
    const wheel = i === 100 ? -40 : i === 160 ? 40 : 0;
    const input = { locked: true, mouseDX: Math.sin(i / 17) * 6, mouseDY: Math.cos(i / 23) * 4, wheel } as never;
    const focus = new THREE.Vector3(Math.sin(i / 50) * 10, 0, i * 0.3);
    const eyes = new THREE.Vector3(focus.x, 1.6, focus.z);
    c.aim = eases && i % 90 > 40;
    if (i === 420) c.setFrame(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0.4, 0.05)));
    if (i === 470) c.setFrame(null);
    if (i >= 300 && i < 360) {
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i / 40, 0.1));
      c.chase(input, dt, focus, turn, i / 40, 8, new THREE.Vector3(0, 1.2, 0.5), blocker);
    } else if (i >= 360 && i < 400) {
      c.cockpit(input, dt, eyes, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i / 30, 0)), i / 30, i !== 360);
    } else {
      if (i === 400) c.release();
      const eyeH = eases ? (i % 120 < 60 ? 1.5 : 0.9) : 1.5;
      c.update(input, focus, blocker, dt, eyes, 1, eyeH);
    }
  };
  const blockerOf = () => (from: THREE.Vector3, to: THREE.Vector3) => {
    if (from.distanceTo(to) < 0.5) return null;
    if (Math.sin(to.z / 7) <= 0.3) return null;
    return from.distanceTo(to) * 0.6;
  };
  if (Old) {
    for (const blocked of [false, true]) {
      const a = new Old(16 / 9);
      const b = new ThirdPersonCamera(16 / 9);
      a.aimRate = 0.2775;
      b.aimRate = 0.2775;
      let where = '';
      for (let i = 0; i < 600 && !where; i++) {
        drive(a, i, 1 / 60, true, blocked ? blockerOf() : null);
        drive(b, i, 1 / 60, true, blocked ? blockerOf() : null);
        const sa = shape(a);
        const sb = shape(b);
        if (!sa.every((x, k) => Object.is(x, sb[k]))) where = `frame ${i}: ${sa.join(',')} against ${sb.join(',')}`;
      }
      ok(!where, `4: today's camera is 6546562's by Object.is over 600 frames at 60 (orbit, aim at the earned 0.2775 raised and lowered, posture, first person, a chase, a cockpit, a hull's frame${blocked ? ', a blocker' : ''})${where ? `; parted at ${where}` : ''}`);
    }
    // At 144 with nothing easing (no aim, the standing eye throughout) the rest of the camera is untouched at any rate.
    {
      const a = new Old(16 / 9);
      const b = new ThirdPersonCamera(16 / 9);
      let where = '';
      for (let i = 0; i < 1440 && !where; i++) {
        drive(a, i, 1 / 144, false, blockerOf());
        drive(b, i, 1 / 144, false, blockerOf());
        const sa = shape(a);
        const sb = shape(b);
        if (!sa.every((x, k) => Object.is(x, sb[k]))) where = `frame ${i}`;
      }
      ok(!where, `4: at 144 frames a second with nothing easing, today's camera is 6546562's by Object.is over 1440 frames${where ? ` (parted at ${where})` : ''}`);
      const c = new Old(16 / 9);
      const d = new ThirdPersonCamera(16 / 9);
      let first = -1;
      for (let i = 0; i < 400 && first < 0; i++) {
        drive(c, i, 1 / 144, true, null);
        drive(d, i, 1 / 144, true, null);
        const sc = shape(c);
        const sd = shape(d);
        if (!sc.every((x, k) => Object.is(x, sd[k]))) first = i;
      }
      const sc = shape(c);
      const sd = shape(d);
      const names = ['x', 'y', 'z', 'qx', 'qy', 'qz', 'qw', 'fov', 'aim', 'eye', 'orbit', 'distance'];
      const firstMoved = names.filter((_, k) => !Object.is(sc[k], sd[k]));
      ok(first >= 0 && (firstMoved.includes('eye') || firstMoved.includes('aim')), `4: with the eases moving at 144 the two part first at frame ${first}, where the eye or the aim eases (${firstMoved.join(', ')} apart)`);
    }
  }
  // The settles, the real camera at four rates: the aim coming in, the eye coming down, the chase's and the cockpit's settle.
  const settle = (fps: number, Cls: typeof ThirdPersonCamera, kind: 'aim' | 'eye' | 'chase' | 'cockpit'): number[] => {
    const c = new Cls(16 / 9);
    const input = { locked: false, mouseDX: 0, mouseDY: 0, wheel: 0 } as never;
    const zero = new THREE.Vector3();
    const q = new THREE.Quaternion();
    if (kind === 'chase' || kind === 'cockpit') {
      c.aim = true;
      c.aimRate = 1;
      c.update(input, zero, null, 1 / 60);
      c.aim = false;
    } else c.aim = kind === 'aim';
    const at: number[] = [];
    let frame = 0;
    for (const t of TIMES) {
      const until = Math.round(t * fps);
      while (frame < until) {
        if (kind === 'chase') c.chase(input, 1 / fps, zero, q, 0, 6, null);
        else if (kind === 'cockpit') c.cockpit(input, 1 / fps, zero, q, 0);
        else c.update(input, zero, null, 1 / fps, null, 1, kind === 'eye' ? 0.9 : 1.5);
        frame++;
      }
      at.push(kind === 'eye' ? (c as unknown as { eyeHeight: number }).eyeHeight : c.aimAmount);
    }
    return at;
  };
  for (const kind of ['aim', 'eye', 'chase', 'cockpit'] as const) {
    const base = settle(60, ThirdPersonCamera, kind);
    const baseOld = Old ? settle(60, Old, kind) : null;
    if (baseOld) ok(base.every((x, k) => Object.is(x, baseOld[k])), `4: the ${kind} settle at 60 is 6546562's by Object.is`);
    for (const fps of [30, 144, 240]) {
      const got = settle(fps, ThirdPersonCamera, kind);
      const worst = Math.max(...got.map((x, k) => Math.abs(x - base[k])));
      const old = Old && baseOld ? settle(fps, Old, kind) : null;
      const worstOld = old && baseOld ? Math.max(...old.map((x, k) => Math.abs(x - baseOld[k]))) : NaN;
      ok(worst <= 1e-9 && (!old || worstOld > 1e-4), `4: the camera's ${kind} settle at ${fps} frames a second stands where it does at 60 at the same moments, within ${worst.toExponential(2)}${old ? ` (6546562's ${worstOld.toExponential(2)} apart)` : ''}`);
    }
  }
  // A frame of no time with the earned rate at its top (1, a snap): nothing moves and nothing is NaN.
  const c = new ThirdPersonCamera(1);
  c.aimRate = 1;
  c.aim = true;
  c.update({ locked: false, mouseDX: 0, mouseDY: 0, wheel: 0 } as never, new THREE.Vector3(), null, 0);
  const still = c.aimAmount;
  c.update({ locked: false, mouseDX: 0, mouseDY: 0, wheel: 0 } as never, new THREE.Vector3(), null, 1 / 240);
  ok(Object.is(still, 0) && Object.is(c.aimAmount, 1), `4: an aim rate of 1 over a frame of no time moves nothing (${still}) and snaps over a frame of any (${c.aimAmount})`);
}

// ---- 5: the swim's tow, the game's own swimStep against 6546562's -----------------------------------------------------
{
  const Old = before ? await loadOld<{ swimStep: typeof swimStep }>(['src/player/swimStep.ts'], 'src/player/swimStep.ts', BEFORE) : null;
  const probe: SwimProbe = { swell: 0, wet: 0, depthSink: 0 } as unknown as SwimProbe;
  const make = (r: () => number, damp: number): SwimIn => {
    const rx = r() - 0.5;
    const rz = r() - 0.5;
    const l = Math.sqrt(rx * rx + rz * rz);
    return {
      vel: { x: (r() - 0.5) * 30, y: (r() - 0.5) * 4, z: (r() - 0.5) * 30 },
      posY: -0.2,
      surface: 0,
      depth: 1.3,
      submerged: false,
      jump: false,
      crouch: false,
      moving: false,
      moveX: 0,
      moveZ: 0,
      diveY: 0,
      forward: true,
      speed: 0,
      dt: 1 / 60,
      ropeLift: false,
      towed: true,
      towFriction: r() < 0.5 ? 0 : 6,
      towDamp: damp,
      towRx: rx / l,
      towRz: rz / l,
      towVx: (r() - 0.5) * 40,
      towVz: (r() - 0.5) * 40,
    } as SwimIn;
  };
  const outOf = (): SwimOut => ({}) as SwimOut;
  if (Old) {
    let parted = '';
    let n = 0;
    for (const damp of [2, 90]) {
      const r = rng(99 + damp);
      for (let i = 0; i < 2000 && !parted; i++) {
        const seed = Math.floor(r() * 2 ** 31);
        const a = make(rng(seed), damp);
        const b = make(rng(seed), damp);
        const oa = Old.swimStep(a, probe, outOf());
        const ob = swimStep(b, probe, outOf());
        n++;
        const na = [a.vel.x, a.vel.y, a.vel.z, ...Object.values(oa).filter((x) => typeof x === 'number')] as number[];
        const nb = [b.vel.x, b.vel.y, b.vel.z, ...Object.values(ob).filter((x) => typeof x === 'number')] as number[];
        if (!na.every((x, k) => Object.is(x, nb[k]))) parted = `towDamp ${damp}, state ${i}`;
      }
    }
    ok(!parted, `5: the swim's tow is 6546562's by Object.is at 60 over ${n} towed states (the shipped towDamp 2, and 90, a snap)${parted ? `; parted at ${parted}` : ''}`);
  }
  // The speed across the rope over time, the friction off.
  const across = (fps: number, step: typeof swimStep): number[] => {
    const s = make(rng(5), 2);
    s.towFriction = 0;
    s.towRx = 0.6;
    s.towRz = 0.8;
    s.towVx = 3;
    s.towVz = -2;
    s.vel.x = 20;
    s.vel.z = 4;
    s.dt = 1 / fps;
    const at: number[] = [];
    let frame = 0;
    for (const t of TIMES) {
      const until = Math.round(t * fps);
      while (frame < until) {
        step(s, probe, outOf());
        frame++;
      }
      at.push((s.vel.x - s.towVx) * -0.8 + (s.vel.z - s.towVz) * 0.6);
    }
    return at;
  };
  const base = across(60, swimStep);
  for (const fps of [30, 144, 240]) {
    const got = across(fps, swimStep);
    const worst = Math.max(...got.map((x, k) => Math.abs(x - base[k])));
    const old = Old ? across(fps, Old.swimStep) : null;
    const baseOld = Old ? across(60, Old.swimStep) : null;
    const worstOld = old && baseOld ? Math.max(...old.map((x, k) => Math.abs(x - baseOld[k]))) : NaN;
    ok(worst <= 1e-9, `5: the swim tow's speed across the rope at ${fps} frames a second stands where it does at 60 at the same moments, within ${worst.toExponential(2)}${old ? ` (6546562's ${worstOld.toExponential(2)} apart)` : ''}`);
  }
}

// ---- 6: no site of the old form left ----------------------------------------------------------------------------------
{
  const player = today.get('src/player/player.ts')!;
  const cam = today.get('src/core/camera.ts')!;
  const grapple = today.get('src/player/grapple.ts')!;
  const swim = today.get('src/player/swimStep.ts')!;
  const harness = today.get('tools/swg/tests/grappleBody.ts')!;
  const left = (t: string) => (t.match(/Math\.min\(1, dt \* \d+\)/g) ?? []).length;
  ok(left(player) === 0 && left(cam) === 0 && left(harness) === 0, `6: no \`Math.min(1, dt * c)\` ease is left in the player, the camera or the harness (${left(player)}, ${left(cam)}, ${left(harness)})`);
  ok(!/T\.swingDrag \* dt|T\.towDamp \* dt/.test(grapple) && !/s\.towDamp \* dt/.test(swim), "6: nor a share a frame of the hook's swing drag or tow damping");
  ok(!/aimBlend\) \* 0\.15;/.test(cam) && !/\* this\.aimRate;/.test(cam), "6: nor the camera's aim by a share a frame");
  ok(!/new THREE\.Vector3\(0\.55, -0\.45, 0\.7\), eased/.test(player), "6: nor the fallback swing's vector made a frame");
  const exact = (t: string) => (t.match(/-Math\.expm1\(/g) ?? []).length;
  note(`6: the exact form stands ${exact(player)} times in the player, ${exact(cam)} in the camera, ${exact(grapple)} in the hook, ${exact(swim)} in the swim and ${exact(harness)} in the harness`);
}

// ---- 7: nothing else changed: each file with the eases put back is 6546562's code ------------------------------------
// (`oldModules.ts`'s `inexact`, which a comparison with a commit before the part runs today's harness through: its comments,
// the one import of the snap's log and the kept vector's declaration aside, the code is 6546562's line for line.)
// Held on the part's own commit (`PART_0C`, out of git), where the put-back was made, so a later part's own lines in these
// files never need taking back here; and today's files still carry every site the put-back reaches, as many as the part
// left (the exact form's sites, and none of them left behind once put back), so a comparison that runs today's files
// through `inexact` still puts back every ease.
const PART_0C = '77d82d8';
const atPart = oldTexts(FILES, PART_0C);
if (before && atPart) {
  const code = (t: string) =>
    t
      .replace(/\/\*\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l !== '' && !l.startsWith('//') && !/^import \{ SNAP_LOG \} from '.*exactEase\.ts';$/.test(l) && l !== 'const ARM_CHOP_END = new THREE.Vector3(0.55, -0.45, 0.7);');
  const sites = (t: string) => (t.match(/-Math\.expm1\(/g) ?? []).length;
  for (const f of FILES) {
    const a = code(inexact(atPart.get(f)!));
    const b = code(before.get(f)!);
    let at = -1;
    for (let i = 0; i < Math.max(a.length, b.length) && at < 0; i++) if (a[i] !== b[i]) at = i;
    ok(at < 0, `7: ${f} at ${PART_0C} with the part's eases put back is 6546562's code line for line, comments aside (${a.length} lines)${at >= 0 ? `; parts at its line ${at}: '${a[at]}' against '${b[at]}'` : ''}`);
    const now = today.get(f)!;
    const was = atPart.get(f)!;
    ok(sites(now) === sites(was) && sites(inexact(now)) === sites(inexact(was)), `7: and today's ${f} carries the part's ${sites(was)} exact sites, the put-back leaving ${sites(inexact(was))} as at ${PART_0C} (today ${sites(now)}, ${sites(inexact(now))})`);
  }
  ok(EXACT_HARNESS_FILES.every((f) => (FILES as readonly string[]).includes(f)), "7: and the harness's three files the comparisons put back are among them");
} else note(`7: git could not hand over ${BEFORE} or ${PART_0C}: the put-back's own proof is not run`);

console.log(`frameEase: ${checks} checks passed`);
