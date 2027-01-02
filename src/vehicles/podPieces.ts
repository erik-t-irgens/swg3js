// A pod as three things and not one: two engines and a cockpit, each hung on springs from where the pod has it, so that in a bend
// the outer engine rises and the inner one sinks, the cockpit swings out behind them, and on rough ground each engine takes its
// own bumps. It stands for the demo's `podParts` and `podFlight`, with the owner's numbers as it left them.
//
// It is for the eye alone. There is still one pod that is driven, that meets walls and that goes to the other players; nothing
// here is read back by the drive, so the same keys take it along the same path with the pieces or without (podPieces.test.ts
// holds that to the bit).
//
// - **The springs** (`springs`): each piece is pushed by what the pod does (a hard turn, a landing, gathering speed), by the
//   ground under it alone, by a wall pressing it in, and by the others (the binder between the engines, the cables to the
//   cockpit). Each has a furthest place it can go.
// - **The flight** (`flight`): in a turn the outer engine rises first and the inner one sinks after it, and on the straight each
//   drifts up and down by itself, about once a second, no two alike.
// - **The lift** (`lift`): no piece goes into the ground. Each engine's underside is known from its own model (podShape.ts), the
//   ground is asked for under five places along it and its two tips, and when the lower one would go in, the pair is raised clear.
//
// Stepped on the grip handling's own clock (`GRIP_DT`, two steps to each of the physics'), and drawn between the last two
// sixtieths of a second by the very share the hull is (`share`), or the pieces would jump against the hull above 60 frames.
//
// The pod's frame: x to its left, y up, z forward. Turns are small: nose up, nose left, left side up (rad).
//
// Pure: no three, no rapier, no DOM, and a step makes nothing: every number goes through the kept fields and arrays.
import { CAB, LEFT, RIGHT, UNDER_ROWS, UNDER_SPOTS, UNDER_WAYS, type PodShape } from './podShape.ts';

/** The pieces' springs, as the owner set them in the demo on 31 December. */
export const PARTS_TUNE = {
  /** How stiffly the pieces are held: under 1 is looser. */
  hold: 1,
  /** How far they may go. */
  play: 1.6,
  /** How much the engines strain and tremble under power. */
  strain: 4,
  /** How much each follows the ground under it alone. */
  ground: 1,
  /**
   * How far the cockpit keeps over and behind its engines while the pod banks (ours). The demo's hung as low as its engines; the game's
   * sit one to three metres higher, and a pod banked 59 degrees about its underside threw them that far into the bend, past all
   * they swing out of it. At 1 the cockpit's height over its engines stays upright and it tilts where it hangs; at 0 it goes with the bank.
   */
  level: 1,
};
/** The engines' own flight, as he set it. At 1 each is the film as he measured it by eye. */
export const FLIGHT_TUNE = {
  /** How far the outer engine rises and the inner one sinks. */
  rise: 2.5,
  /** How far both roll into the turn. */
  roll: 0,
  /** How much closer they draw in a turn. */
  close: 1.15,
  /** How much each drifts up and down by itself. */
  wander: 3,
};

/**
 * How a pod with clips of its own comes up from its idle into its run while it is drawn in its pieces (the two are poses more than
 * motions, the cockpit metres apart in them): with its speed, from `from` to `to` m/s, `ease` seconds behind it. Changed over at a walking
 * pace, as it is in one piece (`POD_GAIT`), Gasgano's cockpit rose 3.9 m in a fifth of a second; flat out from a stand a pod is at
 * 45 m/s after about a second and a half.
 */
export const POD_RISE = { from: 1, to: 45, ease: 0.35 };

