// How a pod, a racing bike and a speeder are held off the ground (src/vehicles/rideModel.ts), driven in node over ground made
// here: a cliff beside it never lifts it, a ledge it can hop is hopped gently and one it can't is a wall, rough ground doesn't
// rock it, it leaves an edge level, a fall ends in a thump and costs what the cushion couldn't catch, and nothing runs away
// at any frame rate.
// Synthetic ground and numbers only.
import assert from 'node:assert/strict';
import { GRINDS, newGrind, stepGrind } from '../../../src/vehicles/grindModel.ts';
import { CUSHIONS, NEAR, RIDE_READS, RIDE_TUNE, boxPoints, landingCost, newRide, placeRide, stepRide, type Cushion, type Ground, type RideState } from '../../../src/vehicles/rideModel.ts';

// Checked with walls from 39 degrees, as it was built, then as the owner has it: up anything under 60.
const HIS = RIDE_TUNE.climb;
RIDE_TUNE.climb = 0.8;
let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const RAD = 180 / Math.PI;
const step = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const HULLS: [string, Cushion, number][] = [
  ['a pod', { ...CUSHIONS.pod, length: 15, half: 3.5, ride: 1.2, points: boxPoints(15, 3.5) }, 85],
  ['a racing bike', { ...CUSHIONS.bike, length: 3.6, half: 0.5, ride: 0.65, points: boxPoints(3.6, 0.5) }, 50],
  ['a landspeeder', { ...CUSHIONS.car, length: 5.4, half: 1.4, ride: 0.5, points: boxPoints(5.4, 1.4) }, 26],
];

interface Went {
  s: RideState;
  /** Highest over the ground where it began, fastest up, hardest push (m/s2), and the nose's rate (degrees a second, root mean square). */
  up: number;
  vy: number;
  push: number;
  rock: number;
  landed: number;
  /** The thumps, and how long from the last one until it had stopped falling (s). */
  thumps: number;
  thump: number;
  stopped: number;
  touched: number;
  into: number;
  x: number;
  z: number;
  low: number;
}
/** Driven straight at one speed, against whatever walls there are (`grindModel.ts`). */
function go(c: Cushion, ground: Ground, o: { v: number; secs: number; heading?: number; dt?: number; flare?: number; until?: (z: number) => boolean }): Went {
  const s = newRide();
  let h = o.heading ?? 0, w = 0;
  const dt = o.dt ?? 1 / 60;
  let x = 0, z = 0, vx = Math.sin(h) * o.v, vz = Math.cos(h) * o.v, n = 0;
  placeRide(s, c, ground, 0, 0);
  const kind = c.length > 10 ? 'pod' : c.half > 1 ? 'car' : 'bike';
  const hull = { ...GRINDS[kind], length: c.length, half: c.half }, rub = newGrind();
  let falling = -1;
  const g = { s, up: 0, vy: 0, push: 0, rock: 0, landed: 0, thumps: 0, thump: 0, stopped: 0, touched: 0, into: 0, x, z, low: Infinity };
  for (let k = 0; k * dt < o.secs; k++) {
    const v = Math.hypot(vx, vz) || 1e-6, was = s.vy;
    stepRide(s, c, { x, z, heading: h, ux: vx / v, uz: vz / v, speed: v, flare: o.flare ?? 0 }, ground, dt);
    if (s.thump) { g.thumps++; g.thump = s.thump; falling = k * dt; }
    if (falling >= 0 && s.vy > -0.1 * g.thump) { g.stopped = k * dt - falling; falling = -1; }
    stepGrind(rub, hull, s.near, s.nears, vx, vz, w, h, dt);
    // (What a wall turns it by dies away, as in the drive.)
    w = (w + rub.turn) * Math.exp(-dt / 0.1); h += w * dt;
    vx = rub.vx; vz = rub.vz; x += rub.moveX; z += rub.moveZ;
    if (rub.since === 0) g.touched++;
    g.into = Math.max(g.into, rub.met);
    if (rub.met > 8) break;
    x += vx * dt; z += vz * dt;
    assert.ok(Number.isFinite(s.low + s.vy + s.pitch + s.roll + x + z), 'every number stays a number');
    g.up = Math.max(g.up, s.low - c.ride); g.vy = Math.max(g.vy, s.vy);
    if (!s.landed && s.fall === 0) g.push = Math.max(g.push, (s.vy - was) / dt);
    g.rock += (s.pitchRate * RAD) ** 2; n++;
    g.landed = Math.max(g.landed, s.landed);
    g.low = Math.min(g.low, s.low - ground(x, z));
    if (o.until?.(z)) break;
  }
  g.rock = Math.sqrt(g.rock / Math.max(1, n)); g.x = x; g.z = z;
  return g;
}

