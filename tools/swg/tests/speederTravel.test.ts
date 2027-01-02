// Getting about by the grip handling (`RACE_TUNE.travel` 'grip'): a speeder bike and a landspeeder in traversal mode, which
// otherwise go on their hover springs, driven by the race drive at speeds of their own over the game's own Vehicle and Rapier.
//
// What is held: with the switch off nothing of it runs; on, only the ridden hull is taken, and one let go of at speed rolls to a
// stand and goes back to its springs; a bike and a landspeeder reach the speeds they are given and no more; they drive alike at 20,
// 60 and 144 frames a second; Space hops one that is slow and slides one that is fast; no wall, fall or empty boost breaks an engine
// part or wrecks the hull, unless a fast head-on is asked to; racing mode is taken and left at speed without a jump; and a long
// skiff is held off the ground by its own length. Nothing is game data: boxes of the game's sizes, invented ground, round numbers.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Physics, RAPIER } from '../../../src/core/physics.ts';
import { Vehicle, specFor, type DriveInput, type VehicleSpec } from '../../../src/vehicles/vehicle.ts';
import { attachRace, type RaceDrive } from '../../../src/vehicles/raceDrive.ts';
import { RACE_TUNE, readRaceHatch, tuneRace } from '../../../src/vehicles/raceTune.ts';
import { TRAVELS, tuneGrip } from '../../../src/vehicles/gripDrive.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const D = 180 / Math.PI, KMH = 3.6;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
type G = (x: number, z: number) => number;
const FLAT: G = () => 0;
interface Make { name: string; seated: boolean; bounds: VehicleSpec['bounds']; box: [number, number, number] }
const BIKE: Make = { name: 'a speeder bike', seated: false, bounds: { min: [-0.45, 0, -2.05], max: [0.45, 1.16, 2.05] }, box: [1, 1.3, 3.6] };
const CAR: Make = { name: 'a landspeeder', seated: true, bounds: { min: [-1.3, 0, -2.4], max: [1.3, 1.3, 2.4] }, box: [2.6, 1.3, 4.8] };
const SKIFF: Make = { name: 'a skiff', seated: true, bounds: { min: [-1.6, 0, -5], max: [1.6, 2, 5] }, box: [3.2, 2, 10] };

interface Run { physics: Physics; v: Vehicle; race: RaceDrive; g: G; input: DriveInput; ridden: boolean }
async function make(m: Make, o: { g?: G; world?: (p: Physics) => void } = {}): Promise<Run> {
  const physics = await Physics.create();
  const g = o.g ?? FLAT;
  o.world?.(physics);
  const spec = specFor('speederbike', m.name, m.name, m.bounds);
  spec.hull = 'box';
  spec.raceBox = m.box;
  const v = new Vehicle(spec, new THREE.Group(), physics, new THREE.Scene(), 0, g(0, 0) + 0.65, 0, 0);
  const race = attachRace(v, 'bike', { ground: { near: g, far: (i, j) => g(i * 16, j * 16), farStep: 16, farX: () => 0, farZ: () => 0, water: () => -Infinity } })!;
  race.rng = () => 0.4;
  race.seated = m.seated;
  physics.stepOnce();
  return { physics, v, race, g, ridden: true, input: { throttle: 0, steer: 0, heading: null, boost: false, slide: false, hop: false, up: false, down: false, vertical: 0 } };
}
function frame(r: Run, dt = 1 / 60): void {
  r.race.ridden = r.ridden;
  r.v.justHit = 0;
  r.v.update(dt, r.physics, r.ridden ? r.input : null, r.g, () => -Infinity, () => false, () => -Infinity);
  r.physics.step(dt);
}
const speedOf = (r: Run): number => {
  const l = r.v.body.linvel();
  return Math.hypot(l.x, l.z);
};
function go(r: Run, secs: number, input: Partial<DriveInput> = {}, fps = 60): { turned: number; most: number; high: number; jump: number } {
  Object.assign(r.input, { throttle: 0, steer: 0, heading: null, boost: false, slide: false, hop: false }, input);
  let turned = 0, was = r.v.heading, most = 0, high = -Infinity, jump = 0, sp = speedOf(r);
  for (let k = 0; k < secs * fps && !r.v.destroyed; k++) {
    frame(r, 1 / fps);
    r.input.hop = false;
    turned += wrap(r.v.heading - was);
    was = r.v.heading;
    const now = speedOf(r);
    if (k > 1) jump = Math.max(jump, Math.abs(now - sp));
    sp = now;
    most = Math.max(most, now);
    high = Math.max(high, r.v.pos.y + r.v.spec.bounds.min[1] - r.g(r.v.pos.x, r.v.pos.z));
  }
  return { turned: turned * D, most, high, jump };
}
const box = (p: Physics, x: number, y: number, z: number, w: number, h: number, l: number) => p.world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, l / 2).setTranslation(x, y, z));
const kmh = (ms: number) => `${Math.round(ms * KMH)} km/h`;

