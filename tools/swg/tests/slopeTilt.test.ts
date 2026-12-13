// The movement pass, wave 0f: the creatures' slope tilt (his Q12), through the game's own `SlopeTilt` (src/world/mobiles/
// slopeTilt.ts) on a four-legged body planned by the game's own `planBody`, its drawn group a three.js group as the mobile's is,
// at 30, 60, 144 and 240 frames a second:
//  1. far from the camera, walking up and down slopes of 10 to 40 degrees, it settles at the slope's angle times the share,
//     held to the most (8.5, 17, 25 and 25 degrees as shipped), nose up uphill and down downhill, the point on the ground
//     under it never moved by the pitch, and the ease the same curve at every rate (an exact decay);
//  2. over a crest and through a ditch it pitches through level and over, never past what the ground asks, and the rates
//     agree on the way;
//  3. near the camera it stands level, exactly as before; over the band it fades in with no pop, and where the ground is
//     unknown the pitch is held;
//  4. the dials are the crowd's, each set through `tuneCrowd` and held to its range;
//  5. the game's glue: the mobiles that walk on the creature skeleton, the older creatures and the animal mounts tilt their
//     drawing only, their bodies untouched, the camera written once a frame, and nothing of it goes on the wire.
// Its frame makes nothing: wave0Alloc.test.ts measures it in twelve fresh processes.
//
// Run: node tools/swg/tests/slopeTilt.test.ts
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { SlopeTilt, TILT_READ_EVERY, TILT_VIEW } from '../../../src/world/mobiles/slopeTilt.ts';
import { CROWD_TUNE, tuneCrowd } from '../../../src/world/mobiles/crowd.ts';
import { CROWD_DIALS } from '../../../src/world/mobiles/crowdDials.ts';
import { planBody } from '../../../src/world/mobiles/shape.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const DEG = Math.PI / 180;
const deg = (r: number) => (r / DEG).toFixed(3);
const RATES = [30, 60, 144, 240] as const;
const SHIPPED = { ...CROWD_TUNE };

// A four-legged beast as the catalogue gives one: 2 m long, 0.8 m wide, 1.2 m tall, on the creature skeleton.
const plan = planBody({ hierarchy: 'creature_base', flags: [], bounds: { min: [-0.4, 0, -1], max: [0.4, 1.2, 1] }, collisionRadius: 0.4, collisionLength: 2, stepHeight: 0.5, swimHeight: 0, sizeClass: 'medium', scale: 1 });
ok(plan.kind === 'long' && plan.along === 1 && plan.feet > 0, `the four-legged body planned long, its half length ${plan.along} m, its middle ${plan.feet.toFixed(3)} m over its feet`);

/** One walk: the body at (0, ground, z(t)) facing +z, the camera `away` metres off to its side; the drawn group as the mobile places it, then tilted. */
interface Walk {
  t: number[];
  pitch: number[];
  /** The worst the ground point under the body moved by the pitch, metres. */
  feetMoved: number;
  /** The worst of the nose's rise against the pitch drawn (sin p), so the group is turned the way the pitch says. */
  noseOff: number;
}
function walk(ground: (x: number, z: number) => number, fps: number, seconds: number, z0: number, speed: number, away: (t: number) => number, known = true): Walk {
  const T = new SlopeTilt();
  const g = new THREE.Group();
  const yaw = new THREE.Quaternion();
  const feet = new THREE.Vector3();
  const nose = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const out: Walk = { t: [], pitch: [], feetMoved: 0, noseOff: 0 };
  const dt = 1 / fps;
  const n = Math.round(seconds * fps);
  for (let i = 1; i <= n; i++) {
    const t = i * dt;
    const z = z0 + speed * t;
    pos.set(0, ground(0, z), z);
    TILT_VIEW.x = away(t);
    TILT_VIEW.y = pos.y + 1.5;
    TILT_VIEW.z = z;
    TILT_VIEW.known = true;
    // The mobile's own placing: the group at the body's middle, turned to its heading (0: facing +z).
    g.position.set(pos.x, pos.y + plan.feet, pos.z);
    yaw.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0);
    g.quaternion.copy(yaw);
    // ...and its `tiltDrawn`: the ground read when the tilt says it is due (ten times a second where it is in), kept between.
    T.measure(pos);
    T.dt = dt;
    if (T.due()) {
      T.known = known;
      if (known) {
        T.ahead = ground(0, z + plan.along);
        T.behind = ground(0, z - plan.along);
      }
      T.along = plan.along;
    }
    T.feet = plan.feet;
    T.step();
    T.apply(g);
    g.updateMatrixWorld(true);
    feet.set(0, -plan.feet, 0).applyMatrix4(g.matrixWorld);
    out.feetMoved = Math.max(out.feetMoved, feet.distanceTo(pos));
    nose.set(0, 0, 1).applyQuaternion(g.quaternion);
    out.noseOff = Math.max(out.noseOff, Math.abs(nose.y - Math.sin(T.pitch)));
    out.t.push(t);
    out.pitch.push(T.pitch);
  }
  return out;
}
const FAR = () => 100;
/** The pitch at time `t` of a walk, by the nearest frame. */
const at = (w: Walk, t: number) => w.pitch[Math.max(0, Math.round(t / (w.t[1] - w.t[0])) - 1)];

