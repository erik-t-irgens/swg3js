// How a hull rubs along a wall (src/vehicles/grindModel.ts), driven in node against flat walls made here: it's slowed before it
// touches, pressed and never thrown back, turned along the wall, never far into it, and charged once for how hard it met it.
// Synthetic numbers only.
import assert from 'node:assert/strict';
import { GRINDS, GRIND_TUNE, HEAD_ON, TOUCH, grindCost, headOn, newGrind, stepGrind, type GrindHull } from '../../../src/vehicles/grindModel.ts';

let checks = 0;
const ok = (cond: boolean, what: string) => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
const RAD = 180 / Math.PI;
const HULLS: [string, GrindHull][] = [
  ['a pod', { ...GRINDS.pod, length: 15, half: 3 }],
  ['a racing bike', { ...GRINDS.bike, length: 4, half: 0.8 }],
  ['a landspeeder', { ...GRINDS.car, length: 5.4, half: 1.4 }],
];
interface Slid {
  sank: number;
  back: number;
  hardest: number;
  yaw: number;
  cost: number;
  charges: number;
  speed: number;
  heading: number;
  moved: number;
  press: number;
}
/** Into walls at x = `gap` (and -`gap` for two) at `deg` to them, pushed on at `on` m/s2 the way it was first sent. */
function slide(h: GrindHull, deg: number, v: number, o: { secs?: number; dt?: number; two?: boolean; on?: number; gap?: number } = {}): Slid {
  const s = newGrind(), touch = new Float64Array(TOUCH * 16), dt = o.dt ?? 1 / 120, first = deg / RAD, wall = o.gap ?? h.half + 6;
  let x = 0, z = 0, heading = first, w = 0, vx = Math.sin(first) * v, vz = Math.cos(first) * v;
  const out: Slid = { sank: 0, back: 0, hardest: 0, yaw: 0, cost: 0, charges: 0, speed: 0, heading: 0, moved: 0, press: 0 };
  for (let k = 0; k * dt < (o.secs ?? 3); k++) {
    let n = 0;
    const lx = Math.cos(heading), nx = Math.sin(heading);
    for (const a of [h.half, -h.half]) for (const b of [h.length / 2, 0, -h.length / 2]) {
      const px = x + lx * a + nx * b;
      for (const side of o.two ? [1, -1] : [1]) {
        const gap = wall - px * side;
        if (gap > h.feel) continue;
        touch.set([gap, -side, 0, a, b], n * TOUCH); n++;
        out.sank = Math.max(out.sank, -gap);
      }
    }
    stepGrind(s, h, touch, n, vx, vz, w, heading, dt);
    out.hardest = Math.max(out.hardest, Math.hypot(s.vx - vx, s.vz - vz) / dt);
    vx = s.vx + Math.sin(first) * (o.on ?? 0) * dt; vz = s.vz + Math.cos(first) * (o.on ?? 0) * dt;
    out.moved = Math.max(out.moved, Math.hypot(s.moveX, s.moveZ));
    // Its turning dies away as the drive's would.
    w = (w + s.turn) * Math.exp(-dt / 0.1);
    heading += w * dt; x += vx * dt + s.moveX; z += vz * dt + s.moveZ;
    assert.ok(Number.isFinite(x + z + heading + s.press), 'every number stays a number');
    out.yaw = Math.max(out.yaw, Math.abs(w) * RAD); out.back = Math.max(out.back, -vx); out.press = Math.max(out.press, s.press);
    if (s.cost > 0) { out.cost += s.cost; out.charges++; }
  }
  out.speed = Math.hypot(vx, vz); out.heading = heading * RAD;
  return out;
}