console.log('--- the switch');
ok(RACE_TUNE.travel === 'springs', 'a session starts with speeders on their springs');
for (const handling of ['lag', 'grip'] as const) {
  tuneRace({ handling });
  const r = await make(BIKE);
  const { most } = go(r, 8, { throttle: 1 });
  ok(!r.race.active && !r.race.travels && most * KMH < 70, `with it off and the racing on '${handling}' a bike in traversal mode is on its springs (${kmh(most)})`);
}
tuneRace({ handling: 'lag', travel: 'grip' });
{
  const r = await make(BIKE);
  go(r, 2, { throttle: 1 });
  ok(!r.race.active, 'and with it on but the racing as it was, the same: it is the grip handling or nothing');
}
tuneRace({ travel: 'springs' });
ok(!readRaceHatch(() => 'all') && RACE_TUNE.travel === ('grip' as string) && RACE_TUNE.handling === ('grip' as string) && RACE_TUNE.chase === ('close' as string), "the hatch at load with 'all' starts with pods, bikes and speeders on it");

console.log('--- driving');
const tops: Record<string, number> = {};
for (const m of [BIKE, CAR, SKIFF]) {
  const r = await make(m);
  const plain = go(r, 25, { throttle: 1 });
  tops[m.name] = plain.most;
  const boosted = go(r, 4, { throttle: 1, boost: true });
  ok(r.race.active && !r.race.grip.drive.slip && plain.most * KMH > 160 && plain.most * KMH < 215, `${m.name} goes ${kmh(plain.most)}, and ${kmh(boosted.most)} on the boost`);
  go(r, 9, { throttle: -1 });
  ok(speedOf(r) < 5 && r.race.h < 0, `...and the brake stops it and backs it up (${kmh(speedOf(r))})`);
  go(r, 1.5, {});
  const stood = go(r, 2, { steer: 1 });
  ok(Math.abs(stood.turned) > 60 && speedOf(r) < 1, `...and it turns where it stands (${Math.round(Math.abs(stood.turned))} degrees in two seconds)`);
}
ok(tops['a landspeeder'] < tops['a speeder bike'], 'a landspeeder is the slower of the two');
{
  const was = [TRAVELS.bike.kmh, TRAVELS.seated.kmh];
  ok(tuneGrip({ bike: { kmh: 75 }, seated: { kmh: 65 } }).length === 0, 'how fast each goes is a number of its own');
  for (const [m, want] of [[BIKE, 75], [CAR, 65]] as const) {
    const r = await make(m);
    const { most } = go(r, 15, { throttle: 1 });
    ok(Math.abs(most * KMH - want) < 2, `...${m.name} set to ${want} goes ${kmh(most)}`);
  }
  tuneGrip({ bike: { kmh: was[0] }, seated: { kmh: was[1] } });
}
const hills: G = (x, z) => 3 * Math.sin(x * 0.021) + 4 * Math.sin(z * 0.013 + 1) + 0.6 * Math.sin(x * 0.17 + z * 0.11);
for (const m of [BIKE, CAR]) {
  const ends: [number, number][] = [];
  for (const fps of [20, 60, 144]) {
    const r = await make(m, { g: hills });
    for (let s = 0; s < 12; s++) go(r, 1, { throttle: s % 7 === 5 ? -1 : 1, steer: s % 5 === 2 ? 1 : 0, heading: s % 5 === 2 ? null : 0.4 * Math.sin(s), boost: s > 7 }, fps);
    ends.push([r.v.pos.x, r.v.pos.z]);
  }
  const off = Math.max(...ends.map((e) => Math.hypot(e[0] - ends[1][0], e[1] - ends[1][1])));
  ok(off < 12, `${m.name} drives alike at 20, 60 and 144 frames a second (${off.toFixed(1)} m apart after 12 s)`);
}
{
  // A long hull over sharp ground: its lowest corner against the ground under it.
  const r = await make(SKIFF, { g: (x, z) => 5 * Math.sin(z * 0.05) + 1.2 * Math.sin(z * 0.19 + x * 0.05) });
  let under = 0;
  const p = new THREE.Vector3();
  for (let k = 0; k < 20 * 60; k++) {
    Object.assign(r.input, { throttle: 1, heading: 0.3 });
    frame(r);
    // (Stood level on a slope to begin with, it has a moment to lie along it.)
    if (k < 60) continue;
    for (const z of [-5, 5]) for (const x of [-1.6, 1.6]) {
      p.set(x, 0, z).applyQuaternion(r.v.group.quaternion).add(r.v.pos);
      under = Math.max(under, r.g(p.x, p.z) - p.y);
    }
  }
  ok(under < 0.7 && !r.v.destroyed, `ten metres of skiff over sharp dunes at ${kmh(speedOf(r))} never has a corner more than ${under.toFixed(2)} m in the sand`);
}

