// The grip handling (`RACE_TUNE.handling` 'grip': src/vehicles/gripDrive.ts and the race drive's own part of it) driving the
// game's own Vehicle over real Rapier worlds, and the close view (`RACE_TUNE.chase` 'close', src/vehicles/raceView.ts).
//
// What is held: a hull drives alike at 20, 60 and 144 frames a second; slowed it turns tighter, stopped it turns where it stands,
// and off a wall it turns and backs away; a fast head-on with a house is the end of it and a glance is not; a tap on the tail of a
// hull going nearly as fast costs next to nothing; ramps, decks, roofs, kerbs and arches are driven over, landed on and passed
// under; no race wall is ever gone through; falls and scrapes wear the hull to its floor and no further; a hull nobody drives
// stands on a slope; the handling is switched either way at speed without a jump; a pause, a put-back and a hand-over hold; and
// with the switch off nothing of it runs. The view stands where the hull goes, points where the mouse does, and lets go cleanly.
// Nothing is game data: boxes of the game's sizes, invented ground, round numbers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Physics, RAPIER } from '../../../src/core/physics.ts';
import { Vehicle, specFor, type DriveInput, type VehicleSpec } from '../../../src/vehicles/vehicle.ts';
import { RACE_CLOCK, attachRace, type RaceDeps, type RaceDrive } from '../../../src/vehicles/raceDrive.ts';
import { RACE_TUNE, readRaceHatch, tuneRace } from '../../../src/vehicles/raceTune.ts';
import { GRIP_TUNE, boxFeelers, podFeelers, thinNose, tuneGrip } from '../../../src/vehicles/gripDrive.ts';
import { DRIVE_TUNE } from '../../../src/vehicles/driveModel.ts';
import { NEAR, newRide } from '../../../src/vehicles/rideModel.ts';
import { CLOSE_VIEW, LOOK_MOST, easeFovOut, newCloseInput, newClosePlace, newCloseView, newRaceView, newRaceViewOut, releaseRaceView, steadyWay, steerRaceView, stepCloseView, type RaceViewInput } from '../../../src/vehicles/raceView.ts';
import { RaceWallSet } from '../../../src/race/raceWalls.ts';
import { COURSE_TUNE } from '../../../src/race/courseTune.ts';
import { mendEngines } from '../../../src/vehicles/drivetrain.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const D = 180 / Math.PI;
const turnOf = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
type G = (x: number, z: number) => number;
type Kind = 'pod' | 'bike';
const FLAT: G = () => 0;
const BOUNDS: Record<Kind, VehicleSpec['bounds']> = { pod: { min: [-3, 0, -6], max: [3, 2.5, 6] }, bike: { min: [-0.45, 0, -2.05], max: [0.45, 1.16, 2.05] } };
const BOXES: Record<Kind, [number, number, number]> = { pod: [7, 3, 15], bike: [1, 1.3, 3.6] };
const RIDE: Record<Kind, number> = { pod: 1.2, bike: 0.65 };

