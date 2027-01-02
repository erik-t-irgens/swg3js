// The guns of a real ship, turned and fired (src/space/shipGunners.ts over src/vehicles/turretParts.ts): both YT-1300s out of the
// player's own pack, put together by the game's own garage, each gun asked where it points, what it reaches and whether its shots
// clear the ship, with the ship rolling under it; you at a gun, computers at both, your trigger calling them from the controls;
// a part knocked down, a refit, and the switch off, which leaves the ship firing as it always did. Without a pack only what is read
// of the game's text is checked.
//
// Run: node tools/swg/tests/shipGunners.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { Physics } from '../../../src/core/physics.ts';
import { CONTROLS, SHIP_GUNS, tuneShipGuns } from '../../../src/space/gunSeats.ts';
import { ThirdPersonCamera } from '../../../src/core/camera.ts';
import type { Input } from '../../../src/core/input.ts';
import { SHIP_FLIGHT, markAtNose, moveMark, newShipHand } from '../../../src/space/shipHand.ts';
import { ShipGunners, keysUp, type ShipGun, type SightShip } from '../../../src/space/shipGunners.ts';
import { leastAt, reaches, stepTurretOf } from '../../../src/space/turretAim.ts';
import { platesByPart } from '../../../src/vehicles/hullShapes.ts';
import type { DriveInput, Vehicle } from '../../../src/vehicles/vehicle.ts';
import { HAVE_SHIPS, ROOT, Yard, dice, freighter, quiet, realGarage } from './hullYard.ts';

await Physics.create();
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const DEG = Math.PI / 180;
const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const src = (path: string): string => readFileSync(`${ROOT}/${path}`, 'utf8').replace(/\r\n/g, '\n');
const was = SHIP_FLIGHT.handling;
SHIP_FLIGHT.handling = 'mark';

