// What gives off heat for the heat haze: the planet's lava tables, and whatever pushes plumes (engines,
// a held flame thrower). three is imported for its types only and no class uses parameter properties,
// so a plain node test reads this file as the game does.
import type * as THREE from 'three';

/** One lava table for the heat haze: its triangulated polygon (owned by World) at its height, bounds and outline in game coordinates. */
export interface LavaHeatTable {
  readonly name: string;
  readonly geometry: THREE.BufferGeometry;
  readonly height: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** The outline as x, z pairs, for the exact distance. */
  readonly points: Float32Array;
}

/** A plume as it is told of, in game coordinates. Whoever has many writes each into the sink's one record, so a frame's plumes make no numbers. */
export class HeatPlume {
  // (Every field born a fraction, so writing one later makes nothing.)
  /** Where it leaves from, and which way (any length but nought). */
  x = 0.5;
  y = 0.5;
  z = 0.5;
  dx = 0.5;
  dy = 0.5;
  dz = 0.5;
  /** Metres long, and its radius where it leaves and at its end. */
  length = 0.5;
  r0 = 0.5;
  r1 = 0.5;
  /** A flat one's long way (a unit, square to the way it leaves) and how far it reaches to each side before its radius begins; `wide` nought: a round one, whose long way is not read. */
  sx = 0.5;
  sy = 0.5;
  sz = 0.5;
  wide = 0.5;
  heat = 0.5;
  /** Where its noise has streamed to, advanced by the source (any number, taken modulo 1). */
  phase = 0.5;
}

/** Where a plume is told about. `put` and `push` answer false once the frame's plumes are full. */
export interface HeatPlumeSink {
  /** The plume `put` takes: every field written before each call. */
  readonly next: HeatPlume;
  put(): boolean;
  /** A round plume in one call, for what has one now and then. */
  push(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, length: number, r0: number, r1: number, intensity: number, phase: number): boolean;
}

/** Called once a frame from inside PostFX.end, after the scene has drawn (world matrices are this frame's), while the heat haze is on. */
export type HeatPlumeProvider = (sink: HeatPlumeSink) => void;

interface ProviderEntry {
  fn: HeatPlumeProvider;
  dead: boolean;
  /** Warned once already about a throw. */
  warned?: boolean;
}

/** What gives off heat: the planet's lava tables and whoever pushes plumes. Lives as long as the App; the effects read it. */
export class HeatSources {
  lava: readonly LavaHeatTable[] = [];
  /** Bumped by setLava, so the heat product rebuilds its meshes. */
  lavaVersion = 0;
  private readonly entries: ProviderEntry[] = [];

  setLava(tables: readonly LavaHeatTable[]): void {
    this.lava = tables;
    this.lavaVersion++;
  }

  /** Returns the remover. Removing marks the provider dead; it is dropped after the loop that is running, so no other provider is skipped. */
  addProvider(p: HeatPlumeProvider): () => void {
    const entry: ProviderEntry = { fn: p, dead: false };
    this.entries.push(entry);
    return () => {
      entry.dead = true;
    };
  }

  /** Every live provider once, in order (one added during the loop runs this frame too); then the dead are compacted out. */
  runProviders(sink: HeatPlumeSink): void {
    const list = this.entries;
    let dead = false;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.dead) {
        try {
          e.fn(sink);
        } catch (err) {
          // One provider that throws loses its own plumes this frame, not every provider after it.
          if (!e.warned) console.warn('heat haze: a plume provider failed', err);
          e.warned = true;
        }
      }
      if (e.dead) dead = true;
    }
    if (!dead) return;
    let w = 0;
    for (let i = 0; i < list.length; i++) if (!list[i].dead) list[w++] = list[i];
    list.length = w;
  }

  get providerCount(): number {
    let n = 0;
    for (const e of this.entries) if (!e.dead) n++;
    return n;
  }
}

/** Radii below this are raised to it: a zero radius would make the plume shader's smoothstep undefined. */
export const PLUME_MIN_RADIUS = 0.02;
/** Radii above this are held to it, so a runaway number stays a number: the widest engine there is, a Star Destroyer's at its real size, is 88 m, and its hot air spreads to about twice that. */
const PLUME_MAX_RADIUS = 200;
/**
 * A plume's heat at its hottest is held to this, so a runaway number cannot fill the screen. The bend stops at a heat of 2
 * (`HEAT_NUMBERS.most`); more than that at the root is worth having, since the air cools on its way and it is the far half,
 * past the end of the light, that is seen.
 */
