// What a ship's guns do every frame, one path a node process (src/space/turretAim.ts): `turret`, two guns turned with a mouse and
// stepped as the ship turns under them, one with a table of its own ship and one whose turn has an end; `gunner`, a computer's
// hands on both with six ships in sight, picking, following, firing and looking about. And `ship` (src/space/shipGunners.ts), the
// whole of it on a ship of our own with a top gun and a belly gun and six others round it: you at a gun, computers at both, your
// trigger at the controls, by turns.
// Not a test itself: `gunnersAlloc.test.ts` runs each in twelve processes at once.
//
// Run: node --expose-gc --allow-natives-syntax tools/swg/tests/gunnersAllocOwn.ts <path> [profile]
import * as THREE from 'three';
import { tell } from './allocLoop.ts';
import { Kept3, KeptTurn } from '../../../src/core/keptRecords.ts';
import { GUNNERS, ON_TOP, RIM, TURRET_MOUNT, TurretMount, UNDER, keepClear, newGunner, newTurret, reachesOf, stepGunnerOf, stepTurretOf, turnAimOf, type Seen, type Sights } from '../../../src/space/turretAim.ts';
import { CONTROLS, SHIP_GUNS } from '../../../src/space/gunSeats.ts';
import { ShipGunners, type CrewShip, type SightShip } from '../../../src/space/shipGunners.ts';

const PATH = process.argv[2] ?? 'turret';
const MANY = 4096;
const row = (f: (i: number) => number): Float64Array => Float64Array.from({ length: MANY }, (_, i) => f(i));
const dts = row((i) => [1 / 144, 1 / 120, 1 / 170][i % 3]);
const across = row((i) => 0.012 * Math.sin(i / 200));
const down = row((i) => 0.009 * Math.cos(i / 130));
const rolls = row((i) => 0.6 * Math.sin((i * 2 * Math.PI) / MANY));

