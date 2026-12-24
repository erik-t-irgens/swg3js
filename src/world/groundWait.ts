// The near ground still to come round the square the stream stands in (`World.stream`): which chunks are missing, nearest
// first, and how many a frame may make of them; and which of those made can hold a body yet. Pure, so a test flies over it
// (`farTile.test.ts`).
//
// Crossing onto new ground asks for a row of chunks at once, and each one made is milliseconds of its frame. The ground can
// wait a few frames (the far ground stands wherever a near chunk is missing), so they are made one a frame, unless more wait
// than crossing ever asks for: then whoever flies has outrun the ground, and it catches up at the budget's full pace.

/** The most chunks one step of the square can ask for: a row and a column at once, their corner shared. */
export function crossingMost(radius: number): number {
  return 2 * (2 * radius + 1) - 1;
}

export interface WaitingChunk {
  cx: number;
  cz: number;
  /** Its distance from the middle chunk, squared, in chunks. */
  d: number;
}

export class GroundWait {
  /** The chunks missing from the square, nearest first; `World.stream` takes each one off as it makes it. */
  readonly chunks: WaitingChunk[] = [];
  /** How many chunks stood when the list was last true: another count, and one has come or gone some other way (a world let go, the ground made again). */
  standing = -1;
  private cx = Number.NaN;
  private cz = Number.NaN;
  private radius = Number.NaN;

  /** The square listed again where it moved or the chunks standing did, and kept where not; answers whether it was listed. */
  list(cx: number, cz: number, radius: number, standing: number, stands: (cx: number, cz: number) => boolean): boolean {
    if (cx === this.cx && cz === this.cz && radius === this.radius && standing === this.standing) return false;
    this.cx = cx;
    this.cz = cz;
    this.radius = radius;
    this.standing = standing;
    const out = this.chunks;
    out.length = 0;
    for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) if (!stands(cx + dx, cz + dz)) out.push({ cx: cx + dx, cz: cz + dz, d: dx * dx + dz * dz });
    out.sort((a, b) => a.d - b.d);
    return true;
  }

  /** How many of them a frame makes, of the `most` it was given: one while no more wait than a crossing asks for, everything behind a loading screen (Infinity). */
  share(most: number): number {
    return most === Infinity || this.chunks.length > crossingMost(this.radius) ? most : Math.min(1, most);
  }
}

/**
 * Which chunks' ground holds a body: its heightfield is up, and the physics has stepped since, which is when a query and the
 * character controller first find it. Everywhere else out of doors there is nothing under a body yet, and the terrain's own
 * height is its floor (`World.groundHolds`). Kept by a chunk's place in a square a little wider than the heightfields'
 * (`radius` chunks each way), so a question a frame makes no key.
 */
export class GroundStands {
  private readonly n: number;
  private readonly cx: Int32Array;
  private readonly cz: Int32Array;
  /** The physics' step count as the heightfield went up; -1 for none. */
  private readonly since: Int32Array;

  constructor(radius: number) {
    const n = 2 * (radius + 2) + 1;
    this.n = n;
    this.cx = new Int32Array(n * n);
    this.cz = new Int32Array(n * n);
    this.since = new Int32Array(n * n).fill(-1);
  }

  private cell(cx: number, cz: number): number {
    const n = this.n;
    return (((cz % n) + n) % n) * n + (((cx % n) + n) % n);
  }

  /** A chunk's heightfield went up, the physics having taken `steps` steps. */
  up(cx: number, cz: number, steps: number): void {
    const k = this.cell(cx, cz);
    this.cx[k] = cx;
    this.cz[k] = cz;
    this.since[k] = steps;
  }

  /** A chunk's heightfield came down; nothing where another chunk's has taken its place here already. */
  down(cx: number, cz: number): void {
    const k = this.cell(cx, cz);
    if (this.cx[k] === cx && this.cz[k] === cz) this.since[k] = -1;
  }

  /** Whether a chunk's ground holds a body now, the physics having taken `steps` steps. */
  holds(cx: number, cz: number, steps: number): boolean {
    const k = this.cell(cx, cz);
    const since = this.since[k];
    return since >= 0 && steps > since && this.cx[k] === cx && this.cz[k] === cz;
  }
}
