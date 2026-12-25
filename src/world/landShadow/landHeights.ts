// The heights the land's shadow is walked over: a copy of the land's own, laid out in the shadow's two sheets of cells, with the
// landmarks standing on it, and over each sheet the highest point of every block of cells, so the walk steps over a block that cannot
// be in the light's way without looking inside it.
//
// It is a copy so that a tower is never ground: nothing that asks where the ground is reads this one. The blocks are this copy's own
// too, and not the far ground's (`pyramidOf`): those stand on the ground's own lattice, which these cells do not share, and know no
// landmark, so a walk that trusted them could step over a tower.
//
// Fourteen bits a height over the world's own range (7 cm on a world 1,200 m from its lowest place to its highest, as fine as an answer
// keeps its line), cut down and never up, and the two lowest for how much air there is under it (`landBlockers.ts`). The highest of a
// block is then the highest of its sixteen bits as they are. Pure; an event's work, never a frame's.
import type { CellRect, LandBlockers } from './landBlockers.ts';
import { CODE_MOST, HEIGHT_BITS, NODE, NODE_LEVELS, type LandSheets, type PackGrids } from './landRules.ts';

/** The land as the far ground holds it: its two lattices' heights, row by row, in the game's data's frame. */
export interface LandSource extends PackGrids {
  centre: { x: number; z: number };
  fineH: Float32Array;
  coarseH: Float32Array;
}

/** Kept above and below the world's own range, metres, so a hill raised a little over the highest is still told truly. */
const ROOM = 32;

export class LandHeights {
  readonly sheets: LandSheets;
  /** The heights as the card takes them, two to a word; `codes` is the same store read one by one. */
  readonly words: Uint32Array;
  readonly codes: Uint16Array;
  /** The lowest height kept, the range over it, and the highest thing standing, metres. */
  low = 0;
  range = 1;
  top = 0;
  /** What was written since it was last taken to the card: [first, count] of the words, pair after pair. */
  readonly written: number[] = [];

  constructor(sheets: LandSheets) {
    this.sheets = sheets;
    this.words = new Uint32Array((sheets.count + 1) >> 1);
    this.codes = new Uint16Array(this.words.buffer, 0, sheets.count);
  }

  /** Everything laid again from the land and what stands on it (`least` metres over its own foot or more; null for none). */
  lay(land: LandSource, blockers: LandBlockers | null, least: number): void {
    let low = Infinity;
    let high = -Infinity;
    for (const h of [land.fineH, land.coarseH]) {
      for (let i = 0; i < h.length; i++) {
        const y = h[i];
        if (y < low) low = y;
        if (y > high) high = y;
      }
    }
    if (blockers) {
      for (let b = 0; b < blockers.count; b++) {
        if (blockers.tops[b] < least) continue;
        for (let k = blockers.from[b]; k < blockers.from[b + 1]; k++) if (blockers.height[k] > high) high = blockers.height[k];
      }
    }
    if (!(high >= low)) low = high = 0;
    this.top = high;
    this.low = low - ROOM;
    this.range = high + ROOM - this.low;
    const { fine, coarse } = this.sheets;
    this.layCells(land, { i0: 0, j0: 0, i1: fine.n - 1, j1: fine.n - 1 });
    this.raise(blockers, least, null);
    this.layNodes(0, 0, 0, fine.n - 1, fine.n - 1);
    this.layBeyond(land);
    this.layNodes(1, 0, 0, coarse.n - 1, coarse.n - 1);
    this.written.length = 0;
    this.written.push(0, this.words.length);
  }

