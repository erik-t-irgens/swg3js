// The movement tools that draw, together: the lines (src/ui/moveLines.ts), the graphs (src/ui/moveGraphs.ts) and their words
// (src/ui/moveWords.ts), over one look a frame at what the game kept of it (src/player/moveSight.ts).
//
// The game's loop asks `on` and, with any of it on, calls `frame` once after the picture is drawn and `draw` on the interface's
// overlay; `idle` where the overlay draws nothing. With all of it off a frame asks one question, and the lines' pools, the graphs'
// ring and the words are not made until one is first turned on. A tool turned on while play is held is drawn over the picture that
// stands: the game looks and draws once more.
//
// Pure: the canvas, the page and the frame report's ring are handed in.
import { MoveSight, type SightBody } from '../player/moveSight.ts';
import { MoveGraphs, type FrameTimes } from './moveGraphs.ts';
import { MoveLines, type Channel, type PathOverlay, type SeenBy } from './moveLines.ts';

/** The words, as this file hands them on (`MoveWords`, which needs a page). */
interface Words {
  make(): void;
  show(lines: MoveLines, graphs: MoveGraphs): void;
  idle(): void;
}
interface Overlay extends PathOverlay {
  readonly w: number;
  readonly h: number;
}

export class MoveView {
  /** Whether any of it is on. */
  on = false;
  /** Seconds of play the frame looked at was. */
  dt = 0.5;
  readonly sight = new MoveSight();
  readonly lines = new MoveLines();
  readonly graphs = new MoveGraphs();
  words: Words | null = null;
  /** Told when any of it is turned on, off or changed. */
  onChange: () => void = () => {};

  constructor() {
    this.dt = 0;
  }

  /** A channel of lines turned on or off. */
  setChannel(channel: Channel, on: boolean): void {
    this.lines.set(channel, on);
    this.changed();
  }

  /** The graphs turned on or off. */
  setGraphs(on: boolean): void {
    this.graphs.set(on);
    this.changed();
  }

  /** Something a frame draws has changed: said to whoever listens, and the words made the first time there are any. */
  changed(): void {
    this.on = this.lines.on || this.graphs.on;
    if (this.on) this.words?.make();
    else this.words?.idle();
    this.onChange();
  }

  /** The frame just drawn looked at, and its numbers kept for the graphs. */
  frame(p: SightBody, cam: Parameters<MoveSight['read']>[1]): void {
    this.sight.read(p, cam);
    if (!this.graphs.on) return;
    this.graphs.dt = this.dt;
    this.graphs.keep(this.sight);
  }

  /** What was looked at drawn on the overlay, through the camera the picture was drawn with. */
  draw(o: Overlay, cam: SeenBy, frames: FrameTimes): void {
    if (this.lines.on) {
      this.lines.look(cam, o.w, o.h);
      this.lines.build(this.sight);
      this.lines.draw(o);
    }
    if (this.graphs.on) this.graphs.draw(o, o.h, frames);
    this.words?.show(this.lines, this.graphs);
  }

  /** Nothing is drawn this frame. */
  idle(): void {
    this.words?.idle();
  }
}

/** The game's own. */
export const MOVE_VIEW = new MoveView();
