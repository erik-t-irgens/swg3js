// The movement pass, wave 1 (Q2, the climb-up jitter): the top-out record taken on the game's own climbing course, for wave 4 to
// read. A climb up onto the top of a braced and of a free lip (the course's own pieces), at 30, 60, 144 and 240 frames a second,
// through the climbing harness on the real Rapier (tools/swg/tests/grappleBody.ts, climbCourseBody.ts) and the posed figure
// (climbFigure.ts: the game's own rig, hang hand-over, limbs and spheres), as smooth3Rig's top-out drives it; after the hand-back
// the game's own feet (`FootIk`, written its ask as the player's `placeFeet` writes it), the game's own climbing follow and chase
// camera (`ClimbCamFollow`, `ThirdPersonCamera`, as smooth2Cam drives them), and the game's own record (`TopOutRecord.frame`)
// reading each frame as it would be drawn.
//
// It measures only: it changes nothing and pins no behaviour. What it holds the record to is that it is whole: begun with the
// climb up, ended two seconds after the stand, a row a frame, every value a number. The rows go to a file (the path in
// SWG3JS_TOPOUT_RECORD, else swg3js-topout-record.tsv in the system's temporary folder), each run under a line naming it and
// its largest one-frame steps: wave 4 reads where each ease hands over and what the eye is shown there.
//
// Two of the player's own choices are written again here, reduced: the crouch the stand keeps (`crouching` from `keepCrouched`)
// handed to the rig as its state with the rig's own fade, and the feet's switch as `grounded` (the player's other conditions
// do not arise on the course). In node the pack's clips are fitted to the converted human male where he is here, else to the
// tests' own skeleton; the file says which.
//
// Run: node tools/swg/tests/topOutRecord.test.ts
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { figure, figureScale, drawHang, HAVE_BODY } from './climbFigure.ts';
import { RAPIER } from './grappleBody.ts';

const { climbCourse } = await import('../../../src/anim/climbCourse.ts');
const { CLIMB_TUNE, resetClimbTune } = await import('../../../src/anim/climbTune.ts');
const { resetMoveTune } = await import('../../../src/anim/moveTune.ts');
const { LOCO_TUNE } = await import('../../../src/anim/locoTune.ts');
const { LEDGE_HANG, LEDGE_MOVE, LEDGE_NONE } = await import('../../../src/player/ledge.ts');
const { FootIk } = await import('../../../src/player/footIk.ts');
const { ClimbCamFollow } = await import('../../../src/player/climbCam.ts');
const { ThirdPersonCamera } = await import('../../../src/core/camera.ts');
const { TopOutRecord, TOP_OUT_COLUMNS, TOP_OUT_TAIL, REC_DONE } = await import('../../../src/player/topOutRecord.ts');
const { bodyAt, runUntil, standPiece, tap } = await import('./climbCourseBody.ts');
type TestBody = import('./grappleBody.ts').TestBody;

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const note = (what: string) => console.log(`note ${what}`);
const RATES = [30, 60, 144, 240] as const;
const PIECES = ['lip-braced-2.4', 'lip-free-2.4'] as const;
const piece = (id: string) => climbCourse({ extras: true, pieces: [id] }).pieces[0];
const hangs = (b: TestBody) => b.ledge.phase === LEDGE_HANG;
const input = { locked: false, mouseDX: 0, mouseDY: 0, wheel: 0 } as never;

if (!HAVE_BODY) note("no converted human male here: the figure is the tests' own skeleton and the spheres are none");
/** The clip the figure's crouch plays ('' for none: the pack fitted here has none, and the record's crouch column reads nought). */
let crouchClip: string | null = null;