console.log('--- on the level, and beside a cliff');
for (const [name, c, v] of HULLS) {
  const flat = go(c, () => 0, { v, secs: 3 });
  ok(Math.abs(flat.s.low - c.ride) < 0.01 && flat.rock < 0.01, `${name} on level ground rides at its height and sits still`);
  const deep = Math.min(1, c.half * 0.8);
  const cliff = go(c, (x) => 30 * step(c.half - deep, c.half - deep + 4, x), { v, secs: 3 });
  ok(cliff.up < 0.9 && cliff.vy < 3, `${name} with a side ${deep.toFixed(1)} m into the foot of a 30 m cliff isn't lifted by it (${cliff.up.toFixed(2)} m, ${cliff.vy.toFixed(1)} m/s)`);
  ok(cliff.x <= 0 && cliff.into < 3, `...nor drawn into it`);
  const s = newRide();
  const wall: Ground = (x) => 30 * step(c.half + c.feel * 0.3, c.half + c.feel * 0.3 + 1.5, x);
  placeRide(s, c, wall, 0, 0);
  stepRide(s, c, { x: 0, z: 0, heading: 0, ux: 0, uz: 1, speed: v, flare: 0 }, wall, 1 / 60);
  ok(s.nears === 3 && [0, 1, 2].every((k) => s.near[k * NEAR] > 0 && s.near[k * NEAR] < c.feel && s.near[k * NEAR + 1] < -0.99), `...and one it hasn't touched yet is felt along that side, with its way out`);
  const graze = go(c, (x) => 30 * step(8, 12, x), { v: Math.min(v, 40), secs: 4, heading: 0.17 });
  ok(graze.up < 0.9, `${name} running into a cliff at 10 degrees doesn't climb its foot (${graze.up.toFixed(2)} m)`);
  ok(graze.x < 12 && graze.into < 3.5, `...and is slowed enough to touch it gently (${graze.x.toFixed(1)} m, ${graze.into.toFixed(1)} m/s)`);
}

console.log('--- ledges and walls ahead');
for (const [name, c, v] of HULLS) {
  const tall = c.ledge * 0.85;
  const hop = go(c, (_x, z) => tall * step(60, 60 + tall * 0.7, z), { v, secs: 110 / v });
  ok(hop.z > 90 && hop.touched === 0, `${name} hops a ledge of ${tall.toFixed(1)} m`);
  ok(hop.up < tall * 2 + 0.6 && hop.push <= c.lift, `...no higher than ${hop.up.toFixed(1)} m, and pushed no harder than its cushion can`);
  const wall = go(c, (_x, z) => c.ledge * 2.5 * step(60, 62, z), { v, secs: 110 / v });
  ok(wall.touched > 0 && wall.up < 1, `${name} meets one of ${(c.ledge * 2.5).toFixed(1)} m as a wall (${wall.up.toFixed(2)} m up)`);
  ok(wall.into > v * 0.6, `...at ${wall.into.toFixed(0)} m/s of the ${v} it was going`);
  const s = newRide();
  const cliff: Ground = (_x, z) => 30 * step(30, 34, z);
  placeRide(s, c, cliff, 0, 0);
  stepRide(s, c, { x: 0, z: 0, heading: 0, ux: 0, uz: 1, speed: 40, flare: 0 }, cliff, 1 / 60);
  ok(s.ahead < 0.9 && s.aheadTall > c.ledge, `...and one ahead is told of ${s.ahead.toFixed(2)} s before it`);
}

