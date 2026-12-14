// Movement wave 0, part 0f: a creature's drawn body pitched to the ground it stands on, beyond the near tier.
//
// A creature stood upright on a hillside floats two of its feet: the body is drawn level whatever the ground does, and the
// game has no feet placed for anything but people (the owner's Q12: "four-legged ones most, do not lean up walking uphill,
// so two legs float; a tilt by some amount ... without forcing the feet to the ground"). By his word of 13 December the
// tilt is for bodies with more than two legs and only at a distance: within the near tier (`LOD_TUNE.near`, 35 m) the
// bodies wait for creature IK, which is step 8's. "More than two legs" has no reader in the data (a skeleton's family is
// all the catalogue says), so the stand-in is the brief's question 8: any body not on the humanoid skeleton (`all_b`) and
// not a flyer, and none while it swims or stands indoors (`tiltsBody`; the owner names any that look wrong).
//
// What it does: the ground is read ahead of and behind the body's middle, at half its bind box's length each way (the
// box's own ends, so a long body and a short one alike see the line under their whole length), and the drawn body is
// pitched about its feet toward that line, by a share of the slope and never past a most, eased by exact decay (so the
// tilt reaches the same place at the same moment at every frame rate and on every tier's cadence) and faded in over a
// band past the near tier, so a body walking out of the near tier never tips in a frame. Two height reads a body, taken
// only when the mixer runs at the mid and far tiers (every second and fourth frame) and only once the body has moved or
// turned since its last two; the far ground is read where the world already holds it (`groundUnder`, commit 4b) and an
// unknown ground keeps the slope it had. The physics body stays upright and locked (`lockRotations` in `Mobile`), nothing
// is sent on the wire (every browser reads its own ground), and the turn goes on the drawn body's inner node, never on the
// root, whose turn the heading rewrites every frame.
//
// It ships at nought (the share and the most both 0: today's look, FOUNDATION's offer and the brief's question 9), so
// nothing reads the ground and nothing is written until the owner turns it up.
//
// Rule for this file (it is run by node with type stripping): relative type imports as `import type`, a value import with
// its `.ts`, no enum, no namespace, no constructor parameter properties.
import { groundUnder, type ProbeTerrain, type ProbeWorld } from './groundProbe.ts';

/**
 * The tilt as the owner sets it (all four are feel: his to move with the sliders, `__debug.slopeTilt`). Its setter writes
 * the register below, and every frame's reader reads the register (`TILT_REG`), never this table.
 */
export const SLOPE_TILT = {
  /**
   * The share of the ground's slope along the body the drawn body takes, 0 to 1. Ships at 0, today's look (nothing tilts).
   * The proposal is 0.7: the line from the hind feet to the fore feet is what the body sees, and legs take up some of it
   * (the hover's cushion takes 0.85, `SLOPE_FOLLOW` in `vehicle.ts`, with no legs to take any).
   */
  share: 0,
  /**
   * The most the drawn body is pitched either way, degrees. Ships at 0 (nothing tilts). The proposal is 35, the game's own
   * caps already: the feet's `ik.pitchMost` (35 degrees) and the hover's own clamp (a slope of 0.7, 35 degrees).
   */
  most: 0,
  /**
   * Seconds the tilt takes to settle by about two thirds of the way (exact decay, `1 - e^(-dt/ease)`), 0 a snap. Ships at
   * 0.25 s, how fast the player's hips settle onto their ground (`ik.hipEase`).
   */
  ease: 0.25,
  /**
   * Metres past the near tier over which the tilt is faded in, 0 none (it starts whole at the line). Ships at 5 m: at a
   * walk of about 2 m/s a body crosses it in two or three seconds, slower than the ease, so nothing pops at the line.
   */
  band: 5,
};