const PLUME_MAX_INTENSITY = 8;

/** Noise cycles per metre for a plume of end radius r1: small plumes get finer noise, so they do not shift as a block. 0.25 × clamp(0.6 / max(r1, 0.05), 1, 6). */
export function plumeNoiseFrequency(r1: number): number {
  const r = Math.max(Number.isFinite(r1) ? r1 : 0.05, 0.05);
  return 0.25 * Math.min(6, Math.max(1, 0.6 / r));
}

/** Squared distance from a point to a closed polygon given as x, z pairs: 0 inside (even-odd), else to the nearest edge. */
export function polygonDistance2(px: number, pz: number, points: ArrayLike<number>): number {
  const n = points.length >> 1;
  if (n === 0) return Infinity;
  let inside = false;
  let best = Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = points[i * 2];
    const az = points[i * 2 + 1];
    const bx = points[j * 2];
    const bz = points[j * 2 + 1];
    if (az > pz !== bz > pz && px < ((bx - ax) * (pz - az)) / (bz - az) + ax) inside = !inside;
    const ex = bx - ax;
    const ez = bz - az;
    const len2 = ex * ex + ez * ez;
    const t = len2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * ex + (pz - az) * ez) / len2)) : 0;
    const dx = ax + ex * t - px;
    const dz = az + ez * t - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 < best) best = d2;
  }
  return inside ? 0 : best;
}

/** Numbers a plume, four fours: from the eye to where it leaves, and its length; its way (a unit) and its heat; its two radii, the noise's turns a metre and where it has streamed to (0 to 1); a flat one's long way (a unit) and how far it reaches to each side. */
export const PLUME_FLOATS = 16;

/**
 * The frame's plumes as the card takes them. Drops plumes that are degenerate, too far, too small on screen, or outside `cull`;
 * lets one fade out toward the far end of `range`, and keeps only a trace of one the eye stands in, where the whole view would swim.
 */
export class PlumeBuffer implements HeatPlumeSink {
  readonly max: number;
  readonly data: Float32Array;
  readonly next = new HeatPlume();
  count = 0;
  /** Every plume told of this frame, kept or not. */
  pushed = 0;
  /** Those dropped for being under `minPixels` on screen. */
  tooSmall = 0;
  /** Metres from the camera past which a plume is not drawn; it fades from 0.6 of it. */
  range = 200;
  /** Heat-target texels per radian at the view centre ((heatHeight / 2) / tan(fov / 2)); 0 disables the size cull. */
  focalPixels = 0;
  /** 2 heat texels of radius (4 screen pixels). */
  minPixels = 2;
  /** Whether the plume's bounding ball can be seen; the ball is written before it is asked. */
  cull: ((ball: PlumeBall) => boolean) | null = null;
  private readonly ball: PlumeBall = { x: 0.5, y: 0.5, z: 0.5, r: 0.5 };
  /** The camera's place. */
  private readonly eye = { x: 0.5, y: 0.5, z: 0.5 };

  constructor(max: number) {
    this.max = Math.max(0, Math.floor(max));
    this.data = new Float32Array(this.max * PLUME_FLOATS);
  }

  /** A new frame, seen from `eye`. */
  reset(eye: { readonly x: number; readonly y: number; readonly z: number }): void {
    this.count = 0;
    this.pushed = 0;
    this.tooSmall = 0;
    this.eye.x = eye.x;
    this.eye.y = eye.y;
    this.eye.z = eye.z;
  }

  push(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, length: number, r0: number, r1: number, intensity: number, phase: number): boolean {
    const p = this.next;
    p.x = ox;
    p.y = oy;
    p.z = oz;
    p.dx = dx;
    p.dy = dy;
    p.dz = dz;
    p.length = length;
    p.r0 = r0;
    p.r1 = r1;
    p.wide = 0;
    p.heat = intensity;
    p.phase = phase;
    return this.put();
  }

