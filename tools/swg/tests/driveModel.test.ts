// How a pod, a racing bike and a speeder steer and stop (src/vehicles/driveModel.ts), driven in node beside the race drive's own
// arithmetic as it stands: a correction is over soon and never past, a key let go stops the turn soon after, a turn is wider
// the faster it's taken, the brake bites at the top, a slide is the pilot's own, nothing runs away. Synthetic numbers only.
import assert from 'node:assert/strict';
import { DRIVE_TUNE, TRAVEL_KMH, atPace, hoverChassis, lineAhead, newDrive, paceFor, raceChassis, stepDrive, turnAt, type Chassis, type DriveInput, type DriveState } from '../../../src/vehicles/driveModel.ts';
import { RACE_BASE, RACE_UPGRADES } from '../../../src/vehicles/raceTune.ts';
import { levelsAt, newBase, resolveRace } from '../../../src/vehicles/raceMath.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const RAD = 180 / Math.PI;
const DT = 1 / 60;
const still: DriveInput = { keys: 0, wheel: 0, toward: null, brake: false, slide: false, air: false };
const way = (s: DriveState) => Math.atan2(s.ux, s.uz) * RAD;
const race = (kind: 'podracer' | 'speederbike', level: number) => resolveRace(RACE_BASE[kind], levelsAt(level), 1, RACE_UPGRADES, newBase());
const HULLS: [string, Chassis, number][] = [];
for (const kind of ['podracer', 'speederbike'] as const) for (const level of [0, 5]) HULLS.push([`${kind}, level ${level}`, raceChassis(race(kind, level), race(kind, 0).V), race(kind, level).V * 0.95]);
HULLS.push(['a speeder bike', hoverChassis({ maxSpeed: 18, turnRate: 2.3, grip: 2.8, brake: 24, bank: 0.45 }), 18]);
HULLS.push(['a landspeeder', hoverChassis({ maxSpeed: 17, turnRate: 1.5, grip: 2.2, brake: 22, bank: 0.35 }), 17]);

/** Driven at one speed for `seconds`; hands back how far the course went past `goal` (degrees) and when it was last over a degree off. */
function hold(c: Chassis, v: number, seconds: number, stick: (t: number) => Partial<DriveInput>, goal = Number.NaN) {
  const s = newDrive();
  let last = 0, past = 0;
  for (let k = 0; k < seconds * 60; k++) {
    stepDrive(s, c, { ...still, ...stick(k * DT) }, v, DT);
    const off = way(s) - goal;
    if (Math.abs(off) > 1) last = k * DT;
    past = Math.max(past, goal < 0 ? -off : off);
  }
  return { s, last, past };
}

