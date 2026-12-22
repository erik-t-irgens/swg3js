// The movement panel (`__debug.moveTools`, and the debug menu's sliders when it is picked): the tools for looking at how the
// body moves, none of which changes how it does: the play clock -- slow motion, the hold and the step (src/core/playClock.ts) --
// the record of a climb up from a hang (src/player/topOutRecord.ts), whose list of climbs and two buttons are the panel's other
// page (src/ui/topOutList.ts), the lines over the picture (src/ui/moveLines.ts) and the graphs (src/ui/moveGraphs.ts).
//
// Every tool works with the menu shut: the clock has keys of its own, and while anything here is on and the menu is shut one
// small line on the screen says what (`toolWords`, src/ui/toolsLine.ts).
//
// Pure: the page, the keys' names and the world's say on whether play may be held are the game's, handed in as
// `MOVE_TOOLS_HOST`, so a node test moves every dial through its real setter.
import { PLAY, PLAY_SLOWEST } from '../core/playClock.ts';
import type { ChoiceDial, DialGroup, DialSet, NumberDial } from '../ui/dials.ts';
import { allDials, readDials, resetDials } from '../ui/dials.ts';
import { GRAPH_MOST, GRAPH_NAMES, GRAPH_TUNE, SLOTS } from '../ui/moveGraphs.ts';
import { CHANNELS, KINDS, PEN, type Channel } from '../ui/moveLines.ts';
import { MOVE_VIEW } from '../ui/moveView.ts';
import { TOP_OUT_LEAD, TOP_OUT_ROWS } from './topOutRecord.ts';
import { TOP_OUT } from './topOutTap.ts';

/** What the panel asks of the game. */
export const MOVE_TOOLS_HOST = {
  /** Why play may not be slowed or held now, in words, '' for nothing (`playBar`). */
  bar: (): string => '',
  /** The key an action is on, as the page names it. */
  key: (action: 'playHold' | 'playStep' | 'playSlow'): string => action,
};

/** Refused, in words, or nothing. */
function refused(): string[] {
  const why = MOVE_TOOLS_HOST.bar();
  return why ? [`not now: ${why}`] : [];
}

/** Slow motion on or off; off is never refused. */
export function setSlowMotion(on: boolean): string[] {
  const no = on ? refused() : [];
  return no.length ? no : PLAY.slowMotion(on);
}

/** Play held or let go; letting go is never refused. */
export function setHold(on: boolean): string[] {
  const no = on ? refused() : [];
  if (no.length) return no;
  if (on) PLAY.hold();
  else PLAY.letGo();
  return [];
}

/** One frame more and held again (with play running, held from this frame on). */
export function askStep(): string[] {
  const no = refused();
  if (no.length) return no;
  PLAY.step();
  return [];
}

/** The record turned on or off. */
export function setTopOuts(on: boolean): string[] {
  TOP_OUT.set(on);
  return [];
}

const FULL = 'full speed';
const SLOW = 'slow motion';
const RUNNING = 'running';
const HELD = 'held';
const ONE_FRAME = 'one frame';
const DISPLAY = "the display's";
const SIXTIETH = '1/60 s';

const playAt: ChoiceDial = {
  kind: 'choice',
  key: 'slow',
  label: 'Play at',
  note: 'Slow motion on and off (the numeric pad\'s 7). Always full speed after a reload or a journey. The clouds, the weather\'s schedule, flickering lamps, shuttles, music and your own look do not slow; footsteps come at the slowed time and at their real pitch. The physics steps in whole sixtieths of play, so at a tenth it takes one step in about 24 frames of a 144 Hz display. Record a climb at full speed.',
  choices: [FULL, SLOW],
  get: () => (PLAY.slowed ? SLOW : FULL),
  set: (v) => setSlowMotion(v === SLOW),
  line: false,
};

const speed: NumberDial = {
  kind: 'number',
  key: 'tune.speed',
  label: 'Slow motion',
  note: "How fast slow motion plays, a share of full speed: a tenth to one. It takes hold at once while slow motion is on. Starts at a quarter, where a fault of two or three frames is long enough to see. At a tenth on a 144 Hz display play goes in steps of 0.7 ms, and three things there are not as they are at full speed: a slow walk does not start from a standstill (run first), a step down off a top may miss the lip under it, and over stairs the hips stand up to a centimetre and a half otherwise.",
  min: PLAY_SLOWEST,
  max: 1,
  step: 0.05,
  unit: 'of full',
  get: () => PLAY.slow,
  set: (v) => PLAY.setSlow(v),
};