/** An engine's spring and the cockpit's: how quickly each comes back (rad/s) sideways, up and along, what is lost of a swing, how much of the pod's own push it takes, its weight's share, and how far it may go (m, rad; times `play`). */
const SPRING = [
  { across: 12, upward: 11, along: 15, damp: 0.42, follow: 0.5, mostX: 0.95, mostY: 0.75, mostZ: 0.5, mostTurn: 0.3 },
  { across: 12, upward: 11, along: 15, damp: 0.42, follow: 0.5, mostX: 0.95, mostY: 0.75, mostZ: 0.5, mostTurn: 0.3 },
  { across: 7.5, upward: 9, along: 13, damp: 0.38, follow: 0.85, mostX: 1.7, mostY: 0.9, mostZ: 0.5, mostTurn: 0.5 },
] as const;
/** The flight at the hardest turn and on the straight (m, rad), and how quickly the outer and the inner engine come to it. */
const FLY = {
  rise: 0.48, sink: 0.36, roll: 0.3, close: 0.24, toe: 0.045, wander: 0.24, wanderRoll: 0.055, wanderNose: 0.022,
  /** Of the ground under one engine alone, how much more it takes than its spring gives it. */
  ground: 0.55,
  outer: 8.6, inner: 6.4, damp: 0.46, mostY: 1, mostRoll: 0.55,
};
/** What keeps the pieces off the ground. */
const LIFT = {
  /**
   * What the lower engine keeps between itself and the ground (m), the least it is ever left with (the ground is only known where a step
   * ends, a metre and more apart at speed), and how quickly the pair is raised and let down (s). Whatever stands under a corner is its
   * floor, a hillside too steep to climb as well: a wall left out of it would leave an engine in every other slope.
   */
  clear: 0.3, least: 0.07, up: 0.07, down: 0.28,
  /** Of the pair's lift the cockpit takes this share at first, drawn after them by its cables, and hangs no further under them for it than this (m). */
  cabin: 0.35, slack: 1.17,
};
/** How fast a wall pushes a piece in (m/s): the drive may first feel a wall with two metres of the pod in it, and put out of that at once a piece leaps, the cockpit with the eyes of whoever sits in it. */
const PRESS = 14;
/** What the two engines always keep open between them (m). */
const APART = 0.1;
/** How a pod nobody rides comes to rest: the seconds its flight takes to die down, and how slowly everything must move before it is left standing. */
const REST = { ease: 0.5, still: 0.002 };

/** A piece's numbers on its spring: where it is off its place, how fast, how it is turned (nose up, nose left, left side up), how fast. */
const OX = 0, OY = 1, OZ = 2, VX = 3, PITCH = 6, WP = 9;
const SPRINGS = 12;
/** An engine's numbers in flight. */
const FX = 0, FY = 1, FPITCH = 2, FYAW = 3, FROLL = 4, FVY = 5, FVROLL = 6;
const FLIGHTS = 7;
/** What is drawn of a piece: off its place (left, up, forward), nose up, nose left, left side up. */
export const DRAWN = 6;
/** Where the pod's clip has a piece, its middle and its own nose up and left side up (`base`). */
export const BASED = 5;

/** What is asked of the ground at one place under a piece: where (x, z), its height there (written by whoever reads it), how high the piece's own lowest place stands there, and the plane the pod rides. */
export const SPOT = 5;

/** What a step is handed of the pod. Written in place; every field starts as a fraction, so a step makes no number. */
export interface PiecesInput {
  /** Somebody rides it: with nobody the pieces come to rest, and a parked pod stands as still as one in one piece. */
  ridden: boolean;
  /** The pod's own push in its frame: to its left, up, forward (m/s2). */
  ax: number;
  ay: number;
  az: number;
  /** Its engines' power, 0 to 1.5; how hard it turns, -1 right to 1 left; its speed as a share of its top; and its speed (m/s). */
  power: number;
  turn: number;
  fast: number;
  speed: number;
  /** Where its frame stands in the world, and how it is turned (rad): the nose up, the left side up, its heading. */
  x: number;
  y: number;
  z: number;
  pitch: number;
  roll: number;
  heading: number;
  /** How much of its roll is its bank in a turn and no lie of the ground (rad). */
  bank: number;
  /** The plane of the ground it rides: its height under the pod's middle, and its own slopes (rise over run) forward and to the left. */
  plane: number;
  slopeZ: number;
  slopeX: number;
  /** How far over that ground it flies past its usual height: 0 riding, 1 and more clear of it. */
  aloft: number;
  /** How far the whole pod has been raised already so that its box clears the ground in a bend (m). */
  box: number;
  /** The walls about it, five numbers each, as rideModel.ts finds them. */
  near: Float64Array | null;
  nears: number;
}
function newPiecesInput(): PiecesInput {
  return { ridden: false, ax: 0.5, ay: 0.5, az: 0.5, power: 0.5, turn: 0.5, fast: 0.5, speed: 0.5, x: 0.5, y: 0.5, z: 0.5, pitch: 0.5, roll: 0.5, heading: 0.5, bank: 0.5, plane: 0.5, slopeZ: 0.5, slopeX: 0.5, aloft: 0.5, box: 0.5, near: null, nears: 0 };
}

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