const top = new TurretMount({ x: 0.5, y: 7.6, z: -5.2 }, ON_TOP, TURRET_MOUNT);
top.rim = Float64Array.from({ length: RIM }, (_, i) => -0.1 + 0.4 * Math.exp(-(((i - 9) / 5) ** 2)));
const under = new TurretMount({ x: 0.5, y: 1.7, z: -5.2 }, UNDER, { ...TURRET_MOUNT, fromDeg: 70, toDeg: 290 });
const guns = [top, under].map((m, i) => ({ m, t: newTurret(), g: newGunner(7 + i) }));
const pos = new Kept3(1.5, 2.5, 3.5);
const q = new KeptTurn(0, 0, 0, 1);
const own = new Kept3(0.5, 0.5, 90.5);
const way = new Kept3();
const done = { edges: 0, shots: 0, picks: 0, lifted: 0, idle: 0, leads: 0, called: 0 };
let k = 0;
function hull(): void {
  k = (k + 1) & (MANY - 1);
  q.z = Math.sin(rolls[k]);
  q.w = Math.cos(rolls[k]);
  pos.z += 90.5 * dts[k];
  if (pos.z > 1000) pos.z -= 1000;
}
function turret(): void {
  hull();
  for (let i = 0; i < guns.length; i++) {
    const { t, m } = guns[i];
    t.now.right = across[k];
    t.now.down = down[(k + 700 * i) & (MANY - 1)];
    turnAimOf(t);
    t.now.dt = dts[k];
    t.now.withShip = (k & 2048) > 0;
    stepTurretOf(t, m, pos, q);
    if (t.edge === 1) done.edges++;
    t.now.slack = 0.05;
    way.x = across[k] * 90;
    way.y = -0.05;
    way.z = 0.5;
    if (!reachesOf(t, m, way)) {
      keepClear(t, m, way);
      done.lifted++;
    }
  }
}
const ships: Seen[] = Array.from({ length: 6 }, () => ({ pos: new Kept3(), vel: new Kept3(), acc: new Kept3(), nose: new Kept3(0, 0, 1), foe: true, yours: false }));
const who: Sights = { list: ships, n: 6 };
const go = { round: 0.5 };
function gunner(): void {
  hull();
  go.round += dts[k] * 0.3;
  // (Now and then there is nobody, and now and then one of them is no enemy any more.)
  who.n = (k & 2047) > 1800 ? 0 : 6;
  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    const a = go.round + i;
    s.pos.x = pos.x + Math.cos(a) * (180.5 + i * 60);
    s.pos.y = pos.y + 60.5 * Math.sin(a * 1.3 + i);
    s.pos.z = pos.z + Math.sin(a) * (180.5 + i * 60);
    s.vel.x = -Math.sin(a) * 60.5;
    s.vel.z = Math.cos(a) * 60.5 + 90.5;
    s.acc.x = -Math.cos(a) * 18.5;
    s.acc.z = -Math.sin(a) * 18.5;
    s.nose.x = -Math.sin(a);
    s.nose.z = Math.cos(a);
    s.foe = ((k >> 8) + i) % 5 !== 0;
    s.yours = i === 2;
  }
  for (let i = 0; i < guns.length; i++) {
    const { t, m, g } = guns[i];
    g.now.dt = dts[k];
    g.now.bolt = 600;
    g.now.range = 512;
    if (stepGunnerOf(g, GUNNERS.good, t, m, who, guns[1 - i].g.on, own)) done.shots++;
    if (g.on !== null) done.picks++;
    else done.idle++;
    t.now.dt = dts[k];
    t.now.withShip = false;
    stepTurretOf(t, m, pos, q);
  }
}
// A ship of our own, hung as the game's are: a base on a turret's point, a body on that, four barrels' ends on the body.
const part = (on: string, name = ''): THREE.Object3D => {
  const o = new THREE.Object3D();
  o.userData.attachment = 'carrier';
  o.userData.hangsOn = on;
  if (name) o.name = name;
  return o;
};
const point = (name: string, x: number, y: number, z: number): THREE.Object3D => {
  const o = new THREE.Object3D();
  o.userData.name = `hp:${name}`;
  o.position.set(x, y, z);
  return o;
};
function made(): CrewShip {
  const group = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(20, 3, 30));
  deck.position.y = 1.5;
  group.add(deck);
  const ends: { node: THREE.Object3D; slot: string }[] = [];
  for (const [i, y, turn] of [[0, 3.2, 0], [1, -0.2, Math.PI]] as const) {
    const at = point(`turretyaw${i + 1}`, 0.5, y, -4);
    at.rotation.z = turn;
    const base = part(`turretyaw${i + 1}`);
    const hinge = point('turretpitch1', 0, 1.03, 0.05);
    const body = part('turretpitch1');
    for (const [x, h] of [[0.2, -0.2], [0.2, 0.2], [-0.2, -0.2], [-0.2, 0.2]]) {
      const end = point('muzzle1', x, h, 3);
      body.add(end);
      ends.push({ node: end, slot: `weapon_${i}` });
    }
    hinge.add(body);
    base.add(hinge);
    at.add(base);
    group.add(at);
  }
  group.updateMatrixWorld(true);
  const stat = { slot: 'weapon_0', name: 'made', projectile: 1, speed: 600, range: 512, damage: 30 };
  const combat = { cond: { parts: [{ slot: 'weapon_0', down: false }, { slot: 'weapon_1', down: false }] }, stats: { refire: 0.55 }, only: null as Uint8Array | null, slowed: 1, tally: { shots: 0 }, takeShot: () => -1, weaponOfGun: () => stat };
  return { def: { id: 'yt1300' }, group, guns: ends, combat: combat as never, fit: { droid: 'navicomputer_3' }, refits: 0, spec: { big: true, label: 'made' }, disposed: false, ghosted: false, going: (out) => out.set(0.5, 0.5, 90.5) };
}
const mine = made();
const crew = new ShipGunners();
crew.breath = () => Promise.resolve();
crew.shoot = () => void done.shots++;
SHIP_GUNS.guns = 'on';
crew.aboard(mine);
for (let i = 0; i < 1000; i++) await Promise.resolve();
if (crew.guns.length !== 2 || crew.guns.some((g) => g.parts.mount.rim === null)) throw new Error('the ship of our own has not got its two guns');
/** Six ships going round it, each a group with a place and a way it goes. */
const round = Array.from({ length: 6 }, () => {
  const group = new THREE.Object3D();
  const go = new THREE.Vector3(0.5, 0.5, 0.5);
  return { group, go, middle: (out: THREE.Vector3) => out.copy(group.position), going: (out: THREE.Vector3) => out.copy(go) } satisfies SightShip & { go: THREE.Vector3 };
});
function ship(): void {
  hull();
  const dt = dts[k];
  go.round += dt * 0.3;
  const g = mine.group;
  g.position.x = pos.x;
  g.position.y = pos.y;
  g.position.z = pos.z;
  g.quaternion.copy(q as unknown as THREE.Quaternion);
  const turn = (k >> 9) & 3;
  if ((k & 511) === 0) crew.sit(turn === 1 ? 0 : turn === 2 ? 1 : CONTROLS);
  crew.ask.dt = dt;
  crew.ask.right = across[k];
  crew.ask.down = down[k];
  crew.ask.fire = (k & 64) > 0;
  crew.ask.next = (k & 255) === 9;
  crew.call.on = turn === 3;
  crew.call.at.x = across[k] * 20_000;
  crew.call.at.y = 60.5;
  crew.call.at.z = 300.5;
  crew.call.of = (k & 256) > 0 ? round[2] : null;
  crew.look();
  for (let i = 0; i < round.length; i++) {
    const s = round[i];
    const a = go.round + i;
    s.group.position.x = pos.x + Math.cos(a) * (180.5 + i * 60);
    s.group.position.y = pos.y + 60.5 * Math.sin(a * 1.3 + i);
    s.group.position.z = pos.z + Math.sin(a) * (180.5 + i * 60);
    s.go.x = -Math.sin(a) * 60.5;
    s.go.z = Math.cos(a) * 60.5 + 90.5;
    // (One of them goes out of sight now and then.)
    if (i !== 4 || (k & 1023) > 300) crew.see(s, i !== 5, i === 2);
  }
  crew.step();
  if (crew.leadOn) done.leads++;
  if (crew.guns[0].called) done.called++;
  if (crew.held() !== '') done.edges++;
  crew.tellNobody();
}
await tell(({ turret, gunner, ship } as Record<string, () => void>)[PATH], () => done);
