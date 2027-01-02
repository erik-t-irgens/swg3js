// The computer's ships: where a ship is aimed at, and the hands that fly their fighters by the player's own flight
// (src/space/pilotHand.ts), with the numbers that make them hard or easy (src/space/npcTune.ts). First the hands on their own;
// then on the game's own `Vehicle` and physics, coming onto headings and speeds, turning as wide as their tier dares, by dials of
// their own; then the pilots' own minds (npcBrain.ts) over made-up hulls: what they shoot at, which hand flies them as the switch
// goes on and off, what they do with somebody on their tail, when they let go of a circle, whose turn it is to shoot and how long
// they wait between shots, and that a big ship takes no part in any of it. At the end, where this checkout has converted ships, which of them count as fighters.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import v8 from 'node:v8';
import * as THREE from 'three';
import { Physics } from '../../../src/core/physics.ts';
import { NPC_FIGHT, giveTurns, npcByHand, pauseOf, shootersNow, toughOf, tuneNpcFight, turnsWhenChased, type Shooter } from '../../../src/space/npcTune.ts';
import { PILOT_FLIGHT, PILOT_HAND, handsOff, newPilotHand, pilotKeys, type HandSkill, type PilotHand } from '../../../src/space/pilotHand.ts';
import { SHIP_FLIGHT, moveMark, newShipHand, markAtNose } from '../../../src/space/shipHand.ts';
import { BIG_SHIP, flownFromSeat, isBigShip } from '../../../src/vehicles/shipSize.ts';
import { specFor, type DriveInput, type Vehicle } from '../../../src/vehicles/vehicle.ts';
import { HAVE_SHIPS, ROOT, Yard, fighter, freighter, quiet, realGarage } from './hullYard.ts';

await Physics.create();
let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
// The game's own modules that node's stripping refuses, through the loader that takes them (`airLoader.mjs`).
register(new URL('./airLoader.mjs', import.meta.url).href, import.meta.url, { data: { roots: [`${ROOT}/src`], packageBase: `${ROOT}/package.json` } });
const page = globalThis as unknown as Record<string, unknown>;
page.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
page.self ??= globalThis;
type Brain = typeof import('../../../src/space/npcBrain.ts');
type Contacts = typeof import('../../../src/space/contacts.ts');
type Marks = typeof import('../../../src/space/targetFx.ts');
type Manager = typeof import('../../../src/space/npcShips.ts');
const game = <T>(path: string): Promise<T> => import(pathToFileURL(`${ROOT}/src/${path}`).href) as Promise<T>;
const { NpcBrain } = await game<Brain>('space/npcBrain.ts');
const { ShipContacts } = await game<Contacts>('space/contacts.ts');
const { TargetFx } = await game<Marks>('space/targetFx.ts');
const { NpcShipManager } = await game<Manager>('space/npcShips.ts');
const DEG = Math.PI / 180;
const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const src = (path: string): string => readFileSync(`${ROOT}/${path}`, 'utf8').replace(/\r\n/g, '\n');
const saved = { handling: SHIP_FLIGHT.handling, flight: NPC_FIGHT.flight };
const noseOf = (v: Vehicle): THREE.Vector3 => V(0, 0, 1).applyQuaternion(v.attitude);

