// The Interface page's own table, and the note that goes out when a key is rebound.
//
// Both belong to the Escape menu and both are re-exported from `menu.ts`, which is where anything
// that wants them looks. They sit here rather than in `menu.ts` for one reason: a plain node test
// checks every knob on the page against the setting it writes, and `menu.ts` cannot be imported by
// one (it reaches for `document`, and both it and `input.ts` declare fields in their constructor
// parameters, which node's type stripping will not take). Nothing in this file touches the page, so
// the test needs no browser at all.
import { HUD_LINES_RANGE, HUD_NEWS_RANGE, HUD_MAP_REACH, HUD_MAP_REACH_ABOARD, HUD_MINIMAP_RANGE, HUD_SCALE_RANGE, HUD_STRENGTH_RANGE, HUD_WORDS_DARK, type Settings } from '../core/settings.ts';
import { THEME_GROUPS, THEMES } from '../core/themes.ts';

/**
 * One control on a settings page. `choice` is a list whose values are words rather than numbers. `preset` is a list
 * of named sets of values (the volumetrics' Low to Ultra): it writes each value of the set chosen through the page's
 * own setter and stores nothing of its own, and which set the settings hold is worked out from them each time the
 * page is drawn (`presetOf`), Custom when none; its `key` is the switch it belongs to, for the greying alone.
 */
export interface Knob {
  key: keyof Settings;
  label: string;
  hint: string;
  kind: 'range' | 'toggle' | 'select' | 'choice' | 'preset';
  /** A preset row's sets, in the order shown. */
  presets?: readonly { name: string; label: string; values: Readonly<Partial<Record<keyof Settings, number | boolean | string>>> }[];
  /** A preset row's reading of the settings: the name of the set they hold, or one that is none of `presets` (Custom). */
  presetOf?: (s: Settings) => string;
  /** The words shown for a name `presetOf` answers that is none of the sets. */
  otherLabel?: string;
  /**
   * A preset drawn as a slider of its sets, in order, its readout the set's words or `otherLabel` (the quality tiers,
   * `qualityTiers.ts`), handed to the game whole (`Menu.onTier`); a plain preset is a list.
   */
  slider?: boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: number; label: string }[];
  /** A choice's words; those carrying a `group` are listed under that group's heading (the Colours switch's themes). */
  choices?: { value: string; label: string; group?: string }[];
  format?: (v: number) => string;
  /** Greyed while any of these is off; still usable, so a strength can be set before its toggle. */
  requires?: readonly (keyof Settings)[];
  /** A range whose top follows the settings (the Terrain shape detail's, by the shape window's side): `max` where absent. */
  maxOf?: (s: Settings) => number;
  /** A select whose change draws the page again, because another knob's bounds read it (`maxOf`). */
  redraws?: boolean;
  /** The setting follows the quality until it is moved, says so, and goes back with one press (`qualityStarts.ts`, `ownRows.ts`). */
  own?: true;
  /** Numbers a press away, as buttons beside such a row's slider. */
  quick?: readonly number[];
}

/**
 * The display. Every switch and every number the screen's own readouts have, in one page, because
 * they are all judged together and by eye. None of it is read from the game's own interface: the
 * whole look is ours, and so is every number here -- the scale's two ends, how many message lines
 * stand, and which of the four feedback switches start on. `__debug.hud({ ... })` moves the same
 * values from the console for anyone who would rather not open the menu, and a node test checks that
 * every one of them has a knob here and that the ends agree with the ranges that helper clamps to.
 */