  /**
   * The cells of a rectangle laid again where the land under them moved, or what stands on it came or went, with the blocks over them.
   * False where the land or what stands there now is outside the range kept: everything must be laid again.
   */
  layRect(land: LandSource, blockers: LandBlockers | null, least: number, r: CellRect): boolean {
    const n = this.sheets.fine.n;
    const c = { i0: Math.max(0, r.i0), j0: Math.max(0, r.j0), i1: Math.min(n - 1, r.i1), j1: Math.min(n - 1, r.j1) };
    if (c.i0 > c.i1 || c.j0 > c.j1) return true;
    if (!this.layCells(land, c) || !this.raise(blockers, least, c)) return false;
    const from = this.sheets.at[0][0].from;
    this.wrote(from + c.j0 * n + c.i0, from + c.j1 * n + c.i1);
    this.layNodes(0, c.i0, c.j0, c.i1, c.j1, true);
    // A walk ends where nothing in the world can be in the way any more, so a hill raised over the highest is the highest from now on.
    let most = 0;
    for (let j = c.j0; j <= c.j1; j++) for (let i = c.i0; i <= c.i1; i++) if (this.codes[from + j * n + i] > most) most = this.codes[from + j * n + i];
    this.top = Math.max(this.top, this.low + (((most | (CODE_MOST - HEIGHT_BITS)) + 1) * this.range) / CODE_MOST);
    return true;
  }

  private wrote(a: number, b: number): void {
    this.written.push(a >> 1, (b >> 1) - (a >> 1) + 1);
  }

  /** The land's height at the middle of each cell of a rectangle, between its four samples; the land beyond where the playable land ends. */
  private layCells(land: LandSource, r: CellRect): boolean {
    const { fine } = this.sheets;
    const L = land.fine;
    const C = land.coarse;
    const n = fine.n;
    const from = this.sheets.at[0][0].from;
    const k = CODE_MOST / this.range;
    let held = true;
    // Where each column stands among the samples: the game's x runs the other way from the data's.
    const col = (step: number, x0: number, nx: number): { at: Int32Array; f: Float32Array } => {
      const at = new Int32Array(r.i1 - r.i0 + 1);
      const f = new Float32Array(at.length);
      for (let i = r.i0; i <= r.i1; i++) {
        const u = (land.centre.x - (fine.x0 + (i + 0.5) * fine.cell) - x0) / step;
        const a = Math.min(nx - 2, Math.floor(u));
        at[i - r.i0] = u >= 0 && u <= nx - 1 ? a : -1;
        f[i - r.i0] = u - a;
      }
      return { at, f };
    };
    const cf = col(L.step, L.x0, L.nx);
    const cc = col(C.step, C.x0, C.nx);
    for (let j = r.j0; j <= r.j1; j++) {
      const rz = fine.z0 + (j + 0.5) * fine.cell + land.centre.z;
      const v = (rz - L.z0) / L.step;
      const vb = Math.min(L.nz - 2, Math.floor(v));
      const inFine = v >= 0 && v <= L.nz - 1;
      const w = (rz - C.z0) / C.step;
      const wb = Math.min(C.nz - 2, Math.floor(w));
      const inCoarse = w >= 0 && w <= C.nz - 1;
      for (let i = r.i0; i <= r.i1; i++) {
        const at = i - r.i0;
        let y = this.low;
        if (inFine && cf.at[at] >= 0) y = between(land.fineH, L.nx, cf.at[at], cf.f[at], vb, v - vb);
        else if (inCoarse && cc.at[at] >= 0) y = between(land.coarseH, C.nx, cc.at[at], cc.f[at], wb, w - wb);
        const code = (y - this.low) * k;
        if (!(code >= 0 && code <= CODE_MOST)) held = false;
        this.codes[from + j * n + i] = (code > 0 ? (code < CODE_MOST ? code : CODE_MOST) : 0) & HEIGHT_BITS;
      }
    }
    return held;
  }

