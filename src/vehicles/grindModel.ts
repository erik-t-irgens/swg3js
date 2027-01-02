// How a hull meets a wall: not stopped and set back, but slowed as it nears, pressed against it, turned along it and
// ground along it for as long as the pilot leans on it. For a cliff, a house, a rock or another vehicle, whoever found it.
//
// - Nearing a wall it is slowed by the cushion only as hard as it takes to touch gently, if there's room for that.
// - Touching, it may sink in a little (`give`) while the rest of its speed into the wall is taken off over a tenth of a second
//   or so. Nothing is thrown back.
// - The push acts where the wall touches, so a nose that meets it swings along it, and a long hull with it.
// - Hardly moving, with the steer held, it's the other way about: the hull turns as it's asked and the wall slides it off.
// - Rubbing costs a little speed. Only a hard meeting costs hull, and only square and fast is it the end.
//
// Senses are the race drive's (heading 0 is +Z, growing toward +X, the hull's left).
//
// Pure: no three, no rapier, no DOM. `stepGrindOf` makes nothing: what it is given goes through a kept record, since a number
// handed to a call the compiler did not build into its caller is a number made.

export const GRIND_TUNE = {
  /** How hard the cushion slows it as it nears a wall. */
  shove: 1,
  /** How far it sinks in before it's stopped short. */
  give: 1,
  /** How much the wall turns it along itself. */
  turn: 1,
  /** The speed rubbing costs. */
  rub: 1,
  /** How many times less a meeting costs than it would. A fast one, square on, is the end whatever this is. */
  grace: 3.5,
  /** The speed a head-on meeting is the end at, over the hull's own. */
  head: 1,
  /** Slow at a wall with the steer held: 1 lets the hull turn and slides it off the wall, 0 lets the wall hold the nose. */
  free: 1,
  /** The speeds along the nose that is whole up to, and gone by (m/s), and how fast the wall may slide it (m/s). */
  freeTo: 6,
  freeOff: 16,
  slide: 7,
};
/** How square a meeting has to be to count as head on: 0.72 is within 44 degrees of straight in. */
export const HEAD_ON = 0.72;
export type GrindTune = typeof GRIND_TUNE;

export interface GrindHull {
  length: number;
  half: number;
  /** From how far off it is slowed (m), and how hard at most (m/s2). */
  feel: number;
  brake: number;
  /** How far it may sink in (m): a hand's breadth for a hull, more for a pod, whose engine is pushed in on its mounts. */
  give: number;
  /** Speed into a wall that starts to cost hull, and that ends it (m/s). */
  hurt: number;
  wreck: number;
}
export const GRINDS: Record<'pod' | 'bike' | 'car', Omit<GrindHull, 'length' | 'half'>> = {
  pod: { feel: 3, brake: 48, give: 0.8, hurt: 15, wreck: 44 },
  bike: { feel: 1.6, brake: 40, give: 0.25, hurt: 13, wreck: 36 },
  car: { feel: 1.6, brake: 36, give: 0.25, hurt: 12, wreck: 34 },
};

/** Numbers to a contact: the gap (below 0 inside), the way out in x and z, and where on the hull, left and forward. The same as `rideModel.ts`'s `NEAR`. */
export const TOUCH = 5;

export interface GrindState {
  /** The velocity after it, and what it added to the hull's turning (rad/s). */
  vx: number;
  vz: number;
  turn: number;
  /** How far the hull must be moved this step, where it sank past its give. */
  moveX: number;
  moveZ: number;
  /** 0 to 1: how hard it's rubbing, eased, for the sound, the sparks and the shake. */
  press: number;
  /** Where on the hull it rubs (left, forward) and the wall's way out there. */
  left: number;
  forward: number;
  outX: number;
  outZ: number;
  /** Hull lost this step, 0 to 1. */
  cost: number;
  /** The speed it met the wall at, on the step it did, 0 on any other. */
  met: number;
  /** That meeting was head on and fast enough to be the end. */
  dead: boolean;
  /** Working: the hardest meeting this touch has been charged for, and seconds since it last touched. */
  paid: number;
  since: number;
}
export function newGrind(): GrindState {
  // (Every number a fraction first, so that each field holds a number of its own and a step writes it in place.)
  const s = { vx: 0.5, vz: 0.5, turn: 0.5, moveX: 0.5, moveZ: 0.5, press: 0.5, left: 0.5, forward: 0.5, outX: 0.5, outZ: 0.5, cost: 0.5, met: 0.5, dead: false, paid: 0.5, since: 9.5 };
  s.vx = s.vz = s.turn = s.moveX = s.moveZ = s.press = s.left = s.forward = s.outX = s.outZ = s.cost = s.met = s.paid = 0;
  s.since = 9;
  return s;
}
/** What a step is given besides the walls: how many of them, the hull's velocity over the ground, its turning (rad/s), where it points, and the turn the pilot asks for. */
export interface GrindAsk {
  n: number;
  vx: number;
  vz: number;
  w: number;
  heading: number;
  steer: number;
}
export function newGrindAsk(): GrindAsk {
  return { n: 0, vx: 0.5, vz: 0.5, w: 0.5, heading: 0.5, steer: 0.5 };
}
const ASK = newGrindAsk();