console.log('--- rough ground');
for (const [name, c, v] of HULLS) {
  for (const [h, l, most] of [[0.3, 4, 2], [0.5, 8, 8], [1, 16, 18]] as const) {
    const g: Ground = (_x, z) => h * (0.5 + 0.5 * Math.sin((z * 2 * Math.PI) / l)) * step(0, 30, z);
    const slow = go(c, g, { v: v * 0.5, secs: 6 }), fast = go(c, g, { v, secs: 6 });
    ok(slow.rock < most && fast.rock < most, `${name} over ${h} m bumps every ${l} m tips at ${slow.rock.toFixed(1)} and ${fast.rock.toFixed(1)} degrees a second`);
    ok(slow.low > 0 && fast.low > 0, `...and clears them all`);
  }
}

console.log('--- edges and falls');
const drop = (h: number): Ground => (_x, z) => -h * step(40, 41, z);
for (const [name, c, v0] of HULLS) {
  const v = Math.min(v0, 30);
  const edge = go(c, drop(20), { v, secs: 3, until: (z) => z > 40 });
  ok(Math.abs(edge.s.pitch * RAD) < 4 && edge.s.low > c.ride * 0.5, `${name} comes to an edge level (${(edge.s.pitch * RAD).toFixed(1)} degrees)`);
  const fall = (g: Ground, flare = 0) => landingCost(c, go(c, g, { v, secs: 6, flare }).landed);
  const cost = (h: number, flare = 0) => fall(drop(h), flare);
  ok(cost(5) === 0, `${name} takes a 5 m drop for nothing`);
  const [some, all] = c.length > 10 ? [32, 60] : [20, 46];
  ok(go(c, () => 0, { v, secs: 2 }).thumps === 0, `...and level ground gives no thump`);
  for (const h of c.length > 10 ? [7, 11] : [4, 9]) {
    const f = go(c, drop(h), { v, secs: 4 });
    ok(f.thumps === 1 && f.stopped > 0.05 && f.stopped < 0.32, `...a ${h} m drop ends in one thump at ${f.thump.toFixed(0)} m/s, over in ${Math.round(f.stopped * 1000)} ms`);
    ok(f.low < c.ride * 0.9 && f.low > 0.05, `...sinking to ${f.low.toFixed(2)} m of its ${c.ride}`);
  }
  const mid = cost(some), big = cost(all);
  ok(mid > 0 && mid < 1, `...a ${some} m one for ${Math.round(mid * 100)}% of its hull`);
  ok(big === 1, `...and a ${all} m one is the end of it`);
  ok(cost(some, 1) < mid, `...the nose held up breaks a fall`);
  // Off a crest whose far side it meets just as far down as the flat was.
  const down = v * Math.sqrt(some / 10);
  const slope = fall((_x, z) => -Math.max(0, z - 41) * (some / down));
  ok(slope < mid * 0.5, `...and coming down as far onto a slope that falls away costs ${Math.round(slope * 100)}%`);
}