console.log('--- meeting a wall');
for (const [name, h] of HULLS) {
  for (const [deg, v] of [[8, 40], [20, 40], [40, 25]] as const) {
    const s = slide(h, deg, v);
    ok(s.sank < h.give + 0.25, `${name} at ${deg} degrees and ${v} m/s sinks no further in than ${s.sank.toFixed(2)} m`);
    ok(s.back < 1.5 && s.moved < 0.12, `...isn't thrown back (${s.back.toFixed(2)} m/s) or set back (${(s.moved * 100).toFixed(0)} cm a step at most)`);
    ok(s.hardest < 1200 && s.yaw < 420, `...the hardest of it ${(s.hardest / 9.81).toFixed(0)} g, its nose turned at ${s.yaw.toFixed(0)} degrees a second at most`);
    ok(s.speed > v * Math.cos(deg / RAD) * 0.72, `...and slides on at ${s.speed.toFixed(0)} m/s`);
    ok(s.cost === 0, `...for nothing`);
  }
  const lean = slide(h, 15, 30, { on: 14, secs: 4 });
  ok(lean.press > 0.15 && lean.sank < h.give + 0.25, `${name} held against a wall grinds along it (${lean.press.toFixed(2)}) and stays out of it`);
}

console.log('--- what it costs');
for (const [name, h] of HULLS) {
  ok(grindCost(h, h.hurt) === 0 && grindCost(h, h.wreck) === 1 && grindCost(h, (h.hurt + h.wreck) / 2) < 0.5, `${name} is hurt from ${h.hurt} m/s into a wall and ended at ${h.wreck}`);
  const square = slide(h, 90, h.wreck * 1.3, { secs: 1 });
  ok(square.cost >= 0.99 && square.charges <= 2, `...square on and fast it's a wreck`);
  const some = slide(h, 90, h.hurt * 2, { secs: 1.5 });
  ok(some.cost > 0 && some.cost < 0.8 && some.charges <= 2, `...slower it costs ${Math.round(some.cost * 100)}%, charged for once`);
  const into = (h.hurt + h.wreck) / 2, less = grindCost(h, into) / grindCost(h, into, GRIND_TUNE.grace);
  ok(Math.abs(less - GRIND_TUNE.grace) < 1e-9 && grindCost(h, h.wreck * 3, GRIND_TUNE.grace) <= 0.601, `...forgiving, the same meeting costs ${less.toFixed(1)} times less, and no one glancing blow takes it all`);
  ok(headOn(h, h.wreck, 1) && headOn(h, h.wreck, HEAD_ON) && !headOn(h, h.wreck * 2, HEAD_ON - 0.05) && !headOn(h, h.wreck - 1, 1), `...but square on at ${Math.round(h.wreck * 3.6)} km/h is always the end`);
}