// ------------------------------------------------------------------------------------------ the hands on their own
const LEVEL = { x: 0, y: 0, z: 0, w: 1 };
const MID: HandSkill = { speedDeg: 90, share: 0.8 };
const keysOf = (): DriveInput => ({ throttle: 0, steer: 0, heading: null, boost: false, hop: false, up: false, down: false });
const wish = (p: PilotHand, way: THREE.Vector3, speed = 100, cruise = 100, dt = 1 / 60): void => {
  p.way.x = way.x;
  p.way.y = way.y;
  p.way.z = way.z;
  p.speed = speed;
  p.cruise = cruise;
  p.dt = dt;
};
const markOf = (p: PilotHand): THREE.Vector3 => V(p.hand.mark.x, p.hand.mark.y, p.hand.mark.z);
{
  const p = newPilotHand();
  const d = keysOf();
  const to = V(-1, 0, 0);
  wish(p, to);
  p.hand.mark.x = 1;
  p.hand.mark.z = 0;
  pilotKeys(p, LEVEL, MID, d);
  ok(Math.abs(markOf(p).angleTo(V(0, 0, 1)) / DEG - 1.5) < 1e-6, 'a hand that takes a ship begins with its mark on the nose, and moves it no faster than its skill (90 degrees a second: 1.5 a frame)');
  for (let k = 0; k < 29; k++) pilotKeys(p, LEVEL, MID, d);
  ok(Math.abs(markOf(p).angleTo(V(0, 0, 1)) / DEG - 45) < 1e-4, 'half a second later it has gone 45 degrees of the way, the short way round');
  for (let k = 0; k < 40; k++) pilotKeys(p, LEVEL, MID, d);
  ok(markOf(p).distanceTo(to) < 1e-9 && Math.abs(markOf(p).length() - 1) < 1e-9, 'and it stops where it is wanted');
  const slow = newPilotHand();
  for (let k = 0; k < 72; k++) {
    wish(slow, to, 100, 100, 1 / 144);
    pilotKeys(slow, LEVEL, MID, d);
  }
  ok(Math.abs(markOf(slow).angleTo(V(0, 0, 1)) / DEG - 45) < 1e-4, 'as far in half a second at 144 frames as at 60');
  const behind = newPilotHand();
  wish(behind, V(0, 0, -1));
  for (let k = 0; k < 60; k++) pilotKeys(behind, LEVEL, MID, d);
  ok(Math.abs(behind.hand.mark.y) < 1e-9 && behind.hand.mark.x > 0.99, 'straight behind it, where no way round is the shorter, it goes round level and not over the top');
  const thrown = newPilotHand();
  wish(thrown, to);
  thrown.urgent = true;
  let most = 0;
  let last = V(0, 0, 1);
  for (let k = 0; k < 12; k++) {
    pilotKeys(thrown, LEVEL, MID, d);
    most = Math.max(most, markOf(thrown).angleTo(last) / DEG);
    last = markOf(thrown);
  }
  ok(markOf(thrown).distanceTo(to) < 1e-9 && most < 9 && d.share === 1, `to miss something it throws the mark over in a fifth of a second and dares all of the turn, but never in one frame (${most.toFixed(1)} degrees at the most)`);
  thrown.urgent = false;
  pilotKeys(thrown, LEVEL, MID, d);
  ok(d.share === 0.8 && d.hand === thrown.hand && d.tune === PILOT_FLIGHT && d.pull === 0 && d.drift === false, 'and then a share of it again, on its own hands and by its own dials');
  handsOff(thrown, d);
  ok(d.hand === undefined && !thrown.on, 'let go of, the controls are whoever flies next');
}
{
  // The keys: with the lever and the top speed as the flight leaves them.
  const p = newPilotHand();
  const d = keysOf();
  const at = (speed: number, cruise: number, lever: number): number => {
    wish(p, V(0, 0, 1), speed, cruise);
    p.hand.on = true;
    p.hand.frame.top = 200;
    p.hand.flight.lever = lever;
    pilotKeys(p, LEVEL, MID, d);
    return d.throttle;
  };
  ok(at(100, 100, 0.5) === 0 && at(100, 104, 0.5) === 0 && at(100, 97, 0.5) === 0, 'at the speed it wants it lets the keys be, and a little over or under it as well');
  ok(at(100, 60, 0.5) === 1 && at(100, 60, 0.7) === 1 && at(100, 99, 0.55) === 0, 'short of it W goes down, and stays down until the lever is there');
  ok(at(100, 150, 0.6) === -1 && at(100, 150, 0.1) === -1, 'over it S, which brakes');
  ok(at(200, 195, 0.9) === 1 && at(200, 200, 1) === 1, 'flat out W stays down');
  p.gas = 0;
  p.boost = true;
  ok(at(200, 400, 1) === 1 && d.boost, 'and to boost it is held whatever the speed');
}

