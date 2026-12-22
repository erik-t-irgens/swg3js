// The play clock: how fast play runs, whether it is held, and the one frame a step lets through. The game loop
// (`App.run`, src/main.ts) clamps the display's interval first and then multiplies it once by `rate`; at 1 the product
// is the clamped number itself, to the bit, so a game nobody slowed is the game it always was.
//
// Slow motion scales the step and nothing else: the frames come as fast as ever, each a smaller piece of play, and the
// physics goes on in whole sixtieths, fewer of them. What reads the real interval or the wall clock does not slow (the
// mouse's look, the music, the clouds, the weather's schedule, the lamps' flicker, a shuttle's timetable).
//
// The hold makes no frame at all: the loop leaves before anything of it runs, the last picture stays up, and nothing is
// ever handed a step of nought. A press of play's own keys made meanwhile waits for the next frame that runs, which finds the
// key down even if it is up again by then (a jump tapped while held is a jump on the next step); the hold's own keys and the
// debug menu's are taken at once; the mouse's travel and the wheel are dropped.
//
// Pure: numbers in kept fields and no page, so node runs it as it stands. Nothing here allocates in a frame.

/** The slowest play may run: a tenth. */
export const PLAY_SLOWEST = 0.1;
/** Where the slider starts: a quarter, so a fault of two or three frames is long enough to be looked at. */
export const PLAY_SLOW_START = 0.25;
/** The other length a step may have: one of the physics' own steps, whatever the speed. */
export const PLAY_SIXTIETH = 1 / 60;

/** The keys the hold reads for itself. */
export type PlayKey = 'playHold' | 'playStep' | 'playSlow' | 'debugMenu';

/** The little of the input the hold needs (`Input`). */
export interface PlayInput {
  /** This frame's press of an action, taken: nothing later sees it. */
  takePress(action: PlayKey): boolean;
  dropPresses(): void;
  /** Every press still there whose key is up again kept as down for the next frame that runs. */
  keepTaps(): void;
  mouseDX: number;
  mouseDY: number;
  wheel: number;
}

export class PlayClock {
  /** What the frame's step is multiplied by. (Begun as a fraction, so the field holds one without making a number.) */
  rate = 0.5;
  /** The speed slow motion plays at: the slider's. */
  slow = 0.5;
  /** Play is held: no frame is made. */
  held = false;
  /** Steps asked for and not yet made, each one frame. */
  steps = 0;
  /** The frame running now was let through by a step. */
  stepped = false;
  /** A step is 1/60 s of play, not the display's own last interval. */
  sixtieth = false;
  /** The debug menu's key was pressed in this held frame (the loop opens it, since its own line is not reached). */
  menuKey = false;
  /** Something above was turned on or off (an event: the held line on the screen is written then, never in a frame). */
  onChange: () => void = () => {};

  constructor() {
    this.rate = 1;
    this.slow = PLAY_SLOW_START;
  }

  /** Whether play is slowed or held: while it is, the loop asks each frame whether it still may be (`playBar`). */
  get on(): boolean {
    return this.held || this.rate !== 1;
  }

  get slowed(): boolean {
    return this.rate !== 1;
  }

  /** The slider: the speed slow motion plays at, taken at once while it is on. */
  setSlow(v: number): string[] {
    if (!Number.isFinite(v)) return ['the speed is a number from 0.1 to 1'];
    const held = Math.min(1, Math.max(PLAY_SLOWEST, v));
    this.slow = held;
    if (this.rate !== 1) this.rate = held;
    this.onChange();
    return held === v ? [] : [`the speed is held to ${PLAY_SLOWEST} to 1`];
  }

  /** Slow motion on (the slider's speed) or off (full speed). */
  slowMotion(on: boolean): string[] {
    if (on && this.slow === 1) return ['the slow-motion slider stands at full speed: move it under 1 first'];
    this.rate = on ? this.slow : 1;
    this.onChange();
    return [];
  }

  /** Hold play from the next frame on. */
  hold(): void {
    if (this.held) return;
    this.held = true;
    this.steps = 0;
    this.stepped = false;
    this.onChange();
  }

  /** Let go: the next frame is an ordinary one, of the display's own interval. */
  letGo(): void {
    if (!this.held) return;
    this.held = false;
    this.steps = 0;
    this.stepped = false;
    this.onChange();
  }

  /** One frame more, then held again. With play running it holds first, so the frame it was pressed in is that frame. */
  step(): void {
    if (this.held) this.steps++;
    else this.hold();
  }

  /** Full speed and nothing held: every way out of the world, and a server or another player about. */
  reset(): void {
    this.held = false;
    this.steps = 0;
    this.stepped = false;
    this.rate = 1;
    this.onChange();
  }

  /**
   * A frame while held: its own keys read, then whether this frame runs after all (true: let go, or a step asked) or the
   * picture stays (false). `menuOpen` is the Escape menu, which has the keys then, so a press made in it is not play's.
   * `timed` is whether the display's interval has any length: a frame of none makes no step, which waits for the next.
   */
  through(input: PlayInput, menuOpen: boolean, timed: boolean): boolean {
    const runs = this.asked(input, menuOpen, timed);
    // (Every held frame, so what lets go between two of them -- the panel's button, a server coming -- finds the taps kept too.)
    input.keepTaps();
    return runs;
  }

  /** The hold's own keys taken, and whether this frame runs. */
  private asked(input: PlayInput, menuOpen: boolean, timed: boolean): boolean {
    this.stepped = false;
    this.menuKey = false;
    input.mouseDX = 0;
    input.mouseDY = 0;
    input.wheel = 0;
    if (menuOpen) input.dropPresses();
    else {
      if (input.takePress('playHold')) {
        this.letGo();
        return timed;
      }
      if (input.takePress('playSlow')) this.slowMotion(this.rate === 1);
      if (input.takePress('playStep')) this.steps++;
    }
    if (this.steps > 0 && timed) {
      this.steps--;
      this.stepped = true;
      return true;
    }
    if (input.takePress('debugMenu')) this.menuKey = true;
    return false;
  }
}

/** The game's one play clock. It starts at full speed with every page, and no pin or saved number changes that. */
export const PLAY = new PlayClock();

/**
 * What forbids slow motion and the hold now, in words, or '' for nothing: a server or another player about (its clock and
 * its people go on whatever this browser does), the player down, or no world to stand still in (a journey, a loading
 * curtain, the select screen). Asked before either is taken, and every frame while one is on.
 */
export function playBar(server: boolean, peers: boolean, dying: boolean, away: boolean): string {
  if (server) return 'a server is connected, and its clock goes on for everybody';
  if (peers) return 'another player is about';
  if (dying) return 'you are down';
  if (away) return 'you are between worlds';
  return '';
}