async function topOut(id: string, fps: number): Promise<InstanceType<typeof TopOutRecord>> {
  resetClimbTune();
  resetMoveTune();
  const s = await standPiece(piece(id));
  const { b } = bodyAt(s, 'stand', fps);
  const F = figure();
  b.ledgeScale = figureScale(F);
  if (crouchClip === null) crouchClip = F.rig.stateClip('crouch') ?? '';
  const dt = 1 / fps;
  const feet = new FootIk(LOCO_TUNE.ik, () => new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }));
  const follow = new ClimbCamFollow();
  const cam = new ThirdPersonCamera(16 / 9);
  cam.pitch = 0.25;
  const rec = new TopOutRecord();
  const pelvis = new THREE.Vector3();
  const at = new THREE.Vector3();
  const share = { v: 0 };
  let upAt = Number.NaN;
  let backAt = false;
  let lx = b.pos.x;
  let ly = b.pos.y;
  let lz = b.pos.z;
  const hold = b.frame.bind(b);
  b.frame = (t: number) => {
    hold(t);
    const L = b.ledge;
    backAt = false;
    if (!(upAt === upAt) && L.phase === LEDGE_NONE && L.lastLetGo === 'climbed up') {
      upAt = b.t;
      backAt = true;
    }
    // The figure as smooth3Rig draws it: the hang frame while the ledge holds (and the hand-back's own frame), then the rig
    // stepped on with its root where the ledge's eased offset puts it, in the crouch the stand keeps.
    if (L.holding || backAt) drawHang(b, F, dt);
    else if (upAt === upAt) {
      F.rig.setState(L.keepCrouched ? 'crouch' : 'idle');
      F.rig.update(dt);
      const h = b.heading;
      F.group.position.set(b.pos.x, b.pos.y, b.pos.z);
      F.group.rotation.set(0, h, 0);
      F.root.position.set(L.offX * Math.cos(h) - L.offZ * Math.sin(h), L.offY, L.offX * Math.sin(h) + L.offZ * Math.cos(h));
    }
    // The feet, as the player's `placeFeet` asks them (on its feet: grounded), after the figure is placed.
    const fi = feet.in;
    fi.on = b.grounded;
    fi.landing = false;
    fi.dt = dt;
    fi.stairClip = false;
    fi.px = b.pos.x;
    fi.py = b.pos.y;
    fi.pz = b.pos.z;
    fi.heading = b.heading;
    fi.filter = b.filter;
    fi.stride = 1;
    fi.clear = 0;
    fi.pin = false;
    if (fi.on || feet.weight !== 0 || feet.drop !== 0) {
      F.group.updateMatrixWorld(true);
      feet.step(F.rig as never, b.physics.world, null);
    }
    // The camera's climbing follow and the chase, as the frame places them (no wall in the way on the course's open side).
    const climbing = L.holding || b.wall.holding;
    follow.step(b.pos.x, b.pos.y, b.pos.z, dt, climbing, CLIMB_TUNE.camEase, (b.pos.x - lx) / dt, (b.pos.y - ly) / dt, (b.pos.z - lz) / dt);
    lx = b.pos.x;
    ly = b.pos.y;
    lz = b.pos.z;
    if (follow.on) at.set(follow.x, follow.y, follow.z);
    else at.copy(b.pos);
    cam.update(input, at, null, dt);
    // The record's row, from the frame as drawn.
    F.group.updateMatrixWorld(true);
    F.rig.pelvisInto(pelvis);
    F.rig.stateShareInto('crouch', share);
    rec.dt = dt;
    rec.crouch = share.v;
    rec.frame(L, feet, follow, b.pos, pelvis, cam.camera.position);
  };
  b.key('KeyE', true);
  tap(b, 'Space', fps);
  runUntil(b, fps, 3, () => hangs(b));
  b.key('KeyE', false);
  runUntil(b, fps, 0.6, () => false);
  b.forward.set(Math.sin(b.heading), 0, Math.cos(b.heading));
  b.right.set(-Math.cos(b.heading), 0, Math.sin(b.heading));
  b.key('KeyW', true);
  runUntil(b, fps, 6, () => upAt === upAt);
  b.key('KeyW', false);
  runUntil(b, fps, TOP_OUT_TAIL + 0.5, () => rec.state === REC_DONE);
  b.frame = hold;
  b.physics.world.removeRigidBody(b.body);
  return rec;
}

const out: string[] = [];
out.push(`# The top-out record (the movement pass, wave 1): a climb up onto a top and the ${TOP_OUT_TAIL} s after the stand, a row a frame.`);
out.push(`# Figure: ${HAVE_BODY ? 'the converted human male' : "the tests' own skeleton (no converted human male here)"}. Columns: ${TOP_OUT_COLUMNS.join(', ')}.`);
out.push('# body is the capsule\'s feet (the physics frame, the world\'s here); pelvis and cam the drawn pelvis and the camera in the world\'s frame.');
for (const id of PIECES) {
  for (const fps of RATES) {
    const r = await topOut(id, fps);
    const n = r.n;
    let finite = true;
    let stepped = true;
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < TOP_OUT_COLUMNS.length; c++) if (!Number.isFinite(r.at(i, c))) finite = false;
      if (i > 0 && Math.abs(r.at(i, 0) - r.at(i - 1, 0) - 1 / fps) > 1e-9) stepped = false;
    }
    const stoodAt = (() => {
      for (let i = 0; i < n; i++) if (r.at(i, 2) === LEDGE_NONE) return i;
      return -1;
    })();
    ok(r.how === 'stood' && n > 0 && r.at(0, 2) === LEDGE_MOVE, `${id} @${fps}: recorded from the climb up's first frame to its end on the top (${n} frames, ended '${r.how}')`);
    ok(stoodAt > 0 && Math.abs(r.at(n - 1, 0) - r.at(stoodAt, 0) - TOP_OUT_TAIL) <= 1.5 / fps, `${id} @${fps}: and on for ${TOP_OUT_TAIL} s after the stand (${(r.at(n - 1, 0) - r.at(stoodAt, 0)).toFixed(3)} s)`);
    ok(finite && stepped, `${id} @${fps}: a row a frame, ${1 / fps} s apart, every value a number`);
    const steps = r.steps();
    out.push('');
    out.push(`## ${id} @${fps} fps: ${n} frames, the stand at row ${stoodAt} (${r.at(stoodAt, 0).toFixed(4)} s)`);
    for (const s of steps) out.push(s.at < 0 ? `# largest step ${s.column}: no frame steps further than the frames either side` : `# largest step ${s.column}: ${s.step.toFixed(5)} at row ${s.at} (${s.t.toFixed(4)} s), the frames either side ${s.around.toFixed(5)}`);
    out.push(r.text());
  }
}
out.splice(2, 0, `# The crouch the stand keeps: ${crouchClip ? `the figure's crouch clip '${crouchClip}'` : 'the pack fitted here has no crouch clip, so the crouch column reads nought (in the game it reads the figure\'s own crouch; the panel\'s record shows it)'}.`);
note(crouchClip ? `the crouch plays '${crouchClip}'` : 'the pack fitted here has no crouch clip: the record\'s crouch column reads nought');
const file = process.env.SWG3JS_TOPOUT_RECORD || join(tmpdir(), 'swg3js-topout-record.tsv');
writeFileSync(file, `${out.join('\n')}\n`);
note(`the record of ${PIECES.length * RATES.length} top-outs written to ${file}`);
console.log(`topOutRecord: ${checks} checks passed`);