for (const [name, c, v] of HULLS) {
  for (const deg of [3, 10, 30]) {
    const r = hold(c, v, 4, () => ({ toward: -deg / RAD }), -deg);
    ok(r.last < 0.3 + deg / 40 && r.past < 0.3, `${name}: ${deg} degrees over is done in ${r.last.toFixed(2)} s, and never past`);
  }
  const s = newDrive();
  for (let k = 0; k < 36; k++) stepDrive(s, c, { ...still, keys: 1 }, v, DT);
  const at = way(s);
  for (let k = 0; k < 90; k++) stepDrive(s, c, still, v, DT);
  ok(at < 0 && way(s) - at > -18 && Math.abs(s.slip) < 0.002, `${name}: D held 0.6 s turns right ${(-at).toFixed(0)} degrees, and ${(at - way(s)).toFixed(0)} more once let go`);
  ok(turnAt(c, v) < turnAt(c, v * 0.4) && turnAt(c, v) / v < turnAt(c, v * 0.5) / (v * 0.5), `${name}: the faster, the wider`);
  const left = stepDrive(newDrive(), c, { ...still, brake: true }, v, DT);
  ok((v - left) / DT > 0.4 * v, `${name}: the brake bites at full speed (${((v - left) / DT).toFixed(0)} m/s a second)`);
  const held = hold(c, v * 0.8, 1.2, () => ({ keys: 1 })).s, loose = hold(c, v * 0.8, 1.2, () => ({ keys: 1, slide: true })).s;
  ok(Math.abs(held.slip) * RAD < DRIVE_TUNE.noseDeg * 1.3 && Math.abs(loose.slip) * RAD > 25, `${name}: the nose is ${(Math.abs(held.slip) * RAD).toFixed(0)} degrees off its course in a hard turn, ${(Math.abs(loose.slip) * RAD).toFixed(0)} in a slide`);
}
{
  const [, c, v] = HULLS[0], s = newDrive(), line = new Float32Array(60);
  for (let k = 0; k < 30; k++) stepDrive(s, c, { ...still, wheel: 0.5 }, v, DT);
  lineAhead(s, c, 0, 0, v, 1, line, 30);
  let x = 0, z = 0;
  for (let k = 0; k < 60; k++) { stepDrive(s, c, { ...still, wheel: 0.5 }, v, DT); x += s.ux * v * DT; z += s.uz * v * DT; }
  ok(Math.hypot(line[58] - x, line[59] - z) < v * 0.06, `the line ahead ends ${Math.hypot(line[58] - x, line[59] - z).toFixed(1)} m from where it goes in a second`);
}
{
  let seed = 11, bad = 0, most = 0;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let n = 0; n < 200; n++) {
    const [, c, top] = HULLS[n % HULLS.length], s = newDrive();
    let v = top * rand(), i = still;
    for (let k = 0; k < 600; k++) {
      if (k % 20 === 0) i = { keys: Math.round(rand() * 2 - 1), wheel: rand() * 2 - 1, toward: rand() < 0.4 ? rand() * 6 - 3 : null, brake: rand() < 0.2, slide: rand() < 0.3, air: rand() < 0.1 };
      const was = v;
      v = stepDrive(s, c, i, v, k % 7 ? DT : 1 / 20);
      if (!Number.isFinite(v + s.heading + s.ux + s.bank) || Math.abs(v) > Math.abs(was) + 1e-6) bad++;
      most = Math.max(most, Math.abs(s.slip));
      if (rand() < 0.3) v = Math.min(top, v + top * 0.05);
    }
  }
  ok(bad === 0 && most * RAD < 120, `no stick or slow frame makes it run away or adds speed (nose at most ${(most * RAD).toFixed(0)} degrees round)`);
}
for (const [name, c] of HULLS) {
  const s = newDrive();
  let v = 3;
  for (let k = 0; k < 120; k++) v = stepDrive(s, c, { ...still, brake: v > 0.6 }, v > 0.6 ? v : Math.max(-4, v - 5 * DT), DT);
  ok(v < -3, `${name} brakes to a stand and backs away`);
}
for (const kind of ['podracer', 'speederbike'] as const) {
  const full = race(kind, 0), kmh = kind === 'podracer' ? 250 : 150, pace = paceFor(full.V, kmh), slow = atPace(full, pace, { ...full });
  const c = raceChassis(slow, full.V), r = raceChassis(full, full.V);
  ok(Math.abs(slow.V * 0.98 * 3.6 - kmh) < 0.01 && Math.abs(slow.cap - full.cap * pace) < 1e-9, `${kind} held to ${kmh} km/h is at ${Math.round(pace * 100)}% of its race speeds`);
  ok(paceFor(full.V, TRAVEL_KMH[kind]) === 1, `...and getting about as the owner has it goes its race speed`);
  ok(Math.abs(turnAt(c, 20) - turnAt(r, 20)) < 1e-9, `...and turns the same at the same speed`);
}
// Slowed, it turns tighter; stopped, it turns where it stands; backing up, the nose goes to the side that's held.
for (const [name, c] of HULLS.slice(0, 4)) {
  const circle = (v: number, tighten: number) => { const s = newDrive(); let a = 0, was = 0; for (let k = 0; k < 240; k++) { stepDrive(s, c, { ...still, wheel: 1 }, v, DT, { ...DRIVE_TUNE, tighten }); const w = Math.atan2(s.ux, s.uz); if (k >= 120) a += Math.atan2(Math.sin(w - was), Math.cos(w - was)); was = w; } return (v * 120 * DT) / Math.abs(a); };
  const slow = circle(c.corner * 0.3, 1), wide = circle(c.corner * 0.3, 0), fast = circle(c.corner * 1.3, 1);
  ok(slow < wide * 0.75, `${name} turns in ${slow.toFixed(0)} m slowed to ${(c.corner * 0.3 * 3.6).toFixed(0)} km/h (${wide.toFixed(0)} without)`);
  ok(Math.abs(fast - circle(c.corner * 1.3, 0)) < 1e-9, `${name} turns as it did past its best speed (${fast.toFixed(0)} m)`);
  const turned = (v: number, o: Partial<typeof DRIVE_TUNE> = {}) => { const s = newDrive(); let a = 0, was = 0; for (let k = 0; k < 120; k++) { stepDrive(s, c, { ...still, keys: 1 }, v, DT, { ...DRIVE_TUNE, ...o }); a += Math.atan2(Math.sin(s.heading - was), Math.cos(s.heading - was)); was = s.heading; } return a * RAD; };
  ok(turned(0) < -80, `${name} stopped turns right where it stands (${(-turned(0)).toFixed(0)} degrees in two seconds)`);
  ok(turned(-4) < -80 && turned(-4, { backAsCar: 1 }) > 80, `${name} backing up turns its nose right too, or left as a car's does if that's wanted`);
}

console.log(`\n${checks} checks`);
