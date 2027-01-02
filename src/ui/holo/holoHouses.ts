// What stands on the map's land: the houses round you by their own shapes, small, made of light.
//
// The land (`holoLand.ts`) is a square of heights, and a house stamped into one is a block with the ground's own lines of equal
// height run over it: it read as a hill. So whatever has a model standing in the world is taken from that model instead, by the
// simplest of its levels that still looks like it: its points turned into the world once, a few thousand a frame, into one long
// list for the projector to draw in one call. What is built and has no model loaded yet is stamped; what is not built, or is all
// leaves, is not on the map at all.
//
// It is gathered each time a new square of land is read, and the two lists change places when one is whole, so no frame gathers it
// all and the map never shows half a town.
//
// Rule for this file (node runs it with type stripping): every value import with its `.ts`, and of three its types alone.
import type { BufferAttribute, BufferGeometry, InterleavedBufferAttribute, Matrix4 } from 'three';
import type { LoadedModel, Primitive } from '../../world/assetPack';

export const HOUSES_TUNE = {
  /** The least half side (m) and the least height of what is shown by its shape, and the share of the map's reach a half side has to be: smaller is a speck. */
  least: 1.5,
  tall: 1.6,
  share: 0.008,
  /**
   * The most points one house is shown by, where it has a level that simple, and the most in all: the biggest and nearest first. About five
   * hundred triangles each: a whole town is then some 33,000 (Theed) to 190,000 (Mos Eisley), with no picture on any, in one call.
   */
  each: 900,
  most: 140000,
  /** One with no level under this many points is stamped as a block rather than taken up. */
  tooMany: 16000,
  /** Points turned in a frame. */
  perFrame: 9000,
};

/** One whole list, as the projector draws it: x, height over its foot, z (from the list's corner) and the foot's own height; its normal; its triangles. */
export interface HouseSet {
  at: Float32Array;
  normal: Int8Array;
  index: Uint32Array;
  points: number;
  corners: number;
  houses: number;
  x0: number;
  z0: number;
  /** Counts up each time it is filled, and each time its arrays are made anew. */
  version: number;
  made: number;
}
const newSet = (): HouseSet => ({ at: new Float32Array(0), normal: new Int8Array(0), index: new Uint32Array(0), points: 0, corners: 0, houses: 0, x0: 0, z0: 0, version: 0, made: 0 });

interface Waiting {
  parts: readonly Primitive[];
  points: number;
  corners: number;
  worth: number;
  m: Float64Array;
}
/** The first `n` rows with the most worth first, where they stand (the page's own sort hands numbers about and keeps a copy). */
function dearest(rows: Waiting[], n: number): void {
  let gap = 1;
  while (gap < n / 3) gap = gap * 3 + 1;
  for (; gap > 0; gap = (gap - 1) / 3) {
    for (let i = gap; i < n; i++) {
      const w = rows[i];
      let j = i;
      while (j >= gap && rows[j - gap].worth < w.worth) {
        rows[j] = rows[j - gap];
        j -= gap;
      }
      rows[j] = w;
    }
  }
}

/**
 * What a thing standing in the world is to the map, by its object template: something built, something that is not (a creature that
 * stands as scenery, a parked machine, a sign, furniture, a tool, a decal: in the game's own list of templates each has a folder of its
 * own), or greenery by its name, which is asked of a thing only while its model is not there to say so.
 */
export const BUILT = 0;
export const NO_HOUSE = 1;
export const GREEN = 2;
const OTHER_THINGS = /^object\/(?:tangible|mobile|creature|weapon|ship)\/|\/(?:item|creature|vehicles?|sign|flora|organic|decal|particle|nobuild|furniture|camping|terminal|halloween|asteroid|debris)\//;
const LEAVES = /tree_?wall|orchard|fern|bush|_plant_|_plant\.|canopy|shrb|grass|weed|waterfall|_web_|camo_net/;
const kinds = new Map<string, number>();
export function kindOf(template: string): number {
  let k = kinds.get(template);
  if (k === undefined) {
    k = OTHER_THINGS.test(template) ? NO_HOUSE : LEAVES.test(template) ? GREEN : BUILT;
    kinds.set(template, k);
  }
  return k;
}