console.log('--- Space');
for (const fps of [30, 144]) {
  const r = await make(BIKE);
  go(r, 1, {}, fps);
  const stood = r.v.pos.y;
  ok(r.race.hops, 'standing, Space is the hop');
  const up = go(r, 1.5, { hop: true }, fps).high;
  ok(up - stood > 0.7 && up - stood < 2.5 && Math.abs(r.v.pos.y - stood) < 0.1 && r.v.hp === r.v.maxHp, `...${(up - stood).toFixed(1)} m up and down again unhurt, at ${fps} frames a second`);
  go(r, 8, { throttle: 1 }, fps);
  ok(!r.race.hops, '...and at speed it is the slide');
  const high = go(r, 0.5, { throttle: 1, hop: true }, fps).high;
  go(r, 1.2, { throttle: 1, steer: 1, slide: true }, fps);
  ok(high - stood < 0.3 && Math.abs(r.race.grip.slip) * D > 15, `...the nose ${Math.round(Math.abs(r.race.grip.slip) * D)} degrees round, and no hop`);
}

console.log('--- what it meets');
for (const m of [BIKE, CAR]) {
  const r = await make(m, { world: (p) => box(p, 0, 5, 420, 60, 10, 10) });
  const { most } = go(r, 16, { throttle: 1 });
  ok(!r.v.destroyed && r.v.hp >= RACE_TUNE.wearFloor - 1e-6 && r.v.hp < r.v.maxHp && r.race.engines.mean === 0, `${m.name} into a house at ${kmh(most)} stops, keeps ${Math.round(r.v.hp)} of ${r.v.maxHp} and breaks no engine part`);
  go(r, 1.2, { throttle: -1 });
  go(r, 2, { steer: 1 });
  const z = r.v.pos.z;
  go(r, 3, { throttle: 1 });
  ok(Math.hypot(r.v.pos.x, r.v.pos.z - z) > 10 && speedOf(r) > 8, '...and it backs off, turns and drives away');
}
tuneRace({ travelCrash: 'crash' });
{
  const r = await make(BIKE, { world: (p) => box(p, 0, 5, 420, 60, 10, 10) });
  go(r, 16, { throttle: 1 });
  ok(r.v.destroyed, "with `travelCrash` 'crash' it is the end of it, as in a race");
}
tuneRace({ travelCrash: 'stop' });
{
  const r = await make(BIKE);
  go(r, 20, { throttle: 1, boost: true });
  let said = '';
  let dry = false;
  for (let k = 0; k < 30; k++) {
    go(r, 0.5, { throttle: 1, boost: true });
    said += r.race.takeNote();
    dry ||= r.race.locked;
  }
  ok(dry && said === '' && r.race.engines.burnBits === 0 && r.v.overheated === 0, 'the boost run dry sets nothing on fire and says nothing; it is just out');
  go(r, 20, { throttle: 1 });
  ok(r.v.meter > 0.99 && !r.race.locked, '...and the meter fills again');
}

