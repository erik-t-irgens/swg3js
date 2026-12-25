// What stands on the land and shades it from afar: every landmark (a placed thing at least 24 m across, `landmarkCandidates`) as
// heights in the land shadow's cells, in a list of its own.
//
// **A blocker is never ground.** The list is read by the land's shadow alone (`landShadow.ts` lays it over a copy of the land's
// heights as they go to the card); nothing that asks where the ground is may read it, or people would stand on the towers' air.
//
// A landmark's lowest shape is looked at from above at a third of a cell, and a cell takes the highest of what is seen in it. A
// wall or a mast seen from above is a line and a dot, so a thin mast on a roof does not raise a whole cell to its tip. Heights
// have no holes: on the ground a kilometre behind it an arch's shade has no gap in it, which from afar nobody can tell, and close by
// the near shadow maps draw its true shape.
//
// **What hangs is marked.** A roof's wide rim, a tree's crown, the span of an arch: taken for solid to the ground, each would lay the
// very wall or stem that carries it in the dark, whatever the sun. So a cell keeps how much air there is under its top (`air`), and
// the walk lets the light of a place in under it until the light has climbed as high as that.
//
// Everything here is an event's work, never a frame's.

/** A square of cells on the land, in the game's frame: the corner of its first cell, its cells a side and their size, metres. */
export interface LandSheet {
  readonly x0: number;
  readonly z0: number;
  readonly n: number;
  readonly cell: number;
}

/** Cells of a sheet, the corners counted in. */
export interface CellRect {
  i0: number;
  j0: number;
  i1: number;
  j1: number;
}

/** Looks a cell's side: three, so a 9 m cell is looked at every 3 m. */
export const LOOKS = 3;
/**
 * Metres of air under a top for it to hang; less is a canopy people walk under, whose shade is the near maps' to draw. How much air
 * there is is kept as 0 to `AIR_MOST`, whose square times this is never more than there is: 10, 40 and 90 metres.
 */
export const AIR_UNDER = 10;
export const AIR_MOST = 3;
/** Metres apart, one over the other and facing the same way, for two surfaces a look meets to be one. */
const ONE_SURFACE = 0.01;

/** A list's own numbers, cut to what is in them. */
export interface BlockerParts {
  sheet: LandSheet;
  count: number;
  cells: number;
  tops: Float32Array<ArrayBuffer>;
  from: Uint32Array<ArrayBuffer>;
  at: Uint32Array<ArrayBuffer>;
  height: Float32Array<ArrayBuffer>;
  air: Uint8Array<ArrayBuffer>;
}

/** The blockers of a world: each one's cells and heights one after another, and how high it stands above its own foot. */
export class LandBlockers {
  /** How many stand here. */
  count = 0;
  /** Cells written, over all of them. */
  cells = 0;
  /** Each one's highest point above its foot, metres. */
  tops = new Float32Array(256);
  /** Where each one's cells start in `at` and `height`. */
  from = new Uint32Array(257);
  /** A cell of the sheet (row times cells a side, and the place in the row) and the height standing in it, in the world. */
  at = new Uint32Array(4096);
  height = new Float32Array(4096);
  /** How much air there is under what stands so high (`AIR_UNDER`); 0 where it stands on the ground. */
  air = new Uint8Array(4096);
  readonly sheet: LandSheet;
  /** The surfaces each look meets, the highest first: where a look's begin, and of each the next lower, its height and which way it faces (-1 for none). */
  private first = new Int32Array(9216);
  private next = new Int32Array(32768);
  private met = new Float32Array(32768);
  private side = new Int8Array(32768);

  constructor(sheet: LandSheet) {
    this.sheet = sheet;
  }

