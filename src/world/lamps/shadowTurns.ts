// Which windows of the lamps' shadow sheet a frame draws again.
//
// A window holds what it held until something in it has moved, come or gone, or its lamp itself has: drawn again before that it would come out
// the same, to the bit. So each frame every window is asked for with a number standing for all that it would show (`casters.ts`), and it is
// drawn where that number is not the one it was last drawn with. A window none of whose light is in the picture waits, and is drawn in the
// very frame it comes into it.
//
// Where many ask in one frame they may take turns: `most` is how many windows a frame may draw. At nought every one is drawn in the frame its
// things move and the picture is the one drawn with no rule at all. Above it those that ask go the longest waiting first, so none is
// forgotten; but one that shows nothing yet, whose lamp has changed or that has just come into the picture never waits, whatever is allowed.
//
// It knows windows by number and nothing of how one is drawn.
//
// A frame makes nothing: only a window's number crosses its calls. Rule for this file (node runs it with type stripping): no enum, no namespace,
// no constructor parameter properties.

export class ShadowTurns {
  /** 1 for each window that is to be drawn this frame, after `settle`. */
  readonly draw: Uint8Array;
  /** Windows drawn and windows left as they were, all told, for the console. */
  drawnAll = 0;
  keptAll = 0;
  /** Windows the last frame drew, and those that asked and wait. */
  drawnNow = 0;
  waiting = 0;
  /** What each window was last drawn with, and whether it was at all. */
  private readonly held: Int32Array;
  private readonly known: Uint8Array;
  /** What it would show now; 0 not in the picture, 1 asked for, 2 asked for as it comes into the picture, where nothing may be late. */
  private readonly now: Int32Array;
  private readonly asked: Uint8Array;
  /** How many frames it has stood behind, and whether it was in the picture the last time it was asked about. */
  private readonly behind: Int32Array;
  private readonly inView: Uint8Array;

  constructor(windows: number) {
    this.draw = new Uint8Array(windows);
    this.held = new Int32Array(windows * 2);
    this.known = new Uint8Array(windows);
    this.now = new Int32Array(windows * 2);
    this.asked = new Uint8Array(windows);
    this.behind = new Int32Array(windows);
    this.inView = new Uint8Array(windows);
  }

  /** A window shows nothing that can be relied on: another lamp has it, its lamp has moved, or something was not drawn into it that should have been. */
  forget(i: number): void {
    this.known[i] = 0;
    this.behind[i] = 0;
  }

  /** Window `i` is out of the picture this frame. */
  unseen(i: number): void {
    this.asked[i] = 0;
    this.draw[i] = 0;
    this.inView[i] = 0;
  }

  /** Window `i` is in the picture, and its two numbers in `sums` stand for what it would show. */
  ask(i: number, sums: Int32Array): void {
    this.now[i * 2] = sums[i * 2];
    this.now[i * 2 + 1] = sums[i * 2 + 1];
    this.asked[i] = this.inView[i] === 0 ? 2 : 1;
    this.inView[i] = 1;
  }

  /** The frame's windows have all been asked for or called unseen: `draw` says which are drawn, no more than `most` of those that may wait (0: all of them). */
  settle(most: number): void {
    const { draw, held, known, now, asked, behind } = this;
    const n = draw.length;
    let taken = 0;
    let waiting = 0;
    for (let i = 0; i < n; i++) {
      draw[i] = 0;
      if (asked[i] === 0) continue;
      if (known[i] === 1 && held[i * 2] === now[i * 2] && held[i * 2 + 1] === now[i * 2 + 1]) {
        behind[i] = 0;
        this.keptAll++;
        continue;
      }
      if (most <= 0 || known[i] === 0 || asked[i] === 2) {
        draw[i] = 1;
        taken++;
      } else {
        behind[i]++;
        waiting++;
      }
    }
    // Those that may wait: the longest waiting first, and one of them always, however many could not.
    for (let left = waiting > 0 ? Math.max(1, most - taken) : 0; left > 0 && waiting > 0; left--) {
      let first = -1;
      for (let i = 0; i < n; i++) if (asked[i] === 1 && draw[i] === 0 && behind[i] > 0 && (first < 0 || behind[i] > behind[first])) first = i;
      draw[first] = 1;
      taken++;
      waiting--;
    }
    this.drawnNow = taken;
    this.waiting = waiting;
  }

  /** Window `i` was drawn, with what this frame asked for it with. One asked for and not drawn is asked for again in the next frame. */
  drawn(i: number): void {
    this.held[i * 2] = this.now[i * 2];
    this.held[i * 2 + 1] = this.now[i * 2 + 1];
    this.known[i] = 1;
    this.behind[i] = 0;
    this.drawnAll++;
  }
}