/** What a pod's pieces keep from step to step. Made once with the pod, written in place. */
export class PodPieces {
  readonly shape: PodShape;
  readonly in: PiecesInput = newPiecesInput();
  /** Each pod flies to its own time. */
  seed = 0.5;
  /** The springs and the flight. */
  readonly p = new Float64Array(3 * SPRINGS);
  readonly f = new Float64Array(2 * FLIGHTS);
  /** How hurt each piece is, 0 to 1: a hurt engine hangs lower, looser and trembles more. Nobody writes it yet: it is where the damage shown on an engine goes. */
  readonly hurt = new Float64Array(3);
  /** The ground under each alone, against the plane the pod rides: higher or lower (m), and its slope along the piece. */
  readonly over = new Float64Array(3);
  readonly tip = new Float64Array(3);
  /** Where the pod's clips have each piece (`BASED` numbers a piece): its middle at rest until somebody says otherwise. */
  readonly base = new Float64Array(3 * BASED);
  /** The pieces as the last step left them and as they stood when the last sixtieths began (`DRAWN` numbers a piece), and the share of the way between the two that is drawn. */
  readonly now = new Float64Array(3 * DRAWN);
  readonly was = new Float64Array(3 * DRAWN);
  share = 0.5;
  clock = 0.5;
  /** How far the pair is raised clear of the ground, and the cockpit by itself over its share of that (m). */
  readonly raised = new Float64Array(2);
  /** 1 with somebody in it, dying down to 0; and left standing, nothing moving (`asleep`). */
  awake = 0.5;
  asleep = false;
  /** The places under the pieces the ground is asked for at (`SPOT` numbers each). */
  readonly spots: Float64Array;
  /** How high each engine's and the cockpit's lowest place stood over the ground as the last step left it (m): for the tests and the console. */
  readonly gap = new Float64Array(3);
  /** Working room: the step's seconds (handed to its parts as a field, since a number handed to a call is a number made), what each piece would need to be raised by, and the pose asleep. */
  private dt = 0.5;
  /** One step past the last time the ground was asked for. */
  private half = false;
  private readonly need = new Float64Array(3);
  private readonly slept = new Float64Array(3);

  constructor(shape: PodShape, seed = 0) {
    this.shape = shape;
    this.spots = new Float64Array(shape.parts.length * UNDER_SPOTS * SPOT);
    this.seed = seed;
    for (let k = 0; k < 3; k++) {
      const h = shape.parts[k];
      if (!h) continue;
      this.base[k * BASED] = h.x;
      this.base[k * BASED + 1] = h.y;
      this.base[k * BASED + 2] = h.z;
    }
    this.still();
    this.clock = 0;
    this.awake = 0;
    this.share = 1;
  }

  /** Every piece in its place, with nothing moving: a pod just taken over, or put somewhere else. */
  still(): void {
    this.p.fill(0);
    this.f.fill(0);
    this.over.fill(0);
    this.tip.fill(0);
    this.now.fill(0);
    this.was.fill(0);
    this.gap.fill(0);
    this.raised.fill(0);
    this.asleep = false;
    this.half = false;
  }

  /** The start of the next sixtieths: what is drawn goes on from where the pieces stand now. */
  mark(): void {
    const a = this.was, b = this.now;
    for (let i = 0; i < a.length; i++) a[i] = b[i];
    this.half = false;
  }

  /**
   * One step of `dt` seconds. True when it wants the ground: the height at each of its `spots` written there, and then `settle`. That is on
   * every second step only, which is where one of the physics' own ends and what is drawn stands: reading it is most of what the
   * pieces cost.
   */
  step(dt: number): boolean {
    this.dt = dt;
    if (this.rests()) return false;
    this.clock += this.dt;
    this.springs();
    this.flight();
    this.half = !this.half;
    if (this.half) return false;
    this.dt *= 2;
    this.join();
    this.look();
    return true;
  }
  /** The same with the ground handed over as a reader of it. */
  stepOver(ground: (x: number, z: number) => number, dt: number): void {
    if (!this.step(dt)) return;
    const q = this.spots;
    for (let j = 0; j < q.length; j += SPOT) q[j + 2] = ground(q[j], q[j + 1]);
    this.settle();
  }