// ------------------------------------------------------------------------------------------ on the game's own ship
const fly = (made: ReturnType<typeof fighter>, air: boolean, fps: number, share: number, skill: HandSkill) => {
  const yard = new Yard();
  const v = yard.put(made);
  v.space = !air;
  const at = V(0, air ? 900 : 0, 0);
  const top = v.spec.maxSpeed * (air ? 1 : 2);
  v.body.setTranslation(at, true);
  v.pos.copy(at);
  v.launch(top * share);
  const p = newPilotHand();
  const d = keysOf();
  const dt = 1 / fps;
  const floor = air ? () => 0 : () => -3000;
  const step = (way: THREE.Vector3, speed: number): void => {
    wish(p, way, speed, v.cruise, dt);
    pilotKeys(p, v.attitude, skill, d);
    v.update(dt, yard.physics, d, floor, () => -Infinity);
    yard.physics.step(dt);
  };
  return { v, p, d, dt, top, step };
};
for (const air of [true, false]) {
  for (const fps of [60, 144]) {
    const s = fly(fighter(), air, fps, 0.6, PILOT_HAND[3]);
    const way = V(-1, 0.15, -0.2).normalize();
    let least = Infinity;
    for (let k = 0; k < 9 * fps; k++) {
      s.step(way, s.top * 0.6);
      if (k > 7 * fps) least = Math.min(least, 90 - noseOf(s.v).angleTo(way) / DEG);
    }
    const off = 90 - least;
    const went = s.v.going(V()).normalize().angleTo(way) / DEG;
    ok(off < 1 && went < 1, `${air ? 'over a planet' : 'in space'} at ${fps} frames a computer's fighter comes round onto a heading a hundred degrees off and stays on it (${off.toFixed(2)} degrees off, its way ${went.toFixed(2)})`);
    ok(s.p.hand.on && Math.abs(s.v.cruise / (s.top * 0.6) - 1) < 0.06, `at the speed it was asked (${s.v.cruise.toFixed(0)} of ${(s.top * 0.6).toFixed(0)} m/s)`);
  }
}
{
  // A steady turn, as hard as each tier dares, at the same speed asked: how fast it goes round.
  const round = (tier: number): number => {
    const s = fly(fighter(), false, 60, 0.8, PILOT_HAND[tier]);
    const was = V();
    const now = V();
    let turned = 0;
    for (let k = 0; k < 720; k++) {
      const n = noseOf(s.v);
      s.step(V(0, 1, 0).cross(n).normalize().addScaledVector(n, 0.2).normalize(), s.top * 0.8);
      s.v.going(now);
      if (k > 360) turned += now.angleTo(was);
      was.copy(now);
    }
    return turned / 6 / DEG;
  };
  const [one, three, five] = [round(1), round(3), round(5)];
  ok(one <= PILOT_HAND[1].speedDeg + 1 && one < three * 0.9 && three < five * 0.9, `the lower the tier the slower it comes round: ${one.toFixed(0)}, ${three.toFixed(0)} and ${five.toFixed(0)} degrees a second at tiers 1, 3 and 5`);
  ok(Math.abs(three / five - PILOT_HAND[3].share) < 0.07, 'at speed by the share of the turn it dares');
}
{
  // The player's dials are the player's.
  const lean = (): number => {
    const s = fly(fighter(), true, 60, 0.6, PILOT_HAND[5]);
    let most = 0;
    for (let k = 0; k < 120; k++) {
      s.step(V(-1, 0, 0), s.top * 0.6);
      const l = V(0, 1, 0).cross(noseOf(s.v)).normalize();
      most = Math.max(most, Math.abs(Math.asin(V(0, 1, 0).applyQuaternion(s.v.attitude).dot(l))) / DEG);
    }
    return most;
  };
  const before = lean();
  const mine = SHIP_FLIGHT.bankDeg;
  SHIP_FLIGHT.bankDeg = 5;
  const after = lean();
  SHIP_FLIGHT.bankDeg = mine;
  ok(before > 35 && before === after, `a player who takes the lean off his own ship takes it off nobody else's (${before.toFixed(0)} degrees, ${after.toFixed(0)})`);
}