  /**
   * One landmark's shape (triangles in its own space, nine numbers each) stamped where it stands. `m` is its own matrix in the
   * world, column by column; `foot` the height it stands at. Answers whether it reached any cell of the sheet.
   */
  add(tris: Float32Array, m: ArrayLike<number>, foot: number): boolean {
    const { x0, z0, n, cell } = this.sheet;
    const look = cell / LOOKS;
    const m0 = m[0], m1 = m[1], m2 = m[2], m4 = m[4], m5 = m[5], m6 = m[6], m8 = m[8], m9 = m[9], m10 = m[10], m12 = m[12], m13 = m[13], m14 = m[14];
    let ax = Infinity;
    let az = Infinity;
    let bx = -Infinity;
    let bz = -Infinity;
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < tris.length; i += 3) {
      const x = m0 * tris[i] + m4 * tris[i + 1] + m8 * tris[i + 2] + m12;
      const y = m1 * tris[i] + m5 * tris[i + 1] + m9 * tris[i + 2] + m13;
      const z = m2 * tris[i] + m6 * tris[i + 1] + m10 * tris[i + 2] + m14;
      if (x < ax) ax = x;
      if (x > bx) bx = x;
      if (y < low) low = y;
      if (y > high) high = y;
      if (z < az) az = z;
      if (z > bz) bz = z;
    }
    // A thing hung in the sky, more air under it than it is deep: as heights it would be a pillar down to the ground.
    if (low - foot > high - low) return false;
    const i0 = Math.max(0, Math.floor((ax - x0) / cell));
    const i1 = Math.min(n - 1, Math.floor((bx - x0) / cell));
    const j0 = Math.max(0, Math.floor((az - z0) / cell));
    const j1 = Math.min(n - 1, Math.floor((bz - z0) / cell));
    if (!(i0 <= i1 && j0 <= j1)) return false;
    const w = i1 - i0 + 1;
    const h = j1 - j0 + 1;
    const looks = w * LOOKS * h * LOOKS;
    if (this.first.length < looks) this.first = new Int32Array(looks * 2);
    const first = this.first.fill(-1, 0, looks);
    let mets = 0;
    // The looks stand at the middle of each third of a cell, numbered from the window's own corner.
    const lx = x0 + i0 * cell + look / 2;
    const lz = z0 + j0 * cell + look / 2;
    const lw = w * LOOKS - 1;
    const lh = h * LOOKS - 1;
    let top = -Infinity;
    for (let t = 0; t < tris.length; t += 9) {
      const p0 = (m0 * tris[t] + m4 * tris[t + 1] + m8 * tris[t + 2] + m12 - lx) / look;
      const y0 = m1 * tris[t] + m5 * tris[t + 1] + m9 * tris[t + 2] + m13;
      const q0 = (m2 * tris[t] + m6 * tris[t + 1] + m10 * tris[t + 2] + m14 - lz) / look;
      const p1 = (m0 * tris[t + 3] + m4 * tris[t + 4] + m8 * tris[t + 5] + m12 - lx) / look;
      const y1 = m1 * tris[t + 3] + m5 * tris[t + 4] + m9 * tris[t + 5] + m13;
      const q1 = (m2 * tris[t + 3] + m6 * tris[t + 4] + m10 * tris[t + 5] + m14 - lz) / look;
      const p2 = (m0 * tris[t + 6] + m4 * tris[t + 7] + m8 * tris[t + 8] + m12 - lx) / look;
      const y2 = m1 * tris[t + 6] + m5 * tris[t + 7] + m9 * tris[t + 8] + m13;
      const q2 = (m2 * tris[t + 6] + m6 * tris[t + 7] + m10 * tris[t + 8] + m14 - lz) / look;
      const area = (p1 - p0) * (q2 - q0) - (p2 - p0) * (q1 - q0);
      if (!(area > 1e-6 || area < -1e-6)) continue;
      const u0 = Math.max(0, Math.ceil(Math.min(p0, p1, p2)));
      const u1 = Math.min(lw, Math.floor(Math.max(p0, p1, p2)));
      const v0 = Math.max(0, Math.ceil(Math.min(q0, q1, q2)));
      const v1 = Math.min(lh, Math.floor(Math.max(q0, q1, q2)));
      const side = area > 0 ? 1 : -1;
      for (let v = v0; v <= v1; v++) {
        const row = v * w * LOOKS;
        for (let u = u0; u <= u1; u++) {
          const b1 = ((u - p0) * (q2 - q0) - (p2 - p0) * (v - q0)) / area;
          if (b1 < 0) continue;
          const b2 = ((p1 - p0) * (v - q0) - (u - p0) * (q1 - q0)) / area;
          if (b2 < 0 || b1 + b2 > 1) continue;
          const y = y0 + b1 * (y1 - y0) + b2 * (y2 - y0);
          if (y > top) top = y;
          if (mets === this.met.length) {
            this.next = grown(this.next, new Int32Array(mets * 2));
            this.met = grown(this.met, new Float32Array(mets * 2));
            this.side = grown(this.side, new Int8Array(mets * 2));
          }
          const { next, met } = this;
          let over = -1;
          let at = first[row + u];
          while (at >= 0 && met[at] > y) {
            over = at;
            at = next[at];
          }
          // On the line two triangles share a look meets both, and they are one surface: counted as two, it would never come out below.
          if (at >= 0 && this.side[at] === side && y - met[at] < ONE_SURFACE) continue;
          if (over >= 0 && this.side[over] === side && met[over] - y < ONE_SURFACE) continue;
          next[mets] = at;
          met[mets] = y;
          this.side[mets] = side;
          if (over < 0) first[row + u] = mets++;
          else next[over] = mets++;
        }
      }
    }
    if (!(top > -Infinity)) return false;
    if (this.count + 1 >= this.from.length) {
      this.from = grown(this.from, new Uint32Array(this.from.length * 2));
      this.tops = grown(this.tops, new Float32Array(this.tops.length * 2));
    }
    if (this.cells + w * h > this.at.length) {
      const size = Math.max(this.at.length * 2, this.cells + w * h);
      this.at = grown(this.at, new Uint32Array(size));
      this.height = grown(this.height, new Float32Array(size));
      this.air = grown(this.air, new Uint8Array(size));
    }
    const { next, met, side } = this;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        let y = -Infinity;
        // The highest of what stands in the cell, the ground if nothing does, and the lowest underside of what hangs in it.
        let stands = foot;
        let under = Infinity;
        for (let v = 0; v < LOOKS; v++) {
          for (let u = 0; u < LOOKS; u++) {
            let at = first[(j * LOOKS + v) * w * LOOKS + i * LOOKS + u];
            if (at < 0) continue;
            if (met[at] > y) y = met[at];
            // Down from the top: in by every surface that faces as the top one does, out by every one that faces the other way. Out of
            // everything with air enough below, what is over it hangs. A look that never comes out (a building has no floor modelled
            // under it) or only near the ground stands from there up.
            const up = side[at];
            let rests = met[at];
            let deep = 0;
            for (; at >= 0; at = next[at]) {
              deep += side[at] === up ? 1 : -1;
              if (deep > 0) continue;
              deep = 0;
              const below = next[at] < 0 ? foot : met[next[at]];
              if (met[at] - below < AIR_UNDER) continue;
              if (met[at] < under) under = met[at];
              rests = below;
              break;
            }
            if (rests > stands) stands = rests;
          }
        }
        if (!(y > -Infinity)) continue;
        this.at[this.cells] = (j0 + j) * n + i0 + i;
        this.height[this.cells] = y;
        this.air[this.cells] = under < Infinity && under > stands ? Math.min(AIR_MOST, Math.floor(Math.sqrt((under - stands) / AIR_UNDER))) : 0;
        this.cells++;
      }
    }
    this.tops[this.count] = top - foot;
    this.count++;
    this.from[this.count] = this.cells;
    return true;
  }

  /** What the list holds and no more, to hand from one thread to another. */
  parts(): BlockerParts {
    return { sheet: this.sheet, count: this.count, cells: this.cells, tops: this.tops.slice(0, this.count), from: this.from.slice(0, this.count + 1), at: this.at.slice(0, this.cells), height: this.height.slice(0, this.cells), air: this.air.slice(0, this.cells) };
  }

  /** The list again out of its parts. */
  static of(p: BlockerParts): LandBlockers {
    const b = new LandBlockers(p.sheet);
    b.count = p.count;
    b.cells = p.cells;
    b.tops = p.tops;
    b.from = p.from;
    b.at = p.at;
    b.height = p.height;
    b.air = p.air;
    return b;
  }

  /** Bytes held. */
  get bytes(): number {
    return this.tops.byteLength + this.from.byteLength + this.at.byteLength + this.height.byteLength + this.air.byteLength;
  }
}