/** The dials' ranges on the debug menu's sliders. */
export const SLOPE_TILT_RANGE = {
  share: { min: 0, max: 1 },
  most: { min: 0, max: 60 },
  ease: { min: 0, max: 1.5 },
  band: { min: 0, max: 20 },
} as const;

/**
 * The register, written only by the setter: [0] the share, [1] the most in radians, [2] the ease in seconds, [3] the band in
 * metres. A kept array of doubles: a fraction read out of a record where a frame reads it can be boxed there, and an element
 * of a `Float64Array` is a plain double wherever it is read (as the step-up's `STEP_UP_REG`).
 */
export const TILT_REG = new Float64Array(4);

function writeRegister(): void {
  TILT_REG[0] = SLOPE_TILT.share;
  TILT_REG[1] = (SLOPE_TILT.most * Math.PI) / 180;
  TILT_REG[2] = SLOPE_TILT.ease;
  TILT_REG[3] = SLOPE_TILT.band;
}
writeRegister();

/**
 * Set the tilt: `{ share: 0.7, most: 35 }`, or any of `share`, `most`, `ease`, `band`. Words for anything refused (a number
 * outside its range or not finite, a key it does not have); what is refused is left as it was. A body takes the new
 * numbers at its next mixer run; nothing else is to set.
 */
export function tuneSlopeTilt(patch: unknown): string[] {
  const words: string[] = [];
  if (patch === null || typeof patch !== 'object') return ['slopeTilt: the tune is a record, as { share: 0.7, most: 35, ease: 0.25, band: 5 }'];
  for (const [key, v] of Object.entries(patch as Record<string, unknown>)) {
    if (key !== 'share' && key !== 'most' && key !== 'ease' && key !== 'band') {
      words.push(`slopeTilt: there is no '${key}' (its numbers are share, of the slope taken; most, degrees; ease, seconds; band, metres past the near tier)`);
      continue;
    }
    const r = SLOPE_TILT_RANGE[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < r.min || v > r.max) {
      words.push(`slopeTilt: ${key} is from ${r.min} to ${r.max}; ${String(v)} refused`);
      continue;
    }
    SLOPE_TILT[key] = v;
  }
  writeRegister();
  return words;
}

/** The tilt as shipped: nothing tilts (share and most 0), the ease 0.25 s and the band 5 m. */
export function resetSlopeTilt(): void {
  SLOPE_TILT.share = 0;
  SLOPE_TILT.most = 0;
  SLOPE_TILT.ease = 0.25;
  SLOPE_TILT.band = 5;
  writeRegister();
}

/**
 * Whether a body may tilt at all: the stand-in for "more than two legs" (the brief's question 8), a body on any skeleton
 * but the humanoid one (`all_b`) that does not fly. Whether it is swimming or indoors is asked every run (`step`'s
 * `upright`).
 */
export function tiltsBody(hierarchy: string, flyer: boolean): boolean {
  return hierarchy !== 'all_b' && !flyer;
}

// Where each number lives in `SlopeTilt.st`: first what the caller writes before each step (nothing crosses a call), then
// the tilt's own state.
/** The seconds since the last step (a mixer run's own, `Mobile.animAcc`). */
export const T_DT = 0;
/** The body's feet, x, y and z. */
export const T_X = 1;
export const T_Y = 2;
export const T_Z = 3;
/** Its heading (forward is (sin, cos)). */
export const T_HEADING = 4;
/** The camera's distance to it, as its tier was judged. */
export const T_DIST = 5;
/** Where the fade begins: the near tier's edge (`LOD_TUNE.near`). */
export const T_NEAR = 6;
/** The drawn pitch now, radians, nose up above nought. */
export const T_PITCH = 7;
/** The ground's slope along the body at its last two reads, radians, ahead up above nought. */
export const T_SLOPE = 8;
/** Where the last two reads were taken: the feet and the heading (NaN until the first). */
const T_RX = 9;
const T_RY = 10;
const T_RZ = 11;
const T_RH = 12;
/** The bind box's length along the body and its middle's place along it, metres at the body's size. */
const T_LEN = 13;
const T_MID = 14;
/** How far the feet go before the ground is read again (`READ_SHARE` of its length), metres. */
const T_GATE = 15;
const T_SIZE = 16;