// ------------------------------------------------------------------------------------------ where a ship is, and where it goes
{
  const yard = new Yard();
  const v = yard.put(fighter());
  v.space = true;
  v.launch(180);
  // Hard over, flown by the player's own hands.
  const hand = newShipHand();
  const d: DriveInput = { ...keysOf(), throttle: 1, hand, pull: 0, drift: false };
  markAtNose(hand, v.attitude);
  for (let k = 0; k < 120; k++) {
    moveMark(hand, 4 * DEG, 0, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
    v.update(1 / 60, yard.physics, d, () => -3000, () => -Infinity);
    if (k < 119) yard.physics.step(1 / 60);
  }
  const go = v.going(V());
  const told = v.body.linvel();
  ok(go.distanceTo(V(told.x, told.y, told.z)) < 1e-3, 'the way a ship goes is the way the engine has it go');
  ok(go.angleTo(noseOf(v)) / DEG > 8, `and in a hard turn of the new flight that is ${(go.angleTo(noseOf(v)) / DEG).toFixed(0)} degrees off its nose`);
  const mid = v.middle(V());
  ok(Math.abs(mid.distanceTo(v.pos) - 1) < 1e-6, 'its middle stands over its underside by half its height, whichever way up it lies');
  // The target's effects stand round the middle.
  const places: THREE.Vector3[] = [];
  const fx = { place: (_f: string, m: THREE.Matrix4) => places.push(V().setFromMatrixPosition(m)), move: (_h: unknown, m: THREE.Matrix4) => places.push(V().setFromMatrixPosition(m)), remove() {} };
  const target = new TargetFx(fx as never);
  yard.scene.add(v.group);
  target.select(v, true, { file: { target: { activate: 'a', enemy: 'e', friendly: 'f', overrides: {} } } } as never);
  target.update();
  ok(places.length === 3 && places.every((p) => p.distanceTo(mid) < 1e-6), "the game's own marks on a picked ship stand round its middle, as it is picked and as it goes");
}
{
  const main = src('src/main.ts');
  const body = (name: string): string => new RegExp(`\\n  private ${name}\\([^\\n]*\\n([\\s\\S]*?)\\n  \\}\\n`).exec(main)?.[1] ?? '';
  for (const name of ['aimShip', 'leadOnTurn', 'targetHud']) {
    const text = body(name);
    ok(text.length > 200 && /\.middle\(/.test(text) && !/\b(t|v|this\.shipTarget)\.pos\b/.test(text), `${name}: the lead, the guns and the bracket go by the middle of a ship, never by its underside`);
  }
  ok(/const at = o\.middle\(this\.shipMid\);\n\s*addDot\(V, at\.x, at\.y, at\.z, this\.shipHostileToPilot/.test(main), "and so do the ships on the display's map");
}

// ------------------------------------------------------------------------------------------ the numbers of a fight
{
  SHIP_FLIGHT.handling = 'cursor';
  NPC_FIGHT.flight = 'mine';
  const tiers = [1, 2, 3, 4, 5, 6, 10];
  ok(!npcByHand() && tiers.every((t) => toughOf(t) === 1 && pauseOf(t) === 0) && shootersNow() === Infinity && !turnsWhenChased(), 'with the new flight off every number is what it was: whole ships, guns as fast as they go, everybody at once');
  SHIP_FLIGHT.handling = 'mark';
  ok(npcByHand() && tiers.every((t) => toughOf(t) === NPC_FIGHT.tough[Math.min(5, t)] && pauseOf(t) === NPC_FIGHT.pause[Math.min(5, t)]) && shootersNow() === NPC_FIGHT.shooters && turnsWhenChased(), 'with it on they are the dials, tiers 6 to 10 reading the fifth');
  NPC_FIGHT.flight = 'stick';
  ok(!npcByHand() && toughOf(2) === 1, "held to the stick they are as they were whatever the player flies by");
  SHIP_FLIGHT.handling = 'cursor';
  NPC_FIGHT.flight = 'hand';
  ok(npcByHand(), 'and held to the hand they fly by it though he does not');
  const was = JSON.parse(JSON.stringify({ fight: NPC_FIGHT, hand: PILOT_HAND }));
  tuneNpcFight({ tough: { 2: 0.7, 9: 3 }, pause: { 5: -4 }, shooters: 2.6, letGo: -3, hand: { 1: { speedDeg: 90, share: 7 } }, chased: 'jink' });
  ok(NPC_FIGHT.tough[2] === 0.7 && NPC_FIGHT.tough[9] === undefined && NPC_FIGHT.pause[5] === 0 && NPC_FIGHT.shooters === 3 && NPC_FIGHT.letGo === 0 && PILOT_HAND[1].speedDeg === 90 && PILOT_HAND[1].share === 1 && NPC_FIGHT.chased === 'jink', 'what is set is held to what makes sense, and a tier there is not is passed over');
  const held = JSON.stringify({ NPC_FIGHT, PILOT_HAND });
  tuneNpcFight({ tough: { 2: 'x' as never }, pause: null as never, shooters: NaN, letGo: '9' as never, hand: { 3: {} }, chased: 'run' as never });
  ok(JSON.stringify({ NPC_FIGHT, PILOT_HAND }) === held, 'and what is no number moves nothing');
  Object.assign(NPC_FIGHT, was.fight);
  for (const t of [1, 2, 3, 4, 5]) Object.assign(PILOT_HAND[t], was.hand[t]);
}
{
  const pilot = (far: number, turn = true): { brain: Shooter } => ({ brain: { far, turn, taken: false } });
  const turns = (l: { brain: Shooter }[]): string => l.map((p) => (p.brain.turn ? 'x' : '.')).join('');
  const l = [pilot(500), pilot(300), pilot(Infinity), pilot(400), pilot(900)];
  giveTurns(l, 2);
  ok(turns(l) === '.xxx.', 'two at once: the two nearest of those after the player may shoot, and whoever is after somebody else as they like');
  l[0].brain.far = 360;
  giveTurns(l, 2);
  ok(turns(l) === '.xxx.', 'one who comes a little nearer takes nobody\'s turn');
  l[0].brain.far = 200;
  giveTurns(l, 2);
  ok(turns(l) === 'xxx..', 'one who comes much nearer does');
  l[1].brain.far = Infinity;
  giveTurns(l, 2);
  ok(turns(l) === 'xxxx.', 'and one who breaks off hands it on');
  giveTurns(l, Infinity);
  ok(turns(l) === 'xxxxx', 'with no such rule everybody may');
  // As the manager asks it each frame: a big ship and three fighters after the player.
  SHIP_FLIGHT.handling = 'mark';
  NPC_FIGHT.flight = 'mine';
  const player = { key: 77, pos: V() };
  const out = (far: number, big: boolean) => ({ ready: true, type: { tier: 5 }, vehicle: { disposed: false, pos: V(0, 0, far), spec: { big } }, contact: { combat: null }, brain: { state: 'engage', target: player, far: 0, turn: true, taken: false } });
  const share = (ships: unknown[]): void => (NpcShipManager.prototype as unknown as { shareTurns(this: unknown): void }).shareTurns.call({ deps: { ships: { playerShip: player } }, ships });
  const near = [out(100, true), out(200, false), out(300, false), out(400, false)];
  share(near);
  ok(turns(near) === 'xxx.', 'a big ship close by takes neither of the two turns');
  const far = [out(900, true), out(200, false), out(300, false), out(400, false)];
  share(far);
  ok(turns(far) === 'xxx.', 'and waits for none when it is the farthest');
}

// ------------------------------------------------------------------------------------------ the pilots' own minds
interface Shot { from: THREE.Vector3; dir: THREE.Vector3; at: number; inherit: THREE.Vector3 }
/** Two made-up hulls a way apart in space, one with a pilot of `tier` in it who is after the other. */
function duel(tier: number, apart: THREE.Vector3, made = fighter()) {
  const yard = new Yard(0);
  const shots: Shot[] = [];
  let now = 0;
  const bolts = { bolts: [], fire: (from: THREE.Vector3, dir: THREE.Vector3, o: { inherit: THREE.Vector3 }) => shots.push({ from: from.clone(), dir: dir.clone(), at: now, inherit: o.inherit.clone() }) };
  const ships = new ShipContacts({ place: () => null, remove() {} } as never, bolts as never, () => null, () => null);
  const put = (m: ReturnType<typeof fighter>, at: THREE.Vector3): Vehicle => {
    const v = yard.put(m);
    v.space = true;
    v.body.setTranslation(at, true);
    v.pos.copy(at);
    v.weapon = { name: 'gun', projectile: 1, speed: 600, range: 512 };
    v.guns = [{ pos: V(0, 1, 2), dir: V(0, 0, 1) }];
    v.launch(150);
    v.update(1 / 60, yard.physics, null, () => -3000, () => -Infinity);
    return v;
  };
  const type = { id: 'made', name: 'made', family: 'made', hull: 'made', chassis: 'made', tier, faction: 'imperial' };
  const me = put(made, V());
  const them = put(fighter(), apart);
  ships.adopt(me, { faction: 'imperial', type: type as never });
  ships.adopt(them, { faction: 'rebel' });
  const group = { members: [] as unknown[], anchor: null, home: V(), route: [V(0, 0, 9000)], waypoint: 0, byHand: true, leash: 1e9, called: true, formation: 'arrow', spread: 1 };
  const ship = { vehicle: me, contact: ships.of(me)!, type, group, slot: 0 };
  group.members.push(ship);
  const dice = { next: 0.5 };
  const brain = new NpcBrain(ship as never, () => dice.next);
  me.autopilot = brain;
  const ctx = { ships, bolts, physics: null, projectileFor: () => null, effects: () => null, groundAt: null, space: true, mayFire: true };
  const still = { ...keysOf(), stickX: 0, stickY: 0, cruise: 150 };
  /** One frame as the game orders it; `hold` keeps the other ship where it is beside this one. */
  const step = (dt = 1 / 60, theirs: DriveInput = still): void => {
    me.update(dt, yard.physics, brain.drive, () => -3000, () => -Infinity);
    them.update(dt, yard.physics, theirs, () => -3000, () => -Infinity);
    now += dt;
    brain.think(dt, now, ctx as never);
    ships.update(dt, now, true);
    yard.physics.step(dt);
  };
  return { yard, me, them, brain, ships, ctx, shots, step, dice, clock: () => now };
}
{
  NPC_FIGHT.flight = 'stick';
  // The other ship straight ahead, going the same way: shot at where it is, for nothing of it moves beside this one.
  const d = duel(5, V(0, 0, 250));
  for (let k = 0; k < 90 && d.shots.length < 2; k++) d.step();
  ok(d.shots.length === 2, 'a pilot with a ship straight ahead shoots at it');
  const near = (s: Shot, p: THREE.Vector3): number => p.clone().sub(s.from).cross(s.dir).length();
  const mid = d.them.middle(V());
  const s = d.shots[1];
  const aside = near(s, mid);
  ok(aside < 0.3, `and the shot goes at the middle of its hull (${aside.toFixed(2)} m by it, where its underside is ${near(s, d.them.pos).toFixed(2)} m off)`);
}
{
  // The other ship's nose stays as it is and it slides to the side: told by its nose the shot would go straight on.
  const d = duel(5, V(0, 0, 250));
  const going = d.them.going.bind(d.them);
  d.them.going = (out) => going(out).add(V(60, 0, 0));
  for (let k = 0; k < 90 && !d.shots.length; k++) d.step();
  ok(d.shots.length === 1 && d.shots[0].dir.x > 0.06, `a ship that slides is led the way it goes and not the way it points (${(Math.asin(d.shots[0].dir.x) / DEG).toFixed(1)} degrees ahead of it)`);
  ok(d.shots[0].inherit.distanceTo(d.me.going(V())) < 1e-9, "and the bolt carries the way its own ship goes");
}
{
  NPC_FIGHT.flight = 'mine';
  SHIP_FLIGHT.handling = 'cursor';
  const d = duel(3, V(-600, 0, 600));
  for (let k = 0; k < 30; k++) d.step();
  ok(d.brain.drive.hand === undefined && Math.hypot(d.brain.drive.stickX!, d.brain.drive.stickY!) > 0.3, 'with the new flight off a computer flies by its stick, and has no hands on the other');
  SHIP_FLIGHT.handling = 'mark';
  for (let k = 0; k < 90; k++) d.step();
  ok(d.brain.drive.hand === d.brain.hands.hand && d.brain.hands.hand.on && d.brain.drive.share === PILOT_HAND[3].share, 'switched on in the air its hands take the ship up');
  const off = d.them.pos.clone().sub(d.me.pos).angleTo(noseOf(d.me)) / DEG;
  ok(off < 45, `and bring it round onto who it is after (${off.toFixed(0)} degrees off)`);
  SHIP_FLIGHT.handling = 'cursor';
  d.step();
  d.step();
  ok(d.brain.drive.hand === undefined && !d.brain.hands.hand.on, 'switched off again the stick has it back');
  const big = duel(3, V(-600, 0, 600), freighter());
  SHIP_FLIGHT.handling = 'mark';
  ok(big.me.spec.big === true, 'a hull longer than a fighter is a big ship');
  for (let k = 0; k < 30; k++) big.step();
  ok(big.brain.drive.hand === undefined && Math.hypot(big.brain.drive.stickX!, big.brain.drive.stickY!) > 0.3 && big.ships.of(big.me)!.combat!.stats.tough === 1, 'which flies by its stick with the switch on as well, and stands what it always did');
}
{
  // How long a pilot waits between shots, and that whoever has no turn holds its fire.
  SHIP_FLIGHT.handling = 'mark';
  for (const [pause, want] of [[0, 0.5], [1.2, 1.2]] as const) {
    const d = duel(2, V(0, 0, 250));
    const was = NPC_FIGHT.pause[2];
    NPC_FIGHT.pause[2] = pause;
    for (let k = 0; k < 300; k++) d.step(1 / 60, { ...keysOf(), stickX: 0, stickY: 0, cruise: d.me.cruise });
    NPC_FIGHT.pause[2] = was;
    const gaps = d.shots.slice(1).map((s, i) => s.at - d.shots[i].at);
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    ok(gaps.length >= 2 && Math.abs(mean - Math.max(want, d.ships.of(d.me)!.combat!.interval())) < 0.05, `a pause of ${pause} s between shots: one every ${mean.toFixed(2)} s`);
  }
  const big = duel(5, V(0, 0, 250), freighter());
  for (let k = 0; k < 300; k++) big.step(1 / 60, { ...keysOf(), stickX: 0, stickY: 0, cruise: big.me.cruise });
  const guns = big.ships.of(big.me)!.combat!.interval();
  const every = (big.shots[big.shots.length - 1].at - big.shots[0].at) / (big.shots.length - 1);
  ok(big.me.spec.big === true && NPC_FIGHT.pause[5] > guns * 1.5 && Math.abs(every - guns) < 0.02, `a big ship of the fifth tier leaves no pause: one shot every ${every.toFixed(2)} s, as fast as its guns go`);
  const d = duel(2, V(0, 0, 250));
  d.brain.turn = false;
  for (let k = 0; k < 120; k++) d.step();
  ok(d.shots.length === 0, 'a pilot whose turn it is not flies on and does not shoot');
}
{
  // Round and round: the other ship stands square to its left whichever way it turns, so it turns after it for good.
  SHIP_FLIGHT.handling = 'mark';
  const was = NPC_FIGHT.letGo;
  const circle = (flight: 'hand' | 'stick', letGo: number, fps = 60) => {
    NPC_FIGHT.flight = flight;
    NPC_FIGHT.letGo = letGo;
    const d = duel(3, V(300, 0, 0));
    d.them.going = (o) => d.me.going(o);
    const nose0 = V();
    let went = -1;
    let back = -1;
    let bent = 0;
    for (let k = 0; k < 20 * fps && back < 0; k++) {
      d.them.body.setTranslation(d.me.pos.clone().addScaledVector(V(1, 0, 0).applyQuaternion(d.me.attitude), 300), true);
      d.step(1 / fps);
      if (went < 0) {
        if (d.brain.state === 'breakoff') went = d.clock();
      } else if (d.brain.state !== 'breakoff') back = d.clock();
      else if (d.clock() - went > 1.5) {
        if (!nose0.lengthSq()) nose0.copy(noseOf(d.me));
        bent = Math.max(bent, nose0.angleTo(noseOf(d.me)) / DEG);
      }
    }
    return { went, lasted: back - went, bent };
  };
  const at60 = circle('hand', 5);
  const at144 = circle('hand', 5, 144);
  ok(at60.went > 5 && at60.went < 7, `a pilot who goes round and round with the one it fights lets go after about the seconds the dial says (5: ${at60.went.toFixed(1)})`);
  ok(at60.lasted > 2.4 && at60.lasted < 4.1 && at60.bent < 3, `flies straight on for ${at60.lasted.toFixed(1)} s (${at60.bent.toFixed(1)} degrees off its way at the most) and is back in the fight`);
  ok(Math.abs(at144.went - at60.went) < 0.15, `as soon at 144 frames as at 60 (${at144.went.toFixed(2)} and ${at60.went.toFixed(2)} s)`);
  ok(circle('hand', 0).went < 0, 'with the dial at nought it never lets go');
  ok(circle('stick', 5).went < 0, 'nor by its old stick, whatever the dial says');
  NPC_FIGHT.letGo = was;
  NPC_FIGHT.flight = 'mine';
}
{
  // Coming at one that stands still: by the hand it turns off sooner, for it slides on while it turns.
  SHIP_FLIGHT.handling = 'mark';
  const from = (flight: 'hand' | 'stick'): number => {
    NPC_FIGHT.flight = flight;
    const at = V(0, 0, 600);
    const d = duel(5, at);
    // (Put back each frame, and going nowhere.)
    d.them.going = (o) => o.set(0, 0, 0);
    for (let k = 0; k < 600; k++) {
      d.them.body.setTranslation(at, true);
      d.step();
      if (d.brain.state === 'breakoff') return d.me.pos.distanceTo(d.them.pos) / d.me.cruise;
    }
    return -1;
  };
  const [hand, stick] = [from('hand'), from('stick')];
  ok(hand > 1.2 && stick > 0 && stick < 1.1 && hand > stick + 0.3, `before a ship that stands still it turns off ${hand.toFixed(2)} s away by the hand, ${stick.toFixed(2)} by the stick`);
  NPC_FIGHT.flight = 'mine';
}
{
  // Somebody on its tail: a second and a half of it, then the roll that gives it away, then round that way.
  SHIP_FLIGHT.handling = 'mark';
  const seen = (side: number, chased: 'turn' | 'jink') => {
    NPC_FIGHT.chased = chased;
    const d = duel(3, V(0, 0, -200));
    d.dice.next = side > 0 ? 0.4 : 0.6;
    d.brain.drive.cruise = 150;
    let rolled = 0;
    let turned = 0;
    let first = -1;
    const nose0 = V();
    const followed: DriveInput = { ...keysOf(), stickX: 0, stickY: 0, cruise: 150 };
    for (let k = 0; k < 60 * 6; k++) {
      // (The one behind is stood there again each frame, its nose on this one.)
      const n = noseOf(d.me);
      const at = d.me.pos.clone().addScaledVector(n, -200);
      d.them.body.setTranslation(at, true);
      d.them.attitude.copy(d.me.attitude);
      d.step(1 / 60, followed);
      if (d.brain.state !== 'evade') {
        if (first >= 0) break;
        continue;
      }
      if (first < 0) {
        first = d.clock();
        nose0.copy(noseOf(d.me));
      }
      if (d.brain.drive.steer !== 0) rolled += d.brain.drive.steer / 60;
      else turned = V().crossVectors(nose0, noseOf(d.me)).y > 0 ? Math.max(turned, nose0.angleTo(noseOf(d.me)) / DEG) : Math.min(turned, -nose0.angleTo(noseOf(d.me)) / DEG);
    }
    return { first, lasted: d.clock() - first, rolled, turned };
  };
  const left = seen(1, 'turn');
  ok(left.first > 1 && left.first < 4.5, `a pilot bears somebody on its tail for a while (${left.first.toFixed(1)} s, the time it took to see them in it)`);
  ok(left.rolled < -0.3 && left.turned > 60, `then it rolls left, and then turns hard to the left (${left.turned.toFixed(0)} degrees at the most)`);
  const right = seen(-1, 'turn');
  ok(right.rolled > 0.3 && right.turned < -60, 'or right, and then hard to the right');
  ok(left.lasted > 2.3 && left.lasted < 3.8, `and after ${left.lasted.toFixed(1)} s it is back in the fight`);
  const jink = seen(1, 'jink');
  ok(jink.first < 0 && jink.rolled === 0, 'asked to jink instead, it minds nobody behind it until it is hit, as by the stick');
  NPC_FIGHT.chased = 'turn';
}
{
  const ships = src('src/space/npcShips.ts');
  ok(/this\.shareTurns\(\);\n    const p = this\.deps\.playerPos;/.test(ships) && /giveTurns\(this\.ships, most\);/.test(ships), 'the turns are given out once a frame, before any of them thinks');
  ok(/if \(combat && s\.vehicle\.spec\.big === false && combat\.stats\.tough !== toughOf\(s\.type\.tier\)\) ships\.refit\(s\.vehicle\);/.test(ships), "and a fighter in the air is made as strong as the dials say when they or the switch have moved");
  ok(ships.includes('fighter: npcByHand() && flownFromSeat(hullDef)'), "a computer's long fighter is one while they fly by the new hand");
}

// ------------------------------------------------------------------------------------------ nothing made
{
  const gc = (globalThis as { gc?: (o?: { type: 'minor' }) => void }).gc;
  if (gc) {
    const young = (): number => v8.getHeapSpaceStatistics().find((s) => s.space_name === 'new_space')!.space_used_size;
    const crew = Array.from({ length: 30 }, (_, i) => {
      const p = newPilotHand();
      wish(p, V(Math.sin(i), 0.1, Math.cos(i)).normalize(), 90.5, 100.5);
      p.hand.on = true;
      p.hand.frame.top = 200.5;
      return { p, d: { ...keysOf(), hand: undefined, pull: 0, drift: false, share: 1, tune: undefined } as DriveInput, q: { x: 0.01, y: 0.02, z: 0.01, w: 0.99 }, brain: { far: 100.5 + i, turn: true, taken: false } };
    });
    const clock = { t: 0.5 };
    const frame = (): void => {
      const t = (clock.t += 0.013);
      for (let i = 0; i < crew.length; i++) {
        const c = crew[i];
        c.p.way.x = Math.sin(t + i);
        c.p.way.y = 0.01;
        c.p.way.z = Math.cos(t + i);
        c.p.cruise = 100.5 + 20.5 * Math.sin(t);
        c.p.urgent = i % 7 === 0;
        pilotKeys(c.p, c.q, PILOT_HAND[(i % 5) + 1], c.d);
        c.brain.far = 300.5 + 200.5 * Math.sin(t * 0.3 + i);
      }
      giveTurns(crew, shootersNow());
      for (let i = 0; i < crew.length; i++) if (toughOf((i % 5) + 1) > 9 || pauseOf((i % 5) + 1) > 9) throw new Error('no');
    };
    for (let k = 0; k < 20000; k++) frame();
    let best = Infinity;
    for (let tries = 0; tries < 6; tries++) {
      gc({ type: 'minor' });
      const a = young();
      for (let k = 0; k < 2000; k++) frame();
      const made = young() - a;
      if (made >= 0) best = Math.min(best, made / 2000);
    }
    ok(best < 8, `the hands, the turns and the dials of thirty ships make nothing in a frame (${best.toFixed(1)} bytes)`);
  } else console.log('skip thirty ships make nothing: run with node --expose-gc to measure');
}

// ------------------------------------------------------------------------------------------ which ships are big
{
  ok(!isBigShip(18, false) && isBigShip(18.1, false) && !isBigShip(40, true), 'a ship longer than eighteen metres is a big one, unless it counts as a fighter');
  ok(flownFromSeat({ cockpit: {}, cells: [{ index: 0 }] }) && !flownFromSeat({ cockpit: {}, cells: [{ index: 1 }] }) && !flownFromSeat({ cells: [] }), 'one is flown from a seat where it has a cockpit and no rooms');
  const b = (l: number): { min: [number, number, number]; max: [number, number, number] } => ({ min: [-5, 0, -l / 2], max: [5, 4, l / 2] });
  const long = specFor('ship', 'x', 'x', b(30), { big: false });
  const short = specFor('ship', 'x', 'x', b(10));
  ok(long.big === false && long.turnRate === short.turnRate && long.maxSpeed === short.maxSpeed && long.mass === short.mass && long.inertia === short.inertia, 'a long fighter handles as a short one');
  ok(specFor('ship', 'x', 'x', b(30)).big === true && specFor('ship', 'x', 'x', b(BIG_SHIP)).big === false && specFor('speederbike', 'x', 'x', b(30)).big === undefined, 'and left to its length a ship is what it always was');
}
if (HAVE_SHIPS) {
  const garage = await realGarage();
  const spawn = async (id: string, kind: 'mark' | 'cursor', over: Record<string, unknown> = {}): Promise<Vehicle> => {
    SHIP_FLIGHT.handling = kind;
    const def = (garage as unknown as { find(id: string): Record<string, unknown> }).find(id);
    return quiet(() => (garage as unknown as { spawn(...a: unknown[]): Promise<Vehicle> }).spawn({ ...def, ...over }, Physics.local(0), new THREE.Scene(), 0, 0, 0, 0, 'ship'));
  };
  const light = await spawn('blacksun_light_s01', 'cursor');
  const length = light.spec.bounds.max[2] - light.spec.bounds.min[2];
  ok(length > BIG_SHIP && light.spec.big === false, `a Black Sun light fighter, ${length.toFixed(1)} m long with the booster it has, is a fighter by either flight`);
  for (const id of ['ywing', 'blacksun_medium_s01', 'blacksun_heavy_s01', 'hutt_medium_s01', 'hutt_heavy_s01']) {
    const was = await spawn(id, 'cursor');
    const now = await spawn(id, 'mark');
    ok(was.spec.big === true && now.spec.big === false && now.spec.turnRate > was.spec.turnRate * 2, `${id}: a big ship as it always was, a fighter in the new flight`);
  }
  for (const id of ['yt1300', 'decimator', 'npc_lambdashuttle']) {
    const now = await spawn(id, 'mark');
    ok(now.spec.big === true, `${id}: a big ship by either`);
  }
  const copy = await spawn('blacksun_medium_s01', 'cursor', { cockpit: null, fighter: true });
  ok(copy.spec.big === false, "a computer's copy has no cockpit, and is what whoever stands it says");
} else console.log('skip which of the real ships are fighters: no converted ships here');

SHIP_FLIGHT.handling = saved.handling;
NPC_FIGHT.flight = saved.flight;
console.log(`\n${checks} checks passed`);
process.exit(0);