/**
 * The cells under every blocker one list of a sheet holds and the other does not, a rectangle a blocker. Two are the same where they
 * raise the same cells to the same heights over the same air, wherever they stand in their lists (a list is in the order its files
 * came in).
 */
export function blockersApart(a: LandBlockers | null, b: LandBlockers | null): CellRect[] {
  const word = new Uint32Array(1);
  const real = new Float32Array(word.buffer);
  const signOf = (l: LandBlockers, k: number): string => {
    let sum = 2166136261;
    real[0] = l.tops[k];
    sum = Math.imul(sum ^ word[0], 16777619);
    for (let c = l.from[k]; c < l.from[k + 1]; c++) {
      real[0] = l.height[c];
      sum = Math.imul(sum ^ l.at[c], 16777619);
      sum = Math.imul(sum ^ word[0], 16777619);
      sum = Math.imul(sum ^ l.air[c], 16777619);
    }
    return `${l.from[k + 1] - l.from[k]} ${l.at[l.from[k]]} ${sum >>> 0}`;
  };
  const apart = new Map<string, [LandBlockers, number][]>();
  for (let k = 0; k < (a?.count ?? 0); k++) {
    const sign = signOf(a!, k);
    const held = apart.get(sign);
    if (held) held.push([a!, k]);
    else apart.set(sign, [[a!, k]]);
  }
  const out: [LandBlockers, number][] = [];
  for (let k = 0; k < (b?.count ?? 0); k++) if (!apart.get(signOf(b!, k))?.pop()) out.push([b!, k]);
  for (const left of apart.values()) out.push(...left);
  return out.map(([l, k]) => {
    const n = l.sheet.n;
    const r: CellRect = { i0: n, j0: n, i1: -1, j1: -1 };
    for (let c = l.from[k]; c < l.from[k + 1]; c++) {
      const j = Math.floor(l.at[c] / n);
      const i = l.at[c] - j * n;
      if (i < r.i0) r.i0 = i;
      if (i > r.i1) r.i1 = i;
      if (j < r.j0) r.j0 = j;
      if (j > r.j1) r.j1 = j;
    }
    return r;
  });
}

function grown<T extends Float32Array | Uint32Array | Int32Array | Uint8Array | Int8Array>(from: T, into: T): T {
  into.set(from as never);
  return into;
}