  /** What stands on the land laid over it, all of it or what falls in a rectangle. False where some of it stands over the range kept. */
  private raise(blockers: LandBlockers | null, least: number, r: CellRect | null): boolean {
    if (!blockers) return true;
    const n = this.sheets.fine.n;
    const from = this.sheets.at[0][0].from;
    const k = CODE_MOST / this.range;
    let held = true;
    for (let b = 0; b < blockers.count; b++) {
      if (blockers.tops[b] < least) continue;
      for (let c = blockers.from[b]; c < blockers.from[b + 1]; c++) {
        const at = blockers.at[c];
        if (r) {
          const j = Math.floor(at / n);
          const i = at - j * n;
          if (i < r.i0 || i > r.i1 || j < r.j0 || j > r.j1) continue;
        }
        const y = (blockers.height[c] - this.low) * k;
        if (y > CODE_MOST) held = false;
        const code = Math.min(CODE_MOST, Math.max(0, y)) & HEIGHT_BITS;
        if (code > (this.codes[from + at] & HEIGHT_BITS)) this.codes[from + at] = code | blockers.air[c];
      }
    }
    return held;
  }

  /** The land beyond: its samples as they stand, the game's x the other way. */
  private layBeyond(land: LandSource): void {
    const C = land.coarse;
    const n = this.sheets.coarse.n;
    const from = this.sheets.at[1][0].from;
    const k = CODE_MOST / this.range;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const s = C.nx - 1 - i;
        const y = s >= 0 && j < C.nz ? land.coarseH[j * C.nx + s] : Number.NaN;
        this.codes[from + j * n + i] = y === y ? ((y - this.low) * k) & HEIGHT_BITS : 0;
      }
    }
  }

  /**
   * The highest of each block a rectangle of cells touches, size after size. A block takes in the first row and column of the next
   * (the walk reads between a cell and the one after it), and four small blocks put together do so by themselves.
   */
  private layNodes(sheet: 0 | 1, i0: number, j0: number, i1: number, j1: number, tell = false): void {
    const at = this.sheets.at[sheet];
    const { from, row: n } = at[0];
    const c = this.codes;
    // A cell in a block's first row or column is in the block before it as well.
    let a0 = Math.max(0, Math.floor((i0 - 1) / NODE));
    let b0 = Math.max(0, Math.floor((j0 - 1) / NODE));
    let a1 = Math.floor(i1 / NODE);
    let b1 = Math.floor(j1 / NODE);
    for (let b = b0; b <= b1; b++) {
      for (let a = a0; a <= a1; a++) {
        let most = 0;
        const ie = Math.min(n - 1, (a + 1) * NODE);
        const je = Math.min(n - 1, (b + 1) * NODE);
        for (let j = b * NODE; j <= je; j++) {
          for (let i = a * NODE; i <= ie; i++) {
            const y = c[from + j * n + i];
            if (y > most) most = y;
          }
        }
        c[at[1].from + b * at[1].row + a] = most;
      }
    }
    if (tell) this.wrote(at[1].from + b0 * at[1].row + a0, at[1].from + b1 * at[1].row + a1);
    for (let l = 2; l <= NODE_LEVELS; l++) {
      const up = at[l];
      const dn = at[l - 1];
      a0 >>= 1;
      b0 >>= 1;
      a1 >>= 1;
      b1 >>= 1;
      for (let b = b0; b <= b1; b++) {
        for (let a = a0; a <= a1; a++) {
          const k = dn.from + b * 2 * dn.row + a * 2;
          c[up.from + b * up.row + a] = Math.max(c[k], c[k + 1], c[k + dn.row], c[k + dn.row + 1]);
        }
      }
      if (tell) this.wrote(up.from + b0 * up.row + a0, up.from + b1 * up.row + a1);
    }
  }

  /** A cell's height as kept, metres: for the tests and the console. */
  at(sheet: 0 | 1, i: number, j: number): number {
    const s = this.sheets.at[sheet][0];
    return this.low + ((this.codes[s.from + j * s.row + i] & HEIGHT_BITS) * this.range) / CODE_MOST;
  }
}

/** Between four samples of a lattice: columns `a` and `a + 1` at `u`, rows `b` and `b + 1` at `v`. */
function between(h: Float32Array, nx: number, a: number, u: number, b: number, v: number): number {
  const k = b * nx + a;
  const x = h[k] + (h[k + 1] - h[k]) * u;
  const y = h[k + nx] + (h[k + nx + 1] - h[k + nx]) * u;
  return x + (y - x) * v;
}