// ---- 1. slopes of 10 to 40 degrees, far off ---------------------------------------------------------------------------------
for (const slope of [10, 20, 30, 40]) {
  const k = Math.tan(slope * DEG);
  const want = Math.min(slope * CROWD_TUNE.tiltShare, CROWD_TUNE.tiltMost) * DEG;
  for (const dir of [1, -1]) {
    const runs = RATES.map((fps) => walk((_x, z) => dir * k * z, fps, 4, 0, 1.5, FAR));
    const ends = runs.map((w) => w.pitch[w.pitch.length - 1]);
    ok(ends.every((p) => Math.abs(p - dir * want) < 1e-4), `1: ${dir > 0 ? 'up' : 'down'} a ${slope}-degree slope it settles nose ${dir > 0 ? 'up' : 'down'} at ${deg(Math.abs(ends[0]))} degrees at every rate (the slope times ${CROWD_TUNE.tiltShare}, held to ${CROWD_TUNE.tiltMost})`);
    ok(runs.every((w) => w.feetMoved < 1e-9 && w.noseOff < 1e-9), `1: ... the drawn group turned about the ground under the body (it moved ${Math.max(...runs.map((w) => w.feetMoved)).toExponential(1)} m), its nose ${dir > 0 ? 'risen' : 'lowered'} by the pitch`);
    // The ease from level, an exact decay: at 0.5 s the pitch is the same at every rate, the one curve.
    const tau = CROWD_TUNE.tiltEase;
    const curve = dir * want * (1 - Math.exp(-0.5 / tau));
    ok(runs.every((w) => Math.abs(at(w, 0.5) - curve) < 1e-9), `1: ... and eased in along one curve at every rate (${deg(Math.abs(at(runs[0], 0.5)))} degrees 0.5 s in at each, of ${deg(want)})`);
  }
}

// ---- 2. a crest and a ditch --------------------------------------------------------------------------------------------------
for (const [name, sign] of [['crest', -1], ['ditch', 1]] as const) {
  const k = Math.tan(20 * DEG);
  const ground = (_x: number, z: number) => sign * k * Math.abs(z);
  const asked = 20 * CROWD_TUNE.tiltShare * DEG;
  const runs = RATES.map((fps) => walk(ground, fps, 8, -6, 1.5, FAR));
  const first = runs.map((w) => at(w, 2.5));
  const last = runs.map((w) => w.pitch[w.pitch.length - 1]);
  ok(first.every((p) => Math.abs(p + sign * asked) < 1e-3) && last.every((p) => Math.abs(p - sign * asked) < 1e-3), `2: over a ${name} of 20 degrees each way it walks ${sign < 0 ? 'up' : 'down'} at ${deg(Math.abs(first[0]))} degrees and ${sign < 0 ? 'down' : 'up'} at ${deg(Math.abs(last[0]))} at every rate`);
  ok(runs.every((w) => w.pitch.every((p) => Math.abs(p) <= asked + 1e-9)), `2: ... never pitched past what the ground asks (${deg(asked)} degrees)`);
  // Through level once: the pitch crosses nought a single time, near the top (or bottom), eased.
  const crossings = runs.map((w) => w.pitch.reduce((n, p, i) => (i > 0 && Math.sign(p) !== Math.sign(w.pitch[i - 1]) && p !== 0 ? n + 1 : n), 0));
  ok(crossings.every((c) => c === 1), `2: ... through level once at every rate`);
  // The rates agree on the way: every tenth of a second, within what a frame's own sampling of the ground can differ by.
  let worst = 0;
  for (let t = 0.1; t < 7.9; t += 0.1) for (const w of runs) worst = Math.max(worst, Math.abs(at(w, t) - at(runs[RATES.indexOf(240)], t)));
  ok(worst < 1.5 * DEG, `2: ... and the rates agree on the way, every tenth of a second within ${deg(worst)} degrees of 240 fps's (the ground read ten times a second at each, a frame apart at worst)`);
  // No pop: the most it turns in a frame is the ease's own share of the ground's change.
  const most = Math.max(...runs.map((w, r) => Math.max(...w.pitch.map((p, i) => (i ? Math.abs(p - w.pitch[i - 1]) * RATES[r] : 0)))));
  ok(most < (2 * asked) / CROWD_TUNE.tiltEase, `2: ... turning at most ${deg(most)} degrees a second, under the whole swing over the ease`);
}

