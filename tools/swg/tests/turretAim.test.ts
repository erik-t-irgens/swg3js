// A manned turret (src/space/turretAim.ts): the aim held on the world while the ship turns under it, stopped at the edge of its
// reach and carried on from there, its own up on top and underneath, the ends of a turn that doesn't go all the way round, what
// its own ship leaves it (src/space/turretRim.ts, held to rays through the same hull), and gunners of three skills against a
// passing fighter, whom they pick and what they do with nobody there. Made-up numbers only: nothing from the client's files.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GUNNERS, ON_TOP, RIM, TURRET_MOUNT, TurretMount, UNDER, handsDown, keepClear, leastAt, newGunner, newTurret, reaches, stepGunnerOf, stepTurret, tipFor, turnAim, type Gunner, type GunnerSkill, type Seen, type Sights, type Turret, type TurretReach } from '../../../src/space/turretAim.ts';
import { aroundGun, newRim, rimOf } from '../../../src/space/turretRim.ts';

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
const bare = (under: boolean, over: Partial<TurretReach> = {}): TurretMount => new TurretMount({ x: 0, y: under ? -2 : 2, z: -4 }, under ? UNDER : ON_TOP, { ...TURRET_MOUNT, ...over });
/** One with something on its own ship ahead of it: six degrees up at the middle of it, falling away to each side. */
const mount = (under: boolean, over: Partial<TurretReach> = {}): TurretMount => {
  const m = bare(under, over);
  m.rim = Float64Array.from({ length: RIM }, (_, i) => {
    const az = ((((i * 360) / RIM + 180) % 360) - 180) / 26;
    return (-6 + 12 * Math.exp(-az * az)) * DEG;
  });
  return m;
};
const seen = (x: number, y: number, z: number, over: Partial<Seen> = {}): Seen => ({ pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 }, acc: { x: 0, y: 0, z: 0 }, nose: { x: 0, y: 0, z: 1 }, foe: true, yours: false, ...over });
const sights = (...list: Seen[]): Sights => ({ list, n: list.length });
const hands = (g: Gunner, skill: GunnerSkill, t: Turret, m: TurretMount, who: Sights, theirs: Seen | null = null, dt = 1 / 60): boolean => {
  g.now.dt = dt;
  g.now.bolt = 600;
  g.now.range = 512;
  return stepGunnerOf(g, skill, t, m, who, theirs, O);
};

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
  let gunPast = 0;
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
    gunPast = Math.max(gunPast, (leastAt(m, t.az) - t.el) / DEG);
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
  ok(gunPast < 1e-9, 'the gun on its way after the aim never goes under what its ship leaves it either');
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
  const slow = mount(false, { slewDeg: 30 });
  const c = newTurret();
  stepTurret(c, slow, O, new THREE.Quaternion(), 1 / 60);
  const g = vec(c.gun);
  turnAim(c, 1, 0);
  for (let k = 0; k < 60; k++) stepTurret(c, slow, O, new THREE.Quaternion(), 1 / 60);
  ok(Math.abs(vec(c.gun).angleTo(g) / DEG - 30) < 4, 'a heavy gun follows its gunner no faster than it can go');
}
// ------------------------------------------------------------------------------------------ a turn that has an end
{
  const IDLE = new THREE.Quaternion();
  const at = (t: Turret, az: number, el = 0.2): void => {
    Object.assign(t.aim, { x: Math.sin(az * DEG) * Math.cos(el), y: Math.sin(el), z: Math.cos(az * DEG) * Math.cos(el) });
  };
  const bearing = (v: { x: number; z: number }): number => Math.atan2(v.x, v.z) / DEG;
  const m = bare(false, { fromDeg: -45, toDeg: 45 });
  const t = newTurret();
  stepTurret(t, m, O, IDLE, 1 / 60);
  at(t, 80);
  for (let k = 0; k < 60; k++) stepTurret(t, m, O, IDLE, 1 / 60);
  ok(Math.abs(bearing(t.aim) - 45) < 1e-6 && Math.abs(bearing(t.gun) - 45) < 0.01 && t.edge === 0 && t.stop === '', 'a gun that turns forty-five degrees to each side stops there, aim and gun alike');
  at(t, 80);
  stepTurret(t, m, O, IDLE, 1 / 60);
  ok(t.edge === 1 && t.stop === 'side', 'and says that it is the end of its turn that holds it');
  at(t, 10, -0.4);
  stepTurret(t, m, O, IDLE, 1 / 60);
  const low = t.stop;
  at(t, 10, 1.56);
  stepTurret(t, m, O, IDLE, 1 / 60);
  ok(low === 'low' && t.stop === 'high', 'as it says it of the hull under it and of its greatest angle');
  ok(reaches(t, m, { x: 0.5, y: 0.2, z: 1 }) && !reaches(t, m, { x: 1, y: 0.2, z: 0.5 }) && !reaches(t, m, { x: 0, y: 0.2, z: -1 }), 'it knows that it can not reach past the end');
  // Round by the back: from seventy to two hundred and ninety, as one of a Y-8's. Across its shut front it has to go the long way.
  const b = bare(false, { fromDeg: 70, toDeg: 290 });
  const r = newTurret();
  stepTurret(r, b, O, IDLE, 1 / 60);
  ok(Math.abs(Math.abs(bearing(r.aim)) - 70) < 1e-6 && reaches(r, b, { x: 0, y: 0.2, z: -1 }) && !reaches(r, b, { x: 0, y: 0.2, z: 1 }), 'one that turns from seventy to two hundred and ninety looks behind and not ahead');
  at(r, 75);
  for (let k = 0; k < 90; k++) stepTurret(r, b, O, IDLE, 1 / 60);
  at(r, -75);
  let least = 180;
  let back = false;
  for (let k = 0; k < 120; k++) {
    stepTurret(r, b, O, IDLE, 1 / 60);
    least = Math.min(least, Math.abs(bearing(r.gun)));
    if (Math.abs(bearing(r.gun)) > 175) back = true;
  }
  ok(least > 69.9 && back && Math.abs(bearing(r.gun) + 75) < 0.1, 'and sent from one end to the other it goes round by the back, never across what it may not point at');
}
// ------------------------------------------------------------------------------------------ what its own ship leaves it
{
  // A hull of our own round a gun: a deck that falls away, a bridge ahead to the left, a fin right behind.
  const hull = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(9, 14, 1.5, 24, 1));
  deck.position.y = -1.75;
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(3, 2.4, 4));
  bridge.position.set(5, 0.2, 7);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5, 4));
  fin.position.set(0, 1.5, -8);
  hull.add(deck, bridge, fin);
  hull.updateMatrixWorld(true);
  const work = newRim(0.4, 1);
  for (const o of hull.children as THREE.Mesh[]) {
    const at = o.geometry.getAttribute('position').array;
    const index = o.geometry.getIndex()!.array;
    // In two portions, as the game has it with a breath between.
    const half = Math.floor(index.length / 6) * 3;
    aroundGun(work, at, index, o.matrixWorld.elements, 0, half);
    aroundGun(work, at, index, o.matrixWorld.elements, half, index.length);
  }
  const m = bare(false);
  m.rim = rimOf(work);
  const ray = new THREE.Raycaster();
  let through = 0;
  let over = 0;
  let looks = 0;
  for (let az = -180; az < 180; az += 1.5) {
    const way = (el: number): THREE.Vector3 => new THREE.Vector3(Math.sin(az * DEG) * Math.cos(el), Math.sin(el), Math.cos(az * DEG) * Math.cos(el));
    const least = leastAt(m, az * DEG);
    for (const side of [-0.25, 0.25]) {
      // From where the barrels are, a little to each side of the gun's middle.
      const d = way(least);
      ray.set(new THREE.Vector3(Math.cos(az * DEG) * side, 0, -Math.sin(az * DEG) * side), d);
      looks++;
      if (ray.intersectObjects(hull.children).length) through++;
    }
    // And how much it gives away: the lowest that is clear by a ray from the middle.
    let low = -6 * DEG;
    while (low < 1.5) {
      ray.set(new THREE.Vector3(), way(low));
      if (!ray.intersectObjects(hull.children).length) break;
      low += 0.25 * DEG;
    }
    over += Math.sin(least) - Math.sin(low);
  }
  ok(through === 0, `at the least angle it is left, no shot from either barrel meets its own ship (${looks} looks round it)`);
  ok(leastAt(m, 35 * DEG) > 5 * DEG && leastAt(m, 180 * DEG) > 25 * DEG && leastAt(m, 90 * DEG) < -2 * DEG, `the bridge lifts it ${(leastAt(m, 35 * DEG) / DEG).toFixed(0)} degrees, the fin ${(leastAt(m, Math.PI) / DEG).toFixed(0)}, and out to the side it goes ${(-leastAt(m, 90 * DEG) / DEG).toFixed(0)} under level`);
  const lost = (100 * over) / 240 / (1 + Math.sin(6 * DEG));
  ok(lost > 0 && lost < 8, `what it gives up to be sure of that is ${lost.toFixed(1)} hundredths of the sky it could have`);
  const t = newTurret();
  stepTurret(t, m, O, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.3), 1 / 60);
  const low = new THREE.Vector3(0, 0.1, -1).normalize().applyQuaternion(quat(t.base));
  const lifted = keepClear(t, m, { x: low.x, y: low.y, z: low.z });
  const l = vec(lifted).applyQuaternion(quat(t.base).invert());
  ok(Math.abs(Math.asin(l.y) - leastAt(m, Math.PI)) < 1e-9 && Math.abs(Math.abs(Math.atan2(l.x, l.z)) - Math.PI) < 1e-9, 'a shot asked for through the fin is lifted over it and goes the same way round');
  const free = new THREE.Vector3(1, 0.3, 0).normalize().applyQuaternion(quat(t.base));
  ok(vec(keepClear(t, m, { x: free.x, y: free.y, z: free.z })).distanceTo(free) === 0, 'and one that is clear is left as it is');
}
// ------------------------------------------------------------------------------------------ whom a gunner picks
{
  const m = bare(false);
  const IDLE = new THREE.Quaternion();
  const on = (who: Sights, theirs: Seen | null = null, seconds = 1.5): Seen | null => {
    const t = newTurret();
    const g = newGunner(5);
    stepTurret(t, m, O, IDLE, 1 / 60);
    for (let k = 0; k < seconds * 60; k++) {
      hands(g, GUNNERS.good, t, m, who, theirs);
      stepTurret(t, m, O, IDLE, 1 / 60);
    }
    return g.on;
  };
  const near = seen(0, 40, 150);
  const far = seen(60, 60, 400);
  ok(on(sights(near, far)) === near, 'a gunner takes the one that is near and ahead of them');
  ok(on(sights({ ...near, foe: false } as Seen, far)) === far, 'never one that is no enemy');
  const yours = { ...near, yours: true };
  ok(on(sights(yours, far)) === far && on(sights(yours)) === yours, 'yours they leave to you where there is another, and take where there is none');
  ok(on(sights(near, seen(30, 40, 160)), near) !== near, "and the other gunner's, where the next is as good");
  ok(on(sights(seen(0, -80, 150))) === null && on(sights(seen(0, 60, 1200))) === null, 'nobody they can not point at, and nobody far out of range');
  const t = newTurret();
  const g = newGunner(9);
  const q = new THREE.Quaternion();
  stepTurret(t, m, O, q, 1 / 60);
  let most = 0;
  let fired = 0;
  let quick = 0;
  let was = vec(t.aim);
  for (let k = 0; k < 60 * 20; k++) {
    if (hands(g, GUNNERS.good, t, m, sights())) fired++;
    stepTurret(t, m, O, q, 1 / 60);
    const now = vec(t.aim);
    quick = Math.max(quick, now.angleTo(was) * 60 / DEG);
    was = now;
    most = Math.max(most, now.angleTo(new THREE.Vector3(0, 0.15, 1).normalize()) / DEG);
  }
  ok(fired === 0 && most > 60 && quick < 90, `with nobody there they look about, ${most.toFixed(0)} degrees round in twenty seconds and never faster than ${quick.toFixed(0)} a second, and shoot at nothing`);
  g.on = near;
  g.burst = 1;
  handsDown(g);
  ok(g.on === null && g.burst === 0 && g.count === 0, 'hands off the gun, they remember nobody');
}
{
  // A fighter going by, over and over: the better the gunner, the more of the burst goes home.
  const score = (skill: keyof typeof GUNNERS): { hits: number; shots: number } => {
    const m = mount(false);
    const t = newTurret();
    const g = newGunner(11);
    const q = new THREE.Quaternion();
    const foe = seen(0, 0, 0);
    const who = sights(foe);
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
      const fire = hands(g, GUNNERS[skill], t, m, who);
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
  const [a, b, c, d] = (['rookie', 'good', 'ace', 'machine'] as const).map(score);
  const share = (s: { hits: number; shots: number }): number => s.hits / Math.max(1, s.shots);
  ok(a.shots > 20 && share(a) < share(b) && share(b) < share(c), `a rookie, a good gunner and an ace on a passing fighter: ${[a, b, c].map((s) => `${Math.round(share(s) * 100)}% of ${s.shots}`).join(', ')} hit`);
  ok(share(a) > 0.01 && share(a) < 0.4 && share(d) >= share(c), 'and a rookie mostly misses, and a machine is no worse than the best of them');
}
console.log(`\nall ${checks} checks passed`);
