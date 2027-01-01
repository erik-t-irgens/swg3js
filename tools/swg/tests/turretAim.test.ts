// A manned turret (src/space/turretAim.ts): the aim held on the world while the ship turns under it, stopped at the edge of its
// reach and carried on from there, its own up on top and underneath, and gunners of three skills against a passing fighter.
// Made-up numbers only: nothing from the client's files.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GUNNERS, ON_TOP, TURRET_MOUNT, UNDER, leastAt, newGunner, newTurret, reaches, stepGunner, stepTurret, tipFor, turnAim, type Seen, type TurretMount } from '../../../src/space/turretAim.ts';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const DEG = Math.PI / 180;
const vec = (v: { x: number; y: number; z: number }): THREE.Vector3 => new THREE.Vector3(v.x, v.y, v.z);
const quat = (q: { x: number; y: number; z: number; w: number }): THREE.Quaternion => new THREE.Quaternion(q.x, q.y, q.z, q.w);
const O = { x: 0, y: 0, z: 0 };
const mount = (under: boolean): TurretMount => ({ at: { x: 0, y: under ? -2 : 2, z: -4 }, turn: under ? UNDER : ON_TOP, ...TURRET_MOUNT, lifts: [{ at: 0, wide: 26, by: 12 }] });

for (const under of [false, true]) {
  const m = mount(under);
  const t = newTurret();
  const q = new THREE.Quaternion();
  const name = under ? 'the belly gun' : 'the top gun';
  stepTurret(t, m, O, q, 1 / 60);
  ok(vec(t.up).dot(new THREE.Vector3(0, under ? -1 : 1, 0)) > 0.9, `${name}'s up is the turret's own`);
  const s = new THREE.Vector3(1, under ? -0.05 : 0.05, 0).normalize();
  Object.assign(t.aim, { x: s.x, y: s.y, z: s.z });
  const spin = new THREE.Quaternion();
  const axis = new THREE.Vector3(0.25, 1, 0.5).normalize();
  let drift = 0;
  let past = 0;
  let edges = 0;
  let jump = 0;
  let upOff = 0;
  let was = vec(t.aim);
  for (let k = 0; k < 60 * 20; k++) {
    axis.applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.004);
    q.premultiply(spin.setFromAxisAngle(axis, 0.6 / 60)).normalize();
    stepTurret(t, m, O, q, 1 / 60);
    const now = vec(t.aim);
    const step = now.angleTo(was) / DEG;
    const l = now.clone().applyQuaternion(quat(t.base).invert());
    const el = Math.asin(l.y);
    const low = leastAt(m, Math.atan2(l.x, l.z));
    past = Math.max(past, (low - el) / DEG, (el - m.highDeg * DEG) / DEG);
    if (t.edge === 1) edges++;
    else drift = Math.max(drift, step);
    jump = Math.max(jump, step);
    was = now;
    const out = new THREE.Vector3(0, 1, 0).applyQuaternion(quat(t.base));
    const want = out.clone().addScaledVector(now, -out.dot(now));
    if (want.length() > 0.5) upOff = Math.max(upOff, want.normalize().angleTo(vec(t.up)) / DEG);
  }
  ok(drift < 1e-6 && edges > 0, `${name} stays aimed at the same place in the world while the ship turns under it (it moved ${drift.toFixed(6)} degrees)`);
  ok(past < 1e-6 && jump < 2, `it stops at the edge of its reach and never jumps (${edges} frames at the edge, ${jump.toFixed(2)} degrees in a frame at the most)`);
  ok(upOff < 0.01, 'and its view stays square to its own up');
  const a = vec(t.aim);
  const right = vec(t.aim).cross(vec(t.up));
  const over = vec(t.up);
  Object.assign(t.aim, vec({ x: 0.5, y: under ? -0.6 : 0.6, z: 0.5 }).normalize().applyQuaternion(q));
  stepTurret(t, m, O, q, 1 / 60);
  a.copy(vec(t.aim));
  right.copy(vec(t.aim)).cross(vec(t.up));
  over.copy(vec(t.up));
  turnAim(t, 0.02, -0.01);
  const d = vec(t.aim).sub(a);
  ok(Math.abs(d.dot(right) - 0.02) < 1e-3 && Math.abs(d.dot(over) - 0.01) < 1e-3, `the mouse to the right is right on its screen, and up is up`);
}
{
  const m = mount(false);
  const t = newTurret();
  const q = new THREE.Quaternion();
  stepTurret(t, m, O, q, 1 / 60);
  ok(reaches(t, m, { x: 1, y: 0.2, z: 0 }) && !reaches(t, m, { x: 1, y: -0.4, z: 0 }), 'it knows what it can reach');
  ok(!reaches(t, m, { x: 0, y: 0.03, z: 1 }) && reaches(t, m, { x: 1, y: 0.03, z: 0 }), 'and lifts over what stands on the hull');
  const a = vec(t.aim);
  for (let k = 0; k < 60; k++) stepTurret(t, m, O, q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.01)), 1 / 60, true);
  ok(Math.abs(vec(t.aim).angleTo(a) - 0.6 * Math.cos(Math.asin(a.y))) < 0.03, 'asked to, it turns with the ship instead');
  const b = newTurret();
  stepTurret(b, mount(true), O, new THREE.Quaternion(), 1 / 60);
  const t2 = newTurret();
  stepTurret(t2, m, O, new THREE.Quaternion(), 1 / 60);
  const toRight = { x: -300, y: 0, z: 0 };
  ok(tipFor(t2, toRight, { x: 1, y: 0, z: 0 }) > 0.5 && tipFor(b, toRight, { x: 1, y: 0, z: 0 }) < -0.5, 'a pilot tips the top toward a target for the top gun, and the belly for the belly gun');
  const slow = { ...m, slewDeg: 30 };
  const c = newTurret();
  stepTurret(c, slow, O, new THREE.Quaternion(), 1 / 60);
  const g = vec(c.gun);
  turnAim(c, 1, 0);
  for (let k = 0; k < 60; k++) stepTurret(c, slow, O, new THREE.Quaternion(), 1 / 60);
  ok(Math.abs(vec(c.gun).angleTo(g) / DEG - 30) < 4, 'a heavy gun follows its gunner no faster than it can go');
}
{
  // A fighter going by, over and over: the better the gunner, the more of the burst goes home.
  const score = (skill: keyof typeof GUNNERS): { hits: number; shots: number } => {
    let seed = 11;
    const r = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const m = mount(false);
    const t = newTurret();
    const g = newGunner();
    const q = new THREE.Quaternion();
    const foe: Seen = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, acc: { x: 0, y: 0, z: 0 }, nose: { x: 0, y: 0, z: 1 } };
    const bolts: { p: THREE.Vector3; v: THREE.Vector3; left: number }[] = [];
    let hits = 0;
    let shots = 0;
    let next = 0;
    const dt = 1 / 60;
    for (let k = 0; k < 60 * 120; k++) {
      const s = k * dt;
      const w = 0.33;
      const R = 290;
      const at = new THREE.Vector3(Math.cos(w * s) * R, 120 + 40 * Math.sin(0.5 * s), Math.sin(w * s) * R);
      Object.assign(foe.pos, { x: at.x, y: at.y, z: at.z });
      Object.assign(foe.vel, { x: -Math.sin(w * s) * R * w, y: 20 * Math.cos(0.5 * s), z: Math.cos(w * s) * R * w });
      Object.assign(foe.acc, { x: -Math.cos(w * s) * R * w * w, y: -10 * Math.sin(0.5 * s), z: -Math.sin(w * s) * R * w * w });
      Object.assign(foe.nose, vec(foe.vel).normalize());
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.5 * Math.sin(s * 0.4));
      const fire = stepGunner(g, GUNNERS[skill], t, m, [foe], null, O, 600, 512, dt, r);
      stepTurret(t, m, O, q, dt);
      next -= dt;
      if (fire && next <= 0) {
        next = 0.24;
        shots++;
        bolts.push({ p: vec(t.pivot), v: vec(t.gun).multiplyScalar(600), left: 0.85 });
      }
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i];
        const to = at.clone().sub(b.p);
        const along = Math.max(0, Math.min(1, to.dot(b.v) / (600 * 600 * dt)));
        if (to.addScaledVector(b.v, -along * dt).length() < 4.5) {
          hits++;
          bolts.splice(i, 1);
        } else if ((b.left -= dt) <= 0) bolts.splice(i, 1);
        else b.p.addScaledVector(b.v, dt);
      }
    }
    return { hits, shots };
  };
  const [a, b, c] = (['rookie', 'good', 'ace'] as const).map(score);
  const share = (s: { hits: number; shots: number }): number => s.hits / Math.max(1, s.shots);
  ok(a.shots > 20 && share(a) < share(b) && share(b) < share(c), `a rookie, a good gunner and an ace on a passing fighter: ${[a, b, c].map((s) => `${Math.round(share(s) * 100)}% of ${s.shots}`).join(', ')} hit`);
  ok(share(a) > 0.01 && share(a) < 0.4, 'and a rookie mostly misses');
}
console.log(`\nall ${checks} checks passed`);