const hold: ChoiceDial = {
  kind: 'choice',
  key: 'hold',
  label: 'Play is',
  note: 'Held, no frame is made: the last picture stays up, and the menu still works (the numeric pad\'s 8). A key of play pressed meanwhile, or only tapped, counts as down for the next frame; the mouse is not kept. Refused with a server or another player about, and let go of by a death or a journey.',
  choices: [RUNNING, HELD],
  get: () => (PLAY.held ? HELD : RUNNING),
  set: (v) => setHold(v === HELD),
  line: false,
};

const step: ChoiceDial = {
  kind: 'choice',
  key: 'step',
  label: 'Step',
  note: 'One frame of play, then held again (the numeric pad\'s 9). With play running it holds it first.',
  choices: [ONE_FRAME],
  get: () => '',
  set: (v) => (v === ONE_FRAME ? askStep() : []),
  line: false,
};

const stepLength: ChoiceDial = {
  kind: 'choice',
  key: 'tune.step',
  label: 'Length of a step',
  note: "The display's: as long as the frame it is let through on really was, at the speed play is set to, which is what the eye sees in play. 1/60 s: one of the physics' own steps, whatever the display and the speed.",
  choices: [DISPLAY, SIXTIETH],
  get: () => (PLAY.sixtieth ? SIXTIETH : DISPLAY),
  set: (v) => {
    PLAY.sixtieth = v === SIXTIETH;
    return [];
  },
};

const record: ChoiceDial = {
  kind: 'choice',
  key: 'tune.record',
  label: 'Record top-outs',
  note: `While on, every climb up from a hang is recorded by itself, a row a frame, from ${TOP_OUT_LEAD} s before it begins until the hips have settled after it (their own clocks, read off the feet's sliders). The last three are kept: say of one that it jittered or was smooth on the Top-outs page here, and it is saved to your Downloads. A climb of more than ${TOP_OUT_ROWS} frames is cut short and says so. It takes ${Math.round(TOP_OUT.bytes / 1e6)} MB from when it is first turned on.`,
  choices: ['off', 'on'],
  get: () => (TOP_OUT.on ? 'on' : 'off'),
  set: (v) => setTopOuts(v === 'on'),
};

/** A channel of lines, off and on, and what it draws of what it can. */
function channelDials(channel: Channel, label: string, what: string): ChoiceDial[] {
  const i = CHANNELS.indexOf(channel);
  return [
    {
      kind: 'choice',
      key: `tune.${channel}`,
      label,
      note: what,
      choices: ['off', 'on'],
      get: () => (MOVE_VIEW.lines.shown[i] ? 'on' : 'off'),
      set: (v) => {
        MOVE_VIEW.setChannel(channel, v === 'on');
        return [];
      },
    },
    {
      kind: 'choice',
      key: `tune.${channel}Shows`,
      label: `${label} shows`,
      note: 'All of it, or one kind by itself when the picture is too full to read.',
      choices: KINDS[channel],
      get: () => KINDS[channel][MOVE_VIEW.lines.kind[i]],
      set: (v) => {
        MOVE_VIEW.lines.kind[i] = Math.max(0, KINDS[channel].indexOf(v));
        MOVE_VIEW.changed();
        return [];
      },
    },
  ];
}

const lineWidth: NumberDial = {
  kind: 'number',
  key: 'tune.lineWidth',
  label: 'Line width',
  note: "How thick a line and a graph's trace are drawn. Starts at the width of the display's own hairlines.",
  min: 0.5,
  max: 6,
  step: 0.5,
  unit: 'px',
  get: () => PEN[0],
  set: (v) => {
    PEN[0] = Math.min(6, Math.max(0.5, v));
    MOVE_VIEW.changed();
    return [];
  },
};

const graphs: ChoiceDial = {
  kind: 'choice',
  key: 'tune.graphs',
  label: 'Graphs',
  note: `Up to ${SLOTS} at the bottom left, of the last seconds of play. Every number is kept every frame while they are on, shown or not. A jump of a single frame always shows, as a line up and down. Turned on while play is held, they begin with the next frame.`,
  choices: ['off', 'on'],
  get: () => (MOVE_VIEW.graphs.on ? 'on' : 'off'),
  set: (v) => {
    MOVE_VIEW.setGraphs(v === 'on');
    return [];
  },
};