/** (Where a branch seldom runs the two are written out instead: `rideModel.ts`'s says why.) */
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
/**
 * The fastest it may be nearing each wall of a step (m/s), by the gap to it; below 0, how fast it's to be let out. (Down to nothing a hand's
 * breadth off, which is as good as touching.) Worked out for them all as the step begins and kept: asked for wall by wall on the way a hull
 * goes only while it is held slow at one, each answer was a number made, a kilobyte and a half a step for as long as it stood there.
 */
let nearing = new Float64Array(24);
/** What meeting a wall at `into` m/s costs: 0 nothing, 1 the whole of the hull. `grace` divides it, and then no one glancing blow takes it all. */
export function grindCost(h: GrindHull, into: number, grace = 1): number {
  return into <= h.hurt ? 0 : Math.min(clamp(1 - 0.16 * (grace - 1), 0.5, 1), ((into - h.hurt) / (h.wreck - h.hurt)) ** 1.6 / Math.max(0.1, grace));
}
/** Whether a meeting is the end by itself: square on, and as fast as `wreck`. */
export function headOn(h: GrindHull, into: number, square: number, t: GrindTune = GRIND_TUNE): boolean {
  return square >= HEAD_ON && into >= h.wreck * t.head;
}

/**
 * One step against `n` walls, `TOUCH` numbers each in `touch`. `vx`, `vz` is the hull's velocity over the ground, `w` its
 * turning (rad/s) and `heading` where it points. `steer` is the turn the pilot asks for (rad/s, in the sense of `w`), 0 for none.
 */