/**
 * Read again only once the feet have gone this share of the body's length (along the ground or up, and never under
 * `READ_LEAST`) since the last two reads: a herd grazing in place reads nothing, and a walker's line from its hind end to
 * its fore end moves by at most an eighth of itself between two reads, which the ease smooths over. Not a look of the
 * owner's: the cost of a read (a ground read makes its answer, `slopeTiltAlloc.test.ts`) against how finely the line is
 * followed.
 */
const READ_SHARE = 1 / 8;
const READ_LEAST = 0.05;
/**
 * ...or the heading has turned by this, radians: the two read points then move by an eighth of the length too. Compared as
 * the heading is kept, unwrapped, so a heading carried across a whole turn reads once more and no more.
 */
const READ_TURN = 0.25;
/** A pitch within this of what it wants (upright included) is put exactly there, radians (about 0.006 degrees). */
const SNAP = 1e-4;

/** The fields three's Euler and Quaternion keep, written directly so neither form's setter runs the other back. */
interface EulerFields {
  _x: number;
  _y: number;
  _z: number;
  _order: string;
}
interface QuatFields {
  _x: number;
  _y: number;
  _z: number;
  _w: number;
}
/** What the tilt is written on: a node of three's (its `rotation` an Euler, its `quaternion` a Quaternion). */
export interface TiltNode {
  rotation: object;
  quaternion: object;
}

/**
 * One body's tilt. The caller writes the inputs into `st` (the `T_*` places before `T_PITCH`), calls `step`, and when it
 * answers true writes the pitch onto the drawn node (`writeInto`) and marks the body posed. Nothing is made a step.
 */
export class SlopeTilt {
  /** The inputs and the state, as doubles (see the `T_*` places). */
  readonly st = new Float64Array(T_SIZE);
  /** How many pairs of reads it has taken (the console's count). */
  reads = 0;

  /** For a body whose bind box is `length` long along it, its middle `mid` along it from the feet (both at its size). */
  constructor(length: number, mid: number) {
    const s = this.st;
    s[T_LEN] = length > 0.2 ? length : 0.2;
    s[T_MID] = mid;
    s[T_GATE] = Math.max(READ_LEAST, s[T_LEN] * READ_SHARE);
    s[T_RX] = Number.NaN;
    s[T_RY] = Number.NaN;
    s[T_RZ] = Number.NaN;
    s[T_RH] = Number.NaN;
  }

  /** The drawn pitch now, radians, nose up above nought. */
  get pitch(): number {
    return this.st[T_PITCH];
  }

  /**
   * One step of the tilt, at a mixer run. `reads`: whether this tier reads the ground (the mid and far tiers); any other
   * tier keeps the slope it last read and still fades by its distance. `upright`: swimming, indoors or held in the air,
   * where it eases back to level. Answers whether the pitch changed, so the node must be written: false at nought and
   * staying there, which is every body while the share or the most is 0, so a shipped game writes nothing.
   */
  step(reads: boolean, upright: boolean, terrain: ProbeTerrain, world: ProbeWorld): boolean {
    const s = this.st;
    const r = TILT_REG;
    const pitch = s[T_PITCH];
    let want = 0;
    if (!upright && r[0] > 0 && r[1] > 0) {
      const past = s[T_DIST] - s[T_NEAR];
      if (past > 0) {
        if (reads) this.read(terrain, world);
        // The share of the slope, never past the most either way; `Math.min`/`Math.max` and never a conditional write of a
        // register's number into a local (the crowd's lesson: such a write boxed it on every call).
        const tilt = Math.max(-r[1], Math.min(r[1], r[0] * s[T_SLOPE]));
        const band = r[3];
        want = band > 0 ? tilt * Math.min(1, past / band) : tilt;
      }
    }
    if (pitch === 0 && want === 0) return false;
    const ease = r[2];
    const k = ease > 0 ? -Math.expm1(-s[T_DT] / ease) : 1;
    let next = pitch + (want - pitch) * k;
    // Within a hair of what it wants (upright included), put exactly there: an exact decay only nears its end.
    if (Math.abs(want - next) < SNAP) next = want;
    // Settled to the last bit: the node already holds it, so nothing is written (a body standing on its hill).
    if (next === pitch) return false;
    s[T_PITCH] = next;
    return true;
  }