  /** Whether the pod stands with nobody in it and everything in it has come to rest: it is left exactly so until it moves or is mounted. */
  private rests(): boolean {
    const i = this.in, s = this.slept, dt = this.dt;
    if (this.asleep) {
      if (!i.ridden && Math.abs(i.speed) < 0.05 && Math.abs(i.y - s[0]) < 0.01 && Math.abs(i.pitch - s[1]) < 0.002 && Math.abs(i.roll - s[2]) < 0.002) return true;
      this.asleep = false;
    }
    this.awake += ((i.ridden ? 1 : 0) - this.awake) * Math.min(1, dt / REST.ease);
    if (i.ridden || this.awake > 0.002 || Math.abs(i.speed) > 0.05 || Math.abs(i.ay) > 0.05) return false;
    const p = this.p, f = this.f;
    for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) if (Math.abs(p[k * SPRINGS + VX + c]) > REST.still || Math.abs(p[k * SPRINGS + WP + c]) > REST.still) return false;
    for (let g = 0; g < 2; g++) if (Math.abs(f[g * FLIGHTS + FVY]) > REST.still || Math.abs(f[g * FLIGHTS + FVROLL]) > REST.still) return false;
    this.asleep = true;
    s[0] = i.y;
    s[1] = i.pitch;
    s[2] = i.roll;
    return true;
  }

  private springs(): void {
    const t = PARTS_TUNE, p = this.p, i = this.in, e = this.dt;
    const ax = clamp(i.ax, -120, 120), ay = clamp(i.ay, -120, 120), az = clamp(i.az, -90, 90);
    for (let k = 0; k < 3; k++) {
      const o = k * SPRINGS, h = SPRING[k], hurt = this.hurt[k], other = (k === LEFT ? RIGHT : LEFT) * SPRINGS;
      const hold = t.hold * (1 - 0.6 * hurt), root = Math.sqrt(hold), loss = 2 * h.damp * root;
      const wx = h.across * h.across * hold, wy = h.upward * h.upward * hold, wz = h.along * h.along * hold;
      // An engine strains against its mounts, each to its own time.
      const beat = this.clock * (k === LEFT ? 1 : 1.13) + k * 2.1, shake = t.strain * (k === CAB ? 0.4 : 1) * i.power * (1 + 5 * hurt);
      let fx = -wx * p[o + OX] - loss * h.across * p[o + VX] - h.follow * ax + shake * 1.6 * (Math.sin(beat * 23) + Math.sin(beat * 37 + 1));
      let fy = -wy * (p[o + OY] - this.over[k] * t.ground + 0.45 * hurt) - loss * h.upward * p[o + VX + 1] - h.follow * ay + shake * 2.2 * (Math.sin(beat * 19 + 2) + 0.7 * Math.sin(beat * 41));
      let fz = -wz * p[o + OZ] - loss * h.along * p[o + VX + 2] - h.follow * az;
      if (k !== CAB) {
        // The binder between the engines: they part and close less easily than they sway together.
        fx -= 45 * (p[o + OX] - p[other + OX]) + 2.5 * (p[o + VX] - p[other + VX]);
        fy -= 18 * (p[o + OY] - p[other + OY]) + 1.5 * (p[o + VX + 1] - p[other + VX + 1]);
        fz -= 18 * (p[o + OZ] - p[other + OZ]);
      } else {
        // The cables: the cockpit is drawn after its engines.
        fx += 22 * (p[OX] + p[SPRINGS + OX]) * 0.5;
        fy += 22 * (p[OY] + p[SPRINGS + OY]) * 0.5;
      }
      p[o + VX] += fx * e;
      p[o + VX + 1] += fy * e;
      p[o + VX + 2] += fz * e;
      p[o + OX] += p[o + VX] * e;
      p[o + OY] += p[o + VX + 1] * e;
      p[o + OZ] += p[o + VX + 2] * e;
      // How it is turned: with the ground under it, and with the way it is swinging.
      const w = h.across * 0.95 * root, wt = w * w, far = h.mostTurn * t.play;
      const nose = clamp(this.tip[k] * t.ground + p[o + VX + 1] * 0.02, -h.mostTurn, h.mostTurn);
      const yaw = k === CAB ? p[o + OX] * 0.2 : p[o + VX] * 0.012;
      const roll = k === CAB ? -p[o + OX] * 0.12 : (k === LEFT ? 1 : -1) * p[o + OY] * 0.1 - p[o + OX] * 0.08;
      for (let c = 0; c < 3; c++) {
        const want = c === 0 ? nose : c === 1 ? yaw : roll;
        p[o + WP + c] += (wt * (want - p[o + PITCH + c]) - loss * w * p[o + WP + c]) * e;
        p[o + PITCH + c] += p[o + WP + c] * e;
        if (p[o + PITCH + c] > far) {
          p[o + PITCH + c] = far;
          if (p[o + WP + c] > 0) p[o + WP + c] = 0;
        } else if (p[o + PITCH + c] < -far) {
          p[o + PITCH + c] = -far;
          if (p[o + WP + c] < 0) p[o + WP + c] = 0;
        }
      }
    }
    this.pressed();
    // As far as each goes and no further. (It comes up against that softly: most of the speed is lost there.)
    for (let k = 0; k < 3; k++) {
      const o = k * SPRINGS, h = SPRING[k];
      for (let c = 0; c < 3; c++) {
        const most = (c === 0 ? h.mostX : c === 1 ? h.mostY : h.mostZ) * t.play;
        if (p[o + c] > most) {
          p[o + c] = most;
          if (p[o + VX + c] > 0) p[o + VX + c] *= -0.15;
        } else if (p[o + c] < -most) {
          p[o + c] = -most;
          if (p[o + VX + c] < 0) p[o + VX + c] *= -0.15;
        }
      }
    }
  }

  /** A wall the pod has sunk into pushes the piece that met it in until it is clear, at the end that met it. */
  private pressed(): void {
    const i = this.in, near = i.near, p = this.p, t = PARTS_TUNE;
    if (!near || i.nears === 0) return;
    const sin = Math.sin(i.heading), cos = Math.cos(i.heading);
    for (let j = 0; j < i.nears; j++) {
      const deep = -near[j * 5];
      if (deep <= 0) continue;
      const left = near[j * 5 + 3], forward = near[j * 5 + 4];
      const k = forward < this.shape.cabFrom ? CAB : left > 0 ? LEFT : RIGHT;
      const o = k * SPRINGS, h = this.shape.parts[k];
      if (!h) continue;
      const nx = near[j * 5 + 1] * cos - near[j * 5 + 2] * sin, nz = near[j * 5 + 1] * sin + near[j * 5 + 2] * cos;
      const at = forward - h.z, in0 = p[o + OX] * nx + p[o + OZ] * nz + p[o + PITCH + 1] * at * nx;
      const off = Math.min(Math.min(deep, SPRING[k].mostX * t.play) - in0, PRESS * this.dt);
      if (off <= 0) continue;
      // (Partly by moving, partly by turning about its middle: the further along it is met the more it turns.)
      const spin = Math.min(0.6, Math.abs(at) * 0.25) * Math.abs(nx), move = 1 - spin;
      p[o + OX] += nx * off * move;
      p[o + OZ] += nz * off * move;
      if (spin > 0) p[o + PITCH + 1] += ((nx < 0 ? -1 : 1) * off * spin) / at;
      const v = p[o + VX] * nx + p[o + VX + 2] * nz;
      if (v < 0) {
        p[o + VX] -= nx * v;
        p[o + VX + 2] -= nz * v;
      }
    }
  }

  private flight(): void {
    const t = FLIGHT_TUNE, k = FLY, i = this.in, f = this.f, e = this.dt;
    const turn = clamp(i.turn, -1.1, 1.1), hard = Math.abs(turn), ease = 1 - Math.exp(-e / 0.16);
    // Standing it only breathes. The faster, the livelier. The two keep different time, or they would rock as one.
    const lively = (0.3 + 0.7 * clamp(i.fast, 0, 1)) * t.wander * this.awake, mostY = k.mostY * Math.max(1, t.rise / 2.5, t.wander / 3);
    for (let g = 0; g < 2; g++) {
      const o = g * FLIGHTS, side = g === LEFT ? 1 : -1, outer = -side * turn, seed = this.seed + g * 2.17;
      const w = k.inner + (k.outer - k.inner) * clamp(0.5 + outer, 0, 1), much = lively * (1 + 2.2 * this.hurt[g]);
      const beat = this.clock * (g === LEFT ? 1 : 1.17);
      WAVE[0] = beat;
      WAVE[1] = seed;
      drift();
      const wave = WAVE[2] * much;
      WAVE[0] = beat * 0.83;
      WAVE[1] = seed + 4.4;
      drift();
      const wave2 = WAVE[2] * much;
      const y = (outer > 0 ? k.rise : k.sink) * outer * t.rise + k.wander * wave + this.over[g] * k.ground * t.wander * PARTS_TUNE.ground;
      const roll = -turn * k.roll * (outer > 0 ? 1.15 : 0.9) * t.roll + k.wanderRoll * wave2;
      f[o + FVY] += (w * w * (y - f[o + FY]) - 2 * k.damp * w * f[o + FVY]) * e;
      f[o + FVROLL] += (w * w * (roll - f[o + FROLL]) - 2 * k.damp * w * f[o + FVROLL]) * e;
      f[o + FY] = clamp(f[o + FY] + f[o + FVY] * e, -mostY, mostY);
      f[o + FROLL] = clamp(f[o + FROLL] + f[o + FVROLL] * e, -k.mostRoll, k.mostRoll);
      f[o + FX] += (-side * k.close * hard * t.close - f[o + FX]) * ease;
      f[o + FYAW] += (turn * k.toe * t.roll - f[o + FYAW]) * ease;
      // The nose follows the way it rises.
      f[o + FPITCH] += (clamp(f[o + FVY] * 0.045, -0.12, 0.12) + k.wanderNose * wave2 - f[o + FPITCH]) * ease;
    }
  }

  /** The springs and the flight put together, the cockpit kept over its engines in a bank and the two engines out of each other. */
  private join(): void {
    const n = this.now, p = this.p, f = this.f;
    for (let k = 0; k < 3; k++) {
      const a = k * DRAWN, o = k * SPRINGS, g = k * FLIGHTS, flies = k !== CAB;
      n[a] = p[o + OX] + (flies ? f[g + FX] : 0);
      n[a + 1] = p[o + OY] + (flies ? f[g + FY] : 0);
      n[a + 2] = p[o + OZ];
      n[a + 3] = p[o + PITCH] + (flies ? f[g + FPITCH] : 0);
      n[a + 4] = p[o + PITCH + 1] + (flies ? f[g + FYAW] : 0);
      n[a + 5] = p[o + PITCH + 2] + (flies ? f[g + FROLL] : 0);
    }
    const b = this.base, high = b[CAB * BASED + 1] - (b[LEFT * BASED + 1] + b[RIGHT * BASED + 1]) / 2, upright = PARTS_TUNE.level * this.in.bank;
    n[CAB * DRAWN] += high * Math.sin(upright);
    n[CAB * DRAWN + 1] += high * (Math.cos(upright) - 1);
    const l = this.shape.parts[LEFT], r = this.shape.parts[RIGHT];
    const open = l.x - l.wide - (r.x + r.wide), left = open + n[LEFT * DRAWN] - n[RIGHT * DRAWN], least = Math.min(open, APART);
    if (left < least) {
      n[LEFT * DRAWN] += (least - left) / 2;
      n[RIGHT * DRAWN] -= (least - left) / 2;
    }
  }

  /** The lowest places of each piece as it now stands, and where on the ground each of them is. */
  private look(): void {
    const i = this.in, n = this.now, out = this.spots;
    const sh = Math.sin(i.heading), ch = Math.cos(i.heading), sr = Math.sin(i.roll), cr = Math.cos(i.roll), sp = Math.sin(i.pitch), cp = Math.cos(i.pitch);
    for (let k = 0; k < 3; k++) {
      const h = this.shape.parts[k];
      if (!h) continue;
      const a = k * DRAWN, b = k * BASED, under = h.under;
      // Where its middle is in the pod's frame, and how it is turned there: its clip's own turn and the springs'.
      const cx = this.base[b] + n[a], cy = this.base[b + 1] + n[a + 1], cz = this.base[b + 2] + n[a + 2];
      const pitch = this.base[b + 3] + n[a + 3], yaw = n[a + 4], roll = this.base[b + 4] + n[a + 5];
      const sb = Math.sin(roll), cb = Math.cos(roll), sa = Math.sin(pitch), ca = Math.cos(pitch);
      // Which way round it is to the ground (every five degrees of it known), and the place of it that is lowest then.
      const way = clamp(Math.round(((roll + i.roll - Math.atan(i.slopeX)) * 180) / Math.PI / 5) + 18, 0, UNDER_WAYS - 1);
      for (let j = 0; j < UNDER_SPOTS; j++) {
        const q = (j * UNDER_WAYS + way) * 3;
        const ux = under ? under[q] : 0, uy = under ? under[q + 1] : 0, uz = under ? under[q + 2] : j < UNDER_ROWS ? ((2 * j) / (UNDER_ROWS - 1) - 1) * h.reach : j === UNDER_ROWS ? -h.reach : h.reach;
        const x1 = ux * cb - uy * sb, y1 = ux * sb + uy * cb, z1 = uz * ca - y1 * sa;
        const px = cx + x1 + z1 * yaw, py = cy + y1 * ca + uz * sa, pz = cz + z1 - x1 * yaw;
        // In the world: how high, and how far to the side and ahead of the pod's middle.
        const up = px * sr + py * cr, high = i.y + up * cp + pz * sp - (under ? 0 : h.high);
        const side = px * cr - py * sr, ahead = pz * cp - up * sp, o = (k * UNDER_SPOTS + j) * SPOT;
        out[o] = i.x + ch * side + sh * ahead;
        out[o + 1] = i.z - sh * side + ch * ahead;
        out[o + 3] = high;
        out[o + 4] = i.plane + ahead * i.slopeZ + side * i.slopeX;
      }
    }
  }

  /**
   * The ground known at every spot: how much further the pair must be raised to clear it, the cockpit with its share of that, and what
   * the springs will follow of it in the next steps.
   */
  settle(): void {
    const i = this.in, n = this.now, need = this.need, dt = this.dt, out = this.spots;
    const sr = Math.sin(i.roll), cr = Math.cos(i.roll), sp = Math.sin(i.pitch), cp = Math.cos(i.pitch);
    const near = clamp(1 - i.aloft, 0, 1);
    for (let k = 0; k < 3; k++) {
      const h = this.shape.parts[k];
      need[k] = -1e9;
      if (!h) continue;
      let sum = 0, first = 0, last = 0;
      for (let j = 0; j < UNDER_SPOTS; j++) {
        const o = (k * UNDER_SPOTS + j) * SPOT;
        const over = out[o + 2] - out[o + 4];
        if (out[o + 2] - out[o + 3] > need[k]) need[k] = out[o + 2] - out[o + 3];
        // (Its tips only keep it off the ground.)
        if (j >= UNDER_ROWS) continue;
        sum += over;
        if (j === 0) first = over;
        last = over;
      }
      this.over[k] = clamp(sum / UNDER_ROWS, -0.45, 0.6) * 0.8 * near;
      this.tip[k] = clamp((last - first) / (2 * h.reach), -0.22, 0.22) * 0.7 * near;
    }
    // The pair, by the lower of the two: eased, and never so late that it is in the ground.
    const fast = 1 - Math.exp(-dt / LIFT.up), slow = 1 - Math.exp(-dt / LIFT.down);
    const up = this.raised, pair = need[LEFT] > need[RIGHT] ? need[LEFT] : need[RIGHT], clear = Math.max(0, LIFT.clear + pair);
    up[0] = Math.max(up[0] + (clear - up[0]) * (clear > up[0] ? fast : slow), pair + LIFT.least, 0);
    // The cockpit after them. Raised with the whole pod already where its box was lifted, it gives back what would be more than its share.
    const all = i.box + up[0], share = up[0] - LIFT.slack * (1 - Math.exp((-(1 - LIFT.cabin) * all) / LIFT.slack));
    const own = Math.max(0, LIFT.clear + need[CAB] - share);
    up[1] = Math.max(up[1] + (own - up[1]) * (own > up[1] ? fast : slow), need[CAB] - share + LIFT.least, 0);
    for (let k = 0; k < 3; k++) {
      const a = k * DRAWN, h = k === CAB ? share + up[1] : up[0];
      n[a] += h * sr * cp;
      n[a + 1] += h * cr * cp;
      n[a + 2] += h * sp;
      this.gap[k] = h - need[k];
    }
  }

  /**
   * A step of a pod seen from far off: no springs and no ground asked for, its engines eased to where the turn and its own drift have
   * them, and everything else of it let go. Nearer again, the whole goes on from there.
   */
  stepFar(dt: number): void {
    const t = FLIGHT_TUNE, k = FLY, i = this.in, f = this.f, p = this.p;
    this.asleep = false;
    this.awake += ((i.ridden ? 1 : 0) - this.awake) * Math.min(1, dt / REST.ease);
    this.clock += dt;
    const fade = Math.exp(-dt / 0.25), ease = 1 - Math.exp(-dt / 0.16), turn = clamp(i.turn, -1.1, 1.1);
    for (let q = 0; q < p.length; q++) p[q] *= fade;
    this.raised[0] *= fade;
    this.raised[1] *= fade;
    const lively = (0.3 + 0.7 * clamp(i.fast, 0, 1)) * t.wander * this.awake;
    for (let g = 0; g < 2; g++) {
      const o = g * FLIGHTS, side = g === LEFT ? 1 : -1, outer = -side * turn;
      WAVE[0] = this.clock * (g === LEFT ? 1 : 1.17);
      WAVE[1] = this.seed + g * 2.17;
      drift();
      const wave = WAVE[2] * lively;
      f[o + FY] += ((outer > 0 ? k.rise : k.sink) * outer * t.rise + k.wander * wave - f[o + FY]) * ease;
      f[o + FX] += (-side * k.close * Math.abs(turn) * t.close - f[o + FX]) * ease;
      f[o + FPITCH] *= fade;
      f[o + FYAW] *= fade;
      f[o + FROLL] *= fade;
      f[o + FVY] = 0;
      f[o + FVROLL] = 0;
    }
    this.join();
    // The cockpit swings out as the turn would have it.
    this.now[CAB * DRAWN] -= 1.2 * turn;
  }
}