interface Run { physics: Physics; v: Vehicle; race: RaceDrive; g: G; input: DriveInput }
function stand(physics: Physics, kind: Kind, g: G, x: number, z: number, heading: number, deps: Partial<RaceDeps> = {}): { v: Vehicle; race: RaceDrive } {
  const spec = specFor(kind === 'pod' ? 'podracer' : 'speederbike', kind, kind, BOUNDS[kind]);
  spec.hull = 'box';
  spec.raceBox = BOXES[kind];
  const v = new Vehicle(spec, new THREE.Group(), physics, new THREE.Scene(), x, g(x, z) + RIDE[kind], z, heading);
  const race = attachRace(v, kind, { ground: { near: g, far: (i, j) => g(i * 16, j * 16), farStep: 16, farX: () => 0, farZ: () => 0, water: () => -Infinity }, ...deps })!;
  race.rng = () => 0.4;
  if (race.modes) race.setMode(v, 'racing');
  return { v, race };
}
async function make(kind: Kind, o: { g?: G; heading?: number; world?: (p: Physics) => void; deps?: Partial<RaceDeps> } = {}): Promise<Run> {
  const physics = await Physics.create();
  const g = o.g ?? FLAT;
  o.world?.(physics);
  const { v, race } = stand(physics, kind, g, 0, 0, o.heading ?? 0, o.deps);
  physics.stepOnce();
  return { physics, v, race, g, input: { throttle: 0, steer: 0, heading: null, boost: false, slide: false, hop: false, up: false, down: false, vertical: 0 } };
}
function frame(r: Run, dt = 1 / 60, drive: DriveInput | null = r.input): void {
  r.v.justHit = 0;
  r.v.update(dt, r.physics, drive, r.g, () => -Infinity, () => false, () => -Infinity);
  r.physics.step(dt);
}
/** Sent off at a speed, once the drive has the hull. */
function sent(r: Run, v: number): void {
  frame(r);
  (r.race as unknown as { gripShare(h: number): void }).gripShare(v);
}
/** Driven for `secs`; hands back how far it turned (degrees), the fastest it went and the hardest it was hit. */
function go(r: Run, secs: number, input: Partial<DriveInput> = {}, fps = 60): { turned: number; most: number; hit: number } {
  Object.assign(r.input, { throttle: 0, steer: 0, heading: null, boost: false, slide: false }, input);
  let turned = 0, was = r.race.heading, most = 0, hit = 0;
  for (let k = 0; k < secs * fps && !r.v.destroyed; k++) {
    frame(r, 1 / fps);
    turned += turnOf(r.race.heading - was);
    was = r.race.heading;
    most = Math.max(most, Math.abs(r.race.h));
    hit = Math.max(hit, r.v.justHit);
  }
  return { turned: turned * D, most, hit };
}
const box = (p: Physics, x: number, y: number, z: number, w: number, h: number, l: number, tip = 0) => {
  p.world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, l / 2).setTranslation(x, y, z).setRotation({ x: Math.sin(tip / 2), y: 0, z: 0, w: Math.cos(tip / 2) }));
};
const post = (p: Physics, x: number, z: number, r: number) => p.world.createCollider(RAPIER.ColliderDesc.cylinder(6, r).setTranslation(x, 6, z));
const r1 = (n: number) => n.toFixed(1);

// --- the switch ---------------------------------------------------------------------------------------------------
console.log('--- the switch');
ok(RACE_TUNE.handling === 'lag' && RACE_TUNE.chase === 'trail', 'a session starts with the handling and the view as they were');
{
  const r = await make('pod');
  go(r, 2, { throttle: 1 });
  ok(!r.race.grip.on && r.race.active, 'and with the switch off nothing of it has the hull');
  ok(tuneRace({ handling: 'float' }).length === 1 && RACE_TUNE.handling === 'lag', 'a handling there is none of is refused');
}
ok(!readRaceHatch(() => 'grip') && RACE_TUNE.on && (RACE_TUNE.handling as string) === 'grip' && (RACE_TUNE.chase as string) === 'close', "the hatch at load with 'grip' starts with both on, and the race pass on");
const KINDS: Kind[] = ['pod', 'bike'];

// --- driving ------------------------------------------------------------------------------------------------------
console.log('--- driving');
const hills: G = (x, z) => 3 * Math.sin(x * 0.021) + 4 * Math.sin(z * 0.013 + 1) + 0.6 * Math.sin(x * 0.17 + z * 0.11);
for (const kind of KINDS) {
  const ends: number[][] = [];
  for (const fps of [20, 60, 144]) {
    const r = await make(kind, { g: hills });
    for (let s = 0; s < 12; s++) go(r, 1, { throttle: s % 7 === 5 ? -1 : 1, steer: s % 5 === 2 ? 1 : 0, heading: s % 5 === 2 ? null : 0.4 * Math.sin(s), boost: s > 7 }, fps);
    ends.push([r.v.pos.x, r.v.pos.z, r.race.h]);
  }
  const off = Math.max(...ends.map((e) => Math.hypot(e[0] - ends[1][0], e[1] - ends[1][1])));
  ok(off < (2.5 * ends[1][2]) / 60, `a ${kind} over hills for 12 s is in the same place at 20, 60 and 144 frames a second but for a step or two of the physics (${r1(off)} m of ${r1(Math.hypot(ends[1][0], ends[1][1]))})`);
}
for (const kind of KINDS) {
  const r = await make(kind);
  const stood = go(r, 2, { steer: 1 });
  ok(stood.turned < -80 && Math.hypot(r.v.pos.x, r.v.pos.z) < 0.5, `a ${kind} stopped turns right where it stands (${r1(-stood.turned)} degrees in 2 s)`);
  const b = await make(kind);
  const backed = go(b, 2, { throttle: -1, steer: 1 });
  ok(backed.turned < -60 && b.race.h < -1, `...and backing up its nose goes to the side that is held (${r1(-backed.turned)} degrees)`);
  const c = await make(kind);
  sent(c, 40);
  let lost = 0;
  for (let k = 0; k < 120; k++) {
    go(c, 1 / 60, { heading: 0.17, throttle: 1 });
    if (Math.abs(turnOf(Math.atan2(c.race.u.x, c.race.u.z) - 0.17)) * D > 1) lost = k / 60;
  }
  ok(lost < 1, `...and pointed ten degrees over is going that way within a second (${lost.toFixed(2)} s)`);
}
{
  const hill: G = (_x, z) => z * 0.25;
  const r = await make('pod', { g: hill });
  for (let k = 0; k < 240; k++) frame(r, 1 / 60, null);
  ok(Math.hypot(r.v.pos.x, r.v.pos.z) < 0.2, 'a hull nobody drives stands on a slope');
  const fast = await make('pod');
  sent(fast, 90);
  for (let k = 0; k < 60 * 6; k++) frame(fast, 1 / 60, null);
  ok(Math.abs(fast.race.h) < 0.01, 'and one left moving comes to a stand');
}

