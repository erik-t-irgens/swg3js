// The way a hull came: its last places and how it was turned at each, kept while somebody flies it, so that one the walls hold can be
// let out the way it got in (`Vehicle.stepOut`). It has been in every one of them, so there is room for it in each.
//
// Pure, so a test can ask it anything. It is read and written every step of every flown hull and makes nothing: the numbers come in
// the records the engine wrote them into, and stay in one array.

interface Place {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}
interface Turn extends Place {
  readonly w: number;
}

/** How many places are kept: a dozen metres of a slow way in, where they lie half a metre apart, and more of a fast one. */
export const WAY_LONG = 24;
/** How far apart (m) two of them are, or by how much of a turn (11 degrees, as the squared cosine of half of it). */
const WAY_STEP = 0.5;
const WAY_TURN = 0.99;
/** Numbers kept for each: x, y, z and the turn's x, y, z, w. */
export const WAY_ROW = 7;

export class WayIn {
  /** The places, oldest first, `WAY_ROW` numbers each. */
  readonly at = new Float64Array(WAY_LONG * WAY_ROW);
  /** How many there are. */
  n = 0;

  /**
   * It is at `t`, turned as `r`, having gone `ran` steps of `went` since it was last asked. Back at a place it was at before, what
   * came after that is forgotten: a hull that rocks to and fro between two walls does not lose its way in for it. Carried off
   * further than it went by itself, all of it is.
   */
  note(t: Place, r: Turn, went: Place, ran: number): void {
    const a = this.at;
    for (let k = this.n - 1; k >= 0; k--) {
      const i = k * WAY_ROW;
      const x = t.x - a[i];
      const y = t.y - a[i + 1];
      const z = t.z - a[i + 2];
      const far = Math.sqrt(x * x + y * y + z * z);
      const same = r.x * a[i + 3] + r.y * a[i + 4] + r.z * a[i + 5] + r.w * a[i + 6];
      if (far < WAY_STEP && same * same > WAY_TURN) {
        this.n = k + 1;
        return;
      }
      if (k === this.n - 1 && far > 2 * WAY_STEP + 2 * ran * Math.sqrt(went.x * went.x + went.y * went.y + went.z * went.z)) {
        this.n = 0;
        break;
      }
    }
    if (this.n === WAY_LONG) {
      a.copyWithin(0, WAY_ROW);
      this.n--;
    }
    const i = this.n++ * WAY_ROW;
    a[i] = t.x;
    a[i + 1] = t.y;
    a[i + 2] = t.z;
    a[i + 3] = r.x;
    a[i + 4] = r.y;
    a[i + 5] = r.z;
    a[i + 6] = r.w;
  }
}
