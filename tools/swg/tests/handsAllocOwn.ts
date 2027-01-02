// What the player's hands do every frame, one path a node process. A ship flown by pointing (src/space/shipHand.ts over shipFlight.ts): `fly`, the hands and the flight as the
// vehicle steps them, in air and in space, pulling, rolling, boosting and sliding with the mouse moving; `slow`, the hands over the old
// flight; `views`, the view from behind, the seat's and the shake; `lead`, the lead on a ship that turns and the mark going along
// with it; `turn`, a turn part of the way between two (src/core/turnBetween.ts). And `gun`, the new guns' own rules (src/combat/gunRules.ts)
// as the gunner runs them: four kinds fired, heated, cooled and loaded by turns, the kick, the stray and the scope. `sight`, whom the sight
// is on (src/combat/aimAsk.ts), asked twenty times a second and kept between, with a slug's curve and the land out past what is solid.
// Not a test itself: `handsAlloc.test.ts` runs each in twelve processes at once.
//
// Run: node --expose-gc --allow-natives-syntax tools/swg/tests/handsAllocOwn.ts <path> [profile]
import * as THREE from 'three';
import { tell } from './allocLoop.ts';
import { Kept2, Kept3 } from '../../../src/core/keptRecords.ts';
import { airframe, stepFlightOf } from '../../../src/space/shipFlight.ts';
import { LEAD, holdOn, leadTurningOf, lookBehind, lookFromSeat, markAtNose, moveMarkOf, newShipHand, shakeOf, stepHandOf, stepHandSlowOf, takeShip } from '../../../src/space/shipHand.ts';
import { newTurnBetween, turnBetween } from '../../../src/core/turnBetween.ts';
import { GUN_FRAME, GunHand, GunKick, GunScope, NEW_GUNS } from '../../../src/combat/gunRules.ts';
import { AimAsk, type AimWorld } from '../../../src/combat/aimAsk.ts';

const PATH = process.argv[2] ?? 'fly';
const MANY = 4096;
const row = (f: (i: number) => number): Float64Array => Float64Array.from({ length: MANY }, (_, i) => f(i));
const dts = row((i) => [1 / 144, 1 / 120, 1 / 170][i % 3]);
const across = row((i) => 0.004 * Math.sin(i / 200));
const down = row((i) => 0.003 * Math.cos(i / 130));
const bends = row((i) => Math.sin(i / 90));
// A frame's seconds as the game hands them on: the engine's own numbers (the list holds something that is no number too).
const DTS: unknown[] = [1 / 144, 1 / 75, 1 / 40, 'not a number'];
let k = 0;

