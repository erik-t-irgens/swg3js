// The line the near ground's blocks stand in for the terrain worker (`SwgTerrain`). The worker makes what it is handed in
// turn and forgets none of it, so whoever flew over a hundred blocks waited for every one of them before the ground under
// their feet. It is handed a few at a time, and the rest wait here, where the nearest can go first and those left behind can
// be struck off. Pure, by the asks' ids; `paintWorker.test.ts` runs it under the terrain itself.

/** How many of them the worker holds at once: enough that it is never without one between two frames. */
const AT_WORKER = 8;

/** What the line asks of whoever keeps the asks. */
export interface NearLineHands {
  /** The ask handed to the worker. */
  post(id: number): void;
  /** The ask let go, as if it had never been made. */
  drop(id: number): void;
  /** Whether the block stands already, made on the main thread for a body over it. */
  stands(bx: number, bz: number): boolean;
}

export class NearLine {
  private readonly hands: NearLineHands;
  /** The asks waiting, oldest first, each by its place in the terrain's block grid. */
  private readonly line: { id: number; bx: number; bz: number }[] = [];
  /** The asks the worker holds. */
  private readonly out = new Set<number>();
  /** The block the near ground stands round. */
  private bx = Number.NaN;
  private bz = Number.NaN;

  constructor(hands: NearLineHands) {
    this.hands = hands;
  }

  /** An ask made: to the worker at once while it holds few, else into the line. */
  add(id: number, bx: number, bz: number): void {
    this.line.push({ id, bx, bz });
    this.send();
  }

  /** An ask the worker has answered, one way or another: the next goes. Any other ask's id changes nothing. */
  back(id: number): void {
    if (this.out.delete(id)) this.send();
  }

  /** Where the near ground stands now, and how many blocks round it are kept: what waits past them would be forgotten as it came. */
  round(bx: number, bz: number, keep: number): void {
    this.bx = bx;
    this.bz = bz;
    const line = this.line;
    let kept = 0;
    for (let i = 0; i < line.length; i++) {
      const w = line[i];
      if (this.away(w.bx, w.bz) <= keep) line[kept++] = w;
      else this.hands.drop(w.id);
    }
    line.length = kept;
  }

  clear(): void {
    this.line.length = 0;
    this.out.clear();
  }

  private away(bx: number, bz: number): number {
    return Math.max(Math.abs(bx - this.bx), Math.abs(bz - this.bz));
  }

  /** The line handed on while the worker has room: the nearest first, the oldest of any as near. */
  private send(): void {
    const line = this.line;
    while (line.length && this.out.size < AT_WORKER) {
      let first = 0;
      let nearest = Infinity;
      for (let i = 0; i < line.length; i++) {
        const d = this.away(line[i].bx, line[i].bz);
        if (d < nearest) {
          nearest = d;
          first = i;
        }
      }
      const { id, bx, bz } = line.splice(first, 1)[0];
      if (this.hands.stands(bx, bz)) {
        this.hands.drop(id);
        continue;
      }
      this.out.add(id);
      this.hands.post(id);
    }
  }
}