const GRAPH_NOTE =
  "Hip height: the hips over the ground the body stands on. Foot slip: how fast a foot goes over the floor while its clip has it down, nothing while it swings. Leg stretch: hip to ankle against the whole leg. Knee angle: 180 is straight. Ankle pitch: the sole, heel to ball, up is toes up. Capsule to hips: from the middle of the body the engine moves to the hips you see. Drawn height: the figure's root in the world. Hand to lip: the grip from the line the hands go on, while a ledge is held. Frame time: from the frame report, whose own frames are kept longer while it shows.";

/** Which graph stands in a place, from the top down. */
function graphDial(slot: number): ChoiceDial {
  return {
    kind: 'choice',
    key: `tune.graph${slot + 1}`,
    label: `Graph ${slot + 1}`,
    note: slot === 0 ? GRAPH_NOTE : `The one ${slot + 1 === SLOTS ? 'at the bottom' : 'under it'}: any of the same, told at Graph 1.`,
    choices: GRAPH_NAMES,
    get: () => GRAPH_NAMES[MOVE_VIEW.graphs.slots[slot]],
    set: (v) => {
      MOVE_VIEW.graphs.show(slot, v);
      MOVE_VIEW.changed();
      return [];
    },
  };
}

/** One of the graphs' own numbers. */
function graphNumber(k: 'seconds' | 'width' | 'height', key: string, label: string, note: string, min: number, step: number, unit: string): NumberDial {
  return {
    kind: 'number',
    key: `tune.${key}`,
    label,
    note,
    min,
    max: GRAPH_MOST[k],
    step,
    unit,
    get: () => GRAPH_TUNE[k],
    set: (v) => {
      GRAPH_TUNE[k] = Math.min(GRAPH_MOST[k], Math.max(min, k === 'seconds' ? v : Math.round(v)));
      MOVE_VIEW.changed();
      return [];
    },
  };
}

export const MOVE_TOOLS_GROUPS: DialGroup[] = [
  {
    title: 'Time: slow motion, hold and step',
    note: 'For looking at how the body moves. None of it changes how it does.',
    dials: [playAt, speed, hold, step, stepLength],
  },
  {
    title: 'The climb up from a hang, recorded',
    note: 'Turn it on, climb, then open the Top-outs page.',
    dials: [record],
  },
  {
    title: 'Lines over the picture',
    note: 'What the game worked out in the frame you see, drawn where it is, through walls. A diamond is where something is asked to be, a cross where it is drawn. Green: a ray that met something. Red: one that met nothing. Blue: asked for. White: drawn. Orange: held, or eased.',
    dials: [
      ...channelDials('feet', 'Feet', 'The rays the feet were placed by and the ground each met; each foot and its sole as drawn, and where its clip had its ankle; the place a planted foot is held at; each leg and how far it could reach; the ground the hips stand over, as found and eased.'),
      ...channelDials('climb', 'Climb', "The lip held and the way it faces; each hand's place against its drawn grip; the feet on the wall; the body the engine moves and the line from it to the hips; the body's spheres (red: still in something) and their push; the way a move takes the body. All but the body and its line only while a ledge or a wall is held."),
      ...channelDials('camera', 'Camera', 'The place it follows, bare and eased; the point it looks at; its ray to where it stands, and on to where it was asked to stand when something held it in. The ray runs away from your eye, so the words beside it say what it cannot show.'),
      lineWidth,
    ],
  },
  {
    title: 'Graphs',
    note: 'Of a pair, the left is blue and the right orange. The scale widens at once and narrows after a second.',
    dials: [
      graphs,
      ...Array.from({ length: SLOTS }, (_, i) => graphDial(i)),
      graphNumber('seconds', 'graphSeconds', 'Seconds', "How much of play a graph shows, in play's own seconds (a slowed one is longer on the wall). Starts at four: a whole climb up and what follows it.", 1, 0.5, 's'),
      graphNumber('width', 'graphWidth', 'Width', 'How wide a graph is. The wider, the fewer frames share a column of pixels.', 160, 20, 'px'),
      graphNumber('height', 'graphHeight', 'Height', 'How high a graph is: the higher, the finer its scale can be read.', 40, 10, 'px'),
    ],
  },
];

export const MOVE_TOOLS_DIALS: DialSet = { helper: 'moveTools', groups: MOVE_TOOLS_GROUPS, shipped: readDials(MOVE_TOOLS_GROUPS) };