const h = newShipHand();
const numbers = { maxSpeed: 90.5, boostSpeed: 140.5, accel: 30.5, brake: 30.5, turnRate: 1.1, inertia: 0.45 };
airframe(numbers, false, h.frame);
takeShip(h, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: 0, z: 60 }, { x: 0, y: 0, z: 0 }, 0.7, true);
markAtNose(h, h.flight.q);
const LEFT = new Kept3(1, 0.01, 0.01);
const UP = new Kept3(0.01, 1, 0.01);
const done = { pulled: 0, rolled: 0, space: 0, leads: 0, shots: 0, vents: 0, asked: 0 };
function fly(): void {
  k = (k + 1) & (MANY - 1);
  const space = k > 3000;
  airframe(numbers, space, h.frame);
  const i = h.input;
  const now = h.now;
  i.throttle = (k & 2047) < 1800 ? 1 : -1;
  i.boost = (k & 1023) < 200;
  i.drift = (k & 2047) > 1950;
  i.pull = (k & 1023) > 950 ? 1 : 0;
  i.roll = (k & 1023) > 800 && (k & 1023) < 900 ? 1 : 0;
  now.dt = dts[k];
  now.air = space ? 0 : 1;
  now.lean = 0.7;
  now.grip = 1;
  now.right = across[k];
  now.down = down[k];
  moveMarkOf(h, LEFT, UP);
  stepHandOf(h);
  stepFlightOf(h.flight, h.frame, i, now);
  if (i.pull) done.pulled++;
  if (i.roll) done.rolled++;
  if (space) done.space++;
}
const look = { way: new Kept3(), up: new Kept3() };
const shake = new Kept2();
function views(): void {
  k = (k + 1) & (MANY - 1);
  const dt = DTS[k % 3] as number;
  h.flight.spin.x = across[k] * 20;
  lookBehind(h, look);
  lookFromSeat(h, dt, look);
  shakeOf(h, dt, shake);
}
const rel = new Kept3(300.5, 20.5, 400.5);
const vel = new Kept3(80.5, 0.5, 0.5);
const acc = new Kept3(0.5, 0.5, 30.5);
const own = new Kept3(0.5, 0.5, 70.5);
const out = new Kept3();
const dir = new Kept3(0.1, 0.1, 0.98);
function lead(): void {
  k = (k + 1) & (MANY - 1);
  rel.x = 300 * bends[k];
  acc.z = 30 * bends[(k * 3) & (MANY - 1)];
  dir.x = 0.1 * bends[k];
  LEAD.speed = 600;
  LEAD.share = 1;
  leadTurningOf(rel, vel, acc, own, out);
  if (LEAD.time > 0) done.leads++;
  holdOn(h, rel, dir);
}
function slow(): void {
  k = (k + 1) & (MANY - 1);
  h.now.rate = 1.5;
  h.now.inertia = 0.45;
  h.now.dt = dts[k];
  h.now.right = across[k];
  h.now.down = down[k];
  moveMarkOf(h, LEFT, UP);
  stepHandSlowOf(h, h.flight.q, h.flight.spin);
}
const from = Array.from({ length: 64 }, (_, i) => new THREE.Quaternion().setFromEuler(new THREE.Euler(i / 40, i / 9, i / 70)));
const turned = newTurnBetween();
function turn(): void {
  k = (k + 1) & (MANY - 1);
  turned.k = (k & 255) / 256;
  turnBetween(from[k & 63], from[(k >> 6) & 63], turned);
}
// Four of them, one that heats, one that works up, one that is charged and one that is loaded: what a player has on the back. (All eleven
// through one line of code are more shapes than the engine keeps by heart, and it then makes a number of every one it reads.)
const guns = [NEW_GUNS.heavy, NEW_GUNS.repeater, NEW_GUNS.disruptor, NEW_GUNS.slug].map((g) => new GunHand(g, () => 0.5));
const kick = new GunKick();
const scope = new GunScope();
const refire = { primary: 0.5, alt: 0.5 };
const aims = row((i) => Math.min(1, (i & 511) / 200));
const who = { postureSpread: 0.75 };
const seen = { open: 0.5, zoom: 0.5, lift: 0.5, vent: 0.5 };
let of = 0;
// (In the two halves the game has it in, `BountyHunterKit.stepHands` and `shootNew`.)
function gun(): void {
  gunHands();
  gunShoot();
}
function gunHands(): void {
  k = (k + 1) & (MANY - 1);
  if ((k & 511) === 0) of = (of + 1) % guns.length;
  const g = guns[of].gun;
  const aiming = (k & 511) > 200;
  GUN_FRAME.dt = dts[k];
  scope.aim = aims[k];
  scope.wheel = (k & 127) === 5 && aiming ? -1 : 0;
  scope.frame(g, aiming, (k & 255) > 190, (k & 63) < 20, false);
  for (let i = 0; i < guns.length; i++) guns[i].step();
  kick.step();
}
function gunShoot(): void {
  const hand = guns[of];
  const g = hand.gun;
  const aiming = (k & 511) > 200;
  hand.aim += ((aiming ? 1 : 0) - hand.aim) * 0.1;
  if ((k & 511) === 480) hand.coolNow();
  for (let i = 0; i < 8; i++) {
    const which = hand.pull(i > 0, (k & 1023) < 40, (k & 2047) > 2020, refire);
    if (!which) break;
    const feel = which === 'primary' ? g.primary : g.alt!;
    hand.charge = 0;
    hand.fired(feel);
    kick.add(feel.kick, 0.4);
    done.shots++;
  }
  hand.strayNow(g.primary, g.profile.primary, who);
  seen.open = hand.open;
  seen.zoom = scope.zoom;
  seen.lift = kick.lift + scope.lift;
  if (hand.ventT < 0) return;
  seen.vent = hand.vented;
  done.vents++;
}
const sightAsk = new AimAsk();
const him = { key: 3, dead: false } as never;
const WAYS = row((i) => [30.5, 150.5, 260.5, Infinity][(i >> 5) & 3]);
const sightWorld: AimWorld = {
  // (The land's own rows and the engine's answer, as numbers out of a list: what those two make is theirs.)
  meet: (q) => {
    const far = WAYS[k];
    if (far > q.len) return;
    q.far = far;
    if (k & 32) q.who = him;
  },
  ground: (at) => void (at.y = bends[k] * 4),
};
const told = { far: 0.5, lit: 0 };
function sight(): void {
  k = (k + 1) & (MANY - 1);
  GUN_FRAME.dt = dts[k];
  const a = sightAsk;
  if (a.due()) {
    a.oy = 1.6;
    a.dx = across[k];
    a.dy = down[k];
    a.dz = 1;
    a.reach = 900.5;
    a.speed = k & 512 ? 260.5 : 0;
    a.fall = k & 512 ? 9.8 : 0;
    a.open = true;
    a.ask(sightWorld);
    done.asked++;
  }
  if (a.far === a.far) told.far = a.far;
  if (a.sure) told.lit++;
}
if (PATH === 'views' || PATH === 'slow') for (let j = 0; j < 2500; j++) fly();
const step = ({ fly, views, lead, slow, turn, gun, sight } as Record<string, () => void>)[PATH];
await tell(step, () => done);