// --- what stands on the ground ------------------------------------------------------------------------------------
console.log('--- houses, rocks, ramps and roofs');
for (const kind of KINDS) {
  const glance = await make(kind, { heading: 0.17, world: (p) => box(p, 25, 10, 300, 4, 20, 900) });
  sent(glance, 80);
  go(glance, 3, { throttle: 1 });
  ok(!glance.v.destroyed && glance.v.hp > 99 && Math.abs(glance.race.h) > 50 && glance.v.pos.x < 23, `a ${kind} at a house wall at 10 degrees goes along it, unhurt`);
  const head = await make(kind, { world: (p) => box(p, 0, 10, 200, 80, 20, 4) });
  sent(head, 70);
  go(head, 4, { throttle: 1 });
  ok(head.v.destroyed, '...and square into one flat out is the end of it');
  const soft = await make(kind, { world: (p) => box(p, 0, 10, 40, 80, 20, 4) });
  sent(soft, 14);
  go(soft, 4, { throttle: 0.0001 });
  const at = soft.v.pos.z;
  ok(!soft.v.destroyed && soft.v.hp > 99, '...while one met at a crawl costs nothing');
  const off = go(soft, 2, { throttle: -1, steer: 1 });
  ok(soft.v.pos.z < at - 1 && off.turned < -60, `...and it turns and backs away from it (${r1(-off.turned)} degrees, ${r1(at - soft.v.pos.z)} m)`);
}
{
  const a = 0.209, run = 6 / Math.tan(a);
  const ramp = await make('bike', { world: (p) => { box(p, 0, 2.5, 80 - run / 2, 16, 1, 6 / Math.sin(a), -a); box(p, 0, 5.5, 140, 16, 1, 120); } });
  sent(ramp, 35);
  let top = 0;
  for (let k = 0; k < 60 * 4; k++) { go(ramp, 1 / 60, { throttle: 0.0001 }); top = Math.max(top, ramp.v.pos.y); }
  ok(!ramp.v.destroyed && ramp.v.hp > 99 && top > 6.3 && top < 7.5 && ramp.v.pos.z > 130, `a ramp is climbed on to its deck 6 m up, and the deck ridden (${r1(top)} m)`);
  const kerb = await make('pod', { world: (p) => { box(p, 0, 0.2, 70, 30, 0.4, 20); box(p, 0, 0.75, 130, 30, 1.5, 20); } });
  sent(kerb, 40);
  go(kerb, 4, { throttle: 0.0001 });
  ok(kerb.v.hp > 99 && Math.abs(kerb.race.h) > 38, 'a kerb and a low block are ridden over without a knock');
  const arch = await make('pod', { world: (p) => { box(p, 0, 9, 100, 40, 2, 12); box(p, -14, 4, 100, 4, 8, 12); box(p, 14, 4, 100, 4, 8, 12); } });
  sent(arch, 60);
  let rose = 0;
  for (let k = 0; k < 180; k++) { go(arch, 1 / 60, { throttle: 1 }); rose = Math.max(rose, arch.v.pos.y); }
  ok(rose < 1.5 && arch.v.pos.z > 180, 'an arch is gone under, and never ridden up');
  const roof = await make('pod', { g: (_x, z) => (z < 60 ? 20 : 0), world: (p) => box(p, 0, 7.5, 110, 40, 1, 90) });
  sent(roof, 40);
  go(roof, 3, { throttle: 0.0001 });
  ok(!roof.v.destroyed && roof.v.pos.y > 8.5 && roof.v.pos.y < 11, `a roof under a cliff is landed on (${r1(roof.v.pos.y)} m up)`);
  const thin = await make('pod', { world: (p) => post(p, 0.9, 120, 0.35) });
  sent(thin, 20);
  go(thin, 7, { throttle: 0.0001 });
  ok(!thin.v.destroyed && thin.v.pos.z < 125, 'a thin post between its feelers still stops it');
}
{
  const g = { pod: boxFeelers(7, 15), bike: boxFeelers(1, 3.6) };
  ok(g.pod.length === 14 * 4 && g.bike.length === 12 * 4 && podFeelers().length === 13, 'the feelers stand round the box, and along a pod its engines');
  const r = newRide();
  r.nears = 6;
  for (let k = 0; k < 6; k++) r.near.set([k === 0 ? 9 : 1, 0, -1, k - 3, 7], k * NEAR);
  thinNose(r, 1, 2);
  ok(r.nears === 3 && r.near[NEAR + 3] === -2 && r.near[2 * NEAR + 3] === 2 && r.near[0] === 9, 'a flat wall across the nose counts as its two ends, and what was found before it stands');
}