// ---- 3. near the camera, the band, the ground unknown ------------------------------------------------------------------------
{
  const k = Math.tan(20 * DEG);
  const near = RATES.map((fps) => walk((_x, z) => k * z, fps, 3, 0, 1.5, () => 10));
  ok(near.every((w) => w.pitch.every((p) => p === 0)), '3: within 30 m of the camera it stands exactly level, as every body always has');
  // The tilt's share over the band: nothing at 30 m, half at 35, all at 40, a smooth step between.
  const T = new SlopeTilt();
  const share = (d: number) => {
    T.dist = d;
    T.weigh();
    return T.weight;
  };
  ok(share(29.99) === 0 && share(30) === 0 && Math.abs(share(35) - 0.5) < 1e-12 && share(40) === 1 && share(60) === 1, `3: the share is nought to 30 m, half at 35 and all of it from 40 (the band ${CROWD_TUNE.tiltFrom - CROWD_TUNE.tiltBand / 2} to ${CROWD_TUNE.tiltFrom + CROWD_TUNE.tiltBand / 2} m)`);
  let mono = true;
  for (let d = 29; d < 41; d += 0.01) if (share(d + 0.01) < share(d)) mono = false;
  ok(mono, '3: ... rising all the way across it');
  // Walking in from 50 m to 20 m on the slope: it fades out with no pop at any rate.
  const inward = RATES.map((fps) => walk((_x, z) => k * z, fps, 6, 0, 1.5, (t) => 50 - 5 * t));
  const steepest = Math.max(...inward.map((w, r) => Math.max(...w.pitch.map((p, i) => (i ? Math.abs(p - w.pitch[i - 1]) * RATES[r] : 0)))));
  const full = 20 * CROWD_TUNE.tiltShare * DEG;
  ok(inward.every((w) => Math.abs(w.pitch[w.pitch.length - 1]) < 1e-3) && steepest < full / CROWD_TUNE.tiltEase, `3: walked in from 50 m to 20 m it comes level, turning at most ${deg(steepest)} degrees a second, never popping`);
  // The ground unknown (a far place nobody holds): the pitch is held where it was.
  const T2 = new SlopeTilt();
  TILT_VIEW.x = 100;
  TILT_VIEW.y = 0;
  TILT_VIEW.z = 0;
  T2.measure({ x: 0, y: 0, z: 0 });
  T2.ahead = 1;
  T2.behind = 0;
  T2.along = 1;
  T2.known = true;
  T2.dt = 1;
  T2.step();
  const held = T2.pitch;
  T2.known = false;
  for (let i = 0; i < 10; i++) T2.step();
  ok(held > 0 && T2.pitch === held, `3: where the ground is unknown the pitch is held (${deg(held)} degrees)`);
  TILT_VIEW.known = false;
  T2.measure({ x: 0, y: 0, z: 0 });
  ok(T2.weight === 0, '3: and with no camera known no body tilts at all');
}

// ---- 3b. the reads: at once when the tilt comes in, ten times a second while it stays, none where it is out ----------------
{
  const counts = RATES.map((fps) => {
    const T = new SlopeTilt();
    let reads = 0;
    let first = -1;
    for (let i = 1; i <= 3 * fps; i++) {
      T.dist = i <= fps ? 10 : 100;
      T.weigh();
      T.dt = 1 / fps;
      if (T.due()) {
        reads++;
        if (first < 0) first = i;
      }
    }
    return { reads, first: first - fps };
  });
  ok(counts.every((c) => c.first === 1 && Math.abs(c.reads - 2 / TILT_READ_EVERY) <= 1), `3b: no read in the first second (near), the first the frame it comes in, then ${counts.map((c) => c.reads).join(', ')} reads over the next two seconds at 30, 60, 144 and 240 fps`);
  const T = new SlopeTilt();
  T.dist = 100;
  T.weigh();
  T.dt = 0.05;
  T.due();
  T.known = true;
  T.dist = 10;
  T.weigh();
  ok(!T.due() && !T.known, '3b: ... and going out forgets what it read, so the next time in reads afresh');
}