  /**
   * The ground ahead of and behind the body's middle, half its box's length each way, read again only once the body has
   * moved or turned since the last two reads (`READ_SHARE`, `READ_TURN`). An unknown ground (far out, where the world
   * holds none) keeps the slope it had.
   */
  private read(terrain: ProbeTerrain, world: ProbeWorld): void {
    const s = this.st;
    const x = s[T_X];
    const y = s[T_Y];
    const z = s[T_Z];
    const h = s[T_HEADING];
    const gate = s[T_GATE];
    // NaN before the first reads, so every comparison is false and the first reads are taken.
    if (Math.abs(x - s[T_RX]) + Math.abs(z - s[T_RZ]) < gate && Math.abs(y - s[T_RY]) < gate && Math.abs(h - s[T_RH]) < READ_TURN) return;
    const sh = Math.sin(h);
    const ch = Math.cos(h);
    const len = s[T_LEN];
    const fore = s[T_MID] + 0.5 * len;
    const hind = s[T_MID] - 0.5 * len;
    const ahead = groundUnder(x + sh * fore, z + ch * fore, terrain, world);
    const behind = groundUnder(x + sh * hind, z + ch * hind, terrain, world);
    this.reads++;
    s[T_RX] = x;
    s[T_RY] = y;
    s[T_RZ] = z;
    s[T_RH] = h;
    if (ahead === null || behind === null) return;
    s[T_SLOPE] = Math.atan2(ahead - behind, len);
  }

  /**
   * The pitch written on the drawn node, over whatever turn about up (and roll) it already carries: its Euler's and its
   * quaternion's fields set directly, three's own `setFromEuler` for the order 'XYZ' written out, so no setter runs and no
   * number crosses a call. A node in any other order is left alone. Nose up is a turn about its own x the other way.
   */
  writeInto(node: TiltNode): void {
    const e = node.rotation as EulerFields;
    if (e._order !== 'XYZ') return;
    const q = node.quaternion as QuatFields;
    // `0 - p` and not `-p`: upright again is +0, the very turn a node never tilted carries.
    const px = 0 - this.st[T_PITCH];
    e._x = px;
    const c1 = Math.cos(px * 0.5);
    const s1 = Math.sin(px * 0.5);
    const c2 = Math.cos(e._y * 0.5);
    const s2 = Math.sin(e._y * 0.5);
    const c3 = Math.cos(e._z * 0.5);
    const s3 = Math.sin(e._z * 0.5);
    q._x = s1 * c2 * c3 + c1 * s2 * s3;
    q._y = c1 * s2 * c3 - s1 * c2 * s3;
    q._z = c1 * c2 * s3 + s1 * s2 * c3;
    q._w = c1 * c2 * c3 - s1 * s2 * s3;
  }

  /**
   * Its heading (`T_HEADING`) read off a turn whose nose is +Z (another player's mount picture, turned by its glide): the
   * nose turned by the quaternion, its bearing on the level, written in place so no number crosses a call.
   */
  headingFrom(q: { x: number; y: number; z: number; w: number }): void {
    const x = q.x;
    const y = q.y;
    const z = q.z;
    const w = q.w;
    this.st[T_HEADING] = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
  }
}