console.log('--- taken and handed back');
{
  const r = await make(BIKE);
  go(r, 10, { throttle: 1 });
  const was = speedOf(r);
  ok(r.race.setMode(r.v, 'racing') === '', 'U at speed: racing mode');
  const a = go(r, 3, { throttle: 1 });
  ok(r.race.active && !r.race.travels && a.jump < 2.5 && speedOf(r) > was - 5, `...with no jump in its speed (${a.jump.toFixed(1)} m/s in a frame at the most)`);
  go(r, 5, { throttle: 1, boost: true });
  const fast = speedOf(r);
  ok(r.race.setMode(r.v, 'traversal') === '', `...and back out of it at ${kmh(fast)}`);
  const b = go(r, 6, { throttle: 1 });
  ok(r.race.travels && r.race.active && b.jump < 2.5 && Math.abs(speedOf(r) - tops['a speeder bike']) < 2, `...easing down to ${kmh(speedOf(r))}, no more than ${b.jump.toFixed(1)} m/s in a frame`);
}
{
  const r = await make(CAR);
  go(r, 10, { throttle: 1 });
  const x = r.v.pos.z;
  r.ridden = false;
  go(r, 1);
  ok(r.race.active, 'the rider off at speed, it is kept');
  go(r, 30);
  ok(!r.race.active && speedOf(r) < 0.3 && r.v.hp === r.v.maxHp && r.v.body.gravityScale() === 1, `...until it has rolled to a stand ${Math.round(r.v.pos.z - x)} m on, and then its springs have it`);
  const y = r.v.pos.y;
  go(r, 2);
  r.ridden = true;
  go(r, 1);
  ok(r.race.active && Math.abs(r.v.pos.y - y) < 0.25, '...and ridden again it is taken again, with no lurch');
}
{
  const r = await make(BIKE);
  go(r, 10, { throttle: 1 });
  tuneRace({ travel: 'springs' });
  const c = go(r, 8, { throttle: 1 });
  ok(!r.race.active && !r.v.destroyed && r.v.hp === r.v.maxHp && speedOf(r) * KMH < 80, `the switch put off at speed: its springs bring it down to ${kmh(speedOf(r))} unhurt (${c.jump.toFixed(1)} m/s in a frame at the most)`);
}
{
  // Drawn between the physics' steps: at a screen faster than they are, a hull in a bend turns and moves by even shares a frame.
  tuneRace({ travel: 'grip' });
  const even = async (fps: number): Promise<{ turn: number; way: number; lag: number }> => {
    const r = await make(BIKE, { g: (x, z) => 0.6 * Math.sin(x / 9) * Math.cos(z / 11) });
    go(r, 8, { throttle: 1 }, fps);
    Object.assign(r.input, { throttle: 1, steer: 1 });
    const q = new THREE.Quaternion().copy(r.v.group.quaternion);
    const p = r.v.group.position.clone();
    let turn = 0, way = 0, lag = 0, t0 = Number.NaN, w0 = Number.NaN;
    for (let k = 0; k < 2 * fps; k++) {
      frame(r, 1 / fps);
      const t = q.angleTo(r.v.group.quaternion) * D, w = p.distanceTo(r.v.group.position);
      if (k > fps / 2) {
        turn = Math.max(turn, Math.abs(t - t0));
        way = Math.max(way, Math.abs(w - w0) / Math.max(1e-6, w));
        const b = r.v.body.translation();
        lag = Math.max(lag, Math.hypot(b.x - r.v.group.position.x, b.z - r.v.group.position.z));
      }
      t0 = t;
      w0 = w;
      q.copy(r.v.group.quaternion);
      p.copy(r.v.group.position);
    }
    return { turn, way, lag };
  };
  for (const fps of [120, 144]) {
    const e = await even(fps);
    ok(e.turn < 0.35 && e.way < 0.12 && e.lag < 1.2, `at ${fps} frames a second it is drawn turning evenly (${e.turn.toFixed(2)}° at the most between two frames' turns) and moving evenly (${(e.way * 100).toFixed(0)}%), within ${e.lag.toFixed(2)} m of its body`);
  }
}
console.log(`\n${checks} checks passed`);