/** A ship to shoot at: a place, a way it goes. */
class Foe implements SightShip {
  readonly group = new THREE.Object3D();
  readonly vel = V();
  constructor(x: number, y: number, z: number) {
    this.group.position.set(x, y, z);
  }
  middle(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.group.position);
  }
  going(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.vel);
  }
}
// ------------------------------------------------------------------------------------------ nobody at the controls
for (const space of [false, true])
  for (const byMark of [true, false]) {
    const yard = new Yard(0);
    const v = yard.put(freighter());
    v.space = space;
    v.body.setTranslation({ x: 0, y: 900, z: 0 }, true);
    v.pos.set(0, 900, 0);
    v.launch(70);
    const hand = newShipHand();
    markAtNose(hand, v.attitude);
    const d: DriveInput = { throttle: 1, steer: 0, heading: null, boost: false, hop: false, up: false, down: false, stickX: 0, stickY: 0 };
    if (byMark) d.hand = hand;
    // Flown in a turn and a climb, and then left in the middle of it.
    for (let i = 0; i < 180; i++) {
      if (byMark) moveMark(hand, 0.012, -0.003, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
      else {
        d.stickX = 0.5;
        d.stickY = -0.1;
      }
      yard.step(d);
    }
    d.boost = d.up = true;
    d.pull = 1;
    keysUp(d);
    d.stickX = d.stickY = 0;
    markAtNose(hand, v.attitude);
    const speed = v.cruise;
    yard.run(6, d);
    const way = v.going(V()).normalize();
    yard.run(20, d);
    const went = v.going(V());
    ok(v.cruise > speed * 0.85 && v.cruise < v.spec.maxSpeed * (space ? 2 : 1) * 1.001 && went.normalize().angleTo(way) / DEG < 5, `left in a turn ${space ? 'in space' : 'over a world'}, ${byMark ? 'flown by pointing' : 'by the old flight'}, a ship goes straight on with nobody at its keys, at what its throttle was left at: from ${speed.toFixed(0)} to ${v.cruise.toFixed(0)} m/s, ${(went.angleTo(way) / DEG).toFixed(1)} degrees off its course`);
    yard.free();
  }

interface Shot { gun: number; from: THREE.Vector3; way: THREE.Vector3; at: number }

if (HAVE_SHIPS) {
  const garage = await realGarage();
  const { ShipContacts } = (await import(pathToFileURL(`${ROOT}/src/space/contacts.ts`).href)) as typeof import('../../../src/space/contacts.ts');
  const build = async (id: string): Promise<Vehicle> => {
    const v = await quiet(() => garage.spawn(garage.find(id), Physics.local(0), new THREE.Scene(), 0, 0, 0, 0));
    new ShipContacts({ place: () => null, remove() {} } as never, { bolts: [], fire() {} } as never, () => null, () => garage as never).adopt(v, { faction: 'neutral' });
    v.airborne = true;
    return v;
  };
  /** A ship with its guns, run a frame at a time as the game does: the hull and the others put where `move` says, and then the guns' step. */
  const crewOf = async (v: Vehicle, droid: string | null = null) => {
    const shots: Shot[] = [];
    const said: string[] = [];
    const c = new ShipGunners();
    const clock = { t: 0 };
    c.breath = () => Promise.resolve();
    c.say = (w) => said.push(w);
    c.shoot = (gun, from, way) => shots.push({ gun, from: from.clone(), way: way.clone(), at: clock.t });
    if (v.fit) v.fit.droid = droid;
    c.aboard(v);
    // (The same luck every run.)
    c.guns.forEach((g, i) => (g.gunner.luck[0] = 5 + i));
    for (let i = 0; i < 400 && c.guns.some((g) => g.parts.mount.rim === null); i++) await Promise.resolve();
    const foes: { ship: Foe; foe: boolean; yours: boolean }[] = [];
    const frame = (dt = 1 / 60, move?: () => void): void => {
      c.ask.dt = dt;
      move?.();
      c.look();
      for (const f of foes) c.see(f.ship, f.foe, f.yours);
      c.step();
      c.ask.right = c.ask.down = 0;
      c.ask.next = false;
      clock.t += dt;
    };
    return { c, v, shots, said, foes, frame, clock };
  };
  /** Where the model's own barrel ends, and which way it points. */
  const barrel = (v: Vehicle, g: ShipGun, k: number): { at: THREE.Vector3; way: THREE.Vector3 } => {
    const n = v.guns[g.parts.barrels[k].gun].node!;
    return { at: n.getWorldPosition(V()), way: V(0, 0, 1).applyQuaternion(n.getWorldQuaternion(new THREE.Quaternion())) };
  };
  const vec = (a: { x: number; y: number; z: number }): THREE.Vector3 => V(a.x, a.y, a.z);

  for (const id of ['yt1300', 'yt1300_decorated_01']) {
    const v = await build(id);
    const rest = v.guns.map((g) => {
      v.group.updateMatrixWorld(true);
      return { at: v.muzzle(g, V(), V()).clone(), way: (() => { const d = V(); v.muzzle(g, V(), d); return d; })() };
    });
    const k = await crewOf(v);
    const { c, frame } = k;
    ok(c.guns.map((g) => `${g.parts.name} ${g.parts.slot} ${g.parts.barrels.length}`).join() === 'Top gun weapon_0 4,Belly gun weapon_1 4', `${id}: a top gun and a belly gun, each with its slot and its four barrels`);
    ok(c.guns.every((g) => g.parts.body !== null && g.parts.mount.rim !== null) && vec(c.guns[0].turret.up).y === 1, 'each with a part that turns, one that tilts on it and a table of its own ship');

    // ---- the view from behind: never in the hull, and the gun on the screen while it is aimed over the deck
    {
      const cam = new ThirdPersonCamera(1.6);
      frame();
      const meshes: THREE.Object3D[] = [];
      v.group.updateMatrixWorld(true);
      v.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.visible) meshes.push(o);
      });
      for (const m of meshes) for (const mat of [(m as THREE.Mesh).material].flat()) mat.side = THREE.DoubleSide;
      const ray = new THREE.Raycaster();
      let under = 0;
      let seen = 0;
      let level = 0;
      let nearest = Infinity;
      let n = 0;
      for (const g of c.guns)
        for (let a = 0; a < 24; a++)
          for (const up of [2, 12, 30, 60])
            for (const notches of [1, 6, 12, 20]) {
              const t = g.turret;
              const az = (a * Math.PI) / 12;
              const el = Math.max(leastAt(g.parts.mount, az), 0) + up * DEG;
              const base = t.base as THREE.Quaternion;
              const way = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).applyQuaternion(base);
              const out = V(0, 1, 0).applyQuaternion(base);
              const x = out.clone().cross(way).normalize();
              const frame = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, way.clone().cross(x), way));
              const wheel = { wheel: -20 } as unknown as Input;
              cam.gunned(wheel, 5, frame, V(), vec(t.pivot), out, { heading: 0, back: SHIP_GUNS.back, over: SHIP_GUNS.over, rise: 0 });
              for (let k = 0; k < notches; k++) {
                wheel.wheel = 1;
                cam.gunned(wheel, 5, frame, V(), vec(t.pivot), out, { heading: 0, back: SHIP_GUNS.back, over: SHIP_GUNS.over, rise: 0 });
              }
              cam.gunned(wheel, 5, frame, V(), vec(t.pivot), out, { heading: 0, back: SHIP_GUNS.back, over: SHIP_GUNS.over, rise: leastAt(g.parts.mount, az + Math.PI) });
              const at = cam.camera.position;
              n++;
              nearest = Math.min(nearest, at.distanceTo(vec(t.pivot)));
              // From in the hull something of it is over the eye.
              ray.set(at, out);
              if (ray.intersectObjects(meshes, false).length) under++;
              if (up > 12) continue;
              level++;
              cam.camera.updateMatrixWorld(true);
              const p = vec(t.pivot).project(cam.camera);
              if (Math.abs(p.y) < 0.95 && Math.abs(p.x) < 0.2) seen++;
            }
      ok(under === 0 && nearest > 1.5, `${n} looks from behind the guns, all round, near and far: never from inside the hull, and never nearer than ${nearest.toFixed(1)} m`);
      ok(seen > level * 0.9, `and aimed over the deck the gun is on the screen in ${seen} of ${level}`);
      ok(!cam.firstPerson && !cam.gunInside, 'which is a view from outside');
    }

    // ---- where it points, by the model's own parts
    const r = dice(3);
    let off = 0;
    let apart = 0;
    let moved = 0;
    const plates = [...platesByPart(v.group)].flatMap(([, l]) => l);
    for (let n = 0; n < 60; n++) {
      for (const g of c.guns) {
        const az = (r() - 0.5) * 2 * Math.PI;
        const el = leastAt(g.parts.mount, az) + r() * (80 * DEG - leastAt(g.parts.mount, az));
        const way = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).applyQuaternion(g.turret.base as THREE.Quaternion);
        Object.assign(g.turret.aim, { x: way.x, y: way.y, z: way.z });
      }
      // The ship rolls and pitches meanwhile, and goes its way.
      v.group.quaternion.setFromEuler(new THREE.Euler((r() - 0.5) * 3, r() * 6, (r() - 0.5) * 6));
      // (Held on the world as your own is, though nobody sits there.)
      for (let f = 0; f < 90; f++) {
        v.group.position.z += 1.5;
        for (const g of c.guns) {
          Object.assign(g.turret.now, { dt: 1 / 60, withShip: false });
          stepTurretOf(g.turret, g.parts.mount, v.group.position, v.group.quaternion);
        }
      }
      for (const g of c.guns) {
        const way = vec(g.turret.aim);
        frame(1e-6);
        Object.assign(g.turret.aim, { x: way.x, y: way.y, z: way.z });
      }
      v.group.updateMatrixWorld(true);
      for (const g of c.guns)
        for (let b = 0; b < 4; b++) {
          const m = barrel(v, g, b);
          off = Math.max(off, m.way.angleTo(vec(g.turret.gun)) / DEG);
          apart = Math.max(apart, m.at.distanceTo(c.endOf(g, b, V())));
          moved = Math.max(moved, vec(g.turret.gun).angleTo(vec(g.turret.aim)) / DEG);
        }
    }
    ok(off < 1e-3 && apart < 1e-3, `the model's own barrels point where the gun does (${off.toExponential(1)} degrees off at the most in sixty looks each, the ship turned every way) and end where its shots begin (${(apart * 1000).toFixed(2)} mm)`);
    ok(moved < 0.1, 'and the gun has come to where it is aimed, or to the edge of what it may');

    // ---- what it reaches, and that no shot from any barrel meets the ship
    v.group.position.set(0, 0, 0);
    v.group.quaternion.identity();
    v.group.updateMatrixWorld(true);
    frame();
    const ray = new THREE.Raycaster();
    for (const g of c.guns) {
      const mine = new Set<THREE.Object3D>();
      g.parts.root.traverse((o) => mine.add(o));
      const others = plates.filter((p) => !mine.has(p));
      let through = 0;
      let looks = 0;
      let low = 90;
      let sky = 0;
      let all = 0;
      const t = g.turret;
      for (let a = 0; a < 360; a += 6) {
        const least = leastAt(g.parts.mount, a * DEG);
        low = Math.min(low, least / DEG);
        for (const up of [0, 3, 12]) {
          t.az = (a > 180 ? a - 360 : a) * DEG;
          t.el = least + up * DEG;
          const way = V(Math.sin(t.az) * Math.cos(t.el), Math.sin(t.el), Math.cos(t.az) * Math.cos(t.el)).applyQuaternion(t.base as THREE.Quaternion);
          for (let b = 0; b < 4; b++) {
            ray.set(c.endOf(g, b, V()), way);
            ray.near = 0;
            looks++;
            if (ray.intersectObjects(others, false).length) through++;
          }
        }
        for (let e = -88; e < 90; e += 4) {
          const way = V(Math.sin(a * DEG) * Math.cos(e * DEG), Math.sin(e * DEG), Math.cos(a * DEG) * Math.cos(e * DEG)).applyQuaternion(t.base as THREE.Quaternion);
          all += Math.cos(e * DEG);
          if (reaches(t, g.parts.mount, way)) sky += Math.cos(e * DEG);
        }
      }
      ok(through === 0, `${g.parts.name}: of ${looks} shots round the ship at and just over the least it is left, out of each barrel, none goes through its own ship`);
      ok(low >= -6.01 && low < -5 && sky / all > 0.45 && sky / all < 0.56, `it goes down to ${low.toFixed(0)} degrees where the hull lets it, and reaches ${Math.round((100 * sky) / all)} hundredths of all there is round it`);
    }

    // ---- laid back: the switch off, and the ship as it was
    frame();
    SHIP_FLIGHT.handling = 'cursor';
    c.aboard(v);
    v.group.updateMatrixWorld(true);
    let same = true;
    v.guns.forEach((g, i) => {
      const at = V();
      const way = V();
      v.muzzle(g, at, way);
      if (at.distanceTo(rest[i].at) !== 0 || way.distanceTo(rest[i].way) !== 0) same = false;
    });
    ok(c.ship === null && !c.manned && c.guns.length === 0 && same && v.combat!.only === null, "with the switch off there is nobody at the guns, and every barrel is to the last bit where the ship has always fired from");
    SHIP_FLIGHT.handling = 'mark';
  }

  // ------------------------------------------------------------------------------------------ you at a gun
  {
    const { c, v, shots, said, foes, frame } = await crewOf(await build('yt1300'));
    ok(c.goRound() === 0 && c.mine?.parts.name === 'Top gun' && c.goRound() === 1 && c.goRound() === CONTROLS && !c.manned, 'the key takes you to the top gun, the belly gun and back to the controls');
    c.goRound();
    frame();
    c.ask.right = 0.9;
    c.ask.down = -0.3;
    frame();
    const aim = vec(c.mine!.turret.aim);
    let drift = 0;
    for (let i = 0; i < 300; i++) {
      frame(1 / 60, () => {
        v.group.quaternion.setFromEuler(new THREE.Euler(0.15 * Math.sin(i / 40), i / 90, 0.25 * Math.sin(i / 50)));
        v.group.position.addScaledVector(V(0, 0, 1).applyQuaternion(v.group.quaternion), 2);
      });
      drift = Math.max(drift, aim.angleTo(vec(c.mine!.turret.aim)) / DEG);
    }
    ok(drift < 1e-5 && vec(c.mine!.turret.gun).angleTo(aim) / DEG < 2, 'you point, and it stays there while the ship turns and rolls under you, the gun after it');
    v.group.updateMatrixWorld(true);
    const eye = V();
    const up = vec(c.mine!.turret.up);
    const look = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(aim), up, aim));
    c.eyeAt(look, eye);
    const point = v.group.getObjectByName('hp_turretcamera1') ?? null;
    let model: THREE.Object3D | null = point;
    if (!model) c.mine!.parts.root.traverse((o) => { if (/turretcamera/i.test(String(o.userData.name ?? o.name))) model = o; });
    ok(model !== null && eye.distanceTo(model.getWorldPosition(V())) < 0.1, `the eye is where the game's own model has it, ${((model ? eye.distanceTo(model.getWorldPosition(V())) : 9) * 100).toFixed(0)} cm from the point that hangs on the gun, which comes after the view`);

    // The clock: as many shots at any frame rate, two barrels' sides in turn, out of the barrels and where you look.
    const count = (fps: number): Shot[] => {
      shots.length = 0;
      c.mine!.wait = 0;
      c.ask.fire = true;
      for (let i = 0; i < 10 * fps; i++) frame(1 / fps);
      c.ask.fire = false;
      return [...shots];
    };
    const slow = count(60);
    const quick = count(144);
    ok(Math.abs(slow.length - 10 / 0.24 / 1) < 2 && Math.abs(quick.length - slow.length) <= 1, `held for ten seconds it fires ${slow.length} times at 60 frames and ${quick.length} at 144: every 0.24 s`);
    ok(slow.slice(0, 5).map((s) => s.gun).join() === '0,2,1,3,0', 'out of its four barrels in turn, a side at a time');
    ok(slow.every((s) => s.from.distanceTo(vec(c.mine!.turret.pivot)) < 3.2 && s.way.angleTo(vec(c.mine!.turret.aim)) / DEG < 0.4), 'from the ends of them, and to where you look');

    // The lead, the ring, and the bolt that goes to it exactly.
    const foe = new Foe(60, 120, 320);
    foe.vel.set(70, 0, 20);
    foe.group.position.add(v.group.position);
    foes.push({ ship: foe, foe: true, yours: false });
    const to = V();
    const hold = (wide: number): void => {
      const g = c.mine!;
      to.copy(c.leadWay);
      const t = g.turret;
      const left = vec(t.up).cross(vec(t.aim)).normalize();
      c.ask.right = -Math.asin(Math.max(-1, Math.min(1, to.dot(left)))) + wide;
      c.ask.down = -Math.asin(Math.max(-1, Math.min(1, to.dot(vec(t.up)))));
    };
    const fly = (): void => void foe.group.position.addScaledVector(foe.vel, 1 / 60);
    Object.assign(c.mine!.turret.aim, vec(foe.group.position).sub(vec(c.mine!.turret.pivot)).normalize());
    for (let i = 0; i < 60; i++) {
      hold(0);
      frame(1 / 60, fly);
    }
    ok(c.target === foe && c.leadOn && c.onLead, 'with an enemy in sight you are after them, with a ring ahead of them, and on it once you point there');
    // (A bolt flown out from the gun meets them: both go on as they went.)
    const miss = (s: Shot, at: THREE.Vector3): number => {
      const own = v.going(V());
      const go = s.way.clone().multiplyScalar(600).add(own).sub(foe.vel);
      const rel = at.clone().sub(s.from);
      const time = rel.dot(go) / go.lengthSq();
      return rel.addScaledVector(go, -time).length();
    };
    shots.length = 0;
    let worst = 0;
    c.ask.fire = true;
    for (let i = 0; i < 90; i++) {
      hold(0.02);
      const n = shots.length;
      frame(1 / 60, fly);
      for (const s of shots.slice(n)) worst = Math.max(worst, miss(s, foe.group.position));
    }
    c.ask.fire = false;
    // (The ring is led from the gun's middle, and the bolt starts three metres on.)
    ok(shots.length > 4 && worst < 0.5, `a degree off the ring your bolts go to it all the same, and meet the middle of a ship that crosses (${shots.length} of them, ${(worst * 100).toFixed(0)} cm off at the most)`);

    // Where it can't go, and what it says.
    Object.assign(c.mine!.turret.aim, V(0.3, -0.5, 0.8).normalize().applyQuaternion(v.group.quaternion));
    frame();
    frame();
    ok(c.held() === 'The hull is in the way', 'pointed into the ship it stops, and says what holds it');
    Object.assign(c.mine!.turret.aim, V(0, 1, 0.01).normalize().applyQuaternion(v.group.quaternion));
    frame();
    ok(c.held() === 'As high as it goes', 'and pointed straight out as well');

    // Knocked down.
    const part = v.combat!.cond.parts.find((p) => p.slot === 'weapon_0')!;
    part.down = true;
    shots.length = 0;
    c.ask.fire = true;
    frame();
    ok(!c.manned && shots.length === 0 && said.some((s) => /top gun is knocked down/.test(s)), 'a gun that is knocked down puts you back at the controls, and says so');
    ok(c.goRound() === 1 && c.goRound() === CONTROLS, 'and the key passes it over');
    c.ask.fire = false;
    part.down = false;
    frame();
    // A refit hangs other parts: the guns are found again and you stay where you are.
    c.goRound();
    const old = c.guns;
    v.refits++;
    c.aboard(v);
    ok(c.guns !== old && c.yours === 0 && c.guns.length === 2, 'after a refit the guns are found afresh, and you are still at yours');
    c.aboard(null);
    ok(c.ship === null && !c.manned, 'and out of the ship you are at none');
  }

  // ------------------------------------------------------------------------------------------ computers at them
  {
    const around = (k: Awaited<ReturnType<typeof crewOf>>, seconds: number, n = 2, fps = 60): { hits: number; shots: number; guns: Set<number>; through: number } => {
      const { foes, frame, shots, clock, v, c } = k;
      foes.length = 0;
      shots.length = 0;
      for (let i = 0; i < n; i++) foes.push({ ship: new Foe(0, 0, 0), foe: true, yours: false });
      const place = (): void => {
        foes.forEach((f, i) => {
          const a = clock.t * 0.33 + i * 2.2;
          const y = 90 * Math.sin(clock.t * 0.4 + i * 1.7 + 0.6);
          const was = f.ship.group.position.clone();
          f.ship.group.position.set(Math.cos(a) * 260, y, Math.sin(a) * 260).add(v.group.position);
          f.ship.vel.copy(f.ship.group.position).sub(was).multiplyScalar(fps);
        });
      };
      place();
      place();
      const bolts: { p: THREE.Vector3; v: THREE.Vector3; left: number }[] = [];
      let hits = 0;
      const guns = new Set<number>();
      let through = 0;
      for (let i = 0; i < seconds * fps; i++) {
        // The bolts in the air go first, as in the game, and meet whoever is where they now stand when the others have moved.
        for (const q of bolts) {
          q.p.addScaledVector(q.v, 1 / fps);
          q.left -= 1 / fps;
        }
        const at = shots.length;
        frame(1 / fps, place);
        for (const s of shots.slice(at)) {
          guns.add(s.gun < 4 ? 0 : 1);
          const g = c.guns[s.gun < 4 ? 0 : 1];
          const q = g.turret.base;
          const l = s.way.clone().applyQuaternion(new THREE.Quaternion(-q.x, -q.y, -q.z, q.w));
          if (Math.asin(l.y) < leastAt(g.parts.mount, Math.atan2(l.x, l.z)) - 1e-6) through++;
          bolts.push({ p: s.from, v: s.way.clone().multiplyScalar(600), left: 0.85 });
        }
        for (let b = bolts.length - 1; b >= 0; b--) {
          const q = bolts[b];
          const hit = foes.some((f) => {
            const rel = f.ship.group.position.clone().sub(q.p);
            const on = Math.max(-1, Math.min(0, (rel.dot(q.v) / 360_000) * fps));
            return rel.addScaledVector(q.v, -on / fps).length() < 4.5;
          });
          if (hit) hits++;
          if (hit || q.left <= 0) bolts.splice(b, 1);
        }
      }
      return { hits, shots: shots.length, guns, through };
    };
    const none = await crewOf(await build('yt1300'));
    const empty = around(none, 20);
    ok(empty.shots === 0 && none.c.guns.every((g) => g.seat.hands === 'none'), 'with no flight computer fitted nobody shoots by himself');
    none.c.tellNobody();
    none.c.tellNobody();
    ok(none.said.length === 1 && /flight computer/.test(none.said[0]), 'and with enemies there it says so, once');

    const k = await crewOf(await build('yt1300'), 'navicomputer_1');
    const both = around(k, 60);
    ok(both.guns.size === 2 && both.shots > 60 && both.through === 0, `with the plainest fitted both guns are worked: ${both.shots} shots in a minute at two fighters that go round the ship, none of them toward it`);
    ok(both.hits / both.shots > 0.3, `and ${Math.round((100 * both.hits) / both.shots)} of a hundred hit`);
    const best = around(await crewOf(await build('yt1300'), 'navicomputer_6'), 60);
    ok(best.hits / best.shots > both.hits / both.shots, `the best computer shoots better (${Math.round((100 * best.hits) / best.shots)} of a hundred)`);
    const rates = [];
    for (const fps of [30, 60, 144]) {
      const a = around(await crewOf(await build('yt1300'), 'navicomputer_3'), 90, 2, fps);
      rates.push({ fps, share: a.hits / a.shots, shots: a.shots });
    }
    const shares = rates.map((a) => a.share);
    ok(Math.max(...shares) - Math.min(...shares) < 0.16 && rates.every((a) => Math.abs(a.shots - rates[1].shots) < 0.2 * rates[1].shots), `and about as well on a slow screen as on a fast one: ${rates.map((a) => `${Math.round(a.share * 100)} of a hundred of ${a.shots} at ${a.fps} frames`).join(', ')}`);
    tuneShipGuns({ most: 1 });
    let together = 0;
    k.foes.length = 0;
    around(k, 0.1);
    for (let i = 0; i < 600; i++) {
      k.frame();
      if (k.c.guns.filter((g) => g.gunner.on !== null).length > 1) together++;
    }
    ok(together === 0 && k.c.guns.some((g) => g.gunner.on !== null), 'told that one may fight at once, the other looks about');
    tuneShipGuns({ most: 0 });
    ok(around(k, 5).shots === 0, 'and told that none may, neither shoots');
    tuneShipGuns({ most: 2 });

    // Yours is left to you; no enemy is left alone.
    k.foes.length = 0;
    const a = new Foe(0, 150, 250);
    const b = new Foe(80, 190, 330);
    a.group.position.add(k.v.group.position);
    b.group.position.add(k.v.group.position);
    k.foes.push({ ship: a, foe: true, yours: true }, { ship: b, foe: true, yours: false });
    for (let i = 0; i < 180; i++) k.frame();
    const on = k.c.guns[0].gunner.on as unknown as { ship: SightShip } | null;
    ok(on?.ship === b, 'the one you have picked they leave to you');
    k.foes.length = 0;
    k.foes.push({ ship: b, foe: false, yours: false });
    k.shots.length = 0;
    for (let i = 0; i < 180; i++) k.frame();
    ok(k.shots.length === 0 && k.c.guns.every((g) => g.gunner.on === null), 'and at somebody who is no enemy they never shoot');
    // You take one: the computer there lets go, and the other goes on.
    k.c.goRound();
    k.frame();
    ok(k.c.guns.map((g) => g.seat.hands).join() === 'you,computer', 'you take a gun from its computer, and the other stays at work');
    k.c.sit(CONTROLS);
    k.frame();
    ok(k.c.guns.map((g) => g.seat.hands).join() === 'computer,computer', 'which takes it back when you go');
  }

  // ------------------------------------------------------------------------------------------ your trigger at the controls
  {
    const k = await crewOf(await build('yt1300'));
    const { c, v, shots, frame } = k;
    for (let i = 0; i < 30; i++) frame();
    const at = (x: number, y: number, z: number): THREE.Vector3 => c.call.at.copy(V(x, y, z)).add(v.group.position);
    const held = (seconds: number, fps = 60): Shot[] => {
      shots.length = 0;
      c.call.on = true;
      for (let i = 0; i < seconds * fps; i++) {
        frame(1 / fps);
        v.combat!.cooldown = v.combat!.cooldown > 0 ? v.combat!.cooldown - 1 / fps : 0;
      }
      c.call.on = false;
      return [...shots];
    };
    at(0, 4, 400);
    held(1);
    const ahead = held(10);
    const used = new Set(ahead.map((s) => (s.gun < 4 ? 0 : 1)));
    const today = 10 / v.combat!.interval();
    ok(used.size === 2 && Math.abs(ahead.length - today) <= 1, `with nobody at them your trigger fires both straight ahead by the ship's own clock: ${ahead.length} shots in ten seconds, as it always fired (${today.toFixed(0)})`);
    ok(ahead.every((s) => c.call.at.clone().sub(s.from).normalize().angleTo(s.way) / DEG < 1e-4), 'every bolt to the very point you point at');
    at(300, 250, -100);
    held(2);
    const above = held(10);
    ok(above.every((s) => s.gun < 4) && Math.abs(above.length - today) <= 1, 'high and behind, where only the top gun reaches, it fires alone and as often as both');
    at(100, -250, -200);
    held(2);
    ok(held(5).every((s) => s.gun >= 4) && shots.length > 10, 'and low and behind the belly gun does');
    c.goRound();
    const mine = held(3);
    ok(mine.every((s) => s.gun >= 4), 'never the gun you are at');
    c.sit(CONTROLS);
    const g = v.combat!.cond.parts.find((p) => p.slot === 'weapon_1')!;
    g.down = true;
    ok(held(3).length === 0, 'nor one that is knocked down');
    g.down = false;
    // Worked by computers, each goes by its own clock.
    v.fit!.droid = 'navicomputer_2';
    at(0, 4, 400);
    held(2);
    const worked = held(10);
    ok(Math.abs(worked.length - 2 * (10 / SHIP_GUNS.every)) <= 3, `with a computer at each they fire on your mark by clocks of their own: ${worked.length} in ten seconds`);
    // Onto the lead of whoever you have: each gun its own.
    const foe = new Foe(40, 100, 300);
    foe.vel.set(60, 10, 0);
    foe.group.position.add(v.group.position);
    k.foes.push({ ship: foe, foe: true, yours: true });
    c.call.of = foe;
    c.call.on = true;
    shots.length = 0;
    let worst = 0;
    for (let i = 0; i < 180; i++) {
      const n = shots.length;
      frame(1 / 60, () => void foe.group.position.addScaledVector(foe.vel, 1 / 60));
      if (i < 60) continue;
      for (const s of shots.slice(n)) {
        const go = s.way.clone().multiplyScalar(600).add(v.going(V())).sub(foe.vel);
        const rel = foe.group.position.clone().sub(s.from);
        worst = Math.max(worst, rel.addScaledVector(go, -rel.dot(go) / go.lengthSq()).length());
      }
    }
    c.call.on = false;
    c.call.of = null;
    ok(worst < 0.5 && shots.length > 5, `with your mark on somebody's lead each gun leads them from where it stands (${(worst * 100).toFixed(0)} cm off at the most)`);
  }
  // ------------------------------------------------------------------------------------------ the table of its own ship
  {
    const v = await build('yt1300');
    const c = new ShipGunners();
    const waits: (() => void)[] = [];
    c.breath = () => new Promise((done) => waits.push(done));
    const shots: number[] = [];
    c.shoot = (i) => shots.push(i);
    c.aboard(v);
    c.goRound();
    c.ask.dt = 1 / 60;
    c.ask.fire = true;
    c.ask.right = c.ask.down = 0;
    for (let i = 0; i < 30; i++) {
      c.look();
      c.step();
    }
    ok(shots.length === 0 && waits.length === 1, 'until a gun knows what of its own ship is in its way it holds its fire, and no frame waits for that');
    let breaths = 0;
    const t = performance.now();
    while (c.guns.some((g) => g.parts.mount.rim === null) && breaths < 500) {
      waits.shift()?.();
      breaths++;
      await Promise.resolve();
      await Promise.resolve();
    }
    c.step();
    ok(shots.length === 1 && breaths > 5, `which takes ${(performance.now() - t).toFixed(0)} ms in ${breaths} portions`);
    const gone = new ShipGunners();
    gone.breath = () => new Promise((done) => waits.push(done));
    waits.length = 0;
    gone.aboard(v);
    const parts = gone.guns.map((g) => g.parts);
    gone.aboard(null);
    for (let i = 0; i < 20; i++) {
      waits.shift()?.();
      await Promise.resolve();
      await Promise.resolve();
    }
    ok(parts.every((p) => p.mount.rim === null) && waits.length === 0, 'and out of the ship before it is done, it is not gone on with');
  }
} else console.log('skip the real ships: no converted ships here');