// --- other hulls --------------------------------------------------------------------------------------------------
console.log('--- other hulls');
for (const kind of KINDS) {
  const r = await make(kind);
  const o = stand(r.physics, kind, FLAT, 0, kind === 'pod' ? 22 : 8, 0);
  const other = { ...r.input, throttle: 0.9 };
  const both = (t: number) => { o.v.update(1 / 60, r.physics, other, FLAT, () => -Infinity, () => false, () => -Infinity); r.input.throttle = t; frame(r); };
  both(0);
  (r.race as unknown as { gripShare(h: number): void }).gripShare(60);
  (o.race as unknown as { gripShare(h: number): void }).gripShare(54);
  let lost = 0;
  for (let k = 0; k < 240; k++) { const was = r.race.h; both(1); lost = Math.max(lost, was - r.race.h); }
  ok(!r.v.destroyed && !o.v.destroyed && lost < 5 && r.v.hp > 99, `a ${kind} at the tail of another going nearly as fast loses ${r1(lost)} m/s at the most and is unhurt`);
}

// --- race walls ---------------------------------------------------------------------------------------------------
console.log('--- race walls');
COURSE_TUNE.walls = 'racing';
const wall = (pts: [number, number][]): RaceWallSet => {
  const s = { ax: [] as number[], az: [] as number[], bx: [] as number[], bz: [] as number[], ya: [] as number[], yb: [] as number[], high: [] as number[], tl: [] as number[], wall: [] as number[] };
  for (let i = 1; i < pts.length; i++) { s.ax.push(pts[i - 1][0]); s.az.push(pts[i - 1][1]); s.bx.push(pts[i][0]); s.bz.push(pts[i][1]); s.ya.push(0); s.yb.push(0); s.high.push(6); s.tl.push(0); s.wall.push(0); }
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  return new RaceWallSet([{ name: 'w', track: 't', index: 0, first: 0, count: pts.length - 1, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }], s);
};
for (const kind of KINDS) {
  let through = 0, tried = 0;
  for (const deg of [5, 20, 45, 80]) for (const v of [30, 90]) for (const fps of [20, 60]) {
    const r = await make(kind, { heading: deg / D, deps: { walls: { all: wall([[20, -100], [20, 900]]) } } });
    sent(r, v);
    for (let k = 0; k < fps * 3 && !r.v.destroyed; k++) { go(r, 1 / fps, { throttle: 1, steer: Math.sin(k) > 0 ? -1 : 1 }, fps); if (r.v.pos.x > 20) through++; }
    tried++;
  }
  ok(through === 0, `a ${kind} is never carried through a race wall, met ${tried} ways at 20 and 60 frames a second and wagged about against it`);
  const hill = await make(kind, { heading: 0.15, g: (x) => (x > 20.5 ? Math.min(25, (x - 20.5) * 1.1) : 0), deps: { walls: { all: wall([[20, -100], [20, 900]]) } } });
  sent(hill, 60);
  let top = 0;
  for (let k = 0; k < 180; k++) { go(hill, 1 / 60, { throttle: 1 }); top = Math.max(top, hill.v.pos.y); }
  ok(top < RIDE[kind] + 0.8, `...nor lifted by ground that rises behind one (${r1(top)} m)`);
}
COURSE_TUNE.walls = 'run';