export function stepGrind(s: GrindState, h: GrindHull, touch: Float64Array, n: number, vx: number, vz: number, w: number, heading: number, dt: number, t: GrindTune = GRIND_TUNE, steer = 0): void {
  ASK.n = n;
  ASK.vx = vx;
  ASK.vz = vz;
  ASK.w = w;
  ASK.heading = heading;
  ASK.steer = steer;
  stepGrindOf(s, h, touch, ASK, dt, t);
}
/** `stepGrind` through a record, for a hull stepped every frame. */
export function stepGrindOf(s: GrindState, h: GrindHull, touch: Float64Array, q0: GrindAsk, dt: number, t: GrindTune = GRIND_TUNE): void {
  const n = q0.n, w = q0.w, heading = q0.heading, steer = q0.steer;
  let vx = q0.vx, vz = q0.vz;
  const lx = Math.cos(heading), lz = -Math.sin(heading), nx = Math.sin(heading), nz = Math.cos(heading);
  // How the hull's weight is spread along it: a push at the nose turns it more than it moves it.
  const spread = (h.length * h.length + 4 * h.half * h.half) / 12;
  const give = h.give * t.give;
  s.moveX = s.moveZ = s.turn = s.cost = s.met = 0; s.dead = false;
  if (n > nearing.length) nearing = new Float64Array(n);
  const near = nearing;
  for (let k = 0; k < n; k++) {
    const gap = touch[k * TOUCH];
    near[k] = gap > 0 ? Math.sqrt(2 * h.brake * t.shove * Math.max(0, gap - 0.08)) : -Math.min(2.5, -gap * 5);
  }
  let turn = 0, pressed = 0, deepest = Infinity, hardest = 0, touching = false;
  // How square the hardest meeting is, by the way the hull was going when it came.
  const speed0 = Math.sqrt(vx * vx + vz * vz), vx0 = vx, vz0 = vz;
  let square = 0;
  // Hardly moving and asked to turn: what the turning would push into a wall slides the hull off it instead (`offX`, `offZ`).
  const free = steer === 0 ? 0 : t.free * Math.max(0, Math.min(1, Math.abs(steer) / 0.2)) * (1 - Math.max(0, Math.min(1, (Math.abs(vx * nx + vz * nz) - t.freeTo) / (t.freeOff - t.freeTo))));
  let offX = 0, offZ = 0;
  if (free > 0) {
    // A few times over, for a hull with a wall on either side.
    for (let pass = 0; pass < 4; pass++) for (let k = 0; k < n; k++) {
      const q = k * TOUCH, gap = touch[q], ox = touch[q + 1], oz = touch[q + 2];
      if (gap > h.feel) continue;
      const arm = touch[q + 4] * (lx * ox + lz * oz) - touch[q + 3] * (nx * ox + nz * oz);
      const over = -(offX * ox + offZ * oz + w * arm) - near[k];
      if (over > 0) { offX += ox * over; offZ += oz * over; }
    }
    const much = Math.sqrt(offX * offX + offZ * offZ), most = free * Math.min(1, t.slide / Math.max(1e-6, much));
    offX *= most; offZ *= most;
  }
  // Twice over, so two walls at once (a corner, an alley's end) settle against each other.
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < n; k++) {
      const q = k * TOUCH, gap = touch[q], ox = touch[q + 1], oz = touch[q + 2], a = touch[q + 3], b = touch[q + 4];
      if (gap > h.feel) continue;
      // How a turn to the left moves this point along the wall's way out.
      const arm = b * (lx * ox + lz * oz) - a * (nx * ox + nz * oz);
      const into = -((vx + offX) * ox + (vz + offZ) * oz + (w + turn) * arm);
      const most = near[k];
      if (gap < 0.12) touching = true;
      if (pass === 0 && gap < 0.12 && into > hardest) { hardest = into; square = speed0 > 1 ? -(vx0 * ox + vz0 * oz) / speed0 : 0; }
      if (pass === 0 && gap < deepest) { deepest = gap; s.left = a; s.forward = b; s.outX = ox; s.outZ = oz; }
      if (gap < -give && pass === 0) {
        const deep = Math.min(-gap - give, 14 * dt);
        if (deep > Math.sqrt(s.moveX * s.moveX + s.moveZ * s.moveZ)) { s.moveX = ox * deep; s.moveZ = oz * deep; }
      }
      if (into <= most) continue;
      let off = into - most;
      if (gap > 0) off = Math.min(off, h.brake * 1.2 * t.shove * dt);
      // Into it: taken off over a tenth of a second at first, all at once by the time it has sunk as far as it may.
      if (gap <= 0) {
        const deep = Math.max(0, Math.min(1, -gap / Math.max(0.02, give)));
        off *= Math.min(1, (22 + 160 * deep * deep) * dt);
      }
      // Free, it isn't turned back by a wall, unless there's no room to slide off it.
      const held = free > 0 && arm * steer < 0 ? 1 - free * (1 - Math.max(0, Math.min(1, -((offX * ox + offZ * oz) + w * arm) - most - 0.2))) : 1;
      const share = arm * arm * t.turn * held, push = off / (1 + share / spread);
      vx += ox * push; vz += oz * push; turn += (push * arm * t.turn * held) / spread;
      if (gap < 0.12) pressed += push;
    }
  }
  // What a meeting costs is charged once, for its hardest, however long the hull then rubs along.
  s.since = touching ? 0 : s.since + dt;
  if (s.since > 0.3) s.paid = 0;
  if (touching && hardest > s.paid + 1) {
    s.dead = headOn(h, hardest, square, t);
    s.cost = s.dead ? 1 : grindCost(h, hardest, t.grace) - grindCost(h, s.paid, t.grace);
    if (hardest > 2) s.met = hardest;
    s.paid = hardest;
  }
  const v = Math.sqrt(vx * vx + vz * vz);
  if (touching && v > 0.1) {
    const less = Math.min(v, (0.12 * pressed + (0.6 + 0.03 * v) * dt) * t.rub);
    vx -= (vx / v) * less; vz -= (vz / v) * less;
  }
  // Along the wall it comes round to the way it's going, so a long hull is never left lying across.
  if (touching && v > 2) {
    const along = Math.atan2(vx * lx + vz * lz, vx * nx + vz * nz);
    if (Math.abs(along) > 0.12 && Math.abs(along) < 2.2) turn += Math.max(-1, Math.min(1, along)) * 9 * dt * t.turn * (along * steer < 0 ? 1 - free : 1);
  }
  s.moveX += offX * dt; s.moveZ += offZ * dt;
  const hard = touching ? Math.max(0, Math.min(1, 0.25 + pressed / Math.max(1e-4, dt) / 40)) * Math.max(0, Math.min(1, v / 12)) : 0;
  s.press += (hard - s.press) * Math.min(1, dt / (hard > s.press ? 0.04 : 0.16));
  s.vx = vx; s.vz = vz; s.turn = turn;
}