export const INTERFACE: { title: string; knobs: readonly Knob[] }[] = [
  {
    title: 'Colours',
    knobs: [
      { key: 'hudTheme', label: 'Colours', kind: 'choice', choices: THEMES.map((t) => ({ value: t.id, label: t.name, group: THEME_GROUPS.find((g) => g.id === t.group)?.label })), hint: "The whole interface's colours: the display, the menus, every panel, the map's marks and the loading screen's words, all at once and without a reload. Every theme keeps its words readable over a bright desert and a night sky, and keeps ready, caution and danger apart. Default is the colours as they always were. The world's own colours (the loading picture, the map pictures, the dyes) stay their own." },
    ],
  },
  {
    title: 'The display',
    knobs: [
      { key: 'hudLook', label: 'Which display', kind: 'choice', choices: [{ value: 'round', label: 'Round map on foot, an oval at the controls' }, { value: 'oval', label: 'The oval map everywhere' }, { value: 'compass', label: 'The compass as the map' }, { value: 'classic', label: 'Classic: the bars and the minimap' }], hint: 'A small map of light with your health, the Force and stamina round its rim, what you can do beside it and what you hold at the right. The three differ in how the map is held: seen from above, lying down in front of you, or low and wide with the horizon at its far edge. At the controls of anything it moves to the middle and your hull, speed and shields take the rim. Classic is the display as it was before, whose own switches are marked with its name below.' },
      { key: 'hudHolograms', label: 'Holograms', kind: 'toggle', hint: 'The real ground standing up on the map, and your ship, your target and what you hold shown as small models of light. They are drawn on a small surface of their own. Off, the map is its rings and marks, the slots are flat signs and no model is shown.' },
      { key: 'hudMapReach', label: 'Map reach on foot', kind: 'range', min: HUD_MAP_REACH.min, max: HUD_MAP_REACH.max, step: 50, format: (v) => `${v} m`, hint: 'How far from you the rim of the new map is while you are on your feet. Two hundred metres to begin with.' },
      { key: 'hudMapReachAboard', label: 'Map reach at the controls', kind: 'range', min: HUD_MAP_REACH_ABOARD.min, max: HUD_MAP_REACH_ABOARD.max, step: 100, format: (v) => `${v} m`, hint: 'The same in a ship or on anything that rides the ground; out in space it reaches twice as far. Nine hundred metres to begin with.' },
      { key: 'hudMapStrength', label: 'How strong the land is', kind: 'range', min: HUD_STRENGTH_RANGE.min, max: HUD_STRENGTH_RANGE.max, step: 0.05, format: (v) => `${v.toFixed(2)}×`, hint: 'How much the land on the new map stands out against the world behind it. What stands on the land keeps its own strength.' },
      { key: 'hudSightStrength', label: 'How strong the sights are', kind: 'range', min: HUD_STRENGTH_RANGE.min, max: HUD_STRENGTH_RANGE.max, step: 0.05, format: (v) => `${v.toFixed(2)}×`, hint: "The new display's sights, on foot and in flight, and the grapple's mark inside them. They are small and half see-through to begin with." },
      { key: 'hudSlotsAt', label: 'Where your abilities stand', kind: 'choice', choices: [{ value: 'beside', label: 'Beside the map' }, { value: 'middle', label: 'Bottom middle' }], hint: 'On foot, in the new display.' },
      { key: 'hudAurebesh', label: 'Aurebesh', kind: 'choice', choices: [{ value: 'under', label: 'Under the titles' }, { value: 'over', label: 'Over the titles' }, { value: 'none', label: 'None' }], hint: 'Titles in the new display, and those of the windows, carry themselves a second time in the Star Wars alphabet, for the look of it: the windows always under them, unless it is None. Nothing you have to read is ever in it alone: keys, numbers and warnings are always in plain letters.' },
      { key: 'hudMapHostiles', label: 'Danger on the map on foot', kind: 'toggle', hint: 'Whoever would attack you on sight, marked in red on the new map while you are on foot. Off to begin with. In a ship its map shows other ships whatever this says.' },
    ],
  },
  {
    title: 'Windows',
    knobs: [
      { key: 'hudWindows', label: 'How the windows look', kind: 'choice', choices: [{ value: 'glass', label: 'Dark glass with a curved edge' }, { value: 'classic', label: 'Plain panels' }], hint: 'Every window, the conversation, the emote wheel and the chat. Glass is drawn over the ground you are standing on; plain panels are the windows as they were.' },
      { key: 'hudWindowBlur', label: 'Soften the world behind them', kind: 'toggle', hint: 'While a window is open the world behind it goes dark and out of focus, which costs the graphics card a little each frame it is open. Off, it only goes dark. Behind Graphics and this page, the map, a journey, a trade, the garage and the other developer tools the world stays clear either way. With plain panels it does nothing.' },
      { key: 'hudWordsDark', label: 'Dark behind the chat and the wheel', kind: 'range', min: HUD_WORDS_DARK.min, max: HUD_WORDS_DARK.max, step: 0.02, format: (v) => `${Math.round(v * 100)} %`, hint: "How dark it is under the chat's log and the emote wheel's words, which stand over the world with no window round them. More is easier to read on bright ground and hides more of it. With plain panels it does nothing." },
    ],
  },
  {
    title: 'Size',
    knobs: [
      { key: 'hudScale', label: 'Display scale', kind: 'range', min: HUD_SCALE_RANGE.min, max: HUD_SCALE_RANGE.max, step: 0.05, format: (v) => `${v.toFixed(2)}×`, hint: 'How large everything on the screen is drawn, the reticle and its arcs with it. 1 is the size it was drawn at; the two ends are ours, and nothing should overlap or leave the screen at either of them.' },
      { key: 'hudDpr', label: 'Sharper hairlines', kind: 'select', options: [{ value: 1, label: 'One dot per screen pixel' }, { value: 2, label: 'Two (sharper, dearer)' }], hint: 'How many dots the overlay draws for each pixel of the screen. One is cheap and is where it starts; two sharpens every thin line on a dense screen and gives the browser four times as many dots to clear each frame.' },
    ],
  },
  {
    title: 'The bars and the action bar',
    knobs: [
      { key: 'hudBlockAlign', label: 'Classic: where they stand', kind: 'choice', choices: [{ value: 'left', label: 'Bottom left' }, { value: 'middle', label: 'Bottom middle' }, { value: 'right', label: 'Bottom right' }], hint: 'The bars, the weapon mark and the action bar together. In the middle the mark stands over the health bar; at either side the mark stands at the screen\'s edge with the bars beside it, running toward the middle, and the two sides are mirror images. With them on the left, the message line goes to the bottom right.' },
      { key: 'hudForceLook', label: 'Classic: the Force bar', kind: 'choice', choices: [{ value: 'over', label: 'Laid over the health bar' }, { value: 'inside', label: 'Inside the health bar' }], hint: 'Laid over: against the health bar with no gap, half over its edge and drawn in front. Inside: the same rounded bar with its middle on the health bar\'s edge and the half outside it not drawn, so its ends seem to curve on over the edge. Stamina does the same to the Force bar, or sits inside the health bar on the other edge.' },
      { key: 'hudForceEdge', label: 'Classic: on which edge', kind: 'choice', choices: [{ value: 'lower', label: 'The lower edge' }, { value: 'upper', label: 'The upper edge' }], hint: 'Which of the health bar\'s two long edges the Force bar is on. Breath, under water, stands on top of whichever bar is highest.' },
      { key: 'hudBarsKept', label: 'Keep the bars up when full', kind: 'toggle', hint: 'Health, Force, stamina and breath stay on the screen when they are full, instead of fading away a moment after: handy for judging their size and place. In the new display the gauges and your abilities stay up with it too, where they would fold away after a few quiet seconds. Off to begin with. How long a full bar lingers and how fast the bars fade are sliders in the debug menu.' },
      { key: 'hudMarkBlade', label: "Classic: the mark's blade follows the saber", kind: 'toggle', hint: "The weapon mark shows a lightsaber's stance by its tilt. On, the blade on the mark draws in and out with the real one, at the saber's own pace; off, the mark keeps its blade out whether the saber is lit or not. On to begin with." },
      { key: 'hudSlotLines', label: 'Classic: lines between the cells', kind: 'choice', choices: [{ value: 'short', label: 'Most of the bar\'s height' }, { value: 'full', label: 'The bar\'s full height' }], hint: "The thin line between two of the action bar's cells, and between two of the actions the use prompt offers: about four fifths of the bar's height to begin with (how much is a slider in the debug menu), or all of it." },
    ],
  },
  {
    title: 'The corner',
    knobs: [
      { key: 'hudFps', label: 'Frame rate', kind: 'toggle', hint: 'The frame rate alone at the top right, with no box round it. Off to begin with.' },
      { key: 'hudWeather', label: 'Weather', kind: 'toggle', hint: 'The weather in a word or two, small, under the minimap (where the minimap would be when it is off): Clear, Rain, Dust Storm. Not in space or in a dungeon. While the weather is held from the Graphics page or the console, a quiet "held" follows the word.' },
      { key: 'hudClock', label: 'Clock', kind: 'toggle', hint: "The world's time of day just above the minimap's coordinates, in the same size of type. Off to begin with." },
    ],
  },
  {
    title: 'Flying',
    knobs: [
      { key: 'hudShipCondition', label: 'The ship\'s condition', kind: 'toggle', hint: 'Shields and armour front and back, the hull, and a small square for each part fitted, under the middle of the screen. Your own health bar is hidden while you are at the controls whatever this says.' },
      { key: 'hudTargetBlock', label: 'The target block', kind: 'toggle', hint: 'The four corners on what you have targeted, its name, how far off it is, and the shields, armour and hull of the side facing you; and the arrow at the edge of the screen when it is behind you.' },
      { key: 'hudArcs', label: 'Classic: the arcs round the reticle', kind: 'toggle', hint: 'Speed on the left, with a tick for the top speed with the wings open and one for the top speed with them closed; the guns on the right as they reload; the booster underneath.' },
      { key: 'hudRaceBlock', label: 'The race block', kind: 'toggle', hint: 'In a race run: the countdown, the lap you are on, the time at tenths, each split against your best lap there, the last lap and the best, and the next gate and the one after it outlined where they stand, with an arrow at the edge of the screen when the next is out of sight.' },
    ],
  },
  {
    title: 'What is said',
    knobs: [
      { key: 'hudMessages', label: 'The message line', kind: 'toggle', hint: 'The lines at the bottom left: a crash, a part going down, a jump, the relay, and what people say. The classic display says what you hit as well; the new one leaves that to the sight. Off, they are only in the log, which opens over the chat line (Enter) and never has your own blows.' },
      { key: 'hudNewsLines', label: 'Lines at once', kind: 'range', min: HUD_NEWS_RANGE.min, max: HUD_NEWS_RANGE.max, step: 1, format: (v) => `${v}`, requires: ['hudMessages'], hint: 'How many stand at once in the new display before the oldest goes. A long one goes on into a second row and is never cut, and what people say stands longer than the news.' },
      { key: 'hudMessageLines', label: 'Classic: lines kept', kind: 'range', min: HUD_LINES_RANGE.min, max: HUD_LINES_RANGE.max, step: 1, format: (v) => `${v}`, requires: ['hudMessages'], hint: 'How many stand at once before the oldest goes. Ours: eight is what a busy fight fills.' },
      { key: 'hudFullPrompts', label: 'Full prompts', kind: 'toggle', hint: 'The long line naming every key, under the short bar of four actions. Off to begin with, since the bar already puts your own key on everything it offers; turn it on when you want to check whether the bar has hidden something you use, and say what is missing.' },
      { key: 'hudPromptBlur', label: 'Blur behind the prompt', kind: 'toggle', hint: 'A soft blur of the world behind the bar of things you can press, and behind the long line. Off to begin with: blurring what is behind it costs the graphics card a little every frame it shows.' },
    ],
  },
  {
    title: 'Map, waypoints and jobs',
    knobs: [
      { key: 'hudMinimap', label: 'Map', kind: 'toggle', hint: "The new display's map of light, or in the classic display the minimap: the planet's own map in a circle at the top left, round you, with your arrow, every waypoint that is switched on and a mark for north on its rim; the planet's name stands over its top and your coordinates, the map window's own two numbers, over its foot, and the name of a city fades in under it as you walk in. It stands aside in space, in the dungeons and on a world with no map picture." },
      { key: 'hudMinimapRange', label: 'Classic: minimap reach', kind: 'range', min: HUD_MINIMAP_RANGE.min, max: HUD_MINIMAP_RANGE.max, step: 100, format: (v) => `${v} m`, requires: ['hudMinimap'], hint: 'How far from you the rim of the minimap is. The pictures are sixteen metres to the pixel, so close in they are soft; ours, eight hundred to begin with.' },
      { key: 'hudMinimapNorthUp', label: 'Classic: north up', kind: 'toggle', requires: ['hudMinimap'], hint: 'North at the top, with your arrow turning; off, the map turns with you, the way you face is up and the mark for north goes round the rim.' },
      { key: 'hudWaypointMarks', label: 'Waypoints in the world', kind: 'toggle', hint: 'A mark where each waypoint switched on stands, the distance under the tracked one and the nearest, and an arrow at the edge of the screen pointing at the tracked one when it is out of sight. The map\'s Waypoints tab lists every one of them.' },
      { key: 'hudWaypointMarksInFlight', label: 'Waypoints while flying', kind: 'toggle', requires: ['hudWaypointMarks'], hint: 'The same marks over the flight display, at the controls of a ship.' },
      { key: 'hudTracker', label: 'Jobs followed', kind: 'toggle', hint: 'Down the right edge under the group: up to three of the jobs you follow, each with its objectives, what each is counting, how far off its place is and how long it has left. With none followed, the newest job taken.' },
      { key: 'hudTrackerFade', label: 'Jobs step aside', kind: 'toggle', requires: ['hudTracker'], hint: 'In the new display the jobs come up when something on them changes, and go again a few seconds later. One with a clock running stays. Off, they are always there, as the classic display has them.' },
      { key: 'hudTrackerInFlight', label: 'Jobs while flying', kind: 'toggle', requires: ['hudTracker'], hint: 'The same at the controls of a ship. Off to begin with, since the flight display has the edges then.' },
    ],
  },
  {
    title: 'Fighting',
    knobs: [
      { key: 'hudDamageArc', label: 'Direction of a blow', kind: 'toggle', hint: 'An arc on the side the blow came from, over the red flash. A fall, or anything else with no direction to it, still flashes.' },
      { key: 'hudDamageNumbers', label: 'Damage numbers', kind: 'toggle', hint: 'Small numbers rising where your blows land. Off to begin with: the sight marks a blow, and the classic display says it in words on the message line.' },
      { key: 'hudNameplate', label: 'Name over what you look at', kind: 'toggle', hint: 'Put the crosshair on something alive nearby and its name and health stand over its head, instead of a "nearby" line at the foot of the top-left corner.' },
      { key: 'hudJediCrosshair', label: 'Crosshair with the saber and the Force', kind: 'toggle', hint: 'A Force power is aimed and nothing showed where. A crosshair that is always there changes how a saber fight feels, so it is yours to switch off.' },
      { key: 'hudGrappleMark', label: 'Grapple mark', kind: 'toggle', hint: 'A small green diamond where the grappling hook would bite, which is the only way to aim it. The ground counts, so outdoors on foot it shows nearly all the time, whether or not you ever fire; switch it off and the hook still fires at what the crosshair is on. In the new display it is three small petals inside the sight, and bare ground, which takes the hook as ever, goes unmarked.' },
    ],
  },
];

/**
 * Anything that shows a key the player has bound hears about a rebind through here, because the
 * keys are written in one place (the Controls page) and read in several, and nothing in the game
 * heard about it before: the display's slot row said 1 to 6 whatever you had bound.
 *
 * It is a plain list of callbacks, called after a binding is written and never in a frame. A
 * listener that throws does not stop the others, since a display that cannot redraw its key-caps
 * must not take the menu down with it.
 */
const listeners: (() => void)[] = [];

/** Hear about a rebind. Returns the call that stops hearing about it. */
export function onBindingsChanged(fn: () => void): () => void {
  listeners.push(fn);
  return () => {
    const i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  };
}

/** The keys have changed: everything that shows one reads it again. */
export function notifyBindingsChanged(): void {
  for (let i = 0; i < listeners.length; i++) {
    try {
      listeners[i]();
    } catch (err) {
      console.warn('a rebind listener threw', err);
    }
  }
}