// --- falls and wear -----------------------------------------------------------------------------------------------
console.log('--- falls and wear');
{
  const cliff = (h: number): G => (_x, z) => (z < 40 ? h : 0);
  const fell = async (h: number) => { const r = await make('bike', { g: cliff(h) }); sent(r, 30); go(r, 4, { throttle: 0.0001 }); return r; };
  const low = await fell(6), high = await fell(45);
  ok(low.v.hp > 99 && !low.v.destroyed, 'a fall of 6 m costs nothing');
  ok(!high.v.destroyed && high.v.hp < 99 && high.v.hp > 60, `one of 45 m is survived and felt (hull ${r1(high.v.hp)})`);
  high.v.hp = 26;
  const again = await make('bike', { g: cliff(45) });
  again.v.hp = 26;
  sent(again, 30);
  go(again, 4, { throttle: 0.0001 });
  ok(!again.v.destroyed && again.v.hp >= RACE_TUNE.wearFloor, 'and falls wear a hull to its floor and no further');
  let dip = 0;
  const felt = await make('pod', { g: cliff(18) });
  sent(felt, 40);
  for (let k = 0; k < 240; k++) { go(felt, 1 / 60, { throttle: 0.0001 }); dip = Math.min(dip, felt.race.grip.dip); }
  ok(dip < -0.1, `the view drops as the cushion takes hold of a fall (${dip.toFixed(2)} m)`);
}

// --- hand-overs ---------------------------------------------------------------------------------------------------
console.log('--- switched, paused, put back, let go');
for (const kind of KINDS) {
  const r = await make(kind, { g: hills });
  let jump = 0, slower = 0;
  for (let s = 0; s < 6; s++) {
    tuneRace({ handling: s % 2 ? 'lag' : 'grip' });
    for (let k = 0; k < 90; k++) {
      const x = r.v.pos.x, z = r.v.pos.z, y = r.v.pos.y, h = r.race.h;
      go(r, 1 / 60, { throttle: 1 });
      if (k < 3) { jump = Math.max(jump, Math.hypot(r.v.pos.x - x, r.v.pos.z - z) - Math.abs(h) / 60, Math.abs(r.v.pos.y - y)); slower = Math.max(slower, h - r.race.h); }
    }
  }
  ok(jump < 0.9 && slower < 4 && !r.v.destroyed && r.v.hp > 99, `a ${kind} switched back and forth at speed neither jumps nor is hurt (${jump.toFixed(2)} m, ${slower.toFixed(2)} m/s)`);
}
tuneRace({ handling: 'grip' });
{
  const r = await make('pod', { g: hills });
  go(r, 3, { throttle: 1 });
  const h = r.race.h, x = r.v.pos.x;
  RACE_CLOCK.live = false;
  go(r, 1, { throttle: 1 });
  ok(Math.abs(r.v.pos.x - x) < 0.2, 'paused it stands still');
  RACE_CLOCK.live = true;
  go(r, 1 / 20, { throttle: 1 });
  ok(Math.abs(r.race.h - h) < 4, 'and goes on at the speed it had');
  r.race.standAt(r.v, 300, hills(300, 300) + 1.5, 300, 1);
  go(r, 0.5);
  ok(Math.hypot(r.v.pos.x - 300, r.v.pos.z - 300) < 1 && Math.abs(r.race.h) < 1 && Math.abs(turnOf(r.race.heading - 1)) < 0.01, 'put back somewhere it stands there, still, facing as it was told');
  const b = await make('bike');
  go(b, 1, { throttle: 0.3 });
  (b.race as unknown as { gripShare(h: number): void }).gripShare(10);
  ok(b.race.setMode(b.v, 'traversal') === '' && !b.race.active, 'a bike slowed down goes back to its springs');
  go(b, 1, { throttle: 1 });
  ok(b.race.setMode(b.v, 'racing') === '' && (go(b, 1, { throttle: 1 }), b.race.grip.on && b.race.h > 10), 'and to racing again from them');
  const e = await make('pod');
  go(e, 2, { throttle: 1 });
  for (const p of e.race.engines.parts.slice(3)) p.d = 0.9;
  const pulled = go(e, 2, { throttle: 1 });
  ok(pulled.turned < -4 && pulled.turned > -80, `a side burnt half away pulls it that way (${r1(-pulled.turned)} degrees in 2 s)`);
  mendEngines(e.race.engines);
}
{
  const was = DRIVE_TUNE.noseDeg, falls = GRIP_TUNE.falls;
  const words = tuneGrip({ drive: { noseDeg: 9, wings: 2 }, wreck: { falls: 4 }, mouse: { boonta: 1 } });
  ok(DRIVE_TUNE.noseDeg === 9 && GRIP_TUNE.falls === 4 && words.length === 2, 'its numbers are moved by name, and what there is none of is said');
  tuneGrip({ drive: { noseDeg: was }, wreck: { falls } });
}