console.log('--- the frame rate, standing still and reversing');
for (const [name, c, v] of HULLS) {
  const g: Ground = (_x, z) => c.ledge * 0.7 * step(60, 61.5, z);
  const at = [1 / 30, 1 / 60, 1 / 144].map((dt) => go(c, g, { v, secs: 110 / v, dt }).up);
  ok(Math.max(...at) - Math.min(...at) < 0.35 * Math.max(...at), `${name} hops the same ledge alike at 30, 60 and 144 frames a second (${at.map((a) => a.toFixed(2)).join(', ')} m)`);
  const s = newRide(), slope: Ground = (_x, z) => z * 0.3;
  placeRide(s, c, slope, 0, 0);
  for (let k = 0; k < 240; k++) stepRide(s, c, { x: 0, z: 0, heading: 0, ux: 0, uz: 1, speed: 0, flare: 0 }, slope, 1 / 60);
  ok(Math.abs(s.pitch * RAD - 16.7) < 2 && Math.abs(s.vy) < 0.05, `${name} standing on a slope leans with it and keeps still`);
  let z = 0;
  for (let k = 0; k < 240; k++) { z -= 5 / 60; stepRide(s, c, { x: 0, z, heading: 0, ux: 0, uz: 1, speed: -5, flare: 0 }, slope, 1 / 60); }
  ok(Math.abs(s.low - z * 0.3 - c.ride) < 0.6 && s.pitch > 0.15, `...and backing down it keeps its nose up the hill`);
}

console.log('--- any ground at all');
{
  let seed = 11;
  const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  let reads = 0, steps = 0;
  for (let t = 0; t < 120; t++) {
    const c = HULLS[t % 3][1], a = r() * 14, b = r() * 6, p = 8 + r() * 60, q = 3 + r() * 20;
    const wild: Ground = (x, z) => { reads++; return a * Math.sin(x / p) * Math.cos(z / p) + b * Math.abs(Math.sin(z / q + x / 9)) + (Math.floor(x / 40) % 3 === 0 ? 25 : 0); };
    const s = newRide();
    let x = r() * 200, z = r() * 200, h = r() * 6;
    placeRide(s, c, wild, x, z);
    for (let k = 0; k < 300; k++) {
      const v = r() < 0.1 ? 0 : 5 + r() * 100;
      stepRide(s, c, { x, z, heading: h, ux: Math.sin(h + 0.1), uz: Math.cos(h + 0.1), speed: v, flare: 0 }, wild, r() < 0.1 ? 1 / 20 : 1 / 60);
      x += Math.sin(h) * v / 60; z += Math.cos(h) * v / 60; h += (r() - 0.5) * 0.1; steps++;
      assert.ok(Number.isFinite(s.low + s.vy + s.pitch + s.roll + s.thump + s.nears), 'finite');
      assert.ok(Math.abs(s.pitch) < 1.2 && Math.abs(s.roll) < 1.2, 'never tips over');
    }
  }
  ok(true, `${steps} steps over made-up ground, cliffs and all, stay finite and the right way up`);
  ok(reads / steps < 170, `...reading the ground ${Math.round(reads / steps)} times a step (${RIDE_READS} along the way it goes)`);
}
ok(RIDE_TUNE.climb < 1, 'a wall is anything steeper than it can climb');
console.log('--- as the owner has it: up anything under 60 degrees');
RIDE_TUNE.climb = HIS;
for (const [name, c, v] of HULLS) {
  const deep = Math.min(1, c.half * 0.8), beside = go(c, (x) => 30 * step(c.half - deep, c.half - deep + 4, x), { v, secs: 3 }), graze = go(c, (x) => 30 * step(8, 12, x), { v: Math.min(v, 40), secs: 4, heading: 0.17 });
  ok(beside.up < 0.9 && beside.vy < 3 && graze.up < 1.4 && graze.vy < 6, `${name} beside a 30 m cliff still isn't sent up it (${beside.up.toFixed(2)} m alongside, ${graze.up.toFixed(2)} running into its foot)`);
  const hill = go(c, (_x, z) => Math.max(0, z - 60) * 1.4, { v: Math.min(v, 25), secs: 6, until: (z) => z > 75 });
  ok(hill.up > 8, `${name} drives up a hill of 54 degrees`);
}

console.log(`\n${checks} checks passed`);