/** Where an engine drifts to by itself, about -1 to 1: asked for a time and a seed, and answered, in `WAVE`. No two alike, and it never comes round again. */
const WAVE = new Float64Array(3);
function drift(): void {
  const time = WAVE[0], seed = WAVE[1], slow = 0.72 + 0.28 * Math.sin(time * 0.53 + seed * 2.9);
  WAVE[2] = slow * (0.64 * Math.sin(time * 5.7 + seed) + 0.36 * Math.sin(time * 9.7 + seed * 2.3 + 1.1));
}

/** What `boxLift` is asked and answers: how the pod is rolled (rad) and how high it rides, and how far its box is raised for it (m). */
export interface BoxLift {
  roll: number;
  ride: number;
  out: number;
}
/**
 * How far a pod banked by `roll` is raised so that the corner of its box clears the ground, by the rule the race drive raises its body by
 * (`gripLift`): for the pieces, which step between the poses the body is put at, and for whoever has only the picture of a pod.
 */
export function boxLift(bounds: { readonly min: readonly number[]; readonly max: readonly number[] }, q: BoxLift): void {
  const s = Math.sin(q.roll), c = Math.cos(q.roll), y = bounds.min[1];
  const a = bounds.min[0] * s + y * c, b = bounds.max[0] * s + y * c;
  q.out = Math.max(0, y - (a < b ? a : b) - Math.max(0, q.ride - 0.3));
}

/** The pieces drawn between their last two places, into `out` (`DRAWN` numbers a piece): by the share of the way the hull itself is drawn at. */
export function drawnPieces(s: PodPieces, out: Float64Array): void {
  const a = s.was, b = s.now, k = s.share;
  for (let i = 0; i < out.length; i++) out[i] = a[i] + (b[i] - a[i]) * k;
}