// --- the view -----------------------------------------------------------------------------------------------------
console.log('--- the view');
{
  const st = newRaceView(), out = newRaceViewOut(), aim = { way: 0.5, turning: 0.3, stick: 0 };
  const vin: RaceViewInput = { heading: 0.6, mouseDX: 0, k: 0.0025, keys: false, alt: false, orbitYaw: 0.5 + Math.PI, speed: 80, ceiling: 160, seatY: 1, dt: 1 / 60, aim };
  steerRaceView(st, vin, RACE_TUNE, out);
  ok(Math.abs(out.target - 0.5) < 0.11, 'the mouse starts where the orbit looked');
  vin.mouseDX = -1000;
  steerRaceView(st, vin, RACE_TUNE, out);
  ok(Math.abs(out.target - 0.5 - LOOK_MOST) < 1e-9, `and points up to ${Math.round(LOOK_MOST * D)} degrees off the way the hull goes`);
  vin.mouseDX = 0;
  vin.keys = true;
  aim.stick = 1;
  steerRaceView(st, vin, RACE_TUNE, out);
  ok(Number.isNaN(out.target) && Math.abs(st.target - 0.5 - 0.066) < 1e-9, 'the keys take the view round with them');
  vin.keys = false;
  steerRaceView(st, vin, RACE_TUNE, out);
  ok(Number.isNaN(out.target), 'let go, no heading is asked while their turn dies away');
  aim.stick = 0;
  steerRaceView(st, vin, RACE_TUNE, out);
  ok(out.target === st.target && Math.abs(st.target - 0.566) < 1e-9, 'and then the one they left it at');
  ok(steadyWay(0, 3, 0.5) === 0 && steadyWay(0, 1, 50) === 1, 'hardly moving, the way it goes is its nose');
  st.fov = -15;
  st.fitFov = -15;
  releaseRaceView(st);
  easeFovOut(st, 1 / 60, RACE_TUNE);
  ok(st.fov < -13 && st.fov > -15, 'a view narrower than the base eases back to it');
}
{
  const st = newCloseView(), c = newCloseInput(), at = newClosePlace(), open = { clear: () => 1, ground: () => -Infinity };
  Object.assign(c, { dt: 1 / 60, pod: true, x: 10, z: 20, low: 5, heading: 0, way: 0, turning: 0, bank: 0, pitch: 0, more: 0, rear: 0, speed: 0, top: 130, cap: 166, gain: 0, boosting: false, dip: 0, landed: 0, scraped: 0, rough: 0, loose: 0, lift: 0, distance: 7, look: Number.NaN });
  stepCloseView(st, c, Number.NaN, open, at);
  const V = CLOSE_VIEW.pod;
  ok(Math.abs(at.ez - (20 - V.behind * V.back)) < 1e-9 && Math.abs(at.ey - (5 + V.over * V.high + 0.4)) < 1e-9 && at.fov === V.fov, `it stands ${r1(V.behind * V.back)} m behind and ${r1(V.over * V.high + 0.4)} over, ${V.fov} degrees wide`);
  c.speed = 130;
  for (let k = 0; k < 240; k++) stepCloseView(st, c, Number.NaN, open, at);
  ok(Math.abs(at.fov - V.fov - V.widen) < 0.01, `and sees ${V.fov + V.widen} degrees flat out`);
  for (let k = 0; k < 120; k++) stepCloseView(st, c, 1, open, at);
  ok(Math.abs(Math.atan2(at.tx - at.ex, at.tz - at.ez) - 1) < 0.001, 'it looks where the mouse points');
  const far = at.reach;
  c.distance = 3.5;
  stepCloseView(st, c, 1, open, at);
  ok(Math.abs(at.reach / far - 0.5) < 0.01, 'the wheel brings it in by its own share');
  c.distance = 7;
  c.lift = 0.5;
  stepCloseView(st, c, 1, open, at);
  c.lift = 0;
  ok(at.ey > 10, 'the mouse swings it up over the hull');
  c.lift = -0.5;
  stepCloseView(st, c, 1, open, at);
  c.lift = 0;
  stepCloseView(st, c, 1, { clear: () => 0.3, ground: () => 30 }, at);
  for (let k = 0; k < 60; k++) stepCloseView(st, c, 1, { clear: () => 0.3, ground: () => at.ey - 0.2 }, at);
  ok(at.reach < far * 0.35, 'a wall behind it brings it in');
}
{
  // A landspeeder: U puts it in racing mode and out of it on the move, and the view goes over to the other place and never there at once.
  const open = { clear: () => 1, ground: () => -Infinity };
  for (const hz of [60, 144]) {
    for (const [what, more, cap] of [['racing mode taken', 0, 100], ['and left', 2.3, 60]] as const) {
      const st = newCloseView(), c = newCloseInput(), at = newClosePlace();
      const travels = what === 'racing mode taken';
      Object.assign(c, { dt: 1 / hz, pod: false, x: 0, z: 0, low: 1, heading: 0, way: 0, turning: 0, bank: 0, pitch: 0, more: travels ? 2.3 : 0, rear: 2.6, speed: 44, top: 100, cap: travels ? 60 : 100, gain: 0, boosting: false, dip: 0, landed: 0, scraped: 0, rough: 0, loose: 0, lift: 0, distance: 7, look: Number.NaN });
      for (let k = 0; k < hz * 3; k++) stepCloseView(st, c, Number.NaN, open, at);
      const from = { y: at.ey, z: at.ez, fov: at.fov };
      c.more = more;
      c.cap = cap;
      let most = 0;
      for (let k = 0; k < hz * 3; k++) {
        const y = at.ey, z = at.ez;
        stepCloseView(st, c, Number.NaN, open, at);
        most = Math.max(most, Math.hypot(at.ey - y, at.ez - z));
      }
      const all = Math.hypot(at.ey - from.y, at.ez - from.z);
      ok(all > 1 && most < all * (7 / hz), `${what} at ${hz} frames a second: the view goes ${all.toFixed(2)} m, and never more than ${(most * 100).toFixed(1)} cm of it in a frame`);
    }
  }
}
{
  // The wheel drawn in behind a pod whose cockpit trails six metres behind its middle: the view stays behind it, and stands where it stood from the start on.
  const st = newCloseView(), c = newCloseInput(), at = newClosePlace(), open = { clear: () => 1, ground: () => -Infinity };
  Object.assign(c, { dt: 1 / 60, pod: true, x: 0, z: 0, low: 1, heading: 0, way: 0, turning: 0, bank: 0, pitch: 0, more: 0, rear: 6, speed: 0, top: 130, cap: 166, gain: 0, boosting: false, dip: 0, landed: 0, scraped: 0, rough: 0, loose: 0, lift: 0, distance: 7, look: Number.NaN });
  stepCloseView(st, c, Number.NaN, open, at);
  const V = CLOSE_VIEW.pod;
  ok(Math.abs(at.ez + V.behind * V.back) < 1e-9, 'a long pod is seen from where any is');
  c.distance = 1;
  stepCloseView(st, c, Number.NaN, open, at);
  ok(at.ez < -6 - V.clear + 1e-9 && at.ez > -6 - V.clear - 0.01, `the wheel drawn in brings the view to ${V.clear} m behind its cockpit and no nearer (${at.ez.toFixed(1)})`);
  c.rear = 30;
  c.distance = 7;
  stepCloseView(st, c, Number.NaN, open, at);
  ok(Math.abs(at.ez + V.behind * V.back) < 1e-6, 'and nothing holds it off further than it stands by itself');
  const src = readFileSync(new URL('../../../src/main.ts', import.meta.url), 'utf8');
  ok(/c\.rear = Math\.max\(0, -Math\.min\(box\.min\[2\], box\.max\[2\]\)\);/.test(src), "the hull's own end is handed to it");
}
tuneRace({ handling: 'lag', chase: 'trail' });
console.log(`\n${checks} checks`);