/** Whether a piece is a wall rather than glass, a leaf or a grating. */
function solid(p: Primitive): boolean {
  const m = p.material;
  const a = p.geometry.attributes;
  return p.cell <= 0 && !m.transparent && !(m.alphaTest > 0) && m.visible !== false && !!a.position && !!a.normal;
}
const pointsOf = (parts: readonly Primitive[]): number => {
  let n = 0;
  for (const p of parts) n += p.geometry.attributes.position.count;
  return n;
};
const cornersOf = (g: BufferGeometry): number => (g.index ? g.index.count : g.attributes.position.count);

/** The finest of a model's levels with few enough points, or the simplest it has; none where that is still far too many. */
export function shapeFor(model: Pick<LoadedModel, 'primitives' | 'levels'>, each = HOUSES_TUNE.each): readonly Primitive[] | null {
  const levels = model.levels;
  let best: readonly Primitive[] | null = null;
  for (let i = 0; i < (levels ? levels.length : 1); i++) {
    const parts = (levels ? levels[i].primitives : model.primitives).filter(solid);
    if (!parts.length) continue;
    best = parts;
    if (pointsOf(parts) <= each) break;
  }
  return best && pointsOf(best) <= HOUSES_TUNE.tooMany ? best : null;
}

/** A model's shape as it was worked out: with how many points a house it was, and how many points and corners it came to. */
interface Shape {
  each: number;
  /** Nothing of it is solid at any of its levels: an orchard, a wall of trees, a net. */
  bare: boolean;
  parts: readonly Primitive[] | null;
  points: number;
  corners: number;
}
/** Kept for each model, whose levels never change once it is loaded: a town is hundreds of houses of a few dozen kinds, asked for again with every square of land. */
const shapes = new WeakMap<object, Shape>();
function shapeOf(model: Pick<LoadedModel, 'primitives' | 'levels'>): Shape {
  const kept = shapes.get(model);
  if (kept && kept.each === HOUSES_TUNE.each) return kept;
  const parts = shapeFor(model);
  let corners = 0;
  if (parts) for (const p of parts) corners += cornersOf(p.geometry);
  const made = { each: HOUSES_TUNE.each, bare: !parts && !(model.levels ? model.levels.some((l) => l.primitives.some(solid)) : model.primitives.some(solid)), parts, points: parts ? pointsOf(parts) : 0, corners };
  shapes.set(model, made);
  return made;
}

export class HoloHouses {
  /** The list being shown; its `version` is nought before there is one. */
  shown: HouseSet = newSet();
  private next: HouseSet = newSet();
  /** What is to be merged: the first `many` rows, the rest being kept to be written over the next time. */
  private readonly wait: Waiting[] = [];
  private many = 0;
  private gathering = false;
  /** Where the merge has come to: the house, its piece, the point or the corner within it. */
  private house = -1;
  private part = 0;
  private point = 0;
  private corner = 0;
  private first = 0;
  private mx = 0;
  private mz = 0;
  private reach = 1;

  clear(): void {
    this.shown.points = this.shown.corners = this.shown.houses = 0;
    this.shown.version++;
    this.wait.length = 0;
    this.many = 0;
    this.gathering = false;
    this.house = -1;
  }

  /** A new square of land is whole: what stands on it is asked for next (`add`), from this corner. */
  begin(x0: number, z0: number, x1: number, z1: number, reach: number): void {
    this.many = 0;
    this.house = -1;
    this.gathering = true;
    this.next.x0 = x0;
    this.next.z0 = z0;
    this.mx = (x0 + x1) / 2;
    this.mz = (z0 + z1) / 2;
    this.reach = reach;
  }

  /** One thing standing there, by its model and where it stands. False where it is no house for this: the land stamps it then. (One that is all leaves is neither: as a block it stood on the map as a hill.) */
  add(model: Pick<LoadedModel, 'primitives' | 'levels'>, at: Matrix4, hx: number, hz: number, top: number): boolean {
    const T = HOUSES_TUNE;
    if (!this.gathering) return false;
    const half = Math.max(hx, hz);
    // (A speck is neither: no block for it either.)
    if (half < Math.max(T.least, this.reach * T.share) || top < T.tall) return half < T.least;
    const shape = shapeOf(model);
    if (!shape.parts) return shape.bare;
    const e = at.elements;
    const dx = e[12] - this.mx;
    const dz = e[14] - this.mz;
    const w = (this.wait[this.many++] ??= { parts: shape.parts, points: 0, corners: 0, worth: 0.5, m: new Float64Array(16) });
    w.parts = shape.parts;
    w.points = shape.points;
    w.corners = shape.corners;
    w.worth = (half * Math.sqrt(top)) / (this.reach * 0.1 + Math.sqrt(dx * dx + dz * dz));
    for (let k = 0; k < 16; k++) w.m[k] = e[k];
    return true;
  }