  put(): boolean {
    const p = this.next;
    this.pushed++;
    if (this.count >= this.max) return false;
    // The negated tests catch what is not a number as well as the out-of-range, and the sum less itself is nought only for finite ones.
    if (!(p.length >= 0.05) || !(p.heat >= 0.01) || !(p.r0 >= 0) || !(p.r1 >= 0) || !(p.wide >= 0)) return true;
    const all = p.x + p.y + p.z + p.dx + p.dy + p.dz + p.length + p.wide + p.phase;
    if (!(all - all === 0)) return true;
    const dl = Math.sqrt(p.dx * p.dx + p.dy * p.dy + p.dz * p.dz);
    if (!(dl >= 1e-6)) return true;
    const dx = p.dx / dl;
    const dy = p.dy / dl;
    const dz = p.dz / dl;
    const r0 = Math.min(PLUME_MAX_RADIUS, Math.max(p.r0, PLUME_MIN_RADIUS));
    const r1 = Math.min(PLUME_MAX_RADIUS, Math.max(p.r1, PLUME_MIN_RADIUS));
    // Everything from here on is told from the eye.
    const ox = p.x - this.eye.x;
    const oy = p.y - this.eye.y;
    const oz = p.z - this.eye.z;
    const half = p.length / 2;
    const thick = Math.max(r0, r1);
    const mx = ox + dx * half;
    const my = oy + dy * half;
    const mz = oz + dz * half;
    const radius = half + thick + p.wide;
    const dist = Math.sqrt(mx * mx + my * my + mz * mz);
    if (dist > this.range + radius) return true;
    if (this.focalPixels > 0 && (thick * this.focalPixels) / Math.max(dist - half, 0.5) < this.minPixels) {
      this.tooSmall++;
      return true;
    }
    if (this.cull) {
      const b = this.ball;
      b.x = mx + this.eye.x;
      b.y = my + this.eye.y;
      b.z = mz + this.eye.z;
      b.r = radius;
      if (!this.cull(b)) return true;
    }
    // A round one's long way is any that is square to the way it leaves.
    let sx = p.sx;
    let sy = p.sy;
    let sz = p.sz;
    if (!(p.wide > 0)) {
      const level = Math.abs(dy) < 0.99;
      sx = level ? dz : 0;
      sy = level ? 0 : -dz;
      sz = level ? -dx : dy;
      const l = Math.sqrt(sx * sx + sy * sy + sz * sz);
      sx /= l;
      sy /= l;
      sz /= l;
    }
    // How far outside the plume the eye is, in its end's radii.
    const along = Math.min(p.length, Math.max(0, -(ox * dx + oy * dy + oz * dz)));
    const ex = -ox - dx * along;
    const ey = -oy - dy * along;
    const ez = -oz - dz * along;
    const aside = ex * sx + ey * sy + ez * sz;
    const past = Math.max(Math.abs(aside) - p.wide, 0);
    const out = Math.sqrt(Math.max(ex * ex + ey * ey + ez * ez - aside * aside, 0) + past * past) / r1;
    let clear = Math.min(1, Math.max(0, (out - 0.8) / 0.7));
    clear = clear * clear * (3 - 2 * clear);
    let near = Math.min(1, Math.max(0, (this.range - dist) / (this.range * 0.4)));
    near = near * near * (3 - 2 * near);
    const heat = Math.min(p.heat, PLUME_MAX_INTENSITY) * near * (0.3 + 0.7 * clear);
    if (heat < 0.01) return true;
    const d = this.data;
    const o = this.count * PLUME_FLOATS;
    d[o] = ox;
    d[o + 1] = oy;
    d[o + 2] = oz;
    d[o + 3] = p.length;
    d[o + 4] = dx;
    d[o + 5] = dy;
    d[o + 6] = dz;
    d[o + 7] = heat;
    d[o + 8] = r0;
    d[o + 9] = r1;
    d[o + 10] = plumeNoiseFrequency(r1);
    d[o + 11] = p.phase - Math.floor(p.phase);
    d[o + 12] = sx;
    d[o + 13] = sy;
    d[o + 14] = sz;
    d[o + 15] = p.wide;
    this.count++;
    return true;
  }
}

/** A ball round a plume, in game coordinates. */
export interface PlumeBall {
  x: number;
  y: number;
  z: number;
  r: number;
}