// ---- 4. the dials --------------------------------------------------------------------------------------------------------------
{
  const dials = CROWD_DIALS.groups.flatMap((g) => g.dials);
  const keys = ['tiltShare', 'tiltMost', 'tiltFrom', 'tiltBand', 'tiltEase'];
  ok(keys.every((k) => dials.some((d) => d.key === `tune.${k}`)), "4: the share, the most, the distance, its band and the ease are each a dial of the crowd's");
  ok(SHIPPED.tiltShare === 0.85 && SHIPPED.tiltMost === 25 && SHIPPED.tiltFrom === 35 && SHIPPED.tiltBand === 10 && SHIPPED.tiltEase === 0.25, '4: starting at 0.85 (the hover vehicles\' own share), 25 degrees, 35 m over a 10 m band, and 0.25 s');
  const d = dials.find((x) => x.key === 'tune.tiltMost')!;
  if (d.kind === 'number') d.set(18);
  const w1 = tuneCrowd({ tiltShare: 3 });
  ok(CROWD_TUNE.tiltMost === 18 && CROWD_TUNE.tiltShare === 1 && w1.length === 1, `4: a dial sets the table through \`tuneCrowd\`, and a share past its range is held to it and said (${w1[0]})`);
  tuneCrowd(SHIPPED);
}

// ---- 5. the game's glue --------------------------------------------------------------------------------------------------------
{
  const src = (p: string) => readFileSync(fileURLToPath(new URL(`../../../src/${p}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
  const mobile = src('world/mobiles/mobile.ts');
  ok(mobile.includes("this.tilt = spawn.hierarchy === 'creature_base' && !this.humanoid && !this.flyer && !this.hologram ? new SlopeTilt() : null;"), '5: a mobile tilts only on the creature skeleton, and never a person, a flyer or a hologram');
  ok((mobile.match(/if \(this\.liftLagY !== 0 \|\| this\.liftLagZ !== 0\) this\.easeLift\(dt\);\n    if \(this\.tilt\) this\.tiltDrawn\(dt\);/g) ?? []).length === 2, '5: ... its own and a driven one alike, after the group is placed and turned');
  const drawn = mobile.slice(mobile.indexOf('  private tiltDrawn(dt: number): void {'), mobile.indexOf('  /** No lag at all'));
  ok(drawn.includes('T.apply(this.group);') && !/this\.body\./.test(drawn) && drawn.includes('if (this.inside || this.swimming) T.weight = 0;'), '5: ... the drawing only (its locked body never touched), outdoors and out of the water');
  ok(drawn.includes('T.dt = dt;\n    if (T.due()) {') && (drawn.match(/groundUnder\(/g) ?? []).length === 2, `5: ... its two ground reads made only when the tilt says they are due, every ${TILT_READ_EVERY} s where it is in (this suite's walks read the same way)`);
  ok(/\.lockRotations\(\)/.test(mobile), "5: ... and its body's rotation is still locked");
  ok(mobile.includes('this.tilt?.reset();'), '5: ... level again wherever it is stood anew');
  const creatures = src('world/creatures.ts');
  ok(creatures.includes('this.group.quaternion.set(r.x, r.y, r.z, r.w);\n    this.tiltDrawn(dt, terrain);') && creatures.includes('    T.dt = dt;\n    if (T.due()) {'), "5: the older creatures tilt their drawn group after copying their body's turn, their ground read when due too");
  const vehicle = src('vehicles/vehicle.ts');
  ok(vehicle.includes('this.tilt = spec.animal ? new SlopeTilt() : null;') && vehicle.includes('this.group.quaternion.copy(q);\n    if (this.tilt) this.tiltDrawn(dt, ground, grounded);') && vehicle.includes('    if (T.due() && ground) {'), '5: an animal mount tilts its drawn hull, a machine never (its springs already tip it), its ground read when due');
  const vDrawn = vehicle.slice(vehicle.indexOf('  private tiltDrawn('), vehicle.indexOf('T.apply(this.group);', vehicle.indexOf('  private tiltDrawn(')));
  ok(!/body\.set|this\.body\./.test(vDrawn), "5: ... its body left as it was");
  const main = src('main.ts');
  ok(main.includes('this.remotes.cameraAt.copy(this.cam.camera.position);\n    // The movement pass\'s wave 0f') && main.includes('TILT_VIEW.known = true;'), '5: the camera written for it once a frame, beside the peers\' own copy');
  const wire = (dir: string) => readdirSync(fileURLToPath(new URL(`../../../${dir}`, import.meta.url))).filter((f) => /\.(ts|mjs)$/.test(f)).map((f) => readFileSync(fileURLToPath(new URL(`../../../${dir}/${f}`, import.meta.url)), 'utf8'));
  ok([...wire('src/net'), ...wire('server')].every((t) => !/slopeTilt|SlopeTilt|TILT_VIEW/.test(t)), '5: nothing of it on the wire: no module of the network or the server reads it');
}

console.log(`slopeTilt: ${checks} checks passed`);