console.log('--- narrow places, frame rates');
for (const [name, h] of HULLS) {
  const s = slide(h, 4, 25, { two: true, gap: h.half + 0.9, on: 10, secs: 4 });
  ok(s.sank < h.give + 0.35 && s.cost === 0, `${name} between two walls hardly wider than itself settles between them (${s.sank.toFixed(2)} m)`);
  const across = slide(h, 80, 14, { two: true, gap: h.length * 0.42, on: 8, secs: 6 });
  ok(across.sank < h.give + h.length * 0.2, `...and jammed across them it stays out of them (${across.sank.toFixed(1)} m, ${across.heading.toFixed(0)} degrees, ${across.speed.toFixed(0)} m/s)`);
  const at = [1 / 30, 1 / 60, 1 / 144].map((dt) => slide(h, 20, 35, { dt }));
  const speeds = at.map((a) => a.speed);
  ok(Math.max(...speeds) - Math.min(...speeds) < 3.5 && at.every((a) => a.sank < h.give + 0.45), `${name} slides alike at 30, 60 and 144 frames a second (${speeds.map((v) => v.toFixed(1)).join(', ')} m/s)`);
}
{
  const s = newGrind(), h = HULLS[0][1];
  stepGrind(s, h, new Float64Array(TOUCH), 0, 12, -5, 0.3, 1, 1 / 60);
  ok(s.vx === 12 && s.vz === -5 && s.turn === 0 && s.press === 0, 'with no wall near nothing is touched');
}
// Hardly moving with the steer held, the hull turns as it's asked and the wall slides it off: the drive's own turning, eased to what's asked.
function pivot(h: GrindHull, steer: number, o: { free?: number; both?: number; heading?: number; ahead?: number } = {}) {
  const s = newGrind(), touch = new Float64Array(TOUCH * 32), dt = 1 / 120, t = { ...GRIND_TUNE, free: o.free ?? 1 };
  let x = -(h.length / 2 + (o.ahead ?? 0)), z = 0, heading = (o.heading ?? 90) / RAD, w = 0, sank = 0, fastest = 0;
  const from = heading;
  for (let k = 0; k < 240; k++) {
    let n = 0;
    const lx = Math.cos(heading), lz = -Math.sin(heading), nx = Math.sin(heading), nz = Math.cos(heading);
    for (const a of [h.half, -h.half]) for (const b of [h.length / 2, 0, -h.length / 2]) {
      const px = x + lx * a + nx * b, pz = z + lz * a + nz * b;
      if (-px <= h.feel) { touch.set([-px, -1, 0, a, b], n++ * TOUCH); sank = Math.max(sank, px); }
      if (o.both !== undefined) for (const side of [1, -1]) { const gap = o.both - pz * side; if (gap <= h.feel) { touch.set([gap, 0, -side, a, b], n++ * TOUCH); sank = Math.max(sank, -gap); } }
    }
    w += (steer - w) * Math.min(1, dt / 0.12);
    stepGrind(s, h, touch, n, 0, 0, w, heading, dt, t, steer);
    w += s.turn; heading += w * dt; x += s.vx * dt + s.moveX; z += s.vz * dt + s.moveZ;
    fastest = Math.max(fastest, Math.hypot(s.vx, s.vz));
    assert.ok(Number.isFinite(x + z + heading), 'every number stays a number');
  }
  return { turned: (heading - from) * RAD, sank, fastest };
}
for (const [name, h] of HULLS) {
  const l = pivot(h, 1), r = pivot(h, -1), before = pivot(h, 1, { free: 0, heading: 40 }), after = pivot(h, 1, { heading: 40 });
  ok(l.turned > 100 && r.turned < -100, `${name} stopped nose on to a wall turns either way as it's asked (${l.turned.toFixed(0)} and ${r.turned.toFixed(0)} degrees in two seconds)`);
  ok(after.turned > 100 && after.turned > before.turned, `${name} turning its nose through a wall is slid off it, where it was held (${after.turned.toFixed(0)} degrees, ${before.turned.toFixed(0)} before)`);
  ok(Math.max(l.sank, r.sank, after.sank) < h.give + 0.15, `${name} doesn't sink into it doing so (${Math.max(l.sank, r.sank, after.sank).toFixed(2)} m)`);
  ok(Math.max(l.fastest, after.fastest) < 0.6, `${name} is moved off, not sent off (${Math.max(l.fastest, after.fastest).toFixed(2)} m/s left in it)`);
  const tight = pivot(h, 1, { both: h.half + 0.3, ahead: 6 });
  ok(tight.sank < h.give + 0.5, `${name} in a crack too narrow to turn in stays in it (${tight.turned.toFixed(0)} degrees, ${tight.sank.toFixed(2)} m in)`);
}
{
  const h = HULLS[0][1], a = newGrind(), b = newGrind(), touch = new Float64Array([-0.1, -1, 0, 3, 7.5]);
  for (const s of [a, b]) stepGrind(s, h, touch, 1, 8, 40, 0.4, 0.2, 1 / 120, { ...GRIND_TUNE, free: s === a ? 1 : 0 }, 1);
  ok(JSON.stringify(a) === JSON.stringify(b), 'at speed the steer changes nothing in how it meets a wall');
}

console.log(`\n${checks} checks passed`);
