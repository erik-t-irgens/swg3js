// Which lamps' shadow maps a frame draws again.
//
// A lamp's map holds what it held until something in its light has moved, come or gone, or the lamp itself has: drawn again before that it
// would come out the same, and a map is the dearest thing a lamp has (six faces, each a walk over the whole scene). So each frame every lamp
// is asked for with a number standing for all that its map would show (`lampThings.ts`), and its map is drawn where that number is not the one
// it was last drawn with. A lamp none of whose light is in the picture waits, and is drawn in the very frame it comes into it.
//
// Where several ask in one frame they may take turns: `late` is how many frames a map may stand behind what it shows. At nought every map is
// drawn in the frame its things move and the picture is the one drawn with no rule at all. Above it each frame draws its share of those that
// ask, the longest waiting first, so that none waits longer; a lamp alone never waits, nor one that has itself changed or has just come
// into the picture.
//
// It knows lamps by number and nothing of how a map is drawn: windows in one sheet can be asked of it as single maps are.
//
// A frame makes nothing: only a lamp's place in the row crosses its calls. Rule for this file (node runs it with type stripping): no enum, no namespace,
// no constructor parameter properties.

/** The second number of a map drawn with things nobody counted. */
const MOVED = 0x5bd1e995;

export class ShadowTurns {
  /** 1 for each lamp whose map is to be drawn this frame, after `settle`. */
  readonly draw: Uint8Array;
  /** Maps drawn and maps left as they were, all told, for the console. */
  drawnAll = 0;
  keptAll = 0;
  /** What each map was last drawn with, and whether it was at all. */
  private readonly held: Int32Array;
  private readonly known: Uint8Array;
  /** What it would show now; 0 not in the picture, 1 asked for, 2 asked for as it comes into the picture, where nothing may be late. */
  private readonly now: Int32Array;
  private readonly asked: Uint8Array;
  /** How many frames its map has stood behind, and whether it was in the picture the last time it was asked about. */
  private readonly behind: Int32Array;
  private readonly inView: Uint8Array;
  /** How many times a lamp was said to have moved with no number for it: each is unlike every other. */
  private moves = 0;

  constructor(places: number) {
    this.draw = new Uint8Array(places);
    this.held = new Int32Array(places * 2);
    this.known = new Uint8Array(places);
    this.now = new Int32Array(places * 2);
    this.asked = new Uint8Array(places);
    this.behind = new Int32Array(places);
    this.inView = new Uint8Array(places);
  }

  /** A lamp's map shows nothing that can be relied on: another lamp has its place, or something else drew into it. */
  forget(i: number): void {
    this.known[i] = 0;
    this.behind[i] = 0;
  }

  /** Lamp `i` is out of the picture this frame. */
  unseen(i: number): void {
    this.asked[i] = 0;
    this.draw[i] = 0;
    this.inView[i] = 0;
  }

  /** Lamp `i` is in the picture: its two numbers in `sums` stand for what its map would show, and `itself` says that the lamp is not as it was. */
  ask(i: number, sums: Int32Array, itself: boolean): void {
    this.now[i * 2] = sums[i * 2];
    this.now[i * 2 + 1] = sums[i * 2 + 1];
    this.seen(i, itself);
  }

  /** Lamp `i` is in the picture and something in its light has moved, however else it stands there. What its map is then drawn with is not known, so it is drawn once more when all is still. */
  askMoved(i: number, itself: boolean): void {
    this.moves = (this.moves + 1) | 0;
    this.now[i * 2] = this.moves;
    this.now[i * 2 + 1] = MOVED;
    this.seen(i, itself);
  }

  private seen(i: number, itself: boolean): void {
    if (itself) this.forget(i);
    this.asked[i] = this.inView[i] === 0 ? 2 : 1;
    this.inView[i] = 1;
  }

  /** The frame's lamps, the first `n`, have all been asked for or called unseen: `draw` says which are drawn, none more than `late` frames behind. */
  settle(n: number, late: number): void {
    const { draw, held, known, now, asked, behind } = this;
    let waiting = 0;
    let taken = 0;
    for (let i = 0; i < n; i++) {
      draw[i] = 0;
      if (asked[i] === 0) continue;
      if (known[i] === 1 && held[i * 2] === now[i * 2] && held[i * 2 + 1] === now[i * 2 + 1]) {
        behind[i] = 0;
        this.keptAll++;
        continue;
      }
      if (known[i] === 0 || asked[i] === 2 || behind[i] >= late) {
        draw[i] = 1;
        if (known[i] === 1 && asked[i] === 1) taken++;
      }
      if (known[i] === 1 && asked[i] === 1) waiting++;
    }
    // Those that may wait: a share of them each frame, the longest waiting first.
    for (let left = Math.ceil(waiting / (late + 1)) - taken; left > 0; left--) {
      let first = -1;
      for (let i = 0; i < n; i++) {
        if (asked[i] !== 1 || draw[i] === 1 || (held[i * 2] === now[i * 2] && held[i * 2 + 1] === now[i * 2 + 1])) continue;
        if (first < 0 || behind[i] > behind[first]) first = i;
      }
      if (first < 0) break;
      draw[first] = 1;
    }
    for (let i = 0; i < n; i++) {
      if (asked[i] !== 0 && draw[i] === 0 && !(held[i * 2] === now[i * 2] && held[i * 2 + 1] === now[i * 2 + 1])) behind[i]++;
    }
  }

  /** Lamp `i`'s map was drawn, with what this frame asked for it with. One asked for and not drawn is asked for again in the next frame. */
  drawn(i: number): void {
    this.held[i * 2] = this.now[i * 2];
    this.held[i * 2 + 1] = this.now[i * 2 + 1];
    this.known[i] = 1;
    this.behind[i] = 0;
    this.drawnAll++;
  }
}