/** The dials `__debug.moveTools` has, or null: what the debug menu asks as a helper is picked. */
export function moveToolsDialsFor(helper: string): DialSet | null {
  return helper === 'moveTools' ? MOVE_TOOLS_DIALS : null;
}

/** What each tool says on the screen's one line while it is on, '' while it is off. */
export const TOOL_WORDS: (() => string)[] = [
  () => (PLAY.held ? `Held: ${MOVE_TOOLS_HOST.key('playStep')} one frame, ${MOVE_TOOLS_HOST.key('playHold')} lets go` : ''),
  () => (PLAY.slowed ? `Slow motion ${Number(PLAY.rate.toFixed(2))}: ${MOVE_TOOLS_HOST.key('playSlow')} full speed` : ''),
  () => (TOP_OUT.on ? 'Recording top-outs' : ''),
  () => (MOVE_VIEW.lines.on ? `Lines: ${CHANNELS.filter((_, i) => MOVE_VIEW.lines.shown[i]).join(', ')}` : ''),
  () => (MOVE_VIEW.graphs.on ? 'Graphs' : ''),
];

/** The screen's line: every tool that is on, or '' with none. */
export function toolWords(): string {
  return TOOL_WORDS.map((w) => w()).filter(Boolean).join(' · ');
}

/** What `__debug.moveTools` takes. `tune` is the sliders' own line. */
export interface MoveToolsOptions {
  tune?: Record<string, number | string>;
  slow?: boolean;
  hold?: boolean;
  step?: boolean;
  reset?: boolean;
}

/** Each of a line's settings through its dial's own setter, a word the dial does not know refused. */
function tune(o: Record<string, unknown>): string[] {
  const words: string[] = [];
  for (const [k, v] of Object.entries(o)) {
    const d = allDials(MOVE_TOOLS_DIALS).find((x) => x.key === `tune.${k}`);
    if (!d) words.push(`no setting named ${k}`);
    else if (d.kind === 'number') words.push(...(typeof v === 'number' ? d.set(v) : [`${k} is a number`]));
    else if (typeof v === 'string' && d.choices.includes(v)) words.push(...d.set(v));
    else words.push(`${k} is one of: ${d.choices.join(', ')}`);
  }
  return words;
}

/** `__debug.moveTools`: what is asked done, then what stands. */
export function moveTools(o: MoveToolsOptions = {}): Record<string, unknown> {
  const words: string[] = [];
  if (o.reset) {
    PLAY.reset();
    words.push(...resetDials(MOVE_TOOLS_DIALS));
  }
  if (o.tune) words.push(...tune(o.tune));
  if (typeof o.slow === 'boolean') words.push(...setSlowMotion(o.slow));
  if (typeof o.hold === 'boolean') words.push(...setHold(o.hold));
  if (o.step) words.push(...askStep());
  return {
    ...(words.length ? { words } : {}),
    speed: PLAY.rate,
    slowMotion: PLAY.slow,
    held: PLAY.held,
    step: PLAY.sixtieth ? SIXTIETH : DISPLAY,
    mayHold: MOVE_TOOLS_HOST.bar() || 'yes',
    record: {
      on: TOP_OUT.on,
      recording: TOP_OUT.recording,
      columns: TOP_OUT.width,
      megabytes: TOP_OUT.ready ? Number((TOP_OUT.bytes / 1e6).toFixed(1)) : 0,
      climbs: TOP_OUT.list().map((r) => ({ number: r.number, seconds: Number(TOP_OUT.seconds(r).toFixed(2)), rows: r.rows, cut: r.cut, ended: r.ended, said: r.word || null, moments: TOP_OUT.moments(r).map((m) => `${m.name}: row ${m.row}, ${m.t.toFixed(3)} s`) })),
    },
    lines: {
      on: CHANNELS.filter((_, i) => MOVE_VIEW.lines.shown[i]),
      drawn: MOVE_VIEW.lines.strokes + MOVE_VIEW.lines.marks + MOVE_VIEW.lines.balls,
      dropped: MOVE_VIEW.lines.dropped,
      droppedMost: MOVE_VIEW.lines.droppedMost,
    },
    graphs: {
      on: MOVE_VIEW.graphs.on,
      shown: [...MOVE_VIEW.graphs.slots].filter((g) => g > 0).map((g) => GRAPH_NAMES[g]),
      frames: MOVE_VIEW.graphs.filled,
      megabytes: Number((MOVE_VIEW.graphs.bytes / 1e6).toFixed(1)),
    },
  };
}