// ------------------------------------------------------------------------------------------ what the game hands over
{
  const main = src('src/main.ts');
  const body = (name: string): string => new RegExp(`\\n  private ${name}\\([^\\n]*\\n([\\s\\S]*?)\\n  \\}\\n`).exec(main)?.[1] ?? '';
  const step = body('stepVehicles');
  const at = (s: string): number => step.indexOf(s);
  ok(at('this.takeUpGuns(playerHull, pilot, riding, simulate)') > 0 && at('this.takeUpGuns(') < at('const free = ') && at('this.aimShip(pilot, dt)') < at('v.update(dt,') && at('v.update(dt,') < at('this.stepGuns('), 'the guns are taken up before the ship is flown, and step once the hulls have moved');
  ok(/if \(manned\) keysUp\(drive\);/.test(step) && /simulate && !manned && pilot\?\.spec\.ship/.test(step) && /\} else if \(!manned\) markAtNose\(/.test(step), 'at a gun nobody flies the ship and the pilot aims nothing');
  const aim = body('aimShip');
  const called = aim.indexOf('if (this.gunners.ship === pilot && !pilot.landed) {');
  ok(called > aim.indexOf("input.held('attack')") && called < aim.indexOf('combat.takeShot()'), "the trigger at the controls calls them, and with none that turn goes on to the ship's own shot as it always did");
  ok(/this\.shipBolt\(pilot, gi, from, dir, own, 1\);/.test(aim), 'which does all that its gun does');
  ok(/if \(seats && input\.pressedAction\('gunSeat'\)\) this\.takeGunSeat\(null\);\n\s+else if \(input\.pressedAction\('emoteWheel'\)/.test(main) && /else if \(this\.gunners\.manned\) this\.takeGunSeat\(CONTROLS\);/.test(main), 'the key goes round the seats where there are any and opens the emote wheel everywhere else, and E is the way back');
  ok(!/<b>G<\/b>/.test(main) && (main.match(/keyName\(input\.bindings\.gunSeat\[0\]/g) ?? []).length === 2, "and every prompt names the player's own key");
  ok(/if \(this\.gunners\.manned\) return false;/.test(body('cameraInHull')), "a gunner's eye is not in the ship's rooms");
}

SHIP_FLIGHT.handling = was;
console.log(`\nshipGunners: ${checks} checks passed`);
process.exit(0);
