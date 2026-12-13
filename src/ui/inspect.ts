// The movement pass, wave 1 (Q28, answer A): the debug menu's inspector, its state and its graphs' ring. The tools a body's
// movement is looked at with, kept in the one panel the game has (`__debug.inspect`, drawn by src/ui/inspectPanel.ts):
//  - three draw channels, each a switch: the feet (their rays, how planted, the ankles' targets), the climbing (the lip, the
//    hands' grips, the holds) and the camera (its block test's ray and where it stopped), drawn by src/core/debugLines.ts;
//  - graphs of chosen values over the last seconds, written a frame at a time into the ring here (never Tweakpane's: its
//    monitors sample every 200 ms, and a pop that lasts two frames falls between its samples);
//  - slow motion, the simulation's own time scale from a tenth to whole (a tool's setting: no feel dial moves), and a frame
//    step: paused, the frame loop stops where it is (the last picture stays on the screen), and each step lets one frame run.
//
// Pure: nothing here touches the page or the scene. A frame writes into kept arrays and fields, and with everything off the
// frame loop reads one switch (`INSPECT.any`) and nothing else.

/** The inspector's switches and settings, read by the frame loop. (Its fractions start as fractions.) */
export const INSPECT = {
  /** The draw channels. */
  feet: false,
  climb: false,
  camera: false,
  /** Whether the graphs record a sample a frame. */
  graphs: false,
  /** Whether the top-out record listens for a climb up (src/player/topOutRecord.ts). */
  record: false,
  /** Any of the above: the one switch the frame loop reads before anything of the inspector's. */
  any: false,
  /** The simulation's time scale: each frame's step is this share of the real one (slow motion; 0.1 to 1). A tool's, never a feel dial. */
  scale: 0.5,
  /** Paused: the frame loop stops before the simulation (the last picture stays on the screen) until resumed or stepped. */
  paused: false,
  /** Frames still to run while paused (each step adds one). */
  steps: 0,
  /** How many seconds the graphs show. */
  window: 0.5,
};
INSPECT.scale = 1;
INSPECT.window = 5;

/** The slow motion's least scale. */
export const SLOW_LEAST = 0.1;

/** `any` worked out again from the switches (whenever one is flipped; never in a frame). */
export function inspectAny(): void {
  INSPECT.any = INSPECT.feet || INSPECT.climb || INSPECT.camera || INSPECT.graphs || INSPECT.record;
}

/** The time scale set (held to 0.1 to 1; anything not a number is whole). */
export function setSlowMotion(scale: number): void {
  INSPECT.scale = Number.isFinite(scale) ? Math.min(1, Math.max(SLOW_LEAST, scale)) : 1;
}

/**
 * The values a graph can show, by index into `GRAPH_VALUES`: what the frame loop writes each frame while the graphs record.
 * Each with its unit and a range its graph starts from (widened to what it shows).
 */
export const GRAPH_SOURCES: readonly { id: string; label: string; unit: string; lo: number; hi: number }[] = Object.freeze([
  { id: 'frame', label: 'frame time', unit: 'ms', lo: 0, hi: 34 },
  { id: 'step', label: 'simulated step', unit: 'ms', lo: 0, hi: 34 },
  { id: 'speed', label: 'body speed (across)', unit: 'm/s', lo: 0, hi: 8 },
  { id: 'feetW', label: 'feet placement weight', unit: '', lo: 0, hi: 1 },
  { id: 'drop', label: 'hips drop (feet)', unit: 'm', lo: 0, hi: 0.3 },
  { id: 'hipsW', label: 'hips on their line', unit: '', lo: 0, hi: 1 },
  { id: 'offset', label: 'climb line-up offset', unit: 'm', lo: 0, hi: 0.5 },
  { id: 'keep', label: "climb line-up kept (standKeep)", unit: '', lo: 0, hi: 1 },
  { id: 'crouch', label: 'crouch clip weight', unit: '', lo: 0, hi: 1 },
  { id: 'camLag', label: 'climb camera lag', unit: 'm', lo: 0, hi: 0.5 },
  { id: 'pelvis', label: 'drawn pelvis over feet', unit: 'm', lo: 0, hi: 1.2 },
  { id: 'pelvisV', label: 'drawn pelvis speed', unit: 'm/s', lo: 0, hi: 8 },
  { id: 'camV', label: 'camera speed', unit: 'm/s', lo: 0, hi: 8 },
  { id: 'camDist', label: 'camera distance', unit: 'm', lo: 0, hi: 6 },
]);
/** Each source's index, by its id. */
export const GV = Object.freeze(
  GRAPH_SOURCES.reduce(
    (acc, s, i) => {
      acc[s.id] = i;
      return acc;
    },
    {} as Record<string, number>,
  ),
);
/** This frame's value of every source, written by the frame loop while the graphs record. */
export const GRAPH_VALUES = new Float64Array(GRAPH_SOURCES.length);

/** How many graphs at once. */
export const GRAPH_LINES = 4;
/** How many frames the ring holds: ten seconds at 240 a second and more. */
export const GRAPH_RING = 4096;

/**
 * The graphs' ring: the frames' real times and, for each of the `GRAPH_LINES` picks, its source's value, one sample a frame.
 * A pick changed starts its line afresh (the samples before it were another value's).
 */
export class GraphRing {
  /** Which source each line shows (-1: none). */
  readonly picks = new Int32Array(GRAPH_LINES);
  /** The samples' real times (seconds, the ring's own clock) and the lines' values. */
  readonly t = new Float64Array(GRAPH_RING);
  readonly v: Float64Array[] = [];
  /** Where the next sample goes, and how many stand (to `GRAPH_RING`). */
  head = 0;
  count = 0;
  /** The ring's clock, seconds: the real time gone while it recorded. (A fraction.) */
  clock = 0.5;
  /** The frame's real step, seconds, written before `push`. (A fraction.) */
  dt = 0.5;
  /** Samples written since made, so a drawer redraws only what changed. */
  written = 0;
  constructor() {
    for (let i = 0; i < GRAPH_LINES; i++) this.v.push(new Float64Array(GRAPH_RING));
    this.picks.fill(-1);
    this.picks[0] = GV.frame;
    this.clock = 0;
    this.dt = 0;
  }
  /** A line shows another source (or none, -1): its old samples are let go. */
  pick(line: number, source: number): void {
    if (line < 0 || line >= GRAPH_LINES) return;
    this.picks[line] = source >= 0 && source < GRAPH_SOURCES.length ? source : -1;
    this.v[line].fill(Number.NaN);
  }
  /** Everything let go. */
  clear(): void {
    this.head = 0;
    this.count = 0;
    this.clock = 0;
    for (let i = 0; i < GRAPH_LINES; i++) this.v[i].fill(Number.NaN);
  }
  /** One frame's sample: the clock moved on by `dt`, and each line's source's value from `GRAPH_VALUES`. */
  push(): void {
    const h = this.head;
    this.clock += this.dt;
    this.t[h] = this.clock;
    for (let i = 0; i < GRAPH_LINES; i++) {
      const s = this.picks[i];
      this.v[i][h] = s >= 0 ? GRAPH_VALUES[s] : Number.NaN;
    }
    this.head = h + 1 === GRAPH_RING ? 0 : h + 1;
    if (this.count < GRAPH_RING) this.count++;
    this.written++;
  }
}

/** The one ring the game's frame loop writes and the panel reads. */
export const GRAPHS = new GraphRing();