  /** All of it has been asked for: the merge begins. */
  gathered(): void {
    if (!this.gathering) return;
    this.gathering = false;
    dearest(this.wait, this.many);
    let points = 0;
    let corners = 0;
    let n = 0;
    for (; n < this.many; n++) {
      if (points + this.wait[n].points > HOUSES_TUNE.most) break;
      points += this.wait[n].points;
      corners += this.wait[n].corners;
    }
    this.many = n;
    const s = this.next;
    if (s.at.length < points * 4 || s.index.length < corners) {
      s.at = new Float32Array(Math.ceil(points * 1.3) * 4);
      s.normal = new Int8Array(Math.ceil(points * 1.3) * 4);
      s.index = new Uint32Array(Math.ceil(corners * 1.3));
      s.made++;
    }
    s.points = s.corners = 0;
    s.houses = n;
    this.house = this.part = this.point = this.corner = this.first = 0;
  }

  /** One frame of the merge; the lists change places when it is whole. */
  step(budget = HOUSES_TUNE.perFrame): void {
    if (this.house < 0) return;
    const s = this.next;
    let left = budget;
    while (this.house < this.many) {
      const w = this.wait[this.house];
      const g = w.parts[this.part].geometry;
      const pos = g.attributes.position as BufferAttribute | InterleavedBufferAttribute;
      const nor = g.attributes.normal as BufferAttribute | InterleavedBufferAttribute;
      const to = Math.min(pos.count, this.point + left);
      if (this.point < to) {
        this.turn(w.m, pos, nor, this.point, to);
        left -= to - this.point;
        this.point = to;
      }
      if (this.point < pos.count) return;
      const all = cornersOf(g);
      const until = Math.min(all, this.corner + left * 4);
      const from = this.first;
      let k = s.corners;
      const ix = g.index;
      for (let i = this.corner; i < until; i++) s.index[k++] = from + (ix ? ix.getX(i) : i);
      left -= Math.ceil((until - this.corner) / 4);
      s.corners = k;
      this.corner = until;
      if (until < all) return;
      this.corner = this.point = 0;
      this.first = s.points;
      if (++this.part >= w.parts.length) {
        this.part = 0;
        this.house++;
      }
      if (left <= 0) return;
    }
    s.version++;
    this.next = this.shown;
    this.shown = s;
    this.many = 0;
    this.house = -1;
  }

  /** Points `a` to `b` of one piece, turned by where its house stands and written at the end of the list. */
  private turn(m: Float64Array, pos: BufferAttribute | InterleavedBufferAttribute, nor: BufferAttribute | InterleavedBufferAttribute, a: number, b: number): void {
    const s = this.next;
    const foot = m[13];
    let o = s.points * 4;
    for (let i = a; i < b; i++, o += 4) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      s.at[o] = m[0] * x + m[4] * y + m[8] * z + m[12] - s.x0;
      s.at[o + 1] = m[1] * x + m[5] * y + m[9] * z;
      s.at[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14] - s.z0;
      s.at[o + 3] = foot;
      const p = nor.getX(i);
      const q = nor.getY(i);
      const r = nor.getZ(i);
      const nx = m[0] * p + m[4] * q + m[8] * r;
      const ny = m[1] * p + m[5] * q + m[9] * r;
      const nz = m[2] * p + m[6] * q + m[10] * r;
      const k = 127 / Math.max(1e-6, Math.sqrt(nx * nx + ny * ny + nz * nz));
      s.normal[o] = Math.round(nx * k);
      s.normal[o + 1] = Math.round(ny * k);
      s.normal[o + 2] = Math.round(nz * k);
    }
    s.points += b - a;
  }
}
